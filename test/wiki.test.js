import { test } from 'node:test';
import assert from 'node:assert/strict';
import { floorRanges } from '../src/wiki/ways.js';
import { itemPage, waysFor, parseChance, groupName, abilityTextFromLore, playerFromMember, statList, abilityDamage } from '../src/wiki/index.js';
import { pairOf } from '../i18n/msg.js';

// Мини-справочник в форме buildCatalog(): драконы и Zealot, сундук данжа, крафт, NPC
const D = n => `${n}_ENDER_DRAGON_BOSS`;
const cat = {
  items: {
    ASPECT_OF_THE_DRAGON: { id: 'ASPECT_OF_THE_DRAGON', name: 'Aspect of the Dragons', rarity: 'LEGENDARY', kind: 'weapon', category: 'SWORD',
      stats: { damage: 225, strength: 100, weapon_ability_damage: 12000 }, abilityScaling: 0.1,
      abilities: [{ kind: 'ability', name: 'Dragon Rage', trigger: 'RIGHT CLICK', button: 'right', manaCost: 100, damage: 12000, scalesWith: 'intelligence', scaling: 0.1, desc: 'All Monsters in front of you take 12,000 damage.' }],
      requires: [{ type: 'skill', node: 'skill:combat:18', text: 'Combat 18' }, { type: 'catacombs', node: 'catacombs:12', text: 'Catacombs 12' }],
      gemSlots: [{ type: 'JASPER', unlock: [{ coins: 50000 }, { item: 'FINE_JASPER_GEM', amount: 20 }] }],
      stars: [[{ essence: 'DRAGON', amount: 50 }], [{ essence: 'DRAGON', amount: 100 }]], museum: { category: 'COMBAT' },
      labels: { stage: { from: 'mid' }, branch: ['combat'], role: ['melee', 'mage'], keep: 'museum' },
      sources: ['drop:A', 'drop:A#2'] },
    SUMMONING_EYE: { id: 'SUMMONING_EYE', name: 'Summoning Eye', rarity: 'EPIC', sources: ['drop:EYE', 'drop:EYE#2'] },
    GIANTS_SWORD: { id: 'GIANTS_SWORD', name: "Giant's Sword", rarity: 'LEGENDARY', stats: { damage: 500, swing_range: 1 }, sources: ['drop:GS'],
      requires: [{ type: 'floor', node: 'floor:F6', text: 'Catacombs Floor VI' }] },
    ROGUE_SWORD: { id: 'ROGUE_SWORD', name: 'Rogue Sword', rarity: 'COMMON', sources: ['npc_shop:RS', 'craft:RS'] },
    EMERALD: { id: 'EMERALD', name: 'Emerald' },
    NECRON_HANDLE: { id: 'NECRON_HANDLE', name: "Necron's Handle", rarity: 'LEGENDARY', sources: ['dungeon_chest:NH', 'dungeon_chest:NH#2'] },
    TERROR: { id: 'TERROR', name: 'Terror Chestplate', rarity: 'LEGENDARY', sources: ['kuudra_chest:T', 'kuudra_chest:T#2', 'kuudra_chest:T#3'] },
    RECOMB: { id: 'RECOMB', name: 'Recombobulator 3000', rarity: 'LEGENDARY', sources: ['dungeon_chest:R', 'dungeon_chest:R#2'] },
    SOUL: { id: 'SOUL', name: 'Soul', flags: { soulbound: 'SOLO' }, sources: [] },
  },
  sources: {
    'drop:A': { kind: 'drop', output: 'ASPECT_OF_THE_DRAGON', by: D('YOUNG'), chance: null, chanceText: '3% per Summoning Eye', extra: [] },
    'drop:A#2': { kind: 'drop', output: 'ASPECT_OF_THE_DRAGON', by: D('OLD'), chance: null, chanceText: '3% per Summoning Eye', extra: [] },
    'drop:EYE': { kind: 'drop', output: 'SUMMONING_EYE', by: 'ZEALOT_SPECIAL_MONSTER', chance: 1, extra: [] },
    'drop:EYE#2': { kind: 'drop', output: 'SUMMONING_EYE', by: 'VOIDGLOOM_SERAPH_4_BOSS', chance: 0.01, extra: [] },
    'drop:GS': { kind: 'drop', output: 'GIANTS_SWORD', by: 'SADAN_BOSS', chance: 0.00187, extra: ['§e§lFound in: §8Bedrock Chest', '§e§lChest Price: §625,000,000 coins'] },
    'dungeon_chest:NH': { kind: 'dungeon_chest', output: 'NECRON_HANDLE', by: 'NECRON_BOSS', where: 'floor:F7', chest: 'Bedrock Chest', coins: 100000000, chance: 0.001 },
    'dungeon_chest:NH#2': { kind: 'dungeon_chest', output: 'NECRON_HANDLE', by: 'NECRON_BOSS', where: 'floor:M7', chest: 'Bedrock Chest', coins: 100000000, chance: 0.0013 },
    'kuudra_chest:T': { kind: 'kuudra_chest', output: 'TERROR', where: 'kuudra:hot', chance: 0.04 },
    'kuudra_chest:T#2': { kind: 'kuudra_chest', output: 'TERROR', where: 'kuudra:basic', chance: 0.043 },
    'kuudra_chest:T#3': { kind: 'kuudra_chest', output: 'TERROR', where: 'kuudra:infernal', chance: 0.03 },
    'dungeon_chest:R': { kind: 'dungeon_chest', output: 'RECOMB', where: 'floor:F5', chest: 'Bedrock Chest', coins: 5000000, chance: 0.01 },
    'dungeon_chest:R#2': { kind: 'dungeon_chest', output: 'RECOMB', where: 'floor:F7', chest: 'Bedrock Chest', coins: 10000000, chance: 0.02 },
    'npc_shop:RS': { kind: 'npc_shop', output: 'ROGUE_SWORD', by: 'WEAPONSMITH_NPC', coins: 100, inputs: [] },
    'craft:RS': { kind: 'craft', output: 'ROGUE_SWORD', inputs: [{ id: 'EMERALD', count: 120 }], req: 'Requires: Emerald III' },
  },
  nodes: {
    [`mob:${D('YOUNG')}`]: { kind: 'mob', name: 'Young Ender Dragon', level: 325, panorama: 'combat_3' },
    [`mob:${D('OLD')}`]: { kind: 'mob', name: 'Old Ender Dragon', level: 358, panorama: 'combat_3' },
    'mob:ZEALOT_SPECIAL_MONSTER': { kind: 'mob', name: 'Special Zealot', level: 73, panorama: 'combat_3' },
    'mob:ZEALOT_MONSTER': { kind: 'mob', name: 'Zealot', level: 73, panorama: 'combat_3' },
    'mob:SADAN_BOSS': { kind: 'mob', name: 'Sadan', panorama: 'dungeon' },
    'mob:NECRON_BOSS': { kind: 'mob', name: 'Necron', panorama: 'dungeon' },
    'island:combat_3': { kind: 'island', title: 'The End' },
    'island:hub': { kind: 'island', title: 'Hub' },
    'npc:WEAPONSMITH_NPC': { kind: 'npc', title: 'Weaponsmith (NPC)', island: 'hub' },
  },
  edges: [
    { from: 'floor:F6', to: 'mob:SADAN_BOSS', type: 'spawns' }, { from: 'floor:M6', to: 'mob:SADAN_BOSS', type: 'spawns' },
    { from: 'floor:F7', to: 'mob:NECRON_BOSS', type: 'spawns' }, { from: 'floor:M7', to: 'mob:NECRON_BOSS', type: 'spawns' },
    { from: 'item:EMERALD', to: 'item:ROGUE_SWORD', type: 'ingredient_of', via: 'craft:RS' },
  ],
};

