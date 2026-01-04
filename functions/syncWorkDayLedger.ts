import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { date, user_email, month } = await req.json();
    
    // Fetch attendance settings for week-off and holiday info
    const attendanceSettings = await base44.asServiceRole.entities.AttendanceSettings.list();
    const settings = attendanceSettings[0] || { week_off_days: [1], holidays: [] }; // Monday only

    // Determine date range
    let startDate, endDate, totalCalendarDays;
    if (month) {
      const [year, monthNum] = month.split('-');
      startDate = `${year}-${monthNum}-01`;
      const lastDay = new Date(year, monthNum, 0).getDate();
      totalCalendarDays = lastDay;
      endDate = `${year}-${monthNum}-${lastDay}`;
    } else if (date) {
      startDate = endDate = date;
      // For single date, get the month's total days
      const d = new Date(date);
      totalCalendarDays = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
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
      const dayOfWeek = currentDate.getDay();
      const isWeekOff = settings.week_off_days?.includes(dayOfWeek);
      const isHoliday = settings.holidays?.some(h => h.date === dateStr);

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

      // For weekoffs and holidays, add ALL users with salary policies
      if (isWeekOff || isHoliday) {
        salaryPolicies.forEach(policy => {
          usersForDate.add(policy.user_email);
        });
      }

      // For regular working days, ensure all users with policies are included
      // even if they don't have attendance marked yet
      if (!isWeekOff && !isHoliday) {
        salaryPolicies.forEach(policy => {
          usersForDate.add(policy.user_email);
        });
      }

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
        let perHourRate = 0;
        if (policy) {
          if (policy.salary_type === 'fixed_monthly' && policy.monthly_salary) {
            perDayRate = policy.monthly_salary / totalCalendarDays; // Use actual calendar days
            perHourRate = perDayRate / 8;
          } else if (policy.salary_type === 'per_day' && policy.per_day_salary) {
            perDayRate = policy.per_day_salary;
            perHourRate = perDayRate / 8;
          } else if (policy.salary_type === 'per_hour' && policy.per_hour_salary) {
            perHourRate = policy.per_hour_salary;
            perDayRate = perHourRate * 8; // Assume 8 hours per day
          } else {
            perDayRate = policy.per_day_salary || 0;
            perHourRate = perDayRate / 8;
          }
        }
        
        // Week-off and holiday flags are already calculated above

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

        // Handle week-off and holidays
        if (isWeekOff) {
          if (!attendance) {
            // Check if weekoff record already exists to prevent duplicates
            const existingWeekoff = await base44.asServiceRole.entities.Attendance.filter({
              user_email: userEmail,
              date: dateStr,
              status: 'weekoff'
            });
            
            if (existingWeekoff.length === 0) {
              // Auto-create weekoff attendance record only if it doesn't exist
              try {
                await base44.asServiceRole.entities.Attendance.create({
                  user_email: userEmail,
                  user_name: policy?.user_name || userEmail.split('@')[0],
                  date: dateStr,
                  status: 'weekoff',
                  notes: 'Auto-marked weekoff'
                });
              } catch (e) {
                // Ignore if record was created by another concurrent process
              }
            }
          }
          
          workDay.is_paid_day = true; // Weekoffs are ALWAYS paid
          workDay.attendance_status = 'weekoff';
          workDay.notes = leave ? 'Week-off (during leave period)' : 'Week-off';
          workDay.salary_earned = perDayRate;
        } else if (isHoliday) {
          if (!attendance) {
            // Check if holiday record already exists to prevent duplicates
            const existingHoliday = await base44.asServiceRole.entities.Attendance.filter({
              user_email: userEmail,
              date: dateStr,
              status: 'holiday'
            });
            
            if (existingHoliday.length === 0) {
              // Auto-create holiday attendance record only if it doesn't exist
              try {
                await base44.asServiceRole.entities.Attendance.create({
                  user_email: userEmail,
                  user_name: policy?.user_name || userEmail.split('@')[0],
                  date: dateStr,
                  status: 'holiday',
                  notes: settings.holidays.find(h => h.date === dateStr)?.name || 'Auto-marked holiday'
                });
              } catch (e) {
                // Ignore if record was created by another concurrent process
              }
            }
          }
          
          workDay.is_paid_day = true; // Holidays are ALWAYS paid
          workDay.attendance_status = 'holiday';
          workDay.notes = settings.holidays.find(h => h.date === dateStr)?.name || (leave ? 'Holiday (during leave period)' : 'Holiday');
          workDay.salary_earned = perDayRate;
        }
        // Process attendance
        else if (attendance) {
          workDay.attendance_id = attendance.id;
          workDay.source = 'attendance';

          // Recalculate is_late flag if attendance has check_in_time
          if (attendance.check_in_time) {
            const workStartTime = settings.work_start_time || '10:00';
            const lateThresholdMinutes = settings.late_threshold_minutes || 1;

            // Parse check-in time (handle both ISO and time string formats)
            let checkInDate;
            if (attendance.check_in_time.includes('T') || attendance.check_in_time.includes('Z')) {
              checkInDate = new Date(attendance.check_in_time);
            } else {
              // It's a time string like '10:34:02'
              const [hours, minutes] = attendance.check_in_time.split(':');
              checkInDate = new Date(dateStr);
              checkInDate.setHours(parseInt(hours), parseInt(minutes), 0, 0);
            }

            // Create work start time
            const [startHours, startMinutes] = workStartTime.split(':');
            const workStartDate = new Date(dateStr);
            workStartDate.setHours(parseInt(startHours), parseInt(startMinutes), 0, 0);

            // Add late threshold
            const lateThresholdDate = new Date(workStartDate.getTime() + lateThresholdMinutes * 60 * 1000);

            // Check if late
            const isLate = checkInDate > lateThresholdDate;

            // Update attendance record if is_late flag doesn't match
            if (attendance.is_late !== isLate) {
              await base44.asServiceRole.entities.Attendance.update(attendance.id, { is_late: isLate });
              attendance.is_late = isLate; // Update local copy
            }
          }

          if (attendance.status === 'present' || attendance.status === 'checked_out' || attendance.status === 'work_from_home') {
            workDay.attendance_status = 'present';
            workDay.work_hours = attendance.total_hours || 0;
            workDay.is_paid_day = true;

            // Calculate late minutes with grace period (only for present employees)
            if (attendance.is_late && (attendance.status === 'present' || attendance.status === 'checked_out' || attendance.status === 'work_from_home')) {
              const gracePeriod = policy?.late_grace_minutes || 10;
              // Simplified - in real scenario, calculate from check-in time
              workDay.late_minutes = Math.max(0, 15 - gracePeriod);
            }
            if (attendance.is_early_checkout) {
              workDay.early_minutes = 30; // Default
            }
          } else if (attendance.status === 'absent') {
            workDay.attendance_status = 'absent';
            workDay.is_paid_day = false;
          } else if (attendance.status === 'weekoff') {
            workDay.attendance_status = 'weekoff';
            workDay.is_paid_day = true; // Weekoffs are ALWAYS paid
            workDay.salary_earned = perDayRate;
          } else if (attendance.status === 'half_day') {
            workDay.attendance_status = 'half_day';
            workDay.is_paid_day = true;
            workDay.work_hours = attendance.total_hours || 4;
          } else if (attendance.status === 'holiday') {
            workDay.attendance_status = 'holiday';
            workDay.is_paid_day = true;
            workDay.work_hours = 0;
            workDay.salary_earned = perDayRate;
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
          // Calculate regular salary
          if (policy.salary_type === 'per_hour' && policy.per_hour_salary && workDay.work_hours > 0) {
            // For hourly workers, calculate based on actual hours
            const regularHours = Math.min(workDay.work_hours, policy.overtime_threshold_hours || 8);
            workDay.salary_earned = regularHours * policy.per_hour_salary;
            
            // Calculate overtime if enabled
            if (policy.overtime_enabled && workDay.work_hours > (policy.overtime_threshold_hours || 8)) {
              const overtimeHours = workDay.work_hours - (policy.overtime_threshold_hours || 8);
              const overtimeRate = policy.per_hour_salary * (policy.overtime_rate_multiplier || 1.5);
              workDay.salary_earned += overtimeHours * overtimeRate;
              workDay.notes = (workDay.notes || '') + ` | OT: ${overtimeHours}h`;
            }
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
            
            // For per-day workers, calculate overtime as extra days
            if (policy.overtime_enabled && workDay.work_hours > (policy.overtime_threshold_hours || 8)) {
              const overtimeHours = workDay.work_hours - (policy.overtime_threshold_hours || 8);
              const overtimeRate = perHourRate * (policy.overtime_rate_multiplier || 1.5);
              workDay.salary_earned += overtimeHours * overtimeRate;
              workDay.notes = (workDay.notes || '') + ` | OT: ${overtimeHours}h`;
            }
          }
          
          // Apply late penalty if configured (with grace period)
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

    // Fetch all existing WorkDay records for the date range at once
    const existingWorkDays = await base44.asServiceRole.entities.WorkDay.filter({
      date: { $gte: startDate, $lte: endDate }
    });

    // Build a map for quick lookup: key = user_email + date
    const existingMap = {};
    existingWorkDays.forEach(wd => {
      existingMap[`${wd.user_email}_${wd.date}`] = wd;
    });

    // Build a map of synced work days
    const syncedMap = {};
    workDaysToSync.forEach(wd => {
      syncedMap[`${wd.user_email}_${wd.date}`] = true;
    });

    // Separate into creates, updates, and deletes
    const toCreate = [];
    const toUpdate = [];
    const toDelete = [];

    workDaysToSync.forEach(wd => {
      const key = `${wd.user_email}_${wd.date}`;
      const existing = existingMap[key];

      if (existing) {
        // Don't update if locked
        if (!existing.locked) {
          toUpdate.push({ id: existing.id, data: wd });
        }
      } else {
        toCreate.push(wd);
      }
    });

    // Find WorkDay records that no longer have attendance/leave data and should be deleted
    existingWorkDays.forEach(existing => {
      const key = `${existing.user_email}_${existing.date}`;
      if (!syncedMap[key] && !existing.locked) {
        toDelete.push(existing.id);
      }
    });

    const results = {
      created: 0,
      updated: 0,
      deleted: 0,
      errors: []
    };

    // Batch delete (remove WorkDays with no attendance/leave data)
    if (toDelete.length > 0) {
      const deleteChunkSize = 10;
      for (let i = 0; i < toDelete.length; i += deleteChunkSize) {
        const chunk = toDelete.slice(i, i + deleteChunkSize);
        try {
          await Promise.all(chunk.map(id => 
            base44.asServiceRole.entities.WorkDay.delete(id)
          ));
          results.deleted += chunk.length;
        } catch (error) {
          results.errors.push({ operation: 'delete', chunk: i, error: error.message });
        }
      }
    }

    // Batch create
    if (toCreate.length > 0) {
      try {
        await base44.asServiceRole.entities.WorkDay.bulkCreate(toCreate);
        results.created = toCreate.length;
      } catch (error) {
        results.errors.push({ operation: 'bulk_create', error: error.message });
      }
    }

    // Batch update (in chunks of 10 to avoid rate limits)
    const updateChunkSize = 10;
    for (let i = 0; i < toUpdate.length; i += updateChunkSize) {
      const chunk = toUpdate.slice(i, i + updateChunkSize);
      try {
        await Promise.all(chunk.map(({ id, data }) => 
          base44.asServiceRole.entities.WorkDay.update(id, data)
        ));
        results.updated += chunk.length;
      } catch (error) {
        results.errors.push({ chunk: i, error: error.message });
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