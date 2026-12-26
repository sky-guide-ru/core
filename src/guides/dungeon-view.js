// «Шаблон гайда v1» для Dungeons: этажи, лут сундуков, Essence, деньги и путь по этапам — из справочника
// (источники dungeon_chest, рёбра catacombs:N → floor:X), рекорды и вещи игрока — из профиля.
// Без справочника каждая функция возвращает null, и гайд показывает прежние таблицы.
import { tx, ru } from '../../i18n/msg.js';
import { num, fmtCoins, plural } from './combat/util.js';
import { card, setOwned, nameOf, stageOf, noMarket, stagesView, dropUsesBy, branchesOf, STAGES } from './catalog-kit.js';
import { combatLoot, marketIdOf } from '../market/loot-view.js';
import { bestChest, chestReasons, unitValue } from '../market/drop-income.js';
import { buyPrice } from '../market/flips.js';
import { conversionOf } from '../catalog/gear.js';
import { SLOTS } from '../catalog/armor.js';
import { DUNGEON_ITEM_BUFF } from '../catalog/buffs.js';
import { bossWins } from '../parse/boss-kills.js';
import { costLine } from '../analysis/obtain.js';
import { npcName } from './foraging-view.js';
import { rankOf, SECRET_REQ, SPEED_MIN, SPEED_MIN_M, SCORE_ROWS, BLESSINGS } from './dungeons-rooms.js';

const n = v => Number(v || 0);
const CHESTS = ['Wood Chest', 'Gold Chest', 'Diamond Chest', 'Emerald Chest', 'Obsidian Chest', 'Bedrock Chest'];
const GEAR = new Set(['weapon', 'armor', 'accessory', 'equipment', 'pet']);
const STAGE_RU = { novice: 'Начало', early: 'Ранняя', mid: 'Середина', late: 'Поздняя', endgame: 'Endgame' };
const BRANCH_RU = { combat: 'Combat', dungeons: 'Dungeons', slayer: 'Slayers', mining: 'Mining', farming: 'Farming', fishing: 'Fishing', foraging: 'Foraging', hunting: 'Hunting', rift: 'Rift', accessories: 'Accessories', pets: 'Pets', misc: 'Разное' };
const pct = ch => tx`${String(+(ch * 100).toFixed(ch < 0.01 ? 3 : 2)).replace('.', ',')}%`;
const mmss = ms => { const s = Math.round(n(ms) / 1000); return s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : null; };
export const floorKey = (f, master) => (master ? `M${f}` : `F${f}`);

const memo = new WeakMap();
/**
 * Этажи из справочника: босс, требование Catacombs, лут сундуков и Essence за заход.
 * → Map 'F5' | 'M5' → { id, boss, req, loot[{ id, chests[{ chest, coins, chance }], chance }], essence{ WITHER: { min, max, chests } } }
 */
export function floorIndex(cat) {
  if (!cat?.sources) return null;
  let ix = memo.get(cat);
  if (ix) return ix;
  ix = new Map();
  const get = id => ix.get(id) || ix.set(id, { id, boss: null, req: null, loot: [], essence: {} }).get(id);
  for (const s of Object.values(cat.sources)) {
    if (s.kind !== 'dungeon_chest' || !/^floor:/.test(s.where || '')) continue;
    const f = get(s.where.slice(6));
    if (s.by && !f.boss) f.boss = cat.nodes?.[`mob:${s.by}`]?.name || null;
    if (s.perRun && /^ESSENCE_/.test(s.output)) {
      const counts = (s.chests || []).map(c => c.count).filter(Boolean);
      f.essence[s.output.slice(8)] = { min: Math.min(...counts, s.count), max: Math.max(...counts, s.countMax || s.count), chests: s.chests || [] };
    } else f.loot.push({ id: s.output, chests: s.chests || [], chance: Math.max(0, ...(s.chests || []).map(c => c.chance || 0), s.chance || 0) });
  }
  for (const e of cat.edges || []) {
    if (e.type === 'requires' && /^catacombs:/.test(e.from) && /^floor:/.test(e.to)) get(e.to.slice(6)).req = Number(e.from.split(':')[1]);
  }
  memo.set(cat, ix);
  return ix;
}

/** Цена вещи из сундука: книги чар продаются на Bazaar как ENCHANTMENT_<ИМЯ>_<УРОВЕНЬ>, осколки — как SHARD_<моб> */
export const lootPrice = (ctx, id) => n(ctx.price(marketIdOf(ctx.catalog, id))) || n(ctx.price(id));
/** Для дохода с сундуков — цены «Заработка»: сколько получит продавец и почём купить ключ. Рынка в ctx нет — обычная цена гайда */
export const sellValue = (ctx, id) => (ctx.market ? n(unitValue(ctx.market, marketIdOf(ctx.catalog, id))?.unit) : lootPrice(ctx, id));
export const buyCost = (ctx, id) => (ctx.market ? n(buyPrice(ctx.market, id)?.price) : n(ctx.price(id)));

