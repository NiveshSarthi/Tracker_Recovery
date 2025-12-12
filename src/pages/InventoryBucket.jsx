import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Upload,
  Download,
  Users,
  Filter,
  Search,
  Plus,
  LayoutGrid,
  List,
  Eye,
  Edit,
  Trash2,
  Phone,
  Mail,
  Calendar,
  Building,
  TrendingUp,
  Clock,
  CheckCircle2,
  XCircle,
  Flame,
  Sparkles,
  BarChart3
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import InventoryBucketView from '@/components/inventory/InventoryBucketView.jsx';
import InventoryImportDialog from '@/components/inventory/InventoryImportDialog.jsx';
import InventoryLeadDialog from '@/components/inventory/InventoryLeadDialog.jsx';
import InventoryAssignDialog from '@/components/inventory/InventoryAssignDialog.jsx';
import InventoryDownloadDialog from '@/components/inventory/InventoryDownloadDialog.jsx';

const bucketConfig = {
  new: { label: 'New', color: 'bg-blue-500', icon: Sparkles },
  contacted: { label: 'Contacted', color: 'bg-purple-500', icon: Phone },
  follow_up: { label: 'Follow-up', color: 'bg-amber-500', icon: Clock },
  hot: { label: 'Hot', color: 'bg-red-500', icon: Flame },
  warm: { label: 'Warm', color: 'bg-orange-500', icon: TrendingUp },
  cold: { label: 'Cold', color: 'bg-slate-400', icon: XCircle },
  site_visit_scheduled: { label: 'Site Visit Scheduled', color: 'bg-cyan-500', icon: Calendar },
  site_visit_done: { label: 'Site Visit Done', color: 'bg-teal-500', icon: CheckCircle2 },
  booked: { label: 'Booked', color: 'bg-emerald-500', icon: CheckCircle2 },
  lost: { label: 'Lost', color: 'bg-slate-600', icon: XCircle }
};