test('шанс «за каждый глаз» и общее имя группы мобов', () => {
  assert.deepEqual(parseChance({ chanceText: '3% per Summoning Eye' }, cat), { chance: 0.03, per: 'SUMMONING_EYE', perName: 'Summoning Eye' });
  assert.equal(parseChance({ chance: 0.5 }, cat).chance, 0.5);
  assert.equal(groupName(['Young Ender Dragon', 'Old Ender Dragon']), 'Ender Dragon');
  assert.equal(groupName(['Zealot']), 'Zealot');
});

test('дракон: цепочка Zealot → Special Zealot → Summoning Eye → алтарь → бой, драконы одной группой', () => {
  const [w] = waysFor('ASPECT_OF_THE_DRAGON', cat);
  assert.equal(w.kind, 'drop');
  assert.deepEqual(w.steps.map(s => s.kind), ['appears', 'get', 'summon', 'kill']);
  assert.equal(w.steps[0].oneIn, 420);
  assert.equal(w.steps[2].item.count, 8);
  const kill = w.steps[3];
  assert.equal(kill.group, 'Ender Dragon');
  assert.equal(kill.mobs.length, 2);
  assert.equal(kill.island.name, 'The End');
  assert.equal(w.chance, 0.03);
  assert.equal(w.per.id, 'SUMMONING_EYE');
});

