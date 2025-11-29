import React from 'react';
import { cn } from '@/lib/utils';
import { Users, AlertTriangle } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';

export default function TeamWorkload({ tasks = [], users = [] }) {
  // Calculate workload per team member
  const teamWorkload = users.map(user => {
    const userTasks = tasks.filter(t => t.assignee_email === user.email && t.status !== 'done');
    const inProgress = userTasks.filter(t => t.status === 'in_progress').length;
    const overdue = userTasks.filter(t => {
      if (!t.due_date) return false;
      return new Date(t.due_date) < new Date();
    }).length;
    const totalHours = userTasks.reduce((sum, t) => sum + (t.estimated_hours || 0), 0);

    return {
      ...user,
      taskCount: userTasks.length,
      inProgress,
      overdue,
      totalHours
    };
  }).filter(u => u.taskCount > 0).sort((a, b) => b.taskCount - a.taskCount);

  const maxTasks = Math.max(...teamWorkload.map(u => u.taskCount), 1);

  const getInitials = (user) => {
    if (user.full_name) {
      return user.full_name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
    }
    return user.email?.slice(0, 2).toUpperCase() || '?';
  };

  if (teamWorkload.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-4 h-4 text-indigo-600" />
          <h3 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white">Team Workload</h3>
        </div>
        <div className="text-center py-6 sm:py-8">
          <Users className="w-8 h-8 sm:w-10 sm:h-10 text-slate-200 dark:text-slate-600 mx-auto mb-3" />
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">No assigned tasks</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-indigo-600" />
          <h3 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white">Team Workload</h3>
        </div>
        <Badge variant="outline" className="text-xs">
          {teamWorkload.length} members
        </Badge>
      </div>

      <div className="space-y-4">
        {teamWorkload.slice(0, 6).map((member) => {
          const loadPercentage = (member.taskCount / maxTasks) * 100;
          const isOverloaded = member.taskCount > 10;

          return (
            <div key={member.email} className="flex items-center gap-3">
              <Avatar className="w-8 h-8 flex-shrink-0">
                <AvatarFallback className={cn(
                  "text-xs",
                  isOverloaded ? "bg-red-100 text-red-600" : "bg-indigo-100 text-indigo-600"
                )}>
                  {getInitials(member)}
                </AvatarFallback>
              </Avatar>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {member.full_name || member.email?.split('@')[0]}
                  </span>
                  <div className="flex items-center gap-2">
                    {member.overdue > 0 && (
                      <span className="flex items-center gap-1 text-xs text-red-600">
                        <AlertTriangle className="w-3 h-3" />
                        {member.overdue}
                      </span>
                    )}
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {member.taskCount} tasks
                    </span>
                  </div>
                </div>
                <Progress 
                  value={loadPercentage} 
                  className={cn("h-1.5", isOverloaded && "[&>div]:bg-red-500")}
                />
                <div className="flex items-center gap-2 mt-1 text-xs text-slate-400 dark:text-slate-500">
                  <span>{member.inProgress} in progress</span>
                  {member.totalHours > 0 && (
                    <span>• {member.totalHours}h estimated</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}