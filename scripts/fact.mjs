#!/usr/bin/env node
// Факт игры из нашего справочника (src/catalog) за секунды. Использование:
//   npm run fact -- <запрос>            карточка: этап, требования, способы получения, шансы, цена NPC, вики
//   npm run fact -- --why <запрос>      цепочка требований до дна
//   npm run fact -- --all <запрос>      без обрезки списков;   --json — сырая карточка;   --mode ironman|island|bingo
//   npm run fact -- --refresh           пересобрать снимок (иначе — если старше суток);   --list <запрос> — только кандидаты
// Запрос: id (HYPERION, island:crystal_hollows), английское или русское название, транслит («гиперион»), жаргон («аоте»).
// Снимок: /mnt/project-files/catalog-snapshot/ (в облаке) или ~/.cache/sky-guide-catalog; CATALOG_SNAPSHOT_DIR меняет папку. Собирается scripts/catalog-snapshot.mjs.
import { buildSnapshot, readSnapshot, snapshotAge, DEFAULT_OUT } from './catalog-snapshot.mjs';
import { resolve, factCard, why } from '../src/catalog/fact.js';

const args = process.argv.slice(2);
const flag = n => { const i = args.indexOf(n); if (i < 0) return false; args.splice(i, 1); return true; };
const opt = n => { const i = args.indexOf(n); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
const refresh = flag('--refresh'), all = flag('--all'), asJson = flag('--json'), wantWhy = flag('--why'), list = flag('--list');
const gameMode = opt('--mode') || undefined;
const query = args.join(' ').trim();
if (!query && !refresh) { console.error('Нужен запрос: npm run fact -- hyperion | --why "summoning eye" | island:crystal_hollows'); process.exit(2); }

let snap = readSnapshot();
const age = snapshotAge();
if (refresh || !snap || age > 24 * 3600_000) {
  try { snap = await buildSnapshot({ force: true, log: m => console.error(`[fact] ${m}`) }); console.error('[fact] снимок обновлён'); }
  catch (e) { if (!snap) { console.error(`[fact] снимка нет и собрать не вышло: ${e.message}`); process.exit(1); } console.error(`[fact] обновить не вышло (${e.message}), беру старый`); }
}
const { cat, meta } = snap;
console.error(`[fact] снимок от ${new Date(meta.builtAt).toISOString().slice(0, 16)}Z · core ${meta.core} · Hypixel: ${meta.hypixel} · NEU ${meta.neu}${DEFAULT_OUT ? '' : ''}`);
if (!query) process.exit(0);
const found = resolve(cat, query);
if (!found.length) { console.log(`В справочнике нет: «${query}». Это дыра: проверьте вики Hypixel и добавьте в src/catalog/data/*-facts.json со ссылкой.`); process.exit(3); }
if (list || found.length > 1) console.log(`Кандидаты: ${found.map(f => `${f.id} (${f.why})`).join(' · ')}\n`);
if (list) process.exit(0);
const top = found[0].id;
if (asJson) console.log(JSON.stringify(cat.items[top] || cat.nodes[top], null, 1));
else console.log(wantWhy ? why(cat, top, { gameMode }) : factCard(cat, top, { gameMode, edgeCap: all ? 1e9 : 12 }));
