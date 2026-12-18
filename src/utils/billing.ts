export type EntryType = 'timesheet' | 'disbursement';
export type DisbursementType =
  | 'Edit'
  | 'all colors-printing'
  | 'black & white-printing'
  | 'Colour Printing'
  | 'Email'
  | 'Scanned'
  | 'Court Filing Fee'
  | 'Stamp Duty'
  | 'Search Fee'
  | 'Travel'
  | 'Other'
  | 'Printing'
  | 'All Colours'
  | 'Black and White'
  | 'coloured-printing'
  | 'black& white-prinitng';
export type PrintingSubOption = 'Black & White Printing' | 'Colored Printing';
export type BillingStatus = 'unbilled' | 'invoiced';
export type EntrySourceApp = 'web' | 'companion';
export type InvoiceStatus = 'draft' | 'approved' | 'sent';
export type DateSortOrder = 'asc' | 'desc';

export const COLOUR_DISBURSEMENT_TYPES: readonly DisbursementType[] = [
  'all colors-printing',
  'black & white-printing',
  'Colour Printing',
];

export const DISBURSEMENT_TYPES: DisbursementType[] = [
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
];
export const PRINTING_SUB_OPTIONS: PrintingSubOption[] = [
  'Black & White Printing',
  'Colored Printing',
];
export const EMAIL_SUB_OPTION = 'Email Printed';
export const SCANNED_SUB_OPTION = 'Scanned and Printed';

export const STANDARD_LEGAL_NARRATIVES = [
  'Drafting Statement of Claim',
  'Client Conference',
  'Court Mention',
  'Reviewing Correspondence',
] as const;

export interface ServiceChipPreset {
  label: string;
  entryType: EntryType;
  units: number;
  description: string;
  disbursementType?: DisbursementType;
  amount?: number;
}

export const QUICK_SERVICE_CHIPS: ServiceChipPreset[] = [
  {
    label: '6-min Unit (0.1 hr)',
    entryType: 'timesheet',
    units: 1,
    description: 'Reviewing Correspondence',
  },
  {
    label: '30-min Conference (0.5 hr)',
    entryType: 'timesheet',
    units: 5,
    description: 'Client Conference',
  },
  {
    label: '1 hr Court Mention (1.0 hr)',
    entryType: 'timesheet',
    units: 10,
    description: 'Court Mention',
  },
  {
    label: 'Court Filing Fee (K150)',
    entryType: 'disbursement',
    units: 1,
    description: 'National Court filing fee',
    disbursementType: 'Court Filing Fee',
    amount: 150,
  },
  {
    label: 'Search Fee (K50)',
    entryType: 'disbursement',
    units: 1,
    description: 'Registry / company search fee',
    disbursementType: 'Search Fee',
    amount: 50,
  },
  {
    label: 'Stamp Duty (K100)',
    entryType: 'disbursement',
    units: 1,
    description: 'Stamp duty payment',
    disbursementType: 'Stamp Duty',
    amount: 100,
  },
];

export const PAYMENT_TERM_OPTIONS = ['Net 7', 'Net 14', 'Net 30', 'Due on Receipt'] as const;
export const FEE_ARRANGEMENT_OPTIONS = [
  'Hourly (6-min units)',
  'Fixed / Package Fee',
  'Retainer Drawdown',
] as const;

const KNOWN_SUB_OPTIONS = [
  'Black & White Printing',
  'Colored Printing',
  'Email Printed',
  'Scanned and Printed',
];

export interface ClientProfile {
  id: number;
  name: string;
  billingAddress: string;
  email: string;
  phone: string;
  gstApplicable: boolean;
  gstRate: number;
  paymentTerms: string;
  defaultHourlyRate: number;
  feeArrangement: string;
  createdAt: string;
}

export interface BillingEntry {
  id: number;
  fileId: number;
  entryType: EntryType;
  date: string;
  units: number;
  disbursementType: DisbursementType | null;
  disbursementSubOption: string | null;
  description: string;
  amount: number;
  createdAt: string;
  billingStatus?: BillingStatus;
  invoiceId?: number | null;
  receiptRef?: string;
  sourceApp?: EntrySourceApp;
  externalSyncId?: string | null;
  employeeName?: string;
  updatedAt?: string;
  isFlatFee?: boolean;
}

export interface BillingFile {
  id: number;
  title: string;
  fixedUnitRate: number;
  createdAt: string;
  entries: BillingEntry[];
  clientId?: number | null;
  clientName?: string;
  clientAddress?: string;
  clientEmail?: string;
  clientPhone?: string;
  courtReference?: string;
  opposingParty?: string;
  feeArrangement?: string;
  gstApplicable?: boolean;
  gstRate?: number;
  paymentTerms?: string;
  retainerBalance?: number;
  isActive?: boolean;
}

export interface InvoiceLineItem {
  entryId?: number | null;
  entryType: EntryType;
  date: string;
  units: number;
  disbursementType?: DisbursementType | null;
  description: string;
  receiptRef?: string;
  amount: number;
}

export interface InvoiceRecord {
  id: number;
  fileId: number;
  matterTitle: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  paymentTerms: string;
  clientName: string;
  clientAddress: string;
  clientEmail: string;
  clientPhone: string;
  courtReference: string;
  opposingParty: string;
  feeArrangement: string;
  agreedRate: number;
  professionalFeesSubtotal: number;
  discountAmount: number;
  gstApplicable: boolean;
  gstRate: number;
  gstAmount: number;
  disbursementsSubtotal: number;
  invoiceTotal: number;
  retainerApplied: number;
  balanceDue: number;
  remainingRetainer: number;
  lineItems: InvoiceLineItem[];
  sentVia: string;
  notes: string;
  createdAt: string;
}

export interface SearchMatchEntry {
  fileId: number;
  fileTitle: string;
  entry: BillingEntry;
}

export interface InvoiceTotalsBreakdown {
  professionalFeesSubtotal: number;
  discountAmount: number;
  taxableFees: number;
  gstAmount: number;
  disbursementsSubtotal: number;
  invoiceTotal: number;
  retainerApplied: number;
  balanceDue: number;
  remainingRetainer: number;
}

export type BookKeepingPaymentStatus = 'Paid in Full' | 'Overpaid' | 'Partial' | 'Unpaid';

