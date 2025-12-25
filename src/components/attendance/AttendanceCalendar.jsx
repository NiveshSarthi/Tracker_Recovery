import React from 'react';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, startOfWeek, endOfWeek, isSameMonth } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const statusConfig = {
  present: { label: 'P', color: 'bg-green-500 text-white' },
  absent: { label: 'A', color: 'bg-red-500 text-white' },
  half_day: { label: 'HD', color: 'bg-yellow-500 text-white' },
  leave: { label: 'L', color: 'bg-purple-500 text-white' },
  work_from_home: { label: 'WFH', color: 'bg-blue-500 text-white' },
  sick_leave: { label: 'SL', color: 'bg-orange-500 text-white' },
  casual_leave: { label: 'CL', color: 'bg-indigo-500 text-white' }
};

export default function AttendanceCalendar({ selectedMonth, records, onMarkAttendance, isAdmin, currentUserEmail }) {
  const monthStart = startOfMonth(selectedMonth);
  const monthEnd = endOfMonth(selectedMonth);
  const calendarStart = startOfWeek(monthStart);
  const calendarEnd = endOfWeek(monthEnd);
  
  const calendarDays = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

  const getRecordsForDay = (day) => {
    return records.filter(record => isSameDay(new Date(record.date), day));
  };

  const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6">
      {/* Week Days Header */}
      <div className="grid grid-cols-7 gap-2 mb-2">
        {weekDays.map(day => (
          <div key={day} className="text-center font-semibold text-sm text-slate-600 py-2">
            {day}
          </div>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-2">
        {calendarDays.map(day => {
          const dayRecords = getRecordsForDay(day);
          const isCurrentMonth = isSameMonth(day, selectedMonth);
          const isToday = isSameDay(day, new Date());

          return (
            <div
              key={day.toString()}
              className={cn(
                "min-h-[100px] p-2 rounded-lg border transition-colors cursor-pointer hover:border-indigo-400",
                isCurrentMonth ? "bg-white border-slate-200" : "bg-slate-50 border-slate-100",
                isToday && "border-indigo-600 border-2"
              )}
              onClick={() => onMarkAttendance(day)}
            >
              <div className="text-sm font-medium text-slate-700 mb-2">
                {format(day, 'd')}
              </div>

              <div className="space-y-1">
                {dayRecords.map(record => {
                  const config = statusConfig[record.status] || statusConfig.present;
                  return (
                    <div key={record.id} className="text-xs">
                      <Badge className={cn("text-[10px] px-1 py-0", config.color)}>
                        {config.label}
                      </Badge>
                      {isAdmin && (
                        <div className="text-[9px] text-slate-500 truncate mt-0.5">
                          {record.user_email?.split('@')[0]}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}