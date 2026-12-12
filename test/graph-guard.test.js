// Страж «один граф»: граф игры (узлы и рёбра) живёт только в справочнике src/catalog.
// Тест падает, если вне src/catalog появился JSON или модуль с узлами и рёбрами (nodes + edges, список {from, to, type}).
// Факты игры (рецепты, дроп, источники, требования, этапы) добавляй в catalog/data/*-facts.json и catalog/sources/, а не в plan/, guides/, advisor/, wiki/, market/.
// Старое место с графом не добавляй в исключения: вынеси в справочник. Исключения ниже — только уже существовавшие дубли.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const rel = f => path.relative(root, f).split(path.sep).join('/');

// Явный список исключений: путь → причина. Пусто = на main дублей графа нет.
// Пример записи: 'src/foo/graph.json': 'старый дубль, вынести в справочник (issue #…)'.
export const EXCEPTIONS = {};

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (p !== path.join(src, 'catalog') && e.name !== 'node_modules') walk(p, out); }
    else if (/\.(json|m?js)$/.test(e.name)) out.push(p);
  }
  return out;
}

const isEdge = x => x && typeof x === 'object' && !Array.isArray(x) && 'from' in x && 'to' in x && ('type' in x || 'kind' in x || 'requires' in x);

// Смотрит разобранный JSON: пара nodes+edges, список рёбер {from,to,type}, карта узлов с requires+opens.
export function graphShape(v, depth = 0) {
  if (!v || typeof v !== 'object' || depth > 4) return null;
  if (!Array.isArray(v)) {
    if ('nodes' in v && 'edges' in v) return 'поля nodes и edges';
    const vals = Object.values(v);
    if (vals.length >= 5 && vals.filter(x => x && typeof x === 'object' && Array.isArray(x.requires) && ('opens' in x || 'unlocks' in x || 'next' in x)).length >= 5) return 'узлы с requires и opens/unlocks/next';
    for (const x of vals) { const r = graphShape(x, depth + 1); if (r) return r; }
    return null;
  }
  if (v.length >= 3 && v.filter(isEdge).length >= 3) return 'список рёбер {from, to, type}';
  for (const x of v.slice(0, 50)) { const r = graphShape(x, depth + 1); if (r) return r; }
  return null;
}

// Модуль с литералами графа: и nodes, и edges объявлены как поля/переменные (чтение чужого cat.nodes не считается).
export function jsShape(text) {
  const decl = name => new RegExp(`(^|[\\s,{(])(const|let|var|export const)?\\s*${name}\\s*(:|=(?!=))`, 'm').test(text.replace(/\bcat(alog)?\??\.\s*\w+/g, ''));
  if (decl('nodes') && decl('edges') && /\b(from|to)\s*:/.test(text) && /\btype\s*:/.test(text)) return 'объявлены nodes и edges с рёбрами {from, to, type}';
  if (/\bexport\s+const\s+(EDGES|GRAPH|NODES)\b/.test(text)) return 'экспорт EDGES / GRAPH / NODES';
  return null;
}

test('граф игры только в src/catalog', () => {
  const bad = [];
  for (const f of walk(src)) {
    const r = rel(f);
    if (EXCEPTIONS[r]) continue;
    let why = null;
    if (f.endsWith('.json')) { try { why = graphShape(JSON.parse(fs.readFileSync(f, 'utf8'))); } catch { /* не JSON-данные */ } }
    else why = jsShape(fs.readFileSync(f, 'utf8'));
    if (why) bad.push(`${r}: ${why}`);
  }
  assert.deepEqual(bad, [], `Граф игры (узлы и рёбра) заводят только в справочнике src/catalog (docs/code-map.md §1). Нашлось вне него:\n${bad.join('\n')}\nДобавь данные в catalog/data/*-facts.json или catalog/sources/ и читай через справочник.`);
});

test('страж ловит дубль графа (самопроверка)', () => {
  assert.ok(graphShape({ nodes: [{ id: 'a' }], edges: [] }));
  assert.ok(graphShape([{ from: 'a', to: 'b', type: 'requires' }, { from: 'b', to: 'c', type: 'requires' }, { from: 'c', to: 'd', type: 'requires' }]));
  const m = Object.fromEntries([1, 2, 3, 4, 5].map(i => [`ms:${i}`, { requires: ['x'], opens: ['y'] }]));
  assert.ok(graphShape(m));
  assert.ok(jsShape("const nodes = {}; const edges = [{ from: 'a', to: 'b', type: 'requires' }];"));
  assert.equal(graphShape({ items: { a: { requires: ['x'] } } }), null);
});
