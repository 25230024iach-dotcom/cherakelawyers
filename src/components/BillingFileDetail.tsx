import { ChevronDown } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type SetStateAction,
} from 'react';
import { ConfirmDialog, ErrorBoundary, type KumulsoftShortcutCommand } from '../App';
import {
  addRetainerDeposit,
  createBillingEntry,
  deleteBillingEntry,
  duplicateInvoice,
  generateInvoiceForMatter,
  updateBillingEntry,
  updateBillingFile,
} from '../api/client';
import {
  applyDisbursementSubOption,
  buildDescriptionPhraseIndex,
  calculateDueDateFromTerms,
  calculateFileTotal,
  calculateInvoiceBreakdown,
  calculateRateAmount,
  calculateSixMinuteRateAmount,
  createDefaultDisbursementRates,
  deriveUnitRateFromEntry,
  DISBURSEMENT_TYPES,
  EMAIL_SUB_OPTION,
  FEE_ARRANGEMENT_OPTIONS,
  formatDateDDMMYYYY,
  formatPGK,
  getTodayISODate,
  getUnbilledEntries,
  isColourDisbursementType,
  isExplicitFlatFeeEntry,
  matchDescriptionSuggestions,
  parseNonNegativeNumberInput,
  parseRateInput,
  PAYMENT_TERM_OPTIONS,
  PRINTING_SUB_OPTIONS,
  recalculateTimeSheetEntriesByRate,
  roundMoney,
  SCANNED_SUB_OPTION,
  splitEntriesChronologically,
  validateBillingEntryInputs,
  type BillingEntry,
  type BillingFile,
  type ClientProfile,
  type DateSortOrder,
  type DescriptionPhraseStats,
  type DisbursementType,
  type EntryType,
  type InvoiceRecord,
  type PrintingSubOption,
} from '../utils/billing';
import {
  downloadBillingFilesPdf,
  downloadInvoicePdf,
  downloadKumulsoftCsvFile,
} from '../utils/pdf';

export interface SmartDescriptionInputProps {
  id: string;
  value: string;
  onChange: (nextValue: string) => void;
  suggestionsIndex: readonly DescriptionPhraseStats[];
  placeholder?: string;
  required?: boolean;
  className?: string;
}

