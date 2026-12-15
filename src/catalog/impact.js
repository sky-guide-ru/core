// Что изменит новая сборка справочника в расчётах сайта: «Что делать», гайды, снаряжение, Greenhouse, Заработок и вики
// на контрольных профилях (control-profiles.js). Подтверждённые изменения — только отсюда: тот же профиль, те же цены,
// те же часы и тот же NEU, меняется лишь справочник. Каждое изменение объясняется фактами справочника, которые поменялись
// у вещей и узлов этой рекомендации. Упоминания вещи в постах Hypixel (hypixel-news/touched.js) — лишь оценка, api держит её отдельно.
// ⚠ Считать в отдельном процессе (impact-run.js): plan/ и Заработок держат справочник в общих переменных модуля,
// подмена справочника в процессе сайта сломала бы живые запросы.
import crypto from 'node:crypto';

// Объяснение — связь, а не доказанная причина: факт поменялся у вещи или узла, которые эта рекомендация упоминает.

const ru = t => (t && typeof t === 'object' ? t.ru ?? t.en ?? '' : String(t ?? ''));
const hash = v => crypto.createHash('sha1').update(JSON.stringify(v ?? null)).digest('hex').slice(0, 12);

// словарь «название → id» на сборку: только имена из двух слов и длиннее 7 букв, чтобы не ловить «Wheat» в каждом тексте
const NAMES = new WeakMap();
function nameIndex(cat) {
  if (NAMES.has(cat)) return NAMES.get(cat);
  const all = new Map();
  for (const [id, c] of Object.entries(cat.items || {})) {
    const n = String(c.name || '').replace(/§./g, '').trim();
    // служебные и убранные вещи по названию не ищем: «SkyBlock Menu» в тексте — это меню, а не вещь
    if (n.length > 7 && n.includes(' ') && !c.noSource?.match?.(/^(admin|legacy|unreleased)$/)) (all.get(n.toLowerCase()) || all.set(n.toLowerCase(), []).get(n.toLowerCase())).push(id);
  }
  // одно название у двух вещей («Nether Star»: CORRUPTED_NETHER_STAR с Vanquisher и NETHER_STAR без источников) —
  // берём ту, у которой есть способ получения; если таких несколько или ни одной, название не сопоставляем
  const m = new Map();
  for (const [n, ids] of all) {
    if (ids.length === 1) { m.set(n, ids[0]); continue; }
    const real = ids.filter(id => cat.items[id].sources?.length);
    if (real.length === 1) m.set(n, real[0]);
  }
  const re = m.size ? new RegExp(`\\b(${[...m.keys()].sort((a, b) => b.length - a.length).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'gi') : null;
  const v = { m, re };
  NAMES.set(cat, v);
  return v;
}
function namesIn(s, cat) {
  const { m, re } = nameIndex(cat);
  if (!re) return [];
  re.lastIndex = 0;
  return [...new Set([...s.matchAll(re)].map(x => m.get(x[0].toLowerCase())).filter(Boolean))];
}

/** Вещи и узлы справочника, которые упомянуты в объекте расчёта (id предметов КАПСОМ, item:X, slayer:zombie:3, floor:F7…) */
export function refsIn(obj, cat, cap = 300, { names = false } = {}) {
  const out = new Set();
  const s = JSON.stringify(obj ?? null);
  // по названиям: у способов Заработка и у шагов в тексте стоят имена вещей, а не id
  if (names) for (const id of namesIn(s, cat)) { out.add(id); if (out.size >= cap) return [...out]; }
  for (const m of s.matchAll(/\b[A-Z][A-Z0-9_]{2,}(?:[;:-]\d+)?\b/g)) { if (cat.items?.[m[0]]) out.add(m[0]); if (out.size >= cap) break; }
  for (const m of s.matchAll(/\b[a-z_]+:[A-Za-z0-9_;:.-]+/g)) {
    const id = m[0].replace(/[.:]+$/, '');
    if (id.startsWith('item:')) out.add(cat.items?.[id.slice(5)] ? id.slice(5) : `missing:${id.slice(5)}`); // вещи нет в справочнике — это проблема совета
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
  const mode = m.mode || {};
  // текст шага для проверок режима: «купить на Bazaar/AH» и Dark Auction недоступны Ironman/Stranded/Bingo
  const buys = v => { const t = JSON.stringify(v ?? '').replace(/Booster Cookie[^"]*/g, ''); return { market: /(купи|купить|покупк|выстав|продай|продать)[^.]{0,40}(Bazaar|аукцион|Auction House|\bAH\b)|(Bazaar|аукцион|Auction House|\bAH\b)[^.]{0,15}(купи|купить)/i.test(t), dark: /(купи|купить|ставк)[^.]{0,40}Dark Auction|Dark Auction[^.]{0,15}(купи|купить)/i.test(t) }; };
  const step = s => (s?.id ? { id: s.id, title: ru(s.title), refs: refsIn([s.id, s.items, s.forGoal, s.need, s.blockers, ru(s.title)], cat, 40, { names: true }), ...buys([s.title, s.howto, s.howSteps, s.how]) } : null);
  const acc = x.analyzeAccessories(m), gear = x.analyzeGear(m);
  const methods = x.moneyMethods(m, { networth: gear?.networth?.total }) || [];
  const a = x.advise(m, acc, gear, methods);
  const ctx = () => x.makeCtx(m, acc, gear, { price: x.price });
  const pv = x.planView(ctx(), { legacy: a.roadmap });
  const now = {};
  for (const d of pv.directions || []) now[d.id] = (x.planView(ctx(), { legacy: a.roadmap, focus: d.id }).now || []).map(step).filter(Boolean).slice(0, 12);
  const guides = {};
  for (const g of x.buildGuides(m, { acc, gear, ...a, methods }, x.guideDeps) || []) {
    guides[g.id] = { title: g.title, status: g.status || null, summary: ru(g.summary), level: g.level ?? null, hash: hash(g.sections), refs: refsIn(g.sections, cat, 300), lines: textLines(g.sections) };
  }
  const roadmap = (a.roadmap || []).filter(s => s.priority > 0).slice(0, 40).map(s => ({ id: s.id, title: s.title, cat: s.cat, priority: s.priority, refs: refsIn([s.items, s.how, s.id, s.title], cat, 40, { names: true }), ...buys([s.title, s.how, s.why]) }));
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
    // Снаряжение: страница «Снаряжение» считает по инвентарю и NEU и справочник не читает; от справочника зависят её советы — шаги плана о снаряжении
    gear: { steps: roadmap.filter(s => /^gear-|^armor|weapon|kit|^acc-|reforge|enchant/i.test(s.id) || /Снаряжение|Броня|Оружие|Аксессуары/i.test(s.cat || '')) },
    mode: { market: mode.market !== false, darkAuction: mode.darkAuction !== false },
    greenhouse,
    money: methods.map(mm => ({ id: mm.id, title: mm.title, available: !!mm.available, perHour: Math.round(mm.coinsPerHour || 0), refs: refsIn([mm.title, mm.desc, mm.reqText, mm.missing, mm.items, mm.drops, mm.id], cat, 40, { names: true }) })),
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
    // строки-подсказки управления («Right-click to equip!») — косметика описания, не факт
    if (Array.isArray(f.effects)) f.effects = f.effects.filter(l => !/^(Shift )?(Right|Left)?-?[Cc]lick (to|on) /.test(String(l)));
    if (Array.isArray(f.effects) && !f.effects.length) delete f.effects;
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
    if (id.startsWith('missing:')) continue;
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
  out.push(...listDiff(before.gear?.steps, after.gear?.steps, 'gear'));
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
    ...(outputs.plan?.next || []).map(s => ({ ...s, where: 'Что делать · сначала' })),
    ...(outputs.money || []).filter(mm => mm.available).map(s => ({ ...s, where: 'Заработок' })),
    ...(outputs.greenhouse?.mutations || []).map(s => ({ ...s, where: 'Greenhouse' })),
  ];
  const push = p => { const k = `${p.kind}|${p.id}|${p.ref}`; if (!seen.has(k)) { seen.add(k); out.push(p); } };
  const md = outputs.mode || { market: true, darkAuction: true };
  for (const r of recs) {
    if (!md.market && r.market && r.where !== 'Заработок') push({ id: r.id, kind: 'impossible', where: r.where, title: r.title, ref: 'market', why: 'совет купить или продать на Bazaar или аукционе, а в этом режиме рынка нет' });
    if (!md.darkAuction && r.dark) push({ id: r.id, kind: 'impossible', where: r.where, title: r.title, ref: 'dark_auction', why: 'совет про Dark Auction, а в этом режиме его нет' });
    for (const ref of r.refs || []) {
      if (ref.startsWith('missing:')) { push({ id: r.id, kind: 'missing', where: r.where, title: r.title, ref, why: `вещи ${ref.slice(8)} нет в справочнике` }); continue; }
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
    // вики: карточки вещей, которые этому профилю советуют, — что в них поменялось (страница вики сайта строится из справочника)
    const recRefs = new Set(allRefs({ plan: after?.[p.id]?.plan, roadmap: after?.[p.id]?.roadmap, money: after?.[p.id]?.money, greenhouse: after?.[p.id]?.greenhouse }));
    const wiki = new Map();
    for (const f of near) if (recRefs.has(f.id) && (prev?.items?.[f.id] || next?.items?.[f.id] || next?.nodes?.[f.id])) { if (!wiki.has(f.id)) wiki.set(f.id, []); wiki.get(f.id).push(f); }
    for (const [id, fs] of [...wiki].slice(0, 30)) changes.push({ kind: 'wiki', change: 'changed', id, title: next?.items?.[id]?.name || prev?.items?.[id]?.name || next?.nodes?.[id]?.name || next?.nodes?.[id]?.title || id, refs: [id], because: fs, explained: true });
    const counts = changes.reduce((m, c) => { m[c.kind] = (m[c.kind] || 0) + 1; return m; }, {});
    const problems = next && after?.[p.id] ? checkProblems(after[p.id], next, { cycles }) : [];
    return { id: p.id, label: p.label, changes, counts, problems, facts: near.length, unexplained: changes.filter(c => !c.explained).length, missing: !before?.[p.id] || !after?.[p.id] };
  });
  // справочники собраны разными версиями core: часть отличий может быть от кода сборки, а не от данных
  const codeChanged = !!(prev?.core && next?.core && prev.core !== next.core);
  return { profiles: rows, total: rows.reduce((n, r) => n + r.changes.length, 0), problems: rows.reduce((n, r) => n + r.problems.length, 0), cycles: cycles.length, codeChanged, catalogCore: { prev: prev?.core || null, next: next?.core || null } };
}
