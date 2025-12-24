import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Fetch all leads with follow-up dates or follow-up status
    const allLeads = await base44.asServiceRole.entities.Lead.list('-created_date', 5000);
    const reLeads = await base44.asServiceRole.entities.RealEstateLead.list('-created_date', 5000);

    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);

    const tomorrowEnd = new Date(tomorrow);
    tomorrowEnd.setHours(23, 59, 59, 999);

    let remindersSent = 0;

    // Process Page Leads
    for (const lead of allLeads) {
      if (!lead.assigned_to) continue;

      let shouldNotify = false;
      let notificationMessage = '';
      let isOverdue = false;

      // Check for overdue follow-ups
      if (lead.follow_up_date) {
        const followUpDate = new Date(lead.follow_up_date);
        if (followUpDate < now) {
          shouldNotify = true;
          isOverdue = true;
          const daysOverdue = Math.floor((now - followUpDate) / (1000 * 60 * 60 * 24));
          notificationMessage = `OVERDUE: Follow-up for lead "${lead.lead_name}" was due ${daysOverdue} day(s) ago`;
        } else if (followUpDate >= tomorrow && followUpDate <= tomorrowEnd) {
          shouldNotify = true;
          notificationMessage = `Follow-up scheduled tomorrow for lead "${lead.lead_name}"`;
        }
      }

      // Check for leads with "follow_up" contact status but no follow-up date set
      if (lead.contact_status === 'follow_up' && !lead.follow_up_date) {
        shouldNotify = true;
        notificationMessage = `Action Required: Lead "${lead.lead_name}" needs follow-up date scheduled`;
      }

      if (shouldNotify) {
        // Create in-app notification
        await base44.asServiceRole.entities.Notification.create({
          user_email: lead.assigned_to,
          type: 'due_reminder',
          title: isOverdue ? '🚨 Overdue Follow-up' : '📅 Follow-up Reminder',
          message: notificationMessage,
          link: `/LeadDetail?id=${lead.id}`,
          read: false
        });

        // Send email notification
        const assignedUserEmail = lead.assigned_to;
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: assignedUserEmail,
          subject: isOverdue ? '🚨 Overdue Lead Follow-up' : '📅 Lead Follow-up Reminder',
          body: `
            <h2>${isOverdue ? 'Overdue Follow-up Alert' : 'Follow-up Reminder'}</h2>
            <p>${notificationMessage}</p>
            <br>
            <p><strong>Lead Details:</strong></p>
            <ul>
              <li>Name: ${lead.lead_name}</li>
              <li>Phone: ${lead.phone || 'N/A'}</li>
              <li>Email: ${lead.email || 'N/A'}</li>
              <li>Status: ${lead.status || 'new'}</li>
              ${lead.follow_up_date ? `<li>Follow-up Date: ${new Date(lead.follow_up_date).toLocaleDateString()}</li>` : ''}
            </ul>
            <br>
            <p>Please take action on this lead as soon as possible.</p>
          `
        });

        remindersSent++;
      }
    }

    // Process Real Estate Leads
    for (const lead of reLeads) {
      if (!lead.assigned_to) continue;

      let shouldNotify = false;
      let notificationMessage = '';
      let isOverdue = false;

      // Check for overdue follow-ups
      if (lead.next_followup_date) {
        const followUpDate = new Date(lead.next_followup_date);
        if (followUpDate < now) {
          shouldNotify = true;
          isOverdue = true;
          const daysOverdue = Math.floor((now - followUpDate) / (1000 * 60 * 60 * 24));
          notificationMessage = `OVERDUE: Follow-up for lead "${lead.name}" was due ${daysOverdue} day(s) ago`;
        } else if (followUpDate >= tomorrow && followUpDate <= tomorrowEnd) {
          shouldNotify = true;
          notificationMessage = `Follow-up scheduled tomorrow for lead "${lead.name}"`;
        }
      }

      if (shouldNotify) {
        // Create in-app notification
        await base44.asServiceRole.entities.Notification.create({
          user_email: lead.assigned_to,
          type: 'due_reminder',
          title: isOverdue ? '🚨 Overdue Follow-up' : '📅 Follow-up Reminder',
          message: notificationMessage,
          read: false
        });

        // Send email notification
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: lead.assigned_to,
          subject: isOverdue ? '🚨 Overdue Lead Follow-up' : '📅 Lead Follow-up Reminder',
          body: `
            <h2>${isOverdue ? 'Overdue Follow-up Alert' : 'Follow-up Reminder'}</h2>
            <p>${notificationMessage}</p>
            <br>
            <p><strong>Lead Details:</strong></p>
            <ul>
              <li>Name: ${lead.name}</li>
              <li>Phone: ${lead.phone || 'N/A'}</li>
              <li>Email: ${lead.email || 'N/A'}</li>
              <li>Stage: ${lead.stage || 'New'}</li>
              ${lead.next_followup_date ? `<li>Follow-up Date: ${new Date(lead.next_followup_date).toLocaleDateString()}</li>` : ''}
            </ul>
            <br>
            <p>Please take action on this lead as soon as possible.</p>
          `
        });

        remindersSent++;
      }
    }

    return Response.json({
      success: true,
      remindersSent,
      message: `Sent ${remindersSent} follow-up reminders`
    });
  } catch (error) {
    return Response.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
});