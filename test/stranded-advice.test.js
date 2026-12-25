// Советы с учётом режима профиля (часть 4 проверки советов, 24.12.2026): «где взять» на Stranded только из открытых
// режиму мест (справочник, feature-facts.json → modeAccess, npc-facts.json strandedMenu), предмет питомцу — конкретный
// и по цене NPC (вики Zog: Growth Boost и All Skills Exp Boost за 1 000 монет), кап Taming, скиллы и рубежи на Stranded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { obtainHint, npcCoinOffer } from '../src/lib/npc-shop.js';
import { sourceOpen, sourcesFor, npcMenu, modeSkillHowto } from '../src/catalog/modes.js';
import { tamingCapPlan } from '../src/analysis/pet-score.js';
import { skillTarget, skillRules } from '../src/advisor/lib/rules/skills.js';
import { petRules } from '../src/advisor/lib/rules/economy.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { GEAR_LADDERS } from '../src/catalog/gear.js';
import { applyVillagerTrades } from '../src/catalog/build.js';
import FF from '../src/catalog/data/feature-facts.json' with { type: 'json' };

const item = (id, extra = {}) => ({ id, name: id.split('_').map(w => w[0] + w.slice(1).toLowerCase()).join(' '), recipes: [], ...extra });
// мини-база NEU: Combat Merchant (Hub) продаёт талисман, Zog (Hub) — Growth Boost и All Skills Exp Boost, Forge — вещь
const ITEMS = new Map([
  item('COMBAT_MERCHANT_NPC', { name: 'Combat Merchant', recipes: [{ type: 'npc_shop', cost: ['SKYBLOCK_COIN:500'], result: 'SKELETON_TALISMAN' }] }),
  item('ZOG_NPC', { name: 'Zog', recipes: [
    { type: 'npc_shop', cost: ['SKYBLOCK_COIN:1000'], result: 'PET_ITEM_ALL_SKILLS_BOOST_COMMON' },
    { type: 'npc_shop', cost: ['SKYBLOCK_COIN:1000'], result: 'PET_ITEM_COMBAT_SKILL_BOOST_COMMON' },
  ] }),
  item('SKELETON_TALISMAN', { name: 'Skeleton Talisman' }),
  item('EMERALD', { name: 'Emerald' }),
  item('PET_ITEM_ALL_SKILLS_BOOST_COMMON', { name: 'All Skills Exp Boost' }),
  item('PET_ITEM_COMBAT_SKILL_BOOST_COMMON', { name: 'Common Combat Growth Boost' }),
  item('FORGED_THING', { recipes: [{ type: 'forge', inputs: ['MITHRIL_ORE:10'], duration: 60 }] }),
  item('MITHRIL_ORE', { name: 'Mithril' }),
].map(i => [i.id, i]));

