import * as vscode from 'vscode';
import { ACHIEVEMENTS, achievementById } from '../core/achievements';
import { moodLabel } from '../core/progression';
import { COINS_PER_LEVEL, SHOP_ITEMS, shopItemById, type ShopItemId } from '../core/shop';
import { PET_SPECIES, speciesInfo } from '../core/species';
import type { AchievementId, Mood, PetSpecies } from '../core/types';
import type { PetController, PetSnapshot, PetUpdate } from '../petController';
import { readSettings } from '../petSettings';
import { renderPetHtml } from './webviewContent';

interface Reaction {
  text: string;
  fx?: 'celebrate' | 'hearts' | 'sad' | 'sleep' | 'shake';
  duration?: number;
}

interface SpeciesPickItem extends vscode.QuickPickItem {
  species: PetSpecies;
}

interface ShopPickItem extends vscode.QuickPickItem {
  itemId: ShopItemId | null;
}

interface IncomingMessage {
  type?: unknown;
  action?: unknown;
  meter?: unknown;
  value?: unknown;
  level?: unknown;
  coins?: unknown;
}

const BUILD_SUCCESS_LINES = [
  'Успешная сборка! Ням-ням-ням.',
  'Компиляция прошла — это было вкусно!',
  'Сборка зелёная. Живот доволен.',
  'Хрум! Ещё одна успешная компиляция.',
  'Тесты прошли. Спасибо за угощение!',
];

const BUILD_FAILURE_LINES = [
  'Сборка не прошла… Ничего, попробуем ещё!',
  'Ошибка компиляции. Мне грустно, но я верю в тебя.',
  'Красный текст? Я всё равно тебя люблю.',
  'Не получилось… Зато теперь есть что исправить!',
];

/**
 * Owns the sidebar view and the optional editor panel, and turns controller
 * effects into speech bubbles, pixel particles and (sparingly) VS Code
 * notifications. The panel is intentionally not retained when hidden, keeping
 * the pet lightweight.
 */
