import {
  MAX_SKILL_LEVEL,
  MAX_WEAPON_LEVEL,
  POWER_UPGRADES,
  SKILLS,
  SKINS,
  WEAPONS,
  getPowerUpgradeCost,
  getSkillCost,
  getWeaponCost,
} from './config';
import type {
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

export type PurchaseFailureReason =
  | 'busy'
  | 'insufficient_coins'
  | 'level_locked'
  | 'already_owned'
  | 'max_level'
  | 'invalid_item';

export interface PurchaseResult {
  ok: boolean;
  spent: number;
  action: 'bought' | 'equipped' | 'upgraded' | 'failed';
  reason?: PurchaseFailureReason;
  needed?: number;
  requiredLevel?: number;
  message: string;
}

/**
 * Currency source tracking for earned Pix Coins and opt-in rewarded ad bonuses.
 * All shop purchases use earned in-game Pix Coins exclusively (no IAP / paid packs).
 */
export type CoinSource =
  | 'enemy_drop'
  | 'boss_bounty'
  | 'run_bonus'
  | 'rewarded_ad'
  | 'daily_mystery_box'
  | 'future_reward';

export interface EconomyHooks {
  onCoinsChanged?: (newBalance: number, delta: number, source: CoinSource | 'purchase') => void;
  onPersist?: (profile: PlayerProfile) => void;
}

export class EconomyService {
  private isProcessing = false;
  private hooks: EconomyHooks;

  constructor(hooks: EconomyHooks = {}) {
    this.hooks = hooks;
  }

  public grantCoins(profile: PlayerProfile, amount: number, source: CoinSource): number {
    if (!Number.isFinite(amount) || amount <= 0) return profile.coins;
    const add = Math.floor(amount);
    profile.coins = Math.max(0, Math.floor(profile.coins) + add);
    this.hooks.onCoinsChanged?.(profile.coins, add, source);
    return profile.coins;
  }

  private trySpend(profile: PlayerProfile, cost: number): PurchaseResult | null {
    if (!Number.isFinite(cost) || cost < 0) {
      return { ok: false, spent: 0, action: 'failed', reason: 'invalid_item', message: 'Invalid item price.' };
    }
    const safeCost = Math.floor(cost);
    if (profile.coins < safeCost) {
      const needed = safeCost - profile.coins;
      return {
        ok: false,
        spent: 0,
        action: 'failed',
        reason: 'insufficient_coins',
        needed,
        message: `Need ${needed.toLocaleString()} more Pix Coins!`,
      };
    }
    profile.coins -= safeCost;
    this.hooks.onCoinsChanged?.(profile.coins, -safeCost, 'purchase');
    return null;
  }

  private runAtomic(fn: () => PurchaseResult): PurchaseResult {
    if (this.isProcessing) {
      return { ok: false, spent: 0, action: 'failed', reason: 'busy', message: 'Processing transaction...' };
    }
    this.isProcessing = true;
    try {
      return fn();
    } finally {
      this.isProcessing = false;
    }
  }

  public buyOrUpgradeWeapon(
    profile: PlayerProfile,
    wid: WeaponId,
    runLv: number,
    onApply: () => void
  ): PurchaseResult {
    return this.runAtomic(() => {
      const w = WEAPONS[wid];
      if (!w) {
        return { ok: false, spent: 0, action: 'failed', reason: 'invalid_item', message: 'Unknown weapon.' };
      }
      if (runLv >= MAX_WEAPON_LEVEL) {
        return { ok: false, spent: 0, action: 'failed', reason: 'max_level', message: `${w.name} is already MAX level.` };
      }
      const unlocked = profile.unlockedWeapons.includes(wid);
      if (!unlocked && profile.bestWave < w.unlockLevel) {
        return {
          ok: false,
          spent: 0,
          action: 'failed',
          reason: 'level_locked',
          requiredLevel: w.unlockLevel,
          message: `Reach Level ${w.unlockLevel} to unlock ${w.name}!`,
        };
      }
      const cost = getWeaponCost(wid, unlocked, runLv);
      const fail = this.trySpend(profile, cost);
      if (fail) return fail;

      if (!unlocked) {
        profile.unlockedWeapons.push(wid);
      }
      profile.startingWeapon = wid;
      onApply();
      this.hooks.onPersist?.(profile);
      return {
        ok: true,
        spent: cost,
        action: !unlocked ? 'bought' : runLv === 0 ? 'equipped' : 'upgraded',
        message: !unlocked
          ? `Unlocked & equipped ${w.name}!`
          : runLv === 0
          ? `Equipped ${w.name} to Arsenal!`
          : `Upgraded ${w.name} to LV.${runLv + 1}!`,
      };
    });
  }

  public buyOrUpgradeSkill(
    profile: PlayerProfile,
    sid: SkillId,
    runLv: number,
    onApply: () => void
  ): PurchaseResult {
    return this.runAtomic(() => {
      const sk = SKILLS[sid];
      if (!sk) {
        return { ok: false, spent: 0, action: 'failed', reason: 'invalid_item', message: 'Unknown skill.' };
      }
      if (runLv >= MAX_SKILL_LEVEL) {
        return { ok: false, spent: 0, action: 'failed', reason: 'max_level', message: `${sk.name} is already MAX level.` };
      }
      const unlocked = profile.unlockedSkills.includes(sid);
      if (!unlocked && profile.bestWave < sk.unlockLevel) {
        return {
          ok: false,
          spent: 0,
          action: 'failed',
          reason: 'level_locked',
          requiredLevel: sk.unlockLevel,
          message: `Reach Level ${sk.unlockLevel} to unlock ${sk.name}!`,
        };
      }
      const cost = getSkillCost(sid, unlocked, runLv);
      const fail = this.trySpend(profile, cost);
      if (fail) return fail;

      if (!unlocked) {
        profile.unlockedSkills.push(sid);
      }
      const nextLv = Math.min(MAX_SKILL_LEVEL, runLv + 1);
      profile.skillLevels[sid] = Math.max(profile.skillLevels[sid] ?? 0, nextLv);
      onApply();
      this.hooks.onPersist?.(profile);
      return {
        ok: true,
        spent: cost,
        action: !unlocked ? 'bought' : 'upgraded',
        message: !unlocked ? `Unlocked ${sk.name}!` : `Upgraded ${sk.name} to LV.${nextLv}!`,
      };
    });
  }

  public buyPowerUpgrade(
    profile: PlayerProfile,
    pid: PowerUpgradeId,
    onApply: () => void
  ): PurchaseResult {
    return this.runAtomic(() => {
      const pw = POWER_UPGRADES[pid];
      if (!pw) {
        return { ok: false, spent: 0, action: 'failed', reason: 'invalid_item', message: 'Unknown upgrade.' };
      }
      const cur = profile.powerLevels[pid] ?? 0;
      if (cur >= pw.maxLevel) {
        return { ok: false, spent: 0, action: 'failed', reason: 'max_level', message: `${pw.name} is MAXED OUT.` };
      }
      const cost = getPowerUpgradeCost(pid, cur);
      const fail = this.trySpend(profile, cost);
      if (fail) return fail;

      profile.powerLevels[pid] = cur + 1;
      onApply();
      this.hooks.onPersist?.(profile);
      return {
        ok: true,
        spent: cost,
        action: 'upgraded',
        message: `${pw.name} upgraded to LV.${cur + 1}!`,
      };
    });
  }

  public buyOrEquipSkin(
    profile: PlayerProfile,
    sid: SkinId,
    onApply: () => void
  ): PurchaseResult {
    return this.runAtomic(() => {
      const sk = SKINS[sid];
      if (!sk) {
        return { ok: false, spent: 0, action: 'failed', reason: 'invalid_item', message: 'Unknown skin.' };
      }
      const owned = profile.unlockedSkins.includes(sid);
      let spent = 0;
      if (!owned) {
        if (profile.bestWave < sk.unlockLevel) {
          return {
            ok: false,
            spent: 0,
            action: 'failed',
            reason: 'level_locked',
            requiredLevel: sk.unlockLevel,
            message: `Reach Level ${sk.unlockLevel} to unlock ${sk.name}!`,
          };
        }
        const fail = this.trySpend(profile, sk.cost);
        if (fail) return fail;
        spent = sk.cost;
        profile.unlockedSkins.push(sid);
      }
      profile.skinId = sid;
      profile.skinTier = sk.tier;
      onApply();
      this.hooks.onPersist?.(profile);
      return {
        ok: true,
        spent,
        action: owned ? 'equipped' : 'bought',
        message: owned ? `Equipped ${sk.name}!` : `Purchased & equipped ${sk.name}!`,
      };
    });
  }

  public buyOrEquipCustomPart<T extends PaletteId | HairId | ClothesId | CosmeticId>(
    profile: PlayerProfile,
    id: T,
    name: string,
    cost: number,
    unlockedList: T[],
    onEquip: () => void
  ): PurchaseResult {
    return this.runAtomic(() => {
      const owned = unlockedList.includes(id);
      let spent = 0;
      if (!owned) {
        const fail = this.trySpend(profile, cost);
        if (fail) return fail;
        spent = cost;
        unlockedList.push(id);
      }
      onEquip();
      this.hooks.onPersist?.(profile);
      return {
        ok: true,
        spent,
        action: owned ? 'equipped' : 'bought',
        message: owned ? `Equipped ${name}!` : `Unlocked & equipped ${name}!`,
      };
    });
  }
}
