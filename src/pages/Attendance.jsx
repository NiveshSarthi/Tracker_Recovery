import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, parseISO } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Calendar as CalendarIcon,
  Clock,
  UserCheck,
  Users,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  Download,
  AlertCircle
} from 'lucide-react';
import { toast } from 'sonner';
import AttendanceCalendar from '@/components/attendance/AttendanceCalendar';
import MarkAttendanceDialog from '@/components/attendance/MarkAttendanceDialog';
import AttendanceStats from '@/components/attendance/AttendanceStats';
import AttendanceTable from '@/components/attendance/AttendanceTable';

const statusConfig = {
  present: { label: 'Present', color: 'bg-green-100 text-green-700 border-green-200' },
  absent: { label: 'Absent', color: 'bg-red-100 text-red-700 border-red-200' },
  half_day: { label: 'Half Day', color: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
  leave: { label: 'Leave', color: 'bg-purple-100 text-purple-700 border-purple-200' },
  work_from_home: { label: 'WFH', color: 'bg-blue-100 text-blue-700 border-blue-200' },
  sick_leave: { label: 'Sick Leave', color: 'bg-orange-100 text-orange-700 border-orange-200' },
  casual_leave: { label: 'Casual Leave', color: 'bg-indigo-100 text-indigo-700 border-indigo-200' }
};

export default function AttendancePage() {
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(new Date());
  const [selectedUser, setSelectedUser] = useState('all');
  const [markDialogOpen, setMarkDialogOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(null);
  const [viewMode, setViewMode] = useState('calendar');
  const queryClient = useQueryClient();

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
      } catch (e) {
        console.error('Failed to fetch user', e);
      }
    };
    fetchUser();
  }, []);

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => base44.entities.Department.list(),
    enabled: !!user,
  });

  useEffect(() => {
    if (user && departments.length > 0) {
      const hrDept = departments.find(d => d.name?.toLowerCase().includes('hr'));
      const isHR = user.department_id && hrDept && user.department_id === hrDept.id;
      setIsAdmin(user.role === 'admin' || isHR);
    }
  }, [user, departments]);

  const { data: teamData } = useQuery({
    queryKey: ['team-data'],
    queryFn: async () => {
      const response = await base44.functions.invoke('getDashboardUsers');
      return response.data;
    },
    enabled: isAdmin,
  });

  const usersFromEntity = teamData?.users || [];
  const invitations = teamData?.invitations || [];

  const allUsers = [
    ...usersFromEntity,
    ...invitations
      .filter(inv => inv.status === 'accepted')
      .filter(inv => !usersFromEntity.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
      .map(inv => ({
        id: inv.id,
        email: inv.email,
        full_name: inv.full_name || inv.email?.split('@')[0],
        department_id: inv.department_id,
      }))
  ];

  const { data: attendanceRecords = [] } = useQuery({
    queryKey: ['attendance', format(selectedMonth, 'yyyy-MM'), selectedUser],
    queryFn: async () => {
      const start = format(startOfMonth(selectedMonth), 'yyyy-MM-dd');
      const end = format(endOfMonth(selectedMonth), 'yyyy-MM-dd');
      
      if (isAdmin && selectedUser !== 'all') {
        return await base44.entities.Attendance.filter({
          user_email: selectedUser,
          date: { $gte: start, $lte: end }
        });
      } else if (isAdmin) {
        return await base44.entities.Attendance.filter({
          date: { $gte: start, $lte: end }
        });
      } else {
        return await base44.entities.Attendance.filter({
          user_email: user?.email,
          date: { $gte: start, $lte: end }
        });
      }
    },
    enabled: !!user,
  });

  const handleMonthChange = (direction) => {
    setSelectedMonth(prev => {
      const newDate = new Date(prev);
      newDate.setMonth(newDate.getMonth() + direction);
      return newDate;
    });
  };

  const handleMarkAttendance = (date) => {
    setSelectedDate(date);
    setMarkDialogOpen(true);
  };

  const handleExport = async () => {
    const csvContent = [
      ['Date', 'User', 'Status', 'Check In', 'Check Out', 'Notes'].join(','),
      ...attendanceRecords.map(record => [
        record.date,
        record.user_email,
        record.status,
        record.check_in_time || '-',
        record.check_out_time || '-',
        record.notes || '-'
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance-${format(selectedMonth, 'yyyy-MM')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    toast.success('Attendance exported successfully');
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-slate-500">Loading...</div>
      </div>
    );
  }

  if (!isAdmin && !user) {
    return (
      <div className="flex flex-col items-center justify-center h-[80vh] text-center p-8">
        <AlertCircle className="w-12 h-12 text-red-500 mb-4" />
        <h1 className="text-2xl font-bold text-slate-900 mb-2">Access Restricted</h1>
        <p className="text-slate-500">You need to be logged in to view attendance.</p>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
              <UserCheck className="w-8 h-8 text-indigo-600" />
              Attendance Management
            </h1>
            <p className="text-slate-500 mt-1">Track and manage team attendance</p>
          </div>

          <div className="flex items-center gap-3">
            {isAdmin && (
              <>
                <Select value={selectedUser} onValueChange={setSelectedUser}>
                  <SelectTrigger className="w-[200px]">
                    <SelectValue placeholder="All Users" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Users</SelectItem>
                    {allUsers.map(u => (
                      <SelectItem key={u.email} value={u.email}>
                        {u.full_name || u.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="outline" onClick={handleExport}>
                  <Download className="w-4 h-4 mr-2" />
                  Export
                </Button>
              </>
            )}
            <Button onClick={() => handleMarkAttendance(new Date())}>
              <Clock className="w-4 h-4 mr-2" />
              Mark Attendance
            </Button>
          </div>
        </div>

        {/* Month Navigation */}
        <div className="flex items-center justify-between bg-white rounded-xl border border-slate-200 p-4">
          <Button variant="ghost" onClick={() => handleMonthChange(-1)}>
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <h2 className="text-xl font-semibold text-slate-900">
            {format(selectedMonth, 'MMMM yyyy')}
          </h2>
          <Button variant="ghost" onClick={() => handleMonthChange(1)}>
            <ChevronRight className="w-5 h-5" />
          </Button>
        </div>
      </div>

      {/* Stats */}
      <AttendanceStats 
        records={attendanceRecords}
        selectedMonth={selectedMonth}
        isAdmin={isAdmin}
        allUsers={allUsers}
        selectedUser={selectedUser}
      />

      {/* View Tabs */}
      <Tabs value={viewMode} onValueChange={setViewMode} className="mt-6">
        <TabsList>
          <TabsTrigger value="calendar">Calendar View</TabsTrigger>
          <TabsTrigger value="table">Table View</TabsTrigger>
        </TabsList>

        <TabsContent value="calendar" className="mt-6">
          <AttendanceCalendar
            selectedMonth={selectedMonth}
            records={attendanceRecords}
            onMarkAttendance={handleMarkAttendance}
            isAdmin={isAdmin}
            currentUserEmail={user?.email}
          />
        </TabsContent>

        <TabsContent value="table" className="mt-6">
          <AttendanceTable
            records={attendanceRecords}
            users={allUsers}
            isAdmin={isAdmin}
            currentUserEmail={user?.email}
          />
        </TabsContent>
      </Tabs>

      {/* Mark Attendance Dialog */}
      <MarkAttendanceDialog
        isOpen={markDialogOpen}
        onClose={() => {
          setMarkDialogOpen(false);
          setSelectedDate(null);
        }}
        selectedDate={selectedDate}
        currentUser={user}
        isAdmin={isAdmin}
        allUsers={allUsers}
      />
    </div>
  );
}