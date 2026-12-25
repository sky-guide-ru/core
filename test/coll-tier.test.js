// Коллекция в коопе: тир общий, а свой вклад может быть нулём. Счётчик «0 из 100» рядом с открытым тиром — ошибка.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collTier, analyzeCollections, collectionsResource } from '../src/collections/index.js';
import { checkCrafttext } from '../src/market/requirements.js';
import { buildObtainGuide } from '../src/analysis/obtain.js';
import { slotsView } from '../src/accessories/mechanics.js';
import { collectionRules } from '../src/advisor/lib/rules/economy.js';
import { earlyCollectionsView } from '../src/guides/mining-view.js';
import { itemAccess } from '../src/calc/item-access.js';
import { stateOf } from '../src/plan/index.js';
import { messageOf } from '../i18n/msg.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const EMERALD = [50, 100, 250, 1000, 2500, 5000, 10000, 25000, 50000];
const collections = new Map([['emerald', { id: 'EMERALD', tiers: EMERALD }]]);
const items = new Map([
  ['EMERALD', { id: 'EMERALD', name: 'Emerald', nameEn: 'Emerald', lore: [] }],
  ['EMERALD_RING', { id: 'EMERALD_RING', name: 'Emerald Ring', nameEn: 'Emerald Ring', lore: [], crafttext: 'Requires: Emerald II', recipe: { inputs: { EMERALD: 8 }, count: 1 } }],
]);
const structuredReq = m => itemAccess({ id: 'ARMOR_OF_YOG_BOOTS' }, m).requirements.find(r => r.key === 'collection:HARD_STONE').ok;
const haveOf = member => buildObtainGuide('EMERALD_RING', { items, constants: {}, buy: () => null, collections, member }).methods.find(m => m.kind === 'craft').req;

test('collTier: тир из открытых тиров, количество общее с коопом, невидимое число помечено', () => {
  assert.equal(collTier({}, 'EMERALD'), null);
  assert.deepEqual(collTier({ collections: { COAL: 5 }, unlockedCollTiers: ['EMERALD_2', 'EMERALD_9'] }, 'EMERALD'), { tier: 9, amount: 0, seen: false });
  assert.deepEqual(collTier({ collections: { EMERALD: 10 }, coop: { collections: { EMERALD: 60000 } } }, 'EMERALD'), { tier: 9, amount: 60000, seen: true });
  assert.deepEqual(collTier({ collections: { EMERALD: 60 }, unlockedCollTiers: ['EMERALD_1'] }, 'EMERALD'), { tier: 1, amount: 60, seen: true });
});

test('«Как получить»: открытый тир без счётчика, закрытый — со счётчиком', () => {
  const open = haveOf({ collections: { COAL: 5 }, unlockedCollTiers: ['EMERALD_9'] });
  assert.equal(open.ok, true);
  assert.equal(open.have, 'у тебя: Emerald IX');
  assert.equal(haveOf({ collections: { EMERALD: 60 }, unlockedCollTiers: ['EMERALD_1'] }).have, 'у тебя: Emerald I (60 из 100 шт.)');
  assert.equal(haveOf({ collections: { EMERALD: 7 }, unlockedCollTiers: [] }).have, 'у тебя: Emerald (7 из 100 шт.)');
  // тир I открыт, но собирал вышедший из коопа: число не показываем
  assert.equal(haveOf({ collections: { COAL: 5 }, unlockedCollTiers: ['EMERALD_1'] }).have, 'у тебя: Emerald I');
  // в коопе считается общее количество
  const coop = haveOf({ collections: { EMERALD: 0 }, unlockedCollTiers: [], coop: { collections: { EMERALD: 80 } } });
  assert.equal(coop.have, 'у тебя: Emerald I (80 из 100 шт.)');
  assert.equal(haveOf({ collections: {}, unlockedCollTiers: [] }).have ?? null, null);
});

test('Требование коллекции сходится с показанным тиром', () => {
  assert.equal(checkCrafttext('Requires: Emerald IX', { collections: { EMERALD: 1 }, coop: { collections: { EMERALD: 60000 } } }, collections).ok, true);
  assert.equal(checkCrafttext('Requires: Emerald II', { collections: { EMERALD: 60 }, unlockedCollTiers: ['EMERALD_1'] }, collections).ok, false);
});

