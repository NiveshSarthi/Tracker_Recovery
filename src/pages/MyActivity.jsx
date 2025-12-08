import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { format, startOfToday, startOfWeek, startOfMonth, parseISO, subDays, isSameDay } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Activity,
  TrendingUp,
  Clock,
  AlertCircle,
  Calendar,
  Building,
  Filter,
  Eye,
  Phone,
  Mail,
  Target,
  Award,
  Footprints
} from 'lucide-react';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';

const statusConfig = {
  new: { label: 'New', color: 'bg-blue-100 text-blue-700' },
  contacted: { label: 'Contacted', color: 'bg-purple-100 text-purple-700' },
  follow_up: { label: 'Follow-Up', color: 'bg-amber-100 text-amber-700' },
  meeting_done: { label: 'Meeting Done', color: 'bg-indigo-100 text-indigo-700' },
  proposal: { label: 'Proposal', color: 'bg-cyan-100 text-cyan-700' },
  negotiation: { label: 'Negotiation', color: 'bg-orange-100 text-orange-700' },
  closed_won: { label: 'Closed Won', color: 'bg-emerald-100 text-emerald-700' },
  closed_lost: { label: 'Closed Lost', color: 'bg-red-100 text-red-700' }
};

export default function MyActivity() {
  const [user, setUser] = useState(null);
  const [dateFilter, setDateFilter] = useState('today');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [builderFilter, setBuilderFilter] = useState('all');
  const [leadStatusFilter, setLeadStatusFilter] = useState('all');
  const [activityTypeFilter, setActivityTypeFilter] = useState('all');

  React.useEffect(() => {
    const fetchUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
      } catch (e) {}
    };
    fetchUser();
  }, []);

  const { data: myActivities = [] } = useQuery({
    queryKey: ['my-sales-activities', user?.email],
    queryFn: () => base44.entities.SalesActivity.filter({ user_email: user?.email }, '-date', 500),
    enabled: !!user?.email,
  });

  const { data: myLeads = [] } = useQuery({
    queryKey: ['my-assigned-leads', user?.email],
    queryFn: () => base44.entities.Lead.filter({ assigned_to: user?.email }, '-created_date', 500),
    enabled: !!user?.email,
  });

  const { data: builders = [] } = useQuery({
    queryKey: ['builders'],
    queryFn: () => base44.entities.Builder.filter({ is_active: true }, 'builder_name'),
  });

  const { data: allUsers = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.entities.User.list('-created_date', 2000),
  });

  const { data: kpiSettings = [] } = useQuery({
    queryKey: ['kpi-settings'],
    queryFn: () => base44.entities.SalesKPISettings.list('-created_date', 1),
  });

  const settings = kpiSettings[0] || {
    tracking_period_days: 7,
    min_walkins_per_day: 1,
    min_closures_per_period: 1
  };

  const getDateRange = () => {
    const now = new Date();
    switch (dateFilter) {
      case 'today':
        return { start: startOfToday(), end: now };
      case 'week':
        return { start: startOfWeek(now, { weekStartsOn: 1 }), end: now };
      case 'month':
        return { start: startOfMonth(now), end: now };
      case 'custom':
        return {
          start: customStartDate ? parseISO(customStartDate) : new Date(0),
          end: customEndDate ? parseISO(customEndDate) : now
        };
      default:
        return { start: new Date(0), end: now };
    }
  };

  const filteredActivities = useMemo(() => {
    const { start, end } = getDateRange();
    return myActivities.filter(activity => {
      const activityDate = parseISO(activity.date);
      const dateMatch = activityDate >= start && activityDate <= end;
      const builderMatch = builderFilter === 'all' || activity.builder_email === builderFilter;
      const statusMatch = leadStatusFilter === 'all' || activity.status === leadStatusFilter;
      const typeMatch = activityTypeFilter === 'all' || activity.type === activityTypeFilter;
      return dateMatch && builderMatch && statusMatch && typeMatch;
    });
  }, [myActivities, dateFilter, customStartDate, customEndDate, builderFilter, leadStatusFilter, activityTypeFilter]);

  const filteredLeads = useMemo(() => {
    return myLeads.filter(lead => {
      const statusMatch = leadStatusFilter === 'all' || lead.status === leadStatusFilter;
      return statusMatch;
    });
  }, [myLeads, leadStatusFilter]);

  const stats = useMemo(() => {
    const today = new Date();
    const periodStart = subDays(today, settings.tracking_period_days);
    const todayActivities = myActivities.filter(a => {
      const activityDate = parseISO(a.date);
      return activityDate >= startOfToday();
    });
    
    const periodActivities = myActivities.filter(a => new Date(a.date) >= periodStart);
    const walkIns = periodActivities.filter(a => a.type === 'walk_in');
    const closures = myActivities.filter(a => {
      const closureDate = a.closure_date ? new Date(a.closure_date) : new Date(a.date);
      return a.status === 'closed_won' && closureDate >= periodStart;
    });

    let daysWithWalkIn = 0;
    for (let i = 0; i < settings.tracking_period_days; i++) {
      const day = subDays(today, i);
      if (walkIns.some(w => isSameDay(parseISO(w.date), day))) {
        daysWithWalkIn++;
      }
    }

    const todayWalkIns = walkIns.filter(w => isSameDay(parseISO(w.date), today)).length;
    const walkInKPIMet = daysWithWalkIn === settings.tracking_period_days;
    const closureKPIMet = closures.length >= settings.min_closures_per_period;
    const walkInPercentage = Math.round((daysWithWalkIn / settings.tracking_period_days) * 100);
    const closurePercentage = Math.min(100, Math.round((closures.length / settings.min_closures_per_period) * 100));

    return {
      totalActivities: filteredActivities.length,
      todayActivities: todayActivities.length,
      todayWalkIns,
      daysWithWalkIn,
      closures: closures.length,
      walkInKPIMet,
      closureKPIMet,
      walkInPercentage,
      closurePercentage,
      pendingApprovals: myActivities.filter(a => 
        a.approval_status === 'pending_builder' || 
        a.approval_status === 'pending' ||
        a.approval_status === 'changes_requested' ||
        a.approval_status === 'builder_rejected'
      ).length,
      leadsFollowUp: myLeads.filter(l => 
        l.follow_up_date && 
        parseISO(l.follow_up_date) <= new Date()
      ).length,
      totalLeads: filteredLeads.length
    };
  }, [myActivities, myLeads, filteredActivities, filteredLeads, settings]);

  const getBuilderName = (email) => {
    const builder = builders.find(b => b.email === email);
    return builder?.builder_name || email;
  };

  const getUserName = (email) => allUsers.find(u => u.email === email)?.full_name || email;

  if (!user) return null;

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Sales Activity</h1>
          <p className="text-slate-500 mt-1">View your activities, leads, and approvals</p>
        </div>
        <Link to={createPageUrl('LogSalesActivity')}>
          <Button className="bg-indigo-600 hover:bg-indigo-700">
            <Activity className="w-4 h-4 mr-2" />
            Log Activity
          </Button>
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="border-l-4 border-l-blue-500 bg-gradient-to-br from-blue-50 via-white to-blue-50/30 hover:shadow-lg transition-all">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl shadow-lg">
                <Footprints className="w-7 h-7 text-white" />
              </div>
              <Badge className={`${stats.todayWalkIns >= settings.min_walkins_per_day ? 'bg-emerald-500' : 'bg-amber-500'} text-white`}>
                {stats.todayWalkIns >= settings.min_walkins_per_day ? '✓ On Track' : 'Attention'}
              </Badge>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-600 uppercase tracking-wide">Today's Walk-Ins</p>
              <h3 className="text-4xl font-bold text-blue-600 mt-2">{stats.todayWalkIns}</h3>
              <div className="flex items-center gap-2 mt-3">
                <Target className="w-4 h-4 text-slate-400" />
                <p className="text-sm text-slate-500">
                  Target: <span className="font-semibold">{settings.min_walkins_per_day}</span> per day
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-indigo-500 bg-gradient-to-br from-indigo-50 via-white to-indigo-50/30 hover:shadow-lg transition-all">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-gradient-to-br from-indigo-500 to-indigo-600 rounded-xl shadow-lg">
                <Calendar className="w-7 h-7 text-white" />
              </div>
              <Badge className={`${stats.walkInKPIMet ? 'bg-emerald-500' : 'bg-red-500'} text-white`}>
                {stats.walkInPercentage}%
              </Badge>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-600 uppercase tracking-wide">{settings.tracking_period_days}-Day Walk-Ins</p>
              <div className="flex items-baseline gap-3 mt-2">
                <h3 className="text-4xl font-bold text-indigo-600">{stats.daysWithWalkIn}</h3>
                <span className="text-2xl text-slate-400 font-light">/ {settings.tracking_period_days}</span>
              </div>
              <div className="mt-3">
                <div className="w-full bg-slate-200 rounded-full h-2.5">
                  <div 
                    className={`h-2.5 rounded-full transition-all ${stats.walkInKPIMet ? 'bg-emerald-500' : 'bg-red-500'}`}
                    style={{ width: `${stats.walkInPercentage}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  {stats.walkInKPIMet ? (
                    <span className="text-emerald-600 font-semibold flex items-center gap-1">
                      <Award className="w-3 h-3" /> KPI Met!
                    </span>
                  ) : (
                    <span className="text-red-500 font-semibold">{settings.tracking_period_days - stats.daysWithWalkIn} days missed</span>
                  )}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-emerald-500 bg-gradient-to-br from-emerald-50 via-white to-emerald-50/30 hover:shadow-lg transition-all">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-xl shadow-lg">
                <TrendingUp className="w-7 h-7 text-white" />
              </div>
              <Badge className={`${stats.closureKPIMet ? 'bg-emerald-500' : 'bg-red-500'} text-white`}>
                {stats.closurePercentage}%
              </Badge>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-600 uppercase tracking-wide">{settings.tracking_period_days}-Day Closures</p>
              <h3 className="text-4xl font-bold text-emerald-600 mt-2">{stats.closures}</h3>
              <div className="mt-3">
                <div className="w-full bg-slate-200 rounded-full h-2.5">
                  <div 
                    className={`h-2.5 rounded-full transition-all ${stats.closureKPIMet ? 'bg-emerald-500' : 'bg-red-500'}`}
                    style={{ width: `${stats.closurePercentage}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  Target: <span className="font-semibold">{settings.min_closures_per_period}</span> per {settings.tracking_period_days} days
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* KPI Status Banner */}
      <Card className={`relative overflow-hidden ${stats.walkInKPIMet && stats.closureKPIMet ? 'border-2 border-emerald-400 bg-gradient-to-r from-emerald-50 via-green-50 to-emerald-50' : 'border-2 border-amber-400 bg-gradient-to-r from-amber-50 via-yellow-50 to-amber-50'}`}>
        {stats.walkInKPIMet && stats.closureKPIMet && (
          <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-200/20 rounded-full -mr-16 -mt-16" />
        )}
        <CardContent className="p-5 relative z-10">
          <div className="flex items-center gap-4">
            <div className={`p-3 rounded-full ${stats.walkInKPIMet && stats.closureKPIMet ? 'bg-emerald-500' : 'bg-amber-500'} shadow-lg`}>
              {stats.walkInKPIMet && stats.closureKPIMet ? (
                <Award className="w-6 h-6 text-white" />
              ) : (
                <AlertCircle className="w-6 h-6 text-white" />
              )}
            </div>
            <div className="flex-1">
              {stats.walkInKPIMet && stats.closureKPIMet ? (
                <>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-emerald-800 text-lg">🎉 Excellent Work!</h3>
                    <Badge className="bg-emerald-600 text-white">All KPIs Met</Badge>
                  </div>
                  <p className="text-emerald-700 mt-1">You're on track! All KPIs met for the current period. Keep up the great work!</p>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-amber-800 text-lg">Attention Needed</h3>
                    <Badge className="bg-amber-600 text-white">Action Required</Badge>
                  </div>
                  <p className="text-amber-700 mt-1">
                    {!stats.walkInKPIMet && ` Missing walk-ins on ${settings.tracking_period_days - stats.daysWithWalkIn} day(s).`}
                    {!stats.closureKPIMet && ` Need ${settings.min_closures_per_period - stats.closures} more closure(s).`}
                  </p>
                </>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 flex items-center gap-2">
              <Activity className="w-4 h-4" />
              Total Activities
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{stats.totalActivities}</p>
            <p className="text-xs text-slate-500 mt-1">In selected period</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Pending Approvals
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-amber-600">{stats.pendingApprovals}</p>
            <p className="text-xs text-slate-500 mt-1">Awaiting review</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              Follow-up Due
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-red-600">{stats.leadsFollowUp}</p>
            <p className="text-xs text-slate-500 mt-1">Leads requiring action</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 flex items-center gap-2">
              <Phone className="w-4 h-4" />
              Assigned Leads
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-emerald-600">{stats.totalLeads}</p>
            <p className="text-xs text-slate-500 mt-1">Active leads</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Filter className="w-4 h-4" />
            Filters
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-700">Date Range</label>
              <Select value={dateFilter} onValueChange={setDateFilter}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="week">This Week</SelectItem>
                  <SelectItem value="month">This Month</SelectItem>
                  <SelectItem value="custom">Custom Range</SelectItem>
                  <SelectItem value="all">All Time</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {dateFilter === 'custom' && (
              <>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-slate-700">Start Date</label>
                  <Input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-slate-700">End Date</label>
                  <Input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-700">Builder</label>
              <Select value={builderFilter} onValueChange={setBuilderFilter}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Builders</SelectItem>
                  {builders.map(b => (
                    <SelectItem key={b.id} value={b.email}>{b.builder_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-700">Lead Status</label>
              <Select value={leadStatusFilter} onValueChange={setLeadStatusFilter}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  {Object.entries(statusConfig).map(([key, val]) => (
                    <SelectItem key={key} value={key}>{val.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-700">Activity Type</label>
              <Select value={activityTypeFilter} onValueChange={setActivityTypeFilter}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="walk_in">Walk-Ins</SelectItem>
                  <SelectItem value="closure">Closures</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Activities Table */}
      <Card>
        <CardHeader>
          <CardTitle>My Sales Activities ({filteredActivities.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[600px]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Builder</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Approval Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredActivities.length > 0 ? (
                filteredActivities.map(activity => (
                  <TableRow key={activity.id}>
                    <TableCell>{format(parseISO(activity.date), 'MMM d, yyyy')}</TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {activity.type === 'walk_in' ? 'Walk-In' : 'Closure'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium">{activity.customer_name}</span>
                        {activity.customer_phone && (
                          <span className="text-xs text-slate-500">{activity.customer_phone}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {activity.builder_email ? (
                        <div className="flex items-center gap-2">
                          <Building className="w-3 h-3 text-slate-400" />
                          <span className="text-sm">{getBuilderName(activity.builder_email)}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge className={statusConfig[activity.status]?.color}>
                        {statusConfig[activity.status]?.label}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          activity.approval_status === 'approved' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' :
                          activity.approval_status === 'pending_builder' ? 'bg-orange-50 text-orange-600 border-orange-200' :
                          activity.approval_status === 'builder_rejected' ? 'bg-red-50 text-red-600 border-red-200' :
                          activity.approval_status === 'changes_requested' ? 'bg-red-50 text-red-600 border-red-200' :
                          'bg-amber-50 text-amber-600 border-amber-200'
                        }
                      >
                        {activity.approval_status === 'pending_builder' && 'Builder Review'}
                        {activity.approval_status === 'builder_rejected' && 'Builder Rejected'}
                        {activity.approval_status === 'pending' && 'Pending Review'}
                        {activity.approval_status === 'approved' && 'Approved'}
                        {activity.approval_status === 'changes_requested' && 'Changes Requested'}
                        {activity.approval_status === 'pending_assignment' && 'Pending Assignment'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-slate-500">
                    No activities found for the selected filters
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}
    </div>
  );
}