const isBook = (cat, id) => card(cat, id)?.kind === 'enchant_book';
/** Заметный лут этажа: снаряжение и редкие материалы, дорогое первым */
function notable(ctx, f) {
  const cat = ctx.catalog;
  return f.loot.filter(l => !isBook(cat, l.id) || l.chance < 0.03)
    .map(l => ({ ...l, price: noMarket(ctx) ? 0 : lootPrice(ctx, l.id), gear: GEAR.has(card(cat, l.id)?.kind) }))
    .sort((a, b) => Number(b.gear) - Number(a.gear) || b.price - a.price || a.chance - b.chance);
}
const likelyChest = l => [...l.chests].sort((a, b) => (b.chance || 0) - (a.chance || 0))[0] || null;
const lootLine = (ctx, l) => {
  const c = likelyChest(l);
  const price = noMarket(ctx) ? 0 : lootPrice(ctx, l.id);
  return [c?.chest, c?.chance ? tx`шанс ${pct(c.chance)}` : '', c?.coins ? tx`открыть ${fmtCoins(c.coins)}` : '', price ? tx`цена ~${fmtCoins(price)}` : ''].filter(Boolean).join(' · ');
};
const essenceText = f => ['WITHER', 'UNDEAD'].filter(t => f?.essence?.[t]).map(t => tx`${t === 'WITHER' ? 'Wither' : 'Undead'} ${f.essence[t].min}–${f.essence[t].max}`).join(' · ');

/** «В цифрах»: кольцо Catacombs, класс, лучший этаж, секреты */
export function cataStatsView({ d, cata, cataL, cls, clsName, clsLvl, topLabel, runs }) {
  const progress = cataL.xpForNext ? Math.max(0, Math.min(1, n(cataL.xpCurrent) / cataL.xpForNext)) : n(cataL.progress);
  const secrets = n(d.secrets);
  return {
    type: 'stats', label: 'Catacombs',
    level: { value: cata, max: 50, progress },
    facts: cataL.xpForNext ? [[tx`Опыт`, tx`${num(cataL.xpCurrent)} / ${num(cataL.xpForNext)}`]] : [],
    rods: [],
    tiles: [
      { key: 'class', label: tx`класс`, text: cls ? clsName : '—', sub: cls ? tx`уровень ${clsLvl} · средний по классам ${String(Math.round(n(d.classAverage) * 10) / 10).replace('.', ',')}` : tx`выбирается у входа в данж` },
      { key: 'top', label: tx`лучший этаж`, text: topLabel || '—', sub: tx`заходов всего: ${num(runs)}` },
      { key: 'secrets', label: tx`секретов найдено`, value: secrets, sub: runs ? tx`в среднем ${String(Math.round(secrets / runs * 10) / 10).replace('.', ',')} за заход` : '' },
    ],
  };
}

/**
 * Этажи карточками: вход, твои заходы и рекорды, Essence за заход, значки заметного лута; «Лут сундуков» раскрывается.
 * master — этажи Master Mode. open(f) — открыт ли этаж игроку, readiness(f) — оценка готовности (только Master Mode).
 */
export function floorsView(ctx, { d, cata, master = false, bosses = [], icons = [], isOpen, nextFloor = null, readiness = null, tips = {} }) {
  const cat = ctx.catalog;
  const ix = floorIndex(cat);
  if (!ix) return null;
  const guest = !!ctx.m?.guest;
  const done = master ? d.masterFloors || {} : d.floors || {};
  const items = [];
  for (let f = master ? 1 : 0; f <= 7; f++) {
    const key = floorKey(f, master);
    const fl = ix.get(key) || { loot: [], essence: {}, req: null, boss: null };
    const runs = n(done[f]);
    const open = isOpen(f);
    const req = fl.req ?? null;
    const top = notable(ctx, fl);
    const rd = readiness?.(f) || null;
    const facts = [
      [tx`Вход`, req ? tx`Catacombs ${req}${master ? (f === 1 ? tx` и победа на F7` : tx` и победа на M${f - 1}`) : ''}` : f === 0 ? tx`Combat 15` : '—'],
      ...(essenceText(fl) ? [[tx`Essence за заход`, essenceText(fl)]] : []),
      ...(rd && !runs && open ? [[tx`По твоим вещам`, rd.checks.filter(c => !c.ok).map(c => c.text).join('; ') || tx`всё готово`]] : []),
    ];
    const state = guest ? undefined : runs ? 'done' : f === nextFloor && open ? 'next' : open ? undefined : 'off';
    const chip = guest ? null
      : runs ? { text: tx`пройден ${num(runs)}`, tone: 'good' }
        : f === nextFloor && open ? (rd?.verdict === 'early' ? { text: 'пока рано', tone: 'warn' } : { text: 'следующий', tone: 'warn' })
          : open ? { text: 'открыт', tone: 'muted' }
            : { text: req && cata < req ? tx`нужен Catacombs ${req}` : master ? (f === 1 ? 'сначала F7' : tx`сначала M${f - 1}`) : f === 0 ? 'нужен Combat 15' : tx`сначала ${f === 1 ? 'Entrance' : tx`F${f - 1}`}`, tone: 'muted' };
    items.push({
      key, name: f === 0 ? 'Entrance' : tx`${key} · ${fl.boss || bosses[f] || ''}`, icon: (icons[f] && card(cat, icons[f]) ? icons[f] : null) || top.find(l => l.gear)?.id || top[0]?.id,
      chip, state, facts,
      ...(tips[f] ? { hint: tips[f] } : {}),
      items: top.slice(0, 7).map(l => l.id),
      ...(top.length ? { more: { label: tx`Лут сундуков (${top.length})`, note: tx`Шанс — в лучшем для этой вещи сундуке. «Открыть» — сколько монет стоит сундук с ней.`, parts: top.slice(0, 14).map(l => ({ items: [l.id], title: nameOf(cat, l.id), text: lootLine(ctx, l) })) } } : {}),
    });
  }
  return { type: 'tiles', size: 'sm', items };
}

