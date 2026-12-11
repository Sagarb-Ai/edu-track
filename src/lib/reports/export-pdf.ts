import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

export interface PdfReportParams {
  filename: string;
  title: string;
  subtitle: string;
  summaryMetrics: Array<{ label: string; value: string }>;
  headers: string[];
  rows: Array<Array<string | number>>;
}

export function downloadPdfReport(params: PdfReportParams): void {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });

  doc.setFontSize(16);
  doc.text(params.title, 40, 42);

  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(params.subtitle, 40, 60);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 40, 74);

  let yCursor = 96;
  if (params.summaryMetrics.length > 0) {
    doc.setFontSize(10);
    doc.setTextColor(20);
    const metricLine = params.summaryMetrics
      .map((m) => `${m.label}: ${m.value}`)
      .join("   |   ");
    doc.text(metricLine, 40, yCursor);
    yCursor += 18;
  }

  autoTable(doc, {
    startY: yCursor,
    head: [params.headers],
    body: params.rows.map((r) => r.map((cell) => String(cell))),
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [30, 41, 59] },
    margin: { left: 40, right: 40 },
  });

  doc.save(params.filename);
}
