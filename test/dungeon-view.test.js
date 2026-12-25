import { test } from 'node:test';
import assert from 'node:assert/strict';
import { floorIndex, floorsView, chestMoneyView, lootPrice, sellValue, dungeonStages } from '../src/guides/dungeon-view.js';
import { essenceWays, floorEssenceView } from '../src/guides/essence-view.js';
import { buildGuide } from '../src/guides/index.js';
import { ownercatMember, PRICES } from './fixtures/ownercat.js';

const it = (id, name, kind, more = {}) => ({ id, name, kind, sources: [], labels: { stage: { from: 'mid' }, branch: 'dungeons' }, ...more });
const ch = (chest, coins, chance, count) => ({ chest, coins, chance, ...(count ? { count } : {}) });
const CAT = {
  items: {
    SHADOW_ASSASSIN_CHESTPLATE: it('SHADOW_ASSASSIN_CHESTPLATE', 'Shadow Assassin Chestplate', 'armor', { slot: 'chest', sources: ['d_sa'] }),
    LIVID_DAGGER: it('LIVID_DAGGER', 'Livid Dagger', 'weapon', { sources: ['d_dagger'] }),
    'ULTIMATE_WISE;1': it('ULTIMATE_WISE;1', 'Ultimate Wise I', 'enchant_book', { sources: ['d_wise'] }),
    RECOMBOBULATOR_3000: it('RECOMBOBULATOR_3000', 'Recombobulator 3000', 'material', { sources: ['d_recomb'] }),
    ESSENCE_WITHER: it('ESSENCE_WITHER', 'Wither Essence', 'material', { sources: ['d_ew'] }),
    ESSENCE_UNDEAD: it('ESSENCE_UNDEAD', 'Undead Essence', 'material', { sources: ['d_eu'] }),
  },
  nodes: { 'mob:LIVID_BOSS': { name: 'Livid' }, 'floor:F5': { name: 'Floor V' } },
  sources: {
    d_sa: { kind: 'dungeon_chest', output: 'SHADOW_ASSASSIN_CHESTPLATE', where: 'floor:F5', by: 'LIVID_BOSS', chests: [ch('Obsidian Chest', 10_000_000, 0.01), ch('Bedrock Chest', 10_000_000, 0.02)] },
    d_dagger: { kind: 'dungeon_chest', output: 'LIVID_DAGGER', where: 'floor:F5', by: 'LIVID_BOSS', chests: [ch('Bedrock Chest', 7_000_000, 0.03)] },
    d_wise: { kind: 'dungeon_chest', output: 'ULTIMATE_WISE;1', where: 'floor:F5', by: 'LIVID_BOSS', chests: [ch('Gold Chest', 100_000, 0.2), ch('Obsidian Chest', 1_000_000, 0.2), ch('Bedrock Chest', 2_000_000, 0.2)] },
    d_recomb: { kind: 'dungeon_chest', output: 'RECOMBOBULATOR_3000', where: 'floor:F5', by: 'LIVID_BOSS', chests: [ch('Bedrock Chest', 6_000_000, 0.005)] },
    d_ew: { kind: 'dungeon_chest', output: 'ESSENCE_WITHER', where: 'floor:F5', perRun: true, count: 2, countMax: 6, chests: [ch('Gold Chest', 0, 1, 2), ch('Bedrock Chest', 0, 1, 6)] },
    d_eu: { kind: 'dungeon_chest', output: 'ESSENCE_UNDEAD', where: 'floor:F5', perRun: true, count: 10, countMax: 30, chests: [ch('Gold Chest', 0, 1, 10), ch('Bedrock Chest', 0, 1, 30)] },
  },
  edges: [{ type: 'requires', from: 'catacombs:14', to: 'floor:F5' }, { type: 'requires', from: 'catacombs:14', to: 'item:LIVID_DAGGER' }],
};
const P = { SHADOW_ASSASSIN_CHESTPLATE: 30_000_000, LIVID_DAGGER: 8_000_000, ENCHANTMENT_ULTIMATE_WISE_1: 300_000, RECOMBOBULATOR_3000: 9_000_000, ESSENCE_WITHER: 3000, ESSENCE_UNDEAD: 1000 };
const ctxOf = (m = {}) => ({ catalog: CAT, m, price: id => P[id] || 0, has: () => false, game: {} });
const sp = v => String(v).replace(/\s/g, ' ');

