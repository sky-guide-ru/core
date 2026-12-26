// Ярлыки вещей правилами: ветка, этап, роль, что открывает, «не продавать».
// Ironman/Stranded/Bingo здесь нет: это режим профиля, доступные способы получения фильтрует modes.js (sourcesFor).
// Слои по порядку (каждый следующий перекрывает предыдущий): auto (данные Hypixel/NEU) → rule (правила ниже) → manual (data/labels-manual.json).
// У каждого ярлыка есть prov (откуда он) и у вещи conf 0..1; conf < 0.6 и пустые ярлыки у снаряжения идут в отчёт «разметить вручную».
import fs from 'node:fs';
import { solveStages, nodeStage, STAGES as PATH_STAGES } from './stage.js';
import { pieceBonus, bossCollection } from './piece-bonus.js';

const MANUAL = JSON.parse(fs.readFileSync(new URL('./data/labels-manual.json', import.meta.url), 'utf8'));

export const STAGES = ['novice', 'early', 'mid', 'late', 'endgame'];
export const BRANCHES = ['combat', 'dungeons', 'slayer', 'mining', 'farming', 'fishing', 'foraging', 'hunting', 'rift', 'accessories', 'pets', 'minions', 'money', 'misc'];
export const ROLES = ['melee', 'mage', 'archer', 'tank', 'healer', 'miner', 'farmer', 'fisher', 'forager', 'utility'];
/** Вещи, у которых ярлыки обязательны: без них движок прогресса не сможет их советовать */
export const GEAR = new Set(['armor', 'weapon', 'tool', 'equipment', 'accessory', 'pet']);
/** Снаряжение, которому ярлыки нужны: шляпы и броня без статов (косметика) не в счёт */
export const needsLabels = c => GEAR.has(c.kind) && (c.kind === 'pet' || c.kind === 'accessory' || c.kind === 'tool' || Object.keys(c.stats || {}).length > 0 || !!c.abilities?.length);

const S = s => STAGES.indexOf(s);
const minStage = (...xs) => xs.filter(Boolean).reduce((a, b) => (a == null || S(b) < S(a) ? b : a), null);
const maxStage = (...xs) => xs.filter(Boolean).reduce((a, b) => (S(b) > S(a) ? b : a), null);

// Hypixel museum game_stage (7 ступеней) → наши 5 этапов
export const GAME_STAGE = { STARTER: 'novice', AMATEUR: 'early', INTERMEDIATE: 'mid', SKILLED: 'mid', EXPERT: 'late', PROFESSIONAL: 'late', MASTER: 'endgame' };

const by = (n, steps) => { for (const [lim, st] of steps) if (n <= lim) return st; return steps[steps.length - 1][1]; };
const SKILL_STAGE = [[5, 'novice'], [15, 'early'], [25, 'mid'], [35, 'late'], [Infinity, 'endgame']];
const SKILL_BRANCH = { combat: 'combat', mining: 'mining', farming: 'farming', fishing: 'fishing', foraging: 'foraging', hunting: 'hunting' };
const MUSEUM_BRANCH = { COMBAT: 'combat', DUNGEONEERING: 'dungeons', FARMING: 'farming', FISHING: 'fishing', MINING: 'mining', FORAGING: 'foraging', HUNTING: 'hunting' };
const FLOOR_STAGE = f => {
  const m = /^(F|M)(\d)$/.exec(f || ''); if (!m) return null;
  const n = +m[2];
  return m[1] === 'F' ? (n <= 3 ? 'early' : n <= 6 ? 'mid' : 'late') : (n <= 3 ? 'late' : 'endgame');
};
// Вид вещи → ветка, когда других подсказок нет у целого вида
const KIND_BRANCH = { shard: 'hunting', pet_item: 'pets', trophy: 'fishing', mutation: 'farming', gemstone: 'mining', rabbit: 'misc', bait: 'fishing', fishing_rod_part: 'fishing', dwarven_metal: 'mining', garden_chip: 'farming', rift_timecharm: 'rift' };
// Не снаряжение, у которого редкость тоже неплохо говорит об этапе
const RARITY_KINDS = new Set(['shard', 'pet_item', 'gemstone', 'reforge_stone']);
const RARITY_STAGE = { COMMON: 'novice', UNCOMMON: 'early', RARE: 'early', EPIC: 'mid', LEGENDARY: 'late', MYTHIC: 'endgame', DIVINE: 'endgame' };
const KUUDRA_STAGE = { basic: 'mid', hot: 'late', burning: 'late', fiery: 'endgame', infernal: 'endgame' };
/** Остров магазина NPC → самый ранний этап, когда туда добираются */
const ISLAND_STAGE = { hub: 'novice', farming_1: 'novice', foraging_1: 'novice', mining_1: 'novice', combat_1: 'novice', mining_2: 'early', fishing_1: 'early', dungeon_hub: 'early', garden: 'early', winter: 'early', combat_3: 'early', mining_3: 'early', foraging_2: 'mid', foraging_3: 'mid', crystal_hollows: 'mid', crimson_isle: 'mid', rift: 'mid', lotus_atoll: 'mid' };
const TROPHY_STAGE = { bronze: 'mid', silver: 'mid', gold: 'late', diamond: 'endgame' };

