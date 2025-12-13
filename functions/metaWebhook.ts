import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    console.log('Webhook received - Method:', req.method, 'URL:', req.url);
    
    const base44 = createClientFromRequest(req);
    
    // Handle GET requests (could be verification or LeadsBridge data)
    if (req.method === 'GET') {
      const url = new URL(req.url);
      const mode = url.searchParams.get('hub.mode');
      const token = url.searchParams.get('hub.verify_token');
      const challenge = url.searchParams.get('hub.challenge');
      
      // Check if this is Meta's verification request
      if (mode === 'subscribe') {
        const VERIFY_TOKEN = Deno.env.get('META_VERIFY_TOKEN') || 'base44_meta_verify_token';
        if (token === VERIFY_TOKEN) {
          console.log('Webhook verified');
          return new Response(challenge, { status: 200 });
        } else {
          console.log('GET verification failed - token mismatch');
          return new Response('Verification failed', { status: 403 });
        }
      }
      
      // Check if this is LeadsBridge sending data via GET
      const email = url.searchParams.get('email');
      const full_name = url.searchParams.get('full_name');
      const phone_number = url.searchParams.get('phone_number');
      const secret = url.searchParams.get('secret');
      
      if (email || full_name || phone_number) {
        console.log('GET request with lead data detected');
        
        // Validate secret
        const VERIFY_TOKEN = Deno.env.get('META_VERIFY_TOKEN') || 'base44_meta_verify_token';
        if (secret && secret !== VERIFY_TOKEN) {
          console.log('Invalid secret token');
          return Response.json({ error: 'Invalid secret' }, { status: 403 });
        }
        
        // Check for duplicate
        const phoneToCheck = phone_number || '';
        const existingLeads = await base44.asServiceRole.entities.RealEstateLead.filter({
          phone: phoneToCheck
        });
        
        if (existingLeads.length > 0 && phoneToCheck) {
          console.log('Duplicate lead, skipping:', phoneToCheck);
          return Response.json({ success: true, message: 'Duplicate lead skipped' }, { status: 200 });
        }
        
        // Create lead from GET parameters
        const newLead = await base44.asServiceRole.entities.RealEstateLead.create({
          name: full_name || 'Unknown',
          phone: phone_number || '',
          email: email || '',
          budget: url.searchParams.get('budget') || '',
          property_type: url.searchParams.get('property_type') || '',
          location_preference: url.searchParams.get('location') || '',
          lead_source: url.searchParams.get('ad_id') ? 'Facebook' : 'Landing Page',
          campaign_id: url.searchParams.get('campaign_id') || '',
          ad_set_id: url.searchParams.get('adset_id') || '',
          ad_id: url.searchParams.get('ad_id') || '',
          verification_status: 'Pending',
          stage: 'New',
          first_contact_date: new Date().toISOString()
        });
        
        // Log activity
        await base44.asServiceRole.entities.RELeadActivity.create({
          lead_id: newLead.id,
          activity_type: 'Note',
          description: `Lead captured from ${newLead.lead_source}`,
          metadata: {
            campaign_id: url.searchParams.get('campaign_id'),
            ad_set_id: url.searchParams.get('adset_id'),
            ad_id: url.searchParams.get('ad_id')
          }
        });
        
        console.log('Lead created successfully from GET:', newLead.id);
        return Response.json({ success: true, message: 'Lead created', lead_id: newLead.id }, { status: 200 });
      }
      
      // Unknown GET request
      console.log('GET request with no recognizable parameters');
      return new Response('Invalid request', { status: 400 });
    }
    
    // Handle webhook data (POST request from Meta)
    if (req.method === 'POST') {
      let body;
      const contentType = req.headers.get('content-type') || '';
      
      // Handle different content types
      if (contentType.includes('application/json')) {
        body = await req.json();
      } else if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
        const formData = await req.formData();
        body = {};
        for (const [key, value] of formData.entries()) {
          body[key] = value;
        }
      } else {
        // Try JSON as fallback
        const text = await req.text();
        try {
          body = JSON.parse(text);
        } catch {
          body = {};
        }
      }
      
      console.log('POST body received:', JSON.stringify(body, null, 2));
      console.log('Content-Type:', contentType);
      
      // Validate secret if provided (from LeadsBridge)
      const VERIFY_TOKEN = Deno.env.get('META_VERIFY_TOKEN') || 'base44_meta_verify_token';
      if (body.secret) {
        console.log('Secret validation - Provided:', body.secret, 'Expected:', VERIFY_TOKEN, 'Match:', body.secret === VERIFY_TOKEN);
        if (body.secret !== VERIFY_TOKEN) {
          console.log('Invalid secret token');
          return Response.json({ error: 'Invalid secret' }, { status: 403 });
        }
      }
      
      // Handle LeadsBridge / direct format (test webhooks)
      if (body.email || body.full_name || body.phone_number) {
        // Check for duplicate
        const phoneToCheck = body.phone_number || body.phone || '';
        const existingLeads = await base44.asServiceRole.entities.RealEstateLead.filter({
          phone: phoneToCheck
        });
        
        if (existingLeads.length > 0 && phoneToCheck) {
          console.log('Duplicate lead, skipping:', phoneToCheck);
          return Response.json({ success: true, message: 'Duplicate lead skipped' });
        }
        
        // Create lead in database
        const newLead = await base44.asServiceRole.entities.RealEstateLead.create({
          name: body.full_name || body.name || 'Unknown',
          phone: body.phone_number || body.phone || '',
          email: body.email || '',
          budget: body.budget || '',
          property_type: body.property_type || '',
          location_preference: body.location || '',
          lead_source: body.ad_id ? 'Facebook' : 'Landing Page',
          campaign_id: body.campaign_id || '',
          ad_set_id: body.adset_id || '',
          ad_id: body.ad_id || '',
          verification_status: 'Pending',
          stage: 'New',
          first_contact_date: new Date().toISOString()
        });
        
        // Log activity
        await base44.asServiceRole.entities.RELeadActivity.create({
          lead_id: newLead.id,
          activity_type: 'Note',
          description: `Lead captured from ${newLead.lead_source}`,
          metadata: {
            campaign_id: body.campaign_id,
            ad_set_id: body.adset_id,
            ad_id: body.ad_id
          }
        });
        
        console.log('Lead created successfully:', newLead.id);
        return Response.json({ success: true, message: 'Lead created', lead_id: newLead.id }, { status: 200 });
      }
      
      // Handle official Meta webhook format
      if (body.entry && Array.isArray(body.entry)) {
        for (const entry of body.entry) {
          if (entry.changes && Array.isArray(entry.changes)) {
            for (const change of entry.changes) {
              if (change.value && change.value.leadgen_id) {
                const leadData = change.value;
                
                // Extract lead information
                const fieldData = {};
                if (leadData.field_data && Array.isArray(leadData.field_data)) {
                  for (const field of leadData.field_data) {
                    fieldData[field.name] = field.values[0];
                  }
                }
                
                // Check for duplicate
                const existingLeads = await base44.asServiceRole.entities.RealEstateLead.filter({
                  meta_lead_id: leadData.leadgen_id
                });
                
                if (existingLeads.length > 0) {
                  console.log('Duplicate lead, skipping:', leadData.leadgen_id);
                  continue;
                }
                
                // Create lead in database
                const newLead = await base44.asServiceRole.entities.RealEstateLead.create({
                  name: fieldData.full_name || fieldData.name || 'Unknown',
                  phone: fieldData.phone_number || fieldData.phone || '',
                  email: fieldData.email || '',
                  budget: fieldData.budget || '',
                  property_type: fieldData.property_type || '',
                  location_preference: fieldData.location || '',
                  lead_source: leadData.ad_id ? (leadData.ad_id.includes('ig') ? 'Instagram' : 'Facebook') : 'Facebook',
                  campaign_id: leadData.campaign_id || '',
                  ad_set_id: leadData.adset_id || '',
                  ad_id: leadData.ad_id || '',
                  form_id: leadData.form_id || '',
                  meta_lead_id: leadData.leadgen_id,
                  verification_status: 'Pending',
                  stage: 'New',
                  first_contact_date: new Date().toISOString()
                });
                
                // Log activity
                await base44.asServiceRole.entities.RELeadActivity.create({
                  lead_id: newLead.id,
                  activity_type: 'Note',
                  description: `Lead captured from ${newLead.lead_source} campaign`,
                  metadata: {
                    campaign_id: leadData.campaign_id,
                    ad_set_id: leadData.adset_id,
                    ad_id: leadData.ad_id
                  }
                });
                
                // Update campaign stats
                if (leadData.campaign_id) {
                  const campaigns = await base44.asServiceRole.entities.RECampaign.filter({
                    campaign_id: leadData.campaign_id
                  });
                  
                  if (campaigns.length > 0) {
                    await base44.asServiceRole.entities.RECampaign.update(campaigns[0].id, {
                      leads_count: (campaigns[0].leads_count || 0) + 1
                    });
                  }
                }
                
                console.log('Lead created successfully:', newLead.id);
              }
            }
          }
        }
      }
      
      return Response.json({ success: true, message: 'Webhook processed' });
    }
    
    return new Response('Method not allowed', { status: 405 });
    
  } catch (error) {
    console.error('Webhook error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});