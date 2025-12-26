import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { date, user_email, month } = await req.json();

    // Determine date range
    let startDate, endDate;
    if (month) {
      const [year, monthNum] = month.split('-');
      startDate = `${year}-${monthNum}-01`;
      const lastDay = new Date(year, monthNum, 0).getDate();
      endDate = `${year}-${monthNum}-${lastDay}`;
    } else if (date) {
      startDate = endDate = date;
    } else {
      return Response.json({ error: 'Date or month required' }, { status: 400 });
    }

    // Fetch attendance records
    const attendanceFilter = {
      date: { $gte: startDate, $lte: endDate }
    };
    if (user_email) {
      attendanceFilter.user_email = user_email;
    }
    const attendanceRecords = await base44.asServiceRole.entities.Attendance.filter(attendanceFilter);

    // Fetch approved leaves
    const leaveFilter = {
      status: 'approved',
      start_date: { $lte: endDate },
      end_date: { $gte: startDate }
    };
    if (user_email) {
      leaveFilter.user_email = user_email;
    }
    const approvedLeaves = await base44.asServiceRole.entities.LeaveRequest.filter(leaveFilter);

    // Fetch salary policies
    const policyFilter = user_email ? { user_email } : {};
    const salaryPolicies = await base44.asServiceRole.entities.SalaryPolicy.filter(policyFilter);
    const policyMap = {};
    salaryPolicies.forEach(p => {
      policyMap[p.user_email] = p;
    });

    // Fetch leave types for paid/unpaid determination
    const leaveTypes = await base44.asServiceRole.entities.LeaveType.list();
    const leaveTypeMap = {};
    leaveTypes.forEach(lt => {
      leaveTypeMap[lt.id] = lt;
    });

    // Process each date in range
    const workDaysToSync = [];
    let currentDate = new Date(startDate);
    const endDateObj = new Date(endDate);

    while (currentDate <= endDateObj) {
      const dateStr = currentDate.toISOString().split('T')[0];
      
      // Get all users who have attendance or leave on this date
      const usersForDate = new Set();
      attendanceRecords.filter(a => a.date === dateStr).forEach(a => usersForDate.add(a.user_email));
      approvedLeaves.forEach(leave => {
        const leaveStart = new Date(leave.start_date);
        const leaveEnd = new Date(leave.end_date);
        if (currentDate >= leaveStart && currentDate <= leaveEnd) {
          usersForDate.add(leave.user_email);
        }
      });

      // For each user, create/update WorkDay
      for (const userEmail of usersForDate) {
        const attendance = attendanceRecords.find(a => a.date === dateStr && a.user_email === userEmail);
        const leave = approvedLeaves.find(l => {
          const leaveStart = new Date(l.start_date);
          const leaveEnd = new Date(l.end_date);
          return l.user_email === userEmail && currentDate >= leaveStart && currentDate <= leaveEnd;
        });

        const policy = policyMap[userEmail];
        
        // Calculate per day rate based on salary type
        let perDayRate = 0;
        if (policy) {
          if (policy.salary_type === 'fixed_monthly' && policy.monthly_salary) {
            perDayRate = policy.monthly_salary / 30; // Assume 30 days per month
          } else if (policy.salary_type === 'per_day' && policy.per_day_salary) {
            perDayRate = policy.per_day_salary;
          } else if (policy.salary_type === 'per_hour' && policy.per_hour_salary) {
            perDayRate = policy.per_hour_salary * 8; // Assume 8 hours per day
          } else {
            perDayRate = policy.per_day_salary || 0;
          }
        }

        let workDay = {
          user_email: userEmail,
          user_name: attendance?.user_name || leave?.user_name || userEmail,
          date: dateStr,
          attendance_status: 'not_marked',
          leave_status: 'none',
          work_hours: 0,
          late_minutes: 0,
          early_minutes: 0,
          is_paid_day: false,
          salary_unit_value: perDayRate,
          salary_earned: 0,
          salary_deducted: 0,
          final_payable: 0,
          source: 'system'
        };

        // Process attendance
        if (attendance) {
          workDay.attendance_id = attendance.id;
          workDay.source = 'attendance';
          
          if (attendance.status === 'present' || attendance.status === 'checked_out' || attendance.status === 'work_from_home') {
            workDay.attendance_status = 'present';
            workDay.work_hours = attendance.total_hours || 0;
            workDay.is_paid_day = true;
            
            if (attendance.is_late) {
              workDay.late_minutes = 15; // Default, can be calculated more accurately
            }
            if (attendance.is_early_checkout) {
              workDay.early_minutes = 30; // Default
            }
          } else if (attendance.status === 'absent') {
            workDay.attendance_status = 'absent';
            workDay.is_paid_day = false;
          } else if (attendance.status === 'half_day') {
            workDay.attendance_status = 'half_day';
            workDay.is_paid_day = true;
            workDay.work_hours = attendance.total_hours || 4;
          }
        }

        // Process leave (overrides attendance for paid calculation)
        if (leave) {
          workDay.leave_request_id = leave.id;
          workDay.leave_status = 'approved';
          workDay.leave_type_id = leave.leave_type_id;
          workDay.source = 'leave';
          
          const leaveType = leaveTypeMap[leave.leave_type_id];
          
          // Check policy-specific leave configuration first
          let isPaidLeave = leaveType?.is_paid !== false; // Default to paid
          if (policy) {
            const paidTypes = policy.paid_leave_types || [];
            const unpaidTypes = policy.unpaid_leave_types || [];
            
            if (unpaidTypes.includes(leave.leave_type_id)) {
              isPaidLeave = false;
            } else if (paidTypes.includes(leave.leave_type_id)) {
              isPaidLeave = true;
            }
          }
          
          workDay.is_paid_day = isPaidLeave;
          if (isPaidLeave) {
            workDay.attendance_status = 'present'; // Treat as present for salary
          }
        }

        // Calculate salary based on policy configuration
        if (workDay.is_paid_day && policy) {
          // For hourly salary type, calculate based on actual hours
          if (policy.salary_type === 'per_hour' && policy.per_hour_salary && workDay.work_hours > 0) {
            workDay.salary_earned = workDay.work_hours * policy.per_hour_salary;
          } 
          // For half-day threshold
          else if (policy.half_day_threshold_hours && workDay.work_hours > 0 && workDay.work_hours < policy.half_day_threshold_hours) {
            workDay.salary_earned = perDayRate * 0.5;
            workDay.attendance_status = 'half_day';
          }
          // For full day
          else if (workDay.attendance_status === 'half_day') {
            workDay.salary_earned = perDayRate * 0.5;
          } else {
            workDay.salary_earned = perDayRate;
          }
          
          // Apply late penalty if configured
          if (policy.late_penalty_enabled && workDay.late_minutes > 0) {
            workDay.salary_deducted += workDay.late_minutes * (policy.late_penalty_per_minute || 0);
          }
        } else if (workDay.is_paid_day) {
          // Fallback if no policy
          if (workDay.attendance_status === 'half_day') {
            workDay.salary_earned = perDayRate * 0.5;
          } else {
            workDay.salary_earned = perDayRate;
          }
        }
        
        workDay.final_payable = workDay.salary_earned - workDay.salary_deducted;

        workDaysToSync.push(workDay);
      }

      currentDate.setDate(currentDate.getDate() + 1);
    }

    // Upsert WorkDay records (check if exists, update or create)
    const results = {
      created: 0,
      updated: 0,
      errors: []
    };

    for (const wd of workDaysToSync) {
      try {
        const existing = await base44.asServiceRole.entities.WorkDay.filter({
          user_email: wd.user_email,
          date: wd.date
        });

        if (existing.length > 0) {
          // Don't update if locked
          if (!existing[0].locked) {
            await base44.asServiceRole.entities.WorkDay.update(existing[0].id, wd);
            results.updated++;
          }
        } else {
          await base44.asServiceRole.entities.WorkDay.create(wd);
          results.created++;
        }
      } catch (error) {
        results.errors.push({ record: wd, error: error.message });
      }
    }

    return Response.json({
      success: true,
      results,
      total_processed: workDaysToSync.length
    });

  } catch (error) {
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});