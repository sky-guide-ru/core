// «Как получить» для страницы вики: источники справочника → способы, каждый — короткая цепочка шагов.
// Чистые функции над готовым справочником (buildCatalog). Тексты шагов собирает сайт по полю kind.
import { summonFor, APPEARS } from './data/spawn.js';
import { CHEST_FALLBACK } from '../catalog/sources/neu.js';
import { lootKind } from '../catalog/ids.js';
import { KUUDRA_TIERS as KUUDRA_TIER_FACTS } from '../catalog/armor.js';
import { ISLANDS, islandName } from '../lib/live-status.js';
import { ru, both } from '../../i18n/msg.js';
import { obtainRu } from '../catalog/obtain-text.js';
import { onlyIn } from '../catalog/modes.js';
import { KINGS } from '../calendar/kings.js';
import fs from 'node:fs';

const ORDER = { craft: 1, forge: 2, npc_shop: 3, trade: 4, kat: 5, drop: 6, dungeon_chest: 6, kuudra_chest: 6, boss_collection: 6.5, fishing: 7, found: 8, event: 9, lore: 10, anvil: 11, prestige: 2, obtainment: 12 };
export const strip = s => String(s || '').replace(/§./g, '').trim();
export const nodeOf = (cat, id) => cat.nodes?.[id] || null;
export const itemRef = (cat, id, count) => { const c = cat.items?.[id]; return { id, name: c?.name || id, rarity: c?.rarity || null, ...(c?.kind === 'pet' ? { pet: true } : {}), ...(count && count !== 1 ? { count } : {}) }; };

/** «3% per Summoning Eye» → { chance: 0.03, per: 'SUMMONING_EYE' } */
export function parseChance(s, cat) {
  if (s.chance != null) return { chance: s.chance };
  const m = /^([\d.]+)\s*%\s*per\s+(.+)$/i.exec(String(s.chanceText || '').trim());
  if (!m) return { chance: null, text: s.chanceText || null };
  const name = m[2].trim().toLowerCase();
  const per = Object.values(cat.items || {}).find(c => String(c.name || '').toLowerCase() === name)?.id || null;
  return { chance: Number(m[1]) / 100, per, perName: m[2].trim() };
}

/** Название острова, как в игре: у ноды справочника вместо него бывает цель плана («Первый Ender Dragon» — это The End) */
export const placeOfIsland = (cat, id) => ISLANDS[id] || nodeOf(cat, `island:${id}`)?.title || islandName(id);

/** Сырой ключ места из справочника («island:crimson_isle», «event:spooky», «mining_3», «lava») → название, как в игре */
const LIQUID = { any: 'любой водоём', water: 'вода', lava: 'лава' };
export function placeName(cat, where) {
  const w = String(where || '');
  if (!w) return null;
  if (LIQUID[w]) return LIQUID[w];
  const isl = /^(?:island:)?(\w+)$/.exec(w)?.[1];
  if (isl && nodeOf(cat, `island:${isl}`)) return placeOfIsland(cat, isl);
  const node = nodeOf(cat, w);
  if (node?.title) return node.title;
  // ключа нет в графе: «island:lotus_atoll» → «Lotus Atoll»; свободный текст («Runic mobs») остаётся как есть
  const m = /^(?:island|event):(.+)$/.exec(w);
  return m ? m[1].replace(/_/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase()) : w;
}

