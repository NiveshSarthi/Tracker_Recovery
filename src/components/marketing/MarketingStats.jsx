import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, Eye, ThumbsUp, MousePointerClick, TrendingUp, Video, Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

export default function MarketingStats({ tasks }) {
  // Aggregate Metrics
  // Active = Not Closed (Includes In-Progress, Published, Tracking)
  const activeTasks = tasks.filter(t => t.status !== 'closed').length;
  
  // Published = Status is 'published' or 'tracking' (Live)
  const publishedTasks = tasks.filter(t => ['published', 'tracking'].includes(t.status)).length;
  
  const metrics = tasks.reduce((acc, task) => {
    if (task.metrics) {
      acc.views += task.metrics.views || 0;
      acc.likes += task.metrics.likes || 0;
      acc.ctr += task.metrics.ctr || 0;
    }
    return acc;
  }, { views: 0, likes: 0, ctr: 0 });

  // Calculate average CTR for published videos only to be accurate
  const tasksWithCtr = tasks.filter(t => t.metrics?.ctr > 0).length;
  const avgCtr = tasksWithCtr > 0 ? (metrics.ctr / tasksWithCtr).toFixed(1) : 0;

  return (
    <TooltipProvider>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div className="flex items-center gap-2">
                <CardTitle className="text-sm font-medium">Active Campaigns</CardTitle>
                <Tooltip>
                    <TooltipTrigger><Info className="w-3 h-3 text-slate-400" /></TooltipTrigger>
                    <TooltipContent>Tasks currently in progress (not closed)</TooltipContent>
                </Tooltip>
            </div>
            <Video className="h-4 w-4 text-indigo-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeTasks}</div>
            <p className="text-xs text-muted-foreground">
              {publishedTasks} live (published/tracking)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div className="flex items-center gap-2">
                <CardTitle className="text-sm font-medium">Total Views</CardTitle>
                <Tooltip>
                    <TooltipTrigger><Info className="w-3 h-3 text-slate-400" /></TooltipTrigger>
                    <TooltipContent>Sum of views from all tasks in tracking</TooltipContent>
                </Tooltip>
            </div>
            <Eye className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.views.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">
              Across all platforms
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div className="flex items-center gap-2">
                <CardTitle className="text-sm font-medium">Total Engagement</CardTitle>
                <Tooltip>
                    <TooltipTrigger><Info className="w-3 h-3 text-slate-400" /></TooltipTrigger>
                    <TooltipContent>Sum of likes & reactions from all tasks in tracking</TooltipContent>
                </Tooltip>
            </div>
            <ThumbsUp className="h-4 w-4 text-pink-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.likes.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">
              Likes & Reactions
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div className="flex items-center gap-2">
                <CardTitle className="text-sm font-medium">Avg. CTR</CardTitle>
                <Tooltip>
                    <TooltipTrigger><Info className="w-3 h-3 text-slate-400" /></TooltipTrigger>
                    <TooltipContent>Average Click-Through Rate from tracked tasks</TooltipContent>
                </Tooltip>
            </div>
            <MousePointerClick className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{avgCtr}%</div>
            <p className="text-xs text-muted-foreground">
              Click-through rate
            </p>
          </CardContent>
        </Card>
      </div>
    </TooltipProvider>
  );
}