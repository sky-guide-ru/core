// Stranded: что добывается на своём острове (проверка review-gal3 core#334, 25.12.2026). Игрок Stranded живёт на Private Island
// и в Garden (вики Stranded); базовые вещи коллекций он добывает сам (вики Stranded/Collections), мобы обычных островов появляются
// у него при своих условиях (вики Stranded/Mobs), Winter Sea Creatures ловятся только в часовой Season of Jerry (вики Stranded, History 0.25),
// боссы Slayer — через Maddox из Island NPCs (вики Stranded/NPCs). Факты — справочник: feature-facts.json → modeAccess.island.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { obtainHint } from '../src/lib/npc-shop.js';
import { sourcesFor, sourceOpen, spawnOf, ownWay } from '../src/catalog/modes.js';
import { buildObtainGuide, dropLabel } from '../src/analysis/obtain.js';
import { setCatalog as setLinkCatalog } from '../src/plan/catalog-link.js';
import { createTranslator } from '../i18n/runtime.js';
import { messageOf, pairOf } from '../i18n/msg.js';

const slots = (id, n) => ({ A1: `${id}:${n}`, A2: '', A3: '', B1: '', B2: '', B3: '', C1: '', C2: '', C3: '' });
// мини-база NEU: Block of Coal из 9 Coal и обратно 9 Coal из блока; остальное — без рецептов
const ITEMS = new Map(Object.entries({
  COBBLESTONE: { name: 'Cobblestone', recipes: [] },
  COAL: { name: 'Coal', recipes: [{ type: 'crafting', ...slots('COAL_BLOCK', 1), count: 9 }] },
  COAL_BLOCK: { name: 'Block of Coal', recipes: [{ type: 'crafting', ...slots('COAL', 9) }] },
  ENCHANTED_COAL: { name: 'Enchanted Coal', recipes: [] },
  FLINT: { name: 'Flint', recipes: [] }, EGG: { name: 'Egg', recipes: [] }, 'INK_SACK-3': { name: 'Cocoa Beans', recipes: [] },
  ROTTEN_FLESH: { name: 'Rotten Flesh', recipes: [] }, WEAK_WOLF_CATALYST: { name: 'Weak Wolf Catalyst', recipes: [] },
  ICE_HUNK: { name: 'Hunk of Ice', recipes: [] }, REVENANT_FLESH: { name: 'Revenant Flesh', recipes: [] },
  LEAVES: { name: 'Oak Leaves', recipes: [] }, RIFT_THING: { name: 'Rift Thing', recipes: [] }, WOLF_TOOTH: { name: 'Wolf Tooth', recipes: [] },
  ENDER_THING: { name: 'Ender Thing', recipes: [] }, END_FRAG: { name: 'End Fragment', recipes: [] }, ZOO_TREAT: { name: 'Zoo Treat', recipes: [] }, ZOO_KEEPER_NPC: { name: 'Zoo Keeper (NPC)', recipes: [] },
  ...Object.fromEntries([0, 1, 2, 3, 4].map(r => [`HOUND;${r}`, { name: 'Hound', recipes: [] }])),
  KAT_NPC: { name: 'Kat (NPC)', recipes: [] },
}).map(([id, v]) => [id, { id, ...v }]));

