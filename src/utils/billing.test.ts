import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDisbursementSubOption,
  buildDescriptionPhraseIndex,
  buildFinancialTransactionsLedger,
  buildKumulsoftCsv,
  buildKumulsoftWebhookPayload,
  buildWorkspaceBackupCsv,
  buildWorkspaceBackupJson,
  calculateBookKeepingSummary,
  calculateCombinedTotal,
  calculateDueDateFromTerms,
  calculateEmployeesWipSummary,
  calculateFileAmountSummary,
  calculateFileTotal,
  calculateInvoiceBreakdown,
  calculateMonthlyIncomeSummary,
  calculateOutstandingBillsSummary,
  calculateRateAmount,
  calculateSixMinuteRateAmount,
  createDefaultDisbursementRates,
  deriveUnitRateFromEntry,
  DISBURSEMENT_TYPES,
  formatDateDDMMYYYY,
  formatPGK,
  formatShortPGK,
  getUnbilledEntries,
  hoursToSixMinuteUnits,
  isColourDisbursementType,
  isExplicitFlatFeeEntry,
  isValidCalendarDate,
  matchDescriptionSuggestions,
  parseAndValidateBackupCsv,
  parseAndValidateBackupJson,
  parseNonNegativeNumberInput,
  parseRateInput,
  recalculateTimeSheetEntriesByRate,
  searchBillingData,
  sixMinuteUnitsToHours,
  sortEntriesChronologically,
  splitEntriesChronologically,
  validateBillingEntryInputs,
  type BillingFile,
  type ClientProfile,
  type InvoiceRecord,
} from './billing';

test('formatPGK formats PNG Kina consistently', () => {
  assert.equal(formatPGK(0), 'PGK (K) 0.00');
  assert.equal(formatPGK(1250.5), 'PGK (K) 1,250.50');
  assert.equal(formatPGK(Number.NaN), 'PGK (K) 0.00');
});

test('calculateRateAmount multiplies units by fixed unit rate accurately', () => {
  assert.equal(calculateRateAmount(2.5, 150), 375);
  assert.equal(calculateRateAmount(3, 33.335), 100.01);
  assert.equal(calculateRateAmount(-1, 100), 0);
});

test('calculateSixMinuteRateAmount computes Units * Rate * 0.1 accurately', () => {
  assert.equal(calculateSixMinuteRateAmount(1, 600), 60);
  assert.equal(calculateSixMinuteRateAmount(5, 600), 300);
  assert.equal(calculateSixMinuteRateAmount(3, 850), 255);
  assert.equal(calculateSixMinuteRateAmount(4, 0), 0);
  assert.equal(calculateSixMinuteRateAmount(-2, 600), 0);
});

test('deriveUnitRateFromEntry recovers per-unit rate and falls back safely for zero units', () => {
  assert.equal(deriveUnitRateFromEntry(450, 3, 60), 150);
  assert.equal(deriveUnitRateFromEntry(250, 0, 75), 75);
});

test('6-minute billing unit conversions map hours to tenths accurately', () => {
  assert.equal(hoursToSixMinuteUnits(0.1), 1);
  assert.equal(hoursToSixMinuteUnits(0.5), 5);
  assert.equal(hoursToSixMinuteUnits(1.2), 12);
  assert.equal(hoursToSixMinuteUnits(-2), 0);

  assert.equal(sixMinuteUnitsToHours(1), 0.1);
  assert.equal(sixMinuteUnitsToHours(5), 0.5);
  assert.equal(sixMinuteUnitsToHours(15), 1.5);
  assert.equal(sixMinuteUnitsToHours(-1), 0);
});

test('calculateInvoiceBreakdown applies discount to fees, 10% GST only on taxable fees, and deducts retainer', () => {
  // Fees 1000, Discount 100 => Taxable 900, 10% GST = 90, Disbursements = 250 => Total = 1240
  // Retainer 500 => Applied 500, Balance Due = 740, Remaining Retainer = 0
  const partialRetainer = calculateInvoiceBreakdown({
    professionalFeesSubtotal: 1000,
    disbursementsSubtotal: 250,
    discountAmount: 100,
    gstApplicable: true,
    gstRate: 0.1,
    retainerBalance: 500,
  });
  assert.equal(partialRetainer.taxableFees, 900);
  assert.equal(partialRetainer.gstAmount, 90);
  assert.equal(partialRetainer.invoiceTotal, 1240);
  assert.equal(partialRetainer.retainerApplied, 500);
  assert.equal(partialRetainer.balanceDue, 740);
  assert.equal(partialRetainer.remainingRetainer, 0);

  // Surplus retainer case + GST exempt
  const fullRetainer = calculateInvoiceBreakdown({
    professionalFeesSubtotal: 600,
    disbursementsSubtotal: 150,
    discountAmount: 50,
    gstApplicable: false,
    gstRate: 0.1,
    retainerBalance: 2500,
  });
  assert.equal(fullRetainer.gstAmount, 0);
  assert.equal(fullRetainer.invoiceTotal, 700);
  assert.equal(fullRetainer.retainerApplied, 700);
  assert.equal(fullRetainer.balanceDue, 0);
  assert.equal(fullRetainer.remainingRetainer, 1800);
});

test('calculateDueDateFromTerms computes Net days and Due on Receipt', () => {
  assert.equal(calculateDueDateFromTerms('2026-12-01', 'Net 14'), '2026-12-15');
  assert.equal(calculateDueDateFromTerms('2026-12-01', 'Net 7'), '2026-12-08');
  assert.equal(calculateDueDateFromTerms('2026-12-01', 'Due on Receipt'), '2026-12-01');
});