/**
 * Сундуки этажа за один заход по ценам прямо сейчас. Расчёт тот же, что в «Заработке»: забрать можно один, поэтому берут самый выгодный,
 * второй — если он окупает и Dungeon Chest Key (market/drop-income.js bestChest). Без лута этажа в справочнике — null.
 */
function floorChests(ctx, floor) {
  const loot = combatLoot(ctx.catalog)?.dungeons[floor];
  if (!loot) return null;
  const chests = Object.fromEntries(Object.entries(loot).map(([kind, c]) => [kind, { cost: c.cost, drops: c.drops.map(d => ({ ...d, value: d.qty * sellValue(ctx, d.item) })) }]));
  const v = bestChest(chests, buyCost(ctx, 'DUNGEON_CHEST_KEY'));
  const kinds = Object.keys(v.by);
  return { chests, ...v, main: [...kinds].sort((a, b) => v.by[b].net - v.by[a].net)[0], often: [...kinds].sort((a, b) => v.by[b].share - v.by[a].share)[0] };
}

export function chestMoneyView(ctx, { floor, mine = false, compare = null }) {
  if (noMarket(ctx)) return null;
  const v = floorChests(ctx, floor);
  if (!(v?.net > 0)) return null;
  const other = compare ? floorChests(ctx, compare) : null;
  const coins = x => tx`~${fmtCoins(Math.round(x))}`;
  const maxNet = Math.max(1, ...Object.values(v.by).map(x => x.net));
  const items = CHESTS.map(name => name.replace(' Chest', '')).filter(kind => v.chests[kind]).reverse().map(kind => {
    const { cost, drops } = v.chests[kind], { share, net } = v.by[kind];
    const ess = drops.filter(d => /^ESSENCE_/.test(d.id) && d.value > 0);
    // ради чего открывать; дешёвые книги не показываем
    const parts = chestReasons(v.chests[kind]).filter(d => d.adds > Math.max(500, net * 0.01));
    const unknown = drops.filter(d => !d.value).length;
    return {
      key: kind, name: tx`${kind} Chest`, icon: parts[0]?.item || drops[0]?.item,
      chip: net <= 0 ? { text: 'не окупается', tone: 'muted' } : kind === v.main ? { text: 'больше всего денег', tone: 'good' } : kind === v.often ? { text: 'чаще всего выгоднее', tone: 'warn' } : null,
      state: kind === v.main ? 'next' : undefined,
      value: net >= 1000 ? coins(net) : '≈0', bar: Math.max(0, net) / maxNet,
      facts: [
        [tx`Открыть`, cost ? tx`от ${fmtCoins(cost)}` : tx`бесплатно`],
        [tx`Выгоднее остальных`, share >= 0.005 ? tx`в ${Math.round(share * 100)}% заходов` : tx`почти никогда`],
        ...(ess.length ? [[tx`Essence`, tx`${ess.map(d => tx`${d.id === 'ESSENCE_WITHER' ? 'Wither' : 'Undead'} ${d.qty}`).join(' · ')} · ${coins(ess.reduce((s, d) => s + d.value, 0))}`]] : []),
        ...(unknown ? [[tx`Без цены`, tx`${unknown} ${plural(unknown, 'вещь', 'вещи', 'вещей')}`]] : []),
      ],
      items: parts.slice(0, 6).map(d => d.item),
      ...(parts.length ? { more: { label: tx`Ради чего открывать`, parts: parts.slice(0, 8).map(d => ({ items: [d.item], title: nameOf(ctx.catalog, d.item), text: tx`шанс ${pct(d.chance)} · цена ${coins(d.value)} · весь сундук с ней чистыми ${coins(d.gain)}` })) } } : {}),
    };
  });
  return {
    type: 'tiles', size: 'sm', items,
    head: [
      { label: mine ? tx`Твой этаж` : tx`Этаж`, value: floor },
      { label: tx`Чистыми за заход`, value: coins(v.net), tone: 'good' },
      { label: tx`Больше всего денег даёт`, value: tx`${v.main} Chest` },
      ...(v.often !== v.main ? [{ label: tx`Чаще всего выгоднее`, value: tx`${v.often} Chest` }] : []),
      ...(other?.net > 0 ? [{ label: tx`Для сравнения: ${compare}`, value: coins(other.net), tone: other.net > v.net ? 'good' : 'muted' }] : []),
    ],
  };
}

/** Путь по этапам: снаряжение из сундуков Catacombs и то, что крафтят из их материалов */
export function dungeonStages(ctx, { here, hereLabel }) {
  const cat = ctx.catalog;
  const ix = floorIndex(cat);
  if (!ix) return null;
  const loot = new Set([...ix.values()].flatMap(f => f.loot.map(l => l.id)).filter(id => !isBook(cat, id)));
  const ids = new Set(loot);
  for (const u of dropUsesBy(cat, [...loot])) for (const x of u.uses) ids.add(x.id);
  return stagesView(ctx, [...ids].filter(id => !/^STARRED_/.test(id)), { here, hereLabel });
}

