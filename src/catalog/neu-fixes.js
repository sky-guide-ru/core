// Поправки к сырым данным NEU, сверенные с вики (catalog/data/*-facts.json). Справочник применяет их при сборке (catalog/build.js),
// а те, кто читает NEU сам, — русская база предметов (items-ru: описание и «где взять» карточки), индекс indexNeu (подсказка
// «где взять», analysis/obtain.js) и «Заработок → Прокачка питомцев у Kat» (market/methods/misc.js katFlips) — берут их отсюда же:
// иначе описание вещи спорит с путём Kat, способами справочника и расчётом дохода.
import PET_FACTS from './data/pet-facts.json' with { type: 'json' };
import DROP_FACTS from './data/drop-facts.json' with { type: 'json' };

/** Дропа больше нет в игре, а NEU его держит (drop-facts.json removed: Megalodon с 0.28 не падает с Tiger Shark) */
export const dropRemoved = (output, by) => !!DROP_FACTS[`${output}|${by}`]?.removed;

/**
 * Цена подъёма у Kat по вики там, где NEU отстаёт (pet-facts.json katCosts; ключ — питомец после подъёма).
 * @param {string} output питомец после подъёма (ROCK;4)
 * @param {{ coins: number, items: {id: string, count: number}[], duration: number }} neu цена по NEU: монеты, материалы без самого питомца, время
 * @returns {{ coins: number, items: {id: string, count: number}[], duration: number }} поля, которых в факте нет, — из NEU
 */
export function katCost(output, neu) {
  const f = PET_FACTS.katCosts?.[output];
  if (!f) return neu;
  return { coins: f.coins ?? neu.coins, items: f.items ? f.items.map(i => ({ ...i })) : neu.items, duration: f.duration || neu.duration };
}
