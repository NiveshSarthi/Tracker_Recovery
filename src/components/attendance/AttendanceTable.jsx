import React from 'react';
import { format, parseISO } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const statusConfig = {
  present: { label: 'Present', color: 'bg-green-100 text-green-700' },
  absent: { label: 'Absent', color: 'bg-red-100 text-red-700' },
  half_day: { label: 'Half Day', color: 'bg-yellow-100 text-yellow-700' },
  leave: { label: 'Leave', color: 'bg-purple-100 text-purple-700' },
  work_from_home: { label: 'WFH', color: 'bg-blue-100 text-blue-700' },
  sick_leave: { label: 'Sick Leave', color: 'bg-orange-100 text-orange-700' },
  casual_leave: { label: 'Casual Leave', color: 'bg-indigo-100 text-indigo-700' }
};

export default function AttendanceTable({ records, users, isAdmin, currentUserEmail }) {
  const sortedRecords = [...records].sort((a, b) => {
    const dateA = new Date(a.date);
    const dateB = new Date(b.date);
    if (isNaN(dateA) || isNaN(dateB)) return 0;
    return dateB.getTime() - dateA.getTime();
  });

  const getUserName = (email) => {
    const user = users.find(u => u.email === email);
    return user?.full_name || email?.split('@')[0] || 'Unknown';
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            {isAdmin && <TableHead>User</TableHead>}
            <TableHead>Status</TableHead>
            <TableHead>Check In</TableHead>
            <TableHead>Check Out</TableHead>
            <TableHead>Location</TableHead>
            <TableHead>Notes</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedRecords.length === 0 ? (
            <TableRow>
              <TableCell colSpan={isAdmin ? 7 : 6} className="text-center text-slate-500 py-8">
                No attendance records found
              </TableCell>
            </TableRow>
          ) : (
            sortedRecords.map((record) => {
              const config = statusConfig[record.status] || statusConfig.present;
              return (
                <TableRow key={record.id}>
                  <TableCell className="font-medium">
                    {record.date && !isNaN(new Date(record.date))
                      ? format(parseISO(record.date), 'MMM dd, yyyy')
                      : record.date || '-'}
                  </TableCell>
                  {isAdmin && (
                    <TableCell>{getUserName(record.user_email)}</TableCell>
                  )}
                  <TableCell>
                    <Badge className={cn("text-xs", config.color)}>
                      {config.label}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {record.check_in_time ? (
                      (record.check_in_time.includes('T') || record.check_in_time.includes('Z'))
                        ? format(new Date(record.check_in_time), 'hh:mm a')
                        : record.check_in_time
                    ) : '-'}
                  </TableCell>
                  <TableCell>
                    {record.check_out_time ? (
                      (record.check_out_time.includes('T') || record.check_out_time.includes('Z'))
                        ? format(new Date(record.check_out_time), 'hh:mm a')
                        : record.check_out_time
                    ) : '-'}
                  </TableCell>
                  <TableCell className="text-xs text-slate-600">
                    {record.location ? (
                      <span className="flex items-center gap-1">
                        📍 {record.location.latitude?.toFixed(4)}, {record.location.longitude?.toFixed(4)}
                      </span>
                    ) : '-'}
                  </TableCell>
                  <TableCell className="max-w-xs truncate">
                    {record.notes || '-'}
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}