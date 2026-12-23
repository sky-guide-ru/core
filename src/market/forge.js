// The Forge (Dwarven Mines): слоты игрока, выгодные рецепты под ритм заходов и пошаговые цепочки деталей бура.
// Чистые функции: профиль (member), рынок (MarketCtx) и база NEU (ctx.items) приходят снаружи.
import { forgeFlips, planForge } from './flips.js';
import { extractRecipes, nameOf } from './util.js';
import { checkCrafttext } from './requirements.js';
import { tx } from '../../i18n/msg.js';
import { activeNodes } from '../guides/trees/index.js';

const lvl = x => Number((x && typeof x === 'object' ? x.level : x) || 0);
export const hotmOf = m => lvl(m?.mining?.hotm);

/**
 * Слоты Forge по уровню HotM: 2 на HotM 2, дальше +1 за каждый тир до HotM 7, всего 7 (вики The Forge и
 * обновление 20.08.2024: слот убран из Core of the Mountain II). Занятый слот с бо́льшим номером поднимает число.
 */
export const FORGE_SLOTS_MAX = 7;
export function forgeSlots(m, override) {
  if (override) return override;
  const base = Math.max(2, Math.min(FORGE_SLOTS_MAX, hotmOf(m)));
  const busy = (m?.gather?.forge || []).reduce((a, f) => Math.max(a, Number(f.slot) || 0), 0);
  return Math.max(base, busy);
}

/** Quick Forge: 10% + 0,5% за уровень перка, на 20 уровне сразу 30% (как в игре: 19 уровень даёт 19,5%). */
export function quickForgeOf(m, override) {
  if (override != null) return override;
  const q = activeNodes(m?.mining?.nodes).quick_forge || 0;
  return q >= 20 ? 0.3 : q > 0 ? Math.round((0.1 + 0.005 * q) * 1000) / 1000 : 0;
}

/** «Requires: Mithril X & HotM 3» → 3 (или 0, если уровень не нужен). */
export function hotmReq(crafttext) {
  const m = String(crafttext || '').match(/HotM\s+(\d+)/i);
  return m ? Number(m[1]) : 0;
}

/** Рецепт Forge предмета из базы NEU: { inputs, duration (с), count, crafttext } или null. */
export function forgeRecipe(items, id) {
  const it = items?.get?.(id);
  const r = it ? extractRecipes(it).find(x => x.type === 'forge') : null;
  return r ? { ...r, crafttext: it.crafttext || '' } : null;
}

// ---------- что лежит в Forge ----------

/**
 * Слоты Forge игрока по данным профиля: что куётся, когда будет готово.
 * @returns {{ slots: number, qf: number, list: Array<{ slot, id, name, start, end, ready, leftMs, progress }|{ slot, empty: true }> }}
 */
export function forgeNow(m, items, now = Date.now(), opts = {}) {
  const slots = forgeSlots(m, opts.slots);
  const qf = quickForgeOf(m, opts.quickForge);
  const busy = new Map();
  for (const f of m?.gather?.forge || []) {
    const r = forgeRecipe(items, f.id);
    const durMs = r?.duration > 0 ? r.duration * 1000 * (1 - qf) : null;
    const end = durMs && f.start ? f.start + durMs : null;
    busy.set(Number(f.slot) || busy.size + 1, {
      id: f.id, name: nameOf({ items }, f.id), start: f.start || null, end,
      ready: end != null && end <= now, leftMs: end != null ? Math.max(0, end - now) : null,
      progress: end != null && durMs ? Math.min(1, Math.max(0, (now - f.start) / durMs)) : null,
    });
  }
  const list = [];
  for (let s = 1; s <= slots; s++) list.push(busy.has(s) ? { slot: s, ...busy.get(s) } : { slot: s, empty: true });
  return { slots, qf, list };
}

// ---------- выгодные рецепты под ритм ----------

