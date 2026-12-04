// Загрузка структурированных таблиц Hypixel SkyBlock Wiki (Bucket API): дроп мобов, лут сундуков Catacombs, где живут мобы, NPC, мешки.
// Берём только факты (имена, числа, места), тексты вики не копируем. Кэш в data/ раз в сутки. Нужен справочнику (src/catalog).
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const API = 'https://hypixelskyblock.minecraft.wiki/api.php';
/** Таблица вики → поля, которые читаем */
export const WIKI_BUCKETS = {
  mob_drops: ['mob', 'mob_level', 'json'],
  catacombs_loot: ['entry', 'json'],
  mob_stats: ['mob', 'levels', 'spawn_location', 'spawn_condition'],
  npcs: ['name', 'location', 'shop', 'x', 'y', 'z'],
  sacks: ['sack', 'items'],
  crafting_recipes: ['page_name', 'json'],
  shards: ['name', 'rarity', 'category', 'skill', 'families', 'skyblock_id'],
};

/** Страницы, которые разбираем как текст (таблицы лута без Bucket) */
export const WIKI_PAGES = ['Kuudra/Loot', 'Mutations', 'Potions/Brewable Potions', 'Salvaging',
  ...['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'].flatMap(n => [`The Catacombs - Floor ${n}/Loot`, `The Catacombs - Floor ${n}/Master Mode Loot`])];

export const wiki = { data: {}, loadedAt: 0, source: 'none' };

/** Одна таблица целиком (по 500 строк) */
export async function fetchBucket(name, fields, fetcher = globalThis.fetch) {
  let all = [];
  for (let off = 0; off < 20000; off += 500) {
    const q = `bucket('${name}').select(${fields.map(f => `'${f}'`).join(',')}).limit(500).offset(${off}).run()`;
    const res = await fetcher(`${API}?action=bucket&format=json&query=${encodeURIComponent(q)}`, { headers: { 'User-Agent': config.userAgent } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = await res.json();
    if (j.error) throw new Error(`${name}: ${j.error}`);
    all = all.concat(j.bucket || []);
    if ((j.bucket || []).length < 500) break;
  }
  return all;
}

export async function loadWiki({ force = false, fetcher = globalThis.fetch } = {}) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const file = path.join(config.dataDir, 'wiki-buckets.json');
  const stale = !fs.existsSync(file) || Date.now() - fs.statSync(file).mtimeMs > 24 * 3600_000;
  if (force || stale) {
    try {
      const data = {};
      for (const [n, f] of Object.entries(WIKI_BUCKETS)) data[n] = await fetchBucket(n, f, fetcher);
      data.locations = await fetchLocations(fetcher);
      data.shardPages = await fetchPages(data.shards.map(r => r.name).filter(Boolean), fetcher);
      data.pages = {};
      for (const p of WIKI_PAGES) {
        const j = await fetcher(`${API}?action=parse&format=json&prop=wikitext&page=${encodeURIComponent(p)}`, { headers: { 'User-Agent': config.userAgent } }).then(r => r.json());
        if (j.parse?.wikitext?.['*']) data.pages[p] = j.parse.wikitext['*'];
      }
      fs.writeFileSync(file + '.tmp', JSON.stringify(data));
      fs.renameSync(file + '.tmp', file);
    } catch (e) { console.warn('[Wiki] не удалось обновить таблицы:', e.message); }
  }
  if (!fs.existsSync(file)) return wiki;
  Object.assign(wiki, { data: JSON.parse(fs.readFileSync(file, 'utf8')), loadedAt: Date.now(), source: 'file' });
  console.log(`[Wiki] таблиц: ${Object.keys(wiki.data).length}, мобов с дропом: ${wiki.data.mob_drops?.length || 0}`);
  return wiki;
}

/** Шаблон {{Infobox/…}} → поля (с учётом вложенных {{ }} и [[ | ]]) */
export function infobox(w, name) {
  const i = w.indexOf('{{' + name);
  if (i < 0) return null;
  let d = 0, sq = 0, cur = '';
  const parts = [];
  for (let j = i; j < w.length; j++) {
    const two = w.slice(j, j + 2);
    if (two === '{{') { d++; j++; if (d > 1) cur += '{{'; continue; }
    if (two === '}}') { d--; j++; if (d === 0) break; cur += '}}'; continue; }
    if (two === '[[') { sq++; j++; cur += '[['; continue; }
    if (two === ']]') { sq--; j++; cur += ']]'; continue; }
    if (w[j] === '|' && d === 1 && sq === 0) { parts.push(cur); cur = ''; continue; }
    cur += w[j];
  }
  parts.push(cur);
  const f = {};
  for (const p of parts.slice(1)) { const k = /^\s*([a-z_0-9]+)\s*=([\s\S]*)$/.exec(p); if (k) f[k[1]] = k[2].trim(); }
  return f;
}

/** Тексты страниц по 50 за запрос (страницы шардов) */
export async function fetchPages(titles, fetcher = globalThis.fetch) {
  const out = {};
  for (let i = 0; i < titles.length; i += 50) {
    const j = await fetcher(`${API}?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&redirects=1&titles=${encodeURIComponent(titles.slice(i, i + 50).join('|'))}`, { headers: { 'User-Agent': config.userAgent } }).then(r => r.json());
    for (const p of Object.values(j.query?.pages || {})) if (p.revisions) out[p.title] = p.revisions[0].slots?.main?.['*'] || '';
  }
  return out;
}

/** Карточки мест (Infobox/Location): остров, требования входа, ресурсы, мобы */
export async function fetchLocations(fetcher = globalThis.fetch) {
  const H = { headers: { 'User-Agent': config.userAgent } };
  let titles = [], cont = '';
  do {
    const j = await fetcher(`${API}?action=query&list=embeddedin&eititle=Template:Infobox/Location&eilimit=500&einamespace=0&format=json${cont}`, H).then(r => r.json());
    titles = titles.concat((j.query?.embeddedin || []).map(p => p.title));
    cont = j.continue ? '&eicontinue=' + encodeURIComponent(j.continue.eicontinue) : '';
  } while (cont);
  const out = {};
  for (let i = 0; i < titles.length; i += 50) {
    const j = await fetcher(`${API}?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&titles=${encodeURIComponent(titles.slice(i, i + 50).join('|'))}`, H).then(r => r.json());
    for (const p of Object.values(j.query?.pages || {})) {
      const f = infobox(p.revisions?.[0]?.slots?.main?.['*'] || '', 'Infobox/Location');
      if (!f) continue;
      const keep = {};
      for (const k of ['type', 'level', 'resources', 'sublocations', 'mobs', 'prev_location', 'next_location', 'location']) if (f[k]) keep[k] = f[k];
      out[p.title] = keep;
    }
  }
  return out;
}
