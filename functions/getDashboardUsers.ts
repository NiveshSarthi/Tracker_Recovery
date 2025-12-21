import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
    try {
        const base44 = createClientFromRequest(req);
        const user = await base44.auth.me();
        
        if (!user) {
            return Response.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // Use service role to fetch all users and invitations, bypassing RLS
        const allUsers = await base44.asServiceRole.entities.User.list('-created_date', 2000);
        // Return all users including inactive ones - client will handle filtering
        const users = allUsers;
        // Fetch all invitations for Team page, client will filter as needed
        const invitations = await base44.asServiceRole.entities.UserInvitation.list('-created_date', 1000);

        // Merge department_id from invitations into users
        const enrichedUsers = users.map(user => {
            const invitation = invitations.find(inv => 
                inv.email?.toLowerCase() === user.email?.toLowerCase() && 
                inv.status === 'accepted'
            );
            return {
                ...user,
                department_id: invitation?.department_id || user.department_id,
                job_title: invitation?.job_title || user.job_title,
                user_category: invitation?.user_category || user.user_category,
                // Ensure active status is set correctly for accepted invitations
                active: user.active !== undefined ? user.active : (invitation?.status === 'accepted' ? true : false),
                status: user.status || (invitation?.status === 'accepted' ? 'active' : 'inactive')
            };
        });

        return Response.json({ users: enrichedUsers, invitations });
    } catch (error) {
        return Response.json({ error: error.message }, { status: 500 });
    }
});