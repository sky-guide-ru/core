// Оружие классов в Dungeons: своё для класса, по силам (требования вещи, этаж) и по карману — в советах, в плане и в гайде.
// Пути — справочник (gear-ladders.json, вики Tutorial: Archer, Berserk, Right-Click Mage Guide); цены ниже — порядок величин AH 24.12.2026
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setCatalog, planView } from '../src/plan/index.js';
import { itemPath } from '../src/plan/feasible.js';
import { CONTROL_PROFILES } from '../src/catalog/control-profiles.js';
import { bossCollectionSources } from '../src/catalog/piece-bonus.js';
import { obtainHint } from '../src/lib/npc-shop.js';
import { waysFor } from '../src/wiki/ways.js';
import { dungeonRules } from '../src/advisor/lib/rules/combat.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { GEAR_LADDERS, isClassWeapon, scrollsFor } from '../src/catalog/gear.js';
import { chestRank } from '../src/catalog/obtain-index.js';
import { CLASS_GEAR_FACTS, classWeaponPath, ACCESSORY_POWER_FACTS } from '../src/catalog/armor.js';
import { npcTrade } from '../src/catalog/price.js';
import { ladderRules, weaponRoute, weaponLock, weaponSkips, weaponNext, replacedSets, firstWeaponLine } from '../src/advisor/lib/rules/gear.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
cat.nodes['npc:OPHELIA_NPC'].title = 'Ophelia'; // в срезе у NPC только остров
setCatalog(cat);
const PRICE = {
  CLEAVER: 8e3, SUPER_CLEAVER: 208e3, HYPER_CLEAVER: 1.5e6, GIANT_CLEAVER: 6.5e6, FLOWER_OF_TRUTH: 2.2e6, BOUQUET_OF_LIES: 14.7e6, GIANTS_SWORD: 41e6, DARK_CLAYMORE: 180e6, TERMINATOR: 360e6,
  MACHINE_GUN_BOW: 50e3, ITEM_SPIRIT_BOW: 2.8e6, JUJU_SHORTBOW: 13e6, MOSQUITO_BOW: 38.5e6,
  CRYPT_DREADLORD_SWORD: 5e3, BONZO_STAFF: 2.6e6, BAT_WAND: 9.9e6, YETI_SWORD: 11.4e6, HYPERION: 493e6, IMPLOSION_SCROLL: 164e6, SHADOW_WARP_SCROLL: 167e6, WITHER_SHIELD_SCROLL: 160e6,
};
const WEAPONS = GEAR_LADDERS.ladders.filter(isClassWeapon);
const player = ({ cls = 'berserk', f = 0, m = 0, cata = 0, own = [], mode = 'normal', slayers = {}, combat = 30, purse = 0 } = {}) => ({
  gameMode: mode, purse, skills: { combat: { name: 'Combat', level: combat } },
  dungeons: { selectedClass: cls, catacombs: { level: cata }, classes: {}, floors: Object.fromEntries(Array.from({ length: f }, (_, i) => [i + 1, 5])), masterFloors: Object.fromEntries(Array.from({ length: m }, (_, i) => [i + 1, 3])) },
  slayers: Object.fromEntries(Object.entries(slayers).map(([k, level]) => [k, { name: k, level }])), pets: [],
  inv: { inventory: own.map(id => ({ id, name: id, count: 1, lore: [] })), armor: [], equipment: [], wardrobeSets: [] },
});
const ctxOf = o => makeCtx(player(o), null, null, { price: id => PRICE[id] || 0, itemName: id => cat.items[id]?.name });
const steps = (o, opt) => { const out = []; ladderRules(ctxOf(o), s => out.push(s), { ladders: WEAPONS, ...opt }); return out; };
const step = (o, opt) => { const all = steps(o, opt); assert.ok(all.length <= 1, all.map(s => s.id).join()); return all[0] || null; };

