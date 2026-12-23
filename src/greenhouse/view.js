// Раздел «Greenhouse» для сайта: всё, что нужно странице, одним ответом, и разбор запросов сетки.
import { greenhouseData, plantingList } from './data.js';
import { checkGrid, planGrid, prune, spots, SIZE } from './grid.js';
import { profitRows, layoutProfit, uniqueCrops, growthCycleHours, VINE, VINE_CHANCE, START } from './profit.js';
import { attrLevel } from '../guides/hunting-data.js';
import { generalFarmingFortune } from '../market/crop-fortune.js';

const CELLS = SIZE * SIZE;
// Клетки, открытые у нового Greenhouse, — факт справочника (catalog/data/greenhouse-facts.json)
export const START_CELLS = START.length;
const startOpen = () => [...START];
const int = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));

/** Числа игрока для расчётов: улучшения Greenhouse, Farming Fortune, мутации в Sacks */
export function greenhousePersonal(member, data) {
  const guest = !member || member.guest || !member.garden;
  const up = member?.garden?.upgrades || {};
  let ff = null;
  if (!guest && member.inv && !member.inv.apiDisabled) { try { const t = generalFarmingFortune(member)?.total; if (Number.isFinite(t) && t > 0) ff = Math.round(t); } catch { ff = null; } }
  const sacks = member?.inv?.sacks || {};
  const inSacks = {};
  if (data) for (const m of data.mutations) if (Number(sacks[m.id]) > 0) inSacks[m.id] = Number(sacks[m.id]);
  // из игры: изученные мутации и открытые клетки (null — Hypixel их не отдал)
  const ids = list => (Array.isArray(list) ? list.map(x => String(x).toUpperCase()).filter(id => !data || data.byId[id]) : null);
  const slots = member?.garden?.greenhouseSlots;
  const open = Array.isArray(slots) ? [...new Set([...START, ...slots.filter(c => [c?.x, c?.z].every(v => Number.isInteger(v) && v >= 0 && v < SIZE)).map(c => c.z * SIZE + c.x)])].sort((a, b) => a - b) : null;
  // атрибуты Unique Bonus (Flora Shard) и Greenhouse Speed (Timestalk Clone Shard), оба Legendary; ключи в attributes.stacks
  // по образцу magic_find — не проверены на сыром ответе Hypixel
  const attr = key => { const n = (member?.extras?.attributes || []).find(a => a.id === key)?.n || 0; return n ? attrLevel(n, 'LEGENDARY').level : 0; };
  return { guest, speed: int(up.GROWTH_SPEED ?? up.growth_speed, 9), yieldLvl: int(up.YIELD ?? up.yield, 10), flora: attr('unique_bonus'), attr: attr('greenhouse_speed'), ff, inSacks, analyzed: ids(member?.garden?.analyzedMutations), discovered: ids(member?.garden?.discoveredMutations), open };
}

/**
 * Данные страницы.
 * @param {{ catalog: object, member?: object, state?: object, price: (id: string) => number }} o
 *   state — отметки игрока из state.js; price — цена продажи предмета
 */
export function greenhousePage({ catalog, member = null, state = null, price = () => 0 }) {
  const data = greenhouseData(catalog);
  if (!data) return null;
  const personal = greenhousePersonal(member, data);
  const prices = {};
  for (const id of [...data.mutations.map(m => m.id), ...data.plants.map(p => p.id), VINE]) { const v = Math.max(0, Number(price(id)) || 0); if (v) prices[id] = Math.round(v * 10) / 10; }
  // изученной считаем и ту мутацию, что уже лежит в Sacks: её точно выращивали
  // изученные: из игры (Crop Analyzer), плюс отметки руками и то, что лежит в Sacks
  const known = [...new Set([...(personal.analyzed || []), ...(state?.known || []), ...Object.keys(personal.inSacks)])].filter(id => data.byId[id]);
  return {
    size: SIZE, startCells: START_CELLS, mutations: data.mutations, plants: data.plants,
    personal: { ...personal, cycleHours: growthCycleHours({ speed: personal.speed }) },
    // открытые клетки игра отдаёт сама: тогда они важнее сохранённых отметок
    state: { known, marked: !!state?.known, open: personal.open || state?.open || startOpen(), openSaved: !!state?.open, cells: state?.cells || {} },
    fromGame: { known: !!personal.analyzed, open: !!personal.open },
    vine: { id: VINE, chance: VINE_CHANCE, price: prices[VINE] || 0 },
    prices,
  };
}

/** «Что посадить»: порядок выращивания и семена до цели */
export function greenhouseList({ catalog, target, have = [] }) {
  const data = greenhouseData(catalog);
  if (!data?.byId[target]) return null;
  return plantingList(data, target, new Set(have));
}

/** Таблица прибыли под числа игрока */
export function greenhouseProfit({ catalog, price, cost, ff, speed, yieldLvl, unique }) {
  const data = greenhouseData(catalog);
  if (!data) return null;
  const o = { price, cost, ff: int(ff, 5000), speed: int(speed, 9), yieldLvl: int(yieldLvl, 10), unique: int(unique, 10) };
  return { ...o, price: undefined, cost: undefined, cycleHours: growthCycleHours(o), rows: profitRows(data, o) };
}

/**
 * Прибыль настоящей посадки: клетки игрока (или подобранные), его числа и живые цены.
 * @param {{ catalog, cells, open?, price, cost?, perDay?, ff?, mf?, speed?, yieldLvl?, flora?, attr?, cropGrowth?, evergreen?, cropFortune? }} o
 */
