import React, { useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { format, startOfMonth, endOfMonth, isSameDay, getDaysInMonth, getDate, isWithinInterval, subDays, startOfWeek, endOfWeek } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { 
  TrendingUp, 
  Users, 
  Calendar, 
  Target, 
  AlertTriangle, 
  Trophy,
  Briefcase,
  ArrowUpRight,
  Footprints,
  Phone,
  CheckCircle2
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell
} from 'recharts';

const COLORS = ['#6366F1', '#EC4899', '#8B5CF6', '#10B981', '#F59E0B'];

export default function SalesPhase1Dashboard({ user }) {
  const currentMonth = format(new Date(), 'yyyy-MM');
  const today = new Date();

  // Fetch Data
  const { data: targets = [] } = useQuery({
    queryKey: ['sales-targets', currentMonth],
    queryFn: () => base44.entities.SalesTarget.filter({ month: currentMonth }),
  });

  const { data: dailyPerformance = [] } = useQuery({
    queryKey: ['daily-sales-performance', currentMonth],
    queryFn: () => base44.entities.DailySalesPerformance.filter({}, '-date', 1000), // Fetch enough for calculations
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.entities.User.list(),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => base44.entities.Project.list(),
  });

  // Calculations
  const metrics = useMemo(() => {
    // Filter performance for current month only
    const monthPerformance = dailyPerformance.filter(p => p.date.startsWith(currentMonth));
    const todayPerformance = monthPerformance.filter(p => isSameDay(new Date(p.date), today));

    // MTD Aggregates
    const mtdActual = monthPerformance.reduce((acc, p) => ({
      walkins: acc.walkins + (p.walkins_count || 0),
      meetings: acc.meetings + (p.meetings_count || 0),
      followups: acc.followups + (p.followups_count || 0),
      bookings: acc.bookings + (p.bookings_count || 0),
    }), { walkins: 0, meetings: 0, followups: 0, bookings: 0 });

    // Today Aggregates
    const todayActual = todayPerformance.reduce((acc, p) => ({
      walkins: acc.walkins + (p.walkins_count || 0),
      meetings: acc.meetings + (p.meetings_count || 0),
      followups: acc.followups + (p.followups_count || 0),
    }), { walkins: 0, meetings: 0, followups: 0 });

    // Targets Aggregates
    const totalTargets = targets.reduce((acc, t) => ({
      bookings: acc.bookings + (t.booking_count_target || 0),
    }), { bookings: 0 });

    // Forecast
    const dayOfMonth = getDate(today);
    const daysInMonth = getDaysInMonth(today);
    const forecastBookings = dayOfMonth > 0 
      ? Math.round((mtdActual.bookings / dayOfMonth) * daysInMonth) 
      : 0;

    const performancePercent = totalTargets.bookings > 0 
      ? Math.min(Math.round((mtdActual.bookings / totalTargets.bookings) * 100), 100) 
      : 0;

    // Weekly Performance (Last 7 days)
    const weekStart = subDays(today, 7);
    const weekPerformance = dailyPerformance.filter(p => 
      isWithinInterval(new Date(p.date), { start: weekStart, end: today })
    );

    // User Performance Aggregation
    const userPerf = users.map(u => {
      const uPerf = monthPerformance.filter(p => p.user_email === u.email);
      const uToday = todayPerformance.find(p => p.user_email === u.email);
      const uTarget = targets.find(t => t.user_email === u.email);
      
      const totalBookings = uPerf.reduce((sum, p) => sum + (p.bookings_count || 0), 0);
      const totalEffort = uPerf.reduce((sum, p) => sum + (p.walkins_count || 0) + (p.meetings_count || 0), 0);

      return {
        user: u,
        today: uToday || { walkins_count: 0, meetings_count: 0, followups_count: 0 },
        mtd: {
          bookings: totalBookings,
          effort: totalEffort
        },
        target: uTarget || { booking_count_target: 0, walkin_target: 0 }
      };
    }).filter(u => u.target.booking_count_target > 0 || u.mtd.effort > 0); // Only show active sales users

    // Top Performers
    const topPerformers = [...userPerf].sort((a, b) => b.mtd.bookings - a.mtd.bookings).slice(0, 5);

    // Underperformers (Simple logic: < 50% of prorated booking target OR very low effort)
    const proratedTarget = (dayOfMonth / daysInMonth);
    const underPerformers = userPerf.filter(u => {
        const expectedBookings = u.target.booking_count_target * proratedTarget;
        return u.mtd.bookings < (expectedBookings * 0.5) && u.target.booking_count_target > 0;
    });

    // Project-wise Effort
    const projectEffort = projects.map(proj => {
      const projPerf = monthPerformance.filter(p => p.project_id === proj.id);
      return {
        name: proj.name,
        walkins: projPerf.reduce((sum, p) => sum + (p.walkins_count || 0), 0),
        meetings: projPerf.reduce((sum, p) => sum + (p.meetings_count || 0), 0),
      };
    }).filter(p => p.walkins > 0 || p.meetings > 0);

    return {
      mtdActual,
      todayActual,
      totalTargets,
      forecastBookings,
      performancePercent,
      userPerf,
      topPerformers,
      underPerformers,
      projectEffort,
      daysInMonth,
      dayOfMonth
    };
  }, [dailyPerformance, targets, users, projects, currentMonth, today]);

  const getUserName = (email) => users.find(u => u.email === email)?.full_name || email;
  const getInitials = (name) => name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '??';

  return (
    <div className="space-y-6">
      {/* TOP PANEL: Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* MTD Booking Target vs Achieved */}
        <Card className="bg-gradient-to-br from-indigo-50 to-white border-indigo-100">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-indigo-600 flex items-center gap-2">
              <Target className="w-4 h-4" />
              MTD Bookings
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold text-slate-900">{metrics.mtdActual.bookings}</span>
              <span className="text-sm text-slate-500">/ {metrics.totalTargets.bookings} Target</span>
            </div>
            <Progress value={metrics.performancePercent} className="h-2 mt-3 bg-indigo-100" indicatorClassName="bg-indigo-600" />
            <p className="text-xs text-indigo-600 mt-2 font-medium">{metrics.performancePercent}% Achieved</p>
          </CardContent>
        </Card>

        {/* Forecast */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 flex items-center gap-2">
              <TrendingUp className="w-4 h-4" />
              Month Forecast
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">{metrics.forecastBookings}</div>
            <p className="text-xs text-slate-500 mt-1">Projected Bookings</p>
            <div className="flex items-center gap-2 mt-3 text-xs">
              <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                 On Track: {metrics.forecastBookings >= metrics.totalTargets.bookings ? 'Yes' : 'No'}
              </Badge>
            </div>
          </CardContent>
        </Card>

        {/* Today's Activity - Composite */}
        <Card className="lg:col-span-2">
           <CardHeader className="pb-2">
             <CardTitle className="text-sm font-medium text-slate-500 flex items-center gap-2">
               <Calendar className="w-4 h-4" />
               Today's Activity
             </CardTitle>
           </CardHeader>
           <CardContent>
             <div className="grid grid-cols-3 gap-4">
               <div className="text-center p-2 bg-blue-50 rounded-lg">
                 <div className="flex items-center justify-center gap-1 text-blue-600 mb-1">
                   <Footprints className="w-4 h-4" />
                   <span className="text-xs font-medium">Walk-ins</span>
                 </div>
                 <span className="text-xl font-bold text-slate-900">{metrics.todayActual.walkins}</span>
               </div>
               <div className="text-center p-2 bg-purple-50 rounded-lg">
                 <div className="flex items-center justify-center gap-1 text-purple-600 mb-1">
                   <Users className="w-4 h-4" />
                   <span className="text-xs font-medium">Meetings</span>
                 </div>
                 <span className="text-xl font-bold text-slate-900">{metrics.todayActual.meetings}</span>
               </div>
               <div className="text-center p-2 bg-amber-50 rounded-lg">
                 <div className="flex items-center justify-center gap-1 text-amber-600 mb-1">
                   <Phone className="w-4 h-4" />
                   <span className="text-xs font-medium">Follow-ups</span>
                 </div>
                 <span className="text-xl font-bold text-slate-900">{metrics.todayActual.followups}</span>
               </div>
             </div>
           </CardContent>
        </Card>
      </div>

      {/* MAIN CONTENT TABS */}
      <Tabs defaultValue="daily" className="w-full">
        <TabsList className="w-full justify-start border-b rounded-none h-auto p-0 bg-transparent space-x-6">
          <TabsTrigger 
            value="daily" 
            className="data-[state=active]:border-b-2 data-[state=active]:border-indigo-600 data-[state=active]:shadow-none rounded-none px-2 py-3"
          >
            Daily Reports
          </TabsTrigger>
          <TabsTrigger 
            value="weekly" 
            className="data-[state=active]:border-b-2 data-[state=active]:border-indigo-600 data-[state=active]:shadow-none rounded-none px-2 py-3"
          >
            Weekly / Team
          </TabsTrigger>
          <TabsTrigger 
            value="monthly" 
            className="data-[state=active]:border-b-2 data-[state=active]:border-indigo-600 data-[state=active]:shadow-none rounded-none px-2 py-3"
          >
            Monthly Analysis
          </TabsTrigger>
        </TabsList>

        {/* DAILY TAB */}
        <TabsContent value="daily" className="space-y-6 mt-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Underperformer Alert */}
            <div className="lg:col-span-1">
               <Card className="border-red-100 h-full">
                 <CardHeader className="bg-red-50/50 pb-3 border-b border-red-50">
                   <CardTitle className="text-sm font-medium text-red-700 flex items-center gap-2">
                     <AlertTriangle className="w-4 h-4" />
                     Underperformer Alert (MTD)
                   </CardTitle>
                   <CardDescription className="text-xs">Team members significantly behind target</CardDescription>
                 </CardHeader>
                 <CardContent className="pt-4">
                    {metrics.underPerformers.length === 0 ? (
                       <div className="text-center py-6 text-emerald-600 text-sm flex flex-col items-center">
                          <CheckCircle2 className="w-8 h-8 mb-2 opacity-50" />
                          All team members performing well!
                       </div>
                    ) : (
                       <div className="space-y-3">
                          {metrics.underPerformers.map((u, i) => (
                             <div key={i} className="flex items-center justify-between p-2 rounded bg-white border border-slate-100 shadow-sm">
                                <div className="flex items-center gap-2">
                                   <Avatar className="w-8 h-8">
                                      <AvatarFallback className="text-xs bg-red-100 text-red-600">
                                         {getInitials(u.user.full_name)}
                                      </AvatarFallback>
                                   </Avatar>
                                   <div>
                                      <p className="text-sm font-medium text-slate-900">{u.user.full_name || u.user.email}</p>
                                      <p className="text-xs text-red-500">{u.mtd.bookings} / {u.target.booking_count_target} Bookings</p>
                                   </div>
                                </div>
                                <Badge variant="outline" className="text-xs bg-red-50 text-red-600 border-red-100">Behind</Badge>
                             </div>
                          ))}
                       </div>
                    )}
                 </CardContent>
               </Card>
            </div>

            {/* Today's Detailed Report */}
            <div className="lg:col-span-2">
              <Card className="h-full">
                <CardHeader>
                   <CardTitle className="text-base">Today's Performance Report</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="border rounded-lg overflow-hidden">
                     <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-slate-500 font-medium">
                           <tr>
                              <th className="px-4 py-3">Sales Executive</th>
                              <th className="px-4 py-3 text-center text-blue-600">Walk-ins</th>
                              <th className="px-4 py-3 text-center text-purple-600">Meetings</th>
                              <th className="px-4 py-3 text-center text-amber-600">Follow-ups</th>
                           </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                           {metrics.userPerf.map((u, i) => (
                              <tr key={i} className="hover:bg-slate-50">
                                 <td className="px-4 py-3 font-medium text-slate-900">{u.user.full_name || u.user.email}</td>
                                 <td className="px-4 py-3 text-center font-medium">{u.today.walkins_count || 0}</td>
                                 <td className="px-4 py-3 text-center font-medium">{u.today.meetings_count || 0}</td>
                                 <td className="px-4 py-3 text-center font-medium">{u.today.followups_count || 0}</td>
                              </tr>
                           ))}
                           {metrics.userPerf.length === 0 && (
                              <tr>
                                 <td colSpan={4} className="px-4 py-6 text-center text-slate-500">No data for today yet</td>
                              </tr>
                           )}
                        </tbody>
                     </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* WEEKLY TAB */}
        <TabsContent value="weekly" className="space-y-6 mt-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
             {/* Top 5 Salespeople */}
             <div className="lg:col-span-1">
                <Card className="h-full bg-gradient-to-b from-yellow-50/50 to-white border-yellow-100">
                   <CardHeader>
                      <CardTitle className="text-base flex items-center gap-2 text-yellow-700">
                         <Trophy className="w-4 h-4" />
                         Top 5 Performers (MTD)
                      </CardTitle>
                   </CardHeader>
                   <CardContent className="space-y-4">
                      {metrics.topPerformers.map((u, i) => (
                         <div key={i} className="flex items-center gap-3">
                            <div className="font-bold text-slate-300 text-lg w-4 text-center">#{i + 1}</div>
                            <Avatar className="w-9 h-9 border-2 border-white shadow-sm">
                               <AvatarFallback className="bg-indigo-100 text-indigo-700 text-xs">
                                  {getInitials(u.user.full_name)}
                               </AvatarFallback>
                            </Avatar>
                            <div className="flex-1">
                               <p className="text-sm font-medium text-slate-900 truncate">{u.user.full_name}</p>
                               <p className="text-xs text-slate-500">{u.mtd.bookings} Bookings</p>
                            </div>
                            <div className="text-right">
                               <Badge variant="secondary" className="bg-white shadow-sm text-indigo-600">
                                  {u.mtd.effort} Efforts
                               </Badge>
                            </div>
                         </div>
                      ))}
                   </CardContent>
                </Card>
             </div>

             {/* Project-wise Effort */}
             <div className="lg:col-span-2">
                <Card className="h-full">
                   <CardHeader>
                      <CardTitle className="text-base">Project-wise Effort (MTD)</CardTitle>
                   </CardHeader>
                   <CardContent>
                      <div className="h-[300px] w-full">
                         <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={metrics.projectEffort} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                               <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                               <XAxis dataKey="name" axisLine={false} tickLine={false} fontSize={12} />
                               <YAxis axisLine={false} tickLine={false} fontSize={12} />
                               <Tooltip 
                                  cursor={{ fill: '#f8fafc' }}
                                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                               />
                               <Legend />
                               <Bar dataKey="walkins" name="Walk-ins" fill="#3B82F6" radius={[4, 4, 0, 0]} barSize={30} />
                               <Bar dataKey="meetings" name="Meetings" fill="#8B5CF6" radius={[4, 4, 0, 0]} barSize={30} />
                            </BarChart>
                         </ResponsiveContainer>
                      </div>
                   </CardContent>
                </Card>
             </div>
          </div>
        </TabsContent>

        {/* MONTHLY TAB */}
        <TabsContent value="monthly" className="space-y-6 mt-6">
           <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Team Target vs Achieved */}
              <Card>
                 <CardHeader>
                    <CardTitle className="text-base">Booking Target vs Achieved</CardTitle>
                 </CardHeader>
                 <CardContent>
                    <div className="h-[300px] w-full flex items-center justify-center">
                       <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                             <Pie
                                data={[
                                   { name: 'Achieved', value: metrics.mtdActual.bookings },
                                   { name: 'Remaining', value: Math.max(0, metrics.totalTargets.bookings - metrics.mtdActual.bookings) }
                                ]}
                                cx="50%"
                                cy="50%"
                                innerRadius={80}
                                outerRadius={110}
                                fill="#8884d8"
                                paddingAngle={5}
                                dataKey="value"
                             >
                                <Cell key="achieved" fill="#10B981" />
                                <Cell key="remaining" fill="#F3F4F6" />
                             </Pie>
                             <Tooltip />
                             <Legend verticalAlign="bottom" height={36} />
                          </PieChart>
                       </ResponsiveContainer>
                    </div>
                    <div className="text-center -mt-6">
                       <p className="text-3xl font-bold text-slate-900">{metrics.performancePercent}%</p>
                       <p className="text-sm text-slate-500">of Monthly Target</p>
                    </div>
                 </CardContent>
              </Card>
              
              {/* Simple Incentive Projection / Forecast Table */}
              <Card>
                 <CardHeader>
                    <CardTitle className="text-base">Monthly Projections</CardTitle>
                 </CardHeader>
                 <CardContent>
                    <div className="space-y-6">
                       <div className="p-4 bg-slate-50 rounded-lg">
                          <h4 className="text-sm font-medium text-slate-500 mb-2">Booking Forecast</h4>
                          <div className="flex items-end gap-2">
                             <span className="text-3xl font-bold text-slate-900">{metrics.forecastBookings}</span>
                             <span className="text-sm text-slate-500 mb-1">units estimated</span>
                          </div>
                          <Progress value={Math.min((metrics.forecastBookings / metrics.totalTargets.bookings) * 100, 100)} className="h-2 mt-3" />
                       </div>

                       <div className="space-y-4">
                          <div className="flex items-center justify-between text-sm">
                             <span className="text-slate-600">Days Passed</span>
                             <span className="font-medium">{metrics.dayOfMonth} / {metrics.daysInMonth}</span>
                          </div>
                          <div className="flex items-center justify-between text-sm">
                             <span className="text-slate-600">Current Pace</span>
                             <span className="font-medium text-indigo-600">
                                {(metrics.mtdActual.bookings / (metrics.dayOfMonth || 1)).toFixed(1)} bookings/day
                             </span>
                          </div>
                          <div className="flex items-center justify-between text-sm">
                             <span className="text-slate-600">Required Pace</span>
                             <span className="font-medium text-amber-600">
                                {Math.max(0, (metrics.totalTargets.bookings - metrics.mtdActual.bookings) / (metrics.daysInMonth - metrics.dayOfMonth || 1)).toFixed(1)} bookings/day
                             </span>
                          </div>
                       </div>
                    </div>
                 </CardContent>
              </Card>
           </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}