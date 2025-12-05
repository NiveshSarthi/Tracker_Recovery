import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { 
  Target, 
  Calendar, 
  Users, 
  TrendingUp, 
  Footprints, 
  Briefcase, 
  Phone 
} from 'lucide-react';

export default function SalesSummaryCards({ 
  mtdBookings,
  teamBookingTarget,
  mtdPerformancePct,
  forecastBookings,
  todayWalkIns,
  todayMeetings,
  todayFollowups
}) {
  
  const MetricCard = ({ label, value, subValue, icon: Icon, colorClass, bgClass }) => (
    <Card className={`border-l-4 ${colorClass.replace('text-', 'border-')} shadow-sm`}>
      <CardContent className="p-4">
        <div className="flex justify-between items-start">
          <div>
            <p className="text-sm font-medium text-slate-500">{label}</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-1">{value}</h3>
            {subValue && <p className="text-xs text-slate-400 mt-1">{subValue}</p>}
          </div>
          <div className={`p-2 rounded-lg ${bgClass} ${colorClass}`}>
            <Icon className="w-5 h-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* 1. MTD Booking Target vs Achieved */}
      <MetricCard 
        label="MTD Booking Target"
        value={`${mtdBookings} / ${teamBookingTarget}`}
        subValue={`${mtdPerformancePct}% Achieved`}
        icon={Target}
        colorClass="text-indigo-600"
        bgClass="bg-indigo-50"
      />

      {/* 2. Forecast */}
      <MetricCard 
        label="Month Forecast"
        value={forecastBookings}
        subValue="Projected Bookings"
        icon={TrendingUp}
        colorClass="text-emerald-600"
        bgClass="bg-emerald-50"
      />

      {/* 3. Today's Walk-ins */}
      <MetricCard 
        label="Today's Walk-ins"
        value={todayWalkIns}
        icon={Footprints}
        colorClass="text-blue-600"
        bgClass="bg-blue-50"
      />

      {/* 4. Today's Meetings */}
      <MetricCard 
        label="Today's Meetings"
        value={todayMeetings}
        icon={Briefcase}
        colorClass="text-purple-600"
        bgClass="bg-purple-50"
      />

      {/* 5. Today's Follow-ups (Extra if needed, maybe hidden on smaller screens or added as 5th) */}
      {/* Displaying it as a secondary metric in a new row or consolidated? 
          User asked for "Today's Follow-ups" in the Top Summary Panel. 
          Grid is 4 cols. I'll add it. It will wrap to next line on some screens or I can make it 5 cols.
      */}
       <MetricCard 
        label="Today's Follow-ups"
        value={todayFollowups}
        icon={Phone}
        colorClass="text-amber-600"
        bgClass="bg-amber-50"
      />

      {/* 6. MTD Performance % (Maybe redundant with Card 1 but user asked for it) */}
       <MetricCard 
        label="MTD Performance"
        value={`${mtdPerformancePct}%`}
        subValue="Overall Achievement"
        icon={Users} // Using Users icon as placeholder for Team Performance
        colorClass="text-cyan-600"
        bgClass="bg-cyan-50"
      />

    </div>
  );
}