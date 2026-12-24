import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGuide } from '../src/guides/index.js';
import { levelUnlocks, tierDrops, spawnedMobs, stagesView, dropUses, dropUsesBy } from '../src/guides/catalog-kit.js';
import { ownercatMember, PRICES } from './fixtures/ownercat.js';
import { moneyView } from '../src/guides/slayer-view.js';
import { ownsItem } from '../src/advisor/lib/util.js';

// Маленький справочник: два тира босса, дроп с требованием уровня, рецепт за уровень, вещь Dungeons из дропа
const st = from => ({ stage: { from }, branch: ['slayer'] });
const CAT = {
  items: {
    REVENANT_FLESH: { id: 'REVENANT_FLESH', name: 'Revenant Flesh', kind: 'material', rarity: 'UNCOMMON', sources: ['d1'] },
    SCYTHE_BLADE: { id: 'SCYTHE_BLADE', name: 'Scythe Blade', kind: 'material', rarity: 'LEGENDARY', sources: ['d2'] },
    REVENANT_SWORD: { id: 'REVENANT_SWORD', name: 'Revenant Falchion', kind: 'weapon', rarity: 'RARE', sources: ['c1'], labels: st('mid') },
    REAPER_SCYTHE: { id: 'REAPER_SCYTHE', name: 'Reaper Scythe', kind: 'weapon', rarity: 'LEGENDARY', sources: ['c2'], labels: { stage: { from: 'late' }, branch: ['combat', 'dungeons', 'slayer'] } },
    REVENANT_CHESTPLATE: { id: 'REVENANT_CHESTPLATE', name: 'Revenant Chestplate', kind: 'armor', set: 'REVENANT', rarity: 'EPIC', sources: ['c3'], labels: st('mid') },
    REVENANT_BOOTS: { id: 'REVENANT_BOOTS', name: 'Revenant Boots', kind: 'armor', set: 'REVENANT', rarity: 'EPIC', sources: ['c4'], labels: st('mid') },
  },
  sources: {
    d1: { kind: 'drop', output: 'REVENANT_FLESH', by: 'REV_1', chance: 1, extra: ['Drop Count: x1-2'] },
    d1b: { kind: 'drop', output: 'REVENANT_FLESH', by: 'REV_2', chance: 1, extra: ['Drop Count: x4-8'] },
    d2: { kind: 'drop', output: 'SCYTHE_BLADE', by: 'REV_2', chance: 0.002, req: 'Zombie Slayer 7' },
    c1: { kind: 'craft', output: 'REVENANT_SWORD', inputs: [{ id: 'REVENANT_FLESH', count: 64 }], req: 'Requires: Zombie Slayer 3' },
    c2: { kind: 'craft', output: 'REAPER_SCYTHE', inputs: [{ id: 'SCYTHE_BLADE', count: 1 }], req: 'Requires: Zombie Slayer VII' },
    c3: { kind: 'craft', output: 'REVENANT_CHESTPLATE', inputs: [{ id: 'REVENANT_FLESH', count: 64 }], req: 'Requires: Zombie Slayer 5' },
    c4: { kind: 'craft', output: 'REVENANT_BOOTS', inputs: [{ id: 'REVENANT_FLESH', count: 64 }] },
  },
  nodes: {},
  edges: [
    { from: 'slayer_boss:zombie:1', to: 'mob:REV_1', type: 'spawns' },
    { from: 'slayer_boss:zombie:2', to: 'mob:REV_2', type: 'spawns' },
    { from: 'slayer:zombie:4', to: 'item:REVENANT_CHESTPLATE', type: 'requires' },
  ],
};

