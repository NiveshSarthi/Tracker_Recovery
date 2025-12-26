import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Clock, LogIn, LogOut, MapPin } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';

export default function TodayAttendanceWidget({ user }) {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [location, setLocation] = useState(null);
  const [locationStatus, setLocationStatus] = useState('loading'); // loading, granted, denied
  const queryClient = useQueryClient();

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLocation({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude
          });
          setLocationStatus('granted');
        },
        (error) => {
          console.log('Location error:', error);
          setLocationStatus('denied');
        }
      );
    } else {
      setLocationStatus('denied');
    }
  }, []);

  const today = format(new Date(), 'yyyy-MM-dd');

  const { data: attendance } = useQuery({
    queryKey: ['today-attendance', user?.email, today],
    queryFn: () => base44.entities.Attendance.filter({
      user_email: user?.email,
      date: today
    }),
    enabled: !!user?.email,
    refetchInterval: 30000
  });

  const { data: settings } = useQuery({
    queryKey: ['attendance-settings'],
    queryFn: () => base44.entities.AttendanceSettings.list(),
    select: (data) => data?.[0]
  });

  const todayRecord = attendance?.[0];
  const hasCheckedIn = !!todayRecord?.check_in_time;
  const hasCheckedOut = !!todayRecord?.check_out_time;

  const checkInMutation = useMutation({
    mutationFn: async () => {
      const checkInTime = format(new Date(), 'HH:mm:ss');
      
      if (todayRecord) {
        return await base44.entities.Attendance.update(todayRecord.id, {
          check_in_time: checkInTime,
          check_in_location: location
        });
      } else {
        return await base44.entities.Attendance.create({
          user_email: user.email,
          date: today,
          check_in_time: checkInTime,
          check_in_location: location,
          status: 'present'
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['today-attendance']);
      toast.success('Checked in successfully');
    }
  });

  const checkOutMutation = useMutation({
    mutationFn: async () => {
      const checkOutTime = format(new Date(), 'HH:mm:ss');
      return await base44.entities.Attendance.update(todayRecord.id, {
        check_out_time: checkOutTime,
        check_out_location: location
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['today-attendance']);
      toast.success('Checked out successfully');
    }
  });

  const isLate = () => {
    if (!hasCheckedIn || !settings?.check_in_time) return false;
    const [settingHours, settingMinutes] = settings.check_in_time.split(':');
    const [checkInHours, checkInMinutes] = todayRecord.check_in_time.split(':');
    const settingTime = parseInt(settingHours) * 60 + parseInt(settingMinutes);
    const checkInTimeMinutes = parseInt(checkInHours) * 60 + parseInt(checkInMinutes);
    return checkInTimeMinutes > settingTime;
  };

  const isEarly = () => {
    if (!hasCheckedOut || !settings?.check_out_time) return false;
    const [settingHours, settingMinutes] = settings.check_out_time.split(':');
    const [checkOutHours, checkOutMinutes] = todayRecord.check_out_time.split(':');
    const settingTime = parseInt(settingHours) * 60 + parseInt(settingMinutes);
    const checkOutTimeMinutes = parseInt(checkOutHours) * 60 + parseInt(checkOutMinutes);
    return checkOutTimeMinutes < settingTime;
  };

  const formatTime = (timeStr) => {
    if (!timeStr) return '';
    const [hours, minutes] = timeStr.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${displayHour.toString().padStart(2, '0')}:${minutes} ${ampm}`;
  };

  return (
    <Card className="shadow-lg">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Clock className="w-5 h-5 text-indigo-600" />
            Today's Attendance
          </CardTitle>
          {hasCheckedOut && (
            <Badge className="bg-green-100 text-green-700">
              Checked Out
            </Badge>
          )}
        </div>
        <p className="text-sm text-slate-500">Track your presence</p>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {/* Current Time Display */}
        <div className="bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl p-6 text-white text-center">
          <div className="text-sm opacity-90 mb-2">
            {format(currentTime, 'EEEE, MMMM dd, yyyy')}
          </div>
          <div className="text-5xl font-bold tracking-tight mb-1">
            {format(currentTime, 'hh:mm:ss')}
          </div>
          <div className="text-lg opacity-90">
            {format(currentTime, 'a')}
          </div>
        </div>

        {/* Check In/Out Times */}
        <div className="grid grid-cols-2 gap-3">
          <div className={`rounded-xl p-4 ${hasCheckedIn ? 'bg-green-50 border-2 border-green-200' : 'bg-slate-50'}`}>
            <div className="flex items-center gap-2 text-sm text-slate-600 mb-2">
              <LogIn className="w-4 h-4" />
              Check In
            </div>
            {hasCheckedIn ? (
              <>
                <div className="text-2xl font-bold text-slate-900">
                  {formatTime(todayRecord.check_in_time)}
                </div>
                {isLate() && (
                  <Badge className="mt-2 bg-red-100 text-red-700">
                    Late
                  </Badge>
                )}
              </>
            ) : (
              <div className="text-slate-400">--:-- --</div>
            )}
          </div>

          <div className={`rounded-xl p-4 ${hasCheckedOut ? 'bg-red-50 border-2 border-red-200' : 'bg-slate-50'}`}>
            <div className="flex items-center gap-2 text-sm text-slate-600 mb-2">
              <LogOut className="w-4 h-4" />
              Check Out
            </div>
            {hasCheckedOut ? (
              <>
                <div className="text-2xl font-bold text-slate-900">
                  {formatTime(todayRecord.check_out_time)}
                </div>
                {isEarly() && (
                  <Badge className="mt-2 bg-orange-100 text-orange-700">
                    Early
                  </Badge>
                )}
              </>
            ) : (
              <div className="text-slate-400">--:-- --</div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-3">
          <Button
            onClick={() => checkInMutation.mutate()}
            disabled={hasCheckedIn || checkInMutation.isPending}
            className="bg-slate-700 hover:bg-slate-800 text-white"
            size="lg"
          >
            <LogIn className="w-4 h-4 mr-2" />
            Check In
          </Button>
          <Button
            onClick={() => checkOutMutation.mutate()}
            disabled={!hasCheckedIn || hasCheckedOut || checkOutMutation.isPending}
            className="bg-slate-700 hover:bg-slate-800 text-white"
            size="lg"
          >
            <LogOut className="w-4 h-4 mr-2" />
            Check Out
          </Button>
        </div>

        {/* Location Info */}
        <div className="flex items-center gap-2 text-xs text-slate-500 pt-2 border-t">
          <MapPin className="w-3 h-3" />
          {locationStatus === 'granted' && location ? (
            <span className="text-green-600">Location tracked (±29m)</span>
          ) : locationStatus === 'denied' ? (
            <span className="text-amber-600">Location permission denied (optional)</span>
          ) : (
            <span className="text-slate-400">Loading location...</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}