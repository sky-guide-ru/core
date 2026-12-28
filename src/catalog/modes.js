// Режим профиля (обычный, Ironman, Stranded, Bingo) — свойство аккаунта, а не вещи.
// Вещи хранят только свои способы получения; что из них доступно, решает фильтр по режиму профиля (game_mode из API).
import { profileMode } from '../lib/profile-mode.js';
import F from './data/feature-facts.json' with { type: 'json' };
import { SLAYER_KEY_BY_BOSS } from './bosses.js';
import { tx } from '../../i18n/msg.js';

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

/** Ключ слеера по id босса из справочника (REVENANT_HORROR_4_BOSS → zombie), иначе null */
export function slayerOfMob(id) {
  const m = /^([A-Z_]+?)_\d+_BOSS$/.exec(String(id || ''));
  return (m && SLAYER_KEY_BY_BOSS[m[1]]) || null;
}

// NEU пишет разновидность через «-» (INK_SACK-3), справочник — через «:» (INK_SACK:3); пять вещей справочника и с «-» (COAL-1)
const catKey = (id, cat) => (cat?.items?.[id] ? id : String(id || '').replace(/-(\d+)$/, ':$1'));

/**
 * Вещь, которую режим добывает на своём острове, хотя в справочнике у неё только способы других островов:
 * коллекции Stranded по вики (feature-facts.json → modeAccess.<режим>.collections) и вещи «там же» (also: Flint, Egg).
 * @param {{ nodes?: object }} [cat] справочник — для раздела коллекции (Farming, Mining, Combat…)
 * @returns {{ coll: string|null, how: string|null, skill: string|null }|null} coll — вещь коллекции (своя или та, с которой добывается)
 */
export function ownWay(id, gameMode, cat) {
  const c = ACCESS[profileMode(gameMode).id]?.collections;
  if (!c || !id) return null;
  const key = catKey(id, cat);
  const al = c.ids?.includes(key) ? null : c.also?.[key];
  const coll = al ? al.from || null : c.ids?.includes(key) ? key : null;
  if (!coll && !al) return null;
  // how — как добыть, если «на своём острове» мало: у вещи не из коллекции (also) и у вещи коллекции (how: Cactus — с Desert Island)
  return { coll, how: al?.how || (coll === key ? c.how?.[key] : null) || null, skill: (coll && cat?.nodes?.[`collection:${coll}:1`]?.category) || null };
}

/**
 * Где и когда в режиме появляется моб закрытого острова: моб обычного острова на своём (End Biome, вместо Spider с Combat 5 —
 * feature-facts modeAccess.<режим>.mobs.spawn) или морское существо, которое ловится только в своё событие (Season of Jerry — seaSeason)
 */
export function spawnOf(mob, gameMode, cat) {
  const a = ACCESS[profileMode(gameMode).id];
  const n = cat?.nodes?.[`mob:${mob}`];
  return a?.mobs?.spawn?.[mob] || (n?.fishingXp > 0 && a?.seaSeason?.[n.island || n.panorama]) || null;
}

