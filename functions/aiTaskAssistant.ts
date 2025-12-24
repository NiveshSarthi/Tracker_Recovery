import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { action, taskData, teamMembers, tasks } = await req.json();

    switch (action) {
      case 'suggest_assignees': {
        // Analyze team workload and suggest best assignees
        const workloadMap = {};
        
        // Calculate current workload for each team member
        for (const member of teamMembers) {
          const memberTasks = tasks.filter(t => 
            (t.assignees?.includes(member.email) || t.assignee_email === member.email) &&
            t.status !== 'done' && t.status !== 'closed'
          );
          workloadMap[member.email] = {
            name: member.full_name || member.email,
            activeTasks: memberTasks.length,
            totalHours: memberTasks.reduce((sum, t) => sum + (t.estimated_hours || 0), 0),
            department: member.department_id
          };
        }

        const prompt = `
You are an AI task assignment assistant. Analyze the following information and suggest the 3 best team members to assign this task to.

Task Details:
- Title: ${taskData.title}
- Description: ${taskData.description || 'No description'}
- Type: ${taskData.task_type}
- Priority: ${taskData.priority}
- Estimated Hours: ${taskData.estimated_hours || 'Not specified'}
- Project: ${taskData.project_name || 'No project'}

Team Members Workload:
${Object.entries(workloadMap).map(([email, data]) => 
  `- ${data.name} (${email}): ${data.activeTasks} active tasks, ${data.totalHours.toFixed(1)} hours`
).join('\n')}

Consider:
1. Current workload balance
2. Task type and complexity
3. Team member availability
4. Fair distribution of work

Provide 3 suggestions with reasoning.
`;

        const response = await base44.integrations.Core.InvokeLLM({
          prompt,
          response_json_schema: {
            type: "object",
            properties: {
              suggestions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    email: { type: "string" },
                    name: { type: "string" },
                    confidence: { type: "string" },
                    reason: { type: "string" }
                  }
                }
              }
            }
          }
        });

        return Response.json(response);
      }

      case 'predict_completion': {
        // Predict task completion time based on historical data
        const similarTasks = tasks.filter(t => 
          t.task_type === taskData.task_type &&
          t.status === 'done' &&
          t.estimated_hours &&
          t.actual_hours
        );

        const prompt = `
You are an AI project management assistant. Predict the completion time for this task based on historical data.

Task Details:
- Title: ${taskData.title}
- Type: ${taskData.task_type}
- Priority: ${taskData.priority}
- Estimated Hours: ${taskData.estimated_hours || 'Not specified'}
- Description: ${taskData.description || 'No description'}

Historical Similar Tasks (${similarTasks.length} tasks):
${similarTasks.slice(0, 10).map(t => 
  `- ${t.title}: Estimated ${t.estimated_hours}h, Actual ${t.actual_hours}h`
).join('\n')}

Based on this data, provide:
1. Predicted completion hours
2. Confidence level (high/medium/low)
3. Key factors affecting the prediction
4. Risk factors
`;

        const response = await base44.integrations.Core.InvokeLLM({
          prompt,
          response_json_schema: {
            type: "object",
            properties: {
              predicted_hours: { type: "number" },
              confidence: { type: "string" },
              factors: { type: "array", items: { type: "string" } },
              risks: { type: "array", items: { type: "string" } }
            }
          }
        });

        return Response.json(response);
      }

      case 'generate_standup': {
        // Generate daily standup summary
        const prompt = `
You are an AI assistant generating a daily standup summary. Analyze these tasks and create a concise, professional summary.

Tasks for ${user.full_name || user.email}:

Completed Recently:
${tasks.filter(t => t.status === 'done').slice(0, 5).map(t => 
  `- ${t.title} (${t.priority} priority)`
).join('\n') || '- No tasks completed'}

In Progress:
${tasks.filter(t => t.status === 'in_progress').map(t => 
  `- ${t.title} (${t.priority} priority, due: ${t.due_date || 'no date'})`
).join('\n') || '- No tasks in progress'}

Blocked:
${tasks.filter(t => t.status === 'blocked').map(t => 
  `- ${t.title}: ${t.blocked_reason}`
).join('\n') || '- No blocked tasks'}

Upcoming (To Do):
${tasks.filter(t => t.status === 'todo').slice(0, 5).map(t => 
  `- ${t.title} (${t.priority} priority)`
).join('\n') || '- No upcoming tasks'}

Generate a professional standup summary in this format:
✅ Completed: [brief list]
🚧 In Progress: [brief list with status]
🚫 Blockers: [list blockers if any]
📋 Next: [what's coming up]
💡 Notes: [any important observations or concerns]
`;

        const response = await base44.integrations.Core.InvokeLLM({
          prompt,
          response_json_schema: {
            type: "object",
            properties: {
              completed: { type: "string" },
              in_progress: { type: "string" },
              blockers: { type: "string" },
              next: { type: "string" },
              notes: { type: "string" }
            }
          }
        });

        return Response.json(response);
      }

      case 'suggest_task_details': {
        // Suggest task titles, descriptions, and tags
        const { project_name, project_domain, current_title, current_description, current_tags = [], existing_tasks = [] } = await req.json();

        const existingTasksContext = existing_tasks.length > 0
          ? `Recent tasks in this project:\n${existing_tasks.map(t => `- ${t.title}: ${t.description || 'No description'} [Tags: ${t.tags?.join(', ') || 'none'}]`).join('\n')}`
          : 'No existing tasks to reference.';

        const prompt = `You are an AI task planning assistant. Analyze the context and provide intelligent suggestions for a task.

Project: ${project_name || 'Unknown'}
Domain: ${project_domain || 'generic'}
Current Title: ${current_title || '(empty)'}
Current Description: ${current_description || '(empty)'}
Current Tags: ${current_tags.join(', ') || '(none)'}

${existingTasksContext}

Based on the project context and existing tasks, suggest:
1. 3 alternative or improved task titles (if current title is empty or could be improved)
2. 2-3 detailed task descriptions (if description is empty or brief)
3. 5-8 relevant tags based on the project domain and existing task patterns
4. A brief reasoning for your suggestions`;

        const response = await base44.integrations.Core.InvokeLLM({
          prompt,
          response_json_schema: {
            type: "object",
            properties: {
              titles: { type: "array", items: { type: "string" } },
              descriptions: { type: "array", items: { type: "string" } },
              tags: { type: "array", items: { type: "string" } },
              reasoning: { type: "string" }
            }
          }
        });

        return Response.json({ suggestions: response });
      }

      case 'generate_team_standup': {
        // Generate team-wide standup summary
        const userTasksMap = {};
        
        tasks.forEach(task => {
          const assignees = task.assignees || (task.assignee_email ? [task.assignee_email] : []);
          assignees.forEach(email => {
            if (!userTasksMap[email]) {
              userTasksMap[email] = {
                name: teamMembers.find(m => m.email === email)?.full_name || email,
                completed: [],
                inProgress: [],
                blocked: [],
                todo: []
              };
            }
            
            if (task.status === 'done') userTasksMap[email].completed.push(task);
            else if (task.status === 'in_progress') userTasksMap[email].inProgress.push(task);
            else if (task.status === 'blocked') userTasksMap[email].blocked.push(task);
            else if (task.status === 'todo') userTasksMap[email].todo.push(task);
          });
        });

        const prompt = `
Generate a comprehensive team standup summary for the following team members and their tasks:

${Object.entries(userTasksMap).map(([email, data]) => `
${data.name}:
- Completed: ${data.completed.length} tasks
- In Progress: ${data.inProgress.length} tasks
- Blocked: ${data.blocked.length} tasks
- Todo: ${data.todo.length} tasks

Key Tasks:
${data.inProgress.slice(0, 2).map(t => `  • ${t.title}`).join('\n')}
${data.blocked.length > 0 ? `  ⚠️ Blocked: ${data.blocked[0].title}` : ''}
`).join('\n---\n')}

Create a professional team standup summary highlighting:
1. Overall team progress
2. Individual achievements
3. Blockers and risks
4. Team velocity and health
5. Action items
`;

        const response = await base44.integrations.Core.InvokeLLM({
          prompt,
          response_json_schema: {
            type: "object",
            properties: {
              summary: { type: "string" },
              achievements: { type: "array", items: { type: "string" } },
              blockers: { type: "array", items: { type: "string" } },
              health_score: { type: "string" },
              action_items: { type: "array", items: { type: "string" } }
            }
          }
        });

        return Response.json(response);
      }

      default:
        return Response.json({ error: 'Invalid action' }, { status: 400 });
    }

  } catch (error) {
    console.error('AI Task Assistant Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});