import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRoadmap } from '../src/advisor/index.js';
import { ownercatMember } from './fixtures/ownercat.js';

const ESS_HOT = { type: 'Crimson', 1: 170, 2: 190, 3: 215, 4: 240, 5: 270, 6: 300, 7: 340, 8: 390, 9: 440, 10: 500,
  items: { 4: ['SKYBLOCK_COIN:10000'], 5: ['SKYBLOCK_COIN:25000'], 6: ['SKYBLOCK_COIN:50000'], 7: ['SKYBLOCK_COIN:100000'], 8: ['SKYBLOCK_COIN:250000', 'HEAVY_PEARL:3'], 9: ['SKYBLOCK_COIN:500000', 'HEAVY_PEARL:4'], 10: ['SKYBLOCK_COIN:1000000', 'HEAVY_PEARL:5'] } };
const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
const constants = { essencecosts: Object.fromEntries(SLOTS.map(s => [`HOT_CRIMSON_${s}`, ESS_HOT])) };

function member(stars) {
  const m = ownercatMember();
  m.crimson.barbarianRep = 3500; // открыт Burning
  m.crimson.kuudra = { ...(m.crimson.kuudra || {}), burning: 1 }; // и пройден: броню Burning можно надеть
  m.inv.wardrobe = [...(m.inv.wardrobe || []), ...SLOTS.map((s, i) => ({ id: `HOT_CRIMSON_${s}`, name: `Hot Crimson ${s}`, rarity: 'LEGENDARY', stars: stars[i] }))];
  return m;
}
const step = (m, prices) => buildRoadmap(m, null, null, { price: id => prices[id] || 0, constants, itemName: id => id.toLowerCase() }).find(s => s.id === 'gear-kuudra-armor');
const norm = s => ({ ...s, how: s.how.map(l => l.replace(/[\u00a0\u202f]/g, ' ')) }); // ru-RU ставит неразрывные пробелы в числах

test('своя Hot Crimson: шаг «улучши свою» с точной ценой престижа и звёзд, сравнение с покупкой', () => {
  const prices = { ESSENCE_CRIMSON: 1000, KUUDRA_TEETH: 50_000, HEAVY_PEARL: 100_000, ...Object.fromEntries(SLOTS.map(s => [`BURNING_CRIMSON_${s}`, 40e6])), ...Object.fromEntries(SLOTS.map(s => [`HOT_CRIMSON_${s}`, 5e6])) };
  const s = norm(step(member([10, 10, 10, 10]), prices));
  assert.match(s.title, /Улучши свою броню Kuudra: Hot Crimson → Burning Crimson/);
  assert.ok(!/Aurora/.test(s.title), 'в заголовке только свой сет');
  // 10★ на всех частях — остаётся только престиж: 4 × (800 эссенции, 20 зубов, 5 млн)
  assert.equal(s.cost, 4 * (800 * 1000 + 20 * 50_000 + 5e6));
  assert.ok(s.how[0].includes('3 200 эссенции Crimson, 80 Kuudra Teeth'), s.how[0]);
  assert.ok(s.how.some(l => /престиж/.test(l) && /Blacksmith/.test(l)));
  assert.ok(s.how.some(l => /купить готовый Burning Crimson ~160/.test(l)), s.how.join('\n'));
  assert.ok(!s.how.some(l => /пройти Kuudra Burning/.test(l)), 'тир уже пройден — требование не повторяем');
  assert.equal(s.itemNames.KUUDRA_TEETH, 'kuudra_teeth');
});

test('звёзды до 10 входят в цену; если готовая броня намного дешевле — советуем купить', () => {
  const prices = { ESSENCE_CRIMSON: 1000, KUUDRA_TEETH: 50_000, HEAVY_PEARL: 100_000, BURNING_CRIMSON_HELMET: 1e6, BURNING_CRIMSON_CHESTPLATE: 1e6, BURNING_CRIMSON_LEGGINGS: 1e6, BURNING_CRIMSON_BOOTS: 1e6 };
  const s = norm(step(member([0, 7, 10, 10]), prices));
  assert.match(s.title, /выгоднее купить/);
  const helm = s.how.find(l => l.startsWith('шлем'));
  assert.match(helm, /звёзды 0→10 \(3 055 эссенции, 12 Heavy Pearl\)/);
});

