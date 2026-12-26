// Связь графа плана со справочником (`catalog/`): откуда берётся вещь, считается по рёбрам справочника, а не по своей копии.
// Справочник подключает тот, у кого он есть (api — живой, тесты — срез `test/fixtures/plan-catalog.json`): `setCatalog(cat)`.
// Без справочника источников у целей нет (план по уровням и этажам работает), но и межветочных рёбер от вещей тоже.
import { SLAYER_KEY_BY_BOSS } from '../catalog/bosses.js';
import { nodeStage, STAGES as CATALOG_STAGES } from '../catalog/stage.js';
import { isWornAccessory } from '../catalog/accessory-bag.js';
import COLL from '../collections/data/resource.json' with { type: 'json' };

let CAT = null;
let BY_OUT = null;
let SPAWN = null; // моб → этаж, где он появляется (рёбра spawns справочника)
/** Подключить справочник (результат buildCatalog) и пересобрать граф плана; null — отключить. */
export function setCatalog(cat) { CAT = cat || null; BY_OUT = null; }
export const getCatalog = () => CAT;
/** Узел справочника по id (или undefined) */
export const catalogNode = id => { const n = CAT?.nodes; return n instanceof Map ? n.get(id) : n?.[id]; };
// виды узлов справочника, которые в «Что делать» сами цели (остальные — условия на чужих целях)
export const GOAL_KINDS = new Set(['feature', 'faction', 'reputation', 'dojo', 'dojo_belt', 'rift_zone']);
// узлы прогресса: цели маршрута, у которых ветка, этап и название лежат в справочнике (data/progress-facts.json)
export const META_KINDS = ['hotm_level', 'hotf_level', 'garden_level', 'island'];
export const isCatalogGoal = id => GOAL_KINDS.has(catalogNode(id)?.kind);
// Справочник — истина: вещь, которую он пометил «вне игры» (рецепт убран, разовое событие, не вышла, админская), целью плана не бывает.
// Bingo/Stranded сюда не входят: это режим профиля, его проверяет feasible.js.
const GONE = new Set(['legacy', 'limited', 'unreleased', 'admin']);
/** Вещи нет в обычной игре по справочнику (labels.path.none) */
export const goneFromGame = id => { const p = CAT?.items?.[id]?.labels?.path; return p?.how === 'none' && GONE.has(p.none); };
/** Аксессуары-цели: линии из рёбер upgrades_to справочника и одиночные вещи с известным путём добычи: [{ root, chain: [id…], names: […] }], от младшей ступени к старшей */
export function accessoryLines() {
  if (!CAT) return [];
  // вещи вне игры (legacy: старые Personal Compactor 4000–7000 и т. п.) целью не бывают: справочник помечает их path.none; сломанный Piggy Bank — тоже
  const gone = id => goneFromGame(id) || isWornAccessory(id);
  const acc = id => CAT.items[id]?.category === 'ACCESSORY' && !gone(id);
  const next = new Map(), hasPrev = new Set();
  for (const e of CAT.edges || []) {
    if (e.type !== 'upgrades_to') continue;
    const a = e.from.replace(/^item:/, ''), b = e.to.replace(/^item:/, '');
    if (!acc(a) || !acc(b) || next.has(a)) continue;
    next.set(a, b); hasPrev.add(b);
  }
  const out = [];
  for (const root of next.keys()) {
    if (hasPrev.has(root)) continue;
    const chain = [root];
    for (let n = next.get(root); n && !chain.includes(n); n = next.get(n)) chain.push(n);
    if (chain.length >= 2) out.push({ root, chain, names: chain.map(c => String(CAT.items[c]?.name || c).replace(/§./g, '')) });
  }
  // одиночные аксессуары (без ступеней, напр. Personal Mining Compactor 4000): тоже цель, если справочник знает путь добычи
  for (const [id, it] of Object.entries(CAT.items)) {
    if (!acc(id) || next.has(id) || hasPrev.has(id)) continue;
    const p = it.labels?.path;
    if (!p?.how || p.how === 'none') continue;
    out.push({ root: id, chain: [id], names: [String(it.name || id).replace(/§./g, '')] });
  }
  return out;
}

/** Узлы справочника заданного вида */
export const catalogNodesOfKind = kind => { const n = CAT?.nodes; return (n instanceof Map ? [...n.values()] : Object.values(n || {})).filter(x => x.kind === kind); };
/** Требования из рёбер справочника (requires/next) к узлам-целям: { to → [from…] } */
export function catalogRequires() {
  const out = new Map();
  for (const e of CAT?.edges || []) {
    if (e.type !== 'requires' && e.type !== 'next') continue;
    if (!e.progress && !isCatalogGoal(e.to)) continue;
    const cur = out.get(e.to) || out.set(e.to, { needs: [] }).get(e.to);
    cur.needs.push(e.from);
    if (e.src && !cur.src) Object.assign(cur, { src: e.src, checked: e.checked, ...(e.note ? { note: e.note } : {}) });
  }
  return out;
}