/** Этап и ветка, которые даёт узел графа (требование, тир коллекции, этаж, босс слеера…) */
export const EVENT_STAGE = { diana: 'mid', jerry: 'early', spooky: 'early', fishing_festival: 'mid', jacob: 'early', dark_auction: 'mid', witch: 'early', hoppity: 'mid' };
const EVENT_BRANCH = { diana: 'combat', jerry: 'combat', spooky: 'combat', fishing_festival: 'fishing', jacob: 'farming', dark_auction: 'misc', witch: 'combat', hoppity: 'misc' };
export function nodeLabel(id, nodes = {}, colCat = null) {
  const p = String(id).split(':');
  const n = +p[p.length - 1];
  switch (p[0]) {
    case 'skill': return { stage: by(+p[2], SKILL_STAGE), branch: SKILL_BRANCH[p[1]] || 'misc' };
    case 'catacombs': return { stage: by(n, [[5, 'early'], [20, 'mid'], [30, 'late'], [Infinity, 'endgame']]), branch: 'dungeons' };
    case 'floor': return { stage: FLOOR_STAGE(p[1]), branch: 'dungeons' };
    case 'boss_collection': return { stage: FLOOR_STAGE(String(p[1] || '').toUpperCase()) || 'mid', branch: 'dungeons' };
    // Riftstalker: слеер в Rift — не раньше mid; Blaze: первый босс ждёт Voidgloom III — не раньше late
    case 'slayer': return { stage: maxStage(by(n, [[3, 'early'], [5, 'mid'], [7, 'late'], [Infinity, 'endgame']]), p[1] === 'blaze' ? 'late' : p[1] === 'vampire' ? 'mid' : null), branch: 'slayer' };
    // тир босса — по лестнице своего слеера в stage.js (Voidgloom I ждёт Sven IV), одна таблица на граф
    case 'slayer_boss': return { stage: PATH_STAGES[nodeStage(id, nodes)] ?? 'mid', branch: 'slayer' };
    case 'hotm': return { stage: by(n, [[3, 'early'], [6, 'mid'], [Infinity, 'late']]), branch: 'mining' };
    case 'hotf': return { stage: by(n, [[3, 'mid'], [Infinity, 'late']]), branch: 'foraging' };
    case 'sblevel': return { stage: by(n, [[10, 'novice'], [50, 'early'], [150, 'mid'], [250, 'late'], [Infinity, 'endgame']]), branch: null };
    // события: Diana — мэр и Griffin, Jerry's Workshop — зима, Spooky Festival — мобы в любом месте
    case 'event': return { stage: EVENT_STAGE[p[1]] || 'early', branch: EVENT_BRANCH[p[1]] || 'misc' };
    case 'garden': return { stage: by(n, [[5, 'early'], [10, 'mid'], [Infinity, 'late']]), branch: 'farming' };
    case 'kuudra': return { stage: KUUDRA_STAGE[p[1]] || 'late', branch: 'combat' };
    case 'reputation': return { stage: n < 3000 ? 'mid' : 'late', branch: 'combat' };
    case 'trophy_frog': case 'trophy': return { stage: TROPHY_STAGE[p[1]] || 'mid', branch: 'fishing' };
    case 'collection': {
      // collection:ITEM:tier (требование вещи) или collection:ITEM:dmg:tier (узел тира) — ветка из категории коллекции
      const cat = nodes[id]?.category || colCat?.get(p.slice(1, -1).join(':')) || colCat?.get(p[1]);
      return { stage: by(n, [[3, 'novice'], [6, 'early'], [9, 'mid'], [Infinity, 'late']]), branch: SKILL_BRANCH[cat] || (cat === 'rift' ? 'rift' : null) };
    }
    default: return { stage: null, branch: null };
  }
}

/** Инструмент → ветка по типу (CAT_BRANCH + лопаты, удочки, сети) */
const TOOL_BRANCH = { DRILL: 'mining', PICKAXE: 'mining', CHISEL: 'mining', SPADE: 'mining', HOE: 'farming', FARMING_TOOL: 'farming', WATERING_CAN: 'farming', VACUUM: 'farming',
  AXE: 'foraging', SHEARS: 'foraging', FISHING_ROD: 'fishing', FISHING_NET: 'fishing', LASSO: 'hunting' };
