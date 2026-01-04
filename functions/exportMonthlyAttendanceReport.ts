import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import { jsPDF } from 'npm:jspdf@2.5.2';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { month } = await req.json();
    const [year, monthNum] = month.split('-');
    const totalDays = new Date(parseInt(year), parseInt(monthNum), 0).getDate();
    const workingDays = Math.floor(totalDays * 6 / 7); // Approximate

    const records = await base44.entities.Attendance.filter({
      date: { $gte: `${month}-01`, $lte: `${month}-31` }
    });
    const allUsers = await base44.entities.User.list();
    const departments = await base44.entities.Department.list();

    // Calculate user stats
    const userStats = {};
    allUsers.forEach(usr => {
      const userRecords = records.filter(r => r.user_email === usr.email);
      const present = userRecords.filter(r => ['present', 'checked_out', 'work_from_home'].includes(r.status)).length;
      const absent = userRecords.filter(r => r.status === 'absent').length;
      const lateMarks = userRecords.filter(r => r.is_late).length;
      const totalHours = userRecords.reduce((sum, r) => sum + (r.total_hours || 0), 0);
      const avgHours = userRecords.length > 0 ? totalHours / userRecords.length : 0;
      const attendanceRate = workingDays > 0 ? ((present / workingDays) * 100).toFixed(1) : 0;
      const regularityScore = Math.max(0, 100 - (absent * 5) - (lateMarks * 2));

      userStats[usr.email] = {
        name: usr.full_name || usr.email,
        present, absent, lateMarks, avgHours, attendanceRate: parseFloat(attendanceRate), regularityScore
      };
    });

    const totalPresent = Object.values(userStats).reduce((sum, u) => sum + u.present, 0);
    const totalAbsent = Object.values(userStats).reduce((sum, u) => sum + u.absent, 0);
    const totalLateMarks = Object.values(userStats).reduce((sum, u) => sum + u.lateMarks, 0);
    const avgAttendanceRate = allUsers.length > 0 ? (Object.values(userStats).reduce((sum, u) => sum + u.attendanceRate, 0) / allUsers.length).toFixed(1) : 0;
    const absenteeismRate = (workingDays * allUsers.length) > 0 ? ((totalAbsent / (workingDays * allUsers.length)) * 100).toFixed(1) : 0;

    // Top performers
    const topPerformers = Object.entries(userStats).sort((a, b) => b[1].regularityScore - a[1].regularityScore).slice(0, 5);

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();

    // Header
    doc.setFillColor(79, 70, 229);
    doc.rect(0, 0, pageWidth, 50, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.setFont(undefined, 'bold');
    doc.text('MONTHLY ATTENDANCE REPORT', pageWidth / 2, 25, { align: 'center' });
    doc.setFontSize(12);
    doc.setFont(undefined, 'normal');
    doc.text(new Date(`${month}-01`).toLocaleDateString('en-US', { year: 'numeric', month: 'long' }), pageWidth / 2, 38, { align: 'center' });

    // Summary Cards
    let y = 60;
    const cards = [
      { label: 'Working Days', value: workingDays, color: [99, 102, 241] },
      { label: 'Attendance', value: `${avgAttendanceRate}%`, color: [34, 197, 94] },
      { label: 'Absenteeism', value: `${absenteeismRate}%`, color: [239, 68, 68] },
      { label: 'Late Marks', value: totalLateMarks, color: [245, 158, 11] }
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

    // Top Performers
    y = 110;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    doc.text('Top Performers', 15, y);
    y += 10;

    doc.setFontSize(9);
    doc.setFont(undefined, 'bold');
    doc.text('Rank', 20, y);
    doc.text('Employee', 35, y);
    doc.text('Present', 110, y);
    doc.text('Attendance', 140, y);
    doc.text('Score', 170, y);
    y += 7;

    doc.setFont(undefined, 'normal');
    topPerformers.forEach(([email, stats], i) => {
      doc.text(String(i + 1), 20, y);
      doc.text(stats.name.substring(0, 30), 35, y);
      doc.text(String(stats.present), 110, y);
      doc.text(`${stats.attendanceRate}%`, 140, y);
      doc.setTextColor(34, 197, 94);
      doc.text(String(stats.regularityScore), 170, y);
      doc.setTextColor(0, 0, 0);
      y += 7;
    });

    const pdfBase64 = doc.output('datauristring').split(',')[1];
    return Response.json({ pdf_base64: pdfBase64, filename: `monthly_attendance_${month}.pdf` });

  } catch (error) {
    console.error('PDF Export Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});