// Где взять аксессуар, почём и можно ли сейчас: NPC с условием и по событию, обмен, бесплатное (parse/acc-meta.js, catalog/shops.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neu } from '../src/neu.js';
import { prices } from '../src/prices.js';
import { setItemsResource, resourceReqs, _meta } from '../src/lib/item-props.js';
import { itemAccess } from '../src/calc/item-access.js';
import { trophyRank } from '../src/catalog/sources/hypixel.js';
import { offerTerms, floorReqs } from '../src/catalog/shops.js';
import { codexRarity, registerCost, FREE_ACCESSORIES } from '../src/catalog/accessory-bag.js';
import { shopReqRu } from '../src/analysis/obtain.js';
import { analyzeAccessories } from '../src/parse/gear.js';
import { wayOf, accSteps, reqOf } from '../src/parse/acc-meta.js';
import { accessoryRules, bagNote } from '../src/advisor/lib/rules/economy.js';
import { profileMode } from '../src/lib/profile-mode.js';
import { setCatalog, getCatalog } from '../src/plan/catalog-link.js';

const AP = { COMMON: 3, UNCOMMON: 5, RARE: 8, EPIC: 12, LEGENDARY: 16 };
const acc = (id, rarity, name, more = {}) => ({ id, name, rarity, type: 'ACCESSORY', recipes: [], lore: [...(more.noAp ? ['§7Без очков'] : [`§7Accessory Power: §6+${AP[rarity]}`]), `§9§l${rarity} ACCESSORY`], ...more });
const npc = (id, name, shops) => ({ id, name: `${name} (NPC)`, recipes: Object.entries(shops).map(([result, cost]) => ({ type: 'npc_shop', cost: [].concat(cost), result: `${result}:1` })) });
const NEW = ['COMBAT', 'MINING', 'FARMING', 'FISHING', 'FORAGING', 'HUSBANDRY'].map(s => `PERSONAL_COMPACTOR_${s}_4000`);
const ITEMS = [
  acc('INTIMIDATION_TALISMAN', 'COMMON', 'Intimidation Talisman'), acc('GENERAL_MEDALLION', 'LEGENDARY', "General's Medallion"), acc('NEW_YEAR_CAKE_BAG', 'UNCOMMON', 'New Year Cake Bag'),
  acc('BRONZE_TOOTH', 'UNCOMMON', 'Bronze Tooth'), acc('SHADY_RING', 'UNCOMMON', 'Shady Ring'), acc('CROOKED_ARTIFACT', 'RARE', 'Crooked Artifact'),
  acc('WHITE_GIFT_TALISMAN', 'COMMON', 'White Gift Talisman'), acc('SPEED_TALISMAN', 'COMMON', 'Speed Talisman'), acc('LONELY_RING', 'RARE', 'Lonely Ring'),
  acc('JACOBUS_REGISTER', 'LEGENDARY', 'Jacobus Register'), acc('BEASTSLAYERS_CODEX', 'COMMON', "Beastslayer's Codex"),
  acc('PERSONAL_COMPACTOR_7000', 'EPIC', 'Personal Compactor 7000', { noAp: true }), ...NEW.map(id => acc(id, 'COMMON', id)),
  npc('COMBAT_MERCHANT_NPC', 'Combat Merchant', { INTIMIDATION_TALISMAN: 'SKYBLOCK_COIN:10000' }), npc('ZODD_NPC', 'Zodd', { GENERAL_MEDALLION: 'SKYBLOCK_COIN:1000000' }),
  npc('BAKER_NPC', 'Baker', { NEW_YEAR_CAKE_BAG: 'SKYBLOCK_COIN:250000' }), npc('EINARY_NPC', 'Einary', { WHITE_GIFT_TALISMAN: 'SKYBLOCK_NORTH_STAR:20' }),
  npc('LUCIUS_NPC', 'Lucius', { SHADY_RING: 'SKYBLOCK_COIN:500000', CROOKED_ARTIFACT: ['SKYBLOCK_COIN:2000000', 'SHADY_RING:1'] }),
  { id: 'SKYBLOCK_NORTH_STAR', name: 'North Star', recipes: [] }, { id: 'SUGAR', name: 'Sugar', recipes: [] }, { id: 'ENCHANTED_SUGAR', name: 'Enchanted Sugar', recipes: [] },
];
const BIN = { SPEED_TALISMAN: 40_000, NEW_YEAR_CAKE_BAG: 900_000 };
const DAY = 86_400_000, CHRISTMAS = Date.UTC(2026, 11, 25, 18); // Early Spring: до New Year Celebration пять дней, реальный декабрь
function withBase(fn) {
  const old = { items: neu.items, constants: neu.constants }, oldP = { bin: prices.bin, bazaar: prices.bazaar, sold: prices.sold }, meta = [..._meta];
  neu.items = new Map(ITEMS.map(i => [i.id, i])); neu.constants = { misc: { talisman_upgrades: { SHADY_RING: ['CROOKED_ARTIFACT'] } } };
  prices.bin = new Map(Object.entries(BIN).map(([k, price]) => [k, { price }])); prices.sold = { hourly: {}, samples: {} }; prices.bazaar = new Map();
  setItemsResource([{ id: 'JACOBUS_REGISTER', soulbound: 'SOLO' }, { id: 'BEASTSLAYERS_CODEX', soulbound: 'SOLO' }, { id: 'LONELY_RING' }]);
  try { return fn(); } finally { Object.assign(neu, old); Object.assign(prices, oldP); _meta.clear(); for (const [k, v] of meta) _meta.set(k, v); }
}
const own = (id, rarity, more = {}) => ({ id, name: id, rarity, lore: [`§7Accessory Power: §6+${AP[rarity]}`, `§l${rarity} ACCESSORY`], recomb: false, ...more });
const player = (talismans = [], more = {}) => ({ magicalPower: 0, slayers: {}, skills: {}, collections: { REDSTONE: 5000 }, bagUpgrades: 0, dungeons: { catacombs: { level: 10 }, floors: {}, masterFloors: {} }, ...more, inv: { talismans, ...(more.inv || {}) } });
const at = (id, member = player(), o = {}) => wayOf(id, { member, now: CHRISTMAS, ...o });
/** Справочник из одних рецептов: { вещь: { материал: сколько } } */
function withRecipes(recipes, bazaar, fn) {
  const old = getCatalog(), items = {}, sources = {}, card = id => (items[id] ||= { id, sources: [] });
  for (const [id, mats] of Object.entries(recipes)) {
    card(id).sources.push(`craft:${id}`);
    sources[`craft:${id}`] = { id: `craft:${id}`, kind: 'craft', output: id, count: 1, inputs: Object.entries(mats).map(([x, count]) => ({ id: card(x).id, count })) };
  }
  return withBase(() => {
    prices.bazaar = new Map(Object.entries(bazaar).map(([k, buy]) => [k, { buy, sell: buy * 0.9 }]));
    setCatalog({ items, sources, nodes: {} });
    try { return fn(); } finally { setCatalog(old); }
  });
}

