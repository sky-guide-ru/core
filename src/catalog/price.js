// Живой слой цен к карточке справочника. Карточка неизменна в версии, цены — на момент запроса.
// Чистая функция: функции рынка передаёт сервер (core/src/prices.js: priceInfo).

import { profileMode } from '../lib/profile-mode.js';

const INF = Number.POSITIVE_INFINITY;
/** Во столько монет оцениваем дорогу до NPC не из Hub: Fishing Rod за 50 монет у Fishing Merchant ближе, чем за 20 на Lotus Atoll */
const WALK = 1000;

/** Крафт вместо готовой вещи — когда материалы заметно дешевле, хотя бы на пятую часть: ради меньшего собирать их незачем */
export const CRAFT_WORTH = 0.8;

/**
 * Вещь у NPC за монеты и предметы: самый дешёвый обмен с ценой того, что отдаёшь (Ophelia: Cleaver + 80 000 → Super Cleaver, + 800 000 →
 * Hyper Cleaver). Предмет на обмен берётся там, где дешевле: на рынке, у NPC за монеты или таким же обменом (глубина depth); свой (own) — даром.
 * @param {string} id
 * @param {{ items: object, sources: object }} cat  справочник
 * @param {{ price?: (id: string) => number, own?: (id: string) => boolean, open?: (npc: string, id: string) => boolean, depth?: number }} [o]  price — цена
 *   покупки на рынке, 0 — рынка нет; open — продаст ли NPC эту вещь игроку сейчас
 * @returns {{ cost: number, steps: { id: string, npc: string, coins: number, gives: { id: string, count: number }[] }[], buys: { id: string, count: number, cost: number }[], own: string[] }|null}
 *   cost — всего монет; steps — покупки у NPC по порядку (последняя — id), gives — что отдают кроме монет; buys — что для обмена взять на рынке;
 *   own — свои вещи на обмен; null — у NPC не продаётся или предмет на обмен негде купить
 */
export function npcTrade(id, cat, o = {}) {
  const { price = () => 0, own = () => false, open = () => true, depth = 4 } = o;
  let best = null, near = INF;
  for (const sid of cat?.items?.[id]?.sources || []) {
    const s = cat.sources?.[sid];
    if (s?.kind !== 'npc_shop' || !s.by || !(s.coins > 0 || s.inputs?.length) || !open(s.by, id)) continue;
    let cost = s.coins || 0;
    const steps = [], buys = [], mine = [];
    for (const i of s.inputs || []) {
      const count = i.count || 1;
      if (count === 1 && own(i.id)) { mine.push(i.id); continue; }
      const market = price(i.id) || INF, sub = depth > 0 ? npcTrade(i.id, cat, { ...o, depth: depth - 1 }) : null;
      if (sub && sub.cost <= market) { cost += sub.cost * count; steps.push(...sub.steps); buys.push(...sub.buys); mine.push(...sub.own); }
      else { cost += market * count; buys.push({ id: i.id, count, cost: market * count }); }
    }
    cost = Math.round(cost / (s.count || 1));
    const way = cost + (cat.nodes?.[`npc:${s.by}`]?.island === 'hub' ? 0 : WALK);
    if (!(cost > 0 && Number.isFinite(cost) && way < near)) continue;
    near = way;
    best = { cost, steps: [...steps, { id, npc: s.by, coins: Math.round((s.coins || 0) / (s.count || 1)), gives: (s.inputs || []).map(i => ({ id: i.id, count: i.count || 1 })) }], buys, own: mine };
  }
  return best;
}

/**
 * @param {string} id
 * @param {{ items: object, sources: object }} cat  справочник
 * @param {{ info: (id: string) => ({ quote?: object|null, sold?: object|null, trend?: object|null }|null) }} market
 * @param {{ depth?: number, gameMode?: string, own?: (id: string) => boolean, make?: (id: string) => boolean }} [opt]  gameMode профиля: без рынка (Ironman/Stranded/Bingo) цены рынка не учитываются;
 *   own — вещи игрока: своя основа в самом рецепте вещи (Necron's Blade для Hyperion) в себестоимость не входит;
 *   make — какие ингредиенты можно сделать самому (по умолчанию все); остальные — только купить
 */
