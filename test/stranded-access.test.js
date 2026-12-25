// Stranded живёт только на Private Island и в Garden (вики Stranded): справочник (feature-facts.json → modeAccess)
// закрывает места, способы получения и цели плана, куда режим не пускает. Bingo и Stranded — без Museum.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeClosed, placeOf, sourceOpen, sourcesFor } from '../src/catalog/modes.js';
import { moneyMethods } from '../src/market/methods.js';

const cat = {
  nodes: {
    'island:crystal_hollows': { island: 'crystal_hollows' }, 'island:garden': { island: 'garden' }, 'island:hub': { island: 'hub' },
    'npc:MIRIA_NPC': { island: 'foraging_2' }, 'npc:ODGER_NPC': { island: 'crimson_isle', strandedMenu: 'Fishing 15' }, 'npc:PESTHUNTER_PHILLIP_NPC': { island: 'garden' },
    'mob:BAL_BOSS': { island: 'crystal_hollows' }, 'mob:THE_LOCH_EMPEROR_SC': { island: 'foraging_2', fishingXp: 100 }, 'mob:SEA_WALKER_SC': { island: 'hub', fishingXp: 50 },
  },
  items: { X: { sources: ['a', 'b'] }, Y: { sources: ['c'] } },
  sources: { a: { kind: 'forge', inputs: [] }, b: { kind: 'drop', by: 'BAL_BOSS' }, c: { kind: 'npc_shop', by: 'ODGER_NPC' } },
};

test('места: Stranded — только Private Island и Garden, без Forge и Museum; Bingo — без Museum', () => {
  assert.equal(placeClosed('island:dynamic', 'island'), false);
  assert.equal(placeClosed('island:garden', 'island'), false);
  assert.equal(placeClosed('island:crystal_hollows', 'island'), true);
  assert.equal(placeClosed('feature:forge', 'island'), true);
  assert.equal(placeClosed('feature:museum', 'bingo'), true);
  assert.equal(placeClosed('island:crystal_hollows', 'bingo'), false);
  for (const gm of [undefined, 'normal', 'ironman']) assert.equal(placeClosed('feature:museum', gm) || placeClosed('island:crystal_hollows', gm), false);
  assert.equal(placeOf('hotm:6'), 'island:mining_3');
  assert.equal(placeOf('catacombs:19'), 'island:dungeon_hub');
  assert.equal(placeOf('kuudra:basic'), 'island:crimson_isle');
  assert.equal(placeOf('skill:mining:30'), null);
  // NPC из меню Island NPCs доступен, NPC с закрытого острова — нет
  assert.equal(placeClosed('npc:ODGER_NPC', 'island', cat), false);
  assert.equal(placeClosed('npc:MIRIA_NPC', 'island', cat), true);
  assert.equal(placeClosed('npc:PESTHUNTER_PHILLIP_NPC', 'island', cat), false);
});

test('способы получения: Forge и дроп с моба закрытого острова отпадают, морские существа и NPC из меню остаются', () => {
  assert.equal(sourceOpen({ kind: 'forge' }, cat, 'island'), false);
  assert.equal(sourceOpen({ kind: 'drop', by: 'BAL_BOSS' }, cat, 'island'), false);
  assert.equal(sourceOpen({ kind: 'drop', by: 'BAL_BOSS', modes: ['island'] }, cat, 'island'), true);
  assert.equal(sourceOpen({ kind: 'drop', by: 'SEA_WALKER_SC' }, cat, 'island'), true, 'морское существо Hub ловится и на своём острове');
  // но не Galatea и Backwater Bayou (вики Stranded, History 0.25: «Disabled the ability to catch Backwater Bayou and Galatea Sea Creatures»)
  assert.equal(sourceOpen({ kind: 'drop', by: 'THE_LOCH_EMPEROR_SC' }, cat, 'island'), false);
  assert.equal(sourceOpen({ kind: 'found', where: 'crystal_hollows' }, cat, 'island'), false);
  assert.equal(sourceOpen({ kind: 'found', where: 'garden' }, cat, 'island'), true);
  assert.equal(sourceOpen({ kind: 'lore', where: 'Catacombs' }, cat, 'island'), false);
  const x = sourcesFor('X', cat, 'island');
  assert.equal(x.sources.length, 0); assert.equal(x.closed, 2); assert.equal(x.obtainable, false);
  assert.equal(sourcesFor('X', cat, 'ironman').sources.length, 2);
  assert.equal(sourcesFor('Y', cat, 'island').sources.length, 1);
});

test('Заработок на Stranded: Crystal Hollows, Dwarven Mines, Galatea, Crimson Isle и Dungeons не готовы', () => {
  const member = { gameMode: 'island', skills: { mining: { level: 30 }, combat: { level: 30 }, foraging: { level: 25 } }, hotm: { tier: 7 } };
  const list = moneyMethods(member, { bazaar: new Map(), bin: new Map(), items: new Map(), npc: new Map(), sold: null, history: {}, binHistory: {}, tax: 0, now: Date.now() });
  const byId = Object.fromEntries(list.map(x => [x.id, x]));
  assert.ok(byId.gemstones && byId['mining-mithril'] && byId.pests, 'способы в списке');
  for (const id of ['gemstones', 'mining-mithril', 'mobs-automaton', 'galatea-coupons', 'kuudra-basic', 'dungeon-f1-f4', 'forge']) {
    if (!byId[id]) continue;
    assert.equal(byId[id].available, false, id);
    assert.ok(byId[id].reqs.some(r => /только Private Island и Garden/.test(r.text)), id);
  }
  // свой остров и Garden не закрыты
  if (byId.pests) assert.ok(!byId.pests.reqs.some(r => /Private Island и Garden/.test(r.text)));
});

test('путь вещи: obtainment-пересказ не открывает путь, моб только при мэре — событие, Kuudra на Stranded закрыта', async () => {
  const { setCatalog } = await import('../src/plan/index.js');
  const { itemPath } = await import('../src/plan/feasible.js');
  const tiny = {
    items: {
      GOLD_T: { sources: ['c1', 'o1'] }, GREEN_T: { sources: ['o2'] }, BOX: { sources: ['d1'] },
      CORE: { sources: ['k1', 'o3'] },
    },
    sources: {
      c1: { kind: 'craft', inputs: [{ id: 'GREEN_T', count: 5 }] }, o1: { kind: 'obtainment', text: 'Upgraded using more Green.' },
      o2: { kind: 'obtainment', text: 'Found rarely in Box.', refs: [{ kind: 'item', id: 'BOX' }] },
      d1: { kind: 'drop', by: 'GREEN_JERRY_CREATURE', chance: 1 },
      k1: { kind: 'kuudra_chest', where: 'kuudra:burning', chance: 0.0012 }, o3: { kind: 'obtainment', text: 'Dropped rarely from Kuudra.' },
    },
    nodes: { 'mob:GREEN_JERRY_CREATURE': { name: 'Green Jerry', event: 'при мэре Jerry' } }, edges: [],
  };
  setCatalog(tiny);
  const o = { market: false, style: 'farm', price: () => 0, liquid: 1e6 };
  const gold = itemPath({ m: {} }, 'GOLD_T', o);
  assert.equal(gold.ok, false); assert.match(gold.reason, /при мэре Jerry/);
  const core = itemPath({ m: { gameMode: 'island' } }, 'CORE', o);
  assert.equal(core.ok, false); assert.equal(core.kind, 'mode');
});
