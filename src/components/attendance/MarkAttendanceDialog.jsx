import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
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
  { value: 'casual_leave', label: 'Casual Leave' },
  { value: 'holiday', label: 'Holiday' }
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

  // Fetch attendance settings for late calculation
  const { data: attendanceSettings } = useQuery({
    queryKey: ['attendance-settings'],
    queryFn: async () => {
      const result = await base44.entities.AttendanceSettings.list();
      return result[0] || null;
    },
  });

  useEffect(() => {
    if (selectedDate) {
      setFormData(prev => ({
        ...prev,
        date: format(selectedDate, 'yyyy-MM-dd'),
        user_email: isAdmin ? prev.user_email : currentUser?.email || ''
      }));
    }
  }, [selectedDate, currentUser, isAdmin]);

  const getLocation = () => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(null);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy
          });
        },
        () => {
          resolve(null);
        },
        { timeout: 5000, enableHighAccuracy: true }
      );
    });
  };

  const markAttendanceMutation = useMutation({
    mutationFn: async (data) => {
      // Fetch user data to populate user_name, department_id, role_id
      const users = await base44.entities.User.list();
      const userRecord = users.find(u => u.email === data.user_email);
      
      // Convert time strings to ISO timestamps
      const attendanceData = { 
        ...data,
        user_name: userRecord?.full_name || data.user_email,
        department_id: userRecord?.department_id || null,
        role_id: userRecord?.role_id || null
      };
      
      if (data.check_in_time && data.check_in_time.includes(':')) {
        const [hours, minutes] = data.check_in_time.split(':');
        const checkInDate = new Date(data.date);
        checkInDate.setHours(parseInt(hours), parseInt(minutes), 0, 0);
        attendanceData.check_in_time = checkInDate.toISOString();
        
        // Calculate is_late based on attendance settings
        if (attendanceSettings) {
          const workStartTime = attendanceSettings.work_start_time || '09:00';
          const lateThresholdMinutes = attendanceSettings.late_threshold_minutes || 1;
          
          const [startHours, startMinutes] = workStartTime.split(':');
          const workStartDate = new Date(data.date);
          workStartDate.setHours(parseInt(startHours), parseInt(startMinutes), 0, 0);
          
          // Add late threshold to work start time
          const lateThresholdDate = new Date(workStartDate.getTime() + lateThresholdMinutes * 60 * 1000);
          
          // Check if check-in time is after the late threshold
          attendanceData.is_late = checkInDate > lateThresholdDate;
        } else {
          attendanceData.is_late = false;
        }
        
        // Capture location if check-in time is provided
        const location = await getLocation();
        if (location) {
          attendanceData.location = location;
        }
      }
      
      if (data.check_out_time && data.check_out_time.includes(':')) {
        const [hours, minutes] = data.check_out_time.split(':');
        const checkOutDate = new Date(data.date);
        checkOutDate.setHours(parseInt(hours), parseInt(minutes), 0, 0);
        attendanceData.check_out_time = checkOutDate.toISOString();
      }

      // Calculate total hours if both times are provided
      if (attendanceData.check_in_time && attendanceData.check_out_time) {
        const checkIn = new Date(attendanceData.check_in_time);
        const checkOut = new Date(attendanceData.check_out_time);
        const diffMs = checkOut - checkIn;
        attendanceData.total_hours = Math.round((diffMs / (1000 * 60 * 60)) * 100) / 100;
      }

      const existing = await base44.entities.Attendance.filter({
        user_email: data.user_email,
        date: data.date
      });

      if (existing.length > 0) {
        return await base44.entities.Attendance.update(existing[0].id, {
          ...attendanceData,
          marked_by: currentUser?.email
        });
      } else {
        return await base44.entities.Attendance.create({
          ...attendanceData,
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
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md max-h-[90vh] overflow-y-auto">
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