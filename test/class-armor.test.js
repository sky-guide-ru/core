import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildRoadmap, buildProgressMap } from '../src/advisor/index.js';
import { setCatalog } from '../src/plan/catalog-link.js';
import { classLadder, classScore, armorSkips, replacedSets, COVER } from '../src/advisor/lib/rules/gear.js';
import { GEAR_LADDERS } from '../src/catalog/gear.js';
import { CLASS_GEAR } from '../src/guides/combat/data.js';
import { classesView } from '../src/guides/dungeon-view.js';
import { getTranslator } from '../i18n/lang.js';
import { ownercatMember, PRICES } from './fixtures/ownercat.js';

// Статы частей брони — из справочника (сборка 20261224); вики: Wise_Dragon_Armor (Intelligence 125/75/75/75),
// Necromancer_Lord_Armor (Health 200/300/250/180, Defense 160/250/220/150, Intelligence 15/10/10/10), Shadow_Assassin_Armor (Health 735, без Intelligence)
const STATS = {"WISE_DRAGON_HELMET":{"health":70,"defense":110,"intelligence":125},"WISE_DRAGON_CHESTPLATE":{"health":120,"defense":160,"intelligence":75},"WISE_DRAGON_LEGGINGS":{"health":100,"defense":140,"intelligence":75},"WISE_DRAGON_BOOTS":{"health":60,"defense":90,"intelligence":75},"SUPERIOR_DRAGON_HELMET":{"health":90,"defense":130,"intelligence":25,"strength":10,"critical_damage":10},"SUPERIOR_DRAGON_CHESTPLATE":{"health":150,"defense":190,"intelligence":25,"strength":10,"critical_damage":10},"SUPERIOR_DRAGON_LEGGINGS":{"health":130,"defense":170,"intelligence":25,"strength":10,"critical_damage":10},"SUPERIOR_DRAGON_BOOTS":{"health":80,"defense":110,"intelligence":25,"strength":10,"critical_damage":10},"SHADOW_ASSASSIN_HELMET":{"health":160,"defense":70,"strength":25,"critical_damage":25},"SHADOW_ASSASSIN_CHESTPLATE":{"health":240,"defense":110,"strength":25,"critical_damage":25},"SHADOW_ASSASSIN_LEGGINGS":{"health":210,"defense":95,"strength":25,"critical_damage":25},"SHADOW_ASSASSIN_BOOTS":{"health":125,"defense":55,"strength":25,"critical_damage":25},"NECROMANCER_LORD_HELMET":{"health":200,"defense":160,"intelligence":15},"NECROMANCER_LORD_CHESTPLATE":{"health":300,"defense":250,"intelligence":10},"NECROMANCER_LORD_LEGGINGS":{"health":250,"defense":220,"intelligence":10},"NECROMANCER_LORD_BOOTS":{"health":180,"defense":150,"intelligence":10},"HOLY_DRAGON_HELMET":{"health":110,"defense":110,"mending":10},"HOLY_DRAGON_CHESTPLATE":{"health":180,"defense":160,"mending":10},"HOLY_DRAGON_LEGGINGS":{"health":155,"defense":140,"mending":10},"HOLY_DRAGON_BOOTS":{"health":100,"defense":90,"mending":10},"OLD_DRAGON_HELMET":{"health":90,"defense":110},"OLD_DRAGON_CHESTPLATE":{"health":150,"defense":160},"OLD_DRAGON_LEGGINGS":{"health":130,"defense":140},"OLD_DRAGON_BOOTS":{"health":80,"defense":90},"STRONG_DRAGON_HELMET":{"health":70,"defense":110,"strength":25},"STRONG_DRAGON_CHESTPLATE":{"health":120,"defense":160,"strength":25},"STRONG_DRAGON_LEGGINGS":{"health":100,"defense":140,"strength":25},"STRONG_DRAGON_BOOTS":{"health":60,"defense":90,"strength":25},"WISE_WITHER_HELMET":{"health":180,"defense":80,"intelligence":400},"WISE_WITHER_CHESTPLATE":{"health":260,"defense":120,"intelligence":250},"WISE_WITHER_LEGGINGS":{"health":230,"defense":105,"intelligence":250},"WISE_WITHER_BOOTS":{"health":145,"defense":65,"intelligence":250},"POWER_WITHER_HELMET":{"health":180,"defense":100,"intelligence":30,"strength":40,"critical_damage":30},"POWER_WITHER_CHESTPLATE":{"health":260,"defense":140,"intelligence":10,"strength":40,"critical_damage":30},"POWER_WITHER_LEGGINGS":{"health":230,"defense":125,"intelligence":10,"strength":40,"critical_damage":30},"POWER_WITHER_BOOTS":{"health":145,"defense":85,"intelligence":10,"strength":40,"critical_damage":30},"TANK_WITHER_HELMET":{"health":210,"defense":180,"intelligence":30},"TANK_WITHER_CHESTPLATE":{"health":310,"defense":275,"intelligence":20},"TANK_WITHER_LEGGINGS":{"health":260,"defense":240,"intelligence":20},"TANK_WITHER_BOOTS":{"health":190,"defense":165,"intelligence":20}};
Object.assign(STATS, {"HARDENED_DIAMOND_HELMET":{"defense":60},"HARDENED_DIAMOND_CHESTPLATE":{"defense":120},"HARDENED_DIAMOND_LEGGINGS":{"defense":95},"HARDENED_DIAMOND_BOOTS":{"defense":55},"UNSTABLE_DRAGON_HELMET":{"defense":110,"health":70,"critical_damage":15,"critical_chance":5,"intelligence":25},"UNSTABLE_DRAGON_CHESTPLATE":{"defense":160,"health":120,"critical_damage":15,"critical_chance":5},"UNSTABLE_DRAGON_LEGGINGS":{"defense":140,"health":100,"critical_damage":15,"critical_chance":5},"UNSTABLE_DRAGON_BOOTS":{"defense":90,"health":60,"critical_damage":15,"critical_chance":5},"YOUNG_DRAGON_HELMET":{"walk_speed":20,"defense":110,"health":70},"YOUNG_DRAGON_CHESTPLATE":{"walk_speed":20,"defense":160,"health":120},"YOUNG_DRAGON_LEGGINGS":{"walk_speed":20,"defense":140,"health":100},"YOUNG_DRAGON_BOOTS":{"walk_speed":20,"defense":90,"health":60}});
const CAT = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
for (const [id, stats] of Object.entries(STATS)) CAT.items[id] = { ...(CAT.items[id] || { id, category: id.split('_').pop() }), stats };
// мобы, с которых падают фрагменты драконов: имя и факты справочника (mob-facts.json — Superior Lost Adventurer редкий), как в сборке
const MOB_FACTS = JSON.parse(fs.readFileSync(new URL('../src/catalog/data/mob-facts.json', import.meta.url), 'utf8'));
for (const k of ['OLD', 'STRONG', 'WISE', 'UNSTABLE', 'YOUNG', 'SUPERIOR', 'PROTECTOR']) CAT.nodes[`mob:${k}_ENDER_DRAGON_BOSS`] = { id: `mob:${k}_ENDER_DRAGON_BOSS`, kind: 'mob', name: `${k[0]}${k.slice(1).toLowerCase()} Ender Dragon`, ...(MOB_FACTS[`${k}_ENDER_DRAGON_BOSS`] || {}) };
for (const k of ['HOLY', 'UNSTABLE', 'YOUNG', 'SUPERIOR']) CAT.nodes[`mob:${k}_LOST_ADVENTURER_MINIBOSS`] = { id: `mob:${k}_LOST_ADVENTURER_MINIBOSS`, kind: 'mob', name: `${k[0]}${k.slice(1).toLowerCase()} Lost Adventurer`, ...(MOB_FACTS[`${k}_LOST_ADVENTURER_MINIBOSS`] || {}) };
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

