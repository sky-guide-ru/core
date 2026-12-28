import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalog, priceCard, createResolver, sourcesFor } from '../src/catalog/index.js';
import { reqOf, obtainmentOf, fromHypixel } from '../src/catalog/sources/hypixel.js';
import { familyRank } from '../src/catalog/nodes/upgrades.js';
import { onlyIn, sourceOpen } from '../src/catalog/modes.js';
import { doubtful } from '../src/catalog/modes.js';
import { waysFor } from '../src/wiki/ways.js';
import { obtainHint } from '../src/lib/npc-shop.js';

// Мини-выборка в форме настоящих данных: Hypixel items/collections/skills, NEU (как src/neu.js parseItem), SkyHanni
const hypixel = {
  lastUpdated: 1,
  items: [
    { id: 'HARDENED_DIAMOND_CHESTPLATE', name: 'Hardened Diamond Chestplate', tier: 'RARE', category: 'CHESTPLATE', stats: { DEFENSE: 120 }, npc_sell_price: 5120,
      upgrade_costs: [[{ type: 'ESSENCE', essence_type: 'DIAMOND', amount: 5 }]], museum_data: { game_stage: 'INTERMEDIATE', category: 'COMBAT', donation_xp: 3 } },
    { id: 'HYPERION', name: 'Hyperion', tier: 'LEGENDARY', category: 'SWORD', stats: { DAMAGE: 260, INTELLIGENCE: 350 }, requirements: [{ type: 'DUNGEON_TIER', dungeon_type: 'CATACOMBS', tier: 7 }],
      gemstone_slots: [{ slot_type: 'SAPPHIRE', costs: [{ type: 'COINS', coins: 250000 }, { type: 'ITEM', item_id: 'FLAWLESS_SAPPHIRE_GEM', amount: 4 }] }], dungeon_item: true },
    { id: 'ENCHANTED_DIAMOND', name: 'Enchanted Diamond', tier: 'UNCOMMON', npc_sell_price: 1280 },
    { id: 'SOUL_THING', name: 'Soul Thing', tier: 'EPIC', soulbound: 'SOLO', obtainment: 'Purchased from {npc:anita} in {zone:garden}.', SHINY_NEW_FIELD: true },
  ],
  collections: { collections: { MINING: { items: { DIAMOND: { name: 'Diamond', tiers: [{ tier: 7, amountRequired: 10000, unlocks: ['Hardened Diamond Chestplate Recipe', '+4 SkyBlock XP'] }] } } } } },
  skills: { skills: { COMBAT: { levels: [{ level: 15, totalExpRequired: 67425, unlocks: ['Luxurious Spool Power Stone', '+30,000 Coins'] }] } } },
};
const neuItem = (id, name, extra = {}) => [id, { id, name, lore: [], recipes: [], info: [], ...extra }];
const neu = {
  items: new Map([
    neuItem('HARDENED_DIAMOND_CHESTPLATE', 'Hardened Diamond Chestplate', { rarity: 'RARE', type: 'CHESTPLATE', recipe: { A1: 'ENCHANTED_DIAMOND:8' }, lore: ['§7Defense: §a+120', '§6Full Set Bonus: Tough (4/4)'] }),
    neuItem('HARDENED_DIAMOND_HELMET', 'Hardened Diamond Helmet', { rarity: 'RARE', type: 'HELMET' }),
    neuItem('ENCHANTED_DIAMOND', 'Enchanted Diamond', { rarity: 'UNCOMMON', lore: ['§9§lUNCOMMON'] }),
    neuItem('LUXURIOUS_SPOOL', 'Luxurious Spool'),
    neuItem('SHARK_FIN', 'Shark Fin', { rarity: 'RARE' }),
    neuItem('BLOBFISH_BRONZE', 'Blobfish BRONZE', { rarity: 'COMMON' }),
    neuItem('LURE;1', 'Lure I'),
    neuItem('OLD_JUNK', 'Old Junk', { lore: ['it rarely appears!'], type: 'it rarely appears!' }),
    neuItem('BLUE_SHARK_SC', 'Blue Shark', { recipes: [{ type: 'drops', name: '§bBlue Shark', level: 52, drops: [{ id: 'SHARK_FIN:2', chance: '100%' }] }] }),
    neuItem('ANITA_NPC', 'Anita', { island: 'garden', x: 1, y: 2, z: 3, recipes: [{ type: 'npc_shop', result: 'HYPERION', cost: ['SKYBLOCK_COIN:1000000'] }] }),
  ]),
  constants: { islands: { area_names: { garden: 'The Garden', hub: 'Hub' }, teleporters: [{ from: 'hub', to: 'garden' }] }, leveling: { slayer_xp: { zombie: [5, 15] }, catacombs: [50, 75] } },
};
const skyhanni = {
  constants: {
    FishingProfitItems: { categories: { Water: ['SHARK_FIN', 'LURE', 'NOPE_ITEM'], 'Trophy Fish': ['BLOBFISH_BRONZE'] } },
    TrophyFish: { trophy_fish: { blobfish: { displayName: '§fBlobfish', description: '§7Caught everywhere.', rate: 25, fillet: { bronze: 4 } } } },
    SeaCreatures: { SHARK: { sea_creatures: { 'Blue Shark': { fishing_experience: 650, rarity: 'RARE' } } }, PARK: { sea_creatures: { 'Night Squid': { rarity: 'COMMON' } } } },
    Unused: {},
  },
  islandGraphs: { HUB: { 0: { Position: '1:2:3', Name: 'Bank', Tags: ['npc'], Neighbours: {} }, 1: { Position: '4:5:6', Neighbours: {} } } },
};
const cat = buildCatalog({ hypixel, neu, skyhanni, now: Date.UTC(2026, 11, 3) });

test('карточка склеивает Hypixel и NEU и помнит источник поля', () => {
  const c = cat.items.HARDENED_DIAMOND_CHESTPLATE;
  assert.equal(c.rarity, 'RARE');
  assert.deepEqual(c.stats, { defense: 120 });
  assert.equal(c.from.stats, 'hypixel');
  assert.equal(c.gameStage, 'INTERMEDIATE');
  assert.equal(c.slot, 'chest');
  assert.equal(c.kind, 'armor');
  assert.equal(c.setBonus, 'Tough');
  assert.deepEqual(c.in, ['hypixel', 'neu']);
  assert.equal(cat.items.OLD_JUNK.category, undefined, 'обрывок описания не становится типом');
});

test('мобы и NPC — узлы, а не вещи', () => {
  assert.equal(cat.items.BLUE_SHARK_SC, undefined);
  assert.equal(cat.items.ANITA_NPC, undefined);
  assert.equal(cat.nodes['npc:ANITA_NPC'].island, 'garden');
  const shark = cat.nodes['mob:BLUE_SHARK_SC'];
  assert.equal(shark.kind, 'sea_creature');
  assert.deepEqual(shark.fishing.areas, ['SHARK']);
  assert.equal(cat.nodes['mob:SH_NIGHT_SQUID'].kind, 'sea_creature', 'морской моб без дропа в NEU всё равно попадает в граф');
});

test('источники: крафт, дроп, NPC, улов рыбалки; рёбра графа', () => {
  const s = cat.items.HARDENED_DIAMOND_CHESTPLATE.sources;
  assert.deepEqual(s, ['craft:HARDENED_DIAMOND_CHESTPLATE']);
  assert.ok(cat.items.SHARK_FIN.sources.includes('drop:SHARK_FIN'));
  assert.ok(!cat.items.SHARK_FIN.sources.includes('fishing:SHARK_FIN'), 'дроп морского существа — не улов');
  assert.deepEqual(cat.items.BLOBFISH_BRONZE.sources, ['fishing:BLOBFISH_BRONZE'], 'Trophy Fish из двух файлов — один источник');
  assert.equal(cat.sources['fishing:BLOBFISH_BRONZE'].condition, 'Caught everywhere.');
  assert.ok(cat.items['LURE;1'].sources.includes('fishing:LURE;1'), 'LURE из SkyHanni → книга LURE;1');
  const has = (from, to, type) => cat.edges.some(e => e.from === from && e.to === to && e.type === type);
  assert.ok(has('item:ENCHANTED_DIAMOND', 'item:HARDENED_DIAMOND_CHESTPLATE', 'ingredient_of'));
  assert.ok(has('collection:DIAMOND:7', 'item:HARDENED_DIAMOND_CHESTPLATE', 'unlocks'));
  assert.ok(has('skill:combat:15', 'item:LUXURIOUS_SPOOL', 'unlocks'));
  assert.ok(has('floor:F7', 'item:HYPERION', 'requires'));
  assert.ok(has('mob:BLUE_SHARK_SC', 'item:SHARK_FIN', 'drops'));
  assert.ok(has('npc:ANITA_NPC', 'item:HYPERION', 'sells'));
  assert.ok(has('item:HARDENED_DIAMOND_CHESTPLATE', 'set:HARDENED_DIAMOND', 'part_of'));
  assert.ok(has('island:hub', 'island:garden', 'travel'));
  assert.ok(cat.nodes['poi:HUB:0'] && !cat.nodes['poi:HUB:1'], 'в справочник идут только именованные точки');
});

test('режим профиля фильтрует способы получения, у вещей Ironman-ярлыка нет; «не продавать»', () => {
  assert.equal(cat.items.HARDENED_DIAMOND_CHESTPLATE.ironman, undefined);
  const iron = sourcesFor('HARDENED_DIAMOND_CHESTPLATE', cat, 'ironman');
  assert.equal(iron.mode, 'ironman');
  assert.equal(iron.market, false);
  assert.deepEqual(iron.sources.map(s => s.kind), ['craft']);
  assert.equal(iron.obtainable, true);
  assert.deepEqual(sourcesFor('SOUL_THING', cat, 'ironman').sources.map(s => s.kind), ['obtainment'], 'текст Hypixel «где взять» — свой способ получения');
  assert.equal(sourcesFor('ENCHANTED_DIAMOND', cat, 'bingo').obtainable, false);
  assert.equal(sourcesFor('ENCHANTED_DIAMOND', cat).obtainable, true, 'в обычном профиле можно купить');
  assert.equal(sourcesFor('SOUL_THING', cat).obtainable, true, 'soulbound не купить, но есть способ из текста Hypixel');
  assert.equal(sourcesFor('ENCHANTED_DIAMOND', cat, 'island').mode, 'island');
  assert.equal(cat.items.SOUL_THING.noSell, 'soulbound');
});