test('sortEntriesChronologically sorts ascending by date then id', () => {
  const sorted = sortEntriesChronologically([
    { id: 3, date: '2026-12-10' },
    { id: 1, date: '2026-12-02' },
    { id: 2, date: '2026-12-10' },
  ]);
  assert.deepEqual(
    sorted.map((item) => item.id),
    [1, 2, 3]
  );
});

test('applyDisbursementSubOption appends and swaps sub-options cleanly', () => {
  assert.equal(applyDisbursementSubOption('', 'Black & White Printing'), 'Black & White Printing');
  assert.equal(
    applyDisbursementSubOption('Black & White Printing', 'Colored Printing'),
    'Colored Printing'
  );
  assert.equal(
    applyDisbursementSubOption('Court bundle', 'Colored Printing'),
    'Court bundle - Colored Printing'
  );
  assert.equal(
    applyDisbursementSubOption('Court bundle - Colored Printing', 'Black & White Printing'),
    'Court bundle - Black & White Printing'
  );
  assert.equal(
    applyDisbursementSubOption('Client correspondence - Email Printed', null),
    'Client correspondence'
  );
  assert.equal(
    applyDisbursementSubOption('Deed copy', 'Scanned and Printed'),
    'Deed copy - Scanned and Printed'
  );
});

test('calculateFileTotal and calculateCombinedTotal aggregate totals accurately', () => {
  const files: BillingFile[] = [
    {
      id: 1,
      title: 'Matter A',
      clientName: 'Smith',
      courtReference: 'WS 123/2026',
      opposingParty: 'ABC Corp',
      fixedUnitRate: 100,
      createdAt: '2026-12-01',
      entries: [
        {
          id: 1,
          fileId: 1,
          entryType: 'timesheet',
          date: '2026-12-01',
          units: 2,
          disbursementType: null,
          disbursementSubOption: null,
          description: 'Drafting',
          amount: 200,
          createdAt: '2026-12-01',
          billingStatus: 'unbilled',
        },
        {
          id: 2,
          fileId: 1,
          entryType: 'disbursement',
          date: '2026-12-02',
          units: 1,
          disbursementType: 'Printing',
          disbursementSubOption: 'Colored Printing',
          description: 'Colored Printing',
          receiptRef: 'RCP-001',
          amount: 50.25,
          createdAt: '2026-12-02',
          billingStatus: 'invoiced',
        },
      ],
    },
    {
      id: 2,
      title: 'Matter B',
      fixedUnitRate: 200,
      createdAt: '2026-12-03',
      entries: [
        {
          id: 3,
          fileId: 2,
          entryType: 'timesheet',
          date: '2026-12-03',
          units: 1.5,
          disbursementType: null,
          disbursementSubOption: null,
          description: 'Hearing',
          amount: 300,
          createdAt: '2026-12-03',
        },
      ],
    },
  ];

  assert.equal(calculateFileTotal(files[0].entries), 250.25);
  assert.equal(calculateCombinedTotal(files), 550.25);
  assert.deepEqual(
    getUnbilledEntries(files[0].entries).map((e) => e.id),
    [1]
  );

  const searchByEntry = searchBillingData(files, 'colored');
  assert.equal(searchByEntry.matchingFiles.length, 1);
  assert.equal(searchByEntry.matchingFiles[0].id, 1);
  assert.equal(searchByEntry.matchingEntries.length, 1);
  assert.equal(searchByEntry.matchingEntries[0].entry.id, 2);

  const searchByCourtRef = searchBillingData(files, 'ws 123');
  assert.equal(searchByCourtRef.matchingFiles.length, 1);
  assert.equal(searchByCourtRef.matchingFiles[0].id, 1);
});

test('splitEntriesChronologically separates timesheet and disbursement entries chronologically', () => {
  const mixed = [
    {
      id: 4,
      fileId: 1,
      entryType: 'disbursement' as const,
      date: '2026-12-08',
      units: 1,
      disbursementType: 'Email' as const,
      disbursementSubOption: null,
      description: 'Email client',
      amount: 40,
      createdAt: '2026-12-08',
    },
    {
      id: 1,
      fileId: 1,
      entryType: 'timesheet' as const,
      date: '2026-12-09',
      units: 2,
      disbursementType: null,
      disbursementSubOption: null,
      description: 'Later meeting',
      amount: 300,
      createdAt: '2026-12-09',
    },
    {
      id: 2,
      fileId: 1,
      entryType: 'disbursement' as const,
      date: '2026-12-02',
      units: 3,
      disbursementType: 'Printing' as const,
      disbursementSubOption: 'Colored Printing',
      description: 'Colored Printing',
      amount: 120,
      createdAt: '2026-12-02',
    },
    {
      id: 3,
      fileId: 1,
      entryType: 'timesheet' as const,
      date: '2026-12-01',
      units: 1,
      disbursementType: null,
      disbursementSubOption: null,
      description: 'Earlier review',
      amount: 150,
      createdAt: '2026-12-01',
    },
  ];

  const split = splitEntriesChronologically(mixed);
  assert.deepEqual(
    split.timeSheetEntries.map((e) => e.id),
    [3, 1]
  );
  assert.deepEqual(
    split.disbursementEntries.map((e) => e.id),
    [2, 4]
  );
  assert.equal(split.timeSheetTotal, 450);
  assert.equal(split.disbursementTotal, 160);
});

