// Вики сайта для чата: карточка предмета, способы добычи, мобы, NPC и острова из справочника (core/catalog → core/wiki).
// Страницы вики большие (для сайта), здесь они сжимаются в короткий текст: модели нужен смысл, а не разметка.
import { itemPage, mobPage, npcPage, islandPage, mobList, npcList, islandList, playerFromMember } from '../../wiki/index.js';
import { fmtCoins } from './util.js';

const strip = s => String(s || '').replace(/§./g, '').trim();
const STAGE_RU = { novice: 'новичок', early: 'ранняя игра', mid: 'середина', late: 'поздняя игра', endgame: 'эндгейм' };
const KIND_RU = { anvil: 'Anvil', kat: 'Kat', prestige: 'Престиж', lore: 'По описанию', event: 'Ивент', found: 'Находка', fishing: 'Рыбалка', obtainment: 'Где взять', brew: 'Зельеварение', mutation: 'Мутация в Garden' };

const pct = c => {
  if (c == null) return null;
  const v = c * 100;
  return `${v >= 10 ? Math.round(v) : v >= 1 ? +v.toFixed(1) : +v.toPrecision(2)}%`;
};
const chanceOf = w => {
  const a = pct(w.chance);
  if (!a) return w.chanceText ? strip(w.chanceText) : null;
  const range = w.chanceMax != null && w.chanceMax !== w.chance ? `${a}–${pct(w.chanceMax)}` : a;
  return w.per ? `${range} за каждый ${w.per.name}` : range;
};
const dur = s => {
  if (!s) return null;
  const sec = s > 100_000_000 ? s / 1000 : s; // на всякий случай: миллисекунды → секунды
  return sec >= 86400 ? `${+(sec / 86400).toFixed(1)} дн.` : sec >= 3600 ? `${+(sec / 3600).toFixed(1)} ч` : `${Math.round(sec / 60)} мин`;
};
const ref = r => (r ? `${r.count ? `${r.count}× ` : ''}${strip(r.name || r.id)}` : '');
const list = (a, n = 8) => a.slice(0, n).map(ref).join(', ') + (a.length > n ? ` и ещё ${a.length - n}` : '');
const mobText = m => (m ? `${strip(m.name)}${m.level ? ` (ур. ${m.level})` : ''}` : '');
const npcText = n => (n ? `${n.name}${n.island ? ` (${n.island.name})` : ''}` : 'NPC');
const join = a => a.filter(Boolean).join(', ');

function stepText(s) {
  if (s.kind === 'appears') return `${mobText(s.mob)} появляется вместо ${s.from.map(m => strip(m.name)).join(' / ')}${s.oneIn ? ` примерно раз на ${s.oneIn}` : ''}${s.place ? ` (${s.place})` : ''}`;
  if (s.kind === 'get') return `добудь ${ref(s.item)}${s.from ? ` с ${mobText(s.from)}` : ''}${s.chance != null ? ` (${pct(s.chance)})` : ''}`;
  if (s.kind === 'summon') return `призови: ${ref(s.item)}${s.place ? `, ${s.place}` : ''}${s.shared ? ' (общий бой)' : ''}`;
  if (s.kind === 'kill') {
    const who = s.group ? `${strip(s.group)}${s.mobs.length > 1 ? ` (${s.mobs.length} видов)` : ''}` : mobText(s.mobs[0]);
    return join([`убей ${who}`, s.island?.name, s.slayer ? `босс Slayer ${s.slayer}` : null, s.floors?.length ? `этажи ${s.floors.join(', ')}` : null, chanceOf(s) ? `шанс ${chanceOf(s)}` : null]);
  }
  if (s.kind === 'floor') return `пройди ${(s.floors || []).join(' или ')}${s.boss ? ` (босс ${strip(s.boss.name)})` : ''}`;
  if (s.kind === 'chest') return join([`открой ${s.chest}`, s.cost ? `сундук стоит ${fmtCoins(s.cost)}` : null, chanceOf(s) ? `шанс ${chanceOf(s)}` : null]);
  return s.kind;
}

