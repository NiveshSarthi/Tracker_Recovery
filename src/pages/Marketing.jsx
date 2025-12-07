import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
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

export default function MarketingPage() {
  const [viewMode, setViewMode] = useState('kanban');
  const [activeTab, setActiveTab] = useState('workflow');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [user, setUser] = useState(null);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);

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

  const filteredTasks = tasks.filter(task => 
    task.campaign_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    task.description?.toLowerCase().includes(searchQuery.toLowerCase())
  );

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
    <div className="p-6 max-w-[1600px] mx-auto h-[calc(100vh-64px)] flex flex-col">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Video className="w-6 h-6 text-indigo-600" />
            Marketing Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">Video production workflow, KPI tracking, and performance analytics</p>
        </div>
        
        <div className="flex items-center gap-3 w-full md:w-auto">
          {activeTab === 'workflow' && (
            <>
              <div className="relative flex-1 md:w-64">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-slate-400" />
                <Input 
                  placeholder="Search campaigns..." 
                  className="pl-8 bg-white"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              
              <div className="flex items-center bg-white rounded-lg border p-1">
                <Button 
                  variant={viewMode === 'kanban' ? 'secondary' : 'ghost'} 
                  size="sm" 
                  onClick={() => setViewMode('kanban')}
                  className="h-8 px-2"
                >
                  <LayoutGrid className="w-4 h-4 mr-1" /> Board
                </Button>
                <Button 
                  variant={viewMode === 'list' ? 'secondary' : 'ghost'} 
                  size="sm" 
                  onClick={() => setViewMode('list')}
                  className="h-8 px-2"
                >
                  <ListIcon className="w-4 h-4 mr-1" /> List
                </Button>
                <Button 
                  variant={viewMode === 'calendar' ? 'secondary' : 'ghost'} 
                  size="sm" 
                  onClick={() => setViewMode('calendar')}
                  className="h-8 px-2"
                >
                  <CalendarIcon className="w-4 h-4 mr-1" /> Calendar
                </Button>
              </div>

              <Button onClick={handleCreateTask} className="bg-indigo-600 hover:bg-indigo-700 gap-2">
                <Plus className="w-4 h-4" /> New Video Task
              </Button>
            </>
          )}
          {activeTab === 'kpi' && (
            <MarketingDailyLogger user={user} />
          )}
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
        <TabsList className="mb-4">
          <TabsTrigger value="workflow">
            <Video className="w-4 h-4 mr-2" />
            Workflow
          </TabsTrigger>
          <TabsTrigger value="kpi">
            <TrendingUp className="w-4 h-4 mr-2" />
            KPI Dashboard
          </TabsTrigger>
          {user?.role === 'admin' && (
            <TabsTrigger value="settings">
              <Target className="w-4 h-4 mr-2" />
              KPI Settings
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="workflow" className="flex-1 flex flex-col data-[state=active]:flex mt-0">
          {/* Stats */}
          <MarketingStats tasks={tasks} />

          {/* Content */}
          <div className={`flex-1 overflow-hidden bg-slate-50/50 rounded-xl border border-slate-200 ${viewMode === 'calendar' ? 'p-0 border-0 bg-transparent' : 'p-4'}`}>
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

        <TabsContent value="kpi" className="flex-1 overflow-auto mt-0 data-[state=active]:block">
          <MarketingKPIDashboard users={allUsers} departments={departments} />
        </TabsContent>

        {user?.role === 'admin' && (
          <TabsContent value="settings" className="flex-1 overflow-auto mt-0 data-[state=active]:block">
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
    </div>
  );
}