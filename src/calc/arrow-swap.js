// Удар лучника до и после замены нагрудника на Skeleton Master Chestplate.
// Формула — calc/damage.js (вики Damage Calculation): бонус брони к стрелам (+N% за часть, из лора NEU) умножается отдельно.
// Считаем в данже (where: 'dungeon', звёзды и Catacombs уже в статах), главным оружием берём лучший лук игрока.
// Не учитываем: Multishot Terminator (одинаков до и после), бонусы фулл-сетов и условные баффы.
import { statSheet, itemStats } from './stats.js';
import { meleeHit, expectedHit, enchantBonus } from './damage.js';
import { itemAccess } from './item-access.js';
import { dungeonLoadout } from '../advisor/lib/loadouts.js';

const CHEST = 'SKELETON_MASTER_CHESTPLATE';
const strip = s => String(s || '').replace(/§./g, '');

/**
 * @param {Object} m  профиль игрока
 * @param {{ items: object }} cat  справочник (card.labels.piece.arrowPct у частей брони)
 * @param {Object} neu  neuForCalc(constants)
 * @param {Object} opts  { owned: Map id→[вещи], weapon: { item, id, damage, enchants } из mainWeapon, combatLevel }
 * @returns {{ already?: true, fromName?: string, before?: number, after?: number, deltaPct?: number }|null}
 */
export function arrowSwap(m, cat, neu, { owned, weapon, combatLevel = 0 } = {}) {
  const lo = dungeonLoadout(m);
  const mine = (owned?.get(CHEST) || []).slice().sort((a, b) => (b.stars || 0) - (a.stars || 0))[0];
  if (!lo || !mine || !weapon?.item) return null;
  const chestIdx = 1;
  const cur = lo.items[chestIdx];
  if (cur?.id === CHEST) return { already: true };
  if (!itemAccess(mine, m).ok) return null;
  const arrowPct = items => items.reduce((s, it) => s + (it?.id ? cat?.items?.[it.id]?.labels?.piece?.arrowPct || 0 : 0), 0) / 100;
  const avg = items => {
    const total = statSheet(m, { neu, where: 'dungeon', armor: items, weapon: weapon.item }).total;
    const dmg = itemStats(weapon.item.lore).dungeon.damage || weapon.damage || 0;
    const hit = meleeHit({ weaponDamage: dmg, strength: total.strength, critDamage: total.crit_damage, combatLevel, enchants: enchantBonus(weapon.enchants || {}, {}, 'bow'), armorBonus: arrowPct(items) });
    return expectedHit(hit, weapon.id === 'TERMINATOR' ? total.crit_chance / 4 : total.crit_chance);
  };
  const after = lo.items.map((it, i) => (i === chestIdx ? mine : it));
  const b = avg(lo.items), a = avg(after);
  if (!(b > 0)) return null;
  return { fromName: cur?.id ? strip(cur.name || cur.id) : '—', before: Math.round(b), after: Math.round(a), deltaPct: Math.round((a / b - 1) * 1000) / 10 };
}
