// Выбор Power у Maxwell: расчёт боя своим оружием (calc/power-choice.js), таблица Powers — catalog/powers.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { combatSnapshot, powerBase, hitGain } from '../src/calc/power.js';
import { buildKit } from '../src/calc/kit.js';
import { powerChoice, stonePower, apGain, powerGainText, POWER_MAX_LOSS } from '../src/calc/power-choice.js';
import { POWERS, STONES_PER_POWER, powerOf, powerStats, powerMultiplier, apOfRarity, apMultOf, isAbicase } from '../src/catalog/powers.js';

const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);
const piece = (id, slot, lore) => ({ id: `${id}_${slot}`, name: `${id} ${slot}`, lore: [...lore, `§6§lLEGENDARY ${slot}`] });
const set = (id, lore) => ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => piece(id, s, lore));

// Надета фермерская броня без критов; боевой сет с Crit Chance лежит в Wardrobe, меч тоже даёт Crit Chance
function member() {
  return {
    skills: { combat: { level: 50 } },
    slayers: {},
    pets: [],
    magicalPower: 1000,
    selectedPower: 'silky',
    unlockedPowers: ['silky', 'bloody', 'forceful', 'shaded'],
    dungeons: { selectedClass: 'berserk', floors: { 5: 1 }, catacombs: { level: 20 } },
    inv: {
      armor: set('FARM', ['§7Health: §a+10']),
      equipment: [],
      wardrobeSets: [
        { slot: 1, names: [], equipped: true, worn: true, items: set('FARM', ['§7Health: §a+10']) },
        { slot: 2, names: [], equipped: false, items: set('SHADOW_ASSASSIN', ['§7Health: §a+150', '§7Strength: §c+40', '§7Crit Chance: §c+15%', '§7Crit Damage: §c+30%']) },
      ],
      equipmentSets: [],
      loadouts: [],
      inventory: [{ id: 'LIVID_DAGGER', uuid: 'L', name: 'Livid Dagger', lore: ['§7Damage: §c+210', '§7Strength: §c+60', '§7Crit Chance: §c+100%', '§7Crit Damage: §c+50%', '§6§lLEGENDARY SWORD'], enchants: {} }],
      enderChest: [], backpacks: {},
    },
  };
}

// Готовый набор: base — статы игрока без оружия, уже со статами выбранной Power
const WEAPONS = {
  melee: { id: 'LIVID_DAGGER', name: 'Livid Dagger', type: 'SWORD', kind: 'melee', damage: 210, stats: { strength: 60, crit_chance: 100, crit_damage: 50 }, enchants: {}, vs: {} },
  mage: { id: 'HYPERION', name: 'Hyperion', type: 'SWORD', kind: 'melee', damage: 260, stats: { strength: 150, intelligence: 350 }, enchants: {}, vs: {} },
};
const kitWith = (kind, base) => ({
  base: { health: 3000, defense: 1000, strength: 600, crit_damage: 900, crit_chance: 100, attack_speed: 0, intelligence: 1000, ability_damage: 0, true_defense: 0, ferocity: 0, speed: 100, ...base }, combatLevel: 50,
  armors: [{ key: 'w1', slot: 1, label: 'Wardrobe 1', set: 'Necron', equipped: true, items: [], stats: {}, vs: {} }],
  equips: [{ key: 'none', slot: null, label: 'без снаряжения', items: [], stats: {} }],
  pets: [{ pet: null, uid: null, label: 'без питомца', stats: {}, fx: [] }],
  weapons: [WEAPONS[kind]], saved: [], blocked: [],
});
const player = (cls, o = {}) => ({ magicalPower: 1000, selectedPower: 'silky', unlockedPowers: ['silky'], skills: { combat: { level: 60 } }, dungeons: { selectedClass: cls }, tuning: {}, ...o });
const row = (c, key) => c.rows.find(r => r.key === key);

test('Powers в справочнике: 10 стартовых и 23 из камней, числа камней — как в описании в игре при 250 AP', () => {
  assert.equal(POWERS.length, 33);
  assert.equal(POWERS.filter(p => !p.stone).length, 10);
  assert.equal(new Set(POWERS.map(p => p.key)).size, 33);
  assert.equal(STONES_PER_POWER, 9);
  // Scorched Books: +80.99 Strength, +92.56 Crit Damage, +17.36 Attack Speed, постоянно +7 Ferocity, Combat 35
  const s = powerStats('Scorching', 250);
  near(s.stats.strength, 80.99); near(s.stats.crit_damage, 92.56); near(s.stats.attack_speed, 17.36);
  assert.deepEqual([s.unique, powerOf('scorching').combat, powerOf('scorching').stone], [{ ferocity: 7 }, 35, 'SCORCHED_BOOKS']);
  // Powers, которых не было в старом списке или были с чужими числами
  for (const k of ['labgrown', 'healthy', 'buttery', 'itchy', 'bubba', 'crumbly']) assert.ok(powerOf(k)?.stone, k);
  assert.equal(powerOf('нет такой'), null);
  assert.equal(powerStats('нет такой', 500), null);
  near(powerStats('Commando', 1000).stats.strength / powerStats('Commando', 250).stats.strength, powerMultiplier(1000) / powerMultiplier(250));
});

