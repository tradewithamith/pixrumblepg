import { registerAutoSave } from '@pillowfort/web-kit/platform';
import { GameAudio } from './audio';
import {
  AVATARS,
  CLOTHES_STYLES,
  COSMETIC_ITEMS,
  HAIR_STYLES,
  PALETTES,
} from './config';
import { crazyGames } from './crazygames';
import { EconomyService } from './economy';
import { loadPlayerProfile, savePlayerProfile } from './storage';
import type {
  AvatarId,
  ClothesId,
  CosmeticId,
  HairId,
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
  // Initialize CrazyGames SDK v3 (safe no-op outside CrazyGames) and signal loading start
  const sdkInitPromise = crazyGames.init((muted) => {
    audio?.setExternalMute(muted);
  });
  crazyGames.loadingStart();

  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed if font loading fails
    }
  }

  const profile: PlayerProfile = await loadPlayerProfile();
  let audio: GameAudio | null = new GameAudio(profile.settings.bgmVolume, profile.settings.sfxVolume);
  const gameAudio = audio;
  void gameAudio.preload();
  void sdkInitPromise;

  const economy = new EconomyService({
    onPersist: (p) => savePlayerProfile(p),
  });

  const container = document.getElementById('game-container')!;
  let arena!: Arena3D;
  let ui!: GameUI;

  const startRun = () => {
    gameAudio.unlockAndPlayBgm();
    ui.showHud();
    arena.startNewRun();
  };

  const nextLevel = () => {
    ui.hideVictory();
    arena.startNextLevel();
  };

  const openShop = () => {
    const fromVictory = arena.screenMode === 'victory';
    if (arena.openShop()) {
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
    const paused = arena.togglePause();
    ui.setPaused(paused);
  };

  ui = new GameUI(profile, {
    onProfileChange: (p, healDelta = false) => {
      savePlayerProfile(p);
      arena?.syncProfileStatsToRun(healDelta);
      ui.renderHub(p);
    },
    onSettingsChange: (p) => {
      gameAudio.setBgmVolume(p.settings.bgmVolume);
      gameAudio.setSfxVolume(p.settings.sfxVolume);
      savePlayerProfile(p);
      arena?.applySettings();
    },
    onStartRun: startRun,
    onNextLevel: nextLevel,
    onToggleAutoFire: () => {
      profile.settings.autoFire = !profile.settings.autoFire;
      profile.autoFire = profile.settings.autoFire;
      savePlayerProfile(profile);
    },
    onToggleCameraMode: () => {
      arena.toggleCameraMode();
    },
    onToggleMute: () => {
      const muted = gameAudio.toggleMute();
      ui.setMutedDisplay(muted);
    },
    onTogglePause: togglePause,
    onOpenShop: openShop,
    onCloseShop: closeShop,
    onBuyWeapon: (wid: WeaponId) => {
      const runLv = arena.getWeaponLevels()[wid] ?? 0;
      const res = economy.buyOrUpgradeWeapon(profile, wid, runLv, () => {
        arena.grantShopWeapon(wid);
        arena.applyPlayerCosmetics();
      });
      if (res.ok) {
        gameAudio.playSfx('levelup', { volume: 0.65 });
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
        gameAudio.playSfx('levelup', { volume: 0.65 });
        ui.renderHub(profile);
      }
      return res;
    },
    onBuyPower: (pid: PowerUpgradeId) => {
      const res = economy.buyPowerUpgrade(profile, pid, () => {
        arena.syncProfileStatsToRun(pid === 'hp');
      });
      if (res.ok) {
        gameAudio.playSfx('levelup', { volume: 0.65 });
        ui.renderHub(profile);
      }
      return res;
    },
    onBuyOrEquipSkin: (sid: SkinId) => {
      const res = economy.buyOrEquipSkin(profile, sid, () => {
        arena.syncProfileStatsToRun(false);
      });
      if (res.ok) {
        gameAudio.playSfx('levelup', { volume: 0.7 });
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
        gameAudio.playSfx('levelup', { volume: 0.6 });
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
          gameAudio.playSfx('levelup', { volume: 0.6 });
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
          gameAudio.playSfx('levelup', { volume: 0.6 });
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
          gameAudio.playSfx('levelup', { volume: 0.6 });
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
        gameAudio.playSfx('levelup', { volume: 0.6 });
        ui.renderHub(profile);
      }
      return res;
    },
    onTutorialComplete: (startImmediately: boolean) => {
      profile.tutorialCompleted = true;
      savePlayerProfile(profile);
      if (startImmediately && arena.screenMode === 'title') {
        startRun();
      }
    },
    onReturnToHub: () => {
      arena.returnToHub();
      ui.renderHub(profile);
      ui.showHub();
    },
    onTriggerSlot: (slot) => {
      arena.triggerSlot(slot);
    },
    onPlayUiClick: () => {
      gameAudio.unlockAndPlayBgm();
      gameAudio.playSfx('ui', { volume: 0.5 });
    },
    getRunWeaponLevels: () => arena?.getWeaponLevels() ?? {},
    getRunSkillLevels: () =>
      arena?.getSkillLevels() ?? { nova: 1, blades: 0, strike: 0, meteor: 0 },
  });

  arena = new Arena3D(container, {
    audio: gameAudio,
    getProfile: () => profile,
    onSceneReady: () => {
      crazyGames.loadingStop();
      ui.setSceneReady();
      ui.maybeShowFirstTimeTutorial();
    },
    onScreenModeChange: (mode) => {
      if (mode === 'playing' && !document.hidden) {
        crazyGames.gameplayStart();
      } else {
        crazyGames.gameplayStop();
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
      savePlayerProfile(profile);
      crazyGames.happytime();
      ui.showVictory(summary);
    },
    onGameOver: (summary) => {
      savePlayerProfile(profile);
      if (summary.isNewBest) {
        crazyGames.happytime();
      }
      ui.showGameOver(summary);
    },
    onToggleShopKey: toggleShop,
    onTogglePauseKey: togglePause,
  });

  // Pause gameplay, silence audio, and stop CrazyGames gameplay tracking on tab/app backgrounding
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      gameAudio.setVisibilityMuted(true);
      if (arena.screenMode === 'playing') {
        togglePause();
      } else {
        crazyGames.gameplayStop();
      }
    } else {
      gameAudio.setVisibilityMuted(false);
      arena.resetFrameTimer();
    }
  });

  registerAutoSave(() => ({ hyper_blitz_profile_v1: profile }), { intervalMs: 15000 });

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
    startRun,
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
    getAudioStatus: () => gameAudio.getStatus(),
  };
}

void bootstrap();
