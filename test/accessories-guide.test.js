import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accIndex, apOf, accStatsView, stepsView, familiesView, waysView, slotsView, jacobusCost, apMoneyView, powersView } from '../src/guides/accessories-view.js';
import { reforgeIndex, groupView, reforgeStatsView, stonesMoneyView, statsText } from '../src/guides/reforges-view.js';
import { maxwellAnalysis } from '../src/analysis/maxwell.js';
import { buildGuide } from '../src/guides/index.js';
import { ownercatMember, PRICES } from './fixtures/ownercat.js';

const acc = (id, name, rarity, up = [], more = {}) => ({ id, name, rarity, kind: 'accessory', slot: 'accessory', sources: [], labels: { stage: { from: 'early' }, branch: ['accessories'], upgradesTo: up.map(x => `item:${x}`), path: { how: 'craft' } }, ...more });
const CAT = {
  items: {
    SPEED_TALISMAN: acc('SPEED_TALISMAN', 'Speed Talisman', 'COMMON', ['SPEED_RING']),
    SPEED_RING: acc('SPEED_RING', 'Speed Ring', 'UNCOMMON', ['SPEED_ARTIFACT']),
    SPEED_ARTIFACT: acc('SPEED_ARTIFACT', 'Speed Artifact', 'RARE'),
    HEGEMONY_ARTIFACT: acc('HEGEMONY_ARTIFACT', 'Hegemony Artifact', 'LEGENDARY', [], { labels: { stage: { from: 'late' }, upgradesTo: [], path: { how: 'npc_shop' } } }),
    ABICASE_A: acc('ABICASE_A', 'Abicase A', 'RARE', ['ABICASE_B']),
    ABICASE_B: acc('ABICASE_B', 'Abicase B', 'RARE', ['ABICASE_A']),
    SPIDER_TALISMAN: acc('SPIDER_TALISMAN', 'Spider Talisman', 'UNCOMMON', [], { labels: { stage: { from: 'early' }, upgradesTo: [], path: { how: 'drop' } } }),
    CRUX_TALISMAN_1: acc('CRUX_TALISMAN_1', 'Crux Talisman', 'UNCOMMON', [], { flags: { origin: 'RIFT' } }),
    TEST_RING: acc('TEST_RING', 'Test', 'EPIC'),
    WITHER_BLOOD: { id: 'WITHER_BLOOD', name: 'Wither Blood', rarity: 'EPIC', kind: 'reforge_stone', labels: { stage: { from: 'late' } } },
    DRAGON_CLAW: { id: 'DRAGON_CLAW', name: 'Dragon Claw', rarity: 'RARE', kind: 'reforge_stone', labels: { stage: { from: 'mid' } }, requires: [{ text: 'Mining 22' }] },
    HYPERION: { id: 'HYPERION', name: 'Hyperion', rarity: 'LEGENDARY', kind: 'weapon' },
  },
  nodes: {
    'reforge:withered': { id: 'reforge:withered', kind: 'reforge', title: 'Withered', appliesTo: 'SWORD', stats: { LEGENDARY: { strength: 135 } } },
    'reforge:fabled': { id: 'reforge:fabled', kind: 'reforge', title: 'Fabled', appliesTo: 'SWORD', stats: { LEGENDARY: { strength: 60, crit_damage: 40 } } },
    'reforge:sharp': { id: 'reforge:sharp', kind: 'reforge', title: 'Sharp', appliesTo: 'SWORD/ROD', stats: { LEGENDARY: { crit_chance: 20, crit_damage: 65 } } },
    'reforge:pure': { id: 'reforge:pure', kind: 'reforge', title: 'Pure', appliesTo: 'ARMOR', stats: { LEGENDARY: { strength: 8 } } },
    'reforge:warped': { id: 'reforge:warped', kind: 'reforge', title: 'Warped', appliesTo: { internalName: ['HYPERION'] }, stats: { LEGENDARY: { strength: 165 } } },
  },
  edges: [
    { from: 'item:WITHER_BLOOD', to: 'reforge:withered', type: 'applies', costs: { LEGENDARY: 250000 } },
    { from: 'item:DRAGON_CLAW', to: 'reforge:fabled', type: 'applies', costs: { LEGENDARY: 100000 } },
    { from: 'item:SHARPNESS;1', to: 'enchant:sharpness', type: 'applies' },
  ],
  sources: {},
};
const P = { SPEED_RING: 20_000, SPEED_ARTIFACT: 300_000, SPIDER_TALISMAN: 50_000, RECOMBOBULATOR_3000: 6_600_000, MANDRAA: 400_000, WITHER_BLOOD: 3_000_000, DRAGON_CLAW: 900_000 };
const ANALYSIS = () => ({ acc: {
  calculatedMp: 35, highestMp: 40, count: 2, notRecombCount: 2, recombGain: 14, recombPrice: 6_600_000,
  list: [
    { id: 'SPEED_TALISMAN', name: 'Speed Talisman', rarity: 'COMMON', mp: 3, active: true, canRecomb: true },
    { id: 'HEGEMONY_ARTIFACT', name: 'Hegemony Artifact', rarity: 'LEGENDARY', mp: 32, active: true, canRecomb: true },
  ],
  steps: [
    { kind: 'tier', id: 'SPEED_TALISMAN', name: 'Speed Ring', target: 'SPEED_RING', from: 'Speed Talisman', rarity: 'UNCOMMON', cost: 20_000, gain: 2 },
    { kind: 'buy', id: 'SPIDER_TALISMAN', name: 'Spider Talisman', rarity: 'UNCOMMON', cost: 50_000, gain: 5 },
    { kind: 'recomb', id: 'HEGEMONY_ARTIFACT', name: 'Hegemony Artifact', rarity: 'LEGENDARY', cost: 6_600_000, gain: 12 },
  ],
} });
const member = () => ({ magicalPower: 40, selectedPower: 'silky', unlockedPowers: [], tuning: { slot_0: { strength: 2 } }, bagUpgrades: 3, collections: { REDSTONE: 1600 }, skills: { combat: { level: 30 } }, inv: { armor: [], equipment: [], inventory: [{ id: 'HYPERION', name: 'Hyperion', rarity: 'LEGENDARY', reforge: 'withered' }] } });
const ctxOf = (m = member(), analysis = ANALYSIS()) => ({ catalog: CAT, m, analysis, price: id => P[id] || 0, has: () => false });
const sp = v => String(v).replace(/\s/g, ' ');

