import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { receipt_url } = await req.json();

    if (!receipt_url) {
      return Response.json({ error: 'Receipt URL required' }, { status: 400 });
    }

    // Use LLM with image to extract receipt data
    const prompt = `Extract the following information from this receipt image:
- Amount (numeric value)
- Date (in YYYY-MM-DD format)
- Vendor/Merchant name
- Items/description
- GST/Tax amount if present
- Payment method if visible

Return ONLY a valid JSON object with these fields. If any field is not visible, use null.`;

    const result = await base44.integrations.Core.InvokeLLM({
      prompt,
      file_urls: [receipt_url],
      response_json_schema: {
        type: 'object',
        properties: {
          amount: { type: 'number' },
          date: { type: 'string' },
          vendor: { type: 'string' },
          description: { type: 'string' },
          gst_amount: { type: 'number' },
          payment_method: { type: 'string' },
          confidence: { type: 'number' }
        }
      }
    });

    return Response.json({
      success: true,
      extracted_data: result
    });

  } catch (error) {
    console.error('OCR extraction error:', error);
    return Response.json({ 
      success: false,
      error: error.message 
    }, { status: 500 });
  }
});