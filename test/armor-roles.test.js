import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLabels } from '../src/catalog/labels.js';
import { bestFamilyFor } from '../src/advisor/lib/loadouts.js';
import { kuudraFamilyFor } from '../src/advisor/lib/rules/gear.js';
import { KUUDRA_SETS } from '../src/guides/combat/data.js';

const FAMILIES = ['CRIMSON', 'AURORA', 'TERROR', 'FERVOR', 'HOLLOW'];
const ctxOf = (ids, cls) => ({ owned: new Map(ids.map(id => [id, [{ id }]])), m: { dungeons: { selectedClass: cls } }, price: () => 0, name: id => id });

test('справочник: броня с бонусом к стрелам — роль archer, а не melee', () => {
  const armor = (id, stats, extra) => ({ id, name: id, kind: 'armor', rarity: 'LEGENDARY', category: 'CHESTPLATE', stats, sources: [], in: ['neu'], ...extra });
  const cards = new Map([
    armor('TERROR_CHESTPLATE', { health: 230, defense: 65, critical_damage: 50 }, { abilities: [{ name: 'Hydra Strike', desc: 'Every 0.2s, arrow attacks grant 1 stack of Hydra Strike.' }] }),
    armor('CRIMSON_CHESTPLATE', { health: 230, defense: 65, strength: 30, critical_damage: 20 }, { abilities: [{ name: 'Dominus', desc: 'Every 1.5s, melee attacks grant 1 stack of Dominus.' }] }),
    armor('SPEED_WITHER_CHESTPLATE', { health: 260, defense: 120, critical_damage: 45 }, { effects: ['Reduces the damage you take from withers by 10% and increases your arrow damage by 5%.'] }),
    armor('ROTTEN_CHESTPLATE', { health: 100, defense: 30, strength: 20, critical_damage: 20 }, { abilities: [{ name: 'x', desc: 'Gain an additional 20% knockback resistance to arrows.' }] }),
  ].map(c => [c.id, c]));
  applyLabels(cards, [], {});
  const role = id => cards.get(id).labels.role;
  assert.deepEqual(role('TERROR_CHESTPLATE'), ['archer']);
  assert.deepEqual(role('SPEED_WITHER_CHESTPLATE'), ['archer']);
  assert.deepEqual(role('CRIMSON_CHESTPLATE'), ['melee']);
  assert.ok(!role('ROTTEN_CHESTPLATE').includes('archer'));
});

test('броня Kuudra под игрока: свои части важнее класса, без них — по классу', () => {
  assert.equal(kuudraFamilyFor(ctxOf(['HOT_TERROR_CHESTPLATE'], 'berserk'), FAMILIES), 'TERROR');
  assert.equal(kuudraFamilyFor(ctxOf([], 'archer'), FAMILIES), 'TERROR');
  assert.equal(kuudraFamilyFor(ctxOf([], 'mage'), FAMILIES), 'AURORA');
  assert.equal(kuudraFamilyFor(ctxOf([], 'tank'), FAMILIES), 'FERVOR');
  assert.equal(kuudraFamilyFor(ctxOf([], 'berserk'), FAMILIES), 'CRIMSON');
  assert.deepEqual(KUUDRA_SETS.find(s => s.base === 'CRIMSON').for, ['berserk']);
  assert.deepEqual(KUUDRA_SETS.find(s => s.base === 'TERROR').for, ['archer']);
});

test('Wither для лучника — Necron (вики: 3/4 Necron и Maxor\'s Boots), не Maxor', () => {
  assert.equal(bestFamilyFor('archer'), 'POWER_WITHER');
  assert.equal(bestFamilyFor('berserk'), 'POWER_WITHER');
  assert.equal(bestFamilyFor('mage'), 'WISE_WITHER');
  assert.equal(bestFamilyFor('tank'), 'TANK_WITHER');
});