const norm = id => String(id).replace(':', '-');
let COLLS = null, COLLS_OF; // коллекции и справочник, по которому собраны
/** Коллекции игры: id, как в рецептах и целях («LOG-2») → { name: 'Birch Log', cat: 'FORAGING' } — по узлам collection:* справочника, он берёт их у
 * Hypixel каждый день; чего в нём нет (или он не подключён) — из снимка того же ресурса */
export function collections() {
  if (COLLS && COLLS_OF === CAT) return COLLS;
  COLLS = new Map(); COLLS_OF = CAT;
  for (const [cat, c] of Object.entries(COLL.collections)) for (const [id, v] of Object.entries(c.items)) COLLS.set(norm(id), { name: v.name, cat });
  for (const n of catalogNodesOfKind('collection_tier')) if (n.tier === 1 && n.item) COLLS.set(norm(n.item), { name: n.title.replace(/ I$/, ''), cat: String(n.category).toUpperCase() });
  return COLLS;
}

const BOSS = SLAYER_KEY_BY_BOSS;
// моб справочника → цель маршрута, где его встречают (решение о маршруте, не факт о вещи)
const MOB_GOAL = { THUNDER_SC: 'mob:THUNDER_SC', LORD_JAWBUS_SC: 'mob:LORD_JAWBUS_SC', GHOST_MONSTER: 'island:mining_3', SUPERIOR_ENDER_DRAGON_BOSS: 'mob:SUPERIOR_ENDER_DRAGON_BOSS', SUPERIOR_LOST_ADVENTURER_MINIBOSS: 'mob:SUPERIOR_ENDER_DRAGON_BOSS',
  SCARED_SKELETON_MONSTER: 'floor:F0', MAGMA_SLUG_SC: 'item:STARTER_LAVA_ROD', MOOGMA_SC: 'item:STARTER_LAVA_ROD', LAVA_FLAME_SC: 'item:STARTER_LAVA_ROD', TAURUS_SC: 'item:STARTER_LAVA_ROD',
  LAVA_BLAZE_SC: 'item:STARTER_LAVA_ROD', LAVA_PIGMAN_SC: 'item:STARTER_LAVA_ROD' };
// остров справочника → цель маршрута, которая его открывает (пока цели — вехи графа; в куске C цель станет самим island:*)
const ISLAND_GOAL = { mining_3: 'island:mining_3', crystal_hollows: 'island:crystal_hollows', mineshaft: 'island:mineshaft', crimson_isle: 'island:crimson_isle', fishing_1: 'island:fishing_1', combat_3: 'island:combat_3', dungeon: 'floor:F0', garden: 'island:garden', galatea: 'feature:galatea' };
const EVENT_GOAL = { 'event:dark_auction': 'feature:dark_auction' };

const floorNum = f => (f.startsWith('floor:M') ? 10 : 0) + +f.slice(7);
const sourcesOf = id => {
  if (!CAT) return [];
  if (!BY_OUT) { BY_OUT = new Map(); SPAWN = new Map(); for (const e of CAT.edges || []) if (e.type === 'spawns') { const m = e.to.replace(/^mob:/, ''); if (!SPAWN.has(m) || floorNum(e.from) < floorNum(SPAWN.get(m))) SPAWN.set(m, e.from); } }
  if (!BY_OUT.has(id)) BY_OUT.set(id, (CAT.items[id]?.sources || []).map(s => CAT.sources[s]).filter(Boolean));
  return BY_OUT.get(id);
};

