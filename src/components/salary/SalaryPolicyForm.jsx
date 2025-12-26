import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';

export default function SalaryPolicyForm({ isOpen, onClose, policy, allUsers }) {
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState({
    user_email: '',
    salary_type: 'per_day',
    monthly_salary: '',
    per_day_salary: '',
    per_hour_salary: '',
    late_penalty_enabled: false,
    late_penalty_per_minute: '',
    half_day_threshold_hours: 4,
    full_day_threshold_hours: 6,
    weekend_paid: false,
    is_active: true
  });

  const { data: leaveTypes = [] } = useQuery({
    queryKey: ['leave-types'],
    queryFn: () => base44.entities.LeaveType.list(),
  });

  useEffect(() => {
    if (policy) {
      setFormData({
        user_email: policy.user_email || '',
        salary_type: policy.salary_type || 'per_day',
        monthly_salary: policy.monthly_salary || '',
        per_day_salary: policy.per_day_salary || '',
        per_hour_salary: policy.per_hour_salary || '',
        late_penalty_enabled: policy.late_penalty_enabled || false,
        late_penalty_per_minute: policy.late_penalty_per_minute || '',
        half_day_threshold_hours: policy.half_day_threshold_hours || 4,
        full_day_threshold_hours: policy.full_day_threshold_hours || 6,
        weekend_paid: policy.weekend_paid || false,
        is_active: policy.is_active !== false
      });
    } else {
      setFormData({
        user_email: '',
        salary_type: 'per_day',
        monthly_salary: '',
        per_day_salary: '',
        per_hour_salary: '',
        late_penalty_enabled: false,
        late_penalty_per_minute: '',
        half_day_threshold_hours: 4,
        full_day_threshold_hours: 6,
        weekend_paid: false,
        is_active: true
      });
    }
  }, [policy, isOpen]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const cleanData = {
        ...data,
        monthly_salary: parseFloat(data.monthly_salary) || 0,
        per_day_salary: parseFloat(data.per_day_salary) || 0,
        per_hour_salary: parseFloat(data.per_hour_salary) || 0,
        late_penalty_per_minute: parseFloat(data.late_penalty_per_minute) || 0,
        half_day_threshold_hours: parseFloat(data.half_day_threshold_hours) || 4,
        full_day_threshold_hours: parseFloat(data.full_day_threshold_hours) || 6
      };

      if (policy?.id) {
        return await base44.entities.SalaryPolicy.update(policy.id, cleanData);
      } else {
        return await base44.entities.SalaryPolicy.create(cleanData);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['salary-policies']);
      toast.success(policy?.id ? 'Policy updated' : 'Policy created');
      onClose();
    },
    onError: (error) => {
      toast.error('Failed: ' + error.message);
    }
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    
    if (!formData.user_email) {
      toast.error('Please select an employee');
      return;
    }

    if (formData.salary_type === 'per_day' && !formData.per_day_salary) {
      toast.error('Please enter per day salary');
      return;
    }

    if (formData.salary_type === 'fixed_monthly' && !formData.monthly_salary) {
      toast.error('Please enter monthly salary');
      return;
    }

    saveMutation.mutate(formData);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{policy?.id ? 'Edit' : 'Create'} Salary Policy</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Employee Selection */}
          <div>
            <Label>Employee *</Label>
            <Select
              value={formData.user_email}
              onValueChange={(value) => setFormData({ ...formData, user_email: value })}
              disabled={!!policy?.id}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select employee" />
              </SelectTrigger>
              <SelectContent>
                {allUsers.map(user => (
                  <SelectItem key={user.email} value={user.email}>
                    {user.full_name} ({user.email})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Salary Type */}
          <div>
            <Label>Salary Type *</Label>
            <Select
              value={formData.salary_type}
              onValueChange={(value) => setFormData({ ...formData, salary_type: value })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="per_day">Per Day</SelectItem>
                <SelectItem value="fixed_monthly">Fixed Monthly</SelectItem>
                <SelectItem value="per_hour">Per Hour</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Salary Amounts */}
          {formData.salary_type === 'per_day' && (
            <div>
              <Label>Per Day Salary (₹) *</Label>
              <Input
                type="number"
                placeholder="1000"
                value={formData.per_day_salary}
                onChange={(e) => setFormData({ ...formData, per_day_salary: e.target.value })}
              />
            </div>
          )}

          {formData.salary_type === 'fixed_monthly' && (
            <div>
              <Label>Monthly Salary (₹) *</Label>
              <Input
                type="number"
                placeholder="30000"
                value={formData.monthly_salary}
                onChange={(e) => setFormData({ ...formData, monthly_salary: e.target.value })}
              />
            </div>
          )}

          {formData.salary_type === 'per_hour' && (
            <div>
              <Label>Per Hour Salary (₹) *</Label>
              <Input
                type="number"
                placeholder="125"
                value={formData.per_hour_salary}
                onChange={(e) => setFormData({ ...formData, per_hour_salary: e.target.value })}
              />
            </div>
          )}

          {/* Late Penalty */}
          <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg">
            <div>
              <Label>Enable Late Penalty</Label>
              <p className="text-xs text-slate-500">Deduct amount for late arrivals</p>
            </div>
            <Switch
              checked={formData.late_penalty_enabled}
              onCheckedChange={(checked) => setFormData({ ...formData, late_penalty_enabled: checked })}
            />
          </div>

          {formData.late_penalty_enabled && (
            <div>
              <Label>Penalty Per Minute (₹)</Label>
              <Input
                type="number"
                placeholder="5"
                value={formData.late_penalty_per_minute}
                onChange={(e) => setFormData({ ...formData, late_penalty_per_minute: e.target.value })}
              />
            </div>
          )}

          {/* Half Day Rules */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Half Day Threshold (Hours)</Label>
              <Input
                type="number"
                step="0.5"
                value={formData.half_day_threshold_hours}
                onChange={(e) => setFormData({ ...formData, half_day_threshold_hours: e.target.value })}
              />
              <p className="text-xs text-slate-500 mt-1">Below this = half day</p>
            </div>
            <div>
              <Label>Full Day Threshold (Hours)</Label>
              <Input
                type="number"
                step="0.5"
                value={formData.full_day_threshold_hours}
                onChange={(e) => setFormData({ ...formData, full_day_threshold_hours: e.target.value })}
              />
              <p className="text-xs text-slate-500 mt-1">Above this = full day</p>
            </div>
          </div>

          {/* Weekend Paid */}
          <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg">
            <div>
              <Label>Weekend Paid</Label>
              <p className="text-xs text-slate-500">Pay for week-off days</p>
            </div>
            <Switch
              checked={formData.weekend_paid}
              onCheckedChange={(checked) => setFormData({ ...formData, weekend_paid: checked })}
            />
          </div>

          {/* Active */}
          <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg">
            <div>
              <Label>Active</Label>
              <p className="text-xs text-slate-500">Is this policy currently active</p>
            </div>
            <Switch
              checked={formData.is_active}
              onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
            />
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : 'Save Policy'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}