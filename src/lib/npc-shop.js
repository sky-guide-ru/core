// Магазины NPC за монеты (NEU recipes type npc_shop) и короткая подсказка «где добыть» для профилей без рынка.
// Ironman, Stranded и Bingo покупают только у NPC, всё остальное добывают и крафтят сами
// (lib/profile-mode.js). Чистые функции над базой NEU, индекс — общий с «Как получить» (analysis/obtain.js).
import { indexNeu } from '../analysis/obtain.js';
import { chanceRu } from '../catalog/obtain-index.js';
import { ru, tx } from '../../i18n/msg.js';
import { fmtCoins } from '../advisor/lib/util.js';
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

/**
 * Самый простой способ добыть предмет без Bazaar и аукциона, одной строкой.
 * С режимом профиля и справочником (o.gameMode, o.cat) на Stranded отпадают NPC закрытых островов (кроме тех, что зовут
 * через Island NPCs — тогда в тексте условие вызова), Forge и дроп с мобов вне своего острова; обмен у жителей острова — свой.
 * @param {Map} items база NEU
 * @param {string} id
 * @param {{ gameMode?: string, cat?: { items: object, sources: object, nodes: object } }} [o]
 * @returns {{ kind: keyof EASE, text: string, coins?: number, npc?: string, npcName?: string, menu?: string, closed?: boolean }}
 */
export function obtainHint(items, id, { gameMode, cat } = {}) {
  const island = !!cat?.items && profileMode(gameMode).id === 'island';
  const coin = npcCoinOffer(items, id, island ? npc => !placeClosed(`npc:${npc}`, gameMode, cat) : null);
  if (coin) {
    const menu = island ? npcMenu(coin.npc, gameMode, cat) : null;
    return { kind: 'npc', coins: coin.coins, npc: coin.npc, npcName: coin.npcName, ...(menu ? { menu } : {}),
      text: menu ? ru`купить у NPC ${coin.npcName} (SkyBlock Menu → Island NPCs, условие: ${menu})` : ru`купить у NPC ${coin.npcName}` };
  }
  if (!items?.size || !id) return { kind: 'other', text: 'добыть самому' };
  const idx = indexNeu(items);
  const craft = (idx.craft.get(id) || [])[0];
  if (craft) {
    const parts = craft.inputs.filter(x => x.id !== id).slice(0, 3).map(x => partOf(items, x));
    const req = strip(craft.crafttext).replace(/^Requires:?\s*/i, '');
    return { kind: 'craft', text: ru`скрафтить: ${parts.join(', ')}${craft.inputs.length > 3 ? '…' : ''}${req ? ru` (нужно: ${req})` : ''}` };
  }
  const forge = (idx.forge.get(id) || [])[0];
  if (forge && !placeClosed('feature:forge', gameMode)) return { kind: 'forge', text: ru`сделать в Forge: ${forge.inputs.slice(0, 3).map(x => partOf(items, x)).join(', ')}` };
  if (island) {
    // Stranded: дроп и обмен — по справочнику с учётом режима (мобы Stranded живут на своём острове, вики Stranded/Mobs)
    const got = sourcesFor(id, cat, gameMode);
    const drops = got.sources.filter(s => s.kind === 'drop');
    if (drops.length) {
      const d = drops[0];
      return { kind: 'drop', text: ru`выпадает с ${mobName(cat, d)}${d.chanceText ? tx` (${chanceRu(d.chanceText)})` : ''}${drops.length > 1 ? ru` и ещё ${drops.length - 1}` : ''}` };
    }
    // обмен у жителей (Villager) своего острова — только на Stranded (вики Stranded#Villager_Trades); уровень жителя — справочник
    // (feature-facts.json → modeAccess.island.villagerTrades): выше первого его надо прокачать обменами
    const trade = got.sources.find(s => s.kind === 'trade' && s.inputs?.length && !s.by);
    // редкость спорная (вики пишет другую, чем NEU: feature-facts villagerTrades wikiRarity) — игроку оговорка, а не наша догадка
    const alt = trade?.wikiRarity ? trade.wikiRarity[0] + trade.wikiRarity.slice(1).toLowerCase() : null;
    if (trade) return { kind: 'shop', text: ru`обменять у жителя (Villager) своего острова: ${trade.inputs.slice(0, 3).map(x => partOf(items, x)).join(', ')}${trade.level > 1 ? ru` (нужен житель ${trade.level}-го уровня)` : ''}${alt ? ru`; по вики житель даёт сразу ${alt} — проверь в меню обменов` : ''}` };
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
  const drops = idx.drops.get(id) || [];
  if (drops.length) {
    const d = drops[0];
    return { kind: 'drop', text: ru`выпадает с ${d.name}${d.chance ? tx` (${chanceRu(d.chance)})` : ''}${drops.length > 1 ? ru` и ещё ${drops.length - 1}` : ''}` };
  }
  const shop = (idx.npc.get(id) || [])[0];
  if (shop) return { kind: 'shop', text: ru`обменять у NPC ${nameOf(items, shop.npc).replace(/ \(NPC\)$/, '')}` };
  return { kind: 'other', text: 'добыть самому' };
}
