// Правки фактов справочника владельцем: слой поверх рёбер графа игры (requires, unlocks, drops…).
// Факт игры живёт только в справочнике, поэтому правка применяется к рёбрам справочника и видна везде: вики, гайды, «Что делать»,
// редактор нод. Слой лежит у api (data/facts-overlay.json) и переживает пересборку: buildCatalog({ facts }) применяет его при сборке,
// applyFacts(catalog, ops) — сразу после сохранения, без новой сборки (ярлыки этапа и ветки пересчитает ночная сборка).
//
// Запись: { op: 'add'|'edit'|'disable', kind: 'facts', key, value?, by, at, why, src, checked }
//   key — `from>to>type` (если у ребра есть via — `from>to>type>via`);
//   add — value { from, to, type, ...поля ребра }; edit — value с изменяемыми полями (from/to/type/via менять нельзя); disable — без value.
//   why — что неверно (до 300 знаков), src — откуда факт (вики, рецепт, до 200), checked — дата сверки ГГГГ-ММ-ДД. Без них правка не принимается.

export const edgeKey = e => `${e.from}>${e.to}>${e.type}${e.via ? '>' + e.via : ''}`;
const FIXED = new Set(['from', 'to', 'type', 'via']);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Проверка слоя без справочника (структура) и, если он передан, ссылок на узлы и рёбра. → { errors: string[] } */
export function validateFacts(ops, catalog = null) {
  const errors = [];
  if (!Array.isArray(ops)) return { errors: ['Слой фактов должен быть списком'] };
  const seen = new Set();
  const edges = catalog ? new Map(catalog.edges.map(e => [edgeKey(e), e])) : null;
  const already = new Set(catalog?.facts?.applied); // справочник мог быть собран уже с этой правкой
  const known = id => !!catalog.nodes?.[id] || (id.startsWith('item:') && !!catalog.items?.[id.slice(5)]);
  ops.forEach((e, i) => {
    const at = `правка факта №${i + 1}`;
    if (!['add', 'edit', 'disable'].includes(e?.op)) { errors.push(`${at}: неизвестная операция ${e?.op}`); return; }
    if (e.kind !== 'facts') errors.push(`${at}: вид должен быть facts`);
    if (!e.key || !/^[^>]+>[^>]+>[a-z_]+(>.+)?$/.test(e.key)) errors.push(`${at}: ключ должен быть «откуда>куда>тип»`);
    for (const f of ['by', 'at']) if (!e[f]) errors.push(`${at}: нет поля ${f}`);
    if (!e.why || String(e.why).length > 300) errors.push(`${at}: «что неверно» (why) пустое или длиннее 300 знаков`);
    if (!e.src || String(e.src).length > 200) errors.push(`${at}: нет источника факта (src, вики или рецепт) или он длиннее 200 знаков`);
    if (!DATE.test(String(e.checked || ''))) errors.push(`${at}: дата сверки (checked) должна быть ГГГГ-ММ-ДД`);
    if (seen.has(`${e.op}|${e.key}`)) errors.push(`${at}: повтор ${e.op} ${e.key}`);
    seen.add(`${e.op}|${e.key}`);
    if (e.op === 'add') {
      const v = e.value || {};
      if (typeof v.from !== 'string' || typeof v.to !== 'string' || typeof v.type !== 'string' || !v.from || !v.to || !v.type) errors.push(`${at}: у нового ребра нужны from, to и type`);
      else {
        if (e.key !== edgeKey(v)) errors.push(`${at}: ключ не совпадает с ребром ${edgeKey(v)}`);
        if (v.from === v.to) errors.push(`${at}: ребро не может вести в себя`);
        if (catalog && (!known(v.from) || !known(v.to))) errors.push(`${at}: узла ${!known(v.from) ? v.from : v.to} нет в справочнике`);
        if (edges?.has(e.key) && !already.has(e.key)) errors.push(`${at}: такое ребро уже есть, его можно только править`);
      }
    } else if (e.op === 'edit') {
      const v = e.value;
      if (!v || typeof v !== 'object' || !Object.keys(v).length) errors.push(`${at}: нет изменяемых полей`);
      else if (Object.keys(v).some(k => FIXED.has(k))) errors.push(`${at}: from, to, type и via менять нельзя: убери ребро и добавь новое`);
    }
    if (e.op !== 'add' && edges && !edges.has(e.key) && !already.has(e.key)) errors.push(`${at}: ребра ${e.key} нет в справочнике`);
  });
  if (!errors.length && catalog) {
    const { edges: out } = patchEdges(catalog.edges, ops, already);
    const cyc = findCycle(out);
    if (cyc) errors.push(`цикл в требованиях: ${cyc.join(' → ')}`);
  }
  return { errors };
}