test('Dungeons: этаж из справочника — босс, вход, лут сундуков и Essence за заход', () => {
  const ix = floorIndex(CAT);
  const f5 = ix.get('F5');
  assert.equal(f5.boss, 'Livid');
  assert.equal(f5.req, 14);
  assert.deepEqual(f5.loot.map(l => l.id).sort(), ['LIVID_DAGGER', 'RECOMBOBULATOR_3000', 'SHADOW_ASSASSIN_CHESTPLATE', 'ULTIMATE_WISE;1']);
  assert.deepEqual([f5.essence.WITHER.min, f5.essence.WITHER.max], [2, 6]);
  assert.deepEqual([f5.essence.UNDEAD.min, f5.essence.UNDEAD.max], [10, 30]);
  assert.equal(floorIndex(CAT), ix, 'индекс считается один раз на справочник');
  assert.equal(floorIndex(null), null);
});

test('Dungeons: книга чар из сундука оценивается по цене Bazaar', () => {
  assert.equal(lootPrice(ctxOf(), 'ULTIMATE_WISE;1'), 300_000);
  assert.equal(lootPrice(ctxOf(), 'LIVID_DAGGER'), 8_000_000);
});

test('Dungeons: карточки этажей — пройденный, следующий и закрытый, лут раскрывается', () => {
  const d = { floors: { 0: 5, 1: 4, 2: 3, 3: 2, 4: 1 }, masterFloors: {} };
  const v = floorsView(ctxOf(), { d, cata: 14, isOpen: f => f <= 5, nextFloor: 5, bosses: ['', 'Bonzo'] });
  assert.equal(v.type, 'tiles');
  assert.equal(v.items.length, 8);
  const f5 = v.items.find(x => x.key === 'F5');
  assert.equal(f5.name, 'F5 · Livid');
  assert.equal(f5.state, 'next');
  assert.equal(f5.icon, 'SHADOW_ASSASSIN_CHESTPLATE', 'значок — снаряжение, а не материал');
  assert.deepEqual(f5.facts[0], ['Вход', 'Catacombs 14']);
  assert.match(f5.facts[1][1], /Wither 2–6 · Undead 10–30/);
  assert.match(sp(f5.more.label), /Лут сундуков \(3\)/, 'частая книга в заметный лут не идёт');
  assert.match(f5.more.parts[0].text, /Bedrock Chest · шанс 2%/);
  assert.equal(v.items.find(x => x.key === 'F1').state, 'done');
  assert.equal(v.items.find(x => x.key === 'F6').state, 'off');
  assert.equal(v.items.find(x => x.key === 'F1').name, 'F1 · Bonzo', 'без справочника по этажу — имя босса из гайда');
  const guest = floorsView(ctxOf({ guest: true }), { d: {}, cata: 0, isOpen: () => false });
  assert.ok(guest.items.every(x => !x.chip && !x.state), 'гостю без отметок');
  assert.equal(floorsView({ ...ctxOf(), catalog: null }, { d, cata: 1, isOpen: () => true }), null);
});

test('Dungeons: доход захода — самый выгодный сундук, забрать можно один', () => {
  const v = chestMoneyView(ctxOf(), { floor: 'F5', mine: true });
  const by = Object.fromEntries(v.items.map(x => [x.key, x]));
  // в плитке — доля сундука в доходе захода. Gold: в среднем книга 0,2 × 300k + Essence 16k дешевле открытия (100k), но лут видно до оплаты:
  // с книгой сундук даёт 216k, и берут его, когда Bedrock и Obsidian пустые, — 0,99 × 0,945847 × 0,2 × 216k
  assert.equal(sp(by.Gold.value), '~40,5 тыс.');
  assert.equal(by.Gold.chip.text, 'чаще всего выгоднее');
  assert.deepEqual(by.Gold.facts.map(x => x.map(sp)), [['Открыть', 'от 100 тыс.'], ['Выгоднее остальных', 'в 19% заходов'], ['Essence', 'Wither 2 · Undead 10 · ~16 тыс.']]);
  // Bedrock: 0,02 × 20,048M (Shadow Assassin) + 0,99 × (0,0049 × 3,048M (Recombobulator) + 0,029253 × 1,048M (Livid Dagger))
  assert.equal(by.Bedrock.chip.text, 'больше всего денег');
  assert.equal(by.Bedrock.state, 'next');
  assert.equal(sp(by.Bedrock.value), '~446,1 тыс.');
  assert.deepEqual(by.Bedrock.more.parts.map(p => p.title), ['Shadow Assassin Chestplate', 'Livid Dagger', 'Recombobulator 3000'], 'Ultimate Wise I дешевле сундука');
  assert.match(sp(by.Bedrock.more.parts[1].text), /шанс 3% · цена ~8 млн · весь сундук с ней чистыми ~1,05 млн/);
  // за заход — сумма плиток: ещё Obsidian с Shadow Assassin, 0,98 × 0,01 × 20M
  assert.equal(sp(by.Obsidian.value), '~196 тыс.');
  const head = Object.fromEntries(v.head.map(h => [h.label, sp(h.value)]));
  assert.equal(head['Твой этаж'], 'F5');
  assert.equal(head['Больше всего денег даёт'], 'Bedrock Chest');
  assert.equal(head['Чаще всего выгоднее'], 'Gold Chest');
  assert.equal(head['Чистыми за заход'], '~682,5 тыс.');
  assert.equal(chestMoneyView({ ...ctxOf(), price: () => 0 }, { floor: 'F5' }), null, 'без цен блока нет');
  assert.equal(chestMoneyView(ctxOf(), { floor: 'F6' }), null);
});

