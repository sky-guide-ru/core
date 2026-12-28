// Пошаговое получение предмета: у какого NPC и где купить, что нужно открыть, из чего крафтить
// (дерево ингредиентов с живыми ценами и тем, где взять каждый), с кого выбить и с каким шансом.
// Чистая функция над базой NEU: buildObtainGuide(id, ctx) → { wiki, methods[], cheapest }.
//
// ctx: {
//   items: Map<id, Item>        — server/neu.js neu.items (разобранные предметы NEU),
//   constants: object           — neu.constants (islands.json для названий островов и варпов),
//   buy(id) → { price, market: 'bazaar'|'ah', count?, order? } | null — цена покупки сейчас,
//   member?: Member             — профиль выбранного игрока (проверка требований),
//   collections?: Map           — пороги коллекций (market/requirements.js collectionsByName),
//   noMarket?: boolean          — профиль без рынка (Ironman, Stranded, Bingo): без Bazaar и аукциона,
//   darkAuction?: boolean       — Dark Auction доступен (обычный и Ironman; у Stranded и Bingo нет). Без него: !noMarket,
//   now?: number                — момент «сейчас» (мс) для ивентовых NPC, по умолчанию Date.now(),
// }

import fs from 'node:fs';
import { ISLANDS, fmtCoins, fmtDuration, recipeReq, recipeText } from '../items-ru/lib/glossary.js';
import { checkCrafttext, fixCrafttext, roman } from '../market/requirements.js';
import { RIFT_COLLECTIONS, riftCollectionByName } from '../rift/collections.js';
import { englishName } from '../names.js';
import { SLAYER_COST, SLAYER_INFO, MASTER_REQ } from '../guides/combat/data.js';
import { collTier } from '../collections/index.js';
import { tx, messageOf, remember } from '../../i18n/msg.js';
import { darkAuctionOf } from '../catalog/auctions.js';
import { ownedPool, takeOwned } from '../lib/owned.js';
import { gemCrystal, crystalFound } from '../guides/crystals.js';
import { npcEvent, waitText } from '../lib/npc-fixes.js';
import { offerTerms, shopCost, strandedEvent } from '../catalog/shops.js';
import { eventWindow, WORKSHOP_OPEN } from '../calendar/events.js';
import { buildArmorSet } from './armor-set.js';
import { chestNote, BOSS_FLOOR } from '../catalog/sources/neu.js';
import { SLAYER_KEY_BY_BOSS, SLAYER_GUIDE_BY_KEY } from '../catalog/bosses.js';
import { indexFromCatalog, chanceRu, chanceNum, mainDrop } from '../catalog/obtain-index.js';
import { dropRemoved, katCost, isRepair } from '../catalog/neu-fixes.js';
import { getCatalog } from '../plan/catalog-link.js';
import { placeClosed, npcMenu, sourcesFor, eventName, onlyIn, sourceOpen, spawnOf, villagerLevelEmeralds } from '../catalog/modes.js';
import { obtainHint } from '../lib/npc-shop.js';
import { profileMode } from '../lib/profile-mode.js';
import { wikiDropAmount, dropAmount } from '../catalog/drop-counts.js';
import { lootKind } from '../catalog/ids.js';
export { wikiDropAmount, dropAmount }; // количество по вики лежит в справочнике (catalog/drop-counts.js)

// «[Lvl {LVL}] Bee» → «Bee»: шаблон уровня из названий питомцев NEU не показываем
// редкость питомца по номеру после «;» в ID NEU (BEE;3 → Epic)
const PET_RARITY = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic'];
const strip = s => String(s || '').replace(/§./g, '').replace(/^\[Lvl \{LVL\}\]\s*/, '').trim();
const SLOTS = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3'];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export const WIKI_BASE = 'https://hypixelskyblock.minecraft.wiki';

/** "ENCHANTED_DIAMOND:32" / "SKYBLOCK_COIN:8.0" → { id, count } */
export function parseCount(s) {
  const str = String(s || '');
  const i = str.lastIndexOf(':');
  if (i <= 0) return { id: str, count: 1 };
  const n = Number(str.slice(i + 1));
  return Number.isFinite(n) ? { id: str.slice(0, i), count: n } : { id: str, count: 1 };
}

// Валюты в магазинах NPC: как называется и откуда берётся
const CURRENCY = {
  SKYBLOCK_COIN: { ru: 'монет', coins: true },
  SKYBLOCK_BIT: { ru: 'Bits', how: 'Bits начисляются, пока активен Booster Cookie; тратятся в Community Shop у Elizabeth (Hub)' },
  SKYBLOCK_BITS: { ru: 'Bits', how: 'Bits начисляются, пока активен Booster Cookie; тратятся в Community Shop у Elizabeth (Hub)' },
  SKYBLOCK_COPPER: { ru: 'Brass', how: 'Brass дают посетители Garden (Visitors) за выполненные заказы' },
  SKYBLOCK_MOTE: { ru: 'Motes', how: 'Motes — валюта Rift: за мобов, продажу предметов и задания в Rift' },
  SKYBLOCK_PELT: { ru: 'Pelts', how: 'Pelts дают за охоту на животных по заданиям Trevor в Mushroom Desert' },
  SKYBLOCK_NORTH_STAR: { ru: 'North Stars', how: 'North Stars иногда лежат в подарках: White Gift — 10% (1 шт.), Green Gift — 30% (1–3), Red Gift — 50% (1–5); их получают оба: и кто подарил, и кто открыл' },
  SKYBLOCK_GEMS: { ru: 'SkyBlock Gems', how: 'SkyBlock Gems покупаются за реальные деньги в магазине Hypixel' },
  SKYBLOCK_BINGO_POINT: { ru: 'Bingo Points', how: 'Bingo Points дают за цели в профиле Bingo; тратят их у NPC Bingo в Hub' },
};
CURRENCY.SKYBLOCK_GEM = CURRENCY.SKYBLOCK_GEMS; // так её зовут лавки NEU
// у прочих валют (Carnival Token, Kernel, Silver Medal…) имя — из справочника
const currencyOf = id => CURRENCY[id] || (/^SKYBLOCK_/.test(id) ? { ru: getCatalog()?.items?.[id]?.name || id.replace(/^SKYBLOCK_/, '').toLowerCase().replace(/_/g, ' ') } : null);

// ---------- индексы по базе NEU (строятся один раз на загрузку базы) ----------
const cache = new WeakMap();
/** Индекс способов получения: из справочника, если он подключён (setCatalog), иначе из сырой базы NEU (тесты на мини-наборах) */
export const obtainIndex = items => indexFromCatalog(getCatalog()) || indexNeu(items);
export function indexNeu(items) {
  if (cache.has(items)) return cache.get(items);
  const idx = { craft: new Map(), forge: new Map(), npc: new Map(), drops: new Map(), kat: new Map(), trade: new Map() };
  const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  const grid = r => {
    const cnt = new Map();
    for (const k of SLOTS) if (r[k]) { const c = parseCount(r[k]); cnt.set(c.id, (cnt.get(c.id) || 0) + c.count); }
    return [...cnt].map(([id, count]) => ({ id, count }));
  };
  for (const it of items.values()) {
    const crafts = [];
    if (it.recipe) crafts.push({ ...it.recipe, type: 'crafting' });
    for (const r of it.recipes || []) {
      if (r.type === 'crafting') crafts.push(r);
      else if (r.type === 'forge') push(idx.forge, r.overrideOutputId || it.id, { inputs: (r.inputs || []).map(parseCount), duration: r.duration || 0, count: r.count || 1, crafttext: it.crafttext });
      else if (r.type === 'npc_shop') {
        const res = parseCount(r.result);
        push(idx.npc, res.id, { npc: it.id, count: res.count || 1, cost: shopCost(res.id, it.id, (r.cost || []).map(parseCount)) });
      } else if (r.type === 'drops') {
        for (const d of [...(r.drops || []), ...(r.drops || []).flatMap(x => x.alternatives || [])]) {
          const did = parseCount(d.id).id;
          // дропа больше нет в игре, а NEU его держит (справочник, drop-facts removed): Megalodon с 0.28 не падает с Tiger Shark
          if (dropRemoved(did, it.id)) continue;
          push(idx.drops, did, { mob: it.id, name: strip(r.name) || it.name, level: r.level || null, chance: chanceRu(d.chance), panorama: r.panorama || null, coins: r.coins || 0, amount: dropAmount(d) || wikiDropAmount(it, items.get(did)?.name), chest: chestNote(d.extra)?.chest || (BOSS_FLOOR[it.id] >= 5 && chestNote(d.extra) ? 'Bedrock Chest' : null) });
        }
      } else if (r.type === 'katgrade') {
        // цена у Kat по вики, где NEU отстаёт (справочник, pet-facts katCosts) — та же, что у способа Kat в справочнике
        const k = katCost(r.output, { coins: r.coins || 0, items: (r.items || []).map(parseCount), duration: r.time || 0 });
        push(idx.kat, r.output, { input: parseCount(r.input).id, coins: k.coins, time: k.duration, items: k.items });
      }
      else if (r.type === 'trade') {
        const res = parseCount(r.result);
        push(idx.trade, res.id, { npc: /_NPC$/.test(it.id) ? it.id : null, cost: [parseCount(r.cost)], count: res.count || 1 });
      }
    }
    const seen = new Set(), repair = r => isRepair(r.overrideOutputId || it.id, grid(r));
    for (const r of [...crafts.filter(r => !repair(r)), ...crafts.filter(repair)]) {
      const out = r.overrideOutputId || it.id;
      const inputs = grid(r);
      const key = out + JSON.stringify(inputs);
      if (seen.has(key)) continue;
      seen.add(key);
      push(idx.craft, out, { inputs, count: r.count || 1, grid: r, crafttext: out === it.id ? recipeText(it) : '', slayerReq: out === it.id ? it.slayer_req : null });
    }
  }
  cache.set(items, idx);
  return idx;
}

// ---------- места ----------
export function islandRu(key, constants) {
  if (!key) return null;
  return ISLANDS[key] || constants?.islands?.area_names?.[key] || key;
}