// мини-справочник: Hub закрыт Stranded, Zog и George зовутся через Island NPCs, Combat Merchant — нет
const CAT = {
  nodes: {
    'island:hub': {}, 'island:dynamic': {}, 'island:garden': {}, 'island:rift': {}, 'island:dungeon_hub': {},
    'npc:COMBAT_MERCHANT_NPC': { island: 'hub' },
    'npc:ZOG_NPC': { island: 'hub', strandedMenu: 'Taming 15' },
    'npc:GEORGE_NPC': { island: 'hub', strandedMenu: 'Taming 20' },
    'mob:OLD_WOLF_MONSTER': { island: 'hub', title: 'Old Wolf' },
    'mob:WIKI_OLD_WOLF_STRANDED': { title: 'Old Wolf (Stranded)', modes: ['island'] },
    'mob:WIKI_EXALTED_MINOS_CHAMPION': { title: 'Exalted Minos Champion', island: null, zones: ['Griffin Burrows'] },
  },
  items: {
    SKELETON_TALISMAN: { sources: ['shop:skel', 'trade:skel'] },
    WOLF_TALISMAN: { sources: ['drop:wolf', 'drop:wolf2'] },
    PET_ITEM_ALL_SKILLS_BOOST_COMMON: { sources: ['shop:boost'] },
    PET_ITEM_COMBAT_SKILL_BOOST_COMMON: { sources: ['shop:cboost'] },
    FORGED_THING: { sources: ['forge:thing'] },
    MINOS_RELIC: { sources: ['drop:relic'] },
    'RIFT_FERRET;3': { sources: ['found:ferret'] },
    'SPIRIT;3': { sources: ['chest:spirit'] }, 'SPIRIT;4': { sources: ['chest:spirit'] }, 'SPIRIT;5': { sources: ['chest:spirit'] },
    'RIFT_FERRET;4': { sources: ['found:ferret'] }, 'RIFT_FERRET;5': { sources: ['found:ferret'] },
  },
  sources: {
    'shop:skel': { kind: 'npc_shop', by: 'COMBAT_MERCHANT_NPC', coins: 500 },
    'trade:skel': { kind: 'trade', inputs: [{ id: 'EMERALD', count: 10 }], modes: ['island'] },
    'drop:wolf': { kind: 'drop', by: 'OLD_WOLF_MONSTER', chanceText: '0.5%' },
    'drop:wolf2': { kind: 'drop', by: 'WIKI_OLD_WOLF_STRANDED', chanceText: '0.1%', modes: ['island'] },
    'shop:boost': { kind: 'npc_shop', by: 'ZOG_NPC', coins: 1000 },
    'shop:cboost': { kind: 'npc_shop', by: 'ZOG_NPC', coins: 1000 },
    'forge:thing': { kind: 'forge', inputs: [] },
    'drop:relic': { kind: 'drop', by: 'WIKI_EXALTED_MINOS_CHAMPION', chanceText: '0.1%' },
    'found:ferret': { kind: 'found', where: 'rift' },
    'chest:spirit': { kind: 'dungeon_chest', where: 'floor:F4' },
  },
};

test('где взять на Stranded: NPC закрытого острова отпадает, обмен у жителя острова и дроп своего моба остаются', () => {
  // обычный профиль и Ironman — как раньше: Combat Merchant за 500 монет
  assert.equal(obtainHint(ITEMS, 'SKELETON_TALISMAN').kind, 'npc');
  assert.equal(obtainHint(ITEMS, 'SKELETON_TALISMAN', { gameMode: 'ironman', cat: CAT }).npcName, 'Combat Merchant');
  // Stranded: Combat Merchant в Hub и в меню Island NPCs его нет — только обмен на Emerald у жителя (Villager)
  const sk = obtainHint(ITEMS, 'SKELETON_TALISMAN', { gameMode: 'island', cat: CAT });
  assert.equal(sk.kind, 'shop');
  assert.match(sk.text, /Villager/);
  assert.match(sk.text, /Emerald ×10/);
  assert.doesNotMatch(sk.text, /Combat Merchant/);
  // Zog — через Island NPCs с условием вызова из справочника
  const zog = obtainHint(ITEMS, 'PET_ITEM_ALL_SKILLS_BOOST_COMMON', { gameMode: 'island', cat: CAT });
  assert.equal(zog.kind, 'npc');
  assert.equal(zog.coins, 1000);
  assert.equal(zog.menu, 'Taming 15');
  assert.match(zog.text, /Island NPCs.*Taming 15/);
  // Forge на Stranded закрыта: вещь только из Forge там не добыть
  const forged = obtainHint(ITEMS, 'FORGED_THING', { gameMode: 'island', cat: CAT });
  assert.equal(forged.kind, 'other');
  assert.equal(forged.closed, true);
  assert.equal(obtainHint(ITEMS, 'FORGED_THING').kind, 'forge', 'без режима Forge остаётся');
  // npcCoinOffer с фильтром NPC: закрытый NPC не предлагается
  assert.equal(npcCoinOffer(ITEMS, 'SKELETON_TALISMAN', npc => npc !== 'COMBAT_MERCHANT_NPC'), null);
});

