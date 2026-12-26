// Malik: обычная вещь → Dungeon item. Факты — справочник (данные Hypixel: цена превращения и Catacombs превращённой вещи; вики Dungeon Items,
// Dungeoneering/Leveling Rewards, Essence): советы, план, карточка вещи и гайд называют цену, уровень и откуда взять Essence
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setCatalog } from '../src/plan/index.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { fromHypixel } from '../src/catalog/sources/hypixel.js';
import { GEAR_LADDERS, dungeonConversion, conversionOf, dungeonReqKind } from '../src/catalog/gear.js';
import { cataItemBonus } from '../src/catalog/buffs.js';
import { essenceBuyCata } from '../src/catalog/essence.js';
import { pieceBonus } from '../src/catalog/piece-bonus.js';
import { planItemUpgrades, essenceWall } from '../src/analysis/item-upgrades.js';
import { dungeonizeRules, ladderRules } from '../src/advisor/lib/rules/gear.js';
import { dungeonRules } from '../src/advisor/lib/rules/combat.js';
import { floorAccessoryPower } from '../src/catalog/armor.js';
import { itemPage } from '../src/wiki/item.js';
import { malikItems, partTag, cataLevelsView } from '../src/guides/dungeon-view.js';
import { buildGuide } from '../src/guides/index.js';
import { CLASS_GEAR, CLASS_PARTS } from '../src/guides/combat/data.js';

const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
// срез старше: превращения и Catacombs превращённой вещи — из данных Hypixel (resources/skyblock/items, 24.12.2026)
const conv = (id, essence, amount, cata) => Object.assign(cat.items[id], { dungeon: { conversion: { essence, amount } }, ...(cata ? { dungeonRequires: [{ type: 'catacombs', node: `catacombs:${cata}`, text: `Catacombs ${cata}` }] } : {}) });
const SETS = { OLD_DRAGON: 10, UNSTABLE_DRAGON: 10, YOUNG_DRAGON: 10, HOLY_DRAGON: 10, WISE_DRAGON: 12, STRONG_DRAGON: 12, PROTECTOR_DRAGON: 12 };
for (const [set, cata] of Object.entries(SETS)) SLOTS.forEach((s, i) => conv(`${set}_${s}`, 'DRAGON', [40, 70, 60, 35][i], cata));
SLOTS.forEach(s => conv(`HARDENED_DIAMOND_${s}`, 'DIAMOND', 10, 0));
conv('JUJU_SHORTBOW', 'DRAGON', 150, 15); conv('TERMINATOR', 'DRAGON', 300, 27); conv('YETI_SWORD', 'ICE', 100, 22); conv('MOSQUITO_BOW', 'SPIDER', 30, 13);
cat.items.REVENANT_SWORD.dungeonRequires = [{ type: 'catacombs', node: 'catacombs:12', text: 'Catacombs 12' }];
cat.sources['salvage:ESSENCE_DRAGON'] = { id: 'salvage:ESSENCE_DRAGON', kind: 'salvage', output: 'ESSENCE_DRAGON', places: ['Dungeon Hub', 'Draconic Altar'], inputs: [{ id: 'ENDER_MONOCLE', count: 1, essence: 5 }, { id: 'OLD_DRAGON_BOOTS', count: 1, essence: 20 }] };
cat.items.ENDER_MONOCLE = { id: 'ENDER_MONOCLE', name: 'Ender Monocle', sources: [], salvage: [{ essence: 'DRAGON', amount: 5 }] };
setCatalog(cat);

