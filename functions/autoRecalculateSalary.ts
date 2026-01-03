import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { employee_email, month, trigger_type } = body;

    // Determine which month to recalculate
    const targetMonth = month || new Date().toISOString().slice(0, 7);

    console.log(`Auto-recalculation triggered: ${trigger_type} for ${employee_email || 'all employees'} - ${targetMonth}`);

    // Step 1: Sync work day ledger
    await base44.asServiceRole.functions.invoke('syncWorkDayLedger', { 
      month: targetMonth 
    });

    // Step 2: Calculate monthly salary
    if (employee_email) {
      // Recalculate for specific employee
      await base44.asServiceRole.functions.invoke('calculateMonthlySalary', { 
        month: targetMonth,
        employee_email: employee_email
      });
    } else {
      // Recalculate for all employees
      await base44.asServiceRole.functions.invoke('calculateMonthlySalary', { 
        month: targetMonth
      });
    }

    return Response.json({
      success: true,
      message: `Salary recalculated successfully for ${targetMonth}`,
      trigger_type: trigger_type,
      employee_email: employee_email || 'all',
      month: targetMonth
    });

  } catch (error) {
    console.error('Auto-recalculation error:', error);
    return Response.json({ 
      success: false,
      error: error.message 
    }, { status: 500 });
  }
});