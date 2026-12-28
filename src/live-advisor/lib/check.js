// Проверка ответа советчика до показа игроку — без ИИ и бесплатно. Ищет то, что модель могла выдумать:
// предметы, которых нет в базе («Nether Chestplate», [[SKELETON_DRAGON;4|…]]), статы, которых нет в игре («Spell Power»),
// перековки и их статы («Sharpshooter», «Heroic даёт Crit Damage»), требования вещей против справочника
// («Juju Shortbow требует Enderman Slayer 7» при 5 в справочнике) и числа профиля, которые не сходятся с данными
// (HotM 12 при максимуме 10, «у тебя Combat 50» при 47, Fairy Souls «из 289», музей без данных, чужой networth).
// Нашли — llm.js просит модель один раз сверить и переписать ответ, остаток помечается «сайт не подтвердил».
// Прибавки («ещё +40», «в сумме»), улучшения (перековка, HPB, звёзды), цели («следующий рубеж Combat 30») и требования
// («нужен Combat 22») утверждениями о профиле или о статах вещи не считаются: лишняя пометка портит верный совет.
import { resolveLinks, nameIndex } from './links.js';
import { allItems } from './inventory.js';
import { itemStats, LORE_STAT_NAMES } from '../../calc/stats.js';
import { STAT_NAMES } from '../../items-ru/lib/terms.js';
import { SKILLS, SLAYERS, CLASSES } from '../../../i18n/ru.js';
import { powerOf } from '../../catalog/powers.js';
import { CAP_RAISE } from '../../lib/profile-mode.js';
import { nameOf, dungeonReqLabel, resolve, confident } from '../../catalog/fact.js';
import NPC_FACTS from '../../catalog/data/npc-facts.json' with { type: 'json' };

