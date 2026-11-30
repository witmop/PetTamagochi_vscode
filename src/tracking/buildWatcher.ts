import * as vscode from 'vscode';
import type { PetSettings } from '../petSettings';

export const DEFAULT_BUILD_PATTERN =
  'build|compile|tsc|webpack|vite|esbuild|rollup|make|cargo|dotnet|mvn|gradle|pytest|test|lint|check|сборк|компил';

interface TerminalShellExecutionEndEvent {
  readonly execution: {
    readonly commandLine: {
      readonly value: string;
    };
  };
  readonly exitCode: number | undefined;
}

type ShellExecutionListener = (event: TerminalShellExecutionEndEvent) => void;

interface ShellApi {
  onDidEndTerminalShellExecution?: (listener: ShellExecutionListener) => vscode.Disposable;
}

export interface BuildResult {
  success: boolean;
  label: string;
  source: 'task' | 'terminal';
}

/**
 * Feeds the pet when a build/test task finishes. Both the Tasks API and the
 * terminal shell-integration API are observed, with de-duplication so a task
 * running in a terminal is not counted twice.
 */
export class BuildWatcher implements vscode.Disposable {
  private readonly disposables: vscode.Disposable[] = [];
  private lastResultAt = 0;
  private lastSuccess = false;

  constructor(
    private readonly onResult: (result: BuildResult) => void,
    private readonly settings: () => PetSettings,
    private readonly log: (message: string) => void,
  ) {
    this.disposables.push(vscode.tasks.onDidEndTaskProcess((event) => this.handleTask(event)));

    const shellApi = vscode.window as unknown as ShellApi;
    if (typeof shellApi.onDidEndTerminalShellExecution === 'function') {
      this.disposables.push(
        shellApi.onDidEndTerminalShellExecution((event) => this.handleShellExecution(event)),
      );
    }
  }

  dispose(): void {
    for (const disposable of this.disposables) {
      disposable.dispose();
    }
  }

  private handleTask(event: vscode.TaskProcessEndEvent): void {
    const settings = this.settings();
    if (!settings.trackTasks || event.exitCode === undefined) {
      return;
    }
    const task = event.execution.task;
    const name = task.name || task.definition?.type || '';
    if (!settings.countAllTasks && !this.matches(settings.buildCommandPattern || DEFAULT_BUILD_PATTERN, name)) {
      return;
    }
    this.emit(event.exitCode === 0, `задача «${name}»`, 'task', settings);
  }

  private handleShellExecution(event: TerminalShellExecutionEndEvent): void {
    const settings = this.settings();
    if (!settings.trackTerminalCommands || event.exitCode === undefined) {
      return;
    }
    const command = event.execution.commandLine.value.trim();
    if (!command) {
      return;
    }
    if (!settings.buildCommandPattern) {
      return;
    }
    if (!this.matches(settings.buildCommandPattern, command)) {
      return;
    }
    this.emit(event.exitCode === 0, `команда «${command}»`, 'terminal', settings);
  }

  private matches(pattern: string, value: string): boolean {
    if (!pattern) {
      return true;
    }
    try {
      return new RegExp(pattern, 'i').test(value);
    } catch (error) {
      this.log(`Некорректное выражение buildCommandPattern: ${String(error)}`);
      return new RegExp(DEFAULT_BUILD_PATTERN, 'i').test(value);
    }
  }

  private emit(success: boolean, label: string, source: BuildResult['source'], settings: PetSettings): void {
    const now = Date.now();
    // A task executed in a terminal triggers both APIs. Count it once.
    if (now - this.lastResultAt < 5_000 && this.lastSuccess === success) {
      return;
    }
    this.lastResultAt = now;
    this.lastSuccess = success;
    if (settings.debug) {
      this.log(`${success ? '✅' : '❌'} Сборка: ${label} (${source})`);
    }
    this.onResult({ success, label, source });
  }
}
