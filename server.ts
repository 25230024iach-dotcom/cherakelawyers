import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import express, { type NextFunction, type Request, type Response } from 'express';

const PORT = 3000;
const SESSION_COOKIE_NAME = 'lb_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

const ALLOWED_ENTRY_TYPES = new Set(['timesheet', 'disbursement']);
const ALLOWED_DISBURSEMENT_TYPES = new Set([
  'Edit',
  'all colors-printing',
  'black & white-printing',
  'black& white-prinitng',
  'coloured-printing',
  'Colour Printing',
  'Black and White',
  'All Colours',
  'Printing',
  'Email',
  'Scanned',
  'Court Filing Fee',
  'Stamp Duty',
  'Search Fee',
  'Travel',
  'Other',
]);
const ALLOWED_BILLING_STATUSES = new Set(['unbilled', 'invoiced']);
const ALLOWED_SOURCE_APPS = new Set(['web', 'companion']);
const ALLOWED_INVOICE_STATUSES = new Set(['draft', 'approved', 'sent']);

interface UserRow {
  id: number;
  username: string;
  account_name: string;
  password_hash: string;
  created_at: string;
}

interface SessionUser {
  id: number;
  username: string;
  accountName: string;
}

interface AuthedRequest extends Request {
  user?: SessionUser;
}

interface ClientRow {
  id: number;
  user_id: number;
  name: string;
  billing_address: string;
  email: string;
  phone: string;
  gst_applicable: number;
  gst_rate: number;
  payment_terms: string;
  default_hourly_rate: number;
  fee_arrangement: string;
  created_at: string;
}

interface BillingFileRow {
  id: number;
  user_id: number;
  title: string;
  fixed_unit_rate: number;
  created_at: string;
  client_id: number | null;
  client_name: string;
  client_address: string;
  client_email: string;
  client_phone: string;
  court_reference: string;
  opposing_party: string;
  fee_arrangement: string;
  gst_applicable: number;
  gst_rate: number;
  payment_terms: string;
  retainer_balance: number;
  is_active: number;
}

interface BillingEntryRow {
  id: number;
  file_id: number;
  user_id: number;
  entry_type: 'timesheet' | 'disbursement';
  date: string;
  units: number;
  disbursement_type: string | null;
  disbursement_sub_option: string | null;
  description: string;
  amount: number;
  created_at: string;
  billing_status: 'unbilled' | 'invoiced';
  invoice_id: number | null;
  receipt_ref: string;
  source_app: 'web' | 'companion';
  external_sync_id: string | null;
  employee_name: string;
  updated_at: string | null;
  is_flat_fee?: number;
}

interface InvoiceRow {
  id: number;
  user_id: number;
  file_id: number;
  matter_title: string;
  invoice_number: string;
  status: 'draft' | 'approved' | 'sent';
  issue_date: string;
  due_date: string;
  payment_terms: string;
  client_name: string;
  client_address: string;
  client_email: string;
  client_phone: string;
  court_reference: string;
  opposing_party: string;
  fee_arrangement: string;
  agreed_rate: number;
  professional_fees_subtotal: number;
  discount_amount: number;
  gst_applicable: number;
  gst_rate: number;
  gst_amount: number;
  disbursements_subtotal: number;
  invoice_total: number;
  retainer_applied: number;
  balance_due: number;
  remaining_retainer: number;
  line_items_json: string;
  sent_via: string;
  notes: string;
  created_at: string;
}