test('броня класса: главный стат по справочнику — магу Intelligence, танку EHP из Health и Defense с книгами и бонусом сета', () => {
  assert.equal(classScore('mage', 'WISE_DRAGON'), 350);
  assert.equal(classScore('mage', 'SHADOW_ASSASSIN'), 0);
  assert.equal(classScore('mage', 'SUPERIOR_DRAGON'), 100);
  // танку — с Protection V и Growth V на всех частях (вики Protection и Growth, Ability: +20 Defense и +75 Health на часть) и бонусом сета:
  // Old Blood — +2 Defense и +10 Health за уровень чары (вики Old_Dragon_Armor, Enchantment Buffs), Superior Blood — +5% (вики Superior_Dragon_Armor).
  // Без книг Shadow Assassin (735 × 4,3 ≈ 3 160) выходил крепче Old Dragon (450 × 6 = 2 700) — тред расчётов: в данже он ~0,8 от Old Dragon
  assert.equal(classScore('tank', 'OLD_DRAGON'), 6840); // (450 + 4 × 125) × (1 + (500 + 4 × 30) / 100) = 950 × 7,2
  assert.equal(classScore('tank', 'SHADOW_ASSASSIN'), 5279); // (735 + 300) × (1 + (330 + 80) / 100) = 1 035 × 5,1
  assert.equal(classScore('tank', 'SUPERIOR_DRAGON'), 6410); // 750 × 1,05 = 787,5 Health, 680 × 1,05 = 714 Defense
  assert.ok(classScore('tank', 'NECROMANCER_LORD') > classScore('tank', 'OLD_DRAGON'));
  assert.equal(classScore('berserk', 'SHADOW_ASSASSIN'), null);
});

