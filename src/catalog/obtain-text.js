// Описание Hypixel «как получить» (Purchased from Anita in Garden.) по-русски: переводится только каркас фразы,
// имена NPC, мест и предметов остаются как в игре. Новых фактов здесь нет; незнакомая фраза возвращается как есть.
import { ru } from '../../i18n/msg.js';

const T = [
  [/^Purchased at the Dark Auction\.?$/i, () => ru`Купить на Dark Auction.`],
  [/^Purchased from (?:the )?(.+?) for (.+?)\.?$/i, m => ru`Купить: ${m[1]}, цена ${m[2]}.`],
  [/^Purchased from (?:the )?(.+?) (?:in|on|at) (?:the )?(.+?)\.?$/i, m => ru`Купить у ${m[1]}: ${m[2]}.`],
  [/^Purchased from (?:the )?(.+?)\.?$/i, m => ru`Купить у ${m[1]}.`],
  [/^Earned by completing all objectives in one of the Dungeon Hub races\.?$/i, () => ru`Награда за все задания одной из гонок в Dungeon Hub.`],
  [/^Earned (?:upon|by) (?:completing|reaching) (?:the )?(.+?)\.?$/i, m => ru`Награда за ${m[1]}.`],
  [/^Earned by accepting an offer from a Mayor Visitor in Garden\.?$/i, () => ru`Награда за принятое предложение гостя-мэра в Garden.`],
  [/^Earned by purchasing enough items at Dark Auctions\.?$/i, () => ru`Выдаётся за достаточное число покупок на Dark Auction.`],
  [/^Earned by progressing through (.+?) quest in (?:the )?(.+?)\.?$/i, m => ru`Награда за шаг квеста ${m[1]}: ${m[2]}.`],
  [/^Upgraded by progressing through (.+?) quest in (?:the )?(.+?)\.?$/i, m => ru`Улучшается за следующий шаг квеста ${m[1]}: ${m[2]}.`],
  [/^Found rarely from Secrets in (.+?)\.?$/i, m => ru`Редко попадается в секретах: ${m[1]}.`],
  [/^Found rarely in (.+?)\.?$/i, m => ru`Редко попадается в: ${m[1]}.`],
  [/^Found in Forge at (.+?)\.?$/i, m => ru`Делается в Forge: ${m[1]}.`],
  [/^Recipe unlocked in the forge at (.+?)\.?$/i, m => ru`Рецепт открывается в Forge: ${m[1]}.`],
  [/^Dropped rarely (?:from|by killing|by) (?:the )?(.+?)\.?$/i, m => ru`Редкий дроп: ${m[1]}.`],
  [/^Dropped (?:from|by) (?:the )?(.+?)\.?$/i, m => ru`Дроп: ${m[1]}.`],
];

/**
 * @param {string} text описание Hypixel
 * @returns {string} русская фраза с игровыми названиями как в игре, либо исходный текст
 */
export function obtainRu(text) {
  const t = String(text || '').replace(/\{obfuscated\}/g, '').trim();
  if (/[А-Яа-яЁё]/.test(t)) return t;
  const tidy = x => x.replace(/ or (?:higher|above)\b/g, ' и выше').replace(/, and /g, ' и ').replace(/ and /g, ' и ');
  for (const [re, f] of T) { const m = re.exec(t); if (m) return tidy(String(f(m))); }
  return t;
}
