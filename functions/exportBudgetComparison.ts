import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const payables = await base44.entities.PaymentPayable.list('-created_date', 1000);
    const marketingExpenses = await base44.entities.MarketingExpense.list('-created_date', 500);
    const salaries = await base44.entities.SalaryRecord.list('-month', 500);
    const pettyCashBudgets = await base44.entities.PettyCashBudget.list('budget_name', 100);
    
    let csv = 'Category,Budget,Spent,Remaining,Utilization %,Status\n';
    
    const categories = {
      'Marketing': {
        budget: marketingExpenses.reduce((sum, m) => sum + (m.allocated_budget || 0), 0),
        spent: marketingExpenses.reduce((sum, m) => sum + (m.spent_amount || 0), 0)
      },
      'Salaries': {
        budget: salaries.reduce((sum, s) => sum + (s.gross_salary || 0), 0),
        spent: salaries.filter(s => s.status === 'paid').reduce((sum, s) => sum + (s.net_salary || 0), 0)
      },
      'Operational': {
        budget: 0,
        spent: payables.filter(p => p.category === 'operational').reduce((sum, p) => sum + (p.amount || 0), 0)
      },
      'IT & Tech': {
        budget: 0,
        spent: payables.filter(p => p.category === 'it_tech').reduce((sum, p) => sum + (p.amount || 0), 0)
      },
      'Statutory': {
        budget: 0,
        spent: payables.filter(p => p.category === 'statutory').reduce((sum, p) => sum + (p.amount || 0), 0)
      },
      'Petty Cash': {
        budget: pettyCashBudgets.reduce((sum, b) => sum + (b.monthly_limit || 0), 0),
        spent: pettyCashBudgets.reduce((sum, b) => sum + (b.spent_amount || 0), 0)
      }
    };
    
    Object.entries(categories).forEach(([name, data]) => {
      const utilizationPct = data.budget > 0 ? (data.spent / data.budget * 100) : 0;
      const remaining = data.budget - data.spent;
      const status = utilizationPct > 100 ? 'Over Budget' : utilizationPct > 80 ? 'Warning' : 'On Track';
      
      csv += `${name},${data.budget},${data.spent},${remaining},${utilizationPct.toFixed(2)},${status}\n`;
    });
    
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': 'attachment; filename=budget_comparison.csv'
      }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});