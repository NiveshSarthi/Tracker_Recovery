import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Authenticate user (admin only)
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized - Admin only' }, { status: 401 });
    }

    // Get all Facebook leads without fb_created_time
    const allLeads = await base44.asServiceRole.entities.Lead.list('-created_date', 1000);
    const fbLeadsWithoutTime = allLeads.filter(lead => 
      lead.lead_source === 'facebook' && !lead.fb_created_time && lead.notes
    );

    console.log(`Found ${fbLeadsWithoutTime.length} Facebook leads to update`);

    let updatedCount = 0;
    let failedCount = 0;

    for (const lead of fbLeadsWithoutTime) {
      try {
        // Extract created time from notes
        // Format in notes: "Created: 12/20/2025, 10:30:00 AM" or similar
        const createdMatch = lead.notes.match(/Created:\s*(.+?)(?:\n|$)/);
        
        if (createdMatch) {
          const dateString = createdMatch[1].trim();
          const parsedDate = new Date(dateString);
          
          if (!isNaN(parsedDate.getTime())) {
            // Update lead with fb_created_time
            await base44.asServiceRole.entities.Lead.update(lead.id, {
              fb_created_time: parsedDate.toISOString()
            });
            updatedCount++;
            console.log(`Updated lead ${lead.id} with date: ${parsedDate.toISOString()}`);
          } else {
            console.log(`Invalid date for lead ${lead.id}: ${dateString}`);
            failedCount++;
          }
        } else {
          console.log(`No created date found in notes for lead ${lead.id}`);
          failedCount++;
        }
      } catch (error) {
        console.error(`Error updating lead ${lead.id}:`, error);
        failedCount++;
      }
    }

    return Response.json({
      success: true,
      message: `Backfill complete: ${updatedCount} leads updated, ${failedCount} failed`,
      totalProcessed: fbLeadsWithoutTime.length,
      updated: updatedCount,
      failed: failedCount
    });

  } catch (error) {
    console.error('Backfill error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});