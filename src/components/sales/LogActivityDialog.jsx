// UPDATED v2: Lead Name*, Phone*, Lead Type dropdown, conditional Follow-up Date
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
import { Plus, Loader2, User, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { getUserDisplayName } from '@/components/utils/userDisplay';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export default function LogActivityDialog({ user, className }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState('walk_in');
  const [onBehalfOf, setOnBehalfOf] = useState('self');
  const [duplicateDialogOpen, setDuplicateDialogOpen] = useState(false);
  const [existingLead, setExistingLead] = useState(null);
  const [formData, setFormData] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    source: 'walk_in',
    property_interest: '',
    deal_value: '',
    follow_up_date: '',
    status: 'new',
    lead_type: 'fresh_lead',
    builder_email: '',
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

  const { data: buildersData = [] } = useQuery({
    queryKey: ['builders'],
    queryFn: () => base44.entities.Builder.filter({ is_active: true }, 'builder_name'),
  });

  // Filter builders assigned to current user
  const currentUserData = onBehalfOf === 'self' 
    ? users.find(u => u.email?.toLowerCase() === user?.email?.toLowerCase())
    : users.find(u => u.email?.toLowerCase() === onBehalfOf?.toLowerCase());
  
  const userBuilderIds = currentUserData?.builder_ids || [];
  const userBuilders = buildersData.filter(b => userBuilderIds.includes(b.id));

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



  const { data: existingActivities = [] } = useQuery({
    queryKey: ['sales-activities-check'],
    queryFn: () => base44.entities.SalesActivity.filter({}, '-date', 5000),
  });

  const logActivityMutation = useMutation({
    mutationFn: async (data) => {
      const targetUserEmail = onBehalfOf === 'self' ? user.email : onBehalfOf;
      
      // Check if user reports to someone (case insensitive email match)
      const currentUserData = allUsers.find(u => u.email?.toLowerCase() === targetUserEmail?.toLowerCase());
      // Ensure we treat empty string as no manager
      const hasManager = currentUserData?.reports_to && currentUserData.reports_to !== '' && currentUserData.reports_to !== 'none';
      const reportingOfficer = hasManager ? allUsers.find(u => u.email?.toLowerCase() === currentUserData.reports_to?.toLowerCase()) : null;

      // Determine initial status based on builder selection
      let initialStatus;
      if (data.builder_email) {
        // If builder selected, goes to builder first
        initialStatus = 'pending_builder';
      } else if (hasManager) {
        // No builder but has manager, goes directly to manager
        initialStatus = 'pending';
      } else {
        // No builder and no manager, needs assignment
        initialStatus = 'pending_assignment';
      }

      const activityData = await base44.entities.SalesActivity.create({
        user_email: targetUserEmail,
        created_on_behalf_of: onBehalfOf !== 'self' ? targetUserEmail : null,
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
            note: data.builder_email ? 'Activity submitted for builder verification' : 'Activity created'
          }
        ]
      });

      // Send notification to builder if selected
      if (data.builder_email) {
        await base44.entities.Notification.create({
          user_email: data.builder_email,
          type: 'review_requested',
          title: 'Builder Verification Required',
          message: `Sales activity from ${currentUserData?.full_name || targetUserEmail} requires your verification.`,
          read: false
        });
      }

      return { hasManager, reportingOfficer, hasBuilder: !!data.builder_email };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['sales-activities'] });
      queryClient.invalidateQueries({ queryKey: ['my-sales-activities'] });
      queryClient.invalidateQueries({ queryKey: ['all-sales-activities'] });
      queryClient.invalidateQueries({ queryKey: ['sales-activities-check'] });
      queryClient.invalidateQueries({ queryKey: ['sales-hierarchy'] });
      
      const { hasManager, reportingOfficer, hasBuilder } = data;
      
      if (hasBuilder) {
        toast.success('Sales Activity logged successfully. Sent to Builder for verification.');
      } else if (hasManager && reportingOfficer) {
        toast.success(`Sales Activity logged successfully. This has been forwarded to your Reporting Officer: ${reportingOfficer.full_name || reportingOfficer.email}`);
      } else {
        toast.success('Sales Activity logged successfully.');
      }
      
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
        lead_type: 'fresh_lead',
        builder_email: '',
        notes: ''
      });
      setOnBehalfOf('self');
    },
  });

  const checkDuplicate = () => {
    if (!formData.customer_phone || formData.customer_phone.trim() === '') return false;
    
    const duplicate = existingActivities.find(
      activity => activity.customer_phone === formData.customer_phone
    );
    
    return duplicate;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    
    // Validate required fields
    if (!formData.customer_name || !formData.customer_phone) {
      toast.error('Lead Name and Phone are required');
      return;
    }
    
    // Validate follow-up date if status is follow_up
    if (formData.status === 'follow_up' && !formData.follow_up_date) {
      toast.error('Follow-up Date is required when status is Follow Up');
      return;
    }
    
    // Check for duplicate
    const duplicate = checkDuplicate();
    if (duplicate) {
      setExistingLead(duplicate);
      setDuplicateDialogOpen(true);
      return;
    }
    
    // Submit
    logActivityMutation.mutate(formData);
  };

  const handleConfirmDuplicate = () => {
    setDuplicateDialogOpen(false);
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
            Record new walk-in or deal closure with lead details.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {user?.role === 'admin' && (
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
                      Myself ({getUserDisplayName(user)})
                    </div>
                  </SelectItem>
                  {salesUsers
                    .filter(u => u.email !== user?.email)
                    .map(u => (
                      <SelectItem key={u.email} value={u.email}>
                        {getUserDisplayName(u)}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Lead Name *</Label>
              <Input
                required
                value={formData.customer_name}
                onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
                placeholder="Enter lead name"
              />
            </div>
            <div className="space-y-2">
              <Label>Phone *</Label>
              <Input
                required
                value={formData.customer_phone}
                onChange={(e) => setFormData({ ...formData, customer_phone: e.target.value })}
                placeholder="Enter phone number"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Email</Label>
            <Input
              type="email"
              value={formData.customer_email}
              onChange={(e) => setFormData({ ...formData, customer_email: e.target.value })}
              placeholder="Enter email address"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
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
            <div className="space-y-2">
              <Label>Lead Type</Label>
              <Select value={formData.lead_type} onValueChange={(v) => setFormData({ ...formData, lead_type: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fresh_lead">Fresh Lead</SelectItem>
                  <SelectItem value="repeat_lead">Repeat Lead</SelectItem>
                  <SelectItem value="referral_lead">Referral Lead</SelectItem>
                  <SelectItem value="channel_partner_lead">Channel Partner Lead</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Builder (Optional)</Label>
              <Select value={formData.builder_email} onValueChange={(v) => setFormData({ ...formData, builder_email: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select builder if applicable" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={null}>None</SelectItem>
                  {userBuilders.map(builder => (
                    <SelectItem key={builder.id} value={builder.email}>
                      {builder.builder_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {userBuilders.length === 0 && (
                <p className="text-xs text-amber-600">No builders assigned to you</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Project / Requirement</Label>
            <Input
              value={formData.property_interest}
              onChange={(e) => setFormData({ ...formData, property_interest: e.target.value })}
              placeholder="Enter project or requirement details"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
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
                  <SelectItem value="on_hold">On Hold</SelectItem>
                  <SelectItem value="closed_won">Closed Won</SelectItem>
                  <SelectItem value="closed_lost">Closed Lost</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Follow-up Date {formData.status === 'follow_up' && '*'}</Label>
              <Input
                type="date"
                required={formData.status === 'follow_up'}
                value={formData.follow_up_date}
                onChange={(e) => setFormData({ ...formData, follow_up_date: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Notes (Optional)</Label>
            <Textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Add any notes..."
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={logActivityMutation.isPending} className="bg-indigo-600 hover:bg-indigo-700">
              {logActivityMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Log Activity
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>

      {/* Duplicate Check Alert Dialog */}
      <AlertDialog open={duplicateDialogOpen} onOpenChange={setDuplicateDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-500" />
              Duplicate Lead Found
            </AlertDialogTitle>
            <AlertDialogDescription>
              This lead already exists in the system with phone number: <strong>{formData.customer_phone}</strong>
              <br /><br />
              Existing lead: <strong>{existingLead?.customer_name}</strong>
              <br />
              Do you want to continue creating a new entry or update the existing record?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDuplicate} className="bg-indigo-600 hover:bg-indigo-700">
              Continue Anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}