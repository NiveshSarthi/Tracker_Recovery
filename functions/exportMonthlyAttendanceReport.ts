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

    const { month } = await req.json();
    
    // Fetch data first
    const records = await base44.entities.Attendance.filter({
      date: { $gte: `${month}-01`, $lte: `${month}-31` }
    });
    const excludedUsers = ['Nivesh Sarthi', 'Rahul Kushwaha', 'Satpal', 'Tech NS', 'Sachin'];
    const allUsersRaw = await base44.entities.User.list();
    const allUsers = allUsersRaw.filter(user => !excludedUsers.includes(user.full_name));
    const departments = await base44.entities.Department.list();
    const approvedLeaves = await base44.entities.LeaveRequest.filter({
      status: 'approved',
      start_date: { $lte: `${month}-31` },
      end_date: { $gte: `${month}-01` }
    });
    const leaveBalances = await base44.entities.LeaveBalance.list();
    const leaveTypes = await base44.entities.LeaveType.list();
    const workDays = await base44.entities.WorkDay.filter({
      date: { $gte: `${month}-01`, $lte: `${month}-31` }
    });
    
    // Calculate metrics
    const [year, monthNum] = month.split('-');
    const totalDays = new Date(parseInt(year), parseInt(monthNum), 0).getDate();
    const workingDays = Math.floor(totalDays * 6 / 7); // Approximate
    
    // Count holidays
    const holidays = workDays.filter(wd => wd.is_holiday).length;
    
    // Calculate comprehensive metrics
    const totalOvertimeHours = records.reduce((sum, r) => sum + Math.max(0, (r.total_hours || 0) - 9), 0);
    const avgWorkingHours = records.length > 0 ? (records.reduce((sum, r) => sum + (r.total_hours || 0), 0) / records.length).toFixed(1) : 0;
    
    // Count leave types
    const paidLeaves = approvedLeaves.filter(lr => {
      const leaveType = leaveTypes.find(lt => lt.name === lr.leave_type);
      return leaveType?.is_paid !== false;
    }).length;
    const unpaidLeaves = approvedLeaves.filter(lr => {
      const leaveType = leaveTypes.find(lt => lt.name === lr.leave_type);
      return leaveType?.is_paid === false;
    }).length;
    
    // Compensatory offs
    const compOffs = records.filter(r => r.status === 'comp_off').length;

    // Calculate user stats
    const userStats = {};
    allUsers.forEach(usr => {
      const userRecords = records.filter(r => r.user_email === usr.email);
      const present = userRecords.filter(r => ['present', 'checked_out', 'work_from_home'].includes(r.status)).length;
      const absent = userRecords.filter(r => r.status === 'absent').length;
      const halfDays = userRecords.filter(r => r.status === 'half_day').length;
      const lateMarks = userRecords.filter(r => r.is_late).length;
      const totalHours = userRecords.reduce((sum, r) => sum + (r.total_hours || 0), 0);
      const avgHours = userRecords.length > 0 ? (totalHours / userRecords.length).toFixed(1) : 0;
      const overtimeHours = userRecords.reduce((sum, r) => sum + Math.max(0, (r.total_hours || 0) - 9), 0).toFixed(1);
      const attendanceRate = workingDays > 0 ? ((present / workingDays) * 100).toFixed(1) : 0;
      const regularityScore = Math.max(0, 100 - (absent * 5) - (lateMarks * 2));
      
      // Salary deduction days (unpaid leaves + absent - first absent is paid)
      const userLeaves = approvedLeaves.filter(lr => 
        (lr.employee_email === usr.email || lr.user_email === usr.email)
      );
      const userUnpaidLeaves = userLeaves.filter(lr => {
        const leaveType = leaveTypes.find(lt => lt.name === lr.leave_type);
        return leaveType?.is_paid === false;
      }).length;
      const salaryDeductionDays = userUnpaidLeaves + Math.max(0, absent - 1) + (halfDays * 0.5);
      
      // Leave balance
      const userBalance = leaveBalances.find(lb => lb.user_email === usr.email);

      userStats[usr.email] = {
        name: usr.full_name || usr.email,
        present, absent, halfDays, lateMarks, avgHours: parseFloat(avgHours), 
        overtimeHours: parseFloat(overtimeHours),
        attendanceRate: parseFloat(attendanceRate), regularityScore,
        salaryDeductionDays: salaryDeductionDays.toFixed(1),
        leaveBalance: userBalance
      };
    });

    const totalPresent = Object.values(userStats).reduce((sum, u) => sum + u.present, 0);
    const totalAbsent = Object.values(userStats).reduce((sum, u) => sum + u.absent, 0);
    const totalHalfDays = Object.values(userStats).reduce((sum, u) => sum + u.halfDays, 0);
    const totalLateMarks = Object.values(userStats).reduce((sum, u) => sum + u.lateMarks, 0);
    const avgAttendanceRate = allUsers.length > 0 ? (Object.values(userStats).reduce((sum, u) => sum + u.attendanceRate, 0) / allUsers.length).toFixed(1) : 0;
    const absenteeismRate = (workingDays * allUsers.length) > 0 ? ((totalAbsent / (workingDays * allUsers.length)) * 100).toFixed(1) : 0;
    const totalSalaryDeductionDays = Object.values(userStats).reduce((sum, u) => sum + parseFloat(u.salaryDeductionDays), 0).toFixed(1);

    // Top & Bottom performers
    const topPerformers = Object.entries(userStats).sort((a, b) => b[1].regularityScore - a[1].regularityScore).slice(0, 5);
    const bottomPerformers = Object.entries(userStats).sort((a, b) => a[1].regularityScore - b[1].regularityScore).slice(0, 5);

    // Department absenteeism
    const deptAbsenteeism = {};
    departments.forEach(dept => {
      const deptUsers = allUsers.filter(u => u.department_id === dept.id);
      const deptAbsent = Object.values(userStats)
        .filter(s => deptUsers.some(u => (u.full_name || u.email) === s.name))
        .reduce((sum, s) => sum + s.absent, 0);
      const total = deptUsers.length * workingDays;
      deptAbsenteeism[dept.name] = total > 0 ? ((deptAbsent / total) * 100).toFixed(1) : 0;
    });

    // Leave utilization
    const totalLeaves = Object.values(userStats).reduce((sum, u) => sum + (u.absent > 0 ? 1 : 0), 0);
    const leaveUtilization = allUsers.length > 0 ? ((totalLeaves / allUsers.length) * 100).toFixed(1) : 0;

    // Generate Chart Images
    const generateChartUrl = (config) => {
      return `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify(config))}`;
    };

    // Monthly Attendance Distribution Pie
    const distChartConfig = {
      type: 'pie',
      data: {
        labels: ['Present', 'Absent', 'Paid Leave', 'Unpaid Leave', 'Half Day'],
        datasets: [{
          data: [totalPresent, totalAbsent, paidLeaves, unpaidLeaves, totalHalfDays],
          backgroundColor: ['#22C55E', '#EF4444', '#8B5CF6', '#F87171', '#FACC15']
        }]
      },
      options: {
        responsive: true,
        plugins: {
          title: { display: true, text: 'Monthly Attendance Distribution', font: { size: 16, weight: 'bold' } },
          legend: { position: 'right' }
        }
      }
    };

    // Department Absenteeism Bar Chart
    const deptAbsData = Object.entries(deptAbsenteeism)
      .map(([name, rate]) => ({ dept: name, rate: parseFloat(rate) }))
      .sort((a, b) => b.rate - a.rate);

    const deptAbsChartConfig = {
      type: 'bar',
      data: {
        labels: deptAbsData.map(d => d.dept),
        datasets: [{
          label: 'Absenteeism %',
          data: deptAbsData.map(d => d.rate),
          backgroundColor: deptAbsData.map(d => 
            d.rate < 5 ? 'rgb(34, 197, 94)' : 
            d.rate < 10 ? 'rgb(245, 158, 11)' : 
            'rgb(239, 68, 68)'
          )
        }]
      },
      options: {
        responsive: true,
        plugins: {
          title: { display: true, text: 'Department Absenteeism Rates', font: { size: 16, weight: 'bold' } },
          legend: { display: false }
        },
        scales: {
          y: { beginAtZero: true, title: { display: true, text: 'Absenteeism %' } }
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
    doc.text('MONTHLY ATTENDANCE', 15, 25);
    doc.setFontSize(16);
    doc.setFont(undefined, 'normal');
    doc.text('HR & Payroll Focus Report', 15, 35);
    doc.setFontSize(11);
    doc.text(new Date(`${month}-01`).toLocaleDateString('en-US', { year: 'numeric', month: 'long' }), 15, 48);
    
    // Stats badges
    doc.setFillColor(99, 102, 241);
    doc.roundedRect(pageWidth - 95, 15, 40, 12, 2, 2, 'F');
    doc.setFontSize(9);
    doc.setFont(undefined, 'bold');
    doc.text(`${workingDays} Days`, pageWidth - 75, 23, { align: 'center' });
    
    doc.setFillColor(34, 197, 94);
    doc.roundedRect(pageWidth - 50, 15, 40, 12, 2, 2, 'F');
    doc.text(`${avgAttendanceRate}%`, pageWidth - 30, 23, { align: 'center' });
    
    doc.setFillColor(239, 68, 68);
    doc.roundedRect(pageWidth - 95, 35, 40, 12, 2, 2, 'F');
    doc.text(`${absenteeismRate}%`, pageWidth - 75, 43, { align: 'center' });
    
    doc.setFillColor(245, 158, 11);
    doc.roundedRect(pageWidth - 50, 35, 40, 12, 2, 2, 'F');
    doc.text(`${totalLateMarks} Late`, pageWidth - 30, 43, { align: 'center' });

    doc.setTextColor(0, 0, 0);
    let y = 80;

    // Comprehensive metrics section
    doc.setFillColor(240, 240, 245);
    doc.roundedRect(15, y, pageWidth - 30, 55, 3, 3, 'F');
    y += 8;
    
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(79, 70, 229);
    doc.text('MONTHLY ATTENDANCE METRICS', 20, y);
    y += 8;
    
    doc.setFontSize(8);
    doc.setTextColor(60, 60, 60);
    doc.setFont(undefined, 'normal');
    
    const metricsData = [
      ['Total Working Days:', workingDays, 'Days Present:', totalPresent],
      ['Leave Taken (Paid):', paidLeaves, 'Leave Taken (Unpaid):', unpaidLeaves],
      ['Absenteeism Rate:', `${absenteeismRate}%`, 'Avg Working Hours:', `${avgWorkingHours}h`],
      ['Total Late Marks:', totalLateMarks, 'Total Overtime Hours:', `${totalOvertimeHours.toFixed(1)}h`],
      ['Half Days:', totalHalfDays, 'Compensatory Offs:', compOffs],
      ['Holiday Count:', holidays, 'Salary Deduction Days:', totalSalaryDeductionDays]
    ];
    
    metricsData.forEach(([label1, val1, label2, val2]) => {
      doc.setFont(undefined, 'normal');
      doc.text(label1, 25, y);
      doc.setFont(undefined, 'bold');
      doc.text(String(val1), 75, y);
      
      doc.setFont(undefined, 'normal');
      doc.text(label2, 115, y);
      doc.setFont(undefined, 'bold');
      doc.text(String(val2), 165, y);
      y += 6;
    });

    y += 10;

    // Key metrics grid
    const metrics = [
      { label: 'Attendance Rate', value: `${avgAttendanceRate}%`, symbol: '%', color: [34, 197, 94], bg: [220, 252, 231] },
      { label: 'Absenteeism', value: `${absenteeismRate}%`, symbol: 'A', color: [239, 68, 68], bg: [254, 226, 226] },
      { label: 'Late Marks', value: totalLateMarks, symbol: 'L', color: [245, 158, 11], bg: [254, 243, 199] },
      { label: 'Overtime', value: `${totalOvertimeHours.toFixed(0)}h`, symbol: 'O', color: [168, 85, 247], bg: [243, 232, 255] }
    ];

    metrics.forEach((m, i) => {
      const x = 15 + (i * 47);
      doc.setFillColor(200, 200, 200);
      doc.roundedRect(x + 1, y + 1, 42, 25, 3, 3, 'F');
      doc.setFillColor(...m.bg);
      doc.roundedRect(x, y, 42, 25, 3, 3, 'F');
      doc.setDrawColor(...m.color);
      doc.setLineWidth(0.5);
      doc.roundedRect(x, y, 42, 25, 3, 3, 'S');
      
      doc.setFillColor(...m.color);
      doc.circle(x + 8, y + 10, 4, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(10);
      doc.setFont(undefined, 'bold');
      doc.text(m.symbol, x + 8, y + 12, { align: 'center' });
      
      doc.setFontSize(7);
      doc.setTextColor(...m.color);
      doc.setFont(undefined, 'bold');
      doc.text(m.label, x + 14, y + 9);
      doc.setFontSize(14);
      doc.text(String(m.value), x + 14, y + 19);
    });

    y += 35;

    // Add Monthly Distribution Pie Chart
    if (y > 180) {
      doc.addPage();
      y = 20;
    }
    
    try {
      const distChartUrl = generateChartUrl(distChartConfig);
      doc.addImage(distChartUrl, 'PNG', 15, y, pageWidth - 30, 70);
      y += 80;
    } catch (e) {
      console.error('Failed to add distribution chart:', e);
    }

    // Add Department Absenteeism Bar Chart
    if (Object.keys(deptAbsenteeism).length > 0) {
      if (y > 180) {
        doc.addPage();
        y = 20;
      }
      
      try {
        const deptAbsChartUrl = generateChartUrl(deptAbsChartConfig);
        doc.addImage(deptAbsChartUrl, 'PNG', 15, y, pageWidth - 30, 70);
        y += 80;
      } catch (e) {
        console.error('Failed to add dept abs chart:', e);
      }
    }

    // Department Absenteeism
    doc.setFillColor(245, 245, 245);
    doc.roundedRect(15, y, pageWidth - 30, 8, 2, 2, 'F');
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(0, 0, 0);
    doc.text('DEPARTMENT-WISE ABSENTEEISM RATE', 20, y + 6);
    y += 14;

    Object.entries(deptAbsenteeism).forEach(([deptName, rate]) => {
      if (y > 250) {
        doc.addPage();
        y = 20;
      }
      
      const barColor = rate < 5 ? [34, 197, 94] : rate < 10 ? [245, 158, 11] : [239, 68, 68];
      doc.setFillColor(240, 240, 245);
      doc.roundedRect(20, y, pageWidth - 40, 10, 2, 2, 'F');
      
      const barWidth = ((pageWidth - 40) * Math.min(parseFloat(rate), 100)) / 100;
      doc.setFillColor(...barColor);
      doc.roundedRect(20, y, barWidth, 10, 2, 2, 'F');
      
      doc.setFontSize(8);
      doc.setFont(undefined, 'bold');
      doc.setTextColor(60, 60, 60);
      doc.text(deptName.substring(0, 25), 25, y + 7);
      doc.setTextColor(...barColor);
      doc.text(`${rate}%`, pageWidth - 30, y + 7);
      
      y += 14;
    });

    y += 5;

    // Top Performers
    if (y > 210) {
      doc.addPage();
      y = 20;
    }
    
    doc.setFillColor(220, 252, 231);
    doc.roundedRect(15, y, pageWidth - 30, 8, 2, 2, 'F');
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(0, 0, 0);
    doc.text('TOP PERFORMERS', 20, y + 6);
    y += 14;

    doc.autoTable({
      startY: y,
      head: [['Rank', 'Employee', 'Present', 'Attendance %', 'Avg Hours', 'Overtime', 'Score']],
      body: topPerformers.map(([email, stats], i) => [
        `#${i + 1}`,
        stats.name.substring(0, 20),
        stats.present,
        `${stats.attendanceRate}%`,
        `${stats.avgHours}h`,
        `${stats.overtimeHours}h`,
        stats.regularityScore
      ]),
      theme: 'grid',
      headStyles: { fillColor: [34, 197, 94], textColor: 255, fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { fontSize: 7 },
      alternateRowStyles: { fillColor: [240, 253, 244] },
      margin: { left: 20, right: 20 }
    });

    y = doc.lastAutoTable.finalY + 10;

    // Bottom Performers
    if (y > 210) {
      doc.addPage();
      y = 20;
    }
    
    doc.setFillColor(254, 226, 226);
    doc.roundedRect(15, y, pageWidth - 30, 8, 2, 2, 'F');
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    doc.text('NEEDS ATTENTION', 20, y + 6);
    y += 14;

    doc.autoTable({
      startY: y,
      head: [['Rank', 'Employee', 'Present', 'Absent', 'Late', 'Deduction Days', 'Score']],
      body: bottomPerformers.map(([email, stats], i) => [
        `#${i + 1}`,
        stats.name.substring(0, 20),
        stats.present,
        stats.absent,
        stats.lateMarks,
        stats.salaryDeductionDays,
        stats.regularityScore
      ]),
      theme: 'grid',
      headStyles: { fillColor: [239, 68, 68], textColor: 255, fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { fontSize: 7 },
      alternateRowStyles: { fillColor: [254, 242, 242] },
      margin: { left: 20, right: 20 }
    });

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
    return Response.json({ pdf_base64: pdfBase64, filename: `monthly_attendance_${month}.pdf` });

  } catch (error) {
    console.error('PDF Export Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});