import { base44 } from '@/api/base44Client';

/**
 * Automation Rules Configuration
 */

// Lead Status to Assignment Rules
export const LEAD_STATUS_ASSIGNMENT_RULES = {
  'new': { role: 'Sales Executive', department: 'Sales' },
  'contacted': { role: 'Sales Executive', department: 'Sales' },
  'qualified': { role: 'Sales Manager', department: 'Sales' },
  'proposal': { role: 'Sales Manager', department: 'Sales' },
  'negotiation': { role: 'Sales Manager', department: 'Sales' },
  'closed_won': { role: 'Account Manager', department: 'Sales' }
};

// Project Type to Assignment Rules
export const PROJECT_TYPE_ASSIGNMENT_RULES = {
  'epic': { defaultAssignee: 'project_owner' },
  'story': { defaultAssignee: 'project_owner' },
  'bug': { defaultAssignee: 'tech_lead' },
  'feature': { defaultAssignee: 'tech_lead' },
  'improvement': { defaultAssignee: 'project_owner' }
};

// Task Type to Lead Time (in days)
export const TASK_LEAD_TIME_RULES = {
  'critical': 1,
  'high': 3,
  'medium': 7,
  'low': 14,
  'epic': 30,
  'story': 14,
  'bug': 2,
  'feature': 10
};

// Recurring Task Workflow Templates
export const RECURRING_WORKFLOWS = {
  'weekly_report': {
    name: 'Weekly Report',
    recurrence_type: 'weekly',
    recurrence_day_of_week: 5, // Friday
    tasks: [
      { title: 'Compile weekly metrics', priority: 'medium', estimated_hours: 2 },
      { title: 'Draft report summary', priority: 'medium', estimated_hours: 1 },
      { title: 'Submit report', priority: 'high', estimated_hours: 0.5 }
    ]
  },
  'monthly_followup': {
    name: 'Monthly Follow-up',
    recurrence_type: 'monthly',
    recurrence_day_of_month: 1,
    tasks: [
      { title: 'Review client status', priority: 'high', estimated_hours: 3 },
      { title: 'Schedule follow-up calls', priority: 'medium', estimated_hours: 2 },
      { title: 'Send follow-up emails', priority: 'medium', estimated_hours: 1 }
    ]
  },
  'daily_standup': {
    name: 'Daily Standup Preparation',
    recurrence_type: 'daily',
    tasks: [
      { title: 'Update task status', priority: 'high', estimated_hours: 0.5 },
      { title: 'Note blockers', priority: 'high', estimated_hours: 0.25 }
    ]
  }
};

/**
 * Auto-assign task based on lead status or project type
 */
export async function autoAssignTask(task, lead = null, project = null) {
  try {
    let assigneeEmail = null;

    // Rule 1: Assign based on lead status
    if (lead && lead.status) {
      const rule = LEAD_STATUS_ASSIGNMENT_RULES[lead.status];
      if (rule) {
        // Find users matching the role/department
        const users = await base44.entities.User.list();
        const invitations = await base44.entities.UserInvitation.filter({ status: 'accepted' });
        
        const allUsers = [...users, ...invitations.map(inv => ({
          email: inv.email,
          job_title: inv.job_title,
          department_id: inv.department_id
        }))];

        const departments = await base44.entities.Department.list();
        const targetDept = departments.find(d => d.name.toLowerCase().includes(rule.department.toLowerCase()));

        if (targetDept) {
          const eligibleUsers = allUsers.filter(u => 
            u.department_id === targetDept.id && 
            (rule.role ? u.job_title?.includes(rule.role) : true)
          );

          // Round-robin assignment (pick user with least tasks)
          if (eligibleUsers.length > 0) {
            const taskCounts = await Promise.all(
              eligibleUsers.map(async u => {
                const tasks = await base44.entities.Task.filter({ assignee_email: u.email });
                return { email: u.email, count: tasks.length };
              })
            );
            taskCounts.sort((a, b) => a.count - b.count);
            assigneeEmail = taskCounts[0].email;
          }
        }
      }
    }

    // Rule 2: Assign based on project type/owner
    if (!assigneeEmail && project) {
      const rule = PROJECT_TYPE_ASSIGNMENT_RULES[task.task_type];
      if (rule) {
        if (rule.defaultAssignee === 'project_owner') {
          assigneeEmail = project.owner_email;
        } else if (rule.defaultAssignee === 'tech_lead') {
          // Find tech lead in project members
          const members = project.members || [];
          const users = await base44.entities.User.list();
          const techLead = users.find(u => 
            members.includes(u.email) && 
            u.job_title?.toLowerCase().includes('lead')
          );
          if (techLead) assigneeEmail = techLead.email;
        }
      }
    }

    // Update task if assignee found
    if (assigneeEmail && assigneeEmail !== task.assignee_email) {
      await base44.entities.Task.update(task.id, { 
        assignee_email: assigneeEmail,
        assignees: [assigneeEmail]
      });

      // Log activity
      await base44.entities.Activity.create({
        task_id: task.id,
        project_id: task.project_id,
        actor_email: 'system',
        action: 'assigned',
        new_value: assigneeEmail,
        metadata: {
          reason: 'Auto-assigned based on automation rules',
          automated: true
        }
      });

      return assigneeEmail;
    }

    return null;
  } catch (error) {
    console.error('Error in auto-assignment:', error);
    return null;
  }
}

