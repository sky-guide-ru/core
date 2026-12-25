// Броня для Dungeons по частям: подходящие вещи игрока остаются, цена и список — только за недостающие, свои части Wither уходят в крафт.
// Статы частей — справочник (данные Hypixel, сборка 24.12.2026); цены — порядок величин
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setCatalog, MILESTONES } from '../src/plan/index.js';
import { setCost } from '../src/plan/feasible.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { GEAR_LADDERS } from '../src/catalog/gear.js';
import { CLASS_GEAR } from '../src/guides/combat/data.js';
import { ladderRules, armorNext, setNeeds, classLadder, ladderState } from '../src/advisor/lib/rules/gear.js';
import { getTranslator } from '../i18n/lang.js';

const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'], KEYS = ['health', 'defense', 'strength', 'critical_damage', 'intelligence'];
const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
const NATIVE = { item: true }, DRAGON = { conversion: { essence: 'DRAGON', amount: 50 } };
const STATS = {
  SHADOW_ASSASSIN: ['Shadow Assassin', NATIVE, [160, 70, 25, 25, 0], [240, 110, 25, 25, 0], [210, 95, 25, 25, 0], [125, 55, 25, 25, 0]],
  STRONG_DRAGON: ['Strong Dragon', DRAGON, [70, 110, 25, 0, 0], [120, 160, 25, 0, 0], [100, 140, 25, 0, 0], [60, 90, 25, 0, 0]],
  OLD_DRAGON: ['Old Dragon', DRAGON, [90, 110, 0, 0, 0], [150, 160, 0, 0, 0], [130, 140, 0, 0, 0], [80, 90, 0, 0, 0]],
  NECROMANCER_LORD: ['Necromancer Lord', NATIVE, [200, 160, 0, 0, 15], [300, 250, 0, 0, 10], [250, 220, 0, 0, 10], [180, 150, 0, 0, 10]],
  POWER_WITHER: ["Necron's", NATIVE, [180, 100, 40, 30, 30], [260, 140, 40, 30, 10], [230, 125, 40, 30, 10], [145, 85, 40, 30, 10]],
  SPEED_WITHER: ["Maxor's", NATIVE, [180, 80, 0, 45, 15], [260, 120, 0, 45, 10], [230, 105, 0, 45, 10], [145, 65, 0, 45, 10]],
  TANK_WITHER: ["Goldor's", NATIVE, [210, 180, 0, 0, 30], [310, 275, 0, 0, 20], [260, 240, 0, 0, 20], [190, 165, 0, 0, 20]],
  WISE_DRAGON: ['Wise Dragon', DRAGON, [70, 110, 0, 0, 125], [120, 160, 0, 0, 75], [100, 140, 0, 0, 75], [60, 90, 0, 0, 75]],
  WISE_WITHER: ["Storm's", NATIVE, [180, 80, 0, 0, 400], [260, 120, 0, 0, 250], [230, 105, 0, 0, 250], [145, 65, 0, 0, 250]],
  WITHER: ['Wither', NATIVE, [200, 100, 0, 0, 30], [300, 250, 0, 0, 10], [250, 220, 0, 0, 10], [180, 150, 0, 0, 10]],
};
const WORD = { HELMET: 'Helmet', CHESTPLATE: 'Chestplate', LEGGINGS: 'Leggings', BOOTS: 'Boots' };
for (const [set, [name, dungeon, ...rows]] of Object.entries(STATS)) SLOTS.forEach((sl, i) => {
  const id = `${set}_${sl}`;
  cat.items[id] = { ...(cat.items[id] || { id, sources: [], requires: [{ type: 'floor', node: 'floor:F7', text: 'Catacombs Floor VII' }] }), name: `${name} ${WORD[sl]}`, category: sl, dungeon, stats: Object.fromEntries(KEYS.map((k, n) => [k, rows[i][n]]).filter(([, v]) => v)) };
});
// вики Berserk Guide: шлем сета Necron's меняют на Diamond Necron Head; Tank Guide: шлем танка — Reaper Mask
Object.assign(cat.items, {
  DIAMOND_NECRON_HEAD: { id: 'DIAMOND_NECRON_HEAD', name: 'Diamond Necron Head', category: 'HELMET', sources: [], dungeon: NATIVE, stats: { health: 220, defense: 80, strength: 40 }, labels: { piece: { doubleFloor: 7 } } },
  REAPER_MASK: { id: 'REAPER_MASK', name: 'Reaper Mask', category: 'HELMET', sources: [], dungeon: { conversion: { essence: 'UNDEAD', amount: 500 } }, dungeonRequires: [{ type: 'catacombs', node: 'catacombs:24', text: 'Catacombs 24' }],
    stats: { health: 150, defense: 100, intelligence: 100, mending: 60, vitality: 60 } },
});
setCatalog(cat);

