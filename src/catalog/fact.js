// Карточка факта из справочника для тредов и людей: `npm run fact -- <запрос>` (scripts/fact.mjs). Только чтение справочника,
// своих данных нет: названия — nodeLabel/title узлов, способы — sourcesFor, этап — labels.stage/path (stage.js), поиск — items-ru.
import { sourcesFor } from './modes.js';
import { nodeLabel } from './labels.js';
import { essenceBuyCata } from './essence.js';
import { dungeonReqKind } from './gear.js';
import { prettyId } from '../names.js';
import { searchItems, getNames, translit, ALIASES } from '../items-ru/index.js';
import { glossaryHits, glossaryText } from '../guides/glossary.js';
import { ISLANDS } from '../lib/live-status.js';

const DUNGEON_REQ = { item: 'Только в Dungeons', convert: 'Только как Dungeon item (после превращения у Malik)', old: 'Только у старых копий Dungeon item (превратить больше нельзя)' };
/** Когда действуют dungeonRequires вещи: «Только в Dungeons», «Только как Dungeon item (после превращения у Malik)»… */
export const dungeonReqLabel = card => DUNGEON_REQ[dungeonReqKind(card)];
const strip = s => String(s ?? '').replace(/§./g, '');
const pct = c => (c == null ? '' : `${+(c * 100).toFixed(c < 0.001 ? 4 : 2)}%`);
const norm = s => strip(s).toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();

/** Понятное имя узла или вещи: «Summoning Eye», «Combat 15», «Crystal Hollows» */
export function nameOf(cat, id) {
  if (id == null) return '';
  if (id.startsWith('item:')) { const c = cat.items[id.slice(5)]; return c ? strip(c.name) : id.slice(5); }
  if (cat.items[id] && !cat.nodes[id]) return strip(cat.items[id].name);
  const n = cat.nodes[id];
  if (n) return strip(n.title || n.name || id);
  const p = id.split(':');
  if (p[0] === 'skill' && p.length === 3) return `${p[1][0].toUpperCase()}${p[1].slice(1)} ${p[2]}`;
  return id;
}
const tag = (cat, id) => { const n = nameOf(cat, id); return n && n !== id ? `${n} [${id.replace(/^item:/, '')}]` : id; };

