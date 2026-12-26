// Аксессуары в «Пути»: только те, что добавят игроку Accessory Power, по порядку линии, с ценой слота; без рынка — у NPC и на Dark Auction покупкой;
// режим, который не пускает на остров, закрывает и способ, описанный словами.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeCtx } from '../src/advisor/lib/util.js';
import { setCatalog, planView, MILESTONES } from '../src/plan/index.js';
import { feasibility } from '../src/plan/feasible.js';
import { accessoryLines } from '../src/plan/catalog-link.js';
import { isWornAccessory } from '../src/catalog/accessory-bag.js';
import { darkAuctionOf, DARK_AUCTION_IDS } from '../src/catalog/auctions.js';
import { sourcesFor, sourceOpen } from '../src/catalog/modes.js';
import { profileMode } from '../src/lib/profile-mode.js';
import { newbieMember } from './fixtures/newbie.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
setCatalog(cat);
const nameOf = id => cat.items[id]?.name || id;
/** Строка раздела «Аксессуары» (parse/gear.js analyzeAccessories) */
const row = (id, o = {}) => ({ id, name: nameOf(id), rarity: 'RARE', gain: 8, price: 0, fullPrice: o.price || 0, perMp: null, upgradeFrom: null, family: [id], tier: [1, 1], how: 'ah', at: null, req: null, ...o });
const step = r => ({ kind: r.upgradeFrom ? 'tier' : 'buy', id: r.id, target: r.id, name: r.name, cost: r.price || 0, gain: r.gain, at: r.at, ...(r.slot ? { slot: r.slot } : {}) });
const FREE_BAG = { used: 10, known: 10, max: 20, free: 10, next: { slots: 2, cost: 1e6 } };
function view({ rows = [], mode = 'normal', coins = 0, price = {}, slots = FREE_BAG, free = [], legacy = [], own = [], sb = 40, ...rest } = {}, opts = {}) {
  const m = { ...newbieMember(), gameMode: mode, mode: profileMode(mode), purse: coins, personalBank: 0, bank: null, sbLevel: sb, ...rest };
  for (const k of ['combat', 'mining', 'farming', 'fishing', 'foraging']) m.skills[k] = { ...m.skills[k], level: 30 };
  m.inv = { inventory: own.map(id => ({ id, name: nameOf(id), count: 1, lore: [] })), armor: [], equipment: [], wardrobeSets: [], talismans: [] };
  const acc = { list: [], missing: rows, steps: rows.map(step), slots, free };
  const v = planView(makeCtx(m, acc, null, { price: id => price[id] || 0, itemName: nameOf }), { focus: 'accessories', max: 200, allSkipped: true, legacy });
  const at = id => v.now.findIndex(s => s.id === `item:${id}`);
  return { now: v.now, at, get: id => v.now[at(id)] || null, no: id => v.skipped.find(s => s.id === `item:${id}`) || null };
}

test('сломанный Piggy Bank — не отдельный аксессуар: чинить надо свой', () => {
  assert.ok(isWornAccessory('CRACKED_PIGGY_BANK') && isWornAccessory('BROKEN_PIGGY_BANK') && !isWornAccessory('PIGGY_BANK'));
  const all = accessoryLines().flat().flatMap(x => x.line || x.ids || x);
  assert.ok(!all.includes('CRACKED_PIGGY_BANK') && !all.includes('BROKEN_PIGGY_BANK'));
  assert.ok(!MILESTONES['item:CRACKED_PIGGY_BANK'] && !MILESTONES['item:BROKEN_PIGGY_BANK']);
});

test('в шагах — только то, что добавит очки, и следующая полезная ступень линии', () => {
  // WEDDING_RING_1 (Rubbish) той же редкости, что WEDDING_RING_0 (Mediocre): очков не добавит — после Mediocre сразу Modest (WEDDING_RING_2)
  const rows = [row('WEDDING_RING_2', { price: 1e5, upgradeFrom: 'Mediocre Ring of Love', gain: 3 }), row('WEDDING_RING_4', { price: 2e5, gain: 6 })];
  const v = view({ rows, coins: 5e6, price: { WEDDING_RING_1: 5e4, WEDDING_RING_2: 1e5, WEDDING_RING_4: 2e5, SPEED_TALISMAN: 1e4 }, own: ['WEDDING_RING_0'] });
  assert.deepEqual(v.now.filter(s => /^item:/.test(s.id)).map(s => s.id), ['item:WEDDING_RING_2'], 'дальше по линии — после неё, а чего нет в разделе «Аксессуары», того нет и здесь');
});

