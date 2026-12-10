'use strict';
/* =========================================================
   Logistické impérium – herné dáta (mapa, roly, scenáre)
   ========================================================= */

/* ---------- jazyky (sk / ru / en) ---------- */
let LANG = 'sk';
// L('slovensky', 'по-русски', 'in English') -> text v aktuálnom jazyku
const L = (sk, ru, en) => (LANG === 'ru' ? ru : LANG === 'en' ? en : sk);
// v dátach: vlastnosť s hodnotou [sk, ru, en] (3 reťazce) sa zmení na getter, ktorý vráti text v aktuálnom jazyku
function i18nify(obj) {
  if (Array.isArray(obj)) { obj.forEach(i18nify); return obj; }
  if (!obj || typeof obj !== 'object') return obj;
  for (const k of Object.keys(obj)) {
    const v = obj[k];
    if (Array.isArray(v) && v.length === 3 && v.every(x => typeof x === 'string')) {
      Object.defineProperty(obj, k, { get: () => L(v[0], v[1], v[2]), enumerable: true, configurable: true });
    } else if (v && typeof v === 'object') i18nify(v);
  }
  return obj;
}

let HOUR_SEC = 27;         // 1 herná hodina = 27 s reálneho času na mape (mení sa v nastaveniach)
const SLOW = 0.25;          // počas práce na úlohe plynie čas ostatných úloh 4× pomalšie
const KM_PER_UNIT = 0.68;   // prepočet jednotiek mapy na cestné km
const FACTORY_CAP = 30;     // max. hotových výrobkov v továrni
const MAX_ORDERS = 5;       // max. otvorených objednávok naraz
const SHIFT_START = 6;      // zmena začína o 6:00

// Schematické súradnice miest (viewBox 1000 × 480)
const CITIES = {
  BA: { name: 'Bratislava', x: 98, y: 355 },
  TT: { name: 'Trnava', x: 171, y: 307 },
  NR: { name: 'Nitra', x: 250, y: 322 },
  TN: { name: 'Trenčín', x: 242, y: 199 },
  ZA: { name: 'Žilina', x: 351, y: 130 },
  MT: { name: 'Martin', x: 385, y: 168 },
  BB: { name: 'Banská Bystrica', x: 415, y: 231 },
  ZV: { name: 'Zvolen', x: 405, y: 275 },
  PP: { name: 'Poprad', x: 593, y: 164 },
  PO: { name: 'Prešov', x: 739, y: 176 },
  KE: { name: 'Košice', x: 742, y: 235 },
  KN: { name: 'Komárno', x: 262, y: 425 },
  NZ: { name: 'Nové Zámky', x: 268, y: 380 },
  MI: { name: 'Michalovce', x: 845, y: 229 },
  LC: { name: 'Lučenec', x: 495, y: 317 },
  PN: { name: 'Piešťany', x: 205, y: 256 },
  SE: { name: 'Sereď', x: 188, y: 345 },
  RK: { name: 'Ružomberok', x: 445, y: 155 },
  BR: { name: 'Brezno', x: 495, y: 222 }
};

// Zjednodušený obrys Slovenska
const SK_OUTLINE = [[58, 292], [81, 387], [120, 387], [190, 439], [360, 429], [368, 376], [484, 345], [593, 330], [671, 271], [779, 282], [880, 303], [944, 187], [919, 155], [795, 82], [686, 113], [609, 92], [516, 134], [469, 50], [368, 71], [298, 113], [252, 166], [174, 218], [112, 208], [73, 256]];

// Prevod zemepisných súradníc (dĺžka, šírka) na súradnice schematickej mapy
const geo = (lon, lat) => [Math.round(98 + 155.2 * (lon - 17.11)), Math.round(355 - 210.5 * (lat - 48.15))];

// Hlavné rieky (Dunaj, Váh, Hron) – len dekorácia mapy
const RIVERS = [
  [[16.95, 48.12], [17.1, 48.14], [17.4, 48.0], [17.75, 47.84], [18.13, 47.76], [18.45, 47.76], [18.72, 47.8], [19.0, 47.82]],
  [[19.75, 49.08], [19.3, 49.08], [19.0, 49.12], [18.74, 49.22], [18.4, 49.08], [18.04, 48.9], [17.83, 48.59], [17.73, 48.29], [17.9, 48.0], [18.13, 47.76]],
  [[19.64, 48.8], [19.15, 48.74], [19.12, 48.58], [18.85, 48.59], [18.6, 48.2], [18.72, 47.8]]
].map(line => line.map(([lon, lat]) => geo(lon, lat)));

