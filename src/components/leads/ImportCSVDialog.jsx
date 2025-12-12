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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Upload, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

export default function ImportCSVDialog({ open, onOpenChange, onSuccess }) {
  const [file, setFile] = useState(null);
  const [batchName, setBatchName] = useState('');
  const [duplicateAction, setDuplicateAction] = useState('skip');
  const [preview, setPreview] = useState(null);
  const queryClient = useQueryClient();

  const importMutation = useMutation({
    mutationFn: async ({ rows, batchName, duplicateAction }) => {
      // Normalize phone numbers to E.164
      const normalizePhone = (phone) => {
        if (!phone) return '';
        const cleaned = phone.replace(/\D/g, '');
        if (cleaned.length === 10) return `+1${cleaned}`;
        if (cleaned.length === 11 && cleaned[0] === '1') return `+${cleaned}`;
        return phone;
      };

      // Auto-fill coordinates
      const processRow = (row) => {
        const processed = { ...row };
        
        // Normalize phone
        if (row.Phone_1) {
          processed.Phone_Standard_format = normalizePhone(row.Phone_1);
        }
        
        // Auto-fill coordinates
        if (row.Latitude && row.Longitude) {
          processed.Coordinates = `${row.Latitude},${row.Longitude}`;
        }
        
        // Normalize website
        if (row.Website && !row.Website.startsWith('http')) {
          processed.Website = `https://${row.Website}`;
        }
        
        // Extract domain
        if (row.Website) {
          try {
            const url = new URL(processed.Website);
            processed.Domain = url.hostname;
          } catch (e) {
            // Invalid URL
          }
        }
        
        processed.import_batch_name = batchName;
        return processed;
      };

      // Check for duplicates
      const existingLeads = await base44.entities.Lead.list('-created_date', 10000);
      const results = { imported: 0, skipped: 0, updated: 0 };

      for (const row of rows) {
        const processed = processRow(row);
        
        // Find duplicate by Phone_Standard_format, Domain, or Place_ID
        const duplicate = existingLeads.find(lead => 
          (processed.Phone_Standard_format && lead.Phone_Standard_format === processed.Phone_Standard_format) ||
          (processed.Domain && lead.Domain === processed.Domain) ||
          (processed.Place_ID && lead.Place_ID === processed.Place_ID)
        );

        if (duplicate) {
          if (duplicateAction === 'skip') {
            results.skipped++;
            continue;
          } else if (duplicateAction === 'overwrite') {
            await base44.entities.Lead.update(duplicate.id, processed);
            results.updated++;
          } else {
            // Create duplicate
            await base44.entities.Lead.create(processed);
            results.imported++;
          }
        } else {
          await base44.entities.Lead.create(processed);
          results.imported++;
        }
      }

      return results;
    },
    onSuccess: (results) => {
      queryClient.invalidateQueries({ queryKey: ['leads-spreadsheet'] });
      toast.success(`Imported: ${results.imported}, Updated: ${results.updated}, Skipped: ${results.skipped}`);
      onSuccess?.();
      onOpenChange(false);
      resetForm();
    },
    onError: (error) => {
      toast.error('Import failed: ' + error.message);
    }
  });

  const handleFileChange = (e) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    
    // Parse CSV for preview
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result;
      const lines = text.split('\n');
      const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
      const rows = lines.slice(1, 6).map(line => {
        const values = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
        const obj = {};
        headers.forEach((header, i) => {
          obj[header] = values[i];
        });
        return obj;
      }).filter(row => Object.values(row).some(v => v));
      
      setPreview({ headers, rows, total: lines.length - 1 });
    };
    reader.readAsText(selectedFile);
  };

  const handleImport = () => {
    if (!file) {
      toast.error('Please select a file');
      return;
    }
    if (!batchName) {
      toast.error('Please enter a batch name');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result;
      const lines = text.split('\n');
      const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
      const rows = lines.slice(1).map(line => {
        const values = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
        const obj = {};
        headers.forEach((header, i) => {
          obj[header] = values[i];
        });
        return obj;
      }).filter(row => Object.values(row).some(v => v));

      importMutation.mutate({ rows, batchName, duplicateAction });
    };
    reader.readAsText(file);
  };

  const resetForm = () => {
    setFile(null);
    setBatchName('');
    setDuplicateAction('skip');
    setPreview(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="w-5 h-5 text-indigo-600" />
            Import CSV File
          </DialogTitle>
          <DialogDescription>
            Import client data from CSV file with batch naming and duplicate detection
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Batch Name */}
          <div className="space-y-2">
            <Label>Batch Name *</Label>
            <Input
              placeholder="e.g., Jan 2024 Import, Google Leads Batch 1"
              value={batchName}
              onChange={(e) => setBatchName(e.target.value)}
            />
            <p className="text-xs text-slate-500">This will be tagged on all imported rows</p>
          </div>

          {/* Duplicate Action */}
          <div className="space-y-2">
            <Label>Duplicate Handling</Label>
            <Select value={duplicateAction} onValueChange={setDuplicateAction}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="skip">Skip duplicates</SelectItem>
                <SelectItem value="overwrite">Overwrite existing</SelectItem>
                <SelectItem value="create">Create duplicate entry</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-slate-500">
              Duplicates detected by Phone, Domain, or Place_ID
            </p>
          </div>

          {/* File Upload */}
          <div className="space-y-2">
            <Label>CSV File *</Label>
            <div className="border-2 border-dashed border-slate-200 rounded-lg p-6 text-center">
              <input
                type="file"
                accept=".csv"
                onChange={handleFileChange}
                className="hidden"
                id="csv-upload"
              />
              <label htmlFor="csv-upload" className="cursor-pointer">
                <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm text-slate-600">
                  {file ? file.name : 'Click to select CSV file'}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Must contain headers matching the schema
                </p>
              </label>
            </div>
          </div>

          {/* Preview */}
          {preview && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <p className="text-sm font-medium">Preview: {preview.total} rows found</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-3 max-h-48 overflow-auto">
                <p className="text-xs font-mono text-slate-600">
                  Columns: {preview.headers.join(', ')}
                </p>
                <div className="mt-2 space-y-1">
                  {preview.rows.map((row, i) => (
                    <div key={i} className="text-xs text-slate-500">
                      Row {i + 1}: {row.Name || row.name || 'N/A'} - {row.Phone_1 || row.phone || 'N/A'}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleImport}
            disabled={!file || !batchName || importMutation.isPending}
            className="bg-indigo-600 hover:bg-indigo-700"
          >
            {importMutation.isPending ? 'Importing...' : 'Import'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}