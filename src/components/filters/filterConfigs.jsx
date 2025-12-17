// Filter configurations for different modules

export const TASK_FILTERS = {
  module: 'tasks',
  title: 'Task Filters',
  filters: [
    {
      field: 'date_range',
      label: 'Date Range',
      type: 'date_preset'
    },
    {
      field: 'status',
      label: 'Status',
      type: 'multi_select',
      options: [
        { value: 'backlog', label: 'Backlog' },
        { value: 'todo', label: 'To Do' },
        { value: 'in_progress', label: 'In Progress' },
        { value: 'review', label: 'Review' },
        { value: 'done', label: 'Done' },
        { value: 'blocked', label: 'Blocked' }
      ]
    },
    {
      field: 'priority',
      label: 'Priority',
      type: 'multi_select',
      options: [
        { value: 'critical', label: 'Critical' },
        { value: 'high', label: 'High' },
        { value: 'medium', label: 'Medium' },
        { value: 'low', label: 'Low' }
      ]
    },
    {
      field: 'task_type',
      label: 'Task Type',
      type: 'multi_select',
      options: [
        { value: 'epic', label: 'Epic' },
        { value: 'story', label: 'Story' },
        { value: 'task', label: 'Task' },
        { value: 'bug', label: 'Bug' },
        { value: 'feature', label: 'Feature' },
        { value: 'improvement', label: 'Improvement' }
      ]
    },
    {
      field: 'assignees',
      label: 'Assigned To',
      type: 'user_select'
    },
    {
      field: 'created_by',
      label: 'Created By',
      type: 'user_select'
    },
    {
      field: 'project_id',
      label: 'Project',
      type: 'project'
    },
    {
      field: 'is_recurring',
      label: 'Recurring',
      type: 'select',
      options: [
        { value: 'true', label: 'Recurring Only' },
        { value: 'false', label: 'Non-recurring Only' }
      ]
    }
  ]
};

export const LEAD_FILTERS = {
  module: 'leads',
  title: 'Lead Filters',
  filters: [
    {
      field: 'date_range',
      label: 'Date Range',
      type: 'date_preset'
    },
    {
      field: 'stage',
      label: 'Lead Stage',
      type: 'multi_select',
      options: [
        { value: 'new', label: 'New Lead' },
        { value: 'contacted', label: 'Contacted' },
        { value: 'qualified', label: 'Qualified' },
        { value: 'proposal', label: 'Proposal Sent' },
        { value: 'negotiation', label: 'Negotiation' },
        { value: 'won', label: 'Won' },
        { value: 'lost', label: 'Lost' },
        { value: 'cold', label: 'Cold' }
      ]
    },
    {
      field: 'source',
      label: 'Lead Source',
      type: 'multi_select',
      options: [
        { value: 'website', label: 'Website' },
        { value: 'referral', label: 'Referral' },
        { value: 'facebook', label: 'Facebook' },
        { value: 'instagram', label: 'Instagram' },
        { value: 'google', label: 'Google Ads' },
        { value: 'walk_in', label: 'Walk-in' },
        { value: 'other', label: 'Other' }
      ]
    },
    {
      field: 'assigned_to',
      label: 'Assigned To',
      type: 'user_select'
    },
    {
      field: 'builder_id',
      label: 'Builder',
      type: 'builder'
    },
    {
      field: 'property_type',
      label: 'Property Type',
      type: 'multi_select',
      options: [
        { value: 'apartment', label: 'Apartment' },
        { value: 'villa', label: 'Villa' },
        { value: 'plot', label: 'Plot' },
        { value: 'commercial', label: 'Commercial' }
      ]
    },
    {
      field: 'budget_range',
      label: 'Budget Range (Lakhs)',
      type: 'number_range'
    },
    {
      field: 'city',
      label: 'City',
      type: 'text'
    },
    {
      field: 'batch_name',
      label: 'Batch Name',
      type: 'text'
    }
  ]
};

