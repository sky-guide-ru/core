// Разделы не спорят между собой (обход сайта 23.12): Power, гемы, Kuudra, Fairy Souls, «Что продать», аксессуары Ironman.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maxwellAnalysis } from '../src/analysis/maxwell.js';
import { accessoryRules, stoneToOpen } from '../src/advisor/lib/rules/economy.js';
import { buildKit } from '../src/calc/kit.js';
import { gemPlan, gemCandidates } from '../src/calc/gems.js';
import { gemRules } from '../src/advisor/lib/rules/gear.js';
import { crimsonRules, KUUDRA_TIERS } from '../src/advisor/lib/rules/combat.js';
import { KUUDRA_TIERS as CATALOG_TIERS } from '../src/catalog/armor.js';
import { SBXP, sbxpPlan } from '../src/analysis/sbxp.js';
import { analyzeSell } from '../src/stash/sell.js';
import { accSteps } from '../src/parse/acc-meta.js';

const sword = { id: 'LIVID_DAGGER', uuid: 'L', name: 'Livid Dagger', lore: ['§7Damage: §c+210', '§7Strength: §c+160', '§7Crit Chance: §c+100%', '§7Crit Damage: §c+50%', '§6§lLEGENDARY SWORD'], enchants: {} };
const fighter = (selectedPower, unlockedPowers) => ({
  skills: { combat: { level: 50 } }, slayers: {}, pets: [], magicalPower: 1000, selectedPower, unlockedPowers,
  dungeons: { selectedClass: 'berserk', floors: { 5: 1 }, catacombs: { level: 20 } }, // Livid Dagger — после F5
  inv: { armor: [], equipment: [], wardrobeSets: [], equipmentSets: [], loadouts: [], inventory: [sword], enderChest: [], backpacks: {} },
});

// План и «Аксессуары» с одними и теми же ценами камней: шаги про Power и разбор Maxwell
function powerSides(m, { price = () => 1000, liquid = 1e9, steps: buys = [] } = {}) {
  const steps = [], kit = buildKit(m, {}), ctx = { m, market: true, hasPrices: true, liquid, kit: () => kit, buy: price, price, opts: {}, acc: { steps: buys, missing: [] } };
  accessoryRules(ctx, s => steps.push(s));
  return { step: id => steps.find(s => s.id === id), mx: maxwellAnalysis(m, { kit, stone: c => stoneToOpen(ctx, c) }) };
}

test('Power: Accessories и план называют одну и ту же лучшую из открытых', () => {
  const all = ['silky', 'strong', 'bloody', 'forceful', 'shaded', 'hurtful'];
  let switched = 0;
  for (const sel of all) for (const cata of [20, 30]) {
    const m = fighter(sel, all); m.dungeons.catacombs.level = cata;
    const { step, mx } = powerSides(m), plan = step('mp-power-switch');
    assert.equal(!!mx.now, !!plan, sel);
    if (plan) {
      switched++;
      assert.ok(plan.title.startsWith(`Смени Power на ${mx.now.power}: ${mx.now.text}`), plan.title);
      assert.ok(mx.now.hitGain >= 0.03);
      const open = mx.powers.filter(p => p.unlocked && p.fits);
      assert.ok(open.every(p => p.hitGain <= mx.now.hitGain), 'сильнее всех открытых');
      assert.ok(mx.tips.some(t => t.includes(mx.now.power)));
    }
    assert.equal(mx.powers.find(p => p.selected).hitGain, 0);
  }
  assert.ok(switched > 0);
});