test('справочник: мобы Griffin Burrows — только в Mythological Ritual, на Stranded их дроп закрыт', () => {
  assert.equal(sourceOpen(CAT.sources['drop:relic'], CAT, 'island'), false);
  assert.equal(sourceOpen(CAT.sources['drop:relic'], CAT, 'ironman'), true);
  assert.equal(sourcesFor('MINOS_RELIC', CAT, 'island').obtainable, false);
  assert.equal(npcMenu('ZOG_NPC', 'island', CAT), 'Taming 15');
  assert.equal(npcMenu('npc:GEORGE_NPC', 'island', CAT), 'Taming 20');
  assert.equal(npcMenu('ZOG_NPC', 'ironman', CAT), null, 'вне Stranded Zog стоит в Hub');
  assert.equal(npcMenu('COMBAT_MERCHANT_NPC', 'island', CAT), null);
});

test('кап Taming на Stranded: George через Island NPCs, питомцев из Rift и Dungeons не сдать', () => {
  const plan = tamingCapPlan({ tamingCap: 50, gameMode: 'island', cat: CAT });
  assert.equal(plan.left, 10);
  assert.equal(plan.reach, 8);
  assert.deepEqual(plan.candidates.filter(c => c.closed).map(c => c.type).sort(), ['RIFT_FERRET', 'SPIRIT']);
  assert.ok(plan.candidates.slice(-2).every(c => c.closed), 'недоступные — в конце списка');
  assert.match(plan.text.intro, /Island NPCs, условие: Taming 20/);
  assert.match(plan.text.intro, /самое большее до 58/);
  assert.doesNotMatch(plan.text.intro, /Hub/);
  // свой Spirit Pet сдать можно и на Stranded
  const own = tamingCapPlan({ tamingCap: 50, gameMode: 'island', cat: CAT, pets: [{ type: 'SPIRIT', tier: 'EPIC' }] });
  assert.equal(own.reach, 9);
  // редкостей выше Epic у Rift Ferret в справочнике нет — они не делают питомца «доступным»; Kat не поднимет то, чего не добыть
  const tiny = { items: { 'RIFT_FERRET;3': { sources: ['r'] }, 'SPIRIT;3': { sources: ['d'] }, 'SPIRIT;4': { sources: ['k'] } }, nodes: {},
    sources: { r: { kind: 'dungeon_chest' }, d: { kind: 'dungeon_chest' }, k: { kind: 'kat', inputs: [{ id: 'SPIRIT;3', count: 1 }] } } };
  const t = tamingCapPlan({ tamingCap: 50, gameMode: 'island', cat: tiny });
  assert.deepEqual(t.candidates.filter(c => c.closed).map(c => c.type).sort(), ['RIFT_FERRET', 'SPIRIT']);
  assert.equal(tamingCapPlan({ tamingCap: 50, cat: tiny }).candidates.filter(c => c.closed).length, 0, 'обычный профиль: всё доступно');
  // обычный профиль — без изменений
  const normal = tamingCapPlan({ tamingCap: 50, cat: CAT });
  assert.equal(normal.reach, 10);
  assert.match(normal.text.intro, /George в Pet Care \(Hub\)/);
});

