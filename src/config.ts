import type {
  ArenaThemeId,
  AvatarId,
  BossType,
  ClothesId,
  CosmeticId,
  EnemyType,
  GameSettings,
  HairId,
  LeaderboardCategory,
  PaletteId,
  PlayerProfile,
  PowerUpgradeId,
  SkillId,
  SkinId,
  WeaponId,
} from './types';

/**
 * Centralized Playgama global leaderboard IDs.
 * IMPORTANT: Each ID below must be created/configured in the Playgama Developer Dashboard
 * after uploading the game listing.
 */
export const LEADERBOARD_IDS: Record<LeaderboardCategory, string> = {
  total_coins: 'total_coins',
  top_score: 'top_score',
  match_levels: 'match_levels',
};

export const LEADERBOARD_ORDER: readonly LeaderboardCategory[] = [
  'total_coins',
  'top_score',
  'match_levels',
] as const;

export interface LeaderboardCategoryMeta {
  id: string;
  category: LeaderboardCategory;
  tabLabel: string;
  title: string;
  valueLabel: string;
  selfLabel: string;
  emptyMessage: string;
  unavailableMessage: string;
}

export const LEADERBOARD_META: Record<LeaderboardCategory, LeaderboardCategoryMeta> = {
  total_coins: {
    id: LEADERBOARD_IDS.total_coins,
    category: 'total_coins',
    tabLabel: 'COINS',
    title: 'TOTAL COINS',
    valueLabel: 'COINS',
    selfLabel: 'YOUR COINS',
    emptyMessage: 'No coin rankings yet. Earn Pix Coins to claim #1!',
    unavailableMessage: 'Global Coins leaderboard is unavailable on this platform or outside Playgama. Your local balance is shown above.',
  },
  top_score: {
    id: LEADERBOARD_IDS.top_score,
    category: 'top_score',
    tabLabel: 'BEST SCORE',
    title: 'BEST SCORE',
    valueLabel: 'PTS',
    selfLabel: 'YOUR BEST',
    emptyMessage: 'No scores yet. Play a run to claim #1!',
    unavailableMessage: 'Global Best Score leaderboard is unavailable on this platform or outside Playgama. Your local best score is shown above.',
  },
  match_levels: {
    id: LEADERBOARD_IDS.match_levels,
    category: 'match_levels',
    tabLabel: 'MATCH LEVELS',
    title: 'MATCH LEVELS',
    valueLabel: 'LVL',
    selfLabel: 'MAX CLEARED',
    emptyMessage: 'No cleared levels yet. Defeat a boss to claim #1!',
    unavailableMessage: 'Global Match Levels leaderboard is unavailable on this platform or outside Playgama. Your highest completed level is shown above.',
  },
};

// 3D Arena radius in world meters (diameter = 116m open pixel arena)
export const ARENA_RADIUS = 58;
export const WORLD_SIZE = ARENA_RADIUS * 2;

export const DEFAULT_SETTINGS: GameSettings = {
  bgmVolume: 0.34,
  sfxVolume: 0.65,
  mouseSensitivity: 1.0,
  pixelQuality: 'retro',
  autoFire: true,
  freeMouseOrbit: true,
};

import type { RarityId } from './types';

export const RARITY_META: Record<RarityId, { label: string; colorCss: string; bgCss: string }> = {
  starter: { label: 'STARTER', colorCss: '#9ab0cf', bgCss: 'rgba(154, 176, 207, 0.14)' },
  common: { label: 'BASIC', colorCss: '#00f0ff', bgCss: 'rgba(0, 240, 255, 0.14)' },
  uncommon: { label: 'UNCOMMON', colorCss: '#22f59d', bgCss: 'rgba(34, 245, 157, 0.14)' },
  rare: { label: 'RARE', colorCss: '#56cfe1', bgCss: 'rgba(86, 207, 225, 0.16)' },
  epic: { label: 'EPIC', colorCss: '#c77dff', bgCss: 'rgba(199, 125, 255, 0.16)' },
  legendary: { label: 'LEGENDARY', colorCss: '#ffd43b', bgCss: 'rgba(255, 212, 59, 0.16)' },
  mythic: { label: 'MYTHIC', colorCss: '#ff2a85', bgCss: 'rgba(255, 42, 133, 0.18)' },
};

export function formatCoins(val: number): string {
  return Math.max(0, Math.floor(val)).toLocaleString('en-US');
}

export const DEFAULT_PROFILE: PlayerProfile = {
  schemaVersion: 6,
  tutorialCompleted: false,
  avatarId: 'striker',
  paletteId: 'cyan',
  hairId: 'spiky',
  clothesId: 'tactical',
  cosmeticId: 'none',
  skinId: 'base',
  startingWeapon: 'pulse',
  skinTier: 1,
  coins: 250,
  highScore: 0,
  bestWave: 1,
  highestCompletedLevel: 0,
  autoFire: true,
  unlockedSkins: ['base'],
  unlockedWeapons: ['pulse', 'scatter', 'katana'],
  unlockedSkills: ['nova'],
  skillLevels: {
    nova: 1,
    blades: 0,
    strike: 0,
    meteor: 0,
  },
  unlockedHairs: ['spiky', 'visor'],
  unlockedClothes: ['tactical', 'hoodie'],
  unlockedCosmetics: ['none', 'shades'],
  unlockedPalettes: ['cyan', 'magenta', 'gold', 'emerald'],
  powerLevels: {
    hp: 0,
    damage: 0,
    firerate: 0,
    speed: 0,
    crit: 0,
    magnet: 0,
    regen: 0,
  },
  settings: { ...DEFAULT_SETTINGS },
  dailyRewardLastClaimDate: null,
  dailyRewardLastAmount: null,
};

