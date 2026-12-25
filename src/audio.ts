import { createAudio, type AudioManager } from '@pillowfort/web-kit/audio';

const TRACKS = {
  bgm: 'assets/audio/bgm_arena.mp3',
  fire_pulse: 'assets/audio/sfx_fire_pulse.wav',
  fire_scatter: 'assets/audio/sfx_fire_scatter.wav',
  fire_katana: 'assets/audio/sfx_fire_katana.wav',
  hit: 'assets/audio/sfx_hit.wav',
  kill: 'assets/audio/sfx_kill.wav',
  dash: 'assets/audio/sfx_dash.wav',
  skill_nova: 'assets/audio/sfx_skill_nova.wav',
  skill_blade: 'assets/audio/sfx_skill_blade.wav',
  xp: 'assets/audio/sfx_xp.wav',
  coin: 'assets/audio/sfx_coin.wav',
  levelup: 'assets/audio/sfx_levelup.wav',
  hurt: 'assets/audio/sfx_hurt.wav',
  ui: 'assets/audio/sfx_ui.wav',
} as const;

type TrackKey = keyof typeof TRACKS;

const ALL_TRACK_KEYS = Object.keys(TRACKS) as TrackKey[];
const SFX_POOL_SIZE = 4;
const SFX_MIN_GAP_MS = 32;

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

function detectFileProtocol(): boolean {
  try {
    return typeof window !== 'undefined' && window.location?.protocol === 'file:';
  } catch {
    return false;
  }
}

function isContextBlocked(ctx: AudioContext | null): boolean {
  if (!ctx) return false;
  const state = ctx.state as string;
  return state === 'suspended' || state === 'interrupted';
}

export class GameAudio {
  private mgr: AudioManager;
  private readonly isFileProtocol: boolean;
  private readonly fallbackKeys = new Set<TrackKey>();
  private readonly htmlSfxPools = new Map<TrackKey, HTMLAudioElement[]>();
  private readonly htmlSfxCursor = new Map<TrackKey, number>();
  private readonly lastFallbackSfxAt = new Map<TrackKey, number>();
  private htmlBgm: HTMLAudioElement | null = null;
  private htmlBgmPlaying = false;

  private loaded = false;
  private disposed = false;
  private userUnlocked = false;
  private bgmRequested = false;
  private webAudioBgmStarted = false;
  private bgmVol = 0.34;
  private sfxVol = 0.65;
  private userMuted = false;
  private externalMuted = false;
  private adMuted = false;
  private hiddenMuted = false;
  private readonly gestureAbort = new AbortController();
  private readonly onUserMuteChange?: (muted: boolean) => void;

  constructor(
    bgmVolume = 0.34,
    sfxVolume = 0.65,
    options?: { initialMuted?: boolean; onUserMuteChange?: (muted: boolean) => void },
  ) {
    this.bgmVol = clamp01(bgmVolume);
    this.sfxVol = clamp01(sfxVolume);
    this.isFileProtocol = detectFileProtocol();
    this.onUserMuteChange = options?.onUserMuteChange;
    const initialMuted = Boolean(options?.initialMuted);

    this.mgr = createAudio({
      bgmVolume: this.bgmVol,
      sfxVolume: this.sfxVol,
      initialMuted,
      defaultSfxMinGapMs: SFX_MIN_GAP_MS,
    });
    this.userMuted = initialMuted;

    // On file:// protocol, fetch() is blocked by browser CORS policies.
    // Route all tracks directly to HTMLAudioElement to avoid CORS errors.
    if (this.isFileProtocol) {
      for (const key of ALL_TRACK_KEYS) {
        this.fallbackKeys.add(key);
      }
    }

    this.attachGestureListeners();
  }

