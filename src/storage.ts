import { loadState, saveState } from '@pillowfort/web-kit/platform';
import {
  AVATARS,
  CLOTHES_STYLES,
  COSMETIC_ITEMS,
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  HAIR_STYLES,
  PALETTES,
  POWER_UPGRADES,
  SKILLS,
  SKINS,
  SKIN_LIST,
  WEAPONS,
} from './config';
import { isValidDateKey } from './dailyReward';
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

const PROFILE_KEY = 'hyper_blitz_profile_v1';

function uniqueValid<T extends string>(arr: unknown, validMap: Record<T, unknown>, defaults: T[]): T[] {
  const set = new Set<T>(defaults);
  if (Array.isArray(arr)) {
    for (const item of arr) {
      if (typeof item === 'string' && item in validMap) {
        set.add(item as T);
      }
    }
  }
  return Array.from(set);
}

function cloneDefaultProfile(): PlayerProfile {
  try {
    return structuredClone(DEFAULT_PROFILE);
  } catch {
    return JSON.parse(JSON.stringify(DEFAULT_PROFILE)) as PlayerProfile;
  }
}

export async function loadPlayerProfile(): Promise<PlayerProfile> {
  let raw: Partial<PlayerProfile> | null = null;
  try {
    raw = await loadState<Partial<PlayerProfile> | null>(PROFILE_KEY, null);
  } catch {
    return cloneDefaultProfile();
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return cloneDefaultProfile();
  }

  const avatarId: AvatarId = raw.avatarId && raw.avatarId in AVATARS ? raw.avatarId : DEFAULT_PROFILE.avatarId;
  const paletteId: PaletteId = raw.paletteId && raw.paletteId in PALETTES ? raw.paletteId : DEFAULT_PROFILE.paletteId;
  const hairId: HairId = raw.hairId && raw.hairId in HAIR_STYLES ? raw.hairId : DEFAULT_PROFILE.hairId;
  const clothesId: ClothesId =
    raw.clothesId && raw.clothesId in CLOTHES_STYLES ? raw.clothesId : DEFAULT_PROFILE.clothesId;
  const cosmeticId: CosmeticId =
    raw.cosmeticId && raw.cosmeticId in COSMETIC_ITEMS ? raw.cosmeticId : DEFAULT_PROFILE.cosmeticId;

  const skinId: SkinId = raw.skinId && raw.skinId in SKINS ? raw.skinId : DEFAULT_PROFILE.skinId;
  const skinTier = Number.isFinite(raw.skinTier)
    ? Math.max(1, Math.min(SKIN_LIST.length, Math.floor(raw.skinTier!)))
    : SKINS[skinId].tier;

  const startingWeapon: WeaponId =
    raw.startingWeapon && raw.startingWeapon in WEAPONS ? raw.startingWeapon : DEFAULT_PROFILE.startingWeapon;

  const unlockedSkins = uniqueValid<SkinId>(raw.unlockedSkins, SKINS, DEFAULT_PROFILE.unlockedSkins);
  if (!unlockedSkins.includes(skinId)) unlockedSkins.push(skinId);

  const unlockedWeapons = uniqueValid<WeaponId>(raw.unlockedWeapons, WEAPONS, DEFAULT_PROFILE.unlockedWeapons);
  if (!unlockedWeapons.includes(startingWeapon)) unlockedWeapons.push(startingWeapon);

  const unlockedSkills = uniqueValid<SkillId>(raw.unlockedSkills, SKILLS, DEFAULT_PROFILE.unlockedSkills);
  const unlockedHairs = uniqueValid<HairId>(raw.unlockedHairs, HAIR_STYLES, DEFAULT_PROFILE.unlockedHairs);
  if (!unlockedHairs.includes(hairId)) unlockedHairs.push(hairId);

  const unlockedClothes = uniqueValid<ClothesId>(raw.unlockedClothes, CLOTHES_STYLES, DEFAULT_PROFILE.unlockedClothes);
  if (!unlockedClothes.includes(clothesId)) unlockedClothes.push(clothesId);

  const unlockedCosmetics = uniqueValid<CosmeticId>(
    raw.unlockedCosmetics,
    COSMETIC_ITEMS,
    DEFAULT_PROFILE.unlockedCosmetics
  );
  if (!unlockedCosmetics.includes(cosmeticId)) unlockedCosmetics.push(cosmeticId);

  const unlockedPalettes = uniqueValid<PaletteId>(raw.unlockedPalettes, PALETTES, DEFAULT_PROFILE.unlockedPalettes);
  if (!unlockedPalettes.includes(paletteId)) unlockedPalettes.push(paletteId);

  const skillLevels: Record<SkillId, number> = {
    nova: 1,
    blades: unlockedSkills.includes('blades') ? 1 : 0,
    strike: unlockedSkills.includes('strike') ? 1 : 0,
    meteor: unlockedSkills.includes('meteor') ? 1 : 0,
  };
  if (raw.skillLevels && typeof raw.skillLevels === 'object') {
    for (const key of Object.keys(SKILLS) as SkillId[]) {
      const val = (raw.skillLevels as Record<string, unknown>)[key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        const minLv = key === 'nova' || unlockedSkills.includes(key) ? 1 : 0;
        skillLevels[key] = Math.max(minLv, Math.min(8, Math.floor(val)));
      }
    }
  }

  const powerLevels = { ...DEFAULT_PROFILE.powerLevels };
  if (raw.powerLevels && typeof raw.powerLevels === 'object') {
    for (const key of Object.keys(POWER_UPGRADES) as PowerUpgradeId[]) {
      const val = (raw.powerLevels as Record<string, unknown>)[key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        powerLevels[key] = Math.max(0, Math.min(POWER_UPGRADES[key].maxLevel, Math.floor(val)));
      }
    }
  }

  const rawSettings: Partial<PlayerProfile['settings']> =
    raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  const autoFire =
    typeof rawSettings.autoFire === 'boolean'
      ? rawSettings.autoFire
      : typeof raw.autoFire === 'boolean'
      ? raw.autoFire
      : DEFAULT_SETTINGS.autoFire;

  const settings = {
    bgmVolume:
      typeof rawSettings.bgmVolume === 'number' && Number.isFinite(rawSettings.bgmVolume)
        ? Math.max(0, Math.min(1, rawSettings.bgmVolume))
        : DEFAULT_SETTINGS.bgmVolume,
    sfxVolume:
      typeof rawSettings.sfxVolume === 'number' && Number.isFinite(rawSettings.sfxVolume)
        ? Math.max(0, Math.min(1, rawSettings.sfxVolume))
        : DEFAULT_SETTINGS.sfxVolume,
    mouseSensitivity:
      typeof rawSettings.mouseSensitivity === 'number' && Number.isFinite(rawSettings.mouseSensitivity)
        ? Math.max(0.4, Math.min(2.0, rawSettings.mouseSensitivity))
        : DEFAULT_SETTINGS.mouseSensitivity,
    pixelQuality:
      rawSettings.pixelQuality === 'sharp' || rawSettings.pixelQuality === 'retro'
        ? rawSettings.pixelQuality
        : DEFAULT_SETTINGS.pixelQuality,
    autoFire,
    freeMouseOrbit:
      typeof rawSettings.freeMouseOrbit === 'boolean'
        ? rawSettings.freeMouseOrbit
        : DEFAULT_SETTINGS.freeMouseOrbit,
  };

  const hasLegacyProgress =
    (Number.isFinite(raw.highScore) && (raw.highScore ?? 0) > 0) ||
    (Number.isFinite(raw.bestWave) && (raw.bestWave ?? 1) > 1);
  const tutorialCompleted =
    typeof raw.tutorialCompleted === 'boolean' ? raw.tutorialCompleted : hasLegacyProgress;

  const dailyRewardLastClaimDate = isValidDateKey(raw.dailyRewardLastClaimDate)
    ? raw.dailyRewardLastClaimDate
    : null;
  const dailyRewardLastAmount =
    dailyRewardLastClaimDate &&
    typeof raw.dailyRewardLastAmount === 'number' &&
    Number.isFinite(raw.dailyRewardLastAmount) &&
    raw.dailyRewardLastAmount > 0
      ? Math.floor(raw.dailyRewardLastAmount)
      : null;

  const bestWave = Number.isFinite(raw.bestWave) && raw.bestWave! >= 1 ? Math.floor(raw.bestWave!) : 1;
  const highestCompletedLevel =
    typeof raw.highestCompletedLevel === 'number' && Number.isFinite(raw.highestCompletedLevel) && raw.highestCompletedLevel >= 0
      ? Math.floor(raw.highestCompletedLevel)
      : Math.max(0, bestWave - 1);

  return {
    schemaVersion: 6,
    tutorialCompleted,
    avatarId,
    paletteId,
    hairId,
    clothesId,
    cosmeticId,
    skinId,
    startingWeapon,
    skinTier,
    coins: Number.isFinite(raw.coins) && raw.coins! >= 0 ? Math.floor(raw.coins!) : DEFAULT_PROFILE.coins,
    highScore: Number.isFinite(raw.highScore) && raw.highScore! >= 0 ? Math.floor(raw.highScore!) : 0,
    bestWave,
    highestCompletedLevel,
    autoFire,
    unlockedSkins,
    unlockedWeapons,
    unlockedSkills,
    skillLevels,
    unlockedHairs,
    unlockedClothes,
    unlockedCosmetics,
    unlockedPalettes,
    powerLevels,
    settings,
    dailyRewardLastClaimDate,
    dailyRewardLastAmount,
  };
}

export function savePlayerProfile(profile: PlayerProfile): void {
  try {
    void saveState(PROFILE_KEY, profile).catch(() => {});
  } catch {
    // Ignore storage write errors in restricted iframes or private browsing
  }
}
