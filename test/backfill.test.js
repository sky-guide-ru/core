import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeOlder, parseBazaarHistory, parseAuctionHistory } from '../src/market/backfill.js';

const H = 3600_000;
test('дозаполнение истории: только часы до своей первой точки', () => {
  const now = 1_800_000_000_000; const h0 = Math.floor(now / H) * H;
  const store = { X: [[h0 - 2 * H, 10, 9], [h0 - H, 11, 10]] };
  const pts = parseBazaarHistory([
    { timestamp: new Date(h0 - 5 * H).toISOString(), buy: 8, sell: 7 },
    { timestamp: new Date(h0 - 4 * H + 60_000).toISOString(), buy: 9, sell: 8 },
    { timestamp: new Date(h0 - 2 * H).toISOString(), buy: 99, sell: 98 }, // уже есть свои данные — не трогаем
  ]);
  assert.equal(mergeOlder(store, 'X', pts, now), 2);
  assert.deepEqual(store.X.map(p => p[0]), [h0 - 5 * H, h0 - 4 * H, h0 - 2 * H, h0 - H]);
  assert.equal(store.X[2][1], 10);
});
test('перепутанные buy/sell у источника меняются местами', () => {
  const pts = parseBazaarHistory([{ timestamp: '2026-11-20T00:00:00Z', buy: 5, sell: 6 }, { timestamp: '2026-11-20T01:00:00Z', buy: 5, sell: 7 }]);
  assert.ok(pts.every(p => p[1] >= p[2]));
  assert.deepEqual(parseAuctionHistory([{ time: '2026-11-20T00:00:00Z', min: 100, max: 200 }]).map(p => p[1]), [100]);
});

test('unavailable external history leaves live data intact (404, 410, 503, network)', async t => {
  const { backfillHistory, backfillCandles } = await import('../src/market/backfill.js');
  const realFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = realFetch; });
  for (const status of [404, 410, 503, 0]) {
    const live = [[Date.now(), 10, 9]];
    const prices = { bazaar: new Map([['COOKIE', { buy: 10, sell: 9 }]]), bin: new Map(), history: { COOKIE: structuredClone(live) }, binHistory: {} };
    globalThis.fetch = async () => {
      if (!status) throw new Error('network unavailable');
      return new Response('', { status });
    };
    let saved = 0;
    await backfillHistory(prices, { pause: 0, log() {}, onSave() { saved++; } });
    assert.deepEqual(prices.history.COOKIE, live);
    assert.equal(saved, 1);
    const inserted = [];
    const store = { firstTime: async () => null, insertOlder: async (id, tf, bars) => { inserted.push(...bars); return bars.length; } };
    const { coflToCandles } = await import('../src/market/candles.js');
    assert.equal(await backfillCandles(store, prices, { coflToCandles, pause: 0, log() {} }), 0);
    assert.deepEqual(inserted, []);
  }
});
