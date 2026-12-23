// Прибыль мутаций Greenhouse. Формулы — вики, страница Greenhouse (сверено 06.12.2026):
// цикл роста 4 часа и его ускорение, урожай от Farming Fortune, шанс Ethereal Vine по редкости, увядание соседей.
import fs from 'node:fs';
import { spots } from './grid.js';

export const VINE = 'ETHEREAL_VINE';
const FIRE_ID = 'FLINT_AND_STEEL'; // Fire — блок, а не растение (data.js FIRE)
// Шанс Ethereal Vine по редкости и запас соседей до увядания — факты справочника (catalog/data/greenhouse-facts.json)
const FACTS = JSON.parse(fs.readFileSync(new URL('../catalog/data/greenhouse-facts.json', import.meta.url), 'utf8'));
const { note: _n, ...VINE_BY_RARITY } = FACTS.vineChance;
export const VINE_CHANCE = VINE_BY_RARITY;
const CROP_SPREADS = FACTS.spreads.crop, DEFAULT_SPREADS = FACTS.spreads.default;
const DEAD = 'DEAD_PLANT';
// запас мутаций до увядания: у мутации — свой (справочник), у Dead Plant — свой, у культур — общий для культур
const spreadsOf = (byId, id) => (byId[id] ? byId[id].spreads || DEFAULT_SPREADS : FACTS.spreads[id] || CROP_SPREADS);
// виды обычных культур для Unique Crops (вики: «Crop» — 14 культур, мутации не в счёт)
const CROP_TYPES = new Set(Object.keys(FACTS.effects.crops).filter(id => id !== DEAD));
export const uniqueCrops = cells => new Set(cells.filter(id => CROP_TYPES.has(id))).size;
const WEIGHTS = FACTS.spawn.weights || {};
export const START = FACTS.startCells.cells;
// рост, увядание и правила появления для песочницы (sim.js)
export const GROWTH = FACTS.growth.stages, DECAY = FACTS.decay, SPREADS = { crop: CROP_SPREADS, fallback: DEFAULT_SPREADS };

export const CYCLE = FACTS.cycle, YIELD = FACTS.yield, EFFECTS = FACTS.effects, BOUNTY = FACTS.bounty.drops;
const clamp = (v, max) => Math.max(0, Math.min(max, Number(v) || 0));

/**
 * Длина цикла роста в часах (справочник, greenhouse-facts.json → cycle, формула вики Growth Cycles):
 * speed — уровень Growth Speed (9-й — 50%), unique — Unique Crops вместе с атрибутом Unique Bonus (до 10),
 * cropGrowth — стат Crop Growth, attr — уровень атрибута Greenhouse Speed. Не короче 1 ч 45 мин 1 с.
 */
export function growthCycleHours({ speed = 0, unique = 0, cropGrowth = 0, attr = 0 } = {}) {
  const d = clamp(speed, CYCLE.speedMaxLevel), u = clamp(unique, CYCLE.uniqueMax), g = Math.max(0, Number(cropGrowth) || 0), a = clamp(attr, CYCLE.attrMax);
  const k = 1 + CYCLE.unique * u + CYCLE.cropGrowth * g + CYCLE.attr * a + (d >= CYCLE.speedMaxLevel ? CYCLE.speedMax : CYCLE.speedPerLevel * d);
  return Math.max(CYCLE.minSeconds / 3600, CYCLE.baseSeconds / 3600 / k);
}

/** Среднее число Chloronite за сбор по Mining Fortune: ступени [от, база, ширина] из справочника (формула разработчика, вики Chloronite) */
export function chloroniteCount(steps, mf) {
  let out = 0;
  for (const [from, base, width] of steps) if (mf >= from) out = width ? base + (mf - from) / width : base;
  return out;
}

/** Прибавка y к урожаю культур без эффектов: Unique Crops (с Unique Bonus) и Plant Yield (справочник, yield) */
const baseYield = o => YIELD.unique * clamp(o.unique, CYCLE.uniqueMax) + YIELD.plantYieldPerLevel * clamp(o.yieldLvl, YIELD.plantYieldMaxLevel);

/**
 * Один сбор мутации: что даёт и что уничтожает. Общая часть таблицы прибыли и расчёта настоящей посадки.
 * @param {object} m мутация greenhouseData; o — числа игрока (как у profitRows); env — эффекты соседей по сторонам: { y, bounty }
 */
