import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, factCard, why, nameOf, aliasIds, confident, mechanicCard, requirementsText } from '../src/catalog/fact.js';

// Мини-справочник в форме buildCatalog(): вещь с дропом, остров с требованиями, этаж
const cat = {
  items: {
    SUMMONING_EYE: { id: 'SUMMONING_EYE', name: 'Summoning Eye', rarity: 'EPIC', kind: 'material', sources: ['drop:EYE'], labels: { stage: { from: 'mid' }, branch: ['slayer'], path: { how: 'drop', via: 'drop:EYE', gate: 'mid', hours: 0, why: [] } }, wiki: 'https://example/wiki', from: { name: 'hypixel' } },
    HYPERION: { id: 'HYPERION', name: 'Hyperion', rarity: 'LEGENDARY', kind: 'weapon', requires: [{ type: 'floor', node: 'floor:F7', text: 'Catacombs Floor VII' }], sources: ['craft:H'], labels: { stage: { from: 'endgame' }, branch: ['dungeons'] }, from: {} },
    SCROLL: { id: 'SCROLL', name: 'Necron Scroll', rarity: 'EPIC', kind: 'material', sources: [], noSource: 'limited', labels: {}, from: {} },
  },
  sources: {
    'drop:EYE': { kind: 'drop', output: 'SUMMONING_EYE', count: 1, by: 'ZEALOT_MONSTER', chance: 0.0005, chanceText: '0.05%', from: 'neu', id: 'drop:EYE' },
    'craft:H': { kind: 'craft', output: 'HYPERION', count: 1, inputs: [{ id: 'SUMMONING_EYE', count: 8 }, { id: 'SCROLL', count: 1 }], from: 'neu', id: 'craft:H' },
  },
  nodes: {
    'mob:ZEALOT_MONSTER': { id: 'mob:ZEALOT_MONSTER', kind: 'mob', title: 'Zealot' },
    'island:the_end': { id: 'island:the_end', kind: 'island', title: 'The End' },
    'floor:F7': { id: 'floor:F7', kind: 'floor', title: 'Floor VII' },
    'skill:combat:15': { id: 'skill:combat:15', kind: 'skill_level', title: 'Combat 15' },
  },
  edges: [
    { from: 'skill:combat:15', to: 'floor:F7', type: 'requires', hard: true },
    { from: 'mob:ZEALOT_MONSTER', to: 'island:the_end', type: 'located_in' },
    { from: 'mob:ZEALOT_MONSTER', to: 'item:SUMMONING_EYE', type: 'drops', via: 'drop:EYE', chance: 0.0005 },
  ],
};

test('resolve: id, название, узел, несколько слов', () => {
  assert.equal(resolve(cat, 'summoning_eye')[0].id, 'SUMMONING_EYE');
  assert.equal(resolve(cat, 'Summoning Eye')[0].id, 'SUMMONING_EYE');
  assert.equal(resolve(cat, 'island:the_end')[0].id, 'island:the_end');
  assert.equal(resolve(cat, 'the end')[0].id, 'island:the_end');
  assert.equal(resolve(cat, 'floor vii')[0].id, 'floor:F7');
  assert.deepEqual(resolve(cat, 'такого нет xyz'), []);
});

test('factCard: вещь — этап, шанс, вики; узел — требования и дроп', () => {
  const c = factCard(cat, 'SUMMONING_EYE');
  assert.match(c, /Этап: mid/); assert.match(c, /с Zealot · шанс 0\.05%/); assert.match(c, /example\/wiki/);
  assert.match(factCard(cat, 'HYPERION'), /Требования: Catacombs Floor VII \[floor:F7\]/);
  assert.match(factCard(cat, 'SCROLL'), /Нет способа получения: limited/);
  const f = factCard(cat, 'floor:F7');
  assert.match(f, /нужно: Combat 15/);
  assert.match(factCard(cat, 'mob:ZEALOT_MONSTER'), /Summoning Eye {2}chance=0\.05%/);
  assert.match(factCard(cat, 'nope'), /Нет в справочнике/);
});

test('why: цепочка требований и ингредиентов до дна, с количеством', () => {
  const w = why(cat, 'HYPERION');
  assert.match(w, /требует:\n\s+Catacombs Floor VII|требует:\n\s+Floor VII/);
  assert.match(w, /Combat 15/);
  assert.match(w, /8× Summoning Eye/);
  assert.match(w, /способа в справочнике нет \(limited\)/);
  assert.equal(nameOf(cat, 'skill:combat:15'), 'Combat 15');
});

