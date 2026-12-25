// Что питомец даёт игроку сверх чисел своей карточки: вещь, которую он держит, и перки, которые меняют его статы.
// Факты — data/pet-facts.json (heldItems, combat), числа питомцев — petnums NEU. Здесь только чтение; складывает статы calc/stats.js.
import PETS from './data/pet-facts.json' with { type: 'json' };
import { petNumbers, petTier } from '../lib/pet-lore.js';

/** Combat Stats (вики, Stats). Speed, Magic Find и Sea Creature Chance к ним не относятся */
export const COMBAT_STATS = ['health', 'defense', 'true_defense', 'strength', 'crit_chance', 'crit_damage', 'attack_speed', 'ferocity', 'swing_range', 'intelligence', 'ability_damage', 'health_regen', 'vitality', 'mending'];

/** Число перка: «{2}» — третье число в petnums (otherNums) на этом уровне */
const perkNumber = (v, nums) => (typeof v === 'string' ? nums?.[v.slice(1, -1)] ?? 0 : v);
const digits = (n, cap) => (n > 0 ? String(Math.floor(Math.min(n, cap))).length : 0);

/**
 * Статы, которые питомец даёт игроку: свои (NEU petnums), за коллекцию (Golden Dragon) и от вещи, которую он держит.
 * @param {Object} owner  игрок (collections) — для Golden Dragon
 * @returns {{ own: Object, held: Object }}  own — статы самого питомца, held — прибавка вещи на нём
 */
export function petStatParts(pet, petnums, owner = {}) {
  const n = petNumbers(petnums?.[pet?.type]?.[petTier(pet)], pet?.level || 1);
  const own = {}, held = {};
  if (!n) return { own, held };
  const add = (to, k, v) => { to[k] = (to[k] || 0) + v; };
  for (const [k, v] of Object.entries(n.statNums || {})) add(own, k === 'BONUS_ATTACK_SPEED' ? 'attack_speed' : k.toLowerCase(), v);
  const perks = PETS.combat[pet.type] || [];
  for (const p of perks) if (p.perDigit) for (const [k, v] of Object.entries(p.perDigit)) add(own, k, v * digits(Number(owner?.collections?.[p.collection]) || 0, p.cap));
  const item = PETS.heldItems[pet.heldItem];
  if (item) {
    for (const [k, v] of Object.entries(own)) { const pct = (item.all || 0) + (item.pct?.[k] || 0); if (pct) add(held, k, v * pct / 100); }
    for (const [k, v] of Object.entries(item.stats || {})) add(held, k, v);
    for (const p of perks) if (p.heldStats) for (const k of COMBAT_STATS) if (held[k]) held[k] *= 1 + perkNumber(p.heldStats, n.otherNums) / 100;
  }
  return { own, held };
}
