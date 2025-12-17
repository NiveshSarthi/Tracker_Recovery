import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { 
  Facebook, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle,
  XCircle,
  FileText,
  Zap
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';

export default function FacebookConnectionManager() {
  const [connectLoading, setConnectLoading] = useState(false);
  const queryClient = useQueryClient();

  const { data: pages = [], isLoading } = useQuery({
    queryKey: ['facebook-pages'],
    queryFn: () => base44.entities.FacebookPageConnection.list('-created_date'),
  });

  const connectMutation = useMutation({
    mutationFn: async () => {
      const response = await base44.functions.invoke('connectFacebookPage', {});
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['facebook-pages'] });
      toast.success(data.message || 'Facebook pages connected successfully');
    },
    onError: (error) => {
      console.error('Facebook connection error:', error);
      const errorData = error.response?.data;
      const needsAuth = errorData?.needsAuth;
      
      if (needsAuth || error.response?.status === 400) {
        toast.error('⚠️ Facebook Authorization Required', {
          description: 'Go to Dashboard → Settings → Integrations → Authorize Facebook first',
          duration: 6000,
        });
      } else {
        toast.error(errorData?.error || error.message || 'Failed to connect Facebook');
      }
    }
  });

  const syncMutation = useMutation({
    mutationFn: async () => {
      const response = await base44.functions.invoke('syncFacebookForms', {});
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['facebook-pages'] });
      const newForms = data.results?.reduce((sum, r) => sum + (r.new_forms || 0), 0) || 0;
      toast.success(newForms > 0 ? `Found ${newForms} new form(s)` : 'All forms are up to date');
    },
    onError: (error) => {
      toast.error(error.message || 'Sync failed');
    }
  });

  const handleConnect = async () => {
    setConnectLoading(true);
    try {
      await connectMutation.mutateAsync();
    } finally {
      setConnectLoading(false);
    }
  };

  const totalForms = pages.reduce((sum, page) => sum + (page.lead_forms?.length || 0), 0);
  const subscribedForms = pages.reduce((sum, page) => 
    sum + (page.lead_forms?.filter(f => f.subscribed).length || 0), 0
  );

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Facebook className="w-4 h-4 text-blue-600" />
          <span>FB Pages</span>
          {pages.length > 0 && (
            <Badge variant="secondary" className="text-xs">
              {pages.length}
            </Badge>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Facebook className="w-5 h-5 text-blue-600" />
            Facebook Page Connections
          </DialogTitle>
          <DialogDescription>
            Automatically capture leads from all forms on your Facebook pages
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Summary Cards */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <div className="text-2xl font-bold text-blue-900">{pages.length}</div>
              <div className="text-xs text-blue-700">Connected Pages</div>
            </div>
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <div className="text-2xl font-bold text-green-900">{totalForms}</div>
              <div className="text-xs text-green-700">Total Forms</div>
            </div>
            <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
              <div className="text-2xl font-bold text-purple-900">{subscribedForms}</div>
              <div className="text-xs text-purple-700">Active Webhooks</div>
            </div>
          </div>

          {/* Warning Banner */}
          <div className="bg-amber-50 border border-amber-300 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="space-y-2">
                <div className="font-semibold text-amber-900">⚠️ Authorization Required</div>
                <div className="text-xs text-amber-800 space-y-1">
                  <p>Before connecting, you must authorize Facebook in Settings:</p>
                  <ol className="list-decimal list-inside pl-2 space-y-0.5">
                    <li>Go to Dashboard sidebar → Settings</li>
                    <li>Click "Integrations" tab</li>
                    <li>Find Facebook → Click "Authorize"</li>
                    <li>Grant permissions when prompted</li>
                    <li>Return here and click "Connect Facebook"</li>
                  </ol>
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            <Button
              onClick={handleConnect}
              disabled={connectLoading || connectMutation.isPending}
              className="flex-1"
            >
              {connectLoading || connectMutation.isPending ? (
                <>
                  <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  Connecting...
                </>
              ) : (
                <>
                  <Facebook className="w-4 h-4 mr-2" />
                  {pages.length > 0 ? 'Re-Connect Pages' : 'Connect Facebook'}
                </>
              )}
            </Button>
            {pages.length > 0 && (
              <Button
                variant="outline"
                onClick={() => syncMutation.mutate()}
                disabled={syncMutation.isPending}
              >
                {syncMutation.isPending ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Sync Forms
                  </>
                )}
              </Button>
            )}
          </div>

          {/* Connected Pages List */}
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : pages.length === 0 ? (
            <div className="text-center py-8 bg-slate-50 rounded-lg border-2 border-dashed">
              <Facebook className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="font-semibold text-slate-900 mb-1">No Pages Connected</h3>
              <p className="text-sm text-slate-500 mb-4">
                Connect your Facebook page to automatically capture all leads
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {pages.map((page) => (
                <Card key={page.id} className="border-l-4 border-l-blue-500">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <CardTitle className="text-base flex items-center gap-2">
                          {page.page_name}
                          {page.status === 'active' ? (
                            <Badge className="bg-green-100 text-green-700 border-green-200">
                              <CheckCircle2 className="w-3 h-3 mr-1" />
                              Active
                            </Badge>
                          ) : (
                            <Badge variant="destructive">
                              <XCircle className="w-3 h-3 mr-1" />
                              {page.status}
                            </Badge>
                          )}
                        </CardTitle>
                        <CardDescription className="text-xs mt-1">
                          Page ID: {page.page_id}
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0 space-y-3">
                    {/* Stats */}
                    <div className="flex items-center gap-4 text-sm">
                      <div className="flex items-center gap-1">
                        <FileText className="w-4 h-4 text-blue-600" />
                        <span className="font-medium">{page.lead_forms?.length || 0}</span>
                        <span className="text-slate-500">forms</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Zap className="w-4 h-4 text-green-600" />
                        <span className="font-medium">
                          {page.lead_forms?.filter(f => f.subscribed).length || 0}
                        </span>
                        <span className="text-slate-500">subscribed</span>
                      </div>
                      {page.last_sync_date && (
                        <div className="text-xs text-slate-500">
                          Last sync: {formatDistanceToNow(new Date(page.last_sync_date), { addSuffix: true })}
                        </div>
                      )}
                    </div>

                    {/* Forms List */}
                    {page.lead_forms && page.lead_forms.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-slate-700">Lead Forms:</div>
                        {page.lead_forms.map((form, idx) => (
                          <div 
                            key={idx}
                            className="flex items-center justify-between text-xs p-2 bg-slate-50 rounded"
                          >
                            <span className="font-medium text-slate-700 truncate flex-1">
                              {form.form_name}
                            </span>
                            {form.subscribed ? (
                              <Badge variant="outline" className="text-[10px] bg-green-50 text-green-700 border-green-200">
                                <CheckCircle2 className="w-3 h-3 mr-0.5" />
                                Webhook Active
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-200">
                                <AlertCircle className="w-3 h-3 mr-0.5" />
                                Not Subscribed
                              </Badge>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Info Banner */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h4 className="font-semibold text-blue-900 mb-2 text-sm">✨ How It Works</h4>
            <ul className="text-xs text-blue-800 space-y-1">
              <li>• All lead forms on your pages are automatically detected</li>
              <li>• Each form is subscribed to your webhook</li>
              <li>• New forms are auto-discovered and connected (sync every 6-12 hours)</li>
              <li>• Leads appear instantly in your Lead Management dashboard</li>
            </ul>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}