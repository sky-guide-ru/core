// Калькулятор «Подобрать вещи» в окне способа (market/method-loadout.js): слоты, доход набора, лучшее, тики.
import test from 'node:test';
import assert from 'node:assert/strict';
import { methodLoadout, moneyMethods } from '../src/market/methods.js';

const NOW = 1_800_000_000_000;
const M = 1_000_000;
// Примерные цены ноября 2026 (порядок величин, не точные): sell — лучший ордер на покупку, buy — на продажу.
const bz = (sell, weekVol = 1e6) => ({ sell, buy: sell * 1.03, sellWeek: weekVol, buyWeek: weekVol });
const BAZAAR = {
  MITHRIL_ORE: bz(9, 5e8), ENCHANTED_MITHRIL: bz(1500, 3e6), TITANIUM_ORE: bz(900, 2e6), ENCHANTED_TITANIUM: bz(150_000, 2e4),
  UMBER: bz(30, 1e8), ENCHANTED_UMBER: bz(5500, 1e6), TUNGSTEN: bz(35, 1e8), ENCHANTED_TUNGSTEN: bz(6000, 1e6), GLACITE: bz(20, 1e8), ENCHANTED_GLACITE: bz(3500, 1e6),
  UMBER_KEY: bz(60_000, 5e4), TUNGSTEN_KEY: bz(60_000, 5e4), JUNGLE_KEY: bz(150_000, 3e4),
  SUSPICIOUS_SCRAP: bz(25_000, 1e5), GLACITE_JEWEL: bz(40_000, 3e4), REFINED_UMBER: bz(1_500_000, 2e3), OPAL_CRYSTAL: bz(800_000, 2e3),
  FROZEN_SCUTE: bz(8 * M, 200), DWARVEN_OS_METALLIC_MINIS: bz(400_000, 1e3),
  GOBLIN_EGG: bz(3000, 5e5), GOBLIN_EGG_GREEN: bz(12_000, 1e5), GOBLIN_EGG_RED: bz(12_000, 1e5), GOBLIN_EGG_YELLOW: bz(12_000, 1e5), GOBLIN_EGG_BLUE: bz(1_200_000, 3e3), SULPHUR: bz(10, 1e7),
  SYNTHETIC_HEART: bz(220_000, 2e4), CONTROL_SWITCH: bz(180_000, 2e4), SUPERLITE_MOTOR: bz(200_000, 2e4), ROBOTRON_REFLECTOR: bz(190_000, 2e4), FTX_3070: bz(210_000, 2e4), ELECTRON_TRANSMITTER: bz(200_000, 2e4),
  DIVAN_FRAGMENT: bz(2_500_000, 1e4), PREHISTORIC_EGG: bz(120_000, 5e3), OIL_BARREL: bz(20_000, 1e4), HELIX: bz(500_000, 1e3), BOB_OMB: bz(3000, 1e5),
  JADERALD: bz(4 * M, 2e3), GEMSTONE_MIXTURE: bz(3 * M, 2e3), TREASURITE: bz(20_000, 3e4), RUBY_CRYSTAL: bz(1.5 * M, 500), JASPER_CRYSTAL: bz(1.5 * M, 500),
  WORM_MEMBRANE: bz(1500, 1e6), DWARVEN_OS_BLOCK_BRAN: bz(30_000, 5e3),
  SORROW: bz(2 * M, 3e4), PLASMA: bz(3 * M, 2e4), VOLTA: bz(150_000, 5e4),
};
for (const [g, flawless] of Object.entries({ RUBY: 2.5 * M, AMBER: 2.2 * M, SAPPHIRE: 2.4 * M, JADE: 3.5 * M, AMETHYST: 2.3 * M, TOPAZ: 2.2 * M, JASPER: 3 * M, OPAL: 2.5 * M, ONYX: 2.6 * M, AQUAMARINE: 2.6 * M, CITRINE: 2.4 * M, PERIDOT: 3.2 * M })) {
  BAZAAR[`FLAWLESS_${g}_GEM`] = bz(flawless, 2e4);
  BAZAAR[`FINE_${g}_GEM`] = bz(flawless / 85, 3e5);
  BAZAAR[`FLAWED_${g}_GEM`] = bz(flawless / 7000, 3e6);
  BAZAAR[`ROUGH_${g}_GEM`] = bz(flawless / 600_000, 1e8);
}
const ctxOf = (extra = {}) => ({
  bazaar: new Map(Object.entries(BAZAAR)),
  bin: new Map([['GHOST_BOOTS', { price: 40 * M, count: 5 }], ['SCATHA;2', { price: 4 * M, count: 10 }], ['SCATHA;3', { price: 25 * M, count: 10 }], ['SCATHA;4', { price: 150 * M, count: 10 }], ['PICKONIMBUS', { price: 150_000, count: 50 }]]),
  npc: new Map([['ROUGH_RUBY_GEM', 5], ['MITHRIL_ORE', 1]]),
  name: id => id.split(/[_;]/).map(w => w[0] + w.slice(1).toLowerCase()).join(' '),
  now: NOW, tax: 0.01125, ...extra,
});
const member = (hotmLvl, extra = {}) => ({ purse: 5 * M, bank: 0, skills: { mining: { level: 50 }, combat: { level: 40 } }, slayers: {}, dungeons: {}, mining: { hotm: { level: hotmLvl }, mineshafts: 3, nucleusRuns: 0 }, inv: {}, pets: [], ...extra });

