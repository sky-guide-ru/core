// Ironman, Stranded, Bingo: свои варианты плана и «Заработка», обычный профиль — без изменений.
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { buildRoadmap } from '../src/advisor/index.js';
import { npcCoinOffer, obtainHint } from '../src/lib/npc-shop.js';
import { buyPrice, sellValue } from '../src/market/flips.js';
import { npcOnlyCtx } from '../src/market/methods.js';
import { ownercatMember, PRICES } from './fixtures/ownercat.js';

const item = (id, extra = {}) => ({ id, name: id.split('_').map(w => w[0] + w.slice(1).toLowerCase()).join(' '), recipes: [], ...extra });
const ITEMS = new Map([
  item('ADVENTURER_NPC', { name: 'Adventurer', recipes: [
    { type: 'npc_shop', cost: ['SKYBLOCK_COIN:500'], result: 'ZOMBIE_TALISMAN' },
    { type: 'npc_shop', cost: ['SKYBLOCK_COIN:900', 'ROTTEN_FLESH:8'], result: 'SKELETON_TALISMAN' },
  ] }),
  item('ZOMBIE_TALISMAN'),
  item('SKELETON_TALISMAN'),
  item('FARMING_TALISMAN', { recipe: { A1: 'WHEAT:16', A2: 'WHEAT:16' }, crafttext: 'Requires: Wheat Collection II' }),
  item('WHEAT', { name: 'Wheat' }),
  item('ZOMBIE_LORD', { name: 'Zombie Lord', recipes: [{ type: 'drops', name: 'Zombie Lord', drops: [{ id: 'RARE_THING', chance: '1%' }] }] }),
  item('RARE_THING'),
].map(i => [i.id, i]));

test('NPC за монеты: самое дешёвое предложение только за монеты', () => {
  assert.deepEqual(npcCoinOffer(ITEMS, 'ZOMBIE_TALISMAN'), { npc: 'ADVENTURER_NPC', npcName: 'Adventurer', coins: 500 });
  assert.equal(npcCoinOffer(ITEMS, 'SKELETON_TALISMAN'), null, 'монеты плюс предметы — не покупка за монеты');
  assert.equal(npcCoinOffer(ITEMS, 'FARMING_TALISMAN'), null);
});

test('где добыть: NPC, крафт с требованием, дроп', () => {
  assert.equal(obtainHint(ITEMS, 'ZOMBIE_TALISMAN').kind, 'npc');
  const craft = obtainHint(ITEMS, 'FARMING_TALISMAN');
  assert.equal(craft.kind, 'craft');
  assert.match(craft.text, /Wheat ×32/);
  assert.match(craft.text, /Wheat Collection II/);
  const drop = obtainHint(ITEMS, 'RARE_THING');
  assert.equal(drop.kind, 'drop');
  assert.match(drop.text, /Zombie Lord/);
  assert.equal(obtainHint(ITEMS, 'NOTHING').kind, 'other');
});

test('где добыть: NPC называет плату, срок и условие, материалы — сразу на все штуки', () => {
  const npc = (id, name, cost, result) => item(id, { name, recipes: [{ type: 'npc_shop', cost, result }] });
  const items = new Map([
    npc('EINARY_NPC', 'Einary', ['NORTH_STAR:25'], 'LOOTING_NEW;6'), item('NORTH_STAR', { name: 'North Star' }),
    npc('BAKER_NPC', 'Baker', ['SKYBLOCK_COIN:250000'], 'NEW_YEAR_CAKE_BAG'),
    npc('ZODD_NPC', 'Zodd', ['SKYBLOCK_COIN:1000000'], 'GENERAL_MEDALLION'),
    item('WHEAT', { name: 'Wheat' }), item('STONE', { recipe: { A1: 'WHEAT:32', A2: 'WHEAT:32' } }), item('PAIR', { recipe: { A1: 'WHEAT:10', count: 2 } }),
  ].map(i => [i.id, i]));
  const text = (id, o) => obtainHint(items, id, o).text;
  assert.equal(text('LOOTING_NEW;6'), "обменять у NPC Einary: North Star ×25 (только в Jerry's Workshop)");
  assert.equal(text('NEW_YEAR_CAKE_BAG'), 'купить у NPC Baker (только в New Year Celebration)');
  assert.equal(text('GENERAL_MEDALLION'), 'купить у NPC Zodd (нужно: Catacombs Floor V)');
  // девять Power Stones: Wheat на все девять, а не на один
  assert.equal(text('STONE'), 'скрафтить: Wheat ×64');
  assert.equal(text('STONE', { count: 9 }), 'скрафтить: Wheat ×576');
  assert.match(text('STONE', { count: 27 }), /^скрафтить: Wheat ×1\s728$/);
  assert.equal(text('PAIR', { count: 9 }), 'скрафтить: Wheat ×50', 'по две за раз — пять крафтов');
});

