'use strict';
/**
 * Independent verification of the generated Project CI report.
 *
 * The simulator already exits with code 1 when an invariant fails, but this
 * second check proves that the observable artifact itself is complete and
 * self-consistent. It is intentionally separate from the generator so a broken
 * or half-written report cannot silently pass.
 */

const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const directory = path.resolve(root, process.argv[2] || 'reports/life-week');
let failed = false;

function check(label, condition, detail) {
  console.log(`${condition ? '[PASS]' : '[FAIL]'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!condition) {
    failed = true;
  }
}

const requiredFiles = ['report.json', 'report.md', 'index.html'];
for (const file of requiredFiles) {
  const full = path.join(directory, file);
  const exists = fs.existsSync(full);
  const size = exists ? fs.statSync(full).size : 0;
  check(`${file} создан и не пуст`, exists && size > 200, exists ? `${size} байт` : 'файл отсутствует');
}

let report = null;
try {
  report = JSON.parse(fs.readFileSync(path.join(directory, 'report.json'), 'utf8'));
} catch (error) {
  check('report.json читается как JSON', false, error.message);
}

if (report) {
  check('статус отчёта pass', report.status === 'pass', report.status);
  check('схема отчёта заполнена', report.schema === 1, String(report.schema));
  check(
    'сценарий и период присутствуют',
    Boolean(report.scenario && report.scenario.start && report.scenario.end && report.scenario.days > 0),
    report.scenario ? `${report.scenario.days} дней` : 'нет сценария',
  );
  check(
    'таймлайн содержит точки',
    Array.isArray(report.timeline) && report.timeline.length >= 10,
    Array.isArray(report.timeline) ? `${report.timeline.length} точек` : 'нет массива',
  );
  check(
    'дни агрегированы',
    Array.isArray(report.days) && report.days.length === report.scenario.days && report.days.every((day) => day.samples > 0),
    Array.isArray(report.days) ? `${report.days.length} дней` : 'нет массива',
  );
  check(
    'события записаны',
    Array.isArray(report.events) && report.events.length > 0,
    Array.isArray(report.events) ? `${report.events.length} событий` : 'нет массива',
  );
  check(
    'инварианты не пусты и все пройдены',
    Array.isArray(report.invariants) && report.invariants.length >= 8 && report.invariants.every((item) => item.ok && item.checked > 0),
    Array.isArray(report.invariants)
      ? `${report.invariants.filter((item) => item.ok).length}/${report.invariants.length}`
      : 'нет массива',
  );
  check(
    'итоговое состояние питомца присутствует',
    Boolean(report.summary && report.summary.final && Number.isFinite(report.summary.final.level)),
    report.summary && report.summary.final ? `Lv.${report.summary.final.level}` : 'нет данных',
  );
  check(
    'метры итогового состояния в диапазоне',
    Boolean(
      report.summary &&
        report.summary.final &&
        ['satiety', 'energy', 'happiness'].every(
          (key) => Number.isFinite(report.summary.final[key]) && report.summary.final[key] >= 0 && report.summary.final[key] <= 100,
        ),
    ),
    '0–100',
  );
}

if (failed) {
  console.error('[verify-report] Отчёт не прошёл проверку.');
  process.exitCode = 1;
} else {
  console.log('[verify-report] Отчёт полный, согласованный и готов к публикации.');
}
