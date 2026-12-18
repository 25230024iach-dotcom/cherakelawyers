export type ThemeMode = 'day' | 'night';

export const THEME_STORAGE_KEY = 'lb_theme';

export interface StorageHealthStatus {
  available: boolean;
  nearCapacity: boolean;
  usageRatio: number | null;
  usedBytes: number | null;
  quotaBytes: number | null;
  error: string | null;
}

const STORAGE_WARNING_THRESHOLD = 0.85;
const MIN_FREE_BYTES_THRESHOLD = 5 * 1024 * 1024;

let lastStorageError: string | null = null;
const storageListeners = new Set<(err: string | null) => void>();

export function subscribeStorageErrors(listener: (err: string | null) => void): () => void {
  storageListeners.add(listener);
  return () => {
    storageListeners.delete(listener);
  };
}

export function getLastStorageError(): string | null {
  return lastStorageError;
}

export function reportStorageError(message: string | null): void {
  lastStorageError = message;
  for (const listener of storageListeners) {
    listener(message);
  }
}

export function parseThemeMode(value: unknown): ThemeMode {
  return value === 'night' ? 'night' : 'day';
}

export function toggleThemeMode(mode: ThemeMode): ThemeMode {
  return mode === 'night' ? 'day' : 'night';
}

export function getInitialThemeMode(): ThemeMode {
  if (typeof window === 'undefined') {
    return 'day';
  }
  try {
    return parseThemeMode(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch (err) {
    reportStorageError(
      err instanceof Error
        ? `Browser storage read warning: ${err.message}`
        : 'Unable to read theme preference from browser storage.'
    );
    return 'day';
  }
}

export function applyThemeMode(mode: ThemeMode): boolean {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('night-mode', mode === 'night');
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
      return true;
    } catch (err) {
      reportStorageError(
        err instanceof Error
          ? `Browser storage write failed (${err.name}): theme preference could not be saved.`
          : 'Browser storage write failed: theme preference could not be saved.'
      );
      return false;
    }
  }
  return true;
}

export async function checkBrowserStorageHealth(
  storageOverride?: Pick<Storage, 'setItem' | 'getItem' | 'removeItem'>,
  estimateOverride?: () => Promise<{ usage?: number; quota?: number }>
): Promise<StorageHealthStatus> {
  let available = true;
  let error: string | null = null;
  const probeKey = '__lb_storage_health_probe__';

  const storage =
    storageOverride ?? (typeof window !== 'undefined' ? window.localStorage : undefined);

  if (storage) {
    try {
      storage.setItem(probeKey, 'ok');
      const readBack = storage.getItem(probeKey);
      storage.removeItem(probeKey);
      if (readBack !== 'ok') {
        available = false;
        error = 'Browser storage read-back verification failed.';
      }
    } catch (err) {
      available = false;
      error =
        err instanceof Error
          ? `Browser storage unavailable or full (${err.message}).`
          : 'Browser storage is unavailable or full.';
    }
  }

  let usedBytes: number | null = null;
  let quotaBytes: number | null = null;
  let usageRatio: number | null = null;
  let nearCapacity = !available;

  try {
    const estimator =
      estimateOverride ??
      (typeof navigator !== 'undefined' && navigator.storage?.estimate
        ? () => navigator.storage.estimate()
        : null);
    if (estimator) {
      const est = await estimator();
      if (
        typeof est.usage === 'number' &&
        typeof est.quota === 'number' &&
        est.quota > 0
      ) {
        usedBytes = est.usage;
        quotaBytes = est.quota;
        usageRatio = est.usage / est.quota;
        const remaining = est.quota - est.usage;
        if (usageRatio >= STORAGE_WARNING_THRESHOLD || remaining < MIN_FREE_BYTES_THRESHOLD) {
          nearCapacity = true;
        }
      }
    }
  } catch {
    // Ignore storage.estimate() failures when localStorage probe succeeded
  }

  return {
    available,
    nearCapacity,
    usageRatio,
    usedBytes,
    quotaBytes,
    error,
  };
}

