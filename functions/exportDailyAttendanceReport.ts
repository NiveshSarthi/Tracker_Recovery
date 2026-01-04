import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import { jsPDF } from 'npm:jspdf@2.5.2';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { date } = await req.json();
    
    const records = await base44.entities.Attendance.filter({ date });
    const allUsers = await base44.entities.User.list();
    const departments = await base44.entities.Department.list();

    // Calculate metrics
    const total = allUsers.length;
    const present = records.filter(r => ['present', 'checked_out', 'work_from_home'].includes(r.status)).length;
    const absent = records.filter(r => r.status === 'absent').length;
    const onLeave = records.filter(r => ['leave', 'sick_leave', 'casual_leave'].includes(r.status)).length;
    const late = records.filter(r => r.is_late).length;
    const earlyCheckout = records.filter(r => r.is_early_checkout).length;
    const wfh = records.filter(r => r.status === 'work_from_home').length;
    const halfDay = records.filter(r => r.status === 'half_day').length;
    const missingPunches = records.filter(r => r.status === 'checked_in' || !r.check_out_time).length;
    const avgHours = records.length > 0 ? (records.reduce((sum, r) => sum + (r.total_hours || 0), 0) / records.length).toFixed(1) : 0;
    const attendanceRate = total > 0 ? ((present / total) * 100).toFixed(1) : 0;
    const punctualityRate = present > 0 ? (((present - late) / present) * 100).toFixed(1) : 0;

    // Late arrivals
    const lateArrivals = records
      .filter(r => r.is_late)
      .map(r => {
        const usr = allUsers.find(u => u.email === r.user_email);
        return { name: usr?.full_name || r.user_email, delay: r.late_minutes || 0, checkIn: r.check_in_time };
      })
      .sort((a, b) => b.delay - a.delay)
      .slice(0, 10);

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();

    // Header
    doc.setFillColor(79, 70, 229);
    doc.rect(0, 0, pageWidth, 50, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.setFont(undefined, 'bold');
    doc.text('DAILY ATTENDANCE REPORT', pageWidth / 2, 25, { align: 'center' });
    doc.setFontSize(12);
    doc.setFont(undefined, 'normal');
    doc.text(new Date(date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }), pageWidth / 2, 38, { align: 'center' });

    // Summary Cards
    doc.setTextColor(0, 0, 0);
    let y = 60;
    
    const cards = [
      { label: 'Total', value: total, color: [59, 130, 246] },
      { label: 'Present', value: present, color: [34, 197, 94] },
      { label: 'Absent', value: absent, color: [239, 68, 68] },
      { label: 'On Leave', value: onLeave, color: [168, 85, 247] }
    ];

    cards.forEach((card, i) => {
      const x = 15 + (i * 45);
      doc.setFillColor(...card.color);
      doc.roundedRect(x, y, 40, 30, 3, 3, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.text(card.label, x + 20, y + 10, { align: 'center' });
      doc.setFontSize(18);
      doc.setFont(undefined, 'bold');
      doc.text(String(card.value), x + 20, y + 23, { align: 'center' });
    });

    y = 105;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    doc.text(`Late: ${late} | Early Checkout: ${earlyCheckout} | WFH: ${wfh} | Half Day: ${halfDay}`, 15, y);
    doc.text(`Avg Hours: ${avgHours}h | Missing Punches: ${missingPunches}`, 15, y + 7);
    doc.text(`Attendance Rate: ${attendanceRate}% | Punctuality: ${punctualityRate}%`, 15, y + 14);

    // Late Arrivals
    if (lateArrivals.length > 0) {
      y += 30;
      doc.setFontSize(12);
      doc.setFont(undefined, 'bold');
      doc.text('Late Arrivals (Top 10)', 15, y);
      y += 10;

      doc.setFontSize(9);
      doc.setFont(undefined, 'bold');
      doc.text('Rank', 20, y);
      doc.text('Employee', 35, y);
      doc.text('Check-in', 120, y);
      doc.text('Delay', 160, y);
      y += 7;

      doc.setFont(undefined, 'normal');
      lateArrivals.forEach((item, i) => {
        if (y > 270) {
          doc.addPage();
          y = 20;
        }
        doc.text(String(i + 1), 20, y);
        doc.text(item.name.substring(0, 35), 35, y);
        doc.text(item.checkIn || '-', 120, y);
        doc.setTextColor(239, 68, 68);
        doc.text(`+${item.delay} min`, 160, y);
        doc.setTextColor(0, 0, 0);
        y += 7;
      });
    }

    const pdfBase64 = doc.output('datauristring').split(',')[1];
    return Response.json({ pdf_base64: pdfBase64, filename: `daily_attendance_${date}.pdf` });

  } catch (error) {
    console.error('PDF Export Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});