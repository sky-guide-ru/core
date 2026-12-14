// Контракт «Заработка»: одна метрика сравнения, ориентир не вытесняет расчёт по профилю,
// честные вложения и один совместимый набор улучшений (core/src/market/methods.js, method-upgrades.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { expectedPerHour, moneyPlan, moneyMethods } from '../src/market/methods.js';
import { rankUpgrades } from '../src/market/method-upgrades.js';
import * as mk from '../src/market/index.js';
import { ctxFrom, memberOwnerCat } from './fixtures/market.js';

globalThis.__mk = mk;

const M = 1_000_000;

test('expectedPerHour читает coinsPerHourRange из выхода moneyMethods (синтетический пример)', () => {
  const diana = { id: 'diana', mode: 'active', available: true, ready: true, source: 'estimate', fit: 'estimate', coinsPerHour: 20 * M, coinsPerHourRange: [10 * M, 30 * M], missing: [] };
  const gems = { id: 'gemstones', mode: 'active', available: true, ready: true, source: 'live', fit: 'profile', coinsPerHour: 18.9 * M, coinsPerHourRange: [16.065 * M, 18.9 * M], missing: [] };
  assert.equal(Math.round(expectedPerHour(diana) / 1e4) / 100, 17.32);
  assert.equal(Math.round(expectedPerHour(gems) / 1e4) / 100, 17.42);
  // личные сессии: разброса нет — сравниваем по их результату
  assert.equal(expectedPerHour({ source: 'personal', coinsPerHour: 5 * M, coinsPerHourRange: null, range: [1, 100 * M] }), 5 * M);
  const plan = moneyPlan(null, null, { list: [diana, gems] });
  assert.equal(plan.now[0].id, 'gemstones', 'расчёт по профилю выше ориентира');
});

test('ориентир сообщества не вытесняет посчитанный способ, даже если он выше', () => {
  const est = { id: 'x', title: 'X', mode: 'active', available: true, ready: true, source: 'estimate', fit: 'estimate', coinsPerHour: 40 * M, coinsPerHourRange: [30 * M, 50 * M], missing: [], sourceText: 'ориентир' };
  const live = { id: 'y', title: 'Y', mode: 'active', available: true, ready: true, source: 'live', fit: 'market', coinsPerHour: 5 * M, coinsPerHourRange: null, missing: [], sourceText: 'расчёт' };
  const plan = moneyPlan(null, null, { list: [est, live] });
  assert.equal(plan.now[0].id, 'y');
  const only = moneyPlan(null, null, { list: [est] });
  assert.match(only.summary, /общий ориентир/);
});

test('moneyMethods → moneyPlan: rankPerHour у каждого способа, сортировка по той же метрике', () => {
  const list = moneyMethods(memberOwnerCat(), ctxFrom(), { farmingFortune: 1600 });
  for (const x of list) if (x.coinsPerHour) assert.equal(x.rankPerHour, Math.round(expectedPerHour(x)));
  const plan = moneyPlan(memberOwnerCat(), ctxFrom(), { list });
  const live = plan.now.filter(x => x.fit !== 'estimate');
  for (let i = 1; i < live.length; i++) assert.ok(expectedPerHour(live[i - 1]) >= expectedPerHour(live[i]));
});

test('Diana без Griffin и без цены: «без вложений» не выводим', () => {
  const ctx = ctxFrom();
  const m = { ...memberOwnerCat(), pets: [] };
  const d = moneyMethods(m, ctx, { perks: ['Mythological Ritual'] }).find(x => x.id === 'diana');
  assert.equal(d.available, true);
  assert.equal(d.ready, false);
  assert.equal(d.startCost, 0);
  assert.equal(d.startKnown, false);
  assert.ok(d.startUnknown.some(t => /Griffin/.test(t)));
});

test('закрытый инвентарь: вложения неизвестны', () => {
  const m = { ...memberOwnerCat(), inv: { apiDisabled: true } };
  const g = moneyMethods(m, ctxFrom(), {}).find(x => x.id === 'gemstones');
  assert.equal(g.startKnown, false);
});

// Синтетический способ: доход = 10 млн + 1 млн при speed ≥ 100 (порог) + 0,1 млн за fortune
const def = { compute: (ctx, m, o) => { const e = o.gemExtra || {}; return { coinsPerHour: 10 * M + ((e.speed || 0) >= 100 ? M : 0) + (e.fortune || 0) * 0.1 * M }; } };
const cand = (title, slot, patch, cost, extra = {}) => ({ title, slot: { id: slot }, patch: { gemExtra: patch }, cost, ...extra });
const now = { coinsPerHour: 10 * M };

test('набор улучшений: больше восьми шагов, неизвестная цена, конфликт мест, порог комбинацией', () => {
  const cands = [
    ...Array.from({ length: 10 }, (_, i) => cand(`F${i}`, `s${i}`, { fortune: 1 }, 1 * M)),
    cand('Pet A', 'pet', { fortune: 5 }, 50 * M), cand('Pet B', 'pet', { fortune: 3 }, 10 * M), // одно место — один питомец
    cand('Unpriced', 'u', { fortune: 2 }, null),
    cand('Speed 60', 'sp1', { speed: 60 }, 5 * M), cand('Speed 50', 'sp2', { speed: 50 }, 5 * M), // поодиночке 0, вместе порог
  ];
  const r = rankUpgrades(def, {}, {}, {}, now, cands);
  assert.equal(r.list.length, 8, 'список обрезан до 8');
  assert.equal(r.list.at(-1).unpriced || r.list.every(x => !x.unpriced), true);
  assert.ok(!r.list.slice(0, 7).some(x => x.unpriced), 'без цены — не как бесплатное, в конце');
  const steps = r.set.steps;
  assert.ok(steps.includes('Pet A') !== steps.includes('Pet B'), 'на одно место одна вещь');
  assert.ok(steps.includes('Speed 60') && steps.includes('Speed 50'), 'порог взят комбинацией');
  // 10 × 0,1 + питомец 0,5 + без цены 0,2 + порог 1 = 2,7 млн
  assert.equal(r.set.gainPerHour, 2.7 * M);
  assert.equal(r.set.unpriced, true);
  assert.equal(r.set.cost, 10 * M + 50 * M + 10 * M);
  assert.equal(r.future, 12.7 * M, 'future — весь набор, а не только показанные 8');
});

test('Diana: без своего числа нор — ориентир вне личного топа; с числом — расчёт по профилю', () => {
  const ctx = ctxFrom();
  const m = memberOwnerCat();
  const est = moneyMethods(m, ctx, { perks: ['Mythological Ritual'] }).find(x => x.id === 'diana');
  assert.equal(est.fit, 'estimate');
  if (!ctx.catalog) return; // в фикстуре без справочника модель нор не считается
  const own = moneyMethods(m, ctx, { perks: ['Mythological Ritual'], dianaBurrows: 60 }).find(x => x.id === 'diana');
  assert.equal(own.fit, 'profile');
  assert.ok(own.coinsPerHourRange[0] <= own.coinsPerHourRange[1]);
});