/** Куда идёт лут: карточка на материал из сундуков — что из него крафтят, сколько нужно и на каком этапе */
export function lootUsesView(ctx) {
  const cat = ctx.catalog;
  const ix = floorIndex(cat);
  if (!ix) return null;
  const where = new Map(); // вещь → этажи и лучший шанс
  for (const f of ix.values()) for (const l of f.loot) { const w = where.get(l.id) || where.set(l.id, { floors: [], chance: 0 }).get(l.id); w.floors.push(f.id); w.chance = Math.max(w.chance, l.chance); }
  const mats = [...where.keys()].filter(id => !GEAR.has(card(cat, id)?.kind) && !isBook(cat, id));
  const rankF = x => (x[0] === 'M' ? 10 : 0) + Number(x.slice(1));
  const order = id => Math.min(...where.get(id).floors.map(rankF));
  const items = dropUsesBy(cat, mats).sort((a, b) => order(a.id) - order(b.id)).map(({ id, uses: all }) => {
    const seen = new Set();
    const list = all.filter(u => !/^STARRED_/.test(u.id)).filter(u => { const k = nameOf(cat, u.id); if (seen.has(k)) return false; seen.add(k); return true; })
      .map(u => ({ ...u, st: stageOf(cat, u.id), br: branchesOf(cat, u.id) }))
      .sort((a, b) => STAGES.indexOf(a.st) - STAGES.indexOf(b.st) || nameOf(cat, a.id).localeCompare(nameOf(cat, b.id)));
    if (!list.length) return null;
    const w = where.get(id);
    const fl = [...new Set(w.floors)].sort((a, b) => rankF(a) - rankF(b));
    const br = [...new Set(list.flatMap(u => u.br).filter(b => b !== 'dungeons'))].map(b => BRANCH_RU[b] || b);
    return {
      open: id, key: id, icon: id, name: nameOf(cat, id),
      sub: [fl.length > 3 ? tx`${fl[0]}–${fl[fl.length - 1]}` : fl.join(', '), w.chance ? tx`шанс до ${pct(w.chance)}` : ''].filter(Boolean).join(' · '),
      chip: { text: tx`${list.length} ${plural(list.length, 'вещь', 'вещи', 'вещей')}`, tone: 'muted' },
      facts: list.slice(0, 8).map(u => [nameOf(cat, u.id), [tx`нужно ${num(u.count)}`, u.through ? tx`через ${nameOf(cat, u.through)}` : '', STAGE_RU[u.st] || ''].filter(Boolean).join(' · ')]),
      hint: [br.length ? tx`Пригодится в: ${br.join(', ')}` : '', list.length > 8 ? tx`и ещё ${list.length - 8}` : ''].filter(Boolean).join(' · '),
      items: list.slice(0, 8).map(u => u.id),
    };
  }).filter(Boolean);
  return items.length ? { type: 'tiles', items, show: 9 } : null;
}

/** Что открывают уровни Catacombs: этажи и вещи, которые можно носить с этого уровня (рёбра catacombs:N) */
export function cataLevelsView(ctx, { cata }) {
  const cat = ctx.catalog;
  if (!cat?.edges) return null;
  const by = new Map();
  for (const e of cat.edges) {
    if (e.type !== 'requires' || !/^catacombs:/.test(e.from)) continue;
    const L = Number(e.from.split(':')[1]);
    const row = by.get(L) || by.set(L, { floors: [], ids: [] }).get(L);
    if (/^floor:/.test(e.to)) { if (!row.floors.includes(e.to.slice(6))) row.floors.push(e.to.slice(6)); }
    else if (/^item:/.test(e.to) && !/^item:STARRED_/.test(e.to)) row.ids.push(e.to.slice(5));
  }
  const guest = !!ctx.m?.guest;
  const setName = id => nameOf(cat, id).replace(/\s(Helmet|Chestplate|Leggings|Boots)\b/, ' Armor');
  // одного уровня хватает не всегда: Spirit Mask с Catacombs 15 надевают только после победы на M4
  const alsoFloor = id => (cat.items?.[id]?.requires || []).map(r => /^floor:(.+)$/.exec(r.node || '')?.[1]).filter(Boolean);
  const wearName = id => { const f = alsoFloor(id); return f.length ? tx`${setName(id)} (ещё победа на ${f.join(', ')})` : setName(id); };
  const items = [...by].sort((a, b) => a[0] - b[0]).map(([L, row]) => {
    const names = [...new Set(row.ids.map(wearName))];
    const rep = [...new Map(row.ids.map(id => [setName(id), id])).values()];
    if (!row.floors.length && !names.length) return null;
    const got = !guest && cata >= L;
    return {
      key: `c${L}`, name: tx`Catacombs ${L}`, state: got ? 'done' : !guest && L === [...by.keys()].filter(x => x > cata).sort((a, b) => a - b)[0] ? 'next' : undefined,
      chip: got ? { text: '✓', tone: 'good' } : null,
      facts: [...(row.floors.length ? [[tx`Этаж`, row.floors.join(', ')]] : []), ...(names.length ? [[tx`Носить`, tx`${names.slice(0, 5).join(', ')}${names.length > 5 ? tx` и ещё ${names.length - 5}` : ''}`]] : [])],
      items: rep.slice(0, 8),
    };
  }).filter(Boolean);
  return items.length ? { type: 'tiles', size: 'sm', items, show: 9 } : null;
}

