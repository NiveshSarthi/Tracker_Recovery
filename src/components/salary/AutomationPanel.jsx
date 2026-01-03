import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { 
  Calendar, 
  RefreshCw, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  Settings,
  Zap,
  Play,
  Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';

export default function AutomationPanel({ currentMonth }) {
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const queryClient = useQueryClient();

  // Fetch scheduled tasks
  const { data: scheduledTasks = [], isLoading: tasksLoading } = useQuery({
    queryKey: ['scheduled-tasks'],
    queryFn: async () => {
      const response = await base44.functions.invoke('listScheduledTasks', {});
      return response.data || [];
    },
    refetchInterval: 30000
  });

  // Fetch recent automation logs
  const { data: automationLogs = [] } = useQuery({
    queryKey: ['automation-logs'],
    queryFn: () => base44.entities.SalaryAuditLog.filter(
      { entity_type: 'scheduled_sync' },
      '-created_date',
      10
    )
  });

  // Manual trigger mutation
  const triggerAutoCalcMutation = useMutation({
    mutationFn: async ({ month, employeeEmail }) => {
      const response = await base44.functions.invoke('autoRecalculateSalary', {
        month: month,
        employee_email: employeeEmail,
        trigger_type: 'manual'
      });
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(`Automation triggered for ${data.month}`);
      queryClient.invalidateQueries(['salary-records']);
      queryClient.invalidateQueries(['automation-logs']);
    },
    onError: (error) => {
      toast.error('Automation failed: ' + error.message);
    }
  });

  // Scheduled salary sync mutation
  const scheduledSyncMutation = useMutation({
    mutationFn: async (month) => {
      const response = await base44.functions.invoke('scheduledSalarySync', {
        month: month
      });
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(`Scheduled sync completed for ${data.month}`);
      queryClient.invalidateQueries(['salary-records']);
      queryClient.invalidateQueries(['automation-logs']);
    },
    onError: (error) => {
      toast.error('Scheduled sync failed: ' + error.message);
    }
  });

  const salaryTasks = scheduledTasks.filter(t => 
    t.function_name === 'scheduledSalarySync' || 
    t.function_name === 'autoRecalculateSalary'
  );

  return (
    <div className="space-y-6">
      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-yellow-600" />
            Quick Automation Actions
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-3 items-end">
            <div className="flex-1">
              <label className="text-sm font-medium text-slate-700 mb-1 block">
                Select Month
              </label>
              <Input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full"
              />
            </div>
            <Button
              onClick={() => triggerAutoCalcMutation.mutate({ 
                month: selectedMonth 
              })}
              disabled={triggerAutoCalcMutation.isPending}
              className="bg-indigo-600 hover:bg-indigo-700"
            >
              <Play className="w-4 h-4 mr-2" />
              {triggerAutoCalcMutation.isPending ? 'Triggering...' : 'Trigger Now'}
            </Button>
            <Button
              onClick={() => scheduledSyncMutation.mutate(selectedMonth)}
              disabled={scheduledSyncMutation.isPending}
              variant="outline"
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${scheduledSyncMutation.isPending ? 'animate-spin' : ''}`} />
              {scheduledSyncMutation.isPending ? 'Syncing...' : 'Run Scheduled Sync'}
            </Button>
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-blue-600 mt-0.5" />
              <div className="text-sm text-blue-900">
                <strong>Auto-trigger:</strong> Changes to attendance or policies automatically recalculate affected salaries.
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Active Scheduled Tasks */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-indigo-600" />
            Active Scheduled Tasks
            <Badge variant="outline" className="ml-auto">
              {salaryTasks.length} tasks
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {tasksLoading ? (
            <div className="text-center py-8 text-slate-500">Loading tasks...</div>
          ) : salaryTasks.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              No scheduled tasks found
            </div>
          ) : (
            <div className="space-y-3">
              {salaryTasks.map((task) => (
                <div
                  key={task.task_id}
                  className="flex items-center justify-between p-4 bg-slate-50 rounded-lg border"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="font-semibold text-slate-900">{task.name}</h4>
                      {task.is_active ? (
                        <Badge className="bg-green-100 text-green-700">Active</Badge>
                      ) : (
                        <Badge className="bg-slate-100 text-slate-700">Paused</Badge>
                      )}
                    </div>
                    <p className="text-sm text-slate-600">{task.description}</p>
                    <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {task.schedule_info?.readable_schedule || 'Custom schedule'}
                      </span>
                      {task.last_run && (
                        <span>
                          Last run: {format(new Date(task.last_run), 'MMM d, h:mm a')}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        try {
                          await base44.functions.invoke('toggleScheduledTask', {
                            task_id: task.task_id
                          });
                          queryClient.invalidateQueries(['scheduled-tasks']);
                          toast.success(`Task ${task.is_active ? 'paused' : 'activated'}`);
                        } catch (error) {
                          toast.error('Failed to toggle task: ' + error.message);
                        }
                      }}
                    >
                      {task.is_active ? 'Pause' : 'Activate'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Automation Logs */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-purple-600" />
            Recent Automation Activity
          </CardTitle>
        </CardHeader>
        <CardContent>
          {automationLogs.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              No automation logs yet
            </div>
          ) : (
            <div className="space-y-2">
              {automationLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between p-3 bg-slate-50 rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    {log.action === 'auto_calculated' ? (
                      <CheckCircle2 className="w-5 h-5 text-green-600" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-red-600" />
                    )}
                    <div>
                      <div className="text-sm font-medium text-slate-900">
                        {log.action === 'auto_calculated' 
                          ? 'Automatic calculation completed'
                          : 'Calculation failed'}
                      </div>
                      <div className="text-xs text-slate-500">
                        Month: {log.month} • {format(new Date(log.created_date), 'MMM d, yyyy h:mm a')}
                      </div>
                    </div>
                  </div>
                  <Badge 
                    variant="outline"
                    className={log.action === 'auto_calculated' ? 'border-green-200 text-green-700' : 'border-red-200 text-red-700'}
                  >
                    {log.changed_by}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}