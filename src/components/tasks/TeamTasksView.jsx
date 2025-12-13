import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { format, isToday, isPast, addDays, isWithinInterval, startOfWeek, endOfWeek, parseISO } from 'date-fns';
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { cn } from '@/lib/utils';
import { Search, Calendar, AlertCircle, ArrowUpCircle, CheckCircle2, Circle, Clock, Flame, TrendingUp, Users as UsersIcon, Target, Download, ChevronDown, ChevronRight } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent } from '@/components/ui/card';
import { jsPDF } from 'jspdf';

const statusConfig = {
  backlog: { label: 'Backlog', color: 'text-slate-400', bg: 'bg-slate-100' },
  todo: { label: 'To Do', color: 'text-blue-500', bg: 'bg-blue-50' },
  in_progress: { label: 'In Progress', color: 'text-amber-500', bg: 'bg-amber-50' },
  review: { label: 'Review', color: 'text-purple-500', bg: 'bg-purple-50' },
  done: { label: 'Done', color: 'text-emerald-500', bg: 'bg-emerald-50' },
  blocked: { label: 'Blocked', color: 'text-red-500', bg: 'bg-red-50' },
};

const priorityConfig = {
  critical: { label: 'Critical', color: 'text-red-600 bg-red-100' },
  high: { label: 'High', color: 'text-orange-600 bg-orange-100' },
  medium: { label: 'Medium', color: 'text-blue-600 bg-blue-100' },
  low: { label: 'Low', color: 'text-slate-600 bg-slate-100' },
};

