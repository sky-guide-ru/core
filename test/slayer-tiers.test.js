// Число тиров босса Slayer — один факт (catalog/data/slayer-facts.json, сверено с вики): Sven Packmaster имеет Tier V
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { slayerNodes } from '../src/catalog/nodes/progress.js';
import { SLAYER_MAX_TIER } from '../src/guides/combat/data.js';

const facts = JSON.parse(fs.readFileSync(new URL('../src/catalog/data/slayer-facts.json', import.meta.url), 'utf8'));

test('Sven Packmaster: пять тиров, Tier V есть и в справочнике, и в гайде', () => {
  assert.equal(facts.tiers.wolf, 5);
  assert.equal(SLAYER_MAX_TIER.wolf, 5);
  const { nodes } = slayerNodes({ slayer_xp: { wolf: [5, 15, 200, 1000, 5000, 20000, 100000, 400000, 1000000] } }, new Map());
  const tiers = nodes.filter(n => n.kind === 'slayer_boss' && n.slayer === 'wolf').map(n => n.tier);
  assert.deepEqual(tiers, [1, 2, 3, 4, 5]);
  assert.equal(nodes.find(n => n.id === 'slayer_boss:wolf:5').cost, 100000);
});

test('тиры гайда и справочника — одна таблица; стоимость квеста есть на каждый тир', () => {
  assert.deepEqual(SLAYER_MAX_TIER, facts.tiers);
  for (const [k, n] of Object.entries(facts.tiers)) if (facts.costs[k]) assert.equal(facts.costs[k].length, n, k);
});

test('требования тиров слееров — из справочника: Combat 5/10/15/25, Slayer 7 для T5', async () => {
  const { tierNeeds } = await import('../src/calc/slayer-bosses.js');
  assert.deepEqual(tierNeeds('zombie', 1), { combat: 0, slayer: 0 });
  assert.deepEqual(tierNeeds('blaze', 3), { combat: 10, slayer: 0 });
  assert.deepEqual(tierNeeds('wolf', 5), { combat: 25, slayer: 7 });
  assert.deepEqual(tierNeeds('enderman', 4), { combat: 15, slayer: 0 });
});

test('Inferno Demonlord: true damage — числа по фазам (вики с 10.06.2026), не доля Health', async () => {
  const { SLAYER_BOSSES } = await import('../src/calc/slayer-bosses.js');
  const { fight } = await import('../src/calc/kit.js');
  const tiers = SLAYER_BOSSES.blaze.tiers;
  assert.deepEqual(tiers.map(t => t.trueDps), [115, 190, 320, 955]);
  assert.ok(tiers.every(t => t.truePct === undefined));
  // Получаемый урон не растёт с запасом Health
  const kit = { combatLevel: 30 }, weapon = { damage: 100, kind: 'melee' };
  const take = health => { const f = fight(kit, { health, defense: 0, true_defense: 0, strength: 0, crit_damage: 0, crit_chance: 0 }, weapon, { ...tiers[3], dps: 0 }); return health / f.survive; };
  assert.equal(Math.round(take(5000)), Math.round(take(30000)));
});

test('гайд Slayer: тир без нужного Combat закрыт и пишет, сколько нужно', async () => {
  const { tiersView } = await import('../src/guides/slayer-view.js');
  const { tierNeeds } = await import('../src/calc/slayer-bosses.js');
  const info = { ru: 'Zombie', icon: 'x', tiers: [{}, {}, {}] };
  const v = tiersView({ info, key: 'zombie', costs: [1, 2, 3], bossXp: [5, 25, 100], kills: { 1: 3 }, top: 1, needs: t => tierNeeds('zombie', t), combat: 3, lvl: 2, vamp: false, hpOf: () => '1' });
  assert.equal(v.items[1].state, 'off');
  assert.ok(v.items[1].facts.some(f => f[1] === 'Combat 5'));
  const ok = tiersView({ info, key: 'zombie', costs: [1, 2, 3], bossXp: [5, 25, 100], kills: { 1: 3 }, top: 1, needs: t => tierNeeds('zombie', t), combat: 5, lvl: 2, vamp: false, hpOf: () => '1' });
  assert.equal(ok.items[1].state, 'next');
});
