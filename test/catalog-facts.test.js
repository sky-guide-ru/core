// Правки фактов справочника владельцем: слой поверх рёбер, проверка, применение без пересборки
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateFacts, applyFacts, patchEdges, edgeKey, edgeFingerprint } from '../src/catalog/facts.js';

const cat = () => ({
  items: { SWORD: {}, GEM: {} },
  nodes: { 'skill:combat:10': {}, 'skill:combat:15': {}, 'floor:F1': {} },
  edges: [
    { from: 'skill:combat:15', to: 'item:SWORD', type: 'requires', src: 'вики', checked: '2026-12-01' },
    { from: 'floor:F1', to: 'item:GEM', type: 'loot', via: 'dungeon_chest:GEM', chance: 0.1 },
  ],
});
const meta = { by: 'владелец', at: '2026-12-12T10:00:00Z', why: 'на вики Combat 10', src: 'вики, Sword', checked: '2026-12-12' };
const K = 'skill:combat:15>item:SWORD>requires';

test('edit меняет поля ребра, src и дату берёт из правки, исходный справочник не меняется', () => {
  const c = cat();
  const r = applyFacts(c, [{ op: 'edit', kind: 'facts', key: K, value: { note: 'нужно 10' }, ...meta }]);
  const e = r.edges.find(x => edgeKey(x) === K);
  assert.equal(e.note, 'нужно 10'); assert.equal(e.src, 'вики, Sword'); assert.equal(e.checked, '2026-12-12'); assert.equal(e.edited.by, 'владелец');
  assert.equal(c.edges[0].note, undefined);
  assert.deepEqual(r.facts.applied, [K]);
});

test('disable убирает ребро, add добавляет новое (Combat 10 вместо 15)', () => {
  const ops = [
    { op: 'disable', kind: 'facts', key: K, ...meta },
    { op: 'add', kind: 'facts', key: 'skill:combat:10>item:SWORD>requires', value: { from: 'skill:combat:10', to: 'item:SWORD', type: 'requires' }, ...meta },
  ];
  assert.deepEqual(validateFacts(ops, cat()).errors, []);
  const r = applyFacts(cat(), ops);
  assert.ok(!r.edges.some(e => edgeKey(e) === K));
  assert.ok(r.edges.some(e => e.from === 'skill:combat:10' && e.to === 'item:SWORD'));
});

test('ребро с via различается по ключу; правка уже исчезнувшего ребра — «осиротела», а не ошибка сборки', () => {
  assert.equal(edgeKey(cat().edges[1]), 'floor:F1>item:GEM>loot>dungeon_chest:GEM');
  const r = patchEdges(cat().edges, [{ op: 'disable', kind: 'facts', key: 'a>b>requires', ...meta }, { op: 'edit', kind: 'facts', key: 'a>b>requires', value: { note: 'x' }, ...meta }]);
  assert.equal(r.orphaned.length, 2); assert.equal(r.applied.length, 0); assert.equal(r.edges.length, 2);
});

test('без причины, источника, даты, с чужим видом и без узла правка не принимается', () => {
  const bad = (o, re) => assert.match(validateFacts([{ op: 'edit', kind: 'facts', key: K, value: { note: 'x' }, ...meta, ...o }], cat()).errors.join(), re);
  bad({ why: '' }, /why|неверно/); bad({ src: '' }, /источник/); bad({ checked: '12.12' }, /дата/); bad({ kind: 'opens' }, /вид/);
  bad({ value: { to: 'item:GEM' } }, /менять нельзя/);
  const e = validateFacts([{ op: 'add', kind: 'facts', key: 'skill:x:1>item:SWORD>requires', value: { from: 'skill:x:1', to: 'item:SWORD', type: 'requires' }, ...meta }], cat()).errors.join();
  assert.match(e, /нет в справочнике/);
});

test('цикл в требованиях ловится до сохранения', () => {
  const ops = [{ op: 'add', kind: 'facts', key: 'item:SWORD>skill:combat:15>requires', value: { from: 'item:SWORD', to: 'skill:combat:15', type: 'requires' }, ...meta }];
  assert.match(validateFacts(ops, cat()).errors.join(), /цикл/);
});

