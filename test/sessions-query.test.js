import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSessionsQuery, sessionsQueryError, personalRate } from '../src/market/calibration.js';

test('?sessions=: суммы способов из браузера игрока → сессии для personalRate', () => {
  const s = parseSessionsQuery('gemstones:90:30000000,diana:45:2000000', 1000);
  assert.deepEqual(s.map(x => [x.method, x.minutes, x.coins, x.ts]), [['gemstones', 90, 30e6, 0], ['diana', 45, 2e6, 0]]);
  assert.equal(Math.round(personalRate(s, 'gemstones', 1000).coinsPerHour), 20e6);
  // меньше 30 минут — своего темпа ещё нет
  assert.equal(personalRate(parseSessionsQuery('scatha:20:5000000', 1), 'scatha', 1), null);
});

test('?sessions=: мусор отбрасывается, /v1 получает текст ошибки', () => {
  assert.deepEqual(parseSessionsQuery('Bad Id:10:1,x:0:5,y:10:abc,z:99999999:1,h:0x1e:5,e:30:,ok:30:-500', 7200_500), [{ method: 'ok', minutes: 30, coins: -500, count: 1, ts: 7200_000 }]);
  assert.deepEqual(parseSessionsQuery('a:30:1,'.repeat(700)), [], 'длиннее 4000 знаков — не обрезаем молча');
  assert.match(sessionsQueryError('a:30:1,a:60:2'), /id:минуты:монеты/, 'повтор способа — ошибка');
  assert.equal(parseSessionsQuery('a:30:1,a:60:2').length, 1, 'один способ — одна сумма');
  assert.deepEqual(parseSessionsQuery(null), []);
  assert.equal(sessionsQueryError('gemstones:90:30000000'), null);
  assert.match(sessionsQueryError('gemstones:0:1'), /id:минуты:монеты/);
  assert.match(sessionsQueryError(Array.from({ length: 101 }, (_, i) => `m${i}:30:1`).join(',')), /100/);
});

test('способ на удаче требует больше своих минут', async () => {
  const { sessionsMinutesNeeded } = await import('../src/market/methods.js');
  assert.equal(sessionsMinutesNeeded(0), 30);
  assert.equal(sessionsMinutesNeeded(0.3), 60);
  assert.equal(sessionsMinutesNeeded(0.75), 180);
});

test('?sessions=: число сессий и действий не теряется при сложении', () => {
  const s = parseSessionsQuery('scatha:120:9000000:3:95,gemstones:60:20000000', 3600_000);
  assert.deepEqual(s[0], { method: 'scatha', minutes: 120, coins: 9e6, count: 3, actions: 95, ts: 3600_000 });
  const r = personalRate(s, 'scatha', 3600_000);
  assert.equal(r.sessions, 3);
  assert.equal(Math.round(r.actionsPerHour * 10) / 10, 47.5);
  assert.equal(personalRate(s, 'gemstones', 3600_000).actionsPerHour, null);
  assert.equal(sessionsQueryError('scatha:120:9000000:3:95'), null);
  assert.match(sessionsQueryError('scatha:120:9000000:0'), /сессий/);
});

test('по монетам способ на удаче ждёт трёх сроков главного редкого дропа', async () => {
  const { sessionsMinutesNeeded } = await import('../src/market/methods.js');
  assert.equal(sessionsMinutesNeeded(0.68, 12), 36 * 60, 'питомец Scatha раз в ~12 ч → 36 ч');
  assert.equal(sessionsMinutesNeeded(0.1, 500), 30);
});


test('порог своих сессий больше 100 часов — по одним монетам не считаем', async () => {
  const { sessionsMinutesNeeded } = await import('../src/market/methods.js');
  assert.equal(sessionsMinutesNeeded(0.9, 400), null);
  assert.equal(sessionsMinutesNeeded(0.9, 30), 5400);
});