function harvestOf(data, m, o, price, env = {}) {
  const mech = m.mechanics || {};
  const unsure = [];
  // окно сбора (справочник, mechanics.harvest): Magic Jellybean множит дроп ×1 за каждые 12 стадий, до ×10 — не увядает, поэтому
  // выгоднее всего собирать на последней стадии (ожидание появления делится на больший урожай)
  const h = mech.harvest;
  const times = h?.every ? Math.min(h.max || 1, Math.floor(m.stages / h.every)) || 1 : 1;
  const grow = h?.every ? times * h.every : m.stages;
  // штук мутации за сбор: Chloronite — по Mining Fortune (формула разработчика), Zombud — по одной с каждого Dead Plant рядом
  let count = 1;
  const c = mech.count;
  if (c?.by === 'mining_fortune') {
    if (o.mf != null) count = chloroniteCount(c.steps, Number(o.mf) || 0);
    else unsure.push('Штук за сбор зависит от Mining Fortune — не указан, считаем 1.');
  } else if (c?.per) {
    const per = m.inputs.find(i => i.id === c.per);
    if (per) { count = env.perCount ?? per.plants; unsure.push(`${c.text}`); }
  } else if (c?.max) unsure.push(c.text);
  if (h?.multItem) { count *= times; if (h.multItemConfidence === 'inferred') unsure.push('Не проверено, множится ли сам Magic Jellybean: считаем, что да.'); }
  // All-in Aloe (справочник, таблица вики): фрагменты по стадии сбора с учётом сбросов; стадию берём самую выгодную в час
  let grow2 = grow, frag = 0;
  const fragPrice = h?.table ? price(h.item) || price(m.id) / (h.craft || 9) : 0;
  if (h?.table) {
    const wait = 100 / m.chance;
    let best = null;
    for (const [, mult2, , expSt] of h.table) if (mult2 > 0) { const v = mult2 / (wait + expSt); if (!best || v > best.v) best = { mult2, expSt, v }; }
    if (best) { frag = best.mult2; grow2 = best.expSt; count = 0; if (h.multCrops?.text) unsure.push(h.multCrops.text); }
  }
  // урожай культур (вики Yield): база × (1 + FF/100 + Crop Fortune/100) × (1 + y) × (1 + Evergreen); на саму мутацию и Vine не действует
  const ff = Math.max(0, Number(o.ff) || 0), cf = id => Math.max(0, Number(o.cropFortune?.[id]) || 0);
  const y = Math.max(-1, baseYield(o) + (env.y || 0)), b = Math.max(0, Number(o.evergreen) || 0) / 100;
  const crops = m.drops.reduce((sum, d) => sum + d.count * times * (1 + ff / 100 + cf(d.id) / 100) * (1 + y) * (1 + b) * price(d.id), 0);
  const selfPrice = h?.table ? fragPrice : price(m.id);
  const self = h?.table ? fragPrice * frag : selfPrice * count;
  const vine = (VINE_CHANCE[m.rarity] || 0) * price(VINE);
  // Bonus Drops от соседа: сбор бросает Harvest Bounty (справочник, bounty)
  const bounty = env.bounty ? Object.entries(BOUNTY).reduce((sum, [id, ch]) => sum + ch * price(id), 0) : 0;
  // кого сбор уничтожает (Blastberry — всех вокруг, кроме других Blastberry; Zombud — Dead Plant): уходит целиком
  const gone = new Set();
  let goneAll = null; // уничтожает всё вокруг, кроме keeps (Blastberry: вики — все растения в 1 блоке, кроме других Blastberry)
  for (const d of mech.destroys || []) if (d.when.includes('harvest')) {
    for (const i of m.inputs) if ((!d.only || d.only.includes(i.id)) && !(d.keeps || []).includes(i.id)) gone.add(i.id);
    if (d.area === 'ring' && !d.only) goneAll = new Set(d.keeps || []);
  }
  for (const d of mech.destroys || []) if (!d.when.includes('harvest')) unsure.push(d.text);
  const unpricedOut = [...m.drops.map(d => d.id), ...(VINE_CHANCE[m.rarity] ? [VINE] : [])].filter(id => !price(id));
  return { times, stages: grow2, count, frag, crops, self, selfPrice, vine, bounty, gone, goneAll, unpricedOut, unsure };
}

