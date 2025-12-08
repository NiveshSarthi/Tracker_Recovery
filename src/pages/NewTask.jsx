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
  Loader2,
  FileText
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import FileUpload from '@/components/common/FileUpload';
import CustomFieldsForm from '@/components/tasks/CustomFieldsForm';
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
  });
  const [tagInput, setTagInput] = useState('');
  const [user, setUser] = useState(null);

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

  const { data: usersFromEntity = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.entities.User.list(),
  });

  const { data: invitations = [] } = useQuery({
    queryKey: ['user-invitations'],
    queryFn: () => base44.entities.UserInvitation.list(),
  });

  // Combine users from User entity and accepted invitations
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
    const isActive = u.active !== false && u.status !== 'revoked'; // Filter out inactive users
    return matchesDepartment && matchesGroup && isActive;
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
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/20">
      <div className="max-w-5xl mx-auto p-6 lg:p-8">
        {/* Header */}
        <div className="mb-8">
          <Link 
            to={presetProjectId ? createPageUrl(`ProjectBoard?id=${presetProjectId}`) : createPageUrl('MyTasks')}
            className="inline-flex items-center gap-2 text-slate-600 hover:text-indigo-600 transition-colors mb-4"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-sm font-medium">Back</span>
          </Link>
          <div className="bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 rounded-2xl p-8 text-white shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h1 className="text-3xl font-bold mb-2 flex items-center gap-3">
                  <div className="p-2 bg-white/20 rounded-lg backdrop-blur-sm">
                    <Plus className="w-7 h-7" />
                  </div>
                  Create New Task
                </h1>
                <p className="text-white/90 text-sm">Fill in the details below to create and assign your task</p>
              </div>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Basic Information Section */}
          <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
            <div className="bg-gradient-to-r from-blue-500 to-cyan-500 px-6 py-4">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <FileText className="w-5 h-5" />
                Basic Information
              </h2>
            </div>
            <div className="p-6 lg:p-8 space-y-6">
              {/* Title */}
              <div className="space-y-2">
                <Label htmlFor="title" className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-indigo-500" />
                  Task Title <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="title"
                  placeholder="e.g., Implement user authentication system..."
                  value={formData.title}
                  onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                  className="text-lg h-12 border-2 focus:border-indigo-500"
                  required
                />
              </div>

              {/* Description */}
              <div className="space-y-2">
                <Label htmlFor="description" className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-purple-500" />
                  Description
                </Label>
                <Textarea
                  id="description"
                  placeholder="Add a detailed description of what needs to be done..."
                  value={formData.description}
                  onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                  rows={5}
                  className="border-2 focus:border-purple-500 resize-none"
                />
              </div>
            </div>
          </div>

          {/* Project & Organization Section */}
          <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
            <div className="bg-gradient-to-r from-emerald-500 to-teal-500 px-6 py-4">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Flag className="w-5 h-5" />
                Project & Organization
              </h2>
            </div>
            <div className="p-6 lg:p-8 space-y-6">

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label className="text-sm font-semibold text-slate-700">Project</Label>
                  <Select 
                    value={formData.project_id} 
                    onValueChange={(value) => setFormData(prev => ({ ...prev, project_id: value, group_id: '' }))}
                  >
                    <SelectTrigger className="h-11 border-2">
                      <SelectValue placeholder="Select project" />
                    </SelectTrigger>
                    <SelectContent>
                      {projects.map(project => (
                        <SelectItem key={project.id} value={project.id}>
                          <div className="flex items-center gap-2">
                            <div 
                              className="w-3 h-3 rounded-full"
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
                  <Label className="text-sm font-semibold text-slate-700">Group (Optional)</Label>
                  <Select 
                    value={formData.assigned_group_id || "none"} 
                    onValueChange={(value) => setFormData(prev => ({ ...prev, assigned_group_id: value === "none" ? '' : value }))}
                  >
                    <SelectTrigger className="h-11 border-2">
                      <SelectValue placeholder="Select group" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No Group</SelectItem>
                      {userGroups.map(group => (
                        <SelectItem key={group.id} value={group.id}>
                          <div className="flex items-center gap-2">
                            <div 
                              className="w-3 h-3 rounded-full"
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

              <div className="space-y-2">
                <Label className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                  <User className="w-4 h-4 text-teal-600" />
                  Assignees
                </Label>
                <UserMultiSelect
                  users={users}
                  departments={departments}
                  selectedEmails={formData.assignees}
                  onChange={(newAssignees) => setFormData(prev => ({ ...prev, assignees: newAssignees }))}
                  placeholder="Select team members to assign..."
                />
              </div>
            </div>
          </div>

          {/* Configuration Section */}
          <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
            <div className="bg-gradient-to-r from-orange-500 to-amber-500 px-6 py-4">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Flag className="w-5 h-5" />
                Task Configuration
              </h2>
            </div>
            <div className="p-6 lg:p-8 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-2">
                  <Label className="text-sm font-semibold text-slate-700">Task Type</Label>
                  <Select 
                    value={formData.task_type} 
                    onValueChange={(value) => setFormData(prev => ({ ...prev, task_type: value }))}
                  >
                    <SelectTrigger className="h-11 border-2">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="epic">🎯 Epic</SelectItem>
                      <SelectItem value="story">📖 Story</SelectItem>
                      <SelectItem value="task">✅ Task</SelectItem>
                      <SelectItem value="bug">🐛 Bug</SelectItem>
                      <SelectItem value="feature">✨ Feature</SelectItem>
                      <SelectItem value="improvement">📈 Improvement</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-semibold text-slate-700">Status</Label>
                  <Select 
                    value={formData.status} 
                    onValueChange={(value) => setFormData(prev => ({ ...prev, status: value }))}
                  >
                    <SelectTrigger className="h-11 border-2">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="backlog">📋 Backlog</SelectItem>
                      <SelectItem value="todo">📝 To Do</SelectItem>
                      <SelectItem value="in_progress">🚀 In Progress</SelectItem>
                      <SelectItem value="review">👀 Review</SelectItem>
                      <SelectItem value="done">✅ Done</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-semibold text-slate-700">Priority</Label>
                  <Select 
                    value={formData.priority} 
                    onValueChange={(value) => setFormData(prev => ({ ...prev, priority: value }))}
                  >
                    <SelectTrigger className="h-11 border-2">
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
            </div>
          </div>

          {/* Timeline & Estimates Section */}
          <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
            <div className="bg-gradient-to-r from-purple-500 to-pink-500 px-6 py-4">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <CalendarIcon className="w-5 h-5" />
                Timeline & Estimates
              </h2>
            </div>
            <div className="p-6 lg:p-8 space-y-6">

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label className="text-sm font-semibold text-slate-700">Start Date</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full h-11 justify-start text-left font-normal border-2",
                          !formData.start_date && "text-slate-500"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {formData.start_date ? format(new Date(formData.start_date), 'PPP') : 'Pick start date'}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={formData.start_date ? new Date(formData.start_date) : undefined}
                        onSelect={(date) => setFormData(prev => ({ 
                          ...prev, 
                          start_date: date ? format(date, 'yyyy-MM-dd') : '' 
                        }))}
                      />
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-semibold text-slate-700">Due Date</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full h-11 justify-start text-left font-normal border-2",
                          !formData.due_date && "text-slate-500"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {formData.due_date ? format(new Date(formData.due_date), 'PPP') : 'Pick due date'}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={formData.due_date ? new Date(formData.due_date) : undefined}
                        onSelect={(date) => setFormData(prev => ({ 
                          ...prev, 
                          due_date: date ? format(date, 'yyyy-MM-dd') : '' 
                        }))}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="estimated_hours" className="text-sm font-semibold text-slate-700">Estimated Hours</Label>
                  <Input
                    id="estimated_hours"
                    type="number"
                    min="0"
                    step="0.5"
                    placeholder="e.g., 4.5"
                    value={formData.estimated_hours}
                    onChange={(e) => setFormData(prev => ({ ...prev, estimated_hours: e.target.value }))}
                    className="h-11 border-2"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="story_points" className="text-sm font-semibold text-slate-700">Story Points</Label>
                  <Input
                    id="story_points"
                    type="number"
                    min="0"
                    placeholder="e.g., 5"
                    value={formData.story_points}
                    onChange={(e) => setFormData(prev => ({ ...prev, story_points: e.target.value }))}
                    className="h-11 border-2"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Additional Details Section */}
          <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
            <div className="bg-gradient-to-r from-rose-500 to-pink-500 px-6 py-4">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Tag className="w-5 h-5" />
                Additional Details
              </h2>
            </div>
            <div className="p-6 lg:p-8 space-y-6">
              {/* Tags */}
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-slate-700">Tags</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="Add a tag and press Enter..."
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                    className="h-11 border-2"
                  />
                  <Button type="button" variant="outline" onClick={handleAddTag} className="h-11">
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
                {formData.tags.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3 p-3 bg-slate-50 rounded-lg border-2 border-slate-100">
                    {formData.tags.map((tag, i) => (
                      <Badge key={i} variant="secondary" className="gap-1 px-3 py-1 text-sm">
                        {tag}
                        <X 
                          className="w-3 h-3 cursor-pointer hover:text-red-500" 
                          onClick={() => handleRemoveTag(tag)}
                        />
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              {/* Attachments */}
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-rose-600" />
                  Attachments
                </Label>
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
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-4 pb-4">
            <Link to={presetProjectId ? createPageUrl(`ProjectBoard?id=${presetProjectId}`) : createPageUrl('MyTasks')}>
              <Button type="button" variant="outline" size="lg" className="h-12 px-6">
                <X className="w-4 h-4 mr-2" />
                Cancel
              </Button>
            </Link>
            <Button 
              type="submit" 
              size="lg"
              className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white shadow-lg hover:shadow-xl transition-all h-12 px-8"
              disabled={createTaskMutation.isPending || !formData.title}
            >
              {createTaskMutation.isPending ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  Creating Task...
                </>
              ) : (
                <>
                  <Save className="w-5 h-5 mr-2" />
                  Create Task
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}