test('отчёт о покрытии', () => {
  const r = cat.report;
  assert.equal(r.totals.items, Object.keys(cat.items).length);
  assert.equal(r.fields.stats.from.hypixel, 2);
  assert.equal(r.newHypixelKeys.SHINY_NEW_FIELD, 1);
  assert.deepEqual(r.skyhanniUnused, ['Unused']);
  assert.deepEqual(r.unresolved.list.map(x => x.raw), ['NOPE_ITEM']);
  assert.ok(r.noSource.sample.some(x => x.id === 'SOUL_THING') === false, 'вещь с текстом «откуда» от Hypixel не в списке «без источника»');
  const next = buildCatalog({ hypixel: { ...hypixel, items: hypixel.items.slice(1) }, neu, skyhanni, prev: cat });
  assert.equal(next.report.diff.removedCount, 0, 'вещь NEU остаётся, даже если пропала у Hypixel');
  assert.ok(next.report.diff.changed.some(c => c.id === 'HARDENED_DIAMOND_CHESTPLATE'));
});

test('требования Hypixel превращаются в узлы графа', () => {
  assert.equal(reqOf({ type: 'SKILL', skill: 'COMBAT', level: 15 }).node, 'skill:combat:15');
  assert.equal(reqOf({ type: 'SLAYER', slayer_boss_type: 'zombie', level: 4 }).node, 'slayer:zombie:4');
  assert.equal(reqOf({ type: 'COLLECTION', collection: 'DIAMOND', tier: 7 }).node, 'collection:DIAMOND:7');
  // Master Mode — в dungeon_type (Spirit Mask: MASTER_CATACOMBS 4), а не в mode
  assert.deepEqual(reqOf({ type: 'DUNGEON_TIER', dungeon_type: 'MASTER_CATACOMBS', tier: 4 }), { type: 'floor', node: 'floor:M4', text: 'Master Mode Floor IV' });
  assert.equal(reqOf({ type: 'DUNGEON_TIER', dungeon_type: 'CATACOMBS', tier: 6 }).node, 'floor:F6');
  assert.equal(reqOf({ type: 'ANY_OF', requirements: [{ type: 'HEART_OF_THE_MOUNTAIN', tier: 5 }] }).any[0].node, 'hotm:5');
  assert.deepEqual(obtainmentOf('Purchased from {npc:anita} in {zone:garden}.').refs, [{ kind: 'npc', id: 'anita' }, { kind: 'zone', id: 'garden' }]);
});

test('таблица id: книги, шарды, варианты', () => {
  const r = createResolver(new Set(['LURE;1', 'RAW_FISH-1', 'X']));
  assert.equal(r('LURE'), 'LURE;1');
  assert.equal(r('RAW_FISH-1'), 'RAW_FISH-1');
  assert.equal(r('X;3'), 'X');
  assert.equal(r.loose('obfuscatedfish1'), null);
  assert.equal(createResolver(new Set(['OBFUSCATED_FISH_1_BRONZE'])).loose('obfuscatedfish1_bronze'), 'OBFUSCATED_FISH_1_BRONZE');
});

test('живые цены: рынок, себестоимость крафта, звёзды и гемы', () => {
  const P = { ENCHANTED_DIAMOND: 1500, HARDENED_DIAMOND_CHESTPLATE: 20000, ESSENCE_DIAMOND: 100, FLAWLESS_SAPPHIRE_GEM: 50000 };
  const market = { info: id => (P[id] ? { quote: { market: 'bazaar', buy: P[id], sell: P[id] * 0.9 }, trend: { label: 'ровно' } } : null) };
  const p = priceCard('HARDENED_DIAMOND_CHESTPLATE', cat, market);
  assert.equal(p.craft.cost, 12000);
  assert.equal(p.craft.vsMarket, -8000);
  assert.deepEqual(p.upgrades.stars, [{ star: 1, cost: 500 }]);
  assert.equal(priceCard('HYPERION', cat, market).upgrades.gemSlots[0].unlock, 450000);
  assert.equal(priceCard('HYPERION', cat, market).npcBuy, 1000000);
  assert.equal(priceCard('NOPE', cat, market), null);
  const iron = priceCard('HARDENED_DIAMOND_CHESTPLATE', cat, market, { gameMode: 'ironman' });
  assert.equal(iron.mode, 'ironman');
  assert.equal(iron.market, null, 'Ironman: без цен рынка');
  assert.equal(iron.craft, null, 'ингредиенты не купить ни на рынке, ни у NPC');
});

test('сверка 03.12: книги по лору и Anvil, рыбалка без сжатых вещей, дубли, семьи по возрастанию, вид и soulbound', () => {
  const book = (lvl, rarity) => neuItem(`SHARPNESS;${lvl}`, '§5Enchanted Book', { rarity, lore: ['§8Combinable in Anvil', '', `§9Sharpness ${['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][lvl]}`, '§7Sources:', '§7 - Enchantment Table (§aI-V§7)', '§7 - Bazaar (§aVI-VII§7)', '§7 - Scorpius (§aVII§7)', '§7Applied To:', '§7 - Sword', 'Combinable in Anvil'] });
  const mob = { type: 'drops', name: 'Zombie', level: 1, drops: [{ id: 'ROTTEN_FLESH', chance: '100%' }] };
  const n = { items: new Map([
    book(5, 'UNCOMMON'), book(6, 'RARE'), book(7, 'EPIC'),
    neuItem('ROTTEN_FLESH', 'Rotten Flesh', { rarity: 'COMMON' }), neuItem('ENCHANTED_SPONGE', 'Enchanted Sponge', { rarity: 'UNCOMMON' }),
    neuItem('ZOMBIE_MONSTER', 'Zombie', { recipes: [mob, mob] }),
    neuItem('ZOMBIE_TALISMAN', 'Zombie Talisman', { rarity: 'COMMON', type: 'ACCESSORY' }), neuItem('ZOMBIE_RING', 'Zombie Ring', { rarity: 'UNCOMMON', type: 'ACCESSORY' }),
    neuItem('ZOMBIE_ARTIFACT', 'Zombie Artifact', { rarity: 'RARE', type: 'ACCESSORY' }),
    neuItem('DYE_A', 'A Dye', { rarity: 'EPIC' }), neuItem('DYE_B', 'B Dye', { rarity: 'LEGENDARY' }),
    neuItem('STONE_X', 'Stone X', { rarity: 'RARE', type: 'POWER STONE', lore: ['§8§l* §8Soulbound §8§l*'] }),
    neuItem('BINGO;1', '§f[Lvl {LVL}] Bingo'),
  ]), constants: { parents: { ZOMBIE_ARTIFACT: ['ZOMBIE_RING', 'ZOMBIE_TALISMAN'], DYE_A: ['DYE_B'] } } };
  const h = { items: [{ id: 'MYSTERY', name: 'Mystery', category: 'NONE' }, { id: 'STONE_X', name: 'Stone X', tier: 'RARE', category: 'REFORGE_STONE' }] };
  const sh = { constants: { FishingProfitItems: { categories: { Water: ['ENCHANTED_SPONGE', 'ROTTEN_FLESH'] } } } };
  const c = buildCatalog({ hypixel: h, neu: n, skyhanni: sh, now: 1 });
  const kinds = id => c.items[id].sources.map(s => s.split(':')[0]).sort();
  assert.deepEqual(kinds('SHARPNESS;5'), ['lore']);
  // Вики Sharpness: книги объединяются на Anvil только до V (gear-enchant-facts combineMax 5), VII — готовой книгой
  assert.deepEqual(kinds('SHARPNESS;7'), ['lore'], 'Bazaar — рынок, не источник; две VI на Anvil VII не дают');
  assert.equal(c.sources['lore:SHARPNESS;7'].where, 'Scorpius');
  assert.deepEqual(c.items.ENCHANTED_SPONGE.sources, [], 'сжатую вещь не ловят');
  assert.deepEqual(kinds('ROTTEN_FLESH'), ['drop', 'fishing'], 'одинаковый дроп дважды — один источник');
  const up = c.edges.filter(e => e.via === 'family').map(e => `${e.from.slice(5)}>${e.to.slice(5)}`);
  assert.deepEqual(up, ['ZOMBIE_TALISMAN>ZOMBIE_RING', 'ZOMBIE_RING>ZOMBIE_ARTIFACT'], 'семья — по возрастанию, красители не цепочка');
  assert.equal(c.items.STONE_X.kind, 'power_stone');
  assert.equal(c.items.STONE_X.labels.keep, 'soulbound', 'soulbound из лора NEU');
  assert.equal(c.items['BINGO;1'].kind, 'pet');
  assert.equal(c.items['BINGO;1'].name, 'Bingo');
  assert.equal(c.items['SHARPNESS;7'].name, 'Sharpness VII', 'имя книги из лора, если NEU пишет «Enchanted Book»');
  assert.equal(c.items.MYSTERY.kind, 'material');
  assert.equal(c.items.MYSTERY.rarity, 'COMMON', 'Hypixel не пишет COMMON');
  // нет в API Hypixel и нет способа получения (скины шляп годовщины и т. п.) — вне пути по этапам, а не «по редкости»
  assert.equal(c.items.ZOMBIE_TALISMAN.labels.prov.stage, 'none');
  assert.equal(c.items.ZOMBIE_TALISMAN.labels.stage, null);
});

