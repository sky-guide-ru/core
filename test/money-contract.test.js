// Контракт «Заработка»: одна метрика сравнения, ориентир не вытесняет расчёт по профилю,
// честные вложения и один совместимый набор улучшений (core/src/market/methods.js, method-upgrades.js).
import { DIANA_PACE } from '../src/catalog/buffs.js';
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
  assert.match(only.summary, /общие ориентиры/);
  assert.doesNotMatch(only.summary, /выгоднее всего/, 'ориентир не становится главной рекомендацией');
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

// Мини-справочник для Diana: мобы нор и их дроп (форма как в core/src/catalog: nodes + sources kind 'drop')
function dianaCatalog() {
  const mob = (key, name) => ({ id: `mob:${key}_MONSTER`, kind: 'mob', name, level: 100 });
  const keys = [['MINOS_HUNTER', 'Minos Hunter'], ['SIAMESE_LYNXES', 'Siamese Lynxes'], ['MINOTAUR', 'Minotaur'], ['MINOS_CHAMPION', 'Minos Champion'], ['MINOS_INQUISITOR', 'Minos Inquisitor']];
  const nodes = Object.fromEntries(keys.map(([k, n]) => [`mob:${k}_MONSTER`, mob(k, n)]));
  const drop = (by, output, chance, count = 1) => ({ kind: 'drop', by: `${by}_MONSTER`, output, chance, count });
  const sources = {
    a: drop('MINOS_HUNTER', 'ANCIENT_CLAW', 1, 2), b: drop('SIAMESE_LYNXES', 'ANCIENT_CLAW', 1, 2),
    c: drop('MINOTAUR', 'ANCIENT_CLAW', 1, 3), d: drop('MINOTAUR', 'DAEDALUS_STICK', 0.02),
    e: drop('MINOS_CHAMPION', 'ANCIENT_CLAW', 1, 3), f: drop('MINOS_INQUISITOR', 'ANCIENT_CLAW', 1, 5),
  };
  return { items: { ANCIENT_CLAW: {}, DAEDALUS_STICK: {} }, nodes, sources, edges: [] };
}
function dianaCtx() {
  const ctx = ctxFrom();
  ctx.catalog = dianaCatalog();
  const bz = (buy, sell) => ({ buy, sell, buyVol: 1e5, sellVol: 1e5, buyWeek: 7e6, sellWeek: 7e6, buyOrders: 10, sellOrders: 10, buyAvg: buy, sellAvg: sell });
  ctx.bazaar.set('ANCIENT_CLAW', bz(1000, 900));
  ctx.bazaar.set('DAEDALUS_STICK', bz(5_000_000, 4_800_000));
  ctx.bazaar.set('GRIFFIN_FEATHER', bz(3000, 2800));
  ctx.bazaar.set('GOLD_INGOT', bz(5, 4));
  return ctx;
}
const dianaMember = (spade = true) => {
  const m = memberOwnerCat();
  return { ...m, pets: [{ type: 'GRIFFIN', tier: 'LEGENDARY', level: 100 }], inv: { ...m.inv, inventory: [...(m.inv.inventory || []), ...(spade ? [{ id: 'ANCESTRAL_SPADE' }] : [])] } };
};

test('Diana: Legendary Griffin без лопаты — не готов, лопата в стартовых вложениях', () => {
  const d = moneyMethods(dianaMember(false), dianaCtx(), { perks: ['Mythological Ritual'], dianaBurrows: 60 }).find(x => x.id === 'diana');
  assert.equal(d.ready, false);
  assert.ok(d.missing.some(t => /Spade/.test(t)));
  assert.ok(d.startCost >= 5000 && d.startCost < 6000, `лопата: 5 000 монет + 32 Gold Ingot, получили ${d.startCost}`);
});

test('Diana: закрытый инвентарь — лопату не видно, «готов» не пишем', () => {
  const m = { ...dianaMember(true), inv: { apiDisabled: true } };
  const d = moneyMethods(m, dianaCtx(), { perks: ['Mythological Ritual'] }).find(x => x.id === 'diana');
  assert.equal(d.ready, false);
  assert.equal(d.startKnown, false);
});

