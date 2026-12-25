// Чек-лист улучшений СВОЕГО предмета: что уже вложено, чего не хватает до «максимума», сколько это стоит
// и в каком порядке брать (сначала самое выгодное: больше пользы за меньшие деньги).
//
// Модуль чистый: все данные приходят через ctx, поэтому его легко тестировать без сервера.
//   ctx.constants    — neu.constants (enchants, reforgestones, reforges, essencecosts, gemstonecosts, misc)
//   ctx.getItem(id)  — предмет из базы NEU ({ id, name, rarity, type, lore })
//   ctx.priceOf(id)  — цена ПОКУПКИ (Bazaar Instant Buy / lowest BIN), 0 если неизвестна
//   ctx.sellOf(id)   — цена продажи (своя старая версия при апгрейде); по умолчанию priceOf
//   ctx.petPriceOf(id, maxed)
//   ctx.member       — разобранный профиль (класс данжей, уровень Catacombs)
//
// Что считается «максимумом» — мета-сборка, а не абсолютно всё возможное: например, на меч не советуем
// Knockback, а из взаимоисключающих чар (Sharpness / Smite / Bane) берём ту, что уже стоит, иначе основную.

import { toolEnchant, toolEnchantSet, toolCrop, isTurbo, gearEnchant, gearEnchantSet, legacyEnchant, enchantName, gearApplies, gearAppliesKeys as GEAR_APPLIES, notExclusive } from '../catalog/tool-enchants.js';
import { buildUpgrades, nextUpgrade } from '../lib/acc-upgrades.js';
import { SLOT_GEMS as GEM_SLOTS_ALLOWED, ROLE_GEMS, GEM_STAT, gemStat, statText } from '../calc/gems.js';
import { tx } from '../../i18n/msg.js';
import { canSellCopy } from '../lib/item-props.js';
import { dungeonConversion } from '../catalog/gear.js';
import { cataItemBonus, DUNGEON_ITEM_BUFF } from '../catalog/buffs.js';
import { essenceBuyCata } from '../catalog/essence.js';
import { placeClosed } from '../catalog/modes.js';
import { profileMode } from '../lib/profile-mode.js';
import { getCatalog } from '../plan/catalog-link.js';

let upMemo = null;
const upgradesFor = raw => (upMemo && upMemo.raw === raw ? upMemo : (upMemo = { raw, map: buildUpgrades(raw) })).map;

const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'DIVINE', 'SPECIAL', 'VERY SPECIAL'];
const MASTER_STARS = ['FIRST_MASTER_STAR', 'SECOND_MASTER_STAR', 'THIRD_MASTER_STAR', 'FOURTH_MASTER_STAR', 'FIFTH_MASTER_STAR'];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const strip = s => String(s ?? '').replace(/§./g, '');
const roman = n => ROMAN[n] || String(n);
const title = s => String(s).toLowerCase().replace(/^ultimate_/, '').split('_').map(w => w[0]?.toUpperCase() + w.slice(1)).join(' ');

// ---------- Что это за предмет ----------

const WEAPON = /SWORD|LONGSWORD|BOW|WAND|STAFF|GAUNTLET|FISHING WEAPON/;
// Power Orb, Flare, Lantern, Black Hole: Hot Potato, Art of War и чары на них не ставятся (вики «Hot Potato Book»: мечи и броня)
const DEPLOYABLE = /DEPLOYABLE/;
const ARMOR = /HELMET|CHESTPLATE|LEGGINGS|BOOTS|CARNIVAL MASK/;
const EQUIP = /NECKLACE|CLOAK|BELT|GLOVES|BRACELET/;
const TOOL = /PICKAXE|DRILL|AXE|HOE|SHOVEL|FISHING ROD|FARMING TOOL|CHISEL|SHEARS|VACUUM|LASSO/;

/** Тип предмета из последней строки лора: «LEGENDARY DUNGEON BOW» → { type: 'BOW', dungeon: true } */
export function typeFromLore(lore = []) {
  const last = strip(lore[lore.length - 1] || '').trim();
  const m = /^(?:a )?(?:VERY SPECIAL|COMMON|UNCOMMON|RARE|EPIC|LEGENDARY|MYTHIC|DIVINE|SPECIAL|ULTIMATE|ADMIN)\s*(DUNGEON\s+)?(.*)$/.exec(last);
  return m ? { type: m[2].trim(), dungeon: !!m[1] } : { type: '', dungeon: false };
}

/** Число характеристики из лора: statFromLore(lore, 'Intelligence') → 350 */
function statFromLore(lore, stat) {
  for (const l of lore || []) {
    const m = new RegExp(`^${stat}: \\+?(-?[\\d,.]+)`).exec(strip(l).trim());
    if (m) return Number(m[1].replace(/,/g, ''));
  }
  return 0;
}

const hasLore = (lore, re) => (lore || []).some(l => re.test(strip(l)));

/**
 * Категория и «роль» предмета.
 * kind: weapon | armor | equipment | accessory | tool | deployable | pet | other
 * role: melee | archer | mage | tank | mining | farming | fishing | foraging
 */
export function classify(it, neuItem, member) {
  if (it.pet || /;\d$/.test(it.id || '')) return { kind: 'pet', type: 'PET', role: null, dungeon: false };
  let lore = it.lore?.length ? it.lore : neuItem?.lore || [];
  let { type, dungeon } = typeFromLore(lore);
  if (!type && neuItem?.type) type = neuItem.type;
  if (!dungeon && neuItem?.lore) dungeon = typeFromLore(neuItem.lore).dungeon;
  const T = type.toUpperCase();
  // Статы для определения роли: свой лор + базовый из NEU (в своём лоре их может не быть, например в старых снимках)
  lore = [...lore, ...(neuItem?.lore || [])];
  const domain = hasLore(lore, /Farming Fortune|Crop Fortune|Wheat Fortune/) ? 'farming'
    : hasLore(lore, /Mining Fortune|Mining Speed|Pristine/) ? 'mining'
      : hasLore(lore, /Sea Creature Chance|Fishing Speed/) ? 'fishing'
        : hasLore(lore, /Foraging Fortune|Sweep/) ? 'foraging' : 'combat';
  const cls = String(member?.dungeonClass || member?.dungeons?.selectedClass || '').toLowerCase();
  const classRole = cls === 'mage' ? 'mage' : cls === 'tank' ? 'tank' : cls === 'healer' ? 'mage' : cls === 'archer' ? 'archer' : 'melee';
  const int = statFromLore(lore, 'Intelligence'), str = statFromLore(lore, 'Strength');
  const isMage = hasLore(lore, /Ability Damage/) || (int >= 100 && int > str * 1.5);

  let kind = 'other', role = domain === 'combat' ? classRole : domain;
  // У аксессуара «роли» нет: реформ больше нет, а статы (у Magic 8 Ball — меняются каждый сезон) не делают его фермерским
  if (/ACCESSORY|HATCESSORY/.test(T)) { kind = 'accessory'; role = null; }
  else if (DEPLOYABLE.test(T)) { kind = 'deployable'; role = null; }
  else if (WEAPON.test(T) && !/FISHING ROD/.test(T)) { kind = 'weapon'; role = /BOW/.test(T) ? 'archer' : isMage || /WAND|STAFF/.test(T) ? 'mage' : 'melee'; }
  else if (ARMOR.test(T)) kind = 'armor';
  else if (EQUIP.test(T)) kind = 'equipment';
  else if (TOOL.test(T)) { kind = 'tool'; role = /FISHING ROD/.test(T) ? 'fishing' : /HOE|FARMING/.test(T) ? 'farming' : /PICKAXE|DRILL|CHISEL/.test(T) ? 'mining' : domain === 'combat' ? 'foraging' : domain; }
  return { kind, type: T, role, dungeon };
}