test('вики: дроп моба, сундуки Catacombs и Kuudra, добыча и требования островов, события, миньоны слееров', () => {
  const n = { items: new Map([
    neuItem('TITANIUM_ORE', 'Titanium', { rarity: 'RARE' }), neuItem('ROUGH_RUBY_GEM', 'Rough Ruby Gemstone', { rarity: 'COMMON' }),
    neuItem('RECOMBOBULATOR_3000', 'Recombobulator 3000', { rarity: 'LEGENDARY' }), neuItem('HOLLOW_WAND', 'Hollow Wand', { rarity: 'LEGENDARY' }),
    // вымышленная вещь: у настоящей Watcher Eye есть факт «не выдаётся игрокам» (вики Admin-only, Exclusive Items), этапа у неё нет
    neuItem('TEST_WATCHER_DROP', 'Test Watcher Drop', { rarity: 'EPIC' }), neuItem('GRIFFIN_FEATHER', 'Griffin Feather', { rarity: 'RARE' }),
    neuItem('GREEN_CANDY', 'Green Candy', { rarity: 'UNCOMMON' }),
    neuItem('REVENANT_FLESH', 'Revenant Flesh', { rarity: 'UNCOMMON' }),
    neuItem('REVENANT_GENERATOR_1', 'Revenant Minion I', { rarity: 'RARE', recipe: { A1: 'REVENANT_FLESH:80' } }),
    neuItem('INK_SACK-2', 'Cactus Green', { rarity: 'COMMON' }), neuItem('CACTUS', 'Cactus', { rarity: 'COMMON' }),
    neuItem('CHOCONUT', 'Choconut', { rarity: 'COMMON' }), neuItem('INK_SACK-3', 'Cocoa Beans', { rarity: 'COMMON' }),
  ]), constants: { leveling: { slayer_xp: { zombie: [5, 15, 200, 1000, 5000] } } } };
  const h = { items: [{ id: 'INK_SACK:2', name: 'Cactus Green', tier: 'COMMON' }] };
  const wiki = {
    mob_drops: [{ json: JSON.stringify({ source: 'Watcher', drops: [{ name: 'Test Watcher Drop', chance: ['5%'] }] }) }],
    mob_stats: [{ mob: 'Watcher', spawn_location: 'The Catacombs - Floor VII' }],
    catacombs_loot: [{ entry: 'Recombobulator 3000', json: JSON.stringify({ floor: '1', chest: 'Bedrock', cost: '1,000,000', average_chance_no_bonuses: '0.1%' }) }],
    locations: {
      'Crystal Hollows': { level: '{{Skl|Mining 12}} <br> {{HotM|4}}', resources: '*Titanium\n*Gemstone' },
      'Crimson Isle': { level: '{{Skl|Combat 22}}' },
    },
    pages: {
      'Kuudra/Loot': '<tabber>\n|-|Burning=\n{|\n|-\n| {{Item|Hollow Wand}} || {{Chance|2%}}\n|}\n</tabber>',
      Mutations: "{|\n|-\n| class=\"ct\" | {{Slot|Choconut}}\n| [[Choconut]]\n| {{Plainlist|\n* '''Growth Surface:''' {{Item|Farmland}}\n* '''Spreading Conditions:''' {{Item|Cocoa Beans|amount=2}}\n}}\n|-\n|}",
    },
  };
  const sh = { constants: { DianaDrops: { diana_drops: ['GRIFFIN_FEATHER'] } } };
  const c = buildCatalog({ hypixel: h, neu: n, skyhanni: sh, wiki: { data: wiki }, now: 1 });
  const kinds = id => c.items[id].sources.map(s => s.split(':')[0]).sort();
  // в обычной игре — сундук F1 из вики и награды Boss Collection; обмен у жителя Stranded (feature-facts villagerTrades, вики Stranded/Trades/With_Emeralds:
  // 10 Enchanted Emerald, житель 5-го уровня) — способ одного режима island
  const normalKinds = id => c.items[id].sources.filter(s => !c.sources[s].modes).map(s => s.split(':')[0]).sort();
  assert.deepEqual([...new Set(normalKinds('RECOMBOBULATOR_3000'))], ['boss_collection', 'dungeon_chest']);
  // Boss Collection каждого из семи боссов отдаёт его за 250 побед один раз (data/boss-collections.json, вики Module:Collection/Data)
  assert.deepEqual(c.items.RECOMBOBULATOR_3000.sources.map(s => c.sources[s]).filter(s => s.kind === 'boss_collection').map(s => [s.where, s.kills, s.once]),
    [1, 2, 3, 4, 5, 6, 7].map(f => [`floor:F${f}`, 250, true]));
  assert.deepEqual(c.sources['trade:RECOMBOBULATOR_3000']?.modes, ['island']);
  assert.equal(c.sources['trade:RECOMBOBULATOR_3000'].level, 5);
  assert.equal(c.sources['dungeon_chest:RECOMBOBULATOR_3000'].where, 'floor:F1');
  assert.deepEqual(kinds('HOLLOW_WAND'), ['kuudra_chest']);
  const mut = c.sources['mutation:CHOCONUT'];
  assert.ok(mut, 'мутация из вики');
  assert.deepEqual(mut.inputs, [{ id: 'INK_SACK-3', count: 2 }]);
  assert.equal(mut.surface, 'Farmland');
  assert.ok(c.edges.some(e => e.from === 'garden:7' && e.to === 'item:CHOCONUT' && e.type === 'unlocks'), 'Greenhouse открывается на Garden 7');
  assert.equal(c.sources['kuudra_chest:HOLLOW_WAND'].where, 'kuudra:burning');
  assert.deepEqual(c.items.HOLLOW_WAND.labels.branch, ['combat'], 'сундук Kuudra — не Dungeons');
  assert.ok(c.edges.some(e => e.from === 'floor:F7' && e.type === 'spawns'), 'моб вики привязан к этажу');
  assert.equal(c.items.TEST_WATCHER_DROP.labels.stage.from, 'late', 'этап дропа — по этажу F7');
  const ti = c.sources['found:TITANIUM_ORE'];
  assert.equal(ti.where, 'crystal_hollows');
  assert.deepEqual(ti.req, ['skill:mining:12', 'hotm:4']);
  assert.ok(c.items.ROUGH_RUBY_GEM.sources.includes('found:ROUGH_RUBY_GEM'), '«Gemstone» — все гемы острова');
  assert.ok(c.edges.some(e => e.from === 'skill:combat:22' && e.to === 'island:crimson_isle' && e.type === 'requires'));
  assert.deepEqual(kinds('GRIFFIN_FEATHER'), ['event']);
  assert.equal(c.items.GRIFFIN_FEATHER.labels.stage.from, 'mid');
  assert.ok(c.items.GREEN_CANDY.sources.includes('event:GREEN_CANDY'));
  assert.ok(c.edges.some(e => e.from === 'slayer:zombie:5' && e.to === 'item:REVENANT_GENERATOR_1' && e.type === 'unlocks'), 'рецепт миньона открывает Zombie Slayer 5');
  assert.ok(!c.items['INK_SACK-2'] && c.items['INK_SACK:2'].in.includes('neu'), 'INK_SACK-2 и INK_SACK:2 — одна вещь');
  assert.deepEqual(c.sources['craft:INK_SACK:2'].inputs, [{ id: 'CACTUS', count: 1 }], 'переплавка в печи');
});

test('способности и статы из лора: кнопка, урон, мана, кулдаун, пассивки, бонус набора, эффекты; роль с учётом способности', () => {
  const lore = ['§7Damage: §c+225', '§7Strength: §c+100', '§7Shot Cooldown: §a0.5s', '§7Gemstones: [] []', '',
    '§7Deals +50% damage to §cWither', '§7mobs.', '',
    '§6Ability: Dragon Rage §e§lRIGHT CLICK', '§7All Monsters in front of you take §a12,000', '§7damage.', '§8Mana Cost: §370', '§8Cooldown: §a2s', '',
    '§6Ability: Greed', '§7Passive text.', '', '§6Full Set Bonus: Superior Blood (4/4)', '§7+5% stats.', '',
    '§8This item can be reforged!', '§6§lLEGENDARY SWORD'];
  const n = { items: new Map([neuItem('TEST_SWORD', 'Test Sword', { rarity: 'LEGENDARY', type: 'SWORD', lore })]), constants: {} };
  const h = { items: [{ id: 'TEST_SWORD', name: 'Test Sword', tier: 'LEGENDARY', category: 'SWORD', stats: { DAMAGE: 225, STRENGTH: 100 }, ability_damage_scaling: 0.1 }] };
  const c = buildCatalog({ hypixel: h, neu: n, now: 1 }).items.TEST_SWORD;
  const [rage, greed, set] = c.abilities;
  assert.deepEqual([rage.name, rage.trigger, rage.button, rage.damage, rage.manaCost, rage.cooldown, rage.scaling, rage.scalesWith], ['Dragon Rage', 'RIGHT CLICK', 'right', 12000, 70, 2, 0.1, 'intelligence']);
  assert.equal(rage.desc, 'All Monsters in front of you take 12,000 damage.');
  assert.deepEqual([greed.kind, greed.button, greed.trigger], ['ability', 'passive', null], 'способность без кнопки — пассивная');
  assert.deepEqual([set.kind, set.name], ['full_set', 'Superior Blood']);
  assert.deepEqual(c.effects, ['Deals +50% damage to Wither mobs.']);
  assert.equal(c.stats.shot_cooldown, 0.5, 'стат, которого нет у Hypixel, — из лора');
  assert.equal(c.stats.damage, 225);
  assert.deepEqual(c.labels.role.sort(), ['mage', 'melee'], 'урон способности на ПКМ — ещё и магия');
});

test('дыры «как получить»: престиж брони Kuudra, Dark Auction, Year of the Witch, причина без источника, узлы требований', () => {
  const n = { items: new Map([
    neuItem('MIDAS_SWORD', "Midas' Sword", { rarity: 'LEGENDARY', lore: ['§7The ability damage bonus of this item', '§7is dependent on the price paid for it at the Dark Auction!'] }),
    neuItem('FROG_LEGS', 'Frog Legs', { rarity: 'RARE', lore: ['§7Drops sometimes from §a Animal§7 mobs', '§7during the §5Year of the Witch§7!'] }),
    neuItem('OLD_THING', 'Old Thing', { rarity: 'RARE' }),
  ]), constants: {} };
  const h = { items: [
    { id: 'CRIMSON_CHESTPLATE', name: 'Crimson Chestplate', tier: 'LEGENDARY', category: 'CHESTPLATE', prestige: { item_id: 'HOT_CRIMSON_CHESTPLATE', costs: [{ type: 'ESSENCE', essence_type: 'CRIMSON', amount: 30 }, { type: 'ITEM', item_id: 'KUUDRA_TEETH', amount: 2 }] } },
    { id: 'HOT_CRIMSON_CHESTPLATE', name: 'Hot Crimson Chestplate', tier: 'LEGENDARY', category: 'CHESTPLATE', requirements: [{ type: 'KUUDRA_COMPLETION', kuudra_tier: 'HOT' }, { type: 'DUNGEON_BOSS_COLLECTION', dungeon_type: 'CATACOMBS', tier: 4, amount: 1000 }] },
    { id: 'KUUDRA_TEETH', name: 'Kuudra Teeth', tier: 'RARE' }, { id: 'MIDAS_SWORD', name: "Midas' Sword", tier: 'LEGENDARY' }, { id: 'FROG_LEGS', name: 'Frog Legs', tier: 'RARE' },
    { id: 'BIRD_HOUSE', name: 'Bird House', furniture: 'BIRD_HOUSE' },
  ] };
  const c = buildCatalog({ hypixel: h, neu: n, now: 1 });
  const p = c.sources['prestige:HOT_CRIMSON_CHESTPLATE'];
  assert.deepEqual(p.inputs, [{ id: 'CRIMSON_CHESTPLATE', count: 1 }, { id: 'KUUDRA_TEETH', count: 2 }]);
  assert.deepEqual(p.essence, [{ type: 'CRIMSON', amount: 30 }]);
  assert.equal(c.sources['event:MIDAS_SWORD'].where, 'event:dark_auction');
  assert.equal(c.sources['event:FROG_LEGS'].condition, 'Animal mobs');
  assert.equal(c.items.OLD_THING.noSource, 'not_in_api');
  assert.equal(c.items.BIRD_HOUSE.noSource, 'furniture');
  assert.ok(c.nodes['boss_collection:f4:1000'] && !c.nodes['boss_collection:f4:1000'].stub);
  for (const id of ['kuudra:hot', 'event:dark_auction', 'event:witch']) assert.ok(c.nodes[id] && !c.nodes[id].stub, id);
});

