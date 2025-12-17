import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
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
        // Fetch latest forms from Facebook
        const formsResponse = await fetch(
          `https://graph.facebook.com/v21.0/${page.page_id}/leadgen_forms?access_token=${page.access_token}`
        );
        
        if (!formsResponse.ok) {
          throw new Error('Failed to fetch forms');
        }
        
        const formsData = await formsResponse.json();
        const existingFormIds = (page.lead_forms || []).map(f => f.form_id);
        const newForms = [];
        
        // Check for new forms
        for (const form of formsData.data || []) {
          if (!existingFormIds.includes(form.id)) {
            // New form detected - subscribe it
            try {
              await fetch(
                `https://graph.facebook.com/v21.0/${form.id}/subscribed_apps`,
                {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ access_token: page.access_token })
                }
              );
              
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