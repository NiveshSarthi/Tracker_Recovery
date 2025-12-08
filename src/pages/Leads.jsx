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
  User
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import ImportLeadsDialog from '@/components/leads/ImportLeadsDialog';
import AssignLeadsDialog from '@/components/leads/AssignLeadsDialog';
import LeadDetailDialog from '@/components/leads/LeadDetailDialog';
import { getUserDisplayByEmail } from '@/components/utils/userDisplay';
import { createPageUrl } from '@/utils';
import { Link } from 'react-router-dom';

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
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [showAssignDialog, setShowAssignDialog] = useState(false);
  const [selectedLeads, setSelectedLeads] = useState([]);
  const [viewingLead, setViewingLead] = useState(null);

  const queryClient = useQueryClient();

  const { data: user } = useQuery({
    queryKey: ['current-user'],
    queryFn: () => base44.auth.me(),
  });

  const { data: leads = [], isLoading } = useQuery({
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

  // Filter leads based on role
  const visibleLeads = React.useMemo(() => {
    if (!user) return [];
    
    if (user.role === 'admin') {
      return leads; // Admin sees all
    }
    
    // Get current user's subordinates (if reporting officer)
    const subordinateEmails = allUsers
      .filter(u => u.reports_to?.toLowerCase() === user.email?.toLowerCase())
      .map(u => u.email);
    
    // Sales member sees their own + subordinates
    return leads.filter(lead => {
      return lead.assigned_to === user.email || subordinateEmails.includes(lead.assigned_to);
    });
  }, [leads, user, allUsers]);

  const filteredLeads = visibleLeads.filter(lead => {
    if (statusFilter !== 'all' && lead.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && lead.priority !== priorityFilter) return false;
    if (contactStatusFilter !== 'all' && lead.contact_status !== contactStatusFilter) return false;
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
        lead.company?.toLowerCase().includes(query)
      );
    }
    return true;
  });

  const stats = {
    total: visibleLeads.length,
    notContacted: visibleLeads.filter(l => l.contact_status === 'not_contacted').length,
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

  const getUserName = (email) => allUsers.find(u => u.email === email)?.full_name || email;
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

  if (isLoading) {
    return <div className="p-8 text-center">Loading...</div>;
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Leads Management</h1>
          <p className="text-slate-500 mt-1">Import, assign, track, and convert leads</p>
        </div>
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
                <SelectItem value="contacted">Contacted</SelectItem>
                <SelectItem value="interested">Interested</SelectItem>
                <SelectItem value="not_interested">Not Interested</SelectItem>
                <SelectItem value="follow_up_scheduled">Follow-up Scheduled</SelectItem>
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
                {salesUsers.map(u => (
                  <SelectItem key={u.email} value={u.email}>{u.full_name}</SelectItem>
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

      {/* Leads Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">
                  <input
                    type="checkbox"
                    checked={selectedLeads.length === filteredLeads.length && filteredLeads.length > 0}
                    onChange={handleSelectAll}
                    className="w-4 h-4"
                  />
                </TableHead>
                <TableHead>Lead Name</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Contact Status</TableHead>
                <TableHead>Lead Status</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Assigned To</TableHead>
                <TableHead>Follow-up Date</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredLeads.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-12 text-slate-500">
                    No leads found. Import CSV or create a new lead.
                  </TableCell>
                </TableRow>
              ) : (
                filteredLeads.map(lead => {
                  const StatusIcon = statusConfig[lead.status]?.icon || AlertCircle;
                  return (
                    <TableRow 
                      key={lead.id}
                      className="cursor-pointer hover:bg-slate-50"
                      onClick={() => setViewingLead(lead)}
                    >
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedLeads.includes(lead.id)}
                          onChange={() => handleSelectLead(lead.id)}
                          className="w-4 h-4"
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Avatar className="w-8 h-8">
                            <AvatarFallback className="bg-indigo-100 text-indigo-600 text-xs">
                              {getInitials(lead.lead_name)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-medium">{lead.lead_name}</p>
                            {lead.company && <p className="text-xs text-slate-500">{lead.company}</p>}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          <div className="flex items-center gap-1">
                            <PhoneIcon className="w-3 h-3 text-slate-400" />
                            <span>{lead.phone}</span>
                          </div>
                          {lead.email && (
                            <div className="flex items-center gap-1 text-slate-500">
                              <Mail className="w-3 h-3" />
                              <span className="text-xs">{lead.email}</span>
                            </div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge className={
                          lead.contact_status === 'not_contacted' ? 'bg-red-100 text-red-700' :
                          lead.contact_status === 'contacted' ? 'bg-blue-100 text-blue-700' :
                          lead.contact_status === 'interested' ? 'bg-green-100 text-green-700' :
                          lead.contact_status === 'not_interested' ? 'bg-slate-100 text-slate-700' :
                          'bg-amber-100 text-amber-700'
                        }>
                          {lead.contact_status?.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge className={statusConfig[lead.status]?.color}>
                          <StatusIcon className="w-3 h-3 mr-1" />
                          {statusConfig[lead.status]?.label}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={
                          lead.priority === 'urgent' ? 'border-red-300 text-red-700' :
                          lead.priority === 'high' ? 'border-orange-300 text-orange-700' :
                          lead.priority === 'medium' ? 'border-amber-300 text-amber-700' :
                          'border-slate-300 text-slate-700'
                        }>
                          {lead.priority}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {lead.assigned_to ? (
                          <div className="flex items-center gap-2">
                            <Avatar className="w-6 h-6">
                              <AvatarFallback className="text-xs">
                                {getInitials(getUserName(lead.assigned_to))}
                              </AvatarFallback>
                            </Avatar>
                            <span className="text-sm">{getUserName(lead.assigned_to)}</span>
                          </div>
                        ) : (
                          <Badge variant="outline" className="text-amber-600">Unassigned</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {lead.follow_up_date ? format(new Date(lead.follow_up_date), 'MMM d') : '-'}
                      </TableCell>
                      <TableCell className="text-sm text-slate-500">
                        {format(new Date(lead.created_date), 'MMM d, yyyy')}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Dialogs */}
      <ImportLeadsDialog 
        open={showImportDialog}
        onOpenChange={setShowImportDialog}
        salesUsers={salesUsers}
      />

      <AssignLeadsDialog
        open={showAssignDialog}
        onOpenChange={setShowAssignDialog}
        selectedLeads={selectedLeads}
        leads={leads}
        salesUsers={salesUsers}
        onSuccess={() => {
          setSelectedLeads([]);
          setShowAssignDialog(false);
        }}
      />

      <LeadDetailDialog
        lead={viewingLead}
        open={!!viewingLead}
        onOpenChange={(open) => !open && setViewingLead(null)}
        salesUsers={salesUsers}
      />
    </div>
  );
}