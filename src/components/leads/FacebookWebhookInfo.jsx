import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Facebook, Copy, Check, Webhook, Info } from 'lucide-react';
import { toast } from 'sonner';

export default function FacebookWebhookInfo() {
  const [copied, setCopied] = useState(false);
  const [customUrl, setCustomUrl] = useState('');
  
  const isPreview = window.location.hostname.includes('preview-sandbox');
  const currentUrl = `${window.location.origin}/api/functions/metaWebhook`;
  const webhookUrl = customUrl || currentUrl;
  
  const copyToClipboard = () => {
    navigator.clipboard.writeText(webhookUrl);
    setCopied(true);
    toast.success('Webhook URL copied!');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Facebook className="w-4 h-4 text-blue-600" />
          <span>FB Ads Setup</span>
          <Badge variant="secondary" className="text-xs">Active</Badge>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Facebook className="w-5 h-5 text-blue-600" />
            Facebook Ads Lead Integration
          </DialogTitle>
          <DialogDescription>
            Automatically capture leads from your Facebook & Instagram ads
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Status */}
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <Check className="w-5 h-5 text-green-600" />
              <span className="font-semibold text-green-900">Integration Active</span>
            </div>
            <p className="text-sm text-green-700">
              Your webhook is configured and ready to receive leads from Facebook Lead Ads
            </p>
          </div>

          {/* Preview Warning */}
          {isPreview && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
              <div className="flex items-start gap-2">
                <Info className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
                <div>
                  <h4 className="font-semibold text-amber-900 mb-1">Using Preview Mode</h4>
                  <p className="text-sm text-amber-800 mb-2">
                    The URL below is for preview only. For LeadsBridge integration, enter your production app URL:
                  </p>
                  <input
                    type="text"
                    placeholder="https://your-app.base44.app/api/functions/metaWebhook"
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Webhook URL */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Webhook className="w-4 h-4" />
              Webhook URL {isPreview && customUrl && <Badge variant="secondary" className="text-xs">Production URL</Badge>}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={webhookUrl}
                readOnly={!isPreview}
                onChange={(e) => !isPreview && setCustomUrl(e.target.value)}
                className="flex-1 px-3 py-2 bg-slate-50 border rounded-lg text-sm font-mono"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={copyToClipboard}
              >
                {copied ? (
                  <Check className="w-4 h-4 text-green-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </Button>
            </div>
          </div>

          {/* Instructions */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 space-y-3">
            <div className="flex items-start gap-2">
              <Info className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
              <div className="space-y-2">
                <h4 className="font-semibold text-blue-900">Setup Instructions</h4>
                <ol className="text-sm text-blue-800 space-y-2 list-decimal list-inside">
                  <li>Go to your Facebook Page Settings → Lead Ads Forms</li>
                  <li>Select the form you want to integrate</li>
                  <li>Click on "Manage Leads" → "Download or Integrate"</li>
                  <li>Choose "CRM Integration" → "Webhook"</li>
                  <li>Paste the webhook URL above</li>
                  <li>Verify token is: <code className="bg-blue-100 px-1 py-0.5 rounded">base44_meta_verify_token</code></li>
                  <li>Test the connection and save</li>
                </ol>
              </div>
            </div>
          </div>

          {/* What Happens */}
          <div className="space-y-2">
            <h4 className="font-semibold text-slate-900">What Happens Next?</h4>
            <ul className="text-sm text-slate-600 space-y-1.5">
              <li className="flex items-start gap-2">
                <span className="text-green-600 mt-1">✓</span>
                <span>Leads from Facebook & Instagram ads automatically appear here</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-green-600 mt-1">✓</span>
                <span>Duplicate leads are automatically filtered by phone number</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-green-600 mt-1">✓</span>
                <span>Lead source is tagged as "Facebook" or "Instagram"</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-green-600 mt-1">✓</span>
                <span>Campaign and Ad details are saved in lead notes</span>
              </li>
            </ul>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}