function trace(id, depth, seen, out, via) {
  if (seen.has(id) || depth > 5) return;
  seen.add(id);
  const list = sourcesOf(id);
  for (const s of list) {
    if (s.kind === 'dungeon_chest' && /^floor:[FM]\d$/.test(s.where || '')) out.push({ from: s.where, kind: 'dungeon_chest', via });
    else if (s.kind === 'drop') {
      const m = /^([A-Z_]+?)_(\d)_BOSS$/.exec(s.by || '');
      if (m && BOSS[m[1]]) out.push({ from: `slayer_boss:${BOSS[m[1]]}:${m[2]}`, kind: 'slayer_drop', via });
      else if (MOB_GOAL[s.by]) out.push({ from: MOB_GOAL[s.by], kind: 'mob_drop', via: via || id });
      else if (SPAWN.get(s.by)) out.push({ from: SPAWN.get(s.by), kind: 'mob_drop', via: via || id });
    } else if (s.kind === 'found' && ISLAND_GOAL[s.where]) out.push({ from: ISLAND_GOAL[s.where], kind: 'found', via: via || id });
    else if (s.kind === 'obtainment' && ISLAND_GOAL[s.where]) out.push({ from: ISLAND_GOAL[s.where], kind: 'found', via: via || id });
    else if (s.kind === 'kuudra_chest' && /^kuudra:\w+$/.test(s.where || s.by || '')) out.push({ from: s.where || s.by, kind: 'kuudra_chest', via: via || id });
    else if (s.kind === 'event' && EVENT_GOAL[s.where]) out.push({ from: EVENT_GOAL[s.where], kind: 'event', via: via || id });
    else if (s.kind === 'npc_shop') {
      const g = ISLAND_GOAL[CAT.nodes?.[`npc:${s.by}`]?.island];
      if (g) out.push({ from: g, kind: 'npc_shop', via: via || id });
      for (const inp of s.inputs || []) trace(inp.id, depth + 1, seen, out, via || inp.id);
    } else if (s.kind === 'craft' || s.kind === 'forge') {
      const h = s.kind === 'forge' && /HotM (\d+)/.exec(s.req || '');
      if (h) out.push({ from: `hotm:${h[1]}`, kind: 'forge', via: via || id });
      for (const inp of s.inputs || []) trace(inp.id, depth + 1, seen, out, via || inp.id);
    }
  }
  if (collections().has(norm(id)) && depth > 0) out.push({ from: `collection:${norm(id)}:1`, kind: 'collection', via });
}

/**
 * Откуда берётся вещь цели: список { from (цель-поставщик), kind, via }.
 * @param {string} id id вещи справочника
 * @param {string[]} [skip] вещи, в которые не заходим (своя линия аксессуаров)
 */
export function itemSources(id, skip = []) {
  // вещь вне игры по справочнику (legacy, разовое событие, не вышла, админская) — цель из неё не строим
  if (!CAT || goneFromGame(id)) return [];
  const out = [];
  trace(id, 0, new Set(skip), out, null);
  const seenKey = new Set();
  const key = o => (o.kind === 'slayer_drop' ? o.from.replace(/:\d$/, '') : o.kind === 'kuudra_chest' ? 'kuudra' : o.from); // у босса одного типа и у Kuudra — самый низкий тир
  const uniq = out.sort((a, b) => a.from.localeCompare(b.from)).filter(o => { const k = key(o); if (seenKey.has(k)) return false; seenKey.add(k); return true; });
  // этаж: самый ранний из тех, где вещь падает (в более поздних она есть и так)
  const floorKey = o => (/^floor:/.test(o.from) && (o.kind === 'dungeon_chest' || o.kind === 'mob_drop') ? `fl:${o.kind}` : null);
  const lowF = new Map();
  for (const o of uniq) { const k = floorKey(o); if (k && (!lowF.has(k) || floorNum(o.from) < floorNum(lowF.get(k).from))) lowF.set(k, o); }
  for (let i = uniq.length - 1; i >= 0; i--) { const k = floorKey(uniq[i]); if (k && lowF.get(k) !== uniq[i]) uniq.splice(i, 1); }
  const hot = uniq.filter(o => o.kind === 'forge'); // нужен только самый высокий HotM: нижние идут по цепочке HotM
  const top = hot.sort((a, b) => +b.from.slice(8) - +a.from.slice(8))[0];
  for (const o of hot) if (o !== top) uniq.splice(uniq.indexOf(o), 1);
  return skip.length ? uniq.slice(0, 6) : uniq;
}