test('тир Kuudra не пройден: шага улучшения брони нет, в шаге Kuudra сказано, что сначала пройти тир', () => {
  const m = member([10, 10, 10, 10]);
  m.crimson.kuudra = { ...m.crimson.kuudra, burning: 0 };
  const prices = { ESSENCE_CRIMSON: 1000, KUUDRA_TEETH: 50_000 };
  const steps = buildRoadmap(m, null, null, { price: id => prices[id] || 0, constants, itemName: id => id.toLowerCase() });
  assert.ok(!steps.find(s => s.id === 'gear-kuudra-armor'), 'улучшать броню рано');
  const k = steps.find(s => s.id === 'kuudra');
  assert.ok(k.how.some(l => /Пройди Kuudra Burning/.test(l)), k.how.join('\n'));
});

test('репутации не хватает: улучшение брони ждёт, шаг репутации объясняет почему', () => {
  const m = member([10, 10, 10, 10]);
  m.crimson.barbarianRep = 1500; m.crimson.mageRep = 0; // открыт только Hot
  m.crimson.kuudra = { ...m.crimson.kuudra, burning: 0 };
  const steps = buildRoadmap(m, null, null, { price: () => 0, constants, itemName: id => id.toLowerCase() });
  assert.ok(!steps.find(s => s.id === 'gear-kuudra-armor'));
  const r = steps.find(s => s.id === 'crimson-rep');
  assert.ok(r && r.how.some(l => /улучшать пока рано/.test(l)), r?.how.join('\n'));
});

// ---------- сет, которого у игрока нет ----------
const { makeCtx, collectOwned } = await import('../src/advisor/lib/util.js');
const { kuudraDeal } = await import('../src/advisor/lib/rules/gear.js');
const { kuudraFreshLines } = await import('../src/advisor/lib/rules/kuudra-upgrade.js');
// звёзды 1–10 обычной части по вики Crimson Armor: 555 эссенции, 9 Heavy Pearl, 1 935 000 монет
const ESS_BASIC = { type: 'Crimson', 1: 30, 2: 35, 3: 40, 4: 45, 5: 50, 6: 55, 7: 60, 8: 70, 9: 80, 10: 90, items: { 4: ['SKYBLOCK_COIN:10000'], 5: ['SKYBLOCK_COIN:25000'], 6: ['SKYBLOCK_COIN:50000'], 7: ['SKYBLOCK_COIN:100000'], 8: ['SKYBLOCK_COIN:250000', 'HEAVY_PEARL:2'], 9: ['SKYBLOCK_COIN:500000', 'HEAVY_PEARL:3'], 10: ['SKYBLOCK_COIN:1000000', 'HEAVY_PEARL:4'] } };
const FAMILIES = ['CRIMSON', 'AURORA', 'TERROR', 'FERVOR', 'HOLLOW'];
const costs = { essencecosts: Object.fromEntries(FAMILIES.flatMap(f => SLOTS.flatMap(s => [[`${f}_${s}`, ESS_BASIC], [`HOT_${f}_${s}`, ESS_HOT]]))) };
const MATERIALS = { ESSENCE_CRIMSON: 1000, KUUDRA_TEETH: 10_000, HEAVY_PEARL: 400_000 };
const setAt = (base, price) => Object.fromEntries(SLOTS.map(s => [`${base}_${s}`, price]));
/** ctx игрока без частей Kuudra: cls — класс Dungeons, liquid — деньги, mode — режим профиля */
function fresh(cls, prices, { liquid = 1e9, mode = null, stock = 0 } = {}) {
  const m = ownercatMember();
  m.dungeons.selectedClass = cls; m.gameMode = mode;
  m.inv = { inventory: stock ? [{ id: 'HEAVY_PEARL', name: 'Heavy Pearl', count: stock }] : [] };
  m.pets = [];
  return { ...makeCtx(m, null, null, { price: id => prices[id] || 0, constants: costs, itemName: id => id.toLowerCase() }), owned: collectOwned(m), liquid };
}
const linesOf = (ctx, d) => kuudraFreshLines(ctx, d.plan, d.name).map(l => l.replace(/[\u00a0\u202f]/g, ' '));
// Basic → Hot, четыре части: 4 × (705 эссенции, 10 Kuudra Teeth, 9 Heavy Pearl, 3 935 000 монет)
const RAISE = 4 * (705 * 1000 + 10 * 10_000 + 9 * 400_000 + 3_935_000);

