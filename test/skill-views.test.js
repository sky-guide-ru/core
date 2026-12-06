import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enchantIndex, enchantsView, enchLevelsView, stakesView } from '../src/guides/enchanting-view.js';
import { potionIndex, potionsView, compareView, mixinList } from '../src/guides/alchemy-view.js';
import { petIndex, ownPets, katView, katTime } from '../src/guides/taming-view.js';
import { tableTiles, autoViews } from '../src/guides/gathering-util.js';

const book = (id, name, effects) => ({ id, name, kind: 'enchant_book', effects, sources: [] });
const CAT = {
  items: {
    'SHARPNESS;1': book('SHARPNESS;1', 'Sharpness I', ['Sharpness I Increases melee damage dealt by 5%']),
    'SHARPNESS;7': book('SHARPNESS;7', 'Sharpness VII', ['Sharpness VII Increases melee damage dealt by 65%', 'Sources: - Enchantment Table (I-V) - Bazaar (VI-VII)', 'Conflicts: - Smite']),
    'EFFICIENCY;10': book('EFFICIENCY;10', 'Efficiency X', ['Efficiency X Grants +220 Mining Speed.', 'Requirements: - Enchanting Level 20']),
    'ULTIMATE_WISE;5': book('ULTIMATE_WISE;5', 'Ultimate Wise V', ['Ultimate Wise V Reduces ability mana cost by 50%.', 'You can only have 1 Ultimate Enchantment on an item!']),
    'POTION_SPEED;8': { id: 'POTION_SPEED;8', name: 'Speed VIII Potion', kind: 'potion', effects: ['Speed VIII (3:00) Grants +40 Speed.'], sources: ['b1'] },
    'POTION_HASTE;4': { id: 'POTION_HASTE;4', name: 'Haste IV Potion', kind: 'potion', effects: ['Haste IV (3:00) Increases your Mining Speed by 200.'], sources: ['b2'] },
    'POTION_DUNGEON;7': { id: 'POTION_DUNGEON;7', name: 'Dungeon VII Potion', kind: 'potion', effects: ['Speed IV (60:00) Grants +20 Speed.', 'Strength IV (60:00) Grants +20 Strength.'], sources: ['n1'] },
    'TIGER;0': { id: 'TIGER;0', name: '[Lvl {LVL}] Tiger', kind: 'pet', sources: ['d1'], labels: { stage: { from: 'mid' } } },
    'TIGER;1': { id: 'TIGER;1', name: '[Lvl {LVL}] Tiger', kind: 'pet', sources: ['k1'] },
    'TIGER;2': { id: 'TIGER;2', name: '[Lvl {LVL}] Tiger', kind: 'pet', sources: ['k2'] },
    ENCHANTED_RAW_CHICKEN: { id: 'ENCHANTED_RAW_CHICKEN', name: 'Enchanted Raw Chicken', kind: 'material' },
  },
  nodes: {
    'enchant:sharpness': { id: 'enchant:sharpness', kind: 'enchant', enchant: 'sharpness', appliesTo: ['SWORD', 'GAUNTLET'] },
    'enchant:efficiency': { id: 'enchant:efficiency', kind: 'enchant', enchant: 'efficiency', appliesTo: ['GAUNTLET', 'PICKAXE', 'DRILL'] },
    'enchant:ultimate_wise': { id: 'enchant:ultimate_wise', kind: 'enchant', enchant: 'ultimate_wise', appliesTo: ['SWORD'] },
    'enchant:ghost': { id: 'enchant:ghost', kind: 'enchant', enchant: 'ghost', appliesTo: ['SWORD'] },
    'collection:COAL:3': { id: 'collection:COAL:3', kind: 'collection_tier', item: 'COAL', tier: 3, amount: 250, title: 'Coal III' },
    'pet:TIGER': { id: 'pet:TIGER', kind: 'pet', pet: 'TIGER', skill: 'combat' },
  },
  sources: {
    b1: { id: 'b1', kind: 'brew', output: 'POTION_SPEED;8' },
    b2: { id: 'b2', kind: 'brew', output: 'POTION_HASTE;4', unlock: 'collection:COAL:3' },
    n1: { id: 'n1', kind: 'npc_shop', output: 'POTION_DUNGEON;7', by: 'OPHELIA_NPC' },
    d1: { id: 'd1', kind: 'drop', output: 'TIGER;0' },
    k1: { id: 'k1', kind: 'kat', output: 'TIGER;1', inputs: [{ id: 'TIGER;0', count: 1 }], coins: 15000, duration: 86400 },
    k2: { id: 'k2', kind: 'kat', output: 'TIGER;2', inputs: [{ id: 'TIGER;1', count: 1 }, { id: 'ENCHANTED_RAW_CHICKEN', count: 64 }], coins: 75000, duration: 172800 },
  },
  edges: [],
};
const ctx = { catalog: CAT, price: id => (id === 'ENCHANTMENT_SHARPNESS_7' ? 40e6 : 0), name: id => CAT.items[id]?.name || id, has: () => false };