export class PetUi implements vscode.WebviewViewProvider, vscode.Disposable {
  private view: vscode.WebviewView | undefined;
  private panel: vscode.WebviewPanel | undefined;
  private readonly webviews = new Set<vscode.Webview>();
  private readonly messageSubscriptions = new Map<vscode.Webview, vscode.Disposable>();
  private readonly viewDisposables: vscode.Disposable[] = [];
  private readonly updateSubscription: vscode.Disposable;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly controller: PetController,
    private readonly log: (message: string) => void,
  ) {
    this.updateSubscription = controller.onDidUpdate((update) => this.handleUpdate(update));
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    for (const disposable of this.viewDisposables.splice(0)) {
      disposable.dispose();
    }
    this.view = view;
    this.configure(view.webview);

    this.viewDisposables.push(
      view.onDidChangeVisibility(() => {
        if (view.visible) {
          this.postSnapshot(view.webview);
        }
      }),
      view.onDidDispose(() => {
        if (this.view === view) {
          this.view = undefined;
        }
        this.release(view.webview);
      }),
    );

    this.postSnapshot(view.webview);
  }

  async openView(): Promise<void> {
    if (this.view) {
      this.view.show(true);
      return;
    }
    await vscode.commands.executeCommand('workbench.view.extension.petTamagochi');
  }

  openAdminPanel(): void {
    if (!this.controller.pet.adminMode) {
      this.controller.toggleAdmin();
    }
    this.openPanel();
  }

  openPanel(): void {
    if (this.panel) {
      this.panel.reveal(undefined, false);
      this.postSnapshot(this.panel.webview);
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      'petTamagochi.panel',
      `Питомец · ${this.controller.pet.name}`,
      vscode.ViewColumn.Beside,
      {
        enableScripts: true,
        retainContextWhenHidden: false,
        localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'media')],
      },
    );
    this.panel = panel;
    this.configure(panel.webview);
    panel.iconPath = vscode.Uri.joinPath(this.extensionUri, 'media', 'activity-icon.svg');
    panel.onDidDispose(() => {
      this.release(panel.webview);
      if (this.panel === panel) {
        this.panel = undefined;
      }
    });
    this.postSnapshot(panel.webview);
  }

  async showStats(): Promise<void> {
    const snapshot = this.controller.getSnapshot();
    const state = snapshot.state;
    const character = speciesInfo(state.species);
    const unlocked = state.achievements
      .map((id) => achievementById(id))
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));

    const items: vscode.QuickPickItem[] = [
      {
        label: '$(heart) Настроение',
        description: `${moodLabel(snapshot.displayMood)} · ${Math.round(state.happiness)}%`,
      },
      {
        label: '$(sparkle) Персонаж',
        description: `${character.name} · ${character.tagline}`,
        detail: character.description,
      },
      {
        label: '$(symbol-color) Сытость',
        description: `${Math.round(state.satiety)}%`,
      },
      {
        label: '$(zap) Энергия',
        description: `${Math.round(state.energy)}%`,
        detail: state.sleeping ? 'Питомец спит и восстанавливает силы' : undefined,
      },
      {
        label: '$(graph) Опыт',
        description: `Lv.${state.level} · ${Math.floor(state.xp)} / ${snapshot.xpToNext}`,
        detail: snapshot.title,
      },
      {
        label: '$(credit-card) Монеты',
        description: state.coins.toLocaleString('ru-RU'),
      },
      {
        label: '$(flame) Серия',
        description: `${state.streakDays} дн. подряд · рекорд ${state.bestStreak}`,
      },
      {
        label: '$(code) Написано кода',
        description: `${state.totalLines.toLocaleString('ru-RU')} строк · ${state.totalChars.toLocaleString('ru-RU')} символов`,
      },
      {
        label: '$(tools) Сборки',
        description: `${state.totalBuilds} успешных · ${state.totalFailures} неудачных`,
      },
      {
        label: '$(clock) Возраст',
        description: `${snapshot.ageDays} дн.`,
        detail: `Создан ${new Date(state.createdAt).toLocaleDateString('ru-RU')}`,
      },
      {
        label: '$(trophy) Достижения',
        description: `${unlocked.length} / ${ACHIEVEMENTS.length}`,
      },
      {
        label: 'Достижения',
        kind: vscode.QuickPickItemKind.Separator,
      },
    ];

    if (unlocked.length === 0) {
      items.push({
        label: '$(circle-outline) Пока пусто',
        description: 'Пиши код и запускай сборки, чтобы открыть достижения',
      });
    } else {
      for (const achievement of unlocked) {
        items.push({
          label: `$(check) ${achievement.title}`,
          description: achievement.description,
        });
      }
    }

    await vscode.window.showQuickPick(items, {
      title: `${state.name} · Lv.${state.level} · ${snapshot.title}`,
      placeHolder: 'Статистика питомца (Esc — закрыть)',
      matchOnDescription: false,
      ignoreFocusOut: true,
    });
  }

  async renamePet(): Promise<void> {
    const value = await vscode.window.showInputBox({
      title: 'Как зовут питомца?',
      prompt: 'Имя от 1 до 20 символов',
      value: this.controller.pet.name,
      placeHolder: 'Например, Моти',
      validateInput: (input) => {
        const clean = input.trim();
        if (clean.length === 0) {
          return 'Имя не может быть пустым';
        }
        if (clean.length > 20) {
          return 'Не больше 20 символов';
        }
        return undefined;
      },
    });
    if (value === undefined) {
      return;
    }
    if (this.controller.rename(value)) {
      const name = this.controller.pet.name;
      this.updatePanelTitle();
      const text = this.isPenguin()
        ? `Теперь меня зовут ${name}. Кра!`
        : `Теперь меня зовут ${name}. Мур!`;
      this.broadcastReaction({ text, fx: 'hearts' });
    }
  }

  async chooseSpecies(): Promise<void> {
    const current = this.controller.pet.species;
    const items: SpeciesPickItem[] = PET_SPECIES.map((species) => ({
      label: `${species.id === current ? '$(check)' : '$(circle-outline)'} ${species.name}`,
      description: species.id === current ? `${species.tagline} · сейчас` : species.tagline,
      detail: species.description,
      species: species.id,
    }));

    const picked = await vscode.window.showQuickPick(items, {
      title: 'Кто будет жить с тобой?',
      placeHolder: 'Выбери персонажа (Esc — оставить текущего)',
      matchOnDescription: true,
      ignoreFocusOut: true,
    });
    if (!picked || !this.controller.changeSpecies(picked.species)) {
      return;
    }

    const text =
      picked.species === 'penguin'
        ? 'Кра-кра! Теперь я Пингвинчик. Спасибо, что выбрал меня!'
        : 'Мур! Теперь я снова Моти. Спасибо, что выбрал меня!';
    this.broadcastReaction({ text, fx: 'celebrate', duration: 7_000 });
  }

  async showShop(): Promise<void> {
    const state = this.controller.pet;
    const items: ShopPickItem[] = SHOP_ITEMS.map((item) => {
      const owned = state.ownedItems.includes(item.id);
      const equipped = state.equippedItem === item.id;
      return {
        label: item.name,
        description: equipped ? 'Надето' : owned ? 'В гардеробе · надеть' : `Цена: ${item.price} монет`,
        detail: !owned && state.coins < item.price ? `Не хватает монет: ${item.price - state.coins}` : undefined,
        itemId: item.id,
      };
    });
    if (state.equippedItem) {
      items.unshift({ label: 'Снять головной убор', itemId: null });
    }

    const picked = await vscode.window.showQuickPick(items, {
      title: `Головные уборы · Монеты: ${state.coins}`,
      placeHolder: `За каждый новый уровень начисляется ${COINS_PER_LEVEL} монет`,
    });
    if (!picked) {
      return;
    }
    if (picked.itemId === null) {
      this.controller.equipItem(null);
      return;
    }

    const item = shopItemById(picked.itemId);
    if (!item) {
      return;
    }
    if (this.controller.pet.ownedItems.includes(item.id)) {
      this.controller.equipItem(item.id);
      return;
    }
    if (this.controller.pet.coins < item.price) {
      void vscode.window.showWarningMessage(`Не хватает монет для покупки «${item.name}».`);
      return;
    }
    const confirmed = await vscode.window.showInformationMessage(
      `Купить «${item.name}» за ${item.price} монет?`,
      { modal: true },
      'Купить',
    );
    if (confirmed !== 'Купить') {
      return;
    }
    const result = this.controller.buyItem(item.id);
    if (result === 'purchased') {
      void vscode.window.showInformationMessage(
        `Покупка «${item.name}» добавлена в гардероб. Баланс: ${this.controller.pet.coins} монет.`,
      );
    } else if (result === 'insufficient-coins') {
      void vscode.window.showWarningMessage(`Не хватает монет для покупки «${item.name}».`);
    } else if (result === 'already-owned') {
      this.controller.equipItem(item.id);
    }
  }

  async resetPet(): Promise<void> {
    const answer = await vscode.window.showWarningMessage(
      'Сбросить питомца? Прогресс, достижения, монеты и гардероб будут потеряны.',
      { modal: true },
      'Сбросить',
    );
    if (answer !== 'Сбросить') {
      return;
    }
    await this.controller.reset();
    this.updatePanelTitle();
    const text = this.isPenguin()
      ? 'Привет! Давай знакомиться заново. Я — твой новый пингвинчик!'
      : 'Привет! Давай знакомиться заново. Я — твой новый питомец!';
    this.broadcastReaction({ text, fx: 'celebrate' });
  }

  dispose(): void {
    this.updateSubscription.dispose();
    for (const disposable of this.viewDisposables.splice(0)) {
      disposable.dispose();
    }
    for (const subscription of this.messageSubscriptions.values()) {
      subscription.dispose();
    }
    this.messageSubscriptions.clear();
    this.webviews.clear();
    this.panel?.dispose();
    this.panel = undefined;
  }

  private configure(webview: vscode.Webview): void {
    webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'media')],
    };
    webview.html = renderPetHtml(webview, this.extensionUri);
    this.release(webview);
    this.webviews.add(webview);
    this.messageSubscriptions.set(
      webview,
      webview.onDidReceiveMessage((message: IncomingMessage) => {
        void this.handleMessage(webview, message);
      }),
    );
  }

  private release(webview: vscode.Webview): void {
    this.messageSubscriptions.get(webview)?.dispose();
    this.messageSubscriptions.delete(webview);
    this.webviews.delete(webview);
  }

  private async handleMessage(webview: vscode.Webview, message: IncomingMessage): Promise<void> {
    if (!message || typeof message !== 'object') {
      return;
    }
    if (message.type === 'ready' || message.type === 'refresh') {
      this.postSnapshot(webview);
      return;
    }
    if (message.type !== 'action' || typeof message.action !== 'string') {
      return;
    }

    switch (message.action) {
      case 'feed':
        this.controller.dispatch({ type: 'feed' });
        break;
      case 'pet':
        this.controller.dispatch({ type: 'pet' });
        break;
      case 'toggleSleep':
        this.controller.dispatch({ type: this.controller.pet.sleeping ? 'wake' : 'sleep' });
        break;
      case 'stats':
        await this.showStats();
        break;
      case 'shop':
        await this.showShop();
        break;
      case 'settings':
        await vscode.commands.executeCommand('workbench.action.openSettings', 'petTamagochi');
        break;
      case 'rename':
        await this.renamePet();
        break;
      case 'species':
        await this.chooseSpecies();
        break;
      case 'reset':
        await this.resetPet();
        break;
      case 'adminToggle':
        this.controller.toggleAdmin();
        break;
      case 'adminStatic':
        this.controller.toggleStaticSprite();
        break;
      case 'adminSleep':
        this.controller.setSleep(message.value === true);
        break;
      case 'adminMood':
        if (typeof message.value === 'string') {
          this.controller.setMood(message.value as Mood);
        }
        break;
      case 'adminMeter':
        if (typeof message.value === 'number') {
          this.controller.setMeter(message.meter as 'satiety' | 'energy' | 'happiness', message.value);
        }
        break;
      case 'adminProgress': {
        const accepted = this.controller.setAdminProgress({ level: message.level, coins: message.coins });
        void webview.postMessage({ type: 'adminProgressResult', accepted });
        break;
      }
      case 'openPanel':
        this.openPanel();
        break;
      default:
        this.log(`Неизвестное действие из webview: ${message.action}`);
    }
  }

  private handleUpdate(update: PetUpdate): void {
    const effects = update.effects;
    for (const webview of this.webviews) {
      void webview.postMessage({
        type: 'state',
        snapshot: update.snapshot,
        codePreview: update.codePreview,
      });
    }
    this.updatePanelTitle();

    const reaction = this.reactionFor(update);
    if (reaction) {
      this.broadcastReaction(reaction);
    }

    if (effects.levelUps) {
      this.notifyLevelUp(update.snapshot, effects.coinsEarned ?? 0);
    }
    if (effects.achievements?.length) {
      this.notifyAchievements(effects.achievements);
    }
    if (effects.noSnacks && this.webviews.size === 0 && readSettings().notifications) {
      void vscode.window.showInformationMessage(
        'У питомца закончились вкусняшки. Напиши немного кода, чтобы заработать угощение.',
      );
    }
  }

  private isPenguin(): boolean {
    return this.controller.pet.species === 'penguin';
  }

  private reactionFor(update: PetUpdate): Reaction | undefined {
    const effects = update.effects;
    const state = update.snapshot.state;

    if (effects.levelUps || effects.achievements?.length) {
      const parts: string[] = [];
      if (effects.levelUps) {
        parts.push(`Новый уровень — Lv.${state.level}!`);
        if (effects.coinsEarned) {
          parts.push(`+${effects.coinsEarned} монет.`);
        }
      }
      if (effects.achievements?.length) {
        const titles = effects.achievements
          .map((id) => achievementById(id)?.title)
          .filter((title): title is string => Boolean(title));
        if (titles.length > 0) {
          parts.push(`Достижение: ${titles.join(', ')}!`);
        }
      }
      if (parts.length > 0) {
        return { text: parts.join(' '), fx: 'celebrate', duration: 8_000 };
      }
    }

    if (effects.sleepBlocked) {
      return this.isPenguin()
        ? { text: 'Кра-кра! Я ещё полон сил. Уложи меня, когда энергия ниже 50%.', fx: 'shake' }
        : { text: 'Мур! Я ещё не устал. Уложи меня, когда энергия ниже 50%.', fx: 'shake' };
    }

    if (effects.woke && !effects.reaction) {
      return this.isPenguin()
        ? { text: 'Кра! Я выспался и полон сил.', fx: 'hearts' }
        : { text: 'Мур! Я выспался и полон сил.', fx: 'hearts' };
    }

    switch (effects.reaction) {
      case 'buildSuccess':
        return {
          text: BUILD_SUCCESS_LINES[Math.floor(Math.random() * BUILD_SUCCESS_LINES.length)],
          fx: 'celebrate',
        };
      case 'buildFailure':
        return {
          text: BUILD_FAILURE_LINES[Math.floor(Math.random() * BUILD_FAILURE_LINES.length)],
          fx: 'sad',
        };
      case 'feed':
        return this.isPenguin()
          ? { text: 'Кра-кра! Очень вкусно. Спасибо!', fx: 'hearts' }
          : { text: 'Спасибо! Очень вкусно. Мур-мур.', fx: 'hearts' };
      case 'pet':
        return this.isPenguin()
          ? { text: 'Кра… ещё раз погладь, пожалуйста.', fx: 'hearts' }
          : { text: 'Мур-мур-мур…', fx: 'hearts' };
      case 'sleep':
        return {
          text: this.isPenguin()
            ? 'Я немного вздремну на льдине. Разбуди меня кнопкой или подожди, пока наберусь сил.'
            : 'Я немного вздремну. Разбуди меня кнопкой или подожди, пока наберусь сил.',
          duration: 6_000,
        };
      case 'wake':
        return { text: 'Я проснулся! Что мы пишем?', fx: 'hearts' };
      default:
        break;
    }

    if (effects.slept && !effects.woke) {
      return { text: 'Тише… я немного посплю. Z-z-z…', duration: 6_000 };
    }
    if (effects.noSnacks) {
      return {
        text: 'Вкусняшки закончились. Напиши немного кода, чтобы заработать угощение.',
        fx: 'shake',
      };
    }
    if (effects.snackEarned) {
      return { text: 'Ура, я заработал вкусняшку! Спасибо за код.', fx: 'hearts' };
    }
    return undefined;
  }

  private notifyLevelUp(snapshot: PetSnapshot, coins: number): void {
    if (!readSettings().notifications) {
      return;
    }
    const reward = coins > 0 ? ` +${coins} монет.` : '';
    void vscode.window.showInformationMessage(
      `⭐ ${snapshot.state.name} достиг Lv.${snapshot.state.level} и теперь зовётся «${snapshot.title}».${reward}`,
    );
  }

  private notifyAchievements(ids: AchievementId[]): void {
    if (!readSettings().notifications) {
      return;
    }
    const titles = ids
      .map((id) => achievementById(id))
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
      .map((entry) => entry.title);
    if (titles.length === 0) {
      return;
    }
    void vscode.window.showInformationMessage(`🏆 Достижение: ${titles.join(', ')}.`);
  }

  private broadcastReaction(reaction: Reaction): void {
    for (const webview of this.webviews) {
      void webview.postMessage({
        type: 'reaction',
        text: reaction.text,
        fx: reaction.fx,
        duration: reaction.duration,
      });
    }
  }

  private postSnapshot(webview: vscode.Webview): void {
    void webview.postMessage({ type: 'state', snapshot: this.controller.getSnapshot() });
  }

  private updatePanelTitle(): void {
    if (this.panel) {
      this.panel.title = `Питомец · ${this.controller.pet.name}`;
    }
  }
}
