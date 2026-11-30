import { test } from 'node:test';
import assert from 'node:assert/strict';
import { combatSnapshot, powerBase, hitGain } from '../src/calc/power.js';
import { bestPowerForMelee } from '../src/advisor/lib/rules/economy.js';

const piece = (id, slot, lore) => ({ id: `${id}_${slot}`, name: `${id} ${slot}`, lore: [...lore, `§6§lLEGENDARY ${slot}`] });
const set = (id, lore) => ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => piece(id, s, lore));

// Надета фермерская броня без критов; боевой сет с Crit Chance лежит в Wardrobe, меч тоже даёт Crit Chance
function member() {
  return {
    skills: { combat: { level: 50 } },
    slayers: {},
    pets: [],
    magicalPower: 1000,
    selectedPower: 'silky',
    unlockedPowers: ['silky', 'bloody', 'forceful', 'shaded'],
    dungeons: { selectedClass: 'berserk', floors: { 5: 1 }, catacombs: { level: 20 } },
    inv: {
      armor: set('FARM', ['§7Health: §a+10']),
      equipment: [],
      wardrobeSets: [
        { slot: 1, names: [], equipped: true, worn: true, items: set('FARM', ['§7Health: §a+10']) },
        { slot: 2, names: [], equipped: false, items: set('SHADOW_ASSASSIN', ['§7Health: §a+150', '§7Strength: §c+40', '§7Crit Chance: §c+15%', '§7Crit Damage: §c+30%']) },
      ],
      equipmentSets: [],
      loadouts: [],
      inventory: [{ id: 'LIVID_DAGGER', uuid: 'L', name: 'Livid Dagger', lore: ['§7Damage: §c+210', '§7Strength: §c+60', '§7Crit Chance: §c+100%', '§7Crit Damage: §c+50%', '§6§lLEGENDARY SWORD'], enchants: {} }],
      enderChest: [], backpacks: {},
    },
  };
}

test('Power выбирается по боевому набору с оружием, а не по надетой фермерской броне', () => {
  const m = member();
  const snap = combatSnapshot(m, {});
  const base = powerBase(snap);
  assert.ok(snap.world.crit_chance < 50, 'в надетом почти нет Crit Chance');
  assert.ok(base.crit_chance >= 100, 'с боевым сетом и мечом Crit Chance уже упирается в 100%');
  assert.ok(base.strength > snap.world.strength, 'Strength оружия и сета учтены');
  const old = bestPowerForMelee(m, snap.world);
  const now = bestPowerForMelee(m, base);
  assert.notEqual(old.power, now.power, 'без оружия совет другой');
});

test('powerBase без боевого набора: лист world плюс лучший меч', () => {
  const snap = { world: { strength: 10, crit_damage: 50, crit_chance: 30, health: 100 }, weapon: { strength: 110, critDamage: 120, critChance: 80 } };
  assert.deepEqual(powerBase(snap), { strength: 110, crit_damage: 120, crit_chance: 80, health: 100 });
  assert.equal(powerBase({ world: snap.world }), snap.world);
  assert.equal(powerBase(null), null);
});

test('при низком Crit Chance прибавка Crit Damage стоит меньше', () => {
  const low = hitGain({ strength: 200, crit_damage: 200, crit_chance: 30 }, { crit_damage: 50 });
  const full = hitGain({ strength: 200, crit_damage: 200, crit_chance: 100 }, { crit_damage: 50 });
  assert.ok(low < full);
  assert.ok(Math.abs(full - (1 + 2.5) / (1 + 2) + 1) < 1e-9);
});
