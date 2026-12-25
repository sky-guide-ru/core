// Слоты Accessory Bag: сколько их с начала, откуда берутся ещё и сколько стоят у Jacobus.
// Числа — data/feature-facts.json → accessoryBag (вики, ссылки там же); здесь только чтение. Слоты игрока — calc/bag-slots.js.
import F from './data/feature-facts.json' with { type: 'json' };

/** { start, max, redstone: [[уровень, собрать, слотов]], jacobus, redstoneMiner, elizabeth, shard } */
export const ACCESSORY_BAG = Object.freeze({ ...F.accessoryBag });

/** Цена k-й покупки у Jacobus (+2 слота): 100 000, 250 000, 500 000, 1 млн и дальше по +500 000, с 22-й — по 10 млн */
export function jacobusCost(k) {
  const j = ACCESSORY_BAG.jacobus;
  return k < 1 ? 0 : k <= j.first.length ? j.first[k - 1] : Math.min(j.cap, j.from4 + (k - j.first.length - 1) * j.step);
}
