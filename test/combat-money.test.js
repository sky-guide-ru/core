// Боевые методы «Заработка»: доход по таблицам дропа с вики × живые цены (слееры, данжи, Kuudra, мобы).
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBazaar } from '../src/market/bazaar.js';
import { dropIncome, bestChest, chestReasons, sellHour, mfRoll, paidChest, mergeDrops } from '../src/market/drop-income.js';
import { shardProduct } from '../src/catalog/ids.js';
import fs from 'node:fs';
import { mayorBoost } from '../src/market/mayor-boost.js';
import { mobPage } from '../src/wiki/world.js';
import { methodMf } from '../src/calc/magic-find.js';
import { COMBAT_METHODS, COMBAT_DETAILS, lootOf, slayerTiers, slayerTierOpen, floorOpen, floorValue, kuudraValue, kuudraKeyCost, dungeonChests } from '../src/market/methods/combat.js';
import { moneyMethods, METHODS } from '../src/market/methods.js';
import { createSoldStore, recordSale } from '../src/market/auctions.js';

// Срез справочника (test/fixtures/combat-catalog.json): слееры, сундуки F1/F6/F7/M1/M7, Kuudra, мобы фарма — как их отдаёт core/catalog
const CATALOG = JSON.parse(fs.readFileSync(new URL('./fixtures/combat-catalog.json', import.meta.url), 'utf8'));
const NOW = 1_800_000_000_000;
const H = 3600_000;

function ctxWith(bz = {}, bin = {}, sales = {}) {
  const products = {};
  for (const [id, [buy, sell, week]] of Object.entries(bz)) {
    products[id] = {
      product_id: id,
      sell_summary: [{ amount: 100, pricePerUnit: sell, orders: 5 }], buy_summary: [{ amount: 100, pricePerUnit: buy, orders: 5 }],
      quick_status: { productId: id, buyPrice: buy, sellPrice: sell, buyMovingWeek: week, sellMovingWeek: week },
    };
  }
  const sold = createSoldStore();
  for (const [id, [price, n]] of Object.entries(sales)) for (let i = 0; i < n; i++) recordSale(sold, id, price, NOW - (i + 1) * H / 2);
  return {
    bazaar: parseBazaar({ products }), bin: new Map(Object.entries(bin).map(([id, price]) => [id, { price, count: 5 }])),
    sold, history: {}, binHistory: {}, npc: new Map(), items: new Map(), tax: 0.01125, now: NOW, catalog: CATALOG,
  };
}

const lvl = level => ({ level });

test('у каждого боевого метода есть разбор, данные с вики и цифры не из воздуха', () => {
  assert.ok(COMBAT_METHODS.length >= 18);
  for (const m of COMBAT_METHODS) {
    const d = COMBAT_DETAILS[m.id];
    assert.ok(d && d.steps.length >= 2 && d.risks.length >= 1, `${m.id}: разбор`);
    assert.ok(typeof m.compute === 'function', `${m.id}: живой расчёт`);
    assert.equal(m.range, undefined, `${m.id}: без ориентира «с потолка»`);
  }
  const LOOT = lootOf({ catalog: CATALOG });
  for (const k of ['zombie', 'spider', 'wolf', 'enderman', 'blaze']) assert.ok(LOOT.slayers[k].drops.length >= 9, k);
  for (const k of ['zombie', 'spider', 'wolf', 'enderman', 'blaze']) assert.ok(LOOT.slayers[k].cost.every(c => c > 0), `${k}: цена квеста из справочника`);
  for (const f of ['F1', 'F7', 'M1', 'M7']) assert.ok(LOOT.dungeons[f], f);
  assert.ok(LOOT.dungeons.M7.Bedrock.drops.some(d => d.id === 'DARK_CLAYMORE'));
  // сундуки Catacombs — все виды, с ценой сундука, надбавкой за вещь и Essence, которая лежит в каждом
  assert.deepEqual(Object.keys(LOOT.dungeons.M1).sort(), ['Diamond', 'Emerald', 'Gold', 'Obsidian', 'Wood'], 'Bedrock на F1 нет');
  assert.deepEqual([LOOT.dungeons.F7.Wood.cost, LOOT.dungeons.F7.Bedrock.cost], [0, 2_000_000]);
  assert.equal(LOOT.dungeons.F7.Bedrock.drops.find(d => d.id === 'NECRON_HANDLE').extra, 98_000_000);
  const undead = LOOT.dungeons.F1.Obsidian.drops.find(d => d.id === 'ESSENCE_UNDEAD');
  assert.deepEqual([undead.qty, undead.chance, undead.sure], [15, 1, true]);
  // вики: «50% (if not rolled, Power Dragon Shard drops instead)» — в сундуке всегда одна из двух
  assert.deepEqual(LOOT.dungeons.M7.Emerald.drops.filter(d => d.sure && d.chance < 1).map(d => d.name).sort(), ['Apex Dragon Shard', 'Power Dragon Shard']);
  for (const t of ['basic', 'hot', 'burning', 'fiery', 'infernal']) assert.ok(LOOT.kuudra[t].drops.length > 15, t);
});

