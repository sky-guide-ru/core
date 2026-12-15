// Одна таблица боссов Slayer на весь код (catalog/bosses.js) и этажи данжа из справочника (BOSS_FLOOR)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SLAYER_BOSS_BY_KEY, SLAYER_KEY_BY_BOSS, SLAYER_GUIDE_BY_KEY } from '../src/catalog/bosses.js';
import { BOSS_FLOOR } from '../src/catalog/sources/neu.js';
import { mobContext } from '../src/analysis/obtain.js';

test('таблица боссов Slayer: прямая и обратная совпадают, гайды по ключу', () => {
  assert.equal(Object.keys(SLAYER_BOSS_BY_KEY).length, 6);
  for (const [key, boss] of Object.entries(SLAYER_BOSS_BY_KEY)) { assert.equal(SLAYER_KEY_BY_BOSS[boss], key); assert.equal(SLAYER_GUIDE_BY_KEY[key], `slayer-${key}`); }
});

test('«Как получить» берёт боссов из справочника: этаж данжа и тир слеера', () => {
  assert.match(mobContext('LIVID_BOSS', 'Livid').how, new RegExp(`F${BOSS_FLOOR.LIVID_BOSS}`));
  const sl = mobContext('REVENANT_HORROR_4_BOSS', 'Revenant Horror');
  assert.equal(sl.guide, SLAYER_GUIDE_BY_KEY.zombie);
});
