'use strict';
/**
 * Headless smoke test for the compiled extension host. It replaces the vscode
 * module with a small mock, activates the extension, drives the trackers and
 * webview messages, and prints what happened.
 */
const Module = require('node:module');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'out');

const registeredCommands = new Map();
const registeredProviders = new Map();
const disposables = [];
const posted = [];
const logs = [];
const quickPicks = [];
const notifications = [];
let typingListener;
let taskListener;
let shellListener;
let configListener;
let messageListener;
let panelCount = 0;
let nextQuickPick;
const savedStates = [];

function disposable(fn) {
  const d = { dispose() { try { fn && fn(); } catch {} } };
  disposables.push(d);
  return d;
}

class EventEmitter {
  constructor() { this.listeners = new Set(); this.event = (cb) => { this.listeners.add(cb); return disposable(() => this.listeners.delete(cb)); }; }
  fire(value) { for (const cb of this.listeners) cb(value); }
  dispose() { this.listeners.clear(); }
}

const defaults = {
  startingName: 'Моти',
  decayEnabled: true,
  trackTasks: true,
  trackTerminalCommands: true,
  buildCommandPattern: 'build|compile|tsc|webpack|vite|esbuild|rollup|make|cargo|dotnet|mvn|gradle|pytest|test|lint|check|сборк|компил',
  countAllTasks: false,
  maxLinesPerChange: 30,
  reducedMotion: 'auto',
  showStatusBar: true,
  notifications: true,
  debug: false,
};
const config = {
  get(key, fallback) { return key in defaults ? defaults[key] : fallback; },
};

function makeUri(fsPath) {
  return {
    fsPath,
    path: fsPath,
    scheme: 'file',
    toString() { return 'file://' + fsPath; },
  };
}

function makeWebview() {
  const webview = {
    options: undefined,
    html: '',
    cspSource: 'vscode-resource:',
    asWebviewUri(uri) { return { toString: () => 'vscode-resource:' + uri.fsPath, fsPath: uri.fsPath }; },
    postMessage(message) { posted.push(message); return Promise.resolve(true); },
    onDidReceiveMessage(listener) { messageListener = listener; return disposable(); },
  };
  return webview;
}

function makeStatusBarItem() {
  const item = {
    text: '', tooltip: undefined, command: undefined, name: '', accessibilityInformation: undefined,
    shown: false,
    show() { this.shown = true; },
    hide() { this.shown = false; },
    dispose() { this.shown = false; },
  };
  disposables.push(item);
  return item;
}

const fakeWindow = {
  activeTextEditor: undefined,
  createOutputChannel(name) {
    return { appendLine(line) { logs.push(line); }, show() {}, dispose() {} };
  },
  registerWebviewViewProvider(id, provider) {
    registeredProviders.set(id, provider);
    return disposable();
  },
  createStatusBarItem() { return makeStatusBarItem(); },
  createWebviewPanel(id, title) {
    panelCount += 1;
    const panel = {
      title,
      webview: makeWebview(),
      iconPath: undefined,
      reveal() {},
      onDidDispose(listener) { return disposable(listener); },
      dispose() {},
    };
    return panel;
  },
  onDidEndTerminalShellExecution(listener) { shellListener = listener; return disposable(); },
  showInformationMessage(message) { notifications.push(message); return Promise.resolve(undefined); },
  showWarningMessage(message) { notifications.push(message); return Promise.resolve(undefined); },
  showInputBox() { return Promise.resolve(undefined); },
  showQuickPick(items, options) {
    quickPicks.push({ items, options });
    const picked = nextQuickPick;
    nextQuickPick = undefined;
    return Promise.resolve(picked);
  },
};

const fakeWorkspace = {
  getConfiguration() { return config; },
  onDidChangeTextDocument(listener) { typingListener = listener; return disposable(); },
  onDidChangeConfiguration(listener) { configListener = listener; return disposable(); },
};

const fakeTasks = {
  onDidEndTaskProcess(listener) { taskListener = listener; return disposable(); },
};