test('Accessory Power за редкость: Special и Very Special — 0, Hegemony вдвое, Abicase любой модели', () => {
  assert.deepEqual(['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'SPECIAL', 'VERY SPECIAL', 'VERY_SPECIAL', null].map(apOfRarity), [3, 5, 8, 12, 16, 22, 0, 0, 0, 0]);
  assert.deepEqual([apMultOf('HEGEMONY_ARTIFACT'), apMultOf('WOLF_RING')], [2, 1]);
  assert.deepEqual(['ABICASE', 'ABICASE_REZAR', 'ABICASE_SUMSUNG_1', 'ABINGOPHONE', null].map(isAbicase), [true, true, true, false, false]);
});

test('Power выбирается по боевому набору с оружием, а не по надетой фермерской броне', () => {
  const m = member();
  const snap = combatSnapshot(m, {});
  const base = powerBase(snap);
  assert.ok(snap.world.crit_chance < 50, 'в надетом почти нет Crit Chance');
  assert.ok(base.crit_chance >= 100, 'с боевым сетом и мечом Crit Chance уже упирается в 100%');
  assert.ok(base.strength > snap.world.strength, 'Strength оружия и сета учтены');
  const c = powerChoice(m, buildKit(m, {}));
  assert.equal(c.weapon, 'Livid Dagger');
  assert.match(c.kit, /Shadow Assassin/);
  assert.equal(c.goal, 'dmg');
  assert.equal(c.now.key, 'bloody', 'Strength мало, Crit Damage много: из открытых Bloody сильнее Silky и Shaded');
  assert.ok(row(c, 'fortuitous').dmg < 0, 'Crit Chance уже 100% — от него толку нет');
  assert.equal(powerChoice({ ...m, magicalPower: 0 }, buildKit(m, {})), null, 'без Accessory Power сравнивать нечего');
  assert.equal(powerChoice({ ...m, guest: true }, buildKit(m, {})), null);
});

test('Power: удар по формуле — (1 + Strength) × (1 + Crit Damage), у нынешней Power прибавка 0', () => {
  const c = powerChoice(player('berserk'), kitWith('melee'));
  const now = powerStats('silky', 1000), st = powerStats('strong', 1000), w = WEAPONS.melee.stats;
  const hit = (s, cd) => (1 + s / 100) * (1 + cd / 100);
  const S = 600 + w.strength, C = 900 + w.crit_damage;
  const want = hit(S + st.stats.strength + st.unique.strength, C - now.stats.crit_damage + st.stats.crit_damage + st.unique.crit_damage) / hit(S, C) - 1;
  assert.equal(row(c, 'silky').dmg, 0);
  assert.equal(row(c, 'silky').ehp, 0);
  // Silky даёт ещё +5 Attack Speed — на одну ступень удара её не хватает, Strong её не теряет
  near(row(c, 'strong').dmg, want, 0.005);
});

test('Power: Attack Speed помогает только до предела', () => {
  const free = powerChoice(player('berserk'), kitWith('melee')), full = powerChoice(player('berserk'), kitWith('melee', { attack_speed: 100 }));
  assert.ok(row(free, 'scorching').dmg > row(full, 'scorching').dmg + 0.1, 'на пределе Attack Speed Scorching теряет главное');
  assert.ok(row(free, 'itchy').dmg > row(full, 'itchy').dmg + 0.1);
});

test('Power: больше урона ценой живучести не советуем (Bubba с −Defense)', () => {
  const m = player('berserk', { unlockedPowers: ['silky', 'bubba'] });
  const c = powerChoice(m, kitWith('melee'));
  const b = row(c, 'bubba');
  assert.ok(b.dmg > 0.03 && b.ehp < -POWER_MAX_LOSS, `урон ${b.dmg}, живучесть ${b.ehp}`);
  assert.equal(b.fits, false);
  assert.notEqual(c.now?.key, 'bubba');
  assert.ok(c.rows.findIndex(r => !r.fits) > c.rows.findLastIndex(r => r.fits), 'такие — в конце списка');
});

test('Power: Tank и Healer — живучесть, но без большой потери урона; Mage — Intelligence и Ability Damage', () => {
  for (const cls of ['tank', 'healer']) {
    const c = powerChoice(player(cls), kitWith('melee'));
    assert.equal(c.goal, 'ehp');
    assert.ok(row(c, 'healthy').ehp > 0.2 && !row(c, 'healthy').fits, 'Healthy отнимает почти весь урон Silky');
    const top = c.rows[0];
    assert.ok(top.fits && top.ehp > 0.05 && top.dmg >= -POWER_MAX_LOSS);
    assert.match(powerGainText(c, top), /^живучесть примерно \+/);
  }
  const m = player('mage', { unlockedPowers: ['silky', 'sighted'] }), c = powerChoice(m, kitWith('mage'));
  assert.deepEqual([c.kind, c.goal, c.weapon, c.dmgKnown], ['mage', 'dmg', 'Hyperion', true]);
  // Wither Impact: множитель Intelligence 0,3 (armor-facts abilityScaling), Sighted ещё +3 Ability Damage
  const s = powerStats('sighted', 1000), int = 1000 + 350;
  near(row(c, 'sighted').dmg, (1 + (int + s.stats.intelligence) / 100 * 0.3) * 1.03 / (1 + int / 100 * 0.3) - 1);
  assert.equal(c.now.key, 'sighted');
  assert.equal(row(c, 'strong').dmg, 0, 'Strength и Crit Damage способности не помогают');
  assert.match(powerGainText(c, c.now), /^урон способности Hyperion примерно \+/);
});

test('Power из камня: дешёвая вместо чуть более сильной, в пределах денег; без требования Combat — нет', () => {
  const m = player('berserk'), c = powerChoice(m, kitWith('melee'));
  const best = stonePower(c);
  assert.ok(best.stone && !best.unlocked && best.fits && best.dmg >= 0.03);
  // цены за девять камней: сильнейшая стоит 135 млн, почти такая же — 0,1 млн
  const strong = c.rows.filter(r => r.stone && !r.unlocked && r.fits && r.dmg >= best.dmg - 0.03);
  assert.ok(strong.length >= 1);
  const near2 = { ...c, rows: c.rows.map(r => (r.key === 'hurtful' ? { ...r, dmg: 0.5 } : r.key === 'scorching' ? { ...r, dmg: 0.48 } : { ...r, dmg: Math.min(r.dmg, 0.1) })) };
  const cost = r => ({ hurtful: 135e6, scorching: 0.1e6 }[r.key] ?? 5e6);
  assert.equal(stonePower(near2).key, 'hurtful', 'без цен — самая сильная');
  assert.equal(stonePower(near2, cost, 200e6).key, 'scorching', 'на 2% слабее, но в 1350 раз дешевле');
  const far = { ...near2, rows: near2.rows.map(r => (r.key === 'scorching' ? { ...r, dmg: 0.3 } : r)) };
  assert.equal(stonePower(far, cost, 200e6).key, 'hurtful', 'заметно сильнее и по карману');
  assert.equal(stonePower(far, cost, 50e6).key, 'scorching', 'не по карману — лучшая из доступных');
  assert.equal(stonePower(far, () => 80e6, 50e6)?.stone != null, true, 'денег не хватает ни на одну — самая дешёвая');
  assert.equal(stonePower(far, () => Infinity), null, 'камни не достать');
  assert.equal(stonePower(null), null);
  const low = powerChoice(player('berserk', { skills: { combat: { level: 12 } } }), kitWith('melee'));
  assert.ok(low.rows.filter(r => r.stone && !r.unlocked && r.combatOk).every(r => powerOf(r.key).combat <= 12));
  assert.ok(!row(low, 'commando').unlocked, 'Commando — с Combat 15');
  const s = stonePower(low);
  assert.ok(!s || powerOf(s.key).combat <= 12);
});

test('рост Accessory Power: прибавка только от выбранной Power', () => {
  const m = player('berserk'), g = apGain(m, kitWith('melee'), 100);
  const d = powerStats('silky', 1100).stats.crit_damage - powerStats('silky', 1000).stats.crit_damage;
  near(g.delta.crit_damage, d);
  assert.equal(g.delta.attack_speed, 0, 'постоянный бонус Silky от очков не растёт');
  near(g.dmg, d / (100 + 900 + 50), 1e-3);
  assert.equal(apGain({ ...m, selectedPower: null }, kitWith('melee'), 100), null, 'Power не выбрана — статов нет');
  assert.equal(apGain(m, kitWith('melee'), 0), null);
});

test('powerBase без боевого набора: лист world плюс лучший меч', () => {
  const snap = { world: { strength: 10, crit_damage: 50, crit_chance: 30, health: 100 }, weapon: { strength: 110, critDamage: 120, critChance: 80 } };
  assert.deepEqual(powerBase(snap), { strength: 110, crit_damage: 120, crit_chance: 80, health: 100 });
  assert.equal(powerBase({ world: snap.world }), snap.world);
  assert.equal(powerBase(null), null);
});

test('при низком Crit Chance прибавка Crit Damage стоит меньше', () => {
  const low = hitGain({ strength: 200, crit_damage: 200, crit_chance: 30 }, { crit_damage: 50 });
  const full = hitGain({ strength: 200, crit_damage: 200, crit_chance: 100 }, { crit_damage: 50 });
  assert.ok(low < full);
  assert.ok(Math.abs(full - (1 + 2.5) / (1 + 2) + 1) < 1e-9);
});
