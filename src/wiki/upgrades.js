// «Улучшить и применить» на странице вики: что можно вложить в вещь, сколько это стоит и сколько даёт —
// в процентах к урону, EHP или Fortune игрока того этапа, на котором вещь носят. По этим процентам — пометки
// «выгодно», «дорого за мало», «мелкая прибавка».
//
// Шаги и цены — из плана улучшений своих вещей (analysis/item-upgrades.js), только для «чистого» предмета без вложений.
// Действие чар — таблицы вики Hypixel SkyBlock (data/enchant-effects.json, страницы «<Чара> Enchantment»),
// звёзды, Master Star и превращение в Dungeon item у Malik — справочник (catalog/buffs.js DUNGEON_ITEM_BUFF, catalog/gear.js dungeonConversion).
// Чистые функции: цены и данные NEU приходят в ctx.

import { ru } from '../../i18n/msg.js';
import { planItemUpgrades, classify, typeFromLore, reforgeFits, toolSetKey, enchAllowed, BLACKSMITH_ROLL } from '../analysis/item-upgrades.js';
import { gemStat, GEM_STAT } from '../calc/gems.js';
import { UPGRADES as MINION_UPGRADES, FUELS as MINION_FUELS } from '../minions/index.js';
import EFFECTS from './data/enchant-effects.json' with { type: 'json' };
import { toolEnchant, fullMax, notOnTools, gearEnchant, enchantName, legacyEnchant, notExclusive, toolCrop } from '../catalog/tool-enchants.js';
import { dungeonConversion } from '../catalog/gear.js';
import { DUNGEON_ITEM_BUFF, cataItemBonus } from '../catalog/buffs.js';
import { getCatalog } from '../plan/catalog-link.js';
import { cropMilestones, cropFortunes, estimateToolFortunes, loreCropFortunes } from '../market/crop-fortune.js';
import { CROP_DATA } from '../market/crops.js';

const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'DIVINE'];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const title = s => String(s).replace(/^ultimate_/, '').split('_').map(w => w[0]?.toUpperCase() + w.slice(1)).join(' ');
const strip = s => String(s ?? '').replace(/§./g, '');

// Статы игрока, на котором считаем прибавку: примерно столько у игрока, который носит вещь этого этапа.
// Это допущение, а не чей-то профиль — карточка так и пишет («для игрока этапа …»).
export const BASE = {
  novice: { magical_power: 100, damage: 50, strength: 50, crit_damage: 100, health: 300, defense: 50, intelligence: 150, mining_fortune: 100, mining_speed: 500, farming_fortune: 100, sea_creature_chance: 5, fishing_speed: 20, foraging_fortune: 50 },
  early: { magical_power: 300, damage: 120, strength: 150, crit_damage: 200, health: 600, defense: 200, intelligence: 400, mining_fortune: 300, mining_speed: 1000, farming_fortune: 300, sea_creature_chance: 10, fishing_speed: 40, foraging_fortune: 150 },
  mid: { magical_power: 700, damage: 220, strength: 300, crit_damage: 350, health: 1200, defense: 400, intelligence: 1000, mining_fortune: 600, mining_speed: 2000, farming_fortune: 800, sea_creature_chance: 15, fishing_speed: 60, foraging_fortune: 300 },
  late: { magical_power: 1100, damage: 300, strength: 500, crit_damage: 600, health: 2000, defense: 800, intelligence: 2000, mining_fortune: 1000, mining_speed: 3500, farming_fortune: 1300, sea_creature_chance: 20, fishing_speed: 80, foraging_fortune: 500 },
  endgame: { magical_power: 1500, damage: 350, strength: 900, crit_damage: 1200, health: 3500, defense: 1500, intelligence: 4000, mining_fortune: 1500, mining_speed: 5000, farming_fortune: 1800, sea_creature_chance: 25, fishing_speed: 100, foraging_fortune: 700 },
};
const STAGE_RU = { novice: 'начала игры', early: 'ранней игры', mid: 'середины игры', late: 'поздней игры', endgame: 'Endgame' };

