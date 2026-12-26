// Описание Hypixel «как получить» (Purchased from Anita in Garden.) по-русски: переводится только каркас фразы,
// имена NPC, мест и предметов остаются как в игре. Новых фактов здесь нет; незнакомая фраза возвращается как есть.
import { ru } from '../../i18n/msg.js';

const T = [
  [/^Purchased at the Dark Auction\.?$/i, () => ru`Купить на Dark Auction.`],
  [/^Purchased from (?:the )?(.+?) for (.+?)\.?$/i, m => ru`Купить: ${m[1]}, цена ${m[2]}.`],
  [/^Purchased from (?:the )?(.+?) (?:in|on|at) (?:the )?(.+?)\.?$/i, m => ru`Купить у ${m[1]}: ${m[2]}.`],
  [/^Purchased from (?:the )?(.+?)\.?$/i, m => ru`Купить у ${m[1]}.`],
  [/^Earned by completing all objectives in one of the Dungeon Hub races\.?$/i, () => ru`Награда за все задания одной из гонок в Dungeon Hub.`],
  [/^Earned by completing all objectives in (two|three) of the Dungeon Hub races\.?$/i, m => ru`Награда за все задания ${/two/i.test(m[1]) ? 'двух' : 'трёх'} гонок в Dungeon Hub.`],
  [/^Earned (?:upon|by) (?:completing|reaching) (?:the )?(.+?)\.?$/i, m => ru`Награда за ${m[1]}.`],
  [/^Earned by accepting an offer from a Mayor Visitor in Garden\.?$/i, () => ru`Награда за принятое предложение гостя-мэра в Garden.`],
  [/^Earned by purchasing enough items at Dark Auctions\.?$/i, () => ru`Выдаётся за достаточное число покупок на Dark Auction.`],
  [/^Earned by progressing through (.+?) quest in (?:the )?(.+?)\.?$/i, m => ru`Награда за шаг квеста ${m[1]}: ${m[2]}.`],
  [/^Upgraded by progressing through (.+?) quest in (?:the )?(.+?)\.?$/i, m => ru`Улучшается за следующий шаг квеста ${m[1]}: ${m[2]}.`],
  [/^Found rarely from Secrets in (.+?)\.?$/i, m => ru`Редко попадается в секретах: ${m[1]}.`],
  [/^Found rarely in (.+?)\.?$/i, m => ru`Редко попадается в: ${m[1]}.`],
  [/^Found in Forge at (.+?)\.?$/i, m => ru`Делается в Forge: ${m[1]}.`],
  [/^Recipe unlocked in the forge at (.+?)\.?$/i, m => ru`Рецепт открывается в Forge: ${m[1]}.`],
  [/^Earned by speaking to all (\d+) (.+?) in (?:the )?(.+?)\.?$/i, m => ru`Награда за разговор со всеми ${m[2]} (${m[1]}): ${m[3]}.`],
  [/^Earned by talking to (?:the )?(.+?) (?:in|on) (?:the )?(.+?)\.?$/i, m => ru`Выдаёт ${m[1]}: ${m[2]}.`],
  [/^Earned by increasing the size of your Accessory Bag at Jacobus enough\.?$/i, () => ru`Подарок Jacobus за купленные у него слоты Accessory Bag.`],
  [/^Earned through (.+?)\.?$/i, m => ru`Награда: ${m[1]}.`],
  [/^Earned by purchasing even more items at (?:the )?Dark Auctions?\.?$/i, () => ru`Выдаётся за ещё большее число покупок на Dark Auction.`],
  [/^Earned by accepting more offers from Mayor Visitors in Garden\.?$/i, () => ru`Выдаётся за новые принятые предложения гостей-мэров в Garden.`],
  [/^Upgraded by reaching higher tiers of (?:the )?(.+?)\.?$/i, m => ru`Улучшается за следующие ступени испытания ${m[1]}.`],
  [/^Upgraded by applying (.+?) to this item\.?$/i, m => ru`Улучшается, если применить к предмету ${m[1]}.`],
  [/^Upgraded using (?:more |an? )?(.+?)[.!]?$/i, m => ru`Улучшается с помощью: ${m[1]}.`],
  [/^Crafted using (?:an? )?(.+?)[.!]?$/i, m => ru`Крафтится из: ${m[1]}.`],
  [/^Recipe unlocked from (.+?)\.?$/i, m => ru`Рецепт открывает ${m[1]}.`],
  [/^Unlocked from (.+?)\.?$/i, m => ru`Рецепт открывает ${m[1]}.`],
  [/^Unlocked in the forge at (.+?)\.?$/i, m => ru`Рецепт открывается в Forge: ${m[1]}.`],
  [/^Found in Rift\.?$/i, () => ru`Находится в Rift.`],
  [/^Obtained rarely from (.+?)\.?$/i, m => ru`Редко попадается: ${m[1]}.`],
  [/^Dropped rarely (?:from|by killing|by) (?:the )?(.+?)\.?$/i, m => ru`Редкий дроп: ${m[1]}.`],
  [/^Dropped (?:from|by) (?:the )?(.+?)\.?$/i, m => ru`Дроп: ${m[1]}.`],
];

