// Task Filters
export const TASK_FILTERS = {
  date_range: { 
    label: 'Date Range', 
    type: 'date_preset',
    options: [
      { value: 'today', label: 'Today' },
      { value: 'yesterday', label: 'Yesterday' },
      { value: 'tomorrow', label: 'Tomorrow' },
      { value: 'this_week', label: 'This Week' },
      { value: 'this_month', label: 'This Month' },
      { value: 'last_7_days', label: 'Last 7 Days' },
      { value: 'last_30_days', label: 'Last 30 Days' }
    ]
  },
  status: { 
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
  priority: { 
    label: 'Priority', 
    type: 'multi_select',
    options: [
      { value: 'critical', label: 'Critical' },
      { value: 'high', label: 'High' },
      { value: 'medium', label: 'Medium' },
      { value: 'low', label: 'Low' }
    ]
  },
  task_type: { 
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
  assignees: { 
    label: 'Assignees', 
    type: 'user_multi_select'
  },
  created_by: { 
    label: 'Created By', 
    type: 'user_multi_select'
  },
  project_id: {
    label: 'Project',
    type: 'project_select'
  },
  is_recurring: {
    label: 'Recurring',
    type: 'single_select',
    options: [
      { value: 'true', label: 'Recurring Tasks' },
      { value: 'false', label: 'Non-recurring Tasks' }
    ]
  }
};

// Lead Filters
export const LEAD_FILTERS = {
  date_range: { 
    label: 'Date Range', 
    type: 'date_preset',
    options: [
      { value: 'today', label: 'Today' },
      { value: 'yesterday', label: 'Yesterday' },
      { value: 'this_week', label: 'This Week' },
      { value: 'this_month', label: 'This Month' },
      { value: 'last_7_days', label: 'Last 7 Days' },
      { value: 'last_30_days', label: 'Last 30 Days' }
    ]
  },
  stage: { 
    label: 'Lead Stage', 
    type: 'multi_select',
    options: [
      { value: 'new', label: 'New' },
      { value: 'contacted', label: 'Contacted' },
      { value: 'screening', label: 'Screening' },
      { value: 'qualified', label: 'Qualified' },
      { value: 'proposal', label: 'Proposal' },
      { value: 'negotiation', label: 'Negotiation' },
      { value: 'site_visit', label: 'Site Visit' },
      { value: 'agreement', label: 'Agreement' },
      { value: 'payment', label: 'Payment' },
      { value: 'closed_won', label: 'Closed Won' },
      { value: 'lost', label: 'Lost' },
      { value: 'cold', label: 'Cold' }
    ]
  },
  source: { 
    label: 'Source', 
    type: 'multi_select',
    options: [
      { value: 'walkin', label: 'Walk-in' },
      { value: 'call', label: 'Call' },
      { value: 'referral', label: 'Referral' },
      { value: 'website', label: 'Website' },
      { value: 'facebook', label: 'Facebook' },
      { value: 'instagram', label: 'Instagram' }
    ]
  },
  assigned_to: { 
    label: 'Assigned To', 
    type: 'user_multi_select'
  },
  builder_id: {
    label: 'Builder',
    type: 'builder_select'
  },
  property_type: { 
    label: 'Property Type', 
    type: 'multi_select',
    options: [
      { value: 'apartment', label: 'Apartment' },
      { value: 'villa', label: 'Villa' },
      { value: 'plot', label: 'Plot' },
      { value: 'commercial', label: 'Commercial' }
    ]
  },
  budget: {
    label: 'Budget Range',
    type: 'number_range',
    placeholder: { min: 'Min budget', max: 'Max budget' }
  },
  city: {
    label: 'City',
    type: 'text'
  },
  batch_name: {
    label: 'Batch Name',
    type: 'text'
  }
};

// Sales Activity Filters
export const SALES_ACTIVITY_FILTERS = {
  date_range: { 
    label: 'Date Range', 
    type: 'date_preset',
    options: [
      { value: 'today', label: 'Today' },
      { value: 'yesterday', label: 'Yesterday' },
      { value: 'this_week', label: 'This Week' },
      { value: 'this_month', label: 'This Month' },
      { value: 'last_7_days', label: 'Last 7 Days' },
      { value: 'last_30_days', label: 'Last 30 Days' }
    ]
  },
  activity_type: { 
    label: 'Activity Type', 
    type: 'multi_select',
    options: [
      { value: 'walk_in', label: 'Walk-In' },
      { value: 'closure', label: 'Closure' }
    ]
  },
  sales_member: { 
    label: 'Sales Member', 
    type: 'user_multi_select'
  },
  builder_verification_status: {
    label: 'Builder Verification',
    type: 'single_select',
    options: [
      { value: 'pending', label: 'Pending' },
      { value: 'verified', label: 'Verified' },
      { value: 'not_verified', label: 'Not Verified' }
    ]
  },
  approval_status: {
    label: 'Approval Status',
    type: 'single_select',
    options: [
      { value: 'pending', label: 'Pending' },
      { value: 'approved', label: 'Approved' },
      { value: 'changes_requested', label: 'Changes Requested' },
      { value: 'pending_assignment', label: 'Pending Assignment' }
    ]
  },
  project_id: {
    label: 'Project',
    type: 'project_select'
  }
};

// Inventory Filters
export const INVENTORY_FILTERS = {
  project_id: {
    label: 'Project',
    type: 'project_select'
  },
  builder_id: {
    label: 'Builder',
    type: 'builder_select'
  },
  unit_type: {
    label: 'Unit Type',
    type: 'multi_select',
    options: [
      { value: 'apartment', label: 'Apartment' },
      { value: 'villa', label: 'Villa' },
      { value: 'plot', label: 'Plot' },
      { value: 'commercial', label: 'Commercial' }
    ]
  },
  price_range: {
    label: 'Price Range',
    type: 'number_range',
    placeholder: { min: 'Min price', max: 'Max price' }
  },
  status: {
    label: 'Availability',
    type: 'multi_select',
    options: [
      { value: 'available', label: 'Available' },
      { value: 'sold', label: 'Sold' },
      { value: 'on_hold', label: 'On Hold' }
    ]
  }
};

// Meeting Filters
export const MEETING_FILTERS = {
  date_range: { 
    label: 'Date Range', 
    type: 'date_preset',
    options: [
      { value: 'today', label: 'Today' },
      { value: 'tomorrow', label: 'Tomorrow' },
      { value: 'this_week', label: 'This Week' },
      { value: 'this_month', label: 'This Month' }
    ]
  },
  status: {
    label: 'Status',
    type: 'multi_select',
    options: [
      { value: 'scheduled', label: 'Scheduled' },
      { value: 'in_progress', label: 'In Progress' },
      { value: 'completed', label: 'Completed' },
      { value: 'cancelled', label: 'Cancelled' }
    ]
  },
  participants: {
    label: 'Participants',
    type: 'user_multi_select'
  },
  project_id: {
    label: 'Related Project',
    type: 'project_select'
  }
};

// Activity Log Filters
export const ACTIVITY_LOG_FILTERS = {
  date_range: { 
    label: 'Date Range', 
    type: 'date_preset',
    options: [
      { value: 'today', label: 'Today' },
      { value: 'yesterday', label: 'Yesterday' },
      { value: 'this_week', label: 'This Week' },
      { value: 'this_month', label: 'This Month' },
      { value: 'last_7_days', label: 'Last 7 Days' }
    ]
  },
  action: {
    label: 'Action Type',
    type: 'multi_select',
    options: [
      { value: 'created', label: 'Created' },
      { value: 'updated', label: 'Updated' },
      { value: 'deleted', label: 'Deleted' },
      { value: 'commented', label: 'Commented' },
      { value: 'assigned', label: 'Assigned' },
      { value: 'status_changed', label: 'Status Changed' }
    ]
  },
  actor_email: {
    label: 'Performed By',
    type: 'user_multi_select'
  },
  project_id: {
    label: 'Project',
    type: 'project_select'
  }
};

// Marketing Filters
export const MARKETING_FILTERS = {
  date_range: { 
    label: 'Date Range', 
    type: 'date_preset',
    options: [
      { value: 'today', label: 'Today' },
      { value: 'this_week', label: 'This Week' },
      { value: 'this_month', label: 'This Month' },
      { value: 'last_7_days', label: 'Last 7 Days' },
      { value: 'last_30_days', label: 'Last 30 Days' }
    ]
  },
  status: { 
    label: 'Status', 
    type: 'multi_select',
    options: [
      { value: 'editing', label: 'Editing' },
      { value: 'review', label: 'Review' },
      { value: 'revision', label: 'Revision' },
      { value: 'compliance', label: 'Compliance' },
      { value: 'compliance_revision', label: 'Compliance Revision' },
      { value: 'approved', label: 'Approved' },
      { value: 'published', label: 'Published' },
      { value: 'tracking', label: 'Tracking' },
      { value: 'closed', label: 'Closed' }
    ]
  },
  task_type: { 
    label: 'Content Type', 
    type: 'multi_select',
    options: [
      { value: 'video', label: 'Video' },
      { value: 'flyer', label: 'Flyer' },
      { value: 'poster', label: 'Poster' },
      { value: 'social_post', label: 'Social Post' },
      { value: 'article', label: 'Article' },
      { value: 'other', label: 'Other' }
    ]
  },
  assignee_email: { 
    label: 'Assignee', 
    type: 'user_multi_select'
  },
  reviewer_email: { 
    label: 'Reviewer', 
    type: 'user_multi_select'
  },
  platforms: {
    label: 'Platforms',
    type: 'multi_select',
    options: [
      { value: 'youtube', label: 'YouTube' },
      { value: 'instagram', label: 'Instagram' },
      { value: 'facebook', label: 'Facebook' },
      { value: 'twitter', label: 'Twitter' },
      { value: 'linkedin', label: 'LinkedIn' },
      { value: 'tiktok', label: 'TikTok' }
    ]
  }
};