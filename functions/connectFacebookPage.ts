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

    // Fetch user's Facebook pages using the long-lived token directly
    // The token is a long-lived page access token, not a user token
    // So we need to fetch pages differently
    const pagesResponse = await fetch(
      `https://graph.facebook.com/v21.0/me/accounts?access_token=${accessToken}&fields=id,name,access_token,tasks,category,category_list`
    );
    
    if (!pagesResponse.ok) {
      const errorData = await pagesResponse.json();
      console.error('Facebook API error:', errorData);
      
      // If the token is a page token (not user token), fetch page info directly
      if (errorData.error?.code === 190 || errorData.error?.code === 102) {
        console.log('Token appears to be a page token, fetching page info directly...');
        const pageInfoResponse = await fetch(
          `https://graph.facebook.com/v21.0/me?access_token=${accessToken}&fields=id,name,tasks,category,category_list`
        );
        
        if (pageInfoResponse.ok) {
          const pageInfo = await pageInfoResponse.json();
          console.log('Direct page info:', JSON.stringify(pageInfo, null, 2));
          
          // Use this page directly
          const pagesData = {
            data: [{
              id: pageInfo.id,
              name: pageInfo.name,
              access_token: accessToken,
              tasks: pageInfo.tasks || [],
              category: pageInfo.category || '',
              category_list: pageInfo.category_list || []
            }]
          };
          
          return await processPages(base44, user, pagesData);
        }
      }
      
      return Response.json({ 
        error: `Facebook API Error: ${errorData.error?.message || 'Invalid token'}`,
        hint: 'Your token may be expired or missing permissions (pages_show_list, leads_retrieval, pages_manage_metadata)',
        details: errorData,
        needsAuth: true
      }, { status: 400 });
    }
    
    const pagesData = await pagesResponse.json();
    console.log('Facebook pages response:', JSON.stringify(pagesData, null, 2));
    
    return await processPages(base44, user, pagesData);
  } catch (error) {
    console.error('Connect Facebook Page error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});

async function processPages(base44, user, pagesData) {
  try {
    
  // For each page, fetch its lead forms and subscribe
  const connectedPages = [];
  
  if (!pagesData.data || pagesData.data.length === 0) {
    return Response.json({ 
      error: 'No Facebook pages found',
      hint: 'Make sure: 1) You are a page admin 2) Token has pages_show_list permission 3) Token is not expired',
      needsAuth: true
    }, { status: 400 });
  }

  for (const page of pagesData.data) {
      // Subscribe PAGE to leadgen webhook (not individual forms)
      let pageSubscribed = false;
      try {
        const pageSubscribeResponse = await fetch(
          `https://graph.facebook.com/v21.0/${page.id}/subscribed_apps?subscribed_fields=leadgen&access_token=${page.access_token}`,
          { method: 'POST' }
        );

        const pageSubscribeResult = await pageSubscribeResponse.json();
        console.log(`Page subscription for ${page.name}:`, pageSubscribeResult);
        pageSubscribed = pageSubscribeResponse.ok && pageSubscribeResult.success;

        if (!pageSubscribed) {
          console.error(`Failed to subscribe page ${page.name}:`, pageSubscribeResult);
        }
      } catch (error) {
        console.error(`Error subscribing page ${page.name}:`, error);
      }

      // Fetch lead forms for this page
      const formsResponse = await fetch(
        `https://graph.facebook.com/v21.0/${page.id}/leadgen_forms?access_token=${page.access_token}`
      );

      const formsData = await formsResponse.json();
      console.log(`Forms for page ${page.name}:`, JSON.stringify(formsData, null, 2));

      if (formsData.error) {
        console.error(`Error fetching forms for page ${page.name}:`, formsData.error);
      }

      const leadForms = (formsData.data || []).map(form => ({
        form_id: form.id,
        form_name: form.name,
        subscribed: pageSubscribed,
        last_sync: new Date().toISOString()
      }));
      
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
    console.error('Process pages error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}