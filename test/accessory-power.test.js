// Accessory Power: очки своих аксессуаров, чего не хватает, порядок покупок вместе с местом в сумке, шаги плана (parse/gear.js, parse/acc-meta.js, advisor)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neu } from '../src/neu.js';
import { prices } from '../src/prices.js';
import { normalizeItem } from '../src/nbt.js';
import { auctionKey } from '../src/market/auctions.js';
import { analyzeAccessories } from '../src/parse/gear.js';
import { accSteps, loreAp } from '../src/parse/acc-meta.js';
import { accessoryRules, bagNote } from '../src/advisor/lib/rules/economy.js';
import { planItemUpgrades } from '../src/analysis/item-upgrades.js';
import { bitsAnalysis } from '../src/analysis/bits.js';

const acc = (id, rarity, ap, more = {}) => ({ id, name: more.name || id.split('_').map(w => w[0] + w.slice(1).toLowerCase()).join(' '), rarity, type: 'ACCESSORY', recipes: [], lore: [...(ap ? [`§7Accessory Power: §6+${ap}`] : ['§7Без очков']), `§9§l${rarity} ACCESSORY`], ...more });
const ITEMS = [
  acc('WOLF_TALISMAN', 'UNCOMMON', 5), acc('WOLF_RING', 'RARE', 8), acc('WOLF_ARTIFACT', 'EPIC', 12),
  acc('HEGEMONY_ARTIFACT', 'LEGENDARY', 32), acc('RIFT_PRISM', 'RARE', 8), acc('SPIKED_TALISMAN', 'UNCOMMON', 5),
  acc('ABICASE_SUMSUNG_1', 'RARE', 8), acc('ABICASE_SUMSUNG_2', 'RARE', 8), acc('ABICASE_REZAR', 'RARE', 8),
  acc('PERSONAL_COMPACTOR_7000', 'EPIC', 0), acc('OLD_BUCKET', 'SPECIAL', 0),
  acc('ZOMBIE_RING', 'UNCOMMON', 5, { crafttext: 'Requires: Zombie Slayer 7', slayer_req: 'ZOMBIE_7', requirements: [{ type: 'SLAYER', slayer_boss_type: 'zombie', level: 7 }] }),
];
const ABI = ['ABICASE_SUMSUNG_1', 'ABICASE_SUMSUNG_2', 'ABICASE_REZAR'];
const UP = { WOLF_TALISMAN: ['WOLF_RING', 'WOLF_ARTIFACT'], WOLF_RING: ['WOLF_ARTIFACT'], ...Object.fromEntries(ABI.map(id => [id, ABI.filter(x => x !== id)])) };
const BIN = { WOLF_TALISMAN: 50_000, WOLF_RING: 200_000, WOLF_ARTIFACT: 4_000_000, HEGEMONY_ARTIFACT: 60e6, RIFT_PRISM: 1.4e9, SPIKED_TALISMAN: 350_000, ABICASE_SUMSUNG_1: 8e6, ABICASE_SUMSUNG_2: 12e6, ABICASE_REZAR: 7e6, PERSONAL_COMPACTOR_7000: 5e6, ZOMBIE_RING: 100_000 };
/** База предметов и цены на время теста */
function withBase(fn) {
  const old = { items: neu.items, constants: neu.constants }, oldP = { bin: prices.bin, bazaar: prices.bazaar, sold: prices.sold };
  neu.items = new Map(ITEMS.map(i => [i.id, i])); neu.constants = { misc: { talisman_upgrades: UP } };
  prices.bin = new Map(Object.entries(BIN).map(([k, price]) => [k, { price }])); prices.sold = { hourly: {}, samples: {} };
  prices.bazaar = new Map([['RECOMBOBULATOR_3000', { buy: 10e6, sell: 9.8e6 }]]);
  try { return fn(); } finally { Object.assign(neu, old); Object.assign(prices, oldP); }
}
// вещь игрока: очки в описании — как в игре
const own = (id, rarity, ap, more = {}) => ({ id, name: id, rarity, lore: ap ? [`§7Accessory Power: §6+${ap}`, `§l${rarity} ACCESSORY`] : [], recomb: false, ...more });
const player = (talismans, more = {}) => ({ magicalPower: 0, slayers: { zombie: { level: 1 } }, skills: {}, collections: { REDSTONE: 0 }, bagUpgrades: 0, ...more, inv: { talismans, ...(more.inv || {}) } });

