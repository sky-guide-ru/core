import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildRoadmap, buildProgressMap } from '../src/advisor/index.js';
import { setCatalog } from '../src/plan/catalog-link.js';
import { classLadder, classScore } from '../src/advisor/lib/rules/gear.js';
import { GEAR_LADDERS } from '../src/catalog/gear.js';
import { CLASS_GEAR } from '../src/guides/combat/data.js';
import { getTranslator } from '../i18n/lang.js';
import { ownercatMember, PRICES } from './fixtures/ownercat.js';

// Статы частей брони — из справочника (сборка 20261224); вики: Wise_Dragon_Armor (Intelligence 125/75/75/75),
// Necromancer_Lord_Armor (Health 200/300/250/180, Defense 160/250/220/150, Intelligence 15/10/10/10), Shadow_Assassin_Armor (Health 735, без Intelligence)
const STATS = {"WISE_DRAGON_HELMET":{"health":70,"defense":110,"intelligence":125},"WISE_DRAGON_CHESTPLATE":{"health":120,"defense":160,"intelligence":75},"WISE_DRAGON_LEGGINGS":{"health":100,"defense":140,"intelligence":75},"WISE_DRAGON_BOOTS":{"health":60,"defense":90,"intelligence":75},"SUPERIOR_DRAGON_HELMET":{"health":90,"defense":130,"intelligence":25,"strength":10,"critical_damage":10},"SUPERIOR_DRAGON_CHESTPLATE":{"health":150,"defense":190,"intelligence":25,"strength":10,"critical_damage":10},"SUPERIOR_DRAGON_LEGGINGS":{"health":130,"defense":170,"intelligence":25,"strength":10,"critical_damage":10},"SUPERIOR_DRAGON_BOOTS":{"health":80,"defense":110,"intelligence":25,"strength":10,"critical_damage":10},"SHADOW_ASSASSIN_HELMET":{"health":160,"defense":70,"strength":25,"critical_damage":25},"SHADOW_ASSASSIN_CHESTPLATE":{"health":240,"defense":110,"strength":25,"critical_damage":25},"SHADOW_ASSASSIN_LEGGINGS":{"health":210,"defense":95,"strength":25,"critical_damage":25},"SHADOW_ASSASSIN_BOOTS":{"health":125,"defense":55,"strength":25,"critical_damage":25},"NECROMANCER_LORD_HELMET":{"health":200,"defense":160,"intelligence":15},"NECROMANCER_LORD_CHESTPLATE":{"health":300,"defense":250,"intelligence":10},"NECROMANCER_LORD_LEGGINGS":{"health":250,"defense":220,"intelligence":10},"NECROMANCER_LORD_BOOTS":{"health":180,"defense":150,"intelligence":10},"OLD_DRAGON_HELMET":{"health":90,"defense":110},"OLD_DRAGON_CHESTPLATE":{"health":150,"defense":160},"OLD_DRAGON_LEGGINGS":{"health":130,"defense":140},"OLD_DRAGON_BOOTS":{"health":80,"defense":90},"STRONG_DRAGON_HELMET":{"health":70,"defense":110,"strength":25},"STRONG_DRAGON_CHESTPLATE":{"health":120,"defense":160,"strength":25},"STRONG_DRAGON_LEGGINGS":{"health":100,"defense":140,"strength":25},"STRONG_DRAGON_BOOTS":{"health":60,"defense":90,"strength":25},"WISE_WITHER_HELMET":{"health":180,"defense":80,"intelligence":400},"WISE_WITHER_CHESTPLATE":{"health":260,"defense":120,"intelligence":250},"WISE_WITHER_LEGGINGS":{"health":230,"defense":105,"intelligence":250},"WISE_WITHER_BOOTS":{"health":145,"defense":65,"intelligence":250},"POWER_WITHER_HELMET":{"health":180,"defense":100,"intelligence":30,"strength":40,"critical_damage":30},"POWER_WITHER_CHESTPLATE":{"health":260,"defense":140,"intelligence":10,"strength":40,"critical_damage":30},"POWER_WITHER_LEGGINGS":{"health":230,"defense":125,"intelligence":10,"strength":40,"critical_damage":30},"POWER_WITHER_BOOTS":{"health":145,"defense":85,"intelligence":10,"strength":40,"critical_damage":30},"TANK_WITHER_HELMET":{"health":210,"defense":180,"intelligence":30},"TANK_WITHER_CHESTPLATE":{"health":310,"defense":275,"intelligence":20},"TANK_WITHER_LEGGINGS":{"health":260,"defense":240,"intelligence":20},"TANK_WITHER_BOOTS":{"health":190,"defense":165,"intelligence":20}};
const CAT = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
for (const [id, stats] of Object.entries(STATS)) CAT.items[id] = { ...(CAT.items[id] || { id, category: id.split('_').pop() }), stats };
setCatalog(CAT);