test('сундук данжа: этажи и цена сундука из пометок NEU', () => {
  const [w] = waysFor('GIANTS_SWORD', cat);
  assert.equal(w.kind, 'dungeon_chest');
  assert.deepEqual(w.steps[0].floors, ['F6', 'M6']);
  assert.equal(w.steps[1].chest, 'Bedrock Chest');
  assert.equal(w.steps[1].cost, 25000000);
});

test('сундук награды босса: F7 и M7 — один способ, шанс от и до, а не «убивай Necron»', () => {
  const ways = waysFor('NECRON_HANDLE', cat);
  assert.equal(ways.length, 1);
  const [w] = ways;
  assert.equal(w.kind, 'dungeon_chest');
  assert.deepEqual(w.steps.map(s => s.kind), ['floor', 'chest']);
  assert.deepEqual(w.steps[0].floors, ['F7', 'M7']);
  assert.equal(w.steps[0].boss.id, 'NECRON_BOSS');
  assert.equal(w.steps[1].chest, 'Bedrock Chest');
  assert.equal(w.steps[1].cost, 100000000);
  assert.equal(w.chance, 0.001);
  assert.equal(w.chanceMax, 0.0013);
});

test('лут сундука на нескольких этажах: один способ, этажи диапазоном, босс — только если он один', () => {
  const ways = waysFor('RECOMB', cat);
  assert.equal(ways.length, 1);
  assert.deepEqual(ways[0].steps[0].floors, ['F5', 'F7']);
  assert.equal(ways[0].steps[0].boss, null);
  assert.equal(ways[0].chance, 0.01);
  assert.equal(ways[0].chanceMax, 0.02);
  assert.deepEqual(floorRanges(['F7', 'F1', 'F2', 'F3', 'M5', 'M6', 'F5']), ['F1–F3', 'F5', 'F7', 'M5', 'M6']);
});

test('сундук Kuudra: все тиры одним способом, по порядку тиров, шанс от и до', () => {
  const ways = waysFor('TERROR', cat);
  assert.equal(ways.length, 1);
  assert.equal(ways[0].where, 'kuudra:Basic, Hot, Infernal');
  assert.equal(ways[0].chance, 0.03);
  assert.equal(ways[0].chanceMax, 0.043);
});

test('крафт раньше NPC, у NPC — остров, у крафта — требование', () => {
  const ways = waysFor('ROGUE_SWORD', cat);
  assert.deepEqual(ways.map(w => w.kind), ['craft', 'npc_shop']);
  assert.equal(ways[0].req, 'Emerald III');
  assert.equal(ways[0].inputs[0].count, 120);
  assert.deepEqual(ways[1].npc, { id: 'WEAPONSMITH_NPC', name: 'Weaponsmith', island: { id: 'hub', name: 'Hub' } });
});

test('страница: статы по порядку, способность с ростом от Intelligence, отметки требований', () => {
  const player = playerFromMember({ skills: { combat: { level: 24 } }, dungeons: { catacombs: { level: 9 }, floors: { 5: 3, 6: 0 } } }, { intelligence: 500 });
  const p = itemPage('ASPECT_OF_THE_DRAGON', cat, { player });
  assert.deepEqual(p.stats.map(s => s.name), ['Damage', 'Strength']);
  assert.equal(p.abilities[0].button, 'right');
  assert.equal(p.abilities[0].you, 18000);
  assert.deepEqual(p.requires.map(r => r.ok), [true, false]);
  assert.equal(p.stage, 'mid');
  assert.equal(p.museum, true);
  assert.equal(p.ironman, false);
  assert.deepEqual(p.stars.total, { DRAGON: 150 });
  assert.equal(p.gems[0].type, 'JASPER');
  const gs = itemPage('GIANTS_SWORD', cat, { player });
  assert.equal(gs.requires[0].ok, false, 'F6 не пройден');
  assert.equal(itemPage('NOPE', cat), null);
});

