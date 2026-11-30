import * as vscode from 'vscode';
import { advance, applyEvent } from './core/engine';
import { displayMood, titleForLevel, xpForNextLevel } from './core/progression';
import { isPetSpecies, speciesInfo } from './core/species';
import {
  createPetState,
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
  settings: {
    idleSleepMinutes: number;
    decayEnabled: boolean;
    reducedMotion: PetSettings['reducedMotion'];
  };
}

export interface PetUpdate {
  snapshot: PetSnapshot;
  effects: PetEffects;
}

export class PetController implements vscode.Disposable {
  private state: PetState;
  private readonly emitter = new vscode.EventEmitter<PetUpdate>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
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
      settings: {
        idleSleepMinutes: settings.idleSleepMinutes,
        decayEnabled: settings.decayEnabled,
        reducedMotion: settings.reducedMotion,
      },
    };
  }

  dispatch(event: PetEvent, now = Date.now()): PetEffects {
    const result = applyEvent(this.state, event, this.engineSettings(), now);
    this.commit(result.state, result.effects);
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

  async reset(): Promise<void> {
    const settings = this.settingsProvider();
    // Keep the chosen character; only the progress is reset.
    this.state = createPetState(settings.startingName, Date.now(), this.state.species);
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
    void this.store.save(this.state);
    this.emitter.dispose();
  }

  private engineSettings(): EngineSettings {
    const settings = this.settingsProvider();
    return {
      idleSleepMinutes: settings.idleSleepMinutes,
      decayEnabled: settings.decayEnabled,
      maxLinesPerChange: settings.maxLinesPerChange,
    };
  }

  private commit(state: PetState, effects: PetEffects): void {
    this.state = state;
    this.dirty = true;
    this.scheduleSave();
    if (effects.changed || effects.notable) {
      this.emitter.fire({ snapshot: this.getSnapshot(), effects });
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