const CAT_BRANCH = {
  DRILL: 'mining', PICKAXE: 'mining', GAUNTLET: 'mining', CHISEL: 'mining',
  HOE: 'farming', FARMING_TOOL: 'farming', WATERING_CAN: 'farming', VACUUM: 'farming',
  AXE: 'foraging', SHEARS: 'foraging',
  FISHING_ROD: 'fishing', FISHING_ROD_PART: 'fishing', BAIT: 'fishing', FISHING_NET: 'fishing', FISHING_WEAPON: 'fishing',
  LASSO: 'hunting', SPADE: 'combat', SHOVEL: 'misc',
};
const CAT_ROLE = {
  DRILL: 'miner', PICKAXE: 'miner', GAUNTLET: 'miner', CHISEL: 'miner', HOE: 'farmer', FARMING_TOOL: 'farmer', WATERING_CAN: 'farmer',
  VACUUM: 'farmer', AXE: 'forager', SPADE: 'utility', SHOVEL: 'utility', LASSO: 'utility', SHEARS: 'forager', FISHING_ROD: 'fisher', FISHING_NET: 'fisher', BOW: 'archer', WAND: 'mage',
};

// Текст бонуса брони, который работает только со стрелами (не «knockback resistance to arrows» у Rotten)
const ARROW_ARMOR = /arrow attacks|damage you deal with arrows|your arrow damage|arrows? (?:that )?deal/i;

/** Роль по статам: побеждает самая сильная группа, вторая — если она не меньше 60% первой */
export function rolesFromStats(st = {}) {
  const v = k => +st[k] || 0;
  const fortune = pre => Object.keys(st).filter(k => k.endsWith('_fortune') && pre.test(k)).reduce((a, k) => a + v(k), 0);
  const score = {
    mage: v('intelligence') + 3 * v('ability_damage_percent') + 3 * v('weapon_ability_damage'),
    melee: v('strength') + v('critical_damage') + v('crit_damage') + 2 * v('ferocity'),
    tank: v('defense') + 0.5 * v('health') + 3 * v('true_defense'),
    healer: 3 * (v('mending') + v('vitality')),
    miner: v('mining_speed') / 4 + 3 * (v('mining_fortune') + v('gemstone_fortune') + v('ore_fortune') + v('block_fortune') + v('dwarven_metal_fortune')) + 10 * v('breaking_power') + 5 * v('pristine'),
    farmer: 3 * (v('farming_fortune') + fortune(/^(wheat|carrot|potato|melon|pumpkin|sugar_cane|cactus|mushroom|nether_stalk|cocoa_beans)_/)) + 5 * v('bonus_pest_chance'),
    fisher: 10 * (v('sea_creature_chance') + v('trophy_fish_chance') + v('double_hook_chance') + v('treasure_chance')) + 2 * v('fishing_speed'),
    forager: 3 * (v('foraging_fortune') + fortune(/^(fig|mangrove|helix)_/)),
  };
  // Health и Defense есть почти у всей брони: tank — только если атакующих статов мало (меньше 20% защитных)
  const tank = score.tank; delete score.tank;
  const list = Object.entries(score).filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]);
  if (!list.length || list[0][1] < 0.2 * tank) return tank > 0 ? ['tank'] : [];
  return list.filter(([, x], i) => i === 0 || x >= 0.6 * list[0][1]).slice(0, 2).map(([k]) => k);
}

/**
 * Проставляет card.labels всем вещам. Возвращает сводку для отчёта о покрытии.
 * @param {Map<string, object>} cards
 * @param {Array} edges
 * @param {Record<string, object>} nodes
 * @param {object} [manual] переопределения по id (по умолчанию data/labels-manual.json)
 */
