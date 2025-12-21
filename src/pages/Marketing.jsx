import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
  Plus, 
  LayoutGrid, 
  List as ListIcon, 
  Search, 
  Filter,
  Video,
  AlertTriangle,
  Calendar as CalendarIcon,
  BarChart3,
  Target,
  TrendingUp
} from 'lucide-react';
import MarketingKanban from '@/components/marketing/MarketingKanban';
import MarketingList from '@/components/marketing/MarketingList';
import MarketingCalendar from '@/components/marketing/MarketingCalendar';
import MarketingStats from '@/components/marketing/MarketingStats';
import MarketingTaskModal from '@/components/marketing/MarketingTaskModal';
import MarketingKPIManager from '@/components/marketing/MarketingKPIManager';
import MarketingDailyLogger from '@/components/marketing/MarketingDailyLogger';
import MarketingKPIDashboard from '@/components/marketing/MarketingKPIDashboard';
import AdvancedFilterPanel from '@/components/filters/AdvancedFilterPanel';
import FilterChips from '@/components/filters/FilterChips';
import { MARKETING_FILTERS } from '@/components/filters/filterConfigs';

export default function MarketingPage() {
  const [viewMode, setViewMode] = useState('kanban');
  const [activeTab, setActiveTab] = useState('workflow');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [user, setUser] = useState(null);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [advancedFilters, setAdvancedFilters] = useState({});
  const [showAdvancedFilter, setShowAdvancedFilter] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');

  // Auth Check
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const currentUser = await base44.auth.me();
        setUser(currentUser);
        
        // Check if admin or marketing department
        if (currentUser.role === 'admin') {
          setIsAuthorized(true);
        } else {
          // Fetch departments to check if user's department is Marketing
          const departments = await base44.entities.Department.list();
          const marketingDept = departments.find(d => d.name.toLowerCase().includes('marketing'));
          if (marketingDept && currentUser.department_id === marketingDept.id) {
            setIsAuthorized(true);
          }
        }
      } catch (error) {
        console.error("Auth check failed", error);
      } finally {
        setIsLoadingAuth(false);
      }
    };
    checkAuth();
  }, []);

  const { data: tasks = [], refetch } = useQuery({
    queryKey: ['marketing-tasks'],
    queryFn: () => base44.entities.MarketingTask.list('-updated_date', 100),
    enabled: isAuthorized
  });

  // Send notifications for overdue/due tasks
  useEffect(() => {
    if (isAuthorized && user) {
      base44.functions.invoke('notifyMarketingTasksDue', {}).catch(err => {
        console.error('Failed to send task notifications:', err);
      });
    }
  }, [isAuthorized, user]);

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => base44.entities.Department.list('name'),
    enabled: isAuthorized,
  });

  const { data: usersFromEntity = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.entities.User.list('-created_date', 2000),
    enabled: isAuthorized,
  });

  const { data: invitations = [] } = useQuery({
    queryKey: ['user-invitations'],
    queryFn: () => base44.entities.UserInvitation.filter({ status: 'accepted' }, '-created_date', 500),
    enabled: isAuthorized,
  });

  const { data: savedFilters = [] } = useQuery({
    queryKey: ['saved-filters', 'marketing'],
    queryFn: () => base44.entities.SavedFilter.filter({ module: 'marketing' }),
    enabled: !!user,
  });

  const allUsers = [
    ...usersFromEntity,
    ...invitations
      .filter(inv => !usersFromEntity.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
      .map(inv => ({
        id: inv.id,
        email: inv.email,
        full_name: inv.full_name || inv.email?.split('@')[0],
        department_id: inv.department_id,
      }))
  ];

  const marketingDeptIds = departments.filter(d => d.name?.toLowerCase().includes('marketing')).map(d => d.id);
  const marketingUsers = allUsers.filter(u => u.department_id && marketingDeptIds.includes(u.department_id));
  
  // Get unique assignees who have marketing tasks
  const assignedUserEmails = [...new Set(tasks.map(t => t.assignee_email).filter(Boolean))];
  const assignedUsers = allUsers.filter(u => assignedUserEmails.includes(u.email));

  // Get unique tags from all tasks
  const allTags = React.useMemo(() => {
    const tagSet = new Set();
    tasks.forEach(task => {
      if (task.tags && Array.isArray(task.tags)) {
        task.tags.forEach(tag => tagSet.add(tag));
      }
    });
    return Array.from(tagSet).sort();
  }, [tasks]);

  const applyAdvancedFilters = (task) => {
    // Status filter
    if (advancedFilters.status?.length > 0 && !advancedFilters.status.includes(task.status)) {
      return false;
    }
    // Task type filter
    if (advancedFilters.task_type?.length > 0 && !advancedFilters.task_type.includes(task.task_type)) {
      return false;
    }
    // Assignee filter
    if (advancedFilters.assignee_email?.length > 0 && !advancedFilters.assignee_email.includes(task.assignee_email)) {
      return false;
    }
    // Reviewer filter
    if (advancedFilters.reviewer_email?.length > 0 && !advancedFilters.reviewer_email.includes(task.reviewer_email)) {
      return false;
    }
    // Platforms filter
    if (advancedFilters.platforms?.length > 0) {
      if (!task.platforms || !advancedFilters.platforms.some(platform => task.platforms.includes(platform))) {
        return false;
      }
    }
    // Tags filter
    if (advancedFilters.tags?.length > 0) {
      if (!task.tags || !advancedFilters.tags.some(tag => task.tags.includes(tag))) {
        return false;
      }
    }
    return true;
  };

  const filteredTasks = tasks.filter(task => {
    // Apply advanced filters first
    if (!applyAdvancedFilters(task)) return false;

    // Status filter
    if (statusFilter !== 'all' && task.status !== statusFilter) return false;

    // Assignee filter
    if (assigneeFilter !== 'all' && task.assignee_email !== assigneeFilter) return false;

    // Department filter (filter users by department, then check if task assignee is in that department)
    if (departmentFilter !== 'all') {
      const taskAssignee = allUsers.find(u => u.email === task.assignee_email);
      if (!taskAssignee || taskAssignee.department_id !== departmentFilter) return false;
    }

    // Tag filter
    if (tagFilter !== 'all') {
      if (!task.tags || !task.tags.includes(tagFilter)) return false;
    }

    // Search filter
    return task.campaign_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
           task.description?.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const handleSaveFilter = async (filterData) => {
    await base44.entities.SavedFilter.create({
      ...filterData,
      created_by: user?.email,
      is_global: user?.role === 'admin'
    });
  };

  const handleLoadFilter = (savedFilter) => {
    setAdvancedFilters(savedFilter.filters);
  };

  const handleDeleteFilter = async (filterId) => {
    await base44.entities.SavedFilter.delete(filterId);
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

  // Check URL for task creation from TaskDetail
  const urlParams = new URLSearchParams(window.location.search);
  const createFromTaskId = urlParams.get('createFromTask');

  const { data: sourceTask } = useQuery({
    queryKey: ['source-task', createFromTaskId],
    queryFn: async () => {
      const tasks = await base44.entities.Task.filter({ id: createFromTaskId });
      return tasks[0];
    },
    enabled: !!createFromTaskId && isAuthorized,
  });

  // Auto-open modal when createFromTask param exists
  useEffect(() => {
    if (createFromTaskId && sourceTask && user && isAuthorized && !isModalOpen) {
      console.log('✅ Opening marketing modal from task:', sourceTask.title);
      setSelectedTask({ 
        campaign_name: sourceTask.title,
        description: sourceTask.description || '',
        related_task_id: sourceTask.id,
        assignee_email: user.email,
        status: 'editing',
        task_type: 'video',
        version: 1,
        platforms: [],
        tags: [],
        files: { video: '', thumbnail: '', script: '', license: '' },
        metrics: { views: 0, likes: 0, ctr: 0 }
      });
      setIsModalOpen(true);
    }
  }, [createFromTaskId, sourceTask, user, isAuthorized, isModalOpen]);

  const handleCreateTask = () => {
    setSelectedTask(null);
    setIsModalOpen(true);
  };

  const handleEditTask = (task) => {
    setSelectedTask(task);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedTask(null);
    refetch();
    // Clear URL params after a brief delay to prevent re-opening
    if (createFromTaskId) {
      setTimeout(() => {
        const url = new URL(window.location.href);
        url.searchParams.delete('createFromTask');
        window.history.replaceState({}, '', url.pathname + url.search);
      }, 100);
    }
  };

  if (isLoadingAuth) return <div className="flex items-center justify-center h-screen">Loading...</div>;

  if (!isAuthorized) {
    return (
      <div className="flex flex-col items-center justify-center h-[80vh] text-center p-8">
        <div className="bg-red-50 p-4 rounded-full mb-4">
          <AlertTriangle className="w-12 h-12 text-red-500" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 mb-2">Access Restricted</h1>
        <p className="text-slate-500 max-w-md">
          This module is restricted to the Marketing Department and Administrators only. 
          Please contact your administrator if you believe you should have access.
        </p>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 max-w-[1800px] mx-auto h-[calc(100vh-64px)] flex flex-col bg-gradient-to-br from-slate-50 via-white to-indigo-50/30">
      {/* Enhanced Header with Gradient Background */}
      <div className="relative mb-8">
        <div className="absolute inset-0 bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-pink-500/10 rounded-3xl blur-3xl -z-10" />
        <div className="bg-white/80 backdrop-blur-xl rounded-2xl shadow-lg border border-white/20 p-6">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
                  <Video className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl font-bold bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 bg-clip-text text-transparent">
                    Marketing Hub
                  </h1>
                  <p className="text-sm text-slate-600 mt-0.5">Content creation • Performance tracking • Team collaboration</p>
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-3 w-full lg:w-auto">
              {activeTab === 'workflow' && (
                <>
                  <div className="relative flex-1 lg:w-80 group">
                    <Search className="absolute left-3 top-3 h-5 w-5 text-slate-400 group-hover:text-indigo-500 transition-colors" />
                    <Input 
                      placeholder="Search campaigns, videos, content..." 
                      className="pl-10 h-11 bg-white/90 backdrop-blur-sm border-slate-200 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-200 rounded-xl shadow-sm transition-all"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  <Button 
                    variant="outline" 
                    onClick={() => setShowAdvancedFilter(true)}
                    className="h-11 px-4 border-slate-200 hover:bg-slate-50"
                  >
                    <Filter className="w-4 h-4 mr-2" />
                    Filters
                  </Button>
                  
                  <div className="flex items-center bg-white/90 backdrop-blur-sm rounded-xl border border-slate-200 p-1 shadow-sm">
                    <Button 
                      variant={viewMode === 'kanban' ? 'default' : 'ghost'} 
                      size="sm" 
                      onClick={() => setViewMode('kanban')}
                      className={`h-9 px-3 rounded-lg transition-all ${viewMode === 'kanban' ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md' : 'hover:bg-slate-100'}`}
                    >
                      <LayoutGrid className="w-4 h-4 mr-1.5" /> Board
                    </Button>
                    <Button 
                      variant={viewMode === 'list' ? 'default' : 'ghost'} 
                      size="sm" 
                      onClick={() => setViewMode('list')}
                      className={`h-9 px-3 rounded-lg transition-all ${viewMode === 'list' ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md' : 'hover:bg-slate-100'}`}
                    >
                      <ListIcon className="w-4 h-4 mr-1.5" /> List
                    </Button>
                    <Button 
                      variant={viewMode === 'calendar' ? 'default' : 'ghost'} 
                      size="sm" 
                      onClick={() => setViewMode('calendar')}
                      className={`h-9 px-3 rounded-lg transition-all ${viewMode === 'calendar' ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md' : 'hover:bg-slate-100'}`}
                    >
                      <CalendarIcon className="w-4 h-4 mr-1.5" /> Calendar
                    </Button>
                  </div>

                  <Button 
                    onClick={handleCreateTask} 
                    className="h-11 px-6 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white shadow-lg shadow-indigo-500/30 hover:shadow-xl hover:shadow-indigo-500/40 transition-all rounded-xl font-semibold"
                  >
                    <Plus className="w-5 h-5 mr-2" /> Create Campaign
                  </Button>
                </>
              )}
              {activeTab === 'kpi' && (
                <MarketingDailyLogger user={user} />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Enhanced Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
        <TabsList className="mb-6 bg-white/80 backdrop-blur-xl rounded-xl p-1.5 border border-slate-200 shadow-sm inline-flex w-fit">
          <TabsTrigger 
            value="workflow"
            className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-600 data-[state=active]:to-purple-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-indigo-500/30 rounded-lg px-6 py-2.5 font-medium transition-all"
          >
            <Video className="w-4 h-4 mr-2" />
            Content Workflow
          </TabsTrigger>
          <TabsTrigger 
            value="kpi"
            className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-600 data-[state=active]:to-purple-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-indigo-500/30 rounded-lg px-6 py-2.5 font-medium transition-all"
          >
            <TrendingUp className="w-4 h-4 mr-2" />
            Performance KPIs
          </TabsTrigger>
          {user?.role === 'admin' && (
            <TabsTrigger 
              value="settings"
              className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-600 data-[state=active]:to-purple-600 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-indigo-500/30 rounded-lg px-6 py-2.5 font-medium transition-all"
            >
              <Target className="w-4 h-4 mr-2" />
              Target Settings
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="workflow" className="flex-1 flex flex-col data-[state=active]:flex mt-0 space-y-6">
          {/* Basic Filters */}
          <div className="flex flex-wrap gap-3 bg-white/80 backdrop-blur-sm rounded-xl p-4 border border-slate-200 shadow-sm">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[180px] bg-white">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="editing">Editing</SelectItem>
                <SelectItem value="review">Review</SelectItem>
                <SelectItem value="revision">Revision</SelectItem>
                <SelectItem value="compliance">Compliance</SelectItem>
                <SelectItem value="compliance_revision">Compliance Revision</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="published">Published</SelectItem>
                <SelectItem value="tracking">Tracking</SelectItem>
                <SelectItem value="closed">Closed</SelectItem>
              </SelectContent>
            </Select>

            <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
              <SelectTrigger className="w-[200px] bg-white">
                <SelectValue placeholder="Department" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {departments.map(dept => (
                  <SelectItem key={dept.id} value={dept.id}>{dept.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={assigneeFilter} onValueChange={setAssigneeFilter}>
              <SelectTrigger className="w-[200px] bg-white">
                <SelectValue placeholder="Team Member" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Members</SelectItem>
                {assignedUsers.map(u => (
                  <SelectItem key={u.email} value={u.email}>
                    {u.full_name || u.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={tagFilter} onValueChange={setTagFilter}>
              <SelectTrigger className="w-[180px] bg-white">
                <SelectValue placeholder="Filter by Tag" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Tags</SelectItem>
                {allTags.map(tag => (
                  <SelectItem key={tag} value={tag}>{tag}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Filter Chips */}
          {Object.keys(advancedFilters).length > 0 && (
            <FilterChips
              filters={advancedFilters}
              onRemoveFilter={handleRemoveFilter}
              onClearAll={handleClearAllFilters}
              moduleConfig={MARKETING_FILTERS}
            />
          )}

          {/* Stats */}
          <MarketingStats tasks={tasks} />

          {/* Content with Enhanced Container */}
          <div className={`flex-1 overflow-hidden transition-all ${viewMode === 'calendar' ? 'p-0' : 'bg-white/80 backdrop-blur-xl rounded-2xl border border-white/20 shadow-lg p-6'}`}>
            {viewMode === 'kanban' && (
              <MarketingKanban 
                tasks={filteredTasks} 
                onEditTask={handleEditTask}
                user={user}
                refetch={refetch}
              />
            )}
            {viewMode === 'list' && (
              <MarketingList 
                tasks={filteredTasks} 
                onEditTask={handleEditTask}
                user={user}
              />
            )}
            {viewMode === 'calendar' && (
              <MarketingCalendar 
                tasks={filteredTasks} 
                onEditTask={handleEditTask} 
              />
            )}
          </div>
        </TabsContent>

        <TabsContent value="kpi" className="overflow-auto mt-0 data-[state=active]:block">
          <MarketingKPIDashboard users={allUsers} departments={departments} />
        </TabsContent>

        {user?.role === 'admin' && (
          <TabsContent value="settings" className="overflow-auto mt-0 data-[state=active]:block">
            <MarketingKPIManager />
          </TabsContent>
        )}
      </Tabs>

      {/* Task Modal */}
      {isModalOpen && (
        <MarketingTaskModal 
          isOpen={isModalOpen}
          onClose={handleCloseModal}
          task={selectedTask}
          user={user}
        />
      )}

      {/* Advanced Filter Panel */}
      <AdvancedFilterPanel
        isOpen={showAdvancedFilter}
        onClose={() => setShowAdvancedFilter(false)}
        filters={advancedFilters}
        onApplyFilters={setAdvancedFilters}
        moduleConfig={MARKETING_FILTERS}
        savedFilters={savedFilters}
        onSaveFilter={handleSaveFilter}
        onLoadFilter={handleLoadFilter}
        onDeleteFilter={handleDeleteFilter}
      />
    </div>
  );
}