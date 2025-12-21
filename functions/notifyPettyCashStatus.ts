import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    const { 
      employee_email, 
      employee_name,
      status, 
      amount, 
      purpose,
      approver_email,
      rejection_reason 
    } = await req.json();

    let subject = '';
    let body = '';

    switch (status) {
      case 'submitted':
        subject = 'Petty Cash Reimbursement Submitted';
        body = `Dear ${employee_name},\n\nYour petty cash reimbursement request for ₹${amount} has been submitted successfully.\n\nPurpose: ${purpose}\n\nYou will be notified once it's reviewed.\n\nBest regards,\nFinance Team`;
        break;
      
      case 'approved':
        subject = 'Petty Cash Reimbursement Approved ✓';
        body = `Dear ${employee_name},\n\nGood news! Your petty cash reimbursement request for ₹${amount} has been approved.\n\nPurpose: ${purpose}\nApproved by: ${approver_email}\n\nPayment will be processed shortly.\n\nBest regards,\nFinance Team`;
        break;
      
      case 'rejected':
        subject = 'Petty Cash Reimbursement Rejected';
        body = `Dear ${employee_name},\n\nYour petty cash reimbursement request for ₹${amount} has been rejected.\n\nPurpose: ${purpose}\nReason: ${rejection_reason || 'Not specified'}\n\nPlease contact ${approver_email} for more information.\n\nBest regards,\nFinance Team`;
        break;
      
      case 'paid':
        subject = 'Petty Cash Reimbursement Paid ✓';
        body = `Dear ${employee_name},\n\nYour petty cash reimbursement of ₹${amount} has been processed and paid.\n\nPurpose: ${purpose}\n\nPlease check your account.\n\nBest regards,\nFinance Team`;
        break;
    }

    if (subject && body) {
      await base44.asServiceRole.integrations.Core.SendEmail({
        to: employee_email,
        subject,
        body
      });
    }

    return Response.json({ success: true });

  } catch (error) {
    console.error('Notification error:', error);
    return Response.json({ 
      error: error.message 
    }, { status: 500 });
  }
});