// Всего Fairy Souls и сколько сдаётся Tia за обмен — из справочника (вики Fairy_Soul), а не числом в коде
const FAIRY_TOTAL = NPC_FACTS.TIA_THE_FAIRY_NPC?.fairySoulsTotal || null;
const FAIRY_PER_EXCHANGE = NPC_FACTS.TIA_THE_FAIRY_NPC?.soulsPerExchange || null;
const fairyIslandCache = new WeakMap();
/** Fairy Souls по островам из справочника (fairy_souls:<остров> count): название острова → { title, count } */
function fairyIslands(cat) {
  if (!cat?.nodes) return new Map();
  let map = fairyIslandCache.get(cat);
  if (!map) {
    map = new Map();
    for (const n of Object.values(cat.nodes)) {
      if (n.kind !== 'fairy_souls' || !n.count) continue;
      const title = String(cat.nodes[`island:${n.island}`]?.title || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
      if (title) map.set(norm(title).replace(/^the /, ''), { title, count: n.count });
    }
    fairyIslandCache.set(cat, map);
  }
  return map;
}
// Место перед числом: «В Hub больше всего Fairy Souls — 81 из 295», «на Spider's Den — 19»
const PLACE = /(?<![\p{L}])(?:[Вв]о?|[Нн]а|[Ii]n|[Oo]n|[Aa]t)\s+(?:the\s+)?([A-Z][\w'’]*(?:\s+[A-Z][\w'’]*){0,2})/gu;
const LINK = /\[\[[^\]\n]*\]\]/g;
const norm = s => String(s || '').replace(/[’`]/g, '\'').replace(/\s+/g, ' ').trim().toLowerCase();
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Границы слова и для кириллицы: \b в JS понимает только латиницу (флаг u обязателен)
const WB = '(?<![\\p{L}\\p{N}_])';
const WE = '(?![\\p{L}\\p{N}_])';

// Названия, похожие на предмет: «Shadow Chestplate», «Reaper Talisman». Ищем только в тексте вне ссылок
const ITEM_TAIL = 'Helmet|Chestplate|Leggings|Boots|Armor|Sword|Bow|Shortbow|Longbow|Staff|Wand|Sceptre|Scepter|Blade|Talisman|Ring|Artifact|Relic|Necklace|Cloak|Belt|Gloves|Gauntlet|Bracelet|Dagger|Katana|Cleaver|Claymore';
const ITEM_PHRASE = new RegExp(`((?:[A-Z][\\w'’.-]*[ \\t]+){1,4})(${ITEM_TAIL})s?(?![\\w'’])`, 'g');
const ITEM_END = new RegExp(` (?:${ITEM_TAIL})s?$`);
// Статы: «Spell Power», «Attack Damage». Хвост — слово, которым кончаются статы игры
const STAT_TAIL = 'Power|Damage|Defense|Chance|Speed|Fortune|Wisdom|Find|Regen|Resistance|Luck|Range|Spread|Health|Strength|Intelligence|Ferocity|Vitality|Mending';
const STAT_PHRASE = new RegExp(`((?:[A-Z][a-z']+[ \\t]+){1,2})(${STAT_TAIL})(?![\\w'’])`, 'g');
// Слова в начале фразы, которые не часть названия: «Your Crit Damage», «Buy Shadow Assassin Chestplate», «Level Spell Power» (на /en/).
// Известно ли название, решает вся фраза; эти слова только не дают пометить «Get Strength» и не попадают в пометку
const LEAD = new Set(('the a an your my his her their our this that these those its and or with of for to in on at if then also more less total max base bonus extra high low higher lower better best good big raw current full all every each some no not only from by as is are be has have get gets gives give adds add boost boosts increase increases reduce reduces buy use using craft crafting wear upgrade new old cheap expensive mage archer berserk tank healer dungeon dungeons slayer kuudra endgame early late mid starter budget meta dragon '
  + 'level leveling maxing farm grind grinding unlock unlocking raise stack focus prioritize aim keep try need needs want go put apply equip swap switch sell build invest spend save reach collect grab pick choose consider skip avoid start train').split(' '));
// Настоящие слова игры, которых нет в списке статов сайта: старые названия и виды урона
const STAT_OK = new Set(['magical power', 'attack speed', 'walk speed', 'critical damage', 'critical chance', 'drop chance', 'rare drop chance', 'base damage', 'weapon damage', 'bonus damage', 'arrow damage', 'bow damage', 'magic damage', 'melee damage', 'true damage', 'fire damage', 'total damage', 'ability damage', 'damage reduction', 'effective health', 'accessory power', 'selected power', 'stone power', 'crit damage', 'crit chance', 'skill damage', 'pet luck', 'mob damage', 'boss damage']);
// Список статов сайта и статы из лора вещей (calc/stats.js: «Dwarven Metal Fortune», «Pristine»)
const STAT_SET = new Set([...STAT_NAMES, ...LORE_STAT_NAMES].map(norm));
const RARITY_WORDS = new Set(['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'divine', 'special']);
// Слова рядом с «reforge», которые не название перековки: «Sword reforge», «Best reforge», «Which reforge», «Reforging Guide»
const NOT_REFORGE = new Set(['sword', 'swords', 'bow', 'bows', 'armor', 'armour', 'weapon', 'weapons', 'accessory', 'accessories', 'talisman', 'pickaxe', 'drill', 'rod', 'tool', 'tools', 'equipment', 'stone', 'stones', 'anvil',
  'which', 'what', 'whatever', 'whichever', 'any', 'another', 'other', 'same', 'right', 'ideal', 'optimal', 'top', 'strongest', 'cheapest', 'recommended', 'alternative', 'proper', 'correct', 'suitable', 'universal', 'first', 'second', 'next', 'final', 'default', 'why', 'how', 'when',
  'guide', 'guides', 'wiki', 'page', 'menu', 'table', 'list', 'calculator', 'tips', 'cost', 'costs', 'price', 'prices', 'system', 'station', 'tab', 'info', 'overview', 'basics', 'advice', 'chart']);

// Статы предмета в ответе: «Midas Staff — +100 Damage, +30 Int» сверяем с лором NEU и с вещами игрока
const STAT_KEY = {
  damage: 'damage', dmg: 'damage', strength: 'strength', str: 'strength', 'crit damage': 'crit_damage', 'crit dmg': 'crit_damage', cd: 'crit_damage',
  'crit chance': 'crit_chance', cc: 'crit_chance', intelligence: 'intelligence', int: 'intelligence', health: 'health', hp: 'health',
  defense: 'defense', def: 'defense', 'true defense': 'true_defense', ferocity: 'ferocity', fero: 'ferocity', 'ability damage': 'ability_damage',
  'magic find': 'magic_find', mf: 'magic_find', 'attack speed': 'attack_speed', 'bonus attack speed': 'attack_speed',
  // статы перековок добычи и рыбалки (Jaded, Submerged, Double-Bit): у самих вещей их не сверяем — см. ITEM_KEYS
  'mining speed': 'mining_speed', 'mining fortune': 'mining_fortune', 'farming fortune': 'farming_fortune', 'foraging fortune': 'foraging_fortune',
  'fishing speed': 'fishing_speed', 'sea creature chance': 'sea_creature_chance', scc: 'sea_creature_chance', speed: 'speed', pristine: 'pristine',
};
// Статы, которые сверяем у самой вещи по лору: боевые (у кирок и удочек статы добычи часто с камнями и деталями, без них не сравнить)
const ITEM_KEYS = new Set(['damage', 'strength', 'crit_damage', 'crit_chance', 'intelligence', 'health', 'defense', 'true_defense', 'ferocity', 'ability_damage', 'magic_find', 'attack_speed']);
const STAT_WORDS = Object.keys(STAT_KEY).sort((a, b) => b.length - a.length).join('|');
const NUM = '(\\d+(?:,\\d{3})*(?:[.,]\\d+)?)'; // «1,000» — тысячи, «1,5» — дробь, запятая после числа — не его часть
const CLAIM_A = new RegExp(`([+-])\\s?${NUM}\\s*%?\\s*(${STAT_WORDS})(?![\\w'])`, 'gi'); // «+80 Int», «+8% Attack Speed»
const CLAIM_B = new RegExp(`(?<![\\w'])(${STAT_WORDS})\\s*(?::\\s*[+-]?|[+])\\s?${NUM}`, 'gi'); // «Strength: 150», «Strength +150»
// Откуда у вещи бывают статы сверх лора: перековка, камни, звёзды, книги — в такой фразе статы вещи не сверяем
// и бонус Dungeons («В Dungeons твой [[HYPERION|…]] даёт +530 Strength: Catacombs 27 усиливает статы»)
const UPGRADE = /перековк|перекуй|перекова|перекуёшь|перекуешь|reforg|улучш|upgraded|maxed|fully|камн|камен|gem|звёзд|звезд|star|HPB|Hot Potato|Fuming|книг|book|зачар|enchant|recomb|рекомб|питом|pet\b|в Dungeons|в данж|in Dungeons|inside Dungeons|бонус(?:ом)? (?:Dungeons|Catacombs)|dungeon (?:bonus|stats)|усилива[а-яё]* стат|boosts? (?:item )?stats/i;
// Вся броня, а не одна часть: «[[WISE_WITHER_HELMET|Storm's Armor]] целиком», «весь сет», «на все 4 части»
// и сумма: «в сумме», «итого», «шлем, нагрудник, поножи и ботинки»
const WHOLE_SET = /(?<![а-яё])(?:сет(?:а|е|у|ом)?|комплект[а-яё]*|целиком|всю броню|вся броня|всей брон[а-яё]*|(?:все[хм]?\s+)?(?:4|четыр[а-яё]*)\s+(?:част|детал|предмет|вещ)[а-яё]*|все[хм]?\s+(?:част|детал)[а-яё]*|в сумме|итого|вместе)(?![а-яё])|шлем[^.!?\n]{0,40}(?:ботин|сапог)|\bfull set\b|\bwhole set\b|\bset\b|\ball (?:4|four) pieces\b|\b(?:4|four) pieces\b|\bin total\b|\btogether\b|helmet[^.!?\n]{0,40}boots/i;
// Одна часть: «на каждую часть», «за часть», «each piece», «per piece»
const PER_PIECE = /кажд[а-яё]*\s+(?:[\p{L}]+\s+){0,2}?(?:част|предмет|вещ)|(?<![а-яё])(?:за|на)\s+(?:одну\s+)?част[ьи](?![а-яё])|одн[аоу]\s+част|\beach\b|\bper piece\b|\ba piece\b|\bper item\b/iu;
// Прибавка или сравнение, а не стат вещи: «даёт ещё +40», «на 50 больше», «в сумме +300», «+20, чем у Valkyrie»
const RELATIVE = /(ещё|еще|больше|меньше|разниц|прирост|прибав|добав|сверху|поверх|итого|в сумме|всего|вместе|с учётом|с учетом|чем|против|\bvs\b|\bmore\b|\bless\b|\bextra\b|on top|in total|\btotal\b|difference|\bthan\b)/i;
const LINK_G = /\[\[([^\]|\n]{1,80})(?:\|([^\]\n]{1,80}))?\]\]/g;
const num = s => Number(/,\d{3}(?!\d)/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.'));
const titleCase = w => w.replace(/\b\w/g, ch => ch.toUpperCase());

// Числа профиля
const POSS = /(у тебя|у вас|у него|у неё|у нее|у друга|у игрока|тво[йяеи]|ваш[аеи]?|сейчас|текущ|(?<![а-яё])ты\s+(?:уже\s+)?на(?![а-яё])|your|you have|you're|you are|currently)/i;
const POSS_AFTER = /^\s*(?:(?:уровень|уровня|level|lvl|ур\.?)\s*)?(?:[-–—:]\s*)?(?:у тебя|у вас|у него|у неё|у нее|у друга|сейчас|currently|you have|right now|for you|тво[йяеи]|ваш|your)/i;
// «Ты уже Combat 50», «Ты Archer 30 уровня» — «ты» прямо перед уровнем
const POSS_ADJ = /(?<![а-яё])ты\s+(?:уже\s+|сейчас\s+)?$/i;
// Условие, а не утверждение: «Когда ты на Catacombs 30, M4 открыт», «Если у тебя Combat 50…», «If you are Catacombs 30…»
const COND = /(?<![\p{L}])(?:когда|если|как только|пока|будь|when|if|once|as soon as|whenever)(?![\p{L}])[^,:;—–]{0,30}$/iu;
// Сравнение, а не уровень: «у тебя уже больше Catacombs 24», «почти Catacombs 28», «above Catacombs 30»
const COMPARE = /(?<![\p{L}])(?:больше|меньше|выше|ниже|более|менее|свыше|почти|above|over|below|beyond|under|past|almost|nearly|more than|less than|higher than|lower than)[,\s]*(?:чем|than)?\s*$/iu;
// Этаж после «у тебя»: «У тебя Catacombs 27 — хватает на M1 (Catacombs 24)» — второе число — требование этажа, а не профиль
const FLOOR_CTX = /(?<![\p{L}\p{N}])(?:[FM][0-7]|Floor\s*[0-7]|Entrance|этаж[а-яё]*|Master Mode)(?![\p{L}\p{N}])/u;
const POSS_G = new RegExp(POSS.source, 'gi');
/** После последнего «у тебя» во фразе назван этаж — значит, дальше речь о требованиях этажа */
function floorAfterPoss(before) {
  const last = [...before.matchAll(POSS_G)].pop();
  return !!last && FLOOR_CTX.test(before.slice(last.index + last[0].length));
}
// Кап, а не уровень игрока: «Кап Combat — 60», «Сейчас максимум — Zombie Slayer 9», «Combat 60 — максимальный уровень», «60 is the max level»
const CAP_BEFORE = /(?<![\p{L}])(?:кап[а-яё]*|cap|максимум[а-яё]*|максимальн[а-яё]*\s+уров[а-яё]*|max(?:imum)?(?:\s+level)?|потол[а-яё]*|предел[а-яё]*)\s*(?:[—–:-]\s*)?(?:(?:у|в|for|of|is)\s+)?$/iu;
const CAP_AFTER = /^\s*(?:[—–:-]\s*)?(?:(?:это|is|—)\s+)?(?:the\s+)?(?:кап|cap|максимум|максимальн[а-яё]*|max(?:imum)?|потол[а-яё]*|предел[а-яё]*)(?![\p{L}])/iu;
/** Число в совпадении [start, end) — кап или максимум, а не уровень игрока («до капа 60» — не об этом) */
function capClaim(text, start, end) {
  return CAP_BEFORE.test(clauseBefore(text, start).slice(-40)) || CAP_AFTER.test(text.slice(end, end + 40));
}
// Число уровней, а не уровень: «осталось 3 уровня Catacombs», «ещё 2 уровня до M3»
const COUNT_BEFORE = /(?<![а-яё])(?:осталось|остаётся|остается|ещё|еще|не хватает|недостаёт|недостает|через|всего|лишь|только|left|more|another|only|just)\s*$/i;
const REQ = /(нуж|треб|откро|открыва|минимум|хотя бы|(^|[\s(])(с|от|до|после|ради|для)\s|need|require|unlock|at least|minimum|from |after |until |reach)/i;
// Цель, а не то, что есть: «следующий рубеж — Combat 30», «Combat 30 — цель», «подними до…»
const GOAL = /(цел[ьиюе]|рубеж|вех[аиу]|подним|подтян|качай|прокач|докач|догна|дотян|следующ|ближайш|станет|будет|target|goal|next|aim|get to|push|milestone)/i;
// Веха в жирном пункте: «- **Catacombs 28** — M3» — что откроется на уровне, а не уровень игрока
const MILESTONE = /(?<![\w])[FM][1-7](?![\w])|\bFloor\b|Master Mode|этаж|\[\[|unlock|открыва|откроет|доступ/i;
// Строка о самом уровне игрока: «- **Combat 47** (35% до 48)», «- **Taming 50** — кап»
const PROGRESS = /\d+(?:[.,]\d+)?\s*%\s*(?:до|to)\s|\bXP\b|опыт|(?<![а-яё])кап(?![а-яё])|\bcap(?:ped)?\b|(?<![а-яё])из\s+\d|\/\s*\d/i;
const CLAUSE_END = /[.!?;\n]/;
// «Стата Spell Power в игре нет» — это как раз верный ответ, а не выдумка
const NEG = /((?<![а-яё])нету?(?![а-яё])|не существует|не бывает|выдуман|doesn't exist|does not exist|no such|isn't a real|is not a real|not a real)/i;

/** Начало фразы, в которой стоит позиция p (до точки, «;» или новой строки) */
function clauseBefore(text, p) {
  let i = p - 1;
  // точка между цифрами («3.5») — не конец фразы
  const end = j => CLAUSE_END.test(text[j]) && !(text[j] === '.' && /\d/.test(text[j - 1] || '') && /\d/.test(text[j + 1] || ''));
  while (i >= 0 && !end(i)) i--;
  return text.slice(i + 1, p);
}
/** Ближайший хвост после позиции p: до запятой, точки, «;» или новой строки (не дальше max знаков) */
function nearAfter(text, p, max = 40) {
  let j = p;
  while (j < text.length && j - p < max) {
    const c = text[j];
    if (/[,;!?\n]/.test(c) || (c === '.' && !(/\d/.test(text[j - 1] || '') && /\d/.test(text[j + 1] || '')))) break;
    j++;
  }
  return text.slice(p, j);
}
const lineAt = (text, p) => { const a = text.lastIndexOf('\n', p - 1) + 1; const b = text.indexOf('\n', p); return text.slice(a, b < 0 ? undefined : b); };
/** Совпадение стоит в жирном начале пункта списка: «- **Taming 6** — …» */
function boldBullet(text, p) {
  const ls = text.lastIndexOf('\n', p - 1) + 1;
  return /^\s*(?:[-*•]|\d+[.)])?\s*\*\*[^*\n]*$/.test(text.slice(ls, p));
}
/** Заголовок списка над позицией p: ближайшая строка выше, которая не пункт списка («Твои скиллы:», «Ближайшие вехи:») */
function listHeading(text, p) {
  let end = text.lastIndexOf('\n', p - 1);
  while (end > 0) {
    const start = text.lastIndexOf('\n', end - 1) + 1;
    const line = text.slice(start, end);
    if (line.trim() && !/^\s*(?:[-*•]|\d+[.)])\s/.test(line)) return line;
    end = start - 1;
  }
  return '';
}
/**
 * Похоже на утверждение о профиле: «у тебя Taming 6», «Combat 50 у тебя», «Ты уже Combat 50», а не требование
 * («нужен Combat 22», «Combat 30 нужен для F5»), не цель («следующий рубеж — Combat 30») и не условие («Когда ты на Catacombs 30…»).
 * Жирный пункт списка («- **Taming 6**») — уровень игрока, только если список о нём («Твои скиллы:») или в строке прогресс
 * («35% до 48», «кап»): «- **Fishing 45** — Lord Jawbus» — веха, а не профиль
 */
function profileClaim(text, start, end) {
  const before = clauseBefore(text, start), after = nearAfter(text, end);
  if (COND.test(before) || REQ.test(before) || GOAL.test(before) || REQ.test(after) || GOAL.test(after) || COMPARE.test(before) || floorAfterPoss(before)) return false;
  if (POSS.test(before) || POSS_ADJ.test(before) || POSS_AFTER.test(after)) return true;
  if (!boldBullet(text, start)) return false;
  const line = lineAt(text, start);
  const rest = line.slice(line.indexOf('**'));
  if (GOAL.test(line) || REQ.test(rest) || MILESTONE.test(rest)) return false;
  const head = listHeading(text, start);
  if (GOAL.test(head) || REQ.test(head)) return false;
  return POSS.test(head) || POSS.test(rest) || PROGRESS.test(rest);
}
/** То же для совпадения, в котором уже есть «у тебя» («Combat у тебя 45»): утверждение, если рядом нет условия, требования или цели */
function claimAt(text, x) {
  const end = x.index + x[0].length;
  if (!POSS.test(x[0])) return profileClaim(text, x.index, end);
  const before = clauseBefore(text, x.index), after = nearAfter(text, end);
  return !(COND.test(before) || REQ.test(before) || GOAL.test(before) || REQ.test(after) || GOAL.test(after) || COMPARE.test(before) || floorAfterPoss(before));
}
/** «3,5 млрд», «6.6B», «350M», «1 234 567» → число */
function amount(num, unit) {
  const n = Number(String(num).replace(/\s/g, '').replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  const u = String(unit || '').toLowerCase();
  const k = /^(млрд|b|bn|billion)/.test(u) ? 1e9 : /^(млн|m|million|mil)/.test(u) ? 1e6 : /^(тыс|k)/.test(u) ? 1e3 : 1;
  return n * k;
}
const fmtB = v => (v >= 1e9 ? `${(v / 1e9).toFixed(1)} млрд` : v >= 1e6 ? `${Math.round(v / 1e6)} млн` : String(Math.round(v)));

/**
 * Названия вещей в жирной фразе или подписи: «Следующий шаг — Hot Terror Armor» → Hot Terror Armor,
 * «Terminator + Necron's Armor» → Terminator, Necron's Armor; «Копи на Necron's Armor» → Necron's Armor
 */
function itemParts(label) {
  const s = String(label).replace(/\s*\([^)]*\)\s*$/, '').replace(/^.*?\s[—–:]\s*/, '');
  return s.split(/\s*(?:\+|\/|,|→|->|&)\s*|\s+(?:и|или|and|or|vs\.?|против)\s+/i)
    .map(p => (/((?:[A-Z][\w'’.-]*\s+){0,4}[A-Z][\w'’.-]*)\s*$/.exec(p.trim()) || [])[1])
    .filter(Boolean);
}

// «питомца Golden Dragon», «питомец **Skeleton Dragon**», «Golden Dragon pet» (pet и питом — строчными: «Pet Score» не питомец)
const PET_NAME = "([A-Z][\\w'’]*(?:[ \\t]+[A-Z][\\w'’]*){0,2})";
const PET_RE = new RegExp(`(?<![\\p{L}])(?:[Пп]итом[а-яё]*|пет[ауы]?|pets?)[ \\t]+${PET_NAME}|${PET_NAME}[ \\t]+(?:pet|питом)(?![\\p{L}])`, 'gu');
const petCache = new WeakMap();
/** Виды питомцев: узлы pet:* справочника и питомцы NEU (GOLDEN_DRAGON;4 → GOLDEN_DRAGON) */
function petTypes(cat, items) {
  const key = cat || items;
  if (!key) return new Set();
  if (petCache.has(key)) return petCache.get(key);
  const s = new Set();
  for (const n of Object.values(cat?.nodes || {})) if (n.kind === 'pet' && n.pet) s.add(n.pet);
  try { for (const id of items?.keys?.() || []) { const p = /^([A-Z0-9_]+);\d$/.exec(id); if (p) s.add(p[1]); } } catch { /* без NEU — только справочник */ }
  petCache.set(key, s);
  return s;
}

// Справочник: перековки (reforge:*) по названию, требования вещей
const reforgeCache = new WeakMap();
function reforgeIndex(cat) {
  if (!cat?.nodes) return new Map();
  let idx = reforgeCache.get(cat);
  if (!idx) {
    idx = new Map();
    for (const [id, n] of Object.entries(cat.nodes)) if (id.startsWith('reforge:') && n.title) idx.set(norm(n.title), n);
    reforgeCache.set(cat, idx);
  }
  return idx;
}
// Справочник узнаёт название уверенно (синонимы сайта, жаргон: «Juju», «GDrag», «Hype») — значит, это не выдумка
const knowsCache = new WeakMap();
function catalogThing(cat, name) {
  if (!cat?.nodes) return null;
  let memo = knowsCache.get(cat);
  if (!memo) knowsCache.set(cat, (memo = new Map()));
  const key = norm(name);
  if (!memo.has(key)) {
    let hit = null;
    try { hit = confident(resolve(cat, name, { limit: 6 }), name, cat); } catch { hit = null; }
    memo.set(key, hit);
  }
  return memo.get(key);
}
const catalogKnows = (cat, name) => !!catalogThing(cat, name);
// Названия требований: скиллы, Catacombs, слееры → префикс узла справочника (skill:combat:, catacombs:, slayer:enderman:)
const REQ_PREFIX = new Map([
  ...Object.entries(SKILLS).map(([k, n]) => [n.toLowerCase(), `skill:${k}:`]),
  ['catacombs', 'catacombs:'], ['cata', 'catacombs:'],
  ['hotm', 'hotm:'], ['heart of the mountain', 'hotm:'], ['hotf', 'hotf:'], ['heart of the forest', 'hotf:'], ['garden', 'garden:'],
  ...Object.entries(SLAYERS).flatMap(([k, s]) => [s.name, s.name.split(' ')[0], s.ru].map(n => [n.toLowerCase(), `slayer:${k}:`])),
]);
const REQ_NAMES = [...REQ_PREFIX.keys()].sort((a, b) => b.length - a.length).map(esc).join('|');
const REQ_CLAIM = new RegExp(`(?:требу[а-яё]*|нуж[а-яё]*|requires?|needs?|открыва[а-яё]*\\s+(?:с|после|на))[^.!?;\\n\\d]{0,30}?${WB}(${REQ_NAMES})(?:\\s+slayer)?(?:\\s+(?:level|уровень|lvl|ур\\.?))?\\s+(\\d{1,2})${WE}`, 'giu');

/**
 * Проверка ответа.
 * @param {string} answer  текст модели (до ссылок linkItems)
 * @param {{ deps?: Object, member?: Object, analysis?: Object }} ctx  deps — getItemRu, searchItems, neuItems, textRefs, catalog;
 *   member и analysis — профиль, о котором идёт речь (свой или открытый друг)
 * @returns {{ kind: 'item'|'stat'|'profile'|'item-stat'|'reforge'|'requirement', text: string, why: string }[]}
 */
export function auditAnswer(answer, ctx = {}) {
  const text = String(answer || '');
  if (!text.trim()) return [];
  const deps = ctx.deps || {};
  const issues = [];
  const add = (kind, t, why) => { if (!issues.some(i => i.text === t)) issues.push({ kind, text: t, why }); };
  const cat = (() => { try { return deps.catalog?.() || null; } catch { return null; } })();

  // 1. Предметы: подписи ссылок и жирные названия, которых нет в базе (links.js), и такие же названия в обычном тексте
  let links = { text, unknown: [], badIds: [] };
  try { links = resolveLinks(text, deps); } catch { /* без базы предметов проверки нет */ }
  const idx = (() => { try { return nameIndex(deps.neuItems?.()); } catch { return null; } })();
  const itemMemo = new Map();
  const knownItem = name => {
    const n = norm(name);
    if (!n || !idx) return false;
    if (idx.byName.has(n) || idx.byName.has(n.replace(/e?s$/, ''))) return true;
    // «Kuudra Armor» не бывает, а «Crimson Armor» — сет: есть шлем, нагрудник, поножи или ботинки с таким началом
    const set = / armor$/.test(n) && n.replace(/ armor$/, '');
    if (set && ['helmet', 'chestplate', 'leggings', 'boots'].some(p => idx.byName.has(`${set} ${p}`))) return true;
    // поиск медленный — один раз на название
    if (!itemMemo.has(n)) {
      let hit = false;
      try { hit = (deps.searchItems?.(name, { limit: 3 }) || []).some(x => norm(x.nameEn) === n); } catch { hit = false; }
      itemMemo.set(n, hit);
    }
    return itemMemo.get(n);
  };
  // «Necron Armor» без 's и «Necrons Armor» — то же, что Necron's Armor; «Midas Sword» — Midas' Sword
  const knownItemFuzzy = name => {
    if (knownItem(name)) return true;
    const w = String(name).replace(/’/g, '\'').split(' ');
    if (w.length < 2) return false;
    const first = w[0];
    const variants = /'s$/i.test(first) ? [first.slice(0, -2)] : /s'$/i.test(first) ? [first.slice(0, -1)] : /s$/i.test(first) ? [`${first.slice(0, -1)}'s`, `${first}'`] : [`${first}'s`];
    return variants.some(v => knownItem([v, ...w.slice(1)].join(' ')));
  };
  const refCache = new Map();
  const inLexicon = t => {
    if (!deps.textRefs) return false;
    if (!refCache.has(t)) {
      let hit = false;
      // textRefs → { phrases: { фраза: ref }, data: { ref: { title|name, … } } } (guides/refs.js enrichGuide) — фраза целиком, не её часть
      try {
        const r = deps.textRefs(t), want = norm(t);
        hit = Object.keys(r?.phrases || {}).some(p => norm(p) === want) || Object.values(r?.data || {}).some(d => norm(d?.title || d?.name) === want);
      } catch { hit = false; }
      refCache.set(t, hit);
    }
    return refCache.get(t);
  };
  const nodeTitle = t => !!(cat?.nodes && Object.values(cat.nodes).some(n => norm(n.title) === norm(t)));
  // виды узлов справочника с таким названием: mob, poi, npc, armor_set…
  const nodeKinds = t => (cat?.nodes ? [...new Set(Object.values(cat.nodes).filter(n => norm(n.title) === norm(t)).map(n => n.kind))] : []);
  const ITEM_WHY = 'такого предмета в базе сайта нет';
  if (idx) {
    for (const u of links.unknown) for (const p of itemParts(u)) if (ITEM_END.test(` ${p}`) && !knownItemFuzzy(p) && !inLexicon(p)) add('item', p, ITEM_WHY);
    // ссылка с выдуманным id: [[SKELETON_DRAGON;4|Skeleton Dragon]]. Моб, NPC или место из словаря и справочника сайта — не выдумка
    for (const b of links.badIds) if (!knownItemFuzzy(b.label) && !inLexicon(b.label) && !nodeTitle(b.label)) add('item', b.label, ITEM_WHY);
  }
  const plain = text.replace(LINK, ' ').replace(/`[^`\n]*`/g, ' ');
  // Фраза из слов с заглавной: известна, если известен любой её хвост из 2+ слов («Ancient Necron's Chestplate» — перековка
  // и настоящий предмет). Общие слова впереди («Mage Armor», «Your Ring») — не название, такое не помечаем
  const phrase = (m, known, kind, why) => {
    const end = plain.slice(m.index + m[0].length).search(/[.!?;\n]/);
    if (NEG.test(clauseBefore(plain, m.index) + plain.slice(m.index + m[0].length, end < 0 ? undefined : m.index + m[0].length + end))) return;
    const all = `${m[1]}${m[2]}`.trim().split(/[ \t]+/);
    const words = all.slice();
    while (words.length && LEAD.has(words[0].toLowerCase())) words.shift();
    if (words.length < 2) return;
    for (let k = 0; k <= all.length - 2; k++) if (known(all.slice(k).join(' '))) return;
    add(kind, words.slice(-3).join(' '), why);
  };
  if (idx) for (const m of plain.matchAll(ITEM_PHRASE)) phrase(m, knownItemFuzzy, 'item', ITEM_WHY); // без базы предметов не помечаем
  // Питомцы без ссылки: «Возьми питомца **Skeleton Dragon**», «Golden Dragon pet» — против питомцев справочника (pet:GOLDEN_DRAGON) и NEU (GOLDEN_DRAGON;4)
  const pets = petTypes(cat, (() => { try { return deps.neuItems?.(); } catch { return null; } })());
  if (pets.size) {
    for (const p of text.replace(/\*\*/g, '').replace(LINK, ' ').matchAll(PET_RE)) {
      const words = (p[1] || p[2]).trim().split(/[ \t]+/);
      // «Legendary Griffin pet», «питомец Ender Dragon Epic», «Golden Dragon LVL 200» — редкость и уровень не часть имени
      while (words.length && (LEAD.has(words[0].toLowerCase()) || RARITY_WORDS.has(words[0].toLowerCase()))) words.shift();
      while (words.length && (RARITY_WORDS.has(words.at(-1).toLowerCase()) || /^(?:lvl|level)$/i.test(words.at(-1)))) words.pop();
      const name = words.join(' ');
      const key = name.toUpperCase().replace(/['’]/g, '').replace(/[ -]+/g, '_');
      // «Wisp» — общее имя питомцев DROPLET_WISP, FROST_WISP…
      if (!name || pets.has(key) || [...pets].some(t => t.endsWith(`_${key}`))) continue;
      // жаргон: «GDrag» → питомец Golden Dragon по синонимам справочника
      const alias = catalogThing(cat, name);
      if (alias && (cat.nodes?.[alias.id]?.kind === 'pet' || /;\d$/.test(alias.id))) continue;
      // «питомца Necron», «Ice Dragon» — это мобы и боссы: такого питомца нет. NPC («питомца у Kat») и вещи — не выдумка
      const kinds = nodeKinds(name);
      if (kinds.length && kinds.every(k => k === 'mob' || k === 'sea_creature')) { add('item', name, `такого питомца нет: ${name} — моб, а не питомец`); continue; }
      if (knownItemFuzzy(name) || inLexicon(name) || kinds.length) continue;
      add('item', name, 'такого питомца в справочнике сайта нет');
    }
  }

  // 2. Статы, которых нет в игре. Power у Maxwell («Silky Power») — настоящее название
  const isPower = s => { const p = /^(\w+) Power$/i.exec(String(s).trim()); return !!(p && powerOf(p[1])); };
  // одно слово после общих («More Strength», «Total Damage») — обычный стат
  // зелья: «True Resistance Potion», «зелье Fire Resistance» — в базе «True Resistance IV Potion», «Fire Resistance I Potion»
  const potion = s => {
    const re = new RegExp(`^${esc(norm(s))}(?: [ivx]+)? potion$`);
    try { return (deps.searchItems?.(`${s} Potion`, { limit: 5 }) || []).some(x => re.test(norm(x.nameEn))); } catch { return false; }
  };
  const knownStat = s => STAT_SET.has(norm(s)) || STAT_OK.has(norm(s)) || isPower(s) || knownItem(s) || inLexicon(s) || potion(s);
  for (const m of plain.matchAll(STAT_PHRASE)) phrase(m, knownStat, 'stat', 'такого стата в игре нет (нет в списке статов сайта)');

  // 3. Числа профиля
  const m = ctx.member;
  if (m) {
    // HotM: уровни 1–10, в том числе «HotM 11–12», «HotM 10 — можно до 12»; «у тебя HotM 7» — против профиля
    const hotm = m.mining?.hotm;
    const hotmMax = hotm?.maxLevel || 10;
    // уровень — число сразу за словом («HotM 12», «HotM level 11») и вторая граница («HotM 10–12», «HotM 10 — можно до 12», «Подними HotM
    // до 12»); «Перк в HotM даёт +50 Mining Speed», «в Heart of the Mountain 17 перков», «HotM 7 даёт до 20 Mining Speed» — не уровень
    const COUNT = '(?![\\d%]|[.,]\\d|\\s*\\/|\\s*(?:перк|perk|слот|slot|очк|point|токен|token|узл|node|powder|порош|upgrade|апгрейд)|\\s*(?:k|K|M|млн|тыс|млрд|B)(?![a-zа-яё]))';
    // за второй границей не стат и не «за перк»: «до 20 Mining Speed», «до 20 скорости копания»
    const BOUND = '(?!\\s*(?:[A-Z][a-z]|за\\s|per\\s|скорост|удач|сил[аыу]|урон|прочн|опыт|xp\\b))';
    for (const h of text.matchAll(/(?<![\p{L}])(HotM|HOTM|Heart of the Mountain)(?![\p{L}])([^.;,\n]{0,40})/gu)) {
      // «HotM 7», «HotM level 7», «HotM у тебя 8», «Твой HotM — 8», «Your HotM is 9»
      const first = new RegExp(`^\\s*(?:(?:у тебя|у вас|сейчас|currently|is)\\s*)?(?:[—–:]\\s*)?(?:(?:level|уровень|lvl|ур\\.?|tier|тир)\\s*)?(\\d{1,2})${COUNT}`, 'i').exec(h[2]);
      const upTo = first
        ? new RegExp(`^\\s*(?:[-–—]\\s*)?(?:[\\p{L}]+\\s+){0,2}?(?:до|to|up to|[-–—])\\s*(\\d{1,2})${COUNT}${BOUND}`, 'iu').exec(h[2].slice(first[0].length))
        : new RegExp(`^\\s*(?:до|to|up to)\\s*(\\d{1,2})${COUNT}${BOUND}`, 'iu').exec(h[2]);
      for (const n of [first?.[1], upTo?.[1]].filter(Boolean)) if (Number(n) > hotmMax) add('profile', `HotM ${n}`, `у HotM уровни 1–${hotmMax}`);
      if (first) {
        const n = Number(first[1]);
        const end = h.index + h[1].length + first[0].length;
        const x = Object.assign([`${h[1]}${first[0]}`], { index: h.index });
        if (capClaim(text, h.index, end)) { if (n !== hotmMax && n <= hotmMax) add('profile', `HotM ${n}`, `у HotM уровни 1–${hotmMax}`); }
        else if (hotm?.level != null && n <= hotmMax && n !== hotm.level && claimAt(text, x)) add('profile', `HotM ${n}`, `в профиле HotM ${hotm.level}`);
      }
    }
    // «У тебя 8 уровень HotM», «Ты на 8 уровне HotM»
    if (hotm?.level != null) {
      for (const x of text.matchAll(/(?<![\d.,+−-])(\d{1,2})(?:-?(?:й|ый|ом|м))?\s+(?:уров(?:ень|н[а-яё]*)|level|lvl|tier|тир[а-яё]*)\s+(?:в\s+|of\s+|in\s+)?(?:HotM|HOTM|Heart of the Mountain)(?![\p{L}])/gu)) {
        const n = Number(x[1]);
        if (COUNT_BEFORE.test(text.slice(Math.max(0, x.index - 25), x.index))) continue;
        if (n > hotmMax) add('profile', `HotM ${n}`, `у HotM уровни 1–${hotmMax}`);
        else if (n !== hotm.level && profileClaim(text, x.index, x.index + x[0].length)) add('profile', `HotM ${n}`, `в профиле HotM ${hotm.level}`);
      }
    }
    // Скиллы, Catacombs и классы: невозможный уровень всегда, чужой уровень — когда это утверждение о профиле
    const skills = Object.entries(m.skills || {}).filter(([, s]) => !s?.apiMissing);
    // кап: максимум в игре, кап без покупок (CAP_RAISE.base) и кап игрока (tamingCap, farmingCap) — любое из них верно
    const capsOf = (k, s) => new Set([s.maxLevel, s.capMax, CAP_RAISE[k]?.base, CAP_RAISE[k]?.max, m[`${k}Cap`]].filter(v => v > 0));
    const levels = [
      ...skills.map(([k, s]) => [SKILLS[k] || s.name, { ...s, capMax: Math.max(s.capMax || 0, CAP_RAISE[k]?.max || 0) }, capsOf(k, s), CAP_RAISE[k]]),
      ...(m.dungeons?.catacombs ? [['Catacombs', { ...m.dungeons.catacombs, maxLevel: 50 }, new Set([50])]] : []),
      ...Object.entries(m.dungeons?.classes || {}).map(([k, c]) => [CLASSES[k], { level: c?.level, maxLevel: 50 }, new Set([50])]),
    ];
    const LV = '(?:level|уровень|lvl|ур\\.?)';
    const END = '(?![\\d%]|[.,]\\d|\\s*(?:%|\\/))';
    for (const [name, s, caps, raise] of levels) {
      if (!name || s?.level == null) continue;
      const max = Math.max(s.maxLevel || 0, s.capMax || 0); // Taming и Farming: кап поднимается до 60
      const capWhy = `у ${name} максимум ${max}${raise && raise.base < max ? ` (кап ${raise.base} поднимается до ${raise.max})` : ''}`;
      const N = esc(name);
      const forms = [
        // «Combat 45», «Combat level 45»: невозможный уровень помечается всегда
        [new RegExp(`${WB}${N}(?:\\s+${LV})?\\s+(\\d{1,3})${END}`, 'gu'), true],
        // «Combat у тебя 45», «Твой Catacombs — 25», «Your Catacombs level is 25», «Класс Archer у тебя 25»
        [new RegExp(`${WB}${N}(?:\\s+${LV})?\\s*(?:(?:у тебя|у вас|сейчас|currently|is)\\s*)?(?:[—–:]\\s*)?(?:${LV}\\s*)?(\\d{1,3})${END}(?!\\s*(?!уров(?:ень|н)|level|lvl|ур\\.)[\\p{L}])`, 'giu'), false],
        // «У тебя 45 Combat», «Ты на 25 уровне Catacombs» (не «50 Combat XP», не «2 Combat-предмета» и не «осталось 3 уровня Catacombs»;
        // не стат: «+45 Mining Speed», «+80 Fishing Speed», «0 Mage Reputation»)
        [new RegExp(`(?<![\\d.,+−-]|[+−-]\\s)(\\d{1,2})(?:-?(?:й|ый|ом|м))?\\s+(?:(?:уров(?:ень|н[а-яё]*)|level|lvl)\\s+)?(?:в\\s+|of\\s+|in\\s+)?${N}(?![\\p{L}\\p{N}_-])(?!\\s*(?:XP|exp|опыт)|\\s+(?:${STAT_TAIL}|Reputation|Rep|Collection|Minions?|Sacks?)(?![\\p{L}]))`, 'giu'), false, true],
      ];
      for (const [re, always, counted] of forms) {
        for (const x of text.matchAll(re)) {
          const n = Number(x[1]);
          if (counted && COUNT_BEFORE.test(text.slice(Math.max(0, x.index - 25), x.index))) continue;
          // «Кап Combat — 60», «Combat 60 — максимальный уровень»: сверяем с капом, а не с профилем
          if (capClaim(text, x.index, x.index + x[0].length)) {
            if (!caps.has(n)) add('profile', `${name} ${n}`, capWhy);
            continue;
          }
          const claim = claimAt(text, x);
          if (max && n > max && (always || claim)) add('profile', `${name} ${n}`, capWhy);
          else if (n !== s.level && claim) add('profile', `${name} ${n}`, `в профиле ${name} ${s.level}`);
        }
      }
    }
    // Slayers: «Blaze 0/9», «Revenant 7/9»; уровень — «Zombie Slayer 7», «Enderman Slayer level 5» («Revenant Horror 5» — тир босса)
    for (const [k, sl] of Object.entries(m.slayers || {})) {
      if (sl?.level == null) continue;
      const base = SLAYERS[k] || {};
      const names = [...new Set([base.name, base.name?.split(' ')[0], base.ru, sl.name, sl.name?.split(' ')[0]].filter(Boolean))].sort((a, b) => b.length - a.length);
      if (!names.length) continue;
      const alt = names.map(esc).join('|');
      const max = sl.maxLevel ?? 9;
      for (const x of text.matchAll(new RegExp(`${WB}(${alt})${WE}[^\\d\\n]{0,25}?(\\d)\\s*\\/\\s*(\\d)${WE}`, 'gu'))) {
        if (Number(x[2]) !== sl.level) add('profile', `${x[1]} ${x[2]}/${x[3]}`, `в профиле ${x[1]} ${sl.level}/${sl.maxLevel ?? x[3]}`);
      }
      // «Zombie Slayer 7», «Zombie Slayer у тебя 9», «Enderman level 5»
      for (const x of text.matchAll(new RegExp(`${WB}(${alt})\\s+(?:slayer\\s+(?:(?:у тебя|у вас|сейчас|is)\\s+)?(?:(?:level|уровень|lvl)\\s+)?|(?:level|уровень|lvl)\\s+)(\\d{1,2})(?![\\d%]|\\s*\\/)`, 'giu'))) {
        const n = Number(x[2]);
        const label = `${x[1]} Slayer ${n}`;
        if (n > max || (capClaim(text, x.index, x.index + x[0].length) && n !== max)) add('profile', label, `у ${x[1]} Slayer максимум ${max}`);
        else if (n !== sl.level && !capClaim(text, x.index, x.index + x[0].length) && claimAt(text, x)) add('profile', label, `в профиле ${x[1]} Slayer ${sl.level}`);
      }
    }
    // Fairy Souls: всего 295 (справочник), собрано — из профиля. «Осталось 50 из 295» — остаток, а не собранное
    // «Fairy Souls 245/295», «245 из 295 душ» — слово рядом и в той же фразе; «250 Fairy Souls из 295» — слово между числами
    const FAIRY_FORMS = [/(\d{1,3})\s*(?:\/|из)\s*(\d{2,3})/g, /(\d{1,3})\s+(?:Fairy Souls?|фейск[а-яё]*\s+душ[а-яё]*|душ[а-яё]*(?:\s+фей)?|фей)\s*(?:\/|из|of|out of)\s*(\d{2,3})(?!\d)/gi];
    const fairyHits = FAIRY_FORMS.flatMap((re, i) => [...text.matchAll(re)].map(x => Object.assign(x, { named: i === 1 })));
    const islands = fairyIslands(cat);
    for (const x of fairyHits) {
      const before = text.slice(Math.max(0, x.index - 30), x.index).split(/[.!?;\n]/).pop();
      const after = text.slice(x.index + x[0].length, x.index + x[0].length + 20).split(/[.!?;\n,]/)[0];
      const win = `${before} ${after}`;
      if ((!x.named && !/fairy|фе[йея]|душ/i.test(win)) || /enigma|rift|рифт/i.test(win)) continue;
      const a = Number(x[1]), b = Number(x[2]);
      // обмены у Tia: «Обменов Fairy Souls у Tia: 49 из 59» — по 5 душ за обмен
      const exTotal = FAIRY_TOTAL && FAIRY_PER_EXCHANGE ? Math.floor(FAIRY_TOTAL / FAIRY_PER_EXCHANGE) : null;
      if (exTotal && b === exTotal && /обмен|exchange|swap|Tia/i.test(clauseBefore(text, x.index) + after)) {
        const ex = m.fairySouls?.exchanges;
        const left = /осталось|остаётся|остается|ещё|еще|left|remaining/i.test(win);
        if (ex != null && a !== (left ? exTotal - ex : ex)) add('profile', `${a}/${b} обменов Fairy Souls`, `в профиле обменов ${ex} из ${exTotal}`);
        continue;
      }
      // остров: «В Hub больше всего Fairy Souls — 81 из 295» — число острова по справочнику, а не профиль
      const place = [...clauseBefore(text, x.index).matchAll(PLACE)].pop();
      if (place && !POSS.test(clauseBefore(text, x.index).slice(place.index))) {
        const isl = islands.get(norm(place[1]).replace(/^the /, ''));
        if (isl && b === FAIRY_TOTAL && a !== isl.count) add('profile', `${a} Fairy Souls (${isl.title})`, `по справочнику на ${isl.title} ${isl.count} Fairy Souls`);
        continue;
      }
      const rest = /(осталось|остаётся|остается|ещё|еще|не хватает|недостаёт|недостает|left|remaining|missing)[^\d]{0,12}$/i.test(before) || /^\s*(?:душ\s+)?(?:осталось|ещё|еще|не собран|left|remaining|missing|to go)/i.test(after);
      const got = m.fairySouls?.collected;
      if (FAIRY_TOTAL && Number(x[2]) !== FAIRY_TOTAL) add('profile', `${x[1]}/${x[2]} Fairy Souls`, `всего Fairy Souls ${FAIRY_TOTAL}${got != null ? `, в профиле ${got}` : ''}`);
      else if (!rest && got != null && Number(x[1]) !== got) add('profile', `${x[1]}/${x[2]} Fairy Souls`, `в профиле ${got}/${FAIRY_TOTAL}`);
      // «Осталось 60 из 295»: остаток — всего минус собранное
      else if (rest && got != null && FAIRY_TOTAL && Number(x[1]) !== FAIRY_TOTAL - got) add('profile', `осталось ${x[1]} из ${x[2]} Fairy Souls`, `в профиле собрано ${got}, осталось ${FAIRY_TOTAL - got}`);
    }
    // «У тебя 250 Fairy Souls», «Fairy Souls у тебя 250» — без «из 295», только утверждение о профиле
    const gotFs = m.fairySouls?.collected;
    if (gotFs != null) {
      const FS = '(?:Fairy Souls?|фейск[а-яё]*\\s+душ[а-яё]*|душ[а-яё]*\\s+фей)';
      const forms = [
        new RegExp(`(?<![\\d.,+−-]|[+−-]\\s)(\\d{1,3})\\s+${FS}(?!\\s*(?:\\/|из|of|out of)\\s*\\d)`, 'giu'),
        new RegExp(`${FS}\\s*(?:(?:у тебя|у вас|сейчас|currently|is)\\s*)?(?:[—–:]\\s*)?(\\d{1,3})(?![\\d%]|[.,]\\d|\\s*(?:\\/|из|of|out of))`, 'giu'),
      ];
      for (const re of forms) for (const x of text.matchAll(re)) {
        const n = Number(x[1]);
        const pre = text.slice(Math.max(0, x.index - 25), x.index);
        // «245 из 295 Fairy Souls», «245/295 Fairy Souls» — всего, «за каждые 5 Fairy Souls» — обмен, «осталось 50» — остаток
        if (n === gotFs || COUNT_BEFORE.test(pre) || /(?:за|per|every|кажд[а-яё]*|из|of|out of|\/)\s*$/i.test(pre)) continue;
        if (!POSS.test(x[0]) && !POSS.test(clauseBefore(text, x.index)) && !POSS_AFTER.test(nearAfter(text, x.index + x[0].length))) continue;
        if (claimAt(text, x)) add('profile', `${n} Fairy Souls`, `в профиле ${gotFs}${FAIRY_TOTAL ? `/${FAIRY_TOTAL}` : ''}`);
      }
    }
    // Музей: числа без данных или не те
    const mu = ctx.analysis?.museum;
    for (const x of text.matchAll(/(?:\bMuseum\b|музе[йяюе])[^\d\n]{0,30}?(\d[\d ]{0,5})\s*(?:\/|из)\s*(\d[\d ]{0,5})/gi)) {
      const a = Number(x[1].replace(/\s/g, '')), b = Number(x[2].replace(/\s/g, ''));
      if (!mu || mu.status !== 'ok') add('profile', `Museum ${a}/${b}`, mu?.status === 'off' ? 'музей скрыт в настройках API игрока, чисел нет' : 'данных музея нет');
      else if (a !== mu.donated || (mu.total && b !== mu.total)) add('profile', `Museum ${a}/${b}`, `в профиле сдано ${mu.donated} из ${mu.total}`);
    }
    // Networth: ±25% от расчёта сайта (цены за день меняются, грубые ошибки — нет)
    const nw = ctx.analysis?.gear?.networth?.total;
    if (nw > 0) {
      for (const x of text.matchAll(/(?:networth|net worth|нетворс|нетворт)[^\d\n]{0,20}?(\d[\d ]*(?:[.,]\d+)?)\s*(млрд|млн|тыс|billion|million|bn|b|m|k)?(?![a-zа-яё])/gi)) {
        const v = amount(x[1], x[2]);
        if (v && v > 1000 && Math.abs(v - nw) / nw > 0.25) add('profile', `networth ${x[1].trim()}${x[2] ? ` ${x[2]}` : ''}`, `по расчёту сайта ~${fmtB(nw)}`);
      }
    }
    // Accessory Power в утверждении о профиле: «у тебя 1060 AP», «1060 AP у тебя»
    if (m.magicalPower > 0) {
      // «+284 AP», «~100–135 AP», «→ 1180 AP» — прирост и цели, а не профиль
      // «1060 AP у тебя» и «у тебя Accessory Power 1200», «Your Accessory Power is 1200»
      const AP_FORMS = [/(?<![\d.,])(\d{3,4})\s*(?:AP|MP|Accessory Power|Magical Power)\b/g, /\b(?:AP|MP|Accessory Power|Magical Power)\s*(?:(?:у тебя|сейчас|is|currently)\s*)?(?:[—–:=]\s*)?(\d{3,4})(?![\d%]|[.,]\d)/g];
      for (const re of AP_FORMS) for (const x of text.matchAll(re)) {
        const n = Number(x[1]);
        const before = clauseBefore(text, x.index), after = nearAfter(text, x.index + x[0].length);
        if (/[-–~≈+→]\s*$/.test(before) || COND.test(before) || REQ.test(before) || GOAL.test(before) || REQ.test(after) || GOAL.test(after)) continue;
        if (!POSS.test(before) && !POSS.test(x[0]) && !POSS_AFTER.test(after)) continue;
        if (Math.abs(n - m.magicalPower) > Math.max(5, m.magicalPower * 0.01)) add('profile', `${n} AP`, `в профиле ${m.magicalPower} Accessory Power`);
      }
    }
    // SkyBlock Level: «Твой SkyBlock Level — 300», «У тебя 300 уровень SkyBlock» — против профиля (sbLevel: опыт / 100)
    if (m.sbLevel > 0) {
      const lvl = Math.floor(m.sbLevel);
      const SB = '(?:SkyBlock|SB)';
      const forms = [
        new RegExp(`(?<![\\p{L}])(?:${SB}\\s+(?:Level|level|lvl|уров[а-яё]*)|уров[а-яё]*\\s+(?:в\\s+)?${SB})\\s*(?:(?:у тебя|у вас|сейчас|currently|is)\\s*)?(?:[—–:]\\s*)?(\\d{1,3})(?![\\d%]|[.,]\\d)`, 'gu'),
        new RegExp(`(?<![\\d.,+−-])(\\d{1,3})(?:-?(?:й|ый|ом|м))?\\s+(?:уров[а-яё]*|level|lvl)\\s+(?:в\\s+)?${SB}(?![\\p{L}])`, 'gu'),
      ];
      for (const re of forms) for (const x of text.matchAll(re)) {
        const n = Number(x[1]);
        if (n !== lvl && !COUNT_BEFORE.test(text.slice(Math.max(0, x.index - 25), x.index)) && claimAt(text, x)) add('profile', `SkyBlock Level ${n}`, `в профиле SkyBlock Level ${lvl}`);
      }
    }
    // Essence: «У тебя 50 000 Dragon Essence» — против профиля (±10%: за день меняется)
    const ess = m.essence || {};
    if (Object.keys(ess).length) {
      const ESS = new RegExp(`(?<![\\d.,+−-])(\\d{1,3}(?:[  ,]\\d{3})*|\\d+(?:[.,]\\d+)?\\s*(?:k|K|тыс\\.?))\\s+(${Object.keys(ess).map(k => titleCase(k.toLowerCase())).join('|')})\\s+Essence`, 'gu');
      for (const x of text.matchAll(ESS)) {
        const raw = x[1].replace(/[  ]/g, '');
        const n = /k|тыс/i.test(raw) ? Number(raw.replace(/[^\d.,]/g, '').replace(',', '.')) * 1000 : Number(raw.replace(/,/g, ''));
        const have = ess[x[2].toUpperCase()] || 0;
        if (!Number.isFinite(n) || Math.abs(n - have) <= Math.max(100, have * 0.1)) continue;
        if (COUNT_BEFORE.test(text.slice(Math.max(0, x.index - 25), x.index)) || !POSS.test(clauseBefore(text, x.index) + x[0])) continue;
        if (claimAt(text, x)) add('profile', `${x[1]} ${x[2]} Essence`, `в профиле ${have} ${x[2]} Essence`);
      }
    }
  }
  // 4–6. Статы предметов, перековки и требования вещей — в тексте с распознанными ссылками
  const linked = links.text || text;
  const R = reforgeIndex(cat);
  try { itemStatClaims(linked, deps, m, add, R); } catch { /* без базы NEU не проверяем */ }
  try { reforgeClaims(linked, deps, cat, m, { knownItemFuzzy, inLexicon }, add); } catch { /* без справочника не проверяем */ }
  try { requirementClaims(linked, cat, add); } catch { /* без справочника не проверяем */ }
  try { floorClaims(linked, cat, add); } catch { /* без справочника не проверяем */ }
  return issues.slice(0, 10);
}

/** Утверждения «+N Стат» в куске текста: [{ v, word, from, at }] (from — начало, at — конец совпадения) */
function claimsIn(seg) {
  return [
    ...[...seg.matchAll(CLAIM_A)].map(c => ({ v: num(c[2]), word: c[3], from: c.index, at: c.index + c[0].length })),
    ...[...seg.matchAll(CLAIM_B)].map(c => ({ v: num(c[2]), word: c[1], from: c.index, at: c.index + c[0].length })),
  ];
}
const statWord = key => titleCase(Object.entries(STAT_KEY).find(([w, k]) => k === key && w.length > 3)?.[0] || key.replace(/_/g, ' '));

/** Статы, которые ответ приписывает предмету («[[MIDAS_STAFF|Midas Staff]] — +100 Damage»), против лора NEU и вещей игрока с этим id */
function itemStatClaims(text, deps, member, add, R = new Map()) {
  const items = deps.neuItems?.();
  if (!items?.get) return;
  const own = id => (member ? allItems(member).filter(i => i.id === id && i.lore) : []).map(i => itemStats(i.lore));
  const lore = id => { const it = items.get(id); return it?.lore ? itemStats(it.lore) : null; };
  for (const line of text.split('\n')) {
    const links = [...line.matchAll(LINK_G)];
    links.forEach((l, i) => {
      const id = l[1].trim(), label = (l[2] || l[1]).trim();
      const base = lore(id);
      if (!base || !Object.keys(base.world).length) return; // не снаряжение (материал, моб)
      let seg = line.slice(l.index + l[0].length, links[i + 1]?.index ?? line.length).slice(0, 160);
      const stop = /[.!?;](?!\d)/.exec(seg);
      if (stop) seg = seg.slice(0, stop.index);
      // перековка, камни, звёзды, книги где угодно во фразе («Перекуй [[…]] на Heroic: +40 Strength», «[[…]] с Fabled — +60 Strength»,
      // «Heroic [[…]] даёт…»): статы вещи там уже не лорные — не сверяем (перековку смотрит reforgeClaims). Слово, похожее на перековку,
      // само по себе не в счёт: «Great pick: [[HYPERION|…]] gives +500 Strength» сверяем
      const clause = `${clauseBefore(line, l.index)}${l[0]}${seg}`.replace(/\*\*/g, '');
      if (UPGRADE.test(clause) || reforgeMentions(clause, R).some(x => R.has(x.name.toLowerCase()))) return;
      // «Wise Dragon Armor», «[[WISE_WITHER_HELMET|Storm's Armor]] целиком» — может быть про весь сет: сравниваем и с частью, и с суммой частей
      const piece = /_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.exec(id);
      const parts = piece && (/armor|set|сет|брон|комплект/i.test(label) || WHOLE_SET.test(clause))
        ? ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(p => lore(id.replace(/_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/, `_${p}`))).filter(Boolean) : [];
      const sum = parts.length > 1 ? parts.reduce((acc, p) => { for (const [k, v] of Object.entries(p.world)) acc[k] = (acc[k] || 0) + v; return acc; }, {}) : null;
      const refs = [base.world, base.dungeon, ...(sum ? [sum] : []), ...own(id).flatMap(o => [o.world, o.dungeon])];
      for (const c of claimsIn(seg)) {
        const key = STAT_KEY[c.word.toLowerCase()];
        if (!key || !ITEM_KEYS.has(key) || !Number.isFinite(c.v) || /^\s*(за|per|each|кажд|\/)/i.test(seg.slice(c.at, c.at + 12))) continue;
        // прибавка или сравнение («ещё +40», «на 50 больше, чем у…», «в сумме») — не стат самой вещи
        if (RELATIVE.test(`${seg.slice(Math.max(0, c.from - 25), c.from)} ${seg.slice(c.at, c.at + 20)}`)) continue;
        const vals = refs.map(r => r?.[key]).filter(v => typeof v === 'number' && v > 0);
        if (!vals.length) add('item-stat', `${label}: ${c.v} ${c.word}`, `у ${label} по справочнику нет ${statWord(key)}`);
        else if (c.v < Math.min(...vals) * 0.65 || c.v > Math.max(...vals) * 1.5) add('item-stat', `${label}: ${c.v} ${c.word}`, `у ${label} по справочнику ${statWord(key)} ${base.world[key] ?? Math.min(...vals)}`);
      }
    });
  }
}

// Перековка в тексте. С глаголом или словом «перековка» название может быть и выдуманным: «перековка Heroic», «Перекуй [[…]] на Heroic»,
// «Reforge your … to Fabled», «Withered reforge». Без них — только известные справочнику: «[[HYPERION|Hyperion]] с Fabled»,
// «Terminator на Precise», «Поставь на [[…]] Heroic». Название — одно слово с заглавной, не начало имени («Wise Dragon Armor» — сет)
const RF_VERB = '(?:[Пп]ерековк[а-яё]*|[Пп]ерекуй(?:те)?|[Пп]ерекова[а-яё]*|[Пп]ерекуёшь|[Пп]ерекуешь|[Rr]eforg(?:e|es|ed|ing))';
// Название: одно слово с заглавной, с дефисом («Double-Bit») или два слова («Greater Spook» — проверяется по справочнику)
const RF_WORD = "[A-Z][A-Za-z'’]{2,}(?:-[A-Za-z'’]+)?";
const RF_NAME = `[«"“]?(${RF_WORD}(?:[ \\t]+${RF_WORD})?)(?![A-Za-z'’-]|[ \\t]+[A-Z])`;
const RF_EXPLICIT = [
  new RegExp(`${RF_VERB}[ \\t]+${RF_NAME}`, 'g'),
  new RegExp(`${RF_VERB}[^.!?;\\n]{0,60}?[ \\t](?:на|to|into|with)[ \\t]+${RF_NAME}`, 'g'),
  new RegExp(`(?<![A-Za-z'’-])((?:${RF_WORD}[ \\t]+)?${RF_WORD})[ \\t]+(?:reforge|перековк)`, 'g'),
  // «Лучшая перековка для лука — Deadeye»
  new RegExp(`${RF_VERB}[^.!?;\\n—–:]{0,40}?[ \\t]*[—–:][ \\t]*${RF_NAME}`, 'g'),
];
// Без глагола — только перековки справочника: «[[HYPERION|Hyperion]] с Fabled», «Поставь на [[…]] Heroic», «Heroic [[HYPERION|…]]»,
// «Precise на [[TERMINATOR|…]]», «Heroic даёт +50 Crit Damage», «Necrotic: +150 Intelligence», «Spiritual: [[TERMINATOR|…]] получит…»
const RF_KNOWN = [
  new RegExp(`(?:\\]\\]|[\\p{L}'’])[ \\t]+(?:с|со|with|на)[ \\t]+(?:перековкой[ \\t]+)?${RF_NAME}`, 'gu'),
  new RegExp(`[Пп]оставь(?:те)?[ \\t]+(?:на[ \\t]+(?:\\[\\[[^\\]\\n]*\\]\\]|[A-Z][\\w'’ ]{0,30}?)[ \\t]+)?${RF_NAME}`, 'g'),
  new RegExp("(?<![A-Za-z'’])([A-Z][A-Za-z'’]{2,})[ \\t]+(?:(?:на|on)[ \\t]+)?(?=\\[\\[)", 'g'),
  new RegExp("(?<![A-Za-z'’\\]])([A-Z][A-Za-z'’]{2,})(?:[ \\t]+(?:даёт|дает|дают|gives|grants|adds)(?![\\p{L}])|[ \\t]*[:—–][ \\t]*(?=[+-]?\\d|\\[\\[))", 'gu'),
  // «Fabled на Legendary мече даёт…», «Necrotic на всю броню: +2000…», «Spiritual on a Legendary bow» («Perfect for mage» — не перековка)
  new RegExp(`(?<![\\p{L}'’-])(${RF_WORD})(?=[ \\t]+(?:на|для|on)[ \\t])`, 'gu'),
];
// «+1 Strength за каждый уровень Catacombs» (Withered, Ancient) — прибавка за уровень, а не стат перековки («+500 Strength за 1M coins» — стат)
const PER_LEVEL = /^\s*(?:за\s+(?:кажд[а-яё]*\s+)?(?:уров|ур\.|lvl|level|catacombs|cata)|per\s+(?:catacombs\s+)?(?:level|lvl)|each\s+level|\/\s*(?:уров|ур\.|lvl|level))/i;
// Откуда у вещи статы сверх перековки: звёзды, книги, камни, зачарования, бонус Dungeons — тогда число во фразе не стат перековки
const BOOSTS = /камн|камен|\bgems?\b|звёзд|звезд|\bstars?\b|\bstarred\b|⚚|HPB|Hot Potato|Fuming|книг|\bbooks?\b|зачар|enchant|recomb|рекомб|питом|\bpets?\b|в Dungeons|в данж|in Dungeons|inside Dungeons|Catacombs-бонус|бонус(?:ом)? Catacombs|dungeon (?:bonus|stats)/i;
// Броня вообще: «Перекуй броню на Giant: +720 Health» — может быть и часть, и сумма 4 частей
const ARMOR_WORDS = /брон[яиюеё]|\barmou?r\b|част(?:и|ей|ям|ях)(?![а-яё])|\bpieces\b/i;

const perLevelCache = new WeakMap();
/**
 * Статы «за уровень Catacombs» у перековки: из описания её камня в справочнике (Wither Blood → Withered: «Grants +1 Strength
 * per Catacombs skill level», Precursor Gear → Ancient: Crit Damage). Map: стат → прибавка за уровень
 */
function perLevelStats(cat, reforgeId) {
  let idx = perLevelCache.get(cat);
  if (!idx) {
    idx = new Map();
    for (const e of cat?.edges || []) {
      if (e.type !== 'applies' || !String(e.to).startsWith('reforge:')) continue;
      const card = cat.items?.[String(e.from).replace(/^item:/, '')];
      for (const t of card?.effects || []) {
        for (const m of String(t).matchAll(/Grants \+([\d.]+) ([A-Z][A-Za-z ]+?) per Catacombs/g)) {
          const key = STAT_KEY[m[2].toLowerCase()];
          if (key) (idx.get(e.to) || idx.set(e.to, new Map()).get(e.to)).set(key, Number(m[1]));
        }
      }
    }
    perLevelCache.set(cat, idx);
  }
  return idx.get(reforgeId) || new Map();
}
/** Упоминания перековок: [{ name, at, explicit }] (at — где стоит название) */
function reforgeMentions(text, R) {
  const out = [];
  // два слова — перековка, только если она такая есть («Greater Spook»); иначе это имя («Ancient Rose», «Wise Dragon»).
  // В «The Fabled reforge», «Which reforge» перековка — слово перед «reforge»
  const push = (m, explicit, lastWord = false) => {
    let name = m[1].replace(/’/g, '\'');
    const words = name.split(/[ \t]+/);
    if (words.length > 1 && !R.has(norm(name))) {
      if (!lastWord) return;
      name = words.at(-1);
    }
    const at = m.index + m[0].replace(/’/g, '\'').lastIndexOf(name);
    if (!out.some(x => x.at === at)) out.push({ name, at, explicit });
  };
  // «перековка Legendary» — перековка; «Перековка Fabled на Legendary», «[[…]] с Legendary» — редкость
  RF_EXPLICIT.forEach((re, i) => {
    for (const m of text.matchAll(re)) {
      if (i === 1 && RARITY_WORDS.has(m[1].toLowerCase())) continue;
      // «Для Juju перековка Spiritual», «for Terminator reforge» — перед «перековкой» вещь, а не перековка
      if (i === 2 && /(?:для|for|на|у|of|from|от)\s+$/i.test(text.slice(Math.max(0, m.index - 8), m.index))) continue;
      push(m, true, i === 2);
    }
  });
  for (const re of RF_KNOWN) for (const m of text.matchAll(re)) {
    const low = norm(m[1]);
    if (R.has(low) && !RARITY_WORDS.has(low)) push(m, false);
  }
  return out.sort((a, b) => a.at - b.at);
}
/** Перековки: такой нет в справочнике — пометка; статы, которые ей приписаны, — против её статов по редкостям (и суммы со статами вещи) */
function reforgeClaims(text0, deps, cat, member, { knownItemFuzzy, inLexicon }, add) {
  const R = reforgeIndex(cat);
  if (!R.size) return;
  const text = text0.replace(/\*\*/g, ''); // «**Heroic** даёт…»
  const items = deps.neuItems?.();
  const mentions = reforgeMentions(text, R);
  const sentenceAt = p => p - clauseBefore(text, p).length; // начало фразы
  mentions.forEach(({ name, at, explicit }, i) => {
    const low = name.toLowerCase();
    const r = R.get(low);
    if (!r) {
      // не перековка, а вещь, редкость, стат, NPC или просто слово («Sword reforge», «reforge Hyperion», «перековка Legendary»)
      if (!explicit || LEAD.has(low) || NOT_REFORGE.has(low) || RARITY_WORDS.has(low) || STAT_SET.has(low) || knownItemFuzzy(name) || inLexicon(name) || catalogKnows(cat, name)) return;
      add('reforge', name, 'такой перековки в справочнике нет');
      return;
    }
    // две перековки в одной фразе («меч на Withered, а броню на Ancient: +27…»): чьё число — не понять, статы не сверяем
    if (mentions.some((o, j) => j !== i && R.has(o.name.toLowerCase()) && sentenceAt(o.at) === sentenceAt(at))) return;
    const after = at + name.length;
    const end = text.slice(after).search(/[.!?;\n](?!\d)/);
    const seg = text.slice(after, end < 0 ? undefined : after + end).slice(0, 160);
    // звёзды, книги, камни, бонус Dungeons — число про всю вещь, а не про перековку
    if (BOOSTS.test(clauseBefore(text, at) + seg)) return;
    // вещь в той же фразе: «Перекуй [[HYPERION|Hyperion]] на Heroic», «[[HYPERION|Hyperion]] с Fabled», «Fabled на [[…]]»
    const lastLink = [...clauseBefore(text, at).matchAll(LINK_G)].pop() || [...seg.matchAll(LINK_G)][0];
    const itemId = lastLink?.[1].trim();
    const itemLore = itemId && items?.get ? items.get(itemId)?.lore : null;
    const itemBase = itemLore ? itemStats(itemLore).world : null;
    const own = itemId && member ? allItems(member).filter(i => i.id === itemId && i.lore).map(i => itemStats(i.lore).world) : [];
    const per = perLevelStats(cat, r.id);
    const has = new Set([...Object.values(r.stats || {}).flatMap(o => Object.keys(o || {})), ...per.keys()]);
    if (!has.size) return;
    // перековка брони: «на каждую часть» — одна часть, «на сет», «на всю броню», «4 части» — сумма 4 частей, просто «броня» — и то и другое
    const armor = /ARMOR|HELMET|CHESTPLATE|LEGGINGS|BOOTS/i.test(JSON.stringify(r.appliesTo ?? ''));
    const sentence = clauseBefore(text, at) + seg;
    const pieces = !armor || PER_PIECE.test(sentence) ? 1 : WHOLE_SET.test(sentence) || ARMOR_WORDS.test(sentence) ? 4 : 1;
    // редкость во фразе («Withered на Legendary мече») — сверяем с её статами, а не с размахом от Common до Divine
    const rars = Object.keys(r.stats || {}).filter(k => new RegExp(`(?<![A-Za-z])${k}(?![A-Za-z])`, 'i').test(sentence));
    const byRarity = rars.length === 1 ? { [rars[0]]: r.stats[rars[0]] } : r.stats || {};
    const rarNote = rars.length === 1 ? `на ${titleCase(rars[0].toLowerCase())}` : 'по редкости';
    for (const c of claimsIn(seg)) {
      const key = STAT_KEY[c.word.toLowerCase()];
      if (!key || !Number.isFinite(c.v) || PER_LEVEL.test(seg.slice(c.at, c.at + 24))) continue;
      // прибавка за уровень Catacombs (до 50 уровня, на броне — до 4 частей) поверх статов по редкости и статов самой вещи
      // («[[HYPERION|Hyperion]] с Withered: +312 Strength (150 своих + 135 + 27 за Catacombs)»)
      if (per.has(key)) {
        const own0 = Math.max(0, ...Object.values(byRarity).map(o => o?.[key] || 0));
        const item0 = Math.max(itemBase?.[key] || 0, ...own.map(o => o[key] || 0));
        const top = (per.get(key) * 50 + own0) * (armor ? 4 : 1) + item0;
        if (c.v > top * 1.5) add('reforge', `${r.title}: ${c.v} ${c.word}`, `у перековки ${r.title} ${statWord(key)} — +${per.get(key)} за уровень Catacombs${own0 ? ` и ${own0} ${rarNote}` : ''}${item0 ? `, у ${lastLink?.[2] || itemId} своих ${item0}` : ''}`);
        continue;
      }
      if (!has.has(key)) {
        if (itemBase?.[key] || own.some(o => o[key])) continue; // стат самой вещи
        add('reforge', `${r.title}: ${c.v} ${c.word}`, `у перековки ${r.title} нет ${statWord(key)}, по справочнику: ${[...has].map(statWord).join(', ')}`);
        continue;
      }
      // перековка сама по себе, вещь без перековки, вещь с перековкой, вещь игрока (в её лоре перековка уже есть)
      const vals = Object.values(byRarity).map(o => o?.[key]).filter(v => typeof v === 'number' && v > 0);
      if (!vals.length) continue; // на этой редкости стата нет в данных — не гадаем
      const base = itemBase?.[key] || 0;
      const sums = base ? [base, ...vals.map(v => base + v)] : [];
      const all = [...vals, ...sums, ...own.map(o => o[key]).filter(v => v > 0)];
      if (c.v > Math.max(...all) * pieces * 1.5 || c.v < Math.min(...all) * 0.65) {
        const range = vals.length > 1 ? `от ${Math.min(...vals)} до ${Math.max(...vals)}` : `${vals[0]}`;
        add('reforge', `${r.title}: ${c.v} ${c.word}`, `у перековки ${r.title} ${statWord(key)} ${range} (${rarNote}${armor ? ', за часть брони' : ''})${base ? `, у ${lastLink[2] || itemId} без перековки ${base}` : ''}`);
      }
    }
  });
}

const floorReqCache = new WeakMap();
/** Требования этажа: id узлов, из которых идёт requires в floor:<код> */
function floorReqs(cat, code) {
  let idx = floorReqCache.get(cat);
  if (!idx) {
    idx = new Map();
    for (const e of cat.edges || []) {
      if (e.type !== 'requires' || !/^floor:/.test(e.to)) continue;
      const list = idx.get(e.to) || idx.set(e.to, []).get(e.to);
      if (!list.includes(e.from)) list.push(e.from);
    }
    floorReqCache.set(cat, idx);
  }
  return idx.get(`floor:${code}`) || [];
}
/**
 * Что нужно для этажа с учётом цепочки этажей (F7 → F6 → … → F0: Combat 15): по каждому виду требования — самое высокое.
 * «Для F7 нужен Combat 15» верно (вход в Dungeons), «Для F7 нужен Catacombs 14» — нет (F7 — Catacombs 24)
 */
function floorNeeds(cat, code) {
  const top = new Map(), seen = new Set(), stack = [code];
  while (stack.length) {
    const c = stack.pop();
    if (seen.has(c)) continue;
    seen.add(c);
    for (const id of floorReqs(cat, c)) {
      if (id.startsWith('floor:')) { stack.push(id.slice(6)); continue; }
      const p = /^(.*:)(\d+)$/.exec(id);
      if (p && !(Number(top.get(p[1])?.split(':').pop()) >= Number(p[2]))) top.set(p[1], id);
    }
  }
  return top; // префикс вида («catacombs:», «skill:combat:») → узел
}

/** Требования вещей: «[[JUJU_SHORTBOW|Juju Shortbow]] требует Enderman Slayer 7» — против requires и dungeonRequires вещи (этаж — с его цепочкой) */
function requirementClaims(text, cat, add) {
  if (!cat?.items) return;
  for (const line of text.split('\n')) {
    const links = [...line.matchAll(LINK_G)];
    links.forEach((l, i) => {
      const id = l[1].trim(), label = (l[2] || l[1]).trim();
      const card = cat.items[id];
      const reqs = [...(card?.requires || []), ...(card?.dungeonRequires || [])].map(r => r.node).filter(node => typeof node === 'string');
      if (!reqs.length) return;
      let seg = line.slice(l.index + l[0].length, links[i + 1]?.index ?? line.length).slice(0, 160);
      const stop = /[.!?;](?!\d)/.exec(seg);
      if (stop) seg = seg.slice(0, stop.index);
      // «[[HYPERION|…]] требует F7, а для M3 нужен Catacombs 28» — дальше речь не о вещи: о другом этаже или после «, а»
      const cut = SEG_CUT.exec(seg);
      if (cut) seg = seg.slice(0, cut.index);
      // «требует F7» — значит и то, что нужно для F7 (Catacombs 24)
      const viaFloor = reqs.filter(node => node.startsWith('floor:')).flatMap(node => [...floorNeeds(cat, node.slice(6)).values()]);
      for (const x of seg.matchAll(REQ_CLAIM)) {
        const prefix = REQ_PREFIX.get(x[1].toLowerCase());
        const n = Number(x[2]);
        const known = [...reqs, ...viaFloor].filter(node => node.startsWith(prefix));
        if (!known.length || known.some(node => Number(node.slice(prefix.length)) === n)) continue;
        const says = [
          card.requires?.length && card.requires.map(r => nameOf(cat, r.node)).join(', '),
          card.dungeonRequires?.length && `${dungeonReqLabel(card).toLowerCase()}: ${card.dungeonRequires.map(r => nameOf(cat, r.node)).join(', ')}`,
          viaFloor.length && `этаж — с ${viaFloor.filter(node => node.startsWith(prefix)).map(node => nameOf(cat, node)).join(', ')}`,
        ].filter(Boolean);
        add('requirement', `${label}: ${x[1]} ${n}`, `по справочнику ${label} требует ${says.join('; ')}`);
      }
    });
  }
}

// Этажи Catacombs: «Combat 30 нужен для F5», «для F5 нужен Catacombs 20», «F5 требует Catacombs 20», «Master Mode 7 требует Catacombs 40»,
// «Чтобы зайти на F7, нужен Catacombs 30», «F7 доступен с Catacombs 30», «To enter F7 you need Catacombs 30» — против требований этажа в справочнике
// Этаж: F7, M7, Floor 7, этаж 7, Master Mode 7, «Master Mode Floor 7» и «MM Floor 3» (это M7 и M3), Entrance (F0)
const FLOOR_TOKEN = '(?:(?:Master Mode|MM|мм)\\s*(?:Floor\\s*|этаж[а-яё]*\\s*)?(?<fm>[1-7])|(?<fk>[FM])(?<fa>[0-7])|(?<!(?:Master Mode|MM|мм)\\s*)(?:Floor|этаж[а-яё]*)\\s+(?<fb>[0-7])|(?<fe>Entrance))(?![\\p{L}\\p{N}])';
const floorCode = g => (g.fm ? `M${g.fm}` : g.fe ? 'F0' : `${(g.fk || 'F').toUpperCase()}${g.fa ?? g.fb}`);
const REQ_SKILL = `(?<skill>${REQ_NAMES})(?:\\s+slayer)?(?:\\s+(?:level|уровень|lvl|ур\\.?))?\\s+(?<n>\\d{1,2})(?!\\d)`;
// «на 31 уровне Catacombs», «at level 31 Catacombs»
const REQ_SKILL_REV = `(?<n>\\d{1,2})(?:-?(?:м|ом|й|ый|го))?\\s+(?:уровн[а-яё]*|level)\\s+(?:в\\s+|of\\s+)?(?<skill>${REQ_NAMES})(?![\\p{L}])`;
const AT_LEAST = '(?:(?:минимум|как минимум|хотя бы|at least|minimum)\\s+)?';
const YOU = '(?:(?:тебе|вам|you)\\s+)?';
const FLOOR_CLAIMS = [
  new RegExp(`${WB}${REQ_SKILL}\\s+(?:нуж[а-яё]*|требу[а-яё]*|needed|required|is required)\\s+(?:для|for|to enter|to unlock)\\s+${FLOOR_TOKEN}`, 'giu'),
  new RegExp(`(?:для|for)\\s+${FLOOR_TOKEN}\\s+${YOU}(?:нуж[а-яё]*|требу[а-яё]*|need(?:s|ed)?|require[sd]?)\\s+${AT_LEAST}${REQ_SKILL}`, 'giu'),
  new RegExp(`${WB}${FLOOR_TOKEN}\\s+(?:требует|нужен|needs|requires|открывается\\s+(?:с|на|после)|unlocks\\s+at)\\s+${AT_LEAST}${REQ_SKILL}`, 'giu'),
  new RegExp(`(?:чтобы\\s+(?:зайти|попасть|войти|открыть|пройти)\\s+(?:на|в)|to\\s+(?:enter|unlock|access|run|do))\\s+${FLOOR_TOKEN},?\\s+${YOU}(?:нуж[а-яё]*|требу[а-яё]*|need|require)\\s+${AT_LEAST}${REQ_SKILL}`, 'giu'),
  new RegExp(`${WB}${FLOOR_TOKEN}\\s+(?:доступ[а-яё]*|открыва[а-яё]*|is available|unlocks|opens)\\s+(?:с|на|после|from|at|with)\\s+${REQ_SKILL}`, 'giu'),
  // «Нужен Catacombs 30 для F7», «You need Catacombs 30 for F7»
  new RegExp(`(?:нуж[а-яё]*|требу[а-яё]*|need(?:s|ed)?|require[sd]?)\\s+${AT_LEAST}${REQ_SKILL}\\s+(?:для|for|to enter|to unlock|to do|to run)\\s+${FLOOR_TOKEN}`, 'giu'),
  // «M4 открывается на 31 уровне Catacombs»
  new RegExp(`${WB}${FLOOR_TOKEN}\\s+(?:открыва[а-яё]*|доступ[а-яё]*|unlocks|opens)\\s+(?:с|на|после|at|from)\\s+${REQ_SKILL_REV}`, 'giu'),
  // «На M6 пускают с Catacombs 38»
  new RegExp(`(?:на|в|on|into)\\s+${FLOOR_TOKEN}\\s+(?:пускают|пустят|допускают|можно\\s+(?:зайти|попасть|войти)|заходят)\\s+(?:с|от|at|from|with)\\s+${AT_LEAST}${REQ_SKILL}`, 'giu'),
];
// Список требований: «Требования Master Mode: M1 — Catacombs 24, M2 — 26», «- F6 — Catacombs 19» под заголовком о требованиях
const REQ_HEAD = /требован|нуж[нео]|requir|unlock|открыва|доступ|вход/i;
const FLOOR_PAIR = new RegExp(`${FLOOR_TOKEN}\\s*[—–:-]\\s*(?:(?<skill>${REQ_NAMES})(?:\\s+(?:level|уровень|lvl))?\\s+)?(?<n>\\d{1,2})(?=\\s*(?:[,;.)\\n]|$|\\s(?:и|and)\\s))`, 'giu');
const SKILL_ANY = new RegExp(`${WB}(${REQ_NAMES})${WE}`, 'giu');
const SEG_CUT = new RegExp(`,\\s*(?:а|но|зато|whereas|while|but)(?!\\s+(?:также|и|also))\\s|(?:для|for|на|в|on|in|to)\\s+${FLOOR_TOKEN}`, 'iu');
function floorClaims(text, cat, add) {
  if (!cat?.edges?.length) return;
  const check = (code, skill, n) => {
    const reqs = floorReqs(cat, code);
    const prefix = REQ_PREFIX.get(String(skill).toLowerCase());
    if (!reqs.length || !prefix) return;
    // такого вида требования у этажа нет совсем («Для F5 нужен Mining 20») — тоже пометка
    const need = floorNeeds(cat, code).get(prefix);
    if (need && Number(need.slice(prefix.length)) === n) return;
    const chain = need && !reqs.includes(need) ? `; ${nameOf(cat, need)} — по цепочке этажей` : '';
    const label = code === 'F0' ? `Entrance (F0)` : code;
    add('requirement', `${label}: ${skill} ${n}`, `по справочнику ${label} требует ${reqs.map(id => nameOf(cat, id)).join(', ')}${chain}`);
  };
  for (const re of FLOOR_CLAIMS) for (const x of text.matchAll(re)) check(floorCode(x.groups), x.groups.skill, Number(x.groups.n));
  for (const x of text.matchAll(FLOOR_PAIR)) {
    const sentence = clauseBefore(text, x.index);
    if (!REQ_HEAD.test(sentence + x[0]) && !REQ_HEAD.test(listHeading(text, x.index))) continue;
    // вид требования: назван в паре, иначе — последний названный во фразе или в заголовке списка («M2 — 26» после «M1 — Catacombs 24»)
    const skill = x.groups.skill || [...`${listHeading(text, x.index)} ${sentence}`.matchAll(SKILL_ANY)].pop()?.[1];
    if (skill) check(floorCode(x.groups), skill, Number(x.groups.n));
  }
}

/** Список замечаний для модели (просьба сверить и переписать ответ) */
export function issuesForModel(issues) {
  return issues.map(i => `- «${i.text}»: ${i.why}`).join('\n');
}

/** Пометка под ответом, если и после переписывания что-то осталось: что именно и почему (по-русски — с причиной) */
export function leftoverNote(issues, lang = 'ru') {
  if (!issues?.length) return '';
  if (lang === 'en') return `\n\n(Not verified against the site's reference: ${issues.map(i => i.text).join(', ')}.)`;
  return `\n\n(Сайт не подтвердил: ${issues.map(i => (i.why ? `${i.text} — ${i.why}` : i.text)).join('; ')}.)`;
}