test('factCard: вещь призывает босса (ребро summons) — сколько штук и шанс варианта', () => {
  const c2 = { ...cat, nodes: { ...cat.nodes, 'mob:SUPERIOR_ENDER_DRAGON_BOSS': { id: 'mob:SUPERIOR_ENDER_DRAGON_BOSS', kind: 'mob', title: 'Superior Ender Dragon', summonCount: 8, spawnChance: 0.04 } },
    edges: [...cat.edges, { from: 'item:SUMMONING_EYE', to: 'mob:SUPERIOR_ENDER_DRAGON_BOSS', type: 'summons', count: 8, chance: 0.04 }] };
  assert.match(factCard(c2, 'SUMMONING_EYE'), /Призывает: Superior Ender Dragon \(8×, шанс варианта 4%\)/);
  assert.match(factCard(c2, 'mob:SUPERIOR_ENDER_DRAGON_BOSS'), /← Призывает \(1\):\n  - Summoning Eye/);
});

test('why: дроп с босса, которого призывают, ведёт к вещи призыва', () => {
  const c2 = { ...cat, items: { ...cat.items, FRAG: { id: 'FRAG', name: 'Superior Dragon Fragment', kind: 'material', sources: ['drop:F'], labels: { path: { via: 'drop:F' } }, from: {} } },
    sources: { ...cat.sources, 'drop:F': { kind: 'drop', output: 'FRAG', by: 'SUPERIOR_ENDER_DRAGON_BOSS', chance: 1, from: 'neu', id: 'drop:F' } },
    nodes: { ...cat.nodes, 'mob:SUPERIOR_ENDER_DRAGON_BOSS': { id: 'mob:SUPERIOR_ENDER_DRAGON_BOSS', kind: 'mob', title: 'Superior Ender Dragon', spawnNote: 'рекомб-глаза поднимают шанс' } },
    edges: [...cat.edges, { from: 'item:SUMMONING_EYE', to: 'mob:SUPERIOR_ENDER_DRAGON_BOSS', type: 'summons', count: 8, chance: 0.04 }] };
  const w = why(c2, 'FRAG');
  assert.match(w, /призыв: 8× Summoning Eye, шанс этого варианта 4% \(рекомб-глаза поднимают шанс\)/);
  assert.match(w, /8× Summoning Eye \[SUMMONING_EYE\]/);
  assert.match(w, /с Zealot/);
});

test('resolve: частые написания этажей, Master Mode, тиров Slayer и Kuudra ведут к своему узлу', () => {
  const c = { items: {}, sources: {}, edges: [], nodes: {
    'floor:F0': { title: 'Entrance' }, 'floor:F7': { title: 'F7' }, 'floor:M1': { title: 'M1' }, 'floor:M3': { title: 'M3' },
    'slayer_boss:blaze:1': { title: 'Inferno Demonlord I' }, 'slayer_boss:blaze:2': { title: 'Inferno Demonlord II' }, 'slayer_boss:wolf:4': { title: 'Sven Packmaster IV' },
    'slayer:zombie:5': { title: 'Zombie Slayer 5' }, 'slayer_boss:zombie:5': { title: 'Revenant Horror V' },
    'kuudra:basic': { title: 'Kuudra Basic' }, 'kuudra:infernal': { title: 'Kuudra Infernal' }, 'island:kuudra': { title: "Kuudra's Hollow" }, 'pet:KUUDRA': { title: 'KUUDRA' },
  } };
  const top = q => resolve(c, q)[0]?.id;
  for (const q of ['Floor VII', 'floor 7', 'Catacombs Floor VII', 'этаж 7']) assert.equal(top(q), 'floor:F7', q);
  assert.equal(top('floor 0'), 'floor:F0');
  for (const q of ['Master Mode', 'Master Mode 1', 'MM1']) assert.equal(top(q), 'floor:M1', q);
  for (const q of ['Master Mode 3', 'мастер мод 3', 'Master Mode Floor III']) assert.equal(top(q), 'floor:M3', q);
  for (const q of ['Inferno Demonlord T2', 'Blaze Slayer tier 2', 'Blaze T2', 'Inferno Demonlord II']) assert.equal(top(q), 'slayer_boss:blaze:2', q);
  assert.equal(top('Sven T4'), 'slayer_boss:wolf:4');
  assert.equal(top('Revenant Horror V'), 'slayer_boss:zombie:5');
  assert.equal(top('Zombie Slayer 5'), 'slayer:zombie:5', 'уровень слеера, а не тир босса');
  assert.deepEqual(aliasIds(c, 'Kuudra'), ['kuudra:basic', 'island:kuudra'], 'босс, а не питомец');
  assert.equal(top('Kuudra T5'), 'kuudra:infernal');
  assert.equal(top('Infernal Kuudra'), 'kuudra:infernal');
  assert.deepEqual(aliasIds(c, 'Master Mode 9'), []);
  assert.deepEqual(aliasIds(c, 'Hot'), [], 'одно слово тира без Kuudra — не Kuudra');
});

