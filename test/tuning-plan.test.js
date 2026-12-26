// Раскладки Tuning Points под оружие: урон и EHP считает kit.js fight(), здесь — что выбирается и почему.
// Набор — по цифрам живого профиля Archer с Terminator (25.12.2026), перк Ender Dragon +10%.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tuningPlan, tuningPlanLine } from '../src/calc/tuning-plan.js';
import { buildKit } from '../src/calc/kit.js';
import { TUNING_PER_POINT } from '../src/catalog/tuning.js';

function kit({ hyp = false, extra = [], base = {} } = {}) {
  const w = { ...{ strength: 1536.18, crit_damage: 1605.86, crit_chance: 370.07, attack_speed: 41.78, health: 7790, defense: 2967.2, intelligence: 900 }, ...base };
  const pet = { pet: { type: 'ENDER_DRAGON', active: true }, uid: 'p', label: 'Ender Dragon', stats: {}, fx: [{ name: 'Superior', boost: 10 }] };
  const weapons = [
    { id: 'TERMINATOR', name: 'Terminator', type: 'BOW', kind: 'bow', bow: { short: true, cooldown: 0.5, critDiv: 4, ender: true }, damage: 1390.6, stats: { strength: 429.45, crit_damage: 1042.95, crit_chance: 115.5, attack_speed: 61.6 }, enchants: { overload: 5 }, vs: {} },
    { id: 'GIANTS_SWORD', name: "Giant's Sword", type: 'SWORD', kind: 'melee', damage: 500, stats: { strength: 948.9, crit_damage: 286.3 }, enchants: {}, vs: {} },
    { id: 'ATOMSPLIT_KATANA', name: 'Atomsplit Katana', type: 'SWORD', kind: 'melee', damage: 400, stats: { strength: 5000, crit_damage: 3000 }, enchants: {}, vs: { ender: 3 } },
    ...extra,
    ...(hyp ? [{ id: 'HYPERION', name: 'Hyperion', type: 'SWORD', kind: 'melee', damage: 260, stats: { strength: 150, intelligence: 350 }, enchants: {}, vs: {} }] : []),
  ];
  return {
    base: Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v / 1.1])), combatLevel: 48,
    armors: [{ key: 'w5', slot: 5, label: 'Wardrobe 5', set: 'Necron', equipped: true, items: [], stats: {}, vs: {} }],
    equips: [{ key: 'none', slot: null, label: 'без снаряжения', items: [], stats: {} }],
    pets: [pet, { pet: null, uid: null, label: 'без питомца', stats: {}, fx: [] }],
    weapons, saved: [], blocked: [],
  };
}
const member = (cls, tuning = { slot_0: {}, highest_unlocked_slot: 1 }) => ({
  magicalPower: 1060, dungeons: { selectedClass: cls }, tuning,
  inv: { talismans: Array.from({ length: 14 }, (_, i) => ({ id: 'ACC' + i, enrichment: 'strength' })) },
});
const near = (a, b, eps = 0.002) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('Tuning: очки за Accessory Power и Enrichment, числа за очко из справочника', () => {
  const p = tuningPlan(member('archer'), kit());
  assert.equal(p.points, 120);
  assert.equal(p.fromAp, 106);
  assert.equal(p.fromEnrich, 14);
  assert.equal(TUNING_PER_POINT.attack_speed, 0.3);
});

test('Tuning: Archer — лук, Strength меньше Crit Damage → все очки в Strength; CC и Attack Speed на пределе', () => {
  const p = tuningPlan(member('archer'), kit());
  const bow = p.weapons.find(w => w.kind === 'bow');
  assert.equal(p.weapon, 'bow');
  assert.ok(bow.recommended);
  assert.deepEqual(bow.layouts.dmg.rows.map(r => [r.key, r.points]), [['strength', 120]]);
  near(bow.layouts.dmg.rows[0].gives, 132); // перк Ender Dragon +10% и к Tuning
  near(bow.layouts.dmg.dmgPct, 0.0626);
  assert.deepEqual(bow.layouts.hp.rows.map(r => [r.key, r.points]), [['health', 120]]);
  near(bow.layouts.hp.ehpPct, 0.0847);
  near(bow.layouts.bal.dmgPct, 0.0313);
  near(bow.layouts.bal.ehpPct, 0.0424);
  assert.equal(bow.caps.length, 2);
  assert.match(bow.caps[0], /делит его на 4/);
  assert.match(tuningPlanLine(p), /120 в Strength: урон Terminator примерно \+6,3%/);
});

