import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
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
import { Calendar } from '@/components/ui/calendar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Badge } from '@/components/ui/badge';
import { Calendar as CalendarIcon, Loader2, Save, Phone, Mail, User } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export default function InventoryLeadDialog({ open, onOpenChange, lead, users }) {
  const [formData, setFormData] = useState(lead || {
    lead_name: '',
    phone: '',
    email: '',
    company: '',
    location: '',
    bucket: 'new',
    lead_status: 'new',
    communication_mode: '',
    notes: '',
    project_interested: '',
    budget_range: '',
    lead_source: '',
    assigned_to: '',
    priority: 'medium',
    last_contact_date: '',
    next_follow_up_date: '',
  });

  React.useEffect(() => {
    if (lead) {
      setFormData(lead);
    }
  }, [lead]);

  const queryClient = useQueryClient();

  const { data: user } = useQuery({
    queryKey: ['current-user-lead-dialog'],
    queryFn: () => base44.auth.me(),
  });

  const { data: activityLogs = [] } = useQuery({
    queryKey: ['inventory-activity-logs', lead?.id],
    queryFn: () => base44.entities.InventoryActivityLog.filter({ lead_id: lead?.id }, '-timestamp'),
    enabled: !!lead?.id,
  });

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      if (lead) {
        // Update
        await base44.entities.InventoryLead.update(lead.id, data);
        
        // Log activity
        await base44.entities.InventoryActivityLog.create({
          lead_id: lead.id,
          action: 'updated',
          actor_email: user?.email,
          before_value: lead,
          after_value: data,
          timestamp: new Date().toISOString(),
        });
      } else {
        // Create
        const newLead = await base44.entities.InventoryLead.create(data);
        
        // Log activity
        await base44.entities.InventoryActivityLog.create({
          lead_id: newLead.id,
          action: 'created',
          actor_email: user?.email,
          after_value: data,
          timestamp: new Date().toISOString(),
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory-leads'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-activity-logs'] });
      toast.success(lead ? 'Lead updated successfully' : 'Lead created successfully');
      onOpenChange(false);
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    saveMutation.mutate(formData);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{lead ? 'Edit Lead' : 'Add New Lead'}</DialogTitle>
          <DialogDescription>
            {lead ? 'Update lead information and track status' : 'Add a new lead to the inventory'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <div className="space-y-6 py-4">
            {/* Basic Info */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Lead Name *</Label>
                <Input
                  value={formData.lead_name}
                  onChange={(e) => setFormData(prev => ({ ...prev, lead_name: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Phone *</Label>
                <Input
                  value={formData.phone}
                  onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Email</Label>
                <Input
                  type="email"
                  value={formData.email || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Company</Label>
                <Input
                  value={formData.company || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, company: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Location/Address</Label>
              <Input
                value={formData.location || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, location: e.target.value }))}
              />
            </div>

            {/* Status & Priority */}
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Bucket</Label>
                <Select value={formData.bucket} onValueChange={(v) => setFormData(prev => ({ ...prev, bucket: v }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">New</SelectItem>
                    <SelectItem value="contacted">Contacted</SelectItem>
                    <SelectItem value="follow_up">Follow-up</SelectItem>
                    <SelectItem value="hot">Hot</SelectItem>
                    <SelectItem value="warm">Warm</SelectItem>
                    <SelectItem value="cold">Cold</SelectItem>
                    <SelectItem value="site_visit_scheduled">Site Visit Scheduled</SelectItem>
                    <SelectItem value="site_visit_done">Site Visit Done</SelectItem>
                    <SelectItem value="booked">Booked</SelectItem>
                    <SelectItem value="lost">Lost</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Priority</Label>
                <Select value={formData.priority} onValueChange={(v) => setFormData(prev => ({ ...prev, priority: v }))}>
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
                <Label>Communication Mode</Label>
                <Select value={formData.communication_mode || ''} onValueChange={(v) => setFormData(prev => ({ ...prev, communication_mode: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select mode" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="call">Call</SelectItem>
                    <SelectItem value="whatsapp">WhatsApp</SelectItem>
                    <SelectItem value="sms">SMS</SelectItem>
                    <SelectItem value="email">Email</SelectItem>
                    <SelectItem value="in_person">In Person</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Lead Details */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Project Interested</Label>
                <Input
                  value={formData.project_interested || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, project_interested: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Budget Range</Label>
                <Input
                  value={formData.budget_range || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, budget_range: e.target.value }))}
                  placeholder="e.g., 50L - 1Cr"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Lead Source</Label>
                <Input
                  value={formData.lead_source || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, lead_source: e.target.value }))}
                  placeholder="e.g., Website, Referral"
                />
              </div>
              <div className="space-y-2">
                <Label>Assign To</Label>
                <Select value={formData.assigned_to || ''} onValueChange={(v) => setFormData(prev => ({ ...prev, assigned_to: v }))}>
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
            </div>

            {/* Dates */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Last Contact Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !formData.last_contact_date && "text-slate-500"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {formData.last_contact_date ? format(new Date(formData.last_contact_date), 'PPP') : 'Pick a date'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={formData.last_contact_date ? new Date(formData.last_contact_date) : undefined}
                      onSelect={(date) => setFormData(prev => ({ 
                        ...prev, 
                        last_contact_date: date ? format(date, 'yyyy-MM-dd') : '' 
                      }))}
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-2">
                <Label>Next Follow-up Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !formData.next_follow_up_date && "text-slate-500"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {formData.next_follow_up_date ? format(new Date(formData.next_follow_up_date), 'PPP') : 'Pick a date'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={formData.next_follow_up_date ? new Date(formData.next_follow_up_date) : undefined}
                      onSelect={(date) => setFormData(prev => ({ 
                        ...prev, 
                        next_follow_up_date: date ? format(date, 'yyyy-MM-dd') : '' 
                      }))}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <Label>Notes</Label>
              <Textarea
                value={formData.notes || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                rows={3}
                placeholder="Add notes about the lead..."
              />
            </div>

            {/* Activity Log (if editing) */}
            {lead && activityLogs.length > 0 && (
              <div className="space-y-2">
                <Label>Activity History</Label>
                <div className="bg-slate-50 rounded-lg p-4 max-h-40 overflow-y-auto space-y-2">
                  {activityLogs.map((log) => (
                    <div key={log.id} className="text-sm flex items-start gap-2">
                      <Badge variant="outline" className="text-xs">
                        {log.action}
                      </Badge>
                      <div className="flex-1">
                        <div className="text-slate-600">
                          {log.actor_email} • {format(new Date(log.timestamp), 'MMM d, HH:mm')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 mr-2" />
                  {lead ? 'Update Lead' : 'Create Lead'}
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}