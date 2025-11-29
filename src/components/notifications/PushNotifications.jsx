import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Bell, BellRing, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { formatDistanceToNow } from 'date-fns';

export default function PushNotifications({ userEmail }) {
  const [hasPermission, setHasPermission] = useState(false);
  const [lastNotificationCount, setLastNotificationCount] = useState(0);

  const { data: notifications = [] } = useQuery({
    queryKey: ['push-notifications', userEmail],
    queryFn: () => base44.entities.Notification.filter(
      { user_email: userEmail, read: false },
      '-created_date',
      10
    ),
    refetchInterval: 30000, // Poll every 30 seconds
    enabled: !!userEmail,
  });

  // Request notification permission
  useEffect(() => {
    if ('Notification' in window) {
      if (Notification.permission === 'granted') {
        setHasPermission(true);
      }
    }
  }, []);

  // Show browser notification for new notifications
  useEffect(() => {
    if (hasPermission && notifications.length > lastNotificationCount && lastNotificationCount > 0) {
      const newNotification = notifications[0];
      if (newNotification) {
        new Notification(newNotification.title, {
          body: newNotification.message,
          icon: '/favicon.ico',
          tag: newNotification.id,
        });
      }
    }
    setLastNotificationCount(notifications.length);
  }, [notifications, hasPermission, lastNotificationCount]);

  const requestPermission = async () => {
    if ('Notification' in window) {
      const permission = await Notification.requestPermission();
      setHasPermission(permission === 'granted');
    }
  };

  const markAsRead = async (id) => {
    await base44.entities.Notification.update(id, { read: true });
  };

  const getNotificationIcon = (type) => {
    const icons = {
      task_assigned: '📋',
      status_changed: '🔄',
      comment_added: '💬',
      mentioned: '@',
      due_reminder: '⏰',
      blocked_alert: '🚫',
      review_requested: '👀',
    };
    return icons[type] || '🔔';
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          {notifications.length > 0 ? (
            <>
              <BellRing className="w-5 h-5 text-slate-600" />
              <Badge className="absolute -top-1 -right-1 w-5 h-5 p-0 flex items-center justify-center text-xs bg-red-500">
                {notifications.length > 9 ? '9+' : notifications.length}
              </Badge>
            </>
          ) : (
            <Bell className="w-5 h-5 text-slate-400" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="p-4 border-b border-slate-100">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Notifications</h3>
            {!hasPermission && 'Notification' in window && (
              <Button size="sm" variant="outline" onClick={requestPermission}>
                Enable
              </Button>
            )}
          </div>
        </div>
        
        <div className="max-h-80 overflow-auto">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              <Bell className="w-8 h-8 mx-auto mb-2 text-slate-300" />
              <p className="text-sm">No new notifications</p>
            </div>
          ) : (
            notifications.map((notif) => (
              <div
                key={notif.id}
                className="p-3 border-b border-slate-50 hover:bg-slate-50 relative group"
              >
                <div className="flex gap-3">
                  <span className="text-lg">{getNotificationIcon(notif.type)}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900">{notif.title}</p>
                    <p className="text-xs text-slate-500 truncate">{notif.message}</p>
                    <p className="text-xs text-slate-400 mt-1">
                      {formatDistanceToNow(new Date(notif.created_date + 'Z'), { addSuffix: true })}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="opacity-0 group-hover:opacity-100"
                    onClick={() => markAsRead(notif.id)}
                  >
                    <X className="w-3 h-3" />
                  </Button>
                </div>
                {notif.link && (
                  <Link
                    to={notif.link}
                    className="absolute inset-0"
                    onClick={() => markAsRead(notif.id)}
                  />
                )}
              </div>
            ))
          )}
        </div>

        <div className="p-2 border-t border-slate-100">
          <Link to={createPageUrl('Notifications')}>
            <Button variant="ghost" size="sm" className="w-full">
              View All Notifications
            </Button>
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}