export function applyLabels(cards, edges, nodes, manual = MANUAL, sources = null) {
  const out = new Map(), into = new Map();
  for (const e of edges) {
    if (!out.has(e.from)) out.set(e.from, []);
    out.get(e.from).push(e);
    if (!into.has(e.to)) into.set(e.to, []);
    into.get(e.to).push(e);
  }
  // Что открывает моб: этаж/босс слеера, который его вызывает, и остров (dungeon → dungeons)
  const colCat = new Map();
  for (const n of Object.values(nodes)) if (n.kind === 'collection_tier' && n.category) colCat.set(n.item, n.category);
  const NL = id => nodeLabel(id, nodes, colCat);
  // этап острова по требованиям входа (Crimson Isle — Combat 22…)
  const islandStage = new Map();
  for (const e of edges) if (e.type === 'requires' && e.to.startsWith('island:')) islandStage.set(e.to.slice(7), maxStage(islandStage.get(e.to.slice(7)), NL(e.from).stage));
  const mobLabel = new Map();
  for (const e of edges) if (e.type === 'spawns') mobLabel.set(e.to, NL(e.from));

  const tmp = new Map();   // для прохода по рецептам: этап по источнику, по требованиям, что открывает рецепт
  for (const c of cards.values()) {
    const item = `item:${c.id}`;
    const L = { branch: [], stage: null, role: [], unlocks: [], keep: null, prov: {} };
    const branch = new Set(), why = [];
    let reqStage = null, gameStage = null, srcStage = null, petRole = null, dropsFromMob = false, mobStage = null, wayStage = null, unlockStage = null;

    // --- ветка и этап из данных (auto)
    if (c.museum?.category && MUSEUM_BRANCH[c.museum.category]) branch.add(MUSEUM_BRANCH[c.museum.category]);
    if (c.gameStage && GAME_STAGE[c.gameStage]) gameStage = GAME_STAGE[c.gameStage];
    if (c.dungeon?.item) branch.add('dungeons');
    if (c.flags?.origin === 'RIFT' || c.riftObtainment || c.motesSell) branch.add('rift');
    const cat = String(c.category || '').toUpperCase().replace(/^DUNGEON\s+/, '').replace(/\s+/g, '_');
    if (CAT_BRANCH[cat]) branch.add(CAT_BRANCH[cat]);
    if (c.kind === 'accessory') branch.add('accessories');
    if (c.kind === 'pet') branch.add('pets');
    if (c.kind === 'minion') branch.add('minions');
    if (KIND_BRANCH[c.kind]) branch.add(KIND_BRANCH[c.kind]);
    // Trophy Fish по тиру: BRONZE … DIAMOND
    const tf = c.kind === 'trophy' && /_(BRONZE|SILVER|GOLD|DIAMOND)$/.exec(c.id);
    if (tf) srcStage = TROPHY_STAGE[tf[1].toLowerCase()];
    // Книга чар: ветка — куда накладывается чара, этап — по уровню (I–V даёт стол зачарований)
    const book = c.kind === 'enchant_book' && /;(\d+)$/.exec(c.id);
    if (book) {
      const lvl = +book[1];
      srcStage = lvl <= 5 ? 'early' : lvl === 6 ? 'mid' : lvl === 7 ? 'late' : 'endgame';
      for (const e of out.get(item) || []) if (e.type === 'applies') for (const t of nodes[e.to]?.appliesTo || []) {
        const k = String(t).toUpperCase().replace(/\s+/g, '_');
        branch.add(CAT_BRANCH[k] || (/^(SWORD|BOW|LONGSWORD|HELMET|CHESTPLATE|LEGGINGS|BOOTS|ARMOR|WAND|GAUNTLET)$/.test(k) ? 'combat' : 'misc'));
      }
      if (branch.has('combat')) { branch.clear(); branch.add('combat'); } else if (branch.size > 1) branch.delete('misc');
    }
    const PET_ROLE = { mining: 'miner', farming: 'farmer', fishing: 'fisher', foraging: 'forager' };
    for (const e of out.get(item) || []) if (e.type === 'is' && nodes[e.to]?.kind === 'pet') {
      const sk = nodes[e.to].skill; if (SKILL_BRANCH[sk]) branch.add(SKILL_BRANCH[sk]); if (PET_ROLE[sk]) petRole = PET_ROLE[sk];
    }

    // --- требования вещи (rule): этап = самый поздний из требований
    for (const r of c.requires || []) {
      const ids = r.any ? r.any.map(a => a.node) : [r.node];
      const ls = ids.map(NL).filter(l => l.stage || l.branch);
      // «одно из»: берём самый ранний вариант
      const pick = r.any ? ls.sort((a, b) => S(a.stage) - S(b.stage))[0] : ls[0];
      if (!pick) continue;
      if (pick.branch) branch.add(pick.branch);
      reqStage = maxStage(reqStage, pick.stage);
    }
    // --- откуда берётся (rule): тир коллекции/уровень скилла, открывающий рецепт; этаж/слеер моба; рыбалка; Forge
    for (const e of into.get(item) || []) {
      if (e.type === 'unlocks') { const l = NL(e.from); if (l.branch) branch.add(l.branch); srcStage = srcStage == null ? l.stage : maxStage(srcStage, l.stage); unlockStage = maxStage(unlockStage, l.stage); }
      else if (e.type === 'drops') {
        const ml = mobLabel.get(e.from), mob = nodes[e.from];
        if (ml?.branch) branch.add(ml.branch);
        if (ml?.stage) wayStage = minStage(wayStage, ml.stage);
        if (mob?.kind === 'sea_creature') branch.add('fishing');
        else if (mob?.panorama === 'dungeon') branch.add('dungeons');
        if (mob?.panorama !== 'dungeon') {
          if (mob?.kind !== 'sea_creature') dropsFromMob = true;
          // обычный моб: этап по уровню самого слабого моба, с которого падает
          const lv = +mob?.level;
          // не раньше острова, где живёт моб (Crimson Isle — не novice даже у слабого моба)
          if (lv > 0 && !ml?.stage) mobStage = minStage(mobStage, maxStage(by(lv, [[15, 'novice'], [50, 'early'], [150, 'mid'], [350, 'late'], [Infinity, 'endgame']]), ISLAND_STAGE[mob.island || mob.panorama], islandStage.get(mob.island || mob.panorama)));
        }
      } else if (e.type === 'sells' && !(e.cost || []).length) {
        // магазин NPC за монеты: этап не позже острова, где он стоит (Hub — с первого дня)
        const st = ISLAND_STAGE[nodes[e.from]?.island];
        if (st) wayStage = minStage(wayStage, st);
      } else if (e.type === 'sells' && e.coins >= 1e7) {
        // дорогая покупка у NPC: от 10M — late, от 100M — endgame (Golden Dragon Egg за 500M)
        wayStage = minStage(wayStage, e.coins >= 1e8 ? 'endgame' : 'late');
      } else if (e.type === 'gathers') {
        // добыча на острове: этап острова и требований зоны (Mining 12, HOTM 4…)
        const isl = e.from.slice(7);
        const st = maxStage(ISLAND_STAGE[isl] || (isl === 'dynamic' ? 'novice' : null), islandStage.get(isl), e.stage, ...(e.req || []).map(r => NL(r).stage));
        if (st) wayStage = minStage(wayStage, st);
      } else if (e.type === 'loot') {
        // сундук Catacombs или Kuudra: этап и ветка этажа или тира
        const l = NL(e.from); branch.add(l.branch || 'dungeons');
        if (l.stage) wayStage = minStage(wayStage, l.stage);
      } else if (e.type === 'rewards') {
        const l = NL(e.from); if (l.branch) branch.add(l.branch);
        if (l.stage) wayStage = minStage(wayStage, l.stage);
      } else if (e.type === 'catches') branch.add('fishing');
    }
    if (c.sources.some(s => s.startsWith('forge:'))) branch.add('mining');
    for (const e of out.get(item) || []) if (e.type === 'collect') { const cat = nodes[e.to]?.category; if (SKILL_BRANCH[cat]) branch.add(SKILL_BRANCH[cat]); else if (cat === 'rift') branch.add('rift'); }

    if (!branch.size && dropsFromMob) branch.add('combat');
    // этап по источнику — самый ранний способ достать вещь (моб, NPC), но не раньше того, что её открывает
    wayStage = minStage(wayStage, mobStage);
    srcStage = minStage(srcStage, wayStage);

    // --- роль (rule)
    const role = new Set();
    if (CAT_ROLE[cat]) role.add(CAT_ROLE[cat]);
    if (petRole) role.add(petRole);
    if (GEAR.has(c.kind) && c.kind !== 'pet') {
      const sr = rolesFromStats(c.stats);
      if (c.kind === 'weapon') {
        // стиль оружия — по стату, от которого растёт урон: Intelligence → mage, иначе melee (Giant's Sword с маной остаётся melee)
        const st = c.stats || {};
        if (!role.size) role.add((+st.intelligence || 0) > 2 * ((+st.strength || 0) + (+st.critical_damage || 0)) ? 'mage' : 'melee');
        // урон способности на ПКМ (Dragon Rage 12 000, Giant's Slam 100 000) — оружие ещё и магическое
        if ((c.abilities || []).some(a => a.damage >= 1000 && a.scaling !== 0)) role.add('mage');
      } else for (const r of sr) role.add(r);
      // броня лучника: бонус сета или эффект части усиливает стрелы (Hydra Strike у Terror, Skeleton Master, Maxor) — по статам её не отличить от ближнего боя
      if (c.kind === 'armor' && ARROW_ARMOR.test([...(c.abilities || []).map(a => a.desc), ...(c.effects || [])].join(' '))) { role.delete('melee'); role.delete('tank'); role.add('archer'); }
      // броня и экипировка скилла (Farmer Boots, Farm Suit) без атакующих статов — роль скилла, а не tank
      const st = c.stats || {};
      const SKILL_ROLE = { farming: 'farmer', mining: 'miner', fishing: 'fisher', foraging: 'forager' };
      const sk = [...branch].filter(b => SKILL_ROLE[b]);
      if (c.kind !== 'weapon' && sk.length === 1 && ![...branch].some(b => b === 'combat' || b === 'dungeons' || b === 'slayer')
        && !(+st.strength || +st.critical_damage || +st.intelligence || +st.ferocity)) { role.delete('tank'); role.add(SKILL_ROLE[sk[0]]); }
      // без боевых и скилловых статов (Rift Time, Speed, Fear, жетоны Carnival, Feather Falling) — вещь для своего дела, utility
      if (!role.size && (c.kind === 'armor' || c.kind === 'equipment')) role.add('utility');
    }
    if (!branch.size && (c.kind === 'armor' || c.kind === 'weapon' || c.kind === 'equipment')) {
      // боевое снаряжение без других подсказок; инструменты ролей miner/farmer/… дают свою ветку
      const rb = { miner: 'mining', farmer: 'farming', fisher: 'fishing', forager: 'foraging' };
      const b = [...role].map(r => rb[r]).find(Boolean);
      branch.add(b || 'combat');
      why.push('branch:fallback');
    }

    // --- этап: Hypixel game_stage, но не раньше требований; иначе требования; иначе источник
    let stage = null, prov = null, conf = 0.3;
    if (gameStage) {
      stage = maxStage(gameStage, reqStage); prov = 'hypixel'; conf = 0.9;
      if (reqStage && S(reqStage) - S(gameStage) > 1) { conf = 0.5; why.push('stage:conflict'); }
    } else if (reqStage) { stage = maxStage(reqStage, srcStage); prov = 'requires'; conf = 0.75; }
    else if (srcStage) { stage = srcStage; prov = 'source'; conf = 0.6; }
    else if ((GEAR.has(c.kind) || RARITY_KINDS.has(c.kind)) && RARITY_STAGE[c.rarity]) {
      // последняя подсказка — редкость: у питомцев и аксессуаров она неплохо совпадает с этапом, у остального — грубо
      // крайний случай: путь добычи неизвестен — вещь уходит в «разметить вручную»
      stage = RARITY_STAGE[c.rarity]; prov = 'rarity'; conf = 0.35;
    }

    // инструмент — ветка того дела, для которого он нужен, а не коллекции, что открыла рецепт (Wooden Shovel и Zombie Pickaxe — не Combat).
    // Лопаты Diana (Ancestral, Archaic, Deific Spade) копают норы события — ветка события.
    if (c.kind === 'tool') {
      const tb = /^(ANCESTRAL|ARCHAIC|DEIFIC)_SPADE$/.test(c.id) ? EVENT_BRANCH.diana : TOOL_BRANCH[cat];
      if (tb) { for (const b of [...branch]) if (b === 'combat' || b === 'dungeons') branch.delete(b); branch.add(tb); }
    }
    L.branch = [...branch].sort((a, b) => BRANCHES.indexOf(a) - BRANCHES.indexOf(b));
    L.stage = stage ? { from: stage, to: null } : null;
    tmp.set(c.id, { src: srcStage, req: reqStage, unlock: unlockStage });
    L.role = [...role];
    L.prov = { branch: L.branch.length ? (why.includes('branch:fallback') ? 'fallback' : 'rule') : null, stage: prov, role: L.role.length ? 'rule' : null };
    L.conf = conf;
    if (why.length) L.why = why;

    // --- что открывает: улучшения, рецепты, коллекция
    const crafts = new Set(), ups = new Set();
    for (const e of out.get(item) || []) {
      if (e.type === 'ingredient_of') crafts.add(e.to);
      else if (e.type === 'upgrades_to') ups.add(e.to);
      else if (e.type === 'collect') L.unlocks.push(`collection:${nodes[e.to]?.item}`);
    }
    L.unlocks = [...new Set([...ups, ...L.unlocks, ...[...crafts].slice(0, 20)])];
    L.crafts = crafts.size;
    L.upgradesTo = [...ups];

    // --- «не продавать»
    L.keep = c.flags?.soulbound ? 'soulbound' : c.museum ? 'museum' : null;
    const pb = pieceBonus(c);
    const bc = bossCollection(c.id);
    if (pb || bc) L.piece = { ...pb, ...(bc ? { collection: bc } : {}) };
    c.labels = L;
  }

  // --- вещи из крафта: ветка — от ингредиентов, этап — не раньше самого позднего ингредиента (Enchanted X → ветка и этап X)
  const ingredients = new Map(), recipes = new Map();
  for (const e of edges) if (e.type === 'ingredient_of' && e.to.startsWith('item:')) {
    const to = e.to.slice(5);
    if (!ingredients.has(to)) { ingredients.set(to, new Set()); recipes.set(to, new Map()); }
    ingredients.get(to).add(e.from.slice(5));
    const r = recipes.get(to);
    if (!r.has(e.via)) r.set(e.via, []);
    r.get(e.via).push(e.from.slice(5));
  }
  // этап по рецептам: у каждого рецепта — самый поздний ингредиент, из рецептов — самый ранний
  const recipeStage = id => {
    let best = null, any = false;
    for (const ins of recipes.get(id).values()) {
      const st = ins.map(i => cards.get(i)?.labels?.stage?.from).filter(Boolean);
      if (!st.length) continue;
      any = true;
      const mx = maxStage(...st);
      best = best == null ? mx : minStage(best, mx);
    }
    return any ? best : null;
  };
  for (let pass = 0; pass < 10; pass++) {
    let changed = false;
    for (const [id, ins] of ingredients) {
      const c = cards.get(id), L = c?.labels;
      if (!L) continue;
      const ls = [...ins].map(i => cards.get(i)?.labels).filter(Boolean);
      if (!L.branch.length) {
        const cnt = {};
        for (const l of ls) for (const b of l.branch) if (b !== 'misc') cnt[b] = (cnt[b] || 0) + 1;
        const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([b]) => b);
        if (top.length) { L.branch = top; L.prov.branch = 'craft'; changed = true; }
      }
      // крафт — ещё один способ достать вещь: его этап = рецепт (самый поздний ингредиент, из рецептов — самый ранний), но не раньше,
      // чем рецепт откроется. Итог — самый ранний из способов, и не раньше требований вещи. Вещь только из крафта — не раньше рецепта.
      const P = L.prov.stage;
      if (P && !['source', 'craft', 'requires', 'rarity'].includes(P)) continue;
      if (c.kind === 'enchant_book' && L.stage) continue;   // у книг этап по уровню, Anvil его не понижает
      const t = tmp.get(id) || {};
      const rs = recipeStage(id) || (!L.stage ? maxStage(...ls.map(l => l.stage?.from)) : null);
      if (!rs) continue;
      const onlyCraft = c.sources.length > 0 && c.sources.every(x => /^(craft|forge|anvil|prestige|mutation|fusion|brew):/.test(x));
      const craftWay = maxStage(rs, t.unlock);
      const st = maxStage(t.req, onlyCraft ? craftWay : minStage(t.src, craftWay));
      if (st && st !== L.stage?.from) {
        L.stage = { from: st, to: null };
        L.prov.stage = t.req && S(t.req) >= S(st) ? 'requires' : !onlyCraft && st === t.src ? 'source' : 'craft';
        L.conf = Math.max(L.conf, 0.55); changed = true;
      }
    }
    if (!changed) break;
  }

  // --- этап по пути добычи (stage.js): вся цепочка крафта и ингредиентов, дроп с шансом, NPC, события, требования.
  // Перекрывает каскад выше. Этап Hypixel остаётся проверкой: расхождение на 2 этапа и больше — в «разметить вручную».
  const NO_STAGE_REASONS = new Set(['legacy', 'admin', 'bingo', 'stranded', 'limited', 'unreleased', 'not_in_api']);
  if (sources) {
    const solved = solveStages(cards, sources, nodes, edges);
    for (const c of cards.values()) {
      const r = solved.get(c.id), L = c.labels;
      // вещи нет в обычной игре (legacy, Bingo, разовое событие, ещё не вышла): в пути по этапам её нет
      const none = r?.none || (!r && NO_STAGE_REASONS.has(c.noSource) ? c.noSource : null);
      if (none) { L.stage = null; L.prov.stage = 'none'; L.path = { how: 'none', none, why: r?.why || [] }; continue; }
      if (!r || r.stage == null) continue;
      const st = PATH_STAGES[r.stage];
      L.stage = { from: st, to: null };
      L.prov.stage = r.how === 'fact' ? 'fact' : r.how === 'text' ? 'text' : r.how === 'requires' ? 'requires' : 'path';
      // текст «где взять» разбирают выверенные шаблоны (PATTERNS в stage.js, сверены с вики 04.12) — этап надёжный, но без цифр
      L.conf = r.how === 'fact' ? (r.check ? 0.5 : 0.9) : r.how === 'text' ? 0.65 : r.how === 'requires' ? 0.6 : 0.8;
      // hours — с Bazaar (дороже рынка вещь не считаем), own — своим трудом, если сайт знает его темп (заходы в Crystal Nucleus): для профилей без рынка
      const h = x => (x < 1 ? +x.toPrecision(2) : Math.round(x * 10) / 10);
      L.path = { how: r.how, via: r.via, gate: PATH_STAGES[r.gate], hours: h(r.hours), ...(r.own ? { own: h(r.own) } : {}), why: r.why, ...(r.wait?.days >= 1 ? { wait: { ...r.wait, days: Math.round(r.wait.days) } } : {}) };
      L.why = (L.why || []).filter(w => w !== 'stage:conflict' && w !== 'stage:check');
      if (r.check) L.why.push('stage:check');   // факт-оценка: вики не даёт точного порога — проверить вручную
      const hy = c.gameStage && GAME_STAGE[c.gameStage];
      if (hy && Math.abs(S(hy) - r.stage) >= 2 && !r.agree) { L.why.push('stage:conflict'); L.conf = Math.min(L.conf, 0.5); }
      if (!L.why.length) delete L.why;
    }
  }

  // --- этап «до»: вещь своя, пока не пришло её улучшение. И правило: улучшение не раньше исходной вещи.
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (const c of cards.values()) {
      const L = c.labels;
      if (!L.stage) continue;
      for (const to of L.upgradesTo) {
        const t = cards.get(to.slice(5))?.labels;
        if (!t) continue;
        if (!t.stage) { t.stage = { from: L.stage.from, to: null }; t.prov.stage = 'upgrade'; t.conf = Math.max(t.conf, 0.5); changed = true; }
        else if (S(t.stage.from) < S(L.stage.from) && !['hypixel', 'path', 'fact', 'text'].includes(t.prov.stage)) { t.stage.from = L.stage.from; changed = true; }
      }
    }
    if (!changed) break;
  }
  for (const c of cards.values()) {
    const L = c.labels;
    if (!L.stage) continue;
    const next = L.upgradesTo.map(to => cards.get(to.slice(5))?.labels?.stage?.from).filter(Boolean);
    const to = next.length ? next.reduce((a, b) => (S(b) < S(a) ? b : a)) : null;
    if (to && S(to) > S(L.stage.from)) L.stage.to = to;
  }

  // --- ручные ярлыки поверх всего
  let manualApplied = 0;
  for (const [id, m] of Object.entries(manual || {})) {
    if (id.startsWith('$')) continue;
    const c = cards.get(id);
    if (!c) continue;
    manualApplied++;
    const L = c.labels;
    if (m.branch) { L.branch = m.branch; L.prov.branch = 'manual'; }
    if (m.stage) { L.stage = typeof m.stage === 'string' ? { from: m.stage, to: null } : m.stage; L.prov.stage = 'manual'; }
    if (m.role) { L.role = m.role; L.prov.role = 'manual'; }
    if (m.unlocks) L.unlocks = [...new Set([...m.unlocks, ...L.unlocks])];
    if (m.why) L.note = m.why;
    L.conf = 1;
  }

  for (const c of cards.values()) {
    const L = c.labels;
    // снаряжение без этапа/роли/ветки — сомнительно
    if (needsLabels(c) && (!L.stage || !L.branch.length || (c.kind !== 'pet' && c.kind !== 'accessory' && !L.role.length))) L.conf = Math.min(L.conf, 0.4);
  }
  return labelsReport(cards, manualApplied);
}

