// Общие блоки гайдов на справочнике предметов (core/catalog): путь по этапам, дроп мобов с шансами,
// что открывают уровни, куда идёт дроп. Справочник приходит в ctx.catalog (api держит его для вики);
// без него каждая функция возвращает null, и гайд показывает старые секции.
// Индексы считаются один раз на сборку справочника (WeakMap по объекту справочника).
import { tx } from '../../i18n/msg.js';
import { strip } from '../wiki/ways.js';
import { sourcesFor } from '../catalog/modes.js';
import { profileMode } from '../lib/profile-mode.js';

export const STAGES = ['novice', 'early', 'mid', 'late', 'endgame'];
const GEAR = new Set(['weapon', 'armor', 'accessory', 'equipment', 'pet', 'tool']);
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 };
const RAR = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'DIVINE', 'SPECIAL', 'VERY_SPECIAL'];
const rarityOf = r => String(r || 'COMMON').toUpperCase().replace(/\s+/g, '_');
const rank = r => Math.max(0, RAR.indexOf(rarityOf(r)));
const S = s => STAGES.indexOf(s);

const memo = new WeakMap();
/** Индексы справочника: дроп по мобу, рецепты по ингредиенту, рёбра по началу */
export function catIndex(cat) {
  if (!cat?.items) return null;
  let ix = memo.get(cat);
  if (ix) return ix;
  const dropsBy = new Map(), usedIn = new Map(), edgesFrom = new Map(), recipeReq = new Map();
  for (const s of Object.values(cat.sources || {})) {
    if (s.kind === 'drop' && s.by) (dropsBy.get(s.by) || dropsBy.set(s.by, []).get(s.by)).push(s);
    if (['craft', 'forge', 'anvil'].includes(s.kind)) {
      for (const i of s.inputs || []) (usedIn.get(i.id) || usedIn.set(i.id, new Set()).get(i.id)).add(s.output);
      if (s.req) recipeReq.set(s.output, s.req);
    }
  }
  for (const e of cat.edges || []) (edgesFrom.get(e.from) || edgesFrom.set(e.from, []).get(e.from)).push(e);
  ix = { dropsBy, usedIn, edgesFrom, recipeReq };
  memo.set(cat, ix);
  return ix;
}

export const card = (cat, id) => cat?.items?.[id] || null;
// у обликов питомцев имя в данных из двух строк («Void Conqueror» + «Enderman»): расклеиваем
// «Enchanted Book Bundle» у нескольких вещей одно имя: показываем, какая книга внутри
const BUNDLE = /^ENCHANTED_BOOK_BUNDLE_(.+)$/;
const bundleName = id => { const m = BUNDLE.exec(String(id)); return m ? `Bundle (${m[1].toLowerCase().split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ')})` : null; };
export const nameOf = (cat, id) => bundleName(id) || (strip(card(cat, id)?.name) || id).replace(/([a-zа-я])([A-ZА-Я][a-zа-я])/g, '$1 $2');
export const stageOf = (cat, id) => card(cat, id)?.labels?.stage?.from || null;

/** Ironman / Stranded / Bingo: рынок игроков закрыт — цен Bazaar и аукциона в гайде не показываем */
export const noMarket = ctx => profileMode(ctx?.m?.gameMode).market === false;

/** Способы получения вещи с учётом режима профиля (без рынка для Ironman и т. п.) */
export const waysOf = (ctx, id) => (ctx?.catalog ? sourcesFor(id, ctx.catalog, ctx.m?.gameMode || null).sources : []);

/** Мобы, которых порождает узел (slayer_boss:zombie:N → REVENANT_HORROR_N_BOSS) по тирам */
export function spawnedMobs(cat, prefix) {
  const ix = catIndex(cat);
  if (!ix) return [];
  const out = [];
  for (const [from, list] of ix.edgesFrom) if (from.startsWith(prefix)) for (const e of list) if (e.type === 'spawns') out.push({ tier: Number(from.split(':').pop()) || 0, mob: e.to.replace(/^mob:/, '') });
  return out.sort((a, b) => a.tier - b.tier);
}

