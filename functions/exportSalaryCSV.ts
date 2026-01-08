import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
    try {
        const base44 = createClientFromRequest(req);
        const user = await base44.auth.me();

        if (!user || user.role !== 'admin') {
            return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
        }

        const { month, filters } = await req.json();

        if (!month) {
            return Response.json({ error: 'Month is required' }, { status: 400 });
        }

        // Fetch data
        const [year, monthNum] = month.split('-');
        const totalDays = new Date(parseInt(year), parseInt(monthNum), 0).getDate();
        
        const salaries = await base44.asServiceRole.entities.SalaryRecord.filter({ month }, '-employee_name');
        const allPolicies = await base44.asServiceRole.entities.SalaryPolicy.list();
        const allAdjustments = await base44.asServiceRole.entities.SalaryAdjustment.filter({ 
            month,
            status: 'approved'
        });
        const attendanceRecords = await base44.asServiceRole.entities.Attendance.filter({
            date: { $gte: `${month}-01`, $lte: `${month}-${String(totalDays).padStart(2, '0')}` }
        });
        const allUsers = await base44.asServiceRole.entities.User.list();
        const allDepartments = await base44.asServiceRole.entities.Department.list();

        // Filter salaries
        let filteredSalaries = salaries;
        if (filters?.search) {
            filteredSalaries = filteredSalaries.filter(s => 
                s.employee_name?.toLowerCase().includes(filters.search.toLowerCase()) ||
                s.employee_email?.toLowerCase().includes(filters.search.toLowerCase())
            );
        }
        if (filters?.status && filters.status !== 'all') {
            filteredSalaries = filteredSalaries.filter(s => s.status === filters.status);
        }

        // Calculate salary for each employee
        const csvRows = [];
        const isDecember2025 = month === '2025-12';

        // Initialize totals
        const totals = {
            present: 0, weekoff: 0, paidLeave: 0, unpaidAbsent: 0, paidDays: 0,
            earnedBasic: 0, earnedDa: 0, earnedHra: 0, earnedTa: 0, earnedCea: 0, earnedFi: 0,
            grossSalary: 0, salaryAdvanced: 0, performanceAllowance: 0,
            empESI: 0, empPF: 0, lwfEmployee: 0, totalDeductions: 0,
            netSalary: 0,
            gratuity: 0, employerESI: 0, employerPF: 0, lwfEmployer: 0,
            employeeContribution: 0, ctc1: 0, ctcFinal: 0
        };

        for (const salary of filteredSalaries) {
            const policy = allPolicies.find(p => p.user_email === salary.employee_email && p.is_active);
            if (!policy) continue;

            // Construct policy identifier
            const salaryPolicyName = `${policy.salary_type.replace(/_/g, ' ').toUpperCase()} - ₹${policy.basic_salary}`;

            // Validation: Ensure policy name doesn't contain email
            if (salaryPolicyName.includes('@')) {
                console.error('Invalid Salary Policy value detected:', salaryPolicyName);
                throw new Error('Invalid Salary Policy value in CSV export');
            }

            const empAttendance = attendanceRecords.filter(a => a.user_email === salary.employee_email);
            const employeeData = allUsers.find(u => u.email === salary.employee_email);
            
            // Get department name instead of ID
            const departmentName = employeeData?.department_id 
                ? (allDepartments.find(d => d.id === employeeData.department_id)?.name || '')
                : '';
            
            // Get designation from user profile
            const designation = employeeData?.designation || employeeData?.job_title || '';
            
            // Count attendance
            const present = empAttendance.filter(a => ['present', 'checked_out', 'work_from_home'].includes(a.status)).length;
            const absent = empAttendance.filter(a => a.status === 'absent').length;
            const halfDay = empAttendance.filter(a => a.status === 'half_day').length;
            const paidLeave = empAttendance.filter(a => ['leave', 'sick_leave', 'casual_leave'].includes(a.status)).length;
            const weekoff = empAttendance.filter(a => a.status === 'weekoff').length;
            const holiday = empAttendance.filter(a => a.status === 'holiday').length;
            
            const paidAbsent = isDecember2025 ? 0 : Math.min(absent, 1);
            const unpaidAbsent = isDecember2025 ? absent : Math.max(0, absent - 1);
            const paidDays = present + weekoff + holiday + paidLeave + paidAbsent + (halfDay * 0.5);
            
            // Calculate earnings (pro-rated)
            const basicPerDay = (policy.basic_salary || 0) / totalDays;
            const hraPerDay = (policy.hra || 0) / totalDays;
            const daPerDay = (policy.da || 0) / totalDays;
            const taPerDay = (policy.travelling_allowance || 0) / totalDays;
            const ceaPerDay = (policy.children_education_allowance || 0) / totalDays;
            const fiPerDay = (policy.fixed_incentive || 0) / totalDays;
            
            const earnedBasic = Math.round(basicPerDay * paidDays);
            const earnedHra = Math.round(hraPerDay * paidDays);
            const earnedDa = Math.round(daPerDay * paidDays);
            const earnedTa = Math.round(taPerDay * paidDays);
            const earnedCea = Math.round(ceaPerDay * paidDays);
            const earnedFi = Math.round(fiPerDay * paidDays);
            
            const grossSalary = earnedBasic + earnedHra + earnedDa + earnedTa + earnedCea + earnedFi;

            // Policy Gross (Fixed - from salary policy)
            const policyGross = (policy.basic_salary || 0) + (policy.hra || 0) + (policy.da || 0) + 
                                (policy.travelling_allowance || 0) + (policy.children_education_allowance || 0) + 
                                (policy.fixed_incentive || 0);

            // Adjustments
            const employeeAdjustments = allAdjustments.filter(adj => adj.employee_email === salary.employee_email && adj.status === 'approved');

            // Performance Allowance (Addition) = ALL addition-type adjustments
            const performanceAllowance = employeeAdjustments
                .filter(a => 
                    ['bonus', 'incentive', 'reimbursement', 'allowance', 'other'].includes(a.adjustment_type) &&
                    (a.amount || 0) > 0
                )
                .reduce((s, a) => s + (a.amount || 0), 0);

            // Salary Advanced (Minus) = ALL deduction-type adjustments
            const salaryAdvanced = employeeAdjustments
                .filter(a => 
                    a.adjustment_type === 'advance_deduction' ||
                    a.adjustment_type === 'penalty' ||
                    (a.adjustment_type === 'other' && (a.amount || 0) < 0)
                )
                .reduce((s, a) => s + Math.abs(a.amount || 0), 0);

            const adjustmentTotal = employeeAdjustments.reduce((total, adj) => {
                if (['bonus', 'incentive', 'reimbursement', 'allowance', 'other'].includes(adj.adjustment_type) && (adj.amount || 0) > 0) {
                    return total + (adj.amount || 0);
                } else {
                    return total - Math.abs(adj.amount || 0);
                }
            }, 0);

            // Employee deductions
            const empPF = policy.employee_pf_percentage > 0
                ? Math.round(earnedBasic * policy.employee_pf_percentage / 100)
                : (policy.employee_pf_fixed || 0) * (paidDays / totalDays);
            const empESI = policy.employee_esi_percentage > 0
                ? Math.round(grossSalary * policy.employee_esi_percentage / 100)
                : (policy.employee_esi_fixed || 0) * (paidDays / totalDays);
            const lwfEmployee = (policy.labour_welfare_employee || 0) * (paidDays / totalDays);

            const latePenalty = 0; // Calculated separately if needed
            // Absent Deduction: Display-only (audit purpose) - absence already handled via paidDays proration
            const absentDeduction = unpaidAbsent > 0 ? Math.round(policyGross - grossSalary) : 0;
            const advanceRecovery = salary.advance_recovery || 0;
            const otherDeductions = salary.other_deductions || 0;

            // Total Deductions (absence already deducted via paidDays proration, NOT included here)
            const totalDeductions = empPF + empESI + lwfEmployee + latePenalty + salaryAdvanced + advanceRecovery + otherDeductions;

            // Net Salary = Earned Gross + Adjustments - Total Deductions (SINGLE SOURCE OF TRUTH)
            const netSalary = grossSalary + adjustmentTotal - totalDeductions;

            // Employer contributions for CTC-1 (based on policy gross, not earned)
            const employerPF = (policy.employer_pf_percentage > 0) 
                ? Math.round(policyGross * (policy.employer_pf_percentage / 100))
                : (policy.employer_pf_fixed || 0);

            const employerESI = (policy.employer_esi_percentage > 0)
                ? Math.round(policyGross * (policy.employer_esi_percentage / 100))
                : (policy.employer_esi_fixed || 0);

            const lwfEmployer = policy.labour_welfare_employer || 0;

            const gratuity = (policy.ex_gratia_percentage > 0)
                ? Math.round((policy.basic_salary || 0) * (policy.ex_gratia_percentage / 100))
                : (policy.ex_gratia_fixed || 0);

            const employerIncentive = policy.employer_incentive || 0;

            const employeeContribution = employerPF + employerESI + lwfEmployer + gratuity + employerIncentive;

            // CTC-1: Policy-based only (constant, no attendance influence)
            const ctc1 = policyGross + employerPF + employerESI + lwfEmployer + gratuity + employerIncentive;

            // CTC Final: CTC-1 + Performance Allowance (additions only)
            const ctcFinal = ctc1 + performanceAllowance;

            // Add to totals
            totals.present += present;
            totals.weekoff += weekoff;
            totals.paidLeave += paidLeave;
            totals.unpaidAbsent += unpaidAbsent;
            totals.paidDays += paidDays;
            totals.earnedBasic += earnedBasic;
            totals.earnedDa += earnedDa;
            totals.earnedHra += earnedHra;
            totals.earnedTa += earnedTa;
            totals.earnedCea += earnedCea;
            totals.earnedFi += earnedFi;
            totals.grossSalary += grossSalary;
            totals.salaryAdvanced += salaryAdvanced;
            totals.performanceAllowance += performanceAllowance;
            totals.empESI += empESI;
            totals.empPF += empPF;
            totals.lwfEmployee += lwfEmployee;
            totals.totalDeductions += totalDeductions;
            totals.netSalary += netSalary;
            totals.gratuity += gratuity;
            totals.employerESI += employerESI;
            totals.employerPF += employerPF;
            totals.lwfEmployer += lwfEmployer;
            totals.employeeContribution += employeeContribution;
            totals.ctc1 += ctc1;
            totals.ctcFinal += ctcFinal;

            // CTC based on Net Salary
            const ctcBasedOnNetSalary = netSalary + employeeContribution;

            csvRows.push({
                'Name': salary.employee_name || '',
                'Designation': designation,
                'Department': departmentName,
                'DOJ': employeeData?.created_date ? employeeData.created_date.split('T')[0] : '',
                'Total Working Days': totalDays,
                'Present': present,
                'Weekoff days': weekoff,
                'Leave Days': paidLeave,
                'Absent': unpaidAbsent,
                'Paid Days': Math.round(paidDays * 10) / 10,
                'Policy Gross': Math.round(policyGross),
                'Absent Deduction': Math.round(absentDeduction),
                'Basic': Math.round(earnedBasic),
                'DA': Math.round(earnedDa),
                'HRA': Math.round(earnedHra),
                'TA': Math.round(earnedTa),
                'CEA': Math.round(earnedCea),
                'FI': Math.round(earnedFi),
                'Gross Salary': Math.round(grossSalary),
                'Salary Advanced (Minus)': Math.round(salaryAdvanced),
                'Performance Allowance (Addition)': Math.round(performanceAllowance),
                'ESI': Math.round(empESI),
                'PF': Math.round(empPF),
                'Labour Welfare Fund': Math.round(lwfEmployee),
                'Employee Total Deduction': Math.round(totalDeductions),
                'Net Salary In hand': Math.round(netSalary),
                'Gratuity': Math.round(gratuity),
                'ESI.1': Math.round(employerESI),
                'PF.1': Math.round(employerPF),
                'LWF': Math.round(lwfEmployer),
                'Total Employer Contribution': Math.round(employeeContribution),
                'CTC (based on NetSalary)': Math.round(ctcBasedOnNetSalary),
                'Employer Contribution (CTC)': Math.round(employeeContribution),
                'CTC1': Math.round(ctc1),
                'CTC Final': Math.round(ctcFinal)
            });
            }

            // Add TOTAL row
            // Total CTC based on Net Salary
            const totalCtcBasedOnNetSalary = totals.netSalary + totals.employeeContribution;

            csvRows.push({
            'Name': 'TOTAL',
            'Designation': '',
            'Department': '',
            'DOJ': '',
            'Total Working Days': '',
            'Present': totals.present,
            'Weekoff days': totals.weekoff,
            'Leave Days': totals.paidLeave,
            'Absent': totals.unpaidAbsent,
            'Paid Days': Math.round(totals.paidDays * 10) / 10,
            'Policy Gross': '',
            'Absent Deduction': '',
            'Basic': Math.round(totals.earnedBasic),
            'DA': Math.round(totals.earnedDa),
            'HRA': Math.round(totals.earnedHra),
            'TA': Math.round(totals.earnedTa),
            'CEA': Math.round(totals.earnedCea),
            'FI': Math.round(totals.earnedFi),
            'Gross Salary': Math.round(totals.grossSalary),
            'Salary Advanced (Minus)': Math.round(totals.salaryAdvanced),
            'Performance Allowance (Addition)': Math.round(totals.performanceAllowance),
            'ESI': Math.round(totals.empESI),
            'PF': Math.round(totals.empPF),
            'Labour Welfare Fund': Math.round(totals.lwfEmployee),
            'Employee Total Deduction': Math.round(totals.totalDeductions),
            'Net Salary In hand': Math.round(totals.netSalary),
            'Gratuity': Math.round(totals.gratuity),
            'ESI.1': Math.round(totals.employerESI),
            'PF.1': Math.round(totals.employerPF),
            'LWF': Math.round(totals.lwfEmployer),
            'Total Employer Contribution': Math.round(totals.employeeContribution),
            'CTC (based on NetSalary)': Math.round(totalCtcBasedOnNetSalary),
            'Employer Contribution (CTC)': Math.round(totals.employeeContribution),
            'CTC1': Math.round(totals.ctc1),
            'CTC Final': Math.round(totals.ctcFinal)
            });

            // Generate CSV
            const headers = [
            'Name', 'Designation', 'Department', 'DOJ', 'Total Working Days', 'Present', 'Weekoff days', 'Leave Days', 'Absent', 'Paid Days',
            'Policy Gross', 'Absent Deduction',
            'Basic', 'DA', 'HRA', 'TA', 'CEA', 'FI', 'Gross Salary', 'Salary Advanced (Minus)', 'Performance Allowance (Addition)',
            'ESI', 'PF', 'Labour Welfare Fund', 'Employee Total Deduction', 'Net Salary In hand',
            'Gratuity', 'ESI.1', 'PF.1', 'LWF', 'Total Employer Contribution', 'CTC (based on NetSalary)', 'Employer Contribution (CTC)', 'CTC1', 'CTC Final'
            ];

        const escapeCSV = (value) => {
            if (value === null || value === undefined) return '';
            const str = String(value);
            if (str.includes(',') || str.includes('"') || str.includes('\n')) {
                return `"${str.replace(/"/g, '""')}"`;
            }
            return str;
        };

        const csvContent = [
            headers.join(','),
            ...csvRows.map(row => headers.map(h => escapeCSV(row[h])).join(','))
        ].join('\n');

        return new Response(csvContent, {
            status: 200,
            headers: {
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': `attachment; filename=salary-report-${month}.csv`
            }
        });

    } catch (error) {
        console.error('CSV export failed:', error);
        return Response.json({ 
            error: `Export failed: ${error.message}` 
        }, { status: 500 });
    }
});