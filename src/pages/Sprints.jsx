import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { format, parseISO, differenceInDays } from 'date-fns';
import { cn } from '@/lib/utils';
import {
  ArrowLeft,
  Plus,
  Play,
  CheckCircle2,
  Calendar,
  Target,
  MoreHorizontal,
  Edit,
  Trash2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import CreateSprintDialog from '@/components/sprints/CreateSprintDialog';

export default function Sprints() {
  const urlParams = new URLSearchParams(window.location.search);
  const projectId = urlParams.get('project');
  const queryClient = useQueryClient();

  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [editingSprint, setEditingSprint] = useState(null);
  const [deletingSprint, setDeletingSprint] = useState(null);
  const [selectedProjectId, setSelectedProjectId] = useState(projectId || null);

  const [user, setUser] = React.useState(null);

  React.useEffect(() => {
    const fetchUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
      } catch (e) {}
    };
    fetchUser();
  }, []);

  const { data: projects = [] } = useQuery({
    queryKey: ['all-projects'],
    queryFn: () => base44.entities.Project.list('-updated_date', 2000),
    enabled: !!user,
  });

  const project = projectId ? projects.find(p => p.id === projectId) : null;

  // Filter projects based on user permissions
  const visibleProjects = React.useMemo(() => {
    if (!user) return [];
    if (user.role === 'admin') return projects;
    
    // Show projects where user is owner or member
    return projects.filter(p => 
      p.owner_email === user.email || 
      (p.members && p.members.includes(user.email))
    );
  }, [projects, user]);

  const visibleProjectIds = visibleProjects.map(p => p.id);

  const { data: allSprints = [], isLoading } = useQuery({
    queryKey: ['sprints'],
    queryFn: () => base44.entities.Sprint.list('-created_date', 2000),
    enabled: !!user,
  });

  const { data: allTasks = [] } = useQuery({
    queryKey: ['all-tasks-for-sprints'],
    queryFn: () => base44.entities.Task.list('-created_date', 2000),
    enabled: !!user,
  });

  // Filter sprints to only show those from visible projects OR where ANY user has assigned tasks
  const sprints = React.useMemo(() => {
    // Get sprint IDs that have ANY tasks assigned
    const sprintsWithTasks = new Set(
      allTasks
        .filter(t => t.sprint_id && (t.assignee_email || (t.assignees && t.assignees.length > 0)))
        .map(t => t.sprint_id)
    );
    
    let filtered;
    if (user?.role === 'admin') {
      filtered = allSprints;
    } else {
      // Show sprints from visible projects OR that have tasks assigned to anyone
      filtered = allSprints.filter(s => 
        visibleProjectIds.includes(s.project_id) || sprintsWithTasks.has(s.id)
      );
    }
    
    // If projectId is specified in URL, filter to that project only
    if (projectId) {
      filtered = filtered.filter(s => s.project_id === projectId);
    }
    
    return filtered;
  }, [allSprints, visibleProjectIds, user, allTasks, projectId]);

  const createSprintMutation = useMutation({
    mutationFn: (data) => base44.entities.Sprint.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sprints'] });
      setShowCreateDialog(false);
      setSelectedProjectId(null);
    },
  });

  const updateSprintMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Sprint.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sprints'] });
      setEditingSprint(null);
    },
  });

  const deleteSprintMutation = useMutation({
    mutationFn: (id) => base44.entities.Sprint.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sprints'] });
      setDeletingSprint(null);
    },
  });

  const getSprintTasks = (sprintId) => allTasks.filter(t => t.sprint_id === sprintId);

  const getSprintProgress = (sprintId) => {
    const tasks = getSprintTasks(sprintId);
    if (tasks.length === 0) return 0;
    const done = tasks.filter(t => t.status === 'done').length;
    return Math.round((done / tasks.length) * 100);
  };

  const activeSprints = sprints.filter(s => s.status === 'active');
  const plannedSprints = sprints.filter(s => s.status === 'planned');
  const completedSprints = sprints.filter(s => s.status === 'completed');

  if (isLoading) {
    return (
      <div className="p-6 lg:p-8 space-y-6">
        <Skeleton className="h-16 w-full rounded-xl" />
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  const SprintCard = ({ sprint }) => {
    const tasks = getSprintTasks(sprint.id);
    const progress = getSprintProgress(sprint.id);
    const totalPoints = tasks.reduce((sum, t) => sum + (t.story_points || 0), 0);
    const daysRemaining = sprint.end_date 
      ? Math.max(0, differenceInDays(parseISO(sprint.end_date), new Date()))
      : null;

    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 hover:shadow-md transition-shadow">
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Link to={createPageUrl(`SprintBoard?id=${sprint.id}`)}>
                <h3 className="font-semibold text-slate-900 hover:text-indigo-600">
                  {sprint.name}
                </h3>
              </Link>
              <Badge className={cn(
                "text-xs",
                sprint.status === 'planned' && "bg-slate-100 text-slate-600",
                sprint.status === 'active' && "bg-emerald-100 text-emerald-700",
                sprint.status === 'completed' && "bg-blue-100 text-blue-700"
              )}>
                {sprint.status}
              </Badge>
            </div>
            {sprint.goal && (
              <p className="text-sm text-slate-500">{sprint.goal}</p>
            )}
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="w-8 h-8">
                <MoreHorizontal className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setEditingSprint(sprint)}>
                <Edit className="w-4 h-4 mr-2" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem 
                className="text-red-600"
                onClick={() => setDeletingSprint(sprint)}
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="grid grid-cols-4 gap-4 mb-4 text-sm">
          <div>
            <span className="text-slate-500 block">Tasks</span>
            <span className="font-semibold">{tasks.length}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Points</span>
            <span className="font-semibold">{totalPoints}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Duration</span>
            <span className="font-semibold">
              {sprint.start_date && sprint.end_date 
                ? `${differenceInDays(parseISO(sprint.end_date), parseISO(sprint.start_date))} days`
                : '-'
              }
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">
              {sprint.status === 'completed' ? 'Velocity' : 'Remaining'}
            </span>
            <span className="font-semibold">
              {sprint.status === 'completed' 
                ? sprint.velocity || 0
                : daysRemaining !== null ? `${daysRemaining} days` : '-'
              }
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Progress value={progress} className="flex-1 h-2" />
          <span className="text-sm font-medium text-slate-600">{progress}%</span>
        </div>

        <div className="flex items-center gap-2 mt-4 pt-4 border-t border-slate-100">
          <div className="flex items-center gap-1 text-xs text-slate-500">
            <Calendar className="w-3 h-3" />
            {sprint.start_date ? format(parseISO(sprint.start_date), 'MMM d') : 'Not started'}
            {sprint.end_date && ` - ${format(parseISO(sprint.end_date), 'MMM d')}`}
          </div>
          <div className="flex-1" />
          <Link to={createPageUrl(`SprintBoard?id=${sprint.id}`)}>
            <Button size="sm" variant="outline">
              Open Board
            </Button>
          </Link>
        </div>
      </div>
    );
  };

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to={project ? createPageUrl(`ProjectBoard?id=${project.id}`) : createPageUrl('Projects')}>
            <Button variant="ghost" size="icon">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Sprints</h1>
            {project && (
              <p className="text-slate-500">{project.name}</p>
            )}
          </div>
        </div>

        <Button 
          onClick={() => setShowCreateDialog(true)}
          className="bg-indigo-600 hover:bg-indigo-700"
          disabled={visibleProjects.length === 0}
        >
          <Plus className="w-4 h-4 mr-2" />
          Create Sprint
        </Button>
      </div>

      {/* Active Sprints */}
      {activeSprints.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">
            Active Sprint{activeSprints.length > 1 ? 's' : ''} ({activeSprints.length})
          </h2>
          <div className="space-y-4">
            {activeSprints.map(sprint => (
              <SprintCard key={sprint.id} sprint={sprint} />
            ))}
          </div>
        </div>
      )}

      {/* Planned Sprints */}
      {plannedSprints.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">
            Planned ({plannedSprints.length})
          </h2>
          <div className="space-y-4">
            {plannedSprints.map(sprint => (
              <SprintCard key={sprint.id} sprint={sprint} />
            ))}
          </div>
        </div>
      )}

      {/* Completed Sprints */}
      {completedSprints.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">
            Completed ({completedSprints.length})
          </h2>
          <div className="space-y-4">
            {completedSprints.map(sprint => (
              <SprintCard key={sprint.id} sprint={sprint} />
            ))}
          </div>
        </div>
      )}

      {sprints.length === 0 && (
        <div className="text-center py-16 bg-slate-50 rounded-2xl">
          <Target className="w-12 h-12 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-slate-900 mb-2">No sprints yet</h3>
          <p className="text-slate-500 mb-6">Create your first sprint to start planning</p>
          <Button onClick={() => setShowCreateDialog(true)} disabled={visibleProjects.length === 0}>
            <Plus className="w-4 h-4 mr-2" />
            Create Sprint
          </Button>
          {visibleProjects.length === 0 && (
            <p className="text-sm text-slate-400 mt-2">
              {user?.role === 'admin' ? 'Create a project first' : 'No accessible projects'}
            </p>
          )}
        </div>
      )}

      {/* Create/Edit Dialog */}
      <CreateSprintDialog
        open={showCreateDialog || !!editingSprint}
        onClose={() => {
          setShowCreateDialog(false);
          setEditingSprint(null);
          setSelectedProjectId(projectId || null);
        }}
        sprint={editingSprint}
        projectId={selectedProjectId || projectId}
        projects={visibleProjects}
        onProjectChange={setSelectedProjectId}
        onSave={(data) => {
          if (editingSprint) {
            updateSprintMutation.mutate({ id: editingSprint.id, data });
          } else {
            createSprintMutation.mutate({ ...data, project_id: selectedProjectId || projectId });
          }
        }}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={!!deletingSprint} onOpenChange={() => setDeletingSprint(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Sprint</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{deletingSprint?.name}"? Tasks in this sprint will be moved back to backlog.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => deleteSprintMutation.mutate(deletingSprint.id)}
              className="bg-red-600 hover:bg-red-700"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}