export async function loadState<T>(key: string, defaultValue: T): Promise<T> {
  try {
    if (typeof localStorage === 'undefined') return defaultValue;
    const raw = localStorage.getItem(key);
    if (raw === null) return defaultValue;
    return JSON.parse(raw) as T;
  } catch {
    return defaultValue;
  }
}

export async function saveState(key: string, value: unknown): Promise<void> {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or iframe restriction errors
  }
}

export function registerAutoSave(
  getSnapshot: () => Record<string, unknown>,
  options?: { intervalMs?: number },
): () => void {
  const intervalMs = Math.max(1000, options?.intervalMs ?? 15000);
  const flush = () => {
    try {
      const snap = getSnapshot();
      for (const [key, val] of Object.entries(snap)) {
        void saveState(key, val);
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
