// Аксессуары: сколько Accessory Power, что даёт, как получить, место в линейке, требования и шаги плана «что сделать дальше».
// Чистые функции над базой NEU и ценами — их зовёт analyzeAccessories (parse/gear.js).
import { neu, allAccessories, itemName } from '../neu.js';
import { prices, buyPriceOf, priceOf } from '../prices.js';
import { indexNeu, reqRu, shopReqRu, npcWhen, costLine } from '../analysis/obtain.js';
import { checkCrafttext, collectionsFromNeu } from '../market/requirements.js';
import { darkAuctionOf } from '../analysis/dark-auction.js';
import { itemProps, canSellCopy } from '../lib/item-props.js';
import { npcCoinPrice } from '../lib/npc-shop.js';
import { offerTerms, floorReqs } from '../catalog/shops.js';
import { priceCard, CRAFT_WORTH } from '../catalog/price.js';
import { placeClosed } from '../catalog/modes.js';
import { getCatalog } from '../plan/catalog-link.js';
import { FREE_ACCESSORIES as FREE, codexRarity, registerCost } from '../catalog/accessory-bag.js';
import { RARITY } from '../items-ru/lib/glossary.js';
import { fmtCoins, fmtNum } from '../advisor/lib/util.js';
import { ru } from '../../i18n/msg.js';
import { apOfRarity, apMultOf, isAbicase, ABICASE } from '../catalog/powers.js';
import { itemAccess } from '../calc/item-access.js';
import { slotPrice } from '../calc/bag-slots.js';

const ORDER = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
export const up1 = r => ORDER[Math.min(ORDER.indexOf(r) + 1, 5)] || r;
export const ENRICH_ID = 'ACCESSORY_ENRICHMENT';

// Строка лора «Strength: +3» → ключ фильтра «Что даёт»; берём первую строку со статом
const STAT_KEYS = [
  [/^(Strength)$/, 'str'], [/^(Crit Damage)$/, 'cd'], [/^(Crit Chance)$/, 'cc'], [/^(Intelligence)$/, 'int'],
  [/^(Health|Vitality|Health Regen)$/, 'hp'], [/^(Defense|True Defense)$/, 'def'], [/^(Speed)$/, 'speed'],
  [/^(Magic Find|Pet Luck)$/, 'mf'], [/^(Sea Creature Chance|Fishing Speed|Treasure Chance|Trophy Fish Chance|Trophy Chance)$/, 'fish'],
  [/^(Farming Fortune|Farming Wisdom)$/, 'farm'], [/^(Mining Speed|Mining Fortune|Pristine)$/, 'mining'],
  [/^(Ferocity|Bonus Attack Speed|Attack Speed)$/, 'atk'],
];
const strip = s => String(s || '').replace(/§./g, '').trim();

/** Очки из описания вещи: «Accessory Power: +14» (игра уже учла Recombobulator, контакты Abicase и двойные очки Hegemony); строки нет — null */
export function loreAp(lore) {
  for (const line of lore || []) {
    const m = /^Accessory Power: ?\+?([\d,]+)/.exec(strip(line));
    if (m) return Number(m[1].replace(/,/g, ''));
  }
  return null;
}

/** Сколько очков даёт аксессуар этой редкости у этого игрока: таблица справочника, Hegemony вдвое, Abicase ещё и за контакты Abiphone */
export const apFor = (id, rarity, member) => apOfRarity(rarity) * apMultOf(id)
  + (isAbicase(id) ? Math.floor((member?.abiphone?.active?.length || 0) / ABICASE.contacts) : 0);

// Аксессуар без строки «Accessory Power» в описании очков не даёт (Kuudra Follower Artifact, Personal Compactor из старых версий).
// В базе без таких строк верим редкости
let shownMemo = null;
export function givesAp(item) {
  if (shownMemo?.items !== neu.items) shownMemo = { items: neu.items, shown: allAccessories().some(a => loreAp(a.lore) != null) };
  return !shownMemo.shown || loreAp(item?.lore) != null;
}

