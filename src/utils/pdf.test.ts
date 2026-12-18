import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateBillingPdfBytes,
  generateInvoicePdfBytes,
  sanitizePdfFilename,
} from './pdf';
import type { BillingFile, InvoiceRecord } from './billing';

test('sanitizePdfFilename creates clean lowercase pdf filenames', () => {
  assert.equal(sanitizePdfFilename('Smith Matter'), 'smith-matter.pdf');
  assert.equal(sanitizePdfFilename('  Kula / Dispute #2  '), 'kula-dispute-2.pdf');
  assert.equal(sanitizePdfFilename('legal-billing-files.pdf'), 'legal-billing-files.pdf');
  assert.equal(sanitizePdfFilename('   '), 'billing-file.pdf');
});

test('generateBillingPdfBytes creates valid PDF binary for single and multiple files', () => {
  const sampleFiles: BillingFile[] = [
    {
      id: 1,
      title: 'Smith Matter',
      clientName: 'Smith',
      courtReference: 'WS 12/2026',
      opposingParty: 'ABC Corp',
      fixedUnitRate: 150,
      createdAt: '2026-12-01',
      entries: [
        {
          id: 1,
          fileId: 1,
          entryType: 'timesheet',
          date: '2026-12-05',
          units: 2,
          disbursementType: null,
          disbursementSubOption: null,
          description: 'Initial review',
          amount: 300,
          createdAt: '2026-12-05',
        },
        {
          id: 2,
          fileId: 1,
          entryType: 'disbursement',
          date: '2026-12-02',
          units: 1,
          disbursementType: 'Printing',
          disbursementSubOption: 'Colored Printing',
          description: 'Court bundle - Colored Printing',
          receiptRef: 'RCP-42',
          amount: 120,
          createdAt: '2026-12-02',
        },
      ],
    },
    {
      id: 2,
      title: 'Kula Dispute',
      fixedUnitRate: 200,
      createdAt: '2026-12-03',
      entries: [],
    },
  ];

  const singlePdf = generateBillingPdfBytes([sampleFiles[0]], 'Jane Doe Legal');
  const singleHeader = new TextDecoder().decode(singlePdf.slice(0, 5));
  assert.equal(singleHeader, '%PDF-');
  assert.ok(singlePdf.byteLength > 500);

  const multiPdf = generateBillingPdfBytes(sampleFiles, 'Jane Doe Legal');
  const multiHeader = new TextDecoder().decode(multiPdf.slice(0, 5));
  assert.equal(multiHeader, '%PDF-');
  assert.ok(multiPdf.byteLength > singlePdf.byteLength);
});

test('generateInvoicePdfBytes produces valid Tax Invoice PDF bytes for single and batch invoices', () => {
  const baseInvoice: InvoiceRecord = {
    id: 1,
    fileId: 1,
    matterTitle: 'Smith v. ABC Corp - File #2026-04',
    invoiceNumber: 'INV-2026-0001',
    status: 'draft',
    issueDate: '2026-12-10',
    dueDate: '2026-12-24',
    paymentTerms: 'Net 14',
    clientName: 'John Smith',
    clientAddress: 'Section 12 Lot 5, Waigani',
    clientEmail: 'john@example.pg',
    clientPhone: '+675 7123 4567',
    courtReference: 'WS 101/2026',
    opposingParty: 'ABC Corp Ltd',
    feeArrangement: 'Hourly (6-min units)',
    agreedRate: 60,
    professionalFeesSubtotal: 300,
    discountAmount: 20,
    gstApplicable: true,
    gstRate: 0.1,
    gstAmount: 28,
    disbursementsSubtotal: 150,
    invoiceTotal: 458,
    retainerApplied: 250,
    balanceDue: 208,
    remainingRetainer: 0,
    lineItems: [
      {
        entryId: 1,
        entryType: 'timesheet',
        date: '2026-12-08',
        units: 5,
        description: 'Drafting Statement of Claim',
        amount: 300,
      },
      {
        entryId: 2,
        entryType: 'disbursement',
        date: '2026-12-09',
        units: 1,
        disbursementType: 'Court Filing Fee',
        description: 'National Court filing',
        receiptRef: 'NC-55',
        amount: 150,
      },
    ],
    sentVia: '',
    notes: '',
    createdAt: '2026-12-10',
  };

  const singleBytes = generateInvoicePdfBytes([baseInvoice], 'Jane Doe Chambers');
  assert.equal(new TextDecoder().decode(singleBytes.slice(0, 5)), '%PDF-');
  assert.ok(singleBytes.byteLength > 800);

  const batchBytes = generateInvoicePdfBytes(
    [baseInvoice, { ...baseInvoice, id: 2, invoiceNumber: 'INV-2026-0002' }],
    'Jane Doe Chambers'
  );
  assert.equal(new TextDecoder().decode(batchBytes.slice(0, 5)), '%PDF-');
  assert.ok(batchBytes.byteLength > singleBytes.byteLength);
});

