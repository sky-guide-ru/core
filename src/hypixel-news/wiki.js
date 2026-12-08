// Посты Hypixel о SkyBlock со страниц Changelog официальной вики (hypixelskyblock.minecraft.wiki).
// Вики зеркалит каждый пост форума на странице «Changelog/ГГГГ/Month D» (несколько постов за день — подстраницы /0, /1…)
// и ставит в начале шаблон {{Update Link|post=N|title=…|ahn=true|announcement=true}}. Здесь только разбор; сеть — у вызывающего.
export const WIKI_API = 'https://hypixelskyblock.minecraft.wiki/api.php';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const listUrl = year => `${WIKI_API}?action=query&list=allpages&apprefix=${encodeURIComponent(`Changelog/${year}/`)}&aplimit=500&format=json`;
export const pageUrl = title => `${WIKI_API}?action=parse&page=${encodeURIComponent(title)}&prop=wikitext&redirects=1&format=json`;
// Число в шаблоне {{Update Link|post=N}} — id ТЕМЫ форума (так вики и строит ссылку: hypixel.net/threads/N), не id поста:
// /posts/N/ открывал случайный старый пост 2017 года.
export const sourceUrl = post => `https://hypixel.net/threads/${post}/`;
/** Сохранённые раньше посты имеют source /posts/N/ — вернуть верную ссылку на тему (id оканчивается номером N) */
export const postSource = p => {
  const n = /^https:\/\/hypixel\.net\/posts\/(\d+)\/?$/.exec(String(p?.source || ''))?.[1] || (!p?.source ? /-(\d+)$/.exec(String(p?.id || ''))?.[1] : null);
  return n ? sourceUrl(n) : p?.source;
};

/** «Changelog/2026/December 1/0» → { date: '2026-12-01', sub: '0' }; чужие страницы → null */
export function datedTitle(title) {
  const m = /^Changelog\/(\d{4})\/([A-Z][a-z]+) (\d{1,2})(?:\/(.+))?$/.exec(String(title || ''));
  const mon = m ? MONTHS.indexOf(m[2]) : -1;
  if (mon < 0) return null;
  return { date: `${m[1]}-${String(mon + 1).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`, sub: m[4] || null };
}

/** Ответ allpages → страницы с датой, новые первыми */
export function changelogPages(json) {
  return (json?.query?.allpages || []).map(p => ({ title: p.title, ...datedTitle(p.title) })).filter(p => p.date)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.title < b.title ? -1 : 1));
}

/** Страница-оглавление дня ({{Tabview|…}}) → её подстраницы; обычный пост → [] */
export function tabPages(wikitext) {
  if (!/^\s*\{\{Tabview/i.test(String(wikitext || ''))) return [];
  return [...String(wikitext).matchAll(/\|-\|\s*(Changelog\/[^|\n]+?)\s*\|/g)].map(m => m[1]);
}

const param = (body, name) => new RegExp(`\\|\\s*${name}\\s*=\\s*([^|}\\n]*)`).exec(body)?.[1]?.trim() || '';

/** Шаблоны и разметка вики → читаемый текст (заголовки «== », списки «* » остаются) */
export function cleanWikitext(src) {
  let s = String(src || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '');
  s = s.replace(/\[\[File:[^\]]*\]\]/gi, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, '$1').replace(/\[https?:\/\/\S+\]/g, '');
  // {{Item|X}}, {{Green|X}} → X; {{Stier|5}} → Tier 5; служебные — прочь. Вложенные шаблоны снимаем изнутри наружу
  for (let i = 0; i < 6 && /\{\{/.test(s); i++) {
    s = s.replace(/\{\{([^{}]*)\}\}/g, (all, body) => {
      const parts = body.split('|').map(x => x.trim());
      const name = parts[0].toLowerCase();
      if (/^(toc|cs|csb|update link|partial changelog|clear|center)\b/.test(name)) return name === 'center' ? parts.slice(1).join(' ') : name === 'csb' ? `\n${parts.at(-1)}:\n` : '';
      if (name === 'stier') return `Tier ${parts[1] || ''}`;
      const vals = parts.slice(1).filter(x => !/^[a-z_]+=/.test(x));
      return vals.length ? vals.at(-1) : (parts.length === 1 && /^[A-Za-z ]{3,20}$/.test(parts[0]) ? parts[0] : '');
    });
  }
  s = s.replace(/'''?/g, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '').replace(/[​ ]/g, ' ');
  // таблицы: строка — ячейки через « | »
  s = s.replace(/^\{\|.*$/gm, '').replace(/^\|\}$/gm, '').replace(/^\|-.*$/gm, '').replace(/^[!|]\s?/gm, '').replace(/\s*(\|\||!!)\s*/g, ' | ');
  return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Вики-текст поста → { post, title, alpha, announcement, description, partial, text }; без шаблона Update Link → null */
export function parsePost(wikitext) {
  const src = String(wikitext || '');
  const m = /\{\{Update Link([\s\S]*?)\}\}\s*/.exec(src);
  if (!m) return null;
  const post = Number(param(m[1], 'post'));
  if (!post) return null;
  return {
    post, title: param(m[1], 'title').replace(/^\[[A-Z][a-z]+ \d+\]\s*/, ''),
    alpha: param(m[1], 'ahn') === 'true', announcement: param(m[1], 'announcement') === 'true',
    description: cleanWikitext(param(m[1], 'description') || (/\|description=([\s\S]*)$/.exec(m[1])?.[1] ?? '')),
    partial: /\{\{Partial Changelog\}\}/i.test(src),
    text: cleanWikitext(src.slice(m.index + m[0].length)),
  };
}

/**
 * Новые посты за последние days дней. fetchJson(url) → JSON; known(id) — уже есть в хранилище.
 * @returns {Promise<{ id, date, wikiTitle, post, srcTitle, alpha, announcement, description, partial, text, source }[]>}
 */
export async function collectPosts({ fetchJson, known = () => false, now = Date.now(), days = 10, max = 12 }) {
  const today = new Date(now), since = new Date(now - days * 86400_000).toISOString().slice(0, 10);
  const years = [...new Set([today.getUTCFullYear(), new Date(now - days * 86400_000).getUTCFullYear()])];
  let pages = [];
  for (const y of years) pages = pages.concat(changelogPages(await fetchJson(listUrl(y))));
  const out = [];
  // страница дня с подстраницами — оглавление; сами посты лежат в подстраницах
  const withSubs = new Set(pages.filter(p => p.sub).map(p => p.title.replace(/\/[^/]+$/, '')));
  for (const p of pages) {
    if (p.date < since || withSubs.has(p.title) || out.length >= max) continue;
    const j = await fetchJson(pageUrl(p.title));
    const parsed = parsePost(j?.parse?.wikitext?.['*']);
    if (!parsed) continue;
    const id = `${p.date}-${parsed.post}`;
    if (known(id)) continue;
    const { title: srcTitle, ...rest } = parsed;
    out.push({ id, date: p.date, wikiTitle: p.title, srcTitle, ...rest, source: sourceUrl(parsed.post) });
  }
  return out;
}
