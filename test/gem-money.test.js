// «Добыча гемов» в «Заработке»: контрольный пример формулы, пороги тиков, перки с условием (Scatha, Bal),
// смешанная продажа по формам, чувствительность к цене и спросу, пути замены бура (синтетические данные).
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/market/methods.js';
import { gemRoughPerHour, nextTick, petPerks } from '../src/market/activity-stats.js';
import { valueOf } from '../src/market/methods/mining.js';
import { mergePatch } from '../src/market/method-upgrades.js';

const st = (speed, extra = {}) => ({ speed, fortune: 1319, pristine: 12.5, boost: 250, boostSec: 15, ability: { used: 'mining_speed_boost' }, tool: { drill: true }, perks: [], ...extra });

test('контрольный пример: Amber 3000, Fortune 1319, Pristine 12,5, 70%, Boost +250% 15/120', () => {
  assert.equal(Math.round(gemRoughPerHour(st(7267), 3000)), 3_240_641);
  assert.equal(Math.round(gemRoughPerHour(st(7267, { ability: { used: null } }), 3000)), 2_592_513);
  // 7267, 7467, 7826 — те же 12 тиков; 7827 — 11 тиков
  for (const sp of [7467, 7826]) assert.equal(Math.round(gemRoughPerHour(st(sp), 3000)), 3_240_641);
  assert.ok(gemRoughPerHour(st(7827), 3000) > 3_400_000);
  assert.deepEqual(nextTick(7267, 3000), { ticks: 12, next: 11, speed: 7827, missing: 560 });
});

test('порог тиков переходят только два шага вместе', () => {
  const base = gemRoughPerHour(st(7267), 3000);
  assert.equal(gemRoughPerHour(st(7267), 3000, { speed: 300 }), base);
  assert.equal(gemRoughPerHour(st(7267), 3000, { speed: 300 + 0 }), base);
  assert.ok(gemRoughPerHour(st(7267), 3000, { speed: 600 }) > base);
});

test('Scatha: +100 Gemstone Fortune только на дрели (Legendary 100)', () => {
  const perks = petPerks({ type: 'SCATHA', tier: 'LEGENDARY', level: 100 });
  assert.equal(perks[0].value, 100);
  assert.equal(perks[0].drill, true);
  const drill = gemRoughPerHour(st(7267, { perks }), 3000);
  const gauntlet = gemRoughPerHour(st(7267, { perks, tool: { drill: false } }), 3000);
  assert.ok(drill > gemRoughPerHour(st(7267), 3000) * 1.05);
  assert.equal(gauntlet, gemRoughPerHour(st(7267, { tool: { drill: false } }), 3000), 'на перчатке перк не действует');
  assert.equal(petPerks({ type: 'SCATHA', tier: 'RARE', level: 100 })[0].value, 75);
});

test('Bal: Pristine только в Magma Fields; смена питомца снимает перк', () => {
  const perks = petPerks({ type: 'BAL', tier: 'LEGENDARY', level: 100 });
  assert.equal(perks[0].value, 3);
  const s = st(7267, { perks });
  assert.ok(gemRoughPerHour(s, 2500, {}, { zone: 'Magma Fields' }) > gemRoughPerHour(s, 2500, {}, { zone: 'Jungle' }));
  assert.equal(gemRoughPerHour(s, 3000, {}, { zone: 'Goblin Holdout' }), gemRoughPerHour(st(7267), 3000, {}, { zone: 'Goblin Holdout' }));
  const o = mergePatch({}, [{ gemPerks: petPerks({ type: 'SCATHA', tier: 'LEGENDARY', level: 100 }) }], {});
  assert.equal(o.gemPerks[0].stat, 'gemstone_fortune');
});

test('темп задаётся игроком и не складывается с допущением', () => {
  const o = mergePatch({}, [{ gemUptime: 0.5 }], {});
  assert.equal(o.gemUptime, 0.5);
  assert.equal(Math.round(gemRoughPerHour(st(7267), 3000, { uptime: 0.5 })), Math.round(3_240_641 / 0.7 * 0.5));
});

// Рынок: Rough дёшево, Fine дорого, но спрос на Fine мал — излишек в Flawed, потом NPC
function ctx() {
  const bz = new Map([
    ['ROUGH_AMBER_GEM', { buy: 3, sell: 2, buyWeek: 70_000_000, sellWeek: 70_000_000 }],
    ['FLAWED_AMBER_GEM', { buy: 300, sell: 280, buyWeek: 7_000_000, sellWeek: 7_000_000 }],
    ['FINE_AMBER_GEM', { buy: 50_000, sell: 40_000, buyWeek: 7_000, sellWeek: 7_000 }],
  ]);
  return { bazaar: bz, bin: new Map(), npc: new Map([['ROUGH_AMBER_GEM', 4]]), tax: 0.0125 };
}

test('продажа смешанная: Fine до спроса, потом следующая форма, остаток NPC', () => {
  const v = valueOf(ctx(), 'ROUGH_AMBER_GEM', 3_000_000);
  assert.equal(v.channels[0].id, 'FINE_AMBER_GEM');
  assert.ok(v.channels.length >= 2);
  const sum = v.channels.reduce((a, c) => a + c.base, 0);
  assert.ok(Math.abs(sum - 3_000_000) < 1, 'все Rough проданы ровно один раз');
  const perHour = v.channels.reduce((a, c) => a + c.perHour, 0);
  assert.ok(Math.abs(perHour - v.perHour) < 1);
  // старая модель (одна форма + NPC) не выше смешанной
  const fineCap = 7_000 / 7 * 0.1 / 24 * 6400;
  const old = fineCap * (50_000 - 0.1) * (1 - 0.0125) / 6400 + (3_000_000 - fineCap) * 4;
  assert.ok(v.perHour >= old - 1);
  // вдвое меньший спрос — доход ниже
  assert.ok(valueOf(ctx(), 'ROUGH_AMBER_GEM', 3_000_000, { shareK: 0.5 }).perHour < v.perHour);
});