test('необычные механики: шарды (Hunting, Fusion), руны, кролики фракций, зелья, скины рюкзаков; что исследовать модом', () => {
  const lore = (...l) => ({ lore: l });
  const n = { items: new Map([
    neuItem('ATTRIBUTE_SHARD_A;1', 'Gator Shard', { rarity: 'COMMON' }), neuItem('ATTRIBUTE_SHARD_B;1', 'Drake Shard', { rarity: 'LEGENDARY' }),
    neuItem('ATTRIBUTE_SHARD_C;1', 'Worm Shard', { rarity: 'LEGENDARY' }), neuItem('ATTRIBUTE_SHARD_D;1', 'Molt Shard', { rarity: 'LEGENDARY' }),
    neuItem('GATOR_SC', 'Gator', { recipes: [{ type: 'drops', name: '§aGator', level: 5, drops: [{ id: 'COAL', chance: '1%' }] }] }),
    neuItem('FIRE_RUNE;1', '◆ Fire Rune I', lore('§7Obtained rarely from slaying the', '§7Revenant Horror.')), neuItem('FIRE_RUNE;2', '◆ Fire Rune II'),
    neuItem('FACTION_RABBIT_ALLEY', 'Alley', { rarity: 'RARE', ...lore('§7This is a City Faction Rabbit!') }),
    neuItem('POTION_HASTE;1', 'Haste I Potion'), neuItem('POTION_HASTE;2', 'Haste II Potion'),
    neuItem('FAIRY_BACKPACK', 'Small Backpack'), neuItem('SMALL_BACKPACK', 'Small Backpack'),
  ]) };
  const h = { items: [{ id: 'COAL', name: 'Coal', tier: 'COMMON' }, { id: 'SMALL_BACKPACK', name: 'Small Backpack', tier: 'UNCOMMON' }, { id: 'FAIRY_BACKPACK', name: 'Small Backpack', tier: 'UNCOMMON' }] };
  const wiki = {
    shards: [{ name: 'Drake Shard', families: ['Dragon'] }, { name: 'Worm Shard', families: ['Reptile'] }],
    shardPages: {
      'Gator Shard': "{{Infobox/Shard}}\n== Obtaining ==\n=== Hunting ===\nFrom killing an {{MobSprite|Gator}}.\n\n=== Huntraps ===\nPlace them in the {{Zone|Backwater Bayou}}.\n\n=== Fishing ===\nIn {{Zone|Backwater Bayou}} with {{Item|Coal}}. {{Chance|9.09%|1|11}}\n\n=== Fusion ===\nVia [[Chameleon Fusion]].\n== Usage ==",
      'Molt Shard': "== Obtaining ==\n=== Fusion ===\nVia [[Special Fusion]]:\n* First: {{Item|Drake Shard}}\n* Second: {{Item|Worm Shard}}\n{{Fusion Obtaining Table}}\n== Usage ==",
    },
    pages: { 'Potions/Brewable Potions': '{{PotionPageRow\n|name= Haste\n|unlock= {{CollectionLink|Coal III}}\n}}' },
  };
  const c = buildCatalog({ hypixel: h, neu: n, wiki: { data: wiki }, now: 1 });
  const S = c.sources;
  // шарды: охота на моба, Huntrap в зоне, рыбалка с шансом и наживкой, Fusion
  assert.equal(S['hunt:ATTRIBUTE_SHARD_A;1'].method, 'kill');
  assert.equal(S['hunt:ATTRIBUTE_SHARD_A;1'].by, 'GATOR_SC');
  assert.ok(c.edges.some(e => e.from === 'mob:GATOR_SC' && e.to === 'item:ATTRIBUTE_SHARD_A;1' && e.type === 'drops'));
  const trap = Object.values(S).find(s => s.output === 'ATTRIBUTE_SHARD_A;1' && s.method === 'huntrap');
  assert.equal(trap.where, 'fishing_1');
  const fish = Object.values(S).find(s => s.output === 'ATTRIBUTE_SHARD_A;1' && s.method === 'fishing');
  assert.equal(fish.chanceText, '9.09%');
  assert.deepEqual(fish.need, ['COAL']);
  assert.ok(!('condition' in fish), 'без текста вики');
  assert.deepEqual(S['fusion:ATTRIBUTE_SHARD_A;1'].types, ['chameleon']);
  assert.deepEqual(S['fusion:ATTRIBUTE_SHARD_D;1'].inputs, [{ id: 'ATTRIBUTE_SHARD_B;1', count: 5 }, { id: 'ATTRIBUTE_SHARD_C;1', count: 2 }], 'Reptile — по 2, остальные — по 5');
  assert.equal(S['fusion:ATTRIBUTE_SHARD_D;1'].count, 2);
  // руны: II из двух I, I — из лора
  assert.deepEqual(S['fusion:FIRE_RUNE;2'].inputs, [{ id: 'FIRE_RUNE;1', count: 2 }]);
  assert.match(S['lore:FIRE_RUNE;1'].where, /Revenant Horror/);
  // кролик фракции: Hoppity, тир фракции по редкости
  assert.equal(S['event:FACTION_RABBIT_ALLEY'].where, 'event:hoppity');
  assert.match(S['event:FACTION_RABBIT_ALLEY'].condition, /City.*tier 3/);
  assert.ok(c.nodes['event:hoppity']);
  // зелья: Brewing Stand, рецепт открывает Coal III
  assert.equal(S['brew:POTION_HASTE;2'].unlock, 'collection:COAL:3');
  // скин рюкзака — косметика, обычный рюкзак — нет
  assert.equal(c.items.FAIRY_BACKPACK.noSource, 'cosmetic');
  assert.notEqual(c.items.SMALL_BACKPACK.noSource, 'cosmetic');
  // что Hypixel API не показывает
  assert.ok(c.items['ATTRIBUTE_SHARD_A;1'].modResearch.includes('not_in_api'));
  assert.ok(c.items['ATTRIBUTE_SHARD_A;1'].modResearch.includes('hunt_spawn'));
  assert.ok(c.items['POTION_HASTE;1'].modResearch.includes('brew_recipe'));
  assert.ok(c.items['FIRE_RUNE;1'].modResearch.includes('rune_drop'));
  const mr = Object.fromEntries(c.report.modResearch.map(m => [m.id, m.count]));
  assert.equal(mr.not_in_api, 9, 'шарды, руны, кролик, зелья — только в NEU');
  assert.equal(mr.hoppity_faction, 1);
});

test('способы из фактов вики: «где взять», порталы на Anvil, причины без источника в отчёте', () => {
  const n = { items: new Map([
    neuItem('FISH_FOOD', 'Fish Food', { rarity: 'COMMON' }), neuItem('NAME_TAG', 'Name Tag', { rarity: 'UNCOMMON' }),
    neuItem('NOT_VERY_MOLDY_BREAD', 'Not Very Moldy Bread', { rarity: 'RARE' }), neuItem('VERY_MOLDY_BREAD', 'Very Moldy Bread', { rarity: 'LEGENDARY' }),
    neuItem('PORTALIZER', 'Portalizer'), neuItem('FORGE_TRAVEL_SCROLL', 'Travel Scroll to the Dwarven Forge'), neuItem('FORGE_PORTAL', 'Dwarven Forge Portal'),
  ]), constants: {} };
  const c = buildCatalog({ hypixel: { items: [] }, neu: n, now: 1 });
  const ff = c.sources['obtainment:FISH_FOOD'];
  assert.equal(ff.from, 'facts');
  assert.match(ff.text, /Loudmouth Bass/);
  assert.deepEqual(c.sources['obtainment:VERY_MOLDY_BREAD'].inputs, [{ id: 'NOT_VERY_MOLDY_BREAD', count: 1 }]);
  assert.equal(c.items.NAME_TAG.noSource, 'stranded');
  const portal = Object.values(c.sources).find(s => s.output === 'FORGE_PORTAL' && s.kind === 'anvil');
  assert.deepEqual(portal.inputs.map(i => i.id), ['PORTALIZER', 'FORGE_TRAVEL_SCROLL']);
  assert.equal(c.report.noSource.byReason.stranded, 1);
  const nia = c.report.modResearch.find(m => m.id === 'not_in_api');
  assert.ok(nia.names.includes('Fish Food'));
});

