// Узлы-состояния: что уже есть у игрока. Id разбирается по префиксу, отдельно узлы не описываются.
//   skill:<скилл>:<ур>   catacombs:<ур>   floor:F0..F7 | M1..M7 (пройден хоть раз)
//   slayer_boss:<слеер>:<тир> (убит этот тир или выше)   slayer:<слеер>:<ур>
//   kuudra:<тир> (пройден хоть раз)   rep:any:<N> (в любой фракции)   hotm:<ур>   mp:<N>   money:<N> (на руках и в банке)
//   island:<id> — доступ: выполнены все требования из графа (посещение по профилю не видно)
//   ms:<id> — именованные узлы из `MILESTONES`
import { collTier, tiersOf } from '../collections/index.js';
import { visitedAreas } from '../rift/index.js';
import CRIMSON from '../catalog/data/crimson-facts.json' with { type: 'json' };
import { MILESTONES, requirementOf } from './graph.js';
import { GEAR_LADDERS as LADDERS } from '../catalog/gear.js';
import { hotfLevel } from '../parse/leveling.js';
import { gardenLevel } from '../calc/garden-level.js';
import { TROPHY_INFO } from '../guides/trophy-data.js';
import { RARITY } from '../guides/pets.js';
import { ownsItem } from '../advisor/lib/util.js';
import { ladderState, classLadder } from '../advisor/lib/rules/gear.js';
import { getCatalog } from './catalog-link.js';
import { WEAPON_TYPES, ARMOR_TYPES, EQUIPMENT_TYPES, TOOL_TYPES } from '../items-ru/lib/glossary.js';

const DOJO_BELT_POINTS = Object.fromEntries(CRIMSON.dojo.belts.map(b => [b.id, b.points])); // пороги поясов — факт справочника
const DOJO_KEYS = ['mob_kb', 'wall_jump', 'archer', 'sword_swap', 'snake', 'lock_head', 'fireball']; // ключи испытаний Dojo в API (guides/crimson-data.js)
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Вещь, улучшенная крафтом в вещь того же вида (Fig Hew → Figstone Splitter → Helix Chopper, Talisman → Ring → Artifact):
// у игрока улучшенная — значит, шаг за исходную уже пройден (её съел рецепт). Рёбра ingredient_of и вид вещи — из справочника.
// Только снаряжение: у материалов, самоцветов, мутаций и предметов для питомцев «вещь того же вида» в рецепте — не улучшение
// (Enchanted Cobblestone из Cobblestone, Four-Eyed Fish из Lucky Clover)
const GEAR = new Set([...WEAPON_TYPES, ...ARMOR_TYPES, ...EQUIPMENT_TYPES, ...TOOL_TYPES, 'ACCESSORY', 'DEPLOYABLE', 'TRAP']);
const UPGRADES = new WeakMap();
function upgradesOf(id) {
  const cat = getCatalog();
  if (!cat?.edges || !cat.items) return [];
  let m = UPGRADES.get(cat);
  if (!m) {
    const kind = x => { const t = String(cat.items[x]?.category || '').replace(/_/g, ' '); return GEAR.has(t) ? t : null; }, next = new Map();
    for (const e of cat.edges) {
      if (e.type !== 'ingredient_of' || !String(e.from).startsWith('item:') || !String(e.to).startsWith('item:')) continue;
      const a = e.from.slice(5), b = e.to.slice(5);
      if (a !== b && kind(a) && kind(a) === kind(b)) (next.get(a) || next.set(a, []).get(a)).push(b);
    }
    m = { next, memo: new Map() };
    UPGRADES.set(cat, m);
  }
  if (!m.memo.has(id)) {
    const out = new Set(), queue = [...(m.next.get(id) || [])];
    while (queue.length && out.size < 50) { const x = queue.shift(); if (x === id || out.has(x)) continue; out.add(x); queue.push(...(m.next.get(x) || [])); }
    m.memo.set(id, [...out]);
  }
  return m.memo.get(id);
}

/**
 * Проверка цели-рубежа по профилю. Виды: always; ladder, ladderTier (лестница снаряжения); classSet (сет брони класса); owned (есть любой из предметов);
 * conds (цель — «открыто»: выполнены все её условия из `requires`); any (любая из вложенных проверок);
 * hotm / skill / museum / bestiary / garden / crystals / kills — признаки из профиля (то, что API реально отдаёт).
 */
