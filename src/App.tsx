import {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import { ChevronDown } from 'lucide-react';
import {
  fetchBillingFiles,
  fetchBookKeepingRecords,
  fetchClients,
  fetchInvoices,
  getCurrentUser,
  logoutUser,
  type AuthUser,
} from './api/client';
import { AuthPage } from './components/AuthPage';
import { BillingWorkspace } from './components/BillingWorkspace';
import { BookKeepingView } from './components/BookKeepingView';
import { JusticeScaleWatermark } from './components/JusticeScaleWatermark';
import { MinimalTotalView } from './components/MinimalTotalView';
import {
  calculateCombinedTotal,
  type BillingEntry,
  type BillingFile,
  type BookKeepingRecord,
  type ClientProfile,
  type InvoiceRecord,
} from './utils/billing';
import {
  applyThemeMode,
  checkBrowserStorageHealth,
  getInitialThemeMode,
  getLastStorageError,
  reportStorageError,
  subscribeStorageErrors,
  toggleThemeMode,
  type ThemeMode,
} from './utils/theme';

export interface ErrorBoundaryProps {
  title?: string;
  resetKey?: string | number | null;
  onReset?: () => void;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled cleanly via fallback state without breaking the rest of the workspace
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          data-testid="error-boundary-fallback"
          className="border border-accent bg-surface p-5 space-y-3"
        >
          <div className="text-sm font-bold text-ink">
            {this.props.title || 'This section encountered an unexpected error.'}
          </div>
          <p className="text-xs text-muted">{this.state.errorMessage}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, errorMessage: '' });
              this.props.onReset?.();
            }}
            className="bg-accent text-accent-ink border border-accent px-3.5 py-1.5 text-xs font-medium cursor-pointer hover:bg-accent-hover"
          >
            Recover Section
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    cancelBtnRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 no-print"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        data-testid="confirm-dialog"
        className="w-full max-w-md border border-border bg-surface p-5 shadow-[0_14px_34px_-4px_rgba(0,0,0,0.3)] space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-1.5">
          <h2 id="confirm-dialog-title" className="text-base font-bold text-ink">
            {title}
          </h2>
          <p id="confirm-dialog-desc" className="text-xs sm:text-sm text-muted leading-relaxed">
            {message}
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-border">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={busy}
            onClick={onCancel}
            data-testid="confirm-dialog-cancel"
            className="border border-border bg-surface text-ink px-3.5 py-1.5 text-xs sm:text-sm font-medium cursor-pointer hover:bg-row-alt disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            data-testid="confirm-dialog-confirm"
            className={`border px-3.5 py-1.5 text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-50 ${
              destructive
                ? 'border-accent bg-accent text-accent-ink hover:bg-accent-hover'
                : 'border-accent bg-accent text-accent-ink hover:bg-accent-hover'
            }`}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

type NavTab = 'Billing' | 'Amount' | 'Transactions';

export type WorkspaceView =
  | 'billing'
  | 'dashboard'
  | 'banking'
  | 'reports'
  | 'setup'
  | 'timesheet'
  | 'disbursement'
  | 'bill-generation'
  | 'bills';

export type KumulsoftShortcutType = Exclude<WorkspaceView, 'billing'>;

export interface KumulsoftShortcutCommand {
  type: KumulsoftShortcutType;
  nonce: number;
}

