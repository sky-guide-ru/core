// Чат советчика и вики сайта: get_item берёт карточку и способы добычи из справочника, wiki_search и wiki_page — мобы, NPC, острова.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeToolHandlers, TOOLS } from '../src/live-advisor/lib/tools.js';
import { wayText } from '../src/live-advisor/lib/wiki.js';

const cat = {
  items: {
    NECRON_HANDLE: { id: 'NECRON_HANDLE', name: "Necron's Handle", rarity: 'LEGENDARY', kind: 'material', labels: { stage: { from: 'endgame' }, branch: ['dungeons'] }, sources: ['dungeon_chest:NH', 'dungeon_chest:NH#2'] },
    ROGUE_SWORD: { id: 'ROGUE_SWORD', name: 'Rogue Sword', rarity: 'COMMON', kind: 'weapon', stats: { damage: 20 }, requires: [{ type: 'skill', node: 'skill:combat:18', text: 'Combat 18' }], sources: ['npc_shop:RS', 'craft:RS'] },
    EMERALD: { id: 'EMERALD', name: 'Emerald', sources: ['drop:EM'] },
    SOUL: { id: 'SOUL', name: 'Soul Thing', flags: { soulbound: 'SOLO' }, sources: [] },
  },
  sources: {
    'dungeon_chest:NH': { kind: 'dungeon_chest', output: 'NECRON_HANDLE', by: 'NECRON_BOSS', where: 'floor:F7', chest: 'Bedrock Chest', coins: 100000000, chance: 0.001 },
    'dungeon_chest:NH#2': { kind: 'dungeon_chest', output: 'NECRON_HANDLE', by: 'NECRON_BOSS', where: 'floor:M7', chest: 'Bedrock Chest', coins: 100000000, chance: 0.0013 },
    'npc_shop:RS': { kind: 'npc_shop', output: 'ROGUE_SWORD', by: 'WEAPONSMITH_NPC', coins: 100, inputs: [] },
    'craft:RS': { kind: 'craft', output: 'ROGUE_SWORD', inputs: [{ id: 'EMERALD', count: 120 }], req: 'Requires: Emerald III' },
    'drop:EM': { kind: 'drop', output: 'EMERALD', by: 'ZEALOT_MONSTER', chance: 0.25 },
  },
  nodes: {
    'mob:NECRON_BOSS': { id: 'mob:NECRON_BOSS', kind: 'mob', name: 'Necron', panorama: 'dungeon' },
    'mob:ZEALOT_MONSTER': { id: 'mob:ZEALOT_MONSTER', kind: 'mob', name: 'Zealot', level: 55, coins: 15, combatXp: 40, panorama: 'combat_3' },
    'island:combat_3': { id: 'island:combat_3', kind: 'island', island: 'combat_3', title: 'The End' },
    'island:hub': { id: 'island:hub', kind: 'island', island: 'hub', title: 'Hub' },
    'npc:WEAPONSMITH_NPC': { id: 'npc:WEAPONSMITH_NPC', kind: 'npc', title: 'Weaponsmith (NPC)', island: 'hub' },
    'warp:hub': { id: 'warp:hub', kind: 'warp', warp: 'hub', island: 'hub' },
  },
  edges: [
    { from: 'floor:F7', to: 'mob:NECRON_BOSS', type: 'spawns' }, { from: 'floor:M7', to: 'mob:NECRON_BOSS', type: 'spawns' },
    { from: 'item:EMERALD', to: 'item:ROGUE_SWORD', type: 'ingredient_of', via: 'craft:RS' },
  ],
};
const member = { skills: { combat: { level: 10 } }, inv: {} };
const mk = (extra = {}) => makeToolHandlers({ getAnalysis: () => ({}), getMember: () => member, priceOf: id => (id === 'NECRON_HANDLE' ? 600e6 : 0), searchItems: () => [], getItemRu: () => null, catalog: () => cat, ...extra });

test('get_item: карточка и способы добычи из вики, даже когда старая база предмет не знает', () => {
  const g = mk().get_item({ query: 'NECRON_HANDLE' });
  assert.equal(g.name, "Necron's Handle");
  assert.equal(g.stage, 'эндгейм');
  assert.equal(g.howToGet.length, 1);
  assert.match(g.howToGet[0], /Сундук Dungeons: пройди F7 или M7 \(босс Necron\) → открой Bedrock Chest/);
  assert.match(g.howToGet[0], /0\.1%–0\.13%/);
  assert.ok(g.price);
  // по названию, когда общий поиск сайта пуст
  assert.equal(mk().get_item({ query: 'rogue sword' }).id, 'ROGUE_SWORD');
});

test('get_item: крафт, NPC, требования и «где используется»', () => {
  const h = mk();
  const g = h.get_item({ query: 'ROGUE_SWORD' });
  assert.ok(g.howToGet.some(w => /^Крафт: 120× Emerald.*Emerald III/.test(w)), g.howToGet.join(' | '));
  assert.ok(g.howToGet.some(w => /^Купить у Weaponsmith \(Hub\): 100/.test(w)), g.howToGet.join(' | '));
  assert.match(g.requires[0], /^Combat 18/);
  assert.match(h.get_item({ query: 'EMERALD' }).usedIn, /Rogue Sword/);
  assert.match(h.get_item({ query: 'SOUL' }).trade, /привязан/);
});

test('get_item без справочника работает по-старому', () => {
  const h = mk({ catalog: () => null, getItemRu: id => (id === 'X' ? { id: 'X', nameEn: 'X', nameRu: 'Икс', descriptionRu: 'д', whereToGet: [{ textRu: 'там' }] } : null) });
  assert.deepEqual(h.get_item({ query: 'X' }).whereToGet, ['там']);
  assert.ok(h.get_item({ query: 'NOPE' }).error);
  assert.ok(h.wiki_page({ kind: 'mob', id: 'Zealot' }).error);
});

test('wiki_search и wiki_page: мобы, NPC, острова', () => {
  const h = mk();
  const s = h.wiki_search({ query: 'zealot' });
  assert.equal(s.mobs[0].id, 'ZEALOT_MONSTER');
  assert.equal(h.wiki_search({ query: 'weaponsmith' }).npcs[0].id, 'WEAPONSMITH_NPC');
  assert.equal(h.wiki_search({ query: 'necron' }).items[0].id, 'NECRON_HANDLE');
  assert.ok(h.wiki_search({ query: 'qqqq' }).error);
  const mob = h.wiki_page({ kind: 'mob', id: 'zealot' });
  assert.equal(mob.island, 'The End');
  assert.deepEqual(mob.drops, ['Emerald, 25%']);
  const npc = h.wiki_page({ kind: 'npc', id: 'Weaponsmith' });
  assert.match(npc.shop[0], /^Rogue Sword, 100/);
  const isl = h.wiki_page({ kind: 'island', id: 'combat_3' });
  assert.equal(isl.name, 'The End');
  assert.match(isl.mobs.join(' '), /Zealot/);
  assert.ok(h.wiki_page({ kind: 'mob', id: 'nobody' }).error);
});

test('у каждого инструмента чата есть обработчик, ответы вики короткие', () => {
  const h = mk();
  for (const t of TOOLS) assert.equal(typeof h[t.name], 'function', t.name);
  assert.ok(JSON.stringify(h.get_item({ query: 'ROGUE_SWORD' })).length < 3000);
  assert.equal(wayText({ kind: 'forge', inputs: [{ id: 'A', name: 'A', count: 2 }], coins: 0, duration: 7200 }), 'The Forge: 2× A, 2 ч');
});
