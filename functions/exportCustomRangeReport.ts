import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import { jsPDF } from 'npm:jspdf@2.5.2';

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
    const allUsers = await base44.entities.User.list();
    const departments = await base44.entities.Department.list();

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

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();

    // Header
    doc.setFillColor(79, 70, 229);
    doc.rect(0, 0, pageWidth, 50, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.setFont(undefined, 'bold');
    doc.text('CUSTOM DATE RANGE REPORT', pageWidth / 2, 25, { align: 'center' });
    doc.setFontSize(12);
    doc.setFont(undefined, 'normal');
    doc.text(`${startD.toLocaleDateString()} - ${endD.toLocaleDateString()} (${totalDays} days)`, pageWidth / 2, 38, { align: 'center' });

    // Summary Cards
    let y = 60;
    const cards = [
      { label: 'Shift Util.', value: `${shiftUtilization}%`, color: [59, 130, 246] },
      { label: 'Absent Cost', value: `₹${(absenteeismCost / 1000).toFixed(0)}K`, color: [239, 68, 68] },
      { label: 'Late Comers', value: lateComersList.length, color: [245, 158, 11] },
      { label: 'Overtime', value: overtimeList.length, color: [168, 85, 247] }
    ];

    cards.forEach((card, i) => {
      const x = 15 + (i * 45);
      doc.setFillColor(...card.color);
      doc.roundedRect(x, y, 40, 30, 3, 3, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.text(card.label, x + 20, y + 10, { align: 'center' });
      doc.setFontSize(16);
      doc.setFont(undefined, 'bold');
      doc.text(String(card.value), x + 20, y + 23, { align: 'center' });
    });

    // Late Comers
    y = 110;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    doc.text('Frequent Late Comers', 15, y);
    y += 10;

    if (lateComersList.length > 0) {
      doc.setFontSize(9);
      doc.setFont(undefined, 'bold');
      doc.text('Rank', 20, y);
      doc.text('Employee', 35, y);
      doc.text('Late Count', 130, y);
      doc.text('Attendance', 160, y);
      y += 7;

      doc.setFont(undefined, 'normal');
      lateComersList.forEach(([email, stats], i) => {
        if (y > 270) {
          doc.addPage();
          y = 20;
        }
        doc.text(String(i + 1), 20, y);
        doc.text(stats.name.substring(0, 35), 35, y);
        doc.setTextColor(239, 68, 68);
        doc.text(String(stats.late), 130, y);
        doc.setTextColor(0, 0, 0);
        doc.text(`${stats.attendanceRate}%`, 160, y);
        y += 7;
      });
    } else {
      doc.setFontSize(9);
      doc.text('No late arrivals during this period', 20, y);
      y += 10;
    }

    // Overtime
    y += 10;
    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    doc.text('High Overtime Employees', 15, y);
    y += 10;

    if (overtimeList.length > 0) {
      doc.setFontSize(9);
      doc.setFont(undefined, 'bold');
      doc.text('Rank', 20, y);
      doc.text('Employee', 35, y);
      doc.text('Overtime (h)', 130, y);
      y += 7;

      doc.setFont(undefined, 'normal');
      overtimeList.forEach(([email, stats], i) => {
        if (y > 270) {
          doc.addPage();
          y = 20;
        }
        doc.text(String(i + 1), 20, y);
        doc.text(stats.name.substring(0, 35), 35, y);
        doc.setTextColor(59, 130, 246);
        doc.text(stats.overtime.toFixed(1), 130, y);
        doc.setTextColor(0, 0, 0);
        y += 7;
      });
    } else {
      doc.setFontSize(9);
      doc.text('No overtime recorded during this period', 20, y);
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