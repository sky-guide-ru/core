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
 * @returns {{ hypixel: Change[], other: Change[], cosmetic: Change[] }}
 *  Change = { id, name, field, from, before, after, key, legacyKey?, diff, category, reasons, summary } (watch-diff.js annotate)
 */
export function watchDiff(prev, cat, { fields = WATCH_FIELDS, max = 500, decisions = {} } = {}) {
  const out = { hypixel: [], other: [], cosmetic: [] }, all = [];
  if (!prev?.items || !cat?.items) return out;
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
  for (const c of all) {
    if (c.category === 'cosmetic' && decisionOf(c, decisions) !== 'rejected') { if (out.cosmetic.length < max) out.cosmetic.push(c); } else if (fromHypixel(c.from) && c.category !== 'suspicious') { if (out.hypixel.length < max) out.hypixel.push(c); } else out.other.push(c);
  }
  return out;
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
    if (st !== 'accepted' && cat.items[ch.id] && prev?.items?.[ch.id]) {
      const c = cat.items[ch.id], p = prev.items[ch.id];
      if (p[ch.field] === undefined) delete c[ch.field]; else c[ch.field] = p[ch.field];
      if (c.from) { if (p.from?.[ch.field]) c.from[ch.field] = p.from[ch.field]; else delete c.from[ch.field]; }
    }
    out.push({ ...ch, status: st });
  }
  return out;
}
