import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLabels } from '../src/catalog/labels.js';
import { bestFamilyFor } from '../src/advisor/lib/loadouts.js';
import { kuudraFamilyFor } from '../src/advisor/lib/rules/gear.js';
import { KUUDRA_SETS } from '../src/guides/combat/data.js';

const FAMILIES = ['CRIMSON', 'AURORA', 'TERROR', 'FERVOR', 'HOLLOW'];
const ctxOf = (ids, cls) => ({ owned: new Map(ids.map(id => [id, [{ id }]])), m: { dungeons: { selectedClass: cls } }, price: () => 0, name: id => id });

test('справочник: броня с бонусом к стрелам — роль archer, а не melee', () => {
  const armor = (id, stats, extra) => ({ id, name: id, kind: 'armor', rarity: 'LEGENDARY', category: 'CHESTPLATE', stats, sources: [], in: ['neu'], ...extra });
  const cards = new Map([
    armor('TERROR_CHESTPLATE', { health: 230, defense: 65, critical_damage: 50 }, { abilities: [{ name: 'Hydra Strike', desc: 'Every 0.2s, arrow attacks grant 1 stack of Hydra Strike.' }] }),
    armor('CRIMSON_CHESTPLATE', { health: 230, defense: 65, strength: 30, critical_damage: 20 }, { abilities: [{ name: 'Dominus', desc: 'Every 1.5s, melee attacks grant 1 stack of Dominus.' }] }),
    armor('SPEED_WITHER_CHESTPLATE', { health: 260, defense: 120, critical_damage: 45 }, { effects: ['Reduces the damage you take from withers by 10% and increases your arrow damage by 5%.'] }),
    armor('ROTTEN_CHESTPLATE', { health: 100, defense: 30, strength: 20, critical_damage: 20 }, { abilities: [{ name: 'x', desc: 'Gain an additional 20% knockback resistance to arrows.' }] }),
  ].map(c => [c.id, c]));
  applyLabels(cards, [], {});
  const role = id => cards.get(id).labels.role;
  assert.deepEqual(role('TERROR_CHESTPLATE'), ['archer']);
  assert.deepEqual(role('SPEED_WITHER_CHESTPLATE'), ['archer']);
  assert.deepEqual(role('CRIMSON_CHESTPLATE'), ['melee']);
  assert.ok(!role('ROTTEN_CHESTPLATE').includes('archer'));
});

test('броня Kuudra под игрока: свои части важнее класса, без них — по классу', () => {
  assert.equal(kuudraFamilyFor(ctxOf(['HOT_TERROR_CHESTPLATE'], 'berserk'), FAMILIES), 'TERROR');
  assert.equal(kuudraFamilyFor(ctxOf([], 'archer'), FAMILIES), 'TERROR');
  assert.equal(kuudraFamilyFor(ctxOf([], 'mage'), FAMILIES), 'AURORA');
  assert.equal(kuudraFamilyFor(ctxOf([], 'tank'), FAMILIES), 'FERVOR');
  assert.equal(kuudraFamilyFor(ctxOf([], 'berserk'), FAMILIES), 'CRIMSON');
  assert.deepEqual(KUUDRA_SETS.find(s => s.base === 'CRIMSON').for, ['berserk']);
  assert.deepEqual(KUUDRA_SETS.find(s => s.base === 'TERROR').for, ['archer']);
});

test('Wither для лучника — Necron (вики: 3/4 Necron и Maxor\'s Boots), не Maxor', () => {
  assert.equal(bestFamilyFor('archer'), 'POWER_WITHER');
  assert.equal(bestFamilyFor('berserk'), 'POWER_WITHER');
  assert.equal(bestFamilyFor('mage'), 'WISE_WITHER');
  assert.equal(bestFamilyFor('tank'), 'TANK_WITHER');
});

test('Dungeons: «Классы» — переключатель, у каждого класса оружие и броня без сетов Kuudra', async () => {
  const { classesView } = await import('../src/guides/dungeon-view.js');
  const { CLASS_GEAR } = await import('../src/guides/combat/data.js');
  const names = { archer: 'Archer', berserk: 'Berserk', mage: 'Mage', tank: 'Tank', healer: 'Healer' };
  const v = classesView({ m: {}, has: id => id === 'JUJU_SHORTBOW', owned: new Map() }, { d: { classes: { archer: { level: 27 } } }, cls: 'archer', gear: CLASS_GEAR, names });
  assert.equal(v.type, 'switch');
  assert.equal(v.options[0].key, 'archer');
  assert.equal(v.options.length, 5);
  for (const o of v.options) {
    const [w, a] = o.view.items;
    // у мага своего сета на F5–F6 нет (вики Right-Click Mage Guide): Wise Dragon → Storm's
    assert.ok(w.path.length >= 4 && a.path.length === (o.key === 'mage' ? 2 : 3), o.key);
    if (o.key === 'mage') assert.ok(a.path.every(p => !/NECROMANCER_LORD/.test(p.id)));
    assert.ok(a.path.every(p => !/CRIMSON|TERROR|AURORA|FERVOR|HOLLOW/.test(p.id)));
  }
  const by = k => v.options.find(o => o.key === k).view.items[1].path.at(-1).id;
  assert.equal(by('healer'), 'POWER_WITHER_CHESTPLATE');
  assert.equal(by('mage'), 'WISE_WITHER_CHESTPLATE');
  assert.equal(by('tank'), 'TANK_WITHER_CHESTPLATE');
  assert.equal(v.options[0].view.items[0].path.find(p => p.id === 'JUJU_SHORTBOW').own, true);
});

