// Описание нод для редактора и страницы: название ru/en, тип, ветка, этап, иконка, ссылка на вики, инструкция, статус сверки.
// Всё, что можно вывести из id и графа, выводится здесь; руками правится только то, что лежит в слое правок (`overlay.json`, поле `meta`).
// Справочник (`catalog`) необязателен: если карточка предмета передана, из неё берутся иконка и английское имя.
import { HOWTO } from '../guides/howto.js';
import { graphFor } from './graph.js';
import { branchOf } from './planner.js';
import { roleOf } from './roles.js';
import { catalogNode, conditionStage, getCatalog } from './catalog-link.js';
import COLL from '../collections/data/resource.json' with { type: 'json' };
import { tx } from '../../i18n/msg.js';
const COLL_NAME = new Map(); for (const c of Object.values(COLL.collections)) for (const [k, v] of Object.entries(c.items)) COLL_NAME.set(k.replace(':', '-'), v.name);
const clean = s => String(s || '').replace(/§./g, '');
const human = s => String(s).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

const WIKI = 'https://hypixelskyblock.minecraft.wiki/w/';
const SKILL = { combat: 'Combat', mining: 'Mining', farming: 'Farming', foraging: 'Foraging', fishing: 'Fishing', enchanting: 'Enchanting', alchemy: 'Alchemy', taming: 'Taming', carpentry: 'Carpentry', runecrafting: 'Runecrafting', social: 'Social' };
const SKILL_ICON = { combat: 'DIAMOND_SWORD', mining: 'DIAMOND_PICKAXE', farming: 'GOLD_HOE', foraging: 'LOG:3', fishing: 'FISHING_ROD', enchanting: 'ENCHANTMENT_TABLE', alchemy: 'BREWING_STAND_ITEM', taming: 'BONE', carpentry: 'WORKBENCH', hunting: 'ABYSMAL_LASSO' };
const SLAYER = { zombie: ['Revenant Horror', 'ROTTEN_FLESH'], spider: ['Tarantula Broodfather', 'STRING'], wolf: ['Sven Packmaster', 'BONE'], enderman: ['Voidgloom Seraph', 'ENDER_PEARL'], blaze: ['Inferno Demonlord', 'BLAZE_ROD'], vampire: ['Riftstalker Bloodfiend', 'REDSTONE'] };
const FLOOR_WORD = { F0: 'Entrance', F1: 'Floor I', F2: 'Floor II', F3: 'Floor III', F4: 'Floor IV', F5: 'Floor V', F6: 'Floor VI', F7: 'Floor VII' };
const KUUDRA = { basic: 'Basic', hot: 'Hot', burning: 'Burning', fiery: 'Fiery', infernal: 'Infernal' };
const STAGES = ['novice', 'early', 'mid', 'late', 'endgame'];
const stageOfLevel = (lvl, cuts) => STAGES[cuts.filter(c => lvl >= c).length];

