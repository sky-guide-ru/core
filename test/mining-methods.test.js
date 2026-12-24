// Методы заработка на майнинге (server/market/methods/mining.js): расчёт по таблицам дропа, спрос, требования HotM.
import test from 'node:test';
import assert from 'node:assert/strict';
import { moneyMethods } from '../src/market/methods.js';
import { METHOD_DETAILS } from '../src/market/method-details.js';
import { MINING_METHODS, valueOf, lootIncome, NUCLEUS_ROLL, GEM_STRENGTH, shaftScrap, CORPSES } from '../src/market/methods/mining.js';
import { coldRun, tunnelCold, coldPerks, gemMiningStats, hotmGemStats, gearPerks, gemStatsOn, withSwaps, perksOn, metalStats, MINING_FACTS, gemRoughPerHour, metalPerHour } from '../src/market/activity-stats.js';
import { nucleusRolls } from '../src/market/methods/mining.js';
import { quickForgeOf } from '../src/market/forge.js';
import { activeNodes } from '../src/guides/trees/index.js';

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
const by = (list, id) => list.find(x => x.id === id);

test('каждый метод майнинга имеет разбор и считается по живым ценам', () => {
  const list = moneyMethods(member(10), ctxOf());
  for (const def of MINING_METHODS) {
    const x = by(list, def.id);
    assert.ok(x, def.id);
    assert.ok(METHOD_DETAILS[def.id]?.steps?.length >= 2 && METHOD_DETAILS[def.id]?.risks?.length >= 1, `${def.id}: шаги и риски`);
    assert.equal(x.source, 'live', `${def.id}: расчёт по ценам, а не ориентир`);
    assert.ok(x.coinsPerHour > 100_000 && x.coinsPerHour < 60 * M, `${def.id}: правдоподобный доход ${x.coinsPerHour}`);
    assert.ok(x.coinsPerHourRange[0] <= x.coinsPerHour, `${def.id}: диапазон от осторожного`);
    assert.ok(x.detail && !/undefined|NaN/.test(x.detail), `${def.id}: текст без мусора: ${x.detail}`);
    assert.ok(!/[A-Z]{3,}_[A-Z_]{3,}/.test(x.detail), `${def.id}: в тексте нет сырых ID: ${x.detail}`);
  }
});

test('гемы: прочность после 0.27.3, гемы Glacite Tunnels только с HotM 7', () => {
  assert.equal(GEM_STRENGTH.RUBY, 2500);
  assert.equal(GEM_STRENGTH.PERIDOT, 4000);
  const low = by(moneyMethods(member(5), ctxOf()), 'gemstones');
  assert.ok(!low.top.some(t => /Peridot|Onyx/.test(t.name)), 'на HotM 5 нет гемов туннелей');
  assert.match(low.detail, /HotM 7/);
  const high = by(moneyMethods(member(7), ctxOf()), 'gemstones');
  assert.ok(high.top.some(t => /Peridot/.test(t.name)), 'на HotM 7 Peridot считается');
});

test('продаём не больше спроса: остаток уходит по цене NPC', () => {
  const ctx = ctxOf();
  // Flawless Ruby: 20 000 в неделю → 10% ≈ 286 в сутки ≈ 12 в час. 30 Flawless в час — уже больше спроса.
  ctx.bazaar = new Map([...ctx.bazaar].filter(([id]) => !/^(FINE|FLAWED|ROUGH)_RUBY/.test(id)));
  ctx.npc = new Map([['ROUGH_RUBY_GEM', 1]]);
  const v = valueOf(ctx, 'ROUGH_RUBY_GEM', 512_000 * 30);
  assert.equal(v.form, 'FLAWLESS_RUBY_GEM');
  assert.ok(v.capped, 'упёрлись в спрос');
  assert.ok(v.perHour < 30 * 2.5 * M * 0.9, 'дешевле, чем продать все 30');
  assert.ok(v.perHour > 11 * 2.5 * M * 0.98, 'но то, что берут, продаётся по рыночной');
});

test('Nucleus: таблица бросков складывается примерно в 100%, ран дороже деталей', () => {
  const total = NUCLEUS_ROLL.reduce((s, l) => s + l.p, 0);
  assert.ok(total > 0.97 && total < 1.03, `сумма шансов ${total}`);
  const x = by(moneyMethods(member(7), ctxOf()), 'crystal-nucleus');
  assert.match(x.detail, /Automaton/);
  assert.ok(x.coinsPerHour > 0);
  const withMole = by(moneyMethods(member(7, { pets: [{ type: 'MOLE', level: 100 }] }), ctxOf()), 'crystal-nucleus');
  assert.ok(withMole.coinsPerHour > x.coinsPerHour, 'Mole даёт лишний бросок');
});

test('Mineshaft: ключ не покупаем, если труп его не окупает', () => {
  const cheap = by(moneyMethods(member(7), ctxOf()), 'glacite-mineshaft').coinsPerHour;
  const ctx = ctxOf();
  // купить ключ дорого (продать его — по-прежнему дёшево)
  ctx.bazaar.set('UMBER_KEY', { ...bz(60_000, 5e4), buy: 50 * M });
  ctx.bazaar.set('TUNGSTEN_KEY', { ...bz(60_000, 5e4), buy: 50 * M });
  const pricey = by(moneyMethods(member(7), ctx), 'glacite-mineshaft').coinsPerHour;
  assert.ok(pricey > 0 && pricey < cheap, 'с дорогими ключами открываем только Lapis');
});

