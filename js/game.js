'use strict';
/* =========================================================
   Logistické impérium – herná logika (úlohy, objednávky, čas)
   ========================================================= */

let S = null; // aktuálny stav hry

const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

function km(a, b) {
  const A = CITIES[a], B = CITIES[b];
  return Math.hypot(A.x - B.x, A.y - B.y) * KM_PER_UNIT;
}
function storeName(st) { return (st.label || S.sc.storeType) + ' ' + CITIES[st.city].name; }
function profit() { return S.cash - S.sc.startCash; }
// Náročnosť pomaly rastie počas zmeny: 1.00 na začiatku -> 1.15 na konci (takmer nebadateľne).
// Ovplyvňuje rýchlosť mini-hier, hustotu premávky a to, ako často a s akým termínom chodia objednávky.
function diffK() { return S ? 1 + 0.15 * clamp(S.time / S.sc.shiftHours, 0, 1) : 1; }

/* ---------- nová hra ---------- */
function newGame(sc) {
  S = {
    sc,
    time: 0,                 // herné hodiny od začiatku zmeny
    cash: sc.startCash,
    rep: 60,
    mats: 0,                 // suroviny v továrni
    prod: 0,                 // hotové výrobky v továrni (skontrolované)
    qc: 0,                   // vyrobené kusy čakajúce na kontrolu kvality
    loaded: 0,               // naložené v kamióne (čaká na odvoz do skladu)
    stock: sc.startStock,    // tovar v distribučnom sklade (nevychystaný)
    orders: [],
    tasks: [],
    active: null,            // úloha, na ktorej práve pracuješ
    nextId: 1,
    nextOrderAt: 0.8,
    cooldown: {},
    cashHist: [{ t: 0, cash: sc.startCash }],
    nextSample: 0,
    stats: { onTime: 0, late: 0, lost: 0, revenue: 0, costs: 0, penalties: 0, done: 0, expired: 0, byRole: {} },
    tut: { dismissed: false },
    runId: Date.now().toString(36), // identifikátor hry (automatické uloženie sa prepisuje v rámci jednej hry)
    restarts: 0,                    // koľkokrát už bola zmena začatá znova (max. 3)
    devUsed: false,
    ended: false,
    result: null
  };
  addLog(L(`Začína zmena v scenári „${sc.name}“. Cieľ: zisk ${fmtMoney(sc.target)} do ${clock(sc.shiftHours)}.`,
    `Начинается смена в сценарии «${sc.name}». Цель: прибыль ${fmtMoney(sc.target)} до ${clock(sc.shiftHours)}.`,
    `The shift starts in “${sc.name}”. Goal: profit ${fmtMoney(sc.target)} by ${clock(sc.shiftHours)}.`), 'info');
  genOrder(); genOrder();
  spawnTasks();
}

/* ---------- objednávky ---------- */
function genOrder() {
  const sc = S.sc;
  if (S.orders.filter(o => ['open', 'ready', 'active'].includes(o.status)).length >= MAX_ORDERS) return;
  const st = pick(sc.stores);
  const qty = randi(sc.orderQty[0], sc.orderQty[1]);
  const dist = km(sc.warehouse, st.city);
  const dl = st.jit ? sc.jitDeadline : sc.orderDeadline;
  const o = {
    id: S.nextId++, store: st, qty, assigned: 0, jit: !!st.jit,
    created: S.time,
    deadline: S.time + rand(dl[0], dl[1]) / (1 + (diffK() - 1) * 0.6) + dist / 150,
    reward: Math.round(qty * sc.price * (1 + dist / 400) / 10) * 10,
    status: 'open'
  };
  S.orders.push(o);
  addLog(L(`🧾 Nová objednávka #${o.id}: ${storeName(st)} – ${qty} pal. (${fmtMoney(o.reward)})`, `🧾 Новый заказ #${o.id}: ${storeName(st)} – ${qty} пал. (${fmtMoney(o.reward)})`, `🧾 New order #${o.id}: ${storeName(st)} – ${qty} pal. (${fmtMoney(o.reward)})`), 'order');
}

