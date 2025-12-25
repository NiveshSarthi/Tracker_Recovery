import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

const statusOptions = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'half_day', label: 'Half Day' },
  { value: 'leave', label: 'Leave' },
  { value: 'work_from_home', label: 'Work From Home' },
  { value: 'sick_leave', label: 'Sick Leave' },
  { value: 'casual_leave', label: 'Casual Leave' }
];

export default function MarkAttendanceDialog({ isOpen, onClose, selectedDate, currentUser, isAdmin, allUsers }) {
  const [formData, setFormData] = useState({
    user_email: currentUser?.email || '',
    date: selectedDate ? format(selectedDate, 'yyyy-MM-dd') : '',
    status: 'present',
    check_in_time: '',
    check_out_time: '',
    notes: ''
  });

  const queryClient = useQueryClient();

  useEffect(() => {
    if (selectedDate) {
      setFormData(prev => ({
        ...prev,
        date: format(selectedDate, 'yyyy-MM-dd'),
        user_email: isAdmin ? prev.user_email : currentUser?.email || ''
      }));
    }
  }, [selectedDate, currentUser, isAdmin]);

  const markAttendanceMutation = useMutation({
    mutationFn: async (data) => {
      const existing = await base44.entities.Attendance.filter({
        user_email: data.user_email,
        date: data.date
      });

      if (existing.length > 0) {
        return await base44.entities.Attendance.update(existing[0].id, {
          ...data,
          marked_by: currentUser?.email
        });
      } else {
        return await base44.entities.Attendance.create({
          ...data,
          marked_by: currentUser?.email
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      toast.success('Attendance marked successfully');
      onClose();
      setFormData({
        user_email: currentUser?.email || '',
        date: '',
        status: 'present',
        check_in_time: '',
        check_out_time: '',
        notes: ''
      });
    },
    onError: (error) => {
      toast.error('Failed to mark attendance: ' + error.message);
    }
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    markAttendanceMutation.mutate(formData);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Mark Attendance</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isAdmin && (
            <div>
              <Label>User</Label>
              <Select
                value={formData.user_email}
                onValueChange={(value) => setFormData({ ...formData, user_email: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select user" />
                </SelectTrigger>
                <SelectContent>
                  {allUsers.map(user => (
                    <SelectItem key={user.email} value={user.email}>
                      {user.full_name || user.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div>
            <Label>Date</Label>
            <Input
              type="date"
              value={formData.date}
              onChange={(e) => setFormData({ ...formData, date: e.target.value })}
              required
            />
          </div>

          <div>
            <Label>Status</Label>
            <Select
              value={formData.status}
              onValueChange={(value) => setFormData({ ...formData, status: value })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {statusOptions.map(option => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Check In</Label>
              <Input
                type="time"
                value={formData.check_in_time}
                onChange={(e) => setFormData({ ...formData, check_in_time: e.target.value })}
              />
            </div>
            <div>
              <Label>Check Out</Label>
              <Input
                type="time"
                value={formData.check_out_time}
                onChange={(e) => setFormData({ ...formData, check_out_time: e.target.value })}
              />
            </div>
          </div>

          <div>
            <Label>Notes</Label>
            <Textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Add any notes..."
              rows={3}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={markAttendanceMutation.isPending}>
              {markAttendanceMutation.isPending ? 'Saving...' : 'Save Attendance'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}