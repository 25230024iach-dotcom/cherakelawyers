import { ChevronDown } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from 'react';
import {
  ConfirmDialog,
  ErrorBoundary,
  type KumulsoftShortcutCommand,
  type WorkspaceView,
} from '../App';
import {
  addRetainerDeposit,
  batchGenerateInvoices,
  bulkApproveInvoices,
  createBillingEntry,
  createBillingFile,
  createClient,
  deleteBillingFile,
  deleteClient,
  deleteInvoiceRecord,
  duplicateInvoice,
  exportWorkspaceBackup,
  pushInvoicesToKumulsoft,
  restoreWorkspaceBackup,
  updateBillingFile,
  updateClient,
  type ClientPayload,
} from '../api/client';
import {
  buildDescriptionPhraseIndex,
  buildWorkspaceBackupCsv,
  buildWorkspaceBackupJson,
  calculateEmployeesWipSummary,
  calculateFileTotal,
  calculateMonthlyIncomeSummary,
  calculateOutstandingBillsSummary,
  calculateRateAmount,
  createDefaultDisbursementRates,
  DISBURSEMENT_TYPES,
  FEE_ARRANGEMENT_OPTIONS,
  formatDateDDMMYYYY,
  formatPGK,
  formatShortPGK,
  getTodayISODate,
  getUnbilledEntries,
  isColourDisbursementType,
  parseAndValidateBackupCsv,
  parseAndValidateBackupJson,
  parseNonNegativeNumberInput,
  parseRateInput,
  PAYMENT_TERM_OPTIONS,
  QUICK_SERVICE_CHIPS,
  roundMoney,
  searchBillingData,
  sixMinuteUnitsToHours,
  sortEntriesChronologically,
  STANDARD_LEGAL_NARRATIVES,
  validateBillingEntryInputs,
  type BillingEntry,
  type BillingFile,
  type ClientProfile,
  type DateSortOrder,
  type DisbursementType,
  type EntryType,
  type InvoiceRecord,
  type ServiceChipPreset,
  type WorkspaceBackupPayload,
} from '../utils/billing';
import {
  downloadBackupCsvFile,
  downloadBackupJsonFile,
  downloadBillingFilesPdf,
  downloadInvoicePdf,
  downloadKumulsoftCsvFile,
} from '../utils/pdf';
import { BillingFileDetail, SmartDescriptionInput } from './BillingFileDetail';

interface BillingWorkspaceProps {
  files: BillingFile[];
  clients: ClientProfile[];
  invoices: InvoiceRecord[];
  accountName: string;
  activeView: WorkspaceView;
  selectedFileId: number | null;
  shortcutCommand?: KumulsoftShortcutCommand | null;
  onDirtyChange?: (dirty: boolean) => void;
  onNavigateView: (view: WorkspaceView) => void;
  onSelectFile: (fileId: number | null) => void;
  onFileCreated: (file: BillingFile) => void;
  onFileUpdated: (file: BillingFile) => void;
  onFileDeleted: (fileId: number) => void;
  onFilesReplaced: (files: BillingFile[]) => void;
  onClientsChange: Dispatch<SetStateAction<ClientProfile[]>>;
  onInvoicesChange: Dispatch<SetStateAction<InvoiceRecord[]>>;
  onRefreshWorkspace: () => Promise<void>;
  onEntryAdded: (fileId: number, entry: BillingEntry) => void;
  onEntryUpdated: (fileId: number, entry: BillingEntry) => void;
  onEntryDeleted: (fileId: number, entryId: number) => void;
}

