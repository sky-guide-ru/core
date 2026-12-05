import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guideCtx, buildGuide } from '../src/guides/index.js';
import { forGear, forState, logsAt, TREES, FORAGING_CAP, treesView, axesView, armorView, shopView, giftDropRows, giftDropsView, shardsView, levelsView, logMoneyView, npcName, plain } from '../src/guides/foraging-view.js';
import { huntTools, toolsView, levelsView as shardLevels, whereOf } from '../src/guides/hunting-view.js';
import { ownercatMember } from './fixtures/ownercat.js';

const req = n => [{ type: 'skill', node: `skill:foraging:${n}`, text: `Foraging ${n}` }];
const it = (id, name, kind = 'material', more = {}) => ({ id, name, kind, rarity: 'RARE', sources: [], labels: { branch: ['foraging'], stage: { from: 'early' }, upgradesTo: [] }, ...more });
const piece = (base, slot, s, f, lvl) => it(`${base}_${slot}`, `${base} ${slot}`, 'armor', { stats: { sweep: s, foraging_fortune: f }, requires: lvl ? req(lvl) : [] });
const set = (base, s, f, lvl) => Object.fromEntries(['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(x => [`${base}_${x}`, piece(base, x, s, f, lvl)]));
const frenzy = (per, max) => [{ kind: 'ability', name: 'Frenzy', desc: `Gains 1 Sweep every ${per.toLocaleString('en-US')} Logs cut on Galatea. (max ${max})` }];
const CAT = {
  items: {
    FIG_AXE: it('FIG_AXE', 'Fig Hew', 'tool', { stats: { sweep: 15, foraging_fortune: 20 }, requires: req(12), abilities: frenzy(2000, 20), sources: ['craft:FIG_AXE'] }),
    FIGSTONE_AXE: it('FIGSTONE_AXE', 'Figstone Splitter', 'tool', { stats: { sweep: 25, foraging_fortune: 35 }, requires: req(15), abilities: frenzy(10000, 20) }),
    JUNGLE_AXE: it('JUNGLE_AXE', 'Spruce Axe', 'tool', { stats: { sweep: 4 } }),
    FULL_TREE_AXE: it('FULL_TREE_AXE', 'Full-Tree Axe', 'tool', { rarity: 'UNOBTAINABLE', stats: { sweep: 500 } }),
    ...set('CANOPY', 6, 0, 12), ...set('FIG', 10, 30, 15),
    MANGROVE_LOCKET: it('MANGROVE_LOCKET', 'Mangrove Locket', 'equipment', { slot: 'necklace', stats: { sweep: 1, foraging_fortune: 5 }, requires: req(12) }),
    ENCHANTED_FIG_LOG: it('ENCHANTED_FIG_LOG', 'Enchanted Fig Log'), FIGSTONE: it('FIGSTONE', 'Figstone'), FIG_LOG: it('FIG_LOG', 'Fig Log'),
    AGATHA_COUPON: it('AGATHA_COUPON', 'Agatha\'s Coupon'),
    MOONGLADE_TALISMAN: it('MOONGLADE_TALISMAN', 'Moonglade Talisman', 'accessory'), MOONGLADE_RING: it('MOONGLADE_RING', 'Moonglade Ring', 'accessory'),
    SMALL_FROG_TREAT: it('SMALL_FROG_TREAT', 'Small Frog Treat'), MEDIUM_FROG_TREAT: it('MEDIUM_FROG_TREAT', 'Medium Frog Treat'),
    TENDER_WOOD: it('TENDER_WOOD', 'Tender Wood'), SKYBLOCK_FOREST_WHISPERS: it('SKYBLOCK_FOREST_WHISPERS', 'Forest Whispers'), STRETCHING_STICKS: it('STRETCHING_STICKS', 'Stretching Sticks'),
    'ATTRIBUTE_SHARD_FIG_SHARPENING;1': it('ATTRIBUTE_SHARD_FIG_SHARPENING;1', 'Crow Shard', 'shard', { rarity: 'COMMON', effects: ['Fig Sharpening I Grants +5 Sweep towards Fig Trees.'], sources: ['shop:crow', 'fusion:crow'], labels: { branch: ['hunting'], stage: { from: 'early' } } }),
    'ATTRIBUTE_SHARD_UNDEAD;1': it('ATTRIBUTE_SHARD_UNDEAD;1', 'Zombie Shard', 'shard', { rarity: 'COMMON', effects: ['Undead I Grants +4 Defense.'], sources: ['hunt:z', 'hunt:z2'], labels: { branch: ['hunting'], stage: { from: 'early' } } }),
    ABYSMAL_LASSO: it('ABYSMAL_LASSO', 'Abysmal Lasso', 'tool', { rarity: 'COMMON', labels: { branch: ['hunting'], stage: { from: 'early' } } }),
    VINERIP_LASSO: it('VINERIP_LASSO', 'Vinerip Lasso', 'tool', { rarity: 'UNCOMMON', craftReqText: 'Requires: Vinesap II', labels: { branch: ['hunting'], stage: { from: 'early' } } }),
    EXALTED_LUSHLILAC_BONBON: it('EXALTED_LUSHLILAC_BONBON', 'Exalted Lushlilac Bonbon', 'salt', { rarity: 'COMMON' }), LUSHLILAC: it('LUSHLILAC', 'Lushlilac', 'salt', { rarity: 'UNCOMMON' }),
  },
  nodes: {},
  edges: [{ from: 'skill:foraging:12', to: 'item:FIG_AXE', type: 'requires' }, { from: 'skill:foraging:15', to: 'item:FIGSTONE_AXE', type: 'requires' }],
  sources: {
    'craft:FIG_AXE': { id: 'craft:FIG_AXE', kind: 'craft', output: 'FIG_AXE', inputs: [{ id: 'ENCHANTED_FIG_LOG', count: 30 }, { id: 'STRETCHING_STICKS', count: 8 }] },
    'shop:crow': { id: 'shop:crow', kind: 'npc_shop', output: 'ATTRIBUTE_SHARD_FIG_SHARPENING;1', by: 'AGATHA_NPC', coins: 0, inputs: [{ id: 'AGATHA_COUPON', count: 15 }] },
    'fusion:crow': { id: 'fusion:crow', kind: 'fusion', output: 'ATTRIBUTE_SHARD_FIG_SHARPENING;1', inputs: [] },
    'shop:t1': { id: 'shop:t1', kind: 'npc_shop', output: 'MOONGLADE_TALISMAN', by: 'AGATHA_NPC', coins: 0, inputs: [{ id: 'AGATHA_COUPON', count: 30 }] },
    'shop:t2': { id: 'shop:t2', kind: 'npc_shop', output: 'MOONGLADE_RING', by: 'AGATHA_NPC', coins: 0, inputs: [{ id: 'AGATHA_COUPON', count: 30 }, { id: 'MOONGLADE_TALISMAN', count: 1 }] },
    'shop:f1': { id: 'shop:f1', kind: 'npc_shop', output: 'SMALL_FROG_TREAT', by: 'AGATHA_NPC', coins: 0, inputs: [{ id: 'AGATHA_COUPON', count: 30 }] },
    'shop:f2': { id: 'shop:f2', kind: 'npc_shop', output: 'MEDIUM_FROG_TREAT', by: 'AGATHA_NPC', coins: 0, inputs: [{ id: 'AGATHA_COUPON', count: 40 }] },
    'g:1': { id: 'g:1', kind: 'drop', output: 'TENDER_WOOD', by: 'SKYBLOCK_FIG_TREE_GIFTS', chance: 1, count: 1 },
    'g:2': { id: 'g:2', kind: 'drop', output: 'SKYBLOCK_FOREST_WHISPERS', by: 'SKYBLOCK_FIG_TREE_GIFTS', chance: 1, count: 20 },
    'g:3': { id: 'g:3', kind: 'drop', output: 'SKYBLOCK_FOREST_WHISPERS', by: 'SKYBLOCK_FIG_TREE_GIFTS', chance: 1, count: 40 },
    'g:4': { id: 'g:4', kind: 'drop', output: 'STRETCHING_STICKS', by: 'SKYBLOCK_FIG_TREE_GIFTS', chance: 0.1, count: 1 },
    'hunt:z': { id: 'hunt:z', kind: 'hunt', output: 'ATTRIBUTE_SHARD_UNDEAD;1', method: 'kill', mob: 'Zombie' },
    'hunt:z2': { id: 'hunt:z2', kind: 'hunt', output: 'ATTRIBUTE_SHARD_UNDEAD;1', method: 'huntrap', zone: 'Graveyard' },
  },
};
const PRICES = { ENCHANTED_FIG_LOG: 1600, FIGSTONE: 300_000 };
function ctxOf({ prices = PRICES, patch = m => m, have = [] } = {}) {
  const m = patch(ownercatMember());
  const ctx = guideCtx(m, {}, { priceOf: id => prices[id] || 0, catalog: CAT });
  if (have.length) { const old = ctx.has; ctx.has = id => have.includes(id) || old(id); }
  return { ctx, m };
}

test('Foraging: топоры, комплекты и Equipment берутся из справочника', () => {
  const g = forGear(CAT);
  assert.deepEqual(g.main.map(a => a.id), ['FIG_AXE', 'FIGSTONE_AXE'], 'топоры с Frenzy цепочкой, без недоступных');
  assert.deepEqual(g.side.map(a => a.id), ['JUNGLE_AXE']);
  assert.deepEqual(g.main[0].frenzy, { name: 'Frenzy', per: 2000, max: 20 });
  assert.equal(g.main[1].req, 15);
  assert.deepEqual(g.sets.map(s => [s.base, s.sweep, s.fortune, s.req]), [['CANOPY', 24, 0, 12], ['FIG', 40, 120, 15]]);
  assert.equal(g.equip[0].slot, 'necklace');
});

test('Foraging: пороги Sweep по деревьям и кап 57', () => {
  const [fig, mangrove, helix] = TREES;
  assert.equal(FORAGING_CAP, 57);
  assert.equal(logsAt(6, fig), 0);
  assert.equal(logsAt(7, fig), 1);
  assert.equal(logsAt(62, fig), 10);
  assert.equal(logsAt(5000, fig), 20);
  assert.equal(logsAt(90, mangrove), 5);
  assert.equal(logsAt(149, helix), 0);
  for (const t of TREES) assert.equal(t.need.length, 20);
});

test('Foraging: состояние игрока считает Sweep и Fortune по лучшим вещам', () => {
  const { ctx, m } = ctxOf({ have: ['FIG_AXE', 'JUNGLE_AXE', 'CANOPY_HELMET', 'FIG_HELMET', 'FIG_BOOTS', 'MANGROVE_LOCKET'], patch: mm => ({ ...mm, skills: { ...mm.skills, foraging: { level: 20 } } }) });
  const st = forState(m, ctx);
  assert.equal(st.axe.id, 'FIG_AXE');
  assert.equal(st.parts.armor.sweep, 20, 'две части Fig, Canopy на том же слоте не складывается');
  assert.equal(st.parts.armor.fortune, 60);
  assert.equal(st.parts.equip.sweep, 1);
  assert.equal(st.fortune >= 20 * 4 + 20 + 60 + 5, true);
  const tv = treesView(ctx, st);
  assert.equal(tv.items.length, 3);
  assert.match(tv.items[0].chip.text, /за удар/);
  const av = axesView(ctx, st);
  assert.equal(av.items[0].state, 'done');
  assert.equal(av.items[1].state, 'next');
  assert.equal(av.items[0].path.length, 2);
  const ar = armorView(ctx, st);
  assert.equal(ar.items[1].chip.text, '2/4');
});

test('Foraging: гость не видит личных отметок', () => {
  const { ctx, m } = ctxOf({ patch: mm => ({ ...mm, guest: true }) });
  const st = forState(m, ctx);
  assert.equal(st.guest, true);
  assert.equal(treesView(ctx, st).items.every(t => !t.chip && t.bar == null), true);
  assert.equal(axesView(ctx, st).items.every(t => !t.chip), true);
  assert.equal(buildGuide('foraging', m, {}, { priceOf: () => 0, catalog: CAT }).next.length, 0);
});

test('Foraging: лавка собирает ступени одной вещи в одну плитку', () => {
  const { ctx, m } = ctxOf();
  const v = shopView(ctx, forState(m, ctx), ['AGATHA_NPC']);
  const keys = v.items.map(t => t.key);
  assert.deepEqual(keys.sort(), ['ATTRIBUTE_SHARD_FIG_SHARPENING;1', 'MOONGLADE_TALISMAN', 'SMALL_FROG_TREAT']);
  const tal = v.items.find(t => t.key === 'MOONGLADE_TALISMAN');
  assert.deepEqual(tal.path.map(x => x.id), ['MOONGLADE_TALISMAN', 'MOONGLADE_RING']);
  assert.match(tal.value, /^30 \/ 30 × /);
  assert.match(v.items.find(t => t.key === 'SMALL_FROG_TREAT').value, /^30 \/ 40 × /);
  assert.equal(v.items[0].sub, 'Agatha');
  assert.equal(shopView(ctx, forState(m, ctx), ['NOBODY_NPC']), null);
  assert.equal(npcName(CAT, 'DAVID_HUNTERBOROUGH_NPC'), 'David Hunterborough');
});

test('Foraging: Tree Gift — одна строка на вещь с диапазоном, без Magic Find', () => {
  const rows = giftDropRows(CAT, TREES[0]);
  assert.equal(rows.length, 3);
  const wh = rows.find(r => r.id === 'SKYBLOCK_FOREST_WHISPERS');
  assert.deepEqual(wh.extra, ['Drop Count: x20-40']);
  const { ctx } = ctxOf();
  const v = giftDropsView(ctx, TREES[0]);
  assert.equal(v.noMf, true);
  assert.equal(v.items.find(i => i.id === 'SKYBLOCK_FOREST_WHISPERS').count, '20–40');
  assert.equal(giftDropsView(ctx, TREES[2]), null, 'нет строк в справочнике — блока нет');
});

test('Foraging: осколки выбираются по эффекту, уровни и деньги', () => {
  const { ctx, m } = ctxOf();
  const st = forState(m, ctx);
  const sv = shardsView(ctx, st);
  assert.deepEqual(sv.items.map(t => t.key), ['ATTRIBUTE_SHARD_FIG_SHARPENING;1'], 'осколок без Sweep и Fortune не попадает');
  assert.match(sv.items[0].facts[0][1], /Agatha: 15× Agatha's Coupon/);
  const lv = levelsView(ctx, st);
  assert.deepEqual(lv.items.filter(t => /^l\d/.test(t.key)).map(t => t.key), ['l12', 'l15']);
  assert.equal(lv.items.filter(t => /^cap/.test(t.key)).length, 7);
  const mv = logMoneyView(ctx);
  assert.equal(mv.items.length, 1);
  assert.match(mv.items[0].value, /10/);
  assert.match(mv.items[0].facts[2][1], /выгодна/);
  const iron = ctxOf({ patch: mm => ({ ...mm, gameMode: 'ironman' }) });
  assert.equal(logMoneyView(iron.ctx), null, 'Ironman: Bazaar закрыт');
  assert.equal(plain('Даёт +5 ∮ Sweep'), 'Даёт +5 Sweep');
});

test('Hunting: инструменты семействами из справочника, соли по порядку', () => {
  const fams = huntTools(CAT);
  assert.deepEqual(fams.map(f => f.key), ['lasso', 'salt']);
  assert.deepEqual(fams[0].ids, ['ABYSMAL_LASSO', 'VINERIP_LASSO']);
  assert.deepEqual(fams[1].ids, ['LUSHLILAC', 'EXALTED_LUSHLILAC_BONBON']);
  const { ctx } = ctxOf({ have: ['ABYSMAL_LASSO'] });
  const v = toolsView(ctx, {});
  assert.equal(v.items[0].chip.text.startsWith('1'), true);
  assert.equal(v.items[0].path[0].own, true);
  assert.equal(v.items[0].path[1].tag, 'Vinesap II');
  const guest = toolsView(ctx, { guest: true });
  assert.equal(guest.items.every(t => !t.chip), true);
});

test('Hunting: где взять осколок — справочник и рецепт фьюжна из вики', () => {
  const { ctx } = ctxOf();
  const z = whereOf(ctx, { id: 'ATTRIBUTE_SHARD_UNDEAD;1', shard: 'Zombie' });
  assert.equal(z.length, 2);
  assert.match(z[0], /Zombie/);
  assert.match(z[1], /Huntrap: Graveyard/);
  const newt = whereOf(ctx, { id: 'ATTRIBUTE_SHARD_X;1', shard: 'Newt' });
  assert.match(newt[0], /Axolotl/);
  const lv = shardLevels({ hl: 12 });
  assert.equal(lv.items.length, 5);
  assert.equal(lv.items[2].state, 'done');
  assert.equal(lv.items[3].state, undefined);
  assert.match(lv.items[0].value, /^96/);
});

test('Гайды Foraging и Hunting собираются со справочником и без него', () => {
  const m = ownercatMember();
  for (const id of ['foraging', 'hunting']) {
    const a = buildGuide(id, m, {}, { priceOf: () => 0, catalog: CAT });
    const b = buildGuide(id, m, {}, { priceOf: () => 0 });
    assert.equal(a.sections.length > 5 && b.sections.length > 5, true, id);
    assert.equal(a.sections.some(s => s.view), true, id);
    for (const s of a.sections) if (s.kind === 'table') assert.equal(Array.isArray(s.rows) && Array.isArray(s.columns), true, `${id}: ${s.title}`);
  }
});
