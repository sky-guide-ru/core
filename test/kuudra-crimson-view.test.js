import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalog } from '../src/catalog/build.js';
import { guideCtx, buildGuide } from '../src/guides/index.js';
import { kuudraIndex, keyCost, keysView, kuudraMoneyView, tiersView } from '../src/guides/kuudra-view.js';
import { crimsonMobs, repView, bossesView, zonesView } from '../src/guides/crimson-view.js';
import { KUUDRA_TIERS } from '../src/guides/combat/data.js';
import { emissaryDiscount, kuudraKeyOffer, KUUDRA_EMISSARY, KUUDRA_KEY_SHOP } from '../src/catalog/armor.js';
import '../src/market/methods.js'; // первым: у способов циклические импорты
import { kuudraKeyCost } from '../src/market/methods/combat.js';
import { ownercatMember } from './fixtures/ownercat.js';

const it = (id, name, kind = 'material', more = {}) => ({ id, name, kind, rarity: 'RARE', sources: [], labels: { stage: { from: 'mid' }, upgradesTo: [] }, ...more });
const CAT = {
  items: {
    KUUDRA_TIER_KEY: it('KUUDRA_TIER_KEY', 'Kuudra Key', 'material', { sources: ['shop:b', 'shop:m', 'drop:key'] }),
    KUUDRA_HOT_TIER_KEY: it('KUUDRA_HOT_TIER_KEY', 'Hot Kuudra Key', 'material', { sources: ['shop:hot'] }),
    ENCHANTED_RED_SAND: it('ENCHANTED_RED_SAND', 'Enchanted Red Sand'),
    ENCHANTED_MYCELIUM: it('ENCHANTED_MYCELIUM', 'Enchanted Mycelium'),
    CORRUPTED_NETHER_STAR: it('CORRUPTED_NETHER_STAR', 'Nether Star'),
    WHEEL_OF_FATE: it('WHEEL_OF_FATE', 'Wheel of Fate'),
    KUUDRA_TEETH: it('KUUDRA_TEETH', 'Kuudra Teeth'),
    CRIMSON_HELMET: it('CRIMSON_HELMET', 'Crimson Helmet', 'armor'),
    RUNIC_STAFF: it('RUNIC_STAFF', 'Aurora Staff', 'weapon'),
    ESSENCE_CRIMSON: it('ESSENCE_CRIMSON', 'Crimson Essence'),
    RAGNAROCK_AXE: it('RAGNAROCK_AXE', 'Ragnarock', 'weapon'),
    RAMPART_BOOTS: it('RAMPART_BOOTS', 'Rampart Boots', 'armor'),
    GENERATOR_RED_SAND_1: it('GENERATOR_RED_SAND_1', 'Red Sand Minion I'),
  },
  nodes: {
    'mob:BLADESOUL_MINIBOSS': { id: 'mob:BLADESOUL_MINIBOSS', kind: 'mob', name: 'Bladesoul', level: 477, island: 'crimson_isle', zones: ['Stronghold'] },
    'mob:BLAZE_27': { id: 'mob:BLAZE_27', kind: 'mob', name: 'Blaze', level: 27, island: 'crimson_isle', zones: ['Stronghold'] },
    'mob:STRANDED_X': { id: 'mob:STRANDED_X', kind: 'mob', name: 'Stranded Blaze', level: 1, island: 'crimson_isle', zones: [] },
    'mob:ZOMBIE': { id: 'mob:ZOMBIE', kind: 'mob', name: 'Zombie', level: 1, island: 'hub', zones: [] },
  },
  edges: [
    { from: 'kuudra:basic', to: 'item:CRIMSON_HELMET', type: 'requires' },
    { from: 'reputation:barbarians:500', to: 'item:GENERATOR_RED_SAND_1', type: 'requires' },
  ],
  sources: {
    'shop:b': { id: 'shop:b', kind: 'npc_shop', output: 'KUUDRA_TIER_KEY', by: 'BARBARIAN_EMISSARY_NPC', coins: 200_000, inputs: [{ id: 'ENCHANTED_RED_SAND', count: 2 }, { id: 'CORRUPTED_NETHER_STAR', count: 2 }] },
    'shop:m': { id: 'shop:m', kind: 'npc_shop', output: 'KUUDRA_TIER_KEY', by: 'MAGE_EMISSARY_NPC', coins: 200_000, inputs: [{ id: 'ENCHANTED_MYCELIUM', count: 2 }, { id: 'CORRUPTED_NETHER_STAR', count: 2 }] },
    'shop:hot': { id: 'shop:hot', kind: 'npc_shop', output: 'KUUDRA_HOT_TIER_KEY', by: 'BARBARIAN_EMISSARY_NPC', coins: 400_000, inputs: [{ id: 'ENCHANTED_RED_SAND', count: 6 }, { id: 'CORRUPTED_NETHER_STAR', count: 2 }] },
    'drop:key': { id: 'drop:key', kind: 'drop', output: 'KUUDRA_TIER_KEY', by: 'BLADESOUL_MINIBOSS', chance: 0.06 },
    'drop:rag': { id: 'drop:rag', kind: 'drop', output: 'RAGNAROCK_AXE', by: 'BLADESOUL_MINIBOSS', chance: 0.005 },
    'drop:boots': { id: 'drop:boots', kind: 'drop', output: 'RAMPART_BOOTS', by: 'BLAZE_27', chance: 0.025 },
    'k:1': { id: 'k:1', kind: 'kuudra_chest', output: 'WHEEL_OF_FATE', where: 'kuudra:basic', chance: 0.1, count: 1 },
    'k:2': { id: 'k:2', kind: 'kuudra_chest', output: 'RUNIC_STAFF', where: 'kuudra:basic', chance: 0.5, count: 1 },
    'k:3': { id: 'k:3', kind: 'kuudra_chest', output: 'ESSENCE_CRIMSON', where: 'kuudra:basic', chance: 1, count: 100, countMax: 2300, paid: 2000, perRun: true },
    'k:5': { id: 'k:5', kind: 'kuudra_chest', output: 'KUUDRA_TEETH', where: 'kuudra:basic', chance: 1, count: 3, countMax: 4 },
    'k:4': { id: 'k:4', kind: 'kuudra_chest', output: 'WHEEL_OF_FATE', where: 'kuudra:hot', chance: 0.2, count: 1 },
  },
};
const PRICES = { KUUDRA_TEETH: 100_000, ENCHANTED_RED_SAND: 10_000, ENCHANTED_MYCELIUM: 20_000, CORRUPTED_NETHER_STAR: 50_000, WHEEL_OF_FATE: 10_000_000, ESSENCE_CRIMSON: 1_000 };
function ctxOf(prices = PRICES, patch = m => m) {
  const m = patch(ownercatMember());
  return guideCtx(m, {}, { priceOf: id => prices[id] || 0, catalog: CAT });
}
const flat = s => String(s).replace(/[  ]/g, ' ');
const BASIC = KUUDRA_TIERS[0], HOT = KUUDRA_TIERS[1];

