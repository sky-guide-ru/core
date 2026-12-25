// Режим профиля (обычный, Ironman, Stranded, Bingo) — свойство аккаунта, а не вещи.
// Вещи хранят только свои способы получения; что из них доступно, решает фильтр по режиму профиля (game_mode из API).
import { profileMode } from '../lib/profile-mode.js';
import F from './data/feature-facts.json' with { type: 'json' };

// Куда режим пускает игрока (data/feature-facts.json → modeAccess, вики Stranded): Stranded живёт только на Private Island и в Garden
const ACCESS = F.modeAccess || {};

/**
 * Закрыто ли место (узел справочника: island:*, feature:*, event:*, npc:*) в режиме профиля.
 * @param {string} place
 * @param {string} [gameMode]
 * @param {{ nodes?: object }} [cat] справочник — нужен только для npc:*
 */
export function placeClosed(place, gameMode, cat) {
  const a = ACCESS[profileMode(gameMode).id];
  if (!a || !place) return false;
  const p = String(place);
  // NPC: его остров, если режим не зовёт его к себе (Stranded — Island NPCs, npc-facts.json strandedMenu)
  if (p.startsWith('npc:')) { const n = cat?.nodes?.[p]; return !!(n?.island && !n.strandedMenu && placeClosed(`island:${n.island}`, gameMode)); }
  if (a.closed?.includes(p)) return true;
  return !!(a.islands && p.startsWith('island:') && !a.islands.includes(p.slice(7)));
}

/**
 * Stranded: NPC с закрытого режимом острова, которого зовут на свой остров через SkyBlock Menu → Island NPCs.
 * @param {string} npc id NPC (ZOG_NPC или npc:ZOG_NPC)
 * @param {string} [gameMode]
 * @param {{ nodes?: object }} [cat]
 * @returns {string|null} условие вызова (npc-facts.json strandedMenu) или null, если NPC и так рядом или в меню его нет
 */
export function npcMenu(npc, gameMode, cat) {
  const n = cat?.nodes?.[String(npc).startsWith('npc:') ? npc : `npc:${npc}`];
  return n?.island && n.strandedMenu && placeClosed(`island:${n.island}`, gameMode) ? n.strandedMenu : null;
}

/**
 * Как качать скилл в режиме профиля (feature-facts.json → modeAccess.<режим>.skillHowto, по вики): строки «как».
 * [] — в этом режиме способ не проверен (Hunting на Stranded): совета нет; null — у режима своих строк нет, советы обычные.
 * @param {string} key скилл (combat, mining…)
 * @param {string} [gameMode]
 */
export function modeSkillHowto(key, gameMode) {
  const h = ACCESS[profileMode(gameMode).id]?.skillHowto;
  return h && Array.isArray(h[key]) ? [...h[key]] : null;
}

/** Где находится цель плана (узел справочника): сам остров или место по началу id (hotm:* — Dwarven Mines); null — не привязана к месту */
export function placeOf(id) {
  const s = String(id || '');
  if (s.startsWith('island:') || ACCESS.island?.closed?.includes(s) || ACCESS.bingo?.closed?.includes(s)) return s;
  for (const [pre, place] of Object.entries(ACCESS.placeOf || {})) if (s.startsWith(pre)) return place;
  return null;
}

/**
 * Работает ли способ получения там, куда пускает режим: Forge и сундуки Dungeons/Kuudra у Stranded закрыты,
 * находки и охота — по своему острову, магазин NPC — если NPC стоит на открытом острове или вызывается через Island NPCs.
 * @param {object} s способ получения
 * @param {{ nodes?: object }} cat
 * @param {string} [gameMode]
 */
export function sourceOpen(s, cat, gameMode) {
  const a = ACCESS[profileMode(gameMode).id];
  if (!a || !s) return true;
  if (a.sources?.includes(s.kind)) return false;
  const w = s.where ? String(s.where) : '';
  if (s.kind === 'lore') { const pl = ACCESS.lore?.[w]; return !pl || !placeClosed(pl, gameMode); }
  if (s.kind === 'obtainment' && s.text) {
    for (const [k, pl] of Object.entries(ACCESS.obtainText || {})) if (k[0] !== '$' && s.text.includes(k) && placeClosed(pl, gameMode)) return false;
  }
  if (w.startsWith('event:')) return !placeClosed(w, gameMode);
  // материалы, которые в режиме растут и копаются на своём острове: брёвна, Seeds, Cobblestone (вики Stranded/Collections)
  if (s.kind === 'found' && a.own?.ids?.includes(s.output)) return true;
  if (w && cat?.nodes?.[`island:${w}`]) return !placeClosed(`island:${w}`, gameMode);
  // дроп с моба своего острова: у моба вне открытых мест есть свой вариант режима (Zealot (Stranded)) со способом modes — он остаётся;
  // морских существ рыбалка Stranded ловит и на своём острове (вики Stranded, Fishing)
  if (s.kind === 'drop' && s.by && !s.modes) {
    // моб обычного острова, который в режиме живёт и на своём острове (Stranded: Ice Walker в Taiga Biome — вики Stranded/Mobs)
    if (a.mobs?.ids?.includes(s.by)) return true;
    // боссов Slayer бьют на своём острове: Maddox вызывается через Island NPCs
    if (a.slayers?.bosses?.some(b => s.by.startsWith(`${b}_`))) return true;
    const mob = cat?.nodes?.[`mob:${s.by}`], isl = mob?.island || mob?.panorama;
    // моб события (Griffin Burrows — только в Mythological Ritual): место — само событие
    const ev = (mob?.zones || []).map(z => ACCESS.zones?.[z]).find(Boolean);
    if (ev && placeClosed(ev, gameMode)) return false;
    if (isl && !(mob.fishingXp > 0) && cat.nodes[`island:${isl}`]) return !placeClosed(`island:${isl}`, gameMode);
  }
  if ((s.kind === 'npc_shop' || s.kind === 'trade') && s.by) {
    const npc = cat?.nodes?.[`npc:${s.by}`];
    if (npc?.island && !npc.strandedMenu) return !placeClosed(`island:${npc.island}`, gameMode);
  }
  return true;
}

