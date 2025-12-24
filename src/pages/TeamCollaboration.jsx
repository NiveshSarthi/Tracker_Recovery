import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import {
  Users,
  Calendar,
  MessageSquare,
  TrendingUp,
  Bell,
  CheckCircle2
} from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import TeamCalendar from '@/components/collaboration/TeamCalendar';

export default function TeamCollaboration() {
  const [user, setUser] = React.useState(null);
  const navigate = useNavigate();

  React.useEffect(() => {
    const fetchUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
      } catch (e) {}
    };
    fetchUser();
  }, []);

  const { data: recentComments = [] } = useQuery({
    queryKey: ['recent-comments'],
    queryFn: () => base44.entities.Comment.list('-created_date', 20),
  });

  const { data: recentActivities = [] } = useQuery({
    queryKey: ['recent-activities'],
    queryFn: () => base44.entities.Activity.list('-created_date', 20),
  });

  const { data: tasks = [] } = useQuery({
    queryKey: ['collaboration-tasks'],
    queryFn: () => base44.entities.Task.list('-updated_date', 100),
  });

  const handleTaskClick = (task) => {
    if (task?.id) {
      navigate(createPageUrl('TaskDetail', `?id=${task.id}`));
    }
  };

  // Stats
  const stats = {
    activeDiscussions: recentComments.length,
    teamMembers: new Set(tasks.map(t => t.assignee_email).filter(Boolean)).size,
    recentActivities: recentActivities.length,
    upcomingDeadlines: tasks.filter(t => 
      t.due_date && new Date(t.due_date) > new Date() && 
      new Date(t.due_date) < new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    ).length,
  };

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Team Collaboration</h1>
          <p className="text-slate-500 mt-1">Real-time updates, discussions, and team calendar</p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="bg-gradient-to-br from-indigo-500 to-purple-600 text-white border-0">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-indigo-100">Active Discussions</p>
                <p className="text-3xl font-bold mt-1">{stats.activeDiscussions}</p>
              </div>
              <div className="w-12 h-12 rounded-lg bg-white/20 backdrop-blur flex items-center justify-center">
                <MessageSquare className="w-6 h-6" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-emerald-500 to-teal-600 text-white border-0">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-emerald-100">Team Members</p>
                <p className="text-3xl font-bold mt-1">{stats.teamMembers}</p>
              </div>
              <div className="w-12 h-12 rounded-lg bg-white/20 backdrop-blur flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-amber-500 to-orange-600 text-white border-0">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-amber-100">Recent Activities</p>
                <p className="text-3xl font-bold mt-1">{stats.recentActivities}</p>
              </div>
              <div className="w-12 h-12 rounded-lg bg-white/20 backdrop-blur flex items-center justify-center">
                <TrendingUp className="w-6 h-6" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-rose-500 to-pink-600 text-white border-0">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-rose-100">Upcoming Deadlines</p>
                <p className="text-3xl font-bold mt-1">{stats.upcomingDeadlines}</p>
              </div>
              <div className="w-12 h-12 rounded-lg bg-white/20 backdrop-blur flex items-center justify-center">
                <Bell className="w-6 h-6" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Team Calendar */}
      <TeamCalendar user={user} onTaskClick={handleTaskClick} />

      {/* Recent Activity Feed */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-indigo-600" />
            Recent Team Activity
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {recentActivities.slice(0, 10).map((activity) => (
              <div key={activity.id} className="flex items-start gap-3 p-3 rounded-lg hover:bg-slate-50 transition-colors">
                <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center flex-shrink-0">
                  <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-900">
                    <span className="font-medium">{activity.actor_email?.split('@')[0]}</span>
                    {' '}
                    <span className="text-slate-600">{activity.action}</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {new Date(activity.created_date).toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}