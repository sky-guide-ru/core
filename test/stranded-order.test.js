// «Где взять» на Stranded: порядок способов и честность «не добыть» (проверка review-gal4 core#334, 25.12.2026).
// Игрок Stranded живёт на своём острове (вики Stranded): своё — коллекция острова и житель — раньше крафта, мобы, которые живут
// на Stranded, — раньше чужих, а способ под сомнением (добыча на чужом острове, питомец со страницы Stranded до 0.28) — «не проверено»,
// а не «не добыть». Факты — справочник: feature-facts.json → modeAccess (collections, mobs, zones), pet-facts.json commonOnly,
// stage-facts.json (island).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { obtainHint } from '../src/lib/npc-shop.js';
import { sourcesFor, sourceOpen, doubtful, nativeRank } from '../src/catalog/modes.js';
import { buildObtainGuide, selfRecipe } from '../src/analysis/obtain.js';
import { setCatalog as setLinkCatalog } from '../src/plan/catalog-link.js';
import { tamingCapPlan } from '../src/analysis/pet-score.js';
import { petRules } from '../src/advisor/lib/rules/economy.js';
import { makeCtx } from '../src/advisor/lib/util.js';

const grid = (a1, a2 = '') => ({ type: 'crafting', A1: a1, A2: a2, A3: '', B1: '', B2: '', B3: '', C1: '', C2: '', C3: '' });
const it = (id, name, recipes = []) => [id, { id, name, recipes }];
// мини-база NEU: White Wool красится из себя же (Bone Meal + White Wool), Desert Island, Leather и Claw крафтятся, Sheep роняет шерсть
const ITEMS = new Map([
  it('WOOL', 'White Wool', [grid('WOOL:1', 'INK_SACK-15:1')]), it('INK_SACK-15', 'Bone Meal'), it('CARPET', 'White Carpet', [grid('WOOL:2')]),
  it('SHEEP_MONSTER', 'Sheep', [{ type: 'drops', name: '§fSheep', drops: [{ id: 'WOOL:1', chance: '100%' }] }]),
  it('DESERT_ISLAND', 'Desert Island', [grid('SAND:64', 'CACTUS:64')]), it('SAND', 'Sand'), it('CACTUS', 'Cactus'), it('EMERALD', 'Emerald'),
  it('LEATHER', 'Leather', [grid('RABBIT_HIDE:4')]), it('RABBIT_HIDE', 'Rabbit Hide'),
  it('CLAW', 'Claw', [grid('BONE:8')]), it('BONE', 'Bone'),
  it('JEWEL', 'Jewel'), it('GEM', 'Gem'),
  ...[0, 1].flatMap(r => [it(`LEAF_PET;${r}`, 'Leaf'), it(`RIFT_PET;${r}`, 'Rift')]),
  ...[0, 3, 4, 5].map(r => it(`TAR;${r}`, 'Tar')),
  it('MEG;3', 'Meg'), it('MEG;4', 'Meg'),
  it('KAT_NPC', 'Kat (NPC)'),
]);