/** Дроп нескольких тиров одного моба одной строкой на вещь: с какого тира падает, шанс на верхнем тире, сколько штук */
export function tierDrops(cat, mobs) {
  const ix = catIndex(cat);
  if (!ix || !mobs.length) return [];
  const by = new Map();
  for (const { tier, mob } of mobs) for (const s of ix.dropsBy.get(mob) || []) {
    const id = s.output;
    const d = by.get(id) || { id, from: tier, chance: s.chance ?? null, count: s.count || 1, extra: [], mob };
    if (tier < d.from) d.from = tier;
    if (tier >= (d.top || 0)) { d.top = tier; d.chance = s.chance ?? d.chance; d.count = s.count || d.count; d.extra = s.extra || []; d.mob = mob; d.req = s.req || d.req || null; }
    by.set(id, d);
  }
  return [...by.values()];
}

const group = ch => (ch == null ? 'unknown' : ch >= 1 ? 'always' : ch >= 0.05 ? 'common' : ch >= 0.005 ? 'rare' : 'veryRare');
export const DROP_GROUPS = ['always', 'common', 'rare', 'veryRare', 'unknown'];

/** view для блока drops: строки дропа с шансом, тиром, ценой и отметкой RNG Meter */
export function dropsView(ctx, rows, { rng = [], tierLabel = t => tx`с T${t}`, mobLink = null, reqOk = null } = {}) {
  const cat = ctx.catalog;
  const market = !noMarket(ctx);
  const rngSet = new Set(rng.map(x => String(x).split(';')[0]));
  const items = rows.map(d => {
    const c = card(cat, d.id);
    const range = (d.extra || []).map(x => /Drop Count: x([\d-]+)/.exec(x)?.[1]).find(Boolean);
    return {
      id: d.id, name: nameOf(cat, d.id), rarity: rarityOf(c?.rarity), count: range ? range.replace('-', '–') : d.count > 1 ? String(d.count) : null,
      chance: d.chance, group: group(d.chance), tier: d.from > 1 ? tierLabel(d.from) : null,
      price: market ? ctx.price(d.id) || 0 : 0,
      rng: rngSet.has(String(d.id).split(';')[0]) || undefined, own: ctx.has?.(d.id) || undefined,
      ...(d.req ? { need: d.req, ok: reqOk ? reqOk(d.req) : undefined } : {}),
    };
  }).sort((a, b) => DROP_GROUPS.indexOf(a.group) - DROP_GROUPS.indexOf(b.group) || (b.chance ?? 0) - (a.chance ?? 0) || b.price - a.price);
  return { type: 'drops', items, groups: DROP_GROUPS.filter(g => items.some(i => i.group === g)), mob: mobLink, market };
}

/** Уровень, на котором слеер открывает рецепт: «Requires: Zombie Slayer 5» (или римскими) */
export function recipeLevel(ix, id, label) {
  const r = ix.recipeReq.get(id);
  const m = r && new RegExp(`${label} Slayer (\\d+|[IVX]+)\\b`).exec(r);
  return m ? Number(m[1]) || ROMAN[m[1]] || null : null;
}

/**
 * Что открывают уровни ветки: рецепты («Requires: … N» у крафта) и вещи, которые можно носить с этого уровня
 * (требование вещи, ребро slayer:key:N requires item). fallback — ручной список, если в справочнике пусто.
 * → { [level]: { recipes: [id], wear: [id] } }
 */
export function levelUnlocks(cat, { node, label, fallback = {} }) {
  const ix = catIndex(cat);
  const out = {};
  const add = (L, k, id) => { const o = (out[L] ||= { recipes: [], wear: [] }); if (!o[k].includes(id)) o[k].push(id); };
  if (ix) {
    for (const [id] of ix.recipeReq) { const L = recipeLevel(ix, id, label); if (L) add(L, 'recipes', id); }
    for (const [from, list] of ix.edgesFrom) if (from.startsWith(node + ':')) for (const e of list) if (e.type === 'requires') add(Number(from.split(':').pop()), 'wear', e.to.replace(/^item:/, ''));
  }
  // ручные данные — только то, чего справочник не знает совсем (у NEU нет рецепта с требованием)
  const known = new Set(Object.values(out).flatMap(o => [...o.recipes, ...o.wear]));
  for (const [L, ids] of Object.entries(fallback)) for (const id of ids) if (!known.has(id)) add(Number(L), 'recipes', id);
  // вещь, которую и крафтят, и носят с одного уровня, — только в рецептах
  for (const o of Object.values(out)) o.wear = o.wear.filter(id => !o.recipes.includes(id));
  return out;
}