// Zjednodušené hranice 8 samosprávnych krajov (vnútorné hranice, orezané obrysom SR)
const KRAJ_BORDERS = [
  // Bratislavský | Trnavský
  [[16.75, 48.68], [17.05, 48.58], [17.25, 48.5], [17.35, 48.4], [17.45, 48.3], [17.55, 48.18], [17.45, 48.05], [17.35, 47.95], [17.3, 47.78]],
  // Trnavský | Nitriansky
  [[17.6, 47.65], [17.75, 47.95], [17.85, 48.1], [17.85, 48.25], [17.92, 48.42], [18.0, 48.62]],
  // Trnavský | Trenčiansky
  [[17.2, 49.0], [17.45, 48.82], [17.65, 48.74], [17.85, 48.7], [18.0, 48.62]],
  // Nitriansky | Trenčiansky
  [[18.0, 48.62], [18.2, 48.64], [18.4, 48.57], [18.58, 48.58]],
  // Nitriansky | Banskobystrický
  [[18.58, 48.58], [18.65, 48.45], [18.85, 48.38], [19.0, 48.25], [19.02, 47.9]],
  // Trenčiansky | Žilinský
  [[18.35, 49.45], [18.5, 49.22], [18.58, 49.08], [18.72, 48.95], [18.8, 48.83]],
  // Trenčiansky | Banskobystrický
  [[18.8, 48.83], [18.75, 48.68], [18.6, 48.62], [18.58, 48.58]],
  // Žilinský | Banskobystrický
  [[18.8, 48.83], [19.0, 48.88], [19.3, 48.92], [19.6, 48.94], [20.0, 48.95]],
  // Žilinský | Prešovský
  [[20.0, 48.95], [20.06, 49.08], [20.0, 49.2], [19.95, 49.45]],
  // Banskobystrický | Prešovský
  [[20.0, 48.95], [20.18, 48.92], [20.32, 48.88]],
  // Prešovský | Košický
  [[20.32, 48.88], [20.5, 48.98], [20.8, 48.98], [21.0, 48.9], [21.2, 48.88], [21.4, 48.84], [21.6, 48.8], [21.85, 48.82], [22.1, 48.85], [22.3, 48.9], [22.7, 48.95]],
  // Banskobystrický | Košický
  [[20.32, 48.88], [20.3, 48.75], [20.25, 48.6], [20.4, 48.45], [20.5, 48.2]]
].map(line => line.map(([lon, lat]) => geo(lon, lat)));

/* Typy úloh = roly zamestnancov.
   hours = koľko herných hodín má úloha, kým prepadne; penalty/rep = trest za prepadnutie */
const TASK_TYPES = i18nify({
  supply:   { role: ['Vodič kamiónu', 'Водитель грузовика', 'Truck driver'], icon: '🚛', game: 'drive', hours: 3,   penalty: 100, rep: 3, color: '#d79a00' },
  produce:  { role: ['Operátor výroby', 'Оператор производства', 'Production operator'], icon: '⚙️', game: 'qte', hours: 2.5, penalty: 100, rep: 2, color: '#6d50c9' },
  qc:       { role: ['Kontrolór kvality', 'Контролёр ОТК', 'Quality inspector'], icon: '🔍', game: 'qc', hours: 2.5, penalty: 60, rep: 2, color: '#6d50c9' },
  load:     { role: ['Skladník – nakládka', 'Кладовщик – погрузка', 'Warehouse worker – loading'], icon: '📦', game: 'load', hours: 2.5, penalty: 80, rep: 2, color: '#6d50c9' },
  transfer: { role: ['Vodič kamiónu', 'Водитель грузовика', 'Truck driver'], icon: '🚚', game: 'drive', hours: 3,   penalty: 120, rep: 3, color: '#1f6fb8' },
  sort:     { role: ['Skladník – vychystávanie', 'Кладовщик – комплектация', 'Warehouse worker – picking'], icon: '🏷️', game: 'sort', hours: 2.5, penalty: 80, rep: 2, color: '#1f6fb8' },
  deliver:  { role: ['Kuriér', 'Курьер', 'Courier'], icon: '🚐', game: 'drive', hours: null, penalty: 0, rep: 8, color: '#1a9a66' }
});