export function checkDone(ctx, c, id) {
  const m = ctx.m;
  if (c.always) return true;
  if (c.ladder) { const l = LADDERS.ladders.find(x => x.id === c.ladder); return !!l && ladderState(ctx, l).best >= 0; }
  if (c.ladderTier) {
    const l = LADDERS.ladders.find(x => x.id === c.ladderTier[0]);
    if (!l) return false;
    // ступень первой брони — и сет класса (Strong Dragon у берсерка и лекаря): взят ли он, решает путь класса, как в совете. По общей лестнице
    // Old Dragon засчитан за ступень сетов дракона (у игрока без класса так и есть), а берсерку совет пишет «Old Dragon Armor → Strong Dragon Armor»
    const mine = m?.dungeons?.selectedClass, set = MILESTONES[id]?.item?.replace(/_HELMET$/, '');
    const cl = l.id === 'starter-armor' && mine && MILESTONES[id]?.classes?.includes(mine) ? classLadder(ctx, l, mine) : l;
    const j = cl !== l ? cl.tiers.findIndex(t => t.set === set) : -1;
    return j >= 0 ? ladderState(ctx, cl).best >= j : ladderState(ctx, l).best >= c.ladderTier[1];
  }
  // сет брони класса (plan/ladders.js: Wise Dragon магу, Necromancer Lord танку): взята его ступень на пути класса или выше —
  // путь игрока, если сет на нём, иначе первого класса цели
  if (c.classSet) {
    const l = LADDERS.ladders.find(x => x.id === 'dungeon-armor'), list = MILESTONES[id]?.classes || [], mine = m?.dungeons?.selectedClass;
    const cl = l && classLadder(ctx, l, list.includes(mine) ? mine : list[0]);
    // сет наравне (armorAlt: Holy Dragon танку, Necromancer Lord лекарю) — его ступень
    const i = cl ? cl.tiers.findIndex(t => t.set === c.classSet || (t.alt || []).some(a => a.wiki && a.set === c.classSet)) : -1;
    return i >= 0 && ladderState(ctx, cl).best >= i;
  }
  if (c.rule) return ctx.legacy ? !ctx.legacy.some(l => [].concat(c.rule).includes(l.id)) : false; // оценщик: цель выполнена, когда правило расчёта больше не даёт шаг
  if (c.owned) return c.owned.some(i => ownsItem(ctx.owned, i) || upgradesOf(i).some(j => ownsItem(ctx.owned, j)));
  if (c.conds) return (requirementOf(id)?.needs || []).every(n => needDone(ctx, n));
  if (c.any) return c.any.some(x => checkDone(ctx, x, id));
  if (c.slayerLevel) return num(m.slayers?.[c.slayerLevel[0]]?.level) >= c.slayerLevel[1];
  if (c.cata != null) return num(m.dungeons?.catacombs?.level) >= c.cata;
  if (c.col) { const k = String(c.col).replace('-', ':'); const have = collTier(m, k); return !!have && (have.amount > 0 || have.tier > 0 || num(m.collections?.[c.col]) > 0); }
  if (c.hotf != null) return hotfLevel(num(m.hotfXp)).level >= c.hotf;
  if (c.gardenLevel != null) return gardenLevel(num(m.garden?.experience)).level >= c.gardenLevel;
  if (c.hotm != null) return num(m.mining?.hotm?.level) >= c.hotm;
  if (c.skill) return num(m.skills?.[c.skill[0]]?.level) >= c.skill[1];
  if (c.museum) return num(m.museum?.count) > 0;                       // Museum: есть хотя бы одно пожертвование
  if (c.bestiary != null) return num(m.bestiaryMilestone) >= c.bestiary; // Bestiary: забранная веха
  if (c.garden === 'started') return num(m.garden?.experience) > 0 || num(m.garden?.unlockedPlots) > 0 || num(m.garden?.copper) > 0;
  if (c.gardenPlots != null) return num(m.garden?.unlockedPlots) >= c.gardenPlots;
  if (c.crystals) return num(m.mining?.nucleusRuns) > 0 || Object.values(m.mining?.crystals || {}).some(x => num(x.found) > 0); // заход в Crystal Hollows
  if (c.kills) { const k = m.fishing?.kills || {}; return Object.keys(k).some(n => c.kills.some(p => n.startsWith(p)) && num(k[n]) > 0); }
  if (c.faction) return !!m.crimson?.faction; // выбрана фракция Crimson Isle
  if (c.repMin != null) return Math.max(num(m.crimson?.barbarianRep), num(m.crimson?.mageRep)) >= c.repMin; // репутация в любой фракции
  if (c.dojoPoints != null) return DOJO_KEYS.reduce((t, k) => t + num(m.crimson?.dojo?.[`dojo_points_${k}`]), 0) >= c.dojoPoints; // сумма лучших очков Dojo
  if (c.dojoTried) return DOJO_KEYS.some(k => m.crimson?.dojo?.[`dojo_points_${k}`] != null);
  if (c.riftArea) return visitedAreas(m.rift || {}).has(c.riftArea) && (c.riftArea !== 'wyld_woods' || !!m.rift); // зона Rift посещена
  if (c.riftCharm) return (m.rift?.trophies || []).map(x => String(x).toLowerCase()).includes(c.riftCharm); // таймчарм поставлен в галерею
  if (c.rift === 'cloak') return !!m.rift?.boughtCloak;
  if (c.essencePerks) return c.essencePerks.some(k => num(m.perks?.[k]) > 0); // куплен хотя бы один перк магазина
  if (c.event) return false; // событие по профилю не видно: цель-источник, в маршрут не берётся
  if (c.pet) return (m.pets || []).some(p => p?.type === c.pet && RARITY.indexOf(p.tier) >= (c.petTier || 0)); // питомец этого вида и нужной редкости (как в гайдах: Rare Enderman ещё поднимают до Epic)
  if (c.bestiaryKill) { const re = new RegExp(c.bestiaryKill[0]), ex = c.bestiaryKill[1] ? new RegExp(c.bestiaryKill[1]) : null; return Object.entries(m.bestiaryKills || {}).some(([k, v]) => re.test(k) && !(ex && ex.test(k)) && num(v) > 0); } // убийства по Bestiary (драконы)
  return false;
}

