import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // Get all active page connections
    const pages = await base44.asServiceRole.entities.FacebookPageConnection.filter({
      status: 'active'
    });
    
    if (pages.length === 0) {
      return Response.json({ success: true, message: 'No pages to sync' });
    }
    
    const results = [];
    
    for (const page of pages) {
      try {
        // Add delay to avoid rate limits
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // Fetch latest forms from Facebook
        const formsResponse = await fetch(
          `https://graph.facebook.com/v21.0/${page.page_id}/leadgen_forms?access_token=${page.access_token}`
        );
        
        const formsData = await formsResponse.json();
        
        // Check for Facebook API error
        if (formsData.error) {
          console.error(`Facebook API error for page ${page.page_name}:`, formsData.error);
          
          // Check for rate limit error
          if (formsData.error.code === 4 || formsData.error.code === 17) {
            throw new Error(`Rate limit reached. Please wait a few minutes and try again.`);
          }
          throw new Error(`${formsData.error.message} (Code: ${formsData.error.code || 'N/A'})`);
        }
        const existingFormIds = (page.lead_forms || []).map(f => f.form_id);
        const newForms = [];
        
        // Check for new forms
        for (const form of formsData.data || []) {
          if (!existingFormIds.includes(form.id)) {
            // New form detected - note: forms inherit page subscription
            try {
              // No individual form subscription needed when page is subscribed
              
              newForms.push({
                form_id: form.id,
                form_name: form.name,
                subscribed: true,
                last_sync: new Date().toISOString()
              });
            } catch (error) {
              console.error(`Failed to subscribe new form ${form.id}:`, error);
            }
          }
        }
        
        // Update page with new forms
        if (newForms.length > 0) {
          const updatedForms = [...(page.lead_forms || []), ...newForms];
          await base44.asServiceRole.entities.FacebookPageConnection.update(page.id, {
            lead_forms: updatedForms,
            last_sync_date: new Date().toISOString()
          });
          
          results.push({
            page_name: page.page_name,
            new_forms: newForms.length,
            total_forms: updatedForms.length
          });
        } else {
          // Just update sync date
          await base44.asServiceRole.entities.FacebookPageConnection.update(page.id, {
            last_sync_date: new Date().toISOString()
          });
          
          results.push({
            page_name: page.page_name,
            new_forms: 0,
            total_forms: page.lead_forms?.length || 0
          });
        }
      } catch (error) {
        console.error(`Failed to sync page ${page.page_name}:`, error);
        results.push({
          page_name: page.page_name,
          error: error.message
        });
      }
    }
    
    return Response.json({ 
      success: true, 
      synced: results.length,
      results 
    });
    
  } catch (error) {
    console.error('Sync Facebook Forms error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});