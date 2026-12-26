// Страница «Что делать»: срез маршрута для игрока с учётом режима профиля и стиля «покупать / фармить».
// Считает planFor по графу и дописывает к шагам способ получения, «что будет дальше» (следующие этапы с блокерами) и howto.
import { planFor, offeredAccessories, branchOf } from './planner.js';
import { stageIn } from './stage.js';
import { nodeInfo } from './describe.js';
import { SOURCES, MILESTONES, REQUIRES } from './graph.js';
import { goalEdges } from './tree.js';
import { craftOf, getCatalog, craftReqNode, makeTime } from './catalog-link.js';
import { statusOf } from './route.js';
import { petId } from './pets.js';
import { essenceStep } from './essence-step.js';
import { playerPets, nextPets } from '../advisor/lib/key-pets.js';
import { petGives, RARITY_NAME } from '../guides/pets.js';
import { HOWTO } from '../guides/howto.js';
import { slayerPlan, lackText, fightText, lateText, pairTooEarly } from '../calc/slayer-ready.js';
import { QUEST_COST } from '../calc/slayer-bosses.js';
import { masterReadiness } from '../calc/power.js';
import { feasibility, stageIdx, setCost, setPick, setsOf, kuudraOf, bidFor, waitDays, LONG_FARM_HOURS, DAYS_FROM } from './feasible.js';
import { directionOf, directionTitle, directionOrder, branchTitle } from './directions.js';
import { godActive, godHours } from '../guides/alchemy.js';
import { REP_PER_DAY } from '../guides/crimson-data.js';
import { gardenOpens } from '../guides/garden-view.js';
import { tierPerks, hotfTokens } from '../guides/trees/index.js';
import { xpToLevel } from '../parse/leveling.js';
import { blocked } from '../parse/acc-meta.js';
import { COOKIE_BUFF } from '../catalog/buffs.js';
import { CRAFT_WORTH } from '../catalog/price.js';
import { fmtDuration } from '../items-ru/lib/glossary.js';
import { questStep } from '../catalog/quests.js';
import { obtainRu } from '../catalog/obtain-text.js';
import { sourcesFor, placeOf, placeClosed, npcMenu } from '../catalog/modes.js';
import { statList } from '../wiki/item.js';
import { CLASS_GEAR_FACTS } from '../catalog/armor.js';
import { conversionOf, GEAR_LADDERS, tierGoalItem } from '../catalog/gear.js';
import { profileMode } from '../lib/profile-mode.js';
import { tx, both, messageOf, remember } from '../../i18n/msg.js';
import { ownsItem, fmtCoins, plural } from '../advisor/lib/util.js';
import { armorChoice, weaponSkips, ladderSkips, bowInstead, powerGap, stopgapArmor, setName, setNeeds, npcDeal, goodsWay, craftWins, craftCollection, LONG_DIG, DAY } from '../advisor/lib/rules/gear.js';
import { kuudraFreshLines } from '../advisor/lib/rules/kuudra-upgrade.js';
import { getTranslator } from '../../i18n/lang.js';
import { obtainHint } from '../lib/npc-shop.js';
import { neu } from '../neu.js';
import { prettyId } from '../names.js';

/** Правка строки без потери её ключа перевода (tx`…`): «… ~1,1 тыс..» → «… ~1,1 тыс.» */
const sameKey = (s, fix) => { const out = fix(s); if (out !== s) { const m = messageOf(s); if (m) remember(out, m); } return out; };
/** Требование крафта в скобках: « (нужно: Wolf Slayer 5)», « (нужна коллекция Fig Log IV)» — с ключом перевода */
const reqNote = (req, kind = 'need') => {
  const r = String(req), body = r.replace(/^Requires:?\s*/, '');
  return body === r ? tx` (${r})` : kind === 'coll' ? tx` (нужна коллекция ${body})` : tx` (нужно: ${body})`;
};
/** Первое предложение заметки цели без короткой подписи впереди («Как получить: », «Морское существо …: »); подпись стата перед пояснением со строчной буквы остаётся */
const firstLine = note => note.split(/(?<=\.)\s/)[0].replace(/^[^:]+:\s*(?![\s\p{Ll}])/u, m => (m.length < 28 ? '' : m)).slice(0, 150);
export const STAGE_RU = { novice: 'Начало игры', early: 'Ранняя игра', mid: 'Середина игры', late: 'Поздняя игра', endgame: 'Endgame' };
export const STYLES = ['auto', 'buy', 'farm'];
// цели, которых в режиме нет совсем (Dark Auction у Stranded и Bingo)
const NEEDS_AUCTION = new Set(['feature:dark_auction']);
const GRIND_LONG = 100; // больше стольких боссов Slayer до уровня — «долго»
// способ, которым берут вещь шага, → способы разбора «как получить» (analysis/obtain.js)
const METHOD = { market: /^market$/, npc: /^(npc|trade)$/, craft: /^(craft|forge|kat)$/ };
/** Сколько ждать Forge или Kat — словами карточки */
const waitText = sec => (sec >= DAY ? 'дни' : sec >= 3600 ? 'часы' : 'минуты');
const GATHERING = ['mining', 'farming', 'foraging', 'fishing']; // занятия-добыча: уровень в них растёт от инструмента и брони

/**
 * Откуда берётся цель: рёбра-источники графа (сундук этажа, дроп слеера, коллекция, Forge…) — куда идти за ней.
 * Способы там, куда режим профиля не пускает (Stranded: Forge, Dungeons, чужие острова), отпадают — catalog/modes.
 */
const acquireOf = (id, gameMode) => {
  const cat = getCatalog();
  // удочка — не место: у Slug Boots называем Magma Slug, с которого они падают, а не Starter Lava Rod (catalog-link.js, якоря мобов)
  const direct = SOURCES.filter(s => s.to === id && !/^collection:/.test(s.from) && !(s.kind === 'mob_drop' && /^item:/.test(s.from)) && !placeClosed(placeOf(s.from) || s.from, gameMode, cat));
  const iid = /^item:/.test(id) ? id.slice(5) : null;
  // способы вещи из справочника, открытые в режиме профиля
  const srcs = iid && cat?.items?.[iid] ? sourcesFor(iid, cat, gameMode).sources : [];
  // вещь с рецептом: показываем крафт и материалы, а не поставщиков материалов дальше по цепочке (Enchanted Diamond → острова добычи)
  const cr = iid ? craftOf(iid) : null;
  if (cr) {
    const line = tx`Крафт: ${cr.inputs.slice(0, 4).map(i => `${i.count > 1 ? i.count + ' ' : ''}${i.name}`).join(' + ')}${cr.req ? reqNote(cr.req, /Slayer/.test(cr.req) ? 'need' : 'coll') : ''}`;
    return [{ from: id, kind: 'craft', title: { ru: line, en: line } }, ...direct.filter(s => !s.via).slice(0, 3).map(s => ({ from: s.from, kind: s.kind, title: nodeInfo(s.from).title }))];
  }
  // способ получения словами из справочника (квест, испытание): «Trial of Fire (Dark Thicket)…»
  const fg = srcs.find(x => x.kind === 'forge' && x.inputs?.length);
  if (fg) { const line = tx`Forge: ${fg.inputs.slice(0, 5).map(i => `${i.count > 1 ? i.count + ' ' : ''}${cat.items?.[i.id]?.name || i.id}`).join(' + ')}${fg.req ? reqNote(fg.req) : ''}`; return [{ from: id, kind: 'forge', title: { ru: line, en: line } }]; }
  const ob = srcs.find(x => x.kind === 'obtainment' && x.text);
  // способ словами — главный, только если он главный (rank) или других способов нет: Dragon Essence падает с драконов, а не только у визитёра Tyzzo
  const drops = srcs.filter(x => x.kind === 'drop' && x.by);
  if (ob && (!(ob.rank > 2) || !drops.length)) return [{ from: id, kind: 'obtainment', title: { ru: obtainRu(ob.text), en: ob.text } }];
  // Stranded: NPC закрытого острова зовут на свой остров — SkyBlock Menu → Island NPCs, условие из npc-facts.json strandedMenu
  const called = srcs.map(x => ((x.kind === 'npc_shop' || x.kind === 'trade') && x.by ? { x, menu: npcMenu(x.by, gameMode, cat) } : null)).find(c => c?.menu);
  if (called) {
    const who = String(cat.nodes?.[`npc:${called.x.by}`]?.title || called.x.by.replace(/_NPC$/, '').toLowerCase().replace(/(^|_)\w/g, c => c.slice(-1).toUpperCase())).replace(/ \(NPC\)$/, '');
    const line = tx`${who}: SkyBlock Menu → Island NPCs (условие: ${called.menu})`;
    return [{ from: `npc:${called.x.by}`, kind: called.x.kind, title: { ru: line, en: line } }];
  }
  if (direct.length) return direct.slice(0, 4).map(s => ({ from: s.from, kind: s.kind, title: nodeInfo(s.from).title }));
  // варианты одного моба (Old/Wise/… Ender Dragon) — одним именем; моб без имени в справочнике строку не даёт
  const full = [...new Set(drops.map(x => String(cat?.nodes?.[`mob:${x.by}`]?.name || '').replace(/§./g, '')).filter(Boolean))];
  if (full.length) {
    const base = n => n.split(' ').slice(-2).join(' ');
    const names = [...new Set(full.map(n => (full.filter(x => base(x) === base(n)).length > 1 ? base(n) : n)))];
    const line = tx`Дроп: ${names.slice(0, 4).join(', ')}${names.length > 4 ? tx` и ещё ${names.length - 4}` : ''}`;
    return [{ from: id, kind: 'drop', title: { ru: line, en: line } }];
  }
  return direct.slice(0, 4).map(s => ({ from: s.from, kind: s.kind, title: nodeInfo(s.from).title }));
};

// шаги старого плана (advisor roadmap), которые отвечают цели графа: расчёты, пошаговое «как», гайд, цена
const LEGACY_IDS = [
  [/^skill:(\w+):/, m => [`skill-${m[1]}`]], [/^slayer(?:_boss)?:(\w+):/, m => [`slayer-${m[1]}`]],
  [/^catacombs:/, () => ['dungeon-cata']], [/^floor:M/, () => ['dungeon-master']], [/^floor:F/, () => ['dungeon-cata']],
  [/^hotm:/, () => ['hotm', 'hotm-powder']], [/^hotf:/, () => ['hotf']], [/^(?:rep:|kuudra:|crimson:)/, () => ['crimson-rep', 'kuudra']],
  [/^(?:garden:|island:garden|feature:garden_plots)/, () => ['garden-crops', 'garden-plots']], [/^feature:rift/, () => ['rift-souls']],
];
// старый шаг линии (Catacombs, этаж, тир Slayer) называет свой рубеж: к цели с другим рубежом его текст не подходит
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
function sameTarget(id, l) {
  const text = `${l.title || ''} ${(l.how || []).join(' ')}`;
  let m;
  if ((m = /^slayer_boss:\w+:(\d)$/.exec(id))) { const other = [1, 2, 3, 4, 5].filter(t => t !== +m[1]).some(t => new RegExp(`\\bT${t}\\b`).test(text)); return new RegExp(`\\bT${m[1]}\\b`).test(text) || !other; }
  if ((m = /^floor:([FM])(\d)$/.exec(id))) { const mine = new RegExp(`\\b${m[1]}${m[2]}\\b|Floor ${ROMAN[m[2]]}\\b`); const any = /\b[FM][1-7]\b/.test(text); return mine.test(text) || !any; }
  if (/^catacombs:\d+$/.test(id)) return !/\b[FM][1-7]\b/.test(l.title || '') && !/Пройди [FM][0-7]/.test(text);
  return true;
}
function legacyFor(id, legacy) {
  if (!legacy?.length) return null;
  const rule = MILESTONES[id]?.check?.rule;
  if (rule) { const hit = legacy.find(l => [].concat(rule).includes(l.id)); return hit ? pickLegacy(hit) : null; }
  const items = new Set([...(MILESTONES[id]?.items || []), ...(MILESTONES[id]?.altItems || []).flat(), ...(/^item:/.test(id) ? [id.slice(5)] : [])].map(i => i.split(';')[0]));
  // старый шаг относится к цели, только когда он целиком про её вещи (шаг «Pet Score» с 22 питомцами — не про Lion)
  let hit = items.size ? legacy.find(l => l.items?.length && l.items.every(i => items.has(i.split(';')[0]))) : null;
  // «Улучши свою броню Kuudra» перечисляет материалы и прошлый тир, а не вещи цели: такой шаг узнаём по ступени лестницы
  if (!hit && MILESTONES[id]?.byClass) hit = legacy.find(l => l.mapNode === `ladder:${MILESTONES[id].check.ladderTier.join(':')}`);
  for (const [re, f] of LEGACY_IDS) { const m = !hit && re.exec(id); if (m) hit = legacy.find(l => f(m).includes(l.id) && sameTarget(id, l)); }
  if (!hit) return null;
  return pickLegacy(hit);
}
const pickLegacy = ({ id, title, why, how, calc, payoff, cost, npc, via, duration, guide, items, itemNames, effort }) => ({ id, title, why, how, calc, payoff, cost, ...(npc ? { npc } : {}), ...(via ? { via } : {}), ...(duration ? { duration } : {}), guide, items, itemNames, effort });
/** Что откроется сразу за целью: её прямые дети в графе, которые ещё не выполнены (по порядку маршрута) */
// название с английской парой: «Откроет: …» на /en/ собирается из английских названий (Dojo, Kuudra, Репутация)
const pairOf = t => both(title2(t), t?.en); // { ru, en } → строка с английской парой
const nameOf = id => pairOf(nodeInfo(id).title);
const title2 = t => t?.ru || t?.en || '';

