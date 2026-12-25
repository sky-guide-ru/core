// Цифры «Заработка», сверенные с вики fandom 23.11.2026: Vanquisher, Composter, редкие культуры, вредители, купоны Agatha,
// RNG-метры слееров и данжей, сокровища рыбалки.
import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { METHODS } from '../src/market/methods.js'; // первым: у методов циклические импорты, как в остальных тестах
import { parseBazaar } from '../src/market/bazaar.js';
import { meterPerRun, bestMeterTarget } from '../src/market/drop-income.js';
import { killsPerVanquisher, CRIMSON_METHODS } from '../src/market/methods-crimson.js';
import { combatLoot } from '../src/market/loot-view.js';
import { pestGear } from '../src/market/crop-fortune.js';
import { composterProfit, rareCropIncome, pestRate, pestValue, RARE_CROPS, PEST_KINDS, MISC_METHODS } from '../src/market/methods/misc.js';
import { METERS, SLAYER_XP, slayerTiers, floorValue, kuudraKeyCost } from '../src/market/methods/combat.js';
import { treasureIncome } from '../src/market/methods/fishing.js';
import { createSoldStore } from '../src/market/auctions.js';

// Срез справочника с боевым дропом (слееры, сундуки данжей): тот же, что в combat-money.test.js
const CATALOG = JSON.parse(fs.readFileSync(new URL('./fixtures/combat-catalog.json', import.meta.url), 'utf8'));
const NOW = 1_800_000_000_000;

function ctxWith(bz = {}) {
  const products = {};
  for (const [id, [buy, sell, week]] of Object.entries(bz)) {
    products[id] = {
      product_id: id,
      sell_summary: [{ amount: 100, pricePerUnit: sell, orders: 5 }], buy_summary: [{ amount: 100, pricePerUnit: buy, orders: 5 }],
      quick_status: { productId: id, buyPrice: buy, sellPrice: sell, buyMovingWeek: week, sellMovingWeek: week },
    };
  }
  return { bazaar: parseBazaar({ products }), bin: new Map(), sold: createSoldStore(), history: {}, binHistory: {}, npc: new Map(), items: new Map(), tax: 0.01125, now: NOW, catalog: CATALOG };
}
const armor = set => ({ inv: { armor: ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => ({ id: `${set}_${s}` })) } });

test('Vanquisher: 1/640 с защитой от невезения — в среднем ≈506 убийств, дроп из справочника: 2 Nether Star (CORRUPTED_NETHER_STAR, вики 0.27.3)', () => {
  const k = killsPerVanquisher();
  assert.ok(k > 490 && k < 520, `убийств на Vanquisher: ${k}`);
  assert.ok(killsPerVanquisher(1.2) < k, 'питомец Kuudra сокращает');
  const stars = combatLoot(CATALOG).mobs.vanquisher.filter(d => /NETHER_STAR/.test(d.id));
  assert.deepEqual(stars.map(d => [d.id, d.qty, d.chance]), [['CORRUPTED_NETHER_STAR', 2, 1]], 'NETHER_STAR (другая вещь с тем же названием) не считается, двойного счёта нет');
});

test('«Охота на Vanquisher» считается по дропу справочника (2 Nether Star), без справочника — не считается', () => {
  const m = CRIMSON_METHODS.find(x => x.id === 'crimson-vanquisher');
  const ctx = ctxWith({ CORRUPTED_NETHER_STAR: [300_000, 290_000, 1e5] });
  const r = m.compute(ctx);
  assert.ok(r && r.coinsPerHour > 0, 'способ посчитан');
  assert.match(r.detail, /\(2 Nether Star\)/);
  assert.equal(m.compute({ ...ctx, catalog: null }), null);
});

test('ключ Kuudra: 2 Nether Star считаются по цене CORRUPTED_NETHER_STAR', () => {
  // Hot: 4 Enchanted Red Sand или Enchanted Mycelium (вики Barbarian_Emissary и Mage_Emissary, NEU), скидка 5% — с репутации 1000, которая для него и нужна
  const ctx = ctxWith({ CORRUPTED_NETHER_STAR: [300_000, 290_000, 1e5], ENCHANTED_RED_SAND: [1000, 900, 1e6], ENCHANTED_MYCELIUM: [1200, 1100, 1e6] });
  assert.equal(kuudraKeyCost(ctx, 'hot'), 380_000 + 4 * 1000 + 2 * 300_000, 'фракции нет — дешевле из двух');
  assert.equal(kuudraKeyCost(ctx, 'hot', { crimson: { faction: 'mages', mageRep: 3000, barbarianRep: 12_000 } }), 360_000 + 4 * 1200 + 2 * 300_000, 'своя фракция и её репутация');
});

