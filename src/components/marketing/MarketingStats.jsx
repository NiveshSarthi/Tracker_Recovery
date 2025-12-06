import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, Eye, ThumbsUp, MousePointerClick, TrendingUp, Video, Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

import { motion } from 'framer-motion';

export default function MarketingStats({ tasks }) {
  // Aggregate Metrics
  const activeTasks = tasks.filter(t => t.status !== 'closed').length;
  const publishedTasks = tasks.filter(t => ['published', 'tracking'].includes(t.status)).length;
  
  const metrics = tasks.reduce((acc, task) => {
    if (task.metrics) {
      acc.views += task.metrics.views || 0;
      acc.likes += task.metrics.likes || 0;
      acc.ctr += task.metrics.ctr || 0;
    }
    return acc;
  }, { views: 0, likes: 0, ctr: 0 });

  const tasksWithCtr = tasks.filter(t => t.metrics?.ctr > 0).length;
  const avgCtr = tasksWithCtr > 0 ? (metrics.ctr / tasksWithCtr).toFixed(1) : 0;

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 }
  };

  return (
    <TooltipProvider>
      <motion.div 
        variants={container}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6"
      >
        <motion.div variants={item}>
            <Card className="border-l-4 border-l-indigo-500 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <div className="flex items-center gap-2">
                    <CardTitle className="text-sm font-medium text-slate-600">Active Campaigns</CardTitle>
                    <Tooltip>
                        <TooltipTrigger><Info className="w-3 h-3 text-slate-300" /></TooltipTrigger>
                        <TooltipContent>Tasks currently in progress (not closed)</TooltipContent>
                    </Tooltip>
                </div>
                <div className="bg-indigo-50 p-2 rounded-full">
                    <Video className="h-4 w-4 text-indigo-600" />
                </div>
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold text-slate-900">{activeTasks}</div>
                <div className="flex items-center text-xs text-emerald-600 mt-1">
                    <TrendingUp className="w-3 h-3 mr-1" />
                    <span className="font-medium">{publishedTasks} live</span>
                    <span className="text-slate-400 ml-1 font-normal">in market</span>
                </div>
            </CardContent>
            </Card>
        </motion.div>

        <motion.div variants={item}>
            <Card className="border-l-4 border-l-blue-500 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <div className="flex items-center gap-2">
                    <CardTitle className="text-sm font-medium text-slate-600">Total Views</CardTitle>
                    <Tooltip>
                        <TooltipTrigger><Info className="w-3 h-3 text-slate-300" /></TooltipTrigger>
                        <TooltipContent>Sum of views from all tasks in tracking</TooltipContent>
                    </Tooltip>
                </div>
                <div className="bg-blue-50 p-2 rounded-full">
                    <Eye className="h-4 w-4 text-blue-600" />
                </div>
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold text-slate-900">{metrics.views.toLocaleString()}</div>
                <p className="text-xs text-slate-500 mt-1">Across all platforms</p>
            </CardContent>
            </Card>
        </motion.div>

        <motion.div variants={item}>
            <Card className="border-l-4 border-l-pink-500 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <div className="flex items-center gap-2">
                    <CardTitle className="text-sm font-medium text-slate-600">Total Engagement</CardTitle>
                    <Tooltip>
                        <TooltipTrigger><Info className="w-3 h-3 text-slate-300" /></TooltipTrigger>
                        <TooltipContent>Sum of likes & reactions from all tasks in tracking</TooltipContent>
                    </Tooltip>
                </div>
                <div className="bg-pink-50 p-2 rounded-full">
                    <ThumbsUp className="h-4 w-4 text-pink-600" />
                </div>
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold text-slate-900">{metrics.likes.toLocaleString()}</div>
                <p className="text-xs text-slate-500 mt-1">Likes & Reactions</p>
            </CardContent>
            </Card>
        </motion.div>

        <motion.div variants={item}>
            <Card className="border-l-4 border-l-emerald-500 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <div className="flex items-center gap-2">
                    <CardTitle className="text-sm font-medium text-slate-600">Avg. CTR</CardTitle>
                    <Tooltip>
                        <TooltipTrigger><Info className="w-3 h-3 text-slate-300" /></TooltipTrigger>
                        <TooltipContent>Average Click-Through Rate from tracked tasks</TooltipContent>
                    </Tooltip>
                </div>
                <div className="bg-emerald-50 p-2 rounded-full">
                    <MousePointerClick className="h-4 w-4 text-emerald-600" />
                </div>
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold text-slate-900">{avgCtr}%</div>
                <p className="text-xs text-slate-500 mt-1">Click-through rate</p>
            </CardContent>
            </Card>
        </motion.div>
      </motion.div>
    </TooltipProvider>
  );
}