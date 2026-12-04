import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advance, applyEvent } from '../core/engine';
import { normalizeState } from '../core/normalize';
import { addXp, displayMood, titleForLevel, xpForNextLevel } from '../core/progression';
import { buyShopItem, equipShopItem, MAX_COINS } from '../core/shop';
import { DEFAULT_SPECIES, isPetSpecies, PET_SPECIES, speciesInfo } from '../core/species';
import { createPetState, dayKey, type EngineSettings, type PetState } from '../core/types';

const settings: EngineSettings = {
  decayEnabled: true,
  maxLinesPerChange: 30,
};

const MINUTE = 60_000;
const DAY = 86_400_000;

function fresh(now = Date.now()): PetState {
  const state = createPetState('Тест', now);
  return { ...state, lastTick: now, lastActivity: now };
}

test('successful build feeds the pet, grants XP, snacks and an achievement', () => {
  const now = Date.now();
  const state = fresh(now);
  const result = applyEvent(state, { type: 'buildSuccess' }, settings, now);

  assert.equal(result.state.totalBuilds, 1);
  assert.ok(result.state.satiety > state.satiety);
  assert.equal(result.state.happiness, state.happiness);
  assert.equal(result.state.snacks, state.snacks + 2);
  assert.equal(result.effects.reaction, 'buildSuccess');
  assert.equal(result.effects.ate, true);
  assert.equal(result.state.mood, 'eating');
  assert.ok(result.state.achievements.includes('first-build'));
  assert.ok(result.state.xp > 0);
  assert.equal(result.state.coins, 0);
});

test('XP levels up the pet and grants coins and a bonus snack', () => {
  const now = Date.now();
  const state = { ...fresh(now), xp: xpForNextLevel(1) - 5, snacks: 0 };
  const result = applyEvent(state, { type: 'buildSuccess' }, settings, now);

  assert.equal(result.state.level, 2);
  assert.equal(result.effects.levelUps, 1);
  assert.equal(result.effects.coinsEarned, 10);
  assert.equal(result.state.coins, 10);
  assert.equal(state.coins, 0);
  assert.ok(result.state.snacks >= 3);
  assert.ok(result.state.achievements.includes('first-build'));
  assert.equal(titleForLevel(result.state.level), 'Малыш');
});

test('a level-up reports the coins that fit in a manually filled balance', () => {
  const now = Date.now();
  const state = { ...fresh(now), xp: xpForNextLevel(1) - 1, coins: MAX_COINS - 3 };
  const result = applyEvent(state, { type: 'buildSuccess' }, settings, now);
  assert.equal(result.state.coins, MAX_COINS);
  assert.equal(result.effects.coinsEarned, 3);
});

test('XP pays for each level crossed up to the level cap', () => {
  const state = { ...fresh(), level: 97, coins: 5 };
  assert.equal(addXp(state, xpForNextLevel(97) + xpForNextLevel(98) + xpForNextLevel(99)), 2);
  assert.equal(state.level, 99);
  assert.equal(state.coins, 25);
  assert.equal(addXp(state, 1_000), 0);
  assert.equal(state.coins, 25);
});

test('shop validates purchases and lets the pet equip owned items for free', () => {
  const state = normalizeState({ version: 1, level: 4 });
  assert.equal(buyShopItem(state, 'unknown'), 'unknown-item');
  assert.equal(buyShopItem(state, 'beanie'), 'insufficient-coins');
  assert.equal(equipShopItem(state, 'bow'), undefined);

  const purchase = buyShopItem(state, 'bow');
  assert.ok(typeof purchase !== 'string');
  assert.equal(state.coins, 30);
  assert.deepEqual(state.ownedItems, []);
  assert.equal(purchase.coins, 10);
  assert.deepEqual(purchase.ownedItems, ['bow']);
  assert.equal(purchase.equippedItem, 'bow');
  assert.equal(buyShopItem(purchase, 'bow'), 'already-owned');

  const unequipped = equipShopItem(purchase, null);
  assert.ok(unequipped);
  assert.equal(unequipped.equippedItem, null);
  assert.equal(equipShopItem(unequipped, 'bow')?.coins, 10);
});