/** id узла → { kind, title: {ru, en}, icon, wiki, stage, howto } по разбору id (то, что не требует справочника) */
function parse(id) {
  let m;
  if ((m = id.match(/^skill:(\w+):(\d+)$/))) { const s = SKILL[m[1]] || m[1]; return { kind: 'state', title: { ru: `${s} ${m[2]}`, en: `${s} ${m[2]}` }, icon: SKILL_ICON[m[1]] || null, wiki: WIKI + s, stage: stageOfLevel(+m[2], [15, 25, 40, 50]) }; }
  if ((m = id.match(/^catacombs:(\d+)$/))) return { kind: 'state', title: { ru: `Catacombs ${m[1]}`, en: `Catacombs ${m[1]}` }, icon: 'DUNGEON_STONE', wiki: WIKI + 'The_Catacombs', stage: stageOfLevel(+m[1], [5, 14, 24, 36]) };
  if ((m = id.match(/^floor:(F\d|M\d)$/))) { const w = FLOOR_WORD[m[1]] || `Master Mode ${m[1]}`; return { kind: 'state', title: { ru: tx`${w}: победа`, en: `${w}: cleared` }, icon: 'DUNGEON_STONE', wiki: WIKI + 'The_Catacombs', stage: m[1][0] === 'M' ? (+m[1][1] >= 5 ? 'endgame' : 'late') : (+m[1][1] >= 6 ? 'mid' : 'early') }; }
  if ((m = id.match(/^slayer_boss:(\w+):(\d)$/)) && SLAYER[m[1]]) return { kind: 'state', title: { ru: tx`${SLAYER[m[1]][0]} T${m[2]}: победа`, en: `${SLAYER[m[1]][0]} T${m[2]} defeated` }, icon: SLAYER[m[1]][1], wiki: WIKI + 'Slayer', stage: conditionStage(id), howto: `slayer-${m[1]}` };
  if ((m = id.match(/^slayer:(\w+):(\d)$/)) && SLAYER[m[1]]) return { kind: 'state', title: { ru: `${SLAYER[m[1]][0].split(' ')[0]} Slayer ${m[2]}`, en: `${SLAYER[m[1]][0].split(' ')[0]} Slayer level ${m[2]}` }, icon: SLAYER[m[1]][1], wiki: WIKI + 'Slayer', stage: stageOfLevel(+m[2], [3, 5, 7]), howto: `slayer-${m[1]}` };
  if ((m = id.match(/^sb:(\d+)$/))) return { kind: 'state', title: { ru: `SkyBlock Level ${m[1]}`, en: `SkyBlock Level ${m[1]}` }, icon: 'NETHER_STAR', wiki: WIKI + 'SkyBlock_Levels', stage: 'novice' };
  if ((m = id.match(/^collection:([\w-]+):(\d+)$/))) { const n = COLL_NAME.get(m[1]) || human(m[1]); return { kind: 'state', title: { ru: tx`Коллекция ${n} ${m[2]}`, en: `${n} collection tier ${m[2]}` }, icon: m[1], wiki: WIKI + 'Collections', stage: stageOfLevel(+m[2], [3, 6, 8]) }; }
  if ((m = id.match(/^trophy:(novice|adept)$/))) return { kind: 'state', title: { ru: tx`Звание ${m[1] === 'novice' ? 'Novice' : 'Adept'} Trophy Fisher`, en: `${m[1] === 'novice' ? 'Novice' : 'Adept'} Trophy Fisher` }, icon: m[1] === 'novice' ? 'GOLDEN_FISH_BRONZE' : 'GOLDEN_FISH_SILVER', wiki: WIKI + 'Odger', stage: m[1] === 'novice' ? 'mid' : 'late' };
  if ((m = id.match(/^kuudra:(\w+)$/)) && KUUDRA[m[1]]) return { kind: 'state', title: { ru: tx`Kuudra ${KUUDRA[m[1]]}: победа`, en: `Kuudra ${KUUDRA[m[1]]} cleared` }, icon: 'MAGMA_CREAM', wiki: WIKI + 'Kuudra', stage: ['mid', 'late', 'late', 'endgame', 'endgame'][Object.keys(KUUDRA).indexOf(m[1])], howto: 'kuudra' };
  if ((m = id.match(/^rep:any:(\d+)$/))) return { kind: 'state', title: { ru: tx`Репутация ${m[1]}`, en: `${m[1]} reputation` }, icon: 'MAGMA_CREAM', wiki: WIKI + 'Crimson_Isle', stage: conditionStage(`reputation:any:${m[1]}`) };
  if ((m = id.match(/^island:(\w+)$/))) { const n = { crimson: 'Crimson Isle', dwarven: 'Dwarven Mines', crystal: 'Crystal Hollows' }[m[1]] || m[1]; return { kind: 'access', title: { ru: tx`Доступ: ${n}`, en: `Access: ${n}` }, icon: 'MAP', wiki: WIKI + n.replace(/ /g, '_'), stage: m[1] === 'crimson' ? 'mid' : 'early' }; }
  if ((m = id.match(/^money:(\d+)$/))) { const n = +m[1] >= 1e6 ? `${m[1] / 1e6}M` : `${Math.round(m[1] / 1e3)}K`; return { kind: 'state', title: { ru: tx`Монеты: ${n}`, en: `Coins: ${n}` }, icon: 'GOLD_INGOT', wiki: WIKI + 'Coins', stage: 'early' }; }
  if ((m = id.match(/^mp:(\d+)$/))) return { kind: 'state', title: { ru: `Accessory Power ${m[1]}`, en: `Accessory Power ${m[1]}` }, icon: 'ACCESSORY_ENRICHMENT', wiki: WIKI + 'Magical_Power', stage: stageOfLevel(+m[1], [100, 400, 800]) };
  if ((m = id.match(/^hotm:(\d+)$/))) return { kind: 'state', title: { ru: `HotM ${m[1]}`, en: `HotM ${m[1]}` }, icon: 'DIAMOND_PICKAXE', wiki: WIKI + 'Heart_of_the_Mountain', stage: conditionStage(id) };
  return null;
}

