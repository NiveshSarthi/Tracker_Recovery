import React from 'react';
import { 
  LineChart, 
  Line, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { format, parseISO, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay } from 'date-fns';

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d'];

export default function SalesAnalyticsCharts({ dailyData, projects, selectedMonth }) {
  // 1. Prepare Daily Trend Data
  const monthStart = startOfMonth(new Date(selectedMonth));
  const monthEnd = endOfMonth(new Date(selectedMonth));
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

  const trendData = daysInMonth.map(day => {
    const dayStr = format(day, 'yyyy-MM-dd');
    const dayLogs = dailyData.filter(d => d.date === dayStr);
    
    return {
      date: format(day, 'MMM d'),
      walkins: dayLogs.reduce((sum, l) => sum + (l.walkins_count || 0), 0),
      meetings: dayLogs.reduce((sum, l) => sum + (l.meetings_count || 0), 0),
      bookings: dayLogs.reduce((sum, l) => sum + (l.bookings_count || 0), 0),
    };
  });

  // 2. Prepare Project Performance Data
  // Aggregate data by project_id
  const projectStats = {};
  dailyData.forEach(log => {
    const pid = log.project_id || 'general'; // Handle null/general
    if (!projectStats[pid]) {
      projectStats[pid] = { name: projects.find(p => p.id === pid)?.name || 'General', walkins: 0, bookings: 0, value: 0 };
    }
    projectStats[pid].walkins += (log.walkins_count || 0);
    projectStats[pid].bookings += (log.bookings_count || 0);
    projectStats[pid].value += (log.booking_value || 0);
  });

  const projectData = Object.values(projectStats).sort((a, b) => b.value - a.value);

  // 3. Sales Funnel Data (Aggregated totals)
  const totalWalkins = dailyData.reduce((sum, l) => sum + (l.walkins_count || 0), 0);
  const totalMeetings = dailyData.reduce((sum, l) => sum + (l.meetings_count || 0), 0);
  const totalSiteVisits = dailyData.reduce((sum, l) => sum + (l.site_visits_count || 0), 0);
  const totalBookings = dailyData.reduce((sum, l) => sum + (l.bookings_count || 0), 0);

  const funnelData = [
    { name: 'Walk-ins', value: totalWalkins, fill: '#3b82f6' },
    { name: 'Meetings', value: totalMeetings, fill: '#8b5cf6' },
    { name: 'Site Visits', value: totalSiteVisits, fill: '#f59e0b' },
    { name: 'Bookings', value: totalBookings, fill: '#10b981' },
  ];

  return (
    <div className="space-y-6">
      {/* Row 1: Trends & Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Daily Effort Trends</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorWalkins" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorMeetings" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis fontSize={12} tickLine={false} axisLine={false} />
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    itemStyle={{ fontSize: '12px' }}
                  />
                  <Legend />
                  <Area type="monotone" dataKey="walkins" name="Walk-ins" stroke="#3b82f6" fillOpacity={1} fill="url(#colorWalkins)" />
                  <Area type="monotone" dataKey="meetings" name="Meetings" stroke="#8b5cf6" fillOpacity={1} fill="url(#colorMeetings)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Conversion Funnel</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart layout="vertical" data={funnelData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <XAxis type="number" hide />
                  <YAxis dataKey="name" type="category" width={80} fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip 
                     cursor={{fill: 'transparent'}}
                     contentStyle={{ backgroundColor: '#fff', borderRadius: '8px' }}
                  />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={32}>
                    {funnelData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Project Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Walk-ins by Project</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={projectData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={5}
                    dataKey="walkins"
                  >
                    {projectData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Booking Value by Project</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
               {projectData.some(p => p.value > 0) ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={projectData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" fontSize={12} tickLine={false} axisLine={false} />
                      <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `$${value/1000}k`} />
                      <Tooltip formatter={(value) => `$${value.toLocaleString()}`} />
                      <Bar dataKey="value" name="Booking Value" fill="#10b981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
               ) : (
                  <div className="h-full flex items-center justify-center text-slate-400">
                    No booking value data yet
                  </div>
               )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}