/** Сеты, которые вики советует классу наравне с сетом пути (справочник armor-facts → armorAlt; советы засчитывают их за ту же ступень):
 * «Вместо Old Dragon Armor подходит и Holy Dragon Armor.» */
const altHint = g => (g.armorAlt || []).map(([, name, , of, route]) => { const base = (g.armor || []).find(a => a[0] === of); return !base ? '' : route === 'ehp' ? ru`Для живучести вместо ${base[1]} подходит и ${name}.` : ru`Вместо ${base[1]} подходит и ${name}.`; }).filter(Boolean).join(' ');

/** Классы карточками: уровень, роль и цепочка оружия от простого к лучшему */
export function classesView(ctx, { d, cls, gear, names, parts = {}, floor = 1, swap = null }) {
  const cat = ctx.catalog;
  const guest = !!ctx.m?.guest;
  const order = Object.keys(names).sort((a, b) => Number(b === cls) - Number(a === cls) || n(d.classes?.[b]?.level) - n(d.classes?.[a]?.level));
  const options = order.map(k => {
    const g = gear[k] || { weapons: [], note: '' };
    const path = [...g.weapons].reverse().filter(id => !cat || card(cat, id)), malik = malikItems(cat, g, parts[k]);
    const items = [
      { key: 'w', name: tx`Оружие`, path: path.map((id, i) => ({ id, name: cat ? nameOf(cat, id) : id, tag: STAGE_RU[stageOf(cat, id)] || (i === 0 ? tx`старт` : i === path.length - 1 ? tx`лучшее` : tx`дальше`), own: (!guest && ctx.has?.(id)) || undefined })) },
      ...(g.armor ? [{ key: 'a', name: tx`Броня`, hint: [g.armorHint, altHint(g)].filter(Boolean).join(' '), path: g.armor.map(([id, name, tag]) => { const set = guest ? null : setOwned(ctx, id); return { id, name, tag: set?.worn ? tx`надето ${set.worn}/${set.total}` : tag, own: (set?.pieces > 0) || undefined }; }) }] : []),
      ...(partItems(cat, parts[k]).length ? [{ key: 'p', name: tx`Отдельные части`, hint: tx`Работают без полного сета: берутся к любому сету.`, path: partItems(cat, parts[k]).map(x => ({ ...x, own: (!guest && ctx.has?.(x.id)) || undefined })) }] : []),
      ...(malik.length ? [{ key: 'm', name: tx`Превратить у Malik`, hint: tx`Обычная вещь внутри Dungeons слабее: бонус уровня Catacombs и +${DUNGEON_ITEM_BUFF.star}% за звезду получает только Dungeon item. Malik в Dungeon Hub превращает её за Essence, навсегда. Раньше указанного уровня не превращай: в Dungeons вещь не возьмёшь.`, path: malik }] : []),
      ...(headItems(cat).length ? [{ key: 'h', name: tx`Шлем по этажу`, hint: tx`Golden Head — награда Boss Collection (100 убийств босса этажа), потом покупается у Ophelia за 1 Gold Essence. Diamond Head: Golden Head и 8 Enchanted Diamond Block после 1000 убийств. Статы шлема ×2 только на своём этаже.`, path: headItems(cat).map(h => { const goldOwn = !guest && !!ctx.has?.(h.gold), diaOwn = !guest && !!ctx.has?.(h.diamond); const id = diaOwn ? h.diamond : h.gold; const exact = d.bossKills?.[h.floor] != null, wins = bossWins(d, h.floor); const st = guest ? '' : headStatus({ own: diaOwn ? 'diamond' : goldOwn ? 'gold' : null, goldOwn: goldOwn || diaOwn, wins, exact, h }); return { id, name: nameOf(cat, id), tag: [h.floor === floor ? tx`F${h.floor} · твой этаж` : tx`F${h.floor}`, st].filter(Boolean).join(' · '), own: (goldOwn || diaOwn) || undefined }; }) }] : []),
    ];
    // значок класса — его лучшее оружие; лук — только у лучника (Terminator — вершина и у Berserk, и у Healer)
    const icon = g.weapons.find(id => k === 'archer' || card(cat, id)?.category !== 'BOW') || g.weapons[0];
    return { key: k, icon, label: names[k], ...(guest ? {} : { sub: k === cls ? tx`выбран · ${n(d.classes?.[k]?.level)}` : tx`уровень ${n(d.classes?.[k]?.level)}` }),
      view: { type: 'tiles', size: 'sm', items, note: [g.note, k === 'archer' && swap ? swapNote(swap) : null].filter(Boolean).join(' ') } };
  });
  return { type: 'switch', label: tx`Класс:`, options };
}

