// Слежение справочника (src/catalog/watch.js): правки из Hypixel входят сразу, остальные ждут проверки.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { watchDiff, holdUnreviewed, changeId } from '../src/catalog/index.js';

const prev = { items: { A: { name: 'A', rarity: 'RARE', stats: { S: 1 }, from: { rarity: 'hypixel', stats: 'neu' } }, B: { name: 'B', setBonus: 'x', from: { setBonus: 'neu' } } } };
const next = () => ({ items: {
  A: { name: 'A', rarity: 'EPIC', stats: { S: 2 }, from: { rarity: 'hypixel', stats: 'neu' } },
  B: { name: 'B', setBonus: 'y', from: { setBonus: 'neu' } },
  C: { name: 'C', rarity: 'COMMON', from: { rarity: 'hypixel' } },
} });

test('разносит правки по источнику', () => {
  const d = watchDiff(prev, next());
  assert.deepEqual(d.hypixel.map(c => `${c.id}.${c.field}`), ['A.rarity']);
  assert.deepEqual(d.other.map(c => `${c.id}.${c.field}:${c.from}`), ['A.stats:neu', 'B.setBonus:neu']);
  assert.equal(watchDiff(null, next()).other.length, 0);
});

test('непроверенная и отклонённая правка держится на прошлом значении, принятая входит', () => {
  const cat = next();
  const d = watchDiff(prev, cat);
  const keyB = changeId('B', 'setBonus', 'y');
  const out = holdUnreviewed(cat, prev, d.other, { [keyB]: 'accepted', [changeId('A', 'stats', { S: 2 })]: 'rejected' });
  assert.deepEqual(cat.items.A.stats, { S: 1 });
  assert.equal(cat.items.A.rarity, 'EPIC');
  assert.equal(cat.items.B.setBonus, 'y');
  assert.deepEqual(out.map(c => c.status), ['rejected', 'accepted']);
});

test('новое значение — новая проверка', () => {
  assert.notEqual(changeId('A', 'stats', { S: 2 }), changeId('A', 'stats', { S: 3 }));
});