const set = (id, each) => Object.fromEntries(SLOTS.map(s => [`${id}_${s}`, each]));
const PRICE = { ...set('STRONG_DRAGON', 680e3), ...set('OLD_DRAGON', 430e3), ...set('SHADOW_ASSASSIN', 2e6), SHADOW_ASSASSIN_CHESTPLATE: 3e6, ...set('NECROMANCER_LORD', 2.8e6), ...set('POWER_WITHER', 14e6), ...set('TANK_WITHER', 5.6e6),
  ...set('WISE_DRAGON', 1.1e6), ...set('WISE_WITHER', 23e6), ...set('WITHER', 2e6), GIANT_FRAGMENT_DIAMOND: 1.2e6, GIANT_FRAGMENT_BOULDER: 200e3, GIANT_FRAGMENT_LASER: 2.2e6 };
// plain — вещи, которые Malik ещё не превратил: в строке типа нет слова DUNGEON
const player = ({ cls = 'berserk', f = 5, cata = 20, wear = [], plain = [], purse = 60e6, mode = 'normal' } = {}) => ({
  gameMode: mode, purse, skills: { combat: { name: 'Combat', level: 30 } }, slayers: { zombie: { name: 'zombie', level: 7 } }, pets: [],
  dungeons: { selectedClass: cls, catacombs: { level: cata }, classes: {}, floors: Object.fromEntries(Array.from({ length: f + 1 }, (_, i) => [i, 5])), masterFloors: {} },
  inv: { inventory: [], armor: wear.map(id => ({ id, name: cat.items[id].name, count: 1, lore: plain.includes(id) ? [`§6§lLEGENDARY ${cat.items[id].category}`] : [] })), equipment: [], wardrobeSets: [] },
});
const ctxOf = o => makeCtx(player(o), null, null, { price: id => PRICE[id] || 0, itemName: id => cat.items[id]?.name });
const step = o => { let s = null; ladderRules(ctxOf(o), x => { s = x; }, { ladders: GEAR_LADDERS.ladders.filter(l => l.id === 'dungeon-armor') }); return s; };
const ids = (id, ...slots) => slots.map(s => `${id}_${s}`);
const HALF = [...ids('STRONG_DRAGON', 'HELMET', 'CHESTPLATE'), ...ids('SHADOW_ASSASSIN', 'LEGGINGS', 'BOOTS')];

test('две части Shadow Assassin уже есть: «добери Helmet и Chestplate», и цена только за них', () => {
  const s = step({ wear: HALF });
  assert.equal(s.title, 'Броня для данжей: добери Shadow Assassin Helmet и Chestplate');
  assert.deepEqual(s.items, ids('SHADOW_ASSASSIN', 'HELMET', 'CHESTPLATE'));
  assert.equal(s.cost, 5e6);
  assert.match(s.how.join('\n'), /Купить: Shadow Assassin Helmet и Chestplate — ~5 млн/);
  assert.match(s.how.join('\n'), /Остальное у тебя уже подходит: Shadow Assassin Leggings и Boots/);
  assert.match(s.how.join('\n'), /Старое снаряжение \(Strong Dragon Helmet и Chestplate\) можно продать/);
  assert.equal(getTranslator().tr(s.title), 'Armor for Dungeons: get the Shadow Assassin Helmet and Chestplate');
});

