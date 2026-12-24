// Доход по таблице дропов: шанс × количество × живая цена − расходы, с учётом того, сколько рынок реально купит.
// Общий помощник для боевых методов (слееры, мобы, сундуки данжей и Kuudra); им могут пользоваться и другие категории.
import { sellValue, DEMAND_SHARE } from './flips.js';
import { nameOf } from './util.js';
import { methodMf } from '../calc/magic-find.js';

/** Ниже этого шанса дроп считаем «редким» (удача), выше — «стабильным» доходом. */
export const RARE_CHANCE = 0.05;
/**
 * Дроп, который выпадает реже раза в сутки игры, рынок всегда успеет купить: лимит спроса к нему не применяем,
 * иначе дорогой редкий предмет (Divan's Alloy, Judgement Core) обнулялся бы дневным оборотом.
 */
export const RARE_PER_HOUR = 1 / 24;
/** На сколько частей делим час, когда рынок заполняется: в каждой решаем заново, что брать */
const HOUR_PARTS = 8;

/**
 * Magic Find [осторожно, хорошо], если профиль игрока не виден. Верх — всё постоянное, что есть в игре (вики Magic_Find, Theoretical Maximum:
 * 113,5 без мэра), низ — оценка. До 0.27.3 было 60–200: теперь MF множит весь дроп, и такой диапазон завышал доход вдвое.
 */
export const MF_RANGE = [20, 110];
/** Magic Find для расчёта способа id: свой (analysis/money.js) или диапазон; уровни своего Slayer и перк Pathfinder — внутри methodMf */
export const mfRange = (o, id, m) => (o?.magicFind != null ? [o.magicFind, o.magicFind] : MF_RANGE).map(v => methodMf(id, m, v, o?.perks));
/** Способы, где дроп падает с мобов и Magic Find входит в формулу (у Diana свой разбор, у мини-боссов и Magma Boss он не действует) */
export const usesMagicFind = id => /^(slayer-|mobs-)|^(scatha|goblins|crimson-mobs)$/.test(id);

/**
 * Бросок дропа с Magic Find. С 0.27.3 он множит весь дроп с мобов: шанс × (1 + MF/100), а всё сверх 100% — лишние штуки
 * (вики Magic_Find#Mechanics). noMf — предмет, на который он не действует (справочник, mob.noMagicFind).
 * @param {number} chance базовый шанс 0..1
 * @returns {{ chance: number, mult: number }} шанс 0..1 и во сколько раз больше штук за выпадение
 */
export function mfRoll(chance, mf = 0, noMf = false) {
  const x = noMf ? chance : chance * (1 + Math.max(0, Number(mf) || 0) / 100);
  return { chance: Math.min(1, x), mult: Math.max(1, x) };
}

/**
 * Цена одной штуки при продаже: Bazaar ордером или аукцион по реальным продажам; в крайнем случае NPC.
 * @returns {{ unit: number, market: string, volumeDay: number, sold24h: number|null, thin: boolean } | null}
 */
export function unitValue(ctx, id) {
  const sv = sellValue(ctx, id, 'offer');
  const npc = Number(ctx.npc?.get(id) || 0);
  if (sv?.net > 0) {
    if (npc > sv.net) return { unit: npc, market: 'NPC', volumeDay: Infinity, sold24h: null, thin: false };
    // на аукционе без единой продажи за сутки цене лота не доверяем полностью
    const thin = sv.market === 'Auction House' && !(sv.sold24h > 0);
    return { unit: thin ? sv.net * 0.7 : sv.net, market: sv.market, volumeDay: sv.volumeDay || 0, sold24h: sv.sold24h ?? null, thin };
  }
  if (npc > 0) return { unit: npc, market: 'NPC', volumeDay: Infinity, sold24h: null, thin: false };
  return null;
}

