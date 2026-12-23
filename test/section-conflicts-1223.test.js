// Разделы не спорят между собой (обход сайта 23.12): Power, гемы, Kuudra, Fairy Souls, «Что продать», аксессуары Ironman.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maxwellAnalysis } from '../src/analysis/maxwell.js';
import { bestPowerForMelee, accessoryRules } from '../src/advisor/lib/rules/economy.js';
import { combatSnapshot, powerBase } from '../src/calc/power.js';
import { gemPlan, gemCandidates } from '../src/calc/gems.js';
import { gemRules } from '../src/advisor/lib/rules/gear.js';
import { crimsonRules, KUUDRA_TIERS } from '../src/advisor/lib/rules/combat.js';
import { KUUDRA_TIERS as CATALOG_TIERS } from '../src/catalog/armor.js';
import { SBXP, sbxpPlan } from '../src/analysis/sbxp.js';
import { analyzeSell } from '../src/stash/sell.js';

const sword = { id: 'LIVID_DAGGER', uuid: 'L', name: 'Livid Dagger', lore: ['§7Damage: §c+210', '§7Strength: §c+160', '§7Crit Chance: §c+100%', '§7Crit Damage: §c+50%', '§6§lLEGENDARY SWORD'], enchants: {} };
const fighter = (selectedPower, unlockedPowers) => ({
  skills: { combat: { level: 50 } }, slayers: {}, pets: [], magicalPower: 1000, selectedPower, unlockedPowers,
  dungeons: { selectedClass: 'berserk', floors: {}, catacombs: { level: 20 } },
  inv: { armor: [], equipment: [], wardrobeSets: [], equipmentSets: [], loadouts: [], inventory: [sword], enderChest: [], backpacks: {} },
});

test('Power: Accessories и план называют одну и ту же лучшую из открытых', () => {
  const all = ['silky', 'strong', 'bloody', 'forceful', 'shaded', 'hurtful'];
  for (const sel of all) for (const cata of [20, 30]) { // без меча Crit Chance 30% и с мечом 100%
    const m = fighter(sel, all); m.dungeons.catacombs.level = cata;
    const plan = bestPowerForMelee(m, powerBase(combatSnapshot(m, {})));
    const mx = maxwellAnalysis(m);
    if (plan.gain >= 0.03) {
      assert.equal(mx.now.power.toLowerCase(), plan.power, sel);
      assert.ok(Math.abs(mx.now.hitGain - plan.gain) < 0.001);
    } else assert.equal(mx.now, null, sel);
    assert.equal(mx.powers.find(p => p.selected).hitGain, 0);
  }
});

test('Power: открытая сила — «сейчас», закрытая сильнее — «потом», стартовую зря не ругаем', () => {
  const m = fighter('silky', ['silky', 'bloody']); m.dungeons.catacombs.level = 30;
  const mx = maxwellAnalysis(m), plan = bestPowerForMelee(m, powerBase(combatSnapshot(m, {})));
  assert.equal(mx.now?.power.toLowerCase(), plan.power);
  assert.ok(!mx.later || (mx.later.hitGain > mx.now.hitGain && !mx.powers.find(p => p.power === mx.later.power).unlocked));
  const s = fighter('warrior', []);
  const w = maxwellAnalysis(s);
  if (!w.later) assert.ok(!w.tips.some(t => /заметно сильнее/.test(t)));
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
