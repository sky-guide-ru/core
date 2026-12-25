import { test } from 'node:test';
import assert from 'node:assert/strict';
import { riftLoadout, riftItemStats, riftSlotOptions, riftSellable } from '../src/rift/gear.js';
import { riftGearView, vampireFightView, motesView, riftTimeView, howText } from '../src/guides/rift-view.js';

const R = { origin: 'RIFT' };
const it = (id, name, kind, slot, stats, more = {}) => ({ id, name, kind, slot, stats, flags: R, sources: [], ...more });
const CAT = {
  items: {
    ANTI_BITE_SCARF: it('ANTI_BITE_SCARF', 'Anti-Bite Scarf', 'armor', 'helmet', { rift_time: 100, hearts: 1, rift_intelligence: 20 }, { requires: [{ text: 'Vampire Slayer 1' }] }),
    DETRANSFIGURED_MASK: it('DETRANSFIGURED_MASK', 'Used Detransfigured Face', 'armor', 'helmet', { rift_time: 80 }),
    FEMURGROWTH_LEGGINGS: it('FEMURGROWTH_LEGGINGS', 'Femurgrowth Leggings', 'armor', 'legs', { rift_time: 65, rift_mana_regen: 5 }),
    LEGGINGS_OF_THE_COVEN: it('LEGGINGS_OF_THE_COVEN', 'Leggings of the Coven', 'armor', 'legs', { rift_time: 80, rift_health: 1 }, { requires: [{ text: 'Vampire Slayer 3' }] }),
    LIVELY: it('LIVELY', 'Lively Sepulture Chestplate', 'armor', 'chest', { rift_time: 65, hearts: 1 }, { requires: [{ text: 'Vampire Slayer 5' }] }),
    W_LOGO: it('W_LOGO', 'W Logo', 'armor', 'chest', { rift_time: 85, rift_health: 1 }, { sources: ['c_logo'] }),
    RIFT_NECKLACE_INSIDE: it('RIFT_NECKLACE_INSIDE', 'Rift Necklace', 'equipment', 'necklace', { rift_time: 380, hearts: 1 }, { itemSpecific: { scaling: { tiers: [{ stats: { RIFT_TIME: 60 } }, { stats: { RIFT_TIME: 110 } }, { stats: { RIFT_TIME: 155, rift_damage: 1 } }] } } }),
    ENIGMA_CLOAK: it('ENIGMA_CLOAK', 'Enigma Cloak', 'equipment', 'cloak', {}),
    SILVER_LACED_KARAMBIT: it('SILVER_LACED_KARAMBIT', 'Silver-Laced Karambit', 'weapon', 'weapon', { rift_damage: 5 }, { itemSpecific: { bonus_rift_damage_vs_vampire: 3 }, requires: [{ text: 'Vampire Slayer 1' }] }),
    SILVERTWIST_KARAMBIT: it('SILVERTWIST_KARAMBIT', 'Silver-Twist Karambit', 'weapon', 'weapon', { rift_damage: 6 }, { itemSpecific: { bonus_rift_damage_vs_vampire: 5 }, requires: [{ text: 'Vampire Slayer 4' }] }),
    STEAK_STAKE: it('STEAK_STAKE', 'Steak Stake', 'weapon', 'weapon', {}, { motesSell: 15, sources: ['c_stake'] }),
    SHARP_STEAK_STAKE: it('SHARP_STEAK_STAKE', 'Sharp Steak Stake', 'weapon', 'weapon', {}),
    HEALING_MELON: it('HEALING_MELON', 'Healing Melon', 'material', null, {}, { itemSpecific: { heal: 7 }, motesSell: 5 }),
    JUICY_HEALING_MELON: it('JUICY_HEALING_MELON', 'Juicy Healing Melon', 'material', null, {}, { itemSpecific: { heal: 9 } }),
    LUSCIOUS_HEALING_MELON: it('LUSCIOUS_HEALING_MELON', 'Luscious Healing Melon', 'material', null, {}, { itemSpecific: { heal: 12 } }),
    HOLY_ICE: it('HOLY_ICE', 'Holy Ice', 'material', null, {}),
    CRUX_TALISMAN_1: it('CRUX_TALISMAN_1', 'Crux Talisman', 'accessory', 'accessory', { rift_time: 10 }, { labels: { upgradesTo: ['item:CRUX_TALISMAN_2'] } }),
    CRUX_TALISMAN_2: it('CRUX_TALISMAN_2', 'Crux Ring', 'accessory', 'accessory', { rift_time: 20, rift_intelligence: 2 }, { labels: { upgradesTo: [] } }),
    COVEN_SEAL: it('COVEN_SEAL', 'Coven Seal', 'material', null, {}, { motesSell: 10 }),
    VAMPIRIC_MELON: it('VAMPIRIC_MELON', 'Vampiric Melon', 'material', null, {}, { motesSell: 120 }),
    ENCHANTED_VAMPIRIC_MELON: it('ENCHANTED_VAMPIRIC_MELON', 'Enchanted Vampiric Melon', 'material', null, {}, { motesSell: 21000 }),
    BUBBA_BLISTER: it('BUBBA_BLISTER', 'Bubba Blister', 'power_stone', null, {}, { motesSell: 10000, flags: { origin: 'RIFT', riftTransfer: true } }),
    TEST_VAMPIRE_CHESTPLATE: it('TEST_VAMPIRE_CHESTPLATE', 'Test', 'armor', 'chest', { rift_time: 999 }),
  },
  sources: {
    c_logo: { kind: 'craft', output: 'W_LOGO', inputs: [{ id: 'LIVELY', count: 1 }] },
    c_stake: { kind: 'craft', output: 'STEAK_STAKE', inputs: [{ id: 'COVEN_SEAL', count: 18 }], req: 'Requires: Vampire Slayer 2' },
  },
};
const I = (id, count = 1) => ({ id, count });
const sp = v => String(v).replace(/\s/g, ' '); // числа приходят с неразрывными пробелами
const member = () => ({
  uuid: 'u', skills: { combat: { level: 30 } },
  slayers: { vampire: { level: 3, kills: { 1: 4, 2: 2, 3: 1 } } },
  rift: { motes: 12000, trophies: ['a', 'b', 'c'], foundSouls: Array.from({ length: 10 }, (_, i) => `s${i}`), eyes: ['wizard_tower', 'castle'], cats: ['first'], montezuma: { tier: 'RARE' }, quests: { grubberStacks: 2 } },
  inv: { rift: {
    armor: [I('ANTI_BITE_SCARF'), null, I('FEMURGROWTH_LEGGINGS'), null], equipment: [I('RIFT_NECKLACE_INSIDE'), I('ENIGMA_CLOAK')],
    inventory: [I('SILVER_LACED_KARAMBIT'), I('HEALING_MELON'), I('CRUX_TALISMAN_1'), I('CRUX_TALISMAN_2'), I('COVEN_SEAL', 40)],
    enderChest: [I('LEGGINGS_OF_THE_COVEN'), I('VAMPIRIC_MELON', 10)],
  } },
});

