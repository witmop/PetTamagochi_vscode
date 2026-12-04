/**
 * Pure data model shared by the extension host and the tests.
 * Nothing in this folder imports `vscode`, so the game rules can be tested in
 * plain Node and reused by a future web version.
 */

import type { ShopItemId } from './shop';

export const STATE_VERSION = 3;
export const MAX_LEVEL = 99;

export type Mood = 'idle' | 'happy' | 'eating' | 'sleeping' | 'sad' | 'loving';

export type PetSpecies = 'mochi' | 'penguin';

export type AchievementId =
  | 'first-line'
  | 'lines-100'
  | 'lines-1000'
  | 'lines-10000'
  | 'first-build'
  | 'builds-10'
  | 'builds-50'
  | 'level-5'
  | 'level-10'
  | 'level-20'
  | 'first-treat'
  | 'treats-10'
  | 'pets-20'
  | 'streak-3'
  | 'streak-7'
  | 'night-owl'
  | 'first-nap'
  | 'comfy'
  | 'comeback';

export interface PetState {
  version: number;
  name: string;
  /** Which character sprite is shown. The personal name is independent. */
  species: PetSpecies;

  level: number;
  /** XP accumulated inside the current level. */
  xp: number;
  coins: number;
  ownedItems: ShopItemId[];
  equippedItem: ShopItemId | null;

  /** 0..100 — food meter. */
  satiety: number;
  /** 0..100 — restored by sleeping. */
  energy: number;
  /** 0..100 — the pet can be sad, but never dies. */
  happiness: number;
  /** Treats collected from code and builds. */
  snacks: number;

  sleeping: boolean;
  mood: Mood;
  /** Transient mood (eating/loving/…) expires at this timestamp. */
  moodUntil: number;
  /** Temporary developer panel with manual meters. */
  adminMode: boolean;
  /** Freeze the sprite on the first frame of the current mood. */
  staticSprite: boolean;

  totalLines: number;
  totalChars: number;
  totalBuilds: number;
  totalFailures: number;
  petsGiven: number;
  treatsEaten: number;
  snacksEarned: number;
  naps: number;
  nightsCoded: number;
  linesSinceSnack: number;
  comebacks: number;
  lastNightDay: string;
  lastPetAt: number;

  createdAt: number;
  lastActivity: number;
  lastTick: number;
  lastActiveDay: string;
  streakDays: number;
  bestStreak: number;
  daysActive: number;

  achievements: AchievementId[];
}

export interface EngineSettings {
  decayEnabled: boolean;
  maxLinesPerChange: number;
}

export type ReactionKind =
  | 'buildSuccess'
  | 'buildFailure'
  | 'feed'
  | 'pet'
  | 'sleep'
  | 'wake'
  | 'levelUp'
  | 'achievement'
  | 'sad';

export interface PetEffects {
  changed: boolean;
  notable: boolean;
  woke?: boolean;
  slept?: boolean;
  ate?: boolean;
  noSnacks?: boolean;
  sleepBlocked?: boolean;
  snackEarned?: number;
  codeFragments?: number;
  levelUps?: number;
  coinsEarned?: number;
  newLevel?: number;
  achievements?: AchievementId[];
  reaction?: ReactionKind;
}

export type PetEvent =
  | { type: 'typing'; lines: number; chars: number }
  | { type: 'buildSuccess' }
  | { type: 'buildFailure' }
  | { type: 'feed' }
  | { type: 'pet' }
  | { type: 'sleep' }
  | { type: 'wake' };

export interface TxResult {
  state: PetState;
  effects: PetEffects;
}

export const MAX_SNACKS = 12;

export const DEFAULT_ACHIEVEMENTS: AchievementId[] = [];

export function createPetState(
  name = 'Моти',
  now = Date.now(),
  species: PetSpecies = 'mochi',
): PetState {
  return {
    version: STATE_VERSION,
    name,
    species,
    level: 1,
    xp: 0,
    coins: 0,
    ownedItems: [],
    equippedItem: null,
    satiety: 78,
    energy: 86,
    happiness: 74,
    snacks: 2,
    sleeping: false,
    mood: 'idle',
    moodUntil: 0,
    adminMode: false,
    staticSprite: false,
    totalLines: 0,
    totalChars: 0,
    totalBuilds: 0,
    totalFailures: 0,
    petsGiven: 0,
    treatsEaten: 0,
    snacksEarned: 0,
    naps: 0,
    nightsCoded: 0,
    linesSinceSnack: 0,
    comebacks: 0,
    lastNightDay: '',
    lastPetAt: 0,
    createdAt: now,
    lastActivity: now,
    lastTick: now,
    lastActiveDay: dayKey(now),
    streakDays: 1,
    bestStreak: 1,
    daysActive: 1,
    achievements: [...DEFAULT_ACHIEVEMENTS],
  };
}

export function clamp(value: number, min = 0, max = 100): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function emptyEffects(): PetEffects {
  return { changed: false, notable: false };
}

export function mergeEffects(...parts: Array<PetEffects | undefined>): PetEffects {
  const result = emptyEffects();
  for (const part of parts) {
    if (!part) {
      continue;
    }
    result.changed = result.changed || part.changed;
    result.notable = result.notable || part.notable;
    result.woke = result.woke || part.woke;
    result.slept = result.slept || part.slept;
    result.ate = result.ate || part.ate;
    result.noSnacks = result.noSnacks || part.noSnacks;
    result.sleepBlocked = result.sleepBlocked || part.sleepBlocked;
    if (part.snackEarned) {
      result.snackEarned = (result.snackEarned ?? 0) + part.snackEarned;
    }
    if (part.codeFragments) {
      result.codeFragments = Math.max(result.codeFragments ?? 0, part.codeFragments);
    }
    if (part.levelUps) {
      result.levelUps = (result.levelUps ?? 0) + part.levelUps;
    }
    if (part.coinsEarned) {
      result.coinsEarned = (result.coinsEarned ?? 0) + part.coinsEarned;
    }
    if (part.newLevel) {
      result.newLevel = Math.max(result.newLevel ?? 0, part.newLevel);
    }
    if (part.achievements?.length) {
      result.achievements = [...new Set([...(result.achievements ?? []), ...part.achievements])];
    }
    if (part.reaction) {
      result.reaction = part.reaction;
    }
  }
  return result;
}

export function dayKey(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function daysBetween(dayA: string, dayB: string): number {
  const a = new Date(`${dayA}T00:00:00`).getTime();
  const b = new Date(`${dayB}T00:00:00`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return 0;
  }
  return Math.round((b - a) / 86_400_000);
}
