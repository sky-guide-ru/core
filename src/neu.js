// Загрузка базы предметов из репозитория NotEnoughUpdates (рецепты, где взять, вики-ссылки)
import fs from 'node:fs';
import path from 'node:path';
import { openZip } from './lib/zip-lazy.js';
import { config } from './config.js';
import { stripColor } from './nbt.js';
import { englishName } from './names.js';
import { fixNpcCoords } from './lib/npc-fixes.js';
import { patchTalismanUpgrades } from './lib/acc-upgrades.js';
import { npcRename } from './catalog/neu-fixes.js';

const ZIP_URL = 'https://github.com/NotEnoughUpdates/NotEnoughUpdates-REPO/archive/refs/heads/master.zip';
const RAW = 'https://raw.githubusercontent.com/NotEnoughUpdates/NotEnoughUpdates-REPO/master/';

export const neu = {
  items: new Map(),       // id -> item
  constants: {},          // leveling, misc, pets, ...
  loadedAt: 0,
  fetchedAt: 0,           // когда скачан архив NEU-REPO (дата данных NEU для споров источников в справочнике)
  source: 'none',
};

const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'DIVINE', 'SPECIAL', 'VERY SPECIAL', 'ULTIMATE', 'ADMIN'];

function parseItem(j) {
  return fixNpcName(fixNpcCoords(parseItemRaw(j)));
}

/** NPC переименовали, а NEU держит старое имя (catalog/neu-fixes.js npcRename): «Kuudra Gatekeeper (NPC)» → «Crag (NPC)» */
function fixNpcName(it) {
  const now = it?.id && npcRename(it.id);
  if (!now) return it;
  const was = it.name.replace(/ \(NPC\)$/, '');
  return { ...it, name: it.name.replace(was, now), rawName: String(it.rawName || '').replace(was, now) };
}

// Строки одной копии вещи, а не самой вещи: NEU снимал описание с чьей-то копии — кто нашёл, купил, получил или подарил, номер копии,
// аукцион, место в таблице. Это ник игрока и чужие числа: ни в описание на сайте, ни в справочник им не надо
const COPY_LINE = new RegExp([
  /^(?:Awarded [Tt]o|To|From|Discoverer|Hunter|Purchased by|Purchased b|Earned by|Found by|Player):/.source, // «Purchased b:» — так у Priceless the Fish
  /^Earned by \[/.source,
  /^(?:Edition|Auction|Bid|(?:Leaderboard )?Position):? ?#/.source, // Edition #543, Edition: #???, Bid #3, Position: #10
  /^Edition \d/.source,
  /\[(?:VIP|MVP|YOUTUBE|ADMIN|GM|MOD|HELPER|OWNER|PIG|INNIT|MOJANG|EVENTS|STAFF)[^\]]*\] ?\w/.source, // ник с рангом в любом месте строки
].join('|'));

// Одна копия там, где COPY_LINE её не узнаёт: cut — вырезать слова из строки, line — ещё строки одной копии (абзац уходит, как у COPY_LINE)
const COPY_ITEM = {
  // ник без ранга посреди фразы: «… from Dean advocating for <ник> to join the Mage faction!» → «… from Dean to join the Mage faction!»
  DEAN_LETTER_OF_RECOMMENDATION: { cut: / advocating for .*$/ },
  // базовых статов нет, Damage и Strength — по +1 за каждый Fear владельца (вики Great_Spook_Sword): «+6» — копия с 6 Fear
  GREAT_SPOOK_SWORD: { line: /^(?:Damage|Strength): / },
};

/**
 * Описание без абзацев одной копии (COPY_LINE, COPY_ITEM): абзац уходит целиком — с «Total Contributions», датой, очками и местом;
 * строка редкости в конце остаётся всегда.
 * @param {string[]} lore строки описания NEU (с §-цветами)
 * @param {string} [id] id вещи — для COPY_ITEM
 * @returns {string[]} тот же массив, если убирать нечего
 */