test('Power: открытая — «сейчас», закрытая сильнее — «открой за камни», одну и ту же называют план и Accessories', () => {
  const m = fighter('silky', ['silky', 'bloody']); m.dungeons.catacombs.level = 30;
  const { step, mx } = powerSides(m), stone = step('mp-power-stone');
  assert.equal(mx.now?.power, 'Bloody');
  assert.ok(step('mp-power-switch').title.startsWith('Смени Power на Bloody'));
  assert.ok(mx.later.hitGain > mx.now.hitGain && !mx.powers.find(p => p.power === mx.later.power).unlocked);
  assert.ok(stone.title.startsWith(`Открой Power ${mx.later.power}: `), stone.title);
  assert.equal(stone.cost, 9000, 'девять камней');
  assert.deepEqual(stone.items, [mx.later.stone]);
  // девять камней дороже половины всех денег — не совет ни в плане, ни в «Аксессуарах»
  const poor = powerSides(m, { price: () => 1e6, liquid: 17e6 });
  assert.equal(poor.step('mp-power-stone'), undefined);
  assert.equal(poor.mx.later, null);
  assert.equal(powerSides(m, { price: () => 1e6, liquid: 18e6 }).step('mp-power-stone').cost, 9e6);
  // дешёвые аксессуары дают на те же деньги больше — сначала они; дорогие — после Power
  const order = cost => { const p = powerSides(m, { price: () => 1e6, liquid: 40e6, steps: [{ kind: 'buy', id: 'A', name: 'A', rarity: 'RARE', cost, gain: 12 }] }); return p.step('mp-power-stone').priority - p.step('mp-cheap').priority; };
  assert.ok(order(50_000) < 0 && order(18e6) > 0, `${order(50_000)}, ${order(18e6)}`);
  // лучшая уже выбрана — менять не нужно, и открыть нечего
  const s = fighter('scorching', ['scorching']), top = powerSides(s);
  assert.ok(!top.step('mp-power-switch') && !top.mx.now);
  assert.ok(top.mx.later || top.mx.tips.some(t => /Менять не нужно/.test(t)));
  // выбрана Power, которой в справочнике ещё нет: со «статами 0» любая другая казалась бы сильнее — не советуем ничего
  const odd = powerSides(fighter('brand_new', ['brand_new', 'bloody']));
  assert.ok(!odd.step('mp-power-switch') && !odd.step('mp-power-stone') && !odd.step('mp-power') && !odd.mx.now && !odd.mx.later);
  assert.ok(powerSides(fighter(null, ['bloody'])).step('mp-power').title.endsWith('Bloody'), 'Power не выбрана — сравнение с игрой без Power');
});

test('Гемы: шаг плана не дороже выгодных шагов Снаряжения', () => {
  const COSTS = { HYPERION: { SAPPHIRE_0: [], COMBAT_0: ['SKYBLOCK_COIN:250000'] }, GEMSTONE_GAUNTLET: { JADE_0: [], AMBER_0: [], TOPAZ_0: [] } };
  const gear = { worn: { armor: [], equipment: [] }, armorSets: [], equipment: [], weapons: [{ id: 'HYPERION', name: 'Hyperion', rarity: 'LEGENDARY', gems: {} }], tools: [{ id: 'GEMSTONE_GAUNTLET', name: 'Gemstone Gauntlet', rarity: 'MYTHIC', gems: {} }] };
  const price = id => (/^FINE/.test(id) ? 900_000 : /^FLAWLESS/.test(id) ? 9e6 : /^PERFECT/.test(id) ? 40e6 : 10_000);
  const steps = [];
  const ctx = { gear, m: { inv: {} }, price, market: true, liquid: 10e6, opts: { constants: { gemstonecosts: COSTS } } };
  gemRules(ctx, s => steps.push(s));
  const g = gemPlan(gemCandidates(gear, ctx.m, () => ({ role: 'mining' })), { costs: COSTS, price, coins: 10e6 });
  assert.ok(g.summary.budget.steps > 0 && g.summary.budget.steps < 5);
  assert.ok(steps[0].cost <= 10e6 * 0.2, `шаг плана ${steps[0].cost} укладывается в 20% денег`);
});

test('Kuudra: таблица тиров одна, непройденный тир — «пройди», доход — из «Заработка»', () => {
  assert.equal(KUUDRA_TIERS, CATALOG_TIERS);
  const run = (kuudra, methods, market = true) => {
    const steps = [];
    crimsonRules({ m: { crimson: { faction: 'mages', mageRep: 1500, kuudra, dojo: {} } }, market, opts: { moneyMethods: methods }, owned: new Map() }, s => steps.push(s));
    return steps.find(s => s.id === 'kuudra');
  };
  const methods = [{ id: 'kuudra-basic', available: true, coinsPerHour: 9e6 }, { id: 'kuudra-hot', available: true, coinsPerHour: 4e6 }];
  const first = run({ basic: 5 }, methods);
  assert.match(first.title, /пройди Hot/);
  assert.ok(first.how.some(h => /выгоднее Basic/.test(h)));
  const both = run({ basic: 5, hot: 3 }, methods);
  assert.match(both.title, /фарми Hot/);
  assert.ok(both.how.some(h => /выгоднее Basic/.test(h)));
  const richHot = [{ ...methods[0], coinsPerHour: 4e6 }, { ...methods[1], coinsPerHour: 20e6 }];
  assert.ok(!run({ basic: 5 }, richHot).how.some(h => /выгоднее/.test(h)), 'новый тир доходнее пройденного');
  assert.ok(!run({ basic: 5, hot: 3 }, methods, false).how.some(h => /выгоднее/.test(h)), 'Ironman без цен рынка');
});

