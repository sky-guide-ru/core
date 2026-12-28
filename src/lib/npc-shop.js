// Магазины NPC за монеты (NEU recipes type npc_shop) и короткая подсказка «где добыть» для профилей без рынка.
// Ironman, Stranded и Bingo покупают только у NPC, всё остальное добывают и крафтят сами
// (lib/profile-mode.js). Чистые функции над базой NEU, индекс — общий с «Как получить» (analysis/obtain.js).
import { indexNeu, uncraft, selfRecipe, rarityOf, reqRu, shopReqRu } from '../analysis/obtain.js';
import { indexFromCatalog, chanceRu, chestRank, mainDrop } from '../catalog/obtain-index.js';
import { ru, tx } from '../../i18n/msg.js';
import { fmtCoins, fmtNum, plural } from '../advisor/lib/util.js';
import { placeClosed, sourcesFor, sourceOpen, npcMenu, spawnOf, nativeRank, spawnCost, doubtful, factWay, onlyIn } from '../catalog/modes.js';
import { offerTerms } from '../catalog/shops.js';
import { placeOfIsland } from '../wiki/ways.js';
import { profileMode } from './profile-mode.js';

const strip = s => String(s || '').replace(/§./g, '').trim();
const nameOf = (items, id) => strip(items?.get(id)?.name) || id;
// монеты в рецепте (Forge, обмен) — суммой, а не «SKYBLOCK_COIN ×300000»
const partOf = (items, x) => (x.id === 'SKYBLOCK_COIN' ? ru`${fmtCoins(x.count)} монет` : tx`${nameOf(items, x.id)} ×${x.count >= 1000 ? fmtNum(x.count) : x.count}`);
/** Когда и кому NPC это отдаёт (справочник, catalog/shops.js): « (только в New Year Celebration)», « (нужно: Novice Trophy Fisher)»; без условий — '' */
function termsText(id, offer) {
  const t = offerTerms(id, offer.npc), req = shopReqRu(t.req || offer.req), ev = t.event ? onlyIn(t.event) : null;
  return ev && req ? tx` (${ev}; нужно: ${req})` : ev ? tx` (${ev})` : req ? ru` (нужно: ${req})` : '';
}

/**
 * Самое дешёвое предложение NPC только за монеты (без предметов и других валют).
 * @param {(npc: string) => boolean} [open] какие NPC доступны (режим профиля); без него — все
 * @returns {{ npc: string, npcName: string, coins: number, req?: string } | null} coins — за 1 шт., req — условие покупки
 */
export function npcCoinOffer(items, id, open = null) {
  if (!items?.size || !id) return null;
  const offers = indexNeu(items).npc.get(id) || [];
  let best = null;
  for (const o of offers) {
    if (!o.cost.length || o.cost.some(c => c.id !== 'SKYBLOCK_COIN')) continue;
    if (open && !open(o.npc)) continue;
    const coins = o.cost.reduce((s, c) => s + c.count, 0) / (o.count || 1);
    if (coins > 0 && (!best || coins < best.coins)) best = { npc: o.npc, npcName: nameOf(items, o.npc).replace(/ \(NPC\)$/, ''), coins, ...(o.req ? { req: o.req } : {}) };
  }
  return best;
}

/** Цена у NPC за монеты, 0 — у NPC за монеты не продаётся. */
export const npcCoinPrice = (items, id) => npcCoinOffer(items, id)?.coins || 0;

// Порядок способов для профиля без рынка: купить у NPC проще всего, потом крафт, потом дроп и добыча на своём острове (Stranded)
export const EASE = { npc: 0, craft: 1, forge: 2, drop: 3, island: 3, shop: 4, other: 5 };

// Stranded (справочник, feature-facts.json → modeAccess): только Private Island и Garden. NPC с закрытого острова
// вызывается через SkyBlock Menu → Island NPCs (условие — npc-facts.json strandedMenu, catalog/modes.js npcMenu), иначе он недоступен
// имя как в игре: без пометок вики «(Stranded)», «(Private Island)»
const mobName = (cat, s) => strip(s.mobName || cat.nodes?.[`mob:${s.by}`]?.title || cat.nodes?.[`mob:${s.by}`]?.name || s.by).replace(/ \(Private Island\)/, '').replace(/ \(?Stranded\)?$/, '');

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