test('catalog-kit: тиры босса, дроп с требованием, рецепты за уровни, куда идёт дроп', () => {
  const mobs = spawnedMobs(CAT, 'slayer_boss:zombie:');
  assert.deepEqual(mobs.map(m => m.tier), [1, 2]);
  const drops = tierDrops(CAT, mobs);
  const blade = drops.find(d => d.id === 'SCYTHE_BLADE');
  assert.equal(blade.from, 2);
  assert.equal(blade.req, 'Zombie Slayer 7');
  assert.equal(drops.find(d => d.id === 'REVENANT_FLESH').from, 1);
  const un = levelUnlocks(CAT, { node: 'slayer:zombie', label: 'Zombie', fallback: { 1: ['WAND_OF_HEALING'] } });
  assert.deepEqual(un[3].recipes, ['REVENANT_SWORD']);
  assert.deepEqual(un[7].recipes, ['REAPER_SCYTHE']);   // римские цифры
  assert.deepEqual(un[5].recipes, ['REVENANT_CHESTPLATE']);
  assert.deepEqual(un[4].wear, ['REVENANT_CHESTPLATE']); // носить — с 4, крафт — с 5
  assert.deepEqual(un[1].recipes, ['WAND_OF_HEALING']);  // ручные данные, когда справочник не знает
  assert.ok(dropUses(CAT, ['SCYTHE_BLADE']).some(u => u.id === 'REAPER_SCYTHE'));
});

test('catalog-kit: путь по этапам — броня одним комплектом, своё отмечено', () => {
  const ctx = { catalog: CAT, has: id => id === 'REVENANT_BOOTS' };
  const v = stagesView(ctx, ['REVENANT_SWORD', 'REVENANT_CHESTPLATE', 'REVENANT_BOOTS', 'REAPER_SCYTHE'], { here: 'mid' });
  const mid = v.stages.find(s => s.key === 'mid');
  assert.equal(mid.count, 2);
  assert.equal(mid.items.find(i => i.kind === 'armor').own, true);
  assert.equal(v.here, 'mid');
});

test('catalog-kit: путь по этапам — Fragged-версия (STARRED_X) не повторяет вещь и не делает из шлема «комплект»', () => {
  const helm = (id, from) => ({ id, name: 'Warden Helmet', kind: 'armor', rarity: 'LEGENDARY', sources: [], labels: st(from) });
  const boots = (id, set) => ({ ...CAT.items.REVENANT_BOOTS, id, set });
  const C = { ...CAT, items: { ...CAT.items,
    WARDEN_HELMET: helm('WARDEN_HELMET', 'endgame'), STARRED_WARDEN_HELMET: helm('STARRED_WARDEN_HELMET', 'late'),
    STARRED_REVENANT_CHESTPLATE: { ...CAT.items.REVENANT_CHESTPLATE, id: 'STARRED_REVENANT_CHESTPLATE', set: 'STARRED_REVENANT' },
    STARRED_REVENANT_BOOTS: boots('STARRED_REVENANT_BOOTS', 'STARRED_REVENANT'),
  } };
  // своё: у игрока только Fragged-шлем, а он считается той же вещью (guides/index.js, has → ownsItem)
  const owned = new Set(['STARRED_WARDEN_HELMET']);
  const ctx = { catalog: C, has: id => ownsItem(owned, id) };
  const ids = ['REVENANT_CHESTPLATE', 'REVENANT_BOOTS', 'STARRED_REVENANT_CHESTPLATE', 'STARRED_REVENANT_BOOTS', 'WARDEN_HELMET', 'STARRED_WARDEN_HELMET'];
  const v = stagesView(ctx, ids);
  const all = v.stages.flatMap(s => s.items.map(i => ({ ...i, stage: s.key })));
  assert.equal(all.filter(i => i.name === 'Revenant (комплект)').length, 1, 'комплект Fragged-брони второй раз не показан');
  const w = all.filter(i => i.id === 'WARDEN_HELMET');
  assert.equal(w.length, 1);
  assert.equal(w[0].name, 'Warden Helmet', 'шлем и его Fragged-версия — не «комплект»');
  assert.equal(w[0].more, undefined);
  assert.equal(w[0].stage, 'endgame', 'этап — самой вещи, а не её Fragged-версии');
  assert.equal(w[0].own, true);
  assert.equal(v.total, 2);
  // без X в списке Fragged-версия остаётся
  const only = stagesView({ catalog: C }, ['STARRED_WARDEN_HELMET']);
  assert.deepEqual(only.stages.flatMap(s => s.items.map(i => i.id)), ['STARRED_WARDEN_HELMET']);
  // X в списке, но сам в путь не попадает (нет этапа или другой вид) — Fragged-версия остаётся
  const C2 = { ...C, items: { ...C.items, WARDEN_HELMET: { ...C.items.WARDEN_HELMET, labels: { stage: null } } } };
  assert.deepEqual(stagesView({ catalog: C2 }, ['WARDEN_HELMET', 'STARRED_WARDEN_HELMET']).stages.flatMap(s => s.items.map(i => i.id)), ['STARRED_WARDEN_HELMET']);
  const C3 = { ...C, items: { ...C.items, STARRED_WARDEN_HELMET: { ...C.items.STARRED_WARDEN_HELMET, kind: 'weapon' }, WARDEN_HELMET: { ...C.items.WARDEN_HELMET, kind: 'tool' } } };
  assert.deepEqual(stagesView({ catalog: C3 }, ['WARDEN_HELMET', 'STARRED_WARDEN_HELMET']).stages.flatMap(s => s.items.map(i => i.id)), ['STARRED_WARDEN_HELMET']);
});