// Чары, которые всегда добавляют стат (последний уровень таблицы вики = максимальный уровень книгой)
const STAT_ENCH = {
  critical: 'crit_damage', protection: 'defense', growth: 'health', big_brain: 'intelligence', smarty_pants: 'intelligence', vicious: 'ferocity',
  efficiency: 'mining_speed', fortune: 'mining_fortune', harvesting: 'farming_fortune', pesterminator: 'farming_fortune', angler: 'sea_creature_chance', piscary: 'fishing_speed', sugar_rush: 'speed', true_protection: 'true_defense',
};
// Чары, которые всегда прибавляют урон оружия в процентах (аддитивный бонус к урону)
const DMG_ENCH = { sharpness: 'melee', power: 'archer' };
// Когда работают остальные чары — коротко, по-русски (на урон напрямую не влияют или только в особых случаях)
const WHEN = {
  first_strike: 'урон по первому удару', triple_strike: 'урон по первым трём ударам', giant_killer: 'урон по мобам, у которых здоровья больше, чем у тебя', titan_killer: 'урон по мобам с большой Defense',
  ender_slayer: 'урон по Ender-мобам', execute: 'урон по мобам с малым запасом здоровья', prosecute: 'урон по мобам с большим запасом здоровья', cubism: 'урон по Creeper, Slime и Magma Cube', smite: 'урон по нежити',
  bane_of_arthropods: 'урон по пауковым', dragon_hunter: 'урон по летающим мобам', thunderlord: 'молния каждым 3-м ударом', thunderbolt: 'молния по соседним мобам', impaling: 'урон по водным мобам',
  smoldering: 'урон по Infernal-мобам', tabasco: 'урон оружия без питомца-дракона', looting_new: 'Magic Find', scavenger: 'монеты за убийства', experience: 'больше опыта', vampirism: 'лечение за убийства',
  syphon: 'Vitality за удар', life_steal: 'лечение за удар', mana_steal: 'Mana за удар', venomous: 'замедляет цель', cleave: 'урон по мобам рядом', lethality: 'снижает Defense цели', fire_aspect: 'поджигает цель',
  champion: 'опыт Combat и монеты', knockback: 'отбрасывает цель', rejuvenate: 'восстановление здоровья', respite: 'восстановление здоровья вне боя', counter_strike: 'Defense после удара по тебе',
  thorns: 'возвращает урон', reflection: 'Intelligence и отражение', feather_falling: 'меньше урона от падения', depth_strider: 'быстрее в воде', respiration: 'дольше под водой', aqua_affinity: 'быстрее копать под водой',
  hecatomb: 'статы в Dungeons', transylvanian: 'лечение в Rift', pristine: 'шанс на камни лучшего качества', compact: 'Mining Wisdom и книги из руды', lapidary: 'Gemstone Fortune', paleontologist: 'находки в Glacite',
  silk_touch: 'добывает блок целиком', smelting_touch: 'плавит руду сразу', aiming: 'стрелы наводятся на драконов', infinite_quiver: 'экономит стрелы', piercing: 'стрела пробивает мобов',
  snipe: 'урон на дальней дистанции', overload: 'Crit Chance и мощные криты', flame: 'поджигает цель', toxophilite: 'Crit Chance и опыт Combat',
  ultimate_soul_eater: 'урон следующего удара от убитого моба', ultimate_legion: 'статы за каждого игрока рядом', ultimate_wise: 'меньше расход Mana', ultimate_one_for_all: 'сильно больше урона, но снимает все остальные чары',
  ultimate_chimera: 'часть статов активного питомца', ultimate_combo: 'урон за каждое убийство подряд', ultimate_swarm: 'урон за мобов рядом', ultimate_last_stand: 'Defense при малом здоровье', ultimate_no_pain_no_gain: 'опыт за полученный урон',
  ultimate_wisdom: 'Intelligence от опыта', ultimate_bank: 'меньше потерь монет при смерти', ultimate_flowstate: 'Mining Speed за серию блоков', ultimate_fatal_tempo: 'Ferocity за серию ударов',
  ultimate_inferno: 'каждый 10-й удар ловит моба в ловушку с уроном', ultimate_rend: 'урон стрелами в цели', ultimate_reiterate: 'вторая стрела и урон огнём по цели', ultimate_flash: 'быстрее клюёт', ultimate_habanero_tactics: 'урон по боссам Slayer оружием Slayer, лечение волшебными палочками',
};

// ---------- Метрики: сила вещи для роли ----------

/** Урон удара (формула Hypixel): (5 + Damage) × (1 + Strength/100) × (1 + Crit Damage/100) × (1 + бонус/100) */
const meleeDmg = s => (5 + (s.damage || 0)) * (1 + (s.strength || 0) / 100) * (1 + (s.crit_damage || 0) / 100) * (1 + (s.add || 0) / 100);
/** Урон способности растёт от Intelligence и Ability Damage */
const mageDmg = s => (1 + (s.intelligence || 0) / 100) * (1 + (s.ability_damage || 0) / 100);
/** Эффективное здоровье: Health × (1 + Defense/100) */
const ehp = s => (s.health || 0) * (1 + (s.defense || 0) / 100);

/** Какая метрика у вещи: { key, label, value(stats) } */
export function metricFor(cls) {
  const kind = cls.kind, role = cls.role;
  if (kind === 'accessory') return { key: 'mp', label: 'Accessory Power', value: s => s.magical_power || 0 };
  if (role === 'mining') return { key: 'mining', label: 'Mining Fortune', value: s => (s.mining_fortune || 0) + 0.3 * (s.mining_speed || 0) / 10 };
  if (role === 'farming') return { key: 'farming', label: 'Farming Fortune', value: s => s.farming_fortune || 0 };
  if (role === 'fishing') return { key: 'fishing', label: 'Sea Creature Chance', value: s => (s.sea_creature_chance || 0) * 10 + (s.fishing_speed || 0) };
  if (role === 'foraging') return { key: 'foraging', label: 'Foraging Fortune', value: s => s.foraging_fortune || 0 };
  if (role === 'mage') return { key: 'mage', label: 'урон способностей', value: mageDmg };
  if (role === 'tank') return { key: 'ehp', label: 'EHP', value: ehp };
  // броня и снаряжение бойца: урон и половина веса EHP (вещь защищает тоже)
  if (kind === 'armor' || kind === 'equipment') return { key: 'melee+ehp', label: 'урон и EHP', value: s => meleeDmg(s), value2: ehp };
  return { key: 'melee', label: 'урон', value: meleeDmg };
}

const addStats = (a, b, k = 1) => { const o = { ...a }; for (const [s, v] of Object.entries(b || {})) o[s] = (o[s] || 0) + v * k; return o; };

/** Прибавка в процентах: { pct, pct2 } (pct2 — EHP у брони бойца) */
function gainPct(metric, base, delta) {
  if (!delta || !Object.keys(delta).length) return null;
  const after = addStats(base, delta);
  const v0 = metric.value(base), v1 = metric.value(after);
  const pct = v0 > 0 ? (v1 / v0 - 1) * 100 : 0;
  const pct2 = metric.value2 ? ((metric.value2(after) / (metric.value2(base) || 1)) - 1) * 100 : null;
  // единая оценка для сравнения шагов брони бойца: урон + половина EHP
  const score = pct + (pct2 != null ? pct2 * 0.5 : 0);
  return { pct: round(pct), pct2: pct2 != null ? round(pct2) : null, score: round(score) };
}
const round = x => Math.round(x * 100) / 100;

// ---------- Что даёт шаг (прибавка статов) ----------