test('бесплатный Beastslayer’s Codex — один раз: в шаге «бесплатные», а не ещё и отдельно', () => {
  const rows = [row('BEASTSLAYERS_CODEX')], free = [{ id: 'BEASTSLAYERS_CODEX', name: 'Beastslayer\'s Codex', ids: ['BEASTSLAYERS_CODEX'], gain: 8, slots: 1, text: 'забери' }];
  assert.ok(!view({ rows, free, bestiaryMilestone: 60, legacy: [{ id: 'mp-free', cat: 'accessories', title: 'x', items: ['BEASTSLAYERS_CODEX'] }] }).get('BEASTSLAYERS_CODEX'));
});

test('место в сумке: полная сумка — цена слота рядом с ценой аксессуара; на слот не хватает — так и сказано', () => {
  const price = { BAT_TALISMAN: 2e6 }, full = { used: 20, known: 20, max: 20, free: 0, next: { slots: 2, cost: 9e6 } };
  const rows = [row('BAT_TALISMAN', { price: 2e6, perMp: 250000, slot: 4.5e6 })];
  const rich = view({ rows, coins: 50e6, price, slots: full }).get('BAT_TALISMAN');
  assert.equal(rich.why[0].why, '+8 Accessory Power, ~812,5 тыс. монет за 1 AP вместе со слотом в сумке (~4,5 млн)');
  const poor = view({ rows, coins: 3e6, price, slots: full });
  assert.equal(poor.get('BAT_TALISMAN'), null); assert.match(poor.no('BAT_TALISMAN').reason, /в Accessory Bag не хватит места: ещё 2 слота у Jacobus стоят 9/);
  const free = view({ rows: [row('BAT_TALISMAN', { price: 2e6, perMp: 250000 })], coins: 3e6, price }).get('BAT_TALISMAN');
  assert.equal(free.why[0].why, '+8 Accessory Power, ~250 тыс. монет за 1 AP');
  // старшая версия своего аксессуара места не занимает
  const up = view({ rows: [row('BAT_RING', { price: 2e6, upgradeFrom: 'Bat Talisman', gain: 3 })], own: ['BAT_TALISMAN'], coins: 3e6, price: { BAT_RING: 2e6 }, slots: full }).get('BAT_RING');
  assert.equal(up?.why[0].why, '+3 Accessory Power');
});

test('порядок — по цене за 1 AP: дешёвые не уезжают в конец списка', () => {
  const rows = [row('BAT_TALISMAN', { price: 2e6 }), row('SPEED_TALISMAN', { price: 1e4, gain: 3 }), row('HASTE_RING', { price: 9e6 })];
  const v = view({ rows: [...rows].sort((a, b) => a.price / a.gain - b.price / b.gain), coins: 50e6, price: Object.fromEntries(rows.map(r => [r.id, r.price])) });
  assert.ok(v.at('SPEED_TALISMAN') >= 0 && v.at('SPEED_TALISMAN') < v.at('BAT_TALISMAN') && v.at('BAT_TALISMAN') < v.at('HASTE_RING'), v.now.map(s => s.id).join());
});

test('Ironman: у NPC и на Dark Auction — покупка с ценой; не по карману — не «добыть самому»', () => {
  const reg = row('JACOBUS_REGISTER', { price: 3.35e6, at: 'npc', how: 'npc', npc: 'Jacobus', buys: 5, gain: 16 }), wither = row('WITHER_ARTIFACT', { gain: 12, how: 'da' });
  const v = view({ rows: [reg, wither], mode: 'ironman', coins: 80e6, price: { WITHER_ARTIFACT: 66e6 } });
  const r = v.get('JACOBUS_REGISTER'), w = v.get('WITHER_ARTIFACT');
  assert.deepEqual([r.how, r.cost, r.time], ['buy', 3.35e6, 'минуты']);
  assert.deepEqual([w.how, w.cost, w.time], ['buy', 66e6, 'часы'], 'лот выходит в трети аукционов');
  const poor = view({ rows: [reg, wither], mode: 'ironman', coins: 1e5, price: { WITHER_ARTIFACT: 66e6 } });
  assert.equal(poor.get('JACOBUS_REGISTER'), null); assert.match(poor.no('JACOBUS_REGISTER').reason, /^у NPC это стоит ~3,35 млн монет/);
  assert.equal(poor.get('WITHER_ARTIFACT'), null); assert.ok(poor.no('WITHER_ARTIFACT'));
  const f = coins => feasibility(makeCtx({ ...newbieMember(), gameMode: 'ironman' }, null, null, { price: () => 0 }), 'item:WITHER_ARTIFACT', { market: false, style: 'farm', price: () => 66e6, liquid: coins, me: 4 });
  assert.equal(f(20e6).reason, 'разыгрывают ставками на Dark Auction, стоит ~66 млн монет: сейчас столько нет');
});

