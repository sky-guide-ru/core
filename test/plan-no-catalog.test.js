// Сервер только поднялся, справочник ещё не загружен: «Путь» и советы не падают, способов вещей просто нет.
// Отдельным файлом: справочник (setCatalog) здесь не подключается вообще.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advise } from '../src/analysis/roadmap.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { getCatalog } from '../src/plan/catalog-link.js';
import { branchView, planView } from '../src/plan/index.js';
import { sourcesFor } from '../src/catalog/modes.js';
import { CONTROL_PROFILES } from '../src/catalog/control-profiles.js';

const FOCUS = [null, 'combat', 'mining', 'farming', 'fishing', 'foraging', 'hunting', 'skills', 'accessories', 'collections', 'rift', 'other'];

test('без справочника «Путь» и советы открываются у всех контрольных профилей', () => {
  assert.equal(getCatalog(), null);
  for (const p of CONTROL_PROFILES) {
    const m = p.member();
    const ctx = () => makeCtx(m, null, null, { price: () => 1000, lots: () => 5 });
    assert.ok(Array.isArray(advise(m, null, null, []).roadmap), p.id);
    for (const focus of FOCUS) for (const style of ['auto', 'buy', 'farm']) {
      assert.ok(Array.isArray(planView(ctx(), { focus, style, legacy: [] }).now), `${p.id} ${focus} ${style}`);
    }
    for (const b of ['dungeons', 'slayers', 'mining', 'fishing', 'farming', 'foraging']) branchView(ctx(), b, { legacy: [] });
  }
});

test('без справочника способов вещи нет: пустой список, а не ошибка', () => {
  for (const mode of ['normal', 'ironman', 'island']) {
    const s = sourcesFor('ASPECT_OF_THE_END', null, mode);
    assert.deepEqual([s.sources, s.obtainable], [[], false], mode);
  }
});
