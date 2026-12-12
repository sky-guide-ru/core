// Проверка графа: её вызывает редактор нод перед сохранением и тесты. Возвращает список ошибок (пусто = граф годен).
import { mergeGraph, BASE } from './graph.js';
import { HOWTO_ACTIONS } from './actions.js';
import { isGoal } from './roles.js';

const nodes = g => {
  const s = new Set(Object.keys(g.milestones));
  for (const r of g.requires) { s.add(r.to); r.needs.forEach(n => (typeof n === 'string' ? [n] : n.any).forEach(x => s.add(x))); }
  for (const o of g.opens) { s.add(o.from); s.add(o.to); }
  return s;
};

/** Цикл в рёбрах «нужно для» и «открывает»: узел не должен вести сам к себе. */
function cycle(g) {
  const adj = new Map();
  const add = (a, b) => (adj.get(a) || adj.set(a, []).get(a)).push(b);
  for (const r of g.requires) r.needs.forEach(n => (typeof n === 'string' ? [n] : n.any).forEach(x => add(r.to, x)));
  for (const o of g.opens) add(o.to, o.from); // `to` зависит от `from`
  const state = new Map();
  const walk = (v, path) => {
    if (state.get(v) === 1) return [...path.slice(path.indexOf(v)), v];
    if (state.get(v) === 2) return null;
    state.set(v, 1);
    for (const w of adj.get(v) || []) { const c = walk(w, [...path, v]); if (c) return c; }
    state.set(v, 2);
    return null;
  };
  for (const v of adj.keys()) { const c = walk(v, []); if (c) return c; }
  return null;
}

/** @returns {string[]} ошибки графа */
export function validateGraph(g, opts = {}) {
  const err = [];
  // значок должен быть в справочнике или в файле иконок, иначе на сайте рисуется барьер (opts.hasIcon: id → bool)
  if (opts.hasIcon) {
    for (const [id, m] of Object.entries(g.milestones)) if (m.icon && !m.iconWiki && !opts.hasIcon(m.icon)) err.push(`milestones ${id}: значка ${m.icon} нет в справочнике`);
    for (const [id, n] of Object.entries(g.nodes || {})) if (n.icon && !n.iconWiki && !opts.hasIcon(n.icon)) err.push(`nodes ${id}: значка ${n.icon} нет в справочнике`);
  }
  for (const r of g.requires) {
    if (!r.src) err.push(`requires ${r.to}: нет источника (src)`);
    if (r.checked === undefined) err.push(`requires ${r.to}: нет поля checked (дата сверки или null)`);
    if (!r.needs?.length) err.push(`requires ${r.to}: пустой список needs`);
  }
  for (const o of g.opens) {
    if (!isGoal(o.from, g.milestones) || !isGoal(o.to, g.milestones)) err.push(`opens ${o.from}>${o.to}: ребро «открывает» только между целями; уровень, деньги и доступ — условия (needs)`);
    if (!o.by) err.push(`opens ${o.from}>${o.to}: не указано, кто решил (by)`);
    if (!o.why || o.why.length > 100) err.push(`opens ${o.from}>${o.to}: «зачем» пустое или длиннее 100 знаков`);
  }
  for (const [id, m] of Object.entries(g.milestones)) {
    if (m.action && !HOWTO_ACTIONS.has(m.action)) err.push(`milestones ${id}: действие ${m.action} без инструкции «как это делать»`);
  }
  for (const [id, n] of Object.entries(g.nodes || {})) {
    if (n.action && !HOWTO_ACTIONS.has(n.action)) err.push(`nodes ${id}: действие ${n.action} без инструкции «как это делать» в howto.js`);
  }
  const c = cycle(g);
  if (c) err.push(`цикл: ${c.join(' → ')}`);
  return err;
}

/** Правки владельца: у каждой автор, дата, причина, допустимая операция; потом проверка итогового графа. */
export function validateOverlay(base, overlay) {
  // одна форма вызова — для редактора: validateOverlay(ops) → { errors: [] }; править можно только opens и описание нод
  if (overlay === undefined) {
    const ops = base || [];
    const errors = [];
    ops.forEach((e, i) => { if (!['opens', 'nodes'].includes(e.kind)) errors.push(`правка №${i + 1}: редактор правит только opens и nodes, не ${e.kind}`); });
    if (errors.length) return { errors };
    return { errors: validateOverlay(BASE, ops) };
  }
  const err = [];
  overlay.forEach((e, i) => {
    const at = `правка №${i + 1}`;
    if (!['add', 'edit', 'disable'].includes(e.op)) err.push(`${at}: неизвестная операция ${e.op}`);
    if (!['requires', 'opens', 'milestones', 'nodes'].includes(e.kind)) err.push(`${at}: неизвестный вид ${e.kind}`);
    if (!e.key) err.push(`${at}: нет ключа`);
    for (const f of ['by', 'at', 'why']) if (!e[f]) err.push(`${at}: нет поля ${f} (автор, дата и причина обязательны)`);
  });
  if (err.length) return err;
  return validateGraph(mergeGraph(base, overlay));
}

export const nodeIds = nodes;
