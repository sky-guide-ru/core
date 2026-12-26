// Аукционы по ставкам: Dark Auction, Shen's Auction и Barrier Street в Rift. Вещь достаётся тому, кто поставил больше: «добыть самому» её
// нельзя, нужны деньги. Факты — data/feature-facts.json → auctions (вики). Читают «Как получить» (analysis/obtain.js), раздел «Аксессуары»
// (parse/acc-meta.js) и «по силам ли» (plan/feasible.js).
import F from './data/feature-facts.json' with { type: 'json' };

const AUCTIONS = Object.entries(F.auctions).filter(([k]) => k[0] !== '$').map(([key, a]) => ({ key, ...a }));
const DARK = F.auctions.dark_auction;
/** «ENCHANTMENT_POWER_6» с Bazaar → «POWER;6»; у звёздного Midas Staff лот — обычный */
const lotId = id => String(id || '').replace(/^ENCHANTMENT_(.+)_(\d+)$/, '$1;$2').replace(/^STARRED_/, '');

/** Бывает ли предмет на Dark Auction: { minBid, chance } или null; chance — в какой доле аукционов этот лот выходит. Принимает и Bazaar-ID книги
 * (ENCHANTMENT_POWER_6). */
export function darkAuctionOf(id) {
  const lot = lotId(id), minBid = DARK.bids[lot];
  return minBid ? { minBid, chance: DARK.chance[lot] } : null;
}

export const DARK_AUCTION_IDS = Object.keys(DARK.bids);

/**
 * Аукцион, на котором способ даёт вещь, или null — способ не про ставку. Shady Ring («Earned by purchasing enough items at Dark Auctions»)
 * лотом не бывает: на Dark Auction — только вещи его таблицы.
 * @param {object} s способ получения из справочника
 * @returns {{ key: string, title: string, money: 'coins'|'motes', every: 'hour'|'year', minBid: number, purse: number, chance?: number }|null}
 */
export function bidOf(s) {
  if (!s || !['obtainment', 'event', 'lore'].includes(s.kind)) return null;
  const place = [s.where, s.text, ...(s.refs || []).map(r => r.id)].filter(Boolean).join(' ');
  const a = AUCTIONS.find(x => x.match.some(m => place.includes(m)));
  const dark = a?.key === 'dark_auction' ? darkAuctionOf(s.output) : null;
  if (!a || (a.key === 'dark_auction' && !dark)) return null;
  return { key: a.key, title: a.title, money: a.money, every: a.every, minBid: dark?.minBid || 0, purse: a.purse || 0, ...(dark ? { chance: dark.chance } : {}) };
}
