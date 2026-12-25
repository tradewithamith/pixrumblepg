import { loadStateDetailed, saveState } from '@pillowfort/web-kit/platform';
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
import { playgama } from './playgama';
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

export const PROFILE_KEY = 'hyper_blitz_profile_v1';
export const MUTE_KEY = 'hyper_blitz_muted';

const SAVE_RETRY_DELAYS_MS = [350, 1000];

export type SaveReason = 'user' | 'autosave' | 'migration';

export interface ProfileLoadDiagnostics {
  status: 'cloud_loaded' | 'empty_default' | 'migrated_legacy' | 'read_failed_fallback';
  source: 'platform_internal' | 'local_storage' | 'standalone_fallback';
  error?: string;
}

let cloudReadFailed = false;
let lastLoadDiagnostics: ProfileLoadDiagnostics = {
  status: 'empty_default',
  source: 'standalone_fallback',
};

let writeInFlight = false;
let pendingWrite: {
  snapshot: PlayerProfile;
  reason: SaveReason;
  resolvers: Array<(ok: boolean) => void>;
} | null = null;
let muteWriteChain: Promise<boolean> = Promise.resolve(true);

export function getLastProfileLoadDiagnostics(): ProfileLoadDiagnostics {
  return { ...lastLoadDiagnostics };
}

