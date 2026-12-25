// Индекс «Как получить» из справочника (catalog/obtain-index.js) даёт те же записи, что сырая база NEU (indexNeu):
// рецепты, кузница, магазины NPC, обмен, Kat, дроп мобов (уровни, количество, сундуки).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexNeu, reqRu } from '../src/analysis/obtain.js';
import { recipeReq, recipeText } from '../src/items-ru/lib/glossary.js';
import { indexFromCatalog, mainDrop, chanceNum } from '../src/catalog/obtain-index.js';
import { neuSources } from '../src/catalog/sources/neu.js';
import { buildObtainGuide, selfRecipe } from '../src/analysis/obtain.js';
import { isRepair, obtainmentText } from '../src/catalog/neu-fixes.js';
import { obtainHint } from '../src/lib/npc-shop.js';
import { setCatalog } from '../src/plan/catalog-link.js';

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

test('сундуки боссов Catacombs: все варианты, F и M отдельно, шанс без бонусов и с максимальными не смешиваются', () => {
  const prov = { site: 'hypixelskyblock.minecraft.wiki', table: 'catacombs_loot', dataAt: 1, verifiedAt: '2026-12-15', builtAt: 2 };
  const chests = floor => [
    { chest: 'Obsidian Chest', coins: 1250000, chance: floor === 'F' ? 0.043757 : 0.06699, chanceMax: floor === 'F' ? 0.064354 : 0.09 },
    { chest: 'Emerald Chest', coins: 1100000, chance: 0.014085, chanceMax: 0.024051 },
  ];
  const cat = {
    nodes: { 'mob:BONZO_BOSS': { id: 'mob:BONZO_BOSS', name: 'Bonzo', level: null, coins: 0, panorama: 'dungeon' } },
    sources: Object.fromEntries(['F', 'M'].map(f => [f, { kind: 'dungeon_chest', output: 'BONZO_MASK', count: 1, where: `floor:${f}1`, by: 'BONZO_BOSS', chests: chests(f), chest: 'Obsidian Chest', coins: 1250000, chance: chests(f)[0].chance, from: 'wiki', prov }])),
  };
  const list = indexFromCatalog(cat).drops.get('BONZO_MASK');
  assert.equal(list.length, 2);
  const [f, m] = list;
  assert.equal(f.name, 'Bonzo'); assert.equal(m.name, 'Bonzo (Master Mode)');
  assert.equal(f.chests.length, 2); assert.equal(m.chests.length, 2);
  assert.equal(f.chests[0].chance, 0.043757); assert.equal(f.chests[0].chanceMax, 0.064354);
  assert.notEqual(f.chests[0].chance, f.chests[0].chanceMax);
  assert.equal(f.prov.table, 'catacombs_loot');
});

// ---------- сценарии: «Как получить» с индексом из справочника и без него дают одно и то же ----------
const items2 = new Map(Object.entries({
  ...Object.fromEntries([...items]),
  TWO_WAYS: { id: 'TWO_WAYS', name: 'Two Ways', recipes: [
    { type: 'crafting', A1: 'IRON_INGOT:1', A2: '', A3: '', B1: '', B2: '', B3: '', C1: '', C2: '', C3: '' },
    { type: 'crafting', A1: 'GOLD_INGOT:1', A2: '', A3: '', B1: '', B2: '', B3: '', C1: '', C2: '', C3: '' },
  ] },
  SHARED_TOP: { id: 'SHARED_TOP', name: 'Shared Top', recipe: { A1: 'MID_A:1', A2: 'MID_B:1', A3: '', B1: '', B2: '', B3: '', C1: '', C2: '', C3: '' }, recipes: [] },
  MID_A: { id: 'MID_A', name: 'Mid A', recipe: { A1: 'IRON_INGOT:3', A2: '', A3: '', B1: '', B2: '', B3: '', C1: '', C2: '', C3: '' }, recipes: [] },
  MID_B: { id: 'MID_B', name: 'Mid B', recipe: { A1: 'IRON_INGOT:3', A2: '', A3: '', B1: '', B2: '', B3: '', C1: '', C2: '', C3: '' }, recipes: [] },
  FROG: { id: 'FROG', name: 'Frog', recipes: [{ type: 'trade', result: 'FROG:1', cost: 'IRON_INGOT:2' }] },
}));
const priced = id => ({ IRON_INGOT: { price: 10, market: 'bazaar' }, GOLD_INGOT: { price: 50, market: 'bazaar' } })[id] || null;
const modes = {
  normal: { buy: priced, darkAuction: true },
  ironman: { buy: priced, noMarket: true, darkAuction: true },
  stranded: { buy: priced, noMarket: true, darkAuction: false },
  bingo: { buy: priced, noMarket: true, darkAuction: false },
  noPrices: { buy: () => null },
  profile: { buy: priced, member: { inv: { sacks: { IRON_INGOT: 4 } } } },
};
const guide = (id, extra) => buildObtainGuide(id, { items: items2, constants: {}, collections: new Map(), ...extra });
const miniCat2 = () => { const { sources, mobs } = neuSources(items2); const nodes = {}; for (const [id, m] of mobs) nodes[`mob:${id}`] = { id: `mob:${id}`, name: m.name, level: m.level, coins: m.coins, panorama: m.panorama }; return { sources: Object.fromEntries(sources.map((s, i) => [i, s])), nodes }; };

