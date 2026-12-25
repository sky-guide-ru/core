// Слоты Accessory Bag: сколько их с начала, откуда берутся ещё и сколько стоят у Jacobus.
// Числа — data/feature-facts.json → accessoryBag (вики, ссылки там же); здесь только чтение. Слоты игрока — calc/bag-slots.js.
import F from './data/feature-facts.json' with { type: 'json' };

/** { start, max, redstone: [[уровень, собрать, слотов]], jacobus, redstoneMiner, elizabeth, shard, lines: [[младший аксессуар, …, старший]],
 * worn: { сломанный: целый } } */
export const ACCESSORY_BAG = Object.freeze({ ...F.accessoryBag });

/** Сломанный аксессуар (Cracked и Broken Piggy Bank — это Piggy Bank после смерти): очков столько же, но добывать его незачем */
export const isWornAccessory = id => id in ACCESSORY_BAG.worn;

/** Цена k-й покупки у Jacobus (+2 слота): 100 000, 250 000, 500 000, 1 млн и дальше по +500 000, с 22-й — по 10 млн */
export function jacobusCost(k) {
  const j = ACCESSORY_BAG.jacobus;
  return k < 1 ? 0 : k <= j.first.length ? j.first[k - 1] : Math.min(j.cap, j.from4 + (k - j.first.length - 1) * j.step);
}

/** Аксессуары, за которые не платят: codex (растёт с вехами Bestiary), reclaim (списанные Personal Compactor), register (подарок Jacobus) */
export const FREE_ACCESSORIES = Object.freeze({ ...F.freeAccessories });

/** Редкость Beastslayer's Codex на вехе Bestiary; до первой вехи — null: его ещё не дают */
export const codexRarity = milestone => FREE_ACCESSORIES.codex.steps.filter(s => milestone >= s[0]).at(-1)?.[1] || null;
/** Сколько ещё отдать Jacobus до подарка (Jacobus Register), если bought покупок уже сделано; подарок получен — 0 */
export const registerCost = bought => { let sum = 0; for (let k = bought + 1; k <= FREE_ACCESSORIES.register.purchases; k++) sum += jacobusCost(k); return sum; };
/** Списанная вещь: очков не даёт, меняется командой /reclaim (Personal Compactor 4000–7000) */
export const isLegacyAccessory = id => FREE_ACCESSORIES.reclaim.from.includes(id);
