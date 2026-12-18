import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromHypixel } from '../src/catalog/sources/hypixel.js';

// catacombs_requirements у Hypixel действуют только внутри Dungeons (вики Superior_Dragon_Armor; calc/item-access.js)
test('Catacombs-требование Superior Dragon — только для Dungeons, не замок вещи', () => {
  const c = fromHypixel({ id: 'SUPERIOR_DRAGON_CHESTPLATE', name: 'Superior Dragon Chestplate', requirements: [{ type: 'SKILL', skill: 'COMBAT', level: 20 }], catacombs_requirements: [{ type: 'DUNGEON_SKILL', dungeon_type: 'CATACOMBS', level: 14 }] });
  assert.deepEqual(c.requires.map(r => r.node), ['skill:combat:20']);
  assert.deepEqual(c.dungeonRequires.map(r => r.node), ['catacombs:14']);
});
