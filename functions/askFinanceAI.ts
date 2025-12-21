import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { question } = await req.json();

    // Fetch live financial data
    const receivables = await base44.entities.PaymentReceivable.list('-payment_date', 500);
    const payables = await base44.entities.PaymentPayable.list('-due_date', 500);
    const marketingExpenses = await base44.entities.MarketingExpense.list('-created_date', 200);
    const salaries = await base44.entities.SalaryRecord.list('-month', 200);
    const forecasts = await base44.entities.CashFlowForecast.list('-month', 12);

    // Calculate real-time metrics
    const totalReceived = receivables.reduce((sum, r) => sum + (r.received_amount || 0), 0);
    const totalPaid = payables.reduce((sum, p) => sum + (p.paid_amount || 0), 0);
    const pendingReceivable = receivables.reduce((sum, r) => sum + (r.pending_amount || 0), 0);
    const pendingPayable = payables.reduce((sum, p) => sum + (p.pending_amount || 0), 0);
    const marketingSpend = marketingExpenses.reduce((sum, m) => sum + (m.spent_amount || 0), 0);
    const salarySpend = salaries.filter(s => s.status === 'paid').reduce((sum, s) => sum + (s.net_salary || 0), 0);
    const currentBalance = totalReceived - totalPaid;

    const financialContext = {
      current_balance: currentBalance,
      total_received: totalReceived,
      total_paid: totalPaid,
      pending_receivable: pendingReceivable,
      pending_payable: pendingPayable,
      marketing_spend: marketingSpend,
      salary_spend: salarySpend,
      net_position: currentBalance,
      total_receivables_count: receivables.length,
      total_payables_count: payables.length,
      overdue_receivables: receivables.filter(r => r.status === 'overdue').length,
      overdue_payables: payables.filter(p => p.status === 'overdue').length
    };

    const prompt = `You are a CFO AI assistant for a real estate business. Answer this financial question using live data:

QUESTION: ${question}

LIVE FINANCIAL DATA:
${JSON.stringify(financialContext, null, 2)}

Provide:
1. Direct answer to the question
2. Supporting data/calculations
3. Context and implications
4. Actionable recommendations
5. Related metrics to monitor

Be specific, use actual numbers, and provide actionable insights.`;

    const answer = await base44.integrations.Core.InvokeLLM({
      prompt
    });

    return Response.json({
      success: true,
      question,
      answer,
      context: financialContext
    });

  } catch (error) {
    return Response.json({ 
      error: error.message 
    }, { status: 500 });
  }
});