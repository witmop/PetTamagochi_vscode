import * as vscode from 'vscode';
import { refreshAchievements } from './core/achievements';
import { advance, applyEvent } from './core/engine';
import { displayMood, titleForLevel, xpForNextLevel } from './core/progression';
import { buyShopItem, equipShopItem, MAX_COINS, type ShopItemId } from './core/shop';
import { isPetSpecies, speciesInfo } from './core/species';
import {
  createPetState,
  MAX_LEVEL,
  MAX_SNACKS,
  type EngineSettings,
  type Mood,
  type PetEffects,
  type PetEvent,
  type PetSpecies,
  type PetState,
} from './core/types';
import type { PetStore } from './petStore';
import type { PetSettings } from './petSettings';

export interface PetSnapshot {
  state: PetState;
  displayMood: Mood;
  title: string;
  xpToNext: number;
  xpPercent: number;
  ageDays: number;
  maxSnacks: number;
  serverNow: number;
  /** True for a short moment after code is typed, used to freeze the sprite. */
  typingActive: boolean;
  settings: {
    decayEnabled: boolean;
    reducedMotion: PetSettings['reducedMotion'];
  };
}

export interface PetUpdate {
  snapshot: PetSnapshot;
  effects: PetEffects;
  codePreview?: readonly string[];
}

export class PetController implements vscode.Disposable {
  private state: PetState;
  private readonly emitter = new vscode.EventEmitter<PetUpdate>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private typingTimer: ReturnType<typeof setTimeout> | undefined;
  private typingActive = false;
  private dirty = false;
  private disposed = false;

  readonly onDidUpdate = this.emitter.event;

  constructor(
    private readonly store: PetStore,
    private readonly settingsProvider: () => PetSettings,
    private readonly log: (message: string) => void = () => undefined,
  ) {
    const settings = settingsProvider();
    this.state = store.load(Date.now(), settings.startingName);
  }

  get pet(): PetState {
    return this.state;
  }

  getSnapshot(now = Date.now()): PetSnapshot {
    const settings = this.settingsProvider();
    const mood = displayMood(this.state, now);
    return {
      state: this.state,
      displayMood: mood,
      title: titleForLevel(this.state.level),
      xpToNext: xpForNextLevel(this.state.level),
      xpPercent: Math.min(100, (this.state.xp / xpForNextLevel(this.state.level)) * 100),
      ageDays: Math.max(0, Math.floor((now - this.state.createdAt) / 86_400_000)),
      maxSnacks: MAX_SNACKS,
      serverNow: now,
      typingActive: this.typingActive,
      settings: {
        decayEnabled: settings.decayEnabled,
        reducedMotion: settings.reducedMotion,
      },
    };
  }

  dispatch(event: PetEvent, now = Date.now(), codePreview?: readonly string[]): PetEffects {
    if (event.type === 'typing') {
      this.typingActive = true;
      if (this.typingTimer) {
        clearTimeout(this.typingTimer);
      }
      this.typingTimer = setTimeout(() => {
        this.typingTimer = undefined;
        this.typingActive = false;
        this.refresh();
      }, 1_200);
    }
    const result = applyEvent(this.state, event, this.engineSettings(), now);
    const preview = result.effects.codeFragments ? codePreview?.slice(0, result.effects.codeFragments) : undefined;
    this.commit(result.state, result.effects, preview);
    return result.effects;
  }

  tick(now = Date.now()): void {
    if (this.disposed) {
      return;
    }
    const result = advance(this.state, now, this.engineSettings());
    if (result.effects.changed) {
      this.commit(result.state, result.effects);
    } else {
      this.state = result.state;
    }
  }

  refresh(): void {
    this.emitter.fire({ snapshot: this.getSnapshot(), effects: { changed: false, notable: false } });
  }

  rename(name: string): boolean {
    const clean = name.trim().slice(0, 20);
    if (clean.length === 0 || clean === this.state.name) {
      return false;
    }
    this.state = { ...this.state, name: clean };
    this.dirty = true;
    this.scheduleSave();
    this.refresh();
    return true;
  }

  changeSpecies(species: PetSpecies): boolean {
    if (!isPetSpecies(species) || species === this.state.species) {
      return false;
    }
    this.state = { ...this.state, species };
    this.dirty = true;
    this.scheduleSave();
    this.refresh();
    this.log(`Персонаж изменён: ${speciesInfo(species).name}.`);
    return true;
  }

  toggleAdmin(): boolean {
    this.state = { ...this.state, adminMode: !this.state.adminMode };
    this.dirty = true;
    this.scheduleSave();
    this.refresh();
    return this.state.adminMode;
  }

