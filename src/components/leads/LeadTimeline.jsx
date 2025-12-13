import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import {
  Phone,
  MessageSquare,
  UserPlus,
  FileText,
  Calendar,
  CheckCircle,
  RefreshCw,
  Plus,
  MoreVertical,
  UserCircle2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';

const ACTIVITY_CONFIG = {
  call: { icon: Phone, color: 'bg-purple-500', label: 'Phone Call' },
  note: { icon: MessageSquare, color: 'bg-slate-500', label: 'Note' },
  status_change: { icon: CheckCircle, color: 'bg-green-500', label: 'Status Change' },
  stage_change: { icon: RefreshCw, color: 'bg-purple-500', label: 'Stage Change' },
  assignment: { icon: UserPlus, color: 'bg-amber-500', label: 'Assignment' },
  document: { icon: FileText, color: 'bg-indigo-500', label: 'Document' },
  meeting: { icon: Calendar, color: 'bg-rose-500', label: 'Meeting' },
};

export default function LeadTimeline({ leadId, currentUser }) {
  const [addActivityOpen, setAddActivityOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data: activities = [] } = useQuery({
    queryKey: ['lead-activities', leadId],
    queryFn: () => base44.entities.RELeadActivity.filter({ lead_id: leadId }, '-created_date', 50),
    enabled: !!leadId,
  });

  // Deduplicate activities by ID
  const uniqueActivities = useMemo(() => {
    const seen = new Set();
    return activities.filter(activity => {
      if (!activity.id) return false;
      if (seen.has(activity.id)) return false;
      seen.add(activity.id);
      return true;
    });
  }, [activities]);

  return (
    <div className="bg-white rounded-xl border overflow-hidden">
      <div className="p-4 border-b bg-slate-50">
        <h3 className="font-bold text-slate-900">Timeline</h3>
      </div>
      
      <div className="p-4">
        <ScrollArea className="h-[400px]">
          <div className="space-y-0">
            {/* Add Activity Button */}
            <button
              onClick={() => setAddActivityOpen(!addActivityOpen)}
              className="flex items-center gap-3 pb-4 text-blue-600 hover:text-blue-700 transition-colors group"
            >
              <div className="w-10 h-10 rounded-full border-2 border-blue-500 flex items-center justify-center group-hover:bg-blue-50 transition-colors">
                <Plus className="w-5 h-5" />
              </div>
              <span className="font-semibold text-base">Add Activity</span>
            </button>

            {/* Activity Items */}
            {uniqueActivities.map((activity, index) => {
              const config = ACTIVITY_CONFIG[activity.activity_type] || ACTIVITY_CONFIG.note;
              const Icon = config.icon;
              const isLast = index === uniqueActivities.length - 1;

              return (
                <div key={activity.id} className="relative">
                  {/* Vertical Line */}
                  {!isLast && (
                    <div className="absolute left-5 top-10 bottom-0 w-px bg-slate-200" />
                  )}

                  <div className="flex items-start gap-3 pb-4">
                    {/* Icon */}
                    <div className={cn("w-10 h-10 rounded-full flex items-center justify-center text-white flex-shrink-0 z-10", config.color)}>
                      <Icon className="w-5 h-5" />
                    </div>

                    {/* Content */}
                    <div className="flex-1 pt-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1">
                          {/* Date & Time */}
                          <div className="text-sm font-semibold text-slate-900 mb-0.5">
                            {format(new Date(activity.created_date), 'MMM dd, yyyy')}
                            <span className="ml-2 font-normal text-slate-600">
                              {format(new Date(activity.created_date), 'hh:mm a')}
                            </span>
                          </div>
                          
                          {/* Activity Title/Notes */}
                          <div className="text-base font-semibold text-slate-900 mb-1">
                            {activity.activity_type === 'status_change' || activity.activity_type === 'stage_change' 
                              ? activity.notes
                              : (activity.notes || config.label)}
                          </div>

                          {/* User */}
                          {activity.created_by && (
                            <div className="flex items-center gap-1 text-sm text-slate-600">
                              <UserCircle2 className="w-4 h-4" />
                              <span>by {activity.created_by}</span>
                            </div>
                          )}
                        </div>

                        {/* More Menu */}
                        <button className="text-slate-400 hover:text-slate-600 transition-colors p-1">
                          <MoreVertical className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {uniqueActivities.length === 0 && (
              <div className="text-center py-12 text-slate-400">
                <MessageSquare className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                <p className="text-sm">No activities yet</p>
                <p className="text-xs mt-1">Click "Add Activity" to get started</p>
              </div>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}