const setPrice = (set, each) => Object.fromEntries(SLOTS.map(s => [`${set}_${s}`, each]));
const PRICE = { ...setPrice('HARDENED_DIAMOND', 110e3), ...setPrice('STRONG_DRAGON', 6e5), ...setPrice('OLD_DRAGON', 5e5), ...setPrice('SUPERIOR_DRAGON', 10e6), ESSENCE_DRAGON: 5400, ENDER_MONOCLE: 24e3, ESSENCE_DIAMOND: 360, ESSENCE_ICE: 1200 };
const BUY = { ...PRICE, ENDER_MONOCLE: 159e3 };
const piece = (id, dungeon) => ({ id, name: cat.items[id]?.name || id, count: 1, lore: ['§7Health: §c+100', '', `§6§lLEGENDARY ${dungeon ? 'DUNGEON ' : ''}${/BOW$/.test(id) ? 'BOW' : /SWORD$/.test(id) ? 'SWORD' : id.split('_').pop()}`] });
const player = ({ cls = 'berserk', cata = 14, set = null, dungeon = false, own = [], essence = {}, mode = 'normal', purse = 5e6, floors = 3, combat = 30 } = {}) => ({
  gameMode: mode, purse, essence, skills: { combat: { name: 'Combat', level: combat } }, slayers: { enderman: { name: 'Enderman', level: 7 } }, pets: [],
  dungeons: { selectedClass: cls, catacombs: { level: cata }, classes: {}, floors: Object.fromEntries(Array.from({ length: floors }, (_, i) => [i + 1, 5])), masterFloors: {} },
  inv: { inventory: own.map(id => piece(id, dungeon)), armor: set ? SLOTS.map(s => piece(`${set}_${s}`, dungeon)) : [], equipment: [], wardrobeSets: [] },
});
const ctxOf = o => makeCtx(player(o), null, null, { price: id => PRICE[id] || 0, buyPrice: id => BUY[id] || 0, itemName: id => cat.items[id]?.name });
const malik = o => { let s = null; dungeonizeRules(ctxOf(o), x => { s = x; }); return s; };

test('справочник: цена превращения из данных Hypixel, уровень — у превращённой вещи; сет — сумма частей', () => {
  const facts = h => fromHypixel({ material: 'BOW', tier: 'EPIC', ...h });
  assert.deepEqual(facts({ id: 'JUJU_SHORTBOW', name: 'Juju Shortbow', dungeon_item_conversion_cost: { essence_type: 'DRAGON', amount: 150 } }).dungeon, { conversion: { essence: 'DRAGON', amount: 150 } });
  assert.deepEqual(facts({ id: 'ITEM_SPIRIT_BOW', name: 'Spirit Shortbow', dungeon_item: true }).dungeon, { item: true });
  assert.equal(facts({ id: 'ASPECT_OF_THE_END', name: 'Aspect of the End' }).dungeon, undefined);
  assert.deepEqual(dungeonConversion('JUJU_SHORTBOW', cat), { essence: 'DRAGON', amount: 150, cata: 15 });
  assert.deepEqual(conversionOf(SLOTS.map(s => `STRONG_DRAGON_${s}`), cat), { ids: SLOTS.map(s => `STRONG_DRAGON_${s}`), essence: 'DRAGON', amount: 205, cata: 12 });
  assert.equal(conversionOf(['ASPECT_OF_THE_END'], cat), null, 'Aspect of the End не превращают');
  assert.equal(dungeonReqKind(cat.items.JUJU_SHORTBOW), 'convert');
  assert.equal(dungeonReqKind(cat.items.REVENANT_SWORD), 'old');
  // вики Leveling Rewards: Catacombs 0 +10%, 14 +125%, 50 +485%
  assert.deepEqual([0, 7, 8, 14, 50, 60, null].map(cataItemBonus), [10, 55, 65, 125, 485, 485, 10]);
  // вики Essence, Trivia: Bazaar с Catacombs 20, кроме Forest и Fossil
  assert.deepEqual(['DRAGON', 'undead', 'FOREST', 'FOSSIL'].map(essenceBuyCata), [20, 20, 0, 0]);
});

test('карточка вещи: Catacombs — только превращённой; у оружия Zombie Slayer — только у старых копий', () => {
  const text = id => itemPage(id, cat).requires.filter(r => r.dungeon).map(r => r.text);
  assert.deepEqual(text('JUJU_SHORTBOW'), ['Catacombs 15 — в Dungeons, после превращения у Malik']);
  assert.deepEqual(text('REVENANT_SWORD'), ['Catacombs 12 — только у старых Dungeon item: превратить больше нельзя']);
});

