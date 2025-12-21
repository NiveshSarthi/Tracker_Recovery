import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Fetch recent data for anomaly detection
    const receivables = await base44.entities.PaymentReceivable.list('-created_date', 500);
    const payables = await base44.entities.PaymentPayable.list('-created_date', 500);
    const marketingExpenses = await base44.entities.MarketingExpense.list('-created_date', 200);
    const salaries = await base44.entities.SalaryRecord.list('-month', 200);

    // Prepare data patterns
    const last30Days = new Date();
    last30Days.setDate(last30Days.getDate() - 30);

    const recentReceivables = receivables.filter(r => new Date(r.created_date) > last30Days);
    const recentPayables = payables.filter(p => new Date(p.created_date) > last30Days);
    const recentMarketing = marketingExpenses.filter(m => new Date(m.created_date) > last30Days);

    // Calculate patterns
    const patterns = {
      receivables: {
        count: recentReceivables.length,
        total: recentReceivables.reduce((sum, r) => sum + (r.amount || 0), 0),
        overdue_rate: recentReceivables.filter(r => r.status === 'overdue').length / recentReceivables.length,
        avg_amount: recentReceivables.reduce((sum, r) => sum + (r.amount || 0), 0) / recentReceivables.length
      },
      payables: {
        count: recentPayables.length,
        total: recentPayables.reduce((sum, p) => sum + (p.amount || 0), 0),
        overdue_rate: recentPayables.filter(p => p.status === 'overdue').length / recentPayables.length,
        avg_amount: recentPayables.reduce((sum, p) => sum + (p.amount || 0), 0) / recentPayables.length,
        by_category: {}
      },
      marketing: {
        total_spend: recentMarketing.reduce((sum, m) => sum + (m.spent_amount || 0), 0),
        total_budget: recentMarketing.reduce((sum, m) => sum + (m.allocated_budget || 0), 0),
        campaigns: recentMarketing.length,
        total_leads: recentMarketing.reduce((sum, m) => sum + (m.leads_generated || 0), 0),
        avg_cpl: recentMarketing.reduce((sum, m) => sum + (m.cost_per_lead || 0), 0) / recentMarketing.length
      },
      salaries: {
        total: salaries.reduce((sum, s) => sum + (s.net_salary || 0), 0),
        count: salaries.length,
        avg: salaries.reduce((sum, s) => sum + (s.net_salary || 0), 0) / salaries.length
      }
    };

    // Category breakdown for payables
    recentPayables.forEach(p => {
      if (!patterns.payables.by_category[p.category]) {
        patterns.payables.by_category[p.category] = { count: 0, total: 0 };
      }
      patterns.payables.by_category[p.category].count++;
      patterns.payables.by_category[p.category].total += p.amount || 0;
    });

    const prompt = `You are an AI financial auditor for a real estate business. Analyze recent financial data for anomalies, unusual patterns, and risks.

RECENT FINANCIAL PATTERNS (Last 30 Days):
${JSON.stringify(patterns, null, 2)}

Detect and report:
1. EXPENSE ANOMALIES
   - Unusual spikes in any category
   - Budget overruns
   - Unexpected cost increases
   
2. REVENUE ANOMALIES
   - Collection delays
   - Booking slowdowns
   - Unusual payment patterns
   
3. MARKETING EFFICIENCY ISSUES
   - ROI drops
   - CPL increases
   - Campaign underperformance
   
4. CASH FLOW RISKS
   - Increasing burn rate
   - Delayed payments
   - Balance concerns
   
5. OPERATIONAL RED FLAGS
   - Salary vs revenue ratio
   - Department overspending
   - Fixed cost creep

For each anomaly provide:
- Severity (low/medium/high/critical)
- Description
- Impact estimate
- Recommended action`;

    const result = await base44.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: {
        type: 'object',
        properties: {
          anomalies: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                type: { type: 'string' },
                severity: { type: 'string' },
                title: { type: 'string' },
                description: { type: 'string' },
                impact: { type: 'string' },
                recommended_action: { type: 'string' }
              }
            }
          },
          overall_risk_score: { type: 'number' },
          summary: { type: 'string' }
        }
      }
    });

    // Auto-create critical alerts
    if (result.anomalies) {
      for (const anomaly of result.anomalies) {
        if (anomaly.severity === 'critical' || anomaly.severity === 'high') {
          await base44.entities.FinancialAlert.create({
            alert_type: 'high_expense',
            severity: anomaly.severity === 'critical' ? 'critical' : 'warning',
            title: anomaly.title,
            message: anomaly.description,
            status: 'active'
          });
        }
      }
    }

    return Response.json({
      success: true,
      detection: result,
      patterns,
      analyzed_at: new Date().toISOString()
    });

  } catch (error) {
    return Response.json({ 
      error: error.message 
    }, { status: 500 });
  }
});