import React from 'react';
import TeamTasksView from '@/components/tasks/TeamTasksView';

export default function TeamTasks() {
  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Team Tasks</h1>
        <p className="text-slate-500 mt-1">Overview of all team members tasks and workload</p>
      </div>
      <TeamTasksView />
    </div>
  );
}