const src = (id, s) => [id, { id, from: 'neu', count: 1, ...s }];
const kat = (id, output, input, coins) => src(id, { kind: 'kat', output, inputs: [{ id: input, count: 1 }], coins, duration: 3600, req: 'Requires Taming 1' });
const MEG_HOW = 'Common падает с Great White Shark (Fishing 24, Fishing Festival; 2,5%), до Epic — у Kat за 16 Nurse Shark Tooth, 16 Blue Shark Tooth, 16 Tiger Shark Tooth и 400 000 монет';
const SOURCES = Object.fromEntries([
  // Jewel: с моба Hub (на Stranded закрыт) 50% и с Seer (живёт на Stranded в End Biome) 1%
  src('j1', { kind: 'drop', output: 'JEWEL', by: 'OLD_WOLF_MONSTER', chance: 0.5, chanceText: '50%' }),
  src('j2', { kind: 'drop', output: 'JEWEL', by: 'SEER_MONSTER', chance: 0.01, chanceText: '1%' }),
  // Gem: с моба вики без места (открыт: справочник не знает, где он) 5% и с Seer из списка мобов Stranded 1%
  src('g1', { kind: 'drop', output: 'GEM', by: 'WIKI_NOWHERE', chance: 0.05, chanceText: '5%' }),
  src('g2', { kind: 'drop', output: 'GEM', by: 'SEER_MONSTER', chance: 0.01, chanceText: '1%' }),
  src('w1', { kind: 'drop', output: 'WOOL', by: 'WIKI_SHEEP_STRANDED', chance: 1, chanceText: '100%', modes: ['island'] }),
  // White Wool: покраска (Bone Meal + White Wool) — рецепт из самой себя; White Carpet — из шерсти
  src('wd', { kind: 'craft', output: 'WOOL', inputs: [{ id: 'WOOL', count: 1 }, { id: 'INK_SACK-15', count: 1 }] }),
  src('cp', { kind: 'craft', output: 'CARPET', inputs: [{ id: 'WOOL', count: 2 }] }),
  // жители своего острова: Desert Island за 25 Emerald (1-й уровень), Claw — у жителя 2-го уровня; Claw падает и с Seer
  src('t1', { kind: 'trade', output: 'DESERT_ISLAND', inputs: [{ id: 'EMERALD', count: 25 }], modes: ['island'], level: 1 }),
  src('t2', { kind: 'trade', output: 'CLAW', inputs: [{ id: 'EMERALD', count: 30 }], modes: ['island'], level: 2 }),
  src('c1', { kind: 'drop', output: 'CLAW', by: 'SEER_MONSTER', chance: 0.02, chanceText: '2%' }),
  // питомцы: Common — в листве чужого острова (на своём не проверено) или только в Rift (закрыт наверняка); Uncommon — у Kat
  src('lp', { kind: 'found', output: 'LEAF_PET;0', where: 'foraging_1' }), kat('lk', 'LEAF_PET;1', 'LEAF_PET;0', 1000),
  src('rp', { kind: 'found', output: 'RIFT_PET;0', where: 'rift' }), kat('rk', 'RIFT_PET;1', 'RIFT_PET;0', 1000),
  // Tar: Epic — со страницы моба Stranded (её таблица — до 0.28), а с 0.28 питомец падает только Common (pet-facts commonOnly)
  src('t3', { kind: 'drop', output: 'TAR;3', by: 'WIKI_SPIDER_STRANDED', chance: 0.0001, chanceText: '0.01%', modes: ['island'], unsure: 'pet028' }),
  kat('tk4', 'TAR;4', 'TAR;3', 500000), kat('tk5', 'TAR;5', 'TAR;4', 1000000),
  // Meg: способ из фактов, сверенный и для Stranded (stage-facts island), и такой же без пометки
  ['f3', { id: 'f3', kind: 'obtainment', from: 'facts', output: 'MEG;3', count: 1, text: MEG_HOW, island: true }],
  ['f4', { id: 'f4', kind: 'obtainment', from: 'facts', output: 'MEG;4', count: 1, text: MEG_HOW }],
  kat('mk4', 'MEG;4', 'MEG;3', 1000000),
]);
const CAT = {
  sources: SOURCES,
  items: Object.fromEntries([...new Set([...Object.values(SOURCES).map(s => s.output), 'LEATHER', 'SAND', 'TAR;0'])].map(id => [id, { sources: [] }])),
  nodes: {
    'island:hub': {}, 'island:dynamic': {}, 'island:garden': {}, 'island:foraging_1': {}, 'island:rift': {}, 'island:combat_3': {},
    'mob:OLD_WOLF_MONSTER': { name: 'Old Wolf', island: 'hub', panorama: 'hub' },
    'mob:SEER_MONSTER': { name: 'Seer', island: 'combat_3', panorama: 'combat_3' },
    'mob:WIKI_NOWHERE': { name: 'Nowhere Mob' },
    'mob:WIKI_SHEEP_STRANDED': { name: 'Sheep (Stranded)', island: 'dynamic', panorama: 'dynamic' },
    'mob:WIKI_SPIDER_STRANDED': { name: 'Spider (Stranded)', island: 'dynamic', panorama: 'dynamic' },
    'mob:WIKI_CAVER': { name: 'Glacite Caver', zones: ['Glacite Mineshaft'] },
    'collection:LEATHER:1': { title: 'Leather I', category: 'farming' }, 'collection:SAND:1': { title: 'Sand I', category: 'mining' },
    'npc:KAT_NPC': { island: 'hub', strandedMenu: 'Taming 10' },
  },
  edges: [],
};
for (const s of Object.values(SOURCES)) CAT.items[s.output].sources.push(s.id);
const hint = (id, cat = CAT) => obtainHint(ITEMS, id, { gameMode: 'island', cat });
const guide = (id, gameMode = 'island') => {
  setLinkCatalog(CAT);
  try { return buildObtainGuide(id, { items: ITEMS, constants: {}, buy: () => null, noMarket: gameMode !== 'normal', member: { pets: [], gameMode } }); } finally { setLinkCatalog(null); }
};

