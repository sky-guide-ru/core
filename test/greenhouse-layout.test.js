// Прибыль настоящей посадки Greenhouse (profit.js layoutProfit): места на сетке, эффекты соседей по сторонам,
// общий запас соседей до увядания, уничтоженные соседи, вложения, цены без нуля. Факты — catalog/data/greenhouse-facts.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { greenhouseData, layoutProfit, plantsOf, sideEffects, growthCycleHours, greenhouseLayoutProfit } from '../src/greenhouse/index.js';

const item = (id, name, rarity = 'COMMON', kind = 'mutation') => ({ id, name, kind, rarity });
const src = (output, inputs, more = {}) => ({ kind: 'mutation', output, inputs, surface: 'Farmland', stages: 4, chance: 25, spreads: 8, drops: [{ id: 'WHEAT', count: 100 }], ...more });
const CAT = {
  items: {
    WHEAT: item('WHEAT', 'Wheat', 'COMMON', 'material'), PUMPKIN: item('PUMPKIN', 'Pumpkin', 'COMMON', 'material'), SUGAR_CANE: item('SUGAR_CANE', 'Sugar Cane', 'COMMON', 'material'),
    POTATO_ITEM: item('POTATO_ITEM', 'Potato', 'COMMON', 'material'), RED_MUSHROOM: item('RED_MUSHROOM', 'Red Mushroom', 'COMMON', 'material'),
    ALPHA: item('ALPHA', 'Alpha'), BOOM: item('BOOM', 'Boom', 'RARE'), RIVAL: item('RIVAL', 'Rival'), BIG: item('BIG', 'Big', 'EPIC'),
  },
  sources: {
    a: src('ALPHA', [{ id: 'WHEAT', count: 2 }]),
    r: src('RIVAL', [{ id: 'WHEAT', count: 1 }], { chance: 10 }),
    b: src('BOOM', [{ id: 'PUMPKIN', count: 1 }], { mechanics: { destroys: [{ when: ['harvest'], area: 'ring', keeps: ['BOOM'], text: 'взрыв' }] } }),
    g: src('BIG', [{ id: 'WHEAT', count: 4 }], { size: 2 }),
  },
};
const data = greenhouseData(CAT);
const grid = rows => rows.map(r => r.padEnd(10, '.')).join('').split('').map(c => ({ w: 'WHEAT', p: 'PUMPKIN', s: 'SUGAR_CANE', o: 'POTATO_ITEM', m: 'RED_MUSHROOM', B: 'BIG' }[c] || null)).concat(new Array(100).fill(null)).slice(0, 100);
const price = id => ({ WHEAT: 1, PUMPKIN: 2, ALPHA: 100, BOOM: 1000, RIVAL: 50, ETHEREAL_VINE: 0 }[id] || 0);

test('цикл роста: Crop Growth и Greenhouse Speed считаются, не короче 1 ч 45 мин 1 с (вики Growth Cycles)', () => {
  assert.equal(growthCycleHours(), 4);
  assert.equal(growthCycleHours({ speed: 9 }), 4 / 1.5);
  assert.ok(Math.abs(growthCycleHours({ cropGrowth: 100, attr: 10 }) - 4 / 1.26) < 1e-9);
  assert.equal(growthCycleHours({ speed: 9, unique: 10, cropGrowth: 2000, attr: 10 }), 6301 / 3600);
});

test('эффекты соседей: Improved заменяет Harvest Boost, Immunity снимает Harvest Loss, Bonus Drops', () => {
  assert.equal(sideEffects(['WHEAT'], {}).y, 0.2);
  assert.equal(sideEffects(['WHEAT', 'RED_MUSHROOM'], {}).y, 0.3);
  assert.equal(sideEffects(['SUGAR_CANE'], {}).y, -0.2);
  assert.equal(sideEffects(['SUGAR_CANE', 'POTATO_ITEM'], {}).y, 0);
  assert.equal(sideEffects(['PUMPKIN'], {}).bounty, true);
  assert.equal(sideEffects(['WILD_ROSE'], {}).spread, true);
  // у мутации эффекты свои, из справочника
  assert.equal(sideEffects(['X'], { X: { effects: [{ name: 'Harvest Loss', good: false }] } }).y, -0.2);
});

test('растения 2×2 на сетке считаются одним', () => {
  const cells = grid(['BB', 'BB', '..BB', '..BB']);
  const { list } = plantsOf(cells, data.byId);
  assert.equal(list.length, 2);
  assert.deepEqual(list[0].cells, [0, 1, 10, 11]);
});

const only = (...i) => { const o = new Uint8Array(100); for (const x of i) o[x] = 1; return o; };

test('общий сосед двух мест: посадка и запас считаются один раз', () => {
  // w.w.w: два места (клетки 1 и 3) делят среднюю пшеницу
  const one = layoutProfit(data, grid(['w.w']), { price, open: only(1) });
  const two = layoutProfit(data, grid(['w.w.w']), { price, open: only(1, 3) });
  assert.equal(one.plants, 2); assert.equal(two.plants, 3);
  assert.equal(two.invest, 3 * price('WHEAT')); // три растения, а не 2+2
  // два места почти вдвое доходнее; средняя пшеница тратит запас быстрее — простой на отрастание чуть больше
  assert.ok(two.perHour.income <= 2 * one.perHour.income + 1e-9 && two.perHour.income > 1.8 * one.perHour.income);
  // место между пшеницей может занять и RIVAL: доли по весу шанса (25 против 10)
  const alpha = two.rows.find(r => r.id === 'ALPHA'), rival = two.rows.find(r => r.id === 'RIVAL');
  assert.ok(Math.abs(alpha.harvestsPerHour / rival.harvestsPerHour - (25 * 25) / (10 * 10)) < 1e-9);
  assert.ok(two.unsure.some(t => /несколько мутаций/.test(t)));
});

