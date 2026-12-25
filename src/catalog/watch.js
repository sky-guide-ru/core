// Слежение справочника за Hypixel: что изменилось с прошлой сборки и откуда. Правки из Hypixel входят сразу,
// правки из NEU, SkyHanni и вики ждут проверки (Claude или владелец): до решения на сайте остаётся прошлое значение.
// Чистые функции; хранение решений и расписание — в api (src/catalog.js).

/** Поля карточки, за которыми следим (у карточки есть c.from[поле] — откуда взято) */
export const WATCH_FIELDS = ['name', 'rarity', 'category', 'stats', 'tieredStats', 'requires', 'gemSlots', 'stars', 'abilities', 'setBonus',
  'npcSell', 'museum', 'obtainment', 'slayerReq', 'gameStage', 'effects'];

import { canonical, sameValue as same, annotate } from './watch-diff.js';

const hash = s => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
};
/** Короткий отпечаток значения: решение по правке привязано к нему, новое значение — новая проверка. Порядок ключей не важен. */
export const fingerprint = v => hash(canonical(v ?? null));
// снятое поле (after = null) и пропавшая вещь: ключ от прошлого значения, иначе одно «Принять» действовало бы на все будущие удаления
export const changeId = (id, field, after, before) => `${id}|${field}|${after == null && before != null ? `x${fingerprint(before)}` : fingerprint(after)}`;
// ключ до 0.5.70 (порядок ключей влиял на отпечаток): старые решения владельца находятся и по нему
const legacyId = (id, field, after) => `${id}|${field}|${hash(JSON.stringify(after ?? null))}`;
const fromHypixel = f => f === 'hypixel';

/**
 * Изменения полей вещей между сборками.
 * Правка Hypixel входит сразу, кроме подозрительной (обрезанный или битый текст, массовое исчезновение): та ждёт проверки, как остальные.
 * Косметическая правка любого источника входит сразу и идёт отдельным списком (кроме отклонённой владельцем: decisions).
 * Списки не обрезаются: всё, что ждёт проверки, придерживается целиком, всё вошедшее само попадает в историю (api режет только показ).
 * Пропавшая вещь — правка поля ITEM, всегда на проверке. coreChanged (сборка новой версией core): см. quietSources — список code.
 * @returns {{ hypixel: Change[], other: Change[], cosmetic: Change[], code: Change[] }}
 *  Change = { id, name, field, from, before, after, key, legacyKey?, diff, category, reasons, summary } (watch-diff.js annotate)
 */
