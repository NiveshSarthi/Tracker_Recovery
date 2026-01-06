import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Authenticate user
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { ticket_id, priority } = await req.json();

    if (!ticket_id || !priority) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Get IT department members
    const departments = await base44.asServiceRole.entities.Department.list();
    const itDepts = departments.filter(d => {
      const name = d.name?.toLowerCase() || '';
      return name.includes('it') || name.includes('information technology') || name.includes('tech');
    });
    const itDeptIds = itDepts.map(d => d.id);

    // Get all users
    const allUsers = await base44.asServiceRole.entities.User.list();
    const itUsers = allUsers.filter(u => 
      u.department_id && itDeptIds.includes(u.department_id) && u.active !== false
    );

    if (itUsers.length === 0) {
      return Response.json({ 
        success: false, 
        message: 'No IT team members available' 
      });
    }

    let assignedUser = null;

    // Auto-assignment logic based on priority
    if (priority === 'critical') {
      // Assign to senior IT member (admin role or first available)
      assignedUser = itUsers.find(u => u.role === 'admin') || itUsers[0];
    } 
    else if (priority === 'high') {
      // Assign to least-loaded IT member
      const allTickets = await base44.asServiceRole.entities.ITTicket.list();
      const openTickets = allTickets.filter(t => 
        ['open', 'assigned', 'in_progress'].includes(t.status)
      );
      
      const workloads = itUsers.map(u => ({
        user: u,
        count: openTickets.filter(t => t.assigned_to_email === u.email).length
      }));
      
      workloads.sort((a, b) => a.count - b.count);
      assignedUser = workloads[0].user;
    }
    else if (priority === 'medium') {
      // Round-robin assignment
      const allTickets = await base44.asServiceRole.entities.ITTicket.list('-created_date');
      const lastAssigned = allTickets.find(t => t.assigned_to_email);
      
      if (lastAssigned) {
        const lastIndex = itUsers.findIndex(u => u.email === lastAssigned.assigned_to_email);
        const nextIndex = (lastIndex + 1) % itUsers.length;
        assignedUser = itUsers[nextIndex];
      } else {
        assignedUser = itUsers[0];
      }
    }
    else if (priority === 'low') {
      // Assign to default queue (first IT member or leave unassigned)
      assignedUser = itUsers[0];
    }

    // Update ticket with assignment
    if (assignedUser) {
      await base44.asServiceRole.entities.ITTicket.update(ticket_id, {
        assigned_to_email: assignedUser.email,
        assigned_to_name: assignedUser.full_name || assignedUser.email,
        status: 'assigned'
      });

      // Log activity
      await base44.asServiceRole.entities.ITTicketActivity.create({
        ticket_id: ticket_id,
        action: 'assigned',
        new_value: `Auto-assigned to ${assignedUser.full_name || assignedUser.email}`,
        performed_by: 'system'
      });

      // Send notification to assigned IT member
      await base44.asServiceRole.entities.Notification.create({
        user_email: assignedUser.email,
        type: 'task_assigned',
        title: 'New IT Support Ticket Assigned',
        message: `You have been assigned a new ${priority} priority ticket`,
      });

      return Response.json({ 
        success: true,
        assigned_to: assignedUser.full_name || assignedUser.email,
        assignment_strategy: priority === 'critical' ? 'senior_it' : 
                            priority === 'high' ? 'least_loaded' :
                            priority === 'medium' ? 'round_robin' : 'default_queue'
      });
    }

    return Response.json({ success: false, message: 'Assignment failed' });

  } catch (error) {
    console.error('Auto-assignment error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});