test('Accessories: линейки из справочника, без Rift и тестовых вещей', () => {
  const ix = accIndex(CAT);
  assert.equal(ix.all.has('CRUX_TALISMAN_1'), false);
  assert.equal(ix.all.has('TEST_RING'), false);
  assert.deepEqual(ix.familyOf.get('SPEED_RING').ids, ['SPEED_TALISMAN', 'SPEED_RING', 'SPEED_ARTIFACT']);
  assert.equal(ix.familyOf.get('ABICASE_A').ids.length, 1, 'цветные варианты — одна вещь, не ступени');
  assert.equal(apOf(CAT.items.HEGEMONY_ARTIFACT), 32);
  assert.equal(ix.max, 8 + 32 + 8 + 5, 'максимум — старшие ступени линеек');
  assert.equal(accIndex(null), null);
});

test('Accessories: «в цифрах», шаги и следующая ступень своей линейки', () => {
  const ctx = ctxOf();
  const st = accStatsView(ctx);
  assert.equal(st.level.value, 35);
  assert.equal(st.tiles.find(t => t.key === 'fam').text, '2 из 4');
  assert.equal(st.tiles.find(t => t.key === 'tuning').value, 4, 'Tuning — от Accessory Power профиля');
  const steps = stepsView(ctx);
  assert.equal(steps.items[0].name, 'Speed Ring');
  assert.equal(steps.items[0].state, 'next');
  assert.equal(sp(steps.items[0].facts[1][1]), '~10 тыс.');
  assert.equal(steps.items[2].icon, 'RECOMBOBULATOR_3000');
  const fam = familiesView(ctx);
  assert.equal(fam.items.length, 1);
  assert.equal(fam.items[0].open, 'SPEED_RING');
  assert.deepEqual(fam.items[0].path.map(p => !!p.own), [true, false, false]);
  assert.equal(fam.items[0].chip.text, '+2 Accessory Power');
  assert.equal(stepsView(ctxOf({ ...member(), guest: true })), null, 'гостю шаги не показываем');
});

test('Accessories: откуда берутся — по главному способу, свои линейки отмечены', () => {
  const v = waysView(ctxOf());
  const craft = v.items.find(t => t.key === 'craft');
  assert.equal(craft.chip.text, '1 из 2');
  assert.deepEqual(craft.items, ['ABICASE_A']);
  assert.equal(v.items.find(t => t.key === 'npc').state, 'done');
  assert.equal(v.items.find(t => t.key === 'drop').more.parts[0].title, 'Spider Talisman');
});