export interface AvatarConfig {
  id: AvatarId;
  name: string;
  role: string;
  baseSpeed: number;
  baseHp: number;
  dashCooldown: number;
  damageMult: number;
  statBars: { speed: number; power: number; armor: number };
}

export const AVATARS: Record<AvatarId, AvatarConfig> = {
  striker: {
    id: 'striker',
    name: 'CYBER STRIKER',
    role: 'Balanced Assault',
    baseSpeed: 13.8,
    baseHp: 125,
    dashCooldown: 1.5,
    damageMult: 1.08,
    statBars: { speed: 78, power: 86, armor: 82 },
  },
  ronin: {
    id: 'ronin',
    name: 'NEON RONIN',
    role: 'Heavy Armor & Power',
    baseSpeed: 12.8,
    baseHp: 150,
    dashCooldown: 1.6,
    damageMult: 1.2,
    statBars: { speed: 70, power: 95, armor: 94 },
  },
  runner: {
    id: 'runner',
    name: 'VOID RUNNER',
    role: 'Hyper Speed & Dash',
    baseSpeed: 16.0,
    baseHp: 105,
    dashCooldown: 1.05,
    damageMult: 1.02,
    statBars: { speed: 98, power: 78, armor: 65 },
  },
};

export interface PaletteConfig {
  id: PaletteId;
  name: string;
  rarity: RarityId;
  cost: number;
  primary: number;
  primaryCss: string;
  accent: number;
  accentCss: string;
  glow: number;
  skinTone: number;
}

export const PALETTES: Record<PaletteId, PaletteConfig> = {
  cyan: {
    id: 'cyan',
    name: 'Cyber Cyan',
    rarity: 'starter',
    cost: 0,
    primary: 0x00e5ff,
    primaryCss: '#00f0ff',
    accent: 0xff2a85,
    accentCss: '#ff2a85',
    glow: 0x00f0ff,
    skinTone: 0xf1c29b,
  },
  magenta: {
    id: 'magenta',
    name: 'Plasma Pink',
    rarity: 'starter',
    cost: 0,
    primary: 0xff3b9a,
    primaryCss: '#ff2a85',
    accent: 0x00f0ff,
    accentCss: '#00f0ff',
    glow: 0xff2a85,
    skinTone: 0xe6b58f,
  },
  gold: {
    id: 'gold',
    name: 'Solar Gold',
    rarity: 'starter',
    cost: 0,
    primary: 0xffd43b,
    primaryCss: '#ffd43b',
    accent: 0xff6b2b,
    accentCss: '#ff6b2b',
    glow: 0xffb703,
    skinTone: 0xd99b6c,
  },
  emerald: {
    id: 'emerald',
    name: 'Venom Green',
    rarity: 'starter',
    cost: 0,
    primary: 0x22f59d,
    primaryCss: '#22f59d',
    accent: 0xb8ff3b,
    accentCss: '#b8ff3b',
    glow: 0x00f59d,
    skinTone: 0xf0c7a4,
  },
  crimson: {
    id: 'crimson',
    name: 'Crimson',
    rarity: 'common',
    cost: 1200,
    primary: 0xff3b5c,
    primaryCss: '#ff3b5c',
    accent: 0xffd43b,
    accentCss: '#ffd43b',
    glow: 0xff1e4d,
    skinTone: 0xdca57c,
  },
  nova: {
    id: 'nova',
    name: 'Nova Violet',
    rarity: 'uncommon',
    cost: 2800,
    primary: 0xc77dff,
    primaryCss: '#c77dff',
    accent: 0x00f0ff,
    accentCss: '#00f0ff',
    glow: 0xe0aaff,
    skinTone: 0xf4d1b8,
  },
  arctic: {
    id: 'arctic',
    name: 'Arctic Ice',
    rarity: 'rare',
    cost: 5500,
    primary: 0x90e0ef,
    primaryCss: '#90e0ef',
    accent: 0xffffff,
    accentCss: '#ffffff',
    glow: 0xcaf0f8,
    skinTone: 0xf5d7c4,
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian',
    rarity: 'epic',
    cost: 11000,
    primary: 0x2b2d42,
    primaryCss: '#5c677d',
    accent: 0xffd43b,
    accentCss: '#ffd43b',
    glow: 0xff9f1c,
    skinTone: 0xc68b59,
  },
};

export interface CustomPartConfig<T extends string> {
  id: T;
  name: string;
  desc: string;
  rarity: RarityId;
  cost: number;
  colorCss: string;
}

export const HAIR_STYLES: Record<HairId, CustomPartConfig<HairId>> = {
  spiky: { id: 'spiky', name: 'Spiky Cyber', desc: 'Sharp neon voxel spikes', rarity: 'starter', cost: 0, colorCss: '#00f0ff' },
  visor: { id: 'visor', name: 'Tactical Helm', desc: 'Sleek armored helmet crest', rarity: 'starter', cost: 0, colorCss: '#90e0ef' },
  mohawk: { id: 'mohawk', name: 'Blaze Mohawk', desc: 'Tall glowing punk crest', rarity: 'common', cost: 1400, colorCss: '#ff2a85' },
  long: { id: 'long', name: 'Long Flow', desc: 'Sweeping pixel hair locks', rarity: 'uncommon', cost: 3200, colorCss: '#c77dff' },
  twintails: { id: 'twintails', name: 'Twin Tails', desc: 'Dual cyber-ribbon tails', rarity: 'rare', cost: 6400, colorCss: '#22f59d' },
  topknot: { id: 'topknot', name: 'Ronin Knot', desc: 'Classic samurai topknot', rarity: 'epic', cost: 12000, colorCss: '#ffd43b' },
};