/** Цена в Bits у NPC (чехлы Abiphone — у Elizabeth) или Infinity */
export const bitsOf = id => Math.min(Infinity, ...(indexNeu(neu.items).npc.get(id) || []).map(o => (o.cost.length === 1 && /_BITS?$/.test(o.cost[0].id) ? o.cost[0].count : Infinity)));

export function statOf(item) {
  for (const line of item?.lore || []) {
    const m = /^([A-Z][A-Za-z ]+?): ?[+-]?[\d.,]+%?/.exec(strip(line));
    if (!m) continue;
    const k = STAT_KEYS.find(([re]) => re.test(m[1]));
    if (k) return k[1];
  }
  return 'util';
}

const COIN = 'SKYBLOCK_COIN';
const npcTitle = id => strip(neu.items.get(id)?.name || id).replace(/\s*\(NPC\)$/, '');
// NPC, к которому в этом режиме не попасть (Stranded: только свой остров и Island NPCs)
const npcShut = (npc, mode) => placeClosed(`npc:${npc}`, mode?.id, getCatalog());
const offersOf = (id, mode) => (indexNeu(neu.items).npc.get(id) || []).filter(o => !npcShut(o.npc, mode));
const given = (id, mode) => [FREE.codex, FREE.register].find(x => x.id === id && !npcShut(x.npcId, mode));

// Откуда берётся: NPC за монеты, крафт, моб, Dark Auction, обмен у NPC, иначе — купить (Bazaar или аукцион).
// mode — режим профиля (lib/profile-mode.js): без рынка (Ironman, Stranded, Bingo) вместо Bazaar и аукциона — «другое»
// (события, сундуки), Dark Auction — только если он открыт (у Ironman есть, у Stranded и Bingo нет)
export function howOf(id, mode) {
  const idx = indexNeu(neu.items), offers = offersOf(id, mode);
  const market = mode?.market !== false;
  if (darkAuctionOf(id) && (mode?.darkAuction ?? market)) return 'da';
  if (given(id, mode) || offers.some(o => o.cost.every(c => c.id === COIN))) return 'npc';
  if (idx.craft.has(id) || idx.forge.has(id)) return 'craft';
  if (idx.drops.has(id)) return 'drop';
  // обмен без NPC — жители на острове Stranded, в других режимах его нет
  if (offers.length || (idx.trade.get(id) || []).some(o => o.npc || mode?.id === 'island')) return 'trade';
  if (!market) return 'other';
  if (prices.bazaar.has(id)) return 'bazaar';
  // Soulbound и вещи Rift без права выноса на аукционе не бывают: их дают квест, веха или событие
  return itemProps(id)?.auctionable === false || !canSellCopy({ lore: neu.items.get(id)?.lore }) ? 'other' : 'ah';
}

/** Что мешает купить это у NPC сейчас: locked — точно не выполнено, cond — нужно, но в профиле не видно, wait — NPC сейчас этого не продаёт */
function offerState(id, o, member, now) {
  const t = offerTerms(id, o.npc), when = npcWhen(o.npc, { items: neu.items, now }, id);
  const need = t.reqNode ? itemAccess({ requirements: floorReqs(t.reqNode) }, member).missing : [];
  const text = ok => need.filter(c => c.ok === ok).map(c => c.text);
  // событие без даты в календаре (мэр, Carnival, Bingo) — условие, а не ожидание
  const cond = [...text(null), t.reqNode ? null : shopReqRu(t.req || o.req), when && when.active == null ? when.short || when.text : null].filter(Boolean);
  return {
    ...(text(false).length ? { locked: text(false).join(' и ') } : {}), ...(cond.length ? { cond: cond.join(' и ') } : {}),
    ...(when?.active === false ? { wait: when.wait ? ru`${when.short}, примерно через ${when.wait}` : when.short } : {}),
  };
}

/** Купить сейчас нельзя: 1 — ждать (нет лотов, NPC ушёл), 2 — сначала требование, 0 — можно */
export const blocked = r => (r?.noLots || r?.wait ? 1 : 0) + (r?.locked || r?.cond ? 2 : 0);

