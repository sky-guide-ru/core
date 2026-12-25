// Stranded и снаряжение: что режим растит, копает и бьёт на своём острове — открыто, а ступени, до которых он не пускает (сеты дракона из The End),
// — не цель и не «следующее». Факты — feature-facts.json → modeAccess.island (вики Stranded, Stranded/Collections, Stranded/NPCs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setCatalog } from '../src/plan/index.js';
import { sourceOpen, ownWay } from '../src/catalog/modes.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { buildMap } from '../src/advisor/lib/map.js';
import { GEAR_LADDERS } from '../src/catalog/gear.js';
import { ladderRules, ladderState, classLadder, openAbove } from '../src/advisor/lib/rules/gear.js';

const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
// мобов в срезе нет: драконы — в The End, Lost Adventurer с их Fragment — в Catacombs, Broodfather и Arachne — в Spider's Den
cat.nodes['island:combat_3'] = { id: 'island:combat_3', kind: 'island', island: 'combat_3', title: 'The End' };
cat.nodes['island:combat_1'] ||= { id: 'island:combat_1', kind: 'island', island: 'combat_1', title: "Spider's Den" };
cat.nodes['island:hub'] ||= { id: 'island:hub', kind: 'island', island: 'hub', title: 'Hub' };
cat.nodes['island:dungeon'] ||= { id: 'island:dungeon', kind: 'island', island: 'dungeon', title: 'Catacombs' };
for (const t of ['STRONG', 'UNSTABLE', 'YOUNG', 'SUPERIOR', 'OLD', 'PROTECTOR', 'WISE', 'HOLY']) {
  const name = t[0] + t.slice(1).toLowerCase(), put = (id, node) => { cat.nodes[`mob:${id}`] = { id: `mob:${id}`, kind: 'mob', ...node }; };
  put(`${t}_ENDER_DRAGON_BOSS`, { name: `${name} Dragon`, panorama: 'combat_3' });
  put(`${t}_LOST_ADVENTURER_MINIBOSS`, { name: `${name} Lost Adventurer`, island: 'dungeon', panorama: 'dungeon' });
}
Object.assign(cat.nodes, {
  'mob:TARANTULA_BROODFATHER_4_BOSS': { id: 'mob:TARANTULA_BROODFATHER_4_BOSS', kind: 'mob', panorama: 'combat_1' },
  'mob:ARACHNE_BOSS': { id: 'mob:ARACHNE_BOSS', kind: 'mob', panorama: 'combat_1' },
  'mob:WIKI_REDSTONE_WARRIOR': { id: 'mob:WIKI_REDSTONE_WARRIOR', kind: 'mob', island: 'dungeon', panorama: 'dungeon' }, // Young Dragon Fragment
});
setCatalog(cat);

const player = (mode, sets = []) => ({
  gameMode: mode, purse: 1e6, skills: { combat: { name: 'Combat', level: 25 } }, slayers: {}, pets: [],
  dungeons: { selectedClass: null, catacombs: { level: 0 }, classes: {}, floors: {}, masterFloors: {} },
  inv: { inventory: [], armor: sets.flatMap(s => SLOTS.map(sl => ({ id: `${s}_${sl}`, name: cat.items[`${s}_${sl}`].name, count: 1, lore: [] }))), equipment: [], wardrobeSets: [] },
});
const ctxOf = (mode, sets) => makeCtx(player(mode, sets), null, null, { price: () => 0, itemName: id => cat.items[id]?.name });
const starter = GEAR_LADDERS.ladders.find(l => l.id === 'starter-armor');
const step = (mode, sets) => { let s = null; ladderRules(ctxOf(mode, sets), x => { s = x; }, { ladders: [starter] }); return s; };

test('способы получения: материалы и боссы Slayer своего острова открыты', () => {
  // Cobblestone — из генератора, Seeds — с грядки в Garden, а место в справочнике — другой остров: способ «на своём острове» даёт
  // одно правило — коллекции Stranded (feature-facts modeAccess.island.collections, catalog/modes ownWay), а находка на Hub
  // так и остаётся закрытой — иначе вид назвал бы игроку Stranded место, куда ему не попасть
  assert.ok(ownWay('COBBLESTONE', 'island', cat));
  assert.ok(ownWay('SEEDS', 'island', cat));
  assert.equal(ownWay('COBBLESTONE', 'ironman', cat), null, 'вне Stranded своего правила нет');
  assert.equal(sourceOpen({ kind: 'found', where: 'hub', output: 'COBBLESTONE' }, cat, 'island'), false);
  assert.equal(sourceOpen({ kind: 'found', where: 'combat_3', output: 'ENDER_STONE' }, cat, 'island'), false);
  // боссов Slayer бьют дома (Maddox — через Island NPCs), а Arachne живёт только в Spider's Den
  assert.equal(sourceOpen({ kind: 'drop', by: 'TARANTULA_BROODFATHER_4_BOSS' }, cat, 'island'), true);
  assert.equal(sourceOpen({ kind: 'drop', by: 'ARACHNE_BOSS' }, cat, 'island'), false);
});

test('первая броня: на Stranded — Hardened Diamond Armor, а сет дракона из The End не обещается', () => {
  const s = step('island');
  assert.match(s.title, /начни с Hardened Diamond Armor/);
  assert.doesNotMatch(JSON.stringify(s), /Dragon/);
  assert.equal(step('island', ['HARDENED_DIAMOND']), null, 'дальше открытых ступеней нет');
  assert.match(step('ironman', ['HARDENED_DIAMOND']).title, /Hardened Diamond Armor → .*Dragon Armor/);
});

test('карта пути: лестница, дальше которой режим не пускает, пройдена', () => {
  const node = mode => buildMap(ctxOf(mode, ['HARDENED_DIAMOND'])).branches.find(b => b.id === 'gear').nodes.find(n => n.id === 'ladder:starter-armor');
  assert.deepEqual([node('island').status, node('ironman').status], ['done', 'current']);
  assert.doesNotMatch(node('island').detail, /→/);
  const up = mode => { const ctx = ctxOf(mode, ['HARDENED_DIAMOND']), l = classLadder(ctx, starter); return openAbove(ctx, l, ladderState(ctx, l).best); };
  assert.equal(up('island'), -1);
  assert.ok(up('ironman') > 0);
});