export const SALES_ACTIVITY_FILTERS = {
  module: 'sales_activity',
  title: 'Sales Activity Filters',
  filters: [
    {
      field: 'date_range',
      label: 'Date Range',
      type: 'date_preset'
    },
    {
      field: 'activity_type',
      label: 'Activity Type',
      type: 'multi_select',
      options: [
        { value: 'call', label: 'Call' },
        { value: 'meeting', label: 'Meeting' },
        { value: 'site_visit', label: 'Site Visit' },
        { value: 'follow_up', label: 'Follow-up' },
        { value: 'closure', label: 'Closure' },
        { value: 'walk_in', label: 'Walk-in' }
      ]
    },
    {
      field: 'sales_member',
      label: 'Sales Member',
      type: 'user_select'
    },
    {
      field: 'builder_verification_status',
      label: 'Builder Verification',
      type: 'select',
      options: [
        { value: 'pending', label: 'Pending' },
        { value: 'verified', label: 'Verified' },
        { value: 'rejected', label: 'Rejected' }
      ]
    },
    {
      field: 'approval_status',
      label: 'Approval Status',
      type: 'select',
      options: [
        { value: 'pending', label: 'Pending' },
        { value: 'approved', label: 'Approved' },
        { value: 'rejected', label: 'Rejected' }
      ]
    },
    {
      field: 'project_id',
      label: 'Project',
      type: 'project'
    }
  ]
};

export const INVENTORY_FILTERS = {
  module: 'inventory',
  title: 'Inventory Filters',
  filters: [
    {
      field: 'project_id',
      label: 'Project',
      type: 'project'
    },
    {
      field: 'builder_id',
      label: 'Builder',
      type: 'builder'
    },
    {
      field: 'unit_type',
      label: 'Unit Type',
      type: 'multi_select',
      options: [
        { value: '1bhk', label: '1 BHK' },
        { value: '2bhk', label: '2 BHK' },
        { value: '3bhk', label: '3 BHK' },
        { value: '4bhk', label: '4 BHK' },
        { value: 'villa', label: 'Villa' },
        { value: 'plot', label: 'Plot' }
      ]
    },
    {
      field: 'price_range',
      label: 'Price Range (Lakhs)',
      type: 'number_range'
    },
    {
      field: 'availability_status',
      label: 'Availability',
      type: 'multi_select',
      options: [
        { value: 'available', label: 'Available' },
        { value: 'sold', label: 'Sold' },
        { value: 'blocked', label: 'Blocked' },
        { value: 'reserved', label: 'Reserved' }
      ]
    }
  ]
};

export const MEETING_FILTERS = {
  module: 'meetings',
  title: 'Meeting Filters',
  filters: [
    {
      field: 'date_range',
      label: 'Date Range',
      type: 'date_preset'
    },
    {
      field: 'status',
      label: 'Status',
      type: 'multi_select',
      options: [
        { value: 'scheduled', label: 'Scheduled' },
        { value: 'in_progress', label: 'In Progress' },
        { value: 'completed', label: 'Completed' },
        { value: 'cancelled', label: 'Cancelled' }
      ]
    },
    {
      field: 'participants',
      label: 'Participants',
      type: 'user_select'
    },
    {
      field: 'project_id',
      label: 'Related Project',
      type: 'project'
    }
  ]
};

export const ACTIVITY_LOG_FILTERS = {
  module: 'activity_logs',
  title: 'Activity Log Filters',
  filters: [
    {
      field: 'date_range',
      label: 'Date Range',
      type: 'date_preset'
    },
    {
      field: 'action',
      label: 'Action Type',
      type: 'multi_select',
      options: [
        { value: 'created', label: 'Created' },
        { value: 'updated', label: 'Updated' },
        { value: 'deleted', label: 'Deleted' },
        { value: 'status_changed', label: 'Status Changed' },
        { value: 'assigned', label: 'Assigned' },
        { value: 'commented', label: 'Commented' }
      ]
    },
    {
      field: 'actor_email',
      label: 'Performed By',
      type: 'user_select'
    },
    {
      field: 'project_id',
      label: 'Project',
      type: 'project'
    }
  ]
};