// Блоки гайдов Minions и Bestiary на справочнике: типы миньонов, Tier XII, улучшения, редкий дроп семейств.
import test from 'node:test';
import assert from 'node:assert/strict';
import { minionIndex, tierTwelveView, modifiersView, typesView, ladderView } from '../src/guides/minions-view.js';
import { collTier } from '../src/collections/index.js';
import { bestiaryIndex, rareDropsView, familiesView } from '../src/guides/bestiary-view.js';
import { minionSlots, SLOT_STEPS } from '../src/minions/index.js';

function catalog() {
  const sources = {
    'npc_shop:WHEAT_GENERATOR_12': { kind: 'npc_shop', output: 'WHEAT_GENERATOR_12', by: 'TONY_SHOP_NPC', coins: 0, inputs: [{ id: 'SKYBLOCK_PELT', count: 75 }, { id: 'WHEAT_GENERATOR_11', count: 1 }] },
    'npc_shop:BLAZE_GENERATOR_12': { kind: 'npc_shop', output: 'BLAZE_GENERATOR_12', by: 'HILDA_NPC', coins: 2_000_000, inputs: [{ id: 'BLAZE_GENERATOR_11', count: 1 }] },
    'npc_shop:BLAZE_GENERATOR_12#2': { kind: 'npc_shop', output: 'BLAZE_GENERATOR_12', by: 'MARTHOS_NPC', coins: 2_000_000, inputs: [{ id: 'BLAZE_GENERATOR_11', count: 1 }] },
    'craft:CLAY_GENERATOR_12': { kind: 'craft', output: 'CLAY_GENERATOR_12', inputs: [{ id: 'GENERATOR_UPGRADE_STONE_CLAY_12', count: 1 }, { id: 'CLAY_GENERATOR_11', count: 1 }] },
    'npc_shop:GENERATOR_UPGRADE_STONE_CLAY_12': { kind: 'npc_shop', output: 'GENERATOR_UPGRADE_STONE_CLAY_12', by: 'LUKAS_NPC', coins: 2_000_000, inputs: [] },
    'drop:SUMMONING_EYE': { kind: 'drop', output: 'SUMMONING_EYE', by: 'VOIDLING_EXTREMIST_MONSTER', chance: 0.0008 },
    'drop:ENDER_PEARL': { kind: 'drop', output: 'ENDER_PEARL', by: 'VOIDLING_EXTREMIST_MONSTER', chance: 1 },
  };
  const min = (type, tier, extra = {}) => [`${type}_GENERATOR_${tier}`, { id: `${type}_GENERATOR_${tier}`, name: `${type[0]}${type.slice(1).toLowerCase()} Minion ${tier === 1 ? 'I' : 'XII'}`, kind: 'minion', minion: { type, tier }, sources: Object.keys(sources).filter(k => sources[k].output === `${type}_GENERATOR_${tier}`), ...extra }];
  const items = Object.fromEntries([
    min('WHEAT', 1, { craftReqText: 'Requires: Wheat I' }), min('WHEAT', 12),
    min('BLAZE', 1, { craftReqText: 'Requires: Blaze Rod I' }), min('BLAZE', 12),
    min('CLAY', 1), min('CLAY', 12),
    ['GENERATOR_UPGRADE_STONE_CLAY_12', { id: 'GENERATOR_UPGRADE_STONE_CLAY_12', name: 'Clay Minion XII Upgrade Stone', kind: 'material', sources: ['npc_shop:GENERATOR_UPGRADE_STONE_CLAY_12'] }],
    ['FLYCATCHER_UPGRADE', { id: 'FLYCATCHER_UPGRADE', name: 'Flycatcher', kind: 'material', effects: ['Minion Upgrade', 'This item can be used as a minion upgrade. Increases the speed of your minion by 20%.'] }],
    ['PLASMA_BUCKET', { id: 'PLASMA_BUCKET', name: 'Plasma Bucket', kind: 'material', effects: ['Minion Fuel', 'Increases the speed of your minion by 35%. Unlimited Duration!'] }],
    ['INFERNO_FUEL_BLAZE_ROD', { id: 'INFERNO_FUEL_BLAZE_ROD', name: 'Inferno Minion Fuel', kind: 'material', effects: ['Minion Fuel', 'x'] }],
    ['SUMMONING_EYE', { id: 'SUMMONING_EYE', name: 'Summoning Eye', kind: 'material' }],
    ['ENDER_PEARL', { id: 'ENDER_PEARL', name: 'Ender Pearl', kind: 'material' }],
  ]);
  const nodes = {
    'collection:WHEAT:1': { kind: 'collection_tier', category: 'farming', item: 'WHEAT', tier: 1, amount: 50, title: 'Wheat I' },
    'collection:BLAZE_ROD:1': { kind: 'collection_tier', category: 'combat', item: 'BLAZE_ROD', tier: 1, amount: 50, title: 'Blaze Rod I' },
    'npc:TONY_SHOP_NPC': { kind: 'npc', title: 'Tony (NPC)' }, 'npc:HILDA_NPC': { kind: 'npc', title: 'Hilda' }, 'npc:MARTHOS_NPC': { kind: 'npc', title: 'Marthos' }, 'npc:LUKAS_NPC': { kind: 'npc', title: 'Lukas the Aquarist' },
    'mob:VOIDLING_EXTREMIST_MONSTER': { id: 'mob:VOIDLING_EXTREMIST_MONSTER', kind: 'mob', name: 'Voidling Extremist', level: 100, combatXp: 750, zones: ['Void Sepulture'] },
  };
  return { items, sources, nodes };
}
const ctxOf = (m = {}) => ({ catalog: catalog(), m, has: () => false, price: () => 0 });
const analysis = types => ({ types, ladder: SLOT_STEPS.map(([need, slots]) => ({ need, slots, done: need <= 15 })), nextAt: 30, left: 4 });

