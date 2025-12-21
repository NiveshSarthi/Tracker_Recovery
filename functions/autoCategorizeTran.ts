import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { 
      transaction_type, 
      description, 
      amount, 
      vendor_name, 
      purpose,
      receipt_text 
    } = await req.json();

    // Fetch existing transactions to learn patterns
    let historicalData = [];
    
    if (transaction_type === 'payable') {
      const payables = await base44.asServiceRole.entities.PaymentPayable.list('-created_date', 100);
      historicalData = payables.map(p => ({
        description: `${p.vendor_name || ''} ${p.subcategory || ''} ${p.notes || ''}`.trim(),
        category: p.category,
        subcategory: p.subcategory,
        department: p.department,
        is_recurring: p.is_recurring,
        recurring_frequency: p.recurring_frequency
      }));
    } else if (transaction_type === 'petty_cash') {
      const reimbursements = await base44.asServiceRole.entities.PettyCashReimbursement.list('-created_date', 100);
      historicalData = reimbursements.map(r => ({
        description: `${r.purpose || ''} ${r.subcategory || ''}`.trim(),
        category: r.category,
        subcategory: r.subcategory,
        department: r.department
      }));
    } else if (transaction_type === 'marketing') {
      const marketing = await base44.asServiceRole.entities.MarketingExpense.list('-created_date', 100);
      historicalData = marketing.map(m => ({
        description: `${m.campaign_name || ''} ${m.platform || ''} ${m.campaign_type || ''}`.trim(),
        platform: m.platform,
        campaign_type: m.campaign_type
      }));
    }

    // Build AI prompt with historical patterns
    const prompt = `You are a financial transaction categorization AI. Analyze the transaction and suggest the best category, subcategory, department, and if it appears to be recurring.

Transaction Type: ${transaction_type}
${vendor_name ? `Vendor: ${vendor_name}` : ''}
${description ? `Description: ${description}` : ''}
${purpose ? `Purpose: ${purpose}` : ''}
${amount ? `Amount: ₹${amount}` : ''}
${receipt_text ? `Receipt Text: ${receipt_text}` : ''}

Historical Patterns (learn from these):
${historicalData.slice(0, 50).map(h => JSON.stringify(h)).join('\n')}

Based on the transaction details and historical patterns, suggest:
${transaction_type === 'payable' ? `
- category (one of: salary, marketing, operational, it_tech, statutory, commission, contractor, other)
- subcategory (specific expense type)
- department
- is_recurring (boolean)
- recurring_frequency (monthly, quarterly, yearly) if recurring
- confidence_score (0-100)
` : transaction_type === 'petty_cash' ? `
- category (one of: travel, food, supplies, transport, courier, emergency, other)
- subcategory (specific expense type)
- department
- confidence_score (0-100)
` : `
- platform (one of: facebook, instagram, google_ads, linkedin, youtube, other)
- campaign_type (one of: brand_awareness, lead_generation, retargeting, conversion, other)
- confidence_score (0-100)
`}

Return ONLY a valid JSON object with these fields. Be smart and learn from patterns.`;

    const result = await base44.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: {
        type: 'object',
        properties: transaction_type === 'payable' ? {
          category: { type: 'string' },
          subcategory: { type: 'string' },
          department: { type: 'string' },
          is_recurring: { type: 'boolean' },
          recurring_frequency: { type: 'string' },
          confidence_score: { type: 'number' }
        } : transaction_type === 'petty_cash' ? {
          category: { type: 'string' },
          subcategory: { type: 'string' },
          department: { type: 'string' },
          confidence_score: { type: 'number' }
        } : {
          platform: { type: 'string' },
          campaign_type: { type: 'string' },
          confidence_score: { type: 'number' }
        }
      }
    });

    return Response.json({
      success: true,
      suggestions: result
    });

  } catch (error) {
    console.error('Auto-categorization error:', error);
    return Response.json({ 
      success: false,
      error: error.message 
    }, { status: 500 });
  }
});