/** Куда идёт дроп: снаряжение из этих материалов (на 2 шага вверх по рецептам), сгруппировано по веткам игры */
export function dropUses(cat, ids, { depth = 2, rift = false } = {}) {
  const ix = catIndex(cat);
  if (!ix) return [];
  const found = new Map();
  let wave = [...new Set(ids)];
  for (let d = 0; d < depth && wave.length; d++) {
    const next = [];
    for (const id of wave) for (const out of ix.usedIn.get(id) || []) {
      const c = card(cat, out);
      if (!c || found.has(out) || (!rift && isRift(c))) continue;
      found.set(out, { id: out, via: id, gear: GEAR.has(c.kind) });
      next.push(out);
    }
    wave = next;
  }
  return [...found.values()].filter(x => x.gear);
}

const META = new Set(['accessories', 'pets', 'minions']);
/**
 * Вещь относится к «Пути по этапам» ветки, только если ветка у неё главная: у справочника ветки собираются из всех
 * источников (требование уровня, дроп, коллекция), и у вещи чужого дела (Fishing Net, Diver's Armor) легко оказываются
 * сразу Foraging, Fishing и Hunting. Побочные ветки пропускаем, кроме вещей той роли, что ветка и «делает» (Huntaxe — и охота, и лес).
 */
const ACTIVITY = new Set(['mining', 'farming', 'fishing', 'foraging', 'hunting', 'combat', 'dungeons', 'slayer', 'rift']);
const BRANCH_ROLE = { mining: 'miner', farming: 'farmer', fishing: 'fisher', foraging: 'forager' };
const HUNT_TOOLS = new Set(['LASSO', 'FISHING_NET', 'TRAP', 'DEPLOYABLE']);
export function inBranch(c, branch) {
  const cb = c?.labels?.branch || [];
  if (!cb.includes(branch)) return false;
  const cat = String(c.category || '').toUpperCase();
  const huntish = cb.includes('hunting') && (HUNT_TOOLS.has(cat) || c.kind === 'trap' || c.kind === 'salt');
  if (branch === 'hunting') return true;
  if (huntish) return false; // сети, лассо и ловушки — Hunting, а не Fishing или Foraging
  const others = cb.filter(b => b !== branch && ACTIVITY.has(b));
  if (!others.length) return true;
  return (c.labels?.role || []).includes(BRANCH_ROLE[branch]);
}

/** Вещь Rift: делается только там (Leggings of the Coven крафтят из Leggings of the Pack, но это Rift) — вне Rift-гайдов в путь не берём */
export const isRift = c => (c?.labels?.branch || []).includes('rift') || c?.flags?.origin === 'RIFT';
export const branchesOf = (cat, id) => (card(cat, id)?.labels?.branch || []).filter(b => !META.has(b));

/** Юнит пути (как в вики): броня — комплект, питомец — без редкости, остальное — сама вещь */
const PIECE_OF = /^(Helmet|Chestplate|Leggings|Boots) of (.+)$/;
const unitKey = c => {
  if (c.kind === 'pet') return 'pet:' + String(c.id).split(';')[0];
  if (c.kind === 'armor' && c.set) return 'set:' + c.set;
  const n = strip(c.name) || c.id;
  const m = c.kind === 'armor' && PIECE_OF.exec(n);
  return m ? 'set:of:' + m[2] : 'name:' + n; // улучшения одной вещи (Anti-Bite Scarf двух тиров) — один юнит
};

/**
 * view для блока stages: «Путь по этапам» по своему набору вещей (Начало → Endgame), карточки по виду вещи,
 * ✓ на своих вещах и рамка «ты здесь». kinds — порядок видов в карточке этапа.
 */