/** Ближайший варп к точке на острове: { warp, dist } */
export function nearestWarp(island, x, z, constants, opts = {}) {
  // /warp carnival работает только во время Carnival: к остальным NPC через него не ведём
  const warps = (constants?.islands?.island_warps || []).filter(w => w.mode === island && (w.warp !== 'carnival' || opts.carnival));
  if (island === 'hub') warps.unshift({ warp: 'hub', x: -3, z: -70 }); // точка появления в Hub
  let best = null;
  for (const w of warps) {
    const d = x == null ? 0 : Math.hypot(w.x - x, w.z - z);
    if (!best || d < best.dist) best = { warp: w.warp, dist: Math.round(d) };
  }
  return best;
}

// Основной телепорт острова (варпы из NEU islands.json + /warp hub и /warp garden)
const MAIN_WARP = { hub: 'hub', combat_1: 'spider', combat_3: 'end', crimson_isle: 'nether', mining_1: 'gold', mining_2: 'deep', mining_3: 'mines', farming_1: 'barn', foraging_1: 'park', dungeon_hub: 'dungeon_hub', garden: 'garden' };

// Сезонные и особые места: когда туда вообще можно попасть
const ISLAND_NOTE = {
  winter: WORKSHOP_OPEN,
  rift: 'В Rift попадают через портал в Wizard Tower в Hub (нужен Rift-доступ).',
  dungeon: 'Это данж: заходи через Dungeon Hub (/warp dungeon_hub), группу собирают в Party Finder.',
  kuudra: 'Kuudra — босс-бой на Crimson Isle, заходят у NPC Elle в Dragontail.',
  dynamic: 'Встречается на личном острове и в обычных местах обитания этого моба.',
};

// ---------- контекст источника дропа: этаж данжа, тир слеера, Sea Creature, ивент ----------
const DUNGEON_BOSS = BOSS_FLOOR; // босс этажа Catacombs → этаж (справочник)
const SLAYER_BOSS = SLAYER_KEY_BY_BOSS;
const SLAYER_GUIDE = SLAYER_GUIDE_BY_KEY;
const DIANA = /^(MINOS_|MINOTAUR_|GAIA_CONSTRUCT_|SIAMESE_LYNXES_|HARPY_|SPHINX_|STRANDED_NYMPH_|CRETAN_BULL_|MANTICORE_|KING_MINOS_)/;
const SPOOKY = /^(HEADLESS_HORSEMAN|TRICK_OR_TREATER|WITHER_GOURD|PHANTOM_SPIRIT|SCARY_JERRY|CRAZY_WITCH|WRAITH)_/;
const DRAGONS = /_ENDER_DRAGON_BOSS$/;
const JERRY = /^(GREEN|BLUE|PURPLE|GOLDEN)_JERRY_CREATURE$/;

// Источники дропа, которые не мобы (catalog/ids.js lootKind): что с ними делают и чем считают попытки. Вики: Tree Gift, Frozen Corpses, Gifts
const LOOT = {
  tree: { how: 'Tree Gift дают за дерево, срубленное целиком, если твоя доля рубки — от 10%. С 20% наград в полтора раза больше, с 33% — вдвое.', act: n => tx`Руби деревья, за каждое дают ${n}`, one: 'одно дерево', many: ['дерево', 'дерева', 'деревьев'], from: n => tx`Получить из ${n}` },
  corpse: { act: n => tx`Открывай ${n}`, one: 'один труп', many: ['труп', 'трупа', 'трупов'], from: n => tx`Достать из ${n}` },
  gift: { how: 'Подарок ставят другому игроку (правый клик по нему), он открывает, а награду получают оба.', act: n => tx`Дари ${n} другим игрокам`, one: 'один подарок', many: ['подарок', 'подарка', 'подарков'], from: n => tx`Достать из ${n}` },
};

/**
 * Что это за источник и что нужно, чтобы до него добраться: босс этажа, Slayer, событие, морское существо.
 * @param {{ maddox?: string|null }} [opt] maddox — профиль Stranded: Maddox зовут через Island NPCs с этим условием (npc-facts strandedMenu),
 *   квест и босс — на своём острове (вики Stranded: «place down… Maddox the Slayer, to make their respective content available»)
 * @returns {{ how: string, req?: string, ok?: boolean|null, guide?: string, event?: string }}
 */
export function mobContext(mobId, name, member, opt = {}) {
  let m;
  const isMaster = /Master Mode/i.test(name || '');
  if (DUNGEON_BOSS[mobId]) {
    const f = DUNGEON_BOSS[mobId];
    const floor = isMaster ? tx`M${f}` : tx`F${f}`;
    const out = { how: tx`Босс этажа ${floor} в Catacombs${isMaster ? ' (Master Mode — усложнённые этажи)' : ''}. Предмет лежит в сундуках награды после победы над боссом (чем выше оценка рана, тем лучше сундуки).`, guide: 'dungeons' };
    const d = member?.dungeons;
    if (isMaster) {
      // Master Mode открывается после F7, каждый следующий M — после предыдущего; плюс уровень Catacombs
      out.req = tx`Catacombs ${MASTER_REQ[f]} и пройденный ${f === 1 ? 'F7 — без него Master Mode закрыт' : tx`M${f - 1}`}`;
      if (d) {
        const lvl = d.catacombs?.level || 0;
        const prev = f === 1 ? Number(d.floors?.['7'] || 0) : Number(d.masterFloors?.[String(f - 1)] || 0);
        out.ok = lvl >= MASTER_REQ[f] && prev > 0;
        out.have = tx`у тебя Catacombs ${lvl}${prev > 0 ? '' : tx`, ${f === 1 ? 'F7' : tx`M${f - 1}`} ещё не пройден`}`;
      }
    } else {
      out.req = f > 1 ? tx`победа на F${f - 1}` : 'пройти Entrance';
      if (d) {
        const done = Number(d.floors?.[String(f)] || 0), prev = Number(d.floors?.[String(f - 1)] || 0);
        out.ok = done > 0 || prev > 0;
        out.have = done > 0 ? tx`ты проходил ${floor} ${done} раз` : prev > 0 ? tx`F${f - 1} пройден — ${floor} открыт` : tx`F${f - 1} ещё не пройден`;
      }
    }
    return out;
  }
  if ((m = /^(.+)_(\d)_BOSS$/.exec(mobId)) && SLAYER_BOSS[m[1]]) {
    const key = SLAYER_BOSS[m[1]], tier = Number(m[2]);
    const info = SLAYER_INFO[key] || {};
    const costs = SLAYER_COST[key] || SLAYER_COST.default;
    const cost = costs[tier - 1];
    const cur = key === 'vampire' ? 'Motes' : 'монет';
    const out = {
      how: opt.maddox && key !== 'vampire'
        ? tx`Slayer-босс ${info.title || name} ${ROMAN[tier]}: квест берут у Maddox the Slayer (SkyBlock Menu → Island NPCs, условие: ${opt.maddox})${cost ? tx`, квест стоит ${fmtCoins(cost)} ${cur}` : ''}. Где бить: свой остров.`
        : tx`Slayer-босс ${info.title || name} ${ROMAN[tier]}: квест берут ${key === 'vampire' ? 'у Maddox the Slayer в Rift (Stillgore Château)' : 'у Maddox the Slayer (Hub, или по Maddox Batphone)'}${cost ? tx`, квест стоит ${fmtCoins(cost)} ${cur}` : ''}. Где бить: ${info.where || 'по месту обитания босса'}.`,
      guide: SLAYER_GUIDE[key],
    };
    const unlock = info.unlock && !/сразу/.test(info.unlock) ? info.unlock.replace(/^Нужен /, '') : null;
    const parts = [unlock, key === 'zombie' && tier === 5 ? 'Zombie Slayer 7' : null].filter(Boolean);
    if (parts.length) out.req = parts.join(', ');
    const sl = member?.slayers?.[key];
    if (sl) out.have = tx`у тебя ${info.ru ? tx`слеер «${info.ru}»` : key} ${sl.level || 0} ур.`;
    if (member && key === 'zombie' && tier === 5) out.ok = (sl?.level || 0) >= 7;
    return out;
  }
  if (DRAGONS.test(mobId)) return { how: 'Дракон Энда: призывается на Dragon\'s Nest в The End, когда игроки кладут 8 Summoning Eye в алтарь. Награда зависит от вклада в урон.' };
  if (DIANA.test(mobId)) return { how: 'Моб Mythological Ritual: появляется из грифоновых нор (Griffin Burrow), которые ищут с Ancestral Spade.', event: 'Только пока мэр — Diana (ивент Mythological Ritual).' };
  if (SPOOKY.test(mobId)) return { how: 'Моб Spooky Festival.', event: 'Только во время Spooky Festival (осень SkyBlock).' };
  if (JERRY.test(mobId)) return { how: 'Jerry, который выпрыгивает из удочки или кирки.', event: 'Только при мэре Jerry (перк Jerrypocalypse).' };
  const when = getCatalog()?.nodes?.[`mob:${mobId}`]?.event; // акулы, существа Spooky Festival: справочник, mob-facts.json
  if (/_SC$/.test(mobId)) return when ? { how: 'Sea Creature: ловится удочкой в воде.', event: tx`Только ${when}.` } : { how: 'Sea Creature: ловится удочкой в этой локации.' };
  const loot = lootKind(mobId);
  if (loot) return { how: loot === 'corpse' ? (/LAPIS/.test(mobId) ? 'Лежит в Glacite Mineshaft, открывается без ключа.' : 'Лежит в Glacite Mineshaft, открывается своим ключом, ключ тратится.') : LOOT[loot].how };
  if (/_MINIBOSS$/.test(mobId)) return { how: 'Мини-босс.' };
  return { how: '' };
}

const fmtNum = n => Number(n).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
/** «×25», «×20–35» */
export const amountRu = a => a ? tx`×${a.min === a.max ? fmtNum(a.min) : tx`${fmtNum(a.min)}–${fmtNum(a.max)}`}` : '';
/** «×20–35 · шанс 100%» */
// одной строкой tx, а не склейкой: склейку английская версия не находит по ключу («×1 · шанс 5%» в «Where to get»)
export const dropLabel = (amount, chance) => {
  const a = amountRu(amount);
  return a && chance ? tx`${a} · шанс ${chance}` : a || (chance ? tx`шанс ${chance}` : '');
};

const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c; };