test('без профиля — без отметок; Ironman — без цены рынка', () => {
  const p = itemPage('ASPECT_OF_THE_DRAGON', cat, { price: { market: 1 } });
  assert.deepEqual(p.requires.map(r => r.ok), [null, null]);
  assert.equal(p.abilities[0].you, null);
  assert.ok(p.price);
  const iron = itemPage('ASPECT_OF_THE_DRAGON', cat, { price: { market: 1 }, gameMode: 'ironman' });
  assert.equal(iron.ironman, true);
  assert.equal(iron.price, null);
  assert.equal(itemPage('SOUL', cat).tradeable, false);
  assert.deepEqual(itemPage('EMERALD', cat).usedIn.map(x => x.id), ['ROGUE_SWORD']);
  assert.equal(itemPage('EMERALD', cat).usedIn[0].via, 'craft');
});

test('«Идёт в»: у мутации вид источника — mutation, а не крафт', () => {
  const m = {
    ...cat,
    items: { ...cat.items, CHOCONUT: { id: 'CHOCONUT', name: 'Choconut' }, CHOCOBERRY: { id: 'CHOCOBERRY', name: 'Chocoberry', sources: ['mutation:CB'] } },
    sources: { ...cat.sources, 'mutation:CB': { kind: 'mutation', output: 'CHOCOBERRY', inputs: [{ id: 'CHOCONUT', count: 1 }] } },
    edges: [...cat.edges, { from: 'item:CHOCONUT', to: 'item:CHOCOBERRY', type: 'ingredient_of', via: 'mutation:CB' }],
  };
  assert.deepEqual(itemPage('CHOCONUT', m).usedIn, [{ id: 'CHOCOBERRY', name: 'Chocoberry', rarity: undefined, via: 'mutation' }]);
});

test('описание способности из переведённого лора', () => {
  const lore = ['Damage: +500', '', "Способность: Giant's Slam (ПКМ)", 'Бьёт мечом о землю и наносит 100,000 урона', 'врагам рядом.', 'Mana Cost: 100✎'];
  assert.equal(abilityTextFromLore(lore, "Giant's Slam"), 'Бьёт мечом о землю и наносит 100,000 урона врагам рядом.');
  assert.equal(abilityTextFromLore(['§6Ability: Dragon Rage §e§lRIGHT CLICK', '§7All Monsters take damage.', ''], 'Dragon Rage'), 'All Monsters take damage.');
  assert.equal(abilityTextFromLore(lore, 'Other'), null);
});

test('мелочи: статы без нулей и служебных, урон способности', () => {
  assert.deepEqual(statList({ strength: 5, damage: 10, weapon_ability_damage: 9, speed: 0 }).map(s => s.key), ['damage', 'strength']);
  assert.deepEqual(statList({ weapon_ability_damage: 3000 }, { keepAbilityDamage: true }).map(s => s.name), ['Base Ability Damage'], 'у вещи без разобранной способности урон способности не теряется');
  assert.equal(abilityDamage({ damage: 100000, scaling: 0.05, scalesWith: 'intelligence' }, 500), 125000);
  assert.equal(abilityDamage({ damage: 100 }, 500), null);
});

