// Farming Toolkit: инструменты лежат не в инвентаре, а в garden_player_data.farming_toolkit (Hunting — в foraging.hunting_toolkit).
// В ячейке — голый ExtraAttributes без названия и описания. Сайт должен видеть такие инструменты везде, где ищет вещи игрока.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import nbt from 'prismarine-nbt';
import { parseMember } from '../src/parse/profile.js';
import { allStoredItems } from '../src/parse/gear.js';
import { whereOwned } from '../src/lib/owned.js';
import { collectOwned } from '../src/advisor/lib/util.js';
import { ownedIds } from '../src/market/methods.js';
import { cropFortunes, estimateToolFortunes } from '../src/market/crop-fortune.js';
import { wikiUpgrades } from '../src/wiki/upgrades.js';
import { planItemUpgrades } from '../src/analysis/item-upgrades.js';

const S = v => ({ type: 'string', value: v }), I = v => ({ type: 'int', value: v }), B = v => ({ type: 'byte', value: v }), SH = v => ({ type: 'short', value: v });
const compound = value => ({ type: 'compound', value });
// ячейка Toolkit: gzip NBT одного ExtraAttributes, как в ответе Hypixel
const bare = (id, extra = {}) => ({ type: 0, data: gzipSync(nbt.writeUncompressed({ type: 'compound', name: '', value: { id: S(id), ...extra } })).toString('base64') });
const ench = o => compound(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, I(v)])));
// обычный инвентарь (список предметов с описанием)
const invData = items => ({ type: 0, data: gzipSync(nbt.writeUncompressed({ type: 'compound', name: '', value: { i: { type: 'list', value: { type: 'compound', value: items } } } })).toString('base64') });
const withLore = (id, name, lore) => ({ id: SH(286), Count: B(1), Damage: SH(0), tag: compound({
  ExtraAttributes: compound({ id: S(id) }),
  display: compound({ Name: S(name), Lore: { type: 'list', value: { type: 'string', value: lore } } }),
}) });

const WHEAT = bare('THEORETICAL_HOE_WHEAT_3', { levelable_lvl: I(50), enchantments: ench({ harvesting: 6, cultivating: 10, turbo_wheat: 4, dedication: 4 }) });
const CARROT = bare('THEORETICAL_HOE_CARROT_2', { levelable_lvl: I(20) });
const SICKLE_IN_HAND = bare('THEORETICAL_HOE_SUNFLOWER_3');

async function profile() {
  return parseMember({ profile_id: 'p', cute_name: 'Banana', members: { u1: {
    player_data: {}, profile: {},
    inventory: { inv_contents: invData([withLore('THEORETICAL_HOE_SUNFLOWER_3', '§6Blessed Eclipse Sickle Mk. III', ['§7Sunflower Fortune: §6+312', '§6§lLEGENDARY FARMING TOOL'])]) },
    garden_player_data: { farming_toolkit: {
      IS_UNLOCKED: true,
      IN_USE: { FARMING_TOOL: { 2: true } },
      FARMING_TOOL: { 0: WHEAT, 1: CARROT, 2: SICKLE_IN_HAND },
    } },
    foraging: { hunting_toolkit: { IS_UNLOCKED: true, HUNTING: { 0: bare('ABYSMAL_LASSO') } } },
  } } }, 'u1', {});
}

test('Toolkit: инструменты читаются, тот, что в руке (IN_USE), второй раз не считается', async () => {
  const m = await profile();
  const ids = m.inv.toolkit.map(i => i.id).sort();
  assert.deepEqual(ids, ['ABYSMAL_LASSO', 'THEORETICAL_HOE_CARROT_2', 'THEORETICAL_HOE_WHEAT_3']);
  const wheat = m.inv.toolkit.find(i => i.id === 'THEORETICAL_HOE_WHEAT_3');
  assert.equal(wheat.toolLevel, 50);
  assert.equal(wheat.enchants.harvesting, 6, 'чары из ExtraAttributes');
  assert.equal(wheat.toolkit, 'farming');
  assert.ok(wheat.name && wheat.name !== '', 'название из базы предметов, его нет в ячейке');
  // Eclipse Sickle в руке — только в инвентаре
  assert.equal(allStoredItems(m.inv).filter(i => i.id === 'THEORETICAL_HOE_SUNFLOWER_3').length, 1);
});