test('очки — из описания вещи: Recombobulator, двойной Hegemony и контакты Abicase игра уже посчитала', () => withBase(() => {
  assert.deepEqual([loreAp(['§7Accessory Power: §6+1,234']), loreAp(['§7Strength: §c+5']), loreAp(null)], [1234, null, null]);
  const a = analyzeAccessories(player([own('HEGEMONY_ARTIFACT', 'MYTHIC', 44, { recomb: true }), own('ABICASE_REZAR', 'RARE', 31), own('WOLF_RING', 'RARE', 8), own('OLD_BUCKET', 'SPECIAL', 0, { lore: ['§7Без очков', '§l SPECIAL ACCESSORY'] })]));
  assert.equal(a.calculatedMp, 44 + 31 + 8);
  // описаний нет (урезанный профиль) — по таблице справочника: Hegemony вдвое, Abicase + контакты / 2, Special — 0
  const bare = analyzeAccessories(player([own('HEGEMONY_ARTIFACT', 'LEGENDARY'), own('ABICASE_REZAR', 'RARE'), own('OLD_BUCKET', 'SPECIAL')], { abiphone: { active: ['a', 'b', 'c', 'd', 'e'] } }));
  assert.equal(bare.calculatedMp, 32 + 8 + 2);
}));

test('Abicase: модель — из поля model, в сумке работает один чехол, покупать предлагаем одну самую дешёвую модель', () => withBase(() => {
  const raw = model => ({ tag: { ExtraAttributes: { id: 'ABICASE', ...(model ? { model } : {}) }, display: { Name: '§9Abicase', Lore: ['§9§lRARE ACCESSORY'] } } });
  assert.deepEqual([normalizeItem(raw('REZAR')).id, normalizeItem(raw('SUMSUNG_1')).id, normalizeItem(raw()).id], ['ABICASE_REZAR', 'ABICASE_SUMSUNG_1', 'ABICASE']);
  assert.deepEqual(auctionKey({ id: 'ABICASE_REZAR' }), { key: 'ABICASE_REZAR', group: 'ABICASE' });
  const abi = r => r.missing.filter(x => x.id.startsWith('ABICASE')).map(x => x.id);
  assert.deepEqual(abi(analyzeAccessories(player([]))), ['ABICASE_REZAR'], 'дешевле всех — одна строка');
  assert.deepEqual(analyzeAccessories(player([])).missing.find(x => x.id === 'ABICASE_REZAR').tier, [1, 1], 'модели — не ступени линейки');
  const two = analyzeAccessories(player([own('ABICASE_SUMSUNG_1', 'RARE', 10), own('ABICASE_SUMSUNG_2', 'EPIC', 14, { recomb: true })]));
  assert.equal(two.calculatedMp, 14, 'второй чехол очков не добавляет');
  assert.deepEqual(two.list.filter(x => x.active).map(x => x.id), ['ABICASE_SUMSUNG_2']);
  assert.deepEqual(abi(two), []);
  assert.deepEqual(abi(analyzeAccessories(player([own('ABICASE', 'RARE', 10)]))), [], 'старый разбор без модели — чехол уже есть');
}));

test('чего не хватает: без очков в описании не советуем, Rift Prism — обычный аксессуар, требование — отдельно', () => withBase(() => {
  const a = analyzeAccessories(player([]));
  const by = new Map(a.missing.map(r => [r.id, r]));
  assert.ok(!by.has('PERSONAL_COMPACTOR_7000') && !by.has('OLD_BUCKET'));
  assert.deepEqual([by.get('RIFT_PRISM').gain, by.get('HEGEMONY_ARTIFACT').gain], [8, 32]);
  assert.equal(by.get('ZOMBIE_RING').locked, 'Zombie Slayer 7');
  assert.equal(by.get('ZOMBIE_RING').req, null, 'то же требование второй раз не пишем');
  assert.ok(a.steps.find(s => s.id === 'ZOMBIE_RING').locked);
  assert.equal(analyzeAccessories(player([], { slayers: { zombie: { level: 7 } } })).missing.find(r => r.id === 'ZOMBIE_RING').locked, undefined);
  // отданную до 0.27.3 призму игра вернула в сумку
  assert.ok(!analyzeAccessories(player([], { riftPrism: true })).missing.some(r => r.id === 'RIFT_PRISM'));
}));