// Проверки по вещам игрока. Inventory API выключен — есть ли у него вещь, не видно: «нет» значит «не знаем», а не «ещё не взял» (kind 'untracked'),
// и в маршрут такая цель не идёт. Иначе «Путь» звал бы покупать весь Accessory Bag и оружие, которые у игрока, может быть, давно есть
const BY_ITEMS = ['owned', 'ladder', 'ladderTier', 'classSet'];
// Уровень и участки Garden приходят отдельным ответом Hypixel: не пришёл, а Copper в профиле есть — Garden открыт, но уровень не виден
const gardenUnseen = m => m?.garden?.experience == null && num(m?.garden?.copper) > 0;
const unseen = (ctx, c) => (!!ctx.m?.inv?.apiDisabled && BY_ITEMS.some(k => c[k])) || ((c.gardenLevel != null || c.gardenPlots != null) && gardenUnseen(ctx.m)) || !!c.any?.some(x => unseen(ctx, x));

/**
 * Состояние узла по профилю.
 * @returns {{ done: boolean, have: number|null, need: number|null, kind: string }}
 *   have/need — текущее и нужное значение для узлов-счётчиков (уровень, репутация), иначе null.
 */
export function stateOf(ctx, id) {
  const m = ctx.m;
  const p = String(id).split(':');
  const counter = (kind, have, need) => ({ done: have >= need, have, need, kind });
  const flag = (kind, done) => ({ done: !!done, have: null, need: null, kind });
  const goal = (c, kind = 'milestone') => { const done = checkDone(ctx, c, id); return flag(!done && unseen(ctx, c) ? 'untracked' : kind, done); };
  switch (p[0]) {
    case 'skill': if (MILESTONES[id]?.check && !MILESTONES[id].check.skill) return goal(MILESTONES[id].check); return counter('skill', num(m.skills?.[p[1]]?.level), num(p[2]));
    case 'catacombs': return counter('catacombs', num(m.dungeons?.catacombs?.level), num(p[1]));
    case 'floor': {
      const master = p[1][0] === 'M';
      const n = p[1].slice(1), runs = (master ? m.dungeons?.masterFloors : m.dungeons?.floors) || {};
      // Entrance — вход в Dungeons: кто прошёл этаж выше, тому он открыт, даже если сам Entrance не пройден
      return flag('floor', num(runs[n]) > 0 || (p[1] === 'F0' && Object.entries(runs).some(([k, v]) => /^[1-7]$/.test(k) && num(v) > 0)));
    }
    case 'slayer_boss': {
      const kills = m.slayers?.[p[1]]?.kills || {};
      return flag('slayer_boss', Object.entries(kills).some(([t, k]) => num(t) >= num(p[2]) && num(k) > 0));
    }
    case 'slayer': return counter('slayer', num(m.slayers?.[p[1]]?.level), num(p[2]));
    case 'kuudra': { // тиры идут по порядку: пройденный старший тир значит, что младшие открыты и пройдены
      const T = ['basic', 'hot', 'burning', 'fiery', 'infernal']; const i = T.indexOf(p[1]);
      return flag('kuudra', (i < 0 ? [p[1]] : T.slice(i)).some(t => num(m.crimson?.kuudra?.[t]) > 0));
    }
    case 'rep': return counter('rep', Math.max(num(m.crimson?.barbarianRep), num(m.crimson?.mageRep)), num(p[2]));
    case 'hotm': return counter('hotm', num(m.mining?.hotm?.level), num(p[1]));
    case 'mp': return counter('mp', num(m.magicalPower), num(p[1]));
    case 'money': return counter('money', num(ctx.liquid), num(p[1]));
    case 'island': {
      const ms = MILESTONES[id];
      if (ms?.check && !ms.check.conds) return goal(ms.check); // у острова-цели своя проверка (Garden, Dragons…)
      const req = requirementOf(id);
      return flag('island', !req || req.needs.every(n => needDone(ctx, n)));
    }
    case 'sb': return counter('sb', num(m.sbLevel), num(p[1]));
    case 'collection': { // collection:<ID>:<тир> (SAND-1 — это SAND:1): пороги из opts.collectionTiers (ресурс Hypixel), страница плана их не передаёт — тот же ресурс в collections
      const cid = p[1].replace('-', ':'), tiers = ctx.opts?.collectionTiers?.[cid] || tiersOf(cid);
      const th = tiers[num(p[2]) - 1];
      const c = collTier(m, cid, tiers);
      const done = th != null && (c?.tier || 0) >= num(p[2]);
      const have = done ? Math.max(c.amount, th) : c?.seen ? c.amount : null; // открытый тир — порог пройден, даже если числа не видно
      return { done, have, need: th ?? null, kind: 'collection' };
    }
    case 'trophy': { // звания Odger: Novice — 15 Trophy Fish Bronze и выше; Adept — Silver и выше каждого вида
      const tf = m.fishing?.trophyFish || {};
      const n = k => num(tf[k]);
      const upper = (sp, from) => (['bronze', 'silver', 'gold', 'diamond'].slice(from)).reduce((a, t) => a + n(`${sp}_${t}`), 0);
      if (p[1] === 'novice') return counter('trophy', Object.keys(TROPHY_INFO).reduce((a, sp) => a + upper(sp, 0), 0), 15);
      if (p[1] === 'adept') return counter('trophy', Object.keys(TROPHY_INFO).filter(sp => upper(sp, 1) > 0).length, Object.keys(TROPHY_INFO).length);
      return flag('unknown', false);
    }
    case 'item': { // вещь справочника: у цели (ступень лестницы, линия аксессуара) своя проверка; таймчарм Rift — по Gallery, остальное — в инвентаре/хранилищах
      if (MILESTONES[id]?.check) return goal(MILESTONES[id].check);
      const t = /^RIFT_TROPHY_(\w+)$/.exec(p[1]);
      return goal(t ? { riftCharm: t[1].toLowerCase() } : { owned: [p[1]] }, 'item');
    }
    case 'rift_zone': return flag('rift_zone', checkDone(ctx, { riftArea: p[1] }, id)); // зона посещена
    case 'crimson': return flag('faction', !!m.crimson?.faction); // выбрана фракция Crimson Isle
    case 'dojo': return flag('dojo', p[1] === 'belt'
      ? DOJO_KEYS.reduce((t, k) => t + num(m.crimson?.dojo?.[`dojo_points_${k}`]), 0) >= num(DOJO_BELT_POINTS[p[2]])
      : DOJO_KEYS.some(k => m.crimson?.dojo?.[`dojo_points_${k}`] != null));
    case 'mob':
    case 'feature':
    case 'garden':
    case 'hotf':
    case 'acc':
    case 'pet':
    case 'ld':
    case 'col':
    case 'ms': {
      const ms = MILESTONES[id];
      if (!ms?.check) return flag('untracked', false); // выполненность по профилю не видна
      return goal(ms.check);
    }
    default: return flag('unknown', false);
  }
}

/** Выполнено ли требование: строка — один узел, `{ any }` — любой из списка */
export function needDone(ctx, need) {
  return typeof need === 'string' ? stateOf(ctx, need).done : need.any.some(n => stateOf(ctx, n).done);
}
