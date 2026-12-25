import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wikiUpgrades, metricFor, markSteps, mergeSet, BASE } from '../src/wiki/upgrades.js';

// Мини-копия констант NEU — только то, что нужно для проверок
const constants = {
  enchants: {
    enchants: { SWORD: ['sharpness', 'smite', 'critical', 'ultimate_wise'] },
    enchant_pools: [['sharpness', 'smite']],
    enchants_xp_cost: { sharpness: [1, 2, 3, 4, 5, 6, 7], smite: [1, 2, 3, 4, 5, 6, 7], critical: [1, 2, 3, 4, 5, 6, 7], ultimate_wise: [1, 2, 3, 4, 5] },
  },
  reforgestones: {},
  reforges: { Heroic: { reforgeName: 'Heroic', itemTypes: 'SWORD/ROD', reforgeStats: { LEGENDARY: { strength: 40, intelligence: 100 } } } },
  essencecosts: { TEST_SWORD: { type: 'Wither', 1: 100, 2: 200, 3: 300, 4: 500, 5: 750 } },
  gemstonecosts: {},
  misc: {},
};
const PRICES = { HOT_POTATO_BOOK: 80e3, FUMING_POTATO_BOOK: 1.2e6, THE_ART_OF_WAR: 9e6, RECOMBOBULATOR_3000: 8e6, ESSENCE_WITHER: 2000,
  ENCHANTMENT_SHARPNESS_7: 30e6, ENCHANTMENT_CRITICAL_7: 25e6, ENCHANTMENT_SHARPNESS_6: 2e6, ENCHANTMENT_CRITICAL_6: 1e6 };
const ITEMS = {
  TEST_SWORD: { id: 'TEST_SWORD', name: 'Test Sword', rarity: 'LEGENDARY', lore: ['§7Damage: §c+200', '§7Strength: §c+100', '', '§6§lLEGENDARY DUNGEON SWORD'] },
};
const ctx = { constants, getItem: id => ITEMS[id] || null, priceOf: id => PRICES[id] || 0 };
const page = { id: 'TEST_SWORD', name: 'Test Sword', kind: 'weapon', rarity: 'LEGENDARY', stage: 'late', role: ['melee'], stats: [{ key: 'damage', value: 200 }, { key: 'strength', value: 100 }] };

test('метрика: урон ближнего боя по формуле Hypixel, EHP у танка, AP у талисмана', () => {
  const m = metricFor({ kind: 'weapon', role: 'melee' });
  assert.equal(m.key, 'melee');
  assert.equal(m.value({ damage: 95, strength: 100, crit_damage: 100 }), 100 * 2 * 2);
  assert.equal(metricFor({ kind: 'armor', role: 'tank' }).value({ health: 1000, defense: 100 }), 2000);
  assert.equal(metricFor({ kind: 'accessory' }).key, 'mp');
  assert.ok(metricFor({ kind: 'armor', role: 'melee' }).value2, 'броня бойца считает и урон, и EHP');
  for (const s of ['novice', 'early', 'mid', 'late', 'endgame']) assert.ok(BASE[s]?.strength >= 0, s);
});

test('пометки: дешёвая сильная прибавка — выгодно, дорогая слабая — дорого, мелочь — мелочь, свитки — основа', () => {
  const steps = markSteps([
    { key: 'a', cost: 1e6, gain: { score: 10 } },
    { key: 'b', cost: 10e6, gain: { score: 10 } },
    { key: 'c', cost: 5e6, gain: { score: 10 } },
    { key: 'd', cost: 100e6, gain: { score: 5 } },
    { key: 'e', cost: 1e3, gain: { score: 0.1 } },
    { key: 'f', cost: 5e6, gain: null, essential: true },
  ]);
  const m = Object.fromEntries(steps.map(s => [s.key, s.mark]));
  assert.equal(m.a, 'good'); assert.equal(m.d, 'bad'); assert.equal(m.e, 'small'); assert.equal(m.f, 'core');
  assert.equal(steps[0].perPct, 100_000, 'цена за +1%');
});

test('оружие: шаги с точным приростом и ценой, Sharpness — +% урона', () => {
  const u = wikiUpgrades(page, ctx);
  assert.ok(u, 'улучшения есть');
  assert.equal(u.kind, 'weapon');
  assert.equal(u.metric.key, 'melee');
  assert.match(u.basis, /поздней игры/);
  const hpb = u.steps.find(s => s.key === 'hpb');
  assert.ok(hpb?.gain?.pct > 0, 'Hot Potato Book даёт прибавку');
  const sharp = u.ench.find(e => e.id === 'sharpness');
  assert.ok(sharp, 'Sharpness в списке чар');
  for (const s of u.steps) assert.ok(typeof s.text === 'string' && s.title, s.key);
});

test('сет: одинаковые шаги кусков складываются в одну строку ×N', () => {
  const piece = cost => ({ steps: [{ key: 'hpb', title: 'HPB', cost, gain: { pct: 1, pct2: 2, score: 2 } }, { key: 'recomb', title: 'Recomb', cost: 8e6, gain: { pct: 3, pct2: 0, score: 3 } }] });
  const s = mergeSet([piece(1e5), piece(1e5), piece(1e5), piece(1e5)]);
  const hpb = s.find(x => x.key === 'hpb');
  assert.equal(hpb.n, 4); assert.equal(hpb.cost, 4e5); assert.equal(hpb.gain.score, 8);
});

test('миньон: топливо и улучшения с % скорости; питомец: редкость выше и Pet Items', () => {
  const m = wikiUpgrades({ id: 'COBBLESTONE_GENERATOR_1', kind: 'minion' }, ctx);
  assert.equal(m.kind, 'minion');
  assert.ok(m.steps.some(s => s.gain?.pct > 0));
  const p = wikiUpgrades({ id: 'BEE;1', kind: 'pet', rarity: 'UNCOMMON' }, ctx);
  assert.equal(p.kind, 'pet');
  assert.ok(p.steps.some(s => s.key === 'pet:tier'));
});

test('мастер-звёзды в «Улучшить и применить»: игроку с M7 открыты, без F7 — закрыты, без профиля — не закрываются', () => {
  const own = { id: 'TEST_SWORD', rarity: 'LEGENDARY', stars: 5, lore: ITEMS.TEST_SWORD.lore, enchants: {}, upgrades: [] };
  const ms = member => wikiUpgrades(page, ctx, { own, member }).steps.filter(s => s.key.startsWith('mstar:'));
  const m7 = ms({ dungeons: { floors: { 7: 500 }, masterFloors: { 7: 200 } } });
  assert.equal(m7.length, 5, 'пять шагов мастер-звёзд');
  assert.equal(m7.find(s => s.key === 'mstar:1').locked ?? null, null, 'у игрока с M7 первая мастер-звезда открыта');
  const f6 = ms({ dungeons: { floors: { 6: 3 }, masterFloors: {} } });
  assert.ok(f6.length === 5 && f6.every(s => /Master Mode/.test(s.locked || '')), 'без F7 — закрыты');
  const guest = ms(null);
  assert.equal(guest.length, 5);
  assert.equal(guest.find(s => s.key === 'mstar:1').locked ?? null, null, 'без профиля этажей нет — не закрываем');
  assert.equal(ms({ gameMode: 'island', dungeons: { floors: { 7: 1 }, masterFloors: {} } }).length, 0, 'на Stranded данжей нет');
});