const src = (id, s) => [id, { id, from: 'neu', count: 1, ...s }];
const kat = (id, output, input, coins, extra = []) => src(id, { kind: 'kat', output, inputs: [{ id: input, count: 1 }, ...extra], coins, duration: 3600, req: 'Requires Taming 1' });
const SOURCES = Object.fromEntries([
  src('cb', { kind: 'craft', output: 'COAL_BLOCK', inputs: [{ id: 'COAL', count: 9 }] }),
  src('cu', { kind: 'craft', output: 'COAL', inputs: [{ id: 'COAL_BLOCK', count: 1 }], count: 9 }),
  src('ec', { kind: 'craft', output: 'ENCHANTED_COAL', inputs: [{ id: 'COAL', count: 160 }] }),
  src('cf', { kind: 'found', output: 'COBBLESTONE', where: 'mining_1' }),
  // Rotten Flesh — Combat: с Zombie Hub (на Stranded закрыт) и с Zombie своего острова (вики Stranded/Mobs, modes island)
  src('rf1', { kind: 'drop', output: 'ROTTEN_FLESH', by: 'ZOMBIE_MONSTER', chance: 1, chanceText: '100%' }),
  src('rf2', { kind: 'drop', output: 'ROTTEN_FLESH', by: 'WIKI_ZOMBIE_STRANDED', chance: 1, chanceText: '100%', modes: ['island'] }),
  src('wc', { kind: 'drop', output: 'WEAK_WOLF_CATALYST', by: 'SOUL_OF_THE_ALPHA_MONSTER', chance: 0.005, chanceText: '0.5%' }),
  src('ih', { kind: 'drop', output: 'ICE_HUNK', by: 'FROSTY_SC', chance: 1, chanceText: '100%' }),
  src('rv', { kind: 'drop', output: 'REVENANT_FLESH', by: 'REVENANT_HORROR_1_BOSS', chance: 1, chanceText: '100%' }),
  src('lv', { kind: 'found', output: 'LEAVES', where: 'foraging_1' }),
  src('rt', { kind: 'found', output: 'RIFT_THING', where: 'rift' }),
  src('wt', { kind: 'drop', output: 'WOLF_TOOTH', by: 'OLD_WOLF_MONSTER', chance: 0.1, chanceText: '10%' }),
  // два открытых моба: родной Stranded (Enderman (Stranded), 0,1%) раньше обычного (Seer, 2,5%), среди обычных — по шансу
  src('et1', { kind: 'drop', output: 'ENDER_THING', by: 'SEER_MONSTER', chance: 0.025, chanceText: '2.5%' }),
  src('et2', { kind: 'drop', output: 'ENDER_THING', by: 'OBSIDIAN_DEFENDER_MONSTER', chance: 0.05, chanceText: '5%' }),
  src('et3', { kind: 'drop', output: 'ENDER_THING', by: 'WIKI_ENDERMAN_STRANDED', chance: 0.001, chanceText: '0.1%', modes: ['island'] }),
  src('ef1', { kind: 'drop', output: 'END_FRAG', by: 'SEER_MONSTER', chance: 0.025, chanceText: '2.5%' }),
  src('ef2', { kind: 'drop', output: 'END_FRAG', by: 'OBSIDIAN_DEFENDER_MONSTER', chance: 0.05, chanceText: '5%' }),
  src('zt', { kind: 'npc_shop', output: 'ZOO_TREAT', by: 'ZOO_KEEPER_NPC', inputs: [{ id: 'SKYBLOCK_COIN', count: 100 }] }),
  // Hound: Common — с Soul of the Alpha (0,05%), Epic — с волка своего острова (0,001%)
  src('h0', { kind: 'drop', output: 'HOUND;0', by: 'SOUL_OF_THE_ALPHA_MONSTER', chance: 0.0005, chanceText: '0.05%' }),
  src('h3', { kind: 'drop', output: 'HOUND;3', by: 'WIKI_WOLF_STRANDED', chance: 0.00001, chanceText: '0.001%', modes: ['island'] }),
  kat('hk1', 'HOUND;1', 'HOUND;0', 50000), kat('hk2', 'HOUND;2', 'HOUND;1', 100000), kat('hk3', 'HOUND;3', 'HOUND;2', 250000),
  kat('hk4', 'HOUND;4', 'HOUND;3', 500000, [{ id: 'WEAK_WOLF_CATALYST', count: 8 }]),
]);
// мобы справочника: у каждого с островом есть и panorama (так в живом справочнике)
const CAT = {
  sources: SOURCES,
  items: Object.fromEntries([...new Set([...Object.values(SOURCES).map(s => s.output), 'COBBLESTONE', 'FLINT', 'EGG', 'INK_SACK:3'])].map(id => [id, { sources: [] }])),
  nodes: {
    'island:hub': {}, 'island:dynamic': {}, 'island:garden': {}, 'island:mining_1': {}, 'island:foraging_1': {}, 'island:rift': {}, 'island:combat_3': {},
    'collection:COBBLESTONE:1': { title: 'Cobblestone I', category: 'mining' }, 'collection:COAL:1': { title: 'Coal I', category: 'mining' },
    'collection:GRAVEL:1': { title: 'Gravel I', category: 'mining' }, 'collection:RAW_CHICKEN:1': { title: 'Raw Chicken I', category: 'farming' },
    'collection:INK_SACK:3:1': { title: 'Cocoa Beans I', category: 'farming' }, 'collection:ROTTEN_FLESH:1': { title: 'Rotten Flesh I', category: 'combat' },
    'mob:ZOMBIE_MONSTER': { name: 'Zombie', island: 'hub', panorama: 'hub' }, 'mob:WIKI_ZOMBIE_STRANDED': { name: 'Zombie (Stranded)', island: 'dynamic', panorama: 'dynamic' },
    'mob:SOUL_OF_THE_ALPHA_MONSTER': { name: 'Soul of the Alpha', island: 'hub', panorama: 'hub' },
    'mob:FROSTY_SC': { name: 'Frosty', fishingXp: 100, panorama: 'winter' },
    'mob:REVENANT_HORROR_1_BOSS': { name: 'Revenant Horror I', island: 'hub', panorama: 'hub' },
    'mob:OLD_WOLF_MONSTER': { name: 'Old Wolf', island: 'hub', panorama: 'hub' },
    'mob:SEER_MONSTER': { name: 'Seer', island: 'combat_3', panorama: 'combat_3' }, 'mob:OBSIDIAN_DEFENDER_MONSTER': { name: 'Obsidian Defender', island: 'combat_3', panorama: 'combat_3' },
    'mob:WIKI_ENDERMAN_STRANDED': { name: 'Enderman (Stranded)', island: 'dynamic', panorama: 'dynamic' },
    'mob:WIKI_WOLF_STRANDED': { name: 'Wolf (Stranded)', island: 'dynamic', panorama: 'dynamic' },
    'npc:MADDOX_THE_SLAYER_NPC': { island: 'hub', strandedMenu: 'Combat 15' },
    'npc:KAT_NPC': { island: 'hub', strandedMenu: 'Taming 10' },
    'npc:ZOO_KEEPER_NPC': { island: 'hub', event: 'traveling_zoo' },
  },
  edges: [],
};
for (const s of Object.values(SOURCES)) CAT.items[s.output].sources.push(s.id);
const hint = id => obtainHint(ITEMS, id, { gameMode: 'island', cat: CAT });
const guide = (id, gameMode = 'island', now = undefined) => {
  setLinkCatalog(CAT);
  try { return buildObtainGuide(id, { items: ITEMS, constants: {}, buy: () => null, noMarket: gameMode !== 'normal', member: { pets: [], gameMode }, now }); } finally { setLinkCatalog(null); }
};

