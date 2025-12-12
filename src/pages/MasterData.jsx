import React, { useState, useEffect, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Upload,
  Download,
  Users,
  Filter,
  Search,
  RefreshCw,
  Database,
  History,
  Eye,
  EyeOff,
  ChevronDown,
  ArrowUpDown,
  MoreHorizontal
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import MasterDataImportDialog from '@/components/masterdata/MasterDataImportDialog';
import MasterDataSpreadsheet from '@/components/masterdata/MasterDataSpreadsheet';
import MasterDataAssignDialog from '@/components/masterdata/MasterDataAssignDialog';
import MasterDataDownloadDialog from '@/components/masterdata/MasterDataDownloadDialog';
import MasterDataAuditPanel from '@/components/masterdata/MasterDataAuditPanel';
import MasterDataSelfPickDialog from '@/components/masterdata/MasterDataSelfPickDialog';
import MasterDataStatsCards from '@/components/masterdata/MasterDataStatsCards';

export default function MasterData() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({});
  const [selectedRows, setSelectedRows] = useState([]);
  const [showImport, setShowImport] = useState(false);
  const [showAssign, setShowAssign] = useState(false);
  const [showDownload, setShowDownload] = useState(false);
  const [showAudit, setShowAudit] = useState(false);
  const [showSelfPick, setShowSelfPick] = useState(false);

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

  const { data: masterData = [], isLoading } = useQuery({
    queryKey: ['master-data'],
    queryFn: () => base44.entities.MasterData.list('-created_date', 10000),
    enabled: !!user,
  });

  const { data: users = [] } = useQuery({
    queryKey: ['all-users'],
    queryFn: () => base44.entities.User.list(),
    enabled: !!user,
  });

  const isAdmin = user?.role === 'admin';
  const isSalesHead = user?.job_title?.toLowerCase().includes('sales head');
  const isSalesManager = user?.job_title?.toLowerCase().includes('sales manager');
  const isSalesExecutive = user?.job_title?.toLowerCase().includes('sales executive');

  // Filter data based on role
  const visibleData = useMemo(() => {
    if (isAdmin || isSalesHead) return masterData;
    if (isSalesManager || isSalesExecutive) {
      return masterData.filter(d => d.assigned_to === user?.email);
    }
    return [];
  }, [masterData, user, isAdmin, isSalesHead, isSalesManager, isSalesExecutive]);

  // Apply tab and search filters
  const filteredData = useMemo(() => {
    let data = visibleData;

    // Tab filter
    if (activeTab === 'assigned') {
      data = data.filter(d => d.assigned_to);
    } else if (activeTab === 'unassigned') {
      data = data.filter(d => !d.assigned_to);
    } else if (activeTab === 'my-data') {
      data = data.filter(d => d.assigned_to === user?.email);
    }

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      data = data.filter(d =>
        d.name?.toLowerCase().includes(query) ||
        d.phone?.toLowerCase().includes(query) ||
        d.email?.toLowerCase().includes(query) ||
        d.city?.toLowerCase().includes(query) ||
        d.domain?.toLowerCase().includes(query)
      );
    }

    // Apply additional filters
    Object.entries(filters).forEach(([key, value]) => {
      if (value && value !== 'all') {
        data = data.filter(d => d[key] === value);
      }
    });

    return data;
  }, [visibleData, activeTab, searchQuery, filters, user]);

  const stats = useMemo(() => {
    const total = masterData.length;
    const assigned = masterData.filter(d => d.assigned_to).length;
    const myAssigned = masterData.filter(d => d.assigned_to === user?.email).length;
    const selfPicked = masterData.filter(d => d.assignment_type === 'self_picked').length;

    return { total, assigned, unassigned: total - assigned, myAssigned, selfPicked };
  }, [masterData, user]);

  if (isLoading) {
    return (
      <div className="p-6 lg:p-8 space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Database className="w-6 h-6 text-indigo-600" />
            Inventory Bucket
          </h1>
          <p className="text-slate-500 mt-1">
            Complete real estate CP mega database
          </p>
        </div>

        <div className="flex gap-2">
          {(isAdmin || isSalesHead) && (
            <Button variant="outline" onClick={() => setShowImport(true)}>
              <Upload className="w-4 h-4 mr-2" />
              Import CSV
            </Button>
          )}

          {isSalesExecutive && (
            <Button 
              variant="outline" 
              onClick={() => setShowSelfPick(true)}
              className="border-emerald-500 text-emerald-600 hover:bg-emerald-50"
            >
              <Users className="w-4 h-4 mr-2" />
              Pick Leads
            </Button>
          )}

          {selectedRows.length > 0 && (isAdmin || isSalesHead || isSalesManager) && (
            <Button onClick={() => setShowAssign(true)}>
              <Users className="w-4 h-4 mr-2" />
              Assign ({selectedRows.length})
            </Button>
          )}

          <Button variant="outline" onClick={() => setShowDownload(true)}>
            <Download className="w-4 h-4 mr-2" />
            Download
          </Button>

          {isAdmin && (
            <Button variant="outline" onClick={() => setShowAudit(true)}>
              <History className="w-4 h-4 mr-2" />
              Audit Log
            </Button>
          )}
        </div>
      </div>

      {/* Stats Cards */}
      <MasterDataStatsCards stats={stats} />

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="flex flex-col sm:flex-row justify-between gap-4">
          <TabsList className="bg-white border">
            {(isAdmin || isSalesHead) && (
              <>
                <TabsTrigger value="all">All Data ({masterData.length})</TabsTrigger>
                <TabsTrigger value="assigned">Assigned ({stats.assigned})</TabsTrigger>
                <TabsTrigger value="unassigned">Unassigned ({stats.unassigned})</TabsTrigger>
              </>
            )}
            <TabsTrigger value="my-data">My Data ({stats.myAssigned})</TabsTrigger>
          </TabsList>

          {/* Search and Filters */}
          <div className="flex gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Search name, phone, city..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 w-64"
              />
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <Filter className="w-4 h-4 mr-2" />
                  Filters
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="p-2 space-y-2">
                  <div>
                    <label className="text-xs font-medium text-slate-600">Status</label>
                    <select
                      className="w-full mt-1 rounded border p-1 text-sm"
                      value={filters.status || 'all'}
                      onChange={(e) => setFilters({...filters, status: e.target.value})}
                    >
                      <option value="all">All Status</option>
                      <option value="new">New</option>
                      <option value="assigned">Assigned</option>
                      <option value="contacted">Contacted</option>
                      <option value="qualified">Qualified</option>
                      <option value="converted">Converted</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-600">Priority</label>
                    <select
                      className="w-full mt-1 rounded border p-1 text-sm"
                      value={filters.priority || 'all'}
                      onChange={(e) => setFilters({...filters, priority: e.target.value})}
                    >
                      <option value="all">All Priority</option>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                </div>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button variant="outline" size="icon" onClick={() => queryClient.invalidateQueries({ queryKey: ['master-data'] })}>
              <RefreshCw className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <TabsContent value={activeTab} className="mt-6">
          <MasterDataSpreadsheet
            data={filteredData}
            selectedRows={selectedRows}
            onSelectionChange={setSelectedRows}
            isAdmin={isAdmin}
            isSalesHead={isSalesHead}
            user={user}
            users={users}
          />
        </TabsContent>
      </Tabs>

      {/* Dialogs */}
      {showImport && (
        <MasterDataImportDialog
          open={showImport}
          onOpenChange={setShowImport}
          user={user}
        />
      )}

      {showAssign && (
        <MasterDataAssignDialog
          open={showAssign}
          onOpenChange={setShowAssign}
          selectedRows={selectedRows}
          onSuccess={() => {
            setSelectedRows([]);
            queryClient.invalidateQueries({ queryKey: ['master-data'] });
          }}
          user={user}
          users={users}
        />
      )}

      {showDownload && (
        <MasterDataDownloadDialog
          open={showDownload}
          onOpenChange={setShowDownload}
          data={filteredData}
          selectedRows={selectedRows}
          filters={filters}
          user={user}
          isAdmin={isAdmin}
        />
      )}

      {showAudit && (
        <MasterDataAuditPanel
          open={showAudit}
          onOpenChange={setShowAudit}
        />
      )}

      {showSelfPick && (
        <MasterDataSelfPickDialog
          open={showSelfPick}
          onOpenChange={setShowSelfPick}
          user={user}
          availableData={masterData.filter(d => !d.assigned_to || d.status === 'new')}
        />
      )}
    </div>
  );
}