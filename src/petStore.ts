import type * as vscode from 'vscode';
import { normalizeState } from './core/normalize';
import type { PetState } from './core/types';

export const STATE_KEY = 'petTamagochi.state.v1';

/**
 * The save lives in `globalState`, so the same pet follows the user across
 * workspaces and can be synced by VS Code Settings Sync.
 */
export class PetStore {
  constructor(private readonly memento: vscode.Memento) {}

  load(now: number, fallbackName: string): PetState {
    try {
      return normalizeState(this.memento.get<unknown>(STATE_KEY), now, fallbackName);
    } catch {
      return normalizeState(undefined, now, fallbackName);
    }
  }

  save(state: PetState): Thenable<void> {
    return this.memento.update(STATE_KEY, state);
  }

  clear(): Thenable<void> {
    return this.memento.update(STATE_KEY, undefined);
  }
}