export const CLOTHES_STYLES: Record<ClothesId, CustomPartConfig<ClothesId>> = {
  tactical: { id: 'tactical', name: 'Tactical Vest', desc: 'Balanced cyber combat rig', rarity: 'starter', cost: 0, colorCss: '#00f0ff' },
  hoodie: { id: 'hoodie', name: 'Neon Hoodie', desc: 'Street runner layered jacket', rarity: 'starter', cost: 0, colorCss: '#22f59d' },
  samurai: { id: 'samurai', name: 'Samurai Plate', desc: 'Layered pauldrons & sash', rarity: 'common', cost: 2200, colorCss: '#ff3b5c' },
  mecha: { id: 'mecha', name: 'Mecha Core', desc: 'Heavy dual-reactor plating', rarity: 'uncommon', cost: 5200, colorCss: '#ffd43b' },
  trench: { id: 'trench', name: 'Cyber Trench', desc: 'Long armored battle coat', rarity: 'rare', cost: 10500, colorCss: '#c77dff' },
  royal: { id: 'royal', name: 'Royal Mantle', desc: 'Regal cape & gold trim', rarity: 'epic', cost: 20000, colorCss: '#ff9f1c' },
};

export const COSMETIC_ITEMS: Record<CosmeticId, CustomPartConfig<CosmeticId>> = {
  none: { id: 'none', name: 'None', desc: 'Clean unencumbered look', rarity: 'starter', cost: 0, colorCss: '#9ab0cf' },
  shades: { id: 'shades', name: 'Cyber Shades', desc: 'Glowing neon pixel visor', rarity: 'starter', cost: 0, colorCss: '#00f0ff' },
  halo: { id: 'halo', name: 'Star Halo', desc: 'Floating golden voxel crown', rarity: 'uncommon', cost: 3500, colorCss: '#ffd43b' },
  horns: { id: 'horns', name: 'Oni Horns', desc: 'Crimson energy demon horns', rarity: 'rare', cost: 7800, colorCss: '#ff3b5c' },
  wings: { id: 'wings', name: 'Jet Wings', desc: 'Twin luminous energy wings', rarity: 'epic', cost: 16500, colorCss: '#c77dff' },
  drone: { id: 'drone', name: 'Mini Drone', desc: 'Orbiting shoulder companion', rarity: 'legendary', cost: 32000, colorCss: '#22f59d' },
};

export interface SkinConfig {
  id: SkinId;
  tier: number;
  rarity: RarityId;
  unlockLevel: number;
  name: string;
  cost: number;
  desc: string;
  speedBonus: number;
  damageBonus: number;
  critBonus: number;
  auraRings: number;
  trailRate: number;
  ringColor: number;
  accentColor: number;
  colorCss: string;
}