test('броня класса: у мага нет Necromancer Lord — Wise Dragon до F7, потом Storm\'s; у танка Necromancer Lord на F6', () => {
  assert.deepEqual(ladder('mage').tiers.map(t => t.name), ['Wise Dragon Armor', "Storm's Armor"]);
  assert.deepEqual(ladder('tank').tiers.map(t => t.name), ['Old Dragon Armor', 'Necromancer Lord Armor', "Goldor's Armor"]);
  assert.equal(ladder('berserk').tiers[1].name, 'Shadow Assassin Armor');
  // сеты не с пути мага и танка (Superior Dragon, Shadow Assassin…) — не «прежний сет ступени» (alt), а сравнение по главному стату класса (swaps)
  assert.ok(!ladder('mage').tiers[0].alt);
  // танку вики называет рядом с Old Dragon ещё Holy Dragon (armorAlt), а Adaptive в Dungeons не слабее (armorSame) — только они «прежние»
  assert.deepEqual(ladder('tank').tiers[0].alt.map(t => t.set), ['HOLY_DRAGON', 'ADAPTIVE']);
  assert.ok(ladder('tank').swaps.some(s => s.set === 'SUPERIOR_DRAGON'));
  assert.ok(ladder('mage').swaps.some(s => s.set === 'SHADOW_ASSASSIN'));
  // у лучника сравнения нет: прежний сет ступени засчитан как раньше
  assert.equal(ladder('archer').swaps, undefined);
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
  // независимая проверка 25.12 (review-ehp.md, Н6): числа — без звёзд и бонуса Catacombs, так и написано
  assert.match(s.why, /Танку нужна живучесть\. EHP сета с Protection V и Growth V на всех частях \(без звёзд и бонуса Catacombs\): у Necromancer Lord Armor ~11\s808 \(1\s230 Health и 860 Defense\), у Shadow Assassin Armor ~5\s279 \(1\s035 и 410\)\./, s.why);
  assert.match(getTranslator().tr(s.why), /A tank needs survivability\. Set EHP with Protection V and Growth V on every piece \(no stars, no Catacombs bonus\): Necromancer Lord Armor has ~11,808 \(1,230 Health and 860 Defense\), Shadow Assassin Armor has ~5,279 \(1,035 and 410\)\./, getTranslator().tr(s.why));
  // лучнику и Berserk Shadow Assassin — свой сет: дальше Necron's Armor, без сравнения
  const a = step(as('archer', F7, 30));
  assert.match(a.title, /^Броня для данжей: Shadow Assassin Armor → Necron's Armor/, a.title);
  assert.doesNotMatch(a.why, /Intelligence|живучесть/);
});

// «Путь» плана (plan/ladders.js → classGoals, plan/view.js): броня для данжей по пути класса, как и «Советы»
import { setCatalog as setPlanCatalog, planView, MILESTONES } from '../src/plan/index.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { CONTROL_PROFILES } from '../src/catalog/control-profiles.js';

const armorSteps = (cls, { floors = F6, cata = 22, own = null, mode = null } = {}) => {
  setPlanCatalog(CAT);
  const m = CONTROL_PROFILES.find(p => p.id === 'mid').member(); // середина игры: маг, Catacombs 15
  m.dungeons = { ...m.dungeons, selectedClass: cls, floors: { 0: 5, ...floors }, catacombs: { ...m.dungeons.catacombs, level: cata } };
  if (own) m.inv = { ...m.inv, armor: SLOTS.map(x => ({ id: `${own}_${x}`, name: `${own} ${x}`, count: 1 })) };
  if (mode) m.gameMode = mode;
  const ctx = { ...makeCtx(m, null, null, { price: () => 1_000_000 }), liquid: 50e6 };
  return planView(ctx, { focus: 'combat', max: 60 }).now.map(s => s.id).filter(id => /_(DRAGON|ASSASSIN|WITHER|LORD)_HELMET$/.test(id));
};
const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];

test('«Путь»: ступени брони для данжей помечены классами, сеты мага и танка — свои цели', () => {
  setPlanCatalog(CAT);
  assert.deepEqual(MILESTONES['item:WISE_DRAGON_HELMET'].classes, ['mage']);
  assert.equal(MILESTONES['item:WISE_DRAGON_HELMET'].classOnly, true);
  assert.deepEqual(MILESTONES['item:WISE_WITHER_HELMET'].items, SLOTS.map(x => `WISE_WITHER_${x}`));
  // сеты наравне (armorAlt) — тоже цели класса: лекарю на пути живучести Superior Dragon и Necromancer Lord, танку Holy Dragon
  // (вики Tutorial: Healer Guide, Tank Guide); какой из сетов ступени показать, решает armorSkips
  assert.deepEqual([...MILESTONES['item:NECROMANCER_LORD_HELMET'].classes].sort(), ['healer', 'tank']);
  assert.deepEqual([...MILESTONES['item:SHADOW_ASSASSIN_HELMET'].classes].sort(), ['archer', 'berserk', 'healer']);
  assert.deepEqual(MILESTONES['item:SUPERIOR_DRAGON_HELMET'].classes, ['healer'], 'Superior Dragon по пути только лекарю (путь живучести)');
  assert.deepEqual(MILESTONES['item:HOLY_DRAGON_HELMET'].classes, ['tank']);
  assert.equal(MILESTONES['item:HOLY_DRAGON_HELMET'].classOnly, true);
  assert.equal(MILESTONES['item:HARDENED_DIAMOND_HELMET'].classes, undefined, 'первая броня — всем');
});

test('«Путь»: магу Wise Dragon вместо Superior Dragon и Shadow Assassin, после F7 — Storm\'s', () => {
  assert.deepEqual(armorSteps('mage'), ['item:WISE_DRAGON_HELMET']);
  assert.deepEqual(armorSteps('mage', { own: 'SHADOW_ASSASSIN' }), ['item:WISE_DRAGON_HELMET'], 'Shadow Assassin магу не засчитан');
  assert.deepEqual(armorSteps('mage', { own: 'WISE_DRAGON' }), [], 'до F7 магу дальше нечего');
  assert.deepEqual(armorSteps('mage', { own: 'WISE_DRAGON', floors: F7, cata: 30 }), ['item:WISE_WITHER_HELMET']);
});

