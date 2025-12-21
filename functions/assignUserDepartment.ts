import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Verify admin access
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    const { user_email, department_id } = await req.json();
    
    if (!user_email || !department_id) {
      return Response.json({ error: 'user_email and department_id required' }, { status: 400 });
    }

    // Update user entity with service role
    const users = await base44.asServiceRole.entities.User.filter({ email: user_email });
    
    if (users.length === 0) {
      return Response.json({ error: `User ${user_email} not found` }, { status: 404 });
    }
    
    await base44.asServiceRole.entities.User.update(users[0].id, {
      department_id: department_id,
      active: true,
      status: 'active'
    });

    return Response.json({ 
      success: true,
      message: `User ${user_email} assigned to department ${department_id}`
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});