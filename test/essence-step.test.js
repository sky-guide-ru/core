// Перки за Essence: что даёт каждый уровень (справочник), кому перк нужен (гайд) и шаг «Пути» — цена уровня, магазин и откуда взять Essence
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeCtx } from '../src/advisor/lib/util.js';
import { essenceBill } from '../src/advisor/lib/rules/gear.js';
import { setCatalog, planView } from '../src/plan/index.js';
import { essencePerks } from '../src/stash/index.js';
import { usefulPerks } from '../src/guides/essence.js';
import { sellerShut } from '../src/plan/feasible.js';
import { buildObtainGuide } from '../src/analysis/obtain.js';
import { profileMode } from '../src/lib/profile-mode.js';
import { newbieMember } from './fixtures/newbie.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
setCatalog(cat);
const DEC = Date.parse('2026-12-20T12:00:00Z'), NOV = Date.parse('2026-11-10T12:00:00Z');
const PRICE = { ESSENCE_GOLD: 700, ESSENCE_UNDEAD: 577, ESSENCE_ICE: 1190, ESSENCE_WITHER: 2000 };

/** Шахтёр-маг: HotM 5, Catacombs cata */
function miner({ cata = 24, coins = 5e7, essence = {}, perks = {}, cls = 'mage', mode = 'normal' } = {}) {
  const m = { ...newbieMember(), gameMode: mode, mode: profileMode(mode), purse: coins, personalBank: 0, bank: null, sbLevel: 60, essence, perks };
  for (const k of ['combat', 'mining', 'farming', 'fishing', 'foraging']) m.skills[k] = { ...m.skills[k], level: 30 };
  m.mining = { ...m.mining, hotm: { ...m.mining?.hotm, level: 5 } };
  m.skillAverage = 30;
  m.dungeons = { ...m.dungeons, selectedClass: cls, catacombs: { ...m.dungeons?.catacombs, level: cata } };
  return m;
}
const ctxOf = (m, { price = PRICE, lots, now = DEC } = {}) => Object.assign(makeCtx(m, null, null, { price: x => price[x] || 0, lots, itemName: x => cat.items[x]?.name || x }), { now });
/** Шаг «перк за Essence» этого вида из «Пути» или причина, почему его нет */
function perk(type, o = {}) {
  const v = planView(ctxOf(miner(o), o), { focus: 'other', max: 200, style: o.style, allSkipped: true }), id = `item:ESSENCE_${type}`;
  const s = v.now.find(x => x.id === id), no = v.skipped.find(x => x.id === id);
  return s ? { title: s.title.ru, cost: s.cost, how: s.how, time: s.time, why: s.why, steps: s.howSteps || [] } : { skipped: no?.reason || null };
}

test('перк: число за уровень и предел — из справочника, с правильным знаком и процентами', () => {
  const at = (type, key) => essencePerks(cat, type, {}).find(p => p.key === key);
  assert.match(at('GOLD', 'eager_miner').ru, /^Mining Speed на шахтёрских островах: \+10 за уровень, до \+100$/);
  assert.match(at('UNDEAD', 'catacombs_boss_luck').ru, /: \+1% \/ \+3% \/ \+5% \/ \+10% по уровням$/);
  assert.match(at('SPIDER', 'vermin_control').ru, /: −3% за уровень, до −15%$/);
  const all = ['WITHER', 'UNDEAD', 'DRAGON', 'SPIDER', 'ICE', 'CRIMSON', 'GOLD', 'DIAMOND', 'FOREST', 'FOSSIL', 'SAFARI'].flatMap(t => essencePerks(cat, t, {}));
  assert.ok(all.length > 60);
  for (const p of all) assert.ok(p.ru && p.max > 0 && p.next > 0 && !/undefined|NaN/.test(p.ru), `${p.key}: ${p.ru}`);
});

test('нужные перки — по классу и занятиям игрока, а чужие и докачанные не советуются', () => {
  const names = (type, o) => usefulPerks(miner(o), type, cat).map(p => p.key);
  assert.equal(names('GOLD')[0], 'eager_miner');
  assert.equal(names('GOLD', { perks: { eager_miner: 10 } }).includes('eager_miner'), false);
  assert.equal(names('WITHER')[0], 'permanent_intelligence');
  assert.equal(names('WITHER', { cls: 'berserk' })[0], 'permanent_strength');
  assert.deepEqual(names('CRIMSON'), [], 'в Kuudra игрок не ходит');
});

