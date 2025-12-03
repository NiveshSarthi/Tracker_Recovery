import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { format, isPast, isToday, isTomorrow, addDays } from 'date-fns';
import { cn } from '@/lib/utils';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import {
  Plus,
  LayoutGrid,
  List,
  Calendar as CalendarIcon,
  CheckCircle2,
  Circle,
  ArrowUpCircle,
  Clock,
  AlertCircle,
  MoreHorizontal,
  Trash2,
  Edit,
  Eye,
  GripVertical,
  Zap
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import TaskFilters from '@/components/tasks/TaskFilters';
import TaskCard from '@/components/tasks/TaskCard';
import TeamTasksView from '@/components/tasks/TeamTasksView';

const priorityConfig = {
  critical: { label: 'Critical', color: 'bg-red-100 text-red-700 border-red-200' },
  high: { label: 'High', color: 'bg-orange-100 text-orange-700 border-orange-200' },
  medium: { label: 'Medium', color: 'bg-blue-100 text-blue-700 border-blue-200' },
  low: { label: 'Low', color: 'bg-slate-100 text-slate-700 border-slate-200' },
};

const statusConfig = {
  backlog: { label: 'Backlog', icon: Circle, color: 'text-slate-400' },
  todo: { label: 'To Do', icon: Circle, color: 'text-blue-500' },
  in_progress: { label: 'In Progress', icon: ArrowUpCircle, color: 'text-amber-500' },
  review: { label: 'Review', icon: Clock, color: 'text-purple-500' },
  done: { label: 'Done', icon: CheckCircle2, color: 'text-emerald-500' },
  blocked: { label: 'Blocked', icon: AlertCircle, color: 'text-red-500' },
};

export default function MyTasks() {
  const [user, setUser] = useState(null);
  const [viewMode, setViewMode] = useState('list');
  const [activeTab, setActiveTab] = useState('all');
  const [filters, setFilters] = useState({
    search: '',
    status: 'all',
    priority: 'all',
    type: 'all',
  });

  const queryClient = useQueryClient();

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
      } catch (e) {
        console.log('User not logged in');
      }
    };
    fetchUser();
  }, []);

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['my-tasks'],
    queryFn: () => base44.entities.Task.list('-updated_date', 1000),
    enabled: !!user,
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.entities.User.list(),
  });

  const { data: sprints = [] } = useQuery({
    queryKey: ['all-sprints'],
    queryFn: () => base44.entities.Sprint.list(),
  });

  const updateTaskMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Task.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-tasks'] });
    },
  });

  const deleteTaskMutation = useMutation({
    mutationFn: (id) => base44.entities.Task.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-tasks'] });
    },
  });

  const updateTaskOrderMutation = useMutation({
    mutationFn: async ({ id, order }) => {
      await base44.entities.Task.update(id, { order });
    },
  });

  const handleDragEnd = async (result) => {
    if (!result.destination) return;
    
    const sourceIndex = result.source.index;
    const destIndex = result.destination.index;
    
    if (sourceIndex === destIndex) return;

    const reorderedTasks = Array.from(filteredTasks);
    const [movedTask] = reorderedTasks.splice(sourceIndex, 1);
    reorderedTasks.splice(destIndex, 0, movedTask);

    // Update order for affected tasks
    const updates = reorderedTasks.map((task, index) => ({
      id: task.id,
      order: index
    }));

    // Optimistically update cache
    queryClient.setQueryData(['my-tasks'], (oldTasks) => {
      if (!oldTasks) return oldTasks;
      const taskMap = new Map(updates.map(u => [u.id, u.order]));
      return oldTasks.map(t => taskMap.has(t.id) ? { ...t, order: taskMap.get(t.id) } : t);
    });

    // Update in background
    for (const update of updates) {
      updateTaskOrderMutation.mutate(update);
    }
  };

  // Filter tasks
  const myTasks = tasks.filter(t => t.assignee_email === user?.email);
  
  const sortedMyTasks = [...myTasks].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  
  const filteredTasks = sortedMyTasks.filter(task => {
    // Tab filter
    if (activeTab === 'today') {
      if (!task.due_date || !isToday(new Date(task.due_date))) return false;
    } else if (activeTab === 'tomorrow') {
      if (!task.due_date || !isTomorrow(new Date(task.due_date))) return false;
    } else if (activeTab === 'upcoming') {
      if (!task.due_date) return false;
      const date = new Date(task.due_date);
      const nextWeek = addDays(new Date(), 7);
      if (isPast(date) || date > nextWeek) return false;
    } else if (activeTab === 'overdue') {
      if (!task.due_date || task.status === 'done') return false;
      if (!isPast(new Date(task.due_date)) || isToday(new Date(task.due_date))) return false;
    }

    // Search filter
    if (filters.search) {
      const searchLower = filters.search.toLowerCase();
      if (!task.title.toLowerCase().includes(searchLower) &&
          !(task.description || '').toLowerCase().includes(searchLower)) {
        return false;
      }
    }

    // Status filter
    if (filters.status !== 'all' && task.status !== filters.status) return false;
    
    // Priority filter
    if (filters.priority !== 'all' && task.priority !== filters.priority) return false;
    
    // Type filter
    if (filters.type !== 'all' && task.task_type !== filters.type) return false;

    return true;
  });

  const handleStatusToggle = (task) => {
    const newStatus = task.status === 'done' ? 'todo' : 'done';
    updateTaskMutation.mutate({ id: task.id, data: { status: newStatus } });
  };

  const getDueDateLabel = (dateStr) => {
    if (!dateStr) return null;
    const date = new Date(dateStr);
    if (isToday(date)) return 'Today';
    if (isTomorrow(date)) return 'Tomorrow';
    if (isPast(date)) return 'Overdue';
    return format(date, 'MMM d');
  };

  if (isLoading) {
    return (
      <div className="p-6 lg:p-8 space-y-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-10 w-32" />
        </div>
        <Skeleton className="h-12 w-full" />
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Tasks</h1>
          <p className="text-slate-500 mt-1">{myTasks.length} tasks assigned to you</p>
        </div>
        <Link to={createPageUrl('NewTask')}>
          <Button className="bg-indigo-600 hover:bg-indigo-700">
            <Plus className="w-4 h-4 mr-2" />
            New Task
          </Button>
        </Link>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="flex flex-col sm:flex-row justify-between gap-4">
          <TabsList className="bg-slate-100">
            <TabsTrigger value="all" className="data-[state=active]:bg-white">
              All ({myTasks.length})
            </TabsTrigger>
            <TabsTrigger value="today" className="data-[state=active]:bg-white">
              Today ({myTasks.filter(t => t.due_date && isToday(new Date(t.due_date))).length})
            </TabsTrigger>
            <TabsTrigger value="tomorrow" className="data-[state=active]:bg-white">
              Tomorrow ({myTasks.filter(t => t.due_date && isTomorrow(new Date(t.due_date))).length})
            </TabsTrigger>
            <TabsTrigger value="upcoming" className="data-[state=active]:bg-white">
              Upcoming
            </TabsTrigger>
            <TabsTrigger value="overdue" className="data-[state=active]:bg-white text-red-600">
              Overdue ({myTasks.filter(t => t.due_date && t.status !== 'done' && isPast(new Date(t.due_date)) && !isToday(new Date(t.due_date))).length})
            </TabsTrigger>
            {user?.role === 'admin' && (
              <TabsTrigger value="team_tasks" className="data-[state=active]:bg-white text-indigo-600">
                View Members Task
              </TabsTrigger>
            )}
          </TabsList>

          <div className="flex gap-2">
            <Button
              variant={viewMode === 'list' ? 'secondary' : 'ghost'}
              size="icon"
              onClick={() => setViewMode('list')}
            >
              <List className="w-4 h-4" />
            </Button>
            <Button
              variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
              size="icon"
              onClick={() => setViewMode('grid')}
            >
              <LayoutGrid className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Content */}
        <TabsContent value="team_tasks" className="mt-6">
          <TeamTasksView />
        </TabsContent>

        <TabsContent value={activeTab} className="mt-0">
          {/* Filters (only for personal tabs) */}
          {activeTab !== 'team_tasks' && (
            <div className="mt-4">
              <TaskFilters filters={filters} onFilterChange={setFilters} users={users} />
            </div>
          )}

          {/* Task List (only for personal tabs) */}
          {activeTab !== 'team_tasks' && (
            <div className="mt-6">
              {filteredTasks.length === 0 ? (
            <div className="text-center py-16 bg-slate-50 rounded-2xl">
              <CheckCircle2 className="w-12 h-12 text-slate-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-slate-900 mb-2">No tasks found</h3>
              <p className="text-slate-500 mb-6">
                {activeTab === 'overdue' 
                  ? "Great job! You have no overdue tasks" 
                  : "Create a new task to get started"}
              </p>
              <Link to={createPageUrl('NewTask')}>
                <Button>
                  <Plus className="w-4 h-4 mr-2" />
                  Create Task
                </Button>
              </Link>
            </div>
          ) : viewMode === 'list' ? (
            <DragDropContext onDragEnd={handleDragEnd}>
              <Droppable droppableId="tasks">
                {(provided) => (
                  <div 
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100"
                  >
                    {filteredTasks.map((task, index) => {
                      const StatusIcon = statusConfig[task.status]?.icon || Circle;
                      const dueLabel = getDueDateLabel(task.due_date);
                      const isOverdue = task.due_date && isPast(new Date(task.due_date)) && !isToday(new Date(task.due_date)) && task.status !== 'done';
                      const taskSprint = sprints.find(s => s.id === task.sprint_id);

                      return (
                        <Draggable key={task.id} draggableId={task.id} index={index}>
                          {(provided, snapshot) => (
                            <div 
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              className={cn(
                                "flex items-center gap-4 p-4 hover:bg-slate-50 transition-colors group bg-white",
                                snapshot.isDragging && "shadow-lg rounded-lg border border-slate-200"
                              )}
                            >
                              <div 
                                {...provided.dragHandleProps}
                                className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600"
                              >
                                <GripVertical className="w-4 h-4" />
                              </div>

                              <Checkbox
                                checked={task.status === 'done'}
                                onCheckedChange={() => handleStatusToggle(task)}
                                className="flex-shrink-0"
                              />

                              <Link to={createPageUrl(`TaskDetail?id=${task.id}`)} className="flex-1 min-w-0">
                                <div className="flex items-center gap-3">
                                  <StatusIcon className={cn("w-4 h-4 flex-shrink-0", statusConfig[task.status]?.color)} />
                                  <span className={cn(
                                    "font-medium text-slate-900 truncate group-hover:text-indigo-600 transition-colors",
                                    task.status === 'done' && "line-through text-slate-500"
                                  )}>
                                    {task.title}
                                  </span>
                                </div>
                              </Link>

                              <div className="hidden md:flex items-center gap-3">
                                <Badge variant="outline" className={cn("text-xs", priorityConfig[task.priority]?.color)}>
                                  {task.priority}
                                </Badge>

                                {taskSprint && (
                                  <Badge variant="outline" className="text-xs border-slate-200 text-slate-500">
                                    <Zap className="w-3 h-3 mr-1" />
                                    {taskSprint.name}
                                  </Badge>
                                )}

                                {dueLabel && (
                                  <span className={cn(
                                    "text-xs flex items-center gap-1",
                                    isOverdue ? "text-red-600 font-medium" : "text-slate-500"
                                  )}>
                                    {isOverdue ? <AlertCircle className="w-3 h-3" /> : <CalendarIcon className="w-3 h-3" />}
                                    {dueLabel}
                                  </span>
                                )}
                              </div>

                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100">
                                    <MoreHorizontal className="w-4 h-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem asChild>
                                    <Link to={createPageUrl(`TaskDetail?id=${task.id}`)}>
                                      <Eye className="w-4 h-4 mr-2" />
                                      View
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem asChild>
                                    <Link to={createPageUrl(`EditTask?id=${task.id}`)}>
                                      <Edit className="w-4 h-4 mr-2" />
                                      Edit
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem 
                                    className="text-red-600"
                                    onClick={() => deleteTaskMutation.mutate(task.id)}
                                  >
                                    <Trash2 className="w-4 h-4 mr-2" />
                                    Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          )}
                        </Draggable>
                      );
                    })}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </DragDropContext>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredTasks.map((task) => (
                <TaskCard key={task.id} task={task} />
              ))}
            </div>
          )}
        </div>
        )}
        </TabsContent>
      </Tabs>
    </div>
  );
}