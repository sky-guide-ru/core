// «Что затронуто» постом Hypixel (src/hypixel-news/touched.js): вещи и узлы справочника в тексте, новые имена, гайды.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { touchedBy, nameIndex } from '../src/hypixel-news/index.js';

const cat = {
  items: { POCKET_LIGHTNING_ROD: { name: 'Pocket Lightning Rod' }, IRON_INGOT: { name: 'Iron Ingot' }, LANTERN: { name: 'Lantern' }, COPPER_X: { name: 'COPPER_GOLEM' } },
  nodes: { 'island:golemforge': { title: 'Golemforge' }, 'poi:golemforge_gate': { title: 'Golemforge Gate' }, 'skill:mining': { title: 'Mining' } },
};
const guides = [{ id: 'mining', title: 'Mining' }, { id: 'fishing', title: 'Fishing' }];

test('находит вещи и узлы с заглавной, без общих слов и заглушек', () => {
  const post = { srcTitle: 'Mining Remastered', text: '* Added Golemheart Lantern to the Golemforge\n* Pocket Lightning Rods now cost 2 Iron Ingot\n* lantern and experience changes\n* Mining is better' };
  const t = touchedBy(post, cat, { guides });
  assert.deepEqual(t.have.map(x => x.id).sort(), ['IRON_INGOT', 'POCKET_LIGHTNING_ROD', 'island:golemforge']);
  assert.deepEqual(t.missing, ['Golemheart Lantern']);
  assert.deepEqual(t.guides, [{ href: 'guides/mining', title: 'Mining' }]);
});

test('словарь имён пропускает точки на карте, заглушки и общие слова', () => {
  const idx = nameIndex(cat);
  assert.ok(idx.has('golemforge'));
  assert.ok(!idx.has('golemforge gate'));
  assert.ok(!idx.has('lantern'));
  assert.ok(!idx.has('copper_golem') && !idx.has('copper golem'));
});

test('пустой пост и пустой справочник не падают', () => {
  assert.deepEqual(touchedBy({}, {}), { have: [], missing: [], guides: [] });
});