export const SKINS: Record<SkinId, SkinConfig> = {
  base: {
    id: 'base',
    tier: 1,
    rarity: 'starter',
    unlockLevel: 1,
    name: 'BASE CYBER',
    cost: 0,
    desc: 'Standard pixel-armor frame with crisp locator ring.',
    speedBonus: 0,
    damageBonus: 0,
    critBonus: 0,
    auraRings: 0,
    trailRate: 1.0,
    ringColor: 0x00f0ff,
    accentColor: 0xff2a85,
    colorCss: '#00f0ff',
  },
  neon: {
    id: 'neon',
    tier: 2,
    rarity: 'common',
    unlockLevel: 1,
    name: 'NEON OVERDRIVE',
    cost: 2000,
    desc: 'Rotating cyan cyber ring + dash trails (+6% Speed, +4% Power).',
    speedBonus: 0.06,
    damageBonus: 0.04,
    critBonus: 0,
    auraRings: 1,
    trailRate: 1.5,
    ringColor: 0x00f0ff,
    accentColor: 0x22f59d,
    colorCss: '#22f59d',
  },
  cryo: {
    id: 'cryo',
    tier: 3,
    rarity: 'uncommon',
    unlockLevel: 2,
    name: 'CRYO VANGUARD',
    cost: 5000,
    desc: 'Glacial twin frost ring + icy slipstream (+8% Speed, +8% Power, +2% Crit).',
    speedBonus: 0.08,
    damageBonus: 0.08,
    critBonus: 0.02,
    auraRings: 2,
    trailRate: 1.7,
    ringColor: 0x64dfdf,
    accentColor: 0xe0fbff,
    colorCss: '#64dfdf',
  },
  inferno: {
    id: 'inferno',
    tier: 4,
    rarity: 'uncommon',
    unlockLevel: 3,
    name: 'INFERNO MECH',
    cost: 12500,
    desc: 'Blazing magma twin-halo + ember sparks (+12% Power, +6% Speed, +4% Crit).',
    speedBonus: 0.06,
    damageBonus: 0.12,
    critBonus: 0.04,
    auraRings: 2,
    trailRate: 1.9,
    ringColor: 0xff6b2b,
    accentColor: 0xffd43b,
    colorCss: '#ff6b2b',
  },
  volt: {
    id: 'volt',
    tier: 5,
    rarity: 'rare',
    unlockLevel: 4,
    name: 'VOLT STRIDER',
    cost: 28000,
    desc: 'High-voltage arc rings + storm sparks (+14% Speed, +12% Power, +6% Crit).',
    speedBonus: 0.14,
    damageBonus: 0.12,
    critBonus: 0.06,
    auraRings: 3,
    trailRate: 2.1,
    ringColor: 0xffe66d,
    accentColor: 0x00b4d8,
    colorCss: '#ffe66d',
  },
  phantom: {
    id: 'phantom',
    tier: 6,
    rarity: 'rare',
    unlockLevel: 5,
    name: 'VOID PHANTOM',
    cost: 58000,
    desc: 'Violet phase rings + orbiting void sparks (+12% Speed, +10% Power, +8% Crit, -15% Dash CD).',
    speedBonus: 0.12,
    damageBonus: 0.1,
    critBonus: 0.08,
    auraRings: 3,
    trailRate: 2.3,
    ringColor: 0xb84dff,
    accentColor: 0xff2a85,
    colorCss: '#c77dff',
  },
  solar: {
    id: 'solar',
    tier: 7,
    rarity: 'epic',
    unlockLevel: 6,
    name: 'SOLAR EMPEROR',
    cost: 110000,
    desc: 'Radiant golden tri-ring halo + solar prisms (+12% Speed, +16% Power, +12% Crit).',
    speedBonus: 0.12,
    damageBonus: 0.16,
    critBonus: 0.12,
    auraRings: 4,
    trailRate: 2.6,
    ringColor: 0xffd43b,
    accentColor: 0xff9f1c,
    colorCss: '#ffd43b',
  },
  apex: {
    id: 'apex',
    tier: 8,
    rarity: 'legendary',
    unlockLevel: 8,
    name: 'APEX SINGULARITY',
    cost: 210000,
    desc: 'Prismatic star-core aura + 5 orbiters (+18% Speed, +22% Power, +15% Crit).',
    speedBonus: 0.18,
    damageBonus: 0.22,
    critBonus: 0.15,
    auraRings: 4,
    trailRate: 3.2,
    ringColor: 0x00f0ff,
    accentColor: 0xff2a85,
    colorCss: '#ff2a85',
  },
  omega: {
    id: 'omega',
    tier: 9,
    rarity: 'mythic',
    unlockLevel: 10,
    name: 'OMEGA CHRONICLE',
    cost: 380000,
    desc: 'Ultimate chromatic tri-halo + 6 star orbiters (+20% Speed, +26% Power, +18% Crit).',
    speedBonus: 0.2,
    damageBonus: 0.26,
    critBonus: 0.18,
    auraRings: 4,
    trailRate: 3.6,
    ringColor: 0xff2a85,
    accentColor: 0xffd43b,
    colorCss: '#ff2a85',
  },
};

export const SKIN_LIST: SkinConfig[] = Object.values(SKINS);

export const MAX_WEAPON_LEVEL = 6;

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  rarity: RarityId;
  unlockLevel: number;
  shortDesc: string;
  effectTag: string;
  unlockCost: number;
  upgradeBaseCost: number;
  baseCooldown: number;
  baseDamage: number;
  color: number;
  colorCss: string;
}

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  pulse: {
    id: 'pulse',
    name: 'Pulse Blaster',
    rarity: 'common',
    unlockLevel: 1,
    shortDesc: 'Rapid-fire neon plasma bolts with piercing bursts',
    effectTag: 'RAPID BOLTS',
    unlockCost: 0,
    upgradeBaseCost: 450,
    baseCooldown: 0.23,
    baseDamage: 24,
    color: 0x00f0ff,
    colorCss: '#00f0ff',
  },
  scatter: {
    id: 'scatter',
    name: 'Scatter Cannon',
    rarity: 'common',
    unlockLevel: 1,
    shortDesc: 'Heavy multi-pellet golden shockwave spread',
    effectTag: 'SHOCK SPREAD',
    unlockCost: 0,
    upgradeBaseCost: 550,
    baseCooldown: 0.54,
    baseDamage: 18,
    color: 0xffb703,
    colorCss: '#ffb703',
  },
  katana: {
    id: 'katana',
    name: 'Cyber Katana',
    rarity: 'uncommon',
    unlockLevel: 1,
    shortDesc: 'Wide sweeping crimson plasma crescent cleave',
    effectTag: 'PLASMA CLEAVE',
    unlockCost: 0,
    upgradeBaseCost: 650,
    baseCooldown: 0.37,
    baseDamage: 42,
    color: 0xff2a85,
    colorCss: '#ff2a85',
  },
  boomerang: {
    id: 'boomerang',
    name: 'Aero Boomerang',
    rarity: 'uncommon',
    unlockLevel: 1,
    shortDesc: 'Spinning homing glaives that pierce and return',
    effectTag: 'HOMING RETURN',
    unlockCost: 2500,
    upgradeBaseCost: 850,
    baseCooldown: 0.85,
    baseDamage: 34,
    color: 0x22f59d,
    colorCss: '#22f59d',
  },
  orbiter: {
    id: 'orbiter',
    name: 'Plasma Orbs',
    rarity: 'rare',
    unlockLevel: 2,
    shortDesc: 'Autonomous orbiting neon spheres shred close foes',
    effectTag: 'ORBIT SHIELD',
    unlockCost: 5500,
    upgradeBaseCost: 1100,
    baseCooldown: 0.1,
    baseDamage: 24,
    color: 0xc77dff,
    colorCss: '#c77dff',
  },
  chainvolt: {
    id: 'chainvolt',
    name: 'Chain Volt',
    rarity: 'rare',
    unlockLevel: 3,
    shortDesc: 'Arc lightning that jumps across 3-6 nearby enemies',
    effectTag: 'CHAIN LIGHTNING',
    unlockCost: 11000,
    upgradeBaseCost: 1450,
    baseCooldown: 0.72,
    baseDamage: 36,
    color: 0x56cfe1,
    colorCss: '#56cfe1',
  },
  rail: {
    id: 'rail',
    name: 'Rail Laser',
    rarity: 'epic',
    unlockLevel: 4,
    shortDesc: 'Piercing hyper-velocity emerald railgun beam',
    effectTag: 'PIERCE BEAM',
    unlockCost: 22000,
    upgradeBaseCost: 1900,
    baseCooldown: 1.05,
    baseDamage: 70,
    color: 0x38ff8c,
    colorCss: '#38ff8c',
  },
  hammer: {
    id: 'hammer',
    name: 'Gravity Hammer',
    rarity: 'legendary',
    unlockLevel: 5,
    shortDesc: 'Explosive AoE shockwave slam that launches foes',
    effectTag: 'EXPLOSIVE AOE',
    unlockCost: 40000,
    upgradeBaseCost: 2500,
    baseCooldown: 1.25,
    baseDamage: 78,
    color: 0xff6b2b,
    colorCss: '#ff6b2b',
  },
};

