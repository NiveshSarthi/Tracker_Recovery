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

    const { startDate, endDate } = await req.json();
    
    const records = await base44.entities.Attendance.filter({
      date: { $gte: startDate, $lte: endDate }
    });
    const excludedUsers = ['Nivesh Sarthi', 'Rahul Kushwaha', 'Satpal', 'Tech NS', 'Sachin'];
    const allUsersRaw = await base44.entities.User.list();
    const allUsers = allUsersRaw.filter(user => !excludedUsers.includes(user.full_name));
    const departments = await base44.entities.Department.list();
    const leaveRequests = await base44.entities.LeaveRequest.filter({
      status: 'approved',
      start_date: { $lte: endDate },
      end_date: { $gte: startDate }
    });

    const startD = new Date(startDate);
    const endD = new Date(endDate);
    const totalDays = Math.ceil((endD - startD) / (1000 * 60 * 60 * 24)) + 1;

    // User performance
    const userPerformance = {};
    allUsers.forEach(usr => {
      const userRecords = records.filter(r => r.user_email === usr.email);
      const present = userRecords.filter(r => ['present', 'checked_out', 'work_from_home'].includes(r.status)).length;
      const late = userRecords.filter(r => r.is_late).length;
      const overtime = userRecords.reduce((sum, r) => sum + Math.max(0, (r.total_hours || 0) - 9), 0);
      const attendanceRate = totalDays > 0 ? ((present / totalDays) * 100).toFixed(1) : 0;
      
      userPerformance[usr.email] = {
        name: usr.full_name || usr.email,
        present, late, overtime, attendanceRate: parseFloat(attendanceRate)
      };
    });

    const lateComersList = Object.entries(userPerformance)
      .sort((a, b) => b[1].late - a[1].late)
      .filter(([_, stats]) => stats.late > 0)
      .slice(0, 10);

    const overtimeList = Object.entries(userPerformance)
      .sort((a, b) => b[1].overtime - a[1].overtime)
      .filter(([_, stats]) => stats.overtime > 0)
      .slice(0, 10);

    const shiftUtilization = records.length > 0
      ? ((records.reduce((sum, r) => sum + (r.total_hours || 0), 0) / (records.length * 9)) * 100).toFixed(1)
      : 0;

    const absenteeismCost = records.filter(r => r.status === 'absent').length * 500;
    
    // Compliance metrics
    const lowAttendance = Object.values(userPerformance).filter(u => u.attendanceRate < 75).length;
    const frequentLate = lateComersList.filter(([_, s]) => s.late >= 5).length;
    const highOvertime = overtimeList.filter(([_, s]) => s.overtime >= 20).length;

    // Leave patterns
    const leaveByType = {};
    leaveRequests.forEach(lr => {
      const type = lr.leave_type || 'Other';
      leaveByType[type] = (leaveByType[type] || 0) + 1;
    });

    // Department productivity
    const deptProductivity = {};
    departments.forEach(dept => {
      const deptUsers = allUsers.filter(u => u.department_id === dept.id);
      const deptRecords = records.filter(r => deptUsers.some(u => u.email === r.user_email));
      const avgHours = deptRecords.length > 0 
        ? (deptRecords.reduce((sum, r) => sum + (r.total_hours || 0), 0) / deptRecords.length).toFixed(1)
        : 0;
      const productivity = avgHours > 0 ? ((parseFloat(avgHours) / 9) * 100).toFixed(0) : 0;
      deptProductivity[dept.name] = { avgHours: parseFloat(avgHours), productivity: parseFloat(productivity) };
    });

    // Generate Chart Images using QuickChart
    const generateChartUrl = (config) => {
      return `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify(config))}`;
    };

    // Attendance Trend Line Chart
    const days = [];
    const currentDate = new Date(startD);
    while (currentDate <= endD) {
      days.push(new Date(currentDate));
      currentDate.setDate(currentDate.getDate() + 1);
    }
    
    const trendData = days.map(day => {
      const dayStr = day.toISOString().split('T')[0];
      const dayRecords = records.filter(r => r.date === dayStr);
      const dayPresent = dayRecords.filter(r => ['present', 'checked_out', 'work_from_home'].includes(r.status)).length;
      return {
        date: day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        rate: allUsers.length > 0 ? ((dayPresent / allUsers.length) * 100).toFixed(1) : 0
      };
    });

    const trendChartConfig = {
      type: 'line',
      data: {
        labels: trendData.map(d => d.date),
        datasets: [{
          label: 'Attendance %',
          data: trendData.map(d => d.rate),
          borderColor: 'rgb(79, 70, 229)',
          backgroundColor: 'rgba(79, 70, 229, 0.1)',
          borderWidth: 3,
          fill: true,
          tension: 0.4
        }]
      },
      options: {
        responsive: true,
        plugins: {
          title: { display: true, text: 'Attendance Trend Over Time', font: { size: 16, weight: 'bold' } },
          legend: { display: false }
        },
        scales: {
          y: { beginAtZero: true, max: 100, title: { display: true, text: 'Attendance %' } }
        }
      }
    };

    // Leave Pattern Pie Chart
    const leaveChartData = Object.entries(leaveByType).map(([type, count]) => ({
      label: type,
      value: count
    }));

    const leaveChartConfig = {
      type: 'pie',
      data: {
        labels: leaveChartData.map(d => d.label),
        datasets: [{
          data: leaveChartData.map(d => d.value),
          backgroundColor: ['#F59E0B', '#6366F1', '#8B5CF6', '#10B981', '#EF4444', '#14B8A6']
        }]
      },
      options: {
        responsive: true,
        plugins: {
          title: { display: true, text: 'Leave Pattern Distribution', font: { size: 16, weight: 'bold' } },
          legend: { position: 'right' }
        }
      }
    };

    // Department Productivity Bar Chart
    const deptChartData = Object.entries(deptProductivity).map(([name, stats]) => ({
      dept: name,
      score: stats.productivity
    })).sort((a, b) => b.score - a.score);

    const deptChartConfig = {
      type: 'bar',
      data: {
        labels: deptChartData.map(d => d.dept),
        datasets: [{
          label: 'Productivity Score',
          data: deptChartData.map(d => d.score),
          backgroundColor: deptChartData.map(d => 
            d.score >= 90 ? 'rgb(34, 197, 94)' : 
            d.score >= 75 ? 'rgb(245, 158, 11)' : 
            'rgb(239, 68, 68)'
          )
        }]
      },
      options: {
        responsive: true,
        plugins: {
          title: { display: true, text: 'Department Productivity Index', font: { size: 16, weight: 'bold' } },
          legend: { display: false }
        },
        scales: {
          y: { beginAtZero: true, max: 100, title: { display: true, text: 'Productivity %' } }
        }
      }
    };

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Modern gradient header
    doc.setFillColor(79, 70, 229);
    doc.rect(0, 0, pageWidth, 65, 'F');
    
    doc.setFillColor(139, 92, 246);
    doc.rect(0, 0, 8, 65, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(28);
    doc.setFont(undefined, 'bold');
    doc.text('CUSTOM RANGE REPORT', 15, 25);
    doc.setFontSize(16);
    doc.setFont(undefined, 'normal');
    doc.text('Management & Audit Focus', 15, 35);
    doc.setFontSize(11);
    doc.text(`${startD.toLocaleDateString()} - ${endD.toLocaleDateString()}`, 15, 48);
    doc.text(`${totalDays} days analyzed`, 15, 56);
    
    // Stats badges
    doc.setFillColor(59, 130, 246);
    doc.roundedRect(pageWidth - 95, 15, 40, 12, 2, 2, 'F');
    doc.setFontSize(9);
    doc.setFont(undefined, 'bold');
    doc.text(`${shiftUtilization}%`, pageWidth - 75, 23, { align: 'center' });
    
    doc.setFillColor(239, 68, 68);
    doc.roundedRect(pageWidth - 50, 15, 40, 12, 2, 2, 'F');
    doc.text(`₹${(absenteeismCost/1000).toFixed(0)}K`, pageWidth - 30, 23, { align: 'center' });
    
    doc.setFillColor(245, 158, 11);
    doc.roundedRect(pageWidth - 95, 35, 40, 12, 2, 2, 'F');
    doc.text(`${lateComersList.length}`, pageWidth - 75, 43, { align: 'center' });
    
    doc.setFillColor(168, 85, 247);
    doc.roundedRect(pageWidth - 50, 35, 40, 12, 2, 2, 'F');
    doc.text(`${overtimeList.length}`, pageWidth - 30, 43, { align: 'center' });

    doc.setTextColor(0, 0, 0);
    let y = 80;

    // KPI Cards
    const kpis = [
      { label: 'Shift Utilization', value: `${shiftUtilization}%`, symbol: 'S', color: [59, 130, 246], bg: [219, 234, 254] },
      { label: 'Absenteeism Cost', value: `Rs ${(absenteeismCost/1000).toFixed(0)}K`, symbol: '$', color: [239, 68, 68], bg: [254, 226, 226] },
      { label: 'Late Comers', value: lateComersList.length, symbol: '<', color: [245, 158, 11], bg: [254, 243, 199] },
      { label: 'Overtime Workers', value: overtimeList.length, symbol: 'O', color: [168, 85, 247], bg: [243, 232, 255] },
      { label: 'Low Attendance', value: lowAttendance, symbol: '!', color: [234, 88, 12], bg: [255, 237, 213] },
      { label: 'Leave Requests', value: leaveRequests.length, symbol: 'L', color: [14, 165, 233], bg: [224, 242, 254] }
    ];

    kpis.forEach((kpi, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 15 + (col * 63);
      const cy = y + (row * 32);
      
      doc.setFillColor(200, 200, 200);
      doc.roundedRect(x + 1, cy + 1, 58, 27, 3, 3, 'F');
      doc.setFillColor(...kpi.bg);
      doc.roundedRect(x, cy, 58, 27, 3, 3, 'F');
      doc.setDrawColor(...kpi.color);
      doc.setLineWidth(0.5);
      doc.roundedRect(x, cy, 58, 27, 3, 3, 'S');
      
      doc.setFillColor(...kpi.color);
      doc.circle(x + 8, cy + 11, 4, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(10);
      doc.setFont(undefined, 'bold');
      doc.text(kpi.symbol, x + 8, cy + 13, { align: 'center' });
      
      doc.setFontSize(7);
      doc.setTextColor(...kpi.color);
      doc.setFont(undefined, 'bold');
      doc.text(kpi.label, x + 16, cy + 10);
      doc.setFontSize(16);
      doc.text(String(kpi.value), x + 16, cy + 21);
    });

    y += 75;

    // Add Attendance Trend Chart
    if (y > 180) {
      doc.addPage();
      y = 20;
    }
    
    try {
      const trendChartUrl = generateChartUrl(trendChartConfig);
      doc.addImage(trendChartUrl, 'PNG', 15, y, pageWidth - 30, 70);
      y += 80;
    } catch (e) {
      console.error('Failed to add trend chart:', e);
    }

    // Add Leave Pattern Pie Chart
    if (Object.keys(leaveByType).length > 0) {
      if (y > 180) {
        doc.addPage();
        y = 20;
      }
      
      try {
        const leaveChartUrl = generateChartUrl(leaveChartConfig);
        doc.addImage(leaveChartUrl, 'PNG', 15, y, pageWidth - 30, 70);
        y += 80;
      } catch (e) {
        console.error('Failed to add leave chart:', e);
      }
    }

    // Add Department Productivity Bar Chart
    if (Object.keys(deptProductivity).length > 0) {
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

    // Department Productivity Index
    doc.setFillColor(245, 245, 245);
    doc.roundedRect(15, y, pageWidth - 30, 8, 2, 2, 'F');
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(0, 0, 0);
    doc.text('DEPARTMENT PRODUCTIVITY INDEX', 20, y + 6);
    y += 14;

    Object.entries(deptProductivity).forEach(([deptName, stats]) => {
      if (y > 250) {
        doc.addPage();
        y = 20;
      }
      
      const barColor = stats.productivity >= 90 ? [34, 197, 94] : stats.productivity >= 75 ? [245, 158, 11] : [239, 68, 68];
      doc.setFillColor(240, 240, 245);
      doc.roundedRect(20, y, pageWidth - 40, 10, 2, 2, 'F');
      
      const barWidth = ((pageWidth - 40) * stats.productivity) / 100;
      doc.setFillColor(...barColor);
      doc.roundedRect(20, y, barWidth, 10, 2, 2, 'F');
      
      doc.setFontSize(8);
      doc.setFont(undefined, 'bold');
      doc.setTextColor(60, 60, 60);
      doc.text(deptName.substring(0, 20), 25, y + 7);
      doc.text(`${stats.avgHours}h avg`, pageWidth - 65, y + 7);
      doc.setTextColor(...barColor);
      doc.text(`${stats.productivity}%`, pageWidth - 30, y + 7);
      
      y += 14;
    });

    y += 5;

    // Late Comers Table
    if (lateComersList.length > 0) {
      if (y > 200) {
        doc.addPage();
        y = 20;
      }
      
      doc.setFillColor(254, 243, 199);
      doc.roundedRect(15, y, pageWidth - 30, 8, 2, 2, 'F');
      doc.setFontSize(11);
      doc.setFont(undefined, 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text('FREQUENT LATE COMERS', 20, y + 6);
      y += 14;

      doc.autoTable({
        startY: y,
        head: [['#', 'Employee', 'Late Count', 'Attendance %']],
        body: lateComersList.map(([email, stats], i) => [
          i + 1,
          stats.name.substring(0, 30),
          stats.late,
          `${stats.attendanceRate}%`
        ]),
        theme: 'grid',
        headStyles: { fillColor: [245, 158, 11], textColor: 255, fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 8 },
        alternateRowStyles: { fillColor: [254, 249, 235] },
        margin: { left: 20, right: 20 }
      });

      y = doc.lastAutoTable.finalY + 10;
    }

    // Overtime Table
    if (overtimeList.length > 0) {
      if (y > 200) {
        doc.addPage();
        y = 20;
      }
      
      doc.setFillColor(243, 232, 255);
      doc.roundedRect(15, y, pageWidth - 30, 8, 2, 2, 'F');
      doc.setFontSize(11);
      doc.setFont(undefined, 'bold');
      doc.text('HIGH OVERTIME EMPLOYEES', 20, y + 6);
      y += 14;

      doc.autoTable({
        startY: y,
        head: [['#', 'Employee', 'Overtime Hours', 'Present Days']],
        body: overtimeList.map(([email, stats], i) => [
          i + 1,
          stats.name.substring(0, 30),
          stats.overtime.toFixed(1),
          stats.present
        ]),
        theme: 'grid',
        headStyles: { fillColor: [168, 85, 247], textColor: 255, fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 8 },
        alternateRowStyles: { fillColor: [250, 245, 255] },
        margin: { left: 20, right: 20 }
      });

      y = doc.lastAutoTable.finalY + 10;
    }

    // Leave Pattern Analysis
    if (Object.keys(leaveByType).length > 0 && y < 220) {
      doc.setFillColor(224, 242, 254);
      doc.roundedRect(15, y, pageWidth - 30, 8, 2, 2, 'F');
      doc.setFontSize(11);
      doc.setFont(undefined, 'bold');
      doc.text('LEAVE PATTERN ANALYSIS', 20, y + 6);
      y += 14;

      doc.autoTable({
        startY: y,
        head: [['Leave Type', 'Count', 'Percentage']],
        body: Object.entries(leaveByType).map(([type, count]) => [
          type,
          count,
          `${((count / leaveRequests.length) * 100).toFixed(1)}%`
        ]),
        theme: 'grid',
        headStyles: { fillColor: [14, 165, 233], textColor: 255, fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 8 },
        alternateRowStyles: { fillColor: [240, 249, 255] },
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
    return Response.json({ 
      pdf_base64: pdfBase64, 
      filename: `custom_range_report_${startDate}_to_${endDate}.pdf` 
    });

  } catch (error) {
    console.error('PDF Export Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});