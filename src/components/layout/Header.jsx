import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import {
  Menu,
  Search,
  Bell,
  Plus,
  ChevronDown,
  User,
  Settings,
  LogOut,
  HelpCircle,
  Command,
  Keyboard
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import DarkModeToggle from '@/components/common/DarkModeToggle';

export default function Header({ user, onToggleSidebar, notifications = [] }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const { data: searchTasks = [] } = useQuery({
    queryKey: ['search-tasks'],
    queryFn: () => base44.entities.Task.list('-updated_date', 500),
    enabled: searchOpen,
  });

  const { data: searchProjects = [] } = useQuery({
    queryKey: ['search-projects'],
    queryFn: () => base44.entities.Project.list('-updated_date', 100),
    enabled: searchOpen,
  });

  const { data: searchUsers = [] } = useQuery({
    queryKey: ['search-users'],
    queryFn: () => base44.entities.User.list(),
    enabled: searchOpen,
  });

  const { data: searchDepts = [] } = useQuery({
    queryKey: ['search-depts'],
    queryFn: () => base44.entities.Department.list('name'),
    enabled: searchOpen,
  });

  const { data: searchGroups = [] } = useQuery({
    queryKey: ['search-groups'],
    queryFn: () => base44.entities.Group.list('name'),
    enabled: searchOpen,
  });

  const filteredResults = React.useMemo(() => {
    if (!searchQuery.trim()) return { tasks: [], projects: [], users: [], depts: [], groups: [] };
    
    const query = searchQuery.toLowerCase();
    return {
      tasks: searchTasks.filter(t => 
        t.title.toLowerCase().includes(query) || 
        (t.description || '').toLowerCase().includes(query)
      ).slice(0, 5),
      projects: searchProjects.filter(p => 
        p.name.toLowerCase().includes(query) || 
        (p.description || '').toLowerCase().includes(query)
      ).slice(0, 3),
      users: searchUsers.filter(u => 
        (u.full_name || '').toLowerCase().includes(query) || 
        (u.email || '').toLowerCase().includes(query)
      ).slice(0, 3),
      depts: searchDepts.filter(d => 
        d.name.toLowerCase().includes(query)
      ).slice(0, 3),
      groups: searchGroups.filter(g => 
        g.name.toLowerCase().includes(query)
      ).slice(0, 3),
    };
  }, [searchQuery, searchTasks, searchProjects, searchUsers, searchDepts, searchGroups]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const getInitials = (name) => {
    if (!name) return 'U';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const handleLogout = async () => {
    await base44.auth.logout();
  };

  return (
    <>
      <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 lg:px-6 sticky top-0 z-30">
        {/* Left Section */}
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleSidebar}
            className="text-slate-600 hover:text-slate-900"
          >
            <Menu className="w-5 h-5" />
          </Button>

          {/* Search */}
          <div className="hidden md:flex items-center">
            <Button
              variant="outline"
              onClick={() => setSearchOpen(true)}
              className="w-64 justify-start text-slate-500 font-normal"
            >
              <Search className="w-4 h-4 mr-2" />
              Search tasks...
              <kbd className="ml-auto pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border bg-slate-100 px-1.5 font-mono text-[10px] font-medium text-slate-600">
                <Command className="w-3 h-3" />K
              </kbd>
            </Button>
          </div>
        </div>

        {/* Right Section */}
        <div className="flex items-center gap-2">
          {/* Quick Add */}
          <Link to={createPageUrl('NewTask')}>
            <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700 hidden sm:flex">
              <Plus className="w-4 h-4 mr-1" />
              New Task
            </Button>
          </Link>
          <Link to={createPageUrl('NewTask')} className="sm:hidden">
            <Button size="icon" className="bg-indigo-600 hover:bg-indigo-700">
              <Plus className="w-4 h-4" />
            </Button>
          </Link>

          {/* Mobile Search */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSearchOpen(true)}
            className="md:hidden text-slate-600"
          >
            <Search className="w-5 h-5" />
          </Button>

          {/* Dark Mode Toggle */}
          <DarkModeToggle />

          {/* Notifications */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="relative text-slate-600">
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
              <DropdownMenuLabel className="flex items-center justify-between">
                Notifications
                {unreadCount > 0 && (
                  <Badge variant="secondary" className="text-xs">{unreadCount} new</Badge>
                )}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {notifications.length === 0 ? (
                <div className="py-8 text-center text-slate-500 text-sm">
                  No notifications yet
                </div>
              ) : (
                notifications.slice(0, 5).map((notification, i) => (
                  <DropdownMenuItem key={i} className="flex flex-col items-start gap-1 py-3">
                    <span className="font-medium text-sm">{notification.title}</span>
                    <span className="text-xs text-slate-500">{notification.message}</span>
                  </DropdownMenuItem>
                ))
              )}
              {notifications.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild className="text-center text-indigo-600">
                    <Link to={createPageUrl('Notifications')}>
                      View all notifications
                    </Link>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* User Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="gap-2 px-2">
                <Avatar className="w-8 h-8">
                  <AvatarImage src={user?.avatar_url} />
                  <AvatarFallback className="bg-indigo-100 text-indigo-600 text-sm font-medium">
                    {getInitials(user?.full_name)}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden lg:block font-medium text-sm text-slate-700">
                  {user?.full_name || 'User'}
                </span>
                <ChevronDown className="w-4 h-4 text-slate-400 hidden lg:block" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div className="flex flex-col">
                  <span>{user?.full_name}</span>
                  <span className="text-xs font-normal text-slate-500">{user?.email}</span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to={createPageUrl('Profile')} className="cursor-pointer">
                  <User className="w-4 h-4 mr-2" />
                  Profile
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to={createPageUrl('Settings')} className="cursor-pointer">
                  <Settings className="w-4 h-4 mr-2" />
                  Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem>
                <HelpCircle className="w-4 h-4 mr-2" />
                Help & Support
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => {
                const event = new KeyboardEvent('keydown', { key: '?', shiftKey: true });
                window.dispatchEvent(event);
              }}>
                <Keyboard className="w-4 h-4 mr-2" />
                Keyboard Shortcuts
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout} className="text-red-600 focus:text-red-600">
                <LogOut className="w-4 h-4 mr-2" />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Search Dialog */}
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Search</DialogTitle>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <Input
              placeholder="Search tasks, projects, or people..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="text-lg"
              autoFocus
            />
            
            <div className="max-h-[60vh] overflow-y-auto space-y-6">
              {!searchQuery ? (
                <div className="text-sm text-slate-500 text-center py-8">
                  Start typing to search...
                </div>
              ) : (
                <>
                  {filteredResults.projects.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">Projects</h3>
                      <div className="space-y-1">
                        {filteredResults.projects.map(p => (
                          <Link 
                            key={p.id} 
                            to={createPageUrl(`ProjectBoard?id=${p.id}`)}
                            onClick={() => setSearchOpen(false)}
                            className="block p-2 hover:bg-slate-100 rounded-lg overflow-hidden group"
                          >
                            <div className="font-medium truncate text-slate-900 group-hover:text-indigo-600">{p.name}</div>
                            <div className="text-xs text-slate-500 truncate">{p.description}</div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {filteredResults.tasks.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">Tasks</h3>
                      <div className="space-y-1">
                        {filteredResults.tasks.map(t => (
                          <Link 
                            key={t.id} 
                            to={createPageUrl(`TaskDetail?id=${t.id}`)}
                            onClick={() => setSearchOpen(false)}
                            className="block p-2 hover:bg-slate-100 rounded-lg overflow-hidden group"
                          >
                            <div className="flex items-center justify-between gap-2 w-full">
                              <span className="font-medium truncate flex-1 min-w-0 text-slate-900 group-hover:text-indigo-600">{t.title}</span>
                              <Badge variant="outline" className="text-[10px] flex-shrink-0">{t.status}</Badge>
                            </div>
                            <div className="text-xs text-slate-500 truncate">{t.description}</div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {filteredResults.users.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">People</h3>
                      <div className="space-y-1">
                        {filteredResults.users.map(u => (
                          <div key={u.id} className="flex items-center gap-3 p-2 hover:bg-slate-100 rounded-lg overflow-hidden">
                            <Avatar className="w-8 h-8 flex-shrink-0">
                              <AvatarImage src={u.avatar_url} />
                              <AvatarFallback>{getInitials(u.full_name)}</AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                              <div className="font-medium text-sm truncate">{u.full_name}</div>
                              <div className="text-xs text-slate-500 truncate">{u.email}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {filteredResults.depts.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">Departments</h3>
                      <div className="space-y-1">
                        {filteredResults.depts.map(d => (
                          <div key={d.id} className="block p-2 hover:bg-slate-100 rounded-lg overflow-hidden">
                            <div className="font-medium text-sm truncate">{d.name}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {filteredResults.groups.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">Groups</h3>
                      <div className="space-y-1">
                        {filteredResults.groups.map(g => (
                          <div key={g.id} className="block p-2 hover:bg-slate-100 rounded-lg overflow-hidden">
                            <div className="font-medium text-sm truncate">{g.name}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {Object.values(filteredResults).every(arr => arr.length === 0) && (
                    <div className="text-center py-8 text-slate-500">
                      No results found for "{searchQuery}"
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}