/** Цикл по рёбрам «нужно сначала»: requires (from нужен для to) и next (шаг лестницы) */
function findCycle(edges) {
  const adj = new Map();
  for (const e of edges) if (e.type === 'requires' || e.type === 'next') (adj.get(e.to) || adj.set(e.to, []).get(e.to)).push(e.from);
  const st = new Map();
  const walk = (v, path) => {
    if (st.get(v) === 1) return [...path.slice(path.indexOf(v)), v];
    if (st.get(v) === 2) return null;
    st.set(v, 1);
    for (const w of adj.get(v) || []) { const c = walk(w, [...path, v]); if (c) return c; }
    st.set(v, 2);
    return null;
  };
  for (const v of adj.keys()) { const c = walk(v, []); if (c) return c; }
  return null;
}

/** Отпечаток ребра справочника без пометок правки: по нему видно, что источник изменил факт, который владелец уже правил */
export function edgeFingerprint(e) {
  const { edited, src, checked, ...rest } = e || {};
  return JSON.stringify(Object.fromEntries(Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1))));
}

/** Применить слой к списку рёбер. Чистая функция. Правка, у которой нет ребра (устарела вместе со справочником), не применяется, а попадает в orphaned. */
export function patchEdges(edges, ops = [], already = new Set()) {
  let list = edges.slice();
  const orphaned = [];
  const drifted = [];
  const applied = [];
  for (const o of ops) {
    const meta = { by: o.by, at: o.at, why: o.why, src: o.src, checked: o.checked };
    const hit = list.some(e => edgeKey(e) === o.key); // у разных рёбер может быть один ключ (нет via): правка касается всех
    if (o.op === 'add') {
      if (hit && already.has(o.key)) applied.push(o.key); // справочник уже собран с этой правкой
      else if (!hit) { list.push({ ...o.value, src: o.src, checked: o.checked, edited: meta }); applied.push(o.key); } else orphaned.push({ key: o.key, op: o.op, reason: 'такое ребро уже есть в справочнике' });
    } else if (!hit) { if (already.has(o.key)) applied.push(o.key); else orphaned.push({ key: o.key, op: o.op, reason: 'ребра в справочнике уже нет' }); }
    else {
      // отпечаток ребра при правке (was) не совпал с тем, что пришло из источников сейчас: источник изменил факт. Правка владельца остаётся, но попадает в drifted
      const cur = list.find(e => edgeKey(e) === o.key);
      if (o.was && cur && !cur.edited && edgeFingerprint(cur) !== o.was) drifted.push({ key: o.key, op: o.op, reason: 'источники изменили это ребро после правки владельца', was: o.was, now: edgeFingerprint(cur) });
      list = o.op === 'disable' ? list.filter(e => edgeKey(e) !== o.key) : list.map(e => (edgeKey(e) === o.key ? { ...e, ...o.value, src: o.src, checked: o.checked, edited: meta } : e));
      applied.push(o.key);
    }
  }
  return { edges: list, applied, orphaned, drifted };
}

/** Справочник с применённым слоем фактов (без новой сборки; снять правку так нельзя — это делает пересборка). Узлы-заглушки для новых концов ребра не создаются: validateFacts требует, чтобы узлы уже были. */
export function applyFacts(catalog, ops = []) {
  if (!ops?.length) return catalog;
  // справочник мог быть собран уже с этим слоем (catalog.facts.applied): повторное применение ничего не ломает
  const { edges, applied, orphaned, drifted } = patchEdges(catalog.edges, ops, new Set(catalog.facts?.applied));
  return { ...catalog, edges, facts: { applied, orphaned, drifted: [...drifted, ...(catalog.facts?.drifted || [])] } };
}