test('Stranded: вещи коллекций — на своём острове, а не «не добыть» и не «скрафтить: Block of Coal»', () => {
  assert.deepEqual(hint('COBBLESTONE'), { kind: 'island', text: 'добывается на своём острове (коллекция Cobblestone)' });
  // Coal из Block of Coal — не способ: блок делается из этого же Coal (review-gal3 В2)
  assert.deepEqual(hint('COAL'), { kind: 'island', text: 'добывается на своём острове (коллекция Coal)' });
  assert.equal(obtainHint(ITEMS, 'COAL').text, 'добыть самому', 'и без режима: «разобрать блок» — не способ');
  assert.deepEqual(hint('FLINT'), { kind: 'island', text: 'на своём острове: падает вместо Gravel, когда TNT взрывает камень' });
  assert.deepEqual(hint('EGG'), { kind: 'island', text: 'на своём острове: несут курицы от Chicken Minion' });
  // id NEU через «-», справочник — через «:» (INK_SACK-3 = INK_SACK:3, Cocoa Beans)
  assert.deepEqual(hint('INK_SACK-3'), { kind: 'island', text: 'добывается на своём острове (коллекция Cocoa Beans)' });
  assert.ok(sourcesFor('INK_SACK-3', CAT, 'island').sources.some(s => s.own?.coll === 'INK_SACK:3'));
  assert.deepEqual(ownWay('COBBLESTONE', 'island', CAT), { coll: 'COBBLESTONE', how: null, skill: 'mining' });
  assert.equal(ownWay('COBBLESTONE', 'ironman', CAT), null, 'у других режимов своих способов нет');
  assert.equal(sourcesFor('COBBLESTONE', CAT, 'ironman').sources.filter(s => s.own).length, 0);
});

