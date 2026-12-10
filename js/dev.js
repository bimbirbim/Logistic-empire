'use strict';
/* =========================================================
   🛠 VÝVOJÁRSKY PANEL (CHEATY)
   ---------------------------------------------------------
   Otvára sa iba z menu pauzy (tlačidlo „🛠 Vývojársky panel“
   na mape aj v pauze mini-hry), zatvára sa krížikom ✕.
   Ak ho chceš úplne odstrániť: zmaž tento súbor a riadok
   <script src="js/dev.js"></script> v index.html.
   ========================================================= */
(function () {
  const STORE_KEY = 'logi_dev_v1';
  const DEV = Object.assign({ instant: false, noDamage: false, freeze: false, fast: false, noExpire: false },
    JSON.parse(localStorage.getItem(STORE_KEY) || '{}'));
  DEV.open = false; // panel je po spustení vždy skrytý
  const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(DEV));
  window.DEV = DEV;

  /* ---------- štýly ---------- */
  const css = document.createElement('style');
  css.textContent = `
  #dev-panel .dev-x { position: absolute; right: 8px; top: 6px; background: none; border: 0; color: #e6edf5; font-size: 16px; cursor: pointer; }
  #dev-panel { position: fixed; left: 10px; bottom: 10px; z-index: 9999; width: 300px; max-height: calc(100vh - 60px); overflow: auto;
    background: #121a26; color: #e6edf5; border: 2px solid #b3261e; border-radius: 10px; padding: 10px 12px;
    font: 13px system-ui, sans-serif; box-shadow: 0 8px 30px rgba(0,0,0,.6); }
  #dev-panel.hidden { display: none; }
  #dev-panel h3 { margin: 0 0 2px; font-size: 14px; color: #ff8a80; }
  #dev-panel .dev-warn { font-size: 11px; color: #ffb4a9; margin-bottom: 8px; }
  #dev-panel .dev-sec { margin-top: 10px; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #8295ad; }
  #dev-panel .dev-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 0; }
  #dev-panel .dev-btns { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
  #dev-panel button.dv { background: #233044; color: #e6edf5; border: 1px solid #34465f; border-radius: 6px; padding: 4px 8px;
    font: 600 12px system-ui, sans-serif; cursor: pointer; }
  #dev-panel button.dv:hover { background: #2f4160; }
  #dev-panel button.dv.neg { color: #ff9b91; } #dev-panel button.dv.pos { color: #7ee2a8; }
  #dev-panel button.dv.wide { width: 100%; background: #1d5a3a; border-color: #2c7d53; }
  #dev-panel button.dv:disabled { opacity: .4; cursor: default; }
  #dev-panel .dev-state { font-size: 12px; color: #b8c6d8; background: #0c121b; border-radius: 6px; padding: 5px 7px; margin-top: 6px; line-height: 1.5; }
  .dev-sw { position: relative; width: 38px; height: 20px; flex: none; }
  .dev-sw input { opacity: 0; width: 0; height: 0; }
  .dev-sw span { position: absolute; inset: 0; background: #3a4658; border-radius: 10px; transition: .15s; cursor: pointer; }
  .dev-sw span::before { content: ''; position: absolute; width: 14px; height: 14px; left: 3px; top: 3px; background: #fff; border-radius: 50%; transition: .15s; }
  .dev-sw input:checked + span { background: #2fbf71; }
  .dev-sw input:checked + span::before { transform: translateX(18px); }`;
  document.head.appendChild(css);

  /* ---------- HTML ---------- */
  const panel = document.createElement('div');
  panel.id = 'dev-panel';
  const sw = (key, label) => `<label class="dev-row"><span>${label}</span><span class="dev-sw"><input type="checkbox" data-dev="${key}"><span></span></span></label>`;
  // panel sa vykreslí pri každom otvorení – texty sú v aktuálnom jazyku
  const renderPanel = () => {
    panel.innerHTML = `
    <button class="dev-x" data-act="devclose" title="${L('Zavrieť', 'Закрыть', 'Close')}">✕</button>
    <h3>${L('🛠 Vývojársky panel', '🛠 Панель разработчика', '🛠 Developer panel')}</h3>
    <div class="dev-warn">${L('Cheaty na testovanie. Hra s použitým panelom je v rekordoch označená 🛠.', 'Читы для тестирования. Игра с панелью отмечается в рекордах значком 🛠.', 'Cheats for testing. A game where the panel was used is marked 🛠 in records.')}</div>
    <div class="dev-sec">${L('Prepínače', 'Переключатели', 'Toggles')}</div>
    ${sw('instant', L('⚡ Okamžité dokončenie úloh', '⚡ Мгновенное выполнение задач', '⚡ Instant task completion'))}
    ${sw('noDamage', L('🛡️ Bez poškodenia nákladu', '🛡️ Без повреждения груза', '🛡️ No cargo damage'))}
    ${sw('noExpire', L('♾️ Úlohy a objednávky neprepadajú', '♾️ Задачи и заказы не сгорают', '♾️ Tasks and orders never expire'))}
    ${sw('freeze', L('⏸ Zmraziť čas', '⏸ Заморозить время', '⏸ Freeze time'))}
    ${sw('fast', L('⏩ Zrýchlený čas ×5', '⏩ Ускорить время ×5', '⏩ Fast time ×5'))}
    <div class="dev-sec">${L('Aktuálna úloha', 'Текущая задача', 'Current task')}</div>
    <div class="dev-btns"><button class="dv wide" data-act="complete">${L('✅ Dokončiť úlohu perfektne', '✅ Выполнить задачу идеально', '✅ Complete task perfectly')}</button></div>
    <div class="dev-sec">${L('Peniaze', 'Деньги', 'Money')}</div>
    <div class="dev-btns">
      <button class="dv neg" data-cash="-1000">−1000 €</button><button class="dv neg" data-cash="-100">−100 €</button>
      <button class="dv pos" data-cash="100">+100 €</button><button class="dv pos" data-cash="1000">+1000 €</button>
      <button class="dv pos" data-cash="10000">+10 000 €</button></div>
    <div class="dev-sec">${L('Čas zmeny', 'Время смены', 'Shift time')}</div>
    <div class="dev-btns">
      <button class="dv neg" data-time="-1">⏪ −1 h</button><button class="dv neg" data-time="-0.25">−15 min</button>
      <button class="dv pos" data-time="0.25">+15 min</button><button class="dv pos" data-time="1">+1 h ⏩</button>
      <button class="dv" data-act="end">${L('🏁 Koniec zmeny', '🏁 Конец смены', '🏁 End shift')}</button></div>
    <div class="dev-sec">${L('Ostatné', 'Прочее', 'Other')}</div>
    <div class="dev-btns">
      <button class="dv neg" data-rep="-10">${L('Reputácia', 'Репутация', 'Reputation')} −10</button><button class="dv pos" data-rep="10">${L('Reputácia', 'Репутация', 'Reputation')} +10</button>
      <button class="dv pos" data-act="stock">${L('+10 surovín / výrobkov / skladu', '+10 сырья / продукции / склада', '+10 materials / products / stock')}</button></div>
    <div class="dev-state" id="dev-state">–</div>`;
    bindSwitches();
  };
  document.body.append(panel);

  const inGame = () => typeof S !== 'undefined' && S && !S.ended;
  const refresh = () => { if (inGame() && !MG.active && typeof renderAll === 'function') renderAll(true); };
  const devLog = msg => { if (inGame()) { S.devUsed = true; addLog('🛠 DEV: ' + msg, 'info'); } };

  /* ---------- perfektný výsledok mini-hry ---------- */
  function perfectResult(type, p) {
    if (type === 'drive') return { damage: 0, time: 20, km: p.km };
    if (type === 'qte') return { ok: p.count, bad: 0, count: p.count };
    if (type === 'qc') { const bad = p.items.filter(Boolean).length; return { passGood: p.count - bad, passBad: 0, rejGood: 0, rejBad: bad }; }
    if (type === 'load') return { ok: p.count, perfect: p.count, lost: 0 };
    if (type === 'sort') {
      const assigned = p.dests.map(() => 0);
      p.packages.forEach(d => assigned[d]++);
      return { assigned, wrong: 0 };
    }
    return {};
  }
  function completeCurrent() {
    const A = MG.active;
    if (!A || A.state === 'result') return false;
    if (inGame()) S.devUsed = true;
    hideMgCard();
    MG.paused = false;
    A.game.done = true;
    A.state = 'result';
    showResult(A.finish(perfectResult(A.type, A.params)));
    return true;
  }

  /* ---------- napojenie na hru (obalenie existujúcich funkcií) ---------- */
  const orig = { tick, runMinigame, finishTask, expireTask, loseOrder };
  window.tick = dt => orig.tick(dt * (DEV.freeze ? 0 : DEV.fast ? 5 : 1));
  window.runMinigame = function (...args) {
    orig.runMinigame(...args);
    if (DEV.instant) completeCurrent();
  };
  window.finishTask = function (t, res) {
    if (DEV.noDamage && res && res.damage !== undefined) res = { ...res, damage: 0 };
    return orig.finishTask(t, res);
  };
  window.expireTask = function (t) {
    if (DEV.noExpire) { t.deadline = S.time + 0.5; return; }
    return orig.expireTask(t);
  };
  window.loseOrder = function (o, why) {
    if (DEV.noExpire) { o.deadline = S.time + 0.5; return; }
    return orig.loseOrder(o, why);
  };

  /* ---------- ovládanie ---------- */
  const setOpen = v => { DEV.open = v; if (v) renderPanel(); panel.classList.toggle('hidden', !v); };
  window.openDevPanel = () => setOpen(true); // volá sa z menu pauzy

  function bindSwitches() {
    panel.querySelectorAll('[data-dev]').forEach(inp => {
      inp.checked = !!DEV[inp.dataset.dev];
      inp.addEventListener('change', () => {
        DEV[inp.dataset.dev] = inp.checked;
        if (inp.checked && inGame()) S.devUsed = true;
        if (inp.dataset.dev === 'freeze' && inp.checked) { DEV.fast = false; panel.querySelector('[data-dev="fast"]').checked = false; }
        if (inp.dataset.dev === 'fast' && inp.checked) { DEV.freeze = false; panel.querySelector('[data-dev="freeze"]').checked = false; }
        save();
        inp.blur();
      });
    });
  }

  panel.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    e.stopPropagation(); // tlačidlá panelu nesmú spúšťať akcie hry
    b.blur();
    if (b.dataset.act === 'devclose') { setOpen(false); return; }
    if (b.dataset.act === 'complete') { completeCurrent(); return; }
    if (!inGame()) return;
    if (b.dataset.cash) {
      const v = +b.dataset.cash;
      S.cash += v;
      devLog(`${v > 0 ? '+' : ''}${fmtMoney(v)}`);
    } else if (b.dataset.time) {
      const h = +b.dataset.time;
      if (h > 0) {
        orig.tick(Math.min(h, S.sc.shiftHours - S.time)); // normálne plynutie (vzniknú objednávky, úlohy môžu prepadnúť)
      } else {
        S.time = Math.max(0, S.time + h);
        S.cashHist = S.cashHist.filter(p => p.t <= S.time);
        S.nextSample = S.time;
      }
      devLog(`${L('čas', 'время', 'time')} ${h > 0 ? '+' : ''}${Math.round(h * 60)} min → ${clock(S.time)}`);
    } else if (b.dataset.rep) {
      S.rep = clamp(S.rep + +b.dataset.rep, 0, 100);
      devLog(`${L('reputácia', 'репутация', 'reputation')} → ${S.rep}`);
    } else if (b.dataset.act === 'stock') {
      S.mats += 10; S.prod += 10; S.stock += 10;
      devLog(L('+10 surovín, výrobkov a tovaru v sklade', '+10 сырья, продукции и товара на складе', '+10 materials, products and stock'));
    } else if (b.dataset.act === 'end') {
      if (MG.active) completeCurrent();
      S.time = S.sc.shiftHours;
      if (!S.active) endGame();
      return;
    }
    refresh();
  });

  // živý stav
  setInterval(() => {
    const st = document.getElementById('dev-state');
    const btn = panel.querySelector('[data-act="complete"]');
    if (!st || !btn) return;
    btn.disabled = !(MG.active && MG.active.state !== 'result');
    if (!inGame()) { st.textContent = L('Hra nebeží – spusti scenár.', 'Игра не запущена – начни сценарий.', 'No game running – start a scenario.'); return; }
    st.innerHTML = `💶 ${fmtMoney(S.cash)} (${L('zisk', 'прибыль', 'profit')} ${fmtMoney(profit())}) · ⭐ ${S.rep}<br>🕒 ${clock(S.time)} / ${clock(S.sc.shiftHours)} · ${L('úloh', 'задач', 'tasks')} ${S.tasks.length}` +
      `<br>${L('Suroviny', 'Сырьё', 'Materials')} ${S.mats} · ${L('výrobky', 'продукция', 'products')} ${S.prod} · ${L('naložené', 'погружено', 'loaded')} ${S.loaded} · ${L('sklad', 'склад', 'stock')} ${S.stock}`;
  }, 250);

  setOpen(false);
})();
