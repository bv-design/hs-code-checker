/**
 * HS Code Checker — Application Logic
 * Checks HS codes against EU sanctions database (Reg. 833/2014)
 * and provides a direct link to Alta.ru for secondary verification.
 */

/* ── Utilities ──────────────────────────────────────────────── */

/**
 * Normalize raw user input: strip spaces, dashes, dots; keep digits only.
 * @param {string} raw
 * @returns {string}
 */
function normalizeCode(raw) {
  return raw.replace(/[\s\-\.]/g, '').replace(/\D/g, '');
}

/**
 * Search SANCTIONS_DB by progressively shorter prefixes (10 → 4 digits).
 * @param {string} code — normalized 4–10 digit string
 * @returns {{ key: string, data: object }|null}
 */
function findInDB(code) {
  for (let len = Math.min(code.length, 10); len >= 4; len--) {
    const key = code.slice(0, len);
    if (SANCTIONS_DB[key]) return { key, data: SANCTIONS_DB[key] };
  }
  return null;
}

/**
 * Build all candidate prefixes for display / Alta.ru step list.
 * @param {string} code
 * @returns {string[]}
 */
function getPrefixes(code) {
  const result = [];
  for (let l = Math.min(code.length, 10); l >= 4; l--) result.push(code.slice(0, l));
  return result;
}

/* ── CSS class helpers ──────────────────────────────────────── */
const TYPE_CARD_CLASS  = { export: 'r-export', import: 'r-import', transit: 'r-transit', sale: 'r-sale' };
const TYPE_LABEL_CLASS = { export: 'rl-export', import: 'rl-import', transit: 'rl-transit', sale: 'rl-sale' };

/* ── HTML builders ──────────────────────────────────────────── */

function buildEUBlock(code, match) {
  if (!match) {
    return `
      <div class="source-card">
        <div class="card-header">
          <span class="hs-code-badge">${code}</span>
          <span class="src-tag src-tag-eu">Reg. (EU) 833/2014</span>
          <span class="status-badge status-clean">Не найден в базе</span>
        </div>
        <div class="card-body">
          <p style="font-size:.85rem;color:var(--text-2);line-height:1.55;margin-bottom:.75rem">
            Код отсутствует во встроенной базе санкций ЕС. Рекомендуется выполнить ручную проверку:
          </p>
          <a class="source-link" href="https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A32014R0833" target="_blank" rel="noopener">
            Regulation (EU) No 833/2014 — EUR-Lex ↗
          </a>
        </div>
      </div>`;
  }

  const { key, data } = match;
  const cnt = data.restrictions.length;
  const hasExport  = data.restrictions.some(r => r.type === 'export');
  const hasTransit = data.restrictions.some(r => r.type === 'transit');

  const matchNote = key !== code
    ? `<div class="match-note">Совпадение по подгруппе ${key} (введено: ${code})</div>`
    : '';

  const statusBadge = cnt === 0
    ? `<span class="status-badge status-clean">Ограничений не найдено</span>`
    : `<span class="status-badge status-blocked">Ограничений: ${cnt}</span>`;

  let body;
  if (cnt === 0) {
    body = `<p class="clean-msg">✓ Код не фигурирует в актуальных санкционных перечнях ЕС.</p>`;
  } else {
    const metrics = `
      <div class="metrics">
        <div class="metric">
          <div class="metric-val mv-red">${cnt}</div>
          <div class="metric-lbl">Ограничений</div>
        </div>
        <div class="metric">
          <div class="metric-val mv-red" style="font-size:.9rem">${hasExport ? 'Запрещён' : '—'}</div>
          <div class="metric-lbl">Экспорт в РФ</div>
        </div>
        <div class="metric">
          <div class="metric-val mv-amber" style="font-size:.9rem">${hasTransit ? 'Запрещён' : 'Нет'}</div>
          <div class="metric-lbl">Транзит через РФ</div>
        </div>
      </div>`;

    const items = data.restrictions.map(r => `
      <div class="restriction ${TYPE_CARD_CLASS[r.type] || 'r-export'}">
        <div class="r-label ${TYPE_LABEL_CLASS[r.type] || 'rl-export'}">${r.label}</div>
        <div class="r-text">${r.text}</div>
        <div class="r-article">${r.article}</div>
      </div>`).join('');

    body = metrics + items + `
      <a class="source-link" href="https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A32014R0833" target="_blank" rel="noopener">
        Regulation (EU) No 833/2014 — EUR-Lex ↗
      </a>`;
  }

  return `
    <div class="source-card">
      <div class="card-header">
        <span class="hs-code-badge">${code}</span>
        <span class="src-tag src-tag-eu">Reg. (EU) 833/2014</span>
        ${statusBadge}
      </div>
      <div class="card-body">
        <p class="goods-desc">${data.desc}</p>
        ${matchNote}
        ${body}
      </div>
    </div>`;
}