test('босс этажа Catacombs: «дроп» NEU — сундук награды этажа, F7 и M7 раздельно, сундук без пометки — Bedrock Chest', () => {
  const extra = price => [`§e§lChest Price: §6${price} coins`];
  const n = { items: new Map([
    neuItem('NECRON_HANDLE', "Necron's Handle", { rarity: 'LEGENDARY' }),
    neuItem('WITHER_CATALYST', 'Wither Catalyst', { rarity: 'RARE' }),
    neuItem('BONZO_FRAGMENT', 'Bonzo Fragment', { rarity: 'RARE' }), neuItem('ULTIMATE_FATAL_TEMPO;1', 'Fatal Tempo I', { rarity: 'COMMON' }), neuItem('ENCHANTED_BOOK', 'Enchanted Book', { rarity: 'COMMON' }),
    neuItem('NECRON_BOSS', 'Necron', { recipes: [
      { type: 'drops', name: '§cNecron', panorama: 'dungeon', drops: [{ id: 'NECRON_HANDLE', chance: '0.1%', extra: extra('100,000,000') }, { id: 'WITHER_CATALYST', chance: '5.27%', extra: extra('2,000,000') }] },
      { type: 'drops', name: '§cNecron (Master Mode)', panorama: 'dungeon', drops: [{ id: 'NECRON_HANDLE', chance: '0.13%', extra: extra('100,000,000') }] },
    ] }),
  ]), constants: {} };
  // вики называет сундук («Bedrock») и тоже пишет лут как дроп Necron — повторов быть не должно
  const wiki = {
    mob_drops: [{ json: JSON.stringify({ source: 'Necron', drops: [{ name: "Necron's Handle", chance: ['0.1%'] }] }) }],
    catacombs_loot: [
      { entry: 'Wither Catalyst', json: JSON.stringify({ floor: '7', chest: 'Obsidian', cost: '1,000,000', average_chance_no_bonuses: '5%' }) },
      { entry: 'Wither Catalyst', json: JSON.stringify({ floor: '7', chest: 'Bedrock', cost: '2,000,000', average_chance_no_bonuses: '<span>8%</span> (1 in 12.5 runs)' }) },
    ],
    // мобы Watcher в Blood Room: место только в условии появления, этажи диапазоном
    mob_stats: [{ mob: 'Bonzo (Watcher)', spawn_condition: '[[The Catacombs - Floor III]]-[[The Catacombs - Floor VII|VII]]' }],
    pages: { 'Kuudra/Loot': '<tabber>\n|-|Burning=\n{|\n|-\n| {{Item|Enchanted Book|enchant=Fatal Tempo|amount=1}} || {{Chance|0.5%}}\n|}\n</tabber>' },
  };
  wiki.mob_drops.push({ json: JSON.stringify({ source: 'Bonzo (Watcher)', drops: [{ name: 'Bonzo Fragment', chance: ['25%'] }] }) });
  const c = buildCatalog({ neu: n, wiki: { data: wiki }, now: 1 });
  const src = id => c.items[id].sources.map(s => c.sources[s]);
  const h = src('NECRON_HANDLE');
  assert.deepEqual(h.map(s => s.kind), ['dungeon_chest', 'dungeon_chest'], 'не «убивай Necron»');
  assert.deepEqual(h.map(s => s.where).sort(), ['floor:F7', 'floor:M7']);
  assert.deepEqual(h.map(s => s.chance).sort(), [0.001, 0.0013]);
  assert.equal(h[0].chest, 'Bedrock Chest');
  assert.equal(h[0].coins, 100000000);
  assert.equal(h[0].by, 'NECRON_BOSS');
  const cat = src('WITHER_CATALYST');
  assert.equal(cat.length, 1, 'сундук вики того же этажа не повторяется');
  assert.equal(cat[0].from, 'wiki', 'вики главнее: у неё все сундуки этажа и шанс на ран');
  assert.equal(cat[0].chest, 'Bedrock Chest', 'лучший сундук — с большим шансом');
  assert.equal(cat[0].chance, 0.08);
  assert.deepEqual(cat[0].chests.map(x => x.chest), ['Bedrock Chest', 'Obsidian Chest']);
  assert.equal(cat[0].by, 'NECRON_BOSS', 'босс этажа — и у лута вики');
  assert.ok(c.edges.some(e => e.from === 'floor:F7' && e.to === 'item:NECRON_HANDLE' && e.type === 'loot'));
  assert.ok(!c.edges.some(e => e.from === 'mob:NECRON_BOSS' && e.to === 'item:NECRON_HANDLE'), 'не дроп моба');
  const bz = src('BONZO_FRAGMENT')[0];
  assert.equal(c.nodes[`mob:${bz.by}`].panorama, 'dungeon', 'моб Watcher — в Catacombs');
  assert.deepEqual(c.edges.filter(e => e.to === `mob:${bz.by}` && e.type === 'spawns').map(e => e.from), ['floor:F3', 'floor:F4', 'floor:F5', 'floor:F6', 'floor:F7']);
  assert.deepEqual(src('ULTIMATE_FATAL_TEMPO;1').map(s => s.where), ['kuudra:burning'], 'книга Kuudra — книга чар, а не пустая Enchanted Book');
  assert.equal(c.items.ENCHANTED_BOOK.sources.length, 0);
});

test('сундуки Catacombs: «if not rolled … drops instead» — в сундуке всегда одна из двух вещей', async () => {
  const { wikiSources } = await import('../src/catalog/sources/wiki.js');
  const cards = new Map([['SHARD_A;1', 'Apex Dragon Shard'], ['SHARD_P;1', 'Power Dragon Shard']].map(([id, name]) => [id, { id, name }]));
  // строка bucket catacombs_loot как её отдаёт вики
  const either = other => `<span class="light-color color-green">50%</span> (if not rolled, <span style="white-space:nowrap">[[File:${other}.png|21px|link=${other}|class=spriteicon]] </span>[[${other}|${other}]] drops instead)`;
  const row = (entry, other, chest) => ({ entry, json: JSON.stringify({ floor: '7', master_mode: 'yes', chest, cost: '500,000', average_chance_no_bonuses: other ? either(other) : '5%' }) });
  const { sources } = wikiSources({ catacombs_loot: [row('Apex Dragon Shard', 'Power Dragon Shard', 'Emerald'), row('Power Dragon Shard', 'Apex Dragon Shard', 'Emerald'), row('Power Dragon Shard', null, 'Gold')] }, cards);
  const by = id => sources.find(x => x.output === id).chests;
  assert.deepEqual(by('SHARD_A;1').map(c => [c.chest, c.chance, c.orElse]), [['Emerald Chest', 0.5, 'SHARD_P;1']]);
  assert.deepEqual(by('SHARD_P;1').map(c => [c.chest, c.chance, c.orElse]), [['Emerald Chest', 0.5, 'SHARD_A;1'], ['Gold Chest', 0.05, undefined]]);
});

test('Essence: сундуки Catacombs и Kuudra за забег, Salvage одной записью', async () => {
  const { wikiSources } = await import('../src/catalog/sources/wiki.js');
  const cards = new Map([['ESSENCE_WITHER', 'Wither Essence'], ['ESSENCE_UNDEAD', 'Undead Essence'], ['ESSENCE_CRIMSON', 'Crimson Essence'],
    ['ESSENCE_GOLD', 'Gold Essence'], ['KUUDRA_TEETH', 'Kuudra Teeth'], ['TENTACLE_DYE', 'Tentacle Dye'], ['HEAVY_PEARL', 'Heavy Pearl'], ['TREASURE_ARTIFACT', 'Treasure Artifact'], ['SHADOW_ASSASSIN_CLOAK', 'Shadow Assassin Cloak'], ['STARRED_SHADOW_ASSASSIN_CLOAK', 'Shadow Assassin Cloak']]
    .map(([id, name]) => [id, { id, name }]));
  const entry = (chest, e, avg) => `{{Catacombs Chest Loot Table Entry\n|floor = 7\n|chest = ${chest}\n|entry = ${e}\n|average_chance_no_bonuses = ${avg}\n}}`;
  const pages = {
    'The Catacombs - Floor VII/Loot': [entry('Wood', '15 Wither Essence', '{{Green|100%}} (guaranteed)'), entry('Wood', '1 Wither Essence', '{{Chance|363%}}'),
      entry('Bedrock', '50 Wither Essence', '{{Green|100%}} (guaranteed)'), entry('Bedrock', '70 Undead Essence', '{{Green|100%}} (guaranteed)')].join('\n'),
    'Kuudra/Loot': '<tabber>\n|-|Infernal=\n{| class="wikitable"\n|+ Free Chest\n|-\n| {{Item|Crimson Essence|amount=200}}\n| 1\n|}\n\n{| class="wikitable"\n|+ Paid Chest Guaranteed\n|-\n| {{Item|Crimson Essence|amount=2000}}\n|-\n| {{Item|Kuudra Teeth|amount=3-4}}\n|}\n{{Item|Tentacle Dye}} has a {{Chance|0.005%|1|20,000}} chance to appear.\n{| class="wikitable"\n|+ Paid Chest (Slot 1 and 2)\n|-\n|{{Item|Heavy Pearl|amount=10|image=}}\n|{{Chance|0.53%}}\n|-\n|{{Item|Heavy Pearl|amount=3|image=}}\n|{{Chance|5.33%}}\n|-\n|{{Item|Kuudra Teeth|amount=25|image=}}\n|{{Chance|0.53%}}\n|}\n</tabber>',
    Salvaging: '<tabber>\n|-|Gold={{TA|Gold|}}\n{|\n|-\n| {{Item|Treasure Artifact}} || {{Item|Gold Essence|amount=1,080}} || x\n|}\n|-|Wither=\n{|\n|-\n| {{Item|Shadow Assassin Cloak}} || {{Item|Wither Essence|amount=15}} || x\n|}\n</tabber>\n=== Crafted Items ===',
  };
  const { sources } = wikiSources({ pages }, cards);
  const w = sources.find(s => s.output === 'ESSENCE_WITHER' && s.kind === 'dungeon_chest');
  assert.equal(w.where, 'floor:F7');
  assert.equal(w.count, 15, 'гарантированно в Wood Chest, случайная 1 шт. не считается');
  assert.equal(w.countMax, 50);
  assert.equal(w.chance, 1);
  assert.ok(w.perRun);
  const k = sources.find(s => s.output === 'ESSENCE_CRIMSON');
  assert.deepEqual([k.kind, k.where, k.count, k.countMax, k.chance], ['kuudra_chest', 'kuudra:infernal', 200, 2200, 1]);
  assert.equal(k.paid, 2000, 'сколько из этого даёт платный сундук');
  const kc = id => { const x = sources.find(s => s.kind === 'kuudra_chest' && s.output === id); return [x.count, x.countMax, x.chance]; };
  assert.deepEqual(kc('KUUDRA_TEETH'), [3, 4, 1], 'гарантированное в платном сундуке');
  const teeth = sources.find(s => s.kind === 'kuudra_chest' && s.output === 'KUUDRA_TEETH').slots;
  assert.deepEqual(teeth.map(r => [r.chance, r.count, r.countMax]), [[1, 3, 4], [0.0053, 25, undefined]], 'всегда лежащее и выпадение из слота — обе строки');
  assert.deepEqual(kc('TENTACLE_DYE'), [1, undefined, 0.00005], 'приписка под таблицей — отдельная вещь, а не шанс соседней');
  assert.deepEqual(kc('HEAVY_PEARL'), [3, undefined, 0.0533], 'количество — из строки с лучшим шансом');
  const g = sources.find(s => s.kind === 'salvage' && s.output === 'ESSENCE_GOLD');
  assert.deepEqual(g.inputs, [{ id: 'TREASURE_ARTIFACT', count: 1, essence: 1080 }], 'число с запятой');
  const sa = sources.find(s => s.kind === 'salvage' && s.output === 'ESSENCE_WITHER');
  assert.equal(sa.inputs[0].id, 'SHADOW_ASSASSIN_CLOAK', 'обычная вещь, не STARRED_');
});