test('скиллы на Stranded: рубежи «откроет» только в открытых местах, советы — свой остров', () => {
  assert.equal(skillTarget('combat', 12, 60).unlock, 'Catacombs (Entrance)');
  assert.equal(skillTarget('combat', 12, 60, 'island').unlock, null);
  assert.equal(skillTarget('combat', 16, 60, 'island').unlock, null, 'Crimson Isle на Stranded закрыт');
  assert.equal(skillTarget('mining', 9, 60, 'island').unlock, null);
  assert.equal(skillTarget('mining', 9, 60, 'bingo').unlock, 'Dwarven Mines');
  const steps = [];
  const m = { gameMode: 'island', skillAverage: 20, skills: {
    mining: { name: 'Mining', level: 20, maxLevel: 60 }, foraging: { name: 'Foraging', level: 20, maxLevel: 50 }, hunting: { name: 'Hunting', level: 5, maxLevel: 50 },
  } };
  skillRules({ m, market: false }, s => steps.push(s));
  const how = id => steps.find(s => s.id === id).how.join(' | ');
  assert.doesNotMatch(how('skill-mining'), /Dwarven|Crystal Hollows|Glacite/);
  assert.match(how('skill-mining'), /Obsidian/);
  assert.doesNotMatch(how('skill-foraging'), /Galatea/);
  assert.match(how('skill-foraging'), /Sapling/);
  // как качать Hunting на Stranded, вики не пишет: шага с пустым «как» нет
  assert.ok(!steps.some(s => s.id === 'skill-hunting'), 'Hunting на Stranded без совета');
  // строки «как» — из справочника (feature-facts.json → modeAccess.island.skillHowto), со ссылками на вики
  assert.deepEqual(steps.find(s => s.id === 'skill-mining').how, modeSkillHowto('mining', 'island'));
  assert.equal(modeSkillHowto('mining'), null, 'в обычном профиле — обычные советы');
  assert.deepEqual(modeSkillHowto('hunting', 'island'), []);
  // обычный профиль: Hunting советуется как раньше
  const normal = [];
  skillRules({ m: { ...m, gameMode: undefined }, market: true }, s => normal.push(s));
  assert.ok(normal.some(s => s.id === 'skill-hunting'));
});

test('Kat без рынка: поднять редкость можно, только если в режиме добыть питомца редкостью ниже', () => {
  const cat = {
    items: { 'PET_X;3': { id: 'PET_X;3', sources: ['d'] }, 'PET_X;4': { id: 'PET_X;4', sources: ['k'] }, 'PET_Y;0': { id: 'PET_Y;0', sources: ['s'] }, 'PET_Y;1': { id: 'PET_Y;1', sources: ['k2'] } },
    sources: {
      d: { kind: 'dungeon_chest', output: 'PET_X;3' },
      k: { kind: 'kat', output: 'PET_X;4', inputs: [{ id: 'PET_X;3', count: 1 }] },
      s: { kind: 'craft', output: 'PET_Y;0' },
      k2: { kind: 'kat', output: 'PET_Y;1', inputs: [{ id: 'PET_Y;0', count: 1 }] },
    },
    nodes: {},
  };
  assert.deepEqual(sourcesFor('PET_X;4', cat, 'island').sources, [], 'Epic только из Dungeons — Legendary у Kat на Stranded не получить');
  assert.equal(sourcesFor('PET_X;4', cat, 'ironman').sources[0]?.kind, 'kat', 'Ironman: Dungeons открыты');
  assert.equal(sourcesFor('PET_X;4', cat).sources[0]?.kind, 'kat');
  assert.equal(sourcesFor('PET_Y;1', cat, 'island').sources[0]?.kind, 'kat', 'Common добывается на острове — Kat открыт');
});

