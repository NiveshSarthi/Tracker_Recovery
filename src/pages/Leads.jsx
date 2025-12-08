import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Search,
  Filter,
  Upload,
  Download,
  Plus,
  Users,
  TrendingUp,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  FileText,
  Mail,
  Phone as PhoneIcon,
  User,
  MoreHorizontal,
  Eye,
  Trash2,
  Calendar,
  Building
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import ImportLeadsDialog from '@/components/leads/ImportLeadsDialog';
import AssignLeadsDialog from '@/components/leads/AssignLeadsDialog';
import LeadDetailDialog from '@/components/leads/LeadDetailDialog';
import { getUserDisplayByEmail } from '@/components/utils/userDisplay';
import { createPageUrl } from '@/utils';
import { Link } from 'react-router-dom';
import { getVisibleLeads, getVisibleSalesUsers } from '@/components/utils/salesPermissions';

const statusConfig = {
  new: { label: 'New', color: 'bg-blue-100 text-blue-700', icon: AlertCircle },
  contacted: { label: 'Contacted', color: 'bg-purple-100 text-purple-700', icon: PhoneIcon },
  follow_up: { label: 'Follow-Up', color: 'bg-amber-100 text-amber-700', icon: Clock },
  meeting_done: { label: 'Meeting Done', color: 'bg-indigo-100 text-indigo-700', icon: Users },
  proposal: { label: 'Proposal', color: 'bg-cyan-100 text-cyan-700', icon: FileText },
  negotiation: { label: 'Negotiation', color: 'bg-orange-100 text-orange-700', icon: TrendingUp },
  closed_won: { label: 'Closed Won', color: 'bg-emerald-100 text-emerald-700', icon: CheckCircle2 },
  closed_lost: { label: 'Closed Lost', color: 'bg-red-100 text-red-700', icon: XCircle }
};

