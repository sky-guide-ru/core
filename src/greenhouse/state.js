// Что игрок отметил в разделе «Greenhouse»: изученные мутации, открытые клетки и расстановка на сетке.
// Файл data/greenhouse.json: { byUuid: { uuid: { known: ['CHOCONUT'], open: [0, 1, …], cells: { '12': 'WHEAT' } } } }.
// Нужны, потому что Hypixel не отдаёт ни изученные мутации, ни клетки Greenhouse.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { SIZE } from './grid.js';

const FILE = () => path.join(config.dataDir, 'greenhouse.json');
const ID = /^[A-Z0-9_:]{2,40}$/;
const CELLS = SIZE * SIZE;
let cache = null;

function load() {
  if (cache) return cache;
  try { cache = JSON.parse(fs.readFileSync(FILE(), 'utf8')) || {}; } catch { cache = {}; }
  if (!cache.byUuid) cache = { byUuid: {} };
  return cache;
}
function save() {
  try { fs.mkdirSync(config.dataDir, { recursive: true }); fs.writeFileSync(FILE(), JSON.stringify(cache)); } catch { /* останется в памяти до перезапуска */ }
}
const idx = v => Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) < CELLS;

/** Привести присланное к хранимому виду; лишнее и неверное отбрасывается, пустое поле не трогает сохранённое */
export function cleanGreenhouseState(patch = {}) {
  const out = {};
  if (Array.isArray(patch.known)) out.known = [...new Set(patch.known.map(String).filter(x => ID.test(x)))].slice(0, 80);
  if (Array.isArray(patch.open)) out.open = [...new Set(patch.open.filter(idx).map(Number))].sort((a, b) => a - b);
  if (patch.cells && typeof patch.cells === 'object') {
    out.cells = {};
    for (const [k, v] of Object.entries(patch.cells).slice(0, CELLS)) if (idx(k) && ID.test(String(v))) out.cells[Number(k)] = String(v);
  }
  return out;
}

/** Отметки игрока: { known, open, cells }; у нового игрока — null в каждом поле */
export function getGreenhouseState(uuid) {
  const mine = (uuid && load().byUuid[uuid]) || {};
  return { known: mine.known || null, open: mine.open || null, cells: mine.cells || null };
}

/** Сохранить часть отметок (known, open, cells — любые из трёх) */
export function setGreenhouseState(uuid, patch) {
  if (!uuid) throw new Error('Профиль ещё не загружен');
  const d = load();
  d.byUuid[uuid] = { ...(d.byUuid[uuid] || {}), ...cleanGreenhouseState(patch) };
  save();
  return getGreenhouseState(uuid);
}

/** Для тестов: сбросить кэш (файл перечитается). */
export function _resetGreenhouseState() { cache = null; }