test('Trophy Fish: зоны, условие и шанс вида — из фактов справочника, а не сырой ключ острова', () => {
  const n = { items: new Map([neuItem('MOLDFIN_BRONZE', 'Moldfin BRONZE', { rarity: 'EPIC' }), neuItem('MANA_RAY_GOLD', 'Mana Ray GOLD', { rarity: 'RARE' }), neuItem('OBFUSCATED_FISH_2_SILVER', 'Obfuscated-2 SILVER', { rarity: 'UNCOMMON' })]), constants: {} };
  const h = { items: [{ id: 'MOLDFIN_BRONZE', name: 'Moldfin BRONZE', tier: 'EPIC' }, { id: 'MANA_RAY_GOLD', name: 'Mana Ray GOLD', tier: 'RARE' }, { id: 'OBFUSCATED_FISH_2_SILVER', name: 'Obfuscated-2 SILVER', tier: 'UNCOMMON' }] };
  const sh = { constants: { TrophyFish: { trophy_fish: {
    moldfin: { displayName: '§5Moldfin', description: '§7Caught in the Mystic Marsh.', rate: 2, fillet: { bronze: 32 } },
    manaray: { displayName: '§9Mana Ray', description: '§7Caught when you have at least 1200 Mana.', fillet: { gold: 80 } },
    obfuscatedfish2: { displayName: '§aObfuscated-2', description: '§7Caught with Obfuscated-1 bait.', rate: 20, fillet: { silver: 30 } },
  } } } };
  const c = buildCatalog({ hypixel: h, neu: n, skyhanni: sh, now: 1 });
  const m = c.sources['fishing:MOLDFIN_BRONZE'];
  assert.deepEqual(m.zones, ['Mystic Marsh', 'Scarleton']);
  assert.equal(m.zone, 'Mystic Marsh, Scarleton');
  assert.equal(m.chance, 0.02);
  assert.equal(m.tier, 'bronze');
  assert.match(m.text, /Mystic Marsh/);
  // шанса в SkyHanni нет — берётся с вики
  assert.equal(c.sources['fishing:MANA_RAY_GOLD'].chance, 0.012);
  assert.equal(c.sources['fishing:OBFUSCATED_FISH_2_SILVER'].bait, 'OBFUSCATED_FISH_1_BRONZE');
});

test('Trophy Fish: координаты — точка лавы зоны из графа SkyHanni, гейзеры с вики', async () => {
  const { zoneSpots } = await import('../src/catalog/sources/skyhanni.js');
  const graph = {
    0: { Position: '0:80:0', Name: 'Mystic Marsh', Tags: ['area'], Neighbours: { 1: 1 } },
    1: { Position: '5:80:0', Neighbours: { 0: 1, 2: 1 } },
    2: { Position: '10:77:0', Name: 'Fishing Hotspot', Tags: ['fishing_hotspot'], Neighbours: { 1: 1, 3: 1 } },
    3: { Position: '12:77:0', Name: 'Wormhole', Tags: ['fishing_wormhole'], Neighbours: { 2: 1 } },
    4: { Position: '100:90:0', Name: 'Dojo', Tags: ['area'], Neighbours: { 5: 1 } },
    5: { Position: '105:90:0', Neighbours: { 4: 1 } },
  };
  const spots = zoneSpots(graph);
  assert.deepEqual(spots['Mystic Marsh'], [{ x: 10, y: 77, z: 0, kind: 'hotspot' }]);
  assert.deepEqual(spots.Dojo, [{ x: 100, y: 90, z: 0, kind: 'zone' }], 'нет точек рыбалки — метка зоны');
  const n = { items: new Map([neuItem('MOLDFIN_BRONZE', 'Moldfin BRONZE'), neuItem('STEAMING_HOT_FLOUNDER_BRONZE', 'Steaming-Hot Flounder BRONZE')]), constants: {} };
  const h = { items: [{ id: 'MOLDFIN_BRONZE', name: 'Moldfin BRONZE' }, { id: 'STEAMING_HOT_FLOUNDER_BRONZE', name: 'Steaming-Hot Flounder BRONZE' }] };
  const sh = { islandGraphs: { CRIMSON_ISLE: graph }, constants: { TrophyFish: { trophy_fish: {
    moldfin: { displayName: '§5Moldfin', description: '', rate: 2 }, steaminghotflounder: { displayName: '§fSteaming-Hot Flounder', description: '', rate: 20 } } } } };
  const c = buildCatalog({ hypixel: h, neu: n, skyhanni: sh, now: 1 });
  assert.deepEqual(c.sources['fishing:MOLDFIN_BRONZE'].coords, [{ x: 10, y: 77, z: 0, kind: 'hotspot', zone: 'Mystic Marsh' }]);
  const g = c.sources['fishing:STEAMING_HOT_FLOUNDER_BRONZE'].coords;
  assert.equal(g.length, 9);
  assert.equal(g[0].kind, 'geyser');
});

test('Схема острова и маршрут: тропы SkyHanni по зонам, путь от ближайшего warp или от своей точки', async () => {
  const { islandMap, walkGraph } = await import('../src/catalog/sources/skyhanni.js');
  const { islandRoute, islandMap: mapOf } = await import('../src/wiki/index.js');
  // warp — 20 блоков тропой до зоны, обходная тропа длиннее; точка 9 ни с чем не связана
  const graph = {
    0: { Position: '0:80:0', Name: '/warp crimson', Tags: ['warp'], Neighbours: { 1: 10, 4: 30 } },
    1: { Position: '10:80:0', Name: 'Mystic Marsh', Tags: ['area'], Neighbours: { 0: 10, 2: 10 } },
    2: { Position: '20:77:0', Name: 'Fishing Hotspot', Tags: ['fishing_hotspot'], Neighbours: { 1: 10, 4: 30 } },
    4: { Position: '10:80:25', Name: '/warp far', Tags: ['warp'], Neighbours: { 0: 30, 2: 30 } },
    9: { Position: '500:80:500', Neighbours: {} },
  };
  const map = islandMap(graph, 6);
  assert.deepEqual(map.box, [0, 0, 500, 500]);
  assert.deepEqual(map.warps.map(w => w.name), ['/warp crimson', '/warp far']);
  const marsh = map.zones.find(z => z.name === 'Mystic Marsh');
  assert.ok(marsh && marsh.pts.length % 2 === 0 && marsh.pts.length >= 2, 'точки зоны — плоский список x, z');
  const walk = walkGraph(graph);
  assert.equal(walk.p.length, 15); assert.equal(walk.e.length, 4 * 3, 'каждая тропа один раз');
  const cat = { maps: { crimson_isle: map }, walk: { crimson_isle: walk } };
  assert.equal(mapOf('crimson_isle', cat), map); assert.equal(mapOf('hub', cat), null);
  const r = islandRoute('crimson_isle', cat, { to: [20, 77, 0] });
  assert.equal(r.len, 20); assert.equal(r.from.name, '/warp crimson');
  assert.deepEqual(r.pts, [[0, 0], [10, 0], [20, 0]]);
  assert.deepEqual(r.warps, [{ name: '/warp crimson', len: 20 }, { name: '/warp far', len: 30 }]);
  const mine = islandRoute('crimson_isle', cat, { from: [11, 24], to: [20, 77, 0] });
  assert.equal(mine.len, 30); assert.equal(mine.from.name, null); assert.deepEqual(mine.pts, [[10, 25], [20, 0]]);
  assert.equal(islandRoute('crimson_isle', cat, { from: [500, 500], to: [20, 77, 0] }), null, 'тропы туда нет');
  assert.equal(islandRoute('hub', cat, { to: [0, 0, 0] }), null);
  assert.equal(islandRoute('crimson_isle', cat, { to: [NaN, 0] }), null);
});

test('Crimson Isle: фракция, репутация и пояса Dojo — узлы справочника, пороги ведут к тирам Kuudra', () => {
  const c = buildCatalog({ hypixel: { items: [{ id: 'TEST_SWORD', name: 'Test Sword', category: 'SWORD', tier: 'COMMON' }] }, neu: { items: new Map() }, now: 1 });
  const ids = new Set(c.nodes instanceof Map ? [...c.nodes.keys()] : Array.isArray(c.nodes) ? c.nodes.map(n => n.id) : Object.keys(c.nodes));
  for (const id of ['crimson:faction', 'rep:any:1000', 'rep:any:12000', 'dojo:start', 'dojo:belt:yellow', 'dojo:belt:black']) assert.ok(ids.has(id), id);
  const has = (from, to, type) => c.edges.some(e => e.from === from && e.to === to && e.type === type);
  assert.ok(has('rep:any:1000', 'kuudra:hot', 'requires'));
  assert.ok(has('rep:any:12000', 'kuudra:infernal', 'requires'));
  assert.ok(has('rep:any:1000', 'rep:any:3000', 'next'));
  assert.ok(has('dojo:belt:yellow', 'dojo:belt:green', 'next'));
});

test('возможности SkyBlock: узлы feature:* с условиями открытия в справочнике', () => {
  const c = buildCatalog({ hypixel: { items: [{ id: 'TEST_SWORD', name: 'Test Sword', category: 'SWORD', tier: 'COMMON' }] }, neu: { items: new Map() }, now: 1 });
  const nodes = c.nodes instanceof Map ? c.nodes : new Map(Object.entries(c.nodes));
  for (const id of ['feature:forge', 'feature:museum', 'feature:accessory_bag', 'feature:accessory_bag_redstone_9', 'feature:rift']) assert.equal(nodes.get(id)?.kind, 'feature', id);
  assert.ok(c.edges.some(e => e.from === 'hotm:2' && e.to === 'feature:forge' && e.type === 'requires'));
  assert.ok(c.edges.some(e => e.from === 'sb:12' && e.to === 'feature:rift' && e.type === 'requires'));
  assert.ok(nodes.get('feature:forge').branch && nodes.get('feature:forge').stage);
});

