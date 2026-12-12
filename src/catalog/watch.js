// Слежение справочника за Hypixel: что изменилось с прошлой сборки и откуда. Правки из Hypixel входят сразу,
// правки из NEU, SkyHanni и вики ждут проверки (Claude или владелец): до решения на сайте остаётся прошлое значение.
// Чистые функции; хранение решений и расписание — в api (src/catalog.js).

/** Поля карточки, за которыми следим (у карточки есть c.from[поле] — откуда взято) */
export const WATCH_FIELDS = ['name', 'rarity', 'category', 'stats', 'tieredStats', 'requires', 'gemSlots', 'stars', 'abilities', 'setBonus',
  'npcSell', 'museum', 'obtainment', 'slayerReq', 'gameStage', 'effects'];

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Короткий отпечаток значения: решение по правке привязано к нему, новое значение — новая проверка */
export function fingerprint(v) {
  const s = JSON.stringify(v ?? null);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}
export const changeId = (id, field, after) => `${id}|${field}|${fingerprint(after)}`;
const fromHypixel = f => f === 'hypixel';

/**
 * Изменения полей вещей между сборками.
 * @returns {{ hypixel: Change[], other: Change[] }}  Change = { id, name, field, from, before, after, key }
 */
export function watchDiff(prev, cat, { fields = WATCH_FIELDS, max = 500 } = {}) {
  const out = { hypixel: [], other: [] };
  if (!prev?.items || !cat?.items) return out;
  for (const [id, b] of Object.entries(cat.items)) {
    const a = prev.items[id];
    if (!a) continue;
    for (const f of fields) {
      if (same(a[f], b[f])) continue;
      const from = b.from?.[f] || (b[f] == null ? a.from?.[f] || 'removed' : 'derived');
      const ch = { id, name: b.name || id, field: f, from, before: a[f] ?? null, after: b[f] ?? null, key: changeId(id, f, b[f]) };
      const list = fromHypixel(from) ? out.hypixel : out.other;
      if (list.length < max) list.push(ch);
    }
  }
  return out;
}

/**
 * Придержать непроверенные правки: в cat поле возвращается к прошлому значению, пока решение не «принять».
 * decisions: { [key]: 'accepted'|'rejected'|... }. Меняет cat на месте. Возвращает правки с состоянием.
 * Отклонённая правка тоже держится на прошлом значении. Принятая входит.
 */
export function holdUnreviewed(cat, prev, other, decisions = {}) {
  const out = [];
  for (const ch of other) {
    const st = decisions[ch.key] || 'wait';
    if (st !== 'accepted' && cat.items[ch.id] && prev?.items?.[ch.id]) {
      const c = cat.items[ch.id], p = prev.items[ch.id];
      if (p[ch.field] === undefined) delete c[ch.field]; else c[ch.field] = p[ch.field];
      if (c.from) { if (p.from?.[ch.field]) c.from[ch.field] = p.from[ch.field]; else delete c.from[ch.field]; }
    }
    out.push({ ...ch, status: st });
  }
  return out;
}
