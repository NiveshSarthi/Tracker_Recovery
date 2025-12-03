import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';
import { jsPDF } from 'npm:jspdf@2.5.1';
import autoTable from 'npm:jspdf-autotable@3.8.2';
import * as XLSX from 'npm:xlsx@0.18.5';

Deno.serve(async (req) => {
    try {
        if (req.method !== 'POST') {
            return new Response('Method not allowed', { status: 405 });
        }

        const base44 = createClientFromRequest(req);
        const user = await base44.auth.me();

        if (!user) {
            return Response.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { data, format = 'pdf' } = await req.json();

        if (!data || !Array.isArray(data)) {
            return Response.json({ error: 'Invalid data provided' }, { status: 400 });
        }

        if (format === 'pdf') {
            const doc = new jsPDF();

            // Title
            doc.setFontSize(18);
            doc.text('Project Report', 14, 22);
            doc.setFontSize(11);
            doc.setTextColor(100);
            doc.text(`Generated on ${new Date().toLocaleDateString()}`, 14, 30);

            // Table
            const headers = Object.keys(data[0] || {}).map(key => 
                key.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
            );
            
            const rows = data.map(item => Object.values(item));

            autoTable(doc, {
                head: [headers],
                body: rows,
                startY: 40,
                styles: { fontSize: 8 },
                headStyles: { fillColor: [79, 70, 229] } // Indigo color
            });

            const pdfOutput = doc.output('arraybuffer');

            return new Response(pdfOutput, {
                headers: {
                    'Content-Type': 'application/pdf',
                    'Content-Disposition': 'attachment; filename="report.pdf"'
                }
            });
        } else if (format === 'excel') {
            const wb = XLSX.utils.book_new();
            const ws = XLSX.utils.json_to_sheet(data);
            XLSX.utils.book_append_sheet(wb, ws, "Report");
            
            const excelOutput = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });

            return new Response(excelOutput, {
                headers: {
                    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    'Content-Disposition': 'attachment; filename="report.xlsx"'
                }
            });
        }

        return Response.json({ error: 'Unsupported format' }, { status: 400 });

    } catch (error) {
        console.error('Report generation error:', error);
        return Response.json({ error: error.message }, { status: 500 });
    }
});