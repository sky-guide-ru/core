// Сетка Greenhouse: проверка расстановки и подбор посадки. Чистые функции без диска и сети.
// Правило вики (Mutations): мутация появляется в пустом месте, если среди клеток вокруг него (8 соседей у места 1×1,
// кольцо вокруг места 2×2 или 3×3) стоит нужное число клеток каждого растения. Большое растение занимает несколько клеток.
export const SIZE = 10;

const sizeOf = (muts, id) => muts[id]?.size || 1;

/** Сколько клеток каждого растения стоит вокруг места s×s с углом (x, y); null — место занято или вылезает за сетку */
function ring(cells, n, x, y, s) {
  if (x + s > n || y + s > n) return null;
  for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) if (cells[(y + dy) * n + x + dx]) return null;
  const cnt = {};
  for (let yy = y - 1; yy <= y + s; yy++) for (let xx = x - 1; xx <= x + s; xx++) {
    if (yy < 0 || xx < 0 || yy >= n || xx >= n || (yy >= y && yy < y + s && xx >= x && xx < x + s)) continue;
    const t = cells[yy * n + xx];
    if (t) cnt[t] = (cnt[t] || 0) + 1;
  }
  return cnt;
}
const enough = (m, cnt) => m.inputs.every(q => (cnt[q.id] || 0) >= q.cells);
const openAt = (open, n, x, y, s) => { if (!open) return true; for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) if (!open[(y + dy) * n + x + dx]) return false; return true; };

/** Места, где может появиться мутация m: [[x, y], …]; для больших — без наложений */
export function spots(cells, m, { n = SIZE, open = null } = {}) {
  const s = m.size || 1, out = [];
  if (!m.inputs?.length) return out;
  const used = s > 1 ? new Uint8Array(n * n) : null;
  for (let y = 0; y + s <= n; y++) for (let x = 0; x + s <= n; x++) {
    if (!openAt(open, n, x, y, s)) continue;
    if (used) { let free = true; for (let dy = 0; dy < s && free; dy++) for (let dx = 0; dx < s; dx++) if (used[(y + dy) * n + x + dx]) { free = false; break; } if (!free) continue; }
    const cnt = ring(cells, n, x, y, s);
    if (!cnt || !enough(m, cnt)) continue;
    out.push([x, y]);
    if (used) for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) used[(y + dy) * n + x + dx] = 1;
  }
  return out;
}

/**
 * Проверка расстановки: что и где может вырасти и чего не хватает цели.
 * @param {(string|null)[]} cells клетки сетки по строкам: id растения или null
 * @param {Record<string, object>} muts мутации по id ({ inputs: [{ id, cells }], size })
 * @returns {{ spawn: Record<number, string[]>, target: null | { id, spots: number[][], missing: null | { cell: number, need: { id, cells }[] } } }}
 */
export function checkGrid(cells, muts, { n = SIZE, open = null, target = null } = {}) {
  const spawn = {};
  for (const m of Object.values(muts)) {
    const s = m.size || 1;
    for (const [x, y] of spots(cells, m, { n, open })) for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) (spawn[(y + dy) * n + x + dx] ||= []).push(m.id);
  }
  const t = target && muts[target];
  if (!t || !t.inputs?.length) return { spawn, target: null };
  const sp = spots(cells, t, { n, open });
  let missing = null;
  if (!sp.length) {
    const s = t.size || 1;
    for (let y = 0; y + s <= n; y++) for (let x = 0; x + s <= n; x++) {
      if (!openAt(open, n, x, y, s)) continue;
      const cnt = ring(cells, n, x, y, s);
      if (!cnt) continue;
      const need = t.inputs.map(q => ({ id: q.id, cells: Math.max(0, q.cells - (cnt[q.id] || 0)) })).filter(q => q.cells);
      const sum = need.reduce((a, q) => a + q.cells, 0);
      if (!missing || sum < missing.sum) missing = { cell: y * n + x, need, sum };
    }
    if (missing) delete missing.sum;
  }
  return { spawn, target: { id: t.id, spots: sp, missing } };
}

// ---------- подбор ----------
const need = m => m.inputs.reduce((a, q) => a + q.cells, 0);
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/**
 * Подбор посадки под одну мутацию: отжиг по клеткам, которые можно менять.
 * @param {object} m мутация-цель; muts — все мутации (размеры соседей)
 * @param {{ n?, cells?: (string|null)[], free?: Uint8Array, open?: Uint8Array, iters?: number, seed?: number, start?: (string|null)[], maxSpots?: number }} o
 *   maxSpots — набрать не больше стольких мест (с iters: 0 — самая экономная посадка под нужное число)
 *   cells — уже стоящие растения (не трогаются), free — клетки, которые можно занимать, open — открытые клетки
 * @returns {(string|null)[]} клетки с новой посадкой
 */
