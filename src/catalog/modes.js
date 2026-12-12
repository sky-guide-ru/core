// Режим профиля (обычный, Ironman, Stranded, Bingo) — свойство аккаунта, а не вещи.
// Вещи хранят только свои способы получения; что из них доступно, решает фильтр по режиму профиля (game_mode из API).
import { profileMode } from '../lib/profile-mode.js';

/** Способы получения, которые не зависят от рынка игроков (Bazaar, аукцион, обмен) */
export const OWN_SOURCES = new Set(['craft', 'forge', 'npc_shop', 'trade', 'drop', 'kat', 'fishing', 'lore', 'anvil', 'dungeon_chest', 'found', 'kuudra_chest', 'event', 'prestige', 'obtainment', 'mutation', 'hunt', 'fusion', 'brew', 'salvage']);

/**
 * Способы получения вещи, доступные в режиме профиля.
 * @param {string} id
 * @param {{ items: object, sources: object }} cat
 * @param {string} [gameMode] game_mode профиля: undefined/'normal', 'ironman', 'island' (Stranded), 'bingo'
 * @returns {{ mode: string, market: boolean, sources: object[], obtainable: boolean }}
 */
export function sourcesFor(id, cat, gameMode) {
  const m = profileMode(gameMode);
  const card = cat.items[id];
  if (!card) return { mode: m.id, market: m.market, sources: [], obtainable: false };
  // modes у способа — только эти режимы (дроп мобов Stranded: modes ['island'])
  const sources = (card.sources || []).map(sid => cat.sources[sid]).filter(s => s && (m.market || OWN_SOURCES.has(s.kind)) && (!s.modes || s.modes.includes(m.id)));
  // В обычном профиле вещь можно ещё и купить, если её разрешено продавать на аукционе или Bazaar
  const buyable = m.market && !card.flags?.soulbound && !card.flags?.noAuction;
  return { mode: m.id, market: m.market, sources, obtainable: sources.length > 0 || buyable };
}
