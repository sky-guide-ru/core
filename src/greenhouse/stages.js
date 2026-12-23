// Путь до цели по этапам: на каждом этапе своя посадка на открытых клетках, урожай этапа идёт соседями в следующий.
// Допущения (в игре не проверено): за сбор мутация даёт 1 предмет; собранную мутацию можно посадить соседом;
// соседи прошлого этапа доживают до конца следующего (вики: запас 6–10 мутаций до увядания).
import { greenhouseData, CONDITION } from './data.js';
import { planOne, prune, spots, SIZE } from './grid.js';
import { greenhousePlan, readOpen, cellsShort, asMap } from './view.js';

const CELLS = SIZE * SIZE;

// Сколько растений каждого вида стоит в клетках: большое растение занимает блок и считается один раз
function plantsIn(cells, byId) {
  const out = {}, seen = new Set();
  cells.forEach((t, i) => {
    if (!t || seen.has(i)) return;
    const sz = byId[t]?.size || 1;
    for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) seen.add(i + dy * SIZE + dx);
    out[t] = (out[t] || 0) + 1;
  });
  return out;
}

/**
 * Этапы до цели.
 * @param {{ catalog: object, target: string, open?: number[], stock?: Record<string, number>, full?: boolean }} o
 *   stock — сколько каких мутаций уже есть у игрока (Sacks): такие этапы пропускаются;
 *   full — последний этап засаживает целью всю сетку (ферма), иначе цель нужна 1 раз
 * @returns {null | { target, stages: object[], assumptions: string[] }}
 */