export function resetStorageRuntimeStateForTest(): void {
  cloudReadFailed = false;
  writeInFlight = false;
  pendingWrite = null;
  muteWriteChain = Promise.resolve(true);
  lastLoadDiagnostics = {
    status: 'empty_default',
    source: 'standalone_fallback',
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

function cloneProfile(profile: PlayerProfile): PlayerProfile {
  try {
    return structuredClone(profile);
  } catch {
    return JSON.parse(JSON.stringify(profile)) as PlayerProfile;
  }
}

export function sanitizeProfile(raw: Partial<PlayerProfile> | null | undefined): PlayerProfile {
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
    DEFAULT_PROFILE.unlockedCosmetics,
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

/**
 * Safely merges a remote cloud profile with a local pending profile after a transient read failure
 * so a delayed cloud read can never wipe higher progression, unlocks, or daily reward claims.
 */
function mergeSafely(remote: PlayerProfile, local: PlayerProfile): PlayerProfile {
  const skillLevels = { ...remote.skillLevels };
  for (const key of Object.keys(SKILLS) as SkillId[]) {
    skillLevels[key] = Math.max(remote.skillLevels[key] ?? 0, local.skillLevels[key] ?? 0);
  }
  const powerLevels = { ...remote.powerLevels };
  for (const key of Object.keys(POWER_UPGRADES) as PowerUpgradeId[]) {
    powerLevels[key] = Math.max(remote.powerLevels[key] ?? 0, local.powerLevels[key] ?? 0);
  }

  let dailyDate = remote.dailyRewardLastClaimDate;
  let dailyAmount = remote.dailyRewardLastAmount;
  if (local.dailyRewardLastClaimDate && (!dailyDate || local.dailyRewardLastClaimDate > dailyDate)) {
    dailyDate = local.dailyRewardLastClaimDate;
    dailyAmount = local.dailyRewardLastAmount;
  }

  return {
    ...local,
    tutorialCompleted: remote.tutorialCompleted || local.tutorialCompleted,
    coins: Math.max(remote.coins, local.coins),
    highScore: Math.max(remote.highScore, local.highScore),
    bestWave: Math.max(remote.bestWave, local.bestWave),
    highestCompletedLevel: Math.max(remote.highestCompletedLevel, local.highestCompletedLevel),
    skinTier: Math.max(remote.skinTier, local.skinTier),
    unlockedSkins: Array.from(new Set([...remote.unlockedSkins, ...local.unlockedSkins])),
    unlockedWeapons: Array.from(new Set([...remote.unlockedWeapons, ...local.unlockedWeapons])),
    unlockedSkills: Array.from(new Set([...remote.unlockedSkills, ...local.unlockedSkills])),
    unlockedHairs: Array.from(new Set([...remote.unlockedHairs, ...local.unlockedHairs])),
    unlockedClothes: Array.from(new Set([...remote.unlockedClothes, ...local.unlockedClothes])),
    unlockedCosmetics: Array.from(new Set([...remote.unlockedCosmetics, ...local.unlockedCosmetics])),
    unlockedPalettes: Array.from(new Set([...remote.unlockedPalettes, ...local.unlockedPalettes])),
    skillLevels,
    powerLevels,
    dailyRewardLastClaimDate: dailyDate,
    dailyRewardLastAmount: dailyAmount,
  };
}

function readLegacyLocalProfile(): PlayerProfile | null {
  const rawStr = playgama.readLegacyLocalValue(PROFILE_KEY);
  if (!rawStr) return null;
  try {
    const parsed = JSON.parse(rawStr) as Partial<PlayerProfile> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return sanitizeProfile(parsed);
  } catch {
    return null;
  }
}

export async function loadPlayerProfile(): Promise<PlayerProfile> {
  const res = await loadStateDetailed<Partial<PlayerProfile>>(PROFILE_KEY);

  // Case 1: Valid save loaded from active Bridge storage (or standalone fallback)
  if (res.ok && res.found && res.value !== null) {
    cloudReadFailed = false;
    lastLoadDiagnostics = { status: 'cloud_loaded', source: res.source };
    return sanitizeProfile(res.value);
  }

  // Case 2: Storage reachable, but empty — safely migrate legacy localStorage if present
  if (res.ok && !res.found) {
    cloudReadFailed = false;
    if (res.source !== 'standalone_fallback') {
      const legacy = readLegacyLocalProfile();
      if (legacy) {
        const migrated = await savePlayerProfile(legacy, { reason: 'migration' });
        lastLoadDiagnostics = {
          status: migrated ? 'migrated_legacy' : 'read_failed_fallback',
          source: res.source,
          error: migrated ? undefined : 'Legacy save loaded in memory; cloud migration write will retry on next save',
        };
        return legacy;
      }
    }
    lastLoadDiagnostics = { status: 'empty_default', source: res.source };
    return cloneDefaultProfile();
  }

  // Case 3: Storage read failed / timed out / malformed — NEVER overwrite valid cloud save with defaults!
  cloudReadFailed = true;
  lastLoadDiagnostics = {
    status: 'read_failed_fallback',
    source: res.source,
    error: res.error,
  };
  const legacyFallback = readLegacyLocalProfile();
  return legacyFallback ?? cloneDefaultProfile();
}

async function writeWithRetry(snapshot: PlayerProfile): Promise<boolean> {
  for (let attempt = 0; attempt <= SAVE_RETRY_DELAYS_MS.length; attempt++) {
    const ok = await saveState(PROFILE_KEY, snapshot);
    if (ok) return true;
    if (attempt < SAVE_RETRY_DELAYS_MS.length) {
      await sleep(SAVE_RETRY_DELAYS_MS[attempt]);
    }
  }
  return false;
}

async function drainWriteQueue(): Promise<void> {
  if (writeInFlight) return;
  writeInFlight = true;
  try {
    while (pendingWrite) {
      const job = pendingWrite;
      pendingWrite = null;

      // Never allow background autosaves to overwrite an unread cloud save
      if (cloudReadFailed && job.reason === 'autosave') {
        for (const resolve of job.resolvers) resolve(false);
        continue;
      }

      let toPersist = job.snapshot;

      // Before an explicit user-triggered write after a read failure, reconcile once with cloud
      if (cloudReadFailed && job.reason === 'user') {
        const recheck = await loadStateDetailed<Partial<PlayerProfile>>(PROFILE_KEY);
        if (!recheck.ok) {
          // Cloud still unreachable — abort write so we never clobber a valid remote save
          for (const resolve of job.resolvers) resolve(false);
          continue;
        }
        cloudReadFailed = false;
        if (recheck.found && recheck.value !== null) {
          toPersist = mergeSafely(sanitizeProfile(recheck.value), toPersist);
        }
      }

      const ok = await writeWithRetry(toPersist);
      for (const resolve of job.resolvers) resolve(ok);
    }
  } finally {
    writeInFlight = false;
  }
}

export function savePlayerProfile(
  profile: PlayerProfile,
  options?: { reason?: SaveReason },
): Promise<boolean> {
  const reason: SaveReason = options?.reason ?? 'user';
  const snapshot = cloneProfile(profile);

  return new Promise<boolean>((resolve) => {
    if (pendingWrite) {
      // Coalesce rapid updates: keep latest snapshot, upgrade reason if a user write arrives
      pendingWrite.snapshot = snapshot;
      if (reason === 'user' || pendingWrite.reason === 'autosave') {
        pendingWrite.reason = reason;
      }
      pendingWrite.resolvers.push(resolve);
    } else {
      pendingWrite = {
        snapshot,
        reason,
        resolvers: [resolve],
      };
    }
    void drainWriteQueue();
  });
}

export async function loadMutePreference(): Promise<boolean> {
  const res = await playgama.getStorageValues([MUTE_KEY]);
  if (res.ok && res.values[0] !== null) {
    return res.values[0] === '1' || res.values[0] === 'true';
  }
  if (res.ok && res.values[0] === null && res.source !== 'standalone_fallback') {
    const legacy = playgama.readLegacyLocalValue(MUTE_KEY);
    if (legacy === '1' || legacy === '0') {
      const muted = legacy === '1';
      await saveMutePreference(muted);
      return muted;
    }
  }
  return false;
}

export function saveMutePreference(muted: boolean): Promise<boolean> {
  const next = muteWriteChain.then(async () => {
    const res = await playgama.setStorageValues([MUTE_KEY], [muted ? '1' : '0']);
    return res.ok;
  });
  muteWriteChain = next.catch(() => false);
  return muteWriteChain;
}

/**
 * Safely reconciles the active in-memory profile with Bridge Cloud Storage
 * immediately after Playgama Player Authorization succeeds.
 * Preserves higher coins, scores, completed levels, unlocks, and daily claims.
 */
export async function reconcileProfileAfterSignIn(currentProfile: PlayerProfile): Promise<boolean> {
  const res = await loadStateDetailed<Partial<PlayerProfile>>(PROFILE_KEY);
  if (!res.ok) {
    // Cloud storage could not be read; never overwrite remote data with local defaults.
    cloudReadFailed = true;
    lastLoadDiagnostics = {
      status: 'read_failed_fallback',
      source: res.source,
      error: res.error,
    };
    return false;
  }

  cloudReadFailed = false;
  if (res.found && res.value !== null) {
    const remote = sanitizeProfile(res.value);
    const merged = mergeSafely(remote, currentProfile);
    Object.assign(currentProfile, merged);
    lastLoadDiagnostics = { status: 'cloud_loaded', source: res.source };
    return savePlayerProfile(currentProfile, { reason: 'user' });
  }

  lastLoadDiagnostics = { status: 'empty_default', source: res.source };
  return savePlayerProfile(currentProfile, { reason: 'user' });
}
