import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Users, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

export default function AssignLeadsDialog({ 
  open, 
  onOpenChange, 
  selectedLeads, 
  leads, 
  salesUsers,
  onSuccess 
}) {
  const [selectedUser, setSelectedUser] = useState('');
  const queryClient = useQueryClient();

  const assignMutation = useMutation({
    mutationFn: async (userEmail) => {
      const leadsToAssign = leads.filter(l => selectedLeads.includes(l.id));
      const currentUser = await base44.auth.me();
      
      for (const lead of leadsToAssign) {
        await base44.entities.Lead.update(lead.id, {
          assigned_to: userEmail,
          activity_log: [
            ...(lead.activity_log || []),
            {
              action: 'assigned',
              actor_email: currentUser.email,
              timestamp: new Date().toISOString(),
              note: `Assigned to ${salesUsers.find(u => u.email === userEmail)?.full_name || userEmail}`
            }
          ]
        });

        // Create notification
        await base44.entities.Notification.create({
          user_email: userEmail,
          type: 'task_assigned',
          title: 'New Lead Assigned',
          message: `New lead assigned: ${lead.lead_name}. Please contact and update status.`,
          read: false
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      toast.success(`${selectedLeads.length} lead(s) assigned successfully`);
      setSelectedUser('');
      onSuccess();
    },
    onError: () => {
      toast.error('Failed to assign leads');
    }
  });

  const handleAssign = () => {
    if (!selectedUser) {
      toast.error('Please select a team member');
      return;
    }
    assignMutation.mutate(selectedUser);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign Leads</DialogTitle>
          <DialogDescription>
            Assign {selectedLeads.length} selected lead(s) to a team member
          </DialogDescription>
        </DialogHeader>

        <div className="py-4 space-y-4">
          <div className="space-y-2">
            <Label>Assign to Team Member</Label>
            <Select value={selectedUser} onValueChange={setSelectedUser}>
              <SelectTrigger>
                <SelectValue placeholder="Select team member" />
              </SelectTrigger>
              <SelectContent>
                {salesUsers.map(u => (
                  <SelectItem key={u.email} value={u.email}>
                    {u.full_name || u.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button 
            onClick={handleAssign} 
            disabled={!selectedUser || assignMutation.isPending}
            className="bg-indigo-600 hover:bg-indigo-700"
          >
            {assignMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Assign Leads
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}