test('дроп боевых способов берётся из справочника, без него способы не считаются', () => {
  assert.equal(lootOf({}), null);
  const ctx = { ...ctxWith({ REVENANT_FLESH: [8, 7, 20_000_000] }), catalog: null };
  assert.deepEqual(slayerTiers(ctx, { slayers: { zombie: lvl(9) } }, 'zombie'), []);
  assert.equal(kuudraValue(ctx, 'infernal').priced, 0);
  assert.equal(floorValue(ctx, 'F7'), null);
  const LOOT = lootOf({ catalog: CATALOG });
  // диапазон «Drop Count: x16-32» → среднее, требование «Spider Slayer 7» → уровень 7, книга чар → id рынка
  const flesh = LOOT.slayers.zombie.drops.find(d => d.id === 'REVENANT_FLESH');
  assert.ok(flesh.qty[3] > 20 && flesh.chance[3] === 1);
  assert.equal(LOOT.slayers.spider.drops.find(d => d.id === 'TARANTULA_SILK').lvl, 7);
  assert.ok(LOOT.slayers.zombie.drops.some(d => /^ENCHANTMENT_SMITE_\d$/.test(d.id)));
  // Special Zealot рядом с Zealot: Summoning Eye с шансом 1/420 на убийство
  assert.ok(Math.abs(LOOT.mobs.zealot.find(d => d.id === 'SUMMONING_EYE').chance - 0.002381) < 1e-6);
  // слоты платного сундука Kuudra: вещь из обоих слотов даёт две строки; осколок — под товаром Bazaar, а не под id атрибута
  assert.ok(LOOT.kuudra.burning.drops.filter(d => d.id === 'SHARD_BEZAL').length === 2);
  assert.ok(!Object.values(LOOT.kuudra).some(t => t.drops.some(d => d.id.startsWith('ATTRIBUTE_SHARD_'))));
});

test('осколок справочника → товар Bazaar: по имени моба, у переименованных мобов — по прежнему имени', () => {
  assert.equal(shardProduct({ id: 'ATTRIBUTE_SHARD_BLAZING_RESISTANCE;1', name: 'Bezal Shard' }), 'SHARD_BEZAL');
  assert.equal(shardProduct({ id: 'ATTRIBUTE_SHARD_X;1', name: "§5Barbarian Duke X Shard" }), 'SHARD_BARBARIAN_DUKE_X');
  // товары Bazaar, чьё имя не выводится из карточки (вики, поле id на страницах осколков)
  assert.equal(shardProduct({ id: 'ATTRIBUTE_SHARD_ATTACK_SPEED;1', name: 'Inferno Demonlord Shard' }), 'SHARD_BURNINGSOUL');
  assert.equal(shardProduct({ id: 'ATTRIBUTE_SHARD_BREEZE;1', name: 'Wither Spectre Shard' }), 'SHARD_WITHER_SPECTER');
  const shards = Object.entries(CATALOG.items).filter(([, i]) => i.kind === 'shard');
  assert.ok(shards.length > 20);
  const ids = shards.map(([id, i]) => shardProduct({ id, name: i.name }));
  assert.equal(new Set(ids).size, ids.length, 'у каждого осколка свой товар');
});

test('dropIncome: шанс × количество × цена, налог Bazaar и потолок спроса', () => {
  const ctx = ctxWith({ FLESH: [10, 9, 70_000_000], RARE_BZ: [30_000, 29_000, 700] });
  const r = dropIncome(ctx, [{ id: 'FLESH', qty: 60 }, { id: 'RARE_BZ', chance: 0.01 }], { perHour: 40, cost: 50_000 });
  const flesh = r.rows.find(x => x.id === 'FLESH');
  assert.ok(Math.abs(flesh.perKill - 60 * (10 - 0.1) * (1 - 0.01125)) < 1, 'продаём ордером по лучшему предложению минус налог');
  assert.ok(r.rarePerKill > 0 && r.steadyPerKill > r.rarePerKill);
  // 700 в неделю → 3% в день ≈ 3 в сутки; мы бы продавали 0,4 в час → упираемся в спрос
  assert.ok(r.capped.length === 1, 'редкий товар с тонким рынком ограничен спросом');
  assert.ok(r.perHour < r.perKill * 40 - 40 * 50_000);
});

test('Magic Find множит весь дроп: сверх 100% — лишние штуки, предметы с noMf не меняются', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
  // примеры вики Magic_Find#Mechanics: 2,5% при 145 MF — 6,125%; 50% при 122 MF — 1 штука и ещё 11%; 100% при 145 — 2,45 набора
  near(mfRoll(0.025, 145).chance, 0.06125);
  near(mfRoll(0.5, 122).chance * mfRoll(0.5, 122).mult, 1.11);
  near(mfRoll(1, 145).mult, 2.45);
  const ctx = ctxWith({ FLESH: [10, 9, 7e9], EYE: [1e6, 9e5, 7e7] });
  const drops = [{ id: 'FLESH', qty: 4 }, { id: 'EYE', chance: 0.002, noMf: true }];
  const a = dropIncome(ctx, drops, { perHour: 1 }), b = dropIncome(ctx, drops, { perHour: 1, magicFind: 100 });
  const row = (r, id) => r.rows.find(x => x.id === id);
  near(row(b, 'FLESH').perKill, 2 * row(a, 'FLESH').perKill);
  assert.equal(row(b, 'FLESH').chance, 1);
  assert.equal(row(b, 'FLESH').qty, 8);
  near(row(b, 'EYE').perKill, row(a, 'EYE').perKill);
  assert.equal(b.rows.some(r => r.chance > 1), false);
});