test('шаг называет перк, цену его уровня, магазин и сколько до последнего; магазин без нужных перков не предлагается', () => {
  const s = perk('GOLD');
  assert.equal(s.title, 'Перк Eager Miner (Gold Essence)');
  assert.deepEqual([s.cost, s.how, s.time], [70_000, 'buy', 'минуты']);
  assert.match(s.why[0].why, /^Mining Speed/);
  assert.match(s.steps[0], /^Купи на Bazaar 100 Gold Essence \(~70\sтыс\.\)$/);
  assert.ok(s.steps.some(x => /Marigold/.test(x)));
  assert.ok(s.steps.some(x => /Это первый уровень из 10\. До последнего — ещё 5\s400 Gold Essence/.test(x)));
  assert.deepEqual(perk('CRIMSON'), { skipped: null });
});

test('своей Essence хватает — только купить перк; без Catacombs 20 — добыть и где', () => {
  const own = perk('GOLD', { essence: { GOLD: 150 } });
  assert.deepEqual([own.cost || 0, own.how, own.time], [0, 'do', 'минуты']);
  assert.match(own.steps[0], /^Своей Gold Essence хватает: нужно 100, есть 150$/);
  const low = perk('GOLD', { cata: 6 });
  assert.deepEqual([low.cost || 0, low.how, low.time], [0, 'farm', 'часы']);
  assert.ok(low.steps.some(x => x === 'Gold Essence на Bazaar продают с Catacombs 20 (у тебя 6)'), JSON.stringify(low.steps));
  assert.ok(low.steps.some(x => /^Где взять Gold Essence: /.test(x)));
  assert.ok(!low.steps.some(x => /Salvage Items/.test(x)));
});

test('на разбор ради Essence — только вещи, которых хватает на аукционе и которые не дороже самой Essence', () => {
  const m = miner({ cata: 6 }), legs = { ...PRICE, ZOMBIE_SOLDIER_LEGGINGS: 37, ZOMBIE_SOLDIER_HELMET: 5000 };
  const bill = (lots, price = legs) => essenceBill(ctxOf(m, { price, lots }), 'UNDEAD', 1000);
  // 1 000 Undead Essence — 67 вещей по 15 шт.: на аукционе лотов 11
  assert.deepEqual([bill(() => 11).cost, bill(() => 11).salvage], [0, null]);
  assert.deepEqual([bill(() => 100).cost, bill(() => 100).salvage.id], [67 * 37, 'ZOMBIE_SOLDIER_LEGGINGS']);
  // Treasure Talisman ×7 за 3,85 млн вместо 70 тыс. за ту же Essence
  assert.equal(essenceBill(ctxOf(m, { price: { ...PRICE, TREASURE_TALISMAN: 550_000 }, lots: () => 37 }), 'GOLD', 100).salvage, null);
  // с Catacombs 20 Essence берут на Bazaar
  assert.deepEqual([essenceBill(ctxOf(miner(), { price: legs }), 'UNDEAD', 1000).cost, essenceBill(ctxOf(miner(), { price: legs }), 'UNDEAD', 1000).buy], [577_000, true]);
});

test("магазин в Jerry's Workshop открыт весь реальный декабрь и весь Late Winter, в остальное время шага нет", () => {
  assert.equal(perk('ICE').title, 'Перк Cooled Forges (Ice Essence)');
  assert.match(perk('ICE', { now: NOV }).skipped, /Frozen Alex — только пока открыт Jerry's Workshop/);
  const shut = now => sellerShut(ctxOf(miner(), { now }), 'FROZEN_ALEX_NPC');
  assert.equal(shut(DEC), null);
  assert.equal(shut(NOV).kind, 'event');
});

test('на Stranded Einary приходит только в Season of Jerry, хотя в Jerry\'s Workshop стоит весь декабрь', () => {
  const at = iso => sellerShut(ctxOf(miner({ mode: 'island' }), { now: Date.parse(iso) }), 'EINARY_NPC');
  assert.equal(at('2026-12-30T15:30:00Z'), null);
  assert.match(at('2026-12-20T12:00:00Z').reason, /Season of Jerry/);
});

test('деревья рубят, трупы открывают, подарки дарят — а не «убивают»', () => {
  const items = new Map(Object.values(cat.items).map(i => [i.id, { id: i.id, name: i.name }]));
  const lines = id => buildObtainGuide(id, { items, member: miner(), buy: () => null, constants: {} })?.methods.filter(x => x.kind === 'drop').flatMap(x => [x.title, ...x.steps.map(s => s.text)]) || [];
  const tree = lines('ESSENCE_FOREST').join(' ');
  assert.ok(!/Убивай (Fig|Mangrove|Helix) Tree Gift/.test(tree), tree);
});
