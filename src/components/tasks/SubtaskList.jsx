import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { cn } from '@/lib/utils';
import {
  Plus,
  CheckCircle2,
  Circle,
  ChevronRight,
  MoreHorizontal,
  Trash2,
  Edit,
  GripVertical
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import FileUpload from '@/components/common/FileUpload';

const priorityConfig = {
  critical: { label: 'Critical', color: 'bg-red-100 text-red-700' },
  high: { label: 'High', color: 'bg-orange-100 text-orange-700' },
  medium: { label: 'Medium', color: 'bg-blue-100 text-blue-700' },
  low: { label: 'Low', color: 'bg-slate-100 text-slate-700' },
};

export default function SubtaskList({ parentTaskId, projectId, subtasks = [], users = [] }) {
  const [isAdding, setIsAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState('medium');
  const [newAssignee, setNewAssignee] = useState('');
  const [newAttachments, setNewAttachments] = useState([]);
  const queryClient = useQueryClient();

  const createSubtaskMutation = useMutation({
    mutationFn: (data) => base44.entities.Task.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subtasks', parentTaskId] });
      setNewTitle('');
      setNewPriority('medium');
      setNewAssignee('');
      setNewAttachments([]);
      setIsAdding(false);
    },
  });

  const updateSubtaskMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Task.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subtasks', parentTaskId] });
    },
  });

  const deleteSubtaskMutation = useMutation({
    mutationFn: (id) => base44.entities.Task.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subtasks', parentTaskId] });
    },
  });

  const handleAddSubtask = () => {
    if (!newTitle.trim()) return;
    createSubtaskMutation.mutate({
      title: newTitle.trim(),
      parent_task_id: parentTaskId,
      project_id: projectId,
      task_type: 'subtask',
      status: 'todo',
      priority: newPriority,
      assignee_email: newAssignee || null,
      attachments: newAttachments,
    });
  };

  const handleToggleStatus = (subtask) => {
    const newStatus = subtask.status === 'done' ? 'todo' : 'done';
    updateSubtaskMutation.mutate({ id: subtask.id, data: { status: newStatus } });
  };

  const completedCount = subtasks.filter(s => s.status === 'done').length;
  const progress = subtasks.length > 0 ? Math.round((completedCount / subtasks.length) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Progress Header */}
      {subtasks.length > 0 && (
        <div className="flex items-center gap-3">
          <Progress value={progress} className="flex-1 h-2" />
          <span className="text-sm text-slate-500 whitespace-nowrap">
            {completedCount}/{subtasks.length} done
          </span>
        </div>
      )}

      {/* Subtask List */}
      <div className="space-y-2">
        {subtasks.map((subtask) => (
          <div
            key={subtask.id}
            className={cn(
              "flex items-center gap-3 p-3 rounded-lg border border-slate-100 hover:border-slate-200 group bg-white",
              subtask.status === 'done' && "bg-slate-50"
            )}
          >
            <button
              onClick={() => handleToggleStatus(subtask)}
              className="flex-shrink-0"
            >
              {subtask.status === 'done' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              ) : (
                <Circle className="w-5 h-5 text-slate-300 hover:text-slate-400" />
              )}
            </button>

            <Link 
              to={createPageUrl(`TaskDetail?id=${subtask.id}`)}
              className="flex-1 min-w-0"
            >
              <span className={cn(
                "text-sm font-medium hover:text-indigo-600",
                subtask.status === 'done' && "line-through text-slate-500"
              )}>
                {subtask.title}
              </span>
            </Link>

            <div className="flex items-center gap-2">
              <Badge className={cn("text-xs", (priorityConfig[subtask.priority] || priorityConfig['medium'])?.color)}>
                {subtask.priority || 'medium'}
              </Badge>
              
              {subtask.assignee_email && (
                <span className="text-xs text-slate-400">{subtask.assignee_email.split('@')[0]}</span>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="w-7 h-7 opacity-0 group-hover:opacity-100">
                    <MoreHorizontal className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link to={createPageUrl(`EditTask?id=${subtask.id}`)}>
                      <Edit className="w-4 h-4 mr-2" />
                      Edit
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem 
                    className="text-red-600"
                    onClick={() => deleteSubtaskMutation.mutate(subtask.id)}
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        ))}
      </div>

      {/* Add Subtask Form */}
      {isAdding ? (
        <div className="p-3 border border-slate-200 rounded-lg space-y-3 bg-slate-50">
          <Input
            placeholder="Subtask title..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAddSubtask();
              if (e.key === 'Escape') setIsAdding(false);
            }}
          />
          <div className="flex gap-2">
            <Select value={newPriority} onValueChange={setNewPriority}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
              </SelectContent>
            </Select>
            <Select value={newAssignee} onValueChange={setNewAssignee}>
              <SelectTrigger className="flex-1">
                <SelectValue placeholder="Assignee (optional)" />
              </SelectTrigger>
              <SelectContent>
                {users.map(u => (
                  <SelectItem key={u.email} value={u.email}>
                    {u.full_name || u.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <FileUpload
            files={newAttachments}
            onUpload={(file) => setNewAttachments(prev => [...prev, file])}
            onRemove={(i) => setNewAttachments(prev => prev.filter((_, idx) => idx !== i))}
            compact
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={handleAddSubtask} disabled={!newTitle.trim()}>
              Add Subtask
            </Button>
            <Button size="sm" variant="outline" onClick={() => setIsAdding(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button 
          variant="outline" 
          size="sm" 
          onClick={() => setIsAdding(true)}
          className="w-full border-dashed"
        >
          <Plus className="w-4 h-4 mr-2" />
          Add Subtask
        </Button>
      )}
    </div>
  );
}