export function planOne(m, muts, o = {}) {
  const n = o.n || SIZE, N2 = n * n, rnd = rng(o.seed || 7);
  const types = m.inputs.map(q => q.id);
  const free = o.free || new Uint8Array(N2).fill(1);
  const tot = m.inputs.reduce((a, q) => a + q.cells, 0), s = m.size || 1;
  // растения: grid[i] — номер растения (0 пусто), plants[k] = [type, size, x, y]; чужие клетки — base
  const base = o.cells || new Array(N2).fill(null);
  let grid = new Int32Array(N2), plants = [null];
  const view = new Array(N2);
  const sync = () => { for (let i = 0; i < N2; i++) view[i] = base[i] || (grid[i] ? plants[grid[i]][0] : null); };
  const remove = k => { const p = plants[k]; for (let dy = 0; dy < p[1]; dy++) for (let dx = 0; dx < p[1]; dx++) grid[(p[3] + dy) * n + p[2] + dx] = 0; plants[k] = null; };
  const place = (type, x, y) => {
    const sz = sizeOf(muts, type);
    if (x + sz > n || y + sz > n) return false;
    for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) { const i = (y + dy) * n + x + dx; if (!free[i] || base[i]) return false; }
    for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) { const k = grid[(y + dy) * n + x + dx]; if (k) remove(k); }
    plants.push([type, sz, x, y]);
    for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) grid[(y + dy) * n + x + dx] = plants.length - 1;
    return true;
  };
  const compact = () => { const map = new Map(), np = [null]; plants.forEach((p, i) => { if (p) { map.set(i, np.length); np.push(p); } }); for (let i = 0; i < N2; i++) if (grid[i]) grid[i] = map.get(grid[i]); plants = np; };
  const score = () => {
    sync();
    let part = 0, used = 0;
    for (let i = 0; i < N2; i++) if (grid[i]) used++;
    for (let y = 0; y + s <= n; y++) for (let x = 0; x + s <= n; x++) {
      if (!openAt(o.open, n, x, y, s)) continue;
      const cnt = ring(view, n, x, y, s);
      if (!cnt) continue;
      let ok = 0; for (const q of m.inputs) ok += Math.min(q.cells, cnt[q.id] || 0);
      const f = ok / tot; part += f * f * f;
    }
    return spots(view, m, { n, open: o.open }).length * 1000 - used + part * 40 / (s * s);
  };
  if (o.start) for (let i = 0; i < N2; i++) { const t = o.start[i]; if (t && !grid[i] && types.includes(t)) place(t, i % n, (i - (i % n)) / n); }
  // Начало без готовой посадки: места набираются по одному — каждый раз то, которому нужно меньше всего новых растений
  // (соседи прошлых мест идут в счёт). Отжиг дальше только улучшает найденное. Соседи 2×2 и 3×3 так не ставятся.
  if (!o.start && types.every(t => sizeOf(muts, t) === 1)) {
    const taken = new Uint8Array(N2); // клетки набранных мест: соседей сюда не ставим
    let used = 0, got = 0;
    for (;;) {
      if (o.maxSpots != null && got >= o.maxSpots) break; // нужно только столько мест
      sync();
      let pick = null;
      for (let y = 0; y + s <= n; y++) for (let x = 0; x + s <= n; x++) {
        if (!openAt(o.open, n, x, y, s)) continue;
        const cnt = ring(view, n, x, y, s);
        if (!cnt) continue;
        let over = false; for (let dy = 0; dy < s && !over; dy++) for (let dx = 0; dx < s; dx++) if (taken[(y + dy) * n + x + dx]) { over = true; break; }
        if (over) continue;
        const lack = m.inputs.map(q => [q.id, Math.max(0, q.cells - (cnt[q.id] || 0))]).filter(q => q[1]);
        const sum = lack.reduce((a, q) => a + q[1], 0);
        if (!sum || (pick && sum >= pick.sum) || (o.maxUsed != null && used + sum > o.maxUsed)) continue;
        const room = [];
        for (let yy = y - 1; yy <= y + s; yy++) for (let xx = x - 1; xx <= x + s; xx++) {
          if (yy < 0 || xx < 0 || yy >= n || xx >= n || (yy >= y && yy < y + s && xx >= x && xx < x + s)) continue;
          const i = yy * n + xx;
          if (free[i] && !base[i] && !grid[i] && !taken[i]) room.push(i);
        }
        if (room.length >= sum) pick = { x, y, lack, room, sum };
      }
      if (!pick) break;
      for (const [id, k] of pick.lack) for (let q = 0; q < k; q++) { const i = pick.room.shift(); place(id, i % n, (i - (i % n)) / n); used++; }
      for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) taken[(pick.y + dy) * n + pick.x + dx] = 1;
      got++;
    }
  }
  let cur = score(), best = cur, bestGrid = Int32Array.from(grid), bestPlants = plants.map(p => p && [...p]);
  const iters = o.iters ?? 4000;
  for (let it = 0; it < iters; it++) {
    if (plants.length > 3000) compact();
    const T = 500 * (1 - it / iters) + 1;
    const pg = Int32Array.from(grid), pp = plants.map(p => p && [...p]);
    const x = Math.floor(rnd() * n), y = Math.floor(rnd() * n), i = y * n + x, pick = Math.floor(rnd() * (types.length + 1));
    if (!free[i] || base[i]) continue;
    const k = grid[i];
    if (pick === types.length) { if (!k) continue; remove(k); }
    else if ((k && plants[k][0] === types[pick]) || !place(types[pick], x, y)) { grid = pg; plants = pp; continue; }
    if (o.maxUsed != null) { // сверх доли: вместе с посадкой убираем другое растение
      const occ = []; for (let q = 0; q < N2; q++) if (grid[q] && grid[q] !== grid[i]) occ.push(q);
      let u = occ.length + 1, guard = 0;
      while (u > o.maxUsed && occ.length && guard++ < 4) { const q = occ.splice(Math.floor(rnd() * occ.length), 1)[0]; if (grid[q]) { remove(grid[q]); u = 0; for (let z = 0; z < N2; z++) if (grid[z]) u++; } }
      if (u > o.maxUsed) { grid = pg; plants = pp; continue; }
    }
    const sc = score();
    if (sc >= cur || rnd() < Math.exp((sc - cur) / T)) { cur = sc; if (sc > best) { best = sc; bestGrid = Int32Array.from(grid); bestPlants = plants.map(p => p && [...p]); } }
    else { grid = pg; plants = pp; }
  }
  return Array.from(bestGrid, (k, i) => base[i] || (k ? bestPlants[k][0] : null));
}