test('прокачка вещи: шаг «Превратить в Dungeon item», звёзды за монеты — только с Catacombs 20', () => {
  const constants = { enchants: { enchants: {}, enchant_pools: [], enchants_xp_cost: {} }, reforgestones: {}, reforges: {}, essencecosts: { JUJU_SHORTBOW: { type: 'Dragon', 1: 30, 2: 60, 3: 90, 4: 120, 5: 150 } }, gemstonecosts: {}, misc: {} };
  const plan = (cata, dungeon = false, essence = {}) => {
    const member = { gameMode: 'normal', dungeonClass: 'archer', essence, dungeons: { catacombs: { level: cata }, floors: { 1: 3 }, masterFloors: {} } };
    const p = planItemUpgrades(piece('JUJU_SHORTBOW', dungeon), { constants, member, priceOf: id => PRICE[id] || 0, getItem: () => ({ id: 'JUJU_SHORTBOW', lore: ['§5§lEPIC BOW'] }) });
    return key => [...p.todo, ...p.done].find(s => s.key === key);
  };
  const at24 = plan(24)('dungeonize');
  assert.equal(at24.cost, 150 * PRICE.ESSENCE_DRAGON);
  assert.equal(at24.locked || null, null);
  assert.match(at24.why, /больше на 225% \(бонус Catacombs 24\)/);
  assert.match(plan(14)('dungeonize').locked, /требует Catacombs 15 \(сейчас 14\)/);
  assert.match(plan(16)('dungeonize').locked, /Dragon Essence на Bazaar продают с Catacombs 20 \(сейчас 16\).*нужно 150, есть 0/);
  assert.equal(plan(16, false, { DRAGON: 200 })('dungeonize').locked || null, null, 'своей Essence хватает');
  assert.equal(plan(24, true)('dungeonize').done, true, 'уже Dungeon item');
  assert.match(plan(16)('stars').locked, /с Catacombs 20/);
  assert.equal(plan(24)('stars').locked || null, null);
  // своей Essence хватает на часть звёзд: шаг открыт, а про остальные сказано
  const part = plan(16, true, { DRAGON: 100 })('stars');
  assert.equal(part.locked || null, null);
  assert.match(part.note, /с Catacombs 20/);
  assert.equal(essenceWall('FOREST', 100, { essence: {}, dungeons: { catacombs: { level: 0 } } }), null);
  assert.equal(essenceWall('DRAGON', 100, { gameMode: 'ironman', essence: {} }), null, 'без рынка монет в плане и так нет');
});

test('«Что делать»: преврати броню и оружие, в которых уже ходишь; Essence — купить, разобрать или добыть', () => {
  // Catacombs 23: Essence продают, 205 × 5 400
  const buy = malik({ cata: 23, set: 'STRONG_DRAGON' });
  assert.match(buy.title, /Преврати в Dungeon item: Strong Dragon Armor/);
  assert.equal(buy.cost, 205 * 5400);
  assert.match(buy.why, /на твоём 23-м это \+215%/);
  assert.match(buy.how.join('\n'), /Essence Crafting → Convert to Dungeon Items/);
  // Catacombs 14: купить нельзя — разобрать Ender Monocle, и цена честно названа ценой заявки
  const salvage = malik({ cata: 14, set: 'STRONG_DRAGON' });
  assert.equal(salvage.cost, 41 * 24e3);
  assert.match(salvage.how.join('\n'), /продают с Catacombs 20 \(у тебя 14\).*Salvage Items.*Ender Monocle ×41.*заявкой на Bazaar \(Create Buy Order\)/);
  // своей Essence хватает — монет не нужно
  const enough = malik({ cata: 14, set: 'STRONG_DRAGON', essence: { DRAGON: 300 } });
  assert.equal(enough.cost, undefined);
  assert.match(enough.how[0], /205 Dragon Essence \(своей хватает\) у Malik/);
  // часть Essence своя: цена — за недостающую, и сказано, сколько её. Двум вещам свои 60 дважды не засчитываем
  const part = malik({ cata: 23, set: 'STRONG_DRAGON', essence: { DRAGON: 60 } });
  assert.equal(part.cost, 145 * 5400);
  assert.match(part.how[0], /Strong Dragon Armor: 205 Dragon Essence \(докупить 145: ~783 тыс\.\) у Malik/);
  const two = malik({ cls: 'archer', cata: 23, set: 'UNSTABLE_DRAGON', own: ['JUJU_SHORTBOW'], essence: { DRAGON: 60 }, purse: 1e6 });
  assert.equal(two.cost, (205 + 150 - 60) * 5400);
  assert.match(two.how[0], /докупить 145/);
  assert.match(two.how[1], /Juju Shortbow: 150 Dragon Essence \(~810 тыс\.\)/);
  // Ironman: только добыть, шаг ниже
  const iron = malik({ cata: 14, set: 'STRONG_DRAGON', mode: 'ironman' });
  assert.ok(iron.priority < salvage.priority && !iron.cost);
  assert.match(malik({ cata: 14, set: 'STRONG_DRAGON', mode: 'ironman', essence: { DRAGON: 40 } }).how[0], /205 Dragon Essence \(есть 40\) у Malik/);
  assert.doesNotMatch(iron.how.join('\n'), /Bazaar|монет/);
});

