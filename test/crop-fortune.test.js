// Fortune по культурам: общий + инструмент культуры + Crop Upgrade
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flipSet } from '../src/market/flips.js';
import { CROP_DATA, cropProfits } from '../src/market/crops.js';
import { cropFortunes, cropNextSteps, generalFarmingFortune, loreCropFortunes, loreFarmingFortune, mk3Fortune, setBonusOf } from '../src/market/crop-fortune.js';

const it = (id, name, type, lines) => ({ id, name, count: 1, lore: [...lines, `§6§lLEGENDARY ${type}`] });
const TYPES = { HELI_C: 'CHESTPLATE', HELI_H: 'HELMET', OLD_C: 'CHESTPLATE', NECK: 'NECKLACE', DICER: 'AXE', HOE: 'HOE', CARROT: 'HOE' };
const typeOf = x => TYPES[x.id];
const member = () => ({
  skills: { farming: { level: 60 } },
  jacob: { perks: { double_drops: 13 } },
  pets: [{ type: 'MOOSHROOM_COW', tier: 'LEGENDARY', level: { level: 100 } }, { type: 'ELEPHANT', tier: 'LEGENDARY', level: 20 }, { type: 'RABBIT', level: 100 }],
  garden: { cropUpgrades: { MELON: 8, CARROT: 5 } },
  inv: {
    armor: [it('HELI_C', '§6Helianthus Chestplate', 'CHESTPLATE', ['§7Farming Fortune: §a+300 §9(+20)'])],
    wardrobe: [it('HELI_H', 'Helianthus Helmet', 'HELMET', ['Farming Fortune: +250']), it('OLD_C', 'Melon Chestplate', 'CHESTPLATE', ['Farming Fortune: +80'])],
    equipment: [it('NECK', 'Lotus Necklace', 'NECKLACE', ['Farming Fortune: +40'])],
    talismans: [it('HELIANTHUS_RELIC', 'Helianthus Relic', 'ACCESSORY', ['Farming Fortune: +40']), it('FARMING_TALISMAN', 'Farming Talisman', 'ACCESSORY', ['Farming Fortune: +3'])],
    inventory: [
      it('MELON_DICER_3', 'Bountiful Melon Dicer Mk. III', 'AXE', ['§7Farming Fortune: §a+59 §9(+7) (+32)', '§7Melon Slice Fortune: §6+317']),
      it('THEORETICAL_HOE_CARROT_1', "Gauss Carrot Hoe Mk. I", 'HOE', ['Farming Fortune: +10', 'Carrot Fortune: +56']),
      it('THEORETICAL_HOE_WHEAT_3', "Euclid's Wheat Hoe Mk. III", 'HOE', ['Farming Fortune: +114', 'Wheat Fortune: +277']),
    ],
  },
});

test('строки описания: Farming Fortune и Fortune культуры', () => {
  const dicer = member().inv.inventory[0];
  assert.equal(loreFarmingFortune(dicer), 59);
  assert.deepEqual(loreCropFortunes(dicer), { MELON: 317 });
});

test('общий Fortune: лучшая часть на слот из любого хранилища + Farming ×4 + Anita ×4', () => {
  const g = generalFarmingFortune(member(), typeOf);
  assert.equal(g.armor, 550); // 300 надето + 250 шлем из Wardrobe; Melon Chestplate хуже
  assert.equal(g.equipment, 40);
  assert.equal(g.accessories, 43);
  assert.equal(g.pet, 100); // Mooshroom 100 ур. лучше Elephant 20 ур. (30)
  assert.equal(g.total, 550 + 40 + 43 + 240 + 52 + 100);
  assert.equal(g.armorName, 'Helianthus Chestplate');
});

test('Fortune культуры = общий + инструмент + Crop Upgrade; своё общее число заменяет расчёт', () => {
  const f = cropFortunes(member(), ['MELON', 'CARROT_ITEM', 'CACTUS'], { typeOf });
  const g = 1025;
  assert.equal(f.crops.MELON.total, g + 317 + 59 + 40);
  assert.equal(f.crops.CARROT_ITEM.upgradeLvl, 5); // старый ключ CARROT
  assert.equal(f.crops.CARROT_ITEM.toolTier, 1);
  assert.equal(f.crops.CACTUS.total, g);
  assert.equal(f.crops.CACTUS.toolId, null);
  const own = cropFortunes(member(), ['MELON'], { general: 1000, typeOf });
  assert.equal(own.crops.MELON.total, 1000 + 317 + 59 + 40);
  assert.equal(own.general.custom, true);
});

