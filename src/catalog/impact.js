// Что изменит новая сборка справочника в расчётах сайта: «Что делать», гайды, снаряжение, Greenhouse, Заработок и вики
// на контрольных профилях (control-profiles.js). Подтверждённые изменения — только отсюда: тот же профиль, те же цены,
// те же часы и тот же NEU, меняется лишь справочник. Каждое изменение объясняется фактами справочника, которые поменялись
// у вещей и узлов этой рекомендации. Упоминания вещи в постах Hypixel (hypixel-news/touched.js) — лишь оценка, api держит её отдельно.
// ⚠ Считать в отдельном процессе (impact-run.js): plan/ и Заработок держат справочник в общих переменных модуля,
// подмена справочника в процессе сайта сломала бы живые запросы.
import crypto from 'node:crypto';

const ru = t => (t && typeof t === 'object' ? t.ru ?? t.en ?? '' : String(t ?? ''));
const hash = v => crypto.createHash('sha1').update(JSON.stringify(v ?? null)).digest('hex').slice(0, 12);

/** Вещи и узлы справочника, которые упомянуты в объекте расчёта (id предметов КАПСОМ, item:X, slayer:zombie:3, floor:F7…) */
export function refsIn(obj, cat, cap = 300) {
  const out = new Set();
  const s = JSON.stringify(obj ?? null);
  for (const m of s.matchAll(/\b[A-Z][A-Z0-9_]{2,}(?:[;:-]\d+)?\b/g)) { if (cat.items?.[m[0]]) out.add(m[0]); if (out.size >= cap) break; }
  for (const m of s.matchAll(/\b[a-z_]+:[A-Za-z0-9_;:.-]+/g)) {
    const id = m[0].replace(/[.:]+$/, '');
    if (id.startsWith('item:') && cat.items?.[id.slice(5)]) out.add(id.slice(5));
    else if (cat.nodes?.[id]) out.add(id);
    if (out.size >= cap) break;
  }
  return [...out];
}

/** Текст гайда строками (заголовки, названия, тексты): по ним видно, что именно в гайде поменялось */
export function textLines(v, cap = 250) {
  const out = new Set();
  const walk = x => {
    if (out.size >= cap || x == null) return;
    if (typeof x === 'string') { const t = x.replace(/\s+/g, ' ').trim(); if (t.length > 2 && !/^[A-Z0-9_:;-]+$/.test(t) && !/^https?:/.test(t)) out.add(t.slice(0, 140)); return; }
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (typeof x === 'object') for (const [k, y] of Object.entries(x)) {
      if (['icon', 'id', 'href', 'open', 'kind', 'type', 'news'].includes(k)) continue;
      if (typeof y === 'number' && Number.isFinite(y)) { if (out.size < cap) out.add(`${k}: ${Math.round(y * 100) / 100}`); } else walk(y);
    }
  };
  walk(v);
  return [...out];
}

/**
 * Сжатый итог расчётов для одного профиля на подключённом справочнике.
 * @param {object} m профиль (Member)
 * @param {object} x расчёты core: { cat, analyzeAccessories, analyzeGear, moneyMethods, advise, makeCtx, planView, buildGuides, greenhousePage, armorLoadouts, price, guideDeps }
 */