test('требования: Glacite и Crystal Hollows закрыты на низком HotM', () => {
  const list = moneyMethods(member(2), ctxOf());
  assert.equal(by(list, 'glacite-metals').available, false);
  assert.equal(by(list, 'glacite-mineshaft').available, false);
  assert.equal(by(list, 'scatha').available, false);
  assert.equal(by(list, 'mining-mithril').available, true);
  const hq = by(list, 'crystal-nucleus').reqs.find(r => r.text.startsWith('HotM'));
  assert.match(hq.have, /Gwendolyn/);
});

test('без цен метод не выдумывает доход', () => {
  const empty = { bazaar: new Map(), bin: new Map(), npc: new Map(), now: NOW };
  for (const x of moneyMethods(member(10), empty).filter(x => MINING_METHODS.some(d => d.id === x.id))) {
    assert.equal(x.coinsPerHour, null, x.id);
  }
  assert.equal(lootIncome(empty, [{ id: 'SORROW', p: 0.01 }], 100).priced, 0);
});

test('покупку без цены не считаем бесплатной (замечание ревью)', () => {
  const ctx = ctxOf();
  ctx.bazaar.delete('SYNTHETIC_HEART');
  assert.equal(by(moneyMethods(member(7), ctx), 'crystal-nucleus').coinsPerHour, null, 'нет цены детали — нет расчёта рана с покупкой');
  const full = by(moneyMethods(member(7), ctxOf()), 'glacite-mineshaft').coinsPerHour;
  const ctx2 = ctxOf();
  ctx2.bazaar.delete('UMBER_KEY');
  ctx2.bazaar.delete('TUNGSTEN_KEY');
  const noKeys = by(moneyMethods(member(7), ctx2), 'glacite-mineshaft');
  assert.ok(noKeys.coinsPerHour < full, 'без ключей в продаже открываем только Lapis');
  assert.match(noKeys.detail, /нет в продаже/);
});

test('спрос считается на час, а не на каждый ран (замечание ревью)', () => {
  const ctx = ctxOf();
  // Divan Fragment почти не продают: за час уйдёт меньше, чем выпадет за 2,5 рана
  ctx.bazaar.set('DIVAN_FRAGMENT', bz(50 * M, 50));
  const x = by(moneyMethods(member(7), ctx), 'crystal-nucleus');
  const perHourDemand = 50 / 7 * 0.1 / 24; // штук в час
  // сверху: всё остальное + Divan Fragment не больше спроса за час
  const base = by(moneyMethods(member(7), ctxOf({})), 'crystal-nucleus');
  assert.ok(x.coinsPerHour < base.coinsPerHour + perHourDemand * 50 * M * 1.01 + 1, `${x.coinsPerHour}`);
});

test('редкий дорогой дроп не режется лимитом продаж и виден отдельно (Divan\'s Alloy)', () => {
  const ctx = ctxOf();
  // аукцион почти без продаж, цена 1 млрд
  ctx.bin.set('DIVAN_ALLOY', { price: 1_000_000_000, count: 2 });
  const x = by(moneyMethods(member(7), ctx), 'crystal-nucleus');
  const alloy = x.breakdown.find(b => b.id === 'DIVAN_ALLOY');
  assert.ok(alloy, 'Divan\'s Alloy в разборе');
  assert.ok(alloy.rare, 'помечен редким');
  // 17 бросков × 1/18000 ≈ 0,1% за ран; с RNG-метром на нём — в среднем раз в ≈520 ранов, при 2,5 рана в час ≈ раз в 210 часов
  assert.ok(Math.abs(alloy.chance - x.meter.targets.find(t => t.id === 'DIVAN_ALLOY').perRun) < 1e-9, `шанс за ран ${alloy.chance}`);
  assert.ok(alloy.chance > 0.0018 && alloy.chance < 0.0021, `шанс за ран ${alloy.chance}`);
  assert.ok(alloy.everyHours > 180 && alloy.everyHours < 230, `раз в ${alloy.everyHours} ч`);
  // удача — доля от дохода уже без деталей и ключа, вместе с прибавкой метра
  assert.ok(x.luckShare >= alloy.perHour / x.coinsPerHourRange[1] - 0.01 && x.luckShare <= 1, `доля удачи ${x.luckShare}`);
  // вклад в час: шанс × цена × ранов в час, без обрезки спросом (на аукционе 0 продаж за сутки, цена лота ×0,7 нет — берём sellValue)
  assert.ok(alloy.perHour > 1_500_000, `вклад ${alloy.perHour}`);
  assert.equal(x.breakdownUnit, 'ран');
});

test('рыбалка: шанс дропа отдельно от размера стопки (замечание ревью)', async () => {
  const { poolIncome } = await import('../src/market/methods/fishing.js');
  const ctx = ctxOf();
  ctx.bazaar.set('ENCHANTED_RAW_FISH', bz(1000, 1e7));
  const pool = [{ name: 'Yeti', w: 1, drops: [['ENCHANTED_RAW_FISH', 24, 1]], xp: 0 }, { name: 'Другое', w: 99, drops: [], xp: 0 }];
  const r = poolIncome(ctx, pool, 100);
  const d = r.drops.find(x => x.id === 'ENCHANTED_RAW_FISH');
  assert.ok(Math.abs(d.eventsPerHour - 1) < 1e-9, 'Yeti раз в час');
  assert.ok(Math.abs(d.perHourUnits - 24) < 1e-9, '24 штуки в час');
});