test('режимы и сценарии: справочник и сырой NEU дают одинаковые способы', () => {
  const ids = [...items2.keys()];
  for (const [name, ctx] of Object.entries(modes)) {
    setCatalog(null);
    const old = Object.fromEntries(ids.map(i => [i, norm(guide(i, ctx).methods.map(m => [m.kind, m.title, m.total, m.chance, m.fromStock]))]));
    setCatalog(miniCat2());
    for (const i of ids) assert.equal(norm(guide(i, ctx).methods.map(m => [m.kind, m.title, m.total, m.chance, m.fromStock])), old[i], `${name} ${i}`);
  }
  setCatalog(null);
});

test('режимы: без рынка у Stranded/Bingo нет Bazaar и Dark Auction, обмен у торговца остаётся', () => {
  setCatalog(miniCat2());
  const kinds = ctx => guide('IRON_INGOT', ctx).methods.map(m => m.kind);
  assert.ok(kinds(modes.normal).includes('market'));
  for (const m of ['ironman', 'stranded', 'bingo']) assert.ok(!kinds(modes[m]).includes('market'), m);
  assert.ok(guide('FROG', modes.stranded).methods.some(m => m.kind === 'trade'));
  setCatalog(null);
});

test('несколько рецептов одного предмета и отсутствующие цены', () => {
  setCatalog(miniCat2());
  const two = guide('TWO_WAYS', modes.normal).methods.filter(m => m.kind === 'craft');
  assert.equal(two.length, 2);
  assert.deepEqual(two.map(m => m.total).sort((a, b) => a - b), [10, 50]);
  const none = guide('TWO_WAYS', modes.noPrices).methods.filter(m => m.kind === 'craft');
  assert.equal(none.length, 2);
  assert.ok(none.every(m => m.total == null));
  setCatalog(null);
});

test('общие ингредиенты: запас в мешках тратится один раз на всё дерево', () => {
  setCatalog(miniCat2());
  const craft = guide('SHARED_TOP', modes.profile).methods.find(m => m.kind === 'craft');
  const haveIron = n => (n.id === 'IRON_INGOT' ? n.have || 0 : 0) + (n.children || []).reduce((s, c) => s + haveIron(c), 0);
  assert.equal(craft.steps.find(s => s.tree).tree.reduce((s, n) => s + haveIron(n), 0), 4);
  setCatalog(null);
});

test('босс Catacombs: все этажи и режимы остаются в списке (раньше .slice(0, 5) резал), этаж и режим — отдельными полями', () => {
  const bosses = ['BONZO_BOSS', 'SCARF_BOSS', 'PROFESSOR_BOSS'];
  const its = { PRIZE: { id: 'PRIZE', name: 'Prize', recipes: [] }, ...Object.fromEntries(bosses.map(b => [b, { id: b, name: b, recipes: [
    { type: 'drops', name: `§c${b}`, panorama: 'dungeon', drops: [{ id: 'PRIZE', chance: '2%', extra: ['§7Found in: §fObsidian Chest'] }] },
    { type: 'drops', name: `§c${b} (Master Mode)`, panorama: 'dungeon', drops: [{ id: 'PRIZE', chance: '3%', extra: ['§7Found in: §fObsidian Chest'] }] },
  ] }])) };
  const g = buildObtainGuide('PRIZE', { items: new Map(Object.entries(its)), constants: {}, collections: new Map(), buy: () => null });
  const drops = g.methods.filter(m => m.kind === 'drop');
  assert.equal(drops.length, 6);
  assert.deepEqual(drops.map(m => `${m.mode}${m.floor}`).sort(), ['F1', 'F2', 'F3', 'M1', 'M2', 'M3']);
});

