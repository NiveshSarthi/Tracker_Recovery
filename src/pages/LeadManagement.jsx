import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import {
  Search,
  Filter,
  ChevronDown,
  User,
  Phone,
  Mail,
  MapPin,
  Calendar,
  CheckCircle2,
  Clock,
  Snowflake,
  XCircle,
  Building,
  Check,
  Sparkles,
  Plus
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import LeadPipelineStages from '@/components/leads/LeadPipelineStages';
import StageChangeDialog from '@/components/leads/StageChangeDialog';
import AssignLeadDialog from '@/components/leads/AssignLeadDialog';
import LeadTimeline from '@/components/leads/LeadTimeline';
import LostLeadDialog from '@/components/leads/LostLeadDialog';
import ColdLeadDialog from '@/components/leads/ColdLeadDialog';
import LeadMetricsDashboard from '@/components/leads/LeadMetricsDashboard';
import LeadQuickActions from '@/components/leads/LeadQuickActions';
import LeadScoreBadge from '@/components/leads/LeadScoreBadge';
import NextActionSuggestion from '@/components/leads/NextActionSuggestion';
import LeadSourceBadge from '@/components/leads/LeadSourceBadge';
import LeadProgressBar from '@/components/leads/LeadProgressBar';
import CreateLeadDialog from '@/components/leads/CreateLeadDialog';
import LeadDetailDialog from '@/components/leads/LeadDetailDialog';
import FacebookWebhookInfo from '@/components/leads/FacebookWebhookInfo';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const STAGES = [
  { key: 'new', label: 'New', color: 'bg-slate-500' },
  { key: 'contacted', label: 'Contacted', color: 'bg-blue-500' },
  { key: 'screening', label: 'Screening', color: 'bg-indigo-500' },
  { key: 'qualified', label: 'Qualified', color: 'bg-purple-500' },
  { key: 'proposal', label: 'Proposal', color: 'bg-violet-500' },
  { key: 'negotiation', label: 'Negotiation', color: 'bg-amber-500' },
  { key: 'site_visit', label: 'Site Visit', color: 'bg-orange-500' },
  { key: 'agreement', label: 'Agreement', color: 'bg-emerald-500' },
  { key: 'payment', label: 'Payment', color: 'bg-green-600' },
  { key: 'closed_won', label: 'Closed Won', color: 'bg-green-700' }
];

export default function LeadManagement() {
  const [user, setUser] = useState(null);
  const [selectedLead, setSelectedLead] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedLeads, setSelectedLeads] = useState([]);
  const [stageDialogOpen, setStageDialogOpen] = useState(false);
  const [targetStage, setTargetStage] = useState(null);
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  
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

  const { data: leads = [] } = useQuery({
    queryKey: ['leads-management'],
    queryFn: () => base44.entities.Lead.list('-created_date', 500),
    enabled: !!user,
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users-for-leads'],
    queryFn: async () => {
      const response = await base44.functions.invoke('getDashboardUsers');
      return response.data?.users || [];
    },
  });

  const updateLeadMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Lead.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads-management'] });
      queryClient.invalidateQueries({ queryKey: ['lead-activities'] });
    },
  });

  const createActivityMutation = useMutation({
    mutationFn: (data) => base44.entities.RELeadActivity.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lead-activities'] });
    },
  });

  const handleContactToggle = async (lead, contacted) => {
    const willChangeStage = contacted && lead.status === 'new';
    
    // Check for duplicate within last 5 seconds
    const recentActivities = await base44.entities.RELeadActivity.filter(
      { lead_id: lead.id },
      '-created_date',
      5
    );
    
    const noteText = contacted 
      ? (willChangeStage ? 'Contacted & Stage Updated: New → Contacted' : 'Status: Marked as contacted')
      : 'Status: Marked as not contacted';
    
    const isDuplicate = recentActivities.some(activity => {
      const timeDiff = Date.now() - new Date(activity.created_date).getTime();
      return timeDiff < 5000 && activity.notes === noteText;
    });

    await updateLeadMutation.mutateAsync({
      id: lead.id,
      data: { 
        last_contact_date: contacted ? new Date().toISOString() : null,
        status: contacted ? 'contacted' : lead.status
      }
    });

    if (!isDuplicate) {
      await createActivityMutation.mutateAsync({
        lead_id: lead.id,
        activity_type: contacted && willChangeStage ? 'stage_change' : 'status_change',
        notes: noteText,
        created_by: user?.email,
      });
    }

    toast.success(contacted ? 'Lead marked as contacted' : 'Contact status cleared');
    
    if (willChangeStage) {
      setSelectedLead({ ...lead, status: 'contacted' });
    }
  };

  const handleStageClick = (stage) => {
    if (!selectedLead) return;
    
    const currentIndex = STAGES.findIndex(s => s.key === selectedLead.status);
    const targetIndex = STAGES.findIndex(s => s.key === stage.key);
    
    if (targetIndex === currentIndex + 1) {
      setTargetStage(stage);
      setStageDialogOpen(true);
    } else if (targetIndex > currentIndex + 1) {
      toast.error('Complete previous stages first');
    }
  };

  const triggerConfetti = () => {
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 }
    });
  };

  const filteredLeads = leads.filter(lead => {
    const matchesSearch = 
      lead.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.phone?.includes(searchQuery) ||
      lead.email?.toLowerCase().includes(searchQuery.toLowerCase());

    const isManualLead = !lead.lead_source || ['walkin', 'call', 'referral'].includes(lead.lead_source);
    const isAutomaticLead = ['website', 'facebook', 'instagram'].includes(lead.lead_source);

    const matchesFilter = 
      filterStatus === 'all' ||
      (filterStatus === 'manual' && isManualLead) ||
      (filterStatus === 'automatic' && isAutomaticLead) ||
      (filterStatus === 'my_leads' && lead.assigned_to === user?.email) ||
      (filterStatus === 'unassigned' && !lead.assigned_to) ||
      lead.status === filterStatus;

    return matchesSearch && matchesFilter;
  });

  const getInitials = (name) => {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const handleBulkAction = async (action) => {
    if (selectedLeads.length === 0) return;

    if (action === 'mark_contacted') {
      for (const id of selectedLeads) {
        const lead = leads.find(l => l.id === id);
        if (lead) {
          await handleContactToggle(lead, true);
        }
      }
      setSelectedLeads([]);
      toast.success(`${selectedLeads.length} leads marked as contacted`);
    }
  };

  // Check for overdue leads
  const overdueLeads = leads.filter(lead => {
    if (!lead.next_follow_up) return false;
    return new Date(lead.next_follow_up) < new Date();
  });

  return (
    <div className="h-screen flex flex-col bg-slate-50">
      {/* Top Metrics Bar */}
      <div className="p-4 bg-white border-b">
        <LeadMetricsDashboard leads={leads} />
      </div>

      <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="p-4 bg-white border-b flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-slate-900">Lead Pilot</h1>
          <div className="flex items-center gap-2">
            <FacebookWebhookInfo />
            <Badge variant="outline" className="text-xs">
              {filteredLeads.length} leads
            </Badge>
            <Button size="sm" onClick={() => setCreateDialogOpen(true)}>
              <Plus className="w-4 h-4 mr-1" />
              New Lead
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              placeholder="Search leads..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          {/* Filters */}
          <div className="flex gap-2">
            {['all', 'manual', 'automatic', 'my_leads', 'unassigned', 'new', 'contacted', 'qualified'].map(filter => (
              <Button
                key={filter}
                size="sm"
                variant={filterStatus === filter ? 'default' : 'outline'}
                onClick={() => setFilterStatus(filter)}
                className="text-xs"
              >
                {filter.replace('_', ' ')}
              </Button>
            ))}
          </div>
        </div>

        {/* Bulk Actions Bar */}
        {selectedLeads.length > 0 && (
          <div className="flex items-center justify-between bg-indigo-50 px-4 py-2 rounded-lg">
            <span className="text-sm font-medium text-indigo-900">
              {selectedLeads.length} selected
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => handleBulkAction('mark_contacted')}>
                Mark Contacted
              </Button>
              <Button size="sm" variant="outline" onClick={() => setSelectedLeads([])}>
                Clear
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="flex-1 bg-white border-t overflow-hidden flex flex-col">
        {filteredLeads.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <Sparkles className="w-16 h-16 text-slate-300 mb-4" />
            <h3 className="text-lg font-semibold text-slate-600 mb-2">No Leads Found</h3>
            <p className="text-sm text-slate-500">
              {searchQuery 
                ? "Try adjusting your search" 
                : "Start by importing or creating leads"}
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-x-auto overflow-y-auto relative">
            <Table>
              <TableHeader className="sticky top-0 bg-white z-20 shadow-sm">
                <TableRow className="border-b-2">
                  <TableHead className="w-12 min-w-[3rem]">
                    <Checkbox
                      checked={selectedLeads.length === filteredLeads.length}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setSelectedLeads(filteredLeads.map(l => l.id));
                        } else {
                          setSelectedLeads([]);
                        }
                      }}
                    />
                  </TableHead>
                  <TableHead className="min-w-[150px]">Name</TableHead>
                  <TableHead className="min-w-[120px]">Phone</TableHead>
                  <TableHead className="min-w-[180px]">Email</TableHead>
                  <TableHead className="min-w-[100px]">Status</TableHead>
                  <TableHead className="min-w-[100px]">Source</TableHead>
                  <TableHead className="min-w-[80px]">Score</TableHead>
                  <TableHead className="min-w-[120px]">Location</TableHead>
                  <TableHead className="min-w-[100px]">Assigned To</TableHead>
                  <TableHead className="min-w-[120px]">Last Activity</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLeads.map(lead => (
                  <TableRow
                    key={lead.id}
                    className={cn(
                      "cursor-pointer hover:bg-slate-50",
                      lead.is_cold && "bg-blue-50/30",
                      lead.status === 'lost' && "bg-red-50/30 opacity-60",
                      overdueLeads.some(l => l.id === lead.id) && "bg-red-50"
                    )}
                    onClick={() => {
                      setSelectedLead(lead);
                      setDetailDialogOpen(true);
                    }}
                  >
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedLeads.includes(lead.id)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setSelectedLeads([...selectedLeads, lead.id]);
                          } else {
                            setSelectedLeads(selectedLeads.filter(id => id !== lead.id));
                          }
                        }}
                      />
                    </TableCell>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        {lead.lead_name || lead.name}
                        {lead.is_cold && <Snowflake className="w-3 h-3 text-blue-400" />}
                        {lead.status === 'lost' && (
                          <Badge variant="outline" className="text-xs bg-red-50 text-red-700 border-red-200">
                            LOST
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{lead.phone}</TableCell>
                    <TableCell className="text-sm text-slate-600">{lead.email || '-'}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {lead.status?.replace('_', ' ') || 'new'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {lead.lead_source && <LeadSourceBadge source={lead.lead_source} />}
                    </TableCell>
                    <TableCell>
                      <LeadScoreBadge lead={lead} compact />
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">{lead.location || '-'}</TableCell>
                    <TableCell>
                      {lead.assigned_to ? (
                        <Avatar className="w-6 h-6">
                          <AvatarFallback className="bg-indigo-100 text-indigo-700 text-[10px]">
                            {getInitials(lead.assigned_to)}
                          </AvatarFallback>
                        </Avatar>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-slate-500">
                      {lead.last_activity 
                        ? new Date(lead.last_activity).toLocaleDateString()
                        : '-'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Dialogs */}
      <LeadDetailDialog
        open={detailDialogOpen}
        onOpenChange={setDetailDialogOpen}
        lead={selectedLead}
        users={users}
        currentUser={user}
        onContactToggle={handleContactToggle}
        onLeadUpdate={(updatedLead) => {
          setSelectedLead(updatedLead);
          queryClient.invalidateQueries({ queryKey: ['leads-management'] });
          if (updatedLead.status === 'closed_won') {
            triggerConfetti();
            toast.success('🎉 Deal Won! Congratulations!', { duration: 5000 });
          }
        }}
      />

      <CreateLeadDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        currentUser={user}
      />
      </div>
    </div>
  );
}