import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { format, startOfMonth, endOfMonth, addMonths } from 'date-fns';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  AlertTriangle,
  Calendar,
  DollarSign,
  CreditCard,
  PieChart,
  BarChart3,
  ArrowUpRight,
  ArrowDownRight,
  Building2,
  Brain,
  Receipt
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';

export default function FinanceDashboard() {
  const [selectedPeriod, setSelectedPeriod] = useState('month');

  const { data: receivables = [], isLoading: loadingReceivables } = useQuery({
    queryKey: ['receivables'],
    queryFn: () => base44.entities.PaymentReceivable.list('-payment_date', 1000),
  });

  const { data: payables = [], isLoading: loadingPayables } = useQuery({
    queryKey: ['payables'],
    queryFn: () => base44.entities.PaymentPayable.list('-due_date', 1000),
  });

  const { data: forecasts = [] } = useQuery({
    queryKey: ['forecasts'],
    queryFn: () => base44.entities.CashFlowForecast.list('-month', 12),
  });

  const { data: alerts = [] } = useQuery({
    queryKey: ['financial-alerts'],
    queryFn: () => base44.entities.FinancialAlert.filter({ status: 'active' }, '-created_date', 50),
  });

  const { data: marketingExpenses = [] } = useQuery({
    queryKey: ['marketing-expenses'],
    queryFn: () => base44.entities.MarketingExpense.list('-created_date', 500),
  });

  const { data: salaryRecords = [] } = useQuery({
    queryKey: ['salary-records'],
    queryFn: () => base44.entities.SalaryRecord.list('-month', 500),
  });

  const { data: pettyCash = [] } = useQuery({
    queryKey: ['petty-cash'],
    queryFn: () => base44.entities.PettyCashReimbursement.list('-created_date', 500),
  });

  // Calculate key metrics
  const metrics = useMemo(() => {
    const today = new Date();
    const monthStart = startOfMonth(today);
    const monthEnd = endOfMonth(today);

    // Helper to safely parse numbers
    const toNum = (val) => {
      const num = parseFloat(val);
      return isNaN(num) ? 0 : num;
    };

    // Total receivables
    const totalReceivable = receivables.reduce((sum, r) => sum + toNum(r.amount), 0);
    const totalReceived = receivables.reduce((sum, r) => sum + toNum(r.received_amount), 0);
    const pendingReceivable = receivables.reduce((sum, r) => sum + toNum(r.pending_amount), 0);

    // Total payables
    const totalPayable = payables.reduce((sum, p) => sum + toNum(p.amount), 0);
    const totalPaid = payables.reduce((sum, p) => sum + toNum(p.paid_amount), 0);
    const pendingPayable = payables.reduce((sum, p) => sum + toNum(p.pending_amount), 0);

    // Current month receivables
    const monthReceivables = receivables.filter(r => {
      if (!r.payment_date) return false;
      const date = new Date(r.payment_date);
      return date >= monthStart && date <= monthEnd;
    });
    const monthExpectedInflow = monthReceivables.reduce((sum, r) => sum + toNum(r.amount), 0);

    // Current month payables
    const monthPayables = payables.filter(p => {
      if (!p.due_date) return false;
      const date = new Date(p.due_date);
      return date >= monthStart && date <= monthEnd;
    });
    let monthExpectedOutflow = monthPayables.reduce((sum, p) => sum + toNum(p.amount), 0);

    // Add current month salaries to outflow
    const currentMonthStr = format(today, 'yyyy-MM');
    const monthSalaries = salaryRecords.filter(s => s.month === currentMonthStr && s.status !== 'paid');
    monthExpectedOutflow += monthSalaries.reduce((sum, s) => sum + toNum(s.net_salary), 0);

    // Add approved petty cash reimbursements to outflow
    const pettyCashApproved = pettyCash.filter(p => p.status === 'approved');
    monthExpectedOutflow += pettyCashApproved.reduce((sum, p) => sum + toNum(p.amount), 0);

    // Overdue amounts
    const overdueReceivables = receivables.filter(r => 
      r.status === 'overdue' || (r.payment_date && new Date(r.payment_date) < today && r.status === 'pending')
    );
    const overduePayables = payables.filter(p => 
      p.status === 'overdue' || (p.due_date && new Date(p.due_date) < today && p.status === 'pending')
    );

    // Marketing spend
    const totalMarketingSpend = marketingExpenses.reduce((sum, m) => sum + toNum(m.spent_amount), 0);
    const marketingBudget = marketingExpenses.reduce((sum, m) => sum + toNum(m.allocated_budget), 0);

    // Salary spend
    const totalSalaryPaid = salaryRecords.filter(s => s.status === 'paid').reduce((sum, s) => sum + toNum(s.net_salary), 0);
    const totalSalaryPending = salaryRecords.filter(s => s.status !== 'paid').reduce((sum, s) => sum + toNum(s.net_salary), 0);

    // Petty cash reimbursements
    const pettyCashPending = pettyCash.filter(p => p.status === 'approved').reduce((sum, p) => sum + toNum(p.amount), 0);
    const pettyCashPaid = pettyCash.filter(p => p.status === 'paid').reduce((sum, p) => sum + toNum(p.amount), 0);

    // Current balance (simplified - received - paid)
    const currentBalance = totalReceived - totalPaid;

    // Net cash flow
    const netCashFlow = currentBalance;

    return {
      currentBalance,
      totalReceived,
      totalPaid,
      pendingReceivable,
      pendingPayable,
      monthExpectedInflow,
      monthExpectedOutflow,
      overdueReceivables: overdueReceivables.length,
      overduePayables: overduePayables.length,
      totalMarketingSpend,
      marketingBudget,
      totalSalaryPaid,
      totalSalaryPending,
      pettyCashPending,
      pettyCashPaid,
      netCashFlow,
      forecastNext3Months: forecasts.slice(0, 3).reduce((sum, f) => sum + toNum(f.net_cashflow), 0)
    };
  }, [receivables, payables, forecasts, marketingExpenses, salaryRecords, pettyCash]);

  const isLoading = loadingReceivables || loadingPayables;

  if (isLoading) {
    return (
      <div className="p-6 lg:p-8 space-y-6">
        <Skeleton className="h-12 w-96" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
              <Building2 className="w-8 h-8 text-indigo-600" />
              Financial Dashboard
            </h1>
            <p className="text-slate-600 mt-1">Real-time financial overview and forecasting</p>
          </div>
          <div className="flex gap-2">
            <Link to={createPageUrl('Receivables')}>
              <Button variant="outline">
                <TrendingUp className="w-4 h-4 mr-2" />
                Receivables
              </Button>
            </Link>
            <Link to={createPageUrl('Payables')}>
              <Button variant="outline">
                <TrendingDown className="w-4 h-4 mr-2" />
                Payables
              </Button>
            </Link>
          </div>
        </div>

        {/* Alerts Section */}
        {alerts.length > 0 && (
          <Card className="border-orange-200 bg-orange-50">
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-orange-600 mt-0.5" />
                <div className="flex-1">
                  <h3 className="font-semibold text-orange-900 mb-2">Active Alerts ({alerts.length})</h3>
                  <div className="space-y-2">
                    {alerts.slice(0, 3).map((alert) => (
                      <div key={alert.id} className="flex items-center justify-between bg-white p-2 rounded">
                        <div>
                          <span className="font-medium text-sm">{alert.title}</span>
                          <p className="text-xs text-slate-600">{alert.message}</p>
                        </div>
                        <Badge variant={alert.severity === 'critical' ? 'destructive' : 'default'}>
                          {alert.severity}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="bg-gradient-to-br from-indigo-500 to-indigo-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-indigo-100 text-sm">Current Balance</span>
                <Wallet className="w-5 h-5 text-indigo-200" />
              </div>
              <p className="text-3xl font-bold">₹{((metrics.currentBalance || 0) / 1000).toFixed(2)}K</p>
              <p className="text-xs text-indigo-100 mt-1">Cash on hand</p>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-emerald-500 to-green-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-green-100 text-sm">Total Received</span>
                <ArrowUpRight className="w-5 h-5 text-green-200" />
              </div>
              <p className="text-3xl font-bold">₹{((metrics.totalReceived || 0) / 1000).toFixed(2)}K</p>
              <p className="text-xs text-green-100 mt-1">Pending: ₹{((metrics.pendingReceivable || 0) / 1000).toFixed(2)}K</p>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-red-500 to-rose-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-red-100 text-sm">Total Paid</span>
                <ArrowDownRight className="w-5 h-5 text-red-200" />
              </div>
              <p className="text-3xl font-bold">₹{((metrics.totalPaid || 0) / 1000).toFixed(2)}K</p>
              <p className="text-xs text-red-100 mt-1">Pending: ₹{((metrics.pendingPayable || 0) / 1000).toFixed(2)}K</p>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-purple-500 to-pink-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-purple-100 text-sm">Marketing Spend</span>
                <PieChart className="w-5 h-5 text-purple-200" />
              </div>
              <p className="text-3xl font-bold">₹{((metrics.totalMarketingSpend || 0) / 1000).toFixed(2)}K</p>
              <p className="text-xs text-purple-100 mt-1">Budget: ₹{((metrics.marketingBudget || 0) / 1000).toFixed(2)}K</p>
            </CardContent>
          </Card>
        </div>

        {/* This Month Overview */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-indigo-600" />
                This Month
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center p-3 bg-green-50 rounded-lg">
                <div>
                  <p className="text-sm text-slate-600">Expected Inflow</p>
                  <p className="text-2xl font-bold text-green-700">₹{((metrics.monthExpectedInflow || 0) / 1000).toFixed(2)}K</p>
                </div>
                <TrendingUp className="w-8 h-8 text-green-600" />
              </div>
              <div className="flex justify-between items-center p-3 bg-red-50 rounded-lg">
                <div>
                  <p className="text-sm text-slate-600">Expected Outflow</p>
                  <p className="text-2xl font-bold text-red-700">₹{((metrics.monthExpectedOutflow || 0) / 1000).toFixed(2)}K</p>
                </div>
                <TrendingDown className="w-8 h-8 text-red-600" />
              </div>
              <div className="flex justify-between items-center p-3 bg-indigo-50 rounded-lg">
                <div>
                  <p className="text-sm text-slate-600">Net Cash Flow</p>
                  <p className={`text-2xl font-bold ${(metrics.netCashFlow || 0) >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                    ₹{((metrics.netCashFlow || 0) / 1000).toFixed(2)}K
                  </p>
                </div>
                <BarChart3 className="w-8 h-8 text-indigo-600" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-orange-600" />
                Attention Required
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between items-center p-3 bg-orange-50 rounded-lg">
                <div>
                  <p className="text-sm text-slate-600">Overdue Receivables</p>
                  <p className="text-xl font-bold text-orange-700">{metrics.overdueReceivables} items</p>
                </div>
                <Badge variant="destructive">{metrics.overdueReceivables}</Badge>
              </div>
              <div className="flex justify-between items-center p-3 bg-red-50 rounded-lg">
                <div>
                  <p className="text-sm text-slate-600">Overdue Payables</p>
                  <p className="text-xl font-bold text-red-700">{metrics.overduePayables} items</p>
                </div>
                <Badge variant="destructive">{metrics.overduePayables}</Badge>
              </div>
              <div className="flex justify-between items-center p-3 bg-blue-50 rounded-lg">
                <div>
                  <p className="text-sm text-slate-600">Next 3 Months Forecast</p>
                  <p className={`text-xl font-bold ${(metrics.forecastNext3Months || 0) >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                    ₹{((metrics.forecastNext3Months || 0) / 1000).toFixed(2)}K
                  </p>
                </div>
                <TrendingUp className="w-6 h-6 text-blue-600" />
              </div>
              <div className="flex justify-between items-center p-3 bg-purple-50 rounded-lg">
                <div>
                  <p className="text-sm text-slate-600">Petty Cash Pending</p>
                  <p className="text-xl font-bold text-purple-700">₹{((metrics.pettyCashPending || 0) / 1000).toFixed(2)}K</p>
                </div>
                <Wallet className="w-6 h-6 text-purple-600" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Link to={createPageUrl('Receivables')}>
                <Button variant="outline" className="w-full">
                  <DollarSign className="w-4 h-4 mr-2" />
                  Add Receivable
                </Button>
              </Link>
              <Link to={createPageUrl('Payables')}>
                <Button variant="outline" className="w-full">
                  <CreditCard className="w-4 h-4 mr-2" />
                  Add Payable
                </Button>
              </Link>
              <Link to={createPageUrl('CashFlowForecast')}>
                <Button variant="outline" className="w-full">
                  <BarChart3 className="w-4 h-4 mr-2" />
                  View Forecast
                </Button>
              </Link>
              <Link to={createPageUrl('MarketingExpenses')}>
                <Button variant="outline" className="w-full">
                  <PieChart className="w-4 h-4 mr-2" />
                  Marketing
                </Button>
              </Link>
              <Link to={createPageUrl('SalaryManagement')}>
                <Button variant="outline" className="w-full">
                  <PieChart className="w-4 h-4 mr-2" />
                  Salaries
                </Button>
              </Link>
              <Link to={createPageUrl('FinancialReports')}>
                <Button variant="outline" className="w-full">
                  <PieChart className="w-4 h-4 mr-2" />
                  Reports
                </Button>
              </Link>
              <Link to={createPageUrl('AIFinanceInsights')}>
                <Button className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700">
                  <Building2 className="w-4 h-4 mr-2" />
                  AI Insights
                </Button>
              </Link>
              <Link to={createPageUrl('PettyCashReimbursement')}>
                <Button variant="outline" className="w-full">
                  <Receipt className="w-4 h-4 mr-2" />
                  Petty Cash
                </Button>
              </Link>
              <Link to={createPageUrl('PaymentsCalendar')}>
                <Button variant="outline" className="w-full">
                  <Calendar className="w-4 h-4 mr-2" />
                  Payment Calendar
                </Button>
              </Link>
              <Link to={createPageUrl('ProjectPnL')}>
                <Button variant="outline" className="w-full">
                  <Building2 className="w-4 h-4 mr-2" />
                  Project P&L
                </Button>
              </Link>
              <Link to={createPageUrl('TeamCostRevenue')}>
                <Button variant="outline" className="w-full">
                  <PieChart className="w-4 h-4 mr-2" />
                  Team Cost/Revenue
                </Button>
              </Link>
              <Link to={createPageUrl('BudgetComparison')}>
                <Button variant="outline" className="w-full">
                  <BarChart3 className="w-4 h-4 mr-2" />
                  Budget vs Actual
                </Button>
              </Link>
              </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}