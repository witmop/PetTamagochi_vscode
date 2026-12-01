import { refreshAchievements } from './achievements';
import { addXp, displayMood } from './progression';
import {
  clamp,
  dayKey,
  daysBetween,
  emptyEffects,
  MAX_SNACKS,
  mergeEffects,
  round1,
  type EngineSettings,
  type PetEffects,
  type PetEvent,
  type PetState,
  type TxResult,
} from './types';

const MINUTE = 60_000;
/** Do not simulate more than 12 hours of absence in one go. */
const MAX_OFFLINE_MS = 12 * 60 * MINUTE;

function clone(state: PetState): PetState {
  return { ...state, achievements: [...state.achievements] };
}

function setMood(state: PetState, mood: PetState['mood'], until: number): void {
  state.mood = mood;
  state.moodUntil = until;
}

function wake(state: PetState, effects: PetEffects): void {
  if (!state.sleeping) {
    return;
  }
  state.sleeping = false;
  state.mood = 'idle';
  state.moodUntil = 0;
  effects.woke = true;
  effects.notable = true;
}

function registerActivity(state: PetState, now: number): void {
  const today = dayKey(now);
  state.lastActivity = now;

  if (state.lastActiveDay !== today) {
    const gap = state.lastActiveDay.length > 0 ? daysBetween(state.lastActiveDay, today) : 1;
    if (gap === 1) {
      state.streakDays += 1;
    } else {
      if (gap > 1 && state.daysActive > 0) {
        state.comebacks += 1;
      }
      state.streakDays = 1;
    }
    state.bestStreak = Math.max(state.bestStreak, state.streakDays);
    state.daysActive += 1;
    state.lastActiveDay = today;
  }

  const hour = new Date(now).getHours();
  if (hour >= 0 && hour < 5 && state.lastNightDay !== today) {
    state.lastNightDay = today;
    state.nightsCoded += 1;
  }
}

function applyXp(state: PetState, amount: number, effects: PetEffects): void {
  const levels = addXp(state, amount);
  if (levels <= 0) {
    return;
  }
  state.happiness = clamp(state.happiness + levels * 8);
  state.snacks = Math.min(MAX_SNACKS, state.snacks + levels);
  state.snacksEarned += levels;
  effects.levelUps = (effects.levelUps ?? 0) + levels;
  effects.newLevel = Math.max(effects.newLevel ?? 0, state.level);
  effects.notable = true;
}

function eat(state: PetState, now: number, effects: PetEffects, snackGain = 0): void {
  state.snacks = Math.min(MAX_SNACKS, state.snacks + snackGain);
  state.snacksEarned += snackGain;
  effects.ate = true;
  effects.notable = true;
  setMood(state, 'eating', now + 4_000);
}

function decayAwake(state: PetState, minutes: number): void {
  state.satiety -= minutes / 12;
  state.energy -= minutes / 10;
  state.happiness -= minutes / 30;
  if (state.satiety < 25) {
    state.happiness -= minutes / 20;
  }
  if (state.satiety <= 0) {
    state.happiness -= minutes / 20;
  }
}

function decaySleeping(state: PetState, minutes: number): void {
  state.satiety -= minutes / 30;
  state.energy += minutes / 3;
  if (state.happiness < 70) {
    state.happiness += minutes / 60;
  }
}

function clampAll(state: PetState): void {
  state.satiety = round1(clamp(state.satiety));
  state.energy = round1(clamp(state.energy));
  state.happiness = round1(clamp(state.happiness));
  state.snacks = Math.round(clamp(state.snacks, 0, MAX_SNACKS));
  state.xp = Math.max(0, state.xp);
  state.linesSinceSnack = Math.max(0, state.linesSinceSnack);
  state.bestStreak = Math.max(state.bestStreak, state.streakDays);
}

