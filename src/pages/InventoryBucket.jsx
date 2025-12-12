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
  Check,
  Plus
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
  const [focusedCell, setFocusedCell] = useState(null);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [bulkAction, setBulkAction] = useState(null);
  const [sortConfig, setSortConfig] = useState({ field: null, direction: 'asc' });
  const [copiedData, setCopiedData] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);
  const [columnWidths, setColumnWidths] = useState({});
  const [resizingColumn, setResizingColumn] = useState(null);
  const [visibleColumns, setVisibleColumns] = useState({
    name: true,
    phone: true,
    email: true,
    status: true,
    priority: true,
    source: true,
    assigned_to_email: true,
    reporting_officer_email: true,
    builder_id: true,
    import_batch: true,
    notes: true,
    created_date: true,
    updated_date: true
  });
  const [addRowOpen, setAddRowOpen] = useState(false);

  const queryClient = useQueryClient();
  const tableRef = React.useRef(null);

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

  // Apply sorting
  const sortedLeads = React.useMemo(() => {
    if (!sortConfig.field) return visibleLeads;
    
    return [...visibleLeads].sort((a, b) => {
      const aVal = a[sortConfig.field] || '';
      const bVal = b[sortConfig.field] || '';
      
      if (sortConfig.direction === 'asc') {
        return aVal > bVal ? 1 : -1;
      } else {
        return aVal < bVal ? 1 : -1;
      }
    });
  }, [visibleLeads, sortConfig]);

  // Apply filters
  const filteredLeads = sortedLeads.filter(lead => {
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

  const handleSelectLead = (leadId, checked, event) => {
    if (event?.shiftKey && selectedLeads.length > 0) {
      // Shift+Click: Select range
      const lastSelected = selectedLeads[selectedLeads.length - 1];
      const lastIndex = filteredLeads.findIndex(l => l.id === lastSelected);
      const currentIndex = filteredLeads.findIndex(l => l.id === leadId);
      const start = Math.min(lastIndex, currentIndex);
      const end = Math.max(lastIndex, currentIndex);
      const rangeIds = filteredLeads.slice(start, end + 1).map(l => l.id);
      setSelectedLeads(prev => [...new Set([...prev, ...rangeIds])]);
    } else if (event?.ctrlKey || event?.metaKey) {
      // Ctrl/Cmd+Click: Toggle individual
      setSelectedLeads(prev =>
        prev.includes(leadId) ? prev.filter(id => id !== leadId) : [...prev, leadId]
      );
    } else {
      // Normal click
      setSelectedLeads(prev =>
        checked ? [...prev, leadId] : prev.filter(id => id !== leadId)
      );
    }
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

  const handleBulkEdit = (field, value) => {
    if (!canEdit || selectedLeads.length === 0) return;
    
    selectedLeads.forEach(leadId => {
      let updateData = { [field]: value };
      
      if (field === 'assigned_to_email' && value) {
        const assignedUser = allUsers.find(u => u.email === value);
        if (assignedUser?.reports_to) {
          updateData.reporting_officer_email = assignedUser.reports_to;
        }
      }
      
      updateLeadMutation.mutate({ id: leadId, data: updateData });
    });
    
    setSelectedLeads([]);
    setBulkAction(null);
    toast.success(`Updated ${selectedLeads.length} leads`);
  };

  const handleBulkDelete = () => {
    if (!canEdit || selectedLeads.length === 0) return;
    
    if (confirm(`Delete ${selectedLeads.length} selected leads? This cannot be undone.`)) {
      selectedLeads.forEach(leadId => {
        base44.entities.Lead.delete(leadId);
      });
      setSelectedLeads([]);
      queryClient.invalidateQueries({ queryKey: ['all-leads-master'] });
      toast.success(`Deleted ${selectedLeads.length} leads`);
    }
  };

  const handleKeyNavigation = (e, leadIndex, field) => {
    const fields = ['name', 'phone', 'email', 'status', 'priority', 'source', 'assigned_to_email', 'builder_id', 'notes'];
    const currentFieldIndex = fields.indexOf(field);
    
    // Copy
    if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
      e.preventDefault();
      const lead = filteredLeads[leadIndex];
      const value = lead[field] || '';
      setCopiedData({ value, field });
      navigator.clipboard.writeText(value.toString());
      toast.success('Copied to clipboard');
    }
    // Paste
    else if ((e.ctrlKey || e.metaKey) && e.key === 'v' && canEdit) {
      e.preventDefault();
      navigator.clipboard.readText().then(text => {
        const lead = filteredLeads[leadIndex];
        handleCellEdit(lead.id, field, text);
      });
    }
    // Fill Down (Ctrl+D)
    else if ((e.ctrlKey || e.metaKey) && e.key === 'd' && canEdit && selectedLeads.length > 0) {
      e.preventDefault();
      const lead = filteredLeads[leadIndex];
      const value = lead[field];
      selectedLeads.forEach(leadId => {
        handleCellEdit(leadId, field, value);
      });
      toast.success('Filled down to selected cells');
    }
    else if (e.key === 'ArrowUp' && leadIndex > 0) {
      e.preventDefault();
      setFocusedCell({ leadIndex: leadIndex - 1, field });
    } else if (e.key === 'ArrowDown' && leadIndex < filteredLeads.length - 1) {
      e.preventDefault();
      setFocusedCell({ leadIndex: leadIndex + 1, field });
    } else if (e.key === 'ArrowLeft' && currentFieldIndex > 0) {
      e.preventDefault();
      setFocusedCell({ leadIndex, field: fields[currentFieldIndex - 1] });
    } else if (e.key === 'ArrowRight' && currentFieldIndex < fields.length - 1) {
      e.preventDefault();
      setFocusedCell({ leadIndex, field: fields[currentFieldIndex + 1] });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const lead = filteredLeads[leadIndex];
      startEdit(lead.id, field, lead[field]);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey && currentFieldIndex > 0) {
        setFocusedCell({ leadIndex, field: fields[currentFieldIndex - 1] });
      } else if (!e.shiftKey && currentFieldIndex < fields.length - 1) {
        setFocusedCell({ leadIndex, field: fields[currentFieldIndex + 1] });
      }
    }
  };

  const handleSort = (field) => {
    setSortConfig(prev => ({
      field,
      direction: prev.field === field && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const handleContextMenu = (e, lead, field) => {
    if (!canEdit) return;
    e.preventDefault();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      lead,
      field
    });
  };

  const handleCopy = () => {
    if (contextMenu) {
      const value = contextMenu.lead[contextMenu.field] || '';
      navigator.clipboard.writeText(value.toString());
      toast.success('Copied');
      setContextMenu(null);
    }
  };

  const handlePaste = async () => {
    if (contextMenu) {
      const text = await navigator.clipboard.readText();
      handleCellEdit(contextMenu.lead.id, contextMenu.field, text);
      setContextMenu(null);
    }
  };

  const handleClear = () => {
    if (contextMenu) {
      handleCellEdit(contextMenu.lead.id, contextMenu.field, '');
      setContextMenu(null);
    }
  };

  // Close context menu on click outside
  React.useEffect(() => {
    const handleClick = () => setContextMenu(null);
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);

  const createLeadMutation = useMutation({
    mutationFn: (data) => base44.entities.Lead.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['all-leads-master'] });
      setAddRowOpen(false);
      toast.success('New lead added');
    },
  });

  const handleAddRow = () => {
    createLeadMutation.mutate({
      name: '',
      phone: '',
      status: 'New',
      priority: 'Medium',
      source: 'Walk-in'
    });
  };

  const toggleColumn = (column) => {
    setVisibleColumns(prev => ({ ...prev, [column]: !prev[column] }));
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
              <Button onClick={handleAddRow} className="bg-green-600 hover:bg-green-700">
                <Plus className="w-4 h-4 mr-2" />
                Add Row
              </Button>
              <Button onClick={() => setImportOpen(true)} className="bg-indigo-600 hover:bg-indigo-700">
                <Upload className="w-4 h-4 mr-2" />
                Import with Batch
              </Button>
              <Button variant="outline" onClick={() => handleExport('csv')}>
                <Download className="w-4 h-4 mr-2" />
                Export {selectedLeads.length > 0 && `(${selectedLeads.length})`}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline">
                    <Filter className="w-4 h-4 mr-2" />
                    Columns
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <div className="p-2 space-y-1">
                    <div className="text-xs font-semibold text-slate-500 mb-2">Show/Hide Columns</div>
                    {[
                      { key: 'name', label: 'Client Name' },
                      { key: 'phone', label: 'Phone' },
                      { key: 'email', label: 'Email' },
                      { key: 'status', label: 'Status' },
                      { key: 'priority', label: 'Priority' },
                      { key: 'source', label: 'Lead Source' },
                      { key: 'assigned_to_email', label: 'Assigned To' },
                      { key: 'reporting_officer_email', label: 'Reporting Officer' },
                      { key: 'builder_id', label: 'Builder' },
                      { key: 'import_batch', label: 'Batch' },
                      { key: 'notes', label: 'Notes' },
                      { key: 'created_date', label: 'Created On' },
                      { key: 'updated_date', label: 'Last Updated' },
                    ].map(col => (
                      <div key={col.key} className="flex items-center gap-2 px-2 py-1 hover:bg-slate-100 rounded cursor-pointer" onClick={() => toggleColumn(col.key)}>
                        <Checkbox checked={visibleColumns[col.key]} />
                        <span className="text-sm">{col.label}</span>
                      </div>
                    ))}
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>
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

      {/* Quick Actions Toolbar */}
      {selectedLeads.length > 0 && canEdit && (
        <Card className="border-2 border-indigo-200 bg-gradient-to-r from-indigo-50 to-purple-50">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Badge className="bg-indigo-600 text-white px-3 py-1">
                  {selectedLeads.length} Selected
                </Badge>
                <span className="text-sm text-slate-600">Quick Actions:</span>
              </div>
              <div className="flex items-center gap-2">
                <Select onValueChange={(value) => handleBulkEdit('status', value)}>
                  <SelectTrigger className="h-9 w-48 bg-white">
                    <SelectValue placeholder="Update Status" />
                  </SelectTrigger>
                  <SelectContent>
                    {statusOptions.map(status => (
                      <SelectItem key={status} value={status}>{status}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select onValueChange={(value) => handleBulkEdit('priority', value)}>
                  <SelectTrigger className="h-9 w-48 bg-white">
                    <SelectValue placeholder="Update Priority" />
                  </SelectTrigger>
                  <SelectContent>
                    {priorityOptions.map(priority => (
                      <SelectItem key={priority} value={priority}>{priority}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select onValueChange={(value) => handleBulkEdit('assigned_to_email', value)}>
                  <SelectTrigger className="h-9 w-48 bg-white">
                    <SelectValue placeholder="Assign To" />
                  </SelectTrigger>
                  <SelectContent>
                    {allUsers.filter(u => salesDeptIds.includes(u.department_id)).map(u => (
                      <SelectItem key={u.email} value={u.email}>
                        {u.full_name || u.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleBulkDelete}
                  className="text-red-600 hover:text-red-700 hover:bg-red-50"
                >
                  <X className="w-4 h-4 mr-1" />
                  Delete
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedLeads([])}
                >
                  Clear Selection
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto relative" ref={tableRef}>
            <Table>
              <TableHeader className="sticky top-0 bg-white z-10 shadow-sm">
                <TableRow>
                  {canEdit && (
                    <TableHead className="w-12 bg-slate-50">
                      <Checkbox
                        checked={selectedLeads.length === filteredLeads.length && filteredLeads.length > 0}
                        onCheckedChange={handleSelectAll}
                      />
                    </TableHead>
                  )}
                  {visibleColumns.name && (
                    <TableHead 
                      className="cursor-pointer hover:bg-slate-100 select-none bg-slate-50 border-r"
                      onClick={() => handleSort('name')}
                      style={{ width: columnWidths.name || 'auto' }}
                    >
                      <div className="flex items-center justify-between">
                        Client Name
                        {sortConfig.field === 'name' && (
                          <span className="ml-2">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </div>
                    </TableHead>
                  )}
                  {visibleColumns.phone && (
                    <TableHead 
                      className="cursor-pointer hover:bg-slate-100 select-none bg-slate-50 border-r"
                      onClick={() => handleSort('phone')}
                      style={{ width: columnWidths.phone || 'auto' }}
                    >
                      <div className="flex items-center justify-between">
                        Phone
                        {sortConfig.field === 'phone' && (
                          <span className="ml-2">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </div>
                    </TableHead>
                  )}
                  {visibleColumns.email && (
                    <TableHead 
                      className="cursor-pointer hover:bg-slate-100 select-none bg-slate-50 border-r"
                      onClick={() => handleSort('email')}
                      style={{ width: columnWidths.email || 'auto' }}
                    >
                      <div className="flex items-center justify-between">
                        Email
                        {sortConfig.field === 'email' && (
                          <span className="ml-2">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </div>
                    </TableHead>
                  )}
                  {visibleColumns.status && (
                    <TableHead 
                      className="cursor-pointer hover:bg-slate-100 select-none bg-slate-50 border-r"
                      onClick={() => handleSort('status')}
                    >
                      <div className="flex items-center justify-between">
                        Status
                        {sortConfig.field === 'status' && (
                          <span className="ml-2">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </div>
                    </TableHead>
                  )}
                  {visibleColumns.priority && (
                    <TableHead 
                      className="cursor-pointer hover:bg-slate-100 select-none bg-slate-50 border-r"
                      onClick={() => handleSort('priority')}
                    >
                      <div className="flex items-center justify-between">
                        Priority
                        {sortConfig.field === 'priority' && (
                          <span className="ml-2">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </div>
                    </TableHead>
                  )}
                  {visibleColumns.source && (
                    <TableHead 
                      className="cursor-pointer hover:bg-slate-100 select-none bg-slate-50 border-r"
                      onClick={() => handleSort('source')}
                    >
                      <div className="flex items-center justify-between">
                        Lead Source
                        {sortConfig.field === 'source' && (
                          <span className="ml-2">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </div>
                    </TableHead>
                  )}
                  {visibleColumns.assigned_to_email && (
                    <TableHead 
                      className="cursor-pointer hover:bg-slate-100 select-none bg-slate-50 border-r"
                      onClick={() => handleSort('assigned_to_email')}
                    >
                      <div className="flex items-center justify-between">
                        Assigned To
                        {sortConfig.field === 'assigned_to_email' && (
                          <span className="ml-2">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </div>
                    </TableHead>
                  )}
                  {visibleColumns.reporting_officer_email && (
                    <TableHead className="bg-slate-50 border-r">Reporting Officer</TableHead>
                  )}
                  {visibleColumns.builder_id && (
                    <TableHead 
                      className="cursor-pointer hover:bg-slate-100 select-none bg-slate-50 border-r"
                      onClick={() => handleSort('builder_id')}
                    >
                      <div className="flex items-center justify-between">
                        Builder
                        {sortConfig.field === 'builder_id' && (
                          <span className="ml-2">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </div>
                    </TableHead>
                  )}
                  {visibleColumns.import_batch && (
                    <TableHead className="bg-slate-50 border-r">Batch</TableHead>
                  )}
                  {visibleColumns.notes && (
                    <TableHead className="bg-slate-50 border-r">Notes</TableHead>
                  )}
                  {visibleColumns.created_date && (
                    <TableHead 
                      className="cursor-pointer hover:bg-slate-100 select-none bg-slate-50 border-r"
                      onClick={() => handleSort('created_date')}
                    >
                      <div className="flex items-center justify-between">
                        Created On
                        {sortConfig.field === 'created_date' && (
                          <span className="ml-2">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </div>
                    </TableHead>
                  )}
                  {visibleColumns.updated_date && (
                    <TableHead 
                      className="cursor-pointer hover:bg-slate-100 select-none bg-slate-50"
                      onClick={() => handleSort('updated_date')}
                    >
                      <div className="flex items-center justify-between">
                        Last Updated
                        {sortConfig.field === 'updated_date' && (
                          <span className="ml-2">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </div>
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLeads.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={20} className="text-center py-12 text-slate-500">
                      No clients found. {canEdit ? 'Import or add clients to get started.' : ''}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredLeads.map((lead, leadIndex) => {
                    const assignedUser = allUsers.find(u => u.email === lead.assigned_to_email);
                    const reportingOfficer = allUsers.find(u => u.email === lead.reporting_officer_email);
                    const isSelected = selectedLeads.includes(lead.id);
                    
                    return (
                      <TableRow 
                        key={lead.id} 
                        className={cn(
                          "group hover:bg-slate-50",
                          isSelected && "bg-indigo-50 hover:bg-indigo-100"
                        )}
                      >
                        {canEdit && (
                          <TableCell>
                            <Checkbox
                              checked={selectedLeads.includes(lead.id)}
                              onCheckedChange={(checked, event) => handleSelectLead(lead.id, checked, event?.nativeEvent)}
                            />
                          </TableCell>
                        )}
                        
                        {/* Name - Editable */}
                        {visibleColumns.name && (
                        <TableCell>
                          {editingCell?.leadId === lead.id && editingCell?.field === 'name' ? (
                            <Input
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              className="h-8 min-w-[200px]"
                              autoFocus
                              onBlur={() => handleCellEdit(lead.id, 'name', editValue)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  handleCellEdit(lead.id, 'name', editValue);
                                  const nextIndex = leadIndex + 1;
                                  if (nextIndex < filteredLeads.length) {
                                    setFocusedCell({ leadIndex: nextIndex, field: 'name' });
                                  }
                                }
                                if (e.key === 'Escape') setEditingCell(null);
                              }}
                            />
                          ) : (
                            <div
                              className={cn(
                                "px-2 py-1 rounded flex items-center justify-between group/cell min-h-[32px]",
                                canEdit && "cursor-pointer hover:bg-indigo-50",
                                focusedCell?.leadIndex === leadIndex && focusedCell?.field === 'name' && "ring-2 ring-indigo-400"
                              )}
                              onClick={() => canEdit && startEdit(lead.id, 'name', lead.name)}
                              onContextMenu={(e) => handleContextMenu(e, lead, 'name')}
                              onKeyDown={(e) => handleKeyNavigation(e, leadIndex, 'name')}
                              tabIndex={0}
                            >
                              <span className="font-medium">{lead.name || (canEdit ? 'Click to edit' : '-')}</span>
                              {canEdit && <Edit2 className="w-3 h-3 opacity-0 group-hover/cell:opacity-100 text-slate-400" />}
                            </div>
                          )}
                        </TableCell>
                        )}

                        {/* Phone */}
                        {visibleColumns.phone && (
                          <TableCell className="font-mono text-sm">{lead.phone}</TableCell>
                        )}

                        {/* Email - Editable */}
                        {visibleColumns.email && (
                        <TableCell>
                          {editingCell?.leadId === lead.id && editingCell?.field === 'email' ? (
                            <Input
                              type="email"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              className="h-8 min-w-[200px]"
                              autoFocus
                              onBlur={() => handleCellEdit(lead.id, 'email', editValue)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  handleCellEdit(lead.id, 'email', editValue);
                                  const nextIndex = leadIndex + 1;
                                  if (nextIndex < filteredLeads.length) {
                                    setFocusedCell({ leadIndex: nextIndex, field: 'email' });
                                  }
                                }
                                if (e.key === 'Escape') setEditingCell(null);
                              }}
                            />
                          ) : (
                            <div
                              className={cn(
                                "px-2 py-1 rounded text-sm min-h-[32px] flex items-center",
                                canEdit && "cursor-pointer hover:bg-indigo-50",
                                focusedCell?.leadIndex === leadIndex && focusedCell?.field === 'email' && "ring-2 ring-indigo-400"
                              )}
                              onClick={() => canEdit && startEdit(lead.id, 'email', lead.email)}
                              onContextMenu={(e) => handleContextMenu(e, lead, 'email')}
                              onKeyDown={(e) => handleKeyNavigation(e, leadIndex, 'email')}
                              tabIndex={0}
                            >
                              {lead.email || (canEdit ? 'Click to edit' : '-')}
                            </div>
                          )}
                        </TableCell>
                        )}

                        {/* Status - Dropdown */}
                        {visibleColumns.status && (
                        <TableCell>
                          <div
                            className={cn(
                              focusedCell?.leadIndex === leadIndex && focusedCell?.field === 'status' && "ring-2 ring-indigo-400 rounded"
                            )}
                            onKeyDown={(e) => handleKeyNavigation(e, leadIndex, 'status')}
                            tabIndex={0}
                          >
                            {canEdit ? (
                              <Select
                                value={lead.status || 'New'}
                                onValueChange={(value) => handleCellEdit(lead.id, 'status', value)}
                              >
                                <SelectTrigger className="h-8 w-40 hover:bg-indigo-50">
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
                          </div>
                        </TableCell>
                        )}

                        {/* Priority - Dropdown */}
                        {visibleColumns.priority && (
                        <TableCell>
                          <div
                            className={cn(
                              focusedCell?.leadIndex === leadIndex && focusedCell?.field === 'priority' && "ring-2 ring-indigo-400 rounded"
                            )}
                            onKeyDown={(e) => handleKeyNavigation(e, leadIndex, 'priority')}
                            tabIndex={0}
                          >
                            {canEdit ? (
                              <Select
                                value={lead.priority || 'Medium'}
                                onValueChange={(value) => handleCellEdit(lead.id, 'priority', value)}
                              >
                                <SelectTrigger className="h-8 w-32 hover:bg-indigo-50">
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
                          </div>
                        </TableCell>
                        )}

                        {/* Lead Source */}
                        {visibleColumns.source && (
                          <TableCell>
                            <Badge variant="outline" className="text-xs">{lead.source || '-'}</Badge>
                          </TableCell>
                        )}

                        {/* Assigned To - Dropdown */}
                        {visibleColumns.assigned_to_email && (
                        <TableCell>
                          <div
                            className={cn(
                              focusedCell?.leadIndex === leadIndex && focusedCell?.field === 'assigned_to_email' && "ring-2 ring-indigo-400 rounded"
                            )}
                            onKeyDown={(e) => handleKeyNavigation(e, leadIndex, 'assigned_to_email')}
                            tabIndex={0}
                          >
                            {canEdit ? (
                              <Select
                                value={lead.assigned_to_email || 'unassigned'}
                                onValueChange={(value) => handleCellEdit(lead.id, 'assigned_to_email', value === 'unassigned' ? null : value)}
                              >
                                <SelectTrigger className="h-8 w-48 hover:bg-indigo-50">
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
                          </div>
                        </TableCell>
                        )}

                        {/* Reporting Officer */}
                        {visibleColumns.reporting_officer_email && (
                          <TableCell>
                            <span className="text-sm text-slate-600">
                              {reportingOfficer?.full_name || lead.reporting_officer_email || '-'}
                            </span>
                          </TableCell>
                        )}

                        {/* Builder - Dropdown */}
                        {visibleColumns.builder_id && (
                        <TableCell>
                          <div
                            className={cn(
                              focusedCell?.leadIndex === leadIndex && focusedCell?.field === 'builder_id' && "ring-2 ring-indigo-400 rounded"
                            )}
                            onKeyDown={(e) => handleKeyNavigation(e, leadIndex, 'builder_id')}
                            tabIndex={0}
                          >
                            {canEdit ? (
                              <Select
                                value={lead.builder_id || 'none'}
                                onValueChange={(value) => handleCellEdit(lead.id, 'builder_id', value === 'none' ? null : value)}
                              >
                                <SelectTrigger className="h-8 w-40 hover:bg-indigo-50">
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
                          </div>
                        </TableCell>
                        )}

                        {/* Batch */}
                        {visibleColumns.import_batch && (
                          <TableCell>
                            {lead.import_batch && (
                              <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-200">
                                {lead.import_batch}
                              </Badge>
                            )}
                          </TableCell>
                        )}

                        {/* Notes - Editable */}
                        {visibleColumns.notes && (
                        <TableCell className="max-w-xs">
                          {editingCell?.leadId === lead.id && editingCell?.field === 'notes' ? (
                            <Input
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              className="h-8 min-w-[200px]"
                              autoFocus
                              onBlur={() => handleCellEdit(lead.id, 'notes', editValue)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  handleCellEdit(lead.id, 'notes', editValue);
                                  const nextIndex = leadIndex + 1;
                                  if (nextIndex < filteredLeads.length) {
                                    setFocusedCell({ leadIndex: nextIndex, field: 'notes' });
                                  }
                                }
                                if (e.key === 'Escape') setEditingCell(null);
                              }}
                            />
                          ) : (
                            <div
                              className={cn(
                                "px-2 py-1 rounded text-sm truncate min-h-[32px] flex items-center",
                                canEdit && "cursor-pointer hover:bg-indigo-50",
                                focusedCell?.leadIndex === leadIndex && focusedCell?.field === 'notes' && "ring-2 ring-indigo-400"
                              )}
                              onClick={() => canEdit && startEdit(lead.id, 'notes', lead.notes)}
                              onContextMenu={(e) => handleContextMenu(e, lead, 'notes')}
                              onKeyDown={(e) => handleKeyNavigation(e, leadIndex, 'notes')}
                              tabIndex={0}
                            >
                              {lead.notes || (canEdit ? 'Click to edit' : '-')}
                            </div>
                          )}
                        </TableCell>
                        )}

                        {/* Created On */}
                        {visibleColumns.created_date && (
                          <TableCell className="text-sm text-slate-500">
                            {lead.created_date ? format(new Date(lead.created_date), 'MMM d, yyyy') : '-'}
                          </TableCell>
                        )}

                        {/* Last Updated */}
                        {visibleColumns.updated_date && (
                          <TableCell className="text-sm text-slate-500">
                            {lead.updated_date ? format(new Date(lead.updated_date), 'MMM d, HH:mm') : '-'}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="fixed bg-white rounded-lg shadow-xl border border-slate-200 py-2 z-50 min-w-[180px]"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            className="w-full px-4 py-2 text-left text-sm hover:bg-slate-100 flex items-center gap-2"
            onClick={handleCopy}
          >
            <span>Copy (Ctrl+C)</span>
          </button>
          <button
            className="w-full px-4 py-2 text-left text-sm hover:bg-slate-100 flex items-center gap-2"
            onClick={handlePaste}
          >
            <span>Paste (Ctrl+V)</span>
          </button>
          <button
            className="w-full px-4 py-2 text-left text-sm hover:bg-slate-100 flex items-center gap-2"
            onClick={handleClear}
          >
            <span>Clear</span>
          </button>
          {selectedLeads.length > 0 && (
            <>
              <div className="border-t border-slate-200 my-1"></div>
              <button
                className="w-full px-4 py-2 text-left text-sm hover:bg-slate-100 flex items-center gap-2"
                onClick={() => {
                  const value = contextMenu.lead[contextMenu.field];
                  selectedLeads.forEach(leadId => {
                    handleCellEdit(leadId, contextMenu.field, value);
                  });
                  setContextMenu(null);
                  toast.success('Filled down');
                }}
              >
                <span>Fill Down (Ctrl+D)</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Keyboard Shortcuts Help */}
      <div className="fixed bottom-4 right-4 bg-white rounded-lg shadow-lg border border-slate-200 p-4 text-xs space-y-1 max-w-xs z-10">
        <div className="font-semibold text-slate-900 mb-2">⌨️ Keyboard Shortcuts</div>
        <div className="text-slate-600">
          <div><kbd className="px-1.5 py-0.5 bg-slate-100 rounded">↑↓←→</kbd> Navigate cells</div>
          <div><kbd className="px-1.5 py-0.5 bg-slate-100 rounded">Enter</kbd> Edit cell</div>
          <div><kbd className="px-1.5 py-0.5 bg-slate-100 rounded">Tab</kbd> Next cell</div>
          <div><kbd className="px-1.5 py-0.5 bg-slate-100 rounded">Ctrl+C</kbd> Copy</div>
          <div><kbd className="px-1.5 py-0.5 bg-slate-100 rounded">Ctrl+V</kbd> Paste</div>
          <div><kbd className="px-1.5 py-0.5 bg-slate-100 rounded">Ctrl+D</kbd> Fill down</div>
          <div><kbd className="px-1.5 py-0.5 bg-slate-100 rounded">Shift+Click</kbd> Select range</div>
          <div><kbd className="px-1.5 py-0.5 bg-slate-100 rounded">Ctrl+Click</kbd> Multi-select</div>
        </div>
      </div>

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