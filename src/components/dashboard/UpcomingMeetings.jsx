import React from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { format, parseISO, isToday, isTomorrow } from 'date-fns';
import {
  Video,
  Calendar,
  Clock,
  Users,
  ArrowRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

export default function UpcomingMeetings({ meetings = [], users = [], currentUserEmail }) {
  const getInitials = (email) => {
    const u = users.find(usr => usr.email === email);
    if (u?.full_name) return u.full_name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
    return email?.slice(0, 2).toUpperCase() || '?';
  };

  const getDateLabel = (dateStr) => {
    const date = parseISO(dateStr);
    if (isToday(date)) return 'Today';
    if (isTomorrow(date)) return 'Tomorrow';
    return format(date, 'MMM d');
  };

  if (meetings.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
            <Video className="w-4 h-4 text-indigo-600" />
            Upcoming Meetings
          </h3>
        </div>
        <div className="text-center py-6 sm:py-8">
          <Video className="w-8 h-8 sm:w-10 sm:h-10 text-slate-200 dark:text-slate-600 mx-auto mb-3" />
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">No upcoming meetings</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
          <Video className="w-4 h-4 text-indigo-600" />
          Upcoming Meetings
        </h3>
        <Link to={createPageUrl('Meetings')}>
          <Button variant="ghost" size="sm" className="text-indigo-600">
            View All
            <ArrowRight className="w-4 h-4 ml-1" />
          </Button>
        </Link>
      </div>

      <div className="space-y-3">
        {meetings.slice(0, 5).map((meeting) => {
          const startDate = parseISO(meeting.start_date);
          const isHost = meeting.created_by === currentUserEmail;

          return (
            <Link 
              key={meeting.id}
              to={createPageUrl(`MeetingRoom?id=${meeting.id}`)}
              className="block p-3 rounded-lg bg-slate-50 dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-900 dark:text-white truncate text-sm">
                      {meeting.title}
                    </span>
                    {isHost && (
                      <Badge variant="secondary" className="text-[10px] py-0 px-1">Host</Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-3 mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {getDateLabel(meeting.start_date)}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {format(startDate, 'HH:mm')}
                    </span>
                  </div>
                </div>
                <div className="flex -space-x-1.5">
                  {(meeting.participants || []).slice(0, 3).map((email, i) => (
                    <Avatar key={i} className="w-6 h-6 border-2 border-white">
                      <AvatarFallback className="text-[10px] bg-indigo-100 text-indigo-600">
                        {getInitials(email)}
                      </AvatarFallback>
                    </Avatar>
                  ))}
                  {(meeting.participants || []).length > 3 && (
                    <div className="w-6 h-6 rounded-full bg-slate-200 border-2 border-white flex items-center justify-center text-[10px] text-slate-600">
                      +{meeting.participants.length - 3}
                    </div>
                  )}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}