export function watchDiff(prev, cat, { fields = WATCH_FIELDS, decisions = {}, coreChanged = false, held = new Set() } = {}) {
  const out = { hypixel: [], other: [], cosmetic: [], code: [] }, all = [];
  if (!prev?.items || !cat?.items) return out;
  // вещь пропала целиком: тоже правка, держится до решения (вещь остаётся на сайте)
  for (const [id, a] of Object.entries(prev.items)) {
    if (cat.items[id]) continue;
    const brief = { name: a.name ?? null, rarity: a.rarity ?? null, category: a.category ?? null };
    const ch = { id, name: a.name || id, field: ITEM, from: a.from?.name || 'removed', before: brief, after: null, key: changeId(id, ITEM, null, a) };
    all.push(ch);
  }
  for (const [id, b] of Object.entries(cat.items)) {
    const a = prev.items[id];
    if (!a) continue;
    for (const f of fields) {
      if (same(a[f], b[f])) continue;
      const from = b.from?.[f] || (b[f] == null ? a.from?.[f] || 'removed' : 'derived');
      const ch = { id, name: b.name || id, field: f, from, before: a[f] ?? null, after: b[f] ?? null, key: changeId(id, f, b[f], a[f]) };
      // старый ключ — только для правок со значением: решение «принять удаление» по старому ключу не переносим
      const old = legacyId(id, f, b[f]);
      if (b[f] != null && old !== ch.key) ch.legacyKey = old;
      all.push(ch);
    }
  }
  // переезд значения в другое поле новой карточки (requires → dungeonRequires) — не пропажа: ищется по новой карточке
  annotate(all, { cardOf: id => cat.items[id] });
  // косметика (служебные строки лора, пробелы, регистр, порядок) смысла не меняет: входит сразу и не занимает очередь,
  // кроме правки, которую владелец уже отклонил. max — только для показа: всё, что ждёт проверки, придерживается целиком
  // новая версия core: правки из источников, чьи данные не менялись (тот же коммит NEU/SkyHanni), сделал код core — его проверяли в PR.
  // Источник, который обновился одновременно с core, и вики (у неё нет отпечатка данных) держатся как обычно.
  const quiet = coreChanged ? quietSources(prev, cat) : new Set();
  // held: ключи правок, которые уже ждут решения (прошлые сборки) — их значение придержано, данные источника «старые»,
  // поэтому от кода core они не считаются
  const waiting = c => held.has(c.key) || (c.legacyKey && held.has(c.legacyKey));
  const byCode = c => c.field !== ITEM && c.category !== 'suspicious' && !waiting(c) && String(c.from).split('+').every(f => quiet.has(f));
  for (const c of all) {
    const dec = decisionOf(c, decisions);
    if (dec === 'rejected' && c.category !== 'suspicious') out.other.push(c); // отклонённое владельцем не входит само ни из какого источника
    else if (c.category === 'cosmetic') out.cosmetic.push(c);
    else if (fromHypixel(c.from) && c.category !== 'suspicious' && c.field !== ITEM) out.hypixel.push(c);
    else if (byCode(c)) out.code.push(c);
    else out.other.push(c);
  }
  return out;
}

/** Правка «вещь пропала целиком» */
export const ITEM = '*item';
// источники, данные которых между сборками не менялись (отпечаток в cat.inputs); у вики отпечатка нет — её здесь нет никогда
function quietSources(prev, cat) {
  const a = prev?.inputs || {}, b = cat?.inputs || {};
  const out = new Set(['facts']); // facts — данные из самого core (catalog/data); derived/removed без источника тихими не считаются
  for (const [src, k] of [['neu', 'neu'], ['skyhanni', 'skyhanni'], ['hypixel', 'hypixel']]) if (a[k] != null && a[k] === b[k]) out.add(src);
  return out;
}

/** Пороги защиты сборки: сколько может пропасть за раз (от прошлой сборки) и за неделю (от пика), прежде чем сборка будет отклонена */
export const GUARD = { items: { min: 25, share: 0.01 }, sources: 0.05, edges: 0.05, nodes: 0.05, peak: 0.1 };
const edgeKey = e => (Array.isArray(e) ? e.join('|') : e && typeof e === 'object' ? [e.from, e.to, e.type ?? e.kind, e.via].join('|') : String(e));
const keysOf = (v, k) => (k === 'edges' ? new Set((v || []).map(edgeKey)) : new Set(Object.keys(v || {})));
/**
 * Защита от повреждения справочника: пропали вещи, способы получения (рецепты, дроп, NPC), связи или узлы графа.
 * Считаются пропавшие ключи (а не разница размеров: минус 3000 и плюс 3000 новых — это 3000 пропавших).
 * peak (необязательно): наибольшие размеры за последние дни { items, sources, edges } — медленная потеря по 4% за сборку тоже ловится.
 * @returns {{ block: boolean, reasons: string[], lost: object, added: object }}  block — новую сборку не ставить, оставить прошлую.
 *   added — новые ключи: замена связей при том же их числе видна как lost + added, а не как «ничего не изменилось».
 */
