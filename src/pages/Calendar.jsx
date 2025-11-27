import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  addDays, 
  addMonths, 
  subMonths,
  isSameMonth,
  isSameDay,
  isToday,
  parseISO
} from 'date-fns';
import { cn } from '@/lib/utils';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar as CalendarIcon
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

const priorityColors = {
  critical: 'bg-red-500',
  high: 'bg-orange-500',
  medium: 'bg-blue-500',
  low: 'bg-slate-400',
};

export default function Calendar() {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(null);
  const [user, setUser] = useState(null);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
      } catch (e) {}
    };
    fetchUser();
  }, []);

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['calendar-tasks'],
    queryFn: () => base44.entities.Task.list('-due_date', 500),
    enabled: !!user,
  });

  const myTasks = tasks.filter(t => t.assignee_email === user?.email && t.due_date);

  const getTasksForDate = (date) => {
    return myTasks.filter(task => {
      if (!task.due_date) return false;
      return isSameDay(parseISO(task.due_date), date);
    });
  };

  const renderHeader = () => {
    return (
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-2xl font-bold text-slate-900">
          {format(currentMonth, 'MMMM yyyy')}
        </h2>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button
            variant="outline"
            onClick={() => setCurrentMonth(new Date())}
          >
            Today
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>
    );
  };

  const renderDays = () => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return (
      <div className="grid grid-cols-7 mb-2">
        {days.map(day => (
          <div key={day} className="text-center py-2 text-sm font-medium text-slate-500">
            {day}
          </div>
        ))}
      </div>
    );
  };

  const renderCells = () => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart);
    const endDate = endOfWeek(monthEnd);

    const rows = [];
    let days = [];
    let day = startDate;

    while (day <= endDate) {
      for (let i = 0; i < 7; i++) {
        const currentDay = day;
        const dayTasks = getTasksForDate(currentDay);
        const isCurrentMonth = isSameMonth(currentDay, monthStart);
        const isSelected = selectedDate && isSameDay(currentDay, selectedDate);
        const isTodayDate = isToday(currentDay);

        days.push(
          <div
            key={currentDay.toString()}
            onClick={() => setSelectedDate(currentDay)}
            className={cn(
              "min-h-[100px] p-2 border-b border-r border-slate-100 cursor-pointer transition-colors",
              !isCurrentMonth && "bg-slate-50",
              isSelected && "bg-indigo-50",
              "hover:bg-slate-50"
            )}
          >
            <div className={cn(
              "w-7 h-7 flex items-center justify-center rounded-full text-sm font-medium mb-1",
              isTodayDate && "bg-indigo-600 text-white",
              !isTodayDate && isCurrentMonth && "text-slate-900",
              !isTodayDate && !isCurrentMonth && "text-slate-400"
            )}>
              {format(currentDay, 'd')}
            </div>
            
            <div className="space-y-1">
              {dayTasks.slice(0, 3).map((task) => (
                <Link 
                  key={task.id}
                  to={createPageUrl(`TaskDetail?id=${task.id}`)}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className={cn(
                    "text-xs p-1 rounded truncate flex items-center gap-1",
                    task.status === 'done' 
                      ? "bg-slate-100 text-slate-500 line-through" 
                      : "bg-white border border-slate-200 text-slate-700 hover:border-indigo-300"
                  )}>
                    <div className={cn(
                      "w-1.5 h-1.5 rounded-full flex-shrink-0",
                      priorityColors[task.priority]
                    )} />
                    <span className="truncate">{task.title}</span>
                  </div>
                </Link>
              ))}
              {dayTasks.length > 3 && (
                <div className="text-xs text-slate-400 pl-1">
                  +{dayTasks.length - 3} more
                </div>
              )}
            </div>
          </div>
        );
        day = addDays(day, 1);
      }
      rows.push(
        <div key={day.toString()} className="grid grid-cols-7">
          {days}
        </div>
      );
      days = [];
    }
    return <div className="border-t border-l border-slate-100 rounded-xl overflow-hidden bg-white">{rows}</div>;
  };

  if (isLoading) {
    return (
      <div className="p-6 lg:p-8 space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-[600px] w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Calendar</h1>
          <p className="text-slate-500 mt-1">View your tasks by due date</p>
        </div>
        <Link to={createPageUrl('NewTask')}>
          <Button className="bg-indigo-600 hover:bg-indigo-700">
            <Plus className="w-4 h-4 mr-2" />
            New Task
          </Button>
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        {renderHeader()}
        {renderDays()}
        {renderCells()}
      </div>

      {/* Selected Date Tasks */}
      {selectedDate && (
        <div className="mt-6 bg-white rounded-2xl border border-slate-200 p-6">
          <h3 className="font-semibold text-slate-900 mb-4">
            Tasks for {format(selectedDate, 'MMMM d, yyyy')}
          </h3>
          <div className="space-y-2">
            {getTasksForDate(selectedDate).map((task) => (
              <Link 
                key={task.id}
                to={createPageUrl(`TaskDetail?id=${task.id}`)}
                className="flex items-center gap-3 p-3 rounded-lg hover:bg-slate-50 border border-slate-100"
              >
                <div className={cn(
                  "w-2 h-2 rounded-full",
                  priorityColors[task.priority]
                )} />
                <span className={cn(
                  "flex-1 font-medium",
                  task.status === 'done' && "line-through text-slate-500"
                )}>
                  {task.title}
                </span>
                <Badge variant="outline" className="text-xs">
                  {task.status.replace('_', ' ')}
                </Badge>
              </Link>
            ))}
            {getTasksForDate(selectedDate).length === 0 && (
              <p className="text-slate-500 text-center py-8">No tasks due on this date</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}