test('«Коллекции», слоты сумки и план: открытый тир не превращается в «0»', () => {
  const m = { collections: { COAL: 5 }, unlockedCollTiers: ['REDSTONE_9', 'EMERALD_5'] };
  const a = analyzeCollections(m);
  assert.equal(a.entries.find(e => e.id === 'EMERALD').seen, false);
  assert.equal(a.entries.find(e => e.id === 'COAL').seen, true);
  const red = slotsView({ m, analysis: { acc: { count: 1 } } }).items.find(x => x.key === 'redstone');
  assert.equal(red.state, 'done');
  const out = [];
  collectionRules({ m, opts: { collectionTiers: { EMERALD, COAL: [50, 100] } }, price: () => 0, name: id => id }, x => out.push(x));
  assert.equal(out[0].how.length, 1);
  assert.match(String(messageOf?.(out[0].how[0])?.text || out[0].how[0]), /COAL/);
});

test('план: коллекция собрана — цель пройдена, даже если пороги тиров странице плана не передали', () => {
  // Ender Pearl VIII — 25 000, Sand I — 50, Red Sand I (SAND:1, в целях SAND-1) — 50: пороги — ресурс Hypixel
  const at = (collections, id, opts) => { const s = stateOf({ m: { collections, unlockedCollTiers: [] }, opts }, id); return [s.done, s.have, s.need]; };
  assert.deepEqual(at({ ENDER_PEARL: 26000 }, 'collection:ENDER_PEARL:8'), [true, 26000, 25000]);
  assert.deepEqual(at({ ENDER_PEARL: 16000 }, 'collection:ENDER_PEARL:8'), [false, 16000, 25000]);
  assert.deepEqual(at({ COAL: 5 }, 'collection:ENDER_PEARL:8'), [false, 0, 25000], 'коллекции видны, а Ender Pearl не собирал');
  assert.deepEqual(at({}, 'collection:ENDER_PEARL:8'), [false, null, 25000], 'API коллекций закрыт — «не знаем»');
  assert.equal(at({ 'SAND:1': 60 }, 'collection:SAND-1:1')[0], true);
  assert.deepEqual(at({ EMERALD: 60 }, 'collection:EMERALD:2', { collectionTiers: { EMERALD } }), [false, 60, 100], 'пороги вызывающего — главнее');
});

test('API коллекций закрыт: «не знаем», а не 0', () => {
  const off = { collections: {}, unlockedCollTiers: [] };
  assert.equal(checkCrafttext('Requires: Emerald II', off, collections).ok, null);
  // карта из NEU без порогов
  assert.equal(checkCrafttext('Requires: Emerald II', { collections: { EMERALD: 99999 } }, new Map([['emerald', { id: 'EMERALD', tiers: [] }]])).ok, null);
  assert.equal(slotsView({ m: off, analysis: {} }).items.find(x => x.key === 'redstone').chip, undefined);
  const out = [];
  collectionRules({ m: off, opts: { collectionTiers: { EMERALD } }, price: () => 0, name: id => id }, x => out.push(x));
  assert.equal(out.length, 0);
  assert.equal(structuredReq(off), null);
  assert.equal(structuredReq({ collections: {}, unlockedCollTiers: ['HARD_STONE_9'] }), true);
});

test('Гайд Mining: ранние коллекции считают сбор коопа', () => {
  const v = earlyCollectionsView(collectionsResource(), { collections: { COAL: 1 }, unlockedCollTiers: [], coop: { collections: { EMERALD: 60000 } } }, false);
  assert.equal(String(v.items.find(x => x.key === 'EMERALD').chip.text), 'тир 9 из 9');
});

test('Special Zealot и Zealot не переводятся', () => {
  const bad = [];
  const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(js|json)$/.test(f.name) && /зилот/i.test(fs.readFileSync(p, 'utf8'))) bad.push(path.relative(root, p)); } };
  walk(path.join(root, 'src')); walk(path.join(root, 'i18n'));
  assert.deepEqual(bad, []);
});