test('гайд Revenant: со справочником — карточки, без него — старые секции', () => {
  const m = ownercatMember();
  const deps = { priceOf: id => PRICES[id] || 0 };
  const types = g => g.sections.map(s => s.view?.type).filter(Boolean);
  const old = buildGuide('slayer-zombie', m, {}, deps);
  assert.ok(!types(old).includes('drops'));
  assert.ok(types(old).includes('stats') && types(old).includes('tiles'));
  const g = buildGuide('slayer-zombie', m, {}, { ...deps, catalog: CAT });
  assert.ok(types(g).includes('drops') && types(g).includes('stages'));
  const drops = g.sections.find(s => s.view?.type === 'drops').view;
  assert.equal(drops.items.find(i => i.id === 'SCYTHE_BLADE').need, 'Zombie Slayer 7');
  // у секций с карточками остаются строки для SEO
  for (const s of g.sections) if (s.view && s.kind === 'table') assert.ok(Array.isArray(s.rows));
});

test('гайд Revenant: «Куда идёт дроп» по материалам и «Деньги» расчётом с босса', () => {
  const uses = dropUsesBy(CAT, ['SCYTHE_BLADE', 'REVENANT_FLESH']);
  assert.deepEqual(uses.find(u => u.id === 'SCYTHE_BLADE').uses, [{ id: 'REAPER_SCYTHE', count: 1, through: null }]);
  assert.equal(uses.find(u => u.id === 'REVENANT_FLESH').uses.find(u => u.id === 'REVENANT_SWORD').count, 64);
  const ctx = { catalog: CAT, price: id => ({ REVENANT_FLESH: 100, SCYTHE_BLADE: 1e7 })[id] || 0 };
  const rows = tierDrops(CAT, spawnedMobs(CAT, 'slayer_boss:zombie:'));
  const v = moneyView(ctx, { rows, tier: 2, questCost: 1000 });
  // Flesh: 6 шт. × 100 = 600; Blade: 0,002 × 10 млн = 20 000
  assert.equal(v.items[0].key, 'SCYTHE_BLADE');
  assert.match(v.head[0].value, /20,6/);
  assert.equal(moneyView({ ...ctx, m: { gameMode: 'ironman' } }, { rows, tier: 2, questCost: 0 }), null); // без рынка цен нет
  // Magic Find +100 удваивает весь дроп (0.27.3): Blade 40 000 + Flesh 1 200
  const mine = moneyView(ctx, { rows, tier: 2, questCost: 1000, mf: 100, mine: true, compare: { rows, tier: 2, questCost: 0 } });
  assert.match(mine.head[0].value, /41,2/);
  assert.equal(mine.head.length, 5); // дроп, квест, чистыми, сравнение с другим тиром, Magic Find
});