test('условие словами проверяется по профилю: SkyBlock Level, Bestiary Milestone', () => {
  const rows = [row('BOOK_OF_PROGRESSION'), row('BEASTSLAYERS_CODEX')];
  const low = view({ rows, sb: 12, bestiaryMilestone: 4 });
  assert.equal(low.no('BOOK_OF_PROGRESSION').reason, 'нужен SkyBlock Level 25');
  const codex = bm => feasibility(makeCtx({ ...newbieMember(), bestiaryMilestone: bm }, null, null, { price: () => 0 }), 'item:BEASTSLAYERS_CODEX', { market: true, style: 'auto', price: () => 0, liquid: 0, me: 4 });
  assert.equal(codex(4).reason, 'нужен Bestiary Milestone 50'); assert.equal(codex(50).ok, true);
  const high = view({ rows, sb: 30, bestiaryMilestone: 55 });
  assert.ok(high.get('BOOK_OF_PROGRESSION')); assert.notEqual(high.no('BEASTSLAYERS_CODEX')?.kind, 'req');
});

test('купить по карману можно и то, что фармят на поздних этапах; сам фарм — рано', () => {
  const ctx = makeCtx({ ...newbieMember(), purse: 5e6 }, null, null, { price: () => 1e6 }), id = Object.keys(cat.items).find(k => cat.items[k].category === 'ACCESSORY' && cat.items[k].labels?.stage?.from === 'late' && !cat.items[k].labels.path?.none && !(cat.items[k].requires || []).length);
  const o = { market: true, style: 'auto', price: x => (x === id ? 1e6 : 0), liquid: 5e6, me: 0 };
  assert.deepEqual(feasibility(ctx, `item:${id}`, o), { ok: true, buy: 1e6 }, id);
  assert.equal(feasibility(ctx, `item:${id}`, { ...o, style: 'farm' }).kind, 'stage', id);
  // Ironman: то же с лотом Dark Auction, на который хватает
  const iron = makeCtx({ ...newbieMember(), gameMode: 'ironman' }, null, null, { price: () => 0 }), io = { market: false, style: 'farm', price: x => (x === 'WITHER_ARTIFACT' ? 66e6 : 0), me: 0 };
  assert.equal(feasibility(iron, 'item:WITHER_ARTIFACT', { ...io, liquid: 80e6 }).ok, true);
  assert.equal(feasibility(iron, 'item:WITHER_ARTIFACT', { ...io, liquid: 20e6 }).kind, 'stage');
});

test('Stranded: словесный способ на закрытом острове — не способ; Garden открыт, решает первое названное место', () => {
  const ways = (id, mode) => sourcesFor(id, cat, mode).sources.length;
  for (const id of ['TREASURE_TALISMAN', 'IQ_POINT', 'SAFETY_BADGE', 'KING_TALISMAN']) {
    assert.equal(ways(id, 'island'), 0, `${id}: Stranded только на Private Island и в Garden`);
    assert.ok(ways(id, 'ironman') > 0 && ways(id, 'bingo') > 0 && ways(id, 'normal') > 0, `${id}: в других режимах открыт`);
  }
  const text = (t, refs = []) => ({ kind: 'obtainment', output: 'X', text: t, refs });
  assert.equal(sourceOpen(text('Garden: награда посетителя Odger, разговор на Crimson Isle'), cat, 'island'), true);
  assert.equal(sourceOpen(text('Found in Rift.'), cat, 'island'), false);
  const hub = { nodes: { 'npc:JAKE_NPC': { kind: 'npc', island: 'hub' } } }, jake = text('Give him a gift', [{ kind: 'npc', id: 'jake' }]);
  assert.equal(sourceOpen(jake, hub, 'island'), false, 'Jake стоит в Hub, на Stranded не приходит'); assert.equal(sourceOpen(jake, hub, 'normal'), true);
  assert.equal(sourceOpen(text('Found in Rift.'), cat, 'normal'), true);
});

test('у каждого лота Dark Auction есть доля аукционов', () => {
  for (const id of DARK_AUCTION_IDS) { const d = darkAuctionOf(id); assert.ok(d.minBid > 0 && d.chance > 0 && d.chance <= 1, id); }
});

test('условие NPC, которого в профиле не видно (покупка на Dark Auction), — покупка с ценой и условием, а не «добыть самому»', () => {
  const rows = [row('SHADY_RING', { price: 5e5, gain: 5, perMp: 1e5, at: 'npc', npc: 'Lucius', how: 'npc', cond: '1 покупка на Dark Auction' })];
  for (const mode of ['normal', 'ironman']) {
    const s = view({ rows, mode, coins: 2e6 }).get('SHADY_RING');
    assert.deepEqual([s?.how, s?.cost, s?.time], ['buy', 5e5, 'часы'], mode);
    assert.equal(s.acquire[0].title.ru, 'Купить у NPC Lucius (нужно: 1 покупка на Dark Auction)');
  }
});
