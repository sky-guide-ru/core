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
import { itemStats } from '../../calc/stats.js';
import { STAT_NAMES } from '../../items-ru/lib/terms.js';
import { SKILLS, SLAYERS, CLASSES } from '../../../i18n/ru.js';
import { powerOf } from '../../catalog/powers.js';
import { CAP_RAISE } from '../../lib/profile-mode.js';
import { nameOf } from '../../catalog/fact.js';
import NPC_FACTS from '../../catalog/data/npc-facts.json' with { type: 'json' };

// Всего Fairy Souls — из справочника (вики Fairy_Soul), а не числом в коде
const FAIRY_TOTAL = NPC_FACTS.TIA_THE_FAIRY_NPC?.fairySoulsTotal || null;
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
const STAT_SET = new Set(STAT_NAMES.map(norm));
const RARITY_WORDS = new Set(['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'divine', 'special']);
// Слова перед «reforge», которые не название перековки: «Sword reforge», «Best reforge»
const NOT_REFORGE = new Set(['sword', 'swords', 'bow', 'bows', 'armor', 'armour', 'weapon', 'weapons', 'accessory', 'accessories', 'talisman', 'pickaxe', 'drill', 'rod', 'tool', 'tools', 'equipment', 'stone', 'stones', 'anvil']);

// Статы предмета в ответе: «Midas Staff — +100 Damage, +30 Int» сверяем с лором NEU и с вещами игрока
const STAT_KEY = {
  damage: 'damage', dmg: 'damage', strength: 'strength', str: 'strength', 'crit damage': 'crit_damage', 'crit dmg': 'crit_damage', cd: 'crit_damage',
  'crit chance': 'crit_chance', cc: 'crit_chance', intelligence: 'intelligence', int: 'intelligence', health: 'health', hp: 'health',
  defense: 'defense', def: 'defense', 'true defense': 'true_defense', ferocity: 'ferocity', fero: 'ferocity', 'ability damage': 'ability_damage',
  'magic find': 'magic_find', mf: 'magic_find', 'attack speed': 'attack_speed', 'bonus attack speed': 'attack_speed',
};
const STAT_WORDS = Object.keys(STAT_KEY).sort((a, b) => b.length - a.length).join('|');
const NUM = '(\\d+(?:,\\d{3})*(?:[.,]\\d+)?)'; // «1,000» — тысячи, «1,5» — дробь, запятая после числа — не его часть
const CLAIM_A = new RegExp(`([+-])\\s?${NUM}\\s*%?\\s*(${STAT_WORDS})(?![\\w'])`, 'gi'); // «+80 Int», «+8% Attack Speed»
const CLAIM_B = new RegExp(`(?<![\\w'])(${STAT_WORDS})\\s*(?::\\s*[+-]?|[+])\\s?${NUM}`, 'gi'); // «Strength: 150», «Strength +150»
// Откуда у вещи бывают статы сверх лора: перековка, камни, звёзды, книги — в такой фразе статы вещи не сверяем
const UPGRADE = /перековк|reforge|камн|камен|gem|звёзд|звезд|star|HPB|Hot Potato|Fuming|книг|book|зачар|enchant|recomb|рекомб|питом|pet\b/i;
// Прибавка или сравнение, а не стат вещи: «даёт ещё +40», «на 50 больше», «в сумме +300», «+20, чем у Valkyrie»
const RELATIVE = /(ещё|еще|больше|меньше|разниц|прирост|прибав|добав|сверху|поверх|итого|в сумме|всего|вместе|с учётом|с учетом|чем|против|\bvs\b|\bmore\b|\bless\b|\bextra\b|on top|in total|\btotal\b|difference|\bthan\b)/i;
const LINK_G = /\[\[([^\]|\n]{1,80})(?:\|([^\]\n]{1,80}))?\]\]/g;
const num = s => Number(/,\d{3}(?!\d)/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.'));
const titleCase = w => w.replace(/\b\w/g, ch => ch.toUpperCase());

// Числа профиля
const POSS = /(у тебя|у вас|у него|у неё|у нее|у друга|у игрока|тво[йяеи]|ваш[аеи]?|сейчас|текущ|your|you have|you're|you are|currently)/i;
const POSS_AFTER = /^\s*(?:[-–—:]\s*)?(?:у тебя|у вас|у него|у неё|у нее|у друга|сейчас|currently|you have|right now)/i;
const REQ = /(нуж|треб|откро|открыва|минимум|хотя бы|(^|[\s(])(с|от|до|после|ради|для)\s|need|require|unlock|at least|minimum|from |after |until |reach)/i;
// Цель, а не то, что есть: «следующий рубеж — Combat 30», «Combat 30 — цель», «подними до…»
const GOAL = /(цел[ьиюе]|рубеж|подним|подтян|качай|прокач|докач|догна|дотян|следующ|ближайш|станет|будет|target|goal|next|aim|get to|push)/i;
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
/**
 * Похоже на утверждение о профиле: «у тебя Taming 6», «Combat 50 у тебя», «- **Taming 6**», а не требование
 * («нужен Combat 22», «Combat 30 нужен для F5») и не цель («следующий рубеж — Combat 30», «- **Combat 30** — цель»)
 */
function profileClaim(text, start, end) {
  const before = clauseBefore(text, start), after = nearAfter(text, end);
  if (REQ.test(before) || GOAL.test(before) || REQ.test(after) || GOAL.test(after)) return false;
  if (POSS.test(before) || POSS_AFTER.test(after)) return true;
  const line = lineAt(text, start);
  return boldBullet(text, start) && !GOAL.test(line) && !REQ.test(line.slice(line.indexOf('**')));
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
// Названия требований: скиллы, Catacombs, слееры → префикс узла справочника (skill:combat:, catacombs:, slayer:enderman:)
const REQ_PREFIX = new Map([
  ...Object.entries(SKILLS).map(([k, n]) => [n.toLowerCase(), `skill:${k}:`]),
  ['catacombs', 'catacombs:'],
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
  // «Necron Armor» без 's и «Necrons Armor» — то же, что Necron's Armor
  const knownItemFuzzy = name => {
    if (knownItem(name)) return true;
    const w = String(name).replace(/’/g, '\'').split(' ');
    if (w.length < 2) return false;
    w[0] = /'s$/i.test(w[0]) ? w[0].slice(0, -2) : /s$/i.test(w[0]) ? `${w[0].slice(0, -1)}'s` : `${w[0]}'s`;
    return knownItem(w.join(' '));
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

  // 2. Статы, которых нет в игре. Power у Maxwell («Silky Power») — настоящее название
  const isPower = s => { const p = /^(\w+) Power$/i.exec(String(s).trim()); return !!(p && powerOf(p[1])); };
  // одно слово после общих («More Strength», «Total Damage») — обычный стат
  const knownStat = s => STAT_SET.has(norm(s)) || STAT_OK.has(norm(s)) || isPower(s) || knownItem(s) || inLexicon(s);
  for (const m of plain.matchAll(STAT_PHRASE)) phrase(m, knownStat, 'stat', 'такого стата в игре нет (нет в списке статов сайта)');

  // 3. Числа профиля
  const m = ctx.member;
  if (m) {
    // HotM: уровни 1–10, в том числе «HotM 11–12», «HotM 10 — можно до 12»; «у тебя HotM 7» — против профиля
    const hotm = m.mining?.hotm;
    const hotmMax = hotm?.maxLevel || 10;
    for (const h of text.matchAll(/(?<![\p{L}])(HotM|HOTM|Heart of the Mountain)(?![\p{L}])([^.;,\n]{0,40})/gu)) {
      for (const n of h[2].matchAll(/(?<![\d.,])(\d{1,3})(?![\d%]|[.,]\d|\s\d|\s*(?:%|k|K|M|млн|тыс|млрд|B)(?![a-zа-яё]))/gi)) {
        if (Number(n[1]) > hotmMax) add('profile', `HotM ${n[1]}`, `у HotM уровни 1–${hotmMax}`);
      }
      const first = /^\s*(?:(?:level|уровень|lvl|ур\.?|tier|тир)\s*)?(\d{1,2})(?![\d%]|[.,]\d|\s*\/)/i.exec(h[2]);
      if (first && hotm?.level != null) {
        const n = Number(first[1]);
        if (n <= hotmMax && n !== hotm.level && profileClaim(text, h.index, h.index + h[1].length + first[0].length)) add('profile', `HotM ${n}`, `в профиле HotM ${hotm.level}`);
      }
    }
    // Скиллы, Catacombs и классы: невозможный уровень всегда, чужой уровень — когда это утверждение о профиле
    const skills = Object.entries(m.skills || {}).filter(([, s]) => !s?.apiMissing);
    const levels = [
      ...skills.map(([k, s]) => [SKILLS[k] || s.name, { ...s, capMax: Math.max(s.capMax || 0, CAP_RAISE[k]?.max || 0) }]),
      ...(m.dungeons?.catacombs ? [['Catacombs', { ...m.dungeons.catacombs, maxLevel: 50 }]] : []),
      ...Object.entries(m.dungeons?.classes || {}).map(([k, c]) => [CLASSES[k], { level: c?.level, maxLevel: 50 }]),
    ];
    for (const [name, s] of levels) {
      if (!name || s?.level == null) continue;
      const max = Math.max(s.maxLevel || 0, s.capMax || 0); // Taming и Farming: кап поднимается до 60
      const re = new RegExp(`${WB}${esc(name)}(?:\\s+(?:level|уровень|lvl|ур\\.?))?\\s+(\\d{1,3})(?![\\d%]|[.,]\\d|\\s*(?:%|\\/))`, 'gu');
      for (const x of text.matchAll(re)) {
        const n = Number(x[1]);
        if (max && n > max) add('profile', `${name} ${n}`, `у ${name} максимум ${max}`);
        else if (n !== s.level && profileClaim(text, x.index, x.index + x[0].length)) add('profile', `${name} ${n}`, `в профиле ${name} ${s.level}`);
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
      for (const x of text.matchAll(new RegExp(`${WB}(${alt})\\s+(?:slayer\\s+(?:(?:level|уровень|lvl)\\s+)?|(?:level|уровень|lvl)\\s+)(\\d{1,2})(?![\\d%]|\\s*\\/)`, 'giu'))) {
        const n = Number(x[2]);
        const label = `${x[1]} Slayer ${n}`;
        if (n > max) add('profile', label, `у ${x[1]} Slayer максимум ${max}`);
        else if (n !== sl.level && profileClaim(text, x.index, x.index + x[0].length)) add('profile', label, `в профиле ${x[1]} Slayer ${sl.level}`);
      }
    }
    // Fairy Souls: всего 295 (справочник), собрано — из профиля. «Осталось 50 из 295» — остаток, а не собранное
    for (const x of text.matchAll(/(\d{1,3})\s*(?:\/|из)\s*(\d{2,3})/g)) {
      // «Fairy Souls 245/295», «245 из 295 душ» — слово рядом и в той же фразе
      const before = text.slice(Math.max(0, x.index - 30), x.index).split(/[.!?;\n]/).pop();
      const after = text.slice(x.index + x[0].length, x.index + x[0].length + 20).split(/[.!?;\n,]/)[0];
      const win = `${before} ${after}`;
      if (!/fairy|фе[йея]|душ/i.test(win) || /enigma|rift|рифт/i.test(win)) continue;
      const rest = /(осталось|остаётся|остается|ещё|еще|не хватает|недостаёт|недостает|left|remaining|missing)[^\d]{0,12}$/i.test(before) || /^\s*(?:душ\s+)?(?:осталось|ещё|еще|не собран|left|remaining|missing|to go)/i.test(after);
      const got = m.fairySouls?.collected;
      if (FAIRY_TOTAL && Number(x[2]) !== FAIRY_TOTAL) add('profile', `${x[1]}/${x[2]} Fairy Souls`, `всего Fairy Souls ${FAIRY_TOTAL}${got != null ? `, в профиле ${got}` : ''}`);
      else if (!rest && got != null && Number(x[1]) !== got) add('profile', `${x[1]}/${x[2]} Fairy Souls`, `в профиле ${got}/${FAIRY_TOTAL}`);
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
      for (const x of text.matchAll(/(?<![\d.,])(\d{3,4})\s*(?:AP|MP|Accessory Power|Magical Power)\b/g)) {
        const n = Number(x[1]);
        const before = clauseBefore(text, x.index);
        if (/[-–~≈+→]\s*$/.test(before) || REQ.test(before) || GOAL.test(before)) continue;
        if (!POSS.test(before) && !POSS_AFTER.test(nearAfter(text, x.index + x[0].length))) continue;
        if (Math.abs(n - m.magicalPower) > Math.max(5, m.magicalPower * 0.01)) add('profile', `${n} AP`, `в профиле ${m.magicalPower} Accessory Power`);
      }
    }
  }
  // 4–6. Статы предметов, перековки и требования вещей — в тексте с распознанными ссылками
  const linked = links.text || text;
  try { itemStatClaims(linked, deps, m, add); } catch { /* без базы NEU не проверяем */ }
  try { reforgeClaims(linked, deps, cat, { knownItemFuzzy, inLexicon }, add); } catch { /* без справочника не проверяем */ }
  try { requirementClaims(linked, cat, add); } catch { /* без справочника не проверяем */ }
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
function itemStatClaims(text, deps, member, add) {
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
      // перековка, камни, звёзды, книги: статы вещи в такой фразе уже не лорные — не сверяем (перековку смотрит reforgeClaims)
      if (UPGRADE.test(seg)) return;
      // «Wise Dragon Armor» — может быть про весь сет: сравниваем и с нагрудником, и с суммой частей
      const parts = /_CHESTPLATE$/.test(id) && /armor|set|сет|брон/i.test(label) ? ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(p => lore(id.replace(/_CHESTPLATE$/, `_${p}`))).filter(Boolean) : [];
      const sum = parts.length > 1 ? parts.reduce((acc, p) => { for (const [k, v] of Object.entries(p.world)) acc[k] = (acc[k] || 0) + v; return acc; }, {}) : null;
      const refs = [base.world, base.dungeon, ...(sum ? [sum] : []), ...own(id).flatMap(o => [o.world, o.dungeon])];
      for (const c of claimsIn(seg)) {
        const key = STAT_KEY[c.word.toLowerCase()];
        if (!key || !Number.isFinite(c.v) || /^\s*(за|per|each|кажд|\/)/i.test(seg.slice(c.at, c.at + 12))) continue;
        // прибавка или сравнение («ещё +40», «на 50 больше, чем у…», «в сумме») — не стат самой вещи
        if (RELATIVE.test(`${seg.slice(Math.max(0, c.from - 25), c.from)} ${seg.slice(c.at, c.at + 20)}`)) continue;
        const vals = refs.map(r => r?.[key]).filter(v => typeof v === 'number' && v > 0);
        if (!vals.length) add('item-stat', `${label}: ${c.v} ${c.word}`, `у ${label} по справочнику нет ${statWord(key)}`);
        else if (c.v < Math.min(...vals) * 0.65 || c.v > Math.max(...vals) * 1.5) add('item-stat', `${label}: ${c.v} ${c.word}`, `у ${label} по справочнику ${statWord(key)} ${base.world[key] ?? Math.min(...vals)}`);
      }
    });
  }
}

// «перековка Heroic», «reforge to Fabled», «Withered reforge», «перековку на Spiritual»
const REFORGE_MENTION = /(?:[Пп]ерековк[а-яё]*|[Rr]eforge[sd]?)\s+(?:на\s+|to\s+|with\s+)?[«"“]?([A-Z][A-Za-z'’]{2,})|([A-Z][A-Za-z'’]{2,})\s+(?:reforge|перековк)/g;
/** Перековки: такой нет в справочнике — пометка; статы, которые ей приписаны, — против её статов по редкостям */
function reforgeClaims(text, deps, cat, { knownItemFuzzy, inLexicon }, add) {
  const R = reforgeIndex(cat);
  if (!R.size) return;
  const items = deps.neuItems?.();
  for (const m of text.matchAll(REFORGE_MENTION)) {
    const name = (m[1] || m[2]).replace(/’/g, '\'');
    const low = name.toLowerCase();
    const r = R.get(low);
    if (!r) {
      // не перековка, а вещь, редкость, стат, NPC или просто слово («Sword reforge», «reforge Hyperion», «перековка Legendary»)
      if (LEAD.has(low) || NOT_REFORGE.has(low) || RARITY_WORDS.has(low) || STAT_SET.has(low) || knownItemFuzzy(name) || inLexicon(name)) continue;
      add('reforge', name, 'такой перековки в справочнике нет');
      continue;
    }
    const after = m.index + m[0].length;
    const end = text.slice(after).search(/[.!?;\n](?!\d)/);
    const seg = text.slice(after, end < 0 ? undefined : after + end).slice(0, 160);
    // вещь в той же фразе: статы могут быть её собственными — такие не приписываем перековке
    const lastLink = [...clauseBefore(text, m.index).matchAll(LINK_G)].pop() || [...seg.matchAll(LINK_G)][0];
    const itemLore = lastLink && items?.get ? items.get(lastLink[1].trim())?.lore : null;
    const itemBase = itemLore ? itemStats(itemLore).world : null;
    const has = new Set(Object.values(r.stats || {}).flatMap(o => Object.keys(o || {})));
    if (!has.size) continue;
    for (const c of claimsIn(seg)) {
      const key = STAT_KEY[c.word.toLowerCase()];
      if (!key || !Number.isFinite(c.v)) continue;
      if (!has.has(key)) {
        if (itemBase?.[key]) continue;
        add('reforge', `${r.title}: ${c.v} ${c.word}`, `у перековки ${r.title} нет ${statWord(key)}, по справочнику: ${[...has].map(statWord).join(', ')}`);
        continue;
      }
      if (lastLink) continue; // сумма вещи и перековки — не сверяем
      const vals = Object.values(r.stats).map(o => o?.[key]).filter(v => typeof v === 'number' && v > 0);
      if (vals.length && (c.v > Math.max(...vals) * 1.5 || c.v < Math.min(...vals) * 0.65)) {
        add('reforge', `${r.title}: ${c.v} ${c.word}`, `у перековки ${r.title} ${statWord(key)} от ${Math.min(...vals)} до ${Math.max(...vals)} (по редкости)`);
      }
    }
  }
}

/** Требования вещей: «[[JUJU_SHORTBOW|Juju Shortbow]] требует Enderman Slayer 7» — против requires вещи в справочнике */
function requirementClaims(text, cat, add) {
  if (!cat?.items) return;
  for (const line of text.split('\n')) {
    const links = [...line.matchAll(LINK_G)];
    links.forEach((l, i) => {
      const id = l[1].trim(), label = (l[2] || l[1]).trim();
      const reqs = cat.items[id]?.requires;
      if (!reqs?.length) return;
      let seg = line.slice(l.index + l[0].length, links[i + 1]?.index ?? line.length).slice(0, 160);
      const stop = /[.!?;](?!\d)/.exec(seg);
      if (stop) seg = seg.slice(0, stop.index);
      for (const x of seg.matchAll(REQ_CLAIM)) {
        const prefix = REQ_PREFIX.get(x[1].toLowerCase());
        const n = Number(x[2]);
        const known = reqs.map(r => r.node).filter(node => typeof node === 'string' && node.startsWith(prefix));
        if (!known.length || known.some(node => Number(node.slice(prefix.length)) === n)) continue;
        add('requirement', `${label}: ${x[1]} ${n}`, `по справочнику ${label} требует ${known.map(node => nameOf(cat, node)).join(', ')}`);
      }
    });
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
