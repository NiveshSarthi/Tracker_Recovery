import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Plus,
  Users,
  DollarSign,
  Calendar,
  Download,
  Lock,
  CheckCircle,
  BarChart3,
  FileText,
  RefreshCw,
  Settings,
  Search,
  Mail,
  History,
  Wallet,
  Trash2,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  ChevronDown,
  ChevronUp,
  Clock,
  AlertCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import SalaryAdjustmentDialog from '@/components/salary/SalaryAdjustmentDialog';
import SalaryLockDialog from '@/components/salary/SalaryLockDialog';
import SalaryPolicyForm from '@/components/salary/SalaryPolicyForm';
import AdvanceManagementDialog from '@/components/salary/AdvanceManagementDialog';

export default function SalaryPage() {
  const [activeTab, setActiveTab] = useState('management');
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [selectedRecords, setSelectedRecords] = useState([]);
  const [adjustmentDialogOpen, setAdjustmentDialogOpen] = useState(false);
  const [lockDialogOpen, setLockDialogOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState(null);
  const [user, setUser] = useState(null);
  const [policyFormOpen, setPolicyFormOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [advanceDialogOpen, setAdvanceDialogOpen] = useState(false);
  const [isCalculating, setIsCalculating] = useState(false);
  const [expandedRows, setExpandedRows] = useState({});

  const queryClient = useQueryClient();

  const [isHRMember, setIsHRMember] = React.useState(false);
  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => base44.entities.Department.list(),
    enabled: !!user,
  });

  React.useEffect(() => {
    const fetchUser = async () => {
      const userData = await base44.auth.me();
      setUser(userData);
    };
    fetchUser();
  }, []);

  React.useEffect(() => {
    if (user && departments.length > 0) {
      const hrDept = departments.find(d => d.name?.toLowerCase().includes('hr'));
      setIsHRMember(user.role === 'admin' || (user.department_id && hrDept && user.department_id === hrDept.id));
    }
  }, [user, departments]);

  // Auto-calculate on mount and month change
  React.useEffect(() => {
    if (user && activeTab === 'management') {
      const autoCalc = async () => {
        setIsCalculating(true);
        try {
          await base44.functions.invoke('calculateMonthlySalary', { month: selectedMonth });
          await queryClient.refetchQueries(['salary-records', selectedMonth]);
        } catch (error) {
          console.error('Auto-calc failed:', error);
        } finally {
          setIsCalculating(false);
        }
      };
      autoCalc();
    }
  }, [selectedMonth, user, activeTab, queryClient]);

  // Fetch real-time attendance data
  const { data: attendanceRecords = [] } = useQuery({
    queryKey: ['attendance-records-salary', selectedMonth],
    queryFn: () => base44.entities.Attendance.filter({
      date: { $gte: `${selectedMonth}-01`, $lte: `${selectedMonth}-31` }
    }),
    enabled: !!user,
    refetchInterval: 10000
  });

  const { data: salaries = [], isLoading: salariesLoading } = useQuery({
    queryKey: ['salary-records', selectedMonth],
    queryFn: () => base44.entities.SalaryRecord.filter({ month: selectedMonth }, '-employee_name'),
    enabled: !!user,
    refetchInterval: 30000
  });

  const { data: allPolicies = [] } = useQuery({
    queryKey: ['all-policies-management'],
    queryFn: () => base44.entities.SalaryPolicy.list(),
    enabled: !!user,
    refetchInterval: 30000
  });

  const { data: adjustments = [] } = useQuery({
    queryKey: ['salary-adjustments', selectedMonth],
    queryFn: () => base44.entities.SalaryAdjustment.filter({ month: selectedMonth }),
    enabled: !!user,
    refetchInterval: 30000
  });

  const { data: policies = [], isLoading: policiesLoading } = useQuery({
    queryKey: ['salary-policies'],
    queryFn: () => base44.entities.SalaryPolicy.list('-updated_date'),
    enabled: activeTab === 'policies'
  });

  const { data: teamData } = useQuery({
    queryKey: ['team-data-salary'],
    queryFn: async () => {
      const response = await base44.functions.invoke('getDashboardUsers');
      return response.data;
    },
    enabled: (activeTab === 'policies' || advanceDialogOpen) && isHRMember,
  });

  const usersFromEntity = teamData?.users || [];
  const invitations = teamData?.invitations || [];

  const allUsers = React.useMemo(() => [
    ...usersFromEntity,
    ...invitations
      .filter(inv => inv.status === 'accepted')
      .filter(inv => !usersFromEntity.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
      .map(inv => ({
        id: inv.id,
        email: inv.email,
        full_name: inv.full_name || inv.email?.split('@')[0],
      }))
  ], [usersFromEntity, invitations]);

  const { data: leaveTypes = [] } = useQuery({
    queryKey: ['leave-types'],
    queryFn: () => base44.entities.LeaveType.list('name'),
    enabled: activeTab === 'policies'
  });

  // Mutations
  const approveMutation = useMutation({
    mutationFn: async (recordIds) => {
      for (const id of recordIds) {
        await base44.entities.SalaryRecord.update(id, {
          status: 'approved',
          approved_by: user?.email,
          approved_at: new Date().toISOString()
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['salary-records']);
      setSelectedRecords([]);
      toast.success('Salaries approved');
    }
  });

  const markAsPaidMutation = useMutation({
    mutationFn: async (recordIds) => {
      for (const id of recordIds) {
        await base44.functions.invoke('processAdvanceRecovery', { salary_record_id: id });
        await base44.entities.SalaryRecord.update(id, {
          status: 'paid',
          payment_date: new Date().toISOString().split('T')[0]
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['salary-records']);
      setSelectedRecords([]);
      toast.success('Marked as paid');
    }
  });

  const deleteSalaryMutation = useMutation({
    mutationFn: async (recordId) => {
      await base44.entities.SalaryRecord.delete(recordId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['salary-records']);
      toast.success('Salary record deleted');
    }
  });

  const generateSlipMutation = useMutation({
    mutationFn: async (recordId) => {
      const response = await base44.functions.invoke('generateSalarySlip', { 
        salary_record_id: recordId 
      });
      return response.data;
    },
    onSuccess: (data) => {
      const byteCharacters = atob(data.pdf_base64);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = data.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      toast.success('Salary slip downloaded');
    }
  });

  const emailSlipMutation = useMutation({
    mutationFn: async (recordId) => {
      const salary = salaries.find(s => s.id === recordId);
      await base44.functions.invoke('generateSalarySlip', { 
        salary_record_id: recordId 
      });
      
      await base44.integrations.Core.SendEmail({
        to: salary.employee_email,
        subject: `Salary Slip - ${salary.month}`,
        body: `Dear ${salary.employee_name},\n\nPlease find your salary slip for ${salary.month} attached.\n\nNet Salary: ₹${salary.net_salary?.toLocaleString()}\n\nRegards,\nHR Team`
      });
    },
    onSuccess: () => {
      toast.success('Salary slip emailed');
    }
  });

  const recalculateMutation = useMutation({
    mutationFn: async () => {
      const result = await base44.functions.invoke('calculateMonthlySalary', { month: selectedMonth });
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['salary-records', selectedMonth]);
      toast.success('Salaries recalculated');
    },
    onError: (error) => {
      toast.error('Calculation failed: ' + error.message);
    }
  });

  const deletePolicyMutation = useMutation({
    mutationFn: (id) => base44.entities.SalaryPolicy.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries(['salary-policies']);
      toast.success('Policy deleted');
    }
  });

  const exportCSVMutation = useMutation({
    mutationFn: async () => {
      const headers = [
        'Employee Name', 'Email', 'Month', 'Total Days', 'Present', 'Absent (Unpaid)', 
        'Week Off', 'Paid Leave', 'Unpaid Leave', 'Half Days', 'Not Marked',
        'Base Salary', 'Adjustments', 'Gross', 'Deductions', 'Net Salary', 'CTC', 'Status'
      ];

      const rows = filteredSalaries.map(s => {
        const calc = calculateEmployeeSalary(s.employee_email);
        return [
          s.employee_name, s.employee_email, s.month,
          calc.totalDays, calc.effectivePresent, calc.unpaidAbsent,
          calc.weekoff, calc.paidLeave, s.unpaid_leave_days || 0,
          calc.halfDay, calc.notMarked,
          calc.baseSalary, calc.adjustments, calc.gross,
          calc.totalDeductions, calc.net, calc.ctc, s.status
        ];
      });

      const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `salary_${selectedMonth}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    },
    onSuccess: () => toast.success('CSV exported')
  });

  // Real-time salary calculation from attendance
  const calculateEmployeeSalary = React.useCallback((employeeEmail) => {
    const policy = allPolicies.find(p => p.user_email === employeeEmail && p.is_active);
    const salary = salaries.find(s => s.employee_email === employeeEmail);
    const empAttendance = attendanceRecords.filter(a => a.user_email === employeeEmail);
    
    const [year, month] = selectedMonth.split('-');
    const totalDays = new Date(parseInt(year), parseInt(month), 0).getDate();
    
    // Count attendance types from actual records
    const present = empAttendance.filter(a => ['present', 'checked_out', 'work_from_home'].includes(a.status)).length;
    const absent = empAttendance.filter(a => a.status === 'absent').length;
    const halfDay = empAttendance.filter(a => a.status === 'half_day').length;
    const paidLeave = empAttendance.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;
    const weekoff = empAttendance.filter(a => a.status === 'weekoff').length;
    const holiday = empAttendance.filter(a => a.status === 'holiday').length;
    const late = empAttendance.filter(a => a.is_late).length;
    
    // First absent is paid, rest are unpaid
    const paidAbsent = Math.min(absent, 1);
    const unpaidAbsent = Math.max(0, absent - 1);
    const effectivePresent = present + paidAbsent;
    
    // Calculate paid days
    const paidDays = present + weekoff + holiday + paidLeave + paidAbsent + (halfDay * 0.5);
    
    // Not marked days
    const notMarked = totalDays - empAttendance.length;
    
    if (!policy) {
      return {
        totalDays, present, absent, unpaidAbsent, effectivePresent, halfDay, paidLeave,
        weekoff, holiday, late, paidDays, notMarked,
        baseSalary: salary?.base_earned_salary || 0,
        adjustments: 0, gross: 0, totalDeductions: 0, net: salary?.net_salary || 0, ctc: 0
      };
    }
    
    // Calculate base salary components (pro-rated)
    const basicPerDay = (policy.basic_salary || 0) / totalDays;
    const hraPerDay = (policy.hra || 0) / totalDays;
    const taPerDay = (policy.travelling_allowance || 0) / totalDays;
    const ceaPerDay = (policy.children_education_allowance || 0) / totalDays;
    const fiPerDay = (policy.fixed_incentive || 0) / totalDays;
    
    const earnedBasic = Math.round(basicPerDay * paidDays);
    const earnedHra = Math.round(hraPerDay * paidDays);
    const earnedTa = Math.round(taPerDay * paidDays);
    const earnedCea = Math.round(ceaPerDay * paidDays);
    const earnedFi = Math.round(fiPerDay * paidDays);
    const empIncentive = policy.employer_incentive || 0; // Fixed, not pro-rated
    
    const baseSalary = earnedBasic + earnedHra + earnedTa + earnedCea + earnedFi + empIncentive;
    
    // Adjustments
    const adjustments = (salary?.incentive || 0) + (salary?.bonus || 0) + 
                       (salary?.overtime_amount || 0) + (salary?.reimbursement || 0) + 
                       (salary?.allowances || 0);
    
    const gross = baseSalary + adjustments;
    
    // Statutory deductions
    const empPF = policy.employee_pf_percentage > 0
      ? Math.round(baseSalary * policy.employee_pf_percentage / 100)
      : (policy.employee_pf_fixed || 0);
    const empESI = policy.employee_esi_percentage > 0
      ? Math.round(baseSalary * policy.employee_esi_percentage / 100)
      : (policy.employee_esi_fixed || 0);
    const lwf = policy.labour_welfare_employee || 0;
    
    // Other deductions
    const latePenalty = late * (policy.late_penalty_per_minute || 0) * 10; // Assuming avg 10 min late
    const absentDeduction = unpaidAbsent * (baseSalary / totalDays);
    
    const totalDeductions = empPF + empESI + lwf + latePenalty + absentDeduction +
                           (salary?.advance_recovery || 0) + (salary?.other_deductions || 0);
    
    const net = gross - totalDeductions;
    
    // CTC calculation
    const monthlyGross = (policy.basic_salary || 0) + (policy.hra || 0) + 
                        (policy.travelling_allowance || 0) + (policy.children_education_allowance || 0) + 
                        (policy.fixed_incentive || 0);
    const empPFCtc = policy.employer_pf_percentage > 0 
      ? Math.round(monthlyGross * policy.employer_pf_percentage / 100)
      : (policy.employer_pf_fixed || 0);
    const empESICtc = policy.employer_esi_percentage > 0
      ? Math.round(monthlyGross * policy.employer_esi_percentage / 100)
      : (policy.employer_esi_fixed || 0);
    const exGratia = policy.ex_gratia_percentage > 0
      ? Math.round((policy.basic_salary || 0) * policy.ex_gratia_percentage / 100)
      : (policy.ex_gratia_fixed || 0);
    const ctc = monthlyGross + empPFCtc + empESICtc + (policy.labour_welfare_employer || 0) + 
                exGratia + (policy.employer_incentive || 0);
    
    return {
      totalDays, present, absent, unpaidAbsent, effectivePresent, halfDay, paidLeave,
      weekoff, holiday, late, paidDays, notMarked,
      baseSalary, earnedBasic, earnedHra, earnedTa, earnedCea, earnedFi, empIncentive,
      adjustments, gross, empPF, empESI, lwf, latePenalty, absentDeduction,
      totalDeductions, net, ctc,
      policy
    };
  }, [allPolicies, salaries, attendanceRecords, selectedMonth]);

  const handleSelectRecord = (recordId) => {
    setSelectedRecords(prev => 
      prev.includes(recordId) ? prev.filter(id => id !== recordId) : [...prev, recordId]
    );
  };

  const handleSelectAll = () => {
    if (selectedRecords.length === filteredSalaries.length) {
      setSelectedRecords([]);
    } else {
      setSelectedRecords(filteredSalaries.map(s => s.id));
    }
  };

  // Calculate totals
  const totals = React.useMemo(() => {
    let gross = 0, net = 0, deductions = 0;
    filteredSalaries.forEach(s => {
      const calc = calculateEmployeeSalary(s.employee_email);
      gross += calc.gross;
      net += calc.net;
      deductions += calc.totalDeductions;
    });
    return { gross, net, deductions };
  }, [filteredSalaries, calculateEmployeeSalary]);

  const filteredSalaries = salaries.filter(salary => {
    const matchesSearch = searchQuery === '' || 
      salary.employee_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      salary.employee_email?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || salary.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const lockedCount = salaries.filter(s => s.locked).length;
  const pendingCount = salaries.filter(s => s.status === 'draft' || s.status === 'locked').length;

  if (!isHRMember) {
    return (
      <div className="flex flex-col items-center justify-center h-[80vh]">
        <Lock className="w-16 h-16 text-red-500 mb-4" />
        <h1 className="text-2xl font-bold">Access Restricted</h1>
        <p className="text-slate-500">Only admin and HR can access salary management.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      {/* Hero Header */}
      <div className="relative overflow-hidden bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 text-white">
        <div className="absolute inset-0 bg-black/10" />
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGRlZnM+PHBhdHRlcm4gaWQ9ImdyaWQiIHdpZHRoPSI2MCIgaGVpZ2h0PSI2MCIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+PHBhdGggZD0iTSAxMCAwIEwgMCAwIDAgMTAiIGZpbGw9Im5vbmUiIHN0cm9rZT0id2hpdGUiIHN0cm9rZS1vcGFjaXR5PSIwLjEiIHN0cm9rZS13aWR0aD0iMSIvPjwvcGF0dGVybj48L2RlZnM+PHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0idXJsKCNncmlkKSIvPjwvc3ZnPg==')] opacity-20" />
        
        <div className="relative max-w-[1800px] mx-auto px-6 lg:px-8 py-8">
          <div className="flex items-center gap-4 mb-6">
            <div className="p-4 bg-white/20 backdrop-blur-lg rounded-2xl">
              <DollarSign className="w-10 h-10" />
            </div>
            <div>
              <h1 className="text-4xl font-bold">Salary Management</h1>
              <p className="text-white/90 mt-1">Real-time payroll powered by attendance data</p>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white/20 backdrop-blur-lg rounded-2xl border border-white/30 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-white/80 text-sm font-medium">Gross Payroll</p>
                  <p className="text-3xl font-bold mt-1">₹{(totals.gross / 100000).toFixed(2)}L</p>
                </div>
                <TrendingUp className="w-8 h-8 text-white/60" />
              </div>
            </div>

            <div className="bg-white/20 backdrop-blur-lg rounded-2xl border border-white/30 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-white/80 text-sm font-medium">Net Payable</p>
                  <p className="text-3xl font-bold mt-1">₹{(totals.net / 100000).toFixed(2)}L</p>
                </div>
                <CheckCircle className="w-8 h-8 text-white/60" />
              </div>
            </div>

            <div className="bg-white/20 backdrop-blur-lg rounded-2xl border border-white/30 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-white/80 text-sm font-medium">Locked</p>
                  <p className="text-3xl font-bold mt-1">{lockedCount}</p>
                </div>
                <Lock className="w-8 h-8 text-white/60" />
              </div>
            </div>

            <div className="bg-white/20 backdrop-blur-lg rounded-2xl border border-white/30 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-white/80 text-sm font-medium">Pending</p>
                  <p className="text-3xl font-bold mt-1">{pendingCount}</p>
                </div>
                <Clock className="w-8 h-8 text-white/60" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1800px] mx-auto px-6 lg:px-8 py-8 -mt-8 relative z-10">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="bg-white/80 backdrop-blur-xl border border-white/50 shadow-xl p-1.5 rounded-2xl">
            <TabsTrigger value="management" className="rounded-xl gap-2 data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-600 data-[state=active]:to-purple-600 data-[state=active]:text-white">
              <Users className="w-4 h-4" />
              Payroll
            </TabsTrigger>
            <TabsTrigger value="policies" className="rounded-xl gap-2 data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-600 data-[state=active]:to-purple-600 data-[state=active]:text-white">
              <Settings className="w-4 h-4" />
              Policies
            </TabsTrigger>
          </TabsList>

          {/* Payroll Management */}
          <TabsContent value="management" className="space-y-6">
            {isCalculating && (
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-200 rounded-2xl p-4 flex items-center gap-3 shadow-lg">
                <RefreshCw className="w-6 h-6 text-blue-600 animate-spin" />
                <div>
                  <div className="font-semibold text-blue-900">Calculating Salaries...</div>
                  <div className="text-sm text-blue-700">Processing real-time attendance data</div>
                </div>
              </div>
            )}

            {/* Controls */}
            <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-white/50 shadow-xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Input
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => {
                      setSelectedMonth(e.target.value);
                      setSelectedRecords([]);
                    }}
                    className="w-48 border-2"
                  />
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                    <Input
                      placeholder="Search employees..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10 w-64 border-2"
                    />
                  </div>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-40 border-2">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="locked">Locked</SelectItem>
                      <SelectItem value="approved">Approved</SelectItem>
                      <SelectItem value="paid">Paid</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => recalculateMutation.mutate()}
                    disabled={recalculateMutation.isPending || isCalculating}
                    className="gap-2 border-2"
                  >
                    <RefreshCw className={`w-4 h-4 ${recalculateMutation.isPending ? 'animate-spin' : ''}`} />
                    Recalculate
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => exportCSVMutation.mutate()}
                    className="gap-2 border-2"
                  >
                    <Download className="w-4 h-4" />
                    Export CSV
                  </Button>
                </div>
              </div>

              {selectedRecords.length > 0 && (
                <div className="mt-4 flex items-center justify-between bg-indigo-50 rounded-xl p-4 border-2 border-indigo-200">
                  <Badge className="bg-indigo-600 text-white text-base px-4 py-2">
                    {selectedRecords.length} selected
                  </Badge>
                  <div className="flex gap-2">
                    <Button 
                      variant="outline"
                      onClick={() => setLockDialogOpen(true)}
                      className="gap-2"
                    >
                      <Lock className="w-4 h-4" />
                      Lock
                    </Button>
                    <Button 
                      onClick={() => approveMutation.mutate(selectedRecords)}
                      className="bg-blue-600 hover:bg-blue-700 gap-2"
                    >
                      <CheckCircle className="w-4 h-4" />
                      Approve
                    </Button>
                    <Button 
                      onClick={() => markAsPaidMutation.mutate(selectedRecords)}
                      className="bg-green-600 hover:bg-green-700 gap-2"
                    >
                      <DollarSign className="w-4 h-4" />
                      Mark Paid
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Salary Cards */}
            <div className="space-y-4">
              {salariesLoading ? (
                <div className="text-center py-12 text-slate-500">Loading salaries...</div>
              ) : filteredSalaries.length === 0 ? (
                <Card className="bg-white/80 backdrop-blur-xl border-2">
                  <CardContent className="p-12 text-center">
                    <AlertCircle className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                    <p className="text-slate-500">
                      {salaries.length === 0 
                        ? 'No salary records found. Click "Recalculate" to generate.'
                        : 'No matching records found.'}
                    </p>
                  </CardContent>
                </Card>
              ) : (
                filteredSalaries.map((salary) => {
                  const calc = calculateEmployeeSalary(salary.employee_email);
                  const isExpanded = expandedRows[salary.id];
                  
                  return (
                    <Card key={salary.id} className="bg-white/80 backdrop-blur-xl border-2 border-white/50 shadow-xl hover:shadow-2xl transition-all overflow-hidden">
                      <div className="p-6">
                        <div className="flex items-start justify-between">
                          <div className="flex items-start gap-4 flex-1">
                            <Checkbox
                              checked={selectedRecords.includes(salary.id)}
                              onCheckedChange={() => handleSelectRecord(salary.id)}
                              disabled={salary.locked}
                              className="mt-1"
                            />
                            
                            <div className="flex-1">
                              {/* Employee Info */}
                              <div className="flex items-start justify-between mb-4">
                                <div>
                                  <div className="flex items-center gap-3">
                                    <h3 className="text-xl font-bold text-slate-900">{salary.employee_name}</h3>
                                    <Badge className={
                                      salary.status === 'paid' ? 'bg-green-100 text-green-700 border-green-300' :
                                      salary.status === 'approved' ? 'bg-blue-100 text-blue-700 border-blue-300' :
                                      salary.status === 'locked' ? 'bg-orange-100 text-orange-700 border-orange-300' :
                                      'bg-slate-100 text-slate-700'
                                    }>
                                      {salary.locked && <Lock className="w-3 h-3 mr-1" />}
                                      {salary.status}
                                    </Badge>
                                  </div>
                                  <p className="text-sm text-slate-500">{salary.employee_email}</p>
                                </div>

                                <div className="text-right">
                                  <p className="text-sm text-slate-500">Net Salary</p>
                                  <p className="text-3xl font-bold bg-gradient-to-r from-green-600 to-emerald-600 bg-clip-text text-transparent">
                                    ₹{calc.net.toLocaleString()}
                                  </p>
                                </div>
                              </div>

                              {/* Attendance Summary */}
                              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
                                <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl p-3 border border-green-200">
                                  <p className="text-xs text-green-700 font-medium">Present</p>
                                  <p className="text-2xl font-bold text-green-900">{calc.effectivePresent}</p>
                                </div>
                                <div className="bg-gradient-to-br from-red-50 to-rose-50 rounded-xl p-3 border border-red-200">
                                  <p className="text-xs text-red-700 font-medium">Absent (Unpaid)</p>
                                  <p className="text-2xl font-bold text-red-900">{calc.unpaidAbsent}</p>
                                </div>
                                <div className="bg-gradient-to-br from-orange-50 to-amber-50 rounded-xl p-3 border border-orange-200">
                                  <p className="text-xs text-orange-700 font-medium">Week Off</p>
                                  <p className="text-2xl font-bold text-orange-900">{calc.weekoff}</p>
                                </div>
                                <div className="bg-gradient-to-br from-purple-50 to-violet-50 rounded-xl p-3 border border-purple-200">
                                  <p className="text-xs text-purple-700 font-medium">Paid Leave</p>
                                  <p className="text-2xl font-bold text-purple-900">{calc.paidLeave}</p>
                                </div>
                                <div className="bg-gradient-to-br from-slate-50 to-gray-50 rounded-xl p-3 border border-slate-200">
                                  <p className="text-xs text-slate-700 font-medium">Not Marked</p>
                                  <p className="text-2xl font-bold text-slate-900">{calc.notMarked}</p>
                                </div>
                              </div>

                              {/* Salary Breakdown */}
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                                <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-4 border-2 border-blue-200">
                                  <div className="flex items-center justify-between mb-2">
                                    <p className="text-sm font-semibold text-blue-900">Base Salary</p>
                                    <ArrowUpRight className="w-4 h-4 text-blue-600" />
                                  </div>
                                  <p className="text-2xl font-bold text-blue-900">₹{calc.baseSalary.toLocaleString()}</p>
                                  <p className="text-xs text-blue-600 mt-1">{calc.paidDays.toFixed(1)} paid days</p>
                                </div>

                                <div className="bg-gradient-to-br from-amber-50 to-yellow-50 rounded-xl p-4 border-2 border-amber-200">
                                  <div className="flex items-center justify-between mb-2">
                                    <p className="text-sm font-semibold text-amber-900">Adjustments</p>
                                    <Plus className="w-4 h-4 text-amber-600" />
                                  </div>
                                  <p className="text-2xl font-bold text-amber-900">₹{calc.adjustments.toLocaleString()}</p>
                                  <p className="text-xs text-amber-600 mt-1">Bonus, Incentives, etc.</p>
                                </div>

                                <div className="bg-gradient-to-br from-red-50 to-rose-50 rounded-xl p-4 border-2 border-red-200">
                                  <div className="flex items-center justify-between mb-2">
                                    <p className="text-sm font-semibold text-red-900">Deductions</p>
                                    <ArrowDownRight className="w-4 h-4 text-red-600" />
                                  </div>
                                  <p className="text-2xl font-bold text-red-900">₹{calc.totalDeductions.toLocaleString()}</p>
                                  <p className="text-xs text-red-600 mt-1">PF, ESI, Penalties, etc.</p>
                                </div>
                              </div>

                              {/* Expand/Collapse Button */}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setExpandedRows(prev => ({ ...prev, [salary.id]: !prev[salary.id] }))}
                                className="w-full text-indigo-600 hover:bg-indigo-50"
                              >
                                {isExpanded ? (
                                  <>
                                    <ChevronUp className="w-4 h-4 mr-2" />
                                    Hide Details
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="w-4 h-4 mr-2" />
                                    View Detailed Breakdown
                                  </>
                                )}
                              </Button>

                              {/* Expanded Details */}
                              {isExpanded && calc.policy && (
                                <div className="mt-4 p-4 bg-slate-50 rounded-xl border-2 border-slate-200 space-y-4">
                                  {/* Base Components */}
                                  <div>
                                    <h4 className="font-semibold text-slate-900 mb-2 flex items-center gap-2">
                                      <BarChart3 className="w-4 h-4" />
                                      Salary Components ({calc.paidDays.toFixed(1)}/{calc.totalDays} days)
                                    </h4>
                                    <div className="grid grid-cols-2 gap-2 text-sm">
                                      {calc.earnedBasic > 0 && (
                                        <div className="flex justify-between bg-white p-2 rounded">
                                          <span className="text-slate-600">Basic</span>
                                          <span className="font-semibold">₹{calc.earnedBasic.toLocaleString()}</span>
                                        </div>
                                      )}
                                      {calc.earnedHra > 0 && (
                                        <div className="flex justify-between bg-white p-2 rounded">
                                          <span className="text-slate-600">HRA</span>
                                          <span className="font-semibold">₹{calc.earnedHra.toLocaleString()}</span>
                                        </div>
                                      )}
                                      {calc.earnedTa > 0 && (
                                        <div className="flex justify-between bg-white p-2 rounded">
                                          <span className="text-slate-600">Travel Allowance</span>
                                          <span className="font-semibold">₹{calc.earnedTa.toLocaleString()}</span>
                                        </div>
                                      )}
                                      {calc.earnedCea > 0 && (
                                        <div className="flex justify-between bg-white p-2 rounded">
                                          <span className="text-slate-600">Child Education</span>
                                          <span className="font-semibold">₹{calc.earnedCea.toLocaleString()}</span>
                                        </div>
                                      )}
                                      {calc.earnedFi > 0 && (
                                        <div className="flex justify-between bg-white p-2 rounded">
                                          <span className="text-slate-600">Fixed Incentive</span>
                                          <span className="font-semibold">₹{calc.earnedFi.toLocaleString()}</span>
                                        </div>
                                      )}
                                      {calc.empIncentive > 0 && (
                                        <div className="flex justify-between bg-white p-2 rounded">
                                          <span className="text-slate-600">Employer Incentive</span>
                                          <span className="font-semibold">₹{calc.empIncentive.toLocaleString()}</span>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Deductions Breakdown */}
                                  <div>
                                    <h4 className="font-semibold text-slate-900 mb-2 flex items-center gap-2">
                                      <ArrowDownRight className="w-4 h-4 text-red-600" />
                                      Deductions Breakdown
                                    </h4>
                                    <div className="grid grid-cols-2 gap-2 text-sm">
                                      {calc.empPF > 0 && (
                                        <div className="flex justify-between bg-white p-2 rounded">
                                          <span className="text-slate-600">PF (Employee)</span>
                                          <span className="font-semibold text-red-600">-₹{calc.empPF.toLocaleString()}</span>
                                        </div>
                                      )}
                                      {calc.empESI > 0 && (
                                        <div className="flex justify-between bg-white p-2 rounded">
                                          <span className="text-slate-600">ESI (Employee)</span>
                                          <span className="font-semibold text-red-600">-₹{calc.empESI.toLocaleString()}</span>
                                        </div>
                                      )}
                                      {calc.lwf > 0 && (
                                        <div className="flex justify-between bg-white p-2 rounded">
                                          <span className="text-slate-600">LWF</span>
                                          <span className="font-semibold text-red-600">-₹{calc.lwf.toLocaleString()}</span>
                                        </div>
                                      )}
                                      {calc.latePenalty > 0 && (
                                        <div className="flex justify-between bg-white p-2 rounded">
                                          <span className="text-slate-600">Late Penalty</span>
                                          <span className="font-semibold text-red-600">-₹{Math.round(calc.latePenalty).toLocaleString()}</span>
                                        </div>
                                      )}
                                      {calc.absentDeduction > 0 && (
                                        <div className="flex justify-between bg-white p-2 rounded">
                                          <span className="text-slate-600">Absent Deduction</span>
                                          <span className="font-semibold text-red-600">-₹{Math.round(calc.absentDeduction).toLocaleString()}</span>
                                        </div>
                                      )}
                                      {(salary.advance_recovery || 0) > 0 && (
                                        <div className="flex justify-between bg-white p-2 rounded">
                                          <span className="text-slate-600">Advance Recovery</span>
                                          <span className="font-semibold text-orange-600">-₹{salary.advance_recovery.toLocaleString()}</span>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* CTC Info */}
                                  <div className="bg-gradient-to-r from-purple-50 to-pink-50 rounded-xl p-4 border-2 border-purple-200">
                                    <div className="flex justify-between items-center">
                                      <div>
                                        <p className="text-sm text-purple-700 font-medium">Monthly CTC</p>
                                        <p className="text-xl font-bold text-purple-900">₹{calc.ctc.toLocaleString()}</p>
                                      </div>
                                      <div className="text-right">
                                        <p className="text-sm text-purple-700 font-medium">Annual CTC</p>
                                        <p className="text-xl font-bold text-purple-900">₹{((calc.ctc * 12) / 100000).toFixed(2)}L</p>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* Actions */}
                              <div className="mt-4 flex flex-wrap gap-2">
                                <Button 
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setCurrentRecord(salary);
                                    setAdjustmentDialogOpen(true);
                                  }}
                                  className="gap-2"
                                >
                                  <Plus className="w-4 h-4" />
                                  Adjustment
                                </Button>
                                <Button 
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedEmployee(salary.employee_email);
                                    setAdvanceDialogOpen(true);
                                  }}
                                  className="gap-2"
                                >
                                  <Wallet className="w-4 h-4" />
                                  Advance
                                </Button>
                                <Button 
                                  variant="outline"
                                  size="sm"
                                  onClick={() => generateSlipMutation.mutate(salary.id)}
                                  disabled={generateSlipMutation.isPending}
                                  className="gap-2"
                                >
                                  <FileText className="w-4 h-4" />
                                  Slip
                                </Button>
                                <Button 
                                  variant="outline"
                                  size="sm"
                                  onClick={() => emailSlipMutation.mutate(salary.id)}
                                  disabled={emailSlipMutation.isPending}
                                  className="gap-2"
                                >
                                  <Mail className="w-4 h-4" />
                                  Email
                                </Button>
                                <Button 
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedEmployee(salary.employee_email);
                                    setHistoryDialogOpen(true);
                                  }}
                                  className="gap-2"
                                >
                                  <History className="w-4 h-4" />
                                  History
                                </Button>
                                <Button 
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    if (confirm(`Delete ${salary.employee_name}'s record?`)) {
                                      deleteSalaryMutation.mutate(salary.id);
                                    }
                                  }}
                                  disabled={salary.locked}
                                  className="gap-2 text-red-600 hover:bg-red-50"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          </TabsContent>

          {/* Policies Tab */}
          <TabsContent value="policies" className="space-y-6">
            <div className="flex justify-end">
              <Button 
                onClick={() => {
                  setEditingPolicy(null);
                  setPolicyFormOpen(true);
                }}
                className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 gap-2 shadow-lg"
              >
                <Plus className="w-4 h-4" />
                Create Policy
              </Button>
            </div>

            <div className="grid gap-4">
              {policiesLoading ? (
                <div className="text-center py-12">Loading policies...</div>
              ) : policies.length === 0 ? (
                <Card>
                  <CardContent className="p-12 text-center">
                    <Settings className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                    <p className="text-slate-500">No policies found. Create one to get started.</p>
                  </CardContent>
                </Card>
              ) : (
                policies.map((policy) => {
                  const user = allUsers.find(u => u.email === policy.user_email);
                  const monthlyGross = (policy.basic_salary || 0) + (policy.hra || 0) + 
                                     (policy.travelling_allowance || 0) + (policy.children_education_allowance || 0) + 
                                     (policy.fixed_incentive || 0);
                  const empPF = policy.employer_pf_percentage > 0 
                    ? Math.round(monthlyGross * policy.employer_pf_percentage / 100)
                    : (policy.employer_pf_fixed || 0);
                  const empESI = policy.employer_esi_percentage > 0
                    ? Math.round(monthlyGross * policy.employer_esi_percentage / 100)
                    : (policy.employer_esi_fixed || 0);
                  const exGratia = policy.ex_gratia_percentage > 0
                    ? Math.round((policy.basic_salary || 0) * policy.ex_gratia_percentage / 100)
                    : (policy.ex_gratia_fixed || 0);
                  const ctc = monthlyGross + empPF + empESI + (policy.labour_welfare_employer || 0) + 
                             exGratia + (policy.employer_incentive || 0);
                  
                  return (
                    <Card key={policy.id} className="bg-white/80 backdrop-blur-xl border-2 shadow-lg hover:shadow-xl transition-all">
                      <CardContent className="p-6">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-3 mb-4">
                              <div className="p-3 bg-gradient-to-br from-indigo-100 to-purple-100 rounded-xl">
                                <Users className="w-6 h-6 text-indigo-600" />
                              </div>
                              <div>
                                <h3 className="text-lg font-bold text-slate-900">{user?.full_name || 'Unknown'}</h3>
                                <p className="text-sm text-slate-500">{policy.user_email}</p>
                              </div>
                              <Badge className={policy.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-700'}>
                                {policy.is_active ? 'Active' : 'Inactive'}
                              </Badge>
                            </div>

                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                              <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-lg p-3 border border-blue-200">
                                <p className="text-xs text-blue-700 font-medium">Monthly Gross</p>
                                <p className="text-xl font-bold text-blue-900">₹{monthlyGross.toLocaleString()}</p>
                              </div>
                              <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-lg p-3 border border-purple-200">
                                <p className="text-xs text-purple-700 font-medium">Monthly CTC</p>
                                <p className="text-xl font-bold text-purple-900">₹{ctc.toLocaleString()}</p>
                              </div>
                              <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-lg p-3 border border-green-200">
                                <p className="text-xs text-green-700 font-medium">Annual CTC</p>
                                <p className="text-xl font-bold text-green-900">₹{((ctc * 12) / 100000).toFixed(2)}L</p>
                              </div>
                              <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-lg p-3 border border-amber-200">
                                <p className="text-xs text-amber-700 font-medium">Type</p>
                                <p className="text-sm font-bold text-amber-900">{policy.salary_type?.replace('_', ' ')}</p>
                              </div>
                            </div>
                          </div>

                          <div className="flex gap-2">
                            <Button 
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setEditingPolicy(policy);
                                setPolicyFormOpen(true);
                              }}
                            >
                              Edit
                            </Button>
                            <Button 
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                if (confirm('Delete this policy?')) {
                                  deletePolicyMutation.mutate(policy.id);
                                }
                              }}
                              className="text-red-600 hover:bg-red-50"
                            >
                              Delete
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Dialogs */}
      <SalaryAdjustmentDialog
        isOpen={adjustmentDialogOpen}
        onClose={() => {
          setAdjustmentDialogOpen(false);
          setCurrentRecord(null);
        }}
        salaryRecord={currentRecord}
        currentUser={user}
      />

      <SalaryLockDialog
        isOpen={lockDialogOpen}
        onClose={() => setLockDialogOpen(false)}
        salaryRecords={salaries.filter(s => selectedRecords.includes(s.id))}
        currentUser={user}
      />

      <SalaryPolicyForm
        isOpen={policyFormOpen}
        onClose={() => {
          setPolicyFormOpen(false);
          setEditingPolicy(null);
        }}
        policy={editingPolicy}
        allUsers={allUsers}
        leaveTypes={leaveTypes}
      />

      <Dialog open={historyDialogOpen} onOpenChange={setHistoryDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Salary History - {selectedEmployee}</DialogTitle>
          </DialogHeader>
          <SalaryHistoryView employeeEmail={selectedEmployee} />
        </DialogContent>
      </Dialog>

      <AdvanceManagementDialog
        isOpen={advanceDialogOpen}
        onClose={() => {
          setAdvanceDialogOpen(false);
          setSelectedEmployee(null);
        }}
        employeeEmail={selectedEmployee}
        currentUser={user}
        allUsers={allUsers}
        onAdvanceCreated={() => recalculateMutation.mutate()}
      />
    </div>
  );
}

// Salary History Component
function SalaryHistoryView({ employeeEmail }) {
  const { data: history = [], isLoading } = useQuery({
    queryKey: ['salary-history', employeeEmail],
    queryFn: () => base44.entities.SalaryRecord.filter(
      { employee_email: employeeEmail },
      '-month'
    ),
    enabled: !!employeeEmail
  });

  if (isLoading) return <div className="text-center py-8">Loading...</div>;
  if (history.length === 0) return <div className="text-center py-8 text-slate-500">No history found</div>;

  return (
    <div className="space-y-4">
      {history.map((record) => (
        <Card key={record.id} className="bg-gradient-to-br from-white to-slate-50">
          <CardContent className="p-6">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h4 className="text-lg font-bold">{record.month}</h4>
                <Badge className={
                  record.status === 'paid' ? 'bg-green-100 text-green-700' :
                  record.status === 'approved' ? 'bg-blue-100 text-blue-700' :
                  'bg-slate-100 text-slate-700'
                }>
                  {record.status}
                </Badge>
              </div>
              <div className="text-right">
                <p className="text-sm text-slate-600">Net Salary</p>
                <p className="text-3xl font-bold text-green-600">₹{(record.net_salary || 0).toLocaleString()}</p>
              </div>
            </div>
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-blue-50 rounded-lg p-3">
                <p className="text-xs text-blue-700">Gross</p>
                <p className="text-lg font-bold text-blue-900">₹{(record.gross_salary || 0).toLocaleString()}</p>
              </div>
              <div className="bg-red-50 rounded-lg p-3">
                <p className="text-xs text-red-700">Deductions</p>
                <p className="text-lg font-bold text-red-900">₹{(record.total_deductions || 0).toLocaleString()}</p>
              </div>
              <div className="bg-green-50 rounded-lg p-3">
                <p className="text-xs text-green-700">Present</p>
                <p className="text-lg font-bold text-green-900">{record.present_days || 0}</p>
              </div>
              <div className="bg-orange-50 rounded-lg p-3">
                <p className="text-xs text-orange-700">Absent</p>
                <p className="text-lg font-bold text-orange-900">{record.absent_days || 0}</p>
              </div>
            </div>

            {record.payment_date && (
              <p className="text-xs text-slate-500 mt-4">
                Paid on: {format(new Date(record.payment_date), 'dd MMM yyyy')}
              </p>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}