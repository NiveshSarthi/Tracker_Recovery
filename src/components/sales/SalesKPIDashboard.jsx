import React, { useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { format, subDays, isSameDay, parseISO, startOfDay, eachDayOfInterval, endOfDay } from 'date-fns';
import SalesSummaryCards from '@/components/sales/SalesSummaryCards';
import SalesTrendChart from '@/components/sales/SalesTrendChart';
import SalesTeamTable from '@/components/sales/SalesTeamTable';
import SalesPerformanceBreakdown from '@/components/sales/SalesPerformanceBreakdown';

export default function SalesKPIDashboard({ currentUser, users, departments }) {
  const salesDepts = departments.filter(d => d.name?.toLowerCase().includes('sales'));
  const salesDeptIds = salesDepts.map(d => d.id);
  
  const { data: invitations = [] } = useQuery({
    queryKey: ['user-invitations-sales'],
    queryFn: () => base44.entities.UserInvitation.filter({ status: 'accepted' }, '-created_date', 500),
  });
  
  const salesUsersFromEntity = users.filter(u => u.department_id && salesDeptIds.includes(u.department_id));
  
  const salesUsersFromInvitations = invitations
    .filter(inv => inv.department_id && salesDeptIds.includes(inv.department_id))
    .filter(inv => !users.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
    .map(inv => ({
      id: inv.id,
      email: inv.email,
      full_name: inv.full_name || inv.email?.split('@')[0],
      department_id: inv.department_id,
      role_id: inv.role_id,
      type: 'invitation'
    }));
  
  const salesUsers = [...salesUsersFromEntity, ...salesUsersFromInvitations];
  
  const { data: activities = [] } = useQuery({
    queryKey: ['sales-activities'],
    queryFn: () => base44.entities.SalesActivity.filter({}, '-date', 1000),
  });

  const { data: kpiSettings = [] } = useQuery({
    queryKey: ['kpi-settings'],
    queryFn: () => base44.entities.SalesKPISettings.list('-created_date', 1),
  });

  const settings = {
    tracking_period_days: parseInt(kpiSettings[0]?.tracking_period_days || 7),
    min_walkins_per_day: parseInt(kpiSettings[0]?.min_walkins_per_day || 1),
    min_closures_per_period: parseInt(kpiSettings[0]?.min_closures_per_period || 1)
  };

  const dashboardData = useMemo(() => {
    if (salesDepts.length === 0) return null;

    const today = new Date();
    const endDate = endOfDay(today);
    const startDate = startOfDay(subDays(today, settings.tracking_period_days - 1));
    
    // Generate exact array of days to iterate over
    const periodDays = eachDayOfInterval({ start: startDate, end: endDate });

    // Pre-calculate formatted date strings for matching to avoid timezone issues during iteration
    const periodActivities = activities.filter(a => {
      const d = new Date(a.date);
      // Ensure we only count approved activities for KPIs
      return d >= startDate && d <= endDate && a.approval_status === 'approved';
    }).map(a => ({
      ...a,
      dateStr: format(new Date(a.date), 'yyyy-MM-dd')
    }));

    // 1. User Stats & Daily Progress
    const userStats = salesUsers.map(user => {
      const userActs = periodActivities.filter(a => 
        a.user_email?.toLowerCase().trim() === user.email?.toLowerCase().trim()
      );
      const walkIns = userActs.filter(a => a.type === 'walk_in');
      const closures = activities.filter(a => {
        if (a.user_email?.toLowerCase() !== user.email?.toLowerCase()) return false;
        const closureDate = a.closure_date ? new Date(a.closure_date) : new Date(a.date);
        return a.status === 'closed_won' && closureDate >= startDate;
      });

      let daysWithWalkIn = 0;

      // Map strictly over the calculated interval days
      const dailyProgress = periodDays.map(day => {
        const currentDayStr = format(day, 'yyyy-MM-dd');
        // Match by formatted string YYYY-MM-DD to be 100% precise
        const count = walkIns.filter(w => w.dateStr === currentDayStr).length;
        const status = count >= settings.min_walkins_per_day ? 'met' : (count > 0 ? 'partial' : 'missed');
        
        if (count >= settings.min_walkins_per_day) daysWithWalkIn++;
        
        return {
          date: day.toISOString(),
          count,
          status
        };
      });

      const walkInKPI = daysWithWalkIn / settings.tracking_period_days;
      const closureKPI = closures.length >= settings.min_closures_per_period;
      
      // Calculate Volume-based Compliance as requested
      const totalUserTargetWalkIns = settings.tracking_period_days * settings.min_walkins_per_day;
      const walkInCompliance = Math.round((walkIns.length / (totalUserTargetWalkIns || 1)) * 100); 
      
      const totalUserTargetClosures = settings.min_closures_per_period;
      const closureCompliance = Math.round((closures.length / (totalUserTargetClosures || 1)) * 100);

      return {
        user,
        walkInsCount: walkIns.length,
        closuresCount: closures.length,
        dailyProgress,
        walkInCompliance, 
        closureKPI,
        closureCompliance
      };
    });

    // 2. Totals & Compliance
    const totalWalkIns = userStats.reduce((acc, s) => acc + s.walkInsCount, 0);
    const totalClosures = userStats.reduce((acc, s) => acc + s.closuresCount, 0);
    
    const totalExpectedWalkIns = (salesUsers.length || 1) * settings.tracking_period_days * settings.min_walkins_per_day;
    const totalExpectedClosures = (salesUsers.length || 1) * settings.min_closures_per_period;
    
    const teamWalkInCompliance = Math.round((totalWalkIns / totalExpectedWalkIns) * 100);
    const teamClosureCompliance = Math.round((totalClosures / totalExpectedClosures) * 100);

    // 3. Chart Data (Aggregation by Date)
    const chartData = periodDays.map(day => {
      const dateStr = day.toISOString();
      const dayActs = periodActivities.filter(a => isSameDay(parseISO(a.date), day));
      
      const dayWalkIns = dayActs.filter(a => a.type === 'walk_in').length;
      const dayClosures = dayActs.filter(a => {
        const closureDate = a.closure_date ? new Date(a.closure_date) : new Date(a.date);
        return a.status === 'closed_won' && isSameDay(closureDate, day);
      }).length;

      return {
        date: dateStr,
        walkIns: dayWalkIns,
        closures: dayClosures
      };
    });

    return {
      userStats,
      totals: {
        walkIns: totalWalkIns,
        closures: totalClosures,
        expectedWalkIns: totalExpectedWalkIns,
        expectedClosures: totalExpectedClosures,
        walkInCompliance: teamWalkInCompliance,
        closureCompliance: teamClosureCompliance
      },
      chartData,
      period: settings.tracking_period_days
    };

  }, [salesUsers, activities, settings.tracking_period_days, settings.min_walkins_per_day, settings.min_closures_per_period]);

  if (!dashboardData) return null;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          <SalesSummaryCards 
            totalWalkIns={dashboardData.totals.walkIns}
            expectedWalkIns={dashboardData.totals.expectedWalkIns}
            walkInCompliance={dashboardData.totals.walkInCompliance}
            totalClosures={dashboardData.totals.closures}
            expectedClosures={dashboardData.totals.expectedClosures}
            closureCompliance={dashboardData.totals.closureCompliance}
            period={dashboardData.period}
          />
          <SalesTrendChart 
            data={dashboardData.chartData} 
            period={dashboardData.period} 
          />
        </div>
        <div>
          <SalesPerformanceBreakdown 
            activities={activities} 
            currentUser={currentUser}
          />
        </div>
      </div>

      <SalesTeamTable 
        userStats={dashboardData.userStats} 
        trackingPeriod={dashboardData.period} 
      />
    </div>
  );
}