const STAT_KEY = { Damage: 'damage', Strength: 'strength', 'Crit Damage': 'crit_damage', 'Crit Chance': 'crit_chance', Health: 'health', Defense: 'defense', Intelligence: 'intelligence', 'True Defense': 'true_defense',
  Ferocity: 'ferocity', 'Mining Fortune': 'mining_fortune', 'Mining Speed': 'mining_speed', 'Farming Fortune': 'farming_fortune', 'Foraging Fortune': 'foraging_fortune', 'Sea Creature Chance': 'sea_creature_chance',
  'Fishing Speed': 'fishing_speed', Pristine: 'pristine', 'Ability Damage': 'ability_damage', Speed: 'speed' };
const statsFromPage = page => Object.fromEntries((page?.stats || []).map(s => [String(s.key).replace(/^critical_/, 'crit_'), Number(s.value) || 0]));
/** «+600 Mining Speed», «+100 Mining Fortune» из лора детали */
function loreStats(lore = []) {
  const out = {};
  for (const l of lore) for (const m of strip(l).matchAll(/\+(\d[\d,]*(?:\.\d+)?)%?\s*[^A-Za-z\d\s]?\s*(Mining Speed|Mining Fortune|Farming Fortune|Strength|Health|Defense|Intelligence|Crit Damage|Foraging Fortune)/g)) {
    const k = STAT_KEY[m[2]]; if (k && out[k] == null) out[k] = Number(m[1].replace(/,/g, ''));
  }
  return out;
}
const fmtStats = d => Object.entries(d).filter(([k, v]) => v && (Object.values(STAT_KEY).includes(k) || k === 'magical_power')).map(([k, v]) => `${v < 0 ? '−' : '+'}${String(Math.abs(Math.round(v * 10) / 10)).replace('.', ',')}${k === 'crit_damage' || k === 'crit_chance' ? '%' : ''} ${(k === 'magical_power' ? 'Accessory Power' : Object.keys(STAT_KEY).find(n => STAT_KEY[n] === k) || k)}`).join(', ');

/** Лучшие статы реформы на редкости (для Recombobulator и Reforge) */
function reforgeStats(it, cls, ctx, rarity, metric, base) {
  let best = null;
  for (const [stone, r] of Object.entries(ctx.constants?.reforgestones || {})) {
    if (!reforgeFits(r, it, cls) || (r.requiredRarities && !r.requiredRarities.includes(rarity))) continue;
    const st = r.reforgeStats?.[rarity]; if (!st) continue;
    const g = gainPct(metric, base, st);
    const sp = ctx.priceOf(stone) || 0, apply = r.reforgeCosts?.[rarity] || 0;
    if (g && (!best || g.score > best.g.score)) best = { stone, name: r.reforgeName, stats: st, g, cost: sp ? sp + apply : null, how: ru`${strip(ctx.getItem(stone)?.name || stone)} + ${apply.toLocaleString('ru-RU')} монет у Anvil или The Hex` };
  }
  // реформы кузнеца (случайный ролл по 500 монет, все подходящие равновероятны — вики «Reforging»): в среднем столько попыток, сколько их всего
  const basic = Object.values(ctx.constants?.reforges || {}).filter(r => reforgeFits(r, it, cls));
  for (const r of basic) {
    const st = r.reforgeStats?.[rarity]; if (!st) continue;
    const g = gainPct(metric, base, st);
    if (g && (!best || g.score > best.g.score)) best = { stone: null, name: r.reforgeName, stats: st, g, cost: BLACKSMITH_ROLL * basic.length, how: ru`у Blacksmith, случайный ролл по ${BLACKSMITH_ROLL} монет: в среднем ${basic.length} попыток` };
  }
  return best;
}

/** Прибавка статов каждого шага плана (null — шаг не меняет статы метрики: по ситуации или для удобства) */
function stepDelta(s, ctx, it, cls, page) {
  const item = statsFromPage(page);
  const isWeapon = cls.kind === 'weapon';
  const m = /×(\d+)/.exec(s.title); const n = m ? Number(m[1]) : 1;
  if (s.key === 'hpb') return isWeapon ? { damage: 2 * n, strength: 2 * n } : { health: 4 * n, defense: 2 * n };
  if (s.key === 'fpb') return isWeapon ? { damage: 2 * n, strength: 2 * n } : { health: 4 * n, defense: 2 * n };
  if (s.key === 'aow') return { strength: 5 };
  if (s.key === 'aop') return { health: 40 };
  if (s.key === 'ffd') return { farming_fortune: n };
  if (s.key === 'polarvoid') return { mining_speed: 10 * n, mining_fortune: 5 };
  if (s.key === 'divan_coating') return { mining_speed: 500 };
  if (/^drill:/.test(s.key)) return loreStats(ctx.getItem(s.parts?.[0]?.id)?.lore);
  if (s.key === 'stars') { const k = (dungeonItem(it) ? DUNGEON_ITEM_BUFF.star : DUNGEON_ITEM_BUFF.starOther) / 100; const stars = Number(/\((\d+)\)/.exec(s.title)?.[1] || 5); return scale(without(item, DUNGEON_ITEM_BUFF.noStars), k * stars); }
  if (/^mstar:/.test(s.key)) return scale(without(item, DUNGEON_ITEM_BUFF.noStars), DUNGEON_ITEM_BUFF.masterStar / 100);
  if (s.key === 'dungeonize') return scale(without(item, DUNGEON_ITEM_BUFF.noCata), cataItemBonus(dungeonizeLevel(it, ctx)) / 100);
  if (/^gem:/.test(s.key)) {
    const g = /Perfect ([A-Z][a-z]+)/.exec(s.title)?.[1]?.toUpperCase();
    const v = g && gemStat(g, 'PERFECT', it.rarity, it.id); const k = g && STAT_KEY[GEM_STAT[g]];
    return k && v ? { [k]: v } : null;
  }
  if (/^ench:/.test(s.key)) {
    const e = s.key.slice(5), vals = EFFECTS[e]?.values;
    if (!vals?.length) return null;
    // уровень — из названия шага («Efficiency V»): у некоторых чар таблица вики длиннее книжного максимума
    const lvl = ROMAN.indexOf(String(s.title || '').split(' ').pop());
    const v = vals[Math.min(lvl > 0 ? lvl : vals.length, vals.length) - 1];
    if (v == null) return null;
    if (STAT_ENCH[e]) return { [STAT_ENCH[e]]: v };
    if (DMG_ENCH[e] && (cls.role === DMG_ENCH[e] || (DMG_ENCH[e] === 'melee' && isWeapon))) return { add: v };
    return null;
  }
  return null;
}
const scale = (o, k) => Object.fromEntries(Object.entries(o).map(([a, v]) => [a, v * k]));
const without = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
/** Уровень Catacombs, для которого считаем превращение в Dungeon item: игрока, но не ниже того, с которого превращённую вещь берут в Dungeons */
const dungeonizeLevel = (it, ctx) => Math.max(ctx.cata || 0, dungeonConversion(it.id, getCatalog())?.cata || 0);
const dungeonItem = it => typeFromLore(it.lore).dungeon;

