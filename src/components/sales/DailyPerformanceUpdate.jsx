import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Save, Calendar, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
import { toast } from 'sonner';

export default function DailyPerformanceUpdate({ user, projects = [] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [formData, setFormData] = useState({
    date: format(new Date(), 'yyyy-MM-dd'),
    project_id: 'all',
    walkins_count: '',
    meetings_count: '',
    followups_count: '',
    site_visits_count: '',
    bookings_count: '',
    booking_value: '',
    notes: ''
  });

  const queryClient = useQueryClient();

  const updateMutation = useMutation({
    mutationFn: async (data) => {
      // Create a daily record
      return base44.entities.DailySalesPerformance.create({
        user_email: user.email,
        date: data.date,
        project_id: data.project_id === 'all' ? null : data.project_id,
        walkins_count: parseInt(data.walkins_count) || 0,
        meetings_count: parseInt(data.meetings_count) || 0,
        followups_count: parseInt(data.followups_count) || 0,
        site_visits_count: parseInt(data.site_visits_count) || 0,
        bookings_count: parseInt(data.bookings_count) || 0,
        booking_value: parseFloat(data.booking_value) || 0,
        notes: data.notes
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['daily-sales-performance'] });
      setIsOpen(false);
      toast.success("Daily efforts updated successfully!");
      setFormData(prev => ({
        ...prev,
        walkins_count: '',
        meetings_count: '',
        followups_count: '',
        site_visits_count: '',
        bookings_count: '',
        booking_value: '',
        notes: ''
      }));
    },
    onError: () => {
      toast.error("Failed to update daily efforts");
    }
  });

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white shadow-md">
           <CheckCircle2 className="w-4 h-4 mr-2" />
           Update Daily Efforts
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Daily Performance Update</DialogTitle>
          <DialogDescription>
            Log your achievements and efforts for the day.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Date</Label>
              <Input 
                type="date" 
                value={formData.date} 
                onChange={(e) => setFormData(prev => ({ ...prev, date: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Project (Optional)</Label>
              <Select 
                value={formData.project_id} 
                onValueChange={(v) => setFormData(prev => ({ ...prev, project_id: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="All Projects" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">General / Multiple</SelectItem>
                  {projects.map(p => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-blue-600">Walk-ins</Label>
              <Input 
                type="number" 
                placeholder="0"
                value={formData.walkins_count} 
                onChange={(e) => setFormData(prev => ({ ...prev, walkins_count: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-purple-600">Meetings</Label>
              <Input 
                type="number" 
                placeholder="0"
                value={formData.meetings_count} 
                onChange={(e) => setFormData(prev => ({ ...prev, meetings_count: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-amber-600">Follow-ups</Label>
              <Input 
                type="number" 
                placeholder="0"
                value={formData.followups_count} 
                onChange={(e) => setFormData(prev => ({ ...prev, followups_count: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-indigo-600">Site Visits</Label>
              <Input 
                type="number" 
                placeholder="0"
                value={formData.site_visits_count} 
                onChange={(e) => setFormData(prev => ({ ...prev, site_visits_count: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 bg-emerald-50 p-3 rounded-lg border border-emerald-100">
            <div className="space-y-2">
              <Label className="text-emerald-700 font-semibold">Bookings (Count)</Label>
              <Input 
                type="number" 
                placeholder="0"
                className="border-emerald-200 focus-visible:ring-emerald-500"
                value={formData.bookings_count} 
                onChange={(e) => setFormData(prev => ({ ...prev, bookings_count: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-emerald-700 font-semibold">Value ($)</Label>
              <Input 
                type="number" 
                placeholder="0.00"
                className="border-emerald-200 focus-visible:ring-emerald-500"
                value={formData.booking_value} 
                onChange={(e) => setFormData(prev => ({ ...prev, booking_value: e.target.value }))}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Notes (Optional)</Label>
            <Textarea 
              placeholder="Any blockers or highlights?"
              value={formData.notes}
              onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
            />
          </div>
        </div>

        <DialogFooter>
          <Button onClick={() => updateMutation.mutate(formData)} disabled={updateMutation.isPending} className="w-full">
            {updateMutation.isPending ? 'Submitting...' : 'Submit Daily Report'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}