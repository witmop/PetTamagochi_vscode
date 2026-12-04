import * as vscode from 'vscode';
import { BuildWatcher } from './tracking/buildWatcher';
import { TypingTracker } from './tracking/typingTracker';
import { PetController } from './petController';
import { readSettings } from './petSettings';
import { PetStore, STATE_KEY } from './petStore';
import { PetStatusBar } from './ui/statusBar';
import { PetUi } from './ui/petUi';

let activeController: PetController | undefined;

export function activate(context: vscode.ExtensionContext): void {
  const channel = vscode.window.createOutputChannel('Питомец-тамагочи');
  context.subscriptions.push(channel);

  const stamp = () => new Date().toISOString();
  const logAlways = (message: string) => channel.appendLine(`[${stamp()}] ${message}`);
  const logDebug = (message: string) => {
    if (readSettings().debug) {
      logAlways(message);
    }
  };

  if (typeof context.globalState.setKeysForSync === 'function') {
    // The pet follows you across machines through Settings Sync.
    context.globalState.setKeysForSync([STATE_KEY]);
  }

  const store = new PetStore(context.globalState);
  const controller = new PetController(store, readSettings, logAlways);
  activeController = controller;

  // Apply offline decay/sleep before the first paint.
  controller.tick();

  const ui = new PetUi(context.extensionUri, controller, logDebug);
  const statusBar = new PetStatusBar(controller, readSettings);

  const provider = vscode.window.registerWebviewViewProvider('petTamagochi.view', ui, {
    webviewOptions: { retainContextWhenHidden: false },
  });

  const typingTracker = new TypingTracker(
    (batch) => {
      controller.dispatch({ type: 'typing', lines: batch.lines, chars: batch.chars }, batch.at, batch.codePreview);
    },
    () => readSettings().maxLinesPerChange,
  );

  const buildWatcher = new BuildWatcher(
    (result) => {
      const effects = controller.dispatch({ type: result.success ? 'buildSuccess' : 'buildFailure' });
      logDebug(
        `Сборка (${result.source}): ${result.label} → ${result.success ? 'успех' : 'провал'}` +
          ` · реакция: ${effects.reaction ?? 'нет'}`,
      );
    },
    readSettings,
    logDebug,
  );

  context.subscriptions.push(
    controller,
    ui,
    statusBar,
    provider,
    typingTracker,
    buildWatcher,
    vscode.commands.registerCommand('petTamagochi.open', () => ui.openView()),
    vscode.commands.registerCommand('petTamagochi.openPanel', () => ui.openPanel()),
    vscode.commands.registerCommand('petTamagochi.adminPanel', () => ui.openAdminPanel()),
    vscode.commands.registerCommand('petTamagochi.feed', () =>
      controller.dispatch({ type: 'feed' }),
    ),
    vscode.commands.registerCommand('petTamagochi.pet', () =>
      controller.dispatch({ type: 'pet' }),
    ),
    vscode.commands.registerCommand('petTamagochi.toggleSleep', () =>
      controller.dispatch({ type: controller.pet.sleeping ? 'wake' : 'sleep' }),
    ),
    vscode.commands.registerCommand('petTamagochi.showStats', () => ui.showStats()),
    vscode.commands.registerCommand('petTamagochi.shop', () => ui.showShop()),
    vscode.commands.registerCommand('petTamagochi.rename', () => ui.renamePet()),
    vscode.commands.registerCommand('petTamagochi.chooseSpecies', () => ui.chooseSpecies()),
    vscode.commands.registerCommand('petTamagochi.reset', () => ui.resetPet()),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (!event.affectsConfiguration('petTamagochi')) {
        return;
      }
      controller.refresh();
      logDebug('Настройки питомца обновлены.');
    }),
  );

  const timer = setInterval(() => controller.tick(), 20_000);
  context.subscriptions.push({
    dispose: () => clearInterval(timer),
  });

  logDebug(
    `Питомец «${controller.pet.name}» загружен: Lv.${controller.pet.level}, ` +
      `сон ${controller.pet.sleeping ? 'да' : 'нет'}, сытость ${Math.round(controller.pet.satiety)}%.`,
  );
}

export async function deactivate(): Promise<void> {
  if (activeController) {
    await activeController.flush();
    activeController = undefined;
  }
}
