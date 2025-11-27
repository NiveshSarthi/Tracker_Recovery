import React from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { format, isPast, isToday, isTomorrow } from 'date-fns';
import { cn } from '@/lib/utils';
import {
  Calendar,
  AlertCircle,
  Paperclip,
  MessageSquare,
  CheckCircle2,
  Clock,
  Flag
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

const priorityConfig = {
  critical: { color: 'border-l-red-500', badge: 'bg-red-100 text-red-700', icon: 'text-red-500' },
  high: { color: 'border-l-orange-500', badge: 'bg-orange-100 text-orange-700', icon: 'text-orange-500' },
  medium: { color: 'border-l-blue-500', badge: 'bg-blue-100 text-blue-700', icon: 'text-blue-500' },
  low: { color: 'border-l-slate-400', badge: 'bg-slate-100 text-slate-700', icon: 'text-slate-400' },
};

const taskTypeConfig = {
  epic: { color: 'bg-purple-100 text-purple-700' },
  story: { color: 'bg-green-100 text-green-700' },
  task: { color: 'bg-blue-100 text-blue-700' },
  bug: { color: 'bg-red-100 text-red-700' },
  feature: { color: 'bg-indigo-100 text-indigo-700' },
  improvement: { color: 'bg-amber-100 text-amber-700' },
  subtask: { color: 'bg-slate-100 text-slate-700' },
};

export default function TaskCard({ task, isDragging = false, onStatusChange }) {
  const getInitials = (email) => {
    if (!email) return '?';
    return email.slice(0, 2).toUpperCase();
  };

  const getDueDateInfo = () => {
    if (!task.due_date) return null;
    const date = new Date(task.due_date);
    const isOverdue = isPast(date) && !isToday(date) && task.status !== 'done';
    
    let label;
    if (isToday(date)) label = 'Today';
    else if (isTomorrow(date)) label = 'Tomorrow';
    else label = format(date, 'MMM d');

    return { label, isOverdue };
  };

  const dueInfo = getDueDateInfo();
  const priority = priorityConfig[task.priority] || priorityConfig.medium;
  const taskType = taskTypeConfig[task.task_type] || taskTypeConfig.task;

  return (
    <Link 
      to={createPageUrl(`TaskDetail?id=${task.id}`)}
      className="block"
    >
      <div className={cn(
        "bg-white rounded-lg border border-slate-200 border-l-4 p-4 hover:shadow-md transition-all cursor-pointer group",
        priority.color,
        isDragging && "shadow-xl ring-2 ring-indigo-500",
        task.status === 'blocked' && "bg-red-50 border-red-200"
      )}>
        {/* Header with type and priority */}
        <div className="flex items-center justify-between mb-2">
          <Badge className={cn("text-[10px] uppercase tracking-wider font-semibold", taskType.color)}>
            {task.task_type || 'task'}
          </Badge>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger>
                <Flag className={cn("w-3.5 h-3.5", priority.icon)} />
              </TooltipTrigger>
              <TooltipContent>
                <p className="capitalize">{task.priority} priority</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>

        {/* Title */}
        <h4 className={cn(
          "font-medium text-slate-900 text-sm leading-snug group-hover:text-indigo-600 transition-colors line-clamp-2",
          task.status === 'done' && "line-through text-slate-500"
        )}>
          {task.title}
        </h4>

        {/* Tags */}
        {task.tags && task.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {task.tags.slice(0, 3).map((tag, i) => (
              <span 
                key={i} 
                className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded"
              >
                {tag}
              </span>
            ))}
            {task.tags.length > 3 && (
              <span className="text-[10px] text-slate-400">+{task.tags.length - 3}</span>
            )}
          </div>
        )}

        {/* Progress bar */}
        {task.progress > 0 && task.progress < 100 && (
          <div className="mt-3">
            <div className="h-1 bg-slate-100 rounded-full overflow-hidden">
              <div 
                className="h-full bg-indigo-500 rounded-full transition-all"
                style={{ width: `${task.progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-3 text-xs text-slate-500">
            {/* Due date */}
            {dueInfo && (
              <span className={cn(
                "flex items-center gap-1",
                dueInfo.isOverdue && "text-red-600 font-medium"
              )}>
                {dueInfo.isOverdue ? (
                  <AlertCircle className="w-3 h-3" />
                ) : (
                  <Calendar className="w-3 h-3" />
                )}
                {dueInfo.label}
              </span>
            )}

            {/* Story points */}
            {task.story_points && (
              <span className="flex items-center gap-1">
                <span className="w-4 h-4 bg-indigo-100 text-indigo-600 rounded text-[10px] font-bold flex items-center justify-center">
                  {task.story_points}
                </span>
              </span>
            )}

            {/* Attachments */}
            {task.attachments && task.attachments.length > 0 && (
              <span className="flex items-center gap-1">
                <Paperclip className="w-3 h-3" />
                {task.attachments.length}
              </span>
            )}
          </div>

          {/* Assignee */}
          {task.assignee_email && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <Avatar className="w-6 h-6">
                    <AvatarFallback className="text-[10px] bg-indigo-100 text-indigo-600 font-medium">
                      {getInitials(task.assignee_email)}
                    </AvatarFallback>
                  </Avatar>
                </TooltipTrigger>
                <TooltipContent>
                  <p>{task.assignee_email}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>

        {/* Blocked indicator */}
        {task.status === 'blocked' && task.blocked_reason && (
          <div className="mt-3 p-2 bg-red-100 rounded text-xs text-red-700 flex items-start gap-2">
            <AlertCircle className="w-3 h-3 mt-0.5 flex-shrink-0" />
            <span className="line-clamp-2">{task.blocked_reason}</span>
          </div>
        )}
      </div>
    </Link>
  );
}