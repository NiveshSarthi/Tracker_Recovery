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
  AlertCircle,
  BarChart3,
  Filter,
  FileText,
  Settings
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { toast } from 'sonner';
import AttendanceCalendar from '@/components/attendance/AttendanceCalendar';
import MarkAttendanceDialog from '@/components/attendance/MarkAttendanceDialog';
import AttendanceStats from '@/components/attendance/AttendanceStats';
import AttendanceTable from '@/components/attendance/AttendanceTable';
import CheckInOutWidget from '@/components/attendance/CheckInOutWidget';
import AttendanceDashboard from '@/components/attendance/AttendanceDashboard';
import AttendanceTrendChart from '@/components/attendance/AttendanceTrendChart';
import AdvancedFilterPanel from '@/components/filters/AdvancedFilterPanel';
import FilterChips from '@/components/filters/FilterChips';
import MemberAttendanceSummary from '@/components/attendance/MemberAttendanceSummary';
import WorkHoursBreakdown from '@/components/attendance/WorkHoursBreakdown';
import AttendanceInsights from '@/components/attendance/AttendanceInsights';
import RecentAttendanceHistory from '@/components/attendance/RecentAttendanceHistory';
import TeamAttendanceView from '@/components/attendance/TeamAttendanceView';
import AIAttendanceInsights from '@/components/attendance/AIAttendanceInsights';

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
  const [showAdvancedFilter, setShowAdvancedFilter] = useState(false);
  const [advancedFilters, setAdvancedFilters] = useState({});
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

  const { data: todayRecord } = useQuery({
    queryKey: ['today-attendance', user?.email],
    queryFn: async () => {
      const today = format(new Date(), 'yyyy-MM-dd');
      const records = await base44.entities.Attendance.filter({
        user_email: user?.email,
        date: today
      }, '-updated_date', 1);
      return records[0] || null;
    },
    enabled: !!user,
    refetchInterval: 30000, // Refetch every 30 seconds
  });

  const { data: allAttendanceRecords = [] } = useQuery({
    queryKey: ['all-attendance-records'],
    queryFn: async () => {
      const start = format(startOfMonth(selectedMonth), 'yyyy-MM-dd');
      const end = format(new Date(), 'yyyy-MM-dd');
      return await base44.entities.Attendance.filter({
        date: { $gte: start, $lte: end }
      });
    },
    enabled: isAdmin,
    refetchInterval: 60000,
  });

  const { data: todayAllRecords = [] } = useQuery({
    queryKey: ['today-all-attendance', format(new Date(), 'yyyy-MM-dd')],
    queryFn: async () => {
      const today = format(new Date(), 'yyyy-MM-dd');
      return await base44.entities.Attendance.filter({ date: today });
    },
    enabled: isAdmin,
    refetchInterval: 60000,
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

  const applyAdvancedFilters = (record) => {
    if (advancedFilters.status?.length > 0 && !advancedFilters.status.includes(record.status)) {
      return false;
    }
    if (advancedFilters.department_id?.length > 0 && !advancedFilters.department_id.includes(record.department_id)) {
      return false;
    }
    if (advancedFilters.user_email?.length > 0 && !advancedFilters.user_email.includes(record.user_email)) {
      return false;
    }
    if (advancedFilters.is_late && !record.is_late) {
      return false;
    }
    if (advancedFilters.is_early_checkout && !record.is_early_checkout) {
      return false;
    }
    return true;
  };

  const filteredRecords = attendanceRecords.filter(applyAdvancedFilters);

  const handleExportCSV = async () => {
    // Get all days in the selected month
    const monthStart = startOfMonth(selectedMonth);
    const monthEnd = endOfMonth(selectedMonth);
    const allDaysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

    // Get ALL users from allUsers list
    const uniqueUsers = allUsers.map(u => u.email);
    
    // Fetch all attendance records for the month (not filtered)
    const allMonthRecords = await base44.entities.Attendance.filter({
      date: { 
        $gte: format(monthStart, 'yyyy-MM-dd'), 
        $lte: format(monthEnd, 'yyyy-MM-dd') 
      }
    });
    
    // Build header row: Name, Email, then all dates
    const dateHeaders = allDaysInMonth.map(day => format(day, 'dd-MMM'));
    const headers = ['Employee Name', 'Email', ...dateHeaders];

    // Build data rows - one row per employee
    const dataRows = uniqueUsers.map(userEmail => {
      const user = allUsers.find(u => u.email === userEmail);
      const userName = user?.full_name || userEmail;
      
      // Get attendance for each day
      const dailyAttendance = allDaysInMonth.map(day => {
        const dayStr = format(day, 'yyyy-MM-dd');
        const record = allMonthRecords.find(r => r.user_email === userEmail && r.date === dayStr);
        
        if (!record) return '-';
        
        // Return status code with working hours
        const statusCode = {
          present: 'P',
          absent: 'A',
          half_day: 'HD',
          leave: 'L',
          work_from_home: 'WFH',
          sick_leave: 'SL',
          casual_leave: 'CL',
          checked_in: 'CI',
          checked_out: 'CO'
        };
        const status = statusCode[record.status] || record.status;
        const hours = record.total_hours ? `${record.total_hours}h` : '-';
        return `${status} (${hours})`;
      });
      
      return [userName, userEmail, ...dailyAttendance];
    });

    // Combine headers and data
    const csvContent = [
      headers.join(','),
      ...dataRows.map(row => row.join(','))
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
    toast.success('Attendance exported to CSV');
  };

  const handleExportPDF = async () => {
    try {
      const doc = new jsPDF('landscape');
      
      // Title
      doc.setFontSize(18);
      doc.text('Attendance Report', 14, 20);
      
      // Subtitle
      doc.setFontSize(10);
      doc.text(`Period: ${format(selectedMonth, 'MMMM yyyy')}`, 14, 28);
      doc.text(`Generated: ${format(new Date(), 'MMM dd, yyyy hh:mm a')}`, 14, 34);
      
      // Get all days in month
      const pdfMonthStart = startOfMonth(selectedMonth);
      const pdfMonthEnd = endOfMonth(selectedMonth);
      const allDaysInMonth = eachDayOfInterval({ start: pdfMonthStart, end: pdfMonthEnd });
      
      // Get ALL users from allUsers list
      const uniqueUsers = allUsers.map(u => u.email);
      
      // Fetch all attendance records for the month (not filtered)
      const allMonthRecords = await base44.entities.Attendance.filter({
        date: { 
          $gte: format(pdfMonthStart, 'yyyy-MM-dd'), 
          $lte: format(pdfMonthEnd, 'yyyy-MM-dd') 
        }
      });
      
      // Table setup
      let y = 45;
      doc.setFontSize(7);
      doc.setFont(undefined, 'bold');
      
      // Headers - Name + all dates
      let x = 14;
      doc.text('Employee', x, y);
      x += 50;
      
      allDaysInMonth.forEach(day => {
        doc.text(format(day, 'dd'), x, y);
        x += 8;
      });
      
      y += 5;
      doc.setFont(undefined, 'normal');
      doc.setFontSize(6);
      
      uniqueUsers.slice(0, 15).forEach(userEmail => {
        if (y > 185) {
          doc.addPage('landscape');
          y = 20;
        }
        
        const userObj = allUsers.find(u => u.email === userEmail);
        const userName = userObj?.full_name || userEmail;
        
        x = 14;
        doc.text(userName.substring(0, 25), x, y);
        x += 50;
        
        // Daily attendance
        allDaysInMonth.forEach(day => {
          const dayStr = format(day, 'yyyy-MM-dd');
          const record = allMonthRecords.find(r => r.user_email === userEmail && r.date === dayStr);
          
          if (record && record.total_hours) {
            doc.text(record.total_hours.toFixed(1) + 'h', x, y);
          } else {
            doc.text('-', x, y);
          }
          x += 8;
        });
        
        y += 5;
      });
      
      // Footer
      if (uniqueUsers.length > 15) {
        doc.setFontSize(7);
        doc.setTextColor(100);
        doc.text(`Showing first 15 of ${uniqueUsers.length} employees`, 14, y + 5);
      }
      
      doc.save(`attendance-${format(selectedMonth, 'yyyy-MM')}.pdf`);
      toast.success('Attendance exported to PDF');
    } catch (error) {
      console.error('PDF export error:', error);
      toast.error('Failed to export PDF: ' + error.message);
    }
  };

  const handleRemoveFilter = (field) => {
    setAdvancedFilters(prev => {
      const newFilters = { ...prev };
      delete newFilters[field];
      return newFilters;
    });
  };

  const handleClearAllFilters = () => {
    setAdvancedFilters({});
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

  const ATTENDANCE_FILTERS = {
    status: {
      type: 'multi-select',
      label: 'Status',
      options: [
        { value: 'checked_in', label: 'Checked In' },
        { value: 'checked_out', label: 'Checked Out' },
        { value: 'present', label: 'Present' },
        { value: 'absent', label: 'Absent' },
        { value: 'half_day', label: 'Half Day' },
        { value: 'leave', label: 'Leave' },
        { value: 'work_from_home', label: 'Work From Home' },
        { value: 'sick_leave', label: 'Sick Leave' },
        { value: 'casual_leave', label: 'Casual Leave' }
      ]
    },
    department_id: {
      type: 'multi-select',
      label: 'Department',
      options: departments.map(d => ({ value: d.id, label: d.name }))
    },
    user_email: {
      type: 'user-select',
      label: 'Employee'
    },
    is_late: {
      type: 'checkbox',
      label: 'Late Check-In Only'
    },
    is_early_checkout: {
      type: 'checkbox',
      label: 'Early Check-Out Only'
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50">
      {/* Hero Section with Gradient */}
      <div className="relative overflow-hidden bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 text-white">
        <div className="absolute inset-0 bg-black/10"></div>
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGRlZnM+PHBhdHRlcm4gaWQ9ImdyaWQiIHdpZHRoPSI2MCIgaGVpZ2h0PSI2MCIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+PHBhdGggZD0iTSAxMCAwIEwgMCAwIDAgMTAiIGZpbGw9Im5vbmUiIHN0cm9rZT0id2hpdGUiIHN0cm9rZS1vcGFjaXR5PSIwLjEiIHN0cm9rZS13aWR0aD0iMSIvPjwvcGF0dGVybj48L2RlZnM+PHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0idXJsKCNncmlkKSIvPjwvc3ZnPg==')] opacity-20"></div>
        
        <div className="relative max-w-[1800px] mx-auto px-6 lg:px-8 py-8 lg:py-12">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="p-3 bg-white/20 backdrop-blur-lg rounded-2xl">
                  <UserCheck className="w-8 h-8" />
                </div>
                <div>
                  <h1 className="text-3xl lg:text-4xl font-bold">Attendance Hub</h1>
                  <p className="text-white/80 mt-1">Track, manage, and analyze team presence</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {isAdmin && (
                <>
                  <Select value={selectedUser} onValueChange={setSelectedUser}>
                    <SelectTrigger className="w-[200px] bg-white/20 backdrop-blur-lg border-white/30 text-white">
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
                  <Button variant="outline" onClick={() => setShowAdvancedFilter(true)} className="bg-white/20 backdrop-blur-lg border-white/30 text-white hover:bg-white/30">
                    <Filter className="w-4 h-4 mr-2" />
                    Filters
                  </Button>
                  <Button variant="outline" onClick={handleExportCSV} className="bg-white/20 backdrop-blur-lg border-white/30 text-white hover:bg-white/30">
                    <Download className="w-4 h-4 mr-2" />
                    CSV
                  </Button>
                  <Button variant="outline" onClick={handleExportPDF} className="bg-white/20 backdrop-blur-lg border-white/30 text-white hover:bg-white/30">
                    <FileText className="w-4 h-4 mr-2" />
                    PDF
                  </Button>
                  <Link to={createPageUrl('AttendanceRules')}>
                    <Button variant="outline" className="bg-white/20 backdrop-blur-lg border-white/30 text-white hover:bg-white/30">
                      <Settings className="w-4 h-4 mr-2" />
                      Rules
                    </Button>
                  </Link>
                </>
              )}
              {isAdmin && (
                <Button onClick={() => handleMarkAttendance(new Date())} className="bg-white text-indigo-600 hover:bg-white/90 shadow-lg">
                  <Clock className="w-4 h-4 mr-2" />
                  Mark Attendance
                </Button>
              )}
            </div>
          </div>

          {/* Month Navigation - Glassmorphism Style */}
          <div className="mt-6 flex items-center justify-between bg-white/20 backdrop-blur-lg rounded-2xl border border-white/30 p-4 shadow-xl">
            <Button variant="ghost" onClick={() => handleMonthChange(-1)} className="text-white hover:bg-white/20">
              <ChevronLeft className="w-5 h-5" />
            </Button>
            <h2 className="text-xl lg:text-2xl font-bold">
              {format(selectedMonth, 'MMMM yyyy')}
            </h2>
            <Button variant="ghost" onClick={() => handleMonthChange(1)} className="text-white hover:bg-white/20">
              <ChevronRight className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1800px] mx-auto px-6 lg:px-8 py-8 -mt-8 relative z-10">

        {/* Filter Chips */}
        {Object.keys(advancedFilters).length > 0 && (
          <div className="mb-6">
            <FilterChips
              filters={advancedFilters}
              onRemoveFilter={handleRemoveFilter}
              onClearAll={handleClearAllFilters}
              moduleConfig={ATTENDANCE_FILTERS}
            />
          </div>
        )}

        {/* Check-In/Out Widget - Featured with Shadow */}
        <div className="mb-8">
          <div className="bg-gradient-to-br from-white to-indigo-50 rounded-3xl shadow-2xl border border-indigo-100 overflow-hidden transform transition-all hover:shadow-3xl hover:scale-[1.01]">
            <CheckInOutWidget 
              user={user}
              todayRecord={todayRecord}
              onUpdate={() => queryClient.invalidateQueries(['today-attendance'])}
            />
          </div>
        </div>

        {/* Admin Dashboard */}
        {isAdmin && (
          <div className="mb-8">
            <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-xl border border-white/50 overflow-hidden">
              <AttendanceDashboard 
                todayRecords={todayAllRecords}
                allUsers={allUsers}
              />
            </div>
          </div>
        )}

        {/* AI Insights */}
        {isAdmin && (
          <div className="mb-8">
            <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-3xl shadow-xl border border-purple-100 overflow-hidden">
              <AIAttendanceInsights
                records={filteredRecords}
                selectedMonth={selectedMonth}
                allUsers={allUsers}
                isAdmin={isAdmin}
              />
            </div>
          </div>
        )}

        {/* Member-specific Summary */}
        {!isAdmin && (
          <div className="mb-8">
            <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-xl border border-white/50 overflow-hidden">
              <MemberAttendanceSummary 
                records={filteredRecords}
                selectedMonth={selectedMonth}
              />
            </div>
          </div>
        )}

        {/* Stats with Card Grid */}
        {isAdmin && (
          <div className="mb-8">
            <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-xl border border-white/50 overflow-hidden p-6">
              <AttendanceStats 
                records={filteredRecords}
                selectedMonth={selectedMonth}
                isAdmin={isAdmin}
                allUsers={allUsers}
                selectedUser={selectedUser}
              />
            </div>
          </div>
        )}

        {/* Member Analytics - Glass Cards */}
        {!isAdmin && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-xl border border-white/50 overflow-hidden">
              <WorkHoursBreakdown 
                records={filteredRecords}
                selectedMonth={selectedMonth}
              />
            </div>
            <div className="bg-gradient-to-br from-indigo-50 to-purple-50 rounded-3xl shadow-xl border border-indigo-100 overflow-hidden">
              <AttendanceInsights 
                records={filteredRecords}
                selectedMonth={selectedMonth}
                todayRecord={todayRecord}
              />
            </div>
          </div>
        )}

        {/* Recent History for Members */}
        {!isAdmin && (
          <div className="mb-8">
            <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-xl border border-white/50 overflow-hidden">
              <RecentAttendanceHistory records={filteredRecords} />
            </div>
          </div>
        )}

        {/* Trend Charts (Admin Only) */}
        {isAdmin && (
          <div className="mb-8">
            <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-xl border border-white/50 overflow-hidden p-6">
              <AttendanceTrendChart 
                records={filteredRecords}
                selectedMonth={selectedMonth}
              />
            </div>
          </div>
        )}

        {/* View Tabs - Modern Design */}
        <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-xl border border-white/50 overflow-hidden">
          <Tabs value={viewMode} onValueChange={setViewMode} className="p-6">
            <TabsList className="bg-gradient-to-r from-indigo-100 to-purple-100 p-1 rounded-2xl">
              <TabsTrigger value="calendar" className="rounded-xl data-[state=active]:bg-white data-[state=active]:shadow-lg">
                <CalendarIcon className="w-4 h-4 mr-2" />
                Calendar
              </TabsTrigger>
              <TabsTrigger value="table" className="rounded-xl data-[state=active]:bg-white data-[state=active]:shadow-lg">
                <BarChart3 className="w-4 h-4 mr-2" />
                Table
              </TabsTrigger>
              {isAdmin && (
                <TabsTrigger value="realtime" className="rounded-xl data-[state=active]:bg-white data-[state=active]:shadow-lg">
                  <Users className="w-4 h-4 mr-2" />
                  Live Team
                </TabsTrigger>
              )}
            </TabsList>

            <TabsContent value="calendar" className="mt-6">
              <AttendanceCalendar
                selectedMonth={selectedMonth}
                records={filteredRecords}
                onMarkAttendance={handleMarkAttendance}
                isAdmin={isAdmin}
                currentUserEmail={user?.email}
              />
            </TabsContent>

            <TabsContent value="table" className="mt-6">
              <AttendanceTable
                records={filteredRecords}
                users={allUsers}
                isAdmin={isAdmin}
                currentUserEmail={user?.email}
              />
            </TabsContent>

            {isAdmin && (
              <TabsContent value="realtime" className="mt-6">
                <TeamAttendanceView
                  allUsers={allUsers}
                  todayRecords={allAttendanceRecords}
                />
              </TabsContent>
            )}
          </Tabs>
        </div>
      </div>
      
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

      {/* Advanced Filter Panel */}
      {isAdmin && (
        <AdvancedFilterPanel
          isOpen={showAdvancedFilter}
          onClose={() => setShowAdvancedFilter(false)}
          filters={advancedFilters}
          onApplyFilters={setAdvancedFilters}
          moduleConfig={ATTENDANCE_FILTERS}
        />
      )}
    </div>
  );
}