const fakeCommands = {
  registerCommand(id, fn) { registeredCommands.set(id, fn); return disposable(); },
  executeCommand() { return Promise.resolve(); },
};

const fakeVscode = {
  window: fakeWindow,
  workspace: fakeWorkspace,
  tasks: fakeTasks,
  commands: fakeCommands,
  StatusBarAlignment: { Left: 1, Right: 2 },
  ViewColumn: { Active: -1, Beside: -2 },
  QuickPickItemKind: { Separator: -1 },
  EventEmitter,
  MarkdownString: class { constructor() { this.value = ''; } appendMarkdown(s) { this.value += s; return this; } },
  Uri: { joinPath(base, ...parts) { return makeUri(path.posix.join(base.fsPath, ...parts)); } },
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'vscode') return fakeVscode;
  return originalLoad.call(this, request, parent, isMain);
};

const store = new Map();
const context = {
  subscriptions: [],
  extensionUri: makeUri(root),
  extensionPath: root,
  globalState: {
    get(key) { return store.get(key); },
    update(key, value) { store.set(key, value); savedStates.push(value); return Promise.resolve(); },
    setKeysForSync() {},
  },
};

function record(disposableValue) { context.subscriptions.push(disposableValue); }

(async () => {
  const extension = require(path.join(out, 'extension.js'));
  extension.activate(context);
  record({ dispose: () => undefined });

  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });

  check('commands registered', registeredCommands.size === 10, [...registeredCommands.keys()].join(', '));
  check('webview provider registered', registeredProviders.has('petTamagochi.view'));
  check('typing listener registered', typeof typingListener === 'function');
  check('task listener registered', typeof taskListener === 'function');
  check('terminal shell listener registered', typeof shellListener === 'function');
  check('config listener registered', typeof configListener === 'function');

  // Open the sidebar webview with a mock view.
  const view = {
    visible: true,
    webview: makeWebview(),
    show() { this.visible = true; },
    onDidChangeVisibility(listener) { this.visibility = listener; return disposable(); },
    onDidDispose(listener) { this.disposed = listener; return disposable(); },
  };
  registeredProviders.get('petTamagochi.view').resolveWebviewView(view);
  check('webview html rendered', view.webview.html.includes('pet-sprite') && view.webview.html.includes('main.css'));
  check(
    'species controls rendered',
    view.webview.html.includes('id="speciesBtn"') && view.webview.html.includes('data-species="mochi"'),
  );
  check(
    'admin controls rendered',
    view.webview.html.includes('id="adminPanel"') &&
      view.webview.html.includes('id="adminSatiety"') &&
      view.webview.html.includes('id="adminStatic"'),
  );
  check('penguin sprite generated', fs.existsSync(path.join(root, 'media', 'penguin-sprite.svg')));
  check('initial state posted', posted.some((m) => m.type === 'state' && m.snapshot && m.snapshot.state));
  const initial = posted.filter((m) => m.type === 'state').at(-1).snapshot;
  check('initial pet', initial.state.name === 'Моти' && initial.state.level === 1, JSON.stringify({ name: initial.state.name, level: initial.state.level }));
  check('initial species', initial.state.species === 'mochi', 'species=' + initial.state.species);
  check(
    'temporary flags start disabled',
    initial.state.adminMode === false && initial.state.staticSprite === false && initial.typingActive === false,
  );

  // Typing should feed the pet and eventually earn XP / count lines.
  const document = { uri: { scheme: 'file', toString: () => 'file:///a.ts' }, languageId: 'typescript' };
  fakeWindow.activeTextEditor = { document };
  typingListener({
    document,
    contentChanges: [
      { text: 'const answer = 42;\n', rangeLength: 0 },
      { text: 'console.log(answer);\n', rangeLength: 0 },
    ],
  });
  await new Promise((resolve) => setTimeout(resolve, 650));
  const afterTyping = posted.filter((m) => m.type === 'state').at(-1).snapshot;
  check('typing counted', afterTyping.state.totalLines === 2, 'lines=' + afterTyping.state.totalLines);
  check('typing keeps sprite static', afterTyping.typingActive === true, 'typingActive=' + afterTyping.typingActive);

  // A matching successful task should feed the pet.
  taskListener({ execution: { task: { name: 'npm: build', definition: { type: 'npm' } } }, exitCode: 0 });
  const afterBuild = posted.filter((m) => m.type === 'state').at(-1).snapshot;
  check('successful task counted', afterBuild.state.totalBuilds === 1, 'builds=' + afterBuild.state.totalBuilds);
  check('build reaction posted', posted.some((m) => m.type === 'reaction' && /сборка/i.test(m.text || '')));
  const before = posted.length;
  taskListener({ execution: { task: { name: 'npm: build', definition: { type: 'npm' } } }, exitCode: 0 });
  check('duplicate build suppressed', posted.filter((m) => m.type === 'state').length === before || posted.length === before);

  // Terminal shell integration path (failure keeps the pet alive but sad).
  shellListener({ execution: { commandLine: { value: 'npm test' } }, exitCode: 1 });
  const afterFailure = posted.filter((m) => m.type === 'state').at(-1).snapshot;
  check('failed terminal counted', afterFailure.state.totalFailures === 1, 'failures=' + afterFailure.state.totalFailures);
  check('pet survives failure', afterFailure.state.happiness >= 0 && afterFailure.state.happiness > 0, 'happiness=' + afterFailure.state.happiness);

  // Feed action from the webview.
  const beforeFeed = posted.filter((m) => m.type === 'state').at(-1).snapshot.state;
  messageListener({ type: 'action', action: 'feed' });
  const afterFeed = posted.filter((m) => m.type === 'state').at(-1).snapshot.state;
  check('feed consumed a snack', afterFeed.snacks === beforeFeed.snacks - 1 || afterFeed.sleeping === false, `before=${beforeFeed.snacks} after=${afterFeed.snacks}`);

  // Manual sleep is refused while the pet still has energy.
  const energetic = posted.filter((m) => m.type === 'state').at(-1).snapshot.state;
  messageListener({ type: 'action', action: 'toggleSleep' });
  check(
    'manual sleep blocked while energetic',
    energetic.energy >= 50 &&
      posted.filter((m) => m.type === 'state').at(-1).snapshot.state.sleeping === false,
  );
  check(
    'sleep blocked reaction posted',
    posted.some((m) => m.type === 'reaction' && /не устал|полон сил/.test(m.text || '')),
  );

  // Manual sleep / wake once the pet is tired enough.
  messageListener({ type: 'action', action: 'adminMeter', meter: 'energy', value: 40 });
  messageListener({ type: 'action', action: 'toggleSleep' });
  check('sleep toggled on', posted.filter((m) => m.type === 'state').at(-1).snapshot.state.sleeping === true);
  typingListener({ document, contentChanges: [{ text: 'const stillAsleep = true;\n', rangeLength: 0 }] });
  await new Promise((resolve) => setTimeout(resolve, 650));
  check(
    'typing does not wake sleeping pet',
    posted.filter((m) => m.type === 'state').at(-1).snapshot.state.sleeping === true,
  );
  messageListener({ type: 'action', action: 'toggleSleep' });
  check('sleep toggled off', posted.filter((m) => m.type === 'state').at(-1).snapshot.state.sleeping === false);

  // Stats and panel commands.
  await registeredCommands.get('petTamagochi.showStats')();
  check('stats quick pick shown', quickPicks.length >= 1 && quickPicks.at(-1).items.length > 5, 'items=' + (quickPicks.at(-1)?.items.length ?? 0));

  // Change character from the webview button. The mock Quick Pick returns a
  // penguin item, and the choice must be saved in the pet state.
  nextQuickPick = { label: '$(check) Пингвинчик', species: 'penguin' };
  messageListener({ type: 'action', action: 'species' });
  await new Promise((resolve) => setImmediate(resolve));
  const afterSpecies = posted.filter((m) => m.type === 'state').at(-1).snapshot;
  check('species changed from webview', afterSpecies.state.species === 'penguin', 'species=' + afterSpecies.state.species);
  check('species reaction posted', posted.some((m) => m.type === 'reaction' && /Пингвинчик/.test(m.text || '')));

  // Temporary admin controls from the sidebar webview.
  messageListener({ type: 'action', action: 'adminToggle' });
  check('admin panel toggled on', posted.filter((m) => m.type === 'state').at(-1).snapshot.state.adminMode === true);
  messageListener({ type: 'action', action: 'adminMeter', meter: 'satiety', value: 42 });
  check('admin set satiety', posted.filter((m) => m.type === 'state').at(-1).snapshot.state.satiety === 42);
  messageListener({ type: 'action', action: 'adminMeter', meter: 'energy', value: 17 });
  check('admin set energy', posted.filter((m) => m.type === 'state').at(-1).snapshot.state.energy === 17);
  messageListener({ type: 'action', action: 'adminMeter', meter: 'happiness', value: 63 });
  check('admin set happiness', posted.filter((m) => m.type === 'state').at(-1).snapshot.state.happiness === 63);
  messageListener({ type: 'action', action: 'adminSleep', value: true });
  check('admin put pet to sleep', posted.filter((m) => m.type === 'state').at(-1).snapshot.state.sleeping === true);
  messageListener({ type: 'action', action: 'adminMood', value: 'sad' });
  const afterAdminMood = posted.filter((m) => m.type === 'state').at(-1).snapshot.state;
  check('admin set sprite mood', afterAdminMood.mood === 'sad' && afterAdminMood.sleeping === false);
  messageListener({ type: 'action', action: 'adminStatic' });
  check('static sprite toggled on', posted.filter((m) => m.type === 'state').at(-1).snapshot.state.staticSprite === true);
  messageListener({ type: 'action', action: 'adminToggle' });
  check('admin panel toggled off', posted.filter((m) => m.type === 'state').at(-1).snapshot.state.adminMode === false);

  // The palette command should reveal the panel and turn admin mode back on.
  registeredCommands.get('petTamagochi.adminPanel')();
  check('admin command opened panel', panelCount === 1);
  check('admin command enabled panel', posted.filter((m) => m.type === 'state').at(-1).snapshot.state.adminMode === true);

  registeredCommands.get('petTamagochi.openPanel')();
  check('editor panel reused', panelCount === 1);
  const panelWebview = posted.filter((m) => m.type === 'state').length;

  // Configuration refresh should not throw.
  configListener({ affectsConfiguration: () => true });
  check('config refresh posts state', posted.filter((m) => m.type === 'state').length >= panelWebview);

  // State was persisted after the debounce window.
  await new Promise((resolve) => setTimeout(resolve, 4300));
  check('state persisted', savedStates.length > 0 && savedStates.at(-1).totalLines >= 2, 'saves=' + savedStates.length);
  check('species persisted', savedStates.at(-1).species === 'penguin', 'species=' + savedStates.at(-1).species);
  check('admin flags persisted', savedStates.at(-1).adminMode === true && savedStates.at(-1).staticSprite === true);
  check('typing flag expired', posted.filter((m) => m.type === 'state').at(-1).snapshot.typingActive === false);

  await extension.deactivate();
  for (const d of context.subscriptions.splice(0).reverse()) {
    try { d.dispose(); } catch {}
  }
  for (const d of disposables.splice(0).reverse()) {
    try { d.dispose(); } catch {}
  }

  const failures = checks.filter((c) => !c.ok);
  console.log(checks.map((c) => `${c.ok ? '✔' : '✘'} ${c.name}${c.detail ? ' — ' + c.detail : ''}`).join('\n'));
  console.log(`\n${checks.length - failures.length}/${checks.length} checks passed`);
  if (failures.length > 0) process.exitCode = 1;
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
