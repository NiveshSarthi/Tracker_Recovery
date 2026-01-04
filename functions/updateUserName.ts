import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized - Admin only' }, { status: 403 });
    }

    const { email, full_name } = await req.json();

    if (!email || !full_name) {
      return Response.json({ error: 'Email and full_name required' }, { status: 400 });
    }

    // Update User entity using service role
    const users = await base44.asServiceRole.entities.User.filter({ email });
    
    if (users.length === 0) {
      return Response.json({ error: 'User not found' }, { status: 404 });
    }

    const userId = users[0].id;
    await base44.asServiceRole.entities.User.update(userId, { full_name });

    return Response.json({ 
      success: true, 
      message: `Updated user ${email} to ${full_name}` 
    });

  } catch (error) {
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});