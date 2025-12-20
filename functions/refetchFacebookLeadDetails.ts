import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

/**
 * Re-fetches and updates a specific Facebook lead with complete form data
 * This is useful for leads that were imported with incomplete data
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Authenticate user
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized - Admin only' }, { status: 401 });
    }

    const { leadId } = await req.json();
    
    if (!leadId) {
      return Response.json({ error: 'leadId is required' }, { status: 400 });
    }

    const pageAccessToken = Deno.env.get('FACEBOOK_PAGE_ACCESS_TOKEN');
    if (!pageAccessToken) {
      return Response.json({ 
        error: 'FACEBOOK_PAGE_ACCESS_TOKEN not configured'
      }, { status: 400 });
    }

    // Get the lead
    const leads = await base44.asServiceRole.entities.Lead.filter({ id: leadId });
    const lead = leads[0];
    
    if (!lead) {
      return Response.json({ error: 'Lead not found' }, { status: 404 });
    }

    if (lead.lead_source !== 'facebook') {
      return Response.json({ error: 'Not a Facebook lead' }, { status: 400 });
    }

    // Extract Facebook Lead ID from notes
    const fbLeadIdMatch = lead.notes?.match(/Lead ID: (\d+)/);
    if (!fbLeadIdMatch) {
      return Response.json({ error: 'Facebook Lead ID not found in notes' }, { status: 400 });
    }
    
    const fbLeadId = fbLeadIdMatch[1];

    // Fetch full lead data from Facebook
    const leadUrl = `https://graph.facebook.com/v21.0/${fbLeadId}?access_token=${pageAccessToken}&fields=id,created_time,field_data,campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name`;
    
    const response = await fetch(leadUrl);
    const fbLead = await response.json();

    if (fbLead.error) {
      return Response.json({ 
        error: `Facebook API error: ${fbLead.error.message}`,
        code: fbLead.error.code
      }, { status: 400 });
    }

    // Get page info from notes
    const pageIdMatch = lead.notes?.match(/Page ID: ([^\n]+)/);
    const pageNameMatch = lead.notes?.match(/Page Name: ([^\n]+)/);
    const formIdMatch = lead.notes?.match(/Form: ([^\n]+)/);
    const formNameMatch = lead.notes?.match(/Form Name: ([^\n]+)/);

    // Build complete notes with ALL form fields
    let notesContent = `Page Name: ${pageNameMatch?.[1] || 'Unknown'}\nPage ID: ${pageIdMatch?.[1] || 'Unknown'}\nForm Name: ${formNameMatch?.[1] || 'Unknown'}\nForm: ${formIdMatch?.[1] || 'Unknown'}\nLead ID: ${fbLeadId}\nCreated Time: ${fbLead.created_time}\n\n`;
    
    // Add campaign data if available
    if (fbLead.campaign_name) {
      notesContent += `Campaign Name: ${fbLead.campaign_name}\nCampaign ID: ${fbLead.campaign_id || 'N/A'}\n`;
    }
    if (fbLead.adset_name) {
      notesContent += `Ad Set Name: ${fbLead.adset_name}\nAd Set ID: ${fbLead.adset_id || 'N/A'}\n`;
    }
    if (fbLead.ad_name) {
      notesContent += `Ad Name: ${fbLead.ad_name}\nAd ID: ${fbLead.ad_id || 'N/A'}\n`;
    }
    
    // Add ALL form fields
    if (fbLead.field_data && Array.isArray(fbLead.field_data)) {
      notesContent += `\n--- Form Fields ---\n`;
      for (const field of fbLead.field_data) {
        const fieldName = field.name || 'Unknown Field';
        const fieldValue = field.values && field.values.length > 0 ? field.values.join(', ') : '';
        notesContent += `${fieldName}: ${fieldValue}\n`;
      }
    }

    // Update lead with complete data
    await base44.asServiceRole.entities.Lead.update(leadId, {
      notes: notesContent
    });

    return Response.json({
      success: true,
      message: 'Lead updated with complete Facebook data',
      fieldsFound: fbLead.field_data?.length || 0
    });

  } catch (error) {
    console.error('Refetch Facebook lead error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});