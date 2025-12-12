import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Users,
  Download,
  Upload,
  Filter,
  X,
  UserPlus,
  Lock,
  FileSpreadsheet,
  Edit2,
  Check
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import ClientMasterFilters from '@/components/leads/ClientMasterFilters';
import BulkAssignDialog from '@/components/leads/BulkAssignDialog';
import ImportLeadsWithBatch from '@/components/leads/ImportLeadsWithBatch';
import { toast } from 'sonner';

const statusOptions = ['New', 'Connected', 'Interested', 'Not Interested', 'Follow-up', 'Closed', 'Wrong Number', 'Duplicate'];
const priorityOptions = ['Low', 'Medium', 'High'];

const statusColors = {
  'New': 'bg-blue-100 text-blue-700',
  'Connected': 'bg-green-100 text-green-700',
  'Interested': 'bg-purple-100 text-purple-700',
  'Not Interested': 'bg-red-100 text-red-700',
  'Follow-up': 'bg-yellow-100 text-yellow-700',
  'Closed': 'bg-emerald-100 text-emerald-700',
  'Wrong Number': 'bg-slate-100 text-slate-700',
  'Duplicate': 'bg-orange-100 text-orange-700'
};

const priorityColors = {
  'Low': 'bg-slate-100 text-slate-700',
  'Medium': 'bg-blue-100 text-blue-700',
  'High': 'bg-red-100 text-red-700'
};