test('old saves receive coins once and new saves restore balance and wardrobe', () => {
  const migrated = normalizeState({ version: 1, level: 3 });
  assert.equal(migrated.coins, 20);
  const purchase = buyShopItem(migrated, 'bow');
  assert.ok(typeof purchase !== 'string');
  const restored = normalizeState(JSON.parse(JSON.stringify(purchase)));
  assert.equal(restored.coins, 0);
  assert.deepEqual(restored.ownedItems, ['bow']);
  assert.equal(restored.equippedItem, 'bow');

  const repaired = normalizeState({
    ...restored, coins: -12, ownedItems: ['bow', 'bow', 'unknown'], equippedItem: 'beanie',
  });
  assert.equal(repaired.coins, 0);
  assert.deepEqual(repaired.ownedItems, ['bow']);
  assert.equal(repaired.equippedItem, null);
  assert.equal(normalizeState({ ...restored, level: 1, coins: 500 }).coins, 500);
});

test('upgrading a wardrobe refunds retired clothes once and keeps purchased headwear', () => {
  const saved = {
    version: 2,
    level: 20,
    coins: 25,
    ownedItems: ['bow', 'beanie', 'scarf', 'scarf', 'striped-shirt', 'puffer-vest', 'unknown'],
    equippedItem: 'bow',
    equippedClothing: 'striped-shirt',
  };
  const migrated = normalizeState(saved);
  assert.equal(migrated.coins, 175);
  assert.deepEqual(migrated.ownedItems, ['bow', 'beanie']);
  assert.equal(migrated.equippedItem, 'bow');
  assert.equal('equippedClothing' in migrated, false);
  assert.equal(normalizeState(JSON.parse(JSON.stringify(migrated))).coins, 175);
  assert.equal(normalizeState({ ...saved, coins: MAX_COINS - 10 }).coins, MAX_COINS);
  assert.equal(buyShopItem(migrated, 'scarf'), 'unknown-item');
});

test('failed build makes the pet sad but never kills it', () => {
  const now = Date.now();
  const state = { ...fresh(now), happiness: 4 };
  const result = applyEvent(state, { type: 'buildFailure' }, settings, now);

  assert.equal(result.state.happiness, 0);
  assert.equal(result.state.totalFailures, 1);
  assert.equal(displayMood(result.state, now), 'sad');
  assert.doesNotThrow(() => applyEvent(result.state, { type: 'buildFailure' }, settings, now + 1_000));
  assert.ok(result.state.happiness >= 0);
  assert.ok(result.state.energy >= 0);
});

test('typing does not wake a sleeping pet but still counts code', () => {
  const now = Date.now();
  const state = {
    ...fresh(now),
    sleeping: true,
    mood: 'sleeping' as const,
    energy: 60,
    lastActivity: now - 10 * MINUTE,
  };
  const result = applyEvent(state, { type: 'typing', lines: 3, chars: 120 }, settings, now);

  assert.equal(result.state.sleeping, true);
  assert.equal(result.effects.woke, undefined);
  assert.equal(result.effects.codeFragments, undefined);
  assert.equal(result.state.totalLines, 3);
  assert.equal(result.state.totalChars, 120);
  assert.ok(result.state.satiety > state.satiety);
  assert.ok(result.state.xp > 0);
});

test('typing enough code earns a snack', () => {
  const now = Date.now();
  const state = { ...fresh(now), linesSinceSnack: 24 };
  const result = applyEvent(state, { type: 'typing', lines: 12, chars: 0 }, settings, now);

  assert.equal(result.state.snacks, state.snacks + 1);
  assert.equal(result.effects.snackEarned, 1);
  assert.equal(result.effects.codeFragments, 3);
  assert.ok(result.state.linesSinceSnack < 32);
});

test('one character triggers one visual fragment without changing the saved mood', () => {
  const now = Date.now();
  const state = fresh(now);
  const typing = applyEvent(state, { type: 'typing', lines: 0, chars: 1 }, settings, now);
  assert.equal(typing.effects.codeFragments, 1);
  assert.equal(typing.state.mood, state.mood);
  assert.equal(applyEvent(state, { type: 'typing', lines: 0, chars: 0 }, settings, now).effects.codeFragments, undefined);
});