test('buildKumulsoftCsv and buildKumulsoftWebhookPayload format Kumulsoft columns and totals', () => {
  const sampleInvoice: InvoiceRecord = {
    id: 10,
    fileId: 1,
    matterTitle: 'Smith v. ABC Corp - File #2026-04',
    invoiceNumber: 'INV-2026-0010',
    status: 'approved',
    issueDate: '2026-12-10',
    dueDate: '2026-12-24',
    paymentTerms: 'Net 14',
    clientName: 'John Smith',
    clientAddress: 'PO Box 404, Port Moresby',
    clientEmail: 'john@example.pg',
    clientPhone: '+675 7000 1234',
    courtReference: 'WS 44/2026',
    opposingParty: 'ABC Corp Ltd',
    feeArrangement: 'Hourly (6-min units)',
    agreedRate: 60,
    professionalFeesSubtotal: 300,
    discountAmount: 0,
    gstApplicable: true,
    gstRate: 0.1,
    gstAmount: 30,
    disbursementsSubtotal: 150,
    invoiceTotal: 480,
    retainerApplied: 200,
    balanceDue: 280,
    remainingRetainer: 300,
    lineItems: [
      {
        entryId: 1,
        entryType: 'timesheet',
        date: '2026-12-09',
        units: 5,
        description: 'Client Conference',
        amount: 300,
      },
      {
        entryId: 2,
        entryType: 'disbursement',
        date: '2026-12-10',
        units: 1,
        disbursementType: 'Court Filing Fee',
        description: 'National Court filing',
        receiptRef: 'NC-889',
        amount: 150,
      },
    ],
    sentVia: '',
    notes: '',
    createdAt: '2026-12-10',
  };

  const csv = buildKumulsoftCsv([sampleInvoice]);
  assert.ok(csv.startsWith('\uFEFFInvoiceNumber,Status,IssueDate'));
  assert.ok(csv.includes('INV-2026-0010'));
  assert.ok(csv.includes('GST 10%'));
  assert.ok(csv.includes('EXEMPT'));
  assert.ok(csv.includes('NC-889'));

  const payload = buildKumulsoftWebhookPayload([sampleInvoice]);
  assert.equal(payload.platform, 'Kumulsoft-Accounting-Sync');
  assert.equal(payload.currency, 'PGK');
  assert.equal(payload.invoices.length, 1);
  assert.equal(payload.invoices[0].totals.balanceDue, 280);
});

test('formatShortPGK formats compact Kina currency labels', () => {
  assert.equal(formatShortPGK(0), 'K0.00');
  assert.equal(formatShortPGK(358468.28), 'K358,468.28');
  assert.equal(formatShortPGK(Number.NaN), 'K0.00');
});

test('calculateMonthlyIncomeSummary aggregates Jan-Dec for target year and ignores other years', () => {
  const baseInvoice: InvoiceRecord = {
    id: 1,
    fileId: 1,
    matterTitle: 'Matter 1',
    invoiceNumber: 'INV-1',
    status: 'approved',
    issueDate: '2026-01-15',
    dueDate: '2026-01-29',
    paymentTerms: 'Net 14',
    clientName: 'Client A',
    clientAddress: '',
    clientEmail: '',
    clientPhone: '',
    courtReference: '',
    opposingParty: '',
    feeArrangement: 'Hourly (6-min units)',
    agreedRate: 60,
    professionalFeesSubtotal: 1000,
    discountAmount: 0,
    gstApplicable: true,
    gstRate: 0.1,
    gstAmount: 100,
    disbursementsSubtotal: 0,
    invoiceTotal: 1100,
    retainerApplied: 0,
    balanceDue: 1100,
    remainingRetainer: 0,
    lineItems: [],
    sentVia: '',
    notes: '',
    createdAt: '2026-01-15',
  };

  const summary = calculateMonthlyIncomeSummary(
    [
      baseInvoice,
      { ...baseInvoice, id: 2, issueDate: '2026-01-28', invoiceTotal: 450.5 },
      { ...baseInvoice, id: 3, issueDate: '2026-12-05', invoiceTotal: 2000 },
      { ...baseInvoice, id: 4, issueDate: '2025-12-20', invoiceTotal: 9999 },
    ],
    2026
  );

  assert.equal(summary.year, 2026);
  assert.equal(summary.months.length, 12);
  assert.equal(summary.months[0].month, 'Jan');
  assert.equal(summary.months[0].invoiceCount, 2);
  assert.equal(summary.months[0].totalAmount, 1550.5);
  assert.equal(summary.months[11].month, 'Dec');
  assert.equal(summary.months[11].totalAmount, 2000);
  assert.equal(summary.totalIncome, 3550.5);
});

test('calculateOutstandingBillsSummary classifies Current, Over 60 Days Due, Over 90 Days Due, and Overdue Bills', () => {
  const mkInv = (id: number, dueDate: string, balanceDue: number): InvoiceRecord => ({
    id,
    fileId: 1,
    matterTitle: `Matter ${id}`,
    invoiceNumber: `INV-${id}`,
    status: 'sent',
    issueDate: '2026-01-01',
    dueDate,
    paymentTerms: 'Net 14',
    clientName: 'Client',
    clientAddress: '',
    clientEmail: '',
    clientPhone: '',
    courtReference: '',
    opposingParty: '',
    feeArrangement: 'Hourly (6-min units)',
    agreedRate: 60,
    professionalFeesSubtotal: balanceDue,
    discountAmount: 0,
    gstApplicable: false,
    gstRate: 0,
    gstAmount: 0,
    disbursementsSubtotal: 0,
    invoiceTotal: balanceDue,
    retainerApplied: 0,
    balanceDue,
    remainingRetainer: 0,
    lineItems: [],
    sentVia: 'email',
    notes: '',
    createdAt: '2026-01-01',
  });

  const summary = calculateOutstandingBillsSummary(
    [
      mkInv(1, '2026-12-20', 500), // current (ref is 2026-12-13)
      mkInv(2, '2026-11-30', 300), // 13 days overdue (overdueBills only)
      mkInv(3, '2026-10-01', 1200), // 73 days overdue (over60 + overdue)
      mkInv(4, '2026-08-01', 358468.28), // 134 days overdue (over90 + overdue)
      mkInv(5, '2026-01-01', 0), // paid/covered by retainer -> ignored
    ],
    '2026-12-13'
  );

  assert.deepEqual(summary.currentBills, { count: 1, total: 500 });
  assert.deepEqual(summary.over60DaysDue, { count: 1, total: 1200 });
  assert.deepEqual(summary.over90DaysDue, { count: 1, total: 358468.28 });
  assert.deepEqual(summary.overdueBills, { count: 3, total: 359968.28 });
});