const matPrice = id => buyPriceOf(id) || priceOf(id) || 0;
/**
 * Скрафтить самому (себестоимость — справочник, catalog/price.js). Материалы, которые есть на Bazaar, — готовыми: делать Enchanted из сырья
 * дешевле, но это десятки тысяч штук. Чего на Bazaar нет (младшие версии), — купить или тоже скрафтить; свою младшую версию рецепт берёт в обмен.
 * @returns {{ price: number, parts: string, forge?: true, swap?: true }|null}  null — рецепта нет, он ещё закрыт (reqOf) или у материала нет цены
 */
function craftWay(id, member, own) {
  const cat = getCatalog();
  if (!cat?.items?.[id] || reqOf(id, member)) return null;
  const has = x => !!own?.has(x), market = { info: x => { const buy = matPrice(x); return buy ? { quote: { buy } } : null; } };
  const c = priceCard(id, cat, market, { depth: 3, own: has, make: x => !prices.bazaar.has(x) && !reqOf(x, member) })?.craft;
  if (!c?.cost) return null;
  const { kind, inputs } = cat.sources[c.via];
  return { price: c.cost, parts: inputs.map(x => `${x.count > 1 ? `${fmtNum(x.count)}× ` : ''}${itemName(x.id)}`).join(' + '), ...(kind === 'forge' ? { forge: true } : {}), ...(inputs.some(x => x.count === 1 && has(x.id)) ? { swap: true } : {}) };
}

/**
 * Где взять аксессуар и почём — одним ответом, чтобы подпись, цена и условие были об одном и том же способе.
 * @param {string} id
 * @param {{ mode?: object, member?: object, own?: Map, now?: number }} [o]  own — свои аксессуары: младшую версию NPC берёт в обмен
 * @returns {{ how: string, at: 'npc'|'craft'|'bazaar'|'ah'|null, price: number, npc?: string, pay?: string, parts?: string, forge?: boolean, swap?: boolean, buys?: number, locked?: string, cond?: string, wait?: string, noLots?: boolean }}
 *   how — откуда берётся (howOf), at — где действует цена price: craft — материалы заметно дешевле готового (CRAFT_WORTH) или готового не купить,
 *   parts — рецепт, forge — его делают в Forge; npc — у кого, pay — чем он берёт, если не монетами;
 *   swap — в цену уже входит обмен своей младшей версии; buys — сколько покупок слотов у Jacobus осталось до подарка;
 *   locked, cond, wait — что мешает (offerState), noLots — на аукционе сейчас пусто
 */
export function wayOf(id, { mode, member = null, own = null, now = Date.now() } = {}) {
  const how = howOf(id, mode), market = mode?.market !== false, gift = given(id, mode);
  if (gift === FREE.register) {
    const bought = Number(member?.bagUpgrades) || 0;
    return bought < gift.purchases ? { how, at: 'npc', price: registerCost(bought), npc: gift.npc, buys: gift.purchases - bought } : { how, at: 'npc', price: gift.lost.coins, npc: gift.lost.npc };
  }
  if (gift) return { how, at: null, price: 0, npc: gift.npc, ...(codexRarity(member?.bestiaryMilestone || 0) ? {} : { locked: `Bestiary Milestone ${gift.steps[0][0]}` }) };
  const offers = offersOf(id, mode).map(o => {
    const rest = o.cost.filter(c => !(own?.has(c.id) && c.count === 1));
    const coins = rest.length && rest.every(c => c.id === COIN) ? rest.reduce((s, c) => s + c.count, 0) / (o.count || 1) : 0;
    return { npc: npcTitle(o.npc), coins, swap: rest.length < o.cost.length, pay: costLine(o.cost, neu.items), ...offerState(id, o, member, now) };
  }).sort((a, b) => blocked(a) - blocked(b) || (a.coins || Infinity) - (b.coins || Infinity));
  const coin = offers.find(o => o.coins > 0), sold = market ? priceOf(id) : 0;
  const noLots = !!sold && prices.bin.size > 0 && !prices.bazaar.has(id) && !prices.bin.has(id);
  const made = market ? craftWay(id, member, own) : null, atNpc = coin && !blocked(coin) ? coin.coins : Infinity;
  if (made && made.price < CRAFT_WORTH * Math.min(sold && !noLots ? sold : Infinity, atNpc)) return { how: 'craft', at: 'craft', ...made };
  // у NPC дешевле или больше нигде; пока к нему нельзя, на рынке купить можно
  if (coin && (!sold || (!blocked(coin) && (noLots || coin.coins <= sold)))) {
    const { coins, pay, swap, ...rest } = coin;
    return { how, at: 'npc', price: coins, ...(swap ? { swap } : {}), ...rest };
  }
  if (sold) return { how, at: prices.bazaar.has(id) ? 'bazaar' : 'ah', price: sold, ...(noLots ? { noLots } : {}) };
  if (!offers.length) return { how, at: null, price: 0 };
  const { coins, swap, ...rest } = offers[0];
  return { how, at: null, price: 0, ...rest };
}

