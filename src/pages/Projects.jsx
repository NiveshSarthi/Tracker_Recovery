import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import ProjectTemplates from '@/components/projects/ProjectTemplates';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import {
  Plus,
  Search,
  FolderKanban,
  Users,
  Calendar,
  MoreHorizontal,
  Settings,
  Archive,
  Trash2,
  LayoutGrid,
  List,
  Code2,
  Building2,
  Layers,
  Filter
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import AdvancedFilterPanel from '@/components/filters/AdvancedFilterPanel';
import FilterChips from '@/components/filters/FilterChips';

const domainIcons = {
  it: Code2,
  real_estate: Building2,
  generic: Layers
};

const statusColors = {
  active: 'bg-emerald-100 text-emerald-700',
  on_hold: 'bg-amber-100 text-amber-700',
  completed: 'bg-blue-100 text-blue-700',
  archived: 'bg-slate-100 text-slate-700'
};

export default function Projects() {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState('grid');
  const [showTemplates, setShowTemplates] = useState(false);
  const [advancedFilters, setAdvancedFilters] = useState({});
  const [showAdvancedFilter, setShowAdvancedFilter] = useState(false);

  const queryClient = useQueryClient();

  const { data: currentUser } = useQuery({
    queryKey: ['current-user-projects'],
    queryFn: () => base44.auth.me(),
  });

  const { data: savedFilters = [] } = useQuery({
    queryKey: ['saved-filters', 'projects'],
    queryFn: () => base44.entities.SavedFilter.filter({ module: 'projects' }),
    enabled: !!currentUser,
  });

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: () => base44.entities.Project.list('-updated_date', 1000),
  });

  const { data: tasks = [] } = useQuery({
    queryKey: ['all-tasks'],
    queryFn: () => base44.entities.Task.list('-updated_date', 2000),
  });

  const applyAdvancedFilters = (project) => {
    // Status filter
    if (advancedFilters.status?.length > 0 && !advancedFilters.status.includes(project.status)) {
      return false;
    }
    // Domain filter
    if (advancedFilters.domain?.length > 0 && !advancedFilters.domain.includes(project.domain)) {
      return false;
    }
    // Owner filter
    if (advancedFilters.owner_email && project.owner_email !== advancedFilters.owner_email) {
      return false;
    }
    return true;
  };

  const filteredProjects = projects.filter(project => {
    // Apply advanced filters first
    if (!applyAdvancedFilters(project)) return false;

    if (searchQuery) {
      const searchLower = searchQuery.toLowerCase();
      if (!project.name.toLowerCase().includes(searchLower) &&
          !(project.description || '').toLowerCase().includes(searchLower)) {
        return false;
      }
    }
    if (statusFilter !== 'all' && project.status !== statusFilter) {
      return false;
    }
    return true;
  });

  const handleSaveFilter = async (filterData) => {
    await base44.entities.SavedFilter.create({
      ...filterData,
      created_by: currentUser?.email,
      is_global: currentUser?.role === 'admin'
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

  const getProjectStats = (projectId) => {
    let projectTasks = tasks.filter(t => t.project_id === projectId);
    
    const today = format(new Date(), 'yyyy-MM-dd');
    
    // Filter out master recurring tasks and future recurring instances (same as ProjectBoard)
    projectTasks = projectTasks.filter(task => {
      if (task.is_recurring && !task.is_recurring_instance) return false;
      
      if (task.is_recurring_instance) {
        if (task.status === 'done') return false;
        if (!task.instance_date) return true;
        return task.instance_date <= today;
      }
      
      return true;
    });
    
    // Filter tasks based on user permissions
    if (currentUser && currentUser.role !== 'admin') {
      projectTasks = projectTasks.filter(t => 
        t.reporter_email === currentUser.email || 
        t.assignee_email === currentUser.email || 
        (t.assignees && t.assignees.includes(currentUser.email))
      );
    }
    
    const done = projectTasks.filter(t => t.status === 'done').length;
    const total = projectTasks.length;
    return {
      total,
      done,
      progress: total > 0 ? Math.round((done / total) * 100) : 0
    };
  };

  if (isLoading) {
    return (
      <div className="p-6 lg:p-8 space-y-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-10 w-32" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(6)].map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-2xl" />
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
          <h1 className="text-2xl font-bold text-slate-900">Projects</h1>
          <p className="text-slate-500 mt-1">{projects.length} total projects</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowAdvancedFilter(true)}>
            <Filter className="w-4 h-4 mr-2" />
            Filters
          </Button>
          <Button variant="outline" onClick={() => setShowTemplates(true)}>
            Use Template
          </Button>
          <Link to={createPageUrl('NewProject')}>
            <Button className="bg-indigo-600 hover:bg-indigo-700">
              <Plus className="w-4 h-4 mr-2" />
              New Project
            </Button>
          </Link>
        </div>
      </div>

      {/* Filter Chips */}
      {Object.keys(advancedFilters).length > 0 && (
        <FilterChips
          filters={advancedFilters}
          onRemoveFilter={handleRemoveFilter}
          onClearAll={handleClearAllFilters}
          moduleConfig={{
            status: { label: 'Status', type: 'multi-select' },
            domain: { label: 'Domain', type: 'multi-select' },
            owner_email: { label: 'Owner', type: 'user-select' }
          }}
        />
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Search projects..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        <Tabs value={statusFilter} onValueChange={setStatusFilter}>
          <TabsList className="bg-slate-100">
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="active">Active</TabsTrigger>
            <TabsTrigger value="on_hold">On Hold</TabsTrigger>
            <TabsTrigger value="completed">Completed</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex gap-2 ml-auto">
          <Button
            variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
            size="icon"
            onClick={() => setViewMode('grid')}
          >
            <LayoutGrid className="w-4 h-4" />
          </Button>
          <Button
            variant={viewMode === 'list' ? 'secondary' : 'ghost'}
            size="icon"
            onClick={() => setViewMode('list')}
          >
            <List className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <div className="text-center py-16 bg-slate-50 rounded-2xl">
          <FolderKanban className="w-12 h-12 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-slate-900 mb-2">No projects found</h3>
          <p className="text-slate-500 mb-6">Create your first project to get started</p>
          <Link to={createPageUrl('NewProject')}>
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Create Project
            </Button>
          </Link>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map((project) => {
            const DomainIcon = domainIcons[project.domain] || Layers;
            const stats = getProjectStats(project.id);

            return (
              <Link 
                key={project.id} 
                to={createPageUrl(`ProjectBoard?id=${project.id}`)}
                className="block group"
              >
                <div className="bg-white rounded-2xl border border-slate-200 p-6 hover:shadow-lg hover:border-indigo-200 transition-all">
                  {/* Header */}
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div 
                        className="w-12 h-12 rounded-xl flex items-center justify-center"
                        style={{ backgroundColor: `${project.color || '#6366F1'}20` }}
                      >
                        <DomainIcon className="w-6 h-6" style={{ color: project.color || '#6366F1' }} />
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors">
                          {project.name}
                        </h3>
                        <Badge className={cn("text-xs mt-1", statusColors[project.status])}>
                          {project.status?.replace('_', ' ')}
                        </Badge>
                      </div>
                    </div>
                    
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild onClick={(e) => e.preventDefault()}>
                        <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100">
                          <MoreHorizontal className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem>
                          <Settings className="w-4 h-4 mr-2" />
                          Settings
                        </DropdownMenuItem>
                        <DropdownMenuItem>
                          <Archive className="w-4 h-4 mr-2" />
                          Archive
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-red-600">
                          <Trash2 className="w-4 h-4 mr-2" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  {/* Description */}
                  {project.description && (
                    <p className="text-sm text-slate-500 line-clamp-2 mb-4">
                      {project.description}
                    </p>
                  )}

                  {/* Progress */}
                  <div className="space-y-2 mb-4">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">{stats.total} tasks</span>
                      <span className="font-medium text-slate-700">{stats.progress}%</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div 
                        className="h-full rounded-full transition-all duration-500"
                        style={{ 
                          width: `${stats.progress}%`,
                          backgroundColor: project.color || '#6366F1'
                        }}
                      />
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                    {/* Team */}
                    <div className="flex -space-x-2">
                      {(project.members || []).slice(0, 3).map((email, i) => (
                        <Avatar key={i} className="w-7 h-7 border-2 border-white">
                          <AvatarFallback className="text-[10px] bg-indigo-100 text-indigo-600">
                            {email.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      ))}
                      {(project.members || []).length > 3 && (
                        <div className="w-7 h-7 rounded-full bg-slate-100 border-2 border-white flex items-center justify-center text-[10px] text-slate-600">
                          +{project.members.length - 3}
                        </div>
                      )}
                    </div>

                    {/* Date */}
                    {project.end_date && (
                      <span className="text-xs text-slate-400 flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {format(new Date(project.end_date), 'MMM d')}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
          {filteredProjects.map((project) => {
            const DomainIcon = domainIcons[project.domain] || Layers;
            const stats = getProjectStats(project.id);

            return (
              <Link 
                key={project.id} 
                to={createPageUrl(`ProjectBoard?id=${project.id}`)}
                className="flex items-center gap-4 p-4 hover:bg-slate-50 transition-colors"
              >
                <div 
                  className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: `${project.color || '#6366F1'}20` }}
                >
                  <DomainIcon className="w-5 h-5" style={{ color: project.color || '#6366F1' }} />
                </div>
                
                <div className="flex-1 min-w-0">
                  <h3 className="font-medium text-slate-900">{project.name}</h3>
                  <p className="text-sm text-slate-500 truncate">{project.description}</p>
                </div>

                <Badge className={cn("text-xs", statusColors[project.status])}>
                  {project.status?.replace('_', ' ')}
                </Badge>

                <div className="hidden md:flex items-center gap-2 text-sm text-slate-500">
                  <span>{stats.total} tasks</span>
                  <span>·</span>
                  <span>{stats.progress}% complete</span>
                </div>

                <div className="hidden sm:flex -space-x-2">
                  {(project.members || []).slice(0, 3).map((email, i) => (
                    <Avatar key={i} className="w-6 h-6 border-2 border-white">
                      <AvatarFallback className="text-[9px] bg-indigo-100 text-indigo-600">
                        {email.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  ))}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <ProjectTemplates open={showTemplates} onOpenChange={setShowTemplates} />

      {/* Advanced Filter Panel */}
      <AdvancedFilterPanel
        isOpen={showAdvancedFilter}
        onClose={() => setShowAdvancedFilter(false)}
        filters={advancedFilters}
        onApplyFilters={setAdvancedFilters}
        moduleConfig={{
          status: {
            label: 'Status',
            type: 'multi-select',
            options: [
              { value: 'active', label: 'Active' },
              { value: 'on_hold', label: 'On Hold' },
              { value: 'completed', label: 'Completed' },
              { value: 'archived', label: 'Archived' }
            ]
          },
          domain: {
            label: 'Domain',
            type: 'multi-select',
            options: [
              { value: 'it', label: 'IT' },
              { value: 'real_estate', label: 'Real Estate' },
              { value: 'generic', label: 'Generic' }
            ]
          },
          owner_email: {
            label: 'Project Owner',
            type: 'user-select'
          }
        }}
        savedFilters={savedFilters}
        onSaveFilter={handleSaveFilter}
        onLoadFilter={handleLoadFilter}
        onDeleteFilter={handleDeleteFilter}
      />
    </div>
  );
}