test('Rift: статы вещей — ожерелье растёт от таймчармов, плащ от душ, Hearts из rift_health', () => {
  assert.equal(riftItemStats(CAT.items.RIFT_NECKLACE_INSIDE, { charms: 3 }).time, 155);
  assert.equal(riftItemStats(CAT.items.RIFT_NECKLACE_INSIDE, { charms: 0 }).time, 0);
  assert.equal(riftItemStats(CAT.items.ENIGMA_CLOAK, { souls: 10 }).time, 200);
  assert.equal(riftItemStats(CAT.items.W_LOGO).hearts, 1);
});

test('Rift: снаряжение и Rift Time игрока собираются из инвентаря Rift', () => {
  const L = riftLoadout(member(), CAT);
  assert.equal(L.api, true);
  assert.equal(L.worn.helmet.id, 'ANTI_BITE_SCARF');
  assert.equal(L.accessories.length, 1);              // из линейки Crux считается старший
  assert.equal(L.accessories[0].id, 'CRUX_TALISMAN_2');
  assert.equal(L.stats.hearts, 11);                   // 10 + Anti-Bite Scarf
  assert.equal(L.stats.vsVampire, 5 + 3 + 1);         // Karambit и +1 от ожерелья на трёх таймчармах
  // 480 база + 80 глаза + 95 слеер 3 + 24 бургеры + 25 Montezuma + броня 165 + ожерелье 155 + плащ 200 + аксессуар 20
  assert.equal(L.time.total, 480 + 80 + 95 + 24 + 25 + 165 + 155 + 200 + 20);
  assert.equal(riftLoadout({ rift: {} }, CAT).api, false);
});

