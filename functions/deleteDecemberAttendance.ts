import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Authenticate as admin
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized. Admin access required.' }, { status: 403 });
    }

    // Fetch all December 2025 records
    const allRecords = await base44.asServiceRole.entities.Attendance.list('-created_date', 10000);
    const decemberRecords = allRecords.filter(record => 
      record.date && record.date.startsWith('2025-12')
    );

    console.log(`Found ${decemberRecords.length} December 2025 attendance records`);

    // Delete each record
    let deletedCount = 0;
    for (const record of decemberRecords) {
      try {
        await base44.asServiceRole.entities.Attendance.delete(record.id);
        deletedCount++;
      } catch (err) {
        console.error(`Failed to delete record ${record.id}:`, err.message);
      }
    }

    return Response.json({
      success: true,
      message: `Deleted ${deletedCount} December 2025 attendance records`,
      deletedCount,
      totalFound: decemberRecords.length
    });

  } catch (error) {
    console.error('Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});