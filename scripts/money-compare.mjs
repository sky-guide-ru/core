// Сравнение «Заработка» на одном снимке без деплоя:
//   node scripts/money-compare.mjs --prices <prices.json.gz> --neu <папка NEU-REPO> [--member <member.json>] [--catalog <catalog.json.gz>]
//     [--mayor «Marina (министр Diana)»] [--perks «Mythological Ritual,…»] [--burrows N] [--out <файл.json>]
// Мэр и перки — как на сервере (analysis/money.js refreshMayor/activePerks); можно взять из снимка цен (поля mayor, perks).
// prices — { bazaar: { id: строка parseBazaar }, npc: { id: цена }, bin?: { id: { price, count, median?, sold24?, sold7? } } }
// (bin — из /v1/auctions; median/sold24/sold7 превращаются в хранилище продаж, как у сервера); member — разобранный профиль
// (parse/profile.js), обезличенный. Без --member берётся тестовый профиль новичка. Запуск на двух версиях core
// (git worktree старого коммита) на одних и тех же файлах даёт честное «до/после».
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = k => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : null; };
const readJson = f => JSON.parse((f.endsWith('.gz') ? zlib.gunzipSync(fs.readFileSync(f)) : fs.readFileSync(f)).toString('utf8'));
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const mod = p => import(pathToFileURL(path.join(root, p)).href);

const mk = await mod('src/market/index.js');
globalThis.__mk = mk;
const { moneyMethods } = await mod('src/market/methods.js');
const { loadNeuDir } = await mod('src/neu.js');

const P = readJson(arg('prices'));
// Продажи аукциона из снимка /v1/auctions: число за 24 ч / 7 дней и медиана → то же хранилище, что ведёт сервер (market/auctions.js)
function soldFrom(bin = {}) {
  const t = Date.parse(P.takenAtAh || P.takenAt) || Date.now();
  const store = { samples: {}, hourly: {} };
  for (const [k, b] of Object.entries(bin)) {
    if (!(b?.median > 0) || !(b.sold24 > 0 || b.sold7 > 0)) continue;
    const d24 = b.sold24 || 0, rest = Math.max(0, (b.sold7 || 0) - d24);
    store.hourly[k] = [...(rest ? [[t - 3 * 86400e3, rest, rest * b.median]] : []), ...(d24 ? [[t - 3600e3, d24, d24 * b.median]] : [])];
    store.samples[k] = [[t - 3600e3, b.median], [t - 3600e3, b.median], [t - 3600e3, b.median]];
  }
  return store;
}
const neu = loadNeuDir(arg('neu'));
const now = Date.parse(P.takenAt) || Date.now();
const catalog = arg('catalog') ? readJson(arg('catalog')) : null;
const ctx = {
  bazaar: new Map(Object.entries(P.bazaar || {})), bin: new Map(Object.entries(P.bin || {})), binVar: new Map(),
  history: {}, binHistory: {}, sold: soldFrom(P.bin), constants: neu.constants, items: neu.items, catalog,
  npc: new Map(Object.entries(P.npc || {})), name: id => neu.items.get(id)?.name || id, kind: () => null, tax: 0.01125, now,
};
let member;
if (arg('member')) member = readJson(arg('member'));
else member = (await import(pathToFileURL(path.join(root, 'test/fixtures/newbie.js')).href)).newbieMember();

// Magic Find игрока — как на сервере (analysis/money.js memberMf)
let magicFindV;
try { const { magicFind } = await mod('src/calc/magic-find.js'); const t = magicFind(member, { constants: neu.constants })?.total; magicFindV = Number.isFinite(t) && t > 0 ? Math.round(t) : undefined; } catch { magicFindV = undefined; }
const mayor = arg('mayor') ?? P.mayor ?? undefined;
const perksArg = arg('perks') ?? (Array.isArray(P.perks) ? P.perks.join(',') : null);
const perks = perksArg != null ? perksArg.split(',').map(x => x.trim()).filter(Boolean) : undefined;
const burrows = Number(arg('burrows')) || undefined;
const r = await moneyMethods(member, ctx, { magicFind: magicFindV, mayor, perks, dianaBurrows: burrows });
const list = r.methods || r;
const rows = list.map(x => ({
  id: x.id, title: x.title, fit: x.fit ?? null, source: x.source ?? null, available: x.available !== false, ready: x.ready !== false,
  paceTypical: !!x.paceTypical, perHour: Math.round(x.coinsPerHour || 0), range: x.coinsPerHourRange || null,
}));
const cat = x => (!x.available ? 'недоступен' : x.fit === 'sessions' ? 'свои сессии' : x.fit === 'profile' ? (x.paceTypical ? 'по профилю, темп типичный' : 'по профилю') : x.fit === 'market' ? 'рынок, темп типичный' : x.fit === 'estimate' ? 'ориентир' : 'нет данных');
const stats = {};
for (const x of rows) stats[cat(x)] = (stats[cat(x)] || 0) + 1;
const out = { mayor: mayor || null, perks: perks || null, burrows: burrows || null, core: JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version, total: rows.length, stats, rows };
if (arg('out')) fs.writeFileSync(arg('out'), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ core: out.core, mayor: out.mayor, perks: out.perks, burrows: out.burrows, total: out.total, stats }, null, 1));
