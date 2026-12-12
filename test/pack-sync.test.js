import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { randomBytes, createHash } from 'node:crypto';
import { pickPackVersion, syncOfficialPack, OFFICIAL_PACK_FILE } from '../src/pack-sync.js';
import { translateLore } from '../src/items-ru/index.js';

const list = (deployId, formats = [84, 97, 88]) => ({ success: true, packs: [{ id: 'SkyBlock', lastUpdated: 1, deployId, versions: formats.map(f => ({ packFormat: f, hash: 'h' + f, url: `https://x.test/${deployId}/${f}.zip` })) }] });
const zipBuf = () => { const z = new AdmZip(); z.addFile('pack.mcmeta', Buffer.from('{"pack":{}}')); z.addFile('pad.txt', randomBytes(4096)); return z.toBuffer(); };

test('берётся самая новая версия пака, либо заданная', () => {
  assert.equal(pickPackVersion(list('a')).packFormat, 97);
  assert.equal(pickPackVersion(list('a'), { format: 84 }).packFormat, 84);
  assert.equal(pickPackVersion({ packs: [] }), null);
});

test('официальный пак скачивается один раз на выкладку и не ломает сайт при сбое', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'packsync-'));
  let deploy = 'd1', zips = 0;
  const fetchImpl = async url => {
    if (new URL(url).host === 'api.hypixel.net') return { ok: true, status: 200, json: async () => list(deploy) };
    zips++;
    return { ok: true, status: 200, arrayBuffer: async () => zipBuf() };
  };
  const a = await syncOfficialPack({ dir, fetchImpl });
  assert.equal(a.updated, true, JSON.stringify(a));
  assert.ok(fs.existsSync(path.join(dir, OFFICIAL_PACK_FILE)));
  assert.equal((await syncOfficialPack({ dir, fetchImpl })).updated, false); // та же выкладка — не качаем
  assert.equal(zips, 1);
  deploy = 'd2';
  assert.equal((await syncOfficialPack({ dir, fetchImpl })).updated, true);
  const bad = await syncOfficialPack({ dir, fetchImpl: async () => { throw new Error('нет сети'); } });
  assert.equal(bad.updated, false);
  assert.ok(fs.existsSync(path.join(dir, OFFICIAL_PACK_FILE))); // прошлый пак остался
  const html = await syncOfficialPack({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'packsync-')), fetchImpl: async url => new URL(url).host === 'api.hypixel.net' ? { ok: true, json: async () => list('d3') } : { ok: true, arrayBuffer: async () => Buffer.from('<html>'.repeat(500)) } });
  assert.match(html.error, /не zip/);
});

test('устаревший архив с тем же deployId перекачивается один раз, когда хэш списка не совпал с файлом', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'packsync2-'));
  const fresh = zipBuf();
  const sha = b => createHash('sha1').update(b).digest('hex');
  let body = zipBuf(), zips = 0; // сначала на диск попадает «старый» архив
  const fetchImpl = async url => {
    if (new URL(url).host === 'api.hypixel.net') {
      const l = list('d1'); l.packs[0].versions.forEach(v => { v.hash = sha(fresh); }); return { ok: true, status: 200, json: async () => l };
    }
    zips++;
    return { ok: true, status: 200, arrayBuffer: async () => body };
  };
  await syncOfficialPack({ dir, fetchImpl, format: 97 });
  assert.equal(zips, 1);
  const n = zips;
  body = fresh;
  const b = await syncOfficialPack({ dir, fetchImpl, format: 97 }); // файл не совпал с хэшем — но «пробовали» уже этот хэш
  assert.equal(zips, n, 'тот же хэш повторно не качаем, если он уже пробовался');
  assert.equal(b.updated, false);
});

test('описания новых предметов (патч 0.28) переведены', () => {
  const ru = lore => translateLore(lore).lines.map(l => l.replace(/§./g, '')).join(' ');
  assert.match(ru(['§7A scale belonging to the §6Hub', '§6Guardian§7. It is used by the residents', '§7of the §bFishing Outpost §7to make', '§6Legendary Bait§7.']), /Чешуя Hub Guardian/);
  assert.match(ru(['§7Grants permanent §eHaste I§7.']), /Даёт постоянный Haste I/);
  assert.match(ru(['§7Grants +45♣ Pet Growth from Farming.']), /Pet Growth/);
  assert.doesNotMatch(ru(['§7Use at Kat to upgrade Griffin Pets from EPIC to LEGENDARY.']), /Use at Kat/);
});

test('скачанный официальный пак главнее одноимённого файла в packs/', async () => {
  const { loadPacks, packs } = await import('../src/packs.js');
  const { config } = await import('../src/config.js');
  const { autoPacksDir } = await import('../src/pack-sync.js');
  const mk = marker => { const z = new AdmZip(); z.addFile('pack.mcmeta', Buffer.from('{"pack":{}}')); z.addFile(`assets/hypixel_skyblock/items/${marker}.json`, Buffer.from('{}')); return z.toBuffer(); };
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'packsprio-'));
  const oldData = config.dataDir, oldPacks = config.packsDir;
  config.dataDir = path.join(base, 'data'); config.packsDir = path.join(base, 'packs');
  try {
    fs.mkdirSync(config.packsDir, { recursive: true }); fs.mkdirSync(autoPacksDir(), { recursive: true });
    fs.writeFileSync(path.join(config.packsDir, OFFICIAL_PACK_FILE), mk('old'));
    fs.writeFileSync(path.join(autoPacksDir(), OFFICIAL_PACK_FILE), mk('fresh'));
    loadPacks(config.packsDir);
    const p = packs.list.find(x => x.hasHypixel);
    assert.ok(p.list('assets/hypixel_skyblock/items/fresh.json').length === 1 && !p.list('assets/hypixel_skyblock/items/old.json').length);
    assert.equal(packs.list.filter(x => x.hasHypixel).length, 1);
  } finally { config.dataDir = oldData; config.packsDir = oldPacks; loadPacks(oldPacks); }
});