/* ---------- úlohy ---------- */
function addTask(t) {
  const T = TASK_TYPES[t.type];
  t.id = S.nextId++;
  t.created = S.time;
  if (!t.deadline) t.deadline = S.time + T.hours;
  S.tasks.push(t);
  return t;
}
function hasTask(type) { return S.tasks.some(t => t.type === type); }
function cooling(type) { return (S.cooldown[type] || -1) > S.time; }

function spawnTasks() {
  const sc = S.sc;
  if (!hasTask('supply') && !cooling('supply') && S.mats < sc.batch * 1.5) {
    const sup = pick(sc.suppliers);
    addTask({ type: 'supply', from: sup.city, to: sc.factory, qty: sc.batch * 2, supplier: sup });
  }
  if (!hasTask('produce') && !cooling('produce') && S.mats >= Math.ceil(sc.batch / 2) && S.prod + S.qc < FACTORY_CAP) {
    addTask({ type: 'produce', from: sc.factory, to: sc.factory });
  }
  if (!hasTask('qc') && !cooling('qc') && S.qc > 0 && (S.qc >= 4 || !hasTask('produce'))) {
    addTask({ type: 'qc', from: sc.factory, to: sc.factory });
  }
  if (!hasTask('load') && !hasTask('transfer') && !cooling('load') && S.loaded === 0 && S.prod >= Math.min(sc.truckCap, 4)) {
    addTask({ type: 'load', from: sc.factory, to: sc.factory });
  }
  if (!hasTask('transfer') && !cooling('transfer') && S.loaded > 0) {
    addTask({ type: 'transfer', from: sc.factory, to: sc.warehouse });
  }
  if (!hasTask('sort') && !cooling('sort') && S.stock > 0 && S.orders.some(o => o.status === 'open')) {
    addTask({ type: 'sort', from: sc.warehouse, to: sc.warehouse });
  }
  for (const o of S.orders) {
    if (o.status === 'ready' && !S.tasks.some(t => t.orderId === o.id)) {
      addTask({ type: 'deliver', from: sc.warehouse, to: o.store.city, orderId: o.id, deadline: o.deadline });
    }
  }
}

// texty úlohy (počítané z aktuálneho stavu)
function taskInfo(t) {
  const sc = S.sc;
  const A = CITIES[t.from].name, B = CITIES[t.to].name;
  switch (t.type) {
    case 'supply': return {
      title: L(`Dovoz surovín: ${A} → ${B}`, `Доставка сырья: ${A} → ${B}`, `Materials supply: ${A} → ${B}`),
      desc: `${t.qty} ${L('pal.', 'пал.', 'pal.')} – ${sc.material.name.toLowerCase()} (${t.supplier.label}) · ${Math.round(km(t.from, t.to))} km` };
    case 'produce': return {
      title: L(`Výroba na linke – ${B}`, `Производство на линии – ${B}`, `Production line – ${B}`),
      desc: L(`Spracovať ${Math.min(S.mats, sc.batch)} pal. surovín na ${sc.product.name.toLowerCase()}`, `Переработать ${Math.min(S.mats, sc.batch)} пал. сырья в продукт: ${sc.product.name.toLowerCase()}`, `Process ${Math.min(S.mats, sc.batch)} pal. of materials into ${sc.product.name.toLowerCase()}`) };
    case 'qc': return {
      title: L(`Kontrola kvality – ${B}`, `Контроль качества – ${B}`, `Quality control – ${B}`),
      desc: L(`Skontrolovať ${S.qc} ks výrobkov a vyradiť chybné`, `Проверить ${S.qc} шт. продукции и отбраковать брак`, `Inspect ${S.qc} products and reject the defective ones`) };
    case 'load': return {
      title: L(`Nakládka kamióna – ${B}`, `Погрузка грузовика – ${B}`, `Truck loading – ${B}`),
      desc: L(`Naložiť ${Math.min(S.prod, sc.truckCap)} pal. výrobkov na odvoz do skladu`, `Погрузить ${Math.min(S.prod, sc.truckCap)} пал. продукции для отправки на склад`, `Load ${Math.min(S.prod, sc.truckCap)} pal. of products for the warehouse`) };
    case 'transfer': return {
      title: L(`Preprava do skladu: ${A} → ${B}`, `Перевозка на склад: ${A} → ${B}`, `Transport to warehouse: ${A} → ${B}`),
      desc: `${S.loaded} ${L('pal. výrobkov', 'пал. продукции', 'pal. of products')} · ${Math.round(km(t.from, t.to))} km` };
    case 'sort': {
      const n = S.orders.filter(o => o.status === 'open').length;
      return {
        title: L(`Vychystávanie – sklad ${A}`, `Комплектация – склад ${A}`, `Order picking – ${A} warehouse`),
        desc: L(`Roztriediť tovar pre ${n} ${n === 1 ? 'objednávku' : n < 5 ? 'objednávky' : 'objednávok'} (na sklade ${S.stock} pal.)`,
          `Рассортировать товар для заказов: ${n} (на складе ${S.stock} пал.)`,
          `Sort goods for ${n} ${n === 1 ? 'order' : 'orders'} (${S.stock} pal. in stock)`) };
    }
    case 'deliver': {
      const o = S.orders.find(x => x.id === t.orderId);
      return { title: `Rozvoz: ${A} → ${B}`, desc: `${o ? o.qty : '?'} pal. pre ${o ? storeName(o.store) : '?'} · ${Math.round(km(t.from, t.to))} km · ${o ? fmtMoney(o.reward) : ''}` };
    }
  }
}