test('дыры из ревью «Что делать»: дроп Stranded, Kat Common → Epic и Taming, Oringo в Traveling Zoo', () => {
  const n = { items: new Map([
    neuItem('GHOUL;0', 'Ghoul', { rarity: 'COMMON' }), neuItem('GHOUL;3', 'Ghoul', { rarity: 'EPIC' }), neuItem('GOLDEN_POWDER', 'Golden Powder'),
    neuItem('GHOUL;4', 'Ghoul', { rarity: 'LEGENDARY', recipes: [{ type: 'katgrade', input: 'GHOUL;3', output: 'GHOUL;4', items: ['GOLDEN_POWDER:8'], coins: 500000, time: 604800 }] }),
    neuItem('CRYPT_GHOUL_MONSTER', 'Crypt Ghoul', { recipes: [{ type: 'drops', name: '§cCrypt Ghoul', level: 30, drops: [{ id: 'GHOUL;0', chance: '0.025%' }] }] }),
    neuItem('TIGER;3', 'Tiger', { rarity: 'EPIC' }), neuItem('ENCHANTED_RAW_CHICKEN', 'Enchanted Raw Chicken'),
    neuItem('ORINGO_NPC', 'Oringo', { island: 'hub', x: 1, y: 2, z: 3, recipes: [{ type: 'npc_shop', result: 'TIGER;3', cost: ['SKYBLOCK_COIN:1000000', 'ENCHANTED_RAW_CHICKEN:256'] }] }),
    neuItem('TIA_THE_FAIRY_NPC', 'Tia the Fairy', { island: 'hub', x: 1, y: 2, z: 3 }),
    neuItem('SUMMONING_EYE', 'Summoning Eye', { rarity: 'EPIC' }), neuItem('REMNANT_OF_THE_EYE', 'Remnant of the Eye'),
    neuItem('SUPERIOR_ENDER_DRAGON_BOSS', 'Superior Ender Dragon', { recipes: [{ type: 'drops', name: '§cSuperior Ender Dragon', level: 367, drops: [] }] }),
    neuItem('ROTTEN_FLESH', 'Rotten Flesh'),
  ]), constants: { fairy_souls: { 'Max Souls': 295, hub: ['1,2,3'] }, islands: { area_names: { hub: 'Hub', combat_3: 'The End' } } } };
  const h = { skills: { skills: { TAMING: { levels: [1, 5, 10, 20, 25].map(level => ({ level, unlocks: [] })) } } } };
  const wiki = { mob_drops: [{ json: JSON.stringify({ source: 'Crypt Ghoul', variant: '(Stranded)', drops: [{ name: '$e$ Ghoul Pet', chance: ['0.003%'] }, { name: 'Rotten Flesh', chance: ['100%'] }] }) }] };
  const c = buildCatalog({ hypixel: h, neu: n, wiki: { data: wiki }, now: 1 });
  // дроп мобов Stranded — только для профиля Stranded, этап обычного игрока от него не считается
  const st = Object.values(c.sources).find(s => s.output === 'GHOUL;3' && s.kind === 'drop');
  assert.deepEqual(st.modes, ['island']);
  assert.ok(!sourcesFor('GHOUL;3', c).sources.some(s => s.kind === 'drop'));
  assert.ok(!sourcesFor('GHOUL;3', c, 'ironman').sources.some(s => s.kind === 'drop'));
  const flesh = Object.values(c.sources).find(s => s.output === 'ROTTEN_FLESH' && s.kind === 'drop');
  assert.deepEqual(flesh.modes, ['island']);
  assert.ok(sourcesFor('ROTTEN_FLESH', c, 'island').sources.includes(flesh), 'дроп моба Stranded на Stranded открыт');
  assert.ok(!sourcesFor('ROTTEN_FLESH', c, 'ironman').sources.includes(flesh));
  // Ghoul с 0.28 падает только Common (вики Ghoul_Pet, pet-facts commonOnly): Epic со страницы Stranded (её таблица — до 0.28)
  // остаётся способом, но под сомнением — не открыт, и «не добыть» по нему не скажешь
  assert.equal(st.unsure, 'pet028');
  assert.ok(!sourcesFor('GHOUL;3', c, 'island').sources.includes(st));
  assert.deepEqual(doubtful('GHOUL;3', c, 'island'), [st]);
  assert.deepEqual(doubtful('GHOUL;3', c, 'ironman'), [], 'способ только Stranded');
  // Kat: Common → Epic из фактов вики, Epic → Legendary из NEU; уровень Taming — замок
  const chain = Object.values(c.sources).find(s => s.kind === 'kat' && s.output === 'GHOUL;3');
  assert.equal(chain.inputs[0].id, 'GHOUL;0');
  assert.deepEqual(chain.inputs[1], { id: 'GOLDEN_POWDER', count: 7 });
  assert.equal(chain.coins, 400000);
  assert.equal(chain.reqNode, 'skill:taming:10');
  assert.equal(c.sources['kat:GHOUL;4'].reqNode, 'skill:taming:20');
  assert.notEqual(c.items['GHOUL;3'].labels.path?.how, 'drop', 'путь Epic — не дроп Stranded');
  // Oringo торгует только в Traveling Zoo
  const zoo = Object.values(c.sources).find(s => s.kind === 'npc_shop' && s.output === 'TIGER;3');
  assert.equal(zoo.where, 'event:traveling_zoo');
  assert.match(zoo.condition, /Traveling Zoo/);
  // Tia и призыв драконов — из data/npc-facts.json и data/mob-facts.json (одни факты на справочник и гайды)
  assert.equal(c.nodes['npc:TIA_THE_FAIRY_NPC'].fairySoulsTotal, 295);
  assert.equal(c.nodes['npc:ORINGO_NPC'].event, 'traveling_zoo');
  const sup = c.edges.find(e => e.from === 'item:SUMMONING_EYE' && e.to === 'mob:SUPERIOR_ENDER_DRAGON_BOSS' && e.type === 'summons');
  assert.equal(sup.count, 8); assert.equal(sup.chance, 0.04);
});

test('питомцы 0.28 и мобы вики под именем NEU: убранный дроп не возвращается уловом, Common не садится на Epic', () => {
  const n = { items: new Map([
    neuItem('MEGALODON;3', 'Megalodon', { rarity: 'EPIC' }), neuItem('MEGALODON;4', 'Megalodon', { rarity: 'LEGENDARY' }),
    neuItem('TIGER_SHARK_SC', 'Tiger Shark', { recipes: [{ type: 'drops', name: '§bTiger Shark', level: 30, drops: [{ id: 'MEGALODON;3', chance: '0.05%' }] }] }),
    neuItem('GUARDIAN;2', 'Guardian', { rarity: 'RARE' }),
    neuItem('WETWING_SC', 'Wet Wing', { recipes: [{ type: 'drops', name: '§aWet Wing', level: 10, drops: [] }] }),
    neuItem('SEA_LUMIES', 'Sea Lumies'), neuItem('ATTRIBUTE_SHARD_W;1', 'Wing Shard', { rarity: 'COMMON' }),
  ]) };
  const sh = { constants: { FishingProfitItems: { categories: { 'Fishing Festival': ['MEGALODON;3'], Water: ['GUARDIAN;2'] } } } };
  const wiki = {
    mob_drops: [
      { json: JSON.stringify({ source: 'Great White Shark', drops: [{ name: '$c$ Megalodon Pet', chance: ['2.5%'] }] }) },
      { json: JSON.stringify({ source: 'Wetwing', drops: [{ name: 'Sea Lumies', chance: ['5%'] }] }) },
    ],
    shardPages: { 'Wing Shard': '== Obtaining ==\n=== Hunting ===\nFrom killing a {{MobSprite|Wetwing}}.\n' },
  };
  const c = buildCatalog({ hypixel: { items: [] }, neu: n, skyhanni: sh, wiki: { data: wiki }, now: 1 });
  const out = id => Object.values(c.sources).filter(s => s.output === id);
  // Megalodon с 0.28 не падает с Tiger Shark (drop-facts removed); запись SkyHanni «Fishing Festival» — дроп акулы, а не улов
  assert.ok(!out('MEGALODON;3').some(s => s.kind === 'drop' || s.kind === 'fishing'), JSON.stringify(out('MEGALODON;3')));
  // Common с Great White Shark в NEU нет (только Epic и Legendary): строка вики не садится на Epic или Legendary.
  // Из вики у Epic только шаг Kat с Rare (pet-facts katChains), у Legendary — ничего
  assert.deepEqual(out('MEGALODON;3').filter(s => s.from === 'wiki').map(s => [s.kind, s.inputs[0].id]), [['kat', 'MEGALODON;2']]);
  assert.ok(!out('MEGALODON;4').some(s => s.from === 'wiki'));
  // способ Epic — из фактов (stage-facts: Common с Great White Shark, дальше Kat), сверенный и для Stranded
  assert.equal(out('MEGALODON;3').find(s => s.kind === 'obtainment' && s.from === 'facts')?.island, true);
  // Guardian с 2025 — награда Superpairs, а не улов (drop-facts removed)
  assert.ok(!out('GUARDIAN;2').some(s => s.kind === 'fishing'));
  // Wetwing вики — Wet Wing NEU: моб один, и в дропе, и в охоте за шардом
  assert.equal(out('SEA_LUMIES').find(s => s.kind === 'drop')?.by, 'WETWING_SC');
  assert.equal(out('ATTRIBUTE_SHARD_W;1').find(s => s.kind === 'hunt')?.by, 'WETWING_SC');
  assert.ok(!c.nodes['mob:WIKI_WETWING']);
});

