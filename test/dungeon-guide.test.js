// Гайд Dungeons и советы рядом с ним: какой этаж откроет следующий уровень Catacombs, где фармить опыт, что надеть на Equipment под роль,
// и цена в валюте NPC. Факты — справочник (FLOOR_REQ и MASTER_REQ — вики Catacombs/Floors; Spring Boots — Bingo, 150 Bingo Points)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setCatalog } from '../src/plan/index.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { buildGuide } from '../src/guides/index.js';
import { equipNextStep } from '../src/guides/equipment.js';
import { cataLevelsView, essentialsView } from '../src/guides/dungeon-view.js';
import { dungeonRules } from '../src/advisor/lib/rules/combat.js';
import { ladderRules } from '../src/advisor/lib/rules/gear.js';
import { GEAR_LADDERS, isClassWeapon } from '../src/catalog/gear.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
// статы Equipment из сундуков Dungeons — данные Hypixel (сборка 24.12.2026)
for (const [id, name, stats, floor] of [['BALLOON_SNAKE', 'Balloon Snake', { health: 10, intelligence: 10 }, 1], ['ADAPTIVE_BELT', 'Adaptive Belt', { strength: 5, health: 10, defense: 5 }, 2], ['SHADOW_ASSASSIN_CLOAK', 'Shadow Assassin Cloak', { strength: 20, walk_speed: 3 }, 5],
  ['BONE_NECKLACE', 'Bone Necklace', { defense: 35, critical_chance: 3 }, 4]]) {
  cat.items[id] = { ...(cat.items[id] || { id, name, sources: [] }), stats, dungeon: { item: true }, requires: [{ type: 'floor', node: `floor:F${floor}`, text: `Catacombs Floor ${floor}` }] };
}
setCatalog(cat);

const floorsTo = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, 5]));
const player = ({ cls = 'berserk', cata = 14, f = 4, m = 0, purse = 10e6, own = [] } = {}) => ({
  gameMode: 'normal', purse, skills: { combat: { name: 'Combat', level: 35 } }, slayers: {}, pets: [],
  dungeons: { selectedClass: cls, catacombs: { level: cata, progress: 0.4, xpCurrent: 400, xpForNext: 1000 }, classes: {}, floors: floorsTo(f), masterFloors: floorsTo(m) },
  inv: { inventory: own.map(id => ({ id, name: cat.items[id]?.name || id, count: 1, lore: [] })), armor: [], equipment: [], wardrobeSets: [] },
});
const nb = s => String(s).replace(/\s/g, ' ');
const guide = o => buildGuide('dungeons', player(o), {}, { catalog: cat, priceOf: () => 0, buyPriceOf: () => 0, itemName: id => cat.items[id]?.name });
const gate = o => guide(o).next.find(x => /^Catacombs \d+ → \d+/.test(x.title));

test('«откроет …»: до победы на F7 — обычный этаж, после неё — Master Mode; прошлый этаж не пройден — сказано', () => {
  assert.equal(gate({ cata: 9, f: 4 }).title, 'Catacombs 9 → 14: откроет F5');
  assert.doesNotMatch(gate({ cata: 9, f: 4 }).why, /Ещё нужна победа/);
  assert.match(gate({ cata: 12, f: 3 }).why, /Ещё нужна победа на F4\./);
  assert.equal(gate({ cata: 23, f: 6 }).title, 'Catacombs 23 → 24: откроет F7');
  assert.equal(gate({ cata: 27, f: 7, m: 2 }).title, 'Catacombs 27 → 28: откроет M3');
  assert.match(gate({ cata: 30, f: 7, m: 3 }).why, /Ещё нужна победа на M4\. Быстрее всего — M3 на S\+/);
});

test('совет «Качай Catacombs»: лучший опыт — на самом высоком пройденном этаже, а не на открытом, который ещё рано', () => {
  const how = o => { const out = []; dungeonRules(makeCtx(player(o), null, null, { price: () => 0 }), s => out.push(s)); return out.find(s => s.id === 'dungeon-cata').how.join('\n'); };
  assert.match(how({ cata: 31, f: 7, m: 3 }), /Лучший опыт сейчас: M3 на S\+/);
  assert.match(how({ cata: 29, f: 7, m: 2 }), /Лучший опыт сейчас: F7 на S\+/);
});

test('уровни Catacombs: этаж назван один раз, даже если условий у него два', () => {
  const mini = { items: {}, edges: [{ type: 'requires', from: 'catacombs:14', to: 'floor:F5' }, { type: 'requires', from: 'catacombs:14', to: 'floor:F5' }] };
  const v = cataLevelsView({ catalog: mini, m: {} }, { cata: 10 });
  assert.equal(JSON.stringify(v).match(/F5/g).length, 1, JSON.stringify(v));
});

