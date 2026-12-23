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
