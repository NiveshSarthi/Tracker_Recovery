import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Authenticate user
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized - Admin only' }, { status: 401 });
    }

    // Sales members in alphabetical order
    const salesMembers = [
      'amkumarit9706@gmail.com',
      'awasthiananya96@gmail.com',
      'chawlaheena1991@gmail.com',
      'harenderrawat23@gmail.com'
    ];

    // Get all leads
    const allLeads = await base44.asServiceRole.entities.Lead.list('-created_date', 1000);
    
    // Filter leads from BUILDER FLOOR_sept-copy form that are unassigned
    const targetLeads = allLeads.filter(lead => {
      const formName = lead.notes?.match(/Form Name: ([^\n]+)/)?.[1];
      return formName === 'BUILDER FLOOR_sept-copy' && !lead.assigned_to;
    });

    if (targetLeads.length === 0) {
      return Response.json({ 
        success: true,
        message: 'No unassigned leads found from BUILDER FLOOR_sept-copy form',
        assigned: 0
      });
    }

    let assignedCount = 0;
    let currentUserIndex = 0;

    // Assign leads in round-robin
    for (const lead of targetLeads) {
      const assignedTo = salesMembers[currentUserIndex % salesMembers.length];
      currentUserIndex++;

      // Update lead
      await base44.asServiceRole.entities.Lead.update(lead.id, {
        assigned_to: assignedTo
      });

      // Create activity log
      await base44.asServiceRole.entities.RELeadActivity.create({
        lead_id: lead.id,
        activity_type: 'Assignment',
        description: `Auto-assigned to ${assignedTo}`,
        actor_email: 'system'
      });

      // Send notification
      await base44.asServiceRole.entities.Notification.create({
        user_email: assignedTo,
        type: 'lead_assigned',
        title: 'New Lead Assigned',
        message: `System auto-assigned you a lead: ${lead.lead_name || lead.name}`,
        actor_email: 'system',
        link: `LeadDetail?id=${lead.id}`,
        read: false
      });

      assignedCount++;
    }

    return Response.json({
      success: true,
      message: `Successfully assigned ${assignedCount} leads from BUILDER FLOOR_sept-copy`,
      assigned: assignedCount,
      totalFound: targetLeads.length
    });

  } catch (error) {
    console.error('Auto-assign error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});