test('Accessories: слоты сумки — коллекция Redstone и Jacobus из профиля', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 18, 22, 60].map(jacobusCost), [100_000, 250_000, 500_000, 1_000_000, 1_500_000, 8_000_000, 10_000_000, 10_000_000]);
  const v = slotsView(ctxOf());
  assert.equal(v.head[0].value, '42', '18 + Redstone 4 (+18) + 3 покупки (+6)');
  assert.equal(v.items.find(t => t.key === 'redstone').chip.text, '+18');
  assert.match(sp(v.items.find(t => t.key === 'redstone').facts[0][1]), /Redstone 5: 1 600 из 2 500/);
  assert.equal(sp(v.items.find(t => t.key === 'jacobus').facts[0][1]), '1 млн');
});

test('Accessories: цена одного Accessory Power и Powers', () => {
  const money = apMoneyView(ctxOf());
  assert.equal(money.items[0].key, 'buy', 'дешевле всего купить недостающий: 10 тыс. за очко');
  assert.equal(sp(money.items[0].value), '~10 тыс.');
  assert.ok(money.items.find(t => t.key === 'recomb:LEGENDARY'));
  assert.equal(money.items.find(t => t.key === 'recomb:RARE').state, 'off', 'нет своих Rare для Recombobulator');
  assert.equal(apMoneyView(ctxOf({ ...member(), gameMode: 'ironman' })), null, 'без рынка блока нет');
  const pv = powersView(ctxOf(), maxwellAnalysis(member()));
  const silky = pv.items.find(t => t.key === 'Silky');
  assert.equal(silky.chip.text, 'выбрана');
  assert.equal(sp(pv.items.find(t => t.key === 'Strong').facts.at(-1)[1]), '~3,6 млн', '9 камней Mandraa');
});

test('Reforges: список из справочника, камень с ценой применения, своя reforge отмечена', () => {
  const list = reforgeIndex(CAT);
  assert.equal(list.length, 5);
  const w = list.find(r => r.key === 'withered');
  assert.deepEqual([w.stone, w.applyCost, w.groups], ['WITHER_BLOOD', 250000, ['sword']]);
  assert.deepEqual(list.find(r => r.key === 'sharp').groups, ['sword', 'rod']);
  assert.deepEqual(list.find(r => r.key === 'warped').groups, ['misc']);
  const v = groupView(ctxOf(), 'sword');
  assert.deepEqual(v.items.map(t => t.name), ['Withered', 'Fabled', 'Sharp'], 'камни по этапу, случайные в конце');
  assert.equal(v.items[0].state, 'done');
  assert.match(v.items[0].chip.text, /стоит на Hyperion/);
  assert.equal(v.items[1].facts.at(-1)[1], 'Mining 22');
  assert.equal(v.items[2].sub, 'Blacksmith');
  assert.deepEqual(groupView(ctxOf(), 'misc').items[0].items, ['HYPERION']);
  assert.equal(groupView(ctxOf(), 'bow'), null);
  assert.equal(statsText({ strength: 60, crit_damage: 40 }), '+60 Strength · +40 Crit Damage');
  assert.equal(reforgeStatsView(ctxOf()).level.value, 1);
  const money = stonesMoneyView(ctxOf());
  assert.equal(money.items[0].name, 'Wither Blood');
  assert.equal(sp(money.items[0].value), '~3,25 млн');
});

test('гайды Accessories и Reforges собираются со справочником и без него', () => {
  const m = ownercatMember();
  const deps = { priceOf: id => P[id] || PRICES[id] || 0, catalog: CAT };
  for (const id of ['accessories', 'reforges']) {
    const g = buildGuide(id, m, ANALYSIS(), deps);
    assert.notEqual(g.status, 'error', g.summary);
    assert.ok(g.sections.some(s => s.view?.type === 'stats'), `${id}: блок «в цифрах»`);
    const plain = buildGuide(id, m, {}, { priceOf: deps.priceOf });
    assert.notEqual(plain.status, 'error', plain.summary);
    const guest = buildGuide(id, { guest: true, inv: {} }, {}, deps);
    assert.notEqual(guest.status, 'error', guest.summary);
  }
  assert.match(buildGuide('accessories', m, ANALYSIS(), deps).summary, /Accessory Power 35/);
});
