import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { cn } from '@/lib/utils';
import { 
  ArrowLeft, 
  Phone, 
  Mail, 
  MapPin, 
  CheckCircle2, 
  Clock, 
  User, 
  Snowflake, 
  XCircle 
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import confetti from 'canvas-confetti';
import LeadPipelineStages from '@/components/leads/LeadPipelineStages';
import StageChangeDialog from '@/components/leads/StageChangeDialog';
import AssignLeadDialog from '@/components/leads/AssignLeadDialog';
import LeadTimeline from '@/components/leads/LeadTimeline';
import LostLeadDialog from '@/components/leads/LostLeadDialog';
import ColdLeadDialog from '@/components/leads/ColdLeadDialog';
import LeadQuickActions from '@/components/leads/LeadQuickActions';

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

export default function LeadDetail() {
  const [currentUser, setCurrentUser] = useState(null);
  const [stageDialogOpen, setStageDialogOpen] = useState(false);
  const [targetStage, setTargetStage] = useState(null);
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [lostDialogOpen, setLostDialogOpen] = useState(false);
  const [coldDialogOpen, setColdDialogOpen] = useState(false);

  const queryClient = useQueryClient();
  const urlParams = new URLSearchParams(window.location.search);
  const leadId = urlParams.get('id');

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const userData = await base44.auth.me();
        setCurrentUser(userData);
      } catch (e) {}
    };
    fetchUser();
  }, []);

  const { data: lead, isLoading } = useQuery({
    queryKey: ['lead-detail', leadId],
    queryFn: async () => {
      const leads = await base44.entities.Lead.filter({ id: leadId });
      return leads[0];
    },
    enabled: !!leadId,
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
      queryClient.invalidateQueries({ queryKey: ['lead-detail', leadId] });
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

  const handleContactToggle = async (contacted) => {
    if (!lead) return;
    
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
        created_by: currentUser?.email,
      });
    }

    toast.success(contacted ? 'Lead marked as contacted' : 'Contact status cleared');
  };

  const handleStageClick = (stage) => {
    if (!lead) return;
    
    const currentIndex = STAGES.findIndex(s => s.key === lead.status);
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

  const handleLeadUpdate = (updatedLead) => {
    queryClient.invalidateQueries({ queryKey: ['lead-detail', leadId] });
    queryClient.invalidateQueries({ queryKey: ['leads-management'] });
    
    if (updatedLead.status === 'closed_won') {
      triggerConfetti();
      toast.success('🎉 Deal Won! Congratulations!', { duration: 5000 });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-slate-600">Loading lead details...</div>
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="flex flex-col items-center justify-center h-screen">
        <h2 className="text-xl font-semibold text-slate-900 mb-2">Lead not found</h2>
        <Link to={createPageUrl('LeadManagement')}>
          <Button>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Leads
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b sticky top-0 z-10">
        <div className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link to={createPageUrl('LeadManagement')}>
                <Button variant="ghost" size="icon">
                  <ArrowLeft className="w-5 h-5" />
                </Button>
              </Link>
              <div>
                <h1 className="text-2xl font-bold">{lead.lead_name || lead.name}</h1>
                <div className="flex items-center gap-1 text-sm text-slate-600 mt-1">
                  <Mail className="w-4 h-4" />
                  <span>{lead.email || 'No email'}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Quick Action Icons */}
              <LeadQuickActions lead={lead} currentUser={currentUser} />

              {/* Contact Status Buttons */}
              <Button
                size="sm"
                variant="outline"
                className={cn(
                  "rounded-full w-10 h-10 p-0",
                  lead.last_contact_date && "bg-green-50 border-green-300"
                )}
                onClick={() => handleContactToggle(!lead.last_contact_date)}
              >
                <CheckCircle2 className={cn(
                  "w-5 h-5",
                  lead.last_contact_date ? "text-green-600" : "text-slate-400"
                )} />
              </Button>

              <Button
                size="sm"
                variant="outline"
                className={cn(
                  "rounded-full w-10 h-10 p-0",
                  !lead.last_contact_date && "bg-orange-50 border-orange-300"
                )}
                onClick={() => handleContactToggle(false)}
              >
                <Clock className={cn(
                  "w-5 h-5",
                  !lead.last_contact_date ? "text-orange-600" : "text-slate-400"
                )} />
              </Button>

              {/* Assign Button */}
              <Button 
                size="sm" 
                className="bg-slate-900 hover:bg-slate-800 text-white rounded-lg px-4"
                onClick={() => setAssignDialogOpen(true)}
              >
                <User className="w-4 h-4 mr-2" />
                {!lead.assigned_to ? 'Assign' : 'Reassign'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-[1fr,350px] gap-6">
            {/* Left Column - Stages + Info */}
            <div className="space-y-6">
              {/* Pipeline Stages */}
              <div className="bg-white rounded-xl border p-6">
                <LeadPipelineStages
                  stages={STAGES}
                  currentStage={lead.status || 'new'}
                  onStageClick={handleStageClick}
                  isLost={lead.status === 'lost'}
                />
              </div>

              {/* Info Cards */}
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-white rounded-xl p-4 border">
                  <div className="text-xs text-slate-500 mb-1">Budget</div>
                  <div className="text-lg font-semibold text-slate-900">
                    {lead.budget || '-'}
                  </div>
                </div>
                <div className="bg-white rounded-xl p-4 border">
                  <div className="text-xs text-slate-500 mb-1">Location</div>
                  <div className="text-lg font-semibold text-slate-900">
                    {lead.location || '-'}
                  </div>
                </div>
                <div className="bg-white rounded-xl p-4 border">
                  <div className="text-xs text-slate-500 mb-1">Timeline</div>
                  <div className="text-lg font-semibold text-slate-900">
                    {lead.timeline || '-'}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3">
                {!lead.is_cold && (
                  <Button
                    variant="outline"
                    onClick={() => setColdDialogOpen(true)}
                    className="text-blue-600 border-blue-200 hover:bg-blue-50"
                  >
                    <Snowflake className="w-4 h-4 mr-2" />
                    Mark as Cold
                  </Button>
                )}
                {lead.status !== 'lost' && (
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

            {/* Right Column - Timeline */}
            <div className="bg-white rounded-xl border p-6">
              <LeadTimeline leadId={lead.id} currentUser={currentUser} />
            </div>
          </div>
        </div>
      </div>

      {/* Dialogs */}
      <StageChangeDialog
        open={stageDialogOpen}
        onOpenChange={setStageDialogOpen}
        lead={lead}
        targetStage={targetStage}
        onSuccess={(updatedLead) => {
          handleLeadUpdate(updatedLead);
          setStageDialogOpen(false);
        }}
      />

      <AssignLeadDialog
        open={assignDialogOpen}
        onOpenChange={setAssignDialogOpen}
        lead={lead}
        users={users}
        currentUser={currentUser}
        onSuccess={(updatedLead) => {
          handleLeadUpdate(updatedLead);
          setAssignDialogOpen(false);
        }}
      />

      <LostLeadDialog
        open={lostDialogOpen}
        onOpenChange={setLostDialogOpen}
        lead={lead}
        onSuccess={(updatedLead) => {
          handleLeadUpdate(updatedLead);
          setLostDialogOpen(false);
        }}
      />

      <ColdLeadDialog
        open={coldDialogOpen}
        onOpenChange={setColdDialogOpen}
        lead={lead}
        onSuccess={(updatedLead) => {
          handleLeadUpdate(updatedLead);
          setColdDialogOpen(false);
        }}
      />
    </div>
  );
}