test('enchantIndex: максимум, группа без гибридов, эффект, источники, требование', () => {
  const list = enchantIndex(CAT);
  assert.equal(list.length, 3, 'зачарование без книг пропущено');
  const sharp = list.find(e => e.key === 'SHARPNESS');
  assert.deepEqual([sharp.max, sharp.group, sharp.req, sharp.ultimate], [7, 'sword', 0, false]);
  assert.equal(sharp.effect, 'Increases melee damage dealt by 65%');
  assert.deepEqual(sharp.sources, ['Enchantment Table (I-V)', 'Bazaar (VI-VII)']);
  assert.deepEqual(sharp.conflicts, ['Smite']);
  const eff = list.find(e => e.key === 'EFFICIENCY');
  assert.deepEqual([eff.group, eff.req], ['mining', 20], 'Gauntlet не тянет Efficiency в мечи');
  assert.equal(list.find(e => e.key === 'ULTIMATE_WISE').ultimate, true);
});

test('enchantsView и enchLevelsView: цена книги, закрытое по уровню, гость без отметок', () => {
  const list = enchantIndex(CAT);
  const v = enchantsView(ctx, list, { lvl: 10 });
  const sharp = v.items.find(i => i.key === 'SHARPNESS');
  assert.equal(sharp.group, 'Мечи');
  assert.ok(sharp.facts.some(f => /40/.test(f[1])), 'цена книги максимума');
  assert.equal(v.items.find(i => i.key === 'EFFICIENCY').state, 'off');
  assert.equal(enchantsView(ctx, list, { guest: true }).items.find(i => i.key === 'EFFICIENCY').state, undefined);
  const lv = enchLevelsView(ctx, list, { lvl: 10, milestones: [{ lvl: 10, text: 'Experimentation Table' }] });
  assert.deepEqual(lv.items.map(i => i.key), ['l10', 'l20']);
  assert.equal(lv.items[0].state, 'done');
  assert.equal(lv.items[1].state, undefined);
  const st = stakesView([{ name: 'A', lvl: 0, facts: [] }, { name: 'B', lvl: 20, facts: [] }, { name: 'C', lvl: 40, facts: [] }], { lvl: 25 });
  assert.deepEqual(st.items.map(i => i.state), ['done', 'next', 'off']);
});

test('potionIndex и potionsView: группы, коллекция рецепта, действующий эффект', () => {
  const list = potionIndex(CAT);
  const by = k => list.find(p => p.key === k);
  assert.deepEqual([by('SPEED').max, by('SPEED').group, by('SPEED').duration, by('SPEED').effect], [8, 'brew', '3:00', 'Grants +40 Speed.']);
  assert.deepEqual(by('HASTE').unlock, { id: 'collection:COAL:3', item: 'COAL', tier: 3, amount: 250, title: 'Coal III' });
  assert.deepEqual([by('DUNGEON').group, by('DUNGEON').by], ['other', ['Ophelia']]);
  const view = coll => potionsView(ctx, list, { active: id => id === 'speed', coll });
  const closed = view(() => ({ amount: 100, tier: 2 })).items;
  assert.equal(closed.find(i => i.key === 'SPEED').state, 'done');
  assert.equal(closed.find(i => i.key === 'HASTE').state, 'off');
  assert.match(closed.find(i => i.key === 'HASTE').facts[0][1], /100 из 250/);
  assert.equal(view(() => ({ amount: 0, tier: 3 })).items.find(i => i.key === 'HASTE').state, undefined, 'тир открыт в коопе, хотя свой вклад 0');
  assert.equal(view(() => null).items.find(i => i.key === 'HASTE').state, undefined, 'коллекции не видны: не пишем «закрыт»');
});