export interface BookKeepingEntry {
  id: number;
  recordId: number;
  date: string;
  receiptReference: string;
  paymentMethod: string;
  amount: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface BookKeepingRecord {
  id: number;
  clientName: string;
  matterReference: string;
  phone: string;
  email: string;
  address: string;
  totalAgreedFee: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
  entries: BookKeepingEntry[];
}

export interface BookKeepingSummary {
  totalAgreedFee: number;
  totalPaid: number;
  remainingBalance: number;
  paymentStatus: BookKeepingPaymentStatus;
}

export function roundMoney(value: number): number {
  const safe = Number.isFinite(value) ? value : 0;
  return Math.round(safe * 100) / 100;
}

export function formatPGK(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `PGK (K) ${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function hoursToSixMinuteUnits(hours: number): number {
  const safeHours = Number.isFinite(hours) && hours >= 0 ? hours : 0;
  return Math.round(safeHours * 10 * 100) / 100;
}

export function sixMinuteUnitsToHours(units: number): number {
  const safeUnits = Number.isFinite(units) && units >= 0 ? units : 0;
  return Math.round((safeUnits / 10) * 100) / 100;
}

export function calculateRateAmount(units: number, fixedUnitRate: number): number {
  const safeUnits = Number.isFinite(units) && units >= 0 ? units : 0;
  const safeRate = Number.isFinite(fixedUnitRate) && fixedUnitRate >= 0 ? fixedUnitRate : 0;
  return Math.round(safeUnits * safeRate * 100) / 100;
}

export function isColourDisbursementType(type: DisbursementType): boolean {
  return (
    type === 'all colors-printing' ||
    type === 'black & white-printing' ||
    type === 'Colour Printing'
  );
}

export function createDefaultDisbursementRates(baseRate = 60): Record<DisbursementType, string> {
  const safe = Number.isFinite(baseRate) && baseRate >= 0 ? baseRate : 0;
  const formatted = safe.toFixed(2);
  const rates = DISBURSEMENT_TYPES.reduce((acc, typeOption) => {
    acc[typeOption] = formatted;
    return acc;
  }, {} as Record<DisbursementType, string>);
  rates['Printing'] = formatted;
  rates['All Colours'] = formatted;
  rates['Black and White'] = formatted;
  rates['coloured-printing'] = formatted;
  rates['black& white-prinitng'] = formatted;
  return rates;
}

export function isValidCalendarDate(rawDate: unknown): boolean {
  if (typeof rawDate !== 'string') return false;
  const trimmed = rawDate.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() + 1 === month &&
    dt.getUTCDate() === day
  );
}

export function parseNonNegativeNumberInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

export function parseRateInput(raw: string): number {
  const parsed = parseNonNegativeNumberInput(raw);
  return parsed ?? 0;
}

export function calculateSixMinuteRateAmount(units: number, hourlyRate: number): number {
  const safeUnits = Number.isFinite(units) && units >= 0 ? units : 0;
  const safeRate = Number.isFinite(hourlyRate) && hourlyRate >= 0 ? hourlyRate : 0;
  return roundMoney(safeUnits * safeRate * 0.1);
}

export function deriveUnitRateFromEntry(
  amount: number,
  units: number,
  fallbackRate = 60
): number {
  if (Number.isFinite(units) && units > 0 && Number.isFinite(amount) && amount >= 0) {
    return roundMoney(amount / units);
  }
  return roundMoney(Number.isFinite(fallbackRate) && fallbackRate >= 0 ? fallbackRate : 0);
}

export function isExplicitFlatFeeEntry(entry: BillingEntry): boolean {
  return Boolean(entry.isFlatFee) || (entry.entryType === 'timesheet' && entry.units === 0 && entry.amount > 0);
}

export function recalculateTimeSheetEntriesByRate(
  entries: readonly BillingEntry[],
  newUnitRate: number,
  options?: { includeFlatFee?: boolean }
): BillingEntry[] {
  const safeRate = roundMoney(Number.isFinite(newUnitRate) && newUnitRate >= 0 ? newUnitRate : 0);
  const includeFlatFee = Boolean(options?.includeFlatFee);
  return entries.map((entry) => {
    if (entry.entryType !== 'timesheet') return entry;
    if (!includeFlatFee && isExplicitFlatFeeEntry(entry)) return entry;
    return {
      ...entry,
      amount: calculateRateAmount(entry.units, safeRate),
    };
  });
}

export function calculateBookKeepingSummary(
  totalAgreedFee: number,
  entries: readonly Pick<BookKeepingEntry, 'amount'>[]
): BookKeepingSummary {
  const agreed = roundMoney(Number.isFinite(totalAgreedFee) && totalAgreedFee >= 0 ? totalAgreedFee : 0);
  const totalPaid = roundMoney(
    entries.reduce((sum, item) => sum + (Number.isFinite(item.amount) && item.amount >= 0 ? item.amount : 0), 0)
  );
  const remainingBalance = roundMoney(agreed - totalPaid);
  let paymentStatus: BookKeepingPaymentStatus = 'Unpaid';
  if (agreed === 0 && totalPaid === 0) {
    paymentStatus = 'Unpaid';
  } else if (totalPaid > agreed && agreed > 0) {
    paymentStatus = 'Overpaid';
  } else if (totalPaid >= agreed && totalPaid > 0) {
    paymentStatus = 'Paid in Full';
  } else if (totalPaid > 0) {
    paymentStatus = 'Partial';
  }
  return {
    totalAgreedFee: agreed,
    totalPaid,
    remainingBalance,
    paymentStatus,
  };
}

export function calculateInvoiceBreakdown(params: {
  professionalFeesSubtotal: number;
  disbursementsSubtotal: number;
  discountAmount?: number;
  gstApplicable?: boolean;
  gstRate?: number;
  retainerBalance?: number;
}): InvoiceTotalsBreakdown {
  const rawFees = Number.isFinite(params.professionalFeesSubtotal)
    ? params.professionalFeesSubtotal
    : 0;
  const rawDisb = Number.isFinite(params.disbursementsSubtotal)
    ? params.disbursementsSubtotal
    : 0;
  const rawDiscInput = Number.isFinite(params.discountAmount ?? 0)
    ? (params.discountAmount ?? 0)
    : 0;
  const rawGstInput = Number.isFinite(params.gstRate ?? 0.1) ? (params.gstRate ?? 0.1) : 0.1;
  const rawRetainerInput = Number.isFinite(params.retainerBalance ?? 0)
    ? (params.retainerBalance ?? 0)
    : 0;

  const professionalFeesSubtotal = roundMoney(Math.max(0, rawFees));
  const disbursementsSubtotal = roundMoney(Math.max(0, rawDisb));
  const discountAmount = roundMoney(Math.min(professionalFeesSubtotal, Math.max(0, rawDiscInput)));
  const taxableFees = roundMoney(Math.max(0, professionalFeesSubtotal - discountAmount));
  const gstApplicable = params.gstApplicable ?? true;
  const gstRate = Math.min(1, Math.max(0, rawGstInput));
  const gstAmount = gstApplicable ? roundMoney(taxableFees * gstRate) : 0;
  const invoiceTotal = roundMoney(taxableFees + gstAmount + disbursementsSubtotal);
  const availableRetainer = roundMoney(Math.max(0, rawRetainerInput));
  const retainerApplied = roundMoney(Math.min(availableRetainer, invoiceTotal));
  const balanceDue = roundMoney(Math.max(0, invoiceTotal - retainerApplied));
  const remainingRetainer = roundMoney(Math.max(0, availableRetainer - retainerApplied));

  return {
    professionalFeesSubtotal,
    discountAmount,
    taxableFees,
    gstAmount,
    disbursementsSubtotal,
    invoiceTotal,
    retainerApplied,
    balanceDue,
    remainingRetainer,
  };
}

function isoToUtcMs(isoDate: string): number | null {
  if (!isValidCalendarDate(isoDate)) return null;
  const year = Number(isoDate.slice(0, 4));
  const month = Number(isoDate.slice(5, 7));
  const day = Number(isoDate.slice(8, 10));
  return Date.UTC(year, month - 1, day);
}

export function calculateDueDateFromTerms(issueDateIso: string, paymentTerms: string): string {
  const match = paymentTerms.match(/(\d+)/);
  const days = match ? Number(match[1]) : paymentTerms.toLowerCase().includes('receipt') ? 0 : 14;
  const baseMs = isoToUtcMs(issueDateIso);
  if (baseMs === null || !Number.isFinite(days) || days < 0) return issueDateIso;
  const due = new Date(baseMs + Math.round(days) * 24 * 60 * 60 * 1000);
  const y = due.getUTCFullYear();
  const m = String(due.getUTCMonth() + 1).padStart(2, '0');
  const d = String(due.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getUnbilledEntries(entries: readonly BillingEntry[]): BillingEntry[] {
  return sortEntriesChronologically(entries).filter(
    (entry) => (entry.billingStatus ?? 'unbilled') === 'unbilled'
  );
}

export function parseCalendarDateKey(rawDate: string): number | null {
  const trimmed = rawDate.trim();
  if (!trimmed) return null;
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|T|\s)/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (
      dt.getUTCFullYear() === year &&
      dt.getUTCMonth() + 1 === month &&
      dt.getUTCDate() === day
    ) {
      return year * 10000 + month * 100 + day;
    }
    return null;
  }
  const dmyMatch = trimmed.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (
      dt.getUTCFullYear() === year &&
      dt.getUTCMonth() + 1 === month &&
      dt.getUTCDate() === day
    ) {
      return year * 10000 + month * 100 + day;
    }
    return null;
  }
  const parsedMs = Date.parse(trimmed);
  if (Number.isFinite(parsedMs)) {
    const dt = new Date(parsedMs);
    return dt.getUTCFullYear() * 10000 + (dt.getUTCMonth() + 1) * 100 + dt.getUTCDate();
  }
  return null;
}

export function formatDateDDMMYYYY(rawDate: string): string {
  const trimmed = rawDate.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|T|\s)/);
  if (isoMatch) {
    const year = isoMatch[1];
    const month = isoMatch[2].padStart(2, '0');
    const day = isoMatch[3].padStart(2, '0');
    return `${day}-${month}-${year}`;
  }
  const dmyMatch = trimmed.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    return `${day}-${month}-${year}`;
  }
  return trimmed;
}

export function sortEntriesChronologically<T extends { date: string; id: number }>(
  entries: readonly T[],
  order: DateSortOrder = 'asc'
): T[] {
  return [...entries].sort((a, b) => {
    const keyA = parseCalendarDateKey(a.date);
    const keyB = parseCalendarDateKey(b.date);
    const dateCompare =
      keyA !== null && keyB !== null ? keyA - keyB : a.date.localeCompare(b.date);
    if (dateCompare !== 0) {
      return order === 'desc' ? -dateCompare : dateCompare;
    }
    return order === 'desc' ? b.id - a.id : a.id - b.id;
  });
}

export function splitEntriesChronologically(
  entries: readonly BillingEntry[],
  options?: { timeSheetOrder?: DateSortOrder; disbursementOrder?: DateSortOrder }
): {
  timeSheetEntries: BillingEntry[];
  disbursementEntries: BillingEntry[];
  timeSheetTotal: number;
  disbursementTotal: number;
} {
  const timeSheetOrder = options?.timeSheetOrder ?? 'asc';
  const disbursementOrder = options?.disbursementOrder ?? 'asc';
  const timeSheetEntries = sortEntriesChronologically(
    entries.filter((entry) => entry.entryType === 'timesheet'),
    timeSheetOrder
  );
  const disbursementEntries = sortEntriesChronologically(
    entries.filter((entry) => entry.entryType === 'disbursement'),
    disbursementOrder
  );
  return {
    timeSheetEntries,
    disbursementEntries,
    timeSheetTotal: calculateFileTotal(timeSheetEntries),
    disbursementTotal: calculateFileTotal(disbursementEntries),
  };
}

export function stripKnownSubOptions(description: string): string {
  let cleaned = description;
  for (const tag of KNOWN_SUB_OPTIONS) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleaned = cleaned.replace(new RegExp(`\\s*-\\s*${escaped}\\b`, 'g'), '');
    cleaned = cleaned.replace(new RegExp(`\\b${escaped}\\s*-\\s*`, 'g'), '');
    cleaned = cleaned.replace(new RegExp(`\\b${escaped}\\b`, 'g'), '');
  }
  return cleaned.replace(/\s{2,}/g, ' ').replace(/^\s*-\s*|\s*-\s*$/g, '').trim();
}

export function applyDisbursementSubOption(
  description: string,
  subOption: string | null
): string {
  const baseText = stripKnownSubOptions(description);
  if (!subOption) {
    return baseText;
  }
  if (!baseText) {
    return subOption;
  }
  return `${baseText} - ${subOption}`;
}

export function calculateFileTotal(entries: readonly Pick<BillingEntry, 'amount'>[]): number {
  const sum = entries.reduce(
    (acc, entry) => acc + (Number.isFinite(entry.amount) ? entry.amount : 0),
    0
  );
  return Math.round(sum * 100) / 100;
}

export function calculateCombinedTotal(
  files: readonly { entries: readonly Pick<BillingEntry, 'amount'>[] }[]
): number {
  const sum = files.reduce((acc, file) => acc + calculateFileTotal(file.entries), 0);
  return Math.round(sum * 100) / 100;
}

export function searchBillingData(
  files: readonly BillingFile[],
  rawQuery: string
): {
  matchingFiles: BillingFile[];
  matchingEntries: SearchMatchEntry[];
} {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return {
      matchingFiles: [...files],
      matchingEntries: [],
    };
  }

  const matchingEntries: SearchMatchEntry[] = [];
  const matchingFiles: BillingFile[] = [];

  for (const file of files) {
    const matterText = [
      file.title,
      file.clientName ?? '',
      file.courtReference ?? '',
      file.opposingParty ?? '',
    ]
      .join(' ')
      .toLowerCase();
    const fileTitleMatches = matterText.includes(query);
    const fileEntriesMatching: BillingEntry[] = [];

    for (const entry of file.entries) {
      const entryText = [
        entry.description,
        entry.date,
        entry.entryType === 'timesheet' ? 'time sheet' : 'disbursement',
        entry.disbursementType ?? '',
        entry.disbursementSubOption ?? '',
        entry.receiptRef ?? '',
      ]
        .join(' ')
        .toLowerCase();

      if (entryText.includes(query)) {
        fileEntriesMatching.push(entry);
        matchingEntries.push({
          fileId: file.id,
          fileTitle: file.title,
          entry,
        });
      }
    }

    if (fileTitleMatches || fileEntriesMatching.length > 0) {
      matchingFiles.push(file);
    }
  }

  return { matchingFiles, matchingEntries };
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function buildKumulsoftCsv(invoices: readonly InvoiceRecord[]): string {
  const headers = [
    'InvoiceNumber',
    'Status',
    'IssueDate',
    'DueDate',
    'PaymentTerms',
    'ClientName',
    'ClientAddress',
    'ClientEmail',
    'MatterTitle',
    'CourtReference',
    'OpposingParty',
    'ItemCategory',
    'ItemDate',
    'Description',
    'ReceiptReference',
    'Quantity',
    'UnitRatePGK',
    'LineAmountPGK',
    'TaxCode',
    'GSTAmountPGK',
    'DiscountPGK',
    'InvoiceTotalPGK',
    'RetainerAppliedPGK',
    'BalanceDuePGK',
    'Currency',
  ];

  const rows: string[] = [headers.join(',')];
  for (const inv of invoices) {
    const feeItems = inv.lineItems.filter((li) => li.entryType === 'timesheet');
    const dispItems = inv.lineItems.filter((li) => li.entryType === 'disbursement');
    const allItems =
      inv.lineItems.length > 0
        ? inv.lineItems
        : [
            {
              entryType: 'timesheet' as const,
              date: inv.issueDate,
              units: 1,
              description: inv.matterTitle,
              receiptRef: '',
              amount: inv.professionalFeesSubtotal,
            },
          ];

    const totalFeeBase = feeItems.reduce((s, li) => s + li.amount, 0);

    allItems.forEach((item, index) => {
      const isFee = item.entryType === 'timesheet';
      const lineGst =
        isFee && inv.gstApplicable && totalFeeBase > 0
          ? roundMoney((item.amount / totalFeeBase) * inv.gstAmount)
          : isFee && inv.gstApplicable && feeItems.length === 0
            ? inv.gstAmount
            : 0;
      const unitRate = item.units > 0 ? roundMoney(item.amount / item.units) : item.amount;

      const row = [
        inv.invoiceNumber,
        inv.status.toUpperCase(),
        inv.issueDate,
        inv.dueDate,
        inv.paymentTerms,
        inv.clientName,
        inv.clientAddress,
        inv.clientEmail,
        inv.matterTitle,
        inv.courtReference,
        inv.opposingParty,
        isFee ? 'Professional Fees' : `Disbursement - ${item.disbursementType ?? 'General'}`,
        item.date,
        item.description,
        item.receiptRef ?? '',
        item.units,
        unitRate.toFixed(2),
        item.amount.toFixed(2),
        isFee && inv.gstApplicable ? `GST ${Math.round(inv.gstRate * 100)}%` : 'EXEMPT',
        lineGst.toFixed(2),
        index === 0 ? inv.discountAmount.toFixed(2) : '0.00',
        index === 0 ? inv.invoiceTotal.toFixed(2) : '',
        index === 0 ? inv.retainerApplied.toFixed(2) : '',
        index === 0 ? inv.balanceDue.toFixed(2) : '',
        'PGK',
      ].map(escapeCsvCell);

      rows.push(row.join(','));
    });

    if (dispItems.length === 0 && feeItems.length === 0 && inv.lineItems.length === 0) {
      // handled above
    }
  }

  return `\uFEFF${rows.join('\r\n')}`;
}

export function buildKumulsoftWebhookPayload(invoices: readonly InvoiceRecord[]) {
  return {
    platform: 'Kumulsoft-Accounting-Sync',
    schemaVersion: '1.0',
    currency: 'PGK',
    exportedAt: new Date().toISOString(),
    invoices: invoices.map((inv) => ({
      invoiceNumber: inv.invoiceNumber,
      status: inv.status,
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      paymentTerms: inv.paymentTerms,
      client: {
        name: inv.clientName,
        address: inv.clientAddress,
        email: inv.clientEmail,
        phone: inv.clientPhone,
      },
      matter: {
        fileId: inv.fileId,
        title: inv.matterTitle,
        courtReference: inv.courtReference,
        opposingParty: inv.opposingParty,
        feeArrangement: inv.feeArrangement,
      },
      totals: {
        professionalFeesSubtotal: inv.professionalFeesSubtotal,
        discountAmount: inv.discountAmount,
        gstApplicable: inv.gstApplicable,
        gstRate: inv.gstRate,
        gstAmount: inv.gstAmount,
        disbursementsSubtotal: inv.disbursementsSubtotal,
        invoiceTotal: inv.invoiceTotal,
        retainerApplied: inv.retainerApplied,
        balanceDue: inv.balanceDue,
        remainingRetainer: inv.remainingRetainer,
      },
      lineItems: inv.lineItems,
    })),
  };
}

export interface MonthlyIncomePoint {
  monthIndex: number;
  month: string;
  label: string;
  invoiceCount: number;
  totalAmount: number;
}

export interface MonthlyIncomeSummary {
  year: number;
  months: MonthlyIncomePoint[];
  totalIncome: number;
}

const MONTH_ABBR = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function calculateMonthlyIncomeSummary(
  invoices: readonly InvoiceRecord[],
  year = 2026
): MonthlyIncomeSummary {
  const months: MonthlyIncomePoint[] = MONTH_ABBR.map((month, idx) => ({
    monthIndex: idx,
    month,
    label: `${month} ${year}`,
    invoiceCount: 0,
    totalAmount: 0,
  }));

  let totalIncome = 0;
  for (const inv of invoices) {
    if (!isValidCalendarDate(inv.issueDate)) continue;
    const invYear = Number(inv.issueDate.slice(0, 4));
    const invMonthIdx = Number(inv.issueDate.slice(5, 7)) - 1;
    if (invYear !== year || invMonthIdx < 0 || invMonthIdx > 11) continue;
    const amount = roundMoney(Math.max(0, inv.invoiceTotal));
    months[invMonthIdx].invoiceCount += 1;
    months[invMonthIdx].totalAmount = roundMoney(months[invMonthIdx].totalAmount + amount);
    totalIncome = roundMoney(totalIncome + amount);
  }

  return { year, months, totalIncome };
}

export interface AgingBucketSummary {
  count: number;
  total: number;
}

export interface OutstandingBillsSummary {
  currentBills: AgingBucketSummary;
  over60DaysDue: AgingBucketSummary;
  over90DaysDue: AgingBucketSummary;
  overdueBills: AgingBucketSummary;
}

export function calculateOutstandingBillsSummary(
  invoices: readonly InvoiceRecord[],
  referenceDateIso = getTodayISODate()
): OutstandingBillsSummary {
  const currentBills: AgingBucketSummary = { count: 0, total: 0 };
  const over60DaysDue: AgingBucketSummary = { count: 0, total: 0 };
  const over90DaysDue: AgingBucketSummary = { count: 0, total: 0 };
  const overdueBills: AgingBucketSummary = { count: 0, total: 0 };

  const refMs = isoToUtcMs(referenceDateIso);

  for (const inv of invoices) {
    const due = roundMoney(Math.max(0, inv.balanceDue));
    if (due <= 0) continue;

    const dueMs = isoToUtcMs(inv.dueDate);
    const daysPastDue =
      refMs !== null && dueMs !== null
        ? Math.floor((refMs - dueMs) / (24 * 60 * 60 * 1000))
        : 0;

    if (daysPastDue <= 0) {
      currentBills.count += 1;
      currentBills.total = roundMoney(currentBills.total + due);
    } else {
      overdueBills.count += 1;
      overdueBills.total = roundMoney(overdueBills.total + due);

      if (daysPastDue > 90) {
        over90DaysDue.count += 1;
        over90DaysDue.total = roundMoney(over90DaysDue.total + due);
      } else if (daysPastDue > 60) {
        over60DaysDue.count += 1;
        over60DaysDue.total = roundMoney(over60DaysDue.total + due);
      }
    }
  }

  return { currentBills, over60DaysDue, over90DaysDue, overdueBills };
}

export interface EmployeeWipRow {
  employeeName: string;
  wipHours: number;
  wipAmount: number;
  unbilledCount: number;
  primaryFileId: number | null;
}

export interface EmployeesWipSummary {
  rows: EmployeeWipRow[];
  totalHours: number;
  totalAmount: number;
}

export function calculateEmployeesWipSummary(
  files: readonly BillingFile[],
  defaultEmployeeName = 'Counsel',
  searchKeyword = ''
): EmployeesWipSummary {
  const fallbackName = defaultEmployeeName.trim() || 'Counsel';
  const map = new Map<string, EmployeeWipRow>();

  for (const file of files) {
    if (file.isActive === false) continue;
    for (const entry of file.entries) {
      if ((entry.billingStatus ?? 'unbilled') !== 'unbilled') continue;
      const empName = entry.employeeName?.trim() || fallbackName;
      let existing = map.get(empName);
      if (!existing) {
        existing = {
          employeeName: empName,
          wipHours: 0,
          wipAmount: 0,
          unbilledCount: 0,
          primaryFileId: file.id,
        };
        map.set(empName, existing);
      }
      if (entry.entryType === 'timesheet') {
        existing.wipHours = roundMoney(existing.wipHours + sixMinuteUnitsToHours(entry.units));
      }
      existing.wipAmount = roundMoney(existing.wipAmount + Math.max(0, entry.amount));
      existing.unbilledCount += 1;
    }
  }

  const keyword = searchKeyword.trim().toLowerCase();
  const rows = Array.from(map.values())
    .filter((row) => !keyword || row.employeeName.toLowerCase().includes(keyword))
    .sort((a, b) => {
      if (b.wipAmount !== a.wipAmount) return b.wipAmount - a.wipAmount;
      return a.employeeName.localeCompare(b.employeeName);
    });

  const totalHours = roundMoney(rows.reduce((sum, r) => sum + r.wipHours, 0));
  const totalAmount = roundMoney(rows.reduce((sum, r) => sum + r.wipAmount, 0));

  return { rows, totalHours, totalAmount };
}

export function formatShortPGK(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `K${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getTodayISODate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface FileAmountSummary {
  fileId: number;
  fileTitle: string;
  professionalFees: number;
  timeEntryCount: number;
  timeUnitsTotal: number;
  timeHoursTotal: number;
  disbursements: number;
  disbursementEntryCount: number;
  discountAmount: number;
  gstApplicable: boolean;
  gstRate: number;
  gstAmount: number;
  grossChargeTotal: number;
  retainerBalanceAvailable: number;
  retainerApplied: number;
  remainingRetainer: number;
  netBalance: number;
}

export function calculateFileAmountSummary(
  file: BillingFile,
  fileInvoices: readonly InvoiceRecord[] = []
): FileAmountSummary {
  const split = splitEntriesChronologically(file.entries);
  const professionalFees = split.timeSheetTotal;
  const disbursements = split.disbursementTotal;
  const timeUnitsTotal = roundMoney(
    split.timeSheetEntries.reduce((sum, entry) => sum + (Number.isFinite(entry.units) ? entry.units : 0), 0)
  );
  const timeHoursTotal = sixMinuteUnitsToHours(timeUnitsTotal);

  const gstApplicable = file.gstApplicable ?? true;
  const gstRate = file.gstRate ?? 0.1;
  const retainerBalanceAvailable = roundMoney(Math.max(0, file.retainerBalance ?? 0));

  const matchingInvoices = fileInvoices.filter((inv) => inv.fileId === file.id);
  const invoicedDiscount = roundMoney(
    matchingInvoices.reduce((sum, inv) => sum + Math.max(0, inv.discountAmount), 0)
  );
  const invoicedGst = roundMoney(
    matchingInvoices.reduce((sum, inv) => sum + Math.max(0, inv.gstAmount), 0)
  );
  const invoicedTotal = roundMoney(
    matchingInvoices.reduce((sum, inv) => sum + Math.max(0, inv.invoiceTotal), 0)
  );
  const invoicedRetainerApplied = roundMoney(
    matchingInvoices.reduce((sum, inv) => sum + Math.max(0, inv.retainerApplied), 0)
  );
  const invoicedBalanceDue = roundMoney(
    matchingInvoices.reduce((sum, inv) => sum + Math.max(0, inv.balanceDue), 0)
  );

  // Sum unbilled work to calculate GST and any remaining retainer drawdown cleanly
  const unbilledEntries = file.entries.filter(
    (entry) => (entry.billingStatus ?? 'unbilled') === 'unbilled'
  );
  const unbilledFees = calculateFileTotal(
    unbilledEntries.filter((entry) => entry.entryType === 'timesheet')
  );
  const unbilledDisbursements = calculateFileTotal(
    unbilledEntries.filter((entry) => entry.entryType === 'disbursement')
  );

  const unbilledBreakdown = calculateInvoiceBreakdown({
    professionalFeesSubtotal: unbilledFees,
    disbursementsSubtotal: unbilledDisbursements,
    discountAmount: 0,
    gstApplicable,
    gstRate,
    retainerBalance: retainerBalanceAvailable,
  });

  const gstAmount = roundMoney(invoicedGst + unbilledBreakdown.gstAmount);
  const grossChargeTotal = roundMoney(invoicedTotal + unbilledBreakdown.invoiceTotal);
  const retainerApplied = roundMoney(invoicedRetainerApplied + unbilledBreakdown.retainerApplied);
  const remainingRetainer = unbilledBreakdown.remainingRetainer;
  const netBalance = roundMoney(invoicedBalanceDue + unbilledBreakdown.balanceDue);

  return {
    fileId: file.id,
    fileTitle: file.title,
    professionalFees,
    timeEntryCount: split.timeSheetEntries.length,
    timeUnitsTotal,
    timeHoursTotal,
    disbursements,
    disbursementEntryCount: split.disbursementEntries.length,
    discountAmount: invoicedDiscount,
    gstApplicable,
    gstRate,
    gstAmount,
    grossChargeTotal,
    retainerBalanceAvailable,
    retainerApplied,
    remainingRetainer,
    netBalance,
  };
}

export type FinancialTransactionCategory = 'timesheet' | 'disbursement' | 'retainer' | 'invoice';

export interface FinancialTransactionItem {
  id: string;
  date: string;
  fileId: number;
  fileTitle: string;
  clientName: string;
  category: FinancialTransactionCategory;
  categoryLabel: string;
  description: string;
  reference: string;
  status: string;
  amount: number;
  sortOrder: number;
}

export function buildFinancialTransactionsLedger(
  files: readonly BillingFile[],
  invoices: readonly InvoiceRecord[] = []
): FinancialTransactionItem[] {
  const items: FinancialTransactionItem[] = [];
  let seq = 0;

  for (const file of files) {
    const clientName = file.clientName?.trim() || 'Unassigned Client';
    for (const entry of file.entries) {
      seq += 1;
      const isTimesheet = entry.entryType === 'timesheet';
      items.push({
        id: `entry-${entry.id}`,
        date: entry.date,
        fileId: file.id,
        fileTitle: file.title,
        clientName,
        category: entry.entryType,
        categoryLabel: isTimesheet
          ? 'Time Entry'
          : entry.disbursementType
            ? `Disbursement (${entry.disbursementType})`
            : 'Disbursement',
        description: entry.description,
        reference:
          entry.receiptRef?.trim() ||
          (isTimesheet
            ? `${entry.units} unit${entry.units === 1 ? '' : 's'} (${sixMinuteUnitsToHours(entry.units).toFixed(1)}h)`
            : 'Disbursement'),
        status: (entry.billingStatus ?? 'unbilled') === 'invoiced' ? 'Billed' : 'Unbilled',
        amount: roundMoney(entry.amount),
        sortOrder: seq,
      });
    }

    const trustHeld = roundMoney(Math.max(0, file.retainerBalance ?? 0));
    if (trustHeld > 0) {
      seq += 1;
      items.push({
        id: `retainer-held-${file.id}`,
        date: file.createdAt ? file.createdAt.slice(0, 10) : getTodayISODate(),
        fileId: file.id,
        fileTitle: file.title,
        clientName,
        category: 'retainer',
        categoryLabel: 'Retainer Trust Held',
        description: 'Client trust retainer balance available',
        reference: file.courtReference?.trim() || 'Trust Account',
        status: 'Held in Trust',
        amount: trustHeld,
        sortOrder: seq,
      });
    }
  }

  for (const inv of invoices) {
    seq += 1;
    items.push({
      id: `invoice-${inv.id}`,
      date: inv.issueDate,
      fileId: inv.fileId,
      fileTitle: inv.matterTitle,
      clientName: inv.clientName || 'Unassigned Client',
      category: 'invoice',
      categoryLabel: 'Billed Amount',
      description: `${inv.invoiceNumber} — Total billed (incl. GST & disbursements)`,
      reference: inv.invoiceNumber,
      status: inv.status.toUpperCase(),
      amount: roundMoney(inv.invoiceTotal),
      sortOrder: seq,
    });

    if (inv.retainerApplied > 0) {
      seq += 1;
      items.push({
        id: `retainer-applied-${inv.id}`,
        date: inv.issueDate,
        fileId: inv.fileId,
        fileTitle: inv.matterTitle,
        clientName: inv.clientName || 'Unassigned Client',
        category: 'retainer',
        categoryLabel: 'Retainer Applied',
        description: `Trust retainer drawn down for ${inv.invoiceNumber}`,
        reference: inv.invoiceNumber,
        status: 'Applied',
        amount: roundMoney(-inv.retainerApplied),
        sortOrder: seq,
      });
    }
  }

  return items.sort((a, b) => {
    const dateCompare = b.date.localeCompare(a.date);
    if (dateCompare !== 0) return dateCompare;
    return b.sortOrder - a.sortOrder;
  });
}

export function validateBillingEntryInputs(params: {
  date: string;
  unitsRaw: string;
  rateRaw: string;
  description: string;
  isFlatFee?: boolean;
  flatAmountRaw?: string;
}): { error: string } | { units: number; rate: number; flatAmount: number | null; description: string } {
  if (!isValidCalendarDate(params.date)) {
    return { error: 'Enter a valid calendar date (YYYY-MM-DD).' };
  }
  const units = parseNonNegativeNumberInput(params.unitsRaw);
  if (units === null) {
    return { error: 'Units must be a valid non-negative number.' };
  }
  let rate = 0;
  let flatAmount: number | null = null;
  if (params.isFlatFee) {
    const parsedFlat = parseNonNegativeNumberInput(params.flatAmountRaw ?? '');
    if (parsedFlat === null) {
      return { error: 'Flat fee amount must be a valid non-negative number.' };
    }
    flatAmount = roundMoney(parsedFlat);
  } else {
    const parsedRate =
      params.rateRaw.trim() === '' ? 0 : parseNonNegativeNumberInput(params.rateRaw);
    if (parsedRate === null) {
      return { error: 'Rate must be a valid non-negative number.' };
    }
    rate = parsedRate;
  }
  const description = params.description.trim();
  if (!description) {
    return { error: 'Description is required.' };
  }
  return { units, rate, flatAmount, description };
}

export interface WorkspaceBackupPayload {
  format: 'legal-billing-backup';
  schemaVersion: 1;
  exportedAt: string;
  accountName: string;
  clients: ClientProfile[];
  files: BillingFile[];
  invoices: InvoiceRecord[];
}

const VALID_BACKUP_DISBURSEMENT_TYPES = new Set<string>([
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
  'Printing',
  'All Colours',
  'Black and White',
  'coloured-printing',
  'black& white-prinitng',
]);

function normalizeBackupDate(raw: unknown, label: string): string {
  if (typeof raw !== 'string') {
    throw new Error(`${label} has an invalid date value.`);
  }
  const trimmed = raw.trim();
  if (isValidCalendarDate(trimmed)) {
    return trimmed;
  }
  const dmy = trimmed.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (dmy) {
    const iso = `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
    if (isValidCalendarDate(iso)) return iso;
  }
  throw new Error(`${label} contains an invalid calendar date ("${trimmed}").`);
}

function requireFiniteNonNegative(raw: unknown, label: string): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
    throw new Error(`${label} must be a valid non-negative number.`);
  }
  return raw;
}

function parseCsvRows(csvText: string): string[][] {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell);
      currentCell = '';
    } else if (ch === '\r') {
      if (cleaned[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentCell);
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else if (ch === '\n') {
      currentRow.push(currentCell);
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (inQuotes) {
    throw new Error('Malformed CSV backup: unclosed quoted field.');
  }

  if (currentCell !== '' || currentRow.length > 0) {
    currentRow.push(currentCell);
    if (currentRow.some((cell) => cell !== '')) {
      rows.push(currentRow);
    }
  }
  return rows;
}

export function buildWorkspaceBackupJson(params: {
  accountName?: string;
  clients: readonly ClientProfile[];
  files: readonly BillingFile[];
  invoices: readonly InvoiceRecord[];
}): string {
  const payload: WorkspaceBackupPayload = {
    format: 'legal-billing-backup',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    accountName: params.accountName ?? '',
    clients: [...params.clients],
    files: [...params.files],
    invoices: [...params.invoices],
  };
  return JSON.stringify(payload, null, 2);
}

export function validateBackupPayloadObject(raw: unknown): WorkspaceBackupPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Backup file must contain a JSON object.');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.format !== 'legal-billing-backup') {
    throw new Error('Unsupported backup file format.');
  }
  if (obj.schemaVersion !== 1) {
    throw new Error('Unsupported backup schema version.');
  }
  if (!Array.isArray(obj.clients) || !Array.isArray(obj.files) || !Array.isArray(obj.invoices)) {
    throw new Error('Backup file is missing clients, files, or invoices arrays.');
  }

  const clients: ClientProfile[] = obj.clients.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Client record #${idx + 1} is invalid.`);
    }
    const c = item as Record<string, unknown>;
    const id = typeof c.id === 'number' && Number.isInteger(c.id) && c.id > 0 ? c.id : idx + 1;
    const name = typeof c.name === 'string' ? c.name.trim() : '';
    if (!name) throw new Error(`Client record #${idx + 1} is missing a name.`);
    const defaultHourlyRate = roundMoney(
      requireFiniteNonNegative(
        c.defaultHourlyRate ?? 60,
        `Client "${name}" default rate`
      )
    );
    const gstRate = requireFiniteNonNegative(c.gstRate ?? 0.1, `Client "${name}" GST rate`);
    if (gstRate > 1) throw new Error(`Client "${name}" GST rate exceeds 100%.`);
    return {
      id,
      name,
      billingAddress: typeof c.billingAddress === 'string' ? c.billingAddress : '',
      email: typeof c.email === 'string' ? c.email : '',
      phone: typeof c.phone === 'string' ? c.phone : '',
      gstApplicable: typeof c.gstApplicable === 'boolean' ? c.gstApplicable : true,
      gstRate,
      paymentTerms: typeof c.paymentTerms === 'string' && c.paymentTerms ? c.paymentTerms : 'Net 14',
      defaultHourlyRate,
      feeArrangement:
        typeof c.feeArrangement === 'string' && c.feeArrangement
          ? c.feeArrangement
          : 'Hourly (6-min units)',
      createdAt: typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
    };
  });