test('предмет питомцу: конкретный Growth Boost по цене Zog, а не All Skills Exp Boost по цене аукциона', () => {
  const pet = { type: 'ENDERMAN', tier: 'EPIC', exp: 1000, active: true };
  const run = (gameMode, opts = {}) => {
    const m = { gameMode, pets: [pet], skills: {}, slayers: {}, dungeons: {}, purse: 1e6 };
    const ctx = makeCtx(m, null, null, { constants: { pets: { pet_types: { ENDERMAN: 'COMBAT' } } }, catalog: CAT, itemName: id => ITEMS.get(id)?.name, ...opts });
    const steps = [];
    petRules(ctx, s => steps.push(s));
    return steps.find(s => s.id === 'pets-held-item');
  };
  const price = id => (id === 'PET_ITEM_COMBAT_SKILL_BOOST_COMMON' ? 300_000 : 0);
  const normal = run(undefined, { price, obtain: id => obtainHint(ITEMS, id) });
  assert.deepEqual(normal.items, ['PET_ITEM_COMBAT_SKILL_BOOST_COMMON']);
  assert.equal(normal.cost, 1000, 'у Zog за 1 000 монет дешевле аукциона');
  assert.match(normal.title, /Common Combat Growth Boost/);
  assert.match(normal.why, /\+15 Pet Growth/);
  assert.match(normal.how[0], /Zog в Pet Care за ~1 тыс\./);
  assert.doesNotMatch(normal.how.join(' '), /300/);
  // на аукционе дешевле Zog: оба способа с ценой, шаг по-прежнему в «Быстрых победах»
  const cheap = run(undefined, { price: id => (id === 'PET_ITEM_COMBAT_SKILL_BOOST_COMMON' ? 500 : 0), obtain: id => obtainHint(ITEMS, id) });
  assert.match(cheap.how[0], /^На аукционе ~500 или у Zog в Pet Care за ~1 тыс\.$/, cheap.how[0]);
  assert.equal(cheap.cat, 'Быстрые победы');
  assert.equal(cheap.cost, 500);
  // Stranded: тот же предмет, Zog — через Island NPCs (Taming 15)
  const st = run('island', { obtain: id => obtainHint(ITEMS, id, { gameMode: 'island', cat: CAT }) });
  assert.match(st.how[0], /Island NPCs \(условие: Taming 15\)/);
  assert.doesNotMatch(st.how.join(' '), /Pet Care|аукцион/);
  assert.equal(st.cost, 1000);
  // питомец на максимуме: предмет под занятие; на Stranded — не тот, что падает только в Mythological Ritual
  const maxed = { ...pet, tier: 'LEGENDARY', exp: 30_000_000 };
  const m = { gameMode: 'island', pets: [maxed], skills: {}, slayers: {}, dungeons: {} };
  const ctx = makeCtx(m, null, null, { constants: { pets: { pet_types: { ENDERMAN: 'COMBAT' } } }, catalog: CAT, obtain: id => obtainHint(ITEMS, id, { gameMode: 'island', cat: CAT }) });
  const steps = [];
  petRules(ctx, s => steps.push(s));
  const held = steps.find(s => s.id === 'pets-held-item');
  assert.ok(!held || !held.items.includes('MINOS_RELIC'), 'Minos Relic на Stranded не добыть');
});

test('предмет питомцу: Golden Dragon после 100 уровня растёт до 200 — не «на максимуме»', () => {
  // вики Golden Dragon Pet: уровни до 200; опыт до 200 — guides/taming.js XP_TO_200 (у остальных питомцев — до 100)
  const run = pet => {
    const m = { pets: [pet], skills: {}, slayers: {}, dungeons: {}, purse: 1e6 };
    const ctx = makeCtx(m, null, null, { constants: { pets: { pet_types: { GOLDEN_DRAGON: 'COMBAT', ENDERMAN: 'COMBAT' } } }, catalog: CAT, itemName: id => ITEMS.get(id)?.name, obtain: id => obtainHint(ITEMS, id) });
    const steps = [];
    petRules(ctx, s => steps.push(s));
    return steps.find(s => s.id === 'pets-held-item');
  };
  const dragon = run({ type: 'GOLDEN_DRAGON', tier: 'LEGENDARY', exp: 60_000_000, active: true });
  assert.ok(dragon, 'шаг про предмет есть');
  assert.doesNotMatch(dragon.why, /на максимуме/);
  assert.deepEqual(dragon.items, ['PET_ITEM_COMBAT_SKILL_BOOST_COMMON'], 'растёт — Growth Boost, как в гайде Taming');
  // обычный питомец с опытом выше 100 уровня — на максимуме, предмет под занятие
  const maxed = run({ type: 'ENDERMAN', tier: 'LEGENDARY', exp: 30_000_000, active: true });
  assert.ok(!maxed || /на максимуме/.test(maxed.why));
});