test('RNG-метр Nucleus: гарантия за 1000 ранов и рост шанса ускоряют Divan\'s Alloy', async () => {
  const { meterPerRun, nucleusMeterTargets } = await import('../src/market/methods/mining.js');
  const alloy = nucleusMeterTargets().find(t => t.id === 'DIVAN_ALLOY');
  assert.equal(alloy.xp, 1_000_000);
  assert.ok(alloy.known);
  const m = meterPerRun(alloy.p, 17, 1000);
  // без метра раз в ~1000 ранов, с метром — заметно чаще, но не реже чем раз в 1000 (гарантия)
  assert.ok(m.natural > 0.0009 && m.natural < 0.0011, String(m.natural));
  assert.ok(m.cycleRuns < 1000 && m.cycleRuns > 300, String(m.cycleRuns));
  assert.ok(m.perRun > m.natural * 1.5);
  // как в игре: при 3% шкалы шанс 0,0055% растёт до ~0,0058–0,0059%
  assert.ok(Math.abs(0.000055 * (1 + 2 * 0.03) - 0.0000583) < 1e-6);
  // почти полная шкала — до гарантии остаётся 1 ран
  assert.equal(Math.round(meterPerRun(alloy.p, 17, 1000, 999).cycleRuns), 1);
});

test('RNG-метр Nucleus в методе: цель Divan\'s Alloy, прибавка в доходе, прогресс из профиля', () => {
  const ctx = ctxOf();
  ctx.bin.set('DIVAN_ALLOY', { price: 1_500_000_000, count: 2 });
  const x = by(moneyMethods(member(7), ctx), 'crystal-nucleus');
  assert.ok(x.meter, 'есть блок метра');
  assert.equal(x.meter.best, 'DIVAN_ALLOY');
  const t = x.meter.targets.find(a => a.id === 'DIVAN_ALLOY');
  // метр примерно удваивает частоту Alloy: прибавка ≈ 0,1% × 1,5 млрд ≈ 1,3–1,6 млн за ран
  assert.ok(t.extraPerRun > 1_000_000 && t.extraPerRun < 2_000_000, String(t.extraPerRun));
  assert.match(x.detail, /RNG-метр/);
  const m = member(7);
  m.mining.nucleusMeter = { xp: 30_000, selected: 'DIVAN_ALLOY' };
  assert.deepEqual(by(moneyMethods(m, ctx), 'crystal-nucleus').meter.progress, { xp: 30_000, selected: 'DIVAN_ALLOY' });
});

test('Nucleus: ран в минус без Alloy, но в плюс с метром — метод не пропадает (замечание ревью)', () => {
  const ctx = ctxOf();
  ctx.bin.set('DIVAN_ALLOY', { price: 1_500_000_000, count: 2 });
  // детали Automaton дорогие: без метра ран убыточен (≈ стоимость рана без Alloy-гарантии), с метром — в плюс
  const PART = 650_000;
  for (const id of ['SYNTHETIC_HEART', 'CONTROL_SWITCH', 'SUPERLITE_MOTOR', 'ROBOTRON_REFLECTOR', 'FTX_3070', 'ELECTRON_TRANSMITTER']) ctx.bazaar.set(id, bz(PART, 2e4));
  const x = by(moneyMethods(member(7), ctx), 'crystal-nucleus');
  assert.ok(x.meter && x.coinsPerHour > 0, String(x.coinsPerHour));
});

