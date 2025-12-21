import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { report_type = 'monthly', target_audience = 'cfo' } = await req.json();

    // Fetch comprehensive data
    const receivables = await base44.entities.PaymentReceivable.list('-payment_date', 500);
    const payables = await base44.entities.PaymentPayable.list('-due_date', 500);
    const marketingExpenses = await base44.entities.MarketingExpense.list('-created_date', 200);
    const salaries = await base44.entities.SalaryRecord.list('-month', 200);
    const alerts = await base44.entities.FinancialAlert.filter({ status: 'active' });

    // Calculate comprehensive metrics
    const metrics = {
      income: {
        total: receivables.reduce((sum, r) => sum + (r.amount || 0), 0),
        received: receivables.reduce((sum, r) => sum + (r.received_amount || 0), 0),
        pending: receivables.reduce((sum, r) => sum + (r.pending_amount || 0), 0),
        by_category: {}
      },
      expenses: {
        total: payables.reduce((sum, p) => sum + (p.amount || 0), 0),
        paid: payables.reduce((sum, p) => sum + (p.paid_amount || 0), 0),
        pending: payables.reduce((sum, p) => sum + (p.pending_amount || 0), 0),
        by_category: {}
      },
      marketing: {
        spent: marketingExpenses.reduce((sum, m) => sum + (m.spent_amount || 0), 0),
        budget: marketingExpenses.reduce((sum, m) => sum + (m.allocated_budget || 0), 0),
        leads: marketingExpenses.reduce((sum, m) => sum + (m.leads_generated || 0), 0),
        campaigns: marketingExpenses.length
      },
      salaries: {
        paid: salaries.filter(s => s.status === 'paid').reduce((sum, s) => sum + (s.net_salary || 0), 0),
        pending: salaries.filter(s => s.status !== 'paid').reduce((sum, s) => sum + (s.net_salary || 0), 0)
      },
      alerts: alerts.length,
      net_position: receivables.reduce((sum, r) => sum + (r.received_amount || 0), 0) - payables.reduce((sum, p) => sum + (p.paid_amount || 0), 0)
    };

    // Category breakdowns
    receivables.forEach(r => {
      if (!metrics.income.by_category[r.category]) {
        metrics.income.by_category[r.category] = 0;
      }
      metrics.income.by_category[r.category] += r.amount || 0;
    });

    payables.forEach(p => {
      if (!metrics.expenses.by_category[p.category]) {
        metrics.expenses.by_category[p.category] = 0;
      }
      metrics.expenses.by_category[p.category] += p.amount || 0;
    });

    const audienceMap = {
      cfo: 'CFO - focus on financial health, risks, and strategic decisions',
      board: 'Board of Directors - high-level overview with key insights',
      investor: 'Investors - growth metrics, ROI, and financial stability',
      management: 'Management Team - operational insights and action items'
    };

    const prompt = `You are a financial report writer for a real estate business. Generate a comprehensive ${report_type} financial narrative report for ${audienceMap[target_audience]}.

FINANCIAL DATA:
${JSON.stringify(metrics, null, 2)}

Create a well-structured report with:

1. EXECUTIVE SUMMARY (3-4 sentences)
2. FINANCIAL HIGHLIGHTS
   - Income performance
   - Expense analysis
   - Net position
3. DETAILED ANALYSIS
   - Revenue streams breakdown
   - Cost structure analysis
   - Marketing ROI
   - Cash flow health
4. KEY CONCERNS & RISKS
5. OPPORTUNITIES & RECOMMENDATIONS
6. OUTLOOK & PROJECTIONS

Tone: Professional, data-driven, actionable
Format: Clear sections with bullet points
Focus: ${target_audience} perspective`;

    const narrative = await base44.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: {
        type: 'object',
        properties: {
          executive_summary: { type: 'string' },
          financial_highlights: { 
            type: 'object',
            properties: {
              income_summary: { type: 'string' },
              expense_summary: { type: 'string' },
              net_position_summary: { type: 'string' }
            }
          },
          detailed_analysis: { type: 'string' },
          concerns_and_risks: { type: 'array', items: { type: 'string' } },
          opportunities: { type: 'array', items: { type: 'string' } },
          recommendations: { type: 'array', items: { type: 'string' } },
          outlook: { type: 'string' }
        }
      }
    });

    return Response.json({
      success: true,
      report: narrative,
      metrics,
      generated_at: new Date().toISOString()
    });

  } catch (error) {
    return Response.json({ 
      error: error.message 
    }, { status: 500 });
  }
});