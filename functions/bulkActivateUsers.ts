import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
    try {
        const base44 = createClientFromRequest(req);
        
        // Check admin
        const user = await base44.auth.me();
        if (!user || user.role !== 'admin') {
            return Response.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // Get all users
        const users = await base44.entities.User.list();
        
        // Filter inactive users
        const inactiveUsers = users.filter(u => u.active === false);
        
        let count = 0;
        for (const u of inactiveUsers) {
             await base44.entities.User.update(u.id, { active: true, status: 'active' });
             count++;
             
             // Log audit
             await base44.entities.AuditLog.create({
                user_email: user.email,
                action: 'user_role_changed',
                target_type: 'user',
                target_id: u.id,
                target_name: u.email,
                old_value: { active: false },
                new_value: { active: true }
             });
        }

        return Response.json({ count, message: `Activated ${count} users` });
    } catch (error) {
        return Response.json({ error: error.message }, { status: 500 });
    }
});