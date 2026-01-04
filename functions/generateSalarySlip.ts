import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import { jsPDF } from 'npm:jspdf';

// Convert number to words (Indian Rupees)
function numberToWords(num) {
  if (num === 0) return 'Zero Only';
  
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  
  function convertLessThanThousand(n) {
    if (n === 0) return '';
    if (n < 10) return ones[n];
    if (n < 20) return teens[n - 10];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
    return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + convertLessThanThousand(n % 100) : '');
  }
  
  if (num < 1000) return 'Rupees ' + convertLessThanThousand(num) + ' Only';
  
  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  const remainder = num;
  
  let result = 'Rupees ';
  if (crore > 0) result += convertLessThanThousand(crore) + ' Crore ';
  if (lakh > 0) result += convertLessThanThousand(lakh) + ' Lakh ';
  if (thousand > 0) result += convertLessThanThousand(thousand) + ' Thousand ';
  if (remainder > 0) result += convertLessThanThousand(remainder);
  
  return result.trim() + ' Only';
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { salary_record_id } = await req.json();

    if (!salary_record_id) {
      return Response.json({ error: 'Salary record ID required' }, { status: 400 });
    }

    // Fetch salary record
    const salaryRecords = await base44.asServiceRole.entities.SalaryRecord.filter({ id: salary_record_id });
    if (salaryRecords.length === 0) {
      return Response.json({ error: 'Salary record not found' }, { status: 404 });
    }
    const salary = salaryRecords[0];

    // Fetch employee details
    const employees = await base44.asServiceRole.entities.User.filter({ email: salary.employee_email });
    const employee = employees[0];

    // Fetch salary policy to get full monthly amounts
    const policies = await base44.asServiceRole.entities.SalaryPolicy.filter({
      user_email: salary.employee_email,
      is_active: true
    });
    const policy = policies[0];

    // Fetch WorkDay records and attendance for this month
    const [year, month] = salary.month.split('-');
    const startDate = `${year}-${month}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const endDate = `${year}-${month}-${lastDay}`;
    
    const workDays = await base44.asServiceRole.entities.WorkDay.filter({
      user_email: salary.employee_email,
      date: { $gte: startDate, $lte: endDate }
    });

    const attendanceRecords = await base44.asServiceRole.entities.Attendance.filter({
      user_email: salary.employee_email,
      date: { $gte: startDate, $lte: endDate }
    });

    // Fetch UserInvitation for department and location
    const invitations = await base44.asServiceRole.entities.UserInvitation.filter({ 
      email: salary.employee_email,
      status: 'accepted'
    });
    const invitation = invitations[0];

    // Fetch department info
    let departmentName = 'N/A';
    if (invitation?.department_id) {
      const departments = await base44.asServiceRole.entities.Department.filter({ id: invitation.department_id });
      if (departments.length > 0) {
        departmentName = departments[0].name;
      }
    }

    // Generate PDF matching the Bony Polymers sample format
    const doc = new jsPDF();
    let y = 10;

    // ===== BORDER =====
    doc.setLineWidth(0.5);
    doc.rect(10, 10, 190, 277);

    // ===== HEADER =====
    doc.setFontSize(18);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(0, 0, 0);
    doc.text('NIVESH Sarthi', 105, 25, { align: 'center' });
    
    const monthName = new Date(salary.month + '-01').toLocaleString('default', { month: 'long', year: 'numeric' });
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    doc.text(`Payslip for the month of ${monthName}`, 105, 40, { align: 'center' });

    y = 50;
    doc.setTextColor(0, 0, 0);

    // ===== EMPLOYEE DETAILS (LEFT) AND BANK DETAILS (RIGHT) =====
    // Draw dividing line
    doc.line(10, y, 200, y);
    y += 2;
    
    // Left column - Employee Info
    doc.setFontSize(9);
    doc.setFont(undefined, 'normal');
    const leftX = 15;
    const rightX = 110;
    let leftY = y + 7;
    let rightY = y + 7;
    
    doc.text(`Employee Name:`, leftX, leftY);
    doc.text(salary.employee_name, leftX + 35, leftY);
    leftY += 6;

    doc.text(`Employee ID:`, leftX, leftY);
    doc.text(employee?.id?.substring(0, 8) || 'N/A', leftX + 35, leftY);
    leftY += 6;

    doc.text(`Join Date:`, leftX, leftY);
    doc.text(employee?.created_date ? new Date(employee.created_date).toLocaleDateString('en-GB') : 'N/A', leftX + 35, leftY);
    leftY += 6;
    
    doc.text(`Designation:`, leftX, leftY);
    // Fetch from UserInvitation if not in User entity
    let designation = employee?.job_title || employee?.designation || 'N/A';
    if (designation === 'N/A') {
      const invitations = await base44.asServiceRole.entities.UserInvitation.filter({ 
        email: salary.employee_email,
        status: 'accepted'
      });
      if (invitations.length > 0) {
        designation = invitations[0].job_title || 'N/A';
      }
    }
    doc.text(designation, leftX + 35, leftY);
    leftY += 6;
    
    doc.text(`Department:`, leftX, leftY);
    doc.text(departmentName, leftX + 35, leftY);
    leftY += 6;
    
    doc.text(`Location:`, leftX, leftY);
    doc.text(invitation?.territory || 'N/A', leftX + 35, leftY);
    leftY += 6;
    
    // Calculate paid days same as Salary page
    const presentCount = attendanceRecords.filter(a => a.status === 'present' || a.status === 'checked_out' || a.status === 'work_from_home').length;
    const halfDayCount = attendanceRecords.filter(a => a.status === 'half_day').length;
    const paidLeaveCount = attendanceRecords.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;
    const absentCount = attendanceRecords.filter(a => a.status === 'absent').length;
    
    // Calculate weekoff count (Mondays only)
    const totalDaysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();
    let weekoffCount = 0;
    for (let day = 1; day <= totalDaysInMonth; day++) {
      const date = new Date(parseInt(year), parseInt(month) - 1, day);
      if (date.getDay() === 1) weekoffCount++;
    }
    
    // First absent day is paid
    const paidAbsentDays = Math.min(absentCount, 1);
    
    // Calculate paid days (present + weekoff + paid leaves + first absent + half days counted as 0.5)
    const paidDays = presentCount + weekoffCount + paidLeaveCount + paidAbsentDays + (halfDayCount * 0.5);
    const effectiveWorkDays = Math.round(paidDays - weekoffCount);
    
    doc.text(`Paid Days:`, leftX, leftY);
    doc.text(`${Math.round(paidDays)} (${effectiveWorkDays} + ${weekoffCount})`, leftX + 35, leftY);
    leftY += 6;
    
    doc.text(`Days In Month:`, leftX, leftY);
    doc.text(String(totalDaysInMonth), leftX + 35, leftY);
    leftY += 6;
    
    // Calculate and display per day rate × paid days (use exact decimal value)
    if (policy) {
      const monthlyGross = (policy.basic_salary || 0) + (policy.hra || 0) + 
                          (policy.travelling_allowance || 0) + 
                          (policy.children_education_allowance || 0) + 
                          (policy.fixed_incentive || 0);
      const perDayRate = monthlyGross / totalDaysInMonth;
      const calculatedSalary = Math.round(perDayRate * paidDays);
      
      doc.text(`Per Day Rate:`, leftX, leftY);
      doc.text(`₹${perDayRate.toFixed(2)}`, leftX + 35, leftY);
      leftY += 6;
      
      doc.text(`Calculated (${paidDays.toFixed(1)} × ₹${perDayRate.toFixed(2)}):`, leftX, leftY);
      doc.text(`₹${calculatedSalary.toLocaleString()}`, leftX + 35, leftY);
      leftY += 6;
    }
    
    doc.text(`Leaving Date:`, leftX, leftY);
    doc.text('', leftX + 35, leftY);
    leftY += 6;
    
    // Calculate CTC values
    if (policy) {
      const monthlyGross = (policy.basic_salary || 0) + (policy.hra || 0) + 
                          (policy.travelling_allowance || 0) + 
                          (policy.children_education_allowance || 0) + 
                          (policy.fixed_incentive || 0) + 
                          (policy.employer_incentive || 0);
      
      // Employer contributions
      const employerPF = (policy.employer_pf_percentage > 0) 
        ? Math.round(monthlyGross * (policy.employer_pf_percentage / 100))
        : (policy.employer_pf_fixed || 0);
      
      const employerESI = (policy.employer_esi_percentage > 0)
        ? Math.round(monthlyGross * (policy.employer_esi_percentage / 100))
        : (policy.employer_esi_fixed || 0);
      
      const employerLWF = policy.labour_welfare_employer || 0;
      
      const exGratia = (policy.ex_gratia_percentage > 0)
        ? Math.round((policy.basic_salary || 0) * (policy.ex_gratia_percentage / 100))
        : (policy.ex_gratia_fixed || 0);
      
      // CTC 1: Policy-based (without adjustments)
      const monthlyCTC1 = monthlyGross + employerPF + employerESI + employerLWF + exGratia;
      const yearlyCTC1 = monthlyCTC1 * 12;
      
      // Fetch adjustments
      const adjustments = await base44.asServiceRole.entities.SalaryAdjustment.filter({
        employee_email: salary.employee_email,
        month: salary.month,
        status: 'approved'
      });
      
      const adjustmentAmount = adjustments.reduce((total, adj) => {
        if (['bonus', 'incentive', 'reimbursement', 'allowance'].includes(adj.adjustment_type)) {
          return total + (adj.amount || 0);
        } else {
          return total - Math.abs(adj.amount || 0);
        }
      }, 0);
      
      // CTC 2: With adjustments
      const monthlyCTC2 = monthlyCTC1 + adjustmentAmount;
      const yearlyCTC2 = monthlyCTC2 * 12;
      
      // Display CTC information
      doc.setFont(undefined, 'bold');
      doc.text(`CTC Details:`, leftX, leftY);
      leftY += 6;
      
      doc.setFont(undefined, 'normal');
      doc.text(`CTC 1 (Policy):`, leftX, leftY);
      leftY += 5;
      doc.setFontSize(8);
      doc.text(`  Monthly: ₹${monthlyCTC1.toLocaleString()}`, leftX, leftY);
      leftY += 4;
      doc.text(`  Yearly: ₹${yearlyCTC1.toLocaleString()}`, leftX, leftY);
      leftY += 6;
      
      doc.setFontSize(9);
      doc.text(`CTC 2 (With Adj):`, leftX, leftY);
      leftY += 5;
      doc.setFontSize(8);
      doc.text(`  Monthly: ₹${monthlyCTC2.toLocaleString()}`, leftX, leftY);
      leftY += 4;
      doc.text(`  Yearly: ₹${yearlyCTC2.toLocaleString()}`, leftX, leftY);
      leftY += 6;
      
      doc.setFontSize(9);
    }
    
    // Right column - Bank Details
    doc.text(`Bank Name:`, rightX, rightY);
    doc.text('N/A', rightX + 35, rightY);
    rightY += 6;
    
    doc.text(`Bank Account No:`, rightX, rightY);
    doc.text('N/A', rightX + 35, rightY);
    rightY += 6;
    
    doc.text(`PF No:`, rightX, rightY);
    doc.text('N/A', rightX + 35, rightY);
    rightY += 6;
    
    doc.text(`UAN:`, rightX, rightY);
    doc.text('N/A', rightX + 35, rightY);
    rightY += 6;
    
    doc.text(`ESI No:`, rightX, rightY);
    doc.text('N/A', rightX + 35, rightY);
    rightY += 6;
    
    doc.text(`PAN No:`, rightX, rightY);
    doc.text('N/A', rightX + 35, rightY);
    rightY += 6;
    
    doc.text(`LOP:`, rightX, rightY);
    doc.text(String((salary.unpaid_leave_days || 0) + (salary.absent_days || 0)), rightX + 35, rightY);

    y = Math.max(leftY, rightY) + 5;
    doc.setTextColor(0, 0, 0);

    // ===== EARNINGS AND DEDUCTIONS TABLE =====
    // Draw top border
    doc.line(10, y, 200, y);
    y += 2;

    // Table headers
    doc.setFontSize(9);
    doc.setFont(undefined, 'bold');
    
    // Earnings header
    doc.text('Earnings', 15, y + 5);
    doc.text('Full', 70, y + 5, { align: 'right' });
    doc.text('Actual', 95, y + 5, { align: 'right' });
    
    // Deductions header
    doc.text('Deductions', 110, y + 5);
    doc.text('Actual', 190, y + 5, { align: 'right' });
    
    y += 8;
    doc.line(10, y, 200, y);
    y += 2;

    // Get full monthly amounts from policy (not earned amounts)
    const fullBasic = policy?.basic_salary || 0;
    const fullHra = policy?.hra || 0;
    const fullTa = policy?.travelling_allowance || 0;
    const fullCea = policy?.children_education_allowance || 0;
    const fullFi = policy?.fixed_incentive || 0;
    const fullEmployerIncentive = policy?.employer_incentive || 0;
    const fullMobile = 0; // Add if needed
    
    const fullTotal = fullBasic + fullHra + fullTa + fullCea + fullFi + fullEmployerIncentive + fullMobile;

    // Calculate actual earned amounts based on paid days (with first absent day as paid logic)
    const actualTotalDaysInMonth = new Date(year, month, 0).getDate();
    
    // Real-time attendance calculation with first absent day as paid logic
    const presentCount = attendanceRecords.filter(a => a.status === 'present' || a.status === 'checked_out' || a.status === 'work_from_home').length;
    const halfDayCount = attendanceRecords.filter(a => a.status === 'half_day').length;
    const paidLeaveCount = attendanceRecords.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;
    const absentCount = attendanceRecords.filter(a => a.status === 'absent').length;

    // Calculate weekoff count (Mondays only) - same as Salary page
    let weekoffCount = 0;
    for (let day = 1; day <= totalDaysInMonth; day++) {
      const date = new Date(parseInt(year), parseInt(month) - 1, day);
      if (date.getDay() === 1) weekoffCount++;
    }

    // First absent day is paid
    const paidAbsentDays = Math.min(absentCount, 1);

    // Calculate paid days with first absent as paid and Monday weekoffs
    const paidDays = presentCount + weekoffCount + paidLeaveCount + paidAbsentDays + (halfDayCount * 0.5);
    const daysRatio = actualTotalDaysInMonth > 0 ? paidDays / actualTotalDaysInMonth : 0;
    
    // Actual earned amounts (prorated based on days worked)
    const actualBasic = Math.round(fullBasic * daysRatio);
    const actualHra = Math.round(fullHra * daysRatio);
    const actualTa = Math.round(fullTa * daysRatio);
    const actualCea = Math.round(fullCea * daysRatio);
    const actualFi = Math.round(fullFi * daysRatio);
    const actualEmployerIncentive = fullEmployerIncentive; // Always fixed, not prorated
    
    const actualTotal = actualBasic + actualHra + actualTa + actualCea + actualFi + actualEmployerIncentive +
                       (salary.allowances || 0) + (salary.bonus || 0) + (salary.incentive || 0) + (salary.reimbursement || 0);

    // Earnings rows - show full monthly and actual earned
    doc.setFont(undefined, 'normal');
    const earningsData = [];
    
    // Always show basic components
    if (fullBasic > 0) earningsData.push(['BASIC', fullBasic, actualBasic]);
    if (fullHra > 0) earningsData.push(['HRA', fullHra, actualHra]);
    if (fullTa > 0) earningsData.push(['TRAVELLING ALLOWANCE', fullTa, actualTa]);
    if (fullCea > 0) earningsData.push(['CHILDREN EDUCATION ALLOWANCE', fullCea, actualCea]);
    if (fullFi > 0) earningsData.push(['FIXED INCENTIVE', fullFi, actualFi]);
    
    // Employer incentive - always fixed amount (show same in both columns)
    if (fullEmployerIncentive > 0) {
      earningsData.push(['EMPLOYER INCENTIVE (Fixed)', fullEmployerIncentive, actualEmployerIncentive]);
    }

    // Additional earnings (variable - only show in actual column)
    if (salary.allowances > 0) {
      earningsData.push(['MOBILE ALLOWANCE', 0, salary.allowances]);
    }
    if (salary.bonus > 0) {
      earningsData.push(['BONUS', 0, salary.bonus]);
    }
    if (salary.incentive > 0) {
      earningsData.push(['INCENTIVE', 0, salary.incentive]);
    }
    if (salary.reimbursement > 0) {
      earningsData.push(['REIMBURSEMENT', 0, salary.reimbursement]);
    }

    // Calculate deductions based on earned amounts
    const earnedGross = actualBasic + actualHra + actualTa + actualCea + actualFi;
    
    let calculatedPF = 0;
    let calculatedESI = 0;
    let calculatedLWF = 0;
    
    if (policy) {
      // Calculate PF
      if (policy.employee_pf_percentage > 0) {
        calculatedPF = Math.round(earnedGross * policy.employee_pf_percentage / 100);
      } else if (policy.employee_pf_fixed > 0) {
        calculatedPF = Math.round(policy.employee_pf_fixed * daysRatio);
      }
      
      // Calculate ESI
      if (policy.employee_esi_percentage > 0) {
        calculatedESI = Math.round(earnedGross * policy.employee_esi_percentage / 100);
      } else if (policy.employee_esi_fixed > 0) {
        calculatedESI = Math.round(policy.employee_esi_fixed * daysRatio);
      }
      
      // Calculate LWF
      if (policy.labour_welfare_employee > 0) {
        calculatedLWF = Math.round(policy.labour_welfare_employee * daysRatio);
      }
    }
    
    // Deductions data
    const deductionsData = [];

    if (calculatedPF > 0) deductionsData.push(['PF', calculatedPF]);
    if (calculatedESI > 0) deductionsData.push(['ESI', calculatedESI]);
    if (calculatedLWF > 0) deductionsData.push(['LABOUR WELFARE FUND', calculatedLWF]);
    if (salary.advance_recovery > 0) deductionsData.push(['SALARY ADVANCE', salary.advance_recovery]);
    if (salary.tds_amount > 0) deductionsData.push(['TDS', salary.tds_amount]);
    if (salary.late_penalty > 0) deductionsData.push(['LATE PENALTY', salary.late_penalty]);
    if (salary.absent_deduction > 0) deductionsData.push(['ABSENT DEDUCTION', salary.absent_deduction]);
    if (salary.unpaid_leave_deduction > 0) deductionsData.push(['UNPAID LEAVE DEDUCTION', salary.unpaid_leave_deduction]);
    if (salary.other_deductions > 0) deductionsData.push(['OTHER DEDUCTIONS', salary.other_deductions]);

    const maxRows = Math.max(earningsData.length, deductionsData.length);
    const rowHeight = 6;

    for (let i = 0; i < maxRows; i++) {
      if (earningsData[i]) {
        const [label, full, actual] = earningsData[i];
        doc.text(label, 15, y + 4);
        if (full > 0) {
          doc.text(full.toFixed(2), 70, y + 4, { align: 'right' });
        }
        doc.text(actual.toFixed(2), 95, y + 4, { align: 'right' });
      }
      
      if (deductionsData[i]) {
        const [label, amount] = deductionsData[i];
        doc.text(label, 110, y + 4);
        doc.text(amount.toFixed(2), 190, y + 4, { align: 'right' });
      }
      
      y += rowHeight;
    }

    // Totals row
    y += 2;
    doc.line(10, y, 200, y);
    y += 2;
    
    doc.setFont(undefined, 'bold');
    doc.text('Total Earnings:Rs.', 15, y + 5);
    if (fullTotal > 0) {
      doc.text(fullTotal.toFixed(2), 70, y + 5, { align: 'right' });
    }
    doc.text(actualTotal.toFixed(2), 95, y + 5, { align: 'right' });
    
    const totalDeductions = deductionsData.reduce((sum, [, amt]) => sum + amt, 0);
    doc.text('Total Deductions:Rs.', 110, y + 5);
    doc.text(totalDeductions.toFixed(2), 190, y + 5, { align: 'right' });

    y += 10;
    doc.line(10, y, 200, y);
    y += 2;

    // ===== NET PAY =====
    const netPay = actualTotal - totalDeductions;
    
    doc.setFont(undefined, 'bold');
    doc.setFontSize(10);
    doc.text(`Net Pay for the month ( Total Earnings - Total Deductions):`, 15, y + 5);
    doc.setFontSize(12);
    doc.text(netPay.toFixed(2), 180, y + 5, { align: 'right' });
    
    y += 10;
    doc.line(10, y, 200, y);
    y += 2;
    
    // Amount in words
    doc.setFont(undefined, 'italic');
    doc.setFontSize(9);
    const amountInWords = numberToWords(Math.round(netPay));
    doc.text(`(${amountInWords})`, 15, y + 5);

    y += 10;
    doc.line(10, y, 200, y);
    y += 5;

    // ===== FOOTER =====
    doc.setFontSize(8);
    doc.setTextColor(0, 0, 0);
    doc.setFont(undefined, 'normal');
    doc.text('This is a system generated payslip and does not require signature.', 105, y + 5, { align: 'center' });

    // Convert to base64
    const pdfOutput = doc.output('arraybuffer');
    const base64 = btoa(String.fromCharCode(...new Uint8Array(pdfOutput)));

    return Response.json({
      success: true,
      pdf_base64: base64,
      filename: `Payslip_NIVESH_Sarthi_${salary.employee_name.replace(/\s+/g, '_')}_${salary.month}.pdf`
    });

  } catch (error) {
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});