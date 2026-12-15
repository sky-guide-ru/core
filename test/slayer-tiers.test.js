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