export function profileOutputs(m, x) {
  const cat = x.cat;
  const step = s => (s?.id ? { id: s.id, title: ru(s.title), refs: refsIn([s.id, s.items, s.forGoal, s.need, s.blockers], cat, 40) } : null);
  const acc = x.analyzeAccessories(m), gear = x.analyzeGear(m);
  const methods = x.moneyMethods(m, { networth: gear?.networth?.total }) || [];
  const a = x.advise(m, acc, gear, methods);
  const ctx = () => x.makeCtx(m, acc, gear, { price: x.price });
  const pv = x.planView(ctx(), { legacy: a.roadmap });
  const now = {};
  for (const d of pv.directions || []) now[d.id] = (x.planView(ctx(), { legacy: a.roadmap, focus: d.id }).now || []).map(step).filter(Boolean).slice(0, 12);
  const guides = {};
  for (const g of x.buildGuides(m, { acc, gear, ...a, methods }, x.guideDeps) || []) {
    guides[g.id] = { title: g.title, status: g.status || null, summary: ru(g.summary), level: g.level ?? null, hash: hash(g.sections), refs: refsIn(g.sections, cat, 120), lines: textLines(g.sections) };
  }
  const roadmap = (a.roadmap || []).filter(s => s.priority > 0).slice(0, 40).map(s => ({ id: s.id, title: s.title, cat: s.cat, priority: s.priority, refs: refsIn([s.items, s.how, s.id], cat, 40) }));
  // Снаряжение: шаги плана про снаряжение и наборы брони игрока (страница «Снаряжение» берёт их же)
  let loadouts = [];
  try { loadouts = (x.armorLoadouts?.(m) || []).map(l => ({ id: l.id || l.family || l.name, title: l.name || l.label || l.id, refs: refsIn(l, cat, 20) })).filter(l => l.id); } catch { loadouts = []; }
  // Greenhouse: мутации и что нужно для каждой — из справочника
  let greenhouse = null;
  try {
    const gp = x.greenhousePage?.({ catalog: cat, member: m, price: x.price });
    if (gp) greenhouse = { mutations: gp.mutations.map(mu => ({ id: mu.id, title: mu.name || mu.id, hash: hash(mu), refs: refsIn(mu, cat, 20) })), known: gp.state?.known?.length || 0 };
  } catch { greenhouse = null; }
  return {
    plan: {
      stage: pv.stage?.id || null,
      directions: (pv.directions || []).map(d => ({ id: d.id, title: d.title, count: d.count, first: ru(d.step?.title) })),
      now,
      extras: (pv.extras || []).map(step).filter(Boolean),
      next: (pv.next || []).map(n => step(n.blocker)).filter(Boolean),
    },
    roadmap,
    gear: { steps: roadmap.filter(s => /^gear-|^armor|weapon|kit/i.test(s.id) || s.cat === 'Снаряжение'), loadouts },
    greenhouse,
    money: methods.map(mm => ({ id: mm.id, title: mm.title, available: !!mm.available, perHour: Math.round(mm.coinsPerHour || 0), refs: refsIn([mm.items, mm.drops, mm.reqText, mm.missing, mm.id], cat, 40) })),
    guides,
  };
}

// ---------- факты справочника ----------
const FACT_FIELDS = ['name', 'rarity', 'stats', 'requires', 'npcSell', 'noSource', 'gameStage', 'effects'];
const sig = v => JSON.stringify(v ?? null);
function cardFacts(cat, id) {
  const c = cat?.items?.[id];
  if (c) {
    const f = {};
    for (const k of FACT_FIELDS) if (c[k] != null) f[k] = c[k];
    f.stage = c.labels?.stage?.from || null;
    f.sources = (c.sources || []).map(s => cat.sources?.[s]).filter(Boolean).map(s => `${s.kind}:${(s.inputs || []).map(i => `${i.id}×${i.count || 1}`).join('+') || s.from || ''}`).sort();
    return f;
  }
  const n = cat?.nodes?.[id];
  if (!n) return null;
  const { id: _id, ...rest } = n;
  return rest;
}
/** Изменившиеся факты у вещей и узлов: [{ id, field, before, after }] (вещь появилась/пропала — field 'card') */
export function factDiff(prev, next, ids) {
  const out = [];
  for (const id of ids) {
    const a = cardFacts(prev, id), b = cardFacts(next, id);
    if (!a && !b) continue;
    if (!a || !b) { out.push({ id, field: 'card', before: a ? 'есть' : 'нет', after: b ? 'есть' : 'нет' }); continue; }
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (sig(a[k]) !== sig(b[k])) out.push({ id, field: k, before: a[k] ?? null, after: b[k] ?? null });
  }
  return out;
}

