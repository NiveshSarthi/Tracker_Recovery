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
  Unlock,
  CheckCircle,
  BarChart3,
  FileText,
  RefreshCw,
  Settings,
  FileSpreadsheet,
  Search,
  Mail,
  History,
  Filter,
  Wallet,
  Trash2
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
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
  const [expandedCalculations, setExpandedCalculations] = useState({});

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

  // Auto-sync and calculate on mount and month change
  React.useEffect(() => {
    if (user && activeTab === 'management') {
      const autoSync = async () => {
        setIsCalculating(true);
        try {
          await base44.functions.invoke('syncWorkDayLedger', { month: selectedMonth });
          await base44.functions.invoke('calculateMonthlySalary', { month: selectedMonth });
          await queryClient.refetchQueries(['salary-records', selectedMonth]);
          await queryClient.refetchQueries(['salary-adjustments', selectedMonth]);
        } catch (error) {
          console.error('Auto-sync failed:', error);
          toast.error('Calculation failed: ' + error.message);
        } finally {
          setIsCalculating(false);
        }
      };
      autoSync();
    }
  }, [selectedMonth, user, activeTab, queryClient]);

  // Salary Management Queries
  const { data: salaries = [], isLoading: salariesLoading } = useQuery({
    queryKey: ['salary-records', selectedMonth],
    queryFn: () => base44.entities.SalaryRecord.filter({ month: selectedMonth }, '-employee_name'),
    enabled: activeTab === 'management',
    refetchInterval: 30000 // Refetch every 30 seconds to keep data fresh
  });

  const { data: allPolicies = [] } = useQuery({
    queryKey: ['all-policies-management'],
    queryFn: () => base44.entities.SalaryPolicy.list(),
    enabled: activeTab === 'management',
    refetchInterval: 30000 // Refetch every 30 seconds
  });

  const { data: adjustments = [] } = useQuery({
    queryKey: ['salary-adjustments', selectedMonth],
    queryFn: () => base44.entities.SalaryAdjustment.filter({ month: selectedMonth }),
    enabled: activeTab === 'management',
    refetchInterval: 30000 // Refetch every 30 seconds
  });

  const { data: attendanceRecords = [] } = useQuery({
    queryKey: ['attendance-records-salary', selectedMonth],
    queryFn: () => base44.entities.Attendance.filter({
      date: { $gte: `${selectedMonth}-01`, $lte: `${selectedMonth}-31` }
    }),
    enabled: activeTab === 'management',
    refetchInterval: 10000 // Refetch every 10 seconds
  });

  // Salary Policy Queries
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

  // Reports Queries
  const { data: reportSalaries = [] } = useQuery({
    queryKey: ['report-salaries', selectedMonth],
    queryFn: () => base44.entities.SalaryRecord.filter({ month: selectedMonth }),
    enabled: activeTab === 'reports',
    refetchInterval: 30000 // Refetch every 30 seconds
  });

  const { data: reportDepartments = [] } = useQuery({
    queryKey: ['report-departments'],
    queryFn: () => base44.entities.Department.list('name'),
    enabled: activeTab === 'reports'
  });

  const { data: reportPolicies = [] } = useQuery({
    queryKey: ['report-policies'],
    queryFn: () => base44.entities.SalaryPolicy.list(),
    enabled: activeTab === 'reports'
  });

  const { data: reportAttendance = [] } = useQuery({
    queryKey: ['report-attendance', selectedMonth],
    queryFn: () => base44.entities.Attendance.filter({
      date: { $gte: `${selectedMonth}-01`, $lte: `${selectedMonth}-31` }
    }),
    enabled: activeTab === 'reports',
    refetchInterval: 30000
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
        
        const record = salaries.find(s => s.id === id);
        await base44.entities.SalaryAuditLog.create({
          entity_type: 'salary_record',
          entity_id: id,
          employee_email: record.employee_email,
          month: record.month,
          action: 'approved',
          changed_by: user?.email
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['salary-records']);
      setSelectedRecords([]);
      toast.success('Salaries approved');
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
    },
    onError: (error) => {
      console.error('Salary slip generation error:', error);
      toast.error('Failed to generate salary slip: ' + (error?.message || 'Unknown error'));
    }
  });

  const markAsPaidMutation = useMutation({
    mutationFn: async (recordIds) => {
      for (const id of recordIds) {
        // Process advance recovery first
        await base44.functions.invoke('processAdvanceRecovery', { salary_record_id: id });
        
        await base44.entities.SalaryRecord.update(id, {
          status: 'paid',
          payment_date: new Date().toISOString().split('T')[0]
        });
        
        const record = salaries.find(s => s.id === id);
        await base44.entities.SalaryAuditLog.create({
          entity_type: 'salary_record',
          entity_id: id,
          employee_email: record.employee_email,
          month: record.month,
          action: 'paid',
          changed_by: user?.email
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

  const emailSlipMutation = useMutation({
    mutationFn: async (recordId) => {
      const salary = salaries.find(s => s.id === recordId);
      const response = await base44.functions.invoke('generateSalarySlip', { 
        salary_record_id: recordId 
      });
      
      await base44.integrations.Core.SendEmail({
        to: salary.employee_email,
        subject: `Salary Slip - ${salary.month}`,
        body: `Dear ${salary.employee_name},\n\nPlease find your salary slip for ${salary.month} attached.\n\nNet Salary: ₹${salary.net_salary?.toLocaleString()}\n\nRegards,\nHR Team`
      });
      
      return response.data;
    },
    onSuccess: () => {
      toast.success('Salary slip emailed successfully');
    }
  });

  const recalculateMutation = useMutation({
    mutationFn: async () => {
      await base44.functions.invoke('syncWorkDayLedger', { month: selectedMonth });
      const result = await base44.functions.invoke('calculateMonthlySalary', { month: selectedMonth });
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['salary-records', selectedMonth]);
      queryClient.invalidateQueries(['salary-adjustments', selectedMonth]);
      queryClient.invalidateQueries(['report-salaries', selectedMonth]);
      toast.success('Salaries recalculated successfully');
    },
    onError: (error) => {
      toast.error('Calculation failed: ' + error.message);
    }
  });

  const exportReportMutation = useMutation({
    mutationFn: async ({ format }) => {
      if (format === 'csv') {
        const headers = [
          'Employee Name',
          'Email',
          'Month',
          'Total Days',
          'Present (Eff)',
          'Absent (Unpaid)',
          'Week Off',
          'Paid Leave',
          'Unpaid Leave',
          'Half Days',
          'Not Marked',
          'Base Salary',
          'Adjustments',
          'Gross Earnings',
          'PF/ESI/LWF',
          'Late Penalty',
          'Advance Recovery',
          'Other Deductions',
          'Total Deductions',
          'Net Salary',
          'Monthly CTC',
          'Status'
        ];

        const rows = filteredSalaries.map(s => {
          const policy = allPolicies.find(p => p.user_email === s.employee_email && p.is_active);
          const empAttendance = attendanceRecords.filter(a => a.user_email === s.employee_email);
          const presentCount = empAttendance.filter(a => a.status === 'present' || a.status === 'checked_out' || a.status === 'work_from_home').length;
          const absentCount = empAttendance.filter(a => a.status === 'absent').length;
          const halfDayCount = empAttendance.filter(a => a.status === 'half_day').length;
          const leaveCount = empAttendance.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;
          
          const [year, month] = selectedMonth.split('-');
          const totalDaysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();
          let weekoffCount = 0;
          for (let day = 1; day <= totalDaysInMonth; day++) {
            const date = new Date(parseInt(year), parseInt(month) - 1, day);
            if (date.getDay() === 1) weekoffCount++;
          }
          
          const paidAbsentCount = Math.min(absentCount, 1);
          const unpaidAbsentCount = Math.max(0, absentCount - 1);
          const effectivePresentCount = presentCount + paidAbsentCount;
          
          const recordedDays = presentCount + absentCount + weekoffCount + (s.unpaid_leave_days || 0) + leaveCount + halfDayCount;
          const unrecordedDays = totalDaysInMonth - recordedDays;
          
          // Calculate real-time base salary
          let baseSalary = 0;
          if (policy) {
            const paidDays = presentCount + weekoffCount + leaveCount + paidAbsentCount + (halfDayCount * 0.5);
            const basicPerDay = (policy.basic_salary || 0) / totalDaysInMonth;
            const hraPerDay = (policy.hra || 0) / totalDaysInMonth;
            const taPerDay = (policy.travelling_allowance || 0) / totalDaysInMonth;
            const ceaPerDay = (policy.children_education_allowance || 0) / totalDaysInMonth;
            const fiPerDay = (policy.fixed_incentive || 0) / totalDaysInMonth;
            baseSalary = Math.round(basicPerDay * paidDays) + Math.round(hraPerDay * paidDays) + 
                        Math.round(taPerDay * paidDays) + Math.round(ceaPerDay * paidDays) + 
                        Math.round(fiPerDay * paidDays) + (policy.employer_incentive || 0);
          } else {
            baseSalary = s.base_earned_salary || 0;
          }
          
          const adjustments = (s.incentive || 0) + (s.bonus || 0) + (s.overtime_amount || 0) + (s.reimbursement || 0) + (s.allowances || 0);
          const grossEarnings = baseSalary + adjustments;
          
          // Calculate statutory deductions
          let statutoryDeductions = 0;
          if (policy) {
            const employeePF = policy.employee_pf_percentage > 0
              ? Math.round(baseSalary * policy.employee_pf_percentage / 100)
              : (policy.employee_pf_fixed || 0);
            const employeeESI = policy.employee_esi_percentage > 0
              ? Math.round(baseSalary * policy.employee_esi_percentage / 100)
              : (policy.employee_esi_fixed || 0);
            statutoryDeductions = employeePF + employeeESI + (policy.labour_welfare_employee || 0);
          }
          
          // Calculate CTC
          let monthlyCTC = 0;
          if (policy) {
            const monthlyGross = (policy.basic_salary || 0) + (policy.hra || 0) + (policy.travelling_allowance || 0) + 
                               (policy.children_education_allowance || 0) + (policy.fixed_incentive || 0);
            const employerPF = policy.employer_pf_percentage > 0 
              ? Math.round(monthlyGross * policy.employer_pf_percentage / 100)
              : (policy.employer_pf_fixed || 0);
            const employerESI = policy.employer_esi_percentage > 0
              ? Math.round(monthlyGross * policy.employer_esi_percentage / 100)
              : (policy.employer_esi_fixed || 0);
            const exGratia = policy.ex_gratia_percentage > 0
              ? Math.round((policy.basic_salary || 0) * policy.ex_gratia_percentage / 100)
              : (policy.ex_gratia_fixed || 0);
            const totalEmployerContribution = employerPF + employerESI + (policy.labour_welfare_employer || 0) + 
                                            exGratia + (policy.employer_incentive || 0);
            monthlyCTC = monthlyGross + totalEmployerContribution;
          }
          
          return [
            s.employee_name,
            s.employee_email,
            s.month,
            totalDaysInMonth,
            effectivePresentCount,
            unpaidAbsentCount,
            weekoffCount,
            leaveCount,
            s.unpaid_leave_days || 0,
            halfDayCount,
            unrecordedDays,
            baseSalary,
            adjustments,
            grossEarnings,
            statutoryDeductions,
            s.late_penalty || 0,
            s.advance_recovery || 0,
            s.other_deductions || 0,
            s.total_deductions || 0,
            s.net_salary || 0,
            monthlyCTC,
            s.status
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
        a.download = `salary_report_${selectedMonth}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        
        return { format: 'csv' };
      } else if (format === 'pdf') {
        const response = await base44.functions.invoke('generateSalaryReport', { 
          month: selectedMonth,
          status: statusFilter
        });
        return response.data;
      }
    },
    onSuccess: (data) => {
      if (data.format === 'csv') {
        toast.success('CSV report exported');
      } else if (data.pdf_base64) {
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
        toast.success('PDF report downloaded');
      }
    },
    onError: (error) => {
      toast.error(`Export failed: ${error?.message || 'Unknown error'}`);
    }
  });

  const deletePolicyMutation = useMutation({
    mutationFn: (id) => base44.entities.SalaryPolicy.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries(['salary-policies']);
      toast.success('Policy deleted');
    }
  });

  const handleSelectRecord = (recordId) => {
    setSelectedRecords(prev => 
      prev.includes(recordId) 
        ? prev.filter(id => id !== recordId)
        : [...prev, recordId]
    );
  };

  const handleSelectAll = () => {
    if (selectedRecords.length === salaries.length) {
      setSelectedRecords([]);
    } else {
      setSelectedRecords(salaries.map(s => s.id));
    }
  };

  // Calculate real-time totals based on live attendance and policies
  const { totalGross, totalNet, totalDeductions: aggregateTotalDeductions } = React.useMemo(() => {
    let grossSum = 0;
    let netSum = 0;
    let deductionsSum = 0;
    
    salaries.forEach(salary => {
      const policy = allPolicies.find(p => p.user_email === salary.employee_email && p.is_active);
      
      if (!policy) {
        // Fallback to stored values if no policy
        const storedGross = (salary.base_earned_salary || 0) + (salary.incentive || 0) + (salary.bonus || 0) + 
                           (salary.overtime_amount || 0) + (salary.reimbursement || 0) + (salary.allowances || 0);
        grossSum += storedGross;
        netSum += (salary.net_salary || 0);
        deductionsSum += (salary.total_deductions || 0);
        return;
      }
      
      // Real-time attendance calculation
      const empAttendance = attendanceRecords.filter(a => a.user_email === salary.employee_email);
      const presentCount = empAttendance.filter(a => a.status === 'present' || a.status === 'checked_out' || a.status === 'work_from_home').length;
      const halfDayCount = empAttendance.filter(a => a.status === 'half_day').length;
      const paidLeaveCount = empAttendance.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;
      const absentCount = empAttendance.filter(a => a.status === 'absent').length;
      
      const [year, month] = selectedMonth.split('-');
      const totalDaysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();
      let weekoffCount = 0;
      for (let day = 1; day <= totalDaysInMonth; day++) {
        const date = new Date(parseInt(year), parseInt(month) - 1, day);
        if (date.getDay() === 1) weekoffCount++;
      }
      
      const paidAbsentDays = Math.min(absentCount, 1);
      const paidDays = presentCount + weekoffCount + paidLeaveCount + paidAbsentDays + (halfDayCount * 0.5);
      
      // Calculate earned base salary components
      const basicPerDay = (policy.basic_salary || 0) / totalDaysInMonth;
      const hraPerDay = (policy.hra || 0) / totalDaysInMonth;
      const taPerDay = (policy.travelling_allowance || 0) / totalDaysInMonth;
      const ceaPerDay = (policy.children_education_allowance || 0) / totalDaysInMonth;
      const fiPerDay = (policy.fixed_incentive || 0) / totalDaysInMonth;
      
      const earnedBasic = Math.round(basicPerDay * paidDays);
      const earnedHra = Math.round(hraPerDay * paidDays);
      const earnedTa = Math.round(taPerDay * paidDays);
      const earnedCea = Math.round(ceaPerDay * paidDays);
      const earnedFi = Math.round(fiPerDay * paidDays);
      const earnedEmpIncentive = policy.employer_incentive || 0;
      const earnedBase = earnedBasic + earnedHra + earnedTa + earnedCea + earnedFi + earnedEmpIncentive;
      
      // Add adjustments to get gross
      const adjustments = (salary.incentive || 0) + (salary.bonus || 0) + 
                         (salary.overtime_amount || 0) + (salary.reimbursement || 0) + 
                         (salary.allowances || 0);
      const grossEarnings = earnedBase + adjustments;
      
      // Calculate statutory deductions (based on earned base for percentage calculations)
      const employeePF = policy.employee_pf_percentage > 0
        ? Math.round(earnedBase * policy.employee_pf_percentage / 100)
        : (policy.employee_pf_fixed || 0);
      const employeeESI = policy.employee_esi_percentage > 0
        ? Math.round(earnedBase * policy.employee_esi_percentage / 100)
        : (policy.employee_esi_fixed || 0);
      const labourWelfareEmployee = policy.labour_welfare_employee || 0;
      
      // Total deductions including statutory and other deductions
      const totalDeductions = employeePF + employeeESI + labourWelfareEmployee +
                             (salary.late_penalty || 0) + (salary.absent_deduction || 0) + 
                             (salary.unpaid_leave_deduction || 0) + (salary.advance_recovery || 0) + 
                             (salary.other_deductions || 0);
      
      const netSalary = grossEarnings - totalDeductions;
      
      grossSum += grossEarnings;
      deductionsSum += totalDeductions;
      netSum += netSalary;
    });
    
    return { 
      totalGross: grossSum, 
      totalNet: netSum, 
      totalDeductions: deductionsSum 
    };
  }, [salaries, allPolicies, attendanceRecords, selectedMonth]);
  
  const lockedCount = salaries.filter(s => s.locked).length;
  const pendingCount = salaries.filter(s => s.status === 'draft' || s.status === 'locked').length;

  const getStatusColor = (status) => {
    switch (status) {
      case 'paid': return 'bg-green-100 text-green-700';
      case 'approved': return 'bg-blue-100 text-blue-700';
      case 'locked': return 'bg-orange-100 text-orange-700';
      case 'draft': return 'bg-slate-100 text-slate-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const selectedSalaries = salaries.filter(s => selectedRecords.includes(s.id));

  // Filter salaries
  const filteredSalaries = salaries.filter(salary => {
    const matchesSearch = searchQuery === '' || 
      salary.employee_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      salary.employee_email?.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || salary.status === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  // Reports calculations with real-time data
  const reportTotals = React.useMemo(() => {
    let grossSum = 0;
    let netSum = 0;
    let deductionsSum = 0;
    
    reportSalaries.forEach(salary => {
      const policy = reportPolicies.find(p => p.user_email === salary.employee_email && p.is_active);
      
      if (!policy) {
        // Fallback to stored values if no policy
        const storedGross = (salary.base_earned_salary || 0) + (salary.incentive || 0) + (salary.bonus || 0) + 
                           (salary.overtime_amount || 0) + (salary.reimbursement || 0) + (salary.allowances || 0);
        grossSum += storedGross;
        netSum += (salary.net_salary || 0);
        deductionsSum += (salary.total_deductions || 0);
        return;
      }
      
      // Real-time attendance calculation
      const empAttendance = reportAttendance.filter(a => a.user_email === salary.employee_email);
      const presentCount = empAttendance.filter(a => a.status === 'present' || a.status === 'checked_out' || a.status === 'work_from_home').length;
      const halfDayCount = empAttendance.filter(a => a.status === 'half_day').length;
      const paidLeaveCount = empAttendance.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;
      const absentCount = empAttendance.filter(a => a.status === 'absent').length;
      
      const [year, month] = selectedMonth.split('-');
      const totalDaysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();
      let weekoffCount = 0;
      for (let day = 1; day <= totalDaysInMonth; day++) {
        const date = new Date(parseInt(year), parseInt(month) - 1, day);
        if (date.getDay() === 1) weekoffCount++;
      }
      
      const paidAbsentDays = Math.min(absentCount, 1);
      const paidDays = presentCount + weekoffCount + paidLeaveCount + paidAbsentDays + (halfDayCount * 0.5);
      
      // Calculate earned base salary components
      const basicPerDay = (policy.basic_salary || 0) / totalDaysInMonth;
      const hraPerDay = (policy.hra || 0) / totalDaysInMonth;
      const taPerDay = (policy.travelling_allowance || 0) / totalDaysInMonth;
      const ceaPerDay = (policy.children_education_allowance || 0) / totalDaysInMonth;
      const fiPerDay = (policy.fixed_incentive || 0) / totalDaysInMonth;
      
      const earnedBasic = Math.round(basicPerDay * paidDays);
      const earnedHra = Math.round(hraPerDay * paidDays);
      const earnedTa = Math.round(taPerDay * paidDays);
      const earnedCea = Math.round(ceaPerDay * paidDays);
      const earnedFi = Math.round(fiPerDay * paidDays);
      const earnedEmpIncentive = policy.employer_incentive || 0;
      const earnedBase = earnedBasic + earnedHra + earnedTa + earnedCea + earnedFi + earnedEmpIncentive;
      
      // Add adjustments to get gross
      const adjustments = (salary.incentive || 0) + (salary.bonus || 0) + 
                         (salary.overtime_amount || 0) + (salary.reimbursement || 0) + 
                         (salary.allowances || 0);
      const grossEarnings = earnedBase + adjustments;
      
      // Calculate statutory deductions (based on earned base for percentage calculations)
      const employeePF = policy.employee_pf_percentage > 0
        ? Math.round(earnedBase * policy.employee_pf_percentage / 100)
        : (policy.employee_pf_fixed || 0);
      const employeeESI = policy.employee_esi_percentage > 0
        ? Math.round(earnedBase * policy.employee_esi_percentage / 100)
        : (policy.employee_esi_fixed || 0);
      const labourWelfareEmployee = policy.labour_welfare_employee || 0;
      
      // Total deductions including statutory and other deductions
      const totalDeductions = employeePF + employeeESI + labourWelfareEmployee +
                             (salary.late_penalty || 0) + (salary.absent_deduction || 0) + 
                             (salary.unpaid_leave_deduction || 0) + (salary.advance_recovery || 0) + 
                             (salary.other_deductions || 0);
      
      const netSalary = grossEarnings - totalDeductions;
      
      grossSum += grossEarnings;
      deductionsSum += totalDeductions;
      netSum += netSalary;
    });
    
    return { 
      totalGross: grossSum, 
      totalNet: netSum, 
      totalDeductions: deductionsSum 
    };
  }, [reportSalaries, reportPolicies, reportAttendance, selectedMonth]);

  const statusCounts = reportSalaries.reduce((acc, s) => {
    acc[s.status] = (acc[s.status] || 0) + 1;
    return acc;
  }, {});

  const deptSalaries = reportSalaries.reduce((acc, s) => {
    if (s.department) {
      acc[s.department] = (acc[s.department] || 0) + (s.net_salary || 0);
    }
    return acc;
  }, {});

  const deductionSalaries = reportSalaries.filter(s => (s.total_deductions || 0) > 0);

  if (!isHRMember) {
    return (
      <div className="flex flex-col items-center justify-center h-[80vh] text-center p-8">
        <Lock className="w-12 h-12 text-red-500 mb-4" />
        <h1 className="text-2xl font-bold text-slate-900 mb-2">Access Restricted</h1>
        <p className="text-slate-500">Only admin and HR department members can access salary management.</p>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 md:p-6 lg:p-8 space-y-4 sm:space-y-6 overflow-x-hidden w-full">
      <div className="flex flex-col sm:flex-row justify-between items-start gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-slate-900 flex items-center gap-2 sm:gap-3">
            <DollarSign className="w-8 h-8 text-indigo-600" />
            Salary Management
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">Manage policies, calculate salaries, and generate reports</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full max-w-md grid-cols-3">
          <TabsTrigger value="management" className="gap-2">
            <Users className="w-4 h-4" />
            Management
          </TabsTrigger>
          <TabsTrigger value="policies" className="gap-2">
            <Settings className="w-4 h-4" />
            Policies
          </TabsTrigger>
          <TabsTrigger value="reports" className="gap-2">
            <BarChart3 className="w-4 h-4" />
            Reports
          </TabsTrigger>
        </TabsList>

        {/* Salary Management Tab */}
        <TabsContent value="management" className="space-y-6">
          {isCalculating && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-center gap-3">
              <RefreshCw className="w-5 h-5 text-blue-600 animate-spin" />
              <div>
                <div className="font-semibold text-blue-900">Calculating salaries...</div>
                <div className="text-sm text-blue-700">Syncing attendance and computing real-time payroll</div>
              </div>
            </div>
          )}

          <div className="flex justify-between items-center">
            <div className="flex gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-4 h-4" />
                <Input
                  placeholder="Search employees..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 w-64"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40">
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
              <Select 
                value="export" 
                onValueChange={(format) => {
                  if (format !== 'export') {
                    exportReportMutation.mutate({ format });
                  }
                }}
              >
                <SelectTrigger className="w-32 gap-2">
                  <Download className="w-4 h-4" />
                  <SelectValue placeholder="Export" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="export" disabled>Export</SelectItem>
                  <SelectItem value="pdf">📄 PDF Report</SelectItem>
                  <SelectItem value="csv">📊 CSV Data</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 md:gap-4">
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
                    <p className="text-sm text-slate-600">Net Payable</p>
                    <p className="text-2xl font-bold text-green-600">₹{(totalNet / 100000).toFixed(2)}L</p>
                  </div>
                  <CheckCircle className="w-8 h-8 text-green-600" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-slate-600">Locked Records</p>
                    <p className="text-2xl font-bold text-orange-600">{lockedCount}</p>
                  </div>
                  <Lock className="w-8 h-8 text-orange-600" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-slate-600">Pending Approval</p>
                    <p className="text-2xl font-bold text-yellow-600">{pendingCount}</p>
                  </div>
                  <Calendar className="w-8 h-8 text-yellow-600" />
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="flex items-center justify-between bg-white p-4 rounded-lg border">
            <div className="flex items-center gap-4">
              <Input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  setSelectedRecords([]);
                }}
                className="w-48"
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => recalculateMutation.mutate()}
                disabled={recalculateMutation.isPending || isCalculating}
                className="gap-2"
              >
                <RefreshCw className={`w-4 h-4 ${(recalculateMutation.isPending || isCalculating) ? 'animate-spin' : ''}`} />
                {recalculateMutation.isPending || isCalculating ? 'Calculating...' : 'Recalculate'}
              </Button>
              {selectedRecords.length > 0 && (
                <Badge variant="outline" className="text-indigo-600">
                  {selectedRecords.length} selected
                </Badge>
              )}
            </div>
            
            {selectedRecords.length > 0 && (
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
                  disabled={approveMutation.isPending}
                  className="bg-blue-600 hover:bg-blue-700 gap-2"
                >
                  <CheckCircle className="w-4 h-4" />
                  Approve
                </Button>
                <Button 
                  onClick={() => markAsPaidMutation.mutate(selectedRecords)}
                  disabled={markAsPaidMutation.isPending}
                  className="bg-green-600 hover:bg-green-700 gap-2"
                >
                  <DollarSign className="w-4 h-4" />
                  Mark Paid
                </Button>
              </div>
            )}
          </div>

          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox
                      checked={selectedRecords.length === salaries.length && salaries.length > 0}
                      onCheckedChange={handleSelectAll}
                    />
                  </TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Attendance</TableHead>
                  <TableHead>Base Salary</TableHead>
                  <TableHead>Adjustments</TableHead>
                  <TableHead>Deductions</TableHead>
                  <TableHead>Net Salary</TableHead>
                  <TableHead>CTC</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {salariesLoading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8 text-slate-500">
                      Loading...
                    </TableCell>
                  </TableRow>
                ) : filteredSalaries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8 text-slate-500">
                      {salaries.length === 0 
                        ? 'No salary records found. Click "Sync & Calculate" to generate records.'
                        : 'No matching records found.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredSalaries.map((salary) => {
                    const empAdjustments = adjustments.filter(a => a.employee_email === salary.employee_email);
                    const creditAdjustments = empAdjustments.filter(a => 
                      ['bonus', 'incentive', 'reimbursement', 'allowance'].includes(a.adjustment_type)
                    );
                    const deductionAdjustments = empAdjustments.filter(a => 
                      ['advance_deduction', 'penalty', 'other'].includes(a.adjustment_type)
                    );
                    const totalCredits = creditAdjustments.reduce((sum, a) => sum + (a.amount || 0), 0);
                    const totalDeductionAdj = deductionAdjustments.reduce((sum, a) => sum + Math.abs(a.amount || 0), 0);
                    
                    return (
                      <TableRow key={salary.id}>
                        <TableCell>
                          <Checkbox
                            checked={selectedRecords.includes(salary.id)}
                            onCheckedChange={() => handleSelectRecord(salary.id)}
                            disabled={salary.locked}
                          />
                        </TableCell>
                        <TableCell className="font-medium">
                          <div>
                            <div className="flex items-center gap-2">
                              {salary.employee_name}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setSelectedEmployee(salary.employee_email);
                                  setHistoryDialogOpen(true);
                                }}
                                className="h-6 w-6 p-0"
                                title="View history"
                              >
                                <History className="w-3 h-3" />
                              </Button>
                            </div>
                            <div className="text-xs text-slate-500">{salary.employee_email}</div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs space-y-1">
                            {(() => {
                              // Real-time attendance calculation
                              const empAttendance = attendanceRecords.filter(a => a.user_email === salary.employee_email);
                              const presentCount = empAttendance.filter(a => a.status === 'present' || a.status === 'checked_out' || a.status === 'work_from_home').length;
                              const absentCount = empAttendance.filter(a => a.status === 'absent').length;
                              const halfDayCount = empAttendance.filter(a => a.status === 'half_day').length;
                              const leaveCount = empAttendance.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;
                              
                              // Calculate weekoff count for the month based on settings (Mondays only)
                              const [year, month] = selectedMonth.split('-');
                              const totalDaysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();
                              let weekoffCount = 0;
                              for (let day = 1; day <= totalDaysInMonth; day++) {
                                const date = new Date(parseInt(year), parseInt(month) - 1, day);
                                if (date.getDay() === 1) { // Monday = 1
                                  weekoffCount++;
                                }
                              }
                              
                              // Apply first absent day as paid logic
                              const paidAbsentCount = Math.min(absentCount, 1); // First absent is paid
                              const unpaidAbsentCount = Math.max(0, absentCount - 1); // Rest are unpaid
                              const effectivePresentCount = presentCount + paidAbsentCount;
                              
                              // Calculate unrecorded days
                              const recordedDays = presentCount + absentCount + weekoffCount + (salary.unpaid_leave_days || 0) + leaveCount + halfDayCount;
                              const unrecordedDays = totalDaysInMonth - recordedDays;
                              
                              return (
                                <>
                                  <div className="flex gap-2 flex-wrap">
                                    <span className="text-green-600">P: {effectivePresentCount}</span>
                                    <span className="text-red-600">A: {unpaidAbsentCount}</span>
                                    <span className="text-slate-600">W: {salary.weekoff_days || weekoffCount}</span>
                                  </div>
                                  <div className="flex gap-2 flex-wrap">
                                    <span className="text-purple-600">PL: {leaveCount}</span>
                                    <span className="text-orange-600">UL: {salary.unpaid_leave_days || 0}</span>
                                  </div>
                                  {halfDayCount > 0 && (
                                    <Badge variant="outline" className="text-xs">HD: {halfDayCount}</Badge>
                                  )}
                                  {unrecordedDays > 0 && (
                                    <Badge 
                                      variant="outline" 
                                      className="text-xs text-gray-400 cursor-help" 
                                      title={(() => {
                                        // Find unrecorded dates
                                        const [year, month] = selectedMonth.split('-');
                                        const totalDays = new Date(parseInt(year), parseInt(month), 0).getDate();
                                        const recordedDates = empAttendance.map(a => new Date(a.date).getDate());
                                        const unrecordedDates = [];
                                        
                                        for (let day = 1; day <= totalDays; day++) {
                                          const date = new Date(parseInt(year), parseInt(month) - 1, day);
                                          if (date.getDay() !== 1 && !recordedDates.includes(day)) { // Exclude Mondays (weekoff)
                                            unrecordedDates.push(day);
                                          }
                                        }
                                        
                                        return `Unmarked dates: ${unrecordedDates.join(', ')}`;
                                      })()}
                                    >
                                      Not Marked: {unrecordedDays} (
                                        {(() => {
                                          const [year, month] = selectedMonth.split('-');
                                          const totalDays = new Date(parseInt(year), parseInt(month), 0).getDate();
                                          const recordedDates = empAttendance.map(a => new Date(a.date).getDate());
                                          const unrecordedDates = [];
                                          
                                          for (let day = 1; day <= totalDays; day++) {
                                            const date = new Date(parseInt(year), parseInt(month) - 1, day);
                                            if (date.getDay() !== 1 && !recordedDates.includes(day)) {
                                              unrecordedDates.push(day);
                                            }
                                          }
                                          
                                          return unrecordedDates.slice(0, 3).join(',');
                                        })()}
                                        {unrecordedDays > 3 ? '...' : ''}
                                      )
                                    </Badge>
                                  )}
                                  {salary.overtime_hours > 0 && (
                                    <Badge variant="outline" className="text-xs">OT: {salary.overtime_hours}h</Badge>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-sm">
                            {(() => {
                              // Get policy for real-time calculation
                              const policy = allPolicies.find(p => p.user_email === salary.employee_email && p.is_active);

                              if (!policy) {
                                return (
                                  <div className="text-orange-600 text-xs">
                                    <div>⚠️ No Policy</div>
                                    <div className="font-semibold">₹{(salary.base_earned_salary || 0).toLocaleString()}</div>
                                  </div>
                                );
                              }

                              // Real-time attendance calculation
                              const empAttendance = attendanceRecords.filter(a => a.user_email === salary.employee_email);
                              const presentCount = empAttendance.filter(a => a.status === 'present' || a.status === 'checked_out' || a.status === 'work_from_home').length;
                              const halfDayCount = empAttendance.filter(a => a.status === 'half_day').length;
                              const paidLeaveCount = empAttendance.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;

                              // Calculate total days in the selected month
                              const [year, month] = selectedMonth.split('-');
                              const totalDaysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();

                              // Calculate weekoff count (Mondays only)
                              let weekoffCount = 0;
                              for (let day = 1; day <= totalDaysInMonth; day++) {
                                const date = new Date(parseInt(year), parseInt(month) - 1, day);
                                if (date.getDay() === 1) weekoffCount++;
                              }

                              // Apply first absent day as paid logic
                              const absentCount = empAttendance.filter(a => a.status === 'absent').length;
                              const paidAbsentDays = Math.min(absentCount, 1);

                              // Calculate paid days (present + weekoff + paid leaves + first absent + half days counted as 0.5)
                              const paidDays = presentCount + weekoffCount + paidLeaveCount + paidAbsentDays + (halfDayCount * 0.5);

                              // Monthly salary components from policy
                              const policyBasic = policy.basic_salary || 0;
                              const policyHra = policy.hra || 0;
                              const policyTa = policy.travelling_allowance || 0;
                              const policyCea = policy.children_education_allowance || 0;
                              const policyFi = policy.fixed_incentive || 0;
                              const policyEmpIncentive = policy.employer_incentive || 0;

                              // Calculate per day rates
                              const basicPerDay = policyBasic / totalDaysInMonth;
                              const hraPerDay = policyHra / totalDaysInMonth;
                              const taPerDay = policyTa / totalDaysInMonth;
                              const ceaPerDay = policyCea / totalDaysInMonth;
                              const fiPerDay = policyFi / totalDaysInMonth;

                              // Calculate earned amounts (per day × paid days)
                              const earnedBasic = Math.round(basicPerDay * paidDays);
                              const earnedHra = Math.round(hraPerDay * paidDays);
                              const earnedTa = Math.round(taPerDay * paidDays);
                              const earnedCea = Math.round(ceaPerDay * paidDays);
                              const earnedFi = Math.round(fiPerDay * paidDays);
                              // Employer incentive is fixed, not prorated
                              const earnedEmpIncentive = policyEmpIncentive;
                              const total = earnedBasic + earnedHra + earnedTa + earnedCea + earnedFi + earnedEmpIncentive;

                              const isExpanded = expandedCalculations[salary.id];

                              return (
                                <>
                                  <div className="flex items-center gap-2">
                                    <div className="font-semibold">₹{total.toLocaleString()}</div>
                                    {total > 0 && (
                                      <button
                                        onClick={() => setExpandedCalculations(prev => ({
                                          ...prev,
                                          [salary.id]: !prev[salary.id]
                                        }))}
                                        className="text-indigo-600 hover:text-indigo-800 transition-colors"
                                      >
                                        {isExpanded ? (
                                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                                          </svg>
                                        ) : (
                                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                          </svg>
                                        )}
                                      </button>
                                    )}
                                  </div>
                                  {isExpanded && total > 0 && (
                                    <div className="text-xs text-slate-600 space-y-0.5 mt-1 border-t border-slate-200 pt-1">
                                      <div className="font-medium text-slate-700">Complete Calculation:</div>
                                      {policyBasic > 0 && (
                                        <div>Basic: ₹{policyBasic.toLocaleString()} ÷ {totalDaysInMonth} × {paidDays.toFixed(1)}</div>
                                      )}
                                      {policyHra > 0 && (
                                        <div>HRA: ₹{policyHra.toLocaleString()} ÷ {totalDaysInMonth} × {paidDays.toFixed(1)}</div>
                                      )}
                                      {policyTa > 0 && (
                                        <div>TA: ₹{policyTa.toLocaleString()} ÷ {totalDaysInMonth} × {paidDays.toFixed(1)}</div>
                                      )}
                                      {policyCea > 0 && (
                                        <div>CEA: ₹{policyCea.toLocaleString()} ÷ {totalDaysInMonth} × {paidDays.toFixed(1)}</div>
                                      )}
                                      {policyFi > 0 && (
                                        <div>FI: ₹{policyFi.toLocaleString()} ÷ {totalDaysInMonth} × {paidDays.toFixed(1)}</div>
                                      )}
                                      {policyEmpIncentive > 0 && (
                                        <div>Employer Incentive: ₹{policyEmpIncentive.toLocaleString()} (Fixed)</div>
                                      )}
                                      <div className="border-t border-slate-200 pt-1 mt-1">
                                        <div className="font-medium text-slate-700">Breakdown (Earned):</div>
                                        {earnedBasic > 0 && <div>Basic: ₹{earnedBasic.toLocaleString()}</div>}
                                        {earnedHra > 0 && <div>HRA: ₹{earnedHra.toLocaleString()}</div>}
                                        {earnedTa > 0 && <div>TA: ₹{earnedTa.toLocaleString()}</div>}
                                        {earnedCea > 0 && <div>CEA: ₹{earnedCea.toLocaleString()}</div>}
                                        {earnedFi > 0 && <div>FI: ₹{earnedFi.toLocaleString()}</div>}
                                        {earnedEmpIncentive > 0 && <div>Employer Incentive: ₹{earnedEmpIncentive.toLocaleString()} (Fixed)</div>}
                                      </div>
                                      <div className="border-t border-slate-200 pt-1 mt-1 font-semibold text-slate-800">
                                        Total Earned: ₹{total.toLocaleString()}
                                      </div>
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs space-y-1">
                            {salary.incentive > 0 && <div className="text-green-600">+₹{salary.incentive.toLocaleString()} (I)</div>}
                            {salary.bonus > 0 && <div className="text-green-600">+₹{salary.bonus.toLocaleString()} (B)</div>}
                            {salary.overtime_amount > 0 && <div className="text-green-600">+₹{salary.overtime_amount.toLocaleString()} (OT)</div>}
                            {salary.reimbursement > 0 && <div className="text-green-600">+₹{salary.reimbursement.toLocaleString()} (R)</div>}
                            {salary.allowances > 0 && <div className="text-green-600">+₹{salary.allowances.toLocaleString()} (A)</div>}
                            {!salary.incentive && !salary.bonus && !salary.overtime_amount && !salary.reimbursement && !salary.allowances && '-'}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs space-y-1">
                            {(() => {
                              const policy = allPolicies.find(p => p.user_email === salary.employee_email && p.is_active);

                              if (!policy) {
                                // Fallback to stored values if no policy
                                return (
                                  <>
                                    {salary.employee_pf > 0 && <div className="text-red-600">-₹{salary.employee_pf.toLocaleString()} (PF)</div>}
                                    {salary.employee_esi > 0 && <div className="text-red-600">-₹{salary.employee_esi.toLocaleString()} (ESI)</div>}
                                    {salary.labour_welfare_employee > 0 && <div className="text-red-600">-₹{salary.labour_welfare_employee.toLocaleString()} (LWF)</div>}
                                    {salary.late_penalty > 0 && <div className="text-red-600">-₹{salary.late_penalty.toLocaleString()} (Late)</div>}
                                    {salary.absent_deduction > 0 && <div className="text-red-600">-₹{salary.absent_deduction.toLocaleString()} (Abs)</div>}
                                    {salary.unpaid_leave_deduction > 0 && <div className="text-red-600">-₹{salary.unpaid_leave_deduction.toLocaleString()} (UL)</div>}
                                    {salary.advance_recovery > 0 && <div className="text-orange-600 font-semibold">-₹{salary.advance_recovery.toLocaleString()} (Adv)</div>}
                                    {salary.other_deductions > 0 && <div className="text-red-600">-₹{salary.other_deductions.toLocaleString()} (Other)</div>}
                                  </>
                                );
                              }

                              // Real-time attendance calculation
                              const empAttendance = attendanceRecords.filter(a => a.user_email === salary.employee_email);
                              const presentCount = empAttendance.filter(a => a.status === 'present' || a.status === 'checked_out' || a.status === 'work_from_home').length;
                              const halfDayCount = empAttendance.filter(a => a.status === 'half_day').length;
                              const paidLeaveCount = empAttendance.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;

                              // Calculate total days in the selected month
                              const [year, month] = selectedMonth.split('-');
                              const totalDaysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();

                              // Calculate weekoff count (Mondays only)
                              let weekoffCount = 0;
                              for (let day = 1; day <= totalDaysInMonth; day++) {
                                const date = new Date(parseInt(year), parseInt(month) - 1, day);
                                if (date.getDay() === 1) weekoffCount++;
                              }

                              // Apply first absent day as paid logic
                              const absentCount = empAttendance.filter(a => a.status === 'absent').length;
                              const paidAbsentDays = Math.min(absentCount, 1);

                              // Calculate paid days (present + weekoff + paid leaves + first absent + half days counted as 0.5)
                              const paidDays = presentCount + weekoffCount + paidLeaveCount + paidAbsentDays + (halfDayCount * 0.5);

                              // Monthly salary components from policy
                              const policyBasic = policy.basic_salary || 0;
                              const policyHra = policy.hra || 0;
                              const policyTa = policy.travelling_allowance || 0;
                              const policyCea = policy.children_education_allowance || 0;
                              const policyFi = policy.fixed_incentive || 0;

                              // Calculate per day rates
                              const basicPerDay = policyBasic / totalDaysInMonth;
                              const hraPerDay = policyHra / totalDaysInMonth;
                              const taPerDay = policyTa / totalDaysInMonth;
                              const ceaPerDay = policyCea / totalDaysInMonth;
                              const fiPerDay = policyFi / totalDaysInMonth;

                              // Calculate earned amounts (per day × paid days)
                              const earnedBasic = Math.round(basicPerDay * paidDays);
                              const earnedHra = Math.round(hraPerDay * paidDays);
                              const earnedTa = Math.round(taPerDay * paidDays);
                              const earnedCea = Math.round(ceaPerDay * paidDays);
                              const earnedFi = Math.round(fiPerDay * paidDays);
                              const earnedGross = earnedBasic + earnedHra + earnedTa + earnedCea + earnedFi;

                              const employeePF = policy.employee_pf_percentage > 0
                                ? Math.round(earnedGross * policy.employee_pf_percentage / 100)
                                : (policy.employee_pf_fixed || 0);

                              const employeeESI = policy.employee_esi_percentage > 0
                                ? Math.round(earnedGross * policy.employee_esi_percentage / 100)
                                : (policy.employee_esi_fixed || 0);

                              const labourWelfareEmployee = policy.labour_welfare_employee || 0;

                              return (
                                <>
                                  {employeePF > 0 && <div className="text-red-600">-₹{employeePF.toLocaleString()} (PF)</div>}
                                  {employeeESI > 0 && <div className="text-red-600">-₹{employeeESI.toLocaleString()} (ESI)</div>}
                                  {labourWelfareEmployee > 0 && <div className="text-red-600">-₹{labourWelfareEmployee.toLocaleString()} (LWF)</div>}
                                  {salary.late_penalty > 0 && <div className="text-red-600">-₹{salary.late_penalty.toLocaleString()} (Late)</div>}
                                  {salary.absent_deduction > 0 && <div className="text-red-600">-₹{salary.absent_deduction.toLocaleString()} (Abs)</div>}
                                  {salary.unpaid_leave_deduction > 0 && <div className="text-red-600">-₹{salary.unpaid_leave_deduction.toLocaleString()} (UL)</div>}
                                  {salary.advance_recovery > 0 && <div className="text-orange-600 font-semibold">-₹{salary.advance_recovery.toLocaleString()} (Adv)</div>}
                                  {salary.other_deductions > 0 && <div className="text-red-600">-₹{salary.other_deductions.toLocaleString()} (Other)</div>}
                                  {employeePF === 0 && employeeESI === 0 && labourWelfareEmployee === 0 && 
                                   !salary.late_penalty && !salary.absent_deduction && !salary.unpaid_leave_deduction && 
                                   !salary.advance_recovery && !salary.other_deductions && '-'}
                                </>
                              );
                            })()}
                          </div>
                        </TableCell>
                        <TableCell className="font-semibold">
                          {(() => {
                            // Real-time net salary calculation
                            const policy = allPolicies.find(p => p.user_email === salary.employee_email && p.is_active);
                            if (!policy) return `₹${(salary.net_salary || 0).toLocaleString()}`;

                            // Real-time attendance calculation
                            const empAttendance = attendanceRecords.filter(a => a.user_email === salary.employee_email);
                            const presentCount = empAttendance.filter(a => a.status === 'present' || a.status === 'checked_out' || a.status === 'work_from_home').length;
                            const halfDayCount = empAttendance.filter(a => a.status === 'half_day').length;
                            const paidLeaveCount = empAttendance.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;

                            // Calculate total days in the selected month
                            const [year, month] = selectedMonth.split('-');
                            const totalDaysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();

                            // Calculate weekoff count (Mondays only) - same as Base Salary column
                            let weekoffCount = 0;
                            for (let day = 1; day <= totalDaysInMonth; day++) {
                              const date = new Date(parseInt(year), parseInt(month) - 1, day);
                              if (date.getDay() === 1) weekoffCount++;
                            }

                            // Apply first absent day as paid logic
                            const paidAbsentDays = Math.min(empAttendance.filter(a => a.status === 'absent').length, 1);
                            
                            // Calculate paid days (present + weekoff + paid leaves + first absent + half days counted as 0.5)
                            const paidDays = presentCount + weekoffCount + paidLeaveCount + paidAbsentDays + (halfDayCount * 0.5);

                            // Monthly salary components from policy
                            const policyBasic = policy.basic_salary || 0;
                            const policyHra = policy.hra || 0;
                            const policyTa = policy.travelling_allowance || 0;
                            const policyCea = policy.children_education_allowance || 0;
                            const policyFi = policy.fixed_incentive || 0;
                            const policyEmpIncentive = policy.employer_incentive || 0;

                            // Calculate per day rates
                            const basicPerDay = policyBasic / totalDaysInMonth;
                            const hraPerDay = policyHra / totalDaysInMonth;
                            const taPerDay = policyTa / totalDaysInMonth;
                            const ceaPerDay = policyCea / totalDaysInMonth;
                            const fiPerDay = policyFi / totalDaysInMonth;

                            // Calculate earned amounts (per day × paid days)
                            const earnedBasic = Math.round(basicPerDay * paidDays);
                            const earnedHra = Math.round(hraPerDay * paidDays);
                            const earnedTa = Math.round(taPerDay * paidDays);
                            const earnedCea = Math.round(ceaPerDay * paidDays);
                            const earnedFi = Math.round(fiPerDay * paidDays);
                            // Employer incentive is fixed, not prorated
                            const earnedEmpIncentive = policyEmpIncentive;
                            const earnedBase = earnedBasic + earnedHra + earnedTa + earnedCea + earnedFi + earnedEmpIncentive;

                            // Add adjustments
                            const totalEarnings = earnedBase + (salary.incentive || 0) + (salary.bonus || 0) + 
                                                 (salary.overtime_amount || 0) + (salary.reimbursement || 0) + 
                                                 (salary.allowances || 0);

                            // Calculate real-time statutory deductions from policy (based on earned base)
                            const employeePF = policy.employee_pf_percentage > 0
                              ? Math.round(earnedBase * policy.employee_pf_percentage / 100)
                              : (policy.employee_pf_fixed || 0);

                            const employeeESI = policy.employee_esi_percentage > 0
                              ? Math.round(earnedBase * policy.employee_esi_percentage / 100)
                              : (policy.employee_esi_fixed || 0);

                            const labourWelfareEmployee = policy.labour_welfare_employee || 0;

                            // Calculate total deductions
                            const totalDeductions = employeePF + employeeESI + labourWelfareEmployee +
                                                   (salary.late_penalty || 0) + (salary.absent_deduction || 0) + 
                                                   (salary.unpaid_leave_deduction || 0) + (salary.advance_recovery || 0) + 
                                                   (salary.other_deductions || 0);

                            const netSalary = totalEarnings - totalDeductions;
                            return `₹${netSalary.toLocaleString()}`;
                          })()}
                        </TableCell>
                        <TableCell>
                          {(() => {
                            const policy = allPolicies.find(p => p.user_email === salary.employee_email && p.is_active);
                            if (!policy) {
                              return <span className="text-orange-600 text-xs">No Policy</span>;
                            }

                            // Calculate monthly gross from policy
                            const monthlyGross = (policy.basic_salary || 0) + (policy.hra || 0) + 
                                                 (policy.travelling_allowance || 0) + (policy.children_education_allowance || 0) + 
                                                 (policy.fixed_incentive || 0);

                            // Calculate employer contributions
                            const employerPF = policy.employer_pf_percentage > 0 
                              ? Math.round(monthlyGross * policy.employer_pf_percentage / 100)
                              : (policy.employer_pf_fixed || 0);
                            
                            const employerESI = policy.employer_esi_percentage > 0
                              ? Math.round(monthlyGross * policy.employer_esi_percentage / 100)
                              : (policy.employer_esi_fixed || 0);
                            
                            const exGratia = policy.ex_gratia_percentage > 0
                              ? Math.round((policy.basic_salary || 0) * policy.ex_gratia_percentage / 100)
                              : (policy.ex_gratia_fixed || 0);

                            const totalEmployerContribution = employerPF + employerESI + 
                                                             (policy.labour_welfare_employer || 0) + 
                                                             exGratia + (policy.employer_incentive || 0);

                            const monthlyCTC = monthlyGross + totalEmployerContribution;
                            const annualCTC = monthlyCTC * 12;

                            return (
                              <div className="text-sm">
                                <div className="font-semibold text-purple-600">₹{monthlyCTC.toLocaleString()}/mo</div>
                                <div className="text-xs text-slate-500">₹{(annualCTC / 100000).toFixed(2)}L/yr</div>
                              </div>
                            );
                          })()}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {salary.locked ? (
                              <>
                                <Badge className={getStatusColor(salary.status)}>
                                  {salary.status}
                                </Badge>
                                <Lock className="w-3 h-3 text-orange-600" />
                              </>
                            ) : (
                              <Badge className={getStatusColor(salary.status)}>
                                {salary.status}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={() => {
                                setCurrentRecord(salary);
                                setAdjustmentDialogOpen(true);
                              }}
                              title="Add Adjustment"
                            >
                              <Plus className="w-4 h-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={() => {
                                setSelectedEmployee(salary.employee_email);
                                setAdvanceDialogOpen(true);
                              }}
                              title="Manage Advance"
                            >
                              <Wallet className="w-4 h-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={() => generateSlipMutation.mutate(salary.id)}
                              disabled={generateSlipMutation.isPending}
                              title="Download Slip"
                            >
                              <FileText className="w-4 h-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={() => emailSlipMutation.mutate(salary.id)}
                              disabled={emailSlipMutation.isPending}
                              title="Email Slip"
                            >
                              <Mail className="w-4 h-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={() => {
                                if (confirm(`Delete salary record for ${salary.employee_name}?`)) {
                                  deleteSalaryMutation.mutate(salary.id);
                                }
                              }}
                              disabled={salary.locked || deleteSalaryMutation.isPending}
                              className="text-red-600 hover:text-red-700"
                              title="Delete Record"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* Salary Policies Tab */}
        <TabsContent value="policies" className="space-y-6">
          <div className="flex justify-end">
            <Button 
              onClick={() => {
                setEditingPolicy(null);
                setPolicyFormOpen(true);
              }}
              className="bg-indigo-600 hover:bg-indigo-700 gap-2"
            >
              <Plus className="w-4 h-4" />
              Create Policy
            </Button>
          </div>

          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Salary Type</TableHead>
                  <TableHead>Gross Salary</TableHead>
                  <TableHead>CTC</TableHead>
                  <TableHead>Late Penalty</TableHead>
                  <TableHead>Overtime</TableHead>
                  <TableHead>Effective From</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {policiesLoading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8 text-slate-500">
                      Loading...
                    </TableCell>
                  </TableRow>
                ) : policies.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8 text-slate-500">
                      No salary policies found. Create one to get started.
                    </TableCell>
                  </TableRow>
                ) : (
                  policies.map((policy) => {
                    const user = allUsers.find(u => u.email === policy.user_email);
                    return (
                      <TableRow key={policy.id}>
                        <TableCell className="font-medium">
                          <div>
                            <div>{user?.full_name || 'Unknown'}</div>
                            <div className="text-xs text-slate-500">{policy.user_email}</div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {policy.salary_type?.replace('_', ' ')}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {(() => {
                            const gross = (policy.basic_salary || 0) + (policy.hra || 0) + 
                                        (policy.travelling_allowance || 0) + 
                                        (policy.children_education_allowance || 0) + 
                                        (policy.fixed_incentive || 0);
                            return (
                              <div className="text-sm">
                                <div className="font-semibold">₹{gross.toLocaleString()}/mo</div>
                                {policy.salary_type === 'per_day' && policy.per_day_salary > 0 && (
                                  <div className="text-xs text-slate-500">₹{policy.per_day_salary.toLocaleString()}/day</div>
                                )}
                                {policy.salary_type === 'per_hour' && policy.per_hour_salary > 0 && (
                                  <div className="text-xs text-slate-500">₹{policy.per_hour_salary.toLocaleString()}/hr</div>
                                )}
                              </div>
                            );
                          })()}
                        </TableCell>
                        <TableCell>
                          {(() => {
                            const monthlyGross = (policy.basic_salary || 0) + (policy.hra || 0) + 
                                               (policy.travelling_allowance || 0) + 
                                               (policy.children_education_allowance || 0) + 
                                               (policy.fixed_incentive || 0);

                            const employerPF = policy.employer_pf_percentage > 0 
                              ? Math.round(monthlyGross * policy.employer_pf_percentage / 100)
                              : (policy.employer_pf_fixed || 0);
                            
                            const employerESI = policy.employer_esi_percentage > 0
                              ? Math.round(monthlyGross * policy.employer_esi_percentage / 100)
                              : (policy.employer_esi_fixed || 0);
                            
                            const exGratia = policy.ex_gratia_percentage > 0
                              ? Math.round((policy.basic_salary || 0) * policy.ex_gratia_percentage / 100)
                              : (policy.ex_gratia_fixed || 0);

                            const totalEmployerContribution = employerPF + employerESI + 
                                                             (policy.labour_welfare_employer || 0) + 
                                                             exGratia + (policy.employer_incentive || 0);

                            const monthlyCTC = monthlyGross + totalEmployerContribution;
                            const annualCTC = monthlyCTC * 12;

                            return (
                              <div className="text-sm">
                                <div className="font-semibold text-purple-600">₹{monthlyCTC.toLocaleString()}/mo</div>
                                <div className="text-xs text-slate-500">₹{(annualCTC / 100000).toFixed(2)}L/yr</div>
                              </div>
                            );
                          })()}
                        </TableCell>
                        <TableCell>
                          {policy.late_penalty_enabled ? (
                            <span className="text-xs">₹{policy.late_penalty_per_minute}/min</span>
                          ) : (
                            <span className="text-slate-400">Disabled</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {policy.overtime_enabled ? (
                            <span className="text-xs">{policy.overtime_rate_multiplier}x</span>
                          ) : (
                            <span className="text-slate-400">Disabled</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {policy.effective_from ? format(new Date(policy.effective_from), 'dd MMM yyyy') : '-'}
                        </TableCell>
                        <TableCell>
                          <Badge className={policy.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-700'}>
                            {policy.is_active ? 'Active' : 'Inactive'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={() => {
                                setEditingPolicy(policy);
                                setPolicyFormOpen(true);
                              }}
                            >
                              Edit
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={() => {
                                if (confirm('Are you sure you want to delete this policy?')) {
                                  deletePolicyMutation.mutate(policy.id);
                                }
                              }}
                              className="text-red-600 hover:text-red-700"
                            >
                              Delete
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* Reports Tab */}
        <TabsContent value="reports" className="space-y-6">
          <div className="flex items-center justify-between">
            <Input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="w-48"
            />
            <Button
              variant="outline"
              onClick={() => exportReportMutation.mutate({ format: 'pdf' })}
              disabled={exportReportMutation.isPending}
              className="gap-2"
            >
              <Download className="w-4 h-4" />
              Export Report
            </Button>
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-blue-600 font-medium">Total Employees</p>
                    <p className="text-3xl font-bold text-blue-900 mt-1">{reportSalaries.length}</p>
                  </div>
                  <Users className="w-10 h-10 text-blue-600 opacity-80" />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-green-600 font-medium">Gross Payroll</p>
                    <p className="text-3xl font-bold text-green-900 mt-1">
                      ₹{(reportTotals.totalGross / 100000).toFixed(2)}L
                    </p>
                  </div>
                  <DollarSign className="w-10 h-10 text-green-600 opacity-80" />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-red-50 to-red-100 border-red-200">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-red-600 font-medium">Total Deductions</p>
                    <p className="text-3xl font-bold text-red-900 mt-1">
                      ₹{(reportTotals.totalDeductions / 100000).toFixed(2)}L
                    </p>
                  </div>
                  <FileText className="w-10 h-10 text-red-600 opacity-80" />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-purple-600 font-medium">Net Payable</p>
                    <p className="text-3xl font-bold text-purple-900 mt-1">
                      ₹{(reportTotals.totalNet / 100000).toFixed(2)}L
                    </p>
                  </div>
                  <CheckCircle className="w-10 h-10 text-purple-600 opacity-80" />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-amber-50 to-amber-100 border-amber-200">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-amber-600 font-medium">Avg Salary</p>
                    <p className="text-3xl font-bold text-amber-900 mt-1">
                      ₹{reportSalaries.length > 0 ? ((reportTotals.totalNet / reportSalaries.length) / 1000).toFixed(0) : 0}K
                    </p>
                  </div>
                  <BarChart3 className="w-10 h-10 text-amber-600 opacity-80" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Charts Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Department-wise Bar Chart */}
            <Card>
              <CardContent className="p-6">
                <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-indigo-600" />
                  Department-wise Salary Cost
                </h3>
                {Object.keys(deptSalaries).length > 0 ? (
                  <ResponsiveContainer width="100%" height={250}>
                    <BarChart data={Object.entries(deptSalaries).map(([name, total]) => ({ name, total }))}>
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip 
                        formatter={(value) => `₹${(value / 1000).toFixed(1)}K`}
                        contentStyle={{ backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '8px' }}
                      />
                      <Bar dataKey="total" fill="#4F46E5" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-64 flex items-center justify-center text-slate-400">
                    No department data available
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Status Distribution Pie Chart */}
            <Card>
              <CardContent className="p-6">
                <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                  <CheckCircle className="w-5 h-5 text-indigo-600" />
                  Status Distribution
                </h3>
                {Object.keys(statusCounts).length > 0 ? (
                  <ResponsiveContainer width="100%" height={250}>
                    <PieChart>
                      <Pie
                        data={Object.entries(statusCounts).map(([name, value]) => ({ name, value }))}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={90}
                        label={({ name, value }) => `${name}: ${value}`}
                      >
                        {Object.entries(statusCounts).map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={['#4F46E5', '#10B981', '#F59E0B', '#EF4444'][index % 4]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-64 flex items-center justify-center text-slate-400">
                    No status data available
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Salary Range Distribution */}
          <Card>
            <CardContent className="p-6">
              <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-indigo-600" />
                Salary Range Distribution
              </h3>
              {(() => {
                const ranges = [
                  { label: '< ₹10K', min: 0, max: 10000 },
                  { label: '₹10K - ₹25K', min: 10000, max: 25000 },
                  { label: '₹25K - ₹50K', min: 25000, max: 50000 },
                  { label: '₹50K - ₹75K', min: 50000, max: 75000 },
                  { label: '> ₹75K', min: 75000, max: Infinity }
                ];
                const distribution = ranges.map(range => ({
                  range: range.label,
                  count: reportSalaries.filter(s => 
                    (s.net_salary || 0) >= range.min && (s.net_salary || 0) < range.max
                  ).length
                })).filter(d => d.count > 0);
                
                return distribution.length > 0 ? (
                  <ResponsiveContainer width="100%" height={250}>
                    <BarChart data={distribution} layout="vertical">
                      <XAxis type="number" />
                      <YAxis type="category" dataKey="range" width={120} tick={{ fontSize: 12 }} />
                      <Tooltip 
                        formatter={(value) => `${value} employees`}
                        contentStyle={{ backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '8px' }}
                      />
                      <Bar dataKey="count" fill="#8B5CF6" radius={[0, 8, 8, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-64 flex items-center justify-center text-slate-400">
                    No salary data available
                  </div>
                );
              })()}
            </CardContent>
          </Card>

          {/* Deductions Breakdown & Top Employees */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Deductions Breakdown */}
            <Card>
              <CardContent className="p-6">
                <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-red-600" />
                  Deductions Breakdown
                </h3>
                {(() => {
                  const deductionTypes = [
                    { name: 'Late Penalty', value: reportSalaries.reduce((s, r) => s + (r.late_penalty || 0), 0) },
                    { name: 'Absent', value: reportSalaries.reduce((s, r) => s + (r.absent_deduction || 0), 0) },
                    { name: 'Unpaid Leave', value: reportSalaries.reduce((s, r) => s + (r.unpaid_leave_deduction || 0), 0) },
                    { name: 'Advance', value: reportSalaries.reduce((s, r) => s + (r.advance_recovery || 0), 0) },
                    { name: 'PF', value: reportSalaries.reduce((s, r) => s + (r.pf_amount || 0), 0) },
                    { name: 'ESI', value: reportSalaries.reduce((s, r) => s + (r.esi_amount || 0), 0) },
                    { name: 'TDS', value: reportSalaries.reduce((s, r) => s + (r.tds_amount || 0), 0) },
                    { name: 'Other', value: reportSalaries.reduce((s, r) => s + (r.other_deductions || 0), 0) }
                  ].filter(d => d.value > 0);

                  return deductionTypes.length > 0 ? (
                    <ResponsiveContainer width="100%" height={250}>
                      <PieChart>
                        <Pie
                          data={deductionTypes}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          label={({ name, value }) => `${name}: ₹${(value / 1000).toFixed(1)}K`}
                        >
                          {deductionTypes.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={['#EF4444', '#F97316', '#F59E0B', '#EAB308', '#84CC16', '#22C55E', '#10B981', '#14B8A6'][index % 8]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => `₹${value.toLocaleString()}`} />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-64 flex items-center justify-center text-slate-400">
                      No deductions this month
                    </div>
                  );
                })()}
              </CardContent>
            </Card>

            {/* Top Earners & High Deductions */}
            <Card>
              <CardContent className="p-6">
                <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                  <Users className="w-5 h-5 text-green-600" />
                  Top 5 Earners
                </h3>
                <div className="space-y-3 mb-6">
                  {(() => {
                    // Calculate real-time net salary for each employee to sort correctly
                    const salariesWithRealTimeNet = reportSalaries.map(salary => {
                      const policy = reportPolicies.find(p => p.user_email === salary.employee_email && p.is_active);
                      
                      if (!policy) {
                        return { ...salary, realTimeNet: salary.net_salary || 0 };
                      }
                      
                      // Real-time calculation
                      const empAttendance = reportAttendance.filter(a => a.user_email === salary.employee_email);
                      const presentCount = empAttendance.filter(a => a.status === 'present' || a.status === 'checked_out' || a.status === 'work_from_home').length;
                      const halfDayCount = empAttendance.filter(a => a.status === 'half_day').length;
                      const paidLeaveCount = empAttendance.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;
                      const absentCount = empAttendance.filter(a => a.status === 'absent').length;
                      
                      const [year, month] = selectedMonth.split('-');
                      const totalDaysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();
                      let weekoffCount = 0;
                      for (let day = 1; day <= totalDaysInMonth; day++) {
                        const date = new Date(parseInt(year), parseInt(month) - 1, day);
                        if (date.getDay() === 1) weekoffCount++;
                      }
                      
                      const paidAbsentDays = Math.min(absentCount, 1);
                      const paidDays = presentCount + weekoffCount + paidLeaveCount + paidAbsentDays + (halfDayCount * 0.5);
                      
                      const basicPerDay = (policy.basic_salary || 0) / totalDaysInMonth;
                      const hraPerDay = (policy.hra || 0) / totalDaysInMonth;
                      const taPerDay = (policy.travelling_allowance || 0) / totalDaysInMonth;
                      const ceaPerDay = (policy.children_education_allowance || 0) / totalDaysInMonth;
                      const fiPerDay = (policy.fixed_incentive || 0) / totalDaysInMonth;
                      
                      const earnedBase = Math.round(basicPerDay * paidDays) + Math.round(hraPerDay * paidDays) + 
                                        Math.round(taPerDay * paidDays) + Math.round(ceaPerDay * paidDays) + 
                                        Math.round(fiPerDay * paidDays) + (policy.employer_incentive || 0);
                      
                      const adjustments = (salary.incentive || 0) + (salary.bonus || 0) + 
                                         (salary.overtime_amount || 0) + (salary.reimbursement || 0) + 
                                         (salary.allowances || 0);
                      const grossEarnings = earnedBase + adjustments;
                      
                      const employeePF = policy.employee_pf_percentage > 0
                        ? Math.round(earnedBase * policy.employee_pf_percentage / 100)
                        : (policy.employee_pf_fixed || 0);
                      const employeeESI = policy.employee_esi_percentage > 0
                        ? Math.round(earnedBase * policy.employee_esi_percentage / 100)
                        : (policy.employee_esi_fixed || 0);
                      const labourWelfareEmployee = policy.labour_welfare_employee || 0;
                      
                      const totalDeductions = employeePF + employeeESI + labourWelfareEmployee +
                                             (salary.late_penalty || 0) + (salary.absent_deduction || 0) + 
                                             (salary.unpaid_leave_deduction || 0) + (salary.advance_recovery || 0) + 
                                             (salary.other_deductions || 0);
                      
                      return { ...salary, realTimeNet: grossEarnings - totalDeductions };
                    });
                    
                    return salariesWithRealTimeNet
                      .sort((a, b) => b.realTimeNet - a.realTimeNet)
                      .slice(0, 5)
                      .map((salary, idx) => (
                        <div key={salary.id} className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-green-600 text-white flex items-center justify-center font-bold text-sm">
                              {idx + 1}
                            </div>
                            <div>
                              <div className="font-medium text-sm">{salary.employee_name}</div>
                              <div className="text-xs text-slate-500">{salary.employee_email}</div>
                            </div>
                          </div>
                          <div className="font-bold text-green-600">
                            ₹{salary.realTimeNet.toLocaleString()}
                          </div>
                        </div>
                      ));
                  })()}
                </div>

                <h3 className="font-semibold text-lg mb-4 flex items-center gap-2 mt-6">
                  <FileText className="w-5 h-5 text-red-600" />
                  Highest Deductions
                </h3>
                <div className="space-y-3">
                  {(() => {
                    // Calculate real-time total deductions for each employee
                    const salariesWithRealTimeDeductions = reportSalaries.map(salary => {
                      const policy = reportPolicies.find(p => p.user_email === salary.employee_email && p.is_active);
                      
                      if (!policy) {
                        return { ...salary, realTimeDeductions: salary.total_deductions || 0 };
                      }
                      
                      // Real-time calculation
                      const empAttendance = reportAttendance.filter(a => a.user_email === salary.employee_email);
                      const presentCount = empAttendance.filter(a => a.status === 'present' || a.status === 'checked_out' || a.status === 'work_from_home').length;
                      const halfDayCount = empAttendance.filter(a => a.status === 'half_day').length;
                      const paidLeaveCount = empAttendance.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;
                      const absentCount = empAttendance.filter(a => a.status === 'absent').length;
                      
                      const [year, month] = selectedMonth.split('-');
                      const totalDaysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();
                      let weekoffCount = 0;
                      for (let day = 1; day <= totalDaysInMonth; day++) {
                        const date = new Date(parseInt(year), parseInt(month) - 1, day);
                        if (date.getDay() === 1) weekoffCount++;
                      }
                      
                      const paidAbsentDays = Math.min(absentCount, 1);
                      const paidDays = presentCount + weekoffCount + paidLeaveCount + paidAbsentDays + (halfDayCount * 0.5);
                      
                      const basicPerDay = (policy.basic_salary || 0) / totalDaysInMonth;
                      const hraPerDay = (policy.hra || 0) / totalDaysInMonth;
                      const taPerDay = (policy.travelling_allowance || 0) / totalDaysInMonth;
                      const ceaPerDay = (policy.children_education_allowance || 0) / totalDaysInMonth;
                      const fiPerDay = (policy.fixed_incentive || 0) / totalDaysInMonth;
                      
                      const earnedBase = Math.round(basicPerDay * paidDays) + Math.round(hraPerDay * paidDays) + 
                                        Math.round(taPerDay * paidDays) + Math.round(ceaPerDay * paidDays) + 
                                        Math.round(fiPerDay * paidDays) + (policy.employer_incentive || 0);
                      
                      const employeePF = policy.employee_pf_percentage > 0
                        ? Math.round(earnedBase * policy.employee_pf_percentage / 100)
                        : (policy.employee_pf_fixed || 0);
                      const employeeESI = policy.employee_esi_percentage > 0
                        ? Math.round(earnedBase * policy.employee_esi_percentage / 100)
                        : (policy.employee_esi_fixed || 0);
                      const labourWelfareEmployee = policy.labour_welfare_employee || 0;
                      
                      const totalDeductions = employeePF + employeeESI + labourWelfareEmployee +
                                             (salary.late_penalty || 0) + (salary.absent_deduction || 0) + 
                                             (salary.unpaid_leave_deduction || 0) + (salary.advance_recovery || 0) + 
                                             (salary.other_deductions || 0);
                      
                      return { ...salary, realTimeDeductions: totalDeductions };
                    });
                    
                    const topDeductions = salariesWithRealTimeDeductions
                      .filter(s => s.realTimeDeductions > 0)
                      .sort((a, b) => b.realTimeDeductions - a.realTimeDeductions)
                      .slice(0, 5);
                    
                    return topDeductions.length > 0 ? (
                      topDeductions.map((salary, idx) => (
                        <div key={salary.id} className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-red-600 text-white flex items-center justify-center font-bold text-sm">
                              {idx + 1}
                            </div>
                            <div>
                              <div className="font-medium text-sm">{salary.employee_name}</div>
                              <div className="text-xs text-slate-500">{salary.employee_email}</div>
                            </div>
                          </div>
                          <div className="font-bold text-red-600">
                            -₹{salary.realTimeDeductions.toLocaleString()}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-4 text-slate-400">No deductions this month</div>
                    );
                  })()}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Attendance Impact */}
          <Card>
            <CardContent className="p-6">
              <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-indigo-600" />
                Attendance Impact Analysis
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div className="text-center p-4 bg-green-50 rounded-lg">
                  <div className="text-2xl font-bold text-green-600">
                    {reportSalaries.reduce((sum, s) => sum + (s.present_days || 0), 0)}
                  </div>
                  <div className="text-xs text-slate-600 mt-1">Total Present Days</div>
                </div>
                <div className="text-center p-4 bg-red-50 rounded-lg">
                  <div className="text-2xl font-bold text-red-600">
                    {reportSalaries.reduce((sum, s) => sum + (s.absent_days || 0), 0)}
                  </div>
                  <div className="text-xs text-slate-600 mt-1">Total Absent Days</div>
                </div>
                <div className="text-center p-4 bg-blue-50 rounded-lg">
                  <div className="text-2xl font-bold text-blue-600">
                    {reportSalaries.reduce((sum, s) => sum + (s.paid_leave_days || 0), 0)}
                  </div>
                  <div className="text-xs text-slate-600 mt-1">Paid Leaves</div>
                </div>
                <div className="text-center p-4 bg-orange-50 rounded-lg">
                  <div className="text-2xl font-bold text-orange-600">
                    {reportSalaries.reduce((sum, s) => sum + (s.unpaid_leave_days || 0), 0)}
                  </div>
                  <div className="text-xs text-slate-600 mt-1">Unpaid Leaves</div>
                </div>
                <div className="text-center p-4 bg-purple-50 rounded-lg">
                  <div className="text-2xl font-bold text-purple-600">
                    {reportSalaries.reduce((sum, s) => sum + (s.overtime_hours || 0), 0)}h
                  </div>
                  <div className="text-xs text-slate-600 mt-1">Total Overtime</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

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
        salaryRecords={selectedSalaries}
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

      {/* Salary History Dialog */}
      <Dialog open={historyDialogOpen} onOpenChange={setHistoryDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Salary History - {selectedEmployee}</DialogTitle>
          </DialogHeader>
          <SalaryHistoryView employeeEmail={selectedEmployee} />
        </DialogContent>
      </Dialog>

      {/* Advance Management Dialog */}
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

  if (isLoading) {
    return <div className="text-center py-8 text-slate-500">Loading history...</div>;
  }

  if (history.length === 0) {
    return <div className="text-center py-8 text-slate-500">No salary history found</div>;
  }

  return (
    <div className="space-y-4">
      {history.map((record) => (
        <Card key={record.id}>
          <CardContent className="p-4">
            <div className="flex justify-between items-start mb-3">
              <div>
                <h4 className="font-semibold text-lg">{record.month}</h4>
                <Badge className={
                  record.status === 'paid' ? 'bg-green-100 text-green-700' :
                  record.status === 'approved' ? 'bg-blue-100 text-blue-700' :
                  'bg-slate-100 text-slate-700'
                }>
                  {record.status}
                </Badge>
              </div>
              <div className="text-right">
                <div className="text-sm text-slate-600">Net Salary</div>
                <div className="text-2xl font-bold text-green-600">
                  ₹{(record.net_salary || 0).toLocaleString()}
                </div>
              </div>
            </div>
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div>
                <div className="text-slate-600">Gross Salary</div>
                <div className="font-semibold">₹{(record.gross_salary || 0).toLocaleString()}</div>
              </div>
              <div>
                <div className="text-slate-600">Deductions</div>
                <div className="font-semibold text-red-600">₹{(record.total_deductions || 0).toLocaleString()}</div>
              </div>
              <div>
                <div className="text-slate-600">Present Days</div>
                <div className="font-semibold">{record.present_days || 0}</div>
              </div>
              <div>
                <div className="text-slate-600">Absent Days</div>
                <div className="font-semibold">{record.absent_days || 0}</div>
              </div>
            </div>

            {record.payment_date && (
              <div className="mt-3 text-xs text-slate-500">
                Paid on: {format(new Date(record.payment_date), 'dd MMM yyyy')}
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}