/** Пояснение шага по-русски: что даёт (статы и проценты) или когда работает */
function stepText(s, delta, g, metric, it, ctx) {
  if (s.key === 'dungeonize') { const lvl = dungeonizeLevel(it, ctx); return ru`${fmtStats(delta)} в Dungeons${lvl ? ru` на Catacombs ${lvl}` : ''}, и звезда там даёт +${DUNGEON_ITEM_BUFF.star}% вместо +${DUNGEON_ITEM_BUFF.starOther}%`; }
  if (s.key.startsWith('scroll:')) return s.key === 'scroll:IMPLOSION_SCROLL' ? 'основной урон способности Wither Impact' : 'нужен для способности Wither Impact';
  if (s.key === 'stars') return delta ? (it && dungeonItem(it) ? ru`${fmtStats(delta)} в Dungeons` : fmtStats(delta)) : 'больше статов';
  if (s.key.startsWith('mstar:')) return delta ? ru`${fmtStats(delta)} в Master Mode` : 'больше статов в Master Mode';
  if (/^drill:(engine|tank)$/.test(s.key)) {
    const lore = (s.lore || []).map(strip);
    const extra = lore.filter(l => /Fuel Capacity|Cooldown/.test(l)).map(l => l.replace(/^(\S+) Max Fuel Capacity$/, '$1 топлива').replace(/^(-?\d+%) Pickaxe Ability Cooldown$/, '$1 к перезарядке Pickaxe Ability'));
    const hotm = lore.map(l => /Heart of the Mountain Tier (\d+)/.exec(l)?.[1]).find(Boolean);
    return [delta && Object.keys(delta).length ? fmtStats(delta) : '', ...extra, hotm ? ru`нужен HotM ${hotm}` : ''].filter(Boolean).join(' · ');
  }
  if (s.key === 'drill:module') return 'Blue Cheese: +1 уровень всем открытым перкам HotM. Другой вариант — Sunny Side: +50 Mining Fortune, топливо ×4';
  if (s.key.startsWith('ench:') && !delta) return WHEN[s.key.slice(5)] ? ru`по ситуации: ${WHEN[s.key.slice(5)]}` : s.why || 'особый эффект, на статы не влияет';
  if (delta && delta.add) return ru`+${delta.add}% к урону оружия`;
  if (delta && Object.keys(delta).length) return fmtStats(delta);
  return s.why || s.note || '';
}

// ---------- Пометки ----------

/** Цена за +1% силы, сравнение с серединой по вещи: выгодно / дорого за мало / мелкая прибавка */
export function markSteps(steps) {
  const priced = steps.filter(s => s.cost > 0 && s.gain?.score > 0).map(s => s.cost / s.gain.score).sort((a, b) => a - b);
  const med = priced.length ? priced[Math.floor(priced.length / 2)] : 0;
  for (const s of steps) {
    s.perPct = s.cost > 0 && s.gain?.score > 0 ? Math.round(s.cost / s.gain.score) : null;
    if (s.essential) { s.mark = 'core'; continue; }
    if (s.perPct == null || !med) { s.mark = s.gain == null && s.situational ? 'situational' : null; continue; }
    s.mark = s.gain.score < 0.3 ? 'small' : s.perPct <= med * 0.5 ? 'good' : s.perPct >= med * 2.5 ? 'bad' : null;
  }
  return steps;
}

// ---------- Сборка ----------

const GROUP = { stars: 'stars', enchant: 'enchant', gems: 'gems', books: 'books', attributes: 'other' };
function groupOf(s) {
  if (s.key === 'reforge') return 'reforge';
  if (s.key === 'recomb') return 'books';
  if (s.key.startsWith('scroll:')) return 'scrolls';
  if (/^drill:|^polarvoid$|^divan_coating$|^tuner$|^ethermerge$/.test(s.key)) return 'parts';
  if (s.key.startsWith('pet:')) return 'pet';
  return GROUP[s.group] || 'other';
}

/**
 * Улучшения вещи для вики. page — itemPage (stats, stage, rarity, role, kind), ctx — { constants, getItem, priceOf }.
 * own — экземпляр игрока (normalizeItem): тогда шаги и чары считаются от того, что уже вложено в его вещь
 * (стоящие чары, реформа, камни, Recombobulator, Farming for Dummies), а не от «чистого» предмета.
 * member — профиль игрока: проценты у фермерской вещи — к его Farming Fortune (ownBase); без него — к типичному игроку этапа.
 * @returns {null | { kind, role, metric, basis, steps, ench, reforges, own?, pet?, minion? }}
 */