function expireTask(t) {
  const T = TASK_TYPES[t.type];
  S.tasks = S.tasks.filter(x => x !== t);
  S.stats.expired++;
  S.cooldown[t.type] = S.time + 0.4;
  if (t.type === 'deliver') {
    const o = S.orders.find(x => x.id === t.orderId);
    if (o) loseOrder(o, L('kuriér neprišiel včas', 'курьер не приехал вовремя', 'the courier did not arrive in time'));
    return;
  }
  S.cash -= T.penalty; S.stats.penalties += T.penalty;
  S.rep = clamp(S.rep - T.rep, 0, 100);
  addLog(L(`⌛ Úloha prepadla: ${taskInfo(t).title} (−${fmtMoney(T.penalty)}, reputácia −${T.rep}).`, `⌛ Задача просрочена: ${taskInfo(t).title} (−${fmtMoney(T.penalty)}, репутация −${T.rep}).`, `⌛ Task expired: ${taskInfo(t).title} (−${fmtMoney(T.penalty)}, reputation −${T.rep}).`), 'bad');
}

function loseOrder(o, why) {
  o.status = 'lost';
  S.stock += o.assigned; // vychystaný tovar sa vráti do skladu
  o.assigned = 0;
  S.stats.lost++;
  const r = o.jit ? 12 : 8;
  S.rep = clamp(S.rep - r, 0, 100);
  if (o.jit) { S.cash -= S.sc.jitPenalty; S.stats.penalties += S.sc.jitPenalty; }
  addLog(L(`❌ Objednávka #${o.id} (${storeName(o.store)}) prepadla – ${why}. Reputácia −${r}${o.jit ? `, pokuta ${fmtMoney(S.sc.jitPenalty)}` : ''}.`,
    `❌ Заказ #${o.id} (${storeName(o.store)}) сорван – ${why}. Репутация −${r}${o.jit ? `, штраф ${fmtMoney(S.sc.jitPenalty)}` : ''}.`,
    `❌ Order #${o.id} (${storeName(o.store)}) lost – ${why}. Reputation −${r}${o.jit ? `, fine ${fmtMoney(S.sc.jitPenalty)}` : ''}.`), 'bad');
}

