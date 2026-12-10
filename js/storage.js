'use strict';
/* =========================================================
   Logistické impérium – ukladanie hier, nastavenia a história výsledkov
   (všetko v localStorage prehliadača)
   ========================================================= */

const SAVE_KEY = 'logi_saves_v1';
const SETTINGS_KEY = 'logi_settings_v1';
const HISTORY_KEY = 'logi_history_v1';
const MAX_SAVES = 5;
const MAX_RESTARTS = 3;

const lsGet = (k, def) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

/* ---------------- NASTAVENIA ---------------- */
const SETTINGS_DEFAULT = { lang: 'sk', autoContinue: true, autosave: true, speed: 'normal', shake: true, tutorial: true, sfxVol: 70, musicVol: 40 };
const SPEEDS = i18nify({
  slow: { label: ['Pomalá', 'Медленная', 'Slow'], sec: 36 },
  normal: { label: ['Normálna', 'Обычная', 'Normal'], sec: 27 },
  fast: { label: ['Rýchla', 'Быстрая', 'Fast'], sec: 20 }
});
const SETTINGS = Object.assign({}, SETTINGS_DEFAULT, lsGet(SETTINGS_KEY, {}));
function applySettings() {
  HOUR_SEC = (SPEEDS[SETTINGS.speed] || SPEEDS.normal).sec;
  LANG = ['sk', 'ru', 'en'].includes(SETTINGS.lang) ? SETTINGS.lang : 'sk';
}
const LOCALE = () => L('sk-SK', 'ru-RU', 'en-GB');
function saveSettings() { lsSet(SETTINGS_KEY, SETTINGS); applySettings(); }
applySettings();

/* ---------------- ULOŽENÉ HRY ---------------- */
// stav hry -> JSON (odkazy na scenár, obchody a dodávateľov sa ukladajú ako indexy)
function serializeGame() {
  const sc = S.sc;
  const state = {
    ...S,
    sc: sc.id,
    active: null, // rozrobená mini-hra sa neukladá – úloha sa vráti do zoznamu
    orders: S.orders.map(o => ({ ...o, store: sc.stores.indexOf(o.store), status: o.status === 'active' ? 'ready' : o.status })),
    tasks: S.tasks.map(t => ({ ...t, supplier: t.supplier ? sc.suppliers.indexOf(t.supplier) : undefined })),
    logHtml: (document.getElementById('log-list') || {}).innerHTML || ''
  };
  return state;
}
function deserializeGame(state) {
  const sc = SCENARIOS.find(s => s.id === state.sc);
  if (!sc) throw new Error('Neznámy scenár');
  const g = { ...state, sc, active: null };
  g.orders = state.orders.map(o => ({ ...o, store: sc.stores[o.store] }));
  g.tasks = state.tasks.map(t => ({ ...t, supplier: t.supplier !== undefined && t.supplier !== null ? sc.suppliers[t.supplier] : undefined }));
  delete g.logHtml;
  if (typeof g.qc !== 'number') g.qc = 0; // staršie uloženia ešte nemali kontrolu kvality
  return g;
}

function listSaves() {
  return lsGet(SAVE_KEY, []).sort((a, b) => b.ts - a.ts); // najnovšie navrchu
}
function latestSave() { return listSaves()[0] || null; }

// kind: 'auto' (prepíše automatické uloženie tejto hry) alebo 'manual' (nový záznam)
function saveGame(kind = 'manual') {
  if (!S || S.ended) return null;
  if (kind === 'auto' && !SETTINGS.autosave) return null;
  const sc = S.sc;
  const entry = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    runId: S.runId, kind, ts: Date.now(),
    scId: sc.id, scName: sc.name, icon: sc.icon,
    clock: clock(S.time), profit: Math.round(profit()), rep: Math.round(S.rep),
    state: serializeGame()
  };
  let saves = listSaves();
  if (kind === 'auto') saves = saves.filter(s => !(s.kind === 'auto' && s.runId === S.runId));
  saves.unshift(entry);
  saves = saves.sort((a, b) => b.ts - a.ts).slice(0, MAX_SAVES); // max. 5 – najstaršie vypadnú
  if (!lsSet(SAVE_KEY, saves)) return null;
  return entry;
}
function deleteSave(id) { lsSet(SAVE_KEY, listSaves().filter(s => s.id !== id)); }
// po skončení zmeny už nemá zmysel pokračovať z jej automatického uloženia
function dropAutosave(runId) { lsSet(SAVE_KEY, listSaves().filter(s => !(s.kind === 'auto' && s.runId === runId))); }

function fmtAgo(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return L('práve teraz', 'только что', 'just now');
  if (s < 3600) { const m = Math.floor(s / 60); return L(`pred ${m} min`, `${m} мин назад`, `${m} min ago`); }
  if (s < 86400) { const h = Math.floor(s / 3600); return L(`pred ${h} h`, `${h} ч назад`, `${h} h ago`); }
  return new Date(ts).toLocaleDateString(LOCALE());
}
function fmtDate(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString(LOCALE()) + ' ' + d.toLocaleTimeString(LOCALE(), { hour: '2-digit', minute: '2-digit' });
}

/* ---------------- HISTÓRIA VÝSLEDKOV (rekordy) ---------------- */
function loadHistory() { return lsGet(HISTORY_KEY, []); }
function recordHistory(r) {
  const h = loadHistory();
  h.unshift({ ts: Date.now(), scId: S.sc.id, scName: S.sc.name, icon: S.sc.icon, grade: r.grade, stars: r.stars,
    points: r.points, profit: Math.round(r.profit), rep: r.rep, met: r.met, dev: !!S.devUsed });
  lsSet(HISTORY_KEY, h.slice(0, 500));
}
const bestOf = list => list.reduce((b, x) => (!b || x.points > b.points || (x.points === b.points && x.profit > b.profit) ? x : b), null);

function wipeAllData() {
  [SAVE_KEY, HISTORY_KEY, SETTINGS_KEY, 'logi_best_v2'].forEach(k => { try { localStorage.removeItem(k); } catch (e) { /* */ } });
  const lang = SETTINGS.lang; // zvolený jazyk ostáva
  Object.assign(SETTINGS, SETTINGS_DEFAULT, { lang });
  saveSettings();
}
