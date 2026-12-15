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
export const changeId = (id, field, after) => `${id}|${field}|${fingerprint(after)}`;
// ключ до 0.5.70 (порядок ключей влиял на отпечаток): старые решения владельца находятся и по нему
const legacyId = (id, field, after) => `${id}|${field}|${hash(JSON.stringify(after ?? null))}`;
const fromHypixel = f => f === 'hypixel';

/**
 * Изменения полей вещей между сборками.
 * Правка Hypixel входит сразу, кроме подозрительной (обрезанный или битый текст, массовое исчезновение): та ждёт проверки, как остальные.
 * Косметическая правка любого источника входит сразу и идёт отдельным списком (кроме отклонённой владельцем: decisions).
 * other не обрезается: всё, что ждёт проверки, придерживается целиком; max режет только списки «уже на сайте».
 * Пропавшая вещь — правка поля ITEM, всегда на проверке. coreChanged (сборка новой версией core): см. quietSources — список code.
 * @returns {{ hypixel: Change[], other: Change[], cosmetic: Change[], code: Change[] }}
 *  Change = { id, name, field, from, before, after, key, legacyKey?, diff, category, reasons, summary } (watch-diff.js annotate)
 */
export function watchDiff(prev, cat, { fields = WATCH_FIELDS, max = 500, decisions = {}, coreChanged = false } = {}) {
  const out = { hypixel: [], other: [], cosmetic: [], code: [] }, all = [];
  if (!prev?.items || !cat?.items) return out;
  // вещь пропала целиком: тоже правка, держится до решения (вещь остаётся на сайте)
  for (const [id, a] of Object.entries(prev.items)) {
    if (cat.items[id]) continue;
    const brief = { name: a.name ?? null, rarity: a.rarity ?? null, category: a.category ?? null };
    const ch = { id, name: a.name || id, field: ITEM, from: a.from?.name || 'removed', before: brief, after: null, key: changeId(id, ITEM, null) };
    all.push(ch);
  }
  for (const [id, b] of Object.entries(cat.items)) {
    const a = prev.items[id];
    if (!a) continue;
    for (const f of fields) {
      if (same(a[f], b[f])) continue;
      const from = b.from?.[f] || (b[f] == null ? a.from?.[f] || 'removed' : 'derived');
      const ch = { id, name: b.name || id, field: f, from, before: a[f] ?? null, after: b[f] ?? null, key: changeId(id, f, b[f]) };
      const old = legacyId(id, f, b[f]);
      if (old !== ch.key) ch.legacyKey = old;
      all.push(ch);
    }
  }
  annotate(all);
  // косметика (служебные строки лора, пробелы, регистр, порядок) смысла не меняет: входит сразу и не занимает очередь,
  // кроме правки, которую владелец уже отклонил. max — только для показа: всё, что ждёт проверки, придерживается целиком
  // новая версия core: правки из источников, чьи данные не менялись (тот же коммит NEU/SkyHanni), сделал код core — его проверяли в PR.
  // Источник, который обновился одновременно с core, и вики (у неё нет отпечатка данных) держатся как обычно.
  const quiet = coreChanged ? quietSources(prev, cat) : new Set();
  const byCode = c => c.field !== ITEM && c.category !== 'suspicious' && String(c.from).split('+').every(f => quiet.has(f));
  for (const c of all) {
    if (c.category === 'cosmetic' && decisionOf(c, decisions) !== 'rejected') { if (out.cosmetic.length < max) out.cosmetic.push(c); }
    else if (fromHypixel(c.from) && c.category !== 'suspicious' && c.field !== ITEM) { if (out.hypixel.length < max) out.hypixel.push(c); }
    else if (byCode(c) && decisionOf(c, decisions) !== 'rejected') { if (out.code.length < max) out.code.push(c); }
    else out.other.push(c);
  }
  return out;
}

/** Правка «вещь пропала целиком» */
export const ITEM = '*item';
// источники, данные которых между сборками не менялись (отпечаток в cat.inputs); у вики отпечатка нет — её здесь нет никогда
function quietSources(prev, cat) {
  const a = prev?.inputs || {}, b = cat?.inputs || {};
  const out = new Set(['derived', 'facts', 'removed']);
  for (const [src, k] of [['neu', 'neu'], ['skyhanni', 'skyhanni'], ['hypixel', 'hypixel']]) if (a[k] != null && a[k] === b[k]) out.add(src);
  return out;
}

/** Пороги защиты сборки: сколько может пропасть за раз, прежде чем сборка будет отклонена */
export const GUARD = { items: { min: 25, share: 0.01 }, sources: 0.05, edges: 0.05, nodes: 0.05 };
/**
 * Защита от повреждения справочника: пропали вещи, способы получения (рецепты, дроп, NPC), связи или узлы графа.
 * @returns {{ block: boolean, reasons: string[], lost: { items: number, sources: number, edges: number, nodes: number } }}
 *  block — новую сборку не ставить, оставить прошлую (источник отдал обрезанные данные).
 */
export function watchGuard(prev, cat, g = GUARD) {
  const size = v => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0);
  const lost = { items: 0, sources: 0, edges: 0, nodes: 0 };
  const reasons = [];
  if (!prev?.items || !cat?.items) return { block: false, reasons, lost };
  lost.items = Object.keys(prev.items).filter(id => !cat.items[id]).length;
  const nItems = size(prev.items);
  if (lost.items >= Math.max(g.items.min, nItems * g.items.share)) reasons.push(`пропало вещей: ${lost.items} из ${nItems}`);
  for (const k of ['sources', 'edges', 'nodes']) {
    const was = size(prev[k]), now = size(cat[k]);
    lost[k] = Math.max(0, was - now);
    if (was && lost[k] / was >= g[k]) reasons.push(`${{ sources: 'способов получения', edges: 'связей графа', nodes: 'узлов графа' }[k]}: было ${was}, стало ${now}`);
  }
  // рецепты по вещам: у вещи был способ получения, а теперь нет ни одного
  const hadSrc = id => size(prev.items[id]?.sources) > 0;
  const lostSrc = Object.keys(cat.items).filter(id => hadSrc(id) && !size(cat.items[id].sources)).length;
  if (lostSrc >= Math.max(g.items.min, nItems * g.items.share)) reasons.push(`вещей потеряли все способы получения: ${lostSrc}`);
  lost.itemSources = lostSrc;
  return { block: reasons.length > 0, reasons, lost };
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
