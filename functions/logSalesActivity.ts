import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
    try {
        const base44 = createClientFromRequest(req);
        const user = await base44.auth.me();

        if (!user) {
            return Response.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { 
            target_user_email, 
            created_on_behalf_of, 
            type, 
            date, 
            deal_value, 
            status, 
            approval_status, 
            workflow_logs,
            ...otherData 
        } = await req.json();

        // 1. Create SalesActivity
        const activity = await base44.entities.SalesActivity.create({
            user_email: target_user_email,
            created_on_behalf_of: created_on_behalf_of,
            type,
            date,
            deal_value,
            status,
            approval_status,
            workflow_logs,
            ...otherData
        });

        // 2. Update DailySalesPerformance
        // Only if approved or pending review (if we want to count pending, but usually performance counts finalized things. 
        // However, for "efforts" like walk-ins, usually they count immediately. 
        // For bookings, maybe only if approved? 
        // The prompt implies "if any sales member add a log activity, those activity is also need to the adden on sales performance".
        // Let's count it immediately for now, or maybe if approval_status is 'pending' we still count effort?
        // Usually effort (walk-in) is fact. Closure is subject to approval.
        // Let's assume if created, we count it. 
        
        const activityDate = new Date(date).toISOString().split('T')[0]; // YYYY-MM-DD

        // Find existing daily log
        const existingLogs = await base44.entities.DailySalesPerformance.filter({
            user_email: target_user_email,
            date: activityDate
        });

        let dailyLog;

        if (existingLogs.length > 0) {
            dailyLog = existingLogs[0];
            
            // Update existing
            const updateData = {};
            if (type === 'walk_in') {
                updateData.walkins_count = (dailyLog.walkins_count || 0) + 1;
            } else if (type === 'closure') {
                updateData.bookings_count = (dailyLog.bookings_count || 0) + 1;
                updateData.booking_value = (dailyLog.booking_value || 0) + (deal_value || 0);
            }

            if (Object.keys(updateData).length > 0) {
                await base44.entities.DailySalesPerformance.update(dailyLog.id, updateData);
            }
        } else {
            // Create new
            const newLog = {
                user_email: target_user_email,
                date: activityDate,
                walkins_count: type === 'walk_in' ? 1 : 0,
                bookings_count: type === 'closure' ? 1 : 0,
                booking_value: type === 'closure' ? (deal_value || 0) : 0,
                meetings_count: 0,
                followups_count: 0,
                site_visits_count: 0
            };
            await base44.entities.DailySalesPerformance.create(newLog);
        }

        return Response.json({ status: 'success', activity });

    } catch (error) {
        return Response.json({ error: error.message }, { status: 500 });
    }
});