const TROPHY = JSON.parse(fs.readFileSync(new URL('../catalog/data/trophy-facts.json', import.meta.url), 'utf8'));
const pctRu = p => `${String(+(p * 100).toFixed(p < 0.01 ? 2 : p < 0.1 ? 1 : 0)).replace('.', ',')}%`;
/** Trophy Fish: зона, условие, шанс вида и доля тира — из фактов справочника (catalog/data/trophy-facts.json) */
function trophyWay(cat, s) {
  const f = TROPHY[s.species] || {};
  const { roll, pity, need } = TROPHY._rules;
  const share = { diamond: roll.diamond, gold: (1 - roll.diamond) * roll.gold, silver: (1 - roll.diamond) * (1 - roll.gold) * roll.silver };
  share.bronze = 1 - share.diamond - share.gold - share.silver;
  const p = pctRu(share[s.tier]);
  const tier = s.tier === 'bronze' ? ru`Бронза — ${p} уловов этого вида: тир выпадает отдельным броском.`
    : s.tier === 'silver' ? ru`Серебро — ${p} уловов этого вида.`
    : s.tier === 'gold' ? ru`Золото — ${p} уловов этого вида; ${pity.gold}-й улов вида даёт золото наверняка, если его ещё не было.`
    : ru`Алмаз — ${p} уловов этого вида; ${pity.diamond}-й улов вида даёт алмаз наверняка, если его ещё не было.`;
  const fixed = f.golden || f.mana;
  // вид без зоны: говорим прямо, что место любое (кроме привязанных к Sulphur Ore и извержению вулкана)
  const anywhere = !s.zones?.length && !s.coords?.length && f.group !== 'sulphur' && s.species !== 'gusher';
  return {
    liquid: s.liquid || 'lava', zones: s.zones || [], chance: fixed ? null : s.chance ?? null,
    ...(f.golden ? { chanceText: 'примерно одна за 8–12 минут рыбалки' } : f.mana ? { chanceText: 'шанс = мана ÷ 1000 %' } : {}),
    notes: [
      ...(anywhere ? ['Зона не важна: клюёт в любой лаве Crimson Isle.'] : []),
      ...(fixed ? [] : ['Стат Trophy Chance умножает шанс вида: база × (1 + стат/100).']),
      tier,
      need,
      ...(s.coords?.length ? [s.coords[0].kind === 'geyser' ? 'Гейзер каждые 10 минут переходит в одну из этих точек.' : 'Координаты — ориентир: точная зона видна на табло справа.'] : []),
    ],
    ...(s.bait ? { bait: itemRef(cat, s.bait) } : {}),
    ...(s.coords?.length ? { coords: s.coords } : {}),
    ...((s.zones?.length || s.coords?.length) && cat.maps?.crimson_isle ? { map: 'crimson_isle' } : {}),
    guide: { path: 'guides/trophy', block: 'fish', label: 'Все 18 видов и личный шанс — в гайде Trophy Fish' },
  };
}

/** Где стоит NPC, если у острова есть схема: { coords: [{ x, y, z, kind: 'npc' }], map } — карточка рисует точку и путь от warp */
function npcSpot(cat, n) {
  return n?.x != null && n?.z != null && cat.maps?.[n.island] ? { coords: [{ x: n.x, y: n.y, z: n.z, kind: 'npc' }], map: n.island } : {};
}

/** Сундук данжа из пометок NEU: «Found in: Bedrock Chest», «Chest Price: 25,000,000 coins» */
function chestOf(extra = []) {
  let chest = null, cost = null;
  for (const raw of extra) {
    const l = strip(raw);
    let m = /^Found in:\s*(.+)$/i.exec(l); if (m) chest = m[1].trim();
    m = /^Chest Price:\s*([\d,]+)/i.exec(l); if (m) cost = Number(m[1].replace(/,/g, ''));
  }
  return chest ? { chest, cost } : null;
}

/** Общее имя группы мобов: «Unstable Ender Dragon», «Wise Ender Dragon» → «Ender Dragon» */
export function groupName(names) {
  const w = names.map(n => String(n).split(/\s+/));
  const out = [];
  for (let i = 1; i <= Math.min(...w.map(x => x.length)); i++) {
    const word = w[0][w[0].length - i];
    if (w.every(x => x[x.length - i] === word)) out.unshift(word); else break;
  }
  return out.length ? out.join(' ') : names[0];
}

export function mobInfo(cat, mobId) {
  const n = nodeOf(cat, `mob:${mobId}`) || {};
  const isl = n.panorama ? nodeOf(cat, `island:${n.panorama}`) : null;
  const spawns = spawnIndex(cat).get(`mob:${mobId}`) || [];
  const floors = spawns.filter(f => f.startsWith('floor:')).map(f => f.slice(6));
  const slayer = spawns.find(f => f.startsWith('slayer_boss:'))?.slice(12) || null;
  return { id: mobId, name: n.name || n.title || mobId, level: n.level ?? null, island: isl ? { id: n.panorama, name: placeOfIsland(cat, n.panorama) } : null, floors, slayer };
}