/** Сколько штук в час рынок реально заберёт у одного игрока по этой цене. */
function demandPerHour(v) {
  if (!v) return 0;
  if (v.market === 'NPC') return Infinity;
  if (v.market === 'Bazaar') return (v.volumeDay * DEMAND_SHARE.bazaar) / 24;
  // аукцион: 15% продаж за сутки, но хотя бы одна штука в сутки (редкий дроп всё равно продашь, просто дольше)
  return Math.max((v.volumeDay || 0) * DEMAND_SHARE.auction, 1) / 24;
}

/** Мгновенная продажа на Bazaar: когда ордеров на продажу больше, чем покупают, остаток сливаем по цене спроса. */
function instantValue(ctx, id) {
  const sv = sellValue(ctx, id, 'instant');
  return sv?.market === 'Bazaar' && sv.net > 0 ? { unit: sv.net, market: 'Bazaar', volumeDay: sv.volumeDay || 0 } : null;
}

/**
 * Доход в час с want штук вещи, если рынок заберёт не всё: до потолка спроса — ордером, остаток на Bazaar — мгновенной продажей.
 * @param {{ unit: number, market: string, volumeDay: number }} v цена вещи (unitValue)
 * @param {number} want сколько штук в час выпадает
 * @returns {{ income: number, left: number }} left — сколько штук в час девать некуда
 */
export function sellPerHour(ctx, id, v, want) {
  const can = want <= RARE_PER_HOUR ? Infinity : demandPerHour(v);
  let income = Math.min(want, can) * v.unit;
  let left = Math.max(0, want - can);
  if (left > 0 && v.market === 'Bazaar') {
    // остаток продаём мгновенно, дешевле, пока хватает спроса
    const iv = instantValue(ctx, id);
    if (iv) { const n = Math.min(left, demandPerHour(iv)); income += n * Math.min(iv.unit, v.unit); left -= n; }
  }
  return { income, left };
}

/**
 * Доход в час, когда на каждом заходе решают, что брать: какой сундук, платить ли за ключ. Пока рынок берёт вещь ордером, она стоит как ордер,
 * потом — как мгновенная продажа на Bazaar, а дальше ничего, и решение становится другим: ради вещи, которую некому продать, сундук не открывают.
 * @param {number} perHour заходов в час
 * @param {(price: (id: string) => number) => { cost: number, taken: { id: string, count: number, cost?: number }[] }} run один заход при таких ценах за штуку:
 *   cost — сколько заплачено, taken — что забрали: сколько штук в среднем и какая часть платы пришлась на эту вещь
 * @param {object} [first] тот же заход по полным ценам, если он уже посчитан
 * @returns {{ perHour: number, income: Map<string, number>, capped: string[], runs: { n: number, run: object }[] }} income — монет в час по вещам,
 *   capped — id вещей, которых рынок всех не возьмёт (от самой большой потери), runs — по сколько заходов в час какое решение
 */