test('Fairy Souls: предел SkyBlock XP — 59 обменов по 10', () => {
  assert.equal(SBXP.fairyMax, 590);
  const row = sbxpPlan({ sbLevel: 100, fairySouls: { exchanges: 52, unspent: 0 }, skills: {} }).rows.find(r => r.id === 'fairy');
  assert.equal(row.have, 520);
  assert.equal(row.max, 590);
});

test('«Что продать» не предлагает единственный Abiphone', () => {
  const phone = { id: 'ABIPHONE_X_PLUS', name: 'Abiphone X Plus', count: 1, lore: ['§6§lLEGENDARY'] };
  const o = { bin: () => ({ price: 5e6, count: 9 }), name: id => id };
  const sell = n => analyzeSell({ inv: { inventory: Array(n).fill(phone) } }, o).items;
  assert.equal(sell(1).length, 0);
  assert.equal(sell(2)[0].count, 1);
});

test('Ironman: аксессуар с невыполненным требованием не советуется', () => {
  const steps = [];
  const items = new Map([['LOCKED_TALISMAN', { requirements: [{ type: 'SLAYER', slayer_boss_type: 'zombie', level: 7 }] }], ['FREE_TALISMAN', { requirements: [] }]]);
  const missing = ['LOCKED_TALISMAN', 'FREE_TALISMAN'].map(id => ({ id, name: id, gain: 5 }));
  accessoryRules({ m: { magicalPower: 50, slayers: { zombie: { level: 1 } }, inv: {} }, acc: { missing }, market: false, mode: { label: 'Ironman' }, opts: { items }, obtain: () => null, price: () => 0, owned: new Map() }, s => steps.push(s));
  assert.deepEqual(steps.find(s => s.id === 'mp-cheap').items, ['FREE_TALISMAN']);
});

test('Аксессуары: без лотов — отдельно, старшая версия с лотами не теряется ни в плане, ни в «Аксессуарах»', () => {
  const row = (id, price, gain, family, extra = {}) => ({ id, name: id, rarity: 'COMMON', price, gain, perMp: price / gain, family, ...extra });
  const missing = [row('T1', 43_000, 3, ['T1', 'T2'], { noLots: true }), row('T2', 600_000, 5, ['T1', 'T2']), row('SOLO', 40_000, 3, ['SOLO'], { noLots: true })];
  const { steps } = accSteps({ list: [], missing });
  const buy = Object.fromEntries(steps.map(s => [s.id, s]));
  assert.deepEqual(Object.keys(buy).sort(), ['SOLO', 'T2']);
  assert.equal(buy.T2.noLots, undefined);
  assert.equal(buy.SOLO.noLots, true);
  const out = [];
  accessoryRules({ m: { magicalPower: 1060, inv: { talismans: [] } }, market: true, hasPrices: true, liquid: 9e6, price: () => 0, buy: () => 0, acc: { steps, missing } }, s => out.push(s));
  const step = out.find(s => s.id === 'mp-cheap');
  assert.deepEqual(step.items, ['T2']);
  assert.match(step.how.join('\n'), /нет лотов.*SOLO/);
});

test('Что продать: зелья разных видов не складываются в одну «Water Bottle»', () => {
  const potion = name => ({ id: 'POTION', name, count: 1, lore: ['', 'EPIC'], enchants: {} });
  const r = analyzeSell({ mode: { market: true }, inv: { inventory: [potion('Healing VIII Splash Potion'), potion('Dungeon V Potion')], enderChest: [], backpacks: {} } },
    { bin: () => ({ price: 100_000, count: 10 }), name: id => id });
  assert.deepEqual(r.items, []);
});
