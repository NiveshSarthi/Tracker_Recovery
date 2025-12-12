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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Upload, Loader2, FileSpreadsheet, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

export default function InventoryImportDialog({ open, onOpenChange, users }) {
  const [file, setFile] = useState(null);
  const [batchName, setBatchName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [step, setStep] = useState(1);

  const queryClient = useQueryClient();

  const handleFileChange = (e) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      if (!selectedFile.name.endsWith('.csv') && !selectedFile.name.endsWith('.xlsx')) {
        toast.error('Please upload a CSV or Excel file');
        return;
      }
      setFile(selectedFile);
      setBatchName(selectedFile.name.replace(/\.(csv|xlsx)$/, ''));
      setStep(2);
    }
  };

  const handleImport = async () => {
    if (!file || !batchName) {
      toast.error('Please select a file and provide a batch name');
      return;
    }

    setUploading(true);
    try {
      // Upload file
      const uploadRes = await base44.integrations.Core.UploadFile({ file });
      const fileUrl = uploadRes.file_url;

      // Extract data from file
      const extractRes = await base44.integrations.Core.ExtractDataFromUploadedFile({
        file_url: fileUrl,
        json_schema: {
          type: 'object',
          properties: {
            leads: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  lead_name: { type: 'string' },
                  phone: { type: 'string' },
                  email: { type: 'string' },
                  company: { type: 'string' },
                  location: { type: 'string' },
                  notes: { type: 'string' },
                  project_interested: { type: 'string' },
                  budget_range: { type: 'string' },
                  lead_source: { type: 'string' }
                },
                required: ['lead_name', 'phone']
              }
            }
          }
        }
      });

      if (extractRes.status === 'error') {
        toast.error('Failed to extract data: ' + extractRes.details);
        setUploading(false);
        return;
      }

      const leadsData = extractRes.output?.leads || [];
      if (leadsData.length === 0) {
        toast.error('No valid leads found in the file');
        setUploading(false);
        return;
      }

      // Create leads
      const batchId = `batch_${Date.now()}`;
      const user = await base44.auth.me();

      const leadsToCreate = leadsData.map(lead => ({
        ...lead,
        bucket: 'new',
        lead_status: 'new',
        import_batch_id: batchId,
        import_batch_name: batchName,
        import_date: new Date().toISOString(),
      }));

      await base44.entities.InventoryLead.bulkCreate(leadsToCreate);

      // Log activity
      await base44.entities.InventoryActivityLog.create({
        action: 'created',
        actor_email: user?.email,
        after_value: { batch_name: batchName, count: leadsToCreate.length },
        timestamp: new Date().toISOString(),
      });

      queryClient.invalidateQueries({ queryKey: ['inventory-leads'] });
      toast.success(`Successfully imported ${leadsToCreate.length} leads`);
      
      setStep(3);
      setTimeout(() => {
        onOpenChange(false);
        setStep(1);
        setFile(null);
        setBatchName('');
      }, 2000);
    } catch (error) {
      console.error('Import error:', error);
      toast.error('Failed to import leads');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Import Leads from CSV/Excel</DialogTitle>
          <DialogDescription>
            Upload a CSV or Excel file with lead data. Required columns: lead_name, phone
          </DialogDescription>
        </DialogHeader>

        {step === 1 && (
          <div className="py-6">
            <Label
              htmlFor="file-upload"
              className="flex flex-col items-center justify-center w-full h-48 px-4 transition bg-white border-2 border-dashed rounded-lg appearance-none cursor-pointer hover:border-indigo-400 border-slate-300"
            >
              <div className="flex flex-col items-center justify-center pt-5 pb-6">
                <Upload className="w-12 h-12 mb-3 text-slate-400" />
                <p className="mb-2 text-sm text-slate-600">
                  <span className="font-semibold">Click to upload</span> or drag and drop
                </p>
                <p className="text-xs text-slate-500">CSV or XLSX file</p>
              </div>
              <Input
                id="file-upload"
                type="file"
                accept=".csv,.xlsx"
                onChange={handleFileChange}
                className="hidden"
              />
            </Label>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 py-4">
            <div className="flex items-center gap-3 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <FileSpreadsheet className="w-8 h-8 text-blue-600" />
              <div className="flex-1">
                <div className="font-semibold text-slate-900">{file?.name}</div>
                <div className="text-sm text-slate-600">{(file?.size / 1024).toFixed(2)} KB</div>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Batch Name</Label>
              <Input
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                placeholder="e.g., December Leads 2024"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="py-8 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-100 mb-4">
              <CheckCircle2 className="w-8 h-8 text-emerald-600" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900 mb-2">Import Successful!</h3>
            <p className="text-slate-600">Leads have been imported and are ready to manage</p>
          </div>
        )}

        {step === 2 && (
          <DialogFooter>
            <Button variant="outline" onClick={() => setStep(1)} disabled={uploading}>
              Back
            </Button>
            <Button onClick={handleImport} disabled={uploading || !batchName}>
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Importing...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 mr-2" />
                  Import Leads
                </>
              )}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}