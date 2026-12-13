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

/**
 * Прибыль одной клетки под каждую мутацию.
 * @param {object} data greenhouseData()
 * @param {{ price: (id: string) => number, cost?: (id: string) => number, ff?: number, speed?: number, yieldLvl?: number, unique?: number }} o
 *   price — цена продажи предмета (0, если не продаётся); ff — Farming Fortune игрока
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
    const crops = m.drops.reduce((s, d) => s + d.count * mult * price(d.id), 0);
    const self = price(m.id);
    const vine = (VINE_CHANCE[m.rarity] || 0) * price(VINE);
    // соседи с урожаем не уходят, но увядают после нескольких мутаций рядом: их цена делится на этот запас
    const wear = m.inputs.reduce((s, i) => { const src = data.byId[i.id]; return s + cost(i.id) * i.plants / (src ? src.spreads || DEFAULT_SPREADS : CROP_SPREADS); }, 0);
    const cycles = 100 / m.chance + m.stages; // от пустой клетки до сбора: ожидание появления и рост
    const profit = crops + self + vine - wear;
    const hours = cycles * cycle;
    rows.push({ id: m.id, name: m.name, rarity: m.rarity, size: m.size, stages: m.stages, hours, crops, self, vine, wear, profit, perHour: profit / hours / (m.size * m.size), spots: m.best?.spots || null });
  }
  return rows.sort((a, b) => b.perHour - a.perHour);
}