test('Гемы: темп по своим вещам (инструмент, броня, HotM), «посчитано с» и Professional в «С улучшениями»', () => {
  const drill = { id: 'DIVAN_DRILL', name: "§6Divan's Drill", lore: ['§7Mining Speed: §a+1,800', '§7Mining Fortune: §a+250', '§7Pristine: §a+4'] };
  const m = member(10, {
    inv: { inventory: [drill], armor: [{ id: 'DIVAN_HELMET', lore: ['§7Mining Speed: §a+300', '§7Mining Fortune: §a+100', '§7Pristine: §a+2'] }], equipment: [], wardrobe: [], talismans: [] },
    mining: { hotm: { level: 10 }, potm: 7, nodes: { mining_speed: 50, speedy_mineman: 50, professional: 100, mining_fortune: 50, fortunate_mineman: 50, gem_lover: 20 }, mineshafts: 3, nucleusRuns: 0 },
  });
  const g = by(moneyMethods(m, ctxOf(), {}), 'gemstones');
  assert.ok(g.coinsPerHour > 0);
  assert.ok(g.basis.some(b => b.item === 'DIVAN_DRILL'), 'инструмент в «посчитано с»');
  assert.ok(g.basis.some(b => /^Mining Speed /.test(b.text)));
  assert.ok(!g.basis.some(b => /без Mining Speed Boost/.test(b.text)), 'Mining Speed Boost открыт с HotM 1, даже без узла в профиле');
  assert.match(g.detail, /С твоими вещами/);
  const prof = (g.upgrades || []).find(u => /Professional/.test(u.title));
  assert.ok(prof && prof.gainPerHour > 0 && prof.cost === 0, 'Professional до 140 даёт прибавку');
  assert.ok(g.future > g.coinsPerHour);
  const mm = (g.upgrades || []).find(u => /Mining Master/.test(u.title));
  assert.ok(mm && /\+1 Pristine/.test(mm.why) && /Glacite Powder/.test(mm.need), 'Mining Master 0 → 10 даёт +1 Pristine за Glacite Powder');
  assert.ok(!(g.upgrades || []).some(u => /Gem Lover/.test(u.title)), 'вкачанный узел не предлагаем');
  const m3 = { ...m, mining: { ...m.mining, nodes: { ...m.mining.nodes, mining_master: 3 } } };
  const mm3 = (by(moneyMethods(m3, ctxOf(), {}), 'gemstones').upgrades || []).find(u => /Mining Master/.test(u.title));
  assert.ok(mm3 && /\+0,7 Pristine/.test(mm3.why), mm3?.why);
  assert.equal(g.top.length, 10, 'в списке и гемы Glacite Tunnels');
  assert.ok(g.steps.some(s => /Divan's Drill/.test(s)) && !g.steps.some(s => /Открой в HotM Mining Speed Boost/.test(s)), 'шаги под игрока');
  // без гемового инструмента — типичный темп и серая метка
  const plain = by(moneyMethods(member(10), ctxOf(), {}), 'gemstones');
  assert.ok(plain.basis.some(b => b.typical));
});

test('Nucleus: нет выдуманного риска про лаву', () => {
  assert.ok(!METHOD_DETAILS['crystal-nucleus'].risks.some(r => /лав/i.test(r)));
});

test('Гемы: камни в слотах бура и брони и двигатель бура в «С улучшениями», потолок со всеми шагами', () => {
  const drill = { id: 'TITANIUM_DRILL_4', name: '§6Fleet Titanium Drill DR-X655', rarity: 'LEGENDARY', lore: ['§7Mining Speed: §a+2,800', '§7Mining Fortune: §a+400', '§7Pristine: §a+6'],
    gems: { AMBER_0: 'FINE', unlocked_slots: ['AMBER_0', 'JADE_0', 'MINING_0'] }, upgrades: [{ id: 'RUBY_POLISHED_DRILL_ENGINE', kind: 'drill', count: 1 }] };
  const helmet = { id: 'DIVAN_HELMET', rarity: 'LEGENDARY', lore: ['§7Mining Speed: §a+300', '§7Mining Fortune: §a+100', '§7Pristine: §a+2'], gems: { unlocked_slots: ['AMBER_0', 'JADE_0'] } };
  const m = member(10, {
    inv: { inventory: [drill], armor: [helmet], equipment: [], wardrobe: [], talismans: [] },
    mining: { hotm: { level: 10 }, potm: 7, nodes: { mining_speed: 0, speedy_mineman: 0, professional: 0, mining_fortune: 50, fortunate_mineman: 50, gem_lover: 20, mining_master: 10 }, mineshafts: 3, nucleusRuns: 0 },
  });
  const ctx = ctxOf({ constants: { gemstonecosts: { TITANIUM_DRILL_4: { AMBER_0: [], JADE_0: [], MINING_0: [] }, DIVAN_HELMET: { AMBER_0: [], JADE_0: [] } } } });
  for (const g of ['AMBER', 'JADE', 'TOPAZ']) ctx.bazaar.set(`PERFECT_${g}_GEM`, bz(15 * M, 1e4));
  ctx.bazaar.set('AMBER_POLISHED_DRILL_ENGINE', bz(60 * M, 1e3));
  const g = by(moneyMethods(m, ctx, {}), 'gemstones');
  const ups = g.upgrades || [];
  const drillGems = ups.find(u => /^Камни в .*Drill/.test(u.title));
  assert.ok(drillGems && drillGems.gainPerHour > 0 && drillGems.cost > 0, JSON.stringify(ups.map(u => u.title)));
  assert.match(drillGems.why, /Mining Speed/);
  assert.ok(ups.some(u => /^Камни в .*Helmet/i.test(u.title)), 'камни в броне');
  const eng = ups.find(u => /Amber Polished Drill Engine/.test(u.title));
  assert.ok(eng && /\+250 Mining Speed/.test(eng.why), JSON.stringify(ups.map(u => [u.title, u.why, u.gainPerHour, u.cost])));
  assert.ok(g.future >= g.coinsPerHour + Math.max(...ups.map(u => u.gainPerHour)));
});

test('Гемы: бур получше, Reforge и питомец вместо нынешнего в «С улучшениями»', () => {
  const drill = { id: 'TITANIUM_DRILL_4', name: '§6Fleet Titanium Drill DR-X655', rarity: 'LEGENDARY', reforge: 'fleet', lore: ['§7Mining Speed: §a+2,800', '§7Mining Fortune: §a+400', '§7Pristine: §a+6', '§6§lLEGENDARY DRILL'] };
  const helmet = { id: 'DIVAN_HELMET', rarity: 'LEGENDARY', reforge: 'jaded', lore: ['§7Mining Speed: §a+300', '§7Mining Fortune: §a+100', '§7Pristine: §a+2', '§6§lLEGENDARY HELMET'] };
  const m = member(10, {
    inv: { inventory: [drill], armor: [helmet], equipment: [], wardrobe: [], talismans: [] },
    pets: [{ type: 'BAL', tier: 'LEGENDARY', level: 100, active: true, uid: 'p1' }],
    mining: { hotm: { level: 10 }, potm: 7, nodes: { mining_speed: 0, speedy_mineman: 0, professional: 0, mining_fortune: 50, fortunate_mineman: 50, gem_lover: 20, mining_master: 10 }, mineshafts: 3, nucleusRuns: 0 },
  });
  const pet = s => ({ LEGENDARY: { 1: { statNums: {} }, 100: { statNums: s } } });
  const ctx = ctxOf({
    items: new Map([
      ['DIVAN_DRILL', { lore: ['§7Mining Speed: §6+1,800', '§7Mining Fortune: §6+150', '§7Gemstones: §8[§7§8] [§7§8] [] [] [✦]'] }],
      ['TITANIUM_DRILL_4', { lore: ['§7Mining Speed: §6+1,600', '§7Mining Fortune: §6+120', '§7Gemstones: §8[§7§8] [] [✦]'] }],
    ]),
    constants: {
      petnums: { BAL: pet({ MINING_FORTUNE: 100 }), SCATHA: pet({ MINING_SPEED: 100, MINING_FORTUNE: 125 }), SILVERFISH: pet({ MINING_FORTUNE: 20 }) },
      reforgestones: {
        GLEAMING_CRYSTAL: { reforgeName: 'Lustrous', itemTypes: 'PICKAXE', reforgeStats: { LEGENDARY: { mining_speed: 50, mining_fortune: 50 } }, reforgeCosts: { LEGENDARY: 100_000 } },
        DIAMONITE: { reforgeName: 'Fleet', itemTypes: 'PICKAXE', reforgeStats: { LEGENDARY: { mining_speed: 50, block_fortune: 55 } }, reforgeCosts: { LEGENDARY: 100_000 } },
        JADERALD: { reforgeName: 'Jaded', itemTypes: 'ARMOR', reforgeStats: { LEGENDARY: { mining_speed: 45, mining_fortune: 25 } }, reforgeCosts: { LEGENDARY: 100_000 } },
      },
    },
  });
  ctx.bazaar.set('GLEAMING_CRYSTAL', bz(2 * M, 1e4));
  const g = by(moneyMethods(m, ctx, {}), 'gemstones');
  const ups = g.upgrades || [];
  const dump = JSON.stringify(ups.map(u => [u.title, u.why, u.gainPerHour]));
  const dr = ups.find(u => /Divan Drill вместо/.test(u.title));
  assert.ok(dr && /\+200 Mining Speed, \+30 Mining Fortune, слотов для камней \+2/.test(dr.why), dump);
  const rf = ups.find(u => /^Reforge Lustrous/.test(u.title));
  assert.ok(rf && /\+50 Mining Fortune/.test(rf.why) && rf.cost === 2_100_000, dump);
  assert.ok(!ups.some(u => /Reforge Jaded/.test(u.title)), 'лучший Reforge на броне уже стоит');
  const sc = ups.find(u => /^Питомец Scatha вместо Bal/.test(u.title));
  assert.ok(sc && /\+100 Mining Speed, \+25 Mining Fortune/.test(sc.why), dump);
  assert.ok(!ups.some(u => /Silverfish/.test(u.title)), 'питомец хуже нынешнего не предлагается');
});

test('Фарм: Elephant в «С улучшениями», если его нет, и не предлагается, если уже есть', () => {
  const crops = new Map([['WHEAT', 4], ['CARROT_ITEM', 3], ['POTATO_ITEM', 3], ['MELON', 1], ['PUMPKIN', 5], ['SUGAR_CANE', 3], ['NETHER_STALK', 3], ['INK_SACK:3', 4], ['CACTUS', 3], ['MUSHROOM_COLLECTION', 4]]);
  const m = pets => ({ purse: M, skills: { farming: { level: 50 } }, slayers: {}, dungeons: {}, pets, inv: { inventory: [], armor: [], equipment: [], wardrobe: [], talismans: [] }, mining: {} });
  const ctx = ctxOf({ npc: crops });
  const f = by(moneyMethods(m([{ type: 'BEE', tier: 'LEGENDARY', level: 100, active: true }]), ctx, {}), 'farming');
  const el = (f.upgrades || []).find(u => /^Питомец Elephant/.test(u.title));
  assert.ok(el && /\+150 Farming Fortune/.test(el.why) && el.gainPerHour > 0, JSON.stringify(f.upgrades));
  const had = by(moneyMethods(m([{ type: 'ELEPHANT', tier: 'LEGENDARY', level: 100 }]), ctx, {}), 'farming');
  assert.ok(!(had.upgrades || []).some(u => /Elephant/.test(u.title)));
});

test('Nucleus: броски за ран — 17 в среднем, +1 от Miner\'s Blessing и High Roller, Mole по уровню; факты из справочника', async () => {
  const { nucleusRolls, NUCLEUS_FIXED } = await import('../src/market/methods/mining.js');
  assert.equal(nucleusRolls({}).rolls, 17);
  assert.equal(nucleusRolls({ mining: { nodes: { miners_blessing: 1 } }, perks: { high_roller: 1 }, pets: [{ type: 'MOLE', level: 40 }] }).rolls, 19.4);
  assert.equal(NUCLEUS_ROLL.find(l => l.id === 'ESSENCE_GOLD').n, 10, '750 — вес, а не штуки');
  assert.ok(!NUCLEUS_FIXED.some(l => l.id === 'FINE_OPAL_GEM'), 'Opal не из Crystal Hollows');
});

test('Dwarven Metals: темп по вещам, Mining Spread и перкам HotM', async () => {
  const st = x => ({ speed: 6000, gemOnlySpeed: 500, mf: 900, dmf: 100, metalSpeed: 100, miningSpread: 300, cold: 200, boost: 250, boostSec: 15, ability: { used: null }, ...x });
  assert.deepEqual(metalStats(st()), { speed: 5600, fortune: 1000 });
  // Umber: прочность 5600 → 30 тиков, в среднем 2 штуки × 11 (Fortune) × 4 (Spread) при 70% часа
  assert.equal(Math.round(metalPerHour(st(), 'UMBER')), Math.round(3600 * 0.7 * 20 / 30 * 2 * 11 * 4));
  assert.equal(Math.round(metalPerHour(st({ miningSpread: 0 }), 'UMBER') * 4), Math.round(metalPerHour(st(), 'UMBER')));
  assert.ok(metalPerHour(st({ ability: { used: 'mining_speed_boost' } }), 'UMBER') > metalPerHour(st(), 'UMBER'));
  assert.ok(metalPerHour(st({ ability: { used: 'sheer_force' }, abilityLevel: 2 }), 'UMBER') > metalPerHour(st(), 'UMBER'));
});

test('Dwarven Metals: дрель с Breaking Power меньше 9 для Umber не годится, для Mithril годится', async () => {
  const { gemMiningStats } = await import('../src/market/activity-stats.js');
  const withTool = lore => ({ ...member(7), inv: { inventory: [{ id: 'MITHRIL_DRILL_2', name: 'Mithril Drill', rarity: 'RARE', lore, gems: {}, enchants: {} }] } });
  for (const lore of [['§7Mining Speed: §6+700'], ['§8Breaking Power 6', '§7Mining Speed: §6+700']]) {
    assert.equal(gemMiningStats(withTool(lore), {}, { metal: 'UMBER' }), null);
    assert.equal(gemMiningStats(withTool(lore), {}, { metal: 'MITHRIL_ORE' }).tool.id, 'MITHRIL_DRILL_2');
  }
});

test('Titanium: 0,5% без Titanium Insanium и 7% на 50 уровне', () => {
  const ti = nodes => { const m = member(7); m.mining.nodes = nodes; return by(moneyMethods(m, ctxOf()), 'mining-mithril').detail; };
  assert.match(ti({}), /вместо 0,5% блоков/);
  assert.match(ti({ titanium_insanium: 50 }), /вместо 7% блоков/);
});

test('Mineshaft: вехи Frozen Corpse и Dead Man\'s Chest добавляют трупы', () => {
  const m = member(7); m.mining.corpses = { lapis: 25, umber: 1, tungsten: 1 }; m.mining.nodes = { dead_mans_chest: 50 };
  const more = by(moneyMethods(m, ctxOf()), 'glacite-mineshaft'), base = by(moneyMethods(member(7), ctxOf()), 'glacite-mineshaft');
  assert.ok(more.coinsPerHour > base.coinsPerHour);
});

test('Холод: предел времени, потеря скорости и Cold Resistance', () => {
  const a = coldRun(0, 13, { shaft: true }), b = coldRun(100, 13, { shaft: true });
  assert.ok(a.minutes > 9 && a.minutes < 9.6, `в шахте без Cold Resistance ${a.minutes} мин`);
  assert.equal(b.minutes, 13);
  assert.ok(a.speedLoss > 0.1 && b.speedLoss === 0);
  // в туннелях без шага +25%: 100 пунктов по 5 с
  assert.ok(Math.abs(coldRun(0, 30).minutes - 500 / 60) < 0.05);
  assert.ok(tunnelCold(0).speedLoss > tunnelCold(13).speedLoss && tunnelCold(100).speedLoss < 0.005);
  assert.ok(tunnelCold(50).minutes > tunnelCold(0).minutes);
  assert.ok(shaftScrap(450) > 1.35 && shaftScrap(450) < 1.55, 'среднее, а не верхняя граница');
});

const drillMember = (nodes = {}) => {
  const m = member(7);
  m.mining.nodes = nodes;
  m.inv = { inventory: [{ id: 'TITANIUM_DRILL_4', name: 'Titanium Drill DR-X655', rarity: 'LEGENDARY', gems: {}, enchants: {},
    lore: ['§8Breaking Power 9', '', '§7Mining Speed: §a+7000', '§7Mining Fortune: §a+1000', '', '§6§lLEGENDARY DRILL'] }] };
  return m;
};

test('Холод режет гемы и металлы Glacite Tunnels, но не Mithril и не Crystal Hollows', () => {
  const st = { speed: 6000, fortune: 1000, mf: 1000, pristine: 0, ability: { used: null }, cold: 0 };
  const T = { zone: 'Glacite Tunnels' };
  assert.ok(gemRoughPerHour(st, 4000, {}, T) < gemRoughPerHour({ ...st, cold: 100 }, 4000, {}, T));
  assert.equal(gemRoughPerHour({ ...st, cold: 200 }, 4000, {}, T), gemRoughPerHour(st, 4000, {}, { zone: 'Crystal Hollows' }));
  assert.ok(metalPerHour(st, 'UMBER') < metalPerHour({ ...st, cold: 200 }, 'UMBER'));
  assert.equal(metalPerHour(st, 'MITHRIL_ORE'), metalPerHour({ ...st, cold: 200 }, 'MITHRIL_ORE'));
});

test('Mineshaft с дрелью: края вилки, холод и Warm Heart', () => {
  const run = nodes => by(moneyMethods(drillMember(nodes), ctxOf()), 'glacite-mineshaft');
  const x = run({}), w = run({ warm_heart: 50 });
  const [lo, hi] = x.action.rate;
  assert.ok(lo > 2 && lo < hi && hi < 60 / 7, `шахт в час ${lo}–${hi}`);
  assert.ok(x.coinsPerHourRange[0] < x.coinsPerHourRange[1]);
  // Cold Resistance 20 даёт дольше пробыть в шахте: на осторожном крае шахт меньше, а копаешь быстрее
  assert.ok(w.action.rate[0] < lo && w.action.rate[0] > lo * 0.85, `${w.action.rate[0]} против ${lo}`);
  assert.ok(w.coinsPerHourRange[1] > x.coinsPerHourRange[1]);
  assert.match(x.detail, /дольше не даёт холод/);
  // Fine с трупов Umber и Tungsten по 4, 8 и 16 штук (вики)
  const fine = CORPSES.umber.loot.filter(l => l.id === 'FINE_ONYX_GEM').map(l => [l.n, Math.round(l.p * 6640)]);
  assert.deepEqual(fine, [[4, 700], [8, 350], [16, 175]]);
});

test('Cold Resistance: Ice Cold с брони, Warm Heart, Frozen Skin, Reaper Pepper и Wumpa Shard', () => {
  assert.equal(coldPerks({ mining: { nodes: { warm_heart: 50 } } }), 20);
  assert.equal(coldPerks({ mining: { nodes: { warm_heart: 50, toggle_warm_heart: false } } }), 0);
  assert.equal(coldPerks({ perks: { frozen_skin: 5 }, reaperPeppers: 7 }), 10);
  const shards = n => coldPerks({ extras: { attributes: [{ id: 'cold_resistance', n }] } });
  assert.deepEqual([0, 1, 4, 5, 24, 99].map(shards), [0, 0.5, 1.5, 2, 5, 5]);
  // Ice Cold V на четырёх вещах виден в описаниях брони
  const m = drillMember();
  m.inv.armor = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => ({ id: `DIVAN_${s}`, name: 'Divan', rarity: 'LEGENDARY', gems: {}, enchants: { ice_cold: 5 }, lore: ['§7Mining Speed: §a+80', '§7Cold Resistance: §b+5', '', '§6§lLEGENDARY ARMOR'] }));
  const stats = x => gemMiningStats(x, {}, { strength: 4000, zone: 'Glacite Tunnels' });
  assert.equal(stats(m).cold, 20);
  // совет — только про открытое и не прокачанное: Warm Heart с HotM 8, Ice Cold с Enchanting 30
  const miss = (hotm, ench, nodes = {}, src = drillMember()) => { const x = structuredClone(src); x.mining.hotm = { level: hotm }; x.mining.nodes = nodes; x.skills = { ...x.skills, enchanting: { level: ench } }; return stats(x).coldMissing; };
  assert.deepEqual([miss(7, 30).includes('warm_heart'), miss(8, 30).includes('warm_heart'), miss(8, 30, { warm_heart: 50 }).includes('warm_heart')], [false, true, false]);
  assert.ok(miss(8, 30, { warm_heart: 50, toggle_warm_heart: false }).includes('warm_heart'), 'выключенный перк стоит включить');
  assert.deepEqual([miss(8, 29).includes('ice_cold'), miss(8, 30).includes('ice_cold'), miss(8, 60, {}, m).includes('ice_cold')], [false, true, false]);
  assert.ok(!stats(m).coldMissing.includes('cold_resistance'), 'Wumpa Shard — только с Hunting 20');
  // строки в описании нет — берём уровень книги, дважды не считаем
  const m2 = structuredClone(m); m2.inv.armor[0].lore = ['§7Mining Speed: §a+80', '', '§6§lLEGENDARY HELMET'];
  assert.equal(stats(m2).cold, 20);
  // с подготовкой холод почти не мешает
  assert.ok(tunnelCold(MINING_FACTS.cold.target).speedLoss < 0.01);
});

test('Выключенный перк HotM не действует: добыча, Quick Forge, Titanium, Mineshaft, Miner\'s Blessing', () => {
  assert.deepEqual(activeNodes({ mole: 5, toggle_mole: false, surveyor: 3, toggle_surveyor: true, special_0: 2 }), { surveyor: 3, special_0: 2 });
  const nodes = { mining_speed: 50, mining_fortune: 50, professional: 140, efficient_miner: 100, front_loaded: 1 };
  const off = (...ids) => ({ ...nodes, ...Object.fromEntries(ids.map(id => [`toggle_${id}`, false])) });
  const h = n => hotmGemStats({ mining: { nodes: n } });
  assert.ok(h(nodes).mining_fortune > 0 && h(off('mining_fortune')).mining_fortune === 0);
  assert.equal(h(off('professional')).gemOnlySpeed, 0);
  assert.equal(h(off('efficient_miner')).mining_spread, 0);
  assert.equal(h(off('front_loaded')).frontLoaded, false);
  // купленный уровень остаётся для советов, выключенный перк назван
  assert.equal(h(off('mining_fortune')).nodes.mining_fortune, 50);
  assert.deepEqual(h(off('mining_fortune')).nodesOff, ['mining_fortune']);
  assert.equal(quickForgeOf({ mining: { nodes: { quick_forge: 20, toggle_quick_forge: false } } }), 0);
  assert.equal(nucleusRolls({ mining: { nodes: { miners_blessing: 1, toggle_miners_blessing: false } } }).blessing, 0);
  const run = (id, n) => by(moneyMethods(drillMember(n), ctxOf()), id);
  assert.match(run('mining-mithril', { titanium_insanium: 50, toggle_titanium_insanium: false }).detail, /вместо 0,5% блоков/);
  assert.match(run('mining-mithril', { titanium_insanium: 50 }).detail, /вместо 7% блоков/);
});

test('Бонусы вещей с условием: Titanium и Mithril Equipment — только Dwarven Mines, гемовое — Crystal Hollows и свой гем', () => {
  const eq = n => ['NECKLACE', 'CLOAK', 'BELT', 'GAUNTLET'].map(s => ({ id: `${n}_${s}` }));
  const st = { speed: 1000, mf: 100, tool: { drill: true }, perks: [] };
  const ti = { ...st, gear: gearPerks(eq('TITANIUM')) };
  assert.deepEqual(metalStats(ti, 'MITHRIL_ORE'), { speed: 1050, fortune: 180 });
  assert.deepEqual(metalStats(ti, 'UMBER'), { speed: 1000, fortune: 100 }, 'в Glacite Tunnels комплект не действует');
  assert.deepEqual(metalStats({ ...st, gear: gearPerks(eq('TITANIUM').slice(1)) }, 'MITHRIL_ORE'), { speed: 1000, fortune: 130 }, 'три части — без комплекта');
  assert.deepEqual(metalStats({ ...st, gear: gearPerks(eq('MITHRIL')) }, 'MITHRIL_ORE'), { speed: 1030, fortune: 125 });
  const gem = { ...st, gear: gearPerks(['AMBER_NECKLACE', 'SAPPHIRE_CLOAK', 'JADE_BELT', 'AMETHYST_GAUNTLET'].map(id => ({ id }))) };
  const mf = route => perksOn(gem, route).mining_fortune;
  assert.deepEqual([mf({ zone: 'Goblin Holdout', gem: 'AMBER' }), mf({ zone: 'Jungle', gem: 'RUBY' }), mf({ zone: 'Glacite Tunnels', gem: 'ONYX' }), mf({ metal: 'UMBER', zone: 'Glacite Tunnels' })], [55, 25, 0, 0]);
  assert.equal(perksOn({ gear: gearPerks(['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => ({ id: `GLACITE_${s}` })), 60) }, {}).mining_speed, 120);
});

test('Gemstone Drill: +800 Mining Speed только на гемах, Mining Speed Boost их не умножает', () => {
  const st = { speed: 2000, mf: 0, fortune: 0, pristine: 0, tool: { drill: true }, perks: [], ability: { used: null } };
  const d = { ...st, gear: gearPerks([{ id: 'GEMSTONE_DRILL_4' }]) };
  assert.equal(gemRoughPerHour(d, 3000), gemRoughPerHour({ ...st, speed: 2800 }, 3000));
  assert.equal(metalStats(d, 'UMBER').speed, 2000);
  const boost = { boost: 250, boostSec: 120, ability: { used: 'mining_speed_boost' } };
  assert.equal(gemRoughPerHour({ ...d, ...boost }, 30000), gemRoughPerHour({ ...st, speed: 2000 * 3.5 + 800 }, 30000));
});

test('Замена вещи в советах снимает её бонус: гемовый комплект и Gemstone Drill', () => {
  const ids = ['GEMSTONE_DRILL_4', 'AMBER_NECKLACE', 'SAPPHIRE_CLOAK', 'JADE_BELT', 'AMETHYST_GAUNTLET'];
  const st = { speed: 2000, fortune: 100, pristine: 0, tool: { drill: true }, perks: [], gearIds: ids, miningLevel: 60, gear: gearPerks(ids.map(id => ({ id }))) };
  const route = { zone: 'Goblin Holdout', gem: 'AMBER' };
  assert.deepEqual(gemStatsOn(st, route), { speed: 2800, only: 800, fortune: 155, pristine: 0 });
  assert.equal(gemStatsOn(withSwaps(st, { gemGear: [{ out: 'AMBER_NECKLACE', in: 'DIVAN_PENDANT' }] }), route).fortune, 100);
  assert.equal(gemStatsOn(withSwaps(st, { gemGear: [{ out: 'AMETHYST_GAUNTLET', in: 'DWARVEN_HANDWARMERS' }] }), route).fortune, 130);
  assert.deepEqual(gemStatsOn(withSwaps(st, { gemGear: [{ out: 'GEMSTONE_DRILL_4', in: 'DIVAN_DRILL' }] }), route), { speed: 2000, only: 0, fortune: 155, pristine: 0 });
});

test('Absorb у Yog Armor: +1 Mining Speed за 5 Yog в Bestiary, до +500, только полный комплект', () => {
  const yog = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => ({ id: `ARMOR_OF_YOG_${s}` }));
  const ms = (items, n) => gearPerks(items, 0, { yog_100: n }).filter(r => r.label === 'Absorb').reduce((a, r) => a + r.value, 0);
  assert.equal(ms(yog, 1203), 240);
  assert.equal(ms(yog, 99999), 500);
  assert.equal(ms(yog, 0), 0);
  assert.equal(ms(yog.slice(1), 2500), 0, 'три части — без бонуса');
});
