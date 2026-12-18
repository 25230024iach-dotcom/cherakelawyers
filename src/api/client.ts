import type {
  BillingEntry,
  BillingFile,
  BillingStatus,
  ClientProfile,
  DisbursementType,
  EntrySourceApp,
  EntryType,
  InvoiceRecord,
  InvoiceStatus,
  WorkspaceBackupPayload,
} from '../utils/billing';

export interface AuthUser {
  id: number;
  username: string;
  accountName: string;
}

export interface EntryPayload {
  entryType: EntryType;
  date: string;
  units: number;
  disbursementType?: DisbursementType | null;
  disbursementSubOption?: string | null;
  description: string;
  amount: number;
  unitRate?: number;
  isFlatFee?: boolean;
  receiptRef?: string;
  billingStatus?: BillingStatus;
  sourceApp?: EntrySourceApp;
  externalSyncId?: string | null;
  employeeName?: string;
}

export interface ClientPayload {
  name: string;
  billingAddress: string;
  email: string;
  phone: string;
  gstApplicable: boolean;
  gstRate: number;
  paymentTerms: string;
  defaultHourlyRate: number;
  feeArrangement: string;
}

export interface MatterUpdatePayload {
  title?: string;
  fixedUnitRate?: number;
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
  recalculateTimeSheetEntries?: boolean;
  includeFlatFeeEntries?: boolean;
}

export interface CreateInvoicePayload {
  entryIds?: number[];
  discountAmount?: number;
  gstApplicable?: boolean;
  gstRate?: number;
  issueDate?: string;
  paymentTerms?: string;
  notes?: string;
  status?: InvoiceStatus;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'same-origin',
  });

  const data = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    const res = await fetch('/api/auth/me', { credentials: 'same-origin' });
    if (!res.ok) return null;
    const data = (await res.json()) as { user: AuthUser | null };
    return data.user;
  } catch {
    return null;
  }
}

export async function loginUser(username: string, password: string): Promise<AuthUser> {
  const data = await apiFetch<{ user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  return data.user;
}

export async function registerUser(
  username: string,
  accountName: string,
  password: string
): Promise<AuthUser> {
  const data = await apiFetch<{ user: AuthUser }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, accountName, password }),
  });
  return data.user;
}

export async function logoutUser(): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export async function fetchClients(): Promise<ClientProfile[]> {
  const data = await apiFetch<{ clients: ClientProfile[] }>('/api/clients');
  return data.clients;
}