export function stagesView(ctx, ids, { here = null, hereLabel = '', kinds = ['weapon', 'armor', 'accessory', 'equipment', 'pet'], perStage = 6 } = {}) {
  const cat = ctx.catalog;
  if (!cat) return null;
  const units = new Map();
  for (const id of new Set(ids)) {
    const c = card(cat, id);
    const st = c?.labels?.stage?.from;
    if (!c || S(st) < 0 || !kinds.includes(c.kind)) continue;
    // Starred-версия — та же вещь, а не второй комплект
    const k = unitKey(/^STARRED_/.test(id) && card(cat, id.slice(8)) || c);
    const u = units.get(k) || { ids: [], rep: c, kind: c.kind };
    u.ids.push(id);
    if (S(st) < S(u.rep.labels.stage.from)) u.rep = c;
    units.set(k, u);
  }
  const stages = STAGES.map(s => {
    const list = [...units.values()].filter(u => u.rep.labels.stage.from === s)
      .sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || rank(b.rep.rarity) - rank(a.rep.rarity) || nameOf(cat, a.rep.id).localeCompare(nameOf(cat, b.rep.id)));
    const items = list.map(u => ({ id: u.rep.id, name: u.rep.kind === 'armor' && u.ids.length > 1 ? setName(cat, u.rep) : nameOf(cat, u.rep.id), rarity: rarityOf(u.rep.rarity), kind: u.kind, own: u.ids.some(id => ctx.has?.(id)) || undefined, more: u.ids.length > 1 ? u.ids.length : undefined }));
    return { key: s, count: items.length, own: items.filter(i => i.own).length, items: items.slice(0, perStage), rest: Math.max(0, items.length - perStage) };
  });
  // «Ты здесь» не на пустом этапе (у Blaze и Riftstalker вещи начинаются со середины): ближайший этап с вещами, сначала вперёд
  let at = here;
  if (at && !stages.find(s => s.key === at)?.count) {
    const i = S(at), pick = [...stages.slice(i + 1), ...stages.slice(0, i).reverse()].find(s => s.count);
    at = pick ? pick.key : at;
  }
  return { type: 'stages', stages, here: at, hereLabel, total: units.size };
}

const setName = (cat, c) => {
  const n = nameOf(cat, c.id);
  const of = PIECE_OF.exec(n);
  if (of) return tx`Armor of ${of[2]} (комплект)`;
  const m = /^(.*?)\s+(Helmet|Chestplate|Leggings|Boots|Mask|Hood|Cap|Crown|Head|Hat)$/.exec(n);
  return m ? tx`${m[1]} (комплект)` : n;
};

/** Этап «ты здесь» по уровню ветки (как в вики: пороги на каждый этап) */
export function hereByLevel(level, steps) {
  if (level == null) return null;
  const i = steps.findIndex(x => level <= x);
  return STAGES[i < 0 ? STAGES.length - 1 : i];
}

/**
 * Куда идёт каждый материал: рецепты, где он нужен напрямую (со счётом), и снаряжение через один промежуточный материал.
 * → [{ id, uses: [{ id, count, through }] }] — только материалы, из которых что-то делают
 */
export function dropUsesBy(cat, ids, { rift = false } = {}) {
  if (!catIndex(cat)) return [];
  const recipes = new Map(); // материал → [{ out, count }]
  for (const s of Object.values(cat.sources || {})) {
    if (!['craft', 'forge', 'anvil'].includes(s.kind)) continue;
    for (const i of s.inputs || []) (recipes.get(i.id) || recipes.set(i.id, []).get(i.id)).push({ out: s.output, count: i.count || 1 });
  }
  const out = [];
  for (const id of new Set(ids)) {
    const uses = new Map();
    for (const r of recipes.get(id) || []) {
      const c = card(cat, r.out);
      if (!c || r.out === id || (!rift && isRift(c))) continue;
      if (GEAR.has(c.kind)) { if (!uses.has(r.out)) uses.set(r.out, { id: r.out, count: r.count, through: null }); continue; }
      for (const r2 of recipes.get(r.out) || []) {
        const c2 = card(cat, r2.out);
        if (c2 && GEAR.has(c2.kind) && r2.out !== id && !uses.has(r2.out) && (rift || !isRift(c2))) uses.set(r2.out, { id: r2.out, count: r.count * r2.count, through: r.out });
      }
    }
    if (uses.size) out.push({ id, uses: [...uses.values()] });
  }
  return out;
}

