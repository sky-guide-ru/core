// Снимок справочника для тредов и мода: scripts/catalog-snapshot.mjs [--out папка] [--force]
// Собирает то же, что api раз в сутки (buildCatalog), но из облака без ключа Hypixel:
//   NEU и SkyHanni — git clone (github.com работает, архивы codeload закрыты), вики — api.php, Hypixel — api.hypixel.net,
//   а если он закрыт — дамп Hypixel resources из <out>/hypixel/ (кладётся туда один раз: items, skills, collections, election, bingo .json).
// Результат: <out>/catalog.json.gz + <out>/meta.json (дата, версия core, откуда Hypixel). Свежий снимок (моложе суток) не пересобирается.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

export const DEFAULT_OUT = process.env.CATALOG_SNAPSHOT_DIR || (fs.existsSync('/mnt/project-files') ? '/mnt/project-files/catalog-snapshot' : path.join(os.homedir(), '.cache', 'sky-guide-catalog'));
const DAY = 24 * 3600_000;
const REPOS = { neu: 'https://github.com/NotEnoughUpdates/NotEnoughUpdates-REPO.git', sh: 'https://github.com/SkyHanniStudios/SkyHanni-REPO.git' };

export function readSnapshot(out = DEFAULT_OUT) {
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(out, 'meta.json'), 'utf8'));
    const cat = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(out, 'catalog.json.gz'))).toString('utf8'));
    return { cat, meta };
  } catch { return null; }
}
export const snapshotAge = (out = DEFAULT_OUT) => { try { return Date.now() - JSON.parse(fs.readFileSync(path.join(out, 'meta.json'), 'utf8')).builtAt; } catch { return Infinity; } };

async function hypixelResources(out, log) {
  const names = { items: 'items', skills: 'skills', collections: 'collections', election: 'election', bingo: 'bingo' };
  const dumpDir = path.join(out, 'hypixel');
  const res = {}; let via = 'api.hypixel.net';
  for (const n of Object.keys(names)) {
    try {
      const r = await fetch(`https://api.hypixel.net/v2/resources/skyblock/${n}`, { signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      res[n] = await r.json();
      fs.mkdirSync(dumpDir, { recursive: true });
      fs.writeFileSync(path.join(dumpDir, `${n}.json`), JSON.stringify(res[n])); // свежий дамп на следующий раз
    } catch (e) {
      const f = path.join(dumpDir, `${n}.json`);
      if (!fs.existsSync(f)) { if (n === 'items') throw new Error(`Hypixel закрыт (${e.message}), дампа ${f} нет: положите туда /v2/resources/skyblock/items`); res[n] = null; continue; }
      res[n] = JSON.parse(fs.readFileSync(f, 'utf8'));
      via = `дамп от ${new Date(res.items?.lastUpdated || fs.statSync(f).mtimeMs).toISOString().slice(0, 10)}`;
    }
  }
  log(`Hypixel: ${via}`);
  return { res, via };
}

export async function buildSnapshot({ out = DEFAULT_OUT, force = false, log = console.error } = {}) {
  fs.mkdirSync(out, { recursive: true });
  if (!force && snapshotAge(out) < DAY) return readSnapshot(out);
  const work = path.join(os.tmpdir(), 'sky-guide-snap');
  fs.mkdirSync(work, { recursive: true });
  for (const [k, url] of Object.entries(REPOS)) {
    const d = path.join(work, k);
    if (fs.existsSync(path.join(d, '.git'))) execFileSync('git', ['-C', d, 'pull', '-q', '--ff-only'], { stdio: 'ignore' });
    else execFileSync('git', ['clone', '-q', '--depth', '1', url, d], { stdio: 'ignore' });
  }
  const commit = k => execFileSync('git', ['-C', path.join(work, k), 'rev-parse', '--short', 'HEAD']).toString().trim();
  process.env.DATA_DIR = path.join(work, 'data'); // кэш вики-таблиц (config.dataDir)
  const { loadNeuDir } = await import('../src/neu.js');
  const { readSkyhanniDir } = await import('../src/skyhanni.js');
  const { loadWiki } = await import('../src/wiki.js');
  const { buildCatalog } = await import('../src/catalog/index.js');
  const neu = { ...loadNeuDir(path.join(work, 'neu')), commit: commit('neu') };
  const skyhanni = { ...readSkyhanniDir(path.join(work, 'sh')), commit: commit('sh') };
  const wiki = await loadWiki().catch(() => ({}));
  const { res, via } = await hypixelResources(out, log);
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const cat = buildCatalog({ hypixel: { items: res.items.items, lastUpdated: res.items.lastUpdated, skills: res.skills, collections: res.collections, election: res.election, bingo: res.bingo }, neu, skyhanni, wiki: wiki || {}, now: Date.now() });
  cat.core = pkg.version;
  const meta = { builtAt: Date.now(), core: pkg.version, version: cat.version, hypixel: via, neu: neu.commit, skyhanni: skyhanni.commit, wikiTables: Object.keys(wiki?.data || {}).length, items: Object.keys(cat.items).length, edges: cat.edges.length };
  fs.writeFileSync(path.join(out, 'catalog.json.gz.tmp'), zlib.gzipSync(JSON.stringify(cat)));
  fs.renameSync(path.join(out, 'catalog.json.gz.tmp'), path.join(out, 'catalog.json.gz'));
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta, null, 1));
  return { cat, meta };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const a = process.argv.slice(2);
  const out = a.includes('--out') ? a[a.indexOf('--out') + 1] : DEFAULT_OUT;
  const t0 = Date.now();
  const { meta } = await buildSnapshot({ out, force: a.includes('--force') });
  console.log(`снимок: ${out} · ${meta.items} вещей, ${meta.edges} связей · Hypixel: ${meta.hypixel} · NEU ${meta.neu} · собран ${new Date(meta.builtAt).toISOString()} · ${Date.now() - t0} мс`);
}
