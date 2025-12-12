import React, { useState, useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Plus, Download, Upload, Trash2, Grid3x3 } from 'lucide-react';
import { toast } from 'sonner';

const INITIAL_ROWS = 100;
const INITIAL_COLS = 26; // A-Z

export default function SpreadsheetPage() {
  const [data, setData] = useState(() => 
    Array(INITIAL_ROWS).fill(null).map(() => Array(INITIAL_COLS).fill(''))
  );
  const [selectedCell, setSelectedCell] = useState(null);
  const [selectedRange, setSelectedRange] = useState(null);
  const [editingCell, setEditingCell] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [copiedData, setCopiedData] = useState(null);
  const inputRef = useRef(null);

  const getColumnLabel = (index) => {
    let label = '';
    let num = index;
    while (num >= 0) {
      label = String.fromCharCode(65 + (num % 26)) + label;
      num = Math.floor(num / 26) - 1;
    }
    return label;
  };

  const handleCellClick = (row, col, e) => {
    if (e.shiftKey && selectedCell) {
      // Range selection
      const startRow = Math.min(selectedCell.row, row);
      const endRow = Math.max(selectedCell.row, row);
      const startCol = Math.min(selectedCell.col, col);
      const endCol = Math.max(selectedCell.col, col);
      setSelectedRange({ startRow, endRow, startCol, endCol });
    } else {
      setSelectedCell({ row, col });
      setSelectedRange(null);
    }
  };

  const handleCellDoubleClick = (row, col) => {
    setEditingCell({ row, col });
    setEditValue(data[row][col]);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleCellChange = (row, col, value) => {
    const newData = [...data];
    newData[row][col] = value;
    setData(newData);
  };

  const handleKeyDown = (e, row, col) => {
    if (editingCell) {
      if (e.key === 'Enter') {
        handleCellChange(editingCell.row, editingCell.col, editValue);
        setEditingCell(null);
        setSelectedCell({ row: Math.min(row + 1, INITIAL_ROWS - 1), col });
      } else if (e.key === 'Escape') {
        setEditingCell(null);
      }
      return;
    }

    // Navigation
    if (e.key === 'ArrowUp' && row > 0) {
      e.preventDefault();
      setSelectedCell({ row: row - 1, col });
    } else if (e.key === 'ArrowDown' && row < INITIAL_ROWS - 1) {
      e.preventDefault();
      setSelectedCell({ row: row + 1, col });
    } else if (e.key === 'ArrowLeft' && col > 0) {
      e.preventDefault();
      setSelectedCell({ row, col: col - 1 });
    } else if (e.key === 'ArrowRight' && col < INITIAL_COLS - 1) {
      e.preventDefault();
      setSelectedCell({ row, col: col + 1 });
    } else if (e.key === 'Enter') {
      handleCellDoubleClick(row, col);
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
      // Copy
      e.preventDefault();
      if (selectedRange) {
        const { startRow, endRow, startCol, endCol } = selectedRange;
        const copiedRows = [];
        for (let r = startRow; r <= endRow; r++) {
          const copiedRow = [];
          for (let c = startCol; c <= endCol; c++) {
            copiedRow.push(data[r][c]);
          }
          copiedRows.push(copiedRow);
        }
        setCopiedData(copiedRows);
        navigator.clipboard.writeText(copiedRows.map(r => r.join('\t')).join('\n'));
        toast.success('Copied');
      } else {
        setCopiedData([[data[row][col]]]);
        navigator.clipboard.writeText(data[row][col]);
        toast.success('Copied');
      }
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
      // Paste
      e.preventDefault();
      navigator.clipboard.readText().then(text => {
        // Parse clipboard text (TSV format - tabs separate columns, newlines separate rows)
        const rows = text.split('\n').map(line => line.split('\t'));
        const newData = [...data];
        
        // Add more rows if needed
        const neededRows = row + rows.length;
        while (newData.length < neededRows) {
          newData.push(Array(newData[0].length).fill(''));
        }
        
        // Add more columns if needed
        const neededCols = col + Math.max(...rows.map(r => r.length));
        if (newData[0].length < neededCols) {
          newData.forEach(r => {
            while (r.length < neededCols) {
              r.push('');
            }
          });
        }
        
        // Paste the data
        for (let r = 0; r < rows.length; r++) {
          for (let c = 0; c < rows[r].length; c++) {
            if (row + r < newData.length && col + c < newData[0].length) {
              newData[row + r][col + c] = rows[r][c];
            }
          }
        }
        
        setData(newData);
        toast.success(`Pasted ${rows.length} row(s) × ${rows[0]?.length || 0} column(s)`);
      });
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      // Delete
      e.preventDefault();
      if (selectedRange) {
        const { startRow, endRow, startCol, endCol } = selectedRange;
        const newData = [...data];
        for (let r = startRow; r <= endRow; r++) {
          for (let c = startCol; c <= endCol; c++) {
            newData[r][c] = '';
          }
        }
        setData(newData);
      } else {
        handleCellChange(row, col, '');
      }
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      // Start typing
      handleCellDoubleClick(row, col);
      setEditValue(e.key);
    }
  };

  const isCellSelected = (row, col) => {
    if (selectedRange) {
      return row >= selectedRange.startRow && row <= selectedRange.endRow &&
             col >= selectedRange.startCol && col <= selectedRange.endCol;
    }
    return selectedCell?.row === row && selectedCell?.col === col;
  };

  const addRow = () => {
    setData([...data, Array(INITIAL_COLS).fill('')]);
    toast.success('Row added');
  };

  const addColumn = () => {
    const newData = data.map(row => [...row, '']);
    setData(newData);
    toast.success('Column added');
  };

  const clearAll = () => {
    if (confirm('Clear all data? This cannot be undone.')) {
      setData(Array(INITIAL_ROWS).fill(null).map(() => Array(INITIAL_COLS).fill('')));
      toast.success('Cleared');
    }
  };

  const exportCSV = () => {
    const csv = data.map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spreadsheet-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    a.remove();
    toast.success('Exported');
  };

  const importCSV = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result;
      const rows = text.split('\n').map(row => 
        row.split(',').map(cell => cell.replace(/^"|"$/g, ''))
      );
      
      const newData = [...data];
      for (let r = 0; r < rows.length && r < INITIAL_ROWS; r++) {
        for (let c = 0; c < rows[r].length && c < INITIAL_COLS; c++) {
          newData[r][c] = rows[r][c];
        }
      }
      setData(newData);
      toast.success('Imported');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="h-screen flex flex-col bg-white">
      {/* Header */}
      <div className="border-b border-slate-200 p-3 flex items-center justify-between bg-slate-50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-green-600 flex items-center justify-center">
            <Grid3x3 className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Spreadsheet</h1>
            <p className="text-xs text-slate-500">Google Sheets-like interface</p>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-2">
          <Button onClick={addRow} size="sm" variant="outline">
            <Plus className="w-4 h-4 mr-1" />
            Add Row
          </Button>
          <Button onClick={addColumn} size="sm" variant="outline">
            <Plus className="w-4 h-4 mr-1" />
            Add Column
          </Button>
          <Button onClick={exportCSV} size="sm" variant="outline">
            <Download className="w-4 h-4 mr-1" />
            Export
          </Button>
          <label>
            <Button size="sm" variant="outline" asChild>
              <span>
                <Upload className="w-4 h-4 mr-1" />
                Import
              </span>
            </Button>
            <input type="file" accept=".csv" onChange={importCSV} className="hidden" />
          </label>
          <Button onClick={clearAll} size="sm" variant="outline" className="text-red-600">
            <Trash2 className="w-4 h-4 mr-1" />
            Clear All
          </Button>
        </div>
      </div>

      {/* Spreadsheet Grid */}
      <div className="flex-1 overflow-auto">
        <table className="border-collapse w-full">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="w-12 h-8 bg-slate-100 border border-slate-300 text-xs font-medium text-slate-600"></th>
              {Array.from({ length: data[0]?.length || INITIAL_COLS }).map((_, colIndex) => (
                <th
                  key={colIndex}
                  className="min-w-[120px] h-8 bg-slate-100 border border-slate-300 text-xs font-medium text-slate-700"
                >
                  {getColumnLabel(colIndex)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, rowIndex) => (
              <tr key={rowIndex}>
                <td className="w-12 h-8 bg-slate-100 border border-slate-300 text-center text-xs font-medium text-slate-600 sticky left-0">
                  {rowIndex + 1}
                </td>
                {row.map((cell, colIndex) => (
                  <td
                    key={colIndex}
                    className={cn(
                      'min-w-[120px] h-8 border border-slate-300 p-0 relative group',
                      isCellSelected(rowIndex, colIndex) && 'ring-2 ring-blue-500 ring-inset bg-blue-50'
                    )}
                    onClick={(e) => handleCellClick(rowIndex, colIndex, e)}
                    onDoubleClick={() => handleCellDoubleClick(rowIndex, colIndex)}
                    onKeyDown={(e) => handleKeyDown(e, rowIndex, colIndex)}
                    tabIndex={0}
                  >
                    {editingCell?.row === rowIndex && editingCell?.col === colIndex ? (
                      <Input
                        ref={inputRef}
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onBlur={() => {
                          handleCellChange(rowIndex, colIndex, editValue);
                          setEditingCell(null);
                        }}
                        onKeyDown={(e) => handleKeyDown(e, rowIndex, colIndex)}
                        className="h-8 border-0 focus-visible:ring-0 focus-visible:ring-offset-0 rounded-none"
                      />
                    ) : (
                      <div className="h-8 px-2 flex items-center text-sm overflow-hidden">
                        {cell || ''}
                      </div>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer Help */}
      <div className="border-t border-slate-200 p-2 bg-slate-50 text-xs text-slate-600 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span><kbd className="px-1 py-0.5 bg-white rounded border">Enter</kbd> Edit cell</span>
          <span><kbd className="px-1 py-0.5 bg-white rounded border">↑↓←→</kbd> Navigate</span>
          <span><kbd className="px-1 py-0.5 bg-white rounded border">Ctrl+C</kbd> Copy</span>
          <span><kbd className="px-1 py-0.5 bg-white rounded border">Ctrl+V</kbd> Paste</span>
          <span><kbd className="px-1 py-0.5 bg-white rounded border">Shift+Click</kbd> Select range</span>
          <span><kbd className="px-1 py-0.5 bg-white rounded border">Delete</kbd> Clear</span>
        </div>
        <span className="text-slate-500">{data.length} rows × {data[0]?.length || 0} columns</span>
      </div>
    </div>
  );
}