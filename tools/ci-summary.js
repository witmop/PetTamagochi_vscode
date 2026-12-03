'use strict';
/**
 * Builds a compact Markdown summary for the Quality CI step summary.
 * It reads the logs produced by `npm test` and `npm run smoke`, so the numbers
 * always come from the actual run instead of hard-coded constants.
 */

const fs = require('node:fs');

function parseUnit(file) {
  if (!file) {
    return null;
  }
  try {
    const text = fs.readFileSync(file, 'utf8');
    return {
      tests: (text.match(/ℹ tests (\d+)/) || [])[1] || '?',
      pass: (text.match(/ℹ pass (\d+)/) || [])[1] || '?',
      fail: (text.match(/ℹ fail (\d+)/) || [])[1] || '?',
    };
  } catch {
    return null;
  }
}

function parseSmoke(file) {
  if (!file) {
    return null;
  }
  try {
    const text = fs.readFileSync(file, 'utf8');
    const match = text.match(/(\d+)\/(\d+) checks passed/);
    return match ? `${match[1]}/${match[2]}` : null;
  } catch {
    return null;
  }
}

const [unitFile, smokeFile] = process.argv.slice(2);
const unit = parseUnit(unitFile);
const smoke = parseSmoke(smokeFile);
const sha = (process.env.GITHUB_SHA || 'local').slice(0, 7);

const lines = [
  '### Quality CI — сводка',
  '',
  `Коммит: \`${sha}\``,
  '',
  '| Проверка | Результат |',
  '| --- | --- |',
  '| Типы TypeScript | см. шаг «Type check» |',
  `| Юнит-тесты движка | ${unit ? `${unit.pass} passed / ${unit.fail} failed (всего ${unit.tests})` : 'лог не создан'} |`,
  `| Extension host smoke | ${smoke ? `${smoke} проверок пройдено` : 'лог не создан'} |`,
  '',
  'Полные логи и диагностические сообщения — в раскрывающихся шагах выше.',
  'Артефакт VSIX приложен к запуску.',
];

console.log(lines.join('\n'));