// ---------- режим профиля: куда пускает (справочник, catalog/modes.js) ----------
// Stranded живёт на своём острове: NPC других островов — только через SkyBlock Menu → Island NPCs, The Forge закрыт
const onIsland = mode => !!mode && profileMode(mode.gm).id === 'island';
const modeOf = ctx => { const gm = ctx.member?.gameMode; const cat = gm ? getCatalog() : null; return cat?.nodes ? { gm, cat } : null; };
const npcOpen = (npc, ctx) => { const m = modeOf(ctx); return !m || !placeClosed(`npc:${npc}`, m.gm, m.cat); };
const npcMenuOf = (npc, ctx) => { const m = modeOf(ctx); return m ? npcMenu(npc, m.gm, m.cat) : null; };
const forgeClosed = ctx => { const m = modeOf(ctx); return !!m && placeClosed('feature:forge', m.gm, m.cat); };
const npcName = (npc, ctx) => ctx.items.get(npc)?.name?.replace(/\s*\(NPC\)$/, '') || npc;
/**
 * NPC стоит не всегда: событие из справочника (catalog/shops.js: Oringo — Traveling Zoo; у вещи бывает своё: Gift Talisman у Einary —
 * только в декабре) или, если справочник его не знает, таблица ивентов (lib/npc-fixes.js) и строка «Only appears…» из NEU.
 * active — на месте ли он сейчас, когда это видно по календарю.
 * @returns {{ text: string, short?: string, active?: boolean, when?: string, wait?: string } | null}  wait — сколько ждать, если сейчас его нет
 */
export function npcWhen(npc, ctx, item = null) {
  const t = offerTerms(item, npc, getCatalog()?.nodes?.[`npc:${npc}`]);
  if (!t.event) return npcEvent(npc, ctx.items.get(npc)?.lore, ctx.now);
  // на Stranded его ещё и зовут не всегда (Einary — только в Season of Jerry): срок — по этому событию
  const now = ctx.now || Date.now(), called = npcMenuOf(npc, ctx) != null && strandedEvent(npc), w = called ? eventWindow(called, now) : eventWindow(t.event, now, t.around);
  return {
    text: t.condition ? tx`Продаёт не всегда: ${t.condition}.` : tx`Стоит не всегда — только во время ${eventName(t.event)}.`, short: onlyIn(t.event),
    ...(w ? { active: w.open, when: w.open ? tx`Сейчас продаёт, осталось примерно ${waitText(w.until - now)}.` : tx`Следующий раз — примерно через ${waitText(w.at - now)}.`, ...(w.open ? {} : { wait: waitText(w.at - now) }) } : {}),
  };
}
// «NPC Bea (Hub)»; на Stranded у NPC из Island NPCs — как его позвать
function npcLabel(npc, ctx) {
  const menu = npcMenuOf(npc, ctx), it = ctx.items.get(npc);
  if (menu) return tx`NPC ${npcName(npc, ctx)} (SkyBlock Menu → Island NPCs, условие: ${menu})`;
  return tx`NPC ${npcName(npc, ctx)}${it?.island ? tx` (${islandRu(it.island, ctx.constants)})` : ''}`;
}

// ---------- дерево ингредиентов ----------
/** Рецепт из самой себя (White Wool = Bone Meal + White Wool — покраска в NEU) или починка (Broken Piggy Bank): не способ получить вещь */
export const selfRecipe = (id, r) => r.inputs.some(x => x.id === id) || isRepair(id, r.inputs);

/** Рецепт «разобрать обратно»: одна вещь даёт несколько (Block of Coal → 9 Coal), а сама делается из того, что даёт */
export function uncraft(idx, id, r) {
  return r.inputs.length === 1 && (r.count || 1) > 1 && (idx.craft.get(r.inputs[0].id) || []).some(q => q.inputs.some(c => c.id === id));
}

/**
 * Самый дешёвый способ получить count штук: купить, взять у NPC за монеты или скрафтить.
 * @returns {Node} { id, name, count, unit, total, via, viaRu, children?, alt? }
 */
export function costTree(id, count, ctx, depth = 0, seen = new Set(), budget = { n: 0 }) {
  const { items } = ctx;
  const idx = obtainIndex(items);
  const name = englishName(id, items);
  const node = { id, name, count, unit: null, total: null, via: 'none', viaRu: '' };
  budget.n++;
  // «есть X / нужно Y»: сколько уже есть у игрока — инвентарь, рюкзаки, эндер-сундук, гардероб, мешки, питомцы
  // (ctx.stock — общий запас на всё дерево способа, lib/owned.js ownedPool)
  const { have, where } = takeOwned(ctx.stock, id, count);
  const need = count - have;
  const cur = currencyOf(id);
  if (cur) {
    if (cur.coins) Object.assign(node, { name: 'Монеты', unit: 1, total: count, via: 'coins', viaRu: 'монеты' });
    else Object.assign(node, { via: 'currency', viaRu: cur.how || cur.ru, name: cur.ru });
    return node;
  }
  // Gemstone Crystal — не предмет, а отметка в профиле: найден или нет, и где искать
  const gc = gemCrystal(id);
  if (gc) {
    const found = crystalFound(ctx.member, gc.key);
    return Object.assign(node, { via: 'none', crystal: { found }, viaRu: found === true ? 'кристалл найден' : found === false ? tx`кристалл не найден · ${gc.where}` : gc.where });
  }
  const opts = [];
  const mk = ctx.buy(id);
  if (mk?.price) opts.push({ via: mk.market, unit: mk.price, viaRu: mk.market === 'bazaar' ? 'Bazaar' : 'аукцион' });
  // NPC, к которому режим профиля не пускает (Stranded: другие острова, кроме Island NPCs), не предлагаем
  const npcs = (idx.npc.get(id) || []).filter(o => npcOpen(o.npc, ctx));
  const npcCoin = npcs.filter(o => o.cost.length && o.cost.every(c => c.id === 'SKYBLOCK_COIN'));
  for (const o of npcCoin) {
    opts.push({ via: 'npc', unit: o.cost.reduce((s, c) => s + c.count, 0) / (o.count || 1), viaRu: npcLabel(o.npc, ctx), npc: o.npc, req: o.req || null });
  }
  // без рынка «разобрать» блок обратно (Coal из Block of Coal) — не способ: блок делают из этих же вещей. С рынком это бывает
  // дешевле (купить блок и разобрать), поэтому там рецепт остаётся. Рецепт из самой себя (White Wool) — не способ нигде
  const recipes = (idx.craft.get(id) || []).filter(r => !selfRecipe(id, r));
  const recipe = (ctx.noMarket ? recipes.find(r => !uncraft(idx, id, r)) : recipes[0]) || null;
  let craft = null;
  if (recipe && depth < 3 && !seen.has(id) && budget.n < 160) {
    const s2 = new Set(seen).add(id);
    // ингредиенты — только на то, чего не хватает (если всё есть в запасах, считаем цену за штуку на 1 крафт)
    const times = Math.max(1, Math.ceil((need || 0) / (recipe.count || 1)));
    const keepStock = ctx.stock;
    if (!need) ctx.stock = null; // всё есть — запасы на ингредиенты не тратим
    const children = recipe.inputs.map(c => costTree(c.id, c.count * times, ctx, depth + 1, s2, budget));
    const priced = children.every(c => c.total != null);
    const sum = children.reduce((s, c) => s + (c.total || 0), 0);
    ctx.stock = keepStock;
    craft = { via: 'craft', unit: priced ? sum / (times * (recipe.count || 1)) : null, viaRu: 'крафт', children: need ? children : null, partial: !priced, crafttext: fixCrafttext(recipe.crafttext, name, ctx.collections) };
  }
  const priced = opts.filter(o => o.unit != null).sort((a, b) => a.unit - b.unit);
  let best = priced[0] || null;
  if (craft && craft.unit != null && (!best || craft.unit < best.unit * 0.97)) best = craft;
  if (!best && craft) best = craft; // цены нет, но рецепт есть — покажем, из чего собирать
  if (best) {
    Object.assign(node, { via: best.via, viaRu: best.viaRu, unit: best.unit, total: best.unit != null ? best.unit * count : null });
    if (best.npc) node.npc = best.npc;
    if (best.req) node.reqRu = shopReqRu(best.req); // условие покупки у NPC (веха магазина, Bingo Rank — справочник, shop-facts.json)
    if (best === craft) { node.children = craft.children; if (craft.partial) node.partial = true; if (craft.crafttext) node.reqRu = reqRu(craft.crafttext); }
    // альтернатива, если крафт заметно дешевле или дороже покупки
    if (best !== craft && craft?.unit != null) node.alt = { via: 'craft', unit: craft.unit, viaRu: 'скрафтить' };
    else if (best === craft && priced[0]) node.alt = { via: priced[0].via, unit: priced[0].unit, viaRu: priced[0].viaRu };
  } else {
    // ни рынка, ни рецепта: подсказываем лучший источник
    const drop = bestDrop(id, idx);
    const npcAny = npcs[0];
    const rift = RIFT_COLLECTIONS[id];
    // Stranded: дроп NEU часто с острова, куда не попасть (Vanguard Corpse в Glacite Mineshaft, Nest Endermite в The End), — где взять по справочнику с режимом:
    // коллекция, мобы и жители своего острова или «не добыть» (lib/npc-shop.js obtainHint). Чего справочник с режимом не знает,
    // то и NEU не подскажет: его дроп — с мобов закрытых островов; прочее — как у всех
    // Без рынка, когда нет ни дропа, ни Forge, — та же подсказка справочника (Divan Fragment — награда за заход в Crystal Nucleus)
    const m = !rift && !npcAny ? modeOf(ctx) : null, bare = m && !drop && !idx.forge.get(id);
    const h = m && (onIsland(m) || bare) ? obtainHint(items, id, { gameMode: m.gm, cat: m.cat }) : null;
    const HVIA = { drop: 'drop', shop: 'trade', island: 'island' };
    if (rift) Object.assign(node, { via: 'rift', viaRu: rift.short, rift: true });
    else if (h && (HVIA[h.kind] || h.closed)) Object.assign(node, { via: h.closed ? 'shut' : HVIA[h.kind], viaRu: h.text });
    else if (drop && !h) { const l = dropLabel(drop.amount, drop.chance); Object.assign(node, { via: 'drop', viaRu: tx`выпадает с ${drop.name}${l ? tx` (${l})` : ''}` }); }
    else if (npcAny) {
      const menu = npcMenuOf(npcAny.npc, ctx), who = npcName(npcAny.npc, ctx);
      Object.assign(node, { via: 'npc', npc: npcAny.npc, viaRu: menu ? tx`NPC ${who} за ${costLine(npcAny.cost, items)} (SkyBlock Menu → Island NPCs, условие: ${menu})` : tx`NPC ${who} за ${costLine(npcAny.cost, items)}` });
      if (npcAny.req) node.reqRu = shopReqRu(npcAny.req);
    } else if (idx.forge.get(id) && !forgeClosed(ctx)) Object.assign(node, { via: 'forge', viaRu: 'Forge в Dwarven Mines' });
    else Object.assign(node, { viaRu: h && (h.unsure || (bare && !onIsland(m) && h.text !== 'добыть самому')) ? h.text : 'нет цены и рецепта — смотри карточку предмета' });
  }
  // NPC ивента (Oringo — только в Traveling Zoo): в «где взять» — когда он стоит; у Island NPCs условие уже в подписи
  if (node.via === 'npc' && node.npc && !npcMenuOf(node.npc, ctx)) { const w = npcWhen(node.npc, ctx, id)?.short; if (w) node.when = w; }
  if (have > 0) { node.have = have; node.need = need; node.from = where.map(([p, n]) => (where.length > 1 || n < have ? tx`${p} ×${n}` : p)).join(' · '); }
  // сколько докупить на эту строку с учётом запасов (для крафта — по ингредиентам)
  if (have > 0 || (node.children || []).some(c => c.rest != null)) node.rest = Math.round(restCost(node));
  return node;
}