export default function Leads() {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [contactStatusFilter, setContactStatusFilter] = useState('all');
  const [assignedFilter, setAssignedFilter] = useState('all');
  const [batchFilter, setBatchFilter] = useState('all');
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [showAssignDialog, setShowAssignDialog] = useState(false);
  const [selectedLeads, setSelectedLeads] = useState([]);
  const [viewingLead, setViewingLead] = useState(null);
  const [statusUpdateLead, setStatusUpdateLead] = useState(null);

  const queryClient = useQueryClient();

  const { data: user } = useQuery({
    queryKey: ['current-user'],
    queryFn: () => base44.auth.me(),
  });

  const { data: allLeadsRaw = [], isLoading } = useQuery({
    queryKey: ['leads'],
    queryFn: () => base44.entities.Lead.list('-created_date', 5000),
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => base44.entities.Department.list('name'),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.entities.User.list('-created_date', 2000),
  });

  const { data: invitations = [] } = useQuery({
    queryKey: ['user-invitations'],
    queryFn: () => base44.entities.UserInvitation.filter({ status: 'accepted' }, '-created_date', 500),
  });

  const salesDeptIds = departments.filter(d => d.name?.toLowerCase().includes('sales')).map(d => d.id);

  const allUsers = React.useMemo(() => [
    ...users,
    ...invitations
      .filter(inv => !users.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
      .map(inv => ({
        id: inv.id,
        email: inv.email,
        full_name: inv.full_name || inv.email?.split('@')[0],
        department_id: inv.department_id,
        job_title: inv.job_title,
        reports_to: inv.reports_to,
      }))
  ], [users, invitations]);

  // Apply sales hierarchy permissions
  const leads = React.useMemo(() => {
    if (!user) return [];
    return getVisibleLeads(allLeadsRaw, user, allUsers, departments);
  }, [allLeadsRaw, user, allUsers, departments]);

  // Filter visible sales users based on hierarchy
  const visibleSalesUsers = React.useMemo(() => {
    if (!user) return [];
    return getVisibleSalesUsers(user, allUsers, departments).filter(u => 
      u.department_id && salesDeptIds.includes(u.department_id)
    );
  }, [user, allUsers, departments, salesDeptIds]);

  const salesUsers = allUsers.filter(u => u.department_id && salesDeptIds.includes(u.department_id));

  const visibleLeads = leads;

  // Check if user is sales member (non-admin)
  const isSalesMember = user?.department_id && salesDeptIds.includes(user.department_id) && user?.role !== 'admin';

  const filteredLeads = visibleLeads.filter(lead => {
    if (statusFilter !== 'all' && lead.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && lead.priority !== priorityFilter) return false;
    if (contactStatusFilter !== 'all' && lead.contact_status !== contactStatusFilter) return false;
    if (batchFilter !== 'all' && lead.import_batch_name !== batchFilter) return false;
    if (assignedFilter !== 'all') {
      if (assignedFilter === 'unassigned' && lead.assigned_to) return false;
      if (assignedFilter === 'assigned' && !lead.assigned_to) return false;
      if (assignedFilter !== 'assigned' && assignedFilter !== 'unassigned' && lead.assigned_to !== assignedFilter) return false;
    }
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return (
        lead.lead_name?.toLowerCase().includes(query) ||
        lead.phone?.includes(query) ||
        lead.email?.toLowerCase().includes(query) ||
        lead.company?.toLowerCase().includes(query) ||
        lead.import_batch_name?.toLowerCase().includes(query)
      );
    }
    return true;
  });

  const stats = {
    total: visibleLeads.length,
    notContacted: visibleLeads.filter(l => !l.contact_status || l.contact_status === 'not_contacted').length,
    contacted: visibleLeads.filter(l => l.contact_status === 'contacted').length,
    interested: visibleLeads.filter(l => l.contact_status === 'interested').length,
    assigned: visibleLeads.filter(l => l.assigned_to).length,
    unassigned: visibleLeads.filter(l => !l.assigned_to).length,
    closedWon: visibleLeads.filter(l => l.status === 'closed_won').length,
    conversionRate: visibleLeads.length > 0 
      ? Math.round((visibleLeads.filter(l => l.status === 'closed_won').length / visibleLeads.length) * 100) 
      : 0
  };

  const exportToCSV = () => {
    const csv = [
      ['Lead Name', 'Phone', 'Email', 'Status', 'Priority', 'Source', 'Assigned To', 'Created Date'].join(','),
      ...filteredLeads.map(l => [
        l.lead_name,
        l.phone,
        l.email || '',
        l.status,
        l.priority,
        l.source,
        l.assigned_to || 'Unassigned',
        format(new Date(l.created_date), 'yyyy-MM-dd')
      ].join(','))
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leads-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
    toast.success('Leads exported to CSV');
  };

  const getUserName = (email) => getUserDisplayByEmail(email, allUsers);
  const getInitials = (name) => name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '??';

  const handleSelectLead = (leadId) => {
    setSelectedLeads(prev => 
      prev.includes(leadId) 
        ? prev.filter(id => id !== leadId)
        : [...prev, leadId]
    );
  };

  const handleSelectAll = () => {
    if (selectedLeads.length === filteredLeads.length) {
      setSelectedLeads([]);
    } else {
      setSelectedLeads(filteredLeads.map(l => l.id));
    }
  };

  const updateLeadStatusMutation = useMutation({
    mutationFn: async ({ leadId, contact_status, feedback }) => {
      const lead = leads.find(l => l.id === leadId);
      const activityLog = [...(lead.activity_log || [])];
      
      activityLog.push({
        action: 'contact_status_changed',
        actor_email: user?.email,
        timestamp: new Date().toISOString(),
        note: `Contact status changed to ${contact_status}`
      });

      await base44.entities.Lead.update(leadId, {
        contact_status,
        feedback,
        activity_log: activityLog,
        last_activity_date: new Date().toISOString()
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      toast.success('Status updated successfully');
      setStatusUpdateLead(null);
    },
  });

  if (isLoading) {
    return <div className="p-8 text-center">Loading...</div>;
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Leads Management</h1>
          {!isSalesMember && (
            <p className="text-slate-500 mt-1">Import, assign, track, and convert leads</p>
          )}
        </div>
        {!isSalesMember && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={exportToCSV}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
            <Button onClick={() => setShowImportDialog(true)} className="bg-indigo-600 hover:bg-indigo-700">
              <Upload className="w-4 h-4 mr-2" />
              Import CSV
            </Button>
          </div>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-slate-900">{stats.total}</div>
            <div className="text-xs text-slate-500">Total Leads</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-red-600">{stats.notContacted}</div>
            <div className="text-xs text-slate-500">Not Contacted</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-blue-600">{stats.contacted}</div>
            <div className="text-xs text-slate-500">Contacted</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-green-600">{stats.interested}</div>
            <div className="text-xs text-slate-500">Interested</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-purple-600">{stats.assigned}</div>
            <div className="text-xs text-slate-500">Assigned</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-emerald-600">{stats.closedWon}</div>
            <div className="text-xs text-slate-500">Won</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-indigo-600">{stats.conversionRate}%</div>
            <div className="text-xs text-slate-500">Conversion</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Search leads..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                {Object.entries(statusConfig).map(([key, val]) => (
                  <SelectItem key={key} value={key}>{val.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={priorityFilter} onValueChange={setPriorityFilter}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="Priority" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Priority</SelectItem>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="urgent">Urgent</SelectItem>
              </SelectContent>
            </Select>
            <Select value={contactStatusFilter} onValueChange={setContactStatusFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Contact Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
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
            <Select value={assignedFilter} onValueChange={setAssignedFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Assignment" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Leads</SelectItem>
                <SelectItem value="assigned">Assigned</SelectItem>
                <SelectItem value="unassigned">Unassigned</SelectItem>
                {visibleSalesUsers.map(u => (
                  <SelectItem key={u.email} value={u.email}>{u.full_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={batchFilter} onValueChange={setBatchFilter}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Import Batch" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Batches</SelectItem>
                {[...new Set(visibleLeads.map(l => l.import_batch_name).filter(Boolean))].sort().map(batch => (
                  <SelectItem key={batch} value={batch}>{batch}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Bulk Actions */}
      {selectedLeads.length > 0 && (
        <Card className="bg-indigo-50 border-indigo-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-indigo-700">
                {selectedLeads.length} lead(s) selected
              </span>
              <div className="flex gap-2">
                <Button 
                  size="sm" 
                  onClick={() => setShowAssignDialog(true)}
                  className="bg-indigo-600 hover:bg-indigo-700"
                >
                  <Users className="w-4 h-4 mr-2" />
                  Assign
                </Button>
                <Button 
                  size="sm" 
                  variant="outline"
                  onClick={() => setSelectedLeads([])}
                >
                  Clear
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Leads Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredLeads.length > 0 ? (
          filteredLeads.map(lead => {
            const StatusIcon = statusConfig[lead.status]?.icon || AlertCircle;
            return (
              <Card key={lead.id} className="hover:shadow-lg transition-all duration-200 relative group">
                <div className="absolute top-3 left-3 z-10">
                  <input
                    type="checkbox"
                    checked={selectedLeads.includes(lead.id)}
                    onChange={() => handleSelectLead(lead.id)}
                    className="w-4 h-4 rounded border-slate-300 bg-white"
                  />
                </div>
                
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3 flex-1 ml-8">
                      <Avatar className="w-12 h-12 border-2 border-slate-100">
                        <AvatarFallback className="bg-gradient-to-br from-indigo-500 to-purple-500 text-white font-semibold">
                          {getInitials(lead.lead_name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        {lead.title && (
                          <div className="text-xs font-medium text-indigo-600 mb-0.5 truncate">{lead.title}</div>
                        )}
                        <CardTitle className="text-base truncate">{lead.lead_name}</CardTitle>
                        {lead.company && (
                          <p className="text-xs text-slate-500 truncate">{lead.company}</p>
                        )}
                      </div>
                    </div>
                    
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setViewingLead(lead)}>
                          <Eye className="w-4 h-4 mr-2" />
                          View Details
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => window.location.href = `tel:${lead.phone}`}>
                          <PhoneIcon className="w-4 h-4 mr-2" />
                          Call Lead
                        </DropdownMenuItem>
                        {isSalesMember && (
                          <DropdownMenuItem onClick={() => setStatusUpdateLead(lead)}>
                            <AlertCircle className="w-4 h-4 mr-2" />
                            Update Status
                          </DropdownMenuItem>
                        )}
                        {lead.email && (
                          <DropdownMenuItem onClick={() => window.location.href = `mailto:${lead.email}`}>
                            <Mail className="w-4 h-4 mr-2" />
                            Send Email
                          </DropdownMenuItem>
                        )}
                        {!isSalesMember && (
                          <>
                            <DropdownMenuItem onClick={() => {
                              setSelectedLeads([lead.id]);
                              setShowAssignDialog(true);
                            }}>
                              <User className="w-4 h-4 mr-2" />
                              Reassign
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem 
                              className="text-red-600"
                              onClick={() => {
                                if (confirm('Delete this lead?')) {
                                  toast.info('Delete functionality coming soon');
                                }
                              }}
                            >
                              <Trash2 className="w-4 h-4 mr-2" />
                              Delete
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </CardHeader>
                
                <CardContent className="space-y-3">
                  {/* Contact Info */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm">
                      <div className="p-1.5 bg-blue-50 rounded">
                        <PhoneIcon className="w-3.5 h-3.5 text-blue-600" />
                      </div>
                      <span className="font-medium text-slate-700">{lead.phone}</span>
                    </div>
                    {lead.email && (
                      <div className="flex items-center gap-2 text-sm">
                        <div className="p-1.5 bg-purple-50 rounded">
                          <Mail className="w-3.5 h-3.5 text-purple-600" />
                        </div>
                        <span className="text-slate-600 truncate">{lead.email}</span>
                      </div>
                    )}
                  </div>
                  
                  {/* Status Badges */}
                  <div className="flex flex-wrap gap-2">
                    {lead.status && (
                      <Badge className={`${statusConfig[lead.status]?.color || 'bg-slate-100 text-slate-700'} flex items-center gap-1.5`}>
                        <span className="w-2 h-2 rounded-full bg-current animate-pulse" />
                        {statusConfig[lead.status]?.label || lead.status}
                      </Badge>
                    )}
                    <Badge className={`flex items-center gap-1.5 ${
                      !lead.contact_status || lead.contact_status === 'not_contacted' ? 'bg-slate-100 text-slate-700' :
                      lead.contact_status === 'connected' ? 'bg-green-100 text-green-700' :
                      lead.contact_status === 'follow_up' ? 'bg-blue-100 text-blue-700' :
                      lead.contact_status === 'not_interested' ? 'bg-red-100 text-red-700' :
                      lead.contact_status === 'not_picked' ? 'bg-amber-100 text-amber-700' :
                      lead.contact_status === 'switched_off' ? 'bg-orange-100 text-orange-700' :
                      lead.contact_status === 'wrong_number' ? 'bg-rose-100 text-rose-700' :
                      lead.contact_status === 'out_of_network' ? 'bg-purple-100 text-purple-700' :
                      'bg-slate-100 text-slate-700'
                    }`}>
                      <span className="w-2 h-2 rounded-full bg-current" />
                      {!lead.contact_status || lead.contact_status === 'not_contacted' ? 'Not Contacted' :
                       lead.contact_status?.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
                    </Badge>
                    {lead.priority && (
                      <Badge className={`flex items-center gap-1.5 ${
                        lead.priority === 'urgent' ? 'border-red-500 text-red-700 bg-red-50 border' :
                        lead.priority === 'high' ? 'border-orange-500 text-orange-700 bg-orange-50 border' :
                        lead.priority === 'medium' ? 'border-blue-500 text-blue-700 bg-blue-50 border' :
                        'border-slate-300 text-slate-600 border'
                      }`}>
                        {lead.priority}
                      </Badge>
                    )}
                  </div>
                  
                  {/* Import Batch Name */}
                  {lead.import_batch_name && (
                    <div className="flex items-center gap-2 text-xs p-2 bg-indigo-50 border border-indigo-200 rounded">
                      <div className="w-2 h-2 rounded-full bg-indigo-500" />
                      <span className="font-medium text-indigo-700">{lead.import_batch_name}</span>
                      {lead.import_date && (
                        <span className="text-indigo-500">• {format(new Date(lead.import_date), 'dd MMM yyyy')}</span>
                      )}
                    </div>
                  )}

                  {/* Property Interest */}
                  {lead.property_interest && (
                    <div className="flex items-start gap-2 text-sm p-2 bg-slate-50 rounded">
                      <Building className="w-4 h-4 text-slate-500 mt-0.5" />
                      <span className="text-slate-600 line-clamp-2">{lead.property_interest}</span>
                    </div>
                  )}
                  
                  {/* Follow-up Date */}
                  {lead.follow_up_date && (
                    <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 p-2 rounded">
                      <Calendar className="w-4 h-4" />
                      <span className="font-medium">Follow-up: {format(new Date(lead.follow_up_date), 'MMM d, yyyy')}</span>
                    </div>
                  )}
                  
                  {/* Assigned User */}
                  <div className="pt-2 border-t border-slate-100">
                    {lead.assigned_to ? (
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Avatar className="w-7 h-7">
                            <AvatarFallback className="text-xs bg-indigo-100 text-indigo-600">
                              {getInitials(getUserName(lead.assigned_to))}
                            </AvatarFallback>
                          </Avatar>
                          <div className="overflow-hidden">
                            <p className="text-xs text-slate-500">Assigned to</p>
                            <p className="text-sm font-medium text-slate-700 truncate">
                              {getUserName(lead.assigned_to).split('—')[0].trim()}
                            </p>
                          </div>
                        </div>
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => setViewingLead(lead)}
                          className="h-8"
                        >
                          <Eye className="w-3 h-3 mr-1" />
                          View
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-400">Unassigned</span>
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => {
                            setSelectedLeads([lead.id]);
                            setShowAssignDialog(true);
                          }}
                          className="h-8"
                        >
                          <User className="w-3 h-3 mr-1" />
                          Assign
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })
        ) : (
          <div className="col-span-full text-center py-12">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-slate-100 mb-4">
              <User className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="text-lg font-medium text-slate-900 mb-1">No leads found</h3>
            <p className="text-slate-500">Try adjusting your filters or import new leads</p>
          </div>
        )}
      </div>

      {/* Dialogs */}
      <ImportLeadsDialog 
        open={showImportDialog}
        onOpenChange={setShowImportDialog}
        salesUsers={visibleSalesUsers}
      />

      <AssignLeadsDialog
        open={showAssignDialog}
        onOpenChange={setShowAssignDialog}
        selectedLeads={selectedLeads}
        leads={leads}
        salesUsers={visibleSalesUsers}
        onSuccess={() => {
          setSelectedLeads([]);
          setShowAssignDialog(false);
        }}
      />

      <LeadDetailDialog
        lead={viewingLead}
        open={!!viewingLead}
        onOpenChange={(open) => !open && setViewingLead(null)}
        salesUsers={visibleSalesUsers}
      />

      {/* Quick Status Update Dialog */}
      <Dialog open={!!statusUpdateLead} onOpenChange={(open) => !open && setStatusUpdateLead(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Update Lead Status</DialogTitle>
            <DialogDescription>{statusUpdateLead?.lead_name}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Contact Status *</Label>
              <Select 
                defaultValue={statusUpdateLead?.contact_status || 'not_contacted'}
                onValueChange={(v) => {
                  if (statusUpdateLead) {
                    setStatusUpdateLead({...statusUpdateLead, contact_status: v});
                  }
                }}
              >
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
              <Label>Feedback (Optional)</Label>
              <Textarea
                placeholder="Add feedback..."
                defaultValue={statusUpdateLead?.feedback || ''}
                onChange={(e) => {
                  if (statusUpdateLead) {
                    setStatusUpdateLead({...statusUpdateLead, feedback: e.target.value});
                  }
                }}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStatusUpdateLead(null)}>Cancel</Button>
            <Button 
              onClick={() => {
                if (statusUpdateLead) {
                  updateLeadStatusMutation.mutate({
                    leadId: statusUpdateLead.id,
                    contact_status: statusUpdateLead.contact_status,
                    feedback: statusUpdateLead.feedback
                  });
                }
              }}
              disabled={updateLeadStatusMutation.isPending}
              className="bg-indigo-600 hover:bg-indigo-700"
            >
              {updateLeadStatusMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Update
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}