test('calculateEmployeesWipSummary aggregates unbilled hours & amounts per employee and filters by keyword', () => {
  const files: BillingFile[] = [
    {
      id: 10,
      title: '25 - 0031 - ENBPOL Agenda meeting',
      fixedUnitRate: 60,
      createdAt: '2026-12-01',
      isActive: true,
      entries: [
        {
          id: 1,
          fileId: 10,
          entryType: 'timesheet',
          date: '2026-12-05',
          units: 6150, // 615.00 WIP hours
          disbursementType: null,
          disbursementSubOption: null,
          description: 'Extended litigation preparation',
          amount: 381840,
          createdAt: '2026-12-05',
          billingStatus: 'unbilled',
          employeeName: 'Florian Urim Cherake',
        },
        {
          id: 2,
          fileId: 10,
          entryType: 'timesheet',
          date: '2026-12-06',
          units: 10,
          disbursementType: null,
          disbursementSubOption: null,
          description: 'Already billed work',
          amount: 600,
          createdAt: '2026-12-06',
          billingStatus: 'invoiced',
          employeeName: 'Florian Urim Cherake',
        },
        {
          id: 3,
          fileId: 10,
          entryType: 'disbursement',
          date: '2026-12-07',
          units: 1,
          disbursementType: 'Court Filing Fee',
          disbursementSubOption: null,
          description: 'Filing fee',
          amount: 150,
          createdAt: '2026-12-07',
          billingStatus: 'unbilled',
          employeeName: 'Associate Counsel',
        },
      ],
    },
  ];

  const all = calculateEmployeesWipSummary(files, 'Cherake Lawyers', '');
  assert.equal(all.rows.length, 2);
  assert.equal(all.rows[0].employeeName, 'Florian Urim Cherake');
  assert.equal(all.rows[0].wipHours, 615);
  assert.equal(all.rows[0].wipAmount, 381840);
  assert.equal(all.rows[1].employeeName, 'Associate Counsel');
  assert.equal(all.rows[1].wipHours, 0);
  assert.equal(all.rows[1].wipAmount, 150);
  assert.equal(all.totalHours, 615);
  assert.equal(all.totalAmount, 381990);

  const filtered = calculateEmployeesWipSummary(files, 'Cherake Lawyers', 'florian');
  assert.equal(filtered.rows.length, 1);
  assert.equal(filtered.rows[0].employeeName, 'Florian Urim Cherake');
  assert.equal(filtered.totalAmount, 381840);
});

test('calculateFileAmountSummary computes fees, 10% GST, disbursements, retainer applied, and net balance', () => {
  const fileWithGst: BillingFile = {
    id: 1,
    title: '25 - 0031 - ENBPOL Agenda meeting',
    fixedUnitRate: 60,
    createdAt: '2026-12-01',
    gstApplicable: true,
    gstRate: 0.1,
    retainerBalance: 200,
    entries: [
      {
        id: 10,
        fileId: 1,
        entryType: 'timesheet',
        date: '2026-12-10',
        units: 5,
        disbursementType: null,
        disbursementSubOption: null,
        description: 'Client Conference',
        amount: 300,
        createdAt: '2026-12-10',
        billingStatus: 'unbilled',
      },
      {
        id: 11,
        fileId: 1,
        entryType: 'disbursement',
        date: '2026-12-11',
        units: 1,
        disbursementType: 'Court Filing Fee',
        disbursementSubOption: null,
        description: 'National Court filing',
        amount: 150,
        createdAt: '2026-12-11',
        billingStatus: 'unbilled',
      },
    ],
  };

  const summary = calculateFileAmountSummary(fileWithGst, []);
  assert.equal(summary.professionalFees, 300);
  assert.equal(summary.timeUnitsTotal, 5);
  assert.equal(summary.timeHoursTotal, 0.5);
  assert.equal(summary.gstAmount, 30);
  assert.equal(summary.disbursements, 150);
  assert.equal(summary.grossChargeTotal, 480);
  assert.equal(summary.retainerApplied, 200);
  assert.equal(summary.remainingRetainer, 0);
  assert.equal(summary.netBalance, 280);

  const gstExempt = calculateFileAmountSummary({
    ...fileWithGst,
    gstApplicable: false,
    retainerBalance: 1000,
  });
  assert.equal(gstExempt.gstAmount, 0);
  assert.equal(gstExempt.grossChargeTotal, 450);
  assert.equal(gstExempt.retainerApplied, 450);
  assert.equal(gstExempt.remainingRetainer, 550);
  assert.equal(gstExempt.netBalance, 0);
});

