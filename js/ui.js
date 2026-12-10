'use strict';
/* =========================================================
   Logistické impérium – dispečing (mapa, úlohy) a herná slučka
   ========================================================= */

const $ = sel => document.querySelector(sel);
const SVGNS = 'http://www.w3.org/2000/svg';

const UI = {
  paused: true,
  pausedBeforeModal: null,
  modal: null,
  lastHtml: {},
  hoverTask: null,
  lastFrame: 0,
  lastPanel: 0,
  mapCities: null
};

/* ================= JAZYK ================= */
const LANGS = [
  { id: 'sk', short: 'SK', name: 'Slovenčina' },
  { id: 'ru', short: 'RU', name: 'Русский' },
  { id: 'en', short: 'EN', name: 'English' }
];
function langPickerHtml() {
  return `<div class="lang-pick" role="group" aria-label="${L('Jazyk', 'Язык', 'Language')}"><span class="lang-globe">🌐</span>${LANGS.map(l =>
    `<button class="lang-btn ${LANG === l.id ? 'on' : ''}" data-lang="${l.id}" title="${l.name}">${l.short}</button>`).join('')}</div>`;
}
// lineárne SVG ikony pre hlavné menu (namiesto emoji – strohší, „firemný“ vzhľad)
const svgIco = d => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  play: svgIco('<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>'),
  save: svgIco('<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>'),
  gear: svgIco('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  help: svgIco('<circle cx="12" cy="12" r="9"/><path d="M9.2 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4.5"/><circle cx="12" cy="17.5" r=".6" fill="currentColor"/>'),
  power: svgIco('<path d="M12 3v8"/><path d="M6.4 6.4a8 8 0 1 0 11.2 0"/>'),
  trophy: svgIco('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M9.5 17h5"/>')
};
// statické texty v index.html (atribút data-i18n)
const STATIC_TEXT = {
  title: () => L('Logistické impérium', 'Логистическая империя', 'Logistics Empire'),
  tagline: () => L('Počas jednej pracovnej zmeny zastaneš všetky roly v dodávateľskom reťazci – vodiča, operátora výroby, skladníka aj kuriéra. Stihneš všetko včas?',
    'За одну рабочую смену ты побываешь во всех ролях цепочки поставок – водителем, оператором производства, кладовщиком и курьером. Успеешь всё вовремя?',
    'During one work shift you take on every role in the supply chain – driver, production operator, warehouse worker and courier. Can you get everything done in time?'),
  ch1: () => L('Dovoz surovín', 'Доставка сырья', 'Materials supply'),
  ch2: () => L('Výroba', 'Производство', 'Production'),
  chQc: () => L('Kontrola kvality', 'Контроль качества', 'Quality control'),
  ch3: () => L('Nakládka', 'Погрузка', 'Loading'),
  ch4: () => L('Preprava do skladu', 'Перевозка на склад', 'Transport to warehouse'),
  ch5: () => L('Vychystávanie', 'Комплектация', 'Order picking'),
  ch6: () => L('Rozvoz', 'Доставка', 'Delivery'),
  records: () => ICON.trophy + '<small>' + L('Rekordy', 'Рекорды', 'Records') + '</small>',
  play: () => ICON.play + '<span>' + L('Hrať', 'Играть', 'Play') + '</span>',
  saves: () => ICON.save + '<span>' + L('Uložené hry', 'Сохранения', 'Saved games') + '</span>',
  settings: () => ICON.gear + '<span>' + L('Nastavenia', 'Настройки', 'Settings') + '</span>',
  faq: () => ICON.help + '<span>FAQ</span>',
  quit: () => ICON.power + '<span>' + L('Ukončiť hru', 'Выйти из игры', 'Quit game') + '</span>',
  back: () => L('← Späť', '← Назад', '← Back'),
  newHead: () => L('Nová hra – vyber si scenár', 'Новая игра – выбери сценарий', 'New game – choose a scenario'),
  byeHead: () => L('Ďakujeme za hru!', 'Спасибо за игру!', 'Thanks for playing!'),
  byeText: () => L('Rozohraná hra je uložená. Teraz môžeš zavrieť kartu prehliadača.', 'Текущая игра сохранена. Теперь можно закрыть вкладку браузера.', 'Your game in progress is saved. You can now close the browser tab.'),
  backMenu: () => L('← Späť do menu', '← Назад в меню', '← Back to menu'),
  help: () => '❓',
  mapTitle: () => L('🗺️ Dispečing – logistická sieť', '🗺️ Диспетчерская – логистическая сеть', '🗺️ Dispatch – logistics network'),
  lgSup: () => '<i class="lg sup"></i>' + L('dodávateľ', 'поставщик', 'supplier'),
  lgFac: () => '<i class="lg fac"></i>' + L('továreň', 'фабрика', 'factory'),
  lgWh: () => '<i class="lg wh"></i>' + L('sklad', 'склад', 'warehouse'),
  lgSt: () => '<i class="lg st"></i>' + L('odberateľ', 'покупатель', 'customer'),
  tasks: () => L('📋 Úlohy', '📋 Задачи', '📋 Tasks'),
  log: () => L('📰 Denník udalostí', '📰 Журнал событий', '📰 Event log'),
  chart: () => L('💰 Vývoj hotovosti', '💰 Динамика наличных', '💰 Cash over time')
};
function applyStaticText() {
  document.documentElement.lang = LANG;
  document.title = STATIC_TEXT.title();
  document.querySelectorAll('[data-i18n]').forEach(e => { const f = STATIC_TEXT[e.dataset.i18n]; if (f) e.innerHTML = f(); });
  const rb = $('.records-btn'); if (rb) rb.title = L('Rekordy', 'Рекорды', 'Records');
  const bp = $('#btn-pause'); if (bp) bp.title = L('Menu pauzy (Esc / medzerník)', 'Меню паузы (Esc / пробел)', 'Pause menu (Esc / Space)');
  const hb = $('.controls [data-act="help"]'); if (hb) hb.title = L('Pomoc', 'Помощь', 'Help');
  const ml = $('#menu-lang'); if (ml) ml.innerHTML = langPickerHtml();
}
// prepnutie jazyka – prekreslí všetko, čo je práve na obrazovke
function setLang(id) {
  if (!LANGS.some(l => l.id === id) || id === LANG) return;
  SETTINGS.lang = id;
  saveSettings(); // nastaví aj LANG
  applyStaticText();
  if (!S) { renderMenu(UI.menuView || 'main'); }
  else {
    $('#brand-sc').textContent = `${S.sc.icon} ${S.sc.name}`;
    buildMap();
    renderAll(true);
  }
  if (UI.modal && !MG.active) {
    const m = UI.modal.type;
    if (m === 'pause') openPause();
    else if (m === 'settings') openSettings(UI.settingsFrom);
    else if (m === 'saves') openSaves();
    else if (m === 'faq') openFaq();
    else if (m === 'records') openRecords();
    else if (m === 'help') { closeModal(true); openHelp(); }
    else if (m === 'intro') openIntro();
    else if (m === 'end' && S && S.result) onGameEnd(S.result);
  }
}
// názov scenára v aktuálnom jazyku (uložené hry a história majú len id)
const scNameOf = r => (SCENARIOS.find(s => s.id === r.scId) || {}).name || r.scName;

/* ================= HLAVNÉ MENU ================= */
// view: 'main' (hlavné menu), 'scenarios' (výber scenára pre novú hru), 'bye' (po ukončení hry)
function showMenu(view = 'main') {
  if (S && !S.ended) saveGame('auto'); // odchod z rozohranej hry = automatické uloženie
  if (MG.active) endMinigame();
  S = null;
  $('#game').classList.add('hidden');
  $('#menu').classList.remove('hidden');
  closeModal(true);
  renderMenu(view);
}
function renderMenu(view) {
  UI.menuView = view;
  $('#menu-main').classList.toggle('hidden', view !== 'main');
  $('#menu-scenarios').classList.toggle('hidden', view !== 'scenarios');
  $('#menu-bye').classList.toggle('hidden', view !== 'bye');
  showMenuInfoOnly();
  const best = loadBest();
  $('#scenario-list').innerHTML = SCENARIOS.map(sc => {
    const b = best[sc.id];
    const res = b ? `<div class="best">${L('Najlepšie', 'Лучший результат', 'Best')}: <b>${b.grade}</b> ${'★'.repeat(b.stars)}${'☆'.repeat(3 - b.stars)} · ${L('zisk', 'прибыль', 'profit')} ${fmtMoney(b.profit)}</div>`
                  : `<div class="best muted">${L('Zatiaľ nehrané', 'Ещё не сыграно', 'Not played yet')}</div>`;
    return `<button class="sc-card" data-act="start" data-id="${sc.id}">
      <div class="sc-icon">${sc.icon}</div>
      <div class="sc-body">
        <div class="sc-title">${sc.name}</div>
        <div class="sc-meta">${L('Obťažnosť', 'Сложность', 'Difficulty')}: <b>${sc.difficulty}</b> · ${sc.material.emoji} ${sc.material.name} → ${sc.product.emoji} ${sc.product.name}</div>
        <div class="chip">${sc.tag}</div>
        <div class="sc-goal">🎯 ${L(`Cieľ: zisk ${fmtMoney(sc.target)} za jednu zmenu`, `Цель: прибыль ${fmtMoney(sc.target)} за одну смену`, `Goal: profit ${fmtMoney(sc.target)} in one shift`)} (${clock(0)} – ${clock(sc.shiftHours)})</div>
        ${res}
      </div></button>`;
  }).join('');
}

/* ================= ŠTART HRY ================= */
function startScenario(id) {
  const sc = SCENARIOS.find(s => s.id === id);
  closeModal(true);
  $('#log-list').innerHTML = '';
  $('#toasts').innerHTML = '';
  newGame(sc);
  showGameScreen();
  openIntro();
}

function showGameScreen() {
  UI.paused = true; UI.lastHtml = {}; UI.hoverTask = null;
  $('#menu').classList.add('hidden');
  $('#game').classList.remove('hidden');
  $('#brand-sc').textContent = `${S.sc.icon} ${S.sc.name}`;
  buildMap();
  renderAll(true);
}

