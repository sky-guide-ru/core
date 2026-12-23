// Калькулятор «Подобрать вещи» в окне способа заработка: игрок меняет вещи по слотам (бур, двигатель, камни, Reforge,
// Equipment, питомец, узлы HotM, броня фарма, Magic Find) и видит доход с этим набором, разницу и цену покупок.
// Варианты — те же шаги, что «Как поднять доход» (method-upgrades.js), с промежуточными (all: true), сгруппированные по slot.
// Доход — тот же def.compute способа: статы вариантов прибавляются к статам профиля (patch), считаем заново.
import { methodCandidates, mergePatch } from './method-upgrades.js';
import { GEM_STRENGTH } from './methods/mining.js';
import { gemStatsOn, withSwaps } from './activity-stats.js';
import { methodMf } from '../calc/magic-find.js';

const GROUP_ORDER = ['Темп', 'Инструмент', 'Броня', 'Камни', 'Equipment', 'Питомец', 'HotM', 'Magic Find'];

/**
 * Слоты набора: в каждом нулевой вариант — нынешняя вещь, дальше замены.
 * @returns {Array<{ id, group, label, cur, curItem, options: Array<{ title, item, why, need, cost, free, guide, patch }> }>}
 */
export function loadoutSlots(def, member, ctx, opts, computed, sh, base = {}) {
  const cands = methodCandidates(def, member, ctx, opts, computed, sh, base, true);
  const slots = new Map();
  for (const c of cands) {
    if (!c.slot) continue;
    let s = slots.get(c.slot.id);
    if (!s) {
      s = { id: c.slot.id, group: c.slot.group, label: c.slot.label, cur: c.slot.cur, curItem: c.slot.curItem || null, pace: !!c.slot.pace, options: [] };
      slots.set(c.slot.id, s);
    }
    if (s.options.some(o => o.title === c.title)) continue;
    const { slot, ...opt } = c;
    s.options.push(opt);
  }
  const rank = g => { const i = GROUP_ORDER.indexOf(g); return i < 0 ? 99 : i; };
  return [...slots.values()].sort((a, b) => rank(a.group) - rank(b.group));
}

/** Разбор ?pick=drill:1,pet:2 → { drill: 1, pet: 2 }; неизвестные слоты и номера отбрасываются. */
export function parsePicks(str, slots) {
  const out = {};
  for (const part of String(str || '').split(',')) {
    const [id, n] = part.split(':');
    const s = slots.find(x => x.id === id);
    const i = Math.round(Number(n));
    if (s && i >= 1 && i <= s.options.length) out[id] = i;
  }
  return out;
}

/**
 * Доход и цена набора. picks: { слот: номер варианта } (0 или нет — своя вещь).
 * k — множитель мэра (как у «Сейчас» в окне способа).
 */
