import React, { useState, useEffect, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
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
import { Loader2, User, AlertCircle, X, Plus } from 'lucide-react';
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

export default function LogSalesActivityDialog({ user, className }) {
  const [open, setOpen] = useState(false);
  const [onBehalfOf, setOnBehalfOf] = useState('self');
  const [type, setType] = useState('walk_in');
  const [duplicateDialogOpen, setDuplicateDialogOpen] = useState(false);
  const [existingLead, setExistingLead] = useState(null);
  const [formData, setFormData] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    source: 'walk_in',
    property_interest: '',
    property_type: 'residential',
    walk_in_at: [],
    deal_value: '',
    follow_up_date: '',
    status: 'new',
    lead_type: 'fresh_lead',
    lead_quality: '',
    builder_email: '',
    notes: ''
  });
  const [walkInInput, setWalkInInput] = useState('');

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
    queryFn: () => base44.entities.Builder.list('builder_name', 1000),
    enabled: !!user,
  });

  const allUsers = useMemo(() => [
    ...users,
    ...invitations
      .filter(inv => !users.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
      .map(inv => ({
        id: inv.id,
        email: inv.email,
        full_name: inv.full_name || inv.email?.split('@')[0],
        department_id: inv.department_id,
        user_category: inv.user_category
      }))
  ], [users, invitations]);

  const currentUserData = useMemo(() => {
    if (onBehalfOf === 'self') {
      return allUsers.find(u => u.email?.toLowerCase() === user?.email?.toLowerCase());
    }
    return allUsers.find(u => u.email?.toLowerCase() === onBehalfOf?.toLowerCase());
  }, [onBehalfOf, allUsers, user]);

  const targetEmail = (currentUserData?.email || user?.email)?.toLowerCase();

  const userBuilders = useMemo(() => {
    if (!buildersData || buildersData.length === 0) return [];
    
    const activeBuilders = buildersData.filter(b => b.is_active !== false);
    
    if (user?.role === 'admin') {
      return activeBuilders;
    }
    
    return activeBuilders.filter(builder => {
      if (!builder.assigned_users || !Array.isArray(builder.assigned_users)) return false;
      return builder.assigned_users.some(email => email?.toLowerCase() === targetEmail);
    });
  }, [buildersData, user?.role, targetEmail]);

  const salesDeptIds = departments.filter(d => d.name?.toLowerCase().includes('sales')).map(d => d.id);
  const salesUsers = allUsers.filter(u => 
    u.department_id && 
    salesDeptIds.includes(u.department_id) &&
    u.active !== false
  );

  const { data: existingActivities = [] } = useQuery({
    queryKey: ['sales-activities-check'],
    queryFn: () => base44.entities.SalesActivity.filter({}, '-date', 5000),
  });

  const logActivityMutation = useMutation({
    mutationFn: async (data) => {
      const targetUserEmail = onBehalfOf === 'self' ? user.email : onBehalfOf;
      
      const currentUser = allUsers.find(u => u.email?.toLowerCase() === targetUserEmail?.toLowerCase());
      const hasManager = currentUser?.reports_to && currentUser.reports_to !== '' && currentUser.reports_to !== 'none';
      const reportingOfficer = hasManager ? allUsers.find(u => u.email?.toLowerCase() === currentUser.reports_to?.toLowerCase()) : null;

      let initialStatus;
      if (data.builder_email) {
        initialStatus = 'pending_builder';
      } else if (hasManager) {
        initialStatus = 'pending';
      } else {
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

      if (data.builder_email) {
        await base44.entities.Notification.create({
          user_email: data.builder_email,
          type: 'review_requested',
          title: 'Builder Verification Required',
          message: `Sales activity from ${currentUser?.full_name || targetUserEmail} requires your verification.`,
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
        toast.success(`Sales Activity logged successfully. Forwarded to ${reportingOfficer.full_name || reportingOfficer.email}`);
      } else {
        toast.success('Sales Activity logged successfully.');
      }
      
      setFormData({
        customer_name: '',
        customer_phone: '',
        customer_email: '',
        source: 'walk_in',
        property_interest: '',
        property_type: 'residential',
        walk_in_at: [],
        deal_value: '',
        follow_up_date: '',
        status: 'new',
        lead_type: 'fresh_lead',
        lead_quality: '',
        builder_email: '',
        notes: ''
      });
      setWalkInInput('');
      setType('walk_in');
      setOnBehalfOf('self');
      setOpen(false);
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
    
    if (!formData.customer_name || !formData.customer_phone) {
      toast.error('Lead Name and Phone are required');
      return;
    }
    
    if (formData.status === 'follow_up' && !formData.follow_up_date) {
      toast.error('Follow-up Date is required when status is Follow Up');
      return;
    }
    
    if ((formData.status === 'negotiation' || formData.status === 'follow_up') && !formData.property_type) {
      toast.error('Property Type is required for Negotiation or Follow Up status');
      return;
    }

    if (type === 'closure' && !formData.deal_value) {
      toast.error('Deal Value is required for Closure/Booking');
      return;
    }
    
    const duplicate = checkDuplicate();
    if (duplicate) {
      setExistingLead(duplicate);
      setDuplicateDialogOpen(true);
      return;
    }
    
    logActivityMutation.mutate(formData);
  };

  const handleConfirmDuplicate = () => {
    setDuplicateDialogOpen(false);
    logActivityMutation.mutate(formData);
  };

  const handleWalkInKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const value = walkInInput.trim();
      if (value && !formData.walk_in_at.includes(value)) {
        setFormData({
          ...formData,
          walk_in_at: [...formData.walk_in_at, value]
        });
        setWalkInInput('');
      }
    }
  };

  const removeWalkInTag = (tagToRemove) => {
    setFormData({
      ...formData,
      walk_in_at: formData.walk_in_at.filter(tag => tag !== tagToRemove)
    });
  };

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button className={className}>
            <Plus className="w-4 h-4 mr-2" />
            Log Sales Activity
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-3xl max-h-[90vh] p-0">
          <DialogHeader className="px-6 pt-6 pb-4 border-b bg-gradient-to-r from-indigo-50 to-purple-50">
            <DialogTitle className="text-xl">Log Sales Activity</DialogTitle>
            <DialogDescription>Fill in all required fields marked with asterisk (*)</DialogDescription>
          </DialogHeader>
          
          <ScrollArea className="max-h-[calc(90vh-180px)] px-6">
            <form id="sales-activity-form" onSubmit={handleSubmit} className="space-y-4 py-4">
              {user?.role === 'admin' && (
                <div className="space-y-2 p-4 bg-amber-50 border border-amber-200 rounded-lg">
                  <Label className="text-amber-900 font-semibold">Created on behalf of</Label>
                  <Select value={onBehalfOf} onValueChange={setOnBehalfOf}>
                    <SelectTrigger className="bg-white">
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
                  <p className="text-xs text-amber-700">Admin privilege: Log activity for any sales member</p>
                </div>
              )}

              <div className="space-y-2">
                <Label className="font-semibold">Activity Type *</Label>
                <Select value={type} onValueChange={setType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="walk_in">Walk-In</SelectItem>
                    <SelectItem value="closure">Closure / Booking</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-slate-500">Walk-In for new visits | Closure for completed deals</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="font-semibold">Lead Name *</Label>
                  <Input
                    required
                    value={formData.customer_name}
                    onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
                    placeholder="Full name of customer"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="font-semibold">Phone *</Label>
                  <Input
                    required
                    value={formData.customer_phone}
                    onChange={(e) => setFormData({ ...formData, customer_phone: e.target.value })}
                    placeholder="Contact number"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Email (Optional)</Label>
                <Input
                  type="email"
                  value={formData.customer_email}
                  onChange={(e) => setFormData({ ...formData, customer_email: e.target.value })}
                  placeholder="customer@example.com"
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
              </div>

              <div className="space-y-2">
                <Label>Lead Quality - RM Feedback (Optional)</Label>
                <Select value={formData.lead_quality} onValueChange={(v) => setFormData({ ...formData, lead_quality: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select lead quality" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="genuine">✓ Genuine</SelectItem>
                    <SelectItem value="not_genuine">✗ Not Genuine</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Builder (Optional)</Label>
                <Select 
                  value={formData.builder_email || 'none'} 
                  onValueChange={(v) => setFormData({ ...formData, builder_email: v === 'none' ? '' : v })}
                >
                  <SelectTrigger>
                    <SelectValue 
                      placeholder={userBuilders.length === 0 ? "No builders assigned to you" : "Select builder if applicable"} 
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">— None —</SelectItem>
                    {userBuilders.map(builder => (
                      <SelectItem key={builder.id} value={builder.email}>
                        {builder.builder_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {userBuilders.length === 0 ? (
                  <p className="text-xs text-amber-600 font-medium">⚠️ No builders assigned to you</p>
                ) : (
                  <p className="text-xs text-slate-500">✓ {userBuilders.length} builder(s) available</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Project / Requirement</Label>
                  <Input
                    value={formData.property_interest}
                    onChange={(e) => setFormData({ ...formData, property_interest: e.target.value })}
                    placeholder="Project name or requirement"
                  />
                </div>
                <div className="space-y-2">
                  <Label>
                    Type of Property
                    {(formData.status === 'negotiation' || formData.status === 'follow_up') && <span className="text-red-500"> *</span>}
                  </Label>
                  <Select 
                    value={formData.property_type} 
                    onValueChange={(v) => setFormData({ ...formData, property_type: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="residential">🏘️ Residential</SelectItem>
                      <SelectItem value="commercial">🏢 Commercial</SelectItem>
                      <SelectItem value="others">📦 Others</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Walk-in At (Optional)</Label>
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2 min-h-[40px] p-2 border rounded-md bg-slate-50">
                    {formData.walk_in_at.map((tag, index) => (
                      <span 
                        key={index} 
                        className="inline-flex items-center gap-1 px-2 py-1 bg-indigo-100 text-indigo-700 rounded-md text-sm"
                      >
                        {tag}
                        <button 
                          type="button"
                          onClick={() => removeWalkInTag(tag)}
                          className="hover:text-indigo-900"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <Input
                    value={walkInInput}
                    onChange={(e) => setWalkInInput(e.target.value)}
                    onKeyDown={handleWalkInKeyDown}
                    placeholder="Type and press Enter (e.g., Office, Site Visit)"
                  />
                </div>
              </div>

              {type === 'closure' && (
                <div className="space-y-2 p-3 bg-green-50 border border-green-200 rounded-lg">
                  <Label className="font-semibold text-green-900">Deal Value *</Label>
                  <Input
                    type="number"
                    required={type === 'closure'}
                    className="bg-white"
                    value={formData.deal_value}
                    onChange={(e) => setFormData({ ...formData, deal_value: e.target.value })}
                    placeholder="Enter deal amount"
                  />
                </div>
              )}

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
                  <Label>
                    Follow-up Date 
                    {formData.status === 'follow_up' && <span className="text-red-500"> *</span>}
                  </Label>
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
                  placeholder="Additional remarks..."
                  rows={3}
                  className="resize-none"
                />
              </div>
            </form>
          </ScrollArea>

          <DialogFooter className="px-6 py-4 border-t">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button 
              type="submit" 
              form="sales-activity-form"
              disabled={logActivityMutation.isPending} 
              className="bg-indigo-600 hover:bg-indigo-700"
            >
              {logActivityMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Log Activity
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={duplicateDialogOpen} onOpenChange={setDuplicateDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-500" />
              Duplicate Lead Found
            </AlertDialogTitle>
            <AlertDialogDescription>
              This lead already exists with phone: <strong>{formData.customer_phone}</strong>
              <br /><br />
              Existing lead: <strong>{existingLead?.customer_name}</strong>
              <br /><br />
              Continue creating a new entry?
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
    </>
  );
}