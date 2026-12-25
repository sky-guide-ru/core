import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGuide } from '../src/guides/index.js';
import { buildRoadmap, buildProgressMap } from '../src/advisor/index.js';
import { getTranslator } from '../i18n/lang.js';
import { dungeonLoadout, witherFamily } from '../src/advisor/lib/loadouts.js';
import { ownercatMember, PRICES } from './fixtures/ownercat.js';

const deps = { priceOf: id => PRICES[id] || 0 };
const it = (id, extra = {}) => ({ id, name: id, rarity: 'LEGENDARY', recomb: false, hpb: 10, stars: 5, enchants: {}, lore: ['§6§lLEGENDARY DUNGEON ARMOR'], count: 1, ...extra });
const farm = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => it(`FERMENTO_${s}`, { lore: ['§6§lLEGENDARY'] }));
// Как у OwnerCat: надета фермерская броня, в слоте 5 — смешанный сет Wither
const mixed = [it('POWER_WITHER_HELMET'), it('SPEED_WITHER_CHESTPLATE'), it('POWER_WITHER_LEGGINGS'), it('WISE_WITHER_BOOTS')];

function member() {
  const m = ownercatMember();
  m.dungeons = { ...m.dungeons, selectedClass: 'archer', catacombs: { level: 27, xpCurrent: 1, xpForNext: 2 }, floors: { 7: 8 }, masterFloors: {} };
  m.inv = { ...m.inv, armor: farm, wardrobeSets: [
    { slot: 1, names: ['farming'], equipped: true, items: farm },
    { slot: 4, names: [], equipped: false, items: [it('SHADOW_ASSASSIN_HELMET'), null, null, null] },
    { slot: 5, names: [], equipped: false, items: mixed },
  ] };
  // inv.wardrobe намеренно не заполняем: сеты должны читаться прямо из слотов гардероба
  return m;
}

test('сеты: части Necron/Maxor/Storm/Wither — одно семейство Wither, плащ и очки — нет', () => {
  assert.equal(witherFamily('POWER_WITHER_HELMET'), 'POWER_WITHER');
  assert.equal(witherFamily('WITHER_BOOTS'), 'WITHER');
  assert.equal(witherFamily('WITHER_CLOAK'), null);
  assert.equal(witherFamily('WITHER_GOGGLES'), null);
  const lo = dungeonLoadout(member());
  assert.equal(lo.slot, 5);
  assert.equal(lo.wither, 4);
  assert.ok(lo.witherborn && lo.mixed);
});

