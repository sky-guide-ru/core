import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeItem } from '../src/nbt.js';

test('название предмета без значков ресурс-пака Hypixel', () => {
  const it = normalizeItem({ Count: 1, tag: { ExtraAttributes: { id: 'GOLD_GIFT_TALISMAN' }, display: { Name: '§6 §6Gold Gift Talisman', Lore: ['§6§lLEGENDARY ACCESSORY'] } } });
  assert.equal(it.name, 'Gold Gift Talisman');
  assert.equal(it.rarity, 'LEGENDARY');
});