/**
 * Auto-calculate and set due date based on lead time rules
 */
export async function autoSetDueDate(task) {
  try {
    // Don't override manually set due dates
    if (task.due_date) return null;

    let leadTimeDays = null;

    // Check priority-based lead time
    if (task.priority && TASK_LEAD_TIME_RULES[task.priority]) {
      leadTimeDays = TASK_LEAD_TIME_RULES[task.priority];
    }

    // Check task type-based lead time (override if longer)
    if (task.task_type && TASK_LEAD_TIME_RULES[task.task_type]) {
      const typeLeadTime = TASK_LEAD_TIME_RULES[task.task_type];
      if (!leadTimeDays || typeLeadTime > leadTimeDays) {
        leadTimeDays = typeLeadTime;
      }
    }

    if (leadTimeDays) {
      const createdDate = new Date(task.created_date || new Date());
      const dueDate = new Date(createdDate);
      dueDate.setDate(dueDate.getDate() + leadTimeDays);

      const dueDateStr = dueDate.toISOString().split('T')[0];

      await base44.entities.Task.update(task.id, { 
        due_date: dueDateStr 
      });

      // Log activity
      await base44.entities.Activity.create({
        task_id: task.id,
        project_id: task.project_id,
        actor_email: 'system',
        action: 'updated',
        field_changed: 'due_date',
        new_value: dueDateStr,
        metadata: {
          reason: `Auto-set due date with ${leadTimeDays} days lead time`,
          automated: true
        }
      });

      return dueDateStr;
    }

    return null;
  } catch (error) {
    console.error('Error in auto due date setting:', error);
    return null;
  }
}

/**
 * Create recurring workflow from template
 */
export async function createRecurringWorkflow(workflowKey, projectId, assigneeEmail = null) {
  try {
    const workflow = RECURRING_WORKFLOWS[workflowKey];
    if (!workflow) {
      throw new Error(`Workflow ${workflowKey} not found`);
    }

    // Create master recurring task
    const masterTask = await base44.entities.Task.create({
      title: workflow.name,
      project_id: projectId,
      task_type: 'epic',
      status: 'todo',
      priority: 'medium',
      assignee_email: assigneeEmail,
      is_recurring: true,
      recurrence_type: workflow.recurrence_type,
      recurrence_day_of_week: workflow.recurrence_day_of_week,
      recurrence_day_of_month: workflow.recurrence_day_of_month,
      recurring_enabled: true
    });

    // Create subtask templates
    for (let i = 0; i < workflow.tasks.length; i++) {
      const subtaskData = workflow.tasks[i];
      await base44.entities.Task.create({
        ...subtaskData,
        parent_task_id: masterTask.id,
        project_id: projectId,
        task_type: 'subtask',
        status: 'todo',
        assignee_email: assigneeEmail,
        order: i
      });
    }

    // Log activity
    await base44.entities.Activity.create({
      task_id: masterTask.id,
      project_id: projectId,
      actor_email: 'system',
      action: 'created',
      metadata: {
        reason: `Recurring workflow created: ${workflow.name}`,
        automated: true,
        workflow_type: workflowKey
      }
    });

    return masterTask;
  } catch (error) {
    console.error('Error creating recurring workflow:', error);
    throw error;
  }
}

/**
 * Apply all automation rules to a task
 */
export async function applyTaskAutomation(taskId, options = {}) {
  try {
    const tasks = await base44.entities.Task.filter({ id: taskId });
    const task = tasks[0];
    if (!task) return;

    const results = {
      assigned: false,
      dueDateSet: false,
      errors: []
    };

    // Get related data if needed
    let lead = null;
    let project = null;

    if (options.leadId) {
      const leads = await base44.entities.RealEstateLead.filter({ id: options.leadId });
      lead = leads[0];
    }

    if (task.project_id) {
      const projects = await base44.entities.Project.filter({ id: task.project_id });
      project = projects[0];
    }

    // Apply auto-assignment
    if (options.autoAssign !== false) {
      try {
        const assignee = await autoAssignTask(task, lead, project);
        if (assignee) results.assigned = true;
      } catch (error) {
        results.errors.push(`Auto-assign failed: ${error.message}`);
      }
    }

    // Apply auto due date
    if (options.autoDueDate !== false) {
      try {
        const dueDate = await autoSetDueDate(task);
        if (dueDate) results.dueDateSet = true;
      } catch (error) {
        results.errors.push(`Auto due date failed: ${error.message}`);
      }
    }

    return results;
  } catch (error) {
    console.error('Error applying task automation:', error);
    return { assigned: false, dueDateSet: false, errors: [error.message] };
  }
}