test('условия продажи — из справочника: событие NPC, событие одной вещи, этаж подземелья, покупки на Dark Auction', () => {
  assert.equal(offerTerms('NEW_YEAR_CAKE_BAG', 'BAKER_NPC').event, 'new_year_celebration');
  assert.equal(offerTerms(null, 'FEAR_MONGERER_NPC').around, 1);
  assert.equal(offerTerms(null, 'EINARY_NPC').event, 'jerry_workshop');
  assert.equal(offerTerms('WHITE_GIFT_TALISMAN', 'EINARY_NPC').event, 'december', 'у Gift Talisman срок свой');
  assert.deepEqual([offerTerms('GENERAL_MEDALLION', 'ZODD_NPC').reqNode, offerTerms(null, 'ZODD_NPC').reqNode], ['floor:F5', undefined]);
  // событие ноды NPC (правка владельца в справочнике) главнее записанного в фактах
  assert.equal(offerTerms(null, 'BAKER_NPC', { event: 'traveling_zoo' }).event, 'traveling_zoo');
  assert.deepEqual(floorReqs('floor:F5'), [{ type: 'DUNGEON_SKILL', dungeon_type: 'CATACOMBS', level: 14 }, { type: 'DUNGEON_TIER', dungeon_type: 'CATACOMBS', tier: 4 }]);
  assert.deepEqual(floorReqs('skill:combat:15'), []);
  assert.deepEqual([1, 3, 7].map(n => shopReqRu(`Dark Auction purchases: ${n}`)), ['1 покупка на Dark Auction', '3 покупки на Dark Auction', '7 покупок на Dark Auction']);
  assert.deepEqual([shopReqRu('Miria Milestone I'), shopReqRu(null)], ['Miria Milestone I', null]);
});