test('цена цели в «Пути» — та же, что у шага: без своих частей', () => {
  const ctx = ctxOf({ wear: HALF }), goal = ids('SHADOW_ASSASSIN', ...SLOTS);
  assert.deepEqual(setNeeds(ctx, goal), ids('SHADOW_ASSASSIN', 'HELMET', 'CHESTPLATE'));
  assert.equal(setCost(ctx, MILESTONES['item:SHADOW_ASSASSIN_HELMET'], id => PRICE[id] || 0), 5e6);
  // цель из частей разных сетов — просто без своих
  assert.deepEqual(setNeeds(ctx, ['SHADOW_ASSASSIN_LEGGINGS', 'REAPER_MASK']), ['REAPER_MASK']);
});

test('после F7: Diamond Necron Head, две части Necron\'s и Maxor\'s Boots закрывают последнюю ступень — вики советует так и носить', () => {
  const wear = ['DIAMOND_NECRON_HEAD', ...ids('POWER_WITHER', 'CHESTPLATE', 'LEGGINGS'), 'SPEED_WITHER_BOOTS'];
  assert.equal(step({ f: 7, cata: 28, wear }), null);
  const ctx = ctxOf({ f: 7, cata: 28, wear }), l = classLadder(ctx, GEAR_LADDERS.ladders.find(x => x.id === 'dungeon-armor'));
  assert.equal(ladderState(ctx, l).best, l.tiers.length - 1);
});

