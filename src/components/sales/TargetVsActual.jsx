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

  const { data: dailyPerformances = [] } = useQuery({
    queryKey: ['daily-sales-performance', selectedMonth],
    queryFn: async () => {
      const all = await base44.entities.DailySalesPerformance.list('-date', 1000);
      const start = startOfMonth(parseISO(`${selectedMonth}-01`));
      const end = endOfMonth(parseISO(`${selectedMonth}-01`));
      return all.filter(p => isWithinInterval(parseISO(p.date), { start, end }));
    }
  });

  const metrics = useMemo(() => {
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

    // Filter Actuals
    const filteredPerformance = dailyPerformances.filter(p => {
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

    // Aggregate Actuals (Monthly)
    const totalActual = filteredPerformance.reduce((acc, p) => ({
      walkins: acc.walkins + (p.walkins_count || 0),
      meetings: acc.meetings + (p.meetings_count || 0),
      followups: acc.followups + (p.followups_count || 0),
      site_visits: acc.site_visits + (p.site_visits_count || 0),
      bookings: acc.bookings + (p.bookings_count || 0),
    }), { walkins: 0, meetings: 0, followups: 0, site_visits: 0, bookings: 0 });

    // Calculate Weekly Actuals (Current Week)
    const today = new Date();
    const currentWeekPerformance = filteredPerformance.filter(p => isSameWeek(parseISO(p.date), today));
    const weeklyActualBookings = currentWeekPerformance.reduce((acc, p) => acc + (p.bookings_count || 0), 0);

    // Calculate User-wise Breakdown
    const breakdown = allUsers.map(u => {
       // Get user's actuals
       const userPerf = dailyPerformances.filter(p => p.user_email === u.email);
       
       // Get user's targets (direct + group)
       // Note: Group targets are usually shared, so we might not want to sum them into user's personal target unless user has a share.
       // For simplicity, we only show DIRECT user targets in breakdown, or we show "Group Target" if this user is part of a group with a target?
       // Let's stick to Direct User Targets for breakdown to avoid confusion.
       const userTargets = targets.filter(t => t.user_email === u.email);
       
       return {
         email: u.email,
         name: u.full_name || u.email,
         walkInsCount: userPerf.reduce((acc, p) => acc + (p.walkins_count || 0), 0),
         meetingsCount: userPerf.reduce((acc, p) => acc + (p.meetings_count || 0), 0),
         followupsCount: userPerf.reduce((acc, p) => acc + (p.followups_count || 0), 0),
         siteVisitsCount: userPerf.reduce((acc, p) => acc + (p.site_visits_count || 0), 0),
         bookingsCount: userPerf.reduce((acc, p) => acc + (p.bookings_count || 0), 0),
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
  }, [targets, dailyPerformances, selectedUserEmail, selectedGroupId, selectedProjectId, groups, allUsers]);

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
        
        <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-700 grid grid-cols-1 md:grid-cols-2 gap-8">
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

        {user?.role === 'admin' && selectedUserEmail === 'all' && (
           <SalesEffortBreakdown userStats={metrics.breakdown} />
        )}
      </CardContent>
    </Card>
  );
}