// ---------- сравнение ----------
/** Все вещи и узлы, которые упоминает итог профиля */
function allRefs(o) {
  const out = new Set();
  const walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { for (const r of v.refs || []) out.add(r); Object.values(v).forEach(walk); } };
  walk(o);
  return [...out];
}
const byId = list => new Map((list || []).map(s => [s.id, s]));
function listDiff(before, after, kind, where) {
  const out = [], b = byId(before), a = byId(after);
  for (const [id, s] of a) if (!b.has(id)) out.push({ kind, where, change: 'added', id, title: s.title, refs: s.refs });
  for (const [id, s] of b) if (!a.has(id)) out.push({ kind, where, change: 'removed', id, title: s.title, refs: s.refs });
  for (const [id, s] of a) { const o = b.get(id); if (o && (o.title !== s.title || (o.hash && o.hash !== s.hash))) out.push({ kind, where, change: 'changed', id, title: s.title, ...(o.title !== s.title ? { before: o.title, after: s.title } : {}), refs: s.refs }); }
  return out;
}

/**
 * Что поменялось у профиля между двумя сборками. Запись: { kind: 'plan'|'roadmap'|'gear'|'greenhouse'|'money'|'guide', change, id, title, before?, after?, where?, refs }.
 * Доход способа считается изменённым, если сдвинулся больше чем на 5% и на 1 000 монет в час.
 */
export function diffOutputs(before, after) {
  const out = [];
  if (!before || !after) return out;
  if (before.plan.stage !== after.plan.stage) out.push({ kind: 'plan', change: 'changed', id: 'stage', title: 'Этап игрока', before: before.plan.stage, after: after.plan.stage, refs: [] });
  const dirsB = byId(before.plan.directions), dirsA = byId(after.plan.directions);
  for (const [id, d] of dirsA) {
    const o = dirsB.get(id);
    if (!o) out.push({ kind: 'plan', change: 'added', id: `direction:${id}`, title: `Направление ${d.title}`, refs: [] });
    else if (o.count !== d.count || o.first !== d.first) out.push({ kind: 'plan', change: 'changed', id: `direction:${id}`, title: `Направление ${d.title}`, before: `${o.count} шагов, первый: ${o.first}`, after: `${d.count} шагов, первый: ${d.first}`, refs: [...new Set([...(before.plan.now?.[id] || []), ...(after.plan.now?.[id] || [])].flatMap(s => s.refs || []))] });
  }
  for (const [id, d] of dirsB) if (!dirsA.has(id)) out.push({ kind: 'plan', change: 'removed', id: `direction:${id}`, title: `Направление ${d.title}`, refs: [] });
  for (const dir of new Set([...Object.keys(before.plan.now || {}), ...Object.keys(after.plan.now || {})])) out.push(...listDiff(before.plan.now?.[dir], after.plan.now?.[dir], 'plan', dir));
  out.push(...listDiff(before.plan.extras, after.plan.extras, 'plan', 'extras'));
  out.push(...listDiff(before.plan.next, after.plan.next, 'plan', 'next'));
  out.push(...listDiff(before.roadmap, after.roadmap, 'roadmap'));
  out.push(...listDiff(before.gear?.loadouts, after.gear?.loadouts, 'gear', 'loadouts'));
  out.push(...listDiff(before.greenhouse?.mutations, after.greenhouse?.mutations, 'greenhouse'));
  const mb = byId(before.money);
  for (const m of after.money) {
    const o = mb.get(m.id);
    if (!o) { out.push({ kind: 'money', change: 'added', id: m.id, title: m.title, refs: m.refs }); continue; }
    const d = m.perHour - o.perHour;
    if (o.available !== m.available) out.push({ kind: 'money', change: 'changed', id: m.id, title: m.title, before: o.available ? 'доступен' : 'недоступен', after: m.available ? 'доступен' : 'недоступен', refs: m.refs });
    else if (Math.abs(d) >= 1000 && Math.abs(d) > 0.05 * Math.max(o.perHour, 1)) out.push({ kind: 'money', change: 'changed', id: m.id, title: m.title, before: o.perHour, after: m.perHour, pct: o.perHour ? Math.round((d / o.perHour) * 100) : null, refs: m.refs });
  }
  for (const o of before.money) if (!after.money.some(m => m.id === o.id)) out.push({ kind: 'money', change: 'removed', id: o.id, title: o.title, refs: o.refs });
  for (const [id, g] of Object.entries(after.guides || {})) {
    const o = before.guides?.[id];
    if (!o) out.push({ kind: 'guide', change: 'added', id, title: g.title, refs: g.refs });
    else if (o.hash !== g.hash || o.status !== g.status || o.summary !== g.summary) {
      const was = new Set(o.lines || []), now = new Set(g.lines || []);
      const text = { gone: [...was].filter(t => !now.has(t)).slice(0, 6), new: [...now].filter(t => !was.has(t)).slice(0, 6) };
      out.push({ kind: 'guide', change: 'changed', id, title: g.title, ...(o.summary !== g.summary ? { before: o.summary, after: g.summary } : {}), text, refs: [...new Set([...(o.refs || []), ...(g.refs || [])])] });
    }
  }
  return out;
}