test('свои части Wither уходят в крафт Necron\'s: в цене — только фрагменты, продавать Wither нельзя', () => {
  const s = step({ f: 7, cata: 28, wear: [...ids('SHADOW_ASSASSIN', 'HELMET', 'BOOTS'), ...ids('WITHER', 'CHESTPLATE', 'LEGGINGS')] });
  assert.match(s.title, /Necron's/);
  assert.match(s.how.join('\n'), /В крафт идёт твоя броня: Wither Chestplate и Leggings\. Не продавай её/);
  assert.doesNotMatch(s.how.join('\n'), /Старое снаряжение[^\n]*Wither (Chestplate|Leggings)/);
  // 4 части: по 8 Giant Fragment (9,6 млн) у каждой и ещё Wither Helmet и Boots, которых у игрока нет
  assert.equal(s.cost, 4 * 8 * 1.2e6 + 2 * 2e6);
});

test('целая обычная Wither: берсерку — докрафтить Necron\'s, танку — Goldor\'s, а не купить сет ступенью ниже', () => {
  const wear = ids('WITHER', ...SLOTS);
  const b = step({ f: 7, cata: 28, wear });
  assert.equal(b.title, "Броня для данжей: Wither Armor → Necron's Armor");
  assert.equal(b.cost, 4 * 8 * 1.2e6);
  assert.match(b.how.join('\n'), /В крафт идёт твоя броня: Wither Armor\. Не продавай её/);
  const t = step({ cls: 'tank', f: 7, cata: 28, wear });
  assert.equal(t.title, "Броня для данжей: Wither Armor → Goldor's Armor");
  assert.equal(t.cost, 4 * 8 * 200e3);
});

test('маг копит на Storm\'s: пока — Wise Dragon Armor, а своя обычная Wither — основа будущего крафта, её не продают', () => {
  const s = step({ cls: 'mage', f: 7, cata: 26, wear: ids('WITHER', 'CHESTPLATE', 'LEGGINGS'), purse: 10e6 });
  assert.match(s.title, /Wise Dragon Armor$/);
  assert.match(s.why, /Дальше — Storm's Armor \(~74,4 млн\), когда хватит денег/); // 32 Giant Fragment и две недостающие части Wither
  assert.match(s.how.join('\n'), /Wither Chestplate и Leggings не продавай: это основа для крафта Storm's Armor/);
  assert.doesNotMatch(s.how.join('\n'), /Старое снаряжение/);
  // деньги есть — крафт из неё же
  const rich = step({ cls: 'mage', f: 7, cata: 26, wear: ids('WITHER', ...SLOTS), purse: 90e6 });
  assert.equal(rich.title, "Броня для данжей: Wither Armor → Storm's Armor");
  assert.equal(rich.cost, 4 * 8 * 2.2e6);
});

test('танк: Reaper Mask остаётся вместо шлема сета, а сет для зачистки не продаётся', () => {
  const s = step({ cls: 'tank', f: 7, cata: 28, wear: ['REAPER_MASK', ...ids('NECROMANCER_LORD', 'CHESTPLATE', 'LEGGINGS', 'BOOTS')] });
  assert.match(s.title, /Goldor's/);
  assert.ok(!s.items.includes('TANK_WITHER_HELMET'), s.items.join());
  assert.match(s.how.join('\n'), /Reaper Mask/);
  const clear = step({ cls: 'tank', f: 6, cata: 24, wear: ids('SHADOW_ASSASSIN', ...SLOTS) });
  assert.equal(clear.title, 'Броня для данжей: Shadow Assassin Armor → Necromancer Lord Armor');
  assert.match(clear.how.join('\n'), /Shadow Assassin Armor оставь для зачистки/);
});

test('обычная Reaper Mask до Catacombs 24 внутри Dungeons слабая: место в сете за шлемом сета, а маску — не продавать', () => {
  const wear = ['REAPER_MASK', ...ids('OLD_DRAGON', 'CHESTPLATE', 'LEGGINGS', 'BOOTS')];
  const at = cata => step({ cls: 'tank', f: 6, cata, wear, plain: ['REAPER_MASK'] }), early = at(22), ready = at(24);
  assert.deepEqual(early.items, ids('NECROMANCER_LORD', ...SLOTS));
  assert.match(early.how.join('\n'), /Reaper Mask не продавай: с Catacombs 24 \(у тебя 22\) преврати эту вещь у Malik/);
  assert.deepEqual(ready.items, ids('NECROMANCER_LORD', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'));
  assert.match(ready.how.join('\n'), /Reaper Mask не меняй/);
});

test('слабая четвёртая часть: «добери …» с ценой и приростом — когда она по карману и заметно сильнее', () => {
  const three = ids('NECROMANCER_LORD', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'), title = o => step({ cls: 'tank', f: 6, cata: 24, ...o })?.title || '';
  const s = step({ cls: 'tank', f: 6, cata: 24, wear: ['OLD_DRAGON_HELMET', ...three] });
  assert.equal(s.title, 'Броня для данжей: добери Necromancer Lord Helmet');
  assert.equal(s.cost, 2.8e6);
  assert.match(s.why, /Три части уже на месте, слабая — Old Dragon Helmet\. С новой: Health \+110, Defense \+50\. Цена сейчас ~2,8 млн/);
  // ради одного шлема четверть всех денег не тратят, а на пустое место — сколько есть
  assert.doesNotMatch(title({ wear: ['OLD_DRAGON_HELMET', ...three], purse: 10e6 }), /добери/);
  assert.match(title({ wear: three, purse: 3e6 }), /добери Necromancer Lord Helmet/);
  // Bonzo's Mask и Reaper Mask надевают нарочно
  assert.doesNotMatch(title({ wear: ['REAPER_MASK', ...three] }), /добери Necromancer Lord Helmet/);
});

test('гайд Dungeons берёт шаг брони из советов: та же вещь, цена один раз', () => {
  const o = { wear: HALF }, s = step(o), g = armorNext(ctxOf(o));
  assert.deepEqual([g.title, g.items, g.cost], [s.title, s.items, s.cost]);
  assert.match(g.why, /~5 млн/);
  assert.equal(g.way, '', 'купить на аукционе — и так ясно');
  const made = armorNext(ctxOf({ f: 7, cata: 28, wear: ids('WITHER', ...SLOTS) }));
  assert.match(made.way, /^Скрафтить: Necron's Armor — материалы ~38,4 млн/);
  assert.doesNotMatch(made.why, /Цена сейчас/, 'цену уже называет строка «где взять»');
  assert.equal(armorNext(ctxOf({ mode: 'island' })), null, 'на Stranded в Dungeons не попасть');
});

test('гайд Dungeons берёт отдельные части класса из справочника', () => {
  assert.match(CLASS_GEAR.archer.armorHint, /Maxor's Boots/);
  assert.match(CLASS_GEAR.tank.armorHint, /Reaper Mask/);
});
