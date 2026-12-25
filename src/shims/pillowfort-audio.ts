export interface AudioManagerOptions {
  bgmVolume?: number;
  sfxVolume?: number;
  muteStorageKey?: string;
  initialMuted?: boolean;
  defaultSfxMinGapMs?: number;
}

export interface PlayBgmOptions {
  loop?: boolean;
  volume?: number;
  fadeMs?: number;
}

export interface PlaySfxOptions {
  volume?: number;
  rate?: number;
  jitter?: number;
}

export interface LoadResult {
  loaded: string[];
  failed: string[];
}

export interface AudioManager {
  readonly context: AudioContext | null;
  load(tracks: Record<string, string>): Promise<LoadResult>;
  unlock(): Promise<void>;
  playBgm(key: string, opts?: PlayBgmOptions): void;
  playSfx(key: string, opts?: PlaySfxOptions): void;
  setBgmVolume(v: number): void;
  setSfxVolume(v: number): void;
  isMuted(): boolean;
  setMuted(muted: boolean, persist?: boolean): void;
  dispose(): void;
}

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

function isContextBlocked(c: AudioContext | null): boolean {
  if (!c) return false;
  const state = c.state as string;
  return state === 'suspended' || state === 'interrupted';
}

function hintPlaybackAudioSession(): void {
  try {
    const nav = typeof navigator !== 'undefined'
      ? (navigator as Navigator & { audioSession?: { type?: string } })
      : undefined;
    if (nav?.audioSession && nav.audioSession.type !== 'playback') {
      nav.audioSession.type = 'playback';
    }
  } catch {
    // Ignore unsupported audioSession APIs
  }
}