/** Ритмы заходов в Forge: каждые 4 ч, 2 раза в день, раз в сутки. */
export const VISITS = [4, 12, 24];

/** Быстрая ковка (до 15 мин): ждёшь у Forge и забираешь в тот же заход — слот между заходами не занят. */
export const INSTANT_H = 0.25;
export const isInstant = durationH => durationH > 0 && durationH <= INSTANT_H;

/** Сколько часов рецепт занимает слот, если заходить раз в visitH часов. Быстрые рецепты — только своё время. */
export const slotHours = (durationH, visitH) => (isInstant(durationH) ? durationH
  : Math.max(1, Math.ceil(durationH / visitH - 1e-9)) * visitH);

/**
 * Рецепт при ритме visitH: сколько часов держит слот, доход полного слота (perHour, для раскладки),
 * сколько слотов окупает спрос (maxSlots) и реальный доход в час с учётом спроса (earn — для таблицы).
 * Быстрый рецепт даёт столько, сколько удаётся продать, а не «7 млн за 30 с».
 */
export function slotRate(r, visitH) {
  const d = Math.max(r.durationH, 1 / 60); // как в flips.js: не меньше минуты, чтобы не делить на ноль
  const slotH = Math.max(slotHours(r.durationH, visitH), 1 / 60);
  const maxSlots = (r.maxSlots ?? 0) * slotH / d;
  const perHour = r.profit / slotH;
  return { slotH, perHour, maxSlots, earn: perHour * Math.min(1, maxSlots), instant: isInstant(r.durationH) };
}

/** Сколько штук предмета у игрока: хранилища, Sacks и уже лежащее в Forge. */
export function stockOf(m, owned) {
  const out = new Map();
  const add = (id, n) => { if (id && n > 0) out.set(id, (out.get(id) || 0) + n); };
  for (const [id, list] of owned || []) for (const it of list) add(id, Number(it.count) || 1);
  for (const [id, n] of Object.entries(m?.inv?.sacks || {})) add(id, Number(n) || 0);
  // детали, стоящие на бурах, тоже «есть»: их снимает Jotraeline Greatforge
  for (const [, list] of owned || []) for (const it of list) for (const u of it.upgrades || []) if (u.kind === 'drill') add(u.id, 1);
  return out;
}

// Перебор всех рецептов NEU тяжёлый, а список гайдов собирается на каждый запрос: кэш до смены контекста рынка
const flipsMemo = new WeakMap();
function cachedFlips(mctx, qf, maxCost) {
  let m = flipsMemo.get(mctx);
  if (!m) { m = new Map(); flipsMemo.set(mctx, m); }
  const cap = maxCost === Infinity ? Infinity : Math.max(1e6, Math.round(maxCost / 1e6) * 1e6);
  const key = `${qf}|${cap}`;
  if (!m.has(key)) {
    if (m.size > 50) m.clear();
    m.set(key, forgeFlips(mctx, { limit: 80, quickForge: qf, maxCost: cap, skipSuspicious: true }));
  }
  return m.get(key);
}

/**
 * Выгодные рецепты Forge для игрока и раскладка по его слотам для каждого ритма заходов.
 * @param {object} mctx MarketCtx
 * @param {object} m member (или гость без профиля)
 * @param {{ stock?: Map, collections?: Map, maxCost?: number, guest?: boolean }} o
 */