test('шаг этажа: сначала Malik и Accessory Power по совету вики', () => {
  const floor = ({ ap = 0, ...o }) => { let s = null; dungeonRules(Object.assign(ctxOf(o), { acc: { calculatedMp: ap } }), x => { if (x.id === 'dungeon-cata') s = x; }); return s.how; };
  const how = floor({ cata: 24, set: 'STRONG_DRAGON', essence: { DRAGON: 60 }, floors: 6, ap: 150 });
  assert.equal(how[0], 'Сначала преврати в Dungeon item у Malik в Dungeon Hub: Strong Dragon Armor — 205 Dragon Essence (докупить 145: ~783 тыс.). На твоём Catacombs 24 это +225% к статам внутри Dungeons');
  assert.equal(how[1], 'Accessory Power у тебя 150, а вики советует на F7 около 700: добери аксессуары');
  assert.doesNotMatch(floor({ cata: 24, set: 'STRONG_DRAGON', dungeon: true, floors: 6, ap: 650 }).join('\n'), /Malik|Accessory Power/, 'готов: лишних строк нет');
  // Essence не купить и не на что: «сначала» было бы невыполнимо
  assert.match(floor({ cata: 14, set: 'STRONG_DRAGON', floors: 3, mode: 'ironman' })[0], /^Когда хватит Essence, преврати в Dungeon item у Malik/);
  assert.match(floor({ cata: 24, set: 'STRONG_DRAGON', floors: 6, purse: 5e5 })[0], /^Когда хватит Essence, преврати/);
  assert.match(floor({ cata: 14, set: 'STRONG_DRAGON', essence: { DRAGON: 205 }, floors: 3, mode: 'ironman' })[0], /^Сначала преврати/);
  // у F4 своего числа нет — называем то, что вики советует на F3
  assert.match(floor({ cata: 14, set: 'STRONG_DRAGON', dungeon: true, floors: 3, ap: 150 }).join('\n'), /вики советует уже на F3 около 300/);
  // аксессуары скрыты или их нет: не гадаем
  assert.doesNotMatch(floor({ cata: 24, set: 'STRONG_DRAGON', floors: 6 }).join('\n'), /Accessory Power/);
  assert.deepEqual([1, 4, 6, 7].map(f => floorAccessoryPower(f)), [{ at: 1, mp: 300 }, { at: 3, mp: 300 }, { at: 6, mp: 550 }, { at: 7, mp: 700 }]);
});

