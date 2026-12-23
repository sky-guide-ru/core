// Условия получения аксессуаров: Stranded-обмен, условие покупки у NPC, непередаваемые вещи Rift, лоты на аукционе
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalog } from '../src/catalog/index.js';
import { sourcesFor } from '../src/catalog/modes.js';
import { neu } from '../src/neu.js';
import { prices } from '../src/prices.js';
import { setItemsResource, itemProps, _meta } from '../src/lib/item-props.js';
import { analyzeAccessories } from '../src/parse/gear.js';
import { accessoryRules } from '../src/advisor/lib/rules/economy.js';

const hyp = [
  { id: 'CAT_TALISMAN', name: 'Cat Talisman', category: 'ACCESSORY', soulbound: 'SOLO' },
  { id: 'TORRHUS_TALISMAN', name: 'Torrhus Talisman', category: 'ACCESSORY' },
  { id: 'SEA_CREATURE_RING', name: 'Sea Creature Ring', category: 'ACCESSORY' },
  { id: 'SEA_CREATURE_TALISMAN', name: 'Sea Creature Talisman', category: 'ACCESSORY' },
  { id: 'ENCHANTED_SPONGE', name: 'Enchanted Sponge' }, { id: 'SPONGE', name: 'Sponge' },
  { id: 'WARDING_TRINKET', name: 'Warding Trinket', category: 'ACCESSORY', origin: 'RIFT' },
  { id: 'BLUETOOTH_RING', name: 'Bluetooth Ring', category: 'ACCESSORY', origin: 'RIFT', rift_transferrable: true },
  { id: 'APPLICANT_STATEMENT', name: "Applicant's Statement", category: 'ACCESSORY', soulbound: 'SOLO', requirements: [{ type: 'TROPHY_FISHING', trophy_type: 'FROG', reward: 'BRONZE' }] },
];
const neuItems = new Map(Object.entries({
  CAT_TALISMAN: { id: 'CAT_TALISMAN', name: 'Cat Talisman', recipes: [{ type: 'trade', cost: 'EMERALD:100', result: 'CAT_TALISMAN:1' }] },
  MIRIA_NPC: { id: 'MIRIA_NPC', name: 'Miria (NPC)', recipes: [{ type: 'npc_shop', cost: ['MIRIA_COUPON:30'], result: 'TORRHUS_TALISMAN:1' }] },
  SEA_CREATURE_RING: { id: 'SEA_CREATURE_RING', name: 'Sea Creature Ring', recipes: [{ type: 'crafting', A1: 'SPONGE:1', B2: 'SEA_CREATURE_TALISMAN:1' }] },
}));
const cat = buildCatalog({ hypixel: { items: hyp }, neu: { items: neuItems, constants: {} }, now: Date.UTC(2026, 11, 23) });
const src = (id, kind) => cat.items[id].sources.map(s => cat.sources[s]).filter(s => s.kind === kind);

test('обмен на изумруды — только в Stranded', () => {
  assert.equal(src('CAT_TALISMAN', 'trade').length, 1);
  assert.equal(sourcesFor('CAT_TALISMAN', cat, 'normal').sources.some(s => s.kind === 'trade'), false);
  assert.equal(sourcesFor('CAT_TALISMAN', cat, 'island').sources.some(s => s.kind === 'trade'), true);
});

test('условие покупки у NPC и новый рецепт', () => {
  assert.equal(src('TORRHUS_TALISMAN', 'npc_shop')[0].req, 'Miria Milestone I');
  assert.deepEqual(src('SEA_CREATURE_RING', 'craft')[0].inputs, [{ id: 'ENCHANTED_SPONGE', count: 16 }, { id: 'SEA_CREATURE_TALISMAN', count: 1 }]);
});

test('Rift без Rift-Transferable не продаётся; Frog Collector — своё звание', () => {
  assert.equal(cat.items.WARDING_TRINKET.flags.noAuction, true);
  assert.equal(cat.items.BLUETOOTH_RING.flags.noAuction, undefined);
  assert.equal(cat.items.APPLICANT_STATEMENT.requires[0].text, 'Novice Frog Collector');
});

test('howOf: soulbound — не «аукцион»; без лотов — noLots', () => {
  const old = { items: neu.items, constants: neu.constants, bin: prices.bin, bazaar: prices.bazaar, sold: prices.sold };
  const oldMeta = [..._meta];
  neu.items = new Map(['SB_RELIC', 'AH_RELIC', 'CHEAP_RELIC'].map(id => [id, { id, name: id, rarity: 'RARE', type: 'ACCESSORY' }]));
  neu.constants = { misc: { talisman_upgrades: {} } };
  prices.bin = new Map([['AH_RELIC', { price: 1e6 }]]); prices.bazaar = new Map();
  const now = Date.now();
  prices.sold = { hourly: {}, samples: { CHEAP_RELIC: [[now - 3600e3, 40000], [now - 7200e3, 40000], [now - 9200e3, 40000]] } };
  setItemsResource([{ id: 'SB_RELIC', soulbound: 'SOLO' }, { id: 'AH_RELIC' }, { id: 'CHEAP_RELIC' }]);
  try {
    assert.equal(itemProps('SB_RELIC').auctionable, false);
    const by = Object.fromEntries(analyzeAccessories({ inv: { talismans: [] } }).missing.map(r => [r.id, r]));
    assert.equal(by.SB_RELIC.how, 'other');
    assert.equal(by.AH_RELIC.how, 'ah');
    assert.equal(by.AH_RELIC.noLots, undefined);
    assert.equal(by.CHEAP_RELIC.price, 40000);
    assert.equal(by.CHEAP_RELIC.noLots, true);
  } finally { Object.assign(neu, { items: old.items, constants: old.constants }); Object.assign(prices, { bin: old.bin, bazaar: old.bazaar, sold: old.sold }); _meta.clear(); for (const [k, v] of oldMeta) _meta.set(k, v); }
});

test('mp-cheap: без лотов — отдельной строкой и не в сумме', () => {
  const steps = [];
  const row = (id, price, x = {}) => ({ id, name: id, rarity: 'RARE', gain: 8, price, perMp: price / 8, ...x });
  const ctx = { m: { magicalPower: 1060, inv: { talismans: [] } }, market: true, hasPrices: true, liquid: 9e6, price: () => 0, acc: { cheapestNext: [row('GONE', 40000, { noLots: true }), row('HERE', 300000)], missing: [] } };
  accessoryRules(ctx, s => steps.push(s));
  const s = steps.find(x => x.id === 'mp-cheap');
  assert.deepEqual(s.items, ['HERE']);
  assert.equal(s.cost, 300000);
  assert.ok(s.how.some(h => /Сейчас нет лотов.*GONE/.test(String(h))));
});