/** Запасы игрока для одного способа: каждая вещь (из любого хранилища, мешков и питомцев) берётся один раз на всё дерево. */
export function stockPool(member) {
  return ownedPool(member);
}

/** Сколько ещё докупить с учётом запасов: покрытое запасом — 0, крафт — по ингредиентам, остальное — по цене за штуку. */
export function restCost(n) {
  if (!n || n.via === 'coins') return n?.total || 0;
  const need = n.need ?? n.count;
  if (!need) return 0;
  if (n.via === 'craft' && n.children) return n.children.reduce((s, c) => s + restCost(c), 0);
  return n.unit != null ? n.unit * need : 0;
}

/** Сколько монет экономят свои запасы на этом способе (0 — запасы не пригодились). */
export function stockSaving(tree) {
  const all = sumTotal(tree);
  if (all == null || !tree.some(function has(n) { return n.have > 0 || (n.children || []).some(has); })) return 0;
  return Math.max(0, Math.round(all - tree.reduce((s, n) => s + restCost(n), 0)));
}

function bestDrop(id, idx) {
  return mainDrop(idx.drops.get(id));
}

export function costLine(cost, items) {
  return cost.map(c => {
    const cur = currencyOf(c.id);
    if (cur) return tx`${fmtCoins(c.count)} ${cur.ru}`;
    return tx`${fmtNum(c.count)}× ${englishName(c.id, items)}`;
  }).join(' + ');
}

// "Requires: String IV & HotM 3" → «коллекция String IV и Heart of the Mountain 3»
export function reqRu(crafttext, slayerReq) {
  const t = recipeReq(crafttext, slayerReq);
  if (!t) return null;
  return t.split(/\s*&\s*/).map(s => {
    let m;
    if ((m = /^(\w+) Slayer (\d+)$/.exec(s))) return tx`${m[1]} Slayer ${m[2]}`;
    if ((m = /^HotM (\d+)$/i.exec(s))) return tx`Heart of the Mountain ${m[1]}`;
    if ((m = /^HotF (\d+)$/i.exec(s))) return tx`Heart of the Forest ${m[1]}`;
    if ((m = /^(.+) ([IVXLC]+)$/.exec(s))) return riftCollectionByName(m[1]) ? tx`коллекция Рифта ${m[1]} ${m[2]}` : tx`коллекция ${m[1]} ${m[2]}`;
    return s;
  }).join(' и ');
}

/** Условие покупки у NPC (справочник, shop-facts.json) словами: «Dark Auction purchases: 3» → «3 покупки на Dark Auction»; вехи и ранги — как в игре */
export function shopReqRu(req) {
  const n = Number(/^Dark Auction purchases: (\d+)$/.exec(String(req || ''))?.[1]);
  return n ? plural(n, tx`${n} покупка на Dark Auction`, tx`${n} покупки на Dark Auction`, tx`${n} покупок на Dark Auction`) : req || null;
}

function reqStatus(crafttext, slayerReq, ctx) {
  const text = reqRu(crafttext, slayerReq);
  if (!text) return null;
  const raw = recipeReq(crafttext, slayerReq);
  const out = { text };
  // коллекции Рифта мало кто знает: объясняем, что это и где копить
  const rifts = String(raw).replace(/^Requires:?\s*/i, '').split(/\s*&\s*/)
    .map(p => { const m = /^(.+?)\s+([IVXLC]+)$/.exec(p.trim()); const c = m && riftCollectionByName(m[1]); return c ? { c, tier: roman(m[2]) } : null; })
    .filter(Boolean);
  if (rifts.length) {
    out.hint = rifts.map(({ c, tier }) => {
      const need = ctx.collections?.get(c.name.toLowerCase())?.tiers?.[tier - 1];
      return tx`Это коллекция Рифта: тир ${ROMAN[tier] || tier} открывается, когда соберёшь ${need ? tx`${need.toLocaleString('ru-RU')} шт. ${c.name}` : c.name} (считаются только добытые самому, покупать их негде). ${c.how}${c.tools ? ` ${c.tools}` : ''}`;
    }).join(' ');
    out.guide = 'rift';
  }
  if (ctx.member) {
    const r = checkCrafttext(raw, ctx.member, ctx.collections || null);
    out.ok = r.ok;
    if (r.missing.length) out.missing = r.missing.map(s => reqRu(s));
    out.have = haveText(raw, ctx);
  }
  return out;
}

// «у тебя: String II (120 из 250 шт.)», «у тебя: String III» (тир уже открыт — количество ни к чему), «у тебя: Zombie Slayer 5»
function haveText(raw, ctx) {
  const m = ctx.member;
  const parts = [];
  for (const part of String(raw).replace(/^Requires:?\s*/i, '').split(/\s*&\s*/)) {
    const mm = /^(.+?)\s+([IVXLC]+|\d+)$/.exec(part.trim());
    if (!mm) continue;
    const name = mm[1];
    const sl = /^(\w+) Slayer$/i.exec(name);
    if (/^HotM$/i.test(name)) parts.push(tx`HotM ${m.mining?.hotm?.level || 0}`);
    else if (sl) {
      const key = { zombie: 'zombie', revenant: 'zombie', spider: 'spider', tarantula: 'spider', wolf: 'wolf', sven: 'wolf', enderman: 'enderman', voidgloom: 'enderman', blaze: 'blaze', vampire: 'vampire' }[sl[1].toLowerCase()];
      if (key) parts.push(tx`${sl[1]} Slayer ${m.slayers?.[key]?.level || 0}`);
    } else if (ctx.collections) {
      const c = ctx.collections.get(name.toLowerCase());
      if (!c) continue;
      const have = collTier(m, c.id, c.tiers?.length ? c.tiers : undefined);
      if (!have) continue; // API коллекций закрыт: «0 из 100» было бы неправдой
      const need = roman(mm[2]), of = c.tiers?.[need - 1];
      const level = have.tier ? tx`${name} ${ROMAN[have.tier] || have.tier}` : name;
      parts.push(have.tier >= need || !have.seen || !of ? (have.tier ? level : tx`${name} 0`) : tx`${level} (${have.amount.toLocaleString('ru-RU')} из ${of.toLocaleString('ru-RU')} шт.)`);
    }
  }
  return parts.length ? tx`у тебя: ${parts.join(', ')}` : null;
}

function npcPlace(npcId, ctx, item = null) {
  const npc = ctx.items.get(npcId);
  if (!npc) return { name: npcId };
  const name = npc.name.replace(/\s*\((NPC|Monster)\)$/i, '');
  const coords = npc.x != null ? [npc.x, npc.y, npc.z] : null;
  const warp = npc.island ? nearestWarp(npc.island, npc.x, npc.z, ctx.constants, { carnival: /^(DOUG|CARNIVAL_|CHANTELLE)/.test(npcId) }) : null;
  const event = npcWhen(npcId, ctx, item) || undefined;
  // Stranded: NPC другого острова зовут через Island NPCs (условие — справочник), а к недоступному не идут
  const menu = npcMenuOf(npcId, ctx) || undefined, closed = !npcOpen(npcId, ctx) || undefined;
  return { id: npcId, name, island: npc.island, islandRu: islandRu(npc.island, ctx.constants), coords, warp, note: ISLAND_NOTE[npc.island] || null, event, menu, closed };
}

function goSteps(place) {
  const steps = [];
  // NPC стоит не всегда (ивент, мэр, условие): это первым, иначе игрок пойдёт к пустому месту
  if (place.event) steps.push({ text: place.event.when ? tx`${place.event.text} ${place.event.when}` : place.event.text, warn: true });
  if (place.menu) {
    steps.push({ text: tx`Позови NPC ${place.name} на свой остров: SkyBlock Menu → Island NPCs (условие: ${place.menu}).` });
    return steps;
  }
  if (place.islandRu) {
    const w = place.warp ? tx` — ближайший телепорт: /warp ${place.warp.warp}` : '';
    steps.push({ text: tx`Отправляйся: ${place.islandRu}${w}.`, note: place.note || undefined });
  }
  steps.push({ text: tx`Найди NPC ${place.name}${place.coords ? tx` — координаты X ${place.coords[0]}, Y ${place.coords[1]}, Z ${place.coords[2]}` : ''}.` });
  return steps;
}

function costParts(cost, ctx, times = 1) {
  const c2 = { ...ctx, stock: stockPool(ctx.member) };
  return cost.map(c => costTree(c.id, c.count * times, c2, 1));
}