  setAdminProgress(edit: { level?: unknown; coins?: unknown }): boolean {
    if (!this.state.adminMode) {
      return false;
    }
    const { level = this.state.level, coins = this.state.coins } = edit;
    if (
      typeof level !== 'number' || !Number.isInteger(level) || level < 1 || level > MAX_LEVEL ||
      typeof coins !== 'number' || !Number.isInteger(coins) || coins < 0 || coins > MAX_COINS
    ) {
      return false;
    }
    if (level === this.state.level && coins === this.state.coins) {
      return true;
    }

    const next = { ...this.state, level, coins };
    if (level !== this.state.level) {
      const maxXp = xpForNextLevel(level) - (level < MAX_LEVEL ? 1 : 0);
      next.xp = Math.min(next.xp, maxXp);
      next.achievements = [...next.achievements];
      refreshAchievements(next);
    }
    this.commit(next, { changed: true, notable: false });
    void this.flush();
    return true;
  }

  buyItem(id: ShopItemId): 'purchased' | 'unknown-item' | 'already-owned' | 'insufficient-coins' {
    const result = buyShopItem(this.state, id);
    if (typeof result === 'string') {
      return result;
    }
    this.commit(result, { changed: true, notable: false });
    void this.flush();
    return 'purchased';
  }

  equipItem(id: ShopItemId | null): void {
    const result = equipShopItem(this.state, id);
    if (result) {
      this.commit(result, { changed: true, notable: false });
      void this.flush();
    }
  }

  toggleStaticSprite(): boolean {
    this.state = { ...this.state, staticSprite: !this.state.staticSprite };
    this.dirty = true;
    this.scheduleSave();
    this.refresh();
    return this.state.staticSprite;
  }

  setMeter(meter: 'satiety' | 'energy' | 'happiness', value: number): boolean {
    if (meter !== 'satiety' && meter !== 'energy' && meter !== 'happiness') {
      return false;
    }
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      return false;
    }
    const clamped = Math.max(0, Math.min(100, numeric));
    if (this.state[meter] === clamped) {
      return false;
    }
    this.state = { ...this.state, [meter]: clamped };
    this.dirty = true;
    this.scheduleSave();
    this.refresh();
    return true;
  }

  setSleep(sleeping: boolean): boolean {
    const next = Boolean(sleeping);
    if (this.state.sleeping === next) {
      return false;
    }
    this.state = {
      ...this.state,
      sleeping: next,
      mood: next ? 'sleeping' : 'idle',
      moodUntil: 0,
      lastActivity: Date.now(),
    };
    this.dirty = true;
    this.scheduleSave();
    this.refresh();
    return true;
  }

  setMood(mood: Mood): boolean {
    const moods: Mood[] = ['idle', 'happy', 'eating', 'sleeping', 'sad', 'loving'];
    if (!moods.includes(mood)) {
      return false;
    }
    this.state = {
      ...this.state,
      sleeping: mood === 'sleeping',
      mood,
      moodUntil: mood === 'sleeping' ? 0 : Date.now() + 10_000,
      lastActivity: Date.now(),
    };
    this.dirty = true;
    this.scheduleSave();
    this.refresh();
    return true;
  }

  async reset(): Promise<void> {
    const settings = this.settingsProvider();
    // Keep the chosen character and temporary view modes; only progress is reset.
    this.state = {
      ...createPetState(settings.startingName, Date.now(), this.state.species),
      adminMode: this.state.adminMode,
      staticSprite: this.state.staticSprite,
    };
    this.dirty = true;
    await this.flush();
    this.refresh();
  }

  async flush(): Promise<void> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = undefined;
    }
    if (!this.dirty) {
      return;
    }
    this.dirty = false;
    try {
      await this.store.save(this.state);
    } catch (error) {
      this.dirty = true;
      this.log(`Не удалось сохранить питомца: ${String(error)}`);
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = undefined;
    }
    if (this.typingTimer) {
      clearTimeout(this.typingTimer);
      this.typingTimer = undefined;
    }
    void this.store.save(this.state);
    this.emitter.dispose();
  }

  private engineSettings(): EngineSettings {
    const settings = this.settingsProvider();
    return {
      decayEnabled: settings.decayEnabled,
      maxLinesPerChange: settings.maxLinesPerChange,
    };
  }

  private commit(state: PetState, effects: PetEffects, codePreview?: readonly string[]): void {
    this.state = state;
    this.dirty = true;
    this.scheduleSave();
    if (effects.changed || effects.notable) {
      this.emitter.fire({ snapshot: this.getSnapshot(), effects, codePreview });
    }
  }

  private scheduleSave(): void {
    if (this.saveTimer) {
      return;
    }
    this.saveTimer = setTimeout(() => {
      this.saveTimer = undefined;
      void this.flush();
    }, 4_000);
  }
}
