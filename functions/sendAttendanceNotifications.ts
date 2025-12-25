import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Get today's date
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    
    // Get attendance settings
    const settingsList = await base44.asServiceRole.entities.AttendanceSettings.list();
    const settings = settingsList[0] || null;
    
    if (!settings) {
      return Response.json({ message: 'No attendance settings found' });
    }
    
    // Get all users
    const usersResponse = await base44.asServiceRole.functions.invoke('getDashboardUsers');
    const usersData = usersResponse.data;
    const allUsers = [
      ...usersData.users,
      ...usersData.invitations
        .filter(inv => inv.status === 'accepted')
        .map(inv => ({
          id: inv.id,
          email: inv.email,
          full_name: inv.full_name || inv.email.split('@')[0],
          department_id: inv.department_id,
        }))
    ];
    
    // Get departments
    const departments = await base44.asServiceRole.entities.Department.list();
    const hrDept = departments.find(d => d.name?.toLowerCase().includes('hr'));
    const itDept = departments.find(d => d.name?.toLowerCase().includes('it'));
    
    // Get admin/HR/IT users
    const adminUsers = allUsers.filter(u => 
      u.role === 'admin' || 
      (hrDept && u.department_id === hrDept.id) ||
      (itDept && u.department_id === itDept.id)
    );
    
    // Get today's attendance records
    const todayRecords = await base44.asServiceRole.entities.Attendance.filter({
      date: todayStr
    });
    
    // Current time
    const currentHour = today.getHours();
    const currentMinute = today.getMinutes();
    const [workHour, workMinute] = settings.work_start_time.split(':').map(Number);
    
    const notifications = [];
    
    // 1. Check for late arrivals (9:15 AM check)
    if (currentHour === workHour && currentMinute >= (workMinute + settings.late_threshold_minutes)) {
      const lateRecords = todayRecords.filter(r => r.is_late);
      
      for (const record of lateRecords) {
        // Notify admins about late arrivals
        for (const admin of adminUsers) {
          notifications.push({
            user_email: admin.email,
            type: 'late_arrival',
            title: 'Late Check-in Alert',
            message: `${record.user_name || record.user_email} checked in late at ${new Date(record.check_in_time).toLocaleTimeString()}`,
            read: false
          });
        }
      }
    }
    
    // 2. Remind users who haven't checked in yet (10 AM check)
    if (currentHour === 10 && currentMinute === 0) {
      const checkedInEmails = todayRecords.map(r => r.user_email);
      const notCheckedIn = allUsers.filter(u => !checkedInEmails.includes(u.email));
      
      for (const user of notCheckedIn) {
        notifications.push({
          user_email: user.email,
          type: 'check_in_reminder',
          title: 'Check-in Reminder',
          message: 'You have not checked in yet today. Please mark your attendance.',
          read: false
        });
      }
      
      // Notify admins about missing check-ins
      if (notCheckedIn.length > 0) {
        for (const admin of adminUsers) {
          notifications.push({
            user_email: admin.email,
            type: 'missing_check_in',
            title: 'Missing Check-ins Alert',
            message: `${notCheckedIn.length} team members have not checked in yet today.`,
            read: false
          });
        }
      }
    }
    
    // 3. Remind users to check out (6 PM check)
    if (currentHour === 18 && currentMinute === 0) {
      const needCheckout = todayRecords.filter(r => 
        r.status === 'checked_in' && !r.check_out_time
      );
      
      for (const record of needCheckout) {
        notifications.push({
          user_email: record.user_email,
          type: 'check_out_reminder',
          title: 'Check-out Reminder',
          message: 'Please remember to check out before leaving.',
          read: false
        });
      }
    }
    
    // 4. Daily summary to admins (7 PM)
    if (currentHour === 19 && currentMinute === 0) {
      const presentCount = todayRecords.filter(r => 
        r.status === 'checked_out' || r.status === 'present'
      ).length;
      const lateCount = todayRecords.filter(r => r.is_late).length;
      const totalHours = todayRecords.reduce((sum, r) => sum + (r.total_hours || 0), 0);
      
      const summary = `
        Daily Attendance Summary (${todayStr}):
        - Present: ${presentCount}/${allUsers.length}
        - Late arrivals: ${lateCount}
        - Total hours worked: ${totalHours.toFixed(1)}h
      `;
      
      for (const admin of adminUsers) {
        notifications.push({
          user_email: admin.email,
          type: 'daily_summary',
          title: 'Daily Attendance Summary',
          message: summary,
          read: false
        });
      }
    }
    
    // Create all notifications
    if (notifications.length > 0) {
      await base44.asServiceRole.entities.Notification.bulkCreate(notifications);
    }
    
    return Response.json({
      success: true,
      notificationsSent: notifications.length,
      message: `Sent ${notifications.length} attendance notifications`
    });
    
  } catch (error) {
    console.error('Error sending attendance notifications:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});