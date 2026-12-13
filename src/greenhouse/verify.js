// Независимая проверка готовой посадки по правилам мутаций: ею тесты ловят схемы, которые в игре не сработают.
// Считает соседей заново, не через spots() из grid.js.
import { SIZE } from './grid.js';

/**
 * @param {(string|null)[]} cells клетки по строкам
 * @param {string[]} targets цели посадки
 * @param {Record<string, object>} byId мутации ({ inputs: [{ id, cells }], size })
 * @param {{ open?: number[], claimed?: Record<string, number> }} o open — открытые клетки; claimed — сколько мест обещано цели
 * @returns {string[]} ошибки вида «код: подробности»; пусто — посадка честная
 */
export function verifyLayout(cells, targets, byId, { open = null, claimed = null } = {}) {
  const n = SIZE, err = [];
  const op = open ? new Set(open) : null;
  const at = (x, y) => (x < 0 || y < 0 || x >= n || y >= n ? undefined : cells[y * n + x]);
  // 1. посажено только на открытых клетках
  cells.forEach((t, i) => { if (t && op && !op.has(i)) err.push(`closed: ${t} на закрытой клетке ${i}`); });
  // 2. большие растения стоят целыми блоками без наложений
  const owner = new Array(n * n).fill(-1);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const t = at(x, y), i = y * n + x;
    if (!t || owner[i] >= 0) continue;
    const s = byId[t]?.size || 1;
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
      if (at(x + dx, y + dy) !== t || owner[(y + dy) * n + x + dx] >= 0) { err.push(`block: ${t} ${s}×${s} у клетки ${i} стоит не целым блоком`); dx = dy = s; }
      else owner[(y + dy) * n + x + dx] = i;
    }
  }
  // 3. места целей: пустое открытое место s×s, вокруг нужное число клеток каждого соседа
  const useful = new Set();
  const total = {};
  for (const id of targets) {
    const m = byId[id];
    if (!m?.inputs?.length) { err.push(`target: ${id} не растёт от соседей`); continue; }
    const s = m.size || 1, taken = new Set();
    let count = 0;
    for (let y = 0; y + s <= n; y++) for (let x = 0; x + s <= n; x++) {
      let free = true;
      for (let dy = 0; dy < s && free; dy++) for (let dx = 0; dx < s; dx++) { const i = (y + dy) * n + x + dx; if (cells[i] || taken.has(i) || (op && !op.has(i))) { free = false; break; } }
      if (!free) continue;
      const cnt = {}, around = [];
      for (let yy = y - 1; yy <= y + s; yy++) for (let xx = x - 1; xx <= x + s; xx++) {
        if (yy >= y && yy < y + s && xx >= x && xx < x + s) continue;
        const t = at(xx, yy);
        if (t) { cnt[t] = (cnt[t] || 0) + 1; around.push(yy * n + xx); }
      }
      if (!m.inputs.every(q => (cnt[q.id] || 0) >= q.cells)) continue;
      count++;
      for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) taken.add((y + dy) * n + x + dx);
      for (const i of around) if (m.inputs.some(q => q.id === cells[i])) useful.add(owner[i]);
    }
    total[id] = count;
    if (claimed && claimed[id] != null && claimed[id] !== count) err.push(`count: ${id} обещано мест ${claimed[id]}, по правилам ${count}`);
  }
  // 4. лишние растения: не сосед ни одному месту цели (или вид, который цели не нужен)
  const need = new Set(targets.flatMap(id => (byId[id]?.inputs || []).map(q => q.id)));
  const junk = {};
  cells.forEach((t, i) => { if (t && owner[i] === i && (!need.has(t) || !useful.has(i))) junk[t] = (junk[t] || 0) + 1; });
  for (const [t, c] of Object.entries(junk)) err.push(`junk: ${c}× ${t} ни одному месту цели не помогает`);
  // 5. посадка есть, а мест нет
  if (cells.some(Boolean) && targets.every(id => !total[id])) err.push('empty: растения посажены, но цель не вырастет нигде');
  return err;
}
