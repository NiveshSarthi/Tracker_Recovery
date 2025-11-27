import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { format, formatDistanceToNow } from 'date-fns';
import { cn } from '@/lib/utils';
import {
  ArrowLeft,
  Edit,
  Trash2,
  Calendar,
  Clock,
  User,
  Flag,
  Tag,
  Paperclip,
  MessageSquare,
  MoreHorizontal,
  CheckCircle2,
  Circle,
  AlertCircle,
  Send,
  Plus,
  Link as LinkIcon,
  ExternalLink
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import CommentSection from '@/components/tasks/CommentSection';
import FileUpload from '@/components/common/FileUpload';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

const priorityConfig = {
  critical: { label: 'Critical', color: 'bg-red-100 text-red-700 border-red-200', icon: 'text-red-500' },
  high: { label: 'High', color: 'bg-orange-100 text-orange-700 border-orange-200', icon: 'text-orange-500' },
  medium: { label: 'Medium', color: 'bg-blue-100 text-blue-700 border-blue-200', icon: 'text-blue-500' },
  low: { label: 'Low', color: 'bg-slate-100 text-slate-700 border-slate-200', icon: 'text-slate-400' },
};

const statusConfig = {
  backlog: { label: 'Backlog', color: 'bg-slate-100 text-slate-600' },
  todo: { label: 'To Do', color: 'bg-blue-100 text-blue-600' },
  in_progress: { label: 'In Progress', color: 'bg-amber-100 text-amber-600' },
  review: { label: 'Review', color: 'bg-purple-100 text-purple-600' },
  done: { label: 'Done', color: 'bg-emerald-100 text-emerald-600' },
  blocked: { label: 'Blocked', color: 'bg-red-100 text-red-600' },
};

export default function TaskDetail() {
  const [user, setUser] = useState(null);
  const queryClient = useQueryClient();
  
  const urlParams = new URLSearchParams(window.location.search);
  const taskId = urlParams.get('id');

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
      } catch (e) {}
    };
    fetchUser();
  }, []);

  const { data: task, isLoading } = useQuery({
    queryKey: ['task', taskId],
    queryFn: async () => {
      const tasks = await base44.entities.Task.filter({ id: taskId });
      return tasks[0];
    },
    enabled: !!taskId,
  });

  const { data: project } = useQuery({
    queryKey: ['task-project', task?.project_id],
    queryFn: async () => {
      if (!task?.project_id) return null;
      const projects = await base44.entities.Project.filter({ id: task.project_id });
      return projects[0];
    },
    enabled: !!task?.project_id,
  });

  const { data: comments = [] } = useQuery({
    queryKey: ['task-comments', taskId],
    queryFn: () => base44.entities.Comment.filter({ task_id: taskId }, 'created_date'),
    enabled: !!taskId,
  });

  const { data: activities = [] } = useQuery({
    queryKey: ['task-activities', taskId],
    queryFn: () => base44.entities.Activity.filter({ task_id: taskId }, '-created_date', 20),
    enabled: !!taskId,
  });

  const { data: subtasks = [] } = useQuery({
    queryKey: ['subtasks', taskId],
    queryFn: () => base44.entities.Task.filter({ parent_task_id: taskId }),
    enabled: !!taskId,
  });

  const updateTaskMutation = useMutation({
    mutationFn: (data) => base44.entities.Task.update(taskId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task', taskId] });
    },
  });

  const deleteTaskMutation = useMutation({
    mutationFn: () => base44.entities.Task.delete(taskId),
    onSuccess: () => {
      window.location.href = createPageUrl('MyTasks');
    },
  });

  const addCommentMutation = useMutation({
    mutationFn: (content) => base44.entities.Comment.create({
      task_id: taskId,
      content,
      author_email: user?.email,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-comments', taskId] });
      setNewComment('');
    },
  });

  const handleStatusChange = (status) => {
    updateTaskMutation.mutate({ status });
  };

  const handleAddComment = () => {
    if (newComment.trim()) {
      addCommentMutation.mutate(newComment.trim());
    }
  };

  const getInitials = (email) => {
    if (!email) return '?';
    return email.slice(0, 2).toUpperCase();
  };

  if (isLoading) {
    return (
      <div className="p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
        <Skeleton className="h-10 w-96" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-96 lg:col-span-2 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!task) {
    return (
      <div className="p-6 lg:p-8 text-center">
        <h2 className="text-xl font-semibold text-slate-900">Task not found</h2>
        <Link to={createPageUrl('MyTasks')}>
          <Button className="mt-4">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Tasks
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div className="flex items-start gap-4">
          <Link to={task.project_id ? createPageUrl(`ProjectBoard?id=${task.project_id}`) : createPageUrl('MyTasks')}>
            <Button variant="ghost" size="icon">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <Badge className={cn("text-xs uppercase", statusConfig[task.task_type]?.color || 'bg-blue-100 text-blue-700')}>
                {task.task_type}
              </Badge>
              {project && (
                <Link 
                  to={createPageUrl(`ProjectBoard?id=${project.id}`)}
                  className="text-sm text-slate-500 hover:text-indigo-600 flex items-center gap-1"
                >
                  <LinkIcon className="w-3 h-3" />
                  {project.name}
                </Link>
              )}
            </div>
            <h1 className={cn(
              "text-2xl font-bold text-slate-900",
              task.status === 'done' && "line-through text-slate-500"
            )}>
              {task.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link to={createPageUrl(`EditTask?id=${task.id}`)}>
            <Button variant="outline" size="sm">
              <Edit className="w-4 h-4 mr-2" />
              Edit
            </Button>
          </Link>
          
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="icon" className="text-red-600 hover:text-red-700">
                <Trash2 className="w-4 h-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete Task</AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to delete this task? This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction 
                  onClick={() => deleteTaskMutation.mutate()}
                  className="bg-red-600 hover:bg-red-700"
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Description */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <h3 className="font-semibold text-slate-900 mb-4">Description</h3>
            {task.description ? (
              <p className="text-slate-600 whitespace-pre-wrap">{task.description}</p>
            ) : (
              <p className="text-slate-400 italic">No description provided</p>
            )}
          </div>

          {/* Subtasks */}
          {subtasks.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-900">Subtasks</h3>
                <span className="text-sm text-slate-500">
                  {subtasks.filter(s => s.status === 'done').length}/{subtasks.length} completed
                </span>
              </div>
              <div className="space-y-2">
                {subtasks.map((subtask) => (
                  <Link 
                    key={subtask.id}
                    to={createPageUrl(`TaskDetail?id=${subtask.id}`)}
                    className="flex items-center gap-3 p-3 rounded-lg hover:bg-slate-50"
                  >
                    {subtask.status === 'done' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-300" />
                    )}
                    <span className={cn(
                      "flex-1",
                      subtask.status === 'done' && "line-through text-slate-500"
                    )}>
                      {subtask.title}
                    </span>
                    <Badge className={cn("text-xs", priorityConfig[subtask.priority]?.color)}>
                      {subtask.priority}
                    </Badge>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Comments */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <h3 className="font-semibold text-slate-900 mb-4">
              Comments ({comments.length})
            </h3>

            {/* Comment Input */}
            <div className="flex gap-3 mb-6">
              <Avatar className="w-10 h-10">
                <AvatarFallback className="bg-indigo-100 text-indigo-600">
                  {getInitials(user?.email)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <Textarea
                  placeholder="Add a comment..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  rows={3}
                />
                <div className="flex justify-end mt-2">
                  <Button 
                    size="sm"
                    onClick={handleAddComment}
                    disabled={!newComment.trim() || addCommentMutation.isPending}
                  >
                    <Send className="w-4 h-4 mr-2" />
                    Send
                  </Button>
                </div>
              </div>
            </div>

            {/* Comments List */}
            <div className="space-y-4">
              {comments.map((comment) => (
                <div key={comment.id} className="flex gap-3">
                  <Avatar className="w-8 h-8">
                    <AvatarFallback className="text-xs bg-slate-100 text-slate-600">
                      {getInitials(comment.author_email)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium text-sm text-slate-900">
                        {comment.author_email}
                      </span>
                      <span className="text-xs text-slate-400">
                        {formatDistanceToNow(new Date(comment.created_date), { addSuffix: true })}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600">{comment.content}</p>
                  </div>
                </div>
              ))}
              {comments.length === 0 && (
                <p className="text-center text-slate-400 py-4">No comments yet</p>
              )}
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Status & Priority */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div>
              <label className="text-sm font-medium text-slate-500 block mb-2">Status</label>
              <Select value={task.status} onValueChange={handleStatusChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(statusConfig).map(([key, config]) => (
                    <SelectItem key={key} value={key}>
                      <Badge className={cn("text-xs", config.color)}>
                        {config.label}
                      </Badge>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Separator />

            <div>
              <label className="text-sm font-medium text-slate-500 block mb-2">Priority</label>
              <Badge className={cn("text-sm", priorityConfig[task.priority]?.color)}>
                <Flag className={cn("w-3 h-3 mr-1", priorityConfig[task.priority]?.icon)} />
                {priorityConfig[task.priority]?.label}
              </Badge>
            </div>

            <Separator />

            <div>
              <label className="text-sm font-medium text-slate-500 block mb-2">Assignee</label>
              {task.assignee_email ? (
                <div className="flex items-center gap-2">
                  <Avatar className="w-8 h-8">
                    <AvatarFallback className="text-xs bg-indigo-100 text-indigo-600">
                      {getInitials(task.assignee_email)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-sm">{task.assignee_email}</span>
                </div>
              ) : (
                <span className="text-sm text-slate-400">Unassigned</span>
              )}
            </div>

            <Separator />

            <div>
              <label className="text-sm font-medium text-slate-500 block mb-2">Reporter</label>
              {task.reporter_email ? (
                <div className="flex items-center gap-2">
                  <Avatar className="w-8 h-8">
                    <AvatarFallback className="text-xs bg-slate-100 text-slate-600">
                      {getInitials(task.reporter_email)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-sm">{task.reporter_email}</span>
                </div>
              ) : (
                <span className="text-sm text-slate-400">Unknown</span>
              )}
            </div>
          </div>

          {/* Dates & Time */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-slate-500">Start Date</label>
              <span className="text-sm">
                {task.start_date ? format(new Date(task.start_date), 'MMM d, yyyy') : '-'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-slate-500">Due Date</label>
              <span className="text-sm">
                {task.due_date ? format(new Date(task.due_date), 'MMM d, yyyy') : '-'}
              </span>
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-slate-500">Estimated</label>
              <span className="text-sm">{task.estimated_hours ? `${task.estimated_hours}h` : '-'}</span>
            </div>
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-slate-500">Actual</label>
              <span className="text-sm">{task.actual_hours ? `${task.actual_hours}h` : '-'}</span>
            </div>
            {task.story_points && (
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-slate-500">Story Points</label>
                <span className="text-sm font-medium">{task.story_points}</span>
              </div>
            )}
          </div>

          {/* Tags */}
          {task.tags && task.tags.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <label className="text-sm font-medium text-slate-500 block mb-3">Tags</label>
              <div className="flex flex-wrap gap-2">
                {task.tags.map((tag, i) => (
                  <Badge key={i} variant="secondary">{tag}</Badge>
                ))}
              </div>
            </div>
          )}

          {/* Activity */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <h3 className="font-semibold text-slate-900 mb-4">Recent Activity</h3>
            <div className="space-y-3">
              {activities.slice(0, 5).map((activity) => (
                <div key={activity.id} className="flex gap-3 text-sm">
                  <Avatar className="w-6 h-6">
                    <AvatarFallback className="text-[10px] bg-slate-100 text-slate-600">
                      {getInitials(activity.actor_email)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <span className="text-slate-600">{activity.action}</span>
                    <span className="text-slate-400 ml-2">
                      {formatDistanceToNow(new Date(activity.created_date), { addSuffix: true })}
                    </span>
                  </div>
                </div>
              ))}
              {activities.length === 0 && (
                <p className="text-sm text-slate-400">No activity yet</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}