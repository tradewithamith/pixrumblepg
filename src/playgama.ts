/**
 * Playgama Bridge SDK v2 integration service.
 * Official docs: https://wiki.playgama.com/playgama/sdk/bridge/
 *
 * - Safe no-op fallback in standalone browsers or when the Bridge CDN is blocked.
 * - Handles platform-ready, lifecycle messages, audio & pause state events.
 * - Single-flight ad guard for interstitial, rewarded, and banner ads.
 * - Reward is granted ONLY when Playgama emits the 'rewarded' state.
 * - Leaderboard integration gated strictly by bridge.leaderboards.type.
 */

import { LEADERBOARD_IDS, LEADERBOARD_META } from './config';
import type { LeaderboardCategory } from './types';

export const PLAYGAMA_LEADERBOARD_ID = LEADERBOARD_IDS.top_score;

export type PlaygamaLeaderboardType = 'not_available' | 'in_game' | 'native' | 'native_popup';
export type PlaygamaAdState = 'loading' | 'opened' | 'closed' | 'failed' | 'rewarded' | 'hidden' | 'shown';
export type PlaygamaBannerPosition = 'top' | 'bottom';
export type PlaygamaLeaderboardPeriod = 'permanent' | 'daily' | 'weekly' | 'monthly';
export type PlaygamaDeviceType = 'mobile' | 'tablet' | 'desktop' | 'tv';
export type PlaygamaOrientation = 'portrait' | 'landscape';

export interface PlaygamaLeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  photo?: string;
  isCurrentPlayer?: boolean;
}

export interface PlaygamaLeaderboardResult {
  ok: boolean;
  category: LeaderboardCategory;
  entries: PlaygamaLeaderboardEntry[];
  playerRank?: number;
  errorKind?: 'unavailable' | 'native' | 'error';
  error?: string;
}

export interface PlaygamaPlayerIdentity {
  id: string | null;
  name: string | null;
  photo: string | null;
  isAuthorized: boolean;
}

interface RawLeaderboardEntry {
  rank?: number;
  position?: number;
  name?: string;
  score?: number;
  photo?: string;
  photos?: string[];
  player?: {
    id?: string | number;
    name?: string;
    publicName?: string;
    photo?: string;
  };
  id?: string | number;
  isCurrentPlayer?: boolean;
}

interface RawBridge {
  EVENT_NAME?: {
    INTERSTITIAL_STATE_CHANGED?: string;
    REWARDED_STATE_CHANGED?: string;
    BANNER_STATE_CHANGED?: string;
    AUDIO_STATE_CHANGED?: string;
    PAUSE_STATE_CHANGED?: string;
    ORIENTATION_STATE_CHANGED?: string;
  };
  initialize?: () => Promise<void>;
  device?: {
    type?: PlaygamaDeviceType;
    orientation?: PlaygamaOrientation;
    on?: (eventName: string, handler: (...args: unknown[]) => void) => void;
    off?: (eventName: string, handler: (...args: unknown[]) => void) => void;
  };
  platform?: {
    id?: string;
    language?: string;
    isAudioEnabled?: boolean;
    sendMessage?: (message: string, options?: Record<string, unknown>) => Promise<void> | void;
    on?: (eventName: string, handler: (...args: unknown[]) => void) => void;
    off?: (eventName: string, handler: (...args: unknown[]) => void) => void;
  };
  player?: {
    id?: string | number;
    name?: string;
    publicName?: string;
    photos?: string[];
    isAuthorized?: boolean;
  };
  advertisement?: {
    isBannerSupported?: boolean;
    isInterstitialSupported?: boolean;
    isRewardedSupported?: boolean;
    interstitialState?: string;
    rewardedState?: string;
    bannerState?: string;
    showBanner?: (position?: PlaygamaBannerPosition, placement?: string) => Promise<void> | void;
    hideBanner?: () => Promise<void> | void;
    showInterstitial?: (placement?: string) => Promise<void> | void;
    showRewarded?: (placement?: string) => Promise<void> | void;
    on?: (eventName: string, handler: (...args: unknown[]) => void) => void;
    off?: (eventName: string, handler: (...args: unknown[]) => void) => void;
  };
  leaderboards?: {
    type?: PlaygamaLeaderboardType;
    setScore?: (id: string, score: number) => Promise<void>;
    getEntries?: (
      id: string,
      options?: { period?: PlaygamaLeaderboardPeriod },
    ) => Promise<RawLeaderboardEntry[] | { entries?: RawLeaderboardEntry[]; userRank?: number; playerRank?: number }>;
    showNativePopup?: (id: string) => Promise<void>;
  };
}

