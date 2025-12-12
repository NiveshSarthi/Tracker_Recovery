import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Phone, Mail, Calendar, Building, Sparkles, Clock, Flame, TrendingUp, XCircle, CheckCircle2 } from 'lucide-react';
import { format } from 'date-fns';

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

export default function InventoryBucketView({ 
  leads, 
  onBucketMove, 
  onLeadClick, 
  selectedLeads = [], 
  onSelectLead,
  userRole 
}) {
  const buckets = Object.keys(bucketConfig);

  const getLeadsByBucket = (bucket) => {
    return leads.filter(l => l.bucket === bucket);
  };

  const handleDragStart = (e, lead) => {
    e.dataTransfer.setData('leadId', lead.id);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (e, bucket) => {
    e.preventDefault();
    const leadId = e.dataTransfer.getData('leadId');
    if (leadId && userRole === 'admin') {
      onBucketMove(leadId, bucket);
    }
  };

  const getInitials = (name) => {
    return name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '??';
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
      {buckets.map((bucket) => {
        const config = bucketConfig[bucket];
        const Icon = config.icon;
        const bucketLeads = getLeadsByBucket(bucket);

        return (
          <div
            key={bucket}
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, bucket)}
            className="flex flex-col"
          >
            <Card className="bg-white/90 backdrop-blur-sm shadow-md border-2 border-slate-200 h-full">
              <CardHeader className={`${config.color} text-white p-4`}>
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Icon className="w-4 h-4" />
                  {config.label}
                  <Badge variant="secondary" className="ml-auto bg-white/20 text-white">
                    {bucketLeads.length}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-3 space-y-2 max-h-[600px] overflow-y-auto">
                {bucketLeads.length === 0 ? (
                  <div className="text-center py-8 text-slate-400 text-sm">
                    No leads in this bucket
                  </div>
                ) : (
                  bucketLeads.map((lead) => (
                    <div
                      key={lead.id}
                      draggable={userRole === 'admin'}
                      onDragStart={(e) => handleDragStart(e, lead)}
                      className="bg-white border border-slate-200 rounded-lg p-3 hover:shadow-lg transition-all cursor-pointer relative group"
                      onClick={() => onLeadClick(lead)}
                    >
                      {userRole === 'admin' && (
                        <div className="absolute top-2 right-2 z-10" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedLeads.includes(lead.id)}
                            onChange={() => onSelectLead(lead.id)}
                            className="w-4 h-4 rounded border-slate-300"
                          />
                        </div>
                      )}

                      <div className="flex items-start gap-2 mb-2">
                        <Avatar className="w-8 h-8 flex-shrink-0">
                          <AvatarFallback className="bg-gradient-to-br from-indigo-500 to-purple-600 text-white text-xs">
                            {getInitials(lead.lead_name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-sm text-slate-900 truncate">
                            {lead.lead_name}
                          </div>
                          {lead.company && (
                            <div className="text-xs text-slate-500 flex items-center gap-1 truncate">
                              <Building className="w-3 h-3" />
                              {lead.company}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1 text-xs">
                        <div className="flex items-center gap-1 text-slate-600">
                          <Phone className="w-3 h-3" />
                          <span className="truncate">{lead.phone}</span>
                        </div>
                        {lead.email && (
                          <div className="flex items-center gap-1 text-slate-600">
                            <Mail className="w-3 h-3" />
                            <span className="truncate">{lead.email}</span>
                          </div>
                        )}
                        {lead.next_follow_up_date && (
                          <div className="flex items-center gap-1 text-amber-600 bg-amber-50 rounded px-2 py-1 mt-2">
                            <Calendar className="w-3 h-3" />
                            <span className="font-medium">
                              {format(new Date(lead.next_follow_up_date), 'MMM d')}
                            </span>
                          </div>
                        )}
                        {lead.assigned_to && (
                          <div className="text-xs text-indigo-600 mt-2 pt-2 border-t border-slate-100">
                            Assigned: {lead.assigned_to.split('@')[0]}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        );
      })}
    </div>
  );
}