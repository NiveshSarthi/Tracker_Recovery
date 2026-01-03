import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { month } = body;

    // Default to current month if not specified
    const targetMonth = month || new Date().toISOString().slice(0, 7);
    const currentDate = new Date();
    const currentMonth = currentDate.toISOString().slice(0, 7);

    console.log(`Scheduled salary sync starting for ${targetMonth}...`);

    // Step 1: Sync work day ledger
    const syncResult = await base44.asServiceRole.functions.invoke('syncWorkDayLedger', { 
      month: targetMonth 
    });
    console.log(`Sync completed for ${targetMonth}`);

    // Step 2: Calculate monthly salary
    const calcResult = await base44.asServiceRole.functions.invoke('calculateMonthlySalary', { 
      month: targetMonth
    });
    console.log(`Calculation completed for ${targetMonth}`);

    // Step 3: Create audit log
    await base44.asServiceRole.entities.SalaryAuditLog.create({
      entity_type: 'scheduled_sync',
      action: 'auto_calculated',
      month: targetMonth,
      changed_by: 'system',
      metadata: {
        sync_result: syncResult.data,
        calc_result: calcResult.data,
        triggered_at: new Date().toISOString(),
        is_current_month: targetMonth === currentMonth
      }
    });

    return Response.json({
      success: true,
      message: `Scheduled sync and calculation completed for ${targetMonth}`,
      month: targetMonth,
      timestamp: new Date().toISOString(),
      results: {
        sync: syncResult.data,
        calculation: calcResult.data
      }
    });

  } catch (error) {
    console.error('Scheduled salary sync error:', error);
    
    // Log the error
    try {
      const base44 = createClientFromRequest(req);
      await base44.asServiceRole.entities.SalaryAuditLog.create({
        entity_type: 'scheduled_sync',
        action: 'auto_calculation_failed',
        month: new Date().toISOString().slice(0, 7),
        changed_by: 'system',
        metadata: {
          error: error.message,
          triggered_at: new Date().toISOString()
        }
      });
    } catch (logError) {
      console.error('Failed to log error:', logError);
    }

    return Response.json({ 
      success: false,
      error: error.message 
    }, { status: 500 });
  }
});