export function sellHour(ctx, perHour, run, first = null) {
  const memo = new Map(), sold = new Map();
  const at = id => {
    let x = memo.get(id);
    if (!x) { const v = unitValue(ctx, id), iv = v?.market === 'Bazaar' ? instantValue(ctx, id) : null; memo.set(id, x = { v, can: demandPerHour(v), low: iv ? Math.min(iv.unit, v.unit) : 0, more: iv ? demandPerHour(iv) : 0 }); }
    return x;
  };
  const price = id => { const x = at(id), n = sold.get(id) || 0; return !x.v ? 0 : n < x.can ? x.v.unit : n < x.can + x.more ? x.low : 0; };
  const sum = runs => {
    const want = new Map(), income = new Map(), lost = [];
    let total = 0;
    for (const { n, run: r } of runs) {
      total -= r.cost * n;
      for (const t of r.taken) { const w = want.get(t.id) || want.set(t.id, { n: 0, cost: 0 }).get(t.id); w.n += t.count * n; w.cost += (t.cost || 0) * n; }
    }
    for (const [id, w] of want) {
      const { v } = at(id);
      if (!v || !(w.n > 0)) continue;
      const s = sellPerHour(ctx, id, v, w.n);
      const gap = w.n * v.unit - s.income;
      if (gap > 0) lost.push({ id, gap, left: s.left > w.n * 0.05 });
      income.set(id, s.income - w.cost);
      total += s.income;
    }
    return { perHour: total, income, lost, runs };
  };
  first ||= run(price);
  const one = sum([{ n: perHour, run: first }]);
  const miss = one.lost.reduce((s, x) => s + x.gap, 0);
  const capped = one.lost.filter(x => x.left && x.gap > miss * 0.02).sort((a, b) => b.gap - a.gap).map(x => x.id);
  // рынок берёт почти всё за полную цену — решение на весь час одно
  if (miss < (one.perHour + miss) * 0.03) return { perHour: one.perHour, income: one.income, capped: [], runs: one.runs };
  const runs = [], n = perHour / HOUR_PARTS;
  for (let i = 0; i < HOUR_PARTS; i++) {
    const r = i ? run(price) : first;
    runs.push({ n, run: r });
    for (const t of r.taken) sold.set(t.id, (sold.get(t.id) || 0) + t.count * n);
  }
  const { lost, ...hour } = sum(runs);
  return { ...hour, capped };
}

/**
 * Доход по списку дропов.
 * @param {import('./flips.js').MarketCtx} ctx
 * @param {{ id: string, qty?: number, chance?: number, name?: string, noMf?: boolean }[]} drops qty — среднее число штук, chance — 0..1
 * @param {{ perHour?: number, cost?: number, magicFind?: number }} [o] perHour — убийств (заходов) в час, cost — расход на одно убийство,
 *   magicFind — множит дроп в 1 + MF/100 раз (mfRoll), кроме предметов с noMf
 * @returns {{ perKill: number, steadyPerKill: number, rarePerKill: number, perHour: number, cost: number,
 *   rows: object[], unpriced: string[], capped: string[] }}
 */
export function dropIncome(ctx, drops, o = {}) {
  const perHour = Math.max(0, Number(o.perHour) || 0);
  const cost = Number(o.cost) || 0;
  const mf = Math.max(0, Number(o.magicFind) || 0);
  const rows = [], unpriced = [], capped = [];
  let perKill = 0, steady = 0, rare = 0, hourly = 0;
  for (const d of drops) {
    const base = d.chance ?? 1;
    if (!(base > 0) || !((d.qty ?? 1) > 0)) continue;
    const isRare = base < RARE_CHANCE;
    const { chance, mult } = mfRoll(base, mf, d.noMf);
    const qty = (d.qty ?? 1) * mult;
    const v = unitValue(ctx, d.id);
    const known = nameOf(ctx, d.id);
    const name = known && known !== d.id ? known : d.name || d.id;
    if (!v) { unpriced.push(name); continue; }
    const ev = chance * qty * v.unit;
    const want = chance * qty * perHour;
    const { income, left } = sellPerHour(ctx, d.id, v, want);
    if (left > want * 0.05 && left > 0) capped.push(name);
    perKill += ev;
    if (isRare) rare += ev; else steady += ev;
    hourly += income;
    rows.push({ id: d.id, name, chance, qty, unit: Math.round(v.unit), market: v.market, thin: v.thin, perKill: ev, perHour: income, rare: isRare,
      // раз в сколько часов в среднем выпадает (при заданном темпе)
      everyHours: perHour > 0 && chance > 0 ? 1 / (chance * perHour) : null });
  }
  rows.sort((a, b) => b.perKill - a.perKill);
  return { perKill, steadyPerKill: steady, rarePerKill: rare, perHour: hourly - cost * perHour, cost, rows, unpriced, capped };
}