export function createAudio(options: AudioManagerOptions = {}): AudioManager {
  let bgmVol = clamp01(options.bgmVolume ?? 0.35);
  let sfxVol = clamp01(options.sfxVolume ?? 0.65);
  const minGapMs = options.defaultSfxMinGapMs ?? 32;

  let muted = Boolean(options.initialMuted);

  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let bgmGain: GainNode | null = null;
  let sfxGain: GainNode | null = null;
  let bgmSource: AudioBufferSourceNode | null = null;
  let pendingBgm: { key: string; opts?: PlayBgmOptions } | null = null;
  let silentBuffer: AudioBuffer | null = null;
  let stateChangeHandler: (() => void) | null = null;
  let disposed = false;

  const buffers = new Map<string, AudioBuffer>();
  const lastSfxAt = new Map<string, number>();

  const playSilentUnlockBuffer = (c: AudioContext) => {
    try {
      if (!silentBuffer) {
        silentBuffer = c.createBuffer(1, 1, 22050);
      }
      const source = c.createBufferSource();
      source.buffer = silentBuffer;
      source.connect(c.destination);
      source.start(0);
    } catch {
      // Ignore silent unlock failures in restricted contexts
    }
  };

  const ensureContext = (): AudioContext | null => {
    if (disposed || typeof window === 'undefined') return null;
    if (ctx) return ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      hintPlaybackAudioSession();
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      bgmGain = ctx.createGain();
      sfxGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 1;
      bgmGain.gain.value = bgmVol;
      sfxGain.gain.value = sfxVol;
      bgmGain.connect(masterGain);
      sfxGain.connect(masterGain);
      masterGain.connect(ctx.destination);
      stateChangeHandler = () => {
        if (disposed || !ctx) return;
        if (ctx.state === 'running' && pendingBgm && buffers.has(pendingBgm.key)) {
          startBgmBuffer(pendingBgm.key, pendingBgm.opts);
        }
      };
      ctx.addEventListener?.('statechange', stateChangeHandler);
      return ctx;
    } catch {
      return null;
    }
  };

  const startBgmBuffer = (key: string, opts?: PlayBgmOptions) => {
    const c = ensureContext();
    const buffer = buffers.get(key);
    if (!c || !bgmGain || !buffer || disposed || c.state !== 'running') {
      pendingBgm = { key, opts };
      return;
    }
    if (bgmSource) {
      try {
        bgmSource.stop();
        bgmSource.disconnect();
      } catch {
        // Ignore already-stopped source
      }
      bgmSource = null;
    }
    const source = c.createBufferSource();
    source.buffer = buffer;
    source.loop = opts?.loop ?? true;
    const trackGain = c.createGain();
    const targetVol = clamp01(opts?.volume ?? 1);
    const fadeSec = Math.max(0, (opts?.fadeMs ?? 0) / 1000);
    if (fadeSec > 0) {
      trackGain.gain.setValueAtTime(0, c.currentTime);
      trackGain.gain.linearRampToValueAtTime(targetVol, c.currentTime + fadeSec);
    } else {
      trackGain.gain.value = targetVol;
    }
    source.connect(trackGain);
    trackGain.connect(bgmGain);
    source.start(0);
    bgmSource = source;
    pendingBgm = null;
  };

  return {
    get context() {
      return ctx;
    },
    async load(tracks: Record<string, string>): Promise<LoadResult> {
      const loaded: string[] = [];
      const failed: string[] = [];
      const c = ensureContext();
      if (!c) {
        return { loaded, failed: Object.keys(tracks) };
      }
      await Promise.all(
        Object.entries(tracks).map(async ([key, url]) => {
          try {
            const resp = await fetch(url);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const data = await resp.arrayBuffer();
            const audioBuf = await c.decodeAudioData(data);
            if (!disposed) {
              buffers.set(key, audioBuf);
              loaded.push(key);
            }
          } catch {
            failed.push(key);
          }
        }),
      );
      if (!disposed && pendingBgm && buffers.has(pendingBgm.key) && c.state === 'running') {
        startBgmBuffer(pendingBgm.key, pendingBgm.opts);
      }
      return { loaded, failed };
    },
    async unlock(): Promise<void> {
      hintPlaybackAudioSession();
      const c = ensureContext();
      if (!c || disposed) return;
      const blocked = isContextBlocked(c);
      // Trigger resume and silent 1-sample buffer synchronously inside the user gesture stack (required on iOS Safari)
      let resumePromise: Promise<void> | null = null;
      if (blocked) {
        try {
          resumePromise = c.resume();
        } catch {
          resumePromise = null;
        }
      }
      if (blocked || !bgmSource) {
        playSilentUnlockBuffer(c);
      }
      if (resumePromise) {
        try {
          await resumePromise;
        } catch {
          // Will retry on next user gesture
        }
      }
      if (!disposed && pendingBgm && buffers.has(pendingBgm.key) && c.state === 'running') {
        startBgmBuffer(pendingBgm.key, pendingBgm.opts);
      }
    },
    playBgm(key: string, opts?: PlayBgmOptions): void {
      if (disposed) return;
      startBgmBuffer(key, opts);
    },
    playSfx(key: string, opts?: PlaySfxOptions): void {
      if (disposed || muted) return;
      const c = ctx;
      const buffer = buffers.get(key);
      if (!c || !sfxGain || !buffer || c.state !== 'running') return;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const prev = lastSfxAt.get(key);
      if (prev !== undefined && now - prev < minGapMs) return;
      lastSfxAt.set(key, now);

      const source = c.createBufferSource();
      source.buffer = buffer;
      const baseRate = opts?.rate ?? 1;
      const jitter = opts?.jitter ?? 0;
      const rate = jitter > 0 ? baseRate + (Math.random() * 2 - 1) * jitter : baseRate;
      source.playbackRate.value = Math.max(0.5, Math.min(2.0, rate));

      const g = c.createGain();
      g.gain.value = clamp01(opts?.volume ?? 0.65);
      source.connect(g);
      g.connect(sfxGain);
      source.start(0);
    },
    setBgmVolume(v: number): void {
      bgmVol = clamp01(v);
      if (bgmGain) bgmGain.gain.value = bgmVol;
    },
    setSfxVolume(v: number): void {
      sfxVol = clamp01(v);
      if (sfxGain) sfxGain.gain.value = sfxVol;
    },
    isMuted(): boolean {
      return muted;
    },
    setMuted(nextMuted: boolean, _persist = false): void {
      muted = Boolean(nextMuted);
      if (masterGain) masterGain.gain.value = muted ? 0 : 1;
    },
    dispose(): void {
      disposed = true;
      pendingBgm = null;
      silentBuffer = null;
      if (bgmSource) {
        try {
          bgmSource.stop();
          bgmSource.disconnect();
        } catch {
          // Ignore cleanup errors
        }
        bgmSource = null;
      }
      buffers.clear();
      if (ctx) {
        if (stateChangeHandler) {
          ctx.removeEventListener?.('statechange', stateChangeHandler);
          stateChangeHandler = null;
        }
        void ctx.close().catch(() => {});
        ctx = null;
      }
      masterGain = null;
      bgmGain = null;
      sfxGain = null;
    },
  };
}
