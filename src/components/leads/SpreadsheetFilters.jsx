import React from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Search, X, Filter } from 'lucide-react';

const statusOptions = ['New', 'Connected', 'Interested', 'Not Interested', 'Follow-up', 'Closed', 'Wrong Number', 'Duplicate'];
const priorityOptions = ['Low', 'Medium', 'High'];
const leadSources = ['Walk-in', 'Referral', 'Website', 'Social Media', 'CP', 'ACP', 'Builder', 'Realtor', 'RM', 'Other'];

export default function SpreadsheetFilters({ filters, onFilterChange, users = [], onToggle, isOpen }) {
  const activeFilterCount = Object.values(filters).filter(v => v && v !== 'all').length;

  const clearFilters = () => {
    onFilterChange({
      search: '',
      status: 'all',
      priority: 'all',
      assignedTo: 'all',
      leadSource: 'all',
    });
  };

  return (
    <div className="border-b border-slate-200 bg-slate-50">
      <div className="p-3 flex items-center justify-between">
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggle}
          className={isOpen ? 'bg-slate-200' : ''}
        >
          <Filter className="w-4 h-4 mr-2" />
          Filters
          {activeFilterCount > 0 && (
            <Badge className="ml-2 bg-indigo-600">{activeFilterCount}</Badge>
          )}
        </Button>
        
        {activeFilterCount > 0 && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            <X className="w-4 h-4 mr-2" />
            Clear All
          </Button>
        )}
      </div>

      {isOpen && (
        <div className="px-3 pb-3 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* Search */}
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Search name, phone, email..."
                value={filters.search}
                onChange={(e) => onFilterChange({ ...filters, search: e.target.value })}
                className="pl-10"
              />
            </div>

            {/* Status */}
            <Select value={filters.status} onValueChange={(value) => onFilterChange({ ...filters, status: value })}>
              <SelectTrigger>
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                {statusOptions.map(status => (
                  <SelectItem key={status} value={status}>{status}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Priority */}
            <Select value={filters.priority} onValueChange={(value) => onFilterChange({ ...filters, priority: value })}>
              <SelectTrigger>
                <SelectValue placeholder="Priority" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Priority</SelectItem>
                {priorityOptions.map(priority => (
                  <SelectItem key={priority} value={priority}>{priority}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Lead Source */}
            <Select value={filters.leadSource} onValueChange={(value) => onFilterChange({ ...filters, leadSource: value })}>
              <SelectTrigger>
                <SelectValue placeholder="Lead Source" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sources</SelectItem>
                {leadSources.map(source => (
                  <SelectItem key={source} value={source}>{source}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Active Filters Display */}
          {activeFilterCount > 0 && (
            <div className="flex flex-wrap gap-2">
              {filters.search && (
                <Badge variant="secondary" className="gap-1">
                  Search: {filters.search}
                  <X className="w-3 h-3 cursor-pointer" onClick={() => onFilterChange({ ...filters, search: '' })} />
                </Badge>
              )}
              {filters.status !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  {filters.status}
                  <X className="w-3 h-3 cursor-pointer" onClick={() => onFilterChange({ ...filters, status: 'all' })} />
                </Badge>
              )}
              {filters.priority !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  {filters.priority}
                  <X className="w-3 h-3 cursor-pointer" onClick={() => onFilterChange({ ...filters, priority: 'all' })} />
                </Badge>
              )}
              {filters.leadSource !== 'all' && (
                <Badge variant="secondary" className="gap-1">
                  {filters.leadSource}
                  <X className="w-3 h-3 cursor-pointer" onClick={() => onFilterChange({ ...filters, leadSource: 'all' })} />
                </Badge>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}