test('petIndex и katView: ступени Kat, скидка за уровень, оставшиеся ступени', () => {
  const list = petIndex(CAT);
  assert.equal(list.length, 1);
  const t = list[0];
  assert.deepEqual([t.type, t.skill, t.stage, t.how], ['TIGER', 'combat', 'mid', ['drop']]);
  assert.deepEqual(t.steps.map(s => [s.to, s.coins, s.inputs.length]), [[1, 15000, 0], [2, 75000, 1]]);
  assert.equal(katTime(86400), '1 д');
  const own = ownPets({ pets: [{ type: 'TIGER', tier: 'COMMON', level: 3 }, { type: 'TIGER', tier: 'UNCOMMON', level: 100 }] });
  assert.deepEqual(own.get('TIGER'), { tier: 1, level: 100 });
  const katTiers = [{ lvl: 1, tier: 1 }, { lvl: 5, tier: 2 }];
  const mine = katView(ctx, list, { own, taming: 50, katTiers }).items[0];
  assert.equal(mine.facts.length, 1, 'только оставшаяся ступень');
  assert.match(mine.value, /52,5/, '75 000 со скидкой 30%');
  assert.equal(katView(ctx, list, { own: new Map(), taming: 0, katTiers }).items[0].state, 'off');
  assert.equal(katView(ctx, list, { guest: true, own, katTiers }).items[0].facts.length, 2);
});

test('tableTiles и autoViews: «—» не выводится, тон и «ты здесь», свой view не трогаем', () => {
  const sec = { kind: 'table', columns: ['Что', 'Цена', 'Где'], rows: [[{ text: 'A', item: 'X', tone: 'good' }, '—', 'Hub'], ['B', '5', '—'], [{ text: 'C', tone: 'muted' }, '7', 'Park']], current: 1 };
  const v = tableTiles(sec);
  assert.deepEqual(v.items.map(i => [i.name, i.value, i.state]), [['A', undefined, 'done'], ['B', '5', 'next'], ['C', '7', 'off']]);
  assert.equal(v.items[0].open, 'X');
  assert.equal(v.items[1].facts, undefined);
  const mine = { type: 'tiles', items: [] };
  const out = autoViews([{ ...sec, tile: { value: 2 } }, { kind: 'table', rows: [['a', 'b']], view: mine, tile: {} }, { kind: 'text', text: 'x' }, { kind: 'checklist', items: [{ text: 'q', done: true }] }]);
  assert.equal(out[0].view.items[0].value, 'Hub');
  assert.equal(out[0].tile, undefined);
  assert.equal(out[1].view, mine);
  assert.equal(out[2].view, undefined);
  assert.equal(out[3].view.type, 'tiles');
  const cmp = compareView({ columns: ['', 'God Potion', 'Booster Cookie'], rows: [['Цена', '1 млн', '—'], ['Срок', '12 ч', '4 дня']] }, ['GOD_POTION_2']);
  assert.deepEqual(cmp.items.map(i => i.facts.length), [2, 1]);
});

test('mixinList: известные по-русски, новые из справочника текстом игры', () => {
  const cat = { items: {
    A_MIXIN: { id: 'A_MIXIN', effects: ['Mixins provide a buff that can be added to God Potions in a brewing stand and lasts for the full duration.', 'Gain +10 Ferocity!', 'Duration: 36h 0m'], sources: ['s1'] },
    NEW_MIXIN: { id: 'NEW_MIXIN', effects: ['Mixins provide a buff that can be added to God Potions in a brewing stand and lasts for the full duration.', 'Grants the following: - +3 Magic Find - +5 Tracking Right-click to consume! (Requires active Booster Cookie)'], sources: ['s2'] },
    STONE: { id: 'STONE', effects: ['A rock'] },
  }, sources: { s1: { kind: 'npc_shop', by: 'BARTENDER_NPC' }, s2: { kind: 'craft' } } };
  const list = mixinList(cat, [{ id: 'A_MIXIN', gives: '+10 Ferocity', where: 'Bartender' }]);
  assert.deepEqual(list.map(x => x.id), ['A_MIXIN', 'NEW_MIXIN']);
  assert.equal(list[1].gives, '+3 Magic Find, +5 Tracking');
  assert.equal(list[1].where, 'крафт');
});

import { fishingStyle, arrangeFishingSteps } from '../src/guides/fishing.js';
import { catchSeconds, catchesPerHour } from '../src/guides/trophy-data.js';
import { goalHours, lavaFishingSpeed } from '../src/guides/trophy.js';
import { linkTiles } from '../src/guides/index.js';