/** Один способ получить вещь — одной строкой */
export function wayText(w) {
  const text = w.text ? strip(w.text) : null;
  if (w.steps?.length) return `${w.kind === 'dungeon_chest' ? 'Сундук Dungeons' : 'Дроп'}: ${w.steps.map(stepText).join(' → ')}`;
  if (w.kind === 'craft') return join([`Крафт${w.count > 1 ? ` (выходит ${w.count} шт.)` : ''}: ${list(w.inputs)}`, w.station && w.station !== 'crafting' ? `станок ${w.station}` : null, w.req ? `нужно: ${w.req}` : null, w.unlock ? `открывается: ${String(w.unlock).replace(/^collection:/, 'коллекция ').replace(/:/g, ' ')}` : null, text]);
  if (w.kind === 'forge') return join([`The Forge: ${list(w.inputs)}`, w.coins ? fmtCoins(w.coins) : null, dur(w.duration), text]);
  if (w.kind === 'npc_shop') return join([`Купить у ${npcText(w.npc)}: ${w.coins ? fmtCoins(w.coins) : ''}${w.inputs.length ? `${w.coins ? ' + ' : ''}${list(w.inputs)}` : ''}`, text]);
  if (w.kind === 'trade') return join([`Обмен у ${npcText(w.npc)}: ${list(w.inputs)}`, text]);
  if (w.kind === 'kat') return join([`Kat улучшает питомца: ${list(w.inputs)}`, w.coins ? fmtCoins(w.coins) : null, dur(w.duration)]);
  if (w.kind === 'dungeon_chest' || w.kind === 'kuudra_chest') {
    const where = String(w.where || '').replace(/^(floor|kuudra):/, '');
    return text || join([`${w.kind === 'kuudra_chest' ? 'Сундук Kuudra' : 'Сундук Dungeons'}: ${where}`, w.chest, w.cost ? `сундук стоит ${fmtCoins(w.cost)}` : null, chanceOf(w) ? `шанс ${chanceOf(w)}` : null]);
  }
  if (w.kind === 'salvage') return `Salvage: ${text}`;
  return join([`${KIND_RU[w.kind] || w.kind}${w.inputs?.length ? `: ${list(w.inputs)}` : ''}`, w.where ? strip(w.where) : null, w.zone ? strip(w.zone) : null, chanceOf(w) ? `шанс ${chanceOf(w)}` : null, w.note ? strip(w.note) : null, text]);
}

const stat = s => `${s.name || s.key} ${s.value ?? ''}`.trim();