/* ---------- plynutie času ---------- */
function tick(dtHours) {
  if (S.ended) return;
  S.time += dtHours;

  if (S.time >= S.nextOrderAt && S.time < S.sc.shiftHours - 1) {
    genOrder();
    S.nextOrderAt = S.time + rand(S.sc.orderEvery[0], S.sc.orderEvery[1]) / diffK();
  }
  for (const t of [...S.tasks]) {
    if (t !== S.active && S.time >= t.deadline) expireTask(t);
  }
  for (const o of S.orders) {
    if (o.status === 'open' && S.time >= o.deadline) loseOrder(o, L('tovar nebol včas vychystaný', 'товар не скомплектован вовремя', 'the goods were not picked in time'));
  }
  S.orders = S.orders.filter(o => ['open', 'ready', 'active'].includes(o.status));
  spawnTasks();

  if (S.time >= S.nextSample) { S.cashHist.push({ t: S.time, cash: S.cash }); S.nextSample = S.time + 0.1; }
  if (S.time >= S.sc.shiftHours && !S.active) endGame();
}

/* ---------- práca na úlohe ---------- */
// pripraví parametre mini-hry; vráti null, ak sa úloha nedá začať
function startTask(id) {
  const t = S.tasks.find(x => x.id === id);
  if (!t || S.active) return null;
  const sc = S.sc, T = TASK_TYPES[t.type];
  const base = { role: T.role, roleIcon: T.icon, title: taskInfo(t).title, diff: diffK() };
  let params;
  if (T.game === 'drive') {
    const o = t.orderId ? S.orders.find(x => x.id === t.orderId) : null;
    params = { ...base, vehicle: t.type === 'deliver' ? 'van' : 'truck', from: t.from, to: t.to, km: km(t.from, t.to),
      fragile: t.type === 'supply' ? 1 : sc.fragile,
      cargo: t.type === 'supply' ? `${t.qty} ${L('pal.', 'пал.', 'pal.')} – ${sc.material.name.toLowerCase()}` : `${t.type === 'deliver' ? o.qty : S.loaded} ${L('pal.', 'пал.', 'pal.')} – ${sc.product.name.toLowerCase()}`,
      fromLabel: t.type === 'supply' ? t.supplier.label : t.type === 'transfer' ? L('Továreň', 'Фабрика', 'Factory') + ' ' + CITIES[t.from].name : L('Sklad', 'Склад', 'Warehouse') + ' ' + CITIES[t.from].name,
      toLabel: t.type === 'deliver' ? storeName(o.store) : t.type === 'transfer' ? L('Sklad', 'Склад', 'Warehouse') + ' ' + CITIES[t.to].name : L('Továreň', 'Фабрика', 'Factory') + ' ' + CITIES[t.to].name };
    if (o) o.status = 'active';
  } else if (T.game === 'qte') {
    const count = Math.min(S.mats, sc.batch);
    if (count <= 0) return null;
    params = { ...base, count, speed: sc.qteSpeed, matEmoji: sc.material.emoji, prodEmoji: sc.product.emoji };
    t.count = count;
  } else if (T.game === 'qc') {
    const count = Math.min(S.qc, 14);
    if (count <= 0) return null;
    // časť kusov má chybu – 20 – 35 %, aspoň jeden
    const nBad = clamp(Math.round(count * rand(0.2, 0.35)), 1, count);
    const items = shuffle(Array.from({ length: count }, (_, i) => i < nBad ? pick(['crack', 'dent', 'label', 'stain']) : null));
    params = { ...base, count, items, speed: sc.qteSpeed, emoji: sc.product.emoji };
    t.count = count;
  } else if (T.game === 'load') {
    const count = Math.min(S.prod, sc.truckCap);
    if (count <= 0) return null;
    params = { ...base, count, tol: sc.loadTol, emoji: sc.product.emoji };
    t.count = count;
  } else if (T.game === 'sort') {
    // max. 3 objednávky, každá z iného mesta (aby sa žľaby nedali zameniť)
    const orders = [];
    S.orders.filter(o => o.status === 'open').sort((a, b) => a.deadline - b.deadline).forEach(o => {
      if (orders.length < 3 && !orders.some(x => x.store.city === o.store.city)) orders.push(o);
    });
    let left = S.stock;
    const packages = [];
    orders.forEach((o, i) => {
      const n = Math.min(left, o.qty - o.assigned);
      left -= n;
      for (let k = 0; k < n; k++) packages.push(i);
    });
    if (!packages.length) return null;
    params = { ...base, emoji: sc.product.emoji,
      dests: orders.map(o => ({ label: CITIES[o.store.city].name, sub: o.store.label || sc.storeType, orderId: o.id })),
      packages: shuffle(packages) };
    t.sortOrders = orders.map(o => o.id);
  }
  // názov roly sa číta vždy nanovo -> po zmene jazyka počas mini-hry sa preloží aj v HUD
  Object.defineProperty(params, 'role', { get: () => TASK_TYPES[t.type].role, enumerable: true });
  S.active = t;
  return params;
}