/** Что часть даёт, словами: бонусы стрелам и Floor из лора (card.labels.piece), Ability Damage и лечение — из статов карточки */
export function partTag(c) {
  if (!c) return '';
  const p = c.labels?.piece || {}, st = c.stats || {};
  const out = [];
  if (p.noArrowCost) out.push(tx`луки не тратят стрелы`);
  if (p.arrowPct) out.push(tx`+${p.arrowPct}% урона стрелами`);
  if (st.ability_damage_percent) out.push(tx`+${st.ability_damage_percent}% Ability Damage`);
  const heal = x => [x.mending && `Mending ${x.mending}`, x.vitality && `Vitality ${x.vitality}`].filter(Boolean).join(', ');
  // звёзды Dungeon item растят Mending и прибавку «while in Dungeons», а Vitality — нет (справочник, noStars): Reaper Mask 60 → 90, Mender Crown 80 → 120
  const { star, noStars } = DUNGEON_ITEM_BUFF, five = 1 + star * 5 / 100;
  const grown = x => (c.dungeon && c.stars?.length >= 5 ? heal(Object.fromEntries(['mending', 'vitality'].filter(k => x[k] && !noStars.includes(k)).map(k => [k, Math.round(x[k] * five)]))) : '');
  if (st.mending || st.vitality) {
    const up = grown(st);
    out.push(!up ? heal(st) : c.dungeon.conversion ? tx`${heal(st)}, после Malik с 5 звёздами в Dungeons ${up}` : tx`${heal(st)}, с 5 звёздами в Dungeons ${up}`);
  }
  if (p.inDungeons) out.push(grown(p.inDungeons) ? tx`${heal(p.inDungeons)} в Dungeons, с 5 звёздами ${grown(p.inDungeons)}` : tx`${heal(p.inDungeons)} в Dungeons`);
  return out.join(', ');
}

/**
 * Что из снаряжения класса — обычные вещи, которые для Dungeons Malik превращает в Dungeon item (справочник, conversionOf): [{ id, name, tag }]
 * по уровню Catacombs, с которого превращённую вещь туда берут; tag — уровень и цена в Essence, у брони — за весь сет.
 */
export function malikItems(cat, g, parts = []) {
  if (!cat?.items) return [];
  const sets = (g.armor || []).map(([id, name]) => ({ id, name, ids: SLOTS.map(s => id.replace(/_CHESTPLATE$/, `_${s}`)) }));
  return [...sets, ...[...g.weapons, ...parts].map(id => ({ id, name: nameOf(cat, id), ids: [id] }))]
    .map(x => ({ ...x, c: conversionOf(x.ids, cat) })).filter(x => x.c).sort((a, b) => a.c.cata - b.c.cata)
    .map(({ id, name, c }) => ({ id, name, tag: [c.cata ? `Catacombs ${c.cata}` : '', `${num(c.amount)} ${nameOf(cat, `ESSENCE_${c.essence}`)}`].filter(Boolean).join(' · ') }));
}

/** Отдельные части класса из справочника: [{ id, name, tag }] (нет в справочнике — нет и строки) */
export function partItems(cat, ids = []) {
  return (cat ? ids : []).filter(id => card(cat, id)).map(id => ({ id, name: nameOf(cat, id), tag: partTag(card(cat, id)) }));
}

/** Golden/Diamond Head по этажам: этаж — из лора («Grants 2x stats on The Catacombs Floor VII»), число убийств босса — из Boss Collection (вики) */
export function headItems(cat) {
  if (!cat?.items) return [];
  const out = [];
  for (const c of Object.values(cat.items)) {
    const m = /^GOLD_(.+)_HEAD$/.exec(c.id);
    const f = c.labels?.piece?.doubleFloor;
    const d = m && cat.items[`DIAMOND_${m[1]}_HEAD`];
    if (m && f && d) out.push({ gold: c.id, diamond: d.id, floor: f, boss: c.labels.piece.collection?.boss || null, goldKills: c.labels.piece.collection?.kills || 0, diamondKills: d.labels?.piece?.collection?.kills || 0 });
  }
  return out.sort((a, b) => a.floor - b.floor);
}

/**
 * Где игрок на пути к шлему этажа. Убийства босса — из player_stats.kills (exact); если там ключей босса нет, считаем по победам
 * на этаже (обычный и Master Mode), и число помечается «~» как оценка снизу.
 */
export function headStatus({ own, goldOwn, wins, exact = false, h }) {
  const mark = exact ? '' : '~';
  if (own === 'diamond') return tx`Diamond`;
  if (goldOwn) return wins >= h.diamondKills ? tx`можно скрафтить Diamond` : tx`Diamond: ${mark}${wins}/${h.diamondKills}`;
  return wins >= h.goldKills ? tx`открыт: купи у Ophelia за 1 Gold Essence` : tx`коллекция ${h.boss}: ${mark}${wins}/${h.goldKills}`;
}

/** Подпись под классом лучника: удар до и после замены нагрудника на Skeleton Master Chestplate (calc/arrow-swap.js) */
function swapNote(s) {
  if (s.already) return tx`Skeleton Master Chestplate уже надет: стрелы не тратятся, +5% урона стрелами.`;
  const delta = `${s.deltaPct >= 0 ? '+' : ''}${s.deltaPct}%`;
  return tx`Skeleton Master Chestplate вместо ${s.fromName}: средний удар ${num(s.before)} → ${num(s.after)} (${delta}), стрелы не тратятся.`;
}