test('требования вещи: свежий ответ Hypixel раньше снимка, звания Odger и Ribery — как в игре', () => {
  const m = { slayers: { wolf: { level: 4 } } }, saved = [..._meta];
  const wolf = level => ({ type: 'SLAYER', slayer_boss_type: 'wolf', level });
  try {
    setItemsResource([]);
    assert.equal(resourceReqs('RED_CLAW_RING'), null);
    // снимок поправлен по патчу 0.28 (8.12.2026): Red Claw Ring и Mana Flux — 4, Mastiff — 5
    assert.deepEqual(['RED_CLAW_RING', 'MANA_FLUX_POWER_ORB', 'MASTIFF_HELMET', 'EDIBLE_MACE'].map(id => itemAccess({ id }, m).ok), [true, true, false, true]);
    setItemsResource([{ id: 'RED_CLAW_RING', requirements: [wolf(9)] }, { id: 'MASTIFF_HELMET' }]);
    assert.equal(itemAccess({ id: 'RED_CLAW_RING' }, m).missing[0].text, 'Wolf Slayer 9', 'после патча требование меняется само');
    assert.equal(itemAccess({ id: 'MASTIFF_HELMET' }, m).ok, true, 'Hypixel требование снял — снимок его не возвращает');
  } finally { setItemsResource([]); _meta.clear(); for (const [k, v] of saved) _meta.set(k, v); }
  assert.deepEqual([trophyRank({ trophy_type: 'LAVA', reward: 'SILVER' }), trophyRank({ trophy_type: 'FROG', reward: 'DIAMOND' })], ['Adept Trophy Fisher', 'Master Frog Collector']);
});

test('где взять: цена, NPC и условие — об одном и том же способе', () => withBase(() => {
  assert.deepEqual(at('INTIMIDATION_TALISMAN'), { how: 'npc', at: 'npc', price: 10_000, npc: 'Combat Merchant' });
  // Zodd стоит на Floor V и выше: пока этаж закрыт, у него не купить
  assert.deepEqual([at('GENERAL_MEDALLION').locked, at('GENERAL_MEDALLION').cond], ['Catacombs 14 и пройти F4', undefined]);
  const deep = player([], { dungeons: { catacombs: { level: 20 }, floors: { 4: 3 }, masterFloors: {} } });
  assert.deepEqual(at('GENERAL_MEDALLION', deep), { how: 'npc', at: 'npc', price: 1e6, npc: 'Zodd' });
  // покупок на Dark Auction в профиле не видно — это условие, а не «можно купить»
  assert.equal(at('SHADY_RING').cond, '1 покупка на Dark Auction');
  // своё кольцо Lucius берёт в обмен: в цене только монеты
  const swap = at('CROOKED_ARTIFACT', player(), { own: new Map([['SHADY_RING', {}]]) });
  assert.deepEqual([swap.price, swap.swap, swap.cond], [2e6, true, '3 покупки на Dark Auction']);
  assert.deepEqual([at('CROOKED_ARTIFACT').price, at('CROOKED_ARTIFACT').pay], [0, '2 млн монет + 1× Shady Ring']);
  assert.deepEqual(at('SPEED_TALISMAN'), { how: 'ah', at: 'ah', price: 40_000 });
  assert.equal(at('LONELY_RING').at, null);
}));

test('NPC продаёт только в событие: сколько ждать, а пока его нет — цена рынка', () => withBase(() => {
  const noLots = () => { const bin = prices.bin; prices.bin = new Map(); try { return at('NEW_YEAR_CAKE_BAG'); } finally { prices.bin = bin; } };
  assert.deepEqual(noLots(), { how: 'npc', at: 'npc', price: 250_000, npc: 'Baker', wait: 'только в New Year Celebration, примерно через 5 дн.' });
  assert.deepEqual([at('NEW_YEAR_CAKE_BAG').at, at('NEW_YEAR_CAKE_BAG').price], ['ah', 900_000], 'Baker ушёл — купить можно на аукционе');
  const party = at('NEW_YEAR_CAKE_BAG', player(), { now: Date.UTC(2026, 11, 30, 17, 10) });
  assert.deepEqual([party.at, party.price, party.wait], ['npc', 250_000, undefined]);
  // Gift Talisman — за North Star и только в реальном декабре
  const gift = at('WHITE_GIFT_TALISMAN');
  assert.deepEqual([gift.how, gift.price, gift.pay, gift.wait], ['trade', 0, '20 North Stars', undefined]);
  assert.match(at('WHITE_GIFT_TALISMAN', player(), { now: CHRISTMAS + 30 * DAY }).wait, /^только в реальном декабре, примерно через \d+ дн\.$/);
}));