export function getWeaponCost(wid: WeaponId, unlocked: boolean, runLv: number): number {
  const w = WEAPONS[wid];
  if (!unlocked) return w.unlockCost;
  if (runLv <= 0) return Math.round((w.upgradeBaseCost * 0.7) / 50) * 50;
  return Math.round((w.upgradeBaseCost * Math.pow(2.05, runLv - 1)) / 50) * 50;
}

export interface ComputedWeaponStats {
  damage: number;
  cooldown: number;
  ratePerSec: number;
  specialLabel: string;
  summary: string;
}

export function getWeaponStats(wid: WeaponId, level: number): ComputedWeaponStats {
  const lv = Math.max(1, Math.min(MAX_WEAPON_LEVEL, level));
  const w = WEAPONS[wid];
  const damage =
    wid === 'orbiter'
      ? Math.round(w.baseDamage + lv * 8)
      : Math.round(w.baseDamage * (1 + (lv - 1) * 0.28));
  const cooldown =
    wid === 'orbiter'
      ? 0.28
      : Number(Math.max(0.09, w.baseCooldown * Math.pow(0.91, lv - 1)).toFixed(2));
  const ratePerSec = Number((1 / Math.max(0.09, cooldown)).toFixed(1));

  let specialLabel = '';
  if (wid === 'pulse') {
    const shots = lv >= 4 ? 3 : lv >= 2 ? 2 : 1;
    const pierce = lv >= 3 ? 2 : 1;
    specialLabel = `${shots} Bolt${shots > 1 ? 's' : ''} • ${pierce}x Pierce`;
  } else if (wid === 'scatter') {
    specialLabel = `${4 + lv} Pellets Spread`;
  } else if (wid === 'katana') {
    specialLabel = `${(5.6 + lv * 0.7).toFixed(1)}m Cleave Arc`;
  } else if (wid === 'boomerang') {
    const count = lv >= 4 ? 3 : lv >= 2 ? 2 : 1;
    specialLabel = `${count} Homing Glaive${count > 1 ? 's' : ''}`;
  } else if (wid === 'orbiter') {
    const orbs = Math.min(8, 1 + lv);
    specialLabel = `${orbs} Orbiting Spheres`;
  } else if (wid === 'chainvolt') {
    const jumps = Math.min(6, 2 + lv);
    specialLabel = `${jumps} Lightning Jumps`;
  } else if (wid === 'rail') {
    specialLabel = `32m Piercing Beam`;
  } else {
    specialLabel = `${(4.8 + lv * 0.65).toFixed(1)}m Shock Slam`;
  }

  return {
    damage,
    cooldown,
    ratePerSec,
    specialLabel,
    summary: `${damage} DMG • ${ratePerSec}/s • ${specialLabel}`,
  };
}

export interface SkillConfig {
  id: SkillId;
  name: string;
  rarity: RarityId;
  unlockLevel: number;
  keyLabel: string;
  shortDesc: string;
  unlockCost: number;
  upgradeBaseCost: number;
  baseCooldown: number;
  color: number;
  colorCss: string;
}

export const SKILLS: Record<SkillId, SkillConfig> = {
  nova: {
    id: 'nova',
    name: 'Shockwave Nova',
    rarity: 'starter',
    unlockLevel: 1,
    keyLabel: 'Q / 1',
    shortDesc: 'Blasts nearby foes, knocks them back & vaporizes enemy shots',
    unlockCost: 0,
    upgradeBaseCost: 600,
    baseCooldown: 6.2,
    color: 0x00f0ff,
    colorCss: '#00f0ff',
  },
  blades: {
    id: 'blades',
    name: 'Blade Cyclone',
    rarity: 'uncommon',
    unlockLevel: 1,
    keyLabel: 'E / 2',
    shortDesc: 'Summons a whirlwind of spinning cyber-blades around you',
    unlockCost: 3000,
    upgradeBaseCost: 850,
    baseCooldown: 8.0,
    color: 0xff2a85,
    colorCss: '#ff2a85',
  },
  strike: {
    id: 'strike',
    name: 'Blitz Strike',
    rarity: 'rare',
    unlockLevel: 2,
    keyLabel: 'F / 3',
    shortDesc: 'Chain-lightning hyper-slash teleporting through up to 7 foes',
    unlockCost: 9500,
    upgradeBaseCost: 1250,
    baseCooldown: 7.2,
    color: 0xffd43b,
    colorCss: '#ffd43b',
  },
  meteor: {
    id: 'meteor',
    name: 'Meteor Overdrive',
    rarity: 'epic',
    unlockLevel: 4,
    keyLabel: 'R / 4',
    shortDesc: 'Calls down explosive pixel meteors onto bosses & enemy packs',
    unlockCost: 24000,
    upgradeBaseCost: 1800,
    baseCooldown: 9.5,
    color: 0xff5a36,
    colorCss: '#ff5a36',
  },
};