/**
 * @param {object} ctx контекст игрока (как у advisor)
 * @param {{ style?: 'auto'|'buy'|'farm', max?: number, nextMax?: number, legacy?: object[], obtain?: (itemId: string) => object|null }} [opts] obtain — разбор «как получить» вещи (analysis/obtain.js buildObtainGuide), его даёт api; legacy — шаги старого плана (analysis.roadmap): из них берутся расчёты, «как», гайд, цена
 * @returns {{ stage, mode: { id, label, market, note? }, style: string, now: object[], next: { blocker: object, unlocks: object[] }[] }}
 */
/** Цель — ступень «Первой боевой брони» или «Брони для данжей» (gear-ladders.json) */
const isFightArmor = id => /^(starter|dungeon)-armor$/.test(MILESTONES[id]?.ladder || '');
/** Ступень лестницы снаряжения, к которой относится цель: [лестница, номер] или null; у целей, описанных вручную (Divan's Drill), — по их вещи */
const RUNGS = new Map(GEAR_LADDERS.ladders.flatMap(l => l.tiers.map((t, i) => [tierGoalItem(l, t), [l.id, i]])));
const rungOf = id => MILESTONES[id]?.check?.ladderTier || RUNGS.get(MILESTONES[id]?.item) || null;
/** Ступени одной лестницы — по порядку, на тех же местах списка: следующую делают из прошлой (Cropie Armor → Squash → Fermento), а порядок целей
 * плана — по этапу, и Helianthus вставал раньше них */
function ladderOrder(list) {
  const at = new Map();
  list.forEach((s, i) => { const r = rungOf(s.forGoal || s.id); if (r) (at.get(r[0]) || at.set(r[0], []).get(r[0])).push({ i, s, tier: r[1] }); });
  for (const xs of at.values()) { const sorted = [...xs].sort((a, b) => a.tier - b.tier); xs.forEach((x, k) => { list[x.i] = sorted[k].s; }); }
  return list;
}

const shortName = n => String(n).replace(/^Master Mode (M\d): победа$/, '$1').replace(/^Floor ([IVX]+|[A-Z]\d?): победа$/, 'Floor $1');

