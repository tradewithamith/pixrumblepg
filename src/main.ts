import { registerAutoSave } from '@pillowfort/web-kit/platform';
import { GameAudio } from './audio';
import {
  AVATARS,
  CLOTHES_STYLES,
  COSMETIC_ITEMS,
  HAIR_STYLES,
  PALETTES,
} from './config';
import {
  canClaimDailyMysteryBox,
  getUtcDateKey,
  pickWeightedDailyReward,
} from './dailyReward';
import { EconomyService } from './economy';
import { playgama } from './playgama';
import {
  getLastProfileLoadDiagnostics,
  loadMutePreference,
  loadPlayerProfile,
  reconcileProfileAfterSignIn,
  saveMutePreference,
  savePlayerProfile,
} from './storage';
import type {
  AvatarId,
  ClothesId,
  CosmeticId,
  HairId,
  LeaderboardCategory,
  PaletteId,
  PlayerProfile,
  PowerUpgradeId,
  SkillId,
  SkinId,
  WeaponId,
} from './types';
import { GameUI } from './ui';
import { Arena3D } from './world/Arena3D';

async function bootstrap(): Promise<void> {
  const container = document.getElementById('game-container')!;
  let arena!: Arena3D;
  let ui!: GameUI;
  let gameAudio: GameAudio | null = null;
  let reviveUsedThisRun = false;
  let lastVictoryCoinsEarned = 0;
  let lastVictoryBonusClaimed = false;
  let dailyBoxInFlight = false;
  let wasPlayingBeforeAd = false;
  let pausedByPlatform = false;
  let pausedByOrientation = false;
  let platformPaused = false;
  let orientationBlocked = false;
  let adActive = false;
  let pendingExternalMuted: boolean | null = null;

  const rotateOverlay = document.getElementById('rotate-overlay');
  const rotateLockBtn = document.getElementById('btn-rotate-lock') as HTMLButtonElement | null;
  const rotateStatusEl = document.getElementById('rotate-lock-status');

  const syncSuspendedAudio = () => {
    gameAudio?.setAdMuted(platformPaused || adActive || orientationBlocked);
  };

  const applyOrientationState = () => {
    const mobileOrTablet = playgama.isMobileOrTablet();
    const isPortrait = mobileOrTablet && playgama.getOrientation() === 'portrait';
    const wasBlocked = orientationBlocked;
    orientationBlocked = isPortrait;

    document.body.classList.toggle('portrait-blocked', isPortrait);
    rotateOverlay?.classList.toggle('hidden', !isPortrait);
    syncSuspendedAudio();

    if (!arena) return;

    if (isPortrait) {
      arena.cancelTouchInputs();
      if (arena.screenMode === 'playing') {
        pausedByOrientation = true;
        const paused = arena.togglePause();
        ui?.setPaused(paused);
      }
      playgama.sendGameplayStopped();
    } else if (wasBlocked && !isPortrait) {
      if (!adActive && !platformPaused && pausedByOrientation && arena.screenMode === 'paused') {
        pausedByOrientation = false;
        const paused = arena.togglePause();
        ui?.setPaused(paused);
      }
      arena.refreshTouchMode();
      arena.resetFrameTimer();
      if (gameAudio) ui?.setMutedDisplay(gameAudio.isMuted());
    }
  };

  const syncPlatformUi = () => {
    ui?.setPlatformCapabilities({
      leaderboardVisible: playgama.canShowLeaderboardUI(),
      rewardedSupported: playgama.isRewardedSupported(),
      authorizationSupported: playgama.isAuthorizationSupported(),
      isAuthorized: playgama.isPlayerAuthorized(),
    });
  };

  // 1. Initialize Playgama Bridge v2 FIRST so cloud storage is ready before gameplay/economy init
  await playgama.init({
    onAudioStateChange: (isEnabled) => {
      if (!gameAudio) {
        pendingExternalMuted = !isEnabled;
        return;
      }
      gameAudio.setExternalMute(!isEnabled);
      ui?.setMutedDisplay(gameAudio.isMuted());
    },
    onPauseStateChange: (isPaused) => {
      platformPaused = isPaused;
      syncSuspendedAudio();
      if (!arena) return;
      if (isPaused) {
        if (arena.screenMode === 'playing') {
          pausedByPlatform = true;
          const paused = arena.togglePause();
          ui?.setPaused(paused);
        }
        playgama.sendGameplayStopped();
      } else {
        if (!adActive && !orientationBlocked && pausedByPlatform && arena.screenMode === 'paused') {
          pausedByPlatform = false;
          const paused = arena.togglePause();
          ui?.setPaused(paused);
        }
        arena.resetFrameTimer();
        if (gameAudio) ui?.setMutedDisplay(gameAudio.isMuted());
      }
    },
    onAdVisibilityChange: (isShowingAd) => {
      adActive = isShowingAd;
      syncSuspendedAudio();
      if (!arena) return;
      if (isShowingAd) {
        if (arena.screenMode === 'playing') {
          wasPlayingBeforeAd = true;
          const paused = arena.togglePause();
          ui?.setPaused(paused);
        }
        playgama.sendGameplayStopped();
      } else {
        if (!platformPaused && !orientationBlocked && wasPlayingBeforeAd && arena.screenMode === 'paused') {
          wasPlayingBeforeAd = false;
          const paused = arena.togglePause();
          ui?.setPaused(paused);
        }
        arena.resetFrameTimer();
        if (gameAudio) ui?.setMutedDisplay(gameAudio.isMuted());
      }
    },
    onOrientationChange: () => {
      applyOrientationState();
    },
    onAuthStateChange: () => {
      syncPlatformUi();
    },
  });

  // 2. Load player progress, mute preference, and leaderboard watermarks via Bridge Storage BEFORE init
  const [profile, savedMuted] = await Promise.all([
    loadPlayerProfile(),
    loadMutePreference(),
    playgama.hydrateLeaderboardWatermarksFromStorage(),
  ]);

  const audio = new GameAudio(profile.settings.bgmVolume, profile.settings.sfxVolume, {
    initialMuted: savedMuted,
    onUserMuteChange: (muted) => {
      void saveMutePreference(muted);
    },
  });
  gameAudio = audio;
  if (pendingExternalMuted !== null) {
    audio.setExternalMute(pendingExternalMuted);
  }
  syncSuspendedAudio();
  void audio.preload();

  let coinSyncTimer: number | null = null;
  let pendingCoinBalance: number | null = null;

  const scheduleTotalCoinsSync = (balance: number) => {
    const safeBalance = Math.max(0, Math.floor(balance));
    if (safeBalance <= playgama.getStatus().lastSubmittedScores.total_coins) return;
    pendingCoinBalance = safeBalance;
    if (coinSyncTimer !== null) return;
    coinSyncTimer = window.setTimeout(() => {
      coinSyncTimer = null;
      const toSend = pendingCoinBalance;
      pendingCoinBalance = null;
      if (toSend !== null) {
        void playgama.submitLeaderboardValue('total_coins', toSend);
      }
    }, 1500);
  };

  const flushTotalCoinsSync = () => {
    if (coinSyncTimer !== null) {
      window.clearTimeout(coinSyncTimer);
      coinSyncTimer = null;
    }
    const toSend = pendingCoinBalance ?? Math.max(0, Math.floor(profile.coins));
    pendingCoinBalance = null;
    void playgama.submitLeaderboardValue('total_coins', toSend);
  };

  const syncLeaderboards = () => {
    if (coinSyncTimer !== null) {
      window.clearTimeout(coinSyncTimer);
      coinSyncTimer = null;
    }
    pendingCoinBalance = null;
    void playgama.syncAllLeaderboards({
      coins: profile.coins,
      highScore: profile.highScore,
      highestCompletedLevel: profile.highestCompletedLevel ?? 0,
    });
  };

  const economy = new EconomyService({
    onCoinsChanged: (newBalance, delta) => {
      if (delta > 0) {
        scheduleTotalCoinsSync(newBalance);
      }
    },
    onPersist: (p) => {
      void savePlayerProfile(p, { reason: 'user' });
    },
  });

  const startRun = (fromGameOver = false) => {
    if (playgama.isAdInFlight() || orientationBlocked) return;
    if (playgama.isMobileOrTablet()) {
      void playgama.requestLandscapeOrientation();
    }
    const launch = () => {
      audio.unlockAndPlayBgm();
      reviveUsedThisRun = false;
      lastVictoryBonusClaimed = false;
      playgama.hideBanner();
      ui.showHud();
      arena.startNewRun();
      playgama.sendLevelStarted(1);
    };

    if (fromGameOver && playgama.isInterstitialSupported() && playgama.getInterstitialCooldownRemainingMs() === 0) {
      void playgama.showInterstitial('play_again').finally(launch);
    } else {
      launch();
    }
  };

  const nextLevel = () => {
    if (playgama.isAdInFlight()) return;
    const advance = () => {
      lastVictoryBonusClaimed = false;
      playgama.hideBanner();
      ui.hideVictory();
      arena.startNextLevel();
      playgama.sendLevelStarted(arena.getPublicState().wave);
    };

    if (playgama.isInterstitialSupported() && playgama.getInterstitialCooldownRemainingMs() === 0) {
      void playgama.showInterstitial('next_level').finally(advance);
    } else {
      advance();
    }
  };

  const openShop = () => {
    if (playgama.isAdInFlight()) return;
    const fromVictory = arena.screenMode === 'victory';
    if (arena.openShop()) {
      playgama.hideBanner();
      ui.setPaused(false);
      ui.showShop(undefined, fromVictory);
    }
  };

  const closeShop = () => {
    if (arena.closeShop()) {
      ui.hideShop();
    }
  };

  const toggleShop = () => {
    if (arena.screenMode === 'playing' || arena.screenMode === 'victory' || arena.screenMode === 'paused') {
      openShop();
    } else if (arena.screenMode === 'shop') {
      closeShop();
    }
  };

  const togglePause = () => {
    if (orientationBlocked) return;
    pausedByPlatform = false;
    pausedByOrientation = false;
    const paused = arena.togglePause();
    ui.setPaused(paused);
  };

  ui = new GameUI(profile, {
    onProfileChange: (p, healDelta = false) => {
      void savePlayerProfile(p, { reason: 'user' });
      arena?.syncProfileStatsToRun(healDelta);
      ui.renderHub(p);
    },
    onSettingsChange: (p) => {
      audio.setBgmVolume(p.settings.bgmVolume);
      audio.setSfxVolume(p.settings.sfxVolume);
      void savePlayerProfile(p, { reason: 'user' });
      arena?.applySettings();
    },
    onStartRun: () => startRun(!document.getElementById('gameover-overlay')?.classList.contains('hidden')),
    onNextLevel: nextLevel,
    onToggleAutoFire: () => {
      profile.settings.autoFire = !profile.settings.autoFire;
      profile.autoFire = profile.settings.autoFire;
      void savePlayerProfile(profile, { reason: 'user' });
    },
    onToggleCameraMode: () => {
      arena.toggleCameraMode();
    },
    onToggleMute: () => {
      const muted = audio.toggleMute();
      ui.setMutedDisplay(muted);
    },
    onTogglePause: togglePause,
    onOpenShop: openShop,
    onCloseShop: closeShop,
    onOpenLeaderboard: async (category: LeaderboardCategory) => {
      const lbType = playgama.getLeaderboardType();
      if (lbType === 'native_popup') {
        await playgama.showNativeLeaderboard(category);
        return 'native';
      }
      return playgama.getLeaderboardEntries(category, 'permanent');
    },
    getPlayerIdentityLabel: () => playgama.getPlayerIdentity().name,
    onSignIn: () => {
      // Call authorizePlayer() synchronously inside the click handler so bridge.player.authorize({})
      // retains the browser/platform user gesture context.
      const authPromise = playgama.authorizePlayer();
      return authPromise.then(async (res) => {
        if (res.status === 'authorized') {
          await reconcileProfileAfterSignIn(profile);
          await playgama.hydrateLeaderboardWatermarksFromStorage(true);
          arena?.syncProfileStatsToRun(false);
          ui.renderHub(profile);
          syncLeaderboards();
        }
        syncPlatformUi();
        return res;
      });
    },
    onWatchReviveAd: async () => {
      if (reviveUsedThisRun || arena.screenMode !== 'gameover' || playgama.isAdInFlight()) {
        return 'unavailable';
      }
      const status = await playgama.showRewarded('revive');
      if (status === 'rewarded' && !reviveUsedThisRun && arena.screenMode === 'gameover') {
        if (arena.revivePlayer()) {
          reviveUsedThisRun = true;
          playgama.hideBanner();
          return 'rewarded';
        }
        return 'failed';
      }
      return status === 'rewarded' ? 'failed' : status;
    },
    onWatchDoubleCoinsAd: async () => {
      if (lastVictoryBonusClaimed || lastVictoryCoinsEarned <= 0 || playgama.isAdInFlight()) {
        return { status: 'unavailable', bonusCoins: 0 };
      }
      const coinsToGrant = lastVictoryCoinsEarned;
      const status = await playgama.showRewarded('double_coins');
      if (status === 'rewarded' && !lastVictoryBonusClaimed && coinsToGrant > 0) {
        lastVictoryBonusClaimed = true;
        const before = profile.coins;
        economy.grantCoins(profile, coinsToGrant, 'rewarded_ad');
        const bonus = Math.max(0, profile.coins - before);
        await savePlayerProfile(profile, { reason: 'user' });
        ui.renderHub(profile);
        return { status: 'rewarded', bonusCoins: bonus };
      }
      return { status: status === 'rewarded' ? 'failed' : status, bonusCoins: 0 };
    },
    onOpenDailyMysteryBox: async () => {
      if (!canClaimDailyMysteryBox(profile.dailyRewardLastClaimDate)) {
        return { status: 'already_claimed' };
      }
      if (dailyBoxInFlight || playgama.isAdInFlight()) {
        return { status: 'unavailable' };
      }
      dailyBoxInFlight = true;
      try {
        const status = await playgama.showRewarded('daily_mystery_box');
        if (status !== 'rewarded') {
          return { status };
        }
        // Re-verify daily claim eligibility immediately after genuine rewarded callback
        if (!canClaimDailyMysteryBox(profile.dailyRewardLastClaimDate)) {
          return { status: 'already_claimed' };
        }
        const { tier, index } = pickWeightedDailyReward();
        profile.dailyRewardLastClaimDate = getUtcDateKey();
        profile.dailyRewardLastAmount = tier.amount;
        economy.grantCoins(profile, tier.amount, 'daily_mystery_box');
        await savePlayerProfile(profile, { reason: 'user' });
        return { status: 'rewarded', tier, index };
      } finally {
        dailyBoxInFlight = false;
      }
    },
    onDailyMysteryBoxCollected: () => {
      ui.renderHub(profile);
    },
    onPlayDailyBoxSfx: (event, progress = 0) => {
      if (event === 'open') {
        audio.playSfx('ui', { volume: 0.65, rate: 1.15, jitter: 0 });
      } else if (event === 'tick') {
        const rate = 0.85 + Math.min(1, Math.max(0, progress)) * 0.55;
        audio.playSfx('ui', { volume: 0.34, rate, jitter: 0.02 });
      } else if (event === 'reveal') {
        audio.playSfx('levelup', { volume: 0.72, rate: 1.0, jitter: 0 });
      } else if (event === 'jackpot') {
        audio.playSfx('levelup', { volume: 0.85, rate: 1.12, jitter: 0 });
        window.setTimeout(() => {
          audio.playSfx('coin', { volume: 0.8, rate: 1.18, jitter: 0.04 });
        }, 160);
      } else if (event === 'collect') {
        audio.playSfx('coin', { volume: 0.85, rate: 1.05, jitter: 0.02 });
      }
    },
    onBuyWeapon: (wid: WeaponId) => {
      const runLv = arena.getWeaponLevels()[wid] ?? 0;
      const res = economy.buyOrUpgradeWeapon(profile, wid, runLv, () => {
        arena.grantShopWeapon(wid);
        arena.applyPlayerCosmetics();
      });
      if (res.ok) {
        audio.playSfx('levelup', { volume: 0.65 });
        ui.renderHub(profile);
      }
      return res;
    },
    onBuySkill: (sid: SkillId) => {
      const runLv = arena.getSkillLevels()[sid] ?? 0;
      const res = economy.buyOrUpgradeSkill(profile, sid, runLv, () => {
        arena.grantShopSkill(sid);
      });
      if (res.ok) {
        audio.playSfx('levelup', { volume: 0.65 });
        ui.renderHub(profile);
      }
      return res;
    },
    onBuyPower: (pid: PowerUpgradeId) => {
      const res = economy.buyPowerUpgrade(profile, pid, () => {
        arena.syncProfileStatsToRun(pid === 'hp');
      });
      if (res.ok) {
        audio.playSfx('levelup', { volume: 0.65 });
        ui.renderHub(profile);
      }
      return res;
    },
    onBuyOrEquipSkin: (sid: SkinId) => {
      const res = economy.buyOrEquipSkin(profile, sid, () => {
        arena.syncProfileStatsToRun(false);
      });
      if (res.ok) {
        audio.playSfx('levelup', { volume: 0.7 });
        ui.renderHub(profile);
      }
      return res;
    },
    onBuyOrEquipCustom: (kind, id) => {
      if (kind === 'avatar') {
        const avId = id as AvatarId;
        if (!(avId in AVATARS)) {
          return { ok: false, spent: 0, action: 'failed', reason: 'invalid_item', message: 'Invalid frame.' };
        }
        profile.avatarId = avId;
        savePlayerProfile(profile);
        arena.syncProfileStatsToRun(false);
        audio.playSfx('levelup', { volume: 0.6 });
        return { ok: true, spent: 0, action: 'equipped', message: `Equipped ${AVATARS[avId].name}!` };
      }
      if (kind === 'palette') {
        const palId = id as PaletteId;
        const pal = PALETTES[palId];
        const res = economy.buyOrEquipCustomPart(profile, palId, pal.name, pal.cost, profile.unlockedPalettes, () => {
          profile.paletteId = palId;
          arena.applyPlayerCosmetics();
        });
        if (res.ok) {
          audio.playSfx('levelup', { volume: 0.6 });
          ui.renderHub(profile);
        }
        return res;
      }
      if (kind === 'hair') {
        const hId = id as HairId;
        const h = HAIR_STYLES[hId];
        const res = economy.buyOrEquipCustomPart(profile, hId, h.name, h.cost, profile.unlockedHairs, () => {
          profile.hairId = hId;
          arena.applyPlayerCosmetics();
        });
        if (res.ok) {
          audio.playSfx('levelup', { volume: 0.6 });
          ui.renderHub(profile);
        }
        return res;
      }
      if (kind === 'clothes') {
        const cId = id as ClothesId;
        const c = CLOTHES_STYLES[cId];
        const res = economy.buyOrEquipCustomPart(profile, cId, c.name, c.cost, profile.unlockedClothes, () => {
          profile.clothesId = cId;
          arena.applyPlayerCosmetics();
        });
        if (res.ok) {
          audio.playSfx('levelup', { volume: 0.6 });
          ui.renderHub(profile);
        }
        return res;
      }
      const coId = id as CosmeticId;
      const co = COSMETIC_ITEMS[coId];
      const res = economy.buyOrEquipCustomPart(profile, coId, co.name, co.cost, profile.unlockedCosmetics, () => {
        profile.cosmeticId = coId;
        arena.applyPlayerCosmetics();
      });
      if (res.ok) {
        audio.playSfx('levelup', { volume: 0.6 });
        ui.renderHub(profile);
      }
      return res;
    },
    onTutorialComplete: (startImmediately: boolean) => {
      profile.tutorialCompleted = true;
      savePlayerProfile(profile);
      if (startImmediately && arena.screenMode === 'title') {
        startRun(false);
      }
    },
    onReturnToHub: () => {
      if (playgama.isAdInFlight()) return;
      arena.returnToHub();
      syncLeaderboards();
      ui.renderHub(profile);
      ui.showHub();
      playgama.showBanner('bottom', 'main_menu');
    },
    onTriggerSlot: (slot) => {
      if (orientationBlocked) return;
      arena.triggerSlot(slot);
    },
    onSetManualFire: (active) => {
      arena.setManualFire(active);
    },
    onPlayUiClick: () => {
      audio.unlockAndPlayBgm();
      audio.playSfx('ui', { volume: 0.5 });
    },
    getRunWeaponLevels: () => arena?.getWeaponLevels() ?? {},
    getRunSkillLevels: () =>
      arena?.getSkillLevels() ?? { nova: 1, blades: 0, strike: 0, meteor: 0 },
  });

  // Sync saved sound state and platform capabilities immediately
  syncPlatformUi();
  ui.setMutedDisplay(audio.isMuted());

  arena = new Arena3D(container, {
    audio,
    getProfile: () => profile,
    onSceneReady: () => {
      syncPlatformUi();
      playgama.sendGameReady();
      syncLeaderboards();
      if (arena.screenMode === 'title') {
        playgama.showBanner('bottom', 'main_menu');
      }
      ui.setSceneReady();
      ui.maybeShowFirstTimeTutorial();
    },
    onScreenModeChange: (mode) => {
      if (mode === 'playing' && !document.hidden && !playgama.isAdInFlight()) {
        playgama.hideBanner();
        playgama.sendGameplayStarted();
      } else {
        playgama.sendGameplayStopped();
      }
      if (mode === 'title') {
        playgama.showBanner('bottom', 'main_menu');
      } else {
        playgama.hideBanner();
      }
      if (mode === 'paused') {
        ui.setPaused(true);
      }
    },
    onHudUpdate: (snap) => {
      ui.updateHud(snap);
    },
    onLevelUpToast: (level, boostSummary) => {
      ui.showLevelUpToast(level, boostSummary);
    },
    onLevelVictory: (summary) => {
      lastVictoryCoinsEarned = summary.levelCoinsEarned;
      lastVictoryBonusClaimed = false;
      void savePlayerProfile(profile, { reason: 'user' });
      playgama.sendLevelCompleted(summary.clearedLevel);
      syncLeaderboards();
      ui.showVictory(summary);
    },
    onGameOver: (summary) => {
      void savePlayerProfile(profile, { reason: 'user' });
      syncLeaderboards();
      ui.showGameOver({
        ...summary,
        canRevive: !reviveUsedThisRun,
      });
    },
    onToggleShopKey: toggleShop,
    onTogglePauseKey: togglePause,
  });

  // Pause gameplay, silence audio, and stop Playgama gameplay tracking on tab/app backgrounding
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      audio.setVisibilityMuted(true);
      flushTotalCoinsSync();
      void savePlayerProfile(profile, { reason: 'autosave' });
      if (arena.screenMode === 'playing' && !orientationBlocked) {
        togglePause();
      } else {
        playgama.sendGameplayStopped();
      }
    } else {
      audio.setVisibilityMuted(false);
      arena.resetFrameTimer();
      applyOrientationState();
      ui.setMutedDisplay(audio.isMuted());
    }
  });

  // Mobile landscape-only orientation monitoring & gesture zoom prevention
  const portraitMq = typeof window.matchMedia === 'function' ? window.matchMedia('(orientation: portrait)') : null;
  window.addEventListener('resize', applyOrientationState);
  window.addEventListener('orientationchange', () => {
    applyOrientationState();
    window.setTimeout(applyOrientationState, 180);
  });
  portraitMq?.addEventListener?.('change', applyOrientationState);
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

  rotateLockBtn?.addEventListener('click', () => {
    void playgama.requestLandscapeOrientation().then((locked) => {
      if (rotateStatusEl) {
        rotateStatusEl.textContent = locked
          ? 'Landscape lock requested.'
          : 'Please rotate your device sideways manually.';
      }
      applyOrientationState();
    });
  });

  applyOrientationState();

  registerAutoSave(() => ({ hyper_blitz_profile_v1: profile }), {
    intervalMs: 15000,
    onFlush: () => savePlayerProfile(profile, { reason: 'autosave' }),
  });

  window.game = {
    get state() {
      return arena.getPublicState();
    },
    sim(seconds: number) {
      const steps = Math.max(1, Math.round(seconds * 60));
      const dt = seconds / steps;
      for (let i = 0; i < steps; i++) {
        arena.stepSimulation(dt);
      }
    },
    pause() {
      if (arena.screenMode === 'playing') togglePause();
    },
    resume() {
      if (arena.screenMode === 'paused') togglePause();
    },
    startRun: () => startRun(false),
    toggleCameraMode: () => {
      arena.toggleCameraMode();
    },
    openShop,
    closeShop,
    nextLevel,
    triggerLevelUpForTest: () => {
      if (arena.screenMode === 'playing') {
        arena.triggerLevelUp();
      }
    },
    spawnBossForTest: (levelNum?: number) => {
      if (arena.screenMode === 'playing') {
        arena.spawnBossForTest(levelNum);
      }
    },
    triggerVictoryForTest: () => {
      if (arena.screenMode === 'playing') {
        arena.triggerVictoryForTest();
      }
    },
    isTutorialOpen: () => ui.isTutorialOpen(),
    tutorialStep: () => ui.getTutorialStep(),
    openTutorial: () => ui.openTutorial(true),
    getAudioStatus: () => audio.getStatus(),
    getPlatformStatus: () => ({
      ...playgama.getStatus(),
      storageDiagnostics: getLastProfileLoadDiagnostics(),
    }),
  };
}

void bootstrap();
