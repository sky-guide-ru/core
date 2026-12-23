// Уровень-Endcap (Charm VI — Chain of the End Times) не собирается из двух книг на Anvil (вики Charm: книги до V)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookSources } from '../src/catalog/sources/neu.js';

const book = (id) => [id, { id, lore: ['Combinable in Anvil', '', 'x', 'Applied To: Fishing Rod'] }];
test('Anvil: Charm V из двух IV есть, Charm VI из двух V — нет', () => {
  const items = new Map([book('CHARM;4'), book('CHARM;5'), book('CHARM;6')]);
  const anvil = bookSources(items).filter(s => s.kind === 'anvil').map(s => s.output);
  assert.ok(anvil.includes('CHARM;5'));
  assert.ok(!anvil.includes('CHARM;6'));
});
