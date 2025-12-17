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
  Zap,
  Sparkles,
  TrendingUp,
  Target,
  Flame,
  Filter
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import TaskFilters from '@/components/tasks/TaskFilters';
import TaskCard from '@/components/tasks/TaskCard';
import AdvancedFilterPanel from '@/components/filters/AdvancedFilterPanel';
import FilterChips from '@/components/filters/FilterChips';
import { TASK_FILTERS } from '@/components/filters/filterConfigs';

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
  const [advancedFilters, setAdvancedFilters] = useState({});
  const [showAdvancedFilter, setShowAdvancedFilter] = useState(false);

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
    queryFn: async () => {
      // Generate recurring instances first
      await base44.functions.invoke('generateRecurringTaskInstances', {});
      
      // Fetch all tasks including new instances
      const allTasks = await base44.entities.Task.list('-updated_date', 1000);
      
      const today = format(new Date(), 'yyyy-MM-dd');
      
      // Filter: Keep non-recurring tasks AND only today's recurring instances
      return allTasks.filter(task => {
        // Hide master recurring tasks (they're templates)
        if (task.is_recurring && !task.is_recurring_instance) return false;
        
        // For recurring instances, only show today's or overdue incomplete ones
        if (task.is_recurring_instance) {
          if (task.status === 'done') return false; // Hide completed instances
          if (!task.instance_date) return true;
          
          const instanceDate = task.instance_date;
          // Show if instance is for today or overdue
          return instanceDate <= today;
        }
        
        return true;
      });
    },
    enabled: !!user,
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.entities.User.list('-created_date', 2000),
  });

  const { data: sprints = [] } = useQuery({
    queryKey: ['all-sprints'],
    queryFn: () => base44.entities.Sprint.list(),
  });

  const { data: savedFilters = [] } = useQuery({
    queryKey: ['saved-filters', 'tasks'],
    queryFn: () => base44.entities.SavedFilter.filter({ module: 'tasks' }),
    enabled: !!user,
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
  const myTasks = tasks.filter(t => {
    // Show if directly assigned
    if (t.assignee_email === user?.email) return true;
    // Show if assignees array includes user
    if (t.assignees && Array.isArray(t.assignees) && t.assignees.includes(user?.email)) return true;
    return false;
  });
  
  const sortedMyTasks = [...myTasks].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  
  const applyAdvancedFilters = (task) => {
    // Status filter
    if (advancedFilters.status?.length > 0 && !advancedFilters.status.includes(task.status)) {
      return false;
    }
    // Priority filter
    if (advancedFilters.priority?.length > 0 && !advancedFilters.priority.includes(task.priority)) {
      return false;
    }
    // Task type filter
    if (advancedFilters.task_type?.length > 0 && !advancedFilters.task_type.includes(task.task_type)) {
      return false;
    }
    // Assignees filter
    if (advancedFilters.assignees?.length > 0) {
      const taskAssignees = task.assignees || (task.assignee_email ? [task.assignee_email] : []);
      if (!advancedFilters.assignees.some(email => taskAssignees.includes(email))) {
        return false;
      }
    }
    // Created by filter
    if (advancedFilters.created_by?.length > 0 && !advancedFilters.created_by.includes(task.created_by)) {
      return false;
    }
    // Project filter
    if (advancedFilters.project_id && task.project_id !== advancedFilters.project_id) {
      return false;
    }
    // Recurring filter
    if (advancedFilters.is_recurring === 'true' && !task.is_recurring) {
      return false;
    }
    if (advancedFilters.is_recurring === 'false' && task.is_recurring) {
      return false;
    }
    // Date range filter
    if (advancedFilters.date_range) {
      const taskDate = task.due_date || task.created_date;
      if (!taskDate) return false;
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const taskDateObj = new Date(taskDate);
      taskDateObj.setHours(0, 0, 0, 0);
      
      switch (advancedFilters.date_range) {
        case 'today':
          if (taskDateObj.getTime() !== today.getTime()) return false;
          break;
        case 'yesterday':
          const yesterday = new Date(today);
          yesterday.setDate(yesterday.getDate() - 1);
          if (taskDateObj.getTime() !== yesterday.getTime()) return false;
          break;
        case 'tomorrow':
          const tomorrow = new Date(today);
          tomorrow.setDate(tomorrow.getDate() + 1);
          if (taskDateObj.getTime() !== tomorrow.getTime()) return false;
          break;
        case 'this_week':
          const weekStart = new Date(today);
          weekStart.setDate(today.getDate() - today.getDay());
          const weekEnd = new Date(weekStart);
          weekEnd.setDate(weekStart.getDate() + 6);
          if (taskDateObj < weekStart || taskDateObj > weekEnd) return false;
          break;
        case 'this_month':
          if (taskDateObj.getMonth() !== today.getMonth() || taskDateObj.getFullYear() !== today.getFullYear()) return false;
          break;
        case 'last_7_days':
          const last7 = new Date(today);
          last7.setDate(today.getDate() - 7);
          if (taskDateObj < last7 || taskDateObj > today) return false;
          break;
        case 'last_30_days':
          const last30 = new Date(today);
          last30.setDate(today.getDate() - 30);
          if (taskDateObj < last30 || taskDateObj > today) return false;
          break;
      }
    }
    return true;
  };
  
  const filteredTasks = sortedMyTasks.filter(task => {
    // Apply advanced filters first
    if (!applyAdvancedFilters(task)) return false;
    // Tab filter
    if (activeTab === 'all') {
      // Exclude closed (done) tasks from 'all' tab
      if (task.status === 'done') return false;
    } else if (activeTab === 'today') {
      if (!task.due_date || !isToday(new Date(task.due_date)) || task.status === 'done') return false;
    } else if (activeTab === 'tomorrow') {
      if (!task.due_date || !isTomorrow(new Date(task.due_date)) || task.status === 'done') return false;
    } else if (activeTab === 'upcoming') {
      if (!task.due_date || task.status === 'done') return false;
      const date = new Date(task.due_date);
      const nextWeek = addDays(new Date(), 7);
      if (isPast(date) || date > nextWeek) return false;
    } else if (activeTab === 'overdue') {
      if (!task.due_date || task.status === 'done') return false;
      if (!isPast(new Date(task.due_date)) || isToday(new Date(task.due_date))) return false;
    } else if (activeTab === 'closed') {
      // Only show closed (done) tasks
      if (task.status !== 'done') return false;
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

  const handleSaveFilter = async (filterData) => {
    await base44.entities.SavedFilter.create({
      ...filterData,
      created_by: user?.email,
      is_global: user?.role === 'admin'
    });
    queryClient.invalidateQueries({ queryKey: ['saved-filters'] });
  };

  const handleLoadFilter = (savedFilter) => {
    setAdvancedFilters(savedFilter.filters);
  };

  const handleDeleteFilter = async (filterId) => {
    await base44.entities.SavedFilter.delete(filterId);
    queryClient.invalidateQueries({ queryKey: ['saved-filters'] });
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

  const handleStatusToggle = async (task) => {
    const newStatus = task.status === 'done' ? 'todo' : 'done';
    
    // Handle recurring task completion
    if (task.is_recurring_instance && newStatus === 'done') {
      const today = format(new Date(), 'yyyy-MM-dd');
      // Log completion
      await base44.entities.RecurringTaskCompletion.create({
        recurring_task_id: task.parent_recurring_task_id,
        completion_date: task.instance_date || today,
        completed_by: user?.email
      });
    }
    
    updateTaskMutation.mutate({ id: task.id, data: { status: newStatus, progress: newStatus === 'done' ? 100 : task.progress } });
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

  const todayTasks = myTasks.filter(t => t.due_date && isToday(new Date(t.due_date)) && t.status !== 'done');
  const tomorrowTasks = myTasks.filter(t => t.due_date && isTomorrow(new Date(t.due_date)) && t.status !== 'done');
  const upcomingTasks = myTasks.filter(t => {
    if (!t.due_date || t.status === 'done') return false;
    const date = new Date(t.due_date);
    const nextWeek = addDays(new Date(), 7);
    return !isPast(date) && date > new Date() && date <= nextWeek && !isToday(date) && !isTomorrow(date);
  });
  const overdueTasks = myTasks.filter(t => t.due_date && t.status !== 'done' && isPast(new Date(t.due_date)) && !isToday(new Date(t.due_date)));
  const completedTasks = myTasks.filter(t => t.status === 'done');
  const inProgressTasks = myTasks.filter(t => t.status === 'in_progress');
  const activeTasks = myTasks.filter(t => t.status !== 'done');
  const completionRate = myTasks.length > 0 ? Math.round((completedTasks.length / myTasks.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/30 p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-4xl font-bold bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 bg-clip-text text-transparent flex items-center gap-3">
            <Sparkles className="w-10 h-10 text-indigo-600" />
            My Tasks
          </h1>
          <p className="text-slate-600 mt-2 flex items-center gap-2">
            <Target className="w-4 h-4 text-purple-500" />
            {myTasks.length} tasks assigned • {completionRate}% complete
          </p>
        </div>
        <Link to={createPageUrl('NewTask')}>
          <Button className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 shadow-lg hover:shadow-xl transition-all">
            <Plus className="w-4 h-4 mr-2" />
            New Task
          </Button>
        </Link>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="relative overflow-hidden bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl p-5 shadow-lg hover:shadow-xl transition-all group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-full -mr-12 -mt-12 group-hover:scale-110 transition-transform" />
          <div className="relative">
            <div className="flex items-center justify-between mb-2">
              <span className="text-blue-100 text-sm font-medium">Today</span>
              <CalendarIcon className="w-5 h-5 text-blue-200" />
            </div>
            <p className="text-3xl font-bold text-white">{todayTasks.length}</p>
            <p className="text-xs text-blue-100 mt-1">Due today</p>
          </div>
        </div>

        <div className="relative overflow-hidden bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl p-5 shadow-lg hover:shadow-xl transition-all group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-full -mr-12 -mt-12 group-hover:scale-110 transition-transform" />
          <div className="relative">
            <div className="flex items-center justify-between mb-2">
              <span className="text-orange-100 text-sm font-medium">In Progress</span>
              <ArrowUpCircle className="w-5 h-5 text-orange-200" />
            </div>
            <p className="text-3xl font-bold text-white">{inProgressTasks.length}</p>
            <p className="text-xs text-orange-100 mt-1">Active tasks</p>
          </div>
        </div>

        <div className="relative overflow-hidden bg-gradient-to-br from-emerald-500 to-green-600 rounded-2xl p-5 shadow-lg hover:shadow-xl transition-all group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-full -mr-12 -mt-12 group-hover:scale-110 transition-transform" />
          <div className="relative">
            <div className="flex items-center justify-between mb-2">
              <span className="text-green-100 text-sm font-medium">Completed</span>
              <CheckCircle2 className="w-5 h-5 text-green-200" />
            </div>
            <p className="text-3xl font-bold text-white">{completedTasks.length}</p>
            <p className="text-xs text-green-100 mt-1">{completionRate}% done</p>
          </div>
        </div>

        <div className="relative overflow-hidden bg-gradient-to-br from-red-500 to-rose-600 rounded-2xl p-5 shadow-lg hover:shadow-xl transition-all group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-full -mr-12 -mt-12 group-hover:scale-110 transition-transform" />
          <div className="relative">
            <div className="flex items-center justify-between mb-2">
              <span className="text-red-100 text-sm font-medium">Overdue</span>
              <Flame className="w-5 h-5 text-red-200" />
            </div>
            <p className="text-3xl font-bold text-white">{overdueTasks.length}</p>
            <p className="text-xs text-red-100 mt-1">Needs attention</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="flex flex-col sm:flex-row justify-between gap-4">
          <TabsList className="bg-white/80 backdrop-blur-sm border-2 border-slate-200/50 shadow-lg p-1.5">
            <TabsTrigger 
              value="all" 
              className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-500 data-[state=active]:to-purple-500 data-[state=active]:text-white data-[state=active]:shadow-md transition-all"
            >
              All ({activeTasks.length})
            </TabsTrigger>
            <TabsTrigger 
              value="today" 
              className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-blue-500 data-[state=active]:to-cyan-500 data-[state=active]:text-white data-[state=active]:shadow-md transition-all"
            >
              Today ({todayTasks.length})
            </TabsTrigger>
            <TabsTrigger 
              value="tomorrow" 
              className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-500 data-[state=active]:to-teal-500 data-[state=active]:text-white data-[state=active]:shadow-md transition-all"
            >
              Tomorrow ({tomorrowTasks.length})
            </TabsTrigger>
            <TabsTrigger 
              value="upcoming" 
              className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-amber-500 data-[state=active]:to-orange-500 data-[state=active]:text-white data-[state=active]:shadow-md transition-all"
            >
              Upcoming ({upcomingTasks.length})
            </TabsTrigger>
            <TabsTrigger 
              value="overdue" 
              className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-red-500 data-[state=active]:to-rose-600 data-[state=active]:text-white data-[state=active]:shadow-md transition-all"
            >
              <Flame className="w-3 h-3 mr-1" />
              Overdue ({overdueTasks.length})
            </TabsTrigger>
            <TabsTrigger 
              value="closed" 
              className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-slate-500 data-[state=active]:to-gray-600 data-[state=active]:text-white data-[state=active]:shadow-md transition-all"
            >
              <CheckCircle2 className="w-3 h-3 mr-1" />
              Closed ({completedTasks.length})
            </TabsTrigger>
          </TabsList>

          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setShowAdvancedFilter(true)}
              className="gap-2"
            >
              <Filter className="w-4 h-4" />
              Advanced Filters
            </Button>
            <Button
              variant={viewMode === 'list' ? 'default' : 'outline'}
              size="icon"
              onClick={() => setViewMode('list')}
              className={viewMode === 'list' ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg' : ''}
            >
              <List className="w-4 h-4" />
            </Button>
            <Button
              variant={viewMode === 'grid' ? 'default' : 'outline'}
              size="icon"
              onClick={() => setViewMode('grid')}
              className={viewMode === 'grid' ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg' : ''}
            >
              <LayoutGrid className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Content */}
        <TabsContent value={activeTab} className="mt-0">
          {/* Filter Chips */}
          {Object.keys(advancedFilters).length > 0 && (
            <div className="mt-4">
              <FilterChips
                filters={advancedFilters}
                onRemoveFilter={handleRemoveFilter}
                onClearAll={handleClearAllFilters}
                moduleConfig={TASK_FILTERS}
              />
            </div>
          )}

          {/* Filters */}
          <div className="mt-4">
            <TaskFilters filters={filters} onFilterChange={setFilters} users={users} />
          </div>

          {/* Task List */}
          <div className="mt-6">
            {filteredTasks.length === 0 ? (
            <div className="text-center py-16 bg-gradient-to-br from-white to-slate-50 rounded-2xl border-2 border-slate-200/50 shadow-lg">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-gradient-to-br from-emerald-100 to-green-100 mb-4">
                <CheckCircle2 className="w-10 h-10 text-emerald-600" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">
                {activeTab === 'overdue' ? '🎉 All Caught Up!' : 'No tasks found'}
              </h3>
              <p className="text-slate-600 mb-6 max-w-md mx-auto">
                {activeTab === 'overdue' 
                  ? "Excellent work! You have no overdue tasks. Keep up the great momentum!" 
                  : "Create a new task to get started on your goals"}
              </p>
              <Link to={createPageUrl('NewTask')}>
                <Button className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 shadow-lg">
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
                  className="bg-white/80 backdrop-blur-sm rounded-2xl border-2 border-slate-200/50 divide-y divide-slate-100/50 shadow-lg overflow-hidden"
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
                                "flex items-center gap-4 p-4 hover:bg-gradient-to-r hover:from-indigo-50/50 hover:to-purple-50/50 transition-all group bg-white/50",
                                snapshot.isDragging && "shadow-2xl rounded-xl border-2 border-indigo-300 bg-white scale-105"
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
                                  <div className="relative">
                                    <StatusIcon className={cn("w-5 h-5 flex-shrink-0", statusConfig[task.status]?.color)} />
                                    {task.status === 'in_progress' && (
                                      <span className="absolute -top-1 -right-1 w-2 h-2 bg-amber-500 rounded-full animate-pulse" />
                                    )}
                                  </div>
                                  <span className={cn(
                                    "font-semibold text-slate-900 truncate group-hover:text-transparent group-hover:bg-gradient-to-r group-hover:from-indigo-600 group-hover:to-purple-600 group-hover:bg-clip-text transition-all",
                                    task.status === 'done' && "line-through text-slate-500"
                                  )}>
                                    {task.title}
                                  </span>
                                </div>
                              </Link>

                              <div className="hidden md:flex items-center gap-3">
                                <Badge 
                                  variant="outline" 
                                  className={cn(
                                    "text-xs font-semibold shadow-sm",
                                    task.priority === 'critical' && "border-red-300 bg-gradient-to-r from-red-50 to-rose-50 text-red-700",
                                    task.priority === 'high' && "border-orange-300 bg-gradient-to-r from-orange-50 to-amber-50 text-orange-700",
                                    task.priority === 'medium' && "border-blue-300 bg-gradient-to-r from-blue-50 to-cyan-50 text-blue-700",
                                    task.priority === 'low' && "border-slate-300 bg-gradient-to-r from-slate-50 to-gray-50 text-slate-700"
                                  )}
                                >
                                  {task.priority}
                                </Badge>

                                {taskSprint && (
                                  <Badge variant="outline" className="text-xs border-purple-200 bg-gradient-to-r from-purple-50 to-pink-50 text-purple-700 font-medium shadow-sm">
                                    <Zap className="w-3 h-3 mr-1" />
                                    {taskSprint.name}
                                  </Badge>
                                )}

                                {dueLabel && (
                                  <div className={cn(
                                    "text-xs flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium shadow-sm",
                                    isOverdue ? "bg-gradient-to-r from-red-100 to-rose-100 text-red-700 border border-red-200" : 
                                    dueLabel === 'Today' ? "bg-gradient-to-r from-blue-100 to-cyan-100 text-blue-700 border border-blue-200" :
                                    "bg-slate-100 text-slate-600 border border-slate-200"
                                  )}>
                                    {isOverdue ? <Flame className="w-3.5 h-3.5" /> : <CalendarIcon className="w-3.5 h-3.5" />}
                                    {dueLabel}
                                  </div>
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
        </TabsContent>
      </Tabs>

      {/* Advanced Filter Panel */}
      <AdvancedFilterPanel
        isOpen={showAdvancedFilter}
        onClose={() => setShowAdvancedFilter(false)}
        filters={advancedFilters}
        onApplyFilters={setAdvancedFilters}
        moduleConfig={TASK_FILTERS}
        savedFilters={savedFilters}
        onSaveFilter={handleSaveFilter}
        onLoadFilter={handleLoadFilter}
        onDeleteFilter={handleDeleteFilter}
      />
    </div>
  );
}