import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { employee_email, amount, expense_date, purpose } = await req.json();

    // Fetch recent transactions from same employee
    const recentTransactions = await base44.asServiceRole.entities.PettyCashReimbursement.filter({
      employee_email
    }, '-created_date', 100);

    // Check for potential duplicates (within 7 days, similar amount, similar purpose)
    const potentialDuplicates = recentTransactions.filter(t => {
      if (!t.expense_date || !expense_date) return false;
      
      const dateDiff = Math.abs(new Date(t.expense_date) - new Date(expense_date)) / (1000 * 60 * 60 * 24);
      const amountDiff = Math.abs((t.amount || 0) - (amount || 0));
      const amountSimilar = amountDiff < (amount * 0.1); // Within 10%
      const purposeSimilar = t.purpose && purpose && 
        t.purpose.toLowerCase().includes(purpose.toLowerCase().substring(0, 20));

      return dateDiff <= 7 && amountSimilar && (purposeSimilar || dateDiff <= 1);
    });

    if (potentialDuplicates.length > 0) {
      return Response.json({
        is_duplicate: true,
        warning: `Found ${potentialDuplicates.length} similar transaction(s) in the last 7 days`,
        similar_transactions: potentialDuplicates.slice(0, 3).map(t => ({
          id: t.id,
          amount: t.amount,
          expense_date: t.expense_date,
          purpose: t.purpose,
          status: t.status
        }))
      });
    }

    return Response.json({
      is_duplicate: false,
      warning: null
    });

  } catch (error) {
    console.error('Duplicate detection error:', error);
    return Response.json({ 
      error: error.message 
    }, { status: 500 });
  }
});