function finish(state: PetState, effects: PetEffects, now: number): TxResult {
  clampAll(state);
  if (effects.slept && effects.woke && !state.sleeping) {
    effects.slept = undefined;
  }
  if (state.sleeping) {
    state.mood = 'sleeping';
    state.moodUntil = 0;
  } else if (state.mood === 'sleeping') {
    state.mood = 'idle';
  }
  if (state.moodUntil > 0 && state.moodUntil <= now) {
    state.mood = 'idle';
    state.moodUntil = 0;
  }

  const unlocked = refreshAchievements(state);
  if (unlocked.length > 0) {
    effects.achievements = [...new Set([...(effects.achievements ?? []), ...unlocked])];
    effects.notable = true;
    if (!effects.reaction && !effects.levelUps) {
      effects.reaction = 'achievement';
    }
  }
  effects.changed = effects.changed || effects.notable;
  return { state, effects };
}

/**
 * Applies time passing: hunger, energy, mood, and falling asleep after a
 * configurable period of inactivity. The pet never dies — meters bottom out
 * at zero and happiness can recover after a good nap.
 */
export function advance(state: PetState, now: number, settings: EngineSettings): TxResult {
  const effects = emptyEffects();
  const next = clone(state);
  const effectiveFrom = Math.max(0, Math.min(next.lastTick, now));
  const from = Math.max(effectiveFrom, now - MAX_OFFLINE_MS);
  const elapsed = Math.max(0, now - from);
  const idleThreshold = Math.max(1, settings.idleSleepMinutes) * MINUTE;
  const idleSleepAt = next.lastActivity + idleThreshold;
  // Tired pets can doze off once they have been inactive for at least a minute.
  // The grace period prevents an immediate re-sleep right after a manual wake.
  const tiredGraceMs = MINUTE;
  const tiredGraceAt = next.lastActivity + tiredGraceMs;
  const tiredNow = !next.sleeping && next.energy < 50;
  const tiredCrossAt =
    !next.sleeping && !tiredNow && next.energy >= 50 && settings.decayEnabled
      ? from + Math.max(0, (next.energy - 50) * 10) * MINUTE
      : Number.POSITIVE_INFINITY;
  const tiredCandidateAt = tiredNow ? from : tiredCrossAt;
  const tiredSleepAt =
    tiredCandidateAt <= now ? Math.max(tiredCandidateAt, tiredGraceAt) : Number.POSITIVE_INFINITY;
  const effectiveTiredSleepAt = tiredSleepAt <= now ? tiredSleepAt : Number.POSITIVE_INFINITY;
  const sleepAt = Math.min(idleSleepAt, effectiveTiredSleepAt);

  let awakeMs = 0;
  let sleepingMs = 0;
  if (next.sleeping) {
    sleepingMs = elapsed;
  } else if (sleepAt <= from) {
    sleepingMs = elapsed;
  } else if (sleepAt >= now) {
    awakeMs = elapsed;
  } else {
    awakeMs = Math.max(0, sleepAt - from);
    sleepingMs = Math.max(0, now - sleepAt);
  }

  if (settings.decayEnabled && elapsed > 0) {
    if (awakeMs > 0) {
      decayAwake(next, awakeMs / MINUTE);
    }
    if (sleepingMs > 0) {
      decaySleeping(next, sleepingMs / MINUTE);
    }
    effects.changed = true;
  }

  const shouldSleep = !state.sleeping && sleepAt <= now;
  if (shouldSleep) {
    next.sleeping = true;
    next.mood = 'sleeping';
    next.moodUntil = 0;
    effects.slept = true;
    effects.notable = true;
    effects.changed = true;
  }

  if (next.moodUntil > 0 && next.moodUntil <= now) {
    next.mood = next.sleeping ? 'sleeping' : 'idle';
    next.moodUntil = 0;
    effects.changed = true;
  }

  next.lastTick = now;
  return finish(next, effects, now);
}