test('где добыть: охота на осколок и сундук Kuudra — из справочника', () => {
  const cat = { nodes: { 'kuudra:burning': { title: 'Kuudra Burning' } }, items: { SHARD_X: { sources: ['a', 'b'] }, MANDRAA: { sources: ['c'] } }, sources: {
    a: { kind: 'hunt', method: 'kill', mob: 'Cinderbat' }, b: { kind: 'hunt', method: 'huntrap', zone: 'Smoldering Tomb' }, c: { kind: 'kuudra_chest', where: 'kuudra:burning', chance: 0.0096 } } };
  const text = id => obtainHint(ITEMS, id, { gameMode: 'ironman', cat }).text;
  assert.equal(text('SHARD_X'), 'охота: Cinderbat, или Huntrap в Smoldering Tomb');
  assert.equal(text('MANDRAA'), 'из сундука Kuudra с тира Burning: шанс 0,96% за забег');
});

const ACC = {
  highestMp: 1009, notRecombCount: 3, recombPrice: 6.5e6, recombGain: 15,
  steps: [{ kind: 'buy', id: 'RARE_THING', name: 'Rare Thing', gain: 8, cost: 400_000 }],
  missing: [
    { id: 'RARE_THING', name: 'Rare Thing', gain: 8, price: 400_000, perMp: 50_000 },
    { id: 'FARMING_TALISMAN', name: 'Farming Talisman', gain: 3, price: 900_000, perMp: 300_000 },
    { id: 'ZOMBIE_TALISMAN', name: 'Zombie Talisman', gain: 3, price: 5_000_000, perMp: 1_600_000 },
  ],
};
const GEAR = { topItems: [{ name: 'Old Sword', where: 'Рюкзак 2', value: 30e6 }] };
const price = id => PRICES[id] || 0;
const obtain = id => obtainHint(ITEMS, id);
const byId = steps => new Map(steps.map(s => [s.id, s]));
const MARKET = /Bazaar|аукцион|Auction House|\bAH\b/;

test('Ironman: в плане нет покупок на рынке, вместо них NPC и «добыть»', () => {
  const m = { ...ownercatMember(), gameMode: 'ironman', cookie: false };
  const steps = buildRoadmap(m, ACC, GEAR, { price, obtain });
  for (const s of steps) {
    const text = [s.title, s.why, ...s.how].join(' ');
    // исключение — Booster Cookie: Special Bazaar продаёт Ironman только его (вики Ironman, Bazaar#Special_Bazaar)
    if (s.id !== 'cookie') assert.doesNotMatch(text, MARKET, `${s.id}: ${text}`);
    assert.ok(!s.how.some(h => h.startsWith('Купить: ')), `${s.id}: осталось «Купить:»`);
  }
  const s = byId(steps);
  assert.ok(!s.has('money-idle'), 'продать на рынке нельзя');
  assert.match(s.get('cookie').how[0], /Bazaar.*только он/);
  assert.equal(s.get('cookie').cost, undefined);
  // Аксессуары: сначала то, что продаёт NPC, потом крафт, потом дроп — а не по цене AH
  const acc = s.get('mp-cheap');
  assert.match(acc.title, /^Добудь 3 аксессуара: \+14 AP$/);
  assert.match(acc.how[0], /^Zombie Talisman — \+3 AP: купить у NPC Adventurer \(~500\)/);
  assert.match(acc.how[1], /^Farming Talisman — \+3 AP: скрафтить/);
  assert.match(acc.how[2], /^Rare Thing — \+8 AP: выпадает с Zombie Lord/);
  assert.equal(acc.cost, undefined, 'не всё продаёт NPC — цены у шага нет');
});

