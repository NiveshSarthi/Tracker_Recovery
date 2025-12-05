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
  const [selectedPeriod, setSelectedPeriod] = useState(format(new Date(), 'yyyy-MM'));
  const [periodType, setPeriodType] = useState('monthly');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [groups, setGroups] = useState([]);
  
  React.useEffect(() => {
    const fetchGroups = async () => {
        const res = await base44.entities.Group.list();
        setGroups(res);
    };
    fetchGroups();
  }, []);

  const [formData, setFormData] = useState({
    target_type: 'user', // 'user' or 'team'
    user_email: '',
    group_id: '',
    project_id: 'all',
    walkin_target: 0,
    meeting_target: 0,
    followup_target: 0,
    site_visit_target: 0,
    booking_count_target: 0,
    booking_value_target: 0,
  });

  const queryClient = useQueryClient();

  const { data: targets = [] } = useQuery({
    queryKey: ['sales-targets', selectedPeriod],
    queryFn: () => base44.entities.SalesTarget.filter({ period_key: selectedPeriod }, '-created_date', 100),
  });

  const createMutation = useMutation({
    mutationFn: async (data) => {
      // Check if target already exists
      const existing = targets.find(t => 
        ((data.target_type === 'user' && t.user_email === data.user_email) || (data.target_type === 'team' && t.group_id === data.group_id)) &&
        t.period_key === selectedPeriod && 
        ((!t.project_id && data.project_id === 'all') || t.project_id === data.project_id)
      );

      const payload = {
        target_period: periodType,
        period_key: selectedPeriod,
        user_email: data.target_type === 'user' ? data.user_email : null,
        group_id: data.target_type === 'team' ? data.group_id : null,
        project_id: data.project_id === 'all' ? null : data.project_id,
        walkin_target: data.walkin_target,
        meeting_target: data.meeting_target,
        followup_target: data.followup_target,
        site_visit_target: data.site_visit_target,
        booking_count_target: data.booking_count_target,
        booking_value_target: data.booking_value_target,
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
      }));
    },
  });

  const getUserName = (email) => users.find(u => u.email === email)?.full_name || email;
  const getProjectName = (id) => projects.find(p => p.id === id)?.name || 'All Projects';

  const handleEdit = (target) => {
      setFormData({
          target_type: target.group_id ? 'team' : 'user',
          user_email: target.user_email || '',
          group_id: target.group_id || '',
          project_id: target.project_id || 'all',
          walkin_target: target.walkin_target || 0,
          meeting_target: target.meeting_target || 0,
          followup_target: target.followup_target || 0,
          site_visit_target: target.site_visit_target || 0,
          booking_count_target: target.booking_count_target || 0,
          booking_value_target: target.booking_value_target || 0,
      });
      setIsDialogOpen(true);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div className="space-y-1">
          <CardTitle className="text-lg flex items-center gap-2">
            <Target className="w-5 h-5" />
            Sales Targets
          </CardTitle>
          <div className="flex items-center gap-2">
             <Select value={periodType} onValueChange={setPeriodType}>
               <SelectTrigger className="w-32 h-8">
                 <SelectValue />
               </SelectTrigger>
               <SelectContent>
                 <SelectItem value="monthly">Monthly</SelectItem>
                 <SelectItem value="weekly">Weekly</SelectItem>
               </SelectContent>
             </Select>
             
             {periodType === 'monthly' ? (
                <Input 
                  type="month" 
                  value={selectedPeriod} 
                  onChange={(e) => setSelectedPeriod(e.target.value)}
                  className="w-40 h-8"
                />
             ) : (
                <Input 
                  type="week" 
                  value={selectedPeriod} 
                  onChange={(e) => setSelectedPeriod(e.target.value)}
                  className="w-40 h-8"
                />
             )}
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
              <DialogTitle>Set {periodType === 'monthly' ? 'Monthly' : 'Weekly'} Target</DialogTitle>
              <DialogDescription>
                 Assign targets for {selectedPeriod}
              </DialogDescription>
            </DialogHeader>
            
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Target For</Label>
                <div className="flex gap-4">
                  <div className="flex items-center space-x-2">
                    <input 
                      type="radio" 
                      id="r1" 
                      checked={formData.target_type === 'user'} 
                      onChange={() => setFormData(prev => ({ ...prev, target_type: 'user' }))} 
                    />
                    <Label htmlFor="r1">Individual</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <input 
                      type="radio" 
                      id="r2" 
                      checked={formData.target_type === 'team'} 
                      onChange={() => setFormData(prev => ({ ...prev, target_type: 'team' }))} 
                    />
                    <Label htmlFor="r2">Team</Label>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{formData.target_type === 'user' ? 'Sales Executive' : 'Sales Team'}</Label>
                  {formData.target_type === 'user' ? (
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
                  <Label className="text-emerald-600 font-semibold">Booking Count</Label>
                  <Input 
                    type="number" 
                    value={formData.booking_count_target} 
                    onChange={(e) => setFormData(prev => ({ ...prev, booking_count_target: parseInt(e.target.value) || 0 }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-emerald-600 font-semibold">Booking Value</Label>
                  <Input 
                    type="number" 
                    value={formData.booking_value_target} 
                    onChange={(e) => setFormData(prev => ({ ...prev, booking_value_target: parseInt(e.target.value) || 0 }))}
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
              <TableHead className="text-center">Bookings</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {targets.map(target => (
              <TableRow key={target.id}>
                <TableCell className="font-medium">
                    {target.group_id ? (
                        <Badge variant="secondary">Team: {groups.find(g => g.id === target.group_id)?.name || 'Unknown'}</Badge>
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
                   {target.booking_count_target}
                   {target.booking_value_target > 0 && <span className="text-xs text-slate-500 block">(${target.booking_value_target.toLocaleString()})</span>}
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