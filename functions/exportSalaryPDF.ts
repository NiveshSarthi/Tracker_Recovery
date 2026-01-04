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
        baseSalary, adjustments: adjustmentsTotal, gross, totalDeductions, net, hasPolicy: true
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

    // Title
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('Salary Report', pageWidth / 2, 40, { align: 'center' });
    
    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.text(`Month: ${month}`, pageWidth / 2, 60, { align: 'center' });
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, pageWidth / 2, 75, { align: 'center' });

    // Table headers
    const headers = ['Name', 'Present', 'Absent', 'Paid Days', 'Base', 'Adj', 'Gross', 'Ded', 'Net', 'Status'];
    const colWidths = [120, 50, 50, 60, 70, 50, 70, 60, 80, 60];
    let startX = 40;
    let startY = 100;

    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    headers.forEach((header, i) => {
      doc.text(header, startX, startY);
      startX += colWidths[i];
    });

    // Table rows
    startY += 20;
    doc.setFont('helvetica', 'normal');
    
    filteredSalaries.forEach((salary) => {
      const calc = calculateEmployeeSalary(salary.employee_email);
      
      if (!calc.hasPolicy) return;

      // Check if we need a new page
      if (startY > pageHeight - 50) {
        doc.addPage();
        startY = 40;
        
        // Re-print headers on new page
        startX = 40;
        doc.setFont('helvetica', 'bold');
        headers.forEach((header, i) => {
          doc.text(header, startX, startY);
          startX += colWidths[i];
        });
        startY += 20;
        doc.setFont('helvetica', 'normal');
      }

      startX = 40;
      const rowData = [
        (salary.employee_name || '').substring(0, 15),
        calc.effectivePresent.toString(),
        calc.unpaidAbsent.toString(),
        calc.paidDays.toFixed(1),
        '₹' + calc.baseSalary.toLocaleString(),
        '₹' + calc.adjustments.toLocaleString(),
        '₹' + calc.gross.toLocaleString(),
        '₹' + calc.totalDeductions.toLocaleString(),
        '₹' + calc.net.toLocaleString(),
        salary.status || 'draft'
      ];

      rowData.forEach((data, i) => {
        doc.text(data, startX, startY);
        startX += colWidths[i];
      });

      startY += 15;
    });

    // Summary
    const totalGross = filteredSalaries.reduce((sum, s) => {
      const calc = calculateEmployeeSalary(s.employee_email);
      return sum + (calc.hasPolicy ? calc.gross : 0);
    }, 0);
    
    const totalNet = filteredSalaries.reduce((sum, s) => {
      const calc = calculateEmployeeSalary(s.employee_email);
      return sum + (calc.hasPolicy ? calc.net : 0);
    }, 0);

    startY += 20;
    doc.setFont('helvetica', 'bold');
    doc.text(`Total Employees: ${filteredSalaries.length}`, 40, startY);
    startY += 15;
    doc.text(`Total Gross: ₹${totalGross.toLocaleString()}`, 40, startY);
    startY += 15;
    doc.text(`Total Net Payable: ₹${totalNet.toLocaleString()}`, 40, startY);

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