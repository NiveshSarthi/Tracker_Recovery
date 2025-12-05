import React, { useMemo } from 'react';
import { format, startOfMonth, endOfMonth, isSameMonth, isToday, getDaysInMonth, differenceInDays, startOfWeek, endOfWeek, isWithinInterval, subDays } from 'date-fns';
import { 
  TrendingUp, 
  Users, 
  Calendar, 
  Target, 
  AlertTriangle,
  Footprints,
  Phone,
  Briefcase,
  Award,
  BarChart3
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

// --- Helper Functions ---

const calculateMTD = (performances) => {
  const now = new Date();
  const start = startOfMonth(now);
  const end = endOfMonth(now);
  
  return performances.filter(p => {
    const d = new Date(p.date);
    return d >= start && d <= end;
  }).reduce((acc, curr) => ({
    bookings: acc.bookings + (curr.bookings_count || 0),
    walkins: acc.walkins + (curr.walkins_count || 0),
    meetings: acc.meetings + (curr.meetings_count || 0),
    followups: acc.followups + (curr.followups_count || 0),
    revenue: acc.revenue + (curr.booking_value || 0), // Assuming booking_value exists or similar
  }), { bookings: 0, walkins: 0, meetings: 0, followups: 0, revenue: 0 });
};

const calculateToday = (performances) => {
  return performances.filter(p => isToday(new Date(p.date)))
    .reduce((acc, curr) => ({
      walkins: acc.walkins + (curr.walkins_count || 0),
      meetings: acc.meetings + (curr.meetings_count || 0),
      followups: acc.followups + (curr.followups_count || 0),
    }), { walkins: 0, meetings: 0, followups: 0 });
};

const getForecast = (achieved, daysPassed, totalDays) => {
  if (daysPassed === 0) return 0;
  return Math.round((achieved / daysPassed) * totalDays);
};

// --- Components ---

export function SalesTopPanel({ targets = [], performance = [], user, teamMembers = [] }) {
  const now = new Date();
  const daysInMonth = getDaysInMonth(now);
  const daysPassed = now.getDate();

  // My Stats
  const myPerformance = performance.filter(p => p.user_email === user.email);
  const myTargets = targets.find(t => t.user_email === user.email && isSameMonth(new Date(t.month), now)) || {};
  
  const mtd = calculateMTD(myPerformance);
  const today = calculateToday(myPerformance);
  
  const targetBookings = myTargets.booking_count_target || 1; // Avoid div by 0
  const achievedBookings = mtd.bookings;
  const performancePercent = Math.round((achievedBookings / targetBookings) * 100);
  const forecastBookings = getForecast(achievedBookings, daysPassed, daysInMonth);

  // Team Stats (Aggregate)
  const teamMTD = calculateMTD(performance); // Assuming performance passed is already filtered for team if needed, or we filter here
  const teamTargetBookings = targets.reduce((acc, t) => acc + (t.booking_count_target || 0), 0) || 1;
  const teamAchieved = teamMTD.bookings;
  const teamPercent = Math.round((teamAchieved / teamTargetBookings) * 100);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      {/* MTD Booking Target vs Achieved */}
      <Card className="bg-gradient-to-br from-indigo-50 to-white border-indigo-100">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-indigo-600 flex items-center gap-2">
            <Target className="w-4 h-4" /> MTD Bookings
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex justify-between items-end mb-2">
            <span className="text-2xl font-bold text-slate-900">{achievedBookings}</span>
            <span className="text-sm text-slate-500">Target: {targetBookings}</span>
          </div>
          <Progress value={performancePercent} className="h-2 bg-indigo-100" indicatorClassName="bg-indigo-600" />
          <p className="text-xs text-slate-500 mt-2">{performancePercent}% Achieved</p>
        </CardContent>
      </Card>

      {/* Forecast & Team */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-slate-500 flex items-center gap-2">
            <TrendingUp className="w-4 h-4" /> Forecast & Team
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-slate-600">My Forecast:</span>
            <span className="font-bold text-slate-900">{forecastBookings} Bookings</span>
          </div>
          <div className="space-y-1">
             <div className="flex justify-between text-sm">
               <span className="text-slate-600">Team Target:</span>
               <span className="font-bold text-slate-900">{teamPercent}%</span>
             </div>
             <Progress value={teamPercent} className="h-1.5" />
          </div>
        </CardContent>
      </Card>

      {/* Today's Efforts */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-slate-500 flex items-center gap-2">
            <Calendar className="w-4 h-4" /> Today's Efforts
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2 bg-blue-50 rounded-lg">
              <Footprints className="w-4 h-4 mx-auto text-blue-600 mb-1" />
              <span className="block text-lg font-bold text-slate-900">{today.walkins}</span>
              <span className="text-[10px] text-slate-500">Walk-ins</span>
            </div>
            <div className="p-2 bg-purple-50 rounded-lg">
              <Briefcase className="w-4 h-4 mx-auto text-purple-600 mb-1" />
              <span className="block text-lg font-bold text-slate-900">{today.meetings}</span>
              <span className="text-[10px] text-slate-500">Meetings</span>
            </div>
            <div className="p-2 bg-amber-50 rounded-lg">
              <Phone className="w-4 h-4 mx-auto text-amber-600 mb-1" />
              <span className="block text-lg font-bold text-slate-900">{today.followups}</span>
              <span className="text-[10px] text-slate-500">Calls</span>
            </div>
          </div>
        </CardContent>
      </Card>

       {/* MTD Performance Summary */}
       <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-slate-500 flex items-center gap-2">
            <BarChart3 className="w-4 h-4" /> MTD Performance
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
           <div className="flex justify-between items-center text-sm">
              <span className="text-slate-600">Walk-ins</span>
              <Badge variant="secondary">{mtd.walkins}</Badge>
           </div>
           <div className="flex justify-between items-center text-sm">
              <span className="text-slate-600">Meetings</span>
              <Badge variant="secondary">{mtd.meetings}</Badge>
           </div>
           <div className="flex justify-between items-center text-sm">
              <span className="text-slate-600">Total Calls</span>
              <Badge variant="secondary">{mtd.followups}</Badge>
           </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function SalesDailyReports({ performance = [], targets = [], teamMembers = [] }) {
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const todaysPerformance = performance.filter(p => p.date === todayStr);
  
  // Identify underperformers (e.g., 0 walkins or 0 calls today)
  const underperformers = teamMembers.filter(member => {
    const perf = todaysPerformance.find(p => p.user_email === member.email);
    return !perf || (perf.walkins_count === 0 && perf.meetings_count === 0 && perf.followups_count < 5);
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daily Effort Report</CardTitle>
          <CardDescription>Today's team activity breakdown</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead className="text-center">Walk-ins</TableHead>
                <TableHead className="text-center">Meetings</TableHead>
                <TableHead className="text-center">Follow-ups</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {teamMembers.slice(0, 5).map(member => {
                const perf = todaysPerformance.find(p => p.user_email === member.email) || {};
                return (
                  <TableRow key={member.id}>
                    <TableCell className="font-medium">{member.full_name || member.email}</TableCell>
                    <TableCell className="text-center">{perf.walkins_count || 0}</TableCell>
                    <TableCell className="text-center">{perf.meetings_count || 0}</TableCell>
                    <TableCell className="text-center">{perf.followups_count || 0}</TableCell>
                  </TableRow>
                );
              })}
              {teamMembers.length === 0 && <TableRow><TableCell colSpan={4} className="text-center text-slate-500">No team members found</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="border-red-100 bg-red-50/50">
        <CardHeader>
          <CardTitle className="text-base text-red-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Underperformer Alert
          </CardTitle>
          <CardDescription>Team members with low activity today</CardDescription>
        </CardHeader>
        <CardContent>
           {underperformers.length > 0 ? (
             <ul className="space-y-2">
               {underperformers.map(u => (
                 <li key={u.id} className="flex justify-between items-center bg-white p-2 rounded border border-red-100">
                   <span className="text-sm font-medium text-slate-700">{u.full_name || u.email}</span>
                   <Badge variant="outline" className="text-red-600 border-red-200 bg-red-50">Low Activity</Badge>
                 </li>
               ))}
             </ul>
           ) : (
             <p className="text-sm text-emerald-600 font-medium flex items-center gap-2">
               <Award className="w-4 h-4" /> Everyone is performing well today!
             </p>
           )}
        </CardContent>
      </Card>
    </div>
  );
}

export function SalesWeeklyReports({ performance = [], teamMembers = [] }) {
  const now = new Date();
  const start = startOfWeek(now);
  const end = endOfWeek(now);
  
  const weeklyPerf = performance.filter(p => {
    const d = new Date(p.date);
    return isWithinInterval(d, { start, end });
  });

  // Top 5 Salespeople
  const leaderboard = teamMembers.map(member => {
    const userPerf = weeklyPerf.filter(p => p.user_email === member.email);
    const totalBookings = userPerf.reduce((acc, curr) => acc + (curr.bookings_count || 0), 0);
    const totalEffort = userPerf.reduce((acc, curr) => acc + (curr.walkins_count || 0) + (curr.meetings_count || 0), 0);
    return { ...member, totalBookings, totalEffort };
  })
  .sort((a, b) => b.totalBookings - a.totalBookings || b.totalEffort - a.totalEffort)
  .slice(0, 5);

  return (
    <Card className="mb-8">
      <CardHeader>
        <CardTitle className="text-base">Weekly Performance & Leaderboard</CardTitle>
        <CardDescription>Top performers for this week</CardDescription>
      </CardHeader>
      <CardContent>
         <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rank</TableHead>
                <TableHead>Salesperson</TableHead>
                <TableHead className="text-center">Bookings</TableHead>
                <TableHead className="text-center">Total Effort (Walkins + Meetings)</TableHead>
                <TableHead className="text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {leaderboard.map((user, index) => (
                <TableRow key={user.id}>
                   <TableCell className="font-bold text-slate-500">#{index + 1}</TableCell>
                   <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                         <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center text-[10px] text-indigo-600">
                           {user.full_name?.[0]}
                         </div>
                         {user.full_name || user.email}
                      </div>
                   </TableCell>
                   <TableCell className="text-center font-bold text-emerald-600">{user.totalBookings}</TableCell>
                   <TableCell className="text-center">{user.totalEffort}</TableCell>
                   <TableCell className="text-right">
                      {index === 0 && <Badge className="bg-amber-400 text-amber-900 hover:bg-amber-500">Top Performer</Badge>}
                   </TableCell>
                </TableRow>
              ))}
            </TableBody>
         </Table>
      </CardContent>
    </Card>
  );
}

export function SalesMonthlyReports({ targets = [], performance = [] }) {
  // This can be expanded with charts in the future
  // Currently just a placeholder for the structure requested
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Booking Forecast</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-slate-900">Coming Soon</div>
          <p className="text-xs text-slate-500">AI-based booking projection</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Incentive Projection</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-emerald-600">Coming Soon</div>
          <p className="text-xs text-slate-500">Estimated earnings based on targets</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Target vs Achieved</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-blue-600">Coming Soon</div>
          <p className="text-xs text-slate-500">Comprehensive monthly report</p>
        </CardContent>
      </Card>
    </div>
  );
}