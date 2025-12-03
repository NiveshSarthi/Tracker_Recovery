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
import { Search, Calendar, AlertCircle, ArrowUpCircle, CheckCircle2, Circle, Clock } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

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
    queryFn: () => base44.entities.Task.list('-updated_date', 1000),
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

  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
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
  }, [tasks, filters, users]);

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
      {/* Filters */}
      <div className="flex flex-col lg:flex-row gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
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
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[300px]">Task</TableHead>
              <TableHead>Assignee</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Sprint</TableHead>
              <TableHead>Due Date</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredTasks.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center text-slate-500">
                  No tasks found matching the selected filters.
                </TableCell>
              </TableRow>
            ) : (
              filteredTasks.map(task => {
                const assignee = users.find(u => u.email === task.assignee_email);
                const sprint = sprints.find(s => s.id === task.sprint_id);
                const isOverdue = task.due_date && isPast(new Date(task.due_date)) && !isToday(new Date(task.due_date)) && task.status !== 'done';

                return (
                  <TableRow key={task.id} className="hover:bg-slate-50">
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium text-slate-900 truncate max-w-[280px]" title={task.title}>
                          {task.title}
                        </span>
                        <span className="text-xs text-slate-500">
                          Updated {format(new Date(task.updated_date || task.created_date), 'MMM d')}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {assignee ? (
                        <div className="flex items-center gap-2">
                          <Avatar className="w-6 h-6">
                            <AvatarFallback className="text-[10px] bg-indigo-50 text-indigo-600">
                              {getInitials(assignee.full_name)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-sm text-slate-700 truncate max-w-[120px]" title={assignee.full_name}>
                            {assignee.full_name || assignee.email.split('@')[0]}
                          </span>
                        </div>
                      ) : (
                        <span className="text-sm text-slate-400 italic">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className={cn("font-normal", statusConfig[task.status]?.bg, statusConfig[task.status]?.color)}>
                        {statusConfig[task.status]?.label || task.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={cn("font-normal border-0", priorityConfig[task.priority]?.bg, priorityConfig[task.priority]?.color)}>
                        {priorityConfig[task.priority]?.label || task.priority}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {sprint ? (
                        <Badge variant="outline" className="font-normal text-slate-600">
                          {sprint.name}
                        </Badge>
                      ) : (
                        <span className="text-slate-400 text-sm">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {task.due_date ? (
                        <div className={cn("flex items-center gap-1 text-sm", isOverdue ? "text-red-600 font-medium" : "text-slate-600")}>
                          {isOverdue && <AlertCircle className="w-3 h-3" />}
                          {format(new Date(task.due_date), 'MMM d, yyyy')}
                        </div>
                      ) : (
                        <span className="text-slate-400 text-sm">-</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link to={createPageUrl(`TaskDetail?id=${task.id}`)}>
                        <Button variant="ghost" size="sm" className="h-8 px-2 text-slate-500 hover:text-indigo-600">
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