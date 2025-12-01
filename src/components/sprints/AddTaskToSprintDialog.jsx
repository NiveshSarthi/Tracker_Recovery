import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { Search, Plus, Flag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';

const priorityConfig = {
  critical: { color: 'text-red-500' },
  high: { color: 'text-orange-500' },
  medium: { color: 'text-blue-500' },
  low: { color: 'text-slate-400' },
};

export default function AddTaskToSprintDialog({ open, onClose, backlogTasks, onAssign, users = [], departments = [] }) {
  const [search, setSearch] = useState('');
  const [selectedTasks, setSelectedTasks] = useState([]);
  const [selectedDepartment, setSelectedDepartment] = useState('all');
  const [selectedAssignee, setSelectedAssignee] = useState(null);

  const filteredUsers = users.filter(u => 
    selectedDepartment === 'all' || u.department_id === selectedDepartment
  );

  const filteredTasks = backlogTasks.filter(task => {
    if (!task.sprint_id && search) {
      return task.title.toLowerCase().includes(search.toLowerCase());
    }
    return !task.sprint_id;
  });

  const toggleTask = (taskId) => {
    setSelectedTasks(prev => 
      prev.includes(taskId) 
        ? prev.filter(id => id !== taskId)
        : [...prev, taskId]
    );
  };

  const handleAdd = () => {
    selectedTasks.forEach(taskId => {
      onAssign(taskId, selectedAssignee);
    });
    handleClose();
  };

  const handleClose = () => {
    setSelectedTasks([]);
    setSearch('');
    setSelectedDepartment('all');
    setSelectedAssignee(null);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add Tasks to Sprint</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Assignee Selection */}
          <div className="grid grid-cols-2 gap-4 p-4 bg-slate-50 rounded-lg border border-slate-100">
            <div className="space-y-2">
              <Label className="text-xs font-medium text-slate-500">Filter Department</Label>
              <Select 
                value={selectedDepartment} 
                onValueChange={(value) => {
                  setSelectedDepartment(value);
                  if (value !== 'all') {
                    const assignee = users.find(u => u.email === selectedAssignee);
                    if (assignee && assignee.department_id !== value) {
                      setSelectedAssignee(null);
                    }
                  }
                }}
              >
                <SelectTrigger className="h-9 bg-white">
                  <SelectValue placeholder="Department" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Departments</SelectItem>
                  {departments.map(d => (
                    <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-medium text-slate-500">Assign To (Optional)</Label>
              <Select 
                value={selectedAssignee || ''} 
                onValueChange={(value) => setSelectedAssignee(value || null)}
              >
                <SelectTrigger className="h-9 bg-white">
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={null}>Unassigned</SelectItem>
                  {filteredUsers.map(u => (
                    <SelectItem key={u.email} value={u.email}>{u.full_name || u.email}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              placeholder="Search backlog tasks..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="max-h-80 overflow-y-auto space-y-2">
            {filteredTasks.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">
                No tasks in backlog
              </div>
            ) : (
              filteredTasks.map(task => (
                <div 
                  key={task.id}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
                    selectedTasks.includes(task.id) 
                      ? "border-indigo-300 bg-indigo-50"
                      : "border-slate-200 hover:border-slate-300"
                  )}
                  onClick={() => toggleTask(task.id)}
                >
                  <Checkbox 
                    checked={selectedTasks.includes(task.id)}
                    onCheckedChange={() => toggleTask(task.id)}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{task.title}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <Flag className={cn("w-3 h-3", priorityConfig[task.priority]?.color)} />
                      <Badge variant="outline" className="text-xs">
                        {task.task_type}
                      </Badge>
                      {task.story_points && (
                        <span className="text-xs text-slate-500">{task.story_points} SP</span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button 
            onClick={handleAdd}
            disabled={selectedTasks.length === 0}
            className="bg-indigo-600 hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add {selectedTasks.length > 0 && `(${selectedTasks.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}