test('«Что делать»: рано, уже превращено, режим не пускает или вещь под замену — шага нет', () => {
  assert.equal(malik({ cata: 11, set: 'STRONG_DRAGON' }), null, 'Strong Dragon в Dungeons — с Catacombs 12');
  assert.equal(malik({ cata: 23, set: 'STRONG_DRAGON', dungeon: true }), null);
  assert.equal(malik({ cata: 14, set: 'STRONG_DRAGON', mode: 'island' }), null, 'Stranded: в Dungeon Hub не попасть');
  // Hardened Diamond — броня на первые забеги: только на свою Essence
  assert.equal(malik({ cata: 6, set: 'HARDENED_DIAMOND', essence: { DIAMOND: 10 }, purse: 1e6 }), null);
  assert.match(malik({ cata: 6, set: 'HARDENED_DIAMOND', essence: { DIAMOND: 40 }, purse: 1e6 }).title, /Hardened Diamond/);
  assert.equal(malik({ cata: 6, set: 'HARDENED_DIAMOND', essence: { DIAMOND: 40 }, purse: 5e6 }), null, 'на Strong Dragon уже хватает: в старый сет не вкладываемся');
  // лук раньше срока не превращаем: до Catacombs 15 его в Dungeons не возьмёшь
  const later = malik({ cls: 'archer', cata: 14, set: 'UNSTABLE_DRAGON', own: ['JUJU_SHORTBOW'] });
  assert.doesNotMatch(later.title, /Juju/);
  assert.match(later.how.join('\n'), /Juju Shortbow — с Catacombs 15 \(у тебя 14\)/);
});

test('совет купить сет: с какого Catacombs превратить; без рынка — уровень того сета, который совет выбрал', () => {
  const armor = (cls, o = {}) => { let s = null; ladderRules(ctxOf({ cls, cata: 7, floors: 1, purse: 3e6, ...o }), x => { s = x; }, { ladders: GEAR_LADDERS.ladders.filter(l => l.id === 'starter-armor') }); return s.how.join('\n'); };
  Object.assign(PRICE, setPrice('UNSTABLE_DRAGON', 44e4)); // цена ступени — самого дешёвого сета, и уровень тоже его: Unstable 10, Strong 12
  assert.match(armor(null), /Купить: Unstable Dragon Armor[^]*С Catacombs 10 \(у тебя 7\) преврати Unstable Dragon Armor/);
  assert.match(armor('berserk'), /С Catacombs 12 \(у тебя 7\) преврати Strong Dragon Armor/);
  assert.match(armor('tank'), /С Catacombs 10 \(у тебя 7\) преврати Old Dragon Armor в Dungeon item у Malik в Dungeon Hub: 205 Dragon Essence\./);
  // Ironman — Unstable Dragon Armor: её фрагменты падают и с Unstable Lost Adventurer в Catacombs, Strong — только со Strong Ender Dragon
  // (вики Lost Adventurer, Drops). Уровень — её, Catacombs 10, а не диапазон ступени «10–12»
  const iron = armor(null, { mode: 'ironman', set: 'HARDENED_DIAMOND', combat: 17 });
  assert.match(iron, /С Catacombs 10 \(у тебя 7\) преврати Unstable Dragon Armor/);
  assert.doesNotMatch(iron, /10–12|Strong \/ Unstable/);
});