test('Обычный профиль: варианты Ironman не включаются', () => {
  const m = { ...ownercatMember(), cookie: false };
  const s = byId(buildRoadmap(m, ACC, GEAR, { price, obtain }));
  assert.match(s.get('cookie').how[0], /Bazaar/);
  assert.match(s.get('mp-cheap').title, /^Докупи/);
  assert.ok(s.has('money-idle'));
});

test('Рынок только NPC: покупка у NPC за монеты, продажа NPC без налога', () => {
  const ctx = npcOnlyCtx({ items: ITEMS, npc: new Map([['WHEAT', 6], ['ZOMBIE_TALISMAN', 100]]), bazaar: new Map([['WHEAT', { buy: 9, sell: 8 }]]), bin: new Map([['RARE_THING', { price: 1e6 }]]), tax: 0.0125 });
  assert.deepEqual(buyPrice(ctx, 'ZOMBIE_TALISMAN'), { price: 500, market: 'NPC' });
  assert.equal(buyPrice(ctx, 'WHEAT'), null, 'пшеницу NPC не продаёт');
  assert.equal(buyPrice(ctx, 'RARE_THING'), null, 'аукциона нет');
  assert.equal(sellValue(ctx, 'WHEAT').net, 6);
  assert.equal(sellValue(ctx, 'RARE_THING'), null);
});

import { buildObtainGuide } from '../src/analysis/obtain.js';
import { sbxpPlan } from '../src/analysis/sbxp.js';
import { magicFind } from '../src/calc/magic-find.js';

test('«Как получить» без рынка: нет Bazaar и аукциона, есть NPC и крафт', () => {
  const buy = () => ({ price: 1000, market: 'ah' });
  const normal = buildObtainGuide('ZOMBIE_TALISMAN', { items: ITEMS, constants: {}, buy });
  assert.ok(normal.methods.some(m => m.kind === 'market'));
  const iron = buildObtainGuide('ZOMBIE_TALISMAN', { items: ITEMS, constants: {}, buy, noMarket: true });
  assert.ok(!iron.methods.some(m => m.kind === 'market'));
  assert.ok(iron.methods.some(m => m.kind === 'npc'));
  assert.ok(buildObtainGuide('FARMING_TALISMAN', { items: ITEMS, constants: {}, buy, noMarket: true }).methods.some(m => m.kind === 'craft'));
});

test('SkyBlock XP без рынка: без цен за XP', () => {
  const m = { sbLevel: 100, magicalPower: 500, fairySouls: { exchanges: 40, unspent: 0 }, skills: {} };
  const o = { acc: { steps: [{ kind: 'buy', name: 'Talisman', gain: 3, cost: 30000 }] }, petScore: { score: 50, cheapest: [{ id: 'BEE;0', name: 'Bee', points: 1, cost: 6000, perPoint: 6000 }] }, museumBest: { id: 'X', name: 'X', cost: 5e5, gain: 5, perXp: 1e5 } };
  const p = sbxpPlan(m, { ...o, noMarket: true });
  for (const r of p.rows) { assert.equal(r.cost ?? null, null, r.id); assert.ok(!(r.perXp > 0), r.id); }
  assert.ok(['mp', 'pets', 'museum'].every(id => p.rows.some(r => r.id === id)));
});