test('Kuudra: тиры из справочника — лут, Essence за сундук, что можно носить', () => {
  const ix = kuudraIndex(CAT);
  assert.deepEqual(ix.get('basic').loot.map(l => l.id), ['WHEEL_OF_FATE', 'RUNIC_STAFF', 'KUUDRA_TEETH']);
  assert.deepEqual(ix.get('basic').essence, { min: 100, max: 300, paid: 2000, rolls: [] }, 'бесплатный сундук 100–300, платный ещё 2000');
  assert.deepEqual(ix.get('basic').wear, ['CRIMSON_HELMET']);
  assert.equal(kuudraIndex({ sources: {} }), null, 'без сундуков Kuudra блоков нет');
});

test('Kuudra: ключ считается у Emissary своей фракции по живым ценам', () => {
  const rep = (barbarianRep, mageRep) => m => ({ ...m, crimson: { ...m.crimson, faction: 'barbarians', barbarianRep, mageRep } });
  const ctx = ctxOf(PRICES, rep(0, 5000));
  assert.equal(keyCost(ctx, BASIC, 'barbarians').total, 200_000 + 2 * 10_000 + 2 * 50_000);
  assert.equal(keyCost(ctx, BASIC, 'mages').total, 180_000 + 2 * 20_000 + 2 * 50_000, 'скидка — по репутации с этой фракцией');
  assert.equal(keyCost(ctx, BASIC, 'mages').npc, 'MAGE_EMISSARY_NPC');
  assert.equal(keyCost(ctxOf({ ENCHANTED_RED_SAND: 10_000 }), BASIC, 'barbarians').total, null, 'нет цены части — суммы нет');
  const keys = keysView(ctx, { faction: 'barbarians' });
  const basic = keys.items.find(x => x.key === 'KUUDRA_TIER_KEY');
  assert.ok(basic.facts.some(f => /мини-босса/.test(f[0]) && /6%/.test(f[1])));
  assert.equal(keys.items.find(x => x.key === 'KUUDRA_HOT_TIER_KEY').state, 'off', 'Hot закрыт без 1000 репутации со своей фракцией');
  assert.notEqual(keysView(ctxOf(PRICES, rep(1000, 0)), { faction: 'barbarians' }).items.find(x => x.key === 'KUUDRA_HOT_TIER_KEY').state, 'off');
});

