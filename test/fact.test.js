import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, factCard, why, nameOf, aliasIds, confident, mechanicCard } from '../src/catalog/fact.js';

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
