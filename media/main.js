(function () {
  'use strict';

  const vscode = acquireVsCodeApi();
  const byId = (id) => document.getElementById(id);

  const app = byId('app');
  const scene = byId('scene');
  const sprite = byId('petSprite');
  const petName = byId('petName');
  const petTitle = byId('petTitle');
  const level = byId('level');
  const speech = byId('speech');
  const speechText = byId('speechText');
  const crown = byId('crown');
  const accessory = byId('petAccessory');
  const accessoryArt = byId('petAccessoryArt');
  const shopBtn = byId('shopBtn');
  const coinBalance = byId('coinBalance');
  const bowl = byId('bowl');
  const foodBalls = Array.from(document.querySelectorAll('.food-ball'));
  const snackCount = byId('snackCount');
  const feedBtn = byId('feedBtn');
  const petBtn = byId('petBtn');
  const sleepBtn = byId('sleepBtn');
  const sleepLabel = byId('sleepLabel');
  const adminBtn = byId('adminBtn');
  const adminProgress = byId('adminProgress');
  const adminLevel = byId('adminLevel');
  const adminCoins = byId('adminCoins');
  const adminProgressStatus = byId('adminProgressStatus');
  const adminSatiety = byId('adminSatiety');
  const adminEnergy = byId('adminEnergy');
  const adminHappiness = byId('adminHappiness');
  const adminSatietyValue = byId('adminSatietyValue');
  const adminEnergyValue = byId('adminEnergyValue');
  const adminHappinessValue = byId('adminHappinessValue');
  const adminSleep = byId('adminSleep');
  const adminMood = byId('adminMood');
  const adminStatic = byId('adminStatic');
  const speciesBtn = byId('speciesBtn');
  const statsBtn = byId('statsBtn');
  const settingsBtn = byId('settingsBtn');
  const hint = byId('hint');
  const fxLayer = byId('fx');
  const codeFx = byId('codeFx');
  const xpBar = byId('xpBar');
  const xpText = byId('xpText');
  const xpTrack = byId('xpTrack');

  const meters = {
    satiety: {
      value: byId('satietyValue'),
      bar: byId('satietyBar'),
      track: byId('satietyTrack'),
      root: document.querySelector('.meter-satiety'),
    },
    energy: {
      value: byId('energyValue'),
      bar: byId('energyBar'),
      track: byId('energyTrack'),
      root: document.querySelector('.meter-energy'),
    },
    happiness: {
      value: byId('happinessValue'),
      bar: byId('happinessBar'),
      track: byId('happinessTrack'),
      root: document.querySelector('.meter-happiness'),
    },
  };

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const phrases = {
    idle: [
      'Что пишем сегодня?',
      'Я слежу за твоим кодом. В хорошем смысле.',
      'Ещё немного строк — и будет вкусняшка.',
      'Не забудь сохранить файл. И меня покормить.',
      'Твой код пахнет приключениями.',
      'Я верю: этот баг уже почти побеждён.',
      'Можно я посмотрю, что ты пишешь?',
    ],
    happy: [
      'Мур-мур! Отличный день для рефакторинга.',
      'Столько вкусных сборок!',
      'Я горжусь тобой. И немного собой.',
      'Настроение — зелёный тест!',
      'Ещё чуть-чуть, и я стану легендой.',
    ],
    eating: [
      'Ням-ням-ням…',
      'Строки кода — мои любимые макароны.',
      'Ещё одну успешную компиляцию, пожалуйста.',
      'Хрум! Этот код хорошо прожарился.',
      'Спасибо, было очень вкусно.',
    ],
    sleeping: [
      'Z-z-z…',
      'Я не сплю. Я медитирую на код.',
      'Тише… во сне я вижу зелёные тесты.',
      'Разбуди меня, когда будешь писать код.',
    ],
    sad: [
      'Погладишь меня? Мне правда грустно…',
      'Пожалуйста, погладь меня. Мне не хватает тепла.',
      'Мне нужно одно поглаживание — и я снова улыбнусь.',
      'Я не сердись, просто прошу ласки. Мур?',
    ],
    loving: [
      'Мур-мур-мур…',
      'Ты лучший программист на свете. Я проверял.',
      'Ещё раз погладь, пожалуйста.',
      'Тёплые ладошки — лучшая награда.',
    ],
  };

  const penguinPhrases = {
    idle: [
      'Что пишем сегодня? Я уже на льдине.',
      'Кра! Я слежу за твоим кодом.',
      'Ещё немного строк — и будет рыбка.',
      'Не забудь сохранить файл. И меня покормить.',
      'На льдине тепло, когда ты рядом.',
      'Я верю: этот баг уже почти побеждён.',
      'Покажи, что ты пишешь? Кра!',
    ],
    happy: [
      'Кра-кра! Отличный день для рефакторинга.',
      'Столько вкусных сборок!',
      'Я горжусь тобой. И немного собой.',
      'Настроение — зелёный тест!',
      'Ещё чуть-чуть, и я стану легендой.',
    ],
    eating: [
      'Ням-ням-ням…',
      'Строки кода — мои любимые макароны.',
      'Ещё одну успешную компиляцию, пожалуйста.',
      'Хрум! Этот код хорошо прожарился.',
      'Спасибо, было очень вкусно. Кра!',
    ],
    sleeping: [
      'Z-z-z…',
      'Я не сплю. Я медитирую на код.',
      'Тише… во сне я вижу зелёные тесты.',
      'Разбуди меня, когда будешь писать код.',
    ],
    sad: [
      'Погладишь меня? Я замёрз без ласки. Кра.',
      'Пожалуйста, погладь меня. Даже пингвину нужно тепло.',
      'Мне грустно, но одно поглаживание согреет лучше рыбки.',
      'Кра… я прошу обнимашку, а не рыбку.',
    ],
    loving: [
      'Кра-кра-кра…',
      'Ты лучший программист на свете. Я проверял.',
      'Ещё раз погладь, пожалуйста.',
      'Тёплые ладошки — лучшая награда.',
    ],
  };

  const moodLabels = {
    idle: 'Питомец в порядке',
    happy: 'Питомец счастлив',
    eating: 'Питомец ест',
    sleeping: 'Питомец спит',
    sad: 'Питомец грустит',
    loving: 'Питомец мурчит',
  };

  let snapshot = null;
  let editingLevel = false;
  let editingCoins = false;
  let currentMood = '';
  let speechLockUntil = 0;
  let speechTimer = 0;
  let lastPhrase = '';
  let lastPetClickAt = 0;
  let codeChewTimer = 0;
  let codeCleanupTimer = 0;

  function motionAllowed() {
    return app.dataset.motion !== 'off';
  }

  function applyMotionMode(mode) {
    if (!mode || mode === 'auto') {
      app.dataset.motion = reducedMotionQuery.matches ? 'off' : 'auto';
    } else if (mode === 'on') {
      app.dataset.motion = 'off';
    } else {
      // Explicitly enabled animations must ignore the OS media query.
      app.dataset.motion = 'force';
    }
    if (!motionAllowed()) {
      clearCodeEffects();
    }
  }

  function pickPhrase(mood) {
    const current =
      snapshot && snapshot.state && snapshot.state.species === 'penguin'
        ? penguinPhrases
        : phrases;
    const list = current[mood] || current.idle || phrases.idle;
    if (list.length === 1) {
      return list[0];
    }
    let phrase = list[0];
    for (let attempt = 0; attempt < 8; attempt += 1) {
      phrase = list[Math.floor(Math.random() * list.length)];
      if (phrase !== lastPhrase) {
        break;
      }
    }
    lastPhrase = phrase;
    return phrase;
  }

  function showSpeech(text, duration, lock) {
    if (!text) {
      return;
    }
    speechText.textContent = text;
    speech.classList.add('is-changing');
    window.setTimeout(() => speech.classList.remove('is-changing'), 60);
    if (lock) {
      speechLockUntil = Date.now() + duration;
    }
    window.clearTimeout(speechTimer);
    speechTimer = window.setTimeout(() => {
      speechLockUntil = 0;
      if (snapshot) {
        showSpeech(pickPhrase(snapshot.displayMood), 8_000, false);
      }
    }, duration);
  }

  function showMoodPhrase(mood, force) {
    if (!force && Date.now() < speechLockUntil) {
      return;
    }
    showSpeech(pickPhrase(mood), 8_000, false);
  }

  function setMeter(name, rawValue) {
    const value = Math.max(0, Math.min(100, Number(rawValue) || 0));
    const meter = meters[name];
    const rounded = Math.round(value);
    meter.bar.style.width = value + '%';
    meter.value.textContent = rounded + '%';
    meter.track.setAttribute('aria-valuenow', String(rounded));
    meter.track.setAttribute('aria-valuetext', rounded + '%');
    meter.root.classList.toggle('is-low', value < 25);
  }

  function renderState(data) {
    if (!data || !data.state) {
      return;
    }

    const previousMood = currentMood;
    const previousSleeping = snapshot ? snapshot.state.sleeping : false;
    snapshot = data;
    const state = data.state;
    const mood = data.displayMood || 'idle';
    currentMood = mood;

    applyMotionMode(data.settings && data.settings.reducedMotion);
    app.dataset.mood = mood;
    const species = state.species === 'penguin' ? 'penguin' : 'mochi';
    app.dataset.species = species;
    app.dataset.levelTier = state.level >= 20 ? 'legend' : state.level >= 10 ? 'senior' : 'junior';
    app.dataset.unhappy = state.happiness < 30 ? 'true' : 'false';
    app.dataset.admin = String(Boolean(state.adminMode));
    app.dataset.static = String(Boolean(state.staticSprite));
    app.dataset.typing = String(Boolean(data.typingActive));
    if (!state.adminMode) {
      editingLevel = false;
      editingCoins = false;
      adminProgressStatus.textContent = '';
    }
    if (!editingLevel) {
      adminLevel.value = String(state.level);
    }
    if (!editingCoins) {
      adminCoins.value = String(state.coins);
    }
    adminSatiety.value = String(Math.round(state.satiety));
    adminEnergy.value = String(Math.round(state.energy));
    adminHappiness.value = String(Math.round(state.happiness));
    adminSatietyValue.textContent = String(Math.round(state.satiety));
    adminEnergyValue.textContent = String(Math.round(state.energy));
    adminHappinessValue.textContent = String(Math.round(state.happiness));
    adminStatic.checked = Boolean(state.staticSprite);
    adminMood.value = state.sleeping ? 'sleeping' : state.mood;
    app.classList.toggle('sleeping', Boolean(state.sleeping));
    if (state.sleeping) {
      clearCodeEffects();
    } else if (state.staticSprite) {
      sprite.classList.remove('is-code-eating');
    }

    sprite.dataset.mood = mood;
    sprite.dataset.species = species;
    sprite.setAttribute(
      'aria-label',
      state.sleeping
        ? 'Питомец спит. Нажмите, чтобы разбудить и погладить.'
        : 'Погладить питомца ' + state.name,
    );

    petName.textContent = state.name;
    petTitle.textContent = data.title || 'Малыш';
    level.textContent = String(state.level);
    coinBalance.textContent = formatNumber(state.coins);
    shopBtn.setAttribute('aria-label', 'Магазин питомца. Монеты: ' + coinBalance.textContent);

    setMeter('satiety', state.satiety);
    setMeter('energy', state.energy);
    setMeter('happiness', state.happiness);

    const xpPercent = Math.max(0, Math.min(100, Number(data.xpPercent) || 0));
    xpBar.style.width = xpPercent + '%';
    xpTrack.setAttribute('aria-valuenow', String(Math.round(xpPercent)));
    xpTrack.setAttribute('aria-valuetext', Math.round(xpPercent) + '%');
    xpText.textContent = Math.floor(state.xp) + ' / ' + data.xpToNext;

    snackCount.textContent = String(state.snacks);
    feedBtn.disabled = state.snacks <= 0 || state.sleeping;
    feedBtn.title =
      state.snacks <= 0
        ? 'Вкусняшки закончились. Напиши код, чтобы заработать ещё.'
        : state.sleeping
          ? 'Питомец спит. Разбуди его, чтобы покормить.'
          : 'Покормить питомца (осталось ' + state.snacks + ')';
    snackCount.setAttribute('aria-label', 'Вкусняшек: ' + state.snacks);

    sleepLabel.textContent = state.sleeping ? 'Разбудить' : 'Спать';
    sleepBtn.setAttribute('aria-pressed', state.sleeping ? 'true' : 'false');
    sleepBtn.title = state.sleeping ? 'Разбудить питомца' : 'Уложить питомца спать';

    const asleep = state.sleeping || mood === 'sleeping';
    crown.classList.toggle('is-hidden', state.level < 5 || asleep || Boolean(state.equippedItem));
    accessory.toggleAttribute('hidden', asleep || !state.equippedItem);
    if (state.equippedItem) {
      accessoryArt.setAttribute('href', '#item-' + state.equippedItem);
    } else {
      accessoryArt.removeAttribute('href');
    }

    const visibleFood = state.snacks <= 0 ? 0 : Math.min(3, Math.ceil(state.snacks / 3));
    foodBalls.forEach((ball, index) => ball.classList.toggle('visible', index < visibleFood));
    bowl.classList.toggle('empty', state.snacks <= 0);

    hint.textContent = state.sleeping
      ? 'Тише… питомец спит и восстанавливает энергию'
      : state.snacks <= 0
        ? 'Напиши код, чтобы заработать вкусняшку'
        : formatNumber(state.totalLines) + ' строк · ' + formatNumber(state.totalBuilds) + ' сборок';

    scene.setAttribute('aria-label', 'Комната питомца. ' + (moodLabels[mood] || moodLabels.idle));

    if (previousMood !== mood) {
      if (!previousMood) {
        showMoodPhrase(mood, true);
      } else if (!previousSleeping || !state.sleeping) {
        showMoodPhrase(mood, false);
      }
    } else if (state.sleeping && !previousSleeping) {
      showMoodPhrase('sleeping', false);
    }
  }

  function formatNumber(value) {
    try {
      return Number(value || 0).toLocaleString('ru-RU');
    } catch {
      return String(value || 0);
    }
  }

  function playEffects(kind) {
    if (!motionAllowed() || !kind) {
      return;
    }
    if (kind === 'celebrate') {
      spawnConfetti();
    } else if (kind === 'hearts' || kind === 'pet') {
      spawnHearts();
    } else if (kind === 'sad') {
      spawnRain();
    } else if (kind === 'shake') {
      shake(feedBtn);
    }
  }

  function clearCodeEffects() {
    window.clearTimeout(codeChewTimer);
    window.clearTimeout(codeCleanupTimer);
    codeFx.replaceChildren();
    sprite.classList.remove('is-code-eating');
  }

  function playCodeEffects(codePreview) {
    if (!Array.isArray(codePreview) || codePreview.length === 0 ||
        !motionAllowed() || document.hidden || !snapshot || snapshot.state.sleeping ||
        codeFx.hasChildNodes()) {
      return;
    }

    const paths = [[-94, -38], [90, -48], [84, 25]];
    const fragments = codePreview.slice(0, paths.length);
    const flightMs = 520;
    const intervalMs = 115;
    codeFx.style.setProperty('--code-flight-time', flightMs + 'ms');

    fragments.forEach((text, index) => {
      const [x, y] = paths[index];
      const piece = document.createElement('span');
      piece.className = 'code-fragment';
      piece.textContent = text;
      piece.style.setProperty('--code-x', x + 'px');
      piece.style.setProperty('--code-y', y + 'px');
      piece.style.setProperty('--code-delay', index * intervalMs + 'ms');
      codeFx.appendChild(piece);
    });

    const lastArrival = flightMs + (fragments.length - 1) * intervalMs;
    const sparkle = document.createElement('span');
    sparkle.className = 'code-swallow-flash';
    sparkle.style.animationDelay = lastArrival - 40 + 'ms';
    codeFx.appendChild(sparkle);
    codeChewTimer = window.setTimeout(() => {
      if (!snapshot.state.staticSprite) {
        sprite.classList.add('is-code-eating');
      }
    }, flightMs - 165);
    codeCleanupTimer = window.setTimeout(clearCodeEffects, lastArrival + 260);
  }

  function spawnConfetti() {
    const colors = ['#ffd166', '#ff7aa2', '#7ee8fa', '#a8e6cf', '#c9b6ff'];
    for (let index = 0; index < 22; index += 1) {
      const piece = document.createElement('span');
      piece.className = 'confetti';
      piece.style.setProperty('--confetti-left', Math.random() * 100 + '%');
      piece.style.setProperty('--confetti-drift', Math.round((Math.random() - 0.5) * 90) + 'px');
      piece.style.setProperty('--confetti-delay', (Math.random() * 0.25).toFixed(2) + 's');
      piece.style.setProperty('--confetti-color', colors[index % colors.length]);
      fxLayer.appendChild(piece);
      window.setTimeout(() => piece.remove(), 1_700);
    }
  }

  function spawnHearts() {
    for (let index = 0; index < 7; index += 1) {
      const heart = document.createElement('span');
      heart.className = 'heart-fx';
      heart.style.setProperty('--heart-drift', Math.round((Math.random() - 0.5) * 80) + 'px');
      heart.style.setProperty('--heart-delay', (index * 0.055).toFixed(2) + 's');
      fxLayer.appendChild(heart);
      window.setTimeout(() => heart.remove(), 1_500);
    }
  }

  function spawnRain() {
    for (let index = 0; index < 12; index += 1) {
      const drop = document.createElement('span');
      drop.className = 'rain-fx';
      drop.style.setProperty('--drop-left', Math.random() * 100 + '%');
      drop.style.setProperty('--drop-delay', (Math.random() * 0.6).toFixed(2) + 's');
      fxLayer.appendChild(drop);
      window.setTimeout(() => drop.remove(), 1_700);
    }
  }

  function shake(element) {
    element.classList.remove('is-shaking');
    // Force a reflow so the animation can be retriggered.
    void element.offsetWidth;
    element.classList.add('is-shaking');
    window.setTimeout(() => element.classList.remove('is-shaking'), 450);
  }

  function postAction(action) {
    vscode.postMessage({ type: 'action', action: action });
  }

  feedBtn.addEventListener('click', () => {
    if (!snapshot) {
      return;
    }
    if (snapshot.state.snacks <= 0) {
      shake(feedBtn);
      showSpeech('Вкусняшки закончились. Напиши немного кода!', 4_000, true);
      return;
    }
    if (snapshot.state.sleeping) {
      showSpeech('Сначала разбуди меня, сонный я не жую.', 3_500, true);
      return;
    }
    postAction('feed');
  });

  petBtn.addEventListener('click', () => {
    const now = Date.now();
    if (now - lastPetClickAt < 350) {
      return;
    }
    lastPetClickAt = now;
    postAction('pet');
  });

  sprite.addEventListener('click', () => {
    const now = Date.now();
    if (now - lastPetClickAt < 350) {
      return;
    }
    lastPetClickAt = now;
    postAction('pet');
  });

  sleepBtn.addEventListener('click', () => {
    if (!snapshot) {
      return;
    }
    postAction('toggleSleep');
  });

  adminBtn.addEventListener('click', () => postAction('adminToggle'));
  adminLevel.addEventListener('input', () => {
    editingLevel = true;
    adminProgressStatus.textContent = '';
  });
  adminCoins.addEventListener('input', () => {
    editingCoins = true;
    adminProgressStatus.textContent = '';
  });
  adminProgress.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!snapshot?.state.adminMode || (!editingLevel && !editingCoins)) {
      return;
    }
    vscode.postMessage({
      type: 'action',
      action: 'adminProgress',
      level: editingLevel ? adminLevel.valueAsNumber : undefined,
      coins: editingCoins ? adminCoins.valueAsNumber : undefined,
    });
    editingLevel = false;
    editingCoins = false;
  });
  adminSleep.addEventListener('click', () => {
    const next = !snapshot?.state.sleeping;
    vscode.postMessage({ type: 'action', action: 'adminSleep', value: next });
  });
  adminMood.addEventListener('change', () => {
    vscode.postMessage({ type: 'action', action: 'adminMood', value: adminMood.value });
  });
  adminStatic.addEventListener('change', () => postAction('adminStatic'));

  function postAdminMeter(meter, input, output) {
    output.textContent = input.value;
    vscode.postMessage({
      type: 'action',
      action: 'adminMeter',
      meter,
      value: Number(input.value),
    });
  }

  adminSatiety.addEventListener('input', () =>
    postAdminMeter('satiety', adminSatiety, adminSatietyValue),
  );
  adminEnergy.addEventListener('input', () => postAdminMeter('energy', adminEnergy, adminEnergyValue));
  adminHappiness.addEventListener('input', () =>
    postAdminMeter('happiness', adminHappiness, adminHappinessValue),
  );

  statsBtn.addEventListener('click', () => postAction('stats'));
  shopBtn.addEventListener('click', () => postAction('shop'));
  speciesBtn.addEventListener('click', () => postAction('species'));
  settingsBtn.addEventListener('click', () => postAction('settings'));

  window.addEventListener('message', (event) => {
    const message = event.data;
    if (!message || typeof message.type !== 'string') {
      return;
    }
    if (message.type === 'state') {
      renderState(message.snapshot);
      playCodeEffects(message.codePreview);
    } else if (message.type === 'adminProgressResult' && snapshot?.state.adminMode) {
      adminProgressStatus.textContent = message.accepted ? 'Изменения применены.' : 'Проверь уровень и баланс.';
    } else if (message.type === 'reaction') {
      if (message.text) {
        showSpeech(message.text, message.duration || 6_500, true);
      }
      if (message.fx) {
        playEffects(message.fx);
      }
    }
  });

  document.addEventListener('visibilitychange', () => {
    app.classList.toggle('is-hidden', document.hidden);
    if (document.hidden) {
      clearCodeEffects();
    } else {
      vscode.postMessage({ type: 'refresh' });
    }
  });

  reducedMotionQuery.addEventListener('change', () => {
    if (snapshot) {
      applyMotionMode(snapshot.settings && snapshot.settings.reducedMotion);
    }
  });

  window.setInterval(() => {
    if (document.hidden || !snapshot || snapshot.state.sleeping) {
      return;
    }
    if (Date.now() < speechLockUntil) {
      return;
    }
    showMoodPhrase(snapshot.displayMood, false);
  }, 17_000);

  // Ask the host for the current state as soon as the page is ready.
  vscode.postMessage({ type: 'ready' });
})();