// načítanie uloženej hry – spustí sa pozastavená
function loadSave(entry) {
  if (!entry) return;
  try {
    closeModal(true);
    if (MG.active) endMinigame();
    S = deserializeGame(entry.state);
  } catch (e) {
    toast(L('❌ Uloženú hru sa nepodarilo načítať.', '❌ Не удалось загрузить сохранение.', '❌ Could not load the saved game.'), 'error');
    return;
  }
  $('#toasts').innerHTML = '';
  $('#log-list').innerHTML = entry.state.logHtml || '';
  showGameScreen();
  const auto = entry.kind === 'auto';
  addLog(L(`💾 Načítaná hra (${auto ? 'automatické' : 'ručné'} uloženie z ${fmtDate(entry.ts)}).`,
    `💾 Игра загружена (${auto ? 'автосохранение' : 'ручное сохранение'} от ${fmtDate(entry.ts)}).`,
    `💾 Game loaded (${auto ? 'auto' : 'manual'} save from ${fmtDate(entry.ts)}).`), 'info');
  toast(L('💾 Hra načítaná – je pozastavená. Pokračuj tlačidlom <b>▶ Pokračovať</b> alebo medzerníkom.',
    '💾 Игра загружена и стоит на паузе. Продолжи кнопкой <b>▶ Продолжить</b> или пробелом.',
    '💾 Game loaded – it is paused. Continue with <b>▶ Continue</b> or Space.'));
}

// začať zmenu znova (max. 3× za jednu hru)
function restartGame() {
  if (!S || S.restarts >= MAX_RESTARTS) return;
  const keep = { runId: S.runId, restarts: S.restarts + 1, devUsed: S.devUsed };
  startScenario(S.sc.id);
  Object.assign(S, keep);
  saveGame('auto');
}

function openIntro() {
  const sc = S.sc;
  openModal('intro', `${sc.icon} ${sc.name}`, `
    <p class="story">${sc.story}</p>
    <div class="intro-grid">
      <div class="info-tile"><span>🎯 ${L('Cieľ zmeny', 'Цель смены', 'Shift goal')}</span><b>${L('zisk', 'прибыль', 'profit')} ${fmtMoney(sc.target)}</b><small>${L(`a reputácia aspoň 50 do ${clock(sc.shiftHours)}`, `и репутация не ниже 50 до ${clock(sc.shiftHours)}`, `and reputation at least 50 by ${clock(sc.shiftHours)}`)}</small></div>
      <div class="info-tile"><span>🏭 ${L('Reťazec', 'Цепочка', 'Chain')}</span><b>${sc.material.emoji} → ${sc.product.emoji}</b><small>${CITIES[sc.factory].name} → ${L('sklad', 'склад', 'warehouse')} ${CITIES[sc.warehouse].name}</small></div>
      <div class="info-tile"><span>⚠️ ${L('Špecialita', 'Особенность', 'Special')}</span><b>${sc.tag}</b><small>${L('Obťažnosť', 'Сложность', 'Difficulty')}: ${sc.difficulty}</small></div>
    </div>
    <h3 class="sub-h">${L('Tvoje roly počas zmeny', 'Твои роли в смене', 'Your roles during the shift')}</h3>
    <div class="roles">
      <div><b>🚛 ${TASK_TYPES.supply.role}</b><small>${L('dovoz surovín a preprava do skladu – jazda (WASD, medzerník)', 'доставка сырья и перевозка на склад – вождение (WASD, пробел)', 'materials supply and transport to the warehouse – driving (WASD, Space)')}</small></div>
      <div><b>⚙️ ${TASK_TYPES.produce.role}</b><small>${L('výrobná linka – stláčaj správne klávesy', 'производственная линия – нажимай правильные клавиши', 'production line – press the right keys')}</small></div>
      <div><b>🔍 ${TASK_TYPES.qc.role}</b><small>${L('kontrola kvality – vyraď chybné kusy (medzerník)', 'контроль качества – отбраковывай брак (пробел)', 'quality control – reject defective pieces (Space)')}</small></div>
      <div><b>📦 ${TASK_TYPES.load.role}</b><small>${L('nakladanie paliet žeriavom – presné načasovanie', 'погрузка паллет краном – точный тайминг', 'loading pallets with a crane – precise timing')}</small></div>
      <div><b>🏷️ ${TASK_TYPES.sort.role}</b><small>${L('triedenie balíkov do žľabov – šípky', 'сортировка посылок по жёлобам – стрелки', 'sorting parcels into chutes – arrow keys')}</small></div>
      <div><b>🚐 ${TASK_TYPES.deliver.role}</b><small>${L('rozvoz objednávok do obchodov – jazda dodávkou', 'доставка заказов в магазины – езда на фургоне', 'delivering orders to stores – driving a van')}</small></div>
    </div>
    <p class="muted small">${L('Vpravo je zoznam úloh. Každá má časový limit – keď vyprší, úloha prepadne. Kým robíš jednu úlohu, čas ostatných plynie 4× pomalšie. Zarábaš na doručených objednávkach.',
      'Справа список задач. У каждой есть лимит времени – когда он истекает, задача сгорает. Пока ты делаешь одну задачу, время остальных идёт в 4 раза медленнее. Деньги приносят доставленные заказы.',
      'On the right is the task list. Each task has a time limit – when it runs out, the task expires. While you do one task, time for the others runs 4× slower. You earn money from delivered orders.')}</p>
    <div class="modal-actions"><button class="btn primary big" data-act="close">${L('Začať zmenu ▶', 'Начать смену ▶', 'Start shift ▶')}</button></div>
  `, { noResume: true, after: () => { UI.paused = false; } });
}

/* ================= MAPA ================= */
function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}

function buildMap() {
  const svg = $('#map');
  svg.innerHTML = '';
  const sc = S.sc;
  const defs = el('defs', {}, svg);
  defs.innerHTML = `<pattern id="grid" width="25" height="25" patternUnits="userSpaceOnUse">
      <path d="M25 0H0V25" fill="none" stroke="var(--grid)" stroke-width="1"/></pattern>
    <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <path d="M0 0V8" stroke="#c9d6c0" stroke-width="1"/></pattern>`;
  el('rect', { x: -500, y: -500, width: 2000, height: 1500, fill: 'url(#grid)' }, svg);
  const outlinePts = SK_OUTLINE.map(p => p.join(',')).join(' ');
  el('polygon', { points: outlinePts, id: 'sk-clip-poly' }, el('clipPath', { id: 'sk-clip' }, defs));
  el('polygon', { points: outlinePts, class: 'sk-outline' }, svg);
  el('polygon', { points: outlinePts, class: 'sk-hatch' }, svg); // jemné šrafovanie územia
  const rivers = el('g', { class: 'rivers', 'clip-path': 'url(#sk-clip)' }, svg);
  RIVERS.forEach(l => el('polyline', { points: l.map(p => p.join(',')).join(' '), class: 'river' }, rivers));
  // hranice krajov – bodkočiarkovane, orezané obrysom Slovenska
  const kraje = el('g', { class: 'kraje', 'clip-path': 'url(#sk-clip)' }, svg);
  KRAJ_BORDERS.forEach(l => el('polyline', { points: l.map(p => p.join(',')).join(' '), class: 'kraj-border' }, kraje));

  el('g', { id: 'edges' }, svg);
  el('g', { id: 'leaders' }, svg);
  el('g', { id: 'route' }, svg);
  el('g', { id: 'markers' }, svg);
  const nodesG = el('g', { id: 'nodes' }, svg);

  // Uzol = značka miesta. Rozmery sú v „obrazovkových“ pixeloch (vnútorná skupina sa škáluje),
  // takže značky majú rovnakú veľkosť pri každom priblížení mapy.
  UI.nodes = []; UI.nodeByCity = {};
  const addNode = (city, role, icon, sub, taskSlots) => {
    const C = CITIES[city];
    const outer = el('g', { class: 'node n-' + role, 'data-city': city, 'data-role': role }, nodesG);
    const g = el('g', {}, outer);
    const r = role === 'factory' || role === 'warehouse' ? 17 : 13;
    el('circle', { r: r + 4, class: 'halo' }, g);
    el('circle', { r, class: 'dot' }, g);
    const t = el('text', { class: 'icon', y: 1 }, g); t.textContent = icon;
    const l = el('text', { class: 'lbl', y: r + 14 }, g); l.textContent = C.name;
    if (sub) { const s2 = el('text', { class: 'lbl sub', y: r + 26 }, g); s2.textContent = sub; }
    const bg = el('g', { class: 'badge hidden', transform: `translate(${r - 4},${-r - 1})` }, g);
    el('rect', { x: -2, y: -9, width: 26, height: 17, rx: 8 }, bg);
    el('text', { x: 11, y: 4 }, bg);
    // obdĺžnik, ktorý značka zaberá (kruh + popisky + odznak + riadok ikon úloh nad ňou)
    const lw = C.name.length * 7.4, sw = sub ? sub.length * 5.9 : 0, iw = taskSlots * 21;
    const half = Math.max(r + 5, lw / 2 + 3, sw / 2 + 3, iw / 2);
    const n = {
      city, role, r, outer, inner: g, ax: C.x, ay: C.y, x: C.x, y: C.y,
      L: half, R: Math.max(half, r + 24), T: r + 30, B: r + (sub ? 30 : 19)
    };
    UI.nodes.push(n); UI.nodeByCity[city] = n;
  };
  const supCities = [...new Set(sc.suppliers.map(s => s.city))];
  supCities.forEach(c => addNode(c, 'supplier', sc.material.emoji, sc.suppliers.find(s => s.city === c).label.toLowerCase(), 1));
  addNode(sc.factory, 'factory', '🏭', L('továreň', 'фабрика', 'factory'), 3);
  addNode(sc.warehouse, 'warehouse', '🏬', L('distribučný sklad', 'распред. склад', 'distribution centre'), 3);
  sc.stores.forEach(s => addNode(s.city, 'store', s.jit ? '🚗' : '🛒', s.jit ? s.label.toLowerCase() : '', 1));
  UI.edgeDefs = [
    ...supCities.map(c => [c, sc.factory, 'e-sup']),
    [sc.factory, sc.warehouse, 'e-main'],
    ...sc.stores.map(s => [sc.warehouse, s.city, 'e-store'])
  ];

  UI.mapCities = UI.nodes.map(n => n.city);
  fitMap();
}

