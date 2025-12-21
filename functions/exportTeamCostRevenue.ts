import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const users = await base44.entities.User.list('full_name', 500);
    const receivables = await base44.entities.PaymentReceivable.list('-created_date', 1000);
    const salaries = await base44.entities.SalaryRecord.list('-month', 500);
    const pettyCash = await base44.entities.PettyCashReimbursement.list('-created_date', 500);
    
    let csv = 'Team Member,Revenue Generated,Salary Paid,Expenses,Total Cost,Net Contribution,ROI %\n';
    
    users.forEach(u => {
      const userReceivables = receivables.filter(r => r.cp_email === u.email || r.created_by === u.email);
      const totalRevenue = userReceivables.reduce((sum, r) => sum + (r.received_amount || 0), 0);
      
      const userSalaries = salaries.filter(s => s.employee_email === u.email);
      const salaryPaid = userSalaries.reduce((sum, s) => sum + (s.net_salary || 0), 0);
      
      const userPettyCash = pettyCash.filter(p => p.employee_email === u.email && p.status === 'paid');
      const pettyCashPaid = userPettyCash.reduce((sum, p) => sum + (p.amount || 0), 0);
      
      const totalCost = salaryPaid + pettyCashPaid;
      const netContribution = totalRevenue - totalCost;
      const roi = totalCost > 0 ? ((netContribution / totalCost) * 100) : 0;
      
      csv += `${u.full_name || u.email},${totalRevenue},${salaryPaid},${pettyCashPaid},${totalCost},${netContribution},${roi.toFixed(2)}\n`;
    });
    
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': 'attachment; filename=team_cost_revenue.csv'
      }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});