import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Trash2, 
  Edit2, 
  Plus, 
  Search, 
  RefreshCw, 
  Check, 
  X, 
  AlertTriangle,
  MoreHorizontal,
  Save
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';

export default function DataManager({ entityName }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingRecord, setEditingRecord] = useState(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [formData, setFormData] = useState({});
  
  const queryClient = useQueryClient();

  // 1. Fetch Data
  const { data: records = [], isLoading, isFetching, refetch } = useQuery({
    queryKey: ['admin-data', entityName],
    queryFn: () => base44.entities[entityName].list('-created_date', 1000),
  });

  // 2. Fetch Schema for editing
  const { data: schema } = useQuery({
    queryKey: ['schema', entityName],
    queryFn: () => base44.entities[entityName].schema(),
  });

  // 3. Mutations
  const deleteMutation = useMutation({
    mutationFn: async (ids) => {
      const promises = ids.map(id => base44.entities[entityName].delete(id));
      await Promise.all(promises);
    },
    onSuccess: () => {
      toast.success(`Deleted ${selectedIds.length} records`);
      setSelectedIds([]);
      setShowDeleteDialog(false);
      queryClient.invalidateQueries({ queryKey: ['admin-data', entityName] });
    },
    onError: (err) => {
      toast.error(`Failed to delete: ${err.message}`);
    }
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }) => {
      return await base44.entities[entityName].update(id, data);
    },
    onSuccess: () => {
      toast.success('Record updated successfully');
      setEditingRecord(null);
      queryClient.invalidateQueries({ queryKey: ['admin-data', entityName] });
    },
    onError: (err) => {
      toast.error(`Failed to update: ${err.message}`);
    }
  });

  // 4. Filtering
  const filteredRecords = useMemo(() => {
    if (!searchQuery) return records;
    const lowerQuery = searchQuery.toLowerCase();
    return records.filter(record => 
      Object.values(record).some(val => 
        String(val).toLowerCase().includes(lowerQuery)
      )
    );
  }, [records, searchQuery]);

  // 5. Handlers
  const handleSelectAll = (checked) => {
    if (checked) {
      setSelectedIds(filteredRecords.map(r => r.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectRow = (id, checked) => {
    if (checked) {
      setSelectedIds(prev => [...prev, id]);
    } else {
      setSelectedIds(prev => prev.filter(item => item !== id));
    }
  };

  const handleEdit = (record) => {
    // Prepare form data based on schema
    const initialData = {};
    if (schema && schema.properties) {
        Object.keys(schema.properties).forEach(key => {
            initialData[key] = record[key];
        });
    }
    setFormData(initialData);
    setEditingRecord(record);
  };

  const handleSave = () => {
    if (!editingRecord) return;
    
    // Process form data types
    const processedData = { ...formData };
    
    // Basic type conversion if needed (schema aware)
    if (schema && schema.properties) {
        Object.entries(schema.properties).forEach(([key, prop]) => {
             // Handle numeric types
             if (prop.type === 'number' || prop.type === 'integer') {
                 if (processedData[key] !== '' && processedData[key] !== null) {
                     processedData[key] = Number(processedData[key]);
                 }
             }
             // Handle JSON/Array fields that might be edited as strings
             if ((prop.type === 'object' || prop.type === 'array') && typeof processedData[key] === 'string') {
                 try {
                     processedData[key] = JSON.parse(processedData[key]);
                 } catch (e) {
                     // Keep as string if parse fails? Or set error?
                     // For now, let's assume valid JSON or fail at API level
                 }
             }
        });
    }

    updateMutation.mutate({ id: editingRecord.id, data: processedData });
  };

  // Columns based on schema + meta fields
  const columns = useMemo(() => {
    if (!records.length && !schema) return ['id', 'created_date'];
    
    const keys = new Set(['id']);
    // Add schema keys first for order
    if (schema?.properties) {
        Object.keys(schema.properties).forEach(k => keys.add(k));
    }
    // Add any extra keys found in first few records
    records.slice(0, 5).forEach(r => Object.keys(r).forEach(k => keys.add(k)));
    
    return Array.from(keys);
  }, [records, schema]);

  const formatValue = (value) => {
    if (value === null || value === undefined) return <span className="text-slate-300">-</span>;
    if (typeof value === 'boolean') return <Badge variant={value ? 'default' : 'secondary'}>{String(value)}</Badge>;
    if (typeof value === 'object') return <span className="text-slate-500 text-xs font-mono">{'{}'}</span>;
    if (String(value).length > 50) return <span title={String(value)}>{String(value).substring(0, 50)}...</span>;
    return String(value);
  };

  if (isLoading) {
    return <div className="p-8 text-center"><Skeleton className="h-96 w-full" /></div>;
  }

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Toolbar */}
      <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row justify-between gap-4 items-center bg-white sticky top-0 z-10">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input 
              placeholder={`Search ${entityName}...`} 
              className="pl-9"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
          <Button variant="outline" size="icon" onClick={() => refetch()} title="Refresh">
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
          </Button>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2 animate-in fade-in slide-in-from-right-5">
              <span className="text-sm text-slate-500 font-medium">{selectedIds.length} selected</span>
              <Button variant="destructive" size="sm" onClick={() => setShowDeleteDialog(true)}>
                <Trash2 className="w-4 h-4 mr-2" />
                Delete Selected
              </Button>
            </div>
          )}
          <div className="h-6 w-px bg-slate-200 mx-1 hidden sm:block" />
          <Badge variant="outline" className="ml-1">
            {records.length} Records
          </Badge>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 bg-slate-50 z-10 shadow-sm">
            <TableRow>
              <TableHead className="w-[40px] bg-slate-50">
                <Checkbox 
                  checked={filteredRecords.length > 0 && selectedIds.length === filteredRecords.length}
                  onCheckedChange={handleSelectAll}
                />
              </TableHead>
              <TableHead className="w-[80px] bg-slate-50">Actions</TableHead>
              {columns.slice(0, 8).map(col => ( // Limit columns for performance
                <TableHead key={col} className="whitespace-nowrap bg-slate-50 font-semibold text-slate-600">
                  {col}
                </TableHead>
              ))}
              {columns.length > 8 && <TableHead className="bg-slate-50">...</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRecords.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length + 3} className="text-center py-16 text-slate-500">
                  No records found
                </TableCell>
              </TableRow>
            ) : (
              filteredRecords.map((record) => (
                <TableRow key={record.id} className="group hover:bg-slate-50">
                  <TableCell>
                    <Checkbox 
                      checked={selectedIds.includes(record.id)}
                      onCheckedChange={(checked) => handleSelectRow(record.id, checked)}
                    />
                  </TableCell>
                  <TableCell>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => handleEdit(record)}
                    >
                      <Edit2 className="w-4 h-4 text-slate-500 hover:text-indigo-600" />
                    </Button>
                  </TableCell>
                  {columns.slice(0, 8).map(col => (
                    <TableCell key={col} className="whitespace-nowrap max-w-[200px] truncate text-sm text-slate-600">
                      {formatValue(record[col])}
                    </TableCell>
                  ))}
                  {columns.length > 8 && <TableCell className="text-slate-400">...</TableCell>}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Edit Dialog */}
      <Dialog open={!!editingRecord} onOpenChange={(open) => !open && setEditingRecord(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Edit {entityName}</DialogTitle>
            <DialogDescription>ID: {editingRecord?.id}</DialogDescription>
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto py-4 pr-2">
            <div className="grid gap-4">
               {schema?.properties && Object.entries(schema.properties).map(([key, prop]) => (
                   <div key={key} className="grid gap-2">
                       <Label htmlFor={key} className="capitalize">{key.replace(/_/g, ' ')}</Label>
                       {prop.type === 'boolean' ? (
                            <div className="flex items-center space-x-2">
                                <Checkbox 
                                    id={key} 
                                    checked={!!formData[key]}
                                    onCheckedChange={(checked) => setFormData(prev => ({ ...prev, [key]: checked }))}
                                />
                                <span className="text-sm text-slate-500">{formData[key] ? 'True' : 'False'}</span>
                            </div>
                       ) : prop.type === 'object' || prop.type === 'array' ? (
                           <Textarea 
                                id={key}
                                className="font-mono text-xs"
                                value={typeof formData[key] === 'string' ? formData[key] : JSON.stringify(formData[key], null, 2)}
                                onChange={e => setFormData(prev => ({ ...prev, [key]: e.target.value }))}
                                rows={4}
                           />
                       ) : prop.enum ? (
                            <select 
                                className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                value={formData[key] || ''}
                                onChange={e => setFormData(prev => ({ ...prev, [key]: e.target.value }))}
                            >
                                <option value="">Select...</option>
                                {prop.enum.map(opt => (
                                    <option key={opt} value={opt}>{opt}</option>
                                ))}
                            </select>
                       ) : (
                           <Input 
                                id={key}
                                type={prop.type === 'number' || prop.type === 'integer' ? 'number' : 'text'}
                                value={formData[key] || ''}
                                onChange={e => setFormData(prev => ({ ...prev, [key]: e.target.value }))}
                           />
                       )}
                       {prop.description && <p className="text-[10px] text-slate-400">{prop.description}</p>}
                   </div>
               ))}
               {!schema && <p className="text-yellow-600 text-sm">Schema not available. Editing disabled for safety.</p>}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingRecord(null)}>Cancel</Button>
            <Button onClick={handleSave} disabled={updateMutation.isPending || !schema}>
              {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Alert */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-red-600 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              Delete Records?
            </AlertDialogTitle>
            <AlertDialogDescription>
              You are about to delete <span className="font-bold text-slate-900">{selectedIds.length}</span> records from {entityName}.
              <br/><br/>
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => deleteMutation.mutate(selectedIds)}
              className="bg-red-600 hover:bg-red-700"
            >
              {deleteMutation.isPending ? 'Deleting...' : 'Yes, Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}