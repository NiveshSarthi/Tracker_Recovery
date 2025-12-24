import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { format } from 'date-fns';
import {
  ArrowLeft,
  Save,
  X,
  Calendar as CalendarIcon,
  User,
  Flag,
  Tag,
  Paperclip,
  Plus,
  Loader2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import FileUpload from '@/components/common/FileUpload';
import CustomFieldsForm from '@/components/tasks/CustomFieldsForm';
import RecurringTaskForm from '@/components/tasks/RecurringTaskForm';
import StandardTagSelect from '@/components/tasks/StandardTagSelect';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import UserMultiSelect from '@/components/common/UserMultiSelect';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { notifyMultipleAssignees, MODULES } from '@/components/utils/notificationService';
import AIAssigneeSuggestions from '@/components/tasks/AIAssigneeSuggestions';
import AICompletionPredictor from '@/components/tasks/AICompletionPredictor';
import AITaskSuggestions from '@/components/tasks/AITaskSuggestions';

export default function NewTask() {
  const urlParams = new URLSearchParams(window.location.search);
  const presetProjectId = urlParams.get('project');
  const presetStatus = urlParams.get('status');

  const [selectedDepartment, setSelectedDepartment] = useState('all');
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    project_id: presetProjectId || '',
    group_id: '',
    status: presetStatus || 'backlog',
    priority: 'medium',
    task_type: 'task',
    assignee_email: '',
    assignees: [],
    assigned_group_id: '',
    start_date: '',
    due_date: '',
    estimated_hours: '',
    story_points: '',
    tags: [],
    attachments: [],
    custom_fields: {},
    is_recurring: false,
    recurrence_type: null,
    recurrence_day_of_week: null,
    recurrence_day_of_month: null,
  });
  const [tagInput, setTagInput] = useState('');
  const [user, setUser] = useState(null);
  const [startDateOpen, setStartDateOpen] = useState(false);
  const [dueDateOpen, setDueDateOpen] = useState(false);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
        setFormData(prev => ({ ...prev, reporter_email: userData.email }));
      } catch (e) {
        console.log('User not logged in');
      }
    };
    fetchUser();
  }, []);

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => base44.entities.Project.list('-updated_date'),
  });

  const { data: projectTasks = [] } = useQuery({
    queryKey: ['project-tasks-for-ai', formData.project_id],
    queryFn: () => base44.entities.Task.filter({ project_id: formData.project_id }, '-created_date', 20),
    enabled: !!formData.project_id,
  });

  const { data: dashboardData } = useQuery({
    queryKey: ['dashboard-users'],
    queryFn: async () => {
      const response = await base44.functions.invoke('getDashboardUsers');
      return response.data;
    },
  });

  const usersFromEntity = dashboardData?.users || [];
  const invitations = dashboardData?.invitations || [];

  // Merge users from entity and accepted invitations
  const users = [
    ...usersFromEntity,
    ...invitations
      .filter(inv => inv.status === 'accepted')
      .filter(inv => !usersFromEntity.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
      .map(inv => ({
        id: inv.id,
        email: inv.email,
        full_name: inv.full_name || inv.email?.split('@')[0],
        department_id: inv.department_id,
        role_id: inv.role_id,
      }))
  ];

  const { data: customFields = [] } = useQuery({
    queryKey: ['custom-fields'],
    queryFn: () => base44.entities.CustomField.list('order'),
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => base44.entities.Department.list('name'),
  });

  const { data: userGroups = [] } = useQuery({
    queryKey: ['groups'],
    queryFn: () => base44.entities.Group.list(),
  });

  const { data: taskGroups = [] } = useQuery({
    queryKey: ['task-groups', formData.project_id],
    queryFn: async () => {
      if (!formData.project_id) return [];
      const groups = await base44.entities.TaskGroup.filter({ project_id: formData.project_id });
      return groups;
    },
    enabled: !!formData.project_id,
  });

  const selectedProject = projects.find(p => p.id === formData.project_id);
  const projectDomain = selectedProject?.domain || 'generic';
  const relevantCustomFields = customFields.filter(f => 
    f.domain === 'all' || f.domain === projectDomain
  );

  const filteredUsers = users.filter(u => {
    const matchesDepartment = selectedDepartment === 'all' || u.department_id === selectedDepartment;
    const selectedGroup = userGroups.find(g => g.id === formData.assigned_group_id);
    const matchesGroup = !formData.assigned_group_id || (selectedGroup?.members?.includes(u.email));
    return matchesDepartment && matchesGroup;
  });

  const createTaskMutation = useMutation({
    mutationFn: async (data) => {
      const task = await base44.entities.Task.create(data);
      
      // Log activity
      await base44.entities.Activity.create({
        task_id: task.id,
        project_id: data.project_id,
        actor_email: user?.email,
        action: 'created',
        metadata: { title: data.title }
      });
      
      // Send assignment notifications to all assignees
      if (data.assignees && data.assignees.length > 0) {
        await notifyMultipleAssignees({
          assignees: data.assignees,
          assignedBy: user?.email,
          assignedByName: user?.full_name || user?.email,
          module: MODULES.TASK,
          itemName: data.title,
          itemId: task.id,
          link: `/TaskDetail?id=${task.id}`
        });
      }
      
      return task;
    },
    onSuccess: (task) => {
      if (formData.project_id) {
        window.location.href = createPageUrl(`ProjectBoard?id=${formData.project_id}`);
      } else {
        window.location.href = createPageUrl('MyTasks');
      }
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const dataToSubmit = {
      ...formData,
      estimated_hours: formData.estimated_hours ? parseFloat(formData.estimated_hours) : null,
      story_points: formData.story_points ? parseInt(formData.story_points) : null,
      reporter_email: user?.email,
      assignee_email: formData.assignees.length > 0 ? formData.assignees[0] : null, // Backward compatibility
    };
    createTaskMutation.mutate(dataToSubmit);
  };

  const handleAddTag = () => {
    if (tagInput.trim() && !formData.tags.includes(tagInput.trim())) {
      setFormData(prev => ({ ...prev, tags: [...prev.tags, tagInput.trim()] }));
      setTagInput('');
    }
  };

  const handleRemoveTag = (tag) => {
    setFormData(prev => ({ ...prev, tags: prev.tags.filter(t => t !== tag) }));
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8">
      <div className="flex items-center gap-4 mb-6">
        <Link to={presetProjectId ? createPageUrl(`ProjectBoard?id=${presetProjectId}`) : createPageUrl('MyTasks')}>
          <Button variant="ghost" size="icon">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Create New Task</h1>
          <p className="text-slate-500 mt-1">Fill in the details below to create a new task</p>
        </div>
      </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 sm:p-6 space-y-5">
            {/* Title */}
            <div className="space-y-2">
              <Label htmlFor="title" className="text-sm font-medium">
                Task Title <span className="text-red-500">*</span>
              </Label>
              <Input
                id="title"
                placeholder="Enter task title..."
                value={formData.title}
                onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                className="text-lg"
                required
              />
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="description" className="text-sm font-medium">Description</Label>
              <Textarea
                id="description"
                placeholder="Add a detailed description..."
                value={formData.description}
                onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                rows={4}
              />
            </div>

            {/* AI Task Suggestions */}
            {formData.project_id && (
              <AITaskSuggestions
                projectData={projects.find(p => p.id === formData.project_id)}
                currentTitle={formData.title}
                currentDescription={formData.description}
                currentTags={formData.tags}
                onApplyTitle={(title) => setFormData(prev => ({ ...prev, title }))}
                onApplyDescription={(desc) => setFormData(prev => ({ ...prev, description: desc }))}
                onApplyTag={(tag) => setFormData(prev => ({ ...prev, tags: [...prev.tags, tag] }))}
                existingTasks={projectTasks}
              />
            )}

            {/* Row: Project & Group */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Project</Label>
                <Select 
                  value={formData.project_id} 
                  onValueChange={(value) => setFormData(prev => ({ ...prev, project_id: value, group_id: '' }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select project" />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map(project => (
                      <SelectItem key={project.id} value={project.id}>
                        <div className="flex items-center gap-2">
                          <div 
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: project.color || '#6366F1' }}
                          />
                          {project.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium">Group (Optional)</Label>
                <Select 
                  value={formData.assigned_group_id || "none"} 
                  onValueChange={(value) => setFormData(prev => ({ ...prev, assigned_group_id: value === "none" ? '' : value }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select group" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No Group</SelectItem>
                    {userGroups.map(group => (
                      <SelectItem key={group.id} value={group.id}>
                        <div className="flex items-center gap-2">
                          <div 
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: group.color || '#6366F1' }}
                          />
                          {group.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Row: Type */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Task Type</Label>
                <Select 
                  value={formData.task_type} 
                  onValueChange={(value) => setFormData(prev => ({ ...prev, task_type: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="epic">Epic</SelectItem>
                    <SelectItem value="story">Story</SelectItem>
                    <SelectItem value="task">Task</SelectItem>
                    <SelectItem value="bug">Bug</SelectItem>
                    <SelectItem value="feature">Feature</SelectItem>
                    <SelectItem value="improvement">Improvement</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div></div>
            </div>

            {/* Row: Status & Priority */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Status</Label>
                <Select 
                  value={formData.status} 
                  onValueChange={(value) => setFormData(prev => ({ ...prev, status: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="backlog">Backlog</SelectItem>
                    <SelectItem value="todo">To Do</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="review">Review</SelectItem>
                    <SelectItem value="done">Done</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium">Priority</Label>
                <Select 
                  value={formData.priority} 
                  onValueChange={(value) => setFormData(prev => ({ ...prev, priority: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="critical">
                      <div className="flex items-center gap-2">
                        <Flag className="w-4 h-4 text-red-500" />
                        Critical
                      </div>
                    </SelectItem>
                    <SelectItem value="high">
                      <div className="flex items-center gap-2">
                        <Flag className="w-4 h-4 text-orange-500" />
                        High
                      </div>
                    </SelectItem>
                    <SelectItem value="medium">
                      <div className="flex items-center gap-2">
                        <Flag className="w-4 h-4 text-blue-500" />
                        Medium
                      </div>
                    </SelectItem>
                    <SelectItem value="low">
                      <div className="flex items-center gap-2">
                        <Flag className="w-4 h-4 text-slate-400" />
                        Low
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Row: Assignees */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">Assignees</Label>
              <UserMultiSelect
                users={users}
                departments={departments}
                selectedEmails={formData.assignees}
                onChange={(newAssignees) => setFormData(prev => ({ ...prev, assignees: newAssignees }))}
                placeholder="Select assignees..."
              />
            </div>

            {/* AI Assignee Suggestions */}
            <AIAssigneeSuggestions
              taskData={{
                ...formData,
                project_name: projects.find(p => p.id === formData.project_id)?.name
              }}
              teamMembers={users}
              tasks={[]}
              onSelectAssignee={(email) => {
                if (!formData.assignees.includes(email)) {
                  setFormData(prev => ({ ...prev, assignees: [...prev.assignees, email] }));
                }
              }}
              selectedAssignees={formData.assignees}
            />

            {/* Row: Dates */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Start Date</Label>
                <Popover open={startDateOpen} onOpenChange={setStartDateOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !formData.start_date && "text-slate-500"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {formData.start_date ? format(new Date(formData.start_date), 'PPP') : 'Pick a date'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={formData.start_date ? new Date(formData.start_date) : undefined}
                      onSelect={(date) => {
                        setFormData(prev => ({ 
                          ...prev, 
                          start_date: date ? format(date, 'yyyy-MM-dd') : '' 
                        }));
                        setStartDateOpen(false);
                      }}
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium">Due Date</Label>
                <Popover open={dueDateOpen} onOpenChange={setDueDateOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !formData.due_date && "text-slate-500"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {formData.due_date ? format(new Date(formData.due_date), 'PPP') : 'Pick a date'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={formData.due_date ? new Date(formData.due_date) : undefined}
                      onSelect={(date) => {
                        setFormData(prev => ({ 
                          ...prev, 
                          due_date: date ? format(date, 'yyyy-MM-dd') : '' 
                        }));
                        setDueDateOpen(false);
                      }}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Row: Estimates */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="estimated_hours" className="text-sm font-medium">Estimated Hours</Label>
                <Input
                  id="estimated_hours"
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="e.g., 4"
                  value={formData.estimated_hours}
                  onChange={(e) => setFormData(prev => ({ ...prev, estimated_hours: e.target.value }))}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="story_points" className="text-sm font-medium">Story Points</Label>
                <Input
                  id="story_points"
                  type="number"
                  min="0"
                  placeholder="e.g., 3"
                  value={formData.story_points}
                  onChange={(e) => setFormData(prev => ({ ...prev, story_points: e.target.value }))}
                />
              </div>
            </div>

            {/* AI Completion Time Prediction */}
            <AICompletionPredictor
              taskData={formData}
              tasks={[]}
            />

            {/* Tags */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">Tags</Label>
              <StandardTagSelect
                selectedTags={formData.tags}
                onChange={(tags) => setFormData(prev => ({ ...prev, tags }))}
              />
            </div>

            {/* Attachments */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">Attachments</Label>
              <FileUpload
                files={formData.attachments}
                onUpload={(file) => setFormData(prev => ({
                  ...prev,
                  attachments: [...prev.attachments, file]
                }))}
                onRemove={(i) => setFormData(prev => ({
                  ...prev,
                  attachments: prev.attachments.filter((_, idx) => idx !== i)
                }))}
              />
            </div>

            {/* Custom Fields */}
            {relevantCustomFields.length > 0 && (
              <CustomFieldsForm
                fields={relevantCustomFields}
                values={formData.custom_fields}
                onChange={(values) => setFormData(prev => ({ ...prev, custom_fields: values }))}
                taskStatus={formData.status}
              />
            )}

            {/* Recurring Task Options */}
            <RecurringTaskForm formData={formData} setFormData={setFormData} />
          </div>

          <div className="flex justify-end gap-3">
            <Link to={presetProjectId ? createPageUrl(`ProjectBoard?id=${presetProjectId}`) : createPageUrl('MyTasks')}>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </Link>
            <Button 
              type="submit" 
              className="bg-indigo-600 hover:bg-indigo-700"
              disabled={createTaskMutation.isPending || !formData.title}
            >
              {createTaskMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 mr-2" />
                  Create Task
                </>
              )}
            </Button>
          </div>
        </form>
    </div>
  );
}