test('Tuning: Slayer-оружие (Katana) в раскладки не идёт, меч — по классу Berserk', () => {
  const p = tuningPlan(member('berserk'), kit());
  assert.ok(!p.weapons.some(w => w.id === 'ATOMSPLIT_KATANA'));
  // Sting нет в лестницах, но игра сама зовёт его SLAYER SWORD
  const lore = t => ['§7Damage: §c+900', `§6§lLEGENDARY ${t}`], own = t => buildKit({ inv: { inventory: [{ id: 'TEST_STING', name: 'Sting', lore: lore(t), enchants: {} }] } }).weapons[0];
  assert.deepEqual([own('SLAYER SWORD').slayer, own('SWORD').slayer, own('SLAYER SWORD').kind], [true, undefined, 'melee']);
  const sting = { ...own('SLAYER SWORD'), damage: 9000, vs: {} };
  assert.equal(tuningPlan(member('berserk'), kit({ extra: [sting] })).weapons.find(w => w.kind === 'melee').id, 'GIANTS_SWORD');
  const sword = p.weapons.find(w => w.kind === 'melee');
  assert.equal(sword.id, 'GIANTS_SWORD');
  assert.equal(p.weapon, 'melee');
  // Strength у меча больше, чем Crit Damage → докладывать Crit Damage, Crit Chance мечу уже не нужен
  const rows = Object.fromEntries(sword.layouts.dmg.rows.map(r => [r.key, r.points]));
  assert.ok(rows.critical_damage > 0 && !rows.strength && !rows.critical_chance);
});

test('Tuning: маг — Intelligence; Tank — живучесть первой', () => {
  const mage = tuningPlan(member('mage'), kit({ hyp: true }));
  assert.equal(mage.weapon, 'mage');
  assert.deepEqual(mage.weapons.find(w => w.kind === 'mage').layouts.dmg.rows.map(r => r.key), ['intelligence']);
  const tank = tuningPlan(member('tank'), kit());
  assert.equal(tank.layout, 'hp');
});

test('Tuning: очки уже вложены в Crit Chance и Crit Damage — совет переложить в Strength', () => {
  const p = tuningPlan(member('archer', { slot_0: { critical_chance: 60, critical_damage: 60 } }), kit());
  assert.equal(p.spent, 120);
  assert.ok(p.shift);
  near(p.shift.dmgPct, 0.038, 0.003);
  assert.deepEqual(p.shift.rows.find(r => r.key === 'strength'), { key: 'strength', name: 'Strength', now: 0, better: 120 });
  // Уже хорошо разложено — совета нет
  assert.equal(tuningPlan(member('archer', { slot_0: { strength: 120 } }), kit()).shift, null);
});

test('Tuning: гость или без очков — плана нет', () => {
  assert.equal(tuningPlan({ ...member('archer'), guest: true }, kit()), null);
  assert.equal(tuningPlan({ magicalPower: 5, tuning: {} }, kit()), null);
});

test('Tuning: Valkyrie — меч Berserk, а не оружие мага', () => {
  const valk = { id: 'VALKYRIE', name: 'Valkyrie', type: 'SWORD', kind: 'melee', damage: 600, stats: { strength: 2500, crit_damage: 600 }, enchants: {}, vs: {} };
  const p = tuningPlan(member('berserk'), kit({ extra: [valk] }));
  assert.ok(!p.weapons.some(w => w.kind === 'mage'));
  assert.equal(p.weapons.find(w => w.kind === 'melee').id, 'VALKYRIE');
});

test('Tuning: Attack Speed меча 55 — до следующей ступени (82) больше 60 очков, но это не «предел»', () => {
  const p = tuningPlan(member('berserk'), kit({ base: { attack_speed: 55, crit_chance: 370 } }));
  const sword = p.weapons.find(w => w.kind === 'melee');
  assert.ok(!sword.caps.some(c => c.includes('Attack Speed')), sword.caps.join(' | '));
  assert.ok((Object.fromEntries(sword.layouts.dmg.rows.map(r => [r.key, r.points])).attack_speed || 0) >= 80);
});

test('Tuning: Hyperion — Wither Impact с Intelligence Scaling 0.3 из справочника', () => {
  const p = tuningPlan(member('mage'), kit({ hyp: true }));
  const l = p.weapons.find(w => w.kind === 'mage').layouts.dmg;
  // 240 Intelligence × 1,1 = 264; урон × (1 + Int/100 × 0,3)
  const int0 = (900 / 1.1 + 350) * 1.1;
  const expect = (1 + (int0 + 264) / 100 * 0.3) / (1 + int0 / 100 * 0.3) - 1;
  near(l.dmgPct, expect, 0.002);
});