// ---------- Реформа ----------

/** Веса характеристик для выбора лучшей реформы под роль */
const WEIGHTS = {
  melee: { strength: 1, crit_damage: 1, ferocity: 2, attack_speed: 0.6, crit_chance: 0.3, damage: 1 },
  archer: { strength: 1, crit_damage: 1, crit_chance: 0.3, attack_speed: 0.3, damage: 1 },
  mage: { intelligence: 1, ability_damage: 25, strength: 0.05, crit_damage: 0.05 },
  tank: { health: 0.5, defense: 1, true_defense: 2 },
  mining: { mining_fortune: 1, block_fortune: 0.6, mining_speed: 0.1 },
  farming: { farming_fortune: 1, bonus_pest_chance: 0.3 },
  fishing: { sea_creature_chance: 10, fishing_speed: 1, treasure_chance: 2, trophy_chance: 1 },
  foraging: { foraging_fortune: 1, sweep: 3 },
};
const ROLE_RU = { melee: 'ближний бой', archer: 'лучник', mage: 'маг', tank: 'танк', mining: 'добыча', farming: 'Farming', fishing: 'рыбалка', foraging: 'Foraging' };

// Ролл у Blacksmith (случайная реформа): 500 монет за попытку, от редкости вещи не зависит с 0.27.2 (вики «Reforging»)
export const BLACKSMITH_ROLL = 500;

/** Подходит ли реформа к предмету: itemTypes из NEU бывает строкой «SWORD/ROD» или { internalName: [...] } */
export function reforgeFits(r, it, cls) {
  const t = r.itemTypes;
  if (t && typeof t === 'object') return (t.internalName || []).includes(it.id);
  const T = cls.type;
  return String(t || '').split('/').some(x => {
    switch (x) {
      case 'SWORD': return /SWORD|FISHING WEAPON/.test(T);
      case 'BOW': return /BOW/.test(T);
      case 'ROD': return /FISHING ROD|FISHING WEAPON/.test(T);
      case 'ARMOR': return cls.kind === 'armor';
      case 'EQUIPMENT': return cls.kind === 'equipment';
      case 'PICKAXE': return /PICKAXE|DRILL|GAUNTLET/.test(T);
      case 'FARMING_TOOL': return /HOE|FARMING/.test(T) || (/AXE/.test(T) && cls.role === 'farming');
      case 'AXE': return /\bAXE\b/.test(T) && cls.role !== 'farming';
      default: return T.includes(x.replace(/_/g, ' '));
    }
  });
}

/** Бонус «+N к X за уровень Catacombs» из описания способности реформы (Withered, Ancient) */
function abilityBonus(r, cataLevel) {
  const m = /\+(\d+)\S*\s+(Strength|Crit Damage|Intelligence|Defense|Health)\s.*per\s.*Catacombs/i.exec(strip(r.reforgeAbility || ''));
  return m ? { [m[2].toLowerCase().replace(' ', '_')]: Number(m[1]) * cataLevel } : {};
}

function reforgeScore(stats = {}, bonus = {}, weights = {}) {
  let s = 0;
  for (const [k, w] of Object.entries(weights)) s += ((stats[k] || 0) + (bonus[k] || 0)) * w;
  return s;
}

