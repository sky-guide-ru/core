// Как взять снаряжение: крафт против готового, Forge со сроком, пара кинжалов для Inferno Demonlord, лестницы Foraging, коллекции из справочника
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeCtx } from '../src/advisor/lib/util.js';
import { setCatalog, planView, MILESTONES } from '../src/plan/index.js';
import { statusOf } from '../src/plan/route.js';
import { collections, makeTime } from '../src/plan/catalog-link.js';
import { craftWins, goodsWay, ladderRules, ladderNext, setNeeds, craftCollection, LONG_DIG } from '../src/advisor/lib/rules/gear.js';
import { GEAR_LADDERS, isPair, ladderSetName } from '../src/catalog/gear.js';
import { priceCard } from '../src/catalog/price.js';
import { shopCost } from '../src/catalog/shops.js';
import { DAGGER_PAIRS } from '../src/calc/slayer-ready.js';
import { newbieMember } from './fixtures/newbie.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
setCatalog(cat);
const ladder = id => GEAR_LADDERS.ladders.find(l => l.id === id);
/** Игрок с вещами own, монетами coins и уровнями; price — цены рынка (покупка и продажа) */
function ctxOf({ own = [], coins = 1e8, price = {}, levels = {}, slayers = {}, collections: coll } = {}) {
  const m = { ...newbieMember(), purse: coins, bank: null, personalBank: 0 };
  for (const [k, level] of Object.entries(levels)) m.skills[k] = { ...m.skills[k], level };
  for (const [k, level] of Object.entries(slayers)) m.slayers[k] = { ...m.slayers[k], level };
  m.inv = { inventory: own.map(id => ({ id, name: cat.items[id]?.name || id, count: 1, lore: [] })), armor: [], equipment: [], wardrobeSets: [], talismans: [] };
  if (coll) m.collections = coll;
  return { ...makeCtx(m, null, null, { price: id => price[id] || 0, itemName: id => cat.items[id]?.name || id }), liquid: coins };
}

test('крафт против готового: пятая часть дешевле, закрытый рецепт — вдвое, а копать или ковать днями богатому незачем', () => {
  const ctx = { liquid: 10e6 }, ah = 5e6;
  assert.equal(craftWins(ctx, { cost: 3.9e6 }, ah), true);
  assert.equal(craftWins(ctx, { cost: 4.2e6 }, ah), false);
  assert.equal(craftWins(ctx, { cost: 3.9e6, wait: true }, ah), false);
  assert.equal(craftWins(ctx, { cost: 2.4e6, wait: true }, ah), true);
  assert.equal(craftWins(ctx, { cost: 1e6, long: true }, ah), false, 'готовое по карману');
  assert.equal(craftWins({ liquid: 2e6 }, { cost: 1e6, long: true }, ah), true, 'не по карману — своими руками');
  assert.equal(craftWins(ctx, null, ah), false);
});

test('себестоимость: материалы, которые можно купить, не куют сами; срок ковки — в ответе', () => {
  const market = p => ({ info: id => (p[id] ? { quote: { buy: p[id] } } : null) });
  const c = priceCard('GEMSTONE_DRILL_1', cat, market({ DRILL_ENGINE: 5.2e6, FUEL_TANK: 4.7e5, FINE_RUBY_GEM: 28700, ENCHANTED_IRON_BLOCK: 1e3, ENCHANTED_REDSTONE_BLOCK: 1e3, REFINED_DIAMOND: 1e3, TREASURITE: 1e3 }), { depth: 2 }).craft;
  assert.equal(c.cost, 5.2e6 + 4.7e5 + 6 * 28700, 'Drill Motor — по цене Bazaar, а не из дешёвых частей');
  assert.equal(c.duration, 4 * 3600);
  assert.equal(cat.sources[c.via].kind, 'forge');
  assert.ok(makeTime('GEMSTONE_DRILL_1') >= 4 * 3600);
});

test('кинжалы Blaze: ступень — пара: цена и «готово» за два, не хватает одного — «добери»', () => {
  const l = ladder('blaze-slayer-weapon');
  assert.ok(l.tiers.every(isPair));
  assert.deepEqual(l.tiers.map(t => [t.name, t.ids, t.req.level]), DAGGER_PAIRS.map(p => [p.names, p.ids, p.level]), 'те же пары, что в расчёте боя');
  const price = { FIREDUST_DAGGER: 1e6, MAWDUST_DAGGER: 1.1e6, BURSTFIRE_DAGGER: 8e6, BURSTMAW_DAGGER: 8.3e6 }, slayers = { blaze: 4 }, levels = { combat: 40 };
  const one = ctxOf({ own: ['FIREDUST_DAGGER', 'MAWDUST_DAGGER', 'BURSTFIRE_DAGGER'], price, slayers, levels }), id = 'item:BURSTFIRE_DAGGER';
  assert.equal(statusOf(one, id).done, false, 'одного кинжала мало');
  assert.deepEqual(setNeeds(one, ['BURSTFIRE_DAGGER', 'BURSTMAW_DAGGER']), ['BURSTMAW_DAGGER']);
  const out = []; ladderRules(one, x => out.push(x), 'blaze-slayer-weapon');
  const step = out.find(x => x.id === 'gear-blaze-slayer-weapon');
  assert.match(step.title, /добери Mawdredge Dagger/);
  assert.equal(step.cost, 8.3e6);
  assert.deepEqual([step.via, step.items], ['ah', ['BURSTMAW_DAGGER']]);
  const both = ctxOf({ own: ['BURSTFIRE_DAGGER', 'BURSTMAW_DAGGER'], price, slayers, levels });
  assert.equal(statusOf(both, id).done, true);
  const none = ctxOf({ own: ['FIREDUST_DAGGER', 'MAWDUST_DAGGER'], price, slayers, levels }), way = goodsWay(none, ['BURSTFIRE_DAGGER', 'BURSTMAW_DAGGER']);
  assert.equal(way.ah, 16.3e6, 'цена пары, а не одного');
});