test('цена сундука: неизвестная — null («нет данных»), подтверждённый ноль — 0; даты выгрузки, сверки и сборки раздельно', async () => {
  const { costOf } = await import('../src/catalog/sources/wiki.js');
  assert.equal(costOf('1,250,000'), 1250000);
  assert.equal(costOf('0'), 0);
  assert.equal(costOf(undefined), null);
  assert.equal(costOf(''), null);
  assert.equal(costOf('—'), null);
  const { buildCatalog } = await import('../src/catalog/build.js');
  const row = (cost, extra = {}) => ({ entry: "Bonzo's Mask", json: JSON.stringify({ chest: 'Obsidian', ...(cost == null ? {} : { cost }), floor: '1', master_mode: false, average_chance_no_bonuses: '4.3757%', average_chance_max_bonuses: '6.4354%', ...extra }) });
  const cat = buildCatalog({ hypixel: { items: [{ id: 'BONZO_MASK', name: "Bonzo's Mask", material: 'LEATHER_HELMET', tier: 'EPIC' }] }, wiki: { loadedAt: 1000, data: { catacombs_loot: [row(undefined)] } }, now: 5000 });
  const s = Object.values(cat.sources).find(x => x.kind === 'dungeon_chest');
  assert.ok(s, 'источник сундука собран');
  assert.equal(s.chests[0].coins, null);
  assert.equal(s.prov.dataAt, 1000);
  assert.equal(s.prov.builtAt, 5000);
  assert.equal(s.prov.verifiedAt, null); // этой записи в verification.json нет — сверкой не считается, пересборка тоже
  assert.notEqual(s.prov.verifiedAt, s.prov.builtAt);
});

test('сверка привязана к значениям: изменилось число — отметка «сверено» у записи пропадает', async () => {
  const { chestRowKey, chestRowHash, verifiedAtFor } = await import('../src/catalog/verify.js');
  const src = { output: 'BONZO_MASK', where: 'floor:F1', chests: [{ chest: 'Obsidian Chest', coins: 1250000, chance: 0.043757, chanceMax: 0.064354 }, { chest: 'Emerald Chest', coins: 1100000, chance: 0.014085, chanceMax: 0.024051 }] };
  const V = { verifiedAt: '2026-12-15', rows: { [chestRowKey(src)]: chestRowHash(src) } };
  assert.equal(verifiedAtFor(V, src), '2026-12-15');
  // порядок сундуков не важен
  assert.equal(verifiedAtFor(V, { ...src, chests: [...src.chests].reverse() }), '2026-12-15');
  // вики поменяла шанс, цену, максимум или добавила сундук — запись больше не считается сверенной
  for (const edit of [c => { c[0].chance = 0.05; }, c => { c[0].coins = 1; }, c => { c[1].chanceMax = 0.03; }, c => c.push({ chest: 'Gold Chest', coins: 1, chance: 0.1, chanceMax: 0.1 })]) {
    const chests = JSON.parse(JSON.stringify(src.chests)); edit(chests);
    assert.equal(verifiedAtFor(V, { ...src, chests }), null);
  }
  assert.equal(verifiedAtFor(V, { ...src, where: 'floor:M1' }), null); // другой этаж не проверялся
  assert.equal(verifiedAtFor(null, src), null);
});

test('среднее число попыток: при 67,9178% — 1,47, а не 1; от десяти — целое', () => {
  const its = { PRIZE: { id: 'PRIZE', name: 'Prize', recipes: [] }, MOB_MONSTER: { id: 'MOB_MONSTER', name: 'Mob', recipes: [{ type: 'drops', name: '§aMob', level: 1, panorama: 'hub', drops: [{ id: 'PRIZE', chance: '67.9178%' }] }] },
    RARE: { id: 'RARE', name: 'Rare', recipes: [] }, RARE_MONSTER: { id: 'RARE_MONSTER', name: 'Mob2', recipes: [{ type: 'drops', name: '§aMob2', level: 1, panorama: 'hub', drops: [{ id: 'RARE', chance: '6.699%' }] }] } };
  const text = id => buildObtainGuide(id, { items: new Map(Object.entries(its)), constants: {}, collections: new Map(), buy: () => null }).methods.find(m => m.kind === 'drop').steps.map(s => s.text).join(' ');
  assert.match(text('PRIZE'), /~1,47 убийства/);
  assert.match(text('RARE'), /~15 убийств/);
});