test('гайд Dungeons: что и за сколько превращать — по классу; Mending и Vitality у шлемов хилера и танка', () => {
  cat.items.REAPER_MASK = { id: 'REAPER_MASK', name: 'Reaper Mask', sources: [] };
  conv('REAPER_MASK', 'UNDEAD', 500, 24);
  Object.assign(cat.items.REAPER_MASK, { stats: { health: 150, defense: 100, vitality: 60, mending: 60 }, stars: [[], [], [], [], []] });
  cat.items.ESSENCE_DRAGON ||= { id: 'ESSENCE_DRAGON', name: 'Dragon Essence' };
  cat.items.ESSENCE_UNDEAD ||= { id: 'ESSENCE_UNDEAD', name: 'Undead Essence' };
  const rows = malikItems(cat, CLASS_GEAR.tank, CLASS_PARTS.tank).map(x => `${x.name}: ${x.tag}`);
  assert.deepEqual(rows, ['Old Dragon Armor: Catacombs 10 · 205 Dragon Essence', 'Reaper Mask: Catacombs 24 · 500 Undead Essence', 'Terminator: Catacombs 27 · 300 Dragon Essence']);
  assert.deepEqual(malikItems(null, CLASS_GEAR.tank), []);
  // патч 10.06.2026: Vitality на Dungeon item звёздами не растёт, Mending растёт (вики Vitality, Mending)
  assert.equal(partTag(cat.items.REAPER_MASK), 'Mending 60, Vitality 60, после Malik с 5 звёздами в Dungeons Mending 90');
  const crown = { kind: 'armor', effects: ['Grants +80 Mending and Vitality while in Dungeons.'] };
  assert.deepEqual(pieceBonus(crown), { inDungeons: { mending: 80, vitality: 80 } });
  assert.equal(partTag({ labels: { piece: pieceBonus(crown) }, stats: { health: 270 } }), 'Mending 80, Vitality 80 в Dungeons');
  assert.equal(partTag({ labels: { piece: pieceBonus(crown) }, stats: { health: 270 }, dungeon: {}, stars: [[], [], [], [], []] }), 'Mending 80, Vitality 80 в Dungeons, с 5 звёздами Mending 120');
  assert.deepEqual(pieceBonus({ kind: 'armor', effects: ['Grants +50 Mending while in Dungeons.'] }), { inDungeons: { mending: 50 } });
  // танку — Reaper Mask после превращения; хилеру — Mender Fedora и Mender Crown: Mending у них больше
  assert.match(CLASS_GEAR.tank.armorHint, /Reaper Mask.*Malik/);
  assert.ok(CLASS_PARTS.tank.includes('REAPER_MASK'));
  assert.match(CLASS_GEAR.healer.armorHint, /Mender Fedora.*Mender Crown.*больше, чем у Reaper Mask/);
  assert.deepEqual(CLASS_PARTS.healer, ['MENDER_FEDORA', 'MENDER_CROWN']);
});

test('гайд Dungeons, «Что делать дальше»: Malik раньше этажа, опыт — на самом высоком пройденном этаже', () => {
  const guide = o => buildGuide('dungeons', player(o), { acc: { calculatedMp: o.ap || 0 } }, { catalog: cat, priceOf: id => PRICE[id] || 0, buyPriceOf: id => BUY[id] || 0, itemName: id => cat.items[id]?.name }).next;
  const next = guide({ cata: 23, set: 'STRONG_DRAGON', floors: 6, purse: 5e6, ap: 150 });
  assert.match(next[0].title, /^Преврати в Dungeon item: Strong Dragon Armor/);
  const floor = next.find(x => /^Дойди до F7: сейчас лучший этаж F6/.test(x.title));
  assert.match(floor.why, /Accessory Power у тебя 150, а вики советует на F7 около 700/);
  // F7 открыт, но не пройден: советовать на нём S+ рано
  assert.match(next.find(x => /^Catacombs 23 → 24/.test(x.title)).why, /Быстрее всего — F6 на S\+/);
  assert.ok(!guide({ cata: 23, set: 'STRONG_DRAGON', dungeon: true, floors: 6 }).some(x => /Преврати/.test(x.title)));
});

test('гайд Dungeons, уровни Catacombs: у вещи с двумя условиями названы оба', () => {
  const mini = { items: { SPIRIT_MASK: { id: 'SPIRIT_MASK', name: 'Spirit Mask', requires: [{ type: 'catacombs', node: 'catacombs:15' }, { type: 'floor', node: 'floor:M4' }] }, JUJU_SHORTBOW: { id: 'JUJU_SHORTBOW', name: 'Juju Shortbow' } },
    edges: ['SPIRIT_MASK', 'JUJU_SHORTBOW'].map(id => ({ type: 'requires', from: 'catacombs:15', to: `item:${id}` })) };
  assert.deepEqual(cataLevelsView({ catalog: mini, m: {} }, { cata: 10 }).items[0].facts, [['Носить', 'Spirit Mask (ещё победа на M4), Juju Shortbow']]);
});