export function wikiUpgrades(page, ctx, { own = null, member: player = null } = {}) {
  if (!page?.id) return null;
  if (page.kind === 'minion') return minionUpgrades(page, ctx);
  if (page.kind === 'pet') return petUpgrades(page, ctx);
  const neu = ctx.getItem(page.id);
  const rarity = page.rarity || neu?.rarity;
  if (!neu || !RARITIES.includes(rarity)) return null;
  const it = own?.id === page.id
    ? { ...own, rarity: own.rarity || rarity, enchants: own.enchants || {}, upgrades: own.upgrades || [] }
    : { id: page.id, rarity, lore: neu.lore || [], name: page.name, enchants: {}, upgrades: [] };
  const mine = it !== null && own?.id === page.id;
  // Роль — от самой вещи (сет Necron — ближний бой), а не от класса игрока
  const roleClass = { melee: 'berserk', archer: 'archer', mage: 'mage', tank: 'tank', healer: 'healer' }[(page.role || [])[0]] || 'berserk';
  // этажи и режим профиля игрока — для замка мастер-звёзд (работают только в Master Mode, на Stranded данжей нет); без профиля их нет
  const pd = player?.dungeons;
  const member = { dungeons: { catacombs: { level: 0 }, selectedClass: roleClass, ...(pd ? { floors: pd.floors || {}, masterFloors: pd.masterFloors || {} } : {}) }, ...(player?.gameMode ? { gameMode: player.gameMode } : {}) };
  const cls = classify(it, neu, member);
  if (!['weapon', 'armor', 'equipment', 'tool', 'accessory', 'deployable'].includes(cls.kind)) return null;
  ctx = { ...ctx, cata: pd?.catacombs?.level || 0 };
  const plan = planItemUpgrades(it, { ...ctx, member, sellOf: ctx.priceOf, petPriceOf: () => 0 });
  const metric = metricFor(cls);
  const stage = BASE[page.stage] ? page.stage : 'mid';
  const itemStats = statsFromPage(page);
  // у оружия урон — свой, у брони — типичный для этапа; статы вещи уже в профиле игрока
  const myBase = mine && player && metric.key === 'farming' ? ownBase(it, player, cropMilestones(player, CROP_DATA, ctx.constants?.garden?.crop_milestones)) : null;
  const base = { ...addStats(BASE[stage], itemStats), ...(myBase || {}) };
  if (cls.kind === 'weapon') base.damage = itemStats.damage || BASE[stage].damage;
  const rar = it.rarity || rarity;

  const bestRef = reforgeStats(it, cls, ctx, rar, metric, base);
  // своя реформа уже даёт статы: прибавка — разница с лучшей, а если своя не хуже — шага нет
  const curRef = mine && it.reforge ? reforgeByName(it.reforge, ctx, rar) : null;
  const refDelta = bestRef ? (curRef ? diffStats(bestRef.stats, curRef.stats) : bestRef.stats) : null;
  const refWorse = !!(curRef && bestRef && (gainPct(metric, base, refDelta)?.score || 0) <= 0);
  const steps = plan.todo.filter(s => s.key !== 'stats_book' && !(s.key === 'reforge' && (refWorse || (curRef && bestRef && curRef.name === bestRef.name)))).map(s => {
    // у своей реформы бывает особый бонус (Blessed: шанс зачарованной формы урожая) — в процентах он не считается, говорим об этом
    if (s.key === 'reforge' && bestRef) s = { ...s, title: `Reforge ${bestRef.name}`, cost: bestRef.cost, why: bestRef.how };
    const delta = s.key === 'reforge' ? refDelta
      : s.key === 'recomb' ? recombDelta(it, cls, ctx, rar, metric, base) : stepDelta(s, ctx, it, cls, page);
    const g = delta ? gainPct(metric, base, delta) : null;
    const gain = g && g.score > 0 ? g : null;
    if (/^drill:/.test(s.key)) s = { ...s, lore: ctx.getItem(s.parts?.[0]?.id)?.lore || [] };
    const nx = nameOf(s);
    return {
      key: s.key, group: groupOf(s), title: s.title, name: nx.name, x: nx.x, count: nx.count, itemId: s.parts?.[0]?.id || null, cost: s.cost ?? null, locked: s.locked || null,
      gain, stats: delta && !delta.add ? delta : null,
      text: s.key === 'reforge' && curRef?.ability ? ru`${stepText(s, delta, g, metric, it, ctx)} · у твоей ${curRef.name} свой бонус, в процентах он не учтён` : stepText(s, delta, g, metric, it, ctx),
      essential: /^scroll:|^drill:(engine|tank)$/.test(s.key), situational: !gain && /^по ситуации/.test(stepText(s, delta, g, metric, it, ctx)),
      how: s.key === 'reforge' ? s.why : null,
    };
  });
  markSteps(steps);
  steps.sort((a, b) => Number(!!a.locked) - Number(!!b.locked) || rank(b) - rank(a));

  return {
    id: page.id, kind: cls.kind, role: cls.role, type: cls.type, stage, rarity: rar,
    metric: { key: metric.key, label: metric.label },
    basis: mine && myBase ? ownBasisText(metric, base) : basisText(stage, metric, base, cls),
    steps,
    ench: markSteps(enchList(it, cls, plan, ctx, metric, base, mine)),
    reforges: cls.kind === 'accessory' ? [] : reforgeList(it, cls, ctx, rar, metric, base, mine ? curRef : null),
    ...(mine ? { own: true } : {}),
  };
}
const PART_RU = { engine: 'Двигатель', tank: 'Бак', module: 'Модуль' };
/** Название как в игре и подпись (количество, слот): «Master Star» + «★6», «Perfect Jasper» + «слот Combat», «Hot Potato Book» + ×10 */
function nameOf(s) {
  const t = s.title;
  const cnt = Number(/×(\d+)/.exec(t)?.[1] || 1);
  if (s.key.startsWith('mstar:')) return { name: 'Master Star', x: `★${Number(s.key.slice(6)) + 5}`, count: 1 };
  if (s.key === 'dungeonize') return { name: 'Dungeon item', x: ru`у Malik`, count: 1 };
  if (s.key === 'stars') { const n = Number(/\((\d+)\)/.exec(t)?.[1] || 5); return { name: 'Звёзды', x: `★1–★${n}`, count: 1 }; }
  if (s.key.startsWith('gem:')) { const g = /Perfect ([A-Z][a-z]+)/.exec(t)?.[1] || ''; const slot = /в (\S+) слот|в слот (\S+)/.exec(t); return { name: `Perfect ${g}`, x: ru`слот ${(slot?.[1] || slot?.[2] || '').replace(/:$/, '')}`.trim(), count: 1 }; }
  if (s.key.startsWith('drill:')) return { name: t.replace(/^.*?: /, ''), x: PART_RU[s.key.slice(6)] || '', count: 1 };
  if (s.key.startsWith('scroll:')) return { name: `${t.replace(/^Свиток /, '')} Scroll`, x: '', count: 1 };
  if (s.key === 'recomb') return { name: 'Recombobulator 3000', x: '', count: 1 };
  return { name: t.replace(/ ×\d+$/, '').replace(/ \(.*\)$/, ''), x: cnt > 1 ? `×${cnt}` : '', count: cnt };
}