export const rarityOf = id => PET_RARITY[Number(String(id).split(';')[1])] || null;
// что Kat берёт за ступень: монеты и предметы (у части питомцев монет нет — Bee)
const katPay = st => [{ id: 'SKYBLOCK_COIN', count: st.coins || 0 }, ...st.items].filter(c => c.count > 0);
const tamingOf = req => Number(/Taming (\d+)/.exec(req || '')?.[1] || 0);

/**
 * «Где взять» одной строкой по узлу дерева (costTree): рынок с ценой, NPC (цена, условие покупки, Island NPCs),
 * крафт — из чего, дроп, Forge. Каждая часть — через tx: английская версия переводит её по ключу.
 */
function whereRu(n, items) {
  if (n.via === 'ah') return tx`аукцион от ${fmtCoins(n.unit)}`;
  if (n.via === 'bazaar') return tx`Bazaar от ${fmtCoins(n.unit)}`;
  let what = n.viaRu;
  if (n.via === 'craft') {
    const kids = (n.children || []).filter(c => c.via !== 'coins');
    if (kids.length) what = tx`крафт из ${costLine(kids, items)}`;
  } else if (n.via === 'npc' && n.unit != null) what = tx`${n.viaRu} за ${fmtCoins(n.unit)} монет`;
  if (n.when) what = tx`${what} (${n.when})`;
  return n.reqRu ? tx`${what} (нужно: ${n.reqRu})` : what;
}


/**
 * Где взять редкость питомца, которой нет в дереве цен (ни рынка, ни NPC, ни крафта, ни дропа NEU), — способ без цены:
 * Dark Auction (catalog/auctions.js); на Stranded — моб или житель своего острова (справочник с режимом, obtainHint);
 * иначе способ из фактов справочника (data/stage-facts.json: Griffin у Diana), если режим его не закрыл — правило plan/feasible.
 */
function startHint(x, ctx, mode) {
  const da = (ctx.darkAuction ?? !ctx.noMarket) ? darkAuctionOf(x) : null;
  if (da) return tx`Dark Auction, ставка от ${fmtCoins(da.minBid)}`;
  // способ из фактов, сверенный и для Stranded (h.fact: Megalodon — Fishing Festival там есть, Kat — через Island NPCs), — тоже.
  // Редкость выше Common под сомнением 0.28 (по вики Stranded падала, а с 0.28 питомец падает только Common) — не старт: путь тогда
  // начинается с Common с той же оговоркой, а не с Epic, который сайт сам называет сомнительным (Ghoul Legendary)
  if (onIsland(mode)) {
    const h = obtainHint(ctx.items, x, { gameMode: mode.gm, cat: mode.cat });
    if (h.unsure && !/;0$/.test(x)) return null;
    return h.kind === 'drop' || h.kind === 'shop' || h.fact ? h.text : null;
  }
  // факт — текст без места (Diana есть не везде): на Stranded ему не верим, а если режим закрыл другие способы вещи — тоже
  const cat = mode?.cat || getCatalog();
  if (!cat?.sources) return null;
  const got = sourcesFor(x, cat, mode?.gm), own = got.sources.filter(s => s.kind !== 'kat');
  if (got.closed > 0 && own.every(s => s.kind === 'obtainment')) return null;
  return own.find(s => s.kind === 'obtainment' && s.from === 'facts')?.text || null;
}

/** Старта нет: в режиме профиля все способы каждой редкости — там, куда режим не пускает (справочник, правило plan/feasible) */
function katShut(input, idx, ctx) {
  const mode = ctx.noMarket ? modeOf(ctx) : null;
  if (!mode) return null;
  let closed = 0;
  for (const { id } of katLadder(input, idx)) {
    const got = sourcesFor(id, mode.cat, mode.gm), own = got.sources.filter(s => s.kind !== 'kat');
    // отпала добыча на чужом острове — не наверняка закрыто (то же бывает и на своём): «не добыть» не говорим
    if (got.unsure) return null;
    closed += got.closed;
    if (own.length && !(got.closed > 0 && own.every(s => s.kind === 'obtainment'))) return null;
  }
  return closed ? tx`В режиме ${profileMode(mode.gm).label} этого питомца не добыть: все способы — там, куда режим не пускает.` : null;
}

/** Материалы, которых в режиме профиля не добыть (costTree: via 'shut'), с крафтом внутри; свои (уже есть) не в счёт: id → название */
function shutNames(nodes, out = new Map()) {
  for (const n of nodes) {
    if (!n || (n.have > 0 && !n.need)) continue;
    if (n.via === 'shut') out.set(n.id, n.name);
    if (n.children) shutNames(n.children, out);
  }
  return out;
}

/** Ступени Kat вниз от питомца: [{ id, step }], step — рецепт Kat, который делает эту редкость из следующей ниже */
function katLadder(petId, idx) {
  const out = [], seen = new Set();
  for (let x = petId; x && !seen.has(x) && out.length < 7; x = out[out.length - 1].step?.input) {
    seen.add(x);
    out.push({ id: x, step: (idx.kat.get(x) || [])[0] || null });
  }
  return out;
}

/**
 * С какой редкости начать, чтобы получить питомца target (Kat делает его из input за pay) дешевле всего: своя, рынок, NPC,
 * крафт или дроп — плюс все ступени Kat от неё до input и последняя ступень. Цена старта — из costTree: он уже выбирает
 * между рынком, NPC и крафтом. Запас игрока у каждого старта свой и один на весь его путь: питомец, ступени снизу вверх,
 * последняя ступень (lib/owned.js ownedPool) — 40 Enchanted Ender Pearl не закрывают и 16, и 32. Старты сравниваются по тому,
 * сколько докупить (цена минус свои запасы, своя редкость — даром); последняя ступень у всех одна, поэтому без её цены
 * (купоны) сравнивается остальное. Цены нет ни у одной — ближайшая редкость, которую можно добыть.
 * Без рынка старт — только там, куда пускает режим профиля (справочник: catalog/modes.js sourcesFor). Редкость, которой нет
 * в дереве, — по способу без цены (startHint: Dark Auction, мобы и жители Stranded, факт справочника).
 * @returns {{ id: string, rarity: string|null, node: object, have: boolean, where: string|null, hint: boolean, steps: object[],
 *   parts: object[], total: number|null, saving: number, time: number } | null}
 *   total — весь путь (своя редкость — по цене рынка, если она есть, и она же в saving), без цены любой части — null;
 *   saving — сколько из total покрывают свои запасы
 */
function katPlan(input, idx, ctx, target, pay) {
  const ladder = katLadder(input, idx), mode = ctx.noMarket ? modeOf(ctx) : null;
  let best = null;
  const cands = [];
  for (let j = 0; j < ladder.length; j++) {
    const x = ladder[j].id;
    const c2 = { ...ctx, stock: stockPool(ctx.member) };
    const node = { ...costTree(x, 1, c2, 1, new Set([target])), name: englishName(x, ctx.items) };
    const have = node.have > 0 && !node.need, craft = !have && node.via === 'craft' ? idx.craft.get(x)?.[0] : null;
    // рецепт старта закрыт или по профилю не видно, открыт ли (Sheep — Raw Mutton III): берём готового на рынке, если он есть
    const req = craft && reqStatus(fixCrafttext(craft.crafttext, node.name, ctx.collections), craft.slayerReq, ctx), closed = !!req && req.ok !== true;
    if (closed && /^(ah|bazaar)$/.test(node.alt?.via)) Object.assign(node, { via: node.alt.via, viaRu: node.alt.viaRu, unit: node.alt.unit, total: node.alt.unit, children: undefined, reqRu: undefined, alt: undefined });
    // без рынка редкость, которую режим не даёт добыть (морские существа Galatea на Stranded), — не старт
    const open = have || (node.via !== 'none' && (!mode || sourcesFor(x, mode.cat, mode.gm).sources.some(s => s.kind !== 'kat')));
    const hint = open ? null : startHint(x, ctx, mode);
    if (open || hint) {
      const steps = [];
      for (let k = j - 1; k >= 0; k--) { // ступени по порядку: сначала из старта, последней — в input
        const st = ladder[k].step;
        steps.push({ id: ladder[k].id, rarity: rarityOf(ladder[k].id), coins: st.coins || 0, items: st.items, time: st.time || 0, req: st.req || null, folded: st.steps?.length || 0, nodes: katPay(st).map(c => costTree(c.id, c.count, c2, 1)) });
      }
      const parts = pay.map(c => costTree(c.id, c.count, c2, 1));
      // своя редкость: в цене по рынку и в запасах (как свой ингредиент у крафта); без цены — просто даром
      const start = have ? node.total ?? 0 : hint ? null : node.total;
      const chain = sumTotal(steps.flatMap(s => s.nodes)), final = sumTotal(parts);
      const saving = stockSaving(have && node.total == null ? [] : [node]) + steps.reduce((s, st) => s + stockSaving(st.nodes), 0) + stockSaving(parts);
      const path = start == null || chain == null ? null : start + chain;
      const c = { id: x, rarity: rarityOf(x), node, have, req: closed && node.via === 'craft' ? req : null, hint: !!hint, where: have ? null : hint || whereRu(node, ctx.items), steps, parts,
        total: path == null || final == null ? null : path + final, saving, time: steps.reduce((s, st) => s + st.time, 0),
        left: path == null ? null : path + (final ?? 0) - saving };
      cands.push(c);
      if (c.left != null && (!best || c.left < best.left)) best = c;
    }
    if (have) break; // своя редкость есть — ниже спускаться незачем
  }
  return best || likeliest(cands, ctx, mode);
}

/**
 * Старт без цены (Stranded: всё с мобов и своего острова): ближайшая редкость, если только редкость ниже не добывается
 * намного вероятнее — Epic Hound с Wolf (0,001%) против Common с Soul of the Alpha (0,05%) и ступеней Kat за монеты и
 * Weak Wolf Catalyst. Шанс старта — лучший открытый дроп в режиме профиля (справочник: sourcesFor); крафт, NPC, обмен,
 * добыча на своём острове и своя редкость — наверняка. Путь, где материал ступени не добыть, — только если других нет.
 */
