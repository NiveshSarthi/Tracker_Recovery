import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Verify admin access
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    const { email } = await req.json();
    
    if (!email) {
      return Response.json({ error: 'email required' }, { status: 400 });
    }

    // Get user with service role (bypass RLS)
    const users = await base44.asServiceRole.entities.User.filter({ email: email });
    
    // Get invitations
    const invitations = await base44.asServiceRole.entities.UserInvitation.filter({ email: email });
    
    return Response.json({ 
      found_users: users.length,
      users: users,
      found_invitations: invitations.length,
      invitations: invitations
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});