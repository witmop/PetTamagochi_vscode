import * as vscode from 'vscode';

function nonce(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let value = '';
  for (let index = 0; index < 32; index += 1) {
    value += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  }
  return value;
}

/**
 * The webview is intentionally a single static document. All game state is
 * pushed from the extension host with postMessage; the page itself never gets
 * access to Node, the filesystem or VS Code APIs.
 */
export function renderPetHtml(webview: vscode.Webview, extensionUri: vscode.Uri): string {
  const media = vscode.Uri.joinPath(extensionUri, 'media');
  const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(media, 'main.css'));
  const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(media, 'main.js'));
  const scriptNonce = nonce();
  const csp = [
    "default-src 'none'",
    `img-src ${webview.cspSource} data:`,
    `style-src ${webview.cspSource} 'unsafe-inline'`,
    `font-src ${webview.cspSource}`,
    `script-src 'nonce-${scriptNonce}'`,
  ].join('; ');

  return /* html */ `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="${csp}" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="${styleUri}" />
  <title>Питомец</title>
</head>
<body>
  <svg class="svg-defs" aria-hidden="true" focusable="false">
    <defs>
      <symbol id="i-food" viewBox="0 0 16 16">
        <path fill="#f6f2df" d="M8 2 3 6v6h10V6L8 2Z" />
        <path fill="#2b2438" d="M8 1 2 6v7h12V6L8 1Zm0 2.4L12 6v5H4V6l4-2.6Z" />
        <path fill="#2b2438" d="M6 9h4v4H6z" />
        <rect x="7" y="4" width="1" height="1" fill="#fff" />
      </symbol>
      <symbol id="i-bolt" viewBox="0 0 16 16">
        <path fill="#ffe066" d="M9 1 3 9h4l-1 6 7-9H8l1-5Z" />
        <path fill="#2b2438" d="M10 0 2 10h4l-1 6 8-10H9l1-6Zm-1 2-1 5h4l-4 5 1-5H5l4-5Z" />
      </symbol>
      <symbol id="i-heart" viewBox="0 0 16 16">
        <path fill="#ff7aa2" d="M8 14 2 8.4C-.5 5.4 2.5 1 6 3.3L8 5l2-1.7c3.5-2.3 6.5 2.1 4 5.1L8 14Z" />
        <path fill="#2b2438" d="m8 15 7-6.7C18.2 4.8 14.3-1 10 1.9L8 3.3 6 1.9C1.7-1-2.2 4.8 1 8.3L8 15Zm0-2.7L2.2 7.1C-.1 4.7 2.7 1.3 5.3 3L8 5l2.7-2c2.6-1.7 5.4 1.7 3.1 4.1L8 12.3Z" />
      </symbol>
      <symbol id="i-moon" viewBox="0 0 16 16">
        <path fill="#b9c7ff" d="M11 1a7 7 0 1 0 4 10A6 6 0 0 1 11 1Z" />
        <path fill="#2b2438" d="M12 0a8 8 0 1 0 3 15 7 7 0 0 1-3-15Zm-2 2a6 6 0 1 1 1 11A6 6 0 0 0 10 2Z" />
      </symbol>
      <symbol id="i-paw" viewBox="0 0 16 16">
        <path fill="currentColor" d="M5 2a2 2 0 0 1 2 2c0 1.2-.8 2-2 2S3 5.2 3 4a2 2 0 0 1 2-2Zm6 0a2 2 0 0 1 2 2c0 1.2-.8 2-2 2s-2-.8-2-2a2 2 0 0 1 2-2ZM2 7a2 2 0 0 1 2 2c0 1.2-.8 2-2 2s-2-.8-2-2a2 2 0 0 1 2-2Zm12 0a2 2 0 0 1 2 2c0 1.2-.8 2-2 2s-2-.8-2-2a2 2 0 0 1 2-2Z" transform="translate(-1 0)" />
        <path fill="currentColor" d="M8 7c2.5 0 5 2.6 5 5.2 0 1.7-1.4 2.8-3 2.2a5.7 5.7 0 0 0-4 0c-1.6.6-3-.5-3-2.2C3 9.6 5.5 7 8 7Z" />
      </symbol>
      <symbol id="i-chart" viewBox="0 0 16 16">
        <path fill="currentColor" d="M2 12h2V7H2v5Zm4 0h2V3H6v9Zm4 0h2V9h-2v3Zm4 0h2V5h-2v7Z" />
      </symbol>
      <symbol id="i-gear" viewBox="0 0 16 16">
        <path fill="currentColor" d="M7 1h2l.4 2.1c.5.2.9.4 1.3.7l2-.7 1 2-1.5 1.5c.1.5.1 1 0 1.5l1.5 1.5-1 2-2-.7c-.4.3-.8.5-1.3.7L9 14H7l-.4-2.1a6 6 0 0 1-1.3-.7l-2 .7-1-2 1.5-1.5a5 5 0 0 1 0-1.5L2.3 5.4l1-2 2 .7c.4-.3.8-.5 1.3-.7L7 1Zm1 4.5A2.5 2.5 0 1 0 8 10a2.5 2.5 0 0 0 0-5Z" />
      </symbol>
      <symbol id="i-clock" viewBox="0 0 16 16">
        <path fill="currentColor" d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 2a5 5 0 1 1 0 10A5 5 0 0 1 8 3Zm-.5 2v3.5l2.8 1.6.7-1.2-2.5-1.4V5h-1Z" />
      </symbol>
      <symbol id="i-swap" viewBox="0 0 16 16">
        <path fill="currentColor" d="M2 3h9V1l4 3-4 3V5H2V3Zm12 10H5v2l-4-3 4-3v2h9v2Z" />
      </symbol>
      <symbol id="i-admin" viewBox="0 0 16 16">
        <path fill="currentColor" d="M8 0 1 3v5c0 4 3 7 7 8 4-1 7-4 7-8V3L8 0Zm0 2.2 5 1.9V8c0 2.9-2 5.1-5 5.9C5 13.1 3 10.9 3 8V4.1l5-1.9Z" />
        <path fill="currentColor" d="M7 4h2v5H7V4Zm0 6h2v2H7v-2Z" />
      </symbol>
      <symbol id="i-coin" viewBox="0 0 16 16">
        <path fill="#2b2438" d="M5 0h6v2h3v3h2v6h-2v3h-3v2H5v-2H2v-3H0V5h2V2h3z" />
        <path fill="#ffd166" d="M5 2h6v2h3v8h-3v2H5v-2H2V4h3z" />
        <path fill="#af601f" d="M8 4h2v8H6v-2h2V7H6V5h2z" />
      </symbol>
      <symbol id="item-bow" viewBox="0 0 24 16">
        <path fill="#2b2438" d="M0 2h5v2h4v2h6V4h4V2h5v12h-5v-2h-4v-2H9v2H5v2H0z" />
        <path fill="#ff7aa2" d="M2 4h3v2h4v4H5v2H2zm20 0h-3v2h-4v4h4v2h3z" />
        <path fill="#ffe1ec" d="M10 7h4v3h-4z" />
      </symbol>
      <symbol id="item-beanie" viewBox="0 0 24 16">
        <path fill="#2b2438" d="M9 0h6v4h4v2h2v5h3v5H0v-5h3V6h2V4h4z" />
        <path fill="#a8e6cf" d="M10 1h4v3h-4zM6 6h12v2h2v4H4V8h2z" />
        <path fill="#63c17e" d="M2 12h20v2H2zM9 7h2v4H9zm4 0h2v4h-2z" />
      </symbol>
      <symbol id="item-wizard-hat" viewBox="0 0 24 16">
        <path fill="#2b2438" d="M13 0h7v4h-4v5h3v3h5v4H0v-4h5V9h3V5h3V2h2z" />
        <path fill="#a697eb" d="M13 2h5v1h-4v7h3v3h5v1H2v-1h5v-3h3V6h2V4h1z" />
        <path fill="#ffd166" d="M11 8h2v2h2v2h-2v2h-2v-2H9v-2h2z" />
      </symbol>
    </defs>
  </svg>

  <main class="app" id="app" data-mood="idle" data-motion="auto" data-species="mochi" data-admin="false" data-static="false" data-typing="false">
    <header class="topbar">
      <div class="identity">
        <span class="pet-name" id="petName">Моти</span>
        <span class="pet-title" id="petTitle">Малыш</span>
      </div>
      <div class="level-chip" title="Уровень питомца">Lv.<span id="level">1</span></div>
      <button type="button" class="shop-chip" id="shopBtn" title="Магазин питомца" aria-label="Магазин питомца. Монеты: 0">
        <svg class="icon" aria-hidden="true"><use href="#i-coin"></use></svg>
        <span id="coinBalance">0</span>
      </button>
    </header>

    <section class="scene" id="scene" aria-label="Комната питомца">
      <div class="stars" aria-hidden="true">
        <span class="star s1"></span><span class="star s2"></span><span class="star s3"></span>
        <span class="star s4"></span><span class="star s5"></span><span class="star s6"></span>
        <span class="star s7"></span><span class="star s8"></span>
      </div>
      <div class="moon" aria-hidden="true">
        <svg viewBox="0 0 24 24" shape-rendering="crispEdges">
          <path fill="#d8ddff" d="M13 2h4v2h2v2h2v10h-2v2h-2v2H9v-2H5v-2H3V9h2V7h2V5h6V2Z" />
          <path fill="#aeb8e8" d="M9 6h2v2h2v2h-2v2H9v2H7v-2H5V9h2V7h2V6Z" />
          <path fill="#f4f6ff" d="M13 4h2v2h2v6h-2v2h-2V4Z" />
        </svg>
      </div>
      <div class="hills" aria-hidden="true"></div>

      <div class="speech" id="speech" aria-live="polite">
        <span id="speechText">Привет! Я буду есть твой код и успешные сборки.</span>
      </div>

      <div class="pet-area" id="petArea">
        <div class="pet-shadow" aria-hidden="true"></div>
        <button type="button" class="pet-sprite" id="petSprite" data-mood="idle" data-species="mochi" aria-label="Погладить питомца"></button>
        <div class="code-fx" id="codeFx" aria-hidden="true"></div>
        <div class="crown" id="crown" aria-hidden="true">
          <svg viewBox="0 0 24 14" shape-rendering="crispEdges">
            <path fill="#ffd166" d="M2 2h3v6H2V2Zm5 2h3v4H7V4Zm5-4h3v8h-3V0Zm5 4h3v4h-3V4Zm5-2h3v6h-3V2ZM2 10h22v3H2v-3Z" />
            <path fill="#ff9f43" d="M5 0h1v2H5V0Zm8 0h1v2h-1V0Zm8 0h1v2h-1V0Z" />
            <circle cx="3" cy="1" r="1" fill="#ff7aa2" />
            <circle cx="12" cy="0" r="1" fill="#7ee8fa" />
            <circle cx="21" cy="1" r="1" fill="#ff7aa2" />
          </svg>
        </div>
        <svg class="pet-accessory" id="petAccessory" viewBox="0 0 24 16" shape-rendering="crispEdges" aria-hidden="true" hidden>
          <use id="petAccessoryArt"></use>
        </svg>
        <div class="zzz" id="zzz" aria-hidden="true"><span>Z</span><span>z</span><span>z</span></div>
      </div>

      <div class="ground" aria-hidden="true">
        <div class="grass"></div>
        <div class="plant">
          <svg viewBox="0 0 32 44" shape-rendering="crispEdges">
            <path fill="#8a5a44" d="M11 28h10v12H11z" />
            <path fill="#a86c50" d="M12 28h8v2h-8z" />
            <path fill="#3f8f5f" d="M13 25h6v7h-6zM8 17h5v10H8zM19 14h5v13h-5zM4 8h6v11H4zM22 7h6v9h-6z" />
            <path fill="#63c17e" d="M5 8h4v9H5zM23 8h4v7h-4zM9 18h3v7H9zM20 15h3v9h-3zM14 18h4v5h-4z" />
            <path fill="#2b6b47" d="M14 3h4v6h-4zM10 5h4v5h-4zM19 4h4v5h-4z" />
          </svg>
        </div>
        <div class="bowl" id="bowl" aria-hidden="true">
          <span class="food-ball f1"></span><span class="food-ball f2"></span><span class="food-ball f3"></span>
          <svg viewBox="0 0 48 22" shape-rendering="crispEdges">
            <path fill="#2b2438" d="M5 6h38v4H5V6Zm4 4h30v4H9v-4Zm4 4h22v3H13v-3Z" />
            <path fill="#f07f9e" d="M7 7h34v3H7V7Z" />
            <path fill="#c96382" d="M10 10h28v3H10v-3Z" />
            <path fill="#ffc2d2" d="M10 7h10v2H10V7Z" />
            <path fill="#2b2438" d="M9 17h30v2H9z" />
          </svg>
        </div>
      </div>

      <div class="fx-layer" id="fx" aria-hidden="true"></div>
    </section>

    <section class="meters" aria-label="Показатели питомца">
      <div class="meter meter-satiety">
        <div class="meter-head">
          <svg class="icon" aria-hidden="true"><use href="#i-food"></use></svg>
          <span class="meter-label">Сытость</span>
          <span class="meter-value" id="satietyValue">78%</span>
        </div>
        <div class="meter-track" id="satietyTrack" role="progressbar" aria-label="Сытость" aria-valuemin="0" aria-valuemax="100" aria-valuenow="78">
          <div class="meter-fill" id="satietyBar"></div>
        </div>
      </div>
      <div class="meter meter-energy">
        <div class="meter-head">
          <svg class="icon" aria-hidden="true"><use href="#i-bolt"></use></svg>
          <span class="meter-label">Энергия</span>
          <span class="meter-value" id="energyValue">86%</span>
        </div>
        <div class="meter-track" id="energyTrack" role="progressbar" aria-label="Энергия" aria-valuemin="0" aria-valuemax="100" aria-valuenow="86">
          <div class="meter-fill" id="energyBar"></div>
        </div>
      </div>
      <div class="meter meter-happiness">
        <div class="meter-head">
          <svg class="icon" aria-hidden="true"><use href="#i-heart"></use></svg>
          <span class="meter-label">Настроение</span>
          <span class="meter-value" id="happinessValue">74%</span>
        </div>
        <div class="meter-track" id="happinessTrack" role="progressbar" aria-label="Настроение" aria-valuemin="0" aria-valuemax="100" aria-valuenow="74">
          <div class="meter-fill" id="happinessBar"></div>
        </div>
      </div>
    </section>

    <div class="xp-row">
      <span class="xp-label">Опыт</span>
      <div class="xp-track" id="xpTrack" role="progressbar" aria-label="Опыт" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <div class="xp-fill" id="xpBar"></div>
      </div>
      <span class="xp-text" id="xpText">0 / 60</span>
    </div>

    <section class="actions" aria-label="Действия">
      <button type="button" class="action-btn" id="feedBtn">
        <svg class="icon" aria-hidden="true"><use href="#i-food"></use></svg>
        <span class="action-label">Покормить</span>
        <span class="snack-badge" id="snackCount" aria-label="Вкусняшек">2</span>
      </button>
      <button type="button" class="action-btn" id="petBtn">
        <svg class="icon" aria-hidden="true"><use href="#i-paw"></use></svg>
        <span class="action-label">Погладить</span>
      </button>
      <button type="button" class="action-btn" id="sleepBtn" aria-pressed="false">
        <svg class="icon" aria-hidden="true"><use href="#i-moon"></use></svg>
        <span class="action-label" id="sleepLabel">Спать</span>
      </button>
    </section>

    <footer class="footer">
      <span class="hint" id="hint">Ест код и успешные сборки</span>
      <section class="admin-panel" id="adminPanel" aria-label="Админ-панель питомца">
        <div class="admin-title">Админ-панель <span>(временно)</span></div>
        <form class="admin-progress" id="adminProgress">
          <label class="admin-row">
            <span>Уровень</span>
            <input type="number" id="adminLevel" min="1" max="99" step="1" value="1" required />
          </label>
          <label class="admin-row">
            <span>Монеты</span>
            <input type="number" id="adminCoins" min="0" max="1000000000" step="1" value="0" required />
          </label>
          <div class="admin-row">
            <button type="submit" class="admin-btn">Применить</button>
          </div>
          <output id="adminProgressStatus" role="status"></output>
        </form>
        <label class="admin-row">
          <span>Сытость</span>
          <input type="range" id="adminSatiety" min="0" max="100" value="78" />
          <output id="adminSatietyValue">78</output>
        </label>
        <label class="admin-row">
          <span>Энергия</span>
          <input type="range" id="adminEnergy" min="0" max="100" value="86" />
          <output id="adminEnergyValue">86</output>
        </label>
        <label class="admin-row">
          <span>Настроение</span>
          <input type="range" id="adminHappiness" min="0" max="100" value="74" />
          <output id="adminHappinessValue">74</output>
        </label>
        <div class="admin-row">
          <span>Сон</span>
          <button type="button" class="admin-btn" id="adminSleep">Уложить / разбудить</button>
        </div>
        <label class="admin-row">
          <span>Настроение спрайта</span>
          <select id="adminMood">
            <option value="idle">обычное</option>
            <option value="happy">счастливое</option>
            <option value="eating">ест</option>
            <option value="sleeping">спит</option>
            <option value="sad">грустное</option>
            <option value="loving">ласка</option>
          </select>
        </label>
        <label class="admin-check">
          <input type="checkbox" id="adminStatic" />
          <span>Статичный спрайт (клик всё ещё гладит)</span>
        </label>
      </section>

      <div class="footer-actions">
        <button type="button" class="icon-btn" id="adminBtn" title="Админ-панель" aria-label="Админ-панель">
          <svg class="icon" aria-hidden="true"><use href="#i-admin"></use></svg>
        </button>
        <button type="button" class="icon-btn" id="speciesBtn" title="Сменить персонажа" aria-label="Сменить персонажа">
          <svg class="icon" aria-hidden="true"><use href="#i-swap"></use></svg>
        </button>
        <button type="button" class="icon-btn" id="statsBtn" title="Статистика" aria-label="Статистика">
          <svg class="icon" aria-hidden="true"><use href="#i-chart"></use></svg>
        </button>
        <button type="button" class="icon-btn" id="settingsBtn" title="Настройки" aria-label="Настройки">
          <svg class="icon" aria-hidden="true"><use href="#i-gear"></use></svg>
        </button>
      </div>
    </footer>
  </main>

  <script nonce="${scriptNonce}" src="${scriptUri}"></script>
</body>
</html>`;
}
