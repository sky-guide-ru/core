// Магазины NPC за монеты (NEU recipes type npc_shop) и короткая подсказка «где добыть» для профилей без рынка.
// Ironman, Stranded и Bingo покупают только у NPC, всё остальное добывают и крафтят сами
// (lib/profile-mode.js). Чистые функции над базой NEU, индекс — общий с «Как получить» (analysis/obtain.js).
import { indexNeu } from '../analysis/obtain.js';
import { indexFromCatalog, chanceRu, chestRank } from '../catalog/obtain-index.js';
import { ru, tx } from '../../i18n/msg.js';
import { fmtCoins, plural } from '../advisor/lib/util.js';
import { placeClosed, sourcesFor, npcMenu } from '../catalog/modes.js';
import { profileMode } from './profile-mode.js';

const strip = s => String(s || '').replace(/§./g, '').trim();
const nameOf = (items, id) => strip(items?.get(id)?.name) || id;
// монеты в рецепте (Forge, обмен) — суммой, а не «SKYBLOCK_COIN ×300000»
const partOf = (items, x) => (x.id === 'SKYBLOCK_COIN' ? ru`${fmtCoins(x.count)} монет` : tx`${nameOf(items, x.id)} ×${x.count}`);

/**
 * Самое дешёвое предложение NPC только за монеты (без предметов и других валют).
 * @param {(npc: string) => boolean} [open] какие NPC доступны (режим профиля); без него — все
 * @returns {{ npc: string, npcName: string, coins: number } | null} coins — за 1 шт.
 */
export function npcCoinOffer(items, id, open = null) {
  if (!items?.size || !id) return null;
  const offers = indexNeu(items).npc.get(id) || [];
  let best = null;
  for (const o of offers) {
    if (!o.cost.length || o.cost.some(c => c.id !== 'SKYBLOCK_COIN')) continue;
    if (open && !open(o.npc)) continue;
    const coins = o.cost.reduce((s, c) => s + c.count, 0) / (o.count || 1);
    if (coins > 0 && (!best || coins < best.coins)) best = { npc: o.npc, npcName: nameOf(items, o.npc).replace(/ \(NPC\)$/, ''), coins };
  }
  return best;
}

/** Цена у NPC за монеты, 0 — у NPC за монеты не продаётся. */
export const npcCoinPrice = (items, id) => npcCoinOffer(items, id)?.coins || 0;

// Порядок способов для профиля без рынка: купить у NPC проще всего, потом крафт, потом дроп
export const EASE = { npc: 0, craft: 1, forge: 2, drop: 3, shop: 4, other: 5 };

// Stranded (справочник, feature-facts.json → modeAccess): только Private Island и Garden. NPC с закрытого острова
// вызывается через SkyBlock Menu → Island NPCs (условие — npc-facts.json strandedMenu, catalog/modes.js npcMenu), иначе он недоступен
const mobName = (cat, s) => strip(s.mobName || cat.nodes?.[`mob:${s.by}`]?.title || cat.nodes?.[`mob:${s.by}`]?.name || s.by).replace(/ \(Stranded\)$/, '');

// доля справочника 0.027279 — «2,7%»
const share = p => tx`${(p * 100).toLocaleString('ru-RU', { maximumFractionDigits: p < 0.02 ? 2 : 1 })}%`;
const more = n => (n > 0 ? ru`, есть ещё ${n} ${plural(n, 'способ', 'способа', 'способов')}` : '');
const PARTS_SHOWN = 5;
const partsText = (items, list) => list.slice(0, PARTS_SHOWN).map(x => partOf(items, x)).join(', ') + (list.length > PARTS_SHOWN ? '…' : '');

/** «; наверняка — за 150 побед над Livid (Boss Collection), один раз» — вторая дорога к вещи из сундука; '' — такой награды нет */
function collectionText(cat, id) {
  const s = (cat?.items?.[id]?.sources || []).map(x => cat.sources[x]).find(x => x?.kind === 'boss_collection');
  return s ? ru`; наверняка — за ${s.kills} ${plural(s.kills, 'победу', 'победы', 'побед')} над ${s.boss} (Boss Collection), один раз` : '';
}

