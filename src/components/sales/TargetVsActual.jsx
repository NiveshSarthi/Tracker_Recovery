import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { format, startOfMonth, endOfMonth, isWithinInterval, parseISO } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { Target, TrendingUp, Trophy } from 'lucide-react';

export default function TargetVsActual({ user, allUsers = [] }) {
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [selectedUserEmail, setSelectedUserEmail] = useState(user?.role === 'admin' ? 'all' : user?.email);

  const { data: targets = [] } = useQuery({
    queryKey: ['sales-targets', selectedMonth],
    queryFn: () => base44.entities.SalesTarget.filter({ month: selectedMonth }),
  });

  const { data: dailyPerformances = [] } = useQuery({
    queryKey: ['daily-sales-performance', selectedMonth],
    queryFn: async () => {
      // Ideally filter by date range in query, doing client side for simplicity given tool constraints
      const all = await base44.entities.DailySalesPerformance.list('-date', 500);
      const start = startOfMonth(parseISO(`${selectedMonth}-01`));
      const end = endOfMonth(parseISO(`${selectedMonth}-01`));
      return all.filter(p => isWithinInterval(parseISO(p.date), { start, end }));
    }
  });

  const metrics = useMemo(() => {
    // Filter by user if selected
    const filteredTargets = selectedUserEmail === 'all' 
      ? targets 
      : targets.filter(t => t.user_email === selectedUserEmail);
    
    const filteredPerformance = selectedUserEmail === 'all'
      ? dailyPerformances
      : dailyPerformances.filter(p => p.user_email === selectedUserEmail);

    // Aggregate Targets
    const totalTarget = filteredTargets.reduce((acc, t) => ({
      walkins: acc.walkins + (t.walkin_target || 0),
      meetings: acc.meetings + (t.meeting_target || 0),
      followups: acc.followups + (t.followup_target || 0),
      site_visits: acc.site_visit_target + (t.site_visit_target || 0),
      bookings: acc.bookings + (t.booking_count_target || 0),
    }), { walkins: 0, meetings: 0, followups: 0, site_visits: 0, bookings: 0 });

    // Aggregate Actuals
    const totalActual = filteredPerformance.reduce((acc, p) => ({
      walkins: acc.walkins + (p.walkins_count || 0),
      meetings: acc.meetings + (p.meetings_count || 0),
      followups: acc.followups + (p.followups_count || 0),
      site_visits: acc.site_visits + (p.site_visits_count || 0),
      bookings: acc.bookings + (p.bookings_count || 0),
    }), { walkins: 0, meetings: 0, followups: 0, site_visits: 0, bookings: 0 });

    return { target: totalTarget, actual: totalActual };
  }, [targets, dailyPerformances, selectedUserEmail]);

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
           <input 
             type="month" 
             value={selectedMonth} 
             onChange={(e) => setSelectedMonth(e.target.value)}
             className="text-xs p-1 border rounded bg-transparent"
           />
           {user?.role === 'admin' && (
             <Select value={selectedUserEmail} onValueChange={setSelectedUserEmail}>
               <SelectTrigger className="w-[180px] h-8 text-xs">
                 <SelectValue placeholder="All Team" />
               </SelectTrigger>
               <SelectContent>
                 <SelectItem value="all">All Team</SelectItem>
                 {allUsers.map(u => (
                    <SelectItem key={u.email} value={u.email}>{u.full_name || u.email}</SelectItem>
                 ))}
               </SelectContent>
             </Select>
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
        
        <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-700">
           {renderProgress('Bookings (Closures)', metrics.actual.bookings, metrics.target.bookings, 'bg-emerald-500')}
        </div>
      </CardContent>
    </Card>
  );
}