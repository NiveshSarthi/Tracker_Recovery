import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

export default function SalaryAdjustmentDialog({ isOpen, onClose, salaryRecord, currentUser }) {
  const [formData, setFormData] = useState({
    adjustment_type: 'bonus',
    amount: '',
    reason: ''
  });
  
  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.SalaryAdjustment.create({
      ...data,
      salary_record_id: salaryRecord.id,
      employee_email: salaryRecord.employee_email,
      month: salaryRecord.month,
      added_by: currentUser?.email,
      status: 'approved' // Auto-approve for admin
    }),
    onSuccess: () => {
      queryClient.invalidateQueries(['salary-adjustments']);
      toast.success('Adjustment added successfully');
      onClose();
      setFormData({ adjustment_type: 'bonus', amount: '', reason: '' });
    }
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    createMutation.mutate({
      ...formData,
      amount: parseFloat(formData.amount)
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Manual Adjustment</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>Adjustment Type</Label>
            <Select 
              value={formData.adjustment_type} 
              onValueChange={(v) => setFormData({...formData, adjustment_type: v})}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bonus">Bonus (Addition)</SelectItem>
                <SelectItem value="incentive">Incentive (Addition)</SelectItem>
                <SelectItem value="reimbursement">Reimbursement (Addition)</SelectItem>
                <SelectItem value="allowance">Allowance (Addition)</SelectItem>
                <SelectItem value="advance_deduction">Advance Deduction</SelectItem>
                <SelectItem value="penalty">Penalty</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Amount (₹)</Label>
            <Input
              type="number"
              step="0.01"
              value={formData.amount}
              onChange={(e) => setFormData({...formData, amount: e.target.value})}
              placeholder="Enter amount"
              required
            />
            <p className="text-xs text-slate-500 mt-1">
              {['bonus', 'incentive', 'reimbursement', 'allowance'].includes(formData.adjustment_type) 
                ? 'Positive amount will be added to salary' 
                : 'Amount will be deducted from salary'}
            </p>
          </div>

          <div>
            <Label>Reason</Label>
            <Textarea
              value={formData.reason}
              onChange={(e) => setFormData({...formData, reason: e.target.value})}
              placeholder="Enter reason for this adjustment"
              required
              rows={3}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" className="bg-indigo-600 hover:bg-indigo-700">
              Add Adjustment
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}