const pet = s => ({ LEGENDARY: { 1: { statNums: {} }, 100: { statNums: s } } });
function gemsCase() {
  const drill = { id: 'TITANIUM_DRILL_4', name: '§6Fleet Titanium Drill DR-X655', rarity: 'LEGENDARY', reforge: 'fleet', lore: ['§7Mining Speed: §a+2,800', '§7Mining Fortune: §a+400', '§7Pristine: §a+6', '§6§lLEGENDARY DRILL'],
    gems: { AMBER_0: 'FINE', unlocked_slots: ['AMBER_0', 'JADE_0', 'MINING_0'] }, upgrades: [{ id: 'RUBY_POLISHED_DRILL_ENGINE', kind: 'drill', count: 1 }] };
  const helmet = { id: 'DIVAN_HELMET', rarity: 'LEGENDARY', reforge: 'jaded', lore: ['§7Mining Speed: §a+300', '§7Mining Fortune: §a+100', '§7Pristine: §a+2', '§6§lLEGENDARY HELMET'], gems: { unlocked_slots: ['AMBER_0', 'JADE_0'] } };
  const m = member(10, {
    inv: { inventory: [drill], armor: [helmet], equipment: [], wardrobe: [], talismans: [] },
    pets: [{ type: 'BAL', tier: 'LEGENDARY', level: 100, active: true, uid: 'p1' }],
    mining: { hotm: { level: 10 }, potm: 7, nodes: { mining_speed: 0, speedy_mineman: 0, professional: 0, mining_fortune: 50, fortunate_mineman: 50, gem_lover: 20, mining_master: 10 }, mineshafts: 3, nucleusRuns: 0 },
  });
  const ctx = ctxOf({
    items: new Map([
      ['DIVAN_DRILL', { lore: ['§7Mining Speed: §6+1,800', '§7Mining Fortune: §6+150', '§7Gemstones: §8[§7§8] [§7§8] [] [] [✦]'] }],
      ['TITANIUM_DRILL_4', { lore: ['§7Mining Speed: §6+1,600', '§7Mining Fortune: §6+120', '§7Gemstones: §8[§7§8] [] [✦]'] }],
    ]),
    constants: {
      gemstonecosts: { TITANIUM_DRILL_4: { AMBER_0: [], JADE_0: [], MINING_0: [] }, DIVAN_HELMET: { AMBER_0: [], JADE_0: [] } },
      petnums: { BAL: pet({ MINING_FORTUNE: 100 }), SCATHA: pet({ MINING_SPEED: 100, MINING_FORTUNE: 125 }), SILVERFISH: pet({ MINING_FORTUNE: 20 }) },
      reforgestones: {
        GLEAMING_CRYSTAL: { reforgeName: 'Lustrous', itemTypes: 'PICKAXE', reforgeStats: { LEGENDARY: { mining_speed: 50, mining_fortune: 50 } }, reforgeCosts: { LEGENDARY: 100_000 } },
      },
    },
  });
  for (const g of ['AMBER', 'JADE', 'TOPAZ']) { ctx.bazaar.set(`PERFECT_${g}_GEM`, bz(15 * M, 1e4)); }
  ctx.bazaar.set('AMBER_POLISHED_DRILL_ENGINE', bz(60 * M, 1e3));
  ctx.bazaar.set('SAPPHIRE_POLISHED_DRILL_ENGINE', bz(20 * M, 1e3));
  ctx.bazaar.set('GLEAMING_CRYSTAL', bz(2 * M, 1e4));
  return { m, ctx };
}

