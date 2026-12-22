import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planItemUpgrades } from '../src/analysis/item-upgrades.js';
import { toolCrop, toolEnchant, fullMax } from '../src/catalog/tool-enchants.js';
import FACTS from '../src/catalog/data/tool-enchant-facts.json' with { type: 'json' };

// NEU числит Turbo-Melon/Cocoa/Pumpkin только за «FARMING_TOOL», а лор новых инструментов — «FARMING TOOL»: совет не должен от этого зависеть
const constants = { enchants: { enchants: { 'FARMING TOOL': ['harvesting', 'turbo_wheat', 'ultimate_sunset'] }, enchant_pools: [], enchants_xp_cost: { harvesting: [1, 2, 3, 4, 5] } } };
const PRICES = { ENCHANTMENT_HARVESTING_5: 5e5, ENCHANTMENT_TURBO_MELON_5: 2e6, ENCHANTMENT_TURBO_WHEAT_5: 3e6, TURBO_GOURD: 8e7, SIL_EX: 1e6 };
const ctx = { constants, getItem: () => null, priceOf: id => PRICES[id] || 0, petPriceOf: () => 0 };
const plan = (id, type, enchants = {}, lore = []) => planItemUpgrades({ id, lore: [...lore, `§5§l${type}`], enchants }, ctx);
const ench = p => [...p.todo, ...p.done].filter(s => s.group === 'enchant');
const byKey = (p, k) => ench(p).find(s => s.key === `ench:${k}`);

test('Инструмент культуры: Turbo своей культуры, а не любой', () => {
  const p = plan('MELON_DICER_3', 'EPIC FARMING TOOL');
  assert.ok(byKey(p, 'turbo_melon'), 'Melon Dicer — Turbo-Melon');
  assert.equal(byKey(p, 'turbo_melon').title, 'Turbo-Melon V');
  assert.ok(!byKey(p, 'turbo_wheat'));
  const w = plan('THEORETICAL_HOE_WHEAT_2', 'RARE FARMING TOOL');
  assert.ok(byKey(w, 'turbo_wheat'));
});

test('Чужая Turbo на инструменте — совет заменить', () => {
  const p = plan('COCO_CHOPPER_3', 'EPIC FARMING TOOL', { turbo_wheat: 5 });
  const s = byKey(p, 'turbo_coco');
  assert.ok(s && !s.done);
  assert.match(s.current, /не та культура/);
});

test('Полный набор Farming Tool: Harvesting VI, Dedication IV, Cultivating X, Turbo VI–VII за Turbo Gourd', () => {
  const p = plan('THEORETICAL_HOE_WHEAT_3', 'EPIC FARMING TOOL', { harvesting: 5 });
  assert.equal(byKey(p, 'harvesting').title, 'Harvesting VI');
  assert.equal(byKey(p, 'harvesting').cost, null, 'VI не собрать из двух V — без цены книги VI шаг без цены');
  assert.equal(byKey(p, 'dedication').title, 'Dedication IV');
  assert.equal(byKey(p, 'cultivating').title, 'Cultivating X');
  assert.ok(byKey(p, 'replenish'), 'Wheat пересаживается — Replenish');
  const gourd = byKey(p, 'turbo_wheat:6');
  assert.equal(gourd.parts[0].id, 'TURBO_GOURD');
  assert.match(gourd.locked, /Turbo-Wheat V/);
  assert.ok(!ench(p).some(s => /sunset/.test(s.key)), 'Sunset — чара брони');
  assert.ok(!byKey(plan('MELON_DICER_3', 'EPIC FARMING TOOL'), 'replenish'), 'Melon не пересаживают');
  // вики Basket of Seeds: Sunflower, Moonflower и Wild Rose сажаются на Farmland из своего предмета — Replenish нужен
  assert.ok(byKey(plan('THEORETICAL_HOE_SUNFLOWER_3', 'EPIC FARMING TOOL'), 'replenish'), 'Sunflower пересаживается');
  assert.ok(byKey(plan('THEORETICAL_HOE_WILD_ROSE_3', 'EPIC FARMING TOOL'), 'replenish'), 'Wild Rose пересаживается');
});