const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 };
let COLL_NAMES = null, COLL_NAMES_OF = null;
/** id коллекции по имени из рецепта: «Helix Log» → HELIX_LOG; undefined — такой коллекции нет */
const collByName = name => {
  const all = collections();
  if (COLL_NAMES_OF !== all) { COLL_NAMES = new Map([...all].map(([id, c]) => [c.name.toLowerCase(), id])); COLL_NAMES_OF = all; }
  return COLL_NAMES.get(name.toLowerCase());
};
/** Откуда берётся питомец (рецепты NEU в справочнике на всех редкостях): { coll, slayer, floor, npc, mob, hotm, icon, name } или null, если питомца нет в справочнике */
export function petRecipe(type) {
  if (!CAT) return null;
  const rec = {};
  for (let r = 0; r <= 4; r++) {
    const id = `${type};${r}`;
    if (!CAT.items?.[id]) continue;
    rec.icon ||= id;
    for (const s of sourcesOf(id)) {
      let m;
      if (s.kind === 'craft' && (m = /Requires:? (\w+) Slayer (\d+)$/.exec(s.req || ''))) rec.slayer = { boss: m[1].toLowerCase(), level: +m[2] };
      else if (s.kind === 'craft' && (m = /Requires:? (.+) ([IVX]+)$/.exec(s.req || ''))) { const cid = collByName(m[1]); if (cid && ROMAN[m[2]]) rec.coll = { id: cid, tier: ROMAN[m[2]], req: s.req }; }
      else if (s.kind === 'dungeon_chest' && /^floor:[FM]\d$/.test(s.where || '')) rec.floor ||= s.where;
      else if (s.kind === 'npc_shop' && s.by) rec.npc = s.by.replace(/_NPC$/, '');
      else if (s.kind === 'forge') { const h = /HotM (\d+)/.exec(s.req || ''); if (h) rec.hotm = +h[1]; }
      else if (s.kind === 'drop' && s.by) rec.mob = s.by;
    }
  }
  if (!rec.icon) return null;
  rec.name = String(CAT.items[rec.icon].name).replace(/^\[Lvl [^\]]*\]\s*/, '').replace(/§./g, '').replace(/ Pet$/, '');
  return rec;
}

/** Этап вещи по полному пути добычи (решатель этапов справочника, labels.stage.from) или null */
export const itemStage = id => getCatalog()?.items?.[String(id).replace(/^item:/, '')]?.labels?.stage?.from || null;
/** Этап узла-условия (уровень скилла, Slayer, Catacombs, этаж, HotM, Kuudra…) по правилам справочника (catalog/stage.js nodeStage) или null */
export const conditionStage = id => { const n = nodeStage(id); return n == null ? null : CATALOG_STAGES[n] || null; };
const STAGE_RANK = id => CATALOG_STAGES.indexOf(id);
/** Поздний из двух этапов (null не считается) */
export const laterStage = (a, b) => (!a ? b || null : !b ? a : STAGE_RANK(b) > STAGE_RANK(a) ? b : a);
/** Этап ступени линии (лестница снаряжения, линия аксессуара): по справочнику — самая ранняя из вещей ступени,
 * без данных — запасной по месту в линии; ступень не раньше предыдущей (старшая вещь не бывает «раньше» младшей) */
export const stepStage = (items, prev, fallback) => {
  const own = (items || []).map(itemStage).filter(Boolean).sort((a, b) => STAGE_RANK(a) - STAGE_RANK(b))[0] || fallback || null;
  return laterStage(prev, own);
};

/** Рецепт крафта вещи по справочнику: { inputs: [{ id, name, count }], req } или null (нет рецепта) */
export function craftOf(id) {
  if (!CAT) return null;
  const s = (CAT.items?.[id]?.sources || []).map(x => CAT.sources?.[x]).find(x => x?.kind === 'craft');
  if (!s) return null;
  return { inputs: (s.inputs || []).map(i => ({ id: i.id, count: i.count, name: String(CAT.items?.[i.id]?.name || i.id).replace(/§./g, '') })), req: s.req || null };
}

/** Требование рецепта как нода графа: «Requires: Ender Pearl VIII» → collection:ENDER_PEARL:8; Slayer и HotM — их ноды; иначе null */
export function craftReqNode(id) {
  const req = craftOf(id)?.req || '';
  let m;
  if ((m = /Requires:? (\w+) Slayer (\d+)$/.exec(req))) return `slayer:${({ revenant: 'zombie', tarantula: 'spider', sven: 'wolf', voidgloom: 'enderman', inferno: 'blaze' })[m[1].toLowerCase()] || m[1].toLowerCase()}:${m[2]}`;
  if ((m = /HotM (\d+)/.exec(req))) return `hotm:${m[1]}`;
  if ((m = /Requires:? (.+) ([IVX]+)$/.exec(req))) { const cid = collByName(m[1]); return cid && ROMAN[m[2]] ? `collection:${cid}:${ROMAN[m[2]]}` : null; }
  return null;
}
/** Сколько секунд на пути к вещи ждать Kat и Forge: сама вещь и то, из чего её делают (справочник, labels.path.via). 0 — ждать нечего */
export function makeTime(id, depth = 6) {
  const s = CAT?.sources?.[CAT?.items?.[id]?.labels?.path?.via];
  if (!depth || !/^(kat|forge|craft)$/.test(s?.kind || '')) return 0;
  return (s.kind === 'craft' ? 0 : s.duration || 0) + Math.max(0, ...(s.inputs || []).map(i => makeTime(i.id, depth - 1)));
}
