import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, describe as perkText, hotmTokens, buildTree, spendPlan, hotmTreeSection, hotfTreeSection, purchaseOrder, connected } from '../src/guides/trees/index.js';
import { TREES } from '../src/guides/trees/data.js';
import { BUILDS } from '../src/guides/trees/builds.js';

// Дерево HotM профиля Zucchini по снимку API 2026-11-23
const ZUCCHINI_NODES = { core_of_the_mountain: 10, blockhead: 20, eager_adventurer: 55, efficient_miner: 100, fortunate_mineman: 21, gem_lover: 20, great_explorer: 20, keep_it_cool: 50, lonesome_miner: 37, mining_fortune: 50, mining_speed: 48, mole: 200, old_school: 20, powder_buff: 50, professional: 140, quick_forge: 20, seasoned_mineman: 1, sheer_force: 1, sky_mall: 1, speedy_mineman: 50, subterranean_fisher: 40, surveyor: 11, vanguard_seeker: 1, dead_mans_chest: 1, mining_master: 3 };
const zucchini = () => ({
  mining: { hotm: { level: 10 }, nodes: ZUCCHINI_NODES, potm: 10, tokensSpent: 25, ability: 'sheer_force', powder: { mithrilAvail: 8_749_860, gemstoneAvail: 27_946_599, glaciteAvail: 680_743 } },
  hotfXp: 28_080, hotfNodes: {}, gather: { tokensForest: 0, whispers: { forest: { total: 250_122, available: null } } },
});

test('деревья: формулы NEU (lisp) считаются', () => {
  assert.equal(calc('(+ 1 (* level 2))', { level: 3 }), 7);
  assert.equal(calc('(floor (pow (+ level 2) 3))', { level: 1 }), 27);
  assert.equal(calc('(if (lt level 5) 10 20)', { level: 7 }), 20);
  assert.equal(calc('"MITHRIL"', {}), 'MITHRIL');
  assert.equal(calc('(oops', {}), null);
});

