import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation } from '@tanstack/react-query';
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
import { Upload, FileSpreadsheet, AlertCircle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { toast } from 'sonner';

export default function ImportLeadsWithBatch({ open, onOpenChange, onSuccess }) {
  const [batchName, setBatchName] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);

  const uploadMutation = useMutation({
    mutationFn: async ({ file, batchName }) => {
      // Upload file
      const formData = new FormData();
      formData.append('file', file);
      const uploadResult = await base44.integrations.Core.UploadFile({ file });
      const fileUrl = uploadResult.file_url;

      // Extract data with batch name
      const extractResult = await base44.integrations.Core.ExtractDataFromUploadedFile({
        file_url: fileUrl,
        json_schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            phone: { type: 'string' },
            email: { type: 'string' },
            source: { type: 'string' },
            status: { type: 'string' },
            priority: { type: 'string' },
            notes: { type: 'string' }
          }
        }
      });

      if (extractResult.status === 'error') {
        throw new Error(extractResult.details || 'Failed to extract data');
      }

      // Bulk create with batch name
      const leadsData = (Array.isArray(extractResult.output) ? extractResult.output : [extractResult.output]).map(lead => ({
        ...lead,
        import_batch: batchName,
        status: lead.status || 'New',
        priority: lead.priority || 'Medium'
      }));

      await base44.entities.Lead.bulkCreate(leadsData);
      return leadsData.length;
    },
    onSuccess: (count) => {
      toast.success(`${count} leads imported successfully with batch: ${batchName}`);
      onSuccess?.();
      onOpenChange(false);
      setBatchName('');
      setFile(null);
      setPreview([]);
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to import leads');
    }
  });

  const handleFileSelect = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setFile(selectedFile);
      // Preview file info
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target.result;
        const lines = text.split('\n').slice(0, 6); // Preview first 5 rows + header
        setPreview(lines);
      };
      reader.readAsText(selectedFile);
    }
  };

  const handleImport = () => {
    if (!batchName.trim()) {
      toast.error('Please enter a batch name');
      return;
    }
    if (!file) {
      toast.error('Please select a file');
      return;
    }
    uploadMutation.mutate({ file, batchName: batchName.trim() });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="w-5 h-5 text-indigo-600" />
            Import Leads with Batch Tag
          </DialogTitle>
          <DialogDescription>
            Upload a CSV file and assign a batch name to track this import
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>Batch Name *</Label>
            <Input
              placeholder="e.g., CP Campaign - December 2025"
              value={batchName}
              onChange={(e) => setBatchName(e.target.value)}
            />
            <p className="text-xs text-slate-500">
              This name will be tagged to all imported leads for easy filtering
            </p>
          </div>

          <div className="space-y-2">
            <Label>Upload CSV File *</Label>
            <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 hover:border-indigo-400 transition-colors">
              <input
                type="file"
                accept=".csv"
                onChange={handleFileSelect}
                className="hidden"
                id="csv-upload"
              />
              <label htmlFor="csv-upload" className="cursor-pointer flex flex-col items-center gap-2">
                <FileSpreadsheet className="w-12 h-12 text-slate-400" />
                <p className="text-sm font-medium text-slate-700">
                  {file ? file.name : 'Click to upload CSV'}
                </p>
                <p className="text-xs text-slate-500">CSV file with columns: name, phone, email, source, etc.</p>
              </label>
            </div>
          </div>

          {preview.length > 0 && (
            <div className="bg-slate-50 rounded-lg p-3 max-h-48 overflow-auto">
              <p className="text-xs font-medium text-slate-500 mb-2">Preview:</p>
              <pre className="text-xs font-mono text-slate-700 whitespace-pre-wrap">
                {preview.join('\n')}
              </pre>
            </div>
          )}

          <Alert className="bg-blue-50 border-blue-200">
            <AlertCircle className="h-4 w-4 text-blue-600" />
            <AlertDescription className="text-blue-900 text-sm">
              <strong>Required columns:</strong> name, phone. <strong>Optional:</strong> email, source, status, priority, notes
            </AlertDescription>
          </Alert>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleImport}
            disabled={!batchName.trim() || !file || uploadMutation.isPending}
            className="bg-indigo-600 hover:bg-indigo-700"
          >
            {uploadMutation.isPending ? 'Importing...' : 'Import Leads'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}