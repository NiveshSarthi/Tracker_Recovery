import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Authenticate user
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const pageAccessToken = Deno.env.get('FACEBOOK_PAGE_ACCESS_TOKEN');
    if (!pageAccessToken) {
      return Response.json({ 
        error: 'FACEBOOK_PAGE_ACCESS_TOKEN not configured',
        hint: 'Add your Facebook Page Access Token in Dashboard Settings'
      }, { status: 400 });
    }

    // Get all connected pages
    const pages = await base44.asServiceRole.entities.FacebookPageConnection.list();
    
    if (pages.length === 0) {
      return Response.json({ 
        error: 'No Facebook pages connected',
        hint: 'Connect your Facebook pages first'
      }, { status: 400 });
    }

    // Check if auto-assign is paused
    const organizations = await base44.asServiceRole.entities.Organization.list();
    const autoAssignPaused = organizations[0]?.settings?.autoAssignPaused || false;

    // Auto-assignment to specific sales members in alphabetical order
    const activeSalesUsers = [
      'amkumarit9706@gmail.com',
      'awasthiananya96@gmail.com',
      'chawlaheena1991@gmail.com',
      'harenderrawat23@gmail.com'
    ];

    let totalLeadsFetched = 0;
    let newLeadsCreated = 0;
    const errors = [];
    let currentUserIndex = 0;

    // Fetch all existing leads once at the beginning to avoid rate limits
    const allExistingLeads = await base44.asServiceRole.entities.Lead.list('-created_date', 1000);

    // Fetch leads from each page's forms
    for (const page of pages) {
      if (!page.lead_forms || page.lead_forms.length === 0) continue;

      for (const form of page.lead_forms) {
        try {
          // Add 3-second delay between requests to avoid rate limits
          await new Promise(resolve => setTimeout(resolve, 3000));

          // Fetch ALL leads from this form with pagination support
          let allLeadsFromForm = [];
          let nextPageUrl = `https://graph.facebook.com/v21.0/${form.form_id}/leads?access_token=${pageAccessToken}&limit=100`;

          // Paginate through all results
          while (nextPageUrl) {
            const leadsResponse = await fetch(nextPageUrl);
            const leadsData = await leadsResponse.json();

            if (leadsData.error) {
              console.error(`Facebook API error for form ${form.form_name}:`, leadsData.error);
              
              // Check for rate limit error
              if (leadsData.error.code === 4 || leadsData.error.code === 17) {
                errors.push({
                  form: form.form_name,
                  error: `Rate limit reached. Skipping remaining forms.`,
                  isRateLimit: true
                });
                // Stop processing more forms when rate limit is hit
                return Response.json({
                  success: true,
                  message: `Rate limit reached after processing ${newLeadsCreated} leads. Please wait 5-10 minutes before running again.`,
                  totalLeadsFetched,
                  newLeadsCreated,
                  duplicatesSkipped: totalLeadsFetched - newLeadsCreated,
                  errors
                });
              } else {
                errors.push({
                  form: form.form_name,
                  error: `${leadsData.error.message} (Code: ${leadsData.error.code || 'N/A'})`
                });
              }
              break;
            }

            const pageLeads = leadsData.data || [];
            allLeadsFromForm = allLeadsFromForm.concat(pageLeads);
            
            // Check if there's a next page
            nextPageUrl = leadsData.paging?.next || null;
            
            // Add delay between pagination requests
            if (nextPageUrl) {
              await new Promise(resolve => setTimeout(resolve, 1000));
            }
          }

          const leads = allLeadsFromForm;
          totalLeadsFetched += leads.length;
          console.log(`Fetched ${leads.length} total leads from form ${form.form_name}`);

          // Process each lead
          for (const lead of leads) {
            // Extract field data
            const fieldData = {};
            if (lead.field_data && Array.isArray(lead.field_data)) {
              for (const field of lead.field_data) {
                const normalizedKey = field.name.toLowerCase().replace(/[^a-z0-9]/g, '_');
                fieldData[field.name] = field.values[0];
                fieldData[normalizedKey] = field.values[0];
              }
            }

            // Extract lead details with flexible field matching
            console.log('=== ALL AVAILABLE FIELDS ===');
            console.log(JSON.stringify(Object.keys(fieldData), null, 2));
            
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
            
            // Name: try all variations with extensive fallback logic
            let leadName = fieldData['full name'] || fieldData.full_name || fieldData.fullname || 
                          fieldData.name || fieldData['full_name'] || fieldData.your_name || fieldData['your name'] ||
                          fieldData['Name'] || fieldData['Full Name'] || fieldData['YOUR NAME'];
            
            // If still not found, search for any field containing 'name'
            if (!leadName) {
              const nameField = Object.keys(fieldData).find(key => 
                key.toLowerCase().includes('name') && 
                !key.toLowerCase().includes('page') && 
                !key.toLowerCase().includes('form') &&
                !key.toLowerCase().includes('campaign') &&
                !key.toLowerCase().includes('company') &&
                !key.toLowerCase().includes('business')
              );
              if (nameField) leadName = fieldData[nameField];
            }
            
            // Try concatenating first_name + last_name if available
            if (!leadName) {
              const firstName = fieldData.first_name || fieldData['first name'] || fieldData.firstname;
              const lastName = fieldData.last_name || fieldData['last name'] || fieldData.lastname;
              if (firstName && lastName) {
                leadName = `${firstName} ${lastName}`;
              } else if (firstName) {
                leadName = firstName;
              } else if (lastName) {
                leadName = lastName;
              }
            }
            
            // If STILL not found, try the first non-empty text field that looks like a name
            if (!leadName || leadName === 'Unknown') {
              const excludePatterns = ['location', 'city', 'email', 'phone', 'property', 'looking', 'interest', 
                                       'plot', 'size', 'budget', 'preferred', 'gaj', 'sector', 'requirement'];
              const firstTextField = Object.keys(fieldData).find(key => {
                const val = fieldData[key];
                const keyLower = key.toLowerCase();
                // Check if value looks like a name (contains letters, spaces, no numbers at start)
                const looksLikeName = val && 
                       typeof val === 'string' && 
                       val.length >= 2 && 
                       val.length < 100 &&
                       /^[a-zA-Z\s]+$/.test(val.trim()) && // Only letters and spaces
                       !excludePatterns.some(pattern => keyLower.includes(pattern));
                return looksLikeName;
              });
              if (firstTextField) {
                leadName = fieldData[firstTextField];
                console.log(`Used fallback field "${firstTextField}" for name: ${leadName}`);
              }
            }
            
            // Last resort: use email username or phone as identifier
            if (!leadName || leadName === 'Unknown') {
              if (leadEmail) {
                leadName = leadEmail.split('@')[0].replace(/[._-]/g, ' ').trim();
                console.log(`Used email username as name: ${leadName}`);
              } else if (phoneNumber) {
                leadName = `Lead ${phoneNumber.slice(-4)}`;
                console.log(`Used phone suffix as name: ${leadName}`);
              } else {
                leadName = null;
                console.warn('⚠️ UNABLE TO EXTRACT NAME - All fields:', Object.keys(fieldData));
              }
            }
            
            if (leadName === 'Unknown') leadName = null;
            
            // Email: try all variations
            let leadEmail = fieldData.email || fieldData['email address'] || fieldData.email_address;
            if (!leadEmail) {
              const emailField = Object.keys(fieldData).find(key => 
                key.toLowerCase().includes('email')
              );
              if (emailField) leadEmail = fieldData[emailField];
            }
            leadEmail = leadEmail || null;
            
            console.log('=== EXTRACTED VALUES ===');
            console.log('Name:', leadName, '| Phone:', phoneNumber, '| Email:', leadEmail);
            const location = fieldData['preferred_location_?'] || fieldData.preferred_location_ || 
                            fieldData.preferred_location || fieldData.location || fieldData['preferred location'] || 
                            fieldData.city || null;
            const propertyInterest = fieldData['what_are_you_looking_for_?'] || fieldData.what_are_you_looking_for_ || 
                                    fieldData.what_are_you_looking_for || fieldData.property_type || 
                                    fieldData.interest || null;

            // Extract campaign/ad metadata if available
            const campaign_id = lead.campaign_id || null;
            const adset_id = lead.adset_id || null;
            const ad_id = lead.ad_id || null;
            const campaign_name = lead.campaign_name || null;
            const adset_name = lead.adset_name || null;
            const ad_name = lead.ad_name || null;
            
            // Detect if lead is from Instagram or Facebook
            // Check platform field, or infer from ad/campaign names containing "instagram" or "ig"
            let leadSource = 'facebook';
            if (lead.platform && lead.platform.toLowerCase() === 'instagram') {
              leadSource = 'instagram';
            } else if (campaign_name && campaign_name.toLowerCase().includes('instagram')) {
              leadSource = 'instagram';
            } else if (campaign_name && campaign_name.toLowerCase().includes('ig')) {
              leadSource = 'instagram';
            } else if (adset_name && adset_name.toLowerCase().includes('instagram')) {
              leadSource = 'instagram';
            } else if (ad_name && ad_name.toLowerCase().includes('instagram')) {
              leadSource = 'instagram';
            }
            
            console.log(`Lead source detected: ${leadSource} (Platform: ${lead.platform || 'N/A'})`);

            // Check for duplicate by Facebook lead ID first (most reliable)
            const existingLeadById = allExistingLeads.find(l => l.notes?.includes(`Lead ID: ${lead.id}`));
            
            if (existingLeadById) {
              const updates = {};
              
              // If existing lead has null name but we now have a real name, update it
              if (!existingLeadById.lead_name && leadName) {
                console.log(`Updating existing lead ${existingLeadById.id} from null to "${leadName}"`);
                updates.lead_name = leadName;
                updates.name = leadName;
                updates.title = `${leadSource === 'instagram' ? 'IG' : 'FB'} Lead - ${leadName}`;
              }
              
              // Update lead source if it's Instagram but marked as Facebook
              if (leadSource === 'instagram' && existingLeadById.lead_source === 'facebook') {
                console.log(`Updating existing lead ${existingLeadById.id} source from Facebook to Instagram`);
                updates.lead_source = 'instagram';
                if (!updates.title) {
                  updates.title = `IG Lead - ${existingLeadById.lead_name || 'Lead'}`;
                }
                
                // Update tags to reflect Instagram source
                const tags = existingLeadById.tags || [];
                const updatedTags = tags.filter(t => t !== 'facebook-ads');
                if (!updatedTags.includes('instagram-ads')) {
                  updatedTags.push('instagram-ads');
                }
                updates.tags = updatedTags;
              }
              
              // Apply updates if any
              if (Object.keys(updates).length > 0) {
                await base44.asServiceRole.entities.Lead.update(existingLeadById.id, updates);
              } else {
                console.log('Duplicate Facebook lead ID skipped:', lead.id);
              }
              
              continue;
            }

            // Check for duplicate by phone or email as secondary check (using cached leads)
            let isDuplicate = false;
            if (phoneNumber) {
              isDuplicate = allExistingLeads.some(l => l.phone === phoneNumber);
            }
            if (!isDuplicate && leadEmail) {
              isDuplicate = allExistingLeads.some(l => l.email === leadEmail);
            }

            if (isDuplicate) {
              console.log('Duplicate lead (phone/email) skipped:', leadName);
              continue;
            }
            if (lead.platform && lead.platform.toLowerCase() === 'instagram') {
              leadSource = 'instagram';
            } else if (campaign_name && campaign_name.toLowerCase().includes('instagram')) {
              leadSource = 'instagram';
            } else if (campaign_name && campaign_name.toLowerCase().includes('ig')) {
              leadSource = 'instagram';
            } else if (adset_name && adset_name.toLowerCase().includes('instagram')) {
              leadSource = 'instagram';
            } else if (ad_name && ad_name.toLowerCase().includes('instagram')) {
              leadSource = 'instagram';
            }
            
            console.log(`Lead source detected: ${leadSource} (Platform: ${lead.platform || 'N/A'})`);

            // Build complete notes with ALL form fields
            let notesContent = `Page Name: ${page.page_name}\nPage ID: ${page.page_id}\nForm Name: ${form.form_name}\nForm: ${form.form_id}\nLead ID: ${lead.id}\nCreated Time: ${lead.created_time}\n\n`;
            
            // Add campaign data if available
            if (campaign_name) {
              notesContent += `Campaign Name: ${campaign_name}\n`;
              if (campaign_id) notesContent += `Campaign ID: ${campaign_id}\n`;
            }
            if (adset_name) {
              notesContent += `Ad Set Name: ${adset_name}\n`;
              if (adset_id) notesContent += `Ad Set ID: ${adset_id}\n`;
            }
            if (ad_name) {
              notesContent += `Ad Name: ${ad_name}\n`;
              if (ad_id) notesContent += `Ad ID: ${ad_id}\n`;
            }
            
            // Add ALL form fields
            if (lead.field_data && Array.isArray(lead.field_data)) {
              notesContent += `\n--- Form Fields ---\n`;
              for (const field of lead.field_data) {
                const fieldName = field.name || 'Unknown Field';
                const fieldValue = field.values && field.values.length > 0 ? field.values.join(', ') : '';
                notesContent += `${fieldName}: ${fieldValue}\n`;
              }
            }

            // Auto-assign to active sales users in round-robin fashion (only if not paused)
            let assignedTo = null;
            if (!autoAssignPaused && activeSalesUsers.length > 0) {
              assignedTo = activeSalesUsers[currentUserIndex % activeSalesUsers.length];
              currentUserIndex++;
            }

            // Create lead in database
            const newLead = await base44.asServiceRole.entities.Lead.create({
              title: `${leadSource === 'instagram' ? 'IG' : 'FB'} Lead - ${leadName}`,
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
              fb_created_time: lead.created_time,
              tags: [leadSource === 'instagram' ? 'instagram-ads' : 'facebook-ads', 'manual-fetch'],
              assigned_to: assignedTo
            });

            // Log activity
            const activityLog = [{
              action: `Lead imported from ${leadSource === 'instagram' ? 'Instagram' : 'Facebook'}`,
              actor_email: 'system',
              timestamp: new Date().toISOString(),
              note: `Page: ${page.page_name}, Form: ${form.form_name}, Platform: ${leadSource}`
            }];

            if (assignedTo) {
              activityLog.push({
                action: 'Auto-assigned',
                actor_email: 'system',
                timestamp: new Date().toISOString(),
                note: `Auto-assigned to ${assignedTo}`
              });

              // Send notification to assigned user
              await base44.asServiceRole.entities.Notification.create({
                user_email: assignedTo,
                type: 'lead_assigned',
                title: `New ${leadSource === 'instagram' ? 'Instagram' : 'Facebook'} Lead Assigned`,
                message: `System auto-assigned you a new ${leadSource === 'instagram' ? 'Instagram' : 'Facebook'} lead: ${leadName}`,
                actor_email: 'system',
                link: `LeadDetail?id=${newLead.id}`,
                read: false
              });
            }

            await base44.asServiceRole.entities.Lead.update(newLead.id, {
              activity_log: activityLog
            });

            newLeadsCreated++;
          }
        } catch (error) {
          errors.push({
            form: form.form_name,
            error: error.message
          });
        }
      }
    }

    return Response.json({
      success: true,
      message: `Fetched ${totalLeadsFetched} leads from Facebook/Instagram, created ${newLeadsCreated} new leads`,
      totalLeadsFetched,
      newLeadsCreated,
      duplicatesSkipped: totalLeadsFetched - newLeadsCreated,
      errors: errors.length > 0 ? errors : undefined
    });

  } catch (error) {
    console.error('Fetch Facebook leads error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});