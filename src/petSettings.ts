import * as vscode from 'vscode';
import type { EngineSettings } from './core/types';

export type ReducedMotionSetting = 'auto' | 'on' | 'off';

export interface PetSettings extends EngineSettings {
  startingName: string;
  trackTasks: boolean;
  trackTerminalCommands: boolean;
  buildCommandPattern: string;
  countAllTasks: boolean;
  reducedMotion: ReducedMotionSetting;
  showStatusBar: boolean;
  notifications: boolean;
  debug: boolean;
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export function readSettings(): PetSettings {
  const config = vscode.workspace.getConfiguration('petTamagochi');
  const reducedMotion = config.get<string>('reducedMotion', 'auto');
  const startingName = config.get<string>('startingName', 'Моти').trim().slice(0, 20) || 'Моти';
  return {
    startingName,
    idleSleepMinutes: clampNumber(config.get('idleSleepMinutes'), 5, 1, 120),
    decayEnabled: config.get<boolean>('decayEnabled', true),
    maxLinesPerChange: clampNumber(config.get('maxLinesPerChange'), 30, 1, 500),
    trackTasks: config.get<boolean>('trackTasks', true),
    trackTerminalCommands: config.get<boolean>('trackTerminalCommands', true),
    buildCommandPattern: config.get<string>('buildCommandPattern', '').trim(),
    countAllTasks: config.get<boolean>('countAllTasks', false),
    reducedMotion: reducedMotion === 'on' || reducedMotion === 'off' ? reducedMotion : 'auto',
    showStatusBar: config.get<boolean>('showStatusBar', true),
    notifications: config.get<boolean>('notifications', true),
    debug: config.get<boolean>('debug', false),
  };
}