export default function TeamTasksView() {
  const [filters, setFilters] = useState({
    member: 'all',
    department: 'all',
    status: 'all',
    timeline: 'all',
    search: ''
  });
  const [exportDept, setExportDept] = useState('all');
  const [collapsedParents, setCollapsedParents] = useState(new Set());

  // Fetch Users & Invitations
  const { data: teamData } = useQuery({
    queryKey: ['team-data-admin'],
    queryFn: async () => {
      const response = await base44.functions.invoke('getDashboardUsers');
      return response.data;
    },
  });

  const usersFromEntity = teamData?.users || [];
  const invitations = teamData?.invitations || [];

  const users = useMemo(() => [
    ...usersFromEntity,
    ...invitations
      .filter(inv => inv.status === 'accepted')
      .filter(inv => !usersFromEntity.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
      .map(inv => ({
        id: inv.id,
        email: inv.email,
        full_name: inv.full_name || inv.email?.split('@')[0],
        department_id: inv.department_id,
        role_id: inv.role_id,
      }))
  ], [usersFromEntity, invitations]);

  // Fetch Departments
  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => base44.entities.Department.list(),
  });

  // Fetch Tasks
  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['all-tasks-admin'],
    queryFn: async () => {
      // Generate recurring instances
      await base44.functions.invoke('generateRecurringTaskInstances', {});
      
      const allTasks = await base44.entities.Task.list('-updated_date', 1000);
      
      const today = format(new Date(), 'yyyy-MM-dd');
      
      // Filter out master recurring tasks and future recurring instances
      return allTasks.filter(task => {
        if (task.is_recurring && !task.is_recurring_instance) return false;
        
        // For recurring instances, only show today's or overdue incomplete ones
        if (task.is_recurring_instance) {
          if (task.status === 'done') return false;
          if (!task.instance_date) return true;
          return task.instance_date <= today;
        }
        
        return true;
      });
    },
  });

  // Fetch Sprints
  const { data: sprints = [] } = useQuery({
    queryKey: ['sprints'],
    queryFn: () => base44.entities.Sprint.list(),
  });

  const getInitials = (name) => {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  // Build task hierarchy
  const taskHierarchy = useMemo(() => {
    const parentTasks = tasks.filter(t => !t.parent_task_id);
    const subtaskMap = new Map();

    tasks.forEach(task => {
      if (task.parent_task_id) {
        if (!subtaskMap.has(task.parent_task_id)) {
          subtaskMap.set(task.parent_task_id, []);
        }
        subtaskMap.get(task.parent_task_id).push(task);
      }
    });

    return parentTasks.map(parent => ({
      ...parent,
      subtasks: subtaskMap.get(parent.id) || []
    }));
  }, [tasks]);

  // Flatten hierarchy for display
  const flattenedTasks = useMemo(() => {
    const result = [];
    taskHierarchy.forEach(parent => {
      result.push({ ...parent, level: 0, hasSubtasks: parent.subtasks.length > 0 });
      
      if (!collapsedParents.has(parent.id) && parent.subtasks.length > 0) {
        parent.subtasks.forEach(subtask => {
          result.push({ ...subtask, level: 1, isSubtask: true });
        });
      }
    });
    return result;
  }, [taskHierarchy, collapsedParents]);

  const toggleParentCollapse = (taskId) => {
    setCollapsedParents(prev => {
      const newSet = new Set(prev);
      if (newSet.has(taskId)) {
        newSet.delete(taskId);
      } else {
        newSet.add(taskId);
      }
      return newSet;
    });
  };

  const filteredTasks = useMemo(() => {
    return flattenedTasks.filter(task => {
      // Search
      if (filters.search) {
        const searchLower = filters.search.toLowerCase();
        const matchesTitle = task.title.toLowerCase().includes(searchLower);
        const assignee = users.find(u => u.email === task.assignee_email);
        const matchesAssignee = assignee?.full_name?.toLowerCase().includes(searchLower) || 
                                task.assignee_email?.toLowerCase().includes(searchLower);
        
        if (!matchesTitle && !matchesAssignee) return false;
      }

      // Member Filter
      if (filters.member !== 'all') {
        if (filters.member === 'unassigned' && task.assignee_email) return false;
        if (filters.member !== 'unassigned' && task.assignee_email !== filters.member) return false;
      }

      // Department Filter
      if (filters.department !== 'all') {
        const assignee = users.find(u => u.email === task.assignee_email);
        if (!assignee || assignee.department_id !== filters.department) return false;
      }

      // Status Filter
      if (filters.status !== 'all') {
        if (filters.status === 'completed' && task.status !== 'done') return false;
        if (filters.status === 'in_progress' && task.status !== 'in_progress') return false;
        if (filters.status === 'todo' && !['backlog', 'todo'].includes(task.status)) return false;
      }

      // Timeline Filter
      if (filters.timeline !== 'all') {
        if (!task.due_date) return false;
        const dueDate = parseISO(task.due_date);
        const today = new Date();

        if (filters.timeline === 'today' && !isToday(dueDate)) return false;
        if (filters.timeline === 'this_week') {
          const start = startOfWeek(today);
          const end = endOfWeek(today);
          if (!isWithinInterval(dueDate, { start, end })) return false;
        }
        if (filters.timeline === 'overdue') {
           if (task.status === 'done' || !isPast(dueDate) || isToday(dueDate)) return false;
        }
      }

      return true;
    });
  }, [flattenedTasks, filters, users]);

  // Calculate statistics
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'done').length;
  const inProgressTasks = tasks.filter(t => t.status === 'in_progress').length;
  const overdueTasks = tasks.filter(t => t.due_date && t.status !== 'done' && isPast(new Date(t.due_date)) && !isToday(new Date(t.due_date))).length;
  const todayTasks = tasks.filter(t => t.due_date && isToday(new Date(t.due_date))).length;
  const assignedTasks = tasks.filter(t => t.assignee_email).length;
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const handleExportPDF = () => {
    const doc = new jsPDF();
    
    // Filter tasks by selected department
    const tasksToExport = tasks.filter(task => {
      if (exportDept === 'all') return true;
      const assignee = users.find(u => u.email === task.assignee_email);
      return assignee?.department_id === exportDept;
    });

    const deptName = exportDept === 'all' 
      ? 'All Departments' 
      : departments.find(d => d.id === exportDept)?.name || 'Unknown';

    // Title
    doc.setFontSize(20);
    doc.text(`Team Tasks Report - ${deptName}`, 14, 20);

    // Metadata
    doc.setFontSize(10);
    doc.text(`Generated: ${format(new Date(), 'MMM d, yyyy h:mm a')}`, 14, 30);
    doc.text(`Total Tasks: ${tasksToExport.length}`, 14, 36);

    // Table Header
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    let y = 50;
    doc.text('Task', 14, y);
    doc.text('Assignee', 80, y);
    doc.text('Status', 130, y);
    doc.text('Priority', 160, y);

    // Table Content
    doc.setFont(undefined, 'normal');
    doc.setFontSize(9);
    y += 7;

    tasksToExport.forEach((task, index) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
        // Repeat headers
        doc.setFont(undefined, 'bold');
        doc.setFontSize(11);
        doc.text('Task', 14, y);
        doc.text('Assignee', 80, y);
        doc.text('Status', 130, y);
        doc.text('Priority', 160, y);
        doc.setFont(undefined, 'normal');
        doc.setFontSize(9);
        y += 7;
      }

      const assignee = users.find(u => u.email === task.assignee_email);
      const taskTitle = task.title.length > 35 ? task.title.substring(0, 32) + '...' : task.title;
      const assigneeName = assignee ? (assignee.full_name || assignee.email.split('@')[0]) : 'Unassigned';
      const assigneeShort = assigneeName.length > 20 ? assigneeName.substring(0, 17) + '...' : assigneeName;

      doc.text(taskTitle, 14, y);
      doc.text(assigneeShort, 80, y);
      doc.text(statusConfig[task.status]?.label || task.status, 130, y);
      doc.text(priorityConfig[task.priority]?.label || task.priority, 160, y);

      y += 7;
    });

    // Save PDF
    doc.save(`team-tasks-${deptName.replace(/\s+/g, '-')}-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="flex gap-4">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-10 w-48" />
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <Card className="relative overflow-hidden bg-gradient-to-br from-indigo-500 to-indigo-600 border-0 shadow-lg hover:shadow-xl transition-all group">
          <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full -mr-10 -mt-10 group-hover:scale-110 transition-transform" />
          <CardContent className="p-4 relative">
            <div className="flex items-center justify-between mb-1">
              <span className="text-indigo-100 text-xs font-medium">Total Tasks</span>
              <Target className="w-4 h-4 text-indigo-200" />
            </div>
            <p className="text-2xl font-bold text-white">{totalTasks}</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden bg-gradient-to-br from-amber-500 to-orange-600 border-0 shadow-lg hover:shadow-xl transition-all group">
          <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full -mr-10 -mt-10 group-hover:scale-110 transition-transform" />
          <CardContent className="p-4 relative">
            <div className="flex items-center justify-between mb-1">
              <span className="text-orange-100 text-xs font-medium">In Progress</span>
              <ArrowUpCircle className="w-4 h-4 text-orange-200" />
            </div>
            <p className="text-2xl font-bold text-white">{inProgressTasks}</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden bg-gradient-to-br from-emerald-500 to-green-600 border-0 shadow-lg hover:shadow-xl transition-all group">
          <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full -mr-10 -mt-10 group-hover:scale-110 transition-transform" />
          <CardContent className="p-4 relative">
            <div className="flex items-center justify-between mb-1">
              <span className="text-green-100 text-xs font-medium">Completed</span>
              <CheckCircle2 className="w-4 h-4 text-green-200" />
            </div>
            <p className="text-2xl font-bold text-white">{completedTasks}</p>
            <p className="text-xs text-green-100 mt-0.5">{completionRate}%</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden bg-gradient-to-br from-red-500 to-rose-600 border-0 shadow-lg hover:shadow-xl transition-all group">
          <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full -mr-10 -mt-10 group-hover:scale-110 transition-transform" />
          <CardContent className="p-4 relative">
            <div className="flex items-center justify-between mb-1">
              <span className="text-red-100 text-xs font-medium">Overdue</span>
              <Flame className="w-4 h-4 text-red-200" />
            </div>
            <p className="text-2xl font-bold text-white">{overdueTasks}</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden bg-gradient-to-br from-blue-500 to-cyan-600 border-0 shadow-lg hover:shadow-xl transition-all group">
          <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full -mr-10 -mt-10 group-hover:scale-110 transition-transform" />
          <CardContent className="p-4 relative">
            <div className="flex items-center justify-between mb-1">
              <span className="text-cyan-100 text-xs font-medium">Due Today</span>
              <Calendar className="w-4 h-4 text-cyan-200" />
            </div>
            <p className="text-2xl font-bold text-white">{todayTasks}</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden bg-gradient-to-br from-purple-500 to-pink-600 border-0 shadow-lg hover:shadow-xl transition-all group">
          <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full -mr-10 -mt-10 group-hover:scale-110 transition-transform" />
          <CardContent className="p-4 relative">
            <div className="flex items-center justify-between mb-1">
              <span className="text-pink-100 text-xs font-medium">Assigned</span>
              <UsersIcon className="w-4 h-4 text-pink-200" />
            </div>
            <p className="text-2xl font-bold text-white">{assignedTasks}</p>
          </CardContent>
        </Card>
      </div>

      {/* Export Section */}
      <div className="flex flex-col sm:flex-row gap-3 p-5 bg-gradient-to-r from-emerald-50 to-teal-50 rounded-2xl border-2 border-emerald-200 shadow-lg">
        <div className="flex items-center gap-2 flex-1">
          <Download className="w-5 h-5 text-emerald-600" />
          <span className="font-semibold text-emerald-900">Export Tasks to PDF</span>
        </div>
        <Select value={exportDept} onValueChange={setExportDept}>
          <SelectTrigger className="w-full sm:w-56 bg-white border-emerald-300">
            <SelectValue placeholder="Select Department" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Departments</SelectItem>
            {departments.map(d => (
              <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button 
          onClick={handleExportPDF}
          className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-lg hover:shadow-xl transition-all"
        >
          <Download className="w-4 h-4 mr-2" />
          Export PDF
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row gap-4 p-5 bg-white/80 backdrop-blur-sm rounded-2xl border-2 border-slate-200/50 shadow-lg">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input 
            placeholder="Search tasks or members..." 
            className="pl-9 bg-white"
            value={filters.search}
            onChange={(e) => setFilters(prev => ({ ...prev, search: e.target.value }))}
          />
        </div>
        
        <Select value={filters.member} onValueChange={(v) => setFilters(prev => ({ ...prev, member: v }))}>
          <SelectTrigger className="w-full lg:w-48 bg-white">
            <SelectValue placeholder="Member" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Members</SelectItem>
            <SelectItem value="unassigned">Unassigned</SelectItem>
            {users.map(u => (
              <SelectItem key={u.email} value={u.email}>{u.full_name || u.email}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filters.department} onValueChange={(v) => setFilters(prev => ({ ...prev, department: v }))}>
          <SelectTrigger className="w-full lg:w-48 bg-white">
            <SelectValue placeholder="Department" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Departments</SelectItem>
            {departments.map(d => (
              <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filters.status} onValueChange={(v) => setFilters(prev => ({ ...prev, status: v }))}>
          <SelectTrigger className="w-full lg:w-48 bg-white">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="todo">To Do</SelectItem>
            <SelectItem value="in_progress">In Progress</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
          </SelectContent>
        </Select>

        <Select value={filters.timeline} onValueChange={(v) => setFilters(prev => ({ ...prev, timeline: v }))}>
          <SelectTrigger className="w-full lg:w-48 bg-white">
            <SelectValue placeholder="Timeline" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Time</SelectItem>
            <SelectItem value="today">Today</SelectItem>
            <SelectItem value="this_week">This Week</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Task Table */}
      <div className="bg-white/80 backdrop-blur-sm rounded-2xl border-2 border-slate-200/50 shadow-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-gradient-to-r from-slate-50 to-indigo-50/50 border-b-2">
              <TableHead className="w-8"></TableHead>
              <TableHead className="w-[300px] font-bold text-slate-700">Task</TableHead>
              <TableHead className="font-bold text-slate-700">Parent Task</TableHead>
              <TableHead className="font-bold text-slate-700">Assignee</TableHead>
              <TableHead className="font-bold text-slate-700">Status</TableHead>
              <TableHead className="font-bold text-slate-700">Priority</TableHead>
              <TableHead className="font-bold text-slate-700">Sprint</TableHead>
              <TableHead className="font-bold text-slate-700">Due Date</TableHead>
              <TableHead className="text-right font-bold text-slate-700">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredTasks.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="h-24 text-center text-slate-500">
                  No tasks found matching the selected filters.
                </TableCell>
              </TableRow>
            ) : (
              filteredTasks.map(task => {
                const assignee = users.find(u => u.email === task.assignee_email);
                const sprint = sprints.find(s => s.id === task.sprint_id);
                const isOverdue = task.due_date && isPast(new Date(task.due_date)) && !isToday(new Date(task.due_date)) && task.status !== 'done';
                const parentTask = task.parent_task_id ? tasks.find(t => t.id === task.parent_task_id) : null;

                return (
                  <TableRow key={task.id} className="hover:bg-gradient-to-r hover:from-indigo-50/30 hover:to-purple-50/30 transition-all border-b border-slate-100">
                    <TableCell className="w-8">
                      {task.hasSubtasks && (
                        <button
                          onClick={() => toggleParentCollapse(task.id)}
                          className="text-slate-400 hover:text-slate-600"
                        >
                          {collapsedParents.has(task.id) ? (
                            <ChevronRight className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </TableCell>
                    <TableCell>
                      <div 
                        className="flex flex-col"
                        style={{ paddingLeft: `${task.level * 24}px` }}
                      >
                        <div className="flex items-center gap-2">
                          {task.isSubtask && (
                            <div className="w-4 h-px bg-slate-300"></div>
                          )}
                          <span className={cn(
                            "font-semibold text-slate-900 truncate max-w-[280px] group-hover:text-indigo-600 transition-colors",
                            task.isSubtask && "text-slate-700 text-sm"
                          )} title={task.title}>
                            {task.title}
                          </span>
                          {task.hasSubtasks && (
                            <Badge variant="outline" className="text-xs">
                              {task.subtasks.length}
                            </Badge>
                          )}
                        </div>
                        <span className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" />
                          Updated {format(new Date(task.updated_date || task.created_date), 'MMM d')}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {parentTask ? (
                        <Link to={createPageUrl(`TaskDetail?id=${parentTask.id}`)}>
                          <span className="text-sm text-indigo-600 hover:text-indigo-800 font-medium cursor-pointer truncate max-w-[200px] inline-block" title={parentTask.title}>
                            {parentTask.title}
                          </span>
                        </Link>
                      ) : (
                        <span className="text-slate-400 text-sm">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {assignee ? (
                        <div className="flex items-center gap-2">
                          <Avatar className="w-7 h-7 border-2 border-white shadow-sm">
                            <AvatarFallback className="text-xs bg-gradient-to-br from-indigo-500 to-purple-500 text-white font-semibold">
                              {getInitials(assignee.full_name)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-sm font-medium text-slate-700 truncate max-w-[120px]" title={assignee.full_name}>
                            {assignee.full_name || assignee.email.split('@')[0]}
                          </span>
                        </div>
                      ) : (
                        <span className="text-sm text-slate-400 italic font-medium">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge 
                        variant="secondary" 
                        className={cn(
                          "font-semibold shadow-sm",
                          task.status === 'done' && "bg-gradient-to-r from-emerald-100 to-green-100 text-emerald-700 border border-emerald-200",
                          task.status === 'in_progress' && "bg-gradient-to-r from-amber-100 to-orange-100 text-amber-700 border border-amber-200",
                          task.status === 'todo' && "bg-gradient-to-r from-blue-100 to-cyan-100 text-blue-700 border border-blue-200",
                          task.status === 'review' && "bg-gradient-to-r from-purple-100 to-pink-100 text-purple-700 border border-purple-200",
                          task.status === 'blocked' && "bg-gradient-to-r from-red-100 to-rose-100 text-red-700 border border-red-200"
                        )}
                      >
                        {statusConfig[task.status]?.label || task.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge 
                        variant="outline" 
                        className={cn(
                          "font-semibold shadow-sm border-0",
                          task.priority === 'critical' && "bg-gradient-to-r from-red-100 to-rose-100 text-red-700",
                          task.priority === 'high' && "bg-gradient-to-r from-orange-100 to-amber-100 text-orange-700",
                          task.priority === 'medium' && "bg-gradient-to-r from-blue-100 to-cyan-100 text-blue-700",
                          task.priority === 'low' && "bg-gradient-to-r from-slate-100 to-gray-100 text-slate-700"
                        )}
                      >
                        {priorityConfig[task.priority]?.label || task.priority}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {sprint ? (
                        <Badge variant="outline" className="font-medium text-purple-700 bg-gradient-to-r from-purple-50 to-pink-50 border-purple-200 shadow-sm">
                          {sprint.name}
                        </Badge>
                      ) : (
                        <span className="text-slate-400 text-sm font-medium">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {task.due_date ? (
                        <div className={cn(
                          "flex items-center gap-1.5 text-sm font-medium px-2.5 py-1 rounded-lg w-fit",
                          isOverdue ? "bg-gradient-to-r from-red-100 to-rose-100 text-red-700 border border-red-200" : 
                          isToday(new Date(task.due_date)) ? "bg-gradient-to-r from-blue-100 to-cyan-100 text-blue-700 border border-blue-200" :
                          "bg-slate-100 text-slate-600 border border-slate-200"
                        )}>
                          {isOverdue ? <Flame className="w-3.5 h-3.5" /> : <Calendar className="w-3.5 h-3.5" />}
                          {format(new Date(task.due_date), 'MMM d, yyyy')}
                        </div>
                      ) : (
                        <span className="text-slate-400 text-sm font-medium">-</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link to={createPageUrl(`TaskDetail?id=${task.id}`)}>
                        <Button variant="ghost" size="sm" className="h-8 px-3 font-medium text-slate-600 hover:text-white hover:bg-gradient-to-r hover:from-indigo-600 hover:to-purple-600 hover:shadow-lg transition-all">
                          View
                        </Button>
                      </Link>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}