test('Composter: Condensed Fermento (180 000 органики) только с Organic Matter Cap', () => {
  const ctx = ctxWith({ CONDENSED_FERMENTO: [1000, 900, 1e6], WHEAT: [100, 90, 1e6], BIOFUEL: [3000, 2900, 1e6], COMPOST: [30_000, 29_000, 1e6] });
  assert.equal(composterProfit(ctx, {}).om.id, 'WHEAT', 'без улучшения не влезает');
  assert.equal(composterProfit(ctx, { organic_matter_cap: 5 }).om.id, 'CONDENSED_FERMENTO', '40 000 + 5×30 000 = 190 000');
});

test('редкие культуры: шанс по числу частей брони (вики), доход = блоки × шанс × цена', () => {
  const fer = RARE_CROPS.find(r => r.id === 'FERMENTO');
  assert.deepEqual(fer.chance, [0.00005, 0.00006, 0.00007]);
  const ctx = ctxWith({ CROPIE: [30_000, 28_000, 1e7], SQUASH: [90_000, 85_000, 1e7], FERMENTO: [300_000, 290_000, 1e7], HELIANTHUS: [320_000, 300_000, 1e7] });
  const rows = rareCropIncome(ctx, armor('FERMENTO'));
  const f = rows.find(r => r.id === 'FERMENTO');
  assert.equal(f.pieces, 4);
  assert.equal(f.chance, 0.00007);
  assert.ok(Math.abs(f.perHour[1] - 19.5 * 3600 * 0.9 * 0.00007 * f.unit) < 1);
  const tater = rareCropIncome(ctx, armor('MELON')).find(r => r.id === 'CROPIE');
  assert.ok(tater.have && tater.chance === 0.0005, 'MELON_* — это Tater Armor');
  const m = MISC_METHODS.find(x => x.id === 'crop-rare-drops').compute(ctx, armor('FERMENTO'));
  assert.ok(m.coinsPerHour > 0 && !/не сверено/.test(m.detail));
});

test('Pests: дроп из справочника, культуры растут с Farming Fortune, редкие — нет (с 0.27.3 их поднимает Overbloom)', () => {
  assert.equal(PEST_KINDS.length, 13);
  const ctx = ctxWith({ ENCHANTED_NETHER_STALK: [500, 480, 1e7], ENCHANTMENT_PESTERMINATOR_1: [2_000_000, 1_900_000, 1e4], COMPOST: [30_000, 29_000, 1e6], CHEESE_FUEL: [20_000, 19_000, 1e6] });
  const low = pestValue(ctx, 12, 0), high = pestValue(ctx, 12, 825);
  assert.equal(high.rare, low.rare);
  assert.ok(Math.abs(high.crops / low.crops - 103 / 3) < 1e-6, 'Beetle: 3 + 1 за каждые 8,25 Farming Fortune');
  assert.equal(low.top[0].id, 'ENCHANTMENT_PESTERMINATOR_1');
  assert.ok(Math.abs(low.top[0].perPest - low.top[0].unit * 0.07 / 13) < 1);
  assert.ok(low.common > 0.1 * 29_000, 'Tasty Cheese (CHEESE_FUEL) тоже считается');
  assert.equal(pestValue(ctx, 5, 0).count, 5, 'с Garden 5 — 5 видов');
  assert.equal(pestValue({ ...ctx, catalog: null }, 12, 0), null);
  const meth = MISC_METHODS.find(x => x.id === 'pests').compute(ctx, { garden: { experience: 1e9 } }, { farmingFortune: 1800 });
  for (const t of meth.top) assert.ok(t.perHour <= meth.coinsPerHour, 'вклад дропа не больше дохода метода');
  assert.ok(meth.luckShare > 0 && meth.luckShare < 1);
});

test('Pests в час: перерыв 5 минут, вещи Pesthunter и Pest Vest сокращают его', () => {
  const none = pestRate();
  assert.equal(none.cooldown, 300);
  assert.ok(none.perHour > 10.9 && none.perHour < 11.2);
  assert.ok(Math.abs(pestRate([], 150).perHour / none.perHour - 2.5) < 1e-9, '150 Bonus Pest Chance — в среднем 2,5 Pest за раз');
  const typeOf = it => it.type;
  const it = (id, type, bpc, ff = 0) => ({ id, type, lore: [`§7Farming Fortune: §a+${ff}`, `§7Bonus Pest Chance: §2+${bpc}%`] });
  const inv = { armor: [it('HELIANTHUS_HELMET', 'HELMET', 20, 35)], wardrobe: [it('BIOHAZARD_HELMET', 'HELMET', 23.5)],
    equipment: [it('PESTHUNTERS_CLOAK', 'CLOAK', 5), it('PEST_VEST', 'CLOAK', 10), it('PESTHUNTERS_BELT', 'BELT', 5), it('PESTHUNTERS_NECKLACE', 'NECKLACE', 5), it('PESTHUNTERS_GLOVES', 'GLOVES', 5)],
    talismans: [it('PESTHUNTER_RING', 'ACCESSORY', 40), it('PESTHUNTER_RELIC', 'ACCESSORY', 80)] };
  const g = pestGear({ inv }, typeOf);
  assert.equal(g.equip, 25);
  assert.equal(g.farm, 100, 'шлем с Farming Fortune, а не Biohazard, и один аксессуар ступени Pesthunter');
  assert.ok(Math.abs(pestRate(g.gear).cooldown - 165) < 1e-9, 'плащ и Pest Vest — один слот');
});

