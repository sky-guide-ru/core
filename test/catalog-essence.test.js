import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { essenceShops, essenceNode, essenceStarCosts, essenceItemCount } from '../src/catalog/essence.js';

const CAT = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
CAT.items.TEST_SWORD = { id: 'TEST_SWORD', stars: [10, 20, 35].map(amount => [{ essence: 'wither', amount }, { item: 'COAL', amount: 1 }]) };

test('Essence из справочника: перки магазинов, узел с фактами, звёзды вещи', () => {
  const shops = essenceShops(CAT);
  assert.equal(Object.keys(shops).length, 11);
  assert.deepEqual(shops.ESSENCE_FOREST.axed.costs, [5000], 'Axed стоит 5 000 (вики, 0.28)');
  assert.deepEqual(essenceNode(CAT, 'WITHER').shopNpc, 'MALIK_NPC');
  assert.equal(essenceNode(CAT, 'NOPE'), null);
  assert.deepEqual(essenceStarCosts(CAT, 'TEST_SWORD'), { type: 'WITHER', 1: 10, 2: 20, 3: 35 });
  assert.deepEqual(essenceStarCosts(CAT, 'STARRED_TEST_SWORD'), { type: 'WITHER', 1: 10, 2: 20, 3: 35 }, 'STARRED_X читается как X');
  assert.equal(essenceStarCosts(CAT, 'NOPE'), null);
  assert.equal(essenceItemCount(CAT, 'WITHER'), 1);
  assert.deepEqual(essenceShops(null), {});
});
