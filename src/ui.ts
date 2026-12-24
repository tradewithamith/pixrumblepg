import {
  AVATARS,
  CLOTHES_STYLES,
  COSMETIC_ITEMS,
  HAIR_STYLES,
  MAX_SKILL_LEVEL,
  MAX_WEAPON_LEVEL,
  PALETTES,
  POWER_UPGRADES,
  RARITY_META,
  SKILLS,
  SKINS,
  SKIN_LIST,
  WEAPONS,
  formatCoins,
  getPowerUpgradeCost,
  getSkillCost,
  getSkillStats,
  getWeaponCost,
  getWeaponStats,
} from './config';
import type { PurchaseResult } from './economy';
import {
  getCustomPartIcon,
  getPowerIcon,
  getSkillIcon,
  getSkinIcon,
  getWeaponIcon,
} from './pixelIcons';
import { TutorialModal } from './tutorial';
import type {
  AvatarId,
  ClothesId,
  CosmeticId,
  HairId,
  HudSnapshot,
  LevelVictorySummary,
  PaletteId,
  PlayerProfile,
  PowerUpgradeId,
  RarityId,
  RunSummary,
  SkillId,
  SkinId,
  WeaponId,
} from './types';
import { PreviewStage3D, type PreviewLoadout } from './world/PreviewStage3D';

export type ShopTabId = 'weapons' | 'skills' | 'power' | 'skins' | 'customize';

export interface UiCallbacks {
  onProfileChange: (profile: PlayerProfile, healDelta?: boolean) => void;
  onSettingsChange: (profile: PlayerProfile) => void;
  onStartRun: () => void;
  onNextLevel: () => void;
  onToggleAutoFire: () => void;
  onToggleCameraMode: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onOpenShop: () => void;
  onCloseShop: () => void;
  onBuyWeapon: (wid: WeaponId) => PurchaseResult;
  onBuySkill: (sid: SkillId) => PurchaseResult;
  onBuyPower: (pid: PowerUpgradeId) => PurchaseResult;
  onBuyOrEquipSkin: (sid: SkinId) => PurchaseResult;
  onBuyOrEquipCustom: (
    kind: 'avatar' | 'palette' | 'hair' | 'clothes' | 'cosmetic',
    id: string
  ) => PurchaseResult;
  onTutorialComplete: (startImmediately: boolean) => void;
  onReturnToHub: () => void;
  onTriggerSlot: (slot: 'dash' | SkillId) => void;
  onPlayUiClick: () => void;
  getRunWeaponLevels: () => Partial<Record<WeaponId, number>>;
  getRunSkillLevels: () => Record<SkillId, number>;
}

export class GameUI {
  private hubOverlay = document.getElementById('hub-overlay')!;
  private hudOverlay = document.getElementById('hud-overlay')!;
  private shopOverlay = document.getElementById('shop-overlay')!;
  private levelupToast = document.getElementById('levelup-toast')!;
  private pauseOverlay = document.getElementById('pause-overlay')!;
  private victoryOverlay = document.getElementById('victory-overlay')!;
  private gameoverOverlay = document.getElementById('gameover-overlay')!;
  private controlsOverlay = document.getElementById('controls-overlay')!;
  private howtoOverlay = document.getElementById('howto-overlay')!;
  private settingsOverlay = document.getElementById('settings-overlay')!;

  private profile: PlayerProfile;
  private callbacks: UiCallbacks;
  private tutorial: TutorialModal;
  private previewStage = new PreviewStage3D();

  private isShopVisible = false;
  private shopOpenedFromVictory = false;
  private activeShopTab: ShopTabId = 'weapons';
  private levelupToastTimer = 0;
  private feedbackTimer = 0;

  // Isolated non-destructive preview selections
  private selectedWeapon: WeaponId = 'pulse';
  private selectedSkill: SkillId = 'nova';
  private selectedPower: PowerUpgradeId = 'damage';
  private selectedSkin: SkinId = 'base';
  private selectedCustom: { kind: 'avatar' | 'palette' | 'hair' | 'clothes' | 'cosmetic'; id: string } = {
    kind: 'avatar',
    id: 'striker',
  };
  private previewLoadout: PreviewLoadout;

  private hudEls: {
    hpFill: HTMLElement;
    hpText: HTMLElement;
    xpFill: HTMLElement;
    levelText: HTMLElement;
    xpText: HTMLElement;
    coins: HTMLElement;
    skinBadge: HTMLElement;
    waveText: HTMLElement;
    waveFill: HTMLElement;
    bossEta: HTMLElement;
    score: HTMLElement;
    kills: HTMLElement;
    combo: HTMLElement;
    camBtn: HTMLElement | null;
    autoBtn: HTMLElement;
    muteBtn: HTMLElement;
    bossWrap: HTMLElement;
    bossName: HTMLElement;
    bossHpText: HTMLElement;
    bossHpFill: HTMLElement;
    slots: Record<
      string,
      {
        deskBtn: HTMLButtonElement | null;
        deskMask: HTMLElement | null;
        deskText: HTMLElement | null;
        touchBtn: HTMLButtonElement | null;
        touchMask: HTMLElement | null;
        touchText: HTMLElement | null;
      }
    >;
  };

  constructor(profile: PlayerProfile, callbacks: UiCallbacks) {
    this.profile = profile;
    this.callbacks = callbacks;
    this.selectedWeapon = profile.startingWeapon;
    this.selectedSkin = profile.skinId;
    this.selectedCustom = { kind: 'avatar', id: profile.avatarId };
    this.previewLoadout = this.buildBasePreviewLoadout();

    this.tutorial = new TutorialModal({
      onPlayClick: () => this.callbacks.onPlayUiClick(),
      onFinish: (startImmediately) => {
        if (!startImmediately) {
          this.restoreOverlayAfterTutorial();
        }
        this.callbacks.onTutorialComplete(startImmediately);
      },
    });

    const slotNames = ['dash', 'nova', 'blades', 'strike', 'meteor'];
    const slots: GameUI['hudEls']['slots'] = {};
    for (const s of slotNames) {
      slots[s] = {
        deskBtn: document.querySelector<HTMLButtonElement>(`#hud-skill-bar .skill-slot[data-slot="${s}"]`),
        deskMask: document.getElementById(`cd-mask-${s}`),
        deskText: document.getElementById(`cd-text-${s}`),
        touchBtn: document.querySelector<HTMLButtonElement>(`#touch-action-pad .touch-btn[data-slot="${s}"]`),
        touchMask: document.getElementById(`tcd-mask-${s}`),
        touchText: document.getElementById(`tcd-text-${s}`),
      };
    }

    this.hudEls = {
      hpFill: document.getElementById('hud-hp-fill')!,
      hpText: document.getElementById('hud-hp-text')!,
      xpFill: document.getElementById('hud-xp-fill')!,
      levelText: document.getElementById('hud-level-text')!,
      xpText: document.getElementById('hud-xp-text')!,
      coins: document.getElementById('hud-coins')!,
      skinBadge: document.getElementById('hud-skin-badge')!,
      waveText: document.getElementById('hud-wave-text')!,
      waveFill: document.getElementById('hud-wave-fill')!,
      bossEta: document.getElementById('hud-boss-eta')!,
      score: document.getElementById('hud-score')!,
      kills: document.getElementById('hud-kills')!,
      combo: document.getElementById('hud-combo')!,
      camBtn: document.getElementById('btn-camera'),
      autoBtn: document.getElementById('btn-autofire')!,
      muteBtn: document.getElementById('btn-mute')!,
      bossWrap: document.getElementById('boss-bar-wrap')!,
      bossName: document.getElementById('boss-name')!,
      bossHpText: document.getElementById('boss-hp-text')!,
      bossHpFill: document.getElementById('boss-hp-fill')!,
      slots,
    };

    this.bindStaticButtons();
    this.bindSettingsControls();
    this.renderHub(profile);

    window.addEventListener('resize', this.onResize);
  }