export function priceCard(id, cat, market, opt = {}) {
  const card = cat.items[id];
  if (!card) return null;
  const memo = new Map();
  const noMarket = profileMode(opt.gameMode).market === false;
  const buyOf = x => { if (noMarket) return 0; const q = market.info(x)?.quote; return q ? (q.buy || (q.market === 'ah' ? q.sell : 0) || 0) : 0; };
  const npcBuy = x => {
    let best = INF;
    for (const sid of cat.items[x]?.sources || []) {
      const s = cat.sources[sid];
      if (s?.kind === 'npc_shop' && !(s.inputs || []).length && s.coins > 0) best = Math.min(best, s.coins / (s.count || 1));
    }
    return best;
  };
  // Себестоимость: самый дешёвый крафт/кузница, ингредиенты — min(рынок, NPC, свой крафт) на глубину depth. Ковать ингредиент самому — часы на каждую
  // штуку (Refined Mithril — 6): если его можно купить, в счёт идёт покупка, как и в «Как получить» (analysis/obtain.js costTree). duration — сколько
  // секунд ждать Forge: сама вещь и ингредиенты, которых не купить
  const craftCost = (x, depth) => {
    const key = `${x}|${depth}`;
    if (memo.has(key)) return memo.get(key);
    memo.set(key, { cost: INF });
    let best = INF, how = null, duration = 0;
    const ready = x !== id && (buyOf(x) > 0 || Number.isFinite(npcBuy(x)));
    for (const sid of cat.items[x]?.sources || []) {
      const s = cat.sources[sid];
      if (!s || (s.kind !== 'craft' && s.kind !== 'forge') || (ready && s.kind === 'forge')) continue;
      let sum = s.coins || 0, wait = 0;
      for (const i of s.inputs || []) {
        if (x === id && i.count === 1 && opt.own?.(i.id)) continue;
        const bought = Math.min(buyOf(i.id) || INF, npcBuy(i.id)), made = depth > 0 && (!opt.make || opt.make(i.id)) ? craftCost(i.id, depth - 1) : null;
        if (made?.cost < bought) wait = Math.max(wait, made.duration || 0);
        sum += Math.min(bought, made?.cost ?? INF) * i.count;
        if (!Number.isFinite(sum)) break;
      }
      const per = sum / (s.count || 1);
      if (per < best) { best = per; how = sid; duration = (s.kind === 'forge' ? s.duration || 0 : 0) + wait; }
    }
    const r = { cost: best, via: how, duration };
    memo.set(key, r);
    return r;
  };
  const info = noMarket ? {} : (market.info(id) || {});
  const q = info.quote || null;
  const craft = craftCost(id, opt.depth ?? 2);
  const npc = npcBuy(id);
  const essence = e => buyOf(`ESSENCE_${e}`);
  const costSum = list => (list || []).reduce((s, c) => s + (c.coins || 0) + (c.essence ? essence(c.essence) * c.amount : 0) + (c.item ? buyOf(c.item) * (c.amount || 1) : 0), 0);
  const market_ = q ? { market: q.market, buy: q.buy || 0, sell: q.sell || 0, sellNet: q.sellNet || 0, lots: q.lots ?? null, sold7: q.sold7 ?? null, d1: q.d1 ?? null, d7: q.d7 ?? null } : null;
  return {
    id,
    market: market_,
    trend: info.trend ? { label: info.trend.label, d1: info.trend.d1 ?? null, d7: info.trend.d7 ?? null, median7: info.trend.median7 ?? null } : null,
    averageSold: info.sold?.median || null,
    npcSell: card.npcSell || 0,
    npcBuy: Number.isFinite(npc) ? npc : null,
    craft: Number.isFinite(craft.cost) ? { cost: Math.round(craft.cost), via: craft.via, vsMarket: market_?.buy ? Math.round(craft.cost - market_.buy) : null, ...(craft.duration ? { duration: craft.duration } : {}) } : null,
    upgrades: {
      stars: (card.stars || []).map((step, i) => ({ star: i + 1, cost: Math.round(costSum(step)) })),
      gemSlots: (card.gemSlots || []).map(s => ({ type: s.type, unlock: Math.round(costSum(s.unlock)) })),
    },
    noSell: card.noSell || null,
    mode: profileMode(opt.gameMode).id,
  };
}