test('Tater Armor: фермерская броня называется как в игре', () => {
  const farm = GEAR_LADDERS.ladders.find(l => l.id === 'farming-armor');
  assert.equal(farm.tiers[0].name, 'Tater Armor');
  assert.ok(!JSON.stringify(farm).includes('Melon'.concat(' Armor')));
});

test('«Что делать» на Stranded: в блоке «Дальше» нет блокеров и целей там, куда режим не пускает', async () => {
  const fs = await import('node:fs');
  const plan = await import('../src/plan/index.js');
  const { feasibility } = await import('../src/plan/feasible.js');
  const { placeOf, placeClosed } = await import('../src/catalog/modes.js');
  const { CONTROL_PROFILES } = await import('../src/catalog/control-profiles.js');
  plan.setCatalog(JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8')));
  const m = CONTROL_PROFILES.find(p => p.id === 'stranded').member();
  const ctx = makeCtx(m, null, null, {});
  const v = plan.planView(ctx);
  assert.ok(v.next.length > 0);
  const fo = { market: false, style: 'farm', price: () => 0, liquid: 0, me: 4 };
  for (const g of v.next) for (const id of [g.blocker.id, ...g.unlocks.map(u => u.id)].filter(x => !/^power:/.test(x))) {
    assert.ok(!placeClosed(placeOf(id), 'island'), id);
    assert.notEqual(feasibility(ctx, id, fo).kind, 'mode', id);
  }
  // зоны Rift и Timecharm — ветка Rift: на Stranded закрыты (feasible.js по planner.js branchOf)
  assert.equal(feasibility(ctx, 'rift_zone:dreadfarm', fo).kind, 'mode');
  assert.equal(feasibility(ctx, 'item:RIFT_TROPHY_WYLDLY_SUPREME', fo).kind, 'mode');
});

test('обмены у жителей Stranded: цена и уровень жителя — с вики, обмен вне NEU добавляется, подсказка называет уровень', () => {
  // справочник: вики Stranded/Trades/With_Emeralds — Recombobulator 3000 у жителя 5-го уровня за 10 Enchanted Emerald
  const vt = FF.modeAccess.island.villagerTrades;
  assert.deepEqual(vt.RECOMBOBULATOR_3000, { level: 5, inputs: [{ id: 'ENCHANTED_EMERALD', count: 10 }] });
  assert.deepEqual(vt.levelEmeralds, { 2: 50, 3: 450, 4: 1500, 5: 3000 });
  assert.deepEqual(vt.WITHER_ARTIFACT.inputs, [{ id: 'ENCHANTED_EMERALD', count: 375 }], 'вики, а не 312 из NEU');
  for (const [id, f] of Object.entries(vt)) {
    if (!/^[A-Z]/.test(id)) continue;
    assert.ok(Number.isInteger(f.level) && f.level >= 1 && f.level <= 5, id);
    assert.ok(f.inputs.length && f.inputs.every(i => i.id && i.count > 0), id);
  }
  // сборка справочника: обмен NEU получает цену и уровень вики, обмена вне NEU — добавляется, магазин NPC не трогается
  const src = [
    { kind: 'trade', output: 'WITHER_ARTIFACT', inputs: [{ id: 'ENCHANTED_EMERALD', count: 312 }], modes: ['island'] },
    { kind: 'npc_shop', by: 'SOME_NPC', output: 'RECOMBOBULATOR_3000', inputs: [] },
  ];
  applyVillagerTrades(src, id => id, { src: 'wiki', WITHER_ARTIFACT: vt.WITHER_ARTIFACT, RECOMBOBULATOR_3000: vt.RECOMBOBULATOR_3000 });
  assert.deepEqual(src[0].inputs, [{ id: 'ENCHANTED_EMERALD', count: 375 }]);
  assert.equal(src[0].level, 5);
  assert.equal(src[1].level, undefined);
  const added = src.find(x => x.kind === 'trade' && x.output === 'RECOMBOBULATOR_3000');
  assert.deepEqual(added.modes, ['island']);
  assert.equal(added.level, 5);
  assert.equal(added.first, undefined, 'обмен не у каждого жителя — без пометки first');
  // наверняка у первого вылеченного жителя — только Desert Island (вики Stranded); сборка переносит пометку в способ
  assert.deepEqual(Object.keys(vt).filter(id => vt[id]?.first), ['DESERT_ISLAND']);
  const di = [{ kind: 'trade', output: 'DESERT_ISLAND', inputs: [], modes: ['island'] }];
  applyVillagerTrades(di, id => id, { DESERT_ISLAND: vt.DESERT_ISLAND });
  assert.equal(di[0].first, true);
  // «где взять»: житель выше первого уровня назван
  const items = new Map([...ITEMS, ['ENCHANTED_EMERALD', item('ENCHANTED_EMERALD', { name: 'Enchanted Emerald' })]]);
  const cat = { ...CAT, items: { ...CAT.items, RECOMBOBULATOR_3000: { sources: ['trade:recomb'] } }, sources: { ...CAT.sources, 'trade:recomb': { kind: 'trade', inputs: [{ id: 'ENCHANTED_EMERALD', count: 10 }], modes: ['island'], level: 5 } } };
  const h = obtainHint(items, 'RECOMBOBULATOR_3000', { gameMode: 'island', cat });
  assert.match(h.text, /Enchanted Emerald ×10/);
  // уровень в таблице вики — с какого обмен может появиться, и бывает он не у каждого жителя (вики Stranded/Trades/With_Emeralds)
  assert.match(h.text, /бывает не у каждого жителя, с 5-го уровня/);
  assert.doesNotMatch(obtainHint(ITEMS, 'SKELETON_TALISMAN', { gameMode: 'island', cat: CAT }).text, /уровня/, 'житель первого уровня — без пометки');
});

test('Stranded: Crystal Hollows закрыт — Armadillo из Prehistoric Egg не добыть, Kat его не поднимет', () => {
  const cat = {
    nodes: { 'island:crystal_hollows': {}, 'island:dynamic': {}, 'island:garden': {} },
    items: { 'ARMADILLO;0': { sources: ['ob:egg'] }, 'ARMADILLO;1': { sources: ['kat:a1'] } },
    sources: {
      'ob:egg': { kind: 'obtainment', text: 'Prehistoric Egg (Crystal Hollows), редкость по шагам' },
      'kat:a1': { kind: 'kat', inputs: [{ id: 'ARMADILLO;0', count: 1 }] },
    },
  };
  assert.equal(sourcesFor('ARMADILLO;0', cat, 'island').obtainable, false);
  assert.equal(sourcesFor('ARMADILLO;1', cat, 'island').obtainable, false);
  assert.equal(sourcesFor('ARMADILLO;1', cat, 'ironman').obtainable, true, 'Ironman в Crystal Hollows пускают');
  assert.equal(sourcesFor('ARMADILLO;0', cat).obtainable, true);
});

test('Taming: строка про кап — только когда цель шага в него упирается, а поднять его ещё можно', () => {
  const stepFor = taming => {
    const steps = [];
    skillRules({ m: { skillAverage: 20, skills: { taming: { name: 'Taming', ...taming } } }, market: true }, s => steps.push(s));
    return steps.find(s => s.id === 'skill-taming')?.how.join(' | ') || '';
  };
  assert.doesNotMatch(stepFor({ level: 24, maxLevel: 50, capMax: 60 }), /кап/, 'до капа 50 далеко');
  assert.match(stepFor({ level: 49, maxLevel: 50, capMax: 60 }), /На 50 упрёшься в кап: подними его у George/);
  assert.doesNotMatch(stepFor({ level: 59, maxLevel: 60 }), /кап/, 'кап 60 — последний');
});
