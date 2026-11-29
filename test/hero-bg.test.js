import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from '../src/config.js';
import { getHeroBg, setHeroBg, customError, HERO_PRESETS, DEFAULT_PRESET, MAX_CUSTOM, _resetHeroBg } from '../src/hero/bg.js';

config.dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-herobg-'));
_resetHeroBg();
const U = '0123456789abcdef0123456789abcdef';
const IMG = 'data:image/webp;base64,UklGRiIAAABXRUJQ';

test('по умолчанию — ночной остров, своей картинки нет', () => {
  assert.deepEqual(getHeroBg(U), { preset: DEFAULT_PRESET, custom: null });
  assert.ok(HERO_PRESETS.some(p => p.id === DEFAULT_PRESET));
});

test('фон с сайта виден всем, своя картинка — только самому игроку', () => {
  setHeroBg(U, { preset: 'crimson' });
  setHeroBg(U, { custom: IMG });
  assert.deepEqual(getHeroBg(U), { preset: 'crimson', custom: null });
  assert.deepEqual(getHeroBg(U, { self: true }), { preset: 'crimson', custom: IMG });
  // uuid с дефисами — тот же игрок
  assert.equal(getHeroBg('01234567-89ab-cdef-0123-456789abcdef').preset, 'crimson');
});

test('убрать свою картинку: снова виден фон с сайта; запись сохраняется в файл', () => {
  setHeroBg(U, { custom: null });
  assert.equal(getHeroBg(U, { self: true }).custom, null);
  _resetHeroBg();
  assert.equal(getHeroBg(U).preset, 'crimson');
});

test('неверные данные отклоняются', () => {
  assert.throws(() => setHeroBg(U, { preset: 'nope' }), /Такого фона нет/);
  assert.throws(() => setHeroBg('bad', { preset: 'day' }), /Нет игрока/);
  assert.throws(() => setHeroBg(U, { custom: 'javascript:alert(1)' }), /картинка/i);
  assert.match(customError('data:image/svg+xml;base64,AAAA'), /WebP/);
  assert.match(customError('data:image/jpeg;base64,' + 'A'.repeat(MAX_CUSTOM)), /большая/);
});
