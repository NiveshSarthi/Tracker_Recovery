import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, UserPlus } from 'lucide-react';

export default function AssignLeadDialog({ open, onOpenChange, lead, users, currentUser, onSuccess }) {
  const [assignee, setAssignee] = useState(lead?.assigned_to || currentUser?.email || '');
  const [note, setNote] = useState('');

  const queryClient = useQueryClient();
  
  const isAdmin = currentUser?.role === 'admin';

  const assignMutation = useMutation({
    mutationFn: async () => {
      await base44.entities.Lead.update(lead.id, {
        assigned_to: assignee,
      });

      // Log activity
      await base44.entities.RELeadActivity.create({
        lead_id: lead.id,
        activity_type: 'Assignment',
        description: note || `Assigned to ${assignee}`,
        actor_email: currentUser?.email,
      });

      // Create notification for assigned user
      await base44.entities.Notification.create({
        user_email: assignee,
        type: 'task_assigned',
        title: 'New Lead Assigned',
        message: `You have been assigned a new lead: ${lead.lead_name || lead.name}`,
        link: `/LeadDetail?id=${lead.id}`,
        read: false
      });

      return { ...lead, assigned_to: assignee };
    },
    onSuccess: (updatedLead) => {
      queryClient.invalidateQueries({ queryKey: ['leads-management'] });
      queryClient.invalidateQueries({ queryKey: ['lead-activities'] });
      onSuccess?.(updatedLead);
      setNote('');
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Assign Lead</DialogTitle>
          <DialogDescription>
            Assign this lead to a team member
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>Assign To *</Label>
            {isAdmin ? (
              <Select value={assignee} onValueChange={setAssignee}>
                <SelectTrigger>
                  <SelectValue placeholder="Select user" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={currentUser?.email}>
                    Myself ({currentUser?.email})
                  </SelectItem>
                  {users
                    .filter(u => u.email !== currentUser?.email)
                    .map(user => (
                      <SelectItem key={user.email} value={user.email}>
                        {user.full_name || user.email}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            ) : (
              <Input 
                value={currentUser?.email || ''} 
                disabled 
                className="bg-slate-100"
              />
            )}
          </div>

          <div className="space-y-2">
            <Label>Note (Optional)</Label>
            <Textarea
              placeholder="Add a note about this assignment..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={assignMutation.isPending}>
            Cancel
          </Button>
          <Button onClick={() => assignMutation.mutate()} disabled={!assignee || assignMutation.isPending}>
            {assignMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Assigning...
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4 mr-2" />
                Assign
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}