export function watchGuard(prev, cat, g = GUARD, peak = null) {
  const size = v => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0);
  const lost = { items: 0, sources: 0, edges: 0, nodes: 0, itemSources: 0 };
  const added = { items: 0, sources: 0, edges: 0, nodes: 0 };
  const reasons = [];
  if (!prev?.items) return { block: false, reasons, lost, added };
  for (const k of ['items', 'sources', 'edges', 'nodes']) if (prev[k] && !cat?.[k]) reasons.push(`в сборке нет раздела ${k}`);
  if (reasons.length) return { block: true, reasons, lost, added };
  const nItems = size(prev.items);
  lost.items = Object.keys(prev.items).filter(id => !cat.items[id]).length;
  added.items = Object.keys(cat.items).filter(id => !prev.items[id]).length;
  if (lost.items >= Math.max(g.items.min, nItems * g.items.share)) reasons.push(`пропало вещей: ${lost.items} из ${nItems}`);
  const NAME = { sources: 'способов получения', edges: 'связей графа', nodes: 'узлов графа' };
  for (const k of ['sources', 'edges', 'nodes']) {
    const was = keysOf(prev[k], k), now = keysOf(cat[k], k);
    lost[k] = [...was].filter(x => !now.has(x)).length;
    added[k] = [...now].filter(x => !was.has(x)).length;
    if (was.size && lost[k] / was.size >= g[k]) reasons.push(`пропало ${NAME[k]}: ${lost[k]} из ${was.size}`);
  }
  // рецепты по вещам: у вещи был способ получения, а теперь нет ни одного
  const hadSrc = id => size(prev.items[id]?.sources) > 0;
  lost.itemSources = Object.keys(cat.items).filter(id => hadSrc(id) && !size(cat.items[id].sources)).length;
  if (lost.itemSources >= Math.max(g.items.min, nItems * g.items.share)) reasons.push(`вещей потеряли все способы получения: ${lost.itemSources}`);
  if (peak) for (const k of ['items', 'sources', 'edges']) {
    // пик — из отчёта сборки (report.totals), поэтому и сейчас — оттуда же
    const top = peak[k], now = cat.report?.totals?.[k] ?? size(cat[k]);
    if (top && top - now >= g.items.min && (top - now) / top >= g.peak) reasons.push(`${k === 'items' ? 'вещей' : NAME[k]} меньше пика за неделю на ${Math.round((top - now) / top * 100)}%: ${now} из ${top}`);
  }
  return { block: reasons.length > 0, reasons, lost, added };
}

/** Решение владельца по правке: по ключу или по ключу прошлых версий */
export const decisionOf = (ch, decisions = {}) => decisions[ch.key] || (ch.legacyKey && decisions[ch.legacyKey]) || null;

/**
 * Придержать непроверенные правки: в cat поле возвращается к прошлому значению, пока решение не «принять».
 * decisions: { [key]: 'accepted'|'rejected'|... }. Меняет cat на месте. Возвращает правки с состоянием.
 * Отклонённая правка тоже держится на прошлом значении. Принятая входит.
 */
export function holdUnreviewed(cat, prev, other, decisions = {}) {
  const out = [];
  for (const ch of other) {
    const st = decisionOf(ch, decisions) || 'wait';
    // пропавшая вещь до решения остаётся на сайте такой, какой была
    if (ch.field === ITEM) { if (st !== 'accepted' && prev?.items?.[ch.id] && !cat.items[ch.id]) cat.items[ch.id] = prev.items[ch.id]; out.push({ ...ch, status: st }); continue; }
    if (st !== 'accepted' && cat.items[ch.id] && prev?.items?.[ch.id]) {
      const c = cat.items[ch.id], p = prev.items[ch.id];
      if (p[ch.field] === undefined) delete c[ch.field]; else c[ch.field] = p[ch.field];
      if (c.from) { if (p.from?.[ch.field]) c.from[ch.field] = p.from[ch.field]; else delete c.from[ch.field]; }
    }
    out.push({ ...ch, status: st });
  }
  return out;
}
