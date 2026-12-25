// Аксессуары: сколько Accessory Power, что даёт, как получить, место в линейке, требования и шаги плана «что сделать дальше».
// Чистые функции над базой NEU и ценами — их зовёт analyzeAccessories (parse/gear.js).
import { neu, allAccessories } from '../neu.js';
import { prices, buyPriceOf, priceOf } from '../prices.js';
import { indexNeu, reqRu } from '../analysis/obtain.js';
import { checkCrafttext, collectionsFromNeu } from '../market/requirements.js';
import { darkAuctionOf } from '../analysis/dark-auction.js';
import { itemProps } from '../lib/item-props.js';
import { npcCoinPrice } from '../lib/npc-shop.js';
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

// Как получить: у NPC за монеты, крафт, выбить с моба, Dark Auction, иначе — купить (Bazaar или аукцион).
// mode — режим профиля (lib/profile-mode.js): без рынка (Ironman, Stranded, Bingo) вместо Bazaar и аукциона — «другое»
// (события, сундуки, обмен), Dark Auction — только если он открыт (у Ironman есть, у Stranded и Bingo нет)
export function howOf(id, mode) {
  const idx = indexNeu(neu.items);
  const market = mode?.market !== false;
  if (darkAuctionOf(id) && (mode?.darkAuction ?? market)) return 'da';
  if ((idx.npc.get(id) || []).some(o => o.cost.every(c => c.id === 'SKYBLOCK_COIN'))) return 'npc';
  if (idx.craft.has(id) || idx.forge.has(id)) return 'craft';
  if (idx.drops.has(id)) return 'drop';
  // обмен без NPC — жители на острове Stranded, в других режимах его нет
  if (idx.npc.has(id) || (idx.trade.get(id) || []).some(o => o.npc || mode?.id === 'island')) return 'npc';
  if (!market) return 'other';
  if (prices.bazaar.has(id)) return 'bazaar';
  // Soulbound и вещи Rift без права выноса на аукционе не бывают: их дают квест, веха или событие
  return itemProps(id)?.auctionable === false ? 'other' : 'ah';
}

let collMemo = null;
function collections() {
  if (!collMemo || collMemo.items !== neu.items) collMemo = { items: neu.items, map: collectionsFromNeu(neu.items) };
  return collMemo.map;
}

/** Требование самого аксессуара (Slayer, Catacombs…), которое игрок ещё не выполнил, или null: такой пока не работает */
export function lockOf(id, member) {
  return itemAccess({ id }, member, { items: neu.items }).missing.filter(c => c.ok === false).map(c => c.text).join(' и ') || null;
}

// Требование рецепта, которое игрок ещё не выполнил (текст по-русски) или null
export function reqOf(id, member) {
  const it = neu.items.get(id);
  if (!it || !member) return null;
  const sl = /^([A-Z]+)_(\d+)$/.exec(it.slayer_req || '');
  // Одно и то же требование часто записано в обоих полях NEU: «Blaze Slayer 3» и BLAZE_3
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
 * Recombobulator места не занимают.
 * @param {object[][]} families  новые аксессуары: из одного семейства в сумке работает один, поэтому берём одну версию — выгодную с учётом слота
 * @param {object[]} rest  остальные шаги
 */
function inOrder(families, rest, bag) {
  const out = [], queue = [...rest].sort((x, y) => per(x) - per(y) || (x.cost || Infinity) - (y.cost || Infinity)), left = [...families];
  let taken = 0; // новых аксессуаров уже в очереди
  while (left.length) {
    const extra = bag ? taken - bag.free : -1; // каким по счёту докупленным слотом станет следующий; у Jacobus они идут парами
    const slot = extra < 0 ? 0 : slotPrice(bag.bought + (extra >> 1));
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
 * cost — монеты (null, если цены нет), gain — +AP; у Enrichment gain 0 и tuning 1.
 * ap(id, rarity) — сколько очков даёт аксессуар; locked — требование самого аксессуара, пока оно не выполнено;
 * bag — { free, bought }: сколько слотов в сумке ещё может быть свободно и сколько раз их покупали у Jacobus.
 */
export function accSteps({ list, missing, ap = apFor, noMarket = false, bag = null }) {
  const steps = [];
  // Без рынка (Ironman, Stranded, Bingo) Recombobulator, Enrichment и старшие версии не купить: цена только у NPC за монеты
  const buy = noMarket ? id => npcCoinPrice(neu.items, id) || null : id => buyPriceOf(id) || priceOf(id) || null;
  const recombPrice = buy('RECOMBOBULATOR_3000');
  const enrichPrice = buy(ENRICH_ID);
  // недостающие: по одному на семейство — самый дешёвый за 1 AP из тех, что сейчас можно купить и носить (без лотов — только если других нет)
  const blocked = r => (r.noLots ? 1 : 0) + (r.locked ? 2 : 0);
  const flags = r => ({ req: r?.req || null, ...(r?.locked ? { locked: r.locked } : {}), ...(r?.noLots ? { noLots: true } : {}) });
  const fam = new Map();
  for (const r of missing) {
    if (!r.price || r.upgradeFrom) continue; // апгрейд своего — это шаг «tier»
    const key = [...(r.family || [r.id])].sort()[0], cur = fam.get(key);
    const step = { kind: 'buy', id: r.id, name: r.name, rarity: r.rarity, cost: r.price, gain: r.gain, how: r.how, stat: r.stat, ...flags(r) };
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
      const full = (noMarket ? npcCoinPrice(neu.items, a.next.id) : buyPriceOf(a.next.id)) || 0;
      // младшую из Museum или Soulbound не продать — без вычета
      const cost = full ? Math.max(full - (a.sellable === false ? 0 : a.value || 0), full * 0.1) : null;
      if (gain > 0) steps.push({ kind: 'tier', id: a.id, name: a.next.name, target: a.next.id, from: a.name, rarity: nr, cost, gain, ...flags(row.get(a.next.id)) });
    }
    if (a.canRecomb) steps.push({ kind: 'recomb', id: a.id, name: a.name, rarity: a.rarity, to: up1(a.rarity), cost: recombPrice, gain: ap(a.id, up1(a.rarity)) - ap(a.id, a.rarity) });
    if (a.canEnrich && !a.enrichment) steps.push({ kind: 'enrich', id: a.id, name: a.name, rarity: a.rarity, cost: enrichPrice, gain: 0, tuning: 1 });
  }
  return { steps: inOrder(fresh, steps, bag), enrichPrice };
}