test('buildFinancialTransactionsLedger lists time entries, disbursements, retainer movements, and billed amounts', () => {
  const files: BillingFile[] = [
    {
      id: 1,
      title: 'Smith v. ABC Corp',
      fixedUnitRate: 60,
      createdAt: '2026-12-01',
      clientName: 'John Smith',
      retainerBalance: 300,
      entries: [
        {
          id: 1,
          fileId: 1,
          entryType: 'timesheet',
          date: '2026-12-09',
          units: 5,
          disbursementType: null,
          disbursementSubOption: null,
          description: 'Client Conference',
          amount: 300,
          createdAt: '2026-12-09',
          billingStatus: 'invoiced',
        },
        {
          id: 2,
          fileId: 1,
          entryType: 'disbursement',
          date: '2026-12-10',
          units: 1,
          disbursementType: 'Court Filing Fee',
          disbursementSubOption: null,
          description: 'Filing fee',
          receiptRef: 'NC-12',
          amount: 150,
          createdAt: '2026-12-10',
          billingStatus: 'unbilled',
        },
      ],
    },
  ];

  const invoices: InvoiceRecord[] = [
    {
      id: 20,
      fileId: 1,
      matterTitle: 'Smith v. ABC Corp',
      invoiceNumber: 'INV-2026-0020',
      status: 'approved',
      issueDate: '2026-12-12',
      dueDate: '2026-12-26',
      paymentTerms: 'Net 14',
      clientName: 'John Smith',
      clientAddress: '',
      clientEmail: '',
      clientPhone: '',
      courtReference: '',
      opposingParty: '',
      feeArrangement: 'Hourly (6-min units)',
      agreedRate: 60,
      professionalFeesSubtotal: 300,
      discountAmount: 0,
      gstApplicable: true,
      gstRate: 0.1,
      gstAmount: 30,
      disbursementsSubtotal: 0,
      invoiceTotal: 330,
      retainerApplied: 200,
      balanceDue: 130,
      remainingRetainer: 300,
      lineItems: [],
      sentVia: '',
      notes: '',
      createdAt: '2026-12-12',
    },
  ];

  const ledger = buildFinancialTransactionsLedger(files, invoices);
  assert.equal(ledger.length, 5);
  assert.deepEqual(
    ledger.map((item) => item.category),
    ['retainer', 'invoice', 'disbursement', 'timesheet', 'retainer']
  );
  assert.equal(ledger[0].amount, -200);
  assert.equal(ledger[1].amount, 330);
  assert.equal(ledger[2].amount, 150);
  assert.equal(ledger[3].amount, 300);
  assert.equal(ledger[4].amount, 300);
});

test('disbursement types include Edit, all colors-printing, black & white-printing, and Colour Printing with removed options excluded', () => {
  assert.equal(DISBURSEMENT_TYPES.includes('Printing'), false);
  assert.equal(DISBURSEMENT_TYPES.includes('All Colours'), false);
  assert.equal(DISBURSEMENT_TYPES.includes('coloured-printing'), false);
  assert.equal(DISBURSEMENT_TYPES.includes('Black and White'), false);
  assert.equal(DISBURSEMENT_TYPES.includes('black& white-prinitng'), false);

  for (const typeOption of [
    'Edit',
    'all colors-printing',
    'black & white-printing',
    'Colour Printing',
    'Email',
    'Scanned',
    'Court Filing Fee',
    'Stamp Duty',
    'Search Fee',
    'Travel',
    'Other',
  ] as const) {
    assert.ok(DISBURSEMENT_TYPES.includes(typeOption));
  }
  assert.equal(isColourDisbursementType('all colors-printing'), true);
  assert.equal(isColourDisbursementType('black & white-printing'), true);
  assert.equal(isColourDisbursementType('Colour Printing'), true);
  assert.equal(isColourDisbursementType('Court Filing Fee'), false);
});

test('createDefaultDisbursementRates & parseRateInput support independent per-type editable rates and direct Units * Rate calculation', () => {
  const rates = createDefaultDisbursementRates(60);
  assert.equal(rates['Edit'], '60.00');
  assert.equal(rates['all colors-printing'], '60.00');
  assert.equal(rates['black & white-printing'], '60.00');
  assert.equal(rates['Colour Printing'], '60.00');

  // Modifying one type does not mutate others
  rates['Colour Printing'] = '5.50';
  rates['black & white-printing'] = '1.25';
  rates['all colors-printing'] = '';
  rates['Edit'] = '12.00';
  assert.equal(rates['Colour Printing'], '5.50');
  assert.equal(rates['black & white-printing'], '1.25');
  assert.equal(rates['Edit'], '12.00');
  assert.equal(parseRateInput(rates['Colour Printing']), 5.5);
  assert.equal(parseRateInput(rates['black & white-printing']), 1.25);
  assert.equal(parseRateInput(rates['all colors-printing']), 0);
  assert.equal(parseRateInput(rates['Edit']), 12);

  // Direct calculation Units * Selected Type Rate (no 0.1 multiplier)
  assert.equal(calculateRateAmount(4, parseRateInput(rates['Colour Printing'])), 22);
  assert.equal(calculateRateAmount(4, parseRateInput(rates['black & white-printing'])), 5);
  assert.equal(calculateRateAmount(4, parseRateInput(rates['all colors-printing'])), 0);
  assert.equal(calculateRateAmount(3, parseRateInput(rates['Edit'])), 36);
});

