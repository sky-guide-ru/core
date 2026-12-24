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
 * @param {number} [cost] сколько монет стоит сама штука (цена открытия сундука)
 * @returns {{ income: number, left: number }} left — сколько штук в час девать некуда
 */
export function sellPerHour(ctx, id, v, want, cost = 0) {
  const can = want <= RARE_PER_HOUR ? Infinity : demandPerHour(v);
  let income = Math.min(want, can) * (v.unit - cost);
  let left = Math.max(0, want - can);
  if (left > 0 && v.market === 'Bazaar') {
    // остаток продаём мгновенно, дешевле, пока хватает спроса
    const iv = instantValue(ctx, id);
    if (iv) { const n = Math.min(left, (iv.volumeDay * DEMAND_SHARE.bazaar) / 24); income += n * Math.max(0, Math.min(iv.unit, v.unit) - cost); left -= n; }
  }
  return { income, left };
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
 * Ценность сундука данжа: игрок видит содержимое до покупки и открывает, только если выгодно,
 * поэтому каждый предмет даёт шанс × max(0, цена − стоимость открытия).
 * @param {{ id: string, chance: number, cost: number }[]} list
 * @param {number} [extraCost] ещё расход, который платят только при открытии (Dungeon Chest Key для второго сундука)
 * @returns {{ ev: number, rows: object[], unpriced: string[] }}
 */
export function chestValue(ctx, list, extraCost = 0) {
  const rows = [], unpriced = [];
  let ev = 0;
  for (const d of list) {
    const v = unitValue(ctx, d.id);
    const known = nameOf(ctx, d.id);
    const name = known && known !== d.id ? known : d.name || d.id;
    if (!v) { unpriced.push(name); continue; }
    const gain = Math.max(0, v.unit - d.cost - extraCost);
    ev += d.chance * gain;
    if (gain > 0) rows.push({ id: d.id, name, chance: d.chance, unit: Math.round(v.unit), cost: d.cost, perRun: d.chance * gain, thin: v.thin });
  }
  rows.sort((a, b) => b.perRun - a.perRun);
  return { ev, rows, unpriced };
}