test('без рынка (только NPC): всё по цене NPC', () => {
  const c = { ...ctx(), npcOnly: true };
  const v = valueOf(c, 'ROUGH_AMBER_GEM', 1000);
  assert.equal(Math.round(v.perHour), 4000);
  assert.equal(v.market, 'NPC');
});

test('Mining Speed Boost не умножает скорость только для гемов (Professional, Lapidary)', () => {
  const a = gemRoughPerHour(st(3000, { gemOnlySpeed: 0 }), 3000);
  const b = gemRoughPerHour(st(3000, { gemOnlySpeed: 1500 }), 3000);
  assert.ok(b < a);
});

test('Gemstone Infusion работает и на Gemstone Gauntlet', () => {
  const g = { mining_speed: 0, mining_fortune: 0, gemstone_fortune: 0, pristine: 6 };
  const ab = { ability: { used: 'gemstone_infusion' }, infusionSec: 20, drillGems: g };
  const gauntlet = gemRoughPerHour(st(7267, { ...ab, tool: { drill: false, infusion: true } }), 3000);
  const none = gemRoughPerHour(st(7267, { ability: { used: null } }), 3000);
  assert.ok(gauntlet > none);
});

test('без рынка: продажа одним каналом NPC без «упрётся в спрос»', () => {
  const v = valueOf({ ...ctx(), npcOnly: true }, 'ROUGH_AMBER_GEM', 50_000);
  assert.equal(v.channels.length, 1);
  assert.equal(v.capped, false);
});

test('вещи под маршрут выбираются по добыче: в Magma Fields Bal (Pristine), в Jungle — питомец с Fortune', async () => {
  const { gemMiningStats } = await import('../src/market/activity-stats.js');
  const constants = { petnums: {
    BAL: { LEGENDARY: { 1: { statNums: {}, otherNums: [] }, 100: { statNums: { magic_find: 100 }, otherNums: [] } } },
    SILVERFISH: { LEGENDARY: { 1: { statNums: {}, otherNums: [] }, 100: { statNums: { mining_fortune: 60 }, otherNums: [] } } },
  } };
  const m = { inv: { inventory: [{ id: 'GEMSTONE_DRILL_4', name: 'Drill', lore: ['§7Mining Speed: §a+1,500', '§7Mining Fortune: §a+100'], rarity: 'EPIC' }], armor: [], enderChest: [], backpacks: {} },
    pets: [{ type: 'BAL', tier: 'LEGENDARY', level: 100, exp: 1e9 }, { type: 'SILVERFISH', tier: 'LEGENDARY', level: 100, exp: 1e9, active: true }], mining: { nodes: {}, hotm: { level: 5 } } };
  assert.equal(gemMiningStats(m, constants, { strength: 2500, zone: 'Magma Fields' }).petType, 'BAL');
  assert.equal(gemMiningStats(m, constants, { strength: 2500, zone: 'Jungle' }).petType, 'SILVERFISH');
});

test('Scatha вместо Bal целиком (контроль ревью): +100 Speed, +25 Fortune, +100 Gemstone Fortune на дрели — 3 526 110 Rough/ч', () => {
  const perks = petPerks({ type: 'SCATHA', tier: 'LEGENDARY', level: 100 });
  assert.equal(Math.round(gemRoughPerHour(st(7267, { perks }), 3000, { speed: 100, fortune: 25 }, { zone: 'Goblin Holdout' })), 3_526_110);
});

test('Blue Cheese Goblin Omelette: +1 уровень HotM и способность уровня 3 (MSB 300% на 20 с, Infusion 30 с)', async () => {
  const { hotmGemStats } = await import('../src/market/activity-stats.js');
  const m = { mining: { nodes: { mining_speed_boost: 1, gemstone_infusion: 1 }, potm: 2, hotm: { level: 10 } } };
  const a = hotmGemStats(m), b = hotmGemStats(m, 1);
  assert.deepEqual([a.boost, a.boostSec, a.infusionSec], [250, 15, 25]);
  assert.deepEqual([b.boost, b.boostSec, b.infusionSec], [300, 20, 30]);
  const c = hotmGemStats({ mining: { nodes: {}, potm: 0, hotm: { level: 1 } } });
  assert.equal(c.ability.unlocked.mining_speed_boost, false, 'MSB — HotM 2');
});

test('Lapidary уже в лоре инструмента: не прибавляется второй раз, но MSB его скорость не умножает', async () => {
  const { gemMiningStats } = await import('../src/market/activity-stats.js');
  const tool = { id: 'TITANIUM_DRILL_4', name: 'Drill', rarity: 'MYTHIC', enchants: { lapidary: 5 },
    lore: ['§7Mining Speed: §6+1,960', '§7Mining Fortune: §6+215', '§7Gemstone Fortune: §6+50'] };
  const m = { inv: { inventory: [tool], armor: [], enderChest: [], backpacks: {} }, pets: [], mining: { nodes: {}, hotm: { level: 5 } } };
  const s = gemMiningStats(m, {}, { strength: 2500, zone: null });
  assert.equal(s.gf, 50, 'Gemstone Fortune из лора, без второго +50');
  assert.ok(s.gemOnlySpeed >= 100, '+100 Mining Speed Lapidary V — вне Mining Speed Boost');
});