test('деревья: у каждого перка русское описание без пустых подстановок', () => {
  for (const [kind, perks] of Object.entries(TREES)) {
    for (const [id, p] of Object.entries(perks)) {
      assert.ok(p.ru && (/[а-яё]/i.test(p.ru) || /^\+\{stat\} [A-Z][\w ]+\.$/.test(p.ru)), `${kind}/${id}: нет русского описания`); // чистые статы оставляем как в игре
      const t = perkText(p, p.max, { potm: 10, hotm: 10 });
      assert.ok(!/\{stat/.test(t) && !/NaN|undefined/.test(t), `${kind}/${id}: ${t}`);
    }
  }
});

test('деревья: сборки ссылаются только на существующие перки', () => {
  for (const [kind, list] of Object.entries(BUILDS)) {
    for (const b of list) {
      for (const id of [...b.perks, ...(b.order || []), ...(b.optional || [])]) assert.ok(TREES[kind][id], `${kind}/${b.id}: нет перка ${id}`);
      assert.ok(b.pros.length && b.cons.length, `${kind}/${b.id}: нужны плюсы и минусы`);
    }
  }
});

test('HotM: токены за уровни и Core of the Mountain', () => {
  assert.equal(hotmTokens(10, 10), 25);
  assert.equal(hotmTokens(1, 0), 1);
  assert.equal(hotmTokens(4, 0), 7);
  assert.equal(hotmTokens(4, 1), 8);
  assert.equal(hotmTokens(7, 7), 17);
});

test('HotM: дерево Zucchini — уровни, состояния и план вложения Powder', () => {
  const t = buildTree('hotm', ZUCCHINI_NODES, { level: 10, potm: 10 });
  const by = Object.fromEntries(t.perks.map(p => [p.id, p]));
  assert.equal(t.rows, 10);
  assert.equal(by.mining_speed.state, 'partial');
  assert.equal(by.mining_speed.tier, 1);
  assert.equal(by.mole.state, 'max');
  assert.equal(by.front_loaded.state, 'open');
  assert.ok(by.mining_speed.costNext > 0 && by.mining_speed.now && by.mining_speed.next);

  const s = hotmTreeSection(zucchini(), {});
  assert.equal(s.kind, 'tree');
  assert.deepEqual(s.tokens, { total: 25, spent: 25, free: 0 });
  assert.equal(s.recommended, 'gems');
  const plan = Object.fromEntries(s.plan.map(x => [x.id, x]));
  assert.equal(plan.mining_speed.to, 50);
  assert.equal(plan.mining_speed.powder, 'MITHRIL');
  assert.equal(plan.fortunate_mineman.powder, 'GEMSTONE');
  assert.equal(new Set(s.plan.map(x => x.id)).size, s.plan.length, 'перки в плане не повторяются');
  for (const k of ['MITHRIL', 'GEMSTONE', 'GLACITE']) assert.ok(s.leftover[k] >= 0);
  const gems = s.builds.find(b => b.id === 'gems');
  assert.ok(gems.missing.includes('daily_grind'));
  assert.ok(gems.extra.includes('dead_mans_chest'));
});

test('HotM: план не тратит больше, чем есть', () => {
  const t = buildTree('hotm', { mining_speed: 1 }, { level: 1 });
  const { plan, left } = spendPlan(t, ['mining_speed'], { MITHRIL: 100 });
  assert.ok(left.MITHRIL >= 0);
  assert.equal(plan.reduce((s, x) => s + x.cost, 0) + left.MITHRIL, 100);
});

test('HotF: уровень по поуровневой таблице, Whispers без свободного остатка', () => {
  const s = hotfTreeSection(zucchini(), {});
  assert.equal(s.level, 3);
  assert.equal(s.tokens.spent, 0);
  assert.equal(s.resources[0].total, 250_122);
  assert.equal(s.resources[0].avail, null);
  assert.ok(s.perks.find(p => p.id === 'sweep'));
});

test('HotM: Core of the Mountain через смену Powder — отдельные шаги со своей ценой', () => {
  const t = buildTree('hotm', { core_of_the_mountain: 2 }, { level: 10, potm: 2 });
  const { plan } = spendPlan(t, ['core_of_the_mountain'], { MITHRIL: 1e6, GEMSTONE: 2e6, GLACITE: 0 });
  // вики: уровни 2–3 за Mithril Powder, 4–7 за Gemstone Powder (уровень 7 — 500 000), 8–10 за Glacite Powder
  assert.deepEqual(plan.map(x => [x.from, x.to, x.powder, x.cost]), [[2, 3, 'MITHRIL', 100000], [3, 7, 'GEMSTONE', 1400000]]);
});

test('сборки: короткий план шагов и цель по каждому перку', () => {
  const s = hotmTreeSection(zucchini(), {});
  const gems = s.builds.find(b => b.id === 'gems');
  assert.ok(gems.steps.length >= 1 && gems.steps.length <= 5);
  const swap = gems.steps.find(x => x.kind === 'swap');
  assert.ok(swap, 'без свободных токенов предлагается переставить');
  assert.equal(swap.add.length, swap.remove.length);
  // после сброса и перестановки дерево остаётся связанным: всё можно купить по цепочке
  const owned = s.perks.filter(p => p.level > 0).map(p => p.id);
  assert.ok(connected(s, owned), 'дерево Zucchini связано');
  assert.ok(connected(s, owned.filter(id => !swap.remove.includes(id)).concat(swap.add)));
  for (const x of gems.steps.filter(x => x.kind === 'up')) assert.ok(gems.perks.includes(x.id), `докачивать только перки сборки: ${x.id}`);
  assert.deepEqual(gems.targets.mining_speed, { target: 50, status: 'up' });
  // Mole в сборке гемов — по желанию (руководство берёт его мостиком), цель ~70 (SkyKings 2026)
  assert.equal(gems.targets.mole.status, 'opt');
  assert.equal(gems.targets.subterranean_fisher.status, 'opt');
  // способность гемов в Magma Field — Mining Speed Boost (руководство); Sheer Force у Zucchini уступает ей место
  assert.equal(gems.targets.mining_speed_boost.status, 'add');
  assert.equal(gems.targets.sheer_force.status, 'remove');
  for (const id of swap.remove) assert.equal(gems.targets[id].status, 'remove', `шаг плана и цель совпадают: ${id}`);
  assert.deepEqual(swap.add.sort(), ['daily_grind', 'mining_speed_boost', 'precision_mining', 'warm_heart']);
  // в сборке Mineshaft основа не снимается
  const gl = s.builds.find(b => b.id === 'glacite');
  for (const id of ['professional', 'mole', 'efficient_miner']) assert.equal(gl.targets[id].status, 'done', id);
  const gc = s.builds.find(b => b.id === 'gcomm');
  assert.equal(gc.targets.strong_arm.target, 1, 'уровни Strong Arm источники не дают — только взять');
  assert.equal(gems.targets.daily_grind.status, 'add');
  assert.equal(gems.targets.speedy_mineman.status, 'done');

  const f = hotfTreeSection(zucchini(), {}).builds.find(b => b.id === 'logs');
  assert.equal(f.steps[0].kind, 'take');
  assert.equal(f.steps[0].add[0], 'sweep');
  assert.ok(Object.values(f.targets).some(t => t.status === 'later'));
});

test('порядок покупки учитывает связи перков, а пустой план не выдаётся за готовую сборку', () => {
  const t = buildTree('hotm', {}, { level: 5 });
  const order = purchaseOrder(t, ['professional', 'gem_lover'], []);
  assert.equal(order[0], 'mining_speed', 'в пустом дереве начинаем с нижнего ряда');
  for (let i = 1; i <= order.length; i++) assert.ok(connected(t, order.slice(0, i)), `шаг ${i}: ${order[i - 1]} не соединён`);
  assert.ok(order.includes('professional') && order.includes('gem_lover'));

  const empty = hotmTreeSection({ mining: { hotm: { level: 5 }, nodes: {}, tokensSpent: 0, powder: {} } }, {});
  const take = { add: empty.builds.find(b => b.id === 'gems').steps.filter(x => x.kind === 'take').flatMap(x => x.add) };
  for (let i = 1; i <= take.add.length; i++) assert.ok(connected(empty, take.add.slice(0, i)));

  const stuck = hotmTreeSection({ mining: { hotm: { level: 1 }, nodes: { mining_speed: 1 }, tokensSpent: 1, powder: {} } }, {});
  const g = stuck.builds.find(b => b.id === 'gems');
  assert.equal(g.steps.length, 0);
  assert.equal(g.targets.mining_speed.status, 'up', 'цели остаются, клиент пишет «сейчас нечего», а не «всё сделано»');
});

test('перестановка подбирает замену, если выбранный к снятию перк нужен как проход', () => {
  const t = buildTree('hotm', {}, { level: 10 });
  const com = BUILDS.hotm.find(b => b.id === 'commissions');
  const owned = purchaseOrder(t, [...com.perks.filter(id => id !== 'pickobulus'), 'no_stone_unturned', 'mining_speed_boost'], []);
  assert.ok(connected(t, owned));
  const nodes = Object.fromEntries(owned.map(id => [id, 1]));
  const s = hotmTreeSection({ mining: { hotm: { level: 10 }, nodes, tokensSpent: 25, powder: {} } }, {});
  const b = s.builds.find(x => x.id === 'commissions');
  assert.deepEqual(b.missing, ['pickobulus']);
  const swap = b.steps.find(x => x.kind === 'swap');
  assert.ok(swap, 'есть лишний перк — перестановка должна найтись');
  assert.deepEqual(swap.add, ['pickobulus']);
  assert.ok(connected(s, owned.filter(id => !swap.remove.includes(id)).concat(swap.add)));
});

test('сборка Mithril и Titanium: металлы сверху дерева, Sky Mall остаётся', () => {
  const s = hotmTreeSection(zucchini(), {});
  const b = s.builds.find(x => x.id === 'mithril');
  assert.ok(b, 'есть вкладка Mithril и Titanium');
  // Mithril и Titanium — Dwarven Metals: Titanium Insanium — шанс Titanium, способность — Maniac Miner (руководство, HotM 7)
  for (const id of ['titanium_insanium', 'maniac_miner']) assert.equal(b.targets[id].status, 'add', id);
  assert.equal(b.targets.titanium_insanium.target, 50);
  const swap = b.steps.find(x => x.kind === 'swap');
  assert.ok(swap && swap.add.includes('titanium_insanium') && swap.add.includes('maniac_miner'));
  // Sky Mall в сборке (бафф ×5 Titanium на день, вики) — не снимается
  assert.ok(!swap.remove.includes('sky_mall'), swap.remove.join());
  assert.equal(b.targets.sky_mall.status, 'done');
  assert.ok(connected(s, s.perks.filter(p => p.level > 0).map(p => p.id).filter(id => !swap.remove.includes(id)).concat(swap.add)));
  // Strong Arm и Metal Head — в конце очереди: сначала основа, потом усиления металлов
  assert.ok(b.order.indexOf('metal_head') > b.order.indexOf('maniac_miner'));
});

test('HotF: цены Whispers по вики, токены и сборки, которые можно собрать по цепочке', async () => {
  const { TREES } = await import('../src/guides/trees/data.js');
  const { hotfTokens } = await import('../src/guides/trees/index.js');
  // суммы уровней 2–10 из таблиц вики (Heart of the Forest/List)
  const sum = (id, a, b) => { let t = 0; for (let l = a - 1; l < b; l++) t += calc(TREES.hotf[id].cost, { level: l }); return t; };
  assert.equal(sum('forest_speed', 2, 10), 10_493);
  assert.equal(sum('two_for_one', 2, 10), 1_307);
  assert.equal(sum('timber', 2, 10), 4_705_857);
  assert.equal(calc(TREES.hotf.sweep.cost, { level: 0 }), 0, 'первый уровень — за токен');
  const t8 = buildTree('hotf', {}, { level: 8 });
  assert.ok(t8.perks.every(p => !p.unknownCost), 'у всех перков HotF есть цена');
  // токены: 1 + 2×7 за уровни, Center of the Forest по одному на уровнях 1 и 5
  assert.equal(hotfTokens(4, 0), 7);
  assert.equal(hotfTokens(8, 5), 17);
  for (const b of BUILDS.hotf) {
    assert.ok(connected(t8, b.perks), `сборка ${b.id} связана от Sweep`);
    assert.ok(b.perks.filter(id => id !== 'center_of_the_forest').length <= hotfTokens(8, 5), `сборка ${b.id} влезает в токены`);
    for (const id of [...b.order, ...(b.bridges || [])]) assert.ok(b.perks.includes(id), `${b.id}: ${id} есть в perks`);
  }
  // пустое дерево на HotF 4: план тратит ровно 7 токенов, и каждый следующий соседствует с уже взятыми
  const s = hotfTreeSection({ hotfXp: 40_000, hotfNodes: {}, gather: { tokensForest: 0, whispers: {} } }, {});
  assert.deepEqual(s.tokens, { total: 7, spent: 0, free: 7 });
  for (const b of s.builds) {
    const take = b.steps.filter(x => x.kind === 'take').flatMap(x => x.add);
    // токены не пропадают: мостик в конце без перка за ним не берётся, его токен — «по желанию» (spare)
    assert.equal(take.length + b.spare, 7, b.id);
    assert.ok(!(b.bridges || []).includes(take[take.length - 1]) || b.order?.includes(take[take.length - 1]), `${b.id}: мостик в конце`);
    for (let i = 1; i <= take.length; i++) assert.ok(connected(s, take.slice(0, i)), `${b.id}: шаг ${take[i - 1]} не соединён`);
    // «взять» — только то, до чего можно дойти по сборке на этом уровне дерева
    const add = Object.entries(b.targets).filter(([, x]) => x.status === 'add').map(([id]) => id);
    assert.ok(connected(s, add), `${b.id}: «взять» не связано`);
  }
});

test('HotM после сброса: перки шагами по ~6, цель и уровень на нынешний Powder, мостик не «по желанию»', () => {
  const s = hotmTreeSection({ mining: { hotm: { level: 10 }, nodes: { core_of_the_mountain: 10 }, tokensSpent: 0, powder: { mithrilAvail: 9e6, gemstoneAvail: 3e6, glaciteAvail: 4e5 } } }, {});
  const b = s.builds.find(x => x.id === 'glacite');
  const takes = b.steps.filter(x => x.kind === 'take');
  assert.ok(takes.length >= 3, 'не одна стена из 24 перков');
  for (const t of takes) assert.ok(t.add.length <= 8, t.add.join());
  assert.equal(takes.flatMap(t => t.add).length, 25, 'все 25 токенов расписаны');
  const g = Object.assign({}, ...takes.map(t => t.goals));
  assert.equal(g.mining_speed.target, 50);
  assert.equal(g.mining_speed.now, 50, '9 млн Mithril хватает на Mining Speed до максимума');
  assert.ok(g.professional.now > 1 && g.professional.now < 140, 'Gemstone хватает только на часть');
  assert.equal(g.surveyor.target, 1, 'мостик — 1 уровень');
  assert.equal(b.targets.surveyor.status, 'bridge', 'мостик к Strong Arm и Metal Head — нужен, а не «по желанию»');
  assert.ok(b.powder.need.GEMSTONE > 0 && b.powder.left.MITHRIL < 9e6);
});

test('HotM: «взять» и мостики вместе не больше токенов, лишнее — «не хватает токенов»', () => {
  const s = hotmTreeSection({ mining: { hotm: { level: 10 }, nodes: { core_of_the_mountain: 10 }, tokensSpent: 0, powder: {} } }, {});
  for (const b of s.builds) {
    const n = Object.values(b.targets).filter(t => ['add', 'bridge'].includes(t.status)).length;
    assert.ok(n <= 25, `${b.id}: ${n} перков на 25 токенов`);
  }
  // на HotM 7 токенов меньше, чем перков в сборке Mineshaft: лишнее — отдельной группой «не хватает токенов»
  const low = hotmTreeSection({ mining: { hotm: { level: 7 }, nodes: { core_of_the_mountain: 7 }, tokensSpent: 0, powder: {} } }, {});
  const g = low.builds.find(b => b.id === 'glacite');
  assert.ok(g.notoken.length > 0 && g.notoken.every(id => g.targets[id].status === 'notoken'));
});

test('HotM и HotF на любом уровне: «взять» + мостики не больше свободных токенов во всех сборках', () => {
  const cnt = b => Object.entries(b.targets).filter(([id, t]) => ['add', 'bridge'].includes(t.status) && !['center_of_the_forest', 'core_of_the_mountain'].includes(id)).length;
  for (let L = 1; L <= 10; L++) {
    const core = L >= 5 ? L : 0;
    const s = hotmTreeSection({ mining: { hotm: { level: L }, nodes: core ? { core_of_the_mountain: core } : {}, tokensSpent: 0, powder: {} } }, {});
    for (const b of s.builds) assert.ok(cnt(b) <= s.tokens.free, `HotM ${L} ${b.id}: ${cnt(b)} > ${s.tokens.free}`);
  }
  [0, 3000, 12000, 37000, 97000, 197000, 347000, 547000].forEach((xp, i) => {
    const s = hotfTreeSection({ hotfXp: xp, hotfNodes: {}, gather: { tokensForest: 0, whispers: {} } }, {});
    for (const b of s.builds) assert.ok(cnt(b) <= s.tokens.free, `HotF ${i + 1} ${b.id}: ${cnt(b)} > ${s.tokens.free}`);
  });
});

test('HotM: 25 токенов на HotM 10 и Core 10 (вики: Core даёт +1/+1/+1/+2)', () => {
  const s = hotmTreeSection({ mining: { hotm: { level: 10 }, nodes: { core_of_the_mountain: 10 }, tokensSpent: 0, powder: {} } }, {});
  assert.deepEqual(s.tokens, { total: 25, spent: 0, free: 25 });
  const g = s.builds.find(b => b.id === 'glacite');
  assert.ok(g.steps.filter(x => x.kind === 'take').flatMap(x => x.add).length <= 25);
});

test('HotM: токен не тратится на мостик, за которым не хватает токена на сам перк', () => {
  const s = hotmTreeSection({ mining: { hotm: { level: 10 }, nodes: { core_of_the_mountain: 10 }, tokensSpent: 0, powder: {} } }, {});
  const g = s.builds.find(b => b.id === 'glacite');
  const takes = g.steps.filter(x => x.kind === 'take');
  const last = takes.at(-1).add.at(-1);
  assert.ok(g.perks.includes(last), `последний шаг не мостик: ${last}`);
  assert.equal(takes[0].spare, 25 - takes.flatMap(x => x.add).length);
});
