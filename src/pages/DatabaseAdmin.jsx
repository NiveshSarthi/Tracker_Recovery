import React from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import ProtectedRoute from '@/components/rbac/ProtectedRoute';
import DataManager from '@/components/admin/DataManager';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Database } from 'lucide-react';

const ENTITIES = [
  'User', 'UserInvitation', 'Department', 'Meeting', 'Task', 'TaskTemplate', 
  'Project', 'Role', 'MeetingComment', 'Organization', 'Group', 'Comment', 
  'Activity', 'Sprint', 'Tag', 'CustomField', 'Notification', 'Attachment', 
  'SavedFilter', 'TaskGroup', 'AuditLog'
].sort();

export default function DatabaseAdmin() {
  const [activeEntity, setActiveEntity] = React.useState(ENTITIES[0]);

  return (
    <ProtectedRoute module="users" action="delete"> {/* Assuming admin rights */}
      <div className="p-6 lg:p-8 space-y-6 h-full flex flex-col">
        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="p-2 bg-indigo-100 rounded-lg">
            <Database className="w-6 h-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Database Management</h1>
            <p className="text-slate-500">Directly view, modify, and delete database records</p>
          </div>
        </div>

        <div className="flex-1 flex flex-col min-h-0 bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <Tabs 
            value={activeEntity} 
            onValueChange={setActiveEntity} 
            orientation="vertical" 
            className="flex-1 flex flex-col md:flex-row h-full"
          >
            <div className="w-full md:w-64 border-r border-slate-200 bg-slate-50 flex-shrink-0 overflow-y-auto h-full">
              <TabsList className="flex-col h-auto w-full bg-transparent p-2 space-y-1 justify-start">
                <div className="px-4 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Entities
                </div>
                {ENTITIES.map(entity => (
                  <TabsTrigger 
                    key={entity} 
                    value={entity}
                    className="w-full justify-start px-4 py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm"
                  >
                    {entity}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            
            <div className="flex-1 overflow-hidden h-full flex flex-col">
              {ENTITIES.map(entity => (
                <TabsContent key={entity} value={entity} className="flex-1 m-0 p-0 h-full flex flex-col data-[state=inactive]:hidden">
                  <DataManager entityName={entity} />
                </TabsContent>
              ))}
            </div>
          </Tabs>
        </div>
      </div>
    </ProtectedRoute>
  );
}