// Закрыт ли способ наверняка. Добыча на месте (found, hunt) и рыбалка на «обычных» закрытых островах (Hub, The Barn, The Park…) — нет:
// это вещи Minecraft (листва, цветы, Milk Bucket), на своём острове они бывают тоже, справочник по вещам этого не знает
// (feature-facts.json → modeAccess.<режим>.vanilla). Особые места (Rift, Dwarven Mines, Crystal Hollows, Galatea) — наверняка
const SURE = (s, a) => !['found', 'hunt', 'fishing'].includes(s.kind) || !a?.vanilla?.islands?.includes(String(s.where || '').replace(/^island:/, ''));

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
  if (a.sources?.includes(s.kind === 'hunt' && s.method === 'kuudra' ? 'kuudra_chest' : s.kind)) return false;
  const w = s.where ? String(s.where) : '';
  if (s.kind === 'lore') { const pl = ACCESS.lore?.[w]; return !pl || !placeClosed(pl, gameMode); }
  if (s.kind === 'obtainment' && s.text) {
    // место — то, что названо первым
    let at = Infinity, place = null;
    for (const [k, pl] of Object.entries(ACCESS.obtainText || {})) { const i = k[0] === '$' ? -1 : s.text.indexOf(k); if (i >= 0 && i < at) { at = i; place = pl; } }
    if (place && placeClosed(place, gameMode)) return false;
    // вещь отдаёт сам NPC (Vincent, Jake), а до него в этом режиме не дойти
    if ((s.refs || []).some(r => r.kind === 'npc' && placeClosed(`npc:${String(r.id).toUpperCase()}_NPC`, gameMode, cat))) return false;
  }
  // магазин события — ещё и там, где стоит его NPC: Vargul и Frozen Alex Stranded к себе не зовёт (вики Stranded/NPCs), Einary — зовёт (strandedMenu)
  if (w.startsWith('event:')) return !placeClosed(w, gameMode) && !((s.kind === 'npc_shop' || s.kind === 'trade') && s.by && placeClosed(`npc:${s.by}`, gameMode, cat));
  if (w && cat?.nodes?.[`island:${w}`]) return !placeClosed(`island:${w}`, gameMode);
  // дроп с моба своего острова и охота на него: у моба вне открытых мест есть свой вариант режима (Zealot (Stranded)) со способом modes — он остаётся;
  // морских существ рыбалка Stranded ловит и на своём острове (вики Stranded, Fishing)
  if ((s.kind === 'drop' || s.kind === 'hunt') && s.by && !s.modes) {
    // моб обычного острова, который в режиме живёт и на своём острове (Stranded: Soul of the Alpha, Voidling Extremist — вики Stranded/Mobs)
    if (a.mobs?.ids?.includes(s.by)) return true;
    // босс Slayer: квест у Maddox (на Stranded — через Island NPCs), босс приходит туда, где игрок бьёт мобов (feature-facts slayers)
    const sk = slayerOfMob(s.by);
    if (sk && a.slayers?.ids?.includes(sk)) return true;
    const mob = cat?.nodes?.[`mob:${s.by}`], isl = mob?.island || mob?.panorama;
    // моб события (Griffin Burrows — только в Mythological Ritual): место — само событие
    const ev = (mob?.zones || []).map(z => ACCESS.zones?.[z]).find(Boolean);
    if (ev && placeClosed(ev, gameMode)) return false;
    // но не всех: морских существ Backwater Bayou и Galatea и существ Hotspot Stranded не ловит (feature-facts.json modeAccess.island.seaClosed)
    if (mob?.fishingXp > 0 && (mob.fishing?.areas || []).some(x => a.seaClosed?.areas?.includes(x))) return false;
    if (isl && mob.fishingXp > 0) return !a.seaClosed?.islands?.includes(isl);
    if (isl && cat.nodes[`island:${isl}`]) return !placeClosed(`island:${isl}`, gameMode);
  }
  if ((s.kind === 'npc_shop' || s.kind === 'trade') && s.by) {
    const npc = cat?.nodes?.[`npc:${s.by}`];
    if (npc?.island && !npc.strandedMenu) return !placeClosed(`island:${npc.island}`, gameMode);
  }
  return true;
}

/**
 * Насколько моб дропа «свой» для режима: 0 — моб самого режима (дроп со страниц Stranded вики, modes), 1 — моб обычного острова,
 * который живёт и на своём (modeAccess.<режим>.mobs), моб острова, куда режим и так пускает (Slime и Slimey Slime на Private Island —
 * вики Slime_(Private_Island), Stranded/Mobs), или босс Slayer, 2 — остальные. Без этого моб закрытого места с шансом
 * больше обгонял своего (Glacite Jewel: Glacite Caver из Glacite Mineshaft раньше Glacite Walker)
 * @param {{ nodes?: object }} [cat] справочник — для острова моба (без него моб своего острова считается чужим)
 */
export function nativeRank(s, gameMode, cat) {
  if (s?.modes) return 0;
  const a = ACCESS[profileMode(gameMode).id], sk = s?.by ? slayerOfMob(s.by) : null;
  // морские существа с местом «Private Island» — существа событий (Spooky Festival, Fishing Festival): не «свои», их место не остров
  const n = cat?.nodes?.[`mob:${s?.by}`], home = n && !n.fishing && !(n.fishingXp > 0) && a?.islands?.includes(n.island || n.panorama);
  return a?.mobs?.ids?.includes(s?.by) || (sk && a?.slayers?.ids?.includes(sk)) || home ? 1 : 2;
}

