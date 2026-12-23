import test from 'node:test';
import assert from 'node:assert/strict';
import { PET_LADDERS, petLadder, petLadderSection, petNextStep, petWay } from '../src/guides/pets.js';

const pet = (type, tier, level = 100) => ({ type, tier, level, exp: 0 });
const ctx = (pets, o = {}) => ({
  m: { pets }, market: o.market ?? true, mode: { id: o.mode || 'normal' }, liquid: o.liquid ?? 1e9,
  price: id => (o.prices || {})[id] || 0, name: id => id.split(';')[0],
});

test('питомцы: у каждой ступени есть всё нужное', () => {
  for (const [k, list] of Object.entries(PET_LADDERS)) for (const r of list) {
    assert.ok(r.type && r.use && r.why && r.how, `${k} ${r.type}`);
    assert.ok([1, 2, 3].includes(r.stage) && r.tier >= 0 && r.tier <= 5, `${k} ${r.type}`);
  }
});

test('питомцы: старший для той же цели закрывает младшего, стартовые не советуем', () => {
  const L = petLadder(ctx([pet('BAL', 'LEGENDARY'), pet('SILVERFISH', 'EPIC', 70)]), 'mining');
  const row = t => L.rows.find(r => r.type === t);
  assert.ok(row('BAL').has);
  assert.ok(row('SILVERFISH').late, 'Silverfish Epic → Legendary не советуем, когда есть средний питомец');
  assert.equal(L.next.stage, 2);
  const g = petLadder(ctx([pet('SCATHA', 'LEGENDARY')]), 'mining');
  assert.ok(g.rows.find(r => r.type === 'ARMADILLO').covered, 'Scatha закрывает Armadillo (гемы)');
});

test('питомцы: дорогой дроп не советуем, если не по карману; шанс виден', () => {
  const prices = { 'SCATHA;4': 369e6, 'GOBLIN;4': 7.5e6 };
  const have = ['SILVERFISH', 'MITHRIL_GOLEM', 'ARMADILLO', 'MOLE', 'BAL', 'SNAIL', 'GLACITE_GOLEM', 'MAMMOTH', 'GOBLIN'].map(t => pet(t, 'LEGENDARY'));
  assert.equal(petNextStep(ctx(have, { liquid: 100e6, prices }), 'mining'), null);
  assert.equal(petNextStep(ctx(have, { liquid: 2e9, prices }), 'mining').item, 'SCATHA;4');
  const sec = petLadderSection(ctx([], { prices }), 'mining');
  const scatha = sec.rows.find(r => r[1].item === 'SCATHA;4');
  assert.match(scatha[4], /0,75%/);
  assert.match(scatha[4], /369 млн/);
});

test('питомцы: без рынка — без цен, яйца драконов сверяются с монетами', () => {
  const iron = ctx([pet('TIGER', 'LEGENDARY'), pet('TYRANNOSAURUS', 'LEGENDARY')], { market: false, mode: 'ironman', liquid: 100e6 });
  assert.notEqual(petNextStep(iron, 'slayers')?.item, 'GOLDEN_DRAGON;4');
  const sec = petLadderSection(ctx([], { market: false, mode: 'ironman', prices: { 'MOLE;4': 1 } }), 'mining');
  assert.ok(sec.rows.every(r => !/аукцион/.test(r[4])));
});

test('питомцы: Bingo без эндгейма, события и onlyOwned не советуем', () => {
  const b = petLadder(ctx([], { mode: 'bingo', market: false }), 'farming');
  assert.ok(b.rows.every(r => r.stage < 3));
  assert.ok(!b.rows.some(r => r.type === 'ELEPHANT'));
  const all = ['DOLPHIN', 'AMMONITE', 'SQUID', 'HERMIT_CRAB', 'FLYING_FISH', 'PENGUIN'].map(t => pet(t, t === 'FLYING_FISH' || t === 'HERMIT_CRAB' ? 'MYTHIC' : 'LEGENDARY'));
  assert.equal(petNextStep(ctx(all), 'fishing'), null, 'питомцы событий не идут в «Что делать»');
});

test('питомцы: слееры — только свой босс, Dungeons — свой класс', () => {
  const s = petLadder(ctx([]), 'slayers', { boss: 'spider' });
  assert.ok(s.rows.some(r => r.type === 'TARANTULA'));
  assert.ok(!s.rows.some(r => r.type === 'ENDERMAN' || /WISP/.test(r.type)));
  const d = petLadder(ctx([]), 'dungeons', { cls: 'mage' });
  assert.ok(d.rows.some(r => r.type === 'SHEEP') && d.rows.some(r => r.type === 'SPIRIT'));
  assert.ok(!d.rows.some(r => r.type === 'JELLYFISH' || r.type === 'TIGER'));
});