const F5 = { 1: 5, 2: 5, 3: 5, 4: 5, 5: 5 }, F6 = { ...F5, 6: 2 }, F7 = { ...F6, 7: 1 };
const as = (cls, floors, cata, { noSA = false } = {}) => {
  const m = ownercatMember();
  m.dungeons = { ...m.dungeons, selectedClass: cls, catacombs: { level: cata, xpCurrent: 1, xpForNext: 2 }, floors, masterFloors: {} };
  if (noSA) {
    const strip = o => (Array.isArray(o) ? o.map(x => (x && typeof x.id === 'string' && /^SHADOW_ASSASSIN_/.test(x.id) ? null : strip(x)))
      : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, strip(v)])) : o);
    m.inv = strip(m.inv);
  }
  return m;
};
const step = m => buildRoadmap(m, null, null, { price: id => PRICES[id] || 1000 }).find(x => x.id === 'gear-dungeon-armor');
const ladder = cls => classLadder({ m: { dungeons: { selectedClass: cls } } }, GEAR_LADDERS.ladders.find(l => l.id === 'dungeon-armor'));

test('броня класса: главный стат по справочнику — магу Intelligence, танку EHP из Health и Defense', () => {
  assert.equal(classScore('mage', 'WISE_DRAGON'), 350);
  assert.equal(classScore('mage', 'SHADOW_ASSASSIN'), 0);
  assert.equal(classScore('mage', 'SUPERIOR_DRAGON'), 100);
  assert.ok(classScore('tank', 'NECROMANCER_LORD') > classScore('tank', 'SHADOW_ASSASSIN'));
  assert.ok(classScore('tank', 'SUPERIOR_DRAGON') >= classScore('tank', 'OLD_DRAGON'));
  assert.equal(classScore('berserk', 'SHADOW_ASSASSIN'), null);
});

test('броня класса: у мага нет Necromancer Lord — Wise Dragon до F7, потом Storm\'s; у танка Necromancer Lord на F6', () => {
  assert.deepEqual(ladder('mage').tiers.map(t => t.name), ['Wise Dragon Armor', "Storm's Armor"]);
  assert.deepEqual(ladder('tank').tiers.map(t => t.name), ['Old Dragon Armor', 'Necromancer Lord Armor', "Goldor's Armor"]);
  assert.equal(ladder('berserk').tiers[1].name, 'Shadow Assassin Armor');
  // Superior Dragon магу не засчитан (Intelligence 100 < 350), танку засчитан (живучесть не хуже Old Dragon)
  assert.ok(!ladder('mage').tiers[0].alt);
  assert.equal(ladder('tank').tiers[0].alt?.[0]?.set, 'SUPERIOR_DRAGON');
  // гайд Dungeons «Классы» показывает тот же путь
  assert.deepEqual(CLASS_GEAR.mage.armor.map(a => a[1]), ['Wise Dragon Armor', "Storm's Armor"]);
  assert.match(CLASS_GEAR.mage.armorHint, /Necromancer Lord Armor \(F6\) — только если не хватает живучести/);
  assert.match(CLASS_GEAR.tank.armorHint, /Reaper Mask \(Zombie Slayer 7\)/);
  assert.doesNotMatch(CLASS_GEAR.tank.armorHint, /устарел/);
});

test('«Что делать»: маг в Shadow Assassin — «Shadow Assassin → Wise Dragon» с числами Intelligence, после F7 — Storm\'s', () => {
  const s = step(as('mage', F6, 22));
  assert.equal(s.title, 'Броня для данжей: Shadow Assassin Armor → Wise Dragon Armor');
  assert.match(s.why, /Магу урон способностей даёт Intelligence: у Wise Dragon Armor \+350, у Shadow Assassin Armor 0\./, s.why);
  assert.match(getTranslator().tr(s.why), /ability damage comes from Intelligence: Wise Dragon Armor has \+350, Shadow Assassin Armor has 0\./, getTranslator().tr(s.why));
  assert.doesNotMatch(JSON.stringify(s), /Necromancer Lord|Старое снаряжение/);
  const s7 = step(as('mage', F7, 30));
  assert.equal(s7.title, "Броня для данжей: Shadow Assassin Armor → Storm's Armor");
  assert.ok(s7.items.every(id => /^WISE_WITHER_/.test(id)), s7.items.join(','));
  const map = JSON.stringify(buildProgressMap(as('mage', F6, 22), null, null, { price: id => PRICES[id] || 1000 }));
  assert.match(map, /"id":"ladder:dungeon-armor"[^}]*"detail":"Shadow Assassin Armor → Wise Dragon Armor/);
});