test('confident: отвечать только при уверенном совпадении, иначе — список на выбор', () => {
  assert.equal(confident(resolve(cat, 'floor vii'), 'floor vii').id, 'floor:F7');
  assert.equal(confident(resolve(cat, 'Summoning Eye'), 'Summoning Eye').id, 'SUMMONING_EYE');
  // поиск items-ru: русский запрос — да; английский — только если слова запроса начинают слова названия
  assert.equal(confident([{ id: 'HYPERION', why: 'поиск' }], 'гиперион', cat).id, 'HYPERION');
  assert.equal(confident([{ id: 'HYPERION', why: 'поиск' }], 'Hyperio', cat).id, 'HYPERION');
  assert.equal(confident([{ id: 'SUMMONING_EYE', why: 'поиск' }], 'Master Mode', cat), null);
  assert.equal(confident([{ id: 'HYPERION', why: 'название (часть)' }], 'yperi', cat), null);
  // «все слова»: один такой узел — да, несколько — выбор
  assert.equal(confident([{ id: 'a', why: 'все слова' }], 'x y').id, 'a');
  assert.equal(confident([{ id: 'a', why: 'все слова' }, { id: 'b', why: 'все слова' }], 'x y'), null);
  assert.equal(confident([], 'x'), null);
});

test('why: обрезанная цепочка говорит, что дальше есть ещё; mechanicCard не берёт случайные совпадения', () => {
  const w = why(cat, 'HYPERION', { depth: 1 });
  assert.match(w, /дальше цепочка не показана \(глубина 1\)/);
  assert.doesNotMatch(why(cat, 'HYPERION'), /не показана/);
  // одинаковые рёбра requires — одна строка
  const dup = { ...cat, edges: [...cat.edges, { from: 'skill:combat:15', to: 'floor:F7', type: 'requires' }] };
  assert.equal(why(dup, 'floor:F7').match(/Combat 15/g).length, 1);
  assert.equal(mechanicCard(cat, 'Zeal'), '', 'часть названия — не карточка');
  assert.match(mechanicCard(cat, 'the end'), /The End/);
});

test('resolve: уровни HotM, HotF и Catacombs, короткие имена боссов, «мм7», «T5 Kuudra»', () => {
  const c = { items: {}, sources: {}, edges: [], nodes: {
    'hotm:7': { title: 'Heart of the Mountain 7' }, 'hotf:3': { title: 'Heart of the Forest 3' }, 'catacombs:30': { title: 'Catacombs 30' }, 'floor:M7': { title: 'M7' },
    'slayer_boss:wolf:4': { title: 'Sven Packmaster IV' }, 'slayer_boss:zombie:5': { title: 'Revenant Horror V' }, 'slayer_boss:spider:4': { title: 'Tarantula Broodfather IV' },
    'slayer_boss:enderman:4': { title: 'Voidgloom Seraph IV' }, 'slayer_boss:blaze:2': { title: 'Inferno Demonlord II' }, 'slayer:zombie:5': { title: 'Zombie Slayer 5' },
    'kuudra:infernal': { title: 'Kuudra Infernal' },
  } };
  const top = q => resolve(c, q)[0]?.id;
  for (const q of ['HotM 7', 'Heart of the Mountain tier 7', 'хотм 7']) assert.equal(top(q), 'hotm:7', q);
  assert.equal(top('HotF 3'), 'hotf:3');
  for (const q of ['Cata 30', 'Catacombs 30', 'ката 30']) assert.equal(top(q), 'catacombs:30', q);
  assert.equal(top('мм7'), 'floor:M7');
  assert.equal(top('Sven 4'), 'slayer_boss:wolf:4');
  for (const q of ['Rev 5', 'T5 Rev', 'Revenant 5']) assert.equal(top(q), 'slayer_boss:zombie:5', q);
  assert.equal(top('Zombie Slayer 5'), 'slayer:zombie:5', 'уровень слеера, а не тир босса');
  assert.equal(top('Tara 4'), 'slayer_boss:spider:4');
  assert.equal(top('Eman 4'), 'slayer_boss:enderman:4');
  assert.equal(top('Blaze 2'), 'slayer_boss:blaze:2');
  assert.equal(top('T5 Kuudra'), 'kuudra:infernal');
  assert.deepEqual(aliasIds(c, 'Sven 9'), [], 'тира нет — не угадываем');
});