test('Hot-сет с нуля: собрать самому дешевле готового — цена и шаги этого пути, сет своего класса', () => {
  const ctx = fresh('berserk', { ...MATERIALS, ...setAt('CRIMSON', 5e5), ...setAt('HOT_CRIMSON', 17e6), ...setAt('HOT_FERVOR', 1e6) }), d = kuudraDeal(ctx, 1);
  assert.equal(d.fam, 'CRIMSON');
  assert.deepEqual(d.ids, SLOTS.map(s => `HOT_CRIMSON_${s}`));
  assert.equal(d.cost, 2e6 + RAISE);
  assert.equal(d.plan.buyCost, 68e6);
  const how = linesOf(ctx, d);
  assert.match(how[0], /Дешевле собрать самому: Crimson Armor на Auction House ~2 млн, затем поднять до тира Hot/);
  assert.match(how[1], /Готовый сет на Auction House — ~68 млн/);
  assert.match(how[2], /2 820 эссенции Crimson, 40 Kuudra Teeth, 36 Heavy Pearl и 15,74 млн/);
});

test('Hot-сет с нуля: готовый почти по цене материалов — купить готовый', () => {
  const ctx = fresh('berserk', { ...MATERIALS, ...setAt('CRIMSON', 5e5), ...setAt('HOT_CRIMSON', 9e6) }), d = kuudraDeal(ctx, 1), how = linesOf(ctx, d);
  assert.equal(d.cost, 36e6);
  assert.match(how[0], /Купить: Hot Crimson Armor .*~36 млн на Auction House/);
  // на готовый денег нет, а на свой хватает: разница в 5% уже стоит возни
  const poor = fresh('berserk', { ...MATERIALS, ...setAt('CRIMSON', 5e5), ...setAt('HOT_CRIMSON', 10e6) }, { liquid: 37e6 });
  assert.equal(kuudraDeal(poor, 1).plan.cheaper, 'upgrade');
});

test('готового сета класса нет в продаже: цена — своего пути, а не чужого сета', () => {
  // танку нужен Fervor: Hot Fervor на Auction House нет, а Hot Crimson есть и дешёвый
  const ctx = fresh('tank', { ...MATERIALS, ...setAt('FERVOR', 25e4), ...setAt('HOT_CRIMSON', 5e6) }), d = kuudraDeal(ctx, 1), how = linesOf(ctx, d);
  assert.equal(d.fam, 'FERVOR');
  assert.equal(d.cost, 1e6 + RAISE);
  assert.match(how.join('\n'), /Готового сета Hot Fervor на Auction House сейчас нет/);
  // нет и обычных частей: цены нет, честно говорим, откуда они
  const none = fresh('tank', { ...MATERIALS, ...setAt('HOT_CRIMSON', 5e6) }), dn = kuudraDeal(none, 1);
  assert.equal(dn.cost, 0);
  assert.match(linesOf(none, dn).join('\n'), /на Auction House сейчас нет\. Части Fervor Armor падают в платных сундуках Kuudra, до тира Hot каждую поднимает кузнец/);
});

test('части одного тира есть не все: части названы по именам', () => {
  const prices = { ...MATERIALS, ...setAt('CRIMSON', 5e5), CRIMSON_HELMET: 0, ...setAt('HOT_CRIMSON', 0), HOT_CRIMSON_HELMET: 9e6 };
  const ctx = fresh('berserk', prices), d = kuudraDeal(ctx, 1);
  assert.equal(d.cost, 9e6 + 1.5e6 + RAISE * 0.75);
  assert.match(linesOf(ctx, d)[0], /самому: hot_crimson_helmet, crimson_chestplate, crimson_leggings, crimson_boots на Auction House/);
});

test('Ironman: Basic из сундуков и кузнец, Heavy Pearl — 3 в сутки у The Matriarch', () => {
  const ctx = fresh('berserk', {}, { mode: 'ironman' }), d = kuudraDeal(ctx, 1), how = linesOf(ctx, d).join('\n');
  assert.equal(d.cost, 0);
  assert.equal(d.plan.days, 12, '36 жемчужин по 3 в сутки');
  assert.match(how, /части Crimson Armor падают в платных сундуках Kuudra, до тира Hot каждую поднимает кузнец/);
  assert.match(how, /Heavy Pearl даёт The Matriarch на Crimson Isle, 3 в реальные сутки: осталось копить ~12 дней/);
  assert.ok(!/Auction House|Bazaar/.test(how), how);
  assert.equal(kuudraDeal(fresh('berserk', {}, { mode: 'ironman', stock: 30 }), 1).plan.days, 2, 'свои 30 уже не копить');
});
