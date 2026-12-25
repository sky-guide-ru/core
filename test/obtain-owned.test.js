// «Как получить» учитывает, что у игрока уже есть: не только Sacks, но и рюкзаки, эндер-сундук, гардероб, питомцы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildObtainGuide } from '../src/analysis/obtain.js';
import { whereOwned, ownedPool, takeOwned } from '../src/lib/owned.js';
import { ownedCount } from '../src/roadmap/cart.js';

const items = new Map(Object.entries({
  DIVAN_DRILL: { id: 'DIVAN_DRILL', name: "Divan's Drill", recipes: [
    { type: 'forge', inputs: ['TITANIUM_DRILL_4:1', 'DIVAN_ALLOY:1', 'SKYBLOCK_COIN:50000000'], duration: 30 },
  ] },
  TITANIUM_DRILL_4: { id: 'TITANIUM_DRILL_4', name: 'Titanium Drill DR-X655', recipes: [] },
  DIVAN_ALLOY: { id: 'DIVAN_ALLOY', name: "Divan's Alloy", recipes: [] },
}));
const prices = { TITANIUM_DRILL_4: 475e6, DIVAN_ALLOY: 1.57e9 };
const buy = id => prices[id] ? { price: prices[id], market: 'ah' } : null;

test('Forge: бур из рюкзака помечен «есть» и не входит в «докупить»', () => {
  const member = { inv: { backpacks: { 0: [{ id: 'TITANIUM_DRILL_4', count: 1 }] }, sacks: {} } };
  const g = buildObtainGuide('DIVAN_DRILL', { items, constants: {}, buy, member });
  const forge = g.methods.find(m => m.kind === 'forge');
  const drill = forge.steps.find(s => s.tree).tree.find(n => n.id === 'TITANIUM_DRILL_4');
  assert.equal(drill.have, 1);
  assert.equal(drill.need, 0);
  assert.equal(drill.from, 'рюкзак 1');
  assert.equal(drill.rest, 0);
  assert.equal(forge.fromStock, 475e6);
  // без игрока — как раньше
  const g0 = buildObtainGuide('DIVAN_DRILL', { items, constants: {}, buy });
  const d0 = g0.methods.find(m => m.kind === 'forge').steps.find(s => s.tree).tree.find(n => n.id === 'TITANIUM_DRILL_4');
  assert.equal(d0.have, undefined);
});

// Сводка «Дешевле всего» несёт ту же сумму, по которой выбран способ: сколько докупить, а не полную цену пути
// (раньше Forge за 2,1 млрд «дешевле» аукциона за 1,9 млрд — выбран по «докупить», а показан полной ценой)
test('«Дешевле всего»: способ выбран по «докупить», и сводка показывает ту же сумму', () => {
  const member = { inv: { backpacks: { 0: [{ id: 'TITANIUM_DRILL_4', count: 1 }] }, sacks: {} } };
  const buyAh = id => id === 'DIVAN_DRILL' ? { price: 1.9e9, market: 'ah' } : buy(id);
  const g = buildObtainGuide('DIVAN_DRILL', { items, constants: {}, buy: buyAh, member });
  assert.equal(g.cheapest.kind, 'forge');
  assert.equal(g.cheapest.total, 475e6 + 1.57e9 + 50e6, 'полная цена пути — для справки');
  assert.equal(g.cheapest.fromStock, 475e6);
  assert.equal(g.cheapest.left, 1.57e9 + 50e6, 'докупить меньше аукциона — потому и «дешевле всего»');
  const g0 = buildObtainGuide('DIVAN_DRILL', { items, constants: {}, buy: buyAh });
  assert.equal(g0.cheapest.kind, 'market', 'без запасов аукцион дешевле');
  assert.equal(g0.cheapest.left, undefined, 'без запасов — только полная цена');
});

test('whereOwned: все хранилища, мешки и питомцы; запас тратится один раз', () => {
  const inv = { inventory: [{ id: 'X', count: 2 }], enderChest: [{ id: 'X', count: 3 }], wardrobe: [{ id: 'X' }], sacks: { X: 10 },
    backpacks: { 2: [{ id: 'X', count: 1 }] }, rift: [{ id: 'X', count: 99 }] };
  assert.deepEqual(whereOwned(inv, 'X'), [['инвентарь', 2], ['гардероб', 1], ['эндер-сундук', 3], ['рюкзак 3', 1], ['мешки', 10]]);
  assert.equal(ownedCount(inv, 'X'), 17);
  assert.deepEqual(whereOwned(null, 'ENDER_DRAGON;3', [{ id: 'ENDER_DRAGON;3' }]), [['Pets', 1]]);
  const pool = ownedPool({ inv });
  assert.deepEqual(takeOwned(pool, 'X', 4), { have: 4, where: [['инвентарь', 2], ['гардероб', 1], ['эндер-сундук', 1]] });
  assert.deepEqual(takeOwned(pool, 'X', 20), { have: 13, where: [['эндер-сундук', 2], ['рюкзак 3', 1], ['мешки', 10]] });
  assert.deepEqual(takeOwned(pool, 'X', 1), { have: 0, where: [] });
});

// Один запас тратится один раз и на дереве Forge: одинаковый материал в двух ингредиентах не считается дважды
// (раньше у Forge на каждый ингредиент заводился свой запас, у обычного крафта — общий на всё дерево).
test('Forge: общий материал двух ингредиентов берётся из запасов один раз', () => {
  const rec = (a, b) => ({ type: 'crafting', A1: `${a}:5`, A2: `${b}:5`, A3: '', B1: '', B2: '', B3: '', C1: '', C2: '', C3: '' });
  const items2 = new Map(Object.entries({
    TOP_FORGE: { id: 'TOP_FORGE', name: 'Top Forge', recipes: [{ type: 'forge', inputs: ['PART_A:1', 'PART_B:1'], duration: 60 }] },
    TOP_CRAFT: { id: 'TOP_CRAFT', name: 'Top Craft', recipes: [{ type: 'crafting', A1: 'PART_A:1', A2: 'PART_B:1', A3: '', B1: '', B2: '', B3: '', C1: '', C2: '', C3: '' }] },
    PART_A: { id: 'PART_A', name: 'Part A', recipes: [rec('RAW', 'RAW')] },
    PART_B: { id: 'PART_B', name: 'Part B', recipes: [rec('RAW', 'RAW')] },
    RAW: { id: 'RAW', name: 'Raw', recipes: [] },
  }));
  const buy2 = id => id === 'RAW' ? { price: 10, market: 'bazaar' } : null;
  const member = { inv: { sacks: { RAW: 10 } } }; // нужно 10 + 10, есть 10
  const haveRaw = tree => { let n = 0; const walk = x => { if (x.id === 'RAW') n += x.have || 0; (x.children || []).forEach(walk); }; tree.forEach(walk); return n; };
  const tree = (id, kind) => buildObtainGuide(id, { items: items2, constants: {}, buy: buy2, member }).methods.find(m => m.kind === kind).steps.find(s => s.tree).tree;
  assert.equal(haveRaw(tree('TOP_CRAFT', 'craft')), 10, 'крафт: запас один на всё дерево');
  assert.equal(haveRaw(tree('TOP_FORGE', 'forge')), 10, 'Forge: тот же запас не должен считаться дважды');
});
