import { useEffect, useMemo, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { ConfirmDialog } from '../App';
import {
  createBookKeepingEntry,
  createBookKeepingRecord,
  deleteBookKeepingEntry,
  deleteBookKeepingRecord,
  updateBookKeepingEntry,
  updateBookKeepingRecord,
} from '../api/client';
import {
  calculateBookKeepingSummary,
  formatDateDDMMYYYY,
  formatPGK,
  getTodayISODate,
  isValidCalendarDate,
  parseNonNegativeNumberInput,
  roundMoney,
  type BillingFile,
  type BookKeepingEntry,
  type BookKeepingRecord,
  type ClientProfile,
  type DateSortOrder,
} from '../utils/billing';

const PAYMENT_METHOD_OPTIONS = [
  'Bank Transfer',
  'Cash',
  'EFTPOS',
  'Cheque',
  'Mobile Money',
  'Other',
] as const;

export interface BookKeepingViewProps {
  records: BookKeepingRecord[];
  files: BillingFile[];
  clients: ClientProfile[];
  accountName: string;
  onRecordsChange: Dispatch<SetStateAction<BookKeepingRecord[]>>;
  onDirtyChange?: (dirty: boolean) => void;
}

export function BookKeepingView({
  records,
  files,
  clients,
  accountName,
  onRecordsChange,
  onDirtyChange,
}: BookKeepingViewProps) {
  const [selectedRecordId, setSelectedRecordId] = useState<number | 'new'>(() =>
    records.length > 0 ? records[0].id : 'new'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [ledgerSortOrder, setLedgerSortOrder] = useState<DateSortOrder>('asc');
  const [printingStatement, setPrintingStatement] = useState(false);

  // Client Details form state
  const [clientName, setClientName] = useState('');
  const [matterReference, setMatterReference] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [totalAgreedFee, setTotalAgreedFee] = useState('0.00');
  const [clientNotes, setClientNotes] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);
  const [clientStatus, setClientStatus] = useState<string | null>(null);
  const [savingClient, setSavingClient] = useState(false);

  // Add installment/deposit form state
  const [newEntryDate, setNewEntryDate] = useState(getTodayISODate);
  const [newEntryRef, setNewEntryRef] = useState('');
  const [newEntryMethod, setNewEntryMethod] = useState<string>(PAYMENT_METHOD_OPTIONS[0]);
  const [newEntryAmount, setNewEntryAmount] = useState('');
  const [newEntryNotes, setNewEntryNotes] = useState('');
  const [entryError, setEntryError] = useState<string | null>(null);
  const [savingEntry, setSavingEntry] = useState(false);

  // Inline edit deposit row state
  const [editingEntryId, setEditingEntryId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editRef, setEditRef] = useState('');
  const [editMethod, setEditMethod] = useState<string>(PAYMENT_METHOD_OPTIONS[0]);
  const [editAmount, setEditAmount] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmations
  const [pendingDeleteRecord, setPendingDeleteRecord] = useState<BookKeepingRecord | null>(null);
  const [deletingRecord, setDeletingRecord] = useState(false);
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<BookKeepingEntry | null>(null);
  const [deletingEntry, setDeletingEntry] = useState(false);

  const clientLockRef = useRef(false);
  const entryLockRef = useRef(false);
  const editLockRef = useRef(false);
  const preserveStatusOnSwitchIdRef = useRef<number | null>(null);
  const activeRecordRef = useRef<BookKeepingRecord | null>(null);

  const activeRecord = useMemo(
    () =>
      selectedRecordId === 'new'
        ? null
        : (records.find((r) => r.id === selectedRecordId) ?? null),
    [records, selectedRecordId]
  );
  activeRecordRef.current = activeRecord;
  const activeRecordId = activeRecord?.id ?? null;

  // Keep valid selection if records list changes externally
  useEffect(() => {
    if (selectedRecordId !== 'new' && !records.some((r) => r.id === selectedRecordId)) {
      setSelectedRecordId(records.length > 0 ? records[0].id : 'new');
    }
  }, [records, selectedRecordId]);

  // Populate client form only when switching to a different active record
  useEffect(() => {
    const rec = activeRecordRef.current;
    const preserveStatus =
      rec !== null && preserveStatusOnSwitchIdRef.current === rec.id;
    preserveStatusOnSwitchIdRef.current = null;

    setClientError(null);
    if (!preserveStatus) {
      setClientStatus(null);
    }
    setEntryError(null);
    setEditingEntryId(null);
    setEditError(null);
    if (rec) {
      setClientName(rec.clientName);
      setMatterReference(rec.matterReference);
      setPhone(rec.phone);
      setEmail(rec.email);
      setAddress(rec.address);
      setTotalAgreedFee(rec.totalAgreedFee.toFixed(2));
      setClientNotes(rec.notes);
    } else {
      setClientName('');
      setMatterReference('');
      setPhone('');
      setEmail('');
      setAddress('');
      setTotalAgreedFee('0.00');
      setClientNotes('');
    }
  }, [activeRecordId]);

  const isClientDirty = useMemo(() => {
    if (activeRecord) {
      return (
        clientName !== activeRecord.clientName ||
        matterReference !== activeRecord.matterReference ||
        phone !== activeRecord.phone ||
        email !== activeRecord.email ||
        address !== activeRecord.address ||
        totalAgreedFee !== activeRecord.totalAgreedFee.toFixed(2) ||
        clientNotes !== activeRecord.notes
      );
    }
    return (
      clientName.trim() !== '' ||
      matterReference.trim() !== '' ||
      phone.trim() !== '' ||
      email.trim() !== '' ||
      address.trim() !== '' ||
      (totalAgreedFee.trim() !== '' && totalAgreedFee !== '0.00' && totalAgreedFee !== '0') ||
      clientNotes.trim() !== ''
    );
  }, [activeRecord, clientName, matterReference, phone, email, address, totalAgreedFee, clientNotes]);

  useEffect(() => {
    onDirtyChange?.(isClientDirty || editingEntryId !== null);
  }, [isClientDirty, editingEntryId, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  useEffect(() => {
    if (!printingStatement) {
      document.documentElement.removeAttribute('data-print-mode');
      return;
    }
    document.documentElement.setAttribute('data-print-mode', 'bookkeeping');
    const handleAfterPrint = () => {
      setPrintingStatement(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        window.print();
      });
    });
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      document.documentElement.removeAttribute('data-print-mode');
    };
  }, [printingStatement]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (rec) =>
        rec.clientName.toLowerCase().includes(q) ||
        rec.matterReference.toLowerCase().includes(q) ||
        rec.email.toLowerCase().includes(q) ||
        rec.phone.toLowerCase().includes(q)
    );
  }, [records, searchQuery]);

  const sortedEntries = useMemo(() => {
    if (!activeRecord) return [];
    const copy = [...activeRecord.entries];
    copy.sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      if (cmp !== 0) return ledgerSortOrder === 'asc' ? cmp : -cmp;
      return ledgerSortOrder === 'asc' ? a.id - b.id : b.id - a.id;
    });
    return copy;
  }, [activeRecord, ledgerSortOrder]);

  const chronologicalEntriesForPrint = useMemo(() => {
    if (!activeRecord) return [];
    return [...activeRecord.entries].sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      return cmp !== 0 ? cmp : a.id - b.id;
    });
  }, [activeRecord]);

  const parsedDraftAgreedFee = parseNonNegativeNumberInput(totalAgreedFee);
  const summary = useMemo(() => {
    const effectiveFee =
      parsedDraftAgreedFee !== null
        ? parsedDraftAgreedFee
        : (activeRecord?.totalAgreedFee ?? 0);
    return calculateBookKeepingSummary(effectiveFee, activeRecord?.entries ?? []);
  }, [parsedDraftAgreedFee, activeRecord]);

  const handlePrefillSource = (sourceValue: string) => {
    if (!sourceValue) return;
    if (sourceValue.startsWith('file:')) {
      const fId = Number(sourceValue.slice(5));
      const matchedFile = files.find((f) => f.id === fId);
      if (!matchedFile) return;
      const totalFromEntries = roundMoney(
        matchedFile.entries.reduce((sum, e) => sum + e.amount, 0)
      );
      setClientName(matchedFile.clientName || matchedFile.title);
      setMatterReference(
        matchedFile.courtReference
          ? `${matchedFile.title} (${matchedFile.courtReference})`
          : matchedFile.title
      );
      setPhone(matchedFile.clientPhone ?? '');
      setEmail(matchedFile.clientEmail ?? '');
      setAddress(matchedFile.clientAddress ?? '');
      if (totalFromEntries > 0) {
        setTotalAgreedFee(totalFromEntries.toFixed(2));
      }
    } else if (sourceValue.startsWith('client:')) {
      const cId = Number(sourceValue.slice(7));
      const matchedClient = clients.find((c) => c.id === cId);
      if (!matchedClient) return;
      setClientName(matchedClient.name);
      setPhone(matchedClient.phone);
      setEmail(matchedClient.email);
      setAddress(matchedClient.billingAddress);
    }
  };

  const handleSaveClient = async (e: FormEvent) => {
    e.preventDefault();
    if (clientLockRef.current) return;
    setClientError(null);
    setClientStatus(null);

    const trimmedName = clientName.trim();
    if (!trimmedName) {
      setClientError('Client Name is required.');
      return;
    }
    const parsedFee =
      totalAgreedFee.trim() === '' ? 0 : parseNonNegativeNumberInput(totalAgreedFee);
    if (parsedFee === null) {
      setClientError('Total Agreed Fee must be a valid non-negative number.');
      return;
    }

    const payload = {
      clientName: trimmedName,
      matterReference: matterReference.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      totalAgreedFee: roundMoney(parsedFee),
      notes: clientNotes.trim(),
    };

    clientLockRef.current = true;
    setSavingClient(true);
    try {
      if (activeRecord) {
        const updated = await updateBookKeepingRecord(activeRecord.id, payload);
        onRecordsChange((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        setClientName(updated.clientName);
        setMatterReference(updated.matterReference);
        setPhone(updated.phone);
        setEmail(updated.email);
        setAddress(updated.address);
        setTotalAgreedFee(updated.totalAgreedFee.toFixed(2));
        setClientNotes(updated.notes);
        setClientStatus('Client Book-Keeping details updated.');
      } else {
        const created = await createBookKeepingRecord(payload);
        preserveStatusOnSwitchIdRef.current = created.id;
        onRecordsChange((prev) => [created, ...prev]);
        setSelectedRecordId(created.id);
        setClientStatus('Client Book-Keeping record created.');
      }
    } catch (err) {
      setClientError(err instanceof Error ? err.message : 'Unable to save client record.');
    } finally {
      clientLockRef.current = false;
      setSavingClient(false);
    }
  };

  const handleAddEntry = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeRecord || entryLockRef.current) return;
    setEntryError(null);

    if (!isValidCalendarDate(newEntryDate)) {
      setEntryError('Please select a valid payment date.');
      return;
    }
    const parsedAmount = parseNonNegativeNumberInput(newEntryAmount);
    if (parsedAmount === null || parsedAmount <= 0) {
      setEntryError('Installment / Deposit amount must be greater than zero.');
      return;
    }

    entryLockRef.current = true;
    setSavingEntry(true);
    try {
      const created = await createBookKeepingEntry(activeRecord.id, {
        date: newEntryDate,
        receiptReference: newEntryRef.trim(),
        paymentMethod: newEntryMethod,
        amount: roundMoney(parsedAmount),
        notes: newEntryNotes.trim(),
      });
      onRecordsChange((prev) =>
        prev.map((rec) =>
          rec.id === activeRecord.id ? { ...rec, entries: [...rec.entries, created] } : rec
        )
      );
      setNewEntryRef('');
      setNewEntryAmount('');
      setNewEntryNotes('');
    } catch (err) {
      setEntryError(err instanceof Error ? err.message : 'Unable to add installment payment.');
    } finally {
      entryLockRef.current = false;
      setSavingEntry(false);
    }
  };

  const startEditingEntry = (entry: BookKeepingEntry) => {
    setEditingEntryId(entry.id);
    setEditDate(entry.date);
    setEditRef(entry.receiptReference);
    setEditMethod(entry.paymentMethod || PAYMENT_METHOD_OPTIONS[0]);
    setEditAmount(entry.amount.toFixed(2));
    setEditNotes(entry.notes);
    setEditError(null);
  };

  const handleSaveEditedEntry = async (entryId: number) => {
    if (!activeRecord || editLockRef.current) return;
    setEditError(null);

    if (!isValidCalendarDate(editDate)) {
      setEditError('Please enter a valid payment date.');
      return;
    }
    const parsedAmount = parseNonNegativeNumberInput(editAmount);
    if (parsedAmount === null || parsedAmount <= 0) {
      setEditError('Amount must be greater than zero.');
      return;
    }

    editLockRef.current = true;
    setSavingEdit(true);
    try {
      const updated = await updateBookKeepingEntry(entryId, {
        date: editDate,
        receiptReference: editRef.trim(),
        paymentMethod: editMethod,
        amount: roundMoney(parsedAmount),
        notes: editNotes.trim(),
      });
      onRecordsChange((prev) =>
        prev.map((rec) =>
          rec.id === activeRecord.id
            ? {
                ...rec,
                entries: rec.entries.map((item) => (item.id === updated.id ? updated : item)),
              }
            : rec
        )
      );
      setEditingEntryId(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to update installment entry.');
    } finally {
      editLockRef.current = false;
      setSavingEdit(false);
    }
  };

  const confirmDeleteRecord = async () => {
    if (!pendingDeleteRecord || deletingRecord) return;
    setDeletingRecord(true);
    try {
      await deleteBookKeepingRecord(pendingDeleteRecord.id);
      const remaining = records.filter((r) => r.id !== pendingDeleteRecord.id);
      onRecordsChange(remaining);
      setPendingDeleteRecord(null);
      setSelectedRecordId(remaining.length > 0 ? remaining[0].id : 'new');
    } catch (err) {
      setClientError(err instanceof Error ? err.message : 'Unable to delete client record.');
      setPendingDeleteRecord(null);
    } finally {
      setDeletingRecord(false);
    }
  };

  const confirmDeleteEntry = async () => {
    if (!pendingDeleteEntry || !activeRecord || deletingEntry) return;
    setDeletingEntry(true);
    try {
      await deleteBookKeepingEntry(pendingDeleteEntry.id);
      onRecordsChange((prev) =>
        prev.map((rec) =>
          rec.id === activeRecord.id
            ? {
                ...rec,
                entries: rec.entries.filter((e) => e.id !== pendingDeleteEntry.id),
              }
            : rec
        )
      );
      if (editingEntryId === pendingDeleteEntry.id) {
        setEditingEntryId(null);
      }
      setPendingDeleteEntry(null);
    } catch (err) {
      setEntryError(err instanceof Error ? err.message : 'Unable to delete deposit entry.');
      setPendingDeleteEntry(null);
    } finally {
      setDeletingEntry(false);
    }
  };

  const triggerPrintStatement = () => {
    if (!activeRecord) return;
    document.documentElement.setAttribute('data-print-mode', 'bookkeeping');
    setPrintingStatement(true);
  };

  return (
    <>
      <div className="w-full flex-1 flex flex-col space-y-5 fade-view no-print" data-testid="view-book-keeping">
        {/* Top Book-Keeping Toolbar */}
        <section
          aria-labelledby="bookkeeping-heading"
          className="border border-border bg-surface p-5 cursor-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="bookkeeping-heading" className="text-base sm:text-lg font-bold text-ink">
                Book-Keeping — Client Fee &amp; Installment Deposit Ledger
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Track client details, total agreed fees, installment deposits, remaining balances, and printable statements.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedRecordId('new')}
                className="border border-border bg-input text-ink px-3.5 py-1.5 text-xs sm:text-sm font-medium cursor-pointer hover:bg-row-alt"
              >
                + New Client Record
              </button>
              <button
                type="button"
                disabled={!activeRecord}
                onClick={triggerPrintStatement}
                data-testid="bookkeeping-print-btn"
                className="bg-accent text-accent-ink border border-accent px-3.5 py-1.5 text-xs sm:text-sm font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
              >
                Print Statement
              </button>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start flex-1">
          {/* Left Column: Client Book-Keeping Directory */}
          <section
            aria-labelledby="bookkeeping-list-heading"
            className="lg:col-span-4 border border-border bg-surface p-4 sm:p-5 space-y-3 cursor-card"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border">
              <h3 id="bookkeeping-list-heading" className="text-sm sm:text-base font-bold text-ink">
                Client Accounts ({filteredRecords.length})
              </h3>
            </div>

            <input
              type="search"
              aria-label="Search book-keeping client accounts"
              placeholder="Search client or matter ref..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full border border-border bg-input text-ink px-3 py-1.5 text-xs sm:text-sm focus:outline-2 focus:outline-accent"
            />

            {filteredRecords.length === 0 ? (
              <p className="text-xs sm:text-sm text-muted py-2">
                {records.length === 0
                  ? 'No client book-keeping records yet. Create one on the right to begin.'
                  : 'No matching client accounts found.'}
              </p>
            ) : (
              <ul className="divide-y divide-border border border-border max-h-96 overflow-y-auto">
                {filteredRecords.map((rec) => {
                  const recSummary = calculateBookKeepingSummary(rec.totalAgreedFee, rec.entries);
                  const isSelected = activeRecord?.id === rec.id;
                  return (
                    <li
                      key={rec.id}
                      data-testid="bookkeeping-client-row"
                      className={`p-3 space-y-1.5 ${isSelected ? 'bg-row-alt' : 'even:bg-row-alt'}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedRecordId(rec.id)}
                          className="text-left flex-1 cursor-pointer"
                        >
                          <div className="text-sm font-bold text-ink">{rec.clientName}</div>
                          {rec.matterReference && (
                            <div className="text-xs text-muted truncate">{rec.matterReference}</div>
                          )}
                        </button>
                        <span className="border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-ink shrink-0">
                          {recSummary.paymentStatus}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1 text-[11px] tabular-nums text-muted">
                        <div>
                          Agreed: <span className="text-ink font-medium">{formatPGK(recSummary.totalAgreedFee)}</span>
                        </div>
                        <div>
                          Paid: <span className="text-ink font-medium">{formatPGK(recSummary.totalPaid)}</span>
                        </div>
                        <div>
                          Bal: <span className="text-ink font-bold">{formatPGK(recSummary.remainingBalance)}</span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Right Column: Editable Client Details + Installment Deposit Ledger */}
          <div className="lg:col-span-8 space-y-5">
            {/* Financial Summary Bar */}
            <section
              aria-label="Client Book-Keeping Summary"
              className="grid grid-cols-2 sm:grid-cols-4 gap-3 border border-border bg-surface p-4 cursor-card"
              data-testid="bookkeeping-summary"
            >
              <div>
                <div className="text-xs text-muted">Total Agreed Fee</div>
                <div className="text-sm sm:text-base font-bold text-ink tabular-nums" data-testid="bk-agreed-fee">
                  {formatPGK(summary.totalAgreedFee)}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted">Total Paid</div>
                <div className="text-sm sm:text-base font-bold text-ink tabular-nums" data-testid="bk-total-paid">
                  {formatPGK(summary.totalPaid)}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted">Remaining Balance</div>
                <div className="text-sm sm:text-base font-bold text-ink tabular-nums" data-testid="bk-remaining-balance">
                  {formatPGK(summary.remainingBalance)}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted">Payment Status</div>
                <div className="text-sm sm:text-base font-bold text-ink" data-testid="bk-payment-status">
                  {summary.paymentStatus}
                </div>
              </div>
            </section>

            {/* Client Details (Editable) */}
            <section
              aria-labelledby="bk-client-details-heading"
              className="border border-border bg-surface p-5 space-y-4 cursor-card"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
                <h3 id="bk-client-details-heading" className="text-sm sm:text-base font-bold text-ink">
                  {activeRecord ? `Client Details — ${activeRecord.clientName}` : 'New Client Details'}
                </h3>
                {!activeRecord && (files.length > 0 || clients.length > 0) && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="bk-prefill-source" className="text-xs text-muted">
                      Pre-fill from:
                    </label>
                    <select
                      id="bk-prefill-source"
                      defaultValue=""
                      onChange={(e) => {
                        handlePrefillSource(e.target.value);
                        e.target.value = '';
                      }}
                      className="border border-border bg-input text-ink px-2.5 py-1 text-xs"
                    >
                      <option value="">Select Billing File / Client...</option>
                      {files.map((f) => (
                        <option key={`file-${f.id}`} value={`file:${f.id}`}>
                          File: {f.title}
                        </option>
                      ))}
                      {clients.map((c) => (
                        <option key={`client-${c.id}`} value={`client:${c.id}`}>
                          Client: {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {clientError && (
                <div role="alert" className="border border-accent bg-row-alt px-3 py-2 text-xs text-ink">
                  {clientError}
                </div>
              )}
              {clientStatus && (
                <div role="status" className="border border-border bg-row-alt px-3 py-2 text-xs text-ink">
                  {clientStatus}
                </div>
              )}

              <form onSubmit={handleSaveClient} noValidate className="space-y-3.5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="bk-client-name" className="block text-xs sm:text-sm font-medium text-muted mb-1">
                      Client Name
                    </label>
                    <input
                      id="bk-client-name"
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="e.g., Jane Doe"
                      className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-matter-ref" className="block text-xs sm:text-sm font-medium text-muted mb-1">
                      Billing File / Matter Reference
                    </label>
                    <input
                      id="bk-matter-ref"
                      type="text"
                      value={matterReference}
                      onChange={(e) => setMatterReference(e.target.value)}
                      placeholder="e.g., Matter 2026-04 / WS 12-2026"
                      className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-phone" className="block text-xs sm:text-sm font-medium text-muted mb-1">
                      Contact Phone
                    </label>
                    <input
                      id="bk-phone"
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g., +675 7100 0000"
                      className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-email" className="block text-xs sm:text-sm font-medium text-muted mb-1">
                      Contact Email
                    </label>
                    <input
                      id="bk-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="e.g., client@example.com"
                      className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-address" className="block text-xs sm:text-sm font-medium text-muted mb-1">
                      Address
                    </label>
                    <input
                      id="bk-address"
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="e.g., Port Moresby, NCD"
                      className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-total-fee" className="block text-xs sm:text-sm font-medium text-muted mb-1">
                      Total Agreed Fee (PGK / K)
                    </label>
                    <input
                      id="bk-total-fee"
                      type="number"
                      step="0.01"
                      min="0"
                      value={totalAgreedFee}
                      onChange={(e) => setTotalAgreedFee(e.target.value)}
                      className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums focus:outline-2 focus:outline-accent"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="bk-client-notes" className="block text-xs sm:text-sm font-medium text-muted mb-1">
                    Notes
                  </label>
                  <input
                    id="bk-client-notes"
                    type="text"
                    value={clientNotes}
                    onChange={(e) => setClientNotes(e.target.value)}
                    placeholder="Payment schedule agreement or general client notes"
                    className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingClient}
                    className="bg-accent text-accent-ink border border-accent px-4 py-2 text-xs sm:text-sm font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
                  >
                    {savingClient
                      ? 'Saving...'
                      : activeRecord
                        ? 'Save Client Details'
                        : 'Create Client Record'}
                  </button>
                  {activeRecord && (
                    <button
                      type="button"
                      onClick={() => setPendingDeleteRecord(activeRecord)}
                      className="border border-border bg-surface text-ink px-3.5 py-2 text-xs sm:text-sm font-medium cursor-pointer hover:bg-row-alt"
                    >
                      Delete Client Record
                    </button>
                  )}
                </div>
              </form>
            </section>

            {/* Installment / Deposit Transaction Record */}
            {activeRecord && (
              <section
                aria-labelledby="bk-ledger-heading"
                className="border border-border bg-surface p-5 space-y-4 cursor-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
                  <div>
                    <h3 id="bk-ledger-heading" className="text-sm sm:text-base font-bold text-ink">
                      Installment / Deposit Ledger ({activeRecord.entries.length})
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <label htmlFor="bk-sort-order" className="text-xs font-medium text-muted">
                      Date Order
                    </label>
                    <select
                      id="bk-sort-order"
                      value={ledgerSortOrder}
                      onChange={(e) => setLedgerSortOrder(e.target.value as DateSortOrder)}
                      className="border border-border bg-input text-ink px-2.5 py-1 text-xs font-medium focus:outline-2 focus:outline-accent"
                    >
                      <option value="asc">Ascending (Oldest First)</option>
                      <option value="desc">Descending (Newest First)</option>
                    </select>
                  </div>
                </div>

                {entryError && (
                  <div role="alert" className="border border-accent bg-row-alt px-3 py-2 text-xs text-ink">
                    {entryError}
                  </div>
                )}

                {/* Add Deposit Row */}
                <form onSubmit={handleAddEntry} noValidate className="border border-border bg-row-alt p-3.5 space-y-3">
                  <div className="text-xs font-bold text-ink">Record New Installment / Deposit</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label htmlFor="bk-entry-date" className="block text-xs font-medium text-muted mb-1">
                        Date
                      </label>
                      <input
                        id="bk-entry-date"
                        type="date"
                        value={newEntryDate}
                        onChange={(e) => setNewEntryDate(e.target.value)}
                        className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs sm:text-sm tabular-nums"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="bk-entry-ref" className="block text-xs font-medium text-muted mb-1">
                        Receipt / Reference
                      </label>
                      <input
                        id="bk-entry-ref"
                        type="text"
                        value={newEntryRef}
                        onChange={(e) => setNewEntryRef(e.target.value)}
                        placeholder="e.g., RCP-2026-01"
                        className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="bk-entry-method" className="block text-xs font-medium text-muted mb-1">
                        Payment Method
                      </label>
                      <select
                        id="bk-entry-method"
                        value={newEntryMethod}
                        onChange={(e) => setNewEntryMethod(e.target.value)}
                        className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs sm:text-sm"
                      >
                        {PAYMENT_METHOD_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="bk-entry-amount" className="block text-xs font-medium text-muted mb-1">
                        Amount (PGK / K)
                      </label>
                      <input
                        id="bk-entry-amount"
                        type="number"
                        step="0.01"
                        min="0"
                        value={newEntryAmount}
                        onChange={(e) => setNewEntryAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs sm:text-sm tabular-nums"
                        required
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex-1 min-w-48">
                      <label htmlFor="bk-entry-notes" className="block text-xs font-medium text-muted mb-1">
                        Notes
                      </label>
                      <input
                        id="bk-entry-notes"
                        type="text"
                        value={newEntryNotes}
                        onChange={(e) => setNewEntryNotes(e.target.value)}
                        placeholder="e.g., 1st installment payment"
                        className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs sm:text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingEntry}
                      className="bg-accent text-accent-ink border border-accent px-4 py-1.5 text-xs sm:text-sm font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
                    >
                      {savingEntry ? 'Adding...' : 'Add Deposit'}
                    </button>
                  </div>
                </form>

                {editError && (
                  <div role="alert" className="border border-accent bg-row-alt px-3 py-2 text-xs text-ink">
                    {editError}
                  </div>
                )}

                {/* Installment / Deposit Ledger Table */}
                {sortedEntries.length === 0 ? (
                  <p className="text-xs sm:text-sm text-muted py-1">
                    No installment or deposit transactions recorded yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-border">
                    <table className="w-full border-collapse text-xs sm:text-sm text-left">
                      <thead>
                        <tr className="border-b border-border bg-row-alt text-muted">
                          <th className="py-2 px-3 font-bold">Date</th>
                          <th className="py-2 px-3 font-bold">Receipt / Ref</th>
                          <th className="py-2 px-3 font-bold">Method</th>
                          <th className="py-2 px-3 font-bold">Notes</th>
                          <th className="py-2 px-3 font-bold text-right">Amount</th>
                          <th className="py-2 px-3 font-bold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedEntries.map((entry) => {
                          const isEditing = editingEntryId === entry.id;
                          if (isEditing) {
                            return (
                              <tr key={entry.id} data-testid="bookkeeping-entry-row" className="border-b border-border bg-row-alt align-top">
                                <td className="py-2 px-2">
                                  <input
                                    type="date"
                                    aria-label="Edit payment date"
                                    value={editDate}
                                    onChange={(e) => setEditDate(e.target.value)}
                                    className="w-34 border border-border bg-input text-ink px-2 py-1 text-xs tabular-nums"
                                  />
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    type="text"
                                    aria-label="Edit receipt reference"
                                    value={editRef}
                                    onChange={(e) => setEditRef(e.target.value)}
                                    className="w-28 border border-border bg-input text-ink px-2 py-1 text-xs"
                                  />
                                </td>
                                <td className="py-2 px-2">
                                  <select
                                    aria-label="Edit payment method"
                                    value={editMethod}
                                    onChange={(e) => setEditMethod(e.target.value)}
                                    className="border border-border bg-input text-ink px-2 py-1 text-xs"
                                  >
                                    {PAYMENT_METHOD_OPTIONS.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    type="text"
                                    aria-label="Edit notes"
                                    value={editNotes}
                                    onChange={(e) => setEditNotes(e.target.value)}
                                    className="w-full min-w-28 border border-border bg-input text-ink px-2 py-1 text-xs"
                                  />
                                </td>
                                <td className="py-2 px-2 text-right">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    aria-label="Edit payment amount"
                                    value={editAmount}
                                    onChange={(e) => setEditAmount(e.target.value)}
                                    className="w-24 border border-border bg-input text-ink px-2 py-1 text-xs text-right tabular-nums"
                                  />
                                </td>
                                <td className="py-2 px-2 whitespace-nowrap text-right space-x-1.5">
                                  <button
                                    type="button"
                                    disabled={savingEdit}
                                    onClick={() => void handleSaveEditedEntry(entry.id)}
                                    className="bg-accent text-accent-ink border border-accent px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingEntryId(null);
                                      setEditError(null);
                                    }}
                                    className="border border-border bg-surface text-ink px-2.5 py-1 text-xs cursor-pointer hover:bg-row-alt"
                                  >
                                    Cancel
                                  </button>
                                </td>
                              </tr>
                            );
                          }
                          return (
                            <tr
                              key={entry.id}
                              data-testid="bookkeeping-entry-row"
                              className="border-b border-border last:border-b-0 even:bg-row-alt"
                            >
                              <td className="py-2 px-3 whitespace-nowrap tabular-nums text-muted" data-testid="bk-entry-date">
                                {formatDateDDMMYYYY(entry.date)}
                              </td>
                              <td className="py-2 px-3 text-ink">{entry.receiptReference || '—'}</td>
                              <td className="py-2 px-3 text-ink whitespace-nowrap">{entry.paymentMethod}</td>
                              <td className="py-2 px-3 text-ink">{entry.notes || '—'}</td>
                              <td className="py-2 px-3 whitespace-nowrap text-right font-bold tabular-nums text-ink">
                                {formatPGK(entry.amount)}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap text-right space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => startEditingEntry(entry)}
                                  aria-label={`Edit deposit ${entry.receiptReference || formatDateDDMMYYYY(entry.date)}`}
                                  className="border border-border bg-surface text-ink px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteEntry(entry)}
                                  aria-label={`Delete deposit ${entry.receiptReference || formatDateDDMMYYYY(entry.date)}`}
                                  className="border border-border bg-surface text-ink px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-border bg-row-alt font-bold text-ink">
                          <td colSpan={4} className="py-2 px-3 text-right">
                            Total Paid:
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums">{formatPGK(summary.totalPaid)}</td>
                          <td />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </section>
            )}
          </div>
        </div>

        <ConfirmDialog
          open={pendingDeleteRecord !== null}
          title="Delete Client Book-Keeping Record"
          message={
            pendingDeleteRecord
              ? `Permanently delete "${pendingDeleteRecord.clientName}" and all ${pendingDeleteRecord.entries.length} installment record(s)?`
              : ''
          }
          confirmLabel="Delete Record"
          cancelLabel="Keep Record"
          destructive
          busy={deletingRecord}
          onCancel={() => setPendingDeleteRecord(null)}
          onConfirm={() => void confirmDeleteRecord()}
        />

        <ConfirmDialog
          open={pendingDeleteEntry !== null}
          title="Delete Deposit Entry"
          message={
            pendingDeleteEntry
              ? `Delete deposit of ${formatPGK(pendingDeleteEntry.amount)} on ${formatDateDDMMYYYY(pendingDeleteEntry.date)}?`
              : ''
          }
          confirmLabel="Delete Deposit"
          cancelLabel="Keep Deposit"
          destructive
          busy={deletingEntry}
          onCancel={() => setPendingDeleteEntry(null)}
          onConfirm={() => void confirmDeleteEntry()}
        />
      </div>

      {/* Dedicated Clean Printable Book-Keeping Statement */}
      {activeRecord && (
        <div
          className="hidden print-only-sheet w-full text-black bg-white"
          data-testid="bookkeeping-print-sheet"
        >
          <div className="space-y-5 text-xs leading-relaxed">
            <div className="print-keep-together flex items-start justify-between gap-4 border-b-2 border-neutral-800 pb-3">
              <div>
                <h1 className="text-lg font-bold tracking-tight">
                  {accountName || 'Legal Billing'}
                </h1>
                <p className="text-xs text-neutral-700">Client Book-Keeping &amp; Installment Statement</p>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-sm font-bold">BOOK-KEEPING STATEMENT</div>
                <div>Statement Date: {formatDateDDMMYYYY(getTodayISODate())}</div>
                <div>Status: {summary.paymentStatus}</div>
              </div>
            </div>

            <div className="print-keep-together grid grid-cols-2 gap-x-6 gap-y-1.5 border border-neutral-400 p-3">
              <div>
                <span className="font-semibold">Client Name:</span> {activeRecord.clientName}
              </div>
              <div>
                <span className="font-semibold">Matter Reference:</span>{' '}
                {activeRecord.matterReference || '—'}
              </div>
              <div>
                <span className="font-semibold">Phone:</span> {activeRecord.phone || '—'}
              </div>
              <div>
                <span className="font-semibold">Email:</span> {activeRecord.email || '—'}
              </div>
              <div className="col-span-2">
                <span className="font-semibold">Address:</span> {activeRecord.address || '—'}
              </div>
              {activeRecord.notes && (
                <div className="col-span-2">
                  <span className="font-semibold">Notes:</span> {activeRecord.notes}
                </div>
              )}
            </div>

            <div>
              <h2 className="text-sm font-bold mb-1.5">Installment / Deposit History</h2>
              {chronologicalEntriesForPrint.length === 0 ? (
                <p className="border border-neutral-300 p-2 text-neutral-600">
                  No installment or deposit payments recorded.
                </p>
              ) : (
                <table className="w-full border-collapse border border-neutral-400 text-left">
                  <thead>
                    <tr className="border-b border-neutral-400 bg-neutral-100">
                      <th className="py-1.5 px-2 w-24 font-bold">Date</th>
                      <th className="py-1.5 px-2 font-bold">Receipt / Ref</th>
                      <th className="py-1.5 px-2 font-bold">Payment Method</th>
                      <th className="py-1.5 px-2 font-bold">Notes</th>
                      <th className="py-1.5 px-2 w-32 font-bold text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chronologicalEntriesForPrint.map((entry) => (
                      <tr key={entry.id} className="border-b border-neutral-300 align-top">
                        <td className="py-1.5 px-2 whitespace-nowrap tabular-nums">
                          {formatDateDDMMYYYY(entry.date)}
                        </td>
                        <td className="py-1.5 px-2">{entry.receiptReference || '—'}</td>
                        <td className="py-1.5 px-2 whitespace-nowrap">{entry.paymentMethod}</td>
                        <td className="py-1.5 px-2 break-words whitespace-normal">
                          {entry.notes || '—'}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap text-right tabular-nums font-medium">
                          {formatPGK(entry.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="print-keep-together flex justify-end">
              <div className="w-full max-w-xs border border-neutral-400 p-3 space-y-1.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-neutral-700">Total Agreed Fee:</span>
                  <span className="font-semibold">{formatPGK(summary.totalAgreedFee)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-700">Total Paid:</span>
                  <span className="font-semibold">{formatPGK(summary.totalPaid)}</span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-neutral-400 font-bold text-sm">
                  <span>Remaining Balance:</span>
                  <span>{formatPGK(summary.remainingBalance)}</span>
                </div>
                <div className="flex justify-between text-neutral-700 pt-1">
                  <span>Payment Status:</span>
                  <span className="font-semibold text-black">{summary.paymentStatus}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