export function getSkillCost(sid: SkillId, unlocked: boolean, runLv: number): number {
  const sk = SKILLS[sid];
  if (!unlocked) return sk.unlockCost;
  if (runLv <= 0) return sk.upgradeBaseCost;
  return Math.round((sk.upgradeBaseCost * Math.pow(1.78, runLv - 1)) / 50) * 50;
}

export interface PowerUpgradeConfig {
  id: PowerUpgradeId;
  name: string;
  desc: string;
  baseCost: number;
  costStep: number;
  maxLevel: number;
  bonusPerLevelLabel: string;
  colorCss: string;
}

export const POWER_UPGRADES: Record<PowerUpgradeId, PowerUpgradeConfig> = {
  damage: {
    id: 'damage',
    name: 'Overclock Core',
    desc: 'Permanently boosts all weapon & skill attack power.',
    baseCost: 550,
    costStep: 500,
    maxLevel: 10,
    bonusPerLevelLabel: '+12% DMG',
    colorCss: '#ff3b5c',
  },
  firerate: {
    id: 'firerate',
    name: 'Hyper Loader',
    desc: 'Increases fire rate across every equipped weapon.',
    baseCost: 600,
    costStep: 520,
    maxLevel: 10,
    bonusPerLevelLabel: '+10% RATE',
    colorCss: '#00f0ff',
  },
  hp: {
    id: 'hp',
    name: 'Nano Armor',
    desc: 'Reinforces chassis with extra Max HP (+instant heal).',
    baseCost: 450,
    costStep: 420,
    maxLevel: 10,
    bonusPerLevelLabel: '+24 HP',
    colorCss: '#22f59d',
  },
  speed: {
    id: 'speed',
    name: 'Turbo Boosters',
    desc: 'Higher movement speed & faster dodge responsiveness.',
    baseCost: 500,
    costStep: 460,
    maxLevel: 8,
    bonusPerLevelLabel: '+7% SPD',
    colorCss: '#ffd43b',
  },
  crit: {
    id: 'crit',
    name: 'Crit Matrix',
    desc: 'Chance to deal 2x critical damage on any hit.',
    baseCost: 750,
    costStep: 650,
    maxLevel: 8,
    bonusPerLevelLabel: '+6% CRIT',
    colorCss: '#ff9f1c',
  },
  magnet: {
    id: 'magnet',
    name: 'Coin Vacuum',
    desc: 'Pulls XP gems & Pix Coins from much further away.',
    baseCost: 400,
    costStep: 380,
    maxLevel: 8,
    bonusPerLevelLabel: '+2.5m PULL',
    colorCss: '#c77dff',
  },
  regen: {
    id: 'regen',
    name: 'Bio-Repair',
    desc: 'Continuously repairs your armor HP every second.',
    baseCost: 900,
    costStep: 780,
    maxLevel: 6,
    bonusPerLevelLabel: '+1.5 HP/s',
    colorCss: '#38ff8c',
  },
};

export function getPowerUpgradeCost(pid: PowerUpgradeId, curLv: number): number {
  const pw = POWER_UPGRADES[pid];
  const raw = (pw.baseCost + curLv * pw.costStep) * Math.pow(1.26, curLv);
  return Math.round(raw / 50) * 50;
}

export interface ArenaThemeConfig {
  id: ArenaThemeId;
  name: string;
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  sunColor: number;
  hemiSky: number;
  hemiGround: number;
  borderColor: number;
  accentColor: number;
}

export const ARENA_THEMES: ArenaThemeConfig[] = [
  {
    id: 'cyber',
    name: 'CYBER GROVE',
    skyTop: 0x102845,
    skyHorizon: 0x2a5a75,
    fogColor: 0x1d3e54,
    sunColor: 0xdff6ff,
    hemiSky: 0x7dd3fc,
    hemiGround: 0x1f3a2e,
    borderColor: 0x00f0ff,
    accentColor: 0x00b4ff,
  },
  {
    id: 'forge',
    name: 'SOLAR CANOPY',
    skyTop: 0x3b1a2e,
    skyHorizon: 0x8a4532,
    fogColor: 0x5c2e28,
    sunColor: 0xffdfad,
    hemiSky: 0xffb36b,
    hemiGround: 0x3b2618,
    borderColor: 0xff8c3b,
    accentColor: 0xffd43b,
  },
  {
    id: 'void',
    name: 'VOID WOODS',
    skyTop: 0x170e33,
    skyHorizon: 0x3d2266,
    fogColor: 0x281747,
    sunColor: 0xe6ccff,
    hemiSky: 0xc084fc,
    hemiGround: 0x1e1836,
    borderColor: 0xb84dff,
    accentColor: 0xff2a85,
  },
  {
    id: 'tundra',
    name: 'CRYSTAL TUNDRA',
    skyTop: 0x0b2545,
    skyHorizon: 0x38779c,
    fogColor: 0x1f4e6d,
    sunColor: 0xe0f7ff,
    hemiSky: 0x90e0ef,
    hemiGround: 0x1b3a4b,
    borderColor: 0x64dfdf,
    accentColor: 0xffffff,
  },
  {
    id: 'magma',
    name: 'MAGMA CITADEL',
    skyTop: 0x2b0a14,
    skyHorizon: 0x7a1c1c,
    fogColor: 0x4a1216,
    sunColor: 0xffb38a,
    hemiSky: 0xff754a,
    hemiGround: 0x2e1010,
    borderColor: 0xff3b5c,
    accentColor: 0xffd43b,
  },
];