/**
 * Что игрок может забрать бесплатно прямо сейчас: Beastslayer's Codex с вехи Bestiary (или подержать свой в инвентаре — редкость вырастет)
 * и новые Personal Compactor вместо списанных.
 * @param {object} o
 * @param {Map<string, object>} o.own  свои аксессуары — в сумке и вне её, id → предмет
 * @param {string|null} o.legacy  списанный Personal Compactor, если есть
 * @param {object} o.member
 * @param {object} [o.mode]  режим профиля
 * @param {(id: string, rarity: string) => number} o.ap
 * @returns {Array<{ id: string, name: string, rarity: string, gain: number, ids: string[], slots: number, text: string }>}  slots — сколько новых мест займёт
 */
export function freeAccessories({ own, legacy, member, mode, ap }) {
  const out = [], name = id => strip(neu.items.get(id)?.name || id);
  const C = FREE.codex, ms = member?.bestiaryMilestone || 0, rarity = codexRarity(ms), mine = own.get(C.id);
  if (rarity && neu.items.has(C.id) && !npcShut(C.npcId, mode)) {
    const gain = ap(C.id, rarity) - (mine ? ap(C.id, mine.rarity) : 0);
    if (gain > 0) out.push({ id: C.id, name: name(C.id), rarity, gain, ids: [C.id], slots: mine ? 0 : 1, text: mine
      ? ru`Bestiary Milestone ${ms} уже есть: подержи Codex в инвентаре, и редкость вырастет до ${RARITY[rarity] || rarity}`
      : ru`Bestiary Milestone ${ms} уже есть: забери у ${C.npc} (${C.place}). Если Codex потерян, его продаёт ${C.lost.npc} за ${fmtCoins(C.lost.coins)}` });
  }
  const fresh = legacy ? FREE.reclaim.to.filter(id => neu.items.has(id) && !own.has(id)) : [];
  if (fresh.length) out.push({ id: legacy, name: name(legacy), rarity: neu.items.get(fresh[0]).rarity, gain: fresh.reduce((s, id) => s + ap(id, neu.items.get(id).rarity), 0), ids: fresh, slots: fresh.length,
    text: ru`Списанный предмет, очков не даёт. Команда ${FREE.reclaim.command} меняет его на новые Personal Compactor для скиллов: до ${FREE.reclaim.to.length} шт.` });
  return out;
}

let collMemo = null;
function collections() {
  if (!collMemo || collMemo.items !== neu.items) collMemo = { items: neu.items, map: collectionsFromNeu(neu.items) };
  return collMemo.map;
}

const both = (a, b) => [...new Set([a, b].filter(Boolean))].join(' и ');
/**
 * Требование самого аксессуара (Slayer, Catacombs…): пока не выполнено, он не работает.
 * @param {object} [way]  что мешает купить (wayOf) — складывается сюда же
 * @returns {{ locked?: string, cond?: string }}  locked — точно не выполнено, cond — в профиле не видно (песни Melody, ранг Frog Collector)
 */
export function lockOf(id, member, way = {}) {
  const need = itemAccess({ id }, member, { items: neu.items }).missing, text = ok => need.filter(c => c.ok === ok).map(c => c.text).join(' и ');
  const locked = both(way.locked, text(false)), cond = both(way.cond, text(null));
  return { ...(locked ? { locked } : {}), ...(cond ? { cond } : {}) };
}

