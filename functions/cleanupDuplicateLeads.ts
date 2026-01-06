import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Authenticate and verify admin
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    // Fetch all Facebook/Instagram leads
    const allLeads = await base44.asServiceRole.entities.Lead.list('-created_date', 10000);
    const facebookLeads = allLeads.filter(l => l.lead_source === 'facebook' || l.lead_source === 'instagram');
    
    console.log(`Total leads: ${allLeads.length}, Facebook/Instagram leads: ${facebookLeads.length}`);

    // Group leads by Facebook Lead ID
    const leadsByFbId = {};
    const leadsByPhone = {};
    const leadsByEmail = {};
    
    for (const lead of facebookLeads) {
      // Extract Facebook Lead ID from notes
      const fbIdMatch = lead.notes?.match(/Lead ID: (\d+)/);
      const fbLeadId = fbIdMatch ? fbIdMatch[1] : null;
      
      if (fbLeadId) {
        if (!leadsByFbId[fbLeadId]) {
          leadsByFbId[fbLeadId] = [];
        }
        leadsByFbId[fbLeadId].push(lead);
      }
      
      // Also track by phone and email for cross-check
      if (lead.phone) {
        if (!leadsByPhone[lead.phone]) {
          leadsByPhone[lead.phone] = [];
        }
        leadsByPhone[lead.phone].push(lead);
      }
      
      if (lead.email) {
        if (!leadsByEmail[lead.email]) {
          leadsByEmail[lead.email] = [];
        }
        leadsByEmail[lead.email].push(lead);
      }
    }

    const duplicatesToDelete = [];
    const duplicateGroups = [];

    // Find duplicates by Facebook Lead ID
    for (const [fbId, leads] of Object.entries(leadsByFbId)) {
      if (leads.length > 1) {
        // Sort by created_date to keep the oldest one
        leads.sort((a, b) => new Date(a.created_date) - new Date(b.created_date));
        
        const keepLead = leads[0];
        const deleteLead = leads.slice(1);
        
        duplicateGroups.push({
          fbLeadId: fbId,
          count: leads.length,
          keeping: keepLead.id,
          deleting: deleteLead.map(l => l.id)
        });
        
        duplicatesToDelete.push(...deleteLead);
      }
    }

    // Find duplicates by phone (that don't already have FB ID duplicates)
    for (const [phone, leads] of Object.entries(leadsByPhone)) {
      if (leads.length > 1) {
        // Check if these are already marked as duplicates
        const alreadyMarked = leads.some(l => duplicatesToDelete.includes(l));
        if (!alreadyMarked) {
          leads.sort((a, b) => new Date(a.created_date) - new Date(b.created_date));
          const deleteLead = leads.slice(1);
          duplicatesToDelete.push(...deleteLead);
        }
      }
    }

    // Delete duplicates in smaller batches with delays
    let deletedCount = 0;
    const batchSize = 10;
    
    for (let i = 0; i < duplicatesToDelete.length; i += batchSize) {
      const batch = duplicatesToDelete.slice(i, i + batchSize);
      
      // Delete batch
      await Promise.all(batch.map(lead => base44.asServiceRole.entities.Lead.delete(lead.id)));
      deletedCount += batch.length;
      
      console.log(`Deleted batch ${Math.floor(i / batchSize) + 1}: ${batch.length} leads (${deletedCount} total)`);
      
      // Wait 2 seconds between batches to avoid rate limits
      if (i + batchSize < duplicatesToDelete.length) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }

    return Response.json({
      success: true,
      message: `Cleaned up ${deletedCount} duplicate leads`,
      totalFacebookLeads: facebookLeads.length,
      duplicatesDeleted: deletedCount,
      duplicateGroups: duplicateGroups.slice(0, 10), // Show first 10 groups
      remainingLeads: facebookLeads.length - deletedCount
    });

  } catch (error) {
    console.error('Cleanup duplicates error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});