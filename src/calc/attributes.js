// Уровень атрибута по числу извлечённых осколков (profile.extras.attributes). Сколько осколков на уровень — guides/hunting-data.js → LEVEL_SHARDS.
import { LEVEL_SHARDS } from '../guides/hunting-data.js';

/** @returns {{ level: number, max: number, left: number, toNext: number }}  max — осколков до X, left — сколько ещё, toNext — до следующего уровня */
export function attrLevel(n, rarity) {
  const steps = LEVEL_SHARDS[rarity] || LEVEL_SHARDS.COMMON;
  let lvl = 0, acc = 0;
  for (const s of steps) { if (n >= acc + s) { acc += s; lvl++; } else break; }
  const max = steps.reduce((a, b) => a + b, 0);
  return { level: lvl, max, left: Math.max(0, max - n), toNext: lvl < 10 ? acc + steps[lvl] - n : 0 };
}