// Связки внутри фразы: где, когда и откуда. Порядок важен: место раньше «found from», Mining Fiesta раньше «during»
const tidy = x => x.replace(/, who can be found rarely/i, ' (встречается редко)')
  .replace(/ (?:found )?(?:in|on|at|within) (?:the )?(?=[A-Z][\w-]*(?!['’\w-]))/g, ', ').replace(/ in (?:the )?kuudra\b/g, ', Kuudra').replace(/ at the peak of (?:the )?/g, ', вершина ')
  .replace(/ in (\d+)s or less/g, ' за $1 с или быстрее').replace(/ or (?:higher|above)\b/g, ' и выше').replace(/,? and talking to (?:the )?/g, ', выдаёт ').replace(/,? and (?:an? )?/g, ' и ')
  .replace(/ (?:obtained|found|dropped|farmed) (?:rarely )?(?:from|when|during|by) (?:killing |the )?/gi, ', источник: ')
  .replace(/: mining (.+?) when Mayor Cole's Mining Fiesta perk is active/g, ': добыча $1, пока у мэра Cole перк Mining Fiesta')
  .replace(/: farming while wearing /g, ': Farming в ').replace(/ using an? (.+?) upgrade\b/g, ' с улучшением $1')
  .replace(/ during the first week of each month/g, ' в первую неделю месяца').replace(/ during (?:the )?/g, ', когда идёт ')
  .replace(/: (?:various )?items(?=[ ,.])/, ' предметов').replace(/ Can also be upgraded using (?:an? )?/g, ' Ещё можно сделать из ')
  .replace(/ which drops? rarely from (?:the )?/gi, ', редкий дроп: ').replace(/ purchased from (?:the )?/gi, ', продаёт ');

/**
 * @param {string} text описание Hypixel
 * @returns {string} русская фраза с игровыми названиями как в игре, либо исходный текст
 */
export function obtainRu(text) {
  const t = String(text || '').replace(/\{obfuscated\}/g, '').replace(/%%[^%]*%%/g, '').trim();
  if (/[А-Яа-яЁё]/.test(t)) return t;
  // «Upgrade purchased from …», «Upgrade earned …»: та же фраза про следующую ступень вещи
  const up = /^Upgrade (purchased|earned|found|unlocked) /i.test(t);
  const body = up ? t.replace(/^Upgrade (\w)/i, (_, c) => c.toUpperCase()) : t;
  for (const [re, f] of T) { const m = re.exec(body); if (m) return (up ? 'Следующая ступень. ' : '') + tidy(String(f(m))); }
  return t;
}
