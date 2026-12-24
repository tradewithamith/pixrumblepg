import { playgama, type PlaygamaStorageType } from '../playgama';

export interface StorageLoadResult<T> {
  ok: boolean;
  found: boolean;
  source: PlaygamaStorageType | 'standalone_fallback';
  value: T | null;
  error?: string;
}

export async function loadStateDetailed<T>(key: string): Promise<StorageLoadResult<T>> {
  const res = await playgama.getStorageValues([key]);
  if (!res.ok) {
    return {
      ok: false,
      found: false,
      source: res.source,
      value: null,
      error: res.error,
    };
  }
  const raw = res.values[0];
  if (raw === null || raw === undefined) {
    return {
      ok: true,
      found: false,
      source: res.source,
      value: null,
    };
  }
  try {
    return {
      ok: true,
      found: true,
      source: res.source,
      value: JSON.parse(raw) as T,
    };
  } catch {
    return {
      ok: false,
      found: true,
      source: res.source,
      value: null,
      error: 'Malformed JSON payload in storage',
    };
  }
}

export async function loadState<T>(key: string, defaultValue: T): Promise<T> {
  const res = await loadStateDetailed<T>(key);
  if (!res.ok || !res.found || res.value === null) return defaultValue;
  return res.value;
}

export async function saveState(key: string, value: unknown): Promise<boolean> {
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return false;
  }
  const res = await playgama.setStorageValues([key], [serialized]);
  return res.ok;
}

export function registerAutoSave(
  getSnapshot: () => Record<string, unknown>,
  options?: { intervalMs?: number; onFlush?: (key: string, value: unknown) => Promise<boolean> | void },
): () => void {
  const intervalMs = Math.max(1000, options?.intervalMs ?? 15000);
  const flush = () => {
    try {
      const snap = getSnapshot();
      for (const [key, val] of Object.entries(snap)) {
        if (options?.onFlush) {
          void options.onFlush(key, val);
        } else {
          void saveState(key, val);
        }
      }
    } catch {
      // Ignore snapshot errors
    }
  };

  const timer = typeof window !== 'undefined' ? window.setInterval(flush, intervalMs) : null;
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
  }

  return () => {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearInterval(timer);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
    }
  };
}

export function setTouchControls(_config: unknown): void {
  // No-op: the game provides its own custom virtual thumbstick and skill buttons.
}
