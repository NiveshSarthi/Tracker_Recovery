import React from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Calendar, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';

export default function HolidaySetupWidget() {
  const queryClient = useQueryClient();

  const { data: settings } = useQuery({
    queryKey: ['attendance-settings'],
    queryFn: async () => {
      const result = await base44.entities.AttendanceSettings.list();
      return result[0] || null;
    },
  });

  const addHolidaysMutation = useMutation({
    mutationFn: async () => {
      const indianHolidays = [
        { date: '2026-01-26', name: 'Republic Day' },
        { date: '2026-03-14', name: 'Holi' },
        { date: '2026-04-01', name: 'Eid ul-Fitr' },
        { date: '2026-04-03', name: 'Good Friday' },
        { date: '2026-04-06', name: 'Mahavir Jayanti' },
        { date: '2026-05-05', name: 'Buddha Purnima' },
        { date: '2026-08-15', name: 'Independence Day' },
        { date: '2026-08-15', name: 'Janmashtami' },
        { date: '2026-10-02', name: 'Gandhi Jayanti' },
        { date: '2026-10-21', name: 'Dussehra' },
        { date: '2026-11-08', name: 'Diwali' },
        { date: '2026-11-27', name: 'Guru Nanak Jayanti' },
        { date: '2026-12-25', name: 'Christmas' }
      ];
      
      const existingHolidays = settings?.holidays || [];
      const existingDates = existingHolidays.map(h => h.date);
      const newHolidays = indianHolidays.filter(h => !existingDates.includes(h.date));
      
      const updatedHolidays = [...existingHolidays, ...newHolidays];
      
      if (settings) {
        return await base44.entities.AttendanceSettings.update(settings.id, {
          holidays: updatedHolidays
        });
      } else {
        return await base44.entities.AttendanceSettings.create({
          holidays: updatedHolidays
        });
      }
    },
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries(['attendance-settings']);
      toast.success('Indian holidays added successfully');
    },
    onError: (error) => {
      toast.error('Failed to add holidays: ' + error.message);
    }
  });

  const holidayCount = settings?.holidays?.length || 0;
  const hasHolidays2026 = settings?.holidays?.some(h => h.date?.startsWith('2026')) || false;

  return (
    <Card className="bg-gradient-to-br from-orange-50 to-amber-50 border-orange-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-orange-900">
          <Calendar className="w-5 h-5 text-orange-600" />
          National Holidays
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-2xl font-bold text-orange-900">{holidayCount}</p>
            <p className="text-xs text-orange-600">Holidays configured</p>
          </div>
          <Calendar className="w-10 h-10 text-orange-600 opacity-80" />
        </div>

        {!hasHolidays2026 && (
          <Button
            onClick={() => addHolidaysMutation.mutate()}
            disabled={addHolidaysMutation.isPending}
            className="w-full bg-orange-600 hover:bg-orange-700 text-white"
            size="sm"
          >
            <Plus className="w-4 h-4 mr-2" />
            {addHolidaysMutation.isPending ? 'Adding...' : 'Add Indian Holidays 2026'}
          </Button>
        )}

        <Link to={createPageUrl('AttendanceRules')}>
          <Button variant="outline" size="sm" className="w-full border-orange-300 text-orange-700 hover:bg-orange-100">
            Manage Holidays
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}