function likeliest(cands, ctx, mode) {
  const odds = c => {
    if (c.have) return 1;
    if (!mode?.cat?.items) return null;
    const own = sourcesFor(c.id, mode.cat, mode.gm).sources.filter(s => s.kind !== 'kat');
    if (own.some(s => s.kind !== 'drop')) return 1;
    const ch = own.map(s => Number(s.chance)).filter(x => x > 0);
    return ch.length ? Math.max(...ch) : null;
  };
  const free = cands.filter(c => !shutNames([...(c.have ? [] : [c.node]), ...c.steps.flatMap(s => s.nodes)]).size);
  const pool = free.length ? free : cands;
  let pick = pool[0] || null, po = pick && odds(pick);
  // ниже — только если в 10 раз вероятнее: каждая ступень Kat — ещё монеты, материалы и дни ожидания. Ближайшая редкость без
  // открытого способа (дроп под сомнением: Epic Hound с Wolf по вики Stranded до 0.28) уступает редкости, которую добыть точно можно
  for (const c of pool.slice(1)) { const o = odds(c); if (o != null && (po == null || o >= 10 * po)) { pick = c; po = o; } }
  return pick;
}

// Kat поднимает редкость только с нужным уровнем Taming (справочник: «Requires Taming N» у способа kat)
function tamingReq(level, ctx) {
  const out = { text: tx`Taming ${level}` };
  if (ctx.member) {
    const have = Number(ctx.member.skills?.taming?.level || 0);
    Object.assign(out, { ok: have >= level, have: tx`у тебя: Taming ${have}` });
  }
  return out;
}
const sumTotal = parts => parts.every(p => p.total != null) ? parts.reduce((s, p) => s + p.total, 0) : null;

// ---------- главная функция ----------
/**
 * @param {string} id
 * @param {object} ctx см. шапку файла
 */