test('Stranded: вещь Combat — с моба своего острова, где и когда он появляется, и с боссов Slayer', () => {
  assert.equal(hint('ROTTEN_FLESH').text, 'выпадает с Zombie (100%)', 'родной моб Stranded, а не коллекция и не Zombie Hub');
  assert.equal(hint('WEAK_WOLF_CATALYST').text, 'выпадает с Soul of the Alpha (Birch Forest Biome; 0,5%)');
  assert.equal(hint('ICE_HUNK').text, 'выпадает с Frosty (только в Season of Jerry — 1 час, 24 Late Winter; 100%)');
  assert.equal(spawnOf('FROSTY_SC', 'island', CAT), 'только в Season of Jerry — 1 час, 24 Late Winter');
  assert.equal(spawnOf('FROSTY_SC', 'ironman', CAT), null);
  assert.equal(hint('REVENANT_FLESH').text, 'выпадает с Revenant Horror I (100%)', 'босс Slayer: Maddox — через Island NPCs');
  // сначала родной моб режима, потом обычные — по шансу (review-gal3 С5)
  assert.equal(hint('ENDER_THING').text, 'выпадает с Enderman (0,1%), есть ещё 2 способа');
  assert.equal(hint('END_FRAG').text, 'выпадает с Obsidian Defender (End Biome; 5%), есть ещё 1 способ', 'из двух обычных — с большим шансом');
  const got = sourcesFor('ENDER_THING', CAT, 'island');
  assert.equal(got.sources.length, 3, 'Seer и Obsidian Defender живут на Stranded в End Biome');
});

test('Stranded: «не добыть» — только наверняка; листва чужого острова — «не проверено», Rift — закрыт', () => {
  assert.deepEqual(hint('LEAVES'), { kind: 'other', unsure: true, text: 'известные места — там, куда режим Stranded не пускает; на своём острове — не проверено' });
  assert.equal(sourcesFor('LEAVES', CAT, 'island').unsure, 1);
  assert.deepEqual(hint('RIFT_THING'), { kind: 'other', closed: true, text: 'в режиме Stranded не добыть: все способы — там, куда режим не пускает' });
  assert.equal(sourcesFor('RIFT_THING', CAT, 'island').unsure, 0);
  // в дереве ингредиентов: «не проверено» — не «не добыть»
  const t = guide('ENCHANTED_COAL').methods.find(m => m.kind === 'craft').steps.find(s => s.tree).tree[0];
  assert.equal(t.id, 'COAL');
  assert.equal(t.via, 'island');
  assert.equal(t.viaRu, 'добывается на своём острове (коллекция Coal)', 'а не «скрафтить из Block of Coal»');
});

test('Stranded: «Выбить с …» — свой остров и условие появления, без телепорта; закрытый моб — с пометкой', () => {
  const wc = guide('WEAK_WOLF_CATALYST').methods.find(m => m.kind === 'drop');
  assert.ok(wc.steps.some(s => s.text === 'Где: свой остров (Birch Forest Biome).'), JSON.stringify(wc.steps));
  assert.ok(!wc.steps.some(s => /warp/.test(s.text)));
  assert.equal(wc.closed, undefined);
  const wt = guide('WOLF_TOOTH').methods.find(m => m.kind === 'drop');
  assert.equal(wt.closed, true);
  assert.ok(wt.steps.some(s => s.warn && /^Где: Hub — в режиме Stranded туда не попасть\.$/.test(s.text)), JSON.stringify(wt.steps));
  // у обычного профиля — как раньше: остров и телепорт
  const iron = guide('WEAK_WOLF_CATALYST', 'ironman').methods.find(m => m.kind === 'drop');
  assert.ok(iron.steps.some(s => s.text === 'Где: Hub (телепорт /warp hub).'));
  // Slayer на Stranded: Maddox — через Island NPCs (вики Stranded/NPCs: Combat 15), бить — на своём острове
  const rv = guide('REVENANT_FLESH').methods.find(m => m.kind === 'drop');
  assert.match(rv.steps[0].text, /квест берут у Maddox the Slayer \(SkyBlock Menu → Island NPCs, условие: Combat 15\).*Где бить: свой остров\.$/);
  assert.match(guide('REVENANT_FLESH', 'ironman').methods.find(m => m.kind === 'drop').steps[0].text, /Maddox Batphone/);
});

test('Kat на Stranded без цен: старт с самой вероятной редкости — Common с Soul of the Alpha, а не Epic 0,001%', () => {
  const m = guide('HOUND;4').methods.find(x => x.kind === 'kat');
  assert.match(m.steps[0].text, /^Нужен питомец Hound редкости Epic\. Начни с Common: выпадает с Soul of the Alpha \(Birch Forest Biome; 0,05%\)\./);
  assert.match(m.steps[0].text, /Дальше Kat по одной редкости/);
});