/**
 * Вещь (или все части сета) из сундуков награды Dungeons: этаж, шанс за забег и цена сундука (справочник, dungeon_chest).
 * Первый источник — обычный этаж, Master Mode называем вторым. null — не из сундуков или части с разных этажей.
 */
function chestText(cat, dropsOf, ids) {
  const rows = ids.map(id => dropsOf(id).filter(d => d.where && d.chests?.length));
  if (!rows.length || rows.some(r => !r.length) || new Set(rows.map(r => r[0].where)).size > 1) return null;
  const best = rows.map(r => r[0].chests.reduce((a, b) => ((b.chance || 0) > (a.chance || 0) ? b : a)));
  if (best.some(c => !(c.chance > 0) || !(c.coins > 0))) return null;
  const floor = d => String(d.where).replace('floor:', ''), also = rows[0][1] ? ru`, есть и на ${floor(rows[0][1])}` : '';
  // сундук появляется не за каждый забег: Bedrock — только на S+
  const ranks = new Set(best.map(c => chestRank(c.chest, rows[0][0].where))), rank = ranks.size === 1 ? [...ranks][0] : '';
  const on = rank ? (rank === 'S+' ? ' на S+' : ru` на ${rank} и выше`) : '';
  if (ids.length === 1) return ru`в сундуке ${best[0].chest} на ${floor(rows[0][0])}: шанс ${share(best[0].chance)} за забег${on}, сундук стоит ${fmtCoins(best[0].coins)} монет${also}${collectionText(cat, ids[0])}`;
  const ch = best.map(c => c.chance), fee = best.map(c => c.coins), lo = Math.min(...fee), hi = Math.max(...fee);
  return ru`в сундуках ${floor(rows[0][0])}: шанс части за забег${on} от ${share(Math.min(...ch))} до ${share(Math.max(...ch))}, сундук стоит ${lo === hi ? fmtCoins(lo) : ru`от ${fmtCoins(lo)} до ${fmtCoins(hi)}`} монет${also}`;
}

/**
 * Самый простой способ добыть предмет без Bazaar и аукциона, одной строкой.
 * С режимом профиля и справочником (o.gameMode, o.cat) на Stranded отпадают NPC закрытых островов (кроме тех, что зовут
 * через Island NPCs — тогда в тексте условие вызова), Forge и дроп с мобов вне своего острова; обмен у жителей острова — свой.
 * @param {Map} items база NEU
 * @param {string|string[]} what вещь или части сета: у частей один источник, шанс сундука — по всем частям
 * @param {{ gameMode?: string, cat?: { items: object, sources: object, nodes: object } }} [o]
 * @returns {{ kind: keyof EASE, text: string, coins?: number, npc?: string, npcName?: string, menu?: string, closed?: boolean }}
 */
