import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pieceBonus, bossCollection } from '../src/catalog/piece-bonus.js';
import { arrowSwap } from '../src/calc/arrow-swap.js';
import { partTag, partItems, headItems } from '../src/guides/dungeon-view.js';
import { bossKills, bossKillKeys } from '../src/parse/boss-kills.js';
import { ownercatMember } from './fixtures/ownercat.js';

const it = (id, name, lore, extra = {}) => ({ id, name, rarity: 'LEGENDARY', stars: 0, enchants: {}, count: 1, lore, ...extra });

test('pieceBonus: бонусы стрелам и «×2 на этаже» вычитываются из лора NEU', () => {
  assert.deepEqual(pieceBonus({ kind: 'armor', effects: ["Increase the damage you deal with arrows by 5%. Your bows don't consume arrows."] }), { arrowPct: 5, noArrowCost: true });
  assert.deepEqual(pieceBonus({ kind: 'armor', effects: ['Reduces the damage you take from withers by 10% and increases your arrow damage by 5%.'] }), { arrowPct: 5 });
  assert.deepEqual(pieceBonus({ kind: 'armor', effects: ['Obtained from killing Livid. Grants 2x stats on The Catacombs Floor V.'] }), { doubleFloor: 5 });
  assert.equal(pieceBonus({ kind: 'armor', effects: ['Knockback resistance to arrows'] }), null);
  assert.equal(pieceBonus({ kind: 'weapon', effects: ['arrow damage by 5%'] }), null);
});

const cat = {
  items: {
    SKELETON_MASTER_CHESTPLATE: { id: 'SKELETON_MASTER_CHESTPLATE', name: 'Skeleton Master Chestplate', kind: 'armor', labels: { piece: { arrowPct: 5, noArrowCost: true } } },
    WITHER_GOGGLES: { id: 'WITHER_GOGGLES', name: 'Wither Goggles', kind: 'armor', stats: { ability_damage_percent: 45 }, labels: {} },
    GOLD_LIVID_HEAD: { id: 'GOLD_LIVID_HEAD', name: 'Golden Livid Head', kind: 'armor', labels: { piece: { doubleFloor: 5 } } },
    DIAMOND_LIVID_HEAD: { id: 'DIAMOND_LIVID_HEAD', name: 'Diamond Livid Head', kind: 'armor', labels: { piece: { doubleFloor: 5 } } },
    GOLD_NECRON_HEAD: { id: 'GOLD_NECRON_HEAD', name: 'Golden Necron Head', kind: 'armor', labels: { piece: { doubleFloor: 7 } } },
    DIAMOND_NECRON_HEAD: { id: 'DIAMOND_NECRON_HEAD', name: 'Diamond Necron Head', kind: 'armor', labels: { piece: { doubleFloor: 7 } } },
    GOLD_BONZO_HEAD: { id: 'GOLD_BONZO_HEAD', name: 'Golden Bonzo Head', kind: 'armor', labels: {} },
  },
};

test('Части и шлемы по этажам берутся из справочника', () => {
  assert.equal(partTag(cat.items.SKELETON_MASTER_CHESTPLATE), 'луки не тратят стрелы, +5% урона стрелами');
  assert.equal(partTag(cat.items.WITHER_GOGGLES), '+45% Ability Damage');
  assert.deepEqual(partItems(cat, ['WITHER_GOGGLES', 'MENDER_CROWN']).map(x => x.id), ['WITHER_GOGGLES']);
  assert.deepEqual(headItems(cat).map(h => h.floor), [5, 7]);
});

test('arrowSwap: нагрудник со стрелами — удар до и после по статам игрока', () => {
  const m = ownercatMember();
  const necron = s => it(`POWER_WITHER_${s}`, `Necron's ${s}`, ['§7Strength: §c+40', '§7Crit Damage: §9+30%'], {});
  m.inv.armor = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(necron);
  m.inv.inventory = [it('JUJU_SHORTBOW', 'Juju Shortbow', ['§7Damage: §c+310', '§7Strength: §c+40', '§7Crit Damage: §9+110%', '§5§lEPIC BOW'], { enchants: { power: 6 } })];
  const skel = it('SKELETON_MASTER_CHESTPLATE', 'Skeleton Master Chestplate', ['§7Strength: §c+10', '§7Crit Damage: §9+20%', '§4❣ §cRequires Catacombs Skill 12.', '§6§lLEGENDARY DUNGEON CHESTPLATE']);
  const owned = new Map([['SKELETON_MASTER_CHESTPLATE', [skel]]]);
  const weapon = { item: m.inv.inventory[0], id: 'JUJU_SHORTBOW', damage: 310, enchants: { power: 6 } };
  const r = arrowSwap(m, cat, {}, { owned, weapon, combatLevel: 47 });
  assert.ok(r.before > 0 && r.after > 0, JSON.stringify(r));
  assert.equal(r.fromName, "Necron's CHESTPLATE");
  // нагрудник слабее по Strength и Crit Damage, но +5% стрелам: итог ниже на несколько процентов
  assert.ok(r.deltaPct < 0 && r.deltaPct > -30, String(r.deltaPct));
  // уже надетый Skeleton Master Chestplate — сравнивать нечего
  m.inv.armor[1] = skel;
  assert.deepEqual(arrowSwap(m, cat, {}, { owned, weapon, combatLevel: 47 }), { already: true });
  // нет нагрудника — нет расчёта
  assert.equal(arrowSwap(m, cat, {}, { owned: new Map(), weapon, combatLevel: 47 }), null);
});

test('Boss Collection: Golden Head открывается на 100 убийствах, Diamond Head — на 1000', () => {
  for (const b of ['BONZO', 'SCARF', 'PROFESSOR', 'THORN', 'LIVID', 'SADAN', 'NECRON']) {
    assert.equal(bossCollection(`GOLD_${b}_HEAD`).kills, 100, b);
    assert.equal(bossCollection(`DIAMOND_${b}_HEAD`).kills, 1000, b);
  }
  assert.equal(bossCollection('GOLD_LIVID_HEAD').tier, 2);
  assert.equal(bossCollection('DIAMOND_LIVID_HEAD').tier, 7);
  assert.equal(bossCollection('JUJU_SHORTBOW'), null);
});

test('bossKills: убийства боссов этажей из player_stats.kills, помощники боссов не считаются', () => {
  const k = { bonzo: 40, master_bonzo: 10, watcher_bonzo: 99, bonzo_summon_undead: 900, scarf_mage: 500, thorn: 7, master_thorn: 3, livid: 20, watcher_livid: 6, livid_clone: 99, sadan: 5, sadan_giant: 50 };
  assert.deepEqual(bossKills(k), { 1: 50, 4: 10, 5: 20, 6: 5 });
  assert.deepEqual(bossKills({}), {});
});

test('bossKillKeys: только ключи боссов этажей с убийствами', () => {
  assert.deepEqual(bossKillKeys({ zombie: 9, watcher_livid: 4, master_necron: 2, thorn: 0, maxor: 7 }), { watcher_livid: 4, master_necron: 2, maxor: 7 });
});
