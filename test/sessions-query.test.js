import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSessionsQuery, sessionsQueryError, personalRate } from '../src/market/calibration.js';

test('?sessions=: суммы способов из браузера игрока → сессии для personalRate', () => {
  const s = parseSessionsQuery('gemstones:90:30000000,diana:45:2000000', 1000);
  assert.deepEqual(s.map(x => [x.method, x.minutes, x.coins, x.ts]), [['gemstones', 90, 30e6, 1000], ['diana', 45, 2e6, 1000]]);
  assert.equal(Math.round(personalRate(s, 'gemstones', 1000).coinsPerHour), 20e6);
  // меньше 30 минут — своего темпа ещё нет
  assert.equal(personalRate(parseSessionsQuery('scatha:20:5000000', 1), 'scatha', 1), null);
});

test('?sessions=: мусор отбрасывается, /v1 получает текст ошибки', () => {
  assert.deepEqual(parseSessionsQuery('Bad Id:10:1,x:0:5,y:10:abc,z:99999999:1,ok:30:-500'), [{ method: 'ok', minutes: 30, coins: -500, ts: parseSessionsQuery('ok:30:-500')[0].ts }]);
  assert.equal(parseSessionsQuery('a:30:1,a:60:2').length, 1, 'один способ — одна сумма');
  assert.deepEqual(parseSessionsQuery(null), []);
  assert.equal(sessionsQueryError('gemstones:90:30000000'), null);
  assert.match(sessionsQueryError('gemstones:0:1'), /id:минуты:монеты/);
  assert.match(sessionsQueryError(Array.from({ length: 101 }, (_, i) => `m${i}:30:1`).join(',')), /100/);
});
