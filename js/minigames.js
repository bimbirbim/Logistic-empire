'use strict';
/* =========================================================
   Logistické impérium – mini-hry pre jednotlivé roly
   drive = vodič (WASD + medzerník), qte = operátor výroby,
   load = nakládka (časovanie), sort = vychystávanie (šípky)
   ========================================================= */

const MG = { active: null, paused: false, keys: new Set(), raf: 0 };

/* ================= RÁMEC ================= */
function runMinigame(type, params, finish, close) {
  const root = document.getElementById('mg');
  root.innerHTML = `<canvas id="mg-canvas"></canvas><div id="mg-hud" class="mg-hud"></div>
    <div id="mg-msg" class="mg-msg"></div><div id="mg-card" class="mg-card-wrap hidden"></div>`;
  root.classList.remove('hidden');
  const game = MINIGAMES[type](params);
  MG.active = { type, game, params, cv: root.querySelector('#mg-canvas'), finish, close, state: 'intro', last: 0, hudT: 0, hudHtml: '' };
  MG.paused = false;
  MG.keys.clear();
  resizeMg();
  showMgCard(`<div class="mg-role">${params.roleIcon} ${params.role}</div>
      <h2>${game.title}</h2><p>${game.intro}</p>
      <div class="mg-controls">${game.controls}</div>
      <p class="mg-note">${L('⏳ Kým pracuješ na tejto úlohe, čas ostatných úloh plynie 4× pomalšie.', '⏳ Пока ты работаешь над этой задачей, время остальных задач идёт в 4 раза медленнее.', '⏳ While you work on this task, time for other tasks runs 4× slower.')}</p>`,
    [[L('Začať ▶ (Enter)', 'Начать ▶ (Enter)', 'Start ▶ (Enter)'), () => { hideMgCard(); MG.active.state = 'play'; }, true]]);
  cancelAnimationFrame(MG.raf);
  MG.raf = requestAnimationFrame(mgLoop);
}

function mgLoop(ts) {
  const A = MG.active;
  if (!A) return;
  const dt = Math.min(0.05, (ts - (A.last || ts)) / 1000);
  A.last = ts;
  const g = A.game;
  if (A.state === 'play' && !MG.paused) {
    g.update(dt, MG.keys);
    if (g.done) {
      A.state = 'result';
      showResult(A.finish(g.result));
    }
  }
  const cv = A.cv, ctx = cv.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  // scéna sa kreslí vo virtuálnej veľkosti ~1280×760 a zmenší/zväčší sa podľa okna -> na malom displeji sa nič neprekrýva
  const s = mgScale(cv);
  ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
  g.draw(ctx, cv.clientWidth / s, cv.clientHeight / s, A.state);
  if (ts - A.hudT > 90) {
    A.hudT = ts;
    const h = g.hud();
    if (h !== A.hudHtml) { A.hudHtml = h; document.getElementById('mg-hud').innerHTML = h; }
  }
  MG.raf = requestAnimationFrame(mgLoop);
}

function mgScale(cv) { return clamp(Math.min(cv.clientWidth / 1280, cv.clientHeight / 760), 0.5, 1.6); }
function resizeMg() {
  if (!MG.active) return;
  const cv = MG.active.cv, dpr = window.devicePixelRatio || 1;
  cv.width = cv.clientWidth * dpr;
  cv.height = cv.clientHeight * dpr;
}
window.addEventListener('resize', resizeMg);

function showMgCard(html, buttons) {
  const wrap = document.getElementById('mg-card');
  wrap.innerHTML = `<div class="mg-card">${html}<div class="mg-btns">${buttons.map((b, i) =>
    `<button class="btn ${b[2] ? 'primary big' : ''}" data-mgbtn="${i}">${b[0]}</button>`).join('')}</div></div>`;
  wrap.classList.remove('hidden');
  MG.cardButtons = buttons;
  wrap.querySelectorAll('[data-mgbtn]').forEach(b => b.addEventListener('click', () => { b.blur(); buttons[+b.dataset.mgbtn][1](); }));
}
function hideMgCard() {
  document.getElementById('mg-card').classList.add('hidden');
  MG.cardButtons = null;
}

function showResult(sum) {
  SND.play(sum.good === false ? 'fail' : 'success');
  showMgCard(`<div class="mg-result-icon">${sum.icon}</div><h2>${sum.title}</h2>
    <ul class="mg-lines">${sum.lines.map(l => `<li>${l}</li>`).join('')}</ul>`,
    [[L('Späť na mapu ▶ (Enter)', 'Назад к карте ▶ (Enter)', 'Back to map ▶ (Enter)'), endMinigame, true]]);
}

function endMinigame() {
  const A = MG.active;
  cancelAnimationFrame(MG.raf);
  MG.active = null;
  MG.paused = false;
  MG.keys.clear();
  const root = document.getElementById('mg');
  root.classList.add('hidden');
  root.innerHTML = '';
  if (A && A.close) A.close();
}

function togglePause() {
  const A = MG.active;
  if (!A || A.state !== 'play') return;
  MG.paused = true;
  showMgPause();
}
function showMgPause() {
  const A = MG.active;
  const langs = typeof langPickerHtml === 'function' ? langPickerHtml() : '';
  showMgCard(`<h2>⏸ ${L('Pauza', 'Пауза', 'Paused')}</h2><p>${L('Hra je pozastavená. Ak úlohu vzdáš, vráti sa do zoznamu úloh.', 'Игра на паузе. Если сдашься, задача вернётся в список.', 'The game is paused. If you give up, the task returns to the list.')}</p>${langs}${volumeRowsHtml()}`, [
    [L('Pokračovať (Enter)', 'Продолжить (Enter)', 'Continue (Enter)'), () => { hideMgCard(); MG.paused = false; }, true],
    [L('Vzdať úlohu', 'Сдаться', 'Give up task'), () => { hideMgCard(); MG.paused = false; A.state = 'result'; showResult(A.finish({ abandoned: true })); }],
    ...(typeof openDevPanel === 'function' ? [[L('🛠 Vývojársky panel', '🛠 Панель разработчика', '🛠 Developer panel'), () => openDevPanel()]] : [])
  ]);
  // prepínač jazyka priamo v pauze mini-hry
  document.querySelectorAll('#mg-card [data-lang]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    setLang(b.dataset.lang);
    showMgPause();
  }));
}

let msgTimer = 0;
function mgFlash(text, cls = '', snd) {
  SND.play(snd || (cls === 'good' ? 'good' : cls === 'bad' ? 'bad' : 'warn'));
  const el = document.getElementById('mg-msg');
  if (!el) return;
  el.textContent = text;
  el.className = 'mg-msg show ' + cls;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { el.className = 'mg-msg ' + cls; }, 900);
}