test('миньоны: лестница слотов до 700 крафтов, 27 слотов без Elizabeth', () => {
  assert.deepEqual(minionSlots(700), { slots: 27, nextAt: null, left: 0 });
  assert.equal(minionSlots(699).nextAt, 700);
  const v = ladderView(analysis([]));
  assert.equal(v.items.find(t => t.state === 'next').value.replace(/\s/g, ' '), '30 крафтов');
});

test('миньоны: типы из справочника со скиллом по коллекции и замком рецепта', () => {
  const list = minionIndex(catalog());
  assert.deepEqual(list.map(t => [t.type, t.skill, t.max]), [['WHEAT', 'farming', 12], ['BLAZE', 'combat', 12], ['CLAY', 'other', 12]]);
  assert.equal(collTier({}, 'WHEAT'), null);
  const m = { unlockedCollTiers: ['WHEAT_1'], collections: { WHEAT: 60, BLAZE_ROD: 10 } };
  const v = typesView(ctxOf(m), list, analysis([{ type: 'WHEAT', top: 12, missing: [] }]));
  assert.equal(v.items[0].state, 'done');
  assert.equal(v.items[1].chip.text, 'рецепт закрыт');
  assert.match(v.items[1].facts[0][1], /10 из 50/);
  assert.equal(v.items[1].group, 'Combat');
});

test('миньоны: Tier XII по продавцам, два NPC в одной группе, камень Upgrade Stone', () => {
  const list = minionIndex(catalog());
  const v = tierTwelveView(ctxOf(), list, analysis([{ type: 'WHEAT', top: 12 }]));
  const names = v.items.map(t => t.name);
  assert.deepEqual(names, ['Tony', 'Hilda или Marthos', 'Lukas the Aquarist']);
  assert.equal(v.items[0].state, 'done');
  assert.equal(v.items[2].open, 'GENERATOR_UPGRADE_STONE_CLAY_12');
});

test('миньоны: улучшения и топливо из справочника без топлива Inferno', () => {
  const v = modifiersView(ctxOf());
  assert.deepEqual(v.items.map(t => t.key), ['FLYCATCHER_UPGRADE', 'PLASMA_BUCKET']);
  assert.equal(v.items[0].text, 'Increases the speed of your minion by 20%.');
  assert.equal(v.items[1].group, 'Топливо навсегда');
});

test('Bestiary: семейство находит моба справочника, редкий дроп считается с бонусом Magic Find', () => {
  const ix = bestiaryIndex(catalog());
  const f = { name: 'Voidling Extremist', cat: 'combat_3', mobs: ['voidling_extremist_100'], reward: 'mob', kills: 100, tier: 5, max: 15, cap: 3000, next: 250, done: false, steps: [] };
  assert.equal(ix.find(f).nodes.length, 1);
  const s = { progress: [f], islands: [{ key: 'combat_3' }] };
  const v = rareDropsView(ctxOf(), s, ix);
  assert.equal(v.items.length, 1);
  assert.equal(v.items[0].open, 'SUMMONING_EYE');
  assert.match(v.items[0].facts[1][1], /0,09% \(\+15 Magic Find\)/); // 0,08% × 1,15
  assert.match(v.items[0].facts[2][1], /\+45 Magic Find/);
  const fam = familiesView(ctxOf(), s, ix, { bonusText: b => `+${b.mf}` });
  assert.match(fam.items[0].sub, /Void Sepulture · ур\. 100/);
  assert.equal(fam.items[0].value, '5 / 15');
});