test('confident: точки карты — не ответ, число запроса — в названии, кириллица — жаргон или транслит, ⚚ — только по просьбе', () => {
  const c = { items: {
    HYPERION: { id: 'HYPERION', name: 'Hyperion' }, HOPPER: { id: 'HOPPER', name: 'Hopper' }, ASPECT_OF_THE_END: { id: 'ASPECT_OF_THE_END', name: 'Aspect of the End' },
    TERMINATOR: { id: 'TERMINATOR', name: 'Terminator' }, STARRED_TERMINATOR: { id: 'STARRED_TERMINATOR', name: '⚚ Terminator' }, WOLF_GENERATOR_4: { id: 'WOLF_GENERATOR_4', name: 'Wolf Minion IV' },
  }, nodes: { 'poi:aote': { id: 'poi:aote', title: 'aote' } }, sources: {}, edges: [] };
  // «aote» у SkyHanni — точка на карте; ответ — вещь
  assert.equal(confident([{ id: 'poi:aote', why: 'название' }], 'aote', c), null);
  assert.equal(confident([{ id: 'poi:aote', why: 'название' }, { id: 'ASPECT_OF_THE_END', why: 'поиск' }], 'AOTE', c).id, 'ASPECT_OF_THE_END');
  // жаргон: «хупер» — Hyperion, а не Hopper по созвучию
  assert.equal(confident([{ id: 'HYPERION', why: 'поиск' }], 'хупер', c).id, 'HYPERION');
  assert.equal(confident([{ id: 'HOPPER', why: 'поиск' }], 'хупер', c), null);
  // кириллица в транслите — начало названия; звёздный вариант — только если о нём спросили
  assert.equal(confident([{ id: 'STARRED_TERMINATOR', why: 'поиск' }, { id: 'TERMINATOR', why: 'поиск' }], 'терминатор', c).id, 'TERMINATOR');
  assert.equal(confident([{ id: 'STARRED_TERMINATOR', why: 'поиск' }, { id: 'TERMINATOR', why: 'поиск' }], 'starred terminator', c).id, 'STARRED_TERMINATOR');
  // число из запроса должно быть в названии: «Sven 5» — не Wolf Minion IV
  assert.equal(confident([{ id: 'WOLF_GENERATOR_4', why: 'поиск' }], 'Sven 5', c), null);
});