test('питомцы: Ammonite — по уровню HotM, Flying Fish его не закрывает', () => {
  const withHotm = (pets, h) => ({ ...ctx(pets), m: { pets, mining: { hotm: { level: h } } } });
  const hi = petLadder(withHotm([pet('FLYING_FISH', 'MYTHIC')], 10), 'fishing');
  const amm = hi.rows.find(r => r.type === 'AMMONITE');
  assert.equal(amm.stage, 3, 'HotM 10 — эндгейм');
  assert.ok(!amm.covered && !amm.late, 'Mythic Flying Fish (Fishing Speed) не заменяет Ammonite (Sea Creature Chance)');
  assert.match(amm.why, /\+15% Sea Creature Chance/);
  const stages = hi.rows.filter(r => !r.event).map(r => r.stage);
  assert.deepEqual(stages, [...stages].sort((a, b) => a - b), 'таблица идёт по этапам');
  assert.equal(petLadder(withHotm([], 2), 'fishing').rows.find(r => r.type === 'AMMONITE').stage, 1);
  const dol = petLadder(withHotm([pet('AMMONITE', 'LEGENDARY')], 10), 'fishing').rows.find(r => r.type === 'DOLPHIN');
  assert.ok(dol.covered, 'Ammonite закрывает Dolphin');
});

// Справочник после 0.28: питомец падает Common, редкость поднимает Kat (вики Ghoul Pet, Dolphin Pet)
const petCat = () => {
  const src = {
    'drop:G0': { kind: 'drop', output: 'GHOUL;0', by: 'CRYPT_GHOUL_MONSTER', chance: 0.00025, chanceText: '0.025%' },
    'drop:G0s': { kind: 'drop', output: 'GHOUL;0', by: 'WIKI_CRYPT_GHOUL_STRANDED', chance: 0.01, chanceText: '1%', modes: ['island'] },
    'kat:G3': { kind: 'kat', output: 'GHOUL;3', inputs: [{ id: 'GHOUL;0', count: 1 }, { id: 'GOLDEN_POWDER', count: 7 }], coins: 400000, duration: 111600, reqNode: 'skill:taming:10' },
    'kat:G4': { kind: 'kat', output: 'GHOUL;4', inputs: [{ id: 'GHOUL;3', count: 1 }, { id: 'GOLDEN_POWDER', count: 8 }], coins: 500000, duration: 604800, reqNode: 'skill:taming:20' },
    'drop:G4s': { kind: 'drop', output: 'GHOUL;4', by: 'WIKI_CRYPT_GHOUL_STRANDED', chance: 0.00001, chanceText: '0.001%', modes: ['island'] },
    'npc:D0': { kind: 'npc_shop', output: 'DOLPHIN;0', by: 'ANGLER_MARVIN_NPC', inputs: [], coins: 5000 },
    'kat:D1': { kind: 'kat', output: 'DOLPHIN;1', inputs: [{ id: 'DOLPHIN;0', count: 1 }, { id: 'SMALL_CHARM', count: 1 }], coins: 1000, duration: 60, reqNode: 'skill:taming:1' },
    'craft:S0': { kind: 'craft', output: 'SILVERFISH;0', inputs: [] },
    'kat:S1': { kind: 'kat', output: 'SILVERFISH;1', inputs: [{ id: 'SILVERFISH;0', count: 1 }], coins: 100, duration: 60 },
  };
  const items = {};
  for (const [id, s] of Object.entries(src)) (items[s.output] ||= { id: s.output, name: s.output, sources: [] }).sources.push(id);
  items.GOLDEN_POWDER = { id: 'GOLDEN_POWDER', name: 'Golden Powder', sources: [] };
  return { items, sources: Object.fromEntries(Object.entries(src).map(([k, v]) => [k, { id: k, ...v }])),
    nodes: { 'mob:CRYPT_GHOUL_MONSTER': { name: 'Crypt Ghoul' }, 'npc:ANGLER_MARVIN_NPC': { title: 'Angler Marvin (NPC)' } } };
};

test('petWay: дроп Common и шаги Kat из справочника, без мобов другого режима', () => {
  const w = petWay({ catalog: petCat(), adv: { mode: { id: 'normal' } } }, 'GHOUL', 4);
  assert.match(w.how, /дроп Common с Crypt Ghoul/);
  assert.match(w.how, /до Legendary — у Kat: 900 тыс\., 15 Golden Powder/);
  assert.match(w.how, /Taming 20/);
  assert.equal(w.odds, '0,025% с Crypt Ghoul');
  assert.equal(w.coins, 900000);
});

test('petWay: NPC + Kat — с ценой NPC; крафт без подробностей оставляет текст лестницы', () => {
  const cat = petCat();
  const d = petWay({ catalog: cat }, 'DOLPHIN', 1);
  assert.match(d.how, /^Common у Angler Marvin за 5 тыс\.; до Uncommon — у Kat/);
  assert.equal(d.coins, 6000);
  assert.equal(petWay({ catalog: cat }, 'SILVERFISH', 1), null);
  assert.equal(petWay({ catalog: null }, 'GHOUL', 4), null);
});

test('лестница берёт «где взять» из справочника, Megalodon — из текста (справочник отстаёт)', () => {
  const ctx = { catalog: petCat(), price: () => 0, name: id => id, m: { pets: [] }, adv: { mode: { id: 'normal' }, market: true, liquid: 0 } };
  const L = petLadder(ctx, 'slayers', { boss: 'zombie' });
  const g = L.rows.find(r => r.type === 'GHOUL');
  assert.match(g.how, /дроп Common с Crypt Ghoul/);
  const meg = PET_LADDERS.fishing.find(r => r.type === 'MEGALODON');
  assert.equal(meg.way, false);
  assert.match(meg.odds, /2,5%/);
});
