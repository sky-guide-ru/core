// Загрузка SkyHanni-REPO (MIT, © SkyHanni contributors): constants/*.json и constants/island_graphs/*.json.
// Как src/neu.js: архив раз в 6 часов в data/, читаем по одному файлу. Нужен справочнику (src/catalog).
import fs from 'node:fs';
import path from 'node:path';
import { openZip } from './lib/zip-lazy.js';
import { config } from './config.js';

const ZIP_URL = 'https://github.com/SkyHanniStudios/SkyHanni-REPO/archive/refs/heads/main.zip';

export const skyhanni = { constants: {}, islandGraphs: {}, loadedAt: 0, source: 'none' };

/** Прочитать архив SkyHanni-REPO (чистая часть, для тестов) */
export function readSkyhanniZip(file) {
  const zip = openZip(file);
  const constants = {}, islandGraphs = {};
  try {
    for (const [n, e] of zip.entries) {
      if (!n.endsWith('.json')) continue;
      let m = /\/constants\/island_graphs\/([^/]+)\.json$/.exec(n);
      if (m) { try { islandGraphs[m[1]] = JSON.parse(zip.read(e).toString('utf8')); } catch {} continue; }
      m = /\/constants\/([^/]+)\.json$/.exec(n);
      if (m) { try { constants[m[1]] = JSON.parse(zip.read(e).toString('utf8')); } catch {} }
    }
  } finally { zip.close(); }
  return { constants, islandGraphs };
}

/** Из распакованной папки репо (git clone), см. loadNeuDir */
export function readSkyhanniDir(dir) {
  const constants = {}, islandGraphs = {};
  const rd = f => JSON.parse(fs.readFileSync(f, 'utf8'));
  const jsons = d => (fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.json')) : []);
  for (const f of jsons(path.join(dir, 'constants'))) try { constants[f.slice(0, -5)] = rd(path.join(dir, 'constants', f)); } catch {}
  for (const f of jsons(path.join(dir, 'constants', 'island_graphs'))) try { islandGraphs[f.slice(0, -5)] = rd(path.join(dir, 'constants', 'island_graphs', f)); } catch {}
  return { constants, islandGraphs };
}

export async function loadSkyhanni({ force = false, fetcher = globalThis.fetch } = {}) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const zipPath = path.join(config.dataDir, 'skyhanni-repo.zip');
  const stale = !fs.existsSync(zipPath) || Date.now() - fs.statSync(zipPath).mtimeMs > config.neuRefresh;
  if (force || stale) {
    try {
      const res = await fetcher(ZIP_URL, { headers: { 'User-Agent': config.userAgent } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      fs.writeFileSync(zipPath + '.tmp', Buffer.from(await res.arrayBuffer()));
      fs.renameSync(zipPath + '.tmp', zipPath);
    } catch (e) { console.warn('[SkyHanni] не удалось скачать архив:', e.message); }
  }
  if (!fs.existsSync(zipPath)) return skyhanni;
  Object.assign(skyhanni, readSkyhanniZip(zipPath), { loadedAt: Date.now(), source: 'zip' });
  console.log(`[SkyHanni] файлов constants: ${Object.keys(skyhanni.constants).length}, островов: ${Object.keys(skyhanni.islandGraphs).length}`);
  return skyhanni;
}