/** Вещи для заходов (Spirit Mask, Bonzo's Mask, Wither Cloak …): есть ли у игрока, этап и цена */
export function essentialsView(ctx, list) {
  const cat = ctx.catalog;
  const guest = !!ctx.m?.guest;
  const market = !noMarket(ctx);
  return {
    type: 'tiles', size: 'sm',
    items: list.map(e => {
      const have = !guest && (ctx.has(e.id) || (e.alt || []).some(a => ctx.has(a)));
      const price = market ? ctx.price(e.id) : 0;
      // за свою валюту у NPC (Spring Boots — Bingo за 150 Bingo Points, на аукционе они за сотни миллионов): справочник
      const shop = (cat?.items?.[e.id]?.sources || []).map(x => cat.sources?.[x]).find(s => s?.kind === 'npc_shop' && !(s.coins > 0) && s.inputs?.length);
      return {
        open: e.id, key: e.id, icon: e.id, name: cat ? nameOf(cat, e.id) : ctx.name(e.id),
        sub: STAGE_RU[stageOf(cat, e.id)] || '',
        chip: guest ? null : have ? { text: 'есть', tone: 'good' } : { text: 'нет', tone: 'warn' },
        state: have ? 'done' : undefined,
        text: e.hint,
        ...(!have && (price || shop) ? { facts: [...(price ? [[tx`Цена`, tx`~${fmtCoins(price)}`]] : []), ...(shop ? [[tx`У NPC ${npcName(cat, shop.by)}`, costLine(shop.inputs)]] : [])] } : {}),
      };
    }),
  };
}

/** Твой сет для данжей по частям: звёзды, насколько прокачано и что улучшить дальше */
export function setView({ plan, lo, slotRu }) {
  return {
    type: 'tiles', size: 'sm',
    head: [
      { label: tx`Witherborn`, value: tx`${lo.wither}/4`, tone: lo.witherborn ? 'good' : 'warn' },
      ...(plan.cost ? [{ label: tx`Ближайшие улучшения`, value: tx`~${fmtCoins(plan.cost)}` }] : []),
    ],
    items: plan.rows.map(r => ({
      open: r.id, key: r.slot, icon: r.id, name: r.name, sub: slotRu[r.slot],
      chip: r.score == null ? null : { text: tx`${r.score}%`, tone: r.score >= 90 ? 'good' : r.score >= 60 ? 'warn' : 'bad' },
      state: r.score != null && r.score >= 90 ? 'done' : undefined,
      ...(r.score != null ? { bar: r.score / 100 } : {}),
      facts: [[tx`Звёзды`, r.stars], [tx`Дальше`, r.nextList || (r.score == null ? '—' : tx`доведено`)]],
    })),
  };
}

/** Wither и Undead Essence в гайде Dungeons: запас, сколько даёт твой этаж, ближайший перк и звезда */
export function dungeonEssenceView(ctx, { ess, floor }) {
  const fl = floorIndex(ctx.catalog)?.get(floor) || null;
  const guest = !!ctx.m?.guest;
  const items = ['WITHER', 'UNDEAD'].map(t => {
    const e = ess?.types.find(x => x.type === t);
    if (!e) return null;
    const perk = e.perks.filter(p => p.next != null).sort((a, b) => a.next - b.next)[0];
    const star = e.stars[0];
    const per = fl?.essence?.[t];
    return {
      open: e.id, key: t, icon: e.id, name: tx`${e.ru} Essence`,
      ...(guest ? {} : { value: tx`${num(e.amount)} шт.` }),
      chip: guest ? null : e.buyable ? { text: tx`хватает на ${e.buyable} ${plural(e.buyable, 'уровень', 'уровня', 'уровней')} перков`, tone: 'good' } : null,
      facts: [
        ...(per ? [[tx`За заход на ${floor}`, tx`${per.min}–${per.max}, в дорогих сундуках больше`]] : []),
        [tx`Перки`, tx`${e.perkDone} из ${e.perks.length} до конца`],
        ...(perk ? [[tx`Ближайший перк`, tx`${perk.name} ${perk.level + 1} за ${num(perk.next)}`]] : []),
        ...(!guest && star ? [[tx`Звезда`, tx`${star.name}: ${star.stars} → ${star.stars + 1} за ${num(star.next)}`]] : []),
      ],
      text: t === 'WITHER' ? tx`Звёзды на вещах F7 и Master Mode и перки Forbidden: статы навсегда и везде.` : tx`Звёзды на вещах F1–F6 и перки для данжей: статы, Looting, Boss Luck.`,
      link: { guide: 'essence', label: tx`Все Essence и перки` },
    };
  }).filter(Boolean);
  return items.length ? { type: 'tiles', items } : null;
}

/** Таблица счёта «Из чего 300 очков» карточками */
export const scoreView = () => ({ type: 'tiles', size: 'sm', items: SCORE_ROWS.map(([a, b, c], i) => ({ key: `s${i}`, name: a, chip: { text: b, tone: i < 3 ? 'good' : 'muted' }, text: c })) });
/** Блессинги карточками */
export const blessingsView = () => ({ type: 'tiles', size: 'sm', items: BLESSINGS.map(([a, b, c], i) => ({ key: `b${i}`, name: a, facts: [[tx`Статы`, b], [tx`Откуда`, c]] })) });
/** Абзацы карточками: первая фраза до двоеточия — заголовок */
export function linesView(lines, names = []) {
  return { type: 'tiles', items: lines.filter(Boolean).map((t, i) => ({ key: `l${i}`, name: names[i] || tx`Совет ${i + 1}`, text: t })) };
}
/** Шаги (Blood Room) карточками */
export const stepsTiles = sec => ({ type: 'tiles', items: (sec.items || []).map((x, i) => ({ key: `s${i}`, name: tx`${i + 1}. ${x.title}`, text: Array.isArray(x.text) ? x.text[0] : x.text || '', hint: Array.isArray(x.text) ? x.text.slice(1).join(' ') : '' })) });

