import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { 
  Paperclip, MessageSquare, Youtube, Instagram, Facebook, Linkedin, Twitter, Clock, PlayCircle,
  Film, FileImage, Share2, FileText, File
} from 'lucide-react';
import { format } from 'date-fns';

const PLATFORM_ICONS = {
  'YouTube': <Youtube className="w-3 h-3" />,
  'Instagram': <Instagram className="w-3 h-3" />,
  'Facebook': <Facebook className="w-3 h-3" />,
  'LinkedIn': <Linkedin className="w-3 h-3" />,
  'Twitter': <Twitter className="w-3 h-3" />,
  'TikTok': <PlayCircle className="w-3 h-3" /> // Placeholder
};

const TYPE_ICONS = {
  video: <Film className="w-3 h-3" />,
  flyer: <FileImage className="w-3 h-3" />,
  poster: <FileImage className="w-3 h-3" />,
  social_post: <Share2 className="w-3 h-3" />,
  article: <FileText className="w-3 h-3" />,
  other: <File className="w-3 h-3" />
};

export default function MarketingTaskCard({ task, onClick }) {
  const getInitials = (email) => email?.split('@')[0].slice(0, 2).toUpperCase() || '??';

  return (
    <Card 
      className="hover:shadow-md transition-all cursor-pointer border-l-4"
      style={{ 
        borderLeftColor: 
          task.status.includes('revision') ? '#f97316' : 
          task.status === 'approved' ? '#eab308' :
          task.status === 'published' ? '#10b981' : 
          '#6366f1'
      }}
      onClick={onClick}
    >
      <CardContent className="p-3 space-y-3">
        <div className="flex justify-between items-start gap-2">
          <div className="space-y-1">
             <div className="flex items-center gap-1.5 text-xs text-slate-500 uppercase tracking-wider font-semibold">
                {TYPE_ICONS[task.task_type || 'video']}
                {task.task_type || 'Video'}
             </div>
             <h4 className="font-medium text-sm text-slate-900 line-clamp-2 leading-tight">
                {task.campaign_name}
             </h4>
          </div>
          <Badge variant="outline" className="text-[10px] h-5 px-1 shrink-0">
            V{task.version}
          </Badge>
        </div>

        <div className="flex flex-wrap gap-1">
          {task.platforms?.map(p => (
            <div key={p} className="bg-slate-100 p-1 rounded text-slate-600">
              {PLATFORM_ICONS[p] || <span className="text-[10px]">{p}</span>}
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-50">
          <div className="flex items-center gap-2 text-slate-400">
            {task.files && Object.values(task.files).some(f => f) && (
              <Paperclip className="w-3 h-3" />
            )}
            {/* Comments count would go here if available */}
          </div>

          <div className="flex items-center gap-2">
             {task.due_date && (
                <div className={`flex items-center gap-1 text-[10px] ${new Date(task.due_date) < new Date() ? 'text-red-500' : 'text-slate-400'}`}>
                   <Clock className="w-3 h-3" />
                   {format(new Date(task.due_date), 'MMM d')}
                </div>
             )}
             <Avatar className="w-5 h-5 text-[9px]">
                <AvatarFallback className="bg-indigo-100 text-indigo-700">
                  {getInitials(task.assignee_email)}
                </AvatarFallback>
             </Avatar>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}