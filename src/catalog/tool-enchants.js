// Чары инструментов: сколько даёт книга, чем добивать выше (Endcap Upgrade), что даёт и для какой культуры.
// Данные — data/tool-enchant-facts.json (вики, сверено 20.12.2026). Здесь только чтение; как советовать — analysis/item-upgrades.js.
import RAW from './data/tool-enchant-facts.json' with { type: 'json' };

const TURBO_KEYS = new Set(Object.keys(RAW.turboNames));

/**
 * Факт о чаре по ключу API (turbo_wheat → общий факт Turbo-Crop с именем «Turbo-Wheat»).
 * setKey — назначение инструмента: Endcap, который подходит только ему (Silex — кирки и дрели), добавляется к факту.
 */
export function toolEnchant(key, setKey = null) {
  const k = String(key || '').toLowerCase();
  if (TURBO_KEYS.has(k)) return { ...RAW.enchants.turbo, key: k, name: RAW.turboNames[k] };
  const e = RAW.enchants[k];
  if (!e) return null;
  const caps = RAW.sets[setKey]?.endcaps?.[k];
  return caps ? { ...e, key: k, endcaps: caps } : { ...e, key: k };
}

export const isTurbo = key => TURBO_KEYS.has(String(key || '').toLowerCase());

/** Культура специального Farming Tool по id предмета: { crop, name, turbo: [ключи] } или null (обычные мотыги и топоры) */
export function toolCrop(id) {
  const s = String(id || '').toUpperCase();
  return RAW.cropTools.find(c => s === c.prefix || s.startsWith(c.prefix + '_')) || null;
}

/** Набор чар по назначению: farming | mining | foraging | shovel | fishing */
export const toolEnchantSet = role => RAW.sets[role] || null;

/** Самый высокий уровень с Endcap Upgrade (или книга, если их нет) */
export const fullMax = e => Math.max(e.max, ...(e.endcaps || []).map(c => c.level));

/** Чары, которые NEU ошибочно числит за инструментом (по вики — другой слот) */
export const notOnTools = key => RAW.notOnTools.includes(String(key || '').toLowerCase());
