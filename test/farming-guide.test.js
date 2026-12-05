import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGuide, guideCtx } from '../src/guides/index.js';
import { farmState, farmArmorSets, unlockItems, notable, ffSourcesView, cropsView, armorView, farmLevelsView, jacobView } from '../src/guides/farming-view.js';
import { gardenLevelsView, plotsView, cropUpgradesView, visitorsView, composterView, pestKindsView, mutationsView, chipsView, idByName, PESTS } from '../src/guides/garden-view.js';

const lab = (stage, more = {}) => ({ stage: { from: stage }, branch: ['farming'], upgradesTo: [], path: { how: 'craft' }, ...more });
const piece = (base, slot, ff, req, stage, rarity) => ({ id: `${base}_${slot}`, name: `${base[0]}${base.slice(1).toLowerCase()} ${slot[0]}${slot.slice(1).toLowerCase()}`, kind: 'armor', rarity, stats: { farming_fortune: ff }, requires: [{ text: req }], labels: lab(stage), sources: [] });
const set = (base, ff, req, stage, rarity) => Object.fromEntries(['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => [`${base}_${s}`, piece(base, s, ff, req, stage, rarity)]));
const tool = (id, name, stage) => ({ id, name, kind: 'tool', rarity: 'RARE', labels: lab(stage), sources: [], requires: [] });
const CAT = {
  items: {
    ...set('FARM_SUIT', 5, 'Farming 3', 'novice', 'COMMON'),
    ...set('FERMENTO', 32.5, 'Farming 40', 'late', 'EPIC'),
    ...set('HELIANTHUS', 37.5, 'Farming 50', 'endgame', 'LEGENDARY'),
    SUNFLOWER_HEAD: { id: 'SUNFLOWER_HEAD', name: 'Sunflower Head', kind: 'armor', rarity: 'UNCOMMON', stats: { farming_fortune: 10 }, labels: lab('early') },
    THEORETICAL_HOE_WHEAT_1: tool('THEORETICAL_HOE_WHEAT_1', "Euclid's Wheat Sickle Mk. I", 'early'),
    THEORETICAL_HOE_WHEAT_3: tool('THEORETICAL_HOE_WHEAT_3', "Euclid's Wheat Sickle Mk. III", 'mid'),
    INFINI_VACUUM: { ...tool('INFINI_VACUUM', 'InfiniVacuum', 'early'), stats: { damage: 300 } },
    BEADY_EYES: { id: 'BEADY_EYES', name: 'Beady Eyes', kind: 'material', rarity: 'RARE', labels: lab('mid') },
    ASHWREATH: { id: 'ASHWREATH', name: 'Ashwreath', kind: 'mutation', rarity: 'COMMON', npcSell: 100, labels: lab('mid') },
    CINDERSHADE: { id: 'CINDERSHADE', name: 'Cindershade', kind: 'mutation', rarity: 'UNCOMMON', labels: lab('mid') },
    LONELILY: { id: 'LONELILY', name: 'Lonelily', kind: 'mutation', rarity: 'COMMON', labels: lab('mid') },
    NETHER_STALK: { id: 'NETHER_STALK', name: 'Nether Wart', kind: 'material', rarity: 'COMMON' },
    CROPSHOT_GARDEN_CHIP: { id: 'CROPSHOT_GARDEN_CHIP', name: 'Cropshot Chip', kind: 'garden_chip', rarity: 'RARE', sources: ['npc_shop:CROPSHOT_GARDEN_CHIP'], labels: lab('mid', { path: { how: 'npc_shop' } }) },
    QUICKDRAW_GARDEN_CHIP: { id: 'QUICKDRAW_GARDEN_CHIP', name: 'Quickdraw Chip', kind: 'garden_chip', rarity: 'RARE', sources: ['obtainment:QUICKDRAW_GARDEN_CHIP'], labels: lab('mid', { path: { how: 'fact' } }) },
    TUTORIAL_GARDEN_CHIP: { id: 'TUTORIAL_GARDEN_CHIP', name: 'Tutorial Chip', kind: 'garden_chip', rarity: 'RARE', sources: [], labels: lab('mid') },
  },
  nodes: {},
  edges: [
    { from: 'garden:1', to: 'item:THEORETICAL_HOE_WHEAT_1', type: 'requires' },
    { from: 'garden:1', to: 'item:THEORETICAL_HOE_WHEAT_3', type: 'requires' },
    { from: 'garden:5', to: 'item:INFINI_VACUUM', type: 'requires' },
    { from: 'skill:farming:40', to: 'item:FERMENTO_CHESTPLATE', type: 'requires' },
    { from: 'skill:farming:40', to: 'item:FERMENTO_BOOTS', type: 'requires' },
    { from: 'skill:farming:50', to: 'item:HELIANTHUS_CHESTPLATE', type: 'requires' },
  ],
  sources: {
    'mutation:ASHWREATH': { id: 'mutation:ASHWREATH', kind: 'mutation', output: 'ASHWREATH', inputs: [{ id: 'NETHER_STALK', count: 2 }], surface: 'Soul Sand' },
    'mutation:CINDERSHADE': { id: 'mutation:CINDERSHADE', kind: 'mutation', output: 'CINDERSHADE', inputs: [{ id: 'ASHWREATH', count: 4 }], surface: 'Soul Sand' },
    'mutation:LONELILY': { id: 'mutation:LONELILY', kind: 'mutation', output: 'LONELILY', inputs: [], surface: 'Farmland', condition: '0 adjacent crops' },
    'npc_shop:CROPSHOT_GARDEN_CHIP': { kind: 'npc_shop', output: 'CROPSHOT_GARDEN_CHIP', by: 'SKYMART_NPC', inputs: [{ id: 'SKYBLOCK_COPPER', count: 500 }] },
    'obtainment:QUICKDRAW_GARDEN_CHIP': { kind: 'obtainment', output: 'QUICKDRAW_GARDEN_CHIP', text: 'Garden: награда посетителя, 2%' },
  },
};
const GARDEN = {
  garden_exp: [0, 70, 70, 140, 240, 600, 1500, 2000, 2500, 3000, 10000, 10000, 10000, 10000, 10000],
  crop_upgrades: [5, 10, 20, 50, 100, 500, 1000, 2000, 4000],
  plot_costs: { beginner: [{ item: 'COMPOST', amount: 1 }, { item: 'COMPOST', amount: 2 }], intermediate: [{ item: 'COMPOST', amount: 16 }], advanced: [{ item: 'ENCHANTED_COMPOST', amount: 1 }], expert: [{ item: 'ENCHANTED_COMPOST', amount: 8 }] },
  composter_upgrades: { speed: { 1: { copper: 100, items: { enchanted_wheat: 128 } }, 2: { copper: 150, items: {} } } },
  visitors: { jacob: 'RARE', spaceman: 'LEGENDARY' },
  crop_milestones: { WHEAT: [100, 200, 300] },
};
const member = () => ({
  skills: { farming: { level: 42 } }, pets: [], inv: {},
  jacob: { perks: { farming_level_cap: 4, double_drops: 6 }, medals: { gold: 3, silver: 5, bronze: 9 }, personalBests: { WHEAT: 12345 } },
  garden: {
    experience: 70 + 70 + 140 + 240 + 100, copper: 60, cropUpgrades: { WHEAT: 9, CARROT: 1 }, resources: { WHEAT: 350 },
    plotIds: ['beginner_1', 'beginner_2', 'intermediate_1'], unlockedPlots: 3, visitorsServed: 40, uniqueVisitors: 12,
    composter: { speed: 1 }, composterData: { organic: 10, fuel: 20, compost: 3 }, upgrades: { GROWTH_SPEED: 2 },
    activeVisitors: [{ npc: 'jacob', items: [{ id: 'ENCHANTED_WHEAT', amount: 10 }] }],
  },
  extras: { gardenChips: { cropshot: 7 } },
});
const P = { ENCHANTED_WHEAT: 1000, COMPOST: 50_000, BEADY_EYES: 2_000_000 };
const OWN = new Set(['FERMENTO_HELMET', 'FERMENTO_CHESTPLATE', 'THEORETICAL_HOE_WHEAT_1']);
const deps = { priceOf: id => P[id] || 0, catalog: CAT, constants: { garden: GARDEN }, itemName: id => CAT.items[id]?.name || id };
const ctxOf = (m = member()) => { const c = guideCtx(m, {}, deps); return { ...c, has: id => OWN.has(id) }; };
const sp = v => String(v).replace(/\s/g, ' ');
const tile = (view, key) => view.items.find(t => t.key === key);

test('farmState: Garden, культуры, участки и Composter из профиля', () => {
  const m = member(), st = farmState(m, ctxOf(m));
  assert.equal(st.gl.level, 5);
  assert.equal(st.level, 42);
  const wheat = st.crops.find(r => r.id === 'WHEAT'), carrot = st.crops.find(r => r.id === 'CARROT_ITEM');
  assert.equal(wheat.upg, 9);
  assert.equal(wheat.copperLeft, 0);
  assert.equal(wheat.ms.level, 2);
  assert.equal(wheat.tool.best, 0);
  assert.equal(carrot.upg, 1, 'старый ключ Crop Upgrade');
  assert.equal(carrot.nextCopper, 10);
  assert.equal(st.notMax.length, 12);
  assert.deepEqual(st.plots.tiers.map(t => t.have), [2, 1, 0, 0]);
  assert.equal(st.plots.known, true);
  assert.equal(st.comp[0].next.copper, 150);
});

test('Farming Fortune по источникам: своё, максимум и гость без личных чисел', () => {
  const m = member(), ctx = ctxOf(m), v = ffSourcesView(ctx, farmState(m, ctx));
  assert.equal(sp(tile(v, 'level').value), '+168 из 240');
  assert.equal(sp(tile(v, 'anita').value), '+24 из 60');
  assert.equal(sp(tile(v, 'plots').value), '+9 из 72');
  assert.match(tile(v, 'upg').value, /^1 из 13/);
  assert.match(tile(v, 'cropshot').value, /7 из 20/);
  const g = { guest: true, inv: {} }, gc = ctxOf(g), gv = ffSourcesView(gc, farmState(g, gc));
  assert.equal(sp(tile(gv, 'level').value), 'до +240');
  assert.equal(tile(gv, 'level').bar, undefined);
  assert.equal(gv.head, undefined);
});

test('культуры: цепочка инструмента с отметкой своего, закрытые по уровню Garden', () => {
  const m = member(), ctx = ctxOf(m), v = cropsView(ctx, farmState(m, ctx));
  const wheat = tile(v, 'WHEAT');
  assert.deepEqual(wheat.path.map(p => !!p.own), [true, false, false]);
  assert.equal(wheat.chip.text, 'Mk. I');
  assert.equal(tile(v, 'WILD_ROSE').state, 'off');
  assert.equal(tile(v, 'SUGAR_CANE').state, undefined);
});

test('броня фермера: комплекты из справочника с бонусом, следующий после своего', () => {
  const sets = farmArmorSets(CAT);
  assert.deepEqual(sets.map(s => s.base), ['FARM_SUIT', 'FERMENTO', 'HELIANTHUS'], 'одиночная вещь — не комплект');
  assert.equal(sets[2].ff + sets[2].bonus, 225);
  const m = member(), ctx = ctxOf(m), v = armorView(ctx, farmState(m, ctx));
  assert.equal(tile(v, 'FERMENTO').chip.text, '2/4');
  assert.equal(tile(v, 'HELIANTHUS').state, 'next');
  assert.match(tile(v, 'HELIANTHUS').value, /\+225/);
});

test('что открывают уровни: вещи справочника по требованию, комплект — один раз', () => {
  const un = unlockItems(CAT, 'skill:farming');
  assert.deepEqual(Object.keys(un), ['40', '50']);
  assert.deepEqual(notable(CAT, un[40]), ['FERMENTO_BOOTS']);
  const m = member(), ctx = ctxOf(m), st = farmState(m, ctx);
  const fl = farmLevelsView(ctx, st);
  assert.equal(tile(fl, 'l40').state, 'done');
  assert.equal(tile(fl, 'l50').state, undefined);
  const gv = gardenLevelsView(ctx, st);
  assert.equal(gv.items.length, 15);
  assert.equal(tile(gv, 'g5').state, 'done');
  assert.equal(tile(gv, 'g6').state, 'next');
  assert.ok(tile(gv, 'g5').list.some(x => /Sugar Cane/.test(x)));
  assert.deepEqual(tile(gv, 'g5').items, ['INFINI_VACUUM']);
  assert.ok(tile(gv, 'g7').list.some(x => /Greenhouse/.test(x)));
});

test('Jacob и Anita: кап, перк и свои медали', () => {
  const m = member(), ctx = ctxOf(m), v = jacobView(ctx, farmState(m, ctx));
  assert.equal(tile(v, 'cap').value, '54/60');
  assert.equal(tile(v, 'ff').value, '6/15');
  assert.deepEqual(tile(v, 'gold').facts[0][1], '3');
  assert.equal(tile(v, 'diamond').facts, undefined);
});

test('Garden: участки по группам, Crop Upgrades по цене, Visitors и Composter', () => {
  const m = member(), ctx = ctxOf(m), st = farmState(m, ctx);
  const pv = plotsView(ctx, st);
  assert.equal(tile(pv, 'beginner').state, 'done');
  assert.equal(tile(pv, 'expert').state, 'off', 'Garden 7 ещё нет');
  const uv = cropUpgradesView(ctx, st);
  assert.equal(uv.items[uv.items.length - 1].key, 'WHEAT', 'максимальные в конце');
  assert.equal(tile(uv, 'CARROT_ITEM').state, 'next', 'на уровень хватает Copper');
  assert.match(tile(uv, 'CARROT_ITEM').facts[0][1], /10 Copper/);
  assert.match(tile(uv, 'WILD_ROSE').facts[0][1], /Garden 12|5 Copper/);
  const vv = visitorsView(ctx, st);
  assert.equal(vv.items[0].name, 'Jacob');
  assert.equal(vv.items[0].chip.text, 'Rare');
  assert.equal(sp(vv.items[0].value), '~10 тыс.');
  const cv = composterView(ctx, st);
  assert.match(tile(cv, 'speed').facts[0][1], /150 Copper/);
  const guest = { guest: true, inv: {} }, gc = ctxOf(guest), gst = farmState(guest, gc);
  assert.equal(cropUpgradesView(gc, gst).items.length, 9, 'гостю — цены уровней');
  assert.equal(visitorsView(gc, gst).items.every(t => /^r/.test(t.key)), true);
});

test('Pests, мутации и чипы', () => {
  const m = member(), ctx = ctxOf(m), st = farmState(m, ctx);
  assert.equal(PESTS.length, 15);
  assert.equal(idByName(CAT, 'beady eyes'), 'BEADY_EYES');
  const pk = pestKindsView(ctx, st);
  assert.equal(tile(pk, 'Fly').open, 'BEADY_EYES');
  assert.equal(sp(tile(pk, 'Fly').facts.at(-1)[1]), '~2 млн');
  assert.equal(tile(pk, 'Earthworm').state, 'off', 'нужен Garden 6');
  const mv = mutationsView(ctx);
  assert.deepEqual(mv.items.map(t => t.key), ['ASHWREATH', 'LONELILY', 'CINDERSHADE']);
  assert.match(tile(mv, 'ASHWREATH').facts[0][1], /2× Nether Wart/);
  assert.equal(tile(mv, 'LONELILY').facts[0][1], 'рядом нет ни одного растения');
  const cg = tile(mv, 'CINDERSHADE').grid;
  assert.equal(cg.cols, 3, 'схема посадки с вики');
  assert.equal(cg.cells.filter(c => c.role === 'in' && c.id === 'ASHWREATH').length, 4);
  assert.deepEqual(cg.cells[4], { id: 'CINDERSHADE', name: 'Cindershade', role: 'out' });
  assert.equal(cg.soil, 'soul_sand');
  assert.equal(tile(mv, 'ASHWREATH').grid.cells.filter(c => c.name === 'Fire').length, 2);
  const ch = chipsView(ctx, st);
  assert.equal(ch.items.some(t => t.key === 'TUTORIAL_GARDEN_CHIP'), false);
  assert.equal(tile(ch, 'CROPSHOT_GARDEN_CHIP').chip.text, '7/20');
  assert.equal(sp(tile(ch, 'CROPSHOT_GARDEN_CHIP').facts[0][1]), 'SkyMart: 500 Copper');
  assert.match(tile(ch, 'QUICKDRAW_GARDEN_CHIP').facts[0][1], /награда посетителя/);
});

test('гайды Farming и Garden собираются: игрок, гость, без справочника, Ironman', () => {
  for (const id of ['farming', 'garden']) {
    const g = buildGuide(id, member(), {}, deps);
    assert.notEqual(g.status, 'error', g.summary);
    assert.ok(g.sections.some(s => s.view?.type === 'stats'), `${id}: блок «в цифрах»`);
    assert.ok(g.next.length > 0, `${id}: есть шаги`);
    const plain = buildGuide(id, member(), {}, { priceOf: deps.priceOf });
    assert.notEqual(plain.status, 'error', plain.summary);
    const guest = buildGuide(id, { guest: true, inv: {} }, {}, deps);
    assert.notEqual(guest.status, 'error', guest.summary);
    assert.equal(guest.sections.some(s => s.view?.type === 'stats'), false);
    const iron = buildGuide(id, { ...member(), gameMode: 'ironman' }, {}, deps);
    assert.notEqual(iron.status, 'error', iron.summary);
  }
  assert.match(buildGuide('garden', member(), {}, deps).summary, /Garden 5\/15/);
  assert.match(buildGuide('farming', member(), {}, deps).summary, /Farming 42/);
});
