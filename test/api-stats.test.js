import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiStats } from '../src/lib/api-stats.js';

test('404 у файловых хостов — ответ, а не сбой; у Hypixel — ошибка', () => {
  const s = createApiStats({ clock: () => 1000 });
  s.record('https://cdn.jsdelivr.net/gh/x/items/nope.png', { status: 404 });
  s.record('https://raw.githubusercontent.com/x/blocks/nope.png', { status: 404 });
  s.record('https://api.hypixel.net/v2/skyblock/profiles?uuid=1', { status: 404 });
  const by = Object.fromEntries(s.snapshot().sources.map(x => [x.id, x.state]));
  assert.equal(by['cdn.jsdelivr.net'], 'ok');
  assert.equal(by.neu, 'ok');
  assert.equal(by['hypixel-key'], 'error');
});

test('jsDelivr: 500 и таймаут — по-прежнему ошибка', () => {
  const s = createApiStats({ clock: () => 1000 });
  s.record('https://cdn.jsdelivr.net/gh/x/a.png', { status: 500 });
  assert.equal(s.snapshot().sources[0].state, 'error');
});

test('Coflnet: optional icon 404 is a file miss, history 404 and icon 5xx remain errors', () => {
  for (const [url, status, expected] of [
    ['https://sky.coflnet.com/static/icon/MISSING', 404, 'ok'],
    ['https://sky.coflnet.com/api/bazaar/COOKIE/history/month', 404, 'error'],
    ['https://sky.coflnet.com/static/icon/MISSING', 503, 'error'],
  ]) {
    const stats = createApiStats({ clock: () => 1000 });
    stats.record(url, { status, error: `HTTP ${status}` });
    assert.equal(stats.snapshot().sources[0].state, expected, url);
  }
});
