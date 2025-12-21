import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { description, amount, vendor_name, type } = await req.json();

    const prompt = `You are a financial AI assistant for a real estate business. Classify this transaction:

Description: ${description || 'N/A'}
Amount: ₹${amount}
Vendor: ${vendor_name || 'N/A'}
Type: ${type || 'payable'}

Analyze and provide:
1. Category (salary/marketing/operational/it_tech/statutory/commission/contractor/other)
2. Subcategory (be specific)
3. Department (sales/marketing/operations/it/finance/hr)
4. Whether it's recurring (true/false)
5. If recurring, suggest frequency (monthly/quarterly/yearly)
6. Confidence score (0-100)
7. Brief explanation

Consider:
- Real estate industry context
- Common expense patterns
- Vendor names and amounts
- Typical business operations`;

    const result = await base44.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: {
        type: 'object',
        properties: {
          category: { type: 'string' },
          subcategory: { type: 'string' },
          department: { type: 'string' },
          is_recurring: { type: 'boolean' },
          recurring_frequency: { type: 'string' },
          confidence: { type: 'number' },
          explanation: { type: 'string' }
        }
      }
    });

    return Response.json({
      success: true,
      classification: result
    });

  } catch (error) {
    return Response.json({ 
      error: error.message 
    }, { status: 500 });
  }
});