/** Applies one game event after advancing the simulation to `now`. */
export function applyEvent(state: PetState, event: PetEvent, settings: EngineSettings, now: number): TxResult {
  const base = advance(state, now, settings);
  const next = clone(base.state);
  const effects = mergeEffects(base.effects);
  const eventEffects = emptyEffects();

  switch (event.type) {
    case 'typing': {
      const lines = Math.max(0, Math.min(Math.floor(event.lines), settings.maxLinesPerChange));
      const chars = Math.max(0, Math.min(Math.floor(event.chars), 4_000));
      if (lines === 0 && chars === 0) {
        break;
      }
      wake(next, eventEffects);
      registerActivity(next, now);
      const equivalentLines = lines + chars / 35;
      next.satiety += Math.min(20, equivalentLines * 0.55);
      next.happiness += Math.min(4, equivalentLines * 0.12);
      next.totalLines += lines;
      next.totalChars += chars;
      applyXp(next, equivalentLines * 2, eventEffects);

      next.linesSinceSnack += equivalentLines;
      while (next.linesSinceSnack >= 32 && next.snacks < MAX_SNACKS) {
        next.linesSinceSnack -= 32;
        next.snacks += 1;
        next.snacksEarned += 1;
        eventEffects.snackEarned = (eventEffects.snackEarned ?? 0) + 1;
        eventEffects.notable = true;
      }
      if (next.snacks >= MAX_SNACKS) {
        next.linesSinceSnack = Math.min(next.linesSinceSnack, 32);
      }
      eventEffects.changed = true;
      break;
    }

    case 'buildSuccess': {
      wake(next, eventEffects);
      registerActivity(next, now);
      next.totalBuilds += 1;
      next.satiety += 20;
      next.happiness += 12;
      applyXp(next, 30, eventEffects);
      eat(next, now, eventEffects, 2);
      eventEffects.reaction = 'buildSuccess';
      eventEffects.changed = true;
      break;
    }

    case 'buildFailure': {
      // The pet is sad about the error, but it never dies and always recovers.
      wake(next, eventEffects);
      registerActivity(next, now);
      next.totalFailures += 1;
      next.happiness -= 9;
      next.satiety -= 1.5;
      applyXp(next, 4, eventEffects);
      setMood(next, 'sad', now + 9_000);
      eventEffects.reaction = 'buildFailure';
      eventEffects.notable = true;
      eventEffects.changed = true;
      break;
    }

    case 'feed': {
      if (next.snacks <= 0) {
        eventEffects.noSnacks = true;
        eventEffects.notable = true;
        break;
      }
      wake(next, eventEffects);
      registerActivity(next, now);
      next.snacks -= 1;
      next.treatsEaten += 1;
      next.satiety += 20;
      next.happiness += 10;
      applyXp(next, 5, eventEffects);
      eat(next, now, eventEffects);
      eventEffects.reaction = 'feed';
      eventEffects.changed = true;
      break;
    }

    case 'pet': {
      wake(next, eventEffects);
      registerActivity(next, now);
      next.petsGiven += 1;
      const rapidPet = now - next.lastPetAt < 15_000;
      // Petting is always nice, but only the first pet every 15 seconds gives
      // XP. This keeps clicking the cat from becoming an XP farm.
      next.happiness += rapidPet ? 2 : next.happiness < 35 ? 10 : 7;
      if (!rapidPet) {
        applyXp(next, 2, eventEffects);
      }
      next.lastPetAt = now;
      setMood(next, 'loving', now + 3_500);
      eventEffects.reaction = 'pet';
      eventEffects.notable = true;
      eventEffects.changed = true;
      break;
    }

    case 'sleep': {
      if (!next.sleeping) {
        next.sleeping = true;
        next.mood = 'sleeping';
        next.moodUntil = 0;
        next.naps += 1;
        next.lastActivity = now;
        eventEffects.slept = true;
        eventEffects.reaction = 'sleep';
        eventEffects.notable = true;
        eventEffects.changed = true;
      }
      break;
    }

    case 'wake': {
      if (next.sleeping) {
        next.sleeping = false;
        next.mood = 'idle';
        next.moodUntil = 0;
        next.lastActivity = now;
        eventEffects.woke = true;
        eventEffects.reaction = 'wake';
        eventEffects.notable = true;
        eventEffects.changed = true;
      }
      break;
    }
  }

  const merged = mergeEffects(effects, eventEffects);
  if (eventEffects.reaction && !merged.reaction) {
    merged.reaction = eventEffects.reaction;
  }
  return finish(next, merged, now);
}

/** Convenience helper used by the status bar and tests. */
export function currentMood(state: PetState, now = Date.now()): PetState['mood'] {
  return displayMood(state, now);
}