test('fishingStyle и arrangeFishingSteps: советы по месту, где игрок рыбачит', () => {
  assert.equal(fishingStyle({ kills: { pond_squid_1: 900 }, trophies: 5 }), 'water');
  assert.equal(fishingStyle({ kills: { pond_squid_1: 100 }, trophies: 900 }), 'lava');
  assert.equal(fishingStyle({ kills: { pond_squid_1: 4000 }, trophies: 300 }), 'both', 'лава живая, хотя воды за всю игру больше');
  assert.equal(fishingStyle({ lvl: 30, hasLava: true }), 'lava');
  assert.equal(fishingStyle({ lvl: 30, hasLava: true, hasWater: true }), 'both');
  assert.equal(fishingStyle({ lvl: 30 }), 'water');
  const next = [{ title: 'Возьми Hellfire Rod', track: 'lava', priority: 85 }, { title: 'Собери Thunder Armor', track: 'lava', priority: 80 }, { title: 'Возьми Rod of the Sea', track: 'water', priority: 82 }, { title: 'Качай Fishing', priority: 60 }, { title: 'Поймай трофеи', track: 'trophy', priority: 75 }];
  const water = arrangeFishingSteps(next, 'water').map(n => n.title);
  assert.deepEqual(water, ['Вода: возьми Rod of the Sea', 'Качай Fishing', 'Лава: возьми Hellfire Rod', 'Trophy Fish: поймай трофеи']);
  const lava = arrangeFishingSteps(next, 'lava').map(n => n.title);
  assert.deepEqual(lava.slice(0, 3), ['Лава: возьми Hellfire Rod', 'Лава: собери Thunder Armor', 'Trophy Fish: поймай трофеи']);
  assert.equal(arrangeFishingSteps(next, 'both').length, 5);
});

test('Trophy Fish: темп по Fishing Speed и время цели по точкам', () => {
  assert.equal(catchSeconds(0), 19);
  assert.equal(catchSeconds(350), 4);
  assert.equal(catchSeconds(999), 4, 'выше предела Crimson Isle не ускоряет');
  assert.equal(catchSeconds(350, 20), 21.5, 'Slugfish: поплавок лежит 20 секунд');
  assert.ok(catchesPerHour(100) > 240 && catchesPerHour(100) < 250);
  const st = (group, hours) => ({ hours, fish: { group } });
  assert.equal(goalHours([st('volcano', 3), st('volcano', 5), st('dojo', 4), st('any', 2)]), 9, 'точки по очереди, внутри точки самый долгий');
  assert.equal(goalHours([st('dojo', 4), st('any', 60)]), 60, 'то, что клюёт везде, считается попутно');
  const lore = n => [`§7Fishing Speed: §a+${n}`];
  const ctx2 = { owned: new Map([['HELLFIRE_ROD', [{ lore: lore(75) }]], ['GOLD_HUNTER_HELMET', [{ lore: lore(10) }]]]) };
  assert.deepEqual(lavaFishingSpeed(ctx2, { rod: 'HELLFIRE_ROD', hunter: { set: 'GOLD_HUNTER' } }), { speed: 85, known: true });
  assert.equal(lavaFishingSpeed(ctx2, { rod: null }).known, false);
});

test('linkTiles: плитка про вещь открывает её карточку, пояснение не трогаем', () => {
  const cat = { items: { BLOBFISH_BRONZE: { name: 'Blobfish BRONZE' }, ENCHANTED_BOOK: { name: 'Enchanted Book' }, 'TIGER;4': { name: '[Lvl {LVL}] Tiger' } } };
  const sec = [{ view: { type: 'tiles', items: [{ icon: 'BLOBFISH_BRONZE', name: 'Blobfish' }, { icon: 'ENCHANTED_BOOK', name: 'Charm' }, { icon: 'TIGER;4', name: 'Tiger (Epic или выше)' }, { icon: 'ENCHANTED_BOOK', name: 'Enchanted Book', open: 'X' }] } }];
  linkTiles(sec, cat);
  assert.deepEqual(sec[0].view.items.map(i => i.open), ['BLOBFISH_BRONZE', undefined, 'TIGER;4', 'X']);
});

