// Официальный ресурс-пак Hypixel SkyBlock: сайт сам скачивает его с api.hypixel.net/v2/resources/packs,
// чтобы у новых предметов (патчи 0.26+) были настоящие иконки без ручной возни с паками.
// Лицензия пака разрешает использование сообществом (в архиве лежит LICENSE), поэтому он лежит отдельно
// от пользовательских паков (packs/) — в data/packs-auto/ — и текстуры из него видят все.
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { config } from './config.js';

export const OFFICIAL_PACK_FILE = 'Hypixel SkyBlock (official).zip';
const LIST_URL = 'https://api.hypixel.net/v2/resources/packs';
const PREFERRED_FORMAT = 97;
const META_FILE = 'official.json';

export const autoPacksDir = () => path.join(config.dataDir, 'packs-auto');

/** Из ответа API выбрать версию пака: самую новую (packFormat) из тех, что отдал Hypixel. */
export function pickPackVersion(list, { id = 'SkyBlock', format } = {}) {
  const pack = (list?.packs || []).find(p => p.id === id);
  if (!pack?.versions?.length) return null;
  const versions = [...pack.versions].sort((a, b) => b.packFormat - a.packFormat);
  // Без явного формата берём 97: архив 104 на проде читался не полностью (1406 предметов из 1890, нет Glistening Scale), 97 — целиком
  const v = versions.find(x => x.packFormat === (format || PREFERRED_FORMAT)) || (format ? null : versions[0]);
  return v ? { deployId: pack.deployId, lastUpdated: pack.lastUpdated, ...v } : null;
}

/**
 * Скачать пак, если вышла новая выкладка (deployId). Возвращает { updated, deployId } или { updated:false, error }.
 * Не бросает: сбой сети не должен ломать сайт — остаётся прошлый скачанный пак.
 */
export async function syncOfficialPack({ dir = autoPacksDir(), format, fetchImpl = fetch } = {}) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const metaPath = path.join(dir, META_FILE);
    let meta = {};
    try { meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch { /* первого скачивания ещё не было */ }
    const headers = { 'User-Agent': config.userAgent };
    const r = await fetchImpl(LIST_URL, { headers, signal: AbortSignal.timeout(15_000) });
    if (!r.ok) return { updated: false, error: `HTTP ${r.status}` };
    const v = pickPackVersion(await r.json(), { format });
    if (!v) return { updated: false, error: 'в ответе нет пака SkyBlock' };
    const file = path.join(dir, OFFICIAL_PACK_FILE);
    // Файл на диске должен совпадать с хэшем из списка Hypixel: раньше мог остаться устаревший или неполный архив
    // (на проде лежал пак без 480 новых предметов при том же deployId). Перекачиваем один раз на хэш: если хэш списка
    // считается иначе и не совпадёт и после скачивания, больше не качаем, пока он не сменится.
    const sha1 = x => crypto.createHash('sha1').update(x).digest('hex');
    const isSha1 = /^[0-9a-f]{40}$/i.test(v.hash || '');
    const want = isSha1 ? v.hash.toLowerCase() : null;
    const same = meta.deployId === v.deployId && meta.packFormat === v.packFormat && fs.existsSync(file)
      && (!want || meta.tried === want || sha1(fs.readFileSync(file)) === want);
    if (same) return { updated: false, deployId: v.deployId };
    const z = await fetchImpl(v.url, { headers, signal: AbortSignal.timeout(120_000) });
    if (!z.ok) return { updated: false, error: `HTTP ${z.status} ${v.url}` };
    const buf = Buffer.from(await z.arrayBuffer());
    if (buf.length < 1024 || buf.readUInt32BE(0) !== 0x504b0304) return { updated: false, error: 'скачан не zip-архив' };
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, file); // подмена целиком: читающий поток никогда не увидит половину файла
    fs.writeFileSync(metaPath, JSON.stringify({ deployId: v.deployId, packFormat: v.packFormat, hash: v.hash, tried: want, sha1: sha1(buf), lastUpdated: v.lastUpdated, bytes: buf.length, at: new Date().toISOString() }));
    return { updated: true, deployId: v.deployId, bytes: buf.length };
  } catch (e) {
    return { updated: false, error: e.message };
  }
}