test('idle pet stays awake unless energy is low', () => {
  const now = Date.now();
  const state = {
    ...fresh(now - MINUTE),
    lastActivity: now - 60 * MINUTE,
    energy: 70,
    satiety: 60,
  };
  const result = advance(state, now, settings);

  assert.equal(result.state.sleeping, false);
  assert.equal(result.effects.slept, undefined);
  assert.ok(result.state.energy < 70);
});

test('sleeping pet stays asleep, restores energy but never fills the belly or mood', () => {
  const now = Date.now();
  const state = {
    ...fresh(now),
    sleeping: true,
    mood: 'sleeping' as const,
    energy: 20,
    happiness: 30,
    satiety: 50,
    lastActivity: now - 60 * MINUTE,
  };
  const result = advance(state, now + 30 * MINUTE, settings);

  assert.equal(result.state.sleeping, true);
  assert.ok(result.state.energy > 20);
  assert.ok(result.state.satiety < 50);
  assert.ok(result.state.happiness < 30);
});

test('manual sleep and wake update the pet and give a nap achievement', () => {
  const now = Date.now();
  const slept = applyEvent({ ...fresh(now), energy: 40 }, { type: 'sleep' }, settings, now);
  assert.equal(slept.state.sleeping, true);
  assert.equal(slept.state.naps, 1);
  assert.ok(slept.state.achievements.includes('first-nap'));

  const woke = applyEvent(slept.state, { type: 'wake' }, settings, now + 1_000);
  assert.equal(woke.state.sleeping, false);
  assert.equal(woke.effects.woke, true);
});

test('manual sleep is refused above 50 percent energy', () => {
  const now = Date.now();
  const blocked = applyEvent({ ...fresh(now), energy: 60 }, { type: 'sleep' }, settings, now);

  assert.equal(blocked.state.sleeping, false);
  assert.equal(blocked.state.naps, 0);
  assert.equal(blocked.effects.sleepBlocked, true);
});

test('a sleeping pet wakes by itself above 80 percent energy', () => {
  const now = Date.now();
  const sleeping = {
    ...fresh(now),
    sleeping: true,
    mood: 'sleeping' as const,
    energy: 60,
    lastActivity: now - 60 * MINUTE,
  };
  const result = advance(sleeping, now + 70 * MINUTE, settings);

  assert.equal(result.state.sleeping, false);
  assert.equal(result.effects.woke, true);
  assert.notEqual(result.state.mood, 'sleeping');
});

test('tired pet falls asleep when energy is below 30 percent', () => {
  const now = Date.now();
  const state = {
    ...fresh(now - 2 * MINUTE),
    energy: 20,
    satiety: 80,
    sleeping: false,
    lastActivity: now - 2 * MINUTE,
  };

  const result = advance(state, now, settings);

  assert.equal(result.state.sleeping, true);
  assert.equal(result.effects.slept, true);
  assert.equal(result.state.mood, 'sleeping');
});

test('tired pet does not re-sleep immediately after manual wake', () => {
  const now = Date.now();
  const sleeping = {
    ...fresh(now - 10 * MINUTE),
    energy: 20,
    satiety: 80,
    sleeping: true,
    mood: 'sleeping' as const,
    lastActivity: now - 10 * MINUTE,
  };

  const woke = applyEvent(sleeping, { type: 'wake' }, settings, now);
  assert.equal(woke.state.sleeping, false);

  const soon = advance(woke.state, now + 30_000, settings);
  assert.equal(soon.state.sleeping, false);

  const later = advance(woke.state, now + 2 * MINUTE, settings);
  assert.equal(later.state.sleeping, true);
});

test('feeding consumes one snack and does nothing when the bowl is empty', () => {
  const now = Date.now();
  const fed = applyEvent({ ...fresh(now), snacks: 1 }, { type: 'feed' }, settings, now);
  assert.equal(fed.state.snacks, 0);
  assert.equal(fed.state.treatsEaten, 1);
  assert.equal(fed.effects.ate, true);

  const empty = applyEvent({ ...fresh(now), snacks: 0 }, { type: 'feed' }, settings, now);
  assert.equal(empty.state.snacks, 0);
  assert.equal(empty.effects.noSnacks, true);
  assert.equal(empty.state.treatsEaten, 0);
});