test('аксессуар лежит вне сумки: «положи», а не «купи»', () => withBase(() => {
  const m = player([own('WOLF_TALISMAN', 'UNCOMMON', 5)], { inv: { backpacks: { 1: [own('WOLF_RING', 'RARE', 8), own('RIFT_PRISM', 'RARE', 8)] }, enderChest: [own('ZOMBIE_RING', 'UNCOMMON', 5), own('PERSONAL_COMPACTOR_7000', 'EPIC', 0)] } });
  const a = analyzeAccessories(m), out = new Map(a.outside.map(r => [r.id, r]));
  assert.deepEqual([...out.keys()].sort(), ['RIFT_PRISM', 'WOLF_RING', 'ZOMBIE_RING']);
  assert.deepEqual([out.get('WOLF_RING').gain, out.get('WOLF_RING').replaces], [3, 'WOLF_TALISMAN'], 'старшая версия ляжет на место младшей');
  assert.equal(out.get('WOLF_RING').where, 'Backpack 2');
  assert.equal(out.get('ZOMBIE_RING').locked, 'Zombie Slayer 7');
  assert.ok(!a.missing.some(r => out.has(r.id)) && !a.steps.some(s => out.has(s.id) && s.kind === 'buy'));
  // следующий шаг линейки считается от своей лучшей версии, где бы она ни лежала
  const next = a.missing.find(r => r.id === 'WOLF_ARTIFACT');
  assert.equal(next.gain, 4);
  assert.equal(next.price, 4_000_000 - 200_000);
  // талисман, который заменит кольцо из рюкзака, не улучшаем: ни «купить кольцо», ни Recombobulator
  assert.ok(!a.steps.some(s => s.id === 'WOLF_TALISMAN' || s.target === 'WOLF_RING'), JSON.stringify(a.steps));
  assert.equal(a.notRecombCount, 0);
}));

test('порядок покупок: цена за 1 AP вместе с местом в сумке, Recombobulator и старшая версия места не занимают', () => withBase(() => {
  const row = (id, price, gain, more = {}) => ({ id, name: id, rarity: 'RARE', price, gain, family: [id], ...more });
  const missing = [row('A', 900_000, 3), row('B', 1_200_000, 3), row('C', 3_200_000, 8), row('NO_LOTS', 10_000, 8, { noLots: true }), row('LOCKED', 10_000, 8, { locked: 'Zombie Slayer 7' })];
  const list = [{ id: 'OWN', name: 'Own', rarity: 'LEGENDARY', active: true, canRecomb: true, mp: 16 }];
  const ids = bag => accSteps({ list, missing, bag }).steps.map(s => s.id + (s.slot ? `+${s.slot / 1e6}` : ''));
  // места хватает: A 0,3 млн за 1 AP, B и C по 0,4, рекомб 1,67
  const free = ids({ free: 9, bought: 21 });
  assert.deepEqual(free.filter(x => !/NO_LOTS|LOCKED/.test(x)), ['A', 'C', 'B', 'OWN'].sort((a, b) => free.indexOf(a) - free.indexOf(b)));
  assert.equal(free.filter(x => !/NO_LOTS|LOCKED/.test(x))[0], 'A');
  assert.equal(free.at(-1), 'OWN');
  // один свободный слот, дальше у Jacobus по 5 млн за слот: C 1,03 млн за 1 AP, рекомб 1,67, B — 2,07
  const tight = ids({ free: 1, bought: 21 }).filter(x => !/NO_LOTS|LOCKED/.test(x));
  assert.deepEqual(tight, ['A', 'C+5', 'OWN', 'B+5']);
  // купить сейчас нельзя — место под такие не считаем
  assert.ok(accSteps({ list, missing, bag: { free: 0, bought: 21 } }).steps.filter(s => s.noLots || s.locked).every(s => !s.slot));
  // без сведений о сумке и когда у Jacobus куплено всё — просто цена
  assert.ok(accSteps({ list, missing }).steps.every(s => !s.slot));
  assert.ok(accSteps({ list, missing, bag: { free: 0, bought: 99 } }).steps.every(s => !s.slot));
}));