export default function InventoryBucket() {
  const [viewMode, setViewMode] = useState('bucket');
  const [searchQuery, setSearchQuery] = useState('');
  const [bucketFilter, setBucketFilter] = useState('all');
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [showLeadDialog, setShowLeadDialog] = useState(false);
  const [showAssignDialog, setShowAssignDialog] = useState(false);
  const [showDownloadDialog, setShowDownloadDialog] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);
  const [selectedLeads, setSelectedLeads] = useState([]);

  const queryClient = useQueryClient();

  const { data: user } = useQuery({
    queryKey: ['current-user-inventory'],
    queryFn: () => base44.auth.me(),
  });

  const { data: leads = [], isLoading } = useQuery({
    queryKey: ['inventory-leads'],
    queryFn: () => base44.entities.InventoryLead.list('-updated_date', 5000),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users-inventory'],
    queryFn: () => base44.entities.User.list('-created_date', 2000),
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments-inventory'],
    queryFn: () => base44.entities.Department.list('name'),
  });

  const { data: invitations = [] } = useQuery({
    queryKey: ['invitations-inventory'],
    queryFn: () => base44.entities.UserInvitation.filter({ status: 'accepted' }, '-created_date', 500),
  });

  const allUsers = React.useMemo(() => [
    ...users,
    ...invitations
      .filter(inv => !users.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
      .map(inv => ({
        id: inv.id,
        email: inv.email,
        full_name: inv.full_name || inv.email?.split('@')[0],
        department_id: inv.department_id,
        role: inv.role_id,
      }))
  ], [users, invitations]);

  // Filter leads based on user role
  const visibleLeads = React.useMemo(() => {
    if (!user) return [];
    if (user.role === 'admin') return leads;
    // Non-admin users see only assigned leads
    return leads.filter(l => l.assigned_to === user.email);
  }, [leads, user]);

  const filteredLeads = visibleLeads.filter(lead => {
    if (bucketFilter !== 'all' && lead.bucket !== bucketFilter) return false;
    
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return (
        lead.lead_name?.toLowerCase().includes(query) ||
        lead.phone?.includes(query) ||
        lead.email?.toLowerCase().includes(query) ||
        lead.company?.toLowerCase().includes(query) ||
        lead.location?.toLowerCase().includes(query)
      );
    }
    return true;
  });

  const stats = {
    total: visibleLeads.length,
    new: visibleLeads.filter(l => l.bucket === 'new').length,
    hot: visibleLeads.filter(l => l.bucket === 'hot').length,
    booked: visibleLeads.filter(l => l.bucket === 'booked').length,
    assigned: visibleLeads.filter(l => l.assigned_to).length,
  };

  const updateLeadMutation = useMutation({
    mutationFn: async ({ id, data }) => {
      await base44.entities.InventoryLead.update(id, data);
      
      // Log activity
      await base44.entities.InventoryActivityLog.create({
        lead_id: id,
        action: 'updated',
        actor_email: user?.email,
        after_value: data,
        timestamp: new Date().toISOString(),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory-leads'] });
      toast.success('Lead updated successfully');
    },
  });

  const deleteLeadMutation = useMutation({
    mutationFn: async (id) => {
      await base44.entities.InventoryLead.delete(id);
      
      // Log activity
      await base44.entities.InventoryActivityLog.create({
        lead_id: id,
        action: 'deleted',
        actor_email: user?.email,
        timestamp: new Date().toISOString(),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory-leads'] });
      toast.success('Lead deleted successfully');
    },
  });

  const handleBucketMove = async (leadId, newBucket) => {
    updateLeadMutation.mutate({ 
      id: leadId, 
      data: { bucket: newBucket }
    });

    // Log bucket movement
    await base44.entities.InventoryActivityLog.create({
      lead_id: leadId,
      action: 'bucket_moved',
      actor_email: user?.email,
      after_value: { bucket: newBucket },
      timestamp: new Date().toISOString(),
    });
  };

  if (isLoading) {
    return <div className="p-8 text-center">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50">
      <div className="p-6 lg:p-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent flex items-center gap-3">
              <Building className="w-8 h-8 text-indigo-600" />
              Inventory Bucket
            </h1>
            <p className="text-slate-600 mt-1">Dynamic lead management with bucket tracking</p>
          </div>
          <div className="flex gap-3">
            {user?.role === 'admin' && (
              <>
                <Button 
                  variant="outline" 
                  onClick={() => setShowDownloadDialog(true)}
                  className="border-indigo-200 hover:bg-indigo-50"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Download
                </Button>
                <Button 
                  onClick={() => setShowImportDialog(true)}
                  className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700"
                >
                  <Upload className="w-4 h-4 mr-2" />
                  Import CSV
                </Button>
                <Button 
                  onClick={() => {
                    setSelectedLead(null);
                    setShowLeadDialog(true);
                  }}
                  className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Lead
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="bg-white/80 backdrop-blur-sm border-slate-200 shadow-sm hover:shadow-md transition-all">
            <CardContent className="p-5">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-gradient-to-br from-slate-100 to-slate-200 rounded-lg">
                  <Users className="w-5 h-5 text-slate-700" />
                </div>
                <div>
                  <div className="text-2xl font-bold text-slate-900">{stats.total}</div>
                  <div className="text-xs text-slate-500 font-medium">Total Leads</div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white/80 backdrop-blur-sm border-blue-200 shadow-sm hover:shadow-md transition-all">
            <CardContent className="p-5">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-gradient-to-br from-blue-100 to-blue-200 rounded-lg">
                  <Sparkles className="w-5 h-5 text-blue-700" />
                </div>
                <div>
                  <div className="text-2xl font-bold text-blue-600">{stats.new}</div>
                  <div className="text-xs text-slate-500 font-medium">New Leads</div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white/80 backdrop-blur-sm border-red-200 shadow-sm hover:shadow-md transition-all">
            <CardContent className="p-5">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-gradient-to-br from-red-100 to-red-200 rounded-lg">
                  <Flame className="w-5 h-5 text-red-700" />
                </div>
                <div>
                  <div className="text-2xl font-bold text-red-600">{stats.hot}</div>
                  <div className="text-xs text-slate-500 font-medium">Hot Leads</div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white/80 backdrop-blur-sm border-emerald-200 shadow-sm hover:shadow-md transition-all">
            <CardContent className="p-5">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-gradient-to-br from-emerald-100 to-emerald-200 rounded-lg">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                </div>
                <div>
                  <div className="text-2xl font-bold text-emerald-600">{stats.booked}</div>
                  <div className="text-xs text-slate-500 font-medium">Booked</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters & View Toggle */}
        <Card className="bg-white/80 backdrop-blur-sm shadow-md border-slate-200">
          <CardContent className="p-5">
            <div className="flex flex-wrap gap-3 items-center justify-between">
              <div className="flex gap-3 flex-1">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <Input
                    placeholder="Search leads..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-12 h-11 bg-white"
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  variant={viewMode === 'bucket' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setViewMode('bucket')}
                  className={viewMode === 'bucket' ? 'bg-indigo-600' : ''}
                >
                  <LayoutGrid className="w-4 h-4 mr-2" />
                  Buckets
                </Button>
                <Button
                  variant={viewMode === 'list' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setViewMode('list')}
                  className={viewMode === 'list' ? 'bg-indigo-600' : ''}
                >
                  <List className="w-4 h-4 mr-2" />
                  List
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Bucket Selection */}
        {selectedLeads.length > 0 && user?.role === 'admin' && (
          <Card className="bg-gradient-to-r from-indigo-50 to-purple-50 border-2 border-indigo-300 shadow-lg">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-base font-semibold text-indigo-900">
                  {selectedLeads.length} lead{selectedLeads.length > 1 ? 's' : ''} selected
                </span>
                <div className="flex gap-3">
                  <Button 
                    size="sm" 
                    onClick={() => setShowAssignDialog(true)}
                    className="bg-gradient-to-r from-indigo-600 to-purple-600"
                  >
                    <Users className="w-4 h-4 mr-2" />
                    Assign
                  </Button>
                  <Button 
                    size="sm" 
                    variant="destructive"
                    onClick={() => {
                      selectedLeads.forEach(id => deleteLeadMutation.mutate(id));
                      setSelectedLeads([]);
                    }}
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete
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

        {/* Main Content */}
        {viewMode === 'bucket' ? (
          <InventoryBucketView
            leads={filteredLeads}
            onBucketMove={handleBucketMove}
            onLeadClick={(lead) => {
              setSelectedLead(lead);
              setShowLeadDialog(true);
            }}
            selectedLeads={selectedLeads}
            onSelectLead={(leadId) => {
              setSelectedLeads(prev =>
                prev.includes(leadId)
                  ? prev.filter(id => id !== leadId)
                  : [...prev, leadId]
              );
            }}
            userRole={user?.role}
          />
        ) : (
          <Card className="bg-white/90 backdrop-blur-sm shadow-md border-slate-200">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      {user?.role === 'admin' && (
                        <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                          <input
                            type="checkbox"
                            checked={selectedLeads.length === filteredLeads.length && filteredLeads.length > 0}
                            onChange={() => {
                              if (selectedLeads.length === filteredLeads.length) {
                                setSelectedLeads([]);
                              } else {
                                setSelectedLeads(filteredLeads.map(l => l.id));
                              }
                            }}
                            className="w-4 h-4 rounded border-slate-300"
                          />
                        </th>
                      )}
                      <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Lead</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Contact</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Bucket</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Assigned To</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Next Follow-up</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-slate-500 uppercase">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLeads.map(lead => (
                      <tr key={lead.id} className="hover:bg-slate-50">
                        {user?.role === 'admin' && (
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={selectedLeads.includes(lead.id)}
                              onChange={() => {
                                setSelectedLeads(prev =>
                                  prev.includes(lead.id)
                                    ? prev.filter(id => id !== lead.id)
                                    : [...prev, lead.id]
                                );
                              }}
                              className="w-4 h-4 rounded border-slate-300"
                            />
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{lead.lead_name}</div>
                          {lead.company && <div className="text-xs text-slate-500">{lead.company}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-sm">{lead.phone}</div>
                          {lead.email && <div className="text-xs text-slate-500">{lead.email}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <Badge className={`${bucketConfig[lead.bucket]?.color || 'bg-slate-500'} text-white`}>
                            {bucketConfig[lead.bucket]?.label || lead.bucket}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          {lead.assigned_to ? (
                            <div className="text-sm">{lead.assigned_to}</div>
                          ) : (
                            <span className="text-xs text-slate-400">Unassigned</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {lead.next_follow_up_date ? (
                            <div className="text-sm">{format(new Date(lead.next_follow_up_date), 'MMM d, yyyy')}</div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setSelectedLead(lead);
                                setShowLeadDialog(true);
                              }}
                            >
                              <Eye className="w-4 h-4" />
                            </Button>
                            {user?.role === 'admin' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => deleteLeadMutation.mutate(lead.id)}
                                className="text-red-600 hover:text-red-700"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Dialogs */}
        <InventoryImportDialog
          open={showImportDialog}
          onOpenChange={setShowImportDialog}
          users={allUsers}
        />

        <InventoryLeadDialog
          open={showLeadDialog}
          onOpenChange={setShowLeadDialog}
          lead={selectedLead}
          users={allUsers}
        />

        <InventoryAssignDialog
          open={showAssignDialog}
          onOpenChange={setShowAssignDialog}
          selectedLeads={selectedLeads}
          leads={leads}
          users={allUsers}
          onSuccess={() => {
            setSelectedLeads([]);
            setShowAssignDialog(false);
          }}
        />

        <InventoryDownloadDialog
          open={showDownloadDialog}
          onOpenChange={setShowDownloadDialog}
          leads={filteredLeads}
          selectedLeads={selectedLeads}
          currentUser={user}
        />
      </div>
    </div>
  );
}