import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ArrowUpDown, Edit2, Save, X } from 'lucide-react';
import { toast } from 'sonner';

const COLUMNS = [
  { key: 'name', label: 'Name', width: 200, editable: true },
  { key: 'phone', label: 'Phone', width: 130, editable: true },
  { key: 'alternate_phone', label: 'Alt Phone', width: 130, editable: true },
  { key: 'email', label: 'Email', width: 200, editable: true },
  { key: 'domain', label: 'Domain', width: 200, editable: true },
  { key: 'city', label: 'City', width: 120, editable: true },
  { key: 'state', label: 'State', width: 120, editable: true },
  { key: 'pincode', label: 'Pincode', width: 100, editable: true },
  { key: 'category', label: 'Category', width: 150, editable: true },
  { key: 'rating', label: 'Rating', width: 80, editable: true },
  { key: 'website', label: 'Website', width: 180, editable: true },
  { key: 'status', label: 'Status', width: 120, editable: true, type: 'select' },
  { key: 'priority', label: 'Priority', width: 100, editable: true, type: 'select' },
  { key: 'assigned_to', label: 'Assigned To', width: 180, editable: true, type: 'user-select' },
  { key: 'notes', label: 'Notes', width: 200, editable: true },
];

export default function MasterDataSpreadsheet({
  data,
  selectedRows,
  onSelectionChange,
  isAdmin,
  isSalesHead,
  user,
  users
}) {
  const [editingCell, setEditingCell] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [hiddenColumns, setHiddenColumns] = useState([]);

  const queryClient = useQueryClient();

  const updateMutation = useMutation({
    mutationFn: async ({ id, field, value }) => {
      await base44.entities.MasterData.update(id, { [field]: value });
      
      // Log audit
      await base44.entities.MasterDataAuditLog.create({
        master_data_id: id,
        action: 'updated',
        actor_email: user?.email,
        actor_name: user?.full_name,
        field_changed: field,
        after_value: value,
        source: 'admin_update',
        timestamp: new Date().toISOString()
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['master-data']);
      toast.success('Updated successfully');
    }
  });

  const sortedData = useMemo(() => {
    if (!sortConfig.key) return data;

    return [...data].sort((a, b) => {
      const aVal = a[sortConfig.key] || '';
      const bVal = b[sortConfig.key] || '';
      
      if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [data, sortConfig]);

  const visibleColumns = COLUMNS.filter(col => !hiddenColumns.includes(col.key));

  const handleSort = (key) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const handleCellEdit = (rowId, field, currentValue) => {
    if (!isAdmin && !isSalesHead) return;
    setEditingCell({ rowId, field });
    setEditValue(currentValue || '');
  };

  const handleSaveEdit = async () => {
    if (!editingCell) return;
    
    const { rowId, field } = editingCell;
    await updateMutation.mutateAsync({ id: rowId, field, value: editValue });
    
    setEditingCell(null);
    setEditValue('');
  };

  const handleCancelEdit = () => {
    setEditingCell(null);
    setEditValue('');
  };

  const handleSelectAll = () => {
    if (selectedRows.length === sortedData.length) {
      onSelectionChange([]);
    } else {
      onSelectionChange(sortedData.map(d => d.id));
    }
  };

  const handleSelectRow = (id) => {
    if (selectedRows.includes(id)) {
      onSelectionChange(selectedRows.filter(r => r !== id));
    } else {
      onSelectionChange([...selectedRows, id]);
    }
  };

  const renderCell = (row, column) => {
    const isEditing = editingCell?.rowId === row.id && editingCell?.field === column.key;
    const value = row[column.key];

    if (isEditing) {
      if (column.type === 'select') {
        const options = column.key === 'status' 
          ? ['new', 'assigned', 'contacted', 'qualified', 'converted', 'closed', 'rejected']
          : ['low', 'medium', 'high', 'urgent'];
        
        return (
          <div className="flex items-center gap-1">
            <Select value={editValue} onValueChange={setEditValue}>
              <SelectTrigger className="h-7 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map(opt => (
                  <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="icon" className="h-7 w-7" onClick={handleSaveEdit}>
              <Save className="w-3 h-3" />
            </Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={handleCancelEdit}>
              <X className="w-3 h-3" />
            </Button>
          </div>
        );
      } else if (column.type === 'user-select') {
        return (
          <div className="flex items-center gap-1">
            <Select value={editValue} onValueChange={setEditValue}>
              <SelectTrigger className="h-7 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={null}>Unassigned</SelectItem>
                {users.map(u => (
                  <SelectItem key={u.email} value={u.email}>{u.full_name || u.email}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="icon" className="h-7 w-7" onClick={handleSaveEdit}>
              <Save className="w-3 h-3" />
            </Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={handleCancelEdit}>
              <X className="w-3 h-3" />
            </Button>
          </div>
        );
      } else {
        return (
          <div className="flex items-center gap-1">
            <Input
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              className="h-7 text-xs"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveEdit();
                if (e.key === 'Escape') handleCancelEdit();
              }}
            />
            <Button size="icon" className="h-7 w-7" onClick={handleSaveEdit}>
              <Save className="w-3 h-3" />
            </Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={handleCancelEdit}>
              <X className="w-3 h-3" />
            </Button>
          </div>
        );
      }
    }

    // Display mode
    if (column.key === 'status') {
      const colors = {
        new: 'bg-blue-100 text-blue-700',
        assigned: 'bg-purple-100 text-purple-700',
        contacted: 'bg-amber-100 text-amber-700',
        qualified: 'bg-emerald-100 text-emerald-700',
        converted: 'bg-green-100 text-green-700',
        closed: 'bg-slate-100 text-slate-700',
        rejected: 'bg-red-100 text-red-700'
      };
      return (
        <Badge className={colors[value] || 'bg-slate-100'}>
          {value || 'new'}
        </Badge>
      );
    }

    if (column.key === 'priority') {
      const colors = {
        low: 'bg-slate-100 text-slate-700',
        medium: 'bg-blue-100 text-blue-700',
        high: 'bg-orange-100 text-orange-700',
        urgent: 'bg-red-100 text-red-700'
      };
      return (
        <Badge className={colors[value] || 'bg-slate-100'}>
          {value || 'medium'}
        </Badge>
      );
    }

    return (
      <div
        className="truncate cursor-pointer hover:bg-slate-50 px-2 py-1 rounded"
        onDoubleClick={() => handleCellEdit(row.id, column.key, value)}
      >
        {value || '-'}
      </div>
    );
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              {(isAdmin || isSalesHead) && (
                <th className="px-4 py-3 text-left w-12">
                  <Checkbox
                    checked={selectedRows.length === sortedData.length && sortedData.length > 0}
                    onCheckedChange={handleSelectAll}
                  />
                </th>
              )}
              {visibleColumns.map(column => (
                <th
                  key={column.key}
                  className="px-4 py-3 text-left font-medium text-slate-700 cursor-pointer hover:bg-slate-100"
                  style={{ minWidth: column.width }}
                  onClick={() => handleSort(column.key)}
                >
                  <div className="flex items-center gap-2">
                    {column.label}
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sortedData.map((row) => (
              <tr key={row.id} className="hover:bg-slate-50">
                {(isAdmin || isSalesHead) && (
                  <td className="px-4 py-2">
                    <Checkbox
                      checked={selectedRows.includes(row.id)}
                      onCheckedChange={() => handleSelectRow(row.id)}
                    />
                  </td>
                )}
                {visibleColumns.map(column => (
                  <td
                    key={column.key}
                    className="px-4 py-2"
                    style={{ minWidth: column.width }}
                  >
                    {renderCell(row, column)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sortedData.length === 0 && (
        <div className="text-center py-12 text-slate-500">
          No data found
        </div>
      )}

      <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 text-sm text-slate-600">
        Showing {sortedData.length} records
        {selectedRows.length > 0 && ` • ${selectedRows.length} selected`}
      </div>
    </div>
  );
}