test('sortEntriesChronologically and splitEntriesChronologically support ascending default and descending newest-first order', () => {
  const entries = [
    { id: 1, date: '2026-12-05' },
    { id: 2, date: '2026-12-10' },
    { id: 3, date: '2026-12-10' },
    { id: 4, date: '2026-12-01' },
  ];

  // Default ascending (oldest date first, id ascending tie-breaker)
  assert.deepEqual(
    sortEntriesChronologically(entries).map((e) => e.id),
    [4, 1, 2, 3]
  );
  // Descending (newest date first, newer id first on matching dates)
  assert.deepEqual(
    sortEntriesChronologically(entries, 'desc').map((e) => e.id),
    [3, 2, 1, 4]
  );

  // Adding a newly created middle-date entry positions accurately in both modes
  const withNewEntry = [...entries, { id: 5, date: '2026-12-07' }];
  assert.deepEqual(
    sortEntriesChronologically(withNewEntry, 'asc').map((e) => e.id),
    [4, 1, 5, 2, 3]
  );
  assert.deepEqual(
    sortEntriesChronologically(withNewEntry, 'desc').map((e) => e.id),
    [3, 2, 5, 1, 4]
  );

  const mixed = [
    {
      id: 1,
      fileId: 1,
      entryType: 'timesheet' as const,
      date: '2026-12-02',
      units: 1,
      disbursementType: null,
      disbursementSubOption: null,
      description: 'Old TS',
      amount: 60,
      createdAt: '2026-12-02',
    },
    {
      id: 2,
      fileId: 1,
      entryType: 'timesheet' as const,
      date: '2026-12-12',
      units: 1,
      disbursementType: null,
      disbursementSubOption: null,
      description: 'New TS',
      amount: 60,
      createdAt: '2026-12-12',
    },
    {
      id: 3,
      fileId: 1,
      entryType: 'disbursement' as const,
      date: '2026-12-03',
      units: 1,
      disbursementType: 'Black and White' as const,
      disbursementSubOption: null,
      description: 'Old Disp',
      amount: 10,
      createdAt: '2026-12-03',
    },
    {
      id: 4,
      fileId: 1,
      entryType: 'disbursement' as const,
      date: '2026-12-14',
      units: 1,
      disbursementType: 'Colour Printing' as const,
      disbursementSubOption: null,
      description: 'New Disp',
      amount: 20,
      createdAt: '2026-12-14',
    },
  ];

  const descTsAscDisp = splitEntriesChronologically(mixed, {
    timeSheetOrder: 'desc',
    disbursementOrder: 'asc',
  });
  assert.deepEqual(
    descTsAscDisp.timeSheetEntries.map((e) => e.id),
    [2, 1]
  );
  assert.deepEqual(
    descTsAscDisp.disbursementEntries.map((e) => e.id),
    [3, 4]
  );
});

test('formatDateDDMMYYYY formats ISO dates as DD-MM-YYYY and preserves chronological calendar date sorting', () => {
  assert.equal(formatDateDDMMYYYY('2025-02-15'), '15-02-2025');
  assert.equal(formatDateDDMMYYYY('2026-12-03T10:30:00Z'), '03-12-2026');
  assert.equal(formatDateDDMMYYYY('15-02-2025'), '15-02-2025');

  // Cross-month/cross-year dates whose DD-MM-YYYY alphabetical order would differ from calendar order
  const crossYearEntries = [
    { id: 1, date: '2026-01-05' }, // 05-01-2026
    { id: 2, date: '2025-11-01' }, // 01-11-2025
    { id: 3, date: '2025-02-15' }, // 15-02-2025
  ];

  assert.deepEqual(
    sortEntriesChronologically(crossYearEntries, 'asc').map((e) => formatDateDDMMYYYY(e.date)),
    ['15-02-2025', '01-11-2025', '05-01-2026']
  );
  assert.deepEqual(
    sortEntriesChronologically(crossYearEntries, 'desc').map((e) => formatDateDDMMYYYY(e.date)),
    ['05-01-2026', '01-11-2025', '15-02-2025']
  );

  // Also accurately parses entries if provided as DD-MM-YYYY
  const dmyEntries = [
    { id: 1, date: '05-01-2026' },
    { id: 2, date: '01-11-2025' },
    { id: 3, date: '15-02-2025' },
  ];
  assert.deepEqual(
    sortEntriesChronologically(dmyEntries, 'asc').map((e) => e.id),
    [3, 2, 1]
  );
});

test('isValidCalendarDate, parseNonNegativeNumberInput, and validateBillingEntryInputs reject impossible dates and invalid numbers', () => {
  assert.equal(isValidCalendarDate('2024-02-29'), true);
  assert.equal(isValidCalendarDate('2025-02-29'), false);
  assert.equal(isValidCalendarDate('2025-02-30'), false);
  assert.equal(isValidCalendarDate('2025-13-01'), false);
  assert.equal(isValidCalendarDate('not-a-date'), false);

  assert.equal(parseNonNegativeNumberInput('0'), 0);
  assert.equal(parseNonNegativeNumberInput('12.50'), 12.5);
  assert.equal(parseNonNegativeNumberInput('-5'), null);
  assert.equal(parseNonNegativeNumberInput('12abc'), null);
  assert.equal(parseNonNegativeNumberInput(''), null);

  assert.deepEqual(
    validateBillingEntryInputs({
      date: '2025-02-30',
      unitsRaw: '2',
      rateRaw: '600',
      description: 'Drafting',
    }),
    { error: 'Enter a valid calendar date (YYYY-MM-DD).' }
  );

  assert.deepEqual(
    validateBillingEntryInputs({
      date: '2026-04-15',
      unitsRaw: '-1',
      rateRaw: '600',
      description: 'Drafting',
    }),
    { error: 'Units must be a valid non-negative number.' }
  );

  assert.deepEqual(
    validateBillingEntryInputs({
      date: '2026-04-15',
      unitsRaw: '2',
      rateRaw: '600',
      description: '  Court Mention  ',
    }),
    { units: 2, rate: 600, flatAmount: null, description: 'Court Mention' }
  );
});

test('calculateDueDateFromTerms handles leap years and cross-month boundaries without timezone drift', () => {
  assert.equal(calculateDueDateFromTerms('2024-02-20', 'Net 14'), '2024-03-05');
  assert.equal(calculateDueDateFromTerms('2025-02-20', 'Net 14'), '2025-03-06');
  assert.equal(calculateDueDateFromTerms('2026-12-25', 'Net 14'), '2027-01-08');
});

