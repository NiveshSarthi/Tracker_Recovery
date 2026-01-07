import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
    try {
        const base44 = createClientFromRequest(req);
        const user = await base44.auth.me();

        if (!user || user.role !== 'admin') {
            return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
        }

        const body = await req.json();
        const fileContent = body.fileContent;
        const month = body.month;

        if (!fileContent) {
            return Response.json({ error: 'CSV file content is required' }, { status: 400 });
        }
        
        if (!month) {
            return Response.json({ error: 'Month is required' }, { status: 400 });
        }

        // Validate month format
        if (!/^\d{4}-\d{2}$/.test(month)) {
            return Response.json({ error: 'Invalid month format. Use YYYY-MM' }, { status: 400 });
        }

        // Use the file content directly
        const text = fileContent;
        const lines = text.split(/\r?\n/).filter(line => line.trim());
        
        if (lines.length < 2) {
            return Response.json({ error: 'CSV file is empty or invalid. Please download the template and try again.' }, { status: 400 });
        }

        // Parse CSV properly handling quoted fields
        function parseCSVLine(line) {
            const result = [];
            let current = '';
            let inQuotes = false;
            
            for (let i = 0; i < line.length; i++) {
                const char = line[i];
                
                if (char === '"') {
                    inQuotes = !inQuotes;
                } else if (char === ',' && !inQuotes) {
                    result.push(current.trim());
                    current = '';
                } else {
                    current += char;
                }
            }
            result.push(current.trim());
            return result;
        }

        // Parse CSV headers
        const headers = parseCSVLine(lines[0]);
        
        // Validate headers - must have "Employee Name" column
        if (!headers.includes('Employee Name')) {
            return Response.json({ 
                error: 'Invalid CSV format. Missing "Employee Name" column. Please use the provided template.' 
            }, { status: 400 });
        }
        
        // Parse CSV data rows
        const json = [];
        for (let i = 1; i < lines.length; i++) {
            const values = parseCSVLine(lines[i]);
            const row = {};
            headers.forEach((header, index) => {
                row[header] = values[index] || '';
            });
            if (row['Employee Name']) { // Only add rows with employee names
                json.push(row);
            }
        }

        if (json.length === 0) {
            return Response.json({ 
                error: 'No valid employee data found in CSV. Please check the file and try again.' 
            }, { status: 400 });
        }

        // Fetch all users AND accepted invitations to map names to emails
        const users = await base44.asServiceRole.entities.User.list();
        const invitations = await base44.asServiceRole.entities.UserInvitation.filter({ status: 'accepted' });
        
        // Merge users and invitations
        const allMembers = [
            ...users,
            ...invitations
                .filter(inv => !users.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
                .map(inv => ({
                    email: inv.email,
                    full_name: inv.full_name || inv.email?.split('@')[0],
                    department_id: inv.department_id,
                    role_id: null
                }))
        ];
        
        const userEmailMap = new Map(allMembers.map(u => [u.full_name?.toLowerCase()?.trim(), u.email]));
        const userDataMap = new Map(allMembers.map(u => [u.email, u]));

        const processingResults = [];
        let successCount = 0;
        let errorCount = 0;
        let skippedCount = 0;

        // Collect all records first to avoid rate limits
        const recordsToCreate = [];

        for (const row of json) {
            const employeeName = row['Employee Name'];
            if (!employeeName || !employeeName.trim()) continue;

            const employeeEmail = userEmailMap.get(employeeName?.toLowerCase()?.trim());

            if (!employeeEmail) {
                processingResults.push({ 
                    success: false, 
                    employeeName, 
                    error: 'Employee not found in system' 
                });
                errorCount++;
                continue;
            }

            const userData = userDataMap.get(employeeEmail);

            // Process each day (columns 1-31)
            for (let day = 1; day <= 31; day++) {
                const attendanceChar = row[String(day)];
                if (!attendanceChar || String(attendanceChar).trim() === '' || String(attendanceChar).trim() === '-') {
                    continue;
                }

                let status = 'present';
                let isLate = false;
                let notes = '';

                switch (String(attendanceChar).toUpperCase().trim()) {
                    case 'P':
                        status = 'present';
                        break;
                    case 'A':
                        status = 'absent';
                        break;
                    case 'W':
                        status = 'weekoff';
                        break;
                    case 'L':
                        status = 'present';
                        isLate = true;
                        notes = 'Late (bulk upload)';
                        break;
                    case 'H':
                    case 'HD':
                        status = 'half_day';
                        notes = 'Half day (bulk upload)';
                        break;
                    default:
                        processingResults.push({ 
                            success: false, 
                            employeeName, 
                            date: `${month}-${day}`, 
                            error: `Invalid code: ${attendanceChar}` 
                        });
                        errorCount++;
                        continue;
                }

                // Construct full date
                const attendanceDate = `${month}-${String(day).padStart(2, '0')}`;
                
                // Validate date exists in the month
                try {
                    const testDate = new Date(attendanceDate);
                    if (isNaN(testDate.getTime()) || testDate.getMonth() + 1 !== parseInt(month.split('-')[1])) {
                        continue; // Skip invalid dates like Feb 30
                    }
                } catch {
                    continue;
                }

                recordsToCreate.push({
                    employeeName,
                    employeeEmail,
                    userData,
                    attendanceDate,
                    status,
                    isLate,
                    notes
                });
            }
        }

        // Batch check existing records
        const existingRecords = await base44.asServiceRole.entities.Attendance.filter({
            date: { $gte: `${month}-01`, $lte: `${month}-31` }
        });
        
        const existingSet = new Set(
            existingRecords.map(r => `${r.user_email}|${r.date}`)
        );

        // Create records using bulkCreate
        const recordsToInsert = recordsToCreate
            .filter(r => !existingSet.has(`${r.employeeEmail}|${r.attendanceDate}`))
            .map(r => ({
                user_email: r.employeeEmail,
                user_name: r.userData.full_name,
                department_id: r.userData.department_id,
                role_id: r.userData.role_id,
                date: r.attendanceDate,
                status: r.status,
                source: 'bulk_upload',
                marked_by: user.email,
                is_late: r.isLate,
                notes: r.notes || null,
            }));

        skippedCount = recordsToCreate.length - recordsToInsert.length;

        if (recordsToInsert.length > 0) {
            try {
                await base44.asServiceRole.entities.Attendance.bulkCreate(recordsToInsert);
                successCount = recordsToInsert.length;
            } catch (error) {
                console.error('Bulk create failed:', error);
                processingResults.push({ 
                    success: false, 
                    error: `Bulk create failed: ${error.message}` 
                });
                errorCount = recordsToInsert.length;
            }
        }

        // Trigger salary recalculation for the month
        try {
            await base44.functions.invoke('syncWorkDayLedger', { month: month });
            await base44.functions.invoke('calculateMonthlySalary', { month: month });
        } catch (error) {
            console.error('Salary calculation error:', error);
        }

        return Response.json({ 
            success: true,
            message: `Bulk upload complete. ${successCount} records created${skippedCount > 0 ? `, ${skippedCount} skipped (already exist)` : ''}.`,
            successCount,
            skippedCount,
            errorCount,
            errors: processingResults.filter(r => !r.success)
        });

    } catch (error) {
        console.error('Bulk attendance upload failed:', error);
        return Response.json({ 
            error: `Upload failed: ${error.message}. Please check your CSV file format.` 
        }, { status: 500 });
    }
});