// Порядок «Выгодное»: прибавка за монету; без цены — после, по прибавке
const rank = s => (s.gain ? s.gain.score / (1 + (s.cost || 5e7) / 1e6) : s.essential ? 0.5 : 0);

const MP_BY_RARITY = { COMMON: 3, UNCOMMON: 5, RARE: 8, EPIC: 12, LEGENDARY: 16, MYTHIC: 22, DIVINE: 22 };
function recombDelta(it, cls, ctx, rarity, metric, base) {
  const next = RARITIES[RARITIES.indexOf(rarity) + 1];
  if (!next) return null;
  if (cls.kind === 'accessory') return { magical_power: (MP_BY_RARITY[next] || 0) - (MP_BY_RARITY[rarity] || 0) };
  const a = reforgeStats(it, cls, ctx, rarity, metric, base), b = reforgeStats(it, cls, ctx, next, metric, base);
  if (!b) return null;
  const d = { ...b.stats };
  for (const [k, v] of Object.entries(a?.stats || {})) d[k] = (d[k] || 0) - v;
  return d;
}

/**
 * Статы игрока для процентов у его вещи (пока — Farming): Fortune культуры этого инструмента
 * (общий + инструмент + Crop Upgrade, market/crop-fortune.js), у остальных фермерских вещей — общий Farming Fortune.
 * null — посчитать не из чего: тогда проценты от типичного игрока этапа.
 */
export function ownBase(it, member, milestones = {}) {
  if (!it?.id || !member) return null;
  const est = estimateToolFortunes(it, milestones);
  const crops = Object.keys(loreCropFortunes(it)).length ? Object.keys(loreCropFortunes(it)) : Object.keys(est?.crops || {});
  if (!crops.length && !toolCrop(it.id)) {
    const f = cropFortunes(member, []);
    return f.general.total > 0 ? { farming_fortune: f.general.total } : null;
  }
  const f = cropFortunes(member, crops, { milestones });
  const best = Math.max(0, ...crops.map(c => f.crops[c]?.total || 0));
  return best > 0 ? { farming_fortune: best } : null;
}

/** Реформа по названию на вещи (ExtraAttributes.modifier): { name, stats } на этой редкости */
function reforgeByName(mod, ctx, rarity) {
  const k = String(mod || '').toLowerCase().replace(/[^a-z]/g, '');
  for (const r of [...Object.values(ctx.constants?.reforgestones || {}), ...Object.values(ctx.constants?.reforges || {})]) {
    const names = [r.nbtModifier, r.reforgeName].map(x => String(x || '').toLowerCase().replace(/[^a-z]/g, ''));
    if (names.includes(k)) {
      const ab = typeof r.reforgeAbility === 'object' ? r.reforgeAbility?.[rarity] : r.reforgeAbility;
      return { name: r.reforgeName, stats: r.reforgeStats?.[rarity] || {}, ability: !!strip(ab || '').trim() };
    }
  }
  return null;
}
const diffStats = (a, b) => { const d = { ...a }; for (const [k, v] of Object.entries(b || {})) d[k] = (d[k] || 0) - v; return d; };

/** Пояснение процентов от статов самого игрока */
function ownBasisText(metric, base) {
  const keys = metric.key === 'farming' ? ['farming_fortune'] : metric.key === 'mining' ? ['mining_fortune', 'mining_speed'] : metric.key === 'foraging' ? ['foraging_fortune'] : [];
  const txt = fmtStats(Object.fromEntries(keys.map(k => [k, Math.round(base[k] || 0)]))).replace(/\+/g, '');
  return txt ? ru`Проценты — к твоему ${metric.label}: около ${txt}.` : ru`Проценты — к твоим статам.`;
}

function basisText(stage, metric, base, cls) {
  const pick = metric.key === 'mining' ? ['mining_fortune', 'mining_speed'] : metric.key === 'farming' ? ['farming_fortune'] : metric.key === 'fishing' ? ['sea_creature_chance', 'fishing_speed']
    : metric.key === 'mp' ? ['magical_power'] : metric.key === 'mage' ? ['intelligence'] : metric.key === 'ehp' ? ['health', 'defense'] : metric.key === 'foraging' ? ['foraging_fortune']
      : cls.kind === 'weapon' ? ['strength', 'crit_damage'] : ['strength', 'crit_damage', 'health', 'defense'];
  return ru`Проценты — к ${metric.label === 'урон и EHP' ? 'урону и EHP' : metric.label === 'урон' ? 'урону удара' : metric.label} игрока ${STAGE_RU[stage]}: около ${fmtStats(Object.fromEntries(pick.map(k => [k, Math.round(base[k] || 0)]))).replace(/\+/g, '')}.`;
}