/** Страница предмета из вики, сжатая для чата. Нет справочника или предмета — null */
export function wikiItemBrief(id, cat, { member = null, priceOf = null } = {}) {
  if (!cat) return null;
  let p = null;
  try { p = itemPage(id, cat, { player: member ? playerFromMember(member) : null, gameMode: member?.gameMode }); } catch { p = null; }
  if (!p) return null;
  const price = !p.ironman && priceOf ? priceOf(p.id) : 0;
  const out = {
    id: p.id, name: strip(p.name), rarity: p.rarity || undefined, kind: p.kind || undefined, category: p.category || undefined,
    stage: p.stage ? STAGE_RU[p.stage] || p.stage : undefined,
    branch: p.branch?.length ? p.branch : undefined, role: p.role?.length ? p.role : undefined,
    stats: p.stats?.length ? p.stats.slice(0, 14).map(stat).join(', ') : undefined,
    abilities: p.abilities?.length ? p.abilities.slice(0, 3).map(a => join([`${a.name}${a.trigger ? ` (${a.trigger})` : ''}: ${strip(a.desc || '').slice(0, 260)}`, a.manaCost ? `мана ${a.manaCost}` : null, a.cooldown ? `перезарядка ${a.cooldown} с` : null])) : undefined,
    effects: p.effects?.length ? p.effects.slice(0, 3).map(e => strip(typeof e === 'string' ? e : e.desc || e.text || '').slice(0, 260)).filter(Boolean) : undefined,
    setBonus: p.setBonus ? strip(typeof p.setBonus === 'string' ? p.setBonus : [p.setBonus.name, p.setBonus.desc].filter(Boolean).join(': ')).slice(0, 300) : undefined,
    requires: p.requires?.length ? p.requires.map(r => `${strip(r.text)}${r.ok === true ? ' — у игрока есть' : r.ok === false ? ` — НЕ хватает${r.have != null ? ` (сейчас ${r.have})` : ''}` : ''}`) : undefined,
    howToGet: p.ways.slice(0, 8).map(wayText),
    moreWays: p.ways.length > 8 ? p.ways.length - 8 : undefined,
    buildChain: p.chain ? p.chain.map(c => `${c.count}× ${strip(c.name)}`).join(' → ') : undefined,
    stars: p.stars?.total && Object.keys(p.stars.total).length ? `звёзды: ${Object.entries(p.stars.total).map(([e, n]) => `${n} ${e} Essence`).join(', ')}` : undefined,
    upgradesFrom: p.upgradesFrom?.length ? p.upgradesFrom.map(ref) : undefined,
    upgradesTo: p.upgradesTo?.length ? p.upgradesTo.map(ref) : undefined,
    usedIn: p.usedIn?.length ? `${list(p.usedIn, 10)}${p.usedInTotal > p.usedIn.length ? ` (всего ${p.usedInTotal})` : ''}` : undefined,
    trade: p.soulbound ? 'привязан к игроку, продать и купить нельзя' : p.tradeable ? undefined : 'не продаётся',
    museum: p.museum ? 'можно сдать в Museum' : undefined,
    npcSell: p.npcSell ? fmtCoins(p.npcSell) : undefined,
    price: price ? fmtCoins(price) : undefined,
  };
  if (p.ironman) out.note = 'Профиль Ironman: покупка на Auction House и Bazaar не показана';
  return out;
}

