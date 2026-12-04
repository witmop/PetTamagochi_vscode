import { MAX_LEVEL, type PetState, type Mood } from './types';
import { COINS_PER_LEVEL, MAX_COINS } from './shop';

export const LEVEL_TITLES: Array<{ min: number; title: string }> = [
  { min: 25, title: 'Легенда' },
  { min: 15, title: 'Архимаг кода' },
  { min: 10, title: 'Сеньор' },
  { min: 7, title: 'Мидл' },
  { min: 4, title: 'Джуниор' },
  { min: 1, title: 'Малыш' },
];

export function titleForLevel(level: number): string {
  return LEVEL_TITLES.find((entry) => level >= entry.min)?.title ?? 'Малыш';
}

/** XP required to move from `level` to `level + 1`. */
export function xpForNextLevel(level: number): number {
  return Math.round(60 * Math.pow(Math.max(1, level), 1.15));
}

export function addXp(state: PetState, amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) {
    return 0;
  }
  let levelUps = 0;
  state.xp += amount;
  // The cap prevents an absurd paste from producing hundreds of levels.
  while (state.xp >= xpForNextLevel(state.level) && state.level < MAX_LEVEL) {
    state.xp -= xpForNextLevel(state.level);
    state.level += 1;
    levelUps += 1;
  }
  if (state.level >= MAX_LEVEL) {
    state.xp = Math.min(state.xp, xpForNextLevel(MAX_LEVEL));
  }
  state.coins = Math.min(MAX_COINS, state.coins + levelUps * COINS_PER_LEVEL);
  return levelUps;
}

export function xpPercent(state: PetState): number {
  return Math.min(100, (state.xp / xpForNextLevel(state.level)) * 100);
}

/** The mood used by the sprite. Transient moods win over the baseline. */
export function displayMood(state: PetState, now = Date.now()): Mood {
  if (state.sleeping) {
    return 'sleeping';
  }
  if (state.moodUntil > now && (state.mood === 'eating' || state.mood === 'loving' || state.mood === 'sad')) {
    return state.mood;
  }
  if (state.happiness < 30 || state.satiety < 18) {
    return 'sad';
  }
  if (state.happiness >= 78 && state.satiety >= 45) {
    return 'happy';
  }
  return 'idle';
}

export function moodLabel(mood: Mood): string {
  switch (mood) {
    case 'happy':
      return 'счастлив';
    case 'eating':
      return 'ням-ням';
    case 'sleeping':
      return 'спит';
    case 'sad':
      return 'грустит';
    case 'loving':
      return 'мурчит';
    default:
      return 'в порядке';
  }
}