/** Лут Kuudra: с какого тира и шанс на нём (справочник, kuudra_chest: способы идут от младшего тира). null — не оттуда */
function kuudraText(cat, ids) {
  const first = ids.map(id => (cat?.items?.[id]?.sources || []).map(x => cat.sources[x]).find(s => s?.kind === 'kuudra_chest'));
  if (!first.every(Boolean)) return null;
  const tier = String(cat.nodes?.[first[0].where]?.title || '').replace(/^Kuudra /, '');
  if (!tier) return null;
  return ids.length > 1 ? ru`части — из сундуков Kuudra с тира ${tier}`
    : first[0].chance ? ru`из сундука Kuudra с тира ${tier}: шанс ${share(first[0].chance)} за забег` : ru`из сундука Kuudra с тира ${tier}`;
}
/** Находка (справочник, found): награда за заход в Crystal Nucleus — с шансом за заход, прочее — место и остров, где лежит. null — мест справочник не знает */
function foundText(cat, id) {
  const rows = (cat?.items?.[id]?.sources || []).map(x => cat.sources[x]).filter(s => s?.kind === 'found' && s.where), [at] = rows;
  if (!at) return null;
  const run = rows.find(s => s.run && s.chance > 0);
  if (run) return ru`награда за заход в ${run.zone}: шанс ${share(run.chance)}`;
  const island = placeOfIsland(cat, at.where);
  return ru`найти: ${at.zone && at.zone !== island ? tx`${at.zone} (${island})` : island}`;
}
/** Осколок атрибута: на кого охотиться и где ставить Huntrap (справочник, hunt). null — охотой не добыть */
function huntText(cat, id) {
  const rows = (cat?.items?.[id]?.sources || []).map(x => cat.sources[x]).filter(s => s?.kind === 'hunt');
  const mob = rows.find(s => s.method === 'kill')?.mob, trap = rows.find(s => s.method === 'huntrap')?.zone;
  return mob && trap ? ru`охота: ${mob}, или Huntrap в ${trap}` : mob ? ru`охота: ${mob}` : trap ? ru`Huntrap в ${trap}` : null;
}

/**
 * Самый простой способ добыть предмет без Bazaar и аукциона, одной строкой.
 * С режимом профиля и справочником (o.gameMode, o.cat) на Stranded отпадают NPC закрытых островов (кроме тех, что зовут
 * через Island NPCs — тогда в тексте условие вызова), Forge и дроп с мобов вне своего острова; обмен у жителей острова — свой.
 * @param {Map} items база NEU
 * @param {string|string[]} what вещь или части сета: у частей один источник, шанс сундука — по всем частям
 * @param {{ gameMode?: string, cat?: { items: object, sources: object, nodes: object }, count?: number }} [o]  count — сколько штук нужно (девять Power Stones): материалы и обмен — сразу на все
 * @returns {{ kind: keyof EASE, text: string, coins?: number, npc?: string, npcName?: string, menu?: string, closed?: boolean, unsure?: boolean, fact?: boolean }}
 *   closed — в режиме точно не добыть; unsure — известные места закрыты, а на своём острове способ не проверен (или способ под
 *   сомнением: питомец Stranded после 0.28); fact — способ из фактов справочника, сверенный и для Stranded
 */