test('справочник: у каждого класса свой путь оружия, вещи пути есть в игре', () => {
  for (const cls of Object.keys(CLASS_GEAR_FACTS)) {
    const path = classWeaponPath(cls);
    assert.ok(path.length >= 4, `${cls}: ${path}`);
    assert.equal(new Set(path).size, path.length, `${cls}: повтор`);
    for (const id of path) assert.ok(cat.items[id]?.sources?.length, `${cls}: ${id} не добыть`);
  }
  assert.equal(classWeaponPath('archer').at(-1), 'TERMINATOR');
  assert.equal(classWeaponPath('mage').at(-1), 'HYPERION');
  // танку Terminator вики ставит выше Astraea (Tutorial: Tank_Guide), она — на той же ступени
  assert.equal(classWeaponPath('tank').at(-1), 'TERMINATOR');
  assert.equal(classWeaponPath('tank').at(-2), 'ASTRAEA');
  // своя вещь ступени важнее первой по списку: лучник с Mosquito Shortbow не видит на её месте Juju
  assert.ok(classWeaponPath('archer', id => id === 'MOSQUITO_BOW').includes('MOSQUITO_BOW'));
});

test('путь — по классу; танку и хилеру — тот, где они прошли дальше; без Dungeons — никакого', () => {
  const route = o => weaponRoute(ctxOf(o));
  assert.equal(route({ cls: 'archer', f: 1 }), 'dungeon-archer-weapon');
  assert.equal(route({ cls: 'mage', f: 1, own: ['TERMINATOR'] }), 'dungeon-mage-weapon');
  assert.equal(route({ cls: 'tank', f: 1 }), 'dungeon-melee-weapon');
  assert.equal(route({ cls: 'healer', f: 7, cata: 24, own: ['YETI_SWORD'] }), 'dungeon-mage-weapon');
  assert.equal(route({ cls: 'berserk', f: 0, cata: 0 }), null);
});

test('Ophelia дешевле аукциона: Super Cleaver — Cleaver и 80 тыс., дальше — прошлый меч и доплата', () => {
  const s = step({ f: 1, purse: 1e6 });
  assert.match(s.title, /начни с Super Cleaver/);
  assert.equal(s.cost, 88e3);
  assert.equal(s.npc, true);
  assert.match(s.how[0], /У Ophelia.*Cleaver \(8 тыс\.\) → Super Cleaver \(\+80 тыс\.\), всего ~88 тыс\.; готовый на Auction House ~208 тыс/);
  // свой Hyper Cleaver уходит в обмен: доплата 5 млн, и продать его нельзя
  const g = step({ f: 6, cata: 24, own: ['HYPER_CLEAVER'], purse: 6e6 });
  assert.match(g.title, /Hyper Cleaver → Giant Cleaver/);
  assert.equal(g.cost, 5e6);
  assert.ok(!g.how.some(x => /можно продать/.test(x)), g.how.join('\n'));
  const t = npcTrade('GIANT_CLEAVER', cat, { own: id => id === 'HYPER_CLEAVER', price: id => PRICE[id] || 0 });
  assert.deepEqual([t.cost, t.own], [5e6, ['HYPER_CLEAVER']]);
});

