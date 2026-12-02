import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upgradeParts } from '../src/parse/upgrades.js';
import { planItemUpgrades } from '../src/analysis/item-upgrades.js';
import { drillUpgrades, stockOf, forgeForSelf } from '../src/market/forge.js';
import { buildGuide } from '../src/guides/index.js';
import { ownercatMember } from './fixtures/ownercat.js';

const item = (id, inputs) => [id, { id, displayname: id, type: 'DRILL', recipes: inputs ? [{ type: 'forge', inputs, duration: 30 }] : [] }];
const items = new Map([
  item('TITANIUM_DRILL_4'), item('DIVAN_DRILL', ['TITANIUM_DRILL_4:1', 'DIVAN_ALLOY:1', 'SKYBLOCK_COIN:50000000']),
  item('RUBY_POLISHED_DRILL_ENGINE'),
  item('SAPPHIRE_POLISHED_DRILL_ENGINE', ['RUBY_POLISHED_DRILL_ENGINE:1', 'DIAMOND:10']),
  item('GOBLIN_OMELETTE_BLUE_CHEESE', ['GOBLIN_OMELETTE:1', 'EGG:5']), item('GOBLIN_OMELETTE_SUNNY_SIDE', ['EGG:3']),
]);
const prices = { GOBLIN_OMELETTE: 20, RUBY_POLISHED_DRILL_ENGINE: 90, DIAMOND: 8, DIVAN_ALLOY: 1000, EGG: 2, SAPPHIRE_POLISHED_DRILL_ENGINE: 195 };
const member = { mining: { hotm: 10 }, mode: { market: true } };
const drill = (module = 'GOBLIN_OMELETTE_SPICY') => ({ id: 'TITANIUM_DRILL_4', type: 'DRILL', rarity: 'MYTHIC', upgrades: upgradeParts({ drill_part_engine: 'ruby_polished_drill_engine', drill_part_upgrade_module: module }) });
const options = (it = drill()) => {
  const owned = new Map([['TITANIUM_DRILL_4', [it]]]);
  return { owned, stock: stockOf(member, owned), member, price: id => prices[id] || null, priceAh: id => prices[id] || null };
};

test('drill: every installed Omelette variant survives recognition and gets explicit alternatives', () => {
  for (const mod of ['SPICY', 'PESTO', 'SUNNY_SIDE', 'BLUE_CHEESE']) {
    const id = `GOBLIN_OMELETTE_${mod}`;
    const p = drillUpgrades(items, options(drill(id)));
    assert.equal(p.drill.parts.module, id);
    assert.ok(forgeForSelf(p).every(x => !x.id.includes('OMELETTE')), 'optional modules are not auto-queued');
    assert.ok(p.parts.filter(x => x.key.startsWith('module:')).every(x => x.current === id && x.next !== id));
  }
});

test('drill: personal purchase cost excludes installed component, full recipe keeps its value', () => {
  const p = drillUpgrades(items, options()).parts.find(p => p.key === 'engine');
  assert.equal(p.purchaseCost, 80);
  assert.equal(p.recipeCost, 170);
  assert.equal(p.comparisonCost, 80);
  assert.equal(p.readyPrice, 195);
  assert.equal(p.purchaseMaterials.find(x => x.id === 'RUBY_POLISHED_DRILL_ENGINE').missing, 0);
  const noQuote = drillUpgrades(items, { ...options(), price: () => null }).parts.find(p => p.key === 'engine');
  assert.equal(noQuote.purchaseCost, null);
  assert.equal(noQuote.readyPrice, 195, 'missing ingredient quotes do not erase ready availability');
});

test('drill: another drill installed component is not consumed by the selected drill plan', () => {
  const o = options();
  o.owned.set('DIVAN_DRILL', [{ ...drill('GOBLIN_OMELETTE'), id: 'DIVAN_DRILL' }]);
  o.stock = stockOf(member, o.owned);
  const base = drillUpgrades(items, o).drills.find(d => d.id === 'TITANIUM_DRILL_4');
  const mod = base.upgrades.find(x => x.next === 'GOBLIN_OMELETTE_BLUE_CHEESE');
  assert.equal(mod.purchaseCost, 30);
  assert.equal(mod.purchaseMaterials.find(x => x.id === 'GOBLIN_OMELETTE').missing, 1);

});

test('drill: Polarvoid counts 0..5, coating on X655, module choice is not a universal Blue Cheese requirement', () => {
  const ctx = { getItem: () => ({ type: 'DRILL' }), constants: {}, priceOf: () => 100 };
  for (const n of [0, 1, 3, 5]) {
    const it = { ...drill('GOBLIN_OMELETTE_SUNNY_SIDE'), upgrades: [...drill('GOBLIN_OMELETTE_SUNNY_SIDE').upgrades, ...upgradeParts({ polarvoid: n })] };
    const p = planItemUpgrades(it, ctx);
    const rows = [...p.todo, ...p.done];
    const polar = rows.find(x => x.key === 'polarvoid');
    assert.equal(polar.current, `${n} из 5`);
    assert.equal(polar.cost, (5 - n) * 100);
    assert.ok(rows.some(x => x.key === 'divan_coating'));
    const mod = rows.find(x => x.key === 'drill:module');
    assert.ok(mod.done);
    assert.equal(mod.alternatives.length, 2);
  }
});

test('Mining owns the drill section; Ironman, Stranded and Bingo do not receive market costs', () => {
  for (const type of ['normal', 'ironman', 'stranded', 'bingo']) {
    const m = ownercatMember();
    m.mode = { type, market: type === 'normal' };
    m.inv.inventory = [drill()];
    const g = buildGuide('mining', m, {}, { items, priceOf: id => prices[id] || 0 });
    assert.notEqual(g.status, 'error', g.summary);
    const s = g.sections.find(s => s.kind === 'drillUpgrades');
    assert.equal(s.news, 'forge-drill');
    assert.ok(s.data.drills.length);
    if (type !== 'normal') for (const p of s.data.parts) {
      assert.equal(p.cost, null);
      assert.equal(p.purchaseCost, null);
      assert.equal(p.recipeCost, null);
      assert.equal(p.comparisonCost, null);
      assert.equal(p.readyPrice, null);
    }
  }
});
