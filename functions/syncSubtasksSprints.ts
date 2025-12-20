import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Authenticate user
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    // Get all subtasks (tasks with parent_task_id)
    const allTasks = await base44.asServiceRole.entities.Task.list('-created_date', 5000);
    const subtasks = allTasks.filter(t => t.parent_task_id);
    
    let updated = 0;
    let skipped = 0;
    const errors = [];

    for (const subtask of subtasks) {
      try {
        // Find parent task
        const parent = allTasks.find(t => t.id === subtask.parent_task_id);
        
        if (!parent) {
          skipped++;
          continue;
        }

        // Check if sprint_id needs updating
        if (subtask.sprint_id !== parent.sprint_id) {
          await base44.asServiceRole.entities.Task.update(subtask.id, {
            sprint_id: parent.sprint_id
          });
          updated++;
        } else {
          skipped++;
        }
      } catch (error) {
        errors.push({
          subtaskId: subtask.id,
          error: error.message
        });
      }
    }

    return Response.json({
      success: true,
      message: `Synced sprint assignments for subtasks`,
      totalSubtasks: subtasks.length,
      updated,
      skipped,
      errors: errors.length > 0 ? errors : undefined
    });

  } catch (error) {
    console.error('Sync subtasks sprints error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});