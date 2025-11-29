import React from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { cn } from '@/lib/utils';
import {
  MoreHorizontal,
  Circle,
  ArrowRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';

const statusConfig = {
  backlog: { label: 'Backlog', color: 'bg-slate-400' },
  todo: { label: 'To Do', color: 'bg-blue-500' },
  in_progress: { label: 'In Progress', color: 'bg-amber-500' },
  review: { label: 'Review', color: 'bg-purple-500' },
  done: { label: 'Done', color: 'bg-emerald-500' },
  blocked: { label: 'Blocked', color: 'bg-red-500' },
};

export default function TasksByStatus({ tasks = [] }) {
  const statusCounts = tasks.reduce((acc, task) => {
    const status = task.status || 'backlog';
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, {});

  const total = tasks.length;

  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl sm:rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-100 dark:border-slate-700 h-full">
      <div className="flex items-center justify-between mb-4 sm:mb-6">
        <h3 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white">Tasks by Status</h3>
        <Link to={createPageUrl('MyTasks')}>
          <Button variant="ghost" size="sm" className="text-slate-500 hover:text-indigo-600">
            View all
            <ArrowRight className="w-4 h-4 ml-1" />
          </Button>
        </Link>
      </div>

      <div className="space-y-4">
        {Object.entries(statusConfig).map(([key, config]) => {
          const count = statusCounts[key] || 0;
          const percentage = total > 0 ? (count / total) * 100 : 0;
          
          return (
            <div key={key} className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <div className={cn("w-2 h-2 rounded-full", config.color)} />
                  <span className="font-medium text-slate-700 dark:text-slate-300">{config.label}</span>
                </div>
                <span className="text-slate-500 dark:text-slate-400">{count}</span>
              </div>
              <div className="h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                <div 
                  className={cn("h-full rounded-full transition-all duration-500", config.color)}
                  style={{ width: `${percentage}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {total === 0 && (
        <div className="text-center py-8 text-slate-500 dark:text-slate-400 text-sm">
          No tasks yet
        </div>
      )}
    </div>
  );
}