test('Diana: без своего числа нор — типичный темп из справочника; с числом — расчёт по профилю, доход пропорционален норам', () => {
  const ctx = dianaCtx();
  const m = dianaMember(true);
  const est = moneyMethods(m, ctx, { perks: ['Mythological Ritual'] }).find(x => x.id === 'diana');
  assert.equal(est.source, 'live');
  assert.equal(est.paceTypical, true, 'темп не выдаём за свой');
  assert.ok(est.basis.some(b => b.pace && b.typical));
  assert.ok(Math.abs(est.coinsPerHourRange[1] / est.coinsPerHourRange[0] - DIANA_PACE.range[1] / DIANA_PACE.range[0]) < 0.01);
  assert.ok(/Одна нора/.test(est.detail), 'доход с норы показан и без числа');
  const a = moneyMethods(m, ctx, { perks: ['Mythological Ritual'], dianaBurrows: 60 }).find(x => x.id === 'diana');
  const b = moneyMethods(m, ctx, { perks: ['Mythological Ritual'], dianaBurrows: 120 }).find(x => x.id === 'diana');
  assert.equal(a.fit, 'profile');
  assert.equal(a.ready, true);
  assert.ok(a.coinsPerHour > 0);
  assert.ok(Math.abs(b.coinsPerHour / a.coinsPerHour - 2) < 0.01, 'вдвое больше нор — вдвое больше дохода');
  assert.equal(a.paceTypical, false);
  assert.ok(Math.abs(a.coinsPerHour / 60 / (est.coinsPerHourRange[0] / DIANA_PACE.range[0]) - 1) < 0.01, 'доход с норы один и тот же');
  assert.ok(a.luckShare > 0 && a.luckShare < 1);
});

test('«Лучшее для тебя»: готовый личный расчёт выше рыночного неготового и ориентира (пример ревью)', () => {
  const mk1 = (id, fit, mln, ready, extra = {}) => ({ id, title: id, mode: 'active', available: true, ready, source: fit === 'estimate' ? 'estimate' : 'live', fit, coinsPerHour: mln * M, coinsPerHourRange: null, missing: ready ? [] : ['вещь'], missingHard: 0, ...extra });
  const list = [mk1('market', 'market', 21, false, { paceTypical: true }), mk1('mine', 'profile', 18, true), mk1('est', 'estimate', 28, true, { coinsPerHourRange: [20 * M, 36 * M] })];
  const plan = moneyPlan(null, null, { list });
  assert.equal(plan.now[0].id, 'mine');
  assert.deepEqual(plan.groups.personal.map(x => x.id), ['mine']);
  assert.deepEqual(plan.groups.potential.map(x => x.id), ['market'], 'ориентир без расчёта — не «перспективное»');
  // уверенность — метка, а не ступень: готовый способ с типичным темпом и бóльшим доходом выше
  const plan2 = moneyPlan(null, null, { list: [mk1('typ', 'profile', 25, true, { paceTypical: true }), mk1('mine', 'profile', 18, true)] });
  assert.equal(plan2.now[0].id, 'typ');
  assert.deepEqual(plan2.groups.personal.map(x => x.id), ['mine']);
  assert.match(moneyPlan(null, null, { list: [mk1('typ', 'market', 25, true, { paceTypical: true })] }).summary, /Темп в расчёте типичный/);
});

test('fit по входам формулы: свой Farming Fortune — profile, темп типичный помечен', () => {
  const f = moneyMethods(memberOwnerCat(), ctxFrom(), { farmingFortune: 1600 }).find(x => x.id === 'farming');
  assert.equal(f.fit, 'profile');
  assert.equal(f.paceTypical, true);
  const g = moneyMethods(memberOwnerCat(), ctxFrom(), {}).find(x => x.id === 'farming');
  assert.equal(g.fit, 'profile', 'Farming Fortune — по вещам, скиллу и инструменту из профиля');
  const m = memberOwnerCat();
  const h = moneyMethods({ ...m, inv: { ...m.inv, apiDisabled: true } }, ctxFrom(), {}).find(x => x.id === 'farming');
  assert.equal(h.fit, 'market', 'инвентарь закрыт — брони и инструмента не видно');
  assert.match(h.detail, /Инвентарь закрыт/);
});