const KUUDRA_TIERS = KUUDRA_TIER_FACTS.map(t => t.key);
const ESSENCE_ORDER = { dungeon_chest: 2, kuudra_chest: 2, salvage: 3, drop: 5 };
/** Кто разбирает вещи на Essence (вики, Salvaging и страницы NPC) */
const SALVAGE_NPC = { ESSENCE_WITHER: 'Malik', ESSENCE_UNDEAD: 'Malik', ESSENCE_DRAGON: 'Tyzzo', ESSENCE_SPIDER: 'Spider Tamer', ESSENCE_ICE: 'Frozen Alex',
  ESSENCE_GOLD: 'Marigold', ESSENCE_DIAMOND: 'Gemma', ESSENCE_CRIMSON: 'Igor', ESSENCE_FOREST: 'Rosemary' };

/** ['F5','F6','F7','M7'] → ['F5–F7', 'M7']: подряд идущие этажи — диапазоном */
export function floorRanges(floors) {
  const out = [];
  for (const m of ['F', 'M']) {
    const n = floors.filter(f => f[0] === m).map(f => +f.slice(1)).sort((a, b) => a - b);
    for (let i = 0; i < n.length; i++) {
      let j = i;
      while (j + 1 < n.length && n[j + 1] === n[j] + 1) j++;
      out.push(j - i >= 2 ? `${m}${n[i]}–${m}${n[j]}` : `${m}${n[i]}`, ...(j - i === 1 ? [`${m}${n[j]}`] : []));
      i = j;
    }
  }
  return out;
}

/** Босс этажа: floor:F7 → NECRON_BOSS (по связи «появляется» в графе) */
function bossOfFloor(cat, floor) {
  if (!floor) return null;
  const e = (cat.edges || []).find(x => x.type === 'spawns' && x.from === `floor:${floor}` && String(x.to).startsWith('mob:'));
  return e ? e.to.slice(4) : null;
}

export function spawnIndex(cat) {
  if (cat._spawnIdx) return cat._spawnIdx;
  const idx = new Map();
  for (const e of cat.edges || []) if (e.type === 'spawns') { if (!idx.has(e.to)) idx.set(e.to, []); idx.get(e.to).push(e.from); }
  Object.defineProperty(cat, '_spawnIdx', { value: idx, enumerable: false });
  return idx;
}

/** Самый надёжный дроп предмета (для шага «добудь X»): с наибольшим шансом */
export function bestDrop(cat, itemId) {
  const src = (cat.items?.[itemId]?.sources || []).map(s => cat.sources?.[s]).filter(s => s?.kind === 'drop');
  return src.sort((a, b) => (b.chance ?? 0) - (a.chance ?? 0))[0] || null;
}

/** Шаги перед боем с мобом: как он появляется */
function preSteps(cat, mobId, depth = 0) {
  const steps = [];
  const ap = APPEARS[mobId];
  if (ap) steps.push({ kind: 'appears', mob: mobInfo(cat, mobId), from: ap.from.map(id => mobInfo(cat, id)), oneIn: ap.oneIn, place: ap.place });
  const sm = summonFor(mobId);
  if (sm) {
    const d = depth < 1 ? bestDrop(cat, sm.item) : null;
    if (d) steps.push(...preSteps(cat, d.by, depth + 1), { kind: 'get', item: itemRef(cat, sm.item), from: mobInfo(cat, d.by), chance: d.chance });
    steps.push({ kind: 'summon', item: itemRef(cat, sm.item, sm.count), place: sm.place, shared: !!sm.shared, group: sm.group });
  }
  return steps;
}