export function planView(ctx, opts = {}) {
  const m = ctx.m || ctx.member || ctx;
  const mode = profileMode(m.gameMode);
  // без рынка «купить» невозможно: стиль принудительно «фармить»
  const style = !mode.market ? 'farm' : STYLES.includes(opts.style) ? opts.style : 'auto';
  const legacy = (opts.legacy || []).filter(l => !l.done);
  const p = planFor({ ...ctx, legacy }, { max: 40 });
  // место цели закрыто режимом (Stranded: только Private Island и Garden — Dungeons, Crystal Hollows, Forge, Museum): цели нет совсем
  // броня для данжей по классу Dungeons (справочник armor-facts → classes, plan/ladders.js): ступень не по пути класса — не шаг
  // (магу и танку не Superior Dragon и Shadow Assassin), сет класса — только этому классу; без класса — общая лестница
  const myCls = (c => (CLASS_GEAR_FACTS[c] ? c : ''))(String(m.dungeons?.selectedClass || '').toLowerCase());
  // Оружие классов — только цель пути игрока и закрытые ступени выше неё (advisor weaponSkips): хилер с Hyperion идёт путём мага, а не по
  // классу. Первый меч — только пока его дают советы
  const weaponSkip = weaponSkips(ctx);
  // Питомцы — только те, что игроку для чего-то нужны, и по одному следующему на занятие, как в гайдах (plan/pets.js petChoice): магу не Turtle,
  // без Blaze Slayer не Droplet Wisp
  const liquid = Number(ctx.liquid) || 0, market = typeof ctx.price === 'function' ? ctx.price : () => 0;
  const petGoal = s => (MILESTONES[s.forGoal || s.id]?.check?.pet ? s.forGoal || s.id : null);
  const petLadders = playerPets(ctx, { market: mode.market && style !== 'farm' });
  const petGoalOf = r => petGoal({ id: petId(r.type, r.tier) });
  const petOpen = new Set(petLadders.flatMap(L => L.rows.filter(r => r.open).map(petGoalOf)));
  // ступень первой брони или брони для данжей, которую советы перескакивают (ниже цели лестницы: танку на F6 — сразу Necromancer Lord,
  // а не Old Dragon; на Catacombs 15+ первая броня уже не нужна) — не шаг, чтобы «Путь» и советы не спорили (advisor armorChoice);
  // сет, который совет выбрал вместо сета ступени (без рынка Ironman-берсерку Unstable Dragon — цель лучника), виден и не своему классу.
  // Остальные лестницы (буры, удочки, оружие против Slayer…) — так же: ступени ниже цели советов планом не показываем (advisor ladderSkips)
  const armor = armorChoice(ctx), armorSkip = armor.skip, ladderSkip = ladderSkips(ctx);
  const offClass = id => {
    const ms = MILESTONES[id];
    if (perkOf(id)?.none) return true;
    if (petGoal({ id })) return !petOpen.has(id);
    if (ms?.set && armor.picked.has(String(ms.item || '').replace(/_HELMET$/, ''))) return false;
    return ms?.classWeapon || ms?.ladder === 'starter-weapon' ? weaponSkip.has(ms.item) : !!ms?.classes && (myCls ? !ms.classes.includes(myCls) : !!ms.classOnly);
  };
  const skippedTier = id => { const ms = MILESTONES[id]; return isFightArmor(id) ? !!ms?.set && armorSkip.has(String(ms.item || '').replace(/_HELMET$/, '')) : ladderSkip.has(ms?.item); };
  const allowed = s => (mode.darkAuction || !NEEDS_AUCTION.has(s.forGoal || s.id)) && !placeClosed(placeOf(s.forGoal || s.id), m.gameMode) && !offClass(s.forGoal || s.id) && !skippedTier(s.forGoal || s.id);
  const edges = goalEdges();
  const doneIds = new Set();
  const STAGE_ORDER = ['novice', 'early', 'mid', 'late', 'endgame'];
  // в «Откроет» не тянем цели на два этапа и больше впереди игрока в их занятии (новичку Garden не «открывает» питомца эндгейма)
  const near = k => { const i = STAGE_ORDER.indexOf(nodeInfo(k).stage); return i < 0 || i <= stageIn(p.stage, branchOf(k)).index + 1; };
  // цена аксессуара — та же, что в разделе «Аксессуары» (parse/acc-meta.js wayOf): из материалов или у NPC он бывает в разы дешевле аукциона
  const accRow = new Map((ctx.acc?.missing || []).map(r => [r.id, r]));
  // остальные вещи — по карточке аукциона или у NPC, если там дешевле или лотов нет (advisor npcDeal): Angler Armor — 400 монет у Fishing Merchant,
  // Challenging Rod — обмен у Junker Joel, Starter Lava Rod — у Odger
  const npcMemo = new Map();
  const atNpc = id => { if (accRow.has(id) || id.includes(';')) return 0; if (!npcMemo.has(id)) npcMemo.set(id, npcDeal(ctx, [id])?.cost || 0); return npcMemo.get(id); };
  const price = id => {
    if (petItem.has(id) && mode.market) return petWay(id)?.cost || market(id);
    const r = accRow.get(id), ah = market(id), npc = mode.market ? atNpc(id) : 0;
    return /^(craft|npc)$/.test(r?.at) && !r.locked && !r.cond && !r.wait ? r.fullPrice : npc > 0 && !(ah > 0 && ah <= npc) ? npc : ah;
  };
  const methodMemo = new Map();
  /** Способы «как получить» вещь (analysis/obtain.js, их даёт api), кроме закрытых сейчас — тех, где все шаги предупреждения */
  const methodsOf = item => {
    if (!methodMemo.has(item)) {
      let g = null; try { g = typeof opts.obtain === 'function' ? opts.obtain(item) : null; } catch { g = null; }
      methodMemo.set(item, (g?.methods || []).filter(x => !(x.steps || []).every(st => st.warn)));
    }
    return methodMemo.get(item);
  };
  /** Способы с ценой, от дешёвого к дорогому: { at, kind, cost, sec, req, npc, when }. cost — без своих запасов, sec — сколько ждать Forge или Kat, req — чего
   * по профилю ещё нет или не видно (коллекция, HotM, Taming, условие продавца) */
  const waysOf = (item, at) => methodsOf(item).filter(x => at.some(k => METHOD[k].test(x.kind)) && x.total > 0).map(x => {
    const need = [x.req, ...(x.steps || []).map(st => st.req)].find(r => r && r.ok !== true)?.text || x.cond;
    return { at: METHOD.craft.test(x.kind) ? 'craft' : 'npc', kind: x.kind, cost: Math.max(0, x.total - (x.fromStock || 0)), sec: x.duration || 0, npc: x.place?.name, when: x.place?.event?.short, req: need ? tx`нужно: ${need}` : null };
  }).sort((a, b) => a.cost - b.cost);
  // Питомец: готовый, поднять редкость у Kat, выковать или скрафтить — правило то же, что у снаряжения (advisor craftWins). Своего питомца младшей
  // редкости поднимают, даже если Kat держит его несколько дней: он уже есть, а готовый стоит в разы дороже
  const petItem = new Map(petLadders.flatMap(L => L.rows.map(r => [petId(r.type, r.tier).slice(5), r]))), petWays = new Map(); // «item:SHEEP;4» → SHEEP;4
  const petWay = item => {
    if (!petWays.has(item)) {
      const buy = market(item), r = petItem.get(item), best = waysOf(item, ['craft']).find(x => !x.req), raise = r?.own && r.ownTier < r.tier && best?.kind === 'kat';
      const make = best && !(style === 'buy' && buy > 0 && buy <= liquid) && (!buy || craftWins(ctx, { cost: best.cost, long: best.sec >= DAY && !raise }, buy));
      petWays.set(item, make ? best : buy > 0 ? { at: 'market', cost: buy, sec: 0 } : null);
    }
    return petWays.get(item);
  };
  const offered = offeredAccessories(legacy);
  const npcCoins = id => { const r = accRow.get(id); return r ? (r.at === 'npc' && !blocked(r) ? r.price || 0 : 0) : atNpc(id); };
  const fo = { market: mode.market, style, price, npc: npcCoins, liquid, stage: p.stage, offered };
  // «перки за Essence» — не одна Essence, а перк, который нужен этому игроку: название, цена и «как» — его (plan/essence-step.js)
  const perkMemo = new Map();
  const perkOf = id => { if (!perkMemo.has(id)) perkMemo.set(id, essenceStep(ctx, id, fo)); return perkMemo.get(id); };
  // Место в Accessory Bag — по очереди покупок раздела «Аксессуары» (parse/acc-meta.js accSteps): новому аксессуару, когда свободные слоты кончились,
  // нужен ещё слот у Jacobus, старшая версия своего места не занимает. Линия стоит в очереди одной ступенью: её место и слот — у всей линии
  const bag = ctx.acc?.slots, accSteps = (ctx.acc?.steps || []).filter(x => x.kind === 'buy' || x.kind === 'tier'), accStep = new Map(accSteps.map(x => [x.target || x.id, x]));
  const spare = (bag?.free ?? Infinity) - accSteps.filter(x => x.kind === 'buy' && !x.slot && !blocked(x)).length;
  const inLine = item => MILESTONES[`item:${item}`]?.line || [item];
  /** Монеты за саму вещь, если её купят, а не добудут: рынок или материалы; без рынка — цена у NPC, который продаёт её сейчас и этому игроку,
   * или ставка на Dark Auction, если вещь дают только там; не по карману — 0 */
  const bidOn = item => (mode.market ? null : bidFor(ctx, item, fo));
  const buyFor = item => { const c = mode.market ? price(item) : npcCoins(item) || bidOn(item)?.coins; return c > 0 && c <= liquid ? c : 0; };
  /** Что взять для цели-вещи: у сета брони — все недостающие части, иначе саму вещь */
  const needOf = s => { const ms = MILESTONES[s.forGoal || s.id]; return ms?.set ? setNeeds(ctx, setsOf(ctx, ms)[0]) : [s.id.slice(5)]; };
  /** Монеты за весь шаг (Angler Armor — 4 × 100); не по карману или часть не купить — 0 */
  const buyStep = s => { const parts = needOf(s).map(buyFor), sum = parts.reduce((a, b) => a + b, 0); return parts.length && parts.every(x => x > 0) && sum <= liquid ? sum : 0; };
  /** Шаг — покупка у NPC: у него есть всё, и там дешевле рынка */
  const fromNpc = s => buyStep(s) > 0 && needOf(s).every(id => atNpc(id) > 0 && (!mode.market || atNpc(id) === price(id)));
  /** Первую такую вещь дарят (Odger — Starter Lava Rod): это не покупка, цены у шага нет. На Stranded этот способ закрыт — там её продают */
  const gift = s => /^item:/.test(s.id) && sourcesFor(s.id.slice(5), getCatalog(), m.gameMode).sources.some(x => x.gift);
  /** Аксессуар продаёт NPC, а условия в профиле не видно (Shady Ring у Lucius — после первой покупки на Dark Auction): это покупка, с ценой и условием */
  const ifMet = id => { const r = /^item:/.test(id) ? accRow.get(id.slice(5)) : null; return r?.at === 'npc' && r.npc && r.cond && !r.locked && !r.wait && r.price > 0 && r.price <= liquid ? r : null; };
  /** Что брать для цели: недостающие части того сета ступени, который дешевле, или саму вещь */
  const partsOf = s => {
    const ms = MILESTONES[s.forGoal || s.id];
    if (!ms?.set) return [s.id.slice(5)];
    const ids = setPick(ctx, ms, fo.price)?.ids || setsOf(ctx, ms)[0], need = setNeeds(ctx, ids);
    return need.length ? need : ids;
  };
  // снаряжение без шага советов — по тем же правилам, что в советах (advisor goodsWay): готовое, крафт или NPC
  const goodsMemo = new Map();
  const goodsOf = s => {
    const id = s.forGoal || s.id;
    if (!goodsMemo.has(id)) {
      const d = goodsWay(ctx, partsOf(s)), open = d?.craft ? recipe(s) : false, ready = d?.ah > 0 ? (MILESTONES[id]?.set && setCost(ctx, MILESTONES[id], fo.price)) || d.ah : 0;
      const alt = d?.craft && { at: 'craft', kind: d.craft.forge ? 'forge' : 'craft', cost: d.craft.cost, sec: d.craft.duration || 0, wait: open !== true, req: open === true ? null : d.craft.req };
      const w = !d ? null : d.kind === 'craft' && open ? alt : d.kind === 'npc' ? { at: 'npc', cost: d.cost, sec: 0 } : ready ? { at: 'market', cost: ready, sec: 0 } : null;
      goodsMemo.set(id, w && { ...w, ready, alt: w === alt ? null : alt });
    }
    return goodsMemo.get(id);
  };
  /**
   * Каким способом берут вещь шага: цена, время и «Как» — об одном и том же. { at: 'market'|'npc'|'craft', cost, sec, wait?, bought? } (wait — рецепт
   * ещё закрыт, bought — цена крафта аксессуара считает материалы готовыми с Bazaar) или null: рынка нет, игрок добывает сам, цены нет или не по карману — тогда способ выбирает obtainOf
   */
  const wayOf = (s, leg = legacyFor(s.forGoal || s.id, legacy)) => {
    const ms = MILESTONES[s.forGoal || s.id], item = /^item:/.test(s.id) ? s.id.slice(5) : null, r = accRow.get(item);
    if (!item || !mode.market || style === 'farm' || ms?.buy || ms?.check?.essencePerks || gift(s) || kuudraOf(ctx, ms)) return null;
    const w = leg?.via && leg.cost > 0 ? { at: leg.via === 'ah' ? 'market' : leg.via, cost: leg.cost, sec: leg.duration || 0, wait: leg.via === 'craft' && recipe(s) !== true, told: true }
      : r ? (/^(craft|npc)$/.test(r.at) && !blocked(r) ? { at: r.at, cost: r.fullPrice, sec: r.duration || 0, ready: market(item), bought: true } : market(item) > 0 ? { at: 'market', cost: market(item), sec: 0 } : null)
      : petItem.has(item) ? petWay(item) : goodsOf(s);
    return w && w.cost <= liquid ? w : null;
  };
  /** Второй способ — одной строкой под первым: чем дешевле купить готовое (крафт, Forge, Kat, NPC; закрытый рецепт — только если вдвое) или почём
   * готовое, если делают самому. Шаг советов (told) называет оба сам */
  const otherWay = (s, item, way) => {
    if (!way || way.told) return null;
    if (way.at === 'market') {
      const x = (way.alt !== undefined ? [way.alt].filter(Boolean) : waysOf(item, ['craft', 'npc'])).find(a => a.cost > 0 && a.cost < way.cost * (a.req ? 0.5 : CRAFT_WORTH));
      if (!x) return null;
      const sum = fmtCoins(x.cost), what = x.at === 'npc' ? tx`Дешевле у NPC ${x.npc}${x.when ? tx` (${x.when})` : ''}: ~${sum}`
        : x.kind === 'kat' ? tx`Дешевле взять младшую редкость и поднять у Kat: ~${sum} за всё, ${fmtDuration(x.sec)}` : x.kind === 'forge' ? tx`Дешевле выковать в Forge: материалы ~${sum}, ${fmtDuration(x.sec)}` : tx`Дешевле скрафтить: материалы ~${sum}`;
      return x.req ? tx`${what} (${x.req})` : what;
    }
    const ready = way.at === 'craft' ? way.ready ?? market(item) : 0;
    return ready > 0 && ready <= liquid ? (way.sec >= 3600 ? tx`Или купить готовое: ~${fmtCoins(ready)}, без ожидания` : tx`Или купить готовое: ~${fmtCoins(ready)}`) : null;
  };
  /** Цена слота под аксессуар (покупка у Jacobus — сразу два); место есть, не нужно или купить уже нечего — 0 */
  const slotOf = item => {
    const r = accRow.get(item);
    if (!r || r.upgradeFrom || r.buys || !bag?.next) return 0;
    const q = accStep.get(item) || inLine(item).map(x => accStep.get(x)).find(x => x && !blocked(x));
    return q && !blocked(q) ? q.slot || 0 : spare > 0 ? 0 : bag.next.cost / bag.next.slots;
  };
  // «откроет» называет только то, что после шага станет посильным: редкий дроп и дальние этапы туда не идут
  // (условие вещи, которое выполняет сам шаг, — выполнено: Hyper Cleaver берут после Floor III, и его победа Hyper Cleaver открывает)
  const feasMemo = new Map();
  const canDo = (k, from) => { const key = `${k}|${from}`; if (!feasMemo.has(key)) { let r = true; try { const f = feasibility(ctx, k, { ...fo, assume: from }); r = f.ok || f.kind === 'source'; } catch { r = true; } feasMemo.set(key, r); } return feasMemo.get(key); };
  // ребро-источник считается «открывает» только когда источник даёт саму вещь цели, а не ингредиент где-то в её рецепте
  const ownSource = e => { if (e.kind !== 'source') return true; const ms = MILESTONES[e.to] || {}; const own = new Set([...(ms.items || []), ...(ms.item ? [ms.item] : []), ...(ms.pet ? [ms.pet] : []), ...(/^item:/.test(e.to) ? [e.to.slice(5), e.to.slice(5).split(';')[0]] : [])]); return !e.via || own.has(e.via); };
  // …и только когда без шага её не добыть: Essence Ice падает на Floor IV, но её и так ловят в Jerry's Workshop — победа её не «открывает»
  const farmMemo = new Map();
  const farmNow = k => { if (!farmMemo.has(k)) { let r = false; try { r = feasibility(ctx, k, { ...fo, market: false, style: 'farm' }).ok; } catch { r = false; } farmMemo.set(k, r); } return farmMemo.get(k); };
  const kids = id => edges.filter(e => e.from === id && !doneIds.has(e.to) && !offClass(e.to) && near(e.to) && ownSource(e) && canDo(e.to, id) && !(e.kind === 'source' && farmNow(e.to))).map(e => e.to);
  const sameFamily = (a, b) => a.split(':')[0] === b.split(':')[0] && /^(catacombs|skill|slayer|hotm|hotf|garden|slayer_boss|floor)/.test(a);
  /** Что откроет сама цель: чьё требование она закрывает — без ступеней той же линии и того, что игроку пока не по силам */
  const opensOf = id => { const hard = new Set(edges.filter(e => e.from === id && e.kind !== 'opens').map(e => e.to)); return kids(id).filter(k => hard.has(k) && !sameFamily(id, k) && !skippedIds.has(k)); };
  /** Другие невыполненные требования цели, кроме шага from */
  const needsElse = (id, from) => [...new Set(edges.filter(e => e.to === id && e.from !== from && e.kind === 'requires' && !statusOf(ctx, e.from)?.done).map(e => e.from))];
  /** Всё, что ведёт к цели: её требования и «открывает» — на четыре ступени назад */
  const leadersOf = id => {
    const out = new Set([id]);
    for (let d = 0, layer = [id]; d < 4 && layer.length; d++) { layer = [...new Set(edges.filter(e => layer.includes(e.to) && /^(requires|opens)$/.test(e.kind) && !out.has(e.from)).map(e => e.from))]; for (const x of layer) out.add(x); }
    return out;
  };

  // цена: предметы цели по живым ценам (вещь цели или набор из milestone.buy, например 8 Summoning Eye)
  const costOf = (s, isItem) => {
    const perk = perkOf(s.forGoal || s.id);
    if (perk) return Math.round(perk.cost) || null;
    if (!mode.market) return (isItem && buyStep(s)) || null;
    const buy = MILESTONES[s.forGoal || s.id]?.buy;
    if (buy) { const parts = Object.entries(buy).map(([id, n]) => price(id) * n); return parts.every(x => x > 0) ? Math.round(parts.reduce((a, b) => a + b, 0)) : null; }
    if (!isItem) return null;
    const way = wayOf(s);
    if (way) return Math.round(way.cost) || null;
    if (MILESTONES[s.forGoal || s.id]?.set) return setCost(ctx, MILESTONES[s.forGoal || s.id], price); // сет брони: недостающие части вместе
    const whole = price(s.id.slice(5)) > 0 ? Math.round(price(s.id.slice(5))) : null;
    // целая вещь не по карману, а её рецепт из справочника дешевле: цена шага — цена частей (Frost Wisp: Droplet Wisp + Wisp Upgrade Stone)
    if (whole > liquid) { const parts = (craftOf(s.id.slice(5))?.inputs || []).map(i => price(i.id) * (i.count || 1)); const sum = parts.length && parts.every(x => x > 0) ? Math.round(parts.reduce((a, b) => a + b, 0)) : null; if (sum && sum < whole) return sum; }
    return whole;
  };
  const collOf = s => craftCollection(ctx, MILESTONES[s.forGoal || s.id]?.items || [s.id.slice(5)]);
  /** Требование рецепта: true — выполнено или его нет, 'way' — коллекция откроется, пока копишь материалы (Hardened Diamond), false — ещё далеко */
  const recipe = s => {
    const coll = collOf(s);
    if (coll) return coll.left === 0 || (coll.ok && 'way');
    const rq = craftReqNode(s.id.slice(5));
    return !rq || !!statusOf(ctx, rq).done;
  };
  /** Цена шага советов по карману: 'now' — купить вещь или материалы на неё, 'way' — материалы есть на что купить (Hardened Diamond Armor: сам сет
   * ~460 тыс., а 24 Enchanted Diamond ~31 тыс.), но рецепт сперва откроет своя добыча; null — не по карману, рынка нет или игрок добывает сам */
  const handy = (s, leg) => {
    if (!mode.market || style === 'farm' || !(leg?.cost > 0 && leg.cost <= liquid)) return null;
    const ms = MILESTONES[s.forGoal || s.id], whole = ms?.set ? setCost(ctx, ms, fo.price) : fo.price(s.id.slice(5));
    return (whole > 0 && leg.cost >= whole) || recipe(s) === true ? 'now' : 'way';
  };
  // грубая оценка времени по типу цели: минуты (настройка, покупка), часы (боссы, уровни рядом), дни (дальние уровни)
  const hoursOf = new Map(), farmSet = new Map(); // цель → сколько часов добывать вещь и какой из равных сетов добывают (feasibility)
  /** Время там, где его видно по самой цели, а не по старому шагу советов. Боевой или добывающий скилл — по тому, сколько осталось опыта: Combat
   * 12→15 — 45 тыс., 47→50 — 11 млн; граница часов — опыт одного уровня до 30-го (1,2 млн), долго — больше 40 часов даже при миллионе в час.
   * Репутация — больше, чем за день; победа над боссом Slayer — один квест, а не весь уровень. null — цель другого вида */
  const levelTime = s => {
    const id = s.forGoal || s.id, sk = /^skill:(combat|mining|farming|foraging|fishing):(\d+)$/.exec(id);
    if (/^slayer_boss:/.test(id)) return 'часы';
    if (/^rep:/.test(id) && s.need != null) return s.need - (s.have || 0) > REP_PER_DAY ? 'дни' : 'часы';
    const left = sk && m.skills?.[sk[1]] ? xpToLevel(sk[1], m.skills[sk[1]], +sk[2]) : 0;
    return !left ? null : left > 4e7 ? 'долго' : left > 1.2e6 ? 'дни' : 'часы';
  };
  const farmTime = hours => (hours > LONG_FARM_HOURS ? 'долго' : hours >= DAYS_FROM ? 'дни' : 'часы');
  const timeOf = (s, isItem) => {
    const id = s.forGoal || s.id, gap = s.need != null && s.have != null ? s.need - s.have : null, perk = perkOf(id);
    if (perk) return perk.how === 'farm' ? farmTime(perk.hours) : 'минуты';
    if (/^(skill|catacombs|slayer|hotm|hotf|garden):/.test(id)) { const lvl = s.have ?? 0; return gap == null ? 'часы' : lvl < 10 && gap <= 5 ? 'часы' : gap <= 1 && lvl < 30 ? 'часы' : 'дни'; }
    // вход, который не купить (8 Summoning Eye без рынка), копится днями
    if (MILESTONES[id]?.buy && !mode.market) return 'дни';
    if (/^(mob|slayer_boss|floor|kuudra|dojo):|^island:combat_3$/.test(id)) return 'часы';
    if (isItem) {
      const it = s.id.slice(5), leg = legacyFor(s.forGoal || s.id, legacy);
      if ((leg?.npc && leg.cost <= liquid) || gift(s)) return 'минуты'; // NPC меняет вещь за монеты или дарит
      // без рынка: у NPC — сразу, а лот Dark Auction выходит не каждый час (Wither Artifact — в трети аукционов, Hegemony Artifact — в 3%)
      if (!mode.market && buyStep(s)) { const bid = bidOn(it); return !bid ? 'минуты' : farmTime(bid.hours); }
      const way = wayOf(s, leg);
      if (way) return way.wait ? (collOf(s)?.dig > LONG_DIG ? 'дни' : 'часы') : waitText(way.sec);
      if (handy(s, leg)) return handy(s, leg) === 'now' ? 'минуты' : collOf(s)?.dig > LONG_DIG ? 'дни' : 'часы';
      // покупка по карману — минуты; крафт с невзятой коллекцией/уровнем, десятки тысяч штук сырья или подъём редкости у Kat — дни
      const whole = MILESTONES[id]?.set ? setCost(ctx, MILESTONES[id], fo.price) : fo.price(it); // сет — все недостающие части, а не один шлем
      if (mode.market && style !== 'farm' && whole > 0 && whole <= liquid) return 'минуты';
      const wait = kuudraOf(ctx, MILESTONES[id])?.plan.days || waitDays(ctx, it); // Heavy Pearl на звёзды без рынка — 3 в сутки
      if (wait != null) return wait >= 30 ? 'долго' : wait >= 1 ? 'дни' : wait > 0 ? 'часы' : 'минуты';
      const farm = hoursOf.get(id) || 0; // весь путь добычи по справочнику (feasible.js farmHours), у сета — все недостающие части
      if (farm > LONG_FARM_HOURS) return 'долго';
      const coll = collOf(s); // рецепт ждёт коллекцию: 5 000 Fig Log на Fig Hew — вечер, 25 000 Ender Pearl на Aspect of the End — дни
      return farm >= DAYS_FROM || (coll ? coll.dig > LONG_DIG || coll.raw > LONG_DIG : !recipe(s)) || makeTime(it) >= DAY ? 'дни' : 'часы';
    }
    return /^feature:/.test(id) && legacyFor(id, legacy)?.effort === 'нужно добыть' ? 'дни' : 'минуты'; // без рынка книги и Recombobulator на пять вещей — не минуты
  };
  // «что осталось» у цели-предмета из сета брони: N/4 частей
  const leftOf = s => {
    const id = s.forGoal || s.id, m = /^item:(\w+)_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.exec(id), ms = MILESTONES[id];
    if (!m || !ctx.owned) return null;
    // ступень из нескольких равных сетов (Mineral / Glacite Armor) — по тому, что собран больше
    const sets = ms?.set && ms.items?.length === 4 ? setsOf(ctx, ms) : [['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(x => `${m[1]}_${x}`)];
    return tx`${Math.max(...sets.map(ids => ids.filter(x => ownsItem(ctx.owned, x)).length))}/4 части`;
  };
  const skippedIds = new Set();
  // где взять ингредиент без рынка: купить или обменять у NPC (кто, за что, когда), скрафтить, Forge — та же строка, что в советах, и сразу на все штуки
  const ingredientHow = (itemId, count, unknown) => {
    let h = null; try { h = obtainHint(neu.items, itemId, { gameMode: m.gameMode, cat: getCatalog(), count }); } catch { h = null; }
    return h && (/^(npc|craft|forge|shop)$/.test(h.kind) || (unknown && h.text !== 'добыть самому')) ? h.text : null;
  };
  // расчёт готовности к слееру (один раз на слеер): нужен и для «по силам», и для оценки фарма уровня
  const plans = {};
  let kitMemo; const kitOf = () => { if (kitMemo === undefined) { try { kitMemo = typeof ctx.kit === 'function' ? ctx.kit() : null; } catch { kitMemo = null; } } return kitMemo; };
  const planOf = key => { if (!(key in plans)) { try { plans[key] = (kitOf() || opts.slayerPlanFn) ? (opts.slayerPlanFn || slayerPlan)(m, key, kitOf(), ctx.data?.slayerBossXpType?.[key] || ctx.data?.slayerBossXp || []) : null; } catch { plans[key] = null; } } return plans[key]; };
  const obtainOf = (item, way = null, other = null) => {
    const q = questStep(item);
    if (q) return { kind: 'quest', title: tx`${q.title}: шаг ${q.step} из ${q.of}`, steps: q.lines, place: null, total: null };
    // выбранный способ шага (wayOf), а кто добывает сам — всё, кроме рынка: самый дешёвый
    const all = methodsOf(item), fit = way ? all.filter(x => METHOD[way.at].test(x.kind)) : style === 'farm' && mode.market ? all.filter(x => !METHOD.market.test(x.kind)) : [];
    const meth = fit.length ? [...fit].sort((a, b) => (a.total ?? Infinity) - (a.fromStock || 0) - ((b.total ?? Infinity) - (b.fromStock || 0)) || 0) : all;
    // способ по карману: «лучший» по цене бывает покупкой целой вещи дороже свободных монет — тогда берём способ, который по деньгам проходит (крафт из частей, добыча)
    const fits = x => x.total == null || x.total - (x.fromStock || 0) <= liquid;
    const top = (!fit.length && meth.find(x => x.best)) || meth[0];
    const best = top && !fits(top) ? (meth.filter(x => x !== top && fits(x)).sort((a, b) => (a.total ?? Infinity) - (b.total ?? Infinity))[0] || null) : top;
    // ни один разобранный способ не по карману — отдаём путь из справочника (acquire), а не покупку дороже кошелька
    if (!best) return null;
    // состав: у шага «собери ингредиенты» раскрываем дерево первого уровня (сколько, чего, откуда выгоднее и почём)
    const steps = [];
    for (const st of best.steps || []) {
      if (!st.text || st.sell) continue; // «продать лишнее» — для страницы вещи, а не для «как получить»
      steps.push(sameKey(String(st.text), x => x.replace(/\.\.(\s|$)/g, '.$1')));
      // плата NPC — уже в тексте шага, а откуда взять North Stars, Pelts или вещи на обмен — строкой ниже
      for (const n of st.tree || (best.kind === 'npc' ? (st.items || []).filter(x => x.via !== 'coins') : [])) {
        if (n.via === 'currency') { if (n.viaRu !== n.name) steps.push(n.viaRu); continue; }
        // без рынка (Ironman и т. п.) источник ингредиента берём из справочника с учётом режима, а не из рыночного разбора
        const got = n.have > 0 && !n.need, blank = n.via === 'none', own = !got && (!mode.market || blank) && n.id && n.via !== 'coins' ? ingredientHow(n.id, n.need || n.count || 1, blank) : null;
        // купить у NPC можно не всегда и не каждому: срок и условие — рядом с именем NPC
        const when = [n.when, n.reqRu ? tx`нужно: ${n.reqRu}` : null].filter(Boolean).join('; ');
        // аксессуар крафтят из готовых материалов: делать 72 Enchanted Lapis Lazuli из 11 520 Lapis Lazuli дешевле, но цена шага — не про это
        const raw = way?.bought && !got && n.via === 'craft' && n.alt?.via === 'bazaar' ? n.alt.unit * (n.need || n.count || 1) : 0;
        if (raw) { steps.push(tx`— ${n.count > 1 ? `${n.count}× ` : ''}${n.name}: Bazaar, ~${fmtCoins(raw)} монет (самому из сырья — ~${fmtCoins(n.total)})`); continue; }
        const how = got ? 'уже есть' : own || (n.viaRu && n.via !== 'coins' ? (when ? tx`${n.viaRu} (${when})` : n.viaRu) : null);
        steps.push(tx`— ${n.count > 1 ? `${n.count}× ` : ''}${n.name || n.id}${how ? tx`: ${how}` : ''}${!own && !got && n.total > 0 && n.via !== 'coins' ? tx`, ~${fmtCoins(n.total)} монет` : ''}`);
      }
    }
    if (other) steps.push(other);
    return { kind: best.kind, title: best.title, steps, place: best.place ? { name: best.place.name, island: best.place.islandRu || best.place.island || null, coords: best.place.coords || null, warp: best.place.warp?.warp || null } : null, total: best.total ?? null };
  };
  // вещь, которую для Dungeons Malik превращает в Dungeon item (драконы, Juju Shortbow, Terminator): цена и уровень Catacombs — справочник
  // (catalog/gear.js conversionOf). Уровень нужен только превращённой вещи (вики Dungeoneering/Leveling Rewards), но без превращения она в Dungeons слаба
  const cataLv = m?.dungeons?.catacombs?.level || 0;
  /** Сет ступени из нескольких равных сетов, к которому относится цена шага (feasible.js setPick): { ids, name } или null — сет один или рынка нет */
  const altSet = s => {
    const ms = MILESTONES[s.forGoal || s.id], pick = mode.market && style !== 'farm' && /^item:/.test(s.id) ? setPick(ctx, ms, fo.price) : null;
    return pick?.alt ? { ids: pick.ids, name: setName(pick.ids[0].replace(/_HELMET$/, '')) } : null;
  };
  const conversion = s => { const ms = MILESTONES[s.forGoal || s.id]; return /^item:/.test(s.id) ? conversionOf(altSet(s)?.ids || (ms?.items?.length ? ms.items : [s.id.slice(5)]), getCatalog()) : null; };
  const dungeonCata = s => { const c = conversion(s); return c && c.cata > cataLv ? c.cata : 0; };
  /** «Для Dungeons: с Catacombs 15 преврати в Dungeon item у Malik (150 Dragon Essence)»; у шага советов (leg) эта строка уже своя */
  const malikNote = (s, leg) => {
    const c = conversion(s);
    // Hardened Diamond — броня на первые забеги: Essence на неё не добывают
    if (!c || !(cataLv || s.branch === 'dungeons') || stopgapArmor(...(MILESTONES[s.forGoal || s.id]?.check?.ladderTier || [])) || (leg?.how || []).some(h => /Malik/.test(h))) return '';
    const cost = tx`${c.amount} ${prettyId(`ESSENCE_${c.essence}`)}`;
    return c.cata > cataLv ? tx`Для Dungeons: с Catacombs ${c.cata} преврати в Dungeon item у Malik (${cost})` : tx`Для Dungeons преврати в Dungeon item у Malik (${cost})`;
  };
  /** «Дешевле всего — Glacite Armor»: цена ступени из нескольких сетов — этого сета; шаг советов (leg) с ценой сет уже называет */
  const altNote = (s, leg) => { const a = leg?.cost > 0 ? null : altSet(s); return a ? tx`Дешевле всего — ${a.name}` : ''; };
  /** Сет брони: «как получить» — про часть, которой у игрока ещё нет, а не всегда про шлем. same — остальные части того же сета и берутся так же */
  const setPart = s => {
    const ms = MILESTONES[s.forGoal || s.id];
    if (!ms?.set || !ms.items?.length) return null;
    const ids = (mode.market && style !== 'farm' && setPick(ctx, ms, fo.price)?.ids) || farmSet.get(s.forGoal || s.id) || setsOf(ctx, ms)[0], need = setNeeds(ctx, ids), id = need[0] || ids[0];
    return { id, name: ctx.name(id), rest: Math.max(0, need.length - 1), pair: ids.length === 2, same: new Set(ids.map(x => x.replace(/_[A-Z]+$/, ''))).size === 1 };
  };
  /** «Зачем» у уровня Garden и Heart of the Forest — что даёт он сам: те же данные, что в гайдах */
  const levelGives = id => {
    const [, kind, n] = /^(garden|hotf):(\d+)$/.exec(id) || [], L = Number(n);
    if (kind === 'garden') {
      const o = gardenOpens(L), list = [...o.crops, ...(o.tier ? [tx`Crop Upgrades до уровня ${o.tier}`] : []), ...o.extra, ...(o.pests.length ? [tx`Pests: ${o.pests.join(', ')}`] : [])];
      const all = to => list.map(to).join(', ');
      return list.length ? tx`Откроет: ${both(all(x => x), all(x => getTranslator().tr(x)))}` : null;
    }
    if (kind === 'hotf') { const perks = tierPerks('hotf', L); return perks.length ? tx`+${hotfTokens(L) - hotfTokens(L - 1)} Token of the Forest и новые перки: ${perks.join(', ')}` : null; }
    return null;
  };
  /** Вещь без другой причины — её статы из карточки: «Foraging Fortune 25, Sweep 5 у каждой вещи» */
  const itemGives = s => {
    const ids = MILESTONES[s.forGoal || s.id]?.items || (/^item:/.test(s.id) ? [s.id.slice(5)] : []), of = id => statList(getCatalog()?.items?.[id]?.stats).slice(0, 3).map(x => `${x.name} ${x.value}`).join(', ');
    const list = [...new Set(ids.map(of))];
    return list.length === 1 && list[0] ? (ids.length > 1 ? tx`${list[0]} у каждой вещи` : list[0]) : null;
  };
  /** Уровень Slayer: сколько опыта осталось, сколько это боссов на тире, который игрок уже фармит, и цена квестов; null — не уровень или боссов не
   * посчитать. Inferno Demonlord без кинжалов — на тире, который пойдёт с ними (slayer-ready.js hypo) */
  const grindOf = id => {
    const [, key, lvl] = /^slayer:(\w+):(\d+)$/.exec(id) || [];
    if (!key || key === 'vampire') return null;
    const sl = m.slayers?.[key], plan = planOf(key), left = (sl?.xpForNext || 0) - (sl?.xp || 0);
    const armed = plan?.tiers?.filter(t => t.open && /^(easy|ok)$/.test(t.hypo?.verdict)).at(-1), f = armed?.tier > (plan?.farm?.tier || 0) ? armed : plan?.farm;
    if (!(f?.xp > 0 && left > 0) || +lvl !== (sl?.level || 0) + 1) return null;
    const n = Math.ceil(left / f.xp);
    return { n, tier: f.tier, left, cost: n * ((QUEST_COST[key] || QUEST_COST.default)[f.tier - 1] || 0), daggers: f === armed };
  };
  /** Кинжалов для Inferno Demonlord нет, взять их уже можно, и с ними T2 по силам: сначала они, потом бои до следующего уровня Blaze Slayer */
  const daggersFirst = id => /^slayer:blaze:/.test(id) && (m.slayers?.blaze?.level || 0) >= 2 && !m.inv?.apiDisabled && planOf('blaze')?.tiers?.[1]?.verdict === 'no-weapon'
    && !!(grindOf(id)?.daggers || legacyFor(id, legacy)?.items?.length);
  const decorate = s => {
    const info = nodeInfo(s.id), perk = perkOf(s.forGoal || s.id), isItem = /^item:/.test(s.id) && s.type !== 'train' && !perk;
    const sold = ifMet(s.id), soldHow = sold && tx`Купить у NPC ${sold.npc} (нужно: ${sold.cond})`;
    const acquire = perk ? [] : sold ? [{ from: s.id, kind: 'npc_shop', title: { ru: soldHow, en: soldHow } }] : acquireOf(s.id, m.gameMode);
    const leg = legacyFor(s.forGoal || s.id, legacy);
    // «зачем»: решение маршрута (opens), иначе — что откроется за целью (не следующий уровень той же ступени)
    const ruleLeg = MILESTONES[s.forGoal || s.id]?.check?.rule && leg ? leg : null; // цель-правило: название и «зачем» считает старый расчёт по профилю (конкретные числа)
    // причина — только про то, что ещё впереди: «в броне проще дойти до Entrance» не для того, кто его прошёл. У снаряжения «следующий тир: …» —
    // если другой причины нет
    const ladderGear = !!MILESTONES[s.forGoal || s.id]?.ladder;
    // «Garden 3: …» у шага Garden 2 и «дальше Figstone Splitter» у Fig Hew — это про следующую ступень, а не ответ на «зачем»
    const isGeneric = w => /следующий (тир|рубеж|уровень|топор)|следующая ступень|^питомец /.test(w?.why || '') || (!!w?.to && sameFamily(s.forGoal || s.id, w.to));
    const reasons = (s.why || []).filter(w => !w.to || (!skippedIds.has(w.to) && !offClass(w.to) && !placeClosed(placeOf(w.to), m.gameMode) && !statusOf(ctx, w.to)?.done));
    const reason = (ruleLeg?.why && { why: ruleLeg.why }) || (ladderGear && reasons.find(w => !isGeneric(w))) || reasons[0], own = reason?.why;
    const hard = (a, b) => edges.some(e => e.from === a && e.to === b && e.kind !== 'opens');
    const isGear = k => !!MILESTONES[k]?.ladder; // вещь из лестниц снаряжения (gear-ladders.json)
    const useful = opensOf(s.forGoal || s.id);
    const generic = isGeneric(reason);
    // аксессуар: сколько Accessory Power он даст и почём (расчёт раздела «Аксессуары») — это и есть ответ на «зачем»
    const row = isItem ? accRow.get(s.id.slice(5)) : null;
    const slot = row ? slotOf(row.id) : 0;
    const per = row?.perMp > 0 ? fmtCoins(row.perMp + slot / row.gain) : null;
    const apTxt = !(row?.gain > 0) ? null : per && slot ? tx`+${row.gain} Accessory Power, ~${per} монет за 1 AP вместе со слотом в сумке (~${fmtCoins(slot)})`
      : per ? tx`+${row.gain} Accessory Power, ~${per} монет за 1 AP` : slot ? tx`+${row.gain} Accessory Power, нужен слот в сумке (~${fmtCoins(slot)})` : tx`+${row.gain} Accessory Power`;
    // ближайшее открытие дальше по той же линии уровней: «на Fishing 45 откроется Lord Jawbus»; броня и оружие важнее мелочи по пути
    // (Enderman Slayer 3 — Voidedge Katana, а не Soulflow Pile на втором уровне)
    const ahead = () => {
      const start = s.forGoal || s.id; const seen = new Set([start]); let layer = [start], first = null;
      for (let d = 0; d < 6 && layer.length; d++) {
        const nxt = [];
        for (const id of layer) {
          const opened = kids(id).filter(k => !sameFamily(id, k) && hard(id, k)), gear = opened.filter(isGear);
          if (gear.length || (opened.length && !first)) {
            const text = tx`Откроет${id === start ? '' : tx` на ${shortName(nameOf(id))}`}: ${opensTxt(id, [...gear, ...opened.filter(k => !isGear(k))])}`;
            if (gear.length) return text;
            first = text;
          }
          for (const k of kids(id)) if (sameFamily(id, k) && !seen.has(k)) { seen.add(k); nxt.push(k); }
        }
        layer = nxt;
      }
      return first;
    };
    const lvl = /^skill:/.test(s.forGoal || s.id) ? 'Каждый уровень даёт статы и SkyBlock XP' : null;
    // «Откроет X (ещё нужно Y)»: другие невыполненные условия открываемого
    const opensTxt = (from, ids) => ids.slice(0, 3).map(k => {
      const more = [...new Set(needsElse(k, from).map(nameOf))].slice(0, 2);
      return more.length ? tx`${shortName(nameOf(k))} · нужно ${more.map(shortName).join(', ')}` : nameOf(k);
    }).join(', ');
    const aheadTxt = () => { const r = ahead(); return r; };
    // заметка цели без «вики …, » в начале; на /en/ — та же заметка из словаря, тоже без него
    const note = MILESTONES[s.forGoal || s.id]?.note || '', noteEn = getTranslator().tr(note).replace(/^wiki hypixelskyblock\.minecraft\.wiki,\s*/, '');
    const noteTxt = note.replace(/^вики hypixelskyblock\.minecraft\.wiki,\s*/, '');
    if (noteEn !== note) both(noteTxt, noteEn);
    // пустое «зачем»: одна строка «что даёт» из заметки цели (первое предложение)
    const gives = ladderGear ? noteTxt || null : noteTxt ? firstLine(noteTxt) : null; // заметка ступени — вся: «Sea Creature Chance 10 — …»
    if (gives && gives !== noteTxt && noteEn !== note) both(gives, firstLine(noteEn)); // на /en/ — та же строка из английской заметки
    // «следующий тир: Hyper Cleaver» — не ответ на «зачем»: у снаряжения вместо него строка «что даёт»
    const why = perk ? perk.why : own && !generic ? own : apTxt ? apTxt : (generic && levelGives(s.forGoal || s.id)) || (useful.length ? tx`Откроет: ${opensTxt(s.forGoal || s.id, useful)}` : null) || (generic && (aheadTxt() || lvl || (ladderGear && (leg?.why || gives)))) || own || lvl || (/^slayer_boss:/.test(s.forGoal || s.id) ? 'Старший тир даёт больше опыта Slayer за бой и свой дроп' : null);
    // уровень Slayer: сколько осталось по факту — опыт, боссы на тире, который игрок уже фармит, и цена квестов
    const grind = grindOf(s.forGoal || s.id);
    const bare = daggersFirst(s.forGoal || s.id);
    const grindTxt = !grind ? null : grind.daggers ? tx`Сначала возьми кинжалы: без них по T2 и старше проходит только 1% урона. С ними до уровня ~${grind.n.toLocaleString('ru-RU')} ${plural(grind.n, 'босс', 'босса', 'боссов')} T${grind.tier}, квесты у Maddox по ~${Math.round(grind.cost / grind.n).toLocaleString('ru-RU')} монет за бой`
      : grind.n === 1 ? tx`Осталось ${grind.left.toLocaleString('ru-RU')} опыта: хватит одного босса T${grind.tier}, квест у Maddox ~${grind.cost.toLocaleString('ru-RU')} монет`
      : tx`Осталось ${grind.left.toLocaleString('ru-RU')} опыта: ~${grind.n.toLocaleString('ru-RU')} ${plural(grind.n, 'босс', 'босса', 'боссов')} T${grind.tier}, квесты у Maddox по ~${Math.round(grind.cost / grind.n).toLocaleString('ru-RU')} монет за бой (всего ~${grind.cost.toLocaleString('ru-RU')}, платятся по одному)`;
    // питомец: что даёт — та же строка, что в гайде (Ammonite — по HotM игрока); есть младшей редкости — не новый питомец, а подъём у Kat
    const pet = petNext.get(s.forGoal || s.id), raise = pet?.own && pet.kat !== false ? tx`Подними ${MILESTONES[s.forGoal || s.id].title.replace(/ \(\w+\)$/, '')} до ${RARITY_NAME[pet.tier]}` : null;
    const why1 = pet ? tx`Для чего: ${pet.uses.join(', ')}. ${petGives(pet)}` : bare ? grindTxt || leg?.why : (generic || !why) && grindTxt ? grindTxt : why || gives || MILESTONES[s.forGoal || s.id]?.why || aheadTxt() || itemGives(s) || null;
    // шаг советов начинается с той же строки и продолжает её ценой («Бьёт вдвое сильнее… Цена сейчас ~800 тыс.») — он один, без повтора
    const why2 = why1 && leg?.why?.toLowerCase().startsWith(String(why1).toLowerCase()) ? leg.why : why1;
    // что ещё мешает открываемому: шаг ставим после шагов, которые ведут к этим условиям (Catacombs 28 → M3 после M1)
    const after = !own || generic ? [...new Set(useful.flatMap(k => needsElse(k, s.forGoal || s.id)))] : [];
    // «как выполнить» по шагам: шаг квеста из справочника или готовый разбор «как получить» (NPC, место, варп, цена) от того, кто его считает
    // броня Kuudra — под класс игрока: имя, картинка и «как» — его сета, а не Crimson; разбор одной части не нужен, сет собирают целиком
    const kuudra = kuudraOf(ctx, MILESTONES[s.forGoal || s.id]), part = isItem && !kuudra ? setPart(s) : null;
    const way = isItem && !kuudra ? wayOf(s, leg) : null, oneId = part?.id || s.id.slice(5);
    const obtain = isItem && !kuudra ? obtainOf(oneId, way, otherWay(s, oneId, way)) : null, free = obtain?.kind === 'npc' && gift(s);
    // первую вещь дарят: где стоит NPC — из разбора, а «купи за 10 000 монет» — нет
    if (free) Object.assign(obtain, { title: tx`Взять у NPC ${obtain.place?.name}`, steps: [...obtain.steps.slice(0, -1), ...acquire.map(a => pairOf(a.title))], total: null });
    if (obtain && part) obtain.title = tx`${obtain.title} (${part.name}${part.rest ? tx`; ${part.pair ? 'второй кинжал так же' : part.same ? 'остальные части так же' : 'потом остальные части'}` : ''})`;
    // к шагам квеста — строки о самой вещи: какой сет из нескольких дешевле и превращение у Malik (note страница не показывает, а howSteps — да)
    const howSteps = [...(perk?.lines || []), ...((s.howto || info.howto) && HOWTO[MILESTONES[s.forGoal || s.id]?.howto] || []), altNote(s, leg), malikNote(s, leg), ...(kuudra && !leg ? (kuudra.own ? kuudra.plan.lines : kuudraFreshLines(ctx, kuudra.plan, kuudra.name)) : [])].filter(Boolean);
    const name1 = ruleLeg?.title || raise || kuudra?.name;
    return { ...s, ...(after.length ? { _after: after } : {}), ...(obtain ? { obtain } : {}), ...(name1 ? { title: { ru: name1, en: name1 } } : {}), why: why2 ? [{ to: null, why: why2 }] : [], howto: s.howto || info.howto, howSteps: howSteps.length ? howSteps : null, note: noteTxt || null, icon: kuudra ? kuudra.ids[1] : info.icon, ...(kuudra ? { item: kuudra.ids[1] } : {}), stageRu: STAGE_RU[STAGE_ORDER[stageIdx(s.forGoal || s.id)]] || STAGE_RU[info.stage] || null, legacy: leg, acquire, cost: grind?.cost > 0 ? grind.cost : leg?.cost > 0 && !bare ? leg.cost : costOf(s, isItem), time: grind ? (grind.n > GRIND_LONG ? 'долго' : grind.n > 20 ? 'дни' : 'часы') : bare ? 'часы' : levelTime(s) || (!kuudra && ['минуты', 'часы', 'дни', 'долго'].includes(leg?.effort) ? leg.effort : timeOf(s, isItem)), left: leftOf(s),
      // готовая не по карману, а способ из шага (крафт, NPC) — по карману: цена шага остаётся
      ...(isItem && mode.market && !(leg?.cost > 0 && leg.cost <= liquid) && costOf(s, true) > liquid ? { cost: null, buyPrice: costOf(s, true) } : {}),
      how: perk ? perk.how : !isItem ? 'do' : kuudra ? (!mode.market || style === 'farm' ? 'farm' : kuudra.plan.cheaper === 'buy' ? 'buy' : 'do') : (leg?.npc && leg.cost <= liquid) || (!mode.market && buyStep(s)) || (style !== 'farm' && fromNpc(s)) ? 'buy' : way?.at === 'craft' ? 'make' : (() => { const priced = mode.market && (MILESTONES[s.forGoal || s.id]?.items || [s.id.slice(5)]).some(x => fo.price(x) > 0); const cheap = setCost(ctx, MILESTONES[s.forGoal || s.id], fo.price) > 0 ? [setCost(ctx, MILESTONES[s.forGoal || s.id], fo.price)] : (MILESTONES[s.forGoal || s.id]?.items?.length ? MILESTONES[s.forGoal || s.id].items : [s.id.slice(5)]).map(x => fo.price(x)).filter(x => x > 0); if (priced && style !== 'buy' && Math.min(...cheap) > liquid) return { now: 'buy', way: 'farm-or-buy' }[handy(s, leg)] || 'farm'; /* готовую купить не по карману: шаг прошёл проверку как добыча или крафт из материалов по карману, так его и подписываем */ return !priced ? (acquire.length ? 'farm' : 'do') : style === 'farm' ? 'farm' : style === 'buy' ? 'buy' : acquire.length ? 'farm-or-buy' : 'buy'; })(),
      ...(sold ? { cost: sold.price, how: 'buy', time: 'часы' } : gift(s) ? { cost: null, how: 'gift' } : {}) };
  };
  // сила как условие: босса Slayer, на которого не хватает урона/живучести (по slayerPlan), в «сейчас» не берём — вместо него «сначала усилить»
  const weak = new Map();
  const kit = kitOf();
  const weakness = id => {
    const mm = /^slayer_boss:(\w+):(\d)$/.exec(id); if (!mm || (!kit && !opts.slayerPlanFn) || mm[1] === 'vampire') return null;
    const [, key, T] = mm;
    planOf(key);
    const t = plans[key]?.tiers?.[+T - 1];
    if (!t || !(t.verdict === 'hard' || t.verdict === 'no' || (t.verdict === 'no-weapon' && t.dagger && !m?.inv?.apiDisabled))) return null;
    const lack = lackText(t.lack, true), early = pairTooEarly(t);
    if (t.verdict === 'no-weapon') return { verdict: t.verdict, text: early ? tx`нужны кинжалы, но и с ними не хватает ${lackText(early.lack, true)}` : 'нужны кинжалы для этого тира' };
    // причина с опорой на факты: свои попытки на тире и то, с каким оружием шёл расчёт (лучшее под этого босса из своих вещей)
    const tried = t.attempts > 0 ? tx`${t.kills || 0} ${plural(t.kills || 0, 'победа', 'победы', 'побед')} из ${t.attempts} ${plural(t.attempts, 'попытки', 'попыток', 'попыток')}` : null;
    const wpn = t.best?.weapon?.name ? String(t.best.weapon.name).replace(/§./g, '').replace(/[✪➊➋➌➍➎⚚]/g, '').trim() : null;
    const fight = wpn && Number.isFinite(t.ttk) ? tx`с ${wpn} ${lateText(t) || fightText(t.ttk)}` : null;
    const model = t.failed ? tx`по статам бой посильный${fight ? tx` (${fight})` : ''}, но попытки пока неудачные: разбери механики босса в гайде`
      : lack ? tx`по расчёту не хватает ${lack}${fight ? tx`: ${fight}` : ''}` : 'по расчёту пока не потянуть';
    return { verdict: t.verdict, text: tried ? tx`${tried}; ${model}` : model };
  };
  // «по силам»: слабый бой (Slayer, Master Mode), этап, путь добычи и шансы по справочнику, цена входа — см. feasible.js
  const skipped = [];
  const skip = (s, kind, reason) => skippedIds.add(s.forGoal || s.id) && skipped.push({ id: s.forGoal || s.id, title: perkOf(s.forGoal || s.id) ? s.title : nodeInfo(s.forGoal || s.id).title, branch: s.branch, icon: nodeInfo(s.forGoal || s.id).icon, kind, reason });
  const feasible = s => {
    const gid = s.forGoal || s.id;
    const w = weakness(gid);
    if (w) { weak.set(gid, w); skip(s, 'power', w.text); return false; }
    const mm = /^floor:M(\d)$/.exec(gid);
    if (mm) { let r = null; try { r = masterReadiness(m, +mm[1]); } catch { r = null; } if (r?.verdict === 'early') { skip(s, 'power', r.checks.find(c => !c.ok)?.text || 'пока рано'); return false; } }
    // шаг советов нашёл способ по карману (крафт из материалов, обмен у NPC) или уже ведёт к этой вещи: броня с драконов новичку с 5 млн
    // и Combat 16 по силам, хоть она и «Середина игры»
    const perk = perkOf(gid), f0 = feasibility(ctx, gid, fo), f = perk && !/^(mode|stage)$/.test(f0.kind) ? perk.shut || { ok: true, hours: perk.hours } : f0, leg = !f.ok && /^(cost|stage)$/.test(f.kind) ? legacyFor(gid, legacy) : null;
    if (leg?.cost > 0 && leg.cost <= liquid && (f.kind === 'cost' || MILESTONES[gid]?.ladder)) return true;
    if (!f.ok) { if (f.kind !== 'mode') skip(s, f.kind, f.reason); return false; }
    // новый аксессуар — вместе с местом под него: слоты у Jacobus продаются парами
    const item = MILESTONES[gid]?.item, own = item && slotOf(item) ? buyFor(item) : null;
    if (own != null && own + bag.next.cost > liquid) { skippedIds.add(gid); noRoom.push({ s, own }); return false; }
    hoursOf.set(gid, f.hours); if (f.set) farmSet.set(gid, f.set);
    return true;
  };
  const noRoom = [];
  const seenId = new Set();
  const able = (p.all || p.now).filter(allowed).filter(s => !/^money:/.test(s.id) && !/^money:/.test(s.forGoal || '')).filter(s => !seenId.has(s.id) && seenId.add(s.id)).map(s => { const t = perkOf(s.forGoal || s.id)?.title; return t ? { ...s, title: { ru: t, en: t } } : s; }).filter(feasible);
  // место кончилось для всех новых аксессуаров сразу: в «не по силам» — одна строка, про первый по очереди покупок
  if (noRoom.length) {
    const no = x => { const i = accSteps.findIndex(q => !blocked(q) && inLine(MILESTONES[x.s.forGoal || x.s.id].item).includes(q.target || q.id)); return i < 0 ? Infinity : i; };
    const { s, own } = noRoom.reduce((a, b) => (no(b) < no(a) ? b : a));
    skip(s, 'cost', tx`в Accessory Bag не хватит места: ещё ${bag.next.slots} слота у Jacobus стоят ${fmtCoins(bag.next.cost)} монет${own ? tx`, вместе с самим аксессуаром ~${fmtCoins(own + bag.next.cost)}` : ''}, сейчас столько нет`);
  }
  // старший аксессуар линии из советов по силам — младшие ступени той же линии шагами не нужны
  const taken = new Set(able.map(s => MILESTONES[s.id]?.item).filter(x => offered.has(x)));
  const ablePets = new Set(able.map(petGoal)), petNext = new Map(nextPets(petLadders, r => ablePets.has(petGoalOf(r))).map(r => [petGoalOf(r), r]));
  const all = able.filter(s => { const ms = MILESTONES[s.id], i = ms?.line ? ms.line.indexOf(ms.item) : -1; return (i < 0 || !ms.line.slice(i + 1).some(x => taken.has(x))) && (!petGoal(s) || petNext.has(petGoal(s))); });
  // нейтральные занятия (полезны любому игроку и не зависят от пути): отдельный блок со строкой «что даёт» из справочника
  const givesOf = s => MILESTONES[s.forGoal || s.id]?.gives || null;
  const isSetupId = s => s.id === 'feature:museum_api';
  const extras = all.filter(givesOf).map(s => { const info = nodeInfo(s.id); return { id: s.id, title: s.title, icon: info.icon, gives: givesOf(s), have: s.have, need: s.need, howto: s.howto || info.howto || null, branch: s.branch }; });
  const setup = all.filter(isSetupId).map(decorate);
  // событие (Traveling Zoo) по желанию не сделать: шагом не предлагаем
  const main = ladderOrder(all.filter(s => !givesOf(s) && !isSetupId(s) && !MILESTONES[s.forGoal || s.id]?.check?.event));
  // что мешает самой цели (её невыполненные требования): «Master Mode M1: сначала Floor VII: победа»
  const unmetNeeds = id => (REQUIRES.find(r => r.to === id)?.needs || []).map(n => ({ n, st: statusOf(ctx, n) })).filter(x => !x.st?.done).slice(0, 3).map(({ n, st }) => ({ id: n, title: nodeInfo(n).title, have: st?.have ?? null, need: st?.need ?? null }));
  // цель, которую можно взять на свои деньги сейчас: цену даёт шаг советов, иначе рынок (у брони — весь сет); рано по Accessory Power — нет
  const costNow = s => { if (perkOf(s.id)) return perkOf(s.id).cost; const ms = MILESTONES[s.id], item = ms?.item || (/^item:/.test(s.id) ? s.id.slice(5) : null); return legacyFor(s.id, legacy)?.cost || wayOf(s)?.cost || (!mode.market ? 0 : ms?.set ? setCost(ctx, ms, fo.price) : item ? fo.price(item) : 0) || 0; };
  const buyNow = s => { const cost = costNow(s); return cost > 0 && cost <= liquid && !powerGap(ctx, MILESTONES[s.id]?.item)?.far; };
  // броня на этажи нужна сразу, даже если Malik превратит её позже: обычная всё равно лучше, чем без сета или в Hardened Diamond. А кто уже ходит в
  // сете дракона или выше, тому до «своего» Catacombs новая почти ничего не даст: она — после этого рубежа
  const hasSet = Object.entries(MILESTONES).some(([id, ms]) => isFightArmor(id) && !stopgapArmor(...(ms.check?.ladderTier || [])) && statusOf(ctx, id)?.done);
  const armorNow = s => isFightArmor(s.id) && buyNow(s) && !(hasSet && dungeonCata(s));
  // уровень Catacombs, за которым всё ждёт ещё чего-то, а к нему не ведёт ни один шаг (M4 ждёт M3, а M3 пока не по силам), — после остальных
  // шагов своей ветки
  for (const s of main.filter(x => /^catacombs:/.test(x.id))) {
    const opens = opensOf(s.id), led = n => { const lead = leadersOf(n); return main.some(x => x !== s && lead.has(x.forGoal || x.id)); };
    const i = main.indexOf(s), j = main.findLastIndex(x => x.branch === s.branch);
    if (j > i && opens.length && opens.every(k => needsElse(k, s.id).some(n => !led(n)))) { main.splice(i, 1); main.splice(j, 0, s); }
  }
  // вещь под превращение у Malik идёт после рубежа «Catacombs N» (без него в данжах её не надеть), если этот рубеж тоже в списке
  for (const s of main.filter(x => dungeonCata(x) && !armorNow(x))) {
    const need = dungeonCata(s), i = main.indexOf(s);
    const j = main.findIndex(x => /^catacombs:\d+$/.test(x.id) && +x.id.split(':')[1] <= need && +x.id.split(':')[1] > cataLv);
    if (j > i) { main.splice(i, 1); main.splice(j, 0, s); }
  }
  // оружие класса и броня, которые можно взять сейчас, — перед этажом и уровнем Catacombs: с ними туда и идут («Нужны броня и оружие под
  // этаж»). Не по карману или рано по Accessory Power — на своём месте
  for (const s of main.filter(x => armorNow(x) || (MILESTONES[x.id]?.classWeapon && !dungeonCata(x) && buyNow(x)))) {
    const i = main.indexOf(s), j = main.findIndex(x => x.branch === s.branch && /^(floor|catacombs):/.test(x.forGoal || x.id));
    if (j >= 0 && j < i) { main.splice(i, 1); main.splice(j, 0, s); }
  }
  // вещь по карману (или на несколько часов), а за ней и первая победа над старшим тиром босса — раньше долгого фарма в своей ветке: с Final
  // Destination Armor и Tarantula Pet сотни боссов до следующего уровня Slayer идут быстрее, T5 даёт втрое больше опыта, чем T4
  const quick = s => /^item:/.test(s.id) && !dungeonCata(s) && (buyNow(s) || (/^(минуты|часы)$/.test(timeOf(s, true)) && !powerGap(ctx, MILESTONES[s.id]?.item)?.far));
  const slow = s => grindOf(s.forGoal || s.id)?.n > GRIND_LONG || daggersFirst(s.forGoal || s.id) || (/^item:/.test(s.id) ? !buyNow(s) && hoursOf.get(s.forGoal || s.id) > LONG_FARM_HOURS : legacyFor(s.forGoal || s.id, legacy)?.effort === 'долго');
  for (const b of new Set(main.map(s => s.branch))) {
    if (b === 'accessories') continue; // у аксессуаров своя очередь — ниже
    const at = main.findIndex(s => s.branch === b && slow(s));
    if (at < 0) continue;
    const rest = main.filter((x, i) => i > at && x.branch === b);
    for (const s of [...rest.filter(quick), ...rest.filter(x => /^slayer_boss:/.test(x.id))].reverse()) { main.splice(main.indexOf(s), 1); main.splice(at, 0, s); }
  }
  // в занятиях-добыче снаряжение по карману (или на несколько часов) — раньше уровней и званий: удочкой и бронёй их и зарабатывают. Дешёвое —
  // первым; дорога на остров (Crystal Hollows) остаётся перед ним. На что ещё копить — на своих местах, но тоже от дешёвого к дорогому:
  // Figstone Splitter (~3 млн) раньше Fig Armor (~13 млн)
  for (const b of GATHERING) {
    const dear = mode.market ? main.filter(s => s.branch === b && /^item:/.test(s.id) && !petGoal(s) && !quick(s) && costNow(s) > 0) : [], places = dear.map(s => main.indexOf(s));
    ladderOrder([...dear].sort((x, y) => costNow(x) - costNow(y))).forEach((s, i) => { main[places[i]] = s; });
    const at = main.findIndex(s => s.branch === b && !/^island:/.test(s.id)), gear = main.filter(s => s.branch === b && !petGoal(s) && quick(s));
    if (!gear.length) continue;
    for (const s of gear) main.splice(main.indexOf(s), 1);
    main.splice(at, 0, ...ladderOrder(gear.sort((x, y) => costNow(x) - costNow(y) || (hoursOf.get(x.id) || 0) - (hoursOf.get(y.id) || 0))));
  }
  // перки за Essence: сначала те, на которые хватает своей, потом от дешёвого к дорогому, потом те, на которые Essence добывать, — от быстрых к долгим
  const perks = main.filter(s => perkOf(s.id)), perkAt = perks.map(s => main.indexOf(s)), perkRank = s => ['do', 'buy', 'farm'].indexOf(perkOf(s.id).how);
  [...perks].sort((a, b) => perkRank(a) - perkRank(b) || perkOf(a.id).cost - perkOf(b.id).cost || perkOf(a.id).hours - perkOf(b.id).hours).forEach((s, i) => { main[perkAt[i]] = s; });
  // пустые слоты Equipment и улучшения своих вещей по карману — первыми в своей ветке: это минуты и сразу статы, а следующий уровень Combat — дни
  for (const id of ['feature:hotm_powder', 'feature:gear_upgrades', 'feature:equipment_slots']) {
    const i = main.findIndex(x => (x.forGoal || x.id) === id), j = main.findIndex(x => x.branch === main[i]?.branch), cost = legacyFor(id, legacy)?.cost;
    if (j < i && (id === 'feature:hotm_powder' || (cost > 0 && cost <= liquid))) main.splice(j, 0, ...main.splice(i, 1));
  }
  // первая броня и первый меч по карману — первыми в своём направлении, дешёвое раньше: с ними легче и Combat, и Slayer, и Entrance. Самую первую
  // броню (Hardened Diamond) и без денег крафтят из накопанных алмазов: ни боя, ни рынка для неё не нужно. Остальное не по карману или не
  // хватает уровня — на своём месте
  const byHand = s => stopgapArmor(...(MILESTONES[s.id]?.check?.ladderTier || [])) && !!craftOf(MILESTONES[s.id].item);
  const firstGear = main.filter(x => /^starter-/.test(MILESTONES[x.id]?.ladder || '') && (buyNow(x) || byHand(x)) && !unmetNeeds(x.id).length)
    .sort((a, b) => buyNow(b) - buyNow(a) || costNow(a) - costNow(b));
  for (const s of [...firstGear].reverse()) {
    const i = main.indexOf(s), j = main.findIndex(x => directionOf(x.branch) === directionOf(s.branch));
    if (j < i) { main.splice(i, 1); main.splice(j, 0, s); }
  }
  // аксессуары — в том порядке, в каком их называют советы: бесплатное (свои вещи вне сумки, Codex, выбор Power) — раньше покупок, дальше —
  // выгодные по монетам за 1 AP из тех, что сейчас по карману. Остальное добывают сами: сначала то, что быстрее, — по часам добычи за 1 AP
  const adviceNo = new Map(legacy.map((l, i) => [l.id, i])), later = x => x.wait || x.noLots || x.cond;
  const accQueue = new Map([...new Set([...(legacy.find(l => l.id === 'mp-cheap')?.items || []), ...[...accSteps.filter(x => !later(x)), ...accSteps.filter(later)].map(x => x.target || x.id)])].map((id, i) => [id, i]));
  const accPlace = s => {
    const id = s.forGoal || s.id, item = MILESTONES[id]?.item || s.id.slice(5), leg = MILESTONES[id]?.check?.rule ? legacyFor(id, legacy) : null;
    if (leg) return [adviceNo.get(leg.id), 0];
    const no = accQueue.get(item) ?? Math.min(...inLine(item).map(x => accQueue.get(x) ?? Infinity));
    if (no < Infinity && buyFor(item)) return [(adviceNo.get('mp-cheap') ?? legacy.length) + (no + 1) / 1e4, 0];
    return [Infinity, ['минуты', 'часы', 'дни', 'долго'].indexOf(timeOf(s, /^item:/.test(s.id))) * 1e6 + (hoursOf.get(id) || 0) / (accRow.get(item)?.gain || 1)];
  };
  const accs = main.map((s, i) => (s.branch === 'accessories' ? i : -1)).filter(i => i >= 0), place = new Map(accs.map(i => [main[i], accPlace(main[i])]));
  const cmpPlace = (a, b) => (a[0] === b[0] ? 0 : a[0] - b[0]) || a[1] - b[1];
  const byAdvice = accs.map(i => main[i]).sort((a, b) => cmpPlace(place.get(a), place.get(b)));
  accs.forEach((i, k) => { main[i] = byAdvice[k]; });
  // роль игрока по классу Dungeons: лучнику мечи, а бойцу ближнего боя луки — в конец ветки (не первым шагом). Меч против босса Slayer лучнику
  // нужен, если лук там не работает: Revenant Horror к стрелам иммунен
  const cls = String(m.dungeons?.selectedClass || '').toLowerCase();
  const offRole = s => {
    const ms = MILESTONES[s.id];
    if (!/^item:/.test(s.id) || !cls || ms?.classWeapon) return false;
    if (/-slayer-weapon$/.test(ms?.ladder || '')) return cls === 'archer' && bowInstead(ctx, ms.ladder);
    const cat = getCatalog()?.items?.[s.id.slice(5)]?.category;
    return (cls === 'archer' && /^(SWORD|LONGSWORD)$/.test(cat || '')) || (cls === 'berserk' && cat === 'BOW');
  };
  const byBranch = new Map();
  for (const s of [...main.filter(x => !offRole(x)), ...main.filter(offRole)]) (byBranch.get(s.branch) || byBranch.set(s.branch, []).get(s.branch)).push(s);
  // направления на выбор игрока — группы гайдов сайта (Combat ⊃ Slayers, Dungeons…); выбирается ОДНО. hint — куда ближе всего, но выбирает игрок
  const dirs = new Map();
  for (const [b, list] of byBranch) { const id = directionOf(b); (dirs.get(id) || dirs.set(id, []).get(id)).push({ id: b, title: branchTitle(b), count: list.length, icon: nodeInfo(list[0].id).icon, first: list[0] }); }
  const hintDir = byBranch.size ? directionOf([...byBranch.keys()][0]) : null;
  const directions = [...dirs.entries()].sort((x, y) => directionOrder(x[0]) - directionOrder(y[0])).map(([id, bs]) => ({ id, title: directionTitle(id), icon: bs[0].icon, count: bs.reduce((n, x) => n + x.count, 0), hint: id === hintDir,
    step: { title: bs[0].first.title, have: bs[0].first.have, need: bs[0].first.need }, branches: bs.map(({ first, ...x }) => x) }));
  // выбор: одно направление (или одна ветка — для среза в гайде); старый список берём по первому значению
  const want = opts.branch ? null : [].concat(opts.focus || [])[0] || null;
  const focus = dirs.has(want) ? want : null;
  const focusBranches = opts.branch ? (byBranch.has(opts.branch) ? [opts.branch] : []) : focus ? dirs.get(focus).map(x => x.id) : [];
  const inFocus = b => (opts.branch ? b === opts.branch : !!focus && directionOf(b) === focus);
  // шаги только по выбранному направлению: первая броня и меч (firstGear), потом ближайший шаг каждой его ветки, потом следующие
  const max = opts.max ?? (focusBranches.length > 1 ? 6 : 4);
  const picked = firstGear.filter(s => focusBranches.includes(s.branch)).slice(0, max), queue = new Map(focusBranches.map(b => [b, byBranch.get(b).filter(s => !picked.includes(s))]));
  for (let i = 0; picked.length < max && focusBranches.some(b => queue.get(b)[i]); i++) for (const b of focusBranches) { const st = queue.get(b)[i]; if (st && picked.length < max) picked.push(st); }
  const now = picked.map(decorate).map(x => ({ ...x, branchTitle: branchTitle(x.branch) }));
  {
    for (let i = 0; i < now.length; i++) {
      const st = now[i]; if (!st._after) continue;
      const lead = st._after.map(leadersOf);
      let j = -1;
      for (let k = i + 1; k < now.length; k++) if (now[k].branch === st.branch && lead.some(x => x.has(now[k].forGoal || now[k].id))) j = k;
      const { _after, ...clean } = st;
      if (j > i) { now.splice(j + 1, 0, clean); now.splice(i, 1); i--; } else now[i] = clean;
    }
  }
  const more = [];
  // следующие этапы: цели, которым что-то мешает, сгруппированы по ближайшему блокеру («сделай X — откроется A, B»)
  const groups = new Map();
  const inNow = new Set([...now, ...more].map(s => s.id));
  // и блокер, и цель — там, куда режим пускает (feasible.js, kind 'mode'): на Stranded нет «Heart of the Mountain 6 → Divan's Armor»
  // и «Supreme Timecharm → зоны Rift» — Dwarven Mines и Rift ему закрыты
  const shutMemo = new Map();
  const modeShut = k => { if (mode.market) return false; if (!shutMemo.has(k)) { let r = false; try { r = feasibility(ctx, k, fo).kind === 'mode'; } catch { r = false; } shutMemo.set(k, r); } return shutMemo.get(k); };
  for (const s of p.next.filter(allowed)) {
    const b = s.blockers[0];
    if (!b || inNow.has(b.id) || /^collection:/.test(s.id)) continue;
    if (!allowed({ id: b.id }) || modeShut(b.id) || modeShut(s.forGoal || s.id)) continue;
    const g = groups.get(b.id) || groups.set(b.id, { blocker: { id: b.id, title: nodeInfo(b.id).title, have: b.have, need: b.need, branch: MILESTONES[b.id]?.branch || s.branch, icon: nodeInfo(b.id).icon, ...(/^money:/.test(b.id) ? { link: 'money' } : {}), needs: unmetNeeds(b.id), ready: unmetNeeds(b.id).length === 0 }, unlocks: [] }).get(b.id);
    g.unlocks.push(s);
  }
  // за блокером показываем только то, что он открывает сразу (прямые дети графа), а не всю цепочку после него
  const next = [...groups.values()].map(g => {
    const direct = new Set(edges.filter(e => e.from === g.blocker.id).map(e => e.to));
    const list = g.unlocks.filter(u => direct.has(u.id));
    return { ...g, unlocks: (list.length ? list : g.unlocks.slice(0, 1)).slice(0, 4).map(u => ({ id: u.id, title: u.title, branch: u.branch })) };
  }).sort((a, b) => /^collection:/.test(a.blocker.id) - /^collection:/.test(b.blocker.id) || b.unlocks.length - a.unlocks.length || a.blocker.id.localeCompare(b.blocker.id)).slice(0, opts.nextMax ?? 6);
  // заблокированные силой боссы: блокер «Усилить сначала» с причиной
  for (const [gid, w] of weak) {
    const info = nodeInfo(gid);
    next.unshift({ blocker: { id: `power:${gid}`, title: { ru: tx`Усилить сначала: ${w.text}`, en: tx`Get stronger first: ${w.text}` }, have: null, need: null, branch: MILESTONES[gid]?.branch || 'slayers', icon: info.icon, power: true }, unlocks: [{ id: gid, title: info.title, branch: MILESTONES[gid]?.branch || 'slayers' }] });
  }
  // тихие советы вместо целей: расходники и баффы, только если по карману и не мешают (в Dungeons зелья на паузе)
  const tips = adviceTips(ctx, m, legacy, now[0]?.branch);
  // что не по силам сейчас и почему: по выбранным направлениям (opts.allSkipped — весь список, для проверки)
  const seenSkip = new Set();
  const KIND_ORDER = ['power', 'cost', 'odds', 'source', 'event', 'stage'];
  skipped.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
  const skippedOut = skipped.filter(x => (opts.allSkipped || (inFocus(x.branch) && x.kind !== 'stage' && x.kind !== 'req')) && !seenSkip.has(x.id) && seenSkip.add(x.id)).slice(0, opts.allSkipped ? 999 : 5);
  // готовность к боссам Slayer по тирам: чем считал (оружие и его вид, броня, питомец), время боя, чего не хватает и какой урон босс принимает
  const clean = x => (x ? String(x).replace(/§./g, '').replace(/[✪➊➋➌➍➎⚚]/g, '').trim() : null);
  const slayers = [];
  if (kit || opts.slayerPlanFn) for (const key of ['zombie', 'spider', 'wolf', 'enderman', 'blaze']) {
    const sp = planOf(key); if (!sp) continue;
    slayers.push({ key, name: sp.name, level: sp.level, rule: sp.rule ? { arrows: sp.rule.arrows, ferocityMult: sp.rule.ferocityMult ?? null, note: sp.rule.note, src: sp.rule.wiki } : null,
      tiers: sp.tiers.map(t => ({ tier: t.tier, open: t.open, verdict: t.verdict, kills: t.kills, attempts: t.attempts, weapon: clean(t.best?.weapon?.name), weaponKind: t.best?.weapon?.kind || (t.best ? 'melee' : null), armor: t.best?.armor?.set || null, pet: t.best?.pet?.pet ? clean(t.best.pet.label) : null, ttk: t.verdict !== 'proven' && Number.isFinite(t.ttk) ? Math.round(t.ttk) : null, survive: Number.isFinite(t.best?.f?.survive) ? Math.round(t.best.f.survive) : null, lack: t.lack || null })) });
  }
  // вещи ближайших шагов каждой ветки (что план покажет в любом направлении): «Что продать» их и их материалы не продаёт
  const goalItems = s => { const ms = MILESTONES[s.forGoal || s.id] || {}, k = kuudraOf(ctx, ms); return k ? [...new Set([...k.ids, ...k.plan.pieces.map(p => p.id || p.buyId).filter(Boolean)])] : [...new Set([...(ms.items || []), ...(ms.item ? [ms.item] : []), ...(/^item:/.test(s.id) ? [s.id.slice(5)] : [])])].filter(x => !x.includes(';')); };
  const needs = [...byBranch.values()].flatMap(list => list.slice(0, 3)).map(s => ({ id: s.id, title: s.title?.ru ?? s.title, items: goalItems(s) })).filter(x => x.items.length);
  // этап в шапке — по выбранному занятию («Farming: Поздняя игра»), без выбора и у общих веток (аксессуары, питомцы) — общий
  const shown = focusBranches.length ? stageIn(p.stage, focusBranches[0]) : p.stage, stageRu = STAGE_RU[shown.id] || shown.id;
  const label = shown === p.stage ? stageRu : tx`${focus ? directionTitle(focus) : branchTitle(opts.branch)}: ${stageRu}`;
  return { stage: { ...p.stage, id: shown.id, index: shown.index, label }, mode: { id: mode.id, label: mode.label, market: mode.market, ...(mode.note ? { note: mode.note } : {}) }, style, focus, directions, setup, now, extras, tips, skipped: skippedOut, next, slayers, needs };
}

/**
 * Срез маршрута по одной ветке — для блока «Что делать» в гайдах (тот же граф и те же шаги, что на странице «Маршрут»).
 * @returns {{ stage, mode, style, branch, step: object|null, next: object[] }} step — ближайший готовый шаг ветки (полный), next — что мешает дальше в этой ветке
 */
export function branchView(ctx, branch, opts = {}) {
  const v = planView(ctx, { ...opts, branch, max: 1, nextMax: 60 });
  return { stage: v.stage, mode: v.mode, style: v.style, branch, step: v.now[0] || null, skipped: v.skipped, next: v.next.filter(g => g.blocker.branch === branch || g.unlocks.some(u => u.branch === branch)) };
}


/**
 * Советы «по карману»: Booster Cookie и God Potion. Это не цели маршрута: показываются тихой подсказкой, и только когда хватает с запасом.
 * Cookie — цена с запасом ×2 от монет игрока. God Potion — 1 500 Bits (вики God Potion); Bits тратятся и без активного cookie.
 * Эффекты зелий в Catacombs на паузе (вики Potions), поэтому у шагов Dungeons совет не показываем.
 */
export function adviceTips(ctx, m, legacy, heroBranch) {
  if (heroBranch === 'dungeons') return [];
  const tips = [];
  const cookie = (legacy || []).find(l => l.id === 'cookie');
  const liquid = Number(ctx.liquid) || 0;
  if (m?.cookie === false && cookie?.cost > 0 && liquid >= cookie.cost * 2) tips.push({ id: 'cookie', title: 'Booster Cookie', icon: 'BOOSTER_COOKIE', text: tx`+${COOKIE_BUFF.wisdom} Wisdom ко всем скиллам, +${COOKIE_BUFF.magicFind} Magic Find и Bits для God Potion`, cost: cookie.cost });
  const bits = Number(m?.bits);
  if (Number.isFinite(bits) && bits >= 1500 && !godActive(m?.effects)) {
    const h = Math.round(godHours(Number(m?.skills?.alchemy?.level) || 0));
    tips.push({ id: 'god_potion', title: 'God Potion', icon: 'GOD_POTION_2', text: tx`почти все баффы зелий на ${h} ч за 1 500 Bits у Elizabeth (в Catacombs на паузе)`, bits: 1500 });
  }
  return tips;
}