test('Prestige Kuudra и текст Hypixel «где взять» не теряются', () => {
  const cat = { items: { HOT_TERROR_HELMET: { id: 'HOT_TERROR_HELMET', name: 'Hot Terror Helmet', sources: ['prestige:HOT_TERROR_HELMET'] }, TERROR_HELMET: { id: 'TERROR_HELMET', name: 'Terror Helmet' }, X: { id: 'X', name: 'X', sources: ['obtainment:X'] } },
    sources: { 'prestige:HOT_TERROR_HELMET': { kind: 'prestige', output: 'HOT_TERROR_HELMET', note: '10 stars', inputs: [{ id: 'TERROR_HELMET', count: 1 }], essence: [{ type: 'CRIMSON', amount: 150 }] },
      'obtainment:X': { kind: 'obtainment', output: 'X', text: 'Purchased at the Dark Auction.' } }, nodes: {}, edges: [] };
  const [p] = waysFor('HOT_TERROR_HELMET', cat);
  assert.equal(p.note, '10 stars'); assert.deepEqual(p.essence, [{ type: 'CRIMSON', amount: 150 }]);
  assert.equal(waysFor('X', cat)[0].text, 'Purchased at the Dark Auction.');
  // текст Hypixel на карточке — по-русски, английская версия показывает его как есть (Pulse Ring: «Crafted using Orbs of Energy obtained from…»)
  const hyp = text => { cat.sources['obtainment:X'] = { kind: 'obtainment', output: 'X', from: 'hypixel', text }; return waysFor('X', cat)[0].text; };
  const orb = 'Crafted using Orbs of Energy obtained from killing Fire Eels in the Crimson Isle.';
  assert.equal(hyp(orb), 'Крафтится из: Orbs of Energy, источник: Fire Eels, Crimson Isle.');
  assert.equal(pairOf(hyp(orb)), orb);
  assert.equal(hyp('Upgraded using items purchased from Liz at the Trade Center!'), 'Улучшается с помощью предметов, продаёт Liz, Trade Center.');
  assert.equal(hyp('Earned upon reaching Bestiary Milestone L and talking to Bramass Beastslayer.'), 'Награда за Bestiary Milestone L, выдаёт Bramass Beastslayer.');
  assert.equal(hyp('Upgraded using Nurse Shark Teeth obtained during Fishing Festivals.'), 'Улучшается с помощью: Nurse Shark Teeth, источник: Fishing Festivals.');
  assert.equal(hyp('Upgrade earned by completing all objectives in three of the Dungeon Hub races.'), 'Следующая ступень. Награда за все задания трёх гонок в Dungeon Hub.');
  assert.equal(hyp('Purchased from the Bingo Shop during the first week of each month.'), 'Купить у Bingo Shop в первую неделю месяца.');
  // «Recipe unlocked from X» у самого X ничего не объясняет: рядом с рецептом не показываем
  cat.sources['craft:X'] = { kind: 'craft', output: 'X', inputs: [{ id: 'TERROR_HELMET', count: 1 }] }; cat.items.X.sources = ['craft:X', 'obtainment:X'];
  cat.sources['obtainment:X'] = { kind: 'obtainment', output: 'X', from: 'hypixel', text: 'Recipe unlocked from X.', refs: [{ kind: 'recipe_unlock', id: 'X' }] };
  assert.deepEqual(waysFor('X', cat).map(w => w.kind), ['craft']);
});

test('anvilChain: книга чар — сколько штук каждого уровня нужно', async () => {
  const { anvilChain } = await import('../src/wiki/item.js');
  const c = {
    items: {
      'L;1': { name: 'L I', sources: [] },
      'L;2': { name: 'L II', sources: ['anvil:L;2'] },
      'L;3': { name: 'L III', sources: ['lore:L;3', 'anvil:L;3'] },
      X: { name: 'X', sources: ['craft:X'] },
    },
    sources: {
      'anvil:L;2': { kind: 'anvil', inputs: [{ id: 'L;1', count: 2 }] },
      'anvil:L;3': { kind: 'anvil', inputs: [{ id: 'L;2', count: 2 }] },
      'lore:L;3': { kind: 'lore' }, 'craft:X': { kind: 'craft', inputs: [{ id: 'L;1', count: 1 }] },
    },
  };
  assert.deepEqual(anvilChain('L;3', c).map(x => [x.id, x.count]), [['L;1', 4], ['L;2', 2], ['L;3', 1]]);
  assert.equal(anvilChain('L;1', c), null);
  assert.equal(anvilChain('X', c), null);
});