// spracuje výsledok mini-hry; vráti zhrnutie na zobrazenie
function finishTask(t, res) {
  const sc = S.sc, T = TASK_TYPES[t.type];
  S.active = null;
  const lines = [];
  let good = true;

  if (res.abandoned) {
    const o = t.orderId ? S.orders.find(x => x.id === t.orderId) : null;
    if (o) o.status = 'ready';
    addLog(L(`↩️ Úloha vrátená do zoznamu: ${taskInfo(t).title}.`, `↩️ Задача возвращена в список: ${taskInfo(t).title}.`, `↩️ Task returned to the list: ${taskInfo(t).title}.`), 'warn');
    return { title: L('Úloha vrátená', 'Задача возвращена', 'Task returned'), icon: '↩️',
      lines: [L('Úloha sa vrátila do zoznamu a jej čas beží ďalej.', 'Задача вернулась в список, её время продолжает идти.', 'The task went back to the list and its timer keeps running.')], good: false };
  }

  S.tasks = S.tasks.filter(x => x !== t);
  S.stats.done++;
  S.stats.byRole[t.type] = (S.stats.byRole[t.type] || 0) + 1; // podľa typu úlohy (text roly závisí od jazyka)

  const repair = res.damage ? Math.round(res.damage * 2) : 0;
  if (repair) { S.cash -= repair; S.stats.costs += repair; }

  if (t.type === 'supply') {
    const got = Math.round(t.qty * (1 - res.damage / 200));
    const cost = t.qty * sc.matCost;
    S.cash -= cost; S.stats.costs += cost;
    S.mats += got;
    lines.push(L(`📦 Do továrne doručené: <b>${got} / ${t.qty} pal.</b> surovín`, `📦 Доставлено на фабрику: <b>${got} / ${t.qty} пал.</b> сырья`, `📦 Delivered to the factory: <b>${got} / ${t.qty} pal.</b> of materials`),
      L(`💶 Nákup surovín: −${fmtMoney(cost)}`, `💶 Закупка сырья: −${fmtMoney(cost)}`, `💶 Materials purchase: −${fmtMoney(cost)}`));
    addLog(L(`🚛 Suroviny privezené do továrne: ${got} pal.`, `🚛 Сырьё доставлено на фабрику: ${got} пал.`, `🚛 Materials delivered to the factory: ${got} pal.`), 'good');
  } else if (t.type === 'produce') {
    S.mats -= t.count;
    S.qc += res.ok; // hotové kusy idú najprv na kontrolu kvality
    lines.push(L(`${sc.product.emoji} Vyrobené: <b>${res.ok} / ${t.count} pal.</b>`, `${sc.product.emoji} Произведено: <b>${res.ok} / ${t.count} пал.</b>`, `${sc.product.emoji} Produced: <b>${res.ok} / ${t.count} pal.</b>`),
      res.bad ? L(`🗑️ Chybné kusy: ${res.bad}`, `🗑️ Брак: ${res.bad}`, `🗑️ Defects: ${res.bad}`) : L('✨ Bez jedinej chyby!', '✨ Ни одной ошибки!', '✨ Not a single mistake!'));
    good = res.ok >= t.count * 0.6;
    addLog(L(`⚙️ Výroba dokončená: ${res.ok} pal. (${res.bad} chybných).`, `⚙️ Производство завершено: ${res.ok} пал. (брак: ${res.bad}).`, `⚙️ Production finished: ${res.ok} pal. (${res.bad} defective).`), 'good');
  } else if (t.type === 'qc') {
    S.qc = Math.max(0, S.qc - t.count);
    const passed = res.passGood + res.passBad;
    S.prod += passed;
    const fine = res.passBad * 30;
    if (fine) { S.cash -= fine; S.stats.penalties += fine; S.rep = clamp(S.rep - res.passBad * 2, 0, 100); }
    lines.push(L(`✅ Schválené a odoslané do expedície: <b>${passed} / ${t.count} ks</b>`, `✅ Одобрено и передано на отгрузку: <b>${passed} / ${t.count} шт.</b>`, `✅ Approved and sent to dispatch: <b>${passed} / ${t.count} pcs</b>`),
      L(`🗑️ Správne vyradený brak: ${res.rejBad}`, `🗑️ Верно отбраковано: ${res.rejBad}`, `🗑️ Defects caught: ${res.rejBad}`),
      res.rejGood ? L(`♻️ Zbytočne vyradené dobré kusy: ${res.rejGood}`, `♻️ Зря отбраковано годных: ${res.rejGood}`, `♻️ Good pieces rejected by mistake: ${res.rejGood}`) : '',
      res.passBad ? L(`⚠️ Prepustený brak – reklamácie: −${fmtMoney(fine)}, reputácia −${res.passBad * 2}`, `⚠️ Пропущен брак – рекламации: −${fmtMoney(fine)}, репутация −${res.passBad * 2}`, `⚠️ Defects let through – complaints: −${fmtMoney(fine)}, reputation −${res.passBad * 2}`) : L('✨ Žiadny brak sa nedostal k zákazníkom!', '✨ Ни один брак не дошёл до клиентов!', '✨ No defect reached the customers!'));
    good = res.passBad === 0 && res.rejGood <= 1;
    addLog(L(`🔍 Kontrola kvality: ${passed} ks schválených, ${res.rejBad + res.rejGood} vyradených.`, `🔍 Контроль качества: одобрено ${passed} шт., отбраковано ${res.rejBad + res.rejGood}.`, `🔍 Quality control: ${passed} pcs approved, ${res.rejBad + res.rejGood} rejected.`), res.passBad ? 'warn' : 'good');
  } else if (t.type === 'load') {
    S.prod -= t.count;
    S.loaded += res.ok;
    lines.push(L(`🚚 Naložené: <b>${res.ok} / ${t.count} pal.</b>`, `🚚 Погружено: <b>${res.ok} / ${t.count} пал.</b>`, `🚚 Loaded: <b>${res.ok} / ${t.count} pal.</b>`),
      res.perfect ? L(`🎯 Perfektné uloženie: ${res.perfect}×`, `🎯 Идеальная укладка: ${res.perfect}×`, `🎯 Perfect placement: ${res.perfect}×`) : '',
      res.lost ? L(`💥 Rozbité palety: ${res.lost}`, `💥 Разбитые паллеты: ${res.lost}`, `💥 Broken pallets: ${res.lost}`) : '');
    good = res.lost <= t.count * 0.3;
    addLog(L(`📦 Kamión naložený: ${res.ok} pal.`, `📦 Грузовик загружен: ${res.ok} пал.`, `📦 Truck loaded: ${res.ok} pal.`) + (res.lost ? L(` (${res.lost} rozbitých)`, ` (разбито: ${res.lost})`, ` (${res.lost} broken)`) : ''), 'good');
  } else if (t.type === 'transfer') {
    const lost = Math.round(S.loaded * res.damage / 200);
    S.stock += S.loaded - lost;
    lines.push(L(`🏬 Do skladu doručené: <b>${S.loaded - lost} / ${S.loaded} pal.</b>`, `🏬 Доставлено на склад: <b>${S.loaded - lost} / ${S.loaded} пал.</b>`, `🏬 Delivered to the warehouse: <b>${S.loaded - lost} / ${S.loaded} pal.</b>`));
    if (lost) lines.push(L(`💥 Poškodené pri preprave: ${lost} pal.`, `💥 Повреждено в пути: ${lost} пал.`, `💥 Damaged in transit: ${lost} pal.`));
    addLog(L(`🚚 Do skladu ${CITIES[t.to].name} privezené ${S.loaded - lost} pal.`, `🚚 На склад ${CITIES[t.to].name} привезено ${S.loaded - lost} пал.`, `🚚 ${S.loaded - lost} pal. brought to the ${CITIES[t.to].name} warehouse`), 'good');
    S.loaded = 0;
  } else if (t.type === 'sort') {
    let total = 0;
    res.assigned.forEach((n, i) => {
      const o = S.orders.find(x => x.id === t.sortOrders[i]);
      if (!o || !n) return;
      o.assigned += n; S.stock -= n; total += n;
      if (o.assigned >= o.qty && o.status === 'open') {
        o.status = 'ready';
        lines.push(L(`✅ Objednávka #${o.id} (${CITIES[o.store.city].name}) je pripravená na rozvoz`, `✅ Заказ #${o.id} (${CITIES[o.store.city].name}) готов к доставке`, `✅ Order #${o.id} (${CITIES[o.store.city].name}) is ready for delivery`));
      }
    });
    lines.unshift(L(`🏷️ Správne roztriedené: <b>${total} balíkov</b>`, `🏷️ Правильно рассортировано: <b>${total} посылок</b>`, `🏷️ Sorted correctly: <b>${total} parcels</b>`));
    if (res.wrong) lines.push(L(`↩️ Chybne roztriedené (vrátené do skladu): ${res.wrong}`, `↩️ Ошибки сортировки (возвращено на склад): ${res.wrong}`, `↩️ Sorted wrong (returned to stock): ${res.wrong}`));
    good = res.wrong <= 1;
    addLog(L(`🏷️ Vychystaných ${total} pal.`, `🏷️ Скомплектовано ${total} пал.`, `🏷️ ${total} pal. picked`), 'good');
  } else if (t.type === 'deliver') {
    const o = S.orders.find(x => x.id === t.orderId);
    const late = S.time > o.deadline;
    let pay = Math.round(o.reward * (1 - res.damage / 200) * (late ? 0.5 : 1));
    S.cash += pay; S.stats.revenue += pay;
    o.status = 'done';
    if (late) {
      S.stats.late++;
      S.rep = clamp(S.rep - 4, 0, 100);
      lines.push(L(`⚠️ Doručené <b>neskoro</b> – zákazník zaplatil len polovicu: +${fmtMoney(pay)}`, `⚠️ Доставлено <b>с опозданием</b> – клиент заплатил только половину: +${fmtMoney(pay)}`, `⚠️ Delivered <b>late</b> – the customer paid only half: +${fmtMoney(pay)}`));
      if (o.jit) {
        S.cash -= sc.jitPenalty; S.stats.penalties += sc.jitPenalty;
        lines.push(L(`🏭 Zastavená linka automobilky: −${fmtMoney(sc.jitPenalty)}`, `🏭 Остановлен конвейер автозавода: −${fmtMoney(sc.jitPenalty)}`, `🏭 Car plant line stopped: −${fmtMoney(sc.jitPenalty)}`));
      }
      good = false;
    } else {
      S.stats.onTime++;
      S.rep = clamp(S.rep + 3, 0, 100);
      lines.push(L(`✅ Doručené včas: <b>+${fmtMoney(pay)}</b>`, `✅ Доставлено вовремя: <b>+${fmtMoney(pay)}</b>`, `✅ Delivered on time: <b>+${fmtMoney(pay)}</b>`), L('⭐ Reputácia +3', '⭐ Репутация +3', '⭐ Reputation +3'));
    }
    if (res.damage > 1) lines.push(L(`📦 Poškodenie tovaru znížilo platbu o ${Math.round(res.damage / 2)} %`, `📦 Повреждение груза снизило оплату на ${Math.round(res.damage / 2)} %`, `📦 Cargo damage reduced the payment by ${Math.round(res.damage / 2)} %`));
    addLog(L(`🚐 Doručené: ${storeName(o.store)} (+${fmtMoney(pay)})${late ? ' – neskoro' : ''}.`, `🚐 Доставлено: ${storeName(o.store)} (+${fmtMoney(pay)})${late ? ' – с опозданием' : ''}.`, `🚐 Delivered: ${storeName(o.store)} (+${fmtMoney(pay)})${late ? ' – late' : ''}.`), late ? 'warn' : 'good');
  }

  if (res.damage !== undefined) {
    lines.push(L(`⏱ Čas jazdy: ${fmtSec(res.time)} · stav nákladu ${Math.round(100 - res.damage)} %`, `⏱ Время в пути: ${fmtSec(res.time)} · состояние груза ${Math.round(100 - res.damage)} %`, `⏱ Driving time: ${fmtSec(res.time)} · cargo condition ${Math.round(100 - res.damage)} %`));
    if (repair) lines.push(L(`🔧 Oprava vozidla: −${fmtMoney(repair)}`, `🔧 Ремонт машины: −${fmtMoney(repair)}`, `🔧 Vehicle repair: −${fmtMoney(repair)}`));
    if (res.damage > 25) good = false;
  }
  return { title: good ? L('Úloha splnená!', 'Задача выполнена!', 'Task complete!') : L('Úloha dokončená', 'Задача завершена', 'Task finished'), icon: good ? '✅' : '⚠️', lines: lines.filter(Boolean), good };
}

