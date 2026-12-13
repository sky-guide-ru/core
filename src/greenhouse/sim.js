// Песочница Greenhouse: прогон посадки по циклам роста. На сайте её нет (решение владельца 13.12.2026) — это проверка схем
// для тестов и разборов: вырастет ли цель на предложенной посадке и кто занимает её места. Модель по вики (факты — catalog/data/greenhouse-facts.json).
// Что взято с вики: стадии роста, шанс появления за цикл, правило соседей, запас мутаций и таймеры увядания, Lonelily.
// Допущения (в игре не проверено):
//   1) сосед считается, только когда дорос;  2) если на место подходят несколько мутаций — выбор по весу, потом бросок шанса;
//   3) запас убывает у каждого растения нужного вида вокруг места;  4) полив сделан;  5) за сбор 1 предмет.
// Не считается: эффекты растений, Godseed, Jerryflower, Shellfruit, особые свойства Devourer и других (вики их механику не описывает).
import { SIZE } from './grid.js';
import { GROWTH, DECAY, SPREADS, growthCycleHours } from './profit.js';

const DEAD = 'DEAD_PLANT';
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/**
 * @param {object} data greenhouseData(catalog)
 * @param {{ cells: (string|null)[], open?: Uint8Array|null, cycles?: number, seed?: number, harvest?: boolean, speed?: number, unique?: number, frames?: boolean }} o
 *   harvest — выросшие сами мутации собираются, как только дозреют (место освобождается)
 * @returns {{ cycleHours, frames: object[], harvested: Record<string, number>, spawned: Record<string, number>, first: Record<string, number> }}
 */
