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

    // Fetch users and invitations to get proper names
    const usersResponse = await base44.functions.invoke('getDashboardUsers');
    const usersData = usersResponse.data;
    const allUsers = [
      ...usersData.users,
      ...usersData.invitations
        .filter(inv => inv.status === 'accepted')
        .filter(inv => !usersData.users.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
        .map(inv => ({
          email: inv.email,
          full_name: inv.full_name || inv.email?.split('@')[0]
        }))
    ];

    // Create email to name mapping
    const emailToName = {};
    allUsers.forEach(u => {
      if (u.email) {
        emailToName[u.email.toLowerCase()] = u.full_name || u.name || u.email;
      }
    });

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
          employee_name: emailToName[wd.user_email.toLowerCase()] || wd.user_name || existingRecord?.employee_name || policy?.user_name || wd.user_email.split('@')[0],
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
          weekoff_days: 0,
          holiday_days: 0,
          wfh_days: 0,
          late_count: 0,
          early_checkout_count: 0,
          overtime_hours: 0,
          basic_salary: 0,
          hra: 0,
          travelling_allowance: 0,
          children_education_allowance: 0,
          fixed_incentive: 0,
          per_day_rate: wd.salary_unit_value || 0,
          base_earned_salary: 0,
          overtime_amount: 0,
          late_penalty: 0,
          early_checkout_penalty: 0,
          absent_deduction: 0,
          unpaid_leave_deduction: 0,
          total_credits: 0,
          gross_salary: 0,
          employee_pf: 0,
          employee_esi: 0,
          labour_welfare_employee: 0,
          total_employee_deduction: 0,
          total_deductions: 0,
          cash_in_hand: 0,
          net_salary: 0,
          employer_pf: 0,
          employer_esi: 0,
          labour_welfare_employer: 0,
          ex_gratia: 0,
          employer_incentive: 0,
          total_employer_contribution: 0,
          ctc_monthly: 0,
          ctc_annual: 0,
          not_marked_days: 0,
          not_marked_dates: []
        };
      }

      const emp = employeeSalaries[wd.user_email];
      
      // Update per_day_rate if available from WorkDay
      if (wd.salary_unit_value && emp.per_day_rate === 0) {
        emp.per_day_rate = wd.salary_unit_value;
      }
      
      // Track not marked days
      if (wd.attendance_status === 'not_marked') {
        emp.not_marked_days++;
        emp.not_marked_dates.push(wd.date);
      }
      
      emp.total_working_days++;

      // Count attendance properly
      if (wd.attendance_status === 'present' || wd.attendance_status === 'work_from_home') {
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
      } else if (wd.attendance_status === 'weekoff') {
        // Weekoffs are ALWAYS paid days
        emp.weekoff_days = (emp.weekoff_days || 0) + 1;
        emp.total_paid_days++;
      } else if (wd.attendance_status === 'holiday') {
        // Holidays are ALWAYS paid days
        emp.holiday_days = (emp.holiday_days || 0) + 1;
        emp.total_paid_days++;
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
      
      // Absent day logic: First absent day is paid (no deduction), rest are unpaid
      if (wd.attendance_status === 'absent') {
        if (emp.absent_days === 1) {
          // First absent day - treat as paid, add to paid days
          emp.total_paid_days++;
        } else if (emp.absent_days > 1) {
          // 2nd, 3rd... absent days - unpaid, deduct salary
          emp.absent_deduction += (wd.salary_unit_value || 0);
        }
      }
      
      emp.unpaid_leave_deduction += !wd.is_paid_day && wd.leave_status === 'approved' ? (wd.salary_unit_value || 0) : 0;
    });

    // For employees with existing salary records but NO WorkDay data, reset them to 0
    existingSalaryRecords.forEach(existingRecord => {
      if (!employeeSalaries[existingRecord.employee_email]) {
        const policy = allPolicies.find(p => p.user_email === existingRecord.employee_email);
        employeeSalaries[existingRecord.employee_email] = {
          employee_email: existingRecord.employee_email,
          employee_name: emailToName[existingRecord.employee_email.toLowerCase()] || existingRecord.employee_name,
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
          weekoff_days: 0,
          holiday_days: 0,
          wfh_days: 0,
          late_count: 0,
          early_checkout_count: 0,
          overtime_hours: 0,
          basic_salary: 0,
          hra: 0,
          travelling_allowance: 0,
          children_education_allowance: 0,
          fixed_incentive: 0,
          per_day_rate: 0,
          base_earned_salary: 0,
          overtime_amount: 0,
          late_penalty: 0,
          early_checkout_penalty: 0,
          absent_deduction: 0,
          unpaid_leave_deduction: 0,
          total_credits: 0,
          gross_salary: 0,
          employee_pf: 0,
          employee_esi: 0,
          labour_welfare_employee: 0,
          total_employee_deduction: 0,
          total_deductions: 0,
          cash_in_hand: 0,
          net_salary: 0,
          employer_pf: 0,
          employer_esi: 0,
          labour_welfare_employer: 0,
          ex_gratia: 0,
          employer_incentive: 0,
          total_employer_contribution: 0,
          ctc_monthly: 0,
          ctc_annual: 0,
          not_marked_days: 0,
          not_marked_dates: []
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
      
      // Post-process weekoff days if policy says weekends are paid
      if (policy?.weekend_paid) {
        const employeeWorkDays = workDays.filter(wd => wd.user_email === empEmail);
        const weekoffDays = employeeWorkDays.filter(wd => wd.attendance_status === 'weekoff');
        const weekoffCount = weekoffDays.length;
        
        // Add weekoffs to paid days if not already counted
        const currentWeekoffInPaid = emp.weekoff_days || 0;
        const additionalWeekoffs = weekoffCount - currentWeekoffInPaid;
        
        if (additionalWeekoffs > 0) {
          emp.weekoff_days = weekoffCount;
          emp.total_paid_days += additionalWeekoffs;
        }
      }

      // Calculate salary components and per day rate based on policy
      if (policy) {
        emp.salary_type = policy.salary_type;

        // Salary components from policy (store full monthly amounts for reference)
        const fullBasic = policy.basic_salary || 0;
        const fullHra = policy.hra || 0;
        const fullTa = policy.travelling_allowance || 0;
        const fullCea = policy.children_education_allowance || 0;
        const fullFi = policy.fixed_incentive || 0;

        // Calculate Gross Salary = Basic + HRA + TA + CEA + Fixed Incentive
        const monthlyGross = fullBasic + fullHra + fullTa + fullCea + fullFi;
        
        // Per day rate = Gross Salary / Actual calendar days in month
        emp.per_day_rate = monthlyGross / totalCalendarDays;

        // Calculate earned amounts based on days worked - use exact paid days
        const earnedBasic = Math.round((fullBasic / totalCalendarDays) * emp.total_paid_days);
        const earnedHra = Math.round((fullHra / totalCalendarDays) * emp.total_paid_days);
        const earnedTa = Math.round((fullTa / totalCalendarDays) * emp.total_paid_days);
        const earnedCea = Math.round((fullCea / totalCalendarDays) * emp.total_paid_days);
        const earnedFi = Math.round((fullFi / totalCalendarDays) * emp.total_paid_days);
        const earnedGross = earnedBasic + earnedHra + earnedTa + earnedCea + earnedFi;
        
        // Employer incentive is FIXED, not pro-rated
        const employerIncentive = policy.employer_incentive || 0;
        
        // Store EARNED component amounts (not full monthly amounts)
        emp.basic_salary = earnedBasic;
        emp.hra = earnedHra;
        emp.travelling_allowance = earnedTa;
        emp.children_education_allowance = earnedCea;
        emp.fixed_incentive = earnedFi;
        
        // IMPORTANT: Set base_earned_salary = earned components + FIXED employer incentive
        emp.base_earned_salary = earnedGross + employerIncentive;

        // Employee Deductions (pro-rated based on days worked)
        if (policy.employee_pf_percentage) {
          emp.employee_pf = (earnedBasic * policy.employee_pf_percentage) / 100;
        } else if (policy.employee_pf_fixed) {
          emp.employee_pf = policy.employee_pf_fixed * daysRatio;
        }

        if (policy.employee_esi_percentage) {
          emp.employee_esi = (earnedGross * policy.employee_esi_percentage) / 100;
        } else if (policy.employee_esi_fixed) {
          emp.employee_esi = policy.employee_esi_fixed * daysRatio;
        }

        emp.labour_welfare_employee = (policy.labour_welfare_employee || 0) * daysRatio;
        emp.total_employee_deduction = emp.employee_pf + emp.employee_esi + emp.labour_welfare_employee;

        // Employer Contributions (pro-rated based on days worked)
        if (policy.employer_pf_percentage) {
          emp.employer_pf = (earnedBasic * policy.employer_pf_percentage) / 100;
        } else if (policy.employer_pf_fixed) {
          emp.employer_pf = policy.employer_pf_fixed * daysRatio;
        }

        if (policy.employer_esi_percentage) {
          emp.employer_esi = (earnedGross * policy.employer_esi_percentage) / 100;
        } else if (policy.employer_esi_fixed) {
          emp.employer_esi = policy.employer_esi_fixed * daysRatio;
        }

        emp.labour_welfare_employer = (policy.labour_welfare_employer || 0) * daysRatio;

        if (policy.ex_gratia_percentage) {
          emp.ex_gratia = (earnedBasic * policy.ex_gratia_percentage) / 100;
        } else if (policy.ex_gratia_fixed) {
          emp.ex_gratia = policy.ex_gratia_fixed * daysRatio;
        }

        // Employer incentive is FIXED, not pro-rated
        emp.employer_incentive = policy.employer_incentive || 0;
        emp.total_employer_contribution = emp.employer_pf + emp.employer_esi + emp.labour_welfare_employer + 
                                         emp.ex_gratia + emp.employer_incentive;

      } else {
        // No policy - use existing per day rate
        emp.per_day_rate = emp.per_day_rate || 0;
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

        // Calculate planned recovery amount (but don't update advance record yet)
        // Recovery only happens when salary is marked as "paid"
        if (adv.recovery_start_month && adv.recovery_start_month <= month) {
          const installmentAmt = adv.installment_amount || 0;
          if (adv.remaining_balance > 0 && installmentAmt > 0) {
            const thisMonthRecovery = Math.min(installmentAmt, adv.remaining_balance);
            advance_recovery += thisMonthRecovery;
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
      // Note: base_earned_salary already includes employer incentive (fixed)
      emp.total_credits = emp.base_earned_salary + bonus + incentive + emp.overtime_amount + reimbursement + allowances;
      
      // Gross Salary = earned salary components (includes employer incentive)
      emp.gross_salary = emp.base_earned_salary;
      
      // Total Deductions = attendance deductions + statutory deductions + recoveries
      emp.total_deductions = emp.late_penalty + emp.early_checkout_penalty + emp.absent_deduction + 
                            emp.unpaid_leave_deduction + emp.total_employee_deduction + 
                            advance_recovery + other_deductions;
      
      // Cash in Hand = Net Salary = Gross - Total Employee Deductions
      emp.cash_in_hand = emp.gross_salary - emp.total_employee_deduction;
      emp.net_salary = emp.total_credits - emp.total_deductions;
      
      // CTC = Gross + Employer Contributions
      emp.ctc_monthly = emp.gross_salary + emp.total_employer_contribution;
      emp.ctc_annual = emp.ctc_monthly * 12;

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