const norm = s => strip(s).toLowerCase().replace(/[^a-z0-9а-яё]+/g, ' ').trim();
/** Насколько название подходит запросу: точное → начало → все слова → часть слов */
function score(name, id, q) {
  const n = norm(name), i = norm(id);
  if (!q) return 0;
  if (n === q || i === q) return 100;
  if (n.startsWith(q)) return 80;
  if (n.includes(q) || i.includes(q)) return 60;
  const words = q.split(' ');
  const hit = words.filter(w => n.includes(w) || i.includes(w)).length;
  return hit === words.length ? 50 : hit && words.length > 1 ? 20 * hit / words.length : 0;
}
const top = (rows, q, n) => rows.map(r => ({ r, s: score(r.name, r.id, q) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s || a.r.name.length - b.r.name.length).slice(0, n).map(x => x.r);

/** Поиск по миру вики: мобы, NPC, острова (предметы ищет общий поиск сайта) */
export function wikiWorldSearch(query, cat, { limit = 6 } = {}) {
  if (!cat) return { mobs: [], npcs: [], islands: [] };
  const q = norm(query);
  return {
    mobs: top(mobList(cat).map(([id, name, level, , island, drops]) => ({ id, name, level, island, drops })), q, limit),
    npcs: top(npcList(cat).map(([id, name, , island, shop, trades]) => ({ id, name, island, shop, trades })), q, limit),
    islands: top(islandList(cat).map(x => ({ id: x.id, name: x.name, mobs: x.mobs, npcs: x.npcs })), q, limit),
  };
}

/** Предметы справочника по названию — запасной поиск, когда общий поиск сайта ничего не дал */
export function wikiItemSearch(query, cat, { limit = 8 } = {}) {
  if (!cat) return [];
  const q = norm(query);
  return top(Object.values(cat.items || {}).map(c => ({ id: c.id, name: strip(c.name || c.id), rarity: c.rarity || undefined, kind: c.kind || undefined })), q, limit);
}

const dropLine = d => join([ref(d.item), d.chance != null ? pct(d.chance) + (d.perName ? ` за каждый ${d.perName}` : '') : d.text ? strip(d.text) : null]);

/** Страница моба, NPC или острова, сжатая для чата. id можно дать названием */
export function wikiWorldPage(kind, idOrName, cat) {
  if (!cat) return null;
  const pages = { mob: mobPage, npc: npcPage, island: islandPage };
  const fn = pages[kind];
  if (!fn) return null;
  const raw = String(idOrName || '').trim();
  let p = fn(raw, cat) || fn(raw.toUpperCase().replace(/\s+/g, '_'), cat) || fn(raw.toLowerCase().replace(/\s+/g, '_'), cat);
  if (!p) {
    const found = wikiWorldSearch(raw, cat, { limit: 1 })[`${kind}s`][0];
    p = found ? fn(found.id, cat) : null;
  }
  if (!p) return null;
  if (kind === 'mob') return {
    id: p.id, name: p.name, level: p.level ?? undefined, type: p.type, island: p.island?.name || undefined,
    reward: join([p.reward.coins ? `${p.reward.coins} монет` : null, p.reward.combatXp ? `${p.reward.combatXp} Combat XP` : null, p.reward.fishingXp ? `${p.reward.fishingXp} Fishing XP` : null]) || undefined,
    howToFind: p.steps.length ? p.steps.map(s => (s.kind === 'slayer' ? `босс Slayer${s.name ? ` ${s.name}` : ''}${s.tier ? `, тир ${s.tier}` : ''}` : s.kind === 'random' ? `выпадает один из ${s.of} видов ${s.group}` : s.kind === 'appears' ? `появляется вместо ${s.from.map(m => m.name).join(' / ')}${s.oneIn ? ` примерно раз на ${s.oneIn}` : ''}` : stepText(s))) : undefined,
    variants: p.variants.length ? p.variants.map(v => `${v.name}${v.level ? ` (ур. ${v.level})` : ''}`).slice(0, 12) : undefined,
    warps: p.warps.length ? p.warps : undefined,
    drops: p.drops.slice(0, 30).map(dropLine), moreDrops: p.drops.length > 30 ? p.drops.length - 30 : undefined,
  };
  if (kind === 'npc') {
    const sale = s => join([ref(s.item), s.coins ? fmtCoins(s.coins) : null, s.inputs.length ? `за ${list(s.inputs, 4)}` : null]);
    const shop = p.shop.flatMap(g => g.items);
    return {
      id: p.id, name: p.name, island: p.island?.name || undefined,
      position: p.pos ? `${p.pos.x}, ${p.pos.y}, ${p.pos.z}` : undefined, nearestWarp: p.warp ? `/warp ${p.warp.warp} (${p.warp.dist} блоков)` : undefined,
      shop: shop.slice(0, 30).map(sale), moreShop: shop.length > 30 ? shop.length - 30 : undefined,
      trades: p.trades.length ? p.trades.slice(0, 20).map(sale) : undefined,
    };
  }
  return {
    id: p.id, name: p.name, requires: p.requires?.length ? p.requires.map(r => strip(typeof r === 'string' ? r : r.text || r.node || JSON.stringify(r))) : undefined,
    fairySouls: p.souls || undefined, warps: p.warps.map(w => `/warp ${w.warp}`),
    travel: p.travel.length ? p.travel.map(t => join([t.from?.name ? `из ${t.from.name}` : null, t.via])) : undefined,
    mobs: p.mobGroups.map(g => `${g.group}: ${g.mobs.slice(0, 25).map(m => `${m.name}${m.level ? ` (ур. ${m.level})` : ''}`).join(', ')}`),
    npcs: p.npcs.slice(0, 40).map(n => n.name + (n.shop ? ' (магазин)' : '')),
    bestDrops: p.highlights.map(h => `${ref(h.item)} — ${h.from.name}`),
  };
}
