import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, isToday, isYesterday, differenceInDays } from 'date-fns';
import { cn } from '@/lib/utils';
import {
  Phone,
  MessageSquare,
  ArrowRight,
  UserPlus,
  FileText,
  Calendar,
  Send,
  CheckCircle,
  RefreshCw
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';

const ACTIVITY_ICONS = {
  call: Phone,
  note: MessageSquare,
  status_change: CheckCircle,
  stage_change: RefreshCw,
  assignment: UserPlus,
  document: FileText,
  meeting: Calendar,
};

const ACTIVITY_COLORS = {
  call: 'bg-blue-100 text-blue-600',
  note: 'bg-slate-100 text-slate-600',
  status_change: 'bg-green-100 text-green-600',
  stage_change: 'bg-purple-100 text-purple-600',
  assignment: 'bg-amber-100 text-amber-600',
  document: 'bg-indigo-100 text-indigo-600',
  meeting: 'bg-rose-100 text-rose-600',
};

export default function LeadTimeline({ leadId, currentUser }) {
  const [newNote, setNewNote] = useState('');
  const queryClient = useQueryClient();

  const { data: activities = [] } = useQuery({
    queryKey: ['lead-activities', leadId],
    queryFn: () => base44.entities.RELeadActivity.filter({ lead_id: leadId }, '-created_date', 50),
    enabled: !!leadId,
  });

  const addNoteMutation = useMutation({
    mutationFn: (notes) => base44.entities.RELeadActivity.create({
      lead_id: leadId,
      activity_type: 'note',
      notes,
      created_by: currentUser?.email,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lead-activities', leadId] });
      setNewNote('');
    },
  });

  const handleAddNote = () => {
    if (!newNote.trim()) return;
    addNoteMutation.mutate(newNote.trim());
  };

  // Deduplicate activities by ID
  const uniqueActivities = useMemo(() => {
    const seen = new Set();
    return activities.filter(activity => {
      if (!activity.id) return false; // Block rendering if no ID
      if (seen.has(activity.id)) return false;
      seen.add(activity.id);
      return true;
    });
  }, [activities]);

  // Group unique activities by time period
  const groupedActivities = useMemo(() => {
    const groups = {
      today: [],
      yesterday: [],
      earlier: []
    };

    uniqueActivities.forEach(activity => {
      const date = new Date(activity.created_date);
      if (isToday(date)) {
        groups.today.push(activity);
      } else if (isYesterday(date)) {
        groups.yesterday.push(activity);
      } else {
        groups.earlier.push(activity);
      }
    });

    return groups;
  }, [uniqueActivities]);

  return (
    <div className="bg-white rounded-xl border overflow-hidden">
      <div className="p-4 border-b bg-slate-50">
        <h3 className="font-semibold text-slate-900">Activity Timeline</h3>
      </div>
      
      <div className="p-4 space-y-4">
        {/* Add Note - Sticky Input */}
        <div className="flex gap-2 pb-4 border-b">
          <Input
            placeholder="Add a note or log an activity..."
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleAddNote();
              }
            }}
          />
          <Button
            size="icon"
            onClick={handleAddNote}
            disabled={!newNote.trim() || addNoteMutation.isPending}
          >
            <Send className="w-4 h-4" />
          </Button>
        </div>

        {/* Timeline */}
        <ScrollArea className="h-[400px] pr-4">
        <div className="space-y-6">
          {/* Today */}
          {groupedActivities.today.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase mb-3 sticky top-0 bg-white py-1">Today</h4>
              <div className="space-y-3">
                {groupedActivities.today.map((activity, index) => {
                  const Icon = ACTIVITY_ICONS[activity.activity_type] || MessageSquare;
                  const colorClass = ACTIVITY_COLORS[activity.activity_type] || 'bg-slate-100 text-slate-600';
                  const isLast = index === groupedActivities.today.length - 1 && groupedActivities.yesterday.length === 0 && groupedActivities.earlier.length === 0;

                  return (
                    <div key={activity.id} className="flex gap-3 relative">
                      {!isLast && (
                        <div className="absolute left-4 top-10 bottom-0 w-px bg-slate-200" />
                      )}
                      <div className={cn("flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center z-10", colorClass)}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 pb-2">
                        <div className="bg-white rounded-lg p-3 border shadow-sm">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1">
                              {activity.notes && (
                                <p className="text-sm text-slate-900 font-semibold mb-2">{activity.notes}</p>
                              )}
                              <div className="flex items-center gap-2 flex-wrap">
                                {activity.activity_type === 'stage_change' && (
                                  <Badge variant="outline" className="text-xs bg-purple-50 border-purple-200 text-purple-700">
                                    Stage Change
                                  </Badge>
                                )}
                                {activity.activity_type === 'status_change' && (
                                  <Badge variant="outline" className="text-xs bg-green-50 border-green-200 text-green-700">
                                    Status Change
                                  </Badge>
                                )}
                                {activity.created_by && (
                                  <span className="text-xs text-slate-500">by {activity.created_by}</span>
                                )}
                              </div>
                            </div>
                            <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
                              {format(new Date(activity.created_date), 'h:mm a')}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Yesterday */}
          {groupedActivities.yesterday.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase mb-3 sticky top-0 bg-white py-1">Yesterday</h4>
              <div className="space-y-3">
                {groupedActivities.yesterday.map((activity, index) => {
                  const Icon = ACTIVITY_ICONS[activity.activity_type] || MessageSquare;
                  const colorClass = ACTIVITY_COLORS[activity.activity_type] || 'bg-slate-100 text-slate-600';
                  const isLast = index === groupedActivities.yesterday.length - 1 && groupedActivities.earlier.length === 0;

                  return (
                    <div key={activity.id} className="flex gap-3 relative">
                      {!isLast && (
                        <div className="absolute left-4 top-10 bottom-0 w-px bg-slate-200" />
                      )}
                      <div className={cn("flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center z-10", colorClass)}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 pb-2">
                        <div className="bg-white rounded-lg p-3 border shadow-sm">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1">
                              {activity.notes && (
                                <p className="text-sm text-slate-900 font-semibold mb-2">{activity.notes}</p>
                              )}
                              <div className="flex items-center gap-2 flex-wrap">
                                {activity.activity_type === 'stage_change' && (
                                  <Badge variant="outline" className="text-xs bg-purple-50 border-purple-200 text-purple-700">
                                    Stage Change
                                  </Badge>
                                )}
                                {activity.activity_type === 'status_change' && (
                                  <Badge variant="outline" className="text-xs bg-green-50 border-green-200 text-green-700">
                                    Status Change
                                  </Badge>
                                )}
                                {activity.created_by && (
                                  <span className="text-xs text-slate-500">by {activity.created_by}</span>
                                )}
                              </div>
                            </div>
                            <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
                              {format(new Date(activity.created_date), 'h:mm a')}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Earlier */}
          {groupedActivities.earlier.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-slate-500 uppercase mb-3 sticky top-0 bg-white py-1">Earlier</h4>
              <div className="space-y-3">
                {groupedActivities.earlier.map((activity, index) => {
                  const Icon = ACTIVITY_ICONS[activity.activity_type] || MessageSquare;
                  const colorClass = ACTIVITY_COLORS[activity.activity_type] || 'bg-slate-100 text-slate-600';
                  const isLast = index === groupedActivities.earlier.length - 1;

                  return (
                    <div key={activity.id} className="flex gap-3 relative">
                      {!isLast && (
                        <div className="absolute left-4 top-10 bottom-0 w-px bg-slate-200" />
                      )}
                      <div className={cn("flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center z-10", colorClass)}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 pb-2">
                        <div className="bg-white rounded-lg p-3 border shadow-sm">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1">
                              {activity.notes && (
                                <p className="text-sm text-slate-900 font-semibold mb-2">{activity.notes}</p>
                              )}
                              <div className="flex items-center gap-2 flex-wrap">
                                {activity.activity_type === 'stage_change' && (
                                  <Badge variant="outline" className="text-xs bg-purple-50 border-purple-200 text-purple-700">
                                    Stage Change
                                  </Badge>
                                )}
                                {activity.activity_type === 'status_change' && (
                                  <Badge variant="outline" className="text-xs bg-green-50 border-green-200 text-green-700">
                                    Status Change
                                  </Badge>
                                )}
                                {activity.created_by && (
                                  <span className="text-xs text-slate-500">by {activity.created_by}</span>
                                )}
                              </div>
                            </div>
                            <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
                              {format(new Date(activity.created_date), 'MMM dd · h:mm a')}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {uniqueActivities.length === 0 && (
            <div className="text-center py-8 text-slate-400">
              <MessageSquare className="w-12 h-12 mx-auto mb-3 text-slate-300" />
              <p className="text-sm">No activity yet</p>
              <p className="text-xs">Start by adding a note above</p>
            </div>
          )}
        </div>
        </ScrollArea>
      </div>
    </div>
  );
}