/**
 * Прибыль одной клетки под каждую мутацию (лучшая посадка, соседи без эффектов).
 * @param {object} data greenhouseData()
 * @param {{ price: (id: string) => number, cost?: (id: string) => number, ff?: number, mf?: number, speed?: number, yieldLvl?: number, unique?: number,
 *   cropGrowth?: number, attr?: number, evergreen?: number, cropFortune?: Record<string, number> }} o
 *   price — цена продажи предмета (0, если не продаётся); ff — Farming Fortune игрока; mf — Mining Fortune (для Chloronite);
 *   evergreen — прибавка Evergreen в процентах; cropFortune — Crop Fortune по культурам
 * @returns {object[]} строки по убыванию монет в час с клетки
 */
export function profitRows(data, o) {
  const price = id => Math.max(0, Number(o.price(id)) || 0);
  const cost = id => (o.cost ? Math.max(0, Number(o.cost(id)) || 0) : price(id)); // соседей покупают: цена покупки, если её дали
  const cycle = growthCycleHours(o);
  const rows = [];
  for (const m of data.mutations) {
    if (!m.inputs.length || !m.chance || m.stages == null) continue;
    const hv = harvestOf(data, m, o, price);
    const { crops, self, vine, gone, unsure } = hv;
    // соседи с урожаем не уходят, но увядают после нескольких мутаций рядом: их цена делится на этот запас.
    const wear = m.inputs.reduce((sum, i) => sum + cost(i.id) * i.plants / (gone.has(i.id) ? 1 : spreadsOf(data.byId, i.id)), 0);
    const cycles = 100 / m.chance + hv.stages; // от пустой клетки до сбора: ожидание появления и рост
    const profit = crops + self + vine - wear;
    const hours = cycles * cycle;
    rows.push({ id: m.id, name: m.name, rarity: m.rarity, size: m.size, stages: hv.stages, hours, crops, self, count: hv.count, ...(hv.frag ? { fragments: hv.frag } : {}), vine, wear, profit, perHour: profit / hours / (m.size * m.size), spots: m.best?.spots || null,
      ...(gone.size ? { destroyed: [...gone] } : {}), ...(hv.selfPrice ? {} : { noPrice: true }), ...(unsure.length ? { unsure } : {}) });
  }
  return rows.sort((a, b) => b.perHour - a.perHour);
}

// ---------- настоящая посадка ----------

/** Растения на сетке: большие (2×2, 3×3) стоят блоком, считаем по левому верхнему углу */
export function plantsOf(cells, byId, n = 10) {
  const at = new Int32Array(cells.length).fill(-1), list = [];
  cells.forEach((id, i) => {
    if (!id || at[i] >= 0) return;
    const s = byId[id]?.size || 1, k = list.length, own = [];
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) { const j = i + dy * n + dx; if (j < cells.length && cells[j] === id && at[j] < 0 && (i % n) + dx < n) { at[j] = k; own.push(j); } }
    list.push({ id, cells: own });
  });
  return { list, at };
}

/** Клетки вокруг места s×s: кольцо (для соседей) и только по сторонам (для эффектов) */
function around(x, y, s, n) {
  const ring = [], side = [];
  for (let yy = y - 1; yy <= y + s; yy++) for (let xx = x - 1; xx <= x + s; xx++) {
    if (yy < 0 || xx < 0 || yy >= n || xx >= n || (yy >= y && yy < y + s && xx >= x && xx < x + s)) continue;
    ring.push(yy * n + xx);
    if ((yy >= y && yy < y + s) || (xx >= x && xx < x + s)) side.push(yy * n + xx);
  }
  return { ring, side };
}

/** Эффекты соседей по сторонам: прибавка к урожаю, Bonus Drops, есть ли Effect Spread (справочник, effects) */
export function sideEffects(ids, byId) {
  const names = new Set();
  for (const id of ids) for (const e of byId[id] ? (byId[id].effects || []).map(x => x.name) : EFFECTS.crops[id] || []) names.add(e);
  const val = EFFECTS.yield;
  let boost = 0, loss = 0;
  for (const nm of names) { const v = val[nm]; if (v > 0) boost = Math.max(boost, v); else if (v < 0) loss = Math.min(loss, v); }
  const immune = names.has(EFFECTS.immunity);
  return { y: boost + (immune ? 0 : loss), bounty: names.has(EFFECTS.bonus), spread: names.has('Effect Spread'), names: [...names] };
}

