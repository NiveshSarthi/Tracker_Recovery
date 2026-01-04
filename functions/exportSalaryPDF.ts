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
    const attendanceRecords = await base44.entities.Attendance.filter({
      date: { $gte: `${month}-01`, $lte: `${month}-31` }
    });

    // Fetch policies
    const policies = await base44.entities.SalaryPolicy.list();

    // Fetch adjustments
    const adjustments = await base44.entities.SalaryAdjustment.filter({ month });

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
          baseSalary: 0, adjustments: 0, gross: 0, totalDeductions: 0, net: 0, hasPolicy: false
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
      
      // CTC 1: Based on salary policy only (full month salary, not pro-rated, including employer contributions)
      const fullMonthGross = (policy.basic_salary || 0) + (policy.hra || 0) + 
                             (policy.travelling_allowance || 0) + (policy.children_education_allowance || 0) + 
                             (policy.fixed_incentive || 0) + (policy.employer_incentive || 0);
      
      // Employer contributions for CTC calculation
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

    // Filter salaries
    let filteredSalaries = salaries;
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

    // Create PDF
    const doc = new jsPDF('l', 'pt', 'a4'); // Landscape orientation
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Modern gradient header background
    doc.setFillColor(79, 70, 229); // Indigo
    doc.rect(0, 0, pageWidth, 120, 'F');
    
    // Add decorative shapes
    doc.setFillColor(99, 102, 241);
    doc.circle(50, 40, 30, 'F');
    doc.setFillColor(139, 92, 246);
    doc.circle(pageWidth - 50, 40, 25, 'F');
    
    // Title with shadow effect
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(28);
    doc.setFont('helvetica', 'bold');
    doc.text('PAYROLL REPORT', pageWidth / 2, 50, { align: 'center' });
    
    // Subtitle
    doc.setFontSize(14);
    doc.setFont('helvetica', 'normal');
    doc.text(`${new Date(month + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`, pageWidth / 2, 75, { align: 'center' });
    
    // Date badge
    doc.setFillColor(255, 255, 255, 0.2);
    doc.roundedRect(pageWidth / 2 - 80, 85, 160, 25, 3, 3, 'F');
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, pageWidth / 2, 100, { align: 'center' });

    // Summary cards at top
    const totalGross = filteredSalaries.reduce((sum, s) => {
      const calc = calculateEmployeeSalary(s.employee_email);
      return sum + (calc.hasPolicy ? calc.gross : 0);
    }, 0);
    
    const totalNet = filteredSalaries.reduce((sum, s) => {
      const calc = calculateEmployeeSalary(s.employee_email);
      return sum + (calc.hasPolicy ? calc.net : 0);
    }, 0);
    
    const totalDeductions = totalGross - totalNet;

    // Info cards
    const cardY = 140;
    const cardWidth = 180;
    const cardHeight = 80;
    const cardSpacing = 20;
    const totalCardsWidth = (cardWidth * 4) + (cardSpacing * 3);
    let cardX = (pageWidth - totalCardsWidth) / 2;

    // Card 1: Employees
    doc.setFillColor(59, 130, 246);
    doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 5, 5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text('Total Employees', cardX + cardWidth / 2, cardY + 25, { align: 'center' });
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text(filteredSalaries.length.toString(), cardX + cardWidth / 2, cardY + 55, { align: 'center' });

    // Card 2: Gross
    cardX += cardWidth + cardSpacing;
    doc.setFillColor(16, 185, 129);
    doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 5, 5, 'F');
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text('Gross Payroll', cardX + cardWidth / 2, cardY + 25, { align: 'center' });
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text(`₹${(totalGross / 100000).toFixed(1)}L`, cardX + cardWidth / 2, cardY + 55, { align: 'center' });

    // Card 3: Deductions
    cardX += cardWidth + cardSpacing;
    doc.setFillColor(239, 68, 68);
    doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 5, 5, 'F');
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text('Total Deductions', cardX + cardWidth / 2, cardY + 25, { align: 'center' });
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text(`₹${(totalDeductions / 100000).toFixed(1)}L`, cardX + cardWidth / 2, cardY + 55, { align: 'center' });

    // Card 4: Net
    cardX += cardWidth + cardSpacing;
    doc.setFillColor(168, 85, 247);
    doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 5, 5, 'F');
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text('Net Payable', cardX + cardWidth / 2, cardY + 25, { align: 'center' });
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text(`₹${(totalNet / 100000).toFixed(1)}L`, cardX + cardWidth / 2, cardY + 55, { align: 'center' });

    // Table section
    let startY = 250;
    
    // Table header background
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(30, startY - 20, pageWidth - 60, 35, 3, 3, 'F');
    
    // Table headers with icons
    const headers = ['Employee', 'Days', 'Pres.', 'Abs.', 'Paid', 'Base', 'Adj.', 'Gross', 'Ded.', 'Net', 'CTC/M', 'Status'];
    const colWidths = [100, 35, 35, 35, 35, 55, 40, 55, 50, 60, 55, 50];
    let startX = 40;

    doc.setTextColor(51, 65, 85);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    headers.forEach((header, i) => {
      doc.text(header.toUpperCase(), startX, startY);
      startX += colWidths[i];
    });

    // Table rows with alternating colors
    startY += 25;
    doc.setFont('helvetica', 'normal');
    let rowIndex = 0;
    
    filteredSalaries.forEach((salary) => {
      const calc = calculateEmployeeSalary(salary.employee_email);
      
      if (!calc.hasPolicy) return;

      // Check if we need a new page
      if (startY > pageHeight - 80) {
        doc.addPage();
        
        // Repeat header on new page
        doc.setFillColor(79, 70, 229);
        doc.rect(0, 0, pageWidth, 60, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(18);
        doc.setFont('helvetica', 'bold');
        doc.text('PAYROLL REPORT (continued)', pageWidth / 2, 35, { align: 'center' });
        
        startY = 80;
        doc.setFillColor(241, 245, 249);
        doc.roundedRect(30, startY - 20, pageWidth - 60, 35, 3, 3, 'F');
        
        startX = 40;
        doc.setTextColor(51, 65, 85);
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        headers.forEach((header, i) => {
          doc.text(header.toUpperCase(), startX, startY);
          startX += colWidths[i];
        });
        startY += 25;
        doc.setFont('helvetica', 'normal');
        rowIndex = 0;
      }

      // Alternating row background
      if (rowIndex % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(30, startY - 12, pageWidth - 60, 18, 'F');
      }

      startX = 40;
      doc.setTextColor(51, 65, 85);
      
      const rowData = [
        { text: (salary.employee_name || '').substring(0, 14), color: [51, 65, 85] },
        { text: calc.totalDays.toString(), color: [99, 102, 241] },
        { text: calc.effectivePresent.toString(), color: [16, 185, 129] },
        { text: calc.unpaidAbsent.toString(), color: [239, 68, 68] },
        { text: calc.paidDays.toFixed(1), color: [99, 102, 241] },
        { text: '₹' + (calc.baseSalary / 1000).toFixed(1) + 'K', color: [51, 65, 85] },
        { text: '₹' + (calc.adjustments / 1000).toFixed(1) + 'K', color: [234, 179, 8] },
        { text: '₹' + (calc.gross / 1000).toFixed(1) + 'K', color: [16, 185, 129] },
        { text: '₹' + (calc.totalDeductions / 1000).toFixed(1) + 'K', color: [239, 68, 68] },
        { text: '₹' + (calc.net / 1000).toFixed(1) + 'K', color: [168, 85, 247] },
        { text: '₹' + (calc.monthlyCTC2 / 1000).toFixed(1) + 'K', color: [79, 70, 229] },
        { text: salary.status || 'draft', color: [100, 116, 139] }
      ];

      doc.setFontSize(8);
      rowData.forEach((data, i) => {
        doc.setTextColor(data.color[0], data.color[1], data.color[2]);
        if (i === 0) doc.setFont('helvetica', 'bold');
        else doc.setFont('helvetica', 'normal');
        doc.text(data.text, startX, startY);
        startX += colWidths[i];
      });

      startY += 18;
      rowIndex++;
    });

    // Footer with totals
    startY += 20;
    doc.setFillColor(79, 70, 229);
    doc.roundedRect(30, startY - 5, pageWidth - 60, 60, 5, 5, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    
    const summaryX = pageWidth / 2 - 200;
    doc.text('SUMMARY', summaryX, startY + 15);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Employees: ${filteredSalaries.length}`, summaryX, startY + 35);
    
    doc.text(`Gross: ₹${totalGross.toLocaleString()}`, summaryX + 150, startY + 35);
    doc.text(`Deductions: ₹${totalDeductions.toLocaleString()}`, summaryX + 300, startY + 35);
    
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(`NET PAYABLE: ₹${totalNet.toLocaleString()}`, summaryX + 150, startY + 15);

    // Generate PDF as base64
    const pdfBase64 = doc.output('datauristring').split(',')[1];
    
    return Response.json({
      pdf_base64: pdfBase64,
      filename: `salary_report_${month}.pdf`
    });

  } catch (error) {
    console.error('PDF Export Error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});