export interface BossConfig {
  type: BossType;
  level: number;
  name: string;
  subtitle: string;
  themeIndex: number;
  baseHp: number;
  baseSpeed: number;
  damage: number;
  scale: number;
  hitRadius: number;
  coinReward: number;
  scoreValue: number;
  colorHex: number;
  colorCss: string;
}

export const BOSS_CONFIGS: Record<BossType, BossConfig> = {
  boss_rammer: {
    type: 'boss_rammer',
    level: 1,
    name: 'IRON RAMMER',
    subtitle: 'Siege Charger',
    themeIndex: 0,
    baseHp: 460,
    baseSpeed: 6.2,
    damage: 22,
    scale: 1.5,
    hitRadius: 2.3,
    coinReward: 450,
    scoreValue: 800,
    colorHex: 0xff9f1c,
    colorCss: '#ff9f1c',
  },
  boss_overlord: {
    type: 'boss_overlord',
    level: 2,
    name: 'CRIMSON OVERLORD',
    subtitle: 'Bullet-Hell Dreadnought',
    themeIndex: 0,
    baseHp: 620,
    baseSpeed: 5.4,
    damage: 24,
    scale: 1.6,
    hitRadius: 2.5,
    coinReward: 750,
    scoreValue: 1100,
    colorHex: 0xff3b5c,
    colorCss: '#ff3b5c',
  },
  boss_crusher: {
    type: 'boss_crusher',
    level: 3,
    name: 'TITAN CRUSHER',
    subtitle: 'Seismic Ground Slammer',
    themeIndex: 1,
    baseHp: 820,
    baseSpeed: 5.0,
    damage: 28,
    scale: 1.72,
    hitRadius: 2.7,
    coinReward: 1200,
    scoreValue: 1400,
    colorHex: 0xffd43b,
    colorCss: '#ffd43b',
  },
  boss_summoner: {
    type: 'boss_summoner',
    level: 4,
    name: 'HIVE MATRIARCH',
    subtitle: 'Swarm Summoner',
    themeIndex: 2,
    baseHp: 960,
    baseSpeed: 5.3,
    damage: 26,
    scale: 1.62,
    hitRadius: 2.4,
    coinReward: 1800,
    scoreValue: 1700,
    colorHex: 0xc77dff,
    colorCss: '#c77dff',
  },
  boss_laser: {
    type: 'boss_laser',
    level: 5,
    name: 'SOLAR PRISM',
    subtitle: 'Sweeping Beam Sentinel',
    themeIndex: 1,
    baseHp: 1150,
    baseSpeed: 5.8,
    damage: 30,
    scale: 1.65,
    hitRadius: 2.4,
    coinReward: 2600,
    scoreValue: 2100,
    colorHex: 0x00f0ff,
    colorCss: '#00f0ff',
  },
  boss_frost: {
    type: 'boss_frost',
    level: 6,
    name: 'FROST VANGUARD',
    subtitle: 'Glacial Spiral Knight',
    themeIndex: 3,
    baseHp: 1380,
    baseSpeed: 6.4,
    damage: 32,
    scale: 1.65,
    hitRadius: 2.4,
    coinReward: 3600,
    scoreValue: 2500,
    colorHex: 0x64dfdf,
    colorCss: '#64dfdf',
  },
  boss_volt: {
    type: 'boss_volt',
    level: 7,
    name: 'VOLT PHANTOM',
    subtitle: 'Teleport Arc Wraith',
    themeIndex: 3,
    baseHp: 1620,
    baseSpeed: 7.0,
    damage: 34,
    scale: 1.6,
    hitRadius: 2.3,
    coinReward: 5000,
    scoreValue: 2900,
    colorHex: 0xffe66d,
    colorCss: '#ffe66d',
  },
  boss_magma: {
    type: 'boss_magma',
    level: 8,
    name: 'MAGMA BEHEMOTH',
    subtitle: 'Volcanic Mortar Titan',
    themeIndex: 4,
    baseHp: 1920,
    baseSpeed: 5.5,
    damage: 38,
    scale: 1.8,
    hitRadius: 2.8,
    coinReward: 6800,
    scoreValue: 3400,
    colorHex: 0xff5a36,
    colorCss: '#ff5a36',
  },
  boss_reaper: {
    type: 'boss_reaper',
    level: 9,
    name: 'VOID REAPER',
    subtitle: 'Spectral Scythe Assassin',
    themeIndex: 2,
    baseHp: 2240,
    baseSpeed: 7.4,
    damage: 40,
    scale: 1.7,
    hitRadius: 2.5,
    coinReward: 9000,
    scoreValue: 4000,
    colorHex: 0xff2a85,
    colorCss: '#ff2a85',
  },
  boss_omega: {
    type: 'boss_omega',
    level: 10,
    name: 'OMEGA SINGULARITY',
    subtitle: 'Apex Hyper-Emperor',
    themeIndex: 4,
    baseHp: 2750,
    baseSpeed: 6.8,
    damage: 44,
    scale: 1.9,
    hitRadius: 3.0,
    coinReward: 12500,
    scoreValue: 5500,
    colorHex: 0x00f0ff,
    colorCss: '#00f0ff',
  },
};

