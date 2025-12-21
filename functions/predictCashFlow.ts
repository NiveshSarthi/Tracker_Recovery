import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { months = 6 } = await req.json();

    // Fetch historical data
    const receivables = await base44.entities.PaymentReceivable.list('-payment_date', 500);
    const payables = await base44.entities.PaymentPayable.list('-due_date', 500);
    const forecasts = await base44.entities.CashFlowForecast.list('-month', 12);

    // Prepare data summary
    const historicalSummary = {
      total_receivables: receivables.length,
      total_payables: payables.length,
      avg_monthly_inflow: receivables.reduce((sum, r) => sum + (r.amount || 0), 0) / 12,
      avg_monthly_outflow: payables.reduce((sum, p) => sum + (p.amount || 0), 0) / 12,
      receivables_by_category: {},
      payables_by_category: {},
      recent_forecasts: forecasts.slice(0, 6)
    };

    // Group by category
    receivables.forEach(r => {
      if (!historicalSummary.receivables_by_category[r.category]) {
        historicalSummary.receivables_by_category[r.category] = 0;
      }
      historicalSummary.receivables_by_category[r.category] += r.amount || 0;
    });

    payables.forEach(p => {
      if (!historicalSummary.payables_by_category[p.category]) {
        historicalSummary.payables_by_category[p.category] = 0;
      }
      historicalSummary.payables_by_category[p.category] += p.amount || 0;
    });

    const prompt = `You are a financial forecasting AI for a real estate business. Based on historical data, predict cash flow for the next ${months} months.

Historical Data:
${JSON.stringify(historicalSummary, null, 2)}

Provide a detailed ${months}-month forecast with:
1. Monthly expected inflow (bookings, installments, commissions)
2. Monthly expected outflow (salaries, marketing, operations)
3. Net cash flow per month
4. Projected closing balance
5. Risk level (low/medium/high/critical)
6. Key insights and recommendations
7. Best case and worst case scenarios
8. Recommended actions to improve cash position

Consider:
- Real estate market seasonality
- Booking cycles
- Payment collection patterns
- Fixed vs variable costs
- Growth trends`;

    const result = await base44.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: {
        type: 'object',
        properties: {
          forecast_months: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                month: { type: 'string' },
                expected_inflow: { type: 'number' },
                expected_outflow: { type: 'number' },
                net_cashflow: { type: 'number' },
                closing_balance: { type: 'number' },
                risk_level: { type: 'string' }
              }
            }
          },
          key_insights: { type: 'array', items: { type: 'string' } },
          recommendations: { type: 'array', items: { type: 'string' } },
          best_case_scenario: { type: 'string' },
          worst_case_scenario: { type: 'string' },
          confidence_score: { type: 'number' }
        }
      }
    });

    return Response.json({
      success: true,
      prediction: result
    });

  } catch (error) {
    return Response.json({ 
      error: error.message 
    }, { status: 500 });
  }
});