test('«Путь»: ступени ниже цели, которая уже доступна и по карману, не показываются — как и в советах (танку на F6 сразу Necromancer Lord)', () => {
  // независимая проверка 24.12: «Путь» звал танка на F6 сначала в Old Dragon, лучника — в Strong Dragon, хотя советы ведут сразу к цели
  assert.deepEqual(armorSteps('tank'), ['item:NECROMANCER_LORD_HELMET']);
  assert.deepEqual(armorSteps('tank', { own: 'OLD_DRAGON', floors: F7, cata: 30 }), ['item:TANK_WITHER_HELMET']);
  assert.deepEqual(armorSteps('archer'), ['item:SHADOW_ASSASSIN_HELMET']);
  assert.deepEqual(armorSteps(null), ['item:SHADOW_ASSASSIN_HELMET']);
  // первые этажи: ранний сет своего класса (вики Tutorial: Tank Guide — Old Dragon; Archer Guide — Unstable Dragon), а не общий Superior Dragon
  const early = { floors: { 1: 5, 2: 5, 3: 5 }, cata: 10 };
  assert.deepEqual(armorSteps('tank', early), ['item:OLD_DRAGON_HELMET']);
  assert.deepEqual(armorSteps('archer', early), ['item:UNSTABLE_DRAGON_HELMET']);
  const ctx = cls => { setPlanCatalog(CAT); const m = CONTROL_PROFILES.find(p => p.id === 'mid').member(); m.dungeons = { ...m.dungeons, selectedClass: cls, floors: { 0: 5, ...F6 }, catacombs: { ...m.dungeons.catacombs, level: 22 } }; return { ...makeCtx(m, null, null, { price: () => 1_000_000 }), liquid: 50e6 }; };
  assert.ok(armorSkips(ctx('tank')).has('OLD_DRAGON'));
  assert.ok(!armorSkips(ctx('tank')).has('NECROMANCER_LORD'));
  // сет наравне (Holy Dragon) — цель «Пути» только когда советы выбрали его; на F6 танку — нет
  assert.ok(armorSkips(ctx('tank')).has('HOLY_DRAGON'));
});

// Независимая проверка 24.12 (advice-audit-1224/part4/review-part4.md): сет не со своего пути сравнивается числами справочника
const wear = (cls, floors, cata, set) => {
  const m = as(cls, floors, cata, { noSA: true });
  m.inv.armor = SLOTS.map(x => ({ id: `${set}_${x}`, name: `${set} ${x}`, count: 1 }));
  return m;
};
const roadmap = m => buildRoadmap(m, null, null, { price: id => PRICES[id] || 1000 });

test('«Что делать»: маг в Necromancer Lord или Superior Dragon — «X → Wise Dragon» с числами Intelligence', () => {
  const nl = step(wear('mage', F6, 22, 'NECROMANCER_LORD'));
  assert.equal(nl.title, 'Броня для данжей: Necromancer Lord Armor → Wise Dragon Armor');
  assert.match(nl.why, /у Wise Dragon Armor \+350, у Necromancer Lord Armor \+45\./, nl.why);
  const sup = step(wear('mage', F6, 22, 'SUPERIOR_DRAGON'));
  assert.equal(sup.title, 'Броня для данжей: Superior Dragon Armor → Wise Dragon Armor');
  assert.match(sup.why, /у Superior Dragon Armor \+100\./, sup.why);
});

test('«Что делать»: танку Superior Dragon засчитан за Old Dragon, а Shadow Assassin — нет: с книгами Old Dragon крепче, Shadow Assassin — для зачистки', () => {
  // EHP с Protection V и Growth V: Old Dragon 6 840 (Old Blood усиливает книги), Superior Dragon 6 410 — в пределах 10%, Shadow Assassin 5 279 — слабее.
  // Раньше танку на F5 в Shadow Assassin советовали ждать Necromancer Lord (F6): без книг Shadow Assassin выходил крепче Old Dragon
  const f5 = step(as('tank', F5, 15));
  assert.equal(f5.title, 'Броня для данжей: Shadow Assassin Armor → Old Dragon Armor');
  assert.match(f5.why, /у Old Dragon Armor ~6\s840 \(950 Health и 620 Defense; Old Blood усиливает эти чары\), у Shadow Assassin Armor ~5\s279 \(1\s035 и 410\)\./, f5.why);
  assert.doesNotMatch(f5.why, /Сначала пройди/, f5.why);
  // вики Tutorial: Tank Guide — на зачистке танк носит сет Berserk, Archer или Mage, свой — на боссе
  assert.ok(f5.how.some(h => /^Shadow Assassin Armor оставь для зачистки/.test(h)), f5.how.join(' / '));
  assert.ok(!f5.how.some(h => /можно продать/.test(h)), f5.how.join(' / '));
  const strong = step(wear('tank', F5, 15, 'STRONG_DRAGON'));
  assert.equal(strong.title, 'Броня для данжей: Strong Dragon Armor → Old Dragon Armor');
  assert.ok(strong.how.some(h => /^Strong Dragon Armor оставь для зачистки/.test(h)), strong.how.join(' / '));
  const sup = step(wear('tank', F6, 22, 'SUPERIOR_DRAGON'));
  assert.equal(sup.title, 'Броня для данжей: Superior Dragon Armor → Necromancer Lord Armor');
  // вики Superior_Dragon_Armor: «Increases all Combat stats by 5%» — к боевым статам (независимая проверка 25.12, Н7)
  assert.match(sup.why, /у Necromancer Lord Armor ~11\s808 \(1\s230 Health и 860 Defense\), у Superior Dragon Armor ~6\s410 \(788 и 714; Superior Blood: \+5% к боевым статам\)\./, sup.why);
  // одно правило (независимая проверка 25.12, С2): оставить для зачистки — только сет Berserk, Archer или Mage (armor-facts clearWith);
  // Superior Dragon и Young Dragon ни одному из них не по пути — их можно продать
  assert.ok(sup.how.some(h => /^Старое снаряжение \(Superior Dragon Armor\) можно продать/.test(h)), sup.how.join(' / '));
  assert.ok(!sup.how.some(h => /оставь для зачистки/.test(h)), sup.how.join(' / '));
  // Young Dragon по EHP с чарами крепче Hardened Diamond — засчитан за первую ступень, это сет взятой ступени: «можно продать»
  // (независимая проверка 25.12, Н5: так и на настоящем справочнике), а не «оставь для зачистки» — он не по пути Berserk, Archer и Mage
  const young = buildRoadmap(wear('tank', { 1: 5, 2: 5, 3: 5 }, 12, 'YOUNG_DRAGON'), null, null, { price: id => PRICES[id] || 1000 }).find(x => x.id === 'gear-starter-armor');
  assert.equal(young.title, 'Первая боевая броня: Young Dragon Armor → Old Dragon Armor');
  assert.ok(young.how.some(h => /^Старое снаряжение \(Young Dragon Armor\) можно продать/.test(h)), young.how.join(' / '));
  assert.ok(!young.how.some(h => /оставь для зачистки/.test(h)), young.how.join(' / '));
});

