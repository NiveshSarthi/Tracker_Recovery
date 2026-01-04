import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import { jsPDF } from 'npm:jspdf@2.5.2';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { month, filters } = await req.json();

    // Fetch all salary records for the month
    const salaries = await base44.entities.SalaryRecord.filter({ month }, '-employee_name');
    
    // Fetch attendance records for calculations
    const [year, monthNum] = month.split('-');
    const lastDay = new Date(parseInt(year), parseInt(monthNum), 0).getDate();
    const attendanceRecords = await base44.entities.Attendance.filter({
      date: { $gte: `${month}-01`, $lte: `${month}-${String(lastDay).padStart(2, '0')}` }
    });

    // Fetch policies
    const policies = await base44.entities.SalaryPolicy.list();

    // Fetch adjustments
    const adjustments = await base44.entities.SalaryAdjustment.filter({ month });
    
    // Fetch all users for DOJ
    const allUsersForDOJ = await base44.entities.User.list();

    // Helper function to calculate employee salary
    const calculateEmployeeSalary = (employeeEmail) => {
      const policy = policies.find(p => p.user_email === employeeEmail && p.is_active);
      const salary = salaries.find(s => s.employee_email === employeeEmail);
      const empAttendance = attendanceRecords.filter(a => a.user_email === employeeEmail);
      
      const [year, monthNum] = month.split('-');
      const totalDays = new Date(parseInt(year), parseInt(monthNum), 0).getDate();
      
      const present = empAttendance.filter(a => ['present', 'checked_out', 'work_from_home'].includes(a.status)).length;
      const absent = empAttendance.filter(a => a.status === 'absent').length;
      const halfDay = empAttendance.filter(a => a.status === 'half_day').length;
      const paidLeave = empAttendance.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;
      const weekoff = empAttendance.filter(a => a.status === 'weekoff').length;
      const holiday = empAttendance.filter(a => a.status === 'holiday').length;
      
      const paidAbsent = Math.min(absent, 1);
      const unpaidAbsent = Math.max(0, absent - 1);
      const effectivePresent = present + paidAbsent;
      const paidDays = present + weekoff + holiday + paidLeave + paidAbsent + (halfDay * 0.5);
      const notMarked = totalDays - empAttendance.length;
      
      if (!policy) {
        return {
          totalDays, present, absent, unpaidAbsent, effectivePresent, halfDay, paidLeave,
          weekoff, holiday, paidDays, notMarked,
          baseSalary: 0, adjustments: 0, gross: 0, totalDeductions: 0, net: 0, hasPolicy: false,
          monthlyCTC1: 0, yearlyCTC1: 0, monthlyCTC2: 0, yearlyCTC2: 0
        };
      }
      
      const basicPerDay = (policy.basic_salary || 0) / totalDays;
      const hraPerDay = (policy.hra || 0) / totalDays;
      const taPerDay = (policy.travelling_allowance || 0) / totalDays;
      const ceaPerDay = (policy.children_education_allowance || 0) / totalDays;
      const fiPerDay = (policy.fixed_incentive || 0) / totalDays;
      
      const earnedBasic = Math.round(basicPerDay * paidDays);
      const earnedHra = Math.round(hraPerDay * paidDays);
      const earnedTa = Math.round(taPerDay * paidDays);
      const earnedCea = Math.round(ceaPerDay * paidDays);
      const earnedFi = Math.round(fiPerDay * paidDays);
      const empIncentive = policy.employer_incentive || 0;
      
      const baseSalary = earnedBasic + earnedHra + earnedTa + earnedCea + earnedFi + empIncentive;
      
      // CTC 1: Based on salary policy only
      const fullMonthGross = (policy.basic_salary || 0) + (policy.hra || 0) + 
                             (policy.travelling_allowance || 0) + (policy.children_education_allowance || 0) + 
                             (policy.fixed_incentive || 0) + (policy.employer_incentive || 0);
      
      const employerPF = (policy.employer_pf_percentage > 0) 
        ? Math.round(fullMonthGross * (policy.employer_pf_percentage / 100))
        : (policy.employer_pf_fixed || 0);
      
      const employerESI = (policy.employer_esi_percentage > 0)
        ? Math.round(fullMonthGross * (policy.employer_esi_percentage / 100))
        : (policy.employer_esi_fixed || 0);
      
      const employerLWF = policy.labour_welfare_employer || 0;
      
      const exGratia = (policy.ex_gratia_percentage > 0)
        ? Math.round((policy.basic_salary || 0) * (policy.ex_gratia_percentage / 100))
        : (policy.ex_gratia_fixed || 0);
      
      const monthlyCTC1 = fullMonthGross + employerPF + employerESI + employerLWF + exGratia;
      const yearlyCTC1 = monthlyCTC1 * 12;
      
      const employeeAdjustments = adjustments.filter(adj => 
        adj.employee_email === employeeEmail && adj.status === 'approved'
      );
      
      const adjustmentsTotal = employeeAdjustments.reduce((total, adj) => {
        if (['bonus', 'incentive', 'reimbursement', 'allowance'].includes(adj.adjustment_type)) {
          return total + (adj.amount || 0);
        } else {
          return total - Math.abs(adj.amount || 0);
        }
      }, 0);
      
      const gross = baseSalary + adjustmentsTotal;
      
      // CTC 2: Including adjustments
      const monthlyCTC2 = monthlyCTC1 + adjustmentsTotal;
      const yearlyCTC2 = monthlyCTC2 * 12;
      
      const empPF = policy.employee_pf_percentage > 0
        ? Math.round(earnedBasic * policy.employee_pf_percentage / 100)
        : (policy.employee_pf_fixed || 0) * (paidDays / totalDays);
      const empESI = policy.employee_esi_percentage > 0
        ? Math.round(baseSalary * policy.employee_esi_percentage / 100)
        : (policy.employee_esi_fixed || 0) * (paidDays / totalDays);
      const lwf = (policy.labour_welfare_employee || 0) * (paidDays / totalDays);
      
      const totalDeductions = empPF + empESI + lwf + 
                             (salary?.advance_recovery || 0) + (salary?.other_deductions || 0);
      
      const net = gross - totalDeductions;
      
      return {
        totalDays, present, absent, unpaidAbsent, effectivePresent, halfDay, paidLeave,
        weekoff, holiday, paidDays, notMarked,
        baseSalary, adjustments: adjustmentsTotal, gross, totalDeductions, net, hasPolicy: true,
        monthlyCTC1, yearlyCTC1, monthlyCTC2, yearlyCTC2
      };
    };

    // Exclude specific users
    const excludedUsers = ['Nivesh Sarthi', 'Rahul Kushwaha', 'Satpal', 'Tech NS', 'Sachin'];
    
    // Filter salaries
    let filteredSalaries = salaries.filter(s => !excludedUsers.includes(s.employee_name));
    if (filters?.search) {
      const searchLower = filters.search.toLowerCase();
      filteredSalaries = filteredSalaries.filter(s => 
        s.employee_name?.toLowerCase().includes(searchLower) ||
        s.employee_email?.toLowerCase().includes(searchLower)
      );
    }
    if (filters?.status && filters.status !== 'all') {
      filteredSalaries = filteredSalaries.filter(s => s.status === filters.status);
    }

    // Create PDF with innovative design
    const doc = new jsPDF('l', 'pt', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // ========== COVER PAGE ==========
    // Gradient background with diagonal stripes
    doc.setFillColor(79, 70, 229);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
    
    // Diagonal stripes pattern
    doc.setFillColor(99, 102, 241);
    for (let i = 0; i < 20; i++) {
      doc.rect(-100 + (i * 60), -50, 40, pageHeight + 100, 'F');
    }
    
    // Semi-transparent overlay
    doc.setFillColor(0, 0, 0);
    doc.setGState(doc.GState({ opacity: 0.15 }));
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
    doc.setGState(doc.GState({ opacity: 1 }));
    
    // Decorative circles
    doc.setFillColor(168, 85, 247);
    doc.setGState(doc.GState({ opacity: 0.3 }));
    doc.circle(100, 100, 80, 'F');
    doc.circle(pageWidth - 100, pageHeight - 100, 120, 'F');
    doc.circle(pageWidth / 2, 150, 60, 'F');
    doc.setGState(doc.GState({ opacity: 1 }));
    
    // Main title with shadow
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(48);
    doc.setFont('helvetica', 'bold');
    doc.text('PAYROLL', pageWidth / 2, 200, { align: 'center' });
    doc.setFontSize(56);
    doc.text('REPORT', pageWidth / 2, 260, { align: 'center' });
    
    // Month badge with rounded corners
    const monthText = new Date(month + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase();
    doc.setFillColor(255, 255, 255);
    doc.setGState(doc.GState({ opacity: 0.2 }));
    doc.roundedRect(pageWidth / 2 - 150, 300, 300, 60, 30, 30, 'F');
    doc.setGState(doc.GState({ opacity: 1 }));
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text(monthText, pageWidth / 2, 340, { align: 'center' });
    
    // Calculate totals for cover page
    const totalGross = filteredSalaries.reduce((sum, s) => {
      const calc = calculateEmployeeSalary(s.employee_email);
      return sum + (calc.hasPolicy ? calc.gross : 0);
    }, 0);
    
    const totalNet = filteredSalaries.reduce((sum, s) => {
      const calc = calculateEmployeeSalary(s.employee_email);
      return sum + (calc.hasPolicy ? calc.net : 0);
    }, 0);
    
    const totalDeductions = totalGross - totalNet;
    
    // Summary metrics in cards
    const cardY = 400;
    const cardWidth = 200;
    const cardHeight = 100;
    const cardSpacing = 30;
    const totalWidth = (cardWidth * 3) + (cardSpacing * 2);
    let cardX = (pageWidth - totalWidth) / 2;
    
    // Card 1: Employees
    doc.setFillColor(255, 255, 255);
    doc.setGState(doc.GState({ opacity: 0.15 }));
    doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 15, 15, 'F');
    doc.setGState(doc.GState({ opacity: 1 }));
    doc.setFontSize(14);
    doc.setFont('helvetica', 'normal');
    doc.text('TOTAL EMPLOYEES', cardX + cardWidth / 2, cardY + 35, { align: 'center' });
    doc.setFontSize(36);
    doc.setFont('helvetica', 'bold');
    doc.text(filteredSalaries.length.toString(), cardX + cardWidth / 2, cardY + 75, { align: 'center' });
    
    // Card 2: Gross
    cardX += cardWidth + cardSpacing;
    doc.setFillColor(255, 255, 255);
    doc.setGState(doc.GState({ opacity: 0.15 }));
    doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 15, 15, 'F');
    doc.setGState(doc.GState({ opacity: 1 }));
    doc.setFontSize(14);
    doc.setFont('helvetica', 'normal');
    doc.text('GROSS PAYROLL', cardX + cardWidth / 2, cardY + 35, { align: 'center' });
    doc.setFontSize(28);
    doc.setFont('helvetica', 'bold');
    doc.text(totalGross.toLocaleString(), cardX + cardWidth / 2, cardY + 75, { align: 'center' });
    
    // Card 3: Net
    cardX += cardWidth + cardSpacing;
    doc.setFillColor(255, 255, 255);
    doc.setGState(doc.GState({ opacity: 0.15 }));
    doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 15, 15, 'F');
    doc.setGState(doc.GState({ opacity: 1 }));
    doc.setFontSize(14);
    doc.setFont('helvetica', 'normal');
    doc.text('NET PAYABLE', cardX + cardWidth / 2, cardY + 35, { align: 'center' });
    doc.setFontSize(28);
    doc.setFont('helvetica', 'bold');
    doc.text(totalNet.toLocaleString(), cardX + cardWidth / 2, cardY + 75, { align: 'center' });
    
    // Footer with generation date
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Generated on ${new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}`, pageWidth / 2, 540, { align: 'center' });
    
    // ========== DETAILED PAGES ==========
    doc.addPage();
    
    let currentY = 40;
    let pageNumber = 1;
    
    const drawPageHeader = () => {
      // Gradient header bar
      doc.setFillColor(79, 70, 229);
      doc.rect(0, 0, pageWidth, 80, 'F');
      
      doc.setFillColor(99, 102, 241);
      for (let i = 0; i < 15; i++) {
        doc.rect(-50 + (i * 60), -10, 30, 100, 'F');
      }
      
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(20);
      doc.setFont('helvetica', 'bold');
      doc.text('EMPLOYEE PAYROLL BREAKDOWN', 40, 35);
      
      doc.setFontSize(12);
      doc.setFont('helvetica', 'normal');
      doc.text(monthText, 40, 55);
      
      doc.setFontSize(10);
      doc.text(`Page ${pageNumber}`, pageWidth - 60, 45, { align: 'right' });
    };
    
    drawPageHeader();
    currentY = 110;
    
    // Modern table with color-coded headers
    const headers = [
      { text: 'EMPLOYEE', width: 95, color: [79, 70, 229] },
      { text: 'DOJ', width: 45, color: [139, 92, 246] },
      { text: 'DAYS', width: 35, color: [99, 102, 241] },
      { text: 'PRES', width: 35, color: [16, 185, 129] },
      { text: 'ABS', width: 35, color: [239, 68, 68] },
      { text: 'PAID', width: 38, color: [59, 130, 246] },
      { text: 'BASE', width: 55, color: [99, 102, 241] },
      { text: 'ADJ', width: 45, color: [234, 179, 8] },
      { text: 'GROSS', width: 55, color: [16, 185, 129] },
      { text: 'DED', width: 50, color: [239, 68, 68] },
      { text: 'NET', width: 60, color: [168, 85, 247] },
      { text: 'CTC/M', width: 55, color: [79, 70, 229] },
      { text: 'STS', width: 50, color: [100, 116, 139] }
    ];
    
    // Draw colorful header
    let headerX = 40;
    headers.forEach(header => {
      doc.setFillColor(header.color[0], header.color[1], header.color[2]);
      doc.roundedRect(headerX, currentY - 18, header.width, 28, 5, 5, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.text(header.text, headerX + header.width / 2, currentY - 3, { align: 'center' });
      headerX += header.width;
    });
    
    currentY += 20;
    
    // Employee rows with alternating background
    let rowIndex = 0;
    filteredSalaries.forEach((salary) => {
      const calc = calculateEmployeeSalary(salary.employee_email);
      
      if (!calc.hasPolicy) return;
      
      // Check if new page needed
      if (currentY > pageHeight - 60) {
        doc.addPage();
        pageNumber++;
        drawPageHeader();
        currentY = 110;
        
        // Redraw headers
        headerX = 40;
        headers.forEach(header => {
          doc.setFillColor(header.color[0], header.color[1], header.color[2]);
          doc.roundedRect(headerX, currentY - 18, header.width, 28, 5, 5, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFontSize(8);
          doc.setFont('helvetica', 'bold');
          doc.text(header.text, headerX + header.width / 2, currentY - 3, { align: 'center' });
          headerX += header.width;
        });
        currentY += 20;
        rowIndex = 0;
      }
      
      // Alternating row background with rounded corners
      if (rowIndex % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(35, currentY - 12, pageWidth - 70, 22, 5, 5, 'F');
      }
      
      // Get DOJ for this employee
      const empUser = allUsersForDOJ.find(u => u.email === salary.employee_email);
      const doj = empUser?.date_of_joining ? new Date(empUser.date_of_joining).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) : '-';
      
      // Row data with color coding
      const rowData = [
        { text: (salary.employee_name || '').substring(0, 14), color: [30, 41, 59], bold: true },
        { text: doj, color: [139, 92, 246], bold: false },
        { text: calc.totalDays.toString(), color: [99, 102, 241], bold: false },
        { text: calc.effectivePresent.toString(), color: [16, 185, 129], bold: true },
        { text: calc.unpaidAbsent.toString(), color: [239, 68, 68], bold: true },
        { text: calc.paidDays.toString(), color: [59, 130, 246], bold: false },
        { text: calc.baseSalary.toLocaleString(), color: [51, 65, 85], bold: false },
        { text: calc.adjustments >= 0 ? '+' + calc.adjustments.toLocaleString() : calc.adjustments.toLocaleString(), color: [234, 179, 8], bold: false },
        { text: calc.gross.toLocaleString(), color: [16, 185, 129], bold: true },
        { text: calc.totalDeductions.toLocaleString(), color: [239, 68, 68], bold: false },
        { text: calc.net.toLocaleString(), color: [168, 85, 247], bold: true },
        { text: calc.monthlyCTC2.toLocaleString(), color: [79, 70, 229], bold: false },
        { text: (salary.status || 'draft').toUpperCase().substring(0, 5), color: [100, 116, 139], bold: false }
      ];
      
      let dataX = 40;
      doc.setFontSize(8);
      rowData.forEach((data, idx) => {
        doc.setTextColor(data.color[0], data.color[1], data.color[2]);
        doc.setFont('helvetica', data.bold ? 'bold' : 'normal');
        doc.text(data.text, dataX + headers[idx].width / 2, currentY, { align: 'center' });
        dataX += headers[idx].width;
      });
      
      currentY += 22;
      rowIndex++;
    });
    
    // Final summary footer
    currentY += 30;
    if (currentY > pageHeight - 100) {
      doc.addPage();
      pageNumber++;
      drawPageHeader();
      currentY = 110;
    }
    
    // Gradient footer with summary
    doc.setFillColor(79, 70, 229);
    doc.roundedRect(40, currentY, pageWidth - 80, 80, 10, 10, 'F');
    
    doc.setFillColor(99, 102, 241);
    for (let i = 0; i < 10; i++) {
      doc.circle(60 + (i * 80), currentY + 40, 20, 'F');
    }
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('PAYROLL SUMMARY', pageWidth / 2, currentY + 25, { align: 'center' });
    
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text(`Employees: ${filteredSalaries.length} | Gross: ${totalGross.toLocaleString()} | Deductions: ${totalDeductions.toLocaleString()}`, pageWidth / 2, currentY + 45, { align: 'center' });
    
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(`NET PAYABLE: ${totalNet.toLocaleString()}`, pageWidth / 2, currentY + 65, { align: 'center' });

    // Generate PDF as base64
    const pdfBase64 = doc.output('datauristring').split(',')[1];
    
    return Response.json({
      pdf_base64: pdfBase64,
      filename: `payroll_${month}.pdf`
    });

  } catch (error) {
    console.error('PDF Export Error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});