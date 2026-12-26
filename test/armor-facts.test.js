// Справочник брони и ролей (catalog/armor.js, catalog/gear.js): таблицы согласованы между собой и с тем, что читают advisor и гайды.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WITHER_FAMILIES, WITHER_SETS, KUUDRA_TIERS, KUUDRA_PRESTIGE, KUUDRA_FAMILIES, CLASS_GEAR_FACTS, ROLE_ARMOR, SET_STATS, kuudraFamilyForClass, kuudraFamilyName } from '../src/catalog/armor.js';
import { gearEnchant, gearEnchantSet } from '../src/catalog/tool-enchants.js';
import { GEAR_LADDERS, EQUIPMENT_LADDERS } from '../src/catalog/gear.js';
import { bestFamilyFor } from '../src/advisor/lib/loadouts.js';
import { CLASS_GEAR } from '../src/guides/combat/data.js';
import EFFECTS from '../src/wiki/data/enchant-effects.json' with { type: 'json' };

const CLASSES = ['archer', 'berserk', 'mage', 'tank', 'healer'];

test('Wither: главный сет класса входит в «подходит классу», у каждого класса он один', () => {
  for (const s of WITHER_SETS) for (const c of s.for) assert.ok(WITHER_FAMILIES[s.base].for.includes(c), `${s.base}: ${c}`);
  for (const c of CLASSES) assert.equal(WITHER_SETS.filter(s => s.for.includes(c)).length, 1, c);
  assert.equal(bestFamilyFor('archer'), 'POWER_WITHER');
  assert.equal(bestFamilyFor(null), 'POWER_WITHER');
  assert.ok(!WITHER_SETS.some(s => s.base === 'WITHER'), 'обычная Wither — не сет класса');
});

test('Kuudra: пять тиров по возрастанию, престиж между соседними, сеты и классы', () => {
  assert.deepEqual(KUUDRA_TIERS.map(t => t.key), ['basic', 'hot', 'burning', 'fiery', 'infernal']);
  assert.deepEqual(KUUDRA_TIERS.map(t => t.prefix), ['', 'HOT_', 'BURNING_', 'FIERY_', 'INFERNAL_']);
  for (let i = 1; i < KUUDRA_TIERS.length; i++) { assert.ok(KUUDRA_TIERS[i].combat > KUUDRA_TIERS[i - 1].combat); assert.ok(KUUDRA_TIERS[i].rep > KUUDRA_TIERS[i - 1].rep); }
  assert.equal(KUUDRA_PRESTIGE.length, KUUDRA_TIERS.length - 1);
  for (let i = 1; i < KUUDRA_PRESTIGE.length; i++) for (const k of ['essence', 'teeth', 'coins']) assert.ok(KUUDRA_PRESTIGE[i][k] > KUUDRA_PRESTIGE[i - 1][k], k);
  assert.deepEqual(KUUDRA_FAMILIES.map(f => f.base).sort(), ['AURORA', 'CRIMSON', 'FERVOR', 'HOLLOW', 'TERROR']);
  assert.equal(kuudraFamilyForClass('archer'), 'TERROR');
  assert.equal(kuudraFamilyForClass('healer'), 'AURORA');
  assert.equal(kuudraFamilyForClass('unknown'), null);
  assert.equal(kuudraFamilyName('TERROR'), 'Terror');
  assert.equal(kuudraFamilyName('X_Y'), 'X_Y');
});

test('лестница брони Kuudra в gear-ladders: те же пять семейств и префиксы тиров, что в armor-facts', () => {
  const l = GEAR_LADDERS.ladders.find(x => x.kind === 'kuudra-armor');
  assert.deepEqual([...l.families].sort(), KUUDRA_FAMILIES.map(f => f.base).sort());
  assert.deepEqual(l.tiers.map(t => t.prefix), KUUDRA_TIERS.map(t => t.prefix));
});

test('классы Dungeons: оружие и цепочка брони у всех пяти, предметы не повторяются', () => {
  assert.deepEqual(Object.keys(CLASS_GEAR_FACTS).sort(), [...CLASSES].sort());
  for (const [k, c] of Object.entries(CLASS_GEAR_FACTS)) {
    assert.ok(c.weapons.length >= 5, k);
    assert.equal(new Set(c.weapons).size, c.weapons.length, k);
    for (const [id, name, from] of c.armor) assert.ok(/_CHESTPLATE$/.test(id) && name && from, `${k}: ${id}`);
    assert.ok(CLASS_GEAR[k].armorHint && CLASS_GEAR[k].note, `${k}: подсказки гайда подмешаны к фактам`);
  }
  // Сет Wither в цепочке класса — главный для него по таблице Wither
  for (const [k, c] of Object.entries(CLASS_GEAR_FACTS)) {
    const w = c.armor.map(a => a[0]).find(id => /_WITHER_CHESTPLATE$/.test(id));
    assert.equal(w, `${bestFamilyFor(k)}_CHESTPLATE`, k);
  }
});