test('«Что делать»: сет, который вики советует классу наравне с сетом пути, засчитан за его ступень — лекарю Necromancer Lord, танку Holy Dragon', () => {
  // вики Tutorial: Healer Guide — путь живучести: Superior Dragon, с F6 Necromancer Lord; лекарю в нём не «начни с Shadow Assassin»
  const h6 = step(wear('healer', F6, 22, 'NECROMANCER_LORD'));
  assert.equal(h6.title, "Броня для данжей: Necromancer Lord Armor → Necron's Armor");
  assert.match(h6.why, /Сначала пройди F7/, h6.why);
  assert.equal(step(wear('healer', F7, 30, 'NECROMANCER_LORD')).title, "Броня для данжей: Necromancer Lord Armor → Necron's Armor");
  assert.deepEqual(armorSteps('healer', { own: 'NECROMANCER_LORD' }), [], '«Путь» лекаря в Necromancer Lord не зовёт в Shadow Assassin');
  // вики Tutorial: Tank Guide — Early Game: Old Dragon или Holy Dragon; танку в Holy Dragon не «начни с Old Dragon»
  assert.equal(step(wear('tank', F5, 15, 'HOLY_DRAGON')).title, 'Броня для данжей: Holy Dragon Armor → Necromancer Lord Armor');
  // гайд Dungeons «Классы» говорит то же
  const hint = cls => classesView({ m: { guest: true } }, { d: { classes: {} }, cls, gear: CLASS_GEAR, names: { [cls]: cls } }).options[0].view.items.find(i => i.key === 'a').hint;
  assert.match(hint('tank'), /Вместо Old Dragon Armor подходит и Holy Dragon Armor\./);
  // у лекаря эти сеты — путь живучести (вики Tutorial: Healer Guide), так и сказано
  assert.match(hint('healer'), /Для живучести вместо Shadow Assassin Armor подходит и Necromancer Lord Armor\./);
  assert.match(hint('healer'), /Для живучести вместо Strong Dragon Armor подходит и Superior Dragon Armor\./);
  assert.doesNotMatch(hint('mage'), /подходит и/);
});

test('«Что делать»: сет Wither без класса — цена Necron\'s Armor, который и советуется, а не самого дешёвого сета Wither', () => {
  const s = step(as(null, F7, 30));
  assert.ok(s.items.every(id => /^POWER_WITHER_/.test(id)), s.items.join(','));
  assert.ok(s.how.some(h => /~340 млн/.test(h)), s.how.join(' / ')); // 40 + 150 + 120 + 30 млн — части Necron's в PRICES
});

test('«Что делать»: сет, который класс меняет (Shadow Assassin у мага), не улучшается — нет звёзд, гемов и reforge на него', () => {
  const ctxOf = m => makeCtx(m, null, null, { price: id => PRICES[id] || 1000 });
  assert.deepEqual([...replacedSets(ctxOf(as('mage', F6, 22)))], ['SHADOW_ASSASSIN']);
  assert.deepEqual([...replacedSets(ctxOf(as('tank', F6, 22)))], [], 'танк носит Shadow Assassin на зачистке');
  assert.deepEqual([...replacedSets(ctxOf(as('tank', F5, 15)))], [], 'и когда советуют Old Dragon: Shadow Assassin остаётся для зачистки');
  for (const s of roadmap(as('mage', F6, 22)).filter(x => x.id !== 'gear-dungeon-armor'))
    assert.doesNotMatch(JSON.stringify(s), /SHADOW_ASSASSIN|Shadow Assassin/, s.id);
  // лучнику Shadow Assassin — свой сет: улучшения на него остаются
  const up = roadmap(as('archer', F6, 22)).find(x => x.id === 'gear-upgrades');
  assert.ok(up?.how.some(h => /^Shadow Assassin Chestplate: /.test(h)), JSON.stringify(up?.how));
});