test('«Что делать»: танк в Shadow Assassin после F6 — Necromancer Lord ради живучести, с числами Health и Defense', () => {
  const s = step(as('tank', F6, 22));
  assert.equal(s.title, 'Броня для данжей: Shadow Assassin Armor → Necromancer Lord Armor');
  assert.match(s.why, /Танку нужна живучесть: у Necromancer Lord Armor 930 Health и 780 Defense, у Shadow Assassin Armor — 735 и 330\./, s.why);
  // лучнику и Berserk Shadow Assassin — свой сет: дальше Necron's Armor, без сравнения
  const a = step(as('archer', F7, 30));
  assert.match(a.title, /^Броня для данжей: Shadow Assassin Armor → Necron's Armor/, a.title);
  assert.doesNotMatch(a.why, /Intelligence|живучесть/);
});

// «Путь» плана (plan/ladders.js → classGoals, plan/view.js): броня для данжей по пути класса, как и «Советы»
import { setCatalog as setPlanCatalog, planView, MILESTONES } from '../src/plan/index.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { CONTROL_PROFILES } from '../src/catalog/control-profiles.js';

const armorSteps = (cls, { floors = F6, cata = 22, own = null } = {}) => {
  setPlanCatalog(CAT);
  const m = CONTROL_PROFILES.find(p => p.id === 'mid').member(); // середина игры: маг, Catacombs 15
  m.dungeons = { ...m.dungeons, selectedClass: cls, floors: { 0: 5, ...floors }, catacombs: { ...m.dungeons.catacombs, level: cata } };
  if (own) m.inv = { ...m.inv, armor: SLOTS.map(x => ({ id: `${own}_${x}`, name: `${own} ${x}`, count: 1 })) };
  const ctx = { ...makeCtx(m, null, null, { price: () => 1_000_000 }), liquid: 50e6 };
  return planView(ctx, { focus: 'combat', max: 60 }).now.map(s => s.id).filter(id => /_(DRAGON|ASSASSIN|WITHER|LORD)_HELMET$/.test(id));
};
const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];

test('«Путь»: ступени брони для данжей помечены классами, сеты мага и танка — свои цели', () => {
  setPlanCatalog(CAT);
  assert.deepEqual(MILESTONES['item:WISE_DRAGON_HELMET'].classes, ['mage']);
  assert.equal(MILESTONES['item:WISE_DRAGON_HELMET'].classOnly, true);
  assert.deepEqual(MILESTONES['item:WISE_WITHER_HELMET'].items, SLOTS.map(x => `WISE_WITHER_${x}`));
  assert.deepEqual(MILESTONES['item:NECROMANCER_LORD_HELMET'].classes, ['tank']);
  assert.deepEqual([...MILESTONES['item:SHADOW_ASSASSIN_HELMET'].classes].sort(), ['archer', 'berserk', 'healer']);
  assert.deepEqual(MILESTONES['item:SUPERIOR_DRAGON_HELMET'].classes, [], 'Superior Dragon ни одному классу не по пути (вики: Tutorial: <класс> Guide)');
  assert.equal(MILESTONES['item:HARDENED_DIAMOND_HELMET'].classes, undefined, 'первая броня — всем');
});

test('«Путь»: магу Wise Dragon вместо Superior Dragon и Shadow Assassin, после F7 — Storm\'s', () => {
  assert.deepEqual(armorSteps('mage'), ['item:WISE_DRAGON_HELMET']);
  assert.deepEqual(armorSteps('mage', { own: 'SHADOW_ASSASSIN' }), ['item:WISE_DRAGON_HELMET'], 'Shadow Assassin магу не засчитан');
  assert.deepEqual(armorSteps('mage', { own: 'WISE_DRAGON' }), [], 'до F7 магу дальше нечего');
  assert.deepEqual(armorSteps('mage', { own: 'WISE_DRAGON', floors: F7, cata: 30 }), ['item:WISE_WITHER_HELMET']);
});

test('«Путь»: танку Old Dragon и Necromancer Lord, лучнику Shadow Assassin, без класса — общая лестница', () => {
  assert.deepEqual(armorSteps('tank'), ['item:OLD_DRAGON_HELMET', 'item:NECROMANCER_LORD_HELMET']);
  assert.deepEqual(armorSteps('tank', { own: 'OLD_DRAGON', floors: F7, cata: 30 }), ['item:NECROMANCER_LORD_HELMET', 'item:TANK_WITHER_HELMET']);
  assert.deepEqual(armorSteps('archer'), ['item:STRONG_DRAGON_HELMET', 'item:SHADOW_ASSASSIN_HELMET']);
  assert.deepEqual(armorSteps(null), ['item:STRONG_DRAGON_HELMET', 'item:SUPERIOR_DRAGON_HELMET', 'item:SHADOW_ASSASSIN_HELMET']);
});
