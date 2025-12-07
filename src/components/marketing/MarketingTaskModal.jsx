import React, { useState, useEffect } from 'react';
import { 
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription 
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { 
  Upload, FileText, Film, Image as ImageIcon, Music, 
  History, CheckCircle, AlertCircle, Send, User, Activity,
  Link as LinkIcon
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { MarketingLogger } from '@/components/utils/marketingLogger';
import ActivityLog from './ActivityLog';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { format } from 'date-fns';

const STATUS_CONFIG = {
  editing: { label: 'Editing', next: 'review', color: 'bg-slate-100 text-slate-700' },
  review: { label: 'Internal Review', next: 'compliance', reject: 'revision', color: 'bg-blue-100 text-blue-700' },
  revision: { label: 'Revision Required', next: 'review', color: 'bg-orange-100 text-orange-700' },
  compliance: { label: 'Compliance Review', next: 'approved', reject: 'compliance_revision', color: 'bg-purple-100 text-purple-700' },
  compliance_revision: { label: 'Legal Fix Required', next: 'compliance', color: 'bg-red-100 text-red-700' },
  approved: { label: 'Publishing Queue', next: 'published', color: 'bg-yellow-100 text-yellow-800' },
  published: { label: 'Analytics Tracking', next: 'tracking', color: 'bg-emerald-100 text-emerald-700' },
  tracking: { label: 'Analytics Tracking', next: 'closed', color: 'bg-cyan-100 text-cyan-700' },
  closed: { label: 'Completed', color: 'bg-slate-200 text-slate-800' }
};

const PLATFORMS = ['YouTube', 'Instagram', 'TikTok', 'Facebook', 'LinkedIn', 'Twitter'];

export default function MarketingTaskModal({ isOpen, onClose, task, user }) {
  const queryClient = useQueryClient();
  const isEdit = !!task;
  
  const [formData, setFormData] = useState({
    campaign_name: '',
    task_type: 'video',
    description: '',
    status: 'editing',
    platforms: [],
    assignee_email: user?.email,
    reviewer_email: '',
    compliance_email: '',
    publisher_email: '',
    analytics_email: '',
    version: 1,
    due_date: '',
    files: { video: '', thumbnail: '', script: '', license: '' },
    metrics: { views: 0, likes: 0, ctr: 0 }
  });

  const [comment, setComment] = useState('');
  const [activeTab, setActiveTab] = useState('details');
  const [revisionDialogOpen, setRevisionDialogOpen] = useState(false);
  const [revisionComment, setRevisionComment] = useState('');
  const [pendingStatusChange, setPendingStatusChange] = useState(null);

  // Fetch Users for assignment
  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => base44.entities.Department.list(),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.entities.User.list(),
  });

  const filteredUsers = users.filter(u => {
    if (u.role === 'admin') return true;
    const userDept = departments.find(d => d.id === u.department_id);
    if (!userDept) return false;
    const deptName = userDept.name.toLowerCase();
    return deptName.includes('marketing') || deptName.includes('admin');
  });

  // Fetch Comments
  const { data: comments = [] } = useQuery({
    queryKey: ['comments', task?.id],
    queryFn: () => task ? base44.entities.Comment.filter({ task_id: task.id }, '-created_date') : [],
    enabled: !!task
  });

  // Fetch Related Task
  const { data: relatedTask } = useQuery({
    queryKey: ['related-project-task', task?.related_task_id],
    queryFn: async () => {
       if (!task?.related_task_id) return null;
       const res = await base44.entities.Task.filter({ id: task.related_task_id });
       return res[0];
    },
    enabled: !!task?.related_task_id
  });

  useEffect(() => {
    if (task) {
      setFormData({
        ...task,
        platforms: task.platforms || [],
        files: task.files || { video: '', thumbnail: '', script: '', license: '' },
        metrics: task.metrics || { views: 0, likes: 0, ctr: 0 }
      });
    }
  }, [task]);

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.MarketingTask.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries(['marketing-tasks']);
      toast.success('Task created successfully');
      onClose();
    }
  });

  const updateMutation = useMutation({
    mutationFn: (data) => base44.entities.MarketingTask.update(task.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['marketing-tasks']);
      toast.success('Task updated successfully');
      if (!comment) onClose(); // Keep open if commenting
    }
  });

  const commentMutation = useMutation({
    mutationFn: (content) => base44.entities.Comment.create({
      task_id: task.id,
      content,
      author_email: user.email,
      mentions: []
    }),
    onSuccess: () => {
      queryClient.invalidateQueries(['comments', task.id]);
      setComment('');
      toast.success('Comment added');
    }
  });

  const handleSave = async () => {
    if (isEdit) {
      // Calculate changes before mutating
      const changes = MarketingLogger.calculateChanges(task, formData, user);
      if (changes.length > 0) {
        await MarketingLogger.logChanges(task.id, changes, user);
      }
      updateMutation.mutate(formData);
    } else {
      createMutation.mutate(formData);
      // Create log will happen after ID is known ideally, but for create we can just rely on system default or handle in onSuccess if we had the ID return.
      // Simple creation doesn't need heavy logging in the modal context as the task doesn't exist yet.
    }
  };

  const handleRevisionRequest = (newStatus, actionType) => {
    setPendingStatusChange({ newStatus, actionType });
    setRevisionDialogOpen(true);
  };

  const confirmRevision = async () => {
    if (!revisionComment.trim()) {
      toast.error('Please add a comment explaining the revision');
      return;
    }

    const { newStatus, actionType } = pendingStatusChange;
    let updates = { ...formData, status: newStatus };
    
    // Version bump on revision
    if (newStatus.includes('revision') && !formData.status.includes('revision')) {
        updates.version = (formData.version || 1) + 1;
        toast.info(`Task returned for revision (Version bumped to V${updates.version})`);
    }
    
    // Log Status Change
    await MarketingLogger.log(task.id, 'status_changed', user, {
        field: 'status',
        oldValue: formData.status,
        newValue: newStatus
    });

    // Log Comment
    await commentMutation.mutateAsync(revisionComment);
    await MarketingLogger.log(task.id, 'commented', user, {
        newValue: revisionComment
    });

    // Update local state before mutation
    setFormData(updates);
    updateMutation.mutate(updates);
    
    // Reset and close
    setRevisionDialogOpen(false);
    setRevisionComment('');
    setPendingStatusChange(null);
    
    if (actionType !== 'update') {
        onClose();
    }
  };

  const handleStatusChange = async (newStatus, actionType = 'update') => {
    let updates = { ...formData, status: newStatus };
    
    // Log Status Change
    await MarketingLogger.log(task.id, 'status_changed', user, {
        field: 'status',
        oldValue: formData.status,
        newValue: newStatus
    });

    // Log Comment if present
    if (comment) {
         await commentMutation.mutateAsync(comment);
         await MarketingLogger.log(task.id, 'commented', user, {
             newValue: comment
         });
    }

    // Update local state before mutation
    setFormData(updates);
    updateMutation.mutate(updates);
    if (actionType !== 'update') {
        onClose();
    }
  };

  const handleFileChange = (type, url) => {
    setFormData(prev => ({
        ...prev,
        files: { ...prev.files, [type]: url }
    }));
  };

  // Permission Helpers - STRICT ROLE BASED LOCK
  const getActiveOwner = (currentStatus) => {
    switch(currentStatus) {
      case 'editing': return formData.assignee_email; // Editor
      case 'revision': return formData.assignee_email; // Editor
      case 'compliance_revision': return formData.assignee_email; // Editor
      case 'review': return formData.reviewer_email; // Lead
      case 'compliance': return formData.compliance_email; // Legal
      case 'approved': return formData.publisher_email; // Publisher
      case 'published': return formData.analytics_email; // Analyst
      case 'tracking': return formData.analytics_email; // Analyst
      default: return null;
    }
  };

  const activeOwner = getActiveOwner(formData.status);
  const isOwner = user.email === activeOwner;
  const isAdmin = user.role === 'admin';
  const canAction = isOwner || isAdmin;

  // Render Actions based on Status & Role
  const renderActions = () => {
    // Allow task creation freely
    if (!isEdit) return <Button onClick={handleSave}>Create Task</Button>;

    const status = formData.status;
    
    // Read-Only View for non-owners
    if (!canAction) {
      return (
        <div className="flex items-center gap-2 text-sm text-slate-500 italic">
           <User className="w-4 h-4" />
           <span>Waiting for {activeOwner ? activeOwner.split('@')[0] : 'assignment'}...</span>
        </div>
      );
    }

    // Actions for Active Owner / Admin
    if (status === 'editing' || status === 'revision' || status === 'compliance_revision') {
        return (
            <div className="flex gap-2">
               <Button variant="outline" onClick={handleSave}>Save Draft</Button>
               <Button onClick={() => handleStatusChange(status === 'compliance_revision' ? 'compliance' : 'review', 'submit')} className="bg-blue-600">
                  Submit for {status === 'compliance_revision' ? 'Compliance' : 'Review'}
               </Button>
            </div>
        );
    }

    if (status === 'review') {
        return (
            <div className="flex gap-2">
                <Button variant="destructive" onClick={() => handleRevisionRequest('revision', 'reject')}>Request Revision</Button>
                <Button className="bg-green-600" onClick={() => handleStatusChange('compliance', 'approve')}>Approve & Send to Compliance</Button>
            </div>
        );
    }

    if (status === 'compliance') {
        return (
             <div className="flex gap-2">
                <Button variant="destructive" onClick={() => handleRevisionRequest('compliance_revision', 'reject')}>Reject (Legal)</Button>
                <Button className="bg-green-600" onClick={() => handleStatusChange('approved', 'approve')}>Approve (Legal)</Button>
            </div>
        );
    }

    if (status === 'approved') {
         return <Button className="bg-emerald-600" onClick={() => handleStatusChange('published', 'approve')}>Publish Content</Button>;
    }
    
    if (status === 'published') {
         return <Button variant="outline" onClick={() => handleStatusChange('tracking', 'update')}>Start Tracking</Button>;
    }

    if (status === 'tracking') {
         return <Button variant="default" onClick={() => handleStatusChange('closed', 'update')}>Close Campaign</Button>;
    }

    return <Button variant="outline" disabled>Completed</Button>;
  };

  return (
    <>
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl h-[90vh] flex flex-col p-0 gap-0">
        <div className="p-6 pb-2 flex justify-between items-start">
           <div className="space-y-1">
            <DialogTitle className="text-xl">{isEdit ? 'Edit Task' : 'New Marketing Task'}</DialogTitle>
            <div className="flex items-center gap-2 flex-wrap">
                  <Badge className={STATUS_CONFIG[formData.status]?.color}>
                    {STATUS_CONFIG[formData.status]?.label || formData.status}
                  </Badge>
                  {isEdit && <Badge variant="outline">V{formData.version}</Badge>}
                  
                  {relatedTask && (
                    <Link 
                      to={createPageUrl(`TaskDetail?id=${relatedTask.id}`)}
                      target="_blank"
                      className="flex items-center gap-1 px-2 py-0.5 bg-slate-100 hover:bg-slate-200 rounded text-xs font-medium text-slate-600 transition-colors"
                    >
                      <LinkIcon className="w-3 h-3" />
                      Parent Task: {relatedTask.title}
                    </Link>
                  )}
              </div>
           </div>
        </div>
        
        <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
           {/* LEFT PANEL: FORM */}
           <ScrollArea className="flex-1 p-6 pt-2">
              <div className="space-y-6">
                 <div className="grid grid-cols-3 gap-4">
                    <div className="col-span-2 space-y-2">
                        <Label>Campaign Name</Label>
                        <Input 
                            value={formData.campaign_name} 
                            onChange={(e) => setFormData({...formData, campaign_name: e.target.value})}
                            placeholder="e.g. Summer Launch"
                            disabled={!canAction}
                        />
                    </div>
                    <div className="space-y-2">
                        <Label>Type</Label>
                        <Select 
                            value={formData.task_type} 
                            onValueChange={(v) => setFormData({...formData, task_type: v})}
                            disabled={!canAction}
                        >
                           <SelectTrigger><SelectValue placeholder="Type" /></SelectTrigger>
                           <SelectContent>
                              <SelectItem value="video">Video</SelectItem>
                              <SelectItem value="flyer">Flyer</SelectItem>
                              <SelectItem value="poster">Poster</SelectItem>
                              <SelectItem value="social_post">Social Post</SelectItem>
                              <SelectItem value="article">Article</SelectItem>
                              <SelectItem value="other">Other</SelectItem>
                           </SelectContent>
                        </Select>
                    </div>
                 </div>

                 <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label>Assignee (Editor)</Label>
                        <Select 
                            value={formData.assignee_email} 
                            onValueChange={(v) => setFormData({...formData, assignee_email: v})}
                            disabled={!canAction}
                        >
                           <SelectTrigger><SelectValue placeholder="Select Editor" /></SelectTrigger>
                           <SelectContent>
                              {filteredUsers.map(u => <SelectItem key={u.email} value={u.email}>{u.full_name || u.email}</SelectItem>)}
                           </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2">
                        <Label>Reviewer (Lead)</Label>
                        <Select 
                            value={formData.reviewer_email} 
                            onValueChange={(v) => setFormData({...formData, reviewer_email: v})}
                            disabled={!canAction}
                        >
                           <SelectTrigger><SelectValue placeholder="Select Reviewer" /></SelectTrigger>
                           <SelectContent>
                              {filteredUsers.map(u => <SelectItem key={u.email} value={u.email}>{u.full_name || u.email}</SelectItem>)}
                           </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2">
                       <Label>Compliance (Legal)</Label>
                       <Select 
                           value={formData.compliance_email} 
                           onValueChange={(v) => setFormData({...formData, compliance_email: v})}
                           disabled={!canAction}
                       >
                          <SelectTrigger><SelectValue placeholder="Select Compliance" /></SelectTrigger>
                          <SelectContent>
                             {filteredUsers.map(u => <SelectItem key={u.email} value={u.email}>{u.full_name || u.email}</SelectItem>)}
                          </SelectContent>
                       </Select>
                    </div>
                    <div className="space-y-2">
                       <Label>Publisher (Publishing)</Label>
                       <Select 
                           value={formData.publisher_email} 
                           onValueChange={(v) => setFormData({...formData, publisher_email: v})}
                           disabled={!canAction}
                       >
                          <SelectTrigger><SelectValue placeholder="Select Publisher" /></SelectTrigger>
                          <SelectContent>
                             {filteredUsers.map(u => <SelectItem key={u.email} value={u.email}>{u.full_name || u.email}</SelectItem>)}
                          </SelectContent>
                       </Select>
                    </div>
                    <div className="space-y-2">
                       <Label>Analytics (Performance)</Label>
                       <Select 
                           value={formData.analytics_email} 
                           onValueChange={(v) => setFormData({...formData, analytics_email: v})}
                           disabled={!canAction}
                       >
                          <SelectTrigger><SelectValue placeholder="Select Analyst" /></SelectTrigger>
                          <SelectContent>
                             {filteredUsers.map(u => <SelectItem key={u.email} value={u.email}>{u.full_name || u.email}</SelectItem>)}
                          </SelectContent>
                       </Select>
                    </div>
                  <div className="space-y-2">
                        <Label>Platforms</Label>
                        <div className={`flex flex-wrap gap-2 border rounded-md p-2 min-h-[40px] ${!canAction ? 'bg-slate-50' : ''}`}>
                           {PLATFORMS.map(p => (
                              <Badge 
                                key={p} 
                                variant={formData.platforms.includes(p) ? 'default' : 'outline'}
                                className={`cursor-pointer ${!canAction ? 'opacity-50 cursor-not-allowed hover:bg-transparent' : ''}`}
                                onClick={() => {
                                    if (!canAction) return;
                                    const newPlatforms = formData.platforms.includes(p) 
                                      ? formData.platforms.filter(plat => plat !== p)
                                      : [...formData.platforms, p];
                                    setFormData({...formData, platforms: newPlatforms});
                                }}
                              >
                                {p}
                              </Badge>
                           ))}
                        </div>
                    </div>
                  </div>
                
                <Separator />

                <div className="space-y-4">
                    <Label className="text-base">Project Assets</Label>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="border rounded-lg p-4 space-y-2 bg-slate-50">
                            <div className="flex items-center gap-2 text-sm font-medium">
                                <Film className="w-4 h-4" /> {formData.task_type === 'video' ? 'Video File' : 'Main Asset'}
                            </div>
                            <Input 
                                placeholder={formData.task_type === 'video' ? 'Paste video URL or ID' : 'Main file URL'} 
                                value={formData.files.video || ''} 
                                onChange={(e) => handleFileChange('video', e.target.value)}
                                disabled={!canAction}
                            />
                        </div>
                        <div className="border rounded-lg p-4 space-y-2 bg-slate-50">
                            <div className="flex items-center gap-2 text-sm font-medium">
                                <ImageIcon className="w-4 h-4" /> {formData.task_type === 'video' ? 'Thumbnail' : 'Preview / Proof'}
                            </div>
                            <Input 
                                placeholder="Image URL" 
                                value={formData.files.thumbnail || ''} 
                                onChange={(e) => handleFileChange('thumbnail', e.target.value)}
                                disabled={!canAction}
                            />
                        </div>
                        <div className="border rounded-lg p-4 space-y-2 bg-slate-50">
                            <div className="flex items-center gap-2 text-sm font-medium">
                                <FileText className="w-4 h-4" /> {formData.task_type === 'video' ? 'Script' : 'Content / Copy'}
                            </div>
                            <Input 
                                placeholder="Doc URL" 
                                value={formData.files.script || ''} 
                                onChange={(e) => handleFileChange('script', e.target.value)}
                                disabled={!canAction}
                            />
                        </div>
                        <div className="border rounded-lg p-4 space-y-2 bg-slate-50">
                            <div className="flex items-center gap-2 text-sm font-medium">
                                <Music className="w-4 h-4" /> {formData.task_type === 'video' ? 'License / Assets' : 'Raw Assets'}
                            </div>
                            <Input 
                                placeholder="Assets URL" 
                                value={formData.files.license || ''} 
                                onChange={(e) => handleFileChange('license', e.target.value)}
                                disabled={!canAction}
                            />
                        </div>
                    </div>
                </div>
                
                {formData.status === 'tracking' && (
                   <div className="bg-cyan-50 p-4 rounded-lg border border-cyan-100 space-y-3">
                       <Label className="text-cyan-800">Performance Metrics</Label>
                       <div className="grid grid-cols-3 gap-4">
                          <div>
                              <Label className="text-xs">Views</Label>
                              <Input 
                                  type="number" 
                                  value={formData.metrics.views} 
                                  onChange={(e) => setFormData({...formData, metrics: {...formData.metrics, views: parseInt(e.target.value)}})}
                                  disabled={!canAction}
                              />
                          </div>
                          <div>
                              <Label className="text-xs">Likes</Label>
                              <Input 
                                  type="number" 
                                  value={formData.metrics.likes} 
                                  onChange={(e) => setFormData({...formData, metrics: {...formData.metrics, likes: parseInt(e.target.value)}})}
                                  disabled={!canAction}
                              />
                          </div>
                           <div>
                              <Label className="text-xs">CTR (%)</Label>
                              <Input 
                                  type="number" 
                                  value={formData.metrics.ctr} 
                                  onChange={(e) => setFormData({...formData, metrics: {...formData.metrics, ctr: parseFloat(e.target.value)}})}
                                  disabled={!canAction}
                              />
                          </div>
                       </div>
                   </div>
                )}

              </div>
           </ScrollArea>

           {/* RIGHT PANEL: COMMENTS & HISTORY */}
           <div className="w-full md:w-[350px] border-l flex flex-col bg-slate-50/50">
              <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
                 <TabsList className="w-full rounded-none border-b bg-transparent p-0 h-10">
                    <TabsTrigger value="details" className="flex-1 rounded-none border-b-2 border-transparent data-[state=active]:border-indigo-600 data-[state=active]:bg-transparent">Description</TabsTrigger>
                    <TabsTrigger value="comments" className="flex-1 rounded-none border-b-2 border-transparent data-[state=active]:border-indigo-600 data-[state=active]:bg-transparent">Discussion</TabsTrigger>
                    <TabsTrigger value="activity" className="flex-1 rounded-none border-b-2 border-transparent data-[state=active]:border-indigo-600 data-[state=active]:bg-transparent">Activity Log</TabsTrigger>
                 </TabsList>

                 <TabsContent value="details" className="flex-1 p-0 !mt-0 h-full overflow-hidden flex flex-col data-[state=active]:flex">
                    <div className="flex-1 bg-white relative marketing-quill-fix">
                      <style>{`
                        .marketing-quill-fix .ql-toolbar button svg,
                        .marketing-quill-fix .ql-toolbar span svg {
                           width: 18px !important;
                           height: 18px !important;
                        }
                        .marketing-quill-fix .ql-container {
                           font-size: 14px;
                        }
                      `}</style>
                      <ReactQuill 
                        theme="snow"
                        value={formData.description}
                        onChange={(content) => setFormData({...formData, description: content})}
                        className="h-full border-none"
                        readOnly={!canAction}
                        modules={{
                          toolbar: canAction ? [
                            [{ 'header': [1, 2, false] }],
                            ['bold', 'italic', 'underline', 'strike'],
                            [{'list': 'ordered'}, {'list': 'bullet'}],
                            ['link', 'clean']
                          ] : false,
                        }}
                        placeholder={canAction ? "Write campaign brief, script, and details..." : "No description provided."}
                      />
                    </div>
                 </TabsContent>
                 
                 <TabsContent value="comments" className="flex-1 flex flex-col !mt-0 p-0 h-full overflow-hidden data-[state=active]:flex">
                    <ScrollArea className="flex-1 p-4">
                        <div className="space-y-4">
                            {comments.length === 0 ? (
                                <div className="text-center text-slate-400 py-8 text-sm">No comments yet</div>
                            ) : (
                                comments.map(c => (
                                    <div key={c.id} className="flex gap-3">
                                        <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-xs font-bold text-indigo-700 shrink-0">
                                            {c.author_email?.[0]?.toUpperCase()}
                                        </div>
                                        <div className="space-y-1">
                                            <div className="bg-white p-3 rounded-lg border shadow-sm text-sm">
                                                {c.content}
                                            </div>
                                            <div className="text-[10px] text-slate-400 pl-1">
                                                {c.author_email?.split('@')[0]} • {format(new Date(c.created_date), 'MMM d, h:mm a')}
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </ScrollArea>
                    <div className="p-3 border-t bg-white">
                        <div className="flex gap-2">
                            <Input 
                                placeholder="Type a comment..." 
                                value={comment}
                                onChange={(e) => setComment(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault();
                                        if (comment.trim()) commentMutation.mutate(comment);
                                    }
                                }}
                            />
                            <Button 
                                size="icon" 
                                onClick={() => {
                                    if (comment.trim()) commentMutation.mutate(comment);
                                }}
                                disabled={!comment.trim()}
                            >
                                <Send className="w-4 h-4" />
                            </Button>
                        </div>
                    </div>
                 </TabsContent>

                 <TabsContent value="activity" className="flex-1 !mt-0 p-0 h-full overflow-hidden flex flex-col data-[state=active]:flex">
                     {task && <ActivityLog taskId={task.id} user={user} />}
                 </TabsContent>
                 </Tabs>
           </div>
        </div>

        <DialogFooter className="p-4 border-t bg-slate-50">
           <div className="flex justify-between w-full items-center">
              <div className="text-xs text-slate-400">
                 {isEdit ? `Last updated ${format(new Date(task.updated_date), 'MMM d')}` : 'New Draft'}
              </div>
              <div className="flex gap-2">
                 {renderActions()}
              </div>
           </div>
        </DialogFooter>
        </DialogContent>
        </Dialog>

        {/* Revision Request Dialog */}
        <Dialog open={revisionDialogOpen} onOpenChange={setRevisionDialogOpen}>
        <DialogContent className="sm:max-w-md">
        <DialogHeader>
         <DialogTitle>Request Revision</DialogTitle>
         <DialogDescription>
           Please explain what needs to be revised. This comment will be visible to the editor.
         </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
         <div className="space-y-2">
           <Label>Revision Comment *</Label>
           <textarea
             className="w-full min-h-[120px] px-3 py-2 text-sm rounded-md border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
             placeholder="Describe what needs to be changed..."
             value={revisionComment}
             onChange={(e) => setRevisionComment(e.target.value)}
             autoFocus
           />
         </div>
        </div>
        <DialogFooter>
         <Button variant="outline" onClick={() => {
           setRevisionDialogOpen(false);
           setRevisionComment('');
           setPendingStatusChange(null);
         }}>
           Cancel
         </Button>
         <Button 
           variant="destructive" 
           onClick={confirmRevision}
           disabled={!revisionComment.trim()}
         >
           Send for Revision
         </Button>
        </DialogFooter>
        </DialogContent>
        </Dialog>
        </>
        );
        }