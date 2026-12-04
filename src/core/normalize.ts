import { ACHIEVEMENTS, refreshAchievements } from './achievements';
import { COINS_PER_LEVEL, MAX_COINS, SHOP_ITEMS, shopItemById } from './shop';
import { DEFAULT_SPECIES, isPetSpecies } from './species';
import {
  clamp,
  createPetState,
  dayKey,
  MAX_LEVEL,
  MAX_SNACKS,
  round1,
  STATE_VERSION,
  type AchievementId,
  type Mood,
  type PetState,
} from './types';

const MOODS: Mood[] = ['idle', 'happy', 'eating', 'sleeping', 'sad', 'loving'];
const ACHIEVEMENT_IDS = new Set<AchievementId>(ACHIEVEMENTS.map((entry) => entry.id));
const RETIRED_CLOTHING_PRICES = [
  ['scarf', 30],
  ['striped-shirt', 50],
  ['puffer-vest', 70],
] as const;

function number(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function integer(value: unknown, fallback: number, min: number, max: number): number {
  return Math.round(clamp(number(value, fallback), min, max));
}

function str(value: unknown, fallback: string, maxLength = 24): string {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed.length > 0 ? trimmed : fallback;
}

function day(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback;
}

/**
 * Converts anything found in globalState into a valid pet. Corrupted or
 * outdated saves must never break activation, so every field is clamped and
 * every missing field gets a sensible default.
 */
export function normalizeState(raw: unknown, now = Date.now(), fallbackName = 'Моти'): PetState {
  const base = createPetState(fallbackName, now);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return base;
  }
  const data = raw as Record<string, unknown>;
  const name = str(data.name, fallbackName);
  const species = isPetSpecies(data.species) ? data.species : DEFAULT_SPECIES;
  const level = integer(data.level, base.level, 1, MAX_LEVEL);
  const legacyCoins = data.version === undefined || data.version === 1 ? (level - 1) * COINS_PER_LEVEL : 0;
  const savedItems: unknown[] = Array.isArray(data.ownedItems) ? data.ownedItems : [];
  const ownedItems = SHOP_ITEMS.map((item) => item.id).filter((id) => savedItems.includes(id));
  const equippedItem = shopItemById(data.equippedItem)?.id;
  const clothingRefund = data.version === 2
    ? RETIRED_CLOTHING_PRICES.reduce((total, [id, price]) => total + (savedItems.includes(id) ? price : 0), 0)
    : 0;
  const savedCoins = integer(data.coins, legacyCoins, 0, MAX_COINS);
  const lastTickRaw = number(data.lastTick, now);
  const lastTick = Math.min(now, Math.max(0, lastTickRaw));
  const lastActivity = Math.min(now, Math.max(0, number(data.lastActivity, lastTick)));
  const moodRaw = str(data.mood, 'idle', 16) as Mood;
  const moodUntil = Math.max(0, number(data.moodUntil, 0));
  const sleeping = data.sleeping === true;
  const achievements = Array.isArray(data.achievements)
    ? [...new Set(data.achievements.filter((id): id is AchievementId => typeof id === 'string' && ACHIEVEMENT_IDS.has(id as AchievementId)))]
    : [];

  const state: PetState = {
    version: STATE_VERSION,
    name,
    species,
    level,
    xp: Math.max(0, number(data.xp, base.xp)),
    coins: Math.min(MAX_COINS, savedCoins + clothingRefund),
    ownedItems,
    equippedItem: equippedItem && ownedItems.includes(equippedItem) ? equippedItem : null,
    satiety: round1(clamp(number(data.satiety, base.satiety))),
    energy: round1(clamp(number(data.energy, base.energy))),
    happiness: round1(clamp(number(data.happiness, base.happiness))),
    snacks: integer(data.snacks, base.snacks, 0, MAX_SNACKS),
    sleeping,
    mood: MOODS.includes(moodRaw) ? moodRaw : 'idle',
    moodUntil,
    adminMode: data.adminMode === true,
    staticSprite: data.staticSprite === true,
    totalLines: integer(data.totalLines, 0, 0, 100_000_000),
    totalChars: integer(data.totalChars, 0, 0, 1_000_000_000),
    totalBuilds: integer(data.totalBuilds, 0, 0, 1_000_000),
    totalFailures: integer(data.totalFailures, 0, 0, 1_000_000),
    petsGiven: integer(data.petsGiven, 0, 0, 1_000_000),
    treatsEaten: integer(data.treatsEaten, 0, 0, 1_000_000),
    snacksEarned: integer(data.snacksEarned, 0, 0, 1_000_000),
    naps: integer(data.naps, 0, 0, 1_000_000),
    nightsCoded: integer(data.nightsCoded, 0, 0, 100_000),
    linesSinceSnack: Math.max(0, number(data.linesSinceSnack, 0)),
    comebacks: integer(data.comebacks, 0, 0, 100_000),
    lastNightDay: day(data.lastNightDay, ''),
    lastPetAt: Math.min(now, Math.max(0, number(data.lastPetAt, 0))),
    createdAt: Math.min(now, Math.max(0, number(data.createdAt, now))),
    lastActivity,
    lastTick,
    lastActiveDay: day(data.lastActiveDay, dayKey(lastActivity)),
    streakDays: integer(data.streakDays, 1, 0, 100_000),
    bestStreak: integer(data.bestStreak, 1, 0, 100_000),
    daysActive: integer(data.daysActive, 1, 0, 100_000),
    achievements,
  };

  if (state.lastNightDay === '' && state.nightsCoded > 0) {
    state.lastNightDay = dayKey(now);
  }
  if (sleeping) {
    state.mood = 'sleeping';
    state.moodUntil = 0;
  } else if (state.mood === 'sleeping') {
    state.mood = 'idle';
  }
  if (state.moodUntil > 0 && state.moodUntil <= now) {
    state.mood = 'idle';
    state.moodUntil = 0;
  }
  state.bestStreak = Math.max(state.bestStreak, state.streakDays);

  refreshAchievements(state);
  return state;
}
