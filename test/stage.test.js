import test from 'node:test';
import assert from 'node:assert/strict';
import { solveStages, bump, STAGES } from '../src/catalog/stage.js';

// маленький граф: карточки, источники, узлы, связи — как их собирает build.js
const card = (id, o = {}) => [id, { id, kind: 'material', sources: [], ...o }];
function solve(cards, sources, { nodes = {}, edges = [], facts = {} } = {}) {
  const m = new Map(cards);
  for (const s of Object.values(sources)) m.get(s.output)?.sources.push(s.id);
  const r = solveStages(m, sources, nodes, edges, { facts });
  return id => { const x = r.get(id); return x && { ...x, st: x.stage == null ? null : STAGES[x.stage] }; };
}

test('часы сдвигают этап по-разному на каждом этапе', () => {
  assert.equal(bump(0, 9), 0);
  assert.equal(bump(0, 10), 1, 'новичку 10 часов на одну вещь — уже ранний этап');
  assert.equal(bump(3, 100), 3, 'позднему этапу 100 часов — нормально');
  assert.equal(bump(3, 150), 4);
  assert.equal(bump(1, 250), 3, 'дольше порога ×10 — на два этапа');
  assert.equal(bump(4, 9999), 4);
});

test('крафт: самый тяжёлый ингредиент задаёт этап, редкий дроп добавляет часы', () => {
  const nodes = {
    'mob:ZOMBIE': { kind: 'mob', name: 'Zombie', level: 1, island: 'hub' },
    'mob:REVENANT_HORROR_3_BOSS': { kind: 'mob', name: 'Revenant Horror', level: 300 },
    'slayer_boss:zombie:3': { kind: 'slayer_boss' },
  };
  const edges = [{ type: 'spawns', from: 'slayer_boss:zombie:3', to: 'mob:REVENANT_HORROR_3_BOSS' }];
  const g = solve([card('FLESH', { npcSell: 2 }), card('RARE_PART'), card('SWORD', { kind: 'weapon' })], {
    'drop:FLESH': { id: 'drop:FLESH', kind: 'drop', output: 'FLESH', by: 'ZOMBIE', chance: 1 },
    'drop:RARE_PART': { id: 'drop:RARE_PART', kind: 'drop', output: 'RARE_PART', by: 'REVENANT_HORROR_3_BOSS', chance: 0.001 },
    'craft:SWORD': { id: 'craft:SWORD', kind: 'craft', output: 'SWORD', inputs: [{ id: 'FLESH', count: 64 }, { id: 'RARE_PART', count: 1 }] },
  }, { nodes, edges });
  assert.equal(g('FLESH').st, 'novice');
  assert.equal(g('RARE_PART').gate, 1, 'Revenant T3 — ранний этап');
  assert.ok(g('RARE_PART').hours > 10, '0,1% с босса — десятки часов');
  assert.equal(g('SWORD').st, 'mid', 'ранний замок + долгий редкий дроп = середина');
  assert.equal(g('SWORD').via, 'craft:SWORD');
});

test('меню Trades без NPC — не способ получения; валюта считается по часам', () => {
  const g = solve([card('EMERALD', { npcSell: 6 }), card('TALI', { kind: 'accessory' })], {
    'npc_shop:EMERALD': { id: 'npc_shop:EMERALD', kind: 'npc_shop', output: 'EMERALD', coins: 6 },
    'trade:TALI': { id: 'trade:TALI', kind: 'trade', output: 'TALI', inputs: [{ id: 'EMERALD', count: 100 }] },
  });
  assert.equal(g('TALI'), undefined, 'Trades открываются только после первой добычи');
  const g2 = solve([card('SKYBLOCK_BIT'), card('BIT_ITEM', { kind: 'accessory' })], {
    'npc_shop:BIT_ITEM': { id: 'npc_shop:BIT_ITEM', kind: 'npc_shop', output: 'BIT_ITEM', inputs: [{ id: 'SKYBLOCK_BIT', count: 50000 }] },
  });
  assert.equal(g2('BIT_ITEM').hours, 50, '50 000 Bits по 1000 в час');
  assert.equal(g2('BIT_ITEM').st, 'mid');
});

test('товар Bazaar покупают без рецепта; тир коллекции — по времени набора', () => {
  const nodes = { 'collection:ICE:9': { kind: 'collection_tier', item: 'ICE', amount: 50000, tier: 9 } };
  const edges = [{ type: 'unlocks', from: 'collection:ICE:9', to: 'item:ENCHANTED_ICE' }, { type: 'unlocks', from: 'collection:ICE:9', to: 'item:ICE_HELM' }];
  const g = solve([card('ICE', { npcSell: 1 }), card('ENCHANTED_ICE', { npcSell: 160 }), card('ICE_HELM', { kind: 'armor' })], {
    'npc_shop:ICE': { id: 'npc_shop:ICE', kind: 'npc_shop', output: 'ICE', coins: 1 },
    'craft:ENCHANTED_ICE': { id: 'craft:ENCHANTED_ICE', kind: 'craft', output: 'ENCHANTED_ICE', inputs: [{ id: 'ICE', count: 160 }] },
    'craft:ICE_HELM': { id: 'craft:ICE_HELM', kind: 'craft', output: 'ICE_HELM', inputs: [{ id: 'ENCHANTED_ICE', count: 5 }] },
  }, { nodes, edges });
  assert.equal(g('ENCHANTED_ICE').st, 'novice', 'материал с Bazaar — без замка коллекции');
  assert.equal(g('ICE_HELM').st, 'early', 'броне нужен свой рецепт: Ice IX, но лёд набирается быстро');
});