const modKey = s => String(s || '').toLowerCase().replace(/['’]/g, '').replace(/[\s-]+/g, '_');

/** Лучшая реформа для предмета и оценка текущей */
export function bestReforge(it, cls, ctx) {
  const rarity = it.rarity;
  const weights = WEIGHTS[cls.role];
  if (!weights || !rarity) return null;
  const cata = ctx.member?.dungeons?.catacombs?.level || 0;
  const list = [];
  for (const [stone, r] of Object.entries(ctx.constants?.reforgestones || {})) {
    if (!reforgeFits(r, it, cls) || (r.requiredRarities && !r.requiredRarities.includes(rarity))) continue;
    const stats = r.reforgeStats?.[rarity];
    if (!stats) continue;
    const bonus = cls.kind === 'weapon' || cls.kind === 'armor' ? abilityBonus(r, cata) : {};
    list.push({ name: r.reforgeName, key: modKey(r.nbtModifier || r.reforgeName), alt: modKey(r.reforgeName), stone, applyCost: r.reforgeCosts?.[rarity] || 0, score: reforgeScore(stats, bonus, weights) });
  }
  for (const r of Object.values(ctx.constants?.reforges || {})) {
    if (!reforgeFits(r, it, cls)) continue;
    const stats = r.reforgeStats?.[rarity];
    if (!stats) continue;
    list.push({ name: r.reforgeName, key: modKey(r.reforgeName), alt: modKey(r.reforgeName), stone: null, applyCost: BLACKSMITH_ROLL, score: reforgeScore(stats, {}, weights) });
  }
  if (!list.length) return null;
  // У кузнеца реформа случайная, все подходящие равновероятны (вики «Reforging»): нужная выпадает в среднем за столько роллов, сколько их всего
  const rolls = Math.max(1, list.filter(r => !r.stone).length);
  for (const r of list) {
    const sp = r.stone ? ctx.priceOf(r.stone) : 0;
    r.cost = r.stone ? (sp ? sp + r.applyCost : null) : r.applyCost * rolls;
  }
  list.sort((a, b) => b.score - a.score || (a.cost ?? Infinity) - (b.cost ?? Infinity));
  const best = list[0];
  if (best.score <= 0) return null;
  const cur = it.reforge ? list.find(r => r.key === modKey(it.reforge) || r.alt === modKey(it.reforge)) : null;
  return { best, current: cur || null, currentName: it.reforge ? title(it.reforge) : null, alternatives: list.slice(1, 3) };
}

// ---------- Зачарования ----------

// Наборы чар и факты о чарах (уровень книги, Endcap, что даёт, что убрано из игры) — из справочника:
// инструменты — catalog/data/tool-enchant-facts.json, оружие, броня и снаряжение — catalog/data/gear-enchant-facts.json.

/**
 * Цена книги уровня lvl: сама книга или 2^k книг уровнем ниже (книги одного уровня объединяются).
 * combineMax — до какого уровня книги объединяются на Anvil (выше — только готовая книга: Harvesting VI, Sharpness VI).
 */
function bookCost(name, lvl, priceOf, combineMax = Infinity) {
  const id = l => tx`ENCHANTMENT_${name.toUpperCase()}_${l}`;
  for (let k = lvl, mult = 1; k >= 1 && mult <= 64; k--, mult *= 2) {
    if (k < lvl && lvl > combineMax) break;
    const p = priceOf(id(k));
    if (p) return { cost: p * mult, parts: [{ id: id(k), count: mult, price: p }], approx: mult > 1 };
  }
  return { cost: null, parts: [], approx: false };
}

// Инструменты: чары по назначению и культуре — из справочника (catalog/tool-enchants.js)
export function toolSetKey(cls) {
  if (cls.kind !== 'tool') return null;
  const T = cls.type;
  if (/FISHING ROD/.test(T)) return 'fishing';
  if (/HOE|FARMING/.test(T) || cls.role === 'farming') return 'farming';
  if (/PICKAXE|DRILL/.test(T)) return 'mining';
  if (/SHOVEL/.test(T)) return 'shovel';
  if (/\bAXE\b/.test(T)) return 'foraging';
  return null;   // Chisel, Vacuum, Lasso, Shears — чар-советов нет
}

function toolEnchantSteps(it, cls, ctx) {
  const setKey = toolSetKey(cls);
  const set = toolEnchantSet(setKey);
  if (!set) return null;
  const have = Object.fromEntries(Object.entries(it.enchants || {}).map(([k, v]) => [k.toLowerCase(), v]));
  // Взаимоисключающие чары (Silk Touch и Fortune): по пулам NEU, без пула ультимейтов (его разбираем ниже)
  const pools = (ctx.constants?.enchants?.enchant_pools || []).map(p => p.map(x => x.toLowerCase())).filter(p => !p.every(x => x.startsWith('ultimate_')));
  const rival = key => pools.find(p => p.includes(key))?.find(o => o !== key && have[o] && !isTurbo(o));
  const crop = cls.role === 'farming' ? toolCrop(it.id) : null;
  const steps = [];
  const add = (key, kind, why2 = null, extra = {}) => {
    const e = toolEnchant(key, setKey);
    if (!e) return;
    const cur = have[key] || 0;
    const other = !cur && rival(key);
    const label = e.name;
    const impact = kind === 'ult' ? 7 : kind === 'core' ? 5 : 1.5;
    const why = why2 ? tx`${e.what}; ${why2}` : e.what;
    const from = e.from ? tx`Книга: ${e.from}` : null;
    const book = from && e.medals ? tx`${from}. ${e.medals}` : from || e.medals || null;
    let cost = 0, parts = [], approx = false, note = book || null;
    if (cur < e.max) {
      if (e.stacking) {
        if (!cur) ({ cost, parts } = bookCost(key, 1, ctx.priceOf));
        note = book || 'уровни выше I набираются использованием предмета';
      } else ({ cost, parts, approx } = bookCost(key, e.max, ctx.priceOf, e.combineMax));
    }
    // Убранная из игры чара на вещи (Looting (Legacy) на удочке) — заменить новой
    const old = !cur && Object.keys(have).map(legacyEnchant).find(l => l?.now === key);
    steps.push({
      key: tx`ench:${key}`, group: 'enchant', title: tx`${e.ultimate ? 'Ultimate ' : ''}${label} ${roman(e.max)}`,
      current: cur ? tx`${label} ${roman(cur)}` : old ? tx`${old.name}: замени` : 'нет', target: roman(e.max), done: cur >= e.max,
      cost: cur >= e.max ? 0 : cost, parts, approx, note: old ? (note ? tx`${old.why}. ${note}` : old.why) : note, impact, why, ...extra,
    });
    if (other) {
      const s = steps[steps.length - 1], on = toolEnchant(other)?.name || title(other);
      s.current = tx`${on}: замени`;
      const swap = tx`${on} и ${label} не ставятся вместе — сними ${on}`;
      s.note = s.note ? tx`${swap}. ${s.note}` : swap;
    }
    // Выше книги — Endcap Upgrade (Silex, Turbo Gourd…): отдельный шаг, после книжного максимума
    steps.push(...endcapSteps({ ...e, key }, label, cur, impact, ctx));
  };
  for (const key of set.core) {
    if (key !== 'turbo') { add(key, 'core'); continue; }
    // Turbo-Crop: только чара своей культуры (ставится одна)
    const haveTurbo = Object.keys(have).find(isTurbo);
    // Turbo культур, которые ставятся вместе (Sunflower и Moonflower на одном инструменте): советуем каждую
    if (crop && crop.turbo.length > 1 && crop.turbo.every((a, i) => crop.turbo.every((b, j) => i === j || notExclusive(a, b)))) {
      for (const t of crop.turbo) add(t, 'core', tx`работает только на ${toolEnchant(t).name.replace(/^Turbo-/, '')}`);
    } else if (crop) {
      const [main, ...alt] = crop.turbo;
      const ok = haveTurbo && crop.turbo.includes(haveTurbo);
      const pick = ok ? haveTurbo : main;
      const altNote = alt.length ? tx`вместо неё можно ${alt.map(a => toolEnchant(a).name).join(', ')} — ставится только одна Turbo` : null;
      add(pick, 'core', tx`работает только на ${crop.name}`);
      if (haveTurbo && !ok) {
        const s = steps.find(x => x.key === tx`ench:${pick}`);
        s.current = tx`${toolEnchant(haveTurbo).name}: не та культура`;
        const swap = tx`${toolEnchant(haveTurbo).name} не даёт Crop Fortune этой культуре, а Turbo ставится одна — замени`;
        s.note = s.note ? tx`${swap}. ${s.note}` : swap;
      } else if (altNote) {
        const s = steps.find(x => x.key === tx`ench:${pick}`);
        s.note = s.note ? tx`${altNote}. ${s.note}` : altNote;
      }
    } else if (haveTurbo) add(haveTurbo, 'core', 'Crop Fortune только своей культуре');
  }
  for (const x of set.extra || []) {
    if (x.crops && crop && !x.crops.includes(crop.crop)) continue;
    add(x.key, 'extra', x.when);
  }
  // Ультимейт ставится один: уже стоящий из набора — докачать; чужой (Fatal Tempo на удочке) — сказать, что его придётся снять
  const haveUlt = Object.keys(have).find(k => k.startsWith('ultimate_'));
  const ours = [set.ult, ...(set.ultAlt || [])].filter(Boolean);
  const ult = haveUlt && ours.includes(haveUlt) ? haveUlt : set.ult;
  if (ult) {
    add(ult, 'ult', set.ultAlt?.length && !haveUlt ? tx`или ${set.ultAlt.map(a => toolEnchant(a).name).join(', ')}: ${set.ultAlt.map(a => toolEnchant(a).what).join('; ')}` : null);
    if (haveUlt && haveUlt !== ult) {
      const s = steps.find(x => x.key === tx`ench:${ult}`), on = toolEnchant(haveUlt)?.name || title(haveUlt);
      s.current = tx`${on}: замени`;
      const swap = tx`Ultimate ставится один: вместо ${on}`;
      s.note = s.note ? tx`${swap}. ${s.note}` : swap;
    }
  }
  return steps;
}

/** Шаги Endcap Upgrade выше книжного максимума (Silex, Pointy Eye, Turbo Gourd…): после книги, по одному на уровень */
function endcapSteps(e, label, cur, impact, ctx) {
  const out = [];
  let prev = e.max;
  for (const c of e.endcaps || []) {
    const count = c.each ? Math.max(0, c.level - Math.max(cur, prev)) : 1;
    const p = ctx.priceOf(c.item) || null;
    const done = cur >= c.level;
    out.push({
      key: tx`ench:${e.key}:${c.level}`, group: 'enchant', title: tx`${label} ${roman(c.level)}`,
      current: cur ? tx`${label} ${roman(cur)}` : 'нет', target: roman(c.level), done,
      cost: done ? 0 : p ? p * count : null, parts: [{ id: c.item, count: count || 1, price: p }],
      impact: impact / 3, why: tx`${c.itemName}${count > 1 ? ` ×${count}` : ''} на Anvil поднимает ${label} до ${roman(c.level)}`,
      locked: cur < prev ? tx`сначала ${label} ${roman(prev)}` : null,
    });
    prev = c.level;
  }
  return out;
}

/** Набор чар для оружия, брони и снаряжения по роли (catalog/data/gear-enchant-facts.json → sets) */
export function gearSetKey(cls) {
  if (cls.kind === 'weapon') return cls.role === 'mage' ? 'mage' : cls.role === 'archer' ? 'archer' : 'melee';
  if (cls.kind === 'armor') return { mining: 'armor_mining', fishing: 'armor_fishing', farming: 'armor_farming', foraging: 'armor_foraging' }[cls.role] || 'armor';
  if (cls.kind === 'equipment') return cls.role === 'farming' ? 'equipment_farming' : ['melee', 'archer', 'mage', 'tank'].includes(cls.role) ? 'equipment_combat' : null;
  return null;
}

/** Тип предмета в таблице NEU constants/enchants.json (куда какие чары ставятся) */
export function enchTypeKey(cls, E) {
  if (/FISHING WEAPON/.test(cls.type)) return 'FISHING WEAPON';
  return Object.keys(E?.enchants || {}).find(k => cls.type === k) || Object.keys(E?.enchants || {}).find(k => cls.type.includes(k)) || null;
}

/** Какие чары ставятся на этот тип: NEU + то, что NEU ещё не знает (справочник: новая Looting на мечи и луки) */
export function enchAllowed(cls, E) {
  const typeKey = enchTypeKey(cls, E);
  const set = new Set((E?.enchants?.[typeKey] || []).map(s => s.toLowerCase()));
  for (const k of GEAR_APPLIES) if (typeKey && gearApplies(k).includes(typeKey)) set.add(k);
  return set;
}

function gearEnchantSteps(it, cls, ctx) {
  const setKey = gearSetKey(cls);
  const set = gearEnchantSet(setKey);
  const E = ctx.constants?.enchants;
  if (!set || !E) return [];
  const allowed = enchAllowed(cls, E);
  if (!allowed.size) return [];
  const xp = Object.fromEntries(Object.entries(E.enchants_xp_cost || {}).map(([k, v]) => [k.toLowerCase(), Array.isArray(v) ? v.length : 0]));
  // Факт о чаре: справочник, а для того, чего там нет (чужая ультимейт-чара на вещи), — уровень по NEU
  const fact = k => gearEnchant(k) || (xp[k] || xp[k.replace(/^ultimate_/, '')] ? { key: k, name: enchantName(k), max: xp[k] || xp[k.replace(/^ultimate_/, '')], combineMax: 5, ultimate: k.startsWith('ultimate_') } : null);
  const have = {};
  for (const [k, v] of Object.entries(it.enchants || {})) {
    const key = k.toLowerCase(), lg = legacyEnchant(key);
    if (lg?.now && lg.now.startsWith('ultimate_')) have[lg.now] = v; else have[key] = v;
  }
  const pools = (E.enchant_pools || []).map(p => p.map(x => x.toLowerCase()));
  const rivals = (a, b) => a !== b && !notExclusive(a, b) && pools.some(p => p.includes(a) && p.includes(b) && !(p.length === 2 && p.includes('ultimate_one_for_all')));
  const ofa = !!have.ultimate_one_for_all;
  const ofaBlocks = k => pools.some(p => p.length === 2 && p.includes('ultimate_one_for_all') && p.includes(k));

  const steps = [], seen = new Set();
  const add = (key, kind) => {
    let k = key;
    // На вещи уже стоит взаимоисключающая (Blast Protection вместо Protection, Prosecute вместо Execute) — докачиваем её
    const other = !have[k] && Object.keys(have).find(o => !o.startsWith('ultimate_') && allowed.has(o) && rivals(k, o) && fact(o));
    if (other) k = other;
    if (seen.has(k) || (ofa && ofaBlocks(k))) return;
    const e = fact(k);
    if (!e) return;
    seen.add(k);
    const cur = have[k] || 0;
    const label = tx`${e.ultimate ? 'Ultimate ' : ''}${e.name}`;
    const impact = kind === 'ult' ? 7 : kind === 'core' ? 5 : 1.5;
    let cost = 0, parts = [], approx = false, note = e.from ? tx`Книга: ${e.from}` : null;
    if (cur < e.max) {
      if (e.stacking) {
        if (!cur) ({ cost, parts } = bookCost(k, 1, ctx.priceOf));
        note = e.from ? tx`${note}. Уровни выше I набираются использованием предмета` : 'уровни выше I набираются использованием предмета';
      } else ({ cost, parts, approx } = bookCost(k, e.max, ctx.priceOf, e.combineMax ?? 5));
    }
    // Старая версия чары на вещи (Looting (Legacy), Chance) — заменить новой
    const old = !cur && Object.keys(have).map(legacyEnchant).find(lg => lg?.now === k);
    steps.push({
      key: tx`ench:${k}`, group: 'enchant', title: tx`${label} ${roman(e.max)}`,
      current: cur ? tx`${label} ${roman(cur)}` : old ? tx`${old.name}: замени` : 'нет', target: roman(e.max), done: cur >= e.max,
      cost: cur >= e.max ? 0 : cost, parts, approx, impact, why: e.what || null,
      note: old ? [old.why, note].filter(Boolean).join('. ') : note,
    });
    steps.push(...endcapSteps(e, label, cur, impact, ctx));
  };
  for (const k of set.core || []) if (allowed.has(k)) add(k, 'core');
  for (const k of set.extra || []) if (allowed.has(k)) add(k, 'extra');
  // Ультимейт ставится один: та, что уже стоит (Wisdom на броне мага, One For All), иначе рекомендованная
  const haveUlt = Object.keys(have).find(k => k.startsWith('ultimate_'));
  const ult = haveUlt || set.ultById?.[it.id] || set.ult;
  if (ult && (haveUlt || allowed.has(ult))) add(ult, 'ult');
  return steps;
}

function enchantSteps(it, cls, ctx) {
  return toolEnchantSteps(it, cls, ctx) || gearEnchantSteps(it, cls, ctx);
}

// ---------- Звёзды ----------

function costList(list = [], priceOf) {
  let cost = 0; const parts = [];
  for (const s of list) {
    const [id, n] = String(s).split(':');
    const count = Number(n) || 1;
    if (id === 'SKYBLOCK_COIN') { cost += count; continue; }
    const p = priceOf(id) || 0;
    cost += p * count; parts.push({ id, count, price: p });
  }
  return { cost, parts };
}

/**
 * Почти любую Essence на Bazaar продают только с Catacombs 20 (справочник, essenceBuyCata): до него цену в монетах не заплатить, Essence надо добыть.
 * null — купить можно, своей хватает на need или счёт Essence неизвестен (страница вики); без рынка (Ironman) монет в плане и так нет.
 */
export function essenceWall(type, need, member) {
  if (!member?.essence || profileMode(member.gameMode).market === false) return null;
  const T = String(type).toUpperCase(), from = essenceBuyCata(T), cata = member.dungeons?.catacombs?.level || 0, have = member.essence[T] || 0;
  if (cata >= from || have >= need) return null;
  return tx`${title(T)} Essence на Bazaar продают с Catacombs ${from} (сейчас ${cata}), пока её надо добыть: нужно ${need.toLocaleString('ru-RU')}, есть ${have.toLocaleString('ru-RU')}`;
}

/**
 * Обычный меч, лук или броня → Dungeon item у Malik. Без этого уровень Catacombs внутри Dungeons вещь не усиливает, а звезда даёт там
 * +2% вместо +10%: у Juju Shortbow на Catacombs 15 разница в статах больше чем вдвое. Цена и нужный уровень — справочник (dungeonConversion).
 * null — вещь не превращают, её тип не виден (нет лора: «уже DUNGEON или ещё нет» неизвестно), игрок в Dungeons не ходит или режим не пускает.
 * ctx.cata — уровень Catacombs, если в member его нет (вики: у вещи игрока member собран под роль вещи).
 */
function dungeonizeStep(it, cls, ctx) {
  const conv = dungeonConversion(it.id, getCatalog());
  if (!conv || !typeFromLore(it.lore).type || !['melee', 'archer', 'mage', 'tank'].includes(cls.role) || placeClosed('island:dungeon_hub', ctx.member?.gameMode)) return null;
  const dg = ctx.member?.dungeons, known = !!dg && (dg.floors != null || dg.masterFloors != null), cata = ctx.cata ?? dg?.catacombs?.level ?? 0;
  const { star, starOther, cata: byLevel } = DUNGEON_ITEM_BUFF, head = { key: 'dungeonize', group: 'stars', title: 'Превратить в Dungeon item', target: 'Dungeon item', impact: 6 };
  const why = known ? tx`в Dungeons статы вещи станут больше на ${cataItemBonus(cata)}% (бонус Catacombs ${cata}), а звезда даст там +${star}% вместо +${starOther}%`
    : tx`в Dungeons статы вещи растут с уровнем Catacombs (на 50-м +${byLevel[50]}%), а звезда даёт там +${star}% вместо +${starOther}%`;
  if (cls.dungeon) return { ...head, title: 'Dungeon item', current: 'да', done: true, cost: 0, parts: [], why };
  if (known && !cata && !Object.values({ ...dg.floors, ...dg.masterFloors }).some(n => Number(n) > 0)) return null;
  const id = tx`ESSENCE_${conv.essence}`, price = ctx.priceOf(id);
  return {
    ...head, current: 'обычная вещь', done: false, why,
    cost: price ? conv.amount * price : null, parts: [{ id, count: conv.amount, price }],
    note: tx`${conv.amount.toLocaleString('ru-RU')} ${title(conv.essence)} Essence у Malik в Dungeon Hub; обратно не превратить${conv.cata ? tx`, и в Dungeons вещь потом требует Catacombs ${conv.cata}` : ''}`,
    // превращённую раньше срока вещь в Dungeons не надеть и не взять в руки, а обратной дороги нет
    locked: known && cata < conv.cata ? tx`рано: в Dungeons превращённая вещь требует Catacombs ${conv.cata} (сейчас ${cata})` : essenceWall(conv.essence, conv.amount, ctx.member),
  };
}

function starSteps(it, cls, ctx) {
  const ess = ctx.constants?.essencecosts?.[it.id];
  if (!ess?.type) return [];
  const levels = Object.keys(ess).filter(k => /^\d+$/.test(k)).map(Number);
  const maxNormal = Math.max(...levels);
  const stars = Number(it.stars || 0);
  const steps = [];
  const essId = tx`ESSENCE_${String(ess.type).toUpperCase()}`;
  // вики Stars: +2% за звезду; у Dungeon-вещей в Catacombs +10%. Вещь, которую можно превратить у Malik, до превращения звёздами не доводят
  const plain = !cls.dungeon && !!dungeonConversion(it.id, getCatalog());
  const starWhy = cls.dungeon ? 'каждая звезда: +10% к статам в Catacombs (+2% вне Dungeons)'
    : plain ? 'каждая звезда: +2% к статам, а у Dungeon item в Catacombs +10%' : 'каждая звезда: +2% к статам';
  if (stars < maxNormal) {
    let n = 0, extra = 0; const parts = [];
    for (let i = stars + 1; i <= maxNormal; i++) {
      n += ess[i] || 0;
      const c = costList(ess.items?.[i], ctx.priceOf);
      extra += c.cost; parts.push(...c.parts);
    }
    const ep = ctx.priceOf(essId);
    // не хватает даже на следующую звезду — шаг закрыт; хватает на часть звёзд — только сказать
    const locked = essenceWall(ess.type, ess[stars + 1] || 0, ctx.member), wall = locked ? null : essenceWall(ess.type, n, ctx.member);
    steps.push({
      key: 'stars', group: 'stars', title: tx`Звёзды ${'✪'.repeat(maxNormal)} (${maxNormal})`, current: tx`${stars} из ${maxNormal}`, target: String(maxNormal), done: false,
      cost: ep ? n * ep + extra : null, parts: [{ id: essId, count: n, price: ep }, ...parts], impact: (plain ? 0.4 : 1.2) * (maxNormal - stars),
      note: tx`${n.toLocaleString('ru-RU')} эссенции ${ess.type}${wall ? tx`. ${wall}` : ''}`, why: starWhy, locked,
    });
  } else steps.push({ key: 'stars', group: 'stars', title: tx`Звёзды ${'✪'.repeat(maxNormal)} (${maxNormal})`, current: tx`${stars} из ${maxNormal}`, target: String(maxNormal), done: true, cost: 0, parts: [], impact: 3, why: starWhy });
  // Мастер-звёзды (красные ➊–➎): только у Dungeon-вещей с 5 обычными звёздами (вики «First Master Star»: «used with Dungeon items»);
  // у Crimson/Kuudra звёзды 6–10 — обычные, за эссенцию
  // На Stranded данжей нет (вики Stranded) — мастер-звёзды там не шаг
  if (maxNormal === 5 && cls.dungeon && ctx.member?.gameMode !== 'island') {
    const ms = Math.max(0, stars - 5);
    // Мастер-звёзды работают только в Master Mode (вики Master Star), а M1 открывает победа на F7 (справочник progress-facts: floor:M1).
    // Замок — только при известных этажах игрока: без профиля (вики-страница вещи) их нет, там Master Mode объясняет why.
    // Купленная вещь с ➊ Master Mode не открывает: без F7 следующие звёзды закрыты по той же причине
    const dg = ctx.member?.dungeons;
    const known = !!dg && (dg.floors != null || dg.masterFloors != null);
    const mmOpen = Number(dg?.floors?.['7'] || dg?.floors?.[7] || 0) > 0 || Object.values(dg?.masterFloors || {}).some(v => Number(v) > 0);
    const mmClosed = known && !mmOpen;
    for (let i = 0; i < 5; i++) {
      const p = ctx.priceOf(MASTER_STARS[i]);
      steps.push({
        key: tx`mstar:${i + 1}`, group: 'stars', title: tx`Мастер-звезда ${'➊➋➌➍➎'[i]}`, current: i < ms ? 'есть' : 'нет', target: 'есть', done: i < ms,
        cost: i < ms ? 0 : p || null, parts: [{ id: MASTER_STARS[i], count: 1, price: p }], impact: 3.5,
        why: 'красная звезда: ещё +5% к статам в Master Mode',
        locked: i < ms ? null : mmClosed ? 'действует только в Master Mode: сначала победа на F7' : i > ms ? 'сначала предыдущие' : null,
      });
    }
  }
  return steps;
}

// ---------- Gemstones ----------

// Какие камни в какой слот и какой роли нужен — общая таблица с блоком «Гемы в снаряжении» (calc/gems.js, по вики)
const SLOT_GEMS = GEM_SLOTS_ALLOWED;
const GEM_PREF = ROLE_GEMS;
const GEM_RU = Object.fromEntries(Object.entries(GEM_STAT).map(([g, st]) => [g, tx`${g[0] + g.slice(1).toLowerCase()} (${st})`]));
const QUALITY = ['ROUGH', 'FLAWED', 'FINE', 'FLAWLESS', 'PERFECT'];

function gemSteps(it, cls, ctx) {
  const slots = ctx.constants?.gemstonecosts?.[it.id];
  if (!slots) return [];
  const gems = it.gems || {};
  const unlocked = new Set(gems.unlocked_slots || []);
  const steps = [];
  for (const [slot, unlockCost] of Object.entries(slots)) {
    const base = slot.replace(/_\d+$/, '');
    if (base === 'CHISEL') continue; // слоты Chisel дают перки Fossil Excavator, а не статы
    const allowedGems = SLOT_GEMS[base] || [base];
    const rec = (GEM_PREF[cls.role] || []).find(g => allowedGems.includes(g)) || allowedGems[0];
    const isUnlocked = !unlockCost?.length || unlocked.has(slot) || gems[slot] != null;
    const val = gems[slot];
    const quality = typeof val === 'string' ? val : val?.quality || null;
    const gemType = SLOT_GEMS[base] ? gems[tx`${slot}_gem`] || null : base;
    const slotRu = SLOT_GEMS[base] ? tx`${title(base)} слот` : tx`слот ${title(base)}`;
    const unlock = isUnlocked ? null : costList(unlockCost, ctx.priceOf); // открыть слот — часть того же шага
    const targetId = tx`PERFECT_${rec}_GEM`;
    const okType = gemType && (allowedGems.length === 1 || (GEM_PREF[cls.role] || []).includes(gemType));
    const done = quality === 'PERFECT' && okType;
    let cost = null; let parts = [];
    const p = ctx.priceOf(targetId);
    if (!done && p) {
      const back = quality && gemType ? ctx.priceOf(tx`${quality}_${gemType}_GEM`) || 0 : 0; // старый камень возвращается — можно продать
      cost = Math.max(0, p - back); parts = [{ id: targetId, count: 1, price: p }];
    }
    if (unlock && cost != null) { cost += unlock.cost; parts.push(...unlock.parts); }
    steps.push({
      key: tx`gem:${slot}`, group: 'gems', title: tx`Gemstone в ${slotRu}: Perfect ${GEM_RU[rec] || rec}`, why: statText(rec, gemStat(rec, 'PERFECT', it.rarity)) || undefined,
      current: quality ? tx`${title(quality)} ${title(gemType || '?')}` : 'пусто', target: tx`Perfect ${title(rec)}`, done, cost: done ? 0 : cost, parts,
      impact: quality ? 1 + (4 - QUALITY.indexOf(quality)) * 0.6 : 3,
      note: unlock ? `слот закрыт: открыть в Gemstone Grinder, цена открытия включена` : null,
    });
  }
  return steps;
}

// ---------- Прочие улучшения ----------

const NECRON_BLADES = new Set(['HYPERION', 'VALKYRIE', 'SCYLLA', 'ASTRAEA', 'NECRON_BLADE']);
const SCROLLS = [['IMPLOSION_SCROLL', 'Implosion'], ['SHADOW_WARP_SCROLL', 'Shadow Warp'], ['WITHER_SHIELD_SCROLL', 'Wither Shield']];
const DRILL_MODULE_OPTIONS = ['GOBLIN_OMELETTE_BLUE_CHEESE', 'GOBLIN_OMELETTE_SUNNY_SIDE'];
const DRILL_PARTS = [
  ['engine', /DRILL_ENGINE/, 'AMBER_POLISHED_DRILL_ENGINE', 'Двигатель бура'],
  ['tank', /FUEL_TANK/, 'PERFECTLY_CUT_FUEL_TANK', 'Топливный бак'],
  ['module', /OMELETTE/, 'GOBLIN_OMELETTE_BLUE_CHEESE', 'Модуль улучшения'],
];
// Accessory Enrichment (с 0.27.3 один предмет вместо 11 прежних TALISMAN_ENRICHMENT_*): на Legendary и Mythic аксессуар,
// +1 очко Tuning (вики «Accessory Enrichment»). Старые обогащения в профиле остаются под своими ID.
const ENRICH_ID = 'ACCESSORY_ENRICHMENT';
const ENRICH_RARITIES = new Set(['LEGENDARY', 'MYTHIC']);
const MP_BY_RARITY = { COMMON: 3, UNCOMMON: 5, RARE: 8, EPIC: 12, LEGENDARY: 16, MYTHIC: 22, DIVINE: 22, SPECIAL: 3, 'VERY SPECIAL': 5 };
/** Польза шага в Accessory Power: «+4 Accessory Power · 1,2 млн за 1 AP» (цена за 1 AP считается на клиенте из cost) */
const mpGain = n => (n > 0 ? { gain: { mp: n } } : {});

function part(it, id) { return (it.upgrades || []).find(u => u.id === id); }
function partCount(it, id) { return part(it, id)?.count || 0; }

function simple(key, group, titleRu, have, max, id, ctx, impact, extra = {}) {
  const p = ctx.priceOf(id);
  const missing = Math.max(0, max - have);
  return {
    key, group, title: titleRu, current: max > 1 ? tx`${have} из ${max}` : have ? 'есть' : 'нет', target: max > 1 ? String(max) : 'есть',
    done: missing === 0, cost: missing ? (p ? p * missing : null) : 0, parts: [{ id, count: missing || max, price: p }], impact, ...extra,
  };
}

function extraSteps(it, cls, ctx) {
  const s = [];
  const T = cls.type;
  const rarityIdx = RARITIES.indexOf(it.rarity);
  // Divine поднимается только у Centauri на Alpha-сервере; Deployable не рекомбуются (вики «Recombobulator 3000»:
  // только Armor, Weapons, Tools, Accessories)
  if (cls.kind !== 'pet' && cls.kind !== 'deployable' && it.rarity && rarityIdx >= 0 && rarityIdx < 6) {
    const accGain = cls.kind === 'accessory' && !it.recomb ? (MP_BY_RARITY[RARITIES[Math.min(rarityIdx + 1, 5)]] || 0) - (MP_BY_RARITY[it.rarity] || 0) : 0;
    s.push(simple('recomb', 'core', 'Recombobulator 3000 (+1 редкость)', it.recomb ? 1 : 0, 1, 'RECOMBOBULATOR_3000', ctx, cls.kind === 'accessory' ? 4 : 7,
      { why: cls.kind === 'accessory' ? 'больше Accessory Power' : 'выше редкость — сильнее Reforge и Gemstones', ...mpGain(accGain) }));
  }
  if (cls.kind === 'weapon' || cls.kind === 'armor') {
    const hpb = Number(it.hpb || 0);
    s.push({ ...simple('hpb', 'books', 'Hot Potato Book ×10', Math.min(hpb, 10), 10, 'HOT_POTATO_BOOK', ctx, 5), why: cls.kind === 'weapon' ? '+2 урона и +2 силы за книгу' : '+4 здоровья и +2 защиты за книгу' });
    s.push({ ...simple('fpb', 'books', 'Fuming Potato Book ×5', Math.max(0, hpb - 10), 5, 'FUMING_POTATO_BOOK', ctx, 3.5), locked: hpb < 10 ? 'сначала 10 Hot Potato' : null });
  }
  if (cls.kind === 'weapon' && cls.role !== 'mage') s.push({ ...simple('aow', 'books', 'The Art of War', partCount(it, 'THE_ART_OF_WAR'), 1, 'THE_ART_OF_WAR', ctx, 3), why: '+5 силы' });
  if (cls.kind === 'armor') s.push({ ...simple('aop', 'books', 'The Art of Peace', partCount(it, 'THE_ART_OF_PEACE'), 1, 'THE_ART_OF_PEACE', ctx, 2), why: '+40 здоровья' });
  if (cls.kind === 'weapon') s.push(simple('stats_book', 'books', 'Book of Stats (счётчик убийств)', partCount(it, 'BOOK_OF_STATS'), 1, 'BOOK_OF_STATS', ctx, 0.3));
  if (NECRON_BLADES.has(it.id)) {
    for (const [id, name] of SCROLLS) s.push({ ...simple(tx`scroll:${id}`, 'core', tx`Свиток ${name}`, partCount(it, id), 1, id, ctx, 8), why: id === 'IMPLOSION_SCROLL' ? 'основной урон Wither Impact' : 'нужен для Wither Impact' });
  }
  if (it.id === 'ASPECT_OF_THE_VOID') {
    s.push({ ...simple('ethermerge', 'core', 'Etherwarp Conduit (телепорт по Shift+ПКМ)', partCount(it, 'ETHERWARP_CONDUIT'), 1, 'ETHERWARP_CONDUIT', ctx, 8) });
    s.push(simple('tuner', 'books', 'Transmission Tuner ×4', partCount(it, 'TRANSMISSION_TUNER'), 4, 'TRANSMISSION_TUNER', ctx, 1.5));
  }
  if (/DRILL/.test(T) || /_DRILL$|DRILL_/.test(it.id || '')) {
    const installed = (it.upgrades || []).find(u => u.kind === 'drill' && /OMELETTE/.test(u.id));
    for (const [k, re, defaultBest, ru] of DRILL_PARTS) {
      const best = k === 'module' && DRILL_MODULE_OPTIONS.includes(installed?.id) ? installed.id : defaultBest;
      const cur = (it.upgrades || []).find(u => u.kind === 'drill' && re.test(u.id));
      const p = ctx.priceOf(best);
      s.push({ key: tx`drill:${k}`, group: 'core', title: tx`${ru}: ${title(best)}`, current: cur ? title(cur.id) : 'нет', target: title(best), done: cur?.id === best, cost: cur?.id === best ? 0 : p || null, parts: [{ id: best, count: 1, price: p }], impact: 6, ...(k === 'module' ? { note: 'Blue Cheese: +1 к открытым перкам HotM; Sunny Side: +50 Mining Fortune, расход топлива ×4. Выбор зависит от способа добычи.', alternatives: DRILL_MODULE_OPTIONS.map(id => ({ id, price: ctx.priceOf(id) || null })) } : {}) });
    }
    s.push(simple('polarvoid', 'books', 'Polarvoid Book ×5', partCount(it, 'POLARVOID_BOOK'), 5, 'POLARVOID_BOOK', ctx, 2));
    s.push(simple('divan_coating', 'core', 'Divan Powder Coating', partCount(it, 'DIVAN_POWDER_COATING'), 1, 'DIVAN_POWDER_COATING', ctx, 4));
  }
  // На Armor of Divan и Pendant of Divan покрытие даёт +10 Mining Fortune (вики «Divan's Powder Coating»)
  if (/^DIVAN_(HELMET|CHESTPLATE|LEGGINGS|BOOTS|PENDANT)$/.test(it.id || '')) {
    s.push({ ...simple('divan_coating', 'core', 'Divan Powder Coating', partCount(it, 'DIVAN_POWDER_COATING'), 1, 'DIVAN_POWDER_COATING', ctx, 3), why: '+10 Mining Fortune' });
  }
  if (/HOE|FARMING/.test(T) || (cls.role === 'farming' && cls.kind === 'tool')) s.push({ ...simple('ffd', 'books', 'Farming for Dummies ×5', partCount(it, 'FARMING_FOR_DUMMIES'), 5, 'FARMING_FOR_DUMMIES', ctx, 3), why: '+1 Farming Fortune за книгу' });
  if (cls.kind === 'accessory') {
    const en = (it.upgrades || []).find(u => u.kind === 'enrichment');
    if (ENRICH_RARITIES.has(it.rarity) || en) {
      const p = ctx.priceOf(ENRICH_ID);
      s.push({
        key: 'enrichment', group: 'core', title: 'Accessory Enrichment', current: en ? 'есть' : 'нет', target: 'есть', done: !!en,
        cost: en ? 0 : p || null, parts: [{ id: ENRICH_ID, count: 1, price: p }], impact: 1.5, gain: { tuning: 1 },
        why: '+1 очко Tuning в Maxwell (Stats Tuning)', note: en ? null : 'ставится на наковальне на Legendary и Mythic аксессуар; купить на AH или у Elizabeth за 5 000 Bits',
      });
    }
    const rawUp = ctx.constants?.misc?.talisman_upgrades;
    const next = rawUp?.[it.id]?.[0] || nextUpgrade(it.id, upgradesFor(rawUp));
    if (next) {
      // сданную в Museum или Soulbound старую версию не продать: доплата — полная цена
      const sellOld = canSellCopy(it);
      const p = ctx.priceOf(next), own = sellOld ? (ctx.sellOf || ctx.priceOf)(it.id) : 0;
      const nextRarity = ctx.getItem(next)?.rarity;
      const mp = nextRarity ? (MP_BY_RARITY[RARITIES[Math.min(RARITIES.indexOf(nextRarity) + (it.recomb ? 1 : 0), 6)]] || 0) - (MP_BY_RARITY[it.rarity] || 0) : 0;
      s.push({ key: 'acc_upgrade', group: 'core', title: tx`Следующая версия: ${ctx.getItem(next)?.name || title(next)}`, current: it.name || it.id, target: ctx.getItem(next)?.name || next, done: false, cost: p ? Math.max(p - own, p * 0.1) : null, parts: [{ id: next, count: 1, price: p }], impact: 5, why: sellOld ? 'больше Accessory Power; старую версию можно продать' : 'больше Accessory Power; старая версия в Museum или Soulbound, её не продать', approx: true, ...mpGain(mp) });
    }
  }
  // Атрибуты на вещах и их объединение убраны в 0.23: теперь это осколки в Hunting Box (вики «Attributes», Trivia) — шагов для вещи нет
  return s;
}

function reforgeStep(it, cls, ctx) {
  // Аксессуары больше не перековываются: со времён Crimson Isle их заменили Accessory Powers в Maxwell (вики «Reforging»)
  if (cls.kind === 'accessory') return null;
  const r = bestReforge(it, cls, ctx);
  if (!r) return null;
  const done = !!r.current && (r.current.key === r.best.key || r.current.score >= r.best.score * 0.9); // разница до 10% — не повод перековывать
  const parts = r.best.stone ? [{ id: r.best.stone, count: 1, price: ctx.priceOf(r.best.stone) }] : [];
  const gainPct = r.current ? Math.max(0, 1 - r.current.score / r.best.score) : 1;
  return {
    key: 'reforge', group: 'core', title: tx`Reforge ${r.best.name}`, current: r.currentName || 'нет', target: r.best.name, done,
    cost: done ? 0 : r.best.cost, parts, impact: 2 + 7 * gainPct,
    note: [r.best.stone ? tx`камень ${title(r.best.stone)} + ${r.best.applyCost.toLocaleString('ru-RU')} монет у кузнеца` : tx`у Blacksmith: случайный ролл по ${BLACKSMITH_ROLL} монет, в среднем нужно несколько попыток`,
      r.alternatives[0] && tx`альтернатива: ${r.alternatives[0].name}`].filter(Boolean).join('; '),
    why: tx`лучшая по статам для роли «${ROLE_RU[cls.role] || cls.role}»`,
  };
}

// ---------- Питомцы ----------

function petSteps(p, ctx) {
  const s = [];
  const tierIdx = RARITIES.indexOf(p.tier);
  if (p.level < (p.maxLevel || 100)) {
    const maxed = ctx.petPriceOf(p.id, true), low = ctx.petPriceOf(p.id, false);
    s.push({ key: 'pet:level', group: 'core', title: tx`Уровень ${p.maxLevel || 100}`, current: tx`ур. ${p.level}`, target: String(p.maxLevel || 100), done: false,
      cost: maxed && low && maxed > low ? Math.round((maxed - low) * (1 - (p.level - 1) / ((p.maxLevel || 100) - 1))) : null, parts: [], impact: 8, approx: true,
      note: 'качать опытом (Exp Share, Taming, книги опыта) или оценка по разнице цен 1 и 100 ур. на аукционе' });
  } else s.push({ key: 'pet:level', group: 'core', title: tx`Уровень ${p.maxLevel || 100}`, current: tx`ур. ${p.level}`, target: String(p.maxLevel || 100), done: true, cost: 0, parts: [], impact: 8 });
  const [type] = String(p.id).split(';');
  let topTier = tierIdx;
  for (let t = tierIdx + 1; t <= 5; t++) if (ctx.getItem(tx`${type};${t}`)) topTier = t;
  if (topTier > tierIdx) {
    const next = RARITIES[tierIdx + 1];
    const tb = ctx.priceOf('PET_ITEM_TIER_BOOST');
    s.push({ key: 'pet:tier', group: 'core', title: tx`Редкость ${next}`, current: p.tier, target: RARITIES[topTier], done: false, cost: tb || null, parts: [{ id: 'PET_ITEM_TIER_BOOST', count: 1, price: tb }], impact: 6, note: 'Tier Boost (предмет) или улучшение у Kat в Hub' });
  }
  const held = p.heldItem;
  s.push({ key: 'pet:item', group: 'core', title: 'Предмет питомцу', current: held ? title(String(held).replace(/^PET_ITEM_/, '')) : 'нет', target: 'есть', done: !!held, cost: held ? 0 : null, parts: [], impact: 5,
    note: held ? null : 'по направлению: Minos Relic (+33% к статам питомца), Textbook, Exp Share для прокачки' });
  return s;
}

// ---------- Сборка плана ----------

/** Выгода шага: польза за потраченные монеты. Без цены — после оценённых, по пользе */
function priority(step) {
  if (step.cost == null) return step.impact / 50;
  return step.impact / (1 + step.cost / 1_000_000);
}

/**
 * План улучшений одного своего предмета (или питомца).
 * @returns {{ kind, role, roleRu, steps, todo, done, total, missingCost, unpriced, score }}
 */
export function planItemUpgrades(it, ctx) {
  const neuItem = ctx.getItem?.(it.id) || null;
  if (it.isPet || (it.type && it.tier && it.exp != null)) {
    const steps = petSteps(it, ctx);
    return finish({ kind: 'pet', role: null, steps });
  }
  const cls = classify(it, neuItem, ctx.member);
  const steps = [
    reforgeStep(it, cls, ctx),
    dungeonizeStep(it, cls, ctx),
    ...starSteps(it, cls, ctx),
    ...enchantSteps(it, cls, ctx),
    ...gemSteps(it, cls, ctx),
    ...extraSteps(it, cls, ctx),
  ].filter(Boolean);
  return finish({ kind: cls.kind, type: cls.type, role: cls.role, roleRu: ROLE_RU[cls.role] || null, steps });
}

function finish(plan) {
  const todo = plan.steps.filter(s => !s.done).sort((a, b) => Number(!!a.locked) - Number(!!b.locked) || priority(b) - priority(a));
  todo.forEach((s, i) => { s.order = i + 1; });
  const done = plan.steps.filter(s => s.done);
  const weight = plan.steps.reduce((n, s) => n + s.impact, 0) || 1;
  return {
    ...plan, steps: undefined, todo, done,
    total: plan.steps.length,
    missingCost: todo.reduce((n, s) => n + (s.cost || 0), 0),
    unpriced: todo.filter(s => s.cost == null).length,
    score: Math.round(done.reduce((n, s) => n + s.impact, 0) / weight * 100),
  };
}
