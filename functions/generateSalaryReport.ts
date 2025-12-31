import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import { jsPDF } from 'npm:jspdf@2.5.2';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized - Admin access required' }, { status: 401 });
    }

    const { month, status } = await req.json();

    if (!month) {
      return Response.json({ error: 'Month required (YYYY-MM)' }, { status: 400 });
    }

    // Fetch salary records with filters
    const query = { month };
    if (status && status !== 'all') {
      query.status = status;
    }

    const salaries = await base44.asServiceRole.entities.SalaryRecord.filter(query, 'employee_name');

    if (salaries.length === 0) {
      return Response.json({ error: 'No salary records found for the selected criteria' }, { status: 404 });
    }

    // Fetch policies, attendance, and users for accurate calculations and names
    const allPolicies = await base44.asServiceRole.entities.SalaryPolicy.list();
    const attendanceRecords = await base44.asServiceRole.entities.Attendance.filter({
      date: { $gte: `${month}-01`, $lte: `${month}-31` }
    });

    // Fetch users and invitations to get proper names
    const usersResponse = await base44.functions.invoke('getDashboardUsers');
    const usersData = usersResponse.data;
    const allUsers = [
      ...usersData.users,
      ...usersData.invitations
        .filter(inv => inv.status === 'accepted')
        .filter(inv => !usersData.users.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
        .map(inv => ({
          email: inv.email,
          full_name: inv.full_name || inv.email?.split('@')[0]
        }))
    ];

    // Create email to name mapping
    const emailToName = {};
    allUsers.forEach(u => {
      if (u.email) {
        emailToName[u.email.toLowerCase()] = u.full_name || u.name || u.email;
      }
    });

    // Generate modern PDF
    const doc = new jsPDF();
    let y = 0;

    // ===== HEADER =====
    doc.setFillColor(79, 70, 229);
    doc.rect(0, 0, 210, 40, 'F');
    
    doc.setFillColor(168, 85, 247);
    doc.rect(0, 0, 210, 2, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.setFont(undefined, 'bold');
    doc.text('SALARY REPORT', 105, 18, { align: 'center' });
    
    const monthName = new Date(month + '-01').toLocaleString('default', { month: 'long', year: 'numeric' });
    doc.setFontSize(12);
    doc.setFont(undefined, 'normal');
    doc.text(monthName.toUpperCase(), 105, 28, { align: 'center' });
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, 105, 35, { align: 'center' });

    y = 50;
    doc.setTextColor(0, 0, 0);

    // ===== SUMMARY CARDS - CALCULATE REAL-TIME =====
    let totalGross = 0;
    let totalNet = 0;
    let totalDeductions = 0;
    
    // Calculate real-time totals for all employees
    for (const salary of salaries) {
      const policy = allPolicies.find(p => p.user_email === salary.employee_email && p.is_active);
      
      if (!policy) {
        // Fallback to stored values
        totalGross += (salary.gross_salary || 0);
        totalNet += (salary.net_salary || 0);
        totalDeductions += (salary.total_deductions || 0);
        continue;
      }
      
      const empAttendance = attendanceRecords.filter(a => a.user_email === salary.employee_email);
      const presentCount = empAttendance.filter(a => a.status === 'present' || a.status === 'checked_out' || a.status === 'work_from_home').length;
      const halfDayCount = empAttendance.filter(a => a.status === 'half_day').length;
      const paidLeaveCount = empAttendance.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;
      const absentCount = empAttendance.filter(a => a.status === 'absent').length;
      
      const [year, monthNum] = month.split('-');
      const totalDaysInMonth = new Date(parseInt(year), parseInt(monthNum), 0).getDate();
      let weekoffCount = 0;
      for (let day = 1; day <= totalDaysInMonth; day++) {
        const date = new Date(parseInt(year), parseInt(monthNum) - 1, day);
        if (date.getDay() === 1) weekoffCount++;
      }
      
      const paidAbsentDays = Math.min(absentCount, 1);
      const paidDays = presentCount + weekoffCount + paidLeaveCount + paidAbsentDays + (halfDayCount * 0.5);
      
      // Calculate base
      const basicPerDay = (policy.basic_salary || 0) / totalDaysInMonth;
      const hraPerDay = (policy.hra || 0) / totalDaysInMonth;
      const taPerDay = (policy.travelling_allowance || 0) / totalDaysInMonth;
      const ceaPerDay = (policy.children_education_allowance || 0) / totalDaysInMonth;
      const fiPerDay = (policy.fixed_incentive || 0) / totalDaysInMonth;
      
      const earnedBase = Math.round(basicPerDay * paidDays) + Math.round(hraPerDay * paidDays) + 
                        Math.round(taPerDay * paidDays) + Math.round(ceaPerDay * paidDays) + 
                        Math.round(fiPerDay * paidDays) + (policy.employer_incentive || 0);
      
      // Add adjustments
      const adjustments = (salary.incentive || 0) + (salary.bonus || 0) + 
                         (salary.overtime_amount || 0) + (salary.reimbursement || 0) + 
                         (salary.allowances || 0);
      const grossEarnings = earnedBase + adjustments;
      
      // Calculate deductions
      const employeePF = policy.employee_pf_percentage > 0
        ? Math.round(earnedBase * policy.employee_pf_percentage / 100)
        : (policy.employee_pf_fixed || 0);
      const employeeESI = policy.employee_esi_percentage > 0
        ? Math.round(earnedBase * policy.employee_esi_percentage / 100)
        : (policy.employee_esi_fixed || 0);
      const labourWelfareEmployee = policy.labour_welfare_employee || 0;
      
      const empTotalDeductions = employeePF + employeeESI + labourWelfareEmployee +
                                (salary.late_penalty || 0) + (salary.absent_deduction || 0) + 
                                (salary.unpaid_leave_deduction || 0) + (salary.advance_recovery || 0) + 
                                (salary.other_deductions || 0);
      
      totalGross += grossEarnings;
      totalDeductions += empTotalDeductions;
      totalNet += (grossEarnings - empTotalDeductions);
    }

    doc.setFillColor(248, 250, 252);
    doc.roundedRect(14, y, 182, 22, 2, 2, 'F');
    
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(71, 85, 105);
    
    // Left: Employees
    doc.text('Total Employees', 20, y + 8);
    doc.setFontSize(16);
    doc.setTextColor(79, 70, 229);
    doc.text(String(salaries.length), 20, y + 16);
    
    // Center: Gross
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text('Gross Payroll', 75, y + 8);
    doc.setFontSize(16);
    doc.setTextColor(34, 197, 94);
    const grossLakh = (totalGross / 100000).toFixed(2);
    doc.text(`Rs.${grossLakh}L`, 75, y + 16);
    
    // Right: Deductions
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text('Total Deductions', 135, y + 8);
    doc.setFontSize(16);
    doc.setTextColor(239, 68, 68);
    const dedLakh = (totalDeductions / 100000).toFixed(2);
    doc.text(`Rs.${dedLakh}L`, 135, y + 16);

    y += 30;

    // ===== NET PAYROLL HIGHLIGHT =====
    doc.setFillColor(79, 70, 229);
    doc.roundedRect(14, y, 182, 12, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    doc.text('NET PAYROLL (TAKE HOME)', 20, y + 8);
    doc.setFontSize(14);
    const netLakh = (totalNet / 100000).toFixed(2);
    doc.text(`Rs.${netLakh}L`, 185, y + 8, { align: 'right' });

    y += 20;

    // ===== EMPLOYEE SALARY TABLE =====
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('EMPLOYEE SALARY BREAKDOWN', 14, y);
    y += 6;

    // Table header
    doc.setFillColor(79, 70, 229);
    doc.rect(14, y, 182, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7);
    doc.text('Employee', 16, y + 5.5);
    doc.text('Attend', 65, y + 5.5, { align: 'center' });
    doc.text('Base', 90, y + 5.5, { align: 'right' });
    doc.text('Deduct', 118, y + 5.5, { align: 'right' });
    doc.text('Net', 145, y + 5.5, { align: 'right' });
    doc.text('CTC', 172, y + 5.5, { align: 'right' });
    doc.text('Sts', 192, y + 5.5, { align: 'right' });
    y += 8;

    doc.setTextColor(0, 0, 0);
    doc.setFont(undefined, 'normal');

    const rowHeight = 6;
    const rowsPerPage = 22;
    let rowCount = 0;

    for (const salary of salaries) {
      // Check if we need a new page
      if (rowCount >= rowsPerPage) {
        doc.addPage();
        y = 20;
        rowCount = 0;
        
        // Redraw header on new page
        doc.setFillColor(79, 70, 229);
        doc.rect(14, y, 182, 8, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(7);
        doc.setFont(undefined, 'bold');
        doc.text('Employee', 16, y + 5.5);
        doc.text('Attend', 65, y + 5.5, { align: 'center' });
        doc.text('Base', 90, y + 5.5, { align: 'right' });
        doc.text('Deduct', 118, y + 5.5, { align: 'right' });
        doc.text('Net', 145, y + 5.5, { align: 'right' });
        doc.text('CTC', 172, y + 5.5, { align: 'right' });
        doc.text('Sts', 192, y + 5.5, { align: 'right' });
        y += 8;
        doc.setTextColor(0, 0, 0);
        doc.setFont(undefined, 'normal');
      }

      // Zebra striping
      if (rowCount % 2 === 0) {
        doc.setFillColor(249, 250, 251);
        doc.rect(14, y, 182, rowHeight, 'F');
      }

      // Calculate real-time attendance
      const policy = allPolicies.find(p => p.user_email === salary.employee_email && p.is_active);
      const empAttendance = attendanceRecords.filter(a => a.user_email === salary.employee_email);
      const presentCount = empAttendance.filter(a => a.status === 'present' || a.status === 'checked_out' || a.status === 'work_from_home').length;
      const absentCount = empAttendance.filter(a => a.status === 'absent').length;
      const halfDayCount = empAttendance.filter(a => a.status === 'half_day').length;
      const leaveCount = empAttendance.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;
      
      const [year, monthNum] = month.split('-');
      const totalDaysInMonth = new Date(parseInt(year), parseInt(monthNum), 0).getDate();
      let weekoffCount = 0;
      for (let day = 1; day <= totalDaysInMonth; day++) {
        const date = new Date(parseInt(year), parseInt(monthNum) - 1, day);
        if (date.getDay() === 1) weekoffCount++;
      }
      
      const paidAbsentCount = Math.min(absentCount, 1);
      const unpaidAbsentCount = Math.max(0, absentCount - 1);
      const effectivePresentCount = presentCount + paidAbsentCount;
      
      // Calculate real-time base salary, deductions, and net
      let baseSalary = 0;
      let totalDeductions = 0;
      let netSalary = 0;
      
      if (policy) {
        const paidDays = presentCount + weekoffCount + leaveCount + paidAbsentCount + (halfDayCount * 0.5);
        const basicPerDay = (policy.basic_salary || 0) / totalDaysInMonth;
        const hraPerDay = (policy.hra || 0) / totalDaysInMonth;
        const taPerDay = (policy.travelling_allowance || 0) / totalDaysInMonth;
        const ceaPerDay = (policy.children_education_allowance || 0) / totalDaysInMonth;
        const fiPerDay = (policy.fixed_incentive || 0) / totalDaysInMonth;
        baseSalary = Math.round(basicPerDay * paidDays) + Math.round(hraPerDay * paidDays) + 
                    Math.round(taPerDay * paidDays) + Math.round(ceaPerDay * paidDays) + 
                    Math.round(fiPerDay * paidDays) + (policy.employer_incentive || 0);
        
        // Add adjustments to get gross
        const adjustments = (salary.incentive || 0) + (salary.bonus || 0) + 
                           (salary.overtime_amount || 0) + (salary.reimbursement || 0) + 
                           (salary.allowances || 0);
        const grossEarnings = baseSalary + adjustments;
        
        // Calculate deductions
        const employeePF = policy.employee_pf_percentage > 0
          ? Math.round(baseSalary * policy.employee_pf_percentage / 100)
          : (policy.employee_pf_fixed || 0);
        const employeeESI = policy.employee_esi_percentage > 0
          ? Math.round(baseSalary * policy.employee_esi_percentage / 100)
          : (policy.employee_esi_fixed || 0);
        const labourWelfareEmployee = policy.labour_welfare_employee || 0;
        
        totalDeductions = employeePF + employeeESI + labourWelfareEmployee +
                         (salary.late_penalty || 0) + (salary.absent_deduction || 0) + 
                         (salary.unpaid_leave_deduction || 0) + (salary.advance_recovery || 0) + 
                         (salary.other_deductions || 0);
        
        netSalary = grossEarnings - totalDeductions;
      } else {
        baseSalary = salary.base_earned_salary || 0;
        totalDeductions = salary.total_deductions || 0;
        netSalary = salary.net_salary || 0;
      }
      
      // Calculate CTC
      let monthlyCTC = 0;
      if (policy) {
        const monthlyGross = (policy.basic_salary || 0) + (policy.hra || 0) + (policy.travelling_allowance || 0) + 
                           (policy.children_education_allowance || 0) + (policy.fixed_incentive || 0);
        const employerPF = policy.employer_pf_percentage > 0 
          ? Math.round(monthlyGross * policy.employer_pf_percentage / 100)
          : (policy.employer_pf_fixed || 0);
        const employerESI = policy.employer_esi_percentage > 0
          ? Math.round(monthlyGross * policy.employer_esi_percentage / 100)
          : (policy.employer_esi_fixed || 0);
        const exGratia = policy.ex_gratia_percentage > 0
          ? Math.round((policy.basic_salary || 0) * policy.ex_gratia_percentage / 100)
          : (policy.ex_gratia_fixed || 0);
        const totalEmployerContribution = employerPF + employerESI + (policy.labour_welfare_employer || 0) + 
                                        exGratia + (policy.employer_incentive || 0);
        monthlyCTC = monthlyGross + totalEmployerContribution;
      }

      doc.setFontSize(7);
      doc.setTextColor(30, 41, 59);

      // Get proper name from mapping or fallback to salary record
      const employeeName = emailToName[salary.employee_email?.toLowerCase()] || salary.employee_name || salary.employee_email;
      // Name (truncate if too long)
      const name = employeeName.length > 28 
        ? employeeName.substring(0, 25) + '...'
        : employeeName;
      doc.text(name, 16, y + 4);
      
      // Attendance summary
      doc.setTextColor(100, 116, 139);
      doc.setFontSize(6);
      doc.text(`P:${effectivePresentCount} A:${unpaidAbsentCount} W:${weekoffCount}`, 65, y + 4, { align: 'center' });
      
      // Base Salary
      doc.setTextColor(34, 197, 94);
      doc.setFont(undefined, 'bold');
      doc.setFontSize(7);
      const baseStr = Math.round(baseSalary || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      doc.text(`Rs.${baseStr}`, 90, y + 4, { align: 'right' });
      
      // Deductions
      doc.setTextColor(239, 68, 68);
      const dedStr = Math.round(totalDeductions || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      doc.text(`Rs.${dedStr}`, 118, y + 4, { align: 'right' });
      
      // Net
      doc.setTextColor(79, 70, 229);
      const netStr = Math.round(netSalary || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      doc.text(`Rs.${netStr}`, 145, y + 4, { align: 'right' });
      
      // CTC
      doc.setTextColor(147, 51, 234);
      if (monthlyCTC > 0) {
        const ctcStr = Math.round(monthlyCTC || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        doc.text(`Rs.${ctcStr}`, 172, y + 4, { align: 'right' });
      } else {
        doc.text('-', 172, y + 4, { align: 'right' });
      }
      
      // Status badge
      doc.setFont(undefined, 'normal');
      const statusColors = {
        paid: [34, 197, 94],
        approved: [59, 130, 246],
        locked: [251, 146, 60],
        draft: [148, 163, 184]
      };
      const color = statusColors[salary.status] || [148, 163, 184];
      doc.setFillColor(...color);
      doc.roundedRect(180, y + 1, 14, 4.5, 1, 1, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(6);
      doc.text(salary.status.substring(0, 3).toUpperCase(), 187, y + 4, { align: 'center' });
      
      y += rowHeight;
      rowCount++;
    }

    y += 10;

    // ===== FOOTER =====
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      doc.setFont(undefined, 'normal');
      doc.text('This is a confidential salary report. Handle with care.', 105, 287, { align: 'center' });
      doc.text(`Page ${i} of ${pageCount}`, 196, 290, { align: 'right' });
    }

    // Convert to base64
    const pdfOutput = doc.output('arraybuffer');
    const base64 = btoa(String.fromCharCode(...new Uint8Array(pdfOutput)));

    return Response.json({
      success: true,
      pdf_base64: base64,
      filename: `salary-report-${month}${status && status !== 'all' ? `-${status}` : ''}.pdf`,
      summary: {
        total_employees: salaries.length,
        total_gross: totalGross,
        total_deductions: totalDeductions,
        total_net: totalNet
      }
    });

  } catch (error) {
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});