export function buildObtainGuide(id, ctx) {
  // Ironman, Stranded, Bingo (ctx.noMarket): нет Bazaar и аукциона — только NPC, крафт, Forge, дроп (Ironman — ещё Dark Auction).
  // Покупку на рынке убираем и из способов, и из дерева ингредиентов: что NPC не продаёт, добывается самому
  if (ctx.noMarket) ctx = { ...ctx, buy: () => null };
  const { items } = ctx;
  const idx = obtainIndex(items);
  const it = items.get(id);
  const name = englishName(id, items);
  const methods = [];

  // 1. Рынок
  const mk = ctx.buy(id);
  if (mk?.price) {
    if (mk.market === 'bazaar') {
      methods.push({
        kind: 'market', market: 'bazaar', title: 'Купить на Bazaar', total: mk.price, quote: quoteOfBuy(mk),
        steps: [
          { text: 'Открой Bazaar: команда /bz (нужен активный Booster Cookie) или NPC Bazaar в Hub.' },
          { text: tx`Найди «${name}» поиском и купи сразу (кнопка «Buy Instantly») — сейчас ${fmtCoins(mk.price)} монет за штуку.` },
          ...(mk.order ? [{ text: tx`Дешевле — выставить заявку на покупку (кнопка «Create Buy Order»): примерно ${fmtCoins(mk.order)} за штуку, но придётся подождать, пока кто-то продаст.` }] : []),
          ...(mk.sell ? [{ sell: true, text: tx`Продать сразу (кнопка «Sell Instantly») можно за ${fmtCoins(mk.sell)} за штуку, после налога Bazaar ~${fmtCoins(mk.sellNet)}.` }] : []),
        ],
      });
    } else {
      methods.push({
        kind: 'market', market: 'ah', title: 'Купить на аукционе', total: mk.price, quote: quoteOfBuy(mk), ...(mk.noLots ? { noLots: true } : {}),
        steps: [
          { text: 'Открой аукцион: Auction Master в Hub или команда /ah (она требует Booster Cookie).' },
          mk.noLots
            ? { text: tx`Сейчас BIN-лотов с «${name}» нет, но вещь продаётся: за неделю ${fmtNum(mk.sold7 || 0)} шт., в среднем по ${fmtCoins(mk.price)}. Загляни позже — новые лоты появляются регулярно.` }
            : { text: tx`Найди «${name}» и выбери лот с пометкой BIN (Buy It Now) — самый дешёвый сейчас ${fmtCoins(mk.price)}${mk.count ? tx`, всего лотов: ${mk.count}` : ''}.` },
          { text: 'Проверь в описании лота зачарования, Reforge и звёзды: дешёвый лот часто «голый».' },
          ...(mk.sell && !mk.noLots ? [{ sell: true, text: mk.sellFrom === 'sales'
            ? tx`Продать: такие лоты недавно уходили в среднем за ${fmtCoins(mk.sell)}, после комиссий аукциона ~${fmtCoins(mk.sellNet)}.`
            : mk.sellFrom === 'cap'
              ? tx`Продать: дороже самого дешёвого лота (${fmtCoins(mk.sell)}) не уйдёт, после комиссий аукциона ~${fmtCoins(mk.sellNet)}. Дорогие продажи — это копии с улучшениями.`
              : tx`Продать: следующий по цене лот стоит ${fmtCoins(mk.sell)}, после комиссий аукциона ~${fmtCoins(mk.sellNet)}.` }] : []),
        ],
      });
    }
  }

  // 1б. Dark Auction: лотов и цен в API нет — только то, как часто предмет там бывает, и минимальная ставка
  const da = (ctx.darkAuction ?? !ctx.noMarket) ? darkAuctionOf(id) : null;
  if (da) {
    methods.push({
      kind: 'dark-auction', title: 'Выиграть на Dark Auction', total: null, minBid: da.minBid,
      steps: [
        { text: 'Dark Auction проходит каждый час в :55 (раз в 3 дня SkyBlock). Вход — у NPC Sirius в Wilderness (Hub, координаты 91 75 176), в кошельке нужно от 400 000 монет.' },
        { text: da.chance >= 1 ? tx`«${name}» есть на каждом аукционе, это один из 5 лотов. Ставка — от ${fmtCoins(da.minBid)}.`
          : tx`«${name}» выпадает не каждый раз, а примерно в ${fmtNum(+(da.chance * 100).toPrecision(2))}% аукционов: лотов всего 5, и они случайные. Ставка — от ${fmtCoins(da.minBid)}.` },
        ...(mk?.price ? [{ text: tx`Сравни с аукционом: там сейчас от ${fmtCoins(mk.price)}. Ставки на Dark Auction часто уходят выше.` }] : []),
      ],
    });
  }

  // 2. NPC
  for (const o of (idx.npc.get(id) || []).filter(o => npcOpen(o.npc, ctx)).slice(0, 4)) {
    const place = npcPlace(o.npc, ctx, id);
    const parts = costParts(o.cost, ctx);
    const total = sumTotal(parts);
    methods.push({
      kind: 'npc', title: tx`Купить у NPC ${place.name}${place.event?.short ? tx` (${place.event.short})` : ''}`, total, fromStock: stockSaving(parts) || undefined, place, ...(o.req ? { cond: shopReqRu(o.req) } : {}),
      steps: [
        ...goSteps(place),
        ...(o.req ? [{ text: tx`Условие покупки: ${shopReqRu(o.req)}.`, warn: true }] : []),
        { text: tx`Открой его магазин (ПКМ) и купи «${name}»${o.count > 1 ? tx` (${o.count} шт. за раз)` : ''} за ${costLine(o.cost, items)}.`, items: parts },
      ],
    });
  }

  // 3. Крафт
  for (const r of (idx.craft.get(id) || []).slice(0, 2)) {
    const req = reqStatus(fixCrafttext(r.crafttext, name, ctx.collections), r.slayerReq, ctx);
    const tctx = { ...ctx, stock: stockPool(ctx.member) };
    const tree = r.inputs.map(c => costTree(c.id, c.count, tctx, 1, new Set([id])));
    const total = sumTotal(tree);
    const steps = [];
    if (req) steps.push({ text: tx`Открой рецепт: ${req.text}.`, req });
    steps.push({ text: 'Собери ингредиенты (у каждого указано, где выгоднее взять):', tree });
    steps.push({ text: tx`Скрафти в меню крафта SkyBlock (SkyBlock Menu → Crafting Table) или на верстаке${r.count > 1 ? tx` — выйдет ${r.count} шт.` : ''}.` });
    methods.push({ kind: 'craft', title: 'Скрафтить', total: total != null ? total / (r.count || 1) : null, fromStock: Math.round(stockSaving(tree) / (r.count || 1)) || undefined, req, steps, grid: r.grid, ...(req?.guide ? { guide: req.guide } : {}) });
  }

  // 4. Forge
  for (const r of forgeClosed(ctx) ? [] : (idx.forge.get(id) || []).slice(0, 2)) {
    const fctx = { ...ctx, stock: stockPool(ctx.member) }; // запас один на всё дерево, как у обычного крафта
    const tree = r.inputs.map(c => costTree(c.id, c.count, fctx, 1, new Set([id])));
    const req = reqStatus(r.crafttext, null, ctx);
    const steps = [];
    if (req) steps.push({ text: tx`Нужно: ${req.text}.`, req });
    steps.push({ text: 'Собери ингредиенты:', tree });
    steps.push({ text: 'Иди в The Forge в Dwarven Mines — телепорт /warp forge.' });
    steps.push({ text: tx`Положи всё в свободный слот Forge и жди ${fmtDuration(r.duration)}. Перк Quick Forge в Heart of the Mountain сокращает время.` });
    methods.push({ kind: 'forge', title: 'Выковать в Forge', total: sumTotal(tree), fromStock: stockSaving(tree) || undefined, req, steps, duration: r.duration });
  }

  // 5. Улучшение питомца у Kat
  for (const r of (idx.kat.get(id) || []).slice(0, 1)) {
    const place = npcPlace('KAT_NPC', ctx);
    const pay = katPay(r);
    const prevName = englishName(r.input, items), prevRarity = rarityOf(r.input);
    // с какой редкости начать: своя, рынок, NPC, крафт, дроп — и все ступени Kat до нужной (иначе шаг «Нужен питомец … Epic» тупиковый)
    const plan = katPlan(r.input, idx, ctx, id, pay);
    // старта нет: питомец и последняя ступень — из одного запаса
    const c2 = plan ? null : { ...ctx, stock: stockPool(ctx.member) };
    const pet = plan ? plan.node : { ...costTree(r.input, 1, c2, 1, new Set([id])), name: prevName };
    const parts = plan ? plan.parts : pay.map(c => costTree(c.id, c.count, c2, 1));
    const up = plan && plan.id !== r.input ? plan.steps : [];
    const upNodes = up.flatMap(s => s.nodes);
    // где взять материалы Kat, которых нет у игрока и на рынке (Sloth Claw у Miria за купоны); без рынка — и крафт
    const where = nodes => [...new Map(nodes.filter(p => p.viaRu && !(p.have > 0 && !p.need) && !['coins', 'bazaar', 'ah', 'none', ...(ctx.noMarket ? [] : ['craft'])].includes(p.via))
      .map(p => [p.id, tx`${p.name} — ${whereRu(p, ctx.items)}`])).values()];
    const ah = plan?.id === r.input && !plan.have && !plan.hint && plan.node.via === 'ah';
    const text = [tx`Нужен питомец ${prevName}${prevRarity ? tx` редкости ${prevRarity}` : ''}${ah ? tx` (на аукционе от ${fmtCoins(plan.node.unit)})` : ''}.`];
    // материала пути в режиме профиля не добыть (Stranded: Mite Gel — только с Nest Endermite у Ender Nodes в The End): путь через Kat
    // не пройти — так и сказать, без «Начни с…» и без цены
    const blocked = plan ? [...shutNames([...(plan.have ? [] : [pet]), ...upNodes, ...parts]).values()] : [];
    if (blocked.length) text.push(tx`В режиме ${profileMode(ctx.member?.gameMode).label} путь через Kat не пройти: ${blocked.join(', ')} не добыть.`);
    else if (plan?.id === r.input && !plan.have && !ah) text.push(tx`Где взять: ${plan.where}.`);
    // житель по вики даёт сразу нужную редкость (Jellyfish Legendary): тогда Kat не нужен — сказать прямо, а не вести за 15 млн
    const wikiGift = plan?.node?.via === 'trade' && !plan.have && (idx.trade.get(plan.id) || []).find(t => t.wikiRarity && t.wikiRarity === rarityOf(id)?.toUpperCase());
    if (wikiGift && !blocked.length) text.push(tx`Если житель даст сразу ${rarityOf(id)}, Kat не нужен.`);
    // ни одной редкости не добыть в режиме профиля (Stranded: питомцы из Hub, Galatea, Dungeons) — так и сказать, а не молчать
    const shut = plan ? null : katShut(r.input, idx, ctx);
    if (shut) text.push(shut);
    if (up.length && !blocked.length) {
      text.push(plan.have ? tx`У тебя есть ${plan.rarity}.` : tx`Начни с ${plan.rarity}: ${plan.where}.`);
      text.push(tx`Дальше Kat по одной редкости (~${fmtDuration(plan.time)}): ${up.map(s => tx`${s.rarity}${s.folded > 1 ? tx` за ${s.folded} шага` : ''} — ${costLine(katPay(s), items)}`).join(', ')}.`);
      const w = where(upNodes);
      if (w.length) text.push(tx`Где взять: ${w.join('; ')}.`);
    }
    const taming = tamingOf(r.req); // Taming растёт с редкостью: последняя ступень — самая высокая на всём пути
    const partsWhere = where(parts);
    methods.push({
      // цена — весь путь: старт, ступени Kat до нужной редкости и последняя ступень (без цены любой части — неизвестна);
      // своя редкость и свои материалы — в «из своих запасов», один раз на весь путь
      kind: 'kat', title: 'Повысить редкость питомца у Kat', total: blocked.length ? null : plan?.total ?? null, fromStock: !blocked.length && plan?.total != null ? plan.saving || undefined : undefined, place, duration: (plan?.time || 0) + (r.time || 0),
      steps: [
        { text: text.join(' '), items: [pet, ...upNodes], ...(plan?.req && !blocked.length ? { req: plan.req } : {}), ...(shut || blocked.length ? { warn: true } : {}) },
        ...(taming ? [{ text: tx`Нужен Taming ${taming}.`, req: tamingReq(taming, ctx) }] : []),
        ...goSteps(place),
        { text: pay.length ? tx`Отдай питомца и заплати ${costLine(pay, items)}.${partsWhere.length ? tx` Где взять: ${partsWhere.join('; ')}.` : ''}` : 'Отдай питомца.', items: parts },
        { text: tx`Жди ${fmtDuration(r.time)} (можно ускорить у Kat за Flower).` },
      ],
    });
  }

  // 6. Дропы: по мобу, сначала самые вероятные
  const drops = (idx.drops.get(id) || []).slice();
  const byMob = new Map();
  for (const d of drops) {
    const k = d.mob + '|' + d.name;
    const prev = byMob.get(k);
    if (!prev) byMob.set(k, { ...d, levels: d.level ? [d.level] : [] });
    else if (d.level && !prev.levels.includes(d.level)) prev.levels.push(d.level);
  }
  // Stranded: игрок живёт на своём острове (вики Stranded) — мобы, которые там появляются (справочник с режимом: catalog/modes
  // sourceOpen), идут первыми и без телепорта, с условием появления (вики Stranded/Mobs); моб закрытого острова — с пометкой
  const im = modeOf(ctx), isl = onIsland(im) ? im : null;
  const openOn = d => !isl || sourceOpen({ kind: 'drop', by: d.mob, ...(d.modes ? { modes: d.modes } : {}) }, isl.cat, isl.gm);
  const byChance0 = [...byMob.values()].sort((a, b) => (chanceNum(b.chance) ?? -1) - (chanceNum(a.chance) ?? -1));
  const byChance = isl ? [...byChance0.filter(openOn), ...byChance0.filter(d => !openOn(d))] : byChance0;
  // сундуки боссов Catacombs — этаж и режим (F/M) показываем все; обрезаем только обычных мобов
  const mobs = [...byChance.filter(d => DUNGEON_BOSS[d.mob]), ...byChance.filter(d => !DUNGEON_BOSS[d.mob]).slice(0, 5)];
  for (const d of mobs) {
    const c = mobContext(d.mob, d.name, ctx.member, isl ? { maddox: npcMenu('MADDOX_THE_SLAYER_NPC', isl.gm, isl.cat) } : {});
    const pct = chanceNum(d.chance);
    const where = islandRu(d.panorama, ctx.constants);
    const warp = MAIN_WARP[d.panorama] ? { warp: MAIN_WARP[d.panorama] } : null;
    const steps = [];
    if (c.how) steps.push({ text: c.how });
    const slayer = c.guide && c.guide.startsWith('slayer-');
    const shut = isl && !openOn(d);
    if (isl && !DUNGEON_BOSS[d.mob] && !slayer && !shut) {
      const sp = spawnOf(d.mob, isl.gm, isl.cat);
      steps.push({ text: sp ? tx`Где: свой остров (${sp}).` : 'Где: свой остров.' });
    } else if (shut) steps.push({ text: where ? tx`Где: ${where} — в режиме ${profileMode(isl.gm).label} туда не попасть.` : tx`В режиме ${profileMode(isl.gm).label} этого моба не встретить.`, warn: true });
    else if (where && !DUNGEON_BOSS[d.mob] && !slayer) steps.push({ text: tx`Где: ${where}${warp ? tx` (телепорт /warp ${warp.warp})` : ''}.`, note: ISLAND_NOTE[d.panorama] || undefined });
    if (c.req) steps.push({ text: tx`Нужно: ${c.req}.`, req: { text: c.req, ok: c.ok ?? null, have: c.have } });
    else if (c.have) steps.push({ text: c.have[0].toUpperCase() + c.have.slice(1) + (c.have.endsWith('.') ? '' : '.') }); // «5 ур.» без второй точки
    if (c.event) steps.push({ text: c.event, warn: true });
    const lv = d.levels.sort((a, b) => a - b);
    // среднее число попыток: до 10 — с сотыми (67,9% → 1,47, а не 1), дальше целым
    const tries0 = pct && pct < 100 ? 100 / pct : null;
    const tries = tries0 == null ? null : tries0 < 10 ? Math.max(1, Math.round(tries0 * 100) / 100) : Math.round(tries0);
    const pl = (n, a, b, c) => (Number.isInteger(n) ? plural(n, a, b, c) : b); // дробное число — родительный единственного: «1,47 рана»
    const boss = !!DUNGEON_BOSS[d.mob], loot = LOOT[lootKind(d.mob)];
    // босс этажа: вещь не «выбивается», а лежит в сундуке награды после боя (F7 и M7 — разные шансы)
    const bf = boss ? `${/Master Mode/i.test(d.name) ? 'M' : 'F'}${DUNGEON_BOSS[d.mob]}` : null;
    const amt = d.amount ? tx` по ${amountRu(d.amount).slice(1)} шт.` : '';
    steps.push({ text: boss
      ? tx`Проходи ${bf} и открывай ${d.chest || tx`сундуки награды`}: ${amt ? tx`падает${amt}, ` : ''}шанс ${d.chance || 'не указан'}${tries ? tx` — в среднем ~${tries.toLocaleString('ru-RU')} ${pl(tries, 'ран', 'рана', 'ранов')} на один дроп` : ''}.`
      : loot ? tx`${loot.act(d.name)}: ${amt ? tx`падает${amt}, ` : ''}шанс ${d.chance || 'не указан'}${tries ? tx` — в среднем ~${tries.toLocaleString('ru-RU')} ${pl(tries, ...loot.many)} на один дроп` : ''}.`
      : tx`${slayer ? 'Побеждай' : 'Убивай'} ${d.name}${lv.length && !slayer ? tx` (ур. ${lv.join('/')})` : ''}: ${amt ? tx`падает${amt}, ` : ''}шанс ${d.chance || 'не указан'}${tries ? tx` — в среднем ~${tries.toLocaleString('ru-RU')} ${slayer ? pl(tries, 'босс', 'босса', 'боссов') : pl(tries, 'убийство', 'убийства', 'убийств')} на один дроп` : ''}.` });
    // сколько в среднем приносит один заход по цене рынка — чтобы сравнить с покупкой
    // без известного количества оценку не показываем: подставленная «1 шт.» врёт для дропа пачками (Revenant Flesh и т.п.)
    const per = pct != null && d.amount ? (d.amount.min + d.amount.max) / 2 * pct / 100 : null;
    if (per && mk?.price) {
      const what = boss ? 'один ран' : slayer ? 'один босс' : loot?.one || 'одно убийство';
      steps.push({ text: tx`В среднем ${what} даёт ~${fmtNum(per >= 10 ? Math.round(per) : Math.round(per * 100) / 100)} шт. — это ~${fmtCoins(per * mk.price)} монет по цене ${mk.market === 'bazaar' ? 'Bazaar' : 'аукциона'}.${per < 1 ? (mk.noLots ? tx` На аукционе 1 шт. уходит в среднем за ${fmtCoins(mk.price)}.` : tx` Купить 1 шт. сейчас стоит ${fmtCoins(mk.price)}.`) : ''}` });
    }
    // чем поднять шанс; на часть дропа Magic Find не действует (справочник, mob.noMagicFind), в Рифте — почти на весь
    const noMf = d.panorama === 'rift' || getCatalog()?.nodes?.[`mob:${d.mob}`]?.noMagicFind?.includes(id);
    if (pct != null && pct < 5 && !DUNGEON_BOSS[d.mob] && !loot && !noMf) steps.push({ text: slayer
      ? 'Редкий дроп: шанс растёт от Magic Find — Looting на оружии, Booster Cookie, God Potion и уровень этого Slayer.'
      : 'Редкий дроп: шанс растёт от Magic Find — Looting на оружии, Booster Cookie, God Potion и уровень Bestiary этого моба.' });
    methods.push({ kind: 'drop', title: bf ? tx`Сундук после босса ${bf}${d.chest ? tx` (${d.chest})` : ''}` : loot ? loot.from(d.name) : tx`Выбить с ${d.name}`, ...(shut ? { closed: true } : {}), chance: d.chance, amount: d.amount || null, amountRu: amountRu(d.amount) || null, perRun: per, mob: d.mob, guide: c.guide, island: d.panorama, ...(boss ? { floor: DUNGEON_BOSS[d.mob], mode: bf[0] } : {}), ...(d.chests ? { chests: d.chests, chestsProv: d.prov } : {}), steps });
  }

  // 6б. Предмет коллекции Рифта: на рынке его нет, добывается только руками
  const rc = RIFT_COLLECTIONS[id];
  if (rc) {
    const c = ctx.collections?.get(rc.name.toLowerCase());
    const own = ctx.member ? collTier(ctx.member, c?.id || id, c?.tiers?.length ? c.tiers : undefined) : null;
    const have = own?.seen ? own.amount : null;
    const steps = [
      { text: 'Отправляйся в Рифт через портал в Wizard Tower в Hub (время внутри ограничено Rift Time).' },
      { text: rc.how },
    ];
    if (rc.tools) steps.push({ text: rc.tools });
    if (c?.tiers?.length) steps.push({ text: tx`Каждая штука идёт в коллекцию Рифта ${rc.name}: тиры на ${c.tiers.map(n => n.toLocaleString('ru-RU')).join(' / ')} шт. открывают рецепты${have != null ? tx`. У тебя сейчас ${have.toLocaleString('ru-RU')} шт.` : '.'}` });
    methods.push({ kind: 'rift', title: tx`Добыть в Рифте (${rc.area})`, guide: 'rift', steps });
  }

  // 6в. Gemstone Crystal: ищется в Crystal Hollows или Glacite Mineshafts
  const gc = gemCrystal(id);
  if (gc) {
    const found = crystalFound(ctx.member, gc.key);
    const steps = [
      { text: gc.where.charAt(0).toUpperCase() + gc.where.slice(1) + '.' },
      gc.nucleus
        ? { text: 'Поставь его в Crystal Nucleus вместе с остальными четырьмя: откроется сундук с частями Divan, гемами и Powder.' }
        : { text: tx`Кристалл уходит в Forge на один Perfect ${gc.name} Gemstone: 5 Flawless + 1 Crystal, 20 ч. Для следующего нужно найти его снова.` },
    ];
    if (found != null) steps.push({ text: found ? 'У тебя он найден.' : 'У тебя он пока не найден.' });
    // главный способ (Mineshaft, задания Crystal Hollows) — первым, выше редких дропов с Frozen Corpse
    methods.unshift({ kind: 'drop', title: gc.nucleus ? 'Найти в Crystal Hollows' : 'Найти кристалл', guide: 'mining', steps });
  }

  // 7. Обмен (режим Stranded и торговцы). Житель Stranded — с уровнем, а где вики называет другую редкость, чем NEU
  // (feature-facts villagerTrades wikiRarity: Jellyfish — Epic у NEU, Legendary по вики), — с оговоркой, и тот же обмен
  // показываем у редкости по вики: игрок проверит меню обменов сам, а не идёт к Kat за 15 млн
  const R = rarityOf(id)?.toUpperCase();
  const pet = id.includes(';') ? id.split(';')[0] : null;
  const wikiTrades = R && pet ? PET_RARITY.flatMap((rar, k) => `${pet};${k}` === id ? [] : (idx.trade.get(`${pet};${k}`) || []).filter(t => t.wikiRarity === R).map(t => ({ ...t, neu: rar }))) : [];
  const villager = (r, wiki) => {
    // уровень в таблице вики — с какого обмен может появиться, а не «у каждого жителя этого уровня» (вики Stranded/Trades/With_Emeralds);
    // житель растёт от Emerald в обменах с ним (вики Stranded#Villager_Leveling, справочник: villagerTrades levelEmeralds)
    const em = r.level > 1 ? villagerLevelEmeralds(r.level) : null;
    const lvl = r.first ? ' Этот обмен наверняка есть у первого вылеченного жителя, но если он погибнет, у следующего его может не быть.'
      : r.level > 1 ? tx` Обмен бывает не у каждого жителя и появляется с ${r.level}-го уровня${em ? tx` (после ${fmtNum(em)} Emerald в обменах с ним)` : ''}.`
      : ' Обмен бывает не у каждого жителя.';
    const alt = r.wikiRarity ? r.wikiRarity[0] + r.wikiRarity.slice(1).toLowerCase() : null;
    if (wiki) return tx`Только на профиле Stranded: по вики житель (Villager) своего острова даёт ${alt} за ${costLine(r.cost, items)}, а по данным NEU — ${r.neu}. Проверь в меню обменов.${lvl}`;
    return tx`Только на профиле Stranded: обмен у жителя (Villager) своего острова на ${costLine(r.cost, items)}.${lvl}${alt ? tx` По вики житель даёт сразу ${alt} — проверь в меню обменов.` : ''}`;
  };
  for (const [r, wiki] of [...(idx.trade.get(id) || []).slice(0, 2).map(r => [r, false]), ...wikiTrades.slice(0, 1).map(r => [r, true])]) {
    const place = r.npc ? npcPlace(r.npc, ctx) : null;
    methods.push({
      kind: 'trade', title: place ? tx`Обменять у NPC ${place.name}` : 'Обмен (режим Stranded)', place,
      steps: place ? [...goSteps(place), { text: tx`Обменяй ${costLine(r.cost, items)}.` }]
        : [{ text: villager(r, wiki), warn: true }],
    });
  }

  // самый дешёвый способ из тех, где есть цена
  // с учётом того, что уже есть у игрока: докупить меньше — выгоднее
  // NPC ивента, которого сейчас нет, — не «выгоднее всего»: купить у него сейчас нельзя
  const priced = methods.filter(m => m.total != null && m.total > 0 && m.kind !== 'trade' && m.place?.event?.active !== false);
  const left = m => m.total - (m.fromStock || 0);
  const cheapest = priced.sort((a, b) => left(a) - left(b))[0] || null;
  if (cheapest) cheapest.best = true;

  // «~594 тыс..» — сокращение суммы уже кончается точкой
  // «1,1 тыс..» → «1,1 тыс.»; ключ перевода переносим на исправленную строку, иначе английская версия её не найдёт
  for (const m of methods) for (const st of m.steps || []) if (typeof st.text === 'string') { const fixed = st.text.replace(/(тыс|млн|млрд|трлн)\.\./g, '$1.'); if (fixed !== st.text) { const k = messageOf(st.text); if (k) remember(fixed, k); st.text = fixed; } }
  // кусок брони: весь сет — остальные куски, цены, что нужно надеть, крафт каждого (analysis/armor-set.js)
  const set = ctx.noSet ? null : buildArmorSet(id, ctx, pid => (pid === id ? { methods } : buildObtainGuide(pid, { ...ctx, noSet: true })), idx);
  // выбран по «сколько докупить» (left): сайт показывает ту же сумму, а не полную цену пути рядом с аукционом (review-gal3 С7)
  const cheap = cheapest ? { kind: cheapest.kind, title: cheapest.title, total: cheapest.total, ...(cheapest.fromStock ? { fromStock: cheapest.fromStock, left: left(cheapest) } : {}) } : null;
  return { id, name, wiki: wikiLinks(it, name), methods, cheapest: cheap, ...(set ? { set } : {}) };
}

