import React, { useState, useEffect, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { format, startOfMonth, endOfMonth, isSameMonth, isSameDay, addDays } from 'date-fns';
import {
  TrendingUp,
  Users,
  Calendar,
  Target,
  Footprints,
  Phone,
  Briefcase,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import SalesTargetsManager from '@/components/sales/SalesTargetsManager';
import DailyPerformanceUpdate from '@/components/sales/DailyPerformanceUpdate';
import SalesHierarchyView from '@/components/sales/SalesHierarchyView';
import SalesTeamTable from '@/components/sales/SalesTeamTable';
import SalesAnalyticsCharts from '@/components/sales/SalesAnalyticsCharts';

export default function SalesPerformance() {
  const [user, setUser] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
      } catch (e) {}
    };
    fetchUser();
  }, []);

  // Fetch Users & Departments
  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => base44.entities.Department.list('name', 100),
  });
  
  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.entities.User.list('-created_date', 2000),
  });
  
  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => base44.entities.Project.list(),
  });

  const { data: groups = [] } = useQuery({
    queryKey: ['groups'],
    queryFn: () => base44.entities.Group.list(),
  });

  // Fetch Invitations (to include pending members)
  const { data: invitations = [] } = useQuery({
    queryKey: ['user-invitations-sales'],
    queryFn: () => base44.entities.UserInvitation.filter({}, '-created_date', 500),
  });

  // Fetch Targets for Month
  const { data: targets = [] } = useQuery({
    queryKey: ['sales-targets', selectedMonth],
    queryFn: () => base44.entities.SalesTarget.filter({ period_key: selectedMonth }, '-created_date', 200),
  });

  // Fetch Daily Performance
  // Note: Fetching 1000 records to ensure we cover the team. In production, might need better filtering.
  const { data: dailyPerformance = [] } = useQuery({
    queryKey: ['daily-sales-performance'],
    queryFn: () => base44.entities.DailySalesPerformance.filter({}, '-date', 2000),
  });

  // Helper to check for sales-related terms
  const isSalesRelated = (text) => {
    if (!text) return false;
    const lower = text.toLowerCase();
    return lower.includes('sales') || 
           lower.includes('business') || 
           lower.includes('bd') || 
           lower.includes('account') ||
           lower.includes('revenue') ||
           lower.includes('growth');
  };

  const salesDeptIds = departments
    .filter(d => isSalesRelated(d.name))
    .map(d => d.id);
  
  // Merge Users and Invitations
  const allPotentialMembers = useMemo(() => {
    const mappedInvitations = invitations
      .filter(inv => inv.status === 'pending') // Only pending, accepted ones should be in users list
      .filter(inv => !users.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
      .map(inv => ({
        ...inv,
        id: `inv-${inv.id}`,
        is_invitation: true,
        role: 'user' // Default for display
      }));
    return [...users, ...mappedInvitations];
  }, [users, invitations]);

  // Filter users: Only Sales Department members OR those with active sales data/targets
  const salesUsers = useMemo(() => allPotentialMembers.filter(u => {
     // 1. Check Department (broadened match)
     const inSalesDept = u.department_id && salesDeptIds.includes(u.department_id);
     
     // 2. Check Job Title (fallback if department match fails)
     const hasSalesTitle = isSalesRelated(u.job_title);

     // 3. Check Active Data/Targets
     const hasData = dailyPerformance.some(d => d.user_email === u.email);
     const hasTarget = targets.some(t => t.user_email === u.email);
     
     // Include if any condition is met
     return inSalesDept || hasSalesTitle || hasData || hasTarget;
  }), [allPotentialMembers, salesDeptIds, dailyPerformance, targets]);

  const isSalesUser = user?.department_id && salesDeptIds.includes(user.department_id);
  const isAdmin = user?.role === 'admin';

  // Calculate Metrics
  const metrics = useMemo(() => {
    if (!user) return null;

    const monthStart = startOfMonth(new Date(selectedMonth));
    const monthEnd = endOfMonth(new Date(selectedMonth));
    const today = new Date();
    const todayStr = format(today, 'yyyy-MM-dd');

    // Filter performance for this month
    const monthPerformance = dailyPerformance.filter(d => {
       const date = new Date(d.date);
       return date >= monthStart && date <= monthEnd;
    });

    // Filter for specific user
    const myPerformance = monthPerformance.filter(d => d.user_email === user.email);
    const myTodayPerformance = myPerformance.find(d => d.date === todayStr);

    // Targets
    const myTarget = targets.find(t => t.user_email === user.email && t.period_key === selectedMonth);
    // Team Target (if user is in a group)
    // Assuming user belongs to one primary group for now or we check all
    // Just summing up all team targets for simplicity or finding relevant group target
    const teamTargets = targets.filter(t => t.group_id); // All team targets
    
    // Totals MTD
    const myTotals = myPerformance.reduce((acc, curr) => ({
        walkins: acc.walkins + (curr.walkins_count || 0),
        meetings: acc.meetings + (curr.meetings_count || 0),
        followups: acc.followups + (curr.followups_count || 0),
        bookings: acc.bookings + (curr.bookings_count || 0),
        bookingValue: acc.bookingValue + (curr.booking_value || 0),
    }), { walkins: 0, meetings: 0, followups: 0, bookings: 0, bookingValue: 0 });

    // Team Totals MTD (All Sales Users)
    const teamTotals = monthPerformance.reduce((acc, curr) => ({
        walkins: acc.walkins + (curr.walkins_count || 0),
        meetings: acc.meetings + (curr.meetings_count || 0),
        bookings: acc.bookings + (curr.bookings_count || 0),
        bookingValue: acc.bookingValue + (curr.booking_value || 0),
    }), { walkins: 0, meetings: 0, bookings: 0, bookingValue: 0 });

    // Targets Sums
    const myBookingTarget = myTarget?.booking_count_target || 0;
    const myBookingValueTarget = myTarget?.booking_value_target || 0;

    const teamBookingTarget = targets.reduce((acc, t) => acc + (t.booking_count_target || 0), 0);
    const teamBookingValueTarget = targets.reduce((acc, t) => acc + (t.booking_value_target || 0), 0);

    // Today's Stats
    const todayStats = {
        walkins: myTodayPerformance?.walkins_count || 0,
        meetings: myTodayPerformance?.meetings_count || 0,
        followups: myTodayPerformance?.followups_count || 0,
    };

    // Prepare Team Stats for Table
    const teamStats = salesUsers.map(u => {
        const userLogs = monthPerformance.filter(d => d.user_email === u.email);
        const totalWalkins = userLogs.reduce((acc, l) => acc + (l.walkins_count || 0), 0);
        const totalBookings = userLogs.reduce((acc, l) => acc + (l.bookings_count || 0), 0);
        
        // Get user target for compliance
        const uTarget = targets.find(t => t.user_email === u.email && t.period_key === selectedMonth);
        // Default target if not set (to avoid division by zero or massive percentages)
        const walkinTarget = uTarget?.walkin_target || 1; // Avoid 0
        
        const compliance = Math.round((totalWalkins / walkinTarget) * 100);

        // Daily Progress (Last 7 Days)
        const last7Days = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const dStr = format(d, 'yyyy-MM-dd');
            const log = dailyPerformance.find(l => l.user_email === u.email && l.date === dStr);
            const count = log?.walkins_count || 0;
            // Simple threshold for visual: >0 is partial, >= daily_avg_target is met
            // Assuming daily target is roughly monthly / 30
            const dailyTarget = Math.ceil(walkinTarget / 30) || 1;
            
            last7Days.push({
                date: dStr,
                count,
                status: count >= dailyTarget ? 'met' : (count > 0 ? 'partial' : 'missed')
            });
        }

        return {
            user: u,
            walkInsCount: totalWalkins,
            closuresCount: totalBookings,
            walkInCompliance: compliance,
            dailyProgress: last7Days
        };
    });

    return {
        myTotals,
        teamTotals,
        myTarget: { bookingCount: myBookingTarget, bookingValue: myBookingValueTarget },
        teamTarget: { bookingCount: teamBookingTarget, bookingValue: teamBookingValueTarget },
        todayStats,
        forecast: {
             // Simple linear forecast: (current / days_passed) * total_days
             bookingValue: (myTotals.bookingValue / (today.getDate() || 1)) * 30
        },
        teamStats
    };
  }, [dailyPerformance, targets, user, selectedMonth, salesUsers]);

  if (!user) return <div className="p-8">Loading...</div>;

  return (
    <div className="p-6 lg:p-8 space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sales Dashboard</h1>
          <p className="text-slate-500 mt-1">Performance Overview & Targets</p>
        </div>
        <div className="flex items-center gap-2">
            <DailyPerformanceUpdate user={user} projects={projects} />
        </div>
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="mb-6">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="targets">Targets</TabsTrigger>
          <TabsTrigger value="team">Team Performance</TabsTrigger>
          <TabsTrigger value="hierarchy">Hierarchy</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
            {/* Top Panel - Targets & Today */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                {/* MTD Booking Target vs Achieved */}
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500">MTD Booking Value</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-indigo-600">
                            ${metrics?.myTotals.bookingValue.toLocaleString()}
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                            Target: ${metrics?.myTarget.bookingValue.toLocaleString()}
                        </div>
                        <Progress 
                            value={metrics?.myTarget.bookingValue ? (metrics.myTotals.bookingValue / metrics.myTarget.bookingValue) * 100 : 0} 
                            className="h-2 mt-3" 
                        />
                    </CardContent>
                </Card>

                {/* Team Target vs Achieved */}
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500">Team Booking Value</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-purple-600">
                            ${metrics?.teamTotals.bookingValue.toLocaleString()}
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                            Total Target: ${metrics?.teamTarget.bookingValue.toLocaleString()}
                        </div>
                         <Progress 
                            value={metrics?.teamTarget.bookingValue ? (metrics.teamTotals.bookingValue / metrics.teamTarget.bookingValue) * 100 : 0} 
                            className="h-2 mt-3" 
                        />
                    </CardContent>
                </Card>

                {/* Forecast */}
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500">Month Forecast</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-emerald-600">
                             ${Math.round(metrics?.forecast.bookingValue || 0).toLocaleString()}
                        </div>
                        <div className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                             <TrendingUp className="w-3 h-3" /> Projected based on current pace
                        </div>
                    </CardContent>
                </Card>

                {/* Today's Effort Summary */}
                <Card className="bg-slate-50 border-slate-200">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500">Today's Efforts</CardTitle>
                    </CardHeader>
                    <CardContent>
                         <div className="grid grid-cols-3 gap-2 text-center">
                             <div>
                                 <div className="text-lg font-bold text-blue-600">{metrics?.todayStats.walkins}</div>
                                 <div className="text-[10px] text-slate-500 uppercase">Walk-ins</div>
                             </div>
                             <div>
                                 <div className="text-lg font-bold text-purple-600">{metrics?.todayStats.meetings}</div>
                                 <div className="text-[10px] text-slate-500 uppercase">Meetings</div>
                             </div>
                             <div>
                                 <div className="text-lg font-bold text-amber-600">{metrics?.todayStats.followups}</div>
                                 <div className="text-[10px] text-slate-500 uppercase">Follow-ups</div>
                             </div>
                         </div>
                    </CardContent>
                </Card>
            </div>

            {/* Visual Analytics Section */}
            <div className="mb-8">
                <SalesAnalyticsCharts 
                    dailyData={dailyPerformance} 
                    projects={projects} 
                    selectedMonth={selectedMonth} 
                />
            </div>

            {/* Reports Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <Card>
                    <CardHeader>
                        <CardTitle>Daily Walk-in Report</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                           {dailyPerformance.slice(0, 5).map((log, i) => (
                               <div key={i} className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-0 last:pb-0">
                                   <div className="flex items-center gap-3">
                                       <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 text-xs font-bold">
                                           {log.walkins_count}
                                       </div>
                                       <div>
                                           <div className="text-sm font-medium">{log.user_email}</div>
                                           <div className="text-xs text-slate-500">{format(new Date(log.date), 'MMM d')}</div>
                                       </div>
                                   </div>
                                   <div className="text-sm font-semibold">{log.walkins_count} Walk-ins</div>
                               </div>
                           ))}
                           {dailyPerformance.length === 0 && <div className="text-center text-slate-500 py-4">No data available</div>}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Underperformer Alert (Low Walk-ins)</CardTitle>
                    </CardHeader>
                    <CardContent>
                         <div className="space-y-3">
                             {salesUsers.map(u => {
                                 // Check if user has logged any walkins recently
                                 const userLogs = dailyPerformance.filter(d => d.user_email === u.email);
                                 const totalWalkins = userLogs.reduce((acc, l) => acc + (l.walkins_count || 0), 0);
                                 if (totalWalkins < 5 && userLogs.length > 0) { // Threshold example
                                     return (
                                         <div key={u.id} className="flex items-center gap-3 p-3 bg-red-50 rounded-lg border border-red-100">
                                             <AlertTriangle className="w-5 h-5 text-red-600" />
                                             <div>
                                                 <div className="text-sm font-medium text-red-900">{u.full_name}</div>
                                                 <div className="text-xs text-red-700">Only {totalWalkins} walk-ins this month</div>
                                             </div>
                                         </div>
                                     );
                                 }
                                 return null;
                             })}
                         </div>
                    </CardContent>
                </Card>
            </div>
        </TabsContent>

        <TabsContent value="targets">
             <SalesTargetsManager users={salesUsers} projects={projects} />
        </TabsContent>

        <TabsContent value="team">
             <SalesTeamTable 
                 userStats={metrics?.teamStats || []}
                 trackingPeriod={30}
             />
        </TabsContent>

        <TabsContent value="hierarchy">
            <SalesHierarchyView />
        </TabsContent>
      </Tabs>
    </div>
  );
}