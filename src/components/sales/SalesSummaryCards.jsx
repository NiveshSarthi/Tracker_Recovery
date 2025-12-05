import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Footprints, CheckCircle2, Target, TrendingUp } from 'lucide-react';

import { Footprints, CheckCircle2, Target, TrendingUp, Users, Phone } from 'lucide-react';

export default function SalesSummaryCards({ 
  totalWalkIns, 
  expectedWalkIns, 
  walkInCompliance, 
  totalMeetings,
  totalFollowups,
  totalClosures, 
  expectedClosures, 
  closureCompliance,
  period 
}) {
  const remainingWalkIns = Math.max(0, expectedWalkIns - totalWalkIns);
  const remainingClosures = Math.max(0, expectedClosures - totalClosures);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <Card className="bg-gradient-to-br from-white to-blue-50 border-blue-100">
        <CardContent className="p-6">
          <div className="flex justify-between items-start mb-4">
            <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
              <Footprints className="w-5 h-5" />
            </div>
            {walkInCompliance >= 100 && (
              <div className="px-2 py-1 bg-emerald-100 text-emerald-700 rounded-full text-xs font-medium flex items-center gap-1">
                <TrendingUp className="w-3 h-3" /> On Track
              </div>
            )}
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500 mb-1">Walk-Ins ({period} Days)</p>
            <div className="flex items-baseline gap-2">
              <h3 className="text-3xl font-bold text-slate-900">{totalWalkIns}</h3>
              <span className="text-sm font-medium text-slate-400">/ {expectedWalkIns}</span>
            </div>
            <div className="mt-3 pt-3 border-t border-blue-100 flex justify-between text-xs">
              <span className="text-slate-500">Compliance</span>
              <span className="font-bold text-blue-700">{walkInCompliance}%</span>
            </div>
            {remainingWalkIns > 0 && (
              <div className="mt-2 text-xs text-amber-600 font-medium flex items-center gap-1">
                <Target className="w-3 h-3" />
                Need {remainingWalkIns} more to hit target
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="bg-gradient-to-br from-white to-purple-50 border-purple-100">
        <CardContent className="p-6">
          <div className="flex justify-between items-start mb-4">
            <div className="p-2 bg-purple-100 text-purple-600 rounded-lg">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500 mb-1">Meetings ({period} Days)</p>
            <div className="flex items-baseline gap-2">
              <h3 className="text-3xl font-bold text-slate-900">{totalMeetings}</h3>
            </div>
            <div className="mt-3 pt-3 border-t border-purple-100 flex justify-between text-xs">
              <span className="text-slate-500">Total Volume</span>
              <span className="font-bold text-purple-700">{Math.round(totalMeetings / (period || 1))} / day</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-gradient-to-br from-white to-amber-50 border-amber-100">
        <CardContent className="p-6">
          <div className="flex justify-between items-start mb-4">
            <div className="p-2 bg-amber-100 text-amber-600 rounded-lg">
              <Phone className="w-5 h-5" />
            </div>
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500 mb-1">Follow-ups ({period} Days)</p>
            <div className="flex items-baseline gap-2">
              <h3 className="text-3xl font-bold text-slate-900">{totalFollowups}</h3>
            </div>
            <div className="mt-3 pt-3 border-t border-amber-100 flex justify-between text-xs">
              <span className="text-slate-500">Total Volume</span>
              <span className="font-bold text-amber-700">{Math.round(totalFollowups / (period || 1))} / day</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-gradient-to-br from-white to-emerald-50 border-emerald-100">
        <CardContent className="p-6">
          <div className="flex justify-between items-start mb-4">
            <div className="p-2 bg-emerald-100 text-emerald-600 rounded-lg">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            {closureCompliance >= 100 && (
              <div className="px-2 py-1 bg-emerald-100 text-emerald-700 rounded-full text-xs font-medium flex items-center gap-1">
                <TrendingUp className="w-3 h-3" /> On Track
              </div>
            )}
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500 mb-1">Closures ({period} Days)</p>
            <div className="flex items-baseline gap-2">
              <h3 className="text-3xl font-bold text-slate-900">{totalClosures}</h3>
              <span className="text-sm font-medium text-slate-400">/ {expectedClosures}</span>
            </div>
            <div className="mt-3 pt-3 border-t border-emerald-100 flex justify-between text-xs">
              <span className="text-slate-500">Compliance</span>
              <span className="font-bold text-emerald-700">{closureCompliance}%</span>
            </div>
            {remainingClosures > 0 && (
              <div className="mt-2 text-xs text-amber-600 font-medium flex items-center gap-1">
                <Target className="w-3 h-3" />
                Need {remainingClosures} more to hit target
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}