test('Kuudra Key: справочник, Заработок и гайд считают по одной таблице — все тиры, обе фракции, все ступени скидки', () => {
  assert.deepEqual([0, 999, 1000, 3000, 6999, 7000, 12_000].map(emissaryDiscount), [0, 0, 5, 10, 10, 15, 20]);
  const market = { bazaar: new Map(Object.entries(PRICES).map(([id, p]) => [id, { buy: p, sell: p, buyWeek: 1e6, sellWeek: 1e6 }])), bin: new Map(), items: new Map() };
  for (const [faction, e] of Object.entries(KUUDRA_EMISSARY)) for (const t of KUUDRA_TIERS) for (const own of [0, 1000, 3000, 7000, 12_000]) {
    const o = kuudraKeyOffer(t.key, faction, own);
    const shop = KUUDRA_KEY_SHOP[`${t.keyId}|${e.npc}`];
    assert.equal(o.list, shop.coins, `${t.key}: цена списка`);
    assert.deepEqual(o.inputs, shop.inputs, `${t.key}: вещи`);
    assert.deepEqual(o.inputs.map(i => i.id), [e.item, 'CORRUPTED_NETHER_STAR']);
    assert.equal(o.coins, shop.coins * (100 - emissaryDiscount(Math.max(own, t.rep))) / 100, `${t.key}: скидка с репутации ${own}`);
    const crimson = { faction, barbarianRep: 0, mageRep: 0, [faction === 'mages' ? 'mageRep' : 'barbarianRep']: own };
    const total = o.coins + o.inputs.reduce((s, i) => s + i.count * PRICES[i.id], 0);
    assert.equal(keyCost(ctxOf(PRICES, m => ({ ...m, crimson: { ...m.crimson, ...crimson } })), t, faction).total, total, `${t.key}: гайд`);
    assert.equal(kuudraKeyCost(market, t.key, { crimson }), total, `${t.key}: Заработок`);
  }
  // без фракции и без профиля расчёт не падает и берёт дешёвого Emissary
  for (const m of [null, undefined, {}, { crimson: {} }]) assert.equal(kuudraKeyCost(market, 'basic', m), 200_000 + 2 * 10_000 + 2 * 50_000);
});

test('Kuudra: доход с захода — лут платного сундука − ключ + Essence бесплатного; без цены ключ не вычитается', () => {
  const v = kuudraMoneyView(ctxOf(), { faction: 'barbarians', myTier: 'basic' });
  const basic = v.items.find(x => x.key === 'basic');
  // 0,1 × 10 млн + 3,5 Kuudra Teeth × 100k + 2000 Essence платного сундука × 1000 − ключ 310k (скидка 5% с репутации 2400) + 200 Essence бесплатного
  assert.match(flat(basic.value), /3,24 млн/);
  assert.ok(basic.facts.some(f => /Стоит открыть/.test(f[0]) && /почти каждый/.test(f[1])));
  assert.equal(basic.state, 'next');
  assert.deepEqual(basic.items, ['ESSENCE_CRIMSON', 'WHEEL_OF_FATE', 'KUUDRA_TEETH']);
  assert.ok(basic.facts.some(f => /Бесплатный сундук/.test(f[0]) && /200 тыс/.test(f[1])));
  assert.ok(basic.facts.some(f => /Без цены/.test(f[0])), 'Aurora Staff без цены отмечен');
  const noKey = kuudraMoneyView(ctxOf({ WHEEL_OF_FATE: 10_000_000 }), { faction: 'barbarians' });
  assert.ok(!noKey.items[0].facts.some(f => /Essence/.test(f[0])) || /~0/.test(noKey.items[0].facts.find(f => /Essence/.test(f[0]))[1]));
  assert.ok(noKey.items[0].facts.some(f => /не вычтен/.test(f[1])));
  assert.equal(kuudraMoneyView(ctxOf({}), {}), null, 'без цен блока нет');
});

test('Kuudra: плитки тиров собираются из справочника', () => {
  const v = tiersView(ctxOf(), { k: {}, rep: 0, combat: 30, faction: 'barbarians', isOpen: i => i === 0, nextTierI: 0 });
  assert.equal(v.items[0].state, 'next');
  const closed = tiersView(ctxOf(), { isOpen: () => false });
  assert.equal(closed.items[0].chip.text, 'квест Elle', 'закрытый Basic не роняет блок');
  assert.equal(v.items.length, KUUDRA_TIERS.length);
  assert.ok(v.items[0].items.includes('WHEEL_OF_FATE'));
  assert.ok(v.items[0].facts.some(f => /Essence/.test(f[0]) && /100–300 в бесплатном сундуке, ещё 2 000 в платном/.test(flat(f[1]))));
  assert.ok(v.items[0].more.parts.some(x => x.title === 'Kuudra Teeth' && /всегда · 3–4 шт\./.test(x.text)));
});