import { rodChoices } from '../src/guides/trophy.js';
test('Trophy Fish: план под каждую лавовую удочку, первой идёт самая быстрая', () => {
  const lore = n => [`§7Fishing Speed: §a+${n}`];
  const owned = new Map([['HELLFIRE_ROD', [{ lore: lore(20) }]], ['INFERNO_ROD', [{ lore: lore(250) }]], ['ROD_OF_THE_SEA', [{ lore: lore(300) }]]]);
  const ctx2 = { owned, has: id => owned.has(id), catalog: { items: {} }, name: id => id };
  const fish = [{ key: 'blobfish', name: 'Blobfish', base: 0.25, group: 'any', total: 0, tiers: { bronze: 0, silver: 0, gold: 0, diamond: 0 }, atLeast: { bronze: false, silver: false, gold: false, diamond: false } }];
  const list = rodChoices({ pets: [] }, ctx2, fish);
  assert.deepEqual(list.map(r => r.id), ['INFERNO_ROD', 'HELLFIRE_ROD'], 'удочка для воды не в счёт; разогнанная Inferno быстрее Hellfire');
  assert.deepEqual(list.map(r => [r.tfc.rod, r.pace.speed]), [['INFERNO_ROD', 250], ['HELLFIRE_ROD', 20]]);
  assert.ok(list[0].plan.totals.master < list[1].plan.totals.master);
});

import { rodUpgrades, trophyChance, vanilleSetup, trophyPlan } from '../src/guides/trophy.js';
test('Trophy Fish: улучшения удочки — Trophy Line и звёзды видны на удочке, Vanille считается на Starter Lava Rod', () => {
  const lore = n => [`§7Fishing Speed: §a+${n}`];
  const rodInst = { lore: lore(73), rarity: 'EPIC', stars: 2, reforge: 'pitchin', enchants: { charm: 1 }, upgrades: [{ kind: 'rod', id: 'TROPHY_LINE' }] };
  const owned = new Map([['INFERNO_ROD', [rodInst]], ['STARTER_LAVA_ROD', [{ lore: lore(17), enchants: {} }]]]);
  const P = { HOT_BAIT: 50, HELLFIRE_ROD: 37_000_000, MAGMA_FISH_GOLD: 300_000, MAGMA_FISH_DIAMOND: 5_600_000, ENCHANTMENT_CHARM_5: 1_500_000 };
  const ctx2 = { owned, has: id => owned.has(id), catalog: { items: {} }, name: id => id, price: id => P[id] || 0 };
  const m = { pets: [], skills: { enchanting: { level: 60 }, mining: { level: 60 } } };
  const tiers = { bronze: 0, silver: 1, gold: 0, diamond: 0 };
  const fishOf = (key, base, group) => ({ key, name: key, base, group, total: 5, tiers, atLeast: { bronze: true, silver: true, gold: false, diamond: false } });
  const fish = [fishOf('blobfish', 0.25, 'any'), fishOf('lava_horse', 0.02, 'any'), fishOf('vanille', 0.08, 'vanille')];

  const tfc = trophyChance(m, ctx2);
  assert.equal(tfc.total, 20 + 0.8 + 5, 'Inferno Rod 20 + две звезды по 0,4 + Trophy Line 5');
  assert.equal(tfc.line, true);
  assert.ok(!tfc.unknown.join(' ').includes('Trophy Line'));

  const vanille = vanilleSetup(m, ctx2);
  assert.deepEqual([vanille.tfc, vanille.speed], [5, 17], 'Vanille: Trophy Chance и Fishing Speed от Starter Lava Rod');
  const rod = rodChoices(m, ctx2, fish, { vanille }).find(r => r.id === 'INFERNO_ROD');
  const fast = trophyPlan(fish, rod.tfc, { speed: rod.pace.speed }).steps.find(s => s.key === 'vanille' && s.goal === 'master');
  const real = rod.plan.steps.find(s => s.key === 'vanille' && s.goal === 'master');
  assert.ok(real.hours > fast.hours * 1.2, 'на Starter Lava Rod Vanille дольше, чем если бы ловилась на Inferno Rod');

  const ups = rodUpgrades(m, ctx2, fish, rod, { lvl: 30, vanille });
  const by = Object.fromEntries(ups.map(u => [u.key, u]));
  assert.deepEqual([by.line.have, by.reforge.have, by.charm.have, by.bait.have, by.vanille.have], [true, true, false, false, true]);
  assert.equal(by.next.id, 'HELLFIRE_ROD');
  assert.equal(by.next.locked, 'с Fishing 35');
  assert.equal(by.next.price, 4 * 5_600_000, 'самый дешёвый путь — крафт из 4 Diamond Magmafish');
  assert.ok(by.bait.saved > 0 && by.charm.saved > 0 && by.line.saved === 0);
  assert.equal(ups[0].key, 'bait', 'сначала доступное и дешёвое');
  assert.ok(ups.findIndex(u => u.key === 'next') < ups.findIndex(u => u.key === 'line'), 'то, что уже стоит, в конце');
});