/** «Твой счёт по этажам» карточками: лучший счёт и оценка, норма секретов и времени для S+, рекорд S+ */
export function scoreFloorsView(ctx, d) {
  const guest = !!ctx.m?.guest;
  const items = [];
  for (const master of [false, true]) {
    const done = master ? d.masterFloors || {} : d.floors || {};
    const best = master ? d.masterBestScore || {} : d.bestScore || {};
    const fast = master ? d.masterFastestSPlus || {} : d.fastestSPlus || {};
    for (let f = 1; f <= 7; f++) {
      const runs = n(done[f]);
      if (master && !runs) continue;
      const score = n(best[f]);
      const r = rankOf(score);
      const tone = r === 'S+' ? 'good' : r === 'S' ? 'warn' : 'bad';
      items.push({
        key: floorKey(f, master), name: floorKey(f, master),
        chip: guest || !runs ? null : score ? { text: tx`${Math.round(score)} · ${r}`, tone } : { text: 'счёта нет', tone: 'muted' },
        state: guest ? undefined : r === 'S+' ? 'done' : runs ? 'next' : 'off',
        facts: [[tx`Секреты`, tx`${master ? 100 : SECRET_REQ[f]}%`], [tx`Время`, tx`до ${master ? SPEED_MIN_M[f] : SPEED_MIN[f]} мин`], ...(!guest && mmss(fast[f]) ? [[tx`Рекорд S+`, mmss(fast[f])]] : [])],
      });
    }
  }
  return { type: 'tiles', size: 'sm', items };
}

// Сундуки награды: требования и базовая цена (вики, Dungeon Reward Chest, сверено 04.12.2026)
const CHEST_INFO = [
  ['Wood Chest', 'Победа над боссом.', 'бесплатно'],
  ['Gold Chest', 'Победа над боссом.', 'F1 — 25 тыс., F2 — 50 тыс., F3–F7 — 100 тыс.'],
  ['Diamond Chest', 'Победа над боссом.', 'F1 — 50 тыс., F2 — 100 тыс., F3–F7 — 250 тыс.'],
  ['Emerald Chest', 'Счёт от 230 (A).', 'F1 — 100 тыс., F2 — 250 тыс., F3–F7 — 500 тыс.'],
  ['Obsidian Chest', 'Счёт от 270 (S).', 'F1 — 250 тыс., F2 — 500 тыс., F3–F7 — 1 млн'],
  ['Bedrock Chest', 'Счёт от 300 (S+), только F5–F7.', '2 млн'],
];
export const CHEST_RULES = [
  'За заход можно забрать один сундук; Dungeon Chest Key даёт открыть второй.',
  'Kismet Feather один раз меняет содержимое сундука.',
  'Чтобы открывать сундуки, нужен Class Milestone 2 за заход.',
  'Неоткрытые сундуки хранит Croesus в Dungeon Hub: 72 часа, не больше 60 заходов.',
  'На F7 сундуки открываются по фазам боя: Gold — за Maxor, Diamond — за Storm, Emerald — за Goldor, Obsidian — за Necron.',
];
export function chestsView() {
  return {
    type: 'tiles', size: 'sm',
    items: CHEST_INFO.map(([name, need, cost], i) => ({ key: `c${i}`, name, chip: i >= 3 ? { text: i === 5 ? 'S+' : i === 4 ? 'S' : 'A', tone: i === 5 ? 'good' : 'warn' } : null, facts: [[tx`Когда появляется`, need], [tx`Базовая цена`, cost]] })),
  };
}

// Что нового на этаже и как идёт бой с боссом (вики, страницы The Catacombs - Entrance … Floor VII, сверено 04.12.2026)
export const FLOOR_TIPS = {
  0: 'Босса нет: заход кончается победой над The Watcher, сундуков награды тоже нет. Погибшего возрождает через 50 секунд.',
  1: 'С этого этажа после босса появляются сундуки награды. Погибшего возрождает через 50 секунд.',
  2: 'Scarf приходит с четырьмя Undead: Archer, Mage, Priest и Warrior. Погибшего возрождает через 95 секунд.',
  3: 'Сам игрок больше не возрождается. Появляются Trap Room, загадки Boulder и Ice Path, минибоссы Shadow Assassin и King Midas.',
  4: 'Вернуть погибшего может только Revive Stone или класс Healer. Thorn: за каждые 25 убитых Spirit Animals выходит Spirit Bear, с него падает Spirit Bow; 4 попадания из этого лука убивают босса.',
  5: 'С этого этажа при S+ появляется Bedrock Chest. Livid прячется среди клонов: настоящий тот, чей цвет имени совпадает с цветом блока на потолке.',
  6: 'Sadan идёт в три фазы: Terracotta (120 секунд, каждое убийство снимает секунду), четыре гиганта, потом The Giant One. Один из секретов — Mimic: за него +2 к счёту.',
  7: 'Четыре фазы: Maxor (принеси Energy Crystals и заведи его под луч), Storm (раздави колонной), Goldor (Terminals и устройства), Necron. Почти все телепорты в бою отключены.',
};
export const MASTER_TIPS = {
  2: 'Undead у Scarf приходят по два каждого вида, всего восемь.',
  4: 'Thorn: Spirit Bear выходит за 30 убийств, а попаданий из Spirit Bow нужно 6.',
};
