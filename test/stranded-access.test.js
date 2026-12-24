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
    'mob:BAL_BOSS': { island: 'crystal_hollows' }, 'mob:THE_LOCH_EMPEROR_SC': { island: 'foraging_2', fishingXp: 100 },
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
  assert.equal(sourceOpen({ kind: 'drop', by: 'THE_LOCH_EMPEROR_SC' }, cat, 'island'), true);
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
