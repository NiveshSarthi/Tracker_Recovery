import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { leaveRequestId, action, reviewerEmail, comments } = await req.json();
    
    // Get the leave request
    const leaveRequests = await base44.asServiceRole.entities.LeaveRequest.filter({
      id: leaveRequestId
    });
    
    if (!leaveRequests || leaveRequests.length === 0) {
      return Response.json({ error: 'Leave request not found' }, { status: 404 });
    }
    
    const leaveRequest = leaveRequests[0];
    
    // Get leave type details
    const leaveTypes = await base44.asServiceRole.entities.LeaveType.filter({
      id: leaveRequest.leave_type_id
    });
    const leaveType = leaveTypes[0];
    
    // Get departments and users
    const departments = await base44.asServiceRole.entities.Department.list();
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
    
    // Get admin/HR users
    const hrDept = departments.find(d => d.name?.toLowerCase().includes('hr'));
    const itDept = departments.find(d => d.name?.toLowerCase().includes('it'));
    const adminUsers = allUsers.filter(u => 
      u.role === 'admin' || 
      (hrDept && u.department_id === hrDept.id) ||
      (itDept && u.department_id === itDept.id)
    );
    
    const notifications = [];
    
    if (action === 'request') {
      // New leave request - notify admins and HR
      for (const admin of adminUsers) {
        notifications.push({
          user_email: admin.email,
          type: 'leave_request',
          title: 'New Leave Request',
          message: `${leaveRequest.user_name} requested ${leaveType?.name || 'leave'} from ${leaveRequest.start_date} to ${leaveRequest.end_date} (${leaveRequest.total_days} days)`,
          read: false
        });
      }
      
      // Confirm to requester
      notifications.push({
        user_email: leaveRequest.user_email,
        type: 'leave_request_submitted',
        title: 'Leave Request Submitted',
        message: `Your leave request for ${leaveType?.name || 'leave'} from ${leaveRequest.start_date} to ${leaveRequest.end_date} has been submitted for approval.`,
        read: false
      });
      
    } else if (action === 'approved') {
      // Approved - notify requester
      notifications.push({
        user_email: leaveRequest.user_email,
        type: 'leave_approved',
        title: '✅ Leave Request Approved',
        message: `Your leave request for ${leaveType?.name || 'leave'} from ${leaveRequest.start_date} to ${leaveRequest.end_date} has been approved.${comments ? ' Comment: ' + comments : ''}`,
        read: false
      });
      
      // Notify all team members about approved leave
      for (const user of allUsers) {
        if (user.email !== leaveRequest.user_email) {
          notifications.push({
            user_email: user.email,
            type: 'team_leave_approved',
            title: 'Team Member on Leave',
            message: `${leaveRequest.user_name} will be on leave from ${leaveRequest.start_date} to ${leaveRequest.end_date}`,
            read: false
          });
        }
      }
      
    } else if (action === 'rejected') {
      // Rejected - notify requester
      notifications.push({
        user_email: leaveRequest.user_email,
        type: 'leave_rejected',
        title: '❌ Leave Request Rejected',
        message: `Your leave request for ${leaveType?.name || 'leave'} from ${leaveRequest.start_date} to ${leaveRequest.end_date} has been rejected.${comments ? ' Reason: ' + comments : ''}`,
        read: false
      });
      
    } else if (action === 'cancelled') {
      // Cancelled - notify admins
      for (const admin of adminUsers) {
        notifications.push({
          user_email: admin.email,
          type: 'leave_cancelled',
          title: 'Leave Request Cancelled',
          message: `${leaveRequest.user_name} cancelled their leave request for ${leaveRequest.start_date} to ${leaveRequest.end_date}`,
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
      message: `Sent ${notifications.length} leave notifications`
    });
    
  } catch (error) {
    console.error('Error sending leave notifications:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});