test('wikiMe: что есть у игрока — вещи, Accessory Bag, питомцы как TYPE;N, MF и Pet Luck', async () => {
  const { wikiMe } = await import('../src/wiki/player.js');
  const m = { sbLevel: 123.7, skills: { combat: { level: 30 } }, inv: { inventory: [{ id: 'HYPERION' }], talismans: [{ id: 'ZOMBIE_TALISMAN' }] },
    pets: [{ type: 'ENDER_DRAGON', tier: 'LEGENDARY' }] };
  const w = wikiMe(m, { mf: { total: 120, cap: 500, sources: [{ key: 'combat', label: 'Combat', mf: 30, cost: 9 }], temp: [{ key: 'cookie', label: 'Booster Cookie', mf: 10, active: true, cost: 1 }] } });
  assert.equal(w.sb, 123);
  assert.deepEqual(w.owned, ['ENDER_DRAGON;4', 'HYPERION', 'ZOMBIE_TALISMAN']);
  assert.equal(w.player.skills.combat, 30);
  assert.deepEqual(w.mf.sources, [{ key: 'combat', label: 'Combat', mf: 30 }]);
  assert.equal(w.mf.temp[0].active, true);
  assert.equal(w.petLuck, 0, 'Pet Luck убран в 0.28');
  assert.equal(wikiMe(null), null);
});

test('Essence: сундуки за забег → главный способ → Salvage → прочее → мобы', () => {
  const cat = {
    items: {
      ESSENCE_WITHER: { id: 'ESSENCE_WITHER', name: 'Wither Essence', sources: ['d', 'd2', 'm', 's', 'o', 'o2'] },
      LIVID_DAGGER: { id: 'LIVID_DAGGER', name: 'Livid Dagger' },
    },
    sources: {
      d: { kind: 'dungeon_chest', output: 'ESSENCE_WITHER', where: 'floor:F1', count: 4, countMax: 6, chance: 1, perRun: true },
      d2: { kind: 'dungeon_chest', output: 'ESSENCE_WITHER', where: 'floor:M7', count: 30, countMax: 100, chance: 1, perRun: true },
      m: { kind: 'drop', output: 'ESSENCE_WITHER', by: 'X', chance: 0.1 },
      s: { kind: 'salvage', output: 'ESSENCE_WITHER', inputs: [{ id: 'LIVID_DAGGER', count: 1, essence: 40 }], places: ['npc'] },
      o: { kind: 'obtainment', output: 'ESSENCE_WITHER', text: 'Секреты', rank: 3.5 },
      o2: { kind: 'obtainment', output: 'ESSENCE_WITHER', text: 'Главное', rank: 1.5 },
    },
    nodes: {}, edges: [],
  };
  const ways = waysFor('ESSENCE_WITHER', cat);
  assert.deepEqual(ways.map(w => w.kind), ['dungeon_chest', 'obtainment', 'salvage', 'obtainment', 'drop']);
  assert.equal(ways[0].where, 'floor:F1, M7');
  assert.match(ways[0].text, /от 4 шт\. на F1 до 100 шт\. на M7/);
  assert.match(ways[2].text, /у Malik\. Больше всего даёт Livid Dagger — 40 шт\./);
  assert.equal(ways[2].inputs[0].id, 'LIVID_DAGGER');
});

test('itemPage: вариант NEU через дефис находит вещь справочника с двоеточием', () => {
  const mini = { items: { 'INK_SACK:3': { id: 'INK_SACK:3', name: 'Cocoa Beans', rarity: 'COMMON', kind: 'material' } }, edges: [] };
  const p = itemPage('INK_SACK-3', mini);
  assert.ok(p);
  assert.equal(p.name, 'Cocoa Beans');
  assert.equal(itemPage('INK_SACK-9', mini), null);
});

test('chainDeal: купить или собрать — мгновенная покупка с мгновенной, заявка с заявкой', async () => {
  const { chainDeal } = await import('../src/wiki/item.js');
  const chain = [{ id: 'F;1', count: 16 }, { id: 'F;2', count: 8 }, { id: 'F;5', count: 1 }];
  const bz = (buy, sell) => ({ market: 'bazaar', buy, sell });
  // как у Feast V: сразу дешевле собрать из I, заявкой — купить готовую
  const q = { 'F;1': bz(1.8e6, 1.5e6), 'F;2': bz(8e6, 3e6), 'F;5': bz(36e6, 20.54e6) };
  const d = chainDeal(chain, id => q[id]);
  assert.deepEqual(d.buy, { from: 'F;1', count: 16, total: 28.8e6, top: 36e6, save: 7.2e6 });
  assert.deepEqual(d.order, { from: 'F;5', count: 1, total: 20.54e6, top: 20.54e6, save: 0 });
  assert.equal(d.assemble, true); assert.equal(d.from, 'F;1');
  assert.deepEqual(d.rows[0], { id: 'F;1', count: 16, buy: 1.8e6, order: 1.5e6, buyTotal: 28.8e6, orderTotal: 24e6 });
  // экономия меньше 3% — покупать готовую
  const near = chainDeal(chain, id => ({ ...q, 'F;1': bz(2.2e6, 1.5e6) })[id]);
  assert.equal(near.assemble, false); assert.equal(near.buy.from, 'F;5'); assert.equal(near.buy.save, 0);
  // готовая не продаётся — собирать; аукцион: заявок нет
  const ah = chainDeal(chain, id => (id === 'F;5' ? null : { market: 'ah', buy: 1e6, sell: 9e5 }));
  assert.equal(ah.assemble, true); assert.equal(ah.buy.top, 0); assert.equal(ah.buy.save, 0); assert.equal(ah.order, null);
  assert.equal(chainDeal(chain, () => null), null);
});