test('повторное применение к справочнику, уже собранному с этим слоем, не даёт «осиротевших»', () => {
  const ops = [{ op: 'disable', kind: 'facts', key: K, ...meta }, { op: 'add', kind: 'facts', key: 'skill:combat:10>item:SWORD>requires', value: { from: 'skill:combat:10', to: 'item:SWORD', type: 'requires' }, ...meta }];
  const once = applyFacts(cat(), ops);
  const twice = applyFacts(once, ops);
  assert.deepEqual(twice.facts.orphaned, []);
  assert.equal(twice.edges.length, once.edges.length);
});

test('рёбра с одним ключом (без via) не склеиваются при правке соседнего ребра', () => {
  const c = cat(); c.edges.push({ from: 'skill:combat:10', to: 'item:SWORD', type: 'requires', any: true }, { from: 'skill:combat:10', to: 'item:SWORD', type: 'requires', hard: true });
  const r = applyFacts(c, [{ op: 'disable', kind: 'facts', key: K, ...meta }]);
  assert.equal(r.edges.length, c.edges.length - 1);
});

test('правка несуществующего ребра отклоняется, а уже применённая к собранному справочнику — нет', () => {
  const op = { op: 'disable', kind: 'facts', key: 'a>b>requires', ...meta };
  assert.match(validateFacts([op], cat()).errors.join(), /нет в справочнике/);
  const ok = { op: 'disable', kind: 'facts', key: K, ...meta };
  assert.deepEqual(validateFacts([ok], applyFacts(cat(), [ok])).errors, []);
});

// ── Пересборка справочника и изменение факта источником ───────────────────────────────────────────────

test('правка переживает пересборку: слой применяется к свежесобранным рёбрам, а не к старой копии', () => {
  const op = { op: 'edit', kind: 'facts', key: K, value: { note: 'нужно 10' }, ...meta };
  const first = applyFacts(cat(), [op]);
  assert.equal(first.edges.find(x => edgeKey(x) === K).note, 'нужно 10');
  const rebuilt = applyFacts(cat(), [op]); // «пересборка»: чистые рёбра из источников + тот же слой
  assert.equal(rebuilt.edges.find(x => edgeKey(x) === K).note, 'нужно 10');
  assert.equal(rebuilt.facts.orphaned.length, 0);
});

test('источник изменил правленое ребро: правка владельца остаётся и помечается в drifted', () => {
  const was = edgeFingerprint(cat().edges[0]);
  const op = { op: 'edit', kind: 'facts', key: K, value: { note: 'нужно 10' }, was, ...meta };
  const c = cat();
  assert.equal(applyFacts(c, [op]).facts.drifted.length, 0); // источник не менялся
  c.edges[0] = { ...c.edges[0], note: 'нужно 20', hard: true }; // Hypixel/NEU поправили то же ребро
  const r = applyFacts(c, [op]);
  assert.equal(r.edges.find(x => edgeKey(x) === K).note, 'нужно 10', 'ручная правка не затирается');
  assert.equal(r.facts.drifted.length, 1);
  assert.equal(r.facts.drifted[0].key, K);
});

test('источник убрал правленое ребро: правка осиротела, в drifted не попадает; disable с was ведёт себя так же', () => {
  const c = cat();
  const op = { op: 'disable', kind: 'facts', key: K, was: edgeFingerprint(c.edges[0]), ...meta };
  c.edges.splice(0, 1);
  const r = applyFacts(c, [op]);
  assert.equal(r.facts.orphaned.length, 1);
  assert.equal(r.facts.drifted.length, 0);
});

test('справочник, уже собранный со слоем, не даёт ложного drifted (ребро с пометкой edited пропускается)', () => {
  const op = { op: 'edit', kind: 'facts', key: K, value: { note: 'нужно 10' }, was: edgeFingerprint(cat().edges[0]), ...meta };
  const once = applyFacts(cat(), [op]);
  const twice = applyFacts(once, [op]);
  assert.equal(twice.facts.drifted.length, 0);
  assert.equal(twice.facts.orphaned.length, 0);
});

test('add с нестроковыми from/to отклоняется ошибкой, а не исключением', () => {
  const r = validateFacts([{ op: 'add', kind: 'facts', key: '1>2>requires', value: { from: 1, to: 2, type: 'requires' }, ...meta }], cat());
  assert.ok(r.errors.length);
});
