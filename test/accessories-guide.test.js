import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slotsView, powersView, rarityView, accessoryMechanics, AP_RULES } from '../src/accessories/mechanics.js';
import { ACCESSORY_BAG, jacobusCost } from '../src/catalog/accessory-bag.js';
import { bagSlots, slotPrice } from '../src/calc/bag-slots.js';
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

test('Accessories: слоты сумки — коллекция Redstone и Jacobus из профиля', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 18, 22, 60].map(jacobusCost), [100_000, 250_000, 500_000, 1_000_000, 1_500_000, 8_000_000, 10_000_000, 10_000_000]);
  const J = ACCESSORY_BAG.jacobus;
  assert.equal(Array.from({ length: J.purchases }, (_, i) => jacobusCost(i + 1)).reduce((a, b) => a + b, 0), 875_350_000, 'все 99 покупок — как на вики');
  assert.equal(ACCESSORY_BAG.start + ACCESSORY_BAG.redstone.at(-1)[2] + J.slots * J.purchases + ACCESSORY_BAG.redstoneMiner.slots + ACCESSORY_BAG.elizabeth.slots + ACCESSORY_BAG.shard.slots, ACCESSORY_BAG.max, 'все источники вместе — 290');
  const v = slotsView(ctxOf());
  assert.equal(v.head[0].value, '42', '18 + Redstone 4 (+18) + 3 покупки (+6)');
  assert.equal(v.items.find(t => t.key === 'redstone').chip.text, '+18');
  assert.match(sp(v.items.find(t => t.key === 'redstone').facts[0][1]), /Redstone 5: 1 600 из 2 500/);
  assert.equal(sp(v.items.find(t => t.key === 'jacobus').facts[0][1]), '1 млн');
});

test('Accessory Bag: сколько слотов есть точно и сколько может быть, цена места для нового аксессуара', () => {
  const s = bagSlots(member());
  // Elizabeth (+12) и Redstone Miner (+4) в профиле не видны
  assert.deepEqual([s.known, s.max, s.bought, s.next], [42, 58, 3, { slots: 2, cost: 1_000_000 }]);
  // Redstone до 5 000 — бесплатные слоты: ещё 3 400 штук дают +12 к нынешним +18
  assert.deepEqual(s.grow, { tier: 6, need: 5000, have: 1600, slots: 12, more: 12 });
  // Redstone Miner просит сам Redstone, его берут только после Redstone 2: до этого его четырёх слотов нет и в «может быть»
  const start = bagSlots({ bagUpgrades: 0, collections: { REDSTONE: 100 } });
  assert.deepEqual([start.known, start.max, start.grow], [18, 30, { tier: 6, need: 5000, have: 100, slots: 30, more: 34 }]);
  assert.equal(bagSlots({ collections: { REDSTONE: 5000 } }).grow, null, 'дальше — 25 000 и больше: это уже выбор');
  const shard = bagSlots({ ...member(), extras: { attributes: [{ id: 'accessory_size', n: 48 }] } });
  assert.deepEqual([shard.shard, shard.known], [10, 52], '48 Hideonring Shard — десять уровней');
  const closed = bagSlots({ ...member(), collections: {} });
  assert.deepEqual([closed.red, closed.known, closed.max, closed.grow], [null, 24, 88, null], 'коллекции в API закрыты — за Redstone может быть ещё до 48');
  assert.deepEqual([slotPrice(3), slotPrice(21), slotPrice(99)], [500_000, 5_000_000, 0]);
  assert.equal(bagSlots({ bagUpgrades: 99 }).next, null);
  // в сумке лежит больше, чем слотов видно в профиле: значит, их точно не меньше, чем аксессуаров
  const full = bagSlots({ ...member(), inv: { talismans: Array.from({ length: s.known + 5 }, (_, i) => ({ id: `T${i}` })) } });
  assert.deepEqual([full.used, full.known, full.max], [s.known + 5, s.known + 5, s.max]);
});

