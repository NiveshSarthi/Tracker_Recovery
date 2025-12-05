import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Plus, Save, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export default function SalesTargetsManager({ users = [], projects = [] }) {
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [targetType, setTargetType] = useState('user'); // 'user' or 'group'
  const [formData, setFormData] = useState({
    user_email: '',
    group_id: '',
    project_id: 'all',
    walkin_target: 0,
    meeting_target: 0,
    followup_target: 0,
    site_visit_target: 0,
    booking_count_target: 0,
    booking_value_target: 0,
    weekly_booking_target: 0,
  });

  const { data: groups = [] } = useQuery({
    queryKey: ['groups'],
    queryFn: () => base44.entities.Group.list(),
  });

  const queryClient = useQueryClient();

  const { data: targets = [] } = useQuery({
    queryKey: ['sales-targets', selectedMonth],
    queryFn: () => base44.entities.SalesTarget.filter({ month: selectedMonth }, '-created_date', 100),
  });

  const createMutation = useMutation({
    mutationFn: async (data) => {
      // Check if target already exists
      const existing = targets.find(t => {
        const sameProject = (!t.project_id && data.project_id === 'all') || t.project_id === data.project_id;
        if (targetType === 'user') {
          return t.user_email === data.user_email && t.month === selectedMonth && sameProject;
        } else {
          return t.group_id === data.group_id && t.month === selectedMonth && sameProject;
        }
      });

      const payload = {
        ...data,
        month: selectedMonth,
        project_id: data.project_id === 'all' ? null : data.project_id,
        user_email: targetType === 'user' ? data.user_email : null,
        group_id: targetType === 'group' ? data.group_id : null,
      };

      if (existing) {
        return base44.entities.SalesTarget.update(existing.id, payload);
      }
      return base44.entities.SalesTarget.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-targets'] });
      setIsDialogOpen(false);
      setFormData(prev => ({
        ...prev,
        walkin_target: 0,
        meeting_target: 0,
        followup_target: 0,
        site_visit_target: 0,
        booking_count_target: 0,
        booking_value_target: 0,
        weekly_booking_target: 0,
      }));
    },
  });

  const getUserName = (email) => users.find(u => u.email === email)?.full_name || email;
  const getGroupName = (id) => groups.find(g => g.id === id)?.name || 'Unknown Group';
  const getProjectName = (id) => projects.find(p => p.id === id)?.name || 'All Projects';

  const handleEdit = (target) => {
      setTargetType(target.group_id ? 'group' : 'user');
      setFormData({
          user_email: target.user_email || '',
          group_id: target.group_id || '',
          project_id: target.project_id || 'all',
          walkin_target: target.walkin_target || 0,
          meeting_target: target.meeting_target || 0,
          followup_target: target.followup_target || 0,
          site_visit_target: target.site_visit_target || 0,
          booking_count_target: target.booking_count_target || 0,
          booking_value_target: target.booking_value_target || 0,
          weekly_booking_target: target.weekly_booking_target || 0,
      });
      setIsDialogOpen(true);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div className="space-y-1">
          <CardTitle className="text-lg flex items-center gap-2">
            <Target className="w-5 h-5" />
            Monthly Targets
          </CardTitle>
          <div className="flex items-center gap-2">
            <Label>Month:</Label>
            <Input 
              type="month" 
              value={selectedMonth} 
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="w-40 h-8"
            />
          </div>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-indigo-600 hover:bg-indigo-700">
              <Plus className="w-4 h-4 mr-2" />
              Set Target
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Set Monthly Target</DialogTitle>
              <DialogDescription>
                Assign sales targets for {format(new Date(selectedMonth), 'MMMM yyyy')}
              </DialogDescription>
            </DialogHeader>
            
            <div className="space-y-4 py-4">
              <div className="flex items-center gap-4 mb-2">
                <Label>Target Type:</Label>
                <div className="flex gap-2">
                  <Button 
                    type="button" 
                    size="sm" 
                    variant={targetType === 'user' ? 'default' : 'outline'}
                    onClick={() => setTargetType('user')}
                  >
                    Individual
                  </Button>
                  <Button 
                    type="button" 
                    size="sm" 
                    variant={targetType === 'group' ? 'default' : 'outline'}
                    onClick={() => setTargetType('group')}
                  >
                    Team
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{targetType === 'user' ? 'Sales Executive' : 'Team'}</Label>
                  {targetType === 'user' ? (
                    <Select 
                      value={formData.user_email} 
                      onValueChange={(v) => setFormData(prev => ({ ...prev, user_email: v }))}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select user" />
                      </SelectTrigger>
                      <SelectContent>
                        {users.map(u => (
                          <SelectItem key={u.email} value={u.email}>{u.full_name || u.email}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Select 
                      value={formData.group_id} 
                      onValueChange={(v) => setFormData(prev => ({ ...prev, group_id: v }))}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select team" />
                      </SelectTrigger>
                      <SelectContent>
                        {groups.map(g => (
                          <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                <div className="space-y-2">
                  <Label>Project</Label>
                  <Select 
                    value={formData.project_id} 
                    onValueChange={(v) => setFormData(prev => ({ ...prev, project_id: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="All Projects" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Projects / General</SelectItem>
                      {projects.map(p => (
                        <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t pt-4">
                <div className="space-y-2">
                  <Label className="text-blue-600">Walk-ins</Label>
                  <Input 
                    type="number" 
                    value={formData.walkin_target} 
                    onChange={(e) => setFormData(prev => ({ ...prev, walkin_target: parseInt(e.target.value) || 0 }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-purple-600">Meetings</Label>
                  <Input 
                    type="number" 
                    value={formData.meeting_target} 
                    onChange={(e) => setFormData(prev => ({ ...prev, meeting_target: parseInt(e.target.value) || 0 }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-amber-600">Follow-ups</Label>
                  <Input 
                    type="number" 
                    value={formData.followup_target} 
                    onChange={(e) => setFormData(prev => ({ ...prev, followup_target: parseInt(e.target.value) || 0 }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-indigo-600">Site Visits</Label>
                  <Input 
                    type="number" 
                    value={formData.site_visit_target} 
                    onChange={(e) => setFormData(prev => ({ ...prev, site_visit_target: parseInt(e.target.value) || 0 }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t pt-4 bg-slate-50 p-2 rounded-md">
                <div className="space-y-2">
                  <Label className="text-emerald-600 font-semibold">Monthly Booking Count</Label>
                  <Input 
                    type="number" 
                    value={formData.booking_count_target} 
                    onChange={(e) => setFormData(prev => ({ ...prev, booking_count_target: parseInt(e.target.value) || 0 }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-emerald-600 font-semibold">Monthly Booking Value</Label>
                  <Input 
                    type="number" 
                    value={formData.booking_value_target} 
                    onChange={(e) => setFormData(prev => ({ ...prev, booking_value_target: parseInt(e.target.value) || 0 }))}
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4 pt-2">
                 <div className="space-y-2">
                    <Label className="text-blue-600 font-semibold">Weekly Booking Target</Label>
                    <Input 
                      type="number" 
                      value={formData.weekly_booking_target} 
                      onChange={(e) => setFormData(prev => ({ ...prev, weekly_booking_target: parseInt(e.target.value) || 0 }))}
                      placeholder="Optional"
                    />
                 </div>
              </div>
            </div>

            <DialogFooter>
              <Button onClick={() => createMutation.mutate(formData)} disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Saving...' : 'Save Target'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Target For</TableHead>
              <TableHead>Project</TableHead>
              <TableHead className="text-center">Walk-ins</TableHead>
              <TableHead className="text-center">Meetings</TableHead>
              <TableHead className="text-center">Follow-ups</TableHead>
              <TableHead className="text-center">Bookings (M/W)</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
            </TableHeader>
            <TableBody>
            {targets.map(target => (
              <TableRow key={target.id}>
                <TableCell className="font-medium">
                  {target.group_id ? (
                     <Badge className="bg-indigo-100 text-indigo-700 hover:bg-indigo-200">
                       Team: {getGroupName(target.group_id)}
                     </Badge>
                  ) : (
                     getUserName(target.user_email)
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{getProjectName(target.project_id)}</Badge>
                </TableCell>
                <TableCell className="text-center">{target.walkin_target}</TableCell>
                <TableCell className="text-center">{target.meeting_target}</TableCell>
                <TableCell className="text-center">{target.followup_target}</TableCell>
                <TableCell className="text-center">
                   <div className="flex flex-col items-center">
                     <span>{target.booking_count_target} / mo</span>
                     {target.weekly_booking_target > 0 && (
                       <span className="text-xs text-emerald-600 font-medium">{target.weekly_booking_target} / wk</span>
                     )}
                     {target.booking_value_target > 0 && (
                       <span className="text-xs text-slate-500 mt-1">(${target.booking_value_target.toLocaleString()})</span>
                     )}
                   </div>
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" onClick={() => handleEdit(target)}>
                    Edit
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {targets.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-slate-500">
                  No targets set for this month
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}