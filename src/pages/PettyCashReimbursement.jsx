import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { usePermissions } from '@/components/rbac/PermissionsContext';
import { format } from 'date-fns';
import {
  Plus,
  Wallet,
  CheckCircle,
  XCircle,
  Clock,
  Receipt,
  Upload,
  FileText,
  AlertCircle,
  TrendingUp,
  Calendar,
  Sparkles
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { toast } from 'react-hot-toast';

export default function PettyCashReimbursement() {
  const { can, isAdmin } = usePermissions();
  const [user, setUser] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [aiSuggesting, setAiSuggesting] = useState(false);
  const [formData, setFormData] = useState({
    amount: '',
    expense_date: '',
    category: 'other',
    subcategory: '',
    purpose: '',
    project_id: '',
    department: '',
    receipt_url: '',
    gst_amount: 0,
    notes: ''
  });

  const queryClient = useQueryClient();

  React.useEffect(() => {
    const fetchUser = async () => {
      const userData = await base44.auth.me();
      setUser(userData);
    };
    fetchUser();
  }, []);

  const { data: reimbursements = [] } = useQuery({
    queryKey: ['petty-cash-reimbursements'],
    queryFn: () => base44.entities.PettyCashReimbursement.list('-created_date', 1000),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => base44.entities.Project.list('name', 100),
  });

  const myReimbursements = reimbursements.filter(r => r.employee_email === user?.email);
  const pendingApprovals = reimbursements.filter(r => r.status === 'submitted');
  const approvedPending = reimbursements.filter(r => r.status === 'approved');

  const createMutation = useMutation({
    mutationFn: async (data) => {
      // AI classification
      let aiClassification = null;
      try {
        const classifyResponse = await base44.functions.invoke('classifyTransaction', {
          description: data.purpose,
          amount: data.amount,
          vendor_name: data.subcategory,
          type: 'expense'
        });
        aiClassification = classifyResponse.data.classification;
        
        // Apply AI suggestions
        if (aiClassification && aiClassification.confidence > 70) {
          data.category = aiClassification.category;
          data.subcategory = aiClassification.subcategory;
          data.department = aiClassification.department;
        }
      } catch (e) {
        console.log('AI classification failed, proceeding without it');
      }

      return base44.entities.PettyCashReimbursement.create({
        ...data,
        employee_email: user.email,
        employee_name: user.full_name,
        ai_classification: aiClassification,
        status: 'submitted'
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['petty-cash-reimbursements'] });
      setDialogOpen(false);
      resetForm();
      toast.success('Reimbursement submitted successfully');
    },
  });

  const approveMutation = useMutation({
    mutationFn: ({ id }) => base44.entities.PettyCashReimbursement.update(id, {
      status: 'approved',
      approved_by: user.email,
      approved_date: new Date().toISOString()
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['petty-cash-reimbursements'] });
      toast.success('Reimbursement approved');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }) => base44.entities.PettyCashReimbursement.update(id, {
      status: 'rejected',
      approved_by: user.email,
      approved_date: new Date().toISOString(),
      rejection_reason: reason
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['petty-cash-reimbursements'] });
      toast.success('Reimbursement rejected');
    },
  });

  const markPaidMutation = useMutation({
    mutationFn: ({ id, payment_mode, payment_reference }) => 
      base44.entities.PettyCashReimbursement.update(id, {
        status: 'paid',
        payment_date: new Date().toISOString().split('T')[0],
        payment_mode,
        payment_reference
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['petty-cash-reimbursements'] });
      toast.success('Reimbursement marked as paid');
    },
  });

  const handleAISuggest = async () => {
    if (!formData.purpose) return;
    
    setAiSuggesting(true);
    try {
      const { data } = await base44.functions.invoke('autoCategorizeTran', {
        transaction_type: 'petty_cash',
        purpose: formData.purpose,
        description: formData.purpose,
        amount: formData.amount
      });

      if (data.success && data.suggestions) {
        const suggestions = data.suggestions;
        setFormData(prev => ({
          ...prev,
          category: suggestions.category || prev.category,
          subcategory: suggestions.subcategory || prev.subcategory,
          department: suggestions.department || prev.department
        }));
        toast.success('AI suggestions applied');
      }
    } catch (error) {
      console.error('AI suggestion failed:', error);
      toast.error('AI suggestion failed');
    } finally {
      setAiSuggesting(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    try {
      const uploadResponse = await base44.integrations.Core.UploadFile({ file });
      setFormData({ ...formData, receipt_url: uploadResponse.file_url });
      toast.success('Receipt uploaded');
    } catch (error) {
      toast.error('Upload failed: ' + error.message);
    }
    setUploading(false);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.receipt_url) {
      toast.error('Receipt upload is mandatory');
      return;
    }
    createMutation.mutate(formData);
  };

  const resetForm = () => {
    setFormData({
      amount: '',
      expense_date: '',
      category: 'other',
      subcategory: '',
      purpose: '',
      project_id: '',
      department: '',
      receipt_url: '',
      gst_amount: 0,
      notes: ''
    });
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'submitted': return 'bg-yellow-100 text-yellow-700';
      case 'approved': return 'bg-blue-100 text-blue-700';
      case 'rejected': return 'bg-red-100 text-red-700';
      case 'paid': return 'bg-green-100 text-green-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const totalPending = myReimbursements.filter(r => r.status === 'submitted' || r.status === 'approved').reduce((sum, r) => sum + (r.amount || 0), 0);
  const totalPaid = myReimbursements.filter(r => r.status === 'paid').reduce((sum, r) => sum + (r.amount || 0), 0);

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
            <Wallet className="w-8 h-8 text-indigo-600" />
            Petty Cash Reimbursement
          </h1>
          <p className="text-slate-600 mt-1">Submit and track employee out-of-pocket expenses</p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-indigo-600 hover:bg-indigo-700">
              <Plus className="w-4 h-4 mr-2" />
              Submit Reimbursement
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Submit Reimbursement Request</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex justify-end mb-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAISuggest}
                  disabled={aiSuggesting || !formData.purpose}
                  className="gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  {aiSuggesting ? 'AI Analyzing...' : 'AI Suggest Categories'}
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Amount *</Label>
                  <Input
                    type="number"
                    value={formData.amount}
                    onChange={(e) => setFormData({...formData, amount: parseFloat(e.target.value)})}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label>Expense Date *</Label>
                  <Input
                    type="date"
                    value={formData.expense_date}
                    onChange={(e) => setFormData({...formData, expense_date: e.target.value})}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label>Category *</Label>
                  <Select value={formData.category} onValueChange={(val) => setFormData({...formData, category: val})}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="travel">Travel</SelectItem>
                      <SelectItem value="food">Food & Meals</SelectItem>
                      <SelectItem value="supplies">Office Supplies</SelectItem>
                      <SelectItem value="transport">Transport</SelectItem>
                      <SelectItem value="courier">Courier</SelectItem>
                      <SelectItem value="emergency">Emergency</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Subcategory</Label>
                  <Input
                    value={formData.subcategory}
                    onChange={(e) => setFormData({...formData, subcategory: e.target.value})}
                    placeholder="e.g., Cab fare, Stationary"
                  />
                </div>

                <div className="space-y-2">
                  <Label>Project</Label>
                  <Select value={formData.project_id} onValueChange={(val) => setFormData({...formData, project_id: val})}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select project" />
                    </SelectTrigger>
                    <SelectContent>
                      {projects.map(p => (
                        <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Department</Label>
                  <Input
                    value={formData.department}
                    onChange={(e) => setFormData({...formData, department: e.target.value})}
                    placeholder="e.g., Sales, Marketing"
                  />
                </div>

                <div className="space-y-2">
                  <Label>GST Amount</Label>
                  <Input
                    type="number"
                    value={formData.gst_amount}
                    onChange={(e) => setFormData({...formData, gst_amount: parseFloat(e.target.value)})}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Purpose/Description *</Label>
                <Textarea
                  value={formData.purpose}
                  onChange={(e) => setFormData({...formData, purpose: e.target.value})}
                  placeholder="Describe the expense for AI suggestions..."
                  rows={3}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label>Receipt Upload * (Mandatory)</Label>
                <div className="flex gap-2 items-center">
                  <Input
                    type="file"
                    onChange={handleFileUpload}
                    accept="image/*,.pdf"
                    disabled={uploading}
                  />
                  {uploading && <span className="text-sm text-slate-500">Uploading...</span>}
                  {formData.receipt_url && <CheckCircle className="w-5 h-5 text-green-600" />}
                </div>
                {formData.receipt_url && (
                  <a href={formData.receipt_url} target="_blank" rel="noopener noreferrer" className="text-sm text-indigo-600 hover:underline flex items-center gap-1">
                    <FileText className="w-4 h-4" />
                    View uploaded receipt
                  </a>
                )}
              </div>

              <div className="space-y-2">
                <Label>Additional Notes</Label>
                <Textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({...formData, notes: e.target.value})}
                  rows={2}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" className="bg-indigo-600 hover:bg-indigo-700" disabled={!formData.receipt_url || createMutation.isPending}>
                  Submit for Approval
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
                <p className="text-sm text-slate-600">My Pending</p>
                <p className="text-2xl font-bold text-yellow-600">₹{(totalPending / 1000).toFixed(2)}K</p>
              </div>
              <Clock className="w-8 h-8 text-yellow-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600">My Reimbursed</p>
                <p className="text-2xl font-bold text-green-600">₹{(totalPaid / 1000).toFixed(2)}K</p>
              </div>
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
          </CardContent>
        </Card>

        {isAdmin && (
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-600">Pending Approvals</p>
                  <p className="text-2xl font-bold text-orange-600">{pendingApprovals.length}</p>
                </div>
                <AlertCircle className="w-8 h-8 text-orange-600" />
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Reimbursement Requests</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue={isAdmin ? "approvals" : "my"}>
            <TabsList>
              <TabsTrigger value="my">My Requests</TabsTrigger>
              {isAdmin && (
                <>
                  <TabsTrigger value="approvals">
                    <AlertCircle className="w-4 h-4 mr-2" />
                    Pending Approvals ({pendingApprovals.length})
                  </TabsTrigger>
                  <TabsTrigger value="approved">
                    Approved - Pay Pending ({approvedPending.length})
                  </TabsTrigger>
                  <TabsTrigger value="all">All Requests</TabsTrigger>
                </>
              )}
            </TabsList>

            <TabsContent value="my">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Purpose</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Receipt</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {myReimbursements.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>{item.expense_date ? format(new Date(item.expense_date), 'MMM dd, yyyy') : '-'}</TableCell>
                      <TableCell className="capitalize">{item.category?.replace('_', ' ')}</TableCell>
                      <TableCell className="max-w-xs truncate">{item.purpose}</TableCell>
                      <TableCell>₹{(item.amount || 0).toLocaleString()}</TableCell>
                      <TableCell>
                        {item.receipt_url && (
                          <a href={item.receipt_url} target="_blank" rel="noopener noreferrer">
                            <Receipt className="w-4 h-4 text-indigo-600" />
                          </a>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge className={getStatusColor(item.status)}>
                          {item.status}
                        </Badge>
                        {item.status === 'rejected' && item.rejection_reason && (
                          <p className="text-xs text-red-600 mt-1">{item.rejection_reason}</p>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {myReimbursements.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-slate-500">
                        No reimbursement requests yet
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TabsContent>

            {isAdmin && (
              <>
                <TabsContent value="approvals">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Purpose</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Receipt</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendingApprovals.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell>{item.employee_name}</TableCell>
                          <TableCell>{item.expense_date ? format(new Date(item.expense_date), 'MMM dd') : '-'}</TableCell>
                          <TableCell className="capitalize">{item.category}</TableCell>
                          <TableCell className="max-w-xs truncate">{item.purpose}</TableCell>
                          <TableCell>₹{(item.amount || 0).toLocaleString()}</TableCell>
                          <TableCell>
                            <a href={item.receipt_url} target="_blank" rel="noopener noreferrer">
                              <Button variant="ghost" size="icon">
                                <Receipt className="w-4 h-4 text-indigo-600" />
                              </Button>
                            </a>
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-2">
                              <Button 
                                size="sm" 
                                className="bg-green-600 hover:bg-green-700"
                                onClick={() => approveMutation.mutate({ id: item.id })}
                              >
                                <CheckCircle className="w-4 h-4 mr-1" />
                                Approve
                              </Button>
                              <Button 
                                size="sm" 
                                variant="destructive"
                                onClick={() => {
                                  const reason = prompt('Rejection reason:');
                                  if (reason) rejectMutation.mutate({ id: item.id, reason });
                                }}
                              >
                                <XCircle className="w-4 h-4 mr-1" />
                                Reject
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                      {pendingApprovals.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-slate-500">
                            No pending approvals
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TabsContent>

                <TabsContent value="approved">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Receipt</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {approvedPending.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell>{item.employee_name}</TableCell>
                          <TableCell>{item.expense_date ? format(new Date(item.expense_date), 'MMM dd') : '-'}</TableCell>
                          <TableCell className="capitalize">{item.category}</TableCell>
                          <TableCell>₹{(item.amount || 0).toLocaleString()}</TableCell>
                          <TableCell>
                            <a href={item.receipt_url} target="_blank" rel="noopener noreferrer">
                              <Button variant="ghost" size="icon">
                                <Receipt className="w-4 h-4" />
                              </Button>
                            </a>
                          </TableCell>
                          <TableCell>
                            <Button 
                              size="sm"
                              onClick={() => {
                                const mode = prompt('Payment mode (bank_transfer/cash/salary_adjustment):');
                                const ref = prompt('Payment reference:');
                                if (mode) markPaidMutation.mutate({ id: item.id, payment_mode: mode, payment_reference: ref });
                              }}
                            >
                              Mark as Paid
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                      {approvedPending.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center text-slate-500">
                            No approved pending reimbursements
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TabsContent>

                <TabsContent value="all">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reimbursements.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell>{item.employee_name}</TableCell>
                          <TableCell>{item.expense_date ? format(new Date(item.expense_date), 'MMM dd, yyyy') : '-'}</TableCell>
                          <TableCell className="capitalize">{item.category}</TableCell>
                          <TableCell>₹{(item.amount || 0).toLocaleString()}</TableCell>
                          <TableCell>
                            <Badge className={getStatusColor(item.status)}>
                              {item.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TabsContent>
              </>
            )}
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}