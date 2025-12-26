import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { month, employee_email } = await req.json();

    if (!month) {
      return Response.json({ error: 'Month required (YYYY-MM)' }, { status: 400 });
    }

    // Parse month
    const [year, monthNum] = month.split('-');
    const startDate = `${year}-${monthNum}-01`;
    const lastDay = new Date(year, monthNum, 0).getDate();
    const endDate = `${year}-${monthNum}-${lastDay}`;

    // Get actual calendar days in month (28/29/30/31)
    const totalCalendarDays = lastDay;

    // Fetch WorkDay records
    const workDayFilter = {
      date: { $gte: startDate, $lte: endDate }
    };
    if (employee_email) {
      workDayFilter.user_email = employee_email;
    }
    const workDays = await base44.asServiceRole.entities.WorkDay.filter(workDayFilter);

    // Fetch all existing salary records for this month to ensure we update everyone
    const existingSalaryFilter = { month };
    if (employee_email) {
      existingSalaryFilter.employee_email = employee_email;
    }
    const existingSalaryRecords = await base44.asServiceRole.entities.SalaryRecord.filter(existingSalaryFilter);

    // Fetch all users with salary policies
    const allPolicies = await base44.asServiceRole.entities.SalaryPolicy.filter({ is_active: true });

    // Group by employee - ONLY initialize from WorkDay data, NOT from old salary records
    const employeeSalaries = {};
    // Process WorkDay records
    workDays.forEach(wd => {
      // Initialize employee salary record from WorkDay data only
      if (!employeeSalaries[wd.user_email]) {
        const existingRecord = existingSalaryRecords.find(sr => sr.employee_email === wd.user_email);
        const policy = allPolicies.find(p => p.user_email === wd.user_email);
        
        employeeSalaries[wd.user_email] = {
          employee_email: wd.user_email,
          employee_name: wd.user_name || existingRecord?.employee_name || policy?.user_name || wd.user_email.split('@')[0],
          month,
          total_working_days: 0,
          total_paid_days: 0,
          present_days: 0,
          paid_leave_days: 0,
          unpaid_leave_days: 0,
          absent_days: 0,
          half_days: 0,
          paid_half_days: 0,
          unpaid_half_days: 0,
          wfh_days: 0,
          late_count: 0,
          early_checkout_count: 0,
          overtime_hours: 0,
          base_salary: 0,
          per_day_rate: wd.salary_unit_value || 0,
          base_earned_salary: 0,
          overtime_amount: 0,
          late_penalty: 0,
          early_checkout_penalty: 0,
          absent_deduction: 0,
          unpaid_leave_deduction: 0,
          total_credits: 0,
          gross_salary: 0,
          total_deductions: 0,
          net_salary: 0
        };
      }

      const emp = employeeSalaries[wd.user_email];
      
      // Update per_day_rate if available from WorkDay
      if (wd.salary_unit_value && emp.per_day_rate === 0) {
        emp.per_day_rate = wd.salary_unit_value;
      }
      emp.total_working_days++;

      // Count attendance properly
      if (wd.attendance_status === 'present') {
        emp.present_days++;
        emp.total_paid_days++;
      } else if (wd.attendance_status === 'absent') {
        emp.absent_days++;
      } else if (wd.attendance_status === 'half_day') {
        emp.half_days++;
        if (wd.is_paid_day) {
          emp.paid_half_days++;
          emp.total_paid_days += 0.5;
        } else {
          emp.unpaid_half_days++;
        }
      }

      // Count leaves separately
      if (wd.leave_status === 'approved') {
        if (wd.is_paid_day) {
          emp.paid_leave_days++;
          emp.total_paid_days++;
        } else {
          emp.unpaid_leave_days++;
        }
      }

      // WFH days
      if (wd.notes?.toLowerCase().includes('wfh') || wd.notes?.toLowerCase().includes('work from home')) {
        emp.wfh_days++;
      }

      if (wd.late_minutes > 0) emp.late_count++;
      if (wd.early_minutes > 0) emp.early_checkout_count++;

      // Check for overtime in notes
      if (wd.notes?.includes('OT:')) {
        const otMatch = wd.notes.match(/OT:\s*([\d.]+)h/);
        if (otMatch) {
          emp.overtime_hours += parseFloat(otMatch[1]);
        }
      }

      emp.base_earned_salary += wd.salary_earned || 0;
      emp.late_penalty += wd.salary_deducted || 0;
      emp.absent_deduction += wd.attendance_status === 'absent' ? (wd.salary_unit_value || 0) : 0;
      emp.unpaid_leave_deduction += !wd.is_paid_day && wd.leave_status === 'approved' ? (wd.salary_unit_value || 0) : 0;
    });

    // For employees with existing salary records but NO WorkDay data, reset them to 0
    existingSalaryRecords.forEach(existingRecord => {
      if (!employeeSalaries[existingRecord.employee_email]) {
        const policy = allPolicies.find(p => p.user_email === existingRecord.employee_email);
        employeeSalaries[existingRecord.employee_email] = {
          employee_email: existingRecord.employee_email,
          employee_name: existingRecord.employee_name,
          month,
          total_working_days: 0,
          total_paid_days: 0,
          present_days: 0,
          paid_leave_days: 0,
          unpaid_leave_days: 0,
          absent_days: 0,
          half_days: 0,
          paid_half_days: 0,
          unpaid_half_days: 0,
          wfh_days: 0,
          late_count: 0,
          early_checkout_count: 0,
          overtime_hours: 0,
          base_salary: 0,
          per_day_rate: 0,
          base_earned_salary: 0,
          overtime_amount: 0,
          late_penalty: 0,
          early_checkout_penalty: 0,
          absent_deduction: 0,
          unpaid_leave_deduction: 0,
          total_credits: 0,
          gross_salary: 0,
          total_deductions: 0,
          net_salary: 0
        };
      }
    });

    // Calculate totals and create/update salary records
    const results = [];
    for (const empEmail in employeeSalaries) {
      const emp = employeeSalaries[empEmail];

      // Fetch salary policy for this employee
      const policies = await base44.asServiceRole.entities.SalaryPolicy.filter({
        user_email: empEmail,
        is_active: true
      });
      const policy = policies[0];

      // Calculate per day rate based on salary type
      if (policy) {
        emp.salary_type = policy.salary_type;

        if (policy.salary_type === 'fixed_monthly' && policy.monthly_salary) {
          emp.base_salary = policy.monthly_salary;
          // Per day rate = Monthly salary / Actual calendar days in month
          emp.per_day_rate = policy.monthly_salary / totalCalendarDays;
        } else if (policy.salary_type === 'per_day' && policy.per_day_salary) {
          emp.per_day_rate = policy.per_day_salary;
          emp.base_salary = policy.per_day_salary * emp.total_working_days;
        } else if (policy.salary_type === 'per_hour' && policy.per_hour_salary) {
          emp.per_hour_rate = policy.per_hour_salary;
          emp.per_day_rate = policy.per_hour_salary * 8; // 8 hours per day
          emp.base_salary = emp.per_hour_rate * 8 * emp.total_working_days;
        } else {
          emp.base_salary = emp.per_day_rate * emp.total_working_days;
        }
      } else {
        // No policy - use existing per day rate
        emp.base_salary = emp.per_day_rate * emp.total_working_days;
      }

      // Fetch adjustments
      const adjustments = await base44.asServiceRole.entities.SalaryAdjustment.filter({
        employee_email: empEmail,
        month,
        status: 'approved'
      });

      let bonus = 0, incentive = 0, reimbursement = 0, allowances = 0, other_deductions = 0;
      adjustments.forEach(adj => {
        if (adj.adjustment_type === 'bonus') bonus += adj.amount;
        else if (adj.adjustment_type === 'incentive') incentive += adj.amount;
        else if (adj.adjustment_type === 'reimbursement') reimbursement += adj.amount;
        else if (adj.adjustment_type === 'allowance') allowances += adj.amount;
        else if (adj.adjustment_type === 'other') other_deductions += Math.abs(adj.amount);
        else if (adj.adjustment_type === 'penalty') other_deductions += Math.abs(adj.amount);
      });

      // Fetch active advances for this employee
      const advances = await base44.asServiceRole.entities.SalaryAdvance.filter({
        employee_email: empEmail,
        status: 'active'
      });

      let advance_recovery = 0;
      let total_advance_taken = 0;
      let remaining_advance = 0;

      for (const adv of advances) {
        total_advance_taken += adv.advance_amount;

        // Check if recovery should happen this month
        if (adv.recovery_start_month && adv.recovery_start_month <= month) {
          const installmentAmt = adv.installment_amount || 0;
          if (adv.remaining_balance > 0 && installmentAmt > 0) {
            const thisMonthRecovery = Math.min(installmentAmt, adv.remaining_balance);
            advance_recovery += thisMonthRecovery;

            // Update advance record
            const newRecovered = (adv.recovered_amount || 0) + thisMonthRecovery;
            const newRemaining = adv.advance_amount - newRecovered;
            await base44.asServiceRole.entities.SalaryAdvance.update(adv.id, {
              recovered_amount: newRecovered,
              remaining_balance: newRemaining,
              status: newRemaining <= 0 ? 'completed' : 'active'
            });
          }
        }
        remaining_advance += adv.remaining_balance || 0;
      }

      emp.bonus = bonus;
      emp.incentive = incentive;
      emp.reimbursement = reimbursement;
      emp.allowances = allowances;
      emp.advance_taken = total_advance_taken;
      emp.advance_recovery = advance_recovery;
      emp.remaining_advance_balance = remaining_advance - advance_recovery;
      emp.other_deductions = other_deductions;

      // Calculate totals
      emp.total_credits = emp.base_earned_salary + bonus + incentive + emp.overtime_amount + reimbursement + allowances;
      emp.gross_salary = emp.total_credits;
      emp.total_deductions = emp.late_penalty + emp.early_checkout_penalty + emp.absent_deduction + 
                            emp.unpaid_leave_deduction + advance_recovery + other_deductions +
                            (emp.pf_amount || 0) + (emp.esi_amount || 0) + (emp.tds_amount || 0);
      emp.net_salary = emp.gross_salary - emp.total_deductions;

      // Check if record exists
      const existing = await base44.asServiceRole.entities.SalaryRecord.filter({
        employee_email: empEmail,
        month
      });

      if (existing.length > 0 && !existing[0].locked) {
        // Update existing
        await base44.asServiceRole.entities.SalaryRecord.update(existing[0].id, emp);
        results.push({ ...emp, id: existing[0].id, action: 'updated' });
      } else if (existing.length === 0) {
        // Create new
        const created = await base44.asServiceRole.entities.SalaryRecord.create({
          ...emp,
          status: 'draft'
        });
        results.push({ ...created, action: 'created' });
      } else {
        results.push({ ...existing[0], action: 'skipped_locked' });
      }
    }

    return Response.json({
      success: true,
      results,
      total_processed: results.length
    });

  } catch (error) {
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});