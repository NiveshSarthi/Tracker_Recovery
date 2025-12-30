import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import * as XLSX from 'npm:xlsx@0.18.5';

Deno.serve(async (req) => {
    try {
        const base44 = createClientFromRequest(req);
        const user = await base44.auth.me();

        if (!user || user.role !== 'admin') {
            return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
        }

        // Get URL params for month (optional)
        const url = new URL(req.url);
        const month = url.searchParams.get('month') || new Date().toISOString().slice(0, 7);

        // Fetch all users
        const users = await base44.asServiceRole.entities.User.list('full_name');
        
        // Create workbook
        const workbook = XLSX.utils.book_new();
        
        // Create headers
        const headers = ['S.no', 'Employee Name', 'Job Type', 'Designation', 'DOJ', 'Account'];
        for (let day = 1; day <= 31; day++) {
            headers.push(String(day));
        }
        headers.push('Total Working', 'Presen', 'W', 'Absen', 'Halfda', 'Leav');

        // Create data rows
        const data = [headers];
        
        users.forEach((user, index) => {
            const row = [
                index + 1,
                user.full_name || user.email,
                'Salary', // Default job type
                user.job_title || 'Employee',
                user.created_date ? new Date(user.created_date).toLocaleDateString('en-GB') : '',
                '' // Account column
            ];
            
            // Add 31 day columns with empty values (user will fill them)
            for (let day = 1; day <= 31; day++) {
                row.push('');
            }
            
            // Add summary columns (formulas can be added by user)
            row.push('31'); // Total Working
            row.push(''); // Present
            row.push(''); // Week off
            row.push(''); // Absent
            row.push(''); // Half day
            row.push(''); // Leave
            
            data.push(row);
        });

        // Create worksheet
        const worksheet = XLSX.utils.aoa_to_sheet(data);
        
        // Set column widths
        const colWidths = [
            { wch: 5 },  // S.no
            { wch: 20 }, // Employee Name
            { wch: 12 }, // Job Type
            { wch: 15 }, // Designation
            { wch: 12 }, // DOJ
            { wch: 10 }, // Account
        ];
        for (let i = 0; i < 31; i++) {
            colWidths.push({ wch: 4 }); // Day columns
        }
        colWidths.push({ wch: 12 }); // Total Working
        colWidths.push({ wch: 8 });  // Present
        colWidths.push({ wch: 4 });  // W
        colWidths.push({ wch: 8 });  // Absent
        colWidths.push({ wch: 8 });  // Halfday
        colWidths.push({ wch: 6 });  // Leave
        
        worksheet['!cols'] = colWidths;

        // Add worksheet to workbook
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance');

        // Generate Excel file
        const excelBuffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

        return new Response(excelBuffer, {
            status: 200,
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': `attachment; filename=attendance_template_${month}.xlsx`
            }
        });

    } catch (error) {
        console.error('Template generation failed:', error);
        return Response.json({ error: error.message }, { status: 500 });
    }
});