test('requirementsText: сет — части, питомец — его вещь, босс — где появляется, пусто — «в справочнике нет»', () => {
  const c = {
    items: {
      WISE_DRAGON_HELMET: { id: 'WISE_DRAGON_HELMET', name: 'Wise Dragon Helmet', sources: [], labels: {}, from: {} },
      WISE_DRAGON_CHESTPLATE: { id: 'WISE_DRAGON_CHESTPLATE', name: 'Wise Dragon Chestplate', requires: [{ node: 'skill:combat:15', text: 'Combat 15' }], sources: ['craft:W'], labels: {}, from: {} },
      WISE_FRAGMENT: { id: 'WISE_FRAGMENT', name: 'Wise Dragon Fragment', sources: [], labels: {}, from: {} },
      'GOLDEN_DRAGON;4': { id: 'GOLDEN_DRAGON;4', name: '[Lvl {LVL}] Golden Dragon', requires: [{ node: 'skill:combat:15', text: 'Combat 15' }], sources: [], labels: {}, from: {} },
    },
    sources: { 'craft:W': { kind: 'craft', output: 'WISE_DRAGON_CHESTPLATE', count: 1, inputs: [{ id: 'WISE_FRAGMENT', count: 80 }], from: 'neu', id: 'craft:W' } },
    nodes: {
      'set:WISE_DRAGON': { id: 'set:WISE_DRAGON', kind: 'armor_set', title: 'Wise Dragon', parts: ['WISE_DRAGON_HELMET', 'WISE_DRAGON_CHESTPLATE'] },
      'pet:GOLDEN_DRAGON': { id: 'pet:GOLDEN_DRAGON', kind: 'pet', pet: 'GOLDEN_DRAGON', title: 'GOLDEN_DRAGON' },
      'mob:LIVID_BOSS': { id: 'mob:LIVID_BOSS', kind: 'mob', title: 'Livid' },
      'floor:F5': { id: 'floor:F5', kind: 'floor', title: 'F5' },
      'catacombs:14': { id: 'catacombs:14', kind: 'catacombs_level', title: 'Catacombs 14' },
      'hotm:7': { id: 'hotm:7', kind: 'hotm_level', title: 'Heart of the Mountain 7' },
      'skill:combat:15': { id: 'skill:combat:15', kind: 'skill_level', title: 'Combat 15' },
    },
    edges: [
      { from: 'floor:F5', to: 'mob:LIVID_BOSS', type: 'spawns' },
      { from: 'catacombs:14', to: 'floor:F5', type: 'requires', hard: true },
    ],
  };
  const set = requirementsText(c, 'set:WISE_DRAGON');
  assert.match(set, /сет: .*Wise Dragon Helmet.*Wise Dragon Chestplate/);
  assert.match(set, /Требования частей: Combat 15/);
  assert.match(set, /Цепочка для Wise Dragon Chestplate:/);
  assert.match(set, /80× Wise Dragon Fragment/);
  assert.match(requirementsText(c, 'pet:GOLDEN_DRAGON'), /питомец, цепочка для его вещи:[\s\S]*Combat 15/);
  const livid = requirementsText(c, 'mob:LIVID_BOSS');
  assert.match(livid, /Встречается: .*F5/);
  assert.match(livid, /Catacombs 14/);
  assert.match(requirementsText(c, 'hotm:7'), /нет ни требований, ни способов получения.*скажи, что в справочнике сайта этого нет/);
});

test('resolve и confident: боссы Slayer по-русски, миньон — только по просьбе, короткий запрос — не длинное чужое название', () => {
  const c = { items: {
    SVEN_GENERATOR_6: { id: 'SVEN_GENERATOR_6', name: 'Sven Minion VI' }, TORN_CLOTH: { id: 'TORN_CLOTH', name: 'Torn Cloth' }, KAT_FLOWER: { id: 'KAT_FLOWER', name: 'Kat Flower' },
    END_BARN_SKIN: { id: 'END_BARN_SKIN', name: 'The End Barn Skin' }, JUJU_SHORTBOW: { id: 'JUJU_SHORTBOW', name: 'Juju Shortbow' },
  }, sources: {}, edges: [], nodes: {
    'slayer_boss:wolf:4': { title: 'Sven Packmaster IV' }, 'slayer_boss:zombie:5': { title: 'Revenant Horror V' }, 'slayer_boss:spider:4': { title: 'Tarantula Broodfather IV' },
    'slayer_boss:enderman:4': { title: 'Voidgloom Seraph IV' }, 'slayer_boss:blaze:2': { title: 'Inferno Demonlord II' },
  } };
  const top = q => resolve(c, q)[0]?.id;
  for (const [q, id] of [['свен 4', 'slayer_boss:wolf:4'], ['рев 5', 'slayer_boss:zombie:5'], ['ревенант 5', 'slayer_boss:zombie:5'], ['тара 4', 'slayer_boss:spider:4'],
    ['еман 4', 'slayer_boss:enderman:4'], ['блейз 2', 'slayer_boss:blaze:2']]) assert.equal(top(q), id, q);
  // «Sven 6» — тира нет, и это не миньон Sven Minion VI, пока о миньоне не спросили
  assert.equal(confident([{ id: 'SVEN_GENERATOR_6', why: 'поиск' }], 'Sven 6', c), null);
  assert.equal(confident([{ id: 'SVEN_GENERATOR_6', why: 'поиск' }], 'Sven Minion 6', c).id, 'SVEN_GENERATOR_6');
  // в названии не больше слов, чем в запросе (латиницей — на одно больше): «торн» — не Torn Cloth, «кат» — не Kat Flower
  assert.equal(confident([{ id: 'TORN_CLOTH', why: 'поиск' }], 'торн', c), null);
  assert.equal(confident([{ id: 'KAT_FLOWER', why: 'поиск' }], 'кат', c), null);
  assert.equal(confident([{ id: 'END_BARN_SKIN', why: 'поиск' }], 'The End', c), null);
  assert.equal(confident([{ id: 'JUJU_SHORTBOW', why: 'поиск' }], 'Juju', c).id, 'JUJU_SHORTBOW');
});

