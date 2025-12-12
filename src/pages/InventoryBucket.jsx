import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { 
  Package, 
  Users, 
  UserCog, 
  Building2, 
  Target, 
  CheckSquare, 
  TrendingUp,
  Settings,
  FileText,
  Database,
  Shield,
  Briefcase,
  Tag,
  Calendar,
  BarChart3,
  Globe,
  Bell,
  Lock,
  History,
  ChevronRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const masterDataSections = [
  {
    id: 'users-roles',
    title: 'User & Roles Master',
    icon: Users,
    description: 'Manage user roles, designations, and departments',
    color: 'from-blue-500 to-cyan-500',
    items: [
      'User Role Types (Admin, Sales Head, Manager, Executive, Internal, Realtor, CP, ACP, RM)',
      'Designations for all departments',
      'Departments (Sales, Marketing, HR, IT, Operations, Finance)',
      'Custom departments configuration'
    ]
  },
  {
    id: 'lead-management',
    title: 'Lead Management Master',
    icon: Target,
    description: 'Configure lead sources, statuses, and priorities',
    color: 'from-purple-500 to-pink-500',
    items: [
      'Lead Sources (Walk-in, Referral, Website, Social Media, CP, Builder, Custom)',
      'Lead Statuses (New, Connected, Interested, Not Interested, Follow-up, Closed, etc.)',
      'Lead Priority (Low, Medium, High)',
      'Lead Import Batches tracking'
    ]
  },
  {
    id: 'builder-partner',
    title: 'Builder & Partner Master',
    icon: Building2,
    description: 'Manage builders, CPs, ACPs, and partnerships',
    color: 'from-orange-500 to-red-500',
    items: [
      'Builders List (Name, Location, Contact)',
      'Builder Mapping (Builder ↔ Sales Executive)',
      'Builder Approval Requirements',
      'CP / ACP / Realtor / RM Master Data'
    ]
  },
  {
    id: 'sales-activity',
    title: 'Sales Activity Master',
    icon: Briefcase,
    description: 'Configure activity types and statuses',
    color: 'from-green-500 to-emerald-500',
    items: [
      'Activity Types (Walk-in, Meeting, Follow-up, Site Visit, Closure)',
      'Activity Status workflow',
      'Property Type categories',
      'Walk-in Location Tags'
    ]
  },
  {
    id: 'task-management',
    title: 'Task Management Master',
    icon: CheckSquare,
    description: 'Define task statuses and priorities',
    color: 'from-indigo-500 to-blue-500',
    items: [
      'Task Status Types (Backlog, To Do, In Progress, Review, Completed, Blocked)',
      'Task Priority Levels (Low, Medium, High, Critical)',
      'Recurring Task Patterns (Daily, Weekly, Monthly)'
    ]
  },
  {
    id: 'targets-kpi',
    title: 'Sales Targets & KPI Master',
    icon: TrendingUp,
    description: 'Set up targets and KPI configurations',
    color: 'from-yellow-500 to-orange-500',
    items: [
      'Target Types (Walk-in, Meeting, Follow-up, Closure, CP Performance)',
      'Target Periods (Daily, Weekly, Monthly, Quarterly, Yearly)',
      'KPI Components (MTD metrics, Forecast calculations)'
    ]
  },
  {
    id: 'project-marketing',
    title: 'Project & Marketing Master',
    icon: BarChart3,
    description: 'Configure project types and marketing KPIs',
    color: 'from-pink-500 to-rose-500',
    items: [
      'Project Types (Residential, Commercial, Mixed-use)',
      'Marketing KPI Goals (EGC, Videos, Flyers)',
      'Platform Tags (Instagram, Facebook, LinkedIn, YouTube)',
      'Social Media Growth Targets'
    ]
  },
  {
    id: 'system-settings',
    title: 'System Settings Master',
    icon: Settings,
    description: 'Global system configuration',
    color: 'from-slate-500 to-gray-600',
    items: [
      'Global Settings (Timezone, Currency, Date format)',
      'Approval Workflow Settings',
      'Permissions Matrix',
      'Role access rules and page restrictions'
    ]
  },
  {
    id: 'audit-logs',
    title: 'Audit & Log Master',
    icon: History,
    description: 'System logs and audit trails',
    color: 'from-red-500 to-pink-500',
    items: [
      'Audit Logs (Lead updates, Activity logs, Approvals)',
      'User role changes history',
      'Target assignment history',
      'System Events (Login, Import/Export logs)'
    ]
  }
];

export default function InventoryBucket() {
  const [user, setUser] = useState(null);
  const [selectedSection, setSelectedSection] = useState(null);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
      } catch (e) {
        console.log('User not authenticated');
      }
    };
    fetchUser();
  }, []);

  // Check if user is admin
  if (user && user.role !== 'admin') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center p-6">
        <Card className="max-w-md">
          <CardHeader>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                <Lock className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <CardTitle>Access Denied</CardTitle>
                <CardDescription>Admin privileges required</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-slate-600 mb-4">
              You need administrator privileges to access the Inventory Bucket. 
              Please contact your system administrator if you believe you should have access.
            </p>
            <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
              Admin Only Feature
            </Badge>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="p-6 lg:p-8 space-y-6">
        <Skeleton className="h-12 w-96" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(9)].map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/30 p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg">
            <Database className="w-8 h-8 text-white" />
          </div>
          <div>
            <h1 className="text-4xl font-bold bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 bg-clip-text text-transparent">
              📦 Master Bucket
            </h1>
            <p className="text-slate-600 mt-1">Central repository for all global configuration data</p>
          </div>
        </div>

        <Alert className="bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
          <Shield className="h-4 w-4 text-blue-600" />
          <AlertDescription className="text-slate-700">
            <strong>System Configuration Hub:</strong> This master bucket contains all reusable, 
            configuration-level data that drives the entire system. Changes here affect global behavior.
          </AlertDescription>
        </Alert>
      </div>

      {/* Benefits Section */}
      <Card className="bg-gradient-to-r from-emerald-50 to-green-50 border-emerald-200">
        <CardHeader>
          <CardTitle className="text-emerald-900 flex items-center gap-2">
            <CheckSquare className="w-5 h-5" />
            What This Bucket Enables
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              'Entire system becomes configurable',
              'All dropdowns & lists are dynamically driven',
              'Role-based permissions become centralized',
              'Lead & Sales workflows become consistent',
              'Reporting becomes unified',
              'Scaling the app becomes easier',
              'Adding departments or workflows becomes plug-and-play'
            ].map((benefit, i) => (
              <div key={i} className="flex items-start gap-2">
                <div className="w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-white text-xs">✓</span>
                </div>
                <span className="text-sm text-emerald-900">{benefit}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Master Data Sections Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {masterDataSections.map((section) => {
          const Icon = section.icon;
          
          return (
            <Card 
              key={section.id}
              className="group hover:shadow-xl transition-all duration-300 cursor-pointer border-2 hover:border-indigo-200 relative overflow-hidden"
              onClick={() => setSelectedSection(section)}
            >
              {/* Gradient Background */}
              <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${section.color} opacity-10 rounded-full -mr-16 -mt-16 group-hover:scale-150 transition-transform duration-500`} />
              
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${section.color} flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform`}>
                    <Icon className="w-6 h-6 text-white" />
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-1 transition-all" />
                </div>
                <CardTitle className="mt-4 group-hover:text-indigo-600 transition-colors">
                  {section.title}
                </CardTitle>
                <CardDescription className="text-slate-600">
                  {section.description}
                </CardDescription>
              </CardHeader>
              
              <CardContent>
                <div className="space-y-2">
                  {section.items.slice(0, 3).map((item, i) => (
                    <div key={i} className="flex items-start gap-2 text-sm text-slate-600">
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-400 mt-1.5 flex-shrink-0" />
                      <span className="line-clamp-1">{item}</span>
                    </div>
                  ))}
                  {section.items.length > 3 && (
                    <Badge variant="secondary" className="text-xs">
                      +{section.items.length - 3} more items
                    </Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Detail Dialog */}
      <Dialog open={!!selectedSection} onOpenChange={(open) => !open && setSelectedSection(null)}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          {selectedSection && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-4 mb-2">
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${selectedSection.color} flex items-center justify-center shadow-lg`}>
                    {React.createElement(selectedSection.icon, { className: "w-6 h-6 text-white" })}
                  </div>
                  <div>
                    <DialogTitle className="text-2xl">{selectedSection.title}</DialogTitle>
                    <DialogDescription>{selectedSection.description}</DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-6 py-4">
                <div>
                  <h4 className="font-semibold text-slate-900 mb-4 flex items-center gap-2">
                    <Tag className="w-4 h-4 text-indigo-600" />
                    Configuration Items
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {selectedSection.items.map((item, i) => (
                      <div 
                        key={i} 
                        className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200 hover:border-indigo-200 transition-colors"
                      >
                        <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                          <span className="text-indigo-600 text-xs font-semibold">{i + 1}</span>
                        </div>
                        <span className="text-sm text-slate-700">{item}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <Alert className="bg-amber-50 border-amber-200">
                  <Bell className="h-4 w-4 text-amber-600" />
                  <AlertDescription className="text-amber-900">
                    <strong>Coming Soon:</strong> Full CRUD interface for managing these master data items. 
                    Currently, this serves as a reference for system configuration.
                  </AlertDescription>
                </Alert>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Quick Stats Footer */}
      <Card className="border-2 border-slate-200">
        <CardContent className="pt-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
            <div>
              <div className="text-3xl font-bold text-indigo-600">{masterDataSections.length}</div>
              <div className="text-sm text-slate-600 mt-1">Master Categories</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-purple-600">
                {masterDataSections.reduce((acc, s) => acc + s.items.length, 0)}
              </div>
              <div className="text-sm text-slate-600 mt-1">Configuration Items</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-pink-600">100%</div>
              <div className="text-sm text-slate-600 mt-1">System Coverage</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-emerald-600">∞</div>
              <div className="text-sm text-slate-600 mt-1">Scalability</div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}