test('Подобрать вещи (гемы): слоты со своей вещью, «Сейчас» как в окне способа, двигатели и камни по ступеням', () => {
  const { m, ctx } = gemsCase();
  const L = methodLoadout(m, ctx, {}, 'gemstones');
  assert.ok(L, 'калькулятор есть');
  const g = moneyMethods(m, ctx, {}).find(x => x.id === 'gemstones');
  assert.equal(L.now, Math.round(g.coinsPerHour), '«Сейчас» совпадает с окном способа');
  assert.ok(g.tryable, 'в окне способа есть вкладка');
  assert.equal(L.income, L.now, 'без замен доход = сейчас');
  assert.equal(L.cost, 0);
  const ids = L.slots.map(s => s.id);
  for (const id of ['drill', 'engine', 'ref-tool', 'pet', 'gems-0', 'hotm-professional']) assert.ok(ids.includes(id), `${id} в ${ids}`);
  const eng = L.slots.find(s => s.id === 'engine');
  assert.match(eng.cur, /Ruby Polished/);
  assert.equal(eng.options.length, 2, 'Sapphire и Amber: больше нынешнего Ruby');
  assert.deepEqual(eng.options.map(o => o.short), ['Sapphire Polished Drill Engine', 'Amber Polished Drill Engine'], 'короткое имя для плитки слота');
  const gems = L.slots.find(s => s.id === 'gems-0');
  assert.ok(gems.options.some(o => /Flawless/.test(o.title)) && gems.options.some(o => /Perfect/.test(o.title)), JSON.stringify(gems.options.map(o => o.title)));
  assert.ok(L.slots.every(s => s.options.every(o => !('patch' in o))), 'внутренние поправки наружу не уходят');
  assert.equal(L.stats[0].label, 'Mining Speed');
  assert.ok(L.tick && L.tick.ticks >= 4, JSON.stringify(L.tick));
});

test('Подобрать вещи (гемы): набор с заменами — доход, цена, окупаемость и лучшее', () => {
  const { m, ctx } = gemsCase();
  const L0 = methodLoadout(m, ctx, {}, 'gemstones');
  const engI = L0.slots.find(s => s.id === 'engine').options.findIndex(o => /Amber/.test(o.title)) + 1;
  const L = methodLoadout(m, ctx, {}, 'gemstones', `engine:${engI},pet:1,bogus:3,drill:99`);
  assert.equal(L.slots.find(s => s.id === 'engine').pick, engI);
  assert.equal(L.slots.find(s => s.id === 'drill').pick, 0, 'номер вне списка отброшен');
  assert.ok(L.cost >= 60 * M, String(L.cost));
  assert.ok(L.stats[0].value > L.stats[0].now, 'Mining Speed выросла');
  if (L.income > L.now) assert.ok(L.paybackHours > 0);
  // прибавка варианта считается от выбранного набора: у выбранного варианта она 0
  assert.equal(L.slots.find(s => s.id === 'engine').options[engI - 1].gainPerHour, 0);
  assert.ok(L0.bestIncome >= L0.now);
  for (const id of Object.keys(L0.best)) {
    const without = { ...L0.best }; delete without[id];
    const Lw = methodLoadout(m, ctx, {}, 'gemstones', Object.entries(without).map(([k, v]) => `${k}:${v}`).join(','));
    assert.ok(Lw.income < L0.bestIncome, `в лучшем нет бесполезного: ${id}`);
  }
  for (const [id, i] of Object.entries(L0.best)) assert.ok(i >= 1 && i <= L0.slots.find(s => s.id === id).options.length, id);
  const Lb = methodLoadout(m, ctx, {}, 'gemstones', Object.entries(L0.best).map(([k, v]) => `${k}:${v}`).join(','));
  assert.equal(Lb.income, L0.bestIncome, 'набор «лучшее» даёт обещанный доход');
});