test('разбор очереди 28.12 по вики: Megalodon у Kat по шагу, Vargul и Tyashoi Alchemist только в Great Spook, NPC событий на Stranded, Festive Sinker у жителя, Crag', () => {
  const pet = (r, rarity) => neuItem(`MEGALODON;${r}`, 'Megalodon', { rarity });
  const n = { items: new Map([
    pet(0, 'COMMON'), pet(1, 'UNCOMMON'), pet(2, 'RARE'), pet(3, 'EPIC'),
    neuItem('MEGALODON;4', 'Megalodon', { rarity: 'LEGENDARY', recipes: [{ type: 'katgrade', input: 'MEGALODON;3', output: 'MEGALODON;4', items: ['GREAT_WHITE_SHARK_TOOTH:8'], coins: 500000, time: 604800 }] }),
    ...['NURSE', 'BLUE', 'TIGER', 'GREAT_WHITE'].map(t => neuItem(`${t}_SHARK_TOOTH`, `${t} Shark Tooth`)),
    neuItem('DARK_CANDY', 'Dark Candy'), neuItem('SCARE_FRAGMENT', 'Scare Fragment'),
    neuItem('VARGUL_NPC', 'Vargul', { island: 'hub', x: 1, y: 2, z: 3, recipes: [{ type: 'npc_shop', result: 'SCARE_FRAGMENT', cost: ['DARK_CANDY:10'] }] }),
    neuItem('GREAT_SPOOK_SWORD', 'Great Spook Sword'), neuItem('ICE_HUNK', 'Ice Hunk'), neuItem('WHITE_GIFT', 'White Gift'), neuItem('RED_GIFT', 'Red Gift'),
    neuItem('TYASHOI_ALCHEMIST_NPC', 'Tyashoi Alchemist', { island: 'hub', x: 1, y: 2, z: 3, recipes: [{ type: 'npc_shop', result: 'GREAT_SPOOK_SWORD', cost: ['DARK_CANDY:1'] }] }),
    neuItem('FROZEN_ALEX_NPC', 'Frozen Alex', { island: 'winter', x: 1, y: 2, z: 3, recipes: [{ type: 'npc_shop', result: 'ICE_HUNK', cost: ['WHITE_GIFT:1'] }] }),
    neuItem('EINARY_NPC', 'Einary', { island: 'winter', x: 1, y: 2, z: 3, recipes: [{ type: 'npc_shop', result: 'RED_GIFT', cost: ['WHITE_GIFT:1'] }] }),
    neuItem('FESTIVE_SINKER', 'Festive Sinker'), neuItem('WINTER_ROD', 'Winter Rod'), neuItem('ENCHANTED_EMERALD', 'Enchanted Emerald'),
    neuItem('SHERRY_NPC', 'Sherry', { island: 'winter', x: 1, y: 2, z: 3, recipes: [{ type: 'npc_shop', result: 'FESTIVE_SINKER', cost: ['SKYBLOCK_COIN:40000'] }] }),
    neuItem('SPONGE', 'Sponge'), neuItem('FISH_MERCHANT_NPC', 'Fish Merchant', { island: 'hub', x: 1, y: 2, z: 3, recipes: [{ type: 'npc_shop', result: 'SPONGE', cost: ['SKYBLOCK_COIN:40'] }] }),
  ]) };
  const h = { items: [{ id: 'KUUDRA_FOLLOWER_RELIC', name: 'Kuudra Follower Relic', category: 'ACCESSORY', tier: 'LEGENDARY' }],
    skills: { skills: { TAMING: { levels: [1, 5, 10, 20, 25].map(level => ({ level, unlocks: [] })) } } } };
  const c = buildCatalog({ hypixel: h, neu: n, now: 1 });
  const kat = id => Object.values(c.sources).filter(s => s.kind === 'kat' && s.output === id);
  // вики Megalodon_Pet, Pet Sitting: у каждой редкости свой шаг Kat и свой уровень Taming — у Uncommon и Rare есть способ
  for (const [r, tooth, coins, time, taming] of [[1, 'NURSE', 50000, 3600, 1], [2, 'BLUE', 100000, 21600, 5], [3, 'TIGER', 250000, 86400, 10]]) {
    const [s, ...more] = kat(`MEGALODON;${r}`);
    assert.equal(more.length, 0, `MEGALODON;${r}`);
    assert.deepEqual(s.inputs, [{ id: `MEGALODON;${r - 1}`, count: 1 }, { id: `${tooth}_SHARK_TOOTH`, count: 16 }]);
    assert.deepEqual([s.coins, s.duration, s.reqNode, s.from], [coins, time, `skill:taming:${taming}`, 'wiki']);
  }
  // Epic → Legendary есть в NEU: шаг вики его не дублирует
  assert.deepEqual(kat('MEGALODON;4').map(s => [s.from, s.inputs.map(i => i.id).join()]), [['neu', 'MEGALODON;3,GREAT_WHITE_SHARK_TOOTH']]);
  // часы Common — по оценке вики (stage-facts, как у Epic): ~130 ч, а не 4 ч общего правила дропа; Uncommon и Rare у Kat считаются от неё
  assert.deepEqual([c.items['MEGALODON;0'].labels.path.how, c.items['MEGALODON;0'].labels.path.hours, c.items['MEGALODON;0'].labels.path.why], ['fact', 130, ['падает с Great White Shark (Fishing 24, Fishing Festival; 2,5%)', '~130 ч']]);
  // у Epic остаётся сверенный путь целиком (stage-facts also): Common с Great White Shark и шаги Kat
  assert.match(c.sources['obtainment:MEGALODON;3']?.text || '', /^Common падает с Great White Shark/);
  // Vargul и Tyashoi Alchemist торгуют только во время Great Spook (вики Great_Spook, Vargul_the_Unearthed, Tyashoi_Alchemist)
  const shop = id => Object.values(c.sources).find(s => s.kind === 'npc_shop' && s.output === id);
  for (const id of ['SCARE_FRAGMENT', 'GREAT_SPOOK_SWORD']) {
    assert.equal(shop(id).where, 'event:great_spook', id);
    assert.equal(shop(id).condition, 'только в Great Spook (раз в год около Хэллоуина, две–три недели)', id);
  }
  assert.equal(onlyIn('great_spook'), 'только в Great Spook');
  // магазин события на Stranded — там, где стоит NPC: Vargul, Tyashoi Alchemist и Frozen Alex в Island NPCs нет, Einary есть (вики Stranded/NPCs)
  for (const [id, stranded] of [['SCARE_FRAGMENT', false], ['GREAT_SPOOK_SWORD', false], ['ICE_HUNK', false], ['RED_GIFT', true]]) {
    assert.match(shop(id).where, /^event:/, id);
    assert.equal(sourceOpen(shop(id), c, 'island'), stranded, id);
    assert.equal(sourceOpen(shop(id), c, 'normal'), true, id);
  }
  // «Где взять» в вики говорит, когда NPC торгует, — тем же условием, что справочник; у обычного способа пометки нет
  const way = (id, kind) => waysFor(id, c).find(w => w.kind === kind);
  assert.deepEqual(way('SCARE_FRAGMENT', 'npc_shop').notes, ['Продаёт не всегда: только в Great Spook (раз в год около Хэллоуина, две–три недели).']);
  assert.match(way('RED_GIFT', 'npc_shop').notes[0], /^Продаёт не всегда: только пока открыт Jerry's Workshop/);
  assert.equal(way('MEGALODON;1', 'kat').notes, undefined);
  assert.equal(way('SPONGE', 'npc_shop').notes, undefined);
  // Festive Sinker: Sherry на Stranded не позвать (Winter Island закрыт), а жители по истории вики дают его вместо Winter Rod —
  // способ есть, цена со строки Winter Rod, и это сказано (feature-facts villagerTrades was)
  const tr = Object.values(c.sources).find(s => s.kind === 'trade' && s.output === 'FESTIVE_SINKER');
  assert.deepEqual([tr.level, tr.was, tr.modes, tr.inputs], [3, 'WINTER_ROD', ['island'], [{ id: 'ENCHANTED_EMERALD', count: 5 }]]);
  assert.deepEqual(sourcesFor('FESTIVE_SINKER', c, 'island').sources.map(s => s.kind), ['trade']);
  assert.deepEqual(sourcesFor('FESTIVE_SINKER', c, 'normal').sources.map(s => s.kind), ['npc_shop']);
  assert.match(way('FESTIVE_SINKER', 'trade').notes[0], /^Только на Stranded, у жителя \(Villager\) своего острова\. Цена — со старой строки вики, где этот обмен давал Winter Rod: проверь в меню обменов\.$/);
  assert.equal(obtainHint(n.items, 'FESTIVE_SINKER', { gameMode: 'island', cat: c }).text,
    'обменять у жителя (Villager) своего острова: Enchanted Emerald ×5 (бывает не у каждого жителя, с 3-го уровня); цена — со старой строки вики (там Winter Rod), проверь в меню обменов');
  // Kuudra Gatekeeper с ноября 2025 — Crag (вики Crag, History); в NEU есть и сам Crag (CRAG_NPC), старую запись не трогаем
  assert.match(c.sources['obtainment:KUUDRA_FOLLOWER_RELIC']?.text || '', /^Crag \(раньше Kuudra Gatekeeper\) поднимает Kuudra Follower Artifact/);
});

test('слой фактов владельца применяется при сборке: ребро убрано, отчёт сохранён, остальное не тронуто', () => {
  const e = buildCatalog({ hypixel, neu, skyhanni, now: Date.UTC(2026, 11, 3) }).edges.find(x => x.type === 'ingredient_of');
  const key = `${e.from}>${e.to}>${e.type}${e.via ? '>' + e.via : ''}`;
  const facts = [{ op: 'disable', kind: 'facts', key, by: 'владелец', at: '2026-12-12T10:00:00Z', why: 'проверка', src: 'вики', checked: '2026-12-12' }, { op: 'disable', kind: 'facts', key: 'nope>nope>requires', by: 'в', at: 'x', why: 'п', src: 'в', checked: '2026-12-12' }];
  const plain = buildCatalog({ hypixel, neu, skyhanni, now: Date.UTC(2026, 11, 3) });
  const c2 = buildCatalog({ hypixel, neu, skyhanni, now: Date.UTC(2026, 11, 3), facts });
  assert.equal(c2.edges.length, plain.edges.length - 1);
  assert.deepEqual(c2.facts.applied, [key]);
  assert.equal(c2.facts.orphaned.length, 1);
  assert.equal(plain.facts, undefined);
});

test('обмен у жителя Stranded не прячет способ обычной игры: факт «где взять» и причина «нет способа» — по способам без modes', () => {
  const n = { items: new Map([
    neuItem('FLOWER_GENERATOR_1', 'Flower Minion I', { rarity: 'RARE' }),
    neuItem('ZOMBIE_TALISMAN', 'Zombie Talisman', { rarity: 'COMMON', type: 'ACCESSORY' }),
  ]) };
  const h = { items: [{ id: 'FLOWER_GENERATOR_1', name: 'Flower Minion I', tier: 'RARE' }] };
  const c = buildCatalog({ hypixel: h, neu: n, skyhanni: {}, now: 1 });
  // stage-facts.json: Dark Auction; feature-facts villagerTrades: житель 4-го уровня, 64 Enchanted Emerald (вики Stranded/Trades/With_Emeralds)
  assert.ok(c.items.FLOWER_GENERATOR_1.sources.includes('obtainment:FLOWER_GENERATOR_1'), 'обмен на Stranded не убирает Dark Auction обычной игры');
  assert.deepEqual(c.sources['trade:FLOWER_GENERATOR_1'].modes, ['island']);
  assert.equal(c.sources['trade:FLOWER_GENERATOR_1'].level, 4);
  // нет в API Hypixel, а способ есть только на Stranded: для обычной игры причина «нет в API», этапа нет
  assert.equal(c.items.ZOMBIE_TALISMAN.noSource, 'not_in_api');
  assert.equal(c.items.ZOMBIE_TALISMAN.labels.prov.stage, 'none');
});

test('ответ Hypixel, отставший от игры: старое имя NPC, редкость SUPREME и порядок ступеней', () => {
  const card = fromHypixel({ id: 'HAMMER', name: 'Hammer', tier: 'SUPREME', obtainment: 'Purchased from {npc:adventurer} in {zone:village}.' });
  assert.deepEqual(card.obtainment, { text: 'Purchased from Combat Merchant in Village.', refs: [{ kind: 'npc', id: 'combat_merchant' }, { kind: 'zone', id: 'village' }] });
  assert.equal(card.rarity, 'DIVINE', 'Celestial Starstone — вершина линии Crux');
  const rank = (id, rarity) => familyRank(id, { rarity }).join('.');
  assert.deepEqual([rank('CRUX_TALISMAN_7', 'DIVINE'), rank('CRUX_TALISMAN_7', 'SUPREME'), rank('CRUX_TALISMAN_6', 'MYTHIC')], ['6.0.7', '6.0.7', '5.0.6']);
  assert.deepEqual([onlyIn('spooky_festival'), onlyIn('december'), onlyIn('stock_exchange')], ['только в Spooky Festival', 'только в реальном декабре', 'только в Stock Exchange у мэра Diaz']);
});
