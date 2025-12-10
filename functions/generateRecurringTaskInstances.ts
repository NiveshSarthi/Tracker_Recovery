import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Generate instances for next 7 days (today through next week)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const daysToGenerate = 7;
    const datesToGenerate = [];
    
    for (let i = 0; i < daysToGenerate; i++) {
      const targetDate = new Date(today);
      targetDate.setDate(today.getDate() + i);
      datesToGenerate.push({
        date: targetDate,
        dateStr: targetDate.toISOString().split('T')[0],
        dayOfWeek: targetDate.getDay(),
        dayOfMonth: targetDate.getDate()
      });
    }
    
    // Get all active recurring tasks (master tasks, not instances)
    const recurringTasks = await base44.asServiceRole.entities.Task.filter({
      is_recurring: true,
      is_recurring_instance: false,
      recurring_enabled: true
    });
    
    const results = {
      checked: recurringTasks.length,
      generated: 0,
      skipped: 0,
      errors: []
    };
    
    for (const masterTask of recurringTasks) {
      for (const dateInfo of datesToGenerate) {
        try {
          // Check if task should appear on this date based on recurrence pattern
          let shouldGenerate = false;
          
          if (masterTask.recurrence_type === 'daily') {
            shouldGenerate = true;
          } else if (masterTask.recurrence_type === 'weekly') {
            shouldGenerate = dateInfo.dayOfWeek === masterTask.recurrence_day_of_week;
          } else if (masterTask.recurrence_type === 'monthly') {
            shouldGenerate = dateInfo.dayOfMonth === masterTask.recurrence_day_of_month;
          }
          
          if (!shouldGenerate) {
            continue;
          }
          
          // Check if instance already exists for this date
          const existingInstances = await base44.asServiceRole.entities.Task.filter({
            parent_recurring_task_id: masterTask.id,
            instance_date: dateInfo.dateStr
          });
          
          if (existingInstances.length > 0) {
            results.skipped++;
            continue;
          }
          
          // Check if this date's instance was already completed
          const completions = await base44.asServiceRole.entities.RecurringTaskCompletion.filter({
            recurring_task_id: masterTask.id,
            completion_date: dateInfo.dateStr
          });
          
          if (completions.length > 0) {
            results.skipped++;
            continue;
          }
          
          // Generate new instance for this date
          const instanceData = {
            title: masterTask.title,
            description: masterTask.description,
            project_id: masterTask.project_id,
            status: 'todo',
            priority: masterTask.priority,
            task_type: masterTask.task_type,
            assignee_email: masterTask.assignee_email,
            assignees: masterTask.assignees,
            assigned_group_id: masterTask.assigned_group_id,
            reporter_email: masterTask.reporter_email,
            due_date: dateInfo.dateStr,
            estimated_hours: masterTask.estimated_hours,
            story_points: masterTask.story_points,
            tags: masterTask.tags,
            custom_fields: masterTask.custom_fields,
            parent_recurring_task_id: masterTask.id,
            is_recurring_instance: true,
            instance_date: dateInfo.dateStr,
            order: masterTask.order
          };
          
          await base44.asServiceRole.entities.Task.create(instanceData);
          results.generated++;
          
        } catch (error) {
          results.errors.push({
            task_id: masterTask.id,
            date: dateInfo.dateStr,
            error: error.message
          });
        }
      }
    }
    
    return Response.json({
      success: true,
      period: `${datesToGenerate[0].dateStr} to ${datesToGenerate[datesToGenerate.length - 1].dateStr}`,
      ...results
    });
    
  } catch (error) {
    return Response.json({ 
      success: false,
      error: error.message 
    }, { status: 500 });
  }
});