declare global {
  interface Window {
    bridge?: RawBridge;
  }
}

export interface PlaygamaCallbacks {
  onAudioStateChange?: (isEnabled: boolean) => void;
  onPauseStateChange?: (isPaused: boolean) => void;
  onAdVisibilityChange?: (isShowingAd: boolean) => void;
  onBannerStateChange?: (state: string) => void;
  onOrientationChange?: (orientation: PlaygamaOrientation) => void;
}

export interface PlaygamaStatus {
  available: boolean;
  initialized: boolean;
  platformId: string;
  language: string;
  deviceType: PlaygamaDeviceType;
  orientation: PlaygamaOrientation;
  isAudioEnabled: boolean;
  interstitialSupported: boolean;
  rewardedSupported: boolean;
  bannerSupported: boolean;
  leaderboardType: PlaygamaLeaderboardType;
  adInFlight: boolean;
  interstitialCooldownRemainingMs: number;
  lastSubmittedScore: number;
  lastSubmittedScores: Record<LeaderboardCategory, number>;
  leaderboardIds: Record<LeaderboardCategory, string>;
  playerIdentity: PlaygamaPlayerIdentity;
}

const INIT_TIMEOUT_MS = 6000;
const AD_EVENT_TIMEOUT_MS = 45000;
const INTERSTITIAL_MIN_INTERVAL_MS = 60000;
const LAST_SCORE_KEY_LEGACY = 'pix_rumble_last_submitted_score_v1';
const LAST_SCORES_KEY_V2 = 'pix_rumble_last_submitted_scores_v2';

export class PlaygamaBridgeService {
  private initPromise: Promise<void> | null = null;
  private initialized = false;
  private available = false;
  private gameReadySent = false;
  private gameplayActive = false;
  private adInFlight = false;
  private bannerRequested = false;
  private lastInterstitialAt = 0;
  private lastSubmittedScores: Record<LeaderboardCategory, number> = {
    total_coins: 0,
    top_score: 0,
    match_levels: 0,
  };
  private scoreSubmitInFlight = new Set<LeaderboardCategory>();
  private callbacks: PlaygamaCallbacks = {};

  private interstitialWaiter: ((state: string) => void) | null = null;
  private rewardedWaiter: {
    earned: boolean;
    resolve: (result: 'rewarded' | 'skipped' | 'failed') => void;
  } | null = null;

  private boundAudioHandler: ((...args: unknown[]) => void) | null = null;
  private boundPauseHandler: ((...args: unknown[]) => void) | null = null;
  private boundInterstitialHandler: ((...args: unknown[]) => void) | null = null;
  private boundRewardedHandler: ((...args: unknown[]) => void) | null = null;
  private boundBannerHandler: ((...args: unknown[]) => void) | null = null;
  private boundOrientationHandler: ((...args: unknown[]) => void) | null = null;

  constructor() {
    this.loadLastSubmittedScores();
  }

