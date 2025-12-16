import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation } from '@tanstack/react-query';
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { 
  Zap, 
  Calendar, 
  UserPlus, 
  Repeat, 
  Save,
  Plus,
  Settings2
} from 'lucide-react';
import { toast } from 'sonner';
import { 
  createRecurringWorkflow,
  RECURRING_WORKFLOWS 
} from '@/components/utils/taskAutomationRules';

export default function TaskAutomationSettings({ projects = [] }) {
  const [autoAssignEnabled, setAutoAssignEnabled] = useState(true);
  const [autoDueDateEnabled, setAutoDueDateEnabled] = useState(true);
  const [selectedProject, setSelectedProject] = useState('');
  const [selectedWorkflow, setSelectedWorkflow] = useState('');

  const createWorkflowMutation = useMutation({
    mutationFn: async () => {
      if (!selectedProject || !selectedWorkflow) {
        throw new Error('Please select project and workflow');
      }
      return await createRecurringWorkflow(selectedWorkflow, selectedProject);
    },
    onSuccess: () => {
      toast.success('Recurring workflow created successfully');
      setSelectedWorkflow('');
    },
    onError: (error) => {
      toast.error(error.message);
    }
  });

  return (
    <div className="space-y-6">
      {/* Auto-Assignment Settings */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-100 rounded-lg">
              <UserPlus className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <CardTitle>Auto-Assignment</CardTitle>
              <CardDescription>
                Automatically assign tasks based on lead status or project type
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-base font-medium">Enable Auto-Assignment</Label>
              <p className="text-sm text-slate-500">
                Tasks will be assigned to team members based on rules
              </p>
            </div>
            <Switch
              checked={autoAssignEnabled}
              onCheckedChange={setAutoAssignEnabled}
            />
          </div>

          {autoAssignEnabled && (
            <div className="p-4 bg-slate-50 rounded-lg space-y-2">
              <h4 className="font-medium text-sm">Active Rules:</h4>
              <div className="space-y-1 text-sm">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">Lead Status</Badge>
                  <span className="text-slate-600">→ Role-based assignment</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">Project Type</Badge>
                  <span className="text-slate-600">→ Owner/Tech Lead assignment</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">Round-Robin</Badge>
                  <span className="text-slate-600">→ Balance workload</span>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Auto Due Date Settings */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-100 rounded-lg">
              <Calendar className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <CardTitle>Auto Due Date</CardTitle>
              <CardDescription>
                Set due dates automatically based on priority and task type
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-base font-medium">Enable Auto Due Date</Label>
              <p className="text-sm text-slate-500">
                Calculate due dates using predefined lead times
              </p>
            </div>
            <Switch
              checked={autoDueDateEnabled}
              onCheckedChange={setAutoDueDateEnabled}
            />
          </div>

          {autoDueDateEnabled && (
            <div className="p-4 bg-slate-50 rounded-lg space-y-2">
              <h4 className="font-medium text-sm">Lead Time Rules:</h4>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">Critical Priority:</span>
                  <Badge variant="outline">1 day</Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">High Priority:</span>
                  <Badge variant="outline">3 days</Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Medium Priority:</span>
                  <Badge variant="outline">7 days</Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Low Priority:</span>
                  <Badge variant="outline">14 days</Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Bug:</span>
                  <Badge variant="outline">2 days</Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Epic:</span>
                  <Badge variant="outline">30 days</Badge>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recurring Workflows */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-purple-100 rounded-lg">
              <Repeat className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <CardTitle>Recurring Workflows</CardTitle>
              <CardDescription>
                Create automated recurring tasks for reports and follow-ups
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Select Project</Label>
              <Select value={selectedProject} onValueChange={setSelectedProject}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose project" />
                </SelectTrigger>
                <SelectContent>
                  {projects.map(p => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Workflow Template</Label>
              <Select value={selectedWorkflow} onValueChange={setSelectedWorkflow}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose workflow" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly_report">Weekly Report</SelectItem>
                  <SelectItem value="monthly_followup">Monthly Follow-up</SelectItem>
                  <SelectItem value="daily_standup">Daily Standup</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Button 
            onClick={() => createWorkflowMutation.mutate()}
            disabled={!selectedProject || !selectedWorkflow || createWorkflowMutation.isPending}
            className="w-full"
          >
            <Plus className="w-4 h-4 mr-2" />
            {createWorkflowMutation.isPending ? 'Creating...' : 'Create Recurring Workflow'}
          </Button>

          {/* Workflow Previews */}
          <div className="space-y-3 pt-3 border-t">
            <h4 className="font-medium text-sm">Available Templates:</h4>
            {Object.entries(RECURRING_WORKFLOWS).map(([key, workflow]) => (
              <div key={key} className="p-3 bg-slate-50 rounded-lg">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium text-sm">{workflow.name}</span>
                  <Badge variant="outline" className="text-xs">
                    {workflow.recurrence_type}
                  </Badge>
                </div>
                <div className="text-xs text-slate-600">
                  {workflow.tasks.length} subtasks included
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}