/**
 * Подбор под список целей на открытых клетках: клетки делятся между целями поровну, соседи прошлых целей остаются.
 * @returns {{ cells: (string|null)[], targets: { id, spots: number[][] }[] }}
 */
export function planGrid(targetIds, muts, { n = SIZE, open = null, best = {}, iters = 15000, seed = 7 } = {}) {
  const N2 = n * n;
  const ids = targetIds.filter(id => muts[id]?.inputs?.length).slice(0, 4);
  const openIdx = []; for (let i = 0; i < N2; i++) if (!open || open[i]) openIdx.push(i);
  let cells = new Array(N2).fill(null);
  const reserved = new Uint8Array(N2); // места под уже подобранные цели: не занимать
  // сначала цели, которым нужно больше соседей: им труднее найти место
  const order = [...ids].sort((a, b) => need(muts[b]) - need(muts[a]));
  order.forEach((id, j) => {
    const m = muts[id];
    const free = new Uint8Array(N2); let left = 0;
    for (const i of openIdx) if (!reserved[i] && !cells[i]) { free[i] = 1; left++; }
    // последней цели — всё, что осталось; остальным — равная доля клеток под соседей
    const maxUsed = j === order.length - 1 ? undefined : Math.max(need(m), Math.floor(left / (order.length - j)));
    const o = { n, cells, free, open: open || undefined, iters, seed: seed + j, maxUsed };
    let next = planOne(m, muts, o);
    // одна цель: пробуем ещё и от готовой лучшей посадки, обрезанной по открытым клеткам, и берём, где мест больше
    if (order.length === 1 && best[id]) { const alt = planOne(m, muts, { ...o, start: best[id] }); if (spots(alt, m, { n, open }).length > spots(next, m, { n, open }).length) next = alt; }
    cells = next;
    const s = m.size || 1;
    for (const [x, y] of spots(cells, m, { n, open })) for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) reserved[(y + dy) * n + x + dx] = 1;
  });
  return { cells, targets: ids.map(id => ({ id, spots: spots(cells, muts[id], { n, open }) })) };
}

/**
 * Убрать из посадки лишнее: растения, без которых мест у целей не меньше, чем нужно.
 * @param {(string|null)[]} cells
 * @param {string[]} targetIds цели посадки
 * @param {{ n?, open?: Uint8Array, want?: number }} o want — сколько мест нужно первой цели (по умолчанию — сколько есть)
 * @returns {(string|null)[]} новая посадка
 */
export function prune(cells, targetIds, muts, { n = SIZE, open = null, want = null } = {}) {
  const c = [...cells];
  const ms = targetIds.map(id => muts[id]).filter(m => m?.inputs?.length);
  const count = m => spots(c, m, { n, open }).length;
  const floor = ms.map((m, k) => (k === 0 && want != null ? Math.min(want, count(m)) : count(m)));
  // несколько проходов: убранное растение может открыть новое место и сделать ненужным ещё одно
  for (let pass = 0, changed = true; changed && pass < 6; pass++) {
    changed = false;
    const done = new Uint8Array(n * n);
    for (let i = n * n - 1; i >= 0; i--) {
      const t = c[i];
      if (!t || done[i]) continue;
      // блок большого растения: идём с конца, поэтому i — его правый нижний угол
      const sz = sizeOf(muts, t), x = i % n, y = (i - x) / n, idx = [];
      for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) { const k = (y - dy) * n + x - dx; if (x - dx >= 0 && y - dy >= 0 && c[k] === t && !done[k]) idx.push(k); }
      for (const k of idx) { c[k] = null; done[k] = 1; }
      if (ms.some((m, k) => count(m) < floor[k])) for (const k of idx) c[k] = t; else changed = true;
    }
  }
  return c;
}
