import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import { jsPDF } from 'npm:jspdf@2.5.2';
import 'npm:jspdf-autotable@3.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { date } = await req.json();
    
    const records = await base44.entities.Attendance.filter({ date });
    const excludedUsers = ['Nivesh Sarthi', 'Rahul Kushwaha', 'Satpal', 'Tech NS', 'Sachin'];
    const allUsersRaw = await base44.entities.User.list();
    const allUsers = allUsersRaw.filter(user => !excludedUsers.includes(user.full_name));
    const departments = await base44.entities.Department.list();
    const approvedLeaves = await base44.entities.LeaveRequest.filter({
      status: 'approved',
      start_date: { $lte: date },
      end_date: { $gte: date }
    });

    // Calculate comprehensive metrics
    const total = allUsers.length;
    const present = records.filter(r => ['present', 'checked_out', 'work_from_home'].includes(r.status)).length;
    const absent = records.filter(r => r.status === 'absent').length;
    const onLeave = approvedLeaves.length;
    const late = records.filter(r => r.is_late).length;
    const earlyCheckout = records.filter(r => r.is_early_checkout).length;
    const wfh = records.filter(r => r.status === 'work_from_home').length;
    const halfDay = records.filter(r => r.status === 'half_day').length;
    const overtime = records.filter(r => (r.total_hours || 0) > 9).length;
    const missingPunches = records.filter(r => r.status === 'checked_in' || !r.check_out_time).length;
    const avgHours = records.length > 0 ? (records.reduce((sum, r) => sum + (r.total_hours || 0), 0) / records.length).toFixed(1) : 0;
    const attendanceRate = total > 0 ? ((present / total) * 100).toFixed(1) : 0;
    const punctualityRate = present > 0 ? (((present - late) / present) * 100).toFixed(1) : 0;

    // Department-wise breakdown
    const deptStats = {};
    departments.forEach(dept => {
      const deptUsers = allUsers.filter(u => u.department_id === dept.id);
      const deptRecords = records.filter(r => deptUsers.some(u => u.email === r.user_email));
      const deptPresent = deptRecords.filter(r => ['present', 'checked_out', 'work_from_home'].includes(r.status)).length;
      const rate = deptUsers.length > 0 ? ((deptPresent / deptUsers.length) * 100).toFixed(0) : 0;
      deptStats[dept.name] = { total: deptUsers.length, present: deptPresent, rate: parseFloat(rate) };
    });

    // Late arrivals
    const lateArrivals = records
      .filter(r => r.is_late)
      .map(r => {
        const usr = allUsers.find(u => u.email === r.user_email);
        const dept = departments.find(d => d.id === usr?.department_id);
        return { 
          name: usr?.full_name || r.user_email, 
          dept: dept?.name || 'N/A',
          delay: r.late_minutes || 0, 
          checkIn: r.check_in_time 
        };
      })
      .sort((a, b) => b.delay - a.delay)
      .slice(0, 10);

    // Early checkouts
    const earlyCheckouts = records
      .filter(r => r.is_early_checkout)
      .map(r => {
        const usr = allUsers.find(u => u.email === r.user_email);
        return { 
          name: usr?.full_name || r.user_email,
          checkOut: r.check_out_time,
          hours: (r.total_hours || 0).toFixed(1)
        };
      })
      .slice(0, 10);

    // Generate Chart Images
    const generateChartUrl = (config) => {
      return `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify(config))}`;
    };

    // Attendance Status Pie Chart
    const statusChartConfig = {
      type: 'doughnut',
      data: {
        labels: ['Present', 'Absent', 'On Leave', 'WFH', 'Half Day'],
        datasets: [{
          data: [present, absent, onLeave, wfh, halfDay],
          backgroundColor: ['#22C55E', '#EF4444', '#A855F7', '#0EA5E9', '#84CC16']
        }]
      },
      options: {
        responsive: true,
        plugins: {
          title: { display: true, text: 'Attendance Status Distribution', font: { size: 16, weight: 'bold' } },
          legend: { position: 'right' }
        }
      }
    };

    // Department Comparison Bar Chart
    const deptChartData = Object.entries(deptStats)
      .map(([name, stats]) => ({ dept: name, rate: stats.rate }))
      .sort((a, b) => b.rate - a.rate);

    const deptChartConfig = {
      type: 'horizontalBar',
      data: {
        labels: deptChartData.map(d => d.dept),
        datasets: [{
          label: 'Attendance %',
          data: deptChartData.map(d => d.rate),
          backgroundColor: deptChartData.map(d => 
            d.rate >= 90 ? 'rgb(34, 197, 94)' : 
            d.rate >= 75 ? 'rgb(245, 158, 11)' : 
            'rgb(239, 68, 68)'
          )
        }]
      },
      options: {
        responsive: true,
        plugins: {
          title: { display: true, text: 'Department-wise Attendance', font: { size: 16, weight: 'bold' } },
          legend: { display: false }
        },
        scales: {
          x: { beginAtZero: true, max: 100, title: { display: true, text: 'Attendance %' } }
        }
      }
    };

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Modern gradient header
    doc.setFillColor(79, 70, 229);
    doc.rect(0, 0, pageWidth, 60, 'F');
    
    // Accent stripe
    doc.setFillColor(139, 92, 246);
    doc.rect(0, 0, 8, 60, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(28);
    doc.setFont(undefined, 'bold');
    doc.text('DAILY ATTENDANCE', 15, 25);
    doc.setFontSize(16);
    doc.setFont(undefined, 'normal');
    doc.text('Operational Focus Report', 15, 35);
    doc.setFontSize(11);
    doc.text(new Date(date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }), 15, 48);
    
    // Rates badges
    doc.setFillColor(34, 197, 94);
    doc.roundedRect(pageWidth - 50, 15, 40, 12, 2, 2, 'F');
    doc.setFontSize(9);
    doc.setFont(undefined, 'bold');
    doc.text(`${attendanceRate}%`, pageWidth - 30, 23, { align: 'center' });
    
    doc.setFillColor(59, 130, 246);
    doc.roundedRect(pageWidth - 50, 35, 40, 12, 2, 2, 'F');
    doc.text(`${punctualityRate}%`, pageWidth - 30, 43, { align: 'center' });

    doc.setTextColor(0, 0, 0);
    let y = 75;
    // Grid of metric cards
    const cards = [
      { label: 'Total Employees', value: total, symbol: 'T', color: [99, 102, 241], bg: [224, 231, 255] },
      { label: 'Present', value: present, symbol: 'P', color: [34, 197, 94], bg: [220, 252, 231] },
      { label: 'Absent', value: absent, symbol: 'A', color: [239, 68, 68], bg: [254, 226, 226] },
      { label: 'On Leave', value: onLeave, symbol: 'L', color: [168, 85, 247], bg: [243, 232, 255] },
      { label: 'Late Arrivals', value: late, symbol: '<', color: [245, 158, 11], bg: [254, 243, 199] },
      { label: 'Early Checkout', value: earlyCheckout, symbol: '>', color: [236, 72, 153], bg: [252, 231, 243] },
      { label: 'Work From Home', value: wfh, symbol: 'H', color: [14, 165, 233], bg: [224, 242, 254] },
      { label: 'Half Day', value: halfDay, symbol: 'H', color: [132, 204, 22], bg: [236, 252, 203] },
      { label: 'Overtime', value: overtime, symbol: 'O', color: [168, 85, 247], bg: [243, 232, 255] },
      { label: 'Missing Punches', value: missingPunches, symbol: '!', color: [234, 88, 12], bg: [255, 237, 213] }
    ];

    const cardWidth = 37;
    const cardHeight = 28;
    const cols = 5;
    
    cards.forEach((card, i) => {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const x = 15 + (col * (cardWidth + 3));
      const cy = y + (row * (cardHeight + 3));
      
      // Shadow
      doc.setFillColor(200, 200, 200);
      doc.roundedRect(x + 1, cy + 1, cardWidth, cardHeight, 3, 3, 'F');
      
      // Card background
      doc.setFillColor(...card.bg);
      doc.roundedRect(x, cy, cardWidth, cardHeight, 3, 3, 'F');
      
      // Border
      doc.setDrawColor(...card.color);
      doc.setLineWidth(0.5);
      doc.roundedRect(x, cy, cardWidth, cardHeight, 3, 3, 'S');
      
      // Symbol circle
      doc.setFillColor(...card.color);
      doc.circle(x + 8, cy + 10, 4, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(10);
      doc.setFont(undefined, 'bold');
      doc.text(card.symbol, x + 8, cy + 12, { align: 'center' });
      
      // Label
      doc.setFontSize(7);
      doc.setTextColor(...card.color);
      doc.setFont(undefined, 'bold');
      doc.text(card.label, x + 13, cy + 10);
      
      // Value
      doc.setFontSize(16);
      doc.text(String(card.value), x + 13, cy + 21);
    });

    y += 70;

    // Add Status Distribution Pie Chart
    if (y > 180) {
      doc.addPage();
      y = 20;
    }
    
    try {
      const statusChartUrl = generateChartUrl(statusChartConfig);
      doc.addImage(statusChartUrl, 'PNG', 15, y, pageWidth - 30, 70);
      y += 80;
    } catch (e) {
      console.error('Failed to add status chart:', e);
    }

    // Add Department Bar Chart
    if (Object.keys(deptStats).length > 0) {
      if (y > 180) {
        doc.addPage();
        y = 20;
      }
      
      try {
        const deptChartUrl = generateChartUrl(deptChartConfig);
        doc.addImage(deptChartUrl, 'PNG', 15, y, pageWidth - 30, 70);
        y += 80;
      } catch (e) {
        console.error('Failed to add dept chart:', e);
      }
    }

    // Department-wise Attendance
    doc.setFillColor(245, 245, 245);
    doc.roundedRect(15, y, pageWidth - 30, 8, 2, 2, 'F');
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(0, 0, 0);
    doc.text('DEPARTMENT-WISE ATTENDANCE', 20, y + 6);
    y += 14;

    Object.entries(deptStats).forEach(([deptName, stats]) => {
      if (y > 260) {
        doc.addPage();
        y = 20;
      }
      
      // Department bar
      doc.setFillColor(240, 240, 245);
      doc.roundedRect(20, y, pageWidth - 40, 12, 2, 2, 'F');
      
      // Progress bar
      const barWidth = ((pageWidth - 40) * stats.rate) / 100;
      const barColor = stats.rate >= 90 ? [34, 197, 94] : stats.rate >= 75 ? [245, 158, 11] : [239, 68, 68];
      doc.setFillColor(...barColor);
      doc.roundedRect(20, y, barWidth, 12, 2, 2, 'F');
      
      // Text
      doc.setFontSize(9);
      doc.setFont(undefined, 'bold');
      doc.setTextColor(60, 60, 60);
      doc.text(deptName.substring(0, 25), 25, y + 8);
      doc.text(`${stats.present}/${stats.total}`, pageWidth - 50, y + 8);
      doc.setTextColor(...barColor);
      doc.text(`${stats.rate}%`, pageWidth - 30, y + 8);
      
      y += 16;
    });

    y += 5;

    // Late Arrivals Table
    if (lateArrivals.length > 0) {
      if (y > 220) {
        doc.addPage();
        y = 20;
      }
      
      doc.setFillColor(254, 226, 226);
      doc.roundedRect(15, y, pageWidth - 30, 8, 2, 2, 'F');
      doc.setFontSize(11);
      doc.setFont(undefined, 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text('LATE ARRIVALS (TOP 10)', 20, y + 6);
      y += 14;

      doc.autoTable({
        startY: y,
        head: [['#', 'Employee', 'Department', 'Check-in', 'Delay']],
        body: lateArrivals.map((item, i) => [
          i + 1,
          item.name.substring(0, 25),
          item.dept,
          item.checkIn || '-',
          `+${item.delay} min`
        ]),
        theme: 'grid',
        headStyles: { fillColor: [239, 68, 68], textColor: 255, fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 8 },
        alternateRowStyles: { fillColor: [254, 242, 242] },
        margin: { left: 20, right: 20 }
      });

      y = doc.lastAutoTable.finalY + 10;
    }

    // Early Checkouts
    if (earlyCheckouts.length > 0 && y < 230) {
      doc.setFillColor(252, 231, 243);
      doc.roundedRect(15, y, pageWidth - 30, 8, 2, 2, 'F');
      doc.setFontSize(11);
      doc.setFont(undefined, 'bold');
      doc.text('EARLY CHECKOUTS', 20, y + 6);
      y += 14;

      doc.autoTable({
        startY: y,
        head: [['#', 'Employee', 'Check-out', 'Hours Worked']],
        body: earlyCheckouts.map((item, i) => [
          i + 1,
          item.name.substring(0, 30),
          item.checkOut || '-',
          `${item.hours}h`
        ]),
        theme: 'grid',
        headStyles: { fillColor: [236, 72, 153], textColor: 255, fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 8 },
        alternateRowStyles: { fillColor: [253, 242, 248] },
        margin: { left: 20, right: 20 }
      });
    }

    // Footer
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(150, 150, 150);
      doc.text(`Generated: ${new Date().toLocaleString()}`, 15, pageHeight - 10);
      doc.text(`Page ${i} of ${pageCount}`, pageWidth - 30, pageHeight - 10);
    }

    const pdfBase64 = doc.output('datauristring').split(',')[1];
    return Response.json({ pdf_base64: pdfBase64, filename: `daily_attendance_${date}.pdf` });

  } catch (error) {
    console.error('PDF Export Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});