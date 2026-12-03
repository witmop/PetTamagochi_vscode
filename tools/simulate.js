'use strict';
/**
 * Deterministic headless life simulation for the Project CI.
 *
 * The script reuses the real game engine from `out/core` — the same rules that
 * run inside the VS Code extension. It reads a scenario file, advances the pet
 * minute by minute, checks the important behaviour invariants and writes:
 *
 *   reports/life-week/report.json  — machine-readable data
 *   reports/life-week/report.md    — human-readable summary
 *   reports/life-week/index.html   — self-contained dashboard for GitHub Pages
 *
 * If any invariant fails the process exits with code 1, so the CI status is
 * honest instead of showing a green run over broken behaviour.
 */

process.env.TZ = 'UTC';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const CORE = path.join(ROOT, 'out', 'core');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const MINUTE_MS = MINUTE;

const EVENT_LABELS = {
  typing: 'Набор кода',
  buildSuccess: 'Успешная сборка',
  buildFailure: 'Неудачная сборка',
  feed: 'Кормление',
  pet: 'Поглаживание',
  sleep: 'Ручной сон',
  wake: 'Пробуждение',
  autoSleep: 'Автосон',
  autoWake: 'Автопробуждение',
};

const EVENT_COLORS = {
  typing: '#93c5fd',
  buildSuccess: '#6ee7b7',
  buildFailure: '#fb7185',
  feed: '#fbbf24',
  pet: '#f472b6',
  sleep: '#a78bfa',
  wake: '#a78bfa',
  autoSleep: '#a78bfa',
  autoWake: '#a78bfa',
};

const MOOD_COLORS = {
  happy: '#6ee7b7',
  idle: '#93c5fd',
  eating: '#fbbf24',
  sleeping: '#a78bfa',
  sad: '#fb7185',
  loving: '#f472b6',
};

const EVENT_TYPES = new Set(['typing', 'buildSuccess', 'buildFailure', 'feed', 'pet', 'sleep', 'wake']);

for (const file of ['types.js', 'engine.js', 'progression.js', 'species.js', 'achievements.js']) {
  if (!fs.existsSync(path.join(CORE, file))) {
    console.error('[simulate] Нет собранного игрового ядра. Выполните `npm run compile` или запускайте `npm run simulate`.');
    process.exit(1);
  }
}

const { createPetState } = require(path.join(CORE, 'types.js'));
const { advance, applyEvent } = require(path.join(CORE, 'engine.js'));
const { displayMood, moodLabel, titleForLevel, xpForNextLevel } = require(path.join(CORE, 'progression.js'));
const { speciesInfo } = require(path.join(CORE, 'species.js'));
const { achievementById } = require(path.join(CORE, 'achievements.js'));
const packageJson = require(path.join(ROOT, 'package.json'));

