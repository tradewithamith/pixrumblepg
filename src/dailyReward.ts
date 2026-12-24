/**
 * Daily Mystery Coin Box configuration and deterministic calendar-day helpers.
 * Reward weights are defined in one place and always drive the actual prize selection
 * before the slot-shuffle animation begins.
 */

export type DailyRewardRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface DailyMysteryRewardTier {
  amount: number;
  weight: number;
  label: string;
  rarity: DailyRewardRarity;
  colorCss: string;
}

/**
 * Configurable weighted reward table (weights sum to 100):
 * - 10 coins:   45%
 * - 50 coins:   30%
 * - 100 coins:  15%
 * - 500 coins:   8%
 * - 1000 coins:  2%
 */
export const DAILY_MYSTERY_REWARDS: readonly DailyMysteryRewardTier[] = [
  { amount: 10, weight: 45, label: '10', rarity: 'common', colorCss: '#9ab0cf' },
  { amount: 50, weight: 30, label: '50', rarity: 'uncommon', colorCss: '#00f0ff' },
  { amount: 100, weight: 15, label: '100', rarity: 'rare', colorCss: '#22f59d' },
  { amount: 500, weight: 8, label: '500', rarity: 'epic', colorCss: '#c77dff' },
  { amount: 1000, weight: 2, label: '1,000', rarity: 'legendary', colorCss: '#ffd43b' },
] as const;

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns the UTC calendar date key formatted as YYYY-MM-DD.
 * Using UTC ensures consistent resets across refreshes and timezone changes.
 */
export function getUtcDateKey(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidDateKey(value: unknown): value is string {
  return typeof value === 'string' && DATE_KEY_RE.test(value);
}

/**
 * Returns true if the player has not yet claimed on the current (or a later) UTC calendar day.
 */
export function canClaimDailyMysteryBox(
  lastClaimDate: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!isValidDateKey(lastClaimDate)) return true;
  const todayKey = getUtcDateKey(now);
  return todayKey > lastClaimDate;
}

/**
 * Milliseconds remaining until the next 00:00:00 UTC calendar day boundary.
 */
export function getMsUntilNextUtcDay(now: Date = new Date()): number {
  const nextUtcMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );
  return Math.max(0, nextUtcMidnight - now.getTime());
}

/**
 * Formats a millisecond duration as HH:MM:SS.
 */
export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Selects a reward tier according to configured weights.
 */
export function pickWeightedDailyReward(
  rng: () => number = Math.random,
  tiers: readonly DailyMysteryRewardTier[] = DAILY_MYSTERY_REWARDS,
): { tier: DailyMysteryRewardTier; index: number } {
  let totalWeight = 0;
  for (let i = 0; i < tiers.length; i++) {
    totalWeight += Math.max(0, tiers[i].weight);
  }
  if (totalWeight <= 0) {
    return { tier: tiers[0], index: 0 };
  }
  const roll = Math.max(0, Math.min(0.999999999, rng())) * totalWeight;
  let cumulative = 0;
  for (let i = 0; i < tiers.length; i++) {
    cumulative += Math.max(0, tiers[i].weight);
    if (roll < cumulative) {
      return { tier: tiers[i], index: i };
    }
  }
  const last = tiers.length - 1;
  return { tier: tiers[last], index: last };
}