test('Beastslayer’s Codex: редкость по вехе Bestiary, бесплатно; до первой вехи — условие', () => withBase(() => {
  assert.deepEqual([12, 50, 262, 999].map(codexRarity), [null, 'COMMON', 'LEGENDARY', 'MYTHIC']);
  const row = (ms, talismans = []) => analyzeAccessories(player(talismans, { bestiaryMilestone: ms }), { now: CHRISTMAS });
  const a = row(212), codex = a.missing.find(r => r.id === 'BEASTSLAYERS_CODEX');
  assert.deepEqual([codex.rarity, codex.gain, codex.price, codex.locked], ['EPIC', 12, 0, undefined]);
  assert.deepEqual(a.free.map(f => [f.id, f.gain, f.slots]), [['BEASTSLAYERS_CODEX', 12, 1]]);
  assert.match(a.free[0].text, /^Bestiary Milestone 212 уже есть: забери у Bramass Beastslayer .* Если Codex потерян, его продаёт Rusty за 1 млн$/);
  assert.ok(!a.steps.some(s => s.id === 'BEASTSLAYERS_CODEX'), 'в очередь покупок бесплатное не ставим');
  // свой Codex отстал от вехи — достаточно подержать его в инвентаре
  const mine = row(262, [own('BEASTSLAYERS_CODEX', 'EPIC')]).free[0];
  assert.deepEqual([mine.gain, mine.slots], [4, 0]);
  assert.match(mine.text, /подержи Codex в инвентаре, и редкость вырастет до Legendary/);
  assert.deepEqual(row(212, [own('BEASTSLAYERS_CODEX', 'EPIC')]).free, []);
  const early = row(12);
  assert.deepEqual([early.free, early.missing.find(r => r.id === 'BEASTSLAYERS_CODEX').locked], [[], 'Bestiary Milestone 50']);
}));

test('списанный Personal Compactor: очков не даёт, но меняется на новые для скиллов — только на те, которых ещё нет', () => withBase(() => {
  const old = { id: 'PERSONAL_COMPACTOR_7000', name: 'Personal Compactor 7000', rarity: 'EPIC', lore: ['§7This legacy item no longer compacts materials.', '§l EPIC ACCESSORY'], recomb: false };
  const a = analyzeAccessories(player([old, own(NEW[0], 'COMMON')]), { now: CHRISTMAS }), f = a.free[0];
  assert.deepEqual([f.id, f.ids.length, f.gain, f.slots], ['PERSONAL_COMPACTOR_7000', 5, 15, 5]);
  assert.match(f.text, /\/reclaim .* до 6 шт\.$/);
  const row = a.list.find(x => x.id === 'PERSONAL_COMPACTOR_7000');
  assert.deepEqual([row.legacy, !!row.canRecomb, row.next || null], [true, false, null], 'ни Recombobulator, ни «следующая версия»');
  assert.deepEqual(analyzeAccessories(player([own(NEW[0], 'COMMON')]), { now: CHRISTMAS }).free, []);
  assert.equal(FREE_ACCESSORIES.reclaim.to.length, 6);
}));