test('берсерк: оружие по этажу и по деньгам, Giant\'s Sword за 41 млн не советуется', () => {
  // F3 ещё не пройден: Hyper Cleaver — следующий, но сначала этаж
  const locked = step({ f: 2, cata: 10, own: ['SUPER_CLEAVER'], purse: 2e6 });
  assert.match(locked.title, /Super Cleaver → Hyper Cleaver/);
  assert.match(locked.why, /Сначала пройди F3/);
  // F1 — рано: до F3 ещё два этажа
  assert.equal(step({ f: 1, cata: 5, own: ['SUPER_CLEAVER'], purse: 2e6 }), null);
  assert.match(step({ f: 6, cata: 24, purse: 1e6 }).title, /начни с Hyper Cleaver/);
  const rich = step({ f: 6, cata: 24, purse: 50e6 });
  assert.match(rich.title, /начни с Bouquet of Lies/);
  assert.ok(!steps({ f: 6, cata: 24, purse: 50e6 }).some(s => /Giant's Sword/.test(JSON.stringify(s))));
  // Terminator — после Bouquet и только с Enderman 7 и Catacombs 27
  assert.equal(weaponLock(ctxOf({ f: 7, cata: 30, slayers: { enderman: 5 } }), { ids: ['TERMINATOR'] }), 'slayer-enderman');
  assert.match(step({ f: 7, cata: 30, own: ['BOUQUET_OF_LIES'], slayers: { enderman: 7 }, purse: 400e6 }).title, /Bouquet of Lies → Terminator/);
});

test('лучник и маг: свои ступени, требования слеера и Catacombs учтены', () => {
  assert.match(step({ cls: 'archer', f: 5, cata: 20, slayers: { enderman: 5 }, purse: 20e6 }).title, /Juju Shortbow/);
  assert.match(step({ cls: 'archer', f: 5, cata: 20, slayers: { enderman: 2 }, purse: 20e6 }).title, /Spirit Shortbow/);
  assert.match(step({ cls: 'mage', f: 4, cata: 17, purse: 12e6 }).title, /Spirit Sceptre/);
  assert.match(step({ cls: 'mage', f: 6, cata: 24, own: ['BAT_WAND'], purse: 20e6 }).title, /Spirit Sceptre → Yeti Sword/);
  // Yeti Sword после превращения в Dungeon item требует Catacombs 22: до него маг ждёт
  assert.equal(step({ cls: 'mage', f: 5, cata: 20, own: ['BAT_WAND'], purse: 20e6 }), null);
  const h = step({ cls: 'mage', f: 7, cata: 30, own: ['YETI_SWORD'], purse: 1.2e9 });
  assert.match(h.title, /Hyperion/);
  // без трёх свитков у Hyperion нет Wither Impact: цена шага — меч и свитки, старое оружие продают после них
  assert.equal(h.cost, 984e6);
  assert.match(h.why, /вместе со свитками ~984 млн/);
  assert.ok(h.how.some(x => /Wither Impact появляется только с тремя свитками вместе: Implosion.*Shadow Warp.*Wither Shield/.test(x)), h.how.join('\n'));
  assert.ok(h.how.some(x => /Yeti Sword\) можно продать, когда соберёшь все свитки/.test(x)), h.how.join('\n'));
  // хватает на меч, но не на свитки — это ещё не покупка
  const half = step({ cls: 'mage', f: 7, cata: 30, own: ['YETI_SWORD'], purse: 495e6 });
  assert.ok(half.cost > 495e6 && /нужно накопить|вместе со свитками/.test(half.why), half.why);
});

test('Juju Shortbow и Terminator: вики не советует их без Accessory Power', () => {
  const get = (ap, o) => { let s = null; ladderRules(Object.assign(ctxOf(o), { acc: { calculatedMp: ap } }), x => { s = x; }, { ladders: WEAPONS }); return s; };
  const how = (ap, o) => get(ap, o).how.join('\n');
  const juju = { cls: 'archer', f: 5, cata: 20, slayers: { enderman: 5 }, own: ['ITEM_SPIRIT_BOW'], purse: 20e6 };
  // не хватает намного — сначала аксессуары, и сам шаг ниже остальных
  const far = get(150, juju);
  assert.match(far.how[0], /^Сначала Accessory Power 450 \(у тебя 150\)/);
  assert.match(far.why, /Сначала добери Accessory Power 450 \(у тебя 150\)/);
  assert.ok(far.priority < get(450, juju).priority - 15, `${far.priority}`);
  // а без лука — тот, которому Accessory Power не нужен
  assert.match(get(150, { ...juju, own: [] }).title, /начни с Spirit Shortbow/);
  assert.match(how(420, juju), /Вики советует Juju Shortbow с Accessory Power от 450, у тебя 420: добери аксессуары/);
  assert.doesNotMatch(how(450, juju) + how(0, juju), /Accessory Power/, 'хватает или неизвестно — строки нет');
  assert.match(how(800, { cls: 'archer', f: 7, cata: 28, slayers: { enderman: 7 }, own: ['JUJU_SHORTBOW'], purse: 400e6 }), /Сначала Accessory Power 1\s000 \(у тебя 800\)/);
  for (const id of Object.keys(ACCESSORY_POWER_FACTS.weapons)) assert.ok(WEAPONS.some(l => l.tiers.some(t => t.ids.includes(id))), `${id}: нет на пути оружия`);
});

test('без рынка — только то, что продаёт NPC или можно добыть; Stranded в Dungeons не пускает', () => {
  const s = step({ f: 3, cata: 14, mode: 'ironman', own: ['SUPER_CLEAVER'], purse: 1e6 });
  assert.match(s.title, /Super Cleaver → Hyper Cleaver/);
  assert.equal(s.cost, 800e3);
  assert.ok(!/Auction House/.test(s.how.join(' ')));
  assert.equal(weaponNext(ctxOf({ f: 3, cata: 14, mode: 'island' })), null);
});

test('своё оружие — часть следующего: Flower of Truth ведёт к Bouquet of Lies, а не к Giant Cleaver', () => {
  Object.assign(PRICE, { FEL_ROSE: 840e3 });
  const craft = 12 * 840e3; // Flower of Truth уже есть — платят только за Fel Rose
  const s = step({ f: 6, cata: 24, own: ['HYPER_CLEAVER', 'FLOWER_OF_TRUTH'], purse: 6e6 });
  assert.match(s.title, /→ Bouquet of Lies$/);
  assert.equal(s.cost, craft);
  assert.match(s.how[0], /^Скрафтить: Bouquet of Lies — Fel Rose ×12, Flower of Truth \(есть\)/);
  // у кого её нет: Giant Cleaver по карману — он, а путь через Flower of Truth назван рядом
  const g = step({ f: 6, cata: 24, own: ['HYPER_CLEAVER'], purse: 6e6 });
  assert.match(g.title, /→ Giant Cleaver$/);
  assert.ok(g.how.some(x => /^Другой путь: сейчас Flower of Truth \(~2,2 млн\), а потом из этого оружия скрафтить Bouquet of Lies \(ещё ~10,08 млн\)/.test(x)), g.how.join('\n'));
  // копит на Bouquet — первой купить его часть
  const wait = step({ f: 6, cata: 24, own: ['GIANT_CLEAVER'], purse: 3e6 });
  assert.ok(wait.how.some(x => /^Пока копишь: Flower of Truth \(~2,2 млн\) — потом из этого оружия скрафтишь Bouquet of Lies/.test(x)), wait.how.join('\n'));
  delete PRICE.FEL_ROSE;
});

test('Astraea и другие клинки Necron: цена — вместе с тремя свитками, свои свитки не покупают', () => {
  assert.deepEqual([scrollsFor('ASTRAEA').length, scrollsFor('TERMINATOR').length], [3, 0]);
  Object.assign(PRICE, { ASTRAEA: 510e6 });
  const tank = { cls: 'tank', f: 7, cata: 30, own: ['BOUQUET_OF_LIES'], purse: 700e6 };
  // Terminator танку закрыт (Enderman Slayer 7) — остаётся Astraea, и на неё со свитками не хватает
  const a = step({ ...tank, slayers: { enderman: 5 } });
  assert.match(a.title, /→ Astraea$/);
  assert.equal(a.cost, 1001e6);
  assert.match(a.why, /вместе со свитками ~1 млрд/);
  assert.equal(step({ ...tank, slayers: { enderman: 5 }, own: ['BOUQUET_OF_LIES', 'IMPLOSION_SCROLL'] }).cost, 1001e6 - 164e6);
  const t = step({ ...tank, slayers: { enderman: 7 } });
  assert.match(t.title, /→ Terminator$/);
  assert.ok(t.how.some(x => /^Или Astraea \(~1 млрд вместе со свитками\)/.test(x)), t.how.join('\n'));
  delete PRICE.ASTRAEA;
});

test('что будет дальше: причина названа — деньги или Accessory Power; привязанное к аккаунту оружие не «продать»', () => {
  const get = (ap, o) => { let s = null; ladderRules(Object.assign(ctxOf(o), { acc: { calculatedMp: ap } }), x => { s = x; }, { ladders: WEAPONS }); return s; };
  const o = { cls: 'archer', f: 4, cata: 15, slayers: { enderman: 5 }, own: ['MACHINE_GUN_BOW'], purse: 15e6 };
  assert.match(get(43, o).why, /Дальше — Juju Shortbow \(~13 млн\), когда наберёшь Accessory Power 450 \(у тебя 43\)/);
  assert.match(get(43, { ...o, purse: 5e6 }).why, /Дальше — Juju Shortbow \(~13 млн\), когда хватит денег и наберёшь Accessory Power 450/);
  // Dragon Shortbow — soulbound (справочник, noSell): строки «можно продать» нет
  const old = { cls: 'archer', f: 4, cata: 14, own: ['DRAGON_SHORTBOW'], purse: 5e6 }, line = () => step(old).how.some(x => /^Старое снаряжение \(Dragon Shortbow\)/.test(x));
  const card = cat.items.DRAGON_SHORTBOW = { id: 'DRAGON_SHORTBOW', name: 'Dragon Shortbow', category: 'BOW', sources: [] };
  assert.ok(line());
  card.noSell = 'soulbound';
  assert.ok(!line());
  delete cat.items.DRAGON_SHORTBOW;
});

test('платный сундук: забеги считаются на все штуки, Bedrock Chest — только на S+', () => {
  const x = ctxOf({ cls: 'mage', mode: 'ironman', f: 4, cata: 17, purse: 3e6 });
  const path = (item, n) => itemPath(x, item, { market: false, style: 'mix', price: () => 0, liquid: 3e6 }, 0, new Set(), n);
  const wing = cat.items.SPIRIT_WING.sources.map(s => cat.sources[s]).find(s => s.where === 'floor:F4');
  const one = Math.max(...[wing.chance, ...(wing.chests || []).map(c => c.chance)].filter(Boolean));
  // Spirit Sceptre крафтят из трёх Spirit Wing: 41 забег на одно — это 123 на все
  const r = path('BAT_WAND');
  assert.equal(r.kind, 'odds');
  assert.match(r.reason, new RegExp(`Spirit Wing: шанс .* за забег .*: в среднем около ${Math.round(3 / one)} забегов на 3 шт\\.`));
  assert.deepEqual([chestRank('Bedrock Chest', 'floor:F5'), chestRank('Bedrock Chest', 'floor:F7'), chestRank('Bedrock Chest', 'floor:M7'), chestRank('Obsidian Chest', 'floor:F4'), chestRank('Obsidian Chest', 'floor:F7'), chestRank('Diamond Chest', 'floor:F3')], ['S+', 'S+', '', 'S', '', '']);
});

test('план не показывает оружие чужого класса и то, что ниже цели', () => {
  const skip = weaponSkips(ctxOf({ cls: 'mage', f: 4, cata: 17, purse: 12e6 }));
  for (const id of ['GIANT_CLEAVER', 'BOUQUET_OF_LIES', 'TERMINATOR', 'BONZO_STAFF']) assert.ok(skip.has(id), id);
  for (const id of ['BAT_WAND', 'YETI_SWORD', 'HYPERION']) assert.ok(!skip.has(id), id);
  // первый меч — новичку; кто ходит в Dungeons, копит на оружие класса, а Aspect of the End стоил бы ему всех денег
  assert.ok(!weaponSkips(ctxOf({ combat: 8, purse: 5e5 })).has('ASPECT_OF_THE_END'));
  assert.ok(weaponSkips(ctxOf({ f: 1, cata: 6, purse: 4e5 })).has('ASPECT_OF_THE_END'));
});

test('гайд Dungeons: тот же шаг и «где взять»; закрытое слеером — словами, что его откроет', () => {
  const n = weaponNext(ctxOf({ f: 6, cata: 24, own: ['HYPER_CLEAVER'], purse: 6e6 }));
  assert.equal(n.id, 'GIANT_CLEAVER');
  assert.match(n.where, /У Ophelia/);
  const w = weaponNext(ctxOf({ f: 7, cata: 30, own: ['BOUQUET_OF_LIES'], slayers: { enderman: 5 }, purse: 6e6 }));
  assert.equal(w.step, null);
  assert.match(w.text, /Enderman.* 7 \(у тебя 5\)/);
});

test('в оружие, которое советы велят сменить, не вкладываемся', () => {
  assert.ok(replacedSets(ctxOf({ f: 6, cata: 24, own: ['HYPER_CLEAVER'], purse: 6e6 })).has('HYPER_CLEAVER'));
  assert.ok(!replacedSets(ctxOf({ f: 6, cata: 24, own: ['HYPER_CLEAVER'], purse: 1e6 })).has('HYPER_CLEAVER'), 'на Giant Cleaver ещё копить');
});

test('первый вход в Dungeons: Super Cleaver у Ophelia — без требований, пока оружия классов нет', () => {
  const say = o => firstWeaponLine(ctxOf(o));
  assert.match(say({ combat: 17, purse: 2e5 }), /^Меч на первые забеги — Super Cleaver, требований у него нет\. У Ophelia.*всего ~88 тыс\.; готовый на Auction House/);
  assert.match(say({ cls: 'mage', mode: 'ironman', combat: 17 }), /всего ~88 тыс\.$/); // без рынка цены аукциона нет
  assert.match(say({ own: ['HYPER_CLEAVER'] }), /Super Cleaver/); // Hyper Cleaver до F3 в руки не взять
  assert.equal(say({ own: ['SUPER_CLEAVER'] }), '');
  assert.equal(say({ cls: 'archer', own: ['ASPECT_OF_THE_DRAGON'] }), ''); // с ней уже ходят
  // и строка стоит в самом шаге, пока ни один этаж не пройден
  const how = o => { const out = []; dungeonRules(ctxOf(o), s => out.push(s)); return out.find(s => s.id === 'dungeon-cata').how.join('\n'); };
  assert.match(how({ combat: 17, purse: 2e5 }), /Начни с Entrance[^]*Меч на первые забеги — Super Cleaver/);
  assert.doesNotMatch(how({ f: 1, cata: 2, combat: 17, purse: 2e5 }), /Меч на первые забеги/);
});

test('Boss Collection: вещь из сундука отдают и наверняка — за победы над боссом, один раз', () => {
  const c = structuredClone(cat), src = bossCollectionSources(new Map(Object.entries(c.items)));
  assert.deepEqual(src.filter(s => ['BONZO_STAFF', 'ITEM_SPIRIT_BOW', 'LIVID_DAGGER', 'LAST_BREATH'].includes(s.output)).map(s => [s.output, s.where, s.tier, s.kills]),
    [['BONZO_STAFF', 'floor:F1', 4, 150], ['ITEM_SPIRIT_BOW', 'floor:F4', 3, 150], ['LIVID_DAGGER', 'floor:F5', 3, 150], ['LAST_BREATH', 'floor:F5', 5, 500]]);
  for (const s of src) assert.ok(c.items[s.output].sources.some(id => c.sources[id].kind === 'boss_collection'), `${s.output}: награды Boss Collection нет в срезе справочника`);
  c.nodes['mob:LIVID_BOSS'] = { id: 'mob:LIVID_BOSS', kind: 'mob', name: 'Livid' };
  for (const s of Object.values(c.sources)) if (s.output === 'LIVID_DAGGER' && s.kind === 'dungeon_chest') s.by = 'LIVID_BOSS';
  assert.match(obtainHint(new Map([['LIVID_DAGGER', { name: 'Livid Dagger' }]]), 'LIVID_DAGGER', { gameMode: 'ironman', cat: c }).text,
    /на F5: шанс 1,05% за забег на S\+, сундук стоит 7 млн монет.*; наверняка — за 150 побед над Livid \(Boss Collection\), один раз$/);
  assert.match(waysFor('LIVID_DAGGER', c).at(-1).text, /^150 побед над Livid \(F5\)\. Награда Boss Collection: забрать можно один раз\.$/);
  // по силам ли: считаем, сколько побед осталось
  setCatalog(c);
  const path = kills => { const x = ctxOf({ mode: 'ironman', f: 5, cata: 22 }); x.m.dungeons.bossKills = { 5: kills }; return itemPath(x, 'LIVID_DAGGER', { market: false, style: 'mix', price: () => 0, liquid: 8e6 }); };
  assert.deepEqual([path(120).ok, path(20).ok, path(20).kind], [true, false, 'odds']);
  setCatalog(cat);
});

test('«Путь»: оружие класса, которое можно взять сейчас, стоит перед этажом; на которое копить — после', () => {
  const order = (own, purse) => {
    const m = CONTROL_PROFILES.find(p => p.id === 'mid').member();
    m.dungeons = { ...m.dungeons, selectedClass: 'berserk', floors: { 0: 5, 1: 5, 2: 5, 3: 5, 4: 5, 5: 5, 6: 5 }, catacombs: { ...m.dungeons.catacombs, level: 24 } };
    m.inv = { ...m.inv, inventory: own.map(id => ({ id, name: id, count: 1, lore: [] })) };
    m.purse = purse; m.bank = 0; m.personalBank = 0; if (m.banking) m.banking.balance = 0;
    const ids = planView(makeCtx(m, null, null, { price: id => PRICE[id] || 0, itemName: id => cat.items[id]?.name }), { focus: 'combat', max: 60 }).now.map(s => s.id);
    return [ids.findIndex(id => /CLEAVER|BOUQUET/.test(id)), ids.indexOf('floor:F7')];
  };
  const [w, f] = order(['HYPER_CLEAVER'], 7e6);
  assert.ok(w >= 0 && w < f, `Giant Cleaver ${w}, F7 ${f}`);
  const [w2, f2] = order(['GIANT_CLEAVER'], 1e6);
  assert.ok(f2 >= 0 && (w2 < 0 || w2 > f2), `Bouquet за 14,7 млн при 1 млн: ${w2}, F7 ${f2}`);
});