test('buildWorkspaceBackupJson/Csv and parseAndValidateBackupJson/Csv round-trip safely and reject malformed backups', () => {
  const clients: ClientProfile[] = [
    {
      id: 1,
      name: 'PNG Power Ltd',
      billingAddress: 'Port Moresby, NCD',
      email: 'accounts@pngpower.example',
      phone: '+675 324 3000',
      gstApplicable: true,
      gstRate: 0.1,
      paymentTerms: 'Net 14',
      defaultHourlyRate: 60,
      feeArrangement: 'Hourly (6-min units)',
      createdAt: '2026-01-10',
    },
  ];
  const files: BillingFile[] = [
    {
      id: 10,
      title: 'Matter 2026-10',
      fixedUnitRate: 60,
      createdAt: '2026-01-10',
      clientId: 1,
      clientName: 'PNG Power Ltd',
      retainerBalance: 500,
      gstApplicable: true,
      gstRate: 0.1,
      paymentTerms: 'Net 14',
      entries: [
        {
          id: 100,
          fileId: 10,
          entryType: 'timesheet',
          date: '2026-01-12',
          units: 5,
          disbursementType: null,
          disbursementSubOption: null,
          description: 'Reviewing pleadings, briefs & "evidence"',
          amount: 300,
          createdAt: '2026-01-12',
          billingStatus: 'unbilled',
        },
        {
          id: 101,
          fileId: 10,
          entryType: 'disbursement',
          date: '2026-01-13',
          units: 10,
          disbursementType: 'black & white-printing',
          disbursementSubOption: null,
          description: 'Bundle printing',
          receiptRef: 'RCP-77',
          amount: 50,
          createdAt: '2026-01-13',
          billingStatus: 'unbilled',
        },
      ],
    },
  ];
  const invoices: InvoiceRecord[] = [
    {
      id: 20,
      fileId: 10,
      matterTitle: 'Matter 2026-10',
      invoiceNumber: 'INV-2026-0001',
      status: 'approved',
      issueDate: '2026-01-15',
      dueDate: '2026-01-29',
      paymentTerms: 'Net 14',
      clientName: 'PNG Power Ltd',
      clientAddress: 'Port Moresby, NCD',
      clientEmail: 'accounts@pngpower.example',
      clientPhone: '+675 324 3000',
      courtReference: 'WS 10/2026',
      opposingParty: 'Defendant Co',
      feeArrangement: 'Hourly (6-min units)',
      agreedRate: 60,
      professionalFeesSubtotal: 300,
      discountAmount: 0,
      gstApplicable: true,
      gstRate: 0.1,
      gstAmount: 30,
      disbursementsSubtotal: 50,
      invoiceTotal: 380,
      retainerApplied: 200,
      balanceDue: 180,
      remainingRetainer: 300,
      lineItems: [
        {
          entryId: 100,
          entryType: 'timesheet',
          date: '2026-01-12',
          units: 5,
          description: 'Reviewing pleadings',
          amount: 300,
        },
      ],
      sentVia: 'email',
      notes: 'Thank you',
      createdAt: '2026-01-15',
    },
  ];

  const jsonBackup = buildWorkspaceBackupJson({
    accountName: 'Cherake Lawyers',
    clients,
    files,
    invoices,
  });
  const jsonParsed = parseAndValidateBackupJson(jsonBackup);
  assert.equal(jsonParsed.ok, true);
  if (jsonParsed.ok) {
    assert.equal(jsonParsed.data.clients.length, 1);
    assert.equal(jsonParsed.data.files[0].entries.length, 2);
    assert.equal(jsonParsed.data.invoices[0].invoiceNumber, 'INV-2026-0001');
  }

  const csvBackup = buildWorkspaceBackupCsv({ clients, files, invoices });
  const csvParsed = parseAndValidateBackupCsv(csvBackup);
  assert.equal(csvParsed.ok, true);
  if (csvParsed.ok) {
    assert.equal(csvParsed.data.clients.length, 1);
    assert.equal(csvParsed.data.files.length, 1);
    assert.equal(csvParsed.data.files[0].entries.length, 2);
    assert.equal(
      csvParsed.data.files[0].entries[0].description,
      'Reviewing pleadings, briefs & "evidence"'
    );
    assert.equal(csvParsed.data.invoices[0].lineItems.length, 1);
  }

  const badJson = parseAndValidateBackupJson('{"format":"wrong","schemaVersion":1}');
  assert.equal(badJson.ok, false);

  const badDateJson = parseAndValidateBackupJson(
    jsonBackup.replace('2026-01-12', '2025-02-30')
  );
  assert.equal(badDateJson.ok, false);

  const badCsv = parseAndValidateBackupCsv('Not,A,Valid,Backup,Header\n1,2,3,4,5');
  assert.equal(badCsv.ok, false);
});

