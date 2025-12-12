import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Users } from 'lucide-react';
import { toast } from 'sonner';

export default function InventoryAssignDialog({ open, onOpenChange, selectedLeads, leads, users, onSuccess }) {
  const [assignTo, setAssignTo] = useState('');
  const [notes, setNotes] = useState('');
  
  const queryClient = useQueryClient();

  const { data: user } = useQuery({
    queryKey: ['current-user-assign'],
    queryFn: () => base44.auth.me(),
  });

  const assignMutation = useMutation({
    mutationFn: async () => {
      const assignmentDate = new Date().toISOString();
      
      // Update leads
      await Promise.all(
        selectedLeads.map(id =>
          base44.entities.InventoryLead.update(id, {
            assigned_to: assignTo,
            assigned_by: user?.email,
            assigned_date: assignmentDate,
          })
        )
      );

      // Create assignment records
      await Promise.all(
        selectedLeads.map(id =>
          base44.entities.InventoryAssignment.create({
            lead_id: id,
            assigned_to: assignTo,
            assigned_by: user?.email,
            assignment_type: 'manual',
            assignment_date: assignmentDate,
            notes,
          })
        )
      );

      // Log activities
      await Promise.all(
        selectedLeads.map(id =>
          base44.entities.InventoryActivityLog.create({
            lead_id: id,
            action: 'assigned',
            actor_email: user?.email,
            after_value: { assigned_to: assignTo },
            timestamp: assignmentDate,
            notes,
          })
        )
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory-leads'] });
      toast.success(`${selectedLeads.length} lead(s) assigned successfully`);
      onSuccess?.();
      setAssignTo('');
      setNotes('');
    },
  });

  const handleAssign = () => {
    if (!assignTo) {
      toast.error('Please select a user to assign to');
      return;
    }
    assignMutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Assign Leads</DialogTitle>
          <DialogDescription>
            Assign {selectedLeads.length} lead{selectedLeads.length > 1 ? 's' : ''} to a team member
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>Assign To *</Label>
            <Select value={assignTo} onValueChange={setAssignTo}>
              <SelectTrigger>
                <SelectValue placeholder="Select user" />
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

          <div className="space-y-2">
            <Label>Notes (Optional)</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add assignment notes..."
              rows={3}
            />
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div className="text-sm text-blue-900">
              <strong>{selectedLeads.length}</strong> lead{selectedLeads.length > 1 ? 's' : ''} will be assigned
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleAssign} disabled={assignMutation.isPending || !assignTo}>
            {assignMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Assigning...
              </>
            ) : (
              <>
                <Users className="w-4 h-4 mr-2" />
                Assign Leads
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}