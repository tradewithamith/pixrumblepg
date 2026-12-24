/**
 * CrazyGames HTML5 SDK v3 wrapper.
 * Spec: https://docs.crazygames.com/sdk/html5-v3/intro/
 *
 * - Safe no-op fallback when running outside CrazyGames or when SDK is unavailable.
 * - Prevents duplicate initialization and duplicate gameplayStart / gameplayStop calls.
 * - Respects CrazyGames muteAudio setting changes.
 * - Never fakes SDK callbacks or introduces unrequested ads/monetization.
 */

export interface CrazyGamesSettings {
  disableChat?: boolean;
  muteAudio?: boolean;
}

interface CrazyGamesGameModule {
  loadingStart?: () => void;
  loadingStop?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  happytime?: () => void;
  settings?: CrazyGamesSettings;
  addSettingsChangeListener?: (cb: (settings: CrazyGamesSettings) => void) => void;
  removeSettingsChangeListener?: (cb: (settings: CrazyGamesSettings) => void) => void;
}

interface CrazyGamesSDKv3 {
  init?: () => Promise<void>;
  environment?: 'crazygames' | 'local' | 'disabled';
  game?: CrazyGamesGameModule;
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: CrazyGamesSDKv3;
    };
  }
}

const CRAZYGAMES_SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

function isCrazyGamesHost(): boolean {
  try {
    const host = (window.location.hostname || '').toLowerCase();
    const ref = (document.referrer || '').toLowerCase();
    return (
      host.includes('crazygames') ||
      host.includes('1001juegos') ||
      ref.includes('crazygames') ||
      ref.includes('1001juegos')
    );
  } catch {
    return false;
  }
}

export class CrazyGamesBridge {
  private initPromise: Promise<void> | null = null;
  private initialized = false;
  private loadingActive = false;
  private gameplayActive = false;
  private settingsListener: ((s: CrazyGamesSettings) => void) | null = null;
  private onMuteChangeCb: ((muted: boolean) => void) | null = null;

  private get sdk(): CrazyGamesSDKv3 | undefined {
    return typeof window !== 'undefined' ? window.CrazyGames?.SDK : undefined;
  }

  /**
   * Initializes CrazyGames SDK v3 once if available (or dynamically loads it on CrazyGames hosts).
   */
  public init(onMuteChange?: (muted: boolean) => void): Promise<void> {
    if (onMuteChange) {
      this.onMuteChangeCb = onMuteChange;
    }
    if (this.initPromise) return this.initPromise;

    this.initPromise = this.doInit();
    return this.initPromise;
  }

  private async doInit(): Promise<void> {
    if (!this.sdk && isCrazyGamesHost()) {
      await this.loadSdkScript();
    }

    const sdk = this.sdk;
    if (!sdk) return;

    try {
      if (typeof sdk.init === 'function') {
        await sdk.init();
      }
      this.initialized = true;

      // Sync initial CrazyGames muteAudio setting and subscribe to changes
      const game = sdk.game;
      if (game) {
        if (typeof game.settings?.muteAudio === 'boolean') {
          this.onMuteChangeCb?.(game.settings.muteAudio);
        }
        if (typeof game.addSettingsChangeListener === 'function') {
          this.settingsListener = (settings: CrazyGamesSettings) => {
            if (typeof settings?.muteAudio === 'boolean') {
              this.onMuteChangeCb?.(settings.muteAudio);
            }
          };
          game.addSettingsChangeListener(this.settingsListener);
        }
      }
    } catch {
      // Graceful fallback when SDK init fails or is unavailable
      this.initialized = false;
    }
  }

  private loadSdkScript(): Promise<void> {
    return new Promise<void>((resolve) => {
      if (this.sdk) {
        resolve();
        return;
      }
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${CRAZYGAMES_SDK_URL}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => resolve(), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = CRAZYGAMES_SDK_URL;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => resolve();
      document.head.appendChild(script);
    });
  }

  public isAvailable(): boolean {
    return this.initialized && !!this.sdk?.game;
  }

  public loadingStart(): void {
    if (this.loadingActive) return;
    this.loadingActive = true;
    try {
      this.sdk?.game?.loadingStart?.();
    } catch {
      // Ignore when SDK unavailable
    }
  }

  public loadingStop(): void {
    if (!this.loadingActive) return;
    this.loadingActive = false;
    try {
      this.sdk?.game?.loadingStop?.();
    } catch {
      // Ignore when SDK unavailable
    }
  }

  public gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    try {
      this.sdk?.game?.gameplayStart?.();
    } catch {
      // Ignore when SDK unavailable
    }
  }

  public gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    try {
      this.sdk?.game?.gameplayStop?.();
    } catch {
      // Ignore when SDK unavailable
    }
  }

  public happytime(): void {
    try {
      this.sdk?.game?.happytime?.();
    } catch {
      // Ignore when SDK unavailable
    }
  }

  public dispose(): void {
    this.gameplayStop();
    this.loadingStop();
    try {
      if (this.settingsListener && this.sdk?.game?.removeSettingsChangeListener) {
        this.sdk.game.removeSettingsChangeListener(this.settingsListener);
      }
    } catch {
      // Ignore
    }
    this.settingsListener = null;
  }
}

export const crazyGames = new CrazyGamesBridge();