export function BillingWorkspace({
  files,
  clients,
  invoices,
  accountName,
  activeView,
  selectedFileId,
  shortcutCommand,
  onDirtyChange,
  onNavigateView,
  onSelectFile,
  onFileCreated,
  onFileUpdated,
  onFileDeleted,
  onFilesReplaced,
  onClientsChange,
  onInvoicesChange,
  onRefreshWorkspace,
  onEntryAdded,
  onEntryUpdated,
  onEntryDeleted,
}: BillingWorkspaceProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newRate, setNewRate] = useState('60.00');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [filesDropdownOpen, setFilesDropdownOpen] = useState(false);
  const [matchingEntriesOpen, setMatchingEntriesOpen] = useState(false);
  const [fileDetailDirty, setFileDetailDirty] = useState(false);

  // Synchronous double-submit locks
  const createFileLockRef = useRef(false);
  const quickLogLockRef = useRef(false);
  const batchLockRef = useRef(false);
  const clientLockRef = useRef(false);
  const bankDepositLockRef = useRef(false);
  const setupMatterLockRef = useRef(false);
  const backupLockRef = useRef(false);

  // Backup & Recovery state
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [pendingRestorePayload, setPendingRestorePayload] = useState<WorkspaceBackupPayload | null>(null);

  // Destructive & navigation confirmation state
  const [pendingDeleteFile, setPendingDeleteFile] = useState<BillingFile | null>(null);
  const [deletingFile, setDeletingFile] = useState(false);
  const [pendingDeleteInvoice, setPendingDeleteInvoice] = useState<InvoiceRecord | null>(null);
  const [deletingInvoice, setDeletingInvoice] = useState(false);
  const [pendingDeleteClient, setPendingDeleteClient] = useState<ClientProfile | null>(null);
  const [deletingClient, setDeletingClient] = useState(false);
  const [pendingDiscardNav, setPendingDiscardNav] = useState<{
    message: string;
    action: () => void;
  } | null>(null);

  // Kumulsoft Dashboard / Reports summary state
  const [wipSearchDraft, setWipSearchDraft] = useState('');
  const [wipSearchApplied, setWipSearchApplied] = useState('');

  // Quick-Log state (Timesheet Entry / Disbursement Entry dedicated views)
  const qlInitialDateRef = useRef<string>(getTodayISODate());
  const [qlFileId, setQlFileId] = useState<string>('');
  const [qlType, setQlType] = useState<EntryType>('timesheet');
  const [qlDate, setQlDate] = useState(getTodayISODate);
  const [qlUnits, setQlUnits] = useState('1');
  const [qlRate, setQlRate] = useState('60.00');
  const [qlFlatFee, setQlFlatFee] = useState(false);
  const [qlFlatAmount, setQlFlatAmount] = useState('');
  const [qlDispType, setQlDispType] = useState<DisbursementType>('Colour Printing');
  const [qlDispRatesByType, setQlDispRatesByType] = useState<Record<DisbursementType, string>>(() =>
    createDefaultDisbursementRates(60)
  );
  const qlDispRateInputRef = useRef<HTMLInputElement | null>(null);
  const [qlReceiptRef, setQlReceiptRef] = useState('');
  const [qlDesc, setQlDesc] = useState('');
  const [qlEmployeeName, setQlEmployeeName] = useState(accountName);
  const [qlStatusMsg, setQlStatusMsg] = useState<string | null>(null);
  const [qlBusy, setQlBusy] = useState(false);
  const [tsSortOrder, setTsSortOrder] = useState<DateSortOrder>('asc');
  const [dispSortOrder, setDispSortOrder] = useState<DateSortOrder>('asc');

  // Batch & Invoices queue state
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<number[]>([]);
  const [batchMessage, setBatchMessage] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [kumulsoftWebhookUrl, setKumulsoftWebhookUrl] = useState('');
  const [kumulsoftPreview, setKumulsoftPreview] = useState<string | null>(null);
  const [dispatchLinks, setDispatchLinks] = useState<
    Array<{ invoiceNumber: string; emailHref: string | null; whatsappHref: string }>
  >([]);

  // Client Profiles state (Setup view)
  const [editingClientId, setEditingClientId] = useState<number | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientRate, setClientRate] = useState('60.00');
  const [clientArrangement, setClientArrangement] = useState<string>(FEE_ARRANGEMENT_OPTIONS[0]);
  const [clientTerms, setClientTerms] = useState<string>('Net 14');
  const [clientGst, setClientGst] = useState(true);
  const [clientBusy, setClientBusy] = useState(false);
  const [clientMsg, setClientMsg] = useState<string | null>(null);

  // Banking & Retainer Trust state
  const [bankFileId, setBankFileId] = useState<string>('');
  const [bankDepositAmount, setBankDepositAmount] = useState('');
  const [bankStatusMsg, setBankStatusMsg] = useState<string | null>(null);
  const [bankBusy, setBankBusy] = useState(false);

  // Setup Matter Configuration state
  const [setupMatterId, setSetupMatterId] = useState<string>('');
  const [setupClientId, setSetupClientId] = useState<string>('');
  const [setupCourtRef, setSetupCourtRef] = useState('');
  const [setupOpposing, setSetupOpposing] = useState('');
  const [setupRate, setSetupRate] = useState('60.00');
  const [setupArrangement, setSetupArrangement] = useState<string>(FEE_ARRANGEMENT_OPTIONS[0]);
  const [setupTerms, setSetupTerms] = useState<string>('Net 14');
  const [setupGst, setSetupGst] = useState(true);
  const [setupActive, setSetupActive] = useState(true);
  const [setupMatterMsg, setSetupMatterMsg] = useState<string | null>(null);
  const [setupMatterBusy, setSetupMatterBusy] = useState(false);

  useEffect(() => {
    if (activeView === 'timesheet') {
      setQlType('timesheet');
      setQlStatusMsg(null);
      window.setTimeout(() => {
        document.getElementById('ql-desc')?.focus();
      }, 30);
    } else if (activeView === 'disbursement') {
      setQlType('disbursement');
      setQlStatusMsg(null);
      window.setTimeout(() => {
        document.getElementById('ql-disp-desc')?.focus();
      }, 30);
    }
  }, [activeView, shortcutCommand]);

  const effectiveSetupMatter =
    files.find((f) => String(f.id) === setupMatterId) ?? files[0] ?? null;

  const activeMatterList = files.filter((f) => f.isActive !== false);
  const effectiveQlFile =
    activeMatterList.find((f) => String(f.id) === qlFileId) ?? activeMatterList[0] ?? null;

  useEffect(() => {
    const baseRate = effectiveQlFile?.fixedUnitRate ?? 60;
    setQlRate(baseRate.toFixed(2));
    setQlDispRatesByType(createDefaultDisbursementRates(baseRate));
  }, [effectiveQlFile?.id, effectiveQlFile?.fixedUnitRate]);

  useEffect(() => {
    if (!effectiveSetupMatter) return;
    setSetupClientId(effectiveSetupMatter.clientId ? String(effectiveSetupMatter.clientId) : '');
    setSetupCourtRef(effectiveSetupMatter.courtReference ?? '');
    setSetupOpposing(effectiveSetupMatter.opposingParty ?? '');
    setSetupRate(effectiveSetupMatter.fixedUnitRate.toFixed(2));
    setSetupArrangement(effectiveSetupMatter.feeArrangement || FEE_ARRANGEMENT_OPTIONS[0]);
    setSetupTerms(effectiveSetupMatter.paymentTerms || 'Net 14');
    setSetupGst(effectiveSetupMatter.gstApplicable ?? true);
    setSetupActive(effectiveSetupMatter.isActive !== false);
  }, [effectiveSetupMatter]);

  const selectedFile = files.find((f) => f.id === selectedFileId) ?? null;

  const isCreateFileDirty =
    activeView === 'billing' && (newTitle.trim() !== '' || newRate !== '60.00');
  const isQuickLogDirty =
    (activeView === 'timesheet' || activeView === 'disbursement') &&
    (qlDesc.trim() !== '' ||
      qlReceiptRef.trim() !== '' ||
      qlFlatFee ||
      qlFlatAmount.trim() !== '' ||
      qlUnits !== '1' ||
      qlDate !== qlInitialDateRef.current);
  const isBankDirty = activeView === 'banking' && bankDepositAmount.trim() !== '';
  const isClientFormDirty =
    activeView === 'setup' &&
    (editingClientId !== null ||
      clientName.trim() !== '' ||
      clientAddress.trim() !== '' ||
      clientEmail.trim() !== '' ||
      clientPhone.trim() !== '');
  const isSetupMatterDirty =
    activeView === 'setup' &&
    effectiveSetupMatter !== null &&
    (setupCourtRef !== (effectiveSetupMatter.courtReference ?? '') ||
      setupOpposing !== (effectiveSetupMatter.opposingParty ?? '') ||
      setupRate !== effectiveSetupMatter.fixedUnitRate.toFixed(2));
  const workspaceDirty = selectedFile
    ? fileDetailDirty
    : isCreateFileDirty ||
      isQuickLogDirty ||
      isBankDirty ||
      isClientFormDirty ||
      isSetupMatterDirty;

  const qlTsPhraseIndex = useMemo(
    () => buildDescriptionPhraseIndex(files, 'timesheet'),
    [files]
  );
  const qlDispPhraseIndex = useMemo(
    () => buildDescriptionPhraseIndex(files, 'disbursement'),
    [files]
  );

  useEffect(() => {
    onDirtyChange?.(workspaceDirty);
  }, [workspaceDirty, onDirtyChange]);

  const navigateWithGuard = (action: () => void, message?: string) => {
    if (!selectedFile && workspaceDirty) {
      setPendingDiscardNav({
        message:
          message ||
          'You have unsaved changes in the active form. Leave this section and discard those edits?',
        action,
      });
      return;
    }
    action();
  };

  if (selectedFile) {
    return (
      <ErrorBoundary
        title="Unable to render billing file details."
        resetKey={selectedFile.id}
        onReset={() => onSelectFile(null)}
      >
        <BillingFileDetail
          file={selectedFile}
          allFiles={files}
          clients={clients}
          invoices={invoices.filter((inv) => inv.fileId === selectedFile.id)}
          accountName={accountName}
          shortcutCommand={shortcutCommand}
          timeSheetSortOrder={tsSortOrder}
          onTimeSheetSortOrderChange={setTsSortOrder}
          disbursementSortOrder={dispSortOrder}
          onDisbursementSortOrderChange={setDispSortOrder}
          onDirtyChange={setFileDetailDirty}
          onBack={() => {
            setFileDetailDirty(false);
            onNavigateView('billing');
          }}
          onFileUpdated={onFileUpdated}
          onFilesReplaced={onFilesReplaced}
          onInvoicesChange={onInvoicesChange}
          onEntryAdded={onEntryAdded}
          onEntryUpdated={onEntryUpdated}
          onEntryDeleted={onEntryDeleted}
        />
      </ErrorBoundary>
    );
  }

  const handleExportBackup = async (format: 'json' | 'csv') => {
    if (backupLockRef.current) return;
    setBackupError(null);
    setBackupStatus(null);
    backupLockRef.current = true;
    setBackupBusy(true);
    try {
      const payload = await exportWorkspaceBackup().catch(() => ({
        format: 'legal-billing-backup' as const,
        schemaVersion: 1 as const,
        exportedAt: new Date().toISOString(),
        accountName,
        clients,
        files,
        invoices,
      }));
      if (format === 'json') {
        const json = buildWorkspaceBackupJson(payload);
        downloadBackupJsonFile(json);
        setBackupStatus(
          `Exported JSON backup (${payload.files.length} billing files, ${payload.clients.length} clients, ${payload.invoices.length} invoices).`
        );
      } else {
        const csv = buildWorkspaceBackupCsv(payload);
        downloadBackupCsvFile(csv);
        setBackupStatus(
          `Exported CSV backup (${payload.files.length} billing files, ${payload.clients.length} clients, ${payload.invoices.length} invoices).`
        );
      }
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Unable to export backup.');
    } finally {
      backupLockRef.current = false;
      setBackupBusy(false);
    }
  };

  const handleBackupFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setBackupError(null);
    setBackupStatus(null);
    try {
      const text = await picked.text();
      if (!text.trim()) {
        setBackupError('Selected backup file is empty.');
        return;
      }
      const lowerName = picked.name.toLowerCase();
      const parsed = lowerName.endsWith('.csv')
        ? parseAndValidateBackupCsv(text)
        : lowerName.endsWith('.json')
          ? parseAndValidateBackupJson(text)
          : text.trim().startsWith('{')
            ? parseAndValidateBackupJson(text)
            : parseAndValidateBackupCsv(text);

      if (!parsed.ok) {
        setBackupError(`Backup rejected: ${parsed.error}`);
        return;
      }
      setPendingRestorePayload(parsed.data);
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Unable to read selected backup file.');
    }
  };

  const confirmRestoreBackup = async () => {
    if (!pendingRestorePayload || backupLockRef.current) return;
    backupLockRef.current = true;
    setBackupBusy(true);
    setBackupError(null);
    try {
      const restored = await restoreWorkspaceBackup(pendingRestorePayload);
      onClientsChange(restored.clients);
      onFilesReplaced(restored.files);
      onInvoicesChange(restored.invoices);
      setSelectedInvoiceIds([]);
      setBackupStatus(
        `Restored backup: ${restored.files.length} billing files, ${restored.clients.length} clients, and ${restored.invoices.length} invoices.`
      );
      setPendingRestorePayload(null);
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Unable to restore backup.');
      setPendingRestorePayload(null);
    } finally {
      backupLockRef.current = false;
      setBackupBusy(false);
    }
  };

  const handleCreateFile = async (e: FormEvent) => {
    e.preventDefault();
    if (createFileLockRef.current) return;
    setError(null);

    const parsedRate = parseNonNegativeNumberInput(newRate);
    if (!newTitle.trim()) {
      setError('Billing Name / Title is required.');
      return;
    }
    if (parsedRate === null) {
      setError('Fixed Unit Rate must be a valid non-negative number.');
      return;
    }

    createFileLockRef.current = true;
    setCreating(true);
    try {
      const created = await createBillingFile(newTitle.trim(), roundMoney(parsedRate));
      onFileCreated(created);
      setNewTitle('');
      setNewRate('60.00');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create billing file.');
    } finally {
      createFileLockRef.current = false;
      setCreating(false);
    }
  };

  const confirmDeleteFile = async () => {
    if (!pendingDeleteFile || deletingFile) return;
    const fileId = pendingDeleteFile.id;
    setError(null);
    setDeletingFile(true);
    try {
      await deleteBillingFile(fileId);
      onFileDeleted(fileId);
      setPendingDeleteFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete billing file.');
      setPendingDeleteFile(null);
    } finally {
      setDeletingFile(false);
    }
  };

  // Quick-Log handlers
  const parsedQlUnits = parseNonNegativeNumberInput(qlUnits) ?? 0;
  const parsedQlRate = parseNonNegativeNumberInput(qlRate) ?? 0;
  const qlAutoAmount = calculateRateAmount(parsedQlUnits, parsedQlRate);
  const activeQlDispRateStr = qlDispRatesByType[qlDispType] ?? '0';
  const safeQlDispRate = parseRateInput(activeQlDispRateStr);
  const parsedQlDispFlat = parseNonNegativeNumberInput(qlFlatAmount) ?? 0;
  const qlDispAutoAmount = qlFlatFee
    ? roundMoney(parsedQlDispFlat)
    : calculateRateAmount(parsedQlUnits, safeQlDispRate);

  const handleQlDispTypeChange = (nextType: DisbursementType) => {
    setQlDispType(nextType);
    if (isColourDisbursementType(nextType) && !qlFlatFee) {
      window.requestAnimationFrame(() => {
        qlDispRateInputRef.current?.focus();
      });
    }
  };

  const applyServiceChip = (chip: ServiceChipPreset) => {
    setQlType(chip.entryType);
    setQlUnits(String(chip.units));
    setQlDesc(chip.description);
    setQlFlatFee(false);
    if (chip.entryType === 'disbursement') {
      const nextType = chip.disbursementType ?? 'Other';
      const nextRate = (chip.amount ?? effectiveQlFile?.fixedUnitRate ?? 60).toFixed(2);
      setQlDispType(nextType);
      setQlDispRatesByType((prev) => ({ ...prev, [nextType]: nextRate }));
    }
  };

  const handleQuickLogSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (quickLogLockRef.current) return;
    setQlStatusMsg(null);
    if (!effectiveQlFile) {
      setQlStatusMsg('Create a Matter / Billing File first.');
      return;
    }

    const validated = validateBillingEntryInputs({
      date: qlDate,
      unitsRaw: qlUnits,
      rateRaw: qlType === 'disbursement' ? activeQlDispRateStr : qlRate,
      description: qlDesc,
      isFlatFee: qlFlatFee,
      flatAmountRaw: qlFlatAmount,
    });
    if ('error' in validated) {
      setQlStatusMsg(validated.error);
      return;
    }

    const amount =
      validated.flatAmount !== null
        ? validated.flatAmount
        : calculateRateAmount(validated.units, validated.rate);

    quickLogLockRef.current = true;
    setQlBusy(true);
    try {
      const entry = await createBillingEntry(effectiveQlFile.id, {
        entryType: qlType,
        date: qlDate,
        units: validated.units,
        disbursementType: qlType === 'disbursement' ? qlDispType : null,
        disbursementSubOption: null,
        description: validated.description,
        amount,
        unitRate: qlFlatFee ? undefined : validated.rate,
        isFlatFee: qlFlatFee,
        receiptRef: qlType === 'disbursement' ? qlReceiptRef.trim() : '',
        billingStatus: 'unbilled',
        sourceApp: 'web',
        employeeName: qlEmployeeName.trim() || accountName,
      });
      onEntryAdded(effectiveQlFile.id, entry);
      setQlDate(qlInitialDateRef.current);
      setQlDesc('');
      setQlReceiptRef('');
      setQlFlatFee(false);
      setQlFlatAmount('');
      setQlUnits('1');
      const baseRate = effectiveQlFile.fixedUnitRate ?? 60;
      setQlRate(baseRate.toFixed(2));
      setQlDispRatesByType(createDefaultDisbursementRates(baseRate));
      setQlStatusMsg(`Logged to Unbilled Queue for ${effectiveQlFile.title}.`);
    } catch (err) {
      setQlStatusMsg(err instanceof Error ? err.message : 'Unable to log entry.');
    } finally {
      quickLogLockRef.current = false;
      setQlBusy(false);
    }
  };

  // Unbilled Queue summary across active Matters
  const unbilledMatters = activeMatterList
    .map((matter) => {
      const unbilled = getUnbilledEntries(matter.entries);
      const fees = unbilled
        .filter((e) => e.entryType === 'timesheet')
        .reduce((s, e) => s + e.amount, 0);
      const disbursements = unbilled
        .filter((e) => e.entryType === 'disbursement')
        .reduce((s, e) => s + e.amount, 0);
      return {
        matter,
        unbilledCount: unbilled.length,
        fees,
        disbursements,
      };
    })
    .filter((item) => item.unbilledCount > 0);

  const handleBatchGenerateDrafts = async () => {
    if (batchLockRef.current) return;
    setBatchMessage(null);
    batchLockRef.current = true;
    setBatchBusy(true);
    try {
      const res = await batchGenerateInvoices();
      onInvoicesChange(res.allInvoices);
      onFilesReplaced(res.files);
      setSelectedInvoiceIds(res.invoices.map((i) => i.id));
      setBatchMessage(
        `Generated ${res.invoices.length} draft invoice(s) from active unbilled entries.`
      );
      onNavigateView('bills');
    } catch (err) {
      setBatchMessage(err instanceof Error ? err.message : 'Unable to batch generate invoices.');
    } finally {
      batchLockRef.current = false;
      setBatchBusy(false);
    }
  };

  const targetBatchInvoices =
    selectedInvoiceIds.length > 0
      ? invoices.filter((inv) => selectedInvoiceIds.includes(inv.id))
      : invoices.filter((inv) => inv.status === 'draft');

  const handleApproveAndEmailAll = async () => {
    if (batchLockRef.current) return;
    setBatchMessage(null);
    if (targetBatchInvoices.length === 0) {
      setBatchMessage('Select invoices or have draft invoices in the queue.');
      return;
    }
    batchLockRef.current = true;
    setBatchBusy(true);
    try {
      const ids = targetBatchInvoices.map((i) => i.id);
      const res = await bulkApproveInvoices(ids, 'email+whatsapp', true);
      onInvoicesChange(res.invoices);
      downloadInvoicePdf(targetBatchInvoices, 'approved-batch-invoices.pdf', accountName);

      const links = targetBatchInvoices.map((inv) => {
        const summaryText = `Tax Invoice ${inv.invoiceNumber} for ${inv.matterTitle} (${inv.courtReference || 'Civil Matter'}): Total ${formatPGK(inv.invoiceTotal)}, Retainer Applied ${formatPGK(inv.retainerApplied)}, Balance Due ${formatPGK(inv.balanceDue)} (${inv.paymentTerms}).`;
        const emailHref = inv.clientEmail
          ? `mailto:${encodeURIComponent(inv.clientEmail)}?subject=${encodeURIComponent(`Tax Invoice ${inv.invoiceNumber} - ${inv.matterTitle}`)}&body=${encodeURIComponent(summaryText)}`
          : null;
        const phoneDigits = (inv.clientPhone || '').replace(/[^\d]/g, '');
        const whatsappHref = phoneDigits
          ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(summaryText)}`
          : `https://wa.me/?text=${encodeURIComponent(summaryText)}`;
        return { invoiceNumber: inv.invoiceNumber, emailHref, whatsappHref };
      });
      setDispatchLinks(links);
      setBatchMessage(
        `Approved ${ids.length} invoice(s), downloaded PDF batch, and prepared Email / WhatsApp links below.`
      );
    } catch (err) {
      setBatchMessage(err instanceof Error ? err.message : 'Unable to approve batch invoices.');
    } finally {
      batchLockRef.current = false;
      setBatchBusy(false);
    }
  };

  const handleDuplicateInvoice = async (invoiceId: number) => {
    if (batchLockRef.current) return;
    setBatchMessage(null);
    batchLockRef.current = true;
    setBatchBusy(true);
    try {
      const res = await duplicateInvoice(invoiceId);
      onInvoicesChange([res.invoice, ...invoices]);
      onFilesReplaced(res.files);
      setBatchMessage(`Duplicated invoice as ${res.invoice.invoiceNumber}.`);
    } catch (err) {
      setBatchMessage(err instanceof Error ? err.message : 'Unable to duplicate invoice.');
    } finally {
      batchLockRef.current = false;
      setBatchBusy(false);
    }
  };

  const confirmDeleteInvoice = async () => {
    if (!pendingDeleteInvoice || deletingInvoice) return;
    const invoiceId = pendingDeleteInvoice.id;
    setBatchMessage(null);
    setDeletingInvoice(true);
    setBatchBusy(true);
    try {
      const res = await deleteInvoiceRecord(invoiceId);
      onInvoicesChange(invoices.filter((i) => i.id !== invoiceId));
      onFilesReplaced(res.files);
      setSelectedInvoiceIds((prev) => prev.filter((id) => id !== invoiceId));
      setBatchMessage('Invoice deleted and unbilled entries / retainer restored.');
      setPendingDeleteInvoice(null);
    } catch (err) {
      setBatchMessage(err instanceof Error ? err.message : 'Unable to delete invoice.');
      setPendingDeleteInvoice(null);
    } finally {
      setDeletingInvoice(false);
      setBatchBusy(false);
    }
  };

  const handleKumulsoftPush = async () => {
    if (batchLockRef.current) return;
    setBatchMessage(null);
    setKumulsoftPreview(null);
    const ids =
      selectedInvoiceIds.length > 0 ? selectedInvoiceIds : invoices.map((inv) => inv.id);
    if (ids.length === 0) {
      setBatchMessage('No invoices available to push to Kumulsoft.');
      return;
    }
    batchLockRef.current = true;
    setBatchBusy(true);
    try {
      const res = await pushInvoicesToKumulsoft(ids, kumulsoftWebhookUrl.trim() || undefined);
      setBatchMessage(res.message);
      setKumulsoftPreview(JSON.stringify(res.payload, null, 2));
    } catch (err) {
      setBatchMessage(err instanceof Error ? err.message : 'Kumulsoft push failed.');
    } finally {
      batchLockRef.current = false;
      setBatchBusy(false);
    }
  };

  // Client Profile handlers
  const resetClientForm = () => {
    setEditingClientId(null);
    setClientName('');
    setClientAddress('');
    setClientEmail('');
    setClientPhone('');
    setClientRate('60.00');
    setClientArrangement(FEE_ARRANGEMENT_OPTIONS[0]);
    setClientTerms('Net 14');
    setClientGst(true);
  };

  const handleSaveClient = async (e: FormEvent) => {
    e.preventDefault();
    if (clientLockRef.current) return;
    setClientMsg(null);
    if (!clientName.trim()) {
      setClientMsg('Client Name is required.');
      return;
    }
    const parsedRate = parseNonNegativeNumberInput(clientRate);
    if (parsedRate === null) {
      setClientMsg('Default Rate must be a valid non-negative number.');
      return;
    }
    const payload: ClientPayload = {
      name: clientName.trim(),
      billingAddress: clientAddress.trim(),
      email: clientEmail.trim(),
      phone: clientPhone.trim(),
      gstApplicable: clientGst,
      gstRate: 0.1,
      paymentTerms: clientTerms,
      defaultHourlyRate: roundMoney(parsedRate),
      feeArrangement: clientArrangement,
    };
    clientLockRef.current = true;
    setClientBusy(true);
    try {
      if (editingClientId) {
        const updated = await updateClient(editingClientId, payload);
        onClientsChange(clients.map((c) => (c.id === updated.id ? updated : c)));
        setClientMsg(`Updated client profile: ${updated.name}`);
      } else {
        const created = await createClient(payload);
        onClientsChange([created, ...clients]);
        setClientMsg(`Saved client profile: ${created.name}`);
      }
      resetClientForm();
    } catch (err) {
      setClientMsg(err instanceof Error ? err.message : 'Unable to save client profile.');
    } finally {
      clientLockRef.current = false;
      setClientBusy(false);
    }
  };

  const confirmDeleteClient = async () => {
    if (!pendingDeleteClient || deletingClient) return;
    const clientId = pendingDeleteClient.id;
    setClientMsg(null);
    setDeletingClient(true);
    try {
      await deleteClient(clientId);
      onClientsChange(clients.filter((item) => item.id !== clientId));
      if (editingClientId === clientId) {
        resetClientForm();
      }
      setPendingDeleteClient(null);
    } catch (err) {
      setClientMsg(err instanceof Error ? err.message : 'Unable to delete client profile.');
      setPendingDeleteClient(null);
    } finally {
      setDeletingClient(false);
    }
  };

  const handleCreateMatterFromClient = async (client: ClientProfile) => {
    if (clientLockRef.current) return;
    setClientMsg(null);
    clientLockRef.current = true;
    setClientBusy(true);
    try {
      const created = await createBillingFile(
        `${client.name} - Matter`,
        client.defaultHourlyRate,
        {
          clientId: client.id,
          clientName: client.name,
          clientAddress: client.billingAddress,
          clientEmail: client.email,
          clientPhone: client.phone,
          gstApplicable: client.gstApplicable,
          gstRate: client.gstRate,
          paymentTerms: client.paymentTerms,
          feeArrangement: client.feeArrangement,
        }
      );
      onFileCreated(created);
      onSelectFile(created.id);
    } catch (err) {
      setClientMsg(err instanceof Error ? err.message : 'Unable to create Matter.');
    } finally {
      clientLockRef.current = false;
      setClientBusy(false);
    }
  };

  const effectiveBankFile = files.find((f) => String(f.id) === bankFileId) ?? files[0] ?? null;

  const handleRecordBankDeposit = async (e: FormEvent) => {
    e.preventDefault();
    if (bankDepositLockRef.current) return;
    setBankStatusMsg(null);
    if (!effectiveBankFile) {
      setBankStatusMsg('Create a Matter / Billing File first.');
      return;
    }
    const deposit = parseNonNegativeNumberInput(bankDepositAmount);
    if (deposit === null || deposit <= 0) {
      setBankStatusMsg('Enter a retainer deposit amount greater than zero.');
      return;
    }
    bankDepositLockRef.current = true;
    setBankBusy(true);
    try {
      const updated = await addRetainerDeposit(effectiveBankFile.id, roundMoney(deposit));
      onFileUpdated(updated);
      setBankDepositAmount('');
      setBankStatusMsg(
        `Added ${formatPGK(deposit)} to Retainer Trust Balance for ${updated.title}.`
      );
    } catch (err) {
      setBankStatusMsg(err instanceof Error ? err.message : 'Unable to record retainer deposit.');
    } finally {
      bankDepositLockRef.current = false;
      setBankBusy(false);
    }
  };

  const handleSelectSetupClientLink = (clientIdStr: string) => {
    setSetupClientId(clientIdStr);
    const chosen = clients.find((c) => String(c.id) === clientIdStr);
    if (!chosen) return;
    setSetupRate(chosen.defaultHourlyRate.toFixed(2));
    setSetupArrangement(chosen.feeArrangement);
    setSetupTerms(chosen.paymentTerms);
    setSetupGst(chosen.gstApplicable);
  };

  const handleSaveSetupMatter = async (e: FormEvent) => {
    e.preventDefault();
    if (setupMatterLockRef.current) return;
    setSetupMatterMsg(null);
    if (!effectiveSetupMatter) {
      setSetupMatterMsg('Create a Matter / Billing File first.');
      return;
    }
    const parsedRate = parseNonNegativeNumberInput(setupRate);
    if (parsedRate === null) {
      setSetupMatterMsg('Agreed Rate must be a valid non-negative number.');
      return;
    }
    const linkedClient = clients.find((c) => String(c.id) === setupClientId) ?? null;
    setupMatterLockRef.current = true;
    setSetupMatterBusy(true);
    try {
      const updated = await updateBillingFile(effectiveSetupMatter.id, {
        fixedUnitRate: roundMoney(parsedRate),
        clientId: linkedClient ? linkedClient.id : null,
        clientName: linkedClient ? linkedClient.name : effectiveSetupMatter.clientName ?? '',
        clientAddress: linkedClient
          ? linkedClient.billingAddress
          : effectiveSetupMatter.clientAddress ?? '',
        clientEmail: linkedClient ? linkedClient.email : effectiveSetupMatter.clientEmail ?? '',
        clientPhone: linkedClient ? linkedClient.phone : effectiveSetupMatter.clientPhone ?? '',
        courtReference: setupCourtRef.trim(),
        opposingParty: setupOpposing.trim(),
        feeArrangement: setupArrangement,
        paymentTerms: setupTerms,
        gstApplicable: setupGst,
        isActive: setupActive,
      });
      onFileUpdated(updated);
      setSetupMatterMsg(`Saved billing configuration for ${updated.title}.`);
    } catch (err) {
      setSetupMatterMsg(
        err instanceof Error ? err.message : 'Unable to save Matter configuration.'
      );
    } finally {
      setupMatterLockRef.current = false;
      setSetupMatterBusy(false);
    }
  };

  const { matchingFiles, matchingEntries } = searchBillingData(files, searchQuery);
  const hasSearch = searchQuery.trim().length > 0;

  const monthlyIncomeSummary = calculateMonthlyIncomeSummary(invoices, 2026);
  const maxMonthIncome = Math.max(
    1,
    ...monthlyIncomeSummary.months.map((m) => m.totalAmount)
  );
  const outstandingSummary = calculateOutstandingBillsSummary(invoices);
  const employeesWipSummary = calculateEmployeesWipSummary(
    files,
    accountName,
    wipSearchApplied
  );

  const totalRetainerHeld = files.reduce(
    (sum, f) => sum + (Number(f.retainerBalance) || 0),
    0
  );
  const totalRetainerApplied = invoices.reduce(
    (sum, inv) => sum + (Number(inv.retainerApplied) || 0),
    0
  );
  const totalOutstandingBalance = invoices.reduce(
    (sum, inv) => sum + (Number(inv.balanceDue) || 0),
    0
  );
  const totalUnbilledWip = unbilledMatters.reduce(
    (sum, item) => sum + item.fees + item.disbursements,
    0
  );

  const renderMonthlyIncomeCard = () => (
    <section
      aria-labelledby="monthly-income-heading"
      className="border border-border bg-surface p-5 flex flex-col justify-between cursor-card"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-4 border-b border-border">
          <h2 id="monthly-income-heading" className="text-sm font-bold text-ink">
            Monthly Income Summary (Jan 2026 to Dec 2026)
          </h2>
          <span
            data-testid="monthly-income-total"
            className="text-xs font-bold text-ink tabular-nums"
          >
            {formatPGK(monthlyIncomeSummary.totalIncome)}
          </span>
        </div>

        <div
          data-testid="monthly-income-chart"
          className="grid grid-cols-6 sm:grid-cols-12 gap-2 items-end h-36 pt-3 pb-2 border-b border-border"
        >
          {monthlyIncomeSummary.months.map((pt) => {
            const pct =
              pt.totalAmount > 0
                ? Math.max(8, Math.round((pt.totalAmount / maxMonthIncome) * 100))
                : 0;
            return (
              <div
                key={pt.month}
                title={`${pt.label}: ${formatShortPGK(pt.totalAmount)} (${pt.invoiceCount} bill${pt.invoiceCount === 1 ? '' : 's'})`}
                className="flex flex-col items-center justify-end h-full gap-1"
              >
                <div className="w-full flex-1 flex items-end bg-row-alt border border-border overflow-hidden">
                  <div
                    className="w-full bg-accent transition-all"
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className="text-[10px] font-medium text-muted">{pt.month}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 sm:grid-cols-4 gap-x-3 gap-y-1 text-[11px] tabular-nums">
        {monthlyIncomeSummary.months.map((pt) => (
          <div key={pt.month} className="flex items-center justify-between gap-1 text-muted">
            <span>{pt.month}:</span>
            <span className="font-medium text-ink">{formatShortPGK(pt.totalAmount)}</span>
          </div>
        ))}
      </div>
    </section>
  );

  const renderOutstandingBillsCard = () => (
    <section
      aria-labelledby="outstanding-bills-heading"
      className="border border-border bg-surface p-5 flex flex-col justify-between cursor-card"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-4 border-b border-border">
          <h2 id="outstanding-bills-heading" className="text-sm font-bold text-ink">
            Outstanding Bills Summary
          </h2>
          <button
            type="button"
            onClick={() => onNavigateView('bills')}
            className="border border-border bg-input text-ink px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
          >
            View Bills
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            {
              testId: 'outstanding-current',
              label: 'Current Bills',
              data: outstandingSummary.currentBills,
            },
            {
              testId: 'outstanding-over60',
              label: 'Over 60 Days Due',
              data: outstandingSummary.over60DaysDue,
            },
            {
              testId: 'outstanding-over90',
              label: 'Over 90 Days Due',
              data: outstandingSummary.over90DaysDue,
            },
            {
              testId: 'outstanding-overdue',
              label: 'Overdue Bills',
              data: outstandingSummary.overdueBills,
            },
          ].map((bucket) => (
            <div
              key={bucket.testId}
              data-testid={bucket.testId}
              className="border border-border bg-row-alt p-3.5 flex flex-col justify-between gap-1.5"
            >
              <span className="text-xs font-medium text-muted">{bucket.label}</span>
              <div className="text-sm font-bold text-ink tabular-nums">
                {bucket.data.count} / {formatShortPGK(bucket.data.total)}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted tabular-nums">
        <span>Retainer Held in Trust Across Matters:</span>
        <span className="font-bold text-ink">{formatPGK(totalRetainerHeld)}</span>
      </div>
    </section>
  );

  const renderEmployeesWipCard = () => (
    <section
      aria-labelledby="employees-wip-heading"
      className="border border-border bg-surface p-5 space-y-4 cursor-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-border">
        <h2 id="employees-wip-heading" className="text-sm font-bold text-ink">
          Employees WIP Summary
        </h2>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setWipSearchApplied(wipSearchDraft);
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <label htmlFor="wip-search-input" className="sr-only">
            Search Employees WIP
          </label>
          <input
            id="wip-search-input"
            type="search"
            value={wipSearchDraft}
            onChange={(e) => {
              const val = e.target.value;
              setWipSearchDraft(val);
              if (!val.trim()) {
                setWipSearchApplied('');
              }
            }}
            placeholder="Enter search keyword"
            className="border border-border bg-input text-ink px-3 py-1.5 text-xs w-52 focus:outline-2 focus:outline-accent"
          />
          <button
            type="submit"
            className="bg-accent text-accent-ink border border-accent px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-accent-hover"
          >
            Search
          </button>
          {wipSearchApplied.trim() && (
            <button
              type="button"
              onClick={() => {
                setWipSearchDraft('');
                setWipSearchApplied('');
              }}
              className="border border-border bg-surface text-ink px-2.5 py-1.5 text-xs cursor-pointer hover:bg-row-alt"
            >
              Clear
            </button>
          )}
        </form>
      </div>

      <div className="max-h-64 overflow-y-auto overflow-x-auto border border-border">
        <table className="w-full border-collapse text-xs text-left">
          <thead className="sticky top-0 z-10 bg-surface">
            <tr className="border-b border-border text-muted">
              <th className="py-2.5 px-3 font-bold">Employee Name</th>
              <th className="py-2.5 pr-3 font-bold text-right">WIP Hours</th>
              <th className="py-2.5 pr-3 font-bold text-right">WIP Amount</th>
              <th className="py-2.5 pr-3 font-bold text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {employeesWipSummary.rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-4 px-3 text-center text-muted">
                  {wipSearchApplied.trim()
                    ? 'No matching employee WIP records found.'
                    : 'No unbilled WIP entries recorded yet.'}
                </td>
              </tr>
            ) : (
              employeesWipSummary.rows.map((row) => (
                <tr
                  key={row.employeeName}
                  data-testid="employee-wip-row"
                  className="border-b border-border last:border-b-0 even:bg-row-alt"
                >
                  <td className="py-2.5 px-3 font-medium text-ink">{row.employeeName}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-ink">
                    {Number(row.wipHours.toFixed(2))}
                  </td>
                  <td className="py-2.5 pr-3 text-right tabular-nums font-medium text-ink">
                    {row.wipAmount.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onNavigateView('bill-generation')}
                      className="border border-border bg-surface text-ink px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:bg-row-alt"
                    >
                      Bill WIP
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {employeesWipSummary.rows.length > 0 && (
            <tfoot className="bg-row-alt border-t border-border font-bold text-ink">
              <tr data-testid="employee-wip-totals">
                <td className="py-2.5 px-3">Total</td>
                <td className="py-2.5 pr-3 text-right tabular-nums">
                  {Number(employeesWipSummary.totalHours.toFixed(2))}
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums">
                  {employeesWipSummary.totalAmount.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
                <td className="py-2.5 pr-3 text-right text-[11px] font-normal text-muted">
                  PGK (K)
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );

  const renderBackupRecoveryControls = (headingText: string, testId: string) => (
    <section
      data-testid={testId}
      className="border border-border bg-surface px-4 py-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-ink">{headingText}</div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={backupBusy}
            onClick={() => void handleExportBackup('json')}
            className="border border-border bg-surface text-ink px-3 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt disabled:opacity-50"
          >
            Export JSON
          </button>
          <button
            type="button"
            disabled={backupBusy}
            onClick={() => void handleExportBackup('csv')}
            className="border border-border bg-surface text-ink px-3 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt disabled:opacity-50"
          >
            Export CSV
          </button>
          <button
            type="button"
            disabled={backupBusy}
            onClick={() => backupFileInputRef.current?.click()}
            className="border border-border bg-input text-ink px-3 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt disabled:opacity-50"
          >
            Import Backup (JSON / CSV)
          </button>
        </div>
      </div>
      {backupError && (
        <div
          role="alert"
          data-testid="backup-error"
          className="border border-accent bg-row-alt px-3 py-1.5 text-xs text-ink"
        >
          {backupError}
        </div>
      )}
      {backupStatus && (
        <div
          role="status"
          data-testid="backup-status"
          className="border border-border bg-row-alt px-3 py-1.5 text-xs text-ink"
        >
          {backupStatus}
        </div>
      )}
    </section>
  );

  return (
    <div className="w-full flex-1 flex flex-col space-y-6 fade-view">
      <input
        ref={backupFileInputRef}
        type="file"
        accept=".json,.csv,application/json,text/csv"
        onChange={(e) => void handleBackupFileSelected(e)}
        className="hidden"
        data-testid="backup-file-input"
        aria-label="Import backup file"
      />
      {activeView === 'billing' && (
        <>
          {/* Original 3-Column Fixed-Height Row (Preserved) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
            {/* Keyword Search */}
        <section
          aria-labelledby="search-heading"
          className="border border-border bg-surface p-6 md:h-[320px] flex flex-col shadow-[0_6px_18px_-2px_rgba(0,0,0,0.12)] cursor-card"
        >
          <label
            htmlFor="billing-search"
            id="search-heading"
            className="flex items-center min-h-8 text-base font-bold text-ink pb-3 mb-5 border-b border-border"
          >
            Search Billing Files or Entries
          </label>
          <div className="flex flex-col gap-3">
            <div>
              <span className="block text-sm font-medium text-muted mb-1.5">Keyword</span>
              <input
                id="billing-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="File title, description, date, or type"
                className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
              />
            </div>
            {hasSearch && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="self-start border border-border bg-surface text-ink px-3.5 py-2 text-sm font-medium cursor-pointer hover:bg-row-alt"
              >
                Clear
              </button>
            )}
          </div>
        </section>

        {/* Create New Billing File */}
        <section
          aria-labelledby="create-file-heading"
          className="border border-border bg-surface p-6 md:min-h-[320px] flex flex-col shadow-[0_6px_18px_-2px_rgba(0,0,0,0.12)] cursor-card"
        >
          <h2
            id="create-file-heading"
            className="flex items-center min-h-8 text-base font-bold text-ink pb-3 mb-5 border-b border-border"
          >
            Create New Billing File
          </h2>

          {error && (
            <div role="alert" className="mb-3 border border-accent bg-row-alt text-ink px-3 py-2 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleCreateFile} noValidate className="space-y-4 flex-1 flex flex-col">
            <div>
              <label htmlFor="new-file-title" className="block text-sm font-medium text-muted mb-1.5">
                Billing Name / Title
              </label>
              <input
                id="new-file-title"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
                required
              />
            </div>

            <div>
              <label htmlFor="new-file-rate" className="block text-sm font-medium text-muted mb-1.5">
                Fixed Unit Rate (PGK / K)
              </label>
              <input
                id="new-file-rate"
                type="number"
                step="0.01"
                min="0"
                value={newRate}
                onChange={(e) => setNewRate(e.target.value)}
                className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums focus:outline-2 focus:outline-accent"
                required
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full mt-auto bg-accent text-accent-ink border border-accent px-4 py-2 text-sm font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Create Billing File'}
            </button>
          </form>
        </section>

        {/* Billing Files List */}
        <section
          aria-labelledby="files-list-heading"
          className="border border-border bg-surface p-6 md:h-[320px] flex flex-col shadow-[0_6px_18px_-2px_rgba(0,0,0,0.12)] cursor-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 min-h-8 pb-3 mb-5 border-b border-border">
            <h2 id="files-list-heading" className="text-base font-bold text-ink">
              {hasSearch ? `Matching Billing Files (${matchingFiles.length})` : 'Billing Files'}
            </h2>
            {matchingFiles.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  downloadBillingFilesPdf(matchingFiles, 'legal-billing-files.pdf', accountName)
                }
                aria-label="Download all billing files as PDF"
                className="border border-border bg-surface text-ink px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
              >
                Download All PDF
              </button>
            )}
          </div>

          {matchingFiles.length === 0 ? (
            <p className="text-sm text-muted py-1">
              {hasSearch
                ? 'No matching billing files found.'
                : 'No billing files yet. Create a billing file to begin.'}
            </p>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col">
              <button
                type="button"
                aria-expanded={filesDropdownOpen}
                onClick={() => setFilesDropdownOpen((prev) => !prev)}
                className="w-full flex items-center justify-between gap-2 border border-border bg-input text-ink px-3 py-2 text-sm font-medium cursor-pointer hover:bg-row-alt"
              >
                <span>
                  {hasSearch
                    ? `Select Matching File (${matchingFiles.length})`
                    : `Select Billing File (${matchingFiles.length})`}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`w-4 h-4 text-muted shrink-0 ${filesDropdownOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {filesDropdownOpen && (
                <div
                  data-testid="billing-files-dropdown-list"
                  className="flex-1 min-h-0 max-h-56 md:max-h-none overflow-y-auto border border-t-0 border-border divide-y divide-border solid-dropdown-surface"
                >
                  {matchingFiles.map((file) => {
                    const total = calculateFileTotal(file.entries);
                    return (
                      <div
                        key={file.id}
                        data-testid="billing-file-row"
                        className="py-3 px-3 flex flex-col gap-2"
                      >
                        <div>
                          <div className="text-sm font-bold text-ink">{file.title}</div>
                          {(file.courtReference || file.clientName) && (
                            <div className="text-xs text-muted mt-0.5">
                              {[file.courtReference, file.clientName].filter(Boolean).join(' • ')}
                            </div>
                          )}
                          <div className="text-xs text-muted mt-0.5 tabular-nums">
                            Rate: <span className="text-ink">{formatPGK(file.fixedUnitRate)}</span> | Entries:{' '}
                            <span className="text-ink">{file.entries.length}</span> | Total:{' '}
                            <span className="font-bold text-ink">{formatPGK(total)}</span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigateWithGuard(() => onSelectFile(file.id))}
                            aria-label={`Open billing file ${file.title}`}
                            className="bg-accent text-accent-ink border border-accent px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-accent-hover"
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadBillingFilesPdf([file], file.title, accountName)
                            }
                            aria-label={`Download PDF for ${file.title}`}
                            className="solid-dropdown-surface text-ink border border-border px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
                          >
                            Download PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteFile(file)}
                            aria-label={`Delete billing file ${file.title}`}
                            className="solid-dropdown-surface text-ink border border-border px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {renderBackupRecoveryControls('Backup & Recovery', 'backup-recovery-bar')}

      {/* Matching Individual Entries (shown when keyword search is active) */}
      {hasSearch && (
        <section
          aria-labelledby="matching-entries-heading"
          className="border border-border bg-surface p-5 cursor-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-border">
            <h2 id="matching-entries-heading" className="text-sm font-bold text-ink">
              Matching Entries ({matchingEntries.length})
            </h2>
            {matchingEntries.length > 0 && (
              <button
                type="button"
                aria-expanded={matchingEntriesOpen}
                onClick={() => setMatchingEntriesOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 border border-border bg-input text-ink px-3 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
              >
                <span>{matchingEntriesOpen ? 'Hide Entries' : 'Show Entries'}</span>
                <ChevronDown
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 text-muted ${matchingEntriesOpen ? 'rotate-180' : ''}`}
                />
              </button>
            )}
          </div>

          {matchingEntries.length === 0 ? (
            <p className="text-sm text-muted">No matching entries found.</p>
          ) : matchingEntriesOpen ? (
            <div className="max-h-64 overflow-y-auto overflow-x-auto border border-border solid-dropdown-surface">
              <table className="w-full border-collapse text-sm text-left">
                <thead className="sticky top-0 z-10 bg-surface">
                  <tr className="border-b border-border text-muted bg-surface">
                    <th className="py-2 px-3 font-bold">Billing File</th>
                    <th className="py-2 pr-3 font-bold">Date</th>
                    <th className="py-2 pr-3 font-bold">Type</th>
                    <th className="py-2 pr-3 font-bold">Description</th>
                    <th className="py-2 pr-3 font-bold text-right">Amount</th>
                    <th className="py-2 pr-3 font-bold text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {matchingEntries.map(({ fileId, fileTitle, entry }) => (
                    <tr
                      key={entry.id}
                      data-testid="search-entry-row"
                      className="border-b border-border last:border-b-0 even:bg-row-alt"
                    >
                      <td className="py-2.5 px-3 font-medium text-ink">{fileTitle}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums text-muted">
                        {entry.date}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-ink">
                        {entry.entryType === 'timesheet'
                          ? 'Time Sheet'
                          : `Disbursement (${entry.disbursementType ?? ''})`}
                      </td>
                      <td className="py-2.5 pr-3 text-ink">{entry.description}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-right font-medium tabular-nums text-ink">
                        {formatPGK(entry.amount)}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={() => onSelectFile(fileId)}
                          aria-label={`Open billing file ${fileTitle} for entry ${entry.description}`}
                          className="border border-border bg-surface text-ink px-3 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
                        >
                          Open File
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-muted">
              Click the dropdown arrow above to view and scroll through matching entries.
            </p>
          )}
        </section>
      )}
        </>
      )}

      {/* Dedicated Dashboard View */}
      {activeView === 'dashboard' && (
        <div id="kumulsoft-dashboard-summary" data-testid="view-dashboard" className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            {renderMonthlyIncomeCard()}
            {renderOutstandingBillsCard()}
          </div>
          {renderEmployeesWipCard()}
        </div>
      )}

      {/* Dedicated Banking & Retainer Trust View */}
      {activeView === 'banking' && (
        <div id="banking-view" data-testid="view-banking" className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <section className="border border-border bg-surface p-5 cursor-card">
              <div className="text-xs font-medium text-muted">Retainer Held in Trust</div>
              <div className="mt-2 text-xl font-bold text-ink tabular-nums">
                {formatPGK(totalRetainerHeld)}
              </div>
            </section>
            <section className="border border-border bg-surface p-5 cursor-card">
              <div className="text-xs font-medium text-muted">Retainer Applied to Invoices</div>
              <div className="mt-2 text-xl font-bold text-ink tabular-nums">
                {formatPGK(totalRetainerApplied)}
              </div>
            </section>
            <section className="border border-border bg-surface p-5 cursor-card">
              <div className="text-xs font-medium text-muted">Unbilled WIP Across Matters</div>
              <div className="mt-2 text-xl font-bold text-ink tabular-nums">
                {formatPGK(totalUnbilledWip)}
              </div>
            </section>
          </div>

          <section aria-labelledby="banking-deposit-heading" className="border border-border bg-surface p-5 space-y-4 cursor-card">
            <h2 id="banking-deposit-heading" className="text-sm font-bold text-ink pb-2.5 border-b border-border">
              Trust Account Deposit & Retainer Tracking
            </h2>

            {bankStatusMsg && (
              <div role="status" className="border border-border bg-row-alt px-3 py-2 text-xs text-ink">
                {bankStatusMsg}
              </div>
            )}

            <form onSubmit={handleRecordBankDeposit} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <div className="md:col-span-2">
                <label htmlFor="bank-matter" className="block text-xs font-medium text-muted mb-1">
                  Matter / Trust File
                </label>
                <select
                  id="bank-matter"
                  value={effectiveBankFile ? String(effectiveBankFile.id) : ''}
                  onChange={(e) => setBankFileId(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm"
                >
                  {files.length === 0 ? (
                    <option value="">No Matters available</option>
                  ) : (
                    files.map((m) => (
                      <option key={m.id} value={String(m.id)}>
                        {m.title} — Current Trust: {formatPGK(m.retainerBalance ?? 0)}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label htmlFor="bank-deposit-amount" className="block text-xs font-medium text-muted mb-1">
                  Trust Deposit (PGK / K)
                </label>
                <input
                  id="bank-deposit-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={bankDepositAmount}
                  onChange={(e) => setBankDepositAmount(e.target.value)}
                  placeholder="e.g., 2500.00"
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums"
                  required
                />
              </div>
              <div>
                <button
                  type="submit"
                  disabled={bankBusy || !effectiveBankFile}
                  className="w-full bg-accent text-accent-ink border border-accent px-4 py-2 text-sm font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
                >
                  {bankBusy ? 'Recording...' : 'Record Retainer Deposit'}
                </button>
              </div>
            </form>

            <div className="max-h-72 overflow-y-auto overflow-x-auto border border-border">
              <table className="w-full border-collapse text-xs text-left">
                <thead className="sticky top-0 z-10 bg-surface">
                  <tr className="border-b border-border text-muted">
                    <th className="py-2.5 px-3 font-bold">Matter / Court Ref</th>
                    <th className="py-2.5 pr-3 font-bold">Client</th>
                    <th className="py-2.5 pr-3 font-bold text-right">Unbilled WIP</th>
                    <th className="py-2.5 pr-3 font-bold text-right">Retainer in Trust</th>
                    <th className="py-2.5 pr-3 font-bold text-right">Retainer Applied</th>
                    <th className="py-2.5 pr-3 font-bold text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {files.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-4 px-3 text-center text-muted">
                        No Matters created yet. Create a billing file in Billing to track trust deposits.
                      </td>
                    </tr>
                  ) : (
                    files.map((m) => {
                      const matterUnbilled = calculateFileTotal(getUnbilledEntries(m.entries));
                      const matterApplied = invoices
                        .filter((inv) => inv.fileId === m.id)
                        .reduce((sum, inv) => sum + (Number(inv.retainerApplied) || 0), 0);
                      return (
                        <tr key={m.id} className="border-b border-border last:border-b-0 even:bg-row-alt">
                          <td className="py-2.5 px-3 font-medium text-ink">
                            {m.title}
                            {m.courtReference ? (
                              <span className="block text-[11px] text-muted">{m.courtReference}</span>
                            ) : null}
                          </td>
                          <td className="py-2.5 pr-3 text-ink">{m.clientName || '—'}</td>
                          <td className="py-2.5 pr-3 text-right tabular-nums">
                            {formatPGK(matterUnbilled)}
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums font-bold text-ink">
                            {formatPGK(m.retainerBalance ?? 0)}
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums text-muted">
                            {formatPGK(matterApplied)}
                          </td>
                          <td className="py-2.5 pr-3 text-right">
                            <button
                              type="button"
                              onClick={() => onSelectFile(m.id)}
                              className="border border-border bg-surface text-ink px-2.5 py-1 text-[11px] cursor-pointer hover:bg-row-alt"
                            >
                              Open Matter
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Dedicated Reports & WIP / Billing Summaries View */}
      {activeView === 'reports' && (
        <div id="reports-view" data-testid="view-reports" className="space-y-5">
          <section className="border border-border bg-surface p-5 space-y-4 cursor-card">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-border">
              <h2 className="text-sm font-bold text-ink">
                Reports & WIP / Billing Summaries
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={files.length === 0}
                  onClick={() => downloadBillingFilesPdf(files, 'legal-billing-report.pdf', accountName)}
                  className="border border-border bg-surface text-ink px-3 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt disabled:opacity-50"
                >
                  Download All PDF
                </button>
                <button
                  type="button"
                  disabled={invoices.length === 0}
                  onClick={() => downloadKumulsoftCsvFile(invoices)}
                  className="bg-accent text-accent-ink border border-accent px-3 py-1 text-xs font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
                >
                  Export Kumulsoft CSV
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="border border-border bg-row-alt p-3.5">
                <div className="text-xs text-muted">2026 Billed Income</div>
                <div className="mt-1 text-sm font-bold text-ink tabular-nums">
                  {formatPGK(monthlyIncomeSummary.totalIncome)}
                </div>
              </div>
              <div className="border border-border bg-row-alt p-3.5">
                <div className="text-xs text-muted">Unbilled WIP Total</div>
                <div className="mt-1 text-sm font-bold text-ink tabular-nums">
                  {formatPGK(totalUnbilledWip)}
                </div>
              </div>
              <div className="border border-border bg-row-alt p-3.5">
                <div className="text-xs text-muted">Outstanding Balance Due</div>
                <div className="mt-1 text-sm font-bold text-ink tabular-nums">
                  {formatPGK(totalOutstandingBalance)}
                </div>
              </div>
              <div className="border border-border bg-row-alt p-3.5">
                <div className="text-xs text-muted">Retainer Held in Trust</div>
                <div className="mt-1 text-sm font-bold text-ink tabular-nums">
                  {formatPGK(totalRetainerHeld)}
                </div>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto overflow-x-auto border border-border">
              <table className="w-full border-collapse text-xs text-left">
                <thead className="sticky top-0 z-10 bg-surface">
                  <tr className="border-b border-border text-muted">
                    <th className="py-2.5 px-3 font-bold">Matter</th>
                    <th className="py-2.5 pr-3 font-bold">Client</th>
                    <th className="py-2.5 pr-3 font-bold text-right">Unbilled Hrs</th>
                    <th className="py-2.5 pr-3 font-bold text-right">Unbilled WIP</th>
                    <th className="py-2.5 pr-3 font-bold text-right">Total Billed</th>
                    <th className="py-2.5 pr-3 font-bold text-right">Trust Balance</th>
                    <th className="py-2.5 pr-3 font-bold text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {files.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-4 px-3 text-center text-muted">
                        No Matters available to report.
                      </td>
                    </tr>
                  ) : (
                    files.map((m) => {
                      const unbilled = getUnbilledEntries(m.entries);
                      const unbilledHours = unbilled
                        .filter((e) => e.entryType === 'timesheet')
                        .reduce((s, e) => s + sixMinuteUnitsToHours(e.units), 0);
                      const unbilledVal = calculateFileTotal(unbilled);
                      const billedVal = invoices
                        .filter((inv) => inv.fileId === m.id)
                        .reduce((s, inv) => s + inv.invoiceTotal, 0);
                      return (
                        <tr key={m.id} className="border-b border-border last:border-b-0 even:bg-row-alt">
                          <td className="py-2.5 px-3 font-medium text-ink">{m.title}</td>
                          <td className="py-2.5 pr-3 text-ink">{m.clientName || '—'}</td>
                          <td className="py-2.5 pr-3 text-right tabular-nums">
                            {Number(unbilledHours.toFixed(2))}
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums">
                            {formatPGK(unbilledVal)}
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums">
                            {formatPGK(billedVal)}
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums">
                            {formatPGK(m.retainerBalance ?? 0)}
                          </td>
                          <td className="py-2.5 pr-3 text-right">
                            <button
                              type="button"
                              onClick={() => onSelectFile(m.id)}
                              className="border border-border bg-surface text-ink px-2.5 py-1 text-[11px] cursor-pointer hover:bg-row-alt"
                            >
                              Open Matter
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {renderEmployeesWipCard()}
          {renderMonthlyIncomeCard()}
        </div>
      )}

      {/* Dedicated Setup View (Client Profiles, Matter Setup, & Billing Config) */}
      {activeView === 'setup' && (
        <div id="setup-view" data-testid="view-setup" className="space-y-5">
          {/* Client Profiles & Saved Defaults */}
          <section aria-labelledby="client-profiles-heading" className="border border-border bg-surface p-5 space-y-4 cursor-card">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-border">
              <h2 id="client-profiles-heading" className="text-sm font-bold text-ink">
                Client Profiles & Saved Defaults ({clients.length})
              </h2>
              <span className="text-xs text-muted">
                Defaults auto-fill when linking Matters or generating bills
              </span>
            </div>

            {clientMsg && (
              <div role="status" className="border border-border bg-row-alt px-3 py-2 text-xs text-ink">
                {clientMsg}
              </div>
            )}

            <form onSubmit={handleSaveClient} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <div>
                <label htmlFor="client-name" className="block text-xs font-medium text-muted mb-1">
                  Client / Company Name
                </label>
                <input
                  id="client-name"
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                  required
                />
              </div>
              <div>
                <label htmlFor="client-address" className="block text-xs font-medium text-muted mb-1">
                  Billing Address
                </label>
                <input
                  id="client-address"
                  type="text"
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="client-email" className="block text-xs font-medium text-muted mb-1">
                  Email
                </label>
                <input
                  id="client-email"
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="client-phone" className="block text-xs font-medium text-muted mb-1">
                  Phone / WhatsApp
                </label>
                <input
                  id="client-phone"
                  type="text"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="client-rate" className="block text-xs font-medium text-muted mb-1">
                  Default Rate (PGK)
                </label>
                <input
                  id="client-rate"
                  type="number"
                  step="0.01"
                  min="0"
                  value={clientRate}
                  onChange={(e) => setClientRate(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="client-arrangement" className="block text-xs font-medium text-muted mb-1">
                  Fee Arrangement
                </label>
                <select
                  id="client-arrangement"
                  value={clientArrangement}
                  onChange={(e) => setClientArrangement(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                >
                  {FEE_ARRANGEMENT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="client-terms" className="block text-xs font-medium text-muted mb-1">
                  Payment Terms
                </label>
                <select
                  id="client-terms"
                  value={clientTerms}
                  onChange={(e) => setClientTerms(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                >
                  {PAYMENT_TERM_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={clientGst}
                    onChange={(e) => setClientGst(e.target.checked)}
                  />
                  <span>10% GST</span>
                </label>
                <div className="flex gap-1.5">
                  <button
                    type="submit"
                    disabled={clientBusy}
                    className="bg-accent text-accent-ink border border-accent px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
                  >
                    {editingClientId ? 'Update' : 'Save Client'}
                  </button>
                  {editingClientId && (
                    <button
                      type="button"
                      onClick={resetClientForm}
                      className="border border-border bg-surface text-ink px-2.5 py-1.5 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </form>

            {clients.length > 0 && (
              <div className="max-h-56 overflow-y-auto border border-border divide-y divide-border">
                {clients.map((c) => (
                  <div
                    key={c.id}
                    data-testid="client-profile-row"
                    className="p-3 flex flex-wrap items-center justify-between gap-2 even:bg-row-alt text-xs"
                  >
                    <div>
                      <div className="font-bold text-ink">{c.name}</div>
                      <div className="text-muted">
                        {c.billingAddress || 'No address'} • {c.paymentTerms} •{' '}
                        {formatPGK(c.defaultHourlyRate)} • {c.gstApplicable ? '10% GST' : 'GST Exempt'}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCreateMatterFromClient(c)}
                        className="bg-accent text-accent-ink border border-accent px-2.5 py-1 text-[11px] cursor-pointer hover:bg-accent-hover"
                      >
                        New Matter
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingClientId(c.id);
                          setClientName(c.name);
                          setClientAddress(c.billingAddress);
                          setClientEmail(c.email);
                          setClientPhone(c.phone);
                          setClientRate(String(c.defaultHourlyRate));
                          setClientArrangement(c.feeArrangement);
                          setClientTerms(c.paymentTerms);
                          setClientGst(c.gstApplicable);
                        }}
                        className="border border-border bg-surface text-ink px-2.5 py-1 text-[11px] cursor-pointer hover:bg-row-alt"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteClient(c)}
                        className="border border-border bg-surface text-ink px-2.5 py-1 text-[11px] cursor-pointer hover:bg-row-alt"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Matter Setup & Billing Configuration */}
          <section aria-labelledby="matter-setup-heading" className="border border-border bg-surface p-5 space-y-4 cursor-card">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-border">
              <h2 id="matter-setup-heading" className="text-sm font-bold text-ink">
                Matter Setup & Billing Configuration
              </h2>
              <button
                type="button"
                onClick={() => onRefreshWorkspace()}
                className="border border-border bg-surface text-ink px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
              >
                Sync Companion Entries
              </button>
            </div>

            {setupMatterMsg && (
              <div role="status" className="border border-border bg-row-alt px-3 py-2 text-xs text-ink">
                {setupMatterMsg}
              </div>
            )}

            <form onSubmit={handleSaveSetupMatter} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <div className="md:col-span-2">
                <label htmlFor="setup-matter-select" className="block text-xs font-medium text-muted mb-1">
                  Select Matter to Configure
                </label>
                <select
                  id="setup-matter-select"
                  value={effectiveSetupMatter ? String(effectiveSetupMatter.id) : ''}
                  onChange={(e) => setSetupMatterId(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                >
                  {files.length === 0 ? (
                    <option value="">No Matters created yet</option>
                  ) : (
                    files.map((m) => (
                      <option key={m.id} value={String(m.id)}>
                        {m.title} ({formatPGK(m.fixedUnitRate)}/unit)
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label htmlFor="setup-client-link" className="block text-xs font-medium text-muted mb-1">
                  Linked Client Profile
                </label>
                <select
                  id="setup-client-link"
                  value={setupClientId}
                  onChange={(e) => handleSelectSetupClientLink(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                >
                  <option value="">Unlinked / Custom</option>
                  {clients.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="setup-rate" className="block text-xs font-medium text-muted mb-1">
                  Agreed Unit Rate (PGK / K)
                </label>
                <input
                  id="setup-rate"
                  type="number"
                  step="0.01"
                  min="0"
                  value={setupRate}
                  onChange={(e) => setSetupRate(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="setup-court-ref" className="block text-xs font-medium text-muted mb-1">
                  Court Reference
                </label>
                <input
                  id="setup-court-ref"
                  type="text"
                  value={setupCourtRef}
                  onChange={(e) => setSetupCourtRef(e.target.value)}
                  placeholder="e.g., WS No. 2026-04"
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="setup-opposing" className="block text-xs font-medium text-muted mb-1">
                  Opposing Party
                </label>
                <input
                  id="setup-opposing"
                  type="text"
                  value={setupOpposing}
                  onChange={(e) => setSetupOpposing(e.target.value)}
                  placeholder="e.g., ABC Corp Ltd"
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="setup-arrangement" className="block text-xs font-medium text-muted mb-1">
                  Fee Arrangement
                </label>
                <select
                  id="setup-arrangement"
                  value={setupArrangement}
                  onChange={(e) => setSetupArrangement(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                >
                  {FEE_ARRANGEMENT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="setup-terms" className="block text-xs font-medium text-muted mb-1">
                  Payment Terms
                </label>
                <select
                  id="setup-terms"
                  value={setupTerms}
                  onChange={(e) => setSetupTerms(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                >
                  {PAYMENT_TERM_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
                <div className="flex flex-wrap items-center gap-4 text-xs text-ink">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={setupGst}
                      onChange={(e) => setSetupGst(e.target.checked)}
                    />
                    <span>10% PNG GST Applicable</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={setupActive}
                      onChange={(e) => setSetupActive(e.target.checked)}
                    />
                    <span>Active Matter</span>
                  </label>
                  <span className="text-muted">
                    Standard Unit Rate: PGK (K) 60.00 (6-min unit = 0.1 hr)
                  </span>
                </div>

                <div className="flex gap-2">
                  {effectiveSetupMatter && (
                    <button
                      type="button"
                      onClick={() => onSelectFile(effectiveSetupMatter.id)}
                      className="border border-border bg-surface text-ink px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-row-alt"
                    >
                      Open Matter
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={setupMatterBusy || !effectiveSetupMatter}
                    className="bg-accent text-accent-ink border border-accent px-4 py-1.5 text-xs font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
                  >
                    {setupMatterBusy ? 'Saving...' : 'Save Matter Configuration'}
                  </button>
                </div>
              </div>
            </form>
          </section>

          {renderBackupRecoveryControls('Data Backup & Recovery', 'setup-backup-recovery')}
        </div>
      )}

      {/* Dedicated Timesheet Entry / Disbursement Entry View */}
      {(activeView === 'timesheet' || activeView === 'disbursement') && (
        <section
          aria-labelledby="quick-log-heading"
          data-testid={`view-${activeView}`}
          className="relative z-10 focus-within:z-30 border border-border bg-surface p-5 sm:p-6 flex-1 flex flex-col space-y-5 cursor-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
            <h2 id="quick-log-heading" className="text-base sm:text-lg font-bold text-ink">
              {qlType === 'timesheet'
                ? 'Timesheet Entry — Quick-Log to Unbilled Queue'
                : 'Disbursement Entry — Quick-Log to Unbilled Queue'}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onRefreshWorkspace()}
                className="border border-border bg-surface text-ink px-3 py-1.5 text-xs sm:text-sm font-medium cursor-pointer hover:bg-row-alt"
              >
                Sync Companion Entries
              </button>
              <button
                type="button"
                onClick={() => navigateWithGuard(() => onNavigateView('bill-generation'))}
                className="border border-border bg-input text-ink px-3 py-1.5 text-xs sm:text-sm font-medium cursor-pointer hover:bg-row-alt"
              >
                Go to Bill Generation
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start flex-1">
          <form onSubmit={handleQuickLogSubmit} noValidate className="lg:col-span-7 space-y-4">
            {qlStatusMsg && (
              <div role="status" className="border border-border bg-row-alt px-3 py-2 text-sm text-ink">
                {qlStatusMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label htmlFor="ql-matter" className="block text-sm font-medium text-muted mb-1">
                  Select Matter
                </label>
                <select
                  id="ql-matter"
                  value={effectiveQlFile ? String(effectiveQlFile.id) : ''}
                  onChange={(e) => setQlFileId(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm"
                >
                  {activeMatterList.length === 0 ? (
                    <option value="">No active Matters available</option>
                  ) : (
                    activeMatterList.map((m) => (
                      <option key={m.id} value={String(m.id)}>
                        {m.title} ({formatPGK(m.fixedUnitRate)}/unit)
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="ql-entry-type" className="block text-sm font-medium text-muted mb-1">
                  Queue Type
                </label>
                <select
                  id="ql-entry-type"
                  value={qlType}
                  onChange={(e) => setQlType(e.target.value as EntryType)}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm"
                >
                  <option value="timesheet">Professional Fee (Time/Task)</option>
                  <option value="disbursement">Unbilled Disbursement</option>
                </select>
              </div>

              <div>
                <label htmlFor="ql-date" className="block text-sm font-medium text-muted mb-1">
                  Date
                </label>
                <input
                  id="ql-date"
                  type="date"
                  value={qlDate}
                  onChange={(e) => setQlDate(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums"
                  required
                />
              </div>
            </div>

            {qlType !== 'timesheet' && (
              <div>
                <span className="block text-sm font-medium text-muted mb-1.5">
                  Standard Legal Narratives & Quick Service Chips
                </span>
                <div className="flex flex-wrap gap-2">
                  {STANDARD_LEGAL_NARRATIVES.map((narrative) => (
                    <button
                      key={narrative}
                      type="button"
                      onClick={() => {
                        setQlType('timesheet');
                        setQlDesc(narrative);
                      }}
                      className="border border-border bg-surface text-ink px-3 py-1.5 text-xs sm:text-sm cursor-pointer hover:bg-row-alt"
                    >
                      {narrative}
                    </button>
                  ))}
                  {QUICK_SERVICE_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => applyServiceChip(chip)}
                      className="border border-border bg-row-alt text-ink px-3 py-1.5 text-xs sm:text-sm cursor-pointer hover:bg-surface"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {qlType === 'timesheet' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                <div>
                  <label htmlFor="ql-units" className="block text-sm font-medium text-muted mb-1">
                    6-min Units ({sixMinuteUnitsToHours(Number(qlUnits) || 0)} hr)
                  </label>
                  <input
                    id="ql-units"
                    type="number"
                    step="any"
                    min="0"
                    value={qlUnits}
                    onChange={(e) => setQlUnits(e.target.value)}
                    className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="ql-rate" className="block text-sm font-medium text-muted mb-1">
                    Rate (PGK / K)
                  </label>
                  <input
                    id="ql-rate"
                    type="number"
                    step="0.01"
                    min="0"
                    value={qlRate}
                    onChange={(e) => setQlRate(e.target.value)}
                    className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums"
                    required={!qlFlatFee}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-medium text-muted">Calculated Price</span>
                    <label className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={qlFlatFee}
                        onChange={(e) => setQlFlatFee(e.target.checked)}
                      />
                      <span>Flat Fee</span>
                    </label>
                  </div>
                  {qlFlatFee ? (
                    <input
                      id="ql-flat-amount"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Flat PGK"
                      value={qlFlatAmount}
                      onChange={(e) => setQlFlatAmount(e.target.value)}
                      className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums"
                      required
                    />
                  ) : (
                    <div
                      data-testid="ql-calculated-price"
                      className="border border-border bg-row-alt px-3 py-2 text-sm font-bold tabular-nums"
                    >
                      {formatPGK(qlAutoAmount)}
                    </div>
                  )}
                </div>
                <div>
                  <label htmlFor="ql-desc" className="block text-sm font-medium text-muted mb-1">
                    Task Description
                  </label>
                  <SmartDescriptionInput
                    id="ql-desc"
                    value={qlDesc}
                    onChange={setQlDesc}
                    suggestionsIndex={qlTsPhraseIndex}
                    placeholder="e.g., Perused affidavit"
                    className="w-full border border-border bg-input text-ink px-3 py-2 text-sm"
                    required
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                  <div>
                    <label htmlFor="ql-disp-type" className="block text-sm font-medium text-muted mb-1">
                      Disbursement Category
                    </label>
                    <select
                      id="ql-disp-type"
                      value={qlDispType}
                      onChange={(e) => handleQlDispTypeChange(e.target.value as DisbursementType)}
                      className="w-full border border-border bg-input text-ink px-3 py-2 text-sm"
                    >
                      {DISBURSEMENT_TYPES.map((dt) => (
                        <option key={dt} value={dt}>
                          {dt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ql-disp-units" className="block text-sm font-medium text-muted mb-1">
                      Units
                    </label>
                    <input
                      id="ql-disp-units"
                      type="number"
                      step="any"
                      min="0"
                      value={qlUnits}
                      onChange={(e) => setQlUnits(e.target.value)}
                      className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ql-disp-rate"
                      className="flex items-baseline justify-between gap-1 text-sm font-medium text-muted mb-1"
                    >
                      <span>Rate (PGK / K)</span>
                      {isColourDisbursementType(qlDispType) && (
                        <span className="text-xs font-normal text-muted truncate">
                          {qlDispType}
                        </span>
                      )}
                    </label>
                    <input
                      key={qlDispType}
                      ref={qlDispRateInputRef}
                      id="ql-disp-rate"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      value={activeQlDispRateStr}
                      onChange={(e) => {
                        const val = e.target.value;
                        setQlDispRatesByType((prev) => ({ ...prev, [qlDispType]: val }));
                      }}
                      className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-sm font-medium text-muted">Calculated Price</span>
                      <label className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-ink cursor-pointer">
                        <input
                          type="checkbox"
                          checked={qlFlatFee}
                          onChange={(e) => setQlFlatFee(e.target.checked)}
                        />
                        <span>Flat Fee</span>
                      </label>
                    </div>
                    {qlFlatFee ? (
                      <input
                        id="ql-disp-flat-amount"
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Flat PGK"
                        value={qlFlatAmount}
                        onChange={(e) => setQlFlatAmount(e.target.value)}
                        className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums"
                        required
                      />
                    ) : (
                      <div
                        data-testid="ql-disp-calculated-price"
                        className="border border-border bg-row-alt px-3 py-2 text-sm font-bold tabular-nums"
                      >
                        {formatPGK(qlDispAutoAmount)}
                      </div>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div>
                    <label htmlFor="ql-receipt-ref" className="block text-sm font-medium text-muted mb-1">
                      Receipt Ref / Photo Ref
                    </label>
                    <input
                      id="ql-receipt-ref"
                      type="text"
                      value={qlReceiptRef}
                      onChange={(e) => setQlReceiptRef(e.target.value)}
                      placeholder="e.g., REC-2026-09"
                      className="w-full border border-border bg-input text-ink px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label htmlFor="ql-disp-desc" className="block text-sm font-medium text-muted mb-1">
                      Description
                    </label>
                    <SmartDescriptionInput
                      id="ql-disp-desc"
                      value={qlDesc}
                      onChange={setQlDesc}
                      suggestionsIndex={qlDispPhraseIndex}
                      placeholder="e.g., National Court filing fee"
                      className="w-full border border-border bg-input text-ink px-3 py-2 text-sm"
                      required
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex-1 min-w-44 max-w-sm">
                <label htmlFor="ql-employee" className="block text-sm font-medium text-muted mb-1">
                  Fee Earner / Employee
                </label>
                <input
                  id="ql-employee"
                  type="text"
                  value={qlEmployeeName}
                  onChange={(e) => setQlEmployeeName(e.target.value)}
                  placeholder={accountName || 'Counsel name'}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={qlBusy || !effectiveQlFile}
                className="bg-accent text-accent-ink border border-accent px-5 py-2.5 text-sm font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
              >
                {qlBusy ? 'Saving...' : 'Save to Unbilled Queue'}
              </button>
            </div>
          </form>

          {(() => {
            const activeQlSortOrder = qlType === 'timesheet' ? tsSortOrder : dispSortOrder;
            const setActiveQlSortOrder = qlType === 'timesheet' ? setTsSortOrder : setDispSortOrder;
            const sortedQlEntries = effectiveQlFile
              ? sortEntriesChronologically(
                  effectiveQlFile.entries.filter((entry) => entry.entryType === qlType),
                  activeQlSortOrder
                )
              : [];
            const qlEntriesTotal = calculateFileTotal(sortedQlEntries);
            return (
              <div className="lg:col-span-5 pt-4 border-t border-border lg:pt-0 lg:border-t-0 lg:border-l lg:pl-6 space-y-3">
                <ErrorBoundary
                  title="Unable to render entry list."
                  resetKey={`${effectiveQlFile?.id ?? 'none'}-${qlType}`}
                >
                <div className="pb-3 border-b border-border space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-ink">
                      {qlType === 'timesheet'
                        ? `Time Sheet Entries (${sortedQlEntries.length})`
                        : `Disbursement Entries (${sortedQlEntries.length})`}
                    </h3>
                    <span className="text-sm sm:text-base font-bold text-ink tabular-nums">
                      Subtotal: {formatPGK(qlEntriesTotal)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm text-muted truncate max-w-xs" title={effectiveQlFile?.title}>
                      {effectiveQlFile ? effectiveQlFile.title : 'No Matter selected'}
                    </span>
                    <div className="flex items-center gap-2">
                      <label htmlFor="ql-sort-order" className="text-xs sm:text-sm font-medium text-muted">
                        Date Order
                      </label>
                      <select
                        id="ql-sort-order"
                        aria-label={
                          qlType === 'timesheet'
                            ? 'Time sheet date sort order'
                            : 'Disbursement date sort order'
                        }
                        value={activeQlSortOrder}
                        onChange={(e) => setActiveQlSortOrder(e.target.value as DateSortOrder)}
                        className="border border-border bg-input text-ink px-2.5 py-1.5 text-xs sm:text-sm font-medium"
                      >
                        <option value="asc">Ascending (Oldest First)</option>
                        <option value="desc">Descending (Newest First)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {!effectiveQlFile ? (
                  <p className="text-sm text-muted">Create or select a Matter to view entries.</p>
                ) : sortedQlEntries.length === 0 ? (
                  <p className="text-sm text-muted">
                    No {qlType === 'timesheet' ? 'time sheet' : 'disbursement'} entries recorded for this Matter yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-border border border-border max-h-96 lg:max-h-[calc(100vh-21rem)] overflow-y-auto">
                    {sortedQlEntries.map((entry) => (
                      <li
                        key={entry.id}
                        data-testid={
                          qlType === 'timesheet'
                            ? 'ql-timesheet-entry-row'
                            : 'ql-disbursement-entry-row'
                        }
                        className="px-3.5 py-2.5 even:bg-row-alt text-sm space-y-1"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span data-testid="entry-date" className="shrink-0 tabular-nums text-xs text-muted">
                            {formatDateDDMMYYYY(entry.date)}
                          </span>
                          <span className="shrink-0 font-bold tabular-nums text-ink">
                            {formatPGK(entry.amount)}
                          </span>
                        </div>
                        <p
                          data-testid={
                            qlType === 'timesheet'
                              ? 'ql-timesheet-entry-description'
                              : 'ql-disbursement-entry-description'
                          }
                          className="text-xs leading-snug font-medium text-ink break-words whitespace-normal"
                        >
                          {entry.description}
                        </p>
                        <div className="text-xs text-muted tabular-nums">
                          {entry.units} {qlType === 'timesheet' ? 'units' : 'unit(s)'}
                          {qlType === 'disbursement' && entry.disbursementType
                            ? ` · ${entry.disbursementType}`
                            : ''}
                          {entry.receiptRef ? ` · Receipt: ${entry.receiptRef}` : ''}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                </ErrorBoundary>
              </div>
            );
          })()}
          </div>
        </section>
      )}

      {/* Dedicated Bill Generation / Unbilled Work Queue View */}
      {activeView === 'bill-generation' && (
        <section
          aria-labelledby="unbilled-queue-heading"
          data-testid="view-bill-generation"
          className="border border-border bg-surface p-5 space-y-4 cursor-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-border">
            <h2 id="unbilled-queue-heading" className="text-sm font-bold text-ink">
              Bill Generation — Unbilled Work Queue ({unbilledMatters.length} Active Matter
              {unbilledMatters.length === 1 ? '' : 's'})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onRefreshWorkspace()}
                className="border border-border bg-surface text-ink px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
              >
                Sync Companion Entries
              </button>
              <button
                type="button"
                disabled={batchBusy || unbilledMatters.length === 0}
                onClick={handleBatchGenerateDrafts}
                className="bg-accent text-accent-ink border border-accent px-3 py-1 text-xs font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
              >
                Generate Draft Invoices for All Active Matters
              </button>
            </div>
          </div>

          {batchMessage && (
            <div role="status" className="border border-border bg-row-alt px-3 py-2 text-xs text-ink">
              {batchMessage}
            </div>
          )}

          {unbilledMatters.length === 0 ? (
            <p className="text-xs text-muted">No pending unbilled entries across active Matters.</p>
          ) : (
            <div className="max-h-72 overflow-y-auto overflow-x-auto border border-border">
              <table className="w-full border-collapse text-xs text-left">
                <thead className="sticky top-0 z-10 bg-surface">
                  <tr className="border-b border-border text-muted bg-surface">
                    <th className="py-2 px-3 font-bold">Matter / Court Ref</th>
                    <th className="py-2 pr-3 font-bold">Client</th>
                    <th className="py-2 pr-3 font-bold text-right">Unbilled Entries</th>
                    <th className="py-2 pr-3 font-bold text-right">Unbilled Fees</th>
                    <th className="py-2 pr-3 font-bold text-right">Unbilled Disb.</th>
                    <th className="py-2 pr-3 font-bold text-right">Retainer Trust</th>
                    <th className="py-2 pr-3 font-bold text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {unbilledMatters.map(({ matter, unbilledCount, fees, disbursements }) => (
                    <tr
                      key={matter.id}
                      data-testid="unbilled-matter-row"
                      className="border-b border-border last:border-b-0 even:bg-row-alt"
                    >
                      <td className="py-2 px-3 font-medium text-ink">
                        {matter.title}
                        {matter.courtReference ? (
                          <span className="block text-[11px] text-muted">{matter.courtReference}</span>
                        ) : null}
                      </td>
                      <td className="py-2 pr-3 text-ink">{matter.clientName || '—'}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{unbilledCount}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatPGK(fees)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatPGK(disbursements)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums font-medium">
                        {formatPGK(matter.retainerBalance ?? 0)}
                      </td>
                      <td className="py-2 pr-3 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectFile(matter.id)}
                          className="border border-border bg-surface text-ink px-2.5 py-1 text-xs cursor-pointer hover:bg-row-alt"
                        >
                          Open Matter
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Dedicated Bills / Invoices Queue & Kumulsoft Export View */}
      {activeView === 'bills' && (
        <section
          aria-labelledby="invoices-queue-heading"
          data-testid="view-bills"
          className="border border-border bg-surface p-5 space-y-4 cursor-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-border">
            <h2 id="invoices-queue-heading" className="text-sm font-bold text-ink">
              Bills — Invoices Queue & Kumulsoft Export ({invoices.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={batchBusy || targetBatchInvoices.length === 0}
                onClick={handleApproveAndEmailAll}
                className="bg-accent text-accent-ink border border-accent px-3 py-1 text-xs font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
              >
                Approve & Email All
              </button>
              <button
                type="button"
                disabled={invoices.length === 0}
                onClick={() =>
                  downloadKumulsoftCsvFile(
                    selectedInvoiceIds.length > 0
                      ? invoices.filter((i) => selectedInvoiceIds.includes(i.id))
                      : invoices
                  )
                }
                className="border border-border bg-surface text-ink px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt disabled:opacity-50"
              >
                Export Kumulsoft CSV
              </button>
            </div>
          </div>

          {batchMessage && (
            <div role="status" className="border border-border bg-row-alt px-3 py-2 text-xs text-ink">
              {batchMessage}
            </div>
          )}

          {dispatchLinks.length > 0 && (
            <div className="border border-border bg-row-alt p-3 space-y-1.5 text-xs">
              <div className="font-bold text-ink">Prepared Dispatch Links (Email & WhatsApp)</div>
              <div className="flex flex-wrap gap-2">
                {dispatchLinks.map((link) => (
                  <div key={link.invoiceNumber} className="inline-flex items-center gap-1.5 border border-border bg-surface px-2 py-1">
                    <span className="font-medium">{link.invoiceNumber}:</span>
                    {link.emailHref && (
                      <a href={link.emailHref} className="underline text-ink">
                        Email
                      </a>
                    )}
                    <a
                      href={link.whatsappHref}
                      target="_blank"
                      rel="noreferrer"
                      className="underline text-ink"
                    >
                      WhatsApp
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            {invoices.length === 0 ? (
              <p className="text-xs text-muted">
                No invoices generated yet. Log unbilled items or generate invoices from a Matter or Bill Generation view.
              </p>
            ) : (
              <>
                <div className="max-h-72 overflow-y-auto overflow-x-auto border border-border">
                  <table className="w-full border-collapse text-xs text-left">
                    <thead className="sticky top-0 z-10 bg-surface">
                      <tr className="border-b border-border text-muted bg-surface">
                        <th className="py-2 px-2">
                          <input
                            type="checkbox"
                            aria-label="Select all invoices"
                            checked={selectedInvoiceIds.length === invoices.length && invoices.length > 0}
                            onChange={(e) =>
                              setSelectedInvoiceIds(
                                e.target.checked ? invoices.map((i) => i.id) : []
                              )
                            }
                          />
                        </th>
                        <th className="py-2 pr-3 font-bold">Invoice #</th>
                        <th className="py-2 pr-3 font-bold">Matter / Client</th>
                        <th className="py-2 pr-3 font-bold text-right">Fees + GST</th>
                        <th className="py-2 pr-3 font-bold text-right">Disb.</th>
                        <th className="py-2 pr-3 font-bold text-right">Retainer Applied</th>
                        <th className="py-2 pr-3 font-bold text-right">Balance Due</th>
                        <th className="py-2 pr-3 font-bold">Status</th>
                        <th className="py-2 pr-3 font-bold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.map((inv) => (
                        <tr
                          key={inv.id}
                          data-testid="invoice-queue-row"
                          className="border-b border-border last:border-b-0 even:bg-row-alt"
                        >
                          <td className="py-2 px-2">
                            <input
                              type="checkbox"
                              aria-label={`Select invoice ${inv.invoiceNumber}`}
                              checked={selectedInvoiceIds.includes(inv.id)}
                              onChange={(e) =>
                                setSelectedInvoiceIds((prev) =>
                                  e.target.checked
                                    ? [...prev, inv.id]
                                    : prev.filter((id) => id !== inv.id)
                                )
                              }
                            />
                          </td>
                          <td className="py-2 pr-3 font-bold text-ink whitespace-nowrap">
                            {inv.invoiceNumber}
                            <span className="block text-[11px] font-normal text-muted">
                              Due {inv.dueDate}
                            </span>
                          </td>
                          <td className="py-2 pr-3 text-ink">
                            {inv.matterTitle}
                            <span className="block text-[11px] text-muted">
                              {[inv.clientName, inv.courtReference].filter(Boolean).join(' • ') || '—'}
                            </span>
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums">
                            {formatPGK(inv.professionalFeesSubtotal - inv.discountAmount + inv.gstAmount)}
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums">
                            {formatPGK(inv.disbursementsSubtotal)}
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums">
                            {formatPGK(inv.retainerApplied)}
                          </td>
                          <td className="py-2 pr-3 text-right font-bold tabular-nums">
                            {formatPGK(inv.balanceDue)}
                          </td>
                          <td className="py-2 pr-3 uppercase font-medium text-ink">
                            {inv.status}
                          </td>
                          <td className="py-2 pr-3 text-right whitespace-nowrap">
                            <div className="inline-flex gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  downloadInvoicePdf([inv], `${inv.invoiceNumber}.pdf`, accountName)
                                }
                                className="border border-border bg-surface text-ink px-2 py-1 text-[11px] cursor-pointer hover:bg-row-alt"
                              >
                                PDF
                              </button>
                              <button
                                type="button"
                                disabled={batchBusy}
                                onClick={() => handleDuplicateInvoice(inv.id)}
                                className="border border-border bg-surface text-ink px-2 py-1 text-[11px] cursor-pointer hover:bg-row-alt"
                              >
                                Duplicate
                              </button>
                              <button
                                type="button"
                                disabled={batchBusy}
                                onClick={() => setPendingDeleteInvoice(inv)}
                                className="border border-border bg-surface text-ink px-2 py-1 text-[11px] cursor-pointer hover:bg-row-alt"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Kumulsoft Webhook / API Push */}
                <div className="border border-border p-3 flex flex-wrap items-center gap-2 bg-row-alt">
                  <label htmlFor="kumulsoft-webhook" className="text-xs font-medium text-muted">
                    Kumulsoft Webhook / API URL (optional):
                  </label>
                  <input
                    id="kumulsoft-webhook"
                    type="url"
                    value={kumulsoftWebhookUrl}
                    onChange={(e) => setKumulsoftWebhookUrl(e.target.value)}
                    placeholder="https://api.kumulsoft.example/v1/invoices/import"
                    className="flex-1 min-w-52 border border-border bg-input text-ink px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={handleKumulsoftPush}
                    className="border border-border bg-surface text-ink px-3 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
                  >
                    Push to Kumulsoft API
                  </button>
                </div>

                {kumulsoftPreview && (
                  <pre className="max-h-40 overflow-y-auto border border-border bg-input p-2 text-[11px] text-ink">
                    {kumulsoftPreview}
                  </pre>
                )}
              </>
            )}
          </div>
        </section>
      )}

      <ConfirmDialog
        open={pendingDeleteFile !== null}
        title="Delete Billing File"
        message={
          pendingDeleteFile
            ? `Are you sure you want to permanently delete "${pendingDeleteFile.title}" and all ${pendingDeleteFile.entries.length} entry record(s) inside it? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Billing File"
        destructive
        busy={deletingFile}
        onCancel={() => setPendingDeleteFile(null)}
        onConfirm={() => void confirmDeleteFile()}
      />

      <ConfirmDialog
        open={pendingDeleteInvoice !== null}
        title="Delete Invoice"
        message={
          pendingDeleteInvoice
            ? `Are you sure you want to delete invoice ${pendingDeleteInvoice.invoiceNumber} (${formatPGK(pendingDeleteInvoice.invoiceTotal)})? Linked entries and applied retainer will be restored to unbilled status.`
            : ''
        }
        confirmLabel="Delete Invoice"
        destructive
        busy={deletingInvoice}
        onCancel={() => setPendingDeleteInvoice(null)}
        onConfirm={() => void confirmDeleteInvoice()}
      />

      <ConfirmDialog
        open={pendingDeleteClient !== null}
        title="Delete Client Profile"
        message={
          pendingDeleteClient
            ? `Are you sure you want to delete client profile "${pendingDeleteClient.name}"? Existing billing files will keep their stored text fields.`
            : ''
        }
        confirmLabel="Delete Client"
        destructive
        busy={deletingClient}
        onCancel={() => setPendingDeleteClient(null)}
        onConfirm={() => void confirmDeleteClient()}
      />

      <ConfirmDialog
        open={pendingRestorePayload !== null}
        title="Restore Workspace Backup"
        message={
          pendingRestorePayload
            ? `Restoring this backup will replace your current saved workspace data with ${pendingRestorePayload.files.length} billing file(s), ${pendingRestorePayload.clients.length} client profile(s), and ${pendingRestorePayload.invoices.length} invoice(s). Do you want to proceed?`
            : ''
        }
        confirmLabel="Restore Backup"
        destructive
        busy={backupBusy}
        onCancel={() => setPendingRestorePayload(null)}
        onConfirm={() => void confirmRestoreBackup()}
      />

      <ConfirmDialog
        open={pendingDiscardNav !== null}
        title="Unsaved Changes"
        message={pendingDiscardNav?.message ?? ''}
        confirmLabel="Discard & Continue"
        cancelLabel="Stay Here"
        destructive
        onCancel={() => setPendingDiscardNav(null)}
        onConfirm={() => {
          const fn = pendingDiscardNav?.action;
          setPendingDiscardNav(null);
          fn?.();
        }}
      />
    </div>
  );
}


