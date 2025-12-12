import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { Download, Loader2, FileSpreadsheet } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';

export default function InventoryDownloadDialog({ open, onOpenChange, leads, selectedLeads, currentUser }) {
  const [downloadType, setDownloadType] = useState('selected');
  const [fileFormat, setFileFormat] = useState('excel');
  const [autoAssign, setAutoAssign] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const queryClient = useQueryClient();

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const leadsToDownload = downloadType === 'selected' && selectedLeads.length > 0
        ? leads.filter(l => selectedLeads.includes(l.id))
        : leads;

      if (leadsToDownload.length === 0) {
        toast.error('No leads to download');
        setDownloading(false);
        return;
      }

      // Log download
      await base44.entities.InventoryDownloadLog.create({
        user_email: currentUser?.email,
        user_role: currentUser?.role,
        download_type: downloadType === 'selected' ? 'selected_rows' : 'full_table',
        format: fileFormat,
        lead_ids: leadsToDownload.map(l => l.id),
        row_count: leadsToDownload.length,
        auto_assigned: autoAssign,
        timestamp: new Date().toISOString(),
      });

      // Auto-assign if enabled
      if (autoAssign) {
        const assignmentDate = new Date().toISOString();
        
        await Promise.all(
          leadsToDownload.map(async (lead) => {
            // Update lead
            await base44.entities.InventoryLead.update(lead.id, {
              assigned_to: currentUser?.email,
              assigned_by: currentUser?.email,
              assigned_date: assignmentDate,
            });

            // Create assignment record
            await base44.entities.InventoryAssignment.create({
              lead_id: lead.id,
              assigned_to: currentUser?.email,
              assigned_by: currentUser?.email,
              assignment_type: 'auto_download',
              assignment_date: assignmentDate,
            });

            // Log activity
            await base44.entities.InventoryActivityLog.create({
              lead_id: lead.id,
              action: 'downloaded',
              actor_email: currentUser?.email,
              after_value: { auto_assigned: true },
              timestamp: assignmentDate,
            });
          })
        );

        queryClient.invalidateQueries({ queryKey: ['inventory-leads'] });
      }

      // Generate file
      if (fileFormat === 'excel' || fileFormat === 'csv') {
        const headers = ['Lead Name', 'Phone', 'Email', 'Company', 'Location', 'Bucket', 'Status', 'Assigned To', 'Priority'];
        const rows = leadsToDownload.map(l => [
          l.lead_name,
          l.phone,
          l.email || '',
          l.company || '',
          l.location || '',
          l.bucket,
          l.lead_status,
          l.assigned_to || 'Unassigned',
          l.priority
        ]);

        const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `inventory-leads-${format(new Date(), 'yyyy-MM-dd')}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      }

      toast.success(`Downloaded ${leadsToDownload.length} lead(s)${autoAssign ? ' and auto-assigned' : ''}`);
      onOpenChange(false);
    } catch (error) {
      console.error('Download error:', error);
      toast.error('Failed to download leads');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Download Leads</DialogTitle>
          <DialogDescription>
            Choose download options and track this export
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          <div className="space-y-3">
            <Label>Download Type</Label>
            <RadioGroup value={downloadType} onValueChange={setDownloadType}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="selected" id="selected" />
                <Label htmlFor="selected" className="font-normal cursor-pointer">
                  Selected Rows ({selectedLeads.length} leads)
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="all" id="all" />
                <Label htmlFor="all" className="font-normal cursor-pointer">
                  All Filtered Rows ({leads.length} leads)
                </Label>
              </div>
            </RadioGroup>
          </div>

          <div className="space-y-3">
            <Label>File Format</Label>
            <RadioGroup value={fileFormat} onValueChange={setFileFormat}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="excel" id="excel" />
                <Label htmlFor="excel" className="font-normal cursor-pointer">
                  Excel (.xlsx)
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="csv" id="csv" />
                <Label htmlFor="csv" className="font-normal cursor-pointer">
                  CSV
                </Label>
              </div>
            </RadioGroup>
          </div>

          <div className="flex items-center space-x-2 p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <Checkbox 
              id="auto-assign"
              checked={autoAssign}
              onCheckedChange={setAutoAssign}
            />
            <Label htmlFor="auto-assign" className="font-normal cursor-pointer text-sm">
              Auto-assign downloaded leads to me
            </Label>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
            <div className="text-sm text-amber-900">
              <strong>Note:</strong> This download will be logged with your user details, timestamp, and selected leads.
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleDownload} disabled={downloading || (downloadType === 'selected' && selectedLeads.length === 0)}>
            {downloading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Downloading...
              </>
            ) : (
              <>
                <Download className="w-4 h-4 mr-2" />
                Download
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}