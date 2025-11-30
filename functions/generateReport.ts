import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';
import { jsPDF } from 'npm:jspdf@2.5.1';
import autoTable from 'npm:jspdf-autotable@3.8.2';
import * as XLSX from 'npm:xlsx@0.18.5';

Deno.serve(async (req) => {
    try {
        if (req.method !== 'POST') {
            return Response.json({ error: 'Method not allowed' }, { status: 405 });
        }

        const base44 = createClientFromRequest(req);
        const user = await base44.auth.me();
        if (!user) {
            return Response.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { data, format } = await req.json();

        if (!data || !Array.isArray(data)) {
            return Response.json({ error: 'Invalid data provided' }, { status: 400 });
        }

        if (format === 'pdf') {
            const doc = new jsPDF();
            
            // Title
            doc.setFontSize(18);
            doc.text('Tasks Report', 14, 22);
            
            doc.setFontSize(11);
            doc.setTextColor(100);
            doc.text(`Generated on ${new Date().toLocaleDateString()}`, 14, 30);

            const tableColumn = ["Title", "Status", "Priority", "Assignee", "Due Date"];
            const tableRows = data.map(task => [
                task.title,
                task.status,
                task.priority,
                task.assignee_email || 'Unassigned',
                task.due_date || '-'
            ]);

            autoTable(doc, {
                head: [tableColumn],
                body: tableRows,
                startY: 40,
                styles: { fontSize: 9 },
                headStyles: { fillColor: [99, 102, 241] }, // Indigo-500
            });

            const pdfBytes = doc.output('arraybuffer');
            return new Response(pdfBytes, {
                headers: { 'Content-Type': 'application/pdf' }
            });

        } else if (format === 'excel') {
            const wb = XLSX.utils.book_new();
            const ws = XLSX.utils.json_to_sheet(data);
            XLSX.utils.book_append_sheet(wb, ws, "Tasks");
            
            const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
            
            return new Response(excelBuffer, {
                headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
            });
        } else {
            return Response.json({ error: 'Invalid format' }, { status: 400 });
        }

    } catch (error) {
        return Response.json({ error: error.message }, { status: 500 });
    }
});