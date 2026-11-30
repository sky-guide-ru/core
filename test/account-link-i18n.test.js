import test from 'node:test';
import assert from 'node:assert/strict';
import { loadDict } from '../i18n/dict.js';
import { createTranslator } from '../i18n/runtime.js';
import { NEWS } from '../src/news/entries.js';

test('Discord linking refusal and its news are translated without falling back to Russian', () => {
  const translator = createTranslator(loadDict());
  const entry = NEWS.find(item => item.id === '2026-11-30-password-discord');
  assert.ok(entry);
  for (const text of [entry.title, ...entry.items,
    'Этот Discord подтверждён для другого ника.',
    'Для привязки и отвязки Discord нужен вход по паролю.',
    'Не удалось сохранить журнал безопасности. Изменения не применены.']) {
    const translated = translator.tr(text);
    assert.notEqual(translated, text);
    assert.doesNotMatch(translated, /[А-Яа-яЁё]/);
  }
});
