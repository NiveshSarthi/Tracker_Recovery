import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    // Get all attendance records
    const attendanceRecords = await base44.asServiceRole.entities.Attendance.list('-created_date', 10000);

    // Get all users
    const users = await base44.asServiceRole.entities.User.list();

    let updatedCount = 0;
    let skippedCount = 0;

    // Update records that are missing user data
    for (const record of attendanceRecords) {
      // Skip if already has all data
      if (record.user_name && record.department_id && record.role_id) {
        skippedCount++;
        continue;
      }

      const userRecord = users.find(u => u.email === record.user_email);
      if (userRecord) {
        await base44.asServiceRole.entities.Attendance.update(record.id, {
          user_name: userRecord.full_name || record.user_email,
          department_id: userRecord.department_id || null,
          role_id: userRecord.role_id || null
        });
        updatedCount++;
      }
    }

    return Response.json({
      success: true,
      total: attendanceRecords.length,
      updated: updatedCount,
      skipped: skippedCount
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});