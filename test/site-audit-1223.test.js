// Баги, найденные обходом сайта 23.12.2026: каждый тест — то, что игрок видел неправильно
import test from 'node:test';
import assert from 'node:assert/strict';
import { hotfLevel } from '../src/parse/leveling.js';
import { FLOOR_CATA } from '../src/catalog/nodes/progress.js';
import { FLOOR_REQ, MASTER_REQ } from '../src/advisor/lib/rules/combat.js';
import { floorOpen, COMBAT_METHODS } from '../src/market/methods/combat.js';
import { setPieces, ownsItem, copiesOf } from '../src/advisor/lib/util.js';
import { parseUnlock } from '../src/collections/index.js';
import { COOKIE_BUFF } from '../src/catalog/buffs.js';
import { chanceRu } from '../src/catalog/obtain-index.js';
import { parseMember } from '../src/parse/profile.js';
import { fixRuns } from '../src/history.js';
import { islandList, islandPage, mobPage } from '../src/wiki/world.js';
import { placeName } from '../src/wiki/ways.js';
import { createTranslator } from '../i18n/runtime.js';
import { ru, messageOf } from '../i18n/msg.js';

test('HotF: таблица — опыт на каждый уровень, 547 000 — последний уровень', () => {
  const t = [0, 3000, 9000, 25000, 60000, 100000, 150000, 200000];
  assert.equal(hotfLevel(185660, t).level, 5); // план писал «7 → 8»
  assert.equal(hotfLevel(546999, t).level, 7);
  assert.equal(hotfLevel(547000, t).level, 8);
});

test('этажи Dungeons: «Заработок» и план берут уровень из справочника', () => {
  for (const [f, c] of Object.entries(FLOOR_CATA)) {
    if (f === 'F0') continue;
    assert.equal((f[0] === 'M' ? MASTER_REQ : FLOOR_REQ)[f.slice(1)], c, f);
  }
  const m = lvl => ({ dungeons: { catacombs: { level: lvl }, floors: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 } } });
  assert.equal(floorOpen(m(23), 'F7'), false);
  assert.equal(floorOpen(m(24), 'F7'), true);
  assert.equal(floorOpen(m(0), 'F1'), false);
  // карточка способа и расчёт этажей не спорят: F5 с Catacombs 14, но без F4 — не «можно начинать»
  const noF4 = { dungeons: { catacombs: { level: 14 }, floors: { 1: 1, 2: 1, 3: 1 } } };
  const req = id => COMBAT_METHODS.find(x => x.id === id).req;
  assert.equal(req('dungeon-f5-f6')(noF4).every(r => r.ok), false);
  assert.equal(req('dungeon-f1-f4')(m(0)).every(r => r.ok), false);
});

test('вещь за звёзды (STARRED_) считается той же вещью и не удваивается', () => {
  const S = 'SHADOW_ASSASSIN', it = id => [{ id }];
  const owned = new Map([[`STARRED_${S}_HELMET`, it('a')], [`STARRED_${S}_CHESTPLATE`, it('b')], [`${S}_LEGGINGS`, it('c')], [`STARRED_${S}_LEGGINGS`, it('d')]]);
  assert.equal(setPieces({ owned }, S), 3);
  assert.equal(ownsItem(owned, `${S}_HELMET`), true);
  assert.equal(ownsItem(owned, `${S}_BOOTS`), false);
  assert.equal(copiesOf(owned, `${S}_LEGGINGS`).length, 2);
});

test('награда коллекции — имя питомца без «[Lvl 1]»', () => {
  assert.equal(parseUnlock('[Lvl 1] Bat Recipe').name, 'Bat');
});

test('Booster Cookie: Magic Find из справочника (+10 после 0.27.3)', () => {
  assert.equal(COOKIE_BUFF.magicFind, 10);
});

// ---- обход 24.12 ----
test('забеги Dungeons: сумма `total` рядом с этажами не прибавляется к ним ещё раз', async () => {
  const member = { dungeons: { dungeon_types: { catacombs: { tier_completions: { 0: 2, 1: 10, 7: 5, total: 17 } }, master_catacombs: { tier_completions: { 1: 3, total: 3 } } } } };
  const m = await parseMember({ profile_id: 'p', members: { u: member } }, 'u', {});
  assert.deepEqual(m.dungeons.floors, { 0: 2, 1: 10, 7: 5 });
  assert.deepEqual(m.dungeons.masterFloors, { 1: 3 });
});

test('график «Пройдено этажей»: старые удвоенные точки делятся пополам, один раз', () => {
  const pts = [{ t: 1, floors: 15 }, { t: 2, floors: 34 }, { t: 3, floors: 40 }, { t: 4, sb: 1 }, { t: 5, floors: 21, fv: 2 }];
  const out = fixRuns(pts);
  assert.deepEqual(out.map(p => p.floors), [15, 17, 20, undefined, 21]);
  assert.deepEqual(fixRuns(out).map(p => p.floors), [15, 17, 20, undefined, 21]);
  // нечётную точку убрало прореживание — оставшиеся старые второй раз не делятся
  assert.deepEqual(fixRuns(fixRuns([{ t: 0, floors: 14 }, ...pts]).filter(p => p.t !== 1)).map(p => p.floors), [14, 17, 20, undefined, 21]);
  assert.equal(pts[1].floors, 34, 'исходный массив не меняется');
});

test('остров в вики называется как в игре, а не целью плана', () => {
  const cat = { nodes: { 'island:combat_3': { id: 'island:combat_3', kind: 'island', island: 'combat_3', title: 'Первый Ender Dragon' }, 'island:dynamic': { id: 'island:dynamic', kind: 'island', title: 'Private Island' }, 'mob:X': { id: 'mob:X', kind: 'mob', name: 'X', panorama: 'combat_3' } }, items: {}, sources: {}, edges: [] };
  assert.deepEqual(islandList(cat).map(i => i.name), ['The End'], 'Private Island в списке не показываем: карточка вела в никуда');
  assert.equal(islandPage('combat_3', cat).name, 'The End');
  assert.equal(mobPage('X', cat).island.name, 'The End');
  assert.equal(placeName(cat, 'island:combat_3'), 'The End');
  assert.equal(placeName(cat, 'combat_3'), 'The End');
});

test('точка после «тыс.» не удваивается, числа без русских слов переводятся', () => {
  assert.equal(ru`весь запас ${'70 тыс.'}.`, 'весь запас 70 тыс.');
  assert.equal(ru`ждём ${'конец...'}.`, 'ждём конец....');
  const t = createTranslator({ 'весь запас {0}.': 'the whole stock is {0}.' }, { messageOf });
  assert.equal(t.tr('весь запас 70 тыс.'), 'the whole stock is 70k.');
  assert.equal(t.tr('0,32% (+60 Magic Find)'), '0.32% (+60 Magic Find)');
  assert.equal(t.tr('2,5×'), '2.5×');
  assert.equal(t.tr('0,025%'), '0.025%');
  assert.equal(t.tr('Grumblefoot, 11\u00a0111 coins'), 'Grumblefoot, 11,111 coins');
  assert.equal(t.tr('1,250 coins'), '1,250 coins');
});

test('шанс дропа из NEU — с запятой', () => {
  assert.equal(chanceRu('.01% per Summoning Eye'), '0,01% за каждый Summoning Eye');
  assert.equal(chanceRu('1.205%'), '1,21%');
  assert.equal(chanceRu('100%'), '100%');
});
