import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillPetLore, petNumbers, petTier } from '../src/lib/pet-lore.js';

const petnums = { ENDER_DRAGON: { LEGENDARY: {
  1: { otherNums: [2, 0.5], statNums: { STRENGTH: 0.5, CRIT_DAMAGE: 0.5 } },
  100: { otherNums: [200, 50], statNums: { STRENGTH: 50, CRIT_DAMAGE: 50 } },
} } };

test('лор питомца: подстановка чисел для 100 уровня', () => {
  const r = fillPetLore('ENDER_DRAGON;4', '[Lvl {LVL}] Ender Dragon', ['§7Strength: §c+{STRENGTH}', '§7Deal §a{0}% §7more', '{UNKNOWN}'], petnums);
  assert.equal(r.name, '[Ур. 100] Ender Dragon');
  assert.deepEqual(r.lore, ['§7Strength: §c+50', '§7Deal §a200% §7more', '{UNKNOWN}']);
});

test('лор питомца: интерполяция между уровнями и не-питомцы', () => {
  const r = fillPetLore('ENDER_DRAGON;4', '[Lvl {LVL}] Ender Dragon', ['+{STRENGTH}'], petnums, 50);
  assert.equal(r.lore[0], '+25');
  assert.equal(r.name, '[Ур. 50] Ender Dragon');
  const plain = fillPetLore('HYPERION', 'Hyperion', ['+{0}'], petnums);
  assert.deepEqual(plain.lore, ['+{0}']);
  const noTable = fillPetLore('ROCK;4', '[Lvl {LVL}] Rock', ['+{0}'], petnums);
  assert.equal(noTable.lore[0], '+{0}');
});

test('Golden Dragon: уровни 101–200, до них — яйцо без чисел', () => {
  const table = { 1: { otherNums: [5], statNums: { STRENGTH: 25 } }, 100: { otherNums: [10], statNums: { STRENGTH: 50 } }, stats_levelling_curve: '101:200:1' };
  const nums = { GOLDEN_DRAGON: { LEGENDARY: table } }, lore = ['Strength: +{STRENGTH}'];
  const show = level => fillPetLore('GOLDEN_DRAGON;4', '[Lvl {LVL}] Golden Dragon', lore, nums, level);
  assert.deepEqual([show().name, show().lore[0]], ['[Ур. 200] Golden Dragon', 'Strength: +50'], 'карточка показывает взрослого дракона');
  assert.equal(petNumbers(table, 99), null);
  assert.equal(petNumbers(table, 101).statNums.STRENGTH, 25);
  assert.equal(petNumbers(table, 200).statNums.STRENGTH, 50);
});

test('Tier Boost поднимает редкость питомца, но до Mythic — только у Bingo (вики, Tier Boost)', () => {
  const boosted = (type, tier) => petTier({ type, tier, heldItem: 'PET_ITEM_TIER_BOOST' });
  assert.deepEqual([boosted('TIGER', 'EPIC'), boosted('TIGER', 'LEGENDARY'), boosted('BINGO', 'LEGENDARY'), petTier({ type: 'TIGER', tier: 'EPIC' })], ['LEGENDARY', 'LEGENDARY', 'MYTHIC', 'EPIC']);
});
