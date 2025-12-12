import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation } from '@tanstack/react-query';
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
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';

export default function BulkAssignDialog({ open, onOpenChange, selectedLeads = [], allLeads = [], users = [], onSuccess }) {
  const [assignToEmail, setAssignToEmail] = useState('');

  const bulkAssignMutation = useMutation({
    mutationFn: async ({ leadIds, email }) => {
      const promises = leadIds.map(id =>
        base44.entities.Lead.update(id, { assigned_to_email: email })
      );
      await Promise.all(promises);
    },
    onSuccess: () => {
      toast.success(`${selectedLeads.length} leads assigned successfully`);
      onSuccess?.();
      onOpenChange(false);
      setAssignToEmail('');
    },
    onError: (error) => {
      toast.error('Failed to assign leads');
    }
  });

  const handleAssign = () => {
    if (!assignToEmail) {
      toast.error('Please select a team member');
      return;
    }
    bulkAssignMutation.mutate({ leadIds: selectedLeads, email: assignToEmail });
  };

  const selectedLeadObjects = allLeads.filter(l => selectedLeads.includes(l.id));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-indigo-600" />
            Bulk Assign Leads
          </DialogTitle>
          <DialogDescription>
            Assign {selectedLeads.length} selected lead{selectedLeads.length !== 1 ? 's' : ''} to a team member
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>Assign To</Label>
            <Select value={assignToEmail} onValueChange={setAssignToEmail}>
              <SelectTrigger>
                <SelectValue placeholder="Select team member" />
              </SelectTrigger>
              <SelectContent>
                {users.map(user => (
                  <SelectItem key={user.email} value={user.email}>
                    {user.full_name || user.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="bg-slate-50 rounded-lg p-3 max-h-48 overflow-y-auto">
            <p className="text-xs font-medium text-slate-500 mb-2">Selected Leads:</p>
            <div className="space-y-1">
              {selectedLeadObjects.slice(0, 5).map(lead => (
                <div key={lead.id} className="text-sm text-slate-700">
                  • {lead.name} - {lead.phone}
                </div>
              ))}
              {selectedLeadObjects.length > 5 && (
                <p className="text-xs text-slate-500 mt-2">
                  + {selectedLeadObjects.length - 5} more
                </p>
              )}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleAssign}
            disabled={!assignToEmail || bulkAssignMutation.isPending}
            className="bg-indigo-600 hover:bg-indigo-700"
          >
            {bulkAssignMutation.isPending ? 'Assigning...' : 'Assign Leads'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}