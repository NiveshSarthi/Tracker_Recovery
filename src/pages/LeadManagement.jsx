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
  const [lostDialogOpen, setLostDialogOpen] = useState(false);
  const [coldDialogOpen, setColdDialogOpen] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  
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
    await updateLeadMutation.mutateAsync({
      id: lead.id,
      data: { 
        last_contact_date: contacted ? new Date().toISOString() : null,
        status: contacted ? 'contacted' : lead.status
      }
    });

    await createActivityMutation.mutateAsync({
      lead_id: lead.id,
      activity_type: 'status_change',
      notes: contacted ? 'Marked as contacted' : 'Marked as not contacted',
      created_by: user?.email,
    });

    toast.success(contacted ? 'Lead marked as contacted' : 'Contact status cleared');
    
    if (contacted && lead.status === 'new') {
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
    
    const matchesFilter = 
      filterStatus === 'all' ||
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

      <div className="flex-1 flex overflow-hidden">
      {/* Left Panel - Lead Repository */}
      <div className="w-96 border-r bg-white flex flex-col">
        {/* Header */}
        <div className="p-4 border-b space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold text-slate-900">Lead Pilot</h1>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs">
                {filteredLeads.length} leads
              </Badge>
              <Button size="sm" onClick={() => setCreateDialogOpen(true)}>
                <Plus className="w-4 h-4 mr-1" />
                New Lead
              </Button>
            </div>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              placeholder="Search leads..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          {/* Filters */}
          <div className="flex gap-2 flex-wrap">
            {['all', 'my_leads', 'unassigned', 'new', 'contacted', 'qualified'].map(filter => (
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
          <div className="px-4 py-3 bg-indigo-50 border-b border-indigo-200 flex items-center justify-between">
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

        {/* Lead List */}
        <ScrollArea className="flex-1">
          <div className="p-2 space-y-1">
            {filteredLeads.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Sparkles className="w-16 h-16 text-slate-300 mb-4" />
                <h3 className="text-lg font-semibold text-slate-600 mb-2">No Leads Found</h3>
                <p className="text-sm text-slate-500">
                  {searchQuery 
                    ? "Try adjusting your search" 
                    : "Start by importing or creating leads"}
                </p>
              </div>
            )}

            {filteredLeads.map(lead => (
              <div
                key={lead.id}
                className={cn(
                  "p-3 rounded-lg border cursor-pointer transition-all hover:border-indigo-300 hover:bg-indigo-50/50",
                  selectedLead?.id === lead.id && "border-indigo-500 bg-indigo-50",
                  lead.is_cold && "opacity-60 bg-slate-50",
                  lead.status === 'lost' && "opacity-60 bg-slate-50",
                  overdueLeads.some(l => l.id === lead.id) && "border-red-300 bg-red-50/50"
                )}
                onClick={() => setSelectedLead(lead)}
              >
                <div className="flex items-start gap-3">
                  <Checkbox
                    checked={selectedLeads.includes(lead.id)}
                    onCheckedChange={(checked) => {
                      if (checked) {
                        setSelectedLeads([...selectedLeads, lead.id]);
                      } else {
                        setSelectedLeads(selectedLeads.filter(id => id !== lead.id));
                      }
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold text-slate-900 truncate">
                        {lead.lead_name || lead.name}
                      </h3>
                      <LeadScoreBadge lead={lead} />
                      {lead.is_cold && (
                        <Snowflake className="w-3 h-3 text-blue-400" />
                      )}
                      {lead.status === 'lost' && (
                        <Badge variant="outline" className="text-xs bg-red-50 text-red-700 border-red-200">
                          LOST
                        </Badge>
                      )}
                    </div>
                    
                    <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                      <Phone className="w-3 h-3" />
                      {lead.phone}
                      {lead.lead_source && (
                        <>
                          <span>•</span>
                          <LeadSourceBadge source={lead.lead_source} />
                        </>
                      )}
                    </div>

                    <div className="mb-2">
                      <LeadProgressBar status={lead.status} compact />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <NextActionSuggestion lead={lead} />
                      
                      {lead.assigned_to && (
                        <Avatar className="w-5 h-5">
                          <AvatarFallback className="bg-indigo-100 text-indigo-700 text-[9px]">
                            {getInitials(lead.assigned_to)}
                          </AvatarFallback>
                        </Avatar>
                      )}
                    </div>

                    {lead.last_activity && (
                      <div className="text-xs text-slate-400 mt-1">
                        Last activity: {new Date(lead.last_activity).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </div>

      {/* Right Panel - Lead Detail */}
      <div className="flex-1 flex flex-col">
        {selectedLead ? (
          <>
            {/* Lead Header */}
            <div className="p-6 border-b bg-white">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <h2 className="text-2xl font-bold text-slate-900">{selectedLead.name}</h2>
                    {selectedLead.is_cold && (
                      <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                        <Snowflake className="w-3 h-3 mr-1" />
                        Cold
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-4 text-sm text-slate-600">
                    <span className="flex items-center gap-1">
                      <Phone className="w-4 h-4" />
                      {selectedLead.phone}
                    </span>
                    {selectedLead.email && (
                      <span className="flex items-center gap-1">
                        <Mail className="w-4 h-4" />
                        {selectedLead.email}
                      </span>
                    )}
                    {selectedLead.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-4 h-4" />
                        {selectedLead.location}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex gap-2">
                  {/* Quick Actions */}
                  <LeadQuickActions lead={selectedLead} currentUser={user} />

                  {/* Contact Status Toggle */}
                  <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
                    <Button
                      size="sm"
                      variant={selectedLead.last_contact_date ? 'default' : 'ghost'}
                      className={cn(
                        "text-xs h-7",
                        selectedLead.last_contact_date && "bg-green-600 hover:bg-green-700"
                      )}
                      onClick={() => handleContactToggle(selectedLead, true)}
                    >
                      <CheckCircle2 className="w-3 h-3 mr-1" />
                      Contacted
                    </Button>
                    <Button
                      size="sm"
                      variant={!selectedLead.last_contact_date ? 'secondary' : 'ghost'}
                      className="text-xs h-7"
                      onClick={() => handleContactToggle(selectedLead, false)}
                    >
                      <Clock className="w-3 h-3 mr-1" />
                      Not Contacted
                    </Button>
                  </div>

                  {!selectedLead.assigned_to ? (
                    <Button size="sm" onClick={() => setAssignDialogOpen(true)}>
                      <User className="w-4 h-4 mr-1" />
                      Assign Me
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => setAssignDialogOpen(true)}>
                      <User className="w-4 h-4 mr-1" />
                      Reassign
                    </Button>
                  )}
                </div>
              </div>

              {/* Pipeline */}
              <LeadPipelineStages
                stages={STAGES}
                currentStage={selectedLead.status || 'new'}
                onStageClick={handleStageClick}
                isLost={selectedLead.status === 'lost'}
              />
            </div>

            {/* Content Area */}
            <ScrollArea className="flex-1 bg-slate-50">
              <div className="p-6 space-y-4 max-w-full">
                {/* Lead Info Cards */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-white rounded-xl p-3 border min-w-0">
                    <div className="text-xs text-slate-500 mb-1">Budget</div>
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {selectedLead.budget || '-'}
                    </div>
                  </div>
                  <div className="bg-white rounded-xl p-3 border min-w-0">
                    <div className="text-xs text-slate-500 mb-1">Location</div>
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {selectedLead.location || '-'}
                    </div>
                  </div>
                  <div className="bg-white rounded-xl p-3 border min-w-0">
                    <div className="text-xs text-slate-500 mb-1">Timeline</div>
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {selectedLead.timeline || '-'}
                    </div>
                  </div>
                </div>

                {/* Timeline */}
                <div className="bg-white rounded-xl border overflow-hidden">
                  <div className="p-4 border-b">
                    <h3 className="font-semibold text-slate-900">Activity Timeline</h3>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    <div className="p-4">
                      <LeadTimeline leadId={selectedLead.id} currentUser={user} />
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3">
                  {!selectedLead.is_cold && (
                    <Button
                      variant="outline"
                      onClick={() => setColdDialogOpen(true)}
                      className="text-blue-600 border-blue-200 hover:bg-blue-50"
                    >
                      <Snowflake className="w-4 h-4 mr-2" />
                      Mark as Cold
                    </Button>
                  )}
                  {selectedLead.status !== 'lost' && (
                    <Button
                      variant="outline"
                      onClick={() => setLostDialogOpen(true)}
                      className="text-red-600 border-red-200 hover:bg-red-50"
                    >
                      <XCircle className="w-4 h-4 mr-2" />
                      Mark as Lost
                    </Button>
                  )}
                </div>
              </div>
            </ScrollArea>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-slate-400">
            <div className="text-center">
              <Building className="w-16 h-16 mx-auto mb-4 text-slate-300" />
              <h3 className="text-lg font-medium text-slate-600 mb-2">No Lead Selected</h3>
              <p className="text-sm">Select a lead from the list to view details</p>
            </div>
          </div>
        )}
      </div>

      {/* Dialogs */}
      {selectedLead && (
        <>
          <StageChangeDialog
            open={stageDialogOpen}
            onOpenChange={setStageDialogOpen}
            lead={selectedLead}
            targetStage={targetStage}
            onSuccess={(updatedLead) => {
              setSelectedLead(updatedLead);
              setStageDialogOpen(false);
              if (updatedLead.status === 'closed_won') {
                triggerConfetti();
                toast.success('🎉 Deal Won! Congratulations!', {
                  duration: 5000,
                });
              } else {
                toast.success('Stage updated successfully', {
                  icon: <Check className="w-4 h-4 text-green-600" />,
                });
              }
            }}
          />

          <AssignLeadDialog
            open={assignDialogOpen}
            onOpenChange={setAssignDialogOpen}
            lead={selectedLead}
            users={users}
            currentUser={user}
            onSuccess={(updatedLead) => {
              setSelectedLead(updatedLead);
              setAssignDialogOpen(false);
              toast.success('Lead assigned successfully');
            }}
          />

          <LostLeadDialog
            open={lostDialogOpen}
            onOpenChange={setLostDialogOpen}
            lead={selectedLead}
            onSuccess={(updatedLead) => {
              setSelectedLead(updatedLead);
              setLostDialogOpen(false);
              toast.success('Lead marked as lost');
            }}
          />

          <ColdLeadDialog
            open={coldDialogOpen}
            onOpenChange={setColdDialogOpen}
            lead={selectedLead}
            onSuccess={(updatedLead) => {
              setSelectedLead(updatedLead);
              setColdDialogOpen(false);
              toast.success('Lead marked as cold');
            }}
          />
        </>
      )}

      <CreateLeadDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        currentUser={user}
      />
      </div>
    </div>
  );
}