const SCENARIOS = i18nify([
  {
    id: 'bakery',
    name: ['Pekáreň Zlatý klas', 'Пекарня «Золотой колос»', 'Golden Ear Bakery'],
    icon: '🥖',
    difficulty: ['Ľahká', 'Лёгкая', 'Easy'],
    tutorial: true,
    tag: ['🎓 Obsahuje návod', '🎓 С обучением', '🎓 Includes a tutorial'],
    story: ['Nastupuješ do pekárne v Nitre. Firma je malá, takže robíš všetko sám: privezieš múku z mlyna, upečieš chlieb, naložíš ho, odvezieš do skladu v Trnave, vychystáš objednávky a rozvezieš ich do supermarketov. Úloh pribúda – vyber si vždy tú najdôležitejšiu.',
      'Ты начинаешь работать в пекарне в Нитре. Фирма маленькая, поэтому всё делаешь сам: привозишь муку с мельницы, печёшь хлеб, грузишь его, везёшь на склад в Трнаве, комплектуешь заказы и развозишь их по супермаркетам. Задач становится всё больше – всегда выбирай самую важную.',
      'You start working at a bakery in Nitra. The company is small, so you do everything yourself: bring flour from the mill, bake bread, load it, drive it to the warehouse in Trnava, pick the orders and deliver them to supermarkets. Tasks keep piling up – always pick the most important one.'],
    product: { name: ['Chlieb', 'Хлеб', 'Bread'], emoji: '🍞' },
    material: { name: ['Múka a cukor', 'Мука и сахар', 'Flour and sugar'], emoji: '🌾' },
    suppliers: [{ city: 'KN', label: ['Mlyn Komárno', 'Мельница Комарно', 'Komárno Mill'] }, { city: 'SE', label: ['Cukrovar Sereď', 'Сахарный завод Середь', 'Sereď Sugar Factory'] }],
    factory: 'NR',
    warehouse: 'TT',
    storeType: ['Supermarket', 'Супермаркет', 'Supermarket'],
    stores: [{ city: 'BA' }, { city: 'PN' }, { city: 'TN' }, { city: 'ZA' }, { city: 'ZV' }],
    price: 200, matCost: 12, batch: 10, truckCap: 8,
    orderQty: [3, 5], orderDeadline: [4, 6], orderEvery: [0.9, 1.5],
    qteSpeed: 0.85, loadTol: 1.1, fragile: 1,
    startCash: 1500, startStock: 6, shiftHours: 8, target: 1500
  },
  {
    id: 'furniture',
    name: ['Drevodom Zvolen', 'Древодом Зволен', 'Drevodom Zvolen'],
    icon: '🪑',
    difficulty: ['Stredná', 'Средняя', 'Medium'],
    tag: ['📦 Objemný tovar – ťažšia nakládka', '📦 Объёмный груз – сложнее погрузка', '📦 Bulky goods – harder loading'],
    story: ['Vo Zvolene vyrábaš nábytok z dreva z okolitých píl. Nábytok je objemný – do kamióna sa zmestí menej paliet a pri nakládke musíš byť presnejší. Zákazníci sú po celom Slovensku, od Bratislavy až po Michalovce, takže ťa čakajú dlhé jazdy.',
      'В Зволене ты делаешь мебель из дерева с окрестных лесопилок. Мебель объёмная – в грузовик помещается меньше паллет, а при погрузке нужна большая точность. Клиенты по всей Словакии, от Братиславы до Михаловце, так что впереди долгие поездки.',
      'In Zvolen you make furniture from the wood of nearby sawmills. Furniture is bulky – fewer pallets fit in the truck and loading needs more precision. Customers are all over Slovakia, from Bratislava to Michalovce, so long drives await.'],
    product: { name: ['Nábytok', 'Мебель', 'Furniture'], emoji: '🪑' },
    material: { name: ['Drevo', 'Древесина', 'Wood'], emoji: '🪵' },
    suppliers: [{ city: 'BR', label: ['Píla Brezno', 'Лесопилка Брезно', 'Brezno Sawmill'] }, { city: 'PP', label: ['Píla Poprad', 'Лесопилка Попрад', 'Poprad Sawmill'] }],
    factory: 'ZV',
    warehouse: 'BB',
    storeType: ['Predajňa nábytku', 'Мебельный магазин', 'Furniture store'],
    stores: [{ city: 'BA' }, { city: 'TT' }, { city: 'NR' }, { city: 'ZA' }, { city: 'KE' }, { city: 'MI' }],
    price: 300, matCost: 20, batch: 8, truckCap: 6,
    orderQty: [2, 4], orderDeadline: [5, 7], orderEvery: [1.1, 1.7],
    qteSpeed: 1, loadTol: 0.7, fragile: 1,
    startCash: 1500, startStock: 4, shiftHours: 8, target: 2000
  },
  {
    id: 'electronics',
    name: ['TechLink Trenčín', 'TechLink Тренчин', 'TechLink Trenčín'],
    icon: '📱',
    difficulty: ['Stredná', 'Средняя', 'Medium'],
    tag: ['⚠️ Krehký tovar – nárazy 2× škodia', '⚠️ Хрупкий груз – удары вредят 2×', '⚠️ Fragile goods – crashes do 2× damage'],
    story: ['V Trenčíne montuješ smartfóny. Komponenty prilietajú na letisko v Bratislave, obaly vozíš z papierne v Ružomberku. Smartfóny sú drahé, ale krehké – každý náraz pri jazde poškodí náklad dvakrát viac. Jazdi opatrne!',
      'В Тренчине ты собираешь смартфоны. Комплектующие прилетают в аэропорт Братиславы, упаковку возишь с бумажной фабрики в Ружомбероке. Смартфоны дорогие, но хрупкие – каждый удар в пути повреждает груз вдвое сильнее. Езди аккуратно!',
      'In Trenčín you assemble smartphones. Components arrive at Bratislava airport, packaging comes from the paper mill in Ružomberok. Smartphones are expensive but fragile – every crash damages the cargo twice as much. Drive carefully!'],
    product: { name: ['Smartfóny', 'Смартфоны', 'Smartphones'], emoji: '📱' },
    material: { name: ['Komponenty a obaly', 'Комплектующие и упаковка', 'Components and packaging'], emoji: '🔌' },
    suppliers: [{ city: 'BA', label: ['Letisko Bratislava – cargo', 'Аэропорт Братислава – карго', 'Bratislava Airport – cargo'] }, { city: 'RK', label: ['Papiereň Ružomberok', 'Бумажная фабрика Ружомберок', 'Ružomberok Paper Mill'] }],
    factory: 'TN',
    warehouse: 'BB',
    storeType: ['Predajňa elektroniky', 'Магазин электроники', 'Electronics store'],
    stores: [{ city: 'NR' }, { city: 'ZA' }, { city: 'PP' }, { city: 'KE' }, { city: 'PO' }, { city: 'LC' }],
    price: 450, matCost: 25, batch: 10, truckCap: 8,
    orderQty: [2, 4], orderDeadline: [4, 6], orderEvery: [1.0, 1.6],
    qteSpeed: 1.1, loadTol: 1, fragile: 2,
    startCash: 2500, startStock: 5, shiftHours: 8, target: 2500
  },
  {
    id: 'carparts',
    name: ['AutoDiely Martin', 'АвтоДетали Мартин', 'AutoParts Martin'],
    icon: '🚗',
    difficulty: ['Ťažká', 'Сложная', 'Hard'],
    tag: ['⏱ Just-in-Time – prísne termíny', '⏱ Just-in-Time – жёсткие сроки', '⏱ Just-in-Time – strict deadlines'],
    story: ['Tvoja fabrika v Martine vyrába diely pre automobilky. Automobilky pracujú systémom Just-in-Time – nemajú zásoby, takže diely musia prísť presne načas. Každé meškanie zastaví ich linku a stojí ťa pokutu 300 €. Výrobná linka je navyše rýchlejšia.',
      'Твоя фабрика в Мартине делает детали для автозаводов. Автозаводы работают по системе Just-in-Time – у них нет запасов, поэтому детали должны прийти точно в срок. Каждое опоздание останавливает их конвейер и стоит тебе штрафа 300 €. К тому же линия производства здесь быстрее.',
      'Your factory in Martin makes parts for car plants. Car plants work Just-in-Time – they keep no stock, so parts must arrive exactly on time. Every delay stops their line and costs you a 300 € fine. The production line is also faster.'],
    product: { name: ['Autodiely', 'Автодетали', 'Car parts'], emoji: '⚙️' },
    material: { name: ['Oceľ a plast', 'Сталь и пластик', 'Steel and plastic'], emoji: '🔩' },
    suppliers: [{ city: 'KE', label: ['Oceliareň Košice', 'Сталелитейный завод Кошице', 'Košice Steelworks'] }, { city: 'ZA', label: ['Plasty Žilina', 'Пластмассы Жилина', 'Žilina Plastics'] }],
    factory: 'MT',
    warehouse: 'TN',
    storeType: ['Autoservis', 'Автосервис', 'Car service'],
    stores: [
      { city: 'TT', label: ['Automobilka', 'Автозавод', 'Car plant'], jit: true },
      { city: 'NR', label: ['Automobilka', 'Автозавод', 'Car plant'], jit: true },
      { city: 'BA', label: ['Automobilka', 'Автозавод', 'Car plant'], jit: true },
      { city: 'PN' },
      { city: 'BB' }
    ],
    price: 260, matCost: 15, batch: 12, truckCap: 10,
    orderQty: [2, 4], orderDeadline: [4, 6], jitDeadline: [2.5, 3.5], orderEvery: [0.8, 1.3],
    jitPenalty: 300,
    qteSpeed: 1.3, loadTol: 1, fragile: 1,
    startCash: 1500, startStock: 6, shiftHours: 8, target: 2000
  }
]);