test('Toolkit видят все поиски вещей: карточка, Снаряжение/networth, «Что делать» и гайды, Заработок', async () => {
  const m = await profile();
  assert.deepEqual(whereOwned(m.inv, 'THEORETICAL_HOE_WHEAT_3'), [['Toolkit', 1]]);
  assert.equal(allStoredItems(m.inv).find(i => i.id === 'THEORETICAL_HOE_WHEAT_3')?.where, 'Farming Toolkit');
  assert.equal(allStoredItems(m.inv).find(i => i.id === 'ABYSMAL_LASSO')?.where, 'Hunting Toolkit');
  assert.ok(collectOwned(m).has('THEORETICAL_HOE_CARROT_2'), 'advisor и гайды (ctx.has)');
  assert.ok(ownedIds(m).has('THEORETICAL_HOE_WHEAT_3'), 'Заработок');
});

test('Fortune инструмента из Toolkit: уровень ×4, Turbo, Dedication по вехам, Harvesting и Cultivating', () => {
  const it = { id: 'THEORETICAL_HOE_WHEAT_3', toolLevel: 50, enchants: { harvesting: 6, cultivating: 10, turbo_wheat: 4, dedication: 4 }, gems: {}, upgrades: [] };
  const est = estimateToolFortunes(it, { WHEAT: 46 });
  // 50 × 4 = 200, Turbo IV = 20, Dedication IV = 2 × 46 = 92 (как у настоящего Eclipse Sickle: 312)
  assert.equal(est.crops.WHEAT, 312);
  assert.equal(est.toolFF, 75 + 10, 'Harvesting VI 75 + Cultivating X 10');
  assert.equal(estimateToolFortunes({ id: 'HYPERION' }), null, 'не фермерский инструмент');
});

test('Культура с инструментом только в Toolkit — не «нет инструмента», Fortune помечен как оценка', async () => {
  const m = await profile();
  const f = cropFortunes(m, ['WHEAT', 'CARROT_ITEM', 'DOUBLE_PLANT'], { general: 1000, milestones: { WHEAT: 46 } });
  assert.equal(f.crops.WHEAT.toolId, 'THEORETICAL_HOE_WHEAT_3');
  assert.equal(f.crops.WHEAT.toolTier, 3);
  assert.equal(f.crops.WHEAT.toolApprox, true);
  assert.equal(f.crops.WHEAT.tool, 312);
  assert.equal(f.crops.CARROT_ITEM.tool, 80, 'Mk. II на 20 уровне: 20 × 4');
  // инструмент в руке с описанием — по описанию, не оценка
  assert.equal(f.crops.DOUBLE_PLANT.tool, 312);
  assert.equal(f.crops.DOUBLE_PLANT.toolApprox, undefined);
});

// Карточка своей вещи: «Улучшить и применить» от того, что уже на экземпляре
const constants = {
  enchants: {
    enchants: { HOE: ['harvesting', 'cultivating', 'replenish', 'delicate', 'dedication', 'turbo_sunflower', 'turbo_moonflower', 'turbo_wheat'] },
    enchant_pools: [['turbo_sunflower', 'turbo_moonflower', 'turbo_wheat']],
    enchants_xp_cost: { harvesting: [1, 2, 3, 4, 5, 6], cultivating: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], replenish: [1], delicate: [1, 2, 3, 4, 5], dedication: [1, 2, 3, 4],
      turbo_sunflower: [1, 2, 3, 4, 5], turbo_moonflower: [1, 2, 3, 4, 5], turbo_wheat: [1, 2, 3, 4, 5] },
  },
  reforgestones: {}, reforges: {}, essencecosts: {}, gemstonecosts: {}, misc: {},
};
const ITEMS = { THEORETICAL_HOE_SUNFLOWER_3: { id: 'THEORETICAL_HOE_SUNFLOWER_3', name: 'Eclipse Sickle Mk. III', rarity: 'EPIC', lore: ['§8Farming Tool', '§5§lEPIC FARMING TOOL'] } };
const PRICES = { ENCHANTMENT_HARVESTING_6: 1e6, ENCHANTMENT_REPLENISH_1: 5e5, ENCHANTMENT_CULTIVATING_1: 4e6, ENCHANTMENT_DELICATE_5: 1e6, ENCHANTMENT_DEDICATION_4: 18e6,
  ENCHANTMENT_TURBO_SUNFLOWER_5: 5e6, ENCHANTMENT_TURBO_MOONFLOWER_5: 5e6 };
