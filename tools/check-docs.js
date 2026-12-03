'use strict';
/**
 * Checks the mandatory submission documents for the AI Engineering Lab 2026
 * project. This is not a behaviour test: it only makes sure the declaration and
 * submission form are present and honest, so a forgotten TODO cannot slip into
 * the final run.
 */

const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
let failed = false;

function check(label, condition, detail) {
  console.log(`${condition ? '[PASS]' : '[FAIL]'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!condition) {
    failed = true;
  }
}

function read(file) {
  try {
    return fs.readFileSync(path.join(root, file), 'utf8');
  } catch {
    return null;
  }
}

const ai = read('AI_MODELS.md');
check('AI_MODELS.md существует', ai !== null);
if (ai !== null) {
  const match = ai.match(/^\*\*Статус:\*\*\s*(.+?)\s*$/m);
  const status = match ? match[1].trim() : '';
  check(
    'статус декларации ИИ заполнен',
    status === 'ИСПОЛЬЗОВАЛ' || status === 'НЕ ИСПОЛЬЗОВАЛ',
    status || 'строка статуса не найдена',
  );
  check('в декларации нет строки-заглушки', !ai.includes('| ЗАПОЛНИТЬ |'));
  if (status === 'ИСПОЛЬЗОВАЛ') {
    const rows = ai
      .split('\n')
      .filter((line) => line.startsWith('|'))
      .filter((line) => !line.includes('---'))
      .filter((line) => !/^\|\s*Точное название модели/.test(line));
    check('в декларации перечислена хотя бы одна модель', rows.length >= 1, `${rows.length} строк`);
  }
}

const submission = read('SUBMISSION.md');
check('SUBMISSION.md существует', submission !== null);
if (submission !== null) {
  check('в SUBMISSION.md не осталось TODO', !/\bTODO\b/.test(submission));
  check(
    'в SUBMISSION.md есть ссылки на оба workflow',
    submission.includes('01-quality.yml') && submission.includes('02-project.yml'),
  );
}

const readme = read('README.md');
check('README.md существует', readme !== null);
if (readme !== null) {
  check('README.md описывает Quality CI', readme.includes('Quality CI'));
  check('README.md описывает Project CI', readme.includes('Project CI'));
}

if (failed) {
  console.error('[docs] Обязательные документы заполнены не полностью.');
  process.exitCode = 1;
} else {
  console.log('[docs] Обязательные документы на месте и заполнены.');
}