  const files: BillingFile[] = obj.files.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Billing file #${idx + 1} is invalid.`);
    }
    const f = item as Record<string, unknown>;
    const id = typeof f.id === 'number' && Number.isInteger(f.id) && f.id > 0 ? f.id : idx + 1;
    const title = typeof f.title === 'string' ? f.title.trim() : '';
    if (!title) throw new Error(`Billing file #${idx + 1} is missing a title.`);
    const fixedUnitRate = roundMoney(
      requireFiniteNonNegative(f.fixedUnitRate, `Billing file "${title}" rate`)
    );
    const retainerBalance = roundMoney(
      requireFiniteNonNegative(f.retainerBalance ?? 0, `Billing file "${title}" retainer`)
    );
    const gstRate = requireFiniteNonNegative(f.gstRate ?? 0.1, `Billing file "${title}" GST rate`);
    if (gstRate > 1) throw new Error(`Billing file "${title}" GST rate exceeds 100%.`);
    if (!Array.isArray(f.entries)) {
      throw new Error(`Billing file "${title}" is missing its entries list.`);
    }
    const entries: BillingEntry[] = f.entries.map((rawEntry, eIdx) => {
      if (!rawEntry || typeof rawEntry !== 'object') {
        throw new Error(`Entry #${eIdx + 1} in "${title}" is invalid.`);
      }
      const e = rawEntry as Record<string, unknown>;
      const entryType = e.entryType;
      if (entryType !== 'timesheet' && entryType !== 'disbursement') {
        throw new Error(`Entry #${eIdx + 1} in "${title}" has an invalid entry type.`);
      }
      const date = normalizeBackupDate(e.date, `Entry #${eIdx + 1} in "${title}"`);
      const units = requireFiniteNonNegative(e.units, `Entry #${eIdx + 1} units in "${title}"`);
      const amount = roundMoney(
        requireFiniteNonNegative(e.amount, `Entry #${eIdx + 1} amount in "${title}"`)
      );
      const description = typeof e.description === 'string' ? e.description.trim() : '';
      if (!description) {
        throw new Error(`Entry #${eIdx + 1} in "${title}" is missing a description.`);
      }
      let disbursementType: DisbursementType | null = null;
      if (entryType === 'disbursement') {
        const dt = typeof e.disbursementType === 'string' ? e.disbursementType : 'Other';
        if (!VALID_BACKUP_DISBURSEMENT_TYPES.has(dt)) {
          throw new Error(`Entry #${eIdx + 1} in "${title}" has unknown disbursement type "${dt}".`);
        }
        disbursementType = dt as DisbursementType;
      }
      return {
        id: typeof e.id === 'number' && Number.isInteger(e.id) && e.id > 0 ? e.id : eIdx + 1,
        fileId: id,
        entryType,
        date,
        units,
        disbursementType,
        disbursementSubOption:
          typeof e.disbursementSubOption === 'string' ? e.disbursementSubOption : null,
        description,
        amount,
        createdAt: typeof e.createdAt === 'string' ? e.createdAt : new Date().toISOString(),
        billingStatus: e.billingStatus === 'invoiced' ? 'invoiced' : 'unbilled',
        invoiceId:
          typeof e.invoiceId === 'number' && Number.isInteger(e.invoiceId) ? e.invoiceId : null,
        receiptRef: typeof e.receiptRef === 'string' ? e.receiptRef : '',
        sourceApp: e.sourceApp === 'companion' ? 'companion' : 'web',
        externalSyncId: typeof e.externalSyncId === 'string' ? e.externalSyncId : null,
        employeeName: typeof e.employeeName === 'string' ? e.employeeName : '',
        updatedAt: typeof e.updatedAt === 'string' ? e.updatedAt : undefined,
        isFlatFee: Boolean(e.isFlatFee),
      };
    });

    return {
      id,
      title,
      fixedUnitRate,
      createdAt: typeof f.createdAt === 'string' ? f.createdAt : new Date().toISOString(),
      entries,
      clientId: typeof f.clientId === 'number' && Number.isInteger(f.clientId) ? f.clientId : null,
      clientName: typeof f.clientName === 'string' ? f.clientName : '',
      clientAddress: typeof f.clientAddress === 'string' ? f.clientAddress : '',
      clientEmail: typeof f.clientEmail === 'string' ? f.clientEmail : '',
      clientPhone: typeof f.clientPhone === 'string' ? f.clientPhone : '',
      courtReference: typeof f.courtReference === 'string' ? f.courtReference : '',
      opposingParty: typeof f.opposingParty === 'string' ? f.opposingParty : '',
      feeArrangement:
        typeof f.feeArrangement === 'string' && f.feeArrangement
          ? f.feeArrangement
          : 'Hourly (6-min units)',
      gstApplicable: typeof f.gstApplicable === 'boolean' ? f.gstApplicable : true,
      gstRate,
      paymentTerms:
        typeof f.paymentTerms === 'string' && f.paymentTerms ? f.paymentTerms : 'Net 14',
      retainerBalance,
      isActive: typeof f.isActive === 'boolean' ? f.isActive : true,
    };
  });

  const invoices: InvoiceRecord[] = obj.invoices.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Invoice record #${idx + 1} is invalid.`);
    }
    const inv = item as Record<string, unknown>;
    const invoiceNumber =
      typeof inv.invoiceNumber === 'string' ? inv.invoiceNumber.trim() : '';
    if (!invoiceNumber) {
      throw new Error(`Invoice record #${idx + 1} is missing an invoice number.`);
    }
    const issueDate = normalizeBackupDate(inv.issueDate, `Invoice ${invoiceNumber} issueDate`);
    const dueDate = normalizeBackupDate(inv.dueDate, `Invoice ${invoiceNumber} dueDate`);
    const status: InvoiceStatus =
      inv.status === 'approved' || inv.status === 'sent' ? inv.status : 'draft';
    const rawItems = Array.isArray(inv.lineItems) ? inv.lineItems : [];
    const lineItems: InvoiceLineItem[] = rawItems.map((rawLi, liIdx) => {
      if (!rawLi || typeof rawLi !== 'object') {
        throw new Error(`Line item #${liIdx + 1} in invoice ${invoiceNumber} is invalid.`);
      }
      const li = rawLi as Record<string, unknown>;
      return {
        entryId:
          typeof li.entryId === 'number' && Number.isInteger(li.entryId) ? li.entryId : null,
        entryType: li.entryType === 'disbursement' ? 'disbursement' : 'timesheet',
        date: normalizeBackupDate(li.date, `Line item #${liIdx + 1} in invoice ${invoiceNumber}`),
        units: requireFiniteNonNegative(li.units ?? 0, `Line item units in ${invoiceNumber}`),
        disbursementType:
          typeof li.disbursementType === 'string'
            ? (li.disbursementType as DisbursementType)
            : null,
        description: typeof li.description === 'string' ? li.description : '',
        receiptRef: typeof li.receiptRef === 'string' ? li.receiptRef : '',
        amount: roundMoney(
          requireFiniteNonNegative(li.amount ?? 0, `Line item amount in ${invoiceNumber}`)
        ),
      };
    });

    return {
      id: typeof inv.id === 'number' && Number.isInteger(inv.id) && inv.id > 0 ? inv.id : idx + 1,
      fileId: typeof inv.fileId === 'number' && Number.isInteger(inv.fileId) ? inv.fileId : 0,
      matterTitle: typeof inv.matterTitle === 'string' ? inv.matterTitle : '',
      invoiceNumber,
      status,
      issueDate,
      dueDate,
      paymentTerms:
        typeof inv.paymentTerms === 'string' && inv.paymentTerms ? inv.paymentTerms : 'Net 14',
      clientName: typeof inv.clientName === 'string' ? inv.clientName : '',
      clientAddress: typeof inv.clientAddress === 'string' ? inv.clientAddress : '',
      clientEmail: typeof inv.clientEmail === 'string' ? inv.clientEmail : '',
      clientPhone: typeof inv.clientPhone === 'string' ? inv.clientPhone : '',
      courtReference: typeof inv.courtReference === 'string' ? inv.courtReference : '',
      opposingParty: typeof inv.opposingParty === 'string' ? inv.opposingParty : '',
      feeArrangement:
        typeof inv.feeArrangement === 'string' && inv.feeArrangement
          ? inv.feeArrangement
          : 'Hourly (6-min units)',
      agreedRate: roundMoney(
        requireFiniteNonNegative(inv.agreedRate ?? 60, `Invoice ${invoiceNumber} agreedRate`)
      ),
      professionalFeesSubtotal: roundMoney(
        requireFiniteNonNegative(
          inv.professionalFeesSubtotal ?? 0,
          `Invoice ${invoiceNumber} fees`
        )
      ),
      discountAmount: roundMoney(
        requireFiniteNonNegative(inv.discountAmount ?? 0, `Invoice ${invoiceNumber} discount`)
      ),
      gstApplicable: typeof inv.gstApplicable === 'boolean' ? inv.gstApplicable : true,
      gstRate: requireFiniteNonNegative(inv.gstRate ?? 0.1, `Invoice ${invoiceNumber} GST rate`),
      gstAmount: roundMoney(
        requireFiniteNonNegative(inv.gstAmount ?? 0, `Invoice ${invoiceNumber} GST`)
      ),
      disbursementsSubtotal: roundMoney(
        requireFiniteNonNegative(
          inv.disbursementsSubtotal ?? 0,
          `Invoice ${invoiceNumber} disbursements`
        )
      ),
      invoiceTotal: roundMoney(
        requireFiniteNonNegative(inv.invoiceTotal ?? 0, `Invoice ${invoiceNumber} total`)
      ),
      retainerApplied: roundMoney(
        requireFiniteNonNegative(inv.retainerApplied ?? 0, `Invoice ${invoiceNumber} retainer`)
      ),
      balanceDue: roundMoney(
        requireFiniteNonNegative(inv.balanceDue ?? 0, `Invoice ${invoiceNumber} balanceDue`)
      ),
      remainingRetainer: roundMoney(
        requireFiniteNonNegative(
          inv.remainingRetainer ?? 0,
          `Invoice ${invoiceNumber} remainingRetainer`
        )
      ),
      lineItems,
      sentVia: typeof inv.sentVia === 'string' ? inv.sentVia : '',
      notes: typeof inv.notes === 'string' ? inv.notes : '',
      createdAt: typeof inv.createdAt === 'string' ? inv.createdAt : new Date().toISOString(),
    };
  });

  return {
    format: 'legal-billing-backup',
    schemaVersion: 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    accountName: typeof obj.accountName === 'string' ? obj.accountName : '',
    clients,
    files,
    invoices,
  };
}