export function forgeProfitPlans(mctx, m, o = {}) {
  const slots = forgeSlots(m, o.slots);
  const qf = quickForgeOf(m, o.quickForge);
  const list = cachedFlips(mctx, qf, o.maxCost ?? Infinity);
  const stock = o.stock || new Map();
  const rows = list.map(f => {
    const r = forgeRecipe(mctx.items, f.id);
    const need = r ? Object.entries(r.inputs) : [];
    const check = o.guest ? { ok: true, missing: [] } : checkCrafttext(f.crafttext, m, o.collections);
    return {
      id: f.id, name: f.name, count: f.count, durationH: f.durationH, profit: f.profit, cost: f.cost, market: f.market,
      parts: (f.parts || []).map(p => ({ id: p.id, n: p.n, name: p.name })),
      hotm: hotmReq(f.crafttext), locked: check.ok === false ? check.missing : null,
      own: need.length > 0 && need.every(([id, n]) => (stock.get(id) || 0) >= n), // на одну ковку хватит своих запасов
      maxSlots: f.maxSlots, warning: f.warning,
    };
  });
  const open = rows.filter(r => !r.locked);
  const plans = VISITS.map(visitH => {
    const sorted = open.map(r => ({ ...r, perHourLow: 0, ...slotRate(r, visitH) })).sort((a, b) => b.perHour - a.perHour);
    const p = planForge(sorted, slots);
    const used = new Set(p.used.map(u => u.id));
    return {
      visitH, perHour: p.perHour, idle: Math.round(p.idle * 10) / 10,
      used: p.used.map(u => ({ id: u.id, slots: u.slots, slotH: u.slotH, perHour: u.perHour })),
      // в таблице — по реальному доходу в час (с учётом спроса), а не по доходу «полного» слота
      top: [...sorted].sort((a, b) => b.earn - a.earn).slice(0, 8).map(r => ({
        id: r.id, perHour: r.earn, slotH: r.slotH, instant: r.instant, slots: used.has(r.id) ? p.used.find(u => u.id === r.id).slots : 0,
      })),
    };
  });
  // цели: лучшие закрытые рецепты, ближайшие по уровню HotM
  const goals = rows.filter(r => r.locked).sort((a, b) => a.hotm - b.hotm || b.profit / b.durationH - a.profit / a.durationH).slice(0, 2)
    .map(r => { const x = slotRate(r, 12); return { ...r, instant: x.instant, perHour: x.earn }; });
  return { slots, qf, rows: Object.fromEntries(rows.map(r => [r.id, r])), plans, goals };
}

// ---------- улучшение бура ----------

// Цепочки деталей и самих буров. Детали снимаются и переносятся на новый бур у Jotraeline Greatforge.
export const DRILL_CHAINS = [
  { key: 'engine', label: 'Двигатель', field: 'drill_part_engine', icon: 'MITHRIL_DRILL_ENGINE', why: '+Mining Speed',
    ids: ['MITHRIL_DRILL_ENGINE', 'TITANIUM_DRILL_ENGINE', 'RUBY_POLISHED_DRILL_ENGINE', 'SAPPHIRE_POLISHED_DRILL_ENGINE', 'AMBER_POLISHED_DRILL_ENGINE'] },
  { key: 'tank', label: 'Топливный бак', field: 'drill_part_fuel_tank', icon: 'MITHRIL_FUEL_TANK', why: 'больше топлива',
    ids: ['MITHRIL_FUEL_TANK', 'TITANIUM_FUEL_TANK', 'GEMSTONE_FUEL_TANK', 'PERFECTLY_CUT_FUEL_TANK'] },
  { key: 'module', label: 'Модуль', field: 'drill_part_upgrade_module', icon: 'GOBLIN_OMELETTE', why: 'бонус модуля',
    ids: ['GOBLIN_OMELETTE', 'GOBLIN_OMELETTE_BLUE_CHEESE'],
    variants: ['GOBLIN_OMELETTE', 'GOBLIN_OMELETTE_BLUE_CHEESE', 'GOBLIN_OMELETTE_SUNNY_SIDE', 'GOBLIN_OMELETTE_SPICY', 'GOBLIN_OMELETTE_PESTO'] },
];
export const DRILLS = [
  ['MITHRIL_DRILL_1', 'MITHRIL_DRILL_2', 'TITANIUM_DRILL_1', 'TITANIUM_DRILL_2', 'TITANIUM_DRILL_3', 'TITANIUM_DRILL_4', 'DIVAN_DRILL'],
  ['GEMSTONE_DRILL_1', 'GEMSTONE_DRILL_2', 'GEMSTONE_DRILL_3', 'GEMSTONE_DRILL_4'],
];
const DRILL_IDS = DRILLS.flat();
const drillRank = id => {
  for (const line of DRILLS) { const i = line.indexOf(id); if (i >= 0) return line === DRILLS[0] ? i * 2 : i * 2 + 3; }
  return -1;
};

