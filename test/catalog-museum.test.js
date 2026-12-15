import { test } from 'node:test';
import assert from 'node:assert/strict';
import { museumData } from '../src/catalog/museum.js';
import CAT from './fixtures/museum-catalog.json' with { type: 'json' };

test('музей из справочника: записи, XP, сеты брони, высшие тиры и синонимы', () => {
  const d = museumData(CAT);
  assert.equal(Object.keys(d.items).length, 8);
  assert.ok(Object.values(d.items).flat().length > 970);
  assert.deepEqual(d.sets_to_items.POWER_WITHER.filter(x => /CHESTPLATE/.test(x)), ['POWER_WITHER_CHESTPLATE']);
  assert.equal(d.itemToXp.ASPECT_OF_THE_END, 4);
  assert.equal(d.children.ASPECT_OF_THE_VOID, 'ASPECT_OF_THE_END'); // высший тир засчитывает низший
  assert.equal(d.mapped_ids.STARRED_BONZO_STAFF, 'BONZO_STAFF');
  assert.ok(d.items.special.includes('BEDROCK'));
  // вещь из двух сетов (Monster Hunter / Monster Raider) входит в обе записи
  assert.ok(d.sets_to_items.MONSTER_HUNTER.includes('CREEPER_LEGGINGS') && d.sets_to_items.MONSTER_RAIDER.includes('CREEPER_LEGGINGS'));
  // сеты, где museum_data путает состав: берутся из museum-facts.json (вики)
  assert.deepEqual(d.sets_to_items.BLAZE, ['BLAZE_BOOTS', 'BLAZE_CHESTPLATE', 'BLAZE_HELMET', 'BLAZE_LEGGINGS']);
  assert.ok(d.sets_to_items.CRIMSON_HUNTER.includes('BLAZE_BELT') && d.itemToXp.CRIMSON_HUNTER === 5);
  assert.ok(d.sets_to_items.END.includes('ENDER_NECKLACE') && !d.items.special.includes('ENDER_NECKLACE'));
  assert.deepEqual(d.sets_to_items.MONSTER_RAIDER.filter(x => /BOOTS/.test(x)), ['TARANTULA_BOOTS']);
  assert.ok(d.items.special.includes('HUB_FISHING_CHALLENGE_FLYER'));
  assert.equal(museumData(CAT), d, 'считается один раз на справочник');
  assert.equal(museumData(null), null);
});