/**
 * Сколько в среднем выбранного предмета за действие с RNG-метром: 1 / средняя длина цикла (до выпадения или до гарантии).
 * Формула вики (RNG Meter): шанс × (1 + 2 × заполнение), на полной шкале предмет гарантирован; шкала обнуляется, когда он выпал.
 * @param {number} pRoll шанс за бросок без метра
 * @param {number} rolls бросков за действие
 * @param {number} runs действий до полной шкалы
 * @param {number} [done] сколько действий шкала уже накопила
 * @returns {{ perRun: number, natural: number, cycleRuns: number, chanceBefore: number }} chanceBefore — шанс, что выпадет раньше гарантии
 */
export function meterPerRun(pRoll, rolls, runs, done = 0) {
  const n = Math.max(1, Math.round(runs));
  let alive = 1, cycle = 0;
  for (let k = Math.max(0, Math.floor(done)); k < n; k++) {
    cycle += alive;
    const p = Math.min(1, pRoll * (1 + 2 * k / n));
    alive *= Math.pow(1 - p, rolls);
  }
  const natural = 1 - Math.pow(1 - pRoll, rolls);
  return { perRun: 1 / cycle, natural, cycleRuns: cycle, chanceBefore: 1 - alive };
}

/**
 * Лучшая цель RNG-метра среди редких дропов: тот предмет, который сильнее всего поднимает доход за действие.
 * @param {{ id: string, name: string, chance: number, value: number, rare?: boolean }[]} rows chance — шанс за действие (уже с Magic Find), value — сколько приносит одна выпавшая штука,
 *   rare — базовый шанс ниже 5% (если не задано, судим по chance)
 * @param {Record<string, number>} scale очки шкалы по ID предмета (вики)
 * @param {number} xpPerAction сколько очков даёт одно действие (босс, заход)
 * @returns {{ id: string, name: string, xp: number, runs: number, avgRuns: number, natural: number, lift: number } | null} lift — прибавка монет за действие
 */
export function bestMeterTarget(rows, scale, xpPerAction) {
  if (!scale || !(xpPerAction > 0)) return null;
  let best = null;
  for (const r of rows) {
    const xp = scale[r.id];
    // редкость — по базовому шансу (rare), а не по шансу с Magic Find: иначе MF выкидывал бы законные цели метра
    const rare = r.rare ?? r.chance < RARE_CHANCE;
    if (!xp || !(r.chance > 0) || !rare || !(r.value > 0)) continue;
    const runs = xp / xpPerAction;
    const mt = meterPerRun(r.chance, 1, runs);
    const lift = (mt.perRun - mt.natural) * r.value;
    if (lift > 0 && (!best || lift > best.lift)) best = { id: r.id, name: r.name, xp, runs: Math.round(runs), avgRuns: Math.round(mt.cycleRuns), natural: mt.natural, lift };
  }
  return best;
}

/**
 * Платный сундук из двух слотов (Kuudra). Лут виден до оплаты, а открывать сундук не обязательно (вики Kismet_Feather#Usage, Vesuvius),
 * поэтому ключ тратят, только если лут дороже него. В каждом слоте ровно одна вещь, слоты независимы (вики Kuudra/Loot).
 * @param {{ value: number, chance: number, slot?: number }[]} rows value — цена выпавшего (цена × штук); без slot — лежит в сундуке всегда
 * @param {number} key цена ключа
 * @returns {{ open: number, net: number, taken: number[] }} open — доля сундуков, которые стоит открыть; net — чистыми за заход в среднем;
 *   taken — шанс забрать вещь (выпала и сундук открыт), по порядку rows
 */