/** Способы получения, которые не зависят от рынка игроков (Bazaar, аукцион, обмен) */
export const OWN_SOURCES = new Set(['craft', 'forge', 'npc_shop', 'trade', 'drop', 'kat', 'fishing', 'lore', 'anvil', 'dungeon_chest', 'boss_collection', 'found', 'kuudra_chest', 'event', 'prestige', 'obtainment', 'mutation', 'hunt', 'fusion', 'brew', 'salvage']);

/**
 * Способы получения вещи, доступные в режиме профиля.
 * @param {string} id
 * @param {{ items: object, sources: object }} cat
 * @param {string} [gameMode] game_mode профиля: undefined/'normal', 'ironman', 'island' (Stranded), 'bingo'
 * @returns {{ mode: string, market: boolean, sources: object[], closed: number, obtainable: boolean }}
 */
export function sourcesFor(id, cat, gameMode, seen = new Set()) {
  const m = profileMode(gameMode);
  const card = cat.items[id];
  if (!card) return { mode: m.id, market: m.market, sources: [], obtainable: false };
  // modes у способа — только эти режимы (дроп мобов Stranded: modes ['island'])
  const own = (card.sources || []).map(sid => cat.sources[sid]).filter(s => s && (m.market || OWN_SOURCES.has(s.kind)) && (!s.modes || s.modes.includes(m.id)));
  // Kat поднимает редкость питомца, который уже есть: без рынка способ открыт, только если в режиме добыть сам питомец редкостью ниже
  // (Spirit Pet на Stranded: Epic — только из Dungeons, значит и Legendary у Kat не получить)
  seen.add(id);
  const katOk = s => m.market || !s.inputs?.[0]?.id || (!seen.has(s.inputs[0].id) && sourcesFor(s.inputs[0].id, cat, m.id, seen).sources.length > 0);
  const sources = own.filter(s => sourceOpen(s, cat, m.id) && (s.kind !== 'kat' || katOk(s)));
  // В обычном профиле вещь можно ещё и купить, если её разрешено продавать на аукционе или Bazaar
  const buyable = m.market && !card.flags?.soulbound && !card.flags?.noAuction;
  // closed — сколько способов отпало из-за места (Stranded: Forge, сундуки Dungeons, NPC других островов)
  return { mode: m.id, market: m.market, sources, closed: own.length - sources.length, obtainable: sources.length > 0 || buyable };
}

const SHUT = new WeakMap(); // справочник → режим → Map(вещь → из-за чего её не добыть)
function shutMap(cat, mode) {
  if (!SHUT.has(cat)) SHUT.set(cat, new Map());
  const memo = SHUT.get(cat);
  if (memo.has(mode)) return memo.get(mode);
  const ways = new Map(), open = new Set(), out = new Map();
  for (const id of Object.keys(cat.items)) {
    const got = sourcesFor(id, cat, mode), real = got.sources.filter(s => s.kind !== 'obtainment');
    // текст «как получить» рядом с закрытыми способами только пересказывает их: путь им не открыт
    ways.set(id, real.length ? real : got.closed > 0 ? [] : got.sources);
    if (!ways.get(id).length && !(got.closed > 0)) open.add(id); // способов справочник не знает — это не «не добыть»
  }
  const free = i => !i?.id || !ways.has(i.id) || open.has(i.id);
  for (let more = true; more;) {
    more = false;
    for (const [id, ss] of ways) if (!open.has(id) && ss.some(s => (s.inputs || []).every(free))) { open.add(id); more = true; }
  }
  const root = (id, seen) => { // материал на дне цепочки: Abyssal Helmet ← Diver's Helmet ← Snorkeling Helmet
    const next = seen.has(id) ? null : ways.get(id).flatMap(s => s.inputs || []).find(i => !free(i));
    return next ? root(next.id, seen.add(id)) : id;
  };
  for (const id of ways.keys()) if (!open.has(id)) out.set(id, root(id, new Set()));
  memo.set(mode, out);
  return out;
}
/**
 * Из-за чего вещь в режиме профиля не добыть ни с каким уровнем — до дна рецепта: сама вещь (все её способы там, куда режим не пускает) или
 * материал, без которого её не сделать (Stranded: Snorkeling Armor продаёт только Nemo в Murkwater Shallows, поэтому нет и Diver's Armor).
 * Навыки, боссов и деньги игрока не смотрит — это plan/feasible.js itemPath.
 * @param {string} id
 * @param {{ items: object, sources: object }} cat
 * @param {string} [gameMode]
 * @returns {string|null} id вещи на дне цепочки; null — добывается, продаётся на рынке или способов справочник не знает
 */
export function shutBy(id, cat, gameMode) {
  const m = profileMode(gameMode);
  return m.market || !ACCESS[m.id] || !cat?.items?.[id] ? null : shutMap(cat, m.id).get(id) || null;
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