/** Все способы получить вещь: [{ kind, steps[], chance?, ... }], по порядку: крафт → NPC → дроп → прочее */
export function waysFor(id, cat) {
  spawnIndex(cat);
  const card = cat.items?.[id];
  if (!card) return [];
  const src = (card.sources || []).map(s => cat.sources?.[s]).filter(Boolean);
  const ways = [];
  // Дроп: одинаковый шанс с похожих мобов одного острова — один способ («Ender Dragon, 7 видов»)
  const drops = new Map();
  for (const s of src.filter(s => s.kind === 'drop')) {
    const mob = mobInfo(cat, s.by);
    const ch = parseChance(s, cat);
    const chest = chestOf(s.extra);
    // Essence с мобов Catacombs: одинаковый шанс — один способ «Убивай мобов в Catacombs» со списком мобов
    const essDungeon = /^ESSENCE_/.test(id) && mob.island?.id === 'dungeon' && !chest;
    const key = chest ? `chest|${s.by}|${chest.chest}` : essDungeon ? `ess|dungeon|${ch.chance}` : `${ch.chance}|${ch.per || ''}|${mob.island?.id || ''}|${summonFor(s.by)?.group || mob.name}`;
    if (!drops.has(key)) drops.set(key, { s, mobs: [], chances: [], ch, chest, essDungeon });
    const g = drops.get(key);
    if (!g.mobs.some(m => m.id === mob.id || m.name === mob.name)) g.mobs.push(mob);
    if (ch.chance != null) g.chances.push(ch.chance);
  }
  for (const g of drops.values()) {
    const first = g.mobs[0];
    const group = g.mobs.length > 1 ? groupName(g.mobs.map(m => m.name)) : null;
    const base = { chance: g.chances.length ? Math.min(...g.chances) : null, chanceMax: g.chances.length > 1 ? Math.max(...g.chances) : null, per: g.ch.per ? itemRef(cat, g.ch.per) : null, chanceText: g.ch.chance == null ? g.ch.text || null : null };
    if (g.chest) {
      const floors = first.floors;
      ways.push({ kind: 'dungeon_chest', ...base, steps: [
        { kind: 'floor', floors, boss: first },
        { kind: 'chest', chest: g.chest.chest, cost: g.chest.cost, ...base },
      ] });
      continue;
    }
    if (g.essDungeon && g.mobs.length > 1) {
      ways.push({ kind: 'drop', ...base, steps: [
        { kind: 'kill', mobs: g.mobs, group: 'мобов в Catacombs', island: null, slayer: null, floors: floorRanges([...new Set(g.mobs.flatMap(m => m.floors))]), ...base },
      ] });
      continue;
    }
    ways.push({ kind: 'drop', ...base, steps: [
      ...preSteps(cat, first.id),
      { kind: 'kill', ...(lootKind(first.id) ? { what: lootKind(first.id) } : {}), mobs: g.mobs, group, island: first.island, slayer: first.slayer, floors: floorRanges(first.floors), ...base },
    ] });
  }
  // Сундук Catacombs: один сундук на всех этажах — один способ («Пройди F7 или M7 → открой Bedrock Chest»), шанс — от и до
  const chests = new Map();
  for (const s of src.filter(s => s.kind === 'dungeon_chest' && !s.perRun)) {
    const f = String(s.where || '').replace(/^floor:/, '');
    const key = s.chest || '';
    if (!chests.has(key)) chests.set(key, { floors: [], chances: [], costs: [], chest: s.chest || null, bosses: new Set() });
    const g = chests.get(key);
    if (f && !g.floors.includes(f)) g.floors.push(f);
    if (s.chance != null) g.chances.push(s.chance);
    if (s.coins != null) g.costs.push(s.coins);
    const b = s.by || bossOfFloor(cat, f);
    if (b) g.bosses.add(b);
  }
  for (const g of chests.values()) {
    const base = { chance: g.chances.length ? Math.min(...g.chances) : null, chanceMax: g.chances.length > 1 ? Math.max(...g.chances) : null, per: null, chanceText: null };
    // босс — только когда все этажи одного номера (F7 и M7 — Necron)
    const boss = g.bosses.size === 1 && new Set(g.floors.map(f => f.slice(1))).size === 1 ? [...g.bosses][0] : null;
    ways.push({ kind: 'dungeon_chest', ...base, steps: [
      { kind: 'floor', floors: floorRanges(g.floors), boss: boss ? mobInfo(cat, boss) : null },
      { kind: 'chest', chest: g.chest || CHEST_FALLBACK[g.floors[0]?.slice(1)] || 'Bedrock Chest', cost: g.costs.length ? Math.min(...g.costs) : null, ...base },
    ] });
  }
  // Essence: есть в каждом сундуке награды — одна строка «сколько за забег» от первого этажа (тира) до последнего
  for (const kind of ['dungeon_chest', 'kuudra_chest']) {
    const per = src.filter(s => s.kind === kind && s.perRun);
    if (!per.length) continue;
    const place = s => String(s.where).replace(/^(floor|kuudra):/, '');
    const cap1 = t => t[0].toUpperCase() + t.slice(1);
    const lo = per.reduce((a, s) => (s.count < a.count ? s : a)), hi = per.reduce((a, s) => ((s.countMax ?? s.count) > (a.countMax ?? a.count) ? s : a));
    const where = kind === 'kuudra_chest'
      ? KUUDRA_TIERS.filter(t => per.some(s => place(s) === t)).map(cap1).join(', ')
      : floorRanges(per.map(place)).join(', ');
    const a = kind === 'kuudra_chest' ? cap1(place(lo)) : place(lo), b = kind === 'kuudra_chest' ? cap1(place(hi)) : place(hi);
    ways.push({ kind, where: `${kind === 'kuudra_chest' ? 'kuudra' : 'floor'}:${where}`, chance: 1, perRun: true,
      text: kind === 'kuudra_chest'
        ? ru`Есть в каждом сундуке после Kuudra: от ${lo.count} шт. на ${a} до ${hi.countMax ?? hi.count} шт. на ${b} за забег.`
        : ru`Есть в каждом сундуке награды: от ${lo.count} шт. на ${a} до ${hi.countMax ?? hi.count} шт. на ${b} за забег, в дорогих сундуках больше.` });
  }
  // Salvage: какие вещи разбираются на эту Essence — самые выгодные впереди
  for (const s of src.filter(s => s.kind === 'salvage')) {
    const top = s.inputs[0];
    const places = [...new Set((s.places || []).map(p => (p === 'npc' ? SALVAGE_NPC[id] : p)).filter(Boolean))];
    const where = places.length > 1 ? ru`${places[0]} или ${places[1]}` : places[0];
    const name = itemRef(cat, top.id).name;
    ways.push({ kind: 'salvage', inputs: s.inputs.slice(0, 5).map(i => itemRef(cat, i.id)),
      text: where
        ? ru`Разобрать у ${where}. Больше всего даёт ${name} — ${top.essence} шт., всего подходящих вещей: ${s.inputs.length}.`
        : ru`Больше всего даёт ${name} — ${top.essence} шт., всего подходящих вещей: ${s.inputs.length}.` });
  }
  // Сундук Kuudra: все тиры одной строкой («Basic, Hot, Burning»), шанс — от и до
  const kt = src.filter(s => s.kind === 'kuudra_chest' && !s.perRun);
  if (kt.length) {
    const tiers = KUUDRA_TIERS.filter(t => kt.some(s => s.where === `kuudra:${t}`));
    const ch = kt.map(s => s.chance).filter(c => c != null);
    ways.push({ kind: 'kuudra_chest', count: 1, inputs: [], where: `kuudra:${tiers.map(t => t[0].toUpperCase() + t.slice(1)).join(', ')}`, chest: null, cost: null,
      chance: ch.length ? Math.min(...ch) : null, ...(ch.length > 1 && Math.max(...ch) !== Math.min(...ch) ? { chanceMax: Math.max(...ch) } : {}) });
  }
  // Boss Collection: вещь наверняка, без сундука. У Recombobulator 3000 такая награда у каждого босса — одна строка
  const bc = src.filter(s => s.kind === 'boss_collection');
  if (bc.length) {
    const s = bc[0], f = x => String(x.where).replace('floor:', '');
    ways.push({ kind: 'obtainment', count: 1, inputs: [], rank: ORDER.boss_collection, text: bc.length > 1
      ? ru`${s.kills} побед над боссом этажа, ${f(s)}–${f(bc.at(-1))}. Награда Boss Collection, у каждого босса своя: забрать можно один раз.`
      : ru`${s.kills} побед над ${s.boss} (${f(s)}). Награда Boss Collection: забрать можно один раз.` });
  }
  for (const s of src) {
    if (['drop', 'dungeon_chest', 'kuudra_chest', 'boss_collection', 'salvage'].includes(s.kind)) continue;
    // «Recipe unlocked from Piggy Bank» у самого Piggy Bank ничего не объясняет (как obtainmentOf в lib/item-props.js): рецепт уже в списке
    if (s.kind === 'obtainment' && src.length > 1 && s.refs?.length && s.refs.every(r => r.kind === 'recipe_unlock')) continue;
    const inputs = (s.inputs || []).map(i => itemRef(cat, i.id, i.count));
    const by = s.by ? nodeOf(cat, `npc:${s.by}`) : null;
    const npc = by ? { id: s.by, name: strip(by.title).replace(/\s*\(NPC\)$/, ''), island: by.island ? { id: by.island, name: nodeOf(cat, `island:${by.island}`)?.title || by.island } : null } : null;
    const w = { kind: s.kind, count: s.count || 1, inputs };
    if (s.kind === 'craft') Object.assign(w, { req: s.req ? strip(s.req).replace(/^Requires:\s*/i, '') : null, station: s.station || null, unlock: s.unlock || null });
    else if (s.kind === 'forge') Object.assign(w, { coins: s.coins || 0, duration: s.duration || 0 });
    else if (s.kind === 'npc_shop') Object.assign(w, { coins: s.coins || 0, npc }, npcSpot(cat, by));
    else if (s.kind === 'trade') Object.assign(w, { npc }, npcSpot(cat, by));
    else if (s.kind === 'kat') Object.assign(w, { coins: s.coins || 0, duration: s.duration || 0 });
    // NPC торгует не всегда (справочник: event у NPC или у вещи → where 'event:…' и condition, catalog/shops.js offerTerms) — когда, как на карточке вещи
    if ((s.kind === 'npc_shop' || s.kind === 'trade') && s.by && /^event:/.test(s.where || '')) w.notes = [ru`Продаёт не всегда: ${s.condition || onlyIn(s.where.slice(6))}.`];
    // обмен жителя Stranded, которого нет в таблице обменов вики, а есть в её истории (feature-facts villagerTrades was): цена — со строки вещи, которую он заменил
    if (s.kind === 'trade' && !s.by && s.was) w.notes = [ru`Только на Stranded, у жителя (Villager) своего острова. Цена — со старой строки вики, где этот обмен давал ${itemRef(cat, s.was).name}: проверь в меню обменов.`];
    else if (['lore', 'event', 'found', 'fishing'].includes(s.kind)) {
      Object.assign(w, { where: s.where || null, place: placeName(cat, s.where), zone: s.zone || null, chance: s.chance ?? null });
      // «lava», «water», «any» — не место, а где плавает поплавок
      if (s.kind === 'fishing' && LIQUID[s.where]) Object.assign(w, { liquid: s.where, place: null });
      if (s.kind === 'fishing' && s.tier) Object.assign(w, trophyWay(cat, s));
    }
    else if (s.kind === 'dungeon_chest' || s.kind === 'kuudra_chest') Object.assign(w, { where: s.where, chest: s.chest || null, cost: s.coins ?? null, chance: s.chance ?? null });
    else if (s.kind === 'prestige') Object.assign(w, { note: s.note || null, essence: s.essence || [] });
    // остальное (obtainment и новые виды): текст Hypixel «где взять», если есть, — по-русски с английской парой для /en/
    if (s.text) w.text = s.kind === 'obtainment' && s.from === 'hypixel' ? both(obtainRu(s.text), s.text) : s.text;
    // King Talisman: где сидят короли — точка на схеме и путь от warp, как у NPC
    if (s.kind === 'obtainment' && id === KINGS.reward) Object.assign(w, { zone: KINGS.zone, place: placeOfIsland(cat, KINGS.island) }, npcSpot(cat, KINGS));
    if (s.rank != null) w.rank = s.rank;
    ways.push(w);
  }
  // самый вероятный дроп (и сундук) — первым среди своих
  ways.sort((a, b) => (a.kind === b.kind && (a.kind === 'drop' || a.kind === 'dungeon_chest') ? (b.chance ?? 0) - (a.chance ?? 0) : 0));
  // одинаковые способы (NPC продаёт одно и то же в двух местах) не повторяем
  const seen = new Set();
  // Essence: сундуки за забег → главные способы → Salvage → прочие способы → дроп с мобов
  const order = /^ESSENCE_/.test(id) ? w => (w.perRun ? 1 : w.rank ?? ESSENCE_ORDER[w.kind] ?? 4) : w => w.rank ?? ORDER[w.kind] ?? 20;
  return ways.filter(w => { const k = JSON.stringify(w); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => order(a) - order(b));
}
