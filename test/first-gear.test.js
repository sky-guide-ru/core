// Первая вещь лестницы — на те деньги, что есть: новичку Hardened Diamond Armor крафтом (~31 тыс.), а не «накопи 2,7 млн на Strong Dragon»;
// цель побольше шаг называет словами «Дальше». Цены — порядок величин 24.12.2026
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setCatalog, MILESTONES } from '../src/plan/index.js';
import { setCost } from '../src/plan/feasible.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { GEAR_LADDERS } from '../src/catalog/gear.js';
import { ladderRules, armorSkips } from '../src/advisor/lib/rules/gear.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
setCatalog(cat);
const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
const set = (id, each) => Object.fromEntries(SLOTS.map(s => [`${id}_${s}`, each]));
const PRICE = { ...set('HARDENED_DIAMOND', 114e3), ENCHANTED_DIAMOND: 1300, ...set('STRONG_DRAGON', 680e3), ...set('UNSTABLE_DRAGON', 440e3), ...set('YOUNG_DRAGON', 450e3), ...set('SUPERIOR_DRAGON', 5e6),
  ...set('WISE_DRAGON', 1.1e6), ...set('WISE_WITHER', 22e6), MAGMA_ROD: 44e3, INFERNO_ROD: 5.7e6, HELLFIRE_ROD: 34e6 };
const player = ({ cls = null, purse = 0, armor = null, mode = 'normal', skills = {}, f = 0, cata = 0 } = {}) => ({
  gameMode: mode, purse, skills: { combat: { name: 'Combat', level: 20 }, ...Object.fromEntries(Object.entries(skills).map(([k, level]) => [k, { name: k, level }])) }, slayers: {}, pets: [],
  dungeons: { selectedClass: cls, catacombs: { level: cata }, classes: {}, floors: Object.fromEntries(Array.from({ length: f }, (_, i) => [i + 1, 5])), masterFloors: {} },
  inv: { inventory: [], armor: armor ? SLOTS.map(s => ({ id: `${armor}_${s}`, name: armor, count: 1, lore: [] })) : [], equipment: [], wardrobeSets: [] },
});
const ctxOf = o => makeCtx(player(o), null, null, { price: id => PRICE[id] || 0, itemName: id => cat.items[id]?.name });
const step = (id, o) => { let s = null; ladderRules(ctxOf(o), x => { s = x; }, { ladders: GEAR_LADDERS.ladders.filter(l => l.id === id) }); return s; };

test('первая броня: на 200 тыс. — Hardened Diamond крафтом, дальше Strong Dragon; хватает на дракона — сразу он', () => {
  const poor = step('starter-armor', { purse: 200e3 });
  assert.match(poor.title, /начни с Hardened Diamond Armor/);
  assert.equal(poor.cost, 24 * 1300);
  assert.match(poor.why, /Дальше — Strong[^(]*\(~1,76 млн\), когда хватит денег/);
  assert.match(poor.how[0], /Скрафтить: Hardened Diamond Armor/);
  assert.match(step('starter-armor', { purse: 2e6 }).title, /начни с Strong/);
  // до дракона недалеко (1,2 млн из 1,76): Hardened Diamond стоит 2% цели и копить не мешает
  assert.match(step('starter-armor', { purse: 1.2e6 }).title, /начни с Hardened Diamond/);
  // план не прячет ступень, с которой советы велят начать
  assert.ok(!armorSkips(ctxOf({ purse: 200e3 })).has('HARDENED_DIAMOND'));
});

test('первая броня: уже есть броня не хуже — цель прежняя; без рынка — Hardened Diamond сразу', () => {
  for (const s of SLOTS) { cat.items[`REVENANT_${s}`] ||= { id: `REVENANT_${s}`, name: `Revenant ${s}`, sources: [] }; Object.assign(cat.items[`REVENANT_${s}`], { category: s, labels: { stage: { from: 'early' }, role: ['melee'] }, stats: { health: 180, defense: 90 } }); }
  for (const s of SLOTS) Object.assign(cat.items[`HARDENED_DIAMOND_${s}`], { category: s, stats: { health: 0, defense: 110 } });
  assert.doesNotMatch(step('starter-armor', { purse: 200e3, armor: 'REVENANT' })?.title || '', /Hardened Diamond/);
  const iron = step('starter-armor', { mode: 'ironman' });
  assert.match(iron.title, /начни с Hardened Diamond Armor/);
  assert.match(iron.why, /Дальше — Superior Dragon Armor\.$/); // без цены: рынка нет
});

test('маг после F7 и рыбак: сначала то, на что хватает, а дорогая цель — «дальше»', () => {
  const mage = step('dungeon-armor', { cls: 'mage', f: 7, cata: 28, purse: 38e6 });
  assert.match(mage.title, /начни с Wise Dragon Armor/);
  assert.match(mage.why, /Дальше — Storm's Armor \(~88 млн\), когда хватит денег/);
  const rod = step('fishing-rod', { purse: 3e6, skills: { fishing: 30, combat: 30 } });
  assert.match(rod.title, /начни с Magma Rod/);
  assert.match(rod.why, /Дальше — Inferno Rod \(~5,7 млн\)/);
});

test('ступень из нескольких равных сетов: шаг называет сет, к которому относится цена, — самый дешёвый из тех, что уже можно надеть', () => {
  const dragon = step('starter-armor', { purse: 2e6 });
  assert.match(dragon.how[0], /^Купить: Unstable Dragon Armor — ~1,76 млн/);
  assert.deepEqual(dragon.items, SLOTS.map(s => `UNSTABLE_DRAGON_${s}`));
  // у класса сет свой: берсерку Strong Dragon, хоть он и дороже
  assert.match(step('starter-armor', { cls: 'berserk', purse: 3e6 }).how[0], /^Купить: Strong Dragon Armor — ~2,72 млн/);
  Object.assign(PRICE, set('ABYSSAL', 8.5e6), set('SHARK_SCALE', 4e6));
  cat.items.SHARK_SCALE_CHESTPLATE ||= { id: 'SHARK_SCALE_CHESTPLATE', name: 'Shark Scale Chestplate', sources: [] }; // в мини-справочнике тестов этого сета нет
  // Shark Scale Armor дешевле, но её носят с Fishing 24, Abyssal — с 22
  const fish = level => step('fishing-armor', { purse: 60e6, skills: { fishing: level } }).how[0];
  assert.match(fish(22), /^Купить: Abyssal Armor — ~34 млн/);
  assert.match(fish(24), /^Купить: Shark Scale Armor — ~16 млн/);
});

test('цена ступени из нескольких сетов в плане — самого дешёвого, как в совете; у брони по классу — сета класса', () => {
  const goal = id => MILESTONES[`item:${id}_HELMET`], price = id => PRICE[id] || 0;
  const cost = (id, cls = null, m = {}) => setCost({ owned: new Map(), m: { ...player({ cls }), ...m } }, goal(id), price);
  assert.equal(cost('STRONG_DRAGON'), 4 * 440e3);
  assert.equal(cost('STRONG_DRAGON', 'berserk'), 4 * 680e3);
  Object.assign(PRICE, set('MINERAL', 1e6), set('GLACITE', 11e3));
  // броня для добычи от класса Dungeons не зависит
  assert.equal(cost('MINERAL', 'archer'), 4 * 11e3);
});
