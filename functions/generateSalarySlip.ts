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

    // Generate PDF with modern design
    const doc = new jsPDF();
    let y = 0;

    // ===== MODERN HEADER WITH GRADIENT =====
    // Dark gradient background
    doc.setFillColor(79, 70, 229); // Indigo
    doc.rect(0, 0, 210, 50, 'F');
    
    // Accent stripe
    doc.setFillColor(168, 85, 247); // Purple
    doc.rect(0, 0, 210, 3, 'F');
    
    // Company name (top left)
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont(undefined, 'bold');
    doc.text('YOUR COMPANY', 14, 15);
    
    // Salary Slip title (large, center)
    doc.setFontSize(28);
    doc.text('💰 SALARY SLIP', 105, 30, { align: 'center' });
    
    // Month subtitle
    doc.setFontSize(11);
    doc.setFont(undefined, 'normal');
    const monthName = new Date(salary.month + '-01').toLocaleString('default', { month: 'long', year: 'numeric' });
    doc.text(monthName.toUpperCase(), 105, 42, { align: 'center' });

    y = 60;
    doc.setTextColor(0, 0, 0);

    // ===== EMPLOYEE INFO CARD =====
    doc.setFillColor(248, 250, 252); // Light gray bg
    doc.roundedRect(14, y, 182, 28, 3, 3, 'F');
    
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(71, 85, 105); // Slate
    doc.text('EMPLOYEE', 20, y + 8);
    
    doc.setFont(undefined, 'normal');
    doc.setFontSize(9);
    doc.text(`Name: ${salary.employee_name}`, 20, y + 14);
    doc.text(`ID: ${salary.employee_email}`, 20, y + 19);
    if (salary.department) {
      doc.text(`Department: ${salary.department}`, 20, y + 24);
    }
    
    // Status badge on right
    const statusColors = {
      paid: [34, 197, 94],
      approved: [59, 130, 246],
      draft: [148, 163, 184]
    };
    const statusColor = statusColors[salary.status] || [148, 163, 184];
    doc.setFillColor(...statusColor);
    doc.roundedRect(160, y + 6, 30, 8, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.setFont(undefined, 'bold');
    doc.text(salary.status.toUpperCase(), 175, y + 11, { align: 'center' });

    y += 38;
    doc.setTextColor(0, 0, 0);

    // ===== ATTENDANCE VISUAL CARDS =====
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('ATTENDANCE OVERVIEW', 14, y);
    y += 8;

    const attendanceMetrics = [
      { label: 'Working', value: salary.total_working_days || 0, color: [79, 70, 229], icon: '📅' },
      { label: 'Present', value: salary.present_days || 0, color: [34, 197, 94], icon: '✓' },
      { label: 'Leave (P)', value: salary.paid_leave_days || 0, color: [59, 130, 246], icon: '🏖' },
      { label: 'Leave (U)', value: salary.unpaid_leave_days || 0, color: [251, 146, 60], icon: '⚠' },
      { label: 'Absent', value: salary.absent_days || 0, color: [239, 68, 68], icon: '✗' },
      { label: 'Half Day', value: salary.half_days || 0, color: [168, 85, 247], icon: '◐' },
    ];

    const cardWidth = 28;
    const cardHeight = 22;
    const gap = 3;
    let xPos = 14;

    attendanceMetrics.forEach(metric => {
      // Card background
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(xPos, y, cardWidth, cardHeight, 2, 2, 'F');
      
      // Colored top bar
      doc.setFillColor(...metric.color);
      doc.roundedRect(xPos, y, cardWidth, 3, 2, 2, 'F');
      
      // Icon & Label
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.setFont(undefined, 'normal');
      doc.text(metric.label, xPos + cardWidth/2, y + 9, { align: 'center' });
      
      // Value
      doc.setFontSize(13);
      doc.setFont(undefined, 'bold');
      doc.setTextColor(...metric.color);
      doc.text(String(metric.value), xPos + cardWidth/2, y + 17, { align: 'center' });
      
      xPos += cardWidth + gap;
    });

    y += 32;

    // ===== EARNINGS VS DEDUCTIONS (MODERN TABLE) =====
    doc.setFillColor(79, 70, 229);
    doc.rect(14, y, 182, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    doc.text('💵 EARNINGS', 20, y + 5.5);
    doc.text('💸 DEDUCTIONS', 110, y + 5.5);
    y += 8;

    // Alternating row background
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(9);
    doc.setFont(undefined, 'normal');

    const earnings = [
      ['Base Salary', salary.base_earned_salary || 0],
      ['Overtime', salary.overtime_amount || 0],
      ['Bonus', salary.bonus || 0],
      ['Incentive', salary.incentive || 0],
      ['Reimbursement', salary.reimbursement || 0],
      ['Allowances', salary.allowances || 0]
    ].filter(([, amount]) => amount > 0);

    const deductions = [
      ['Late Penalty', salary.late_penalty || 0],
      ['Absent Deduction', salary.absent_deduction || 0],
      ['Advance Recovery', salary.advance_recovery || 0],
      ['Other Deductions', salary.other_deductions || 0],
      ['PF', salary.pf_amount || 0],
      ['ESI', salary.esi_amount || 0],
      ['TDS', salary.tds_amount || 0]
    ].filter(([, amount]) => amount > 0);

    const maxRows = Math.max(earnings.length, deductions.length, 1);
    const rowHeight = 6;

    for (let i = 0; i < maxRows; i++) {
      // Zebra striping
      if (i % 2 === 0) {
        doc.setFillColor(249, 250, 251);
        doc.rect(14, y, 86, rowHeight, 'F');
        doc.rect(110, y, 86, rowHeight, 'F');
      }

      if (earnings[i]) {
        doc.setTextColor(71, 85, 105);
        doc.text(earnings[i][0], 18, y + 4.5);
        doc.setTextColor(34, 197, 94);
        doc.setFont(undefined, 'bold');
        doc.text(`₹${earnings[i][1].toLocaleString()}`, 96, y + 4.5, { align: 'right' });
        doc.setFont(undefined, 'normal');
      }
      
      if (deductions[i]) {
        doc.setTextColor(71, 85, 105);
        doc.text(deductions[i][0], 114, y + 4.5);
        doc.setTextColor(239, 68, 68);
        doc.setFont(undefined, 'bold');
        doc.text(`₹${deductions[i][1].toLocaleString()}`, 192, y + 4.5, { align: 'right' });
        doc.setFont(undefined, 'normal');
      }
      
      y += rowHeight;
    }

    y += 4;

    // Summary row with colored backgrounds
    doc.setFillColor(34, 197, 94);
    doc.roundedRect(14, y, 86, 10, 2, 2, 'F');
    doc.setFillColor(239, 68, 68);
    doc.roundedRect(110, y, 86, 10, 2, 2, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.text('Gross Salary', 18, y + 6.5);
    doc.text(`₹${(salary.gross_salary || 0).toLocaleString()}`, 96, y + 6.5, { align: 'right' });
    doc.text('Total Deductions', 114, y + 6.5);
    doc.text(`₹${(salary.total_deductions || 0).toLocaleString()}`, 192, y + 6.5, { align: 'right' });

    y += 18;

    // ===== NET SALARY HIGHLIGHT BOX =====
    // Gradient-like effect with overlapping rectangles
    doc.setFillColor(79, 70, 229);
    doc.roundedRect(14, y, 182, 24, 4, 4, 'F');
    doc.setFillColor(168, 85, 247);
    doc.rect(14, y, 182, 4, 'F');
    
    // Decorative corner accents
    doc.setFillColor(255, 255, 255, 0.2);
    doc.circle(20, y + 6, 3, 'F');
    doc.circle(190, y + 18, 3, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.setFont(undefined, 'normal');
    doc.text('NET SALARY (TAKE HOME)', 105, y + 10, { align: 'center' });
    
    doc.setFontSize(20);
    doc.setFont(undefined, 'bold');
    doc.text(`₹${(salary.net_salary || 0).toLocaleString()}`, 105, y + 19, { align: 'center' });

    y += 32;

    // ===== ADDITIONAL INFO (if present) =====
    if (salary.notes || salary.overtime_hours > 0 || salary.late_count > 0) {
      doc.setFillColor(254, 243, 199); // Yellow tint
      doc.roundedRect(14, y, 182, 'auto', 2, 2, 'F');
      doc.setFontSize(8);
      doc.setTextColor(120, 53, 15);
      let noteY = y + 6;
      
      if (salary.overtime_hours > 0) {
        doc.text(`⏱ Overtime Hours: ${salary.overtime_hours}h`, 18, noteY);
        noteY += 5;
      }
      if (salary.late_count > 0) {
        doc.text(`⚠ Late Arrivals: ${salary.late_count}`, 18, noteY);
        noteY += 5;
      }
      if (salary.notes) {
        doc.text(`📝 Notes: ${salary.notes}`, 18, noteY);
        noteY += 5;
      }
      
      y = noteY + 4;
    }

    // ===== FOOTER =====
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.setFont(undefined, 'normal');
    doc.text('This is a computer-generated salary slip. For queries, contact HR.', 105, 282, { align: 'center' });
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, 14, 288);
    doc.text(`Payment: ${salary.payment_mode}`, 196, 288, { align: 'right' });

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