// ---------- проблемы рекомендаций ----------
const IMPOSSIBLE = { legacy: 'убрано из игры', unreleased: 'ещё не вышло', admin: 'только у администрации' };
/** Узлы, через которые вещь или узел ждёт требования: X requires Y (рёбра requires + поле requires у карточек + цепочки next) */
function requiresGraph(cat) {
  const g = new Map();
  const add = (x, y) => { if (!g.has(x)) g.set(x, new Set()); g.get(x).add(y); };
  for (const e of cat.edges || []) {
    if (e.type === 'requires') add(e.to.replace(/^item:/, ''), e.from.replace(/^item:/, ''));
    else if (e.type === 'next') add(e.to.replace(/^item:/, ''), e.from.replace(/^item:/, ''));
  }
  for (const [id, c] of Object.entries(cat.items || {})) for (const r of c.requires || []) if (r.node) add(id, r.node.replace(/^item:/, ''));
  return g;
}
/** Циклы в требованиях (Тарьян): [[id, id, …]] */
export function requireCycles(cat) {
  const g = requiresGraph(cat);
  let idx = 0; const index = new Map(), low = new Map(), on = new Set(), st = [], out = [];
  const strong = v => {
    // без рекурсии: граф большой
    const work = [[v, [...(g.get(v) || [])], 0]];
    index.set(v, idx); low.set(v, idx); idx++; st.push(v); on.add(v);
    while (work.length) {
      const top = work[work.length - 1];
      const [u, ns] = top;
      if (top[2] < ns.length) {
        const w = ns[top[2]++];
        if (!index.has(w)) { index.set(w, idx); low.set(w, idx); idx++; st.push(w); on.add(w); work.push([w, [...(g.get(w) || [])], 0]); }
        else if (on.has(w)) low.set(u, Math.min(low.get(u), index.get(w)));
      } else {
        work.pop();
        if (work.length) { const p = work[work.length - 1][0]; low.set(p, Math.min(low.get(p), low.get(u))); }
        if (low.get(u) === index.get(u)) {
          const comp = []; let w;
          do { w = st.pop(); on.delete(w); comp.push(w); } while (w !== u);
          if (comp.length > 1 || g.get(u)?.has(u)) out.push(comp);
        }
      }
    }
  };
  for (const v of g.keys()) if (!index.has(v)) strong(v);
  return out;
}

/**
 * Невозможные рекомендации, недоступные вещи, нарушенные требования и циклы у того, что сайт советует профилю.
 * @returns {{ id, kind: 'missing'|'impossible'|'no_source'|'broken_requirement'|'cycle', where, title, ref, why }[]}
 */
