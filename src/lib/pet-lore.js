// Числа питомцев из NEU (constants/petnums.json) и их подстановка в лор: «[Lvl {LVL}] Ender Dragon», «Сила: +{STRENGTH}», «{0}%».
// NEU хранит значения по уровням; между ними — линейная интерполяция.
import { tx } from '../../i18n/msg.js';
/** Редкости питомцев от низшей к высшей; номер — цифра в id NEU (WOLF;4) */
export const PET_TIERS = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
const fmt = v => (Math.round(v * 10) / 10).toString();

/** Редкость питомца в бою: Tier Boost поднимает её на ступень, до Mythic — только у Bingo (вики, Tier Boost) */
export function petTier(pet) {
  const i = PET_TIERS.indexOf(pet?.tier), top = pet?.type === 'BINGO' ? 5 : 4;
  return pet?.heldItem === 'PET_ITEM_TIER_BOOST' && i >= 0 && i < top ? PET_TIERS[i + 1] : pet?.tier;
}

// Драконы (Golden, Jade, Rose): до 100 уровня это яйцо без статов и перков (вики, Golden Dragon Pet), дальше числа растут с 101 по 200 — NEU stats_levelling_curve «101:200:1»
const curveOf = table => { const [from, to] = String(table?.stats_levelling_curve || '').split(':').map(Number); return to > from ? { from, to } : null; };

/** Числа питомца на этом уровне: { statNums: статы, otherNums: числа перков по порядку {0}, {1}… } или null; table — petnums[тип][редкость] */
export function petNumbers(table, at) {
  const lv = Object.keys(table || {}).map(Number).filter(n => !isNaN(n)).sort((a, b) => a - b);
  if (!lv.length) return null;
  const curve = curveOf(table);
  if (curve && at < curve.from - 1) return null;
  const level = curve ? Math.max(1, Math.min(at, curve.to) - curve.from + 1) : at;
  if (level <= lv[0]) return table[lv[0]];
  if (level >= lv[lv.length - 1]) return table[lv[lv.length - 1]];
  const hi = lv.find(n => n >= level), lo = lv[lv.indexOf(hi) - 1];
  const a = table[lo], b = table[hi], t = (level - lo) / (hi - lo);
  const mix = (x = 0, y = 0) => x + (y - x) * t;
  const statNums = {};
  for (const k of new Set([...Object.keys(a.statNums || {}), ...Object.keys(b.statNums || {})])) statNums[k] = mix(a.statNums?.[k], b.statNums?.[k]);
  return { statNums, otherNums: (b.otherNums || []).map((y, i) => mix(a.otherNums?.[i], y)) };
}

/**
 * @param {string} id  ID вида ENDER_DRAGON;4
 * @param {string} name
 * @param {string[]} lore
 * @param {object} petnums neu.constants.petnums
 * @param {number} at  уровень; драконов показываем взрослыми, 200 уровня: до 100-го это яйцо без статов
 */
export function fillPetLore(id, name, lore, petnums, at = 100) {
  const m = /^(.+);(\d)$/.exec(id || '');
  const table = m && petnums?.[m[1]]?.[PET_TIERS[Number(m[2])]];
  const curve = curveOf(table), level = curve && at < curve.from ? curve.to : at;
  const lvlLabel = s => s.replace(/\[Lvl \{LVL\}\]/g, `[Ур. ${level}]`).replace(/\{LVL\}/g, String(level));
  // Название «[Lvl {LVL}] Sloth» — по ключу, чтобы английская версия показала «[Lvl 100] Sloth»
  const nameLabel = s => { const t = /^\[Lvl \{LVL\}\] (.+)$/.exec(s || ''); return t ? tx`[Ур. ${level}] ${t[1]}` : lvlLabel(s); };
  if (!m) return { name: nameLabel(name), lore };
  const n = petNumbers(table, level);
  const sub = s => lvlLabel(s)
    .replace(/\{([A-Z_]+)\}/g, (all, k) => (n?.statNums?.[k] != null ? fmt(n.statNums[k]) : all))
    .replace(/\{(\d+)\}/g, (all, i) => (n?.otherNums?.[i] != null ? fmt(n.otherNums[i]) : all));
  return { name: nameLabel(name), lore: lore.map(sub), level };
}