test('свой темп не поднимает способ выше в 30 раз более выгодного (ревью 14.12: Diana 60 нор/ч против гемов)', () => {
  const gems = { id: 'gemstones', title: 'Добыча гемов', mode: 'active', available: true, ready: true, source: 'live', fit: 'profile', paceTypical: true, coinsPerHour: 23_390_000, coinsPerHourRange: null, missing: [], sourceText: 'расчёт' };
  const diana = { id: 'diana', title: 'Diana', mode: 'active', available: true, ready: true, source: 'live', fit: 'profile', paceTypical: false, coinsPerHour: 782_000, coinsPerHourRange: [600_000, 782_000], missing: [], sourceText: 'расчёт' };
  const plan = moneyPlan(null, null, { list: [diana, gems] });
  assert.equal(plan.now[0].id, 'gemstones');
  assert.match(plan.summary, /Добыча гемов/);
  // Diana без своего темпа — ориентир: в главную рекомендацию не попадает, даже если других вариантов нет
  const dEst = { ...diana, fit: 'estimate', source: 'estimate', paceTypical: false };
  assert.doesNotMatch(moneyPlan(null, null, { list: [dEst] }).summary, /выгоднее всего/);
  assert.equal(moneyPlan(null, null, { list: [dEst, gems] }).now[0].id, 'gemstones');
});

test('план и карточки согласованы: next без нулевого прироста и ориентиров, now/groups/сводка/порядок — одна ступень', async () => {
  const { methodTier } = await import('../src/market/methods.js');
  const mk1 = (id, extra) => ({ id, title: id, mode: 'active', available: true, ready: true, source: 'live', fit: 'market', paceTypical: true, coinsPerHour: M, coinsPerHourRange: null, missing: [], missingHard: 0, sourceText: 'расчёт', ...extra });
  const list = [
    mk1('ready-top', { coinsPerHour: 20 * M }),
    mk1('ready-mine', { coinsPerHour: 5 * M, fit: 'profile', paceTypical: false }),
    mk1('soft-low', { ready: false, coinsPerHour: 10 * M, missing: ['лопата'] }), // не готов и меньше лучшего — не цель
    mk1('soft-equal', { ready: false, coinsPerHour: 20 * M, missing: ['вещь'] }), // прирост 0 — не цель
    mk1('soft-high', { ready: false, coinsPerHour: 30 * M, missing: ['вещь'] }),
    mk1('locked-high', { available: false, ready: false, coinsPerHour: 40 * M, missing: ['Combat 30'], missingHard: 1 }),
    mk1('est-high', { source: 'estimate', fit: 'estimate', coinsPerHour: 90 * M, coinsPerHourRange: [60 * M, 120 * M] }),
    mk1('est-locked', { source: 'estimate', fit: 'estimate', available: false, ready: false, coinsPerHour: 99 * M, missing: ['x'], missingHard: 1 }),
  ];
  const plan = moneyPlan(null, null, { list });
  assert.deepEqual(plan.next.map(x => x.id).sort(), ['locked-high', 'soft-high']);
  assert.ok(plan.next.every(x => x.gainPerHour > 0));
  assert.deepEqual(plan.now.map(x => x.id), ['ready-top', 'ready-mine']);
  assert.match(plan.summary, /выгоднее всего: ready-top/);
  assert.deepEqual(plan.groups.personal.map(x => x.id), ['ready-mine']);
  assert.deepEqual(plan.groups.typical.map(x => x.id), ['ready-top']);
  assert.deepEqual(plan.groups.potential.map(x => x.id), ['soft-high']);
  // порядок карточек moneyMethods — те же ступени: готовые → с докупкой → ориентиры → закрытые
  const order = [...list].sort((a, b) => methodTier(a) - methodTier(b) || b.coinsPerHour - a.coinsPerHour).map(x => x.id);
  assert.deepEqual(order.slice(0, 2), plan.now.map(x => x.id));
  assert.equal(methodTier(list.find(x => x.id === 'est-high')), 2);
  assert.equal(methodTier(list.find(x => x.id === 'est-locked')), 3);
});