test('petting gives XP once, rapid petting still makes the pet happy but cannot farm XP', () => {
  const now = Date.now();
  const first = applyEvent(fresh(now), { type: 'pet' }, settings, now);
  assert.equal(first.state.xp, 2);
  assert.equal(first.state.mood, 'loving');

  const rapid = applyEvent(first.state, { type: 'pet' }, settings, now + 1_000);
  assert.equal(rapid.state.xp, first.state.xp);
  assert.ok(rapid.state.happiness >= first.state.happiness);
});

test('only petting raises happiness; feeding and builds do not', () => {
  const now = Date.now();
  const base = fresh(now);

  const fed = applyEvent(base, { type: 'feed' }, settings, now);
  assert.equal(fed.state.happiness, base.happiness);

  const built = applyEvent(base, { type: 'buildSuccess' }, settings, now);
  assert.equal(built.state.happiness, base.happiness);

  const petted = applyEvent(base, { type: 'pet' }, settings, now);
  assert.ok(petted.state.happiness > base.happiness);
});

test('higher levels burn satiety faster', () => {
  const now = Date.now();
  const low = { ...fresh(now), level: 1, energy: 90 };
  const high = { ...fresh(now), level: 10, energy: 90 };

  const lowResult = advance(low, now + 60 * MINUTE, settings);
  const highResult = advance(high, now + 60 * MINUTE, settings);

  assert.ok(low.satiety - lowResult.state.satiety > 4.9);
  assert.ok(high.satiety - highResult.state.satiety > 9);
  assert.ok(highResult.state.satiety < lowResult.state.satiety);
});

test('decay is clamped and can never produce negative meters', () => {
  const now = Date.now();
  const state = {
    ...fresh(now),
    satiety: 1,
    energy: 1,
    happiness: 0,
    lastActivity: now - 5 * MINUTE,
  };
  const result = advance(state, now + 12 * 60 * MINUTE, settings);

  assert.ok(result.state.satiety >= 0);
  assert.ok(result.state.energy >= 0);
  assert.ok(result.state.happiness >= 0);
  assert.ok(result.state.satiety <= 100);
  assert.ok(result.state.energy <= 100);
  assert.ok(result.state.happiness <= 100);
});

test('streak grows on consecutive days and comebacks unlock after a gap', () => {
  const day1 = new Date(2026, 0, 1, 12, 0, 0).getTime();
  const state = fresh(day1);
  const day2 = day1 + DAY;
  const next = applyEvent(state, { type: 'typing', lines: 1, chars: 10 }, settings, day2);
  assert.equal(next.state.streakDays, 2);
  assert.equal(next.state.bestStreak, 2);

  const muchLater = day1 + 5 * DAY;
  const comeback = applyEvent(next.state, { type: 'typing', lines: 1, chars: 10 }, settings, muchLater);
  assert.equal(comeback.state.streakDays, 1);
  assert.equal(comeback.state.comebacks, 1);
  assert.ok(comeback.state.achievements.includes('comeback'));
});

test('dayKey is local and stable', () => {
  const timestamp = new Date(2026, 10, 30, 23, 59).getTime();
  assert.equal(dayKey(timestamp), '2026-11-30');
});

test('normalizeState repairs corrupt saves and enforces limits', () => {
  const now = Date.now();
  const raw = {
    name: '   ',
    level: 1_000,
    satiety: 999,
    energy: -50,
    happiness: Number.NaN,
    snacks: 500,
    xp: -10,
    totalLines: -5,
    achievements: ['first-build', 'not-a-real-achievement'],
    mood: 'dancing',
    sleeping: 'yes',
    lastTick: now + 999_999,
  };
  const state = normalizeState(raw, now, 'Резерв');

  assert.equal(state.name, 'Резерв');
  assert.equal(state.level, 99);
  assert.equal(state.satiety, 100);
  assert.equal(state.energy, 0);
  assert.equal(state.happiness, 74);
  assert.equal(state.snacks, 12);
  assert.equal(state.xp, 0);
  assert.equal(state.totalLines, 0);
  assert.equal(state.sleeping, false);
  assert.equal(state.mood, 'idle');
  assert.equal(state.species, 'mochi');
  assert.ok(state.lastTick <= now);
  assert.ok(state.achievements.includes('first-build'));
  assert.ok(state.achievements.includes('level-5'));
  assert.ok(!state.achievements.includes('not-a-real-achievement' as never));
});

