// Живой слой цен к карточке справочника. Карточка неизменна в версии, цены — на момент запроса.
// Чистая функция: функции рынка передаёт сервер (core/src/prices.js: priceInfo).

import { profileMode } from '../lib/profile-mode.js';

const INF = Number.POSITIVE_INFINITY;

/**
 * @param {string} id
 * @param {{ items: object, sources: object }} cat  справочник
 * @param {{ info: (id: string) => ({ quote?: object|null, sold?: object|null, trend?: object|null }|null) }} market
 * @param {{ depth?: number, gameMode?: string }} [opt]  gameMode профиля: без рынка (Ironman/Stranded/Bingo) цены рынка не учитываются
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
  // Себестоимость: самый дешёвый крафт/кузница, ингредиенты — min(рынок, NPC, свой крафт) на глубину depth
  const craftCost = (x, depth) => {
    const key = `${x}|${depth}`;
    if (memo.has(key)) return memo.get(key);
    memo.set(key, INF);
    let best = INF, how = null;
    for (const sid of cat.items[x]?.sources || []) {
      const s = cat.sources[sid];
      if (!s || (s.kind !== 'craft' && s.kind !== 'forge')) continue;
      let sum = s.coins || 0;
      for (const i of s.inputs || []) {
        const unit = Math.min(buyOf(i.id) || INF, npcBuy(i.id), depth > 0 ? craftCost(i.id, depth - 1).cost : INF);
        sum += unit * i.count;
        if (!Number.isFinite(sum)) break;
      }
      const per = sum / (s.count || 1);
      if (per < best) { best = per; how = sid; }
    }
    const r = { cost: best, via: how };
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
    craft: Number.isFinite(craft.cost) ? { cost: Math.round(craft.cost), via: craft.via, vsMarket: market_?.buy ? Math.round(craft.cost - market_.buy) : null } : null,
    upgrades: {
      stars: (card.stars || []).map((step, i) => ({ star: i + 1, cost: Math.round(costSum(step)) })),
      gemSlots: (card.gemSlots || []).map(s => ({ type: s.type, unlock: Math.round(costSum(s.unlock)) })),
    },
    noSell: card.noSell || null,
    mode: profileMode(opt.gameMode).id,
  };
}
