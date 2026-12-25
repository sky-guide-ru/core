// «Твои вещи»: вещи без дела, движение цен своих вещей, мешки
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { myItems, moveDelta } from '../src/market/my-items.js';

const item = (id, name, type, extra = {}) => ({ id, name, count: 1, lore: ['…', `§6§lLEGENDARY ${type}`], ...extra });
const VALUE = { DIVAN_DRILL: 900e6, JASPER_DRILL_X: 66e6, MOSQUITO_BOW: 61e6, TERMINATOR: 600e6, YETI_SWORD: 82e6, ASPECT_OF_THE_DRAGON: 9e6, WOLF_TOOTH: 0 };
const QUOTES = {
  JASPER_DRILL_X: { market: 'ah', sell: 57e6, sellNet: 56e6, sold24: 137, d1: 2, d7: -3 },
  MOSQUITO_BOW: { market: 'ah', sell: 33e6, sellNet: 32e6, sold24: 43, d1: -13.4, d7: -17 },
  TERMINATOR: { market: 'ah', sell: 350e6, sellNet: 340e6, sold24: 30, d1: -0.7, d7: -8 },
  YETI_SWORD: { market: 'ah', sell: 46e6, sellNet: 45e6, sold24: 77, d1: -4, d7: -6 },
  ASPECT_OF_THE_DRAGON: { market: 'ah', sell: 3e6, sellNet: 2.9e6, sold24: 200, d1: 5, d7: 5 },
  DIVAN_DRILL: { market: 'ah', sell: 800e6, sellNet: 780e6, sold24: 3, d1: 40, d7: 40 },
  ENCHANTED_WET_SPONGE: { market: 'bazaar', sell: 400e3, sellNet: 395e3, sellWeek: 7000, d1: 10, d7: 20 },
};
const member = (extra = {}) => ({
  mode: { market: true },
  inv: {
    inventory: [item('DIVAN_DRILL', 'Titanium Drill DR-X655', 'DRILL'), item('TERMINATOR', 'Hasty Terminator', 'BOW')],
    armor: [], equipment: [], wardrobe: [], wardrobeEquipment: [], vault: [], talismans: [],
    enderChest: [item('MOSQUITO_BOW', 'Precise Mosquito Shortbow', 'BOW'), item('YETI_SWORD', 'Yeti Sword', 'SWORD'),
      item('ASPECT_OF_THE_DRAGON', 'Aspect of the Dragons', 'SWORD')],
    backpacks: { 0: [item('JASPER_DRILL_X', 'Fleet Jasper Drill X', 'DRILL')] },
    sacks: { ENCHANTED_WET_SPONGE: 56 },
    ...extra,
  },
});
const o = { value: it => VALUE[it.id] || 0, quote: id => QUOTES[id] || null, name: id => id };

test('без дела: бур и лук, заменённые лучшими, и вещь вне плана; дешёвое и надетое не берём', () => {
  const r = myItems(member(), o);
  const byId = Object.fromEntries(r.idle.map(x => [x.id, x]));
  assert.equal(byId.JASPER_DRILL_X.kind, 'rep');
  assert.match(byId.JASPER_DRILL_X.reason, /Titanium Drill DR-X655/);
  assert.equal(byId.JASPER_DRILL_X.where, 'Backpack 1');
  assert.equal(byId.MOSQUITO_BOW.kind, 'rep');
  assert.equal(byId.YETI_SWORD.kind, 'ask'); // меч другого занятия — только спрашиваем
  assert.ok(!byId.ASPECT_OF_THE_DRAGON, 'дешевле 5 млн');
  assert.ok(!byId.DIVAN_DRILL && !byId.TERMINATOR, 'вещи в инвентаре в деле');
  assert.deepEqual(r.idle.map(x => x.id), ['JASPER_DRILL_X', 'YETI_SWORD', 'MOSQUITO_BOW']); // по цене продажи
  assert.equal(r.totals.idle, 56e6 + 45e6 + 32e6);
});

test('без дела: оружие Dungeons своего класса не трогаем, чужого — спрашиваем; лук нужен любому классу', () => {
  const idle = cls => {
    const m = member({ inventory: [] }); // Terminator не с собой: Mosquito Shortbow ничем не заменён
    if (cls) m.dungeons = { selectedClass: cls };
    return myItems(m, o).idle.map(x => x.id);
  };
  assert.ok(!idle('mage').includes('YETI_SWORD'), 'Yeti Sword — оружие мага');
  assert.ok(idle('archer').includes('YETI_SWORD'));
  for (const cls of ['mage', 'archer', null]) assert.ok(!idle(cls).includes('MOSQUITO_BOW'), 'лук из лестницы не предлагаем');
});

test('без дела: Soulbound, сданное в Museum и вещи плана не советуем', () => {
  const m = member();
  m.inv.enderChest[0].lore = ['§8§l* Soulbound *', '§6§lLEGENDARY BOW'];
  m.inv.enderChest[1].museum = true;
  const r = myItems(m, { ...o, roadmap: [{ done: false, items: ['JASPER_DRILL_X'] }] });
  assert.deepEqual(r.idle.map(x => x.id), []);
});

test('движение цен: только живой рынок, сумма по своему количеству', () => {
  const r = myItems(member(), o);
  const ids = r.moves.d1.map(x => x.id);
  assert.ok(!ids.includes('DIVAN_DRILL'), '3 продажи в сутки — не живой рынок');
  const sponge = r.moves.d1.find(x => x.id === 'ENCHANTED_WET_SPONGE');
  assert.equal(sponge.count, 56);
  assert.equal(sponge.delta, Math.round(moveDelta(400e3 * 56, 10)));
  assert.ok(r.moves.d1[0].pct >= r.moves.d1.at(-1).pct, 'от роста к падению');
  assert.equal(r.moveTotal.d1, r.moves.d1.reduce((s, x) => s + x.delta, 0));
});

test('замена лежит в рюкзаке рядом — всё равно «заменён»; скачок AH на −87% за сутки — шум', () => {
  const m = member();
  m.inv.backpacks[0].push(m.inv.inventory.shift()); // DR-X655 тоже в рюкзаке
  QUOTES.TERMINATOR.d1 = -87.5;
  const r = myItems(m, o);
  QUOTES.TERMINATOR.d1 = -0.7;
  assert.equal(r.idle.find(x => x.id === 'JASPER_DRILL_X').kind, 'rep');
  assert.ok(!r.idle.some(x => x.id === 'DIVAN_DRILL'), 'лучший бур не продаём');
  assert.ok(!r.moves.d1.some(x => x.id === 'TERMINATOR'));
});

test('мешки берутся из «Что продать», Ironman и закрытый API — пусто', () => {
  const sellItems = [{ id: 'ENCHANTED_WET_SPONGE', name: 'Enchanted Wet Sponge', count: 56, where: [{ key: 'sacks' }], now: { total: 21.8e6, how: 'bazaar' }, wait: { total: 22.8e6 } },
    { id: 'X', name: 'X', count: 1, where: [{ key: 'ender' }], now: { total: 99e6 }, wait: { total: 99e6 } }];
  const r = myItems(member(), { ...o, sellItems });
  assert.deepEqual(r.sacks.map(x => x.id), ['ENCHANTED_WET_SPONGE']);
  assert.equal(r.totals.sell, r.totals.idle + 21.8e6);
  assert.equal(myItems({ ...member(), mode: { market: false } }, o).idle.length, 0);
  assert.equal(myItems({ inv: { apiDisabled: true } }, o).apiDisabled, true);
});
