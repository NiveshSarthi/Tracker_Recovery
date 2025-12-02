import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
    try {
        const base44 = createClientFromRequest(req);
        const user = await base44.auth.me();
        
        if (!user) {
            return Response.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // Use service role to fetch all users and invitations, bypassing RLS
        const users = await base44.asServiceRole.entities.User.list('-created_date', 2000);
        // Fetch all invitations for Team page, client will filter as needed
        const invitations = await base44.asServiceRole.entities.UserInvitation.list('-created_date', 1000);

        return Response.json({ users, invitations });
    } catch (error) {
        return Response.json({ error: error.message }, { status: 500 });
    }
});