test('одна версия семейства в плане — выгодная с учётом места: дешёвая младшая проигрывает, когда слот дорогой', () => withBase(() => {
  const missing = [{ id: 'WOLF_TALISMAN', name: 'T', rarity: 'UNCOMMON', price: 50_000, gain: 5, family: ['WOLF_TALISMAN', 'WOLF_RING', 'WOLF_ARTIFACT'] }, { id: 'WOLF_ARTIFACT', name: 'A', rarity: 'EPIC', price: 4_000_000, gain: 12, family: ['WOLF_TALISMAN', 'WOLF_RING', 'WOLF_ARTIFACT'] }];
  assert.deepEqual(accSteps({ list: [], missing, bag: { free: 5, bought: 21 } }).steps.map(s => s.id), ['WOLF_TALISMAN']);
  assert.deepEqual(accSteps({ list: [], missing, bag: { free: 0, bought: 21 } }).steps.map(s => [s.id, s.cost]), [['WOLF_ARTIFACT', 9_000_000]]);
}));

// Шаги плана по готовому разбору сумки
const plan = (acc2, { liquid = 100e6, mp = 900, m = {}, ...ctx } = {}) => { const out = []; accessoryRules({ m: { magicalPower: mp, inv: { talismans: [] }, ...m }, market: true, hasPrices: true, liquid, price: () => 0, buy: () => 0, acc: { missing: [], steps: [], ...acc2 }, ...ctx }, s => out.push(s)); return id => out.find(s => s.id === id); };
const buy = (id, cost, gain, more = {}) => ({ kind: 'buy', id, name: id, rarity: 'RARE', cost, gain, ...more });
const recomb = (id, cost, gain, rarity = 'LEGENDARY', to = 'MYTHIC') => ({ kind: 'recomb', id, name: id, rarity, to, cost, gain });

test('план: слоты у Jacobus покупаются парами — деньги считаются по-настоящему', () => {
  // три аксессуара по 1 млн, слот 5 млн: пара слотов (10 млн), второй из пары уже оплачен, третий — снова пара
  const steps = [1, 2, 3].map(i => buy(`A${i}`, 6e6, 8, { slot: 5e6 }));
  const s = plan({ steps }, { liquid: 13e6 })('mp-cheap');
  assert.deepEqual(s.items, ['A1', 'A2'], '11 млн за первый с парой слотов, 1 млн за второй; на третий не хватит');
  assert.equal(s.cost, 12e6);
  assert.match(s.how.at(-1), /Потом, когда появятся деньги: ещё 1 шт\., \+8 AP за ~11 млн/);
  assert.match(s.how[0], /~1 млн и слот в сумке ~5 млн/);
});

test('план: Recombobulator раньше аксессуаров, если за 1 AP он дешевле, и только на то, что по карману', () => {
  const steps = [buy('A1', 400_000, 8), recomb('R1', 10e6, 6), recomb('R2', 10e6, 6), recomb('R3', 10e6, 6), buy('DEAR', 160e6, 8)];
  const at = plan({ steps, notRecombCount: 3, recombPrice: 10e6, recombGain: 18 }, { liquid: 25e6, mp: 960 });
  assert.deepEqual(at('mp-cheap').items, ['A1']);
  const r = at('mp-recomb');
  assert.match(r.title, /^Recombobulator на 2 своих аксессуара: \+12 AP за ~20 млн/);
  assert.match(r.how[0], /Legendary → Mythic, \+6 AP каждый: R1, R2$/);
  assert.equal(at('mp-expensive').items[0], 'DEAR');
  assert.ok(r.priority > at('mp-expensive').priority);
  // денег на рекомб нет — общий шаг «на потом»
  const poor = plan({ steps, notRecombCount: 3, recombPrice: 10e6, recombGain: 18 }, { liquid: 1e6 })('mp-recomb');
  assert.match(poor.title, /^Рекомбобулируй аксессуары: 3 шт\., до \+18 AP$/);
  assert.equal(poor.cost, undefined);
});

