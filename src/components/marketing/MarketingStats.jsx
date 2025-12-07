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
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-6"
      >
        <motion.div variants={item}>
            <Card className="relative overflow-hidden border-0 shadow-xl hover:shadow-2xl transition-all duration-300 bg-gradient-to-br from-indigo-500 to-purple-600 group">
              <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
                <div className="flex items-center gap-2">
                  <CardTitle className="text-sm font-semibold text-white/90">Active Campaigns</CardTitle>
                  <Tooltip>
                    <TooltipTrigger><Info className="w-3 h-3 text-white/60" /></TooltipTrigger>
                    <TooltipContent>Tasks currently in progress (not closed)</TooltipContent>
                  </Tooltip>
                </div>
                <div className="bg-white/20 backdrop-blur-sm p-2.5 rounded-xl">
                  <Video className="h-5 w-5 text-white" />
                </div>
              </CardHeader>
              <CardContent className="relative z-10">
                <div className="text-3xl font-bold text-white mb-1">{activeTasks}</div>
                <div className="flex items-center text-xs text-white/80 mt-2">
                  <TrendingUp className="w-3.5 h-3.5 mr-1" />
                  <span className="font-semibold">{publishedTasks} live</span>
                  <span className="text-white/60 ml-1.5">campaigns running</span>
                </div>
              </CardContent>
            </Card>
        </motion.div>

        <motion.div variants={item}>
            <Card className="relative overflow-hidden border-0 shadow-xl hover:shadow-2xl transition-all duration-300 bg-gradient-to-br from-blue-500 to-cyan-600 group">
              <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
                <div className="flex items-center gap-2">
                  <CardTitle className="text-sm font-semibold text-white/90">Total Views</CardTitle>
                  <Tooltip>
                    <TooltipTrigger><Info className="w-3 h-3 text-white/60" /></TooltipTrigger>
                    <TooltipContent>Sum of views from all tasks in tracking</TooltipContent>
                  </Tooltip>
                </div>
                <div className="bg-white/20 backdrop-blur-sm p-2.5 rounded-xl">
                  <Eye className="h-5 w-5 text-white" />
                </div>
              </CardHeader>
              <CardContent className="relative z-10">
                <div className="text-3xl font-bold text-white mb-1">{metrics.views.toLocaleString()}</div>
                <p className="text-xs text-white/80 mt-2">Across all platforms</p>
              </CardContent>
            </Card>
        </motion.div>

        <motion.div variants={item}>
            <Card className="relative overflow-hidden border-0 shadow-xl hover:shadow-2xl transition-all duration-300 bg-gradient-to-br from-pink-500 to-rose-600 group">
              <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
                <div className="flex items-center gap-2">
                  <CardTitle className="text-sm font-semibold text-white/90">Total Engagement</CardTitle>
                  <Tooltip>
                    <TooltipTrigger><Info className="w-3 h-3 text-white/60" /></TooltipTrigger>
                    <TooltipContent>Sum of likes & reactions from all tasks in tracking</TooltipContent>
                  </Tooltip>
                </div>
                <div className="bg-white/20 backdrop-blur-sm p-2.5 rounded-xl">
                  <ThumbsUp className="h-5 w-5 text-white" />
                </div>
              </CardHeader>
              <CardContent className="relative z-10">
                <div className="text-3xl font-bold text-white mb-1">{metrics.likes.toLocaleString()}</div>
                <p className="text-xs text-white/80 mt-2">Likes & Reactions</p>
              </CardContent>
            </Card>
        </motion.div>

        <motion.div variants={item}>
            <Card className="relative overflow-hidden border-0 shadow-xl hover:shadow-2xl transition-all duration-300 bg-gradient-to-br from-emerald-500 to-teal-600 group">
              <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
                <div className="flex items-center gap-2">
                  <CardTitle className="text-sm font-semibold text-white/90">Avg. CTR</CardTitle>
                  <Tooltip>
                    <TooltipTrigger><Info className="w-3 h-3 text-white/60" /></TooltipTrigger>
                    <TooltipContent>Average Click-Through Rate from tracked tasks</TooltipContent>
                  </Tooltip>
                </div>
                <div className="bg-white/20 backdrop-blur-sm p-2.5 rounded-xl">
                  <MousePointerClick className="h-5 w-5 text-white" />
                </div>
              </CardHeader>
              <CardContent className="relative z-10">
                <div className="text-3xl font-bold text-white mb-1">{avgCtr}%</div>
                <p className="text-xs text-white/80 mt-2">Click-through rate</p>
              </CardContent>
            </Card>
        </motion.div>
      </motion.div>
    </TooltipProvider>
  );
}