test('«Первая боевая броня»: Superior Dragon — с Combat 20 (Hypixel: требование вещи), а не с 16', () => {
  const sup = GEAR_LADDERS.ladders.find(l => l.id === 'starter-armor').tiers.find(t => t.set === 'SUPERIOR_DRAGON');
  assert.deepEqual(sup.req, { skill: 'combat', level: 20 });
});

// Независимая проверка 25.12 (advice-audit-1224/ehp/review-ehp.md, С1 и С3): какой сет ступени советовать — tierPick в advisor/lib/rules/gear.js
const bare = (cls, floors, cata, { set = null, mode = null } = {}) => {
  const m = as(cls, floors, cata, { noSA: true });
  const strip = o => (Array.isArray(o) ? o.map(x => (x && typeof x.id === 'string' && /_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.test(x.id) ? null : strip(x)))
    : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, strip(v)])) : o);
  m.inv = strip(m.inv);
  if (set) m.inv.armor = SLOTS.map(x => ({ id: `${set}_${x}`, name: `${set} ${x}`, count: 1 }));
  if (mode) m.gameMode = mode;
  return m;
};

test('«Что делать»: свой сет, который наденешь после следующего этажа, — «надень свой», а не «купи промежуточный»', () => {
  // лекарю на F5 с Necromancer Lord советовали «начни с Shadow Assassin» (~9 млн), хотя после F6 он наденет свой
  const h5 = step(bare('healer', F5, 15, { set: 'NECROMANCER_LORD' }));
  assert.equal(h5.title, 'Броня для данжей: надень свой Necromancer Lord Armor');
  assert.match(h5.why, /Сначала пройди F6/, h5.why);
  assert.equal(h5.cost, undefined);
  assert.ok(h5.how.some(h => /^Necromancer Lord Armor у тебя уже есть/.test(h)), h5.how.join(' / '));
  assert.deepEqual(armorSteps('healer', { own: 'NECROMANCER_LORD', floors: F5, cata: 15 }).filter(x => /SHADOW_ASSASSIN/.test(x)), [], '«Путь» тоже не зовёт в Shadow Assassin');
  // танку с Goldor's Armor на F6 — то же, а не «начни с Necromancer Lord»
  assert.equal(step(bare('tank', F6, 22, { set: 'TANK_WITHER' })).title, "Броня для данжей: надень свой Goldor's Armor");
  // без класса засчитан любой сет Wither — назван тот, что есть
  assert.equal(step(bare(null, F6, 22, { set: 'WISE_WITHER' })).title, "Броня для данжей: надень свой Storm's Armor");
  // классу — только его сеты: лучнику Goldor's Armor не «свой» (сет танка)
  assert.doesNotMatch(step(bare('archer', F6, 22, { set: 'TANK_WITHER' })).title, /надень свой/);
});

test('«Что делать»: лекарь на пути живучести — после Superior Dragon дальше Necromancer Lord, а не Shadow Assassin (вики Tutorial: Healer Guide)', () => {
  const s = step(bare('healer', F6, 22, { set: 'SUPERIOR_DRAGON' }));
  assert.equal(s.title, 'Броня для данжей: Superior Dragon Armor → Necromancer Lord Armor');
  assert.match(s.why, /Путь живучести \(EHP\): после Superior Dragon Armor — Necromancer Lord Armor\./, s.why);
  // вики: Shadow Assassin «can be used for both routes»
  assert.ok(s.how.some(h => /^Вместо Necromancer Lord Armor подходит и Shadow Assassin Armor \(с F5\)/.test(h)), s.how.join(' / '));
  assert.deepEqual(armorSteps('healer', { own: 'SUPERIOR_DRAGON' }), ['item:NECROMANCER_LORD_HELMET']);
  assert.match(getTranslator().tr(s.why), /Survivability \(EHP\) route: after Superior Dragon Armor comes Necromancer Lord Armor\./, getTranslator().tr(s.why));
  // путь урона — как раньше: из Strong Dragon в Shadow Assassin, с подсказкой про путь живучести
  const d = step(bare('healer', F6, 22, { set: 'STRONG_DRAGON' }));
  assert.equal(d.title, 'Броня для данжей: Strong Dragon Armor → Shadow Assassin Armor');
  assert.ok(d.how.some(h => /^Для живучести вместо Shadow Assassin Armor подходит и Necromancer Lord Armor \(с F6\)/.test(h)), d.how.join(' / '));
  assert.deepEqual(armorSteps('healer', { own: 'STRONG_DRAGON' }), ['item:SHADOW_ASSASSIN_HELMET']);
});