/**
 * Прибыль настоящей посадки: места мутаций на этой сетке, эффекты соседей по сторонам, общий запас соседей до увядания
 * (общий сосед двух мест не списывается дважды), уничтоженные соседи, вложения на посадку отдельно от расхода.
 * @param {object} data greenhouseData()
 * @param {(string|null)[]} cells клетки сетки 10×10
 * @param {object} o числа игрока, как у profitRows, плюс open (Uint8Array открытых клеток), flora — уровень Unique Bonus,
 *   perDay(id) — сколько штук в сутки рынок заберёт (для пометки «рынок не заберёт»)
 */
export function layoutProfit(data, cells, o) {
  const n = data.size || 10, byId = data.byId;
  const price = id => Math.max(0, Number(o.price(id)) || 0);
  const costRaw = id => (o.cost ? Math.max(0, Number(o.cost(id)) || 0) : price(id));
  const unpriced = new Set();
  // Dead Plant не покупают: он остаётся от увядших растений; Fire — блок
  const cost = id => { if (id === FIRE_ID || id === DEAD) return 0; const v = costRaw(id); if (!v) unpriced.add(id); return v; };
  const { list, at } = plantsOf(cells, byId, n);
  const unique = Math.min(CYCLE.uniqueMax, uniqueCrops(cells) + clamp(o.flora, CYCLE.uniqueMax));
  const oo = { ...o, unique };
  const cycle = growthCycleHours(oo);
  const unsure = new Set();
  // места: у каждого — кто может появиться (при нескольких игра выбирает по весу, потом бросает шанс)
  const byKey = new Map();
  for (const m of data.mutations) {
    if (!m.inputs.length || !m.chance || m.stages == null) continue;
    for (const [x, y] of spots(cells, m, { n, open: o.open || null })) {
      const k = `${x},${y},${m.size || 1}`;
      if (!byKey.has(k)) byKey.set(k, { x, y, s: m.size || 1, muts: [] });
      byKey.get(k).muts.push(m);
    }
  }
  // место побольше (2×2, 3×3) и место 1×1 на тех же клетках одновременно не растут: оставляем большее
  const taken = new Uint8Array(n * n), places = [];
  for (const pl of [...byKey.values()].sort((a, b) => b.s - a.s)) {
    const own = [];
    for (let dy = 0; dy < pl.s; dy++) for (let dx = 0; dx < pl.s; dx++) own.push((pl.y + dy) * n + pl.x + dx);
    if (own.some(i => taken[i])) { unsure.add('Места мутаций разного размера на одних клетках: считается большее.'); continue; }
    own.forEach(i => { taken[i] = 1; });
    places.push(pl);
  }
  const regrow = id => (id === FIRE_ID || id === DEAD ? 0 : byId[id] ? byId[id].stages || 0 : GROWTH[id] || 0); // стадий, чтобы сосед вырос заново
  // проход 1: сборы в час с каждого места, пока соседи всегда на месте
  const calc = places.map(pl => {
    const { ring, side } = around(pl.x, pl.y, pl.s, n);
    const env = sideEffects([...new Set(side.map(i => cells[i]).filter(Boolean))], byId);
    if (env.spread) unsure.add('Effect Spread (Wild Rose и др.) передаёт эффекты дальше — в расчёте не учтён.');
    if (pl.muts.length > 1) unsure.add('На одном месте может появиться несколько мутаций: доля каждой — по весу (допущение, вики порядок не описывает).');
    const near = [...new Set(ring.map(i => at[i]).filter(k => k >= 0))];
    const wt = m => WEIGHTS[m.id] ?? m.chance;
    const w = pl.muts.reduce((a, m) => a + wt(m), 0);
    const p = pl.muts.map(m => (wt(m) / w) * (m.chance / 100));
    const P = p.reduce((a, b) => a + b, 0);
    const hv = pl.muts.map((m, i) => {
      const perCount = m.mechanics?.count?.per ? near.filter(k => list[k].id === m.mechanics.count.per).length : undefined;
      const h = harvestOf(data, m, oo, price, { ...env, perCount });
      const destroyed = near.filter(k => (h.goneAll ? !h.goneAll.has(list[k].id) : h.gone.has(list[k].id)));
      // уничтоженных соседей сажают заново и ждут, пока вырастут: место простаивает
      const wait = Math.max(0, ...destroyed.map(k => regrow(list[k].id)));
      const inputs = new Set(m.inputs.map(q => q.id));
      const users = near.filter(k => inputs.has(list[k].id) && !destroyed.includes(k));
      return { m, h, share: p[i] / P, destroyed, users, wait };
    });
    const L = 1 / P + hv.reduce((a, x) => a + x.share * (x.h.stages + x.wait), 0); // циклов от пустого места до следующего
    return { pl, hv, L, users: [...new Set(hv.flatMap(x => x.users))] };
  });
  // увядание: у одинаковых растений запас общий (вики, Minimum Mutation Value); раньше срока жизни не увядают
  const rate = (c, x) => x.share / (c.L * cycle);
  const byType = {};
  const use = new Map();
  for (const c of calc) for (const x of c.hv) for (const k of x.users) use.set(k, (use.get(k) || 0) + rate(c, x));
  for (const [k, r] of use) { const t = (byType[list[k].id] ||= { n: 0, rate: 0 }); t.n++; t.rate += r; }
  const period = {};
  for (const [id, t] of Object.entries(byType)) {
    const life = DECAY.lifespanDays?.[id];
    if (id === FIRE_ID || life === null) continue; // не увядает
    period[id] = Math.max(t.n * spreadsOf(byId, id) / t.rate, (life ?? 0) * 24);
  }
  // проход 2: место простаивает, пока увядшие соседи растут заново (приближённо: доля простоя по каждому виду соседей)
  const down = id => (period[id] ? (regrow(id) * cycle) / period[id] : 0);
  let destroyedPerHour = 0, wear = 0;
  const rows = {};
  for (const c of calc) {
    const busy = 1 / (1 + c.users.reduce((a, k) => a + down(list[k].id), 0));
    if (busy < 0.999) unsure.add('Простой, пока увядшие соседи растут заново, учтён приближённо.');
    for (const x of c.hv) {
      const perHour = rate(c, x) * busy;
      if (!perHour) continue;
      const { m, h } = x;
      const lost = x.destroyed.reduce((a, k) => a + cost(list[k].id), 0);
      destroyedPerHour += lost * perHour;
      const r = rows[m.id] ||= { id: m.id, name: m.name, rarity: m.rarity, ...(m.inputs.some(q => q.id === DEAD) ? { needsDead: true } : {}), spots: 0, harvestsPerHour: 0, perHarvest: 0, made: 0, income: 0, destroyed: 0, ...(h.selfPrice ? {} : { noPrice: true }), unsure: new Set() };
      r.spots += 1; r.harvestsPerHour += perHour; r.income += (h.crops + h.self + h.vine + h.bounty) * perHour; r.destroyed += lost * perHour;
      r.made += (h.frag || h.count) * perHour;
      h.unsure.forEach(t => r.unsure.add(t));
      if (!h.selfPrice) unpriced.add(m.id);
      h.unpricedOut.forEach(id => unpriced.add(id));
      if (m.inputs.some(q => q.id === DEAD)) unsure.add('Dead Plant появляются только от увядших растений: как часто — не считается, их берём бесплатными.');
    }
  }
  for (const [id, t] of Object.entries(byType)) if (period[id]) wear += cost(id) * t.n / period[id];
  const invest = list.reduce((a, pl) => a + cost(pl.id), 0);
  const out = Object.values(rows).map(r => {
    const thin = o.perDay && r.made * 24 > (Number(o.perDay(r.id)) || 0);
    return { ...r, perHarvest: r.income / r.harvestsPerHour, ...(thin ? { thin: true } : {}), unsure: [...r.unsure] };
  }).sort((a, b) => b.income - a.income);
  const income = out.reduce((a, r) => a + r.income, 0);
  const costs = wear + destroyedPerHour;
  return {
    cycleHours: cycle, unique, plants: list.length, places: places.length, rows: out,
    perHour: { income, wear, destroyed: destroyedPerHour, net: income - costs },
    perDay: { income: income * 24, costs: costs * 24, net: (income - costs) * 24 },
    invest, ...(unpriced.size ? { unpriced: [...unpriced] } : {}), ...(unsure.size ? { unsure: [...unsure] } : {}),
  };
}
