// Записывает в catalog/data/verification.json хеши значений сундуков, ПРОВЕРЕННЫХ по живой таблице catacombs_loot вики.
// Запускать только после построчной сверки с вики: node scripts/verify-catacombs.mjs <catalog.json> <ГГГГ-ММ-ДД>
import fs from 'node:fs';
import { chestRowKey, chestRowHash } from '../src/catalog/verify.js';
const [file, date] = process.argv.slice(2);
if (!file || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) { console.error('Нужны путь к справочнику (JSON) и дата сверки ГГГГ-ММ-ДД'); process.exit(1); }
const cat = JSON.parse(fs.readFileSync(file, 'utf8'));
const path = new URL('../src/catalog/data/verification.json', import.meta.url);
const V = JSON.parse(fs.readFileSync(path, 'utf8'));
const rows = {};
for (const s of Object.values(cat.sources)) if (s.kind === 'dungeon_chest' && s.from === 'wiki' && s.chests) rows[chestRowKey(s)] = chestRowHash(s);
V.catacombs_loot = { ...V.catacombs_loot, verifiedAt: date, rows };
fs.writeFileSync(path, JSON.stringify(V, null, 2) + '\n');
console.log('записей:', Object.keys(rows).length);