/** Значок цели, выведенной из данных (уровни, коллекции): по id, без ручного маппинга */
function derivedIcon(id) {
  let m;
  if ((m = /^skill:(\w+):\d+$/.exec(id))) return SKILL_ICON[m[1]] || 'DIAMOND_SWORD';
  if ((m = /^slayer:(\w+):\d+$/.exec(id))) return SLAYER[m[1]]?.[1] || null;
  if (/^catacombs:\d+$/.test(id)) return 'DUNGEON_STONE';
  if (/^item:ESSENCE_/.test(id)) return id.slice(5);
  if ((m = /^collection:([\w-]+):\d+$/.exec(id))) return m[1];
  if ((m = /^item:(.+)$/.exec(id))) return m[1]; // вещь справочника: значок — она сама
  if (/^rep:any:/.test(id)) return 'MAGMA_CREAM';
  if ((m = /^dojo:belt:(\w+)$/.exec(id))) return `DOJO_${m[1].toUpperCase()}_BELT`;
  if (id === 'dojo:start') return 'DOJO_WHITE_BELT';
  if (id === 'crimson:faction') return 'MAGMA_CREAM';
  if (/^rift_zone:/.test(id)) return 'RIFT_PRISM';
  return null;
}

/**
 * @param {string} id
 * @param {{ card?: object }} [opts] card — карточка предмета из справочника (иконка и английское имя берутся из неё)
 */
export function nodeInfo(id, opts = {}) {
  const G = graphFor(opts.overlay); // opts.overlay — слой правок для предпросмотра
  const { milestones: MILESTONES, nodes: NODES, opens: OPENS } = G;
  const requirementOf = x => G.requires.find(r => r.to === x);
  const ms = MILESTONES[id];
  const o = NODES[id] || {}; // описание руками (route.json `nodes` или слой правок) главнее выведенного
  const p = parse(id) || {};
  const req = requirementOf(id);
  const kind = ms ? 'milestone' : p.kind || (catalogNode(id) ? 'state' : id.startsWith('item:') ? 'item' : 'unknown');
  const cn = catalogNode(id); // узел справочника: название и вид, если это не вещь и не разбирается по id
  const itemName = !ms && !p.title && id.startsWith('item:') ? clean(getCatalog()?.items?.[id.slice(5)]?.name).replace(/^\[Lvl [^\]]*\]\s*/, '') : '';
  // узел справочника с русским названием и числом (пояс Dojo) — английское название по данным узла
  const cnEn = cn?.kind === 'dojo_belt' ? `Dojo: ${cn.id.split(':').pop().replace(/^\w/, c => c.toUpperCase())} Belt (${cn.points} points)` : cn?.titleEn || null;
  const base = itemName ? { ru: itemName, en: itemName } : cn?.kind === 'rift_zone' && !ms ? { ru: human(cn.title), en: human(cn.title) } : cn && !ms && !p.title ? { ru: cn.title, en: cnEn || cn.title } : ms ? { ru: ms.title, en: ms.titleEn || ms.title } : p.title || { ru: id, en: id };
  const title = { ru: o.title || base.ru, en: o.en || base.en };
  const howto = o.action || ms?.howto || p.howto || (HOWTO[id] ? id : null);
  return {
    id, kind, role: roleOf(id, MILESTONES), title,
    branch: o.branch || ms?.branch || branchOf(id),
    stage: o.stage || ms?.stage || p.stage || null,
    icon: o.icon || opts.card?.id || ms?.icon || p.icon || derivedIcon(id),
    itemId: o.itemId || opts.card?.id || null,
    action: o.action || null,
    iconWiki: o.iconWiki || null, // файл значка на вики, если предмета в справочнике нет (меню HotM, HotF, Garden)
    wiki: o.wiki || ms?.wiki || p.wiki || null,
    howto: howto && HOWTO[howto] ? howto : null,
    // статус сверки: факта-требования нет (лист) → не требует; есть, но без даты → не сверено
    verified: ms?.verified === false ? false : req ? !!req.checked : null,
    tracked: !!(ms ? ms.check : true),
    note: ms?.note || req?.note || null,
    checked: req?.checked ?? null,
    src: req?.src || null,
    needs: req ? req.needs : [],
    opens: OPENS.filter(o => o.from === id).map(o => ({ to: o.to, why: o.why, by: o.by })),
    derived: !ms && !NODES[id], // true — всё выведено из id; false — описание нод-рубежа лежит в graph.json
  };
}

/** Все ноды графа с описаниями (для редактора). */
export function describeAll(opts = {}) {
  const { milestones: MILESTONES, requires: REQUIRES, opens: OPENS } = graphFor(opts.overlay);
  const ids = new Set(Object.keys(MILESTONES));
  for (const r of REQUIRES) { ids.add(r.to); r.needs.forEach(n => (typeof n === 'string' ? [n] : n.any).forEach(x => ids.add(x))); }
  for (const o of OPENS) { ids.add(o.from); ids.add(o.to); }
  return [...ids].sort().filter(id => !opts.role || roleOf(id, MILESTONES) === opts.role).map(id => nodeInfo(id, { card: opts.cards?.get?.(id), overlay: opts.overlay }));
}

export const describeNode = nodeInfo;
