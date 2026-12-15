// Индекс «Как получить» из справочника (catalog/obtain-index.js) даёт те же записи, что сырая база NEU (indexNeu):
// рецепты, кузница, магазины NPC, обмен, Kat, дроп мобов (уровни, количество, сундуки).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexNeu } from '../src/analysis/obtain.js';
import { indexFromCatalog } from '../src/catalog/obtain-index.js';
import { neuSources } from '../src/catalog/sources/neu.js';

const items = new Map(Object.entries({
  IRON_INGOT: { id: 'IRON_INGOT', name: 'Iron Ingot', recipes: [] },
  GOLD_INGOT: { id: 'GOLD_INGOT', name: 'Gold Ingot', recipes: [] },
  ENCHANTED_IRON: { id: 'ENCHANTED_IRON', name: 'Enchanted Iron', recipe: { A1: 'IRON_INGOT:32', A2: 'IRON_INGOT:32', A3: 'IRON_INGOT:32', B1: 'IRON_INGOT:32', B2: 'IRON_INGOT:32', B3: '', C1: '', C2: '', C3: '' }, recipes: [] },
  REFINED: {
    id: 'REFINED', name: 'Refined', crafttext: 'Requires Mining 10',
    recipes: [{ type: 'forge', inputs: ['ENCHANTED_IRON:2', 'SKYBLOCK_COIN:5000', 'GOLD_INGOT:3'], duration: 3600, count: 1 }],
  },
  BLAZE_THING: { id: 'BLAZE_THING', name: 'Blaze Thing', slayer_req: 'BLAZE_4', recipes: [{ type: 'crafting', A1: 'GOLD_INGOT:5', A2: 'GOLD_INGOT:5', A3: '', B1: '', B2: '', B3: '', C1: '', C2: '', C3: '' }] },
  SHOP_NPC: { id: 'SHOP_NPC', name: 'Shop', island: 'hub', x: 1, y: 2, z: 3, recipes: [
    { type: 'npc_shop', result: 'IRON_INGOT:2', cost: ['SKYBLOCK_COIN:100', 'GOLD_INGOT:1'] },
    { type: 'trade', result: 'GOLD_INGOT:1', cost: 'IRON_INGOT:4' },
  ] },
  KAT_UP: { id: 'KAT_UP', name: 'Kat', recipes: [{ type: 'katgrade', input: 'IRON_INGOT', output: 'GOLD_INGOT', coins: 1000, time: 600, items: ['ENCHANTED_IRON:1'] }] },
  GOBLIN_MONSTER: { id: 'GOBLIN_MONSTER', name: 'Goblin', info: ['https://hypixelskyblock.minecraft.wiki/w/Goblin'], recipes: [
    { type: 'drops', name: '§aGoblin', level: 10, coins: 5, panorama: 'mining_1', drops: [{ id: 'IRON_INGOT', chance: '50%' }, { id: 'GOLD_INGOT:3', chance: '.5% per Kill', extra: ['§eDrop Count: §7x1-2'] }] },
    { type: 'drops', name: '§aGoblin', level: 20, coins: 5, panorama: 'mining_1', drops: [{ id: 'IRON_INGOT', chance: '50%' }] },
  ] },
}));

/** Справочник из тех же источников, как его собирает build.js: одинаковые записи — одна, уровни собраны в levels */
function miniCatalog() {
  const { sources, mobs } = neuSources(items);
  const out = {}, seen = new Map();
  for (const s of sources) {
    const k = JSON.stringify([s.kind, s.output, s.by, s.count, s.chance, s.coins, s.where, s.inputs, s.amount, s.extra]);
    if (seen.has(k)) { const f = seen.get(k); if (f.kind === 'drop' && s.level) f.levels = [...new Set([...(f.levels || [f.level].filter(Boolean)), s.level])].sort((a, b) => a - b); continue; }
    seen.set(k, s); out[`${s.kind}:${s.output}:${Object.keys(out).length}`] = s;
  }
  const nodes = {};
  for (const [id, m] of mobs) nodes[`mob:${id}`] = { id: `mob:${id}`, name: m.name, level: m.level, coins: m.coins, panorama: m.panorama };
  return { sources: out, nodes };
}

const sortKeys = v => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])])) : v;
const norm = v => JSON.stringify(sortKeys(v));
const sorted = l => (l || []).map(norm).sort();

test('индекс из справочника = indexNeu: craft, forge, npc, kat, trade', () => {
  const A = indexNeu(items), B = indexFromCatalog(miniCatalog());
  for (const k of ['craft', 'forge', 'npc', 'kat', 'trade']) {
    assert.deepEqual([...B[k].keys()].sort(), [...A[k].keys()].sort(), k);
    for (const [out, list] of A[k]) {
      // сетка рецепта: в справочнике нет служебных count/overrideOutputId (их никто не читает)
      // в разобранной базе NEU crafttext и slayer_req всегда заданы; в мини-наборе их нет — приводим к тому же виду
      const strip = r => (k === 'craft' ? { ...r, crafttext: r.crafttext || '', slayerReq: r.slayerReq || null, grid: Object.fromEntries(Object.entries(r.grid).filter(([g]) => /^[A-C][1-3]$|^type$/.test(g))) } : r);
      assert.deepEqual(sorted(B[k].get(out).map(strip)), sorted(list.map(strip)), `${k} ${out}`);
    }
  }
});

test('индекс из справочника = indexNeu: дроп (уровни, количество, шанс «за килл»)', () => {
  const A = indexNeu(items), B = indexFromCatalog(miniCatalog());
  assert.deepEqual([...B.drops.keys()].sort(), [...A.drops.keys()].sort());
  for (const [out, list] of A.drops) assert.deepEqual(sorted(B.drops.get(out)), sorted(list), out);
  assert.deepEqual(B.drops.get('GOLD_INGOT')[0].amount, { min: 1, max: 2 });
  assert.equal(B.drops.get('IRON_INGOT').length, 2); // два уровня моба — две записи, как раньше
});

test('индекс запоминается на справочник и пуст без справочника', () => {
  const cat = miniCatalog();
  assert.equal(indexFromCatalog(cat), indexFromCatalog(cat));
  assert.equal(indexFromCatalog(null), null);
});
