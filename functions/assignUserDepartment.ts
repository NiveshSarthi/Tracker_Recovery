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

    // Update user with service role
    await base44.asServiceRole.auth.updateUser(user_email, {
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