  private attachGestureListeners(): void {
    if (typeof window === 'undefined' || !window.addEventListener) return;
    const onGesture = () => {
      if (this.disposed) return;
      if (this.adMuted || this.hiddenMuted) {
        this.userUnlocked = true;
        this.bgmRequested = true;
        return;
      }
      const needsWebAudio = this.fallbackKeys.size < ALL_TRACK_KEYS.length;
      const webAudioBlocked = needsWebAudio && (!this.mgr.context || isContextBlocked(this.mgr.context));
      const webAudioNeedsBgm = !this.fallbackKeys.has('bgm') && !this.webAudioBgmStarted;
      const fallbackNeedsPlay =
        this.fallbackKeys.has('bgm') && !this.isMuted() && (!this.htmlBgm || this.htmlBgm.paused);
      if (
        this.userUnlocked &&
        this.bgmRequested &&
        !webAudioBlocked &&
        !webAudioNeedsBgm &&
        !fallbackNeedsPlay
      ) {
        return;
      }
      this.unlockAndPlayBgm();
    };
    const opts: AddEventListenerOptions = {
      capture: true,
      passive: true,
      signal: this.gestureAbort.signal,
    };
    window.addEventListener('pointerdown', onGesture, opts);
    window.addEventListener('pointerup', onGesture, opts);
    window.addEventListener('keydown', onGesture, opts);
    window.addEventListener('click', onGesture, opts);
    window.addEventListener('touchstart', onGesture, opts);
    window.addEventListener('touchend', onGesture, opts);
  }

  private maybeDetachGestureListeners(): void {
    // Keep lightweight passive gesture listeners active until dispose() so
    // iOS Safari 'interrupted' AudioContexts can recover on the next tap.
  }

  private ensureHtmlBgm(): HTMLAudioElement | null {
    if (this.disposed || typeof Audio === 'undefined') return null;
    if (this.htmlBgm) return this.htmlBgm;
    try {
      const el = new Audio(TRACKS.bgm);
      el.loop = true;
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
      el.muted = this.isMuted();
      el.volume = this.isMuted() ? 0 : this.bgmVol;
      this.htmlBgm = el;
      return el;
    } catch {
      return null;
    }
  }

  private startHtmlBgm(): void {
    if (this.disposed || !this.bgmRequested) return;
    const el = this.ensureHtmlBgm();
    if (!el) return;

    const muted = this.isMuted();
    el.loop = true;
    el.muted = muted;
    el.volume = muted ? 0 : this.bgmVol;

    if (muted) {
      if (!el.paused) {
        el.pause();
      }
      this.htmlBgmPlaying = false;
      return;
    }

    if (!el.paused) {
      this.htmlBgmPlaying = true;
      this.maybeDetachGestureListeners();
      return;
    }

    try {
      const p = el.play();
      if (p && typeof p.then === 'function') {
        void p
          .then(() => {
            if (!this.disposed && !this.isMuted()) {
              this.htmlBgmPlaying = true;
              this.maybeDetachGestureListeners();
            }
          })
          .catch(() => {
            // Autoplay blocked before gesture; next gesture listener will retry
            this.htmlBgmPlaying = false;
          });
      } else {
        this.htmlBgmPlaying = true;
        this.maybeDetachGestureListeners();
      }
    } catch {
      this.htmlBgmPlaying = false;
    }
  }

  private ensureHtmlSfxPool(key: TrackKey): HTMLAudioElement[] {
    const existing = this.htmlSfxPools.get(key);
    if (existing) return existing;
    const pool: HTMLAudioElement[] = [];
    if (typeof Audio !== 'undefined') {
      const url = TRACKS[key];
      for (let i = 0; i < SFX_POOL_SIZE; i++) {
        try {
          const el = new Audio(url);
          el.preload = 'auto';
          el.setAttribute('playsinline', '');
          el.setAttribute('webkit-playsinline', '');
          pool.push(el);
        } catch {
          break;
        }
      }
    }
    this.htmlSfxPools.set(key, pool);
    return pool;
  }

