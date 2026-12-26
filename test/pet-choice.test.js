// Какой питомец следующий: по одному на занятие, самый сильный из посильных; «Обзор», «Что делать» и гайды берут его из одних лестниц.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeCtx } from '../src/advisor/lib/util.js';
import { setCatalog, planView, MILESTONES } from '../src/plan/index.js';
import { feasibility } from '../src/plan/feasible.js';
import { statusOf } from '../src/plan/route.js';
import { PET_LADDERS, petLadder, nextPet, petGives, petNextStep } from '../src/guides/pets.js';
import { petId } from '../src/plan/pets.js';
import { playerPets, keyPets } from '../src/advisor/lib/key-pets.js';
import { slayerRole } from '../src/calc/slayer-bosses.js';
import { slugBite } from '../src/guides/trophy.js';
import { profileMode } from '../src/lib/profile-mode.js';
import { newbieMember } from './fixtures/newbie.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
setCatalog(cat);
const pet = (type, tier, level = 100) => ({ type, tier, level, exp: 0 });
/** Контекст гайда: свои питомцы, цены, деньги, уровни */
const G = (pets, { mode = 'normal', liquid = 1e9, prices = {}, skills = {}, slayers = {}, ...o } = {}) => ({
  m: { pets, skills: Object.fromEntries(Object.entries(skills).map(([k, level]) => [k, { level, maxLevel: 60 }])), slayers: Object.fromEntries(Object.entries(slayers).map(([k, level]) => [k, { level }])) },
  market: mode === 'normal', mode: { id: mode }, liquid, price: id => prices[id] || 0, name: id => id.split(';')[0], ...o,
});
const row = (L, type, tier) => L.rows.find(r => r.type === type && (tier == null || r.tier === tier));
/** Профиль для «Пути» и «Обзора» */
function P({ skills = {}, slayers = {}, pets = [], mode = 'normal', coins = 0, cls = null, f = 0, cata = 0, hotm = 1 } = {}, price = {}) {
  const m = { ...newbieMember(), gameMode: mode, mode: profileMode(mode), purse: coins, personalBank: 0, bank: null, pets };
  for (const [k, level] of Object.entries(skills)) m.skills[k] = { ...m.skills[k], level, maxLevel: 60 };
  for (const [k, level] of Object.entries(slayers)) m.slayers[k] = { ...m.slayers[k], level, kills: { 1: 20, 2: 50 } };
  m.dungeons = { ...m.dungeons, selectedClass: cls, catacombs: { ...m.dungeons.catacombs, level: cata }, floors: f ? Object.fromEntries(Array.from({ length: f + 1 }, (_, i) => [i, 10])) : {} };
  m.mining = { ...m.mining, hotm: { ...m.mining.hotm, level: hotm } };
  return makeCtx(m, null, null, { price: id => price[id] || 0, itemName: id => cat.items[id]?.name });
}

test('на занятие — один питомец: самый сильный из посильных, а не весь список по очереди', () => {
  const L = petLadder(G([], { slayers: { blaze: 5 }, prices: { 'DROPLET_WISP;1': 1e6, 'FROST_WISP;2': 5e6, 'GLACIAL_WISP;3': 20e6, 'SUBZERO_WISP;4': 90e6 }, liquid: 100e6 }), 'slayers', { boss: 'blaze', cls: 'none' });
  assert.equal(L.next.type, 'GLACIAL_WISP', 'на Blaze Slayer 5 хватает на Glacial Wisp: Droplet и Frost не нужны');
  assert.equal(petLadder(G([], { slayers: { blaze: 5 }, prices: { 'DROPLET_WISP;1': 1e6, 'FROST_WISP;2': 5e6, 'GLACIAL_WISP;3': 20e6 }, liquid: 20e6 }), 'slayers', { boss: 'blaze', cls: 'none' }).next.type, 'FROST_WISP', 'на питомца — не больше трети денег');
  // план отдельно спрашивает, что по силам
  assert.equal(nextPet(L, r => r.type === 'DROPLET_WISP').type, 'DROPLET_WISP'); assert.equal(nextPet(L, () => false), null);
});

test('Wisp Pet — только с нужным Blaze Slayer: без уровня его перки не работают, даже у купленного', () => {
  const L = lvl => petLadder(G([], { slayers: { blaze: lvl }, prices: { 'DROPLET_WISP;1': 1e6 } }), 'slayers', { boss: 'blaze', cls: 'none' });
  assert.equal(L(0).next, null); assert.equal(row(L(0), 'DROPLET_WISP').need, 'Blaze Slayer 1');
  assert.equal(row(L(3), 'FROST_WISP').need, null); assert.equal(row(L(3), 'GLACIAL_WISP').need, 'Blaze Slayer 5');
});

test('питомец на опыт скилла не нужен, когда скилл прокачан; питомец закрытого острова — тоже', () => {
  const at = mining => petLadder(G([], { skills: { mining } }), 'mining');
  assert.ok(row(at(20), 'SILVERFISH').open); assert.ok(!row(at(60), 'SILVERFISH').open);
  const L = petLadder(G([]), 'mining', { closed: p => p === 'island:crystal_hollows' });
  assert.deepEqual(L.rows.filter(r => r.at === 'island:crystal_hollows').map(r => r.open), L.rows.filter(r => r.at === 'island:crystal_hollows').map(() => false));
  assert.ok(L.next && L.next.at !== 'island:crystal_hollows');
});