test('confident и mechanicCard: ⚚-сет — не второй ответ, слова запроса — целые слова, «Fairy Soul» — механика, а не точка карты', () => {
  const c = { items: {}, sources: {}, edges: [], nodes: {
    'set:SHADOW_ASSASSIN': { id: 'set:SHADOW_ASSASSIN', kind: 'armor_set', title: 'Shadow Assassin' },
    'set:STARRED_SHADOW_ASSASSIN': { id: 'set:STARRED_SHADOW_ASSASSIN', kind: 'armor_set', title: '⚚ Shadow Assassin' },
    'mob:WIKI_WITHER_GUARD_BLADESOUL': { id: 'mob:WIKI_WITHER_GUARD_BLADESOUL', kind: 'mob', title: 'Bladesoul' },
    'feature:fairy_souls': { id: 'feature:fairy_souls', kind: 'feature', title: 'Fairy Souls' },
    'poi:HUB:190': { id: 'poi:HUB:190', kind: 'poi', title: 'Fairy Soul' },
    'mob:THORN_BOSS': { id: 'mob:THORN_BOSS', kind: 'mob', title: 'Thorn' },
    'enchant:thorns': { id: 'enchant:thorns', kind: 'enchant', title: 'Thorns' },
  } };
  const sure = q => confident(resolve(c, q), q, c)?.id ?? null;
  assert.equal(sure('Shadow Assassin Armor'), 'set:SHADOW_ASSASSIN');
  // «Wither Blade» — не Bladesoul: «blade» — часть другого слова
  assert.equal(sure('Wither Blade'), null);
  assert.equal(sure('Fairy Soul'), 'feature:fairy_souls');
  assert.equal(sure('Thorn'), 'mob:THORN_BOSS', 'точное название раньше множественного: босс, а не Thorns');
  const card = mechanicCard(c, 'Fairy Soul');
  assert.match(card, /Fairy Souls/);
  assert.doesNotMatch(card, /poi:/);
  // словарь: «Магическая сила» — не класс «Маг»; «Archers», «маги» — классы
  assert.equal(mechanicCard(c, 'Магическая сила'), '');
  for (const q of ['Archers', 'маги', 'Mage class']) assert.match(mechanicCard(c, q), /Классы Dungeons/, q);
});

test('requirementsText: требования Dungeon item у сета — отдельной строкой, как в карточке вещи', () => {
  const part = (id, name) => ({ id, name, requires: [{ node: 'skill:combat:20', text: 'Combat 20' }], dungeon: { conversion: { essence: 'DRAGON', amount: 100 } },
    dungeonRequires: [{ node: 'catacombs:14', text: 'Catacombs 14' }], sources: [], labels: {}, from: {} });
  const c = {
    items: { SUPERIOR_DRAGON_HELMET: part('SUPERIOR_DRAGON_HELMET', 'Superior Dragon Helmet'), SUPERIOR_DRAGON_CHESTPLATE: part('SUPERIOR_DRAGON_CHESTPLATE', 'Superior Dragon Chestplate') },
    sources: {}, edges: [],
    nodes: {
      'set:SUPERIOR_DRAGON': { id: 'set:SUPERIOR_DRAGON', kind: 'armor_set', title: 'Superior Dragon', parts: ['SUPERIOR_DRAGON_HELMET', 'SUPERIOR_DRAGON_CHESTPLATE'] },
      'skill:combat:20': { id: 'skill:combat:20', kind: 'skill_level', title: 'Combat 20' }, 'catacombs:14': { id: 'catacombs:14', kind: 'catacombs_level', title: 'Catacombs 14' },
    },
  };
  const t = requirementsText(c, 'set:SUPERIOR_DRAGON');
  assert.match(t, /Требования частей: Combat 20\n/);
  assert.match(t, /Только как Dungeon item \(после превращения у Malik\): Catacombs 14/);
  // у частей только требования Dungeon item — сами по себе «нет»
  const only = { ...c, items: Object.fromEntries(Object.entries(c.items).map(([k, v]) => [k, { ...v, requires: [] }])) };
  assert.match(requirementsText(only, 'set:SUPERIOR_DRAGON'), /Требования частей: нет\n/);
});
