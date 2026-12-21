// Чары инструментов (и ниже — оружия, брони, снаряжения): сколько даёт книга, чем добивать выше (Endcap Upgrade), что даёт и для какой культуры.
// Данные — data/tool-enchant-facts.json (вики, сверено 20.12.2026). Здесь только чтение; как советовать — analysis/item-upgrades.js.
import RAW from './data/tool-enchant-facts.json' with { type: 'json' };
import GEAR from './data/gear-enchant-facts.json' with { type: 'json' };

const TURBO_KEYS = new Set(Object.keys(RAW.turboNames));

/**
 * Факт о чаре по ключу API (turbo_wheat → общий факт Turbo-Crop с именем «Turbo-Wheat»).
 * setKey — назначение инструмента: Endcap, который подходит только ему (Silex — кирки и дрели), добавляется к факту.
 */
export function toolEnchant(key, setKey = null) {
  const k = String(key || '').toLowerCase();
  if (TURBO_KEYS.has(k)) return { ...RAW.enchants.turbo, key: k, name: RAW.turboNames[k] };
  // Чары оружия на инструменте (Impaling, Looting на удочке) — из справочника чар оружия
  const e = RAW.enchants[k] || GEAR.enchants[k];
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

// ---------- Оружие, броня, снаряжение: data/gear-enchant-facts.json ----------

const titleKey = k => String(k).replace(/^ultimate_/, '').split('_').map(w => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');

/** Факт о чаре оружия/брони/снаряжения: { name, max, combineMax, endcaps, stacking, ultimate, what, from, wiki } или null */
export function gearEnchant(key) {
  const k = String(key || '').toLowerCase();
  const e = GEAR.enchants[k];
  return e ? { ...e, key: k } : null;
}

/** Набор чар по роли: melee | mage | archer | armor | armor_mining | armor_fishing | armor_farming | armor_foraging | equipment_farming | equipment_combat */
export const gearEnchantSet = name => GEAR.sets[name] || null;

/** Чара убрана или заменена: { name, now, why, wiki } или null (Looting (Legacy), Chance, Divine Gift…) */
export function legacyEnchant(key) {
  const k = String(key || '').toLowerCase();
  return GEAR.legacy[k] ? { ...GEAR.legacy[k], key: k } : null;
}

/** Название чары, как сейчас в игре (id в API бывает старым: syphon → Drain, dragon_hunter → Gravity) */
export function enchantName(key) {
  const k = String(key || '').toLowerCase();
  return GEAR.enchants[k]?.name || RAW.enchants[k]?.name || RAW.turboNames[k] || GEAR.names[k] || GEAR.legacy[k]?.name || titleKey(k);
}

/** Типы предметов, куда чара ставится, хотя NEU их не знает (новая Looting на мечи и луки) */
export const gearAppliesKeys = Object.keys(GEAR.applies);
export const gearApplies = key => GEAR.applies[String(key || '').toLowerCase()] || [];

/** Пара не взаимоисключающая, хотя NEU ещё держит её в одном пуле (Drain и Life Steal с 14.12.2026) */
export const notExclusive = (a, b) => GEAR.notExclusive.some(p => p.includes(a) && p.includes(b));