// Частые написания, которых нет в названиях узлов: «Floor VII», «Catacombs Floor 7», «этаж 7», «Master Mode 3», «мастер мод», «мм7»,
// «Sven T4», «Sven 4», «Rev 5», «T5 Rev», «Blaze Slayer tier 2», «Inferno Demonlord II», «Kuudra T5», «T5 Kuudra», «Infernal Kuudra»,
// «Kuudra» (босс, а не питомец KUUDRA), «HotM 7», «Cata 30». Ведут только к узлам, которые есть в справочнике; своих фактов здесь нет.
const ROMAN_N = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7 };
const numOf = s => (/^\d$/.test(s) ? Number(s) : ROMAN_N[s] ?? null);
const NUM = '([0-9]|i{1,3}|iv|vi{0,2})';
const FLOOR_RE = new RegExp(`^(?:the )?(?:catacombs |катакомбы )?(?:floor|этаж) ?${NUM}$`);
// «ф7», «м5» (кириллицей), «7 этаж», «7-й этаж», «7th floor»
const FLOOR_SHORT = /^([fфmм]) ?([0-7])$/;
const FLOOR_REV = /^([0-7])(?: ?(?:й|ой|ий|th|st|nd|rd))? (?:этаж|floor)$/;
const MASTER_RE = new RegExp(`^(?:catacombs )?(?:master ?mode|mm|мм|мастер ?мод[а-яё]*)(?: floor)?(?: ?${NUM})?$`);
const TIER_W = '(?:t|т|tier |тир )';
const KU = '(?:kuudra|кудра|куудра)';
const KUUDRA_RE = new RegExp(`^(?:${KU} ${TIER_W}?([1-5])|${TIER_W}([1-5]) ${KU}|(basic|hot|burning|fiery|infernal) ${KU}|${KU})$`);
const KUUDRA_TIERS = ['basic', 'hot', 'burning', 'fiery', 'infernal'];
const TIER_MARKED = new RegExp(`^(.+?) ${TIER_W}${NUM}$`);
const TIER_FIRST = new RegExp(`^${TIER_W}${NUM} (.+)$`);
const TIER_PLAIN = new RegExp(`^(.+?) ${NUM}$`);
// уровни HotM и HotF, Catacombs: «HotM 7», «Heart of the Mountain tier 7», «Cata 30», «кат 30»
const LEVEL_RE = /^(hotm|heart of the mountain|хотм|hotf|heart of the forest|cata|catacombs|катакомбы|ката|кат)(?: (?:tier|level|lvl|уровень|тир))? ?(\d{1,2})$/;
const LEVEL_NODE = { hotm: 'hotm', 'heart of the mountain': 'hotm', хотм: 'hotm', hotf: 'hotf', 'heart of the forest': 'hotf', cata: 'catacombs', catacombs: 'catacombs', катакомбы: 'catacombs', ката: 'catacombs', кат: 'catacombs' };
// Другие имена узлов: старое название (guides/terms.js: Accessory Power до июля 2026 звалась Magical Power), сокращения и русские слова игроков
const NODE_ALIASES = {
  'magical power': 'feature:accessory_power', mp: 'feature:accessory_power', ap: 'feature:accessory_power', 'сила аксессуаров': 'feature:accessory_power',
  'души фей': 'feature:fairy_souls', 'душа феи': 'feature:fairy_souls', 'кап таминга': 'feature:taming_cap', 'кап taming': 'feature:taming_cap',
};
// Короткие имена боссов Slayer у игроков: «Rev 5», «Tara 4», «Eman T4», «Blaze 2», «Vamp 3», «свен 4», «рев 5» (без «slayer»: «Zombie Slayer 5» —
// уровень слеера)
const BOSS_SHORT = {
  zombie: ['rev', 'рев', 'ревенант'], spider: ['tara', 'тара', 'тарантула'], enderman: ['eman', 'еман', 'эман'], blaze: ['blaze', 'блейз'],
  vampire: ['vamp', 'вамп'], wolf: ['sven', 'свен'],
};
const bossCache = new WeakMap();
/** Боссы Slayer по тирам: slayer_boss:<вид>:<тир> и как их называют («inferno demonlord», «inferno», «blaze», «blaze slayer») */
function slayerBosses(cat) {
  let list = bossCache.get(cat);
  if (!list) {
    list = [];
    for (const [id, n] of Object.entries(cat.nodes)) {
      const p = /^slayer_boss:([a-z]+):(\d)$/.exec(id);
      if (!p) continue;
      const title = norm(n.title || n.name).replace(/ (?:i{1,3}|iv|vi{0,2})$/, '');
      const first = title.split(' ')[0];
      const short = BOSS_SHORT[p[1]] || [];
      list.push({ id, tier: Number(p[2]), title, names: new Set([title, first, p[1], `${p[1]} slayer`, `${first} slayer`, ...short]), plain: new Set([title, first, ...short]) });
    }
    bossCache.set(cat, list);
  }
  return list;
}
/** Узлы по частому написанию (см. выше): [id] или [] */
export function aliasIds(cat, query) {
  const q = norm(query).replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');
  const has = id => (cat.nodes?.[id] ? [id] : []);
  let m;
  if (NODE_ALIASES[q]) return has(NODE_ALIASES[q]);
  if ((m = FLOOR_RE.exec(q))) return has(`floor:F${numOf(m[1])}`);
  if ((m = FLOOR_SHORT.exec(q))) return has(`floor:${/[fф]/.test(m[1]) ? 'F' : 'M'}${m[2]}`);
  if ((m = FLOOR_REV.exec(q))) return has(`floor:F${m[1]}`);
  if ((m = MASTER_RE.exec(q))) return has(`floor:M${m[1] ? numOf(m[1]) : 1}`); // «Master Mode» без номера — с чего он начинается (M1)
  if ((m = KUUDRA_RE.exec(q))) {
    const n = m[1] || m[2];
    const t = n ? KUUDRA_TIERS[Number(n) - 1] : m[3] || 'basic';
    return [...has(`kuudra:${t}`), ...(n || m[3] ? [] : has('island:kuudra'))];
  }
  if ((m = LEVEL_RE.exec(q))) return has(`${LEVEL_NODE[m[1]]}:${Number(m[2])}`);
  // тир босса: с «t/tier» (до или после имени) — по любому названию слеера; без него — имя босса, первое слово («Sven 4», «Revenant 5»)
  // или короткое («Rev 5», «Tara 4»), но не «Zombie Slayer 5» — это уровень слеера, не тир
  const fm = TIER_FIRST.exec(q), tm = !fm && TIER_MARKED.exec(q), pm = !fm && !tm && TIER_PLAIN.exec(q);
  if (fm || tm || pm) {
    const [base, n] = fm ? [fm[2], fm[1]] : (tm || pm).slice(1);
    const tier = numOf(n);
    const b = slayerBosses(cat).find(x => x.tier === tier && (pm ? x.plain : x.names).has(base));
    if (b) return [b.id];
  }
  return [];
}