function buildAltaBlock(code) {
  const url      = `https://www.alta.ru/tnved/forbidden_codes/?searchString=${code}`;
  const prefixes = getPrefixes(code).slice(0, 4);
  const chips    = prefixes.map(p => `<code class="prefix-tag">${p}</code>`).join(' ');

  return `
    <div class="alta-panel">
      <div class="alta-header">
        <div class="alta-header-left">
          <span class="src-tag src-tag-ru">Alta.ru</span>
          <span style="font-size:.85rem;font-weight:500;color:var(--text-1)">Проверка на сайте</span>
        </div>
        <a class="alta-open-btn" href="${url}" target="_blank" rel="noopener">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M2 7h10M8 3l4 4-4 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          Открыть Alta.ru с кодом ${code}
        </a>
      </div>
      <div class="alta-body">
        <p class="alta-desc">
          Кнопка открывает Alta.ru с кодом, уже подставленным в строку поиска.
          На странице отображаются ограничения ЕС, США, Великобритании, Японии, Швейцарии и Канады
          — актуально на дату последнего обновления базы.
        </p>
        <div class="alta-steps">
          <div class="alta-step">
            <span class="step-num">1</span>
            Нажмите кнопку — откроется страница Alta.ru с кодом ${code} в поиске
          </div>
          <div class="alta-step">
            <span class="step-num">2</span>
            Проверьте совпадения по префиксам: ${chips}
          </div>
          <div class="alta-step">
            <span class="step-num">3</span>
            Просмотрите колонки «Страна», «Вид ограничения», «НПА» в таблице результатов
          </div>
        </div>
        <div class="alta-note">
          Alta.ru рендерит таблицу через JavaScript и закрыт по robots.txt — автоматический парсинг
          невозможен. Прямой переход в браузер пользователя — единственный надёжный способ проверки.
        </div>
      </div>
    </div>`;
}

function buildNotFound(code) {
  return `
    <div class="not-found-card">
      <div class="not-found-title">${code} — не найден во встроенной базе</div>
      <p class="not-found-text">
        Код не обнаружен ни по одному из префиксов (${getPrefixes(code).slice(0,4).join(', ')}).
        Выполните проверку вручную по официальным источникам:
      </p>
      <div class="ext-links">
        <a class="ext-link" href="https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A32014R0833" target="_blank" rel="noopener">
          Regulation (EU) No 833/2014 — EUR-Lex ↗
        </a>
        <a class="ext-link" href="https://www.alta.ru/tnved/forbidden_codes/?searchString=${code}" target="_blank" rel="noopener">
          Alta.ru — запрещённые коды ТН ВЭД ↗
        </a>
        <a class="ext-link" href="https://www.consilium.europa.eu/en/policies/sanctions/restrictive-measures-ukraine-crisis/" target="_blank" rel="noopener">
          Совет ЕС — санкции по Украине ↗
        </a>
      </div>
    </div>`;
}

/* ── Main check function ────────────────────────────────────── */

function checkCode() {
  const raw  = document.getElementById('hsInput').value.trim();
  const area = document.getElementById('resultArea');

  if (!raw) return;

  const code = normalizeCode(raw);

  if (code.length < 4) {
    area.innerHTML = `<div class="error-msg">Введите не менее 4 цифр кода ТН ВЭД.</div>`;
    return;
  }

  const match = findInDB(code);

  // Always show both blocks; Alta block is always present
  area.innerHTML = buildEUBlock(code, match) + buildAltaBlock(code);

  // Smooth scroll to results on mobile
  if (window.innerWidth < 640) {
    area.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

/* ── Helper: set example code and run check ─────────────────── */
function setCode(code) {
  document.getElementById('hsInput').value = code;
  checkCode();
}

/* ── Keyboard support ───────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('hsInput');

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') checkCode();
  });

  // Auto-format: allow only digits, max 10
  input.addEventListener('input', () => {
    const pos   = input.selectionStart;
    const clean = input.value.replace(/\D/g, '').slice(0, 10);
    input.value = clean;
    // Restore cursor
    const newPos = Math.min(pos, clean.length);
    input.setSelectionRange(newPos, newPos);
  });

  // Check code from URL param: ?code=8482500009
  const params = new URLSearchParams(window.location.search);
  const urlCode = params.get('code');
  if (urlCode) {
    input.value = normalizeCode(urlCode);
    checkCode();
  }
});
