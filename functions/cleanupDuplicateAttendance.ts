import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { month, user_email } = await req.json();

    // Determine date range
    let filter = {};
    if (month) {
      const [year, monthNum] = month.split('-');
      const startDate = `${year}-${monthNum}-01`;
      const lastDay = new Date(year, monthNum, 0).getDate();
      const endDate = `${year}-${monthNum}-${lastDay}`;
      filter.date = { $gte: startDate, $lte: endDate };
    }
    if (user_email) {
      filter.user_email = user_email;
    }

    // Fetch all attendance records
    const allRecords = await base44.asServiceRole.entities.Attendance.filter(filter);

    // Group by user_email + date + status
    const grouped = {};
    allRecords.forEach(record => {
      const key = `${record.user_email}_${record.date}_${record.status}`;
      if (!grouped[key]) {
        grouped[key] = [];
      }
      grouped[key].push(record);
    });

    // Find duplicates and keep only the oldest one
    const toDelete = [];
    Object.keys(grouped).forEach(key => {
      const records = grouped[key];
      if (records.length > 1) {
        // Sort by created_date, keep the oldest (first)
        records.sort((a, b) => new Date(a.created_date) - new Date(b.created_date));
        // Mark all except the first one for deletion
        for (let i = 1; i < records.length; i++) {
          toDelete.push(records[i].id);
        }
      }
    });

    // Delete duplicates
    let deleted = 0;
    for (const id of toDelete) {
      try {
        await base44.asServiceRole.entities.Attendance.delete(id);
        deleted++;
      } catch (error) {
        console.error(`Failed to delete ${id}:`, error.message);
      }
    }

    return Response.json({
      success: true,
      total_scanned: allRecords.length,
      duplicates_found: toDelete.length,
      deleted
    });

  } catch (error) {
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});