export function checkProblems(outputs, cat, { cycles = requireCycles(cat) } = {}) {
  const out = [], seen = new Set();
  const inCycle = new Map();
  for (const c of cycles) for (const id of c) inCycle.set(id, c);
  const recs = [
    ...Object.entries(outputs.plan?.now || {}).flatMap(([d, l]) => l.map(s => ({ ...s, where: `Что делать · ${d}` }))),
    ...(outputs.plan?.extras || []).map(s => ({ ...s, where: 'Что делать · занятия' })),
    ...(outputs.roadmap || []).map(s => ({ ...s, where: 'Советы плана' })),
    ...(outputs.money || []).filter(mm => mm.available).map(s => ({ ...s, where: 'Заработок' })),
    ...(outputs.greenhouse?.mutations || []).map(s => ({ ...s, where: 'Greenhouse' })),
  ];
  const push = p => { const k = `${p.kind}|${p.id}|${p.ref}`; if (!seen.has(k)) { seen.add(k); out.push(p); } };
  for (const r of recs) {
    for (const ref of r.refs || []) {
      const c = cat.items?.[ref];
      if (c) {
        if (IMPOSSIBLE[c.noSource] && !(c.sources || []).length) push({ id: r.id, kind: 'impossible', where: r.where, title: r.title, ref, why: `${c.name}: ${IMPOSSIBLE[c.noSource]}` });
        else if (!(c.sources || []).length && !c.noSource) push({ id: r.id, kind: 'no_source', where: r.where, title: r.title, ref, why: `${c.name}: нет ни способа получения, ни причины` });
        for (const q of c.requires || []) if (q.node && !cat.nodes?.[q.node] && !cat.items?.[q.node.replace(/^item:/, '')]) push({ id: r.id, kind: 'broken_requirement', where: r.where, title: r.title, ref, why: `${c.name}: требование «${q.text || q.node}» указывает на узел, которого нет в справочнике` });
      }
      if (inCycle.has(ref)) push({ id: r.id, kind: 'cycle', where: r.where, title: r.title, ref, why: `требования по кругу: ${inCycle.get(ref).slice(0, 6).join(' → ')}` });
    }
  }
  return out;
}

/**
 * Сводка по всем профилям с объяснениями: { profiles: [{ id, label, changes, counts, problems, unexplained }], total, cycles }.
 * У каждого изменения because — факты справочника, которые поменялись у вещей и узлов этой рекомендации.
 * Если такого факта нет, explained: false, а maybe — факты, сменившиеся у других вещей этого профиля (причина глубже по графу, проверить вручную).
 */
export function impactReport(before, after, profiles, { prev = null, next = null } = {}) {
  const cycles = next ? requireCycles(next) : [];
  const rows = profiles.map(p => {
    // факты, поменявшиеся у всего, что профилю советуют: кандидаты в причину, если у самой рекомендации факт не сменился
    const near = prev && next ? factDiff(prev, next, [...new Set([...allRefs(before?.[p.id]), ...allRefs(after?.[p.id])])]) : [];
    const changes = diffOutputs(before?.[p.id], after?.[p.id]).map(c => {
      // сначала смысловые факты (требования, статы, способы получения, данные узла), описания — в конце
      const because = prev && next ? factDiff(prev, next, c.refs || []).sort((a, b) => (a.field === 'effects') - (b.field === 'effects')).slice(0, 8) : [];
      return { ...c, because, explained: because.length > 0, ...(because.length ? {} : { maybe: near.slice(0, 6) }) };
    });
    const counts = changes.reduce((m, c) => { m[c.kind] = (m[c.kind] || 0) + 1; return m; }, {});
    const problems = next && after?.[p.id] ? checkProblems(after[p.id], next, { cycles }) : [];
    return { id: p.id, label: p.label, changes, counts, problems, facts: near.length, unexplained: changes.filter(c => !c.explained).length, missing: !before?.[p.id] || !after?.[p.id] };
  });
  return { profiles: rows, total: rows.reduce((n, r) => n + r.changes.length, 0), problems: rows.reduce((n, r) => n + r.problems.length, 0), cycles: cycles.length };
}
