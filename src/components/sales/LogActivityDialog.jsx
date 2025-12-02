import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Plus, Loader2 } from 'lucide-react';
import { format } from 'date-fns';

export default function LogActivityDialog({ user, className }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState('walk_in');
  const [formData, setFormData] = useState({
    customer_name: '',
    deal_value: '',
    notes: ''
  });

  const queryClient = useQueryClient();

  const logActivityMutation = useMutation({
    mutationFn: async (data) => {
      await base44.entities.SalesActivity.create({
        user_email: user.email,
        type: type,
        date: new Date().toISOString(),
        ...data,
        deal_value: data.deal_value ? parseFloat(data.deal_value) : 0
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-activities'] });
      setOpen(false);
      setFormData({ customer_name: '', deal_value: '', notes: '' });
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    logActivityMutation.mutate(formData);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className={className}>
          <Plus className="w-4 h-4 mr-2" />
          Log Sales Activity
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log Sales Activity</DialogTitle>
          <DialogDescription>
            Record a new walk-in or deal closure.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Activity Type</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="walk_in">Walk-In</SelectItem>
                <SelectItem value="closure">Deal Closure</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Customer Name</Label>
            <Input
              required
              value={formData.customer_name}
              onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
              placeholder="Enter customer name"
            />
          </div>

          {type === 'closure' && (
            <div className="space-y-2">
              <Label>Deal Value</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                required
                value={formData.deal_value}
                onChange={(e) => setFormData({ ...formData, deal_value: e.target.value })}
                placeholder="0.00"
              />
            </div>
          )}

          <div className="space-y-2">
            <Label>Notes</Label>
            <Textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Additional details..."
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={logActivityMutation.isPending}>
              {logActivityMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Save Activity
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}