export function obtainHint(items, what, { gameMode, cat, count = 1 } = {}) {
  const ids = Array.isArray(what) ? what : [what], id = ids[0];
  const island = !!cat?.items && profileMode(gameMode).id === 'island';
  // у сета цена — за все части (Angler Armor у Fishing Merchant — 4 × 100 монет); нет хоть одной из них — это не покупка сета
  const offers = ids.map(x => npcCoinOffer(items, x, island ? npc => !placeClosed(`npc:${npc}`, gameMode, cat) : null));
  const coin = offers.every(o => o && o.npc === offers[0].npc) ? { ...offers[0], coins: offers.reduce((sum, o) => sum + o.coins, 0) } : null;
  if (coin) {
    const menu = island ? npcMenu(coin.npc, gameMode, cat) : null;
    return { kind: 'npc', coins: coin.coins, npc: coin.npc, npcName: coin.npcName, ...(menu ? { menu } : {}),
      text: menu ? ru`купить у NPC ${coin.npcName} (SkyBlock Menu → Island NPCs, условие: ${menu})` : tx`${ru`купить у NPC ${coin.npcName}`}${termsText(id, coin)}` };
  }
  if (!items?.size || !id) return { kind: 'other', text: 'добыть самому' };
  const idx = indexNeu(items);
  // «разобрать» блок обратно (Coal из Block of Coal, Wheat из Hay Bale) — не способ добыть: блок сам делается из этой вещи;
  // рецепт из самой себя (White Wool = Bone Meal + White Wool — покраска) — тоже
  // у сета материалы — на все части: Hardened Diamond Armor — 24 Enchanted Diamond, а не 5, как на шлем
  const crafts = ids.map(x => (idx.craft.get(x) || []).find(r => !uncraft(idx, x, r) && !selfRecipe(x, r)));
  const craft = crafts.every(Boolean), times = r => Math.ceil(count / (r.count || 1));
  // материалы или плата за все части вместе: ways — способ каждой части, inputs — что он просит
  const partsOf = (ways, inputs) => {
    const sum = new Map();
    ways.forEach((w, i) => { for (const x of inputs(w)) if (x.id !== ids[i]) sum.set(x.id, (sum.get(x.id) || 0) + x.count * times(w)); });
    return partsText(items, [...sum].map(([k, count]) => ({ id: k, count })));
  };
  const craftHint = () => {
    const req = crafts.map(c => reqRu(strip(c.crafttext))).find(Boolean);
    const parts = partsOf(crafts, c => c.inputs), need = req ? ru` (нужно: ${req})` : '';
    return { kind: 'craft', text: ids.length > 1 ? ru`скрафтить весь сет: ${parts}${need}` : ru`скрафтить: ${parts}${need}` };
  };
  const forge = placeClosed('feature:forge', gameMode) ? null : (idx.forge.get(id) || [])[0];
  const forgeHint = () => {
    const req = reqRu(strip(forge.crafttext)), parts = partsText(items, forge.inputs.map(x => ({ ...x, count: x.count * times(forge) })));
    return { kind: 'forge', text: req ? ru`сделать в Forge: ${parts} (нужно: ${req})` : ru`сделать в Forge: ${parts}` };
  };
  if (!island) {
    if (craft) return craftHint();
    if (forge) return forgeHint();
    const hunt = huntText(cat, id);
    if (hunt) return { kind: 'drop', text: hunt };
    // дроп — из справочника (сундуки Dungeons там с этажом, шансом за забег и ценой), без него — из рецептов NEU
    const known = indexFromCatalog(cat), dropsOf = x => known?.drops.get(x) || idx.drops.get(x) || [], drops = dropsOf(id);
    if (drops.length) {
      const d = mainDrop(drops), chest = chestText(cat, dropsOf, ids);
      return { kind: 'drop', text: chest || ru`выпадает с ${d.name}${d.chance ? tx` (${chanceRu(d.chance)})` : ''}${more(drops.length - 1)}` };
    }
    const shops = ids.map(x => (idx.npc.get(x) || [])[0]), [shop] = shops;
    if (shops.every(x => x && x.npc === shop.npc)) return { kind: 'shop', text: tx`${ru`обменять у NPC ${nameOf(items, shop.npc).replace(/ \(NPC\)$/, '')}: ${partsOf(shops, x => x.cost)}`}${termsText(id, shop)}` };
    // способ из фактов справочника (stage-facts how), когда в NEU способа нет: Megalodon Epic — Common с Great White Shark и Kat;
    // если режим его закрыл (Bingo: Dark Auction и Museum — feature-facts modeAccess.bingo), не называем
    const fw = factWay(id, cat);
    if (fw && sourceOpen(fw, cat, gameMode)) return { kind: 'other', fact: true, text: fw.text };
    const kuudra = kuudraText(cat, ids);
    return kuudra ? { kind: 'drop', text: kuudra } : { kind: 'other', text: foundText(cat, id) || 'добыть самому' };
  }
  // Stranded: способы — по справочнику с учётом режима (мобы Stranded живут на своём острове, вики Stranded/Mobs). Порядок — свой:
  // коллекция острова, житель, крафт, дроп. Крафт бывает за коллекцию, которую даёт сама вещь или житель (Desert Island — Cactus V,
  // а Cactus растёт на Desert Island; Leather — коллекция, хотя крафтится из Rabbit Hide; вики Stranded/Collections)
  const got = sourcesFor(id, cat, gameMode);
  // сначала мобы самого режима (Zombie (Stranded)), потом мобы обычных островов, которые живут и здесь, мобы Private Island и
  // боссы Slayer, потом прочие; среди них — с большим шансом, при равном — кто приходит сам (Slime ниже Y 30 раньше Emerald Slime
  // на Block of Emerald), потом слабее (Spider раньше Voracious Spider)
  const lvl = s => cat.nodes?.[`mob:${s.by}`]?.level ?? 999;
  const drops = got.sources.filter(s => s.kind === 'drop').sort((a, b) => nativeRank(a, gameMode, cat) - nativeRank(b, gameMode, cat) || (b.chance || 0) - (a.chance || 0)
    || spawnCost(a.by, gameMode) - spawnCost(b.by, gameMode) || lvl(a) - lvl(b));
  // коллекция своего острова (вики Stranded/Collections): копать, растить, рубить, ловить на своём острове — раньше дропа:
  // дроп тут бывает с мобов Spooky Festival (Pumpkin) или 1% (Carrot у Zombie), а дальше вещь всё равно растят сами.
  // Вещи Combat — с мобов, если дроп известен
  const own = got.sources.find(s => s.own)?.own;
  if (own && !(drops.length && own.skill === 'combat')) {
    const coll = strip(cat.nodes?.[`collection:${own.coll}:1`]?.title).replace(/ [IVXL]+$/, '') || nameOf(items, String(own.coll).replace(/:(\d+)$/, '-$1'));
    return { kind: 'island', text: own.how ? ru`на своём острове: ${own.how}` : ru`добывается на своём острове (коллекция ${coll})` };
  }
  // обмен у жителей (Villager) своего острова — только на Stranded (вики Stranded#Villager_Trades); уровень жителя — справочник
  // (feature-facts.json → modeAccess.island.villagerTrades): выше первого его надо прокачать обменами
  const trade = got.sources.find(s => s.kind === 'trade' && s.inputs?.length && !s.by);
  // редкость спорная (вики пишет другую, чем NEU: feature-facts villagerTrades wikiRarity) — игроку оговорка, а не наша догадка
  const alt = trade?.wikiRarity ? trade.wikiRarity[0] + trade.wikiRarity.slice(1).toLowerCase() : null;
  // обмен бывает не у каждого жителя: уровень в таблице вики — с какого он может появиться (вики Stranded/Trades/With_Emeralds),
  // наверняка — только Desert Island у первого вылеченного жителя (вики Stranded; справочник: first)
  if (trade) {
    const lvl = trade.first ? ru` (есть у первого вылеченного жителя)` : trade.level > 1 ? ru` (бывает не у каждого жителя, с ${trade.level}-го уровня)` : ru` (бывает не у каждого жителя)`;
    // обмена нет в таблице вики, а в её истории он заменил другую вещь (feature-facts villagerTrades was): цена — с той строки, не проверено
    const was = trade.was ? ru`; цена — со старой строки вики (там ${nameOf(items, trade.was)}), проверь в меню обменов` : '';
    return { kind: 'shop', text: ru`обменять у жителя (Villager) своего острова: ${trade.inputs.slice(0, 3).map(x => partOf(items, x)).join(', ')}${lvl}${alt ? ru`; по вики житель даёт сразу ${alt} — проверь в меню обменов` : ''}${was}` };
  }
  if (craft) return craftHint();
  if (forge) return forgeHint();
  if (drops.length) {
    const d = drops[0], sp = spawnOf(d.by, gameMode, cat), ch = d.chanceText ? chanceRu(d.chanceText) : '';
    // где и когда появляется моб (End Biome, вместо Spider с Combat 5 — вики Stranded/Mobs; Frosty — только в Season of Jerry) и шанс
    const note = sp && ch ? tx` (${sp}; ${ch})` : sp || ch ? tx` (${sp || ch})` : '';
    return { kind: 'drop', text: ru`выпадает с ${mobName(cat, d)}${note}${more(drops.length - 1)}` };
  }
  // питомец редкостью выше Common со страниц мобов Stranded, но с 0.28 он падает только Common (pet-facts.json commonOnly):
  // способ называем, а что его редкость падает и сейчас — не проверено. У Common способ взят у редкости выше: так и сказать
  const doubt = doubtful(id, cat, gameMode).find(s => s.kind === 'drop');
  if (doubt) {
    const was = doubt.output !== id ? rarityOf(doubt.output) : null;
    return { kind: 'drop', unsure: true, text: was
      ? ru`вероятно, с ${mobName(cat, doubt)} своего острова (по вики Stranded с него падал ${was}, а с 0.28 этот питомец падает только Common) — не проверено`
      : ru`по вики Stranded падает с ${mobName(cat, doubt)} своего острова, но с 0.28 этот питомец падает только Common — не проверено` };
  }
  const shop = (idx.npc.get(id) || []).find(o => !placeClosed(`npc:${o.npc}`, gameMode, cat));
  if (shop) {
    const menu = npcMenu(shop.npc, gameMode, cat);
    const who = nameOf(items, shop.npc).replace(/ \(NPC\)$/, '');
    return { kind: 'shop', text: menu ? ru`обменять у NPC ${who} (SkyBlock Menu → Island NPCs, условие: ${menu})` : ru`обменять у NPC ${who}` };
  }
  // способ из фактов справочника, сверенный и для Stranded (stage-facts island: Megalodon — Fishing Festival и Kat)
  const fact = got.sources.find(s => s.kind === 'obtainment' && s.from === 'facts' && s.island);
  if (fact) return { kind: 'other', fact: true, text: fact.text };
  // все способы — там, куда режим не пускает (Forge, Dungeons, другие острова). «Не добыть» — только если это известно наверняка:
  // добыча и рыбалка на чужом острове бывают и на своём (Dirt, листва), справочник этого просто не знает — так и говорим
  if (!got.sources.length && got.closed > 0) {
    const label = profileMode(gameMode).label;
    return got.unsure ? { kind: 'other', unsure: true, text: ru`известные места — там, куда режим ${label} не пускает; на своём острове — не проверено` }
      : { kind: 'other', closed: true, text: ru`в режиме ${label} не добыть: все способы — там, куда режим не пускает` };
  }
  return { kind: 'other', text: 'добыть самому' };
}
