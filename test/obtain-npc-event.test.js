// «Как получить»: NPC, которые стоят не всегда (Lukas the Aquarist — только в Year of the Seal),
// и NPC, которых перенесли при перестройке Hub, а в NEU они ещё на старом месте
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildObtainGuide, npcWhen } from '../src/analysis/obtain.js';
import { npcEvent, yearlyStatus, NPC_COORDS, fixNpcCoords } from '../src/lib/npc-fixes.js';
import { sbStart } from '../src/calendar/time.js';

const items = new Map(Object.entries({
  SEAL_RING: { id: 'SEAL_RING', name: 'Seal Ring', recipes: [] },
  SEAL_TALISMAN: { id: 'SEAL_TALISMAN', name: 'Seal Talisman', recipes: [] },
  FISHY_TREAT: { id: 'FISHY_TREAT', name: 'Fishy Treat', recipes: [] },
  LUKAS_THE_AQUARIST_NPC: {
    id: 'LUKAS_THE_AQUARIST_NPC', name: 'Lukas the Aquarist (NPC)', island: 'hub', x: 16, y: 71, z: -9,
    lore: ['§7Only appears during §bYear of the Seal §7event.'],
    recipes: [{ type: 'npc_shop', cost: ['SEAL_TALISMAN:1', 'FISHY_TREAT:256'], result: 'SEAL_RING:1' }],
  },
}));
const constants = { islands: { island_warps: [
  { warp: 'museum', mode: 'hub', x: 29, z: 1 }, { warp: 'carnival', mode: 'hub', x: 18, z: -8 },
] } };
const prices = { SEAL_RING: 10.5e6, SEAL_TALISMAN: 1e6, FISHY_TREAT: 1000 };
const buy = id => prices[id] ? { price: prices[id], market: 'ah' } : null;

// 29.11.2026 — 528-й год SkyBlock, Year of the Seal будет в 534-м
const NOW = Date.UTC(2026, 10, 29, 7);
const SEAL_YEAR = sbStart(534, 0, 1) + 3600e3;

test('Lukas the Aquarist: предупреждение первым шагом, в заголовке — когда бывает', () => {
  const g = buildObtainGuide('SEAL_RING', { items, constants, buy, now: NOW });
  const npc = g.methods.find(m => m.kind === 'npc');
  assert.equal(npc.title, 'Купить у NPC Lukas the Aquarist (только в Year of the Seal)');
  assert.equal(npc.steps[0].warn, true);
  assert.match(npc.steps[0].text, /только в Year of the Seal/);
  assert.match(npc.steps[0].text, /ближайший начнётся примерно через \d+ дн\./);
  // координаты — с вики: Village, 16.5 71 -8.5; ближайший варп — museum, а не /warp carnival
  assert.match(npc.steps.find(s => /Найди NPC/.test(s.text)).text, /X 16, Y 71, Z -9/);
  assert.equal(npc.place.warp.warp, 'museum');
});

test('Lukas вне Year of the Seal не «выгоднее всего», в свой год — снова в расчёте', () => {
  const off = buildObtainGuide('SEAL_RING', { items, constants, buy, now: NOW });
  assert.equal(off.cheapest.kind, 'market');
  const on = buildObtainGuide('SEAL_RING', { items, constants, buy, now: SEAL_YEAR });
  assert.equal(on.cheapest.kind, 'npc');
  assert.match(on.methods.find(m => m.kind === 'npc').steps[0].text, /Сейчас Year of the Seal идёт/);
});

test('yearlyStatus: цикл 12 лет SkyBlock', () => {
  const st = yearlyStatus('seal', NOW);
  assert.equal(st.active, false);
  assert.equal(st.startsAt, sbStart(534, 0, 1));
  assert.equal(yearlyStatus('seal', SEAL_YEAR).active, true);
  assert.equal(yearlyStatus('seal', sbStart(546, 5, 3)).active, true);
});

test('npcEvent: обычный NPC — null, новый ивентовый без таблицы — текст из игры', () => {
  assert.equal(npcEvent('BAKER_NPC', ['§7Sells bread']), null);
  assert.match(npcEvent('NEW_NPC', ['§7Only appears during §aSome Event§7.']).text, /Only appears during Some Event/);
});

test('NPC, перенесённые при перестройке Hub, берут место с вики', () => {
  assert.deepEqual(fixNpcCoords({ id: 'LUDLETH_NPC', x: 14, y: 76, z: -212 }), { id: 'LUDLETH_NPC', x: 81, y: 59, z: -113 });
  assert.deepEqual(fixNpcCoords({ id: 'KAT_NPC', x: 10, y: 72, z: -54 }), { id: 'KAT_NPC', x: 10, y: 72, z: -54 });
  for (const c of Object.values(NPC_COORDS)) assert.ok(c.length === 3 && c.every(Number.isInteger));
});

test('Vargul и Tyashoi Alchemist: когда торгуют — по справочнику (npc-facts), а не «в октябре» из описания NEU', () => {
  // в NEU: «Only appears during The Great Spook in October.», а в 2026 Great Spook шёл с 14 октября по 2 ноября (вики Great_Spook)
  const lore = ['§7Only appears during The Great Spook', '§7in October.'];
  const its = new Map(['VARGUL_NPC', 'TYASHOI_ALCHEMIST_NPC'].map(id => [id, { id, name: `${id} (NPC)`, lore, recipes: [] }]));
  for (const npc of its.keys()) {
    const w = npcWhen(npc, { items: its, now: NOW });
    assert.equal(w.text, 'Продаёт не всегда: только в Great Spook (раз в год около Хэллоуина, две–три недели).', npc);
    assert.equal(w.short, 'только в Great Spook', npc);
    // Great Spook в календаре сайта нет: «сейчас продаёт» и «через N дн.» не обещаем
    assert.equal(w.active, undefined, npc);
  }
});
