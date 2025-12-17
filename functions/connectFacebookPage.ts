import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get Facebook access token from secrets
    const accessToken = Deno.env.get('FACEBOOK_PAGE_ACCESS_TOKEN');
    
    if (!accessToken) {
      return Response.json({ 
        error: 'FACEBOOK_PAGE_ACCESS_TOKEN not set. Please add it in dashboard settings.',
        needsAuth: true 
      }, { status: 400 });
    }

    // Fetch user's Facebook pages
    const pagesResponse = await fetch(
      `https://graph.facebook.com/v21.0/me/accounts?access_token=${accessToken}`
    );
    
    if (!pagesResponse.ok) {
      const errorData = await pagesResponse.json();
      console.error('Facebook API error:', errorData);
      return Response.json({ 
        error: `Facebook API Error: ${errorData.error?.message || 'Invalid token'}`,
        hint: 'Your token may be expired or missing permissions (pages_show_list, leads_retrieval, pages_manage_metadata)',
        details: errorData,
        needsAuth: true
      }, { status: 400 });
    }
    
    const pagesData = await pagesResponse.json();
    console.log('Facebook pages response:', JSON.stringify(pagesData, null, 2));
    
    if (!pagesData.data || pagesData.data.length === 0) {
      return Response.json({ 
        error: 'No Facebook pages found',
        hint: 'Make sure: 1) You are a page admin 2) Token has pages_show_list permission 3) Token is not expired',
        needsAuth: true
      }, { status: 400 });
    }
    
    // For each page, fetch its lead forms and subscribe
    const connectedPages = [];
    
    for (const page of pagesData.data || []) {
      // Fetch lead forms for this page
      const formsResponse = await fetch(
        `https://graph.facebook.com/v21.0/${page.id}/leadgen_forms?access_token=${page.access_token}`
      );
      
      const formsData = await formsResponse.json();
      console.log(`Forms for page ${page.name}:`, JSON.stringify(formsData, null, 2));
      
      if (formsData.error) {
        console.error(`Error fetching forms for page ${page.name}:`, formsData.error);
      }
      
      const leadForms = [];
      
      // Subscribe each form to webhook
      for (const form of formsData.data || []) {
        try {
          // Subscribe form to webhook
          const subscribeResponse = await fetch(
            `https://graph.facebook.com/v21.0/${form.id}/subscribed_apps`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ access_token: page.access_token })
            }
          );
          
          const subscribeResult = await subscribeResponse.json();
          console.log(`Subscription for form ${form.name}:`, subscribeResult);
          
          const subscribed = subscribeResponse.ok && subscribeResult.success;
          
          if (!subscribed) {
            console.error(`Failed to subscribe form ${form.name}:`, subscribeResult);
          }
          
          leadForms.push({
            form_id: form.id,
            form_name: form.name,
            subscribed: subscribed,
            last_sync: new Date().toISOString()
          });
        } catch (error) {
          console.error(`Failed to subscribe form ${form.id}:`, error);
          leadForms.push({
            form_id: form.id,
            form_name: form.name,
            subscribed: false,
            last_sync: new Date().toISOString()
          });
        }
      }
      
      // Check if page already exists
      const existing = await base44.asServiceRole.entities.FacebookPageConnection.filter({
        page_id: page.id
      });
      
      if (existing.length > 0) {
        // Update existing
        await base44.asServiceRole.entities.FacebookPageConnection.update(existing[0].id, {
          page_name: page.name,
          access_token: page.access_token,
          lead_forms: leadForms,
          status: 'active',
          last_sync_date: new Date().toISOString()
        });
        connectedPages.push({ ...existing[0], lead_forms: leadForms });
      } else {
        // Create new
        const newPage = await base44.asServiceRole.entities.FacebookPageConnection.create({
          page_id: page.id,
          page_name: page.name,
          access_token: page.access_token,
          connected_by: user.email,
          lead_forms: leadForms,
          status: 'active',
          last_sync_date: new Date().toISOString()
        });
        connectedPages.push(newPage);
      }
    }
    
    return Response.json({ 
      success: true, 
      pages: connectedPages,
      message: `Connected ${connectedPages.length} page(s) with ${connectedPages.reduce((sum, p) => sum + p.lead_forms.length, 0)} total forms`
    });
    
  } catch (error) {
    console.error('Connect Facebook Page error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});