test('карточки moneyMethods идут по methodTier (на тестовом профиле)', async () => {
  const { methodTier } = await import('../src/market/methods.js');
  const list = moneyMethods(memberOwnerCat(), ctxFrom());
  const tiers = list.map(methodTier);
  assert.deepEqual(tiers, [...tiers].sort((a, b) => a - b));
  const plan = moneyPlan(memberOwnerCat(), ctxFrom(), { list });
  const firstReady = list.find(x => x.mode === 'active' && methodTier(x) === 0 && x.coinsPerHour);
  assert.equal(plan.now[0]?.id, firstReady?.id, 'главная рекомендация — первая готовая активная карточка');
});

test('план: убыточный способ не рекомендуется и не цель; неизвестное требование не «перспективное»; число цели = её разброс', async () => {
  const { methodTier } = await import('../src/market/methods.js');
  const mk1 = (id, extra) => ({ id, title: id, mode: 'active', available: true, ready: true, source: 'personal', fit: 'sessions', coinsPerHour: M, coinsPerHourRange: null, missing: [], missingHard: 0, sourceText: 'расчёт', ...extra });
  // свои сессии бывают в минус (makeSession принимает отрицательные монеты)
  const lossy = moneyPlan(null, null, { list: [mk1('lossy', { coinsPerHour: -5 * M }), mk1('worse', { ready: false, coinsPerHour: -M, missing: ['x'] })] });
  assert.equal(lossy.now.length, 0);
  assert.equal(lossy.next.length, 0);
  assert.doesNotMatch(lossy.summary, /выгоднее всего|Следующая цель/);
  assert.equal(methodTier(mk1('lossy', { coinsPerHour: -5 * M })), 1);
  // готовый без числа («зависит от дня») не встаёт над посчитанными
  assert.equal(methodTier(mk1('daily-ish', { coinsPerHour: null })), 1);
  // Diana с неизвестным мэром: не цель и не «перспективное»
  const unk = moneyPlan(null, null, { list: [mk1('r', { coinsPerHour: 2 * M }), mk1('unk', { ready: false, unknownReq: true, coinsPerHour: 9 * M, missing: [] })] });
  assert.deepEqual(unk.next, []);
  assert.deepEqual(unk.groups.potential, []);
  // «Следующая цель» показывает ту же главную цифру, что карточка, и разброс отдельно
  const rng = moneyPlan(null, null, { list: [
    mk1('top', { coinsPerHour: 10 * M, coinsPerHourRange: [8 * M, 12 * M] }),
    mk1('nx', { ready: false, coinsPerHour: 9 * M, coinsPerHourRange: [9 * M, 13 * M], missing: ['вещь'] }),
  ] });
  assert.equal(rng.next[0]?.id, 'nx');
  assert.match(rng.summary, /Следующая цель: nx \(около 9 млн в час, разброс 9–13 млн\)/);
  assert.match(rng.summary, /top — около 10 млн в час, разброс 8–12 млн \(/);
});

test('свой темп у способа на удаче: монеты = ожидание модели × свой темп / темп модели, без везения сессии', () => {
  const ctx = ctxFrom();
  const base = moneyMethods(memberOwnerCat(), ctx);
  const rng = base.find(x => x.action && x.coinsPerHour > 0 && x.luckShare > 0);
  if (!rng) return; // на тестовых ценах способа с действием нет — проверка не применима
  const [lo, hi] = rng.action.rate;
  const fast = Math.round(Math.sqrt(lo * hi) * 2);
  // 60 минут, 2 сессии, монет 0 (редкий дроп не выпал), действий вдвое больше типичного темпа
  const list = moneyMethods(memberOwnerCat(), ctx, { sessions: [{ method: rng.id, minutes: 60, coins: 0, count: 2, actions: fast, ts: ctx.now ?? Date.now() }] });
  const x = list.find(y => y.id === rng.id);
  assert.equal(x.fit, 'sessions');
  assert.ok(Math.abs(x.coinsPerHour / rng.coinsPerHour - fast / Math.sqrt(lo * hi)) < 0.02, 'доход растёт с темпом, а не равен 0 монет сессии');
  assert.match(x.sourceText, /по твоему темпу/);
  assert.match(x.sourceText, /сессий 2/);
});

test('неизвестная доля удачи — null, а не 0; у руды и урожая — 0', () => {
  const list = moneyMethods(memberOwnerCat(), ctxFrom());
  for (const x of list.filter(y => y.coinsPerHour > 0)) {
    if (x.breakdown?.length) assert.ok(x.luckShare != null, x.id);
  }
  const g = list.find(x => x.id === 'farming');
  if (g?.coinsPerHour) assert.equal(g.luckShare, 0);
});

test('подборки: «Надёжное» только с известной долей удачи, «Перспективное» делит монеты и Powder, бюджет из кошелька и банка', () => {
  const M = 1e6;
  const base = { mode: 'active', available: true, ready: true, fit: 'market', reqs: [], missing: [], missingHard: 0 };
  const list = [
    { ...base, id: 'lucky', title: 'lucky', coinsPerHour: 20 * M, coinsPerHourRange: [10 * M, 40 * M], luckShare: 0.7 },
    { ...base, id: 'unk', title: 'unk', coinsPerHour: 15 * M, coinsPerHourRange: [12 * M, 18 * M], luckShare: null },
    { ...base, id: 'calm', title: 'calm', coinsPerHour: 8 * M, coinsPerHourRange: [6 * M, 10 * M], luckShare: 0.1, risk: 'low',
      future: 12 * M, upgradeSet: { cost: 30 * M, gainPerHour: 4 * M },
      upgrades: [{ title: 'Ступень HotM', gainPerHour: 1 * M, cost: 0, resource: { name: 'Gemstone Powder', need: 500000, have: 200000, left: 300000 } },
        { title: 'Бур', gainPerHour: 3 * M, cost: 30 * M, item: 'DIVAN_DRILL' }] },
  ];
  const plan = moneyPlan({ purse: 5 * M, bank: 20 * M }, null, { list });
  const p = plan.picks;
  assert.deepEqual(p.best.map(x => x.id), ['lucky', 'unk', 'calm']);
  assert.deepEqual(p.reliable.map(x => x.id), ['calm'], 'неизвестная удача не «надёжная», 70% удачи тоже');
  assert.equal(p.reliable[0].stablePerHour, Math.round(8 * M * 0.9));
  assert.deepEqual(p.unknownLuck.map(x => x.id), ['unk']);
  assert.deepEqual(p.budget, { purse: 5 * M, bank: 20 * M, personalBank: 0, total: 25 * M });
  const up = p.perspective.find(x => x.id === 'calm');
  assert.equal(up.kind, 'upgrades');
  assert.equal(up.coins, 30 * M);
  assert.deepEqual(up.resources, [{ name: 'Gemstone Powder', need: 500000, have: 200000, left: 300000 }]);
  assert.equal(up.affordable, false, '30 млн при бюджете 25 млн');
  assert.equal(up.first.title, 'Ступень HotM', 'первый шаг — самый дешёвый');
});

test('урожай: у каждой культуры свой Fortune — общий, её инструмент и её Crop Upgrade', () => {
  const m = memberOwnerCat();
  const hoe = { id: 'THEORETICAL_HOE_CANE_3', name: 'Turing Sugar Cane Hoe', lore: ['§7Farming Fortune: §a+50', '§7Sugar Cane Fortune: §a+400'] };
  const at = extra => moneyMethods({ ...m, garden: { cropUpgrades: { SUGAR_CANE: 9 } }, inv: { ...m.inv, inventory: extra } }, ctxFrom(), { farmingFortune: 1000 }).find(x => x.id === 'farming').top;
  const of = (top, id) => top.find(x => x.id === id)?.perHour;
  const a = at([]), b = at([hoe]);
  assert.ok(of(b, 'SUGAR_CANE') > 0, JSON.stringify(b));
  if (of(a, 'SUGAR_CANE')) assert.ok(Math.abs(of(b, 'SUGAR_CANE') / of(a, 'SUGAR_CANE') - (100 + 1000 + 45 + 450) / (100 + 1000 + 45)) < 0.01, 'мотыга поднимает только свою культуру');
  const other = a.find(x => x.id !== 'SUGAR_CANE' && of(b, x.id));
  assert.equal(of(b, other.id), other.perHour, 'другие культуры не меняются');
});