test('данжи: смешанный сет из гардероба — «прокачай свой сет», а не «Necron 2/4, Maxor 1/4»', () => {
  const g = buildGuide('dungeons', member(), {}, deps);
  const all = JSON.stringify(g);
  assert.doesNotMatch(all, /Necron's Armor 2\/4|Maxor's Armor 1\/4/);
  const titles = g.next.map(n => n.title).join(' | ');
  assert.match(titles, /Прокачай свой сет Wither — слот гардероба 5 \(Necron \+ Maxor \+ Storm\)/);
  // Storm-ботинки лучнику лучше переделать в Necron's (вики Wither Armor: Precursor Relic), бонус сохранится
  assert.match(titles, /Necron's Armor: переделай ботинки Storm/);
  const table = g.sections.find(s => s.title.startsWith('Твой сет'));
  assert.equal(table.rows.length, 4);
  assert.match(g.sections.find(s => s.title === 'Как быстрее качать Catacombs').text[1], /Witherborn 4\/4 активен/);
});

test('данжи: частей Wither хватает, но они в разных местах — собрать в один слот', () => {
  const m = member();
  m.inv.wardrobeSets[2].items = [mixed[0], mixed[1], null, null];
  m.inv.wardrobe = m.inv.wardrobeSets.flatMap(s => s.items); // как в parse/profile.js
  m.inv.enderChest = [mixed[2], mixed[3]];
  const g = buildGuide('dungeons', m, {}, deps);
  assert.match(g.next.map(n => n.title).join(' | '), /Собери 4 части Wither в один слот гардероба/);
});

test('данжи: Reaper Mask и три части Goldor\'s — так и носят; берсерку в целой Goldor\'s Armor — переделать её в Necron\'s', () => {
  const worn = (cls, items) => {
    const m = member();
    m.dungeons.selectedClass = cls; m.inv.wardrobeSets = [{ slot: 1, names: [], equipped: true, items }]; m.inv.armor = items;
    m.inv.enderChest = [it('TANK_WITHER_HELMET')];
    return buildGuide('dungeons', m, {}, deps).next.map(n => n.title).join(' | ');
  };
  const goldor = ['CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => it(`TANK_WITHER_${s}`));
  assert.doesNotMatch(worn('tank', [it('REAPER_MASK'), ...goldor]), /Собери 4 части Wither|переделай/);
  assert.match(worn('berserk', [it('TANK_WITHER_HELMET'), ...goldor]), /Для класса «Berserk» лучше Necron's Armor: переделай в неё свою Goldor's Armor/);
});

test('«Что делать»: смешанный Wither считается полученным тиром брони для данжей', () => {
  const steps = buildRoadmap(member(), null, null, { price: id => PRICES[id] || 0 });
  const s = steps.find(x => x.id === 'gear-dungeon-armor');
  assert.ok(!s, `не должно быть шага «купи Necron»: ${s?.title}`);
  const up = steps.find(x => x.id === 'gear-upgrades');
  if (up) assert.ok(up.how.some(l => /WITHER/.test(l) || /Necron|Maxor|Wither/.test(l)), up.how.join('\n'));
});

test('Kuudra: части разных тиров одного семейства складываются в сет', () => {
  const m = member();
  m.crimson = { ...m.crimson, faction: 'barbarians', barbarianRep: 3500, kuudra: { basic: 5, hot: 3, burning: 1, fiery: 0, infernal: 0 } };
  m.dungeons.selectedClass = 'berserk';
  m.inv.inventory = [it('HOT_CRIMSON_HELMET'), it('BURNING_CRIMSON_CHESTPLATE'), it('HOT_CRIMSON_LEGGINGS'), it('HOT_CRIMSON_BOOTS')];
  const g = buildGuide('kuudra', m, {}, deps);
  assert.doesNotMatch(g.next.map(n => n.title).join(' | '), /Собери полный сет/);
});

test('советчик ИИ: сводка знает про смешанный Wither в гардеробе и не даёт советовать покупку сета', async () => {
  const { buildDigest } = await import('../src/live-advisor/lib/digest.js');
  const m = member();
  const d = buildDigest(m, buildRoadmap(m, deps), {});
  assert.match(d, /Wardrobe:.*слот гардероба 5: POWER_WITHER_HELMET/);
  assert.match(d, /Сет для данжей: слот гардероба 5: 4\/4 частей Wither вперемешку \(Necron \+ Maxor \+ Storm\)/);
  assert.match(d, /НЕ советуй покупать Wither-броню с нуля/);
  assert.match(d, /Под класс archer хуже подходят: ботинки Storm/);
});

test('данжи до F7: «быстрее всего» — свой открытый этаж, броня Wither не следующий шаг, данж-предметы — сначала те, что можно носить', () => {
  const m = ownercatMember();
  m.dungeons = { ...m.dungeons, selectedClass: 'mage', catacombs: { level: 15, xpCurrent: 1, xpForNext: 2 }, floors: { 0: 3, 1: 10, 2: 10, 3: 10, 4: 10, 5: 3 }, masterFloors: {}, classes: {} };
  m.inv = { ...m.inv, armor: [], wardrobeSets: [], wardrobe: [] };
  const prices = { SPIRIT_MASK: 80e6, BONZO_MASK: 7e5, ASPECT_OF_THE_VOID: 7e6, WITHER_CLOAK: 2e6, ICE_SPRAY_WAND: 4e6, INFINITE_SPIRIT_LEAP: 57e6, SPIRIT_LEAP: 1100 };
  const g = buildGuide('dungeons', m, {}, { priceOf: id => prices[id] || 0 });
  const titles = g.next.map(n => n.title).join(' | ');
  const cata = g.next.find(n => /^Catacombs 15/.test(n.title));
  assert.match(cata.why, /Быстрее всего — F5 на S\+/); // F6 пускает с Catacombs 19
  assert.doesNotMatch(titles, /Броня Wither для класса/);
  // Wither Cloak Sword — после победы на F7, Ice Spray Wand — с Catacombs 20 (требования вещей): дешёвые, но не первыми;
  // у Spirit Leap — сам Spirit Leap за ~1 тыс., а не InfiniLeap
  const ess = g.next.find(n => /^Добери данж-предметы/.test(n.title)).title;
  assert.match(ess, /^Добери данж-предметы: (Spirit Leap|SPIRIT_LEAP), (Bonzo's Mask|BONZO_MASK), (Aspect of the Void|ASPECT_OF_THE_VOID)/, ess);
  assert.doesNotMatch(ess, /Wither Cloak|WITHER_CLOAK|Ice Spray|ICE_SPRAY|InfiniLeap|INFINITE/, ess);
  // F6 и Catacombs 24 без победы на F7: броню Wither ещё не надеть — шага нет
  m.dungeons = { ...m.dungeons, catacombs: { level: 24, xpCurrent: 1, xpForNext: 2 }, floors: { ...m.dungeons.floors, 6: 2 } };
  assert.doesNotMatch(buildGuide('dungeons', m, {}, { priceOf: id => prices[id] || 0 }).next.map(n => n.title).join(' | '), /Броня Wither для класса/);
  // Catacombs 0 без пройденных этажей: открыт только Entrance
  m.dungeons = { ...m.dungeons, catacombs: { level: 0, xpCurrent: 1, xpForNext: 2 }, floors: {} };
  const c0 = buildGuide('dungeons', m, {}, { priceOf: () => 0 }).next.find(n => /^Catacombs 0/.test(n.title));
  assert.match(c0.why, /Быстрее всего — Entrance на S\+/);
});

// маг с надетым Shadow Assassin ✪5 (фикстура) и без него: план, карта и английская версия
const withoutSA = m => {
  const strip = o => (Array.isArray(o) ? o.map(x => (x && typeof x.id === 'string' && /^SHADOW_ASSASSIN_/.test(x.id) ? null : strip(x)))
    : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, strip(v)])) : o);
  return { ...m, inv: strip(m.inv) };
};
const mageAt = (floors, cata, extra = {}) => {
  const m = ownercatMember();
  m.dungeons = { ...m.dungeons, selectedClass: 'mage', catacombs: { level: cata, xpCurrent: 1, xpForNext: 2 }, floors, masterFloors: {} };
  return Object.assign(m, extra);
};
const armorStep = m => buildRoadmap(m, null, null, { price: id => PRICES[id] || 1000 }).find(x => x.id === 'gear-dungeon-armor');
const F5 = { 1: 5, 2: 5, 3: 5, 4: 5, 5: 5 }, F6 = { ...F5, 6: 2 };

test('«Что делать»: маг в Shadow Assassin — сет не засчитан (магу урон даёт Intelligence): Shadow Assassin → Wise Dragon, после F7 → Storm\'s, карта говорит то же', () => {
  for (const [floors, cata, mode] of [[F5, 15], [F5, 15, 'ironman'], [F6, 22]]) {
    const m = mageAt(floors, cata, mode ? { gameMode: mode } : {});
    const s = armorStep(m);
    assert.ok(s, 'шаг брони для данжей есть');
    assert.match(s.title, /^Броня для данжей: Shadow Assassin Armor → Wise Dragon Armor$/, s.title);
    assert.doesNotMatch(s.title + s.why + s.how.join(' '), /начни с|Superior Dragon|Necromancer Lord|Necron/, s.title);
    // сет другой роли не предлагаем продать: он нужен Berserk и Archer
    assert.ok(!s.how.some(h => /Старое снаряжение/.test(h)), s.how.join(' / '));
    const map = JSON.stringify(buildProgressMap(m, null, null, { price: id => PRICES[id] || 1000 }));
    assert.match(map, /"id":"ladder:dungeon-armor"[^}]*"detail":"Shadow Assassin Armor → Wise Dragon Armor/);
  }
  // после F7 — сразу броня Wither мага, под его именем
  const f7 = armorStep(mageAt({ ...F6, 7: 1 }, 30));
  assert.match(f7.title, /^Броня для данжей: Shadow Assassin Armor → Storm's Armor$/, f7.title);
});

test('«Что делать»: броня для данжей по пути класса (справочник armor-facts classes): магу — Wise Dragon до F7, танку — Necromancer Lord, лучнику — Shadow Assassin', () => {
  // у мага своего сета на F5–F6 нет: Necromancer Lord даёт живучесть, но не урон (вики Right-Click Mage Guide)
  const s = armorStep(withoutSA(mageAt(F6, 22)));
  assert.match(s.title, /начни с Wise Dragon Armor/, s.title);
  assert.match(getTranslator().tr(s.why), /^Armor for your class, until F7\./, getTranslator().tr(s.why));
  const tank = withoutSA(mageAt(F6, 22)); tank.dungeons.selectedClass = 'tank';
  assert.match(armorStep(tank).title, /начни с Necromancer Lord Armor/);
  // до F6 магу — его ранний сет (Wise Dragon), а не Superior Dragon
  assert.match(armorStep(withoutSA(mageAt(F5, 15))).title, /начни с Wise Dragon Armor/);
  const arch = withoutSA(mageAt(F6, 22)); arch.dungeons.selectedClass = 'archer';
  const s2 = armorStep(arch);
  assert.ok(s2, 'шаг брони для данжей у лучника есть');
  assert.doesNotMatch(s2.title, /Necromancer Lord|Wise Dragon/, s2.title);
  // лучник в Shadow Assassin: это его сет с F5, дальше Necron's Armor
  const arch2 = mageAt(F6, 22); arch2.dungeons.selectedClass = 'archer';
  assert.match(armorStep(arch2).title, /^Броня для данжей: Shadow Assassin Armor → Necron's Armor/);
});

test('«Подтяни отстающие классы»: этажи — те, что игрок уже проходит, без F5–F7 и M1 для новичка', () => {
  const m = ownercatMember();
  m.dungeons = { ...m.dungeons, selectedClass: 'mage', catacombs: { level: 20, xpCurrent: 1, xpForNext: 2 }, floors: { 1: 5, 2: 5, 3: 5, 4: 2 }, masterFloors: {},
    classes: { mage: { name: 'Mage', level: 20 }, healer: { name: 'Healer', level: 2 }, tank: { name: 'Tank', level: 3 } }, classAverage: 5 };
  const s = buildRoadmap(m, null, null, { price: () => 1000 }).find(x => x.id === 'dungeon-classes');
  assert.ok(s, 'шаг про классы есть');
  assert.match(s.how[0], /до F4/);
  assert.doesNotMatch(s.how.join(' '), /F5–F7|M1/);
});
