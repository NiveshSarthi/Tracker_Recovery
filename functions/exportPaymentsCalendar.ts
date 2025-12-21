import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { month } = await req.json();
    
    const receivables = await base44.entities.PaymentReceivable.list('-payment_date', 1000);
    const payables = await base44.entities.PaymentPayable.list('-due_date', 1000);
    
    const monthFilter = month ? `${month}-` : '';
    const filteredReceivables = receivables.filter(r => r.payment_date?.startsWith(monthFilter));
    const filteredPayables = payables.filter(p => p.due_date?.startsWith(monthFilter));
    
    // CSV generation
    let csv = 'Date,Type,Category,Description,Amount,Status\n';
    
    filteredReceivables.forEach(r => {
      csv += `${r.payment_date || 'N/A'},Receivable,${r.category || 'N/A'},${r.transaction_id || 'N/A'},${r.pending_amount || 0},${r.status || 'N/A'}\n`;
    });
    
    filteredPayables.forEach(p => {
      csv += `${p.due_date || 'N/A'},Payable,${p.category || 'N/A'},${p.vendor_name || 'N/A'},${p.pending_amount || 0},${p.status || 'N/A'}\n`;
    });
    
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename=payments_calendar_${month || 'all'}.csv`
      }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});