/** Две цены способа «купить на рынке» для строки способа: купить, продать и откуда цена продажи */
function quoteOfBuy(mk) {
  // лотов нет: цена покупки и есть цена недавних продаж — второй раз её не показываем
  if (mk.noLots) return { market: mk.market, buy: mk.price, sell: 0, sellNet: 0, sellFrom: null, lots: 0, sold7: mk.sold7 || 0, noLots: true };
  return { market: mk.market, buy: mk.price, sell: mk.sell || 0, sellNet: mk.sellNet || 0, sellFrom: mk.sellFrom || null, lots: mk.count || 0, sold7: mk.sold7 || 0 };
}

/** Ссылка на вики: страница из NEU (hypixelskyblock.minecraft.wiki), иначе поиск по названию там же */
export function wikiLinks(it, name) {
  const page = (it?.info || []).find(u => /^https:\/\/hypixelskyblock\.minecraft\.wiki\//.test(u)) || (it?.info || []).find(u => /^https?:\/\//.test(u)) || null;
  const clean = String(name || '').replace(/^\[Lvl \{LVL\}\]\s*/, '').replace(/\s*\((NPC|Monster|BOSS|Miniboss|Sea Creature)\)$/i, '');
  const search = `${WIKI_BASE}/index.php?search=${encodeURIComponent(clean)}`;
  return { page, search };
}