test('normalizeState creates a pet from an empty save', () => {
  const state = normalizeState(undefined, 123, 'Моти');
  assert.equal(state.name, 'Моти');
  assert.equal(state.level, 1);
  assert.equal(state.species, DEFAULT_SPECIES);
  assert.ok(state.satiety > 0);
  assert.ok(state.energy > 0);
  assert.ok(state.happiness > 0);
});

test('new pets start as the mochi character', () => {
  const state = createPetState('Тест', 1);
  assert.equal(state.species, 'mochi');
  assert.equal(DEFAULT_SPECIES, 'mochi');
});

test('createPetState accepts a species without changing the personal name', () => {
  const state = createPetState('Пингви', 1, 'penguin');
  assert.equal(state.species, 'penguin');
  assert.equal(state.name, 'Пингви');
  assert.equal(speciesInfo('penguin').name, 'Пингвинчик');
});

test('normalizeState keeps valid species and migrates old saves to mochi', () => {
  const now = Date.now();
  const penguin = normalizeState({ name: 'Пингви', species: 'penguin' }, now);
  assert.equal(penguin.species, 'penguin');
  assert.equal(penguin.name, 'Пингви');

  const oldSave = normalizeState({ name: 'Моти', level: 3 }, now);
  assert.equal(oldSave.species, 'mochi');

  const broken = normalizeState({ species: 'dragon' }, now);
  assert.equal(broken.species, 'mochi');
});

test('temporary view flags are normalized and migrate from old saves', () => {
  const now = Date.now();
  const fresh = createPetState('Тест', now);
  assert.equal(fresh.adminMode, false);
  assert.equal(fresh.staticSprite, false);

  const enabled = normalizeState({ adminMode: true, staticSprite: true }, now);
  assert.equal(enabled.adminMode, true);
  assert.equal(enabled.staticSprite, true);

  const oldSave = normalizeState({ name: 'Моти', level: 2 }, now);
  assert.equal(oldSave.adminMode, false);
  assert.equal(oldSave.staticSprite, false);

  const broken = normalizeState({ adminMode: 'yes', staticSprite: 1 }, now);
  assert.equal(broken.adminMode, false);
  assert.equal(broken.staticSprite, false);
});

test('species metadata covers every supported character', () => {
  assert.deepEqual(
    PET_SPECIES.map((entry) => entry.id),
    ['mochi', 'penguin'],
  );
  assert.equal(isPetSpecies('penguin'), true);
  assert.equal(isPetSpecies('dragon'), false);
  assert.equal(PET_SPECIES[1].sprite, 'penguin-sprite.svg');
});

test('displayMood prioritises sleeping, transient moods and sadness', () => {
  const now = Date.now();
  const base = { ...fresh(now), happiness: 90, satiety: 90 };
  assert.equal(displayMood(base, now), 'happy');

  const sad = { ...base, happiness: 10 };
  assert.equal(displayMood(sad, now), 'sad');

  const sleeping = { ...base, sleeping: true };
  assert.equal(displayMood(sleeping, now), 'sleeping');

  const eating = { ...base, mood: 'eating' as const, moodUntil: now + 5_000 };
  assert.equal(displayMood(eating, now), 'eating');
});

test('events do not mutate the previous state object', () => {
  const now = Date.now();
  const state = fresh(now);
  const snapshot = JSON.stringify(state);
  applyEvent(state, { type: 'buildSuccess' }, settings, now);
  assert.equal(JSON.stringify(state), snapshot);
});

test('level thresholds grow with level', () => {
  assert.ok(xpForNextLevel(2) > xpForNextLevel(1));
  assert.ok(xpForNextLevel(10) > xpForNextLevel(9));
  assert.equal(titleForLevel(10), 'Сеньор');
});
