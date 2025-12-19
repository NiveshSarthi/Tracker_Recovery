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
        error: 'FACEBOOK_PAGE_ACCESS_TOKEN not set',
        hint: 'Please add your Facebook Page Access Token in Dashboard Settings → Environment Variables',
        needsAuth: true 
      }, { status: 400 });
    }
    
    console.log('Using Facebook token, length:', accessToken.length);

    // First try to fetch as user token (me/accounts)
    const pagesResponse = await fetch(
      `https://graph.facebook.com/v21.0/me/accounts?access_token=${accessToken}&fields=id,name,access_token,tasks,category,category_list`
    );

    const pagesData = await pagesResponse.json();
    console.log('Facebook pages response:', JSON.stringify(pagesData, null, 2));

    // Check for Facebook API error - if it's a Page token error, try direct page access
    if (pagesData.error) {
      console.log('Error fetching via me/accounts, trying as page token...', pagesData.error);

      // Special handling for "nonexisting field (accounts)" error - means it's a Page token
      if (pagesData.error.message?.includes('accounts') && pagesData.error.message?.includes('Page')) {
        console.log('Detected Page Access Token, fetching page info directly...');
      } else if (pagesData.error.code === 4 || pagesData.error.code === 17) {
        // Rate limit error
        return Response.json({ 
          error: 'Facebook API rate limit reached',
          hint: 'Please wait a few minutes before trying again. Facebook has temporarily limited your requests.',
          details: `Error type: ${pagesData.error.type || 'N/A'}, Code: ${pagesData.error.code}`,
          isRateLimit: true
        }, { status: 429 });
      } else {
        // For other errors (expired token, etc), return error immediately
        console.error('Facebook API error:', pagesData.error);
        return Response.json({ 
          error: pagesData.error.message || 'Facebook API error',
          hint: 'Your token may be expired or missing permissions. Generate a fresh token with: pages_show_list, leads_retrieval, pages_manage_ads, pages_manage_metadata',
          details: `Error type: ${pagesData.error.type || 'N/A'}, Code: ${pagesData.error.code || 'N/A'}`,
          needsAuth: true
        }, { status: 400 });
      }
    }

    // If no pages found or error indicates Page token, try as Page Access Token
    if (pagesData.error || !pagesData.data || pagesData.data.length === 0) {
      console.log('No pages found with user token, trying as page token...');
      
      // Try fetching the page directly using the token (without 'tasks' field which doesn't exist)
      const pageInfoResponse = await fetch(
        `https://graph.facebook.com/v21.0/me?access_token=${accessToken}&fields=id,name,category,category_list`
      );

      const pageInfo = await pageInfoResponse.json();
      console.log('Direct page info:', JSON.stringify(pageInfo, null, 2));
      
      // Check for error in page info response
      if (pageInfo.error) {
        console.error('Facebook token validation failed:', pageInfo.error);
        
        // Check for rate limit
        if (pageInfo.error.code === 4 || pageInfo.error.code === 17) {
          return Response.json({ 
            error: 'Facebook API rate limit reached',
            hint: 'Please wait a few minutes before trying again. Facebook has temporarily limited your requests.',
            details: `Error type: ${pageInfo.error.type || 'N/A'}, Code: ${pageInfo.error.code}`,
            isRateLimit: true
          }, { status: 429 });
        }
        
        return Response.json({ 
          error: pageInfo.error.message || 'Invalid or expired Facebook token',
          hint: 'Generate a new token from Facebook Graph API Explorer with: pages_show_list, leads_retrieval, pages_manage_ads, pages_manage_metadata',
          details: `Error type: ${pageInfo.error.type || 'N/A'}, Code: ${pageInfo.error.code || 'N/A'}`,
          needsAuth: true
        }, { status: 400 });
      }
      
      // Use this page directly
      const pageData = {
        data: [{
          id: pageInfo.id,
          name: pageInfo.name,
          access_token: accessToken,
          category: pageInfo.category || '',
          category_list: pageInfo.category_list || []
        }]
      };
      
      return await processPages(base44, user, pageData);
    }
    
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
      // Add delay to avoid rate limits
      await new Promise(resolve => setTimeout(resolve, 2000));
      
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

      // Add delay before fetching forms
      await new Promise(resolve => setTimeout(resolve, 1500));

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