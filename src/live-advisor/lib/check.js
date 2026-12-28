// Проверка ответа советчика до показа игроку — без ИИ и бесплатно. Ищет то, что модель могла выдумать:
// предметы, которых нет в базе («Nether Chestplate»), статы, которых нет в игре («Spell Power»), и числа профиля,
// которые не сходятся с данными (HotM 12 при максимуме 10, Fairy Souls «из 289», музей без данных, чужой networth).
// Нашли — llm.js просит модель один раз переписать ответ, остаток помечается «не проверено».
import { resolveLinks, nameIndex } from './links.js';
import { allItems } from './inventory.js';
import { itemStats } from '../../calc/stats.js';
import { STAT_NAMES } from '../../items-ru/lib/terms.js';
import { SKILLS, SLAYERS } from '../../../i18n/ru.js';
import NPC_FACTS from '../../catalog/data/npc-facts.json' with { type: 'json' };

// Всего Fairy Souls — из справочника (вики Fairy_Soul), а не числом в коде
const FAIRY_TOTAL = NPC_FACTS.TIA_THE_FAIRY_NPC?.fairySoulsTotal || null;
const LINK = /\[\[[^\]\n]*\]\]/g;
const norm = s => String(s || '').replace(/[’`]/g, '\'').replace(/\s+/g, ' ').trim().toLowerCase();

// Названия, похожие на предмет: «Shadow Chestplate», «Reaper Talisman». Ищем только в тексте вне ссылок
const ITEM_TAIL = 'Helmet|Chestplate|Leggings|Boots|Armor|Sword|Bow|Shortbow|Longbow|Staff|Wand|Sceptre|Scepter|Blade|Talisman|Ring|Artifact|Relic|Necklace|Cloak|Belt|Gloves|Gauntlet|Bracelet|Dagger|Katana|Cleaver|Claymore';
const ITEM_PHRASE = new RegExp(`((?:[A-Z][\\w'’.-]*[ \\t]+){1,4})(${ITEM_TAIL})s?(?![\\w'’])`, 'g');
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
// Откуда у вещи бывают статы сверх лора: перековка, камни, звёзды, книги — такие строки не помечаем «нет стата»
const UPGRADE = /перековк|reforge|камн|камен|gem|звёзд|звезд|star|HPB|Hot Potato|Fuming|книг|book|зачар|enchant|recomb|рекомб|питом|pet\b/i;
const LINK_G = /\[\[([^\]|\n]{1,80})(?:\|([^\]\n]{1,80}))?\]\]/g;
const num = s => Number(/,\d{3}(?!\d)/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.'));

// Числа профиля
const POSS = /(у тебя|у вас|у него|у неё|у нее|у друга|у игрока|тво[йяеи]|ваш[аеи]?|сейчас|текущ|your|you have|you're|you are|currently)/i;
const REQ = /(нуж|треб|откро|открыва|минимум|хотя бы|(^|[\s(])(с|от|до|после|ради|для)\s|need|require|unlock|at least|minimum|from |after |until |reach)/i;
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
/** Совпадение стоит в жирном начале пункта списка: «- **Taming 6** — …» */
function boldBullet(text, p) {
  const ls = text.lastIndexOf('\n', p - 1) + 1;
  return /^\s*(?:[-*•]|\d+[.)])?\s*\*\*[^*\n]*$/.test(text.slice(ls, p));
}
/** Похоже на утверждение о профиле: «у тебя Taming 6», «- **Taming 6**», а не требование «нужен Combat 22» */
function profileClaim(text, p) {
  const before = clauseBefore(text, p);
  if (REQ.test(before)) return false;
  return POSS.test(before) || boldBullet(text, p);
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
 * Проверка ответа.
 * @param {string} answer  текст модели (до ссылок linkItems)
 * @param {{ deps?: Object, member?: Object, analysis?: Object }} ctx  deps — getItemRu, searchItems, neuItems, textRefs;
 *   member и analysis — профиль, о котором идёт речь (свой или открытый друг)
 * @returns {{ kind: 'item'|'stat'|'profile', text: string, why: string }[]}
 */
export function auditAnswer(answer, ctx = {}) {
  const text = String(answer || '');
  if (!text.trim()) return [];
  const deps = ctx.deps || {};
  const issues = [];
  const add = (kind, t, why) => { if (!issues.some(i => i.text === t)) issues.push({ kind, text: t, why }); };

  // 1. Предметы: подписи ссылок и жирные названия, которых нет в базе (links.js), и такие же названия в обычном тексте
  let unknown = [];
  try { unknown = resolveLinks(text, deps).unknown; } catch { /* без базы предметов проверки нет */ }
  for (const u of unknown) add('item', u, 'такого предмета в базе сайта нет');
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
  if (idx) for (const m of plain.matchAll(ITEM_PHRASE)) phrase(m, knownItem, 'item', 'такого предмета в базе сайта нет'); // без базы предметов не помечаем

  // 2. Статы, которых нет в игре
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
  // одно слово после общих («More Strength», «Total Damage») — обычный стат
  const knownStat = s => STAT_SET.has(norm(s)) || STAT_OK.has(norm(s)) || knownItem(s) || inLexicon(s);
  for (const m of plain.matchAll(STAT_PHRASE)) phrase(m, knownStat, 'stat', 'такого стата в игре нет (нет в списке статов сайта)');

  // 3. Числа профиля
  const m = ctx.member;
  if (m) {
    // HotM: уровни 1–10, в том числе «HotM 11–12», «HotM 10 — можно до 12»
    const hotmMax = m.mining?.hotm?.maxLevel || 10;
    for (const h of text.matchAll(/\b(HotM|HOTM|Heart of the Mountain)\b([^.;,\n]{0,40})/g)) {
      for (const n of h[2].matchAll(/(?<![\d.,])(\d{1,3})(?![\d%]|[.,]\d|\s\d|\s*(?:%|k|K|M|млн|тыс|млрд|B)(?![a-zа-яё]))/gi)) {
        if (Number(n[1]) > hotmMax) add('profile', `HotM ${n[1]}`, `у HotM уровни 1–${hotmMax}`);
      }
    }
    // Скиллы и Catacombs: невозможный уровень всегда, чужой уровень — когда это утверждение о профиле
    const skills = Object.entries(m.skills || {}).filter(([, s]) => !s?.apiMissing);
    const levels = [...skills.map(([k, s]) => [SKILLS[k] || s.name, s]), ...(m.dungeons?.catacombs ? [['Catacombs', { ...m.dungeons.catacombs, maxLevel: 50 }]] : [])];
    for (const [name, s] of levels) {
      if (!name || s?.level == null) continue;
      const re = new RegExp(`\\b${name}(?:\\s+(?:level|уровень|lvl|ур\\.?))?\\s+(\\d{1,3})(?![\\d%]|[.,]\\d|\\s*(?:%|\\/))`, 'g');
      for (const x of text.matchAll(re)) {
        const n = Number(x[1]);
        if (s.maxLevel && n > s.maxLevel) add('profile', `${name} ${n}`, `у ${name} максимум ${s.maxLevel}`);
        else if (n !== s.level && profileClaim(text, x.index)) add('profile', `${name} ${n}`, `в профиле ${name} ${s.level}`);
      }
    }
    // Slayers: «Blaze 0/9», «Revenant 7/9»
    for (const [k, sl] of Object.entries(m.slayers || {})) {
      const names = [...new Set([SLAYERS[k]?.name, SLAYERS[k]?.name?.split(' ')[0], SLAYERS[k]?.ru, sl?.name].filter(Boolean))].sort((a, b) => b.length - a.length);
      if (!names.length || sl?.level == null) continue;
      for (const x of text.matchAll(new RegExp(`\\b(${names.join('|')})\\b[^\\d\\n]{0,25}?(\\d)\\s*\\/\\s*(\\d)\\b`, 'g'))) {
        if (Number(x[2]) !== sl.level) add('profile', `${x[1]} ${x[2]}/${x[3]}`, `в профиле ${x[1]} ${sl.level}/${sl.maxLevel ?? x[3]}`);
      }
    }
    // Fairy Souls: всего 295 (справочник), собрано — из профиля
    for (const x of text.matchAll(/(\d{1,3})\s*(?:\/|из)\s*(\d{2,3})/g)) {
      // «Fairy Souls 245/295», «245 из 295 душ» — слово рядом и в той же фразе
      const before = text.slice(Math.max(0, x.index - 30), x.index).split(/[.!?;\n]/).pop();
      const after = text.slice(x.index + x[0].length, x.index + x[0].length + 20).split(/[.!?;\n,]/)[0];
      const win = `${before} ${after}`;
      if (!/fairy|фе[йея]|душ/i.test(win) || /enigma|rift|рифт/i.test(win)) continue;
      const got = m.fairySouls?.collected;
      if (FAIRY_TOTAL && Number(x[2]) !== FAIRY_TOTAL) add('profile', `${x[1]}/${x[2]} Fairy Souls`, `всего Fairy Souls ${FAIRY_TOTAL}${got != null ? `, в профиле ${got}` : ''}`);
      else if (got != null && Number(x[1]) !== got) add('profile', `${x[1]}/${x[2]} Fairy Souls`, `в профиле ${got}/${FAIRY_TOTAL}`);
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
    // Accessory Power в утверждении о профиле: «у тебя 1060 AP»
    if (m.magicalPower > 0) {
      // только прямое «у тебя / сейчас N AP»: «+284 AP», «~100–135 AP», «→ 1180 AP» — прирост и цели, а не профиль
      for (const x of text.matchAll(/(?<![\d.,])(\d{3,4})\s*(?:AP|MP|Accessory Power|Magical Power)\b/g)) {
        const n = Number(x[1]);
        const before = clauseBefore(text, x.index);
        if (/[-–~≈+→]\s*$/.test(before) || REQ.test(before) || !POSS.test(before)) continue;
        if (Math.abs(n - m.magicalPower) > Math.max(5, m.magicalPower * 0.01)) add('profile', `${n} AP`, `в профиле ${m.magicalPower} Accessory Power`);
      }
    }
  }
  // 4. Статы предметов: «[[MIDAS_STAFF|Midas Staff]] — +100 Damage, +30 Int, +40 Strength»
  try { itemStatClaims(text, deps, m, add); } catch { /* без базы NEU не проверяем */ }
  return issues.slice(0, 10);
}

/** Статы, которые ответ приписывает предмету, против лора NEU (и вещей игрока с этим id) */
function itemStatClaims(text, deps, member, add) {
  const items = deps.neuItems?.();
  if (!items?.get) return;
  const linked = resolveLinks(text, deps).text;
  const own = id => (member ? allItems(member).filter(i => i.id === id && i.lore) : []).map(i => itemStats(i.lore));
  const lore = id => { const it = items.get(id); return it?.lore ? itemStats(it.lore) : null; };
  for (const line of linked.split('\n')) {
    const links = [...line.matchAll(LINK_G)];
    links.forEach((l, i) => {
      const id = l[1].trim(), label = (l[2] || l[1]).trim();
      const base = lore(id);
      if (!base || !Object.keys(base.world).length) return; // не снаряжение (материал, моб)
      let seg = line.slice(l.index + l[0].length, links[i + 1]?.index ?? line.length).slice(0, 160);
      const stop = /[.!?;](?!\d)/.exec(seg);
      if (stop) seg = seg.slice(0, stop.index);
      // «Wise Dragon Armor» — может быть про весь сет: сравниваем и с нагрудником, и с суммой частей
      const parts = /_CHESTPLATE$/.test(id) && /armor|set|сет|брон/i.test(label) ? ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(p => lore(id.replace(/_CHESTPLATE$/, `_${p}`))).filter(Boolean) : [];
      const sum = parts.length > 1 ? parts.reduce((acc, p) => { for (const [k, v] of Object.entries(p.world)) acc[k] = (acc[k] || 0) + v; return acc; }, {}) : null;
      const refs = [base.world, base.dungeon, ...(sum ? [sum] : []), ...own(id).flatMap(o => [o.world, o.dungeon])];
      const claims = [...[...seg.matchAll(CLAIM_A)].map(c => ({ v: num(c[2]), word: c[3], at: c.index + c[0].length })), ...[...seg.matchAll(CLAIM_B)].map(c => ({ v: num(c[2]), word: c[1], at: c.index + c[0].length }))];
      for (const c of claims) {
        const key = STAT_KEY[c.word.toLowerCase()];
        if (!key || !Number.isFinite(c.v) || /^\s*(за|per|each|кажд|\/)/i.test(seg.slice(c.at, c.at + 12))) continue;
        const vals = refs.map(r => r?.[key]).filter(v => typeof v === 'number' && v > 0);
        const word = Object.entries(STAT_KEY).find(([w, k]) => k === key && w.length > 3)?.[0] || c.word;
        const Word = word.replace(/\b\w/g, ch => ch.toUpperCase());
        if (!vals.length) {
          if (!UPGRADE.test(seg)) add('item-stat', `${label}: ${c.v} ${c.word}`, `у ${label} по справочнику нет ${Word}`);
        } else if (c.v < Math.min(...vals) * 0.65 || c.v > Math.max(...vals) * 3) {
          add('item-stat', `${label}: ${c.v} ${c.word}`, `у ${label} по справочнику ${Word} ${base.world[key] ?? Math.min(...vals)}`);
        }
      }
    });
  }
}

/** Список замечаний для модели (просьба переписать ответ) */
export function issuesForModel(issues) {
  return issues.map(i => `- «${i.text}»: ${i.why}`).join('\n');
}

/** Пометка под ответом, если и после переписывания что-то осталось */
export function leftoverNote(issues, lang = 'ru') {
  if (!issues?.length) return '';
  const list = issues.map(i => i.text).join(', ');
  return lang === 'en' ? `\n\n(Not verified against the site's reference: ${list}.)` : `\n\n(Не проверено по справочнику сайта: ${list}.)`;
}
