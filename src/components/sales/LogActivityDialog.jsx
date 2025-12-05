import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { Plus, Loader2, User } from 'lucide-react';

export default function LogActivityDialog({ user, className }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState('walk_in');
  const [onBehalfOf, setOnBehalfOf] = useState('self');
  const [formData, setFormData] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    source: 'walk_in',
    property_interest: '',
    deal_value: '',
    follow_up_date: '',
    status: 'new',
    notes: ''
  });

  const queryClient = useQueryClient();

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => base44.entities.Department.list(),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.entities.User.list('-created_date', 2000),
  });

  const { data: invitations = [] } = useQuery({
    queryKey: ['user-invitations'],
    queryFn: () => base44.entities.UserInvitation.filter({ status: 'accepted' }, '-created_date', 500),
  });

  // Get sales department users
  const salesDeptIds = departments.filter(d => d.name?.toLowerCase().includes('sales')).map(d => d.id);
  
  const allUsers = [
    ...users,
    ...invitations
      .filter(inv => !users.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
      .map(inv => ({
        id: inv.id,
        email: inv.email,
        full_name: inv.full_name || inv.email?.split('@')[0],
        department_id: inv.department_id,
      }))
  ];

  const salesUsers = allUsers.filter(u => 
    u.department_id && 
    salesDeptIds.includes(u.department_id) &&
    u.active !== false // Only show active users
  );

  const logActivityMutation = useMutation({
    mutationFn: async (data) => {
      const targetUserEmail = onBehalfOf === 'self' ? user.email : onBehalfOf;
      
      // Check if user reports to someone (case insensitive email match)
      const currentUserData = allUsers.find(u => u.email?.toLowerCase() === targetUserEmail?.toLowerCase());
      // Ensure we treat empty string as no manager
      const hasManager = currentUserData?.reports_to && currentUserData.reports_to !== '' && currentUserData.reports_to !== 'none';

      // If no manager, route to admins (pending_assignment), otherwise pending review
      const initialStatus = hasManager ? 'pending' : 'pending_assignment';

      await base44.functions.invoke('logSalesActivity', {
        target_user_email: targetUserEmail,
        created_on_behalf_of: onBehalfOf !== 'self' ? user.email : null,
        type: type,
        date: new Date().toISOString(),
        ...data,
        deal_value: data.deal_value ? parseFloat(data.deal_value) : 0,
        status: type === 'closure' ? 'closed_won' : data.status,
        approval_status: initialStatus,
        workflow_logs: [
          {
            action: 'submitted',
            actor_email: user.email,
            timestamp: new Date().toISOString(),
            note: 'Activity created'
          }
        ]
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-activities'] });
      queryClient.invalidateQueries({ queryKey: ['my-sales-activities'] });
      queryClient.invalidateQueries({ queryKey: ['all-sales-activities'] });
      setOpen(false);
      setFormData({
        customer_name: '',
        customer_phone: '',
        customer_email: '',
        source: 'walk_in',
        property_interest: '',
        deal_value: '',
        follow_up_date: '',
        status: 'new',
        notes: ''
      });
      setOnBehalfOf('self');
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
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Log Sales Activity</DialogTitle>
          <DialogDescription>
            Record a new walk-in or deal closure.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>Created on behalf of</Label>
            <Select value={onBehalfOf} onValueChange={setOnBehalfOf}>
              <SelectTrigger>
                <SelectValue placeholder="Select user" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="self">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4" />
                    Myself ({user?.full_name})
                  </div>
                </SelectItem>
                {salesUsers
                  .filter(u => u.email !== user?.email)
                  .map(u => (
                    <SelectItem key={u.email} value={u.email}>
                      {u.full_name || u.email}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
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
              <Label>Lead Source</Label>
              <Select value={formData.source} onValueChange={(v) => setFormData({ ...formData, source: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="walk_in">Walk-In</SelectItem>
                  <SelectItem value="referral">Referral</SelectItem>
                  <SelectItem value="online">Online</SelectItem>
                  <SelectItem value="phone">Phone</SelectItem>
                  <SelectItem value="social_media">Social Media</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Customer Name *</Label>
              <Input
                required
                value={formData.customer_name}
                onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
                placeholder="Enter customer name"
              />
            </div>
            <div className="space-y-2">
              <Label>Phone</Label>
              <Input
                value={formData.customer_phone}
                onChange={(e) => setFormData({ ...formData, customer_phone: e.target.value })}
                placeholder="Phone number"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Email</Label>
            <Input
              type="email"
              value={formData.customer_email}
              onChange={(e) => setFormData({ ...formData, customer_email: e.target.value })}
              placeholder="Email address"
            />
          </div>

          <div className="space-y-2">
            <Label>Property/Product Interest</Label>
            <Input
              value={formData.property_interest}
              onChange={(e) => setFormData({ ...formData, property_interest: e.target.value })}
              placeholder="Interest details"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            {type === 'closure' ? (
              <div className="space-y-2">
                <Label>Deal Value ($) *</Label>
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
            ) : (
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={formData.status} onValueChange={(v) => setFormData({ ...formData, status: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">New</SelectItem>
                    <SelectItem value="follow_up">Follow Up</SelectItem>
                    <SelectItem value="negotiation">Negotiation</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label>Follow-up Date</Label>
              <Input
                type="date"
                value={formData.follow_up_date}
                onChange={(e) => setFormData({ ...formData, follow_up_date: e.target.value })}
              />
            </div>
          </div>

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
            <Button type="submit" disabled={logActivityMutation.isPending} className="bg-indigo-600 hover:bg-indigo-700">
              {logActivityMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Save Activity
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}