/* ---------- koniec hry a hodnotenie ---------- */
function computeResult() {
  const st = S.stats;
  const p = profit();
  const total = st.onTime + st.late + st.lost;
  const onTimePct = total ? st.onTime / total : 0;
  const points = clamp(p / S.sc.target, 0, 1.5) / 1.5 * 60 + S.rep / 100 * 20 + onTimePct * 20;
  const grade = points >= 90 ? 'A' : points >= 80 ? 'B' : points >= 70 ? 'C' : points >= 60 ? 'D' : points >= 50 ? 'E' : 'FX';
  const met = p >= S.sc.target && S.rep >= 50;
  let stars = 0;
  if (met) { stars = 1; if (onTimePct >= 0.75) stars++; if (p >= 1.4 * S.sc.target && onTimePct >= 0.9) stars++; }
  return { profit: p, onTimePct, points: Math.round(points), grade, met, stars, rep: Math.round(S.rep) };
}
function endGame() {
  if (S.ended) return;
  S.ended = true;
  S.result = computeResult();
  saveBest(S.sc.id, S.result);
  if (typeof recordHistory === 'function') recordHistory(S.result);
  if (typeof dropAutosave === 'function') dropAutosave(S.runId);
  if (typeof onGameEnd === 'function') onGameEnd(S.result);
}

