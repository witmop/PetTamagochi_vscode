'use strict';
/**
 * Repository hygiene check for the Quality CI.
 *
 * It inspects only tracked files: secrets-like names, generated directories,
 * oversized blobs and leftover merge conflict markers. This is an auxiliary
 * check — the meaningful behaviour is covered by unit tests and the smoke test.
 */

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const BAD_NAMES = new Set(['.env', 'id_rsa', 'id_ed25519']);
const BAD_SUFFIXES = new Set(['.pyc', '.p12', '.pfx', '.pem', '.key', '.vsix']);
const BAD_DIRECTORIES = new Set([
  'node_modules',
  'out',
  '.vscode-test',
  '__pycache__',
  '.pytest_cache',
  '.venv',
  'venv',
  'reports',
]);
const TEXT_SUFFIXES = new Set([
  '.ts',
  '.js',
  '.json',
  '.md',
  '.yml',
  '.yaml',
  '.css',
  '.html',
  '.svg',
  '.txt',
  '.xml',
]);
const LIMIT_BYTES = 5 * 1024 * 1024;

let files;
try {
  const buffer = execFileSync('git', ['ls-files', '-z']);
  files = buffer.toString('utf8').split('\0').filter(Boolean);
} catch (error) {
  console.error(`[hygiene] Не удалось получить список файлов Git: ${error.message}`);
  process.exit(1);
}

const problems = [];
for (const file of files) {
  const parts = file.split('/');
  const base = parts[parts.length - 1];
  const suffix = path.extname(base).toLowerCase();

  if (BAD_NAMES.has(base)) {
    problems.push(`секретоподобное имя файла: ${file}`);
  }
  if (BAD_SUFFIXES.has(suffix)) {
    problems.push(`запрещённое расширение ${suffix}: ${file}`);
  }
  const badDirectory = parts.find((part) => BAD_DIRECTORIES.has(part));
  if (badDirectory) {
    problems.push(`сгенерированная или служебная папка ${badDirectory}: ${file}`);
  }

  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    continue;
  }
  if (stat.size > LIMIT_BYTES) {
    problems.push(`файл больше 5 МБ (${(stat.size / 1024 / 1024).toFixed(1)} МБ): ${file}`);
  }
  if (stat.size < 512 * 1024 && TEXT_SUFFIXES.has(suffix)) {
    const text = fs.readFileSync(file, 'utf8');
    if (/^(<<<<<<< |=======$|>>>>>>> )/m.test(text)) {
      problems.push(`маркеры конфликта Git: ${file}`);
    }
  }
}

console.log(`[hygiene] Проверено файлов под контролем версий: ${files.length}`);
if (problems.length > 0) {
  for (const problem of problems) {
    console.error(`[FAIL] ${problem}`);
  }
  console.error(`[hygiene] Найдено проблем: ${problems.length}`);
  process.exitCode = 1;
} else {
  console.log('[PASS] Секреты, сгенерированные папки, большие файлы и маркеры конфликтов не найдены.');
}