test('Подобрать вещи (фарм): броня по Farming Fortune вещей и Elephant', () => {
  const crops = new Map([['WHEAT', 4], ['CARROT_ITEM', 3], ['POTATO_ITEM', 3], ['MELON', 1], ['PUMPKIN', 5], ['SUGAR_CANE', 3], ['NETHER_STALK', 3], ['INK_SACK:3', 4], ['CACTUS', 3], ['MUSHROOM_COLLECTION', 4]]);
  const m = { purse: M, skills: { farming: { level: 50 } }, slayers: {}, dungeons: {}, pets: [{ type: 'BEE', tier: 'LEGENDARY', level: 100, active: true }],
    inv: { inventory: [], armor: [{ id: 'MELON_CHESTPLATE', lore: ['§7Farming Fortune: §a+30 §9(+10)', '§5§lEPIC CHESTPLATE'] }], equipment: [], wardrobe: [], talismans: [] }, mining: {} };
  const ctx = ctxOf({ npc: crops });
  // Farming Fortune частей — из описания NEU: у комплекта 70, 90, 110 и 130, бонус комплекта — справочник
  ctx.items = new Map(ctx.items);
  for (const [k, a, b] of [['MELON', 15, 20], ['CROPIE', 20, 25], ['SQUASH', 25, 30], ['FERMENTO', 30, 35]]) for (const [p, v] of [['HELMET', a], ['CHESTPLATE', b], ['LEGGINGS', b], ['BOOTS', a]]) ctx.items.set(`${k}_${p}`, { id: `${k}_${p}`, name: `${k} ${p}`, lore: [`§7Farming Fortune: §a+${v}`] });
  for (const k of ['CROPIE', 'SQUASH', 'FERMENTO']) for (const p of ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS']) ctx.bin.set(`${k}_${p}`, { price: 5 * M, count: 5 });
  const L = methodLoadout(m, ctx, {}, 'farming');
  assert.ok(L, 'калькулятор фарма есть');
  const armor = L.slots.find(s => s.id === 'armor');
  assert.ok(armor && armor.cur === 'Melon Armor', JSON.stringify(L.slots.map(s => [s.id, s.cur])));
  assert.deepEqual(armor.options.map(o => o.title), ['Melon Armor', 'Cropie Armor', 'Squash Armor', 'Fermento Armor']);
  assert.equal(armor.options[3].cost, 20 * M, 'цена — весь комплект');
  assert.ok(armor.options.every(o => o.gainPerHour > 0));
  assert.ok(L.slots.some(s => s.id === 'pet'), 'Elephant');
  const L2 = methodLoadout(m, ctx, {}, 'farming', 'armor:4');
  assert.equal(L2.stats[0].value - L2.stats[0].now, 130 + 75 - 20, 'комплект Fermento с бонусом против нагрудника Melon, оба без reforge');
  assert.ok(L2.income > L2.now);
});

test('Подобрать вещи: способа без расчёта по вещам нет', () => {
  const { m, ctx } = gemsCase();
  assert.equal(methodLoadout(m, ctx, {}, 'no-such'), null);
  assert.equal(methodLoadout({ ...m, gameMode: 'ironman' }, ctx, {}, 'gemstones'), null);
});