test('пшеница по стороне даёт +20% к культурам с мутации, по диагонали — нет; Pumpkin — Harvest Bounty', () => {
  const noSelf = id => (id === 'WHEAT' ? 1 : 0);
  const a = r => r.rows.find(x => x.id === 'ALPHA');
  // 100 Wheat × (1 + y), y складывается: 2,5% за 1 вид растений + 20% Harvest Boost (вики Yield)
  const side = layoutProfit(data, grid(['w.w']), { price: noSelf, open: only(1) });
  assert.ok(Math.abs(a(side).perHarvest - 100 * 1.225) < 1e-9);
  const diag = layoutProfit(data, grid(['w.w', '...', '...']).map((c, i) => (i === 2 ? null : i === 22 ? 'WHEAT' : c)), { price: noSelf, open: only(11) });
  assert.ok(Math.abs(a(diag).perHarvest - 100 * 1.025) < 1e-9);
  assert.ok(side.unpriced.includes('ALPHA') && a(side).noPrice, 'мутация без цены помечена, а не считается нулём молча');
  const boom = layoutProfit(data, grid(['p.']), { price: id => (id === 'OVERCLOCKER_3000' ? 2000 : price(id)), open: only(1) });
  // 1000 за Boom + 102,5 Wheat + Harvest Bounty: Overclocker 3000 с шансом 0,05%
  assert.ok(Math.abs(boom.rows[0].perHarvest - (1000 + 102.5 + 2000 * 0.0005)) < 1e-9);
});

test('взрыв при сборе: соседей сажают заново за каждый сбор, они не тратят запас', () => {
  const r = layoutProfit(data, grid(['p.']), { price });
  assert.ok(r.perHour.destroyed > 0);
  assert.equal(r.perHour.wear, 0);
  const b = r.rows.find(x => x.id === 'BOOM');
  assert.ok(Math.abs(r.perHour.destroyed - b.harvestsPerHour * price('PUMPKIN')) < 1e-9);
});

test('настоящий справочник: лучшая посадка каждой мутации считается, общий сосед не дороже посадки по отдельности', () => {
  const REAL = JSON.parse(fs.readFileSync(new URL('./fixtures/greenhouse-mutations.json', import.meta.url), 'utf8'));
  const d = greenhouseData(REAL);
  let checked = 0;
  for (const m of d.mutations) {
    if (!m.best) continue;
    const r = layoutProfit(d, m.best.cells, { price: () => 10 });
    assert.ok(Number.isFinite(r.perHour.net), m.id);
    assert.ok(r.rows.some(x => x.id === m.id), `${m.id}: цель растёт на своей посадке`);
    const plantsInBest = m.best.plants.reduce((a, p) => a + p.count, 0);
    assert.equal(r.plants, plantsInBest, `${m.id}: растений столько же, сколько в посадке`);
    checked++;
  }
  assert.ok(checked >= 30);
  // через вход страницы: чужие id и закрытые клетки отбрасываются
  const open = [34, 35, 43, 44, 45, 46, 53, 54, 55, 56, 64, 65];
  const r = greenhouseLayoutProfit({ catalog: REAL, cells: { 44: 'WHEAT', 46: 'WHEAT', 0: 'NOPE' }, open, price: () => 1 });
  assert.equal(r.plants, 2);
});

test('после проверки: Blastberry взрывает всех вокруг, место ждёт отрастания; большие и малые места не множатся', () => {
  const CAT2 = JSON.parse(JSON.stringify(CAT));
  CAT2.sources.b.mechanics.destroys[0].area = 'ring';
  const d2 = greenhouseData(CAT2);
  // p — нужен Boom, w — посторонний сосед в кольце: тоже уничтожается
  const r = layoutProfit(d2, grid(['pw']).map((c, i) => (i === 1 ? null : c)).map((c, i) => (i === 10 ? 'WHEAT' : c)), { price, open: only(1) });
  const b = r.rows.find(x => x.id === 'BOOM');
  assert.ok(Math.abs(r.perHour.destroyed - b.harvestsPerHour * (price('PUMPKIN') + price('WHEAT'))) < 1e-9);
  // кольцо пшеницы вокруг дыры 2×2: BIG и ALPHA на тех же клетках не считаются оба
  const ring = layoutProfit(data, grid(['wwww', 'w..w', 'w..w', 'wwww']), { price, open: only(11, 12, 21, 22) });
  assert.equal(ring.places, 1);
  assert.deepEqual(ring.rows.map(x => x.id), ['BIG']);
});

test('Unique Crops — только виды обычных культур (вики: «Crop»), мутации не в счёт', () => {
  const r = layoutProfit(data, grid(['w.w', '', 'pB', '.BB']).map((c, i) => (i === 31 ? 'BIG' : c)), { price });
  assert.equal(r.unique, 2);
});