export function greenhouseStages({ catalog, target, open, stock = {}, full = false }) {
  const data = greenhouseData(catalog);
  const T = data?.byId[target];
  if (!T) return null;
  const op = readOpen(open);
  const name = id => data.byId[id]?.name || data.plants.find(p => p.id === id)?.name || id;
  const have = id => Math.max(0, Math.floor(Number(stock?.[id]) || 0));

  // кто нужен до цели, от цели вниз: ступень соседа всегда ниже, поэтому идём по убыванию ступени
  const reach = new Set();
  const walk = id => { const m = data.byId[id]; if (!m || reach.has(id)) return; reach.add(id); for (const x of [...m.inputs.map(i => i.id), ...(m.madeFrom || [])]) walk(x); };
  walk(target);
  const order = [...reach].map(id => data.byId[id]).sort((a, b) => b.tier - a.tier);
  const need = { [target]: 1 };
  const stages = [];
  for (const m of order) {
    const want = need[m.id] || 0;
    if (!want) continue;
    const got = m.id === target ? 0 : have(m.id);
    const base = { id: m.id, name: m.name, rarity: m.rarity, need: want, have: got, surface: m.surface, growth: m.stages, chance: m.chance, size: m.size };
    if (got >= want) { stages.push({ ...base, skip: true }); continue; }
    const left = want - got;
    if (!m.inputs.length) {
      // без соседей: особое условие (Shellfruit и т. п.) — схемы нет, только что нужно
      // Shellfruit (справочник, madeFrom): одна Turtlellini — одна Shellfruit; взрыв Blastberry задевает до 8 Turtlellini вокруг.
      // Сколько Blastberry нужно на взрыв, вики не решила (1 или 2) — берём 2, чтобы не обещать меньше, и говорим об этом
      const made = m.made;
      const counts = made ? Object.fromEntries(made.inputs.map(i => [i.id, i.id === made.per ? left : Math.ceil(left / (made.max || 1)) * i.count])) : {};
      for (const x of m.madeFrom || []) need[x] = Math.max(need[x] || 0, counts[x] || 1);
      stages.push({ ...base, condition: CONDITION[m.condition] || m.condition || null, plants: (m.madeFrom || []).map(id => ({ id, name: name(id), count: counts[id] || 1, mutation: !!data.byId[id] })), cells: null, spots: 0,
        ...(made?.withCount?.confidence === 'conflict' ? { unsure: [made.withCount.text] } : {}) });
      continue;
    }
    const fromCrops = m.inputs.every(q => !data.byId[q.id]);
    const small = m.inputs.every(q => (data.byId[q.id]?.size || 1) === 1);
    const chance = Math.max(0.05, (m.chance || 25) / 100);
    // из культур семена дёшевы: мест с запасом, чтобы нужное число появилось примерно за цикл;
    // из мутаций — ровно столько мест, сколько нужно: каждого соседа ещё выращивать
    const wantSpots = fromCrops ? Math.max(4, Math.ceil(left / chance)) : left;
    let cells;
    if (m.id === target && full) cells = readCellsMap(greenhousePlan({ catalog, targets: [m.id], open }).cells);
    // соседей сажаем только на открытые клетки (free), лишнее после набора мест убираем
    else if (small) cells = prune(planOne(m, data.byId, { open: op || undefined, free: op || undefined, iters: 0, maxSpots: wantSpots }), [m.id], data.byId, { open: op });
    else cells = prune(readCellsMap(greenhousePlan({ catalog, targets: [m.id], open, iters: 3000 }).cells), [m.id], data.byId, { open: op, want: wantSpots });
    const sp = spots(cells, m, { open: op }).length;
    // окно сбора (справочник): Magic Jellybean собирают с 12-й стадии, каждые 12 стадий — ещё одна штука с растения
    const h = m.mechanics?.harvest;
    const perPlant = h?.every && sp ? Math.min(h.max || 1, Math.ceil(left / sp)) : 1;
    const grow = h?.every ? perPlant * h.every : m.stages || 0;
    const cnt = plantsIn(cells, data.byId);
    for (const [id, c] of Object.entries(cnt)) if (data.byId[id]) need[id] = Math.max(need[id] || 0, c);
    // кто ещё может появиться в местах цели: тем же соседям подходит другая мутация, и часть мест достанется ей
    const mine = spots(cells, m, { open: op });
    const rivals = m.size > 1 ? [] : Object.values(data.byId).filter(o => o.id !== m.id && o.size === 1 && o.inputs.length
      && spots(cells, o, { open: op }).some(p => mine.some(q => q[0] === p[0] && q[1] === p[1]))).map(o => ({ id: o.id, name: o.name }));
    stages.push({
      ...base, cells: asMap(cells), spots: sp, used: cells.filter(Boolean).length, rivals,
      plants: Object.entries(cnt).map(([id, count]) => ({ id, name: name(id), count, mutation: !!data.byId[id] })).sort((a, b) => b.mutation - a.mutation || b.count - a.count),
      // в среднем: ожидание появления нужного числа + рост
      cycles: sp ? Math.ceil(left / (sp * perPlant * chance)) + grow : null, growth: grow,
      // что игроку знать на этом этапе: уничтожение соседей, заходы, требования к сбору (справочник, mechanics)
      rules: mechanicsNotes(m.mechanics),
      vinesShort: sp ? 0 : small ? cellsShort(m, op) : null,
    });
  }
  stages.reverse();
  // чего нужно больше, чем успели посчитать выше по цепочке, быть не может: need соседа известен до его этапа
  for (const s of stages) s.need = need[s.id] || s.need;
  return {
    target, full: !!full, open: op ? op.reduce((a, b) => a + b, 0) : CELLS,
    stages: stages.map((s, i) => ({ n: i + 1, ...s })),
    seeds: seedTotals(stages, data, name),
  };
}

/** Тексты особых правил мутации для подсказки на этапе: уничтожение, заходы игрока, требования к сбору, опасности */
export function mechanicsNotes(mech) {
  if (!mech) return [];
  return [...(mech.destroys || []), ...(mech.visits || []), ...(mech.requires || []), ...(mech.harvest?.text ? [mech.harvest] : []), ...(mech.hazards || [])].map(x => x.text).filter(Boolean);
}

function readCellsMap(map) { const c = new Array(CELLS).fill(null); for (const [k, v] of Object.entries(map || {})) c[Number(k)] = v; return c; }
// Семена и обычные культуры на весь путь: наибольшее число на одном этапе (между этапами их пересаживают)
function seedTotals(stages, data, name) {
  const out = {};
  for (const s of stages) for (const p of s.plants || []) if (!p.mutation) out[p.id] = Math.max(out[p.id] || 0, p.count);
  return Object.entries(out).map(([id, count]) => ({ id, name: name(id), count })).sort((a, b) => b.count - a.count);
}