// Rozostúpenie značiek, aby sa neprekrývali (k = koľko jednotiek mapy pripadá na 1 px obrazovky).
// Značky sa odtláčajú od seba a zároveň ich „pružina“ ťahá späť k skutočnej polohe mesta.
function layoutNodes(k) {
  const N = UI.nodes, PAD = 5 * k;
  N.forEach(n => { n.x = n.ax; n.y = n.ay; });
  for (let it = 0; it < 500; it++) {
    let moved = false;
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
      const a = N[i], b = N[j];
      const ox = Math.min(a.x + a.R * k, b.x + b.R * k) - Math.max(a.x - a.L * k, b.x - b.L * k) + PAD;
      const oy = Math.min(a.y + a.B * k, b.y + b.B * k) - Math.max(a.y - a.T * k, b.y - b.T * k) + PAD;
      if (ox <= 0 || oy <= 0) continue;
      moved = true;
      if (ox < oy) {
        const s = (a.x < b.x || (a.x === b.x && a.ax <= b.ax)) ? -1 : 1;
        a.x += s * ox / 2; b.x -= s * ox / 2;
      } else {
        const s = (a.y < b.y || (a.y === b.y && a.ay <= b.ay)) ? -1 : 1;
        a.y += s * oy / 2; b.y -= s * oy / 2;
      }
    }
    if (it < 350) N.forEach(n => { n.x += (n.ax - n.x) * 0.03; n.y += (n.ay - n.y) * 0.03; });
    N.forEach(n => keepInside(n, 6 * k)); // značka nesmie „vypadnúť“ za hranicu Slovenska
    if (it >= 350 && !moved) break;
  }
}