/** Все чары, что можно поставить: максимальный уровень, с чем не ставится, цена, прибавка */
function enchList(it, cls, plan, ctx, metric, base, mine = false) {
  const have = mine ? Object.fromEntries(Object.entries(it.enchants || {}).map(([k, v]) => [k.toLowerCase(), Number(v) || 0])) : {};
  const E = ctx.constants?.enchants; if (!E) return [];
  const xp = Object.fromEntries(Object.entries(E.enchants_xp_cost || {}).map(([k, v]) => [k.toLowerCase(), v]));
  const pools = (E.enchant_pools || []).map(p => p.map(s => s.toLowerCase()));
  const meta = new Map([...plan.todo, ...(plan.done || [])].filter(s => s.group === 'enchant').map(s => [s.key.slice(5), s]));
  const LEVELED = { champion: 10, expertise: 10, compact: 10, cultivating: 10, hecatomb: 10, toxophilite: 10 };
  // Чары из плана (у инструментов — из справочника: Turbo своей культуры, Harvesting VI) — даже если NEU не числит их за этим типом
  // Убранные из игры (Divine Gift, Chance, Looting (Legacy)) не показываем: справочник, gear-enchant-facts.json → legacy
  const names = [...new Set([...enchAllowed(cls, E), ...[...meta.keys()].filter(k => !k.includes(':')), ...Object.keys(have)])]
    .filter(e => (cls.kind !== 'tool' || !notOnTools(e)) && !legacyEnchant(e));
  return names.map(e => {
    const tf = cls.kind === 'tool' ? toolEnchant(e, toolSetKey(cls)) : gearEnchant(e);
    const max = (tf && fullMax(tf)) || LEVELED[e] || meta.get(e) && Number(ROMAN.indexOf(meta.get(e).target)) || xp[e]?.length || xp[e.replace(/^ultimate_/, '')]?.length || 1;
    const conf = [...new Set(pools.filter(p => p.includes(e) && !(p.length === 2 && p.includes('ultimate_one_for_all') && e !== 'ultimate_one_for_all')).flat().filter(o => o !== e && !o.startsWith('ultimate_') && !notExclusive(e, o) && !legacyEnchant(o)))];
    const step = meta.get(e);
    const cur = have[e] || 0, done = cur >= max;
    // Книга уже на максимуме, выше — Endcap Upgrade (Turbo Gourd…): цена — сумма оставшихся шагов, без цены хоть одного — «нет цены»
    const caps = [...meta.entries()].filter(([k]) => k.startsWith(`${e}:`) && Number(k.split(':')[1]) > cur).map(([, s]) => s.cost);
    const cost = done ? 0 : step?.done && caps.length ? (caps.every(c => c > 0) ? caps.reduce((a, b) => a + b, 0) : null) : step?.cost ?? (ctx.priceOf(`ENCHANTMENT_${e.toUpperCase()}_${max}`) || null);
    const full = stepDelta({ key: `ench:${e}`, title: `x ${ROMAN[max] || ''}` }, ctx, it, cls, null);
    // уже стоит ниже максимума — прибавка только до максимума
    const now = cur ? stepDelta({ key: `ench:${e}`, title: `x ${ROMAN[cur] || ''}` }, ctx, it, cls, null) : null;
    const delta = done ? null : full && now && !full.add ? diffStats(full, now) : full;
    const g = delta ? gainPct(metric, base, delta) : null;
    return {
      id: e, name: `${e.startsWith('ultimate_') ? 'Ultimate ' : ''}${enchantName(e)}`, max: ROMAN[max] || String(max), ultimate: e.startsWith('ultimate_'), conflicts: conf.map(enchantName),
      common: !!step, cost, gain: g && g.score > 0 ? g : null, situational: !done && !(g && g.score > 0) && !!WHEN[e], text: delta?.add ? ru`+${delta.add}% к урону оружия` : delta ? fmtStats(delta) : WHEN[e] ? ru`по ситуации: ${WHEN[e]}` : '',
      ...(cur ? { have: ROMAN[cur] || String(cur) } : {}), ...(done ? { done: true } : {}),
    };
  }).sort((a, b) => Number(!!a.done) - Number(!!b.done) || Number(b.common) - Number(a.common) || Number(b.ultimate) - Number(a.ultimate) || (b.gain?.score || 0) - (a.gain?.score || 0));
}

/** Камни реформы для этого типа: статы на этой редкости, цена камня и работы, прибавка */
function reforgeList(it, cls, ctx, rarity, metric, base, cur = null) {
  const out = [];
  for (const [stone, r] of Object.entries(ctx.constants?.reforgestones || {})) {
    if (!reforgeFits(r, it, cls) || (r.requiredRarities && !r.requiredRarities.includes(rarity))) continue;
    const st = r.reforgeStats?.[rarity]; if (!st) continue;
    const g = gainPct(metric, base, st);
    const sp = ctx.priceOf(stone) || 0, apply = r.reforgeCosts?.[rarity] || 0;
    const isCur = cur?.name === r.reforgeName;
    // своя реформа: прибавка остальных — относительно неё
    const gg = cur && !isCur ? gainPct(metric, base, diffStats(st, cur.stats)) : isCur ? null : g;
    out.push({ name: r.reforgeName, stone, stoneName: strip(ctx.getItem(stone)?.name || title(stone.toLowerCase())), stats: st, apply, cost: isCur ? 0 : sp ? sp + apply : null, gain: gg && gg.score > 0 ? gg : null, ...(isCur ? { current: true } : {}),
      ability: abilityRu(strip(typeof r.reforgeAbility === 'object' ? r.reforgeAbility?.[rarity] : r.reforgeAbility || '')) });
  }
  out.sort((a, b) => (b.gain?.score || 0) - (a.gain?.score || 0));
  if (out[0]?.gain) out[0].best = true;
  markSteps(out);
  return out;
}
function abilityRu(a) {
  a = a.replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ');
  let m = /\+(\d+)\s*(\w[\w ]*?) per Catacombs/i.exec(a);
  if (m) return ru`ещё +${m[1]} ${m[2].trim()} за каждый уровень Catacombs`;
  m = /all Combat Stats by \+?(\d+)%/i.exec(a);
  if (m) return ru`+${m[1]}% ко всем боевым статам`;
  return '';
}

