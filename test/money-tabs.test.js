// Вкладки «Заработка» кроме «Методов»: крафт без Midas, движение цен аукциона без шума, Pure Dye за Bits
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { craftFlips } from '../src/market/flips.js';
import { topMovers } from '../src/market/movers.js';
import { bitsAnalysis } from '../src/analysis/bits.js';

test('крафт: Midas не предлагаем — цена копии зависит от ставки на Dark Auction', () => {
  const items = new Map([
    ['STARRED_MIDAS_STAFF', { id: 'STARRED_MIDAS_STAFF', name: 'Midas Staff', recipe: { A1: 'MIDAS_STAFF:1', A2: 'GOLDEN_FRAGMENT:8' } }],
    ['MIDAS_STAFF', { id: 'MIDAS_STAFF', name: 'Midas Staff' }], ['GOLDEN_FRAGMENT', { id: 'GOLDEN_FRAGMENT', name: 'Golden Fragment' }],
  ]);
  const bazaar = new Map([['GOLDEN_FRAGMENT', { buy: 1e6, sell: 1e6, buyWeek: 1e6, sellWeek: 1e6 }]]);
  const bin = new Map([['MIDAS_STAFF', { price: 33e6, count: 10 }], ['STARRED_MIDAS_STAFF', { price: 300e6, count: 10 }]]);
  assert.equal(craftFlips({ items, bazaar, bin, tax: 0.01125 }, { includeForge: false }).length, 0);
});

test('движение цен: копеечные и редко продаваемые лоты аукциона не попадают в ленту', () => {
  const now = 1_800_000_000_000, H = 3600_000;
  const flat = (from, to) => Array.from({ length: 30 }, (_, i) => [now - (29 - i) * H, i < 6 ? from : to]);
  const sold = (n) => ({ hourly: [[now - H, n, n * 5e6]], samples: [[now - H, 5e6], [now - 2 * H, 5e6], [now - 3 * H, 5e6]] });
  const ctx = {
    now, bazaar: new Map(), items: new Map(),
    bin: new Map([['LAPIS_ARMOR_HELMET', { price: 920_000, count: 15 }], ['RARE_THING', { price: 30e6, count: 12 }],
      ['HOT_ITEM', { price: 20e6, count: 40 }], ['BIG_MOVE_THIN', { price: 40e6, count: 20 }]]),
    binHistory: { LAPIS_ARMOR_HELMET: flat(138_000, 920_000), RARE_THING: flat(20e6, 30e6), HOT_ITEM: flat(16e6, 20e6), BIG_MOVE_THIN: flat(10e6, 40e6) },
    sold: { hourly: { RARE_THING: sold(2).hourly, HOT_ITEM: sold(50).hourly, BIG_MOVE_THIN: sold(8).hourly },
      samples: { RARE_THING: sold(2).samples, HOT_ITEM: sold(50).samples, BIG_MOVE_THIN: sold(8).samples } },
  };
  const ids = topMovers(ctx).up.map(r => r.id);
  assert.ok(ids.includes('HOT_ITEM'), ids.join());
  assert.ok(!ids.includes('LAPIS_ARMOR_HELMET'), 'дешевле 1 млн — шум');
  assert.ok(!ids.includes('RARE_THING'), '2 продажи в сутки — шум');
  assert.ok(!ids.includes('BIG_MOVE_THIN'), '+300% при 8 продажах в сутки — шум');
});

test('Bits: Pure Black Dye в списке, печенье не активно — об этом сказано', () => {
  const prices = { DYE_PURE_BLACK: 295e6, BOOSTER_COOKIE: 13.7e6 };
  const r = bitsAnalysis({ cookie: false, inv: {}, pets: [], dungeons: {} }, { sellPrice: id => prices[id] || 0, buyPrice: id => prices[id] || 0, itemName: id => id });
  const dye = r.items.find(i => i.id === 'DYE_PURE_BLACK');
  assert.equal(dye.bits, 250_000);
  assert.equal(dye.perBit, 1180);
  assert.equal(r.cookieActive, false);
  // Окупается ли печенье одними Bits: продать Bits печенья через лучший товар минус цена печенья
  assert.equal(r.cookie.diff, Math.round(r.cookie.bits * r.best.perBit - 13.7e6));
  assert.equal(r.cookie.bitsPerDay, Math.round(r.cookie.bits / 4));
  assert.ok(r.cookie.perks.includes('+15 Magic Find'));
});