interface BookKeepingRecordRow {
  id: number;
  user_id: number;
  client_name: string;
  matter_reference: string;
  phone: string;
  email: string;
  address: string;
  total_agreed_fee: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface BookKeepingEntryRow {
  id: number;
  record_id: number;
  user_id: number;
  date: string;
  receipt_reference: string;
  payment_method: string;
  amount: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.resolve(dataDir, 'legal-billing.db');
const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    account_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    billing_address TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    gst_applicable INTEGER NOT NULL DEFAULT 1,
    gst_rate REAL NOT NULL DEFAULT 0.10,
    payment_terms TEXT NOT NULL DEFAULT 'Net 14',
    default_hourly_rate REAL NOT NULL DEFAULT 60,
    fee_arrangement TEXT NOT NULL DEFAULT 'Hourly (6-min units)',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS billing_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    fixed_unit_rate REAL NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS billing_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_id INTEGER NOT NULL REFERENCES billing_files(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    entry_type TEXT NOT NULL CHECK(entry_type IN ('timesheet', 'disbursement')),
    date TEXT NOT NULL,
    units REAL NOT NULL,
    disbursement_type TEXT,
    disbursement_sub_option TEXT,
    description TEXT NOT NULL,
    amount REAL NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_id INTEGER NOT NULL REFERENCES billing_files(id) ON DELETE CASCADE,
    matter_title TEXT NOT NULL,
    invoice_number TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    issue_date TEXT NOT NULL,
    due_date TEXT NOT NULL,
    payment_terms TEXT NOT NULL DEFAULT 'Net 14',
    client_name TEXT NOT NULL DEFAULT '',
    client_address TEXT NOT NULL DEFAULT '',
    client_email TEXT NOT NULL DEFAULT '',
    client_phone TEXT NOT NULL DEFAULT '',
    court_reference TEXT NOT NULL DEFAULT '',
    opposing_party TEXT NOT NULL DEFAULT '',
    fee_arrangement TEXT NOT NULL DEFAULT 'Hourly (6-min units)',
    agreed_rate REAL NOT NULL DEFAULT 60,
    professional_fees_subtotal REAL NOT NULL DEFAULT 0,
    discount_amount REAL NOT NULL DEFAULT 0,
    gst_applicable INTEGER NOT NULL DEFAULT 1,
    gst_rate REAL NOT NULL DEFAULT 0.10,
    gst_amount REAL NOT NULL DEFAULT 0,
    disbursements_subtotal REAL NOT NULL DEFAULT 0,
    invoice_total REAL NOT NULL DEFAULT 0,
    retainer_applied REAL NOT NULL DEFAULT 0,
    balance_due REAL NOT NULL DEFAULT 0,
    remaining_retainer REAL NOT NULL DEFAULT 0,
    line_items_json TEXT NOT NULL DEFAULT '[]',
    sent_via TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bookkeeping_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_name TEXT NOT NULL,
    matter_reference TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    total_agreed_fee REAL NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bookkeeping_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_id INTEGER NOT NULL REFERENCES bookkeeping_records(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    receipt_reference TEXT NOT NULL DEFAULT '',
    payment_method TEXT NOT NULL DEFAULT 'Bank Transfer',
    amount REAL NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

function ensureColumn(tableName: string, columnName: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as unknown as Array<{
    name: string;
  }>;
  if (!cols.some((c) => c.name === columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
  }
}

ensureColumn('billing_files', 'client_id', 'INTEGER REFERENCES clients(id) ON DELETE SET NULL');
ensureColumn('billing_files', 'client_name', "TEXT NOT NULL DEFAULT ''");
ensureColumn('billing_files', 'client_address', "TEXT NOT NULL DEFAULT ''");
ensureColumn('billing_files', 'client_email', "TEXT NOT NULL DEFAULT ''");
ensureColumn('billing_files', 'client_phone', "TEXT NOT NULL DEFAULT ''");
ensureColumn('billing_files', 'court_reference', "TEXT NOT NULL DEFAULT ''");
ensureColumn('billing_files', 'opposing_party', "TEXT NOT NULL DEFAULT ''");
ensureColumn('billing_files', 'fee_arrangement', "TEXT NOT NULL DEFAULT 'Hourly (6-min units)'");
ensureColumn('billing_files', 'gst_applicable', 'INTEGER NOT NULL DEFAULT 1');
ensureColumn('billing_files', 'gst_rate', 'REAL NOT NULL DEFAULT 0.10');
ensureColumn('billing_files', 'payment_terms', "TEXT NOT NULL DEFAULT 'Net 14'");
ensureColumn('billing_files', 'retainer_balance', 'REAL NOT NULL DEFAULT 0');
ensureColumn('billing_files', 'is_active', 'INTEGER NOT NULL DEFAULT 1');

ensureColumn('billing_entries', 'billing_status', "TEXT NOT NULL DEFAULT 'unbilled'");
ensureColumn('billing_entries', 'invoice_id', 'INTEGER');
ensureColumn('billing_entries', 'receipt_ref', "TEXT NOT NULL DEFAULT ''");
ensureColumn('billing_entries', 'source_app', "TEXT NOT NULL DEFAULT 'web'");
ensureColumn('billing_entries', 'external_sync_id', 'TEXT');
ensureColumn('billing_entries', 'employee_name', "TEXT NOT NULL DEFAULT ''");
ensureColumn('billing_entries', 'updated_at', 'TEXT');
ensureColumn('billing_entries', 'is_flat_fee', 'INTEGER NOT NULL DEFAULT 0');

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, storedBuf);
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }
  const cookies: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

function buildSessionCookieHeader(token: string, maxAgeSeconds: number): string {
  const encoded = encodeURIComponent(token);
  return `${SESSION_COOKIE_NAME}=${encoded}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=${maxAgeSeconds}`;
}

function createSession(userId: number): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
    tokenHash,
    userId,
    expiresAt
  );
  return rawToken;
}

function getUserFromRequest(req: Request): SessionUser | null {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) {
    return null;
  }
  const tokenHash = hashSessionToken(rawToken);
  const now = Date.now();
  const row = db
    .prepare(
      `SELECT u.id, u.username, u.account_name, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as
    | { id: number; username: string; account_name: string; expires_at: number }
    | undefined;

  if (!row) {
    return null;
  }
  if (row.expires_at <= now) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return {
    id: row.id,
    username: row.username,
    accountName: row.account_name,
  };
}

function verifyCsrf(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  const xRequestedWith = req.headers['x-requested-with'];
  if (xRequestedWith === 'XMLHttpRequest') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // ignore invalid origin
    }
  }
  res.status(403).json({ error: 'Invalid request origin.' });
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = getUserFromRequest(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  req.user = user;
  next();
}

function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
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

function getTodayIsoDateServer(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function sanitizeShortText(value: unknown, maxLen = 200): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

function calculateDueDateFromTermsServer(issueDateIso: string, paymentTerms: string): string {
  if (!isValidIsoDate(issueDateIso)) return issueDateIso;
  const match = paymentTerms.match(/(\d+)/);
  const days = match ? Number(match[1]) : paymentTerms.toLowerCase().includes('receipt') ? 0 : 14;
  if (!Number.isFinite(days) || days < 0) return issueDateIso;
  const year = Number(issueDateIso.slice(0, 4));
  const month = Number(issueDateIso.slice(5, 7));
  const day = Number(issueDateIso.slice(8, 10));
  const due = new Date(Date.UTC(year, month - 1, day + Math.round(days)));
  const y = due.getUTCFullYear();
  const m = String(due.getUTCMonth() + 1).padStart(2, '0');
  const d = String(due.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatClientRow(row: ClientRow) {
  return {
    id: row.id,
    name: row.name,
    billingAddress: row.billing_address,
    email: row.email,
    phone: row.phone,
    gstApplicable: Boolean(row.gst_applicable),
    gstRate: row.gst_rate,
    paymentTerms: row.payment_terms,
    defaultHourlyRate: row.default_hourly_rate,
    feeArrangement: row.fee_arrangement,
    createdAt: row.created_at,
  };
}

function formatEntryRow(row: BillingEntryRow) {
  return {
    id: row.id,
    fileId: row.file_id,
    entryType: row.entry_type,
    date: row.date,
    units: row.units,
    disbursementType: row.disbursement_type,
    disbursementSubOption: row.disbursement_sub_option,
    description: row.description,
    amount: row.amount,
    createdAt: row.created_at,
    billingStatus: row.billing_status ?? 'unbilled',
    invoiceId: row.invoice_id ?? null,
    receiptRef: row.receipt_ref ?? '',
    sourceApp: row.source_app ?? 'web',
    externalSyncId: row.external_sync_id ?? null,
    employeeName: row.employee_name ?? '',
    updatedAt: row.updated_at ?? row.created_at,
    isFlatFee: Boolean(row.is_flat_fee ?? 0),
  };
}

function formatFileRow(
  file: BillingFileRow,
  entries: ReturnType<typeof formatEntryRow>[]
) {
  return {
    id: file.id,
    title: file.title,
    fixedUnitRate: file.fixed_unit_rate,
    createdAt: file.created_at,
    clientId: file.client_id ?? null,
    clientName: file.client_name ?? '',
    clientAddress: file.client_address ?? '',
    clientEmail: file.client_email ?? '',
    clientPhone: file.client_phone ?? '',
    courtReference: file.court_reference ?? '',
    opposingParty: file.opposing_party ?? '',
    feeArrangement: file.fee_arrangement ?? 'Hourly (6-min units)',
    gstApplicable: Boolean(file.gst_applicable ?? 1),
    gstRate: Number.isFinite(file.gst_rate) ? file.gst_rate : 0.1,
    paymentTerms: file.payment_terms || 'Net 14',
    retainerBalance: roundCurrency(Number.isFinite(file.retainer_balance) ? file.retainer_balance : 0),
    isActive: Boolean(file.is_active ?? 1),
    entries,
  };
}

function formatInvoiceRow(row: InvoiceRow) {
  let lineItems: unknown[] = [];
  try {
    const parsed = JSON.parse(row.line_items_json);
    if (Array.isArray(parsed)) {
      lineItems = parsed;
    }
  } catch {
    lineItems = [];
  }
  return {
    id: row.id,
    fileId: row.file_id,
    matterTitle: row.matter_title,
    invoiceNumber: row.invoice_number,
    status: row.status,
    issueDate: row.issue_date,
    dueDate: row.due_date,
    paymentTerms: row.payment_terms,
    clientName: row.client_name,
    clientAddress: row.client_address,
    clientEmail: row.client_email,
    clientPhone: row.client_phone,
    courtReference: row.court_reference,
    opposingParty: row.opposing_party,
    feeArrangement: row.fee_arrangement,
    agreedRate: row.agreed_rate,
    professionalFeesSubtotal: row.professional_fees_subtotal,
    discountAmount: row.discount_amount,
    gstApplicable: Boolean(row.gst_applicable),
    gstRate: row.gst_rate,
    gstAmount: row.gst_amount,
    disbursementsSubtotal: row.disbursements_subtotal,
    invoiceTotal: row.invoice_total,
    retainerApplied: row.retainer_applied,
    balanceDue: row.balance_due,
    remainingRetainer: row.remaining_retainer,
    lineItems,
    sentVia: row.sent_via,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

function getUserBillingFiles(userId: number) {
  const files = db
    .prepare(
      `SELECT id, user_id, title, fixed_unit_rate, created_at,
              client_id, client_name, client_address, client_email, client_phone,
              court_reference, opposing_party, fee_arrangement, gst_applicable,
              gst_rate, payment_terms, retainer_balance, is_active
       FROM billing_files
       WHERE user_id = ?
       ORDER BY id DESC`
    )
    .all(userId) as unknown as BillingFileRow[];

  const entries = db
    .prepare(
      `SELECT id, file_id, user_id, entry_type, date, units, disbursement_type,
              disbursement_sub_option, description, amount, created_at,
              billing_status, invoice_id, receipt_ref, source_app, external_sync_id,
              employee_name, updated_at, is_flat_fee
       FROM billing_entries
       WHERE user_id = ?
       ORDER BY date ASC, id ASC`
    )
    .all(userId) as unknown as BillingEntryRow[];

  const entriesByFile = new Map<number, ReturnType<typeof formatEntryRow>[]>();
  for (const entry of entries) {
    const list = entriesByFile.get(entry.file_id) ?? [];
    list.push(formatEntryRow(entry));
    entriesByFile.set(entry.file_id, list);
  }

  return files.map((file) => formatFileRow(file, entriesByFile.get(file.id) ?? []));
}

function formatBookKeepingEntryRow(row: BookKeepingEntryRow) {
  return {
    id: row.id,
    recordId: row.record_id,
    date: row.date,
    receiptReference: row.receipt_reference ?? '',
    paymentMethod: row.payment_method || 'Bank Transfer',
    amount: roundCurrency(row.amount),
    notes: row.notes ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatBookKeepingRecordRow(
  row: BookKeepingRecordRow,
  entries: ReturnType<typeof formatBookKeepingEntryRow>[]
) {
  return {
    id: row.id,
    clientName: row.client_name,
    matterReference: row.matter_reference ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    address: row.address ?? '',
    totalAgreedFee: roundCurrency(row.total_agreed_fee),
    notes: row.notes ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    entries,
  };
}

function getUserBookKeepingRecords(userId: number) {
  const records = db
    .prepare(
      `SELECT id, user_id, client_name, matter_reference, phone, email, address,
              total_agreed_fee, notes, created_at, updated_at
       FROM bookkeeping_records
       WHERE user_id = ?
       ORDER BY id DESC`
    )
    .all(userId) as unknown as BookKeepingRecordRow[];

  const entries = db
    .prepare(
      `SELECT id, record_id, user_id, date, receipt_reference, payment_method,
              amount, notes, created_at, updated_at
       FROM bookkeeping_entries
       WHERE user_id = ?
       ORDER BY date ASC, id ASC`
    )
    .all(userId) as unknown as BookKeepingEntryRow[];

  const entriesByRecord = new Map<number, ReturnType<typeof formatBookKeepingEntryRow>[]>();
  for (const entry of entries) {
    const list = entriesByRecord.get(entry.record_id) ?? [];
    list.push(formatBookKeepingEntryRow(entry));
    entriesByRecord.set(entry.record_id, list);
  }

  return records.map((rec) => formatBookKeepingRecordRow(rec, entriesByRecord.get(rec.id) ?? []));
}

function getUserClients(userId: number) {
  const rows = db
    .prepare(
      `SELECT id, user_id, name, billing_address, email, phone,
              gst_applicable, gst_rate, payment_terms, default_hourly_rate, fee_arrangement, created_at
       FROM clients
       WHERE user_id = ?
       ORDER BY name COLLATE NOCASE ASC, id DESC`
    )
    .all(userId) as unknown as ClientRow[];
  return rows.map(formatClientRow);
}

function getUserInvoices(userId: number) {
  const rows = db
    .prepare(
      `SELECT * FROM invoices WHERE user_id = ? ORDER BY id DESC`
    )
    .all(userId) as unknown as InvoiceRow[];
  return rows.map(formatInvoiceRow);
}

function generateNextInvoiceNumber(userId: number): string {
  const year = new Date().getFullYear();
  const row = db
    .prepare('SELECT COUNT(*) AS cnt FROM invoices WHERE user_id = ?')
    .get(userId) as { cnt: number };
  const nextSeq = Number(row?.cnt ?? 0) + 1;
  return `INV-${year}-${String(nextSeq).padStart(4, '0')}`;
}

interface InvoiceLineInput {
  entryId?: number | null;
  entryType: 'timesheet' | 'disbursement';
  date: string;
  units: number;
  disbursementType?: string | null;
  description: string;
  receiptRef?: string;
  amount: number;
}

function createInvoiceForFileTransaction(params: {
  userId: number;
  file: BillingFileRow;
  entriesToBill: BillingEntryRow[];
  customLineItems?: InvoiceLineInput[];
  discountAmount: number;
  gstApplicable: boolean;
  gstRate: number;
  issueDate: string;
  paymentTerms: string;
  notes: string;
  status?: 'draft' | 'approved' | 'sent';
}) {
  const {
    userId,
    file,
    entriesToBill,
    customLineItems,
    discountAmount,
    gstApplicable,
    gstRate,
    issueDate,
    paymentTerms,
    notes,
    status = 'draft',
  } = params;

  const lineItems: InvoiceLineInput[] = customLineItems
    ? customLineItems
    : entriesToBill.map((e) => ({
        entryId: e.id,
        entryType: e.entry_type,
        date: e.date,
        units: e.units,
        disbursementType: e.disbursement_type,
        description: e.description,
        receiptRef: e.receipt_ref ?? '',
        amount: roundCurrency(e.amount),
      }));

  const feesSubtotal = roundCurrency(
    lineItems
      .filter((li) => li.entryType === 'timesheet')
      .reduce((s, li) => s + li.amount, 0)
  );
  const disbursementsSubtotal = roundCurrency(
    lineItems
      .filter((li) => li.entryType === 'disbursement')
      .reduce((s, li) => s + li.amount, 0)
  );

  const clampedDiscount = roundCurrency(Math.min(feesSubtotal, Math.max(0, discountAmount)));
  const taxableFees = roundCurrency(Math.max(0, feesSubtotal - clampedDiscount));
  const gstAmount = gstApplicable ? roundCurrency(taxableFees * Math.max(0, gstRate)) : 0;
  const invoiceTotal = roundCurrency(taxableFees + gstAmount + disbursementsSubtotal);

  const currentRetainer = roundCurrency(Math.max(0, file.retainer_balance || 0));
  const retainerApplied = roundCurrency(Math.min(currentRetainer, invoiceTotal));
  const balanceDue = roundCurrency(Math.max(0, invoiceTotal - retainerApplied));
  const remainingRetainer = roundCurrency(Math.max(0, currentRetainer - retainerApplied));

  const invoiceNumber = generateNextInvoiceNumber(userId);
  const dueDate = calculateDueDateFromTermsServer(issueDate, paymentTerms);
  const createdAt = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const insertResult = db
      .prepare(
        `INSERT INTO invoices (
          user_id, file_id, matter_title, invoice_number, status,
          issue_date, due_date, payment_terms,
          client_name, client_address, client_email, client_phone,
          court_reference, opposing_party, fee_arrangement, agreed_rate,
          professional_fees_subtotal, discount_amount, gst_applicable, gst_rate, gst_amount,
          disbursements_subtotal, invoice_total, retainer_applied, balance_due, remaining_retainer,
          line_items_json, sent_via, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        userId,
        file.id,
        file.title,
        invoiceNumber,
        status,
        issueDate,
        dueDate,
        paymentTerms,
        file.client_name,
        file.client_address,
        file.client_email,
        file.client_phone,
        file.court_reference,
        file.opposing_party,
        file.fee_arrangement,
        file.fixed_unit_rate,
        feesSubtotal,
        clampedDiscount,
        gstApplicable ? 1 : 0,
        gstRate,
        gstAmount,
        disbursementsSubtotal,
        invoiceTotal,
        retainerApplied,
        balanceDue,
        remainingRetainer,
        JSON.stringify(lineItems),
        '',
        notes,
        createdAt
      );

    const invoiceId = Number(insertResult.lastInsertRowid);

    if (entriesToBill.length > 0) {
      const updateEntryStmt = db.prepare(
        `UPDATE billing_entries
         SET billing_status = 'invoiced', invoice_id = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      );
      for (const entry of entriesToBill) {
        updateEntryStmt.run(invoiceId, createdAt, entry.id, userId);
      }
    }

    if (retainerApplied > 0) {
      db.prepare(
        `UPDATE billing_files SET retainer_balance = ? WHERE id = ? AND user_id = ?`
      ).run(remainingRetainer, file.id, userId);
    }

    db.exec('COMMIT');

    const createdInvoice = db
      .prepare('SELECT * FROM invoices WHERE id = ?')
      .get(invoiceId) as unknown as InvoiceRow;

    return formatInvoiceRow(createdInvoice);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '5mb' }));
  app.use('/api', verifyCsrf);

  // Auth routes
  app.get('/api/auth/me', (req: Request, res: Response) => {
    const user = getUserFromRequest(req);
    res.json({ user });
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawAccountName =
      typeof req.body?.accountName === 'string' ? req.body.accountName.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (rawUsername.length < 2 || rawUsername.length > 64) {
      res.status(400).json({ error: 'Username must be between 2 and 64 characters.' });
      return;
    }
    if (rawAccountName.length < 1 || rawAccountName.length > 100) {
      res.status(400).json({ error: 'Name of Account is required.' });
      return;
    }
    if (rawPassword.length < 4 || rawPassword.length > 128) {
      res.status(400).json({ error: 'Password must be at least 4 characters.' });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM users WHERE username = ?')
      .get(rawUsername) as { id: number } | undefined;

    if (existing) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    const passwordHash = hashPassword(rawPassword);
    const createdAt = new Date().toISOString();
    const result = db
      .prepare(
        'INSERT INTO users (username, account_name, password_hash, created_at) VALUES (?, ?, ?, ?)'
      )
      .run(rawUsername, rawAccountName, passwordHash, createdAt);

    const userId = Number(result.lastInsertRowid);
    const token = createSession(userId);
    res.setHeader(
      'Set-Cookie',
      buildSessionCookieHeader(token, Math.floor(SESSION_TTL_MS / 1000))
    );
    res.status(201).json({
      user: {
        id: userId,
        username: rawUsername,
        accountName: rawAccountName,
      },
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawUsername || !rawPassword) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const user = db
      .prepare('SELECT id, username, account_name, password_hash, created_at FROM users WHERE username = ?')
      .get(rawUsername) as UserRow | undefined;

    if (!user || !verifyPassword(rawPassword, user.password_hash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = createSession(user.id);
    res.setHeader(
      'Set-Cookie',
      buildSessionCookieHeader(token, Math.floor(SESSION_TTL_MS / 1000))
    );
    res.json({
      user: {
        id: user.id,
        username: user.username,
        accountName: user.account_name,
      },
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (rawToken) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashSessionToken(rawToken));
    }
    res.setHeader('Set-Cookie', buildSessionCookieHeader('', 0));
    res.json({ ok: true });
  });

  // Client profiles routes
  app.get('/api/clients', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ clients: getUserClients(req.user!.id) });
  });

  app.post('/api/clients', requireAuth, (req: AuthedRequest, res: Response) => {
    const name = sanitizeShortText(req.body?.name, 160);
    if (!name) {
      res.status(400).json({ error: 'Client Name is required.' });
      return;
    }
    const billingAddress = sanitizeShortText(req.body?.billingAddress, 300);
    const email = sanitizeShortText(req.body?.email, 160);
    const phone = sanitizeShortText(req.body?.phone, 60);
    const gstApplicable = req.body?.gstApplicable === false ? 0 : 1;
    const rawGstRate = Number(req.body?.gstRate ?? 0.1);
    const gstRate = Number.isFinite(rawGstRate) && rawGstRate >= 0 && rawGstRate <= 1 ? rawGstRate : 0.1;
    const paymentTerms = sanitizeShortText(req.body?.paymentTerms, 60) || 'Net 14';
    const rawRate = Number(req.body?.defaultHourlyRate ?? 60);
    const defaultHourlyRate = Number.isFinite(rawRate) && rawRate >= 0 ? roundCurrency(rawRate) : 60;
    const feeArrangement =
      sanitizeShortText(req.body?.feeArrangement, 80) || 'Hourly (6-min units)';
    const createdAt = new Date().toISOString();

    const result = db
      .prepare(
        `INSERT INTO clients
         (user_id, name, billing_address, email, phone, gst_applicable, gst_rate, payment_terms, default_hourly_rate, fee_arrangement, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.user!.id,
        name,
        billingAddress,
        email,
        phone,
        gstApplicable,
        gstRate,
        paymentTerms,
        defaultHourlyRate,
        feeArrangement,
        createdAt
      );

    const inserted = db
      .prepare('SELECT * FROM clients WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as unknown as ClientRow;

    res.status(201).json({ client: formatClientRow(inserted) });
  });

  app.put('/api/clients/:clientId', requireAuth, (req: AuthedRequest, res: Response) => {
    const clientId = Number(req.params.clientId);
    if (!Number.isInteger(clientId) || clientId <= 0) {
      res.status(400).json({ error: 'Invalid client ID.' });
      return;
    }
    const existing = db
      .prepare('SELECT * FROM clients WHERE id = ? AND user_id = ?')
      .get(clientId, req.user!.id) as unknown as ClientRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }

    const name = sanitizeShortText(req.body?.name, 160);
    if (!name) {
      res.status(400).json({ error: 'Client Name is required.' });
      return;
    }
    const billingAddress = sanitizeShortText(req.body?.billingAddress, 300);
    const email = sanitizeShortText(req.body?.email, 160);
    const phone = sanitizeShortText(req.body?.phone, 60);
    const gstApplicable = req.body?.gstApplicable === false ? 0 : 1;
    const rawGstRate = Number(req.body?.gstRate ?? existing.gst_rate);
    const gstRate = Number.isFinite(rawGstRate) && rawGstRate >= 0 && rawGstRate <= 1 ? rawGstRate : 0.1;
    const paymentTerms = sanitizeShortText(req.body?.paymentTerms, 60) || 'Net 14';
    const rawRate = Number(req.body?.defaultHourlyRate ?? existing.default_hourly_rate);
    const defaultHourlyRate = Number.isFinite(rawRate) && rawRate >= 0 ? roundCurrency(rawRate) : 60;
    const feeArrangement =
      sanitizeShortText(req.body?.feeArrangement, 80) || 'Hourly (6-min units)';

    db.prepare(
      `UPDATE clients
       SET name = ?, billing_address = ?, email = ?, phone = ?, gst_applicable = ?,
           gst_rate = ?, payment_terms = ?, default_hourly_rate = ?, fee_arrangement = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      name,
      billingAddress,
      email,
      phone,
      gstApplicable,
      gstRate,
      paymentTerms,
      defaultHourlyRate,
      feeArrangement,
      clientId,
      req.user!.id
    );

    const updated = db
      .prepare('SELECT * FROM clients WHERE id = ?')
      .get(clientId) as unknown as ClientRow;
    res.json({ client: formatClientRow(updated) });
  });

  app.delete('/api/clients/:clientId', requireAuth, (req: AuthedRequest, res: Response) => {
    const clientId = Number(req.params.clientId);
    if (!Number.isInteger(clientId) || clientId <= 0) {
      res.status(400).json({ error: 'Invalid client ID.' });
      return;
    }
    const info = db
      .prepare('DELETE FROM clients WHERE id = ? AND user_id = ?')
      .run(clientId, req.user!.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Billing files (Matters) routes
  app.get('/api/billing-files', requireAuth, (req: AuthedRequest, res: Response) => {
    const files = getUserBillingFiles(req.user!.id);
    res.json({ files });
  });

  app.post('/api/billing-files', requireAuth, (req: AuthedRequest, res: Response) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const fixedUnitRate = Number(req.body?.fixedUnitRate);

    if (title.length < 1 || title.length > 160) {
      res.status(400).json({ error: 'Billing Name / Title is required.' });
      return;
    }
    if (!Number.isFinite(fixedUnitRate) || fixedUnitRate < 0) {
      res.status(400).json({ error: 'Fixed Unit Rate must be a valid non-negative number.' });
      return;
    }

    let clientId: number | null = null;
    let clientName = sanitizeShortText(req.body?.clientName, 160);
    let clientAddress = sanitizeShortText(req.body?.clientAddress, 300);
    let clientEmail = sanitizeShortText(req.body?.clientEmail, 160);
    let clientPhone = sanitizeShortText(req.body?.clientPhone, 60);
    let gstApplicable = req.body?.gstApplicable === false ? 0 : 1;
    let gstRate = 0.1;
    let paymentTerms = sanitizeShortText(req.body?.paymentTerms, 60) || 'Net 14';
    let feeArrangement =
      sanitizeShortText(req.body?.feeArrangement, 80) || 'Hourly (6-min units)';

    if (req.body?.clientId !== undefined && req.body?.clientId !== null && req.body?.clientId !== '') {
      const requestedClientId = Number(req.body.clientId);
      if (Number.isInteger(requestedClientId) && requestedClientId > 0) {
        const clientRow = db
          .prepare('SELECT * FROM clients WHERE id = ? AND user_id = ?')
          .get(requestedClientId, req.user!.id) as unknown as ClientRow | undefined;
        if (clientRow) {
          clientId = clientRow.id;
          clientName = clientName || clientRow.name;
          clientAddress = clientAddress || clientRow.billing_address;
          clientEmail = clientEmail || clientRow.email;
          clientPhone = clientPhone || clientRow.phone;
          gstApplicable =
            req.body?.gstApplicable === undefined ? clientRow.gst_applicable : gstApplicable;
          gstRate = clientRow.gst_rate;
          paymentTerms = sanitizeShortText(req.body?.paymentTerms, 60) || clientRow.payment_terms;
          feeArrangement =
            sanitizeShortText(req.body?.feeArrangement, 80) || clientRow.fee_arrangement;
        }
      }
    }

    const courtReference = sanitizeShortText(req.body?.courtReference, 160);
    const opposingParty = sanitizeShortText(req.body?.opposingParty, 160);
    const rawRetainer = Number(req.body?.retainerBalance ?? 0);
    const retainerBalance =
      Number.isFinite(rawRetainer) && rawRetainer >= 0 ? roundCurrency(rawRetainer) : 0;

    const createdAt = new Date().toISOString();
    const rateRounded = roundCurrency(fixedUnitRate);
    const result = db
      .prepare(
        `INSERT INTO billing_files (
          user_id, title, fixed_unit_rate, created_at,
          client_id, client_name, client_address, client_email, client_phone,
          court_reference, opposing_party, fee_arrangement,
          gst_applicable, gst_rate, payment_terms, retainer_balance, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        req.user!.id,
        title,
        rateRounded,
        createdAt,
        clientId,
        clientName,
        clientAddress,
        clientEmail,
        clientPhone,
        courtReference,
        opposingParty,
        feeArrangement,
        gstApplicable,
        gstRate,
        paymentTerms,
        retainerBalance
      );

    const fileRow = db
      .prepare('SELECT * FROM billing_files WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as unknown as BillingFileRow;

    res.status(201).json({
      file: formatFileRow(fileRow, []),
    });
  });

  app.put('/api/billing-files/:fileId', requireAuth, (req: AuthedRequest, res: Response) => {
    const fileId = Number(req.params.fileId);
    if (!Number.isInteger(fileId) || fileId <= 0) {
      res.status(400).json({ error: 'Invalid billing file ID.' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM billing_files WHERE id = ? AND user_id = ?')
      .get(fileId, req.user!.id) as unknown as BillingFileRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Billing file not found.' });
      return;
    }

    const title =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 160)
        : existing.title;
    const rawRate =
      req.body?.fixedUnitRate !== undefined ? Number(req.body.fixedUnitRate) : existing.fixed_unit_rate;
    if (!Number.isFinite(rawRate) || rawRate < 0) {
      res.status(400).json({ error: 'Fixed Unit Rate must be a valid non-negative number.' });
      return;
    }
    const fixedUnitRate = roundCurrency(rawRate);

    let clientId: number | null = existing.client_id;
    if (req.body?.clientId === null || req.body?.clientId === '') {
      clientId = null;
    } else if (req.body?.clientId !== undefined) {
      const requestedId = Number(req.body.clientId);
      if (Number.isInteger(requestedId) && requestedId > 0) {
        const clientRow = db
          .prepare('SELECT id FROM clients WHERE id = ? AND user_id = ?')
          .get(requestedId, req.user!.id) as { id: number } | undefined;
        clientId = clientRow ? clientRow.id : null;
      }
    }

    const clientName =
      req.body?.clientName !== undefined
        ? sanitizeShortText(req.body.clientName, 160)
        : existing.client_name;
    const clientAddress =
      req.body?.clientAddress !== undefined
        ? sanitizeShortText(req.body.clientAddress, 300)
        : existing.client_address;
    const clientEmail =
      req.body?.clientEmail !== undefined
        ? sanitizeShortText(req.body.clientEmail, 160)
        : existing.client_email;
    const clientPhone =
      req.body?.clientPhone !== undefined
        ? sanitizeShortText(req.body.clientPhone, 60)
        : existing.client_phone;
    const courtReference =
      req.body?.courtReference !== undefined
        ? sanitizeShortText(req.body.courtReference, 160)
        : existing.court_reference;
    const opposingParty =
      req.body?.opposingParty !== undefined
        ? sanitizeShortText(req.body.opposingParty, 160)
        : existing.opposing_party;
    const feeArrangement =
      req.body?.feeArrangement !== undefined
        ? sanitizeShortText(req.body.feeArrangement, 80) || 'Hourly (6-min units)'
        : existing.fee_arrangement;
    const gstApplicable =
      req.body?.gstApplicable !== undefined
        ? req.body.gstApplicable
          ? 1
          : 0
        : existing.gst_applicable;
    const rawGstRate =
      req.body?.gstRate !== undefined ? Number(req.body.gstRate) : existing.gst_rate;
    const gstRate =
      Number.isFinite(rawGstRate) && rawGstRate >= 0 && rawGstRate <= 1 ? rawGstRate : 0.1;
    const paymentTerms =
      req.body?.paymentTerms !== undefined
        ? sanitizeShortText(req.body.paymentTerms, 60) || 'Net 14'
        : existing.payment_terms;
    const rawRetainer =
      req.body?.retainerBalance !== undefined
        ? Number(req.body.retainerBalance)
        : existing.retainer_balance;
    if (!Number.isFinite(rawRetainer) || rawRetainer < 0) {
      res.status(400).json({ error: 'Retainer Balance must be a valid non-negative number.' });
      return;
    }
    const retainerBalance = roundCurrency(rawRetainer);
    const isActive =
      req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : existing.is_active;

    const recalculateTimeSheetEntries = req.body?.recalculateTimeSheetEntries === true;
    const includeFlatFeeEntries = req.body?.includeFlatFeeEntries === true;

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE billing_files
         SET title = ?, fixed_unit_rate = ?, client_id = ?, client_name = ?, client_address = ?,
             client_email = ?, client_phone = ?, court_reference = ?, opposing_party = ?,
             fee_arrangement = ?, gst_applicable = ?, gst_rate = ?, payment_terms = ?,
             retainer_balance = ?, is_active = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        title,
        fixedUnitRate,
        clientId,
        clientName,
        clientAddress,
        clientEmail,
        clientPhone,
        courtReference,
        opposingParty,
        feeArrangement,
        gstApplicable,
        gstRate,
        paymentTerms,
        retainerBalance,
        isActive,
        fileId,
        req.user!.id
      );

      if (recalculateTimeSheetEntries) {
        const tsRows = db
          .prepare(
            `SELECT id, units, amount, is_flat_fee
             FROM billing_entries
             WHERE file_id = ? AND user_id = ? AND entry_type = 'timesheet'`
          )
          .all(fileId, req.user!.id) as unknown as Array<{
          id: number;
          units: number;
          amount: number;
          is_flat_fee: number;
        }>;
        const nowIso = new Date().toISOString();
        const updateTsStmt = db.prepare(
          `UPDATE billing_entries
           SET amount = ?, is_flat_fee = ?, updated_at = ?
           WHERE id = ? AND user_id = ?`
        );
        for (const row of tsRows) {
          const isFlat = Boolean(row.is_flat_fee) || (row.units === 0 && row.amount > 0);
          if (!includeFlatFeeEntries && isFlat) {
            continue;
          }
          const nextAmount = roundCurrency(row.units * fixedUnitRate);
          updateTsStmt.run(nextAmount, 0, nowIso, row.id, req.user!.id);
        }
      }

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    const updatedFile = db
      .prepare('SELECT * FROM billing_files WHERE id = ?')
      .get(fileId) as unknown as BillingFileRow;
    const entryRows = db
      .prepare('SELECT * FROM billing_entries WHERE file_id = ? AND user_id = ? ORDER BY date ASC, id ASC')
      .all(fileId, req.user!.id) as unknown as BillingEntryRow[];

    res.json({ file: formatFileRow(updatedFile, entryRows.map(formatEntryRow)) });
  });

  app.post('/api/billing-files/:fileId/retainer', requireAuth, (req: AuthedRequest, res: Response) => {
    const fileId = Number(req.params.fileId);
    if (!Number.isInteger(fileId) || fileId <= 0) {
      res.status(400).json({ error: 'Invalid billing file ID.' });
      return;
    }
    const existing = db
      .prepare('SELECT * FROM billing_files WHERE id = ? AND user_id = ?')
      .get(fileId, req.user!.id) as unknown as BillingFileRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Billing file not found.' });
      return;
    }

    const depositAmount = Number(req.body?.depositAmount);
    if (!Number.isFinite(depositAmount) || depositAmount <= 0) {
      res.status(400).json({ error: 'Retainer deposit must be greater than zero.' });
      return;
    }

    const nextBalance = roundCurrency((existing.retainer_balance || 0) + depositAmount);
    db.prepare('UPDATE billing_files SET retainer_balance = ? WHERE id = ? AND user_id = ?').run(
      nextBalance,
      fileId,
      req.user!.id
    );

    const updatedFile = db
      .prepare('SELECT * FROM billing_files WHERE id = ?')
      .get(fileId) as unknown as BillingFileRow;
    const entryRows = db
      .prepare('SELECT * FROM billing_entries WHERE file_id = ? AND user_id = ? ORDER BY date ASC, id ASC')
      .all(fileId, req.user!.id) as unknown as BillingEntryRow[];

    res.json({ file: formatFileRow(updatedFile, entryRows.map(formatEntryRow)) });
  });

  app.delete('/api/billing-files/:fileId', requireAuth, (req: AuthedRequest, res: Response) => {
    const fileId = Number(req.params.fileId);
    if (!Number.isInteger(fileId) || fileId <= 0) {
      res.status(400).json({ error: 'Invalid billing file ID.' });
      return;
    }
    const info = db
      .prepare('DELETE FROM billing_files WHERE id = ? AND user_id = ?')
      .run(fileId, req.user!.id);

    if (info.changes === 0) {
      res.status(404).json({ error: 'Billing file not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Billing entries routes
  app.post('/api/billing-files/:fileId/entries', requireAuth, (req: AuthedRequest, res: Response) => {
    const fileId = Number(req.params.fileId);
    if (!Number.isInteger(fileId) || fileId <= 0) {
      res.status(400).json({ error: 'Invalid billing file ID.' });
      return;
    }

    const file = db
      .prepare('SELECT id, fixed_unit_rate FROM billing_files WHERE id = ? AND user_id = ?')
      .get(fileId, req.user!.id) as { id: number; fixed_unit_rate: number } | undefined;

    if (!file) {
      res.status(404).json({ error: 'Billing file not found.' });
      return;
    }

    const entryType = req.body?.entryType;
    const date = req.body?.date;
    const units = Number(req.body?.units);
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';

    if (typeof entryType !== 'string' || !ALLOWED_ENTRY_TYPES.has(entryType)) {
      res.status(400).json({ error: 'Invalid entry type.' });
      return;
    }
    if (!isValidIsoDate(date)) {
      res.status(400).json({ error: 'A valid date (YYYY-MM-DD) is required.' });
      return;
    }
    if (!Number.isFinite(units) || units < 0) {
      res.status(400).json({ error: 'Units must be a valid non-negative number.' });
      return;
    }
    if (description.length < 1 || description.length > 500) {
      res.status(400).json({ error: 'Description is required.' });
      return;
    }

    let disbursementType: string | null = null;
    let disbursementSubOption: string | null = null;
    let amount = roundCurrency(units * file.fixed_unit_rate);

    if (entryType === 'timesheet') {
      if (req.body?.isFlatFee === true && req.body?.amount !== undefined) {
        const flatAmount = Number(req.body.amount);
        if (!Number.isFinite(flatAmount) || flatAmount < 0) {
          res.status(400).json({ error: 'Flat fee amount must be a valid non-negative number.' });
          return;
        }
        amount = roundCurrency(flatAmount);
      } else if (req.body?.unitRate !== undefined) {
        const customRate = Number(req.body.unitRate);
        if (!Number.isFinite(customRate) || customRate < 0) {
          res.status(400).json({ error: 'Rate must be a valid non-negative number.' });
          return;
        }
        amount = roundCurrency(units * customRate);
      }
    } else {
      const rawDispType = req.body?.disbursementType;
      if (typeof rawDispType !== 'string' || !ALLOWED_DISBURSEMENT_TYPES.has(rawDispType)) {
        res.status(400).json({ error: 'Invalid Disbursement Type.' });
        return;
      }
      disbursementType = rawDispType;
      disbursementSubOption =
        typeof req.body?.disbursementSubOption === 'string' && req.body.disbursementSubOption.trim()
          ? req.body.disbursementSubOption.trim().slice(0, 100)
          : null;

      const rawAmount = Number(req.body?.amount);
      if (!Number.isFinite(rawAmount) || rawAmount < 0) {
        res.status(400).json({ error: 'Price / Amount must be a valid non-negative number.' });
        return;
      }
      amount = roundCurrency(rawAmount);
    }

    const billingStatus =
      typeof req.body?.billingStatus === 'string' && ALLOWED_BILLING_STATUSES.has(req.body.billingStatus)
        ? req.body.billingStatus
        : 'unbilled';
    const receiptRef = sanitizeShortText(req.body?.receiptRef, 200);
    const sourceApp =
      typeof req.body?.sourceApp === 'string' && ALLOWED_SOURCE_APPS.has(req.body.sourceApp)
        ? req.body.sourceApp
        : 'web';
    const externalSyncId = sanitizeShortText(req.body?.externalSyncId, 120) || null;
    const employeeName = sanitizeShortText(req.body?.employeeName, 120);
    const isFlatFee = req.body?.isFlatFee === true ? 1 : 0;
    const createdAt = new Date().toISOString();

    const result = db
      .prepare(
        `INSERT INTO billing_entries
         (file_id, user_id, entry_type, date, units, disbursement_type, disbursement_sub_option,
          description, amount, created_at, billing_status, invoice_id, receipt_ref, source_app, external_sync_id, employee_name, updated_at, is_flat_fee)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        fileId,
        req.user!.id,
        entryType,
        date,
        units,
        disbursementType,
        disbursementSubOption,
        description,
        amount,
        createdAt,
        billingStatus,
        receiptRef,
        sourceApp,
        externalSyncId,
        employeeName,
        createdAt,
        isFlatFee
      );

    const inserted = db
      .prepare('SELECT * FROM billing_entries WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as unknown as BillingEntryRow;

    res.status(201).json({ entry: formatEntryRow(inserted) });
  });

  app.put('/api/entries/:entryId', requireAuth, (req: AuthedRequest, res: Response) => {
    const entryId = Number(req.params.entryId);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      res.status(400).json({ error: 'Invalid entry ID.' });
      return;
    }

    const existing = db
      .prepare(
        `SELECT e.id, e.file_id, e.entry_type, e.billing_status, e.receipt_ref, e.source_app, e.employee_name, e.is_flat_fee, f.fixed_unit_rate
         FROM billing_entries e
         JOIN billing_files f ON f.id = e.file_id
         WHERE e.id = ? AND e.user_id = ?`
      )
      .get(entryId, req.user!.id) as
      | {
          id: number;
          file_id: number;
          entry_type: 'timesheet' | 'disbursement';
          billing_status: 'unbilled' | 'invoiced';
          receipt_ref: string;
          source_app: 'web' | 'companion';
          employee_name: string;
          is_flat_fee: number;
          fixed_unit_rate: number;
        }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Entry not found.' });
      return;
    }

    const date = req.body?.date;
    const units = Number(req.body?.units);
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';

    if (!isValidIsoDate(date)) {
      res.status(400).json({ error: 'A valid date (YYYY-MM-DD) is required.' });
      return;
    }
    if (!Number.isFinite(units) || units < 0) {
      res.status(400).json({ error: 'Units must be a valid non-negative number.' });
      return;
    }
    if (description.length < 1 || description.length > 500) {
      res.status(400).json({ error: 'Description is required.' });
      return;
    }

    let disbursementType: string | null = null;
    let disbursementSubOption: string | null = null;
    let amount = roundCurrency(units * existing.fixed_unit_rate);

    if (existing.entry_type === 'timesheet') {
      if (req.body?.isFlatFee === true && req.body?.amount !== undefined) {
        const flatAmount = Number(req.body.amount);
        if (!Number.isFinite(flatAmount) || flatAmount < 0) {
          res.status(400).json({ error: 'Flat fee amount must be a valid non-negative number.' });
          return;
        }
        amount = roundCurrency(flatAmount);
      } else if (req.body?.unitRate !== undefined) {
        const customRate = Number(req.body.unitRate);
        if (!Number.isFinite(customRate) || customRate < 0) {
          res.status(400).json({ error: 'Rate must be a valid non-negative number.' });
          return;
        }
        amount = roundCurrency(units * customRate);
      }
    } else {
      const rawDispType = req.body?.disbursementType;
      if (typeof rawDispType !== 'string' || !ALLOWED_DISBURSEMENT_TYPES.has(rawDispType)) {
        res.status(400).json({ error: 'Invalid Disbursement Type.' });
        return;
      }
      disbursementType = rawDispType;
      disbursementSubOption =
        typeof req.body?.disbursementSubOption === 'string' && req.body.disbursementSubOption.trim()
          ? req.body.disbursementSubOption.trim().slice(0, 100)
          : null;

      const rawAmount = Number(req.body?.amount);
      if (!Number.isFinite(rawAmount) || rawAmount < 0) {
        res.status(400).json({ error: 'Price / Amount must be a valid non-negative number.' });
        return;
      }
      amount = roundCurrency(rawAmount);
    }

    const receiptRef =
      req.body?.receiptRef !== undefined
        ? sanitizeShortText(req.body.receiptRef, 200)
        : existing.receipt_ref;
    const billingStatus =
      typeof req.body?.billingStatus === 'string' && ALLOWED_BILLING_STATUSES.has(req.body.billingStatus)
        ? req.body.billingStatus
        : existing.billing_status;
    const employeeName =
      req.body?.employeeName !== undefined
        ? sanitizeShortText(req.body.employeeName, 120)
        : existing.employee_name;
    const isFlatFee =
      req.body?.isFlatFee !== undefined
        ? req.body.isFlatFee === true
          ? 1
          : 0
        : existing.is_flat_fee;
    const updatedAt = new Date().toISOString();

    db.prepare(
      `UPDATE billing_entries
       SET date = ?, units = ?, disbursement_type = ?, disbursement_sub_option = ?,
           description = ?, amount = ?, receipt_ref = ?, billing_status = ?, employee_name = ?, updated_at = ?, is_flat_fee = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      date,
      units,
      disbursementType,
      disbursementSubOption,
      description,
      amount,
      receiptRef,
      billingStatus,
      employeeName,
      updatedAt,
      isFlatFee,
      entryId,
      req.user!.id
    );

    const updated = db
      .prepare('SELECT * FROM billing_entries WHERE id = ?')
      .get(entryId) as unknown as BillingEntryRow;

    res.json({ entry: formatEntryRow(updated) });
  });

  app.delete('/api/entries/:entryId', requireAuth, (req: AuthedRequest, res: Response) => {
    const entryId = Number(req.params.entryId);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      res.status(400).json({ error: 'Invalid entry ID.' });
      return;
    }
    const info = db
      .prepare('DELETE FROM billing_entries WHERE id = ? AND user_id = ?')
      .run(entryId, req.user!.id);

    if (info.changes === 0) {
      res.status(404).json({ error: 'Entry not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Companion app synchronization endpoints (no scanner UI on website; syncs entries & receipt refs cleanly)
  app.get('/api/sync/entries', requireAuth, (req: AuthedRequest, res: Response) => {
    const rows = db
      .prepare(
        `SELECT * FROM billing_entries WHERE user_id = ? ORDER BY updated_at DESC, id DESC`
      )
      .all(req.user!.id) as unknown as BillingEntryRow[];
    res.json({ entries: rows.map(formatEntryRow) });
  });

  app.post('/api/sync/entries', requireAuth, (req: AuthedRequest, res: Response) => {
    const fileId = Number(req.body?.fileId);
    const externalSyncId = sanitizeShortText(req.body?.externalSyncId, 120);
    const entryType = req.body?.entryType;
    const date = req.body?.date;
    const units = Number(req.body?.units);
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';

    if (!Number.isInteger(fileId) || fileId <= 0) {
      res.status(400).json({ error: 'Valid Matter / Billing File ID is required.' });
      return;
    }
    const file = db
      .prepare('SELECT id, fixed_unit_rate FROM billing_files WHERE id = ? AND user_id = ?')
      .get(fileId, req.user!.id) as { id: number; fixed_unit_rate: number } | undefined;
    if (!file) {
      res.status(404).json({ error: 'Matter / Billing file not found.' });
      return;
    }
    if (typeof entryType !== 'string' || !ALLOWED_ENTRY_TYPES.has(entryType)) {
      res.status(400).json({ error: 'Invalid entry type.' });
      return;
    }
    if (!isValidIsoDate(date)) {
      res.status(400).json({ error: 'A valid date (YYYY-MM-DD) is required.' });
      return;
    }
    if (!Number.isFinite(units) || units < 0 || !description) {
      res.status(400).json({ error: 'Valid units and description are required.' });
      return;
    }

    let disbursementType: string | null = null;
    let disbursementSubOption: string | null = null;
    let amount =
      req.body?.amount !== undefined && Number.isFinite(Number(req.body.amount))
        ? roundCurrency(Math.max(0, Number(req.body.amount)))
        : roundCurrency(units * file.fixed_unit_rate);

    if (entryType === 'disbursement') {
      const rawDispType = req.body?.disbursementType || 'Other';
      if (!ALLOWED_DISBURSEMENT_TYPES.has(rawDispType)) {
        res.status(400).json({ error: 'Invalid Disbursement Type.' });
        return;
      }
      disbursementType = rawDispType;
      disbursementSubOption = sanitizeShortText(req.body?.disbursementSubOption, 100) || null;
      amount = roundCurrency(Math.max(0, Number(req.body?.amount ?? 0)));
    }

    const receiptRef = sanitizeShortText(req.body?.receiptRef, 200);
    const employeeName = sanitizeShortText(req.body?.employeeName, 120);
    const nowIso = new Date().toISOString();

    if (externalSyncId) {
      const existing = db
        .prepare('SELECT id FROM billing_entries WHERE user_id = ? AND external_sync_id = ?')
        .get(req.user!.id, externalSyncId) as { id: number } | undefined;

      if (existing) {
        db.prepare(
          `UPDATE billing_entries
           SET file_id = ?, entry_type = ?, date = ?, units = ?, disbursement_type = ?,
               disbursement_sub_option = ?, description = ?, amount = ?, receipt_ref = ?,
               employee_name = ?, source_app = 'companion', updated_at = ?
           WHERE id = ? AND user_id = ?`
        ).run(
          fileId,
          entryType,
          date,
          units,
          disbursementType,
          disbursementSubOption,
          description,
          amount,
          receiptRef,
          employeeName,
          nowIso,
          existing.id,
          req.user!.id
        );
        const updated = db
          .prepare('SELECT * FROM billing_entries WHERE id = ?')
          .get(existing.id) as unknown as BillingEntryRow;
        res.json({ entry: formatEntryRow(updated), synced: 'updated' });
        return;
      }
    }

    const result = db
      .prepare(
        `INSERT INTO billing_entries
         (file_id, user_id, entry_type, date, units, disbursement_type, disbursement_sub_option,
          description, amount, created_at, billing_status, invoice_id, receipt_ref, source_app, external_sync_id, employee_name, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unbilled', NULL, ?, 'companion', ?, ?, ?)`
      )
      .run(
        fileId,
        req.user!.id,
        entryType,
        date,
        units,
        disbursementType,
        disbursementSubOption,
        description,
        amount,
        nowIso,
        receiptRef,
        externalSyncId || null,
        employeeName,
        nowIso
      );

    const inserted = db
      .prepare('SELECT * FROM billing_entries WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as unknown as BillingEntryRow;
    res.status(201).json({ entry: formatEntryRow(inserted), synced: 'created' });
  });

  // Invoices & Batching routes
  app.get('/api/invoices', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ invoices: getUserInvoices(req.user!.id) });
  });

  app.post('/api/billing-files/:fileId/invoices', requireAuth, (req: AuthedRequest, res: Response) => {
    const fileId = Number(req.params.fileId);
    if (!Number.isInteger(fileId) || fileId <= 0) {
      res.status(400).json({ error: 'Invalid Matter / Billing File ID.' });
      return;
    }

    const file = db
      .prepare('SELECT * FROM billing_files WHERE id = ? AND user_id = ?')
      .get(fileId, req.user!.id) as unknown as BillingFileRow | undefined;
    if (!file) {
      res.status(404).json({ error: 'Matter / Billing file not found.' });
      return;
    }

    const entryIds = Array.isArray(req.body?.entryIds)
      ? req.body.entryIds.map(Number).filter((id: number) => Number.isInteger(id) && id > 0)
      : null;

    let entriesToBill = db
      .prepare(
        `SELECT * FROM billing_entries
         WHERE file_id = ? AND user_id = ? AND billing_status = 'unbilled'
         ORDER BY date ASC, id ASC`
      )
      .all(fileId, req.user!.id) as unknown as BillingEntryRow[];

    if (entryIds && entryIds.length > 0) {
      const idSet = new Set(entryIds);
      entriesToBill = entriesToBill.filter((e) => idSet.has(e.id));
    }

    if (entriesToBill.length === 0) {
      res.status(400).json({ error: 'No unbilled entries available to invoice for this Matter.' });
      return;
    }

    const issueDate = isValidIsoDate(req.body?.issueDate)
      ? req.body.issueDate
      : getTodayIsoDateServer();
    const paymentTerms = sanitizeShortText(req.body?.paymentTerms, 60) || file.payment_terms || 'Net 14';
    const rawDiscount = Number(req.body?.discountAmount ?? 0);
    if (!Number.isFinite(rawDiscount) || rawDiscount < 0) {
      res.status(400).json({ error: 'Discount must be a valid non-negative number.' });
      return;
    }
    const discountAmount = roundCurrency(rawDiscount);
    const gstApplicable =
      req.body?.gstApplicable !== undefined
        ? Boolean(req.body.gstApplicable)
        : Boolean(file.gst_applicable ?? 1);
    const rawGstRate =
      req.body?.gstRate !== undefined ? Number(req.body.gstRate) : Number(file.gst_rate ?? 0.1);
    const gstRate = Number.isFinite(rawGstRate) && rawGstRate >= 0 && rawGstRate <= 1 ? rawGstRate : 0.1;
    const notes = sanitizeShortText(req.body?.notes, 500);
    const status =
      typeof req.body?.status === 'string' && ALLOWED_INVOICE_STATUSES.has(req.body.status)
        ? (req.body.status as 'draft' | 'approved' | 'sent')
        : 'draft';

    const invoice = createInvoiceForFileTransaction({
      userId: req.user!.id,
      file,
      entriesToBill,
      discountAmount,
      gstApplicable,
      gstRate,
      issueDate,
      paymentTerms,
      notes,
      status,
    });

    res.status(201).json({
      invoice,
      files: getUserBillingFiles(req.user!.id),
    });
  });

  app.post('/api/invoices/batch-generate', requireAuth, (req: AuthedRequest, res: Response) => {
    const activeFiles = db
      .prepare('SELECT * FROM billing_files WHERE user_id = ? AND is_active = 1 ORDER BY id DESC')
      .all(req.user!.id) as unknown as BillingFileRow[];

    const issueDate = getTodayIsoDateServer();
    const createdInvoices: ReturnType<typeof formatInvoiceRow>[] = [];

    for (const file of activeFiles) {
      const unbilled = db
        .prepare(
          `SELECT * FROM billing_entries
           WHERE file_id = ? AND user_id = ? AND billing_status = 'unbilled'
           ORDER BY date ASC, id ASC`
        )
        .all(file.id, req.user!.id) as unknown as BillingEntryRow[];

      if (unbilled.length === 0) continue;

      const inv = createInvoiceForFileTransaction({
        userId: req.user!.id,
        file,
        entriesToBill: unbilled,
        discountAmount: 0,
        gstApplicable: Boolean(file.gst_applicable ?? 1),
        gstRate: Number.isFinite(file.gst_rate) ? file.gst_rate : 0.1,
        issueDate,
        paymentTerms: file.payment_terms || 'Net 14',
        notes: 'Batch generated from unbilled work queue.',
        status: 'draft',
      });
      createdInvoices.push(inv);
    }

    if (createdInvoices.length === 0) {
      res.status(400).json({ error: 'No active Matters have pending unbilled entries.' });
      return;
    }

    res.status(201).json({
      invoices: createdInvoices,
      allInvoices: getUserInvoices(req.user!.id),
      files: getUserBillingFiles(req.user!.id),
    });
  });

  app.post('/api/invoices/:invoiceId/duplicate', requireAuth, (req: AuthedRequest, res: Response) => {
    const invoiceId = Number(req.params.invoiceId);
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      res.status(400).json({ error: 'Invalid invoice ID.' });
      return;
    }
    const sourceRow = db
      .prepare('SELECT * FROM invoices WHERE id = ? AND user_id = ?')
      .get(invoiceId, req.user!.id) as unknown as InvoiceRow | undefined;
    if (!sourceRow) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    const file = db
      .prepare('SELECT * FROM billing_files WHERE id = ? AND user_id = ?')
      .get(sourceRow.file_id, req.user!.id) as unknown as BillingFileRow | undefined;
    if (!file) {
      res.status(404).json({ error: 'Associated Matter not found.' });
      return;
    }

    let sourceItems: InvoiceLineInput[] = [];
    try {
      const parsed = JSON.parse(sourceRow.line_items_json);
      if (Array.isArray(parsed)) {
        sourceItems = parsed.map((li) => ({
          entryId: null,
          entryType: li.entryType === 'disbursement' ? 'disbursement' : 'timesheet',
          date: getTodayIsoDateServer(),
          units: Number(li.units) || 0,
          disbursementType: li.disbursementType ?? null,
          description: String(li.description || ''),
          receiptRef: String(li.receiptRef || ''),
          amount: roundCurrency(Number(li.amount) || 0),
        }));
      }
    } catch {
      sourceItems = [];
    }

    const issueDate = getTodayIsoDateServer();
    const duplicated = createInvoiceForFileTransaction({
      userId: req.user!.id,
      file,
      entriesToBill: [],
      customLineItems: sourceItems,
      discountAmount: sourceRow.discount_amount,
      gstApplicable: Boolean(sourceRow.gst_applicable),
      gstRate: sourceRow.gst_rate,
      issueDate,
      paymentTerms: sourceRow.payment_terms || file.payment_terms || 'Net 14',
      notes: `Duplicated from ${sourceRow.invoice_number}`,
      status: 'draft',
    });

    res.status(201).json({
      invoice: duplicated,
      files: getUserBillingFiles(req.user!.id),
    });
  });

  app.post('/api/invoices/bulk-approve', requireAuth, (req: AuthedRequest, res: Response) => {
    const invoiceIds = Array.isArray(req.body?.invoiceIds)
      ? req.body.invoiceIds.map(Number).filter((id: number) => Number.isInteger(id) && id > 0)
      : [];
    const sentVia = sanitizeShortText(req.body?.sentVia, 40) || 'email';
    const nextStatus: 'approved' | 'sent' = req.body?.markSent ? 'sent' : 'approved';

    if (invoiceIds.length === 0) {
      res.status(400).json({ error: 'Select at least one invoice to approve.' });
      return;
    }

    const updateStmt = db.prepare(
      `UPDATE invoices SET status = ?, sent_via = ? WHERE id = ? AND user_id = ?`
    );
    for (const id of invoiceIds) {
      updateStmt.run(nextStatus, sentVia, id, req.user!.id);
    }

    res.json({
      invoices: getUserInvoices(req.user!.id),
    });
  });

  app.delete('/api/invoices/:invoiceId', requireAuth, (req: AuthedRequest, res: Response) => {
    const invoiceId = Number(req.params.invoiceId);
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      res.status(400).json({ error: 'Invalid invoice ID.' });
      return;
    }
    const row = db
      .prepare('SELECT * FROM invoices WHERE id = ? AND user_id = ?')
      .get(invoiceId, req.user!.id) as unknown as InvoiceRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `UPDATE billing_entries
         SET billing_status = 'unbilled', invoice_id = NULL
         WHERE invoice_id = ? AND user_id = ?`
      ).run(invoiceId, req.user!.id);

      if (row.retainer_applied > 0) {
        db.prepare(
          `UPDATE billing_files
           SET retainer_balance = retainer_balance + ?
           WHERE id = ? AND user_id = ?`
        ).run(row.retainer_applied, row.file_id, req.user!.id);
      }

      db.prepare('DELETE FROM invoices WHERE id = ? AND user_id = ?').run(invoiceId, req.user!.id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({
      ok: true,
      files: getUserBillingFiles(req.user!.id),
    });
  });

  app.post('/api/invoices/kumulsoft-push', requireAuth, async (req: AuthedRequest, res: Response) => {
    const invoiceIds = Array.isArray(req.body?.invoiceIds)
      ? req.body.invoiceIds.map(Number).filter((id: number) => Number.isInteger(id) && id > 0)
      : [];
    const webhookUrl = sanitizeShortText(req.body?.webhookUrl, 300);

    const allInvoices = getUserInvoices(req.user!.id);
    const targetInvoices =
      invoiceIds.length > 0
        ? allInvoices.filter((inv) => invoiceIds.includes(inv.id))
        : allInvoices;

    if (targetInvoices.length === 0) {
      res.status(400).json({ error: 'No invoices available to push to Kumulsoft.' });
      return;
    }

    const payload = {
      platform: 'Kumulsoft-Accounting-Sync',
      schemaVersion: '1.0',
      currency: 'PGK',
      exportedAt: new Date().toISOString(),
      invoices: targetInvoices,
    };

    if (!webhookUrl) {
      res.json({
        delivered: false,
        mode: 'payload-prepared',
        message: `Prepared Kumulsoft API payload for ${targetInvoices.length} invoice(s). Provide an external HTTPS webhook URL to dispatch live.`,
        payload,
      });
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(webhookUrl);
    } catch {
      res.status(400).json({ error: 'Invalid webhook URL.' });
      return;
    }

    const hostname = parsedUrl.hostname.toLowerCase();
    const isUnsafeHost =
      parsedUrl.protocol !== 'https:' ||
      hostname === 'localhost' ||
      hostname.startsWith('127.') ||
      hostname.startsWith('10.') ||
      hostname.startsWith('192.168.') ||
      hostname === '169.254.169.254' ||
      hostname === '::1';

    if (isUnsafeHost) {
      res.status(400).json({
        error: 'Webhook URL must use HTTPS and point to a public Kumulsoft API endpoint.',
      });
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const upstream = await fetch(parsedUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      res.json({
        delivered: upstream.ok,
        status: upstream.status,
        mode: 'webhook-dispatched',
        message: upstream.ok
          ? `Dispatched ${targetInvoices.length} invoice(s) to Kumulsoft webhook (${upstream.status}).`
          : `Kumulsoft webhook responded with HTTP ${upstream.status}.`,
        payload,
      });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `Failed to reach Kumulsoft webhook: ${err.message}`
            : 'Failed to reach Kumulsoft webhook.',
      });
    }
  });

  // Full Workspace Backup Export & Atomic Restore
  app.get('/api/backup/export', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({
      format: 'legal-billing-backup',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      accountName: req.user!.accountName,
      clients: getUserClients(req.user!.id),
      files: getUserBillingFiles(req.user!.id),
      invoices: getUserInvoices(req.user!.id),
    });
  });

  app.post('/api/backup/restore', requireAuth, (req: AuthedRequest, res: Response) => {
    const rawClients = req.body?.clients;
    const rawFiles = req.body?.files;
    const rawInvoices = req.body?.invoices;

    if (!Array.isArray(rawClients) || !Array.isArray(rawFiles) || !Array.isArray(rawInvoices)) {
      res.status(400).json({ error: 'Backup payload must include clients, files, and invoices arrays.' });
      return;
    }

    const userId = req.user!.id;
    const nowIso = new Date().toISOString();

    try {
      // Validate everything before opening write transaction
      const validatedClients = rawClients.map((c: Record<string, unknown>, idx: number) => {
        if (!c || typeof c !== 'object') {
          throw new Error(`Invalid client entry at index ${idx}.`);
        }
        const name = sanitizeShortText(c.name, 160);
        if (!name) throw new Error(`Client #${idx + 1} is missing a name.`);
        const defaultRate = Number(c.defaultHourlyRate ?? 60);
        if (!Number.isFinite(defaultRate) || defaultRate < 0) {
          throw new Error(`Client "${name}" has an invalid default rate.`);
        }
        const gstRate = Number(c.gstRate ?? 0.1);
        if (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 1) {
          throw new Error(`Client "${name}" has an invalid GST rate.`);
        }
        return {
          oldId: typeof c.id === 'number' && Number.isInteger(c.id) ? c.id : idx + 1,
          name,
          billingAddress: sanitizeShortText(c.billingAddress, 300),
          email: sanitizeShortText(c.email, 160),
          phone: sanitizeShortText(c.phone, 60),
          gstApplicable: c.gstApplicable === false ? 0 : 1,
          gstRate,
          paymentTerms: sanitizeShortText(c.paymentTerms, 60) || 'Net 14',
          defaultHourlyRate: roundCurrency(defaultRate),
          feeArrangement: sanitizeShortText(c.feeArrangement, 80) || 'Hourly (6-min units)',
          createdAt: typeof c.createdAt === 'string' && c.createdAt ? c.createdAt : nowIso,
        };
      });

      const validatedFiles = rawFiles.map((f: Record<string, unknown>, idx: number) => {
        if (!f || typeof f !== 'object') {
          throw new Error(`Invalid billing file entry at index ${idx}.`);
        }
        const title = sanitizeShortText(f.title, 160);
        if (!title) throw new Error(`Billing file #${idx + 1} is missing a title.`);
        const fixedUnitRate = Number(f.fixedUnitRate);
        if (!Number.isFinite(fixedUnitRate) || fixedUnitRate < 0) {
          throw new Error(`Billing file "${title}" has an invalid Fixed Unit Rate.`);
        }
        const retainerBalance = Number(f.retainerBalance ?? 0);
        if (!Number.isFinite(retainerBalance) || retainerBalance < 0) {
          throw new Error(`Billing file "${title}" has an invalid Retainer Balance.`);
        }
        const gstRate = Number(f.gstRate ?? 0.1);
        if (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 1) {
          throw new Error(`Billing file "${title}" has an invalid GST rate.`);
        }
        if (!Array.isArray(f.entries)) {
          throw new Error(`Billing file "${title}" is missing its entries array.`);
        }
        const entries = f.entries.map((rawE: unknown, eIdx: number) => {
          if (!rawE || typeof rawE !== 'object') {
            throw new Error(`Invalid entry #${eIdx + 1} in "${title}".`);
          }
          const e = rawE as Record<string, unknown>;
          const entryType = e.entryType;
          if (typeof entryType !== 'string' || !ALLOWED_ENTRY_TYPES.has(entryType)) {
            throw new Error(`Entry #${eIdx + 1} in "${title}" has invalid entryType.`);
          }
          if (!isValidIsoDate(e.date)) {
            throw new Error(`Entry #${eIdx + 1} in "${title}" has an invalid calendar date.`);
          }
          const units = Number(e.units);
          const amount = Number(e.amount);
          if (!Number.isFinite(units) || units < 0 || !Number.isFinite(amount) || amount < 0) {
            throw new Error(`Entry #${eIdx + 1} in "${title}" has invalid units or amount.`);
          }
          const description = sanitizeShortText(e.description, 500);
          if (!description) {
            throw new Error(`Entry #${eIdx + 1} in "${title}" is missing a description.`);
          }
          let disbursementType: string | null = null;
          if (entryType === 'disbursement') {
            const dt = typeof e.disbursementType === 'string' ? e.disbursementType : 'Other';
            if (!ALLOWED_DISBURSEMENT_TYPES.has(dt)) {
              throw new Error(`Entry #${eIdx + 1} in "${title}" has invalid Disbursement Type "${dt}".`);
            }
            disbursementType = dt;
          }
          return {
            entryType,
            date: e.date,
            units,
            disbursementType,
            disbursementSubOption: sanitizeShortText(e.disbursementSubOption, 100) || null,
            description,
            amount: roundCurrency(amount),
            createdAt: typeof e.createdAt === 'string' && e.createdAt ? e.createdAt : nowIso,
            billingStatus:
              typeof e.billingStatus === 'string' && ALLOWED_BILLING_STATUSES.has(e.billingStatus)
                ? e.billingStatus
                : 'unbilled',
            oldInvoiceId:
              typeof e.invoiceId === 'number' && Number.isInteger(e.invoiceId) ? e.invoiceId : null,
            receiptRef: sanitizeShortText(e.receiptRef, 200),
            sourceApp:
              typeof e.sourceApp === 'string' && ALLOWED_SOURCE_APPS.has(e.sourceApp)
                ? e.sourceApp
                : 'web',
            externalSyncId: sanitizeShortText(e.externalSyncId, 120) || null,
            employeeName: sanitizeShortText(e.employeeName, 120),
            updatedAt: typeof e.updatedAt === 'string' && e.updatedAt ? e.updatedAt : nowIso,
            isFlatFee: e.isFlatFee === true ? 1 : 0,
          };
        });

        return {
          oldId: typeof f.id === 'number' && Number.isInteger(f.id) ? f.id : idx + 1,
          title,
          fixedUnitRate: roundCurrency(fixedUnitRate),
          createdAt: typeof f.createdAt === 'string' && f.createdAt ? f.createdAt : nowIso,
          oldClientId:
            typeof f.clientId === 'number' && Number.isInteger(f.clientId) ? f.clientId : null,
          clientName: sanitizeShortText(f.clientName, 160),
          clientAddress: sanitizeShortText(f.clientAddress, 300),
          clientEmail: sanitizeShortText(f.clientEmail, 160),
          clientPhone: sanitizeShortText(f.clientPhone, 60),
          courtReference: sanitizeShortText(f.courtReference, 160),
          opposingParty: sanitizeShortText(f.opposingParty, 160),
          feeArrangement: sanitizeShortText(f.feeArrangement, 80) || 'Hourly (6-min units)',
          gstApplicable: f.gstApplicable === false ? 0 : 1,
          gstRate,
          paymentTerms: sanitizeShortText(f.paymentTerms, 60) || 'Net 14',
          retainerBalance: roundCurrency(retainerBalance),
          isActive: f.isActive === false ? 0 : 1,
          entries,
        };
      });

      const validatedInvoices = rawInvoices.map((rawInv: Record<string, unknown>, idx: number) => {
        if (!rawInv || typeof rawInv !== 'object') {
          throw new Error(`Invalid invoice record at index ${idx}.`);
        }
        const invoiceNumber = sanitizeShortText(rawInv.invoiceNumber, 80);
        if (!invoiceNumber) {
          throw new Error(`Invoice #${idx + 1} is missing an invoice number.`);
        }
        const issueDate = isValidIsoDate(rawInv.issueDate)
          ? rawInv.issueDate
          : getTodayIsoDateServer();
        const dueDate = isValidIsoDate(rawInv.dueDate) ? rawInv.dueDate : issueDate;
        const status =
          typeof rawInv.status === 'string' && ALLOWED_INVOICE_STATUSES.has(rawInv.status)
            ? rawInv.status
            : 'draft';
        const lineItems = Array.isArray(rawInv.lineItems) ? rawInv.lineItems : [];
        const safeNum = (v: unknown, label: string) => {
          const n = Number(v ?? 0);
          if (!Number.isFinite(n) || n < 0) {
            throw new Error(`Invoice ${invoiceNumber} has invalid ${label}.`);
          }
          return roundCurrency(n);
        };
        const gstRate = Number(rawInv.gstRate ?? 0.1);
        if (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 1) {
          throw new Error(`Invoice ${invoiceNumber} has invalid GST rate.`);
        }
        return {
          oldId: typeof rawInv.id === 'number' && Number.isInteger(rawInv.id) ? rawInv.id : idx + 1,
          oldFileId:
            typeof rawInv.fileId === 'number' && Number.isInteger(rawInv.fileId) ? rawInv.fileId : 0,
          matterTitle: sanitizeShortText(rawInv.matterTitle, 160),
          invoiceNumber,
          status,
          issueDate,
          dueDate,
          paymentTerms: sanitizeShortText(rawInv.paymentTerms, 60) || 'Net 14',
          clientName: sanitizeShortText(rawInv.clientName, 160),
          clientAddress: sanitizeShortText(rawInv.clientAddress, 300),
          clientEmail: sanitizeShortText(rawInv.clientEmail, 160),
          clientPhone: sanitizeShortText(rawInv.clientPhone, 60),
          courtReference: sanitizeShortText(rawInv.courtReference, 160),
          opposingParty: sanitizeShortText(rawInv.opposingParty, 160),
          feeArrangement: sanitizeShortText(rawInv.feeArrangement, 80) || 'Hourly (6-min units)',
          agreedRate: safeNum(rawInv.agreedRate ?? 60, 'agreedRate'),
          professionalFeesSubtotal: safeNum(rawInv.professionalFeesSubtotal, 'fees subtotal'),
          discountAmount: safeNum(rawInv.discountAmount, 'discount'),
          gstApplicable: rawInv.gstApplicable === false ? 0 : 1,
          gstRate,
          gstAmount: safeNum(rawInv.gstAmount, 'GST amount'),
          disbursementsSubtotal: safeNum(rawInv.disbursementsSubtotal, 'disbursements subtotal'),
          invoiceTotal: safeNum(rawInv.invoiceTotal, 'invoice total'),
          retainerApplied: safeNum(rawInv.retainerApplied, 'retainer applied'),
          balanceDue: safeNum(rawInv.balanceDue, 'balance due'),
          remainingRetainer: safeNum(rawInv.remainingRetainer, 'remaining retainer'),
          lineItemsJson: JSON.stringify(lineItems),
          sentVia: sanitizeShortText(rawInv.sentVia, 40),
          notes: sanitizeShortText(rawInv.notes, 500),
          createdAt:
            typeof rawInv.createdAt === 'string' && rawInv.createdAt ? rawInv.createdAt : nowIso,
        };
      });

      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('DELETE FROM invoices WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM billing_entries WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM billing_files WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM clients WHERE user_id = ?').run(userId);

        const clientIdMap = new Map<number, number>();
        const insertClientStmt = db.prepare(
          `INSERT INTO clients
           (user_id, name, billing_address, email, phone, gst_applicable, gst_rate, payment_terms, default_hourly_rate, fee_arrangement, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const c of validatedClients) {
          const resClient = insertClientStmt.run(
            userId,
            c.name,
            c.billingAddress,
            c.email,
            c.phone,
            c.gstApplicable,
            c.gstRate,
            c.paymentTerms,
            c.defaultHourlyRate,
            c.feeArrangement,
            c.createdAt
          );
          clientIdMap.set(c.oldId, Number(resClient.lastInsertRowid));
        }

        const fileIdMap = new Map<number, number>();
        const insertFileStmt = db.prepare(
          `INSERT INTO billing_files (
            user_id, title, fixed_unit_rate, created_at,
            client_id, client_name, client_address, client_email, client_phone,
            court_reference, opposing_party, fee_arrangement,
            gst_applicable, gst_rate, payment_terms, retainer_balance, is_active
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const f of validatedFiles) {
          const mappedClientId =
            f.oldClientId !== null ? (clientIdMap.get(f.oldClientId) ?? null) : null;
          const resFile = insertFileStmt.run(
            userId,
            f.title,
            f.fixedUnitRate,
            f.createdAt,
            mappedClientId,
            f.clientName,
            f.clientAddress,
            f.clientEmail,
            f.clientPhone,
            f.courtReference,
            f.opposingParty,
            f.feeArrangement,
            f.gstApplicable,
            f.gstRate,
            f.paymentTerms,
            f.retainerBalance,
            f.isActive
          );
          fileIdMap.set(f.oldId, Number(resFile.lastInsertRowid));
        }

        const invoiceIdMap = new Map<number, number>();
        const insertInvoiceStmt = db.prepare(
          `INSERT INTO invoices (
            user_id, file_id, matter_title, invoice_number, status,
            issue_date, due_date, payment_terms,
            client_name, client_address, client_email, client_phone,
            court_reference, opposing_party, fee_arrangement, agreed_rate,
            professional_fees_subtotal, discount_amount, gst_applicable, gst_rate, gst_amount,
            disbursements_subtotal, invoice_total, retainer_applied, balance_due, remaining_retainer,
            line_items_json, sent_via, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const inv of validatedInvoices) {
          let mappedFileId = fileIdMap.get(inv.oldFileId) ?? null;
          if (mappedFileId === null) {
            // If backup invoice referenced a deleted file, create an archival placeholder file or use first file
            const fallback = fileIdMap.values().next().value as number | undefined;
            if (fallback !== undefined) {
              mappedFileId = fallback;
            } else {
              const placeholder = insertFileStmt.run(
                userId,
                inv.matterTitle || `Restored Matter (${inv.invoiceNumber})`,
                inv.agreedRate,
                inv.createdAt,
                null,
                inv.clientName,
                inv.clientAddress,
                inv.clientEmail,
                inv.clientPhone,
                inv.courtReference,
                inv.opposingParty,
                inv.feeArrangement,
                inv.gstApplicable,
                inv.gstRate,
                inv.paymentTerms,
                0,
                1
              );
              mappedFileId = Number(placeholder.lastInsertRowid);
            }
          }
          const resInv = insertInvoiceStmt.run(
            userId,
            mappedFileId,
            inv.matterTitle,
            inv.invoiceNumber,
            inv.status,
            inv.issueDate,
            inv.dueDate,
            inv.paymentTerms,
            inv.clientName,
            inv.clientAddress,
            inv.clientEmail,
            inv.clientPhone,
            inv.courtReference,
            inv.opposingParty,
            inv.feeArrangement,
            inv.agreedRate,
            inv.professionalFeesSubtotal,
            inv.discountAmount,
            inv.gstApplicable,
            inv.gstRate,
            inv.gstAmount,
            inv.disbursementsSubtotal,
            inv.invoiceTotal,
            inv.retainerApplied,
            inv.balanceDue,
            inv.remainingRetainer,
            inv.lineItemsJson,
            inv.sentVia,
            inv.notes,
            inv.createdAt
          );
          invoiceIdMap.set(inv.oldId, Number(resInv.lastInsertRowid));
        }

        const insertEntryStmt = db.prepare(
          `INSERT INTO billing_entries
           (file_id, user_id, entry_type, date, units, disbursement_type, disbursement_sub_option,
            description, amount, created_at, billing_status, invoice_id, receipt_ref, source_app, external_sync_id, employee_name, updated_at, is_flat_fee)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const f of validatedFiles) {
          const newFileId = fileIdMap.get(f.oldId)!;
          for (const e of f.entries) {
            const mappedInvoiceId =
              e.oldInvoiceId !== null ? (invoiceIdMap.get(e.oldInvoiceId) ?? null) : null;
            insertEntryStmt.run(
              newFileId,
              userId,
              e.entryType,
              e.date,
              e.units,
              e.disbursementType,
              e.disbursementSubOption,
              e.description,
              e.amount,
              e.createdAt,
              e.billingStatus,
              mappedInvoiceId,
              e.receiptRef,
              e.sourceApp,
              e.externalSyncId,
              e.employeeName,
              e.updatedAt,
              e.isFlatFee
            );
          }
        }

        db.exec('COMMIT');
      } catch (txErr) {
        db.exec('ROLLBACK');
        throw txErr;
      }

      res.json({
        clients: getUserClients(userId),
        files: getUserBillingFiles(userId),
        invoices: getUserInvoices(userId),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to restore backup payload.',
      });
    }
  });

  // Book-Keeping routes
  app.get('/api/bookkeeping', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ records: getUserBookKeepingRecords(req.user!.id) });
  });

  app.post('/api/bookkeeping', requireAuth, (req: AuthedRequest, res: Response) => {
    const clientName = sanitizeShortText(req.body?.clientName, 160);
    if (!clientName) {
      res.status(400).json({ error: 'Client Name is required.' });
      return;
    }
    const rawFee = Number(req.body?.totalAgreedFee ?? 0);
    if (!Number.isFinite(rawFee) || rawFee < 0) {
      res.status(400).json({ error: 'Total Agreed Fee must be a valid non-negative number.' });
      return;
    }
    const totalAgreedFee = roundCurrency(rawFee);
    const matterReference = sanitizeShortText(req.body?.matterReference, 160);
    const phone = sanitizeShortText(req.body?.phone, 60);
    const email = sanitizeShortText(req.body?.email, 160);
    const address = sanitizeShortText(req.body?.address, 300);
    const notes = sanitizeShortText(req.body?.notes, 1000);
    const nowIso = new Date().toISOString();

    const result = db
      .prepare(
        `INSERT INTO bookkeeping_records
         (user_id, client_name, matter_reference, phone, email, address, total_agreed_fee, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.user!.id,
        clientName,
        matterReference,
        phone,
        email,
        address,
        totalAgreedFee,
        notes,
        nowIso,
        nowIso
      );

    const inserted = db
      .prepare('SELECT * FROM bookkeeping_records WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as unknown as BookKeepingRecordRow;

    res.status(201).json({ record: formatBookKeepingRecordRow(inserted, []) });
  });

  app.put('/api/bookkeeping/:recordId', requireAuth, (req: AuthedRequest, res: Response) => {
    const recordId = Number(req.params.recordId);
    if (!Number.isInteger(recordId) || recordId <= 0) {
      res.status(400).json({ error: 'Invalid Book-Keeping record ID.' });
      return;
    }
    const existing = db
      .prepare('SELECT * FROM bookkeeping_records WHERE id = ? AND user_id = ?')
      .get(recordId, req.user!.id) as unknown as BookKeepingRecordRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Book-Keeping record not found.' });
      return;
    }

    const clientName = sanitizeShortText(req.body?.clientName, 160);
    if (!clientName) {
      res.status(400).json({ error: 'Client Name is required.' });
      return;
    }
    const rawFee = Number(req.body?.totalAgreedFee ?? existing.total_agreed_fee);
    if (!Number.isFinite(rawFee) || rawFee < 0) {
      res.status(400).json({ error: 'Total Agreed Fee must be a valid non-negative number.' });
      return;
    }
    const totalAgreedFee = roundCurrency(rawFee);
    const matterReference = sanitizeShortText(req.body?.matterReference, 160);
    const phone = sanitizeShortText(req.body?.phone, 60);
    const email = sanitizeShortText(req.body?.email, 160);
    const address = sanitizeShortText(req.body?.address, 300);
    const notes = sanitizeShortText(req.body?.notes, 1000);
    const updatedAt = new Date().toISOString();

    db.prepare(
      `UPDATE bookkeeping_records
       SET client_name = ?, matter_reference = ?, phone = ?, email = ?, address = ?,
           total_agreed_fee = ?, notes = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      clientName,
      matterReference,
      phone,
      email,
      address,
      totalAgreedFee,
      notes,
      updatedAt,
      recordId,
      req.user!.id
    );

    const updated = db
      .prepare('SELECT * FROM bookkeeping_records WHERE id = ?')
      .get(recordId) as unknown as BookKeepingRecordRow;
    const entryRows = db
      .prepare(
        'SELECT * FROM bookkeeping_entries WHERE record_id = ? AND user_id = ? ORDER BY date ASC, id ASC'
      )
      .all(recordId, req.user!.id) as unknown as BookKeepingEntryRow[];

    res.json({
      record: formatBookKeepingRecordRow(updated, entryRows.map(formatBookKeepingEntryRow)),
    });
  });

  app.delete('/api/bookkeeping/:recordId', requireAuth, (req: AuthedRequest, res: Response) => {
    const recordId = Number(req.params.recordId);
    if (!Number.isInteger(recordId) || recordId <= 0) {
      res.status(400).json({ error: 'Invalid Book-Keeping record ID.' });
      return;
    }
    const info = db
      .prepare('DELETE FROM bookkeeping_records WHERE id = ? AND user_id = ?')
      .run(recordId, req.user!.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Book-Keeping record not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/bookkeeping/:recordId/entries', requireAuth, (req: AuthedRequest, res: Response) => {
    const recordId = Number(req.params.recordId);
    if (!Number.isInteger(recordId) || recordId <= 0) {
      res.status(400).json({ error: 'Invalid Book-Keeping record ID.' });
      return;
    }
    const rec = db
      .prepare('SELECT id FROM bookkeeping_records WHERE id = ? AND user_id = ?')
      .get(recordId, req.user!.id) as { id: number } | undefined;
    if (!rec) {
      res.status(404).json({ error: 'Book-Keeping record not found.' });
      return;
    }

    const date = req.body?.date;
    if (!isValidIsoDate(date)) {
      res.status(400).json({ error: 'A valid payment date (YYYY-MM-DD) is required.' });
      return;
    }
    const rawAmount = Number(req.body?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      res.status(400).json({ error: 'Installment / Deposit amount must be greater than zero.' });
      return;
    }
    const amount = roundCurrency(rawAmount);
    const receiptReference = sanitizeShortText(req.body?.receiptReference, 160);
    const paymentMethod = sanitizeShortText(req.body?.paymentMethod, 80) || 'Bank Transfer';
    const notes = sanitizeShortText(req.body?.notes, 500);
    const nowIso = new Date().toISOString();

    const result = db
      .prepare(
        `INSERT INTO bookkeeping_entries
         (record_id, user_id, date, receipt_reference, payment_method, amount, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        recordId,
        req.user!.id,
        date,
        receiptReference,
        paymentMethod,
        amount,
        notes,
        nowIso,
        nowIso
      );

    const inserted = db
      .prepare('SELECT * FROM bookkeeping_entries WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as unknown as BookKeepingEntryRow;

    res.status(201).json({ entry: formatBookKeepingEntryRow(inserted) });
  });

  app.put('/api/bookkeeping/entries/:entryId', requireAuth, (req: AuthedRequest, res: Response) => {
    const entryId = Number(req.params.entryId);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      res.status(400).json({ error: 'Invalid Book-Keeping entry ID.' });
      return;
    }
    const existing = db
      .prepare('SELECT * FROM bookkeeping_entries WHERE id = ? AND user_id = ?')
      .get(entryId, req.user!.id) as unknown as BookKeepingEntryRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Book-Keeping entry not found.' });
      return;
    }

    const date = req.body?.date;
    if (!isValidIsoDate(date)) {
      res.status(400).json({ error: 'A valid payment date (YYYY-MM-DD) is required.' });
      return;
    }
    const rawAmount = Number(req.body?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      res.status(400).json({ error: 'Installment / Deposit amount must be greater than zero.' });
      return;
    }
    const amount = roundCurrency(rawAmount);
    const receiptReference = sanitizeShortText(req.body?.receiptReference, 160);
    const paymentMethod = sanitizeShortText(req.body?.paymentMethod, 80) || 'Bank Transfer';
    const notes = sanitizeShortText(req.body?.notes, 500);
    const updatedAt = new Date().toISOString();

    db.prepare(
      `UPDATE bookkeeping_entries
       SET date = ?, receipt_reference = ?, payment_method = ?, amount = ?, notes = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(date, receiptReference, paymentMethod, amount, notes, updatedAt, entryId, req.user!.id);

    const updated = db
      .prepare('SELECT * FROM bookkeeping_entries WHERE id = ?')
      .get(entryId) as unknown as BookKeepingEntryRow;

    res.json({ entry: formatBookKeepingEntryRow(updated) });
  });

  app.delete('/api/bookkeeping/entries/:entryId', requireAuth, (req: AuthedRequest, res: Response) => {
    const entryId = Number(req.params.entryId);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      res.status(400).json({ error: 'Invalid Book-Keeping entry ID.' });
      return;
    }
    const info = db
      .prepare('DELETE FROM bookkeeping_entries WHERE id = ? AND user_id = ?')
      .run(entryId, req.user!.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Book-Keeping entry not found.' });
      return;
    }
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Legal Billing server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