  private onResize = (): void => {
    if (this.isShopVisible) {
      this.previewStage.resize();
    }
  };

  private buildBasePreviewLoadout(): PreviewLoadout {
    const runLevels = this.callbacks?.getRunWeaponLevels?.() ?? {};
    const wid = this.profile.startingWeapon;
    return {
      avatarId: this.profile.avatarId,
      paletteId: this.profile.paletteId,
      hairId: this.profile.hairId,
      clothesId: this.profile.clothesId,
      cosmeticId: this.profile.cosmeticId,
      skinId: this.profile.skinId,
      weaponId: wid,
      weaponLevel: Math.max(1, runLevels[wid] ?? 1),
    };
  }

  private bindStaticButtons(): void {
    document.getElementById('btn-start-run')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.callbacks.onStartRun();
    });

    const openSubModal = (overlay: HTMLElement) => {
      if (!this.hubOverlay.classList.contains('hidden')) {
        overlay.dataset.returnToHub = '1';
        delete overlay.dataset.returnToPause;
        this.hubOverlay.classList.add('hidden');
      } else if (!this.pauseOverlay.classList.contains('hidden')) {
        overlay.dataset.returnToPause = '1';
        delete overlay.dataset.returnToHub;
        this.pauseOverlay.classList.add('hidden');
      } else {
        delete overlay.dataset.returnToHub;
        delete overlay.dataset.returnToPause;
      }
      overlay.classList.remove('hidden');
    };

    document.getElementById('btn-open-controls')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      openSubModal(this.controlsOverlay);
    });

    document.getElementById('btn-open-howto')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      openSubModal(this.howtoOverlay);
    });

    document.getElementById('btn-open-settings')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.syncSettingsUI();
      openSubModal(this.settingsOverlay);
    });

    // Replay Tutorial buttons in Settings and How To Play
    const replayFromModal = (parentModal: HTMLElement) => {
      this.callbacks.onPlayUiClick();
      const returnToHub = parentModal.dataset.returnToHub === '1';
      const returnToPause = parentModal.dataset.returnToPause === '1';
      delete parentModal.dataset.returnToHub;
      delete parentModal.dataset.returnToPause;
      parentModal.classList.add('hidden');
      if (returnToHub) this.hubOverlay.dataset.restoreAfterTutorial = '1';
      else if (returnToPause) this.pauseOverlay.dataset.restoreAfterTutorial = '1';
      this.tutorial.open(true);
    };

    document.getElementById('btn-replay-tutorial-settings')?.addEventListener('click', () => {
      replayFromModal(this.settingsOverlay);
    });

    document.getElementById('btn-replay-tutorial-howto')?.addEventListener('click', () => {
      replayFromModal(this.howtoOverlay);
    });

    document.querySelectorAll<HTMLButtonElement>('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onPlayUiClick();
        const id = btn.dataset.closeModal!;
        const overlay = document.getElementById(id);
        if (overlay) {
          overlay.classList.add('hidden');
          if (overlay.dataset.returnToHub === '1') {
            delete overlay.dataset.returnToHub;
            this.hubOverlay.classList.remove('hidden');
          } else if (overlay.dataset.returnToPause === '1') {
            delete overlay.dataset.returnToPause;
            this.pauseOverlay.classList.remove('hidden');
          }
        }
      });
    });

    // HUD buttons
    document.getElementById('btn-open-shop')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.callbacks.onOpenShop();
    });

    document.getElementById('btn-close-shop')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.callbacks.onCloseShop();
    });

    document.getElementById('btn-camera')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.callbacks.onToggleCameraMode();
    });

    document.getElementById('btn-autofire')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.callbacks.onToggleAutoFire();
    });

    document.getElementById('btn-mute')!.addEventListener('click', () => {
      this.callbacks.onToggleMute();
    });

    document.getElementById('btn-pause')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.callbacks.onTogglePause();
    });

    // Preview stage control buttons
    document.getElementById('btn-preview-attack')?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.triggerActivePreviewDemo();
    });

    document.getElementById('btn-preview-reset')?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.previewStage.resetCameraAngle();
    });

    // Pause buttons
    document.getElementById('btn-resume')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.callbacks.onTogglePause();
    });

    document.getElementById('btn-pause-shop')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.pauseOverlay.classList.add('hidden');
      this.callbacks.onOpenShop();
    });

    document.getElementById('btn-pause-settings')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.syncSettingsUI();
      openSubModal(this.settingsOverlay);
    });

    document.getElementById('btn-pause-hub')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.callbacks.onReturnToHub();
    });

    // Victory buttons
    document.getElementById('btn-victory-shop')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.callbacks.onOpenShop();
    });

    document.getElementById('btn-next-level')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.callbacks.onNextLevel();
    });

    // Game Over buttons
    document.getElementById('btn-play-again')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.callbacks.onStartRun();
    });

    document.getElementById('btn-go-menu')!.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.callbacks.onReturnToHub();
    });

    // Shop tabs
    document.querySelectorAll<HTMLButtonElement>('#shop-tabs .shop-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onPlayUiClick();
        this.activeShopTab = btn.dataset.tab as ShopTabId;
        this.clearFeedback();
        // Reset preview loadout back to actual profile when switching tabs
        this.previewLoadout = this.buildBasePreviewLoadout();
        this.applyTabSelectionToPreview();
        this.renderShop();
      });
    });

    // Skill bar clicks (desktop)
    document.querySelectorAll<HTMLButtonElement>('#hud-skill-bar .skill-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.dataset.slot as 'dash' | SkillId;
        this.callbacks.onTriggerSlot(slot);
      });
    });

    // Touch action pad buttons
    document.querySelectorAll<HTMLButtonElement>('#touch-action-pad .touch-btn').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const slot = btn.dataset.slot as 'dash' | SkillId;
        this.callbacks.onTriggerSlot(slot);
      });
    });
  }

  private bindSettingsControls(): void {
    const bgmInput = document.getElementById('set-bgm') as HTMLInputElement;
    const sfxInput = document.getElementById('set-sfx') as HTMLInputElement;
    const sensInput = document.getElementById('set-sens') as HTMLInputElement;
    const freeOrbitBtn = document.getElementById('set-freeorbit') as HTMLButtonElement;
    const autoBtn = document.getElementById('set-autofire') as HTMLButtonElement;
    const qualBtn = document.getElementById('set-quality') as HTMLButtonElement;

    bgmInput.addEventListener('input', () => {
      this.profile.settings.bgmVolume = Number(bgmInput.value) / 100;
      document.getElementById('set-bgm-val')!.textContent = `${bgmInput.value}%`;
      this.callbacks.onSettingsChange(this.profile);
    });

    sfxInput.addEventListener('input', () => {
      this.profile.settings.sfxVolume = Number(sfxInput.value) / 100;
      document.getElementById('set-sfx-val')!.textContent = `${sfxInput.value}%`;
      this.callbacks.onSettingsChange(this.profile);
    });

    sensInput.addEventListener('input', () => {
      this.profile.settings.mouseSensitivity = Number(sensInput.value) / 100;
      document.getElementById('set-sens-val')!.textContent = `${this.profile.settings.mouseSensitivity.toFixed(1)}x`;
      this.callbacks.onSettingsChange(this.profile);
    });

    freeOrbitBtn.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.profile.settings.freeMouseOrbit = !this.profile.settings.freeMouseOrbit;
      this.syncSettingsUI();
      this.callbacks.onSettingsChange(this.profile);
    });

    autoBtn.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.profile.settings.autoFire = !this.profile.settings.autoFire;
      this.profile.autoFire = this.profile.settings.autoFire;
      this.syncSettingsUI();
      this.callbacks.onSettingsChange(this.profile);
    });

    qualBtn.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      this.profile.settings.pixelQuality =
        this.profile.settings.pixelQuality === 'retro' ? 'sharp' : 'retro';
      this.syncSettingsUI();
      this.callbacks.onSettingsChange(this.profile);
    });
  }

  private syncSettingsUI(): void {
    const s = this.profile.settings;
    const bgmPct = Math.round(s.bgmVolume * 100);
    const sfxPct = Math.round(s.sfxVolume * 100);
    const sensPct = Math.round(s.mouseSensitivity * 100);

    (document.getElementById('set-bgm') as HTMLInputElement).value = String(bgmPct);
    document.getElementById('set-bgm-val')!.textContent = `${bgmPct}%`;
    (document.getElementById('set-sfx') as HTMLInputElement).value = String(sfxPct);
    document.getElementById('set-sfx-val')!.textContent = `${sfxPct}%`;
    (document.getElementById('set-sens') as HTMLInputElement).value = String(sensPct);
    document.getElementById('set-sens-val')!.textContent = `${s.mouseSensitivity.toFixed(1)}x`;
    document.getElementById('set-freeorbit')!.textContent = s.freeMouseOrbit ? 'ON' : 'OFF';
    document.getElementById('set-autofire')!.textContent = s.autoFire ? 'ON' : 'OFF';
    document.getElementById('set-quality')!.textContent =
      s.pixelQuality === 'retro' ? 'RETRO 224P' : 'SHARP 320P';
  }

  public setSceneReady(): void {
    const startBtn = document.getElementById('btn-start-run') as HTMLButtonElement;
    startBtn.disabled = false;
    startBtn.dataset.gate = 'ready';
    startBtn.textContent = 'PLAY NOW';
  }

  public maybeShowFirstTimeTutorial(): void {
    if (!this.profile.tutorialCompleted && !this.tutorial.isOpen()) {
      this.hubOverlay.dataset.restoreAfterTutorial = '1';
      this.hubOverlay.classList.add('hidden');
      this.tutorial.open(false);
    }
  }

  public openTutorial(replay = true): void {
    if (!this.hubOverlay.classList.contains('hidden')) {
      this.hubOverlay.dataset.restoreAfterTutorial = '1';
      delete this.pauseOverlay.dataset.restoreAfterTutorial;
      this.hubOverlay.classList.add('hidden');
    } else if (!this.pauseOverlay.classList.contains('hidden')) {
      this.pauseOverlay.dataset.restoreAfterTutorial = '1';
      delete this.hubOverlay.dataset.restoreAfterTutorial;
      this.pauseOverlay.classList.add('hidden');
    }
    this.tutorial.open(replay);
  }

  public closeTutorial(): void {
    if (this.tutorial.isOpen()) {
      this.tutorial.close(false);
    }
  }

  public restoreOverlayAfterTutorial(): void {
    if (this.pauseOverlay.dataset.restoreAfterTutorial === '1') {
      delete this.pauseOverlay.dataset.restoreAfterTutorial;
      delete this.hubOverlay.dataset.restoreAfterTutorial;
      this.pauseOverlay.classList.remove('hidden');
    } else if (this.hubOverlay.dataset.restoreAfterTutorial === '1') {
      delete this.hubOverlay.dataset.restoreAfterTutorial;
      this.hubOverlay.classList.remove('hidden');
    } else if (this.hudOverlay.classList.contains('hidden')) {
      this.hubOverlay.classList.remove('hidden');
    }
  }

  public isTutorialOpen(): boolean {
    return this.tutorial.isOpen();
  }

  public getTutorialStep(): number {
    return this.tutorial.getCurrentStep();
  }

  public renderHub(profile: PlayerProfile): void {
    this.profile = profile;
    document.getElementById('hub-coins')!.textContent = formatCoins(profile.coins);
    document.getElementById('hub-best')!.textContent = formatCoins(profile.highScore);
    document.getElementById('hub-wave')!.textContent = String(profile.bestWave);
  }

  public showHub(): void {
    this.isShopVisible = false;
    this.shopOpenedFromVictory = false;
    this.previewStage.unmount();
    this.levelupToast.classList.remove('show');
    this.hubOverlay.classList.remove('hidden');
    this.hudOverlay.classList.add('hidden');
    this.shopOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.victoryOverlay.classList.add('hidden');
    this.gameoverOverlay.classList.add('hidden');
  }

  public showHud(): void {
    this.isShopVisible = false;
    this.shopOpenedFromVictory = false;
    this.previewStage.unmount();
    this.tutorial.close(false);
    this.hubOverlay.classList.add('hidden');
    this.hudOverlay.classList.remove('hidden');
    this.shopOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.victoryOverlay.classList.add('hidden');
    this.gameoverOverlay.classList.add('hidden');
    this.controlsOverlay.classList.add('hidden');
    this.howtoOverlay.classList.add('hidden');
    this.settingsOverlay.classList.add('hidden');
  }

  public showVictory(summary: LevelVictorySummary): void {
    this.isShopVisible = false;
    this.shopOpenedFromVictory = false;
    this.previewStage.unmount();
    this.levelupToast.classList.remove('show');
    this.shopOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');

    document.getElementById('victory-title')!.textContent = `LEVEL ${summary.clearedLevel} VICTORY!`;
    document.getElementById('victory-sub')!.textContent =
      `${summary.bossName} DEFEATED! (+${formatCoins(summary.bossBounty)} BOSS BOUNTY) — UPGRADE BEFORE LEVEL ${summary.nextLevel}!`;
    document.getElementById('vic-level')!.textContent = `LVL ${summary.clearedLevel}`;
    document.getElementById('vic-earned')!.textContent = `+${formatCoins(summary.levelCoinsEarned)}`;
    document.getElementById('vic-total-coins')!.textContent = formatCoins(summary.totalCoins);
    document.getElementById('vic-score')!.textContent = formatCoins(summary.score);
    document.getElementById('vic-next-header')!.textContent =
      `UP NEXT: LEVEL ${summary.nextLevel} • ${summary.nextThemeName} • BOSS: ${summary.nextBossName}`;
    document.getElementById('vic-next-threat')!.textContent = summary.nextThreatLabel;
    document.getElementById('btn-next-level')!.textContent = `NEXT LEVEL (LV.${summary.nextLevel}) →`;

    this.victoryOverlay.classList.remove('hidden');
  }

  public hideVictory(): void {
    this.shopOpenedFromVictory = false;
    this.victoryOverlay.classList.add('hidden');
  }

  public showShop(tab?: ShopTabId, fromVictory = false): void {
    if (tab) this.activeShopTab = tab;
    this.isShopVisible = true;
    this.shopOpenedFromVictory = fromVictory;
    this.clearFeedback();
    if (fromVictory) {
      this.victoryOverlay.classList.add('hidden');
    }
    const closeBtn = document.getElementById('btn-close-shop');
    if (closeBtn) {
      closeBtn.textContent = fromVictory ? 'BACK TO VICTORY' : 'RESUME';
    }
    this.selectedWeapon = this.profile.startingWeapon;
    this.selectedSkin = this.profile.skinId;
    this.previewLoadout = this.buildBasePreviewLoadout();

    this.shopOverlay.classList.remove('hidden');

    const stageHost = document.getElementById('shop-3d-stage');
    if (stageHost) {
      this.previewStage.mount(stageHost);
    }
    this.applyTabSelectionToPreview();
    this.renderShop();
  }

  public hideShop(): void {
    this.isShopVisible = false;
    this.previewStage.unmount();
    this.shopOverlay.classList.add('hidden');
    if (this.shopOpenedFromVictory) {
      document.getElementById('vic-total-coins')!.textContent = formatCoins(this.profile.coins);
      this.victoryOverlay.classList.remove('hidden');
      this.shopOpenedFromVictory = false;
    }
  }

  private showFeedback(result: PurchaseResult): void {
    const el = document.getElementById('shop-feedback-msg');
    if (!el) return;
    el.textContent = result.message;
    el.className = `shop-feedback-msg show ${result.ok ? 'success' : 'error'}`;
    window.clearTimeout(this.feedbackTimer);
    this.feedbackTimer = window.setTimeout(() => {
      el.classList.remove('show');
    }, 2800);
  }

  private clearFeedback(): void {
    const el = document.getElementById('shop-feedback-msg');
    if (el) {
      el.className = 'shop-feedback-msg';
      el.textContent = '';
    }
  }

  private rarityBadgeHtml(rarity: RarityId): string {
    const m = RARITY_META[rarity];
    return `<span class="rarity-pill" style="color:${m.colorCss};background:${m.bgCss}">${m.label}</span>`;
  }

  private applyTabSelectionToPreview(): void {
    this.previewLoadout = this.buildBasePreviewLoadout();
    const runWeaponLevels = this.callbacks.getRunWeaponLevels();

    if (this.activeShopTab === 'weapons') {
      const lv = Math.max(1, runWeaponLevels[this.selectedWeapon] ?? 1);
      this.previewLoadout.weaponId = this.selectedWeapon;
      this.previewLoadout.weaponLevel = Math.min(MAX_WEAPON_LEVEL, lv + (runWeaponLevels[this.selectedWeapon] ? 1 : 0));
    } else if (this.activeShopTab === 'skins') {
      this.previewLoadout.skinId = this.selectedSkin;
    } else if (this.activeShopTab === 'customize') {
      const c = this.selectedCustom;
      if (c.kind === 'avatar') this.previewLoadout.avatarId = c.id as AvatarId;
      else if (c.kind === 'palette') this.previewLoadout.paletteId = c.id as PaletteId;
      else if (c.kind === 'hair') this.previewLoadout.hairId = c.id as HairId;
      else if (c.kind === 'clothes') this.previewLoadout.clothesId = c.id as ClothesId;
      else if (c.kind === 'cosmetic') this.previewLoadout.cosmeticId = c.id as CosmeticId;
    }

    this.previewStage.setLoadout(this.previewLoadout);
  }

  private triggerActivePreviewDemo(): void {
    const runWeaponLevels = this.callbacks.getRunWeaponLevels();
    const runSkillLevels = this.callbacks.getRunSkillLevels();
    if (this.activeShopTab === 'skills') {
      const lv = Math.max(1, (runSkillLevels[this.selectedSkill] ?? 0) + 1);
      this.previewStage.triggerSkillDemo(this.selectedSkill, lv);
    } else {
      const wid = this.activeShopTab === 'weapons' ? this.selectedWeapon : this.profile.startingWeapon;
      const curLv = runWeaponLevels[wid] ?? 0;
      const demoLv = curLv > 0 ? Math.min(MAX_WEAPON_LEVEL, curLv + 1) : 1;
      this.previewStage.triggerWeaponDemo(wid, demoLv);
    }
  }

  public renderShop(): void {
    if (!this.isShopVisible) return;
    document.getElementById('shop-coins')!.textContent = formatCoins(this.profile.coins);

    document.querySelectorAll<HTMLButtonElement>('#shop-tabs .shop-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === this.activeShopTab);
    });

    const previewBtn = document.getElementById('btn-preview-attack');
    if (previewBtn) {
      previewBtn.textContent =
        this.activeShopTab === 'skills' ? 'PREVIEW SKILL' : 'PREVIEW ATTACK';
    }

    const listPane = document.getElementById('shop-list-pane')!;
    const inspector = document.getElementById('shop-inspector')!;
    listPane.innerHTML = '';
    inspector.innerHTML = '';

    this.applyTabSelectionToPreview();

    if (this.activeShopTab === 'weapons') {
      this.renderWeaponsTab(listPane, inspector);
    } else if (this.activeShopTab === 'skills') {
      this.renderSkillsTab(listPane, inspector);
    } else if (this.activeShopTab === 'power') {
      this.renderPowerTab(listPane, inspector);
    } else if (this.activeShopTab === 'skins') {
      this.renderSkinsTab(listPane, inspector);
    } else {
      this.renderCustomizeTab(listPane, inspector);
    }
  }

  private renderWeaponsTab(container: HTMLElement, inspector: HTMLElement): void {
    const grid = document.createElement('div');
    grid.className = 'shop-grid';
    const runLevels = this.callbacks.getRunWeaponLevels();

    for (const wid of Object.keys(WEAPONS) as WeaponId[]) {
      const w = WEAPONS[wid];
      const unlocked = this.profile.unlockedWeapons.includes(wid);
      const levelLocked = !unlocked && this.profile.bestWave < w.unlockLevel;
      const runLv = runLevels[wid] ?? 0;
      const cost = getWeaponCost(wid, unlocked, runLv);
      const maxed = runLv >= MAX_WEAPON_LEVEL;
      const isSelected = this.selectedWeapon === wid;

      const card = document.createElement('div');
      card.className = `shop-card ${runLv > 0 ? 'equipped' : unlocked ? 'owned' : ''} ${
        isSelected ? 'selected-preview' : ''
      } ${levelLocked ? 'locked-level' : ''}`;

      const statusText = maxed
        ? 'MAX LV.6'
        : runLv > 0
        ? `LV.${runLv}`
        : unlocked
        ? 'OWNED'
        : levelLocked
        ? `REQ LVL ${w.unlockLevel}`
        : 'LOCKED';

      card.innerHTML = `
        <div class="shop-card-top">
          <img class="px-icon" src="${getWeaponIcon(wid)}" alt="${w.name}">
          <div class="shop-card-meta">
            <div class="shop-card-title">${w.name}</div>
            <div class="shop-card-tag" style="color:${w.colorCss}">${w.effectTag} • ${statusText}</div>
          </div>
        </div>
        <div class="shop-card-desc">${w.shortDesc}</div>
        <div class="shop-card-price-row">
          ${this.rarityBadgeHtml(w.rarity)}
          <span style="color:${maxed ? 'var(--emerald)' : 'var(--gold)'}">${
            maxed ? 'MAXED' : `${formatCoins(cost)} COINS`
          }</span>
        </div>
      `;

      card.addEventListener('click', () => {
        this.callbacks.onPlayUiClick();
        this.selectedWeapon = wid;
        this.clearFeedback();
        this.renderShop();
        const curLv = runLevels[wid] ?? 0;
        this.previewStage.triggerWeaponDemo(wid, curLv > 0 ? Math.min(MAX_WEAPON_LEVEL, curLv + 1) : 1);
      });

      grid.appendChild(card);
    }
    container.appendChild(grid);

    // Build Inspector for selected weapon (with Current vs Upgraded Stat Comparison!)
    const w = WEAPONS[this.selectedWeapon];
    const unlocked = this.profile.unlockedWeapons.includes(w.id);
    const levelLocked = !unlocked && this.profile.bestWave < w.unlockLevel;
    const runLv = runLevels[w.id] ?? 0;
    const maxed = runLv >= MAX_WEAPON_LEVEL;
    const cost = getWeaponCost(w.id, unlocked, runLv);
    const curStats = getWeaponStats(w.id, Math.max(1, runLv));
    const nextStats = !maxed && runLv > 0 ? getWeaponStats(w.id, runLv + 1) : null;

    inspector.innerHTML = `
      <div class="inspector-head">
        <div class="inspector-name">${w.name}</div>
        ${this.rarityBadgeHtml(w.rarity)}
      </div>
      <div class="inspector-desc">${w.shortDesc}</div>
      <div class="stat-compare-box">
        <div class="stat-compare-row">
          <span class="stat-compare-label">LEVEL</span>
          <span class="stat-compare-vals">${
            runLv > 0
              ? nextStats
                ? `LV.${runLv} → <span class="up">LV.${runLv + 1}</span>`
                : `MAX LV.${runLv}`
              : 'LV.1 BASE'
          }</span>
        </div>
        <div class="stat-compare-row">
          <span class="stat-compare-label">ATTACK DMG</span>
          <span class="stat-compare-vals">${
            nextStats ? `${curStats.damage} → <span class="up">${nextStats.damage}</span>` : `${curStats.damage}`
          }</span>
        </div>
        <div class="stat-compare-row">
          <span class="stat-compare-label">FIRE RATE</span>
          <span class="stat-compare-vals">${
            nextStats
              ? `${curStats.ratePerSec}/s → <span class="up">${nextStats.ratePerSec}/s</span>`
              : `${curStats.ratePerSec}/s`
          }</span>
        </div>
        <div class="stat-compare-row">
          <span class="stat-compare-label">EFFECT</span>
          <span class="stat-compare-vals" style="color:${w.colorCss}">${
            nextStats && nextStats.specialLabel !== curStats.specialLabel
              ? `<span class="up">${nextStats.specialLabel}</span>`
              : curStats.specialLabel
          }</span>
        </div>
      </div>
    `;

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'btn-gold shop-card-btn';
    if (maxed) {
      actionBtn.textContent = 'MAX LEVEL REACHED';
      actionBtn.disabled = true;
    } else if (levelLocked) {
      actionBtn.textContent = `LOCKED — REACH LEVEL ${w.unlockLevel}`;
      actionBtn.disabled = true;
    } else if (!unlocked) {
      actionBtn.textContent = `BUY & EQUIP (${formatCoins(cost)} COINS)`;
    } else if (runLv === 0) {
      actionBtn.textContent = `EQUIP TO ARSENAL (${formatCoins(cost)} COINS)`;
    } else {
      actionBtn.textContent = `UPGRADE TO LV.${runLv + 1} (${formatCoins(cost)} COINS)`;
    }
    actionBtn.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      const res = this.callbacks.onBuyWeapon(w.id);
      this.showFeedback(res);
      if (res.ok) {
        this.renderShop();
      }
    });
    inspector.appendChild(actionBtn);
  }

  private renderSkillsTab(container: HTMLElement, inspector: HTMLElement): void {
    const grid = document.createElement('div');
    grid.className = 'shop-grid';
    const runLevels = this.callbacks.getRunSkillLevels();

    for (const sid of Object.keys(SKILLS) as SkillId[]) {
      const sk = SKILLS[sid];
      const unlocked = this.profile.unlockedSkills.includes(sid);
      const levelLocked = !unlocked && this.profile.bestWave < sk.unlockLevel;
      const runLv = runLevels[sid] ?? 0;
      const cost = getSkillCost(sid, unlocked, runLv);
      const maxed = runLv >= MAX_SKILL_LEVEL;
      const isSelected = this.selectedSkill === sid;

      const card = document.createElement('div');
      card.className = `shop-card ${runLv > 0 ? 'equipped' : ''} ${isSelected ? 'selected-preview' : ''} ${
        levelLocked ? 'locked-level' : ''
      }`;
      card.innerHTML = `
        <div class="shop-card-top">
          <img class="px-icon" src="${getSkillIcon(sid)}" alt="${sk.name}">
          <div class="shop-card-meta">
            <div class="shop-card-title">${sk.name}</div>
            <div class="shop-card-tag" style="color:${sk.colorCss}">[${sk.keyLabel}] • ${
              runLv > 0 ? `LV.${runLv}/${MAX_SKILL_LEVEL}` : levelLocked ? `REQ LVL ${sk.unlockLevel}` : 'LOCKED'
            }</div>
          </div>
        </div>
        <div class="shop-card-desc">${sk.shortDesc}</div>
        <div class="shop-card-price-row">
          ${this.rarityBadgeHtml(sk.rarity)}
          <span style="color:${maxed ? 'var(--emerald)' : 'var(--gold)'}">${
            maxed ? 'MAXED' : `${formatCoins(cost)} COINS`
          }</span>
        </div>
      `;

      card.addEventListener('click', () => {
        this.callbacks.onPlayUiClick();
        this.selectedSkill = sid;
        this.clearFeedback();
        this.renderShop();
        this.previewStage.triggerSkillDemo(sid, Math.max(1, runLv + 1));
      });
      grid.appendChild(card);
    }
    container.appendChild(grid);

    const sk = SKILLS[this.selectedSkill];
    const unlocked = this.profile.unlockedSkills.includes(sk.id);
    const levelLocked = !unlocked && this.profile.bestWave < sk.unlockLevel;
    const runLv = runLevels[sk.id] ?? 0;
    const maxed = runLv >= MAX_SKILL_LEVEL;
    const cost = getSkillCost(sk.id, unlocked, runLv);
    const curStats = getSkillStats(sk.id, Math.max(1, runLv));
    const nextStats = !maxed && runLv > 0 ? getSkillStats(sk.id, runLv + 1) : null;

    inspector.innerHTML = `
      <div class="inspector-head">
        <div class="inspector-name">${sk.name}</div>
        ${this.rarityBadgeHtml(sk.rarity)}
      </div>
      <div class="inspector-desc">${sk.shortDesc}</div>
      <div class="stat-compare-box">
        <div class="stat-compare-row">
          <span class="stat-compare-label">KEYBIND</span>
          <span class="stat-compare-vals" style="color:var(--gold)">${sk.keyLabel}</span>
        </div>
        <div class="stat-compare-row">
          <span class="stat-compare-label">DAMAGE</span>
          <span class="stat-compare-vals">${
            nextStats ? `${curStats.damage} → <span class="up">${nextStats.damage}</span>` : `${curStats.damage}`
          }</span>
        </div>
        <div class="stat-compare-row">
          <span class="stat-compare-label">COOLDOWN</span>
          <span class="stat-compare-vals">${
            nextStats
              ? `${curStats.cooldown}s → <span class="up">${nextStats.cooldown}s</span>`
              : `${curStats.cooldown}s`
          }</span>
        </div>
      </div>
    `;

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'btn-gold shop-card-btn';
    if (maxed) {
      actionBtn.textContent = 'MAX LEVEL REACHED';
      actionBtn.disabled = true;
    } else if (levelLocked) {
      actionBtn.textContent = `LOCKED — REACH LEVEL ${sk.unlockLevel}`;
      actionBtn.disabled = true;
    } else if (runLv === 0) {
      actionBtn.textContent = `UNLOCK SKILL (${formatCoins(cost)} COINS)`;
    } else {
      actionBtn.textContent = `UPGRADE TO LV.${runLv + 1} (${formatCoins(cost)} COINS)`;
    }
    actionBtn.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      const res = this.callbacks.onBuySkill(sk.id);
      this.showFeedback(res);
      if (res.ok) {
        this.renderShop();
      }
    });
    inspector.appendChild(actionBtn);
  }

  private renderPowerTab(container: HTMLElement, inspector: HTMLElement): void {
    const grid = document.createElement('div');
    grid.className = 'shop-grid';

    for (const pid of Object.keys(POWER_UPGRADES) as PowerUpgradeId[]) {
      const pw = POWER_UPGRADES[pid];
      const curLv = this.profile.powerLevels[pid] ?? 0;
      const cost = getPowerUpgradeCost(pid, curLv);
      const maxed = curLv >= pw.maxLevel;
      const isSelected = this.selectedPower === pid;

      const card = document.createElement('div');
      card.className = `shop-card ${curLv > 0 ? 'owned' : ''} ${isSelected ? 'selected-preview' : ''}`;
      card.innerHTML = `
        <div class="shop-card-top">
          <img class="px-icon" src="${getPowerIcon(pid)}" alt="${pw.name}">
          <div class="shop-card-meta">
            <div class="shop-card-title">${pw.name}</div>
            <div class="shop-card-tag" style="color:${pw.colorCss}">LV.${curLv}/${pw.maxLevel} (${pw.bonusPerLevelLabel})</div>
          </div>
        </div>
        <div class="shop-card-desc">${pw.desc}</div>
        <div class="shop-card-price-row">
          <span style="color:var(--cyan);font-size:10px">PERMANENT STAT</span>
          <span style="color:${maxed ? 'var(--emerald)' : 'var(--gold)'}">${
            maxed ? 'MAXED' : `${formatCoins(cost)} COINS`
          }</span>
        </div>
      `;

      card.addEventListener('click', () => {
        this.callbacks.onPlayUiClick();
        this.selectedPower = pid;
        this.clearFeedback();
        this.renderShop();
      });
      grid.appendChild(card);
    }
    container.appendChild(grid);

    const pw = POWER_UPGRADES[this.selectedPower];
    const curLv = this.profile.powerLevels[pw.id] ?? 0;
    const maxed = curLv >= pw.maxLevel;
    const cost = getPowerUpgradeCost(pw.id, curLv);

    inspector.innerHTML = `
      <div class="inspector-head">
        <div class="inspector-name">${pw.name}</div>
        <span class="rarity-pill" style="color:${pw.colorCss};background:rgba(255,255,255,0.08)">LV.${curLv}/${pw.maxLevel}</span>
      </div>
      <div class="inspector-desc">${pw.desc}</div>
      <div class="stat-compare-box">
        <div class="stat-compare-row">
          <span class="stat-compare-label">BONUS PER LV</span>
          <span class="stat-compare-vals" style="color:${pw.colorCss}">${pw.bonusPerLevelLabel}</span>
        </div>
        <div class="stat-compare-row">
          <span class="stat-compare-label">NEXT LEVEL</span>
          <span class="stat-compare-vals">${
            maxed ? 'MAXED OUT' : `LV.${curLv} → <span class="up">LV.${curLv + 1}</span>`
          }</span>
        </div>
      </div>
    `;

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'btn-gold shop-card-btn';
    if (maxed) {
      actionBtn.textContent = 'MAXED OUT';
      actionBtn.disabled = true;
    } else {
      actionBtn.textContent = `UPGRADE (${formatCoins(cost)} COINS)`;
    }
    actionBtn.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      const res = this.callbacks.onBuyPower(pw.id);
      this.showFeedback(res);
      if (res.ok) {
        this.renderShop();
      }
    });
    inspector.appendChild(actionBtn);
  }

  private renderSkinsTab(container: HTMLElement, inspector: HTMLElement): void {
    const grid = document.createElement('div');
    grid.className = 'shop-grid';

    for (const sk of SKIN_LIST) {
      const owned = this.profile.unlockedSkins.includes(sk.id);
      const equipped = this.profile.skinId === sk.id;
      const levelLocked = !owned && this.profile.bestWave < sk.unlockLevel;
      const isSelected = this.selectedSkin === sk.id;

      const card = document.createElement('div');
      card.className = `shop-card ${equipped ? 'equipped' : owned ? 'owned' : ''} ${
        isSelected ? 'selected-preview' : ''
      } ${levelLocked ? 'locked-level' : ''}`;
      card.innerHTML = `
        <div class="shop-card-top">
          <img class="px-icon" src="${getSkinIcon(sk.id)}" alt="${sk.name}">
          <div class="shop-card-meta">
            <div class="shop-card-title">${sk.name}</div>
            <div class="shop-card-tag" style="color:${sk.colorCss}">TIER ${sk.tier} • ${
              equipped ? 'EQUIPPED' : owned ? 'OWNED' : levelLocked ? `REQ LVL ${sk.unlockLevel}` : 'PREVIEW'
            }</div>
          </div>
        </div>
        <div class="shop-card-desc">${sk.desc}</div>
        <div class="shop-card-price-row">
          ${this.rarityBadgeHtml(sk.rarity)}
          <span style="color:${owned ? 'var(--emerald)' : 'var(--gold)'}">${
            equipped ? 'ACTIVE' : owned ? 'OWNED' : `${formatCoins(sk.cost)} COINS`
          }</span>
        </div>
      `;

      card.addEventListener('click', () => {
        this.callbacks.onPlayUiClick();
        this.selectedSkin = sk.id;
        this.clearFeedback();
        this.renderShop();
      });
      grid.appendChild(card);
    }
    container.appendChild(grid);

    const sk = SKINS[this.selectedSkin];
    const owned = this.profile.unlockedSkins.includes(sk.id);
    const equipped = this.profile.skinId === sk.id;
    const levelLocked = !owned && this.profile.bestWave < sk.unlockLevel;

    inspector.innerHTML = `
      <div class="inspector-head">
        <div class="inspector-name">${sk.name}</div>
        ${this.rarityBadgeHtml(sk.rarity)}
      </div>
      <div class="inspector-desc">${sk.desc}</div>
      <div class="stat-compare-box">
        <div class="stat-compare-row">
          <span class="stat-compare-label">SPEED BONUS</span>
          <span class="stat-compare-vals"><span class="up">+${Math.round(sk.speedBonus * 100)}%</span></span>
        </div>
        <div class="stat-compare-row">
          <span class="stat-compare-label">POWER BONUS</span>
          <span class="stat-compare-vals"><span class="up">+${Math.round(sk.damageBonus * 100)}%</span></span>
        </div>
        <div class="stat-compare-row">
          <span class="stat-compare-label">CRIT BONUS</span>
          <span class="stat-compare-vals"><span class="up">+${Math.round(sk.critBonus * 100)}%</span></span>
        </div>
        <div class="stat-compare-row">
          <span class="stat-compare-label">UNLOCK REQ</span>
          <span class="stat-compare-vals">ARENA LEVEL ${sk.unlockLevel}</span>
        </div>
      </div>
    `;

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'btn-gold shop-card-btn';
    if (equipped) {
      actionBtn.textContent = 'EQUIPPED';
      actionBtn.disabled = true;
    } else if (owned) {
      actionBtn.textContent = 'EQUIP SKIN';
    } else if (levelLocked) {
      actionBtn.textContent = `LOCKED — REACH LEVEL ${sk.unlockLevel}`;
      actionBtn.disabled = true;
    } else {
      actionBtn.textContent = `BUY SKIN (${formatCoins(sk.cost)} COINS)`;
    }
    actionBtn.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      const res = this.callbacks.onBuyOrEquipSkin(sk.id);
      this.showFeedback(res);
      if (res.ok) {
        this.renderShop();
      }
    });
    inspector.appendChild(actionBtn);
  }

  private renderCustomizeTab(container: HTMLElement, inspector: HTMLElement): void {
    const sections = document.createElement('div');
    sections.className = 'custom-sections';

    // 1. Hero Frame
    const frameSec = document.createElement('div');
    frameSec.innerHTML = `<div class="custom-sec-title">1. HERO FRAME</div>`;
    const frameGrid = document.createElement('div');
    frameGrid.className = 'mini-grid';
    for (const id of Object.keys(AVATARS) as AvatarId[]) {
      const cfg = AVATARS[id];
      const active = this.profile.avatarId === id;
      const selected = this.selectedCustom.kind === 'avatar' && this.selectedCustom.id === id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mini-item-btn ${active ? 'active' : ''}`;
      if (selected) btn.style.boxShadow = '0 0 0 2px #00f0ff';
      btn.innerHTML = `<div class="mini-item-name">${cfg.name}</div><div class="mini-item-cost owned">${active ? 'EQUIPPED' : cfg.role}</div>`;
      btn.addEventListener('click', () => {
        this.callbacks.onPlayUiClick();
        this.selectedCustom = { kind: 'avatar', id };
        this.clearFeedback();
        this.renderShop();
      });
      frameGrid.appendChild(btn);
    }
    frameSec.appendChild(frameGrid);
    sections.appendChild(frameSec);

    // 2. Color Palette
    const palSec = document.createElement('div');
    palSec.innerHTML = `<div class="custom-sec-title">2. PLAYER COLOR</div>`;
    const palGrid = document.createElement('div');
    palGrid.className = 'mini-grid';
    for (const id of Object.keys(PALETTES) as PaletteId[]) {
      const pal = PALETTES[id];
      const owned = this.profile.unlockedPalettes.includes(id);
      const active = this.profile.paletteId === id;
      const selected = this.selectedCustom.kind === 'palette' && this.selectedCustom.id === id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mini-item-btn ${active ? 'active' : ''}`;
      if (selected) btn.style.boxShadow = '0 0 0 2px #00f0ff';
      btn.innerHTML = `
        <div class="swatch-dot" style="background:${pal.primaryCss};box-shadow:0 0 8px ${pal.primaryCss}"></div>
        <div class="mini-item-name">${pal.name}</div>
        <div class="mini-item-cost ${owned ? 'owned' : ''}">${active ? 'EQUIPPED' : owned ? 'OWNED' : `${formatCoins(pal.cost)}`}</div>
      `;
      btn.addEventListener('click', () => {
        this.callbacks.onPlayUiClick();
        this.selectedCustom = { kind: 'palette', id };
        this.clearFeedback();
        this.renderShop();
      });
      palGrid.appendChild(btn);
    }
    palSec.appendChild(palGrid);
    sections.appendChild(palSec);

    // 3. Hair, 4. Clothes, 5. Cosmetics
    sections.appendChild(
      this.buildCustomPartSection('3. HAIR STYLE', 'hair', HAIR_STYLES, this.profile.hairId, this.profile.unlockedHairs)
    );
    sections.appendChild(
      this.buildCustomPartSection(
        '4. CLOTHES & ARMOR',
        'clothes',
        CLOTHES_STYLES,
        this.profile.clothesId,
        this.profile.unlockedClothes
      )
    );
    sections.appendChild(
      this.buildCustomPartSection(
        '5. COSMETICS & ACCESSORIES',
        'cosmetic',
        COSMETIC_ITEMS,
        this.profile.cosmeticId,
        this.profile.unlockedCosmetics
      )
    );

    container.appendChild(sections);

    // Build Inspector for selected custom part
    this.renderCustomizeInspector(inspector);
  }

  private renderCustomizeInspector(inspector: HTMLElement): void {
    const sel = this.selectedCustom;
    let name = '';
    let desc = '';
    let rarity: RarityId = 'starter';
    let cost = 0;
    let owned = true;
    let equipped = false;

    if (sel.kind === 'avatar') {
      const av = AVATARS[sel.id as AvatarId];
      name = av.name;
      desc = `${av.role} • Base HP: ${av.baseHp} • Speed: ${av.baseSpeed}`;
      equipped = this.profile.avatarId === av.id;
    } else if (sel.kind === 'palette') {
      const pal = PALETTES[sel.id as PaletteId];
      name = pal.name;
      desc = 'Applies custom primary, accent & energy glow colors to your 3D pixel hero.';
      rarity = pal.rarity;
      cost = pal.cost;
      owned = this.profile.unlockedPalettes.includes(pal.id);
      equipped = this.profile.paletteId === pal.id;
    } else if (sel.kind === 'hair') {
      const h = HAIR_STYLES[sel.id as HairId];
      name = h.name;
      desc = h.desc;
      rarity = h.rarity;
      cost = h.cost;
      owned = this.profile.unlockedHairs.includes(h.id);
      equipped = this.profile.hairId === h.id;
    } else if (sel.kind === 'clothes') {
      const c = CLOTHES_STYLES[sel.id as ClothesId];
      name = c.name;
      desc = c.desc;
      rarity = c.rarity;
      cost = c.cost;
      owned = this.profile.unlockedClothes.includes(c.id);
      equipped = this.profile.clothesId === c.id;
    } else {
      const co = COSMETIC_ITEMS[sel.id as CosmeticId];
      name = co.name;
      desc = co.desc;
      rarity = co.rarity;
      cost = co.cost;
      owned = this.profile.unlockedCosmetics.includes(co.id);
      equipped = this.profile.cosmeticId === co.id;
    }

    inspector.innerHTML = `
      <div class="inspector-head">
        <div class="inspector-name">${name}</div>
        ${this.rarityBadgeHtml(rarity)}
      </div>
      <div class="inspector-desc">${desc}</div>
      <div class="stat-compare-box">
        <div class="stat-compare-row">
          <span class="stat-compare-label">PREVIEW STATUS</span>
          <span class="stat-compare-vals" style="color:${equipped ? 'var(--emerald)' : 'var(--cyan)'}">${
            equipped ? 'EQUIPPED' : owned ? 'OWNED — READY' : `${formatCoins(cost)} COINS`
          }</span>
        </div>
      </div>
    `;

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'btn-gold shop-card-btn';
    if (equipped) {
      actionBtn.textContent = 'EQUIPPED';
      actionBtn.disabled = true;
    } else if (owned) {
      actionBtn.textContent = 'EQUIP ITEM';
    } else {
      actionBtn.textContent = `BUY & EQUIP (${formatCoins(cost)} COINS)`;
    }
    actionBtn.addEventListener('click', () => {
      this.callbacks.onPlayUiClick();
      const res = this.callbacks.onBuyOrEquipCustom(sel.kind, sel.id);
      this.showFeedback(res);
      if (res.ok) {
        this.renderShop();
      }
    });
    inspector.appendChild(actionBtn);
  }

  private buildCustomPartSection<T extends string>(
    title: string,
    kind: 'hair' | 'clothes' | 'cosmetic',
    catalog: Record<T, { id: T; name: string; cost: number; colorCss: string }>,
    currentId: T,
    unlockedList: T[]
  ): HTMLElement {
    const sec = document.createElement('div');
    sec.innerHTML = `<div class="custom-sec-title">${title}</div>`;
    const grid = document.createElement('div');
    grid.className = 'mini-grid';

    for (const id of Object.keys(catalog) as T[]) {
      const item = catalog[id];
      const owned = unlockedList.includes(id);
      const active = currentId === id;
      const selected = this.selectedCustom.kind === kind && this.selectedCustom.id === id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mini-item-btn ${active ? 'active' : ''}`;
      if (selected) btn.style.boxShadow = '0 0 0 2px #00f0ff';
      btn.innerHTML = `
        <img src="${getCustomPartIcon(kind, id, item.colorCss)}" alt="${item.name}">
        <div class="mini-item-name">${item.name}</div>
        <div class="mini-item-cost ${owned ? 'owned' : ''}">${active ? 'EQUIPPED' : owned ? 'OWNED' : `${formatCoins(item.cost)}`}</div>
      `;
      btn.addEventListener('click', () => {
        this.callbacks.onPlayUiClick();
        this.selectedCustom = { kind, id };
        this.clearFeedback();
        this.renderShop();
      });
      grid.appendChild(btn);
    }
    sec.appendChild(grid);
    return sec;
  }

  public setMutedDisplay(muted: boolean): void {
    this.hudEls.muteBtn.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
  }

  public showLevelUpToast(level: number, boostSummary: string): void {
    const titleEl = document.getElementById('levelup-toast-title');
    const subEl = document.getElementById('levelup-toast-sub');
    if (titleEl) titleEl.textContent = `LEVEL UP! LV.${level}`;
    if (subEl) subEl.textContent = boostSummary;
    this.levelupToast.classList.remove('show');
    void this.levelupToast.offsetWidth;
    this.levelupToast.classList.add('show');
    window.clearTimeout(this.levelupToastTimer);
    this.levelupToastTimer = window.setTimeout(() => {
      this.levelupToast.classList.remove('show');
    }, 2200);
  }

  public setPaused(paused: boolean): void {
    this.pauseOverlay.classList.toggle('hidden', !paused);
    if (!paused) {
      if (this.settingsOverlay.dataset.returnToPause === '1') {
        delete this.settingsOverlay.dataset.returnToPause;
        this.settingsOverlay.classList.add('hidden');
      }
    }
  }

  public showGameOver(summary: RunSummary): void {
    this.isShopVisible = false;
    this.shopOpenedFromVictory = false;
    this.previewStage.unmount();
    this.levelupToast.classList.remove('show');
    this.shopOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.victoryOverlay.classList.add('hidden');
    this.hudOverlay.classList.add('hidden');

    document.getElementById('gameover-title')!.textContent = summary.isNewBest
      ? 'NEW HIGH SCORE!'
      : 'PIX RUMBLE RUN COMPLETE';
    document.getElementById('gameover-sub')!.textContent =
      `Earned +${formatCoins(summary.coinsEarned)} Pix Coins (Total Banked: ${formatCoins(summary.totalCoins)})`;
    document.getElementById('go-score')!.textContent = formatCoins(summary.score);
    document.getElementById('go-wave')!.textContent = `LVL ${summary.wave}`;
    document.getElementById('go-kills')!.textContent = String(summary.kills);
    document.getElementById('go-coins')!.textContent = `+${formatCoins(summary.coinsEarned)}`;
    this.gameoverOverlay.classList.remove('hidden');
  }

  private formatEta(sec: number): string {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  public updateHud(snap: HudSnapshot): void {
    const els = this.hudEls;
    const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
    const xpPct = Math.max(0, Math.min(100, (snap.xp / Math.max(1, snap.xpToNext)) * 100));

    els.hpFill.style.width = `${hpPct}%`;
    els.hpText.textContent = `${Math.ceil(snap.hp)} / ${Math.ceil(snap.maxHp)}`;
    els.xpFill.style.width = `${xpPct}%`;
    els.levelText.textContent = `XP LV${snap.level}`;
    els.xpText.textContent = `${Math.floor(snap.xp)} / ${snap.xpToNext}`;
    els.coins.textContent = formatCoins(snap.coins);
    els.skinBadge.textContent = SKINS[this.profile.skinId].name.split(' ')[0];

    els.waveText.textContent = `LEVEL ${snap.wave} • ${snap.themeName}`;
    els.waveFill.style.width = `${Math.round(snap.waveProgress * 100)}%`;
    els.bossEta.textContent = snap.boss
      ? 'BOSS LIVE'
      : snap.bossIncoming
      ? 'BOSS!'
      : `W${snap.wavePhase}/3 • ${this.formatEta(snap.bossEtaSeconds)}`;

    els.score.textContent = formatCoins(snap.score);
    els.kills.textContent = String(snap.kills);
    els.combo.textContent = `x${snap.combo.toFixed(1)}`;

    if (els.camBtn) {
      els.camBtn.textContent = snap.cameraMode === 'behind' ? 'CAM: 3D' : 'CAM: SIDE';
      els.camBtn.classList.toggle('active', snap.cameraMode === 'side');
    }

    els.autoBtn.textContent = snap.autoFire ? 'AUTO: ON' : 'AUTO: OFF';
    els.autoBtn.classList.toggle('active', snap.autoFire);

    els.muteBtn.textContent = snap.muted ? 'SFX: OFF' : 'SFX: ON';

    if (snap.boss) {
      els.bossWrap.classList.remove('hidden');
      const bpct = Math.max(0, Math.min(100, (snap.boss.hp / Math.max(1, snap.boss.maxHp)) * 100));
      els.bossName.textContent = `${snap.boss.name} — ${snap.boss.subtitle}`;
      els.bossHpText.textContent = `${Math.ceil(bpct)}%`;
      els.bossHpFill.style.width = `${bpct}%`;
      els.bossHpFill.style.background = snap.boss.colorCss;
      els.bossWrap.style.borderColor = snap.boss.colorCss;
    } else {
      els.bossWrap.classList.add('hidden');
    }

    this.updateSlot('dash', 1, snap.dashCd, snap.dashMaxCd);
    this.updateSlot('nova', snap.skills.nova.level, snap.skills.nova.cd, snap.skills.nova.maxCd);
    this.updateSlot('blades', snap.skills.blades.level, snap.skills.blades.cd, snap.skills.blades.maxCd);
    this.updateSlot('strike', snap.skills.strike.level, snap.skills.strike.cd, snap.skills.strike.maxCd);
    this.updateSlot('meteor', snap.skills.meteor.level, snap.skills.meteor.cd, snap.skills.meteor.maxCd);
  }

  private updateSlot(slot: string, level: number, cd: number, maxCd: number): void {
    const syncButton = (
      btn: HTMLButtonElement | null,
      mask: HTMLElement | null,
      text: HTMLElement | null
    ) => {
      if (!btn || !mask || !text) return;
      if (level <= 0) {
        btn.classList.add('locked');
        btn.classList.remove('ready');
        mask.style.height = '0%';
        text.textContent = 'SHOP';
        return;
      }

      btn.classList.remove('locked');
      if (cd <= 0.05) {
        btn.classList.add('ready');
        mask.style.height = '0%';
        text.textContent = slot === 'dash' ? 'RDY' : `LV${level}`;
      } else {
        btn.classList.remove('ready');
        const pct = Math.min(100, (cd / Math.max(0.1, maxCd)) * 100);
        mask.style.height = `${pct}%`;
        text.textContent = `${cd.toFixed(1)}s`;
      }
    };

    const cached = this.hudEls.slots[slot];
    if (!cached) return;
    syncButton(cached.deskBtn, cached.deskMask, cached.deskText);
    syncButton(cached.touchBtn, cached.touchMask, cached.touchText);
  }

  public dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.previewStage.dispose();
    window.clearTimeout(this.levelupToastTimer);
    window.clearTimeout(this.feedbackTimer);
  }
}
