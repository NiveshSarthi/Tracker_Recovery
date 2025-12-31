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

    // Fetch policies and attendance for accurate calculations
    const allPolicies = await base44.asServiceRole.entities.SalaryPolicy.list();
    const attendanceRecords = await base44.asServiceRole.entities.Attendance.filter({
      date: { $gte: `${month}-01`, $lte: `${month}-31` }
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
    doc.text('📊 SALARY REPORT', 105, 18, { align: 'center' });
    
    const monthName = new Date(month + '-01').toLocaleString('default', { month: 'long', year: 'numeric' });
    doc.setFontSize(12);
    doc.setFont(undefined, 'normal');
    doc.text(monthName.toUpperCase(), 105, 28, { align: 'center' });
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, 105, 35, { align: 'center' });

    y = 50;
    doc.setTextColor(0, 0, 0);

    // ===== SUMMARY CARDS =====
    const totalGross = salaries.reduce((s, r) => s + (r.gross_salary || 0), 0);
    const totalNet = salaries.reduce((s, r) => s + (r.net_salary || 0), 0);
    const totalDeductions = salaries.reduce((s, r) => s + (r.total_deductions || 0), 0);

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
    doc.text(`₹${(totalGross / 100000).toFixed(2)}L`, 75, y + 16);
    
    // Right: Deductions
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text('Total Deductions', 135, y + 8);
    doc.setFontSize(16);
    doc.setTextColor(239, 68, 68);
    doc.text(`₹${(totalDeductions / 100000).toFixed(2)}L`, 135, y + 16);

    y += 30;

    // ===== NET PAYROLL HIGHLIGHT =====
    doc.setFillColor(79, 70, 229);
    doc.roundedRect(14, y, 182, 12, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    doc.text('NET PAYROLL (TAKE HOME)', 20, y + 8);
    doc.setFontSize(14);
    doc.text(`₹${(totalNet / 100000).toFixed(2)}L`, 185, y + 8, { align: 'right' });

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
        doc.setFontSize(8);
        doc.setFont(undefined, 'bold');
        doc.text('Employee', 16, y + 5.5);
        doc.text('Gross', 90, y + 5.5, { align: 'right' });
        doc.text('Deductions', 125, y + 5.5, { align: 'right' });
        doc.text('Net', 160, y + 5.5, { align: 'right' });
        doc.text('Status', 190, y + 5.5, { align: 'right' });
        y += 8;
        doc.setTextColor(0, 0, 0);
        doc.setFont(undefined, 'normal');
      }

      // Zebra striping
      if (rowCount % 2 === 0) {
        doc.setFillColor(249, 250, 251);
        doc.rect(14, y, 182, rowHeight, 'F');
      }

      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      
      // Name (truncate if too long)
      const name = salary.employee_name.length > 35 
        ? salary.employee_name.substring(0, 32) + '...'
        : salary.employee_name;
      doc.text(name, 16, y + 4);
      
      // Gross
      doc.setTextColor(34, 197, 94);
      doc.setFont(undefined, 'bold');
      doc.text(`₹${(salary.gross_salary || 0).toLocaleString()}`, 90, y + 4, { align: 'right' });
      
      // Deductions
      doc.setTextColor(239, 68, 68);
      doc.text(`₹${(salary.total_deductions || 0).toLocaleString()}`, 125, y + 4, { align: 'right' });
      
      // Net
      doc.setTextColor(79, 70, 229);
      doc.text(`₹${(salary.net_salary || 0).toLocaleString()}`, 160, y + 4, { align: 'right' });
      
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
      doc.roundedRect(172, y + 1, 22, 4.5, 1, 1, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(6);
      doc.text(salary.status.toUpperCase(), 183, y + 4, { align: 'center' });
      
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