function loadBest() {
  try { return JSON.parse(localStorage.getItem('logi_best_v2') || '{}'); } catch (e) { return {}; }
}
function saveBest(id, r) {
  try {
    const all = loadBest();
    if (!all[id] || r.points > all[id].points) {
      all[id] = { points: r.points, grade: r.grade, stars: r.stars, profit: Math.round(r.profit) };
      localStorage.setItem('logi_best_v2', JSON.stringify(all));
    }
  } catch (e) { /* localStorage nemusí byť dostupný */ }
}

/* ---------- denník a formátovanie ---------- */
function addLog(msg, type = 'info') {
  if (typeof onGameLog === 'function') onGameLog(msg, type);
}
function fmtMoney(n) { return Math.round(n).toLocaleString('sk-SK') + ' €'; }
function clock(t) {
  const m = Math.floor((SHIFT_START + t) * 60);
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
function fmtH(h) { // dĺžka v herných hodinách
  if (h < 0) h = 0;
  const m = Math.round(h * 60);
  const mn = L('min', 'мин', 'min'), hr = L('h', 'ч', 'h');
  if (m < 60) return m + ' ' + mn;
  return Math.floor(m / 60) + ' ' + hr + (m % 60 ? ' ' + (m % 60) + ' ' + mn : '');
}
function fmtSec(s) { return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); }