test('сильнее на том же этапе — дальше по списку: Mooshroom Cow закрывает Elephant и Bee, но не наоборот', () => {
  const cow = petLadder(G([pet('MOOSHROOM_COW', 'EPIC')]), 'farming');
  assert.equal(row(cow, 'BEE').covered?.type, 'MOOSHROOM_COW');
  const eleph = petLadder(G([pet('ELEPHANT', 'LEGENDARY')]), 'farming');
  assert.equal(row(eleph, 'BEE').covered?.type, 'ELEPHANT'); assert.ok(row(eleph, 'MOOSHROOM_COW').open, 'с Elephant монет меньше, чем с Mooshroom Cow');
});

test('редкость — та, которой хватает: Epic не гонят в Legendary, а «поднять» сказано так и называется', () => {
  assert.ok(row(petLadder(G([pet('MOOSHROOM_COW', 'EPIC')]), 'farming'), 'MOOSHROOM_COW').has);
  const s = petNextStep(G([pet('OCELOT', 'RARE')]), 'foraging');
  assert.equal(s.title, 'Подними OCELOT до Epic');
  // у Slug две цели: ради Pests хватает Epic, а Slugfish ускоряет только Legendary
  assert.ok(MILESTONES['item:SLUG;3'] && MILESTONES['item:SLUG;4']);
  assert.equal(MILESTONES['item:SLUG;3'].check.petTier, 3); assert.notEqual(MILESTONES['item:SLUG;3'].title, MILESTONES['item:SLUG;4'].title);
});

test('Slugfish: быстрее клюёт только с Legendary Slug Pet и по его уровню', () => {
  assert.equal(slugBite({ pets: [] }), 20); assert.equal(slugBite({ pets: [pet('SLUG', 'EPIC')] }), 20);
  assert.equal(slugBite({ pets: [pet('SLUG', 'LEGENDARY')] }), 10); assert.equal(slugBite({ pets: [pet('SLUG', 'LEGENDARY', 50)] }), 15);
});

test('коллекция рецепта мешает только тому, кто делает питомца сам: с рынком его покупают', () => {
  const id = 'item:SHEEP;4', price = { 'SHEEP;4': 5e6 };
  assert.ok(MILESTONES[id], 'цель есть');
  assert.ok(statusOf(P({ coins: 50e6 }, price), id).ready, 'по карману — рецепт не нужен');
  assert.ok(!statusOf(P({ mode: 'ironman', coins: 50e6 }, price), id).ready, 'без рынка нужна коллекция Mutton');
  const f = feasibility(P({ coins: 50e6 }, price), id, { market: true, style: 'auto', price: x => price[x] || 0, liquid: 50e6 });
  assert.deepEqual(f, { ok: true, buy: 5e6 });
});

test('питомцы для слеера — под тот урон, который босс принимает', () => {
  assert.equal(slayerRole('zombie', 'archer'), 'melee', 'Revenant не берут стрелы'); assert.equal(slayerRole('spider', 'archer'), 'archer');
  for (const r of ['archer', 'mage']) assert.equal(slayerRole('wolf', r), 'melee', 'Sven — только удары');
  assert.equal(slayerRole('enderman', 'mage'), 'mage'); assert.equal(slayerRole('blaze', 'archer'), 'melee', 'Inferno — кинжалы');
  assert.equal(slayerRole('vampire', 'melee'), null, 'в Rift свои питомцы не действуют');
});

test('«Обзор», «Путь» и гайд называют одного питомца', () => {
  const prices = { 'SILVERFISH;4': 2e6, 'MITHRIL_GOLEM;4': 5e6, 'MOOSHROOM_COW;3': 3e6, 'BEE;4': 10e6, 'RABBIT;3': 1e6, 'OCELOT;3': 1e6, 'MONKEY;3': 5e6, 'DOLPHIN;4': 12e6, 'TIGER;3': 6e6, 'TIGER;4': 30e6, 'LION;4': 25e6, 'SKELETON;4': 5e6 };
  const ctx = P({ coins: 100e6, skills: { mining: 35, farming: 35, foraging: 20, fishing: 25, combat: 30, taming: 30 }, slayers: { zombie: 5 }, hotm: 5, f: 5, cata: 20, cls: 'berserk' }, prices);
  const names = new Set(keyPets(ctx).missing.map(r => petId(r.type, r.tier)));
  assert.ok(names.size > 2, [...names].join());
  const v = planView(ctx, { max: 200, allSkipped: true });
  const steps = new Set(['combat', 'mining', 'farming', 'foraging', 'fishing', 'skills'].flatMap(focus => planView(ctx, { focus, max: 200, allSkipped: true }).now).map(s => s.forGoal || s.id).filter(id => MILESTONES[id]?.check?.pet));
  assert.ok(v && steps.size > 2, [...steps].join());
  for (const id of names) assert.ok(steps.has(id), `${id} есть в «Обзоре», но не в «Пути»: ${[...steps].join()}`);
  // «Путь» берёт питомцев из тех же лестниц — ничего своего
  const open = new Set(playerPets(ctx).flatMap(L => L.rows.filter(r => r.open).map(r => petId(r.type, r.tier))));
  for (const id of steps) assert.ok(open.has(id), id);
});

test('строка «что даёт»: число — на 100 уровне, и об этом сказано один раз', () => {
  const r = PET_LADDERS.farming.find(x => x.type === 'BEE');
  assert.match(petGives(r), /Числа — на 100 уровне питомца\.$/); assert.ok(!/Числа/.test(petGives(r, false)));
  assert.ok(!/Числа/.test(petGives(PET_LADDERS.mining.find(x => x.type === 'MITHRIL_GOLEM'))), 'в строке без чисел напоминать не о чем');
});