export function greenhouseLayoutProfit({ catalog, cells, open, ...o }) {
  const data = greenhouseData(catalog);
  if (!data) return null;
  const nums = { ff: int(o.ff, 5000), speed: int(o.speed, 9), yieldLvl: int(o.yieldLvl, 10), flora: int(o.flora, 10), attr: int(o.attr, 10), cropGrowth: int(o.cropGrowth, 1000), evergreen: int(o.evergreen, 100), ...(o.mf != null ? { mf: int(o.mf, 5000) } : {}) };
  return layoutProfit(data, readCells(data, cells), { ...nums, price: o.price, cost: o.cost, perDay: o.perDay, cropFortune: o.cropFortune, open: readOpen(open) });
}

// Клетки из запроса: { '12': 'WHEAT' } или массив из 100 значений → массив; чужие id отбрасываются
function readCells(data, raw) {
  const ok = new Set([...data.mutations.map(m => m.id), ...data.plants.map(p => p.id)]);
  const cells = new Array(CELLS).fill(null);
  const put = (i, v) => { if (Number.isInteger(i) && i >= 0 && i < CELLS && ok.has(v)) cells[i] = v; };
  if (Array.isArray(raw)) raw.slice(0, CELLS).forEach((v, i) => put(i, v));
  else if (raw && typeof raw === 'object') for (const [k, v] of Object.entries(raw).slice(0, CELLS)) put(Number(k), v);
  return cells;
}
export function readOpen(raw) {
  if (!Array.isArray(raw)) return null;
  const open = new Uint8Array(CELLS);
  for (const v of raw.slice(0, CELLS)) { const i = Number(v); if (Number.isInteger(i) && i >= 0 && i < CELLS) open[i] = 1; }
  return open;
}
export const asMap = cells => { const o = {}; cells.forEach((v, i) => { if (v) o[i] = v; }); return o; };
const uniqueOf = cells => Math.min(10, uniqueCrops(cells)); // Unique Crops: виды обычных культур (вики), мутации не в счёт

/** Проверка расстановки: где что может вырасти, чего не хватает цели, сколько разных растений */
export function greenhouseCheck({ catalog, cells, open, target }) {
  const data = greenhouseData(catalog);
  if (!data) return null;
  const c = readCells(data, cells);
  const r = checkGrid(c, data.byId, { open: readOpen(open), target: data.byId[target] ? target : null });
  return { ...r, unique: uniqueOf(c), used: c.filter(Boolean).length };
}

// Сколько клеток не хватает открыть, чтобы мутация поместилась хотя бы раз: её место и нужное число клеток вокруг
export function cellsShort(m, open) {
  if (!open) return 0;
  const s = m.size || 1, need = m.inputs.reduce((a, q) => a + q.cells, 0);
  let best = Infinity;
  for (let y = 0; y + s <= SIZE; y++) for (let x = 0; x + s <= SIZE; x++) {
    let closed = 0, around = 0, ringOpen = 0;
    for (let yy = y - 1; yy <= y + s; yy++) for (let xx = x - 1; xx <= x + s; xx++) {
      if (yy < 0 || xx < 0 || yy >= SIZE || xx >= SIZE) continue;
      const inside = yy >= y && yy < y + s && xx >= x && xx < x + s, o = open[yy * SIZE + xx];
      if (inside) closed += o ? 0 : 1; else { around++; ringOpen += o ? 1 : 0; }
    }
    if (around < need) continue;
    best = Math.min(best, closed + Math.max(0, need - ringOpen));
  }
  return Number.isFinite(best) ? best : 0;
}

/**
 * Подбор посадки под цели (до 4) на открытых клетках. Для одной цели на полностью открытой сетке — готовая лучшая посадка.
 * vinesShort — сколько клеток (и Ethereal Vine) не хватает, чтобы цель поместилась хотя бы раз.
 */
export function greenhousePlan({ catalog, targets, open, iters }) {
  const data = greenhouseData(catalog);
  if (!data) return null;
  const ids = [...new Set((Array.isArray(targets) ? targets : [targets]).map(String))].filter(id => data.byId[id]?.inputs.length).slice(0, 4);
  if (!ids.length) return null;
  const op = readOpen(open);
  const openCount = op ? op.reduce((a, b) => a + b, 0) : CELLS;
  let cells, ready = false;
  const one = ids.length === 1 && data.byId[ids[0]].best;
  if (one && openCount === CELLS) { cells = [...one.cells]; ready = true; }
  else {
    const best = Object.fromEntries(ids.map(id => [id, data.byId[id].best?.cells]).filter(x => x[1]));
    cells = planGrid(ids, data.byId, { open: op, best, ...(iters ? { iters: Math.max(500, Math.min(20000, Number(iters) || 0)) } : {}) }).cells;
  }
  // растения, которые ни одному месту не помогают, убираем: на схеме остаётся только нужное
  cells = prune(cells, ids, data.byId, { open: op });
  const out = ids.map(id => {
    const m = data.byId[id];
    const sp = spots(cells, m, { open: op });
    // с соседями 2×2 и 3×3 счёт клеток неточный: тогда числа нет, только «не помещается»
    const exact = m.inputs.every(q => (data.byId[q.id]?.size || 1) === 1);
    return { id, spots: sp, vinesShort: sp.length ? 0 : exact ? cellsShort(m, op) : null };
  });
  if (out.every(t => !t.spots.length)) cells = new Array(CELLS).fill(null); // ничего не поместилось: пустая сетка лучше бесполезной посадки
  return { cells: asMap(cells), targets: out, open: openCount, unique: uniqueOf(cells), used: cells.filter(Boolean).length, ready };
}