/** Сводка для отчёта: сколько вещей получили каждый ярлык, откуда, и что осталось разметить вручную */
export function labelsReport(cards, manualApplied = 0) {
  const all = [...cards.values()], gear = all.filter(needsLabels);
  const pct = (n, of) => (of ? Math.round(1000 * n / of) / 10 : 0);
  const count = (list, f) => { const m = {}; for (const c of list) for (const k of [].concat(f(c) ?? [])) m[k] = (m[k] || 0) + 1; return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1])); };
  const has = {
    branch: c => c.labels.branch.length > 0,
    stage: c => !!c.labels.stage,
    role: c => c.labels.role.length > 0,
    unlocks: c => c.labels.unlocks.length > 0,
    keep: c => !!c.labels.keep,
  };
  const fields = {};
  for (const [k, f] of Object.entries(has)) {
    const a = all.filter(f), g = gear.filter(f);
    fields[k] = { n: a.length, pct: pct(a.length, all.length), gear: g.length, gearPct: pct(g.length, gear.length) };
  }
  for (const k of ['branch', 'stage', 'role']) fields[k].prov = count(all.filter(has[k]), c => c.labels.prov[k]);
  // Разметить вручную: снаряжение, где правила не справились, — сначала то, у чего вообще нет этапа
  // вещи вне обычной игры (legacy, Bingo, ещё не вышли) размечать незачем
  const todo = gear.filter(c => c.labels.conf < 0.6 && c.labels.prov.stage !== 'none')
    .sort((a, b) => (!!a.labels.stage - !!b.labels.stage) || a.kind.localeCompare(b.kind) || String(a.name).localeCompare(String(b.name)));
  return {
    total: all.length, gear: gear.length,
    fields,
    stage: count(all.filter(has.stage), c => c.labels.stage.from),
    noStage: count(all.filter(c => c.labels.prov.stage === 'none'), c => c.labels.path?.none),
    branch: count(all, c => c.labels.branch),
    role: count(all, c => c.labels.role),
    byKind: Object.fromEntries(Object.entries(count(all, c => c.kind)).map(([k, n]) => {
      const list = all.filter(c => c.kind === k);
      return [k, { n, noBranch: list.filter(c => !has.branch(c)).length, noStage: list.filter(c => !has.stage(c)).length }];
    })),
    conflicts: all.filter(c => c.labels.why?.includes('stage:conflict')).map(c => c.id).slice(0, 100),
    manual: {
      applied: manualApplied,
      todo: todo.length,
      byKind: count(todo, c => c.kind),
      missing: { stage: gear.filter(c => !c.labels.stage).length, branch: gear.filter(c => !c.labels.branch.length).length, role: gear.filter(c => c.kind !== 'pet' && c.kind !== 'accessory' && !c.labels.role.length).length },
      sample: todo.slice(0, 200).map(c => ({ id: c.id, name: String(c.name || c.id).replace(/§./g, '').replace(/%%\w+%%/g, ''), kind: c.kind, lack: [...['stage', 'branch', 'role'].filter(k => !has[k](c) && !(k === 'role' && (c.kind === 'pet' || c.kind === 'accessory'))), ...(c.labels.prov.stage === 'rarity' || c.labels.why?.includes('stage:check') ? ['stage?'] : []), ...(c.labels.why?.includes('stage:conflict') ? ['conflict'] : [])] })),
    },
  };
}
