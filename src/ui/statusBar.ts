import * as vscode from 'vscode';
import { moodLabel } from '../core/progression';
import type { PetController, PetSnapshot } from '../petController';
import type { PetSettings } from '../petSettings';

function escapeMarkdown(value: string): string {
  return value.replace(/[\\`*_{}[\]()#+\-.!|>]/g, '\\$&');
}

function moodIcon(snapshot: PetSnapshot): string {
  switch (snapshot.displayMood) {
    case 'sleeping':
      return '$(moon)';
    case 'sad':
      return '$(frown)';
    case 'happy':
      return '$(smiley)';
    case 'eating':
      return '$(heart-filled)';
    case 'loving':
      return '$(heart)';
    default:
      return '$(circle-filled)';
  }
}

export class PetStatusBar implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;
  private readonly subscription: vscode.Disposable;

  constructor(
    controller: PetController,
    private readonly settings: () => PetSettings,
  ) {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 90);
    this.item.name = 'Питомец-тамагочи';
    this.item.command = 'petTamagochi.open';
    this.subscription = controller.onDidUpdate((update) => this.update(update.snapshot));
    this.update(controller.getSnapshot());
  }

  update(snapshot: PetSnapshot): void {
    if (!this.settings().showStatusBar) {
      this.item.hide();
      return;
    }
    const state = snapshot.state;
    this.item.text = `${moodIcon(snapshot)} ${state.name} ${Math.round(state.satiety)}%`;
    this.item.show();

    const tooltip = new vscode.MarkdownString(undefined, true);
    tooltip.appendMarkdown(`**${escapeMarkdown(state.name)}** · Lv.${state.level} · ${snapshot.title}\n\n`);
    tooltip.appendMarkdown(`$(heart) Настроение: ${moodLabel(snapshot.displayMood)} (${Math.round(state.happiness)}%)\n\n`);
    tooltip.appendMarkdown(`$(symbol-color) Сытость: ${Math.round(state.satiety)}%\n\n`);
    tooltip.appendMarkdown(`$(zap) Энергия: ${Math.round(state.energy)}%\n\n`);
    tooltip.appendMarkdown(`$(graph) Опыт: ${Math.floor(state.xp)} / ${snapshot.xpToNext}\n\n`);
    tooltip.appendMarkdown(`$(flame) Серия: ${state.streakDays} дн.\n\n`);
    tooltip.appendMarkdown(`_Нажмите, чтобы открыть питомца_`);
    this.item.tooltip = tooltip;
    this.item.accessibilityInformation = {
      label: `${state.name}, уровень ${state.level}, ${moodLabel(snapshot.displayMood)}, сытость ${Math.round(state.satiety)} процентов`,
      role: 'button',
    };
  }

  dispose(): void {
    this.subscription.dispose();
    this.item.dispose();
  }
}