test('полезные вещи: рядом с ценой аукциона — сколько стоит у NPC за свою валюту', () => {
  const mini = { items: { SPRING_BOOTS: { id: 'SPRING_BOOTS', name: 'Spring Boots', sources: ['b'] }, SKYBLOCK_BINGO_POINT: { id: 'SKYBLOCK_BINGO_POINT', name: 'Bingo Point' }, INFINITE_SPIRIT_LEAP: { id: 'INFINITE_SPIRIT_LEAP', name: 'Infinileap', sources: ['m'] }, ESSENCE_WITHER: { id: 'ESSENCE_WITHER', name: 'Wither Essence' } },
    nodes: { 'npc:BINGO_NPC': { title: 'Bingo (NPC)' }, 'npc:MALIK_NPC': { title: 'Malik' } },
    sources: { b: { kind: 'npc_shop', by: 'BINGO_NPC', coins: 0, inputs: [{ id: 'SKYBLOCK_BINGO_POINT', count: 150 }] }, m: { kind: 'npc_shop', by: 'MALIK_NPC', coins: 0, inputs: [{ id: 'ESSENCE_WITHER', count: 25000 }] } } };
  setCatalog(mini);
  const facts = (id, price, has = () => false) => essentialsView({ catalog: mini, m: {}, has, price: () => price, name: x => x, items: new Map(), adv: { market: true } }, [{ id, hint: '' }]).items[0].facts?.map(x => x.map(nb));
  assert.deepEqual(facts('SPRING_BOOTS', 420e6), [['Цена', '~420 млн'], ['У NPC Bingo', '150 Bingo Points']]);
  assert.deepEqual(facts('INFINITE_SPIRIT_LEAP', 0), [['У NPC Malik', '25 000× Wither Essence']]);
  assert.equal(facts('SPRING_BOOTS', 420e6, () => true), undefined, 'есть — цена не нужна');
  setCatalog(cat);
});

test('Equipment для Dungeons: берсерку — вещь с Strength или Crit Damage, а не самая дешёвая; магу и танку — своя', () => {
  const prices = { BALLOON_SNAKE: 120e3, ADAPTIVE_BELT: 399e3, SHADOW_ASSASSIN_CLOAK: 1.6e6, BONE_NECKLACE: 9.1e6, STARRED_BONE_NECKLACE: 20e6, STARRED_SHADOW_ASSASSIN_CLOAK: 20e6, STARRED_ADAPTIVE_BELT: 20e6 };
  const row = (cls, liquid = 10e6, { worn = [], chest = [] } = {}) => {
    const m = player({ cls, f: 5, cata: 20 }), it = id => ({ id, name: cat.items[id].name, count: 1, lore: [] });
    m.inv.equipment = worn.map(it);
    return equipNextStep({ m, owned: new Map(chest.map(id => [id, [{ ...it(id), where: 'Ender Chest' }]])), items: null, catalog: cat, adv: { market: true, liquid }, price: id => prices[id] || 0, name: id => cat.items[id]?.name || id }, 'dungeons');
  };
  const step = (...a) => row(...a)?.item;
  assert.equal(step('berserk'), 'ADAPTIVE_BELT', 'самая дешёвая из полезных роли');
  assert.equal(step('mage'), 'BALLOON_SNAKE');
  assert.equal(step('berserk', 1e6), 'BALLOON_SNAKE', 'на полезную не хватает — что по карману');
  // танку и лекарю Balloon Snake — только до Bone Necklace (вики, Tank и Healer Guide): сначала пояс, который останется
  for (const cls of ['tank', 'healer']) assert.equal(step(cls), 'ADAPTIVE_BELT', cls);
  const snake = row('tank', 10e6, { worn: ['ADAPTIVE_BELT', 'SHADOW_ASSASSIN_CLOAK'] });
  assert.equal(snake.item, 'BALLOON_SNAKE');
  assert.match(nb(snake.why), /Это на время: дальше Bone Necklace \(~9,1 млн\)\./);
  assert.doesNotMatch(row('mage').why, /Это на время/, 'маг с ней и останется');
  assert.equal(step('tank', 40e6, { worn: ['ADAPTIVE_BELT', 'SHADOW_ASSASSIN_CLOAK'] }), 'BONE_NECKLACE', 'хватает — сразу она');
  // своя вещь лежит в сундуке — сначала надеть её
  const mine = row('tank', 10e6, { worn: ['BALLOON_SNAKE'], chest: ['BONE_NECKLACE'] });
  assert.equal(mine.title, 'Equipment для Dungeons · Tank / Healer: смени Balloon Snake на Bone Necklace');
  assert.match(mine.why, /уже есть: Ender Chest/);
});

test('магу про «до F4 играй за Berserk» говорят только до F4', () => {
  const PRICE = { CRYPT_DREADLORD_SWORD: 5e3, BONZO_STAFF: 2.6e6 };
  const how = f => { const out = []; ladderRules(makeCtx(player({ cls: 'mage', f, cata: 14, purse: 3e6 }), null, null, { price: id => PRICE[id] || 0, itemName: id => cat.items[id]?.name }), s => out.push(s), { ladders: GEAR_LADDERS.ladders.filter(isClassWeapon) }); return out.map(s => s.how.join('\n')).join('\n'); };
  assert.match(how(3), /до F4 играть за Berserk/);
  assert.ok(how(4) && !/до F4 играть за Berserk/.test(how(4)), how(4));
});