function arg(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

function fail(message) {
  console.error(`[simulate] ${message}`);
  process.exit(1);
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function iso(timestamp) {
  return new Date(timestamp).toISOString().replace('.000Z', 'Z');
}

function isoDate(timestamp) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

function utcMidnight(timestamp) {
  const date = new Date(timestamp);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function fmt(value) {
  if (!Number.isFinite(value)) {
    return '—';
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours} ч ${rest} мин` : `${rest} мин`;
}

function meters(state) {
  return {
    satiety: state.satiety,
    energy: state.energy,
    happiness: state.happiness,
    snacks: state.snacks,
  };
}

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function loadScenario(file) {
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`Не удалось прочитать сценарий ${file}: ${error.message}`);
  }

  if (!raw || typeof raw !== 'object') {
    fail('Сценарий должен быть JSON-объектом.');
  }
  if (!Array.isArray(raw.days) || raw.days.length === 0) {
    fail('В сценарии нужен непустой массив days.');
  }
  if (typeof raw.start !== 'string' || !Number.isFinite(Date.parse(raw.start))) {
    fail('Поле start должно быть ISO-датой, например 2026-03-02T09:00:00Z.');
  }
  if (raw.species !== undefined && raw.species !== 'mochi' && raw.species !== 'penguin') {
    fail('species должен быть mochi или penguin.');
  }

  const start = Date.parse(raw.start);
  const dayZero = utcMidnight(start);
  const days = raw.days.map((day, index) => {
    if (!day || !Array.isArray(day.events)) {
      fail(`День ${index + 1}: нужен массив events.`);
    }
    const dayStart = dayZero + index * DAY;
    const events = day.events.map((event, eventIndex) => {
      const where = `День ${index + 1}, событие ${eventIndex + 1}`;
      if (!event || !EVENT_TYPES.has(event.type)) {
        fail(`${where}: неизвестный тип события ${event && event.type}.`);
      }
      if (typeof event.time !== 'string' || !/^\d{2}:\d{2}$/.test(event.time)) {
        fail(`${where}: время должно быть в формате HH:MM.`);
      }
      const [hours, minutes] = event.time.split(':').map(Number);
      if (hours > 23 || minutes > 59) {
        fail(`${where}: некорректное время ${event.time}.`);
      }
      const t = dayStart + hours * HOUR + minutes * MINUTE;
      if (t < start) {
        fail(`${where}: событие раньше старта симуляции.`);
      }
      return {
        t,
        type: event.type,
        lines: Number.isFinite(event.lines) ? event.lines : 0,
        chars: Number.isFinite(event.chars) ? event.chars : 0,
        dayIndex: index,
      };
    });
    events.sort((a, b) => a.t - b.t);
    return {
      index,
      label: typeof day.label === 'string' && day.label.trim() ? day.label.trim() : `День ${index + 1}`,
      date: isoDate(dayStart),
      dayStart,
      events,
    };
  });

  const allEvents = days.flatMap((day) => day.events).sort((a, b) => a.t - b.t);
  if (allEvents.length === 0) {
    fail('В сценарии нет ни одного события.');
  }

  const lastDayStart = days[days.length - 1].dayStart;
  const end = Math.max(lastDayStart + 23 * HOUR + 30 * MINUTE, allEvents[allEvents.length - 1].t + 30 * MINUTE);

  return {
    raw,
    start,
    end,
    dayZero,
    days,
    allEvents,
    species: raw.species || 'mochi',
    petName: typeof raw.petName === 'string' && raw.petName.trim() ? raw.petName.trim() : 'Моти',
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Симуляция жизни питомца',
    description: typeof raw.description === 'string' ? raw.description : '',
  };
}

function createInvariants() {
  const definitions = [
    ['meters', 'Метры остаются в диапазоне 0–100'],
    ['never-dies', 'Питомец не умирает: значения не уходят в минус'],
    ['auto-sleep', 'Автосон наступает только при энергии около 30% и ниже'],
    ['auto-wake', 'Автопробуждение происходит при энергии около 80% и выше'],
    ['manual-sleep', 'Ручной сон разрешён только при энергии ниже 50%'],
    ['calm-sleep', 'Код, сборки, еда и поглаживания не будят питомца'],
    ['sleep-recovery', 'Сон восстанавливает энергию, но не сытость'],
    ['mood-pet', 'Настроение растёт только от поглаживания'],
  ];
  return definitions.map(([id, title]) => ({ id, title, ok: true, checked: 0, failures: [] }));
}

function check(invariants, id, condition, detail) {
  const invariant = invariants.find((item) => item.id === id);
  if (!invariant) {
    return;
  }
  invariant.checked += 1;
  if (!condition) {
    invariant.ok = false;
    if (invariant.failures.length < 5) {
      invariant.failures.push(detail);
    }
  }
}

function describeEvent(event) {
  switch (event.type) {
    case 'typing':
      return `${event.lines} строк, ${event.chars} символов`;
    case 'buildSuccess':
      return 'сборка прошла успешно';
    case 'buildFailure':
      return 'сборка завершилась ошибкой';
    case 'feed':
      return 'одна вкусняшка';
    case 'pet':
      return 'питомца погладили';
    case 'sleep':
      return 'попытка уложить питомца';
    case 'wake':
      return 'кнопка пробуждения';
    default:
      return '';
  }
}

function summarizeEffects(effects) {
  const parts = [];
  if (!effects) {
    return '—';
  }
  if (effects.slept) {
    parts.push('уснул');
  }
  if (effects.woke) {
    parts.push('проснулся');
  }
  if (effects.ate) {
    parts.push('поел');
  }
  if (effects.noSnacks) {
    parts.push('нет вкусняшек');
  }
  if (effects.sleepBlocked) {
    parts.push('сон отклонён');
  }
  if (effects.snackEarned) {
    parts.push(`+${effects.snackEarned} вкусняшек`);
  }
  if (effects.levelUps) {
    parts.push(`+${effects.levelUps} уровень`);
  }
  if (effects.achievements && effects.achievements.length > 0) {
    const titles = effects.achievements
      .map((id) => achievementById(id)?.title || id)
      .join(', ');
    parts.push(`достижения: ${titles}`);
  }
  return parts.length > 0 ? parts.join(', ') : '—';
}

function toPetEvent(event) {
  if (event.type === 'typing') {
    return { type: 'typing', lines: event.lines, chars: event.chars };
  }
  return { type: event.type };
}

function simulate(scenario) {
  const settings = { decayEnabled: true, maxLinesPerChange: 30 };
  const invariants = createInvariants();
  const eventsByMinute = new Map();
  for (const event of scenario.allEvents) {
    if (!eventsByMinute.has(event.t)) {
      eventsByMinute.set(event.t, []);
    }
    eventsByMinute.get(event.t).push(event);
  }

  let state = createPetState(scenario.petName, scenario.start, scenario.species);
  const minuteRecords = [];
  const eventLog = [];
  const sleepIntervals = [];
  let wasSleeping = state.sleeping;

  const logEvent = (entry) => {
    eventLog.push({
      t: entry.t,
      iso: iso(entry.t),
      type: entry.type,
      label: EVENT_LABELS[entry.type] || entry.type,
      accepted: entry.accepted,
      detail: entry.detail || '',
      effects: summarizeEffects(entry.effects),
      meters: meters(entry.after),
      mood: displayMood(entry.after, entry.t),
      level: entry.after.level,
      lines: entry.lines || 0,
      chars: entry.chars || 0,
    });
  };

  for (let t = scenario.start; t <= scenario.end; t += MINUTE_MS) {
    const before = state;
    const advanced = advance(before, t, settings);
    let after = advanced.state;
    const eventsHere = eventsByMinute.get(t) || [];
    const petHere = eventsHere.some((event) => event.type === 'pet');

    if (advanced.effects.slept) {
      check(
        invariants,
        'auto-sleep',
        before.energy <= 30.1,
        `${iso(t)}: энергия ${fmt(before.energy)} → автосон`,
      );
      logEvent({
        t,
        type: 'autoSleep',
        accepted: true,
        detail: `энергия ${fmt(before.energy)} → ${fmt(after.energy)}`,
        effects: advanced.effects,
        before,
        after,
      });
    }

    if (advanced.effects.woke) {
      const energyAtWake = Math.max(before.energy, after.energy);
      check(
        invariants,
        'auto-wake',
        energyAtWake >= 79.6,
        `${iso(t)}: энергия ${fmt(energyAtWake)} → автопробуждение`,
      );
      logEvent({
        t,
        type: 'autoWake',
        accepted: true,
        detail: `энергия ${fmt(before.energy)} → ${fmt(after.energy)}`,
        effects: advanced.effects,
        before,
        after,
      });
    }

    for (const event of eventsHere) {
      const pre = after;
      const result = applyEvent(after, toPetEvent(event), settings, t);
      after = result.state;
      const accepted =
        event.type === 'sleep'
          ? result.effects.slept
            ? true
            : result.effects.sleepBlocked
              ? false
              : null
          : event.type === 'wake'
            ? result.effects.woke
              ? true
              : null
            : event.type === 'feed'
              ? result.effects.ate
                ? true
                : result.effects.noSnacks
                  ? false
                  : null
              : true;

      if (event.type === 'sleep') {
        if (result.effects.slept) {
          check(
            invariants,
            'manual-sleep',
            pre.energy < 50,
            `${iso(t)}: принят ручной сон при энергии ${fmt(pre.energy)}`,
          );
        }
        if (result.effects.sleepBlocked) {
          check(
            invariants,
            'manual-sleep',
            pre.energy >= 50,
            `${iso(t)}: отклонён ручной сон при энергии ${fmt(pre.energy)}`,
          );
        }
      }

      if (event.type !== 'sleep' && event.type !== 'wake' && pre.sleeping) {
        check(
          invariants,
          'calm-sleep',
          after.sleeping === true,
          `${iso(t)}: событие ${event.type} разбудило спящего питомца`,
        );
      }

      logEvent({
        t,
        type: event.type,
        accepted,
        detail: describeEvent(event),
        effects: result.effects,
        before: pre,
        after,
        lines: event.lines,
        chars: event.chars,
      });
    }

    check(
      invariants,
      'meters',
      [after.satiety, after.energy, after.happiness].every(
        (value) => Number.isFinite(value) && value >= 0 && value <= 100,
      ),
      `${iso(t)}: метры вне диапазона (${fmt(after.satiety)}/${fmt(after.energy)}/${fmt(after.happiness)})`,
    );
    check(
      invariants,
      'never-dies',
      after.satiety >= 0 && after.energy >= 0 && after.happiness >= 0,
      `${iso(t)}: отрицательный метр`,
    );

    if (before.sleeping && after.sleeping && eventsHere.length === 0) {
      check(
        invariants,
        'sleep-recovery',
        after.energy >= before.energy - 0.01 && after.satiety <= before.satiety + 0.01,
        `${iso(t)}: сон изменил энергию/сытость не по правилам`,
      );
    }

    const happinessRoseWithoutPet = after.happiness > before.happiness + 0.01 && !petHere;
    check(
      invariants,
      'mood-pet',
      !happinessRoseWithoutPet,
      `${iso(t)}: настроение выросло без поглаживания (${fmt(before.happiness)} → ${fmt(after.happiness)})`,
    );

    if (after.sleeping !== wasSleeping) {
      if (after.sleeping) {
        sleepIntervals.push({ start: t, end: null });
      } else {
        const open = sleepIntervals[sleepIntervals.length - 1];
        if (open && open.end === null) {
          open.end = t;
        }
      }
      wasSleeping = after.sleeping;
    }

    minuteRecords.push({ t, state: after });
    state = after;
  }

  const openInterval = sleepIntervals[sleepIntervals.length - 1];
  if (openInterval && openInterval.end === null) {
    openInterval.end = scenario.end;
  }

  return {
    settings,
    invariants,
    minuteRecords,
    eventLog,
    sleepIntervals: sleepIntervals.filter((interval) => interval.end > interval.start),
    finalState: state,
  };
}

function buildReport(scenario, simulation) {
  const { minuteRecords, eventLog, sleepIntervals, invariants, finalState } = simulation;
  const dayZero = scenario.dayZero;

  const days = scenario.days.map((day) => ({
    index: day.index,
    label: day.label,
    date: day.date,
    dayStart: day.dayStart,
    awakeMinutes: 0,
    sleepingMinutes: 0,
    samples: 0,
    sum: { satiety: 0, energy: 0, happiness: 0 },
    min: { satiety: 100, energy: 100, happiness: 100 },
    max: { satiety: 0, energy: 0, happiness: 0 },
    start: null,
    end: null,
    counts: {
      builds: 0,
      failures: 0,
      feeds: 0,
      pets: 0,
      manualSleeps: 0,
      blockedSleeps: 0,
      manualWakes: 0,
      autoSleeps: 0,
      autoWakes: 0,
      lines: 0,
    },
  }));

  for (const record of minuteRecords) {
    const index = Math.floor((record.t - dayZero) / DAY);
    const day = days[index];
    if (!day) {
      continue;
    }
    const state = record.state;
    day.samples += 1;
    if (state.sleeping) {
      day.sleepingMinutes += 1;
    } else {
      day.awakeMinutes += 1;
    }
    for (const key of ['satiety', 'energy', 'happiness']) {
      day.sum[key] += state[key];
      day.min[key] = Math.min(day.min[key], state[key]);
      day.max[key] = Math.max(day.max[key], state[key]);
    }
    if (!day.start) {
      day.start = meters(state);
    }
    day.end = meters(state);
  }

  for (const day of days) {
    if (day.samples === 0) {
      day.min = { satiety: 0, energy: 0, happiness: 0 };
      day.max = { satiety: 0, energy: 0, happiness: 0 };
    }
    day.avg = {
      satiety: round1(day.sum.satiety / Math.max(1, day.samples)),
      energy: round1(day.sum.energy / Math.max(1, day.samples)),
      happiness: round1(day.sum.happiness / Math.max(1, day.samples)),
    };
    delete day.sum;
  }

  for (const event of eventLog) {
    const index = Math.floor((event.t - dayZero) / DAY);
    const day = days[index];
    if (!day) {
      continue;
    }
    switch (event.type) {
      case 'buildSuccess':
        day.counts.builds += 1;
        break;
      case 'buildFailure':
        day.counts.failures += 1;
        break;
      case 'feed':
        if (event.accepted) {
          day.counts.feeds += 1;
        }
        break;
      case 'pet':
        day.counts.pets += 1;
        break;
      case 'sleep':
        if (event.accepted === true) {
          day.counts.manualSleeps += 1;
        } else if (event.accepted === false) {
          day.counts.blockedSleeps += 1;
        }
        break;
      case 'wake':
        if (event.accepted === true) {
          day.counts.manualWakes += 1;
        }
        break;
      case 'autoSleep':
        day.counts.autoSleeps += 1;
        break;
      case 'autoWake':
        day.counts.autoWakes += 1;
        break;
      case 'typing':
        day.counts.lines += event.lines;
        break;
      default:
        break;
    }
  }

  const moodMinutes = { idle: 0, happy: 0, eating: 0, sleeping: 0, sad: 0, loving: 0 };
  for (const record of minuteRecords) {
    moodMinutes[displayMood(record.state, record.t)] += 1;
  }

  const timeline = [];
  const eventMinutes = new Set(eventLog.map((event) => event.t));
  for (let index = 0; index < minuteRecords.length; index += 1) {
    const record = minuteRecords[index];
    const previous = index > 0 ? minuteRecords[index - 1].state : null;
    const transition = previous !== null && previous.sleeping !== record.state.sleeping;
    if (index % 10 === 0 || index === minuteRecords.length - 1 || transition || eventMinutes.has(record.t)) {
      timeline.push({
        t: record.t,
        iso: iso(record.t),
        satiety: record.state.satiety,
        energy: record.state.energy,
        happiness: record.state.happiness,
        sleeping: record.state.sleeping,
        mood: displayMood(record.state, record.t),
        level: record.state.level,
        snacks: record.state.snacks,
      });
    }
  }

  const passes = invariants.filter((invariant) => invariant.ok).length;
  const last = finalState;
  const counters = {
    lines: last.totalLines,
    chars: last.totalChars,
    builds: last.totalBuilds,
    failures: last.totalFailures,
    feeds: last.treatsEaten,
    pets: last.petsGiven,
    snacksEarned: last.snacksEarned,
    naps: last.naps,
    nightsCoded: last.nightsCoded,
    manualSleeps: eventLog.filter((event) => event.type === 'sleep' && event.accepted === true).length,
    blockedSleeps: eventLog.filter((event) => event.type === 'sleep' && event.accepted === false).length,
    manualWakes: eventLog.filter((event) => event.type === 'wake' && event.accepted === true).length,
    autoSleeps: eventLog.filter((event) => event.type === 'autoSleep').length,
    autoWakes: eventLog.filter((event) => event.type === 'autoWake').length,
    events: eventLog.length,
    levelsGained: last.level - 1,
    achievements: last.achievements.length,
  };

  const achievements = last.achievements.map((id) => {
    const entry = achievementById(id);
    return {
      id,
      title: entry?.title || id,
      description: entry?.description || '',
      icon: entry?.icon || '🏆',
    };
  });

  const species = speciesInfo(last.species);

  return {
    schema: 1,
    status: invariants.every((invariant) => invariant.ok) ? 'pass' : 'fail',
    generatedAt: new Date().toISOString(),
    generator: {
      name: 'tools/simulate.js',
      version: packageJson.version,
      commit: (process.env.GITHUB_SHA || '').slice(0, 7) || 'local',
    },
    scenario: {
      title: scenario.title,
      description: scenario.description,
      seed: scenario.raw.seed,
      start: iso(scenario.start),
      end: iso(scenario.end),
      days: scenario.days.length,
      species: scenario.species,
      petName: scenario.petName,
      path: path.relative(ROOT, scenarioPath),
    },
    settings: simulation.settings,
    summary: {
      days: scenario.days.length,
      minutes: minuteRecords.length,
      period: { start: iso(scenario.start), end: iso(scenario.end) },
      final: {
        name: last.name,
        species: last.species,
        speciesName: species.name,
        level: last.level,
        title: titleForLevel(last.level),
        xp: last.xp,
        xpToNext: xpForNextLevel(last.level),
        satiety: last.satiety,
        energy: last.energy,
        happiness: last.happiness,
        snacks: last.snacks,
        sleeping: last.sleeping,
        mood: displayMood(last, scenario.end),
        moodLabel: moodLabel(displayMood(last, scenario.end)),
        achievements,
      },
      counters,
      moodMinutes,
      invariants: {
        total: invariants.length,
        passed: passes,
        failed: invariants.length - passes,
      },
    },
    days,
    timeline,
    events: eventLog,
    sleepIntervals,
    moodMinutes,
    invariants,
    achievements,
  };
}

function renderMarkdown(report) {
  const { scenario, summary, days, invariants } = report;
  const lines = [];
  lines.push(`# ${scenario.title}`);
  lines.push('');
  if (scenario.description) {
    lines.push(scenario.description);
    lines.push('');
  }
  lines.push(`- **Питомец:** ${summary.final.name} (${summary.final.speciesName})`);
  lines.push(`- **Период:** ${summary.period.start} — ${summary.period.end}`);
  lines.push(`- **Дней:** ${summary.days}, минут: ${summary.minutes}`);
  lines.push(`- **Seed:** ${scenario.seed}`);
  lines.push(`- **Статус инвариантов:** ${summary.invariants.passed}/${summary.invariants.total} ${report.status === 'pass' ? '✅' : '❌'}`);
  lines.push('');
  lines.push('[Открыть HTML-дашборд](index.html) · [report.json](report.json)');
  lines.push('');
  lines.push('## Итог');
  lines.push('');
  lines.push('| Показатель | Значение |');
  lines.push('| --- | --- |');
  lines.push(`| Уровень | Lv.${summary.final.level} · ${summary.final.title} |`);
  lines.push(`| Опыт | ${fmt(summary.final.xp)} / ${summary.final.xpToNext} до следующего уровня |`);
  lines.push(`| Сытость | ${fmt(summary.final.satiety)}% |`);
  lines.push(`| Энергия | ${fmt(summary.final.energy)}% |`);
  lines.push(`| Настроение | ${fmt(summary.final.happiness)}% (${summary.final.moodLabel}) |`);
  lines.push(`| Вкусняшки | ${summary.final.snacks} |`);
  lines.push(`| Строк кода | ${summary.counters.lines} |`);
  lines.push(`| Сборки | ${summary.counters.builds} успешных, ${summary.counters.failures} неудачных |`);
  lines.push(`| Поглаживания | ${summary.counters.pets} |`);
  lines.push(`| Сон | ${summary.counters.autoSleeps} автоснов, ${summary.counters.manualSleeps} ручных, ${summary.counters.blockedSleeps} отклонено |`);
  lines.push(`| Пробуждения | ${summary.counters.autoWakes} автоматических, ${summary.counters.manualWakes} по кнопке |`);
  lines.push(`| Достижения | ${summary.counters.achievements} |`);
  lines.push('');
  lines.push('## Дни');
  lines.push('');
  lines.push('| День | Дата | Бодрствование | Сытость | Энергия | Настроение | Сборки | Забота | Сон |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const day of days) {
    const metersText = (key) => `${fmt(day.avg[key])} (${fmt(day.min[key])}–${fmt(day.max[key])})`;
    lines.push(
      `| ${day.label} | ${day.date} | ${formatDuration(day.awakeMinutes)} | ${metersText('satiety')} | ${metersText('energy')} | ${metersText('happiness')} | ${day.counts.builds}/${day.counts.failures} | ${day.counts.feeds} / ${day.counts.pets} | ${day.counts.autoSleeps}+${day.counts.manualSleeps} / ${day.counts.blockedSleeps} |`,
    );
  }
  lines.push('');
  lines.push('## Инварианты');
  lines.push('');
  lines.push('| Проверка | Результат | Проверок | Детали |');
  lines.push('| --- | --- | --- | --- |');
  for (const invariant of invariants) {
    const details = invariant.ok ? '—' : invariant.failures.join('; ');
    lines.push(`| ${invariant.title} | ${invariant.ok ? '✅' : '❌'} | ${invariant.checked} | ${details} |`);
  }
  lines.push('');
  lines.push('## События');
  lines.push('');
  lines.push('| Время | Событие | Детали | Итог | Сытость / Энергия / Настроение |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const event of report.events) {
    lines.push(
      `| ${event.iso} | ${event.label} | ${event.detail} | ${event.effects} | ${fmt(event.meters.satiety)} / ${fmt(event.meters.energy)} / ${fmt(event.meters.happiness)} |`,
    );
  }
  lines.push('');
  lines.push('## Достижения');
  lines.push('');
  if (report.achievements.length === 0) {
    lines.push('За неделю достижений нет.');
  } else {
    for (const achievement of report.achievements) {
      lines.push(`- ${achievement.icon} **${achievement.title}** — ${achievement.description}`);
    }
  }
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push(`Отчёт создан \`tools/simulate.js\` (${report.generator.name}) из сценария \`${scenario.path}\`.`);
  return lines.join('\n');
}

function renderChart(report, key, color, title) {
  const width = 920;
  const height = 196;
  const pad = { left: 46, right: 18, top: 20, bottom: 24 };
  const innerWidth = width - pad.left - pad.right;
  const innerHeight = height - pad.top - pad.bottom;
  const startMs = Date.parse(report.scenario.start);
  const endMs = Date.parse(report.scenario.end);
  const x = (t) => pad.left + ((t - startMs) / Math.max(1, endMs - startMs)) * innerWidth;
  const y = (value) => pad.top + (1 - value / 100) * innerHeight;
  const grid = [0, 25, 50, 75, 100]
    .map(
      (value) =>
        `<line x1="${pad.left}" y1="${y(value)}" x2="${width - pad.right}" y2="${y(value)}" class="grid"/>` +
        `<text x="${pad.left - 8}" y="${y(value) + 4}" text-anchor="end" class="axis">${value}</text>`,
    )
    .join('');
  const bands = report.sleepIntervals
    .map((interval) => {
      const left = x(interval.start);
      const right = x(interval.end);
      return `<rect x="${left.toFixed(1)}" y="${pad.top}" width="${Math.max(0, right - left).toFixed(1)}" height="${innerHeight}" class="sleep-band"/>`;
    })
    .join('');
  const points = report.timeline
    .map((point) => `${x(point.t).toFixed(1)},${y(point[key]).toFixed(1)}`)
    .join(' ');
  return [
    '<figure class="chart">',
    `<figcaption><span class="dot" style="background:${color}"></span>${esc(title)}</figcaption>`,
    `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">`,
    grid,
    bands,
    `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`,
    '</svg>',
    '</figure>',
  ].join('');
}

function renderTimelineStrip(report) {
  const width = 920;
  const height = 82;
  const pad = { left: 46, right: 18, top: 8, bottom: 18 };
  const innerWidth = width - pad.left - pad.right;
  const startMs = Date.parse(report.scenario.start);
  const endMs = Date.parse(report.scenario.end);
  const x = (t) => pad.left + ((t - startMs) / Math.max(1, endMs - startMs)) * innerWidth;
  const bands = report.sleepIntervals
    .map((interval) => {
      const left = x(interval.start);
      const right = x(interval.end);
      return `<rect x="${left.toFixed(1)}" y="10" width="${Math.max(0, right - left).toFixed(1)}" height="22" rx="2" class="sleep-band"/>`;
    })
    .join('');
  const ticks = report.events
    .filter((event) => event.type !== 'autoSleep' && event.type !== 'autoWake')
    .map(
      (event) =>
        `<line x1="${x(event.t).toFixed(1)}" x2="${x(event.t).toFixed(1)}" y1="40" y2="54" stroke="${EVENT_COLORS[event.type] || '#a78bfa'}" stroke-width="1.6" opacity="0.9"/>`,
    )
    .join('');
  const dayMarks = report.days
    .slice(1)
    .map((day) => {
      const t = day.dayStart;
      if (t <= startMs || t >= endMs) {
        return '';
      }
      return (
        `<line x1="${x(t).toFixed(1)}" x2="${x(t).toFixed(1)}" y1="6" y2="60" class="day-mark"/>` +
        `<text x="${(x(t) + 4).toFixed(1)}" y="72" class="axis">${esc(day.label)}</text>`
      );
    })
    .join('');
  const legend = [
    ['buildSuccess', 'сборка'],
    ['buildFailure', 'ошибка'],
    ['feed', 'еда'],
    ['pet', 'ласка'],
    ['typing', 'код'],
  ]
    .map(
      ([type, label]) =>
        `<span class="legend-item"><span class="legend-tick" style="background:${EVENT_COLORS[type]}"></span>${esc(label)}</span>`,
    )
    .join('');
  return [
    '<figure class="strip">',
    '<figcaption>Лента событий и сон <span class="legend">' + legend + '</span></figcaption>',
    `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Лента событий и периодов сна">`,
    bands,
    ticks,
    dayMarks,
    '</svg>',
    '</figure>',
  ].join('');
}

function renderMoodBars(report) {
  const total = Object.values(report.moodMinutes).reduce((sum, value) => sum + value, 0) || 1;
  return Object.entries(report.moodMinutes)
    .filter(([, minutes]) => minutes > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([mood, minutes]) => {
      const percent = (minutes / total) * 100;
      return [
        '<div class="mood-row">',
        `<span class="mood-name">${esc(moodLabel(mood))}</span>`,
        `<span class="mood-track"><span class="mood-fill" style="width:${percent.toFixed(1)}%;background:${MOOD_COLORS[mood] || '#93c5fd'}"></span></span>`,
        `<span class="mood-value">${Math.round(percent)}%</span>`,
        '</div>',
      ].join('');
    })
    .join('');
}

function renderHtml(report) {
  const { summary, days, scenario, generator } = report;
  const cards = [
    ['Уровень', `Lv.${summary.final.level}`, summary.final.title],
    ['Дней', String(summary.days), `${summary.minutes} минут`],
    ['Событий', String(summary.counters.events), `${summary.counters.builds} сборок`],
    ['Инварианты', `${summary.invariants.passed}/${summary.invariants.total}`, report.status === 'pass' ? 'все прошли' : 'есть ошибки'],
    ['Строк кода', String(summary.counters.lines), `${summary.counters.chars} символов`],
    ['Сборки', String(summary.counters.builds), `${summary.counters.failures} неудачных`],
    ['Вкусняшки', String(summary.final.snacks), `${summary.counters.feeds} съедено`],
    ['Достижения', String(summary.counters.achievements), 'за неделю'],
  ]
    .map(
      ([label, value, hint]) =>
        `<article class="card"><span class="card-label">${esc(label)}</span><strong>${esc(value)}</strong><span class="card-hint">${esc(hint)}</span></article>`,
    )
    .join('');

  const invariantRows = report.invariants
    .map(
      (invariant) => `
        <li class="invariant ${invariant.ok ? 'ok' : 'bad'}">
          <span class="invariant-mark">${invariant.ok ? '✅' : '❌'}</span>
          <span class="invariant-title">${esc(invariant.title)}</span>
          <span class="invariant-meta">${invariant.checked} проверок</span>
          ${invariant.ok ? '' : `<span class="invariant-detail">${esc(invariant.failures.join('; '))}</span>`}
        </li>`,
    )
    .join('');

  const dayRows = days
    .map((day) => {
      const cell = (key) => `${fmt(day.avg[key])} <span class="muted">(${fmt(day.min[key])}–${fmt(day.max[key])})</span>`;
      return `
        <tr>
          <td><strong>${esc(day.label)}</strong><br><span class="muted">${day.date}</span></td>
          <td>${formatDuration(day.awakeMinutes)}<br><span class="muted">сон ${formatDuration(day.sleepingMinutes)}</span></td>
          <td>${cell('satiety')}</td>
          <td>${cell('energy')}</td>
          <td>${cell('happiness')}</td>
          <td>${day.counts.builds} / <span class="bad">${day.counts.failures}</span></td>
          <td>${day.counts.feeds} / ${day.counts.pets}</td>
          <td>${day.counts.autoSleeps}+${day.counts.manualSleeps}<br><span class="muted">отказ ${day.counts.blockedSleeps}</span></td>
        </tr>`;
    })
    .join('');

  const eventRows = report.events
    .map(
      (event) => `
        <tr>
          <td class="nowrap">${event.iso.replace('T', ' ').replace('Z', '')}</td>
          <td><span class="badge" style="border-color:${EVENT_COLORS[event.type] || '#a78bfa'}">${esc(event.label)}</span></td>
          <td>${esc(event.detail)}</td>
          <td>${esc(event.effects)}</td>
          <td class="nowrap">${fmt(event.meters.satiety)} / ${fmt(event.meters.energy)} / ${fmt(event.meters.happiness)}</td>
        </tr>`,
    )
    .join('');

  const achievementCards = report.achievements.length
    ? report.achievements
        .map(
          (achievement) =>
            `<li><span class="achievement-icon">${achievement.icon}</span><span><strong>${esc(achievement.title)}</strong><br><span class="muted">${esc(achievement.description)}</span></span></li>`,
        )
        .join('')
    : '<li class="muted">За неделю достижений нет.</li>';

  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>${esc(scenario.title)} · отчёт Project CI</title>
<style>
  :root {
    --bg: #0f0d1a;
    --panel: #1b1830;
    --panel-2: #221e3c;
    --border: #312b52;
    --text: #ece9ff;
    --muted: #a9a3c9;
    --accent: #c4b5fd;
    --green: #6ee7b7;
    --red: #fb7185;
    --amber: #fbbf24;
    --pink: #f472b6;
    --blue: #93c5fd;
    --violet: #a78bfa;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: radial-gradient(circle at 20% 0%, #241f42 0, var(--bg) 46%);
    color: var(--text);
    font: 15px/1.55 "Segoe UI", system-ui, -apple-system, sans-serif;
  }
  .page { max-width: 1040px; margin: 0 auto; padding: 36px 20px 64px; }
  .hero { padding: 28px; border: 1px solid var(--border); border-radius: 22px; background: linear-gradient(135deg, #241f42, #171426 60%); }
  .eyebrow { margin: 0 0 8px; color: var(--accent); font-size: 12px; letter-spacing: .14em; text-transform: uppercase; }
  h1 { margin: 0 0 10px; font-size: clamp(26px, 4vw, 40px); line-height: 1.12; }
  .lead { margin: 0 0 18px; color: var(--muted); max-width: 780px; }
  .meta { display: flex; flex-wrap: wrap; gap: 8px 18px; color: var(--muted); font-size: 13px; }
  .meta strong { color: var(--text); font-weight: 600; }
  .status { display: inline-flex; align-items: center; gap: 8px; padding: 4px 12px; border-radius: 999px; font-size: 13px; font-weight: 600; }
  .status.pass { color: #052e1c; background: var(--green); }
  .status.fail { color: #3b0713; background: var(--red); }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin: 22px 0 30px; }
  .card { display: flex; flex-direction: column; gap: 2px; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--panel); }
  .card-label { color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: .08em; }
  .card strong { font-size: 26px; line-height: 1.1; }
  .card-hint { color: var(--muted); font-size: 12px; }
  section { margin-top: 34px; }
  h2 { margin: 0 0 14px; font-size: 20px; }
  .panel { padding: 18px; border: 1px solid var(--border); border-radius: 18px; background: var(--panel); }
  .chart, .strip { margin: 0 0 14px; padding: 14px 14px 8px; border: 1px solid var(--border); border-radius: 18px; background: var(--panel); }
  .chart figcaption, .strip figcaption { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; font-weight: 600; }
  .chart svg, .strip svg { display: block; width: 100%; height: auto; }
  .grid { stroke: #2c2749; stroke-width: 1; }
  .axis { fill: #8d87ac; font-size: 11px; }
  .sleep-band { fill: rgba(167, 139, 250, .14); }
  .day-mark { stroke: #453d6d; stroke-width: 1; stroke-dasharray: 3 4; }
  .dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
  .legend { display: inline-flex; flex-wrap: wrap; gap: 6px 12px; margin-left: auto; font-size: 12px; font-weight: 400; color: var(--muted); }
  .legend-item { display: inline-flex; align-items: center; gap: 5px; }
  .legend-tick { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
  .two-col { display: grid; grid-template-columns: 1.15fr .85fr; gap: 14px; }
  .invariants { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .invariant { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--panel-2); }
  .invariant.bad { border-color: rgba(251, 113, 133, .55); }
  .invariant-title { font-weight: 600; }
  .invariant-meta { margin-left: auto; color: var(--muted); font-size: 12px; }
  .invariant-detail { flex-basis: 100%; color: var(--red); font-size: 12px; }
  .mood-row { display: grid; grid-template-columns: 110px 1fr 44px; align-items: center; gap: 10px; margin-bottom: 9px; }
  .mood-name { color: var(--muted); font-size: 13px; }
  .mood-track { height: 10px; border-radius: 999px; background: #2a2547; overflow: hidden; }
  .mood-fill { display: block; height: 100%; border-radius: 999px; }
  .mood-value { text-align: right; font-variant-numeric: tabular-nums; font-size: 13px; }
  .table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 16px; background: var(--panel); }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 9px 12px; text-align: left; vertical-align: top; border-bottom: 1px solid #2a2547; }
  th { position: sticky; top: 0; background: var(--panel-2); color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: .07em; white-space: nowrap; }
  tr:last-child td { border-bottom: 0; }
  .bad { color: var(--red); }
  .muted { color: var(--muted); }
  .nowrap { white-space: nowrap; font-variant-numeric: tabular-nums; }
  .badge { display: inline-block; padding: 1px 8px; border: 1px solid var(--border); border-radius: 999px; font-size: 12px; white-space: nowrap; }
  .scroll { max-height: 440px; overflow-y: auto; }
  .achievements { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 10px; }
  .achievements li { display: flex; gap: 10px; padding: 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--panel-2); }
  .achievement-icon { font-size: 20px; line-height: 1.2; }
  footer { margin-top: 36px; padding-top: 18px; border-top: 1px solid var(--border); color: var(--muted); font-size: 12px; }
  footer a { color: var(--accent); }
  @media (max-width: 760px) {
    .two-col { grid-template-columns: 1fr; }
    .mood-row { grid-template-columns: 84px 1fr 40px; }
  }
</style>
</head>
<body>
<div class="page">
  <header class="hero">
    <p class="eyebrow">AI Engineering Lab 2026 · Project CI</p>
    <h1>${esc(scenario.title)}</h1>
    <p class="lead">${esc(scenario.description || 'Детерминированный прогон реального игрового движка расширения.')}</p>
    <div class="meta">
      <span class="status ${report.status}">${report.status === 'pass' ? 'Инварианты пройдены' : 'Есть нарушения'}</span>
      <span>Питомец: <strong>${esc(summary.final.name)}</strong> (${esc(summary.final.speciesName)})</span>
      <span>Период: <strong>${esc(summary.period.start.slice(0, 10))} — ${esc(summary.period.end.slice(0, 10))}</strong></span>
      <span>Seed: <strong>${esc(String(scenario.seed))}</strong></span>
      <span>Коммит: <strong>${esc(generator.commit)}</strong></span>
    </div>
  </header>

  <div class="cards">${cards}</div>

  <section>
    <h2>Как менялись метры</h2>
    <div class="panel">
      ${renderChart(report, 'energy', '#fbbf24', 'Энергия, %')}
      ${renderChart(report, 'satiety', '#6ee7b7', 'Сытость, %')}
      ${renderChart(report, 'happiness', '#f472b6', 'Настроение, %')}
      ${renderTimelineStrip(report)}
    </div>
  </section>

  <section class="two-col">
    <div>
      <h2>Проверенные инварианты</h2>
      <ul class="invariants">${invariantRows}</ul>
    </div>
    <div>
      <h2>Распределение настроения</h2>
      <div class="panel">${renderMoodBars(report)}</div>
    </div>
  </section>

  <section>
    <h2>Дни</h2>
    <div class="table-wrap">
      <table>
        <thead><tr><th>День</th><th>Бодрствование</th><th>Сытость</th><th>Энергия</th><th>Настроение</th><th>Сборки</th><th>Еда / ласка</th><th>Сон</th></tr></thead>
        <tbody>${dayRows}</tbody>
      </table>
    </div>
  </section>

  <section>
    <h2>События</h2>
    <div class="table-wrap scroll">
      <table>
        <thead><tr><th>Время</th><th>Событие</th><th>Детали</th><th>Итог</th><th>С / Э / Н</th></tr></thead>
        <tbody>${eventRows}</tbody>
      </table>
    </div>
  </section>

  <section>
    <h2>Достижения</h2>
    <ul class="achievements">${achievementCards}</ul>
  </section>

  <footer>
    Отчёт создан workflow <strong>Project CI</strong> скриптом <code>tools/simulate.js</code>
    из сценария <code>${esc(scenario.path)}</code>. Данные не готовились заранее: их
    сгенерировал реальный игровой движок расширения.<br>
    Сгенерировано: ${esc(report.generatedAt)} · версия ${esc(generator.version)} ·
    <a href="report.json">report.json</a> · <a href="report.md">report.md</a>
  </footer>
</div>
</body>
</html>`;
}

const scenarioPath = path.resolve(ROOT, arg('--scenario', 'sim/scenarios/week.json'));
const reportDir = path.resolve(ROOT, arg('--out', 'reports/life-week'));
const scenario = loadScenario(scenarioPath);
const simulation = simulate(scenario);
const report = buildReport(scenario, simulation);

fs.mkdirSync(reportDir, { recursive: true });
fs.writeFileSync(path.join(reportDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
fs.writeFileSync(path.join(reportDir, 'report.md'), `${renderMarkdown(report)}\n`, 'utf8');
fs.writeFileSync(path.join(reportDir, 'index.html'), renderHtml(report), 'utf8');

const { summary } = report;
console.log(`[simulate] Сценарий: ${scenario.title}`);
console.log(`[simulate] ${scenario.days.length} дней, ${summary.minutes} минут, ${summary.counters.events} событий`);
console.log(
  `[simulate] Итог: Lv.${summary.final.level} ${summary.final.title}, сытость ${fmt(summary.final.satiety)}, энергия ${fmt(summary.final.energy)}, настроение ${fmt(summary.final.happiness)}`,
);
console.log(`[simulate] Инварианты: ${summary.invariants.passed}/${summary.invariants.total}`);
console.log(`[simulate] Отчёты: ${path.relative(ROOT, reportDir)}/report.json, report.md, index.html`);

const failed = report.invariants.filter((invariant) => !invariant.ok);
if (failed.length > 0) {
  console.error('[simulate] Нарушения инвариантов:');
  for (const invariant of failed) {
    console.error(`  - ${invariant.title}: ${invariant.failures.join('; ')}`);
  }
  process.exitCode = 1;
}