/**
 * Насколько моб «сам приходит» в режиме (feature-facts modeAccess.<режим>.mobs, вики Stranded/Mobs): 0 — появляется сам,
 * 1 — только вместо другого моба (Rain Slime — вместо Slime в дождь), 2 — только на поставленном блоке или из яйца
 * (Emerald Slime — на Block of Emerald). При равном шансе «где взять» называет первым того, кто приходит сам.
 */
export function spawnCost(mob, gameMode) {
  const m = ACCESS[profileMode(gameMode).id]?.mobs;
  return m?.placed?.includes(mob) ? 2 : m?.instead?.includes(mob) ? 1 : 0;
}

/** Способ из фактов справочника (stage-facts how), который сборка ставит вещи без других способов: Megalodon Epic, Guardian Common */
export function factWay(id, cat) {
  return (cat?.items?.[catKey(id, cat)]?.sources || []).map(sid => cat.sources?.[sid]).find(s => s?.kind === 'obtainment' && s.from === 'facts') || null;
}

/** Сколько Emerald надо обменять с жителем Stranded, чтобы он дорос до уровня (вики Stranded#Villager_Leveling), или null */
export function villagerLevelEmeralds(level, gameMode = 'island') {
  return ACCESS[profileMode(gameMode).id]?.villagerTrades?.levelEmeralds?.[level] ?? null;
}

/**
 * Способы режима, в которых справочник сам не уверен (s.unsure: питомец редкостью выше Common со страниц мобов Stranded,
 * а с 0.28 он падает только Common — pet-facts.json commonOnly): sourcesFor не считает их открытыми, «где взять» называет с оговоркой.
 * У Common такого питомца — те же способы его редкостей выше: с тех мобов с 0.28, вероятно, падает Common, но это не проверено
 */
export function doubtful(id0, cat, gameMode) {
  const m = profileMode(gameMode), id = catKey(id0, cat);
  const of = k => (cat?.items?.[k]?.sources || []).map(sid => cat.sources[sid]).filter(s => s?.unsure && (!s.modes || s.modes.includes(m.id)));
  const own = of(id), [pet, r] = String(id).split(';');
  return own.length || r !== '0' ? own : [1, 2, 3, 4, 5].flatMap(x => of(`${pet};${x}`));
}

/** Способы получения, которые не зависят от рынка игроков (Bazaar, аукцион, обмен) */
export const OWN_SOURCES = new Set(['craft', 'forge', 'npc_shop', 'trade', 'drop', 'kat', 'fishing', 'lore', 'anvil', 'dungeon_chest', 'boss_collection', 'found', 'kuudra_chest', 'event', 'prestige', 'obtainment', 'mutation', 'hunt', 'fusion', 'brew', 'salvage']);

/**
 * Способы получения вещи, доступные в режиме профиля.
 * @param {string} id
 * @param {{ items: object, sources: object }} cat
 * @param {string} [gameMode] game_mode профиля: undefined/'normal', 'ironman', 'island' (Stranded), 'bingo'
 * @returns {{ mode: string, market: boolean, sources: object[], closed: number, unsure: number, obtainable: boolean }}
 *   unsure — сколько из закрытых способов отпало не наверняка (добыча на чужом острове, способ с пометкой unsure)
 */