test('Stranded: своё раньше крафта — коллекция острова и обмен у жителя (review-gal4 С11)', () => {
  // Leather — коллекция Farming своего острова (вики Stranded/Collections), хотя крафтится из Rabbit Hide
  assert.deepEqual(hint('LEATHER'), { kind: 'island', text: 'добывается на своём острове (коллекция Leather)' });
  // Sand — с Desert Island, который до Cactus V даёт житель (feature-facts collections.how)
  assert.deepEqual(hint('SAND'), { kind: 'island', text: 'на своём острове: Desert Island (до Cactus V — у жителя за 25 Emerald)' });
  // житель раньше крафта (Desert Island) и раньше дропа (Claw); уровень жителя — в подсказке
  assert.deepEqual(hint('DESERT_ISLAND'), { kind: 'shop', text: 'обменять у жителя (Villager) своего острова: Emerald ×25' });
  assert.deepEqual(hint('CLAW'), { kind: 'shop', text: 'обменять у жителя (Villager) своего острова: Emerald ×30 (нужен житель 2-го уровня)' });
  // у других режимов житель Stranded не способ: крафт
  assert.equal(obtainHint(ITEMS, 'DESERT_ISLAND', { gameMode: 'ironman', cat: CAT }).kind, 'craft');
});

test('White Wool: покраска из себя же — не способ, шерсть падает с Sheep', () => {
  const dye = { inputs: [{ id: 'WOOL', count: 1 }, { id: 'INK_SACK-15', count: 1 }] };
  assert.equal(selfRecipe('WOOL', dye), true);
  assert.equal(selfRecipe('DESERT_ISLAND', { inputs: [{ id: 'SAND', count: 64 }] }), false);
  assert.deepEqual(obtainHint(ITEMS, 'WOOL'), { kind: 'drop', text: 'выпадает с Sheep (100%)' });
  assert.deepEqual(hint('WOOL'), { kind: 'drop', text: 'выпадает с Sheep (100%)' });
  // и в дереве ингредиентов без рынка: шерсть — с овцы, а не «скрафтить из White Wool»
  const t = guide('CARPET').methods.find(m => m.kind === 'craft').steps.find(s => s.tree).tree[0];
  assert.equal(t.id, 'WOOL');
  assert.equal(t.viaRu, 'выпадает с Sheep (100%)');
  assert.ok(!t.children?.length, JSON.stringify(t));
});

test('Stranded: моб из списка мобов Stranded раньше моба вики без места, открытый «Выбить» раньше закрытого (review-gal4 С10, Н15 M16)', () => {
  assert.equal(nativeRank({ by: 'WIKI_SHEEP_STRANDED', modes: ['island'] }, 'island'), 0);
  assert.equal(nativeRank({ by: 'SEER_MONSTER' }, 'island'), 1);
  assert.equal(nativeRank({ by: 'WIKI_NOWHERE' }, 'island'), 2);
  assert.equal(hint('GEM').text, 'выпадает с Seer (End Biome; 1%) и ещё 1', 'Seer живёт на Stranded, где моб вики — неизвестно');
  // «Выбить»: открытый Seer (1%) первым, закрытый Old Wolf (50%) — после, с пометкой; у Ironman — по шансу
  const drops = guide('JEWEL').methods.filter(m => m.kind === 'drop');
  assert.deepEqual(drops.map(m => [m.mob, !!m.closed]), [['SEER_MONSTER', false], ['OLD_WOLF_MONSTER', true]]);
  assert.deepEqual(guide('JEWEL', 'ironman').methods.filter(m => m.kind === 'drop').map(m => m.mob), ['OLD_WOLF_MONSTER', 'SEER_MONSTER']);
  // Glacite Mineshaft — место моба без острова: на Stranded туда не попасть (feature-facts modeAccess.zones)
  assert.equal(sourceOpen({ kind: 'drop', by: 'WIKI_CAVER' }, CAT, 'island'), false);
  assert.equal(sourceOpen({ kind: 'drop', by: 'WIKI_CAVER' }, CAT, 'ironman'), true);
});

test('питомец 0.28: Epic со страницы Stranded — «не проверено», и у Common, и выше по Kat не «не добыть» (review-gal4 С9)', () => {
  const t3 = SOURCES.t3;
  assert.deepEqual(sourcesFor('TAR;3', CAT, 'island'), { mode: 'island', market: false, sources: [], closed: 1, unsure: 1, obtainable: false });
  assert.deepEqual(hint('TAR;3'), { kind: 'drop', unsure: true, text: 'по вики Stranded падает с Spider своего острова, но с 0.28 этот питомец падает только Common — не проверено' });
  // Common: способов нет, но с тех же мобов он, вероятно, и падает — сомнение, а не «не добыть»
  assert.deepEqual(doubtful('TAR;0', CAT, 'island'), [t3]);
  assert.deepEqual(hint('TAR;0'), { kind: 'drop', unsure: true, text: 'вероятно, с Spider своего острова (по вики Stranded с него падал Epic, а с 0.28 этот питомец падает только Common) — не проверено' });
  assert.equal(sourcesFor('TAR;0', CAT, 'island').unsure, 1);
  assert.equal(sourcesFor('TAR;0', CAT, 'ironman').unsure, 0, 'способ только Stranded');
  // Legendary и Mythic — у Kat от Epic под сомнением: тоже под сомнением
  assert.equal(sourcesFor('TAR;4', CAT, 'island').unsure, 1);
  assert.equal(sourcesFor('TAR;5', CAT, 'island').unsure, 1);
  assert.notEqual(hint('TAR;5').closed, true);
});