test('Summoning Eye с Special Zealot: Magic Find не действует — из справочника', () => {
  assert.equal(lootOf({ catalog: CATALOG }).mobs.zealot.find(d => d.id === 'SUMMONING_EYE').noMf, true);
  const facts = JSON.parse(fs.readFileSync(new URL('../src/catalog/data/mob-facts.json', import.meta.url), 'utf8'));
  assert.deepEqual(facts.ZEALOT_SPECIAL_MONSTER.noMagicFind, CATALOG.nodes['mob:ZEALOT_SPECIAL_MONSTER'].noMagicFind);
  for (const [id, item] of [['ASHFANG_MINIBOSS', 'LUMINO_FIBER'], ['MAGMA_CUBE_BOSS', 'COMPACT_OOZE'], ['VANQUISHER_MONSTER', 'CORRUPTED_NETHER_STAR'], ['FIELD_MOUSE_CREATURE', 'ENCHANTED_WHEAT']]) assert.ok(facts[id].noMagicFind.includes(item), id);
  for (const [id, f] of Object.entries(facts)) if (f?.noMagicFind) assert.match(f.wiki, /^https:\/\/hypixelskyblock\.minecraft\.wiki\/w\//, id);
});

test('Wolf Slayer: T5 считается, а тир без темпа не роняет остальные', () => {
  const ctx = ctxWith({ WOLF_TOOTH: [900, 850, 30_000_000], HAMSTER_WHEEL: [20_000, 19_000, 7e6] });
  const m = { slayers: { spider: lvl(9), wolf: { level: 7, kills: { 1: 5, 2: 5, 3: 5, 4: 200 } } } };
  // в срезе справочника только T1–T4: добавляем T5 и тир, для которого в расчёте нет темпа
  const cat = structuredClone(CATALOG);
  for (const n of [5, 6]) {
    cat.nodes[`slayer_boss:wolf:${n}`] = { ...cat.nodes['slayer_boss:wolf:4'], id: `slayer_boss:wolf:${n}`, tier: n };
    cat.edges.push({ from: `slayer_boss:wolf:${n}`, to: 'mob:SVEN_PACKMASTER_4_BOSS', type: 'spawns' });
  }
  const tiers = slayerTiers({ ...ctx, catalog: cat }, m, 'wolf');
  assert.deepEqual(tiers.map(t => t.tier), [1, 2, 3, 4, 5]);
  assert.ok(tiers[4].rows.length && tiers[4].rate[0] > 0);
  assert.equal(slayerTierOpen(m, 'wolf', 5), true);
  assert.equal(slayerTierOpen({ slayers: { wolf: { ...m.slayers.wolf, level: 6 } } }, 'wolf', 5), false, 'T5 требует Wolf Slayer 7');
});

test('страница босса Slayer знает свой слеер сразу, без открытия карточек вещей', () => {
  const page = mobPage('SVEN_PACKMASTER_4_BOSS', structuredClone(CATALOG));
  assert.equal(page.steps.find(s => s.kind === 'slayer')?.slayer, 'wolf');
});

test('Pathfinder: +20 Magic Find, на боссах Slayer +40, и второй раз доход не множится', () => {
  const m = { slayers: { wolf: lvl(7) } };
  assert.equal(methodMf('mobs-ghost', m, 50, ['Pathfinder']), 70);
  assert.equal(methodMf('slayer-wolf', m, 50, ['Pathfinder']), 97);
  assert.equal(methodMf('slayer-wolf', m, 50, []), 57);
  assert.equal(mayorBoost({ id: 'slayer-wolf', tag: 'Slayers' }, ['Pathfinder']).factor, 1);
  const ctx = ctxWith({ WOLF_TOOTH: [900, 850, 7e9] });
  const wm = { slayers: { spider: lvl(9), wolf: { level: 7, kills: { 1: 5, 2: 5, 3: 5, 4: 200 } } } };
  const t4 = perks => slayerTiers(ctx, wm, 'wolf', { magicFind: 50, perks }).find(t => t.tier === 4).steady;
  assert.ok(Math.abs(t4(['Pathfinder']) / t4([]) - 1.97 / 1.57) < 1e-9);
});

test('черви: Magic Find множит дроп, а доля Scatha среди червей остаётся 20%', () => {
  const ctx = ctxWith({ FLAWED_JADE_GEM: [300, 290, 7e9], WORM_MEMBRANE: [30_000, 29_000, 7e7] });
  const run = magicFind => METHODS.find(x => x.id === 'scatha').compute(ctx, {}, { magicFind });
  const row = r => r.breakdown.find(x => x.id.includes('JADE'));
  const a = run(0), b = run(100);
  assert.ok(Math.abs(row(a).chance - 0.2) < 1e-9 && Math.abs(row(b).chance - 0.2) < 1e-9);
  assert.equal(Math.round(row(b).qty), 64);
  assert.match(METHODS.find(x => x.id === 'scatha').compute(ctx, {}, {}).detail, /Magic Find не учтён/);
});

test('сундуки данжа: забирают один, самый выгодный, второй — если он окупает и ключ', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
  const d = (id, value, chance, more = {}) => ({ id, name: id, qty: 1, value, chance, extra: 0, ...more });
  const chests = {
    Gold: { cost: 100, drops: [d('X', 1300, 0.1, { extra: 300 }), d('Y', 300, 0.5), d('E', 50, 1, { sure: true })] },
    Wood: { cost: 0, drops: [d('Z', 80, 0.4)] },
  };
  // Gold: с X — 950, с Y (0,9 × 0,5) — 250, пустой не открываем; Wood с Z — 80, если Gold пустой (0,45)
  const one = bestChest(chests);
  near(one.net, 0.1 * 950 + 0.45 * 250 + 0.45 * 0.4 * 80);
  near(one.by.Gold.share, 0.55); near(one.by.Wood.share, 0.18);
  near(one.by.Gold.net, 0.1 * 950 + 0.45 * 250); near(one.by.Gold.net + one.by.Wood.net, one.net);
  assert.equal(one.second, 0);
  // ключ за 50: Wood с Z окупает его и вторым сундуком — 0,55 × 0,4 × (80 − 50)
  const two = bestChest(chests, 50);
  near(two.second, 0.55 * 0.4 * 30); near(two.net, one.net + two.second);
  near(bestChest(chests, 90).second, 0);
  // сколько забрали − сколько заплатили = доход
  const got = two.taken.reduce((s, t) => s + t.count * { X: 1300, Y: 300, E: 50, Z: 80 }[t.id], 0);
  near(got - two.cost, two.net); near(two.taken.reduce((s, t) => s + t.gain, 0), two.net);
  assert.equal(two.taken.find(t => t.id === 'E').chest, 'Gold');
  // одна из двух вещей лежит всегда: в среднем половина каждой
  const emerald = { cost: 100, drops: [d('A', 300, 0.5, { sure: true }), d('B', 500, 0.5, { sure: true }), d('C', 1000, 0.1, { extra: 300 })] };
  const pair = bestChest({ Emerald: emerald, Wood: { cost: 0, drops: [d('Z', 80, 0.4)] } });
  near(pair.by.Emerald.net, 300 + 0.1 * 700);
  // Kismet Feather прибавляет только то, что выше обязательного: 300 в сундуке есть и без него
  near(pair.by.Emerald.reroll, 0.1 * 700); near(pair.by.Wood.reroll, 0); near(one.by.Gold.reroll, one.by.Gold.net);
  // ради чего открывать: весь сундук чистыми, когда выпала эта вещь; то, с чем он не окупается, не советуем
  assert.deepEqual(chestReasons(emerald).map(x => [x.id, x.gain]), [['B', 400], ['A', 200], ['C', 1000]]);
  assert.deepEqual(chestReasons({ cost: 100, drops: [d('X', 1300, 0.1, { extra: 300 }), d('Y', 90, 0.5), d('ESSENCE_WITHER', 5, 1, { sure: true })] }).map(x => x.id), ['X']);
});

