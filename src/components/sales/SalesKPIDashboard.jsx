import React from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Users, Footprints, CheckCircle2, AlertTriangle, Trophy, TrendingUp } from 'lucide-react';
import { format, subDays, isSameDay, parseISO } from 'date-fns';

export default function SalesKPIDashboard({ currentUser, users, departments }) {
  // Find All Sales Departments (handle case variations and multiple departments)
  const salesDepts = departments.filter(d => d.name?.toLowerCase().includes('sales'));
  const salesDeptIds = salesDepts.map(d => d.id);
  
  // Fetch invitations to include manually added members who haven't registered yet
  const { data: invitations = [] } = useQuery({
    queryKey: ['user-invitations-sales'],
    queryFn: () => base44.entities.UserInvitation.filter({ status: 'accepted' }, '-created_date', 500),
  });
  
  // Filter Sales Users from User entity
  const salesUsersFromEntity = users.filter(u => u.department_id && salesDeptIds.includes(u.department_id));
  
  // Filter Sales Users from Invitations (that are not already in users list)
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
  
  // Combine both sources
  const salesUsers = [...salesUsersFromEntity, ...salesUsersFromInvitations];
  
  const { data: activities = [] } = useQuery({
    queryKey: ['sales-activities'],
    queryFn: () => base44.entities.SalesActivity.filter({}, '-date', 1000),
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

  if (salesDepts.length === 0) return null;

  // KPI Calculations using configurable settings
  const today = new Date();
  const periodStart = subDays(today, settings.tracking_period_days);
  const periodActivities = activities.filter(a => new Date(a.date) >= periodStart);

  const userStats = salesUsers.map(user => {
    // Case-insensitive email matching
    const userActivities = periodActivities.filter(a => 
      a.user_email?.toLowerCase() === user.email?.toLowerCase()
    );
    const walkIns = userActivities.filter(a => a.type === 'walk_in');
    // Closures logic: Status is 'closed_won' and updated/closed in period
    const closures = activities.filter(a => {
      // Case-insensitive email matching
      if (a.user_email?.toLowerCase() !== user.email?.toLowerCase()) return false;
      
      const closureDate = a.closure_date ? new Date(a.closure_date) : new Date(a.date);
      return a.status === 'closed_won' && closureDate >= periodStart;
    });
    
    // Check daily walk-in requirement
    let daysWithWalkIn = 0;
    for (let i = 0; i < settings.tracking_period_days; i++) {
      const day = subDays(today, i);
      const dayWalkIns = walkIns.filter(w => isSameDay(parseISO(w.date), day));
      if (dayWalkIns.length >= settings.min_walkins_per_day) {
        daysWithWalkIn++;
      }
    }

    const walkInKPI = daysWithWalkIn / settings.tracking_period_days; // Percentage of days met
    const closureKPI = closures.length >= settings.min_closures_per_period;
    
    // Calculate Percentages
    const walkInPercentage = Math.round(walkInKPI * 100);
    const closurePercentage = Math.min(100, Math.round((closures.length / settings.min_closures_per_period) * 100));

    return {
      user,
      walkInsCount: walkIns.length,
      closuresCount: closures.length,
      daysWithWalkIn,
      walkInKPI, // 0 to 1
      walkInPercentage,
      closureKPI,
      closurePercentage,
      totalValue: closures.reduce((acc, c) => acc + (c.deal_value || 0), 0)
    };
  });

  // Department Stats
  const totalWalkIns = userStats.reduce((acc, s) => acc + s.walkInsCount, 0);
  const totalClosures = userStats.reduce((acc, s) => acc + s.closuresCount, 0);
  const totalValue = userStats.reduce((acc, s) => acc + s.totalValue, 0);
  const walkInCompliance = Math.round((userStats.filter(s => s.walkInKPI === 1).length / (salesUsers.length || 1)) * 100);
  const closureCompliance = Math.round((userStats.filter(s => s.closureKPI).length / (salesUsers.length || 1)) * 100);
  const trackingPeriod = settings.tracking_period_days;

  const getInitials = (name) => name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '??';

  return (
    <div className="space-y-6">
      {/* Department Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 bg-blue-100 text-blue-600 rounded-xl">
              <Footprints className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">{trackingPeriod}-Day Walk-Ins</p>
              <h3 className="text-2xl font-bold text-slate-900">{totalWalkIns}</h3>
              <p className="text-xs text-slate-500">{walkInCompliance}% Team Compliance</p>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 bg-emerald-100 text-emerald-600 rounded-xl">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">{trackingPeriod}-Day Closures</p>
              <h3 className="text-2xl font-bold text-slate-900">{totalClosures}</h3>
              <p className="text-xs text-slate-500">{closureCompliance}% Team Compliance</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 bg-amber-100 text-amber-600 rounded-xl">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">Deal Value</p>
              <h3 className="text-2xl font-bold text-slate-900">${totalValue.toLocaleString()}</h3>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 bg-purple-100 text-purple-600 rounded-xl">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">Sales Team</p>
              <h3 className="text-2xl font-bold text-slate-900">{salesUsers.length}</h3>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Individual Performance */}
      <Card>
        <CardHeader>
          <CardTitle>Sales Team Performance (Last {trackingPeriod} Days)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <div className="grid grid-cols-12 gap-4 p-4 bg-slate-50 border-b text-sm font-medium text-slate-500">
              <div className="col-span-4">Member</div>
              <div className="col-span-2 text-center">Walk-Ins (Daily KPI)</div>
              <div className="col-span-2 text-center">Closures (Weekly KPI)</div>
              <div className="col-span-2 text-right">Total Value</div>
              <div className="col-span-2 text-center">Status</div>
            </div>
            <ScrollArea className="h-[400px]">
              {userStats.map((stat) => (
                <div key={stat.user.id} className="grid grid-cols-12 gap-4 p-4 border-b last:border-0 items-center hover:bg-slate-50">
                  <div className="col-span-4 flex items-center gap-3">
                    <Avatar className="w-8 h-8">
                      <AvatarFallback>{getInitials(stat.user.full_name)}</AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="font-medium text-sm text-slate-900">{stat.user.full_name}</p>
                      <p className="text-xs text-slate-500">{stat.user.email}</p>
                    </div>
                  </div>
                  
                  <div className="col-span-2 text-center">
                      <div className="flex flex-col items-center">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{stat.daysWithWalkIn}/{trackingPeriod}</span>
                          <Badge variant={stat.walkInPercentage >= 100 ? "default" : "secondary"} className="text-[10px] h-5">
                            {stat.walkInPercentage}%
                          </Badge>
                        </div>
                        {stat.walkInKPI < 1 && (
                          <span className="text-xs text-red-500 flex items-center mt-1">
                            <AlertTriangle className="w-3 h-3 mr-1" /> Missed Days
                          </span>
                        )}
                      </div>
                    </div>
                  
                  <div className="col-span-2 text-center">
                    <div className="flex flex-col items-center">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{stat.closuresCount}</span>
                        <Badge variant={stat.closurePercentage >= 100 ? "default" : "secondary"} className="text-[10px] h-5">
                          {stat.closurePercentage}%
                        </Badge>
                      </div>
                      {!stat.closureKPI && (
                        <span className="text-xs text-red-500 mt-1">Below Target</span>
                      )}
                    </div>
                  </div>
                  
                  <div className="col-span-2 text-right font-medium text-slate-600">
                    ${stat.totalValue.toLocaleString()}
                  </div>
                  
                  <div className="col-span-2 flex justify-center">
                    {stat.walkInKPI === 1 && stat.closureKPI ? (
                      <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-200">On Track</Badge>
                    ) : (
                      <Badge className="bg-red-100 text-red-700 hover:bg-red-200">Needs Attention</Badge>
                    )}
                  </div>
                </div>
              ))}
              {userStats.length === 0 && (
                <div className="p-8 text-center text-slate-500">
                  No sales team members found. Ensure users are assigned to the "Sales" department.
                </div>
              )}
            </ScrollArea>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}