export function loadoutQuote(def, member, ctx, opts, computed, slots, picks = {}, { base = {}, k = 1 } = {}) {
  const memo = new Map();
  const patchesOf = ch => slots.map(s => (ch[s.id] ? s.options[ch[s.id] - 1].patch : null)).filter(Boolean);
  const run = ch => {
    const o = mergePatch(opts, patchesOf(ch), base);
    const key = JSON.stringify([o.gemExtra || null, o.magicFind ?? null, o.farmingFortune ?? null, o.gemUptime ?? null, o.gemPerks || null, o.gemGear || null]);
    if (!memo.has(key)) {
      let v = 0;
      try { v = (def.compute(ctx, member, o)?.coinsPerHour || 0) * k; } catch { v = 0; }
      memo.set(key, v);
    }
    return memo.get(key);
  };
  const costOf = ch => slots.reduce((a, s) => a + (ch[s.id] ? s.options[ch[s.id] - 1].cost || 0 : 0), 0);
  const unpriced = ch => slots.some(s => ch[s.id] && s.options[ch[s.id] - 1].cost == null && !s.options[ch[s.id] - 1].free);
  const now = run({});
  const income = run(picks);
  // Лучшее: по каждому слоту — вариант с наибольшим доходом при остальных выбранных; два прохода, прибавка меньше 0,1% не в счёт
  const best = {};
  for (let pass = 0; pass < 2; pass++) {
    for (const s of slots) {
      if (s.pace) continue; // темп — оценка игрока, не покупка
      let bi = best[s.id] || 0; let bv = run({ ...best, [s.id]: 0 });
      s.options.forEach((_, i) => { const v = run({ ...best, [s.id]: i + 1 }); if (v > bv * 1.001) { bv = v; bi = i + 1; } });
      if (bi) best[s.id] = bi; else delete best[s.id];
    }
  }
  // Лишнее из лучшего: вещь, без которой доход тот же (скорость уже упёрлась в тики), не покупаем
  for (const id of Object.keys(best)) {
    const without = { ...best }; delete without[id];
    if (run(without) * 1.001 >= run(best)) delete best[id];
  }
  const view = slots.map(s => ({
    id: s.id, group: s.group, label: s.label, cur: s.cur, curItem: s.curItem, pace: s.pace, pick: picks[s.id] || 0,
    // gain — доход с этим вариантом в слоте минус доход набора (остальные слоты как выбраны)
    options: s.options.map((o, i) => {
      const { patch, ...rest } = o;
      return { ...rest, gainPerHour: Math.round(run({ ...picks, [s.id]: i + 1 }) - income) };
    }),
    ownGainPerHour: Math.round(run({ ...picks, [s.id]: 0 }) - income),
  }));
  const cost = costOf(picks);
  const out = {
    now: Math.round(now), income: Math.round(income), cost, unpriced: unpriced(picks),
    paybackHours: cost && income > now ? Math.round(cost / (income - now)) : null,
    best, bestIncome: Math.round(run(best)), bestCost: costOf(best),
    slots: view, stats: loadoutStats(def, computed, mergePatch(opts, patchesOf(picks), base), opts, base, member),
  };
  const tick = gemTicks(computed, mergePatch(opts, patchesOf(picks), base));
  if (tick) out.tick = tick;
  return out;
}

// Статы на лучшем геме с вещами набора и их бонусами
const gemOn = (computed, o) => gemStatsOn(withSwaps(computed.gemStats, o), { zone: computed.gemZone, gem: computed.bestGem }, o.gemExtra);

// Статы, которые входят в расчёт способа: сейчас и с набором
function loadoutStats(def, computed, o, opts, base, member) {
  const st = computed?.gemStats;
  if (st) {
    const [a, b] = [opts, o].map(x => gemOn(computed, x));
    return [
      { key: 'speed', label: 'Mining Speed', now: Math.round(a.speed), value: Math.round(b.speed) },
      { key: 'fortune', label: 'Mining Fortune', now: Math.round(a.fortune), value: Math.round(b.fortune) },
      { key: 'pristine', label: 'Pristine', now: Math.round(a.pristine * 10) / 10, value: Math.round(b.pristine * 10) / 10 },
    ];
  }
  if (def.id === 'farming') {
    const was = Number(opts.farmingFortune ?? base.farmingFortune) || 0;
    return [{ key: 'ff', label: 'Farming Fortune', now: Math.round(was), value: Math.round(Number(o.farmingFortune ?? was)) }];
  }
  if (opts.magicFind != null) return [{ key: 'mf', label: 'Magic Find', now: Math.round(methodMf(def.id, member, opts.magicFind, opts.perks)), value: Math.round(methodMf(def.id, member, o.magicFind ?? opts.magicFind, opts.perks)) }];
  return [];
}

// Тики на блок лучшего гема: сколько Mining Speed не хватает до следующего тика (меньшая прибавка скорости дохода не даёт)
function gemTicks(computed, o) {
  const st = computed?.gemStats;
  const strength = GEM_STRENGTH[computed?.bestGem];
  if (!st || !strength) return null;
  const { speed, only } = gemOn(computed, o);
  const t = sp => Math.max(4, Math.round(30 * strength / Math.max(1, sp)));
  const ticks = t(speed);
  const boostTicks = st.boost ? t((speed - only) * (1 + st.boost / 100) + only) : null;
  // round(x) ≤ ticks−1 ⇔ x < ticks−0,5 ⇔ speed > 30·strength / (ticks−0,5)
  const needSpeed = ticks > 4 ? Math.max(1, Math.floor(30 * strength / (ticks - 0.5)) + 1 - Math.round(speed)) : 0;
  return { gem: computed.bestGem, ticks, boostTicks, needSpeed };
}