test('живучесть сетов: книги брони со статом за уровень, бонусы сетов и сеты наравне с путём класса — из вики', () => {
  // вики Growth и Protection (Ability): +15…105 Health и +4…30 Defense на вещь; советуют их сайт и вики (gear-enchant-facts sets.armor.core)
  for (const k of ['growth', 'protection']) {
    const e = gearEnchant(k);
    assert.equal(e.perLevel.length, e.max, k);
    assert.ok(e.perLevel.every((v, i) => !i || v > e.perLevel[i - 1]), k);
    assert.ok(gearEnchantSet('armor').core.includes(k), k);
  }
  assert.deepEqual([gearEnchant('growth').stat, gearEnchant('growth').perLevel[4]], ['health', 75]);
  assert.deepEqual([gearEnchant('protection').stat, gearEnchant('protection').perLevel[4]], ['defense', 20]);
  // старый дубль wiki/data/enchant-effects.json (docs/code-map.md, раздел 6): пока не перенесён, числа не должны разойтись
  for (const k of ['growth', 'protection']) assert.deepEqual(gearEnchant(k).perLevel, EFFECTS[k].values, `${k}: справочник и старая таблица вики`);
  // вики Old_Dragon_Armor (Enchantment Buffs) и Superior_Dragon_Armor (Superior Blood)
  assert.deepEqual(SET_STATS.OLD_DRAGON, { bonus: 'Old Blood', enchantPerLevel: { growth: 10, protection: 2 } });
  assert.deepEqual(SET_STATS.SUPERIOR_DRAGON, { bonus: 'Superior Blood', allStats: 0.05 });
  // сет наравне с сетом пути: [нагрудник, имя, откуда, нагрудник сета пути] — вместо сета, который на пути класса есть
  for (const [k, c] of Object.entries(CLASS_GEAR_FACTS)) for (const [id, name, from, of] of c.armorAlt || []) {
    assert.ok(/_CHESTPLATE$/.test(id) && name && from, `${k}: ${id}`);
    assert.ok(c.armor.some(a => a[0] === of), `${k}: ${id} вместо ${of}`);
    assert.ok(!c.armor.some(a => a[0] === id), `${k}: ${id} уже на пути`);
  }
  assert.deepEqual(CLASS_GEAR_FACTS.tank.armorAlt.map(a => a[0]), ['HOLY_DRAGON_CHESTPLATE']);
  assert.deepEqual(CLASS_GEAR_FACTS.healer.armorAlt.map(a => [a[0], a[3]]), [['SUPERIOR_DRAGON_CHESTPLATE', 'STRONG_DRAGON_CHESTPLATE'], ['NECROMANCER_LORD_CHESTPLATE', 'SHADOW_ASSASSIN_CHESTPLATE']]);
});

test('роли открытого мира: нагрудники сетов Kuudra по роли совпадают с классом сета (лучнику — Terror, не Crimson)', () => {
  const kuudra = role => ROLE_ARMOR[role].map(a => a[0]).filter(id => KUUDRA_FAMILIES.some(f => id === `${f.base}_CHESTPLATE`));
  assert.deepEqual(kuudra('archer'), ['TERROR_CHESTPLATE']);
  assert.deepEqual(kuudra('melee'), ['CRIMSON_CHESTPLATE']);
  assert.deepEqual(kuudra('mage'), ['AURORA_CHESTPLATE']);
  assert.deepEqual(kuudra('tank'), ['FERVOR_CHESTPLATE', 'HOLLOW_CHESTPLATE']);
  for (const [role, fam] of [['archer', 'TERROR'], ['mage', 'AURORA'], ['melee', 'CRIMSON']]) {
    const f = KUUDRA_FAMILIES.find(x => x.base === fam);
    assert.ok(ROLE_ARMOR[role].some(a => a[0] === `${fam}_CHESTPLATE`), role);
    assert.equal(f.style, role, `${fam}: style`);
  }
});

test('Equipment: четыре слота у каждого занятия и роли, у ступеней есть id и польза', () => {
  for (const [k, d] of Object.entries(EQUIPMENT_LADDERS)) {
    const variants = d.roles ? Object.values(d.roles).map(r => r.slots || d.slots) : [d.slots];
    for (const slots of variants) for (const s of ['necklace', 'cloak', 'belt', 'gloves']) {
      assert.ok(Array.isArray(slots?.[s]), `${k}.${s}`);
      for (const st of slots[s]) assert.ok(st.id && st.why, `${k}.${s}`);
    }
  }
});