export function dropCopyLines(lore, id) {
  const fix = COPY_ITEM[id];
  if (fix?.cut) lore = lore.map(l => String(l).replace(fix.cut, ''));
  const plain = lore.map(l => stripColor(String(l)).trim()), copy = l => COPY_LINE.test(l) || !!fix?.line?.test(l);
  if (!plain.some(copy)) return lore;
  const last = plain.length - 1, drop = new Set();
  for (let i = 0; i <= last;) {
    if (!plain[i]) { i++; continue; }
    let j = i;
    while (j <= last && plain[j]) j++;
    if (plain.slice(i, j).some(copy)) for (let k = i; k < j; k++) if (k !== last) drop.add(k);
    i = j;
  }
  const out = [];
  let cut = false; // перед этой строкой убран абзац
  for (let k = 0; k <= last; k++) {
    if (drop.has(k)) { cut = true; continue; }
    // там, где стоял убранный абзац, — без пустой строки в начале и без двух подряд; свои пустые строки описания остаются
    if (!plain[k] && cut && (!out.length || !stripColor(String(out[out.length - 1])).trim())) continue;
    if (plain[k]) cut = false;
    out.push(lore[k]);
  }
  return out;
}

function parseItemRaw(j) {
  const lore = dropCopyLines(j.lore || [], j.internalname);
  const last = stripColor(lore[lore.length - 1] || '');
  const rarity = RARITIES.slice().reverse().find(r => last.startsWith(r) || last.startsWith('a ' + r)) || null;
  const type = last.replace(/^(?:a )?(VERY SPECIAL|COMMON|UNCOMMON|RARE|EPIC|LEGENDARY|MYTHIC|DIVINE|SPECIAL|ULTIMATE|ADMIN)\s*/, '').replace(/^DUNGEON\s+/, '').trim() || null;
  return {
    id: j.internalname,
    name: stripColor(j.displayname || j.internalname).replace(/^[^\p{L}\p{N}\[(]+/u, '').trim(),
    rawName: j.displayname,
    mcId: j.itemid,
    damage: j.damage || 0,
    rawNbt: j.nbttag || '',
    lore,
    requirements: j.requirements,
    catacombs_requirements: j.catacombs_requirements,
    rarity,
    type,
    recipe: j.recipe || null,
    recipes: j.recipes || [],
    info: j.info || [],
    infoType: j.infoType || null,
    crafttext: j.crafttext || '',
    vanilla: !!j.vanilla,
    island: j.island || null, x: j.x ?? null, y: j.y ?? null, z: j.z ?? null, slayer_req: j.slayer_req || null,
  };
}

async function download(url, dest) {
  const res = await fetch(url, { headers: { 'User-Agent': config.userAgent } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

function loadFromZip(file) {
  // Читаем по одному файлу с диска, а не весь архив (22 МБ) в память разом
  const zip = openZip(file);
  const items = new Map();
  const constants = {};
  try {
    for (const [n, e] of zip.entries) {
      if (!n.endsWith('.json')) continue;
      if (/\/items\/[^/]+\.json$/.test(n)) {
        try { const it = parseItem(JSON.parse(zip.read(e).toString('utf8'))); if (it.id) items.set(it.id, it); } catch {}
      } else if (/\/constants\/[^/]+\.json$/.test(n)) {
        try { constants[path.basename(n, '.json')] = JSON.parse(zip.read(e).toString('utf8')); } catch {}
      }
    }
  } finally { zip.close(); }
  patchTalismanUpgrades(constants.misc);
  return { items, constants };
}

/** Та же загрузка из распакованной папки репо (git clone): для scripts/catalog-snapshot.mjs, когда архив с github недоступен */
export function loadNeuDir(dir) {
  const items = new Map(), constants = {};
  const rd = f => JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const f of fs.readdirSync(path.join(dir, 'items'))) {
    if (!f.endsWith('.json')) continue;
    try { const it = parseItem(rd(path.join(dir, 'items', f))); if (it.id) items.set(it.id, it); } catch {}
  }
  for (const f of fs.readdirSync(path.join(dir, 'constants'))) {
    if (f.endsWith('.json')) try { constants[path.basename(f, '.json')] = rd(path.join(dir, 'constants', f)); } catch {}
  }
  patchTalismanUpgrades(constants.misc);
  return { items, constants };
}

/** Загрузить уже скачанный архив NEU без сети (отдельный процесс пересчёта контрольных профилей, catalog/impact-run.js) */
export function loadNeuZip(zipPath) {
  const { items, constants } = loadFromZip(zipPath);
  Object.assign(neu, { items, constants, loadedAt: Date.now(), fetchedAt: fs.statSync(zipPath).mtimeMs, source: 'zip' });
  return neu;
}

export async function loadNeu({ force = false } = {}) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const zipPath = path.join(config.dataDir, 'neu-repo.zip');
  const stale = !fs.existsSync(zipPath) || Date.now() - fs.statSync(zipPath).mtimeMs > config.neuRefresh;
  if (force || stale) {
    try {
      console.log('[NEU] скачиваю базу предметов…');
      await download(ZIP_URL, zipPath + '.tmp');
      fs.renameSync(zipPath + '.tmp', zipPath);
    } catch (e) {
      console.warn('[NEU] не удалось скачать архив:', e.message);
    }
  }
  if (fs.existsSync(zipPath)) {
    const { items, constants } = loadFromZip(zipPath);
    Object.assign(neu, { items, constants, loadedAt: Date.now(), fetchedAt: fs.statSync(zipPath).mtimeMs, source: 'zip' });
    console.log(`[NEU] загружено предметов: ${items.size}`);
    return;
  }
  // Запасной путь: хотя бы константы по одной
  for (const c of ['sacks', 'essenceshops', 'leveling', 'misc', 'pets', 'parents', 'essencecosts', 'museum', 'enchants', 'reforgestones', 'reforges', 'gemstonecosts', 'petnums', 'bonuses', 'bestiary']) {
    try {
      const r = await fetch(RAW + `constants/${c}.json`);
      if (r.ok) neu.constants[c] = await r.json();
    } catch {}
  }
  patchTalismanUpgrades(neu.constants.misc);
  neu.source = 'raw';
}

export async function getItem(id) {
  if (neu.items.has(id)) return neu.items.get(id);
  // Ссылка, набранная руками: /api/item/hyperion → HYPERION
  const up = String(id || '').toUpperCase();
  if (up !== id && neu.items.has(up)) return neu.items.get(up);
  if (neu.source !== 'raw') return null;
  try {
    const r = await fetch(RAW + `items/${encodeURIComponent(id)}.json`);
    if (!r.ok) return null;
    const it = parseItem(await r.json());
    neu.items.set(id, it);
    return it;
  } catch { return null; }
}

export function itemName(id) {
  // Bazaar пишет «INK_SACK:3», NEU — «INK_SACK-3»
  const it = neu.items.get(id) || (String(id).includes(':') ? neu.items.get(String(id).replace(':', '-')) : null);
  // Питомцы в NEU называются «[Lvl {LVL}] Megalodon»: шаблон уровня в названии не показываем
  if (it) return String(it.name || '').replace(/^\[Lvl \{LVL\}\]\s*/, '') || it.name;
  // ENCHANTMENT_LAPIDARY_1, SHARD_SEA_EMPEROR и прочие Bazaar-ID — через базу items-ru, иначе собираем из ID
  return englishName(id);
}

// Аксессуары (для расчёта недостающих и Accessory Power)
export function allAccessories() {
  const out = [];
  for (const it of neu.items.values()) {
    if (it.type && /^(ACCESSORY|HATCESSORY)$/.test(it.type) && !/;/.test(it.id)) out.push(it);
  }
  return out;
}