test('Kuudra: Crimson обгоняет Necron с Burning, у Terror и Hollow сравнения нет', async () => {
  const { kuudraOvertakes } = await import('../src/guides/kuudra-view.js');
  const items = {};
  const put = (base, stats) => { for (const sl of ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS']) items[`${base}_${sl}`] = { id: `${base}_${sl}`, stats }; };
  put('POWER_WITHER', { strength: 40, critical_damage: 30 });
  [50, 63, 80, 100, 126].forEach((x, i) => { const p = ['', 'HOT_', 'BURNING_', 'FIERY_', 'INFERNAL_'][i]; put(`${p}CRIMSON`, { strength: x * 0.6, critical_damage: x * 0.4 }); put(`${p}TERROR`, { critical_damage: x }); });
  assert.equal(kuudraOvertakes({ items }, 'CRIMSON'), 2);
  assert.equal(kuudraOvertakes({ items }, 'TERROR'), -1);
  assert.equal(kuudraOvertakes({ items }, 'HOLLOW'), -1);
});

test('Dungeons: «Классы» — отдельные части и шлем по этажу из справочника', async () => {
  const { classesView } = await import('../src/guides/dungeon-view.js');
  const { CLASS_GEAR, CLASS_PARTS } = await import('../src/guides/combat/data.js');
  const names = { archer: 'Archer', berserk: 'Berserk', mage: 'Mage', tank: 'Tank', healer: 'Healer' };
  const c = (id, name, piece, stats) => ({ id, name, kind: 'armor', stats, labels: { piece } });
  const items = Object.fromEntries([
    c('SKELETON_MASTER_CHESTPLATE', 'Skeleton Master Chestplate', { arrowPct: 5, noArrowCost: true }),
    c('SPEED_WITHER_BOOTS', "Maxor's Boots", { arrowPct: 5 }),
    c('GOLD_THORN_HEAD', 'Golden Thorn Head', { doubleFloor: 4, collection: { boss: 'Thorn', tier: 2, kills: 100 } }), c('DIAMOND_THORN_HEAD', 'Diamond Thorn Head', { doubleFloor: 4, collection: { boss: 'Thorn', tier: 6, kills: 1000 } }),
    c('GOLD_LIVID_HEAD', 'Golden Livid Head', { doubleFloor: 5, collection: { boss: 'Livid', tier: 2, kills: 100 } }), c('DIAMOND_LIVID_HEAD', 'Diamond Livid Head', { doubleFloor: 5, collection: { boss: 'Livid', tier: 7, kills: 1000 } }),
  ].map(x => [x.id, x]));
  const own = new Set(['SKELETON_MASTER_CHESTPLATE', 'GOLD_THORN_HEAD', 'DIAMOND_LIVID_HEAD']);
  const v = classesView({ m: {}, has: id => own.has(id), owned: new Map(), catalog: { items } }, { d: { floors: { 4: 7, 5: 40 }, masterFloors: { 5: 60 } }, cls: 'archer', gear: CLASS_GEAR, names, parts: CLASS_PARTS, floor: 5 });
  const archer = v.options.find(o => o.key === 'archer').view.items;
  const parts = archer.find(i => i.key === 'p');
  assert.equal(parts.path.find(p => p.id === 'SKELETON_MASTER_CHESTPLATE').own, true);
  assert.equal(parts.path.find(p => p.id === 'SPEED_WITHER_BOOTS').own, undefined);
  const heads = archer.find(i => i.key === 'h').path;
  assert.deepEqual(heads.map(h => h.id), ['GOLD_THORN_HEAD', 'DIAMOND_LIVID_HEAD']);
  assert.equal(heads[0].own, true); assert.equal(heads[1].own, true);
  assert.match(heads[1].tag, /F5/); assert.match(heads[1].tag, /этаж/); assert.doesNotMatch(heads[0].tag, /этаж/);
  // Thorn: Golden есть, побед 7 из 1000 до Diamond; Livid: Diamond уже есть
  assert.match(heads[0].tag, /Diamond: ~7\/1000/);
  assert.match(heads[1].tag, /Diamond$/);
  assert.equal(v.options.find(o => o.key === 'berserk').view.items.some(i => i.key === 'p'), false);
});

test('Шлем по этажу: путь к Golden и Diamond Head — коллекция босса, Ophelia, крафт', async () => {
  const { headStatus } = await import('../src/guides/dungeon-view.js');
  const h = { boss: 'Bonzo', goldKills: 100, diamondKills: 1000 };
  assert.match(headStatus({ own: null, goldOwn: false, wins: 12, h }), /Bonzo: ~12\/100/);
  assert.match(headStatus({ own: null, goldOwn: false, wins: 100, h }), /Ophelia за 1 Gold Essence/);
  assert.match(headStatus({ own: 'gold', goldOwn: true, wins: 400, h }), /Diamond: ~400\/1000/);
  assert.match(headStatus({ own: 'gold', goldOwn: true, wins: 1000, h }), /скрафтить Diamond/);
  assert.equal(headStatus({ own: 'diamond', goldOwn: true, wins: 5, h }), 'Diamond');
});

test('Шлем по этажу: точные убийства босса из player_stats.kills важнее оценки по победам', async () => {
  const { headStatus } = await import('../src/guides/dungeon-view.js');
  const h = { boss: 'Thorn', goldKills: 100, diamondKills: 1000 };
  assert.equal(headStatus({ own: null, goldOwn: false, wins: 37, exact: true, h }), 'коллекция Thorn: 37/100');
  assert.equal(headStatus({ own: 'gold', goldOwn: true, wins: 640, exact: true, h }), 'Diamond: 640/1000');
});