// ---------- Питомцы и миньоны ----------

// Предметы питомцу, которые подходят любому питомцу (вики «Pet Items»): эффект берём из лора NEU
const PET_ITEMS = ['PET_ITEM_TIER_BOOST', 'MINOS_RELIC', 'PET_ITEM_TEXTBOOK', 'PET_ITEM_LUCKY_CLOVER', 'PET_ITEM_EXP_SHARE', 'CROCHET_TIGER_PLUSHIE', 'ANTIQUE_REMEDIES', 'PET_ITEM_SHARPENED_CLAWS_UNCOMMON',
  'PET_ITEM_HARDENED_SCALES_UNCOMMON', 'PET_ITEM_BIG_TEETH_COMMON', 'DWARF_TURTLE_SHELVES', 'PET_ITEM_SPOOKY_CUPCAKE'];
/** Эффект предмета питомцу по-русски из лора NEU: «+30 Strength и +20 Speed», «+100% к Intelligence питомца» */
function petEffect(lore) {
  const txt = lore.map(strip).join(' ').replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ');
  let m = /Boosts the rarity of your pet by 1/i.exec(txt);
  if (m) return 'редкость питомца на ступень выше';
  m = /Increases all pet stats by ([\d.]+)%/i.exec(txt);
  if (m) return ru`+${m[1]}% ко всем статам питомца`;
  m = /Increases the pet's (\w[\w ]*?) by ([\d.]+)%/i.exec(txt);
  if (m) return ru`+${m[2]}% к ${m[1].trim()} питомца`;
  m = /gains \+([\d.]+)% Exp Share/i.exec(txt);
  if (m) return ru`питомец получает +${m[1]}% Exp Share`;
  const g = [...txt.matchAll(/\+([\d.]+)(%?) ([A-Z][\w]*(?: [A-Z][\w]*)*)/g)].map(x => `+${x[1]}${x[2]} ${x[3]}`);
  return g.slice(0, 3).join(', ');
}
function petUpgrades(page, ctx) {
  const items = PET_ITEMS.map(id => ({ id, it: ctx.getItem(id) })).filter(x => x.it).map(({ id, it }) => {
    const eff = petEffect(it.lore || []);
    return { key: `petitem:${id}`, group: 'pet', title: strip(it.name), cost: ctx.priceOf(id) || null, gain: null, text: eff, situational: true, itemId: id };
  });
  const tb = ctx.priceOf('PET_ITEM_TIER_BOOST') || null;
  const steps = [];
  if (RARITIES.indexOf(page.rarity) < 4) steps.push({ key: 'pet:tier', group: 'pet', title: 'Редкость выше', cost: tb, gain: null, text: 'у Kat в Hub (монеты и материалы, несколько дней) или предметом Tier Boost', situational: false, itemId: 'PET_ITEM_TIER_BOOST' });
  return { id: page.id, kind: 'pet', steps: [...steps, ...items], ench: [], reforges: [], basis: null, metric: null };
}
function minionUpgrades(page, ctx) {
  const pct = t => Number(/\+(\d+)%/.exec(t)?.[1] || 0);
  const steps = [...MINION_FUELS.map(([id, t]) => ({ id, t, g: 'fuel' })), ...MINION_UPGRADES.map(([id, t]) => ({ id, t, g: 'upgrade' }))].map(({ id, t, g }) => {
    const p = pct(t), forever = /навсегда/.test(t), cost = ctx.priceOf(id) || null;
    return { key: `minion:${id}`, group: g, title: strip(ctx.getItem(id)?.name || title(id.toLowerCase())), cost, text: t, itemId: id,
      gain: p ? { pct: p, pct2: null, score: forever || g === 'upgrade' ? p : 0 } : null, situational: !p };
  });
  markSteps(steps.filter(s => s.group === 'fuel' || s.gain));
  return { id: page.id, kind: 'minion', steps, ench: [], reforges: [], basis: 'Проценты — к скорости работы миньона. Временное топливо (на часы) в пометках не сравнивается.', metric: { key: 'speed', label: 'скорость миньона' } };
}

/** Сет брони: шаги четырёх кусков вместе (цена и прибавка складываются; одинаковые шаги — одной строкой ×N) */
export function mergeSet(list) {
  const by = new Map();
  for (const u of list.filter(Boolean)) for (const s of u.steps) {
    const o = by.get(s.key);
    if (!o) { by.set(s.key, { ...s, n: 1, gain: s.gain ? { ...s.gain } : null }); continue; }
    o.n++; if (s.cost != null) o.cost = (o.cost || 0) + s.cost;
    if (s.gain) { o.gain = o.gain || { pct: 0, pct2: 0, score: 0 }; for (const k of ['pct', 'pct2', 'score']) o.gain[k] = round((o.gain[k] || 0) + (s.gain[k] || 0)); }
  }
  const steps = markSteps([...by.values()]);
  steps.sort((a, b) => Number(!!a.locked) - Number(!!b.locked) || rank(b) - rank(a));
  return steps;
}
