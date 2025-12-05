import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { format, startOfMonth, endOfMonth, isWithinInterval, parseISO, startOfWeek, endOfWeek, isSameWeek } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { Target, TrendingUp, Trophy, CalendarDays } from 'lucide-react';
import SalesEffortBreakdown from './SalesEffortBreakdown';

export default function TargetVsActual({ user, allUsers = [] }) {
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [selectedUserEmail, setSelectedUserEmail] = useState(user?.role === 'admin' ? 'all' : user?.email);
  const [selectedGroupId, setSelectedGroupId] = useState('all');
  const [selectedProjectId, setSelectedProjectId] = useState('all');

  const { data: groups = [] } = useQuery({
    queryKey: ['groups'],
    queryFn: () => base44.entities.Group.list(),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => base44.entities.Project.list(),
  });

  const { data: targets = [] } = useQuery({
    queryKey: ['sales-targets', selectedMonth],
    queryFn: () => base44.entities.SalesTarget.filter({ month: selectedMonth }),
  });

  const { data: dailyPerformance = [] } = useQuery({
    queryKey: ['daily-sales-performance', selectedMonth],
    queryFn: async () => {
      // Fetch enough history to cover the month
      return await base44.entities.DailySalesPerformance.list('-date', 2000);
    }
  });

  const { data: salesActivities = [] } = useQuery({
    queryKey: ['sales-activities', selectedMonth],
    queryFn: () => base44.entities.SalesActivity.list('-date', 2000),
  });

  const metrics = useMemo(() => {
    // Filter Daily Performance by Month
    const start = startOfMonth(parseISO(`${selectedMonth}-01`));
    const end = endOfMonth(parseISO(`${selectedMonth}-01`));
    
    const periodPerformance = dailyPerformance.filter(p => {
       const d = new Date(p.date);
       return d >= start && d <= end;
    });

    const periodActivities = salesActivities.filter(a => {
      const d = new Date(a.date);
      return d >= start && d <= end;
    });

    // Determine the list of relevant users if a Group is selected
    let groupMemberEmails = [];
    if (selectedGroupId !== 'all') {
      const group = groups.find(g => g.id === selectedGroupId);
      if (group && group.members) {
        groupMemberEmails = group.members;
      }
    }

    // Filter Targets
    const filteredTargets = targets.filter(t => {
      // 1. Project Filter
      if (selectedProjectId !== 'all' && t.project_id !== selectedProjectId) return false;
      
      // 2. User/Group Filter
      if (selectedUserEmail !== 'all') {
        // Individual View: Only show this user's targets
        return t.user_email === selectedUserEmail;
      } else if (selectedGroupId !== 'all') {
        // Team View: Show Team Target OR Member Targets
        const isGroupTarget = t.group_id === selectedGroupId;
        const isMemberTarget = t.user_email && groupMemberEmails.includes(t.user_email);
        return isGroupTarget || isMemberTarget;
      }
      return true; // All targets
    });

    // Filter Actuals (Daily Performance)
    const filteredPerformance = periodPerformance.filter(p => {
      // 1. Project Filter
      if (selectedProjectId !== 'all' && p.project_id !== selectedProjectId) return false;

      // 2. User/Group Filter
      if (selectedUserEmail !== 'all') {
        return p.user_email === selectedUserEmail;
      } else if (selectedGroupId !== 'all') {
        return groupMemberEmails.includes(p.user_email);
      }
      return true;
    });

    // Aggregate Targets
    const totalTarget = filteredTargets.reduce((acc, t) => ({
      walkins: acc.walkins + (t.walkin_target || 0),
      meetings: acc.meetings + (t.meeting_target || 0),
      followups: acc.followups + (t.followup_target || 0),
      site_visits: acc.site_visits + (t.site_visit_target || 0),
      bookings: acc.bookings + (t.booking_count_target || 0),
      weekly_bookings: acc.weekly_bookings + (t.weekly_booking_target || 0),
    }), { walkins: 0, meetings: 0, followups: 0, site_visits: 0, bookings: 0, weekly_bookings: 0 });

    // Filter Activities
    const filteredActivities = periodActivities.filter(a => {
      // 1. Project Filter (Activities don't always have project_id, so we might skip this if not needed, but let's be safe)
      // Note: SalesActivity doesn't have project_id usually, but if we wanted we could add it. For now, ignoring project filter for activities or assuming 'all'
      
      // 2. User/Group Filter
      if (selectedUserEmail !== 'all') {
        return a.user_email === selectedUserEmail;
      } else if (selectedGroupId !== 'all') {
        return groupMemberEmails.includes(a.user_email);
      }
      return true;
    });

    // Aggregate Actuals from DailyPerformance AND Activities
    const totalActual = filteredPerformance.reduce((acc, p) => ({
       walkins: acc.walkins + (p.walkins_count || 0),
       meetings: acc.meetings + (p.meetings_count || 0),
       followups: acc.followups + (p.followups_count || 0),
       site_visits: acc.site_visits + (p.site_visits_count || 0),
       bookings: acc.bookings + (p.bookings_count || 0),
    }), { walkins: 0, meetings: 0, followups: 0, site_visits: 0, bookings: 0 });

    // Add individual activities to totals
    totalActual.walkins += filteredActivities.filter(a => a.type === 'walk_in').length;
    totalActual.bookings += filteredActivities.filter(a => a.type === 'closure').length;
    // Note: Meetings/Followups are not explicitly types in SalesActivity usually, unless custom types added.
    // But check if 'type' or 'source' maps to meetings. Usually 'walk_in' and 'closure' are the main ones in LogActivityDialog.

    // Calculate Weekly Actuals (Current Week)
    const today = new Date();
    const currentWeekPerformance = filteredPerformance.filter(p => isSameWeek(parseISO(p.date), today));
    const currentWeekActivities = filteredActivities.filter(a => isSameWeek(parseISO(a.date), today));
    
    const weeklyActualBookings = currentWeekPerformance.reduce((acc, p) => acc + (p.bookings_count || 0), 0) + 
                                 currentWeekActivities.filter(a => a.type === 'closure').length;

    // Calculate User-wise Breakdown
    const breakdown = allUsers.map(u => {
       // Get user's actuals
       const userPerf = periodPerformance.filter(p => p.user_email === u.email);
       const userActs = periodActivities.filter(a => a.user_email === u.email);
       
       const userTargets = targets.filter(t => t.user_email === u.email);
       
       return {
         email: u.email,
         name: u.full_name || u.email,
         walkInsCount: userPerf.reduce((acc, p) => acc + (p.walkins_count || 0), 0) + userActs.filter(a => a.type === 'walk_in').length,
         meetingsCount: userPerf.reduce((acc, p) => acc + (p.meetings_count || 0), 0),
         followupsCount: userPerf.reduce((acc, p) => acc + (p.followups_count || 0), 0),
         siteVisitsCount: userPerf.reduce((acc, p) => acc + (p.site_visits_count || 0), 0),
         bookingsCount: userPerf.reduce((acc, p) => acc + (p.bookings_count || 0), 0) + userActs.filter(a => a.type === 'closure').length,
         targets: userTargets.reduce((acc, t) => ({
            walkins: acc.walkins + (t.walkin_target || 0),
            meetings: acc.meetings + (t.meeting_target || 0),
            followups: acc.followups + (t.followup_target || 0),
            site_visits: acc.site_visits + (t.site_visit_target || 0),
            bookings: acc.bookings + (t.booking_count_target || 0),
         }), { walkins: 0, meetings: 0, followups: 0, site_visits: 0, bookings: 0 })
       };
    });

    return { 
      target: totalTarget, 
      actual: totalActual,
      weekly: {
        target: totalTarget.weekly_bookings,
        actual: weeklyActualBookings
      },
      breakdown
    };
  }, [targets, dailyPerformance, salesActivities, selectedUserEmail, selectedGroupId, selectedProjectId, groups, allUsers, selectedMonth]);

  const renderProgress = (label, actual, target, colorClass) => {
    const percentage = target > 0 ? Math.min(Math.round((actual / target) * 100), 100) : 0;
    const isOverPerforming = actual >= target && target > 0;
    
    return (
      <div className="space-y-2">
        <div className="flex justify-between items-end">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
          <div className="text-right">
             <span className={cn("text-lg font-bold", isOverPerforming ? "text-emerald-600" : "text-slate-900")}>
               {actual}
             </span>
             <span className="text-xs text-slate-400 ml-1">/ {target}</span>
          </div>
        </div>
        <Progress value={percentage} className="h-2" indicatorClassName={colorClass} />
        {target > 0 && (
            <p className="text-xs text-right text-slate-500">{percentage}% Achieved</p>
        )}
      </div>
    );
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between pb-2">
        <div>
          <CardTitle className="text-lg flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-500" />
            Target vs Actual
          </CardTitle>
          <p className="text-sm text-slate-500">Performance for {format(new Date(selectedMonth), 'MMMM yyyy')}</p>
        </div>
        <div className="flex flex-col gap-2 items-end">
           <div className="flex gap-2">
             <input 
               type="month" 
               value={selectedMonth} 
               onChange={(e) => setSelectedMonth(e.target.value)}
               className="text-xs p-1 border rounded bg-transparent h-8"
             />
             <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                <SelectTrigger className="w-[130px] h-8 text-xs">
                  <SelectValue placeholder="All Projects" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Projects</SelectItem>
                  {projects.map(p => (
                     <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
             </Select>
           </div>
           
           {user?.role === 'admin' && (
             <div className="flex gap-2">
                <Select value={selectedGroupId} onValueChange={(v) => { setSelectedGroupId(v); setSelectedUserEmail('all'); }}>
                   <SelectTrigger className="w-[130px] h-8 text-xs">
                     <SelectValue placeholder="All Teams" />
                   </SelectTrigger>
                   <SelectContent>
                     <SelectItem value="all">All Teams</SelectItem>
                     {groups.map(g => (
                        <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                     ))}
                   </SelectContent>
                </Select>

                <Select value={selectedUserEmail} onValueChange={(v) => { setSelectedUserEmail(v); setSelectedGroupId('all'); }}>
                  <SelectTrigger className="w-[130px] h-8 text-xs">
                    <SelectValue placeholder="Individual" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Individuals</SelectItem>
                    {allUsers.map(u => (
                       <SelectItem key={u.email} value={u.email}>{u.full_name || u.email}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
             </div>
           )}
        </div>
      </CardHeader>
      <CardContent className="space-y-6 pt-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
          {renderProgress('Walk-ins', metrics.actual.walkins, metrics.target.walkins, 'bg-blue-500')}
          {renderProgress('Meetings', metrics.actual.meetings, metrics.target.meetings, 'bg-purple-500')}
          {renderProgress('Follow-ups', metrics.actual.followups, metrics.target.followups, 'bg-amber-500')}
          {renderProgress('Site Visits', metrics.actual.site_visits, metrics.target.site_visits, 'bg-indigo-500')}
        </div>
        
        <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-700">
           <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
             <Target className="w-4 h-4" /> Sales Targets (Bookings)
           </h3>
           <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
             {renderProgress('Monthly Bookings', metrics.actual.bookings, metrics.target.bookings, 'bg-emerald-500')}
             {metrics.weekly.target > 0 && (
                <div className="relative">
                   <div className="absolute -top-3 left-0 bg-blue-50 text-blue-600 text-[10px] px-2 py-0.5 rounded-full font-medium border border-blue-100 flex items-center gap-1">
                      <CalendarDays className="w-3 h-3" /> Current Week
                   </div>
                   {renderProgress('Weekly Bookings', metrics.weekly.actual, metrics.weekly.target, 'bg-cyan-500')}
                </div>
             )}
           </div>
        </div>

        {/* Forecast Section */}
        {metrics.target.bookings > 0 && (
           <div className="mt-6 p-4 bg-slate-50 rounded-lg border border-slate-100">
              <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">End of Month Forecast</h4>
              <div className="flex justify-between items-center">
                 <div>
                   <p className="text-2xl font-bold text-slate-900">
                     {Math.round(metrics.actual.bookings / (new Date().getDate() / new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate()))}
                   </p>
                   <p className="text-xs text-slate-500">Projected Bookings</p>
                 </div>
                 <div className="text-right">
                   <p className={`text-sm font-medium ${
                      Math.round(metrics.actual.bookings / (new Date().getDate() / new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate())) >= metrics.target.bookings 
                      ? 'text-emerald-600' 
                      : 'text-amber-600'
                   }`}>
                      {Math.round(metrics.actual.bookings / (new Date().getDate() / new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate())) >= metrics.target.bookings 
                        ? 'On Track to Hit Target' 
                        : 'Action Required to Hit Target'}
                   </p>
                 </div>
              </div>
           </div>
        )}

        {user?.role === 'admin' && selectedUserEmail === 'all' && (
           <div className="mt-8">
             <h3 className="text-sm font-semibold text-slate-900 mb-4">Team Efforts Breakdown</h3>
             <SalesEffortBreakdown userStats={metrics.breakdown} />
           </div>
        )}
      </CardContent>
    </Card>
  );
}