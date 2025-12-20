import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const accessToken = Deno.env.get('FACEBOOK_PAGE_ACCESS_TOKEN');
    
    if (!accessToken) {
      return Response.json({ 
        error: 'FACEBOOK_PAGE_ACCESS_TOKEN not set',
        hint: 'Please add your Facebook Page Access Token in Dashboard Settings'
      }, { status: 400 });
    }

    const results = {
      tokenLength: accessToken.length,
      tests: []
    };

    // Test 1: Try to fetch user pages
    try {
      await new Promise(resolve => setTimeout(resolve, 1000));
      const pagesResponse = await fetch(
        `https://graph.facebook.com/v21.0/me/accounts?access_token=${accessToken}`
      );
      const pagesData = await pagesResponse.json();
      
      results.tests.push({
        test: 'Fetch pages as user token',
        success: !pagesData.error,
        response: pagesData,
        status: pagesResponse.status,
        isRateLimit: pagesData.error?.code === 4 || pagesData.error?.code === 17
      });
    } catch (e) {
      results.tests.push({
        test: 'Fetch pages as user token',
        success: false,
        error: e.message
      });
    }

    // Test 2: Try to fetch token owner info (works for System User, Page, and User tokens)
    try {
      await new Promise(resolve => setTimeout(resolve, 2000));
      const pageResponse = await fetch(
        `https://graph.facebook.com/v21.0/me?access_token=${accessToken}&fields=id,name`
      );
      const pageData = await pageResponse.json();
      
      results.tests.push({
        test: 'Fetch token owner info',
        success: !pageData.error,
        response: pageData,
        status: pageResponse.status,
        isRateLimit: pageData.error?.code === 4 || pageData.error?.code === 17
      });
    } catch (e) {
      results.tests.push({
        test: 'Fetch token owner info',
        success: false,
        error: e.message
      });
    }

    // Test 3: Token debug info
    try {
      await new Promise(resolve => setTimeout(resolve, 2000));
      const debugResponse = await fetch(
        `https://graph.facebook.com/v21.0/debug_token?input_token=${accessToken}&access_token=${accessToken}`
      );
      const debugData = await debugResponse.json();
      
      results.tests.push({
        test: 'Token debug info',
        success: !debugData.error,
        response: debugData,
        status: debugResponse.status
      });
    } catch (e) {
      results.tests.push({
        test: 'Token debug info',
        success: false,
        error: e.message
      });
    }

    return Response.json({
      success: true,
      message: 'Facebook token diagnostic complete',
      results
    });

  } catch (error) {
    console.error('Test Facebook Token error:', error);
    return Response.json({ error: error.message, stack: error.stack }, { status: 500 });
  }
});