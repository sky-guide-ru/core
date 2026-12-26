// Общая таблица id для справочника: Hypixel, NEU и SkyHanni называют одну и ту же вещь по-разному.
// NEU: книги чар и шарды — «LURE;1», питомцы — «BLAZE;4», варианты по damage — «RAW_FISH-1».
// SkyHanni: «LURE», «ATTRIBUTE_SHARD_X;1», «RAW_FISH-1». Ручные исключения — data/id-aliases.json.
import ALIASES from './data/id-aliases.json' with { type: 'json' };

const MANUAL = Object.fromEntries(Object.entries(ALIASES).filter(([k]) => !k.startsWith('$')));

const SHARD_PRODUCTS = new Map(Object.entries(MANUAL).filter(([raw]) => raw.startsWith('SHARD_')).map(([raw, id]) => [id, raw]));
/**
 * Товар Bazaar для осколка. NEU хранит осколок по атрибуту (ATTRIBUTE_SHARD_BLAZING_RESISTANCE;1), а Bazaar продаёт по мобу:
 * «Bezal Shard» → SHARD_BEZAL. У переименованных мобов товар зовётся по-старому — data/id-aliases.json.
 * @param {{ id: string, name: string }} card карточка справочника (kind: 'shard')
 */
export const shardProduct = card => SHARD_PRODUCTS.get(card.id)
  || `SHARD_${String(card.name).replace(/§./g, '').replace(/ Shard$/, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`;

/** Обратно: карточка осколка по товару Bazaar, если моб в названии карточки зовётся иначе (SHARD_BURNINGSOUL — Inferno Demonlord Shard); иначе null */
export const shardCard = product => (String(product).startsWith('SHARD_') && MANUAL[product]) || null;

/**
 * Источник дропа, который не моб, хотя NEU держит его в одной таблице с мобами: 'tree' — Tree Gift за срубленное дерево, 'corpse' — Frozen Corpse в
 * Glacite Mineshaft, 'gift' — подарок, который дарят другому игроку; null — моб
 */
export const lootKind = by => (/_TREE_GIFTS$/.test(by) ? 'tree' : /^SKYBLOCK_CORPSE_/.test(by) ? 'corpse' : /^(WHITE|GREEN|RED|PARTY)_GIFT$/.test(by) ? 'gift' : null);

/** Узел графа для вещи */
export const itemNode = id => `item:${id}`;

/**
 * Резолвер id: по набору известных id (вещей справочника) находит, какой id имел в виду внешний источник.
 * @param {Set<string>|Map<string, any>} known
 * @returns {(raw: string) => string|null}
 */
export function createResolver(known) {
  const has = id => known.has(id);
  const squash = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  let loose = null;  // «obfuscatedfish1_bronze» → OBFUSCATED_FISH_1_BRONZE: сравнение без «_» и регистра, строится по первому запросу
  const resolve = raw => {
    if (raw == null) return null;
    const id = String(raw).trim();
    if (!id) return null;
    if (MANUAL[id]) return has(MANUAL[id]) ? MANUAL[id] : null;
    if (has(id)) return id;
    if (has(`${id};1`)) return `${id};1`;                       // книга чар / шард первого уровня
    const noLvl = id.replace(/;\d+$/, '');
    if (noLvl !== id && has(noLvl)) return noLvl;
    if (has(id.replace(/-(\d+)$/, ':$1'))) return id.replace(/-(\d+)$/, ':$1');
    const base = id.replace(/-\d+$/, '');
    if (base !== id && has(base)) return base;
    return null;
  };
  resolve.loose = raw => {
    const exact = resolve(raw);
    if (exact) return exact;
    if (!loose) { loose = new Map(); for (const k of known.keys()) if (!loose.has(squash(k))) loose.set(squash(k), k); }
    return loose.get(squash(raw)) || null;
  };
  return resolve;
}

/** Индекс «английское название → id» (для наград коллекций и скиллов, которые Hypixel пишет текстом) */
export function nameIndex(cards) {
  const m = new Map();
  const norm = s => String(s || '').replace(/§./g, '').replace(/[’']/g, "'").trim().toLowerCase();
  for (const c of cards) {
    const k = norm(c.name);
    if (k && !m.has(k)) m.set(k, c.id);
  }
  return { get: name => m.get(norm(name)) || null, norm };
}
