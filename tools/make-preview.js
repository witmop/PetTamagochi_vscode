#!/usr/bin/env node
/**
 * Builds static preview pages from the real webview template so the screenshots
 * in the README cannot drift away from the extension UI.
 *
 * Without arguments both characters are generated:
 *   docs/preview.html          — mochi
 *   docs/preview-penguin.html  — penguin
 *
 * Run with: npm run preview
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src', 'ui', 'webviewContent.ts'), 'utf8');

const marker = 'return /* html */ `';
const start = source.indexOf(marker);
const end = source.lastIndexOf('`;');
if (start < 0 || end < 0) {
  throw new Error('Could not find the HTML template in webviewContent.ts');
}

const template = source.slice(start + marker.length, end);

const SPECIES = {
  mochi: {
    file: 'preview.html',
    speech: 'Успешная сборка! Ням-ням-ням. Спасибо за угощение!',
  },
  penguin: {
    file: 'preview-penguin.html',
    speech: 'Успешная сборка! Кра-кра! Спасибо за угощение!',
  },
};

function buildPreview(species) {
  const info = SPECIES[species];
  let html = template;

  html = html
    .replace(/\s*<meta http-equiv="Content-Security-Policy" content="\$\{csp\}" \/>\n/, '\n')
    .replace('${styleUri}', '../media/main.css')
    .replace(/\s*<script nonce="\$\{scriptNonce\}" src="\$\{scriptUri\}"><\/script>\n/, '\n');

  // Make the static preview show a happy, well-fed pet. The ids keep each
  // replacement scoped to a single element.
  html = html
    .replace(
      'data-mood="idle" data-motion="auto"',
      'data-mood="happy" data-motion="auto" data-level-tier="junior"',
    )
    .replace('id="petSprite" data-mood="idle"', 'id="petSprite" data-mood="happy"')
    .replace('Lv.<span id="level">1</span>', 'Lv.<span id="level">6</span>')
    .replace('Монеты: 0', 'Монеты: 30')
    .replace('id="coinBalance">0', 'id="coinBalance">30')
    .replace('class="crown" id="crown"', 'class="crown is-hidden" id="crown"')
    .replace('aria-hidden="true" hidden>\n          <use id="petAccessoryArt"></use>', 'aria-hidden="true">\n          <use id="petAccessoryArt" href="#item-bow"></use>')
    .replace(
      '<span class="pet-title" id="petTitle">Малыш</span>',
      '<span class="pet-title" id="petTitle">Джуниор</span>',
    )
    .replace(
      '<span id="speechText">Привет! Я буду есть твой код и успешные сборки.</span>',
      `<span id="speechText">${info.speech}</span>`,
    );

  if (species === 'penguin') {
    html = html.replaceAll('data-species="mochi"', 'data-species="penguin"');
  }

  function setMeter(id, value) {
    const bar = new RegExp(`(id="${id}Bar")([^>]*)></div>`);
    html = html.replace(bar, `$1$2 style="width:${value}%"></div>`);
    const valueText = new RegExp(`(id="${id}Value">)\\d+%`);
    html = html.replace(valueText, `$1${value}%`);
    const track = new RegExp(`(id="${id}Track"[^>]*aria-valuenow=")\\d+"`);
    html = html.replace(track, `$1${value}"`);
  }

  setMeter('satiety', 86);
  setMeter('energy', 72);
  setMeter('happiness', 91);

  html = html
    .replace('id="xpBar"></div>', 'id="xpBar" style="width:29%"></div>')
    .replace(
      /id="xpTrack"([^>]*)aria-valuenow="\d+"/,
      'id="xpTrack"$1aria-valuenow="29"',
    )
    .replace('id="xpText">0 / 60', 'id="xpText">47 / 160')
    .replace('aria-label="Вкусняшек">2', 'aria-label="Вкусняшек: 4">4')
    .replace('id="hint">Ест код и успешные сборки', 'id="hint">1 234 строк · 12 сборок')
    .replace('<span class="food-ball f1"></span>', '<span class="food-ball f1 visible"></span>')
    .replace('<span class="food-ball f2"></span>', '<span class="food-ball f2 visible"></span>');

  html = html.replace(
    '</head>',
    `  <style>
      :root {
        --vscode-sideBar-background: #171622;
        --vscode-foreground: #efecff;
        --vscode-descriptionForeground: #aaa4c4;
        --vscode-editorWidget-background: #27233b;
        --vscode-editorWidget-foreground: #f6f2ff;
        --vscode-button-secondaryBackground: #ece4d5;
        --vscode-button-secondaryForeground: #2b2438;
        --vscode-button-secondaryHoverBackground: #fff6e4;
        --vscode-toolbar-hoverBackground: #3a3555;
        --vscode-focusBorder: #ffd166;
        --vscode-editor-font-family: "Courier New", monospace;
      }
      html, body { background: #100f19; }
      .app { min-height: 720px; }
    </style>
  </head>`,
  );

  // Keep using a simple URI scheme in the static preview.
  html = html.replace(
    /<link rel="stylesheet" href="[^"]+" \/>/,
    '<link rel="stylesheet" href="../media/main.css" />',
  );

  const out = path.join(root, 'docs', info.file);
  fs.writeFileSync(out, html, 'utf8');
  console.log(`Wrote ${out}`);
}

const requested = process.argv[2];
if (requested && !SPECIES[requested]) {
  throw new Error(`Unknown species "${requested}". Use mochi or penguin.`);
}

fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
for (const species of requested ? [requested] : Object.keys(SPECIES)) {
  buildPreview(species);
}