test('какой дроп назвать одной строкой: младший тир босса Slayer, потом шанс, потом моб слабее', () => {
  assert.deepEqual([chanceNum('0,4%'), chanceNum('100% (Combat 5)'), chanceNum('RNG'), chanceNum(null)], [0.4, 100, null, null]);
  const flesh = [{ name: 'Atoned Champion', mob: 'ATONED_CHAMPION_MONSTER', chance: '100%', level: 1 }, { name: 'Revenant Horror V', mob: 'REVENANT_HORROR_5_BOSS', chance: '100%', level: 0 }, { name: 'Revenant Horror I', mob: 'REVENANT_HORROR_1_BOSS', chance: '100%', level: 0 }];
  assert.equal(mainDrop(flesh).name, 'Revenant Horror I');
  assert.equal(mainDrop([{ name: 'A', chance: '1%', level: 1 }, { name: 'B', chance: '50%', level: 40 }]).name, 'B');
  assert.equal(mainDrop([{ name: 'A', chance: '50%', level: 40 }, { name: 'B', chance: '50%', level: 5 }, { name: 'C' }]).name, 'B');
  assert.deepEqual([mainDrop([]), mainDrop(undefined)], [null, null]);
  assert.equal(flesh[0].name, 'Atoned Champion', 'список не переставляется');
});

test('починка — не способ получить вещь с нуля: Piggy Bank делают из 40 Enchanted Raw Porkchop, а не из Broken Piggy Bank', () => {
  const grid = (...cells) => Object.fromEntries(['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3'].map((k, i) => [k, cells[i] || '']));
  const fix = { type: 'crafting', ...grid('BROKEN_PIGGY_BANK:1', 'ENCHANTED_PORK:8') }, make = { type: 'crafting', ...grid('ENCHANTED_PORK:8', 'ENCHANTED_PORK:8', 'ENCHANTED_PORK:8', 'ENCHANTED_PORK:8', 'CHEST:1', 'ENCHANTED_PORK:8') };
  const base = new Map([['PIGGY_BANK', { id: 'PIGGY_BANK', name: 'Piggy Bank', recipes: [fix, make] }], ['BROKEN_PIGGY_BANK', { id: 'BROKEN_PIGGY_BANK', name: 'Broken Piggy Bank', recipes: [] }],
    ['ENCHANTED_PORK', { id: 'ENCHANTED_PORK', name: 'Enchanted Raw Porkchop', recipes: [] }], ['CHEST', { id: 'CHEST', name: 'Chest', recipes: [] }]]);
  const first = l => l[0].inputs.map(i => i.id).sort();
  assert.deepEqual(first(neuSources(base).sources.filter(s => s.kind === 'craft')), ['CHEST', 'ENCHANTED_PORK']);
  assert.deepEqual(first(indexNeu(base).craft.get('PIGGY_BANK')), ['CHEST', 'ENCHANTED_PORK']);
  assert.equal(neuSources(base).sources.filter(s => s.kind === 'craft').length, 2, 'рецепт починки остаётся');
  assert.deepEqual([isRepair('PIGGY_BANK', [{ id: 'BROKEN_PIGGY_BANK' }]), isRepair('PIGGY_BANK', [{ id: 'CHEST' }]), isRepair('CHEST', [{ id: 'BROKEN_PIGGY_BANK' }])], [true, false, false]);
  assert.equal(selfRecipe('PIGGY_BANK', { inputs: [{ id: 'BROKEN_PIGGY_BANK', count: 1 }] }), true);
  assert.equal(obtainHint(base, 'PIGGY_BANK').text, 'скрафтить: Enchanted Raw Porkchop ×40, Chest ×1');
  assert.equal(obtainmentText('BROKEN_PIGGY_BANK', 'Can be fixed using Enchanted Pork.'), null);
});

test('требование рецепта: уровень Slayer, который NEU пишет только полем slayer_req', () => {
  assert.equal(recipeReq('', 'EMAN_1'), 'Enderman Slayer 1'); // Voidwalker Katana
  assert.equal(recipeReq('Requires: Spider II', 'ZOMBIE_5'), 'Spider II & Zombie Slayer 5');
  assert.equal(recipeReq('Requires: Wolf Slayer 6', 'WOLF_7'), 'Wolf Slayer 6'); // в тексте игры новее (Ethologist Talisman)
  assert.equal(recipeReq('Requires: Blaze Slayer III', 'BLAZE_3'), 'Blaze Slayer 3'); // Inferno Minion: один уровень, а не два
  assert.equal(recipeReq('Requires: Ender Pearl VII', null), 'Ender Pearl VII');
  assert.equal(recipeReq('', null), '');
  assert.equal(recipeText({ crafttext: '§cRequires: Wheat I' }), 'Requires: Wheat I'); // текст игры не переписываем
  assert.equal(recipeText({ slayer_req: 'EMAN_1' }), 'Requires: Enderman Slayer 1');
  assert.equal(recipeText({}), '');
  assert.equal(reqRu('', 'EMAN_1'), 'Enderman Slayer 1'); // раньше выходило «Eman Slayer 1»
});