test('Jacobus Register: подарок за пятую покупку слотов — один шаг, дальше часть слотов уже оплачена', () => withBase(() => {
  assert.deepEqual([0, 3, 5].map(registerCost), [3_350_000, 2_500_000, 0]);
  assert.deepEqual(at('JACOBUS_REGISTER', player([], { bagUpgrades: 2 })), { how: 'npc', at: 'npc', price: 3e6, npc: 'Jacobus', buys: 3 });
  // подарок уже был, а предмета нет: потерянный продаёт Rusty
  assert.deepEqual([at('JACOBUS_REGISTER', player([], { bagUpgrades: 9 })).npc, at('JACOBUS_REGISTER', player([], { bagUpgrades: 9 })).price], ['Rusty', 2e6]);
  const row = (id, price, gain, more = {}) => ({ id, name: id, rarity: 'RARE', price, gain, family: [id], ...more });
  const reg = row('JACOBUS_REGISTER', 3e6, 16, { buys: 3 });
  // за 1 AP подарок дешевле аксессуаров по 2 млн со слотом: сначала он, потом пять мест (шесть слотов минус сам подарок) бесплатны
  const s = accSteps({ list: [], missing: [reg, ...[1, 2, 3, 4, 5, 6].map(i => row(`A${i}`, 2e6, 8))], bag: { free: 0, bought: 2 } }).steps;
  assert.deepEqual([s[0].id, s[0].cost, s[0].slots, s[0].buys], ['JACOBUS_REGISTER', 3e6, 6, 3]);
  assert.deepEqual(s.slice(1).map(x => x.slot || 0), [0, 0, 0, 0, 0, 1e6], 'седьмой слот — уже шестая покупка');
  // дешёвые аксессуары на своих местах — раньше подарка
  assert.deepEqual(accSteps({ list: [], missing: [reg, row('CHEAP', 50_000, 8)], bag: { free: 3, bought: 2 } }).steps.map(x => x.id), ['CHEAP', 'JACOBUS_REGISTER']);
}));

const steps = ctx => { const out = []; accessoryRules({ market: true, hasPrices: true, liquid: 50e6, price: () => 0, buy: () => 0, ...ctx }, s => out.push(s)); return id => out.find(s => s.id === id); };

test('план: бесплатное — отдельным шагом, «сейчас не продают» и «в профиле не видно» — не в покупках', () => {
  const buy = (id, cost, more = {}) => ({ kind: 'buy', id, name: id, rarity: 'RARE', cost, gain: 8, ...more });
  const m = { magicalPower: 900, inv: { talismans: [] }, collections: { REDSTONE: 1600 }, bagUpgrades: 0 };
  const list = [buy('HERE', 300_000, { at: 'npc', npc: 'Combat Merchant' }), buy('BAG', 250_000, { at: 'npc', npc: 'Baker', wait: 'только в New Year Celebration, примерно через 5 дн.' }), buy('RING', 500_000, { at: 'npc', npc: 'Lucius', cond: '1 покупка на Dark Auction' }),
    buy('REG', 3e6, { gain: 16, slots: 6, buys: 3, at: 'npc', npc: 'Jacobus' })];
  const free = [{ id: 'BEASTSLAYERS_CODEX', name: "Beastslayer's Codex", gain: 12, slots: 1, text: 'забери' }];
  const by = steps({ m, acc: { count: 40, missing: [], steps: list, free } });
  const s = by('mp-cheap');
  assert.deepEqual(s.items, ['HERE', 'REG']);
  assert.equal(s.cost, 3_300_000);
  assert.match(s.how[0], /у NPC Combat Merchant$/);
  assert.match(s.how[1], /подарок за 5-ю покупку у Jacobus: докупи ещё 6 слотов в сумке за ~3 млн$/);
  assert.ok(s.how.includes('Сейчас этого не продают: BAG (~250 тыс., только в New Year Celebration, примерно через 5 дн.)'), s.how.join('\n'));
  const f = by('mp-free');
  assert.equal(f.title, 'Забери бесплатные аксессуары: до +12 AP');
  assert.deepEqual([f.cost, f.items], [undefined, ['BEASTSLAYERS_CODEX']]);
  assert.equal(steps({ m, acc: { count: 40, missing: [], steps: list, free: [] } })('mp-free'), undefined);
  // мало слотов: сначала бесплатные за Redstone, потом покупка у Jacobus
  assert.match(bagNote(m, 36, 8).replace(/\s/g, ' '), /собери 5 000 Redstone \(есть 1 600\): коллекция даст ещё \+12 слотов бесплатно\. Потом следующие \+2 слота продаёт Jacobus за 100 тыс\./);
});