export function obtainHint(items, what, { gameMode, cat } = {}) {
  const ids = Array.isArray(what) ? what : [what], id = ids[0];
  const island = !!cat?.items && profileMode(gameMode).id === 'island';
  const coin = npcCoinOffer(items, id, island ? npc => !placeClosed(`npc:${npc}`, gameMode, cat) : null);
  if (coin) {
    const menu = island ? npcMenu(coin.npc, gameMode, cat) : null;
    return { kind: 'npc', coins: coin.coins, npc: coin.npc, npcName: coin.npcName, ...(menu ? { menu } : {}),
      text: menu ? ru`купить у NPC ${coin.npcName} (SkyBlock Menu → Island NPCs, условие: ${menu})` : ru`купить у NPC ${coin.npcName}` };
  }
  if (!items?.size || !id) return { kind: 'other', text: 'добыть самому' };
  const idx = indexNeu(items);
  // у сета материалы — на все части: Hardened Diamond Armor — 24 Enchanted Diamond, а не 5, как на шлем
  const crafts = ids.map(x => (idx.craft.get(x) || [])[0]);
  if (crafts.every(Boolean)) {
    const req = crafts.map(c => strip(c.crafttext).replace(/^Requires:?\s*/i, '')).find(Boolean), sum = new Map();
    crafts.forEach((c, i) => { for (const x of c.inputs) if (x.id !== ids[i]) sum.set(x.id, (sum.get(x.id) || 0) + x.count); });
    const parts = partsText(items, [...sum].map(([k, count]) => ({ id: k, count }))), need = req ? ru` (нужно: ${req})` : '';
    return { kind: 'craft', text: ids.length > 1 ? ru`скрафтить весь сет: ${parts}${need}` : ru`скрафтить: ${parts}${need}` };
  }
  const forge = (idx.forge.get(id) || [])[0];
  if (forge && !placeClosed('feature:forge', gameMode)) return { kind: 'forge', text: ru`сделать в Forge: ${partsText(items, forge.inputs)}` };
  if (island) {
    // Stranded: дроп и обмен — по справочнику с учётом режима (мобы Stranded живут на своём острове, вики Stranded/Mobs)
    const got = sourcesFor(id, cat, gameMode);
    const drops = got.sources.filter(s => s.kind === 'drop');
    if (drops.length) {
      const d = drops[0];
      return { kind: 'drop', text: ru`выпадает с ${mobName(cat, d)}${d.chanceText ? tx` (${chanceRu(d.chanceText)})` : ''}${more(drops.length - 1)}` };
    }
    // обмен у жителей (Villager) своего острова — только на Stranded (вики Stranded#Villager_Trades); уровень жителя — справочник
    // (feature-facts.json → modeAccess.island.villagerTrades): выше первого его надо прокачать обменами
    const trade = got.sources.find(s => s.kind === 'trade' && s.inputs?.length && !s.by);
    if (trade) return { kind: 'shop', text: ru`обменять у жителя (Villager) своего острова: ${trade.inputs.slice(0, 3).map(x => partOf(items, x)).join(', ')}${trade.level > 1 ? ru` (нужен житель ${trade.level}-го уровня)` : ''}` };
    const shop = (idx.npc.get(id) || []).find(o => !placeClosed(`npc:${o.npc}`, gameMode, cat));
    if (shop) {
      const menu = npcMenu(shop.npc, gameMode, cat);
      const who = nameOf(items, shop.npc).replace(/ \(NPC\)$/, '');
      return { kind: 'shop', text: menu ? ru`обменять у NPC ${who} (SkyBlock Menu → Island NPCs, условие: ${menu})` : ru`обменять у NPC ${who}` };
    }
    // все способы — там, куда режим не пускает (Forge, Dungeons, другие острова)
    if (!got.sources.length && got.closed > 0) return { kind: 'other', closed: true, text: ru`в режиме ${profileMode(gameMode).label} не добыть: все способы — там, куда режим не пускает` };
    return { kind: 'other', text: 'добыть самому' };
  }
  // дроп — из справочника (сундуки Dungeons там с этажом, шансом за забег и ценой), без него — из рецептов NEU
  const known = indexFromCatalog(cat), dropsOf = x => known?.drops.get(x) || idx.drops.get(x) || [], drops = dropsOf(id);
  if (drops.length) {
    const d = drops[0], chest = chestText(cat, dropsOf, ids);
    return { kind: 'drop', text: chest || ru`выпадает с ${d.name}${d.chance ? tx` (${d.chance})` : ''}${more(drops.length - 1)}` };
  }
  const shop = (idx.npc.get(id) || [])[0];
  if (shop) return { kind: 'shop', text: ru`обменять у NPC ${nameOf(items, shop.npc).replace(/ \(NPC\)$/, '')}` };
  return { kind: 'other', text: 'добыть самому' };
}