test('buildDescriptionPhraseIndex & matchDescriptionSuggestions isolate entryType, rank by frequency and recency, and support partial words', () => {
  const sampleFiles: Pick<BillingFile, 'entries'>[] = [
    {
      entries: [
        {
          id: 1,
          fileId: 1,
          entryType: 'timesheet',
          date: '2026-01-10',
          units: 2,
          disbursementType: null,
          disbursementSubOption: null,
          description: 'Appeared in National Court for mention',
          amount: 120,
          createdAt: '2026-01-10T09:00:00Z',
        },
        {
          id: 2,
          fileId: 1,
          entryType: 'timesheet',
          date: '2026-01-12',
          units: 1,
          disbursementType: null,
          disbursementSubOption: null,
          description: 'Reviewed court submissions',
          amount: 60,
          createdAt: '2026-01-12T10:00:00Z',
        },
        {
          id: 3,
          fileId: 1,
          entryType: 'timesheet',
          date: '2026-01-18',
          units: 2,
          disbursementType: null,
          disbursementSubOption: null,
          description: 'appeared in national court for mention',
          amount: 120,
          createdAt: '2026-01-18T11:00:00Z',
        },
        {
          id: 4,
          fileId: 1,
          entryType: 'timesheet',
          date: '2026-02-01',
          units: 3,
          disbursementType: null,
          disbursementSubOption: null,
          description: 'Drafted court summons',
          amount: 180,
          createdAt: '2026-02-01T14:00:00Z',
        },
        {
          id: 5,
          fileId: 1,
          entryType: 'disbursement',
          date: '2026-02-02',
          units: 1,
          disbursementType: 'Court Filing Fee',
          disbursementSubOption: null,
          description: 'National Court filing fee receipt',
          amount: 150,
          createdAt: '2026-02-02T10:00:00Z',
        },
      ],
    },
  ];

  const tsIndex = buildDescriptionPhraseIndex(sampleFiles, 'timesheet');
  assert.equal(tsIndex.length, 3);
  // Highest frequency (count = 2) ranks first, adopting newest casing
  assert.equal(tsIndex[0].phrase, 'appeared in national court for mention');
  assert.equal(tsIndex[0].count, 2);
  // Among equal frequency (count = 1), more recent date (2026-02-01) ranks above 2026-01-12
  assert.equal(tsIndex[1].phrase, 'Drafted court summons');
  assert.equal(tsIndex[2].phrase, 'Reviewed court submissions');

  // Entry-type isolation: disbursement descriptions do not leak into timesheet suggestions
  const tsMatches = matchDescriptionSuggestions(tsIndex, 'court');
  assert.deepEqual(
    tsMatches.map((m) => m.phrase),
    [
      'appeared in national court for mention',
      'Drafted court summons',
      'Reviewed court submissions',
    ]
  );

  // Partial multi-word token matching
  const partialMatches = matchDescriptionSuggestions(tsIndex, 'nat ment');
  assert.deepEqual(
    partialMatches.map((m) => m.phrase),
    ['appeared in national court for mention']
  );

  // Exact identical match (case-insensitive) is excluded so accepted value does not re-prompt unnecessarily
  assert.deepEqual(
    matchDescriptionSuggestions(tsIndex, 'Drafted court summons').map((m) => m.phrase),
    []
  );
  assert.deepEqual(matchDescriptionSuggestions(tsIndex, '   '), []);

  // Disbursement index isolates disbursement descriptions only
  const dispIndex = buildDescriptionPhraseIndex(sampleFiles, 'disbursement');
  assert.deepEqual(
    matchDescriptionSuggestions(dispIndex, 'court').map((m) => m.phrase),
    ['National Court filing fee receipt']
  );
});

test('recalculateTimeSheetEntriesByRate updates unit-based timesheets while preserving flat-fee and disbursement entries', () => {
  const entries: BillingFile['entries'] = [
    {
      id: 1,
      fileId: 10,
      entryType: 'timesheet',
      date: '2026-03-01',
      units: 3,
      disbursementType: null,
      disbursementSubOption: null,
      description: 'Drafted affidavit',
      amount: 180,
      createdAt: '2026-03-01',
      isFlatFee: false,
    },
    {
      id: 2,
      fileId: 10,
      entryType: 'timesheet',
      date: '2026-03-02',
      units: 1,
      disbursementType: null,
      disbursementSubOption: null,
      description: 'Fixed consultation fee',
      amount: 500,
      createdAt: '2026-03-02',
      isFlatFee: true,
    },
    {
      id: 3,
      fileId: 10,
      entryType: 'timesheet',
      date: '2026-03-03',
      units: 0,
      disbursementType: null,
      disbursementSubOption: null,
      description: 'Legacy flat appearance fee',
      amount: 350,
      createdAt: '2026-03-03',
    },
    {
      id: 4,
      fileId: 10,
      entryType: 'disbursement',
      date: '2026-03-04',
      units: 2,
      disbursementType: 'Court Filing Fee',
      disbursementSubOption: null,
      description: 'Filing fee',
      amount: 150,
      createdAt: '2026-03-04',
    },
  ];

  assert.equal(isExplicitFlatFeeEntry(entries[0]), false);
  assert.equal(isExplicitFlatFeeEntry(entries[1]), true);
  assert.equal(isExplicitFlatFeeEntry(entries[2]), true);
  assert.equal(isExplicitFlatFeeEntry(entries[3]), false);

  const updated = recalculateTimeSheetEntriesByRate(entries, 85);
  assert.equal(updated[0].amount, 255); // 3 * 85
  assert.equal(updated[1].amount, 500); // explicit flat fee preserved
  assert.equal(updated[2].amount, 350); // 0-unit flat fee preserved
  assert.equal(updated[3].amount, 150); // disbursement untouched
  assert.equal(calculateFileTotal(updated), 1255);

  const updatedAll = recalculateTimeSheetEntriesByRate(entries, 85, { includeFlatFee: true });
  assert.equal(updatedAll[1].amount, 85);
});

test('calculateBookKeepingSummary computes totalPaid, remainingBalance, and paymentStatus accurately', () => {
  assert.deepEqual(calculateBookKeepingSummary(5000, []), {
    totalAgreedFee: 5000,
    totalPaid: 0,
    remainingBalance: 5000,
    paymentStatus: 'Unpaid',
  });

  assert.deepEqual(calculateBookKeepingSummary(5000, [{ amount: 1500.25 }, { amount: 1000 }]), {
    totalAgreedFee: 5000,
    totalPaid: 2500.25,
    remainingBalance: 2499.75,
    paymentStatus: 'Partial',
  });

  assert.deepEqual(calculateBookKeepingSummary(5000, [{ amount: 3000 }, { amount: 2000 }]), {
    totalAgreedFee: 5000,
    totalPaid: 5000,
    remainingBalance: 0,
    paymentStatus: 'Paid in Full',
  });

  assert.deepEqual(calculateBookKeepingSummary(5000, [{ amount: 5500 }]), {
    totalAgreedFee: 5000,
    totalPaid: 5500,
    remainingBalance: -500,
    paymentStatus: 'Overpaid',
  });
});