test('Ironman: аксессуар NPC с условием или по событию — отдельной строкой, а не «добудь»', () => withBase(() => {
  const mode = profileMode('ironman'), m = player([], { gameMode: 'ironman' });
  const a = analyzeAccessories(m, { now: CHRISTMAS });
  const by = steps({ m, acc: a, market: false, mode, opts: { items: neu.items }, obtain: id => ({ kind: 'npc', coins: 10_000, text: `купить у NPC (${id})` }) });
  const s = by('mp-cheap');
  assert.ok(s.items.includes('INTIMIDATION_TALISMAN'));
  for (const id of ['GENERAL_MEDALLION', 'SHADY_RING', 'NEW_YEAR_CAKE_BAG', 'BEASTSLAYERS_CODEX']) assert.ok(!s.items.includes(id), id);
  assert.ok(s.how.some(h => h === 'Проверь условие, в профиле его не видно: Shady Ring (1 покупка на Dark Auction, у NPC Lucius ~500 тыс.)'), s.how.join('\n'));
  assert.ok(s.how.some(h => /^Сейчас этого не продают: New Year Cake Bag \(~250 тыс\., только в New Year Celebration/.test(h)), s.how.join('\n'));
}));

test('рецепт: уровень Slayer в тексте игры важнее отставшего поля slayer_req', () => withBase(() => {
  neu.items.set('HUNTER_TALISMAN', acc('HUNTER_TALISMAN', 'UNCOMMON', 'Ethologist Talisman', { crafttext: 'Requires: Wolf Slayer 6', slayer_req: 'WOLF_7' }));
  assert.equal(reqOf('HUNTER_TALISMAN', { slayers: { wolf: { level: 6 } } }), null);
  assert.match(reqOf('HUNTER_TALISMAN', { slayers: { wolf: { level: 5 } } }), /Wolf Slayer 6/);
}));

test('рецепт: коллекция закрыта, даже если её предмет в NEU пишется с номером (Lapis Lazuli — INK_SACK-4) или в снимке Hypixel её ещё нет', () => withBase(() => {
  const ring = req => neu.items.set('SPEED_TALISMAN', { ...neu.items.get('SPEED_TALISMAN'), crafttext: `Requires: ${req}` });
  ring('Lapis Lazuli IV');
  assert.match(reqOf('SPEED_TALISMAN', player()), /Lapis Lazuli IV/);
  assert.equal(reqOf('SPEED_TALISMAN', player([], { collections: { 'INK_SACK:4': 5_000 } })), null); // порог — из ресурса Hypixel
  neu.items.set('LOG-9', acc('LOG-9', 'COMMON', 'Moon Log', {}));
  neu.items = new Map(neu.items); // база обновилась — словарь коллекций тоже
  ring('Moon Log II');
  assert.match(reqOf('SPEED_TALISMAN', player([], { unlockedCollTiers: ['LOG:9_1'] })), /Moon Log II/);
  assert.equal(reqOf('SPEED_TALISMAN', player([], { unlockedCollTiers: ['LOG:9_2'] })), null);
}));

test('крафт: материалы заметно дешевле готового — цена, рецепт и способ о крафте', () => {
  const ring = { SPEED_TALISMAN: 1, ENCHANTED_SUGAR: 2 }, base = { SPEED_TALISMAN: { SUGAR: 48 }, LONELY_RING: ring, ENCHANTED_SUGAR: { SUGAR: 160 }, INTIMIDATION_TALISMAN: { SUGAR: 10 } };
  withRecipes(base, { SUGAR: 500, ENCHANTED_SUGAR: 90_000 }, () => {
    assert.deepEqual(at('SPEED_TALISMAN'), { how: 'craft', at: 'craft', price: 24_000, parts: '48× Sugar' });
    prices.bazaar.set('SUGAR', { buy: 700, sell: 600 });
    assert.deepEqual([at('SPEED_TALISMAN').at, at('SPEED_TALISMAN').price], ['ah', 40_000], 'на пятую часть и меньше — собирать незачем');
    prices.bazaar.set('SUGAR', { buy: 500, sell: 400 });
    // рецепт ещё закрыт (Slayer, коллекция): только готовый
    neu.items.set('SPEED_TALISMAN', { ...neu.items.get('SPEED_TALISMAN'), crafttext: 'Requires: Zombie Slayer 3' });
    assert.equal(at('SPEED_TALISMAN').at, 'ah');
    assert.equal(at('SPEED_TALISMAN', player([], { slayers: { zombie: { level: 3 } } })).at, 'craft');
  });
  withRecipes(base, { SUGAR: 500, ENCHANTED_SUGAR: 90_000 }, () => {
    prices.bin.set('LONELY_RING', { price: 300_000 });
    // Enchanted Sugar — готовый с Bazaar (90 тыс.), а не из 160 Sugar за 80 тыс.; Speed Talisman на Bazaar нет — его делают сами
    assert.deepEqual(at('LONELY_RING'), { how: 'craft', at: 'craft', price: 204_000, parts: 'Speed Talisman + 2× Enchanted Sugar' });
    // своя младшая версия идёт в рецепт
    assert.deepEqual(at('LONELY_RING', player(), { own: new Map([['SPEED_TALISMAN', {}]]) }), { how: 'craft', at: 'craft', price: 180_000, parts: 'Speed Talisman + 2× Enchanted Sugar', swap: true });
    prices.bin.set('LONELY_RING', { price: 250_000 });
    assert.equal(at('LONELY_RING').at, 'ah');
    // лотов нет — остаётся крафт, почём бы он ни вышел
    prices.bin.delete('LONELY_RING');
    prices.sold = { hourly: {}, samples: { LONELY_RING: [[Date.now(), 100_000]] } };
    assert.deepEqual([at('LONELY_RING').at, at('LONELY_RING').noLots], ['craft', undefined]);
    // у NPC дешевле, чем собирать; без рынка (Ironman) цену материалов не считаем
    assert.deepEqual([at('INTIMIDATION_TALISMAN').at, at('INTIMIDATION_TALISMAN').price, at('INTIMIDATION_TALISMAN').forge], ['craft', 5000, undefined]);
    getCatalog().sources['craft:INTIMIDATION_TALISMAN'].kind = 'forge'; // Titanium Talisman, Relic of Power: рецепт не верстака, а Forge
    assert.equal(at('INTIMIDATION_TALISMAN').forge, true);
    prices.bazaar.set('SUGAR', { buy: 900, sell: 800 });
    assert.deepEqual([at('INTIMIDATION_TALISMAN').at, at('INTIMIDATION_TALISMAN').price], ['npc', 10_000]);
    assert.equal(at('LONELY_RING', player(), { mode: profileMode('ironman') }).at, null);
  });
});

test('крафт в очереди и в совете: доплаты за старую версию нет, рецепт назван', () => withRecipes({ LONELY_RING: { SPEED_TALISMAN: 1, SUGAR: 10 } }, { SUGAR: 500 }, () => {
  neu.constants.misc.talisman_upgrades.SPEED_TALISMAN = ['LONELY_RING'];
  prices.bin.set('LONELY_RING', { price: 300_000 });
  const m = player([own('SPEED_TALISMAN', 'COMMON', { name: 'Speed Talisman' })], { magicalPower: 3 }), a = analyzeAccessories(m, { now: CHRISTMAS });
  const row = a.missing.find(r => r.id === 'LONELY_RING');
  assert.deepEqual([row.at, row.price, row.fullPrice, row.gain, row.perMp], ['craft', 5000, 5000, 5, 1000]);
  const step = a.steps.find(s => s.target === 'LONELY_RING');
  assert.deepEqual([step.kind, step.at, step.cost, step.parts], ['tier', 'craft', 5000, 'Speed Talisman + 10× Sugar']);
  const s = steps({ m, acc: { count: 1, missing: [], free: [], steps: [step] } })('mp-cheap');
  assert.equal(s.title, 'Докупи или скрафти 1 выгодный аксессуар по карману: +5 AP за ~5 тыс.');
  assert.equal(s.how[0], 'Lonely Ring — +5 AP, ~5 тыс. (1 тыс. за 1 AP), скрафти: Speed Talisman + 10× Sugar');
  // Forge — не верстак: Titanium Talisman, Relic of Power
  getCatalog().sources['craft:LONELY_RING'].kind = 'forge';
  const forged = analyzeAccessories(m, { now: CHRISTMAS }).steps.find(x => x.target === 'LONELY_RING');
  assert.equal(steps({ m, acc: { count: 1, missing: [], free: [], steps: [forged] } })('mp-cheap').how[0], 'Lonely Ring — +5 AP, ~5 тыс. (1 тыс. за 1 AP), сделай в Forge: Speed Talisman + 10× Sugar');
}));