test('доход Dungeons: строки «откуда деньги» сходятся с часом, прибавка RNG-метра — в строке его предмета', () => {
  const ctx = ctxWith({ RECOMBOBULATOR_3000: [9e6, 8.8e6, 50_000_000], ESSENCE_WITHER: [2000, 1900, 1e9] }, { NECRON_HANDLE: 400e6 }, { NECRON_HANDLE: [380e6, 6] });
  const f7 = COMBAT_METHODS.find(x => x.id === 'dungeon-f7').compute(ctx, { dungeons: { catacombs: lvl(30), floors: { 6: 2, 7: 5 }, masterFloors: {} } });
  const sum = f7.breakdown.reduce((s, r) => s + r.perHour, 0);
  assert.ok(Math.abs(sum / f7.range[0] - 1) < 0.001, `${sum} ≠ ${f7.range[0]}`);
  const handle = f7.breakdown.find(r => r.id === 'NECRON_HANDLE');
  assert.match(f7.detail, /ставить на Necron's Handle/);
  assert.ok(handle.everyHours < 0.6 / (handle.chance * f7.actionRate[0]), 'с метром выходит чаще, чем по шансу');
});

test('без рынка (Ironman, Stranded, Bingo) слееров, Dungeons и Kuudra в «Заработке» нет: лут продают только на Bazaar и аукционе', () => {
  const ctx = ctxWith({ RECOMBOBULATOR_3000: [9e6, 8.8e6, 50_000], NULL_SPHERE: [900, 850, 30_000_000] });
  const ids = gameMode => moneyMethods({ gameMode, slayers: { enderman: lvl(9) }, dungeons: { catacombs: lvl(30), floors: { 7: 5 }, masterFloors: {} }, skills: { combat: lvl(50) } }, ctx, {}).map(x => x.id).filter(x => /^(slayer|dungeon|kuudra)-/.test(x));
  assert.equal(ids(null).length, 16);
  for (const mode of ['ironman', 'island', 'bingo']) assert.deepEqual(ids(mode), [], mode);
});

test('доход в час: рынок полон — решаем заново, а не платим за то, что некому продать', () => {
  // 28 000 в неделю × 3% одному игроку = 5 в час ордером, ещё 5 мгновенно
  const ctx = ctxWith({ BOOK: [1000.1, 500, 28_000] });
  const chest = cost => price => (price('BOOK') > cost ? { cost, taken: [{ id: 'BOOK', count: 1, cost }] } : { cost: 0, taken: [] });
  const tax = 1 - 0.01125, order = 1000 * tax, instant = 500 * tax;
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≠ ${b}`);
  // по мгновенной цене (494) сундук за 600 уже не окупается: после пяти книг больше не открываем
  const dear = sellHour(ctx, 8, chest(600));
  near(dear.perHour, 5 * (order - 600));
  assert.equal(dear.runs.filter(r => r.run.cost).length, 5);
  // сундук за 100 окупается и мгновенной продажей
  const cheap = sellHour(ctx, 8, chest(100));
  near(cheap.perHour, 5 * order + 3 * instant - 8 * 100);
  assert.deepEqual([cheap.capped, sellHour(ctx, 16, chest(100)).capped], [[], ['BOOK']], 'не продать совсем — только сверх десяти');
  // спроса хватает — одно решение на весь час
  assert.equal(sellHour(ctxWith({ BOOK: [1000.1, 500, 28_000_000] }), 8, chest(600)).runs.length, 1);
});

test('слееры: тир открывается убийством предыдущего, редкие дропы — по уровню слеера', () => {
  const m = { slayers: { zombie: { level: 6, kills: { 1: 5, 2: 5, 3: 5, 4: 10, 5: 0 } } } };
  assert.equal(slayerTierOpen(m, 'zombie', 4), true);
  assert.equal(slayerTierOpen(m, 'zombie', 5), false, 'T5 требует Zombie Slayer 7');
  assert.equal(slayerTierOpen({ slayers: { enderman: lvl(9) } }, 'blaze', 1), true, 'без счётчиков: 9 уровень эндермена значит, что T3 убит');
  assert.equal(slayerTierOpen({ slayers: { enderman: lvl(1) } }, 'blaze', 1), false);
  const ctx = ctxWith({ REVENANT_FLESH: [8, 7, 20_000_000], SCYTHE_BLADE: [3_000_000, 2_800_000, 3000] });
  const t4 = slayerTiers(ctx, m, 'zombie').find(t => t.tier === 4);
  assert.ok(t4.locked.some(x => x.id === 'SCYTHE_BLADE'), 'Scythe Blade с 7 уровня — у игрока 6');
  assert.ok(!t4.rows.some(x => x.id === 'SCYTHE_BLADE'));
});

test('метод слеера выбирает лучший открытый тир и вычитает квест', () => {
  const ctx = ctxWith({ NULL_SPHERE: [900, 850, 30_000_000], SUMMONING_EYE: [1_500_000, 1_400_000, 20_000] });
  const m = { slayers: { wolf: lvl(9), enderman: { level: 5, kills: { 1: 1, 2: 1, 3: 3, 4: 0 } } }, skills: { combat: lvl(40) } };
  const [x] = moneyMethods(m, ctx, {}).filter(r => r.id === 'slayer-enderman');
  assert.equal(x.source, 'live');
  assert.match(x.detail, /Voidgloom Seraph T[2-4]/, 'лучший открытый тир (по вики Summoning Eye падает с T2 одинаково, 1%)');
  assert.ok(x.coinsPerHour > 0 && x.coinsPerHourRange[0] <= x.coinsPerHour && x.coinsPerHour <= x.coinsPerHourRange[1]);
  assert.ok(x.breakdown.some(b => b.id === 'NULL_SPHERE'));
});

test('данжи: этаж открыт по Catacombs и прошлому этажу, второй сундук — за ключ', () => {
  assert.equal(floorOpen({ dungeons: { catacombs: lvl(27), floors: { 7: 8 }, masterFloors: {} } }, 'M1'), true);
  assert.equal(floorOpen({ dungeons: { catacombs: lvl(27), floors: { 7: 8 }, masterFloors: {} } }, 'M3'), false);
  assert.equal(floorOpen({ dungeons: { catacombs: lvl(19), floors: { 6: 1 } } }, 'F7'), false);
  assert.equal(floorOpen({ dungeons: { catacombs: lvl(20), floors: {} } }, 'F7'), false, 'F7 без пройденного F6 закрыт (ревью #176)');
  const ctx = ctxWith({ RECOMBOBULATOR_3000: [9e6, 8.8e6, 50_000], DUNGEON_CHEST_KEY: [600_000, 550_000, 50_000] }, { NECRON_HANDLE: 400e6 }, { NECRON_HANDLE: [380e6, 6] });
  const v = floorValue(ctx, 'F7');
  assert.equal(v.main, 'Bedrock');
  assert.equal(v.taken.find(r => r.id === 'NECRON_HANDLE').chest, 'Bedrock');
  // ключ платят только при выгодном втором сундуке: Recombobulator 8,9 млн > открытие 6 млн + ключ 0,6 млн
  assert.ok(v.second > 0, 'второй сундук с ключом даёт плюс, если предмет покрывает и ключ (ревью #176)');
  // считаем все сундуки, а не «Bedrock, иначе Obsidian»: шанс забрать Recombobulator больше, чем в одном Bedrock (4,42%)
  assert.ok(v.taken.find(r => r.id === 'RECOMBOBULATOR_3000').chance > 0.0442);
});

test('данжи: осколок из каждого сундука M1 даёт не больше, чем купит рынок', () => {
  // Bonzo Shard на M1 лежит в каждом Emerald (открыть — 100 000) и в каждом Obsidian (250 000): берём Emerald.
  // С налогом Bazaar: ордером 530 000 → 524 037,5, мгновенно 420 000 → 415 275
  const m = { dungeons: { catacombs: lvl(24), floors: { 7: 5 }, masterFloors: { 1: 5 } } };
  const m1 = (week, sell = 420_000) => METHODS.find(x => x.id === 'dungeon-m1-m3').compute(ctxWith({ SHARD_BONZO: [530_000, sell, week] }), m);
  const [order, instant] = [524_037.5 - 100_000, 415_275 - 100_000];
  // цена есть только у осколка: вещь без цены иногда поднимает цену сундука, отсюда 0,2%
  const near = (range, want) => range.forEach((x, i) => assert.ok(Math.abs(x / want[i] - 1) < 0.003, `${x} ≠ ${want[i]}`));
  // заходов в час 8–11: рынок покупает много — весь лут ордером
  const wide = m1(50_000_000);
  near(wide.range, [8 * order, 11 * order]);
  assert.match(wide.detail, /Чаще всего это Emerald Chest \(100% заходов\)/);
  // 28 000 в неделю × 3% одному игроку = 5 в час ордером, ещё 5 мгновенно, одиннадцатый некому продать: за его сундук заплачено зря
  const thin = m1(28_000);
  near(thin.range, [5 * order + 3 * instant, 5 * order + 5 * instant - 100_000]);
  assert.match(thin.detail, /Рынок не заберёт всё сразу \(Bonzo Shard\)/);
  assert.equal(thin.breakdown[0].perHour, thin.range[0], 'в «Откуда деньги» — тот же доход, что в сумме');
  // мгновенно дешевле открытия сундука: после пяти осколков сундук больше не открываем
  const [stop] = m1(28_000, 90_000).range;
  assert.ok(stop <= 5 * order && stop > 5 * order * 0.99, `${stop} ≠ ${5 * order}`);
});

test('платный сундук: ключ тратят, только если лут дороже него', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
  // слот 1: A с шансом 10%, иначе пусто; слот 2: B с шансом 50%; 50 монет лежит всегда
  const rows = [{ value: 1000, chance: 0.1, slot: 1 }, { value: 100, chance: 0.5, slot: 2 }, { value: 50, chance: 1 }];
  const cheap = paidChest(rows, 120); // пустой слот 1 и слот 2 — не открываем
  near(cheap.open, 0.55);
  near(cheap.net, 0.05 * 1030 + 0.05 * 930 + 0.45 * 30);
  near(cheap.taken[0], 0.1); near(cheap.taken[1], 0.5); near(cheap.taken[2], 0.55);
  const dear = paidChest(rows, 200); // открываем только ради A
  near(dear.open, 0.1); near(dear.taken[1], 0.05);
  near(dear.net, dear.taken.reduce((s, p, i) => s + p * rows[i].value, 0) - dear.open * 200);
  assert.deepEqual(paidChest(rows, 5000), { open: 0, net: 0, taken: [0, 0, 0] }, 'ключ дороже любого лута — ноль, а не минус');
  // шансы слота на вики из-за округления дают 1,001: шанс вещи остаётся табличным, доля сундуков — не больше 1
  const round = paidChest([{ value: 10, chance: 0.501, slot: 1 }, { value: 20, chance: 0.5, slot: 1 }], 0);
  near(round.open, 1); near(round.taken[0], 0.501);
});

test('одна вещь из двух слотов — одна строка и один спрос рынка', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
  const [a, b, c] = mergeDrops([{ id: 'A', qty: 1, chance: 0.1, slot: 1 }, { id: 'B', qty: 1, chance: 0.1, slot: 1 }, { id: 'A', qty: 1, chance: 0.2, slot: 2 },
    { id: 'B', qty: 10, chance: 0.05, slot: 1 }, { id: 'C', qty: 3, chance: 0.4, slot: 2 }]);
  near(a.chance, 0.28); near(a.chance * a.qty, 0.3);
  near(b.chance, 0.15); near(b.qty, 4);
  assert.deepEqual([c.chance, c.qty], [0.4, 3]);
});

test('Kuudra: доход не уходит в минус, осколки и Essence из бесплатного сундука в счёте', () => {
  const base = { ENCHANTED_RED_SAND: [2000, 1900, 1e6], ENCHANTED_MYCELIUM: [1500, 1400, 1e6], CORRUPTED_NETHER_STAR: [50_000, 48_000, 1e6], ESSENCE_CRIMSON: [1000, 990, 1e8] };
  for (const t of ['basic', 'hot', 'burning', 'fiery', 'infernal']) {
    const v = kuudraValue(ctxWith(base), t);
    assert.ok(v.open >= 0 && v.open < 1, `${t}: дешёвый лут ключа не стоит`);
    assert.ok(v.low > 0 && v.high > v.low, `${t}: Essence из бесплатного сундука остаётся, ${v.low}`);
  }
  const rich = kuudraValue(ctxWith({ ...base, SHARD_KRAKEN: [5e6, 4.9e6, 1e6], SHARD_BEZAL: [3e6, 2.9e6, 1e6] }), 'infernal');
  assert.equal(rich.open, 1, 'Kraken Shard лежит в каждом платном сундуке Infernal');
  assert.deepEqual(rich.rows.filter(r => r.id === 'SHARD_KRAKEN' || r.id === 'ESSENCE_CRIMSON').map(r => r.id).sort(), ['ESSENCE_CRIMSON', 'SHARD_KRAKEN'], 'каждая вещь — одной строкой');
  assert.ok(rich.rows.some(r => r.id === 'SHARD_BEZAL' && r.perKill > 0));
});

test('Kuudra Infernal: Kuudra Teeth лежат всегда и ещё выпадают во втором слоте, Mandible — только с Kuudra Follower Relic', () => {
  // Teeth дороже ключа: сундук открывают всегда, и в строке видно всё, что в нём лежит
  const ctx = ctxWith({ KUUDRA_TEETH: [1e6, 990_000, 1e9], ESSENCE_CRIMSON: [1000, 990, 1e9] }, { KUUDRA_MANDIBLE: 55e6 }, { KUUDRA_MANDIBLE: [50e6, 40] });
  const row = (v, id) => v.rows.find(r => r.id === id);
  const v = kuudraValue(ctx, 'infernal');
  // 3–4 всегда + 100 × 0,05% + 25 × 0,53% + 5 × 5,33% (вики Kuudra/Loot)
  const teeth = row(v, 'KUUDRA_TEETH');
  assert.ok(Math.abs(teeth.chance * teeth.qty - (3.5 + 0.05 + 0.1325 + 0.2665)) < 1e-6, `${teeth.chance} × ${teeth.qty}`);
  assert.equal(row(v, 'KUUDRA_MANDIBLE'), undefined, 'без Relic дропа нет');
  const relic = kuudraValue(ctx, 'infernal', { inv: { talismans: [{ id: 'KUUDRA_FOLLOWER_RELIC' }] } });
  assert.ok(Math.abs(row(relic, 'KUUDRA_MANDIBLE').chance - 0.016) < 1e-9);
});

test('Kuudra: без первой победы Basic и основного квеста способ не «готов»', () => {
  const ctx = ctxWith({ ESSENCE_CRIMSON: [1000, 990, 1e8] });
  const of = kuudra => Object.fromEntries(moneyMethods({ skills: { combat: lvl(30) }, crimson: { faction: 'mages', mageRep: 1500, barbarianRep: 0, kuudra } }, ctx, {}).filter(x => /^kuudra-/.test(x.id)).map(x => [x.id, x]));
  const fresh = of({ basic: 0 }), basic = of({ basic: 3 }), hot = of({ basic: 3, hot: 1 });
  assert.equal(fresh['kuudra-basic'].available, true);
  assert.equal(fresh['kuudra-basic'].ready, false);
  assert.ok(fresh['kuudra-basic'].missing.some(x => /Elle/.test(x)));
  assert.equal(basic['kuudra-basic'].ready, true);
  assert.deepEqual([basic['kuudra-hot'].available, basic['kuudra-hot'].ready], [true, false], 'Hot — ещё и основной квест');
  assert.equal(hot['kuudra-hot'].ready, true);
});

test('Kuudra: доход в час не обходит потолок спроса (ревью #176)', () => {
  const ctx = ctxWith({ ESSENCE_CRIMSON: [10_000, 9_900, 7] });
  const v = kuudraValue(ctx, 'infernal');
  assert.ok(v.high < 1_000_000, `тонкий рынок эссенции не даёт десятки миллионов: ${v.high}`);
  assert.ok(v.capped.length >= 1);
});

test('Kuudra: ключ из монет и материалов, броня тира по префиксу', () => {
  const ctx = ctxWith({ ENCHANTED_RED_SAND: [2000, 1900, 1e6], ENCHANTED_MYCELIUM: [1500, 1400, 1e6], KUUDRA_TEETH: [5000, 4800, 1e6], ESSENCE_CRIMSON: [1500, 1400, 1e7] },
    { INFERNAL_TERROR_CHESTPLATE: 300e6, TERROR_CHESTPLATE: 500_000 }, { INFERNAL_TERROR_CHESTPLATE: [280e6, 3], TERROR_CHESTPLATE: [450_000, 10] });
  // Infernal продают с репутации 12 000, а с неё Emissary даёт скидку 20% (вики Barbarian_Emissary#Discounts); дешевле с Mycelium
  assert.equal(kuudraKeyCost(ctx, 'infernal'), 2_400_000 + 80 * 1500);
  const v = kuudraValue(ctx, 'infernal');
  assert.ok(v.rows.some(r => r.id === 'TERROR_CHESTPLATE'), 'броня из сундука — по цене обычной');
  assert.ok(!v.rows.some(r => r.id === 'INFERNAL_TERROR_CHESTPLATE'), 'прокачанные лоты высокого тира не раздувают доход');
  assert.ok(v.rows.some(r => r.id === 'ESSENCE_CRIMSON' && r.qty >= 2000));
});

test('без цен боевые методы не выдумывают доход', () => {
  const ctx = ctxWith();
  const m = { slayers: { zombie: lvl(9) }, skills: { combat: lvl(50) } };
  for (const x of moneyMethods(m, ctx, {}).filter(r => COMBAT_METHODS.some(c => c.id === r.id))) assert.equal(x.coinsPerHour, null, x.id);
});

test('сундуки данжей: открытые этажи, ключ и Kismet', () => {
  const ctx = ctxWith({ RECOMBOBULATOR_3000: [9e6, 8.8e6, 50_000], DUNGEON_CHEST_KEY: [600_000, 550_000, 50_000], KISMET_FEATHER: [2e6, 1.9e6, 50_000] }, { NECRON_HANDLE: 400e6 }, { NECRON_HANDLE: [380e6, 6] });
  const r = dungeonChests(ctx, { dungeons: { catacombs: lvl(22), floors: { 1: 3, 6: 2, 7: 1 }, masterFloors: {} } });
  assert.ok(r && r.key === 600_000 && r.kismet === 2e6);
  const f7 = r.floors.find(f => f.floor === 'F7');
  assert.equal(f7.main, 'Bedrock');
  assert.ok(f7.ev > 0 && f7.worth.some(w => w.id === 'NECRON_HANDLE'));
  assert.ok(r.floors.every(f => f.worth.every(w => w.chest === f.main && w.gain > 0)), '«ради чего» — вещи того сундука, что в строке, и только те, с которыми он окупается');
  assert.equal(f7.kismetWorth, false, 'сам Bedrock в среднем дешевле пера');
  assert.ok(!r.floors.some(f => f.floor[0] === 'M'));
  assert.equal(dungeonChests(ctx, { dungeons: { catacombs: lvl(1), floors: {}, masterFloors: {} } }).floors[0].floor, 'F1');
  assert.equal(dungeonChests(ctx, { dungeons: { catacombs: lvl(0), floors: {}, masterFloors: {} } }), null); // F1 — с Catacombs 1 (справочник, floor:F1)
});

test('слеер: свой Magic Find в «посчитано с» и Booster Cookie в «С улучшениями», если она не активна', () => {
  const ctx = ctxWith({ NULL_SPHERE: [900, 850, 30_000_000], SUMMONING_EYE: [1_500_000, 1_400_000, 20_000], BOOSTER_COOKIE: [4e6, 3.9e6, 1e6] });
  const m = { inv: { inventory: [], armor: [], equipment: [], talismans: [] }, slayers: { wolf: lvl(9), enderman: { level: 5, kills: { 1: 1, 2: 1, 3: 3, 4: 0 } } }, skills: { combat: lvl(40) }, pets: [] };
  const [x] = moneyMethods(m, ctx, { magicFind: 80 }).filter(r => r.id === 'slayer-enderman');
  assert.ok(x.basis.some(b => b.text === 'Magic Find 85'), '80 общего + 5 за свой Enderman Slayer 5, Wolf Slayer 9 не считается');
  assert.match(x.detail, /твой, вместе с уровнем этого Slayer/);
  const cookie = (x.upgrades || []).find(u => u.item === 'BOOSTER_COOKIE');
  assert.ok(cookie && cookie.gainPerHour > 0 && cookie.paybackHours > 0, 'Cookie даёт прибавку и окупаемость');
  assert.ok(x.luckShare > 0 && x.luckShare < 1, 'доля удачи из редких дропов');
});

test('темп этажа: свои недавние заходы, потом лучшее время, потом обычный', async () => {
  const { floorPace } = await import('../src/market/methods/combat.js');
  const MIN = 60_000, run = (floor, ...ats) => ats.map(a => ({ floor, at: 1_800_000_000_000 + a * MIN }));
  assert.equal(floorPace({}, 'F7').from, null);
  // четыре захода подряд каждые 12 минут, перерыв в 3 часа в счёт не идёт
  const own = floorPace({ dungeons: { recentRuns: [...run('F7', 0, 12, 24, 36, 216), ...run('F6', 300, 310)] } }, 'F7');
  assert.deepEqual([own.from, own.rate[1]], ['runs', 5]);
  // этажи по очереди каждые 10 минут: F7 — 6 заходов в час, а не 3
  assert.equal(floorPace({ dungeons: { recentRuns: [...run('F6', 0, 20, 40, 60), ...run('F7', 10, 30, 50, 70)] } }, 'F7').rate[1], 6);
  assert.equal(floorPace({ dungeons: { recentRuns: run('F7', 0, 12, 24) } }, 'F7').from, null, 'двух промежутков мало');
  // лучший заход 20 минут: больше трёх в час не выйдет
  const slow = floorPace({ dungeons: { fastestSPlus: { 7: 20 * MIN } } }, 'F7');
  assert.deepEqual([slow.from, slow.rate[1]], ['best', 3]);
  assert.ok(slow.rate[0] < 3);
});

test('Year of the Witch: раз в 12 лет SkyBlock, считая от 476', async () => {
  const { MISC_METHODS } = await import('../src/market/methods/misc.js');
  const { sbStart, YEAR } = await import('../src/calendar/time.js');
  const req = now => MISC_METHODS.find(x => x.id === 'year-witch').req({}, { now })[0];
  assert.equal(req(sbStart(476, 0, 1) + 1000).ok, true);
  assert.equal(req(sbStart(488, 0, 1) + YEAR - 1000).ok, true);
  assert.equal(req(sbStart(477, 0, 1) + 1000).ok, false);
});
