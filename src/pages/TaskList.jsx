import React, { useState, useEffect, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import {
  Search,
  Filter,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Settings2,
  X,
  ArrowUpDown,
  Pin,
  PinOff,
  GripVertical
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import TaskDetailModal from '@/components/calendar/TaskDetailModal';

const statusOptions = [
  { value: 'backlog', label: 'Backlog', color: 'bg-slate-100 text-slate-600' },
  { value: 'todo', label: 'To Do', color: 'bg-blue-100 text-blue-600' },
  { value: 'in_progress', label: 'In Progress', color: 'bg-amber-100 text-amber-600' },
  { value: 'review', label: 'Review', color: 'bg-purple-100 text-purple-600' },
  { value: 'done', label: 'Done', color: 'bg-emerald-100 text-emerald-600' },
  { value: 'blocked', label: 'Blocked', color: 'bg-red-100 text-red-600' },
];

const priorityOptions = [
  { value: 'critical', label: 'Critical', color: 'bg-red-100 text-red-700' },
  { value: 'high', label: 'High', color: 'bg-orange-100 text-orange-700' },
  { value: 'medium', label: 'Medium', color: 'bg-blue-100 text-blue-700' },
  { value: 'low', label: 'Low', color: 'bg-slate-100 text-slate-700' },
];

const typeOptions = [
  { value: 'epic', label: 'Epic' },
  { value: 'story', label: 'Story' },
  { value: 'task', label: 'Task' },
  { value: 'bug', label: 'Bug' },
  { value: 'feature', label: 'Feature' },
  { value: 'improvement', label: 'Improvement' },
  { value: 'subtask', label: 'Subtask' },
];

const defaultColumns = [
  { id: 'title', label: 'Title', pinned: true, visible: true, sortable: true },
  { id: 'status', label: 'Status', pinned: false, visible: true, sortable: true },
  { id: 'priority', label: 'Priority', pinned: false, visible: true, sortable: true },
  { id: 'task_type', label: 'Type', pinned: false, visible: true, sortable: true },
  { id: 'project', label: 'Project', pinned: false, visible: true, sortable: true },
  { id: 'parent_task', label: 'Parent Task', pinned: false, visible: true, sortable: true },
  { id: 'group', label: 'Group', pinned: false, visible: false, sortable: true },
  { id: 'assignee', label: 'Assigned To', pinned: false, visible: true, sortable: true },
  { id: 'start_date', label: 'Start Date', pinned: false, visible: false, sortable: true },
  { id: 'due_date', label: 'Due Date', pinned: false, visible: true, sortable: true },
  { id: 'progress', label: 'Progress', pinned: false, visible: true, sortable: true },
];

export default function TaskList() {
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    project: 'all',
    status: 'all',
    priority: 'all',
    type: 'all',
    group: 'all',
    sprint: 'all',
    assignee: 'all',
  });
  const [sortConfig, setSortConfig] = useState({ key: 'updated_date', direction: 'desc' });
  const [columns, setColumns] = useState(defaultColumns);
  const [selectedTask, setSelectedTask] = useState(null);
  const [collapsedParents, setCollapsedParents] = useState(new Set());

  const queryClient = useQueryClient();

  const { data: currentUser } = useQuery({
    queryKey: ['current-user-list'],
    queryFn: () => base44.auth.me(),
  });

  const { data: rawTasks = [], isLoading } = useQuery({
    queryKey: ['all-tasks'],
    queryFn: async () => {
      // Generate recurring instances
      await base44.functions.invoke('generateRecurringTaskInstances', {});
      
      const allTasks = await base44.entities.Task.list('-updated_date', 500);
      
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

  const tasks = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'admin') return rawTasks;
    return rawTasks.filter(t => 
      t.reporter_email === currentUser.email || 
      t.assignee_email === currentUser.email || 
      (t.assignees && t.assignees.includes(currentUser.email))
    );
  }, [rawTasks, currentUser]);

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => base44.entities.Project.list(),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.entities.User.list(),
  });

  const { data: taskGroups = [] } = useQuery({
    queryKey: ['all-task-groups'],
    queryFn: () => base44.entities.TaskGroup.list(),
  });

  const { data: sprints = [] } = useQuery({
    queryKey: ['all-sprints'],
    queryFn: () => base44.entities.Sprint.list(),
  });

  const updateTaskMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Task.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['all-tasks'] });
    },
  });

  const handleDragEnd = async (result) => {
    if (!result.destination) return;
    
    const sourceIndex = result.source.index;
    const destIndex = result.destination.index;
    
    if (sourceIndex === destIndex) return;

    const reorderedTasks = Array.from(sortedTasks);
    const [movedTask] = reorderedTasks.splice(sourceIndex, 1);
    reorderedTasks.splice(destIndex, 0, movedTask);

    // Update order for affected tasks
    const updates = reorderedTasks.map((task, index) => ({
      id: task.id,
      order: index
    }));

    // Optimistically update cache
    queryClient.setQueryData(['all-tasks'], (oldTasks) => {
      if (!oldTasks) return oldTasks;
      const taskMap = new Map(updates.map(u => [u.id, u.order]));
      return oldTasks.map(t => taskMap.has(t.id) ? { ...t, order: taskMap.get(t.id) } : t);
    });

    // Update in background
    for (const update of updates) {
      updateTaskMutation.mutate({ id: update.id, data: { order: update.order } });
    }
  };

  // Filter tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      if (search) {
        const searchLower = search.toLowerCase();
        if (!task.title.toLowerCase().includes(searchLower) &&
            !(task.description || '').toLowerCase().includes(searchLower)) {
          return false;
        }
      }
      if (filters.project !== 'all' && task.project_id !== filters.project) return false;
      if (filters.status !== 'all' && task.status !== filters.status) return false;
      if (filters.priority !== 'all' && task.priority !== filters.priority) return false;
      if (filters.type !== 'all' && task.task_type !== filters.type) return false;
      if (filters.group !== 'all') {
        if (filters.group === 'ungrouped' && task.group_id) return false;
        if (filters.group !== 'ungrouped' && task.group_id !== filters.group) return false;
      }
      if (filters.sprint !== 'all') {
        if (filters.sprint === 'no_sprint' && task.sprint_id) return false;
        if (filters.sprint !== 'no_sprint' && task.sprint_id !== filters.sprint) return false;
      }
      if (filters.assignee !== 'all') {
        if (filters.assignee === 'unassigned' && task.assignee_email) return false;
        if (filters.assignee !== 'unassigned' && task.assignee_email !== filters.assignee) return false;
      }
      return true;
    });
  }, [tasks, search, filters]);

  // Build task hierarchy
  const taskHierarchy = useMemo(() => {
    const parentTasks = filteredTasks.filter(t => !t.parent_task_id);
    const subtaskMap = new Map();

    filteredTasks.forEach(task => {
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
  }, [filteredTasks]);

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

  // Sort tasks
  const sortedTasks = useMemo(() => {
    const sorted = [...flattenedTasks];
    sorted.sort((a, b) => {
      let aVal, bVal;
      
      switch (sortConfig.key) {
        case 'title':
          aVal = a.title || '';
          bVal = b.title || '';
          break;
        case 'status':
          aVal = a.status || '';
          bVal = b.status || '';
          break;
        case 'priority':
          const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
          aVal = priorityOrder[a.priority] ?? 4;
          bVal = priorityOrder[b.priority] ?? 4;
          break;
        case 'task_type':
          aVal = a.task_type || '';
          bVal = b.task_type || '';
          break;
        case 'project':
          aVal = projects.find(p => p.id === a.project_id)?.name || '';
          bVal = projects.find(p => p.id === b.project_id)?.name || '';
          break;
        case 'parent_task':
          const aParent = tasks.find(t => t.id === a.parent_task_id);
          const bParent = tasks.find(t => t.id === b.parent_task_id);
          aVal = aParent?.title || 'zzz';
          bVal = bParent?.title || 'zzz';
          break;
        case 'assignee':
          aVal = a.assignee_email || 'zzz';
          bVal = b.assignee_email || 'zzz';
          break;
        case 'start_date':
        case 'due_date':
          aVal = a[sortConfig.key] || '9999';
          bVal = b[sortConfig.key] || '9999';
          break;
        case 'progress':
          aVal = a.progress || 0;
          bVal = b.progress || 0;
          break;
        default:
          aVal = a.updated_date || '';
          bVal = b.updated_date || '';
      }

      if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
    return sorted;
  }, [flattenedTasks, sortConfig, projects]);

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

  const handleSort = (key) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const toggleColumnVisibility = (columnId) => {
    setColumns(prev => prev.map(col => 
      col.id === columnId ? { ...col, visible: !col.visible } : col
    ));
  };

  const toggleColumnPin = (columnId) => {
    setColumns(prev => prev.map(col => 
      col.id === columnId ? { ...col, pinned: !col.pinned } : col
    ));
  };

  const getProjectName = (projectId) => {
    return projects.find(p => p.id === projectId)?.name || '-';
  };

  const getProjectColor = (projectId) => {
    return projects.find(p => p.id === projectId)?.color || '#6366F1';
  };

  const getGroupName = (groupId) => {
    return taskGroups.find(g => g.id === groupId)?.name || '-';
  };

  const visibleColumns = columns.filter(col => col.visible);
  const pinnedColumns = visibleColumns.filter(col => col.pinned);
  const unpinnedColumns = visibleColumns.filter(col => !col.pinned);

  const clearFilters = () => {
    setFilters({
      project: 'all',
      status: 'all',
      priority: 'all',
      type: 'all',
      group: 'all',
      sprint: 'all',
      assignee: 'all',
    });
  };

  const activeFilterCount = Object.values(filters).filter(v => v !== 'all').length;

  if (isLoading) {
    return (
      <div className="p-6 lg:p-8 space-y-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-6 lg:p-8 pb-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Task List</h1>
            <p className="text-slate-500">{sortedTasks.length} tasks</p>
          </div>
        </div>

        {/* Search and Filters Bar */}
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              placeholder="Search tasks..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <Button
            variant="outline"
            onClick={() => setShowFilters(!showFilters)}
            className={cn(showFilters && "bg-indigo-50 border-indigo-200")}
          >
            <Filter className="w-4 h-4 mr-2" />
            Filters
            {activeFilterCount > 0 && (
              <Badge className="ml-2 bg-indigo-600">{activeFilterCount}</Badge>
            )}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                <Settings2 className="w-4 h-4 mr-2" />
                Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>Toggle Columns</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {columns.map(col => (
                <DropdownMenuCheckboxItem
                  key={col.id}
                  checked={col.visible}
                  onCheckedChange={() => toggleColumnVisibility(col.id)}
                >
                  {col.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Filters Panel */}
        {showFilters && (
          <div className="flex flex-wrap gap-3 p-4 bg-slate-50 rounded-xl">
            <Select value={filters.project} onValueChange={(v) => setFilters(p => ({ ...p, project: v }))}>
              <SelectTrigger className="w-40 bg-white">
                <SelectValue placeholder="Project" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Projects</SelectItem>
                {projects.map(p => (
                  <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filters.status} onValueChange={(v) => setFilters(p => ({ ...p, status: v }))}>
              <SelectTrigger className="w-36 bg-white">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                {statusOptions.map(s => (
                  <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filters.priority} onValueChange={(v) => setFilters(p => ({ ...p, priority: v }))}>
              <SelectTrigger className="w-36 bg-white">
                <SelectValue placeholder="Priority" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Priority</SelectItem>
                {priorityOptions.map(p => (
                  <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filters.type} onValueChange={(v) => setFilters(p => ({ ...p, type: v }))}>
              <SelectTrigger className="w-36 bg-white">
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                {typeOptions.map(t => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filters.group} onValueChange={(v) => setFilters(p => ({ ...p, group: v }))}>
              <SelectTrigger className="w-36 bg-white">
                <SelectValue placeholder="Group" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Groups</SelectItem>
                <SelectItem value="ungrouped">Ungrouped</SelectItem>
                {taskGroups.map(g => (
                  <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filters.sprint} onValueChange={(v) => setFilters(p => ({ ...p, sprint: v }))}>
              <SelectTrigger className="w-36 bg-white">
                <SelectValue placeholder="Sprint" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sprints</SelectItem>
                <SelectItem value="no_sprint">No Sprint</SelectItem>
                {sprints.map(s => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filters.assignee} onValueChange={(v) => setFilters(p => ({ ...p, assignee: v }))}>
              <SelectTrigger className="w-40 bg-white">
                <SelectValue placeholder="Assignee" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Assignees</SelectItem>
                <SelectItem value="unassigned">Unassigned</SelectItem>
                {users.map(u => (
                  <SelectItem key={u.email} value={u.email}>{u.full_name || u.email}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {activeFilterCount > 0 && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="w-4 h-4 mr-1" />
                Clear
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Table */}
      <div className="flex-1 px-6 lg:px-8 pb-6 overflow-hidden">
        <div className="bg-white rounded-xl border border-slate-200 h-full flex flex-col overflow-hidden">
          <div className="overflow-auto flex-1">
            <table className="w-full">
              <thead className="bg-slate-50 sticky top-0 z-10">
                <tr>
                  <th className="px-2 py-3 w-8"></th>
                  <th className="px-2 py-3 w-8"></th>
                  {[...pinnedColumns, ...unpinnedColumns].map(col => (
                    <th
                      key={col.id}
                      className={cn(
                        "px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider border-b",
                        col.pinned && "bg-slate-100",
                        col.sortable && "cursor-pointer hover:bg-slate-100"
                      )}
                      onClick={() => col.sortable && handleSort(col.id)}
                    >
                      <div className="flex items-center gap-2">
                        {col.label}
                        {col.sortable && (
                          <span className="text-slate-400">
                            {sortConfig.key === col.id ? (
                              sortConfig.direction === 'asc' ? 
                                <ChevronUp className="w-4 h-4" /> : 
                                <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ArrowUpDown className="w-3 h-3" />
                            )}
                          </span>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                            <Button variant="ghost" size="icon" className="w-5 h-5 opacity-0 group-hover:opacity-100">
                              {col.pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent>
                            <DropdownMenuCheckboxItem
                              checked={col.pinned}
                              onCheckedChange={() => toggleColumnPin(col.id)}
                            >
                              {col.pinned ? 'Unpin Column' : 'Pin Column'}
                            </DropdownMenuCheckboxItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <DragDropContext onDragEnd={handleDragEnd}>
                <Droppable droppableId="task-list">
                  {(provided) => (
                    <tbody 
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className="divide-y divide-slate-100"
                    >
                      {sortedTasks.map((task, index) => (
                        <Draggable key={task.id} draggableId={task.id} index={index}>
                          {(provided, snapshot) => (
                            <tr 
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              className={cn(
                                "hover:bg-slate-50 cursor-pointer group bg-white",
                                snapshot.isDragging && "shadow-lg"
                              )}
                              onClick={() => setSelectedTask(task)}
                            >
                              <td className="px-2 py-3 w-8">
                                <div 
                                  {...provided.dragHandleProps}
                                  className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <GripVertical className="w-4 h-4" />
                                </div>
                              </td>
                              {task.hasSubtasks && (
                                <td className="px-2 py-3 w-8">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleParentCollapse(task.id);
                                    }}
                                    className="text-slate-400 hover:text-slate-600"
                                  >
                                    {collapsedParents.has(task.id) ? (
                                      <ChevronRight className="w-4 h-4" />
                                    ) : (
                                      <ChevronDown className="w-4 h-4" />
                                    )}
                                  </button>
                                </td>
                              )}
                              {!task.hasSubtasks && !task.isSubtask && (
                                <td className="px-2 py-3 w-8"></td>
                              )}
                              {[...pinnedColumns, ...unpinnedColumns].map(col => (
                                <td 
                                  key={col.id} 
                                  className={cn(
                                    "px-4 py-3 text-sm",
                                    col.pinned && "bg-slate-50 group-hover:bg-slate-100"
                                  )}
                                  onClick={(e) => {
                                    if (['status', 'priority', 'progress'].includes(col.id)) {
                                      e.stopPropagation();
                                    }
                                  }}
                                >
                        {col.id === 'title' && (
                          <div 
                            className="flex items-center gap-2"
                            style={{ paddingLeft: `${task.level * 24}px` }}
                          >
                            {task.isSubtask && (
                              <div className="flex items-center">
                                <div className="w-4 h-px bg-slate-300"></div>
                              </div>
                            )}
                            <span className={cn(
                              "font-medium text-slate-900",
                              task.status === 'done' && "line-through text-slate-500",
                              task.isSubtask && "text-slate-700 text-sm"
                            )}>
                              {task.title}
                            </span>
                            {task.hasSubtasks && (
                              <Badge variant="outline" className="text-xs">
                                {task.subtasks.length}
                              </Badge>
                            )}
                          </div>
                        )}

                        {col.id === 'status' && (
                          <Select 
                            value={task.status} 
                            onValueChange={(v) => updateTaskMutation.mutate({ id: task.id, data: { status: v } })}
                          >
                            <SelectTrigger className="w-32 h-8 text-xs">
                              <Badge className={cn("text-xs", statusOptions.find(s => s.value === task.status)?.color)}>
                                {statusOptions.find(s => s.value === task.status)?.label}
                              </Badge>
                            </SelectTrigger>
                            <SelectContent>
                              {statusOptions.map(s => (
                                <SelectItem key={s.value} value={s.value}>
                                  <Badge className={cn("text-xs", s.color)}>{s.label}</Badge>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}

                        {col.id === 'priority' && (
                          <Select 
                            value={task.priority} 
                            onValueChange={(v) => updateTaskMutation.mutate({ id: task.id, data: { priority: v } })}
                          >
                            <SelectTrigger className="w-28 h-8 text-xs">
                              <Badge className={cn("text-xs", priorityOptions.find(p => p.value === task.priority)?.color)}>
                                {priorityOptions.find(p => p.value === task.priority)?.label}
                              </Badge>
                            </SelectTrigger>
                            <SelectContent>
                              {priorityOptions.map(p => (
                                <SelectItem key={p.value} value={p.value}>
                                  <Badge className={cn("text-xs", p.color)}>{p.label}</Badge>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}

                        {col.id === 'task_type' && (
                          <Badge variant="outline" className="text-xs capitalize">
                            {task.task_type}
                          </Badge>
                        )}

                        {col.id === 'project' && (
                          <span 
                            className="text-xs font-medium px-2 py-1 rounded"
                            style={{ 
                              backgroundColor: `${getProjectColor(task.project_id)}20`,
                              color: getProjectColor(task.project_id)
                            }}
                          >
                            {getProjectName(task.project_id)}
                          </span>
                        )}

                        {col.id === 'parent_task' && (
                          <span className="text-slate-600 text-sm">
                            {task.parent_task_id ? (
                              <span className="text-indigo-600 font-medium">
                                {tasks.find(t => t.id === task.parent_task_id)?.title || '-'}
                              </span>
                            ) : (
                              '-'
                            )}
                          </span>
                        )}

                        {col.id === 'group' && (
                          <span className="text-slate-600">{getGroupName(task.group_id)}</span>
                        )}

                        {col.id === 'assignee' && (
                          <span className="text-slate-600">
                            {task.assignee_email ? task.assignee_email.split('@')[0] : '-'}
                          </span>
                        )}

                        {col.id === 'start_date' && (
                          <span className="text-slate-600">
                            {task.start_date ? format(new Date(task.start_date), 'MMM d, yyyy') : '-'}
                          </span>
                        )}

                        {col.id === 'due_date' && (
                          <span className="text-slate-600">
                            {task.due_date ? format(new Date(task.due_date), 'MMM d, yyyy') : '-'}
                          </span>
                        )}

                        {col.id === 'progress' && (
                          <Popover>
                            <PopoverTrigger asChild>
                              <div className="flex items-center gap-2 cursor-pointer">
                                <Progress value={task.progress || 0} className="w-20 h-2" />
                                <span className="text-xs text-slate-500">{task.progress || 0}%</span>
                              </div>
                            </PopoverTrigger>
                            <PopoverContent className="w-48">
                              <div className="space-y-2">
                                <div className="flex justify-between text-sm">
                                  <span>Progress</span>
                                  <span className="font-medium">{task.progress || 0}%</span>
                                </div>
                                <Slider
                                  value={[task.progress || 0]}
                                  max={100}
                                  step={5}
                                  onValueChange={(v) => updateTaskMutation.mutate({ id: task.id, data: { progress: v[0] } })}
                                />
                              </div>
                            </PopoverContent>
                          </Popover>
                        )}
                                </td>
                              ))}
                            </tr>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                    </tbody>
                  )}
                </Droppable>
              </DragDropContext>
            </table>

            {sortedTasks.length === 0 && (
              <div className="text-center py-16 text-slate-500">
                No tasks found
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Task Detail Modal */}
      <TaskDetailModal
        task={selectedTask}
        project={projects.find(p => p.id === selectedTask?.project_id)}
        onClose={() => setSelectedTask(null)}
      />
    </div>
  );
}