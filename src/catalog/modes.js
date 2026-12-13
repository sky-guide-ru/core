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

// Событие у способа получения: метка места (where event:*), ссылка описания Hypixel (refs kind event) или слова описания.
// Слова — только там, где структурной метки в данных нет (Winter Island, Mythological Ritual, Mining Fiesta)
const EVENT_TEXT = [
  [/Mythological Ritual/i, 'Mythological Ritual'], [/Fishing Festival/i, 'Fishing Festival'], [/Spooky Festival|Trick or Treat/i, 'Spooky Festival'],
  [/Mining Fiesta/i, 'Mining Fiesta'], [/during December|Winter Island|Season of Jerry/i, 'Season of Jerry'], [/Grand Feast/i, 'Grand Feast'],
  [/Traveling Zoo/i, 'Traveling Zoo'], [/Year of the|Anniversary|Hoppity'?s Hunt/i, 'событие года'],
];
const EVENT_ID = { traveling_zoo: 'Traveling Zoo', spooky_festival: 'Spooky Festival', spooky: 'Spooky Festival', grand_feast: 'Grand Feast', hoppity: "Hoppity's Hunt", fishing_festival: 'Fishing Festival', mining_fiesta: 'Mining Fiesta', diana: 'Mythological Ritual', jerry: 'Season of Jerry', winter: 'Season of Jerry' };
const evName = id => EVENT_ID[id] || String(id).replace(/_/g, ' ').replace(/(^| )\w/g, c => c.toUpperCase());
/**
 * @param {object} s способ получения из справочника
 * @returns {string|null} название события, вне которого способ не работает
 */
export function eventOf(s) {
  if (!s) return null;
  // Dark Auction и Jacob's Contest идут каждый час-два: это расписание, а не событие, которого ждут неделями
  const often = id => /^(dark_auction|jacob)/.test(id);
  if (String(s.where || '').startsWith('event:')) return often(s.where.slice(6)) ? null : evName(s.where.slice(6));
  const ref = (s.refs || []).find(r => r.kind === 'event' && !often(String(r.id)));
  if (ref) return evName(ref.id);
  const t = `${s.text || ''} ${s.condition || ''}`;
  for (const [re, name] of EVENT_TEXT) if (re.test(t)) return name;
  return null;
}