window.addEventListener('keydown', e => {
  if (!MG.active) return;
  if (MG.cardButtons) {
    if (e.code === 'Space') e.preventDefault();
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) { e.preventDefault(); MG.cardButtons[0][1](); }
    return;
  }
  if (e.code === 'Escape') { togglePause(); return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) { MG.keys.add(e.code); return; }
  MG.keys.add(e.code);
  if (MG.active.state === 'play' && !MG.paused && MG.active.game.onKey) MG.active.game.onKey(e);
});
window.addEventListener('keyup', e => MG.keys.delete(e.code));
window.addEventListener('blur', () => MG.keys.clear());

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
// stmavenie (k < 0) / zosvetlenie (k > 0) farby #rrggbb
function shadeColor(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = c => Math.round(clamp(k < 0 ? c * (1 + k) : c + (255 - c) * k, 0, 255));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
// výstražný žlto-čierny pás
function hazardRect(ctx, x, y, w, h, step = 14) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = '#f2b705'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#1f2a37';
  for (let k = -h; k < w + h; k += step * 2) {
    ctx.beginPath(); ctx.moveTo(x + k, y + h); ctx.lineTo(x + k + h, y); ctx.lineTo(x + k + h + step, y); ctx.lineTo(x + k + step, y + h); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
// kartónová krabica (pohľad spredu) s páskou a štítkom
function drawBox(ctx, x, y, w, h, opts = {}) {
  const base = opts.color || '#c99a5e';
  ctx.fillStyle = 'rgba(0,0,0,.18)'; roundRect(ctx, x + 3, y + 4, w, h, 4); ctx.fill();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, shadeColor(base, 0.12)); g.addColorStop(1, shadeColor(base, -0.08));
  ctx.fillStyle = g; roundRect(ctx, x, y, w, h, 4); ctx.fill();
  ctx.strokeStyle = shadeColor(base, -0.3); ctx.lineWidth = 1.5; roundRect(ctx, x, y, w, h, 4); ctx.stroke();
  // vlnitá lepenka na hrane a šev klopy
  ctx.strokeStyle = 'rgba(110,75,35,.28)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x + 2, y + h * 0.16); ctx.lineTo(x + w - 2, y + h * 0.16); ctx.stroke();
  if (w > 40) for (let k = x + 4; k < x + w - 4; k += 3) { ctx.beginPath(); ctx.moveTo(k, y + 1.5); ctx.lineTo(k, y + 3.5); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x + w / 2 - w * 0.08, y, w * 0.16, h); // páska
  ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x + w / 2 - w * 0.08, y, w * 0.03, h);
  if (w > 50 && h > 40) { // tlač „↑↑ hore“
    ctx.fillStyle = 'rgba(60,40,20,.45)'; ctx.font = `700 ${Math.round(h * 0.16)}px "Segoe UI", sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('↑↑', x + 4, y + h * 0.2);
  }
  if (opts.label !== false && w > 30) {
    ctx.fillStyle = '#fff'; ctx.fillRect(x + w * 0.58, y + h * 0.5, w * 0.32, h * 0.32);
    ctx.fillStyle = '#1f2a37';
    for (let k = 0; k < 5; k++) ctx.fillRect(x + w * 0.61 + k * w * 0.05, y + h * 0.56, k % 2 ? 1 : 2, h * 0.18);
  }
}
// textúra betónu (vytvorí sa raz): zrnká, drobné škvrny, jemné praskliny
let concreteCv = null;
function concretePattern(ctx) {
  if (!concreteCv) {
    concreteCv = document.createElement('canvas'); concreteCv.width = concreteCv.height = 200;
    const c = concreteCv.getContext('2d');
    c.fillStyle = '#d3d9df'; c.fillRect(0, 0, 200, 200);
    for (let k = 0; k < 900; k++) { c.fillStyle = Math.random() < 0.5 ? 'rgba(90,105,120,.10)' : 'rgba(255,255,255,.35)'; c.fillRect(Math.random() * 200, Math.random() * 200, 1.5, 1.5); }
    for (let k = 0; k < 5; k++) { c.fillStyle = 'rgba(100,110,120,.06)'; c.beginPath(); c.ellipse(Math.random() * 200, Math.random() * 200, rand(10, 26), rand(6, 14), Math.random() * 3, 0, Math.PI * 2); c.fill(); }
    c.strokeStyle = 'rgba(90,100,110,.18)'; c.lineWidth = 0.8;
    for (let k = 0; k < 2; k++) { let x = Math.random() * 200, y = Math.random() * 200; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 5; j++) { x += rand(-12, 12); y += rand(4, 12); c.lineTo(x, y); } c.stroke(); }
  }
  return ctx.createPattern(concreteCv, 'repeat');
}
// drevená paleta (bočný pohľad) s letokruhmi
function drawWoodPallet(ctx, x, y, w) {
  const plank = (px, py, pw, ph, col) => {
    ctx.fillStyle = col; ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = 'rgba(90,60,25,.35)'; ctx.lineWidth = 0.8;
    for (let k = 1; k < 3; k++) { ctx.beginPath(); ctx.moveTo(px, py + ph * k / 3); ctx.bezierCurveTo(px + pw * 0.3, py + ph * k / 3 - 1, px + pw * 0.6, py + ph * k / 3 + 1, px + pw, py + ph * k / 3); ctx.stroke(); }
  };
  plank(x, y, w, 7, '#b8884f');
  [0, 0.5, 1].forEach(k => plank(x + k * (w - 16), y + 7, 16, 8, '#8f6636'));
  plank(x, y + 15, w, 5, '#a87c47');
  ctx.fillStyle = '#5f6f84'; [0.1, 0.9].forEach(k => ctx.fillRect(x + k * w - 1, y + 2, 2, 2)); // klince
}
// betónová podlaha haly s dilatačnými škárami
function floorFill(ctx, x, y, w, h) {
  ctx.fillStyle = concretePattern(ctx); ctx.fillRect(x, y, w, h);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(60,80,100,.08)');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(120,135,150,.25)'; ctx.lineWidth = 1;
  for (let k = x; k < x + w; k += 160) { ctx.beginPath(); ctx.moveTo(k, y); ctx.lineTo(k, y + h); ctx.stroke(); }
}

// detaily priemyselnej steny: potrubie s objímkami, káblový žľab, nity, hasiaci prístroj, rozvádzač
function wallDetail(ctx, W, y0, y1) {
  const py = y0 + 26;
  ctx.fillStyle = 'rgba(0,0,0,.08)'; ctx.fillRect(0, py + 4, W, 10);
  const pg = ctx.createLinearGradient(0, py - 6, 0, py + 6);
  pg.addColorStop(0, '#b9c3cd'); pg.addColorStop(.45, '#f1f4f7'); pg.addColorStop(1, '#8e99a6');
  ctx.fillStyle = pg; ctx.fillRect(0, py - 6, W, 12);
  ctx.fillStyle = '#d2453f'; ctx.fillRect(0, py + 12, W, 4); // červené potrubie (požiarny rozvod)
  ctx.fillStyle = '#6b7684';
  for (let x = 60; x < W; x += 180) { ctx.fillRect(x, py - 8, 6, 26); ctx.fillRect(x - 3, py - 9, 12, 3); }
  ctx.fillStyle = '#c8d0d8'; ctx.fillRect(0, py + 22, W, 5); // káblový žľab
  ctx.fillStyle = 'rgba(80,95,110,.35)';
  for (let x = 6; x < W; x += 14) ctx.fillRect(x, py + 23, 6, 3);
  ctx.fillStyle = 'rgba(80,95,110,.25)';
  for (let x = 14; x < W; x += 28) { ctx.beginPath(); ctx.arc(x, y1 - 8, 1.6, 0, Math.PI * 2); ctx.fill(); } // nity pri spodku
  // hasiaci prístroj
  const hx = W * 0.38, hy = py + 70;
  ctx.fillStyle = '#fff'; ctx.fillRect(hx - 14, hy - 30, 28, 22);
  ctx.fillStyle = '#d2453f'; ctx.font = '900 14px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🧯', hx, hy - 19);
  ctx.fillStyle = '#d2453f'; roundRect(ctx, hx - 8, hy, 16, 40, 6); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(hx - 5, hy + 4, 3, 30);
  ctx.fillStyle = '#1f2a37'; ctx.fillRect(hx - 4, hy - 5, 8, 6);
  // rozvádzač
  const ex = W * 0.84, ey = py + 44;
  ctx.fillStyle = '#9aa5b2'; roundRect(ctx, ex - 24, ey, 48, 62, 4); ctx.fill();
  ctx.fillStyle = '#b8c2cc'; roundRect(ctx, ex - 21, ey + 3, 42, 56, 3); ctx.fill();
  ctx.fillStyle = '#f2b705'; ctx.beginPath(); ctx.moveTo(ex, ey + 12); ctx.lineTo(ex + 9, ey + 28); ctx.lineTo(ex - 9, ey + 28); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1f2a37'; ctx.font = '900 10px "Segoe UI", sans-serif'; ctx.fillText('⚡', ex, ey + 23);
  ctx.fillStyle = '#5f6f84'; ctx.fillRect(ex + 14, ey + 28, 3, 10);
}

function bigText(ctx, text, x, y, size, color = '#fff') {
  ctx.font = `800 ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = size / 6;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(23,58,99,.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/* ================= 1) JAZDA – vodič / kuriér ================= */
function makeDrive(p) {
  const truck = p.vehicle !== 'van';
  const V = truck
    ? { acc: 230, brake: 470, maxV: 340, turn: 1.9, len: 66, wid: 26, body: '#f7f9fb', cab: '#23528a' }
    : { acc: 320, brake: 540, maxV: 400, turn: 2.5, len: 46, wid: 22, body: '#f07c1b', cab: '#fff4e6' }; // kuriérska dodávka – oranžová
  const city = !truck; // kuriér jazdí mestom, kamión po diaľnici cez polia
  const ROAD = 140, LANE = 34;

  // --- cesta: náhodne kľukatá, smer podľa skutočnej polohy miest ---
  const A = CITIES[p.from], B = CITIES[p.to];
  const baseH = Math.atan2(B.y - A.y, B.x - A.x);
  const segs = clamp(Math.round(p.km / 8) + 6, 12, 30);
  const ctrl = [{ x: 0, y: 0 }];
  let hh = baseH;
  for (let i = 0; i < segs; i++) {
    if (i >= 2) hh = clamp(hh + rand(-0.65, 0.65), baseH - 1.05, baseH + 1.05);
    const q = ctrl[ctrl.length - 1];
    ctrl.push({ x: q.x + Math.cos(hh) * 280, y: q.y + Math.sin(hh) * 280 });
  }
  const cat = (a, b, c, d, t) => {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  };
  const path = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < 14; k++) {
      const t = k / 14;
      path.push({ x: cat(p0.x, p1.x, p2.x, p3.x, t), y: cat(p0.y, p1.y, p2.y, p3.y, t) });
    }
  }
  path.push({ ...ctrl[ctrl.length - 1] });
  const N = path.length;
  for (let i = 0; i < N; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(N - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    path[i].tx = dx / l; path[i].ty = dy / l; path[i].nx = -dy / l; path[i].ny = dx / l; // n = pravá strana
    // vzdialenosť od začiatku trasy – podľa nej sa ukotví prerušovaná čiara, aby neblikala
    path[i].d = i ? path[i - 1].d + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y) : 0;
  }
  const at = (s, off = 0) => {
    const i = clamp(Math.floor(s), 0, N - 2), f = clamp(s - i, 0, 1);
    const a = path[i], b = path[i + 1];
    return { x: a.x + (b.x - a.x) * f + a.nx * off, y: a.y + (b.y - a.y) * f + a.ny * off, h: Math.atan2(a.ty, a.tx) };
  };
  const nearest = (x, y, from, to) => {
    let best = Infinity, bi = from;
    for (let i = Math.max(0, from); i <= Math.min(N - 1, to); i++) {
      const d = (path[i].x - x) ** 2 + (path[i].y - y) ** 2;
      if (d < best) { best = d; bi = i; }
    }
    return { i: bi, d: Math.sqrt(best) };
  };

  // --- prekážky ---
  const cones = [], oils = [], trees = [], houses = [], traffic = [];
  const SPAWN_MAX = N - 40; // autá sa nerodia bližšie ako ~800 px pred cieľom
  // prekážky na ceste – na želanie polovičná veľkosť (kužele r 9→4.5, olej r 26→13) a polovičná škoda
  for (let i = 40; i < N - 30; i += randi(30, 52)) {
    const P = path[i], side = Math.random() < 0.5 ? 1 : -1;
    if (Math.random() < 0.28) oils.push({ x: P.x + P.nx * side * 30, y: P.y + P.ny * side * 30, r: 13 });
    else for (let c = 0; c < 3; c++) {
      const off = side * (20 + c * 9);
      cones.push({ x: P.x + P.nx * off + P.tx * c * 5, y: P.y + P.ny * off + P.ty * c * 5, r: 4.5, hit: false, vx: 0, vy: 0 });
    }
  }
  // kamión: polia pri diaľnici; kuriér: mestské bloky, lampy, priechody
  const fields = [], blocks = [], lamps = [], zebras = [];
  if (!city) for (let i = 10; i < N - 10; i += randi(9, 16)) {
    const P = path[i], side = Math.random() < 0.5 ? 1 : -1, d = ROAD / 2 + rand(190, 330);
    const x = P.x + P.nx * side * d, y = P.y + P.ny * side * d, fw = rand(200, 300), fh = rand(150, 230);
    if (nearest(x, y, i - 60, i + 60).d > ROAD / 2 + Math.max(fw, fh) / 2 + 20) fields.push({ x, y, w: fw, h: fh, a: Math.atan2(P.ty, P.tx) + rand(-0.2, 0.2), c: pick(['#e3c86b', '#9ccf6a', '#b48a5a', '#d9b44a']) });
  }
  if (city) {
    for (let i = 12; i < N - 12; i += randi(4, 6)) for (const side of [1, -1]) {
      const P = path[i], bw = rand(70, 120), bd = rand(60, 110), d = ROAD / 2 + 46 + bd / 2;
      const x = P.x + P.nx * side * d, y = P.y + P.ny * side * d;
      if (nearest(x, y, i - 40, i + 40).d > ROAD / 2 + 40 + bd / 2 - 6) blocks.push({ x, y, w: bw, h: bd, a: Math.atan2(P.ty, P.tx), c: pick(['#cfd6de', '#e3d9c6', '#c9b8a6', '#b9c4cf', '#d8c9b4']), ac: randi(1, 3), green: Math.random() < 0.2 });
    }
    for (let i = 8; i < N - 4; i += 12) { const P = path[i], sd = (i / 12) % 2 ? 1 : -1; lamps.push({ x: P.x + P.nx * sd * (ROAD / 2 + 18), y: P.y + P.ny * sd * (ROAD / 2 + 18), nx: -P.nx * sd, ny: -P.ny * sd }); }
    for (let i = 30; i < N - 20; i += randi(40, 60)) zebras.push(i);
  }
  const inField = (x, y) => fields.some(f => Math.hypot(f.x - x, f.y - y) < Math.min(f.w, f.h) / 2 + 10);
  for (let k = 0; k < N * (city ? 0.25 : 0.9); k++) {
    const i = randi(0, N - 1), P = path[i], side = Math.random() < 0.5 ? 1 : -1;
    const d = city ? ROAD / 2 + rand(24, 34) : ROAD / 2 + 35 + Math.random() * 320;
    const x = P.x + P.nx * side * d, y = P.y + P.ny * side * d;
    if (nearest(x, y, i - 60, i + 60).d > ROAD / 2 + (city ? 20 : 28) && !inField(x, y)) trees.push({ x, y, r: rand(13, 24), shade: rand(0, 1) });
  }
  if (!city) [[4, 1], [N - 6, -1]].forEach(([i0]) => {
    for (let k = 0; k < 7; k++) {
      const i = clamp(i0 + randi(-6, 8), 0, N - 1), P = path[i], side = k % 2 ? 1 : -1;
      const d = ROAD / 2 + 55 + Math.random() * 90;
      const x = P.x + P.nx * side * d, y = P.y + P.ny * side * d;
      if (nearest(x, y, i - 40, i + 40).d > ROAD / 2 + 45) houses.push({ x, y, w: rand(40, 64), h: rand(36, 56), a: Math.atan2(P.ty, P.tx), roof: pick(['#c65a3e', '#a8553f', '#7d8a99', '#b9734a']) });
    }
  });
  // logistické haly pri štarte a v cieli (plochá strecha, svetlíky, rampa)
  [[6, 1], [N - 8, -1]].forEach(([i0, side]) => {
    const P = path[clamp(i0, 0, N - 1)];
    const d = ROAD / 2 + 120;
    const x = P.x + P.nx * side * d, y = P.y + P.ny * side * d;
    if (nearest(x, y, i0 - 40, i0 + 40).d > ROAD / 2 + 95) {
      houses.push({ x, y, w: 150, h: 96, a: Math.atan2(P.ty, P.tx), hall: true, shop: city && i0 > 10 });
      for (let k = blocks.length - 1; k >= 0; k--) if (Math.hypot(blocks[k].x - x, blocks[k].y - y) < 150) blocks.splice(k, 1);
      for (let k = trees.length - 1; k >= 0; k--) if (Math.hypot(trees[k].x - x, trees[k].y - y) < 120) trees.splice(k, 1);
      for (let k = houses.length - 2; k >= 0; k--) if (!houses[k].hall && Math.hypot(houses[k].x - x, houses[k].y - y) < 120) houses.splice(k, 1);
    }
  });
  // kvetinky / kríky na lúke (len dekorácia)
  const bushes = [];
  for (let k = 0; k < N * (city ? 0.1 : 0.6); k++) {
    const i = randi(0, N - 1), P = path[i], side = Math.random() < 0.5 ? 1 : -1;
    const d = ROAD / 2 + 22 + Math.random() * 260;
    bushes.push({ x: P.x + P.nx * side * d, y: P.y + P.ny * side * d, r: rand(3, 7), c: pick(['#f4d35e', '#ffffff', '#e58fb4', '#9bd17a']) });
  }
  const D = p.diff || 1; // pomaly rastúca náročnosť (1.00 – 1.15)
  const nTraffic = Math.round(segs / 2.5 * D);
  for (let k = 0; k < nTraffic; k++) {
    const dir = Math.random() < 0.6 ? -1 : 1;
    traffic.push({ s: rand(70, SPAWN_MAX), dir, v: 0, speed: (dir < 0 ? rand(150, 210) : rand(80, 120)) * (1 + (D - 1) * 0.5), color: pick(['#e05a5a', '#f0c24b', '#7bc96f', '#9b7be0', '#e8e8e8', '#e08a3c']), cd: 0 });
  }

  // --- auto hráča ---
  const st = at(3, LANE);
  const car = { x: st.x, y: st.y, h: st.h, vx: 0, vy: 0, idx: 3 };
  let damage = 0, time = 0, countdown = 3, offroad = false, offMsg = 0, shake = 0, done = false, maxIdx = 3;
  const skids = [];
  const cam = { x: car.x, y: car.y };
  let speedKmh = 0, vFwd = 0, lastBeep = null;

  // vzor trávy
  const grass = document.createElement('canvas');
  grass.width = grass.height = 128;
  const gc = grass.getContext('2d');
  if (city) {
    // mestská dlažba: veľké betónové platne so škárami a zrnami
    gc.fillStyle = '#d6d9d4'; gc.fillRect(0, 0, 128, 128);
    for (let k = 0; k < 500; k++) { gc.fillStyle = Math.random() < 0.5 ? 'rgba(80,90,90,.10)' : 'rgba(255,255,255,.3)'; gc.fillRect(Math.random() * 128, Math.random() * 128, 1.5, 1.5); }
    gc.strokeStyle = 'rgba(110,120,120,.35)'; gc.lineWidth = 1.5; gc.strokeRect(0.5, 0.5, 64, 64); gc.strokeRect(64.5, 64.5, 64, 64);
  } else {
    gc.fillStyle = '#86b765'; gc.fillRect(0, 0, 128, 128);
    for (let k = 0; k < 6; k++) { gc.fillStyle = Math.random() < 0.5 ? 'rgba(70,120,50,.18)' : 'rgba(170,210,110,.2)'; gc.beginPath(); gc.ellipse(Math.random() * 128, Math.random() * 128, rand(10, 24), rand(6, 14), Math.random() * 3, 0, Math.PI * 2); gc.fill(); }
    for (let k = 0; k < 380; k++) {
      gc.fillStyle = Math.random() < 0.5 ? 'rgba(60,110,50,.25)' : 'rgba(190,225,140,.3)';
      gc.fillRect(Math.random() * 128, Math.random() * 128, rand(1, 2.5), rand(3, 7)); // stebielka
    }
  }
  // asfalt: zrnitosť, záplaty a drobné praskliny
  const asph = document.createElement('canvas'); asph.width = asph.height = 160;
  const ac = asph.getContext('2d');
  ac.fillStyle = '#5b6068'; ac.fillRect(0, 0, 160, 160);
  for (let k = 0; k < 1400; k++) { ac.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.09)'; ac.fillRect(Math.random() * 160, Math.random() * 160, rand(1, 2), rand(1, 2)); }
  ac.fillStyle = 'rgba(30,32,36,.18)'; ac.fillRect(rand(10, 90), rand(10, 90), rand(30, 50), rand(20, 40));
  ac.strokeStyle = 'rgba(25,27,30,.45)'; ac.lineWidth = 1;
  for (let k = 0; k < 2; k++) { let x = Math.random() * 160, y = Math.random() * 160; ac.beginPath(); ac.moveTo(x, y); for (let j = 0; j < 4; j++) { x += rand(-14, 14); y += rand(-14, 14); ac.lineTo(x, y); } ac.stroke(); }
  let grassPat = null, asphPat = null, lastCam = null;

  function hit(amount, msg) {
    damage = clamp(damage + amount * p.fragile, 0, 100);
    shake = 0.35;
    mgFlash(`${msg} −${Math.round(amount * p.fragile)} %`, 'bad', 'crash');
  }

  const game = {
    title: truck ? L('Jazda kamiónom', 'Поездка на грузовике', 'Truck drive') : L('Rozvoz dodávkou', 'Доставка на фургоне', 'Van delivery'),
    intro: L(`Náklad: <b>${p.cargo}</b><br>Trasa: <b>${p.fromLabel}</b> → <b>${p.toLabel}</b> (${Math.round(p.km)} km)<br><br>Drž sa na ceste, vyhýbaj sa kužeľom, olejovým škvrnám, stromom a autám v protismere. Pomalšie autá môžeš predbehnúť. Každý náraz poškodí náklad${p.fragile > 1 ? ' – <b>pozor, tovar je krehký!</b>' : '.'}`,
      `Груз: <b>${p.cargo}</b><br>Маршрут: <b>${p.fromLabel}</b> → <b>${p.toLabel}</b> (${Math.round(p.km)} км)<br><br>Держись дороги, объезжай конусы, масляные пятна, деревья и встречные машины. Медленные машины можно обгонять. Каждый удар повреждает груз${p.fragile > 1 ? ' – <b>осторожно, груз хрупкий!</b>' : '.'}`,
      `Cargo: <b>${p.cargo}</b><br>Route: <b>${p.fromLabel}</b> → <b>${p.toLabel}</b> (${Math.round(p.km)} km)<br><br>Stay on the road, avoid cones, oil slicks, trees and oncoming cars. You can overtake slower cars. Every crash damages the cargo${p.fragile > 1 ? ' – <b>careful, the goods are fragile!</b>' : '.'}`),
    controls: L('<span><kbd>W</kbd>/<kbd>↑</kbd> plyn</span><span><kbd>S</kbd>/<kbd>↓</kbd> brzda a cúvanie</span><span><kbd>A</kbd><kbd>D</kbd>/<kbd>←</kbd><kbd>→</kbd> zatáčanie</span><span><kbd>Medzerník</kbd> ručná brzda (šmyk)</span><span><kbd>Esc</kbd> pauza</span>',
      '<span><kbd>W</kbd>/<kbd>↑</kbd> газ</span><span><kbd>S</kbd>/<kbd>↓</kbd> тормоз и задний ход</span><span><kbd>A</kbd><kbd>D</kbd>/<kbd>←</kbd><kbd>→</kbd> поворот</span><span><kbd>Пробел</kbd> ручник (занос)</span><span><kbd>Esc</kbd> пауза</span>',
      '<span><kbd>W</kbd>/<kbd>↑</kbd> throttle</span><span><kbd>S</kbd>/<kbd>↓</kbd> brake & reverse</span><span><kbd>A</kbd><kbd>D</kbd>/<kbd>←</kbd><kbd>→</kbd> steer</span><span><kbd>Space</kbd> handbrake (drift)</span><span><kbd>Esc</kbd> pause</span>'),
    done: false, result: null,

    update(dt, keys) {
      const ck = 1 - Math.exp(-dt * 5);
      cam.x += (car.x + car.vx * 0.5 - cam.x) * ck;
      cam.y += (car.y + car.vy * 0.5 - cam.y) * ck;
      if (countdown > 0) {
        countdown -= dt;
        const c = Math.ceil(countdown - 0.4); // pípnutia odpočítavania 3-2-1-ŠTART
        if (c !== lastBeep) { lastBeep = c; SND.play(c > 0 ? 'beep' : 'go'); }
        return;
      }
      SND.engine(speedKmh, truck);
      time += dt;
      const up = keys.has('KeyW') || keys.has('ArrowUp');
      const down = keys.has('KeyS') || keys.has('ArrowDown');
      const left = keys.has('KeyA') || keys.has('ArrowLeft');
      const right = keys.has('KeyD') || keys.has('ArrowRight');
      const hb = keys.has('Space');

      const near = nearest(car.x, car.y, car.idx - 25, car.idx + 60);
      car.idx = near.i;
      maxIdx = Math.max(maxIdx, car.idx);
      offroad = near.d > ROAD / 2 - 2;
      const onOil = oils.some(o => Math.hypot(o.x - car.x, o.y - car.y) < o.r + 6);

      let fx = Math.cos(car.h), fy = Math.sin(car.h);
      let vF = car.vx * fx + car.vy * fy;
      let vL = car.vx * -fy + car.vy * fx;
      const maxV = V.maxV * (offroad ? 0.45 : 1);
      if (up && vF < maxV) vF = Math.min(maxV, vF + V.acc * dt * (vF < 0 ? 2.5 : 1));
      if (down) { if (vF > 10) vF -= V.brake * dt; else vF -= V.acc * 0.6 * dt; }
      if (!up && !down) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 55 * dt);
      if (hb) vF -= vF * 1.7 * dt;
      if (vF > maxV) vF -= (vF - maxV) * 3 * dt;
      vF = Math.max(vF, -90);
      const steer = (right ? 1 : 0) - (left ? 1 : 0);
      car.h += steer * V.turn * dt * clamp(vF / 120, -1, 1) * (hb ? 1.6 : 1);
      const grip = hb ? 1.3 : onOil ? 0.8 : 9;
      vL -= vL * Math.min(1, grip * dt);
      fx = Math.cos(car.h); fy = Math.sin(car.h);
      car.vx = fx * vF - fy * vL;
      car.vy = fy * vF + fx * vL;
      car.x += car.vx * dt;
      car.y += car.vy * dt;
      vFwd = vF;
      speedKmh = Math.round(Math.abs(vF) * 0.3);

      if ((hb && Math.abs(vF) > 50) || Math.abs(vL) > 70) {
        const rx = car.x - fx * V.len * 0.35, ry = car.y - fy * V.len * 0.35;
        skids.push([rx - fy * V.wid * 0.4, ry + fx * V.wid * 0.4], [rx + fy * V.wid * 0.4, ry - fx * V.wid * 0.4]);
        if (skids.length > 700) skids.splice(0, 2);
      }

      if (offroad && Math.abs(vF) > 60) {
        damage = clamp(damage + dt * 0.8 * p.fragile, 0, 100);
        if (time - offMsg > 1.5) { offMsg = time; mgFlash(L('Mimo cesty! Náklad sa otriasa', 'Вне дороги! Груз трясёт', 'Off road! The cargo is shaking'), 'warn'); }
      }

      // kolízie – auto ako dva kruhy
      const circles = [-0.25, 0.25].map(k => ({ x: car.x + fx * V.len * k, y: car.y + fy * V.len * k, r: V.wid * 0.62 }));
      const collide = (x, y, r) => circles.some(c => Math.hypot(c.x - x, c.y - y) < c.r + r);
      for (const c of cones) {
        if (!c.hit && collide(c.x, c.y, c.r)) {
          c.hit = true; c.vx = car.vx * 0.8 + rand(-40, 40); c.vy = car.vy * 0.8 + rand(-40, 40);
          car.vx *= 0.75; car.vy *= 0.75;
          hit(1.5, L('🚧 Kužeľ!', '🚧 Конус!', '🚧 Cone!'));
        }
        if (c.hit) { c.x += c.vx * dt; c.y += c.vy * dt; c.vx *= 0.94; c.vy *= 0.94; }
      }
      for (const t of trees) {
        if (Math.abs(t.x - car.x) > 90 || Math.abs(t.y - car.y) > 90) continue;
        for (const c of circles) {
          const d = Math.hypot(c.x - t.x, c.y - t.y);
          if (d < c.r + t.r * 0.7) {
            const nx = (c.x - t.x) / (d || 1), ny = (c.y - t.y) / (d || 1);
            car.x += nx * (c.r + t.r * 0.7 - d + 1); car.y += ny * (c.r + t.r * 0.7 - d + 1);
            const sp = Math.hypot(car.vx, car.vy);
            car.vx = nx * sp * 0.3; car.vy = ny * sp * 0.3;
            if (sp > 60) hit(Math.min(6, sp / 60), L('🌳 Náraz do stromu!', '🌳 Удар о дерево!', '🌳 Hit a tree!'));
            break;
          }
        }
      }
      // premávka: autá brzdia pred hráčom, v cieli miznú a nerodia sa pri cieľovej čiare
      const Pc = path[car.idx];
      const playerLat = (car.x - Pc.x) * Pc.nx + (car.y - Pc.y) * Pc.ny; // bočná odchýlka hráča od stredu cesty
      for (const t of traffic) {
        if (t.gone) continue;
        t.cd = Math.max(0, t.cd - dt);
        const lane = t.dir < 0 ? -LANE : LANE;
        const ahead = (car.idx - t.s) * t.dir;            // o koľko bodov trasy je hráč pred autom (v smere jeho jazdy)
        const inLane = Math.abs(playerLat - lane) < 42;    // hráč zasahuje do jeho pruhu
        const stopGap = (V.len / 2 + 30) / 20;              // bezpečná vzdialenosť v bodoch trasy (~20 px na bod)
        let want = t.speed;
        if (inLane && ahead > -1.5 && ahead < stopGap + 7) {
          want = ahead < stopGap ? 0 : t.speed * (ahead - stopGap) / 7;
        }
        t.v += clamp(want - t.v, -500 * dt, 140 * dt);     // brzdí rýchlo, rozbieha sa pomaly
        t.s += t.dir * t.v * dt / 20;
        // auto v smere jazdy dorazilo do cieľa -> zmizne
        if (t.dir > 0 && t.s >= N - 4) { t.gone = true; continue; }
        // auto zostalo ďaleko za hráčom alebo vyšlo zo začiatku trasy -> presunie sa dopredu, nie však k cieľu
        if (t.s < 2 || (t.dir < 0 && t.s < car.idx - 60) || (t.dir > 0 && t.s < car.idx - 80)) {
          const s = car.idx + rand(90, 160);
          if (s > SPAWN_MAX) { t.gone = true; continue; }
          t.s = s; t.v = t.speed;
        }
        const P = at(t.s, lane);
        t.x = P.x; t.y = P.y; t.h = P.h + (t.dir < 0 ? Math.PI : 0);
        if (t.cd <= 0 && collide(t.x, t.y, 18)) {
          t.cd = 1.5;
          const sp = Math.hypot(car.vx, car.vy);
          car.vx *= -0.35; car.vy *= -0.35;
          // jemný dotyk so stojacim autom nepoškodí náklad
          if (sp > 60 || t.v > 20) hit(Math.max(2, Math.min(6, sp / 50)), L('🚗 Zrážka s autom!', '🚗 Столкновение с машиной!', '🚗 Car crash!'));
        }
      }
      shake = Math.max(0, shake - dt);

      if (car.idx >= N - 4) {
        done = true;
        this.done = true;
        this.result = { damage, time, km: p.km };
      }
    },

    draw(ctx, W, H) {
      const zoom = clamp(H / 820, 0.65, 1.25);
      if (!grassPat) { grassPat = ctx.createPattern(grass, 'repeat'); asphPat = ctx.createPattern(asph, 'repeat'); }
      ctx.save();
      ctx.fillStyle = city ? '#d6d9d4' : '#86b765';
      ctx.fillRect(0, 0, W, H);
      const doShake = shake > 0 && SETTINGS.shake; // otrasy sa dajú vypnúť v nastaveniach
      const sx = doShake ? rand(-5, 5) : 0, sy = doShake ? rand(-5, 5) : 0;
      ctx.translate(W / 2 + sx, H / 2 + sy);
      ctx.scale(zoom, zoom);
      ctx.translate(-cam.x, -cam.y);
      ctx.fillStyle = grassPat;
      ctx.fillRect(cam.x - W / zoom, cam.y - H / zoom, 2 * W / zoom, 2 * H / zoom);
      const vis = (x, y, m = 0) => Math.abs(x - cam.x) < W / zoom / 2 + 120 + m && Math.abs(y - cam.y) < H / zoom / 2 + 120 + m;

      // kvietky a kríky
      for (const b of bushes) {
        if (!vis(b.x, b.y)) continue;
        ctx.fillStyle = b.c; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.45, 0, Math.PI * 2); ctx.fill();
      }

      const i0 = Math.max(0, car.idx - 110), i1 = Math.min(N - 1, car.idx + 150);
      const trace = (off) => {
        ctx.beginPath();
        for (let i = i0; i <= i1; i++) {
          const P = path[i];
          const x = P.x + P.nx * off, y = P.y + P.ny * off;
          i === i0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
      };
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      // polia (len diaľnica) – brázdy v smere poľa
      for (const fl of fields) {
        if (!vis(fl.x, fl.y, 200)) continue;
        ctx.save(); ctx.translate(fl.x, fl.y); ctx.rotate(fl.a);
        ctx.fillStyle = fl.c; ctx.fillRect(-fl.w / 2, -fl.h / 2, fl.w, fl.h);
        ctx.strokeStyle = 'rgba(80,60,20,.18)'; ctx.lineWidth = 2;
        for (let yy = -fl.h / 2 + 6; yy < fl.h / 2; yy += 9) { ctx.beginPath(); ctx.moveTo(-fl.w / 2, yy); ctx.lineTo(fl.w / 2, yy); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(70,90,40,.35)'; ctx.lineWidth = 4; ctx.strokeRect(-fl.w / 2, -fl.h / 2, fl.w, fl.h);
        ctx.restore();
      }
      if (city) {
        // chodník (dlažba) a obrubník
        trace(0); ctx.strokeStyle = '#c4c8cc'; ctx.lineWidth = ROAD + 62; ctx.stroke();
        trace(0); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = ROAD + 50; ctx.stroke();
        trace(0); ctx.strokeStyle = '#9aa1a8'; ctx.lineWidth = ROAD + 8; ctx.stroke();
      } else {
        // tieň cesty, štrková krajnica
        trace(0); ctx.strokeStyle = 'rgba(40,70,30,.25)'; ctx.lineWidth = ROAD + 34; ctx.stroke();
        trace(0); ctx.strokeStyle = '#d6ccb3'; ctx.lineWidth = ROAD + 22; ctx.stroke();
      }
      trace(0); ctx.strokeStyle = asphPat; ctx.lineWidth = ROAD; ctx.stroke();
      // priechody pre chodcov (mesto) – pevné v priestore, neblikajú
      for (const zi of zebras) {
        if (zi < i0 || zi > i1) continue;
        const P = path[zi];
        ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(Math.atan2(P.ty, P.tx));
        ctx.fillStyle = '#f4f6f8';
        for (let k = -ROAD / 2 + 8; k < ROAD / 2 - 8; k += 16) ctx.fillRect(-14, k, 28, 9);
        ctx.restore();
      }
      // jemne svetlejšie jazdné stopy v pruhoch
      ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 26;
      trace(LANE); ctx.stroke(); trace(-LANE); ctx.stroke();
      // krajné čiary
      ctx.strokeStyle = '#f4f6f8'; ctx.lineWidth = 3.5;
      trace(ROAD / 2 - 7); ctx.stroke(); trace(-ROAD / 2 + 7); ctx.stroke();
      // čiarkovanie začína vždy v rovnakej fáze vzhľadom na cestu (nie na kameru) -> čiary sa nehýbu a neblikajú
      // Proti „stroboskopu“ (efekt kolesa voza): dlhšia perióda 120 px a pri rýchlosti sa čiarka
      // natiahne o posun cesty od minulého snímku (motion blur) – oko tak nevidí skákanie tam a späť.
      const DASH_P = 120;
      const disp = lastCam ? Math.hypot(cam.x - lastCam.x, cam.y - lastCam.y) : 0;
      lastCam = { x: cam.x, y: cam.y };
      const dashLen = clamp(40 + disp, 40, DASH_P - 25);
      ctx.setLineDash([dashLen, DASH_P - dashLen]); ctx.lineDashOffset = path[i0].d % DASH_P;
      ctx.strokeStyle = '#f5c84c'; ctx.lineWidth = 4.5; ctx.lineCap = 'butt';
      trace(0); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.lineCap = 'round';
      // diaľnica: zvodidlá; mesto: nič (obrubník)
      if (!city) {
        ctx.strokeStyle = '#aab3bd'; ctx.lineWidth = 3;
        trace(ROAD / 2 + 13); ctx.stroke(); trace(-ROAD / 2 - 13); ctx.stroke();
      }
      for (let i = i0 - (i0 % 10); !city && i <= i1; i += 10) {
        if (i < 0) continue;
        const P = path[i];
        for (const sd of [1, -1]) {
          const x = P.x + P.nx * sd * (ROAD / 2 + 16), y = P.y + P.ny * sd * (ROAD / 2 + 16);
          ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x - 2, y - 1, 6, 6);
          ctx.fillStyle = '#fff'; ctx.fillRect(x - 3, y - 3, 6, 6);
          ctx.fillStyle = '#1f2a37'; ctx.fillRect(x - 3, y - 1, 6, 2);
        }
      }

      // štart a cieľ – šachovnica + informačná tabuľa
      const line = (s, label, goal) => {
        const P = path[s];
        ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(Math.atan2(P.ty, P.tx));
        for (let k = 0; k < 14; k++) for (let r = 0; r < 2; r++) {
          ctx.fillStyle = (k + r) % 2 ? '#fff' : '#1f2a37';
          ctx.fillRect(r * 10 - 10, -ROAD / 2 + k * (ROAD / 14), 10, ROAD / 14);
        }
        ctx.restore();
        const Q = { x: P.x + P.nx * (ROAD / 2 + 44), y: P.y + P.ny * (ROAD / 2 + 44) };
        ctx.font = '800 16px "Segoe UI", sans-serif';
        const w = ctx.measureText(label).width + 30;
        ctx.fillStyle = '#6b7684'; ctx.fillRect(Q.x - w / 2 + 8, Q.y - 4, 5, 28); ctx.fillRect(Q.x + w / 2 - 13, Q.y - 4, 5, 28);
        ctx.fillStyle = 'rgba(0,0,0,.2)'; roundRect(ctx, Q.x - w / 2 + 4, Q.y - 32, w, 34, 6); ctx.fill();
        ctx.fillStyle = goal ? '#1a9a66' : '#23528a'; roundRect(ctx, Q.x - w / 2, Q.y - 36, w, 34, 6); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; roundRect(ctx, Q.x - w / 2 + 3, Q.y - 33, w - 6, 28, 4); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, Q.x, Q.y - 19);
      };
      if (car.idx < 60) line(2, CITIES[p.from].name, false);
      if (car.idx > N - 120) line(N - 4, '🏁 ' + CITIES[p.to].name, true);

      // šmyky, olej
      ctx.fillStyle = 'rgba(20,20,20,.3)';
      for (const s of skids) ctx.fillRect(s[0] - 2.5, s[1] - 2.5, 5, 5);
      for (const o of oils) {
        if (!vis(o.x, o.y)) continue;
        ctx.fillStyle = 'rgba(20,20,30,.85)';
        ctx.beginPath(); ctx.ellipse(o.x, o.y, o.r, o.r * 0.7, 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(o.x + o.r * 0.7, o.y + 3, o.r * 0.35, o.r * 0.28, 0.2, 0, Math.PI * 2); ctx.fill();
        const g = ctx.createLinearGradient(o.x - o.r, o.y, o.x + o.r, o.y);
        g.addColorStop(0, 'rgba(120,80,220,.45)'); g.addColorStop(.5, 'rgba(60,200,200,.35)'); g.addColorStop(1, 'rgba(240,200,80,.35)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(o.x - 4, o.y - 3, o.r * 0.5, o.r * 0.28, 0.4, 0, Math.PI * 2); ctx.fill();
      }
      // kužele – pohľad zhora: tieň, oranžová základňa, biely reflexný pruh, špička
      for (const c of cones) {
        if (!vis(c.x, c.y)) continue;
        ctx.save(); ctx.translate(c.x, c.y);
        ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(1.5, 1.5, c.r * 1.25, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e8650f'; ctx.fillRect(-c.r * 1.2, -c.r * 1.2, c.r * 2.4, c.r * 2.4);
        ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.arc(0, 0, c.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = c.r * 0.35; ctx.beginPath(); ctx.arc(0, 0, c.r * 0.62, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#ffb066'; ctx.beginPath(); ctx.arc(0, 0, c.r * 0.25, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // mestské bloky: plochá strecha, atika, klimatizácie, svetlík
      for (const b of blocks) {
        if (!vis(b.x, b.y, 80)) continue;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
        ctx.fillStyle = 'rgba(30,40,50,.28)'; ctx.fillRect(-b.w / 2 + 8, -b.h / 2 + 8, b.w, b.h);
        ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.strokeStyle = shadeColor(b.c, -0.25); ctx.lineWidth = 4; ctx.strokeRect(-b.w / 2 + 2, -b.h / 2 + 2, b.w - 4, b.h - 4);
        if (b.green) { ctx.fillStyle = '#8cbf6a'; ctx.fillRect(-b.w / 2 + 8, -b.h / 2 + 8, b.w * 0.45, b.h - 16); }
        for (let k = 0; k < b.ac; k++) { ctx.fillStyle = '#eef1f4'; ctx.fillRect(b.w * 0.05 + k * 16, -b.h * 0.3, 12, 12); ctx.strokeStyle = '#9aa5b2'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(b.w * 0.05 + k * 16 + 6, -b.h * 0.3 + 6, 4, 0, Math.PI * 2); ctx.stroke(); }
        ctx.fillStyle = '#9fc6e6'; ctx.fillRect(b.w * 0.12, b.h * 0.1, 18, 12);
        ctx.restore();
      }
      // budovy
      for (const hs of houses) {
        if (!vis(hs.x, hs.y, 80)) continue;
        ctx.save(); ctx.translate(hs.x, hs.y); ctx.rotate(hs.a);
        const w = hs.w, h = hs.h;
        ctx.fillStyle = 'rgba(30,50,30,.28)'; ctx.fillRect(-w / 2 + 7, -h / 2 + 7, w, h);
        if (hs.shop) {
          // predajňa v cieli: strecha, farebná markíza, parkovisko
          ctx.fillStyle = '#9aa1a9'; ctx.fillRect(-w / 2 - 14, h / 2 - 4, w + 28, 40);
          ctx.fillStyle = '#e9edf1'; ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.strokeStyle = '#b8c2cc'; ctx.lineWidth = 3; ctx.strokeRect(-w / 2, -h / 2, w, h);
          for (let k = 0; k < 10; k++) { ctx.fillStyle = k % 2 ? '#fff' : '#1a9a66'; ctx.fillRect(-w / 2 + k * w / 10, h / 2 - 16, w / 10, 16); }
          ctx.fillStyle = '#1a9a66'; ctx.font = '900 14px \"Segoe UI\", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('🛒 SHOP', 0, -6);
        } else if (hs.hall) {
          // logistická hala: asfaltový dvor, svetlá plochá strecha, svetlíky, rampy s bránami
          ctx.fillStyle = '#9aa1a9'; ctx.fillRect(-w / 2 - 14, h / 2 - 4, w + 28, 40);
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
          for (let k = 0; k < 5; k++) { const lx = -w / 2 + 10 + k * (w / 5); ctx.beginPath(); ctx.moveTo(lx, h / 2 + 6); ctx.lineTo(lx, h / 2 + 32); ctx.stroke(); }
          ctx.fillStyle = '#e9edf1'; ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.strokeStyle = '#b8c2cc'; ctx.lineWidth = 3; ctx.strokeRect(-w / 2, -h / 2, w, h);
          ctx.fillStyle = '#bfe0f5';
          for (let k = 0; k < 4; k++) ctx.fillRect(-w / 2 + 16 + k * (w - 32) / 3.4, -h / 2 + 14, 22, h - 40);
          ctx.fillStyle = '#23528a'; ctx.fillRect(-w / 2, h / 2 - 12, w, 12);
          ctx.fillStyle = '#f07c1b';
          for (let k = 0; k < 4; k++) ctx.fillRect(-w / 2 + 12 + k * (w / 4), h / 2 - 10, w / 4 - 22, 8);
          ctx.fillStyle = '#23528a'; ctx.font = '900 13px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('LOGISTIK', 0, h / 2 - 22);
        } else {
          // dom so sedlovou strechou a komínom
          const dark = shadeColor(hs.roof, -0.18);
          ctx.fillStyle = hs.roof; ctx.fillRect(-w / 2, -h / 2, w, h / 2);
          ctx.fillStyle = dark; ctx.fillRect(-w / 2, 0, w, h / 2);
          ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 1;
          for (let y = -h / 2 + 7; y < h / 2; y += 7) { ctx.beginPath(); ctx.moveTo(-w / 2, y); ctx.lineTo(w / 2, y); ctx.stroke(); }
          ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(-w / 2, -2, w, 3);
          ctx.fillStyle = '#6e5a4e'; ctx.fillRect(w * 0.18, -h * 0.36, 8, 8);
        }
        ctx.restore();
      }
      // autá – pohľad zhora: tieň, kolesá, karoséria, okná, svetlá
      const drawCar = (x, y, h, len, wid, body, cab, isTruck, brake, isPlayer) => {
        ctx.save(); ctx.translate(x, y); ctx.rotate(h);
        ctx.fillStyle = 'rgba(0,0,0,.28)'; roundRect(ctx, -len / 2 + 5, -wid / 2 + 5, len, wid, 6); ctx.fill();
        ctx.fillStyle = '#1b1f24';
        const wheels = isTruck ? [-0.36, -0.2, 0.34] : [-0.3, 0.3];
        wheels.forEach(k => { ctx.fillRect(len * k - 6, -wid / 2 - 2.5, 12, 5); ctx.fillRect(len * k - 6, wid / 2 - 2.5, 12, 5); });
        if (isTruck) {
          // náves: biely s oranžovým pásom (široké plochy – nič neblikajúce)
          ctx.fillStyle = body; roundRect(ctx, -len / 2, -wid / 2, len * 0.72, wid, 4); ctx.fill();
          ctx.strokeStyle = '#c3ccd6'; ctx.lineWidth = 1.5; roundRect(ctx, -len / 2, -wid / 2, len * 0.72, wid, 4); ctx.stroke();
          ctx.fillStyle = '#f07c1b'; ctx.fillRect(-len / 2 + 2, -4, len * 0.72 - 4, 8);
          // kabína
          ctx.fillStyle = cab; roundRect(ctx, len / 2 - len * 0.25, -wid / 2 + 1, len * 0.25, wid - 2, 5); ctx.fill();
          ctx.fillStyle = '#9fd3ff'; roundRect(ctx, len / 2 - 8, -wid / 2 + 4, 5, wid - 8, 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(len / 2 - len * 0.22, -wid / 2 + 4, 4, wid - 8);
        } else {
          ctx.fillStyle = body; roundRect(ctx, -len / 2, -wid / 2, len, wid, 6); ctx.fill();
          if (isPlayer) { ctx.strokeStyle = '#c3ccd6'; ctx.lineWidth = 1.5; ctx.stroke(); }
          ctx.fillStyle = '#9fd3ff'; roundRect(ctx, len * 0.14, -wid / 2 + 3, len * 0.16, wid - 6, 3); ctx.fill();
          ctx.fillStyle = cab; roundRect(ctx, -len * 0.38, -wid / 2 + 3, len * 0.5, wid - 6, 3); ctx.fill();
          ctx.fillStyle = 'rgba(30,40,50,.55)'; ctx.fillRect(-len / 2 + 2, -wid / 2 + 4, 3, wid - 8);
          if (isPlayer) {
            // kuriérska dodávka: logo balíka na streche a navy pás
            ctx.fillStyle = '#23528a'; ctx.fillRect(-len * 0.38, -wid / 2 + 3, len * 0.5, 3); ctx.fillRect(-len * 0.38, wid / 2 - 6, len * 0.5, 3);
            ctx.fillStyle = '#c99a5e'; ctx.fillRect(-len * 0.2, -4, 9, 8); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(-len * 0.2 + 3.5, -4, 2, 8);
          }
          // spätné zrkadlá
          ctx.fillStyle = body; ctx.fillRect(len * 0.12, -wid / 2 - 3, 4, 3); ctx.fillRect(len * 0.12, wid / 2, 4, 3);
        }
        ctx.fillStyle = '#fff6b0'; ctx.fillRect(len / 2 - 3, -wid / 2 + 2, 3, 5); ctx.fillRect(len / 2 - 3, wid / 2 - 7, 3, 5);
        ctx.fillStyle = brake ? '#ff2a2a' : '#9b2222'; ctx.fillRect(-len / 2, -wid / 2 + 2, 3, 5); ctx.fillRect(-len / 2, wid / 2 - 7, 3, 5);
        if (brake) { ctx.fillStyle = 'rgba(255,60,60,.25)'; ctx.beginPath(); ctx.arc(-len / 2 - 4, 0, wid * 0.6, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      };
      for (const t of traffic) if (!t.gone && t.x !== undefined && vis(t.x, t.y)) drawCar(t.x, t.y, t.h, 42, 20, t.color, 'rgba(0,0,0,.28)', false, t.v < t.speed * 0.6, false);
      const braking = MG.keys.has('KeyS') || MG.keys.has('ArrowDown') || MG.keys.has('Space');
      drawCar(car.x, car.y, car.h, V.len, V.wid, V.body, V.cab, truck, braking, true);
      // pouličné lampy
      for (const lp of lamps) {
        if (!vis(lp.x, lp.y)) continue;
        ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.arc(lp.x + 3, lp.y + 3, 4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#5f6f84'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(lp.x, lp.y); ctx.lineTo(lp.x + lp.nx * 22, lp.y + lp.ny * 22); ctx.stroke();
        ctx.fillStyle = '#5f6f84'; ctx.beginPath(); ctx.arc(lp.x, lp.y, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(lp.x + lp.nx * 22, lp.y + lp.ny * 22, 4.5, 0, Math.PI * 2); ctx.fill();
      }
      // stromy (nad autom) – koruna z viacerých chumáčov listov, tieň a odlesk
      for (const t of trees) {
        if (!vis(t.x, t.y)) continue;
        ctx.fillStyle = 'rgba(25,50,20,.3)'; ctx.beginPath(); ctx.arc(t.x + 8, t.y + 8, t.r, 0, Math.PI * 2); ctx.fill();
        const dark = t.shade > 0.5 ? '#3a7535' : '#47863b', mid = t.shade > 0.5 ? '#4b9243' : '#5aa04b', lite = t.shade > 0.5 ? '#63a956' : '#76b85f';
        ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2); ctx.fill();
        // 6 chumáčov listov okolo stredu (uhol daný polohou stromu -> stabilný tvar, nebliká)
        const a0 = (t.x * 0.37 + t.y * 0.11) % 6.28;
        ctx.fillStyle = mid;
        for (let k = 0; k < 6; k++) { const a = a0 + k * 1.047; ctx.beginPath(); ctx.arc(t.x + Math.cos(a) * t.r * 0.55, t.y + Math.sin(a) * t.r * 0.55, t.r * 0.48, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = lite;
        for (let k = 0; k < 3; k++) { const a = 3.4 + k * 0.6; ctx.beginPath(); ctx.arc(t.x + Math.cos(a) * t.r * 0.45, t.y + Math.sin(a) * t.r * 0.45, t.r * 0.3, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = 'rgba(220,250,170,.4)'; ctx.beginPath(); ctx.arc(t.x - t.r * 0.42, t.y - t.r * 0.42, t.r * 0.18, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      // minimapa – biela karta s trasou
      const mw = 180, mh = 136, mx = W - mw - 16, my = 70;
      ctx.fillStyle = 'rgba(23,58,99,.18)'; roundRect(ctx, mx + 2, my + 4, mw, mh, 10); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.95)'; roundRect(ctx, mx, my, mw, mh, 10); ctx.fill();
      ctx.fillStyle = '#23528a'; roundRect(ctx, mx, my, mw, 20, 10); ctx.fill(); ctx.fillRect(mx, my + 10, mw, 10);
      ctx.fillStyle = '#fff'; ctx.font = '800 11px "Segoe UI", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('GPS · ' + Math.round(p.km) + ' km', mx + 10, my + 10);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const P of ctrl) { minX = Math.min(minX, P.x); maxX = Math.max(maxX, P.x); minY = Math.min(minY, P.y); maxY = Math.max(maxY, P.y); }
      const sc = Math.min((mw - 24) / (maxX - minX || 1), (mh - 40) / (maxY - minY || 1));
      const ox = mx + mw / 2 - (minX + maxX) / 2 * sc, oy = my + 20 + (mh - 20) / 2 - (minY + maxY) / 2 * sc;
      const mpath = (to) => { ctx.beginPath(); for (let i = 0; i <= to; i += 3) { const P = path[i]; i ? ctx.lineTo(ox + P.x * sc, oy + P.y * sc) : ctx.moveTo(ox + P.x * sc, oy + P.y * sc); } };
      mpath(N - 1); ctx.lineTo(ox + path[N - 1].x * sc, oy + path[N - 1].y * sc);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = '#d3dbe4'; ctx.lineWidth = 5; ctx.stroke();
      mpath(maxIdx); ctx.strokeStyle = '#f07c1b'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#1a9a66'; ctx.beginPath(); ctx.arc(ox + path[N - 1].x * sc, oy + path[N - 1].y * sc, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ox + car.x * sc, oy + car.y * sc, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#23528a'; ctx.beginPath(); ctx.arc(ox + car.x * sc, oy + car.y * sc, 4.5, 0, Math.PI * 2); ctx.fill();

      if (countdown > 0) bigText(ctx, countdown > 0.4 ? String(Math.ceil(countdown - 0.4)) : L('ŠTART!', 'СТАРТ!', 'GO!'), W / 2, H / 2 - 60, 110);
    },

    hud() {
      const prog = Math.round(maxIdx / (N - 4) * 100);
      const cond = Math.round(100 - damage);
      return `<div class="hud-top"><span class="hud-role">${p.roleIcon} ${p.role}</span>
          <div class="hud-route"><span>${CITIES[p.from].name}</span><div class="bar b-blue"><div style="width:${clamp(prog, 0, 100)}%"></div></div><span>🏁 ${CITIES[p.to].name}</span></div>
          <span class="hud-time">⏱ ${fmtSec(time)}</span></div>
        <div class="hud-bl"><div class="speedo"><b>${speedKmh}</b><small>km/h</small>${vFwd < -5 ? '<i>R</i>' : ''}</div></div>
        <div class="hud-bc"><span>${L('📦 Stav nákladu', '📦 Состояние груза', '📦 Cargo condition')}</span><div class="bar ${cond > 70 ? 'b-green' : cond > 40 ? 'b-yellow' : 'b-red'}"><div style="width:${cond}%"></div></div><b>${cond} %</b></div>
        <div class="hud-br">${L('<kbd>W</kbd> plyn · <kbd>S</kbd> brzda · <kbd>A</kbd><kbd>D</kbd> zatáčanie · <kbd>Medzerník</kbd> ručná brzda · <kbd>Esc</kbd> pauza', '<kbd>W</kbd> газ · <kbd>S</kbd> тормоз · <kbd>A</kbd><kbd>D</kbd> поворот · <kbd>Пробел</kbd> ручник · <kbd>Esc</kbd> пауза', '<kbd>W</kbd> throttle · <kbd>S</kbd> brake · <kbd>A</kbd><kbd>D</kbd> steer · <kbd>Space</kbd> handbrake · <kbd>Esc</kbd> pause')}</div>`;
    }
  };
  return game;
}

/* ================= 2) VÝROBA – operátor linky (stláčanie kláves) ================= */
function makeQTE(p) {
  const LETTERS = 'QWEASD'; // len 6 kláves pod ľavou rukou – ostatné klávesy sa ignorujú
  const ZX = 0.62, ZW = 0.055;
  const items = [];
  let spawned = 0, spawnT = 0.8, ok = 0, bad = 0, streak = 0, best = 0, press = 0, endT = null, belt = 0;
  const game = {
    title: L('Výrobná linka', 'Производственная линия', 'Production line'),
    intro: L(`Po páse prichádzajú suroviny ${p.matEmoji}. Keď sa kus dostane pod <b>lis</b> (zvýraznená zóna), stlač <b>písmeno</b>, ktoré je nad ním. Správny kláves = hotový výrobok ${p.prodEmoji}. Zlý kláves alebo zmeškaný kus = chybný výrobok. Linka sa postupne zrýchľuje. Spracuješ <b>${p.count} kusov</b>.`,
      `По ленте едет сырьё ${p.matEmoji}. Когда заготовка оказывается под <b>прессом</b> (подсвеченная зона), нажми <b>букву</b> над ней. Правильная клавиша = готовый продукт ${p.prodEmoji}. Неверная клавиша или пропущенная заготовка = брак. Линия постепенно ускоряется. Нужно обработать <b>${p.count} шт.</b>`,
      `Materials ${p.matEmoji} come along the belt. When a piece is under the <b>press</b> (highlighted zone), press the <b>letter</b> shown above it. Right key = finished product ${p.prodEmoji}. Wrong key or a missed piece = defect. The line gradually speeds up. You will process <b>${p.count} pieces</b>.`),
    controls: '<span><kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd> <kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> ' + L('stlač písmeno zobrazené nad kusom', 'нажми букву над заготовкой', 'press the letter shown above the piece') + '</span><span><kbd>Esc</kbd> ' + L('pauza', 'пауза', 'pause') + '</span>',
    done: false, result: null,
    update(dt) {
      const sp = 0.15 * p.speed * (p.diff || 1) * (1 + spawned * 0.03);
      belt += sp * dt;
      spawnT -= dt;
      if (spawned < p.count && spawnT <= 0) {
        let key = pick(LETTERS);
        const prev = items[items.length - 1];
        if (prev && prev.key === key) key = pick(LETTERS);
        items.push({ x: -0.05, key, st: 0, fx: 0 });
        spawned++;
        spawnT = rand(0.85, 1.35) / (p.speed * (p.diff || 1) * (1 + spawned * 0.03));
      }
      for (const it of items) {
        it.x += sp * dt;
        if (it.st !== 0) it.fx += dt;
        if (it.st === 0 && it.x > ZX + ZW + 0.012) { it.st = -1; bad++; streak = 0; mgFlash(L('Zmeškané!', 'Пропущено!', 'Missed!'), 'bad'); }
      }
      press = Math.max(0, press - dt);
      if (spawned >= p.count && items.every(i => i.st !== 0)) {
        if (endT === null) endT = 1;
        endT -= dt;
        if (endT <= 0) { this.done = true; this.result = { ok, bad, count: p.count }; }
      }
    },
    onKey(e) {
      // fyzická klávesa (e.code) – funguje pri slovenskej, ruskej aj anglickej klávesnici
      const m = /^Key([A-Z])$/.exec(e.code);
      if (!m) return;
      const k = m[1];
      if (!LETTERS.includes(k)) return; // iné klávesy nič nerobia
      const it = items.find(i => i.st === 0 && Math.abs(i.x - ZX) <= ZW + 0.012);
      if (!it) { mgFlash(L('Príliš skoro!', 'Слишком рано!', 'Too early!'), 'warn'); streak = 0; return; }
      if (it.key === k) {
        it.st = 1; ok++; streak++; best = Math.max(best, streak); press = 0.22; SND.play('press');
        if (streak >= 3) mgFlash(L(`Séria ×${streak}!`, `Серия ×${streak}!`, `Streak ×${streak}!`), 'good');
      } else {
        it.st = -1; it.wrong = k; bad++; streak = 0; press = 0.22;
        mgFlash(L(`Zlý kláves (${k})!`, `Не та клавиша (${k})!`, `Wrong key (${k})!`), 'bad');
      }
    },
    draw(ctx, W, H) {
      const by = H * 0.6, bh = 86;
      const t = performance.now() / 1000;
      // stena haly – svetlé trapézové plechy, pás okien s oblohou
      const wg = ctx.createLinearGradient(0, 0, 0, by);
      wg.addColorStop(0, '#f2f5f8'); wg.addColorStop(1, '#dfe5eb');
      ctx.fillStyle = wg; ctx.fillRect(0, 0, W, by);
      ctx.fillStyle = 'rgba(120,140,160,.12)';
      for (let x = 0; x < W; x += 28) ctx.fillRect(x, 0, 8, by);
      const winY = 46, winH = 74;
      for (let x = 30; x < W - 60; x += 200) {
        const sg = ctx.createLinearGradient(0, winY, 0, winY + winH);
        sg.addColorStop(0, '#9fd0f2'); sg.addColorStop(1, '#d9eefb');
        ctx.fillStyle = '#7f8ea0'; roundRect(ctx, x - 4, winY - 4, 158, winH + 8, 4); ctx.fill();
        ctx.fillStyle = sg; ctx.fillRect(x, winY, 150, winH);
        ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.ellipse(x + 40, winY + 26, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#7f8ea0'; ctx.fillRect(x + 73, winY, 4, winH); ctx.fillRect(x, winY + winH / 2 - 2, 150, 4);
      }
      // oceľový nosník pod strechou + svetlá
      ctx.fillStyle = '#23528a'; ctx.fillRect(0, 0, W, 18);
      ctx.fillStyle = '#1b406c'; for (let x = 0; x < W; x += 40) ctx.fillRect(x, 0, 3, 18);
      for (let x = 120; x < W; x += 260) {
        ctx.fillStyle = '#5f6f84'; ctx.fillRect(x - 1, 18, 2, 18);
        ctx.fillStyle = '#e9edf1'; roundRect(ctx, x - 30, 34, 60, 10, 4); ctx.fill();
        const lg = ctx.createRadialGradient(x, 44, 2, x, 44, 90); lg.addColorStop(0, 'rgba(255,250,210,.55)'); lg.addColorStop(1, 'rgba(255,250,210,0)');
        ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(x, 44, 90, 0, Math.PI * 2); ctx.fill();
      }
      wallDetail(ctx, W, 128, by - 50);
      // tabuľa linky + bezpečnostný piktogram
      ctx.fillStyle = '#23528a'; roundRect(ctx, 24, by - 230, 150, 54, 8); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '900 18px "Segoe UI", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(L('LINKA 1', 'ЛИНИЯ 1', 'LINE 1'), 38, by - 211);
      ctx.font = '600 11px "Segoe UI", sans-serif'; ctx.fillStyle = '#b9cbe2';
      ctx.fillText(`${ok} / ${p.count} ✓`, 38, by - 190);
      ctx.fillStyle = '#f2b705'; ctx.beginPath(); ctx.moveTo(W - 70, by - 232); ctx.lineTo(W - 36, by - 172); ctx.lineTo(W - 104, by - 172); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#1f2a37'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#1f2a37'; ctx.font = '900 28px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', W - 70, by - 190);

      // podlaha s bezpečnostnými čiarami
      floorFill(ctx, 0, by + bh / 2 + 10, W, H - by);
      ctx.fillStyle = '#f2b705'; ctx.fillRect(0, by + bh / 2 + 56, W, 6); ctx.fillRect(0, H - 22, W, 6);

      // dopravník: nohy, rám, valčeky, gumový pás s rebrami
      ctx.fillStyle = '#7d8896';
      for (let x = 40; x < W; x += 140) { ctx.fillRect(x, by + bh / 2 + 10, 10, 48); ctx.fillRect(x - 8, by + bh / 2 + 54, 26, 5); }
      ctx.fillStyle = '#9aa5b2'; ctx.fillRect(0, by - bh / 2 - 12, W, 10); ctx.fillRect(0, by + bh / 2 + 2, W, 12);
      ctx.fillStyle = '#3a4048'; ctx.fillRect(0, by - bh / 2 - 2, W, bh + 4);
      ctx.fillStyle = '#4a5059'; ctx.fillRect(0, by - bh / 2, W, bh);
      const off = (belt * W) % 46;
      ctx.fillStyle = 'rgba(255,255,255,.07)';
      for (let x = -46 + off; x < W; x += 46) ctx.fillRect(x, by - bh / 2, 14, bh);
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, by + bh / 2 - 8, W, 8);
      ctx.fillStyle = '#c6cdd5';
      for (let x = 20; x < W; x += 46) { ctx.beginPath(); ctx.arc(x, by + bh / 2 + 8, 5, 0, Math.PI * 2); ctx.fill(); }

      // zóna lisu – svetelná závora + výstražné pásy
      const zx = ZX * W, zw = ZW * W;
      ctx.fillStyle = 'rgba(240,124,27,.16)'; ctx.fillRect(zx - zw, by - bh / 2 - 12, zw * 2, bh + 26);
      hazardRect(ctx, zx - zw, by + bh / 2 + 16, zw * 2, 10, 8);
      ctx.strokeStyle = 'rgba(255,60,60,.55)'; ctx.lineWidth = 1.5;
      for (const sx of [zx - zw, zx + zw]) {
        ctx.fillStyle = '#5f6f84'; ctx.fillRect(sx - 4, by - bh / 2 - 60, 8, bh + 74);
        ctx.fillStyle = '#f07c1b'; ctx.fillRect(sx - 4, by - bh / 2 - 60, 8, 10);
        for (let y = by - bh / 2 - 44; y < by + bh / 2 + 10; y += 9) { ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx + (sx < zx ? 6 : -6), y); ctx.stroke(); }
      }

      // lis – žltý stroj s pásom, hydraulika, maják
      const pist = press > 0 ? 40 * Math.sin((press / 0.22) * Math.PI) : 0;
      ctx.fillStyle = 'rgba(0,0,0,.15)'; roundRect(ctx, zx - 92, by - 254, 190, 118, 14); ctx.fill();
      const pg = ctx.createLinearGradient(zx - 90, 0, zx + 90, 0);
      pg.addColorStop(0, '#f6c31c'); pg.addColorStop(1, '#e0a800');
      ctx.fillStyle = pg; roundRect(ctx, zx - 90, by - 258, 180, 116, 12); ctx.fill();
      hazardRect(ctx, zx - 90, by - 162, 180, 14, 10);
      ctx.fillStyle = '#23528a'; roundRect(ctx, zx - 60, by - 244, 120, 34, 6); ctx.fill();
      ctx.fillStyle = '#7ee2a8'; ctx.font = '800 15px "Cascadia Mono", Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(L('LIS', 'ПРЕСС', 'PRESS') + ` ×${streak}`, zx, by - 227);
      ctx.fillStyle = '#1f2a37'; ctx.beginPath(); ctx.arc(zx - 70, by - 190, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = press > 0 ? '#3ddc97' : '#2b6b4b'; ctx.beginPath(); ctx.arc(zx - 70, by - 190, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1f2a37'; ctx.beginPath(); ctx.arc(zx + 70, by - 190, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d2453f'; ctx.beginPath(); ctx.arc(zx + 70, by - 190, 5, 0, Math.PI * 2); ctx.fill();
      // maják na vrchu (otáča sa)
      ctx.fillStyle = '#5f6f84'; ctx.fillRect(zx + 50, by - 272, 18, 14);
      ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.arc(zx + 59, by - 274, 10, Math.PI, 0); ctx.fill();
      const ang = t * 6;
      const bg = ctx.createRadialGradient(zx + 59, by - 276, 2, zx + 59, by - 276, 60);
      bg.addColorStop(0, 'rgba(255,150,40,.45)'); bg.addColorStop(1, 'rgba(255,150,40,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(zx + 59, by - 276); ctx.arc(zx + 59, by - 276, 60, ang, ang + 0.7); ctx.closePath(); ctx.fill();
      // piest + razidlo
      const cg = ctx.createLinearGradient(zx - 12, 0, zx + 12, 0);
      cg.addColorStop(0, '#9aa3ad'); cg.addColorStop(.5, '#f4f6f8'); cg.addColorStop(1, '#8b949e');
      ctx.fillStyle = cg; ctx.fillRect(zx - 12, by - 148, 24, 46 + pist);
      ctx.fillStyle = '#5f6f84'; roundRect(ctx, zx - 58, by - 104 + pist, 116, 18, 4); ctx.fill();
      ctx.fillStyle = '#c9ced6'; ctx.fillRect(zx - 54, by - 90 + pist, 108, 4);

      // kusy na páse
      for (const it of items) {
        const x = it.x * W, y = by;
        if (x < -60 || x > W + 60) continue;
        ctx.save();
        ctx.globalAlpha = it.st === -1 ? Math.max(0.35, 1 - it.fx) : 1;
        const col = it.st === 1 ? '#7fc8a0' : it.st === -1 ? '#e08a84' : '#c99a5e';
        drawBox(ctx, x - 34, y - 34, 68, 64, { color: col, label: it.st !== 0 });
        ctx.font = '34px "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000';
        ctx.fillText(it.st === 1 ? p.prodEmoji : p.matEmoji, x - (it.st ? 8 : 0), y - 2);
        if (it.st === 1) { ctx.fillStyle = '#1a9a66'; ctx.beginPath(); ctx.arc(x + 26, y - 30, 12, 0, Math.PI * 2); ctx.fill(); bigText(ctx, '✓', x + 26, y - 30, 16); }
        if (it.st === -1) { ctx.fillStyle = '#d2453f'; ctx.beginPath(); ctx.arc(x + 26, y - 30, 12, 0, Math.PI * 2); ctx.fill(); bigText(ctx, '✗', x + 26, y - 30, 16); }
        ctx.restore();
        if (it.st === 0) {
          // písmeno ako klávesová čiapočka
          const inZone = Math.abs(it.x - ZX) <= ZW + 0.012;
          const ky = y - 112;
          if (inZone) { ctx.fillStyle = 'rgba(240,124,27,.35)'; ctx.beginPath(); ctx.arc(x, ky + 26, 40, 0, Math.PI * 2); ctx.fill(); }
          ctx.fillStyle = inZone ? '#b4520a' : '#8a96a4'; roundRect(ctx, x - 26, ky + 4, 52, 52, 10); ctx.fill();
          ctx.fillStyle = inZone ? '#ff9a3d' : '#ffffff'; roundRect(ctx, x - 26, ky, 52, 48, 10); ctx.fill();
          ctx.strokeStyle = inZone ? '#d2660f' : '#c3ccd7'; ctx.lineWidth = 2; roundRect(ctx, x - 26, ky, 52, 48, 10); ctx.stroke();
          ctx.fillStyle = inZone ? '#fff' : '#173a63'; ctx.font = '900 28px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(it.key, x, ky + 25);
          ctx.strokeStyle = 'rgba(95,111,132,.5)'; ctx.setLineDash([3, 4]); ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(x, ky + 54); ctx.lineTo(x, y - 38); ctx.stroke(); ctx.setLineDash([]);
        }
      }

      // paleta s hotovými výrobkami
      const px = 30, py = H - 34;
      ctx.font = '800 13px "Segoe UI", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#173a63';
      ctx.fillText(L('Hotové výrobky:', 'Готовая продукция:', 'Finished products:').toUpperCase(), px, py - 92);
      const pw = Math.min(W * 0.4, Math.max(6, p.count) * 18 + 20);
      ctx.fillStyle = '#a87c47'; ctx.fillRect(px, py - 10, pw, 8); ctx.fillRect(px, py + 2, pw, 4);
      ctx.fillStyle = '#7e5a30'; for (let k = 0; k <= 3; k++) ctx.fillRect(px + k * (pw - 12) / 3, py - 2, 12, 6);
      const per = Math.max(1, Math.floor((pw - 10) / 34));
      for (let k = 0; k < ok; k++) {
        const cx = px + 6 + (k % per) * 34, cy = py - 40 - Math.floor(k / per) * 30;
        drawBox(ctx, cx, cy, 32, 28, { color: '#c99a5e', label: false });
        ctx.font = '16px "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.fillText(p.prodEmoji, cx + 16, cy + 15);
      }
    },
    hud() {
      return `<div class="hud-top"><span class="hud-role">${p.roleIcon} ${p.role}</span>
          <span class="hud-stat">✅ ${L('Hotové', 'Готово', 'Done')} <b>${ok}</b> / ${p.count}</span><span class="hud-stat">❌ ${L('Chyby', 'Ошибки', 'Mistakes')} <b>${bad}</b></span>
          <span class="hud-stat">🔥 ${L('Séria', 'Серия', 'Streak')} <b>${streak}</b> (${L('najlepšia', 'лучшая', 'best')} ${best})</span></div>
        <div class="hud-br">${L('Stlač písmeno nad kusom, keď je pod lisom', 'Нажми букву над заготовкой, когда она под прессом', 'Press the letter above the piece when it is under the press')} · <kbd>Esc</kbd> ${L('pauza', 'пауза', 'pause')}</div>`;
    }
  };
  return game;
}

/* ================= 2b) KONTROLA KVALITY – kontrolór (vyraď brak) ================= */
function makeQC(p) {
  const ZX = 0.5, ZW = 0.075;           // zóna pod lampou (podiel šírky)
  const items = [];
  let spawned = 0, spawnT = 0.6, passGood = 0, passBad = 0, rejGood = 0, rejBad = 0, endT = null, belt = 0;
  const DEF = {
    crack: L('prasklina', 'трещина', 'crack'), dent: L('preliačina', 'вмятина', 'dent'),
    label: L('chýba štítok', 'нет этикетки', 'no label'), stain: L('škvrna', 'пятно', 'stain')
  };
  const game = {
    title: L('Kontrola kvality', 'Контроль качества', 'Quality control'),
    intro: L(`Po páse idú hotové výrobky ${p.emoji}. Keď je kus pod <b>lampou</b>, pozri sa naň: ak má chybu (prasklina, preliačina, chýbajúci štítok, škvrna), stlač <b>medzerník</b> a vyraď ho. Dobré kusy nechaj prejsť. Prepustený brak = reklamácia a pokuta, vyradený dobrý kus = strata. Kusov: <b>${p.count}</b>.`,
      `По ленте едет готовая продукция ${p.emoji}. Когда кусок под <b>лампой</b>, присмотрись: если есть дефект (трещина, вмятина, нет этикетки, пятно) – нажми <b>пробел</b> и отбракуй его. Годные пропускай. Пропущенный брак = рекламация и штраф, отбракованный годный = потеря. Штук: <b>${p.count}</b>.`,
      `Finished products ${p.emoji} move along the belt. When a piece is under the <b>lamp</b>, check it: if it has a defect (crack, dent, missing label, stain), press <b>Space</b> to reject it. Let good pieces pass. A defect let through = complaint and fine, a good piece rejected = loss. Pieces: <b>${p.count}</b>.`),
    controls: L('<span><kbd>Medzerník</kbd> / <kbd>X</kbd> vyradiť kus pod lampou</span><span><kbd>Esc</kbd> pauza</span>', '<span><kbd>Пробел</kbd> / <kbd>X</kbd> отбраковать кусок под лампой</span><span><kbd>Esc</kbd> пауза</span>', '<span><kbd>Space</kbd> / <kbd>X</kbd> reject the piece under the lamp</span><span><kbd>Esc</kbd> pause</span>'),
    done: false, result: null,
    update(dt) {
      const sp = 0.12 * p.speed * (p.diff || 1) * (1 + spawned * 0.02);
      belt += sp * dt;
      spawnT -= dt;
      if (spawned < p.count && spawnT <= 0) {
        // dobré kusy majú drobné neškodné odlišnosti, aby sa muselo naozaj pozerať
        items.push({ x: -0.06, def: p.items[spawned], st: 0, fx: 0, tape: rand(-0.12, 0.12), tint: rand(-0.06, 0.06), sticker: Math.random() < 0.35 });
        spawned++;
        spawnT = rand(1.0, 1.5) / (p.speed * (p.diff || 1) * (1 + spawned * 0.02));
      }
      for (const it of items) {
        if (it.st === 2) { it.fx += dt; continue; }          // padá do koša
        it.x += sp * dt;
        if (it.st === 0 && it.x > ZX + ZW) {
          it.st = 1;
          if (it.def) { passBad++; mgFlash(L(`Prepustený brak (${DEF[it.def]})!`, `Пропущен брак (${DEF[it.def]})!`, `Defect let through (${DEF[it.def]})!`), 'bad'); }
          else passGood++;
        }
      }
      if (spawned >= p.count && items.every(i => i.st === 2 ? i.fx > 0.5 : i.st === 1)) {
        if (endT === null) endT = 0.8;
        endT -= dt;
        if (endT <= 0) { this.done = true; this.result = { passGood, passBad, rejGood, rejBad }; }
      }
    },
    onKey(e) {
      if (e.code !== 'Space' && e.code !== 'KeyX') return;
      const it = items.find(i => i.st === 0 && Math.abs(i.x - ZX) <= ZW);
      if (!it) { mgFlash(L('Pod lampou nič nie je', 'Под лампой ничего нет', 'Nothing under the lamp'), 'warn'); return; }
      it.st = 2; it.fx = 0; SND.play('drop');
      if (it.def) { rejBad++; mgFlash(L(`✔ Brak vyradený (${DEF[it.def]})`, `✔ Брак отбракован (${DEF[it.def]})`, `✔ Defect rejected (${DEF[it.def]})`), 'good'); }
      else { rejGood++; mgFlash(L('✗ Tento kus bol v poriadku!', '✗ Этот кусок был годным!', '✗ That piece was fine!'), 'bad'); }
    },
    draw(ctx, W, H) {
      const by = H * 0.56, t = performance.now() / 1000;
      // svetlé laboratórium: obklady, pás okien
      ctx.fillStyle = '#eef3f6'; ctx.fillRect(0, 0, W, by);
      ctx.strokeStyle = 'rgba(120,140,160,.13)'; ctx.lineWidth = 1;
      for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, by); ctx.stroke(); }
      for (let y = 0; y < by; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.fillStyle = '#23528a'; ctx.fillRect(0, 0, W, 16);
      wallDetail(ctx, W, 110, by - 50);
      // nápis
      const sy = 200; // pod potrubím, aby ho neprekrýval HUD
      ctx.fillStyle = '#fff'; roundRect(ctx, 24, sy, 250, 60, 10); ctx.fill();
      ctx.strokeStyle = '#d3dbe4'; ctx.lineWidth = 2; roundRect(ctx, 24, sy, 250, 60, 10); ctx.stroke();
      ctx.fillStyle = '#1a9a66'; roundRect(ctx, 24, sy, 10, 60, 5); ctx.fill();
      ctx.fillStyle = '#173a63'; ctx.font = '900 19px "Segoe UI", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(L('KONTROLA KVALITY', 'КОНТРОЛЬ КАЧЕСТВА', 'QUALITY CONTROL'), 46, sy + 22);
      ctx.fillStyle = '#5f6f84'; ctx.font = '600 12px "Segoe UI", sans-serif';
      ctx.fillText('ISO 9001 · ' + L('stanica', 'пост', 'station') + ' QC-2', 46, sy + 44);
      // tabuľa vzorov chýb
      const bw = 300, bx = W - bw - 24, byy = 34;
      ctx.fillStyle = '#fff'; roundRect(ctx, bx, byy, bw, 120, 10); ctx.fill();
      ctx.strokeStyle = '#d3dbe4'; roundRect(ctx, bx, byy, bw, 120, 10); ctx.stroke();
      ctx.fillStyle = '#d2453f'; roundRect(ctx, bx, byy, bw, 24, 10); ctx.fill(); ctx.fillRect(bx, byy + 12, bw, 12);
      ctx.fillStyle = '#fff'; ctx.font = '800 12px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(L('VZORY BRAKU', 'ОБРАЗЦЫ БРАКА', 'DEFECT SAMPLES'), bx + bw / 2, byy + 12);
      ['crack', 'dent', 'label', 'stain'].forEach((d, i) => {
        const cx = bx + 18 + i * 70;
        drawProduct(ctx, cx, byy + 34, 46, 40, { def: d, tape: 0, tint: 0 });
        ctx.fillStyle = '#5f6f84'; ctx.font = '600 10px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(DEF[d], cx + 23, byy + 106);
      });

      // podlaha
      floorFill(ctx, 0, by + 50, W, H - by);
      ctx.fillStyle = '#f2b705'; ctx.fillRect(0, by + 50, W, 5);
      // pás
      ctx.fillStyle = '#7d8896';
      for (let x = 40; x < W; x += 140) ctx.fillRect(x, by + 40, 10, 60);
      ctx.fillStyle = '#9aa5b2'; ctx.fillRect(0, by - 48, W, 8); ctx.fillRect(0, by + 36, W, 10);
      ctx.fillStyle = '#4a5059'; ctx.fillRect(0, by - 40, W, 76);
      const off = (belt * W) % 40;
      ctx.fillStyle = 'rgba(255,255,255,.07)';
      for (let x = -40 + off; x < W; x += 40) ctx.fillRect(x, by - 40, 12, 76);

      // kôš na brak pod zónou
      const zx = ZX * W, zw = ZW * W;
      const binY = H - 120;
      ctx.fillStyle = 'rgba(0,0,0,.15)'; roundRect(ctx, zx - 74, binY + 6, 156, 96, 10); ctx.fill();
      ctx.fillStyle = '#d2453f'; roundRect(ctx, zx - 78, binY, 156, 96, 10); ctx.fill();
      ctx.fillStyle = '#b5352f'; ctx.fillRect(zx - 78, binY, 156, 14);
      ctx.fillStyle = '#fff'; ctx.font = '900 16px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🗑 ' + L('BRAK', 'БРАК', 'REJECT') + ` · ${rejBad + rejGood}`, zx, binY + 50);
      // zóna a lampa
      ctx.fillStyle = 'rgba(26,154,102,.14)'; ctx.fillRect(zx - zw, by - 48, zw * 2, 94);
      ctx.strokeStyle = '#1a9a66'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.strokeRect(zx - zw, by - 48, zw * 2, 94); ctx.setLineDash([]);
      ctx.fillStyle = '#5f6f84'; ctx.fillRect(zx - 3, 16, 6, by - 190);
      const lg = ctx.createLinearGradient(0, by - 170, 0, by - 40);
      lg.addColorStop(0, 'rgba(255,248,200,.65)'); lg.addColorStop(1, 'rgba(255,248,200,.05)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(zx - 40, by - 168); ctx.lineTo(zx + 40, by - 168); ctx.lineTo(zx + zw + 10, by - 40); ctx.lineTo(zx - zw - 10, by - 40); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#23528a'; roundRect(ctx, zx - 50, by - 186, 100, 22, 8); ctx.fill();
      ctx.fillStyle = '#fff8c8'; roundRect(ctx, zx - 44, by - 168, 88, 6, 3); ctx.fill();
      // kamera so svetielkom
      ctx.fillStyle = '#1f2a37'; roundRect(ctx, zx + 56, by - 184, 26, 18, 4); ctx.fill();
      ctx.fillStyle = Math.sin(t * 4) > 0 ? '#ff4040' : '#7a2020'; ctx.beginPath(); ctx.arc(zx + 76, by - 180, 3, 0, Math.PI * 2); ctx.fill();

      // paleta so schválenými kusmi vpravo dole
      const okN = passGood + passBad;
      const px = W - 230, py = H - 80; // nad spodným pruhom s ovládaním
      ctx.fillStyle = '#173a63'; ctx.font = '800 13px "Segoe UI", sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('✅ ' + L('SCHVÁLENÉ', 'ОДОБРЕНО', 'APPROVED') + ` · ${okN}`, px, py - 96);
      drawWoodPallet(ctx, px, py - 10, 200);
      for (let k = 0; k < okN; k++) drawBox(ctx, px + 6 + (k % 6) * 32, py - 40 - Math.floor(k / 6) * 28, 30, 26, { color: '#c99a5e', label: false });

      // kusy
      for (const it of items) {
        let x = it.x * W, y = by - 30, a = 1;
        if (it.st === 2) { const k = Math.min(1, it.fx / 0.45); x = zx - 33; y = by - 30 + (binY - by + 50) * k * k; a = 1 - k * 0.6; }
        if (x < -80 || x > W + 80) continue;
        ctx.save(); ctx.globalAlpha = a;
        drawProduct(ctx, x - 33, y - 28, 66, 58, it);
        ctx.restore();
      }

      function drawProduct(ctx, x, y, w, h, it) {
        const base = shadeColor('#c99a5e', it.tint || 0).replace(/rgb\((\d+),(\d+),(\d+)\)/, (m, r, g, b) => '#' + [r, g, b].map(v => (+v).toString(16).padStart(2, '0')).join(''));
        if (it.def === 'dent') {
          drawBox(ctx, x, y, w, h, { color: base, label: false });
          ctx.fillStyle = '#8a6438'; ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w * 0.62, y); ctx.lineTo(x + w * 0.78, y + h * 0.2); ctx.lineTo(x + w, y + h * 0.42); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#eef3f6'; ctx.beginPath(); ctx.moveTo(x + w + 1, y - 1); ctx.lineTo(x + w * 0.66, y - 1); ctx.lineTo(x + w + 1, y + h * 0.34); ctx.closePath(); ctx.fill();
        } else drawBox(ctx, x, y, w, h, { color: base, label: false });
        // štítok s výrobkom
        if (it.def !== 'label') {
          ctx.fillStyle = '#fff'; roundRect(ctx, x + w * 0.14, y + h * 0.3, w * 0.5, h * 0.44, 3); ctx.fill();
          ctx.fillStyle = '#1a9a66'; ctx.fillRect(x + w * 0.14, y + h * 0.3, w * 0.5, h * 0.08);
          ctx.font = `${Math.round(h * 0.26)}px "Segoe UI Emoji", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000';
          ctx.fillText(p.emoji, x + w * 0.39, y + h * 0.56);
        } else {
          ctx.strokeStyle = 'rgba(120,90,50,.6)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
          ctx.strokeRect(x + w * 0.14, y + h * 0.3, w * 0.5, h * 0.44); ctx.setLineDash([]);
        }
        if (it.sticker) { ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(x + w * 0.8, y + h * 0.78, w * 0.07, 0, Math.PI * 2); ctx.fill(); }
        if (it.def === 'crack') {
          ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 2.2; ctx.beginPath();
          ctx.moveTo(x + w * 0.7, y + 2); ctx.lineTo(x + w * 0.78, y + h * 0.25); ctx.lineTo(x + w * 0.7, y + h * 0.42); ctx.lineTo(x + w * 0.86, y + h * 0.6); ctx.lineTo(x + w * 0.8, y + h * 0.78); ctx.stroke();
        }
        if (it.def === 'stain') {
          ctx.fillStyle = 'rgba(70,45,20,.55)'; ctx.beginPath(); ctx.ellipse(x + w * 0.74, y + h * 0.42, w * 0.16, h * 0.14, 0.5, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x + w * 0.86, y + h * 0.62, w * 0.05, 0, Math.PI * 2); ctx.fill();
        }
      }
    },
    hud() {
      const checked = passGood + passBad + rejGood + rejBad;
      return `<div class="hud-top"><span class="hud-role">${p.roleIcon} ${p.role}</span>
          <span class="hud-stat">🔍 ${L('Skontrolované', 'Проверено', 'Checked')} <b>${checked}</b> / ${p.count}</span>
          <span class="hud-stat">🗑️ ${L('Brak zachytený', 'Брак пойман', 'Defects caught')} <b>${rejBad}</b></span>
          <span class="hud-stat">❌ ${L('Chyby', 'Ошибки', 'Mistakes')} <b>${passBad + rejGood}</b></span></div>
        <div class="hud-br">${L('<kbd>Medzerník</kbd> vyradiť chybný kus pod lampou · <kbd>Esc</kbd> pauza', '<kbd>Пробел</kbd> отбраковать дефектный кусок под лампой · <kbd>Esc</kbd> пауза', '<kbd>Space</kbd> reject the defective piece under the lamp · <kbd>Esc</kbd> pause')}</div>`;
    }
  };
  return game;
}

/* ================= 3) NAKLÁDKA – skladník (časovanie) ================= */
function makeLoad(p) {
  const n = p.count;
  const slots = Array(n).fill(0); // 0 prázdny, 1 dobrý, 2 perfektný
  let cur = 0, crane = 0.1, dir = 1, falling = null, ok = 0, perfect = 0, lost = 0, endT = null;
  const broken = [];
  const tol = 0.5 * p.tol;
  const target = () => n - 1 - cur; // plní sa od kabíny
  const game = {
    title: L('Nakládka kamióna', 'Погрузка грузовика', 'Truck loading'),
    intro: L(`Žeriav prenáša paletu ${p.emoji} nad návesom kamióna. Stlač <b>medzerník</b> vo chvíli, keď je paleta presne nad <b>zeleným miestom</b>. Presné uloženie = perfektné, veľká odchýlka = paleta spadne a rozbije sa. Treba naložiť <b>${n} paliet</b>, žeriav sa postupne zrýchľuje.${p.tol < 1 ? ' <b>Objemný tovar – menšia tolerancia!</b>' : ''}`,
      `Кран несёт паллету ${p.emoji} над прицепом грузовика. Нажми <b>пробел</b>, когда паллета точно над <b>зелёным местом</b>. Точная укладка = идеально, большое отклонение = паллета упадёт и разобьётся. Нужно погрузить <b>${n} паллет</b>, кран постепенно ускоряется.${p.tol < 1 ? ' <b>Объёмный груз – меньше допуск!</b>' : ''}`,
      `The crane carries a pallet ${p.emoji} above the trailer. Press <b>Space</b> when the pallet is exactly above the <b>green spot</b>. Precise = perfect, a big miss = the pallet falls and breaks. Load <b>${n} pallets</b>; the crane gradually speeds up.${p.tol < 1 ? ' <b>Bulky goods – smaller tolerance!</b>' : ''}`),
    controls: L('<span><kbd>Medzerník</kbd> / <kbd>Enter</kbd> pustiť paletu</span><span><kbd>Esc</kbd> pauza</span>', '<span><kbd>Пробел</kbd> / <kbd>Enter</kbd> отпустить паллету</span><span><kbd>Esc</kbd> пауза</span>', '<span><kbd>Space</kbd> / <kbd>Enter</kbd> drop the pallet</span><span><kbd>Esc</kbd> pause</span>'),
    done: false, result: null,
    update(dt) {
      const sp = 0.42 * (p.diff || 1) * (1 + cur * 0.09);
      if (!falling && cur < n) {
        crane += dir * sp * dt;
        const lo = 0.5 / n, hi = 1 - 0.5 / n;
        if (crane > hi) { crane = hi; dir = -1; }
        if (crane < lo) { crane = lo; dir = 1; }
      }
      if (falling) {
        falling.t += dt;
        if (falling.t >= 0.5) {
          if (falling.rating === 'fail') { lost++; broken.push(falling.x); mgFlash(L('💥 Paleta spadla!', '💥 Паллета упала!', '💥 The pallet fell!'), 'bad'); }
          else {
            slots[falling.target] = falling.rating === 'perfect' ? 2 : 1; ok++;
            if (falling.rating === 'perfect') { perfect++; mgFlash(L('🎯 Perfektné!', '🎯 Идеально!', '🎯 Perfect!'), 'good'); } else mgFlash(L('👍 Dobré', '👍 Хорошо', '👍 Good'), 'good');
          }
          falling = null; cur++;
        }
      }
      if (cur >= n && !falling) {
        if (endT === null) endT = 0.9;
        endT -= dt;
        if (endT <= 0) { this.done = true; this.result = { ok, perfect, lost }; }
      }
    },
    onKey(e) {
      if (e.code !== 'Space' && e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
      if (falling || cur >= n) return;
      const t = target();
      const center = (t + 0.5) / n;
      const off = Math.abs(crane - center) * n; // v šírkach slotu
      const rating = off < tol * 0.3 ? 'perfect' : off < tol ? 'good' : 'fail';
      falling = { x: crane, t: 0, rating, target: t }; SND.play('whoosh');
    },
    draw(ctx, W, H) {
      const t = performance.now() / 1000;
      const gy = H * 0.84; // úroveň zeme
      // obloha s oblakmi
      const sky = ctx.createLinearGradient(0, 0, 0, gy);
      sky.addColorStop(0, '#9fd0f2'); sky.addColorStop(1, '#e6f3fb');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, gy);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (let k = 0; k < 4; k++) {
        const cx = ((k * 330 + t * 8) % (W + 300)) - 150, cy = 60 + (k % 2) * 40;
        ctx.beginPath(); ctx.ellipse(cx, cy, 60, 16, 0, 0, Math.PI * 2); ctx.ellipse(cx + 34, cy - 10, 36, 14, 0, 0, Math.PI * 2); ctx.fill();
      }
      // budova skladu s rampami v pozadí
      const bTop = H * 0.3;
      ctx.fillStyle = '#e4e9ee'; ctx.fillRect(0, bTop, W, gy - bTop);
      ctx.fillStyle = 'rgba(120,140,160,.14)'; for (let x = 0; x < W; x += 24) ctx.fillRect(x, bTop, 7, gy - bTop);
      ctx.fillStyle = '#23528a'; ctx.fillRect(0, bTop - 14, W, 14);
      hazardRect(ctx, 0, bTop, W, 6, 9);
      for (let x = 40; x < W; x += 220) {
        ctx.fillStyle = '#8b98a7'; ctx.fillRect(x, gy - 130, 140, 130);
        ctx.fillStyle = '#a7b3c0'; for (let y = gy - 126; y < gy - 6; y += 12) ctx.fillRect(x + 6, y, 128, 7);
        ctx.fillStyle = '#f07c1b'; ctx.fillRect(x - 6, gy - 138, 152, 8);
        ctx.fillStyle = '#1f2a37'; ctx.fillRect(x + 54, gy - 160, 32, 16);
        ctx.fillStyle = '#7ee2a8'; ctx.font = '800 12px "Cascadia Mono", Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('D' + (1 + Math.round(x / 220)), x + 70, gy - 152);
      }
      // asfaltový dvor s parkovacími čiarami
      const gg = ctx.createLinearGradient(0, gy, 0, H);
      gg.addColorStop(0, '#9aa1a9'); gg.addColorStop(1, '#868d96');
      ctx.fillStyle = gg; ctx.fillRect(0, gy, W, H - gy);
      ctx.fillStyle = '#f2f4f6'; for (let x = 20; x < W; x += 90) ctx.fillRect(x, gy + 22, 50, 5);

      const tx0 = W * 0.1, tx1 = W * 0.76, ty0 = H * 0.5, ty1 = H * 0.74;
      const slotW = (tx1 - tx0) / n;
      // podvozok + kolesá
      ctx.fillStyle = '#2b3138'; ctx.fillRect(tx0 - 6, ty1, tx1 - tx0 + W * 0.13, 14);
      const wheel = x => {
        ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, gy - 2, 30, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1b1f24'; ctx.beginPath(); ctx.arc(x, ty1 + 20, 24, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c9d3de'; ctx.beginPath(); ctx.arc(x, ty1 + 20, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#7d8896'; ctx.beginPath(); ctx.arc(x, ty1 + 20, 4, 0, Math.PI * 2); ctx.fill();
      };
      [tx0 + 50, tx0 + 110, tx1 - 60, tx1 + W * 0.09].forEach(wheel);
      // kabína ťahača
      const cx0 = tx1 + 10, cw = W * 0.12, ch = ty1 - ty0 + 4;
      ctx.fillStyle = '#23528a'; roundRect(ctx, cx0, ty0 - 6, cw, ch, 12); ctx.fill();
      ctx.fillStyle = '#1b406c'; ctx.fillRect(cx0, ty1 - 22, cw, 18);
      ctx.fillStyle = '#bfe0ff'; roundRect(ctx, cx0 + cw * 0.45, ty0 + 6, cw * 0.48, ch * 0.36, 6); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(cx0 + cw * 0.5, ty0 + 10, 6, ch * 0.28);
      ctx.fillStyle = '#f07c1b'; ctx.fillRect(cx0, ty0 + ch * 0.5, cw, 6);
      ctx.fillStyle = '#ffe08a'; ctx.fillRect(cx0 + cw - 10, ty1 - 18, 8, 8);
      ctx.fillStyle = '#9aa5b2'; ctx.fillRect(cx0 + cw * 0.3, ty0 + 8, 6, ch * 0.5); // výfuk/rúra

      // náves – otvorená ložná plocha so zadnou stenou
      ctx.fillStyle = '#eef2f6'; ctx.fillRect(tx0, ty0, tx1 - tx0, ty1 - ty0);
      ctx.fillStyle = 'rgba(120,140,160,.14)'; for (let x = tx0; x < tx1; x += 22) ctx.fillRect(x, ty0, 6, ty1 - ty0);
      ctx.strokeStyle = '#9aa5b2'; ctx.lineWidth = 4; ctx.strokeRect(tx0, ty0, tx1 - tx0, ty1 - ty0);
      ctx.fillStyle = '#a87c47'; ctx.fillRect(tx0, ty1 - 6, tx1 - tx0, 6); // drevená podlaha
      // sloty
      for (let i = 0; i < n; i++) {
        const x = tx0 + i * slotW;
        if (cur < n && i === target() && !falling) {
          ctx.fillStyle = 'rgba(26,154,102,.18)'; ctx.fillRect(x + 3, ty0 + 3, slotW - 6, ty1 - ty0 - 9);
          ctx.strokeStyle = '#1a9a66'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.strokeRect(x + 3, ty0 + 3, slotW - 6, ty1 - ty0 - 9); ctx.setLineDash([]);
          const ay = ty0 - 26 + Math.sin(t * 5) * 5;
          ctx.fillStyle = '#1a9a66'; ctx.beginPath(); ctx.moveTo(x + slotW / 2 - 12, ay); ctx.lineTo(x + slotW / 2 + 12, ay); ctx.lineTo(x + slotW / 2, ay + 14); ctx.closePath(); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(95,111,132,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, ty0); ctx.lineTo(x, ty1 - 6); ctx.stroke();
        if (slots[i]) drawPallet(ctx, x + slotW / 2, ty1 - 6, slotW * 0.86, ty1 - ty0 - 16, slots[i] === 2);
      }
      // predná bočnica nákladného priestoru (nízka) s logom
      ctx.fillStyle = 'rgba(35,82,138,.92)'; ctx.fillRect(tx0, ty1 - 30, tx1 - tx0, 24);
      ctx.fillStyle = '#f07c1b'; ctx.fillRect(tx0, ty1 - 30, tx1 - tx0, 4);
      ctx.fillStyle = '#fff'; ctx.font = '900 14px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('CARGO · LOGISTICS', (tx0 + tx1) / 2, ty1 - 16);
      // rozbité palety na zemi
      for (const bx of broken) {
        const x = tx0 + bx * (tx1 - tx0);
        ctx.save(); ctx.translate(x, gy + 6);
        ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(0, 6, slotW * 0.5, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.rotate(0.22); ctx.fillStyle = '#a87c47'; ctx.fillRect(-slotW * 0.4, -8, slotW * 0.5, 8);
        ctx.rotate(-0.5); ctx.fillStyle = '#8f6636'; ctx.fillRect(0, -6, slotW * 0.35, 7);
        ctx.restore();
        drawBox(ctx, x - 14, gy - 16, 26, 20, { color: '#c99a5e', label: false });
        ctx.font = '24px "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.fillText('💥', x + 16, gy - 24);
      }

      // portálový žeriav
      const ry = H * 0.12;
      ctx.fillStyle = '#e0a800'; ctx.fillRect(tx0 - 46, ry + 8, 16, gy - ry - 8); ctx.fillRect(tx1 + 30, ry + 8, 16, gy - ry - 8);
      ctx.strokeStyle = '#c89600'; ctx.lineWidth = 3;
      for (const lx of [tx0 - 38, tx1 + 38]) for (let y = ry + 30; y < gy - 20; y += 50) { ctx.beginPath(); ctx.moveTo(lx - 8, y); ctx.lineTo(lx + 8, y + 50); ctx.stroke(); }
      hazardRect(ctx, tx0 - 54, ry - 10, tx1 - tx0 + 108, 20, 12);
      ctx.strokeStyle = '#1f2a37'; ctx.lineWidth = 2; ctx.strokeRect(tx0 - 54, ry - 10, tx1 - tx0 + 108, 20);
      const cx = tx0 + (falling ? falling.x : crane) * (tx1 - tx0);
      // vozík
      ctx.fillStyle = '#f07c1b'; roundRect(ctx, cx - 34, ry - 18, 68, 36, 6); ctx.fill();
      ctx.fillStyle = '#b4520a'; ctx.fillRect(cx - 34, ry + 10, 68, 8);
      ctx.fillStyle = '#1f2a37'; [-22, 22].forEach(o => { ctx.beginPath(); ctx.arc(cx + o, ry - 18, 6, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(cx, ry - 2, 4, 0, Math.PI * 2); ctx.fill();
      const ph = ty1 - ty0 - 16;
      let py = H * 0.38;
      if (falling) {
        const k = Math.min(1, falling.t / 0.45);
        const endY = falling.rating === 'fail' ? gy : ty1 - 6;
        py = H * 0.38 + (endY - H * 0.38) * k * k;
      }
      // laná a hák
      const hookY = falling ? H * 0.38 - ph - 14 : py - ph - 14;
      ctx.strokeStyle = '#5f6f84'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx - 6, ry + 18); ctx.lineTo(cx - 6, hookY); ctx.moveTo(cx + 6, ry + 18); ctx.lineTo(cx + 6, hookY); ctx.stroke();
      ctx.fillStyle = '#e0a800'; roundRect(ctx, cx - 14, hookY - 4, 28, 14, 4); ctx.fill();
      if (!falling && cur < n) {
        ctx.strokeStyle = '#5f6f84'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(cx, hookY + 10); ctx.lineTo(cx - slotW * 0.4, py - ph); ctx.moveTo(cx, hookY + 10); ctx.lineTo(cx + slotW * 0.4, py - ph); ctx.stroke();
      }
      if (!(falling && falling.t >= 0.5) && cur < n) drawPallet(ctx, cx, py, slotW * 0.86, ph, false);
      // pomocná laserová čiara
      if (!falling && cur < n) {
        ctx.strokeStyle = 'rgba(210,69,63,.6)'; ctx.setLineDash([4, 5]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, py + 2); ctx.lineTo(cx, ty0); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(210,69,63,.8)'; ctx.beginPath(); ctx.arc(cx, ty0, 4, 0, Math.PI * 2); ctx.fill();
      }

      // paleta: drevená paleta + krabice v strečovej fólii
      function drawPallet(ctx, x, yb, w, h, gold) {
        ctx.fillStyle = '#a87c47'; ctx.fillRect(x - w / 2, yb - 12, w, 5); ctx.fillRect(x - w / 2, yb - 4, w, 4);
        ctx.fillStyle = '#7e5a30'; [0, 0.5, 1].forEach(k => ctx.fillRect(x - w / 2 + k * (w - 10), yb - 8, 10, 5));
        const bh = (h - 14) / 2, bw = (w - 6) / 2;
        for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++)
          drawBox(ctx, x - w / 2 + 3 + c * bw, yb - 12 - (r + 1) * bh, bw - 2, bh - 2, { color: gold ? '#d9b26a' : '#c99a5e', label: r === 0 && c === 1 });
        ctx.fillStyle = 'rgba(220,240,255,.28)'; ctx.fillRect(x - w / 2 + 1, yb - h, w - 2, h - 12); // fólia
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x - w / 2 + 4, yb - h + 6); ctx.lineTo(x + w / 2 - 4, yb - h * 0.55); ctx.stroke();
        ctx.font = `${Math.min(30, w * 0.38)}px "Segoe UI Emoji", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000';
        ctx.fillText(p.emoji, x - w * 0.22, yb - 12 - bh * 1.5);
        if (gold) { ctx.fillStyle = '#1a9a66'; ctx.beginPath(); ctx.arc(x + w / 2 - 6, yb - h + 4, 10, 0, Math.PI * 2); ctx.fill(); bigText(ctx, '★', x + w / 2 - 6, yb - h + 4, 13); }
      }
    },
    hud() {
      return `<div class="hud-top"><span class="hud-role">${p.roleIcon} ${p.role}</span>
          <span class="hud-stat">📦 ${L('Paleta', 'Паллета', 'Pallet')} <b>${Math.min(cur + 1, n)}</b> / ${n}</span>
          <span class="hud-stat">✅ ${L('Naložené', 'Погружено', 'Loaded')} <b>${ok}</b></span><span class="hud-stat">🎯 ${L('Perfektné', 'Идеально', 'Perfect')} <b>${perfect}</b></span><span class="hud-stat">💥 ${L('Rozbité', 'Разбито', 'Broken')} <b>${lost}</b></span></div>
        <div class="hud-br">${L('<kbd>Medzerník</kbd> pustiť paletu nad zeleným miestom · <kbd>Esc</kbd> pauza', '<kbd>Пробел</kbd> отпустить паллету над зелёным местом · <kbd>Esc</kbd> пауза', '<kbd>Space</kbd> drop the pallet over the green spot · <kbd>Esc</kbd> pause')}</div>`;
    }
  };
  return game;
}

/* ================= 4) VYCHYSTÁVANIE – triedenie balíkov ================= */
function makeSort(p) {
  const COLORS = ['#1f6fb8', '#e08a00', '#1a9a66'];
  const KEYS = [['←', 'A'], ['↓', 'S'], ['→', 'D']];
  const dests = [0, 1, 2].map(i => p.dests[i] || null);
  const assigned = [0, 0, 0];
  let cur = 0, pkg = null, wrong = 0, okCount = 0, fallTime = 3.4 / (p.diff || 1), endT = null;
  const next = () => {
    if (cur >= p.packages.length) { pkg = null; return; }
    pkg = { d: p.packages[cur], y: 0, state: 'fall', chute: -1, t: 0 };
  };
  next();
  const game = {
    title: L('Vychystávanie objednávok', 'Комплектация заказов', 'Order picking'),
    intro: L(`Po páse prichádzajú balíky ${p.emoji}. Na každom je farebný štítok s mestom. Pošli balík do správneho žľabu – <b>←</b> vľavo, <b>↓</b> do stredu, <b>→</b> vpravo (alebo <b>A S D</b>). Zle roztriedený balík sa vráti do skladu. Balíkov: <b>${p.packages.length}</b>.`,
      `По ленте едут посылки ${p.emoji}. На каждой цветная этикетка с городом. Отправь посылку в нужный жёлоб – <b>←</b> влево, <b>↓</b> в центр, <b>→</b> вправо (или <b>A S D</b>). Неверно рассортированная посылка вернётся на склад. Посылок: <b>${p.packages.length}</b>.`,
      `Parcels ${p.emoji} come along the belt. Each has a coloured label with a city. Send the parcel to the right chute – <b>←</b> left, <b>↓</b> centre, <b>→</b> right (or <b>A S D</b>). A wrongly sorted parcel goes back to stock. Parcels: <b>${p.packages.length}</b>.`),
    controls: L('<span><kbd>←</kbd>/<kbd>A</kbd> ľavý žľab</span><span><kbd>↓</kbd>/<kbd>S</kbd> stredný žľab</span><span><kbd>→</kbd>/<kbd>D</kbd> pravý žľab</span><span><kbd>Esc</kbd> pauza</span>', '<span><kbd>←</kbd>/<kbd>A</kbd> левый жёлоб</span><span><kbd>↓</kbd>/<kbd>S</kbd> средний жёлоб</span><span><kbd>→</kbd>/<kbd>D</kbd> правый жёлоб</span><span><kbd>Esc</kbd> пауза</span>', '<span><kbd>←</kbd>/<kbd>A</kbd> left chute</span><span><kbd>↓</kbd>/<kbd>S</kbd> middle chute</span><span><kbd>→</kbd>/<kbd>D</kbd> right chute</span><span><kbd>Esc</kbd> pause</span>'),
    done: false, result: null,
    update(dt) {
      if (pkg) {
        if (pkg.state === 'fall') {
          pkg.y += dt / fallTime;
          if (pkg.y >= 1) { wrong++; mgFlash(L('Nestihol si! Balík ide späť do skladu', 'Не успел! Посылка возвращается на склад', 'Too late! The parcel goes back to stock'), 'bad'); cur++; fallTime = Math.max(1.6, fallTime * 0.93); next(); }
        } else {
          pkg.t += dt;
          if (pkg.t >= 0.28) {
            if (pkg.chute === pkg.d && dests[pkg.chute]) { assigned[pkg.d]++; okCount++; mgFlash(L('✔ Správne', '✔ Верно', '✔ Correct'), 'good'); }
            else { wrong++; mgFlash(L('✗ Zlý žľab!', '✗ Не тот жёлоб!', '✗ Wrong chute!'), 'bad'); }
            cur++; fallTime = Math.max(1.6, fallTime * 0.93); next();
          }
        }
      }
      if (!pkg) {
        if (endT === null) endT = 0.8;
        endT -= dt;
        if (endT <= 0) { this.done = true; this.result = { assigned, wrong }; }
      }
    },
    onKey(e) {
      if (!pkg || pkg.state !== 'fall') return;
      const map = { ArrowLeft: 0, KeyA: 0, ArrowDown: 1, KeyS: 1, ArrowRight: 2, KeyD: 2 };
      if (map[e.code] === undefined) return;
      pkg.state = 'slide'; pkg.chute = map[e.code]; pkg.t = 0; pkg.y0 = pkg.y; SND.play('whoosh');
    },
    draw(ctx, W, H) {
      const tm = performance.now() / 1000;
      // stena a vysokoregálový sklad v pozadí
      const wg = ctx.createLinearGradient(0, 0, 0, H * 0.66);
      wg.addColorStop(0, '#eef2f6'); wg.addColorStop(1, '#dde4eb');
      ctx.fillStyle = wg; ctx.fillRect(0, 0, W, H);
      const boxCols = ['#c99a5e', '#d9b26a', '#b98a52', '#8fb3d9', '#c99a5e'];
      for (let x = 10, bay = 0; x < W; x += 150, bay++) {
        ctx.fillStyle = '#23528a'; ctx.fillRect(x, 20, 7, H * 0.6); ctx.fillRect(x + 133, 20, 7, H * 0.6);
        for (let y = 70, lvl = 0; y < H * 0.62; y += 72, lvl++) {
          ctx.fillStyle = '#f07c1b'; ctx.fillRect(x, y, 140, 7);
          for (let b = 0; b < 3; b++) {
            if ((bay * 7 + lvl * 3 + b) % 5 === 0) continue;
            const bw = 36 + ((bay + b) % 2) * 6, bh2 = 30 + ((lvl + b) % 3) * 6;
            drawBox(ctx, x + 10 + b * 42, y - bh2, bw, bh2, { color: boxCols[(bay + lvl + b) % boxCols.length], label: false });
          }
        }
        ctx.fillStyle = '#fff'; roundRect(ctx, x + 50, 26, 40, 16, 3); ctx.fill();
        ctx.fillStyle = '#173a63'; ctx.font = '800 10px "Cascadia Mono", Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('A-' + String(bay + 1).padStart(2, '0'), x + 70, 34);
      }
      ctx.fillStyle = 'rgba(238,242,246,.55)'; ctx.fillRect(0, 0, W, H); // hmla – regály ustúpia do pozadia
      // podlaha so žltými pruhmi
      floorFill(ctx, 0, H * 0.66, W, H * 0.34);
      ctx.fillStyle = '#f2b705'; ctx.fillRect(0, H * 0.66, W, 5);

      const cx = W / 2, top = H * 0.08, bottom = H * 0.6;
      // dopravník: rám, valčeky (posúvajú sa), bočnice
      ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(cx - 78, top - 16, 164, bottom - top + 48);
      ctx.fillStyle = '#9aa5b2'; ctx.fillRect(cx - 84, top - 22, 168, bottom - top + 46);
      ctx.fillStyle = '#4a5059'; ctx.fillRect(cx - 72, top - 22, 144, bottom - top + 46);
      const off = (tm * 60) % 26;
      for (let y = top - 22 + off; y < bottom + 22; y += 26) {
        const rg = ctx.createLinearGradient(0, y, 0, y + 12);
        rg.addColorStop(0, '#c6cdd5'); rg.addColorStop(.5, '#eef1f4'); rg.addColorStop(1, '#8e97a2');
        ctx.fillStyle = rg; ctx.fillRect(cx - 70, y, 140, 12);
      }
      ctx.fillStyle = '#23528a'; ctx.fillRect(cx - 84, top - 22, 12, bottom - top + 46); ctx.fillRect(cx + 72, top - 22, 12, bottom - top + 46);
      // skener čiarových kódov (oblúk nad pásom)
      const scY = bottom - 40;
      ctx.fillStyle = '#5f6f84'; ctx.fillRect(cx - 96, scY - 8, 14, 46); ctx.fillRect(cx + 82, scY - 8, 14, 46);
      ctx.fillStyle = '#173a63'; roundRect(ctx, cx - 100, scY - 22, 200, 18, 5); ctx.fill();
      ctx.fillStyle = '#7ee2a8'; ctx.font = '800 10px "Cascadia Mono", Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('SCAN · ' + L('SKLAD', 'СКЛАД', 'WAREHOUSE'), cx, scY - 13);
      ctx.strokeStyle = `rgba(255,40,40,${0.45 + 0.25 * Math.sin(tm * 12)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx - 72, scY + 10); ctx.lineTo(cx + 72, scY + 10); ctx.stroke();

      // žľaby so zbernými vozíkmi a tabuľami
      const chX = [W * 0.2, W * 0.5, W * 0.8], chY = H * 0.74, chW = Math.min(250, W * 0.26), chH = H * 0.2;
      for (let i = 0; i < 3; i++) {
        const d = dests[i], col = d ? COLORS[i] : '#a7b3c0';
        const x0 = chX[i] - chW / 2;
        // tieň a kovová klietka
        ctx.fillStyle = 'rgba(0,0,0,.14)'; roundRect(ctx, x0 + 5, chY + 7, chW, chH, 12); ctx.fill();
        ctx.fillStyle = '#fff'; roundRect(ctx, x0, chY, chW, chH, 12); ctx.fill();
        ctx.save(); roundRect(ctx, x0, chY, chW, chH, 12); ctx.clip();
        ctx.fillStyle = col; ctx.fillRect(x0, chY, chW, 30);
        ctx.strokeStyle = 'rgba(95,111,132,.18)'; ctx.lineWidth = 1.5;
        for (let gx = x0 + 14; gx < x0 + chW; gx += 16) { ctx.beginPath(); ctx.moveTo(gx, chY + 30); ctx.lineTo(gx, chY + chH); ctx.stroke(); }
        // krabice nazbierané v klietke
        const stack = Math.min(assigned[i], 10);
        for (let k = 0; k < stack; k++) drawBox(ctx, x0 + 10 + (k % 5) * ((chW - 20) / 5), chY + chH - 24 - Math.floor(k / 5) * 20, (chW - 20) / 5 - 3, 18, { color: '#c99a5e', label: false });
        ctx.restore();
        ctx.strokeStyle = col; ctx.lineWidth = 3; roundRect(ctx, x0, chY, chW, chH, 12); ctx.stroke();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff'; ctx.font = '900 17px "Segoe UI", sans-serif';
        ctx.fillText(d ? d.label.toUpperCase() : L('— nepoužitý —', '— не используется —', '— unused —'), chX[i], chY + 15);
        if (d) { ctx.fillStyle = '#5f6f84'; ctx.font = '600 12px "Segoe UI", sans-serif'; ctx.fillText(d.sub, chX[i], chY + 44); }
        // klávesa
        const ky = chY + chH * 0.62;
        ctx.fillStyle = '#c3ccd7'; roundRect(ctx, chX[i] - 50, ky + 3, 100, 30, 7); ctx.fill();
        ctx.fillStyle = '#fff'; roundRect(ctx, chX[i] - 50, ky, 100, 28, 7); ctx.fill();
        ctx.strokeStyle = '#c3ccd7'; ctx.lineWidth = 1.5; roundRect(ctx, chX[i] - 50, ky, 100, 28, 7); ctx.stroke();
        ctx.fillStyle = '#173a63'; ctx.font = '800 15px "Segoe UI", sans-serif';
        ctx.fillText(`${KEYS[i][0]}  /  ${KEYS[i][1]}`, chX[i], ky + 14);
        if (d) {
          ctx.fillStyle = col; roundRect(ctx, x0 + chW - 46, chY + 36, 38, 20, 10); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.font = '800 12px "Segoe UI", sans-serif';
          ctx.fillText(`${assigned[i]} ${L('ks', 'шт', 'pcs')}`, x0 + chW - 27, chY + 46);
        }
        // sklz od pásu k žľabu
        ctx.strokeStyle = d ? col + '55' : 'rgba(160,170,180,.3)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx + (i - 1) * 40, bottom + 26); ctx.lineTo(chX[i], chY - 6); ctx.stroke(); ctx.lineCap = 'butt';
      }
      // balík s prepravným štítkom
      if (pkg) {
        let x = cx, y = top + pkg.y * (bottom - top);
        if (pkg.state === 'slide') {
          const k = Math.min(1, pkg.t / 0.28);
          const y0 = top + pkg.y0 * (bottom - top);
          x = cx + (chX[pkg.chute] - cx) * k; y = y0 + (chY + chH / 2 - y0) * k;
        }
        const col = COLORS[pkg.d], d = dests[pkg.d];
        drawBox(ctx, x - 66, y - 46, 132, 92, { color: '#c99a5e', label: false });
        ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(x - 66, y - 6, 132, 10); // priečna páska
        // štítok
        ctx.fillStyle = '#fff'; roundRect(ctx, x - 56, y - 38, 112, 74, 5); ctx.fill();
        ctx.strokeStyle = '#d3dbe4'; ctx.lineWidth = 1; roundRect(ctx, x - 56, y - 38, 112, 74, 5); ctx.stroke();
        ctx.fillStyle = col; roundRect(ctx, x - 56, y - 38, 112, 24, 5); ctx.fill(); ctx.fillRect(x - 56, y - 24, 112, 10);
        ctx.fillStyle = '#fff'; ctx.font = '900 14px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(d.label.toUpperCase(), x, y - 26);
        ctx.font = '20px "Segoe UI Emoji", sans-serif'; ctx.fillText(p.emoji, x - 34, y + 6);
        ctx.fillStyle = '#1f2a37';
        for (let k = 0, bx = x - 14; bx < x + 48; k++) { const bw = [2, 1, 3, 1, 2, 1][k % 6]; ctx.fillRect(bx, y - 4, bw, 22); bx += bw + 2; }
        ctx.font = '700 8px "Cascadia Mono", Consolas, monospace'; ctx.fillText('SK-' + (1000 + cur * 37) , x + 17, y + 26);
        if (pkg.state === 'fall') {
          // časomiera
          ctx.fillStyle = 'rgba(95,111,132,.25)'; roundRect(ctx, cx - 70, bottom + 30, 140, 8, 4); ctx.fill();
          ctx.fillStyle = pkg.y > 0.7 ? '#d2453f' : '#f07c1b'; roundRect(ctx, cx - 70, bottom + 30, Math.max(8, 140 * (1 - pkg.y)), 8, 4); ctx.fill();
        }
      }
    },
    hud() {
      return `<div class="hud-top"><span class="hud-role">${p.roleIcon} ${p.role}</span>
          <span class="hud-stat">📦 ${L('Balík', 'Посылка', 'Parcel')} <b>${Math.min(cur + 1, p.packages.length)}</b> / ${p.packages.length}</span>
          <span class="hud-stat">✅ ${L('Správne', 'Верно', 'Correct')} <b>${okCount}</b></span><span class="hud-stat">❌ ${L('Chyby', 'Ошибки', 'Mistakes')} <b>${wrong}</b></span></div>
        <div class="hud-br"><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd> ${L('alebo', 'или', 'or')} <kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> – ${L('vyber žľab', 'выбери жёлоб', 'pick a chute')} · <kbd>Esc</kbd> ${L('pauza', 'пауза', 'pause')}</div>`;
    }
  };
  return game;
}

const MINIGAMES = { drive: makeDrive, qte: makeQTE, qc: makeQC, load: makeLoad, sort: makeSort };
