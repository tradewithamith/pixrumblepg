export type AvatarId = 'striker' | 'ronin' | 'runner';

export type PaletteId =
  | 'cyan'
  | 'magenta'
  | 'gold'
  | 'emerald'
  | 'crimson'
  | 'nova'
  | 'arctic'
  | 'obsidian';

export type HairId =
  | 'spiky'
  | 'mohawk'
  | 'long'
  | 'twintails'
  | 'topknot'
  | 'visor';

export type ClothesId =
  | 'tactical'
  | 'samurai'
  | 'hoodie'
  | 'mecha'
  | 'trench'
  | 'royal';

export type CosmeticId =
  | 'none'
  | 'shades'
  | 'halo'
  | 'horns'
  | 'wings'
  | 'drone';

export type RarityId =
  | 'starter'
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic';

export type SkinId =
  | 'base'
  | 'neon'
  | 'cryo'
  | 'inferno'
  | 'volt'
  | 'phantom'
  | 'solar'
  | 'apex'
  | 'omega';

export type WeaponId =
  | 'pulse'
  | 'scatter'
  | 'katana'
  | 'rail'
  | 'orbiter'
  | 'boomerang'
  | 'chainvolt'
  | 'hammer';

export type SkillId = 'nova' | 'blades' | 'strike' | 'meteor';

export type PowerUpgradeId =
  | 'hp'
  | 'damage'
  | 'firerate'
  | 'speed'
  | 'crit'
  | 'magnet'
  | 'regen';

export type ArenaThemeId = 'cyber' | 'forge' | 'void' | 'tundra' | 'magma';

export type EnemyType = 'swarmer' | 'shooter' | 'charger' | 'boss';

export type BossType =
  | 'boss_rammer'
  | 'boss_overlord'
  | 'boss_crusher'
  | 'boss_summoner'
  | 'boss_laser'
  | 'boss_frost'
  | 'boss_volt'
  | 'boss_magma'
  | 'boss_reaper'
  | 'boss_omega';

export type CameraMode = 'behind' | 'side';
export type PixelQuality = 'retro' | 'sharp';
export type LeaderboardCategory = 'total_coins' | 'top_score' | 'match_levels';

export interface GameSettings {
  bgmVolume: number; // 0..1
  sfxVolume: number; // 0..1
  mouseSensitivity: number; // 0.4..2.0
  pixelQuality: PixelQuality;
  autoFire: boolean;
  freeMouseOrbit: boolean;
}

export interface PlayerProfile {
  schemaVersion: number;
  tutorialCompleted: boolean;
  avatarId: AvatarId;
  paletteId: PaletteId;
  hairId: HairId;
  clothesId: ClothesId;
  cosmeticId: CosmeticId;
  skinId: SkinId;
  startingWeapon: WeaponId;
  skinTier: number; // 1..9 legacy/effective sync
  coins: number;
  highScore: number;
  bestWave: number;
  highestCompletedLevel: number;
  autoFire: boolean;
  unlockedSkins: SkinId[];
  unlockedWeapons: WeaponId[];
  unlockedSkills: SkillId[];
  skillLevels: Record<SkillId, number>;
  unlockedHairs: HairId[];
  unlockedClothes: ClothesId[];
  unlockedCosmetics: CosmeticId[];
  unlockedPalettes: PaletteId[];
  powerLevels: Record<PowerUpgradeId, number>;
  settings: GameSettings;
  dailyRewardLastClaimDate: string | null;
  dailyRewardLastAmount: number | null;
}

export interface UpgradeOption {
  id: string;
  category: 'weapon' | 'skill' | 'stat';
  title: string;
  description: string;
  badge: string;
  applyKey: string;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  wave: number; // Arena Level (1..10+ Endless)
  wavePhase: number; // 1..3 escalating wave inside current level
  waveProgress: number; // 0..1 progress toward level boss
  bossEtaSeconds: number; // remaining seconds before boss spawns
  bossIncoming: boolean;
  themeName: string;
  score: number;
  kills: number;
  coins: number; // Total spendable coins (banked + run)
  runCoins: number;
  combo: number;
  effectiveSkinTier: number;
  autoFire: boolean;
  muted: boolean;
  cameraMode: CameraMode;
  dashCd: number;
  dashMaxCd: number;
  skills: Record<SkillId, { level: number; cd: number; maxCd: number }>;
  weaponLevels: Partial<Record<WeaponId, number>>;
  boss: { name: string; subtitle: string; hp: number; maxHp: number; colorCss: string } | null;
}

export interface LevelVictorySummary {
  clearedLevel: number;
  nextLevel: number;
  bossName: string;
  bossColorCss: string;
  levelCoinsEarned: number;
  bossBounty: number;
  totalCoins: number;
  score: number;
  kills: number;
  nextThemeName: string;
  nextBossName: string;
  nextThreatLabel: string;
}

export interface RunSummary {
  score: number;
  highScore: number;
  isNewBest: boolean;
  wave: number;
  kills: number;
  level: number;
  coinsEarned: number;
  totalCoins: number;
  canRevive?: boolean;
}

export interface GameHandle {
  state: {
    screen: 'title' | 'playing' | 'paused' | 'shop' | 'victory' | 'gameover';
    score: number;
    lives: number;
    hp: number;
    maxHp: number;
    level: number;
    wave: number;
    kills: number;
    coins: number;
    cameraMode: CameraMode;
    bossActive: boolean;
    bossType: BossType | null;
    freeMouseOrbit: boolean;
    player: { x: number; y: number; z: number };
  };
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startRun(): void;
  toggleCameraMode(): void;
  openShop?: () => void;
  closeShop?: () => void;
  nextLevel?: () => void;
  triggerLevelUpForTest?: () => void;
  spawnBossForTest?: (levelNum?: number) => void;
  triggerVictoryForTest?: () => void;
  isTutorialOpen?: () => boolean;
  tutorialStep?: () => number;
  openTutorial?: () => void;
  getAudioStatus?: () => {
    mode: 'html' | 'webaudio' | 'hybrid';
    isFileProtocol: boolean;
    unlocked: boolean;
    bgmRequested: boolean;
    bgmPlaying: boolean;
    muted: boolean;
    userMuted?: boolean;
    fallbackCount: number;
  };
  getPlatformStatus?: () => Record<string, unknown>;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