test('Dungeons: есть рынок — цены как в «Заработке»: ордер Bazaar и медиана продаж аукциона', () => {
  const market = { catalog: CAT, tax: 0, bazaar: new Map([['ENCHANTMENT_ULTIMATE_WISE_1', { buy: 400_000, sell: 300_000, buyWeek: 1e6, sellWeek: 1e6 }], ['ESSENCE_WITHER', { buy: 3000, sell: 2000, buyWeek: 1e6, sellWeek: 1e6 }]]), bin: new Map(), sold: { prices: {} } };
  const ctx = { ...ctxOf(), market };
  assert.equal(Math.round(sellValue(ctx, 'ULTIMATE_WISE;1') / 1000), 400, 'продаём ордером');
  assert.equal(lootPrice(ctx, 'ULTIMATE_WISE;1'), 300_000, 'в списке лута — обычная цена сайта');
  const v = chestMoneyView(ctx, { floor: 'F5' });
  assert.match(sp(v.items.find(x => x.key === 'Gold').more.parts[0].text), /цена ~400 тыс\./);
  assert.ok(v.items.find(x => x.key === 'Bedrock').facts.some(x => x[0] === 'Без цены'), 'чего на рынке нет, то без цены');
});

test('Dungeons: путь по этапам — снаряжение из сундуков, без книг', () => {
  const v = dungeonStages(ctxOf(), { here: 'mid', hereLabel: 'ты здесь' });
  const ids = JSON.stringify(v);
  assert.match(ids, /LIVID_DAGGER/);
  assert.doesNotMatch(ids, /ULTIMATE_WISE/);
});

test('Essence: Wither и Undead по этажам из справочника', () => {
  const v = floorEssenceView(ctxOf(), { myFloor: 'F5' });
  assert.equal(v.type, 'tiles');
  const f5 = v.items.find(x => x.key === 'F5');
  assert.ok(f5, 'этаж игрока есть в списке');
  assert.match(JSON.stringify(f5), /2–6|10–30/);
});

test('Essence: «Где взять» без справочника — прежний список, с ним — из способов добычи', () => {
  const t = { id: 'ESSENCE_WITHER', info: { get: ['Catacombs F7.', 'Bazaar — купить напрямую.'] } };
  assert.deepEqual(essenceWays({ catalog: null, m: {} }, t), t.info.get);
  const lines = essenceWays(ctxOf(), t);
  assert.ok(lines.length >= 1);
  assert.ok(lines.some(l => /^Bazaar/.test(l)), 'Bazaar остаётся при открытом рынке');
  const iron = essenceWays(ctxOf({ gameMode: 'ironman', mode: 'ironman' }), t);
  assert.ok(!iron.some(l => /^Bazaar/.test(l)) || iron === t.info.get, 'на Ironman покупку не советуем');
});

test('гайды Dungeons и Essence со справочником: новые блоки и прежние таблицы для поиска', () => {
  const m = ownercatMember();
  const deps = { priceOf: id => P[id] || PRICES[id] || 0, catalog: CAT };
  const g = buildGuide('dungeons', m, {}, deps);
  assert.notEqual(g.status, 'error', g.summary);
  const sec = t => g.sections.find(s => s.title === t);
  assert.equal(sec('Этажи Catacombs').view.type, 'tiles');
  assert.equal(sec('Dungeons в цифрах').view.type, 'stats');
  assert.ok(sec('Этажи Catacombs').rows?.length || sec('Этажи Catacombs').text, 'текст для поиска остаётся');
  const e = buildGuide('essence', m, {}, deps);
  assert.notEqual(e.status, 'error', e.summary);
  assert.ok(e.sections.find(s => s.title === 'Wither и Undead Essence по этажам')?.view);
  const plain = buildGuide('dungeons', m, {}, { priceOf: deps.priceOf });
  assert.notEqual(plain.status, 'error', plain.summary);
});