test('план: место в сумке — строка, только если его может не хватить', () => {
  const m = { bagUpgrades: 21, collections: { REDSTONE: 250_000 } }; // 18 + 48 + 42 = 108 точно, до 124
  assert.equal(bagNote(m, 100, 8), null);
  assert.match(bagNote(m, 105, 8), /^Проверь место.*занято 105, слотов точно есть 108.*за 10 млн/);
  assert.match(bagNote(m, 120, 8), /^В Accessory Bag не хватит места: занято 120, слотов не больше 124/);
  assert.match(bagNote({ ...m, bagUpgrades: 99 }, 290, 5), /у Jacobus куплено всё/);
});

test('Ironman: из линейки — ближайшая ступень, закрытый рецепт — отдельной строкой', () => {
  const wolf = ['WOLF_TALISMAN', 'WOLF_RING', 'WOLF_ARTIFACT'];
  const missing = [
    { id: 'WOLF_ARTIFACT', name: 'Wolf Artifact', gain: 12, family: wolf, tier: [3, 3] }, { id: 'WOLF_RING', name: 'Wolf Ring', gain: 8, family: wolf, tier: [2, 3] },
    { id: 'BAIT', name: 'Bait Talisman', gain: 5, family: ['BAIT'], tier: [1, 1], req: 'коллекция Raw Cod VI' }, { id: 'SHADY', name: 'Shady Ring', gain: 5, family: ['SHADY'], tier: [1, 1], req: 'Combat 5' },
  ];
  const hint = { SHADY: { kind: 'npc', coins: 500_000, text: 'купить у NPC Lucius' } };
  const s = plan({ missing }, { market: false, mode: { label: 'Ironman' }, opts: { items: new Map() }, obtain: id => hint[id] || { kind: 'craft', text: 'скрафтить' } })('mp-cheap');
  assert.deepEqual(s.items, ['SHADY', 'WOLF_RING']);
  assert.ok(s.how.some(h => h === 'Рецепт пока закрыт: Bait Talisman (коллекция Raw Cod VI)'), s.how.join('\n'));
});

test('карточка вещи: Recombobulator не ставится на Runebook, модели Abicase друг друга не улучшают, очки Hegemony вдвое', () => withBase(() => {
  const ctx = { constants: neu.constants, getItem: id => neu.items.get(id), priceOf: id => BIN[id] || (id === 'RECOMBOBULATOR_3000' ? 10e6 : 0), petPriceOf: () => 0, member: null };
  const steps = (id, rarity = 'RARE') => Object.fromEntries(Object.values(planItemUpgrades({ id, name: id, rarity, lore: [`§l${rarity} ACCESSORY`], upgrades: [] }, ctx)).flat().filter(x => x?.key).map(s => [s.key, s]));
  assert.equal(steps('RUNEBOOK', 'COMMON').recomb, undefined);
  assert.equal(steps('ABICASE_REZAR').acc_upgrade, undefined);
  assert.deepEqual([steps('WOLF_RING').acc_upgrade.gain, steps('WOLF_RING').recomb.gain], [{ mp: 4 }, { mp: 4 }]);
  assert.deepEqual(steps('HEGEMONY_ARTIFACT', 'LEGENDARY').recomb.gain, { mp: 12 });
}));

test('Bits: чехол Abiphone не советуем, если есть любая модель', () => {
  const o = { sellPrice: () => 0, buyPrice: () => 0, itemName: id => id, bits: 0, fame: 0 };
  const pick = talismans => bitsAnalysis({ inv: { talismans } }, o);
  assert.ok(pick([]).forYou.some(i => i.id === 'ABICASE_SUMSUNG_1'));
  const has = pick([{ id: 'ABICASE_REZAR' }]);
  assert.ok(!has.forYou.some(i => i.id === 'ABICASE_SUMSUNG_1'));
  assert.equal(has.items.find(i => i.id === 'ABICASE_SUMSUNG_1').owned, true);
});