const drillParts = item => {
  const parts = {};
  for (const u of item?.upgrades || []) if (u.kind === 'drill') {
    const c = DRILL_CHAINS.find(ch => (ch.variants || ch.ids).includes(u.id));
    if (c) parts[c.key] = u.id;
  }
  return parts;
};

/** Все буры игрока (инвентарь, Ender Chest, рюкзаки…): лучший по линейке — первым, одинаковые (бур + детали) — один раз. */
export function playerDrills(owned) {
  const out = new Map();
  for (const id of DRILL_IDS) for (const it of owned?.get(id) || []) {
    const parts = drillParts(it);
    const key = [id, ...DRILL_CHAINS.map(c => parts[c.key] || '')].join('|');
    const prev = out.get(key);
    if (prev) { prev.count++; if (it.where && !prev.where.includes(it.where)) prev.where.push(it.where); continue; }
    out.set(key, { key, id, parts, where: it.where ? [it.where] : [], count: 1 });
  }
  return [...out.values()].sort((a, b) => drillRank(b.id) - drillRank(a.id));
}

/** Лучший бур игрока (по месту в линейке) и его детали. */
export function playerDrill(owned) {
  const d = playerDrills(owned)[0];
  return d ? { id: d.id, parts: d.parts } : null;
}

/**
 * Пошаговая цепочка Forge до предмета: промежуточные ковки (снизу вверх) и материалы.
 * Что уже есть у игрока — вычитается; детали, которые сами куются, раскладываются дальше.
 */
export function forgeChain(items, target, { stock = new Map(), price = () => null, qf = 0, slots = 2, noMarket = false } = {}) {
  const left = new Map(stock);
  const take = (id, n) => { const h = left.get(id) || 0; const t = Math.min(h, n); left.set(id, h - t); return t; };
  const steps = new Map(); // id → { id, need, have, durationH, inputs, depth }
  const mats = new Map(); // id → { need, have }
  const walk = (id, n, depth, seen) => {
    const r = forgeRecipe(items, id);
    if (!r || seen.has(id)) {
      const m = mats.get(id) || { id, need: 0, have: 0 };
      m.need += n; m.have += take(id, n); mats.set(id, m);
      return;
    }
    const s = steps.get(id) || { id, need: 0, have: 0, durationH: r.duration / 3600 * (1 - qf), inputs: r.inputs, count: r.count || 1, depth: 0 };
    s.depth = Math.max(s.depth, depth);
    s.need += n;
    const got = depth === 0 ? 0 : take(id, n); // сам предмет-цель всегда куём
    s.have += got;
    steps.set(id, s);
    const crafts = Math.ceil((n - got) / s.count);
    if (crafts <= 0) return;
    const next = new Set(seen).add(id);
    for (const [inp, k] of Object.entries(r.inputs)) {
      if (inp !== 'SKYBLOCK_COIN') { walk(inp, k * crafts, depth + 1, next); continue; }
      const c = mats.get(inp) || { id: inp, need: 0, have: 0 };
      c.need += k * crafts;
      mats.set(inp, c);
    }
  };
  walk(target, 1, 0, new Set());
  const list = [...steps.values()].sort((a, b) => b.depth - a.depth).map(s => {
    const crafts = Math.max(0, Math.ceil((s.need - s.have) / s.count));
    return { id: s.id, name: nameOf({ items }, s.id), need: s.need, have: s.have, crafts, durationH: Math.round(s.durationH * 100) / 100,
      done: crafts === 0, inputs: Object.entries(s.inputs).map(([id, n]) => ({ id, n, name: id === 'SKYBLOCK_COIN' ? 'Coins' : nameOf({ items }, id) })) };
  });
  const materials = [...mats.values()].map(x => {
    const missing = Math.max(0, x.need - x.have);
    const unit = x.id === 'SKYBLOCK_COIN' ? 1 : price(x.id);
    return { id: x.id, name: x.id === 'SKYBLOCK_COIN' ? 'Coins' : nameOf({ items }, x.id), need: x.need, have: x.have, missing, cost: unit && missing ? unit * missing : missing ? null : 0 };
  });
  // время: вся работа по слотам, но не меньше самой длинной ветки (её не ускорить лишними слотами)
  const total = list.reduce((a, s) => a + s.crafts * s.durationH, 0);
  const hours = Math.max(total / Math.max(1, slots), critPath(list));
  const unknown = materials.some(x => x.missing && x.cost == null && x.id !== 'SKYBLOCK_COIN');
  const cost = noMarket ? null : unknown ? null : materials.reduce((a, x) => a + (x.cost || 0), 0);
  return { target, steps: list, materials, forgeHours: Math.round(total * 10) / 10, hours: Math.round(hours * 10) / 10, cost };
}

