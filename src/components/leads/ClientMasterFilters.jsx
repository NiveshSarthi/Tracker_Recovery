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
import { Search, X } from 'lucide-react';

const leadSources = ['Walk-in', 'Referral', 'Website', 'Social Media', 'CP', 'ACP', 'Builder', 'Realtor', 'RM', 'Other'];
const statusOptions = ['New', 'Connected', 'Interested', 'Not Interested', 'Follow-up', 'Closed', 'Wrong Number', 'Duplicate'];
const priorityOptions = ['Low', 'Medium', 'High'];

export default function ClientMasterFilters({ filters, onFilterChange, users = [], batches = [] }) {
  const activeFilterCount = Object.values(filters).filter(v => v && v !== 'all').length;

  const clearFilters = () => {
    onFilterChange({
      search: '',
      status: 'all',
      priority: 'all',
      assignedTo: 'all',
      leadSource: 'all',
      batch: 'all',
      dateRange: 'all'
    });
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-900">Filters</h3>
        {activeFilterCount > 0 && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            <X className="w-4 h-4 mr-2" />
            Clear All ({activeFilterCount})
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Search */}
        <div className="relative">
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

        {/* Assigned To */}
        <Select value={filters.assignedTo} onValueChange={(value) => onFilterChange({ ...filters, assignedTo: value })}>
          <SelectTrigger>
            <SelectValue placeholder="Assigned To" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Members</SelectItem>
            <SelectItem value="unassigned">Unassigned</SelectItem>
            {users.map(u => (
              <SelectItem key={u.email} value={u.email}>{u.full_name || u.email}</SelectItem>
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

        {/* Batch */}
        {batches.length > 0 && (
          <Select value={filters.batch} onValueChange={(value) => onFilterChange({ ...filters, batch: value })}>
            <SelectTrigger>
              <SelectValue placeholder="Import Batch" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Batches</SelectItem>
              {batches.map(batch => (
                <SelectItem key={batch} value={batch}>{batch}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Active Filters Display */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap gap-2">
          {filters.search && (
            <Badge variant="secondary">
              Search: {filters.search}
              <X className="w-3 h-3 ml-1 cursor-pointer" onClick={() => onFilterChange({ ...filters, search: '' })} />
            </Badge>
          )}
          {filters.status !== 'all' && (
            <Badge variant="secondary">
              Status: {filters.status}
              <X className="w-3 h-3 ml-1 cursor-pointer" onClick={() => onFilterChange({ ...filters, status: 'all' })} />
            </Badge>
          )}
          {filters.priority !== 'all' && (
            <Badge variant="secondary">
              Priority: {filters.priority}
              <X className="w-3 h-3 ml-1 cursor-pointer" onClick={() => onFilterChange({ ...filters, priority: 'all' })} />
            </Badge>
          )}
          {filters.assignedTo !== 'all' && (
            <Badge variant="secondary">
              Assigned: {filters.assignedTo === 'unassigned' ? 'Unassigned' : users.find(u => u.email === filters.assignedTo)?.full_name || filters.assignedTo}
              <X className="w-3 h-3 ml-1 cursor-pointer" onClick={() => onFilterChange({ ...filters, assignedTo: 'all' })} />
            </Badge>
          )}
          {filters.leadSource !== 'all' && (
            <Badge variant="secondary">
              Source: {filters.leadSource}
              <X className="w-3 h-3 ml-1 cursor-pointer" onClick={() => onFilterChange({ ...filters, leadSource: 'all' })} />
            </Badge>
          )}
          {filters.batch !== 'all' && (
            <Badge variant="secondary">
              Batch: {filters.batch}
              <X className="w-3 h-3 ml-1 cursor-pointer" onClick={() => onFilterChange({ ...filters, batch: 'all' })} />
            </Badge>
          )}
        </div>
      )}
    </div>
  );
}