// 22.12.2026: на настоящем Eclipse Sickle Mk. III игрока стоят обе (Turbo-Moonflower V и Turbo-Sunflower IV) — справочник, notExclusive
test('Eclipse Sickle: Turbo-Sunflower и Turbo-Moonflower ставятся вместе — советуются обе', () => {
  const p = plan('THEORETICAL_HOE_SUNFLOWER_3', 'EPIC FARMING TOOL');
  assert.ok(byKey(p, 'turbo_sunflower') && byKey(p, 'turbo_moonflower'));
  assert.doesNotMatch(byKey(p, 'turbo_sunflower').note || '', /ставится только одна/);
});

test('Кирка, топор, удочка: свои наборы и Endcap', () => {
  const d = plan('DIVAN_DRILL', 'MYTHIC DRILL', { efficiency: 5 }, ['Mining Fortune: +50']);
  assert.equal(byKey(d, 'efficiency:10').parts[0].count, 5, 'Efficiency VI–X — 5 Silex');
  assert.equal(byKey(d, 'fortune').title, 'Fortune IV');
  assert.equal(byKey(d, 'pristine').title, 'Prismatic V');
  const a = plan('TREECAPITATOR_AXE', 'EPIC AXE');
  assert.ok(byKey(a, 'absorb') && byKey(a, 'ultimate_first_impression'));
  assert.ok(!byKey(a, 'efficiency:10'), 'Silex — только кирки и дрели');
  const r = plan('ROD_OF_THE_SEA', 'LEGENDARY FISHING ROD', {}, ['Fishing Speed: +50']);
  assert.ok(byKey(r, 'ultimate_flash') && byKey(r, 'piscary:7'));
});

test('Справочник: у каждого инструмента культуры есть Turbo, у каждой чары — ссылка на вики', () => {
  for (const c of FACTS.cropTools) for (const t of c.turbo) assert.ok(toolEnchant(t), t);
  for (const [k, e] of Object.entries(FACTS.enchants)) {
    assert.match(e.wiki, /^https:\/\/hypixelskyblock\.minecraft\.wiki\//, k);
    assert.ok(fullMax(e) >= e.max, k);
  }
  for (const set of Object.values(FACTS.sets)) for (const k of [...set.core, ...(set.extra || []).map(x => x.key), set.ult].filter(Boolean)) assert.ok(toolEnchant(k), k); // факт — в справочнике инструментов или оружия (Impaling на удочке)
  assert.equal(toolCrop('FUNGI_CUTTER').crop, 'mushroom');
  assert.equal(toolCrop('THEORETICAL_HOE_WARTS_3').crop, 'nether_wart');
  assert.equal(toolCrop('ROOKIE_HOE'), null);
});

test('Взаимоисключающие: Silk Touch вместо Fortune, чужой Ultimate, Angler VI не добыть', () => {
  const c2 = { ...ctx, constants: { enchants: { ...constants.enchants, enchant_pools: [['silk_touch', 'fortune'], ['ultimate_flash', 'ultimate_fatal_tempo', 'ultimate_flowstate']] } } };
  const d = planItemUpgrades({ id: 'DIVAN_DRILL', lore: ['§d§lMYTHIC DRILL'], enchants: { silk_touch: 1 } }, c2);
  assert.match(byKey(d, 'fortune').current, /Silk Touch: замени/);
  const r = planItemUpgrades({ id: 'ROD_OF_THE_SEA', lore: ['§6§lLEGENDARY FISHING ROD'], enchants: { ultimate_fatal_tempo: 3, angler: 6 } }, c2);
  assert.match(byKey(r, 'ultimate_flash').current, /Fatal Tempo: замени/);
  assert.equal(byKey(r, 'angler').title, 'Angler V');
  assert.ok(byKey(r, 'angler').done);
});

test('Удочка: урон по Sea Creatures — Spiked Hook и Impaling, Magic Find — новая Looting; старая Looting — замени (вики Impaling, Looting)', () => {
  const p = plan('ROD_OF_THE_SEA', 'LEGENDARY FISHING ROD', { looting: 4 });
  assert.ok(byKey(p, 'spiked_hook'));
  assert.ok(byKey(p, 'impaling'));
  const loot = byKey(p, 'looting_new');
  assert.match(loot.current, /Looting \(Legacy\): замени/);
});
