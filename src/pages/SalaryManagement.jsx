import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { usePermissions } from '@/components/rbac/PermissionsContext';
import { format } from 'date-fns';
import {
  Plus,
  Users,
  DollarSign,
  Calendar,
  Edit,
  Trash2,
  Download
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export default function SalaryManagement() {
  const { can } = usePermissions();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState({
    employee_email: '',
    employee_name: '',
    month: format(new Date(), 'yyyy-MM'),
    base_salary: '',
    incentive: 0,
    bonus: 0,
    allowances: 0,
    deductions: 0,
    pf_amount: 0,
    esi_amount: 0,
    tds_amount: 0,
    status: 'pending'
  });

  const queryClient = useQueryClient();

  const { data: salaries = [] } = useQuery({
    queryKey: ['salary-records'],
    queryFn: () => base44.entities.SalaryRecord.list('-month', 1000),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.entities.User.list('full_name', 500),
  });

  const createMutation = useMutation({
    mutationFn: (data) => {
      const gross = data.base_salary + data.incentive + data.bonus + data.allowances;
      const totalDeductions = data.deductions + data.pf_amount + data.esi_amount + data.tds_amount;
      const net = gross - totalDeductions;
      
      return base44.entities.SalaryRecord.create({
        ...data,
        gross_salary: gross,
        net_salary: net
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['salary-records'] });
      setDialogOpen(false);
      resetForm();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => {
      const gross = data.base_salary + data.incentive + data.bonus + data.allowances;
      const totalDeductions = data.deductions + data.pf_amount + data.esi_amount + data.tds_amount;
      const net = gross - totalDeductions;
      
      return base44.entities.SalaryRecord.update(id, {
        ...data,
        gross_salary: gross,
        net_salary: net
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['salary-records'] });
      setDialogOpen(false);
      resetForm();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.SalaryRecord.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['salary-records'] });
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, data: formData });
    } else {
      createMutation.mutate(formData);
    }
  };

  const handleEdit = (item) => {
    setEditingItem(item);
    setFormData(item);
    setDialogOpen(true);
  };

  const resetForm = () => {
    setFormData({
      employee_email: '',
      employee_name: '',
      month: format(new Date(), 'yyyy-MM'),
      base_salary: '',
      incentive: 0,
      bonus: 0,
      allowances: 0,
      deductions: 0,
      pf_amount: 0,
      esi_amount: 0,
      tds_amount: 0,
      status: 'pending'
    });
    setEditingItem(null);
  };

  const totalGross = salaries.reduce((sum, s) => sum + (s.gross_salary || 0), 0);
  const totalNet = salaries.reduce((sum, s) => sum + (s.net_salary || 0), 0);
  const totalPending = salaries.filter(s => s.status === 'pending').length;

  const getStatusColor = (status) => {
    switch (status) {
      case 'paid': return 'bg-green-100 text-green-700';
      case 'pending': return 'bg-yellow-100 text-yellow-700';
      case 'processed': return 'bg-blue-100 text-blue-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
            <Users className="w-8 h-8 text-indigo-600" />
            Salary Management
          </h1>
          <p className="text-slate-600 mt-1">Track employee salaries and payroll</p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) resetForm();
        }}>
          <DialogTrigger asChild>
            <Button className="bg-indigo-600 hover:bg-indigo-700">
              <Plus className="w-4 h-4 mr-2" />
              Add Salary Record
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingItem ? 'Edit' : 'Add'} Salary Record</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Employee</Label>
                  <Select value={formData.employee_email} onValueChange={(val) => {
                    const user = users.find(u => u.email === val);
                    setFormData({...formData, employee_email: val, employee_name: user?.full_name || ''});
                  }}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select employee" />
                    </SelectTrigger>
                    <SelectContent>
                      {users.map(user => (
                        <SelectItem key={user.email} value={user.email}>
                          {user.full_name} ({user.email})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Month</Label>
                  <Input
                    type="month"
                    value={formData.month}
                    onChange={(e) => setFormData({...formData, month: e.target.value})}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label>Base Salary</Label>
                  <Input
                    type="number"
                    value={formData.base_salary}
                    onChange={(e) => setFormData({...formData, base_salary: parseFloat(e.target.value)})}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label>Incentive</Label>
                  <Input
                    type="number"
                    value={formData.incentive}
                    onChange={(e) => setFormData({...formData, incentive: parseFloat(e.target.value)})}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Bonus</Label>
                  <Input
                    type="number"
                    value={formData.bonus}
                    onChange={(e) => setFormData({...formData, bonus: parseFloat(e.target.value)})}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Allowances</Label>
                  <Input
                    type="number"
                    value={formData.allowances}
                    onChange={(e) => setFormData({...formData, allowances: parseFloat(e.target.value)})}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Deductions</Label>
                  <Input
                    type="number"
                    value={formData.deductions}
                    onChange={(e) => setFormData({...formData, deductions: parseFloat(e.target.value)})}
                  />
                </div>

                <div className="space-y-2">
                  <Label>PF Amount</Label>
                  <Input
                    type="number"
                    value={formData.pf_amount}
                    onChange={(e) => setFormData({...formData, pf_amount: parseFloat(e.target.value)})}
                  />
                </div>

                <div className="space-y-2">
                  <Label>ESI Amount</Label>
                  <Input
                    type="number"
                    value={formData.esi_amount}
                    onChange={(e) => setFormData({...formData, esi_amount: parseFloat(e.target.value)})}
                  />
                </div>

                <div className="space-y-2">
                  <Label>TDS Amount</Label>
                  <Input
                    type="number"
                    value={formData.tds_amount}
                    onChange={(e) => setFormData({...formData, tds_amount: parseFloat(e.target.value)})}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Status</Label>
                  <Select value={formData.status} onValueChange={(val) => setFormData({...formData, status: val})}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="processed">Processed</SelectItem>
                      <SelectItem value="paid">Paid</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="p-4 bg-slate-50 rounded-lg">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-slate-600">Gross Salary:</span>
                    <p className="text-lg font-bold text-slate-900">
                      ₹{((formData.base_salary || 0) + (formData.incentive || 0) + (formData.bonus || 0) + (formData.allowances || 0)).toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-600">Net Salary:</span>
                    <p className="text-lg font-bold text-green-600">
                      ₹{((formData.base_salary || 0) + (formData.incentive || 0) + (formData.bonus || 0) + (formData.allowances || 0) - (formData.deductions || 0) - (formData.pf_amount || 0) - (formData.esi_amount || 0) - (formData.tds_amount || 0)).toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" className="bg-indigo-600 hover:bg-indigo-700">
                  {editingItem ? 'Update' : 'Create'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600">Total Gross</p>
                <p className="text-2xl font-bold text-slate-900">₹{(totalGross / 100000).toFixed(2)}L</p>
              </div>
              <DollarSign className="w-8 h-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600">Total Net Payable</p>
                <p className="text-2xl font-bold text-green-600">₹{(totalNet / 100000).toFixed(2)}L</p>
              </div>
              <Users className="w-8 h-8 text-green-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600">Pending</p>
                <p className="text-2xl font-bold text-orange-600">{totalPending}</p>
              </div>
              <Calendar className="w-8 h-8 text-orange-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-white/10 backdrop-blur-md border-white/20">
        <CardHeader>
          <CardTitle className="text-white">Salary Records</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Month</TableHead>
                <TableHead>Base Salary</TableHead>
                <TableHead>Incentive</TableHead>
                <TableHead>Gross</TableHead>
                <TableHead>Deductions</TableHead>
                <TableHead>Net Salary</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {salaries.map((salary) => (
                <TableRow key={salary.id}>
                  <TableCell className="font-medium">{salary.employee_name}</TableCell>
                  <TableCell>{salary.month}</TableCell>
                  <TableCell>₹{(salary.base_salary || 0).toLocaleString()}</TableCell>
                  <TableCell>₹{(salary.incentive || 0).toLocaleString()}</TableCell>
                  <TableCell>₹{(salary.gross_salary || 0).toLocaleString()}</TableCell>
                  <TableCell>₹{((salary.deductions || 0) + (salary.pf_amount || 0) + (salary.esi_amount || 0) + (salary.tds_amount || 0)).toLocaleString()}</TableCell>
                  <TableCell className="font-semibold">₹{(salary.net_salary || 0).toLocaleString()}</TableCell>
                  <TableCell>
                    <Badge className={getStatusColor(salary.status)}>
                      {salary.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="icon" onClick={() => handleEdit(salary)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => deleteMutation.mutate(salary.id)}>
                        <Trash2 className="w-4 h-4 text-red-600" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}