// Требование рецепта, которое игрок ещё не выполнил (текст по-русски) или null
export function reqOf(id, member) {
  const it = neu.items.get(id);
  if (!it || !member) return null;
  // Одно и то же требование часто записано в обоих полях NEU: «Blaze Slayer 3» и BLAZE_3. Уровень Slayer в тексте игры важнее: поле
  // slayer_req после патча отстаёт (Ethologist Talisman: в тексте Wolf Slayer 6, в поле WOLF_7)
  const sl = / Slayer \d/.test(it.crafttext || '') ? null : /^([A-Z]+)_(\d+)$/.exec(it.slayer_req || '');
  const text = [...new Set([...String(it.crafttext || '').replace(/^Requires:?\s*/i, '').trim().split(/\s*&\s*/), sl ? `${sl[1][0]}${sl[1].slice(1).toLowerCase()} Slayer ${sl[2]}` : ''])]
    .filter(Boolean).join(' & ');
  if (!text) return null;
  const r = checkCrafttext(text, member, collections());
  return r.missing.length ? reqRu(r.missing.join(' & ')) : null;
}

// Место в линейке: [номер, всего] — Talisman → Ring → Artifact → Relic
export function tierOf(id, up, coveredBy) {
  const same = x => (up[x] || []).includes(id) && (up[id] || []).includes(x); // равные версии (модели Abicase) — не ступени
  const lower = [...coveredBy(id, up)].filter(x => !same(x)).length;
  return [lower + 1, lower + 1 + (up[id] || []).filter(x => !same(x)).length];
}

const per = (s, slot = 0) => (s.gain > 0 && s.cost ? (s.cost + slot) / s.gain : Infinity);
/**
 * Порядок шагов: по цене за 1 AP вместе с местом в сумке. Пока в Accessory Bag ещё могут быть свободные слоты (bag.free), новый аксессуар
 * стоит только своих денег, дальше — ещё и слот у Jacobus: slot — его цена, она уже внутри cost. Старшая версия своего аксессуара и
 * Recombobulator места не занимают. За пятую покупку Jacobus дарит Jacobus Register (gift): оставшиеся до неё покупки — отдельный шаг,
 * после него часть слотов уже оплачена.
 * @param {object[][]} families  новые аксессуары: из одного семейства в сумке работает один, поэтому берём одну версию — выгодную с учётом слота
 * @param {object[]} rest  остальные шаги
 * @param {object|null} gift  шаг «Jacobus Register», если его ещё не подарили
 */
function inOrder(families, rest, bag, gift = null) {
  const out = [], queue = [...rest].sort((x, y) => per(x) - per(y) || (x.cost || Infinity) - (y.cost || Infinity)), left = [...families];
  const paid = gift ? 2 * gift.buys : 0; // столько слотов оплачено, когда подарок получен
  let taken = 0, got = false; // новых аксессуаров уже в очереди; подарок уже взят
  while (left.length || (gift && !got)) {
    const extra = bag ? taken - bag.free : -1; // каким по счёту докупленным слотом станет следующий; у Jacobus они идут парами
    const slot = extra < 0 || (got && extra < paid) ? 0 : slotPrice(bag.bought + (extra >> 1));
    if (gift && !got) {
      const begun = Math.max(0, extra + 1) >> 1, buys = gift.buys - begun, reg = { ...gift, buys, slots: 2 * buys, cost: registerCost(bag.bought + begun) };
      const rival = Math.min(per(queue[0] || {}), ...left.flat().map(r => per(r, slot)));
      // последняя покупка до подарка — всегда вместе с ним
      if (per(reg) <= rival || (buys === 1 && slot && extra % 2 === 0)) { out.push(reg); got = true; taken++; continue; }
    }
    if (!left.length) { out.push(queue.shift()); continue; }
    let best = null, at = 0;
    left.forEach((rows, i) => { for (const r of rows) if (!best || per(r, slot) < per(best, slot)) { best = r; at = i; } });
    if (queue.length && per(queue[0]) <= per(best, slot)) { out.push(queue.shift()); continue; }
    left.splice(at, 1);
    taken++;
    out.push(slot ? { ...best, cost: best.cost + slot, slot } : best);
  }
  return [...out, ...queue];
}