test('Kuudra: ключ без фракции не продадут, а Mandible — только после Relic', () => {
  const chip = faction => keysView(ctxOf(), { faction }).items[0];
  assert.deepEqual([chip(null).chip.text, chip(null).state], ['нужна фракция', 'off']);
  assert.deepEqual([chip('barbarians').chip.text, chip('barbarians').state], ['можно купить', undefined]);
  const cat = structuredClone(CAT);
  Object.assign(cat.items, { KUUDRA_MANDIBLE: it('KUUDRA_MANDIBLE', 'Kuudra Mandible'), KUUDRA_FOLLOWER_RELIC: it('KUUDRA_FOLLOWER_RELIC', 'Kuudra Follower Relic', 'accessory') });
  cat.sources['k:m'] = { id: 'k:m', kind: 'kuudra_chest', output: 'KUUDRA_MANDIBLE', where: 'kuudra:basic', chance: 0.1, count: 1, reqItem: 'KUUDRA_FOLLOWER_RELIC' };
  const at = talismans => { const m = ownercatMember(); m.inv = { ...m.inv, talismans }; return guideCtx(m, {}, { priceOf: id => ({ ...PRICES, KUUDRA_MANDIBLE: 50_000_000 })[id] || 0, catalog: cat }); };
  const tile = tiersView(at([]), { isOpen: () => true }).items[0].more.parts.find(x => x.title === 'Kuudra Mandible');
  assert.match(tile.text, /только после Kuudra Follower Relic/);
  const has = talismans => kuudraMoneyView(at(talismans), { faction: 'barbarians' }).items[0].items.includes('KUUDRA_MANDIBLE');
  assert.deepEqual([has([]), has([{ id: 'KUUDRA_FOLLOWER_RELIC', name: 'Kuudra Follower Relic', lore: [] }])], [false, true]);
});

test('Crimson: мобы острова из справочника, без Stranded и чужих островов', () => {
  const mobs = crimsonMobs(CAT);
  assert.deepEqual(mobs.map(m => m.id).sort(), ['BLADESOUL_MINIBOSS', 'BLAZE_27']);
  const bosses = bossesView(ctxOf(), { killed: new Set(['BLADESOUL']) });
  assert.equal(bosses.items.length, 1);
  assert.equal(bosses.items[0].chip.text, 'убит недавно');
  assert.ok(bosses.items[0].facts.some(f => /Редкий дроп/.test(f[0]) && /Ragnarock/.test(f[1]) && /0,5%/.test(f[1])));
  const zones = zonesView(ctxOf());
  assert.match(zones.items[0].sub, /1 моб · уровень 27/);
});

test('Crimson: титулы — следующий подсвечен, миньон фракции из рёбер репутации', () => {
  const v = repView(ctxOf(), { rep: 1755, faction: 'barbarians' });
  assert.equal(v.items.find(x => x.state === 'next').name, 'Trusted');
  assert.ok(v.items[0].facts.some(f => /Миньон/.test(f[0]) && /Red Sand Minion I с 500/.test(flat(f[1]))));
});

test('гайды Kuudra и Crimson Isle со справочником собираются целиком', () => {
  const m = ownercatMember();
  m.skills.combat = { level: 47 };
  m.crimson = { ...m.crimson, faction: 'barbarians', barbarianRep: 1755, mageRep: 0 };
  for (const id of ['kuudra', 'crimson']) {
    const g = buildGuide(id, m, {}, { priceOf: p => PRICES[p] || 0, catalog: CAT });
    assert.notEqual(g.status, 'error', g.summary);
    assert.ok(g.sections.filter(s => s.view).length >= 5, `${id}: блоки на view`);
  }
});

test('справочник: цены ключей Kuudra у Emissary поправлены по вики', () => {
  const neuItem = (id, name, extra = {}) => [id, { id, name, lore: [], recipes: [], info: [], ...extra }];
  const neu = { items: new Map([
    neuItem('KUUDRA_TIER_KEY', 'Kuudra Key'), neuItem('ENCHANTED_MYCELIUM', 'Enchanted Mycelium'), neuItem('CORRUPTED_NETHER_STAR', 'Nether Star'),
    neuItem('MAGE_EMISSARY_NPC', 'Mage Emissary', { island: 'crimson_isle', recipes: [{ type: 'npc_shop', result: 'KUUDRA_TIER_KEY', cost: ['SKYBLOCK_COIN:155000', 'ENCHANTED_MYCELIUM:1'] }] }),
  ]), constants: {} };
  const c = buildCatalog({ hypixel: { items: [] }, neu, now: 1 });
  const s = Object.values(c.sources).find(x => x.kind === 'npc_shop' && x.output === 'KUUDRA_TIER_KEY');
  assert.equal(s.coins, 200_000);
  assert.deepEqual(s.inputs.map(i => `${i.id}:${i.count}`).sort(), ['CORRUPTED_NETHER_STAR:2', 'ENCHANTED_MYCELIUM:2']);
});
