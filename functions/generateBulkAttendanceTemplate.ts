import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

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

        // Fetch ALL users without any filtering (including inactive)
        const allUsers = await base44.asServiceRole.entities.User.list('full_name', 1000);
        
        // Filter out only necessary exclusions
        const excludedNames = ['Nivesh Sarthi', 'Rahul Kushwaha', 'Satpal', 'Tech NS', 'Sachin'];
        const users = allUsers.filter(u => !excludedNames.includes(u.full_name));
        
        // Create headers
        const headers = ['S.no', 'Employee Name', 'Job Type', 'Designation', 'DOJ', 'Account'];
        for (let day = 1; day <= 31; day++) {
            headers.push(String(day));
        }
        headers.push('Total Working', 'Presen', 'W', 'Absen', 'Halfda', 'Leav');

        // Create CSV rows
        const rows = [headers.join(',')];
        
        users.forEach((user, index) => {
            const row = [
                index + 1,
                `"${user.full_name || user.email}"`, // Quote name to handle commas
                'Salary',
                `"${user.job_title || 'Employee'}"`,
                user.created_date ? new Date(user.created_date).toLocaleDateString('en-GB') : '',
                ''
            ];
            
            // Add 31 day columns with empty values
            for (let day = 1; day <= 31; day++) {
                row.push('');
            }
            
            // Add summary columns
            row.push('31', '', '', '', '', '');
            
            rows.push(row.join(','));
        });

        const csvContent = rows.join('\n');

        return Response.json({
            csv_content: csvContent,
            filename: `attendance_template_${month}.csv`
        });

    } catch (error) {
        console.error('Template generation failed:', error);
        return Response.json({ error: error.message }, { status: 500 });
    }
});