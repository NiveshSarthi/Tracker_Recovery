import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { format, differenceInDays, parseISO } from 'date-fns';
import { cn } from '@/lib/utils';
import {
  ArrowLeft,
  Play,
  CheckCircle2,
  Plus,
  MoreHorizontal,
  Target,
  Calendar,
  Users,
  TrendingDown,
  AlertCircle,
  LayoutDashboard
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import SprintKanban from '@/components/sprints/SprintKanban';
import SprintSummary from '@/components/sprints/SprintSummary';
import BurndownChart from '@/components/sprints/BurndownChart';
import AddTaskToSprintDialog from '@/components/sprints/AddTaskToSprintDialog';

export default function SprintBoard() {
  const urlParams = new URLSearchParams(window.location.search);
  const sprintId = urlParams.get('id');
  const queryClient = useQueryClient();

  const [showAddTask, setShowAddTask] = useState(false);

  const { data: sprint, isLoading: sprintLoading } = useQuery({
    queryKey: ['sprint', sprintId],
    queryFn: async () => {
      const sprints = await base44.entities.Sprint.filter({ id: sprintId });
      return sprints[0];
    },
    enabled: !!sprintId,
  });

  const { data: project } = useQuery({
    queryKey: ['sprint-project', sprint?.project_id],
    queryFn: async () => {
      const projects = await base44.entities.Project.filter({ id: sprint.project_id });
      return projects[0];
    },
    enabled: !!sprint?.project_id,
  });

  const { data: sprintTasks = [], isLoading: tasksLoading } = useQuery({
    queryKey: ['sprint-tasks', sprintId],
    queryFn: () => base44.entities.Task.filter({ sprint_id: sprintId }),
    enabled: !!sprintId,
  });

  const { data: backlogTasks = [] } = useQuery({
    queryKey: ['backlog-tasks', sprint?.project_id],
    queryFn: () => base44.entities.Task.filter({ 
      project_id: sprint.project_id,
      sprint_id: null 
    }),
    enabled: !!sprint?.project_id,
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.entities.User.list(),
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => base44.entities.Department.list('name'),
  });

  const updateSprintMutation = useMutation({
    mutationFn: (data) => base44.entities.Sprint.update(sprintId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sprint', sprintId] });
    },
  });

  const updateTaskMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Task.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sprint-tasks', sprintId] });
      queryClient.invalidateQueries({ queryKey: ['backlog-tasks', sprint?.project_id] });
    },
  });

  const handleStartSprint = () => {
    updateSprintMutation.mutate({ 
      status: 'active',
      start_date: format(new Date(), 'yyyy-MM-dd')
    });
  };

  const handleCompleteSprint = () => {
    const completedPoints = sprintTasks
      .filter(t => t.status === 'done')
      .reduce((sum, t) => sum + (t.story_points || 0), 0);
    
    updateSprintMutation.mutate({ 
      status: 'completed',
      velocity: completedPoints
    });
  };

  const handleTaskMove = (taskId, newStatus) => {
    updateTaskMutation.mutate({ id: taskId, data: { status: newStatus } });
  };

  const handleAssignTask = (taskId, assigneeEmail = null) => {
    const data = { sprint_id: sprintId };
    if (assigneeEmail) data.assignee_email = assigneeEmail;
    updateTaskMutation.mutate({ id: taskId, data });
  };

  const handleRemoveTask = (taskId) => {
    updateTaskMutation.mutate({ id: taskId, data: { sprint_id: null } });
  };

  const isLoading = sprintLoading || tasksLoading;

  if (isLoading) {
    return (
      <div className="p-6 lg:p-8 space-y-6">
        <Skeleton className="h-20 w-full rounded-xl" />
        <div className="grid grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-96 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!sprint) {
    return (
      <div className="p-6 lg:p-8 text-center">
        <h2 className="text-xl font-semibold text-slate-900">Sprint not found</h2>
        <Link to={createPageUrl('Projects')}>
          <Button className="mt-4">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Projects
          </Button>
        </Link>
      </div>
    );
  }

  const daysRemaining = sprint.end_date 
    ? Math.max(0, differenceInDays(parseISO(sprint.end_date), new Date()))
    : null;

  const totalPoints = sprintTasks.reduce((sum, t) => sum + (t.story_points || 0), 0);
  const completedPoints = sprintTasks
    .filter(t => t.status === 'done')
    .reduce((sum, t) => sum + (t.story_points || 0), 0);
  const progress = sprintTasks.length > 0 ? Math.round((sprintTasks.filter(t => t.status === 'done').length / sprintTasks.length) * 100) : 0;
  const blockedTasks = sprintTasks.filter(t => t.status === 'blocked').length;

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {/* Header - Fixed */}
      <div className="flex-shrink-0 p-6 lg:p-8 pb-4 space-y-4 bg-slate-50">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link to={project ? createPageUrl(`Sprints?project=${project.id}`) : createPageUrl('Projects')}>
              <Button variant="ghost" size="icon">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <div className="flex items-center gap-2 mb-1">
                {project && (
                  <span className="text-sm text-slate-500">{project.name}</span>
                )}
                <Badge className={cn(
                  "text-xs",
                  sprint.status === 'planned' && "bg-slate-100 text-slate-600",
                  sprint.status === 'active' && "bg-emerald-100 text-emerald-700",
                  sprint.status === 'completed' && "bg-blue-100 text-blue-700"
                )}>
                  {sprint.status}
                </Badge>
              </div>
              <h1 className="text-2xl font-bold text-slate-900">{sprint.name}</h1>
              {sprint.goal && (
                <p className="text-slate-500 mt-1">{sprint.goal}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {sprint.status === 'planned' && (
              <Button 
                onClick={handleStartSprint}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                <Play className="w-4 h-4 mr-2" />
                Start Sprint
              </Button>
            )}
            {sprint.status === 'active' && (
              <Button 
                onClick={handleCompleteSprint}
                variant="outline"
              >
                <CheckCircle2 className="w-4 h-4 mr-2" />
                Complete Sprint
              </Button>
            )}
            <Button onClick={() => setShowAddTask(true)}>
              <Plus className="w-4 h-4 mr-2" />
              Add Tasks
            </Button>
          </div>
        </div>

        {/* Sprint Stats */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-500 text-sm font-medium mb-2">
              <Target className="w-4 h-4 text-blue-500" />
              Progress
            </div>
            <div className="space-y-2">
              <span className="text-2xl font-bold text-slate-900">{progress}%</span>
              <Progress value={progress} className="h-1.5 bg-slate-100" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-500 text-sm font-medium mb-2">
              <TrendingDown className="w-4 h-4 text-indigo-500" />
              Story Points
            </div>
            <span className="text-2xl font-bold text-slate-900">{completedPoints} <span className="text-slate-400 text-lg font-normal">/ {totalPoints}</span></span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-500 text-sm font-medium mb-2">
              <LayoutDashboard className="w-4 h-4 text-emerald-500" />
              Tasks
            </div>
            <span className="text-2xl font-bold text-slate-900">{sprintTasks.length}</span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-500 text-sm font-medium mb-2">
              <AlertCircle className="w-4 h-4 text-red-500" />
              Blocked
            </div>
            <span className={cn("text-2xl font-bold", blockedTasks > 0 ? "text-red-600" : "text-slate-900")}>
              {blockedTasks}
            </span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-500 text-sm font-medium mb-2">
              <Calendar className="w-4 h-4 text-slate-500" />
              Time Remaining
            </div>
            <span className="text-2xl font-bold text-slate-900">
              {daysRemaining !== null ? (
                <>{daysRemaining} <span className="text-slate-400 text-lg font-normal">days</span></>
              ) : '-'}
            </span>
          </div>
        </div>
      </div>

      {/* Main Content - Scrollable */}
      <div className="flex-1 flex flex-col gap-8 p-6 lg:p-8 pt-4 overflow-y-auto">
        {/* Kanban Board */}
        <div className="w-full">
          <SprintKanban 
            tasks={sprintTasks}
            onTaskMove={handleTaskMove}
            onRemoveTask={handleRemoveTask}
          />
        </div>

        {/* Metrics & Charts Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SprintSummary tasks={sprintTasks} sprint={sprint} />
          <BurndownChart sprint={sprint} tasks={sprintTasks} />
        </div>
      </div>

      {/* Add Task Dialog */}
      <AddTaskToSprintDialog
        open={showAddTask}
        onClose={() => setShowAddTask(false)}
        backlogTasks={backlogTasks}
        onAssign={handleAssignTask}
        users={users}
        departments={departments}
      />
    </div>
  );
}