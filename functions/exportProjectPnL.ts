import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const projects = await base44.entities.Project.list('name', 500);
    const receivables = await base44.entities.PaymentReceivable.list('-created_date', 1000);
    const payables = await base44.entities.PaymentPayable.list('-created_date', 1000);
    const marketingExpenses = await base44.entities.MarketingExpense.list('-created_date', 500);
    
    let csv = 'Project,Total Revenue,Received Revenue,Direct Costs,Marketing Costs,Total Costs,Gross Profit,Net Profit,Profit Margin %,ROI %\n';
    
    projects.forEach(project => {
      const projectReceivables = receivables.filter(r => r.project_id === project.id);
      const totalRevenue = projectReceivables.reduce((sum, r) => sum + (r.amount || 0), 0);
      const receivedRevenue = projectReceivables.reduce((sum, r) => sum + (r.received_amount || 0), 0);
      
      const projectPayables = payables.filter(p => p.project_id === project.id);
      const directCosts = projectPayables.reduce((sum, p) => sum + (p.amount || 0), 0);
      
      const projectMarketing = marketingExpenses.filter(m => m.project_id === project.id);
      const marketingCosts = projectMarketing.reduce((sum, m) => sum + (m.spent_amount || 0), 0);
      
      const totalCosts = directCosts + marketingCosts;
      const grossProfit = totalRevenue - totalCosts;
      const netProfit = receivedRevenue - totalCosts;
      const profitMargin = totalRevenue > 0 ? (grossProfit / totalRevenue * 100) : 0;
      const roi = totalCosts > 0 ? ((grossProfit / totalCosts) * 100) : 0;
      
      csv += `${project.name},${totalRevenue},${receivedRevenue},${directCosts},${marketingCosts},${totalCosts},${grossProfit},${netProfit},${profitMargin.toFixed(2)},${roi.toFixed(2)}\n`;
    });
    
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': 'attachment; filename=project_pnl.csv'
      }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});