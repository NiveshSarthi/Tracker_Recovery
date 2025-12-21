import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Authenticate as service role for admin operations
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const today = new Date();
    const currentMonth = today.toISOString().slice(0, 7); // YYYY-MM

    // Fetch active recurring receivables
    const receivableTemplates = await base44.asServiceRole.entities.PaymentReceivable.filter({
      is_recurring: true,
      recurring_enabled: true,
      is_recurring_instance: false
    });

    // Fetch active recurring payables
    const payableTemplates = await base44.asServiceRole.entities.PaymentPayable.filter({
      is_recurring: true,
      recurring_enabled: true,
      is_recurring_instance: false
    });

    const results = {
      receivables_created: 0,
      payables_created: 0,
      errors: []
    };

    // Helper to calculate next occurrence date
    const getNextOccurrenceDate = (startDate, frequency, occurrence) => {
      const date = new Date(startDate);
      
      if (frequency === 'monthly') {
        date.setMonth(date.getMonth() + occurrence);
      } else if (frequency === 'quarterly') {
        date.setMonth(date.getMonth() + (occurrence * 3));
      } else if (frequency === 'yearly') {
        date.setFullYear(date.getFullYear() + occurrence);
      }
      
      return date;
    };

    // Helper to check if instance exists
    const checkInstanceExists = async (parentId, period, entity) => {
      const instances = await base44.asServiceRole.entities[entity].filter({
        parent_recurring_id: parentId,
        instance_period: period
      });
      return instances.length > 0;
    };

    // Process receivable templates
    for (const template of receivableTemplates) {
      try {
        const startDate = new Date(template.recurring_start_date);
        const endDate = template.recurring_end_date ? new Date(template.recurring_end_date) : null;
        
        let occurrence = 0;
        let shouldContinue = true;

        while (shouldContinue) {
          const nextDate = getNextOccurrenceDate(startDate, template.recurring_frequency, occurrence);
          const nextPeriod = nextDate.toISOString().slice(0, 7);
          
          // Stop if past end date
          if (endDate && nextDate > endDate) {
            shouldContinue = false;
            break;
          }
          
          // Stop if future date (we only generate up to current month)
          if (nextDate > today) {
            shouldContinue = false;
            break;
          }

          // Check if instance already exists
          const exists = await checkInstanceExists(template.id, nextPeriod, 'PaymentReceivable');
          
          if (!exists) {
            // Create instance
            await base44.asServiceRole.entities.PaymentReceivable.create({
              category: template.category,
              project_id: template.project_id,
              lead_id: template.lead_id,
              amount: template.amount,
              received_amount: 0,
              pending_amount: template.amount,
              payment_date: nextDate.toISOString().split('T')[0],
              payment_mode: template.payment_mode,
              status: 'pending',
              gst_amount: template.gst_amount,
              gst_status: template.gst_status,
              notes: `${template.notes || ''} (Auto-generated from recurring template)`,
              cp_email: template.cp_email,
              is_recurring: false,
              is_recurring_instance: true,
              parent_recurring_id: template.id,
              instance_period: nextPeriod
            });
            results.receivables_created++;
          }

          occurrence++;
          
          // Safety check - don't generate more than 24 instances in one run
          if (occurrence > 24) {
            shouldContinue = false;
          }
        }
      } catch (error) {
        results.errors.push({
          type: 'receivable',
          template_id: template.id,
          error: error.message
        });
      }
    }

    // Process payable templates
    for (const template of payableTemplates) {
      try {
        const startDate = new Date(template.recurring_start_date);
        const endDate = template.recurring_end_date ? new Date(template.recurring_end_date) : null;
        
        let occurrence = 0;
        let shouldContinue = true;

        while (shouldContinue) {
          const nextDate = getNextOccurrenceDate(startDate, template.recurring_frequency, occurrence);
          const nextPeriod = nextDate.toISOString().slice(0, 7);
          
          // Stop if past end date
          if (endDate && nextDate > endDate) {
            shouldContinue = false;
            break;
          }
          
          // Stop if future date
          if (nextDate > today) {
            shouldContinue = false;
            break;
          }

          // Check if instance already exists
          const exists = await checkInstanceExists(template.id, nextPeriod, 'PaymentPayable');
          
          if (!exists) {
            // Create instance
            await base44.asServiceRole.entities.PaymentPayable.create({
              category: template.category,
              subcategory: template.subcategory,
              vendor_name: template.vendor_name,
              employee_email: template.employee_email,
              amount: template.amount,
              paid_amount: 0,
              pending_amount: template.amount,
              due_date: nextDate.toISOString().split('T')[0],
              payment_mode: template.payment_mode,
              status: 'pending',
              project_id: template.project_id,
              department: template.department,
              gst_amount: template.gst_amount,
              tds_amount: template.tds_amount,
              notes: `${template.notes || ''} (Auto-generated from recurring template)`,
              invoice_number: template.invoice_number,
              is_recurring: false,
              is_recurring_instance: true,
              parent_recurring_id: template.id,
              instance_period: nextPeriod
            });
            results.payables_created++;
          }

          occurrence++;
          
          // Safety check
          if (occurrence > 24) {
            shouldContinue = false;
          }
        }
      } catch (error) {
        results.errors.push({
          type: 'payable',
          template_id: template.id,
          error: error.message
        });
      }
    }

    return Response.json({
      success: true,
      message: 'Recurring transactions generated successfully',
      results
    });

  } catch (error) {
    return Response.json({ 
      success: false,
      error: error.message 
    }, { status: 500 });
  }
});