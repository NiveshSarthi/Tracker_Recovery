import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import {
  Phone,
  MessageSquare,
  ArrowRight,
  UserPlus,
  FileText,
  Calendar,
  Send
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';

const ACTIVITY_ICONS = {
  call: Phone,
  note: MessageSquare,
  status_change: ArrowRight,
  stage_change: ArrowRight,
  assignment: UserPlus,
  document: FileText,
  meeting: Calendar,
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

  return (
    <div className="space-y-4">
      <h3 className="font-semibold text-slate-900">Activity Timeline</h3>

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
        <div className="space-y-4">
          {activities.map((activity, index) => {
            const Icon = ACTIVITY_ICONS[activity.activity_type] || MessageSquare;
            const isLast = index === activities.length - 1;

            return (
              <div key={activity.id} className="flex gap-3 relative">
                {/* Timeline Line */}
                {!isLast && (
                  <div className="absolute left-4 top-10 bottom-0 w-px bg-slate-200" />
                )}

                {/* Icon */}
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center z-10">
                  <Icon className="w-4 h-4 text-indigo-600" />
                </div>

                {/* Content */}
                <div className="flex-1 pb-4">
                  <div className="bg-slate-50 rounded-lg p-3 border">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex-1">
                        <span className="text-sm font-semibold text-slate-900 capitalize block">
                          {activity.activity_type.replace('_', ' ')}
                        </span>
                        {activity.notes && (
                          <p className="text-sm text-slate-700 mt-1">{activity.notes}</p>
                        )}
                      </div>
                      <span className="text-xs text-slate-500 font-medium ml-3 whitespace-nowrap">
                        {activity.created_date && format(new Date(activity.created_date), 'MMM dd, yyyy · h:mm a')}
                      </span>
                    </div>
                    {activity.created_by && (
                      <p className="text-xs text-slate-500 mt-2">by {activity.created_by}</p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {activities.length === 0 && (
            <div className="text-center py-8 text-slate-400">
              <MessageSquare className="w-12 h-12 mx-auto mb-3 text-slate-300" />
              <p className="text-sm">No activity yet</p>
              <p className="text-xs">Start by adding a note above</p>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}