test('что поднять: Crop Upgrade до 9 и инструмент до Mk. III с ценой и окупаемостью', () => {
  const f = cropFortunes(member(), ['MELON', 'CARROT_ITEM', 'WHEAT'], { typeOf });
  assert.equal(mk3Fortune(f.crops), 317); // медиана 277 и 317 — берётся верхняя
  const row = { id: 'CARROT_ITEM', perHour: 1e6 };
  const price = id => ({ THEORETICAL_HOE_CARROT_3: 5e6, THEORETICAL_HOE_CARROT_1: 1e6 }[id] || 0);
  const next = cropNextSteps(row, f.crops.CARROT_ITEM, { price, mk3Fortune: 277 });
  const up = next.find(x => x.kind === 'upgrade');
  assert.equal(up.fortune, 20);
  assert.equal(up.gain, Math.round(1e6 * 20 / (100 + f.crops.CARROT_ITEM.total)));
  const tool = next.find(x => x.kind === 'tool');
  assert.equal(tool.fortune, 277 - 56);
  assert.equal(tool.cost, 4e6);
  assert.ok(tool.payback > 0);
  assert.deepEqual(cropNextSteps({ id: 'WHEAT', perHour: 1e6 }, { ...f.crops.WHEAT, upgradeLvl: 9 }, { price }), []); // Mk. III и Crop Upgrade 9
});

test('набор флипов: по доходу на монету, в пределах капитала и ордеров', () => {
  const flips = [
    { id: 'BIG', invest: 60e6, perHour: 700e3 },
    { id: 'A', invest: 10e6, perHour: 300e3 },
    { id: 'B', invest: 20e6, perHour: 400e3 },
    { id: 'C', invest: 5e6, perHour: 50e3 },
    { id: 'BAD', invest: 1e6, perHour: 900e3, warning: 'манипуляция' },
  ];
  const s = flipSet(flips, { capital: 62e6, orders: 2 });
  assert.deepEqual(s.ids, ['B', 'A']);
  assert.equal(s.perHour, 700e3);
  assert.equal(s.left, 32e6);
  assert.equal(s.free, 0);
  assert.deepEqual(flipSet(flips, { capital: 62e6, orders: 14 }).ids, ['B', 'A', 'C']);
});

test('общий Fortune: участки Garden, бонус комплекта по частям и Green Bandana (справочник farming-facts)', () => {
  assert.equal(setBonusOf({ HELMET: 'HELIANTHUS_HELMET', CHESTPLATE: 'HELIANTHUS_CHESTPLATE', LEGGINGS: 'HELIANTHUS_LEGGINGS', BOOTS: 'HELIANTHUS_BOOTS' }), 75);
  assert.equal(setBonusOf({ HELMET: 'CROPIE_HELMET', CHESTPLATE: 'CROPIE_CHESTPLATE', BOOTS: 'FARMER_BOOTS' }), 15);
  assert.equal(setBonusOf({ HELMET: 'CROPIE_HELMET' }), 0);
  const g = generalFarmingFortune({ skills: {}, inv: {}, garden: { unlockedPlots: 23, level: 15 }, pets: [{ type: 'MOOSHROOM_COW', tier: 'LEGENDARY', level: 100, heldItem: 'GREEN_BANDANA' }] });
  assert.equal(g.plots, 69);
  assert.equal(g.pet, 160);
  assert.equal(g.total, 229);
  const rose = level => generalFarmingFortune({ skills: { farming: { level: 60 } }, inv: {}, pets: [{ type: 'ROSE_DRAGON', tier: 'LEGENDARY', level }] }).pet;
  assert.equal(rose(200), 220); // 40 + 3 за уровень Farming
  assert.equal(rose(100), 0);
});

test('база урожая из справочника: цветы по 2, пшеница вместе с семенами', () => {
  const base = Object.fromEntries(CROP_DATA.map(c => [c.id, c.drops]));
  assert.deepEqual([base.DOUBLE_PLANT, base.MOONFLOWER, base.WILD_ROSE, base.WHEAT], [2, 2, 2, 1]);
  assert.ok(CROP_DATA.every(c => c.drops > 0));
  const ctx = { bazaar: new Map(), npc: new Map([['WHEAT', 2], ['SEEDS', 1]]), items: null };
  const w = cropProfits(ctx, 100).find(c => c.id === 'WHEAT');
  assert.ok(Math.abs(w.perHour / w.items - 3.5) < 1e-6, 'пшеница 2 + 1,5 семени по 1');
});