test('Magic Find без рынка: аксессуары и Looting с подсказкой «где добыть»', () => {
  const m = { inv: { talismans: [], inventory: [] }, skills: { combat: { level: 30 } }, slayers: {}, extras: {}, effects: {}, cookie: false };
  const r = magicFind(m, { price: () => 0, noMarket: true, obtain: id => ({ text: `где ${id}` }) });
  assert.ok(r.next.some(n => n.key === 'looting' && /^где LOOTING_NEW;6$/.test(n.how)));
  assert.ok(r.next.some(n => n.how?.startsWith('где ') && n.key !== 'looting'), 'аксессуары с MF');
  assert.equal(magicFind(m, { price: () => 0 }).next.filter(n => n.key === 'looting').length, 0, 'обычный профиль без цены — как раньше');
  // чего в режиме не добыть (Stranded), то и не советуем
  const isl = magicFind(m, { price: () => 0, noMarket: true, obtain: id => (id === 'FOUR_LEAF_CLOVER' ? { text: 'не добыть', closed: true } : { text: `где ${id}` }) });
  assert.ok(!isl.next.some(n => n.key === 'FOUR_LEAF_CLOVER') && r.next.some(n => n.key === 'FOUR_LEAF_CLOVER'));
});

import { bingoGoalsLeft, bingoEventOf } from '../src/lib/live-status.js';

test('Bingo: невыполненные цели ивента — первым шагом плана', () => {
  const ev = bingoEventOf({ id: 42, name: 'November', start: 1000, end: Date.now() + 86400000, goals: [
    { id: 'a', name: 'Farmer', lore: '§7Reach §aFarming XV§7.' }, { id: 'b', name: 'Fisher', lore: '§7Catch a Squid.' }, { id: 'c', name: 'Miner' }] });
  const left = bingoGoalsLeft({ events: [{ key: 42, points: 3, completed_goals: ['b'] }] }, ev);
  assert.deepEqual(left.map(g => g.id), ['a', 'c']);
  assert.equal(left[0].lore, 'Reach Farming XV.');
  assert.equal(bingoGoalsLeft(null, ev).length, 3, 'ещё ни одной цели — все');
  assert.equal(bingoGoalsLeft(null, { ...ev, end: 1 }), null, 'ивент закончился');
  const m = { ...ownercatMember(), gameMode: 'bingo', cookie: false, bingoGoals: left };
  const steps = buildRoadmap(m, ACC, GEAR, { price, obtain });
  const s = byId(steps).get('bingo-goals');
  assert.match(s.title, /осталось целей — 2/);
  assert.match(s.how[0], /^Farmer: Reach Farming XV\.$/);
  assert.ok(!byId(buildRoadmap({ ...m, gameMode: 'ironman' }, ACC, GEAR, { price, obtain })).has('bingo-goals'), 'не Bingo — без шага');
});

test('Stranded: нет шагов про острова, куда не попасть', () => {
  const away = /^(dungeon-|kuudra|crimson-|rift-|hotm|hotf)/;
  const normal = buildRoadmap({ ...ownercatMember(), cookie: false }, ACC, GEAR, { price, obtain });
  assert.ok(normal.some(s => away.test(s.id)), 'у обычного профиля такие шаги есть — проверка не пустая');
  const stranded = buildRoadmap({ ...ownercatMember(), gameMode: 'island', cookie: false }, ACC, GEAR, { price, obtain });
  assert.deepEqual(stranded.filter(s => away.test(s.id)).map(s => s.id), []);
  assert.ok(stranded.length > 0);
});

import { museumPage } from '../src/museum/index.js';

test('Музей без рынка: цены только NPC, обычный профиль — по рынку', () => {
  const items = new Map([['SHOP_NPC', { id: 'SHOP_NPC', name: 'Shop', recipes: [{ type: 'npc_shop', cost: ['SKYBLOCK_COIN:300'], result: 'FANCY_SWORD' }] }]]);
  const mu = { status: 'ok', keys: [], borrowing: [], special: [], value: 0, appraisal: false };
  const price = id => ({ FANCY_SWORD: 100, ROGUE_SWORD: 500 })[id] || 0;
  const iron = museumPage({ museum: mu, inv: {}, gameMode: 'ironman' }, { price, items });
  assert.equal(iron.npcOnly, true);
  const cost = Object.fromEntries(iron.cheapest.map(x => [x.id, x.cost]));
  assert.equal(cost.FANCY_SWORD, 300, 'цена NPC, а не рынка');
  assert.equal(cost.ROGUE_SWORD, undefined, 'NPC не продаёт — без цены');
  const normal = museumPage({ museum: mu, inv: {} }, { price, items });
  assert.equal(normal.npcOnly, false);
  assert.equal(Object.fromEntries(normal.cheapest.map(x => [x.id, x.cost])).ROGUE_SWORD, 500);
});