  private playHtmlSfx(
    key: TrackKey,
    opts?: { volume?: number; rate?: number; jitter?: number },
  ): void {
    if (this.disposed || this.isMuted()) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this.lastFallbackSfxAt.get(key);
    if (prev !== undefined && now - prev < SFX_MIN_GAP_MS) return;
    this.lastFallbackSfxAt.set(key, now);

    const pool = this.ensureHtmlSfxPool(key);
    if (pool.length === 0) return;

    let chosen: HTMLAudioElement | null = null;
    for (let i = 0; i < pool.length; i++) {
      if (pool[i].paused || pool[i].ended) {
        chosen = pool[i];
        break;
      }
    }
    if (!chosen) {
      const idx = (this.htmlSfxCursor.get(key) ?? 0) % pool.length;
      this.htmlSfxCursor.set(key, idx + 1);
      chosen = pool[idx];
    }

    const perPlayVol = clamp01(opts?.volume ?? 0.65);
    const baseRate = opts?.rate ?? 1.0;
    const jitter = opts?.jitter ?? 0.08;
    const rate =
      jitter > 0
        ? Math.max(0.5, Math.min(2.0, baseRate + (Math.random() * 2 - 1) * jitter))
        : Math.max(0.5, Math.min(2.0, baseRate));

    try {
      chosen.muted = false;
      chosen.volume = clamp01(this.sfxVol * perPlayVol);
      chosen.playbackRate = rate;
      if ('preservesPitch' in chosen) {
        (chosen as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = false;
      }
      if (chosen.readyState >= 1) {
        chosen.currentTime = 0;
      }
      const p = chosen.play();
      if (p && typeof p.catch === 'function') {
        void p.catch(() => {
          // Ignore autoplay rejection before user gesture
        });
      }
    } catch {
      // Ignore playback errors in restricted environments
    }
  }

  private applyEffectiveMute(): void {
    const effective = this.isMuted();
    if (this.mgr.isMuted() !== effective) {
      this.mgr.setMuted(effective, false);
    }
    if (this.htmlBgm) {
      this.htmlBgm.muted = effective;
      this.htmlBgm.volume = effective ? 0 : this.bgmVol;
      if (effective) {
        if (!this.htmlBgm.paused) {
          this.htmlBgm.pause();
        }
        this.htmlBgmPlaying = false;
      } else if (this.bgmRequested && this.userUnlocked && this.fallbackKeys.has('bgm')) {
        this.startHtmlBgm();
      }
    }
  }

  public async preload(): Promise<void> {
    if (this.loaded || this.disposed) return;
    this.loaded = true;

    if (this.isFileProtocol) {
      this.ensureHtmlBgm();
      return;
    }

    try {
      const result = await this.mgr.load(TRACKS);
      if (this.disposed) return;
      for (const failedKey of result.failed) {
        if (failedKey in TRACKS) {
          this.fallbackKeys.add(failedKey as TrackKey);
        }
      }
      if (this.fallbackKeys.has('bgm')) {
        this.ensureHtmlBgm();
        if (this.bgmRequested && this.userUnlocked) {
          this.startHtmlBgm();
        }
      }
    } catch {
      // Fall back to HTMLAudioElement for all tracks if fetch/WebAudio load throws
      for (const key of ALL_TRACK_KEYS) {
        this.fallbackKeys.add(key);
      }
      this.ensureHtmlBgm();
      if (this.bgmRequested && this.userUnlocked) {
        this.startHtmlBgm();
      }
    }
  }

  public unlockAndPlayBgm(): void {
    if (this.disposed) return;
    this.userUnlocked = true;
    this.bgmRequested = true;

    const usesWebAudio = this.fallbackKeys.size < ALL_TRACK_KEYS.length;
    if (usesWebAudio && !this.adMuted && !this.hiddenMuted) {
      void this.mgr.unlock().then(() => {
        if (this.disposed) return;
        if (this.fallbackKeys.has('bgm')) {
          this.startHtmlBgm();
        } else {
          this.maybeDetachGestureListeners();
        }
      });
    }

    if (this.fallbackKeys.has('bgm')) {
      this.startHtmlBgm();
    } else if (!this.webAudioBgmStarted) {
      this.webAudioBgmStarted = true;
      // Bus gain already applies this.bgmVol, so pass 1.0 here to avoid quadratic attenuation
      this.mgr.playBgm('bgm', { loop: true, volume: 1.0, fadeMs: 350 });
    }

    this.applyEffectiveMute();
  }

  public setBgmVolume(v: number): void {
    this.bgmVol = clamp01(v);
    this.mgr.setBgmVolume(this.bgmVol);
    if (this.htmlBgm) {
      this.htmlBgm.volume = this.isMuted() ? 0 : this.bgmVol;
    }
  }

  public setSfxVolume(v: number): void {
    this.sfxVol = clamp01(v);
    this.mgr.setSfxVolume(this.sfxVol);
  }

  public playSfx(
    key: TrackKey,
    opts?: { volume?: number; rate?: number; jitter?: number },
  ): void {
    if (this.disposed || key === 'bgm') return;
    if (this.isMuted()) return;

    if (this.fallbackKeys.has(key)) {
      this.playHtmlSfx(key, opts);
      return;
    }

    const sfxOpts = {
      volume: opts?.volume ?? 0.65,
      rate: opts?.rate ?? 1.0,
      jitter: opts?.jitter ?? 0.08,
    };

    const ctx = this.mgr.context;
    if (!ctx || isContextBlocked(ctx)) {
      if (!this.adMuted && !this.hiddenMuted) {
        void this.mgr.unlock().then(() => {
          if (!this.disposed && !this.isMuted() && !this.fallbackKeys.has(key)) {
            this.mgr.playSfx(key, sfxOpts);
          }
        });
      }
      return;
    }

    // Bus gain already applies this.sfxVol, so pass per-SFX relative gain directly
    this.mgr.playSfx(key, sfxOpts);
  }

  public toggleMute(): boolean {
    this.userMuted = !this.userMuted;
    this.mgr.setMuted(this.isMuted(), false);
    this.onUserMuteChange?.(this.userMuted);
    this.applyEffectiveMute();
    return this.isMuted();
  }

  public isUserMuted(): boolean {
    return this.userMuted;
  }

  /**
   * Used by Playgama Bridge audio state changes so platform mutes never overwrite user preference.
   */
  public setExternalMute(muted: boolean): void {
    this.externalMuted = muted;
    this.applyEffectiveMute();
  }

  /**
   * Used while an interstitial or rewarded advertisement is displayed.
   */
  public setAdMuted(muted: boolean): void {
    this.adMuted = muted;
    this.applyEffectiveMute();
    const ctx = this.mgr.context;
    if (ctx) {
      if (muted && ctx.state === 'running') {
        void ctx.suspend().catch(() => {});
      } else if (!muted && isContextBlocked(ctx) && !this.isMuted()) {
        void ctx.resume().catch(() => {});
      }
    }
  }

  /**
   * Used by visibilitychange to silence audio when tab/app goes to background.
   */
  public setVisibilityMuted(hidden: boolean): void {
    this.hiddenMuted = hidden;
    this.applyEffectiveMute();
    const ctx = this.mgr.context;
    if (ctx) {
      if (hidden && ctx.state === 'running') {
        void ctx.suspend().catch(() => {});
      } else if (!hidden && isContextBlocked(ctx) && !this.isMuted()) {
        void ctx.resume().catch(() => {});
      }
    }
  }

  public isMuted(): boolean {
    return this.userMuted || this.externalMuted || this.adMuted || this.hiddenMuted;
  }

  public getStatus(): {
    mode: 'html' | 'webaudio' | 'hybrid';
    isFileProtocol: boolean;
    unlocked: boolean;
    bgmRequested: boolean;
    bgmPlaying: boolean;
    muted: boolean;
    userMuted: boolean;
    fallbackCount: number;
  } {
    const fallbackCount = this.fallbackKeys.size;
    const mode =
      fallbackCount === ALL_TRACK_KEYS.length
        ? 'html'
        : fallbackCount === 0
          ? 'webaudio'
          : 'hybrid';
    const bgmPlaying = this.fallbackKeys.has('bgm')
      ? this.htmlBgmPlaying && !!this.htmlBgm && !this.htmlBgm.paused
      : this.webAudioBgmStarted && this.mgr.context?.state === 'running' && !this.isMuted();
    return {
      mode,
      isFileProtocol: this.isFileProtocol,
      unlocked: this.userUnlocked,
      bgmRequested: this.bgmRequested,
      bgmPlaying,
      muted: this.isMuted(),
      userMuted: this.userMuted,
      fallbackCount,
    };
  }

  public dispose(): void {
    this.disposed = true;
    this.gestureAbort.abort();
    if (this.htmlBgm) {
      try {
        this.htmlBgm.pause();
        this.htmlBgm.src = '';
      } catch {
        // Ignore cleanup errors
      }
      this.htmlBgm = null;
      this.htmlBgmPlaying = false;
    }
    for (const pool of this.htmlSfxPools.values()) {
      for (const el of pool) {
        try {
          el.pause();
          el.src = '';
        } catch {
          // Ignore cleanup errors
        }
      }
    }
    this.htmlSfxPools.clear();
    this.htmlSfxCursor.clear();
    this.lastFallbackSfxAt.clear();
    this.mgr.dispose();
  }
}