test('Accessories: Powers — выбранная отмечена, цена девяти камней', () => {
  const pv = powersView(ctxOf(), maxwellAnalysis(member()));
  const silky = pv.items.find(t => t.key === 'Silky');
  assert.equal(silky.chip.text, 'выбрана');
  assert.equal(sp(pv.items.find(t => t.key === 'Strong').facts.at(-1)[1]), '~3,6 млн', '9 камней Mandraa');
  assert.equal(pv.items.length, 23, 'все Powers из камней');
  // стартовые — отдельным блоком: статы видны, камней не просят
  const mx = maxwellAnalysis(member()), st = powersView(ctxOf(), mx, mx.starters);
  assert.equal(st.items.length, 10);
  const warrior = st.items.find(t => t.key === 'Warrior');
  assert.match(warrior.facts.find(f => f[0] === 'При твоём Accessory Power')[1], /Strength.* · .*Crit Damage/);
  assert.ok(!('open' in warrior) && !warrior.facts.some(f => f[0] === '9 камней'));
});

test('Accessories: выбрана Power, которой в справочнике ещё нет, — сравнения с ней не придумываем', () => {
  const m = { ...member(), selectedPower: 'brand_new' }, r = accessoryMechanics(m, ANALYSIS(), { priceOf: id => P[id] || 0, catalog: CAT });
  assert.match(r.sections.find(s => s.news === 'powers').note, /Сейчас выбрана Brand New: её статов на сайте ещё нет, поэтому сравнения с ней нет\.$/);
  assert.ok(!r.tips.some(t => t.tab === 'powers'), 'ни «смени», ни «выбери Power»');
  const mx = maxwellAnalysis(m);
  assert.deepEqual([mx.unknown, mx.now, mx.later, mx.choice], ['Brand New', null, null, null]);
  assert.equal(maxwellAnalysis(member()).unknown, null);
});

test('Accessories: механика для раздела — четыре вкладки, гостю без личного', () => {
  const deps = { priceOf: id => P[id] || 0, catalog: CAT };
  const r = accessoryMechanics(member(), ANALYSIS(), deps);
  assert.deepEqual(r.tabs.map(t => t.id), ['powers', 'tuning', 'slots', 'rules']);
  for (const t of r.tabs) assert.ok(r.sections.some(s => s.tab === t.id), `во вкладке ${t.id} есть блок`);
  assert.deepEqual(r.sections.filter(s => s.tab === 'rules').map(s => s.news || s.title), ['ap', 'Правила Accessory Power', 'Что даёт рост Accessory Power']);
  assert.match(r.sections.find(s => s.news === 'tuning').note, /У тебя 4, свободно 2/);
  assert.ok(r.tips.some(t => t.tab === 'tuning'), 'свободные Tuning Points — подсказка');
  assert.equal(r.guest, false);
  const g = accessoryMechanics(null, {}, deps);
  assert.equal(g.guest, true);
  assert.deepEqual(g.tips, []);
  assert.doesNotMatch(g.sections.find(s => s.news === 'tuning').note, /У тебя/);
  assert.ok(g.sections.find(s => s.news === 'powers').view.items.length > 0, 'гость видит список Powers');
  // очки — только редкости, которые у аксессуаров бывают: Special с 0.27.3 даёт 0
  assert.deepEqual(rarityView(ctxOf()).items.map(t => [t.key, t.value]), [['COMMON', '+3'], ['UNCOMMON', '+5'], ['RARE', '+8'], ['EPIC', '+12'], ['LEGENDARY', '+16'], ['MYTHIC', '+22']]);
  assert.match(AP_RULES.find(x => x[0] === 'Rift Prism')[1], /лежит в сумке, даёт 8/);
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

test('гайд Reforges собирается со справочником и без него, гайда Accessories больше нет', () => {
  const m = ownercatMember();
  const deps = { priceOf: id => P[id] || PRICES[id] || 0, catalog: CAT };
  const g = buildGuide('reforges', m, ANALYSIS(), deps);
  assert.notEqual(g.status, 'error', g.summary);
  assert.ok(g.sections.some(s => s.view?.type === 'stats'), 'reforges: блок «в цифрах»');
  assert.notEqual(buildGuide('reforges', m, {}, { priceOf: deps.priceOf }).status, 'error');
  assert.notEqual(buildGuide('reforges', { guest: true, inv: {} }, {}, deps).status, 'error');
  assert.equal(buildGuide('accessories', m, ANALYSIS(), deps), null, 'механика аксессуаров — в разделе «Аксессуары»');
  const mech = accessoryMechanics(m, {}, { priceOf: deps.priceOf });
  assert.ok(mech.sections.length >= 6, 'без справочника и разбора сумки блоки тоже собираются');
});
