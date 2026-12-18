import { jsPDF } from 'jspdf';
import {
  buildKumulsoftCsv,
  calculateCombinedTotal,
  calculateFileTotal,
  formatPGK,
  getTodayISODate,
  splitEntriesChronologically,
  type BillingFile,
  type InvoiceRecord,
} from './billing';

export function sanitizePdfFilename(name: string): string {
  const withoutExt = name.trim().replace(/\.pdf$/i, '');
  const slug = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = slug || 'billing-file';
  return `${base}.pdf`;
}

export function createBillingPdfDocument(
  files: readonly BillingFile[],
  accountName?: string
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 18;

  let y = margin;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > bottomLimit) {
      doc.addPage();
      y = margin;
    }
  };

  const drawHorizontalRule = (yPos: number, lineWidth = 0.3) => {
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(lineWidth);
    doc.line(margin, yPos, pageWidth - margin, yPos);
  };

  // Document Header
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Legal Billing', margin, y + 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Date: ${getTodayISODate()}`, pageWidth - margin, y + 4, { align: 'right' });

  y += 8;
  if (accountName && accountName.trim()) {
    doc.setFontSize(10);
    doc.text(`Account: ${accountName.trim()}`, margin, y + 2);
    y += 5;
  }

  drawHorizontalRule(y + 1, 0.5);
  y += 8;

  if (files.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text('No billing files available.', margin, y);
    return doc;
  }

  const colDateX = margin;
  const colUnitsTsX = margin + 28;
  const colDescTsX = margin + 46;
  const descTsMaxWidth = 98;

  const colTypeDispX = margin + 26;
  const colUnitsDispX = margin + 66;
  const colDescDispX = margin + 82;
  const descDispMaxWidth = 62;

  const colAmountRightX = pageWidth - margin;

  const drawTimeSheetHeader = () => {
    ensureSpace(8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Date', colDateX, y);
    doc.text('Units', colUnitsTsX, y);
    doc.text('Description', colDescTsX, y);
    doc.text('Amount', colAmountRightX, y, { align: 'right' });
    y += 2;
    drawHorizontalRule(y, 0.3);
    y += 4.5;
  };

  const drawDisbursementHeader = () => {
    ensureSpace(8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Date', colDateX, y);
    doc.text('Type', colTypeDispX, y);
    doc.text('Units', colUnitsDispX, y);
    doc.text('Description', colDescDispX, y);
    doc.text('Amount', colAmountRightX, y, { align: 'right' });
    y += 2;
    drawHorizontalRule(y, 0.3);
    y += 4.5;
  };

  files.forEach((file, fileIndex) => {
    if (fileIndex > 0) {
      y += 5;
    }
    ensureSpace(22);

    const {
      timeSheetEntries,
      disbursementEntries,
      timeSheetTotal,
      disbursementTotal,
    } = splitEntriesChronologically(file.entries);
    const fileTotal = calculateFileTotal(file.entries);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    const titleLines = doc.splitTextToSize(file.title, contentWidth) as string[];
    doc.text(titleLines, margin, y);
    y += titleLines.length * 5.2;

    if (file.clientName || file.courtReference || file.opposingParty) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const matterMeta = [
        file.clientName ? `Client: ${file.clientName}` : '',
        file.courtReference ? `Court Ref: ${file.courtReference}` : '',
        file.opposingParty ? `Opposing: ${file.opposingParty}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      if (matterMeta) {
        const metaLines = doc.splitTextToSize(matterMeta, contentWidth) as string[];
        doc.text(metaLines, margin, y);
        y += metaLines.length * 4;
      }
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`Fixed Unit Rate: ${formatPGK(file.fixedUnitRate)}`, margin, y);
    doc.setFont('helvetica', 'bold');
    doc.text(`File Total: ${formatPGK(fileTotal)}`, pageWidth - margin, y, { align: 'right' });
    y += 3;
    drawHorizontalRule(y, 0.3);
    y += 6;

    // Section 1: Time Sheet Entries
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Time Sheet Entries', margin, y);
    doc.text(`Subtotal: ${formatPGK(timeSheetTotal)}`, pageWidth - margin, y, { align: 'right' });
    y += 4.5;

    if (timeSheetEntries.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text('No time sheet entries recorded.', margin, y);
      y += 6;
    } else {
      drawTimeSheetHeader();
      for (const entry of timeSheetEntries) {
        const descLines = doc.splitTextToSize(entry.description, descTsMaxWidth) as string[];
        const rowHeight = Math.max(descLines.length, 1) * 4.2 + 2.5;

        if (y + rowHeight > bottomLimit) {
          doc.addPage();
          y = margin;
          drawTimeSheetHeader();
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(entry.date, colDateX, y);
        doc.text(String(entry.units), colUnitsTsX, y);
        doc.text(descLines, colDescTsX, y);
        doc.text(formatPGK(entry.amount), colAmountRightX, y, { align: 'right' });

        y += rowHeight - 1.5;
        drawHorizontalRule(y, 0.15);
        y += 4;
      }
      y += 2;
    }

    // Section 2: Disbursement Entries
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Disbursement Entries', margin, y);
    doc.text(`Subtotal: ${formatPGK(disbursementTotal)}`, pageWidth - margin, y, {
      align: 'right',
    });
    y += 4.5;

    if (disbursementEntries.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text('No disbursement entries recorded.', margin, y);
      y += 6;
    } else {
      drawDisbursementHeader();
      for (const entry of disbursementEntries) {
        const fullDesc = entry.receiptRef
          ? `${entry.description} [Receipt: ${entry.receiptRef}]`
          : entry.description;
        const descLines = doc.splitTextToSize(fullDesc, descDispMaxWidth) as string[];
        const rowHeight = Math.max(descLines.length, 1) * 4.2 + 2.5;

        if (y + rowHeight > bottomLimit) {
          doc.addPage();
          y = margin;
          drawDisbursementHeader();
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(entry.date, colDateX, y);
        doc.text(entry.disbursementType ?? '', colTypeDispX, y);
        doc.text(String(entry.units), colUnitsDispX, y);
        doc.text(descLines, colDescDispX, y);
        doc.text(formatPGK(entry.amount), colAmountRightX, y, { align: 'right' });

        y += rowHeight - 1.5;
        drawHorizontalRule(y, 0.15);
        y += 4;
      }
    }
  });

  if (files.length > 1) {
    ensureSpace(14);
    y += 3;
    drawHorizontalRule(y, 0.5);
    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(
      `Combined Total Across All Billed Files: ${formatPGK(calculateCombinedTotal(files))}`,
      pageWidth - margin,
      y,
      { align: 'right' }
    );
  }

  return doc;
}

export function createInvoicePdfDocument(
  invoices: readonly InvoiceRecord[],
  accountName?: string
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 18;

  invoices.forEach((inv, idx) => {
    if (idx > 0) {
      doc.addPage();
    }
    let y = margin;

    const ensureSpace = (needed: number) => {
      if (y + needed > bottomLimit) {
        doc.addPage();
        y = margin;
      }
    };

    const drawRule = (yPos: number, lw = 0.25) => {
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(lw);
      doc.line(margin, yPos, pageWidth - margin, yPos);
    };

    // Header
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('TAX INVOICE', margin, y + 4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(inv.invoiceNumber, pageWidth - margin, y + 4, { align: 'right' });
    y += 8;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    if (accountName && accountName.trim()) {
      doc.text(`Counsel / Firm: ${accountName.trim()}`, margin, y);
    }
    doc.text(
      `Status: ${inv.status.toUpperCase()} | Issue: ${inv.issueDate} | Due: ${inv.dueDate} (${inv.paymentTerms})`,
      pageWidth - margin,
      y,
      { align: 'right' }
    );
    y += 4;
    drawRule(y, 0.5);
    y += 6;

    // Matter & Client Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(`Matter: ${inv.matterTitle}`, margin, y);
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const headerLines = [
      inv.clientName ? `Client: ${inv.clientName}` : '',
      inv.clientAddress ? `Address: ${inv.clientAddress}` : '',
      inv.courtReference ? `Court Reference: ${inv.courtReference}` : '',
      inv.opposingParty ? `Opposing Party: ${inv.opposingParty}` : '',
      `Fee Arrangement: ${inv.feeArrangement || 'Hourly (6-min units)'} @ ${formatPGK(inv.agreedRate)}`,
    ].filter(Boolean);

    for (const line of headerLines) {
      const wrapped = doc.splitTextToSize(line, contentWidth) as string[];
      doc.text(wrapped, margin, y);
      y += wrapped.length * 4.2;
    }
    y += 2;
    drawRule(y, 0.3);
    y += 6;

    // Table 1: Professional Fees (subject to GST)
    const feeItems = inv.lineItems.filter((item) => item.entryType === 'timesheet');
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(
      `Professional Fees (${inv.gstApplicable ? `Subject to ${Math.round(inv.gstRate * 100)}% GST` : 'GST Exempt'})`,
      margin,
      y
    );
    doc.text(`Subtotal: ${formatPGK(inv.professionalFeesSubtotal)}`, pageWidth - margin, y, {
      align: 'right',
    });
    y += 5;

    if (feeItems.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text('No professional fee items.', margin, y);
      y += 6;
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text('Date', margin, y);
      doc.text('Units', margin + 26, y);
      doc.text('Description', margin + 44, y);
      doc.text('Amount', pageWidth - margin, y, { align: 'right' });
      y += 2;
      drawRule(y, 0.25);
      y += 4;

      for (const item of feeItems) {
        const descLines = doc.splitTextToSize(item.description, 102) as string[];
        const rowH = Math.max(descLines.length, 1) * 4 + 2.5;
        ensureSpace(rowH);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.text(item.date, margin, y);
        doc.text(String(item.units), margin + 26, y);
        doc.text(descLines, margin + 44, y);
        doc.text(formatPGK(item.amount), pageWidth - margin, y, { align: 'right' });
        y += rowH - 1.5;
        drawRule(y, 0.1);
        y += 3.5;
      }
      y += 3;
    }

    // Table 2: Disbursements
    const dispItems = inv.lineItems.filter((item) => item.entryType === 'disbursement');
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Disbursements (Out-of-Pocket Reimbursements)', margin, y);
    doc.text(`Subtotal: ${formatPGK(inv.disbursementsSubtotal)}`, pageWidth - margin, y, {
      align: 'right',
    });
    y += 5;

    if (dispItems.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text('No disbursements recorded.', margin, y);
      y += 6;
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text('Date', margin, y);
      doc.text('Category', margin + 24, y);
      doc.text('Description / Receipt Ref', margin + 62, y);
      doc.text('Amount', pageWidth - margin, y, { align: 'right' });
      y += 2;
      drawRule(y, 0.25);
      y += 4;

      for (const item of dispItems) {
        const fullDesc = item.receiptRef
          ? `${item.description} [Receipt: ${item.receiptRef}]`
          : item.description;
        const descLines = doc.splitTextToSize(fullDesc, 84) as string[];
        const rowH = Math.max(descLines.length, 1) * 4 + 2.5;
        ensureSpace(rowH);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.text(item.date, margin, y);
        doc.text(item.disbursementType ?? 'Disbursement', margin + 24, y);
        doc.text(descLines, margin + 62, y);
        doc.text(formatPGK(item.amount), pageWidth - margin, y, { align: 'right' });
        y += rowH - 1.5;
        drawRule(y, 0.1);
        y += 3.5;
      }
      y += 4;
    }

    // Financial & Trust Retainer Summary
    ensureSpace(34);
    drawRule(y, 0.4);
    y += 6;
    const summaryRows: Array<[string, string, boolean]> = [
      ['Professional Fees Subtotal:', formatPGK(inv.professionalFeesSubtotal), false],
      ...(inv.discountAmount > 0
        ? [['Less Discount:', `-${formatPGK(inv.discountAmount)}`, false] as [string, string, boolean]]
        : []),
      [
        `GST (${inv.gstApplicable ? `${Math.round(inv.gstRate * 100)}%` : '0%'}):`,
        formatPGK(inv.gstAmount),
        false,
      ],
      ['Disbursements Subtotal:', formatPGK(inv.disbursementsSubtotal), false],
      ['Invoice Total:', formatPGK(inv.invoiceTotal), true],
      ['Less Retainer Applied:', formatPGK(inv.retainerApplied), false],
      ['Balance Due:', formatPGK(inv.balanceDue), true],
      ['Remaining Retainer in Trust:', formatPGK(inv.remainingRetainer), false],
    ];

    for (const [label, val, bold] of summaryRows) {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(bold ? 10 : 9);
      doc.text(label, pageWidth - margin - 52, y, { align: 'right' });
      doc.text(val, pageWidth - margin, y, { align: 'right' });
      y += 5;
    }
  });

  return doc;
}

export function generateBillingPdfBytes(
  files: readonly BillingFile[],
  accountName?: string
): Uint8Array {
  const doc = createBillingPdfDocument(files, accountName);
  const buffer = doc.output('arraybuffer');
  return new Uint8Array(buffer);
}

export function generateInvoicePdfBytes(
  invoices: readonly InvoiceRecord[],
  accountName?: string
): Uint8Array {
  const doc = createInvoicePdfDocument(invoices, accountName);
  const buffer = doc.output('arraybuffer');
  return new Uint8Array(buffer);
}

export function downloadBillingFilesPdf(
  files: readonly BillingFile[],
  filename: string,
  accountName?: string
): void {
  const bytes = generateBillingPdfBytes(files, accountName);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sanitizePdfFilename(filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadInvoicePdf(
  invoices: readonly InvoiceRecord[],
  filename: string,
  accountName?: string
): void {
  const bytes = generateInvoicePdfBytes(invoices, accountName);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sanitizePdfFilename(filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadKumulsoftCsvFile(
  invoices: readonly InvoiceRecord[],
  filename = 'kumulsoft-invoices-export.csv'
): void {
  const csvContent = buildKumulsoftCsv(invoices);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadBackupJsonFile(
  jsonContent: string,
  filename = `legal-billing-backup-${getTodayISODate()}.json`
): void {
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.json') ? filename : `${filename}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadBackupCsvFile(
  csvContent: string,
  filename = `legal-billing-backup-${getTodayISODate()}.csv`
): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