export default function ClientMasterSheet() {
  const [user, setUser] = useState(null);
  const [filters, setFilters] = useState({
    search: '',
    status: 'all',
    priority: 'all',
    assignedTo: 'all',
    leadSource: 'all',
    batch: 'all',
    dateRange: 'all'
  });
  const [selectedLeads, setSelectedLeads] = useState([]);
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editingCell, setEditingCell] = useState(null);
  const [editValue, setEditValue] = useState('');

  const queryClient = useQueryClient();

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
      } catch (e) {
        console.log('User not authenticated');
      }
    };
    fetchUser();
  }, []);

  const { data: teamData } = useQuery({
    queryKey: ['team-data-master'],
    queryFn: async () => {
      const response = await base44.functions.invoke('getDashboardUsers');
      return response.data;
    },
  });

  const usersFromEntity = teamData?.users || [];
  const invitations = teamData?.invitations || [];

  const allUsers = [
    ...usersFromEntity,
    ...invitations
      .filter(inv => inv.status === 'accepted')
      .filter(inv => !usersFromEntity.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
      .map(inv => ({
        id: inv.id,
        email: inv.email,
        full_name: inv.full_name || inv.email?.split('@')[0],
        department_id: inv.department_id,
        user_category: inv.user_category,
        reports_to: inv.reports_to
      }))
  ];

  const { data: departments = [] } = useQuery({
    queryKey: ['departments-master'],
    queryFn: () => base44.entities.Department.list(),
  });

  const { data: builders = [] } = useQuery({
    queryKey: ['builders-master'],
    queryFn: () => base44.entities.Builder.list(),
  });

  const { data: allLeads = [], isLoading } = useQuery({
    queryKey: ['all-leads-master'],
    queryFn: () => base44.entities.Lead.list('-created_date', 5000),
    enabled: !!user,
  });

  const updateLeadMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Lead.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['all-leads-master'] });
      toast.success('Lead updated successfully');
    },
  });

  // Permission check
  const salesDeptIds = departments
    .filter(d => d.name?.toLowerCase().includes('sales'))
    .map(d => d.id);
  const isSalesUser = user?.department_id && salesDeptIds.includes(user.department_id);
  const isAdmin = user?.role === 'admin';
  const isSalesHead = user?.user_category === 'internal' && isSalesUser;
  const isSalesManager = isSalesUser && allUsers.some(u => u.reports_to === user?.email);
  const canEdit = isAdmin; // Only admin can edit

  // Access control
  if (user && !isAdmin && !isSalesHead && !isSalesManager) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center p-6">
        <Card className="max-w-md">
          <CardHeader>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                <Lock className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <CardTitle>Access Denied</CardTitle>
                <CardDescription>Sales team access required</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-slate-600 mb-4">
              You need sales team privileges to access the Client Master Sheet.
            </p>
            <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
              Restricted Feature
            </Badge>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Filter leads based on role
  const visibleLeads = allLeads.filter(lead => {
    if (isAdmin) return true;
    
    if (isSalesHead && user?.department_id) {
      // Sales Head sees only their department
      const assignedUser = allUsers.find(u => u.email === lead.assigned_to_email);
      return assignedUser?.department_id === user.department_id;
    }
    
    if (isSalesManager) {
      // Manager sees leads assigned to their team members
      const teamMembers = allUsers.filter(u => u.reports_to === user.email);
      const teamEmails = teamMembers.map(m => m.email);
      return teamEmails.includes(lead.assigned_to_email);
    }
    
    return false;
  });

  // Apply filters
  const filteredLeads = visibleLeads.filter(lead => {
    if (filters.search) {
      const searchLower = filters.search.toLowerCase();
      if (
        !lead.name?.toLowerCase().includes(searchLower) &&
        !lead.phone?.toLowerCase().includes(searchLower) &&
        !lead.email?.toLowerCase().includes(searchLower)
      ) {
        return false;
      }
    }
    if (filters.status !== 'all' && lead.status !== filters.status) return false;
    if (filters.priority !== 'all' && lead.priority !== filters.priority) return false;
    if (filters.assignedTo !== 'all') {
      if (filters.assignedTo === 'unassigned') {
        if (lead.assigned_to_email) return false;
      } else {
        if (lead.assigned_to_email !== filters.assignedTo) return false;
      }
    }
    if (filters.leadSource !== 'all' && lead.source !== filters.leadSource) return false;
    if (filters.batch !== 'all' && lead.import_batch !== filters.batch) return false;
    return true;
  });

  const handleSelectAll = (checked) => {
    setSelectedLeads(checked ? filteredLeads.map(l => l.id) : []);
  };

  const handleSelectLead = (leadId, checked) => {
    setSelectedLeads(prev =>
      checked ? [...prev, leadId] : prev.filter(id => id !== leadId)
    );
  };

  const handleCellEdit = (leadId, field, value) => {
    // Auto-fill reporting officer based on assignment
    let updateData = { [field]: value };
    
    if (field === 'assigned_to_email' && value) {
      const assignedUser = allUsers.find(u => u.email === value);
      if (assignedUser?.reports_to) {
        updateData.reporting_officer_email = assignedUser.reports_to;
      }
    }
    
    updateLeadMutation.mutate({ id: leadId, data: updateData });
    setEditingCell(null);
    setEditValue('');
  };

  const startEdit = (leadId, field, currentValue) => {
    if (!canEdit) return;
    setEditingCell({ leadId, field });
    setEditValue(currentValue || '');
  };

  const handleExport = async (format = 'csv') => {
    const dataToExport = selectedLeads.length > 0
      ? filteredLeads.filter(l => selectedLeads.includes(l.id))
      : filteredLeads;

    if (format === 'csv') {
      const headers = ['Name', 'Phone', 'Email', 'Status', 'Priority', 'Lead Source', 'Assigned To', 'Reporting Officer', 'Builder', 'Notes', 'Batch', 'Created On', 'Last Updated'];
      const rows = dataToExport.map(lead => [
        lead.name || '',
        lead.phone || '',
        lead.email || '',
        lead.status || '',
        lead.priority || '',
        lead.source || '',
        lead.assigned_to_email || '',
        lead.reporting_officer_email || '',
        lead.builder_id ? builders.find(b => b.id === lead.builder_id)?.name || '' : '',
        lead.notes || '',
        lead.import_batch || '',
        lead.created_date ? format(new Date(lead.created_date), 'yyyy-MM-dd') : '',
        lead.updated_date ? format(new Date(lead.updated_date), 'yyyy-MM-dd HH:mm') : ''
      ]);

      const csv = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `client-master-sheet-${format(new Date(), 'yyyy-MM-dd')}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
      toast.success('Export completed');
    }
  };

  if (isLoading || !user) {
    return (
      <div className="p-6 lg:p-8 space-y-6">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const uniqueBatches = [...new Set(allLeads.map(l => l.import_batch).filter(Boolean))];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg">
            <FileSpreadsheet className="w-8 h-8 text-white" />
          </div>
          <div>
            <h1 className="text-4xl font-bold bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 bg-clip-text text-transparent">
              Client Master Sheet
            </h1>
            <p className="text-slate-600 mt-1">
              {isAdmin ? 'Centralized client database - Full access' : isSalesHead ? 'View department clients' : 'View team clients'}
            </p>
          </div>
        </div>

        {/* Action Bar */}
        <div className="flex flex-wrap items-center gap-3">
          {canEdit && (
            <>
              <Button onClick={() => setImportOpen(true)} className="bg-indigo-600 hover:bg-indigo-700">
                <Upload className="w-4 h-4 mr-2" />
                Import with Batch
              </Button>
              <Button variant="outline" onClick={() => handleExport('csv')}>
                <Download className="w-4 h-4 mr-2" />
                Export {selectedLeads.length > 0 && `(${selectedLeads.length})`}
              </Button>
            </>
          )}
          {selectedLeads.length > 0 && canEdit && (
            <Button
              variant="outline"
              onClick={() => setBulkAssignOpen(true)}
              className="border-purple-300 text-purple-700 hover:bg-purple-50"
            >
              <UserPlus className="w-4 h-4 mr-2" />
              Assign Selected ({selectedLeads.length})
            </Button>
          )}
          <div className="ml-auto">
            <Badge variant="outline" className="text-lg px-4 py-2">
              {filteredLeads.length} Clients
            </Badge>
          </div>
        </div>
      </div>

      {/* Filters */}
      <ClientMasterFilters
        filters={filters}
        onFilterChange={setFilters}
        users={allUsers}
        batches={uniqueBatches}
      />

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {canEdit && (
                    <TableHead className="w-12">
                      <Checkbox
                        checked={selectedLeads.length === filteredLeads.length && filteredLeads.length > 0}
                        onCheckedChange={handleSelectAll}
                      />
                    </TableHead>
                  )}
                  <TableHead>Client Name</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Lead Source</TableHead>
                  <TableHead>Assigned To</TableHead>
                  <TableHead>Reporting Officer</TableHead>
                  <TableHead>Builder</TableHead>
                  <TableHead>Batch</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead>Created On</TableHead>
                  <TableHead>Last Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLeads.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={canEdit ? 14 : 13} className="text-center py-12 text-slate-500">
                      No clients found. {canEdit ? 'Import or add clients to get started.' : ''}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredLeads.map((lead) => {
                    const assignedUser = allUsers.find(u => u.email === lead.assigned_to_email);
                    const reportingOfficer = allUsers.find(u => u.email === lead.reporting_officer_email);
                    
                    return (
                      <TableRow key={lead.id} className="group hover:bg-slate-50">
                        {canEdit && (
                          <TableCell>
                            <Checkbox
                              checked={selectedLeads.includes(lead.id)}
                              onCheckedChange={(checked) => handleSelectLead(lead.id, checked)}
                            />
                          </TableCell>
                        )}
                        
                        {/* Name - Editable */}
                        <TableCell>
                          {editingCell?.leadId === lead.id && editingCell?.field === 'name' ? (
                            <div className="flex items-center gap-1">
                              <Input
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                className="h-8"
                                autoFocus
                                onBlur={() => handleCellEdit(lead.id, 'name', editValue)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleCellEdit(lead.id, 'name', editValue);
                                  if (e.key === 'Escape') setEditingCell(null);
                                }}
                              />
                            </div>
                          ) : (
                            <div
                              className={cn("px-2 py-1 rounded flex items-center justify-between group/cell", canEdit && "cursor-pointer hover:bg-slate-100")}
                              onClick={() => startEdit(lead.id, 'name', lead.name)}
                            >
                              <span className="font-medium">{lead.name || '-'}</span>
                              {canEdit && <Edit2 className="w-3 h-3 opacity-0 group-hover/cell:opacity-100 text-slate-400" />}
                            </div>
                          )}
                        </TableCell>

                        {/* Phone */}
                        <TableCell className="font-mono text-sm">{lead.phone}</TableCell>

                        {/* Email - Editable */}
                        <TableCell>
                          {editingCell?.leadId === lead.id && editingCell?.field === 'email' ? (
                            <Input
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              className="h-8"
                              autoFocus
                              onBlur={() => handleCellEdit(lead.id, 'email', editValue)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleCellEdit(lead.id, 'email', editValue);
                                if (e.key === 'Escape') setEditingCell(null);
                              }}
                            />
                          ) : (
                            <div
                              className={cn("px-2 py-1 rounded text-sm", canEdit && "cursor-pointer hover:bg-slate-100")}
                              onClick={() => startEdit(lead.id, 'email', lead.email)}
                            >
                              {lead.email || '-'}
                            </div>
                          )}
                        </TableCell>

                        {/* Status - Dropdown */}
                        <TableCell>
                          {canEdit ? (
                            <Select
                              value={lead.status || 'New'}
                              onValueChange={(value) => handleCellEdit(lead.id, 'status', value)}
                            >
                              <SelectTrigger className="h-8 w-40">
                                <Badge className={cn('text-xs', statusColors[lead.status || 'New'])}>
                                  {lead.status || 'New'}
                                </Badge>
                              </SelectTrigger>
                              <SelectContent>
                                {statusOptions.map(status => (
                                  <SelectItem key={status} value={status}>
                                    <Badge className={cn('text-xs', statusColors[status])}>{status}</Badge>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Badge className={cn('text-xs', statusColors[lead.status || 'New'])}>
                              {lead.status || 'New'}
                            </Badge>
                          )}
                        </TableCell>

                        {/* Priority - Dropdown */}
                        <TableCell>
                          {canEdit ? (
                            <Select
                              value={lead.priority || 'Medium'}
                              onValueChange={(value) => handleCellEdit(lead.id, 'priority', value)}
                            >
                              <SelectTrigger className="h-8 w-32">
                                <Badge className={cn('text-xs', priorityColors[lead.priority || 'Medium'])}>
                                  {lead.priority || 'Medium'}
                                </Badge>
                              </SelectTrigger>
                              <SelectContent>
                                {priorityOptions.map(priority => (
                                  <SelectItem key={priority} value={priority}>
                                    <Badge className={cn('text-xs', priorityColors[priority])}>{priority}</Badge>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Badge className={cn('text-xs', priorityColors[lead.priority || 'Medium'])}>
                              {lead.priority || 'Medium'}
                            </Badge>
                          )}
                        </TableCell>

                        {/* Lead Source */}
                        <TableCell>
                          <Badge variant="outline" className="text-xs">{lead.source || '-'}</Badge>
                        </TableCell>

                        {/* Assigned To - Dropdown */}
                        <TableCell>
                          {canEdit ? (
                            <Select
                              value={lead.assigned_to_email || 'unassigned'}
                              onValueChange={(value) => handleCellEdit(lead.id, 'assigned_to_email', value === 'unassigned' ? null : value)}
                            >
                              <SelectTrigger className="h-8 w-48">
                                <SelectValue placeholder="Unassigned" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="unassigned">Unassigned</SelectItem>
                                {allUsers.filter(u => salesDeptIds.includes(u.department_id)).map(u => (
                                  <SelectItem key={u.email} value={u.email}>
                                    {u.full_name || u.email}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <span className="text-sm">{assignedUser?.full_name || lead.assigned_to_email || 'Unassigned'}</span>
                          )}
                        </TableCell>

                        {/* Reporting Officer */}
                        <TableCell>
                          <span className="text-sm text-slate-600">
                            {reportingOfficer?.full_name || lead.reporting_officer_email || '-'}
                          </span>
                        </TableCell>

                        {/* Builder - Dropdown */}
                        <TableCell>
                          {canEdit ? (
                            <Select
                              value={lead.builder_id || 'none'}
                              onValueChange={(value) => handleCellEdit(lead.id, 'builder_id', value === 'none' ? null : value)}
                            >
                              <SelectTrigger className="h-8 w-40">
                                <SelectValue placeholder="None" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">None</SelectItem>
                                {builders.map(b => (
                                  <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <span className="text-sm">
                              {lead.builder_id ? builders.find(b => b.id === lead.builder_id)?.name || '-' : '-'}
                            </span>
                          )}
                        </TableCell>

                        {/* Batch */}
                        <TableCell>
                          {lead.import_batch && (
                            <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-200">
                              {lead.import_batch}
                            </Badge>
                          )}
                        </TableCell>

                        {/* Notes - Editable */}
                        <TableCell className="max-w-xs">
                          {editingCell?.leadId === lead.id && editingCell?.field === 'notes' ? (
                            <Input
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              className="h-8"
                              autoFocus
                              onBlur={() => handleCellEdit(lead.id, 'notes', editValue)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleCellEdit(lead.id, 'notes', editValue);
                                if (e.key === 'Escape') setEditingCell(null);
                              }}
                            />
                          ) : (
                            <div
                              className={cn("px-2 py-1 rounded text-sm truncate", canEdit && "cursor-pointer hover:bg-slate-100")}
                              onClick={() => startEdit(lead.id, 'notes', lead.notes)}
                            >
                              {lead.notes || '-'}
                            </div>
                          )}
                        </TableCell>

                        {/* Created On */}
                        <TableCell className="text-sm text-slate-500">
                          {lead.created_date ? format(new Date(lead.created_date), 'MMM d, yyyy') : '-'}
                        </TableCell>

                        {/* Last Updated */}
                        <TableCell className="text-sm text-slate-500">
                          {lead.updated_date ? format(new Date(lead.updated_date), 'MMM d, HH:mm') : '-'}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Dialogs */}
      {canEdit && (
        <>
          <BulkAssignDialog
            open={bulkAssignOpen}
            onOpenChange={setBulkAssignOpen}
            selectedLeads={selectedLeads}
            allLeads={filteredLeads}
            users={allUsers.filter(u => salesDeptIds.includes(u.department_id))}
            onSuccess={() => {
              setSelectedLeads([]);
              queryClient.invalidateQueries({ queryKey: ['all-leads-master'] });
            }}
          />

          <ImportLeadsWithBatch
            open={importOpen}
            onOpenChange={setImportOpen}
            onSuccess={() => {
              queryClient.invalidateQueries({ queryKey: ['all-leads-master'] });
            }}
          />
        </>
      )}
    </div>
  );
}