/**
 * Шаги «что сделать дальше»: купить недостающий, поднять tier, Recombobulator, Accessory Enrichment.
 * cost — монеты (null, если цены нет), gain — +AP; у Enrichment gain 0 и tuning 1. at, npc — где эта цена действует; locked, cond, wait,
 * noLots — почему сейчас не купить (wayOf). У Jacobus Register buys — сколько покупок слотов до подарка, slots — сколько слотов они дают.
 * ap(id, rarity) — сколько очков даёт аксессуар;
 * bag — { free, bought }: сколько слотов в сумке ещё может быть свободно и сколько раз их покупали у Jacobus.
 */
export function accSteps({ list, missing, ap = apFor, noMarket = false, bag = null }) {
  const steps = [];
  // Без рынка (Ironman, Stranded, Bingo) Recombobulator, Enrichment и старшие версии не купить: цена только у NPC за монеты
  const buy = noMarket ? id => npcCoinPrice(neu.items, id) || null : id => buyPriceOf(id) || priceOf(id) || null;
  const recombPrice = buy('RECOMBOBULATOR_3000');
  const enrichPrice = buy(ENRICH_ID);
  // недостающие: по одному на семейство — самый дешёвый за 1 AP из тех, что сейчас можно купить и носить (без лотов — только если других нет)
  // готовый аксессуар с рынка рецепта не требует: req — только там, где его делают самому
  const flags = r => ({ req: (!r?.at && r?.req) || null, ...Object.fromEntries(['at', 'npc', 'parts', 'forge', 'locked', 'cond', 'wait', 'noLots'].filter(k => r?.[k]).map(k => [k, r[k]])) });
  const fam = new Map();
  let gift = null;
  for (const r of missing) {
    if (!r.price || r.upgradeFrom || r.free) continue; // апгрейд своего — это шаг «tier», бесплатное покупать не надо
    const key = [...(r.family || [r.id])].sort()[0], cur = fam.get(key);
    const step = { kind: 'buy', id: r.id, name: r.name, rarity: r.rarity, cost: r.price, gain: r.gain, how: r.how, stat: r.stat, ...flags(r) };
    if (r.buys && bag) { gift = { ...step, buys: r.buys }; continue; }
    if (!cur || blocked(r) < blocked(cur[0])) fam.set(key, [step]); else if (blocked(r) === blocked(cur[0])) cur.push(step);
  }
  // купить сейчас нельзя (нет лотов, не выполнено требование) — в очередь за местом в сумке не ставим
  const fresh = [];
  for (const rows of fam.values()) if (blocked(rows[0])) steps.push(rows.reduce((a, b) => (per(b) < per(a) ? b : a))); else fresh.push(rows);
  const row = new Map(missing.map(r => [r.id, r]));
  for (const a of list) {
    if (!a.active) continue;
    if (a.next) {
      const nr = a.recomb ? up1(a.next.rarity) : a.next.rarity;
      const gain = ap(a.next.id, nr) - a.mp;
      const r = row.get(a.next.id), full = (noMarket ? npcCoinPrice(neu.items, a.next.id) : buyPriceOf(a.next.id)) || 0;
      // младшую из Museum или Soulbound не продать — без вычета; у NPC и у крафта цена своя (wayOf): младшая идёт в обмен или в рецепт
      const cost = r?.at === 'npc' || r?.at === 'craft' ? r.price : full ? Math.max(full - (a.sellable === false ? 0 : a.value || 0), full * 0.1) : null;
      if (gain > 0) steps.push({ kind: 'tier', id: a.id, name: a.next.name, target: a.next.id, from: a.name, rarity: nr, cost, gain, ...flags(r) });
    }
    if (a.canRecomb) steps.push({ kind: 'recomb', id: a.id, name: a.name, rarity: a.rarity, to: up1(a.rarity), cost: recombPrice, gain: ap(a.id, up1(a.rarity)) - ap(a.id, a.rarity) });
    if (a.canEnrich && !a.enrichment) steps.push({ kind: 'enrich', id: a.id, name: a.name, rarity: a.rarity, cost: enrichPrice, gain: 0, tuning: 1 });
  }
  return { steps: inOrder(fresh, steps, bag, gift), enrichPrice };
}