test('купоны Agatha: 10–45 за конкурс, нужен Foraging 12', () => {
  const ctx = ctxWith({ AGATHA_COUPON: [60_000, 55_000, 1e6] });
  const meth = MISC_METHODS.find(x => x.id === 'galatea-coupons');
  const r = meth.compute(ctx, {});
  assert.ok(r.coinsPerHour > 20 * 50_000 && r.coinsPerHour < 31 * 60_000);
  assert.ok(meth.req({ skills: { foraging: { level: 11 } } }).some(x => /12/.test(x.text) && !x.ok));
});

test('RNG-метр: формула вики (×(1+2·заполнение), гарантия на полной шкале) и выбор цели', () => {
  const m = meterPerRun(0.001, 1, 1000);
  assert.ok(m.cycleRuns < 1000 && m.perRun > m.natural);
  assert.equal(SLAYER_XP[4], 500);
  assert.ok(METERS.slayer.enderman.JUDGEMENT_CORE > 800_000);
  assert.ok(METERS.catacombs.M7.NECRON_HANDLE > 200_000);
  const best = bestMeterTarget([
    { id: 'A', name: 'A', chance: 0.001, value: 1_000_000 },
    { id: 'B', name: 'B', chance: 0.001, value: 50_000_000 },
    { id: 'C', name: 'C', chance: 0.2, value: 1e9 }, // частый — метр не ставим
  ], { A: 100_000, B: 100_000, C: 1000 }, 500);
  assert.equal(best.id, 'B');
  assert.ok(best.lift > 0);
  // базовый шанс 3,5% с Magic Find стал 5,7% — цель метра всё равно законная
  assert.equal(bestMeterTarget([{ id: 'D', name: 'D', chance: 0.057, value: 1e6, rare: true }], { D: 10_000 }, 500)?.id, 'D');
});

test('слееры: RNG-метр прибавляет доход только с T3, у данжей — с заходов S+', () => {
  const ctx = ctxWith({ JUDGEMENT_CORE: [600_000_000, 580_000_000, 50], NULL_SPHERE: [1000, 900, 1e6] });
  const m = { slayers: { enderman: { level: 9, kills: { 1: 1, 2: 1, 3: 1, 4: 1 } }, wolf: { level: 9, kills: { 4: 1 } } } };
  const tiers = slayerTiers(ctx, m, 'enderman');
  assert.equal(tiers.find(t => t.tier === 2).meter, null);
  const t4 = tiers.find(t => t.tier === 4);
  assert.equal(t4.meter?.id, 'JUDGEMENT_CORE');
  assert.ok(t4.meter.lift[0] > 0);
  const ctx2 = ctxWith({ NECRON_HANDLE: [500_000_000, 480_000_000, 50] });
  const f7 = floorValue(ctx2, 'F7');
  assert.equal(f7.meter?.id, 'NECRON_HANDLE');
  const run = METHODS.find(x => x.id === 'dungeon-f7').compute(ctx2, { dungeons: { catacombs: { level: 24 }, floors: { 6: 1 } } });
  assert.ok(Math.abs(run.range[0] - (f7.net + f7.meter.lift) * run.actionRate[0]) < 1, 'доход в час — заход вместе с прибавкой метра');
});

test('сокровища рыбалки: 90% Good Catch, 10% Great Catch, шанс от уровня Fishing', () => {
  const ctx = ctxWith({ ENCHANTED_DIAMOND: [1500, 1400, 1e7], ENCHANTED_GOLD: [600, 550, 1e7] });
  const r = treasureIncome(ctx, 'water', 200, 5);
  assert.ok(Math.abs(r.treasures - 200 * 5 / 100) < 1e-9, 'уловов без существа столько же, сколько существ (шанс существа 50%)');
  assert.ok(r.perTreasure > 0 && r.perTreasure < 1000);
});