export function paidChest(rows, key) {
  const sure = rows.reduce((s, r) => s + (r.slot ? 0 : r.chance * r.value), 0);
  const slot = n => {
    const list = rows.flatMap((r, i) => (r.slot === n ? [{ i, chance: r.chance, value: r.value }] : []));
    const sum = list.reduce((s, x) => s + x.chance, 0);
    // чего нет в таблице шансов, считаем выпавшим без цены; share — доля исхода: из-за округлений на вики шансы слота дают и 1,001
    if (sum < 1) list.push({ i: -1, chance: 1 - sum, value: 0 });
    return list.map(x => ({ ...x, share: x.chance / Math.max(1, sum) }));
  };
  const taken = rows.map(() => 0), second = slot(2);
  let open = 0, net = 0;
  for (const a of slot(1)) for (const b of second) {
    const gain = a.value + b.value + sure - key;
    if (gain <= 0) continue;
    open += a.share * b.share;
    net += a.share * b.share * gain;
    if (a.i >= 0) taken[a.i] += a.chance * b.share;
    if (b.i >= 0) taken[b.i] += a.share * b.chance;
  }
  open = Math.min(1, open);
  rows.forEach((r, i) => { if (!r.slot) taken[i] = r.chance * open; });
  return { open, net, taken };
}

/**
 * Одна вещь из разных слотов и сундуков — одной строкой: спрос рынка у неё один, и в разбивке она нужна один раз.
 * @param {{ id: string, name?: string, chance: number, qty: number, slot?: number }[]} rows
 * @returns {{ id: string, name?: string, chance: number, qty: number }[]} chance — шанс, что выпадет хотя бы раз (в слоте исходы складываются,
 *   слоты независимы), qty — сколько штук в среднем, когда выпала
 */
export function mergeDrops(rows) {
  const by = new Map();
  for (const r of rows) by.set(r.id, [...(by.get(r.id) || []), r]);
  return [...by.values()].map(list => {
    if (list.length === 1) return list[0];
    const slots = {};
    for (const r of list) slots[r.slot || 0] = (slots[r.slot || 0] || 0) + r.chance;
    const chance = 1 - Object.values(slots).reduce((miss, p) => miss * (1 - Math.min(1, p)), 1);
    const count = list.reduce((s, r) => s + r.chance * r.qty, 0);
    return { id: list[0].id, name: list[0].name, chance, qty: chance > 0 ? count / chance : 0 };
  });
}

/**
 * Сундуки этажа Catacombs за один заход: после босса стоят все сразу, лут виден до оплаты, забрать можно один (вики Dungeon_Reward_Chest),
 * поэтому берут тот, где прибыль больше. Сундук судим по самой выгодной вещи и по тому, что лежит в нём всегда (Essence, осколок).
 * Прочий лут не считаем: по весам и качеству с вики имитация бросков даёт на 1–11% больше этого числа на всех этажах.
 * @param {Record<string, { cost: number, drops: { id: string, name?: string, qty: number, chance: number, extra: number, value: number, sure?: boolean }[] }>} chests
 *   вид → сундук: cost — его цена, extra — надбавка к ней за вещь, value — сколько дадут за всё, что выпало (штук × цена), sure — лежит в сундуке всегда
 *   (с шансом 0,5 — одна из двух вещей)
 * @param {number} [key] цена Dungeon Chest Key: если второй по выгоде сундук окупает и её, открывают и его. 0 — без ключа
 * @returns {{ net: number, second: number, cost: number, by: Record<string, { share: number, net: number, reroll: number }>, taken: object[] }} net — чистыми за заход,
 *   second — сколько из них даёт второй сундук, cost — сколько уходит на сундуки и ключи; by — по видам сундука: share — в какой доле заходов он выгоднее всех,
 *   net — сколько из общей суммы даёт он, reroll — сколько в среднем прибавит Kismet Feather, если ни в одном сундуке нет ничего сверх обязательного;
 *   taken — что забирают: count — штук за заход, chance — шанс забрать, chest — чаще всего из какого сундука, gain — монет за заход,
 *   cost — плата (цена сундука поделена между его вещами по их цене)
 */