export function simulate(data, o) {
  const n = SIZE, N2 = n * n, rnd = rng(o.seed || 7);
  const byId = data.byId, open = o.open || null;
  const cycles = Math.max(1, Math.min(240, Math.round(o.cycles || 30)));
  const sizeOf = id => byId[id]?.size || 1;
  const stagesOf = id => (byId[id] ? byId[id].stages || 0 : GROWTH[id] || 0);
  const valueOf = id => (byId[id] ? byId[id].spreads ?? SPREADS.fallback : SPREADS.crop);
  const lifeOf = id => { const d = DECAY.lifespanDays[id]; return d === null ? Infinity : (d ?? 3) * 24; };
  // растения: plant[k] = { id, x, y, s, age, value, life, wild }; grid[i] — номер растения или 0
  const plants = [null], grid = new Int32Array(N2);
  const put = (id, x, y, wild) => {
    const s = sizeOf(id);
    if (x + s > n || y + s > n) return 0;
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) { const i = (y + dy) * n + x + dx; if (grid[i] || (open && !open[i])) return 0; }
    plants.push({ id, x, y, s, age: 0, value: valueOf(id), life: lifeOf(id), wild: !!wild });
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) grid[(y + dy) * n + x + dx] = plants.length - 1;
    return plants.length - 1;
  };
  const drop = k => { const p = plants[k]; for (let dy = 0; dy < p.s; dy++) for (let dx = 0; dx < p.s; dx++) grid[(p.y + dy) * n + p.x + dx] = 0; plants[k] = null; };
  // начальная посадка: большие растения стоят блоком, берём по левому верхнему углу
  const src = o.cells || [];
  for (let i = 0; i < N2; i++) { const id = src[i]; if (id && !grid[i]) put(id, i % n, (i - (i % n)) / n, false); }
  const ripe = p => p.age >= stagesOf(p.id);
  const muts = data.mutations.filter(m => m.inputs.length);
  const lonely = byId.LONELILY && !byId.LONELILY.inputs.length ? byId.LONELILY : null;
  const T = growthCycleHours({ speed: o.speed || 0, unique: o.unique || 0 });
  const harvested = {}, spawned = {}, first = {}, frames = [];
  const snap = (c, events) => {
    if (o.frames === false) return;
    const cells = {}, young = {};
    for (let i = 0; i < N2; i++) { const p = plants[grid[i]]; if (!p) continue; cells[i] = p.id; const st = stagesOf(p.id); if (p.age < st) young[i] = [p.age, st]; }
    frames.push({ cycle: c, hours: Math.round(c * T * 10) / 10, cells, young, wild: plants.filter(p => p?.wild).map(p => p.y * n + p.x), events, harvested: { ...harvested } });
  };
  snap(0, []);
  for (let c = 1; c <= cycles; c++) {
    const events = [];
    // 1. рост
    for (const p of plants) if (p && !ripe(p)) p.age++;
    // 2. сбор созревших мутаций, выросших самих
    if (o.harvest !== false) plants.forEach((p, k) => { if (p && p.wild && ripe(p) && p.age > stagesOf(p.id)) { harvested[p.id] = (harvested[p.id] || 0) + 1; events.push({ t: 'harvest', id: p.id, i: p.y * n + p.x }); drop(k); } else if (p && p.wild && ripe(p)) p.age++; });
    // 3. появление: кандидаты на каждое пустое место
    const cand = new Map(); // ключ место → [{ m, around }]
    const ringOf = (x, y, s) => { const cnt = {}, who = []; let any = 0; for (let yy = y - 1; yy <= y + s; yy++) for (let xx = x - 1; xx <= x + s; xx++) { if (yy < 0 || xx < 0 || yy >= n || xx >= n || (yy >= y && yy < y + s && xx >= x && xx < x + s)) continue; const k = grid[yy * n + xx]; if (!k) continue; any++; const p = plants[k]; if (!ripe(p)) continue; cnt[p.id] = (cnt[p.id] || 0) + 1; who.push(k); } return { cnt, who, any }; };
    const free = (x, y, s) => { for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) { const i = (y + dy) * n + x + dx; if (grid[i] || (open && !open[i])) return false; } return true; };
    for (const m of muts) { const s = m.size || 1; for (let y = 0; y + s <= n; y++) for (let x = 0; x + s <= n; x++) { if (!free(x, y, s)) continue; const r = ringOf(x, y, s); if (m.inputs.every(q => (r.cnt[q.id] || 0) >= q.cells)) { const key = y * n + x; if (!cand.has(key)) cand.set(key, []); cand.get(key).push({ m, who: r.who }); } } }
    if (lonely) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (!free(x, y, 1) || cand.has(y * n + x)) continue; if (ringOf(x, y, 1).any === 0) cand.set(y * n + x, [{ m: lonely, who: [] }]); }
    const keys = [...cand.keys()];
    for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [keys[i], keys[j]] = [keys[j], keys[i]]; }
    for (const key of keys) {
      const list = cand.get(key), x = key % n, y = (key - x) / n;
      const total = list.reduce((a, c2) => a + (c2.m.chance || 25), 0);
      let roll = rnd() * total, pick = list[0];
      for (const c2 of list) { roll -= c2.m.chance || 25; if (roll <= 0) { pick = c2; break; } }
      const m = pick.m, s = m.size || 1;
      if (!free(x, y, s)) continue; // место уже заняла мутация, появившаяся в этом же цикле
      if (rnd() >= (m.chance || 25) / 100) continue;
      if (m === lonely && ringOf(x, y, 1).any) continue;
      put(m.id, x, y, true);
      spawned[m.id] = (spawned[m.id] || 0) + 1;
      if (first[m.id] == null) first[m.id] = c;
      events.push({ t: 'spawn', id: m.id, i: key });
      const need = new Set(m.inputs.map(q => q.id));
      for (const k of new Set(pick.who)) { const p = plants[k]; if (p && need.has(p.id)) p.value--; }
    }
    // 4. увядание: общий запас у одинаковых растений
    const pool = {};
    for (const p of plants) if (p) pool[p.id] = (pool[p.id] || 0) + p.value;
    plants.forEach((p, k) => {
      if (!p || p.life === Infinity) return;
      p.life -= T;
      if (p.life > 0) return;
      if (p.id === DEAD) { events.push({ t: 'gone', id: DEAD, i: p.y * n + p.x }); drop(k); return; }
      if (pool[p.id] > 0 || !ripe(p)) { p.life = DECAY.timerHours; return; }
      const at = [p.x, p.y, p.s, p.id];
      drop(k);
      events.push({ t: 'decay', id: at[3], i: at[1] * n + at[0] });
      for (let dy = 0; dy < at[2]; dy++) for (let dx = 0; dx < at[2]; dx++) { const q = put(DEAD, at[0] + dx, at[1] + dy, false); if (q) { plants[q].age = 0; plants[q].life = DECAY.deadPlantTimerHours; } }
    });
    snap(c, events);
  }
  return { cycleHours: T, cycles, frames, harvested, spawned, first };
}

/** Среднее по многим прогонам: сколько собрано, как часто и когда впервые появляется каждая мутация */
export function simulateMany(data, o, runs = 40) {
  const sum = {}, seen = {}, firsts = {};
  for (let r = 0; r < runs; r++) {
    const res = simulate(data, { ...o, seed: (o.seed || 7) * 1000 + r * 7919 + 1, frames: false });
    for (const id of Object.keys(res.spawned)) {
      sum[id] = (sum[id] || 0) + (res.harvested[id] || 0);
      seen[id] = (seen[id] || 0) + 1;
      (firsts[id] ||= []).push(res.first[id]);
    }
  }
  return Object.keys(seen).map(id => { const f = firsts[id].sort((a, b) => a - b); return { id, name: data.byId[id]?.name || id, perRun: Math.round(sum[id] / runs * 10) / 10, share: Math.round(seen[id] / runs * 100), firstCycle: f[Math.floor(f.length / 2)] }; }).sort((a, b) => b.perRun - a.perRun || b.share - a.share);
}
