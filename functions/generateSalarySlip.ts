import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import { jsPDF } from 'npm:jspdf';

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

    // Fetch WorkDay records for this month
    const [year, month] = salary.month.split('-');
    const startDate = `${year}-${month}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const endDate = `${year}-${month}-${lastDay}`;
    
    const workDays = await base44.asServiceRole.entities.WorkDay.filter({
      user_email: salary.employee_email,
      date: { $gte: startDate, $lte: endDate }
    });

    // Generate PDF
    const doc = new jsPDF();
    let y = 20;

    // Header with gradient background
    doc.setFillColor(79, 70, 229);
    doc.rect(0, 0, 210, 45, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.setFont(undefined, 'bold');
    doc.text('SALARY SLIP', 105, 20, { align: 'center' });
    
    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    const monthName = new Date(salary.month + '-01').toLocaleString('default', { month: 'long', year: 'numeric' });
    doc.text(`For the month of ${monthName}`, 105, 30, { align: 'center' });
    doc.text(`Generated on: ${new Date().toLocaleDateString()}`, 105, 37, { align: 'center' });

    y = 55;
    doc.setTextColor(0, 0, 0);

    // Employee Details
    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    doc.text('EMPLOYEE DETAILS', 14, y);
    y += 8;

    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    doc.text(`Name: ${salary.employee_name}`, 14, y);
    doc.text(`Employee ID: ${salary.employee_email}`, 120, y);
    y += 6;
    if (salary.department) {
      doc.text(`Department: ${salary.department}`, 14, y);
      y += 6;
    }
    y += 4;

    // Attendance Summary
    doc.setFont(undefined, 'bold');
    doc.text('ATTENDANCE SUMMARY', 14, y);
    y += 8;

    doc.setFont(undefined, 'normal');
    const attendanceSummary = [
      ['Working Days:', salary.working_days || 0],
      ['Present Days:', salary.present_days || 0],
      ['Paid Leave:', salary.paid_leave_days || 0],
      ['Unpaid Leave:', salary.unpaid_leave_days || 0],
      ['Absent Days:', salary.absent_days || 0],
      ['Half Days:', salary.half_days || 0],
      ['Late Count:', salary.late_count || 0],
      ['Overtime Hours:', salary.overtime_hours || 0]
    ];

    attendanceSummary.forEach(([label, value]) => {
      doc.text(label, 14, y);
      doc.text(String(value), 70, y, { align: 'right' });
      y += 6;
    });

    y += 6;

    // Earnings and Deductions Table
    doc.setFont(undefined, 'bold');
    doc.text('EARNINGS', 14, y);
    doc.text('DEDUCTIONS', 110, y);
    y += 8;

    // Draw borders
    doc.setDrawColor(200, 200, 200);
    doc.line(14, y - 3, 95, y - 3);
    doc.line(110, y - 3, 196, y - 3);

    doc.setFont(undefined, 'normal');
    const maxEarnings = 8;
    const maxDeductions = 8;
    
    const earnings = [
      ['Base Salary', salary.base_salary || 0],
      ['Overtime', salary.overtime_amount || 0],
      ['Bonus', salary.bonus || 0],
      ['Incentive', salary.incentive || 0],
      ['Reimbursement', salary.reimbursement || 0],
      ['Allowances', salary.allowances || 0]
    ].filter(([, amount]) => amount > 0);

    const deductions = [
      ['Late Penalty', salary.late_deductions || 0],
      ['Absence', salary.absence_deductions || 0],
      ['Advance', salary.advance_deduction || 0],
      ['Other Deductions', salary.other_deductions || 0],
      ['PF', salary.pf_amount || 0],
      ['ESI', salary.esi_amount || 0],
      ['TDS', salary.tds_amount || 0]
    ].filter(([, amount]) => amount > 0);

    const maxRows = Math.max(earnings.length, deductions.length, 5);

    for (let i = 0; i < maxRows; i++) {
      if (earnings[i]) {
        doc.text(earnings[i][0], 16, y);
        doc.text(`₹${earnings[i][1].toLocaleString()}`, 93, y, { align: 'right' });
      }
      if (deductions[i]) {
        doc.text(deductions[i][0], 112, y);
        doc.text(`₹${deductions[i][1].toLocaleString()}`, 194, y, { align: 'right' });
      }
      y += 6;
    }

    y += 4;
    doc.setDrawColor(100, 100, 100);
    doc.line(14, y, 95, y);
    doc.line(110, y, 196, y);
    y += 8;

    // Totals
    doc.setFont(undefined, 'bold');
    doc.text('Gross Salary:', 16, y);
    doc.text(`₹${(salary.gross_salary || 0).toLocaleString()}`, 93, y, { align: 'right' });
    
    doc.text('Total Deductions:', 112, y);
    doc.text(`₹${(salary.total_deductions || 0).toLocaleString()}`, 194, y, { align: 'right' });
    
    y += 10;

    // Net Salary Box
    doc.setFillColor(34, 197, 94);
    doc.roundedRect(14, y, 182, 15, 3, 3, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.text('NET SALARY (Take Home)', 20, y + 10);
    doc.text(`₹${(salary.net_salary || 0).toLocaleString()}`, 190, y + 10, { align: 'right' });

    y += 25;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');

    // Notes
    if (salary.notes) {
      doc.text(`Notes: ${salary.notes}`, 14, y);
      y += 10;
    }

    // Footer
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text('This is a system-generated salary slip. For queries, contact HR.', 105, 280, { align: 'center' });
    doc.text(`Status: ${salary.status}`, 14, 287);
    doc.text(`Payment Mode: ${salary.payment_mode}`, 196, 287, { align: 'right' });

    // Convert to base64
    const pdfOutput = doc.output('arraybuffer');
    const base64 = btoa(String.fromCharCode(...new Uint8Array(pdfOutput)));

    return Response.json({
      success: true,
      pdf_base64: base64,
      filename: `salary-slip-${salary.employee_email}-${salary.month}.pdf`
    });

  } catch (error) {
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});