const KUMULSOFT_SHORTCUT_BUTTONS: Array<{ type: KumulsoftShortcutType; label: string }> = [
  { type: 'dashboard', label: 'Dashboard' },
  { type: 'banking', label: 'Banking' },
  { type: 'reports', label: 'Reports' },
  { type: 'setup', label: 'Setup' },
  { type: 'timesheet', label: 'Timesheet Entry' },
  { type: 'disbursement', label: 'Disbursement Entry' },
  { type: 'bill-generation', label: 'Bill Generation' },
  { type: 'bills', label: 'Bills' },
];

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>('Billing');
  const [activeView, setActiveView] = useState<WorkspaceView>('billing');
  const [files, setFiles] = useState<BillingFile[]>([]);
  const [clients, setClients] = useState<ClientProfile[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [bookKeepingRecords, setBookKeepingRecords] = useState<BookKeepingRecord[]>([]);
  const [bookKeepingActive, setBookKeepingActive] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [persistenceError, setPersistenceError] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(() => getLastStorageError());
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);
  const [shortcutCommand, setShortcutCommand] = useState<KumulsoftShortcutCommand | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>(getInitialThemeMode);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [pendingNavAction, setPendingNavAction] = useState<(() => void) | null>(null);
  const shortcutsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeStorageErrors((err) => {
      setStorageWarning(err);
    });
    checkBrowserStorageHealth().then((health) => {
      if (health.error) {
        setStorageWarning(health.error);
      } else if (health.nearCapacity) {
        const pct =
          health.usageRatio !== null ? `${Math.round(health.usageRatio * 100)}%` : 'nearly full';
        setStorageWarning(
          `Browser storage capacity warning (${pct} used). Export a JSON or CSV backup to safeguard your records.`
        );
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasUnsavedChanges]);

  useEffect(() => {
    if (!shortcutsOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        shortcutsMenuRef.current &&
        e.target instanceof Node &&
        !shortcutsMenuRef.current.contains(e.target)
      ) {
        setShortcutsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShortcutsOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [shortcutsOpen]);

  useEffect(() => {
    applyThemeMode(themeMode);
  }, [themeMode]);

  useEffect(() => {
    const finePointerMq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reducedMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let activeCard: HTMLElement | null = null;
    let rafId = 0;

    const resetCard = (card: HTMLElement | null) => {
      if (!card) return;
      card.removeAttribute('data-card-active');
      card.style.setProperty('--card-rx', '0deg');
      card.style.setProperty('--card-ry', '0deg');
      card.style.setProperty('--card-glow', '0');
    };

    const isEnabled = () => finePointerMq.matches && !reducedMotionMq.matches;

    const handlePointerMove = (e: PointerEvent) => {
      if (!isEnabled() || (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen')) {
        if (activeCard) {
          resetCard(activeCard);
          activeCard = null;
        }
        return;
      }

      const target = e.target instanceof Element ? e.target.closest<HTMLElement>('.cursor-card') : null;
      if (target !== activeCard) {
        resetCard(activeCard);
        activeCard = target;
      }

      if (!target) return;

      const { clientX, clientY } = e;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (activeCard !== target || !target.isConnected) return;
        const rect = target.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const px = Math.max(0, Math.min(rect.width, clientX - rect.left));
        const py = Math.max(0, Math.min(rect.height, clientY - rect.top));
        const nx = px / rect.width - 0.5;
        const ny = py / rect.height - 0.5;
        const maxDim = Math.max(rect.width, rect.height, 320);
        const maxTilt = Math.min(0.95, Math.max(0.3, 340 / maxDim));
        const rotateY = (nx * 2 * maxTilt).toFixed(3);
        const rotateX = (-ny * 2 * maxTilt).toFixed(3);

        target.setAttribute('data-card-active', 'true');
        target.style.setProperty('--card-mx', `${px.toFixed(1)}px`);
        target.style.setProperty('--card-my', `${py.toFixed(1)}px`);
        target.style.setProperty('--card-rx', `${rotateX}deg`);
        target.style.setProperty('--card-ry', `${rotateY}deg`);
        target.style.setProperty('--card-glow', '1');
      });
    };

    const handleClear = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      resetCard(activeCard);
      activeCard = null;
    };

    const handleMediaChange = () => {
      if (!isEnabled()) handleClear();
    };

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', handleClear);
    window.addEventListener('blur', handleClear);
    finePointerMq.addEventListener('change', handleMediaChange);
    reducedMotionMq.addEventListener('change', handleMediaChange);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      resetCard(activeCard);
      document.removeEventListener('pointermove', handlePointerMove);
      document.documentElement.removeEventListener('mouseleave', handleClear);
      window.removeEventListener('blur', handleClear);
      finePointerMq.removeEventListener('change', handleMediaChange);
      reducedMotionMq.removeEventListener('change', handleMediaChange);
    };
  }, []);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((currentUser) => {
        if (active) {
          setUser(currentUser);
          setCheckingAuth(false);
        }
      })
      .catch(() => {
        if (active) {
          setCheckingAuth(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const reloadWorkspaceData = useCallback(async () => {
    setPersistenceError(null);
    try {
      const [loadedFiles, loadedClients, loadedInvoices, loadedBookKeeping] = await Promise.all([
        fetchBillingFiles(),
        fetchClients(),
        fetchInvoices(),
        fetchBookKeepingRecords(),
      ]);
      setFiles(loadedFiles);
      setClients(loadedClients);
      setInvoices(loadedInvoices);
      setBookKeepingRecords(loadedBookKeeping);
    } catch (err) {
      setPersistenceError(
        err instanceof Error
          ? `Unable to synchronize workspace data: ${err.message}`
          : 'Unable to synchronize workspace data.'
      );
      throw err;
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setFiles([]);
      setClients([]);
      setInvoices([]);
      setBookKeepingRecords([]);
      setBookKeepingActive(false);
      setSelectedFileId(null);
      setPersistenceError(null);
      return;
    }
    let active = true;
    setLoadingFiles(true);
    setPersistenceError(null);
    Promise.all([
      fetchBillingFiles(),
      fetchClients(),
      fetchInvoices(),
      fetchBookKeepingRecords(),
    ])
      .then(([loadedFiles, loadedClients, loadedInvoices, loadedBookKeeping]) => {
        if (active) {
          setFiles(loadedFiles);
          setClients(loadedClients);
          setInvoices(loadedInvoices);
          setBookKeepingRecords(loadedBookKeeping);
          setLoadingFiles(false);
        }
      })
      .catch((err) => {
        if (active) {
          setPersistenceError(
            err instanceof Error
              ? `Data load warning: ${err.message}`
              : 'Unable to load saved billing data.'
          );
          setLoadingFiles(false);
        }
      });
    return () => {
      active = false;
    };
  }, [user]);

  const runWithUnsavedGuard = useCallback(
    (action: () => void) => {
      if (hasUnsavedChanges) {
        setPendingNavAction(() => action);
        return;
      }
      action();
    },
    [hasUnsavedChanges]
  );

  const handleToggleTheme = () => {
    setThemeMode((prev) => toggleThemeMode(prev));
  };

  const executeLogout = async () => {
    await logoutUser().catch(() => undefined);
    setUser(null);
    setFiles([]);
    setClients([]);
    setInvoices([]);
    setBookKeepingRecords([]);
    setBookKeepingActive(false);
    setSelectedFileId(null);
    setActiveTab('Billing');
    setActiveView('billing');
    setShortcutsOpen(false);
    setHasUnsavedChanges(false);
  };

  const handleLogout = () => {
    runWithUnsavedGuard(() => {
      void executeLogout();
    });
  };

  const handleFileCreated = (newFile: BillingFile) => {
    setFiles((prev) => [newFile, ...prev]);
  };

  const handleFileUpdated = (updatedFile: BillingFile) => {
    setFiles((prev) => prev.map((f) => (f.id === updatedFile.id ? updatedFile : f)));
  };

  const handleFileDeleted = (fileId: number) => {
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
    setInvoices((prev) => prev.filter((inv) => inv.fileId !== fileId));
    if (selectedFileId === fileId) {
      setSelectedFileId(null);
    }
  };

  const handleEntryAdded = (fileId: number, entry: BillingEntry) => {
    setFiles((prev) =>
      prev.map((file) =>
        file.id === fileId ? { ...file, entries: [...file.entries, entry] } : file
      )
    );
  };

  const handleEntryUpdated = (fileId: number, updated: BillingEntry) => {
    setFiles((prev) =>
      prev.map((file) =>
        file.id === fileId
          ? {
              ...file,
              entries: file.entries.map((entry) =>
                entry.id === updated.id ? updated : entry
              ),
            }
          : file
      )
    );
  };

  const handleEntryDeleted = (fileId: number, entryId: number) => {
    setFiles((prev) =>
      prev.map((file) =>
        file.id === fileId
          ? {
              ...file,
              entries: file.entries.filter((entry) => entry.id !== entryId),
            }
          : file
      )
    );
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-page text-muted flex items-center justify-center p-6 text-sm">
        Loading...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthPage
        onAuthenticated={setUser}
        themeMode={themeMode}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  const combinedTotal = calculateCombinedTotal(files);

  return (
    <div className="relative min-h-screen w-full flex flex-col bg-page text-ink">
      <div
        aria-hidden="true"
        data-testid="workspace-background"
        className="pointer-events-none select-none fixed inset-0 z-0 overflow-hidden no-print print:hidden"
      >
        <img
          src="/assets/aistudio/watermarked_img_13069819641666970019_c1b57046.jpg"
          alt=""
          className="w-full h-full object-cover object-[42%_center] sm:object-center grayscale contrast-[1.06]"
        />
        <div
          className={`absolute inset-0 ${
            themeMode === 'night' ? 'bg-black/55' : 'bg-neutral-200/32'
          }`}
        />
      </div>
      <JusticeScaleWatermark />

      <header className="relative z-30 w-full border-b border-border bg-surface no-print">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-baseline gap-4">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-ink">Legal Billing</h1>
            <span className="text-base sm:text-lg font-semibold text-muted">{user.accountName}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-pressed={themeMode === 'night'}
              aria-label={themeMode === 'night' ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              className="border border-border bg-surface text-ink px-3.5 py-1.5 text-sm font-medium cursor-pointer hover:bg-row-alt"
            >
              {themeMode === 'night' ? 'Day Mode' : 'Night Mode'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="border border-border bg-surface text-ink px-3.5 py-1.5 text-sm font-medium cursor-pointer hover:bg-row-alt"
            >
              Log Out
            </button>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="w-full px-4 sm:px-6 lg:px-8 flex flex-wrap gap-2 pb-3">
          {(['Billing', 'Amount', 'Transactions'] as NavTab[]).map((tab) => {
            const isActive =
              !bookKeepingActive &&
              (tab === 'Billing'
                ? activeTab === 'Billing' && activeView === 'billing'
                : activeTab === tab);
            return (
              <button
                key={tab}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  const alreadyOnTarget =
                    !bookKeepingActive &&
                    (tab === 'Billing'
                      ? activeTab === 'Billing' && activeView === 'billing' && selectedFileId === null
                      : activeTab === tab);
                  if (alreadyOnTarget) {
                    setShortcutsOpen(false);
                    return;
                  }
                  runWithUnsavedGuard(() => {
                    setBookKeepingActive(false);
                    setActiveTab(tab);
                    setShortcutsOpen(false);
                    if (tab === 'Billing') {
                      setActiveView('billing');
                      setSelectedFileId(null);
                    }
                  });
                }}
                className={`border px-4 py-1.5 text-sm font-medium cursor-pointer ${
                  isActive
                    ? 'border-accent bg-accent text-accent-ink hover:bg-accent-hover'
                    : 'border-border bg-surface text-ink hover:bg-row-alt'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </nav>
        <nav
          aria-label="Kumulsoft section shortcuts"
          className="w-full px-4 sm:px-6 lg:px-8 flex flex-wrap items-center gap-2 py-2.5 border-t border-border"
        >
          {(() => {
            const activeShortcut = bookKeepingActive
              ? { label: 'Book-Keeping' }
              : activeTab === 'Billing' && selectedFileId === null
                ? KUMULSOFT_SHORTCUT_BUTTONS.find((item) => item.type === activeView)
                : undefined;
            return (
              <div ref={shortcutsMenuRef} className="relative inline-block">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={shortcutsOpen}
                  onClick={() => setShortcutsOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-2 border px-3.5 py-1.5 text-xs sm:text-sm font-medium cursor-pointer ${
                    activeShortcut || shortcutsOpen
                      ? 'border-accent bg-accent text-accent-ink hover:bg-accent-hover'
                      : 'border-border bg-input text-ink hover:bg-row-alt'
                  }`}
                >
                  <span>{activeShortcut ? `Options: ${activeShortcut.label}` : 'Options'}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`w-4 h-4 transition-transform duration-150 ${
                      shortcutsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {shortcutsOpen && (
                  <div
                    role="menu"
                    aria-label="Section navigation menu"
                    className="absolute left-0 top-full mt-1.5 z-50 min-w-56 border border-border solid-dropdown-surface shadow-[0_8px_22px_-2px_rgba(0,0,0,0.18)] py-1 flex flex-col"
                  >
                    {KUMULSOFT_SHORTCUT_BUTTONS.map((item) => {
                      const isSelected =
                        !bookKeepingActive &&
                        activeTab === 'Billing' &&
                        activeView === item.type &&
                        selectedFileId === null;
                      return (
                        <button
                          key={item.type}
                          type="button"
                          role="menuitem"
                          aria-current={isSelected ? 'page' : undefined}
                          onClick={() => {
                            setShortcutsOpen(false);
                            if (isSelected) return;
                            runWithUnsavedGuard(() => {
                              setBookKeepingActive(false);
                              setActiveTab('Billing');
                              setActiveView(item.type);
                              setSelectedFileId(null);
                              setShortcutCommand({ type: item.type, nonce: Date.now() });
                            });
                          }}
                          className={`w-full text-left px-3.5 py-2 text-xs sm:text-sm font-medium cursor-pointer ${
                            isSelected
                              ? 'bg-accent text-accent-ink hover:bg-accent-hover'
                              : 'text-ink hover:bg-row-alt'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      role="menuitem"
                      aria-current={bookKeepingActive ? 'page' : undefined}
                      onClick={() => {
                        setShortcutsOpen(false);
                        if (bookKeepingActive) return;
                        runWithUnsavedGuard(() => {
                          setBookKeepingActive(true);
                        });
                      }}
                      className={`w-full text-left px-3.5 py-2 text-xs sm:text-sm font-medium cursor-pointer ${
                        bookKeepingActive
                          ? 'bg-accent text-accent-ink hover:bg-accent-hover'
                          : 'text-ink hover:bg-row-alt'
                      }`}
                    >
                      Book-Keeping
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
        </nav>
      </header>

      <main className="relative z-10 w-full flex-1 flex flex-col px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-4">
        {(storageWarning || persistenceError) && (
          <div
            role="alert"
            data-testid="storage-persistence-warning"
            className="border border-accent bg-surface px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-ink no-print"
          >
            <span>{persistenceError || storageWarning}</span>
            <div className="flex items-center gap-2">
              {persistenceError && (
                <button
                  type="button"
                  onClick={() => void reloadWorkspaceData().catch(() => undefined)}
                  className="border border-border bg-input text-ink px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-row-alt"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setPersistenceError(null);
                  setStorageWarning(null);
                  reportStorageError(null);
                }}
                className="border border-border bg-surface text-ink px-2.5 py-1 text-xs cursor-pointer hover:bg-row-alt"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {loadingFiles ? (
          <div className="text-sm sm:text-base text-muted">Loading billing files...</div>
        ) : (
          <ErrorBoundary
            title="Unable to render active workspace view."
            resetKey={`${bookKeepingActive ? 'book-keeping' : activeTab}-${activeView}-${selectedFileId ?? 'none'}`}
            onReset={() => {
              setBookKeepingActive(false);
              setSelectedFileId(null);
              setActiveTab('Billing');
              setActiveView('billing');
            }}
          >
            {bookKeepingActive ? (
              <BookKeepingView
                records={bookKeepingRecords}
                files={files}
                clients={clients}
                accountName={user.accountName}
                onRecordsChange={setBookKeepingRecords}
                onDirtyChange={setHasUnsavedChanges}
              />
            ) : activeTab === 'Billing' ? (
              <BillingWorkspace
                files={files}
                clients={clients}
                invoices={invoices}
                accountName={user.accountName}
                activeView={activeView}
                selectedFileId={selectedFileId}
                shortcutCommand={shortcutCommand}
                onDirtyChange={setHasUnsavedChanges}
                onNavigateView={(view) => {
                  setSelectedFileId(null);
                  setActiveView(view);
                }}
                onSelectFile={setSelectedFileId}
                onFileCreated={handleFileCreated}
                onFileUpdated={handleFileUpdated}
                onFileDeleted={handleFileDeleted}
                onFilesReplaced={setFiles}
                onClientsChange={setClients}
                onInvoicesChange={setInvoices}
                onRefreshWorkspace={reloadWorkspaceData}
                onEntryAdded={handleEntryAdded}
                onEntryUpdated={handleEntryUpdated}
                onEntryDeleted={handleEntryDeleted}
              />
            ) : activeTab === 'Amount' ? (
              <MinimalTotalView
                title="Amount"
                combinedTotal={combinedTotal}
                files={files}
                invoices={invoices}
                selectedFileId={selectedFileId}
                onSelectFile={setSelectedFileId}
              />
            ) : (
              <MinimalTotalView
                title="Transactions"
                combinedTotal={combinedTotal}
                files={files}
                invoices={invoices}
                selectedFileId={selectedFileId}
                onSelectFile={setSelectedFileId}
              />
            )}
          </ErrorBoundary>
        )}
      </main>

      <ConfirmDialog
        open={pendingNavAction !== null}
        title="Unsaved Changes"
        message="You have unsaved edits in the current form. Leave anyway and discard those unsaved changes?"
        confirmLabel="Discard & Leave"
        cancelLabel="Stay Here"
        destructive
        onCancel={() => setPendingNavAction(null)}
        onConfirm={() => {
          const fn = pendingNavAction;
          setPendingNavAction(null);
          setHasUnsavedChanges(false);
          fn?.();
        }}
      />
    </div>
  );
}

