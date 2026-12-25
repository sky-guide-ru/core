// Формулы удара и выживаемости. Вики Hypixel SkyBlock: Damage Calculation, Ferocity, Attack Speed, Effective Health.
//
// Удар оружием:
//   начальный = (5 + Damage оружия) × (1 + Strength/100)
//   сумма = 1 + 0.04 × Combat (до 50 ур.; дальше +0.01 за уровень) + чары + проценты урона от брони и питомца (Damage Calculation/Additive Sources)
//   итог = начальный × сумма × бонус оружия по типу моба × прочие множители (Multiplicative Sources) × (1 + Crit Damage/100, если крит)
// Способность: база × (1 + Intelligence/100 × масштаб способности) × (1 + Ability Damage/100). Ferocity к магии не применяется.
// EHP = Health × (1 + Defense/100); от true damage — Health × (1 + True Defense/100).

import { enchantDamage } from '../catalog/combat-effects.js';

/** Бонус Combat к урону: +4% за уровень до 50, +1% за каждый уровень выше (NEU bonuses.json) */
export function combatBonus(level) {
  const lv = Math.max(0, Math.floor(level || 0));
  return 0.04 * Math.min(lv, 50) + 0.01 * Math.max(0, lv - 50);
}

const atLevel = (list, lv) => list[Math.min(lv, list.length) - 1] || 0;
// Сколько «единиц» даёт цель чаре с процентом за единицу: на сколько % её Health больше Health игрока, сотни Defense, потерянный и оставшийся Health (в среднем за бой — по 50%)
const UNITS = {
  above: (t, health) => (t.hp > 0 && health > 0 ? Math.max(0, (t.hp - health) / health * 100) : 0),
  defense: t => (t.defense || 0) / 100,
  missing: t => (t.hp > 0 ? 50 : 0),
  left: t => (t.hp > 0 ? 50 : 0),
};

/**
 * Прибавка к сумме множителя от чар оружия против данной цели (доля, 0.5 = +50%). Числа чар — справочник (gear-enchant-facts.json → damage).
 * Чары, которым нужна цель (Smite, Giant Killer, Execute…), без неё не считаются.
 * @param {Object} enchants  { sharpness: 7, smite: 7, ... }
 * @param {{ types?: string[], hp?: number, defense?: number }} [target]  типы цели: undead, wither, skeletal, arthropod, ender, cubic, infernal, airborne, aquatic…
 * @param {'melee'|'bow'} [kind]
 * @param {number} [health]  Health игрока (Giant Killer)
 */
export function enchantBonus(enchants = {}, target = {}, kind = 'melee', health = 0) {
  let pct = 0;
  for (const k in enchants) {
    const e = enchantDamage(k), lv = Number(enchants[k]) || 0;
    if (!e || !lv || !(e.add || e.per) || (e.with && e.with !== kind) || (e.vs && !target.types?.some(t => e.vs.includes(t)))) continue;
    pct += e.add ? atLevel(e.add, lv) : Math.min(atLevel(e.per, lv) * UNITS[e.by](target, health), e.max ? atLevel(e.max, lv) : Infinity);
  }
  return pct / 100;
}

/** Молнии Thunderlord и Thunderbolt: раз в N ударов часть урона удара — средняя доля к каждому удару */
export function enchantProc(enchants = {}) {
  let share = 0;
  for (const k in enchants) { const e = enchantDamage(k); if (e?.proc && enchants[k]) share += atLevel(e.proc, enchants[k]) / 100 / e.every; }
  return share;
}

/**
 * Один удар оружием.
 * @param {Object} p
 * @param {number} p.weaponDamage  Damage оружия (из лора)
 * @param {number} p.strength
 * @param {number} p.critDamage  в процентах (304 = +304%)
 * @param {number} [p.combatLevel]
 * @param {number} [p.enchants]  доля от чар (enchantBonus) и других прибавок в общую сумму (сеты, питомцы)
 * @param {number} [p.weaponBonus]  доля от свойства оружия по типу моба (2 = +200% по Undead) — отдельный множитель
 * @param {number} [p.armorBonus]  доля от прочих отдельных множителей
 * @param {number} [p.critTimes]  множитель только для крита (reforge Fabled)
 * @returns {{ normal: number, crit: number }}
 */
export function meleeHit(p) {
  const initial = (5 + (p.weaponDamage || 0)) * (1 + (p.strength || 0) / 100);
  const sum = 1 + combatBonus(p.combatLevel) + (p.enchants || 0);
  const normal = initial * sum * (1 + (p.weaponBonus || 0)) * (1 + (p.armorBonus || 0));
  return { normal: Math.floor(normal), crit: Math.floor(normal * (1 + (p.critDamage || 0) / 100) * (p.critTimes ?? 1)) };
}

/** Средний урон удара с учётом шанса крита (Crit Chance выше 100% не помогает) */
export function expectedHit(hit, critChance) {
  const c = Math.min(Math.max(critChance || 0, 0), 100) / 100;
  return hit.normal * (1 - c) + hit.crit * c;
}

/** Ударов в секунду в ближнем бою: неуязвимость цели round(10 / (1 + AS/100)) тиков, 20 тиков в секунду */
export function meleeHitsPerSecond(attackSpeed) {
  const as = Math.min(Math.max(attackSpeed || 0, 0), 100);
  return 20 / Math.round(10 / (1 + as / 100));
}

/** Средний урон в секунду ближним боем: средний удар × удары в секунду × (1 + Ferocity/100) */
export function meleeDps({ hit, critChance, attackSpeed, ferocity }) {
  return expectedHit(hit, critChance) * meleeHitsPerSecond(attackSpeed) * (1 + Math.max(0, ferocity || 0) / 100);
}

/**
 * Урон способности.
 * @param {number} base  базовый урон способности
 * @param {number} intelligence
 * @param {number} scaling  масштаб от Intelligence (у большинства 1, у части способностей меньше)
 * @param {number} [abilityDamage]  Ability Damage в процентах
 * @param {number} [bonus]  прочие доли (чары, броня), складываются с 1
 */
export function abilityHit(base, intelligence, scaling = 1, abilityDamage = 0, bonus = 0) {
  return Math.floor(base * (1 + (intelligence || 0) / 100 * scaling) * (1 + (abilityDamage || 0) / 100) * (1 + bonus));
}

/** Эффективное здоровье: сколько урона выдержишь от обычных атак и от true damage */
export function ehp(health, defense, trueDefense = 0) {
  return {
    normal: Math.round((health || 0) * (1 + Math.max(0, defense || 0) / 100)),
    true: Math.round((health || 0) * (1 + Math.max(0, trueDefense || 0) / 100)),
  };
}

/** Доля урона, которую срезает Defense: def / (def + 100) */
export const damageReduction = defense => Math.max(0, defense || 0) / (Math.max(0, defense || 0) + 100);
