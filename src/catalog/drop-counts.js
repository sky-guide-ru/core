// Сколько штук падает с моба по вики: данные в catalog/data/drop-counts.json (шаблон Mob Drops Table, 23.11.2026).
// Считается один раз при сборке справочника и кладётся в источник дропа (wikiCount), дальше его читают все разделы.
import fs from 'node:fs';
const COUNTS = JSON.parse(fs.readFileSync(new URL('./data/drop-counts.json', import.meta.url), 'utf8'));
const strip = s => String(s || '').replace(/§./g, '').trim();

/** Количество по странице моба на вики: страница из NEU info (…/w/Title), с учётом перенаправлений */
export function wikiDropAmount(mob, itemName) {
  const url = (mob?.info || []).find(u => /\/w\//.test(u));
  if (!url || !itemName) return null;
  let title = decodeURIComponent(url.split('/w/')[1] || '').replace(/_/g, ' ').replace(/#.*$/, '');
  title = COUNTS.redirects[title] || title;
  const name = strip(itemName);
  const m = COUNTS.multi[title]?.[name];
  if (m) return { min: m[0], max: m[1], src: 'wiki' };
  if (COUNTS.ones[title]?.includes(name)) return { min: 1, max: 1, src: 'wiki' };
  return null;
}

/**
 * Сколько штук падает за раз: из подписи NEU «Drop Count: x20-35» или из id ("ESSENCE_CRIMSON:25").
 * @returns {{ min: number, max: number }|null}  null — в базе не указано (обычно 1 шт.)
 */
export function dropAmount(d) {
  for (const e of d?.extra || []) {
    const m = /Drop Count:\s*x?\s*([\d.,]+)(?:\s*[-–]\s*([\d.,]+))?/i.exec(strip(e));
    if (m) {
      const a = Number(m[1].replace(',', '.')), b = Number((m[2] || m[1]).replace(',', '.'));
      if (Number.isFinite(a) && Number.isFinite(b)) return { min: Math.min(a, b), max: Math.max(a, b) };
    }
  }
  const m = /:(\d+(?:\.\d+)?)$/.exec(String(d?.id || ''));
  if (m && Number(m[1]) > 0) return { min: Number(m[1]), max: Number(m[1]) };
  return null;
}