  private loadLastSubmittedScores(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const rawV2 = localStorage.getItem(LAST_SCORES_KEY_V2);
      if (rawV2) {
        const parsed = JSON.parse(rawV2) as Partial<Record<LeaderboardCategory, unknown>>;
        for (const cat of ['total_coins', 'top_score', 'match_levels'] as LeaderboardCategory[]) {
          const val = Number(parsed?.[cat] ?? 0);
          if (Number.isFinite(val) && val > 0) {
            this.lastSubmittedScores[cat] = Math.floor(val);
          }
        }
      }
      // Migrate legacy single top_score watermark if higher
      const legacy = Number(localStorage.getItem(LAST_SCORE_KEY_LEGACY) ?? 0);
      if (Number.isFinite(legacy) && legacy > this.lastSubmittedScores.top_score) {
        this.lastSubmittedScores.top_score = Math.floor(legacy);
      }
    } catch {
      this.lastSubmittedScores = { total_coins: 0, top_score: 0, match_levels: 0 };
    }
  }

  private persistLastSubmittedScores(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(LAST_SCORES_KEY_V2, JSON.stringify(this.lastSubmittedScores));
      localStorage.setItem(LAST_SCORE_KEY_LEGACY, String(this.lastSubmittedScores.top_score));
    } catch {
      // Ignore storage errors
    }
  }

  private get bridge(): RawBridge | undefined {
    return typeof window !== 'undefined' ? window.bridge : undefined;
  }

  public init(callbacks: PlaygamaCallbacks = {}): Promise<void> {
    this.callbacks = { ...this.callbacks, ...callbacks };
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.doInit();
    return this.initPromise;
  }

  private async doInit(): Promise<void> {
    const b = this.bridge;
    if (!b || typeof b.initialize !== 'function') {
      this.available = false;
      this.initialized = false;
      return;
    }

    try {
      const timeout = new Promise<never>((_, reject) => {
        window.setTimeout(() => reject(new Error('Playgama Bridge init timeout')), INIT_TIMEOUT_MS);
      });
      await Promise.race([b.initialize(), timeout]);
      this.available = true;
      this.initialized = true;
      this.bindEvents(b);

      if (typeof b.platform?.isAudioEnabled === 'boolean') {
        this.callbacks.onAudioStateChange?.(b.platform.isAudioEnabled);
      }
      if (b.device?.orientation === 'portrait' || b.device?.orientation === 'landscape') {
        this.callbacks.onOrientationChange?.(b.device.orientation);
      }
    } catch {
      // Standalone browser or unavailable platform service: safe fallback
      this.available = false;
      this.initialized = false;
    }
  }

  private bindEvents(b: RawBridge): void {
    const ev = b.EVENT_NAME;

    if (b.platform?.on && ev?.AUDIO_STATE_CHANGED) {
      this.boundAudioHandler = (isEnabled: unknown) => {
        if (typeof isEnabled === 'boolean') {
          this.callbacks.onAudioStateChange?.(isEnabled);
        }
      };
      try {
        b.platform.on(ev.AUDIO_STATE_CHANGED, this.boundAudioHandler);
      } catch {
        // Ignore listener registration errors
      }
    }

    if (b.platform?.on && ev?.PAUSE_STATE_CHANGED) {
      this.boundPauseHandler = (isPaused: unknown) => {
        if (typeof isPaused === 'boolean') {
          this.callbacks.onPauseStateChange?.(isPaused);
        }
      };
      try {
        b.platform.on(ev.PAUSE_STATE_CHANGED, this.boundPauseHandler);
      } catch {
        // Ignore listener registration errors
      }
    }

    if (b.advertisement?.on && ev?.INTERSTITIAL_STATE_CHANGED) {
      this.boundInterstitialHandler = (rawState: unknown) => {
        const state = typeof rawState === 'string' ? rawState : '';
        if (state === 'opened') {
          this.callbacks.onAdVisibilityChange?.(true);
        } else if (state === 'closed' || state === 'failed') {
          this.interstitialWaiter?.(state);
        }
      };
      try {
        b.advertisement.on(ev.INTERSTITIAL_STATE_CHANGED, this.boundInterstitialHandler);
      } catch {
        // Ignore listener registration errors
      }
    }

    if (b.advertisement?.on && ev?.REWARDED_STATE_CHANGED) {
      this.boundRewardedHandler = (rawState: unknown) => {
        const state = typeof rawState === 'string' ? rawState : '';
        if (state === 'opened') {
          this.callbacks.onAdVisibilityChange?.(true);
        } else if (state === 'rewarded') {
          if (this.rewardedWaiter) {
            this.rewardedWaiter.earned = true;
          }
        } else if (state === 'closed') {
          if (this.rewardedWaiter) {
            const waiter = this.rewardedWaiter;
            this.rewardedWaiter = null;
            waiter.resolve(waiter.earned ? 'rewarded' : 'skipped');
          }
        } else if (state === 'failed') {
          if (this.rewardedWaiter) {
            const waiter = this.rewardedWaiter;
            this.rewardedWaiter = null;
            waiter.resolve('failed');
          }
        }
      };
      try {
        b.advertisement.on(ev.REWARDED_STATE_CHANGED, this.boundRewardedHandler);
      } catch {
        // Ignore listener registration errors
      }
    }

    if (b.advertisement?.on && ev?.BANNER_STATE_CHANGED) {
      this.boundBannerHandler = (rawState: unknown) => {
        const state = typeof rawState === 'string' ? rawState : '';
        if (state === 'failed' || state === 'hidden') {
          this.bannerRequested = false;
        }
        this.callbacks.onBannerStateChange?.(state);
      };
      try {
        b.advertisement.on(ev.BANNER_STATE_CHANGED, this.boundBannerHandler);
      } catch {
        // Ignore listener registration errors
      }
    }

    if (b.device?.on && ev?.ORIENTATION_STATE_CHANGED) {
      this.boundOrientationHandler = (rawOrientation: unknown) => {
        if (rawOrientation === 'portrait' || rawOrientation === 'landscape') {
          this.callbacks.onOrientationChange?.(rawOrientation);
        }
      };
      try {
        b.device.on(ev.ORIENTATION_STATE_CHANGED, this.boundOrientationHandler);
      } catch {
        // Ignore listener registration errors
      }
    }
  }

  public isAvailable(): boolean {
    return this.available && this.initialized;
  }

  public isAdInFlight(): boolean {
    return this.adInFlight;
  }

  public getDeviceType(): PlaygamaDeviceType {
    const bridgeType = this.isAvailable() ? this.bridge?.device?.type : undefined;
    if (bridgeType === 'mobile' || bridgeType === 'tablet' || bridgeType === 'desktop' || bridgeType === 'tv') {
      return bridgeType;
    }
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return 'desktop';
    }
    const ua = navigator.userAgent || '';
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const noHover = typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches;
    const isIpad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
    const isMobileUa = /Android|iPhone|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const isTabletUa = isIpad || (/Android/i.test(ua) && !/Mobile/i.test(ua));
    if (isTabletUa) return 'tablet';
    if (isMobileUa) return 'mobile';
    if (coarse && noHover) {
      const minSide = Math.min(window.screen?.width || window.innerWidth, window.screen?.height || window.innerHeight);
      return minSide >= 600 ? 'tablet' : 'mobile';
    }
    return 'desktop';
  }

  public isMobileOrTablet(): boolean {
    const t = this.getDeviceType();
    return t === 'mobile' || t === 'tablet';
  }

  public getOrientation(): PlaygamaOrientation {
    if (typeof window !== 'undefined') {
      if (window.innerHeight > window.innerWidth) return 'portrait';
      if (window.innerWidth > window.innerHeight) return 'landscape';
    }
    const bridgeOrientation = this.isAvailable() ? this.bridge?.device?.orientation : undefined;
    if (bridgeOrientation === 'portrait' || bridgeOrientation === 'landscape') {
      return bridgeOrientation;
    }
    return 'landscape';
  }

  public async requestLandscapeOrientation(): Promise<boolean> {
    if (!this.isMobileOrTablet() || typeof screen === 'undefined') return false;
    try {
      const orientationApi = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      if (orientationApi && typeof orientationApi.lock === 'function') {
        await orientationApi.lock('landscape');
        return true;
      }
    } catch {
      // Orientation lock requires fullscreen/gesture on some browsers (or is unsupported on iOS Safari).
    }
    return false;
  }

  public isInterstitialSupported(): boolean {
    return this.isAvailable() && Boolean(this.bridge?.advertisement?.isInterstitialSupported);
  }

  public isRewardedSupported(): boolean {
    return this.isAvailable() && Boolean(this.bridge?.advertisement?.isRewardedSupported);
  }

  public isBannerSupported(): boolean {
    return this.isAvailable() && Boolean(this.bridge?.advertisement?.isBannerSupported);
  }

  public getLeaderboardType(): PlaygamaLeaderboardType {
    if (!this.isAvailable()) return 'not_available';
    const t = this.bridge?.leaderboards?.type;
    if (t === 'in_game' || t === 'native' || t === 'native_popup') {
      return t;
    }
    return 'not_available';
  }

  public canShowLeaderboardUI(): boolean {
    const t = this.getLeaderboardType();
    return t === 'in_game' || t === 'native_popup';
  }

  public sendGameReady(): void {
    if (this.gameReadySent || !this.isAvailable()) return;
    this.gameReadySent = true;
    this.sendPlatformMessage('game_ready');
  }

  public sendGameplayStarted(): void {
    if (this.gameplayActive || !this.isAvailable()) return;
    this.gameplayActive = true;
    this.sendPlatformMessage('gameplay_started');
  }

  public sendGameplayStopped(): void {
    if (!this.gameplayActive || !this.isAvailable()) return;
    this.gameplayActive = false;
    this.sendPlatformMessage('gameplay_stopped');
  }

  public sendLevelStarted(level: number): void {
    if (!this.isAvailable()) return;
    this.sendPlatformMessage('level_started', { level });
  }

  public sendLevelCompleted(level: number): void {
    if (!this.isAvailable()) return;
    this.sendPlatformMessage('level_completed', { level });
  }

  private sendPlatformMessage(message: string, options?: Record<string, unknown>): void {
    try {
      const fn = this.bridge?.platform?.sendMessage;
      if (typeof fn === 'function') {
        const res = options ? fn(message, options) : fn(message);
        if (res && typeof res.catch === 'function') {
          void res.catch(() => {});
        }
      }
    } catch {
      // Safe no-op if host rejects message
    }
  }

  public showBanner(position: PlaygamaBannerPosition = 'bottom', placement = 'main_menu'): void {
    if (!this.isBannerSupported() || this.bannerRequested) return;
    try {
      const fn = this.bridge?.advertisement?.showBanner;
      if (typeof fn === 'function') {
        this.bannerRequested = true;
        const res = fn(position, placement);
        if (res && typeof res.catch === 'function') {
          void res.catch(() => {
            this.bannerRequested = false;
          });
        }
      }
    } catch {
      this.bannerRequested = false;
    }
  }

  public hideBanner(): void {
    if (!this.isBannerSupported() || !this.bannerRequested) return;
    try {
      const fn = this.bridge?.advertisement?.hideBanner;
      if (typeof fn === 'function') {
        this.bannerRequested = false;
        const res = fn();
        if (res && typeof res.catch === 'function') {
          void res.catch(() => {});
        }
      }
    } catch {
      this.bannerRequested = false;
    }
  }

  public getInterstitialCooldownRemainingMs(): number {
    if (this.lastInterstitialAt <= 0) return 0;
    return Math.max(0, INTERSTITIAL_MIN_INTERVAL_MS - (Date.now() - this.lastInterstitialAt));
  }

  public async showInterstitial(placement = 'transition'): Promise<'shown' | 'failed' | 'unavailable'> {
    if (!this.isInterstitialSupported() || this.adInFlight) {
      return this.isInterstitialSupported() ? 'failed' : 'unavailable';
    }
    if (this.getInterstitialCooldownRemainingMs() > 0) {
      return 'failed';
    }

    const showFn = this.bridge?.advertisement?.showInterstitial;
    if (typeof showFn !== 'function') return 'unavailable';

    this.adInFlight = true;
    this.sendGameplayStopped();
    this.callbacks.onAdVisibilityChange?.(true);

    try {
      const outcome = await new Promise<'shown' | 'failed'>((resolve) => {
        let settled = false;
        const finish = (res: 'shown' | 'failed') => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          this.interstitialWaiter = null;
          resolve(res);
        };
        const timer = window.setTimeout(() => finish('failed'), AD_EVENT_TIMEOUT_MS);

        this.interstitialWaiter = (state: string) => {
          finish(state === 'closed' ? 'shown' : 'failed');
        };

        try {
          const maybePromise = showFn(placement);
          if (maybePromise && typeof maybePromise.catch === 'function') {
            void maybePromise.catch(() => finish('failed'));
          }
        } catch {
          finish('failed');
        }
      });

      if (outcome === 'shown') {
        this.lastInterstitialAt = Date.now();
      }
      return outcome;
    } finally {
      this.interstitialWaiter = null;
      this.adInFlight = false;
      this.callbacks.onAdVisibilityChange?.(false);
    }
  }

  public async showRewarded(placement = 'bonus'): Promise<'rewarded' | 'skipped' | 'failed' | 'unavailable'> {
    if (!this.isRewardedSupported() || this.adInFlight) {
      return this.isRewardedSupported() ? 'failed' : 'unavailable';
    }

    const showFn = this.bridge?.advertisement?.showRewarded;
    if (typeof showFn !== 'function') return 'unavailable';

    this.adInFlight = true;
    this.sendGameplayStopped();
    this.callbacks.onAdVisibilityChange?.(true);

    try {
      return await new Promise<'rewarded' | 'skipped' | 'failed'>((resolve) => {
        let settled = false;
        const finish = (res: 'rewarded' | 'skipped' | 'failed') => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          this.rewardedWaiter = null;
          resolve(res);
        };
        const timer = window.setTimeout(() => finish('failed'), AD_EVENT_TIMEOUT_MS);

        this.rewardedWaiter = {
          earned: false,
          resolve: finish,
        };

        try {
          const maybePromise = showFn(placement);
          if (maybePromise && typeof maybePromise.catch === 'function') {
            void maybePromise.catch(() => finish('failed'));
          }
        } catch {
          finish('failed');
        }
      });
    } finally {
      this.rewardedWaiter = null;
      this.adInFlight = false;
      this.callbacks.onAdVisibilityChange?.(false);
    }
  }

  public getPlayerIdentity(): PlaygamaPlayerIdentity {
    if (!this.isAvailable()) {
      return { id: null, name: null, photo: null, isAuthorized: false };
    }
    const p = this.bridge?.player;
    const rawId = p?.id !== undefined && p?.id !== null && String(p.id).trim() !== '' ? String(p.id) : null;
    const rawName = (p?.publicName || p?.name || '').trim();
    const rawPhoto = Array.isArray(p?.photos) && typeof p.photos[0] === 'string' && /^https?:\/\//i.test(p.photos[0])
      ? p.photos[0]
      : null;
    return {
      id: rawId,
      name: rawName || null,
      photo: rawPhoto,
      isAuthorized: Boolean(p?.isAuthorized),
    };
  }

  public async submitLeaderboardValue(category: LeaderboardCategory, value: number): Promise<boolean> {
    if (!Number.isFinite(value) || value <= 0) return false;
    const safeValue = Math.floor(value);
    const lbType = this.getLeaderboardType();
    if (lbType === 'not_available' || this.scoreSubmitInFlight.has(category)) return false;

    // Submit only new high watermarks (prevents duplicates & never accumulates coins repeatedly)
    if (safeValue <= this.lastSubmittedScores[category]) return false;

    const setScore = this.bridge?.leaderboards?.setScore;
    if (typeof setScore !== 'function') return false;

    const leaderboardId = LEADERBOARD_IDS[category];
    this.scoreSubmitInFlight.add(category);
    try {
      await setScore(leaderboardId, safeValue);
      this.lastSubmittedScores[category] = safeValue;
      this.persistLastSubmittedScores();
      return true;
    } catch {
      // Do not update watermark on network failure so the next sync retries safely
      return false;
    } finally {
      this.scoreSubmitInFlight.delete(category);
    }
  }

  public async submitScore(score: number): Promise<boolean> {
    return this.submitLeaderboardValue('top_score', score);
  }

  public async syncAllLeaderboards(stats: {
    coins: number;
    highScore: number;
    highestCompletedLevel: number;
  }): Promise<void> {
    if (this.getLeaderboardType() === 'not_available') return;
    await Promise.allSettled([
      this.submitLeaderboardValue('total_coins', stats.coins),
      this.submitLeaderboardValue('top_score', stats.highScore),
      this.submitLeaderboardValue('match_levels', stats.highestCompletedLevel),
    ]);
  }

  public async getLeaderboardEntries(
    category: LeaderboardCategory = 'top_score',
    period: PlaygamaLeaderboardPeriod = 'permanent',
  ): Promise<PlaygamaLeaderboardResult> {
    const meta = LEADERBOARD_META[category];
    const lbType = this.getLeaderboardType();
    if (lbType === 'not_available') {
      return {
        ok: false,
        category,
        entries: [],
        errorKind: 'unavailable',
        error: meta.unavailableMessage,
      };
    }
    if (lbType !== 'in_game') {
      return {
        ok: false,
        category,
        entries: [],
        errorKind: 'native',
        error:
          lbType === 'native'
            ? 'Rankings are displayed directly inside the platform native leaderboard UI.'
            : 'Leaderboard uses the platform native overlay.',
      };
    }

    const getEntries = this.bridge?.leaderboards?.getEntries;
    if (typeof getEntries !== 'function') {
      return {
        ok: false,
        category,
        entries: [],
        errorKind: 'unavailable',
        error: meta.unavailableMessage,
      };
    }

    try {
      const response = await getEntries(meta.id, { period });
      const rawList: RawLeaderboardEntry[] = Array.isArray(response)
        ? response
        : Array.isArray(response?.entries)
        ? response.entries
        : [];
      const identity = this.getPlayerIdentity();

      let playerRank: number | undefined;
      if (!Array.isArray(response)) {
        const candidate = response?.userRank ?? response?.playerRank;
        if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate > 0) {
          playerRank = Math.floor(candidate);
        }
      }

      const entries: PlaygamaLeaderboardEntry[] = rawList.map((raw, idx) => {
        const rankNum = raw.rank ?? raw.position ?? idx + 1;
        const safeRank = Number.isFinite(rankNum) ? Math.floor(rankNum) : idx + 1;
        const rawEntryName = (raw.name || raw.player?.publicName || raw.player?.name || '').trim();
        const entryId = raw.id ?? raw.player?.id;
        const isCurrentPlayer =
          Boolean(raw.isCurrentPlayer) ||
          (identity.id !== null && entryId !== undefined && String(entryId) === identity.id);

        const displayName =
          rawEntryName ||
          (isCurrentPlayer && identity.name ? identity.name : 'Anonymous');

        const score = typeof raw.score === 'number' && Number.isFinite(raw.score) ? Math.floor(raw.score) : 0;
        const photo = raw.photo || raw.player?.photo || (Array.isArray(raw.photos) ? raw.photos[0] : undefined);

        if (isCurrentPlayer && !playerRank) {
          playerRank = safeRank;
        }

        return {
          rank: safeRank,
          name: displayName,
          score,
          photo: typeof photo === 'string' && /^https?:\/\//i.test(photo) ? photo : undefined,
          isCurrentPlayer,
        };
      });

      return { ok: true, category, entries, playerRank };
    } catch {
      return {
        ok: false,
        category,
        entries: [],
        errorKind: 'error',
        error: 'Failed to load leaderboard due to a network or platform error. Tap Refresh to try again.',
      };
    }
  }

  public async showNativeLeaderboard(category: LeaderboardCategory = 'top_score'): Promise<boolean> {
    if (this.getLeaderboardType() !== 'native_popup') return false;
    const showPopup = this.bridge?.leaderboards?.showNativePopup;
    if (typeof showPopup !== 'function') return false;
    try {
      await showPopup(LEADERBOARD_IDS[category]);
      return true;
    } catch {
      return false;
    }
  }

  public getStatus(): PlaygamaStatus {
    const ready = this.isAvailable();
    const platform = ready ? this.bridge?.platform : undefined;
    return {
      available: this.available,
      initialized: this.initialized,
      platformId: platform?.id ?? 'standalone',
      language: platform?.language ?? (typeof navigator !== 'undefined' ? navigator.language : 'en'),
      deviceType: this.getDeviceType(),
      orientation: this.getOrientation(),
      isAudioEnabled: typeof platform?.isAudioEnabled === 'boolean' ? platform.isAudioEnabled : true,
      interstitialSupported: this.isInterstitialSupported(),
      rewardedSupported: this.isRewardedSupported(),
      bannerSupported: this.isBannerSupported(),
      leaderboardType: this.getLeaderboardType(),
      adInFlight: this.adInFlight,
      interstitialCooldownRemainingMs: this.getInterstitialCooldownRemainingMs(),
      lastSubmittedScore: this.lastSubmittedScores.top_score,
      lastSubmittedScores: { ...this.lastSubmittedScores },
      leaderboardIds: { ...LEADERBOARD_IDS },
      playerIdentity: this.getPlayerIdentity(),
    };
  }

  public dispose(): void {
    this.hideBanner();
    this.sendGameplayStopped();
    if (!this.isAvailable()) {
      this.boundAudioHandler = null;
      this.boundPauseHandler = null;
      this.boundInterstitialHandler = null;
      this.boundRewardedHandler = null;
      this.boundBannerHandler = null;
      this.boundOrientationHandler = null;
      return;
    }
    const b = this.bridge;
    const ev = b?.EVENT_NAME;
    try {
      if (this.boundAudioHandler && b?.platform?.off && ev?.AUDIO_STATE_CHANGED) {
        b.platform.off(ev.AUDIO_STATE_CHANGED, this.boundAudioHandler);
      }
      if (this.boundPauseHandler && b?.platform?.off && ev?.PAUSE_STATE_CHANGED) {
        b.platform.off(ev.PAUSE_STATE_CHANGED, this.boundPauseHandler);
      }
      if (this.boundInterstitialHandler && b?.advertisement?.off && ev?.INTERSTITIAL_STATE_CHANGED) {
        b.advertisement.off(ev.INTERSTITIAL_STATE_CHANGED, this.boundInterstitialHandler);
      }
      if (this.boundRewardedHandler && b?.advertisement?.off && ev?.REWARDED_STATE_CHANGED) {
        b.advertisement.off(ev.REWARDED_STATE_CHANGED, this.boundRewardedHandler);
      }
      if (this.boundBannerHandler && b?.advertisement?.off && ev?.BANNER_STATE_CHANGED) {
        b.advertisement.off(ev.BANNER_STATE_CHANGED, this.boundBannerHandler);
      }
      if (this.boundOrientationHandler && b?.device?.off && ev?.ORIENTATION_STATE_CHANGED) {
        b.device.off(ev.ORIENTATION_STATE_CHANGED, this.boundOrientationHandler);
      }
    } catch {
      // Ignore cleanup errors
    }
    this.boundAudioHandler = null;
    this.boundPauseHandler = null;
    this.boundInterstitialHandler = null;
    this.boundRewardedHandler = null;
    this.boundBannerHandler = null;
    this.boundOrientationHandler = null;
  }
}

export const playgama = new PlaygamaBridgeService();