test('Kat на Stranded: Epic под сомнением (с 0.28 падает только Common) не перебивает Common с Soul of the Alpha', () => {
  // pet-facts commonOnly: Epic со страницы Wolf (Stranded) — таблица до 0.28; редкость без открытого способа уступает той,
  // которую добыть точно можно
  SOURCES.h3.unsure = 'pet028';
  try {
    const m = guide('HOUND;4').methods.find(x => x.kind === 'kat');
    assert.match(m.steps[0].text, /Начни с Common: выпадает с Soul of the Alpha \(Birch Forest Biome; 0,05%\)\./);
    assert.doesNotMatch(m.steps[0].text, /не проверено/);
  } finally { delete SOURCES.h3.unsure; }
});

test('Kat на Stranded: редкость с дропом без известного шанса не перебивает Common с известным шансом', () => {
  // likeliest: шанса нет — нечем сравнить «в 10 раз вероятнее», поэтому берётся редкость ниже, у которой шанс известен
  const { chance, chanceText } = SOURCES.h3;
  delete SOURCES.h3.chance; delete SOURCES.h3.chanceText;
  try {
    const m = guide('HOUND;4').methods.find(x => x.kind === 'kat');
    assert.match(m.steps[0].text, /Начни с Common: выпадает с Soul of the Alpha \(Birch Forest Biome; 0,05%\)\./);
  } finally { Object.assign(SOURCES.h3, { chance, chanceText }); }
});

test('NPC ивента из справочника: «только во время Traveling Zoo» и когда ближайший — в шаге способа NPC', () => {
  // Zoo — 1–3 числа Early Summer и Early Winter: 26.12.2026 20:55–21:55 UTC
  const npc = at => guide('ZOO_TREAT', 'ironman', at).methods.find(m => m.kind === 'npc');
  const away = npc(Date.UTC(2026, 11, 25, 18));
  assert.ok(away, 'способ NPC есть');
  assert.equal(away.title, 'Купить у NPC Zoo Keeper (только в Traveling Zoo)');
  assert.equal(away.steps[0].text, 'Стоит не всегда — только во время Traveling Zoo. Следующий раз — примерно через 27 ч.');
  assert.equal(away.place.event.active, false);
  const open = npc(Date.UTC(2026, 11, 26, 21));
  assert.equal(open.steps[0].text, 'Стоит не всегда — только во время Traveling Zoo. Сейчас продаёт, осталось примерно 1 ч.');
  assert.equal(open.place.event.active, true);
});

test('dropLabel — одной строкой перевода: на /en/ не остаётся «шанс»', () => {
  const t = createTranslator({ '{0} · шанс {1}': '{0} · chance {1}', 'шанс {0}': 'chance {0}' }, { messageOf, pairOf });
  assert.equal(t.tr(dropLabel({ min: 2, max: 2 }, '5%')), '×2 · chance 5%');
  assert.equal(t.tr(dropLabel(null, '5%')), 'chance 5%');
});

test('Stranded: существ Hotspot не поймать, обычных существ лавы Crimson Isle — можно (review-gal2 Н3)', () => {
  // Hotspots — только на Public Islands из списка вики Hotspots, своего острова там нет; лава — через Odger (вики Stranded, Lava Fishing)
  const cat = { nodes: {
    'island:crimson_isle': {},
    'mob:FIERY_SCUTTLER_SC': { name: 'Fiery Scuttler', fishingXp: 300, panorama: 'crimson_isle', fishing: { areas: ['LAVA_HOTSPOT'] } },
    'mob:MAGMA_SLUG_SC': { name: 'Magma Slug', fishingXp: 300, panorama: 'crimson_isle', fishing: { areas: ['LAVA_CRIMSON_ISLE'] } },
  } };
  assert.equal(sourceOpen({ kind: 'drop', by: 'FIERY_SCUTTLER_SC' }, cat, 'island'), false, 'Lava Hotspot на Stranded не бывает');
  assert.equal(sourceOpen({ kind: 'drop', by: 'MAGMA_SLUG_SC' }, cat, 'island'), true);
  assert.equal(sourceOpen({ kind: 'drop', by: 'FIERY_SCUTTLER_SC' }, cat, 'ironman'), true, 'в других режимах Hotspot есть');
});