test('Рыбалка: место словами вместо сырого ключа, у Trophy Fish — зона, шанс вида, доля тира и ссылка на гайд', async () => {
  const { placeName } = await import('../src/wiki/ways.js');
  const c = {
    items: { MOLDFIN_GOLD: { id: 'MOLDFIN_GOLD', name: 'Moldfin GOLD', sources: ['fishing:M'] }, GOLDEN_FISH_BRONZE: { id: 'GOLDEN_FISH_BRONZE', name: 'Golden Fish BRONZE', sources: ['fishing:G'] },
      SPONGE: { id: 'SPONGE', name: 'Sponge', sources: ['fishing:S'] }, OBFUSCATED_FISH_1_BRONZE: { id: 'OBFUSCATED_FISH_1_BRONZE', name: 'Obfuscated-1 BRONZE' } },
    sources: {
      'fishing:M': { kind: 'fishing', output: 'MOLDFIN_GOLD', where: 'island:crimson_isle', category: 'Trophy Fish', species: 'moldfin', tier: 'gold', liquid: 'lava', chance: 0.02, zones: ['Mystic Marsh', 'Scarleton'], zone: 'Mystic Marsh, Scarleton', text: 'Поплавок в зоне Mystic Marsh.' },
      'fishing:G': { kind: 'fishing', output: 'GOLDEN_FISH_BRONZE', where: 'island:crimson_isle', category: 'Trophy Fish', species: 'golden_fish', tier: 'bronze', liquid: 'lava', zones: [], zone: null, text: 'Появляется не раньше 8 минут рыбалки.' },
      'fishing:S': { kind: 'fishing', output: 'SPONGE', where: 'water', category: 'Water' },
    },
    nodes: { 'island:crimson_isle': { kind: 'island', title: 'Crimson Isle' }, 'island:mining_3': { kind: 'island', title: 'Dwarven Mines' }, 'event:spooky': { kind: 'event', title: 'Spooky Festival' } },
    edges: [],
  };
  assert.equal(placeName(c, 'island:crimson_isle'), 'Crimson Isle');
  assert.equal(placeName(c, 'mining_3'), 'Dwarven Mines');
  assert.equal(placeName(c, 'event:spooky'), 'Spooky Festival');
  assert.equal(placeName(c, 'island:lotus_atoll'), 'Lotus Atoll');
  assert.equal(placeName(c, 'lava'), 'лава');
  assert.equal(placeName(c, 'Runic mobs'), 'Runic mobs');
  const [m] = waysFor('MOLDFIN_GOLD', c);
  assert.equal(m.place, 'Crimson Isle');
  assert.deepEqual(m.zones, ['Mystic Marsh', 'Scarleton']);
  assert.equal(m.chance, 0.02);
  assert.ok(m.notes.some(t => /Золото — 2% уловов/.test(t) && /100-й улов/.test(t)));
  assert.equal(m.guide.path, 'guides/trophy');
  const [g] = waysFor('GOLDEN_FISH_BRONZE', c);
  assert.equal(g.chance, null);
  assert.match(g.chanceText, /8–12 минут/);
  assert.ok(!g.notes.some(t => /Trophy Chance умножает/.test(t)), 'Golden Fish стат не касается');
  assert.equal(waysFor('SPONGE', c)[0].liquid, 'water');
  assert.equal(waysFor('SPONGE', c)[0].place, null);
});
