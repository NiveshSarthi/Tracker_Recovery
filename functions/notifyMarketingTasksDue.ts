import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';
import { isPast, isToday, format } from 'npm:date-fns';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Get all marketing tasks that are not closed
    const tasks = await base44.asServiceRole.entities.MarketingTask.filter({
      status: { $ne: 'closed' }
    });
    
    const notifications = [];
    const now = new Date();
    
    for (const task of tasks) {
      if (!task.due_date) continue;
      
      const dueDate = new Date(task.due_date);
      const isOverdue = isPast(dueDate) && !isToday(dueDate);
      const isDueToday = isToday(dueDate);
      
      if (!isOverdue && !isDueToday) continue;
      
      // Collect all assigned members
      const assignedMembers = [
        task.assignee_email,
        task.reviewer_email,
        task.compliance_email,
        task.publisher_email,
        task.analytics_email
      ].filter(Boolean);
      
      // Check if notification already sent today
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
      
      for (const memberEmail of assignedMembers) {
        // Check for existing notification today
        const existingNotifs = await base44.asServiceRole.entities.Notification.filter({
          user_email: memberEmail,
          task_id: task.id,
          type: isOverdue ? 'task_overdue' : 'task_due_today',
          created_date: { $gte: todayStart }
        });
        
        if (existingNotifs.length > 0) continue; // Already notified today
        
        // Create notification
        await base44.asServiceRole.entities.Notification.create({
          user_email: memberEmail,
          type: isOverdue ? 'task_overdue' : 'task_due_today',
          title: isOverdue 
            ? `Marketing Task Overdue: ${task.campaign_name}`
            : `Marketing Task Due Today: ${task.campaign_name}`,
          message: isOverdue
            ? `Task "${task.campaign_name}" was due on ${format(dueDate, 'MMM d, yyyy')} and requires immediate attention.`
            : `Task "${task.campaign_name}" is due today. Please complete it before end of day.`,
          task_id: task.id,
          link: `/marketing?taskId=${task.id}`
        });
        
        notifications.push({ task: task.campaign_name, member: memberEmail, type: isOverdue ? 'overdue' : 'due_today' });
      }
    }
    
    return Response.json({ 
      success: true, 
      notificationsSent: notifications.length,
      details: notifications
    });
  } catch (error) {
    return Response.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
});