test('Bloodbadge — на Vampiric Timecharm и Vampire Dentist Relic: кто их сделал, тому снова не нужен', () => {
  const id = 'item:BLOODBADGE';
  assert.equal(MILESTONES[id].title, 'Bloodbadge');
  assert.equal(statusOf(ctxOf(), id).done, false);
  assert.equal(statusOf(ctxOf({ own: ['VAMPIRE_DENTIST_RELIC'] }), id).done, true);
});

test('Foraging: топоры и броня — ступени по Sweep; новичку сначала Fig Hew, который крафтят из своих брёвен', () => {
  const axes = ladder('foraging-axe').tiers.map(t => t.ids[0]), armor = ladder('foraging-armor').tiers.map(t => t.set || t.ids[0]);
  assert.deepEqual(axes, ['FIG_AXE', 'FIGSTONE_AXE', 'HELIX_CHOPPER']);
  assert.deepEqual(armor, ['CANOPY', 'FIG', 'HELIX_ARMOR']);
  assert.deepEqual(armor.map(x => ladderSetName(x)), ['Canopy Armor', 'Fig Armor', 'Helix Armor']);
  // на Auction House Fig Hew не продают: материалов на 4 800 Fig Log, а рецепт открывают 5 000 — это не помеха, а условие
  const price = { FIG_LOG: 12, ENCHANTED_FIG_LOG: 2000, STRETCHING_STICKS: 1800, FIGSTONE_AXE: 3.23e6 };
  const step = ladderNext(ctxOf({ coins: 5e5, price, levels: { foraging: 13 }, collections: {} }), 'foraging-axe');
  assert.equal(step.next.ids[0], 'FIG_AXE');
  assert.ok(step.step.cost > 0 && step.step.cost < 1e5, `${step.step.cost}`);
  assert.equal(step.step.via, 'craft');
  assert.ok(craftCollection(ctxOf({ collections: {} }), ['FIGSTONE_AXE']).dig >= LONG_DIG, 'Fig Log VI — 25 000 брёвен');
});

test('NPC: цены по списку магазина, а не со скидкой того, кто записывал базу NEU; второй топор — ещё и первый', () => {
  const coin = n => [{ id: 'SKYBLOCK_COIN', count: n }], sum = list => list.find(c => c.id === 'SKYBLOCK_COIN')?.count;
  assert.equal(sum(shopCost('CANOPY_HELMET', 'AMAURY_NPC', coin(116400))), 120000);
  assert.deepEqual(shopCost('DECENT_AXE', 'AMAURY_NPC', coin(1000000)).map(c => c.count), [1000000, 1]);
});

test('коллекции «Пути» — из справочника: есть Helix Log, Honeycomb, Ruby Veilshroom и Copper Ingot', () => {
  const names = new Set([...collections().values()].map(c => c.name));
  for (const n of ['Helix Log', 'Honeycomb', 'Ruby Veilshroom', 'Copper Ingot', 'Wheat']) assert.ok(names.has(n), `${n}: всего ${names.size}`);
});

test('снаряжение не по карману — от дешёвого к дорогому: Figstone Splitter раньше Fig Armor', () => {
  const price = { FIGSTONE_AXE: 3.23e6, FIG_HELMET: 2.5e6, FIG_CHESTPLATE: 4e6, FIG_LEGGINGS: 3.5e6, FIG_BOOTS: 3e6, HELIX_CHOPPER: 5.4e6, ...Object.fromEntries(['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(x => [`HELIX_ARMOR_${x}`, 8e6])) };
  const ctx = ctxOf({ own: ['FIG_AXE', 'CANOPY_HELMET', 'CANOPY_CHESTPLATE', 'CANOPY_LEGGINGS', 'CANOPY_BOOTS'], coins: 2e6, price, levels: { foraging: 16 } });
  const ids = planView(ctx, { focus: 'foraging', max: 200 }).now.map(s => s.id), at = id => ids.indexOf(`item:${id}`);
  assert.ok(at('FIGSTONE_AXE') >= 0 && at('FIG_HELMET') > at('FIGSTONE_AXE'), ids.join(' '));
});