export async function createClient(payload: ClientPayload): Promise<ClientProfile> {
  const data = await apiFetch<{ client: ClientProfile }>('/api/clients', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.client;
}

export async function updateClient(
  clientId: number,
  payload: ClientPayload
): Promise<ClientProfile> {
  const data = await apiFetch<{ client: ClientProfile }>(`/api/clients/${clientId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data.client;
}

export async function deleteClient(clientId: number): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/clients/${clientId}`, {
    method: 'DELETE',
  });
}

export async function fetchBillingFiles(): Promise<BillingFile[]> {
  const data = await apiFetch<{ files: BillingFile[] }>('/api/billing-files');
  return data.files;
}

export async function createBillingFile(
  title: string,
  fixedUnitRate: number,
  matterMeta?: Partial<MatterUpdatePayload>
): Promise<BillingFile> {
  const data = await apiFetch<{ file: BillingFile }>('/api/billing-files', {
    method: 'POST',
    body: JSON.stringify({ title, fixedUnitRate, ...matterMeta }),
  });
  return data.file;
}

export async function updateBillingFile(
  fileId: number,
  payload: MatterUpdatePayload
): Promise<BillingFile> {
  const data = await apiFetch<{ file: BillingFile }>(`/api/billing-files/${fileId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data.file;
}

export async function addRetainerDeposit(
  fileId: number,
  depositAmount: number
): Promise<BillingFile> {
  const data = await apiFetch<{ file: BillingFile }>(`/api/billing-files/${fileId}/retainer`, {
    method: 'POST',
    body: JSON.stringify({ depositAmount }),
  });
  return data.file;
}

export async function deleteBillingFile(fileId: number): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/billing-files/${fileId}`, {
    method: 'DELETE',
  });
}

export async function createBillingEntry(
  fileId: number,
  payload: EntryPayload
): Promise<BillingEntry> {
  const data = await apiFetch<{ entry: BillingEntry }>(
    `/api/billing-files/${fileId}/entries`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return data.entry;
}

export async function updateBillingEntry(
  entryId: number,
  payload: EntryPayload
): Promise<BillingEntry> {
  const data = await apiFetch<{ entry: BillingEntry }>(`/api/entries/${entryId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data.entry;
}

export async function deleteBillingEntry(entryId: number): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/entries/${entryId}`, {
    method: 'DELETE',
  });
}

export async function syncCompanionEntries(): Promise<BillingEntry[]> {
  const data = await apiFetch<{ entries: BillingEntry[] }>('/api/sync/entries');
  return data.entries;
}

export async function fetchInvoices(): Promise<InvoiceRecord[]> {
  const data = await apiFetch<{ invoices: InvoiceRecord[] }>('/api/invoices');
  return data.invoices;
}

export async function generateInvoiceForMatter(
  fileId: number,
  payload: CreateInvoicePayload
): Promise<{ invoice: InvoiceRecord; files: BillingFile[] }> {
  return apiFetch<{ invoice: InvoiceRecord; files: BillingFile[] }>(
    `/api/billing-files/${fileId}/invoices`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function batchGenerateInvoices(): Promise<{
  invoices: InvoiceRecord[];
  allInvoices: InvoiceRecord[];
  files: BillingFile[];
}> {
  return apiFetch<{
    invoices: InvoiceRecord[];
    allInvoices: InvoiceRecord[];
    files: BillingFile[];
  }>('/api/invoices/batch-generate', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function duplicateInvoice(
  invoiceId: number
): Promise<{ invoice: InvoiceRecord; files: BillingFile[] }> {
  return apiFetch<{ invoice: InvoiceRecord; files: BillingFile[] }>(
    `/api/invoices/${invoiceId}/duplicate`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );
}

export async function bulkApproveInvoices(
  invoiceIds: number[],
  sentVia: string,
  markSent: boolean
): Promise<{ invoices: InvoiceRecord[] }> {
  return apiFetch<{ invoices: InvoiceRecord[] }>('/api/invoices/bulk-approve', {
    method: 'POST',
    body: JSON.stringify({ invoiceIds, sentVia, markSent }),
  });
}

export async function deleteInvoiceRecord(
  invoiceId: number
): Promise<{ ok: boolean; files: BillingFile[] }> {
  return apiFetch<{ ok: boolean; files: BillingFile[] }>(`/api/invoices/${invoiceId}`, {
    method: 'DELETE',
  });
}

export async function pushInvoicesToKumulsoft(
  invoiceIds: number[],
  webhookUrl?: string
): Promise<{
  delivered: boolean;
  mode: string;
  message: string;
  payload: unknown;
}> {
  return apiFetch('/api/invoices/kumulsoft-push', {
    method: 'POST',
    body: JSON.stringify({ invoiceIds, webhookUrl }),
  });
}

export async function exportWorkspaceBackup(): Promise<WorkspaceBackupPayload> {
  return apiFetch<WorkspaceBackupPayload>('/api/backup/export');
}

export async function restoreWorkspaceBackup(payload: {
  clients: ClientProfile[];
  files: BillingFile[];
  invoices: InvoiceRecord[];
}): Promise<{
  clients: ClientProfile[];
  files: BillingFile[];
  invoices: InvoiceRecord[];
}> {
  return apiFetch('/api/backup/restore', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface BookKeepingRecordPayload {
  clientName: string;
  matterReference: string;
  phone: string;
  email: string;
  address: string;
  totalAgreedFee: number;
  notes: string;
}

export interface BookKeepingEntryPayload {
  date: string;
  receiptReference: string;
  paymentMethod: string;
  amount: number;
  notes: string;
}

export async function fetchBookKeepingRecords(): Promise<
  import('../utils/billing').BookKeepingRecord[]
> {
  const data = await apiFetch<{
    records: import('../utils/billing').BookKeepingRecord[];
  }>('/api/bookkeeping');
  return data.records;
}

export async function createBookKeepingRecord(
  payload: BookKeepingRecordPayload
): Promise<import('../utils/billing').BookKeepingRecord> {
  const data = await apiFetch<{
    record: import('../utils/billing').BookKeepingRecord;
  }>('/api/bookkeeping', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.record;
}

export async function updateBookKeepingRecord(
  recordId: number,
  payload: BookKeepingRecordPayload
): Promise<import('../utils/billing').BookKeepingRecord> {
  const data = await apiFetch<{
    record: import('../utils/billing').BookKeepingRecord;
  }>(`/api/bookkeeping/${recordId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data.record;
}

export async function deleteBookKeepingRecord(recordId: number): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/bookkeeping/${recordId}`, {
    method: 'DELETE',
  });
}

export async function createBookKeepingEntry(
  recordId: number,
  payload: BookKeepingEntryPayload
): Promise<import('../utils/billing').BookKeepingEntry> {
  const data = await apiFetch<{
    entry: import('../utils/billing').BookKeepingEntry;
  }>(`/api/bookkeeping/${recordId}/entries`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.entry;
}

export async function updateBookKeepingEntry(
  entryId: number,
  payload: BookKeepingEntryPayload
): Promise<import('../utils/billing').BookKeepingEntry> {
  const data = await apiFetch<{
    entry: import('../utils/billing').BookKeepingEntry;
  }>(`/api/bookkeeping/entries/${entryId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data.entry;
}

export async function deleteBookKeepingEntry(entryId: number): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/bookkeeping/entries/${entryId}`, {
    method: 'DELETE',
  });
}

