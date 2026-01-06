import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    console.log('Webhook received - Method:', req.method, 'URL:', req.url);
    
    // Handle GET requests (verification) BEFORE initializing Base44 client
    if (req.method === 'GET') {
      const url = new URL(req.url);
      const mode = url.searchParams.get('hub.mode');
      const token = url.searchParams.get('hub.verify_token');
      const challenge = url.searchParams.get('hub.challenge');
      
      // Check if this is Meta's verification request
      if (mode === 'subscribe') {
        const VERIFY_TOKEN = Deno.env.get('META_VERIFY_TOKEN') || 'base44_meta_verify_token';
        if (token === VERIFY_TOKEN) {
          console.log('Webhook verified successfully');
          return new Response(challenge, { status: 200, headers: { 'Content-Type': 'text/plain' } });
        } else {
          console.log('GET verification failed - token mismatch');
          return new Response('Verification failed', { status: 403 });
        }
      }
      
      // For other GET requests with lead data, initialize Base44
      const email = url.searchParams.get('email');
      const full_name = url.searchParams.get('full_name');
      const phone_number = url.searchParams.get('phone_number');
      
      if (!email && !full_name && !phone_number) {
        // Health check
        console.log('GET request with no recognizable parameters - treating as health check');
        return Response.json({ status: 'ok', message: 'Webhook endpoint is active' }, { status: 200 });
      }
    }
    
    // Initialize Base44 client for POST requests and GET with lead data
    const base44 = createClientFromRequest(req);
    
    // Handle GET requests with lead data
    if (req.method === 'GET') {
      const url = new URL(req.url);
      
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
        const existingLeads = await base44.asServiceRole.entities.Lead.filter({
          phone: phoneToCheck
        });
        
        if (existingLeads.length > 0 && phoneToCheck) {
          console.log('Duplicate lead, skipping:', phoneToCheck);
          return Response.json({ success: true, message: 'Duplicate lead skipped' }, { status: 200 });
        }
        
        // Create lead from GET parameters
        const pageIdFromUrl = url.searchParams.get('page_id') || null;
        const formIdFromUrl = url.searchParams.get('form_id') || null;
        const campaignIdFromUrl = url.searchParams.get('campaign_id') || null;
        const adIdFromUrl = url.searchParams.get('ad_id') || null;

        let getNotesContent = '';
        if (pageIdFromUrl) getNotesContent += `Page ID: ${pageIdFromUrl}\n`;
        if (formIdFromUrl) getNotesContent += `Form: ${formIdFromUrl}\n`;
        if (campaignIdFromUrl || adIdFromUrl) getNotesContent += '\n';
        if (campaignIdFromUrl) getNotesContent += `Campaign ID: ${campaignIdFromUrl}\n`;
        if (adIdFromUrl) getNotesContent += `Ad ID: ${adIdFromUrl}\n`;

        const newLead = await base44.asServiceRole.entities.Lead.create({
          title: full_name ? `FB Lead - ${full_name}` : 'FB Lead',
          lead_name: full_name || null,
          phone: phone_number || null,
          email: email || null,
          status: 'new',
          lead_source: url.searchParams.get('ad_id') ? 'facebook' : 'website',
          priority: 'medium',
          property_interest: url.searchParams.get('property_type') || null,
          location: url.searchParams.get('location') || null,
          notes: getNotesContent,
          import_date: new Date().toISOString(),
          last_activity_date: new Date().toISOString()
        });
        
        // Log activity
        const getActivityNote = [
          campaignIdFromUrl ? `Campaign: ${campaignIdFromUrl}` : null,
          adIdFromUrl ? `Ad: ${adIdFromUrl}` : null
        ].filter(Boolean).join(', ') || 'No campaign/ad data';

        await base44.asServiceRole.entities.Lead.update(newLead.id, {
          activity_log: [
            {
              action: 'Lead captured from Facebook Ads',
              actor_email: 'system',
              timestamp: new Date().toISOString(),
              note: getActivityNote
            }
          ]
        });
        
        console.log('Lead created successfully from GET:', newLead.id);
        return Response.json({ success: true, message: 'Lead created', lead_id: newLead.id }, { status: 200 });
      }
      
      // Unknown GET request - return success for health checks
      console.log('GET request with no recognizable parameters - treating as health check');
      return Response.json({ status: 'ok', message: 'Webhook endpoint is active' }, { status: 200 });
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
        const emailToCheck = body.email || '';
        
        const existingLeads = await base44.asServiceRole.entities.Lead.filter({
          email: emailToCheck
        });
        
        if (existingLeads.length > 0 && emailToCheck) {
          console.log('Duplicate lead, skipping email:', emailToCheck);
          return Response.json({ success: true, message: 'Duplicate lead skipped' });
        }
        
        // Extract custom fields
        const excludeFields = ['email', 'full_name', 'name', 'phone_number', 'phone', 'campaign_id', 'adset_id', 'ad_id', 'created_time', 'secret'];
        const customFields = {};
        for (const [key, value] of Object.entries(body)) {
          if (!excludeFields.includes(key)) {
            customFields[key] = value;
          }
        }
        
        // Build notes with campaign info and custom fields
        let notesText = '';
        if (body.campaign_id) notesText += `Campaign: ${body.campaign_id}\n`;
        if (body.adset_id) notesText += `Ad Set: ${body.adset_id}\n`;
        if (body.ad_id) notesText += `Ad: ${body.ad_id}\n`;
        
        if (Object.keys(customFields).length > 0) {
          notesText += '\nAdditional Info:\n';
          for (const [key, value] of Object.entries(customFields)) {
            notesText += `${key.replace(/_/g, ' ')}: ${value}\n`;
          }
        }
        
        // Create lead in database
        const leadName = body.full_name || body.name || null;
        const leadSource = body.ad_id ? (body.ad_id.includes('ig_') ? 'instagram' : 'facebook') : 'facebook';

        // Extract page_id if available (LeadsBridge may send it)
        const pageId = body.page_id || null;
        const formId = body.form_id || null;

        // Format notes with page and form info for filtering
        let notesWithIds = '';
        if (pageId) notesWithIds += `Page ID: ${pageId}\n`;
        if (formId) notesWithIds += `Form: ${formId}\n`;
        if (notesText) notesWithIds += `\n${notesText}`;

        const newLead = await base44.asServiceRole.entities.Lead.create({
          title: leadName ? `${leadSource === 'facebook' ? 'FB' : 'IG'} Lead - ${leadName}` : `${leadSource === 'facebook' ? 'FB' : 'IG'} Lead`,
          lead_name: leadName,
          phone: phoneToCheck,
          email: emailToCheck,
          status: 'new',
          lead_source: leadSource,
          priority: 'medium',
          property_interest: body.property_type || null,
          location: body.location || null,
          notes: notesWithIds,
          tags: ['facebook-ads'],
          import_date: new Date().toISOString(),
          last_activity_date: new Date().toISOString()
        });
        
        // Log activity
        const activityNote = [
          body.campaign_id ? `Campaign: ${body.campaign_id}` : null,
          body.ad_id ? `Ad: ${body.ad_id}` : null
        ].filter(Boolean).join(', ') || 'No campaign/ad data';

        await base44.asServiceRole.entities.Lead.update(newLead.id, {
          activity_log: [
            {
              action: `Lead captured from ${leadSource === 'facebook' ? 'Facebook' : 'Instagram'} Ads`,
              actor_email: 'system',
              timestamp: new Date().toISOString(),
              note: activityNote
            }
          ]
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
                
                console.log('=== RAW LEAD DATA FROM META ===');
                console.log(JSON.stringify(leadData, null, 2));
                
                // Extract lead information
                const fieldData = {};
                if (leadData.field_data && Array.isArray(leadData.field_data)) {
                  console.log('=== RAW FIELD_DATA FROM FACEBOOK ===');
                  console.log(JSON.stringify(leadData.field_data, null, 2));

                  for (const field of leadData.field_data) {
                    // Store both original and lowercase key
                    const normalizedKey = field.name.toLowerCase().replace(/[^a-z0-9]/g, '_');
                    fieldData[field.name] = field.values[0];
                    fieldData[normalizedKey] = field.values[0];

                    console.log(`Field: "${field.name}" -> Normalized: "${normalizedKey}" -> Value: "${field.values[0]}"`);
                  }
                } else {
                  console.log('=== NO FIELD_DATA OR NOT AN ARRAY ===');
                  console.log('field_data:', leadData.field_data);
                }

                console.log('=== EXTRACTED FIELD DATA (ALL KEYS) ===');
                console.log(JSON.stringify(fieldData, null, 2));
                
                // Phone: try all variations
                let phoneNumber = fieldData.phone_number || fieldData.phone || fieldData['phone number'] || 
                                 fieldData.phonenumber || fieldData.mobile || fieldData['mobile number'];
                
                // If not found, search for any field containing 'phone' or 'mobile'
                if (!phoneNumber) {
                  const phoneField = Object.keys(fieldData).find(key => 
                    key.toLowerCase().includes('phone') || key.toLowerCase().includes('mobile')
                  );
                  if (phoneField) phoneNumber = fieldData[phoneField];
                }
                phoneNumber = phoneNumber || null;
                
                // Name: try all variations
                let leadName = fieldData['full name'] || fieldData.full_name || fieldData.fullname || 
                              fieldData.name || fieldData['full_name'] || fieldData.your_name || fieldData['your name'] ||
                              fieldData['name'] || fieldData['customer_name'];
                
                // If still not found, search for any field containing 'name'
                if (!leadName || leadName === 'Unknown') {
                  const nameField = Object.keys(fieldData).find(key => 
                    key.toLowerCase().includes('name') && 
                    !key.toLowerCase().includes('page') && 
                    !key.toLowerCase().includes('form') &&
                    !key.toLowerCase().includes('campaign') &&
                    !key.toLowerCase().includes('file')
                  );
                  if (nameField) leadName = fieldData[nameField];
                }
                
                // If STILL not found, try phone number as name (temporary)
                if (!leadName || leadName === 'Unknown') {
                  if (phoneNumber && phoneNumber.length > 5) {
                    leadName = `Lead ${phoneNumber.slice(-4)}`;
                  }
                }
                
                if (leadName === 'Unknown') leadName = null;
                leadName = leadName || null;
                
                console.log('=== FINAL NAME EXTRACTION ===');
                console.log('Extracted name:', leadName);
                console.log('Name source: ', 
                  fieldData['full name'] ? 'full name' :
                  fieldData.full_name ? 'full_name' :
                  fieldData.name ? 'name' :
                  phoneNumber ? 'phone number' : 'default'
                );
                
                // Email: try all variations
                let leadEmail = fieldData.email || fieldData['email address'] || fieldData.email_address;
                if (!leadEmail) {
                  const emailField = Object.keys(fieldData).find(key => 
                    key.toLowerCase().includes('email')
                  );
                  if (emailField) leadEmail = fieldData[emailField];
                }
                leadEmail = leadEmail || null;
                
                // Extract location with flexible field name matching
                const location = fieldData['preferred_location_?'] || fieldData.preferred_location_ || 
                                fieldData.preferred_location || fieldData.location || fieldData['preferred location'] || null;
                
                // Extract property interest
                const propertyInterest = fieldData['what_are_you_looking_for_?'] || fieldData.what_are_you_looking_for_ || 
                                        fieldData.what_are_you_looking_for || fieldData.property_type || null;
                
                console.log('=== MAPPED VALUES ===');
                console.log('Name:', leadName);
                console.log('Phone:', phoneNumber);
                console.log('Email:', leadEmail);
                console.log('Location:', location);
                console.log('Property Interest:', propertyInterest);

                console.log('=== ALL AVAILABLE FIELD KEYS ===');
                console.log('Keys:', Object.keys(fieldData));

                // Log if critical fields are missing
                if (!leadName || leadName === 'Unknown') {
                  console.log('⚠️ WARNING: Lead name not found. Available name-related fields:', 
                    Object.keys(fieldData).filter(k => k.toLowerCase().includes('name')));
                }
                if (!phoneNumber) {
                  console.log('⚠️ WARNING: Phone not found. Available phone-related fields:', 
                    Object.keys(fieldData).filter(k => k.toLowerCase().includes('phone')));
                }
                if (!leadEmail) {
                  console.log('⚠️ WARNING: Email not found. Available email-related fields:', 
                    Object.keys(fieldData).filter(k => k.toLowerCase().includes('email')));
                }
                
                // Check for duplicate by phone
                const existingLeads = await base44.asServiceRole.entities.Lead.filter({
                  phone: phoneNumber
                });
                
                if (existingLeads.length > 0 && phoneNumber) {
                  console.log('Duplicate lead, skipping phone:', phoneNumber);
                  continue;
                }
                
                // Determine lead source
                const leadSource = leadData.ad_id ? (leadData.ad_id.includes('ig_') ? 'instagram' : 'facebook') : 'facebook';

                // Get page_id from entry if available
                const pageId = entry.id || leadData.page_id || null;
                const formId = leadData.form_id || null;

                // Build notes with null-safe values
                let notesContent = '';
                if (pageId) notesContent += `Page ID: ${pageId}\n`;
                if (formId) notesContent += `Form: ${formId}\n`;
                notesContent += `\nLead ID: ${leadData.leadgen_id}\n`;
                if (leadData.campaign_id) notesContent += `Campaign: ${leadData.campaign_id}\n`;
                if (leadData.adset_id) notesContent += `Ad Set: ${leadData.adset_id}\n`;
                if (leadData.ad_id) notesContent += `Ad: ${leadData.ad_id}\n`;

                // Create lead in database with properly formatted notes for filtering
                const newLead = await base44.asServiceRole.entities.Lead.create({
                  title: leadName ? `${leadSource === 'facebook' ? 'FB' : 'IG'} Lead - ${leadName}` : `${leadSource === 'facebook' ? 'FB' : 'IG'} Lead`,
                  lead_name: leadName,
                  phone: phoneNumber,
                  email: leadEmail,
                  status: 'new',
                  lead_source: leadSource,
                  priority: 'medium',
                  property_interest: propertyInterest,
                  location: location,
                  notes: notesContent,
                  import_date: new Date().toISOString(),
                  last_activity_date: new Date().toISOString(),
                  tags: ['facebook-ads']
                });
                
                // Log activity
                const activityNote = [
                  leadData.campaign_id ? `Campaign: ${leadData.campaign_id}` : null,
                  leadData.form_id ? `Form: ${leadData.form_id}` : null
                ].filter(Boolean).join(', ') || 'No campaign/form data';

                await base44.asServiceRole.entities.Lead.update(newLead.id, {
                  activity_log: [
                    {
                      action: `Lead captured from ${leadSource === 'facebook' ? 'Facebook' : 'Instagram'} Ads`,
                      actor_email: 'system',
                      timestamp: new Date().toISOString(),
                      note: activityNote
                    }
                  ]
                });
                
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