test('Kat на Stranded: «этого питомца не добыть» — только наверняка (Н15 M19)', () => {
  const step = id => guide(id).methods.find(m => m.kind === 'kat').steps[0];
  // Common в листве чужого острова: на своём не проверено
  assert.doesNotMatch(step('LEAF_PET;1').text, /не добыть/);
  // Common только в Rift: наверняка
  const rift = step('RIFT_PET;1');
  assert.match(rift.text, /В режиме Stranded этого питомца не добыть: все способы — там, куда режим не пускает\./);
  assert.equal(rift.warn, true);
});

test('способ из фактов, сверенный для Stranded: Megalodon — Fishing Festival и Kat', () => {
  assert.deepEqual(hint('MEG;3'), { kind: 'other', fact: true, text: MEG_HOW });
  assert.notEqual(hint('MEG;4').fact, true, 'факт без пометки island для Stranded не сверен');
  // старт Kat на Stranded: Epic — по этому способу, а не тупик «Нужен питомец … Epic»
  const k = guide('MEG;4').methods.find(m => m.kind === 'kat').steps[0].text;
  assert.ok(k.includes(`Где взять: ${MEG_HOW}.`), k);
});

test('план и советы на Stranded: способ под сомнением — не «не добыть» (Н15 M21–M23)', async () => {
  const { setCatalog } = await import('../src/plan/index.js');
  const { itemPath } = await import('../src/plan/feasible.js');
  // Boost: только в листве чужого острова (не проверено); Forged: только Forge (закрыт наверняка)
  const tiny = {
    items: { BOOST: { sources: ['b'] }, FORGED: { sources: ['f'] } },
    sources: { b: { kind: 'found', where: 'foraging_1' }, f: { kind: 'forge', inputs: [] } },
    nodes: { 'island:foraging_1': {} }, edges: [],
  };
  setCatalog(tiny);
  try {
    const o = { market: false, style: 'farm', price: () => 0, liquid: 1e6 };
    const boost = itemPath({ m: { gameMode: 'island' } }, 'BOOST', o);
    assert.equal(boost.kind, 'mode');
    assert.match(boost.reason, /^в режиме Stranded способ не проверен/);
    assert.match(itemPath({ m: { gameMode: 'island' } }, 'FORGED', o).reason, /^в режиме Stranded этого не добыть/);
  } finally { setCatalog(null); }

  // кап Taming: питомец, которого на своём острове, может быть, и найти, — не «не сдать»
  const pets = { items: { 'SLUG;3': { sources: ['s'] }, 'BAL;3': { sources: ['r'] } }, sources: { s: { kind: 'found', where: 'foraging_1' }, r: { kind: 'found', where: 'rift' } }, nodes: { 'island:foraging_1': {}, 'island:rift': {} } };
  const cap = tamingCapPlan({ tamingCap: 50, gameMode: 'island', cat: pets });
  assert.deepEqual(cap.candidates.filter(c => c.closed).map(c => c.type), ['BAL']);

  // предмет питомцу: Growth Boost только с чужого острова — совет остаётся; только из Forge — нет
  const run = how => {
    const cat = { items: { PET_ITEM_COMBAT_SKILL_BOOST_COMMON: { sources: ['x'] } }, sources: { x: how }, nodes: { 'island:foraging_1': {} } };
    const m = { gameMode: 'island', pets: [{ type: 'ENDERMAN', tier: 'EPIC', exp: 1000, active: true }], skills: {}, slayers: {}, dungeons: {} };
    const ctx = makeCtx(m, null, null, { constants: { pets: { pet_types: { ENDERMAN: 'COMBAT' } } }, catalog: cat, obtain: () => null });
    const steps = [];
    petRules(ctx, s => steps.push(s));
    return steps.find(s => s.id === 'pets-held-item');
  };
  assert.deepEqual(run({ kind: 'found', where: 'foraging_1' })?.items, ['PET_ITEM_COMBAT_SKILL_BOOST_COMMON']);
  assert.equal(run({ kind: 'forge', inputs: [] }), undefined);
});