test('факты из вики: этап по номеру, «нет в игре», событие уступает дропу с шансом', () => {
  const nodes = { 'mob:MINOS_INQUISITOR': { kind: 'mob', name: 'Minos Inquisitor', level: 250 } };
  const facts = {
    '/^BADGE_(\\d+)$/': { byNum: [[3, 'novice'], [12, 'mid'], [null, 'endgame']], how: 'Trial of Fire' },
    OLD_HAT: { none: 'legacy', how: 'рецепт убран' },
  };
  const g = solve([card('BADGE_2'), card('BADGE_10'), card('BADGE_25'), card('OLD_HAT', { kind: 'armor' }), card('CROWN')], {
    'event:CROWN': { id: 'event:CROWN', kind: 'event', output: 'CROWN', where: 'event:diana' },
    'drop:CROWN': { id: 'drop:CROWN', kind: 'drop', output: 'CROWN', by: 'MINOS_INQUISITOR', chance: 0.01 },
  }, { nodes, facts });
  assert.equal(g('BADGE_2').st, 'novice');
  assert.equal(g('BADGE_10').st, 'mid');
  assert.equal(g('BADGE_25').st, 'endgame');
  assert.equal(g('BADGE_10').how, 'fact');
  assert.equal(g('OLD_HAT').stage, null);
  assert.equal(g('OLD_HAT').none, 'legacy');
  assert.equal(g('CROWN').how, 'drop', 'редкий дроп события, а не «просто событие»');
});

test('престиж Kuudra: Essence за улучшение входит в часы', () => {
  const g = solve([card('ESSENCE_CRIMSON'), card('BASE', { kind: 'armor' }), card('HOT', { kind: 'armor' })], {
    'npc_shop:BASE': { id: 'npc_shop:BASE', kind: 'npc_shop', output: 'BASE', coins: 100 },
    'prestige:HOT': { id: 'prestige:HOT', kind: 'prestige', output: 'HOT', inputs: [{ id: 'BASE', count: 1 }], essence: [{ type: 'CRIMSON', amount: 3000 }] },
  });
  assert.equal(g('HOT').hours, 10, '3000 Crimson Essence по 300 в час');
  assert.equal(g('HOT').gate, 2);
});

test('шанс текстом и требование рецепта текстом тоже считаются', () => {
  const nodes = {
    'mob:OLD_ENDER_DRAGON_BOSS': { kind: 'mob', name: 'Old Dragon', level: 358 },
    'collection:BONE:3': { id: 'collection:BONE:3', kind: 'collection_tier', item: 'BONE', amount: 500, tier: 3, title: 'Bone III' },
    'mob:SPIDER': { kind: 'mob', name: 'Spider', level: 2, island: 'hub' },
  };
  const g = solve([card('PET_X', { kind: 'pet' }), card('BONE', { npcSell: 1 }), card('SKELLY', { kind: 'pet' }), card('MOSQ', { kind: 'pet' })], {
    'drop:PET_X': { id: 'drop:PET_X', kind: 'drop', output: 'PET_X', by: 'OLD_ENDER_DRAGON_BOSS', chance: null, chanceText: '.05% per Summoning Eye' },
    'npc_shop:BONE': { id: 'npc_shop:BONE', kind: 'npc_shop', output: 'BONE', coins: 1 },
    'craft:SKELLY': { id: 'craft:SKELLY', kind: 'craft', output: 'SKELLY', req: 'Requires Bone III', inputs: [{ id: 'BONE', count: 256 }] },
    'craft:MOSQ': { id: 'craft:MOSQ', kind: 'craft', output: 'MOSQ', req: 'Requires: Spider Slayer 7', inputs: [{ id: 'BONE', count: 1 }] },
  }, { nodes });
  assert.ok(g('PET_X').hours > 50, '0,05% за глаз — не «каждый бой»');
  assert.ok(g('SKELLY').why.includes('collection:BONE:3'));
  assert.equal(g('MOSQ').st, 'late', 'Spider Slayer 7 из текста рецепта');
});

test('Forge с требованием HotM: этап не ниже уровня HotM даже из дешёвых материалов', () => {
  const g = solve([card('ORE', { npcSell: 1 }), card('TANK')], {
    'npc_shop:ORE': { id: 'npc_shop:ORE', kind: 'npc_shop', output: 'ORE', coins: 1 },
    'forge:TANK': { id: 'forge:TANK', kind: 'forge', output: 'TANK', req: 'Requires HotM 7', inputs: [{ id: 'ORE', count: 4 }] },
  });
  assert.equal(g('TANK').st, 'late');
  assert.ok(g('TANK').why.includes('hotm:7'));
});

test('факт agree оставляет посчитанный этап и помечает его согласованным; none — без этапа', () => {
  const g = solve([card('LOG', { npcSell: 1 }), card('AXE', { kind: 'tool' }), card('OLD')], {
    'npc_shop:LOG': { id: 'npc_shop:LOG', kind: 'npc_shop', output: 'LOG', coins: 1 },
    'craft:AXE': { id: 'craft:AXE', kind: 'craft', output: 'AXE', inputs: [{ id: 'LOG', count: 1 }] },
  }, { facts: { AXE: { agree: 'Galatea с Foraging 12' }, OLD: { none: 'legacy', how: 'убрано' } } });
  assert.equal(g('AXE').st, 'novice');
  assert.equal(g('AXE').agree, 'Galatea с Foraging 12');
  assert.equal(g('OLD').stage, null);
  assert.equal(g('OLD').none, 'legacy');
});