export function SmartDescriptionInput({
  id,
  value,
  onChange,
  suggestionsIndex,
  placeholder,
  required,
  className,
}: SmartDescriptionInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [userTypedSinceFocus, setUserTypedSinceFocus] = useState(false);
  const [dropdownDismissed, setDropdownDismissed] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const matches = useMemo(
    () => matchDescriptionSuggestions(suggestionsIndex, value, 6),
    [suggestionsIndex, value]
  );

  const isSuggestionsOpen =
    isFocused && userTypedSinceFocus && !dropdownDismissed && matches.length > 0;
  const activeIndex = Math.min(highlightedIndex, Math.max(0, matches.length - 1));
  const listboxId = `${id}-suggestions-listbox`;

  const acceptSuggestion = (item: DescriptionPhraseStats) => {
    onChange(item.phrase);
    setDropdownDismissed(true);
    setUserTypedSinceFocus(false);
    setHighlightedIndex(0);
    window.requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        try {
          el.setSelectionRange(item.phrase.length, item.phrase.length);
        } catch {
          // ignore selection errors
        }
      }
    });
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!isSuggestionsOpen) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % matches.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev - 1 + matches.length) % matches.length);
      return;
    }
    if (e.key === 'Tab' || e.key === 'Enter') {
      const chosen = matches[activeIndex];
      if (chosen) {
        e.preventDefault();
        acceptSuggestion(chosen);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setDropdownDismissed(true);
    }
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        id={id}
        type="text"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setUserTypedSinceFocus(true);
          setDropdownDismissed(false);
          setHighlightedIndex(0);
        }}
        onFocus={() => setIsFocused(true)}
        onBlur={() => {
          setIsFocused(false);
          setUserTypedSinceFocus(false);
          setDropdownDismissed(false);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        required={required}
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={isSuggestionsOpen}
        aria-controls={isSuggestionsOpen ? listboxId : undefined}
        className={className}
      />
      {isSuggestionsOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Past description suggestions"
          data-testid={`${id}-suggestions`}
          className="absolute left-0 right-0 top-full mt-1 z-50 border border-border solid-dropdown-surface text-ink shadow-[0_8px_22px_-2px_rgba(0,0,0,0.18)] max-h-56 overflow-y-auto"
        >
          <div className="divide-y divide-border">
            {matches.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={`${item.phrase}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => acceptSuggestion(item)}
                  className={`w-full text-left px-3 py-2 text-sm text-ink flex items-center justify-between gap-2 cursor-pointer ${
                    isSelected ? 'font-medium' : ''
                  }`}
                >
                  <span className="truncate">{item.phrase}</span>
                  <span className="text-[11px] text-muted shrink-0 tabular-nums">
                    {item.count > 1 ? `${item.count}×` : 'Recent'}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="px-3 py-1 border-t border-border solid-dropdown-footer text-[11px] text-muted flex items-center justify-between gap-2">
            <span>Saved phrase recall</span>
            <span>Tab / Enter to use · Esc to close</span>
          </div>
        </div>
      )}
    </div>
  );
}

interface BillingFileDetailProps {
  file: BillingFile;
  allFiles?: readonly BillingFile[];
  clients: ClientProfile[];
  invoices: InvoiceRecord[];
  accountName: string;
  shortcutCommand?: KumulsoftShortcutCommand | null;
  timeSheetSortOrder?: DateSortOrder;
  onTimeSheetSortOrderChange?: (order: DateSortOrder) => void;
  disbursementSortOrder?: DateSortOrder;
  onDisbursementSortOrderChange?: (order: DateSortOrder) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onBack: () => void;
  onFileUpdated: (file: BillingFile) => void;
  onFilesReplaced: (files: BillingFile[]) => void;
  onInvoicesChange: Dispatch<SetStateAction<InvoiceRecord[]>>;
  onEntryAdded: (fileId: number, entry: BillingEntry) => void;
  onEntryUpdated: (fileId: number, entry: BillingEntry) => void;
  onEntryDeleted: (fileId: number, entryId: number) => void;
}

function getDefaultSubOptionForType(type: DisbursementType): string | null {
  if (type === 'Printing') return 'Black & White Printing';
  if (type === 'Scanned') return SCANNED_SUB_OPTION;
  return null;
}

export function BillingFileDetail({
  file,
  allFiles,
  clients,
  invoices,
  accountName,
  shortcutCommand,
  timeSheetSortOrder,
  onTimeSheetSortOrderChange,
  disbursementSortOrder,
  onDisbursementSortOrderChange,
  onDirtyChange,
  onBack,
  onFileUpdated,
  onFilesReplaced,
  onInvoicesChange,
  onEntryAdded,
  onEntryUpdated,
  onEntryDeleted,
}: BillingFileDetailProps) {
  const [activeOption, setActiveOption] = useState<EntryType>('timesheet');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [localTsSortOrder, setLocalTsSortOrder] = useState<DateSortOrder>('asc');
  const [localDispSortOrder, setLocalDispSortOrder] = useState<DateSortOrder>('asc');
  const [matterDetailsOpen, setMatterDetailsOpen] = useState(false);
  const [invoiceBuilderOpen, setInvoiceBuilderOpen] = useState(false);
  const [printMode, setPrintMode] = useState<'none' | 'invoice' | 'entries'>('none');
  const [printMenuOpen, setPrintMenuOpen] = useState(false);
  const printMenuRef = useRef<HTMLDivElement | null>(null);
  const initialDateRef = useRef<string>(getTodayISODate());
  const entryLockRef = useRef(false);
  const editLockRef = useRef(false);
  const matterLockRef = useRef(false);
  const retainerLockRef = useRef(false);
  const invoiceLockRef = useRef(false);
  const duplicateInvoiceLockRef = useRef(false);
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<BillingEntry | null>(null);
  const [deletingEntry, setDeletingEntry] = useState(false);
  const [pendingDiscardConfirm, setPendingDiscardConfirm] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    action: () => void;
  } | null>(null);

  useEffect(() => {
    if (!printMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        printMenuRef.current &&
        e.target instanceof Node &&
        !printMenuRef.current.contains(e.target)
      ) {
        setPrintMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPrintMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [printMenuOpen]);

  useEffect(() => {
    if (printMode === 'none') {
      document.documentElement.removeAttribute('data-print-mode');
      return;
    }
    document.documentElement.setAttribute('data-print-mode', printMode);
    const handleAfterPrint = () => {
      setPrintMode('none');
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
  }, [printMode]);

  const triggerPrint = (mode: 'invoice' | 'entries') => {
    setPrintMenuOpen(false);
    document.documentElement.setAttribute('data-print-mode', mode);
    setPrintMode(mode);
  };

  // Matter & Retainer metadata state
  const [selectedClientId, setSelectedClientId] = useState<string>(
    file.clientId ? String(file.clientId) : ''
  );
  const [clientName, setClientName] = useState(file.clientName ?? '');
  const [clientAddress, setClientAddress] = useState(file.clientAddress ?? '');
  const [clientEmail, setClientEmail] = useState(file.clientEmail ?? '');
  const [clientPhone, setClientPhone] = useState(file.clientPhone ?? '');
  const [courtRef, setCourtRef] = useState(file.courtReference ?? '');
  const [opposingParty, setOpposingParty] = useState(file.opposingParty ?? '');
  const [agreedRate, setAgreedRate] = useState(String(file.fixedUnitRate));
  const [feeArrangement, setFeeArrangement] = useState(
    file.feeArrangement || FEE_ARRANGEMENT_OPTIONS[0]
  );
  const [paymentTerms, setPaymentTerms] = useState(file.paymentTerms || 'Net 14');
  const [gstApplicable, setGstApplicable] = useState(file.gstApplicable ?? true);
  const [retainerDepositInput, setRetainerDepositInput] = useState('');
  const [matterStatusMsg, setMatterStatusMsg] = useState<string | null>(null);
  const [savingMatter, setSavingMatter] = useState(false);

  useEffect(() => {
    setSelectedClientId(file.clientId ? String(file.clientId) : '');
    setClientName(file.clientName ?? '');
    setClientAddress(file.clientAddress ?? '');
    setClientEmail(file.clientEmail ?? '');
    setClientPhone(file.clientPhone ?? '');
    setCourtRef(file.courtReference ?? '');
    setOpposingParty(file.opposingParty ?? '');
    setAgreedRate(String(file.fixedUnitRate));
    setFeeArrangement(file.feeArrangement || FEE_ARRANGEMENT_OPTIONS[0]);
    setPaymentTerms(file.paymentTerms || 'Net 14');
    setGstApplicable(file.gstApplicable ?? true);
  }, [file]);

  useEffect(() => {
    if (!shortcutCommand) return;
    if (shortcutCommand.type === 'timesheet') {
      setActiveOption('timesheet');
      setFormError(null);
      window.setTimeout(() => {
        document.getElementById('add-entry-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        document.getElementById('ts-description')?.focus();
      }, 30);
    } else if (shortcutCommand.type === 'disbursement') {
      setActiveOption('disbursement');
      setFormError(null);
      window.setTimeout(() => {
        document.getElementById('add-entry-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        document.getElementById('disp-description')?.focus();
      }, 30);
    } else if (shortcutCommand.type === 'banking') {
      setMatterDetailsOpen(true);
      window.setTimeout(() => {
        document.getElementById('retainer-deposit-input')?.focus();
      }, 40);
    } else if (shortcutCommand.type === 'bill-generation' || shortcutCommand.type === 'bills') {
      setInvoiceBuilderOpen(true);
      window.setTimeout(() => {
        document.getElementById('invoice-builder-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  }, [shortcutCommand]);

  useEffect(() => {
    setTsRate((file.fixedUnitRate * 10).toFixed(2));
    setDispRatesByType(createDefaultDisbursementRates(file.fixedUnitRate));
  }, [file.id, file.fixedUnitRate]);

  // Option A: Time Sheet Entry form state
  const [tsDate, setTsDate] = useState(getTodayISODate);
  const [tsUnits, setTsUnits] = useState('1');
  const [tsRate, setTsRate] = useState(() => (file.fixedUnitRate * 10).toFixed(2));
  const [tsFlatFee, setTsFlatFee] = useState(false);
  const [tsFlatAmount, setTsFlatAmount] = useState('');
  const [tsDescription, setTsDescription] = useState('');

  // Time Sheet Entries section bulk rate edit state
  const [tsSectionRate, setTsSectionRate] = useState(() => file.fixedUnitRate.toFixed(2));
  const [savingSectionRate, setSavingSectionRate] = useState(false);
  const [sectionRateError, setSectionRateError] = useState<string | null>(null);
  const isEditingSectionRateRef = useRef(false);
  const sectionRateTimerRef = useRef<number | null>(null);
  const sectionRateSeqRef = useRef(0);
  const latestPendingRateRef = useRef<number | null>(null);
  const latestFileRef = useRef(file);
  latestFileRef.current = file;

  useEffect(() => {
    setTsSectionRate(file.fixedUnitRate.toFixed(2));
    setSectionRateError(null);
    latestPendingRateRef.current = null;
    if (sectionRateTimerRef.current !== null) {
      window.clearTimeout(sectionRateTimerRef.current);
      sectionRateTimerRef.current = null;
    }
  }, [file.id]);

  useEffect(() => {
    if (!isEditingSectionRateRef.current && latestPendingRateRef.current === null) {
      setTsSectionRate(file.fixedUnitRate.toFixed(2));
    }
  }, [file.fixedUnitRate]);

  useEffect(() => {
    return () => {
      if (sectionRateTimerRef.current !== null) {
        window.clearTimeout(sectionRateTimerRef.current);
        sectionRateTimerRef.current = null;
      }
      if (latestPendingRateRef.current !== null) {
        const pendingRate = latestPendingRateRef.current;
        const targetFileId = latestFileRef.current.id;
        latestPendingRateRef.current = null;
        void updateBillingFile(targetFileId, {
          fixedUnitRate: pendingRate,
          recalculateTimeSheetEntries: true,
        }).catch(() => undefined);
      }
    };
  }, []);

  // Option B: Disbursement Entry form state
  const [dispDate, setDispDate] = useState(getTodayISODate);
  const [dispUnits, setDispUnits] = useState('1');
  const [dispRatesByType, setDispRatesByType] = useState<Record<DisbursementType, string>>(() =>
    createDefaultDisbursementRates(file.fixedUnitRate)
  );
  const [dispFlatFee, setDispFlatFee] = useState(false);
  const [dispFlatAmount, setDispFlatAmount] = useState('');
  const [dispType, setDispType] = useState<DisbursementType>('Colour Printing');
  const [dispPrintingChoice, setDispPrintingChoice] =
    useState<PrintingSubOption>('Black & White Printing');
  const [dispEmailPrinted, setDispEmailPrinted] = useState(false);
  const [dispScannedPrinted, setDispScannedPrinted] = useState(true);
  const [dispDescription, setDispDescription] = useState('Colour Printing');
  const [dispReceiptRef, setDispReceiptRef] = useState('');
  const dispRateInputRef = useRef<HTMLInputElement | null>(null);

  // Edit entry state
  const [editingEntry, setEditingEntry] = useState<BillingEntry | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editUnits, setEditUnits] = useState('');
  const [editRate, setEditRate] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editReceiptRef, setEditReceiptRef] = useState('');
  const [editDispType, setEditDispType] = useState<DisbursementType>('Other');
  const [editPrintingChoice, setEditPrintingChoice] =
    useState<PrintingSubOption>('Black & White Printing');
  const [editEmailPrinted, setEditEmailPrinted] = useState(false);
  const [editScannedPrinted, setEditScannedPrinted] = useState(true);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Invoice builder state
  const [invoiceDiscount, setInvoiceDiscount] = useState('0');
  const [invoiceGstOn, setInvoiceGstOn] = useState(file.gstApplicable ?? true);
  const [invoiceNotes, setInvoiceNotes] = useState('');
  const [invoiceBusy, setInvoiceBusy] = useState(false);
  const [invoiceMessage, setInvoiceMessage] = useState<string | null>(null);

  const phraseSourceFiles = allFiles && allFiles.length > 0 ? allFiles : [file];
  const tsPhraseIndex = useMemo(
    () => buildDescriptionPhraseIndex(phraseSourceFiles, 'timesheet'),
    [phraseSourceFiles]
  );
  const dispPhraseIndex = useMemo(
    () => buildDescriptionPhraseIndex(phraseSourceFiles, 'disbursement'),
    [phraseSourceFiles]
  );

  const effectiveTsSortOrder = timeSheetSortOrder ?? localTsSortOrder;
  const setEffectiveTsSortOrder = onTimeSheetSortOrderChange ?? setLocalTsSortOrder;
  const effectiveDispSortOrder = disbursementSortOrder ?? localDispSortOrder;
  const setEffectiveDispSortOrder = onDisbursementSortOrderChange ?? setLocalDispSortOrder;

  const {
    timeSheetEntries,
    disbursementEntries,
    timeSheetTotal,
    disbursementTotal,
  } = splitEntriesChronologically(file.entries, {
    timeSheetOrder: effectiveTsSortOrder,
    disbursementOrder: effectiveDispSortOrder,
  });
  const fileTotal = calculateFileTotal(file.entries);
  const parsedTsUnits = parseNonNegativeNumberInput(tsUnits) ?? 0;
  const parsedTsRate = tsRate.trim() === '' ? 0 : (parseNonNegativeNumberInput(tsRate) ?? 0);
  const parsedTsFlat = parseNonNegativeNumberInput(tsFlatAmount) ?? 0;
  const tsAutoAmount = tsFlatFee
    ? roundMoney(parsedTsFlat)
    : calculateSixMinuteRateAmount(parsedTsUnits, parsedTsRate);
  const activeDispRateStr = dispRatesByType[dispType] ?? '0';
  const safeDispRate = parseRateInput(activeDispRateStr);
  const parsedDispUnits = parseNonNegativeNumberInput(dispUnits) ?? 0;
  const parsedDispFlat = parseNonNegativeNumberInput(dispFlatAmount) ?? 0;
  const dispAutoAmount = dispFlatFee
    ? roundMoney(parsedDispFlat)
    : calculateRateAmount(parsedDispUnits, safeDispRate);
  const parsedEditUnits = parseNonNegativeNumberInput(editUnits) ?? 0;
  const parsedEditRate = parseNonNegativeNumberInput(editRate) ?? 0;
  const editAutoAmount = calculateRateAmount(parsedEditUnits, parsedEditRate);

  // Unbilled items for the Matter's separate Invoice Builder tables
  const unbilledAll = getUnbilledEntries(file.entries);
  const unbilledFees = unbilledAll.filter((e) => e.entryType === 'timesheet');
  const unbilledDisbursements = unbilledAll.filter((e) => e.entryType === 'disbursement');
  const unbilledFeesSubtotal = calculateFileTotal(unbilledFees);
  const unbilledDisbSubtotal = calculateFileTotal(unbilledDisbursements);
  const parsedInvoiceDiscount =
    invoiceDiscount.trim() === '' ? 0 : parseNonNegativeNumberInput(invoiceDiscount);
  const invoiceDiscountInvalid =
    parsedInvoiceDiscount === null || parsedInvoiceDiscount > unbilledFeesSubtotal;
  const liveBreakdown = calculateInvoiceBreakdown({
    professionalFeesSubtotal: unbilledFeesSubtotal,
    disbursementsSubtotal: unbilledDisbSubtotal,
    discountAmount: parsedInvoiceDiscount ?? 0,
    gstApplicable: invoiceGstOn,
    gstRate: file.gstRate ?? 0.1,
    retainerBalance: file.retainerBalance ?? 0,
  });

  const defaultTsRateStr = (file.fixedUnitRate * 10).toFixed(2);
  const defaultDispRateStr = file.fixedUnitRate.toFixed(2);
  const isTsDirty =
    activeOption === 'timesheet' &&
    (tsDescription.trim() !== '' ||
      tsFlatFee ||
      tsFlatAmount.trim() !== '' ||
      tsUnits !== '1' ||
      tsRate !== defaultTsRateStr ||
      tsDate !== initialDateRef.current);
  const isDispDirty =
    activeOption === 'disbursement' &&
    ((dispDescription.trim() !== '' &&
      dispDescription.trim() !== dispType &&
      dispDescription.trim() !== 'Black & White Printing' &&
      dispDescription.trim() !== 'Colored Printing' &&
      dispDescription.trim() !== SCANNED_SUB_OPTION) ||
      dispReceiptRef.trim() !== '' ||
      dispFlatFee ||
      dispFlatAmount.trim() !== '' ||
      dispUnits !== '1' ||
      dispDate !== initialDateRef.current ||
      activeDispRateStr !== defaultDispRateStr);
  const isEditDirty =
    editingEntry !== null &&
    (editDate !== editingEntry.date ||
      editUnits !== String(editingEntry.units) ||
      editDescription !== editingEntry.description ||
      editReceiptRef !== (editingEntry.receiptRef ?? '') ||
      editRate !==
        deriveUnitRateFromEntry(editingEntry.amount, editingEntry.units, file.fixedUnitRate).toFixed(2));
  const isMatterDirty =
    matterDetailsOpen &&
    (clientName !== (file.clientName ?? '') ||
      clientAddress !== (file.clientAddress ?? '') ||
      clientEmail !== (file.clientEmail ?? '') ||
      clientPhone !== (file.clientPhone ?? '') ||
      courtRef !== (file.courtReference ?? '') ||
      opposingParty !== (file.opposingParty ?? '') ||
      agreedRate !== String(file.fixedUnitRate) ||
      feeArrangement !== (file.feeArrangement || FEE_ARRANGEMENT_OPTIONS[0]) ||
      paymentTerms !== (file.paymentTerms || 'Net 14') ||
      gstApplicable !== (file.gstApplicable ?? true) ||
      retainerDepositInput.trim() !== '');
  const hasUnsavedChanges = isTsDirty || isDispDirty || isEditDirty || isMatterDirty;

  useEffect(() => {
    onDirtyChange?.(hasUnsavedChanges);
  }, [hasUnsavedChanges, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  const confirmDiscardIfDirty = (
    dirty: boolean,
    title: string,
    message: string,
    confirmLabel: string,
    action: () => void
  ) => {
    if (dirty) {
      setPendingDiscardConfirm({ title, message, confirmLabel, action });
      return;
    }
    action();
  };

  const currentDisbursementSubOption = (): string | null => {
    if (dispType === 'Printing') return dispPrintingChoice;
    if (dispType === 'Email') return dispEmailPrinted ? EMAIL_SUB_OPTION : null;
    if (dispType === 'Scanned') return dispScannedPrinted ? SCANNED_SUB_OPTION : null;
    return null;
  };

  const handleSelectClientProfile = (clientIdStr: string) => {
    setSelectedClientId(clientIdStr);
    const chosen = clients.find((c) => String(c.id) === clientIdStr);
    if (!chosen) return;
    setClientName(chosen.name);
    setClientAddress(chosen.billingAddress);
    setClientEmail(chosen.email);
    setClientPhone(chosen.phone);
    setAgreedRate(String(chosen.defaultHourlyRate));
    setFeeArrangement(chosen.feeArrangement);
    setPaymentTerms(chosen.paymentTerms);
    setGstApplicable(chosen.gstApplicable);
    setInvoiceGstOn(chosen.gstApplicable);
  };

  const handleSaveMatterDetails = async (e: FormEvent) => {
    e.preventDefault();
    if (matterLockRef.current) return;
    setMatterStatusMsg(null);
    const parsedRate = parseNonNegativeNumberInput(agreedRate);
    if (parsedRate === null) {
      setMatterStatusMsg('Agreed Rate must be a valid non-negative number.');
      return;
    }
    matterLockRef.current = true;
    setSavingMatter(true);
    try {
      const updated = await updateBillingFile(file.id, {
        fixedUnitRate: roundMoney(parsedRate),
        clientId: selectedClientId ? Number(selectedClientId) : null,
        clientName: clientName.trim(),
        clientAddress: clientAddress.trim(),
        clientEmail: clientEmail.trim(),
        clientPhone: clientPhone.trim(),
        courtReference: courtRef.trim(),
        opposingParty: opposingParty.trim(),
        feeArrangement,
        paymentTerms,
        gstApplicable,
      });
      onFileUpdated(updated);
      setMatterStatusMsg('Matter & invoice header details saved.');
    } catch (err) {
      setMatterStatusMsg(err instanceof Error ? err.message : 'Unable to save Matter details.');
    } finally {
      matterLockRef.current = false;
      setSavingMatter(false);
    }
  };

  const persistSectionRate = async (targetRate: number) => {
    const roundedRate = roundMoney(targetRate);
    const seq = ++sectionRateSeqRef.current;
    const targetFileId = latestFileRef.current.id;
    setSavingSectionRate(true);
    setSectionRateError(null);
    try {
      const updated = await updateBillingFile(targetFileId, {
        fixedUnitRate: roundedRate,
        recalculateTimeSheetEntries: true,
      });
      if (seq === sectionRateSeqRef.current && latestFileRef.current.id === targetFileId) {
        latestPendingRateRef.current = null;
        onFileUpdated(updated);
      }
    } catch (err) {
      if (seq === sectionRateSeqRef.current) {
        setSectionRateError(
          err instanceof Error ? err.message : 'Unable to save recalculated timesheet rate.'
        );
      }
    } finally {
      if (seq === sectionRateSeqRef.current) {
        setSavingSectionRate(false);
      }
    }
  };

  const handleSectionRateChange = (rawValue: string) => {
    setTsSectionRate(rawValue);
    setSectionRateError(null);
    const parsed = parseNonNegativeNumberInput(rawValue);
    if (parsed === null) {
      if (sectionRateTimerRef.current !== null) {
        window.clearTimeout(sectionRateTimerRef.current);
        sectionRateTimerRef.current = null;
      }
      latestPendingRateRef.current = null;
      if (rawValue.trim() !== '') {
        setSectionRateError('Rate must be a valid non-negative number.');
      }
      return;
    }

    const roundedRate = roundMoney(parsed);
    latestPendingRateRef.current = roundedRate;
    const recalculatedEntries = recalculateTimeSheetEntriesByRate(file.entries, roundedRate);
    onFileUpdated({
      ...file,
      fixedUnitRate: roundedRate,
      entries: recalculatedEntries,
    });

    if (sectionRateTimerRef.current !== null) {
      window.clearTimeout(sectionRateTimerRef.current);
    }
    sectionRateTimerRef.current = window.setTimeout(() => {
      sectionRateTimerRef.current = null;
      if (latestPendingRateRef.current !== null) {
        void persistSectionRate(latestPendingRateRef.current);
      }
    }, 300);
  };

  const flushSectionRateSave = () => {
    isEditingSectionRateRef.current = false;
    if (sectionRateTimerRef.current !== null) {
      window.clearTimeout(sectionRateTimerRef.current);
      sectionRateTimerRef.current = null;
    }
    const parsed = parseNonNegativeNumberInput(tsSectionRate);
    if (parsed === null) {
      setTsSectionRate(file.fixedUnitRate.toFixed(2));
      setSectionRateError(null);
      latestPendingRateRef.current = null;
      return;
    }
    const roundedRate = roundMoney(parsed);
    setTsSectionRate(roundedRate.toFixed(2));
    if (latestPendingRateRef.current !== null) {
      void persistSectionRate(roundedRate);
    }
  };

  const handleRetainerDeposit = async () => {
    if (retainerLockRef.current) return;
    setMatterStatusMsg(null);
    const deposit = parseNonNegativeNumberInput(retainerDepositInput);
    if (deposit === null || deposit <= 0) {
      setMatterStatusMsg('Enter a retainer deposit amount greater than zero.');
      return;
    }
    retainerLockRef.current = true;
    setSavingMatter(true);
    try {
      const updated = await addRetainerDeposit(file.id, roundMoney(deposit));
      onFileUpdated(updated);
      setRetainerDepositInput('');
      setMatterStatusMsg(`Added ${formatPGK(deposit)} to Retainer Trust Balance.`);
    } catch (err) {
      setMatterStatusMsg(err instanceof Error ? err.message : 'Unable to add retainer deposit.');
    } finally {
      retainerLockRef.current = false;
      setSavingMatter(false);
    }
  };

  const handleDispTypeChange = (nextType: DisbursementType) => {
    setDispType(nextType);
    if (nextType === 'Printing') {
      const choice: PrintingSubOption = 'Black & White Printing';
      setDispPrintingChoice(choice);
      setDispDescription((prev) => applyDisbursementSubOption(prev, choice));
    } else if (nextType === 'Email') {
      setDispEmailPrinted(false);
      setDispDescription((prev) => applyDisbursementSubOption(prev, null));
    } else if (nextType === 'Scanned') {
      setDispScannedPrinted(true);
      setDispDescription((prev) => applyDisbursementSubOption(prev, SCANNED_SUB_OPTION));
    } else {
      setDispDescription((prev) => {
        const cleaned = prev.trim();
        if (
          !cleaned ||
          cleaned === 'Black & White Printing' ||
          cleaned === 'Colored Printing' ||
          cleaned === SCANNED_SUB_OPTION ||
          DISBURSEMENT_TYPES.includes(cleaned as DisbursementType)
        ) {
          return nextType;
        }
        return cleaned;
      });
      if (isColourDisbursementType(nextType) && !dispFlatFee) {
        window.requestAnimationFrame(() => {
          dispRateInputRef.current?.focus();
        });
      }
    }
  };

  const handlePrintingChoiceChange = (choice: PrintingSubOption) => {
    setDispPrintingChoice(choice);
    setDispDescription((prev) => applyDisbursementSubOption(prev, choice));
  };

  const handleEmailPrintedToggle = (checked: boolean) => {
    setDispEmailPrinted(checked);
    setDispDescription((prev) =>
      applyDisbursementSubOption(prev, checked ? EMAIL_SUB_OPTION : null)
    );
  };

  const handleScannedToggle = (checked: boolean) => {
    setDispScannedPrinted(checked);
    setDispDescription((prev) =>
      applyDisbursementSubOption(prev, checked ? SCANNED_SUB_OPTION : null)
    );
  };

  const handleAddTimeSheet = async (e: FormEvent) => {
    e.preventDefault();
    if (entryLockRef.current) return;
    setFormError(null);

    const validated = validateBillingEntryInputs({
      date: tsDate,
      unitsRaw: tsUnits,
      rateRaw: tsRate,
      description: tsDescription,
      isFlatFee: tsFlatFee,
      flatAmountRaw: tsFlatAmount,
    });
    if ('error' in validated) {
      setFormError(validated.error);
      return;
    }

    const amount =
      validated.flatAmount !== null
        ? validated.flatAmount
        : calculateSixMinuteRateAmount(validated.units, validated.rate);

    entryLockRef.current = true;
    setSubmitting(true);
    try {
      const created = await createBillingEntry(file.id, {
        entryType: 'timesheet',
        date: tsDate,
        units: validated.units,
        description: validated.description,
        amount,
        unitRate: tsFlatFee ? undefined : validated.rate * 0.1,
        isFlatFee: tsFlatFee,
        billingStatus: 'unbilled',
        sourceApp: 'web',
      });
      onEntryAdded(file.id, created);
      setTsDate(initialDateRef.current);
      setTsUnits('1');
      setTsRate((file.fixedUnitRate * 10).toFixed(2));
      setTsFlatFee(false);
      setTsFlatAmount('');
      setTsDescription('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add time sheet entry.');
    } finally {
      entryLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleAddDisbursement = async (e: FormEvent) => {
    e.preventDefault();
    if (entryLockRef.current) return;
    setFormError(null);

    const validated = validateBillingEntryInputs({
      date: dispDate,
      unitsRaw: dispUnits,
      rateRaw: activeDispRateStr,
      description: dispDescription,
      isFlatFee: dispFlatFee,
      flatAmountRaw: dispFlatAmount,
    });
    if ('error' in validated) {
      setFormError(validated.error);
      return;
    }

    const calculatedAmount =
      validated.flatAmount !== null
        ? validated.flatAmount
        : calculateRateAmount(validated.units, validated.rate);

    entryLockRef.current = true;
    setSubmitting(true);
    try {
      const created = await createBillingEntry(file.id, {
        entryType: 'disbursement',
        date: dispDate,
        units: validated.units,
        disbursementType: dispType,
        disbursementSubOption: currentDisbursementSubOption(),
        description: validated.description,
        amount: calculatedAmount,
        unitRate: dispFlatFee ? undefined : validated.rate,
        isFlatFee: dispFlatFee,
        receiptRef: dispReceiptRef.trim(),
        billingStatus: 'unbilled',
        sourceApp: 'web',
      });
      onEntryAdded(file.id, created);
      setDispDate(initialDateRef.current);
      setDispUnits('1');
      setDispFlatFee(false);
      setDispFlatAmount('');
      setDispType('Colour Printing');
      setDispRatesByType(createDefaultDisbursementRates(file.fixedUnitRate));
      setDispPrintingChoice('Black & White Printing');
      setDispEmailPrinted(false);
      setDispScannedPrinted(true);
      setDispDescription('Colour Printing');
      setDispReceiptRef('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add disbursement entry.');
    } finally {
      entryLockRef.current = false;
      setSubmitting(false);
    }
  };

  const startEditing = (entry: BillingEntry) => {
    confirmDiscardIfDirty(
      isEditDirty,
      'Discard Unsaved Entry Edits',
      'You have unsaved changes in the entry currently being edited. Switch to another entry and discard those edits?',
      'Discard Edits',
      () => {
        setEditingEntry(entry);
        setEditError(null);
        setEditDate(entry.date);
        setEditUnits(String(entry.units));
        setEditRate(deriveUnitRateFromEntry(entry.amount, entry.units, file.fixedUnitRate).toFixed(2));
        setEditDescription(entry.description);
        setEditReceiptRef(entry.receiptRef ?? '');
        if (entry.entryType === 'disbursement') {
          const type = entry.disbursementType ?? 'Other';
          setEditDispType(type);
          if (type === 'Printing') {
            const sub =
              entry.disbursementSubOption === 'Colored Printing'
                ? 'Colored Printing'
                : 'Black & White Printing';
            setEditPrintingChoice(sub);
            setEditEmailPrinted(false);
            setEditScannedPrinted(false);
          } else if (type === 'Email') {
            setEditEmailPrinted(entry.disbursementSubOption === EMAIL_SUB_OPTION);
            setEditScannedPrinted(false);
          } else if (type === 'Scanned') {
            setEditScannedPrinted(entry.disbursementSubOption === SCANNED_SUB_OPTION);
            setEditEmailPrinted(false);
          } else {
            setEditEmailPrinted(false);
            setEditScannedPrinted(false);
          }
        }
      }
    );
  };

  const handleEditDispTypeChange = (nextType: DisbursementType) => {
    setEditDispType(nextType);
    const defaultSub = getDefaultSubOptionForType(nextType);
    if (nextType === 'Printing') {
      setEditPrintingChoice('Black & White Printing');
      setEditEmailPrinted(false);
      setEditScannedPrinted(false);
    } else if (nextType === 'Email') {
      setEditEmailPrinted(false);
      setEditScannedPrinted(false);
    } else if (nextType === 'Scanned') {
      setEditScannedPrinted(true);
      setEditEmailPrinted(false);
    } else {
      setEditEmailPrinted(false);
      setEditScannedPrinted(false);
    }
    setEditDescription((prev) => applyDisbursementSubOption(prev, defaultSub));
  };

  const handleEditSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingEntry || editLockRef.current) return;
    setEditError(null);

    const validated = validateBillingEntryInputs({
      date: editDate,
      unitsRaw: editUnits,
      rateRaw: editRate,
      description: editDescription,
    });
    if ('error' in validated) {
      setEditError(validated.error);
      return;
    }

    const amount = calculateRateAmount(validated.units, validated.rate);
    let subOption: string | null = null;
    if (editingEntry.entryType === 'disbursement') {
      if (editDispType === 'Printing') subOption = editPrintingChoice;
      else if (editDispType === 'Email') subOption = editEmailPrinted ? EMAIL_SUB_OPTION : null;
      else if (editDispType === 'Scanned') subOption = editScannedPrinted ? SCANNED_SUB_OPTION : null;
    }

    editLockRef.current = true;
    setSavingEdit(true);
    try {
      const updated = await updateBillingEntry(editingEntry.id, {
        entryType: editingEntry.entryType,
        date: editDate,
        units: validated.units,
        disbursementType: editingEntry.entryType === 'disbursement' ? editDispType : null,
        disbursementSubOption: subOption,
        description: validated.description,
        amount,
        unitRate: validated.rate,
        isFlatFee:
          editingEntry.entryType === 'timesheet'
            ? validated.units === 0 && amount > 0
            : editingEntry.isFlatFee,
        receiptRef: editingEntry.entryType === 'disbursement' ? editReceiptRef.trim() : '',
      });
      onEntryUpdated(file.id, updated);
      setEditingEntry(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to save entry.');
    } finally {
      editLockRef.current = false;
      setSavingEdit(false);
    }
  };

  const confirmDeleteEntry = async () => {
    if (!pendingDeleteEntry || deletingEntry) return;
    const entryId = pendingDeleteEntry.id;
    setDeletingEntry(true);
    try {
      await deleteBillingEntry(entryId);
      if (editingEntry?.id === entryId) {
        setEditingEntry(null);
      }
      onEntryDeleted(file.id, entryId);
      setPendingDeleteEntry(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to delete entry.');
      setPendingDeleteEntry(null);
    } finally {
      setDeletingEntry(false);
    }
  };

  const handleGenerateInvoice = async () => {
    if (invoiceLockRef.current) return;
    setInvoiceMessage(null);
    if (unbilledAll.length === 0) {
      setInvoiceMessage('No unbilled entries available on this Matter.');
      return;
    }
    const parsedDiscount =
      invoiceDiscount.trim() === '' ? 0 : parseNonNegativeNumberInput(invoiceDiscount);
    if (parsedDiscount === null) {
      setInvoiceMessage('Discount must be a valid non-negative number.');
      return;
    }
    if (parsedDiscount > unbilledFeesSubtotal) {
      setInvoiceMessage(
        `Discount (${formatPGK(parsedDiscount)}) cannot exceed unbilled professional fees (${formatPGK(unbilledFeesSubtotal)}).`
      );
      return;
    }
    invoiceLockRef.current = true;
    setInvoiceBusy(true);
    try {
      const res = await generateInvoiceForMatter(file.id, {
        entryIds: unbilledAll.map((e) => e.id),
        discountAmount: roundMoney(parsedDiscount),
        gstApplicable: invoiceGstOn,
        gstRate: file.gstRate ?? 0.1,
        issueDate: getTodayISODate(),
        paymentTerms,
        notes: invoiceNotes.trim(),
        status: 'draft',
      });
      onFilesReplaced(res.files);
      onInvoicesChange((prev) => [res.invoice, ...prev]);
      setInvoiceDiscount('0');
      setInvoiceNotes('');
      setInvoiceMessage(
        `Generated ${res.invoice.invoiceNumber} — Less Retainer Applied: ${formatPGK(res.invoice.retainerApplied)} — Balance Due: ${formatPGK(res.invoice.balanceDue)} (Remaining Retainer in Trust: ${formatPGK(res.invoice.remainingRetainer)}).`
      );
    } catch (err) {
      setInvoiceMessage(err instanceof Error ? err.message : 'Unable to generate invoice.');
    } finally {
      invoiceLockRef.current = false;
      setInvoiceBusy(false);
    }
  };

  const handleDuplicateLastInvoice = async () => {
    if (duplicateInvoiceLockRef.current) return;
    setInvoiceMessage(null);
    const lastInv = invoices[0];
    if (!lastInv) {
      setInvoiceMessage('No previous invoice on this Matter to duplicate.');
      return;
    }
    duplicateInvoiceLockRef.current = true;
    setInvoiceBusy(true);
    try {
      const res = await duplicateInvoice(lastInv.id);
      onFilesReplaced(res.files);
      onInvoicesChange((prev) => [res.invoice, ...prev]);
      setInvoiceMessage(
        `Duplicated ${lastInv.invoiceNumber} as ${res.invoice.invoiceNumber} (${formatPGK(res.invoice.invoiceTotal)}).`
      );
    } catch (err) {
      setInvoiceMessage(err instanceof Error ? err.message : 'Unable to duplicate invoice.');
    } finally {
      duplicateInvoiceLockRef.current = false;
      setInvoiceBusy(false);
    }
  };

  const latestInvoice = invoices[0] ?? null;
  const printInvoiceFees = unbilledAll.length > 0 ? unbilledFees : timeSheetEntries;
  const printInvoiceDisbursements =
    unbilledAll.length > 0 ? unbilledDisbursements : disbursementEntries;
  const printInvoiceBreakdown =
    unbilledAll.length > 0
      ? liveBreakdown
      : latestInvoice
        ? {
            professionalFeesSubtotal: latestInvoice.professionalFeesSubtotal,
            discountAmount: latestInvoice.discountAmount,
            gstAmount: latestInvoice.gstAmount,
            disbursementsSubtotal: latestInvoice.disbursementsSubtotal,
            invoiceTotal: latestInvoice.invoiceTotal,
            retainerApplied: latestInvoice.retainerApplied,
            balanceDue: latestInvoice.balanceDue,
            remainingRetainer: latestInvoice.remainingRetainer,
          }
        : liveBreakdown;
  const printInvoiceNumber =
    unbilledAll.length === 0 && latestInvoice ? latestInvoice.invoiceNumber : 'DRAFT';
  const printInvoiceDate =
    unbilledAll.length === 0 && latestInvoice ? latestInvoice.issueDate : getTodayISODate();
  const printInvoiceDueDate =
    unbilledAll.length === 0 && latestInvoice
      ? latestInvoice.dueDate
      : calculateDueDateFromTerms(getTodayISODate(), paymentTerms);
  const printInvoiceNotes =
    unbilledAll.length === 0 && latestInvoice ? latestInvoice.notes : invoiceNotes.trim();
  const printInvoiceGstApplicable =
    unbilledAll.length === 0 && latestInvoice ? latestInvoice.gstAmount > 0 : invoiceGstOn;

  return (
    <>
    <div className="w-full flex-1 flex flex-col space-y-6 fade-view no-print">
      {/* File / Matter Header */}
      <div className="relative z-20 focus-within:z-40 border border-border bg-surface p-5 sm:p-6 cursor-card">
        <div className="relative z-30 flex flex-wrap items-center justify-between gap-4 mb-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                confirmDiscardIfDirty(
                  hasUnsavedChanges,
                  'Unsaved Changes',
                  'You have unsaved changes in this billing file. Leave and discard those unsaved edits?',
                  'Discard & Go Back',
                  () => {
                    onDirtyChange?.(false);
                    onBack();
                  }
                )
              }
              className="border border-border bg-surface text-ink px-3 py-1.5 text-sm font-medium cursor-pointer hover:bg-row-alt"
            >
              Back to Billing Files
            </button>
            <button
              type="button"
              onClick={() => downloadBillingFilesPdf([file], file.title, accountName)}
              aria-label={`Download PDF for ${file.title}`}
              className="border border-border bg-surface text-ink px-3 py-1.5 text-sm font-medium cursor-pointer hover:bg-row-alt"
            >
              Download PDF
            </button>
            <div ref={printMenuRef} className="relative inline-block">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={printMenuOpen}
                onClick={() => setPrintMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 border border-border bg-surface text-ink px-3 py-1.5 text-sm font-medium cursor-pointer hover:bg-row-alt"
              >
                <span>Print</span>
                <ChevronDown
                  aria-hidden="true"
                  className={`w-4 h-4 text-muted ${printMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {printMenuOpen && (
                <div
                  role="menu"
                  aria-label="Print options"
                  className="absolute left-0 top-full mt-1.5 z-50 min-w-52 border border-border solid-dropdown-surface shadow-[0_8px_22px_-2px_rgba(0,0,0,0.18)] py-1 flex flex-col"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => triggerPrint('invoice')}
                    className="w-full text-left px-3.5 py-2 text-sm font-medium text-ink cursor-pointer hover:bg-row-alt"
                  >
                    Print Billing Invoice
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => triggerPrint('entries')}
                    className="w-full text-left px-3.5 py-2 text-sm font-medium text-ink cursor-pointer hover:bg-row-alt"
                  >
                    Print Entries Only
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              aria-expanded={matterDetailsOpen}
              onClick={() => setMatterDetailsOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 border border-border bg-input text-ink px-3 py-1.5 text-sm font-medium cursor-pointer hover:bg-row-alt"
            >
              <span>Matter & Retainer Details</span>
              <ChevronDown
                aria-hidden="true"
                className={`w-4 h-4 text-muted ${matterDetailsOpen ? 'rotate-180' : ''}`}
              />
            </button>
          </div>
          <div className="flex flex-wrap gap-4 text-sm font-medium text-muted">
            <div>
              Fixed Unit Rate:{' '}
              <span className="font-bold text-ink tabular-nums">{formatPGK(file.fixedUnitRate)}</span>
            </div>
            <div data-testid="matter-retainer-balance">
              Retainer Balance:{' '}
              <span className="font-bold text-ink tabular-nums">
                {formatPGK(file.retainerBalance ?? 0)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-4 pt-3 border-t border-border">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-ink">{file.title}</h2>
            {(file.courtReference || file.clientName || file.opposingParty) && (
              <p className="text-xs sm:text-sm text-muted mt-1">
                {[
                  file.clientName ? `Client: ${file.clientName}` : '',
                  file.courtReference ? `Court Ref: ${file.courtReference}` : '',
                  file.opposingParty ? `Opposing: ${file.opposingParty}` : '',
                  file.clientAddress ? `Address: ${file.clientAddress}` : '',
                ]
                  .filter(Boolean)
                  .join(' | ')}
              </p>
            )}
          </div>
          <div className="text-base sm:text-lg font-bold text-ink tabular-nums" data-testid="file-total">
            <span className="text-muted font-medium">File Total:</span> {formatPGK(fileTotal)}
          </div>
        </div>

        {matterDetailsOpen && (
          <form onSubmit={handleSaveMatterDetails} className="mt-4 p-4 border border-border solid-dropdown-surface space-y-4">
            {matterStatusMsg && (
              <div role="status" className="border border-border bg-row-alt px-3 py-2 text-xs text-ink">
                {matterStatusMsg}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label htmlFor="matter-client-select" className="block text-xs font-medium text-muted mb-1">
                  Link Saved Client Profile (Auto-fills defaults)
                </label>
                <select
                  id="matter-client-select"
                  value={selectedClientId}
                  onChange={(e) => handleSelectClientProfile(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                >
                  <option value="">Custom / Unlinked Client</option>
                  {clients.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} ({c.paymentTerms}, {formatPGK(c.defaultHourlyRate)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="matter-court-ref" className="block text-xs font-medium text-muted mb-1">
                  Court Reference
                </label>
                <input
                  id="matter-court-ref"
                  type="text"
                  value={courtRef}
                  onChange={(e) => setCourtRef(e.target.value)}
                  placeholder="e.g., WS No. 2026-04 / File #2026-04"
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="matter-opposing-party" className="block text-xs font-medium text-muted mb-1">
                  Opposing Party Name
                </label>
                <input
                  id="matter-opposing-party"
                  type="text"
                  value={opposingParty}
                  onChange={(e) => setOpposingParty(e.target.value)}
                  placeholder="e.g., ABC Corp Ltd"
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="matter-client-name" className="block text-xs font-medium text-muted mb-1">
                  Client Name
                </label>
                <input
                  id="matter-client-name"
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="matter-client-address" className="block text-xs font-medium text-muted mb-1">
                  Client Address
                </label>
                <input
                  id="matter-client-address"
                  type="text"
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="matter-client-email" className="block text-xs font-medium text-muted mb-1">
                    Client Email
                  </label>
                  <input
                    id="matter-client-email"
                    type="email"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="matter-client-phone" className="block text-xs font-medium text-muted mb-1">
                    Client Phone
                  </label>
                  <input
                    id="matter-client-phone"
                    type="text"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="matter-agreed-rate" className="block text-xs font-medium text-muted mb-1">
                  Agreed Unit Rate (PGK / K)
                </label>
                <input
                  id="matter-agreed-rate"
                  type="number"
                  step="0.01"
                  min="0"
                  value={agreedRate}
                  onChange={(e) => setAgreedRate(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="matter-fee-arrangement" className="block text-xs font-medium text-muted mb-1">
                  Fee Arrangement
                </label>
                <select
                  id="matter-fee-arrangement"
                  value={feeArrangement}
                  onChange={(e) => setFeeArrangement(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                >
                  {FEE_ARRANGEMENT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end justify-between gap-2">
                <div className="flex-1">
                  <label htmlFor="matter-terms" className="block text-xs font-medium text-muted mb-1">
                    Payment Terms
                  </label>
                  <select
                    id="matter-terms"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
                  >
                    {PAYMENT_TERM_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs text-ink cursor-pointer pb-2">
                  <input
                    type="checkbox"
                    checked={gstApplicable}
                    onChange={(e) => setGstApplicable(e.target.checked)}
                  />
                  <span>10% GST</span>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="retainer-deposit-input" className="text-xs font-medium text-muted">
                  Retainer / Trust Deposit (PGK):
                </label>
                <input
                  id="retainer-deposit-input"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="e.g., 2500.00"
                  value={retainerDepositInput}
                  onChange={(e) => setRetainerDepositInput(e.target.value)}
                  className="w-36 border border-border bg-input text-ink px-2.5 py-1 text-xs tabular-nums"
                />
                <button
                  type="button"
                  disabled={savingMatter}
                  onClick={handleRetainerDeposit}
                  className="border border-border bg-surface text-ink px-3 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
                >
                  Add Retainer Deposit
                </button>
              </div>

              <button
                type="submit"
                disabled={savingMatter}
                className="bg-accent text-accent-ink border border-accent px-4 py-1.5 text-xs font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
              >
                {savingMatter ? 'Saving...' : 'Save Matter Details'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Entry Creation (Left) & Chronological Entry Lists (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Add Entry Options */}
          <section aria-labelledby="add-entry-heading" className="relative z-10 focus-within:z-30 border border-border bg-surface p-5 sm:p-6 cursor-card">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-5 border-b border-border">
          <h3 id="add-entry-heading" className="text-base sm:text-lg font-bold text-ink">
            Add Entry
          </h3>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Entry type options">
            <button
              type="button"
              role="tab"
              aria-selected={activeOption === 'timesheet'}
              onClick={() => {
                if (activeOption === 'timesheet') return;
                confirmDiscardIfDirty(
                  isDispDirty,
                  'Switch Entry Tab',
                  'You have unsaved disbursement form edits. Switch to Time Sheet Entry and discard them?',
                  'Switch & Discard',
                  () => {
                    setActiveOption('timesheet');
                    setFormError(null);
                  }
                );
              }}
              className={`border px-4 py-2 text-sm font-medium cursor-pointer ${
                activeOption === 'timesheet'
                  ? 'border-accent bg-accent text-accent-ink hover:bg-accent-hover'
                  : 'border-border bg-surface text-ink hover:bg-row-alt'
              }`}
            >
              Add Time Sheet Entry
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeOption === 'disbursement'}
              onClick={() => {
                if (activeOption === 'disbursement') return;
                confirmDiscardIfDirty(
                  isTsDirty,
                  'Switch Entry Tab',
                  'You have unsaved time sheet form edits. Switch to Disbursement Entry and discard them?',
                  'Switch & Discard',
                  () => {
                    setActiveOption('disbursement');
                    setFormError(null);
                  }
                );
              }}
              className={`border px-4 py-2 text-sm font-medium cursor-pointer ${
                activeOption === 'disbursement'
                  ? 'border-accent bg-accent text-accent-ink hover:bg-accent-hover'
                  : 'border-border bg-surface text-ink hover:bg-row-alt'
              }`}
            >
              Add Disbursement Entry
            </button>
          </div>
        </div>

        {formError && (
          <div role="alert" className="mb-4 border border-accent bg-row-alt text-ink px-3 py-2 text-sm">
            {formError}
          </div>
        )}

        {activeOption === 'timesheet' ? (
          <form onSubmit={handleAddTimeSheet} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="ts-date" className="block text-sm font-medium text-muted mb-1">
                  Date
                </label>
                <input
                  id="ts-date"
                  type="date"
                  value={tsDate}
                  onChange={(e) => setTsDate(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums focus:outline-2 focus:outline-accent"
                  required
                />
              </div>

              <div>
                <label htmlFor="ts-units" className="block text-sm font-medium text-muted mb-1">
                  Units (6-min = 0.1 hr)
                </label>
                <input
                  id="ts-units"
                  type="number"
                  step="any"
                  min="0"
                  value={tsUnits}
                  onChange={(e) => setTsUnits(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums focus:outline-2 focus:outline-accent"
                  required
                />
              </div>

              <div>
                <label htmlFor="ts-rate" className="block text-sm font-medium text-muted mb-1">
                  Rate (PGK / K)
                </label>
                <input
                  id="ts-rate"
                  type="number"
                  step="0.01"
                  min="0"
                  value={tsRate}
                  onChange={(e) => setTsRate(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums focus:outline-2 focus:outline-accent"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="block text-sm font-medium text-muted">Calculated Price</span>
                  <label className="inline-flex items-center gap-1 text-xs text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tsFlatFee}
                      onChange={(e) => setTsFlatFee(e.target.checked)}
                    />
                    <span>Flat Fee</span>
                  </label>
                </div>
                {tsFlatFee ? (
                  <input
                    id="ts-flat-amount"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Flat PGK"
                    value={tsFlatAmount}
                    onChange={(e) => setTsFlatAmount(e.target.value)}
                    className="w-full border border-border bg-input text-ink px-3 py-2 text-sm font-bold tabular-nums focus:outline-2 focus:outline-accent"
                    required
                  />
                ) : (
                  <div
                    data-testid="ts-calculated-price"
                    className="w-full border border-border bg-row-alt text-ink px-3 py-2 text-sm font-bold tabular-nums"
                  >
                    {formatPGK(tsAutoAmount)}
                  </div>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="ts-description" className="block text-sm font-medium text-muted mb-1">
                Description
              </label>
              <SmartDescriptionInput
                id="ts-description"
                value={tsDescription}
                onChange={setTsDescription}
                suggestionsIndex={tsPhraseIndex}
                placeholder="e.g., Perused affidavit / Appeared in National Court"
                className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
                required
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="bg-accent text-accent-ink border border-accent px-5 py-2 text-sm font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Time Sheet Entry'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleAddDisbursement} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="disp-date" className="block text-sm font-medium text-muted mb-1">
                  Date
                </label>
                <input
                  id="disp-date"
                  type="date"
                  value={dispDate}
                  onChange={(e) => setDispDate(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums focus:outline-2 focus:outline-accent"
                  required
                />
              </div>

              <div>
                <label htmlFor="disp-units" className="block text-sm font-medium text-muted mb-1">
                  Units
                </label>
                <input
                  id="disp-units"
                  type="number"
                  step="any"
                  min="0"
                  value={dispUnits}
                  onChange={(e) => setDispUnits(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums focus:outline-2 focus:outline-accent"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="disp-rate"
                  className="flex items-baseline justify-between gap-1 text-sm font-medium text-muted mb-1"
                >
                  <span>Rate (PGK / K)</span>
                  {isColourDisbursementType(dispType) && (
                    <span className="text-[11px] font-normal text-muted truncate">{dispType}</span>
                  )}
                </label>
                <input
                  key={dispType}
                  ref={dispRateInputRef}
                  id="disp-rate"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={activeDispRateStr}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDispRatesByType((prev) => ({ ...prev, [dispType]: val }));
                  }}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums focus:outline-2 focus:outline-accent"
                />
              </div>

              <div>
                <label htmlFor="disp-type" className="block text-sm font-medium text-muted mb-1">
                  Disbursement Type
                </label>
                <select
                  id="disp-type"
                  value={dispType}
                  onChange={(e) => handleDispTypeChange(e.target.value as DisbursementType)}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
                >
                  {DISBURSEMENT_TYPES.map((typeOption) => (
                    <option key={typeOption} value={typeOption}>
                      {typeOption}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="block text-sm font-medium text-muted">Calculated Price</span>
                  <label className="inline-flex items-center gap-1 text-xs text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dispFlatFee}
                      onChange={(e) => setDispFlatFee(e.target.checked)}
                    />
                    <span>Flat Fee</span>
                  </label>
                </div>
                {dispFlatFee ? (
                  <input
                    id="disp-flat-amount"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Flat PGK"
                    value={dispFlatAmount}
                    onChange={(e) => setDispFlatAmount(e.target.value)}
                    className="w-full border border-border bg-input text-ink px-3 py-2 text-sm font-bold tabular-nums focus:outline-2 focus:outline-accent"
                    required
                  />
                ) : (
                  <div
                    data-testid="disp-calculated-price"
                    className="w-full border border-border bg-row-alt text-ink px-3 py-2 text-sm font-bold tabular-nums"
                  >
                    {formatPGK(dispAutoAmount)}
                  </div>
                )}
              </div>
            </div>

            {/* Conditional Sub-Options for Printing / Email / Scanned */}
            {(dispType === 'Printing' || dispType === 'Email' || dispType === 'Scanned') && (
              <div className="border border-border bg-surface p-4">
                {dispType === 'Printing' && (
                  <div>
                    <span className="block text-sm font-medium text-muted mb-2">Printing Option</span>
                    <div className="flex flex-wrap gap-4">
                      {PRINTING_SUB_OPTIONS.map((option) => (
                        <label
                          key={option}
                          className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer"
                        >
                          <input
                            type="radio"
                            name="printing-sub-option"
                            value={option}
                            checked={dispPrintingChoice === option}
                            onChange={() => handlePrintingChoiceChange(option)}
                            className="accent-accent"
                          />
                          <span>{option}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {dispType === 'Email' && (
                  <div>
                    <span className="block text-sm font-medium text-muted mb-2">
                      Optional Email Choice
                    </span>
                    <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dispEmailPrinted}
                        onChange={(e) => handleEmailPrintedToggle(e.target.checked)}
                        className="accent-accent"
                      />
                      <span>{EMAIL_SUB_OPTION}</span>
                    </label>
                  </div>
                )}

                {dispType === 'Scanned' && (
                  <div>
                    <span className="block text-sm font-medium text-muted mb-2">Scanned Option</span>
                    <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dispScannedPrinted}
                        onChange={(e) => handleScannedToggle(e.target.checked)}
                        className="accent-accent"
                      />
                      <span>{SCANNED_SUB_OPTION}</span>
                    </label>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label htmlFor="disp-description" className="block text-sm font-medium text-muted mb-1">
                  Description
                </label>
                <SmartDescriptionInput
                  id="disp-description"
                  value={dispDescription}
                  onChange={setDispDescription}
                  suggestionsIndex={dispPhraseIndex}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
                  required
                />
              </div>

              <div>
                <label htmlFor="disp-receipt-ref" className="block text-sm font-medium text-muted mb-1">
                  Receipt Ref / Photo Ref (Unbilled Queue)
                </label>
                <input
                  id="disp-receipt-ref"
                  type="text"
                  value={dispReceiptRef}
                  onChange={(e) => setDispReceiptRef(e.target.value)}
                  placeholder="e.g., REC-2026-04"
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="bg-accent text-accent-ink border border-accent px-5 py-2 text-sm font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Disbursement Entry'}
            </button>
          </form>
        )}
      </section>

      {/* Edit Entry Panel */}
      {editingEntry && (
        <section aria-labelledby="edit-entry-heading" className="relative z-10 focus-within:z-30 border-2 border-accent bg-surface p-6 cursor-card">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-border">
            <h3 id="edit-entry-heading" className="text-base font-bold text-ink">
              Edit {editingEntry.entryType === 'timesheet' ? 'Time Sheet' : 'Disbursement'} Entry
            </h3>
            <button
              type="button"
              onClick={() =>
                confirmDiscardIfDirty(
                  isEditDirty,
                  'Discard Entry Changes',
                  'Discard your unsaved changes to this entry?',
                  'Discard',
                  () => setEditingEntry(null)
                )
              }
              className="border border-border bg-surface text-ink px-3 py-1 text-sm cursor-pointer hover:bg-row-alt"
            >
              Cancel
            </button>
          </div>

          {editError && (
            <div role="alert" className="mb-4 border border-accent bg-row-alt text-ink px-3 py-2 text-sm">
              {editError}
            </div>
          )}

          <form onSubmit={handleEditSave} noValidate className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label htmlFor="edit-date" className="block text-sm font-medium text-muted mb-1">
                  Date
                </label>
                <input
                  id="edit-date"
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums focus:outline-2 focus:outline-accent"
                  required
                />
              </div>

              <div>
                <label htmlFor="edit-units" className="block text-sm font-medium text-muted mb-1">
                  Units
                </label>
                <input
                  id="edit-units"
                  type="number"
                  step="any"
                  min="0"
                  value={editUnits}
                  onChange={(e) => setEditUnits(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums focus:outline-2 focus:outline-accent"
                  required
                />
              </div>

              <div>
                <label htmlFor="edit-rate" className="block text-sm font-medium text-muted mb-1">
                  Rate (PGK / K)
                </label>
                <input
                  id="edit-rate"
                  type="number"
                  step="0.01"
                  min="0"
                  value={editRate}
                  onChange={(e) => setEditRate(e.target.value)}
                  className="w-full border border-border bg-input text-ink px-3 py-2 text-sm tabular-nums focus:outline-2 focus:outline-accent"
                  required
                />
              </div>

              <div>
                <div className="block text-sm font-medium text-muted mb-1">Calculated Price</div>
                <div
                  data-testid="edit-calculated-price"
                  className="w-full border border-border bg-row-alt text-ink px-3 py-2 text-sm font-bold tabular-nums"
                >
                  {formatPGK(editAutoAmount)}
                </div>
              </div>
            </div>

            {editingEntry.entryType === 'disbursement' && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="edit-disp-type" className="block text-sm font-medium text-muted mb-1">
                      Disbursement Type
                    </label>
                    <select
                      id="edit-disp-type"
                      value={editDispType}
                      onChange={(e) => handleEditDispTypeChange(e.target.value as DisbursementType)}
                      className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
                    >
                      {DISBURSEMENT_TYPES.map((typeOption) => (
                        <option key={typeOption} value={typeOption}>
                          {typeOption}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="edit-receipt-ref" className="block text-sm font-medium text-muted mb-1">
                      Receipt Ref
                    </label>
                    <input
                      id="edit-receipt-ref"
                      type="text"
                      value={editReceiptRef}
                      onChange={(e) => setEditReceiptRef(e.target.value)}
                      className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
                    />
                  </div>
                </div>

                {(editDispType === 'Printing' || editDispType === 'Email' || editDispType === 'Scanned') && (
                  <div className="border border-border p-4">
                    {editDispType === 'Printing' && (
                      <div className="flex flex-wrap gap-4">
                        {PRINTING_SUB_OPTIONS.map((option) => (
                          <label
                            key={option}
                            className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer"
                          >
                            <input
                              type="radio"
                              name="edit-printing-sub-option"
                              value={option}
                              checked={editPrintingChoice === option}
                              onChange={() => {
                                setEditPrintingChoice(option);
                                setEditDescription((prev) => applyDisbursementSubOption(prev, option));
                              }}
                              className="accent-accent"
                            />
                            <span>{option}</span>
                          </label>
                        ))}
                      </div>
                    )}
                    {editDispType === 'Email' && (
                      <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editEmailPrinted}
                          onChange={(e) => {
                            setEditEmailPrinted(e.target.checked);
                            setEditDescription((prev) =>
                              applyDisbursementSubOption(
                                prev,
                                e.target.checked ? EMAIL_SUB_OPTION : null
                              )
                            );
                          }}
                          className="accent-accent"
                        />
                        <span>{EMAIL_SUB_OPTION}</span>
                      </label>
                    )}
                    {editDispType === 'Scanned' && (
                      <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editScannedPrinted}
                          onChange={(e) => {
                            setEditScannedPrinted(e.target.checked);
                            setEditDescription((prev) =>
                              applyDisbursementSubOption(
                                prev,
                                e.target.checked ? SCANNED_SUB_OPTION : null
                              )
                            );
                          }}
                          className="accent-accent"
                        />
                        <span>{SCANNED_SUB_OPTION}</span>
                      </label>
                    )}
                  </div>
                )}
              </>
            )}

            <div>
              <label htmlFor="edit-description" className="block text-sm font-medium text-muted mb-1">
                Description
              </label>
              <SmartDescriptionInput
                id="edit-description"
                value={editDescription}
                onChange={setEditDescription}
                suggestionsIndex={editingEntry.entryType === 'timesheet' ? tsPhraseIndex : dispPhraseIndex}
                className="w-full border border-border bg-input text-ink px-3 py-2 text-sm focus:outline-2 focus:outline-accent"
                required
              />
            </div>

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={savingEdit}
                className="bg-accent text-accent-ink border border-accent px-5 py-2 text-sm font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                type="button"
                onClick={() =>
                  confirmDiscardIfDirty(
                    isEditDirty,
                    'Discard Entry Changes',
                    'Discard your unsaved changes to this entry?',
                    'Discard',
                    () => setEditingEntry(null)
                  )
                }
                className="bg-surface text-ink border border-border px-4 py-2 text-sm font-medium cursor-pointer hover:bg-row-alt"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}
        </div>

        {/* Right-hand Chronological Entry Lists */}
        <ErrorBoundary title="Unable to render entry lists." resetKey={file.id}>
        <div className="lg:col-span-5 space-y-5">
          {/* Time Sheet Entries (Chronological by Date) */}
          {(() => {
            const flatFeeCount = timeSheetEntries.filter(isExplicitFlatFeeEntry).length;
            return (
          <section aria-labelledby="timesheet-entries-heading" className="border border-border bg-surface p-4 sm:p-5 space-y-3 cursor-card">
            <div className="pb-3 border-b border-border space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 id="timesheet-entries-heading" className="text-sm sm:text-base font-bold text-ink">
                  Time Sheet Entries ({timeSheetEntries.length})
                </h3>
                <div className="text-sm font-bold text-ink tabular-nums" data-testid="timesheet-subtotal">
                  <span className="text-muted font-medium">Subtotal:</span> {formatPGK(timeSheetTotal)}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="ts-bulk-rate" className="text-xs sm:text-sm font-medium text-muted whitespace-nowrap">
                    Rate (PGK / K)
                  </label>
                  <input
                    id="ts-bulk-rate"
                    data-testid="timesheet-section-rate-input"
                    type="number"
                    step="0.01"
                    min="0"
                    aria-label="Time sheet unit rate (PGK / K)"
                    value={tsSectionRate}
                    onFocus={() => {
                      isEditingSectionRateRef.current = true;
                    }}
                    onChange={(e) => handleSectionRateChange(e.target.value)}
                    onBlur={flushSectionRateSave}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        flushSectionRateSave();
                      }
                    }}
                    className="w-24 border border-border bg-input text-ink px-2 py-1 text-xs sm:text-sm font-medium tabular-nums focus:outline-2 focus:outline-accent"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="ts-sort-order" className="text-xs sm:text-sm font-medium text-muted">
                    Date Order
                  </label>
                  <select
                    id="ts-sort-order"
                    aria-label="Time sheet date sort order"
                    value={effectiveTsSortOrder}
                    onChange={(e) => setEffectiveTsSortOrder(e.target.value as DateSortOrder)}
                    className="border border-border bg-input text-ink px-2.5 py-1.5 text-xs sm:text-sm font-medium focus:outline-2 focus:outline-accent"
                  >
                    <option value="asc">Ascending (Oldest First)</option>
                    <option value="desc">Descending (Newest First)</option>
                  </select>
                </div>
              </div>
              {(flatFeeCount > 0 || sectionRateError || savingSectionRate) && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                  {flatFeeCount > 0 && (
                    <span data-testid="timesheet-flat-fee-note">
                      Flat-fee {flatFeeCount === 1 ? 'entry' : 'entries'} excluded &amp; preserved ({flatFeeCount})
                    </span>
                  )}
                  {(sectionRateError || savingSectionRate) && (
                    <span
                      role={sectionRateError ? 'alert' : 'status'}
                      className={sectionRateError ? 'text-ink font-medium' : ''}
                    >
                      {sectionRateError || 'Saving rate...'}
                    </span>
                  )}
                </div>
              )}
            </div>

            {timeSheetEntries.length === 0 ? (
              <p className="text-sm text-muted py-1">No time sheet entries in this billing file yet.</p>
            ) : (
              <ul className="divide-y divide-border border border-border max-h-60 lg:max-h-64 overflow-y-auto">
                {timeSheetEntries.map((entry) => (
                  <li
                    key={entry.id}
                    data-testid="timesheet-entry-row"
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
                      data-testid="timesheet-entry-description"
                      className="text-xs leading-snug font-medium text-ink break-words whitespace-normal"
                    >
                      {entry.description}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      <span className="tabular-nums">
                        {entry.units} units
                        {entry.isFlatFee ? ' · Flat Fee' : ''}
                        {entry.sourceApp === 'companion' ? ' · Companion Synced' : ''}
                        {entry.billingStatus === 'invoiced' ? ' · Invoiced' : ''}
                      </span>
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditing(entry)}
                          aria-label={`Edit entry ${entry.description}`}
                          className="border border-border bg-surface text-ink px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteEntry(entry)}
                          aria-label={`Delete entry ${entry.description}`}
                          className="border border-border bg-surface text-ink px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
            );
          })()}

          {/* Disbursement Entries (Chronological by Date) */}
          <section aria-labelledby="disbursement-entries-heading" className="border border-border bg-surface p-4 sm:p-5 space-y-3 cursor-card">
            <div className="pb-3 border-b border-border space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 id="disbursement-entries-heading" className="text-sm sm:text-base font-bold text-ink">
                  Disbursement Entries ({disbursementEntries.length})
                </h3>
                <div className="text-sm font-bold text-ink tabular-nums" data-testid="disbursement-subtotal">
                  <span className="text-muted font-medium">Subtotal:</span> {formatPGK(disbursementTotal)}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="disp-sort-order" className="text-xs sm:text-sm font-medium text-muted">
                  Date Order
                </label>
                <select
                  id="disp-sort-order"
                  aria-label="Disbursement date sort order"
                  value={effectiveDispSortOrder}
                  onChange={(e) => setEffectiveDispSortOrder(e.target.value as DateSortOrder)}
                  className="border border-border bg-input text-ink px-2.5 py-1.5 text-xs sm:text-sm font-medium focus:outline-2 focus:outline-accent"
                >
                  <option value="asc">Ascending (Oldest First)</option>
                  <option value="desc">Descending (Newest First)</option>
                </select>
              </div>
            </div>

            {disbursementEntries.length === 0 ? (
              <p className="text-sm text-muted py-1">No disbursement entries in this billing file yet.</p>
            ) : (
              <ul className="divide-y divide-border border border-border max-h-60 lg:max-h-64 overflow-y-auto">
                {disbursementEntries.map((entry) => (
                  <li
                    key={entry.id}
                    data-testid="disbursement-entry-row"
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
                      data-testid="disbursement-entry-description"
                      className="text-xs leading-snug font-medium text-ink break-words whitespace-normal"
                    >
                      {entry.description}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      <span>
                        {entry.units} unit(s)
                        {entry.disbursementType ? ` · ${entry.disbursementType}` : ''}
                        {entry.receiptRef ? ` · Receipt: ${entry.receiptRef}` : ''}
                        {entry.sourceApp === 'companion' ? ' · Companion Synced' : ''}
                      </span>
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditing(entry)}
                          aria-label={`Edit entry ${entry.description}`}
                          className="border border-border bg-surface text-ink px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteEntry(entry)}
                          aria-label={`Delete entry ${entry.description}`}
                          className="border border-border bg-surface text-ink px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        </ErrorBoundary>
      </div>

      {/* Invoice Builder: Separate Professional Fees (10% GST) vs Disbursements + Retainer Trust */}
      <section aria-labelledby="invoice-builder-heading" className="border border-border bg-surface p-6 cursor-card">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
          <div>
            <h3 id="invoice-builder-heading" className="text-base font-bold text-ink">
              Matter Invoice Builder (Professional Fees + GST & Disbursements)
            </h3>
            <p className="text-xs text-muted mt-0.5 tabular-nums">
              Unbilled Fees: {formatPGK(unbilledFeesSubtotal)} | Unbilled Disb.:{' '}
              {formatPGK(unbilledDisbSubtotal)} | Retainer Balance: {formatPGK(file.retainerBalance ?? 0)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {invoices.length > 0 && (
              <button
                type="button"
                disabled={invoiceBusy}
                onClick={handleDuplicateLastInvoice}
                className="border border-border bg-surface text-ink px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-row-alt"
              >
                Duplicate Last Invoice
              </button>
            )}
            <button
              type="button"
              aria-expanded={invoiceBuilderOpen}
              onClick={() => setInvoiceBuilderOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 border border-border bg-input text-ink px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-row-alt"
            >
              <span>{invoiceBuilderOpen ? 'Hide Invoice Builder' : 'Open Invoice Builder'}</span>
              <ChevronDown
                aria-hidden="true"
                className={`w-4 h-4 text-muted ${invoiceBuilderOpen ? 'rotate-180' : ''}`}
              />
            </button>
          </div>
        </div>

        {invoiceMessage && (
          <div role="status" className="mt-4 border border-border bg-row-alt px-3 py-2 text-xs text-ink">
            {invoiceMessage}
          </div>
        )}

        {invoiceBuilderOpen && (
          <div className="mt-5 space-y-6">
            {/* Auto-filled Invoice Header Preview */}
            <div className="border border-border bg-row-alt p-4 text-xs grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <span className="text-muted">Matter:</span>{' '}
                <span className="font-bold text-ink">{file.title}</span>
              </div>
              <div>
                <span className="text-muted">Court Reference:</span>{' '}
                <span className="font-medium text-ink">{file.courtReference || '—'}</span>
              </div>
              <div>
                <span className="text-muted">Client:</span>{' '}
                <span className="font-medium text-ink">{file.clientName || '—'}</span>
              </div>
              <div>
                <span className="text-muted">Opposing Party:</span>{' '}
                <span className="font-medium text-ink">{file.opposingParty || '—'}</span>
              </div>
              <div>
                <span className="text-muted">Client Address:</span>{' '}
                <span className="text-ink">{file.clientAddress || '—'}</span>
              </div>
              <div>
                <span className="text-muted">Agreed Rate / Terms:</span>{' '}
                <span className="text-ink">
                  {formatPGK(file.fixedUnitRate)} ({file.feeArrangement || 'Hourly'}) • {paymentTerms}{' '}
                  (Due {calculateDueDateFromTerms(getTodayISODate(), paymentTerms)})
                </span>
              </div>
            </div>

            {/* Table 1: Professional Fees (subject to 10% GST) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-bold text-ink">
                  1. Professional Fees (Subject to {invoiceGstOn ? '10% GST' : '0% GST'})
                </h4>
                <span className="text-xs font-bold tabular-nums text-ink">
                  Subtotal: {formatPGK(unbilledFeesSubtotal)}
                </span>
              </div>
              {unbilledFees.length === 0 ? (
                <p className="text-xs text-muted border border-border p-3">
                  No unbilled professional fee entries.
                </p>
              ) : (
                <div className="max-h-52 overflow-y-auto border border-border">
                  <table className="w-full border-collapse text-xs text-left">
                    <thead className="sticky top-0 z-10 bg-surface">
                      <tr className="border-b border-border text-muted bg-surface">
                        <th className="py-2 px-3 font-bold">Date</th>
                        <th className="py-2 pr-3 font-bold">Units</th>
                        <th className="py-2 pr-3 font-bold">Description</th>
                        <th className="py-2 pr-3 font-bold text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {unbilledFees.map((e) => (
                        <tr key={e.id} className="border-b border-border last:border-b-0 even:bg-row-alt">
                          <td className="py-2 px-3 tabular-nums text-muted">{e.date}</td>
                          <td className="py-2 pr-3 tabular-nums">{e.units}</td>
                          <td className="py-2 pr-3 text-ink">{e.description}</td>
                          <td className="py-2 pr-3 text-right tabular-nums font-medium">
                            {formatPGK(e.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Table 2: Disbursements (Unbilled Disbursements Queue) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-bold text-ink">
                  2. Disbursements (Out-of-Pocket Reimbursements)
                </h4>
                <span className="text-xs font-bold tabular-nums text-ink">
                  Subtotal: {formatPGK(unbilledDisbSubtotal)}
                </span>
              </div>
              {unbilledDisbursements.length === 0 ? (
                <p className="text-xs text-muted border border-border p-3">
                  No unbilled disbursement entries.
                </p>
              ) : (
                <div className="max-h-52 overflow-y-auto border border-border">
                  <table className="w-full border-collapse text-xs text-left">
                    <thead className="sticky top-0 z-10 bg-surface">
                      <tr className="border-b border-border text-muted bg-surface">
                        <th className="py-2 px-3 font-bold">Date</th>
                        <th className="py-2 pr-3 font-bold">Category</th>
                        <th className="py-2 pr-3 font-bold">Description / Receipt</th>
                        <th className="py-2 pr-3 font-bold text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {unbilledDisbursements.map((e) => (
                        <tr key={e.id} className="border-b border-border last:border-b-0 even:bg-row-alt">
                          <td className="py-2 px-3 tabular-nums text-muted">{e.date}</td>
                          <td className="py-2 pr-3">{e.disbursementType ?? 'Disbursement'}</td>
                          <td className="py-2 pr-3 text-ink">
                            {e.description}
                            {e.receiptRef ? (
                              <span className="ml-2 text-muted">[Receipt: {e.receiptRef}]</span>
                            ) : null}
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums font-medium">
                            {formatPGK(e.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Live Calculation Controls & Retainer Trust Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border border-border p-4 bg-row-alt">
              <div className="space-y-3 text-xs">
                <div>
                  <label htmlFor="invoice-discount" className="block font-medium text-muted mb-1">
                    Discount on Professional Fees (PGK)
                  </label>
                  <input
                    id="invoice-discount"
                    type="number"
                    step="0.01"
                    min="0"
                    value={invoiceDiscount}
                    onChange={(e) => setInvoiceDiscount(e.target.value)}
                    className="w-full border border-border bg-input text-ink px-2.5 py-1.5 tabular-nums"
                  />
                  {invoiceDiscountInvalid && (
                    <p role="alert" className="mt-1 text-[11px] text-ink font-medium">
                      {parsedInvoiceDiscount === null
                        ? 'Enter a valid non-negative discount amount.'
                        : `Discount exceeds unbilled fees (${formatPGK(unbilledFeesSubtotal)}).`}
                    </p>
                  )}
                </div>
                <label className="inline-flex items-center gap-2 text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={invoiceGstOn}
                    onChange={(e) => setInvoiceGstOn(e.target.checked)}
                  />
                  <span>Apply 10% PNG GST to Professional Fees</span>
                </label>
                <div>
                  <label htmlFor="invoice-notes" className="block font-medium text-muted mb-1">
                    Invoice Notes
                  </label>
                  <input
                    id="invoice-notes"
                    type="text"
                    value={invoiceNotes}
                    onChange={(e) => setInvoiceNotes(e.target.value)}
                    placeholder="Optional payment instructions"
                    className="w-full border border-border bg-input text-ink px-2.5 py-1.5"
                  />
                </div>
              </div>

              <div className="space-y-1.5 text-xs tabular-nums" data-testid="live-invoice-breakdown">
                <div className="flex justify-between">
                  <span className="text-muted">Professional Fees Subtotal:</span>
                  <span>{formatPGK(liveBreakdown.professionalFeesSubtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Less Discount:</span>
                  <span>-{formatPGK(liveBreakdown.discountAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">GST (10% on Fees):</span>
                  <span>{formatPGK(liveBreakdown.gstAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Disbursements Subtotal:</span>
                  <span>{formatPGK(liveBreakdown.disbursementsSubtotal)}</span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-border font-bold text-sm">
                  <span>Invoice Total:</span>
                  <span>{formatPGK(liveBreakdown.invoiceTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Less Retainer Applied:</span>
                  <span>{formatPGK(liveBreakdown.retainerApplied)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm">
                  <span>Balance Due:</span>
                  <span>{formatPGK(liveBreakdown.balanceDue)}</span>
                </div>
                <div className="flex justify-between text-muted">
                  <span>Remaining Retainer in Trust:</span>
                  <span>{formatPGK(liveBreakdown.remainingRetainer)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={invoiceBusy || unbilledAll.length === 0}
                onClick={handleGenerateInvoice}
                className="bg-accent text-accent-ink border border-accent px-4 py-2 text-xs font-medium cursor-pointer hover:bg-accent-hover disabled:opacity-50"
              >
                {invoiceBusy ? 'Generating...' : 'Generate Draft Tax Invoice'}
              </button>
              {invoices.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      downloadInvoicePdf(invoices, `${file.title}-invoices.pdf`, accountName)
                    }
                    className="border border-border bg-surface text-ink px-3 py-2 text-xs font-medium cursor-pointer hover:bg-row-alt"
                  >
                    Download Matter Invoices PDF ({invoices.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadKumulsoftCsvFile(invoices, `${file.title}-kumulsoft.csv`)}
                    className="border border-border bg-surface text-ink px-3 py-2 text-xs font-medium cursor-pointer hover:bg-row-alt"
                  >
                    Export Matter Kumulsoft CSV
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => triggerPrint('invoice')}
                className="border border-border bg-surface text-ink px-3 py-2 text-xs font-medium cursor-pointer hover:bg-row-alt"
              >
                Print Billing Invoice
              </button>
              <button
                type="button"
                onClick={() => triggerPrint('entries')}
                className="border border-border bg-surface text-ink px-3 py-2 text-xs font-medium cursor-pointer hover:bg-row-alt"
              >
                Print Entries Only
              </button>
            </div>

            {invoices.length > 0 && (
              <div className="max-h-56 overflow-y-auto border border-border divide-y divide-border">
                {invoices.map((inv) => (
                  <div
                    key={inv.id}
                    data-testid="matter-invoice-row"
                    className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs even:bg-row-alt"
                  >
                    <div>
                      <span className="font-bold text-ink">{inv.invoiceNumber}</span>{' '}
                      <span className="uppercase text-muted">({inv.status})</span> — Issued{' '}
                      {inv.issueDate}
                      <div className="text-muted tabular-nums">
                        Total: {formatPGK(inv.invoiceTotal)} | Less Retainer Applied:{' '}
                        {formatPGK(inv.retainerApplied)} — Balance Due:{' '}
                        <span className="font-bold text-ink">{formatPGK(inv.balanceDue)}</span> |
                        Remaining Retainer in Trust: {formatPGK(inv.remainingRetainer)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadInvoicePdf([inv], `${inv.invoiceNumber}.pdf`, accountName)
                      }
                      className="border border-border bg-surface text-ink px-2.5 py-1 text-[11px] cursor-pointer hover:bg-row-alt"
                    >
                      Download PDF
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>

    {/* Dedicated Print-Only Output (Billing Invoice or Entries Only) */}
    <div
      className="hidden print-only-sheet w-full text-black bg-white"
      data-testid="print-only-sheet"
      data-print-active={printMode}
    >
      {printMode === 'invoice' && (
        <div className="space-y-5 text-xs leading-relaxed">
          <div className="print-keep-together flex items-start justify-between gap-4 border-b-2 border-neutral-800 pb-3">
            <div>
              <h1 className="text-lg font-bold tracking-tight">
                {accountName || 'Legal Billing'}
              </h1>
              <p className="text-xs text-neutral-700">Billing Invoice / Statement of Account</p>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-base font-bold">
                {printInvoiceNumber === 'DRAFT' ? 'BILLING INVOICE (DRAFT)' : `TAX INVOICE: ${printInvoiceNumber}`}
              </div>
              <div>Issue Date: {formatDateDDMMYYYY(printInvoiceDate)}</div>
              <div>
                Terms: {paymentTerms} (Due: {formatDateDDMMYYYY(printInvoiceDueDate)})
              </div>
            </div>
          </div>

          <div className="print-keep-together grid grid-cols-2 gap-x-6 gap-y-1.5 border border-neutral-400 p-3">
            <div>
              <span className="font-semibold">Matter / File:</span> {file.title}
            </div>
            <div>
              <span className="font-semibold">Court Reference:</span> {file.courtReference || '—'}
            </div>
            <div>
              <span className="font-semibold">Client:</span> {file.clientName || '—'}
            </div>
            <div>
              <span className="font-semibold">Opposing Party:</span> {file.opposingParty || '—'}
            </div>
            <div>
              <span className="font-semibold">Client Address:</span> {file.clientAddress || '—'}
            </div>
            <div>
              <span className="font-semibold">Agreed Rate:</span> {formatPGK(file.fixedUnitRate)} (
              {file.feeArrangement || 'Hourly (6-min units)'})
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <h2 className="text-sm font-bold">
                1. Professional Fees ({printInvoiceGstApplicable ? '10% GST Applicable' : 'GST Exempt'})
              </h2>
              <span className="font-bold tabular-nums">
                Subtotal: {formatPGK(printInvoiceBreakdown.professionalFeesSubtotal)}
              </span>
            </div>
            {printInvoiceFees.length === 0 ? (
              <p className="border border-neutral-300 p-2 text-neutral-600">
                No professional fee entries recorded.
              </p>
            ) : (
              <table className="w-full border-collapse border border-neutral-400 text-left">
                <thead>
                  <tr className="border-b border-neutral-400 bg-neutral-100">
                    <th className="py-1.5 px-2 w-24 font-bold">Date</th>
                    <th className="py-1.5 px-2 w-16 font-bold">Units</th>
                    <th className="py-1.5 px-2 font-bold">Description</th>
                    <th className="py-1.5 px-2 w-28 font-bold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {printInvoiceFees.map((entry) => (
                    <tr key={entry.id} className="border-b border-neutral-300 align-top">
                      <td className="py-1.5 px-2 whitespace-nowrap tabular-nums">
                        {formatDateDDMMYYYY(entry.date)}
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap tabular-nums">{entry.units}</td>
                      <td className="py-1.5 px-2 break-words whitespace-normal">
                        {entry.description}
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

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <h2 className="text-sm font-bold">2. Disbursements</h2>
              <span className="font-bold tabular-nums">
                Subtotal: {formatPGK(printInvoiceBreakdown.disbursementsSubtotal)}
              </span>
            </div>
            {printInvoiceDisbursements.length === 0 ? (
              <p className="border border-neutral-300 p-2 text-neutral-600">
                No disbursement entries recorded.
              </p>
            ) : (
              <table className="w-full border-collapse border border-neutral-400 text-left">
                <thead>
                  <tr className="border-b border-neutral-400 bg-neutral-100">
                    <th className="py-1.5 px-2 w-24 font-bold">Date</th>
                    <th className="py-1.5 px-2 w-32 font-bold">Type</th>
                    <th className="py-1.5 px-2 w-16 font-bold">Units</th>
                    <th className="py-1.5 px-2 font-bold">Description / Receipt</th>
                    <th className="py-1.5 px-2 w-28 font-bold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {printInvoiceDisbursements.map((entry) => (
                    <tr key={entry.id} className="border-b border-neutral-300 align-top">
                      <td className="py-1.5 px-2 whitespace-nowrap tabular-nums">
                        {formatDateDDMMYYYY(entry.date)}
                      </td>
                      <td className="py-1.5 px-2 break-words whitespace-normal">
                        {entry.disbursementType ?? 'Disbursement'}
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap tabular-nums">{entry.units}</td>
                      <td className="py-1.5 px-2 break-words whitespace-normal">
                        {entry.description}
                        {entry.receiptRef ? ` (Receipt: ${entry.receiptRef})` : ''}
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
            <div className="w-full max-w-sm border border-neutral-500 p-3 space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>Professional Fees Subtotal:</span>
                <span>{formatPGK(printInvoiceBreakdown.professionalFeesSubtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Less Discount:</span>
                <span>-{formatPGK(printInvoiceBreakdown.discountAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span>GST (10% on Fees):</span>
                <span>{formatPGK(printInvoiceBreakdown.gstAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span>Disbursements Subtotal:</span>
                <span>{formatPGK(printInvoiceBreakdown.disbursementsSubtotal)}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-neutral-400 font-bold text-sm">
                <span>Invoice Total:</span>
                <span>{formatPGK(printInvoiceBreakdown.invoiceTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Less Retainer Applied:</span>
                <span>{formatPGK(printInvoiceBreakdown.retainerApplied)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm pt-1 border-t border-neutral-400">
                <span>Balance Due:</span>
                <span>{formatPGK(printInvoiceBreakdown.balanceDue)}</span>
              </div>
            </div>
          </div>

          {printInvoiceNotes ? (
            <div className="border-t border-neutral-300 pt-2">
              <span className="font-semibold">Notes:</span> {printInvoiceNotes}
            </div>
          ) : null}
        </div>
      )}

      {printMode === 'entries' && (
        <div className="space-y-5 text-xs leading-relaxed">
          <div className="print-keep-together flex items-baseline justify-between gap-4 border-b-2 border-neutral-800 pb-2">
            <div>
              <h1 className="text-base font-bold">{file.title} — Entries</h1>
              {(file.clientName || file.courtReference) && (
                <p className="text-neutral-700">
                  {[
                    file.clientName ? `Client: ${file.clientName}` : '',
                    file.courtReference ? `Court Ref: ${file.courtReference}` : '',
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </p>
              )}
            </div>
            <div className="text-right font-bold tabular-nums">
              Combined Total: {formatPGK(fileTotal)}
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <h2 className="text-sm font-bold">
                Time Sheet Entries ({timeSheetEntries.length})
              </h2>
              <span className="font-bold tabular-nums">
                Subtotal: {formatPGK(timeSheetTotal)}
              </span>
            </div>
            {timeSheetEntries.length === 0 ? (
              <p className="border border-neutral-300 p-2 text-neutral-600">
                No time sheet entries recorded.
              </p>
            ) : (
              <table className="w-full border-collapse border border-neutral-400 text-left">
                <thead>
                  <tr className="border-b border-neutral-400 bg-neutral-100">
                    <th className="py-1.5 px-2 w-24 font-bold">Date</th>
                    <th className="py-1.5 px-2 w-16 font-bold">Units</th>
                    <th className="py-1.5 px-2 font-bold">Description</th>
                    <th className="py-1.5 px-2 w-28 font-bold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {timeSheetEntries.map((entry) => (
                    <tr key={entry.id} className="border-b border-neutral-300 align-top">
                      <td className="py-1.5 px-2 whitespace-nowrap tabular-nums">
                        {formatDateDDMMYYYY(entry.date)}
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap tabular-nums">{entry.units}</td>
                      <td className="py-1.5 px-2 break-words whitespace-normal">
                        {entry.description}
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

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <h2 className="text-sm font-bold">
                Disbursement Entries ({disbursementEntries.length})
              </h2>
              <span className="font-bold tabular-nums">
                Subtotal: {formatPGK(disbursementTotal)}
              </span>
            </div>
            {disbursementEntries.length === 0 ? (
              <p className="border border-neutral-300 p-2 text-neutral-600">
                No disbursement entries recorded.
              </p>
            ) : (
              <table className="w-full border-collapse border border-neutral-400 text-left">
                <thead>
                  <tr className="border-b border-neutral-400 bg-neutral-100">
                    <th className="py-1.5 px-2 w-24 font-bold">Date</th>
                    <th className="py-1.5 px-2 w-32 font-bold">Type</th>
                    <th className="py-1.5 px-2 w-16 font-bold">Units</th>
                    <th className="py-1.5 px-2 font-bold">Description</th>
                    <th className="py-1.5 px-2 w-28 font-bold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {disbursementEntries.map((entry) => (
                    <tr key={entry.id} className="border-b border-neutral-300 align-top">
                      <td className="py-1.5 px-2 whitespace-nowrap tabular-nums">
                        {formatDateDDMMYYYY(entry.date)}
                      </td>
                      <td className="py-1.5 px-2 break-words whitespace-normal">
                        {entry.disbursementType ?? 'Disbursement'}
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap tabular-nums">{entry.units}</td>
                      <td className="py-1.5 px-2 break-words whitespace-normal">
                        {entry.description}
                        {entry.receiptRef ? ` · Receipt: ${entry.receiptRef}` : ''}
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

          <div className="print-keep-together border-t-2 border-neutral-800 pt-2 flex flex-wrap justify-between gap-4 font-bold tabular-nums">
            <span>Time Sheet Subtotal: {formatPGK(timeSheetTotal)}</span>
            <span>Disbursement Subtotal: {formatPGK(disbursementTotal)}</span>
            <span>Combined Entries Subtotal: {formatPGK(fileTotal)}</span>
          </div>
        </div>
      )}
    </div>

    <ConfirmDialog
      open={pendingDeleteEntry !== null}
      title="Delete Billing Entry"
      message={
        pendingDeleteEntry
          ? `Are you sure you want to permanently delete "${pendingDeleteEntry.description}" (${formatPGK(pendingDeleteEntry.amount)})? This action cannot be undone.`
          : ''
      }
      confirmLabel="Delete Entry"
      destructive
      busy={deletingEntry}
      onCancel={() => setPendingDeleteEntry(null)}
      onConfirm={() => void confirmDeleteEntry()}
    />

    <ConfirmDialog
      open={pendingDiscardConfirm !== null}
      title={pendingDiscardConfirm?.title ?? 'Unsaved Changes'}
      message={pendingDiscardConfirm?.message ?? ''}
      confirmLabel={pendingDiscardConfirm?.confirmLabel ?? 'Discard'}
      cancelLabel="Stay Here"
      destructive
      onCancel={() => setPendingDiscardConfirm(null)}
      onConfirm={() => {
        const fn = pendingDiscardConfirm?.action;
        setPendingDiscardConfirm(null);
        fn?.();
      }}
    />
    </>
  );
}