// ak je bod mimo obrysu SR, posunie ho na najbližší bod hranice (o kúsok dovnútra)
function inOutline(x, y) {
  let inside = false;
  for (let i = 0, j = SK_OUTLINE.length - 1; i < SK_OUTLINE.length; j = i++) {
    const [xi, yi] = SK_OUTLINE[i], [xj, yj] = SK_OUTLINE[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function keepInside(n, inset) {
  if (inOutline(n.x, n.y)) return;
  let best = null, bd = Infinity;
  for (let i = 0, j = SK_OUTLINE.length - 1; i < SK_OUTLINE.length; j = i++) {
    const [ax, ay] = SK_OUTLINE[j], [bx, by] = SK_OUTLINE[i];
    const dx = bx - ax, dy = by - ay, t = clamp(((n.x - ax) * dx + (n.y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    const px = ax + dx * t, py = ay + dy * t, d = Math.hypot(n.x - px, n.y - py);
    if (d < bd) { bd = d; best = [px, py]; }
  }
  // smer dovnútra = k skutočnej polohe mesta (tá leží vo vnútri)
  const vx = n.ax - best[0], vy = n.ay - best[1], vl = Math.hypot(vx, vy) || 1;
  n.x = best[0] + vx / vl * Math.min(inset, vl); n.y = best[1] + vy / vl * Math.min(inset, vl);
}

// priblíženie mapy na oblasť, v ktorej sa scenár odohráva + rozloženie značiek
function fitMap() {
  const svg = $('#map');
  if (!UI.nodes || !svg.firstChild) return;
  const wrap = svg.parentElement;
  const W = wrap.clientWidth || 1000, H = wrap.clientHeight || 480, ratio = W / H;
  const fit = (x0, x1, y0, y1, minW) => {
    let w = Math.max(x1 - x0, minW), h = y1 - y0;
    if (w / h > ratio) h = w / ratio; else w = h * ratio;
    return { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h };
  };
  const xs = UI.nodes.map(n => n.ax), ys = UI.nodes.map(n => n.ay);
  let vb = fit(Math.min(...xs) - 60, Math.max(...xs) + 60, Math.min(...ys) - 45, Math.max(...ys) + 50, 380);
  // opakuj: rozlož značky pre aktuálnu mierku -> rozšír výrez, aby sa zmestili celé -> ... kým sa mierka neustáli
  // Značky sa vykreslia presne v mierke k, pre ktorú bolo spočítané rozloženie -> nikdy sa neprekrývajú;
  // výrez sa rozšíri tak, aby sa zmestili celé (tým sa mierka mierne zmení, preto pár kôl do ustálenia).
  const base = vb;
  let k = vb.w / W;
  const contain = () => {
    const m = 8 * k;
    return fit(Math.min(base.x, ...UI.nodes.map(n => n.x - n.L * k - m)), Math.max(base.x + base.w, ...UI.nodes.map(n => n.x + n.R * k + m)),
      Math.min(base.y, ...UI.nodes.map(n => n.y - n.T * k - m)), Math.max(base.y + base.h, ...UI.nodes.map(n => n.y + n.B * k + m)), 0);
  };
  for (let pass = 0; pass < 6; pass++) {
    layoutNodes(k);
    const nk = contain().w / W;
    if (Math.abs(nk - k) < k * 0.01) break;
    k = nk;
  }
  // finále: rozloženie aj vykreslenie s rovnakou mierkou k (prekrytie je potom vylúčené pri akomkoľvek výreze)
  layoutNodes(k);
  vb = contain();
  UI.mapK = k;
  svg.setAttribute('viewBox', `${vb.x.toFixed(1)} ${vb.y.toFixed(1)} ${vb.w.toFixed(1)} ${vb.h.toFixed(1)}`);

  UI.nodes.forEach(n => {
    n.outer.setAttribute('transform', `translate(${n.x.toFixed(1)},${n.y.toFixed(1)})`);
    n.inner.setAttribute('transform', `scale(${k.toFixed(4)})`);
  });
  // trasy medzi (posunutými) značkami
  const edges = $('#edges'); edges.innerHTML = '';
  UI.edgeDefs.forEach(([a, b, cls]) => {
    const A = UI.nodeByCity[a], B = UI.nodeByCity[b];
    el('line', { x1: A.x, y1: A.y, x2: B.x, y2: B.y, class: 'edge ' + cls }, edges);
  });
  // ak sa značka posunula, tenká čiara ukazuje skutočnú polohu mesta
  const leaders = $('#leaders'); leaders.innerHTML = '';
  UI.nodes.forEach(n => {
    if (Math.hypot(n.x - n.ax, n.y - n.ay) < n.r * k) return;
    el('line', { x1: n.ax, y1: n.ay, x2: n.x, y2: n.y, class: 'leader' }, leaders);
    el('circle', { cx: n.ax, cy: n.ay, r: 3 * k, class: 'leader-dot' }, leaders);
  });
  $('#markers').dataset.key = ''; $('#route').dataset.key = '';
}

function setBadge(city, role, value, cls) {
  const g = document.querySelector(`#nodes .node[data-city="${city}"][data-role="${role}"] .badge`);
  if (!g) return;
  if (!value) { g.setAttribute('class', 'badge hidden'); return; }
  g.setAttribute('class', 'badge ' + (cls || ''));
  g.querySelector('text').textContent = value;
}

function urgencyCls(left, total) {
  return left < 0.75 ? 'u-red' : left < total * 0.5 ? 'u-yellow' : 'u-green';
}

function renderMapDynamic() {
  const sc = S.sc;
  setBadge(sc.factory, 'factory', S.prod || '', 'b-factory');
  setBadge(sc.warehouse, 'warehouse', S.stock || '', 'b-wh');
  sc.stores.forEach(s => {
    const os = S.orders.filter(o => o.store.city === s.city);
    const urgent = os.some(o => o.deadline - S.time < 1);
    setBadge(s.city, 'store', os.length || '', urgent ? 'b-urgent' : 'b-store');
  });

  // značky úloh na mape
  const mk = $('#markers');
  const key = S.tasks.map(t => t.id + ':' + urgencyCls(t.deadline - S.time, TASK_TYPES[t.type].hours || 3)).join(',');
  if (mk.dataset.key !== key) {
    mk.dataset.key = key;
    mk.innerHTML = '';
    const byCity = {};
    S.tasks.forEach(t => (byCity[t.from] = byCity[t.from] || []).push(t));
    const k = UI.mapK || 1;
    Object.entries(byCity).forEach(([city, ts]) => {
      const n = UI.nodeByCity[city];
      if (!n) return;
      const g = el('g', { transform: `translate(${n.x.toFixed(1)},${n.y.toFixed(1)}) scale(${k.toFixed(4)})` }, mk);
      const worst = ts.reduce((a, t) => (t.deadline < a.deadline ? t : a));
      el('circle', { r: n.r + 8, class: 'task-ring ' + urgencyCls(worst.deadline - S.time, TASK_TYPES[worst.type].hours || 3) }, g);
      // ikony úloh v riadku nad značkou; rovnaké typy sa zlúčia (napr. 🚐×3)
      const groups = [];
      ts.forEach(t => { const gr = groups.find(x => x.type === t.type); gr ? gr.n++ : groups.push({ type: t.type, n: 1 }); });
      const wOf = gr => gr.n > 1 ? 30 : 20;
      let x = -groups.reduce((s, gr) => s + wOf(gr), 0) / 2;
      groups.forEach(gr => {
        const tx = el('text', { x: x + wOf(gr) / 2, y: -(n.r + 16), class: 'task-ico' }, g);
        tx.textContent = TASK_TYPES[gr.type].icon + (gr.n > 1 ? '×' + gr.n : '');
        x += wOf(gr);
      });
    });
  }
  // zvýraznená trasa úlohy pod myšou
  const rt = $('#route');
  const ht = S.tasks.find(t => t.id === UI.hoverTask);
  const rkey = ht ? ht.id : '';
  if (rt.dataset.key !== rkey) {
    rt.dataset.key = rkey;
    rt.innerHTML = '';
    const A = ht && UI.nodeByCity[ht.from], B = ht && UI.nodeByCity[ht.to];
    if (A && B) {
      const k = UI.mapK || 1;
      if (A !== B) el('line', { x1: A.x, y1: A.y, x2: B.x, y2: B.y, class: 'route-line' }, rt);
      el('circle', { cx: A.x, cy: A.y, r: (A.r + 13) * k, class: 'route-ring' }, rt);
      if (A !== B) el('circle', { cx: B.x, cy: B.y, r: (B.r + 13) * k, class: 'route-ring' }, rt);
    }
  }
}

function nodeTooltip(city, role) {
  const sc = S.sc, C = CITIES[city];
  const pal = L('pal.', 'пал.', 'pal.');
  if (role === 'supplier') return `<b>${sc.suppliers.find(s => s.city === city).label}</b><br>${L('Dodávateľ', 'Поставщик', 'Supplier')}: ${sc.material.name.toLowerCase()}`;
  if (role === 'factory') return `<b>${L('Továreň', 'Фабрика', 'Factory')} – ${C.name}</b><br>${L('Suroviny', 'Сырьё', 'Materials')}: ${S.mats} ${pal}<br>${L('Na kontrole kvality', 'На контроле качества', 'Awaiting QC')}: ${S.qc || 0} ${pal}<br>${L('Hotové výrobky', 'Готовая продукция', 'Finished products')}: ${S.prod} ${pal}<br>${L('Naložené v kamióne', 'В грузовике', 'Loaded in truck')}: ${S.loaded} ${pal}`;
  if (role === 'warehouse') return `<b>${L('Distribučný sklad', 'Распределительный склад', 'Distribution centre')} – ${C.name}</b><br>${L('Nevychystaný tovar', 'Нескомплектованный товар', 'Unpicked goods')}: ${S.stock} ${pal}`;
  const st = sc.stores.find(s => s.city === city);
  const os = S.orders.filter(o => o.store.city === city);
  return `<b>${storeName(st)}</b><br>${Math.round(km(sc.warehouse, city))} ${L('km od skladu', 'км от склада', 'km from warehouse')}<br>${L('Objednávky', 'Заказы', 'Orders')}: ${os.length}${st.jit ? '<br><i>' + L('Just-in-Time – nesmie meškať!', 'Just-in-Time – опаздывать нельзя!', 'Just-in-Time – must not be late!') + '</i>' : ''}`;
}

/* ================= PANELY ================= */
function setHtml(id, html) {
  if (UI.lastHtml[id] === html) return;
  UI.lastHtml[id] = html;
  document.getElementById(id).innerHTML = html;
}
function bar(value, max, cls = '') {
  const p = clamp(max ? value / max * 100 : 0, 0, 100);
  return `<div class="bar ${cls}"><div style="width:${p.toFixed(1)}%"></div></div>`;
}

function renderKPIs() {
  const sc = S.sc;
  const p = profit();
  const total = S.stats.onTime + S.stats.late + S.stats.lost;
  setHtml('kpis', `
    <div class="kpi"><span>💰 ${L('Hotovosť', 'Наличные', 'Cash')}</span><b class="${S.cash < 0 ? 'neg' : ''}">${fmtMoney(S.cash)}</b></div>
    <div class="kpi"><span>📈 ${L('Zisk / cieľ', 'Прибыль / цель', 'Profit / goal')}</span><b class="${p >= sc.target ? 'pos' : p < 0 ? 'neg' : ''}">${fmtMoney(p)}</b>${bar(Math.max(0, p), sc.target, 'b-green')}<small>${L('cieľ', 'цель', 'goal')} ${fmtMoney(sc.target)}</small></div>
    <div class="kpi"><span>⭐ ${L('Reputácia', 'Репутация', 'Reputation')}</span><b class="${S.rep < 50 ? 'warn' : ''}">${Math.round(S.rep)} / 100</b>${bar(S.rep, 100, S.rep < 50 ? 'b-yellow' : 'b-blue')}</div>
    <div class="kpi"><span>🚐 ${L('Doručené včas', 'Вовремя', 'On time')}</span><b>${S.stats.onTime} / ${total}</b><small>${L(`${S.stats.late} neskoro · ${S.stats.lost} prepadnutých`, `опозд.: ${S.stats.late} · сорвано: ${S.stats.lost}`, `${S.stats.late} late · ${S.stats.lost} lost`)}</small></div>
    <div class="kpi"><span>✅ ${L('Splnené úlohy', 'Выполнено задач', 'Tasks done')}</span><b>${S.stats.done}</b><small>${L(`${S.stats.expired} prepadnutých`, `просрочено: ${S.stats.expired}`, `${S.stats.expired} expired`)}</small></div>
    <div class="kpi"><span>🕒 ${L('Zmena', 'Смена', 'Shift')}</span><b>${clock(Math.min(S.time, sc.shiftHours))}</b>${bar(S.time, sc.shiftHours, 'b-purple')}<small>${L('koniec o', 'конец в', 'ends at')} ${clock(sc.shiftHours)}</small></div>
  `);
  $('#btn-pause').classList.toggle('active', UI.paused);
  $('#btn-pause').textContent = UI.paused ? L('▶ Pokračovať', '▶ Продолжить', '▶ Continue') : L('⏸ Pauza', '⏸ Пауза', '⏸ Pause');
}

function renderLeft() {
  const sc = S.sc;
  const ready = S.orders.filter(o => o.status === 'ready' || o.status === 'active').reduce((s, o) => s + o.qty, 0);
  const step = (icon, label, val, cls = '') => `<div class="chain-step ${cls}"><span class="cs-ico">${icon}</span><span class="cs-lbl">${label}</span><b>${val}</b></div>`;
  const pal = L('pal.', 'пал.', 'pal.');
  const statusChip = o => ({
    open: o.assigned ? `<span class="chip">${L('vychystané', 'собрано', 'picked')} ${o.assigned}/${o.qty}</span>` : `<span class="chip">${L('čaká na vychystanie', 'ждёт комплектации', 'waiting for picking')}</span>`,
    ready: `<span class="chip green">${L('pripravené na rozvoz', 'готово к доставке', 'ready for delivery')}</span>`,
    active: `<span class="chip blue">${L('na ceste', 'в пути', 'on the way')}</span>`
  })[o.status];
  const orders = [...S.orders].sort((a, b) => a.deadline - b.deadline).map(o => {
    const left = o.deadline - S.time, total = o.deadline - o.created;
    return `<div class="mini-order ${left < 1 ? 'urgent' : ''}">
      <div class="mo-head"><span>${o.jit ? '<span class="chip red">JIT</span> ' : ''}${CITIES[o.store.city].name}</span><b>${o.qty} ${pal} · ${fmtMoney(o.reward)}</b></div>
      <div class="mo-foot">${statusChip(o)}<span class="${left < 1 ? 'txt-bad' : 'muted'}">⏳ ${fmtH(left)}</span></div>
      ${bar(Math.max(0, left), total, left < 1 ? 'b-red thin' : left < total / 2 ? 'b-yellow thin' : 'b-green thin')}
    </div>`;
  }).join('') || `<div class="empty small">${L('Žiadne objednávky.', 'Заказов нет.', 'No orders.')}</div>`;

  setHtml('left', `
    <section class="card">
      <h3>🔗 ${L('Dodávateľský reťazec', 'Цепочка поставок', 'Supply chain')}</h3>
      ${step(sc.material.emoji, L('Suroviny v továrni', 'Сырьё на фабрике', 'Materials at factory'), `${S.mats} ${pal}`, S.mats < sc.batch / 2 ? 'low' : '')}
      ${step('🔍', L('Na kontrole kvality', 'На контроле качества', 'Awaiting QC'), `${S.qc || 0} ${pal}`)}
      ${step(sc.product.emoji, L('Výrobky v továrni', 'Продукция на фабрике', 'Products at factory'), `${S.prod} ${pal}`)}
      ${step('🚚', L('Naložené v kamióne', 'В грузовике', 'Loaded in truck'), `${S.loaded} ${pal}`)}
      ${step('🏬', `${L('Sklad', 'Склад', 'Warehouse')} ${CITIES[sc.warehouse].name}`, `${S.stock} ${pal}`)}
      ${step('✅', L('Pripravené na rozvoz', 'Готово к доставке', 'Ready for delivery'), `${ready} ${pal}`)}
    </section>
    <section class="card">
      <h3>🧾 ${L('Objednávky obchodov', 'Заказы магазинов', 'Store orders')}</h3>
      ${orders}
    </section>
  `);
}

function renderTasks() {
  const list = [...S.tasks].sort((a, b) => a.deadline - b.deadline);
  const html = list.length ? list.map(t => {
    const T = TASK_TYPES[t.type];
    const info = taskInfo(t);
    const left = t.deadline - S.time;
    const total = t.deadline - t.created;
    const u = urgencyCls(left, total);
    return `<div class="task ${u}${UI.hoverTask === t.id ? ' hover' : ''}" data-task="${t.id}" style="--tc:${T.color}">
      <div class="t-head"><span class="t-ico">${T.icon}</span><div class="t-role">${T.role}<small>${info.title}</small></div></div>
      <div class="t-desc">${info.desc}</div>
      <div class="t-time"><span>⏳ ${fmtH(left)}</span>${t.type !== 'deliver' ? `<span class="muted">${L('prepadnutie', 'просрочка', 'expiry')} −${fmtMoney(T.penalty)}</span>` : `<span class="muted">${L('objednávka prepadne', 'заказ сорвётся', 'order will be lost')}</span>`}</div>
      ${bar(Math.max(0, left), total, u === 'u-red' ? 'b-red thin' : u === 'u-yellow' ? 'b-yellow thin' : 'b-green thin')}
      <button class="btn primary small" data-act="take" data-id="${t.id}">${L('Prevziať úlohu ▸', 'Взять задачу ▸', 'Take task ▸')}</button>
    </div>`;
  }).join('') : `<div class="empty">${L('Momentálne žiadne úlohy. Počkaj na nové objednávky.', 'Сейчас задач нет. Дождись новых заказов.', 'No tasks right now. Wait for new orders.')}</div>`;
  setHtml('tasks', html);
  $('#tasks-count').textContent = S.tasks.length;
}

const LOG_CLS = { good: 'g', bad: 'r', warn: 'y', event: 'p', order: 'b', info: 'm' };
function onGameLog(msg, type) {
  const list = $('#log-list');
  if (!list || !S) return;
  const d = document.createElement('div');
  d.className = 'log-item l-' + (LOG_CLS[type] || 'm');
  d.innerHTML = `<span class="log-t">${clock(S.time)}</span>${msg}`;
  list.prepend(d);
  while (list.children.length > 60) list.lastChild.remove();
}

function toast(msg, type = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.innerHTML = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), 4000);
  setTimeout(() => t.remove(), 4500);
}

function drawChart() {
  const cv = $('#chart');
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return;
  const dpr = window.devicePixelRatio || 1;
  if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement);
  const sc = S.sc;
  const pts = S.cashHist.concat([{ t: S.time, cash: S.cash }]);
  const goal = sc.startCash + sc.target;
  const min = Math.min(0, ...pts.map(p => p.cash)), max = Math.max(goal * 1.1, ...pts.map(p => p.cash));
  const pad = { l: 46, r: 8, t: 8, b: 16 };
  const X = t => pad.l + t / sc.shiftHours * (w - pad.l - pad.r);
  const Y = v => pad.t + (1 - (v - min) / (max - min)) * (h - pad.t - pad.b);
  ctx.font = '10px system-ui, sans-serif';
  ctx.fillStyle = css.getPropertyValue('--muted');
  ctx.strokeStyle = css.getPropertyValue('--line');
  ctx.lineWidth = 1;
  [min, (min + max) / 2, max].forEach(v => {
    ctx.beginPath(); ctx.moveTo(pad.l, Y(v)); ctx.lineTo(w - pad.r, Y(v)); ctx.stroke();
    ctx.fillText(fmtMoney(v).replace(' €', ''), 2, Y(v) + 3);
  });
  ctx.fillText(clock(0), pad.l, h - 3);
  ctx.fillText(clock(sc.shiftHours), w - pad.r - 28, h - 3);
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = css.getPropertyValue('--green');
  ctx.beginPath(); ctx.moveTo(pad.l, Y(goal)); ctx.lineTo(w - pad.r, Y(goal)); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = css.getPropertyValue('--green');
  ctx.textAlign = 'right';
  ctx.fillText(L('cieľ', 'цель', 'goal'), w - pad.r - 2, Y(goal) - 3);
  ctx.textAlign = 'left';
  ctx.strokeStyle = css.getPropertyValue('--accent');
  ctx.lineWidth = 2;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(X(p.t), Y(p.cash)) : ctx.moveTo(X(p.t), Y(p.cash))));
  ctx.stroke();
}

/* návod (len v prvom scenári) */
const TUT_STEPS = [
  { text: () => L('Vpravo je <b>zoznam úloh</b>. Každá úloha je práca iného zamestnanca. Vyber si jednu a klikni na <b>Prevziať úlohu ▸</b>. Tip: prejdi myšou nad úlohu a na mape uvidíš, kde sa odohráva.',
      'Справа <b>список задач</b>. Каждая задача – работа другого сотрудника. Выбери одну и нажми <b>Взять задачу ▸</b>. Совет: наведи мышь на задачу, и на карте будет видно, где она проходит.',
      'On the right is the <b>task list</b>. Each task is a different employee\'s job. Pick one and click <b>Take task ▸</b>. Tip: hover over a task to see on the map where it happens.'),
    done: () => S.stats.done >= 1 },
  { text: () => L('Výborne! Kým si pracoval, čas ostatných úloh plynul <b>4× pomalšie</b>. Sleduj časovače – červené úlohy čoskoro prepadnú a stoja peniaze aj reputáciu.',
      'Отлично! Пока ты работал, время остальных задач шло <b>в 4 раза медленнее</b>. Следи за таймерами – красные задачи скоро сгорят и будут стоить денег и репутации.',
      'Great! While you worked, time for the other tasks ran <b>4× slower</b>. Watch the timers – red tasks will expire soon and cost money and reputation.'),
    done: () => S.stats.done >= 3 },
  { text: () => L('Celý reťazec: 🚛 dovoz surovín → ⚙️ výroba → 🔍 kontrola kvality → 📦 nakládka → 🚚 preprava do skladu → 🏷️ vychystávanie → 🚐 rozvoz. <b>Peniaze dostaneš až za doručenú objednávku.</b>',
      'Вся цепочка: 🚛 доставка сырья → ⚙️ производство → 🔍 контроль качества → 📦 погрузка → 🚚 перевозка на склад → 🏷️ комплектация → 🚐 доставка. <b>Деньги ты получишь только за доставленный заказ.</b>',
      'The whole chain: 🚛 materials supply → ⚙️ production → 🔍 quality control → 📦 loading → 🚚 transport to warehouse → 🏷️ order picking → 🚐 delivery. <b>You get paid only for a delivered order.</b>'),
    done: () => S.tut.dismissed, last: true }
];
function renderTutorial() {
  const box = $('#tutorial');
  if (!S.sc.tutorial || !SETTINGS.tutorial) { box.classList.add('hidden'); return; }
  const i = TUT_STEPS.findIndex(s => !s.done());
  if (i < 0 || S.tut.hidden === i) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  setHtml('tutorial', `<div class="tut-icon">🎓</div><div class="tut-head"> ${L('Návod', 'Обучение', 'Tutorial')} · ${i + 1}/${TUT_STEPS.length}</div><div>${TUT_STEPS[i].text()}</div>
    <button class="btn" data-act="${TUT_STEPS[i].last ? 'tutdone' : 'tuthide'}" data-i="${i}">${L('Rozumiem ▸', 'Понятно ▸', 'Got it ▸')}</button>`);
}

function renderAll(force) {
  if (force) UI.lastHtml = {};
  renderKPIs();
  renderLeft();
  renderTasks();
  renderTutorial();
  renderMapDynamic();
  drawChart();
}

/* ================= MODÁLNE OKNÁ ================= */
function openModal(type, title, html, opts = {}) {
  if (UI.pausedBeforeModal === null) UI.pausedBeforeModal = UI.paused;
  UI.paused = true;
  UI.modal = { type, opts };
  $('#modal-title').innerHTML = title;
  $('#modal-body').innerHTML = html;
  $('#modal').classList.remove('hidden');
  $('#modal').classList.toggle('wide', !!opts.wide);
}
function closeModal(silent) {
  if (!UI.modal) return;
  const opts = UI.modal.opts || {};
  UI.modal = null;
  $('#modal').classList.add('hidden');
  if (!opts.noResume && UI.pausedBeforeModal !== null) UI.paused = UI.pausedBeforeModal;
  UI.pausedBeforeModal = null;
  if (!silent && opts.after) opts.after();
}

function openHelp() {
  const space = L('medzerník', 'пробел', 'Space');
  openModal('help', L('❓ Ako hrať', '❓ Как играть', '❓ How to play'), `
    <p>${L('Si zamestnanec malej logistickej firmy a počas jednej pracovnej zmeny zastaneš <b>všetky roly</b> v dodávateľskom reťazci. Na mape (dispečing) vidíš, kde je čo treba urobiť.',
      'Ты сотрудник небольшой логистической фирмы и за одну рабочую смену побываешь во <b>всех ролях</b> цепочки поставок. На карте (диспетчерская) видно, где что нужно сделать.',
      'You are an employee of a small logistics company and during one shift you take on <b>every role</b> in the supply chain. The map (dispatch) shows where things need to be done.')}</p>
    <ol class="steps">
      <li><b>🚛 ${L('Vodič kamiónu – dovoz surovín', 'Водитель грузовика – доставка сырья', 'Truck driver – materials supply')}:</b> ${L('jazda od dodávateľa do továrne.', 'поездка от поставщика на фабрику.', 'drive from the supplier to the factory.')} <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> ${L('alebo šípky', 'или стрелки', 'or arrows')}, <kbd>${space}</kbd> = ${L('ručná brzda', 'ручник', 'handbrake')}.</li>
      <li><b>⚙️ ${TASK_TYPES.produce.role}:</b> ${L('keď je kus pod lisom, stlač písmeno, ktoré je nad ním', 'когда заготовка под прессом, нажми букву над ней', 'when a piece is under the press, press the letter above it')} (<kbd>Q</kbd> <kbd>W</kbd> <kbd>E</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>).</li>
      <li><b>🔍 ${TASK_TYPES.qc.role}:</b> ${L('keď je chybný kus (prasklina, preliačina, chýbajúci štítok, škvrna) pod lampou, stlač', 'когда бракованный кусок (трещина, вмятина, нет этикетки, пятно) под лампой, нажми', 'when a defective piece (crack, dent, missing label, stain) is under the lamp, press')} <kbd>${space}</kbd>.</li>
      <li><b>📦 ${TASK_TYPES.load.role}:</b> <kbd>${space}</kbd> ${L('pustí paletu zo žeriava – trafíš zelené miesto?', 'отпускает паллету с крана – попадёшь в зелёное место?', 'drops the pallet from the crane – will you hit the green spot?')}</li>
      <li><b>🚚 ${L('Vodič kamiónu – preprava do skladu', 'Водитель грузовика – перевозка на склад', 'Truck driver – transport to warehouse')}:</b> ${L('opäť jazda, tentoraz s hotovými výrobkami.', 'снова поездка, на этот раз с готовой продукцией.', 'driving again, this time with finished products.')}</li>
      <li><b>🏷️ ${TASK_TYPES.sort.role}:</b> ${L('pošli balík do žľabu so správnym mestom', 'отправь посылку в жёлоб с нужным городом', 'send the parcel to the chute with the right city')} (<kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd>).</li>
      <li><b>🚐 ${L('Kuriér – rozvoz', 'Курьер – доставка', 'Courier – delivery')}:</b> ${L('dovez objednávku do obchodu pred termínom.', 'доставь заказ в магазин до срока.', 'deliver the order to the store before the deadline.')}</li>
    </ol>
    <p>${L('<b>Časové limity:</b> každá úloha má limit. Keď prepadne, platíš pokutu a klesá reputácia. Kým robíš jednu úlohu, čas ostatných plynie <b>4× pomalšie</b>.',
      '<b>Лимиты времени:</b> у каждой задачи есть лимит. Если она сгорает, ты платишь штраф и теряешь репутацию. Пока делаешь одну задачу, время остальных идёт <b>в 4 раза медленнее</b>.',
      '<b>Time limits:</b> every task has a limit. When it expires you pay a fine and lose reputation. While you do one task, time for the others runs <b>4× slower</b>.')}</p>
    <p>${L('<b>Hodnotenie:</b> zisk (60 %), reputácia (20 %) a podiel včas doručených objednávok (20 %) – známka A až FX a 0 – 3 hviezdičky.',
      '<b>Оценка:</b> прибыль (60 %), репутация (20 %) и доля заказов, доставленных вовремя (20 %) – оценка от A до FX и 0 – 3 звезды.',
      '<b>Scoring:</b> profit (60 %), reputation (20 %) and share of on-time deliveries (20 %) – grade A to FX and 0 – 3 stars.')}</p>
    <p class="muted small">${L('Na mape: medzerník alebo Esc = menu pauzy. V mini-hre: Esc = pauza (dá sa aj vzdať úlohu).', 'На карте: пробел или Esc = меню паузы. В мини-игре: Esc = пауза (можно и сдаться).', 'On the map: Space or Esc = pause menu. In a mini-game: Esc = pause (you can also give up the task).')}</p>
    <div class="modal-actions"><button class="btn primary" data-act="close">${L('Rozumiem', 'Понятно', 'Got it')}</button></div>`);
}

/* ================= MENU PAUZY ================= */
function resumeGame() { UI.paused = false; renderKPIs(); }

function openPause(msg = '') {
  if (!S || S.ended) return;
  closeModal(true);
  const left = MAX_RESTARTS - S.restarts;
  openModal('pause', L('⏸ Pauza', '⏸ Пауза', '⏸ Paused'), `
    ${langPickerHtml()}
    <div class="pause-menu">
      <button class="mm-btn primary" data-act="resume">${L('▶ Pokračovať', '▶ Продолжить', '▶ Continue')} <kbd>Esc</kbd></button>
      <button class="mm-btn" data-act="save">${L('💾 Uložiť hru', '💾 Сохранить игру', '💾 Save game')}</button>
      <button class="mm-btn" data-act="restart" ${left <= 0 ? 'disabled' : ''}>${L('↻ Začať znova', '↻ Начать заново', '↻ Restart')} <small>(${left > 0 ? L(`zostáva ${left} z ${MAX_RESTARTS}`, `осталось ${left} из ${MAX_RESTARTS}`, `${left} of ${MAX_RESTARTS} left`) : L('vyčerpané', 'исчерпано', 'used up')})</small></button>
      <button class="mm-btn" data-act="settings" data-from="pause">${L('⚙️ Nastavenia', '⚙️ Настройки', '⚙️ Settings')}</button>
      ${typeof openDevPanel === 'function' ? `<button class="mm-btn dev" data-act="dev">${L('🛠 Vývojársky panel', '🛠 Панель разработчика', '🛠 Developer panel')}</button>` : ''}
      <button class="mm-btn" data-act="tomenu">${L('🏠 Hlavné menu', '🏠 Главное меню', '🏠 Main menu')} <small>(${L('hra sa automaticky uloží', 'игра сохранится автоматически', 'the game is saved automatically')})</small></button>
    </div>
    <div class="pause-msg">${msg}</div>
    <p class="muted small">🕒 ${clock(S.time)} · ${L('zisk', 'прибыль', 'profit')} ${fmtMoney(profit())} · ${S.sc.icon} ${S.sc.name}</p>`,
    { noResume: true, after: resumeGame });
}

/* ================= ULOŽENÉ HRY ================= */
function openSaves() {
  const saves = listSaves();
  const rows = saves.map(s => `
    <div class="save-row">
      <div class="save-ico">${s.icon}</div>
      <div class="save-main">
        <b>${scNameOf(s)}</b> <span class="chip ${s.kind === 'auto' ? 'blue' : 'green'}">${s.kind === 'auto' ? L('automatické', 'авто', 'auto') : L('ručné', 'ручное', 'manual')}</span>
        <div class="muted small">🕒 ${L('v hre', 'в игре', 'in game')} ${s.clock} · ${L('zisk', 'прибыль', 'profit')} ${fmtMoney(s.profit)} · ⭐ ${s.rep}</div>
        <div class="muted small">${fmtDate(s.ts)} (${fmtAgo(s.ts)})</div>
      </div>
      <button class="btn primary small" data-act="load" data-id="${s.id}">${L('Načítať', 'Загрузить', 'Load')}</button>
      <button class="btn small" data-act="delsave" data-id="${s.id}" title="${L('Zmazať', 'Удалить', 'Delete')}">🗑</button>
    </div>`).join('');
  openModal('saves', L('💾 Uložené hry', '💾 Сохранения', '💾 Saved games'), `
    ${rows || `<div class="empty">${L('Zatiaľ nemáš žiadne uložené hry.', 'Сохранений пока нет.', 'You have no saved games yet.')}</div>`}
    <p class="muted small">${L(`Najviac ${MAX_SAVES} uložení, zoradené od najnovšieho – pri ďalšom uložení sa najstaršie prepíše. Hra sa ukladá aj automaticky (pri odchode z hry a každých 30 s).`,
      `Не больше ${MAX_SAVES} сохранений, новые сверху – при следующем сохранении самое старое удаляется. Игра также сохраняется автоматически (при выходе и каждые 30 с).`,
      `At most ${MAX_SAVES} saves, newest first – the oldest is replaced by the next save. The game also saves automatically (when you leave and every 30 s).`)}</p>
    <div class="modal-actions"><button class="btn" data-act="close">${L('Zavrieť', 'Закрыть', 'Close')}</button></div>`, { wide: true });
}

/* ================= NASTAVENIA ================= */
function openSettings(from) {
  const sw = (key, label, hint) => `
    <label class="set-row"><span><b>${label}</b><small>${hint}</small></span>
      <span class="switch"><input type="checkbox" data-set="${key}" ${SETTINGS[key] ? 'checked' : ''}><span></span></span></label>`;
  const back = from === 'pause';
  closeModal(true);
  openModal('settings', L('⚙️ Nastavenia', '⚙️ Настройки', '⚙️ Settings'), `
    <div class="set-row"><span><b>${L('Jazyk', 'Язык', 'Language')}</b><small>${L('Slovenčina, ruština alebo angličtina.', 'Словацкий, русский или английский.', 'Slovak, Russian or English.')}</small></span>${langPickerHtml()}</div>
    ${volumeRowsHtml()}
    <div class="set-row"><span><b>${L('Rýchlosť plynutia času', 'Скорость времени', 'Game speed')}</b><small>${L('Koľko reálneho času trvá jedna herná hodina na mape.', 'Сколько реального времени длится один игровой час на карте.', 'How much real time one game hour on the map takes.')}</small></span>
      <span class="seg">${Object.entries(SPEEDS).map(([k, v]) =>
        `<button class="btn small ${SETTINGS.speed === k ? 'primary' : ''}" data-act="setspeed" data-val="${k}" data-from="${from || ''}">${v.label} <small>${v.sec} s</small></button>`).join('')}</span></div>
    ${sw('autoContinue', L('Pokračovať v poslednej hre pri spustení', 'Продолжать последнюю игру при запуске', 'Continue the last game on start'), L('Po otvorení stránky sa automaticky načíta posledné uloženie.', 'При открытии страницы автоматически загружается последнее сохранение.', 'The latest save loads automatically when the page opens.'))}
    ${sw('autosave', L('Automatické ukladanie', 'Автосохранение', 'Autosave'), L('Ukladá pri odchode z hry, do menu a každých 30 sekúnd.', 'Сохраняет при выходе из игры, в меню и каждые 30 секунд.', 'Saves when you leave the game, go to the menu, and every 30 seconds.'))}
    ${sw('shake', L('Otrasy obrazovky pri náraze', 'Тряска экрана при ударе', 'Screen shake on crash'), L('Pri jazde sa obrazovka pri zrážke zatrasie.', 'При вождении экран трясётся при столкновении.', 'The screen shakes when you crash while driving.'))}
    ${sw('tutorial', L('Zobrazovať návod', 'Показывать обучение', 'Show tutorial'), L('Krátky návod v scenári Pekáreň.', 'Короткое обучение в сценарии «Пекарня».', 'A short tutorial in the Bakery scenario.'))}
    ${back ? '' : `<div class="set-row"><span><b>${L('Vymazať všetky dáta', 'Удалить все данные', 'Delete all data')}</b><small>${L('Uložené hry, rekordy aj nastavenia.', 'Сохранения, рекорды и настройки.', 'Saved games, records and settings.')}</small></span><button class="btn small danger" data-act="wipe">${L('🗑 Vymazať', '🗑 Удалить', '🗑 Delete')}</button></div>`}
    <div class="modal-actions"><button class="btn primary" data-act="close">${back ? L('← Späť do pauzy', '← Назад в паузу', '← Back to pause') : L('Hotovo', 'Готово', 'Done')}</button></div>`,
    back ? { noResume: true, after: () => openPause() } : {});
  UI.settingsFrom = from;
}

/* ================= FAQ ================= */
function openFaq() {
  const qa = LANG === 'ru' ? [
    ['О чём игра?', 'Ты сотрудник логистической фирмы и за одну смену (06:00 – 14:00) побываешь во всех ролях цепочки поставок: водителем, оператором производства, кладовщиком и курьером. Цель – заработать прибыль и сохранить репутацию.'],
    ['Как управлять в мини-играх?', 'Вождение: <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> или стрелки, <kbd>пробел</kbd> = ручник. Производство: <kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>. Погрузка: <kbd>пробел</kbd>. Комплектация: <kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd>.'],
    ['Почему задача сгорела?', 'У каждой задачи есть лимит времени. Пока ты делаешь одну задачу, время остальных идёт в 4 раза медленнее, но всё равно идёт. Сгоревшая задача стоит штрафа и репутации.'],
    ['Как заработать деньги?', 'Деньги приходят только за доставленный заказ. Сырьё и ремонт машин стоят денег, штрафы тоже. Доставка вовремя повышает репутацию.'],
    ['Как работают сохранения?', `Игра сохраняется автоматически (при выходе, в меню и каждые 30 с). Вручную – в меню паузы. Сохранений не больше ${MAX_SAVES}, по времени – самое старое заменяется. При следующем запуске автоматически загружается последнее сохранение (можно отключить в настройках).`],
    ['Сколько раз можно начать заново?', `В одной игре не больше ${MAX_RESTARTS} раз (меню паузы → Начать заново).`],
    ['Как оценивается результат?', 'Прибыль (60 %), репутация (20 %) и доля заказов вовремя (20 %) → оценка от A до FX и 0 – 3 звезды. Лучшие результаты – под кнопкой 🏆 Рекорды.'],
    ['Где хранятся данные?', 'Только в твоём браузере (localStorage). Удалить их можно в настройках.'],
    ['Как сменить язык?', 'Кнопками SK / RU / EN в главном меню, в меню паузы или в настройках.']
  ] : LANG === 'en' ? [
    ['What is the game about?', 'You are an employee of a logistics company and during one shift (06:00 – 14:00) you take on every role in the supply chain: driver, production operator, warehouse worker and courier. The goal is to make a profit and keep your reputation.'],
    ['How do I control the mini-games?', 'Driving: <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows, <kbd>Space</kbd> = handbrake. Production: <kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>. Loading: <kbd>Space</kbd>. Order picking: <kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd>.'],
    ['Why did my task expire?', 'Every task has a time limit. While you do one task, time for the others runs 4× slower, but it still runs. An expired task costs a fine and reputation.'],
    ['How do I make money?', 'You get paid only for a delivered order. Materials and vehicle repairs cost money, and so do fines. On-time delivery raises your reputation.'],
    ['How does saving work?', `The game saves automatically (when you leave, go to the menu, and every 30 s). Save manually in the pause menu. There are at most ${MAX_SAVES} saves, sorted by time – the oldest is replaced. On the next start the latest save loads automatically (can be turned off in settings).`],
    ['How many times can I restart?', `At most ${MAX_RESTARTS}× per game (pause menu → Restart).`],
    ['How is the result scored?', 'Profit (60 %), reputation (20 %) and the share of on-time deliveries (20 %) → grade A to FX and 0 – 3 stars. Your best results are under the 🏆 Records button.'],
    ['Where is my data stored?', 'Only in your browser (localStorage). You can delete it in settings.'],
    ['How do I change the language?', 'With the SK / RU / EN buttons in the main menu, the pause menu or settings.']
  ] : [
    ['O čom je hra?', 'Si zamestnanec logistickej firmy a počas jednej zmeny (06:00 – 14:00) zastaneš všetky roly v dodávateľskom reťazci: vodiča, operátora výroby, skladníka aj kuriéra. Cieľom je dosiahnuť zisk a udržať si reputáciu.'],
    ['Ako sa ovládajú mini-hry?', 'Jazda: <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> alebo šípky, <kbd>medzerník</kbd> = ručná brzda. Výroba: <kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>. Nakládka: <kbd>medzerník</kbd>. Vychystávanie: <kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd>.'],
    ['Prečo mi úloha prepadla?', 'Každá úloha má časový limit. Kým robíš jednu úlohu, čas ostatných plynie 4× pomalšie, ale stále plynie. Prepadnutá úloha stojí pokutu a reputáciu.'],
    ['Ako zarobím peniaze?', 'Peniaze dostaneš až za doručenú objednávku. Suroviny a opravy vozidiel stoja peniaze, pokuty tiež. Včasné doručenie zvyšuje reputáciu.'],
    ['Ako funguje ukladanie?', `Hra sa ukladá automaticky (pri odchode z hry, do menu a každých 30 s). Ručne uložíš v menu pauzy. Uložení je najviac ${MAX_SAVES}, zoradené podľa času – najstaršie sa prepíše. Pri ďalšom spustení sa automaticky načíta posledné uloženie (dá sa vypnúť v nastaveniach).`],
    ['Koľkokrát môžem začať znova?', `V jednej hre najviac ${MAX_RESTARTS}× (menu pauzy → Začať znova).`],
    ['Ako sa hodnotí výsledok?', 'Zisk (60 %), reputácia (20 %) a podiel včas doručených objednávok (20 %) → známka A až FX a 0 – 3 hviezdičky. Najlepšie výsledky nájdeš pod tlačidlom 🏆 Rekordy.'],
    ['Kde sa ukladajú dáta?', 'Iba v tvojom prehliadači (localStorage). Vymazať ich môžeš v nastaveniach.'],
    ['Ako zmením jazyk?', 'Tlačidlami SK / RU / EN v hlavnom menu, v menu pauzy alebo v nastaveniach.']
  ];
  openModal('faq', L('❓ Často kladené otázky', '❓ Частые вопросы', '❓ Frequently asked questions'), `
    <div class="faq">${qa.map(([q, a], i) => `<details ${i === 0 ? 'open' : ''}><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>
    <div class="modal-actions"><button class="btn" data-act="help">${L('Podrobný návod', 'Подробная инструкция', 'Detailed guide')}</button><button class="btn primary" data-act="close">${L('Zavrieť', 'Закрыть', 'Close')}</button></div>`, { wide: true });
}

/* ================= REKORDY ================= */
function openRecords() {
  const h = loadHistory();
  const last10 = h.slice(0, 10);
  const b10 = bestOf(last10), bAll = bestOf(h);
  const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  const card = (title, r) => `<div class="rec-card"><span>${title}</span>${r
    ? `<div class="rec-grade g-${r.grade}">${r.grade}</div><b>${r.icon} ${scNameOf(r)}</b><div class="stars">${stars(r.stars)}</div>
       <small>${L('zisk', 'прибыль', 'profit')} ${fmtMoney(r.profit)} · ${L('skóre', 'очки', 'score')} ${r.points}/100${r.dev ? ' · 🛠' : ''}<br>${fmtDate(r.ts)}</small>`
    : `<small class="muted">${L('Zatiaľ žiadna dohraná hra.', 'Ещё нет завершённых игр.', 'No finished games yet.')}</small>`}</div>`;
  const rows = last10.map(r => `<tr class="${r === b10 ? 'best-row' : ''}"><td>${fmtDate(r.ts)}</td><td>${r.icon} ${scNameOf(r)}</td>
    <td><b>${r.grade}</b></td><td class="stars">${stars(r.stars)}</td><td>${fmtMoney(r.profit)}</td><td>${r.points}${r.dev ? ' 🛠' : ''}</td></tr>`).join('');
  const perSc = SCENARIOS.map(sc => {
    const b = bestOf(h.filter(r => r.scId === sc.id)) || loadBest()[sc.id];
    return `<div class="row"><span>${sc.icon} ${sc.name}</span><b>${b ? `${b.grade} ${stars(b.stars)} · ${fmtMoney(b.profit)}` : `<span class="muted">${L('nehrané', 'не сыграно', 'not played')}</span>`}</b></div>`;
  }).join('');
  openModal('records', L('🏆 Rekordy', '🏆 Рекорды', '🏆 Records'), `
    <div class="rec-top">${card(L('🥇 Najlepší za posledných 10 hier', '🥇 Лучший за последние 10 игр', '🥇 Best of the last 10 games'), b10)}${card(L('👑 Najlepší za celý čas', '👑 Лучший за всё время', '👑 Best of all time'), bAll)}</div>
    <h3 class="sub-h">${L('Posledné hry', 'Последние игры', 'Recent games')}</h3>
    ${rows ? `<table class="rec-table"><tr><th>${L('Dátum', 'Дата', 'Date')}</th><th>${L('Scenár', 'Сценарий', 'Scenario')}</th><th>${L('Známka', 'Оценка', 'Grade')}</th><th>${L('Hviezdy', 'Звёзды', 'Stars')}</th><th>${L('Zisk', 'Прибыль', 'Profit')}</th><th>${L('Skóre', 'Очки', 'Score')}</th></tr>${rows}</table>`
      : `<div class="empty">${L('Dohraj prvú zmenu a výsledok sa objaví tu.', 'Заверши первую смену, и результат появится здесь.', 'Finish your first shift and the result will appear here.')}</div>`}
    <h3 class="sub-h">${L('Najlepšie podľa scenára (celý čas)', 'Лучшее по сценариям (за всё время)', 'Best per scenario (all time)')}</h3>
    <div class="card">${perSc}</div>
    <p class="muted small">${L('🛠 = počas hry bol použitý vývojársky panel.', '🛠 = в игре использовалась панель разработчика.', '🛠 = the developer panel was used during the game.')}</p>
    <div class="modal-actions"><button class="btn primary" data-act="close">${L('Zavrieť', 'Закрыть', 'Close')}</button></div>`, { wide: true });
}

/* ================= UKONČENIE HRY ================= */
function quitGame() {
  showMenu('bye'); // uloží rozohranú hru
  window.close(); // funguje len ak okno otvoril skript – inak zostane obrazovka „Ďakujeme za hru“
}

function onGameEnd(r) {
  const sc = S.sc, st = S.stats;
  const stars = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars);
  renderAll(true);
  // počty podľa roly (kľúč = typ úlohy; staré uloženia mali kľúč = slovenský názov roly)
  const byRole = {};
  Object.entries(st.byRole).forEach(([k, n]) => { const name = TASK_TYPES[k] ? TASK_TYPES[k].role : k; byRole[name] = (byRole[name] || 0) + n; });
  const roles = Object.entries(byRole).map(([role, n]) => `<div class="row"><span>${role}</span><b>${n}×</b></div>`).join('')
    || `<div class="muted small">${L('Žiadne splnené úlohy.', 'Нет выполненных задач.', 'No completed tasks.')}</div>`;
  openModal('end', r.met ? L('🏆 Zmena úspešne ukončená!', '🏆 Смена успешно завершена!', '🏆 Shift completed successfully!') : L('📋 Koniec zmeny', '📋 Конец смены', '📋 End of shift'), `
    <div class="end-top">
      <div class="grade g-${r.grade}">${r.grade}</div>
      <div><div class="stars">${stars}</div>
        <div>${r.met ? L('Gratulujem, cieľ scenára je splnený.', 'Поздравляю, цель сценария выполнена.', 'Congratulations, the scenario goal is met.') : L('Cieľ sa tentoraz nepodarilo splniť – skús to znova.', 'В этот раз цель не выполнена – попробуй ещё раз.', 'The goal was not met this time – try again.')}</div>
        <div class="muted small">${L('Skóre', 'Очки', 'Score')} ${r.points} / 100</div></div>
    </div>
    <div class="end-grid">
      <div class="info-tile"><span>${L('Zisk', 'Прибыль', 'Profit')}</span><b class="${r.profit >= sc.target ? 'txt-ok' : 'txt-bad'}">${fmtMoney(r.profit)}</b><small>${L('cieľ', 'цель', 'goal')} ${fmtMoney(sc.target)}</small></div>
      <div class="info-tile"><span>${L('Reputácia', 'Репутация', 'Reputation')}</span><b>${r.rep} / 100</b></div>
      <div class="info-tile"><span>${L('Včas doručené', 'Доставлено вовремя', 'On-time deliveries')}</span><b>${Math.round(r.onTimePct * 100)} %</b><small>${L(`${st.onTime} včas · ${st.late} neskoro · ${st.lost} prepadnutých`, `вовремя: ${st.onTime} · опозд.: ${st.late} · сорвано: ${st.lost}`, `${st.onTime} on time · ${st.late} late · ${st.lost} lost`)}</small></div>
      <div class="info-tile"><span>${L('Tržby', 'Выручка', 'Revenue')}</span><b>${fmtMoney(st.revenue)}</b></div>
      <div class="info-tile"><span>${L('Náklady', 'Расходы', 'Costs')}</span><b>${fmtMoney(st.costs)}</b><small>${L('suroviny a opravy', 'сырьё и ремонт', 'materials and repairs')}</small></div>
      <div class="info-tile"><span>${L('Pokuty', 'Штрафы', 'Fines')}</span><b>${fmtMoney(st.penalties)}</b><small>${L(`${st.expired} prepadnutých úloh`, `просрочено задач: ${st.expired}`, `${st.expired} expired tasks`)}</small></div>
    </div>
    <h3 class="sub-h">${L('Splnené úlohy podľa rolí', 'Выполненные задачи по ролям', 'Completed tasks by role')}</h3>
    <div class="card">${roles}</div>
    <div class="modal-actions">
      <button class="btn" data-act="menu-now">${L('Späť do menu', 'В меню', 'Back to menu')}</button>
      <button class="btn primary" data-act="start" data-id="${sc.id}">${L('Hrať znova ↻', 'Играть снова ↻', 'Play again ↻')}</button>
    </div>`, { wide: true, noResume: true });
}

/* ================= PRÁCA NA ÚLOHE ================= */
function takeTask(id) {
  if (!S || S.ended || S.active || MG.active) return;
  const t = S.tasks.find(x => x.id === id);
  if (!t) return;
  const params = startTask(id);
  if (!params) { toast(L('⚠️ Túto úlohu teraz nie je možné začať.', '⚠️ Эту задачу сейчас нельзя начать.', '⚠️ This task cannot be started right now.'), 'error'); return; }
  $('#tooltip').classList.add('hidden');
  UI.hoverTask = null;
  // prevzatím úlohy sa hra automaticky odpauzuje – čas musí bežať počas úlohy aj po návrate na mapu
  if (UI.paused) { UI.paused = false; toast(L('▶ Hra pokračuje – prevzal si úlohu.', '▶ Игра продолжается – ты взял задачу.', '▶ Game resumed – you took a task.')); }
  runMinigame(TASK_TYPES[t.type].game, params,
    res => { const sum = finishTask(t, res); renderAll(); return sum; },
    () => {
      renderAll(true);
      if (S.time >= S.sc.shiftHours) endGame();
    });
}

/* ================= AKCIE ================= */
const ACTIONS = {
  start: d => startScenario(d.id),
  help: () => openHelp(),
  close: () => closeModal(),
  'menu-now': () => showMenu(),
  // hlavné menu
  // ak existuje uloženie, najprv sa opýta, či v ňom pokračovať
  play: () => {
    const last = latestSave();
    if (!last) { showMenu('scenarios'); return; }
    openModal('confirm', L('▶ Pokračovať v hre?', '▶ Продолжить игру?', '▶ Continue the game?'),
      `<p>${L('Máš uloženú rozohratú hru:', 'У тебя есть сохранённая игра:', 'You have a saved game in progress:')}</p>
      <div class="confirm-save"><span>${last.icon}</span><div><b>${scNameOf(last)}</b><small>🕒 ${last.clock} · ${fmtAgo(last.ts)}</small></div></div>
      <div class="modal-btns"><button class="btn primary big" data-act="load" data-id="${last.id}">▶ ${L('Pokračovať', 'Продолжить', 'Continue')}</button>
      <button class="btn" data-act="newgame">＋ ${L('Nová hra', 'Новая игра', 'New game')}</button></div>`);
  },
  newgame: () => { if (UI.modal) closeModal(true); showMenu('scenarios'); },
  'menu-back': () => showMenu('main'),
  saves: () => openSaves(),
  load: d => loadSave(listSaves().find(s => s.id === d.id)),
  delsave: d => { deleteSave(d.id); openSaves(); if (!S) showMenuInfoOnly(); },
  settings: d => openSettings(d.from),
  setspeed: d => { SETTINGS.speed = d.val; saveSettings(); openSettings(d.from || undefined); },
  wipe: (d, b) => {
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = L('Naozaj? Klikni znova', 'Точно? Нажми ещё раз', 'Sure? Click again'); return; }
    wipeAllData(); closeModal(true); applyStaticText(); showMenu('main');
    toast(L('🗑 Všetky dáta boli vymazané.', '🗑 Все данные удалены.', '🗑 All data has been deleted.'));
  },
  faq: () => openFaq(),
  records: () => openRecords(),
  quit: () => quitGame(),
  // menu pauzy
  pause: () => { if (UI.modal) return; UI.paused ? resumeGame() : openPause(); },
  resume: () => closeModal(),
  save: () => {
    const e = saveGame('manual');
    openPause(e ? L(`✅ Hra uložená (${fmtDate(e.ts)})`, `✅ Игра сохранена (${fmtDate(e.ts)})`, `✅ Game saved (${fmtDate(e.ts)})`)
      : L('❌ Uloženie zlyhalo – úložisko prehliadača nie je dostupné.', '❌ Не удалось сохранить – хранилище браузера недоступно.', '❌ Saving failed – browser storage is not available.'));
  },
  restart: (d, b) => {
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.innerHTML = L('↻ Naozaj začať znova? <small>Klikni ešte raz</small>', '↻ Точно начать заново? <small>Нажми ещё раз</small>', '↻ Really restart? <small>Click once more</small>'); return; }
    restartGame();
  },
  dev: () => { closeModal(true); openDevPanel(); },
  tomenu: () => showMenu('main'),
  take: d => takeTask(+d.id),
  tutdone: () => { S.tut.dismissed = true; renderTutorial(); },
  tuthide: d => { S.tut.hidden = +d.i; renderTutorial(); } // skryje aktuálny krok, ďalší sa ukáže sám
};

// „Prevziať úlohu“ reaguje už na stlačenie myši – zoznam úloh sa často prekresľuje
document.addEventListener('pointerdown', e => {
  if (MG.active || e.button !== 0) return;
  const b = e.target.closest('[data-act="take"]');
  if (b) { e.preventDefault(); takeTask(+b.dataset.id); }
});
document.addEventListener('click', e => {
  if (MG.active) return;
  const lb = e.target.closest('[data-lang]');
  if (lb) { setLang(lb.dataset.lang); return; }
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled || b.dataset.act === 'take') return;
  if (b.tagName === 'A') e.preventDefault();
  const fn = ACTIONS[b.dataset.act];
  if (fn) fn(b.dataset, b);
});
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && UI.modal && !['intro', 'end'].includes(UI.modal.type)) closeModal(); });
// prepínače v nastaveniach
$('#modal').addEventListener('change', e => {
  const k = e.target.dataset.set;
  if (k) { SETTINGS[k] = e.target.checked; saveSettings(); if (S) renderTutorial(); }
});

document.addEventListener('keydown', e => {
  if (MG.active) return;
  const closable = UI.modal && !['intro', 'end'].includes(UI.modal.type);
  if (e.code === 'Escape' && closable) { e.preventDefault(); closeModal(); return; }
  if ($('#game').classList.contains('hidden') || !S || S.ended) return;
  // medzerník zavrie menu pauzy (pokračovať)
  if (e.code === 'Space' && UI.modal && UI.modal.type === 'pause') { e.preventDefault(); closeModal(); return; }
  if (UI.modal) return;
  if (e.code === 'Escape') { e.preventDefault(); openPause(); return; }
  if (e.code === 'Space') { e.preventDefault(); ACTIONS.pause(); }
});

// iba obnoví informáciu pri tlačidle Hrať (bez opustenia hry)
function showMenuInfoOnly() {
  const last = latestSave();
  $('#play-info').innerHTML = last
    ? `${L('Pokračovať', 'Продолжить', 'Continue')}: ${last.icon} <b>${scNameOf(last)}</b> · ${last.clock} · ${fmtAgo(last.ts)}<br><a href="#" data-act="newgame">${L('＋ Začať novú hru', '＋ Начать новую игру', '＋ Start a new game')}</a>`
    : L('Začni novú pracovnú zmenu', 'Начни новую рабочую смену', 'Start a new work shift');
}

// zvýraznenie trasy pri prechode myšou nad úlohou
$('#tasks').addEventListener('mouseover', e => {
  const c = e.target.closest('[data-task]');
  UI.hoverTask = c ? +c.dataset.task : null;
});
$('#tasks').addEventListener('mouseleave', () => { UI.hoverTask = null; });

/* tooltip a kliknutie na mape */
const tip = () => $('#tooltip');
$('#map').addEventListener('mousemove', e => {
  const g = e.target.closest('.node');
  if (!g || !S) { tip().classList.add('hidden'); return; }
  tip().innerHTML = nodeTooltip(g.dataset.city, g.dataset.role);
  tip().classList.remove('hidden');
  tip().style.left = Math.min(e.clientX + 14, window.innerWidth - tip().offsetWidth - 8) + 'px';
  tip().style.top = (e.clientY + 14) + 'px';
});
$('#map').addEventListener('mouseleave', () => tip().classList.add('hidden'));
$('#map').addEventListener('click', e => {
  const g = e.target.closest('.node');
  if (!g || !S || S.ended) return;
  // klik na miesto -> prevziať najnaliehavejšiu úlohu, ktorá tam začína
  const t = S.tasks.filter(x => x.from === g.dataset.city).sort((a, b) => a.deadline - b.deadline)[0];
  if (t) takeTask(t.id);
});

/* ================= HERNÁ SLUČKA ================= */
function loop(ts) {
  const dt = Math.min(0.1, (ts - (UI.lastFrame || ts)) / 1000);
  UI.lastFrame = ts;
  if (S && !S.ended && !$('#game').classList.contains('hidden')) {
    const running = MG.active ? !MG.paused : !UI.paused;
    if (running) tick(dt * (MG.active ? SLOW : 1) / HOUR_SEC);
    if (!MG.active) {
      renderMapDynamic();
      if (ts - UI.lastPanel > 200) { UI.lastPanel = ts; renderKPIs(); renderLeft(); renderTasks(); renderTutorial(); drawChart(); }
    }
  }
  requestAnimationFrame(loop);
}

window.addEventListener('resize', () => { if (S) fitMap(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && S && !S.ended) {
    if (MG.active) { if (MG.active.state === 'play') togglePause(); } else if (!UI.modal) UI.paused = true;
    saveGame('auto');
  }
});
// automatické uloženie pri zatvorení/obnovení stránky a každých 30 s počas hry
window.addEventListener('pagehide', () => { if (S && !S.ended) saveGame('auto'); });
window.addEventListener('beforeunload', () => { if (S && !S.ended) saveGame('auto'); });
setInterval(() => { if (S && !S.ended && !$('#game').classList.contains('hidden')) saveGame('auto'); }, 30000);

// štart: pokračovať v poslednej uloženej hre, alebo hlavné menu
applyStaticText();
showMenu();
if (SETTINGS.autoContinue && latestSave()) loadSave(latestSave());
requestAnimationFrame(loop);
