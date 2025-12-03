import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  CheckSquare,
  FolderKanban,
  Users,
  BarChart3,
  Settings,
  Plus,
  ChevronDown,
  ChevronRight,
  Layers,
  Calendar,
  Target,
  Building2,
  Code2,
  Home,
  Menu,
  X,
  Bell,
  Sliders,
  Zap,
  List,
  Shield,
  History,
  Video,
  TrendingUp
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';

const domainIcons = {
  it: Code2,
  real_estate: Building2,
  generic: Layers
};

export default function Sidebar({ projects = [], currentPage, user, collapsed, onToggle, departments = [] }) {
  const [projectsOpen, setProjectsOpen] = useState(true);
  const [adminOpen, setAdminOpen] = useState(true);
  const [teamsOpen, setTeamsOpen] = useState(true);

  // Check if user is in a sales department
  const salesDeptIds = departments
    .filter(d => d.name?.toLowerCase().includes('sales'))
    .map(d => d.id);
  const isSalesUser = user?.department_id && salesDeptIds.includes(user.department_id);

  const navItems = [
    { name: 'Dashboard', icon: LayoutDashboard, page: 'Dashboard' },
    { name: 'My Tasks', icon: CheckSquare, page: 'MyTasks' },
    { name: 'Team Tasks', icon: Users, page: 'TeamTasks', adminOnly: true },
    { name: 'Sales Performance', icon: TrendingUp, page: 'SalesPerformance' },
    { name: 'Sales Activity', icon: TrendingUp, page: 'SalesActivity', salesOnly: true },
    // Task List moved to Teams
    { name: 'Backlog', icon: Layers, page: 'Backlog' },
    { name: 'Calendar', icon: Calendar, page: 'TaskCalendar' },
    { name: 'Meetings', icon: Video, page: 'Meetings' },
    { name: 'Sprints', icon: Zap, page: 'Sprints' },
    { name: 'Reports', icon: BarChart3, page: 'Reports' },
  ];

  const adminItems = [
    { name: 'Roles', icon: Shield, page: 'RoleManagement' },
    { name: 'Users', icon: Users, page: 'UserManagement' },
    { name: 'Groups', icon: Users, page: 'GroupManagement' },
    { name: 'Audit Logs', icon: History, page: 'AuditLogs' },
  ];

  const bottomItems = [
    { name: 'Settings', icon: Settings, page: 'Settings' },
  ];

  const isAdmin = user?.role === 'admin';

  return (
    <>
      {/* Mobile overlay */}
      {!collapsed && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onToggle}
        />
      )}
      
      <aside className={cn(
        "fixed lg:relative z-50 h-full bg-slate-900 text-white transition-all duration-300 flex flex-col",
        collapsed ? "-translate-x-full lg:translate-x-0 lg:w-20" : "translate-x-0 w-full sm:w-72 lg:w-72"
      )}>
        {/* Header */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-800">
          {!collapsed && (
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                <Target className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="font-bold text-lg tracking-tight">Sarthi</h1>
                <p className="text-[10px] text-slate-400 uppercase tracking-widest">Task Tracker</p>
              </div>
            </div>
          )}
          {collapsed && (
            <div className="w-full flex justify-center">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                <Target className="w-5 h-5 text-white" />
              </div>
            </div>
          )}
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={onToggle}
            className="text-slate-400 hover:text-white hover:bg-slate-800 lg:hidden"
          >
            <X className="w-5 h-5" />
          </Button>
        </div>

        <ScrollArea className="flex-1 py-4">
          {/* Main Navigation */}
          <div className="px-3 space-y-1">
            {navItems.map((item) => {
              // Skip sales-only items for non-sales users (unless admin)
              if (item.salesOnly && !isSalesUser && !isAdmin) return null;
              // Skip admin-only items for non-admins
              if (item.adminOnly && !isAdmin) return null;
              
              const Icon = item.icon;
              const isActive = currentPage === item.page;
              return (
                <Link 
                  key={item.name} 
                  to={createPageUrl(item.page)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200",
                    isActive 
                      ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/25" 
                      : "text-slate-400 hover:text-white hover:bg-slate-800"
                  )}
                >
                  <Icon className="w-5 h-5 flex-shrink-0" />
                  {!collapsed && <span className="font-medium">{item.name}</span>}
                </Link>
              );
            })}
          </div>

          {/* Teams Section */}
          {!collapsed && (
            <div className="mt-6 px-3">
              <Collapsible open={teamsOpen} onOpenChange={setTeamsOpen}>
                <div className="flex items-center justify-between mb-2">
                  <CollapsibleTrigger className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-300 w-full">
                    {teamsOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    Teams
                  </CollapsibleTrigger>
                </div>
                <CollapsibleContent className="space-y-1">
                  <Link 
                    to={createPageUrl('Team')}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200",
                      currentPage === 'Team' 
                        ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/25" 
                        : "text-slate-400 hover:text-white hover:bg-slate-800"
                    )}
                  >
                    <Users className="w-5 h-5 flex-shrink-0" />
                    <span className="font-medium">Team Directory</span>
                  </Link>
                  <Link 
                    to={createPageUrl('TaskList')}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200",
                      currentPage === 'TaskList' 
                        ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/25" 
                        : "text-slate-400 hover:text-white hover:bg-slate-800"
                    )}
                  >
                    <List className="w-5 h-5 flex-shrink-0" />
                    <span className="font-medium">Tasks</span>
                  </Link>
                </CollapsibleContent>
              </Collapsible>
            </div>
          )}

          {/* Admin Section */}
          {isAdmin && !collapsed && (
            <div className="mt-6 px-3">
              <Collapsible open={adminOpen} onOpenChange={setAdminOpen}>
                <div className="flex items-center justify-between mb-2">
                  <CollapsibleTrigger className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-300 w-full">
                    {adminOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    Administration
                  </CollapsibleTrigger>
                </div>
                <CollapsibleContent className="space-y-1">
                  {adminItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentPage === item.page;
                    return (
                      <Link 
                        key={item.name} 
                        to={createPageUrl(item.page)}
                        className={cn(
                          "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200",
                          isActive 
                            ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/25" 
                            : "text-slate-400 hover:text-white hover:bg-slate-800"
                        )}
                      >
                        <Icon className="w-5 h-5 flex-shrink-0" />
                        <span className="font-medium">{item.name}</span>
                      </Link>
                    );
                  })}
                </CollapsibleContent>
              </Collapsible>
            </div>
          )}

          {/* Projects Section */}
          {!collapsed && (
            <div className="mt-6 px-3">
              <Collapsible open={projectsOpen} onOpenChange={setProjectsOpen}>
                <div className="flex items-center justify-between mb-2">
                  <CollapsibleTrigger className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-300">
                    {projectsOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    Projects
                  </CollapsibleTrigger>
                  <Link to={createPageUrl('NewProject')}>
                    <Button size="icon" variant="ghost" className="w-6 h-6 text-slate-400 hover:text-white hover:bg-slate-800">
                      <Plus className="w-4 h-4" />
                    </Button>
                  </Link>
                </div>
                <CollapsibleContent className="space-y-1">
                  {projects.slice(0, 5).map((project) => {
                    const DomainIcon = domainIcons[project.domain] || Layers;
                    return (
                      <Link 
                        key={project.id} 
                        to={createPageUrl(`ProjectBoard?id=${project.id}`)}
                        className="flex items-center gap-3 px-3 py-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                      >
                        <div 
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{ backgroundColor: project.color || '#6366F1' }}
                        />
                        <span className="truncate text-sm">{project.name}</span>
                      </Link>
                    );
                  })}
                  {projects.length > 5 && (
                    <Link 
                      to={createPageUrl('Projects')}
                      className="flex items-center gap-3 px-3 py-2 text-sm text-indigo-400 hover:text-indigo-300"
                    >
                      View all ({projects.length})
                    </Link>
                  )}
                  {projects.length === 0 && (
                    <p className="px-3 py-2 text-sm text-slate-500">No projects yet</p>
                  )}
                </CollapsibleContent>
              </Collapsible>
            </div>
          )}
        </ScrollArea>

        {/* Bottom Navigation */}
        <div className="p-3 border-t border-slate-800 space-y-1">
          {bottomItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentPage === item.page;
            if (item.adminOnly && !isAdmin) return null;
            return (
              <Link 
                key={item.name} 
                to={createPageUrl(item.page)}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200",
                  isActive 
                    ? "bg-indigo-600 text-white" 
                    : "text-slate-400 hover:text-white hover:bg-slate-800"
                )}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                {!collapsed && <span className="font-medium">{item.name}</span>}
              </Link>
            );
          })}
        </div>
      </aside>
    </>
  );
}