// Самая длинная цепочка ковок подряд (ингредиент → предмет), без учёта числа слотов
function critPath(list) {
  const by = new Map(list.map(s => [s.id, s]));
  const memo = new Map();
  const len = id => {
    if (memo.has(id)) return memo.get(id);
    const s = by.get(id);
    if (!s || !s.crafts) { memo.set(id, 0); return 0; }
    memo.set(id, 0);
    const v = s.durationH + Math.max(0, ...s.inputs.map(i => len(i.id)));
    memo.set(id, v);
    return v;
  };
  return Math.max(0, ...list.map(s => len(s.id)));
}

// Compare every priced forge route; a missing quote does not mean zero cost.
export function cheapestForgeCost(plan) {
  const costs = [plan.purchaseCost, plan.cost].filter(x => Number.isFinite(x) && x >= 0);
  return costs.length ? Math.min(...costs) : null;
}

/**
 * Что улучшить в буре: следующая деталь в каждой цепочке и следующий бур, у каждого — пошаговая цепочка Forge.
 * @param {object} items база NEU
 * @param {{ owned: Map, stock: Map, price: (id) => number|null, priceAh?: (id) => number|null, qf, slots, noMarket, member }} o
 */
export function drillUpgrades(items, o = {}) {
  const h = hotmOf(o.member);
  const chainOpts = { stock: o.stock, price: o.price, qf: o.qf || 0, slots: o.slots || 2, noMarket: !!o.noMarket };
  const make = (key, label, icon, cur, next, why, stock) => {
    if (!next || !items?.get?.(next)) return null;
    const r = forgeRecipe(items, next);
    const req = hotmReq(r?.crafttext);
    const ch = forgeChain(items, next, { ...chainOpts, stock });
    const inputs = Object.entries(r?.inputs || {});
    const priced = inputs.map(([id, n]) => {
      const unit = id === 'SKYBLOCK_COIN' ? 1 : o.noMarket ? null : o.price?.(id);
      const have = id === 'SKYBLOCK_COIN' ? 0 : Math.min(n, stock?.get(id) || 0);
      const missing = n - have;
      return { id, name: nameOf({ items }, id), need: n, have, missing, cost: missing ? unit > 0 ? unit * missing : null : 0, full: unit > 0 ? unit * n : null };
    });
    const purchaseCost = !o.noMarket && priced.length && priced.every(x => x.cost != null) ? priced.reduce((a, x) => a + x.cost, 0) : null;
    const recipeCost = !o.noMarket && priced.length && priced.every(x => x.full != null) ? priced.reduce((a, x) => a + x.full, 0) : null;
    const ready = !o.noMarket && o.priceAh ? o.priceAh(next) : null;
    return { key, label, icon, current: cur, currentName: cur ? nameOf({ items }, cur) : null, next, nextName: nameOf({ items }, next), why,
      hotm: req, locked: req > h ? tx`HotM ${req}` : null, readyPrice: ready || null, purchaseCost, recipeCost, purchaseMaterials: priced, comparisonCost: cheapestForgeCost({ purchaseCost, cost: ch.cost }), ...ch };
  };
  const planFor = drill => {
    const stock = new Map(o.stock || []);
    // An installed part on another drill is not automatically available for this one.
    for (const [, copies] of o.owned || []) for (const it of copies) for (const u of it.upgrades || []) {
      if (u.kind === 'drill') stock.set(u.id, Math.max(0, (stock.get(u.id) || 0) - 1));
    }
    for (const id of Object.values(drill?.parts || {})) stock.set(id, (stock.get(id) || 0) + 1);
    const out = [];
    for (const c of DRILL_CHAINS) {
      const cur = drill?.parts?.[c.key] || null;
      if (c.key === 'module') {
        for (const next of ['GOBLIN_OMELETTE_BLUE_CHEESE', 'GOBLIN_OMELETTE_SUNNY_SIDE']) {
          if (cur === next) continue;
          const why = next.endsWith('BLUE_CHEESE') ? '+1 к открытым перкам HotM' : '+50 Mining Fortune; расход топлива ×4';
          out.push(make(`module:${next}`, 'Вариант модуля', c.icon, cur, next, why, stock));
        }
      } else {
        const i = cur ? c.ids.indexOf(cur) : -1;
        out.push(make(c.key, c.label, c.icon, cur, c.ids[i + 1], c.why, stock));
      }
    }
    const line = drill ? DRILLS.find(l => l.includes(drill.id)) : DRILLS[0];
    const nextDrill = drill ? line[line.indexOf(drill.id) + 1] : line[0];
    out.push(make('drill', 'Сам бур', drill?.id || 'MITHRIL_DRILL_1', drill?.id || null, nextDrill, 'Детали можно переставить', stock));
    return out.filter(Boolean);
  };
  const all = playerDrills(o.owned).slice(0, 8);
  const drills = all.map(d => ({ key: d.key, id: d.id, name: nameOf({ items }, d.id), parts: d.parts, where: d.where, count: d.count, upgrades: planFor(d) }));
  const best = drills[0];
  return { drill: best ? { id: best.id, name: best.name, parts: best.parts } : null, parts: best ? best.upgrades : planFor(null), drills };
}

/** Для профилей без рынка: какие ковки нужны своей прокачке (шаги цепочек бура) и хватает ли материалов. */
export function forgeForSelf(upgrades) {
  const seen = new Map();
  for (const p of upgrades?.parts || []) {
    // Mutually exclusive module options are chosen in Mining, not auto-queued together.
    if (p.key?.startsWith('module:')) continue;
    if (p.locked) continue;
    for (const s of p.steps) {
      if (s.done || seen.has(s.id)) continue;
      // чего не хватает именно на этот шаг (промежуточные ковки цепочки не в счёт — они идут раньше)
      const missing = p.materials.filter(x => x.missing > 0 && x.id !== 'SKYBLOCK_COIN' && s.inputs.some(i => i.id === x.id));
      seen.set(s.id, { id: s.id, name: s.name, durationH: s.durationH, crafts: s.crafts, forId: p.next, forName: p.nextName, inputs: s.inputs,
        enough: missing.length === 0, missing: missing.slice(0, 2).map(x => ({ id: x.id, name: x.name, n: x.missing })) });
    }
  }
  return [...seen.values()].slice(0, 6);
}

