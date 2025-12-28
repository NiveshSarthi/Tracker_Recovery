import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { salary_record_id } = await req.json();

    if (!salary_record_id) {
      return Response.json({ error: 'salary_record_id required' }, { status: 400 });
    }

    // Fetch the salary record
    const salaryRecords = await base44.asServiceRole.entities.SalaryRecord.filter({
      id: salary_record_id
    });
    
    if (salaryRecords.length === 0) {
      return Response.json({ error: 'Salary record not found' }, { status: 404 });
    }

    const salaryRecord = salaryRecords[0];

    // Fetch active advances for this employee
    const advances = await base44.asServiceRole.entities.SalaryAdvance.filter({
      employee_email: salaryRecord.employee_email,
      status: 'active'
    });

    const recoveryLog = [];

    for (const adv of advances) {
      // Check if recovery should happen this month
      if (adv.recovery_start_month && adv.recovery_start_month <= salaryRecord.month) {
        const installmentAmt = adv.installment_amount || 0;
        if (adv.remaining_balance > 0 && installmentAmt > 0) {
          const thisMonthRecovery = Math.min(installmentAmt, adv.remaining_balance);

          // Update advance record
          const newRecovered = (adv.recovered_amount || 0) + thisMonthRecovery;
          const newRemaining = adv.advance_amount - newRecovered;
          
          await base44.asServiceRole.entities.SalaryAdvance.update(adv.id, {
            recovered_amount: newRecovered,
            remaining_balance: newRemaining,
            status: newRemaining <= 0 ? 'completed' : 'active'
          });

          recoveryLog.push({
            advance_id: adv.id,
            recovered: thisMonthRecovery,
            new_balance: newRemaining,
            status: newRemaining <= 0 ? 'completed' : 'active'
          });
        }
      }
    }

    return Response.json({
      success: true,
      recoveries_processed: recoveryLog.length,
      recoveries: recoveryLog
    });

  } catch (error) {
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});