import { profileMode } from '../src/lib/profile-mode.js';
import { tamingCapPlan } from '../src/analysis/pet-score.js';
import { analyzeMinions } from '../src/minions/index.js';
import { analyzeEssence } from '../src/stash/index.js';
import { rawValue } from '../src/market/crops.js';
import { setCatalog as setMuseumCatalog } from '../src/plan/catalog-link.js';
import MUSEUM_CATALOG from './fixtures/museum-catalog.json' with { type: 'json' };
setMuseumCatalog(MUSEUM_CATALOG);

test('Dark Auction: у Ironman есть, у Stranded и Bingo нет (вики)', () => {
  assert.equal(profileMode('ironman').darkAuction, true);
  assert.equal(profileMode('island').darkAuction, false);
  assert.equal(profileMode('bingo').darkAuction, false);
  assert.equal(profileMode().darkAuction, true);
  const items = new Map([['MIDAS_SWORD', { id: 'MIDAS_SWORD', name: 'Midas Sword', recipes: [] }]]);
  const has = o => buildObtainGuide('MIDAS_SWORD', { items, constants: {}, buy: () => null, ...o }).methods.some(m => m.kind === 'dark-auction');
  assert.ok(has({}), 'обычный профиль');
  assert.ok(has({ noMarket: true, darkAuction: true }), 'Ironman');
  assert.ok(!has({ noMarket: true, darkAuction: false }), 'Stranded, Bingo');
  assert.ok(!has({ noMarket: true }), 'без флага — как раньше: без рынка нет и Dark Auction');
});

test('Кап Taming без рынка: совет без аукциона', () => {
  assert.match(tamingCapPlan({ tamingCap: 50 }).text.note, /аукционе/);
  assert.doesNotMatch(tamingCapPlan({ tamingCap: 50, npcOnly: true }).text.note, /аукцион|Bazaar/);
});

test('Миньоны без рынка: доход дропа по цене NPC, обычный — по Bazaar', () => {
  const m = { minions: [], gameMode: 'ironman' };
  const o = { items: new Map(), constants: { misc: { minions: {} } }, price: () => 100, npcSell: () => 3 };
  assert.equal(analyzeMinions(m, o).npcOnly, true);
  assert.equal(analyzeMinions({ minions: [] }, o).npcOnly, false);
});

test('Essence без рынка: без цены Bazaar и без строки «Bazaar — покупка…»', () => {
  const o = { catalog: JSON.parse(readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8')), price: id => (id === 'ESSENCE_SPIDER' ? 1000 : 0) };
  const spider = r => r.types.find(t => t.type === 'SPIDER');
  const normal = spider(analyzeEssence({ essence: { SPIDER: 10 } }, o));
  assert.equal(normal.price, 1000);
  assert.ok(normal.info.get.some(g => /^Bazaar/.test(g)));
  const iron = spider(analyzeEssence({ essence: { SPIDER: 10 }, gameMode: 'ironman' }, o));
  assert.ok(!iron.price);
  assert.ok(!iron.info.get.some(g => /Bazaar/.test(g)));
});

test('Культуры без рынка: продажа только NPC, в том числе сжатым', () => {
  const items = new Map([['ENCHANTED_WHEAT', { id: 'ENCHANTED_WHEAT', recipe: { A1: 'WHEAT:32', A2: 'WHEAT:32', A3: 'WHEAT:32', B1: 'WHEAT:32', B2: 'WHEAT:32' } }]]);
  const ctx = { items, npc: new Map([['WHEAT', 6], ['ENCHANTED_WHEAT', 960]]), bazaar: new Map([['WHEAT', { id: 'WHEAT', sell: 10, buy: 11, sellWeek: 1e9, buyWeek: 1e9 }]]), bin: new Map(), tax: 0.0125 };
  assert.equal(rawValue(ctx, 'WHEAT').market, 'Bazaar');
  const iron = rawValue(npcOnlyCtx(ctx), 'WHEAT');
  assert.equal(iron.market, 'NPC');
});