export function sourcesFor(id0, cat, gameMode, seen = new Set()) {
  const m = profileMode(gameMode);
  const id = catKey(id0, cat);
  const card = cat?.items?.[id]; // справочник ещё не загружен — способов не знаем
  if (!card) return { mode: m.id, market: m.market, sources: [], closed: 0, unsure: 0, obtainable: false };
  // modes у способа — только эти режимы (дроп мобов Stranded: modes ['island'])
  const own = (card.sources || []).map(sid => cat.sources[sid]).filter(s => s && (m.market || OWN_SOURCES.has(s.kind)) && (!s.modes || s.modes.includes(m.id)));
  // Kat поднимает редкость питомца, который уже есть: без рынка способ открыт, только если в режиме добыть сам питомец редкостью ниже
  // (Spirit Pet на Stranded: Epic — только из Dungeons, значит и Legendary у Kat не получить)
  seen.add(id);
  // питомец ниже закрыт не наверняка (unsure) — и ступень Kat от него закрыта не наверняка
  const below = new Map();
  const katOk = s => {
    if (m.market || !s.inputs?.[0]?.id) return true;
    if (seen.has(s.inputs[0].id)) return false;
    const g = sourcesFor(s.inputs[0].id, cat, m.id, seen);
    below.set(s, g);
    return g.sources.length > 0;
  };
  // способ, в котором справочник сам не уверен (s.unsure: питомец редкостью выше Common со страниц Stranded — с 0.28 питомцы падают
  // Common, catalog/build.js), открытым не считается, но и «не добыть» по нему не скажешь — он в unsure
  const sources = own.filter(s => !s.unsure && sourceOpen(s, cat, m.id) && (s.kind !== 'kat' || katOk(s)));
  const shut = own.filter(s => !sources.includes(s));
  // своя добыча режима по фактам (коллекции Stranded по вики): способ «на своём острове», которого в источниках справочника нет
  const ow = ownWay(id, m.id, cat);
  if (ow) sources.push({ id: `own:${id}`, kind: 'found', output: id, count: 1, where: 'dynamic', modes: [m.id], from: 'facts', own: ow });
  // В обычном профиле вещь можно ещё и купить, если её разрешено продавать на аукционе или Bazaar
  const buyable = m.market && !card.flags?.soulbound && !card.flags?.noAuction;
  // closed — сколько способов отпало из-за места (Stranded: Forge, сундуки Dungeons, NPC других островов);
  // unsure — из них отпавших не наверняка (добыча и рыбалка на чужом острове): «не добыть» по ним не скажешь
  // Common питомца, чья редкость выше по вики Stranded падает с мобов своего острова (doubtful), — тоже не «не добыть»
  const doubt = !sources.length && !m.market && /;0$/.test(id) && doubtful(id, cat, m.id).length ? 1 : 0;
  return { mode: m.id, market: m.market, sources, closed: shut.length, unsure: shut.filter(s => s.unsure || !SURE(s, ACCESS[m.id]) || below.get(s)?.unsure > 0).length + doubt, obtainable: sources.length > 0 || buyable };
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
    // способов справочник не знает — это не «не добыть»; способ закрыт не наверняка (unsure: добыча на чужом острове из вещей Minecraft,
    // питомец 0.28 со страниц Stranded) — тоже
    if (!ways.get(id).length && (!(got.closed > 0) || got.unsure > 0)) open.add(id);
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
const EVENT_ID = { traveling_zoo: 'Traveling Zoo', spooky_festival: 'Spooky Festival', spooky: 'Spooky Festival', grand_feast: 'Grand Feast', hoppity: "Hoppity's Hunt", fishing_festival: 'Fishing Festival', mining_fiesta: 'Mining Fiesta', diana: 'Mythological Ritual', jerry: 'Season of Jerry', winter: 'Season of Jerry',
  new_year_celebration: 'New Year Celebration', jerry_workshop: "Jerry's Workshop", season_of_jerry: 'Season of Jerry', december: 'December', stock_exchange: 'Stock Exchange у мэра Diaz', great_spook: 'Great Spook' };
/** Название события по id справочника (where event:*) */
export const eventName = id => EVENT_ID[id] || String(id).replace(/_/g, ' ').replace(/(^| )\w/g, c => c.toUpperCase());
/** Подпись «когда это бывает»: «только в Spooky Festival» */
export const onlyIn = id => (id === 'december' ? 'только в реальном декабре' : tx`только в ${eventName(id)}`);
/**
 * @param {object} s способ получения из справочника
 * @returns {string|null} название события, вне которого способ не работает
 */
export function eventOf(s) {
  if (!s) return null;
  // Dark Auction и Jacob's Contest идут каждый час-два: это расписание, а не событие, которого ждут неделями
  const often = id => /^(dark_auction|jacob)/.test(id);
  if (String(s.where || '').startsWith('event:')) return often(s.where.slice(6)) ? null : eventName(s.where.slice(6));
  const ref = (s.refs || []).find(r => r.kind === 'event' && !often(String(r.id)));
  if (ref) return eventName(ref.id);
  const t = `${s.text || ''} ${s.condition || ''}`;
  for (const [re, name] of EVENT_TEXT) if (re.test(t)) return name;
  return null;
}
