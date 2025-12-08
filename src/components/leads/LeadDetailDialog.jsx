import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Dialog,
  DialogContent,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Phone, 
  Mail, 
  Building, 
  MapPin, 
  Calendar,
  FileText,
  Activity,
  User,
  Save,
  Loader2,
  AlertCircle,
  MessageSquare
} from 'lucide-react';
import { toast } from 'sonner';
import { getUserDisplayByEmail } from '@/components/utils/userDisplay';

const statusConfig = {
  new: { label: 'New', color: 'bg-blue-100 text-blue-700' },
  contacted: { label: 'Contacted', color: 'bg-purple-100 text-purple-700' },
  follow_up: { label: 'Follow-Up', color: 'bg-amber-100 text-amber-700' },
  meeting_done: { label: 'Meeting Done', color: 'bg-indigo-100 text-indigo-700' },
  proposal: { label: 'Proposal', color: 'bg-cyan-100 text-cyan-700' },
  negotiation: { label: 'Negotiation', color: 'bg-orange-100 text-orange-700' },
  closed_won: { label: 'Closed Won', color: 'bg-emerald-100 text-emerald-700' },
  closed_lost: { label: 'Closed Lost', color: 'bg-red-100 text-red-700' }
};

export default function LeadDetailDialog({ lead, open, onOpenChange, salesUsers }) {
  const [editMode, setEditMode] = useState(false);
  const [formData, setFormData] = useState({});
  const [remarkText, setRemarkText] = useState('');
  const [addingRemark, setAddingRemark] = useState(false);
  const queryClient = useQueryClient();

  const { data: currentUser } = useQuery({
    queryKey: ['current-user'],
    queryFn: () => base44.auth.me(),
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => base44.entities.Department.list('name'),
  });

  // Check if user is sales member (non-admin)
  const salesDeptIds = departments.filter(d => d.name?.toLowerCase().includes('sales')).map(d => d.id);
  const isSalesMember = currentUser?.department_id && salesDeptIds.includes(currentUser.department_id) && currentUser?.role !== 'admin';

  // Only admin can edit if user is sales member
  const canEdit = !isSalesMember || currentUser?.role === 'admin';

  // Check if field is editable (admin can edit all, others can only edit non-imported fields)
  const isFieldEditable = (fieldName) => {
    if (currentUser?.role === 'admin') return true;
    if (!lead?.imported_fields || lead.imported_fields.length === 0) return true;
    return !lead.imported_fields.includes(fieldName);
  };



  React.useEffect(() => {
    if (lead) {
      setFormData({
        title: lead.title || '',
        lead_name: lead.lead_name || '',
        phone: lead.phone || '',
        email: lead.email || '',
        company: lead.company || '',
        status: lead.status || 'new',
        priority: lead.priority || 'medium',
        contact_status: lead.contact_status || 'not_contacted',
        feedback: lead.feedback || '',
        assigned_to: lead.assigned_to || '',
        property_interest: lead.property_interest || '',
        location: lead.location || '',
        follow_up_date: lead.follow_up_date || '',
        deal_value: lead.deal_value || 0,
        notes: lead.notes || ''
      });
      setEditMode(false);
      setRemarkText('');
      setAddingRemark(false);
    }
  }, [lead]);

  const updateMutation = useMutation({
    mutationFn: async (data) => {
      const activityLog = [...(lead.activity_log || [])];

      // Track contact status changes
      if (data.contact_status !== lead.contact_status) {
        activityLog.push({
          action: 'contact_status_changed',
          actor_email: currentUser?.email,
          timestamp: new Date().toISOString(),
          note: `Contact status changed from ${lead.contact_status} to ${data.contact_status}`
        });

        if (data.contact_status === 'contacted' && !lead.contacted_date) {
          data.contacted_date = new Date().toISOString();
        }
      }

      // Track lead status changes
      if (data.status !== lead.status) {
        activityLog.push({
          action: 'status_changed',
          actor_email: currentUser?.email,
          timestamp: new Date().toISOString(),
          note: `Status changed from ${lead.status} to ${data.status}`
        });

        if ((data.status === 'closed_won' || data.status === 'closed_lost') && !lead.closed_date) {
          data.closed_date = new Date().toISOString();
        }
      }

      // Track assignment changes
      if (data.assigned_to !== lead.assigned_to) {
        const assignedUser = salesUsers.find(u => u.email === data.assigned_to);
        activityLog.push({
          action: 'reassigned',
          actor_email: currentUser?.email,
          timestamp: new Date().toISOString(),
          note: `Reassigned to ${assignedUser?.full_name || data.assigned_to}`
        });
      }

      await base44.entities.Lead.update(lead.id, {
        ...data,
        activity_log: activityLog,
        last_activity_date: new Date().toISOString()
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['assigned-leads'] });
      toast.success('Lead updated successfully');
      setEditMode(false);
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to update lead');
    }
  });

  const addRemarkMutation = useMutation({
    mutationFn: async (remarkText) => {
      const activityLog = [...(lead.activity_log || [])];
      
      activityLog.push({
        action: 'remark_added',
        actor_email: currentUser?.email,
        timestamp: new Date().toISOString(),
        note: remarkText
      });

      await base44.entities.Lead.update(lead.id, {
        activity_log: activityLog,
        last_activity_date: new Date().toISOString()
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['assigned-leads'] });
      toast.success('Remark added successfully');
      setRemarkText('');
      setAddingRemark(false);
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to add remark');
    }
  });

  if (!lead) return null;

  const getInitials = (name) => name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '??';
  const getUserName = (email) => getUserDisplayByEmail(email, salesUsers);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <Avatar className="w-12 h-12">
                <AvatarFallback className="bg-indigo-100 text-indigo-600">
                  {getInitials(lead.lead_name)}
                </AvatarFallback>
              </Avatar>
              <div>
                <DialogTitle className="text-xl">{lead.lead_name}</DialogTitle>
                <div className="flex items-center gap-2 mt-1">
                  <Badge className={statusConfig[lead.status]?.color}>
                    {statusConfig[lead.status]?.label}
                  </Badge>
                  <Badge variant="outline">{lead.priority}</Badge>
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => window.location.href = `tel:${lead.phone}`}
              >
                <Phone className="w-4 h-4 mr-2" />
                Call Lead
              </Button>
              {canEdit && (
                <Button
                  size="sm"
                  variant={editMode ? 'outline' : 'default'}
                  onClick={() => editMode ? setEditMode(false) : setEditMode(true)}
                >
                  {editMode ? 'Cancel' : 'Edit'}
                </Button>
              )}
            </div>
          </div>
        </DialogHeader>

        <Tabs defaultValue="details" className="mt-6">
          <TabsList className="grid grid-cols-3 w-full">
            <TabsTrigger value="details">Lead Details</TabsTrigger>
            <TabsTrigger value="activity">Activity Log</TabsTrigger>
            <TabsTrigger value="remarks">Remarks</TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="space-y-6 mt-6">
            {editMode ? (
              isSalesMember ? (
                // Sales Member - Limited Edit Mode
                <div className="space-y-4">
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <p className="text-sm text-blue-900 font-medium">Sales Member View: You can only update Contact Status and Feedback</p>
                  </div>

                  <div className="space-y-2">
                    <Label>Contact Status *</Label>
                    <Select value={formData.contact_status} onValueChange={(v) => setFormData({ ...formData, contact_status: v })}>
                      <SelectTrigger className="h-11">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="not_contacted">Not Contacted</SelectItem>
                        <SelectItem value="not_interested">Not Interested</SelectItem>
                        <SelectItem value="not_picked">Not Picked</SelectItem>
                        <SelectItem value="switched_off">Switched Off</SelectItem>
                        <SelectItem value="connected">Connected</SelectItem>
                        <SelectItem value="follow_up">Follow Up</SelectItem>
                        <SelectItem value="wrong_number">Wrong Number</SelectItem>
                        <SelectItem value="out_of_network">Out of Network</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Feedback</Label>
                    <Textarea
                      value={formData.feedback}
                      onChange={(e) => setFormData({ ...formData, feedback: e.target.value })}
                      rows={4}
                      placeholder="Add your feedback about this lead..."
                    />
                  </div>

                  <Button
                    onClick={() => updateMutation.mutate(formData)}
                    disabled={updateMutation.isPending}
                    className="w-full bg-indigo-600 hover:bg-indigo-700"
                  >
                    {updateMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    <Save className="w-4 h-4 mr-2" />
                    Save Changes
                  </Button>
                </div>
              ) : (
                // Admin - Full Edit Mode
                <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Title / Label</Label>
                  <Input
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    disabled={!isFieldEditable('title')}
                    placeholder="e.g., Hot Lead, VIP Client, etc."
                  />
                  {!isFieldEditable('title') && (
                    <p className="text-xs text-amber-600">🔒 Imported field - Admin only</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Lead Name *</Label>
                    <Input
                      value={formData.lead_name}
                      onChange={(e) => setFormData({ ...formData, lead_name: e.target.value })}
                      disabled={!isFieldEditable('lead_name')}
                    />
                    {!isFieldEditable('lead_name') && (
                      <p className="text-xs text-amber-600">🔒 Imported field - Admin only</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>Phone *</Label>
                    <Input
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      disabled={!isFieldEditable('phone')}
                    />
                    {!isFieldEditable('phone') && (
                      <p className="text-xs text-amber-600">🔒 Imported field - Admin only</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      disabled={!isFieldEditable('email')}
                    />
                    {!isFieldEditable('email') && (
                      <p className="text-xs text-amber-600">🔒 Imported field - Admin only</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>Company</Label>
                    <Input
                      value={formData.company}
                      onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                      disabled={!isFieldEditable('company')}
                    />
                    {!isFieldEditable('company') && (
                      <p className="text-xs text-amber-600">🔒 Imported field - Admin only</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Contact Status</Label>
                    <Select value={formData.contact_status} onValueChange={(v) => setFormData({ ...formData, contact_status: v })}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="not_contacted">Not Contacted</SelectItem>
                        <SelectItem value="not_interested">Not Interested</SelectItem>
                        <SelectItem value="not_picked">Not Picked</SelectItem>
                        <SelectItem value="switched_off">Switched Off</SelectItem>
                        <SelectItem value="connected">Connected</SelectItem>
                        <SelectItem value="follow_up">Follow Up</SelectItem>
                        <SelectItem value="wrong_number">Wrong Number</SelectItem>
                        <SelectItem value="out_of_network">Out of Network</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Lead Status</Label>
                    <Select value={formData.status} onValueChange={(v) => setFormData({ ...formData, status: v })}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(statusConfig).map(([key, val]) => (
                          <SelectItem key={key} value={key}>{val.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Feedback</Label>
                  <Textarea
                    value={formData.feedback}
                    onChange={(e) => setFormData({ ...formData, feedback: e.target.value })}
                    rows={3}
                    placeholder="Feedback about this lead..."
                  />
                </div>

                <div className="space-y-2">
                  <Label>Priority</Label>
                  <Select value={formData.priority} onValueChange={(v) => setFormData({ ...formData, priority: v })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="urgent">Urgent</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Assigned To</Label>
                  <Select value={formData.assigned_to || 'unassigned'} onValueChange={(v) => setFormData({ ...formData, assigned_to: v === 'unassigned' ? '' : v })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned">Unassigned</SelectItem>
                      {salesUsers.map(u => (
                        <SelectItem key={u.email} value={u.email}>{getUserDisplayByEmail(u.email, salesUsers)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Property Interest</Label>
                    <Input
                      value={formData.property_interest}
                      onChange={(e) => setFormData({ ...formData, property_interest: e.target.value })}
                      disabled={!isFieldEditable('property_interest')}
                    />
                    {!isFieldEditable('property_interest') && (
                      <p className="text-xs text-amber-600">🔒 Imported field - Admin only</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>Location</Label>
                    <Input
                      value={formData.location}
                      onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                      disabled={!isFieldEditable('location')}
                    />
                    {!isFieldEditable('location') && (
                      <p className="text-xs text-amber-600">🔒 Imported field - Admin only</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Follow-up Date</Label>
                    <Input
                      type="date"
                      value={formData.follow_up_date}
                      onChange={(e) => setFormData({ ...formData, follow_up_date: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Deal Value</Label>
                    <Input
                      type="number"
                      value={formData.deal_value}
                      onChange={(e) => setFormData({ ...formData, deal_value: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Notes</Label>
                  <Textarea
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    rows={4}
                  />
                </div>

                <Button
                  onClick={() => updateMutation.mutate(formData)}
                  disabled={updateMutation.isPending}
                  className="w-full bg-indigo-600 hover:bg-indigo-700"
                >
                  {updateMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  <Save className="w-4 h-4 mr-2" />
                  Save Changes
                </Button>
                </div>
              )
            ) : (
              // View Mode
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-slate-600">
                      <Phone className="w-4 h-4" />
                      <span className="text-sm font-medium">{lead.phone}</span>
                    </div>
                    {lead.email && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <Mail className="w-4 h-4" />
                        <span className="text-sm">{lead.email}</span>
                      </div>
                    )}
                    {lead.company && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <Building className="w-4 h-4" />
                        <span className="text-sm">{lead.company}</span>
                      </div>
                    )}
                    {lead.location && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <MapPin className="w-4 h-4" />
                        <span className="text-sm">{lead.location}</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    {lead.assigned_to && (
                      <div>
                        <Label className="text-xs text-slate-500">Assigned To</Label>
                        <div className="flex items-center gap-2 mt-1">
                          <Avatar className="w-6 h-6">
                            <AvatarFallback className="text-xs">
                              {getInitials(getUserName(lead.assigned_to))}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-sm font-medium">{getUserName(lead.assigned_to)}</span>
                        </div>
                      </div>
                    )}
                    {lead.follow_up_date && (
                      <div>
                        <Label className="text-xs text-slate-500">Follow-up Date</Label>
                        <div className="flex items-center gap-2 mt-1">
                          <Calendar className="w-4 h-4 text-slate-400" />
                          <span className="text-sm">{format(new Date(lead.follow_up_date), 'PPP')}</span>
                        </div>
                      </div>
                    )}
                    {lead.deal_value > 0 && (
                      <div>
                        <Label className="text-xs text-slate-500">Deal Value</Label>
                        <p className="text-lg font-semibold text-emerald-600 mt-1">
                          ${lead.deal_value.toLocaleString()}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {lead.property_interest && (
                  <div>
                    <Label className="text-xs text-slate-500">Property Interest</Label>
                    <p className="text-sm mt-1">{lead.property_interest}</p>
                  </div>
                )}

                {lead.notes && (
                  <div>
                    <Label className="text-xs text-slate-500">Notes</Label>
                    <p className="text-sm mt-1 p-3 bg-slate-50 rounded-lg">{lead.notes}</p>
                  </div>
                )}

                {lead.feedback && (
                  <div>
                    <Label className="text-xs text-slate-500">Feedback</Label>
                    <p className="text-sm mt-1 p-3 bg-amber-50 rounded-lg border border-amber-200">{lead.feedback}</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                  <div>
                    <Label className="text-xs text-slate-500">Contact Status</Label>
                    <Badge className={`mt-1 ${
                      lead.contact_status === 'not_contacted' ? 'bg-slate-100 text-slate-700' :
                      lead.contact_status === 'connected' ? 'bg-green-100 text-green-700' :
                      lead.contact_status === 'follow_up' ? 'bg-blue-100 text-blue-700' :
                      lead.contact_status === 'not_interested' ? 'bg-red-100 text-red-700' :
                      lead.contact_status === 'not_picked' ? 'bg-amber-100 text-amber-700' :
                      lead.contact_status === 'switched_off' ? 'bg-orange-100 text-orange-700' :
                      lead.contact_status === 'wrong_number' ? 'bg-rose-100 text-rose-700' :
                      lead.contact_status === 'out_of_network' ? 'bg-purple-100 text-purple-700' :
                      'bg-slate-100 text-slate-700'
                    }`}>
                      {lead.contact_status?.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
                    </Badge>
                  </div>
                  <div>
                    <Label className="text-xs text-slate-500">Created</Label>
                    <p className="text-sm mt-1">{format(new Date(lead.created_date), 'PPP')}</p>
                  </div>
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="activity" className="mt-6">
            <div className="space-y-4">
              {lead.activity_log && lead.activity_log.length > 0 ? (
                lead.activity_log.filter(log => log.action !== 'remark_added').slice().reverse().map((log, idx) => (
                  <div key={idx} className="flex gap-3 p-3 bg-slate-50 rounded-lg">
                    <Activity className="w-4 h-4 text-slate-400 mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-medium capitalize">{log.action.replace('_', ' ')}</p>
                      <p className="text-xs text-slate-500">{log.note}</p>
                      <p className="text-xs text-slate-400 mt-1">
                        {format(new Date(log.timestamp), 'PPP p')} • {getUserName(log.actor_email)}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-slate-500">
                  <Activity className="w-12 h-12 mx-auto mb-2 text-slate-300" />
                  <p>No activity recorded yet</p>
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="remarks" className="mt-6">
            <div className="space-y-4">
              {!addingRemark ? (
                <Button
                  variant="outline"
                  onClick={() => setAddingRemark(true)}
                  className="w-full"
                >
                  <MessageSquare className="w-4 h-4 mr-2" />
                  Add Remark
                </Button>
              ) : (
                <div className="space-y-3 p-4 bg-slate-50 rounded-lg">
                  <Textarea
                    placeholder="Enter your remark..."
                    value={remarkText}
                    onChange={(e) => setRemarkText(e.target.value)}
                    rows={3}
                    className="bg-white"
                  />
                  <div className="flex gap-2 justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setAddingRemark(false);
                        setRemarkText('');
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => addRemarkMutation.mutate(remarkText)}
                      disabled={!remarkText.trim() || addRemarkMutation.isPending}
                      className="bg-indigo-600 hover:bg-indigo-700"
                    >
                      {addRemarkMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Save Remark
                    </Button>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {lead.activity_log && lead.activity_log.filter(log => log.action === 'remark_added').length > 0 ? (
                  lead.activity_log.filter(log => log.action === 'remark_added').slice().reverse().map((log, idx) => (
                    <div key={idx} className="flex gap-3 p-4 bg-white border border-slate-200 rounded-lg">
                      <MessageSquare className="w-4 h-4 text-indigo-500 mt-0.5 flex-shrink-0" />
                      <div className="flex-1">
                        <p className="text-sm text-slate-700">{log.note}</p>
                        <p className="text-xs text-slate-400 mt-2">
                          {format(new Date(log.timestamp), 'PPP p')} • {getUserName(log.actor_email)}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8 text-slate-500">
                    <MessageSquare className="w-12 h-12 mx-auto mb-2 text-slate-300" />
                    <p>No remarks added yet</p>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}