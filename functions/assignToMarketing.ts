import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
    try {
        const base44 = createClientFromRequest(req);
        const user = await base44.auth.me();
        
        if (!user || user.role !== 'admin') {
            return Response.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const targetEmail = 'teamsocialscrapers@gmail.com';

        // Find Marketing department
        const departments = await base44.asServiceRole.entities.Department.list();
        const marketingDept = departments.find(d => d.name?.toLowerCase().includes('marketing'));
        
        if (!marketingDept) {
            return Response.json({ error: 'Marketing department not found' }, { status: 404 });
        }

        // Try to find user in User entity
        const users = await base44.asServiceRole.entities.User.filter({ email: targetEmail });
        
        if (users.length > 0) {
            // Update User entity
            await base44.asServiceRole.entities.User.update(users[0].id, {
                department_id: marketingDept.id
            });
        }

        // Also update invitation if exists
        const invitations = await base44.asServiceRole.entities.UserInvitation.filter({ 
            email: targetEmail,
            status: 'accepted'
        });
        
        if (invitations.length > 0) {
            await base44.asServiceRole.entities.UserInvitation.update(invitations[0].id, {
                department_id: marketingDept.id
            });
        }

        return Response.json({ 
            success: true,
            message: `${targetEmail} assigned to ${marketingDept.name}`,
            department_id: marketingDept.id
        });
    } catch (error) {
        return Response.json({ error: error.message }, { status: 500 });
    }
});