export function parseAndValidateBackupJson(
  rawText: string
): { ok: true; data: WorkspaceBackupPayload } | { ok: false; error: string } {
  try {
    const parsed: unknown = JSON.parse(rawText);
    const data = validateBackupPayloadObject(parsed);
    return { ok: true, data };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON backup file.',
    };
  }
}

const BACKUP_CSV_HEADERS = [
  'RecordType',
  'ParentId',
  'RecordId',
  'TitleOrName',
  'Date',
  'DueDate',
  'EntryType',
  'DisbursementType',
  'DisbursementSubOption',
  'Description',
  'ReceiptRef',
  'Units',
  'RatePGK',
  'DiscountPGK',
  'GSTApplicable',
  'GSTRate',
  'GSTAmountPGK',
  'DisbursementsSubtotalPGK',
  'AmountOrTotalPGK',
  'RetainerBalanceOrAppliedPGK',
  'BalanceDuePGK',
  'RemainingRetainerPGK',
  'Status',
  'PaymentTerms',
  'FeeArrangement',
  'ClientName',
  'CourtReference',
  'OpposingParty',
  'Email',
  'Phone',
  'Address',
  'EmployeeOrNotes',
  'LinkedRef',
] as const;

export function buildWorkspaceBackupCsv(params: {
  clients: readonly ClientProfile[];
  files: readonly BillingFile[];
  invoices: readonly InvoiceRecord[];
}): string {
  const rows: string[] = [BACKUP_CSV_HEADERS.join(',')];

  for (const c of params.clients) {
    rows.push(
      [
        'CLIENT',
        '',
        c.id,
        c.name,
        c.createdAt ? c.createdAt.slice(0, 10) : getTodayISODate(),
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        c.defaultHourlyRate.toFixed(2),
        '',
        c.gstApplicable ? 'true' : 'false',
        c.gstRate,
        '',
        '',
        '',
        '',
        '',
        '',
        'ACTIVE',
        c.paymentTerms,
        c.feeArrangement,
        c.name,
        '',
        '',
        c.email,
        c.phone,
        c.billingAddress,
        '',
        '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const f of params.files) {
    rows.push(
      [
        'FILE',
        f.clientId ?? '',
        f.id,
        f.title,
        f.createdAt ? f.createdAt.slice(0, 10) : getTodayISODate(),
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        f.fixedUnitRate.toFixed(2),
        '',
        f.gstApplicable === false ? 'false' : 'true',
        f.gstRate ?? 0.1,
        '',
        '',
        '',
        (f.retainerBalance ?? 0).toFixed(2),
        '',
        '',
        f.isActive === false ? 'inactive' : 'active',
        f.paymentTerms || 'Net 14',
        f.feeArrangement || 'Hourly (6-min units)',
        f.clientName || '',
        f.courtReference || '',
        f.opposingParty || '',
        f.clientEmail || '',
        f.clientPhone || '',
        f.clientAddress || '',
        '',
        '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );

    for (const e of f.entries) {
      rows.push(
        [
          'ENTRY',
          f.id,
          e.id,
          f.title,
          e.date,
          '',
          e.entryType,
          e.disbursementType ?? '',
          e.disbursementSubOption ?? '',
          e.description,
          e.receiptRef ?? '',
          e.units,
          '',
          '',
          '',
          '',
          '',
          '',
          e.amount.toFixed(2),
          '',
          '',
          '',
          e.billingStatus ?? 'unbilled',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          e.employeeName ?? '',
          e.invoiceId ?? '',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  for (const inv of params.invoices) {
    rows.push(
      [
        'INVOICE',
        inv.fileId,
        inv.id,
        inv.matterTitle,
        inv.issueDate,
        inv.dueDate,
        '',
        '',
        '',
        inv.invoiceNumber,
        '',
        '',
        inv.agreedRate.toFixed(2),
        inv.discountAmount.toFixed(2),
        inv.gstApplicable ? 'true' : 'false',
        inv.gstRate,
        inv.gstAmount.toFixed(2),
        inv.disbursementsSubtotal.toFixed(2),
        inv.invoiceTotal.toFixed(2),
        inv.retainerApplied.toFixed(2),
        inv.balanceDue.toFixed(2),
        inv.remainingRetainer.toFixed(2),
        inv.status,
        inv.paymentTerms,
        inv.feeArrangement,
        inv.clientName,
        inv.courtReference,
        inv.opposingParty,
        inv.clientEmail,
        inv.clientPhone,
        inv.clientAddress,
        inv.notes,
        inv.professionalFeesSubtotal.toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(',')
    );

    for (const li of inv.lineItems) {
      rows.push(
        [
          'INVOICE_ITEM',
          inv.id,
          li.entryId ?? '',
          inv.invoiceNumber,
          li.date,
          '',
          li.entryType,
          li.disbursementType ?? '',
          '',
          li.description,
          li.receiptRef ?? '',
          li.units,
          '',
          '',
          '',
          '',
          '',
          '',
          li.amount.toFixed(2),
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  return `\uFEFF${rows.join('\r\n')}`;
}

export function parseAndValidateBackupCsv(
  rawCsv: string
): { ok: true; data: WorkspaceBackupPayload } | { ok: false; error: string } {
  try {
    const rows = parseCsvRows(rawCsv);
    if (rows.length === 0) {
      throw new Error('CSV backup file is empty.');
    }
    const header = rows[0];
    if (
      header.length !== BACKUP_CSV_HEADERS.length ||
      BACKUP_CSV_HEADERS.some((col, idx) => header[idx]?.trim() !== col)
    ) {
      throw new Error('CSV header does not match Legal Billing backup format.');
    }

    const clients: ClientProfile[] = [];
    const filesMap = new Map<number, BillingFile>();
    const invoicesMap = new Map<number, InvoiceRecord>();
    const colIndex = new Map<string, number>();
    BACKUP_CSV_HEADERS.forEach((col, i) => colIndex.set(col, i));

    const cell = (row: string[], name: (typeof BACKUP_CSV_HEADERS)[number]) =>
      row[colIndex.get(name)!] ?? '';

    const parseRequiredNum = (val: string, label: string): number => {
      const parsed = parseNonNegativeNumberInput(val);
      if (parsed === null) throw new Error(`${label} must be a non-negative number.`);
      return parsed;
    };

    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      if (row.length !== BACKUP_CSV_HEADERS.length) {
        throw new Error(`CSV row ${r + 1} has an unexpected number of columns.`);
      }
      const recordType = cell(row, 'RecordType').trim();
      const recordIdNum = Number(cell(row, 'RecordId'));
      const parentIdStr = cell(row, 'ParentId').trim();
      const parentIdNum = parentIdStr ? Number(parentIdStr) : null;

      if (recordType === 'CLIENT') {
        const name = cell(row, 'TitleOrName').trim();
        if (!name) throw new Error(`CSV row ${r + 1} client is missing a name.`);
        clients.push({
          id: Number.isInteger(recordIdNum) && recordIdNum > 0 ? recordIdNum : clients.length + 1,
          name,
          billingAddress: cell(row, 'Address'),
          email: cell(row, 'Email'),
          phone: cell(row, 'Phone'),
          gstApplicable: cell(row, 'GSTApplicable').toLowerCase() !== 'false',
          gstRate: parseRequiredNum(cell(row, 'GSTRate') || '0.1', `CSV row ${r + 1} GST rate`),
          paymentTerms: cell(row, 'PaymentTerms') || 'Net 14',
          defaultHourlyRate: roundMoney(
            parseRequiredNum(cell(row, 'RatePGK') || '60', `CSV row ${r + 1} rate`)
          ),
          feeArrangement: cell(row, 'FeeArrangement') || 'Hourly (6-min units)',
          createdAt: cell(row, 'Date') || getTodayISODate(),
        });
      } else if (recordType === 'FILE') {
        const id =
          Number.isInteger(recordIdNum) && recordIdNum > 0 ? recordIdNum : filesMap.size + 1;
        const title = cell(row, 'TitleOrName').trim();
        if (!title) throw new Error(`CSV row ${r + 1} billing file is missing a title.`);
        filesMap.set(id, {
          id,
          title,
          fixedUnitRate: roundMoney(
            parseRequiredNum(cell(row, 'RatePGK'), `CSV row ${r + 1} unit rate`)
          ),
          createdAt: cell(row, 'Date') || getTodayISODate(),
          clientId: parentIdNum && Number.isInteger(parentIdNum) ? parentIdNum : null,
          clientName: cell(row, 'ClientName'),
          clientAddress: cell(row, 'Address'),
          clientEmail: cell(row, 'Email'),
          clientPhone: cell(row, 'Phone'),
          courtReference: cell(row, 'CourtReference'),
          opposingParty: cell(row, 'OpposingParty'),
          feeArrangement: cell(row, 'FeeArrangement') || 'Hourly (6-min units)',
          gstApplicable: cell(row, 'GSTApplicable').toLowerCase() !== 'false',
          gstRate: parseRequiredNum(cell(row, 'GSTRate') || '0.1', `CSV row ${r + 1} GST rate`),
          paymentTerms: cell(row, 'PaymentTerms') || 'Net 14',
          retainerBalance: roundMoney(
            parseRequiredNum(
              cell(row, 'RetainerBalanceOrAppliedPGK') || '0',
              `CSV row ${r + 1} retainer balance`
            )
          ),
          isActive: cell(row, 'Status').toLowerCase() !== 'inactive',
          entries: [],
        });
      } else if (recordType === 'ENTRY') {
        if (!parentIdNum || !filesMap.has(parentIdNum)) {
          throw new Error(`CSV row ${r + 1} entry references missing billing file ID.`);
        }
        const entryType = cell(row, 'EntryType').trim();
        if (entryType !== 'timesheet' && entryType !== 'disbursement') {
          throw new Error(`CSV row ${r + 1} has invalid EntryType "${entryType}".`);
        }
        const date = normalizeBackupDate(cell(row, 'Date'), `CSV row ${r + 1} entry date`);
        const description = cell(row, 'Description').trim();
        if (!description) throw new Error(`CSV row ${r + 1} entry is missing description.`);
        const units = parseRequiredNum(cell(row, 'Units'), `CSV row ${r + 1} units`);
        const amount = roundMoney(
          parseRequiredNum(cell(row, 'AmountOrTotalPGK'), `CSV row ${r + 1} amount`)
        );
        const rawDispType = cell(row, 'DisbursementType').trim();
        if (entryType === 'disbursement' && !VALID_BACKUP_DISBURSEMENT_TYPES.has(rawDispType)) {
          throw new Error(`CSV row ${r + 1} has invalid DisbursementType "${rawDispType}".`);
        }
        const linkedInvoiceRaw = cell(row, 'LinkedRef').trim();
        const linkedInvoiceId = linkedInvoiceRaw ? Number(linkedInvoiceRaw) : null;
        const targetFile = filesMap.get(parentIdNum)!;
        targetFile.entries.push({
          id:
            Number.isInteger(recordIdNum) && recordIdNum > 0
              ? recordIdNum
              : targetFile.entries.length + 1,
          fileId: parentIdNum,
          entryType,
          date,
          units,
          disbursementType:
            entryType === 'disbursement' ? (rawDispType as DisbursementType) : null,
          disbursementSubOption: cell(row, 'DisbursementSubOption') || null,
          description,
          amount,
          createdAt: date,
          billingStatus: cell(row, 'Status') === 'invoiced' ? 'invoiced' : 'unbilled',
          invoiceId:
            linkedInvoiceId && Number.isInteger(linkedInvoiceId) ? linkedInvoiceId : null,
          receiptRef: cell(row, 'ReceiptRef'),
          sourceApp: 'web',
          employeeName: cell(row, 'EmployeeOrNotes'),
        });
      } else if (recordType === 'INVOICE') {
        const invId =
          Number.isInteger(recordIdNum) && recordIdNum > 0
            ? recordIdNum
            : invoicesMap.size + 1;
        const invoiceNumber = cell(row, 'Description').trim();
        if (!invoiceNumber) {
          throw new Error(`CSV row ${r + 1} invoice is missing Invoice Number.`);
        }
        const issueDate = normalizeBackupDate(
          cell(row, 'Date'),
          `CSV row ${r + 1} invoice issueDate`
        );
        const dueDate = normalizeBackupDate(
          cell(row, 'DueDate'),
          `CSV row ${r + 1} invoice dueDate`
        );
        const statusRaw = cell(row, 'Status').trim().toLowerCase();
        const status: InvoiceStatus =
          statusRaw === 'approved' || statusRaw === 'sent' ? statusRaw : 'draft';
        invoicesMap.set(invId, {
          id: invId,
          fileId: parentIdNum ?? 0,
          matterTitle: cell(row, 'TitleOrName'),
          invoiceNumber,
          status,
          issueDate,
          dueDate,
          paymentTerms: cell(row, 'PaymentTerms') || 'Net 14',
          clientName: cell(row, 'ClientName'),
          clientAddress: cell(row, 'Address'),
          clientEmail: cell(row, 'Email'),
          clientPhone: cell(row, 'Phone'),
          courtReference: cell(row, 'CourtReference'),
          opposingParty: cell(row, 'OpposingParty'),
          feeArrangement: cell(row, 'FeeArrangement') || 'Hourly (6-min units)',
          agreedRate: roundMoney(
            parseRequiredNum(cell(row, 'RatePGK') || '60', `CSV row ${r + 1} agreedRate`)
          ),
          professionalFeesSubtotal: roundMoney(
            parseRequiredNum(
              cell(row, 'LinkedRef') || '0',
              `CSV row ${r + 1} fees subtotal`
            )
          ),
          discountAmount: roundMoney(
            parseRequiredNum(cell(row, 'DiscountPGK') || '0', `CSV row ${r + 1} discount`)
          ),
          gstApplicable: cell(row, 'GSTApplicable').toLowerCase() !== 'false',
          gstRate: parseRequiredNum(cell(row, 'GSTRate') || '0.1', `CSV row ${r + 1} GST rate`),
          gstAmount: roundMoney(
            parseRequiredNum(cell(row, 'GSTAmountPGK') || '0', `CSV row ${r + 1} GST amount`)
          ),
          disbursementsSubtotal: roundMoney(
            parseRequiredNum(
              cell(row, 'DisbursementsSubtotalPGK') || '0',
              `CSV row ${r + 1} disbursements subtotal`
            )
          ),
          invoiceTotal: roundMoney(
            parseRequiredNum(
              cell(row, 'AmountOrTotalPGK') || '0',
              `CSV row ${r + 1} invoice total`
            )
          ),
          retainerApplied: roundMoney(
            parseRequiredNum(
              cell(row, 'RetainerBalanceOrAppliedPGK') || '0',
              `CSV row ${r + 1} retainer applied`
            )
          ),
          balanceDue: roundMoney(
            parseRequiredNum(cell(row, 'BalanceDuePGK') || '0', `CSV row ${r + 1} balance due`)
          ),
          remainingRetainer: roundMoney(
            parseRequiredNum(
              cell(row, 'RemainingRetainerPGK') || '0',
              `CSV row ${r + 1} remaining retainer`
            )
          ),
          lineItems: [],
          sentVia: '',
          notes: cell(row, 'EmployeeOrNotes'),
          createdAt: issueDate,
        });
      } else if (recordType === 'INVOICE_ITEM') {
        if (!parentIdNum || !invoicesMap.has(parentIdNum)) {
          throw new Error(`CSV row ${r + 1} invoice line item references missing invoice ID.`);
        }
        const inv = invoicesMap.get(parentIdNum)!;
        const entryType = cell(row, 'EntryType').trim();
        inv.lineItems.push({
          entryId:
            Number.isInteger(recordIdNum) && recordIdNum > 0 ? recordIdNum : null,
          entryType: entryType === 'disbursement' ? 'disbursement' : 'timesheet',
          date: normalizeBackupDate(cell(row, 'Date'), `CSV row ${r + 1} line item date`),
          units: parseRequiredNum(cell(row, 'Units') || '0', `CSV row ${r + 1} units`),
          disbursementType: cell(row, 'DisbursementType')
            ? (cell(row, 'DisbursementType') as DisbursementType)
            : null,
          description: cell(row, 'Description'),
          receiptRef: cell(row, 'ReceiptRef'),
          amount: roundMoney(
            parseRequiredNum(cell(row, 'AmountOrTotalPGK') || '0', `CSV row ${r + 1} amount`)
          ),
        });
      } else {
        throw new Error(`CSV row ${r + 1} has unrecognized RecordType "${recordType}".`);
      }
    }

    const validated = validateBackupPayloadObject({
      format: 'legal-billing-backup',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      accountName: '',
      clients,
      files: Array.from(filesMap.values()),
      invoices: Array.from(invoicesMap.values()),
    });
    return { ok: true, data: validated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid CSV backup file.',
    };
  }
}

export interface DescriptionPhraseStats {
  phrase: string;
  count: number;
  lastDateKey: number;
  lastRecencyMs: number;
  lastEntryId: number;
}

export function buildDescriptionPhraseIndex(
  files: readonly Pick<BillingFile, 'entries'>[],
  entryType: EntryType
): DescriptionPhraseStats[] {
  const byKey = new Map<string, DescriptionPhraseStats>();

  for (const file of files) {
    for (const entry of file.entries) {
      if (entry.entryType !== entryType) continue;
      const trimmed = typeof entry.description === 'string' ? entry.description.trim() : '';
      if (!trimmed) continue;

      const normalizedKey = trimmed.toLowerCase().replace(/\s+/g, ' ');
      const dateKey = parseCalendarDateKey(entry.date) ?? 0;
      const tsCandidate = entry.updatedAt || entry.createdAt || '';
      const parsedTs = tsCandidate ? Date.parse(tsCandidate) : NaN;
      const recencyMs = Number.isFinite(parsedTs) ? parsedTs : 0;
      const entryId = typeof entry.id === 'number' && Number.isFinite(entry.id) ? entry.id : 0;

      const existing = byKey.get(normalizedKey);
      if (!existing) {
        byKey.set(normalizedKey, {
          phrase: trimmed,
          count: 1,
          lastDateKey: dateKey,
          lastRecencyMs: recencyMs,
          lastEntryId: entryId,
        });
      } else {
        existing.count += 1;
        const isNewer =
          dateKey > existing.lastDateKey ||
          (dateKey === existing.lastDateKey &&
            (recencyMs > existing.lastRecencyMs ||
              (recencyMs === existing.lastRecencyMs && entryId > existing.lastEntryId)));
        if (isNewer) {
          existing.phrase = trimmed;
          existing.lastDateKey = dateKey;
          existing.lastRecencyMs = recencyMs;
          existing.lastEntryId = entryId;
        }
      }
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (b.lastDateKey !== a.lastDateKey) return b.lastDateKey - a.lastDateKey;
    if (b.lastRecencyMs !== a.lastRecencyMs) return b.lastRecencyMs - a.lastRecencyMs;
    if (b.lastEntryId !== a.lastEntryId) return b.lastEntryId - a.lastEntryId;
    return a.phrase.localeCompare(b.phrase);
  });
}

export function matchDescriptionSuggestions(
  index: readonly DescriptionPhraseStats[],
  rawQuery: string,
  limit = 6
): DescriptionPhraseStats[] {
  const cleanQuery = rawQuery.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleanQuery) return [];
  const tokens = cleanQuery.split(' ').filter(Boolean);
  if (tokens.length === 0) return [];

  const matches = index.filter((item) => {
    const phraseLower = item.phrase.toLowerCase();
    if (phraseLower === cleanQuery) return false;
    return phraseLower.includes(cleanQuery) || tokens.every((tok) => phraseLower.includes(tok));
  });

  matches.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (b.lastDateKey !== a.lastDateKey) return b.lastDateKey - a.lastDateKey;
    if (b.lastRecencyMs !== a.lastRecencyMs) return b.lastRecencyMs - a.lastRecencyMs;
    if (b.lastEntryId !== a.lastEntryId) return b.lastEntryId - a.lastEntryId;
    const aStarts = a.phrase.toLowerCase().startsWith(cleanQuery) ? 1 : 0;
    const bStarts = b.phrase.toLowerCase().startsWith(cleanQuery) ? 1 : 0;
    if (bStarts !== aStarts) return bStarts - aStarts;
    return a.phrase.localeCompare(b.phrase);
  });

  return matches.slice(0, Math.max(0, limit));
}

