// Dwarven Kings в Royal Palace: кто король сейчас и кто следующий. Король меняется каждый день SkyBlock (20 минут).
// Имена, порядок и начало круга — факты справочника (catalog/data/mining-facts.json → kings), здесь только время.
import { DAY, EPOCH, sbDate } from './time.js';
import FACTS from '../catalog/data/mining-facts.json' with { type: 'json' };

export const KINGS = FACTS.kings;
/** На сколько дней SkyBlock вперёд отдаём очередь: 3 суток, чтобы открытая карточка не осталась без расписания */
const AHEAD = 3 * 72;

/** Номер короля в KINGS.names. Счёт идёт от числа месяца, поэтому после 31-го круг перескакивает на короля 1-го числа */
export const kingAt = (now = Date.now()) => (KINGS.firstOfMonth + sbDate(now).day - 1) % KINGS.names.length;

/**
 * Очередь королей для карточки вещи, которую дают за разговор со всеми семью (KINGS.reward), иначе null.
 * rebuy — у кого и за сколько купить снова, если вещь уже была. start — начало текущего дня SkyBlock, step — сколько король правит (мс), order — номера в names подряд, день за днём.
 */
export function kingsView(id, now = Date.now()) {
  if (id !== KINGS.reward) return null;
  const start = EPOCH + Math.floor((now - EPOCH) / DAY) * DAY;
  return { names: KINGS.names, rebuy: KINGS.rebuy, start, step: DAY, order: Array.from({ length: AHEAD }, (_, i) => kingAt(start + i * DAY)).join('') };
}
