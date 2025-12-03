import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { ChevronRight, ChevronDown, User, Users, TrendingUp, DollarSign } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const HierarchyRow = ({ node, level = 0 }) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const hasSubordinates = node.subordinates && node.subordinates.length > 0;
  
  const getInitials = (name) => name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '??';

  return (
    <>
      <TableRow className="hover:bg-slate-50/50">
        <TableCell className="py-3">
          <div className="flex items-center gap-2" style={{ paddingLeft: `${level * 24}px` }}>
            {hasSubordinates ? (
              <Button 
                variant="ghost" 
                size="icon" 
                className="h-6 w-6 shrink-0 text-slate-400 hover:text-slate-600"
                onClick={() => setIsExpanded(!isExpanded)}
              >
                {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </Button>
            ) : (
              <div className="w-6 h-6 shrink-0" />
            )}
            
            <div className="flex items-center gap-3">
              <Avatar className="h-8 w-8 border border-slate-200">
                <AvatarFallback className="bg-indigo-50 text-indigo-600 text-xs">
                  {getInitials(node.user.full_name)}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="font-medium text-sm text-slate-900">{node.user.full_name}</p>
                <div className="flex items-center gap-2">
                   <p className="text-xs text-slate-500">{node.user.email}</p>
                   {node.user.job_title && (
                     <Badge variant="outline" className="text-[10px] h-4 px-1 py-0 border-indigo-200 text-indigo-700 bg-indigo-50">
                       {node.user.job_title}
                     </Badge>
                   )}
                </div>
              </div>
            </div>
          </div>
        </TableCell>
        
        {/* Individual Performance */}
        <TableCell className="text-right">
          <div className="flex flex-col items-end gap-1">
            <span className="font-medium text-slate-700">{node.self_metrics.walk_ins}</span>
          </div>
        </TableCell>
        <TableCell className="text-right">
          <div className="flex flex-col items-end gap-1">
            <span className="font-medium text-emerald-600">{node.self_metrics.closures}</span>
          </div>
        </TableCell>
        
        {/* Team Aggregate Performance */}
        <TableCell className="text-right bg-slate-50/50 font-medium">
           {hasSubordinates ? node.team_metrics.walk_ins : '-'}
        </TableCell>
        <TableCell className="text-right bg-slate-50/50 font-medium">
           {hasSubordinates ? (
             <span className="text-emerald-700">{node.team_metrics.closures}</span>
           ) : '-'}
        </TableCell>
      </TableRow>
      
      {isExpanded && hasSubordinates && (
        node.subordinates.map(sub => (
          <HierarchyRow key={sub.user.id} node={sub} level={level + 1} />
        ))
      )}
    </>
  );
};

export default function SalesHierarchyView() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['sales-hierarchy'],
    queryFn: async () => {
      const res = await base44.functions.invoke('getHierarchySalesData');
      return res.data;
    }
  });

  if (isLoading) {
    return (
      <div className="space-y-4 p-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  if (error) {
    return <div className="p-4 text-red-500">Failed to load hierarchy data</div>;
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
      <div className="p-6 border-b border-slate-100 bg-slate-50/30">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-indigo-100 rounded-lg">
            <Users className="w-5 h-5 text-indigo-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Team Hierarchy Performance</h3>
            <p className="text-sm text-slate-500">Monitor individual and aggregated team KPIs across the reporting structure</p>
          </div>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
            <TableHead className="w-[40%] pl-6">Member</TableHead>
            <TableHead className="text-right text-xs uppercase tracking-wider font-semibold text-slate-500">
              Individual Walk-Ins
            </TableHead>
            <TableHead className="text-right text-xs uppercase tracking-wider font-semibold text-slate-500">
              Individual Closures
            </TableHead>
            <TableHead className="text-right text-xs uppercase tracking-wider font-semibold text-slate-700 bg-slate-100/50">
              Team Walk-Ins (Agg.)
            </TableHead>
            <TableHead className="text-right text-xs uppercase tracking-wider font-semibold text-slate-700 bg-slate-100/50">
              Team Closures (Agg.)
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data?.hierarchy?.length > 0 ? (
            data.hierarchy.map(rootNode => (
              <HierarchyRow key={rootNode.user.id} node={rootNode} />
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={5} className="h-32 text-center text-slate-500">
                No hierarchy data available. Ensure 'Reports To' field is set for users.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}