test('«Что делать» без рынка: сет из долгого дропа не цель — Ironman-танку Holy Dragon вместо Old Dragon, материалы на весь сет', () => {
  // совет звал Ironman-танка в Old Dragon («Old Dragon Fragment ×50» — на шлем), а «Путь» пропускал его: фрагменты падают только
  // с Old Dragon, а он в 16% призывов (справочник: источник фрагмента, plan/feasible.js itemPath)
  const early = { 1: 5, 2: 5, 3: 5 };
  // без брони — сначала Hardened Diamond (крафт сразу; main 0.5.136 «Первая броня без долгих накоплений»), а «Дальше» называет тот сет,
  // который совет выберет следующим, — Holy Dragon, а не Old Dragon (слияние с main 25.12)
  const s0 = roadmap(bare('tank', early, 12, { mode: 'ironman' })).find(x => x.id === 'gear-starter-armor');
  assert.equal(s0.title, 'Первая боевая броня: начни с Hardened Diamond Armor');
  assert.match(s0.why, /Дальше — Holy Dragon Armor\./, s0.why);
  const s = roadmap(bare('tank', early, 12, { set: 'HARDENED_DIAMOND', mode: 'ironman' })).find(x => x.id === 'gear-starter-armor');
  assert.equal(s.title, 'Первая боевая броня: Hardened Diamond Armor → Holy Dragon Armor');
  // сколько нужно на сет и почему это долго: дракон появляется раз в 6 призывов, а не «240 фрагментов за 6 призывов» (проверка 25.12, С2)
  assert.match(s.why, /Old Dragon Armor — долгий дроп: на весь сет Old Dragon Fragment ×240 \(падает с «Old Ender Dragon», а он появляется в 16% призывов: в среднем раз в 6 призывов/, s.why);
  // откуда фрагменты Holy Dragon (вики Dragon_Fragment: только с Holy Lost Adventurer)
  assert.ok(s.how.some(h => /^Добыть: Holy Dragon Armor — скрафтить весь сет: Holy Dragon Fragment ×240 \(падает с Holy Lost Adventurer\)/.test(h)), s.how.join(' / '));
  assert.deepEqual(armorSteps('tank', { floors: early, cata: 12, mode: 'ironman' }).filter(x => /DRAGON/.test(x)), ['item:HOLY_DRAGON_HELMET'], '«Путь» — тот же сет');
  // в Shadow Assassin на F5: он по EHP не хуже 90% Holy Dragon — засчитан, дальше Necromancer Lord после F6, а не Old Dragon
  const f5 = step(bare('tank', F5, 15, { set: 'SHADOW_ASSASSIN', mode: 'ironman' }));
  assert.equal(f5.title, 'Броня для данжей: Shadow Assassin Armor → Necromancer Lord Armor');
  // с рынком Old Dragon покупается — совет прежний
  assert.equal(step(bare('tank', F5, 15, { set: 'SHADOW_ASSASSIN' })).title, 'Броня для данжей: Shadow Assassin Armor → Old Dragon Armor');
});

test('броня класса: допуск COVER — сет не со своего пути засчитан, если по EHP не хуже 90%: Superior Dragon — да, Storm\'s и Shadow Assassin — нет', () => {
  // независимая проверка 25.12 (Н3): 0,9 — допуск, а не факт игры; сеты у границы закреплены здесь, чтобы смена допуска была видна
  assert.equal(COVER, 0.9);
  const r = set => classScore('tank', set) / classScore('tank', 'OLD_DRAGON');
  assert.ok(r('SUPERIOR_DRAGON') >= COVER, `Superior ${r('SUPERIOR_DRAGON')}`); // ~0,94
  assert.ok(r('WISE_WITHER') < COVER && r('WISE_WITHER') > 0.89, `Storm's ${r('WISE_WITHER')}`); // ~0,897
  assert.ok(r('SHADOW_ASSASSIN') < COVER, `SA ${r('SHADOW_ASSASSIN')}`); // ~0,77
  assert.ok(classScore('tank', 'SHADOW_ASSASSIN') / classScore('tank', 'HOLY_DRAGON') >= COVER, 'Shadow Assassin не хуже 90% Holy Dragon (без рынка Ironman-танку засчитан)');
});

// Повторная независимая проверка 25.12 (advice-audit-1224/ehp/review-ehp2.md): без рынка — сет, который правда добывается
test('без рынка: Superior Dragon — долгий дроп и с Lost Adventurer (редкий вариант, вики Lost_Adventurer) — Ironman-лекарю Unstable Dragon, «Путь» тот же', () => {
  const early = { 1: 5, 2: 5, 3: 5 };
  // В1: лекарю советовали «начни с Superior Dragon Armor» (Combat 20, фрагменты с дракона в 4% призывов или с редкого Superior Lost Adventurer)
  // без брони — сначала Hardened Diamond (main 0.5.136), «Дальше» — Unstable Dragon; с Hardened Diamond — шаг к Unstable Dragon
  const s0 = roadmap(bare('healer', early, 12, { mode: 'ironman' })).find(x => x.id === 'gear-starter-armor');
  assert.equal(s0.title, 'Первая боевая броня: начни с Hardened Diamond Armor');
  assert.match(s0.why, /Дальше — Unstable Dragon Armor\./, s0.why);
  assert.doesNotMatch(JSON.stringify(s0), /Superior/);
  const s = roadmap(bare('healer', early, 12, { set: 'HARDENED_DIAMOND', mode: 'ironman' })).find(x => x.id === 'gear-starter-armor');
  assert.equal(s.title, 'Первая боевая броня: Hardened Diamond Armor → Unstable Dragon Armor');
  assert.match(s.why, /Strong Dragon Armor — долгий дроп: на весь сет Strong Dragon Fragment ×240/, s.why);
  assert.doesNotMatch(JSON.stringify(s), /Superior/);
  assert.ok(s.how.some(h => /Unstable Dragon Fragment ×240 \(падает с Unstable Lost Adventurer\)/.test(h)), s.how.join(' / '));
  // «Путь» показывает тот же сет, хотя это цель лучника (Н1: совет и «Путь» не спорят)
  assert.deepEqual(armorSteps('healer', { floors: early, cata: 12, mode: 'ironman' }).filter(x => /DRAGON/.test(x)), ['item:UNSTABLE_DRAGON_HELMET']);
  assert.deepEqual(armorSteps('berserk', { floors: early, cata: 12, mode: 'ironman' }).filter(x => /DRAGON/.test(x)), ['item:UNSTABLE_DRAGON_HELMET']);
  // без класса — тоже не Superior Dragon и без выдуманной «цепочки крафтов»
  const none0 = roadmap(bare(null, early, 12, { mode: 'ironman' })).find(x => x.id === 'gear-starter-armor');
  assert.doesNotMatch(JSON.stringify(none0 || {}), /Superior|по цепочке крафтов/);
  assert.match(none0.why, /Дальше — Unstable Dragon Armor\./, none0.why);
  const none = roadmap(bare(null, early, 12, { set: 'HARDENED_DIAMOND', mode: 'ironman' })).find(x => x.id === 'gear-starter-armor');
  assert.doesNotMatch(JSON.stringify(none || {}), /Superior|по цепочке крафтов/);
  // пометка «долгий дроп» называет сет, о материалах которого речь, а не всю ступень («Strong / Unstable / Young Dragon Armor — долгий дроп:
  // на весь сет Strong Dragon Fragment ×240»), матрица 25.12
  assert.equal(none.title, 'Первая боевая броня: Hardened Diamond Armor → Unstable Dragon Armor');
  assert.match(none.why, /Strong Dragon Armor — долгий дроп: на весь сет Strong Dragon Fragment ×240/, none.why);
  assert.doesNotMatch(none.why, /Young Dragon Armor — долгий дроп/, none.why);
  // свой сет ступени уже есть, выше — только долгий дроп: шага нет (было «Strong / Unstable / Young → Superior Dragon Armor» и «старое можно
  // продать» — 240 Superior Dragon Fragment с дракона в 4% призывов)
  for (const set of ['UNSTABLE_DRAGON', 'STRONG_DRAGON', 'YOUNG_DRAGON']) {
    const own = roadmap(bare(null, early, 12, { set, mode: 'ironman' })).find(x => x.id === 'gear-starter-armor');
    assert.equal(own, undefined, `${set}: ${own?.title}`);
  }
  // с рынком лекарю — как раньше
  assert.equal(roadmap(bare('healer', early, 12)).find(x => x.id === 'gear-starter-armor').title, 'Первая боевая броня: начни с Strong Dragon Armor');
});

test('без рынка: магу без замены — свой Wise Dragon с пометкой «долгий дроп» (после Hardened Diamond), а не Storm\'s до F7', () => {
  // С1: Ironman-магу советовали Hardened Diamond с «по цепочке крафтов — до Wise Dragon» (Wise Dragon из него не крафтят), а на F5 — Storm's
  // без брони — сначала Hardened Diamond (main 0.5.136): «Дальше — Wise Dragon Armor», без выдуманной цепочки крафтов
  const s0 = roadmap(bare('mage', { 1: 5, 2: 5, 3: 5 }, 12, { mode: 'ironman' })).find(x => x.id === 'gear-starter-armor');
  assert.equal(s0.title, 'Первая боевая броня: начни с Hardened Diamond Armor');
  assert.match(s0.why, /Дальше — Wise Dragon Armor\./, s0.why);
  assert.doesNotMatch(s0.why, /по цепочке крафтов/, s0.why);
  const s = roadmap(bare('mage', { 1: 5, 2: 5, 3: 5 }, 12, { set: 'HARDENED_DIAMOND', mode: 'ironman' })).find(x => x.id === 'gear-starter-armor');
  assert.equal(s.title, 'Первая боевая броня: Hardened Diamond Armor → Wise Dragon Armor');
  assert.match(s.why, /Wise Dragon Armor — долгий дроп: на весь сет Wise Dragon Fragment ×240 \(падает с «Wise Ender Dragon»/, s.why);
  assert.doesNotMatch(s.why, /по цепочке крафтов/, s.why);
  const f5 = step(bare('mage', F5, 15, { mode: 'ironman' }));
  assert.equal(f5.title, 'Броня для данжей: начни с Wise Dragon Armor');
  assert.match(f5.why, /Wise Dragon Armor — долгий дроп/, f5.why);
});

test('лекарь на F4 со своим Necromancer Lord — путь живучести назван по нему', () => {
  // Н2: было «Универсальный ранний сет. Путь живучести (EHP).» — без слова, почему
  const s = step(bare('healer', { 1: 5, 2: 5, 3: 5, 4: 5 }, 15, { set: 'NECROMANCER_LORD' }));
  assert.equal(s.title, 'Броня для данжей: начни с Superior Dragon Armor');
  assert.match(s.why, /Путь живучести \(EHP\): у тебя есть Necromancer Lord Armor \(с F6\), до него — Superior Dragon Armor\./, s.why);
  assert.ok(s.how.some(h => /^Вместо Superior Dragon Armor подходит и Strong Dragon Armor/.test(h)), s.how.join(' / '));
  assert.match(getTranslator().tr(s.why), /Survivability \(EHP\) route: you have Necromancer Lord Armor \(from F6\), until then — Superior Dragon Armor\./, getTranslator().tr(s.why));
});