test('Rift: «Что надеть» — лежащая в Ender Chest вещь лучше надетой, недоступное по уровню не советуется', () => {
  const ctx = { catalog: CAT, m: member() };
  const L = riftLoadout(ctx.m, CAT);
  const v = riftGearView(ctx, L, { focus: 'boss' });
  const legs = v.items.find(t => t.key === 'legs');
  assert.equal(legs.chip.text, 'есть лучше');
  assert.match(legs.hint, /Leggings of the Coven уже лежит/);
  const chest = v.items.find(t => t.key === 'chest');
  assert.doesNotMatch(chest.hint, /^Следующее/);       // W Logo крафтится из вещи за Vampire Slayer 5
  assert.ok(!chest.path.some(p => /^TEST_/.test(p.id)));
  assert.match(v.items.find(t => t.key === 'finisher').hint, /Steak Stake/);
  assert.equal(v.head.find(h => h.label === 'Hearts').value, '11');
  assert.equal(riftSlotOptions(CAT, 'chest', { focus: 'boss' })[0].id, 'W_LOGO');
  assert.match(howText(CAT, 'STEAK_STAKE'), /18 Coven Seal/);
});

test('Rift: бой с Riftstalker считается по Rift Damage и Hearts игрока', () => {
  const ctx = { catalog: CAT, m: member() };
  const L = riftLoadout(ctx.m, CAT);
  const v = vampireFightView(ctx, L, { hp: [625, 1100, 1800, 2400, 3000], kills: { 1: 4, 2: 2, 3: 1 }, top: 3, combat: 30 });
  assert.equal(v.items[0].facts[0][1], '70');           // 625 / 9
  assert.equal(v.items[3].state, 'next');
  assert.equal(v.items[4].state, 'off');
  assert.match(v.items[1].facts[1][1], /11 — на 11 с/);
  // T4 открывает и Combat 15 (справочник, slayer_boss:vampire:4)
  const low = vampireFightView(ctx, L, { hp: [625, 1100, 1800, 2400, 3000], kills: { 1: 4, 2: 2, 3: 1 }, top: 3, combat: 12 });
  assert.equal(low.items[3].state, 'off');
  assert.match(JSON.stringify(low.items[3]), /Combat 15/);
});

test('Rift: деньги Vampire Slayer в Motes — мобы, босс, дроп по цене Motes Grubber с бургерами', () => {
  const ctx = { catalog: CAT, m: member(), price: () => 0 };
  const rows = [{ id: 'COVEN_SEAL', chance: 1, top: 3, extra: ['Drop Count: x16-32'] }, { id: 'BUBBA_BLISTER', chance: 0.075, top: 3, count: 1 }];
  const v = motesView(ctx, { rows, tier: 3, questCost: 5000, burgers: 2, mine: true, motes: 12000 });
  // мобы: 17 × (200 + 132) ≈ 5 644 (Combat XP моба ~37); босс 1 000; печати 24 × 11 = 264; Bubba 0,075 × 11 000 = 825
  assert.equal(sp(v.head[0].value), '~7 733 Motes');
  assert.equal(sp(v.head[2].value), '2 733 Motes');
  assert.match(v.head.find(h => h.label === 'Твои Motes').value, /на 2 квеста T3/);
  const s = riftSellable(member(), CAT);
  assert.equal(s.total, 40 * 11 + 10 * 132 + 6);        // печати, дыни и Healing Melon с бонусом +10%
});

test('Rift: Rift Time по источникам — своё и максимум', () => {
  const ctx = { catalog: CAT, m: member() };
  const v = riftTimeView(ctx, riftLoadout(ctx.m, CAT));
  assert.equal(sp(v.items.find(t => t.key === 'cloak').value), '+200 из 1 040');
  assert.equal(v.items.find(t => t.key === 'vamp').value, '+95 из 235');
  assert.equal(v.head[0].value, '20:44');
});
