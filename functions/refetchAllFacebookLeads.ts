import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

/**
 * Re-fetches and updates ALL existing Facebook leads with complete form data
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Authenticate user
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized - Admin only' }, { status: 401 });
    }

    const pageAccessToken = Deno.env.get('FACEBOOK_PAGE_ACCESS_TOKEN');
    if (!pageAccessToken) {
      return Response.json({ 
        error: 'FACEBOOK_PAGE_ACCESS_TOKEN not configured'
      }, { status: 400 });
    }

    // Get all Facebook leads
    const allLeads = await base44.asServiceRole.entities.Lead.filter({ lead_source: 'facebook' });
    
    let successCount = 0;
    let errorCount = 0;
    const errors = [];

    for (const lead of allLeads) {
      try {
        // Extract Facebook Lead ID from notes
        const fbLeadIdMatch = lead.notes?.match(/Lead ID: (\d+)/);
        if (!fbLeadIdMatch) {
          errorCount++;
          errors.push({ leadId: lead.id, error: 'Facebook Lead ID not found' });
          continue;
        }
        
        const fbLeadId = fbLeadIdMatch[1];

        // Add delay to avoid rate limits
        await new Promise(resolve => setTimeout(resolve, 1000));

        // Fetch full lead data from Facebook
        const leadUrl = `https://graph.facebook.com/v21.0/${fbLeadId}?access_token=${pageAccessToken}&fields=id,created_time,field_data,campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name`;
        
        const response = await fetch(leadUrl);
        const fbLead = await response.json();

        if (fbLead.error) {
          errorCount++;
          errors.push({ 
            leadId: lead.id, 
            fbLeadId,
            error: `${fbLead.error.message} (Code: ${fbLead.error.code})` 
          });
          continue;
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
        await base44.asServiceRole.entities.Lead.update(lead.id, {
          notes: notesContent
        });

        successCount++;

      } catch (error) {
        errorCount++;
        errors.push({ 
          leadId: lead.id, 
          error: error.message 
        });
      }
    }

    return Response.json({
      success: true,
      message: `Updated ${successCount} leads, ${errorCount} errors`,
      totalLeads: allLeads.length,
      successCount,
      errorCount,
      errors: errors.length > 0 ? errors : undefined
    });

  } catch (error) {
    console.error('Refetch all Facebook leads error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});