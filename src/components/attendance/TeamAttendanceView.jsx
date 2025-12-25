import React from 'react';
import { format } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { Clock, CheckCircle2, XCircle, AlertCircle } from 'lucide-react';

const statusConfig = {
  checked_in: { 
    label: 'Checked In', 
    color: 'bg-blue-100 text-blue-700 border-blue-200',
    icon: Clock
  },
  checked_out: { 
    label: 'Checked Out', 
    color: 'bg-green-100 text-green-700 border-green-200',
    icon: CheckCircle2
  },
  not_checked_in: { 
    label: 'Not Checked In', 
    color: 'bg-slate-100 text-slate-600 border-slate-200',
    icon: XCircle
  },
  present: { label: 'Present', color: 'bg-green-100 text-green-700 border-green-200', icon: CheckCircle2 },
  absent: { label: 'Absent', color: 'bg-red-100 text-red-700 border-red-200', icon: XCircle },
  half_day: { label: 'Half Day', color: 'bg-yellow-100 text-yellow-700 border-yellow-200', icon: AlertCircle },
  leave: { label: 'Leave', color: 'bg-purple-100 text-purple-700 border-purple-200', icon: AlertCircle },
  work_from_home: { label: 'WFH', color: 'bg-blue-100 text-blue-700 border-blue-200', icon: Clock },
  sick_leave: { label: 'Sick Leave', color: 'bg-orange-100 text-orange-700 border-orange-200', icon: AlertCircle },
  casual_leave: { label: 'Casual Leave', color: 'bg-indigo-100 text-indigo-700 border-indigo-200', icon: AlertCircle }
};

export default function TeamAttendanceView({ allUsers, todayRecords }) {
  const today = format(new Date(), 'yyyy-MM-dd');

  const teamAttendance = allUsers.map(user => {
    const record = todayRecords.find(r => r.user_email === user.email && r.date === today);
    
    return {
      user,
      record,
      status: record?.status || 'not_checked_in',
      checkInTime: record?.check_in_time,
      checkOutTime: record?.check_out_time,
      totalHours: record?.total_hours,
      isLate: record?.is_late,
      isEarlyCheckout: record?.is_early_checkout,
      location: record?.location,
      notes: record?.notes
    };
  });

  // Sort: Checked in first, then not checked in, then checked out
  const sortedTeam = [...teamAttendance].sort((a, b) => {
    const order = { 'checked_in': 1, 'not_checked_in': 2, 'checked_out': 3 };
    const aOrder = order[a.status] || 4;
    const bOrder = order[b.status] || 4;
    return aOrder - bOrder;
  });

  const getInitials = (name) => {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div className="p-4 bg-slate-50 border-b border-slate-200">
        <h3 className="font-semibold text-slate-900 flex items-center gap-2">
          <Clock className="w-5 h-5 text-indigo-600" />
          Real-Time Team Attendance ({format(new Date(), 'MMMM d, yyyy')})
        </h3>
        <p className="text-sm text-slate-500 mt-1">
          Total: {teamAttendance.length} | 
          Checked In: {teamAttendance.filter(t => t.status === 'checked_in').length} | 
          Checked Out: {teamAttendance.filter(t => t.status === 'checked_out').length} | 
          Not Checked In: {teamAttendance.filter(t => t.status === 'not_checked_in').length}
        </p>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[300px]">Employee</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Check In</TableHead>
            <TableHead>Check Out</TableHead>
            <TableHead>Hours</TableHead>
            <TableHead>Flags</TableHead>
            <TableHead>Location</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedTeam.map((item) => {
            const config = statusConfig[item.status] || statusConfig.not_checked_in;
            const StatusIcon = config.icon;

            return (
              <TableRow key={item.user.email} className={cn(
                item.status === 'not_checked_in' && 'bg-slate-50/50'
              )}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <Avatar className="w-8 h-8">
                      <AvatarFallback className="bg-indigo-100 text-indigo-700 text-xs">
                        {getInitials(item.user.full_name || item.user.email)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <div className="font-medium text-sm">
                        {item.user.full_name || item.user.email}
                      </div>
                      <div className="text-xs text-slate-500">
                        {item.user.email}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge className={cn("text-xs flex items-center gap-1 w-fit", config.color)}>
                    <StatusIcon className="w-3 h-3" />
                    {config.label}
                  </Badge>
                </TableCell>
                <TableCell>
                  {item.checkInTime && !isNaN(new Date(item.checkInTime)) ? (
                    <div>
                      <div className="font-medium text-sm">
                        {format(new Date(item.checkInTime), 'hh:mm a')}
                      </div>
                      <div className="text-xs text-slate-500">
                        {format(new Date(item.checkInTime), 'MMM d')}
                      </div>
                    </div>
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </TableCell>
                <TableCell>
                  {item.checkOutTime && !isNaN(new Date(item.checkOutTime)) ? (
                    <div>
                      <div className="font-medium text-sm">
                        {format(new Date(item.checkOutTime), 'hh:mm a')}
                      </div>
                      <div className="text-xs text-slate-500">
                        {format(new Date(item.checkOutTime), 'MMM d')}
                      </div>
                    </div>
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </TableCell>
                <TableCell>
                  {item.totalHours ? (
                    <span className="font-medium">{item.totalHours}h</span>
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    {item.isLate && (
                      <Badge variant="destructive" className="text-[10px]">Late</Badge>
                    )}
                    {item.isEarlyCheckout && (
                      <Badge variant="warning" className="text-[10px]">Early</Badge>
                    )}
                    {!item.isLate && !item.isEarlyCheckout && item.status !== 'not_checked_in' && (
                      <span className="text-slate-400 text-xs">-</span>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  {item.location ? (
                    <span className="text-xs text-slate-600">
                      ±{Math.round(item.location.accuracy || 0)}m
                    </span>
                  ) : (
                    <span className="text-slate-400 text-xs">-</span>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
          {sortedTeam.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="text-center text-slate-500 py-8">
                No team members found
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}