/** Найти кандидатов по запросу: точный id вещи или узла → «вид:id» → частое написание (aliasIds) → русские/английские названия вещей (items-ru) → названия узлов. [{id, why}] */
export function resolve(cat, query, { limit = 8 } = {}) {
  const q = String(query).trim();
  if (!q) return [];
  const out = []; const seen = new Set();
  const add = (id, why) => { if (!seen.has(id) && out.length < limit) { seen.add(id); out.push({ id, why }); } };
  const up = q.toUpperCase().replace(/\s+/g, '_');
  if (cat.items[q]) add(q, 'id');
  if (cat.items[up]) add(up, 'id');
  if (cat.nodes[q]) add(q, 'узел');
  if (/^item:/i.test(q) && cat.items[q.slice(5).toUpperCase()]) add(q.slice(5).toUpperCase(), 'id');
  const lq = q.toLowerCase();
  for (const id of Object.keys(cat.nodes)) if (id.toLowerCase() === lq) add(id, 'узел');
  for (const id of aliasIds(cat, q)) add(id, 'синоним');
  // «island:crystal_hollows» набрали как «crystal hollows» или «crystal_hollows»: суффикс id узла
  const nid = lq.replace(/\s+/g, '_');
  const nq = norm(q);
  const noThe = s => s.replace(/^the /, '');
  // «Terror Armor», «Necron Armor», «сет Storm»: название сета («'s» в нём не обязателен)
  const setBase = /^(.+?) (?:armor|armour|set|сет)$/.exec(nq)?.[1] || /^(?:броня|сет) (.+)$/.exec(nq)?.[1] || null;
  const nodeHits = [];
  for (const [id, n] of Object.entries(cat.nodes)) {
    const tail = id.slice(id.indexOf(':') + 1).toLowerCase();
    const title = norm(n.title || n.name);
    // название, английское (titleEn), без «_» и пояснения в скобках («GOLDEN_DRAGON», «Hub (старт)»), у острова — как в игре
    // (у узла острова бывает цель плана вместо названия: island:combat_3 «Первый Ender Dragon» — это The End, lib/live-status ISLANDS)
    const names = [title, norm(n.titleEn), title.replace(/_/g, ' ').replace(/\s*\([^)]*\)/g, '').trim()];
    if (id.startsWith('island:') && ISLANDS[tail]) names.push(norm(ISLANDS[tail]));
    if (names.some(x => x && (x === nq || noThe(x) === noThe(nq))) || title === `${nq} (npc)` || (setBase && n.kind === 'armor_set' && title.replace(/'s$/, '') === setBase)) nodeHits.push([0, id]);
    // «Fairy Soul» → Fairy Souls, «Storm» → сет Storm's (после точного: «Thorn» — босс, а не Thorns; «Arachne» — босс, а не сет Arachne's)
    else if (title === `${nq}s` || title === `${nq}'s`) nodeHits.push([0.1, id]);
    // хвост id без совпадения названия: набран как id («crystal_hollows») — уверенно; иначе это вид узла, а не имя
    // («Dragon» — не DRAGON Essence, «Mithril» — не Mithril Minion, «Rift» — не /warp rift)
    else if (tail === nid || tail === `${nid}_npc`) nodeHits.push([lq.includes('_') ? 0.05 : 0.5, id]);
    else if (!id.startsWith('poi:') && (title.startsWith(`${nq} `) || tail.startsWith(`${nid}_`))) nodeHits.push([0.5, id]);
    else if (title && (title.includes(nq) || (tail.length > 3 && tail.includes(nid)))) nodeHits.push([1, id]);
  }
  // несколько слов: «entrance catacombs», «fairy souls hub» — узел подходит, если в его id и названии есть все слова (иначе — больше половины)
  const words = nq.split(/[\s_:]+/).filter(w => w.length > 2);
  if (words.length > 1) {
    const scored = [];
    for (const [id, n] of Object.entries(cat.nodes)) {
      const hay = `${norm(n.title || n.name)} ${id.toLowerCase().replace(/[_:]/g, ' ')} ${n.kind || ''} ${n.floor ? 'catacombs dungeon floor' : ''}`;
      const hit = words.filter(w => hay.includes(w)).length;
      if (hit === words.length) scored.push([2, id, hit]); else if (hit * 2 > words.length) scored.push([3, id, hit]);
    }
    scored.sort((a, b) => a[0] - b[0] || b[2] - a[2] || a[1].length - b[1].length);
    for (const [r, id] of scored.slice(0, 6)) nodeHits.push([r, id]);
  }
  const poiLast = id => (/^(?:poi|warp):/.test(id) ? 1 : 0); // точки на карте (poi:) и телепорты (warp:) — после настоящих узлов
  nodeHits.sort((a, b) => Math.floor(a[0]) - Math.floor(b[0]) || poiLast(a[1]) - poiLast(b[1]) || a[0] - b[0] || a[1].length - b[1].length);
  for (const [r, id] of nodeHits) if (r < 1) add(id, r === 0.5 ? 'название (начало)' : 'название');
  // названия вещей: точное английское, затем поиск items-ru (русские названия, транслит, жаргон)
  for (const [r, id] of nodeHits) if (r === 2 && !id.startsWith('poi:')) add(id, 'все слова');
  const byName = Object.values(cat.items).filter(c => norm(c.name) === nq);
  for (const c of byName) add(c.id, 'название');
  // имя босса Slayer без тира («Tara», «Vamp», «Inferno»): в список на выбор, а не Vampire Bed или Inferno Minion из поиска
  for (const b of slayerBosses(cat)) if (b.tier === 1 && b.names.has(nq)) add(b.id, 'название (начало)');
  // одно слово, точного совпадения нет, а в названии ровно одного узла (до 3 слов) оно есть целым словом: «Jawbus» → Lord Jawbus,
  // «Tia» → Tia the Fairy (а не Lord Jawbus Shard из поиска)
  if (!out.length && /^[\p{L}\p{N}']{3,}$/u.test(nq)) {
    const one = nodeHits.filter(([r, id]) => r === 1 && !/^(?:poi|warp):/.test(id) && (w => w.length <= 3 && w.includes(nq))(norm(nameOf(cat, id)).split(/[\s_:()-]+/).filter(Boolean)));
    if (one.length === 1) add(one[0][1], 'слово');
  }
  let hits = [];
  try { hits = searchItems(q, { limit: 6 }) || []; } catch { /* база items-ru недоступна */ }
  for (const h of hits) { const id = h.id || h.item?.id; if (id && cat.items[id]) add(id, 'поиск'); }
  for (const [r, id] of nodeHits) if (r >= 1) add(id, r === 1 ? 'название (часть)' : 'все слова');
  return out;
}

// Совпадения, по которым можно отвечать без уточнения: точный id, синоним, точное название
const SURE = new Set(['id', 'узел', 'синоним', 'название']);
const STAR = /(?:^|:)STARRED_/;
const MINION = /_GENERATOR_\d+$/;
/** Слова без «'s» и множественного числа: «Necron's» = «necron», «Souls» = «soul» */
const stems = s => norm(s).split(/[^a-zа-яё0-9']+/).filter(Boolean).map(w => w.replace(/'s$/, '').replace(/'/g, '').replace(/s$/, ''));
/** Все слова запроса (от 3 букв) — целые слова в названии, id или виде узла: «Wither Blade» не про «Wither Guard (Bladesoul)» */
function wholeWords(cat, id, query) {
  const n = cat?.nodes?.[id];
  const hay = new Set(stems(`${nameOf(cat, id)} ${id.replace(/[_:]/g, ' ')} ${(n?.kind || '').replace(/_/g, ' ')} ${n?.floor ? 'catacombs dungeon floor' : ''}`));
  return stems(query).filter(w => w.length > 2).every(w => hay.has(w));
}
/** Название узла без «_» и пояснения в скобках: «GOLDEN_DRAGON» = «golden dragon», «Rat (Hub)» = «rat» */
const plainName = (cat, id) => norm(nameOf(cat, id)).replace(/_/g, ' ').replace(/\s*\([^)]*\)/g, '').trim();
const BOSS_PAIR = new Set(['mob', 'slayer_boss']);
const ROMAN_ALL = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
/** Числа в запросе или названии: «Sven 4», «Kuudra T6», «F8», «Minion IV» → [4], [6], [8], [4]. Римская цифра — не первым словом («x y», «I need» — не числа) */
const numbersIn = s => norm(s).split(/[\s_:;'-]+/).filter(Boolean).map((w, i) => {
  const d = /^(?:[a-zа-яё]{1,2})?(\d{1,3})$/.exec(w);
  return d ? Number(d[1]) : (i > 0 ? ROMAN_ALL[w] : null) ?? null;
}).filter(n => n != null);
/** Каждое слово запроса (от 3 букв) — начало слова в названии: «Hyperio» → Hyperion, «Summon Eye» → Summoning Eye */
const prefixesOf = (q, name) => {
  const nw = norm(name).split(/[\s'_-]+/);
  // «Necron's Blade» → necron, blade: слова запроса режутся так же, как названия
  const words = norm(q).split(/[\s'_:-]+/).filter(w => w.length >= 3);
  return nw.length > 0 && words.length > 0 && words.every(w => nw.some(x => x.startsWith(w)));
};
/**
 * Первый кандидат resolve, если совпадение уверенное; иначе null (спросить, что имелось в виду, а не отвечать про чужое:
 * «Master Mode» → Minister, «Floor 7» → Angler VI, «Sven 5» → Sven Fragment). Точки карты (poi:, «aote» у SkyHanni) — не ответ.
 * «Все слова» — только если такой узел один. Поиск items-ru — если запрос: жаргон сайта (ALIASES: «хупер», «терма», «AOTE»),
 * русское название вещи целиком, или каждое слово запроса (для кириллицы — в транслите) — начало слова в названии;
 * число из запроса («Kuudra T6», «Sven 4») должно быть и в названии. Звёздный вариант (⚚) — только если о нём спросили.
 */
export function confident(hits, query, cat) {
  const list = (hits || []).filter(x => !String(x.id).startsWith('poi:'));
  let h = list[0];
  if (!h) return null;
  const starAsked = /starred|⚚|звёзд|звезд/i.test(String(query));
  if (STAR.test(h.id) && !starAsked) h = list.find(x => x.id === h.id.replace(STAR, m => m.replace('STARRED_', ''))) || h;
  // одно название у узлов разного вида: «Thunder» — морское существо и сет брони, «Zombie» — моб, сет и питомец → спросить.
  // Босс Slayer и его моб (Revenant Horror I) — одно и то же.
  if (h.why === 'название' && cat?.nodes?.[h.id]) {
    const kind = cat.nodes[h.id].kind;
    const same = plainName(cat, h.id);
    const other = list.find(x => x !== h && x.why === 'название' && cat.nodes[x.id] && cat.nodes[x.id].kind !== kind && plainName(cat, x.id) === same);
    if (other && !(BOSS_PAIR.has(kind) && BOSS_PAIR.has(cat.nodes[other.id].kind))) return null;
  }
  if (SURE.has(h.why) || h.why === 'слово') return h;
  const name = cat ? nameOf(cat, h.id) : h.id;
  const nums = numbersIn(query);
  const numsOk = !nums.length || nums.every(n => numbersIn(name).includes(n));
  if (h.why === 'все слова') {
    // ⚚-вариант того же сета — не второй ответ («Shadow Assassin Armor»), если о звезде не спрашивали
    const all = list.filter(x => x.why === 'все слова');
    const distinct = all.filter(x => starAsked || !STAR.test(x.id) || !all.some(y => y.id === x.id.replace(STAR, m => m.replace('STARRED_', ''))));
    return numsOk && distinct.length === 1 && (!cat || wholeWords(cat, h.id, query)) ? h : null;
  }
  if (h.why !== 'поиск') return null;
  const q = norm(query);
  const alias = ALIASES[q];
  // «starred terminator» → ⚚ Terminator: слово про звезду — не часть названия
  const words = STAR.test(h.id) ? q.replace(/starred|⚚|звёздн[а-яё]*|звездн[а-яё]*/g, ' ').replace(/\s+/g, ' ').trim() : q;
  if (alias === h.id || (Array.isArray(alias) && alias.length === 1 && alias[0] === h.id)) return h;
  if (!numsOk) return null;
  // «Sven 6», «Tara 6» — тир босса, а не миньон Sven Minion VI: миньон — только если о нём спросили
  if (MINION.test(h.id) && !/minion|миньон|generator|генератор/i.test(q)) return null;
  // в названии не больше слов, чем в запросе (латиницей — на одно больше: «Juju» → Juju Shortbow): «торн» — не Torn Cloth,
  // «кат» — не Kat Flower, «The End» — не The End Barn Skin, «Wisp» — не Wisp Upgrade Stone
  const nameWords = norm(name).replace(/^⚚\s*/, '').split(' ').filter(Boolean).length;
  const qWords = words.split(' ').filter(Boolean).length;
  if (/[а-яё]/i.test(q)) {
    let ru = '';
    try { ru = norm(getNames(h.id)?.nameRu); } catch { ru = ''; }
    return ru === q || (nameWords <= qWords && prefixesOf(translit(words), name)) ? h : null;
  }
  return nameWords <= qWords + 1 && prefixesOf(words, name) ? h : null;
}

const REQ_KEYS = ['req', 'condition', 'where', 'zone', 'note', 'method', 'need', 'chest', 'surface'];
/** Одна строка способа получения */
export function sourceLine(cat, s) {
  const by = s.by ? nameOf(cat, `mob:${s.by}`) !== `mob:${s.by}` ? nameOf(cat, `mob:${s.by}`) : nameOf(cat, `npc:${s.by}`) : '';
  const inputs = (s.inputs || []).map(i => `${i.count && i.count !== 1 ? `${i.count}× ` : ''}${nameOf(cat, `item:${i.id}`)}`).join(' + ');
  const bits = [
    by && `с ${by}`, inputs && `из ${inputs}`, s.coins != null && `${s.coins.toLocaleString('en')} coins`,
    s.chance != null && `шанс ${s.chanceText || pct(s.chance)}`, s.count > 1 && `×${s.count}`,
    s.essence?.length && `essence: ${s.essence.map(e => `${e.amount} ${e.type}`).join(', ')}`,
    s.kills && `${s.kills} побед над ${s.boss} (Boss Collection ${s.tier}), один раз`,
    s.text && strip(s.text), ...REQ_KEYS.filter(k => s[k] != null && typeof s[k] !== 'object').map(k => `${k}: ${strip(s[k])}`),
  ].filter(Boolean);
  return `${s.kind}${bits.length ? ' — ' + bits.join(' · ') : ''}  (${s.from || '?'})`;
}

/** Откуда берётся вещь: способы (без дублей по виду+описанию, лишние повторы схлопнуты) */
function sourceLines(cat, id, gameMode, cap = 14) {
  const r = sourcesFor(id, cat, gameMode);
  const seen = new Map();
  for (const s of r.sources) { const l = sourceLine(cat, s); seen.set(l, (seen.get(l) || 0) + 1); }
  const lines = [...seen].map(([l, n]) => (n > 1 ? `${l} ×${n}` : l));
  return { lines: lines.slice(0, cap), more: Math.max(0, lines.length - cap), r };
}

const group = (arr, f) => { const m = new Map(); for (const x of arr) { const k = f(x); (m.get(k) || m.set(k, []).get(k)).push(x); } return m; };
const edgeExtras = e => Object.entries(e).filter(([k, v]) => !['from', 'to', 'type', 'via'].includes(k) && v != null && typeof v !== 'object' && v !== false).map(([k, v]) => `${k}=${k === 'chance' ? pct(v) : v}`).concat(Object.entries(e).filter(([, v]) => Array.isArray(v)).map(([k, v]) => `${k}=${v.map(x => nameOf(cat0, x)).join(',')}`));
let cat0 = null; // для edgeExtras внутри factCard (одна карточка за вызов)

/** Карточка вещи или узла справочника — текст для терминала */
export function factCard(cat, id, { gameMode, edgeCap = 12 } = {}) {
  cat0 = cat;
  const L = [];
  const card = cat.items[id];
  if (card) {
    const c = card, lb = c.labels || {};
    L.push(`# ${strip(c.name)}  [${c.id}]  ${c.rarity || ''} · ${c.kind || ''}${c.category ? ` · ${c.category}` : ''}`);
    const st = lb.stage ? `${lb.stage.from || '—'}${lb.stage.to ? ` → ${lb.stage.to}` : ''}` : '—';
    L.push(`Этап: ${st} · ветка: ${(lb.branch || []).join(', ') || '—'}${lb.role?.length ? ` · роль: ${lb.role.join(', ')}` : ''}${lb.keep ? ` · keep: ${lb.keep}` : ''}`);
    if (lb.path) L.push(`Путь добычи: ${lb.path.how} → ${lb.path.gate}${lb.path.hours >= 0.1 ? `, ~${lb.path.hours} ч` : ''}${lb.path.wait ? `, ждать ~${lb.path.wait.days} дн.` : ''}${lb.path.why?.length ? ` (${lb.path.why.join('; ')})` : ''}${lb.prov?.stage ? ` · prov: ${lb.prov.stage}, conf ${lb.conf}` : ''}`);
    if (c.noSource) L.push(`Нет способа получения: ${c.noSource}`);
    if (c.requires?.length) L.push(`Требования: ${c.requires.map(r => `${r.text || nameOf(cat, r.node)} [${r.node}]`).join('; ')}`);
    if (c.dungeonRequires?.length) L.push(`${DUNGEON_REQ[dungeonReqKind(c)]}: ${c.dungeonRequires.map(r => `${r.text || nameOf(cat, r.node)} [${r.node}]`).join('; ')}`);
    if (c.dungeon?.conversion) L.push(`Dungeon item: превращает Malik (Dungeon Hub) за ${c.dungeon.conversion.amount} ${prettyId(`ESSENCE_${c.dungeon.conversion.essence}`)}, необратимо`);
    const buyCata = /^ESSENCE_/.test(id) ? essenceBuyCata(id.slice(8)) : 0;
    if (buyCata) L.push(`Bazaar: купить можно с Catacombs ${buyCata} (вики Essence, Trivia)`);
    if (Object.keys(c.stats || {}).length) L.push(`Статы: ${Object.entries(c.stats).map(([k, v]) => `${k} ${v}`).join(', ')}`);
    if (c.effects?.length) L.push(`Описание: ${c.effects.map(strip).join(' ').slice(0, 400)}`);
    if (c.npcSell != null) L.push(`NPC скупает: ${Number(c.npcSell).toLocaleString('en')} coins`);
    if (c.flags && Object.keys(c.flags).length) L.push(`Флаги: ${Object.entries(c.flags).filter(([, v]) => v).map(([k]) => k).join(', ')}`);
    const { lines, more, r } = sourceLines(cat, id, gameMode);
    L.push(`Откуда${gameMode ? ` (режим ${r.mode})` : ''}: ${lines.length ? '' : 'в справочнике нет'}`);
    for (const l of lines) L.push(`  - ${l}`);
    if (more) L.push(`  … ещё ${more} (--all)`);
    const used = cat.edges.filter(e => e.from === `item:${id}` && e.type === 'ingredient_of');
    if (used.length) L.push(`Идёт в крафт: ${used.slice(0, 8).map(e => nameOf(cat, e.to)).join(', ')}${used.length > 8 ? ` … +${used.length - 8}` : ''}`);
    const sum = cat.edges.filter(e => e.from === `item:${id}` && e.type === 'summons');
    if (sum.length) L.push(`Призывает: ${sum.map(e => `${nameOf(cat, e.to)} (${e.count}×${e.chance != null ? `, шанс варианта ${pct(e.chance)}` : ''})`).join(', ')}`);
    const un = (lb.unlocks || []).slice(0, 6);
    if (un.length && !used.length) L.push(`Открывает: ${un.map(u => nameOf(cat, u)).join(', ')}`);
    if (c.wiki) L.push(`Вики: ${c.wiki}`);
    L.push(`Откуда факты: ${Object.entries(c.from || {}).map(([k, v]) => `${k}:${v}`).slice(0, 8).join(' ')}`);
    return L.join('\n');
  }
  const n = cat.nodes[id];
  if (!n) return `Нет в справочнике: ${id}`;
  L.push(`# ${nameOf(cat, id)}  [${id}]  (${n.kind})`);
  const extra = Object.entries(n).filter(([k, v]) => !['id', 'kind', 'title', 'extra', 'panorama'].includes(k) && v != null && typeof v !== 'object').map(([k, v]) => `${k}=${v}`);
  if (extra.length) L.push(extra.join(' · '));
  const nl = nodeLabel(id, cat.nodes);
  if (nl.stage || nl.branch) L.push(`Этап узла: ${nl.stage || '—'} · ветка: ${nl.branch || '—'}`);
  if (n.stub) L.push('Заглушка: ссылка есть, данных нет');
  const names = { requires: 'Нужно для (требует это)', located_in: 'Находится здесь / расположен в', drops: 'Дроп', sells: 'Продаёт', travel: 'Путь', gathers: 'Добыча', catches: 'Улов', loot: 'Награды', next: 'Следующий', spawns: 'Спавнит', summons: 'Призывает', unlocks: 'Открывает', collect: 'Сбор', rewards: 'Награды', applies: 'Применяется', is: 'Есть', part_of: 'Часть' };
  const own = [id, ...(id.startsWith('item:') ? [] : [])];
  const incoming = cat.edges.filter(e => e.to === id), outgoing = cat.edges.filter(e => e.from === id);
  const needs = incoming.filter(e => e.type === 'requires');
  const reqSelf = needs.length ? needs : [];
  // «нужно для X» (мы — требование) и «чтобы попасть сюда нужно» (мы — цель) — разные направления
  const asReq = outgoing.filter(e => e.type === 'requires');
  if (reqSelf.length) L.push(`Чтобы получить доступ, нужно: ${reqSelf.map(e => `${tag(cat, e.from)}${e.hard === false ? ' (мягко)' : ''}`).join('; ')}`);
  if (asReq.length) L.push(`Требуется для: ${asReq.slice(0, edgeCap).map(e => nameOf(cat, e.to)).join(', ')}${asReq.length > edgeCap ? ` … +${asReq.length - edgeCap}` : ''}`);
  for (const [dir, list] of [['→', outgoing.filter(e => e.type !== 'requires')], ['←', incoming.filter(e => e.type !== 'requires')]]) {
    for (const [t, es] of group(list, e => e.type)) {
      L.push(`${dir} ${names[t] || t} (${es.length}):`);
      for (const e of es.slice(0, edgeCap)) { const x = edgeExtras(e); L.push(`  - ${nameOf(cat, dir === '→' ? e.to : e.from)}${x.length ? `  ${x.join(' ')}` : ''}`); }
      if (es.length > edgeCap) L.push(`  … ещё ${es.length - edgeCap} (--all)`);
    }
  }
  void own;
  if (n.kind === 'armor_set') {
    const piece = incoming.filter(e => e.type === 'part_of').map(e => e.from.replace(/^item:/, '')).find(x => cat.items[x]);
    if (piece) L.push('', `Первая деталь сета — карточка:`, factCard(cat, piece, { gameMode, edgeCap }));
  }
  return L.join('\n');
}

/** Цепочка требований до дна: что нужно, чтобы получить вещь или попасть в узел. Лучший способ — по labels.path.via (stage.js), остальные — в карточке. */
export function why(cat, id, { gameMode, depth = 7 } = {}) {
  const out = []; const seen = new Set();
  const stageOf = (nid, card) => card?.labels?.stage?.from || nodeLabel(nid, cat.nodes).stage;
  const walk = (nid, d, ind, count) => {
    const key = nid.startsWith('item:') ? nid.slice(5) : nid;
    const card = cat.items[key];
    const st = stageOf(nid, card);
    const head = `${ind}${count > 1 ? `${count}× ` : ''}${tag(cat, nid)}${st ? `  [${st}]` : ''}`;
    if (seen.has(nid)) { out.push(`${head} (уже выше)`); return; }
    seen.add(nid);
    out.push(head);
    if (d >= depth) {
      // дальше не идём, но говорим об этом: обрезанная цепочка не должна читаться как «больше ничего не нужно»
      const more = card ? card.requires?.length || card.sources?.length : cat.edges.some(e => e.to === nid && e.type === 'requires');
      if (more) out.push(`${ind}  … дальше цепочка не показана (глубина ${depth}): ${key}`);
      return;
    }
    const sub = `${ind}  `;
    if (card) {
      for (const r of card.requires || []) { out.push(`${sub}требует:`); walk(r.node, d + 1, `${sub}  `, 1); }
      const srcs = sourcesFor(key, cat, gameMode).sources;
      const best = (card.labels?.path?.via && cat.sources[card.labels.path.via]) || srcs[0];
      if (!best) { if (!card.requires?.length) out.push(`${sub}способа в справочнике нет${card.noSource ? ` (${card.noSource})` : ''}`); return; }
      const bits = [best.kind, best.coins != null && `${best.coins.toLocaleString('en')} coins`, best.chanceText || (best.chance != null && pct(best.chance)), best.where && !cat.nodes[best.where] && best.where, best.req && strip(best.req)].filter(Boolean);
      out.push(`${sub}способ: ${bits.join(' · ')}`);
      const by = best.by && [`mob:${best.by}`, `npc:${best.by}`].find(x => cat.nodes[x]);
      if (by) {
        out.push(`${sub}  с ${nameOf(cat, by)}`); const isl = cat.edges.find(e => e.from === by && e.type === 'located_in'); if (isl) out.push(`${sub}  где: ${nameOf(cat, isl.to)}`);
        // босс, которого призывают вещью (Ender Dragon — 8 Summoning Eye): призыв — тоже звено цепочки
        const sm = cat.edges.find(e => e.to === by && e.type === 'summons');
        if (sm) { out.push(`${sub}  призыв: ${sm.count || 1}× ${nameOf(cat, sm.from)}${sm.chance != null ? `, шанс этого варианта ${pct(sm.chance)}` : ''}${cat.nodes[by]?.spawnNote ? ` (${strip(cat.nodes[by].spawnNote)})` : ''}`); walk(sm.from, d + 1, `${sub}    `, sm.count || 1); }
      }
      if (best.where && cat.nodes[best.where]) walk(best.where, d + 1, `${sub}  `, 1);
      for (const i of best.inputs || []) walk(`item:${i.id}`, d + 1, `${sub}  `, i.count || 1);
    } else {
      // одно требование — одна строка: в справочнике бывают два одинаковых ребра (жёсткое и из вики)
      for (const from of new Set(cat.edges.filter(e => e.to === nid && e.type === 'requires').map(e => e.from))) { out.push(`${sub}требует:`); walk(from, d + 1, `${sub}  `, 1); }
      const loc = cat.edges.find(e => e.from === nid && e.type === 'located_in');
      if (loc) out.push(`${sub}находится: ${nameOf(cat, loc.to)}`);
    }
  };
  walk(cat.items[id] ? `item:${id}` : id, 0, '', 1);
  return out.join('\n');
}

/**
 * Цепочка требований для ответа (советчик и /mcp): why(), а у узлов без своих рёбер — то, что за ними стоит: сет → требования
 * частей и цепочка нагрудника; питомец (pet:X) → его вещь (X;4); моб или босс → где он появляется и цепочка туда.
 * Пустая цепочка — с пометкой «в справочнике нет», чтобы ответ не превратился в «требований нет».
 */
export function requirementsText(cat, id, { gameMode, depth = 7 } = {}) {
  const opts = { gameMode, depth };
  const node = cat.nodes[id];
  if (node?.kind === 'armor_set' && node.parts?.length) {
    const parts = node.parts.filter(x => cat.items[x]);
    const main = parts.find(x => /_CHESTPLATE$/.test(x)) || parts[0];
    if (main) {
      const reqs = [...new Set(parts.flatMap(x => (cat.items[x].requires || []).map(r => r.text || nameOf(cat, r.node))))];
      // требования Dungeon item («Только как Dungeon item…: Catacombs 14») — отдельной строкой, как в карточке вещи
      const dung = new Map();
      for (const x of parts) {
        const d = cat.items[x].dungeonRequires || [];
        if (!d.length) continue;
        const label = DUNGEON_REQ[dungeonReqKind(cat.items[x])];
        for (const r of d) (dung.get(label) || dung.set(label, new Set()).get(label)).add(r.text || nameOf(cat, r.node));
      }
      return [
        `${tag(cat, id)} — сет: ${parts.map(x => tag(cat, x)).join(', ')}`,
        `Требования частей: ${reqs.length ? reqs.join('; ') : dung.size ? 'нет' : 'в справочнике нет'}`,
        ...[...dung].map(([label, set]) => `${label}: ${[...set].join('; ')}`),
        '', `Цепочка для ${nameOf(cat, main)}:`, why(cat, main, opts),
      ].join('\n');
    }
  }
  if (node?.kind === 'pet' && node.pet) {
    const item = [4, 5, 3, 2, 1, 0].map(t => `${node.pet};${t}`).find(x => cat.items[x]);
    if (item) return `${tag(cat, id)} — питомец, цепочка для его вещи:\n${why(cat, item, opts)}`;
  }
  const text = why(cat, id, opts);
  if (text.includes('\n')) return text;
  const where = [...new Set((cat.edges || []).filter(e => e.type === 'spawns' && e.to === id).map(e => e.from))].filter(x => cat.nodes[x]);
  if (where.length) return `${text}\nВстречается: ${where.slice(0, 4).map(x => tag(cat, x)).join(', ')}\n\n${why(cat, where[0], opts)}`;
  return `${text}\nВ справочнике у «${nameOf(cat, id)}» нет ни требований, ни способов получения. Это не значит, что их нет в игре: не говори, что требований нет, — скажи, что в справочнике сайта этого нет.`;
}

/**
 * Что даёт механика: статьи словаря и до двух узлов справочника по запросу (с NPC обмена: Fairy Souls → Tia). Пустая строка — ничего нет.
 * Так отвечают коннектор (/mcp, mechanic) и чат советчика. Здесь, а не в guides/glossary.js: словарь входит в публичный слой для браузера,
 * а справочник — серверный.
 */
export function mechanicCard(cat, query, { edgeCap = 10 } = {}) {
  const out = glossaryHits(query).map(glossaryText);
  // только узлы с уверенным совпадением (или все слова запроса): «Master Mode» не должен приносить карточку Minister
  // точки карты (poi:, «Fairy Soul» в Hub) — не механика
  const nodes = cat && String(query || '').trim().length >= 2 ? resolve(cat, String(query), { limit: 3 }).filter(h => cat.nodes[h.id] && !h.id.startsWith('poi:') && (SURE.has(h.why) || h.why === 'все слова')) : [];
  const seen = new Set();
  for (const h of nodes.slice(0, 2)) {
    out.push(factCard(cat, h.id, { edgeCap }));
    // у узла есть NPC обмена (Fairy Souls → Tia): что он даёт — часть ответа о механике
    const ex = cat.nodes[h.id]?.exchange;
    if (ex && cat.nodes[ex] && !seen.has(ex)) { seen.add(ex); out.push(factCard(cat, ex, { edgeCap: 6 })); }
  }
  return out.join('\n\n');
}
