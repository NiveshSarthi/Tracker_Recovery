import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, subDays, isSameDay, parseISO } from 'date-fns';
import {
  Plus,
  Footprints,
  CheckCircle2,
  Calendar as CalendarIcon,
  AlertTriangle,
  Trash2,
  Edit,
  DollarSign,
  User,
  FileText
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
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

export default function SalesActivity() {
  const [user, setUser] = useState(null);
  const [logDialogOpen, setLogDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [activityToDelete, setActivityToDelete] = useState(null);
  const [activityToEdit, setActivityToEdit] = useState(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [activityType, setActivityType] = useState('walk_in');
  const [onBehalfOf, setOnBehalfOf] = useState('self');
  const [formData, setFormData] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    source: 'walk_in',
    property_interest: '',
    follow_up_date: '',
    status: 'new',
    notes: ''
  });

  const queryClient = useQueryClient();

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
      } catch (e) {}
    };
    fetchUser();
  }, []);

  const { data: activities = [] } = useQuery({
    queryKey: ['my-sales-activities', user?.email],
    queryFn: () => base44.entities.SalesActivity.filter(
      { user_email: user.email },
      '-date',
      500
    ),
    enabled: !!user?.email,
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => base44.entities.Department.list(),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.entities.User.list(),
  });

  const { data: invitations = [] } = useQuery({
    queryKey: ['user-invitations'],
    queryFn: () => base44.entities.UserInvitation.filter({ status: 'accepted' }, '-created_date', 500),
  });

  const { data: kpiSettings = [] } = useQuery({
    queryKey: ['kpi-settings'],
    queryFn: () => base44.entities.SalesKPISettings.list('-created_date', 1),
  });

  const settings = kpiSettings[0] || {
    tracking_period_days: 7,
    min_walkins_per_day: 1,
    min_closures_per_period: 1
  };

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

  const salesUsers = allUsers.filter(u => u.department_id && salesDeptIds.includes(u.department_id));

  const getUserName = (email) => allUsers.find(u => u.email?.toLowerCase() === email?.toLowerCase())?.full_name || email;

  const createActivityMutation = useMutation({
    mutationFn: (data) => base44.entities.SalesActivity.create(data),
    onSuccess: (newActivity) => {
      queryClient.invalidateQueries({ queryKey: ['my-sales-activities'] });
      queryClient.invalidateQueries({ queryKey: ['sales-activities'] });
      queryClient.invalidateQueries({ queryKey: ['all-sales-activities'] });
      
      // Show confirmation message
      const activityUser = allUsers.find(u => u.email?.toLowerCase() === newActivity.user_email?.toLowerCase());
      const reportingOfficer = activityUser?.reports_to;
      const isOnBehalf = onBehalfOf !== 'self';
      const memberName = activityUser?.full_name || newActivity.user_email;
      
      if (reportingOfficer) {
        const officerName = getUserName(reportingOfficer);
        const message = isOnBehalf 
          ? `Log Activity created by ${user.full_name || user.email} on behalf of ${memberName}. This has been forwarded to ${memberName}'s Reporting Officer: ${officerName}.`
          : `Log Activity created by ${user.full_name || user.email}. This has been forwarded to your Reporting Officer: ${officerName}.`;
        toast.success(message, { duration: 5000 });
      } else {
        const message = isOnBehalf
          ? `Log Activity created by ${user.full_name || user.email} on behalf of ${memberName}. No reporting officer assigned - Admin will assign a reviewer.`
          : `Log Activity created by ${user.full_name || user.email}. No reporting officer assigned - Admin will assign a reviewer.`;
        toast.warning(message, { duration: 5000 });
      }
      
      setLogDialogOpen(false);
      resetForm();
    },
  });

  const updateActivityMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.SalesActivity.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-sales-activities'] });
      queryClient.invalidateQueries({ queryKey: ['sales-activities'] });
      queryClient.invalidateQueries({ queryKey: ['all-sales-activities'] });
      setEditDialogOpen(false);
      setActivityToEdit(null);
      resetForm();
    },
  });

  const deleteActivityMutation = useMutation({
    mutationFn: (id) => base44.entities.SalesActivity.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-sales-activities'] });
      queryClient.invalidateQueries({ queryKey: ['sales-activities'] });
      setDeleteDialogOpen(false);
      setActivityToDelete(null);
    },
  });

  const resetForm = () => {
    setFormData({ 
      customer_name: '', 
      customer_phone: '',
      customer_email: '',
      source: 'walk_in',
      property_interest: '',
      follow_up_date: '',
      status: 'new',
      notes: '' 
    });
    setOnBehalfOf('self');
  };

  const handleEditClick = (activity) => {
    setActivityToEdit(activity);
    setFormData({
      customer_name: activity.customer_name || '',
      customer_phone: activity.customer_phone || '',
      customer_email: activity.customer_email || '',
      source: activity.source || 'walk_in',
      property_interest: activity.property_interest || '',
      follow_up_date: activity.follow_up_date || '',
      status: activity.status || 'new',
      notes: activity.notes || ''
    });
    setActivityType(activity.type);
    setEditDialogOpen(true);
  };

  const handleSubmit = async () => {
    const targetUserEmail = onBehalfOf === 'self' ? user.email : onBehalfOf;
    const isClosure = activityType === 'closure' || formData.status === 'closed_won';

    // Determine the user for whom activity is logged
    const activityUser = allUsers.find(u => u.email?.toLowerCase() === targetUserEmail?.toLowerCase());
    const reportingOfficer = activityUser?.reports_to;

    // Set approval status based on hierarchy
    let approvalStatus = 'pending_assignment'; // Default if no manager
    let initialLog = {
      action: 'created',
      actor_email: user.email,
      timestamp: new Date().toISOString(),
      note: `Activity logged by ${user.full_name || user.email}`
    };

    if (reportingOfficer) {
      approvalStatus = 'pending';
      initialLog.note += `. Forwarded to ${getUserName(reportingOfficer)} for review.`;
    } else {
      initialLog.note += `. No reporting officer assigned - awaiting admin assignment.`;
    }

    createActivityMutation.mutate({
      user_email: targetUserEmail,
      created_on_behalf_of: onBehalfOf !== 'self' ? targetUserEmail : null,
      type: activityType,
      date: new Date().toISOString(),
      closure_date: isClosure ? new Date().toISOString() : null,
      customer_name: formData.customer_name,
      customer_phone: formData.customer_phone,
      customer_email: formData.customer_email,
      source: formData.source,
      property_interest: formData.property_interest,
      follow_up_date: formData.follow_up_date || null,
      status: formData.status,
      notes: formData.notes,
      approval_status: approvalStatus,
      workflow_logs: [initialLog]
    });
  };

  const handleUpdate = () => {
    const isClosure = formData.status === 'closed_won';
    
    updateActivityMutation.mutate({
      id: activityToEdit.id,
      data: {
        ...formData,
        closure_date: isClosure && !activityToEdit.closure_date ? new Date().toISOString() : activityToEdit.closure_date,
      }
    });
  };

  // Calculate KPI stats
  const today = new Date();
  const periodStart = subDays(today, settings.tracking_period_days);
  // Include all activities in period for walk-in count
  const periodActivities = activities.filter(a => new Date(a.date) >= periodStart);
  
  // Walk-ins: Any activity created as 'walk_in' in the period
  const walkIns = periodActivities.filter(a => a.type === 'walk_in');
  
  // Closures: Any activity with status 'closed_won' (check closure_date if available, else use updated logic)
  // We count closures that happened in the last 7 days
  const closures = activities.filter(a => {
    const closureDate = a.closure_date ? new Date(a.closure_date) : new Date(a.date);
    return a.status === 'closed_won' && closureDate >= periodStart;
  });
  
  // Count days with walk-ins
  let daysWithWalkIn = 0;
  for (let i = 0; i < settings.tracking_period_days; i++) {
    const day = subDays(today, i);
    if (walkIns.some(w => isSameDay(parseISO(w.date), day))) {
      daysWithWalkIn++;
    }
  }

  const todayWalkIns = walkIns.filter(w => isSameDay(parseISO(w.date), today)).length;
  
  const walkInKPIMet = daysWithWalkIn === settings.tracking_period_days;
  const closureKPIMet = closures.length >= settings.min_closures_per_period;
  
  const walkInPercentage = Math.round((daysWithWalkIn / settings.tracking_period_days) * 100);
  const closurePercentage = Math.min(100, Math.round((closures.length / settings.min_closures_per_period) * 100));

  // Check permissions
  const isSalesUser = salesDeptIds.includes(user?.department_id);
  const isAdmin = user?.role === 'admin';

  if (user && !isSalesUser && !isAdmin) {
    return (
      <div className="p-8 text-center">
        <h2 className="text-xl font-semibold text-slate-900">Access Denied</h2>
        <p className="text-slate-500 mt-2">Only sales team members and administrators can access this page.</p>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Sales Activity</h1>
          <p className="text-slate-500 mt-1">Log and track your walk-ins and closures</p>
        </div>
        <Button 
          className="bg-indigo-600 hover:bg-indigo-700"
          onClick={() => setLogDialogOpen(true)}
        >
          <Plus className="w-4 h-4 mr-2" />
          Log Activity
        </Button>
      </div>

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500">Today's Walk-Ins</p>
                <h3 className="text-2xl font-bold text-slate-900 mt-1">{todayWalkIns}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Target: {settings.min_walkins_per_day} per day
                </p>
              </div>
              <div className={`p-3 rounded-xl ${todayWalkIns >= settings.min_walkins_per_day ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
                <Footprints className="w-6 h-6" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500">{settings.tracking_period_days}-Day Walk-Ins</p>
                <div className="flex items-baseline gap-2">
                  <h3 className="text-2xl font-bold text-slate-900 mt-1">{daysWithWalkIn}/{settings.tracking_period_days} Days</h3>
                  <Badge variant="secondary" className="text-xs">{walkInPercentage}%</Badge>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {walkInKPIMet ? (
                    <span className="text-emerald-600">KPI Met ✓</span>
                  ) : (
                    <span className="text-red-500">{settings.tracking_period_days - daysWithWalkIn} days missed</span>
                  )}
                </p>
              </div>
              <div className={`p-3 rounded-xl ${walkInKPIMet ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                <CalendarIcon className="w-6 h-6" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500">{settings.tracking_period_days}-Day Closures</p>
                <div className="flex items-baseline gap-2">
                  <h3 className="text-2xl font-bold text-slate-900 mt-1">{closures.length}</h3>
                  <Badge variant="secondary" className="text-xs">{closurePercentage}%</Badge>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Target: {settings.min_closures_per_period} per {settings.tracking_period_days} days
                </p>
              </div>
              <div className={`p-3 rounded-xl ${closureKPIMet ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                <CheckCircle2 className="w-6 h-6" />
              </div>
            </div>
          </CardContent>
        </Card>

      </div>

      {/* KPI Status Banner */}
      <Card className={walkInKPIMet && closureKPIMet ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}>
        <CardContent className="p-4">
          <div className="flex items-center gap-3">
            {walkInKPIMet && closureKPIMet ? (
              <>
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span className="font-medium text-emerald-800">You're on track! All KPIs met for the current period.</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <span className="font-medium text-amber-800">
                  Attention needed: 
                  {!walkInKPIMet && ` Missing walk-ins on ${settings.tracking_period_days - daysWithWalkIn} day(s).`}
                  {!closureKPIMet && ` Need ${settings.min_closures_per_period - closures.length} more closure(s).`}
                </span>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Activity History */}
      <Card>
        <CardHeader>
          <CardTitle>Activity History</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="all">
            <TabsList className="mb-4">
              <TabsTrigger value="all">All ({periodActivities.length})</TabsTrigger>
              <TabsTrigger value="walk_in">Walk-Ins ({walkIns.length})</TabsTrigger>
              <TabsTrigger value="closure">Closures ({closures.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="all">
              <ActivityList 
                activities={periodActivities} 
                onEdit={handleEditClick}
                onDelete={(activity) => {
                  setActivityToDelete(activity);
                  setDeleteDialogOpen(true);
                }}
              />
            </TabsContent>
            <TabsContent value="walk_in">
              <ActivityList 
                activities={walkIns}
                onEdit={handleEditClick}
                onDelete={(activity) => {
                  setActivityToDelete(activity);
                  setDeleteDialogOpen(true);
                }}
              />
            </TabsContent>
            <TabsContent value="closure">
              <ActivityList 
                activities={closures}
                onEdit={handleEditClick}
                onDelete={(activity) => {
                  setActivityToDelete(activity);
                  setDeleteDialogOpen(true);
                }}
              />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Log Activity Dialog */}
      <Dialog open={logDialogOpen} onOpenChange={setLogDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log Sales Activity</DialogTitle>
            <DialogDescription>
              Record a new walk-in
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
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
                <Label>Customer Name *</Label>
                <Input
                  placeholder="Enter customer name"
                  value={formData.customer_name}
                  onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input
                  placeholder="Enter phone number"
                  value={formData.customer_phone}
                  onChange={(e) => setFormData({ ...formData, customer_phone: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Email</Label>
              <Input
                type="email"
                placeholder="Enter email address"
                value={formData.customer_email}
                onChange={(e) => setFormData({ ...formData, customer_email: e.target.value })}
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
            </div>

            <div className="space-y-2">
              <Label>Property/Product Interest</Label>
              <Input
                placeholder="Enter property or product interest"
                value={formData.property_interest}
                onChange={(e) => setFormData({ ...formData, property_interest: e.target.value })}
              />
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
              <div></div>
            </div>

            <div className="space-y-2">
              <Label>Notes (Optional)</Label>
              <Textarea
                placeholder="Add any notes..."
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setLogDialogOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleSubmit}
              disabled={createActivityMutation.isPending}
              className="bg-indigo-600 hover:bg-indigo-700"
            >
              {createActivityMutation.isPending ? 'Saving...' : 'Log Activity'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Activity Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Activity Status</DialogTitle>
            <DialogDescription>
              Update the status and details of this walk-in
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Customer Name</Label>
                <Input
                  value={formData.customer_name}
                  onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
                />
              </div>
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
                <Label>Property/Interest</Label>
                <Input
                  value={formData.property_interest}
                  onChange={(e) => setFormData({ ...formData, property_interest: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Notes</Label>
              <Textarea
                placeholder="Add any notes..."
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleUpdate}
              disabled={updateActivityMutation.isPending}
              className="bg-indigo-600 hover:bg-indigo-700"
            >
              {updateActivityMutation.isPending ? 'Updating...' : 'Update Status'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Activity</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this activity? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => deleteActivityMutation.mutate(activityToDelete?.id)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ActivityList({ activities, onDelete, onEdit }) {
  if (activities.length === 0) {
    return (
      <div className="text-center py-8 text-slate-500">
        <FileText className="w-12 h-12 mx-auto mb-3 text-slate-300" />
        <p>No activities logged yet</p>
      </div>
    );
  }

  return (
    <ScrollArea className="h-[400px]">
      <div className="space-y-3">
        {activities.map((activity) => (
          <div 
            key={activity.id} 
            className="flex items-center justify-between p-4 bg-slate-50 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <div className="flex items-center gap-4">
              <div className={`p-2 rounded-lg ${activity.type === 'walk_in' ? 'bg-blue-100 text-blue-600' : 'bg-emerald-100 text-emerald-600'}`}>
                {activity.type === 'walk_in' ? <Footprints className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-900">
                    {activity.customer_name || 'Unknown Customer'}
                  </span>
                  <Badge variant="outline" className="capitalize">
                    {activity.status?.replace('_', ' ') || 'New'}
                  </Badge>
                </div>
                <div className="flex items-center gap-3 mt-1 text-sm text-slate-500">
                  <span>{format(parseISO(activity.date), 'MMM d, yyyy h:mm a')}</span>
                </div>
                {activity.notes && (
                  <p className="text-sm text-slate-500 mt-1">{activity.notes}</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="text-slate-400 hover:text-indigo-600"
                onClick={() => onEdit(activity)}
              >
                <Edit className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-slate-400 hover:text-red-500"
                onClick={() => onDelete(activity)}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </ScrollArea>
  );
}