export const BOSS_ORDER: BossType[] = [
  'boss_rammer',
  'boss_overlord',
  'boss_crusher',
  'boss_summoner',
  'boss_laser',
  'boss_frost',
  'boss_volt',
  'boss_magma',
  'boss_reaper',
  'boss_omega',
];

export function getBossForLevel(levelNum: number): BossConfig {
  const idx = (Math.max(1, levelNum) - 1) % BOSS_ORDER.length;
  return BOSS_CONFIGS[BOSS_ORDER[idx]];
}

export function getLevelWaveDuration(levelNum: number): number {
  const lv = Math.max(1, Math.floor(levelNum));
  return Math.min(95, 65 + (lv - 1) * 6);
}

export interface EnemyArchetype {
  type: EnemyType;
  baseHp: number;
  baseSpeed: number;
  damage: number;
  xpValue: number;
  coinChance: number;
  scoreValue: number;
  scale: number;
  hitRadius: number;
}

export const ENEMY_CONFIGS: Record<EnemyType, EnemyArchetype> = {
  swarmer: {
    type: 'swarmer',
    baseHp: 34,
    baseSpeed: 8.2,
    damage: 11,
    xpValue: 12,
    coinChance: 0.22,
    scoreValue: 50,
    scale: 1.05,
    hitRadius: 1.1,
  },
  shooter: {
    type: 'shooter',
    baseHp: 58,
    baseSpeed: 6.3,
    damage: 13,
    xpValue: 20,
    coinChance: 0.34,
    scoreValue: 95,
    scale: 1.15,
    hitRadius: 1.25,
  },
  charger: {
    type: 'charger',
    baseHp: 115,
    baseSpeed: 5.8,
    damage: 20,
    xpValue: 34,
    coinChance: 0.5,
    scoreValue: 160,
    scale: 1.28,
    hitRadius: 1.5,
  },
  boss: {
    type: 'boss',
    baseHp: 580,
    baseSpeed: 5.5,
    damage: 26,
    xpValue: 160,
    coinChance: 1.0,
    scoreValue: 1000,
    scale: 1.65,
    hitRadius: 2.5,
  },
};

export const MAX_SKILL_LEVEL = 8;

export interface ComputedSkillStats {
  damage: number;
  cooldown: number;
  radius: number;
  count: number;
  duration: number;
  summary: string;
}

export function getSkillStats(sid: SkillId, level: number): ComputedSkillStats {
  const lv = Math.max(1, Math.min(MAX_SKILL_LEVEL, level));
  const baseCd = SKILLS[sid].baseCooldown;
  const cooldown = Math.max(2.0, Number((baseCd * Math.pow(0.89, lv - 1)).toFixed(1)));

  if (sid === 'nova') {
    const damage = 68 + lv * 34;
    const radius = Number((9.5 + lv * 1.45).toFixed(1));
    return {
      damage,
      cooldown,
      radius,
      count: 1,
      duration: 0.34,
      summary: `${damage} DMG • ${radius}m AOE • ${cooldown}s CD`,
    };
  }
  if (sid === 'blades') {
    const damage = 38 + lv * 18;
    const radius = Number((4.4 + lv * 0.45).toFixed(1));
    const count = Math.min(9, 3 + lv);
    const duration = Number((3.4 + lv * 0.65).toFixed(1));
    return {
      damage,
      cooldown,
      radius,
      count,
      duration,
      summary: `${count} Blades • ${duration}s • ${cooldown}s CD`,
    };
  }
  if (sid === 'strike') {
    const damage = 85 + lv * 40;
    const count = Math.min(11, 3 + lv);
    return {
      damage,
      cooldown,
      radius: 0,
      count,
      duration: 0.48,
      summary: `${count} Chains • ${damage} DMG • ${cooldown}s CD`,
    };
  }
  // meteor
  const damage = 95 + lv * 44;
  const radius = Number((5.4 + lv * 0.55).toFixed(1));
  const count = Math.min(12, 4 + lv);
  return {
    damage,
    cooldown,
    radius,
    count,
    duration: 0.45,
    summary: `${count} Meteors • ${radius}m Blast • ${cooldown}s CD`,
  };
}

export function getLevelThreatLabel(levelNum: number): string {
  if (levelNum <= 1) return 'SWARM WAVE • STANDARD ENEMIES';
  if (levelNum === 2) return 'ELITE UNITS + 3-WAY SHOOTERS + LEAP SWARMERS';
  if (levelNum === 3) return 'CHARGER SHOCKWAVE SLAMS + HEAVIER PACKS';
  if (levelNum === 4) return '5-WAY SPREADS + VOLATILE DEATH BLASTS + NOVA SHOOTERS';
  if (levelNum === 5) return 'DEBRIS CHARGERS + HIGH-DENSITY ELITE SWARMS';
  return `APEX THREAT LV.${levelNum} • ALL ENEMY SKILLS + ELITE SWARMS`;
}

