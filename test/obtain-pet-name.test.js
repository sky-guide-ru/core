// «Как получить» у питомцев: без шаблона «[Lvl {LVL}]» из NEU, у Kat — с редкостью питомца, которого надо отдать
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildObtainGuide } from '../src/analysis/obtain.js';

const items = new Map(Object.entries({
  'BEE;3': { id: 'BEE;3', name: '§5[Lvl {LVL}] Bee', recipes: [] },
  'BEE;4': { id: 'BEE;4', name: '§6[Lvl {LVL}] Bee', recipes: [
    { type: 'katgrade', output: 'BEE;4', input: 'BEE;3', coins: 3200000, time: 86400 },
  ] },
}));

test('Kat: «Нужен питомец Bee редкости Epic», без «[Lvl {LVL}]» в тексте и в карточке', () => {
  const buy = id => (id === 'BEE;3' ? { market: 'ah', price: 3.2e6 } : null);
  const g = buildObtainGuide('BEE;4', { items, constants: {}, buy });
  const kat = g.methods.find(m => m.kind === 'kat');
  assert.ok(kat);
  const step = kat.steps[0];
  assert.match(step.text, /^Нужен питомец Bee редкости Epic/);
  assert.equal(step.items[0].name, 'Bee');
  assert.doesNotMatch(JSON.stringify(g), /\{LVL\}/);
});
