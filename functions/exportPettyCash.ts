import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { filters } = await req.json();

    // Fetch petty cash records
    const records = await base44.asServiceRole.entities.PettyCashReimbursement.list('-created_date', 5000);

    // Apply filters if provided
    let filteredRecords = records;
    if (filters?.status) {
      filteredRecords = records.filter(r => r.status === filters.status);
    }
    if (filters?.start_date && filters?.end_date) {
      filteredRecords = filteredRecords.filter(r => {
        const expenseDate = new Date(r.expense_date);
        return expenseDate >= new Date(filters.start_date) && expenseDate <= new Date(filters.end_date);
      });
    }

    // Generate CSV
    const headers = [
      'Date',
      'Transaction Type',
      'Employee',
      'Category',
      'Subcategory',
      'Department',
      'Purpose',
      'Amount',
      'GST',
      'Status',
      'Approved By',
      'Payment Date',
      'Payment Mode',
      'Reference'
    ];

    const rows = filteredRecords.map(r => [
      r.expense_date || '',
      r.transaction_type || 'reimbursement',
      r.employee_name || '',
      r.category || '',
      r.subcategory || '',
      r.department || '',
      r.purpose || '',
      r.amount || 0,
      r.gst_amount || 0,
      r.status || '',
      r.approved_by || '',
      r.payment_date || '',
      r.payment_mode || '',
      r.payment_reference || ''
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    return new Response(csvContent, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename=petty_cash_export_${new Date().toISOString().split('T')[0]}.csv`
      }
    });

  } catch (error) {
    console.error('Export error:', error);
    return Response.json({ 
      error: error.message 
    }, { status: 500 });
  }
});