import { drillUpgrades, stockOf, forgeSlots, quickForgeOf } from '../market/forge.js';
import { buyPrice } from '../market/flips.js';

export function drillGuideData(m, ctx) {
  const noMarket = m.mode?.market === false;
  const market = ctx.market;
  const price = id => noMarket ? null : market ? buyPrice(market, id)?.price ?? null : ctx.price(id) || null;
  const slots = forgeSlots(m), qf = quickForgeOf(m);
  const drill = m.guest ? null : drillUpgrades(ctx.items, { owned: ctx.owned, stock: stockOf(m, ctx.owned), price, priceAh: price, slots, qf, noMarket, member: m });
  return { guest: !!m.guest, noMarket, slots, qf, ...drill };
}