export function bestChest(chests, key = 0) {
  const kinds = Object.keys(chests), by = {}, all = [], worth = d => d.value - d.extra;
  let base = 0; // столько заход даёт без всякой удачи
  kinds.forEach((chest, k) => {
    const { cost, drops } = chests[chest], sure = drops.filter(d => d.sure);
    const low = sure.reduce((s, d) => s + d.chance * worth(d), -cost);
    let miss = 1;
    const add = (p, item) => {
      const gain = low + (item ? worth(item) : 0);
      if (gain > 0) all.push({ k, p, gain, item, sure });
    };
    for (const d of drops.filter(x => !x.sure).sort((a, b) => worth(b) - worth(a))) { add(miss * d.chance, d); miss *= 1 - d.chance; }
    add(miss, null);
    by[chest] = { share: 0, net: 0, reroll: 0 };
    base = Math.max(base, low);
  });
  for (const o of all) by[kinds[o.k]].reroll += o.p * Math.max(0, o.gain - base);
  const passed = kinds.map(() => 0), rows = new Map();
  let net = 0, cost = 0, second = 0;
  const take = (o, p, paid) => {
    const items = o.item ? [{ ...o.item, chance: 1 }, ...o.sure] : o.sure;
    const left = o.gain - paid, total = items.reduce((s, d) => s + d.chance * d.value, 0);
    net += p * left; cost += p * (total - left); by[kinds[o.k]].net += p * left;
    for (const d of items) {
      if (!(d.value > 0)) continue;
      const r = rows.get(d.id) || rows.set(d.id, { id: d.id, name: d.name, count: 0, chance: 0, gain: 0, cost: 0, from: {} }).get(d.id);
      const n = p * d.chance, part = n * d.value / total;
      r.count += n * d.qty; r.chance += n; r.gain += part * left; r.cost += part * (total - left); r.from[kinds[o.k]] = (r.from[kinds[o.k]] || 0) + n;
    }
  };
  // от самого выгодного исхода к худшему: passed — в какой доле заходов этот вид сундука уже дал исход лучше
  for (const o of all.sort((a, b) => b.gain - a.gain)) {
    let none = 1, one = 0; // шанс, что из других сундуков лучше ни один и что лучше ровно один
    passed.forEach((p, k) => { if (k !== o.k) { one = one * (1 - p) + none * p; none *= 1 - p; } });
    take(o, o.p * none, 0);
    by[kinds[o.k]].share += o.p * none;
    if (key > 0 && o.gain > key && one > 0) { take(o, o.p * one, key); second += o.p * one * (o.gain - key); }
    passed[o.k] = Math.min(1, passed[o.k] + o.p);
  }
  const taken = [...rows.values()].map(({ from, ...r }) => ({ ...r, chance: Math.min(1, r.chance), chest: Object.keys(from).sort((a, b) => from[b] - from[a])[0] })).sort((a, b) => b.gain - a.gain);
  return { net, second, cost, by, taken };
}

/**
 * Ради чего открывают сундук Catacombs: вещи, с которыми он окупается, — от той, что за много заходов приносит больше. Essence не показываем: она есть всегда.
 * @param {{ cost: number, drops: object[] }} chest сундук, как в bestChest
 * @returns {object[]} строки drops и к ним: gain — чистыми весь сундук, когда выпала эта вещь (обязательное в нём тоже есть), adds — сколько она прибавляет за заход
 */
export function chestReasons({ cost, drops }) {
  const worth = d => d.value - d.extra, avg = list => list.reduce((s, d) => s + d.chance * worth(d), 0);
  const sure = drops.filter(d => d.sure), low = avg(sure) - cost;
  const either = avg(sure.filter(d => d.chance < 1)); // лежит одна из двух вещей (осколки M7): в low — среднее по обеим
  return drops.filter(d => !/^ESSENCE_/.test(d.id)).map(d => {
    const gain = low + (!d.sure ? worth(d) : d.chance < 1 ? worth(d) - either : 0);
    return { ...d, gain, adds: d.chance * (d.sure ? d.value : gain - Math.max(0, low)) };
  }).filter(d => d.gain > 0).sort((a, b) => b.adds - a.adds);
}
