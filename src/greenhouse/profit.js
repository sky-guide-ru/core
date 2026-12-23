// Прибыль мутаций Greenhouse. Формулы — вики, страница Greenhouse (сверено 06.12.2026):
// цикл роста 4 часа и его ускорение, урожай от Farming Fortune, шанс Ethereal Vine по редкости, увядание соседей.
import fs from 'node:fs';

export const VINE = 'ETHEREAL_VINE';
// Шанс Ethereal Vine по редкости и запас соседей до увядания — факты справочника (catalog/data/greenhouse-facts.json)
const FACTS = JSON.parse(fs.readFileSync(new URL('../catalog/data/greenhouse-facts.json', import.meta.url), 'utf8'));
const { note: _n, ...VINE_BY_RARITY } = FACTS.vineChance;
export const VINE_CHANCE = VINE_BY_RARITY;
const CROP_SPREADS = FACTS.spreads.crop, DEFAULT_SPREADS = FACTS.spreads.default;
export const START = FACTS.startCells.cells;
// рост, увядание и правила появления для песочницы (sim.js)
export const GROWTH = FACTS.growth.stages, DECAY = FACTS.decay, SPREADS = { crop: CROP_SPREADS, fallback: DEFAULT_SPREADS };

/** Длина цикла роста в часах: Growth Speed 5% за уровень (9-й — 50%), Unique Crops 2,5% за вид до 10 */
export function growthCycleHours({ speed = 0, unique = 0 } = {}) {
  const d = Math.max(0, Math.min(9, Number(speed) || 0)), u = Math.max(0, Math.min(10, Number(unique) || 0));
  return 4 / (1 + (d >= 9 ? 0.5 : 0.05 * d) + 0.025 * u);
}

/** Среднее число Chloronite за сбор по Mining Fortune: ступени [от, база, ширина] из справочника (формула разработчика, вики Chloronite) */
export function chloroniteCount(steps, mf) {
  let out = 0;
  for (const [from, base, width] of steps) if (mf >= from) out = width ? base + (mf - from) / width : base;
  return out;
}

/**
 * Прибыль одной клетки под каждую мутацию.
 * @param {object} data greenhouseData()
 * @param {{ price: (id: string) => number, cost?: (id: string) => number, ff?: number, mf?: number, speed?: number, yieldLvl?: number, unique?: number }} o
 *   price — цена продажи предмета (0, если не продаётся); ff — Farming Fortune игрока; mf — Mining Fortune (для Chloronite)
 * @returns {object[]} строки по убыванию монет в час с клетки
 */
export function profitRows(data, o) {
  const price = id => Math.max(0, Number(o.price(id)) || 0);
  const cost = id => (o.cost ? Math.max(0, Number(o.cost(id)) || 0) : price(id)); // соседей покупают: цена покупки, если её дали
  const ff = Math.max(0, Number(o.ff) || 0), unique = Math.max(0, Math.min(10, Number(o.unique) || 0));
  const cycle = growthCycleHours(o);
  // урожай культур: Farming Fortune и прибавка Yield (Unique Crops до 25% и улучшение Plant Yield по 2% за уровень)
  const mult = (1 + ff / 100) * (1 + 0.025 * unique + 0.02 * Math.max(0, Number(o.yieldLvl) || 0));
  const rows = [];
  for (const m of data.mutations) {
    if (!m.inputs.length || !m.chance || m.stages == null) continue;
    const mech = m.mechanics || {};
    const unsure = [];
    // окно сбора (справочник, mechanics.harvest): Magic Jellybean множит дроп ×1 за каждые 12 стадий, до ×10 — не увядает, поэтому
    // выгоднее всего собирать на последней стадии (ожидание появления делится на больший урожай)
    const h = mech.harvest;
    const times = h?.every ? Math.min(h.max || 1, Math.floor(m.stages / h.every)) || 1 : 1;
    const grow = h?.every ? times * h.every : m.stages;
    // штук мутации за сбор: Chloronite — по Mining Fortune (формула разработчика), Zombud — по одной с каждого Dead Plant рядом
    let count = 1;
    const c = mech.count;
    if (c?.by === 'mining_fortune') {
      if (o.mf != null) count = chloroniteCount(c.steps, Number(o.mf) || 0);
      else unsure.push('Штук за сбор зависит от Mining Fortune — не указан, считаем 1.');
    } else if (c?.per) {
      const per = m.inputs.find(i => i.id === c.per);
      if (per) { count = per.plants; unsure.push(`${c.text}`); }
    } else if (c?.max) unsure.push(c.text);
    if (h?.multItem) { count *= times; if (h.multItemConfidence === 'inferred') unsure.push('Не проверено, множится ли сам Magic Jellybean: считаем, что да.'); }
    // All-in Aloe (справочник, таблица вики): фрагменты по стадии сбора с учётом сбросов; стадию берём самую выгодную в час
    let grow2 = grow, frag = 0;
    const fragPrice = h?.table ? price(h.item) || price(m.id) / (h.craft || 9) : 0;
    if (h?.table) {
      const wait = 100 / m.chance;
      let best = null;
      for (const [, mult2, , expSt] of h.table) if (mult2 > 0) { const v = mult2 / (wait + expSt); if (!best || v > best.v) best = { mult2, expSt, v }; }
      if (best) { frag = best.mult2; grow2 = best.expSt; count = 0; if (h.multCrops?.text) unsure.push(h.multCrops.text); }
    }
    const crops = m.drops.reduce((s, d) => s + d.count * times * mult * price(d.id), 0);
    const selfPrice = h?.table ? fragPrice : price(m.id);
    const self = h?.table ? fragPrice * frag : selfPrice * count;
    const vine = (VINE_CHANCE[m.rarity] || 0) * price(VINE);
    // соседи с урожаем не уходят, но увядают после нескольких мутаций рядом: их цена делится на этот запас.
    // Кого сбор уничтожает (Blastberry — всех вокруг, кроме других Blastberry; Zombud — Dead Plant), тот уходит целиком
    const gone = new Set();
    for (const d of mech.destroys || []) if (d.when.includes('harvest')) for (const i of m.inputs) if ((!d.only || d.only.includes(i.id)) && !(d.keeps || []).includes(i.id)) gone.add(i.id);
    for (const d of mech.destroys || []) if (!d.when.includes('harvest')) unsure.push(d.text);
    const wear = m.inputs.reduce((s, i) => { const src = data.byId[i.id]; return s + cost(i.id) * i.plants / (gone.has(i.id) ? 1 : src ? src.spreads || DEFAULT_SPREADS : CROP_SPREADS); }, 0);
    const cycles = 100 / m.chance + grow2; // от пустой клетки до сбора: ожидание появления и рост
    const profit = crops + self + vine - wear;
    const hours = cycles * cycle;
    rows.push({ id: m.id, name: m.name, rarity: m.rarity, size: m.size, stages: grow2, hours, crops, self, count, ...(frag ? { fragments: frag } : {}), vine, wear, profit, perHour: profit / hours / (m.size * m.size), spots: m.best?.spots || null,
      ...(gone.size ? { destroyed: [...gone] } : {}), ...(selfPrice ? {} : { noPrice: true }), ...(unsure.length ? { unsure } : {}) });
  }
  return rows.sort((a, b) => b.perHour - a.perHour);
}