/** Дропы, которые есть только у босса или места: без гемов и без вещей, что крафтят из обычных ресурсов (Enchanted Blaze Powder, Blaze Rod), — иначе в путь попадают чужие вещи вроде Fire Talisman */
export function ownDrops(cat, ids) {
  const dropped = new Set(ids);
  const srcOf = id => (card(cat, id)?.sources || []).map(k => cat.sources?.[k]).filter(Boolean);
  return ids.filter(id => card(cat, id)?.kind !== 'gemstone' && !srcOf(id).some(x => x.kind === 'craft' && !(x.inputs || []).every(n => dropped.has(n.id))));
}

const ARMOR_SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
const TIER_PREFIX = [['', ''], ['HOT_', 'Hot'], ['BURNING_', 'Burning'], ['FIERY_', 'Fiery'], ['INFERNAL_', 'Infernal']];
/**
 * Сет брони у игрока по одной его части (CRIMSON_CHESTPLATE → все четыре слота и все тиры Kuudra: Hot, Burning, Fiery, Infernal).
 * → { pieces: сколько слотов есть, worn: сколько надето сейчас, total: сколько частей в сете, tier: старший тир Kuudra среди своих частей } или null, если id — не часть сета
 */
export function setOwned(ctx, id) {
  const m = /^(.+)_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.exec(String(id || ''));
  if (!m || !ctx?.has) return null;
  const wornIds = new Set((ctx.m?.inv?.armor || []).map(i => i?.id).filter(Boolean));
  const cat = ctx.catalog;
  // одиночная вещь (Warden Helmet) — один слот; сет, которого в справочнике нет вовсе, считаем по всем четырём
  const known = ARMOR_SLOTS.filter(slot => cat && card(cat, `${m[1]}_${slot}`));
  const slots = known.length ? known : ARMOR_SLOTS;
  let pieces = 0, worn = 0, top = 0;
  for (const slot of slots) {
    const ids = TIER_PREFIX.map(([p]) => `${p}${m[1]}_${slot}`);
    const have = ids.map(x => ctx.has(x));
    if (have.some(Boolean)) { pieces++; top = Math.max(top, have.lastIndexOf(true)); }
    if (ids.some(x => wornIds.has(x))) worn++;
  }
  return { pieces, worn, total: slots.length, tier: TIER_PREFIX[top][1] };
}

export const STAGE_RU = { novice: 'Начало', early: 'Ранняя', mid: 'Середина', late: 'Поздняя', endgame: 'Endgame' };
/**
 * Цепочки вещей карточками: tips[{ name, path: [[id, имя, подпись?]], ord?, hint?, chip?, state? }]. Подпись ступени — своя, иначе этап из справочника
 * (или «старт / дальше / лучшее» при ord). ✓ — вещь есть у игрока; у сета брони считается любая часть и любой тир Kuudra, надетый сет подписан «надето N/4». Нажатие на ступень открывает вещь в вики.
 */
export function chainsView(ctx, tips, note) {
  const cat = ctx?.catalog;
  const guest = !!ctx?.m?.guest;
  const items = tips.map((t, i) => ({
    key: t.key || `g${i}`, name: t.name, hint: t.hint, ...(t.chip ? { chip: t.chip } : {}), ...(t.state ? { state: t.state } : {}), ...(t.text ? { text: t.text } : {}),
    path: t.path.map(([id, name, tag], n) => {
      const set = guest ? null : setOwned(ctx, id);
      return { id, name: set?.tier ? `${set.tier} ${name}` : name,
        tag: set?.worn ? (set.total > 1 ? tx`надето ${set.worn}/${set.total}` : tx`надето`) : tag || (!t.ord && STAGE_RU[stageOf(cat, id)]) || (n === 0 ? tx`старт` : n === t.path.length - 1 ? tx`лучшее` : tx`дальше`),
        own: (!guest && (set ? set.pieces > 0 : ctx?.has?.(id))) || undefined };
    }),
  }));
  return { type: 'tiles', size: 'sm', items, note };
}