const ctx = { constants, getItem: id => ITEMS[id] || null, priceOf: id => PRICES[id] || 0 };
const page = { id: 'THEORETICAL_HOE_SUNFLOWER_3', name: 'Eclipse Sickle Mk. III', kind: 'tool', rarity: 'EPIC', stage: 'late', role: ['farming'], stats: [] };

test('Своя вещь: стоящие чары не советуются, Turbo-Sunflower и Turbo-Moonflower не взаимоисключающие', () => {
  const own = { id: page.id, rarity: 'LEGENDARY', lore: ITEMS[page.id].lore, enchants: { harvesting: 6, replenish: 1, cultivating: 10, delicate: 5, dedication: 4, turbo_sunflower: 4, turbo_moonflower: 5 }, upgrades: [] };
  const clean = wikiUpgrades(page, ctx);
  const mine = wikiUpgrades(page, ctx, { own });
  assert.ok(clean.steps.some(s => s.key === 'ench:harvesting'), 'у чистого предмета Harvesting советуется');
  assert.ok(!mine.steps.some(s => s.key === 'ench:harvesting'), 'у своего с Harvesting VI — нет');
  const row = id => mine.ench.find(e => e.id === id);
  for (const e of ['harvesting', 'replenish', 'cultivating', 'delicate', 'dedication']) assert.equal(row(e)?.done, true, e);
  assert.equal(row('turbo_sunflower').done, undefined, 'Turbo-Sunflower IV ещё не максимум');
  assert.equal(row('turbo_sunflower').have, 'IV');
  assert.ok(!row('turbo_sunflower').conflicts.includes('Turbo-Moonflower'), 'Sunflower и Moonflower ставятся вместе');
  assert.ok(row('turbo_sunflower').conflicts.length > 0, 'с остальными Turbo — по-прежнему нет');
  assert.equal(mine.own, true);
});

// Серп точно по лору игрока (скриншот 22.12.2026): ни одна чара на максимуме не попадает в советы — ни в плане, ни в карточке
const ECLIPSE_LORE = { ultimate_crop_fever: 5, cultivating: 10, dedication: 4, delicate: 5, efficiency: 5, harvesting: 6, replenish: 1, turbo_moonflower: 5, turbo_sunflower: 4 };
test('Eclipse Sickle по лору: стоящие на максимуме чары не советуются', () => {
  const p = planItemUpgrades({ id: 'THEORETICAL_HOE_SUNFLOWER_3', lore: ['§6§lLEGENDARY FARMING TOOL'], enchants: ECLIPSE_LORE }, { ...ctx, petPriceOf: () => 0 });
  const todo = p.todo.filter(s => s.group === 'enchant').map(s => s.key);
  for (const k of ['harvesting', 'cultivating', 'dedication', 'delicate', 'efficiency', 'replenish']) assert.ok(!todo.includes(`ench:${k}`), `план: ${k}`);
  assert.ok(todo.includes('ench:turbo_sunflower'), 'Turbo-Sunflower IV → V советуется');
  const mine = wikiUpgrades(page, ctx, { own: { id: page.id, rarity: 'LEGENDARY', lore: ITEMS[page.id].lore, enchants: ECLIPSE_LORE, upgrades: [] } });
  const open = mine.ench.filter(e => !e.done).map(e => e.id);
  for (const k of ['harvesting', 'cultivating', 'dedication', 'delicate', 'replenish']) assert.ok(!open.includes(k), `карточка: ${k}`);
  assert.ok(!mine.steps.some(s => /^ench:(harvesting|cultivating|dedication|delicate|replenish)$/.test(s.key)), 'карточка: в «Выгодном» нет стоящих чар');
});

test('Turbo выше книги (V → VII): у строки цена Turbo Gourd, а не пусто', () => {
  const pc = { ...ctx, priceOf: id => ({ TURBO_GOURD: 8e7, ENCHANTED_TURBO_GOURD: 9e8 })[id] || PRICES[id] || 0 };
  const own = { id: page.id, rarity: 'LEGENDARY', lore: ITEMS[page.id].lore, enchants: ECLIPSE_LORE, upgrades: [] };
  const row = wikiUpgrades(page, pc, { own }).ench.find(e => e.id === 'turbo_moonflower');
  assert.equal(row.have, 'V');
  assert.equal(row.cost, 8e7 + 9e8);
  const none = wikiUpgrades(page, ctx, { own }).ench.find(e => e.id === 'turbo_moonflower');
  assert.equal(none.cost, null, 'без цены Gourd — «нет цены», а не пусто');
});
