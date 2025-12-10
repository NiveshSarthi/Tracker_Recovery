import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Get current date at start of day
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = today.toISOString().split('T')[0];
    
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
      try {
        // Check if task should appear today based on recurrence pattern
        let shouldGenerate = false;
        
        if (masterTask.recurrence_type === 'daily') {
          shouldGenerate = true;
        } else if (masterTask.recurrence_type === 'weekly') {
          const dayOfWeek = today.getDay();
          shouldGenerate = dayOfWeek === masterTask.recurrence_day_of_week;
        } else if (masterTask.recurrence_type === 'monthly') {
          const dayOfMonth = today.getDate();
          shouldGenerate = dayOfMonth === masterTask.recurrence_day_of_month;
        }
        
        if (!shouldGenerate) {
          results.skipped++;
          continue;
        }
        
        // Check if instance already exists for today
        const existingInstances = await base44.asServiceRole.entities.Task.filter({
          parent_recurring_task_id: masterTask.id,
          instance_date: todayStr
        });
        
        if (existingInstances.length > 0) {
          results.skipped++;
          continue;
        }
        
        // Check if today's instance was completed
        const completions = await base44.asServiceRole.entities.RecurringTaskCompletion.filter({
          recurring_task_id: masterTask.id,
          completion_date: todayStr
        });
        
        if (completions.length > 0) {
          results.skipped++;
          continue;
        }
        
        // Generate new instance for today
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
          due_date: todayStr,
          estimated_hours: masterTask.estimated_hours,
          story_points: masterTask.story_points,
          tags: masterTask.tags,
          custom_fields: masterTask.custom_fields,
          parent_recurring_task_id: masterTask.id,
          is_recurring_instance: true,
          instance_date: todayStr,
          order: masterTask.order
        };
        
        await base44.asServiceRole.entities.Task.create(instanceData);
        results.generated++;
        
      } catch (error) {
        results.errors.push({
          task_id: masterTask.id,
          error: error.message
        });
      }
    }
    
    return Response.json({
      success: true,
      date: todayStr,
      ...results
    });
    
  } catch (error) {
    return Response.json({ 
      success: false,
      error: error.message 
    }, { status: 500 });
  }
});