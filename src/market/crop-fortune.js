// Farming Fortune по каждой культуре: общий (броня, Equipment, Farming, Anita) + инструмент этой культуры + Crop Upgrade.
// Раньше «Культуры» считали все культуры по одному числу — а у игрока Mk. III на Melon и Mk. I на Carrot дают разницу в разы.
// Чистые функции: профиль и цены приходят аргументами.
import { allStoredItems, itemType } from '../parse/gear.js';
import { ru } from '../../i18n/msg.js';
import { toolCrop } from '../catalog/tool-enchants.js';
import { slotContent, gemStat } from '../calc/gems.js';
import FACTS from '../catalog/data/farming-facts.json' with { type: 'json' };
import { GARDEN_PLOTS, memberGardenLevel } from '../parse/extras-view.js';
import EFFECTS from '../wiki/data/enchant-effects.json' with { type: 'json' };

/** Строка «… Fortune» в описании инструмента → id культуры из CROP_DATA */
const LORE_CROP = {
  'Wheat': 'WHEAT', 'Carrot': 'CARROT_ITEM', 'Potato': 'POTATO_ITEM', 'Pumpkin': 'PUMPKIN', 'Melon Slice': 'MELON', 'Melon': 'MELON',
  'Sugar Cane': 'SUGAR_CANE', 'Cactus': 'CACTUS', 'Cocoa Beans': 'INK_SACK:3', 'Nether Wart': 'NETHER_STALK', 'Mushroom': 'RED_MUSHROOM',
  'Sunflower': 'DOUBLE_PLANT', 'Moonflower': 'MOONFLOWER', 'Wild Rose': 'WILD_ROSE',
};
const CROP_LINE = new RegExp(`^(${Object.keys(LORE_CROP).sort((a, b) => b.length - a.length).join('|')}) Fortune: \\+([\\d.]+)`);

/** Ключи Crop Upgrades в профиле: новые — id предмета, старые — названия */
const UPG_KEYS = {
  CARROT_ITEM: ['CARROT'], POTATO_ITEM: ['POTATO'], 'INK_SACK:3': ['COCOA_BEANS'], NETHER_STALK: ['NETHER_WART'],
  RED_MUSHROOM: ['MUSHROOM_COLLECTION', 'MUSHROOM'], DOUBLE_PLANT: ['SUNFLOWER'],
};
/** Лучший инструмент культуры (Mk. III) — для совета «что поднять» */
export const TOP_TOOL = {
  WHEAT: 'THEORETICAL_HOE_WHEAT_3', CARROT_ITEM: 'THEORETICAL_HOE_CARROT_3', POTATO_ITEM: 'THEORETICAL_HOE_POTATO_3', PUMPKIN: 'PUMPKIN_DICER_3',
  MELON: 'MELON_DICER_3', SUGAR_CANE: 'THEORETICAL_HOE_CANE_3', CACTUS: 'CACTUS_KNIFE_3', 'INK_SACK:3': 'COCO_CHOPPER_3',
  NETHER_STALK: 'THEORETICAL_HOE_WARTS_3', RED_MUSHROOM: 'FUNGI_CUTTER_3', DOUBLE_PLANT: 'THEORETICAL_HOE_SUNFLOWER_3',
  MOONFLOWER: 'THEORETICAL_HOE_SUNFLOWER_3', WILD_ROSE: 'THEORETICAL_HOE_WILD_ROSE_3',
};
export const CROP_UPG_MAX = 9;
const ANITA_FF = 4, LEVEL_FF = 4, UPG_FF = 5;
/** Питомец, участки, бонус комплекта — справочник (farming-facts.json → fortune) */
const F = FACTS.fortune;
export const SET_BONUS = F.setBonus;

/** Лучший питомец для фарма из профиля: { ff — вместе с Green Bandana, name, bandana } */
export function farmingPet(member) {
  let best = { ff: 0, name: null, bandana: 0 };
  for (const p of member?.pets || []) {
    const per = F.pets[p?.type]?.perLevel[p.tier || 'LEGENDARY'];
    if (!per) continue;
    const bandana = p.heldItem === F.bandana.item ? F.bandana.perGardenLevel * (memberGardenLevel(member) || 0) : 0;
    const lvl = Number(p.level?.level ?? p.level) || 0, f = F.pets[p.type];
    if (lvl < (f.minLevel || 0)) continue; // Rose Dragon до 101 уровня — яйцо
    const ff = Math.round(per * lvl + (f.perLevelFarming?.[p.tier || 'LEGENDARY'] || 0) * lvl * (Number(member?.skills?.farming?.level) || 0)) + bandana;
    if (ff > best.ff) best = { ff, name: F.pets[p.type].name, bandana };
  }
  return best;
}
const PEST_LORE = /^Bonus Pest Chance: \+([\d.]+)/;
/**
 * Вещи игрока для Pests: Bonus Pest Chance из описаний и перерыв от Pesthunter.
 * Броня — та, в которой фармят (лучшая часть по Farming Fortune), Equipment — часть с большим Bonus Pest Chance, аксессуар — один лучший
 * (Pesthunter Badge, Ring, Artifact и Relic — ступени одной вещи). Питомец, Garden Chip, Sprayonator, осколки и Wriggling Larva не входят.
 * @returns {{ farm: number, equip: number, gear: string[] }} farm — броня и аксессуар, equip — Equipment, gear — части с перерывом
 */
export function pestGear(member, typeOf = itemType) {
  const armor = {}, equip = {}, cut = FACTS.pests.cooldown.gear;
  let acc = 0;
  for (const it of allStoredItems(member?.inv || {})) {
    if (it.pet) continue;
    const bpc = Number((it.lore || []).map(l => PEST_LORE.exec(clean(l))?.[1]).find(Boolean)) || 0;
    if (it.where === 'Accessory Bag') { acc = Math.max(acc, bpc); continue; }
    const type = String(typeOf(it) || ''), a = ARMOR_SLOT.exec(type)?.[1], e = EQUIP_SLOT.exec(type)?.[1];
    const ff = a ? loreFarmingFortune(it) : 0;
    if (a && ff > (armor[a]?.ff || 0)) armor[a] = { ff, bpc };
    if (e && bpc > (equip[e]?.bpc || 0)) equip[e] = { id: it.id, bpc };
  }
  const sum = o => Object.values(o).reduce((s, x) => s + x.bpc, 0);
  return { farm: sum(armor) + acc, equip: sum(equip), gear: Object.values(equip).map(x => x.id).filter(id => cut[id]) };
}
/** Farming Fortune питомца-цели (Legendary, 100 уровень) */
export const petFortune = (type, tier = 'LEGENDARY', level = 100) => Math.round((F.pets[type]?.perLevel[tier] || 0) * level);
/** Бонус комплекта по частям { слот: id }: 2 части — треть, 3 — две трети, 4 — весь */
export function setBonusOf(ids) {
  let out = 0;
  for (const [base, full] of Object.entries(F.setBonus)) {
    const k = Object.values(ids || {}).filter(id => String(id).startsWith(`${base}_`)).length;
    out = Math.max(out, k > 1 ? Math.round(full * (k - 1) / 3) : 0);
  }
  return out;
}

const ARMOR_SLOT = /\b(HELMET|CHESTPLATE|LEGGINGS|BOOTS)\b/;
const EQUIP_SLOT = /\b(NECKLACE|CLOAK|BELT|GLOVES|BRACELET)\b/;
const clean = s => String(s || '').replace(/§./g, '').trim();
const stripName = s => clean(s).replace(/^[^A-Za-z0-9]+/, '');

/** Первое число строки «Farming Fortune: +59 (+7) (+32)» */
export function loreFarmingFortune(it) {
  for (const l of it?.lore || []) {
    const m = /^Farming Fortune: \+([\d.]+)/.exec(clean(l));
    if (m) return Number(m[1]) || 0;
  }
  return 0;
}

/** { cropId: fortune } из строк «Melon Slice Fortune: +317» */
export function loreCropFortunes(it) {
  const out = {};
  for (const l of it?.lore || []) {
    const m = CROP_LINE.exec(clean(l));
    if (m) out[LORE_CROP[m[1]]] = Number(m[2]) || 0;
  }
  return out;
}

// Инструмент из Farming Toolkit приходит без описания (в API только ExtraAttributes), поэтому строк «… Fortune: +N» нет.
// Считаем то, что видно в данных, по вики:
//  - уровень Farming Tool: +4 Crop Fortune за уровень (вики, таблица Farming Tool Upgrades: 4 на 1-м … 200 на 50-м);
//  - Turbo-Crop: +5 за уровень, одна таблица на все 13 Turbo (вики «Turbo-Crop»; без проверки медалей Jacob — это потолок);
//  - Harvesting и Cultivating: Farming Fortune по таблицам вики (wiki/data/enchant-effects.json);
//  - Dedication: Crop Fortune за каждую Crop Milestone своей культуры (справочник tool-enchant-facts.json, вики «Dedication»),
//    если вехи известны (milestones);
//  - Farming for Dummies: +1 Farming Fortune за штуку; Peridot в слотах — по таблице камней (calc/gems.js).
// Реформа сюда не входит — поэтому это оценка (approx). Сходится с описанием настоящего Eclipse Sickle Mk. III: уровень 50 (200)
// + Turbo-Sunflower IV (20) + Dedication IV (92) = 312 Sunflower Fortune, с Turbo-Moonflower V (25) — 317 Moonflower Fortune.
const LORE_CROP_BY_NAME = { Sunflower: 'DOUBLE_PLANT', Moonflower: 'MOONFLOWER' };
const TOOL_LEVEL_CROP_FF = 4;
const effect = (key, lvl) => {
  const v = (EFFECTS[key] || (/^turbo_/.test(key) ? EFFECTS.turbo_wheat : null))?.values;
  return v && lvl > 0 ? Number(v[Math.min(lvl, v.length) - 1]) || 0 : 0;
};
/** @param {Record<string, number>} [milestones] id культуры (как в CROP_DATA) → номер Crop Milestone */
export function estimateToolFortunes(it, milestones = {}) {
  const tc = toolCrop(it?.id);
  if (!tc) return null;
  const ench = Object.fromEntries(Object.entries(it.enchants || {}).map(([k, v]) => [k.toLowerCase(), Number(v) || 0]));
  const level = Number(it.toolLevel) || 0;
  let toolFF = effect('harvesting', ench.harvesting) + effect('cultivating', ench.cultivating) + (Number((it.upgrades || []).find(u => u.id === 'FARMING_FOR_DUMMIES')?.count) || 0);
  for (const slot of Object.keys(it.gems || {})) {
    const c = slot === 'unlocked_slots' || slot.endsWith('_gem') ? null : slotContent(it.gems, slot);
    if (c?.gem === 'PERIDOT') toolFF += Number(gemStat('PERIDOT', c.quality, it.rarity, it.id)) || 0;
  }
  // У инструмента Sunflower две культуры (Sunflower и Moonflower), у остальных — одна
  const names = tc.name.split(' и ');
  const out = {};
  names.forEach((name, i) => {
    const crop = LORE_CROP[name] || LORE_CROP_BY_NAME[name];
    if (!crop) return;
    const turbo = tc.turbo[i] || tc.turbo[0];
    out[crop] = level * TOOL_LEVEL_CROP_FF + effect(turbo, ench[turbo]) + effect('dedication', ench.dedication) * (Number(milestones[crop]) || 0);
  });
  return { crops: out, toolFF, level };
}

const tierOf = id => { const m = /_(\d)$/.exec(id || ''); return m ? Number(m[1]) : 1; };

/**
 * Общий Farming Fortune по лучшему, что есть у игрока: лучшая часть брони и Equipment на каждый слот (из любого хранилища),
 * аксессуары из Accessory Bag, лучший питомец для фарма, Farming ×4, перк Anita ×4, участки Garden и бонус комплекта. Временные бонусы,
 * Personal Bests, Garden Chips, Garden Bestiary, Crop Analyzer и Account Upgrade не входят.
 * @returns {{ total: number, armor: number, equipment: number, level: number, anita: number, armorName: string|null }}
 */
export function generalFarmingFortune(member, typeOf = itemType) {
  const items = allStoredItems(member?.inv || {}).filter(it => !it.pet);
  const best = {}, bestId = {}, acc = {};
  let armorName = null, armorBest = 0;
  for (const it of items) {
    const ff = loreFarmingFortune(it);
    if (!ff) continue;
    // аксессуары в Accessory Bag работают все сразу (одинаковые — один раз)
    if (it.where === 'Accessory Bag') { acc[it.id] = Math.max(acc[it.id] || 0, ff); continue; }
    const type = String(typeOf(it) || '');
    const slot = (ARMOR_SLOT.exec(type) || EQUIP_SLOT.exec(type) || [])[1];
    if (!slot) continue;
    if (ff > (best[slot] || 0)) { best[slot] = ff; bestId[slot] = it.id; }
    if (slot === 'CHESTPLATE' && ff > armorBest) { armorBest = ff; armorName = stripName(it.name); }
  }
  const sum = re => Object.entries(best).filter(([k]) => re.test(k)).reduce((s, [, v]) => s + v, 0);
  const armor = sum(ARMOR_SLOT), equipment = sum(EQUIP_SLOT);
  const level = Number(member?.skills?.farming?.level || 0) * LEVEL_FF;
  const anitaLvl = Number(member?.jacob?.perks?.double_drops || 0);
  const anita = anitaLvl * ANITA_FF;
  const accessories = Math.round(Object.values(acc).reduce((a, v) => a + v, 0));
  const pet = farmingPet(member);
  const armorIds = Object.fromEntries(Object.entries(bestId).filter(([k]) => ARMOR_SLOT.test(k)));
  const setBonus = setBonusOf(armorIds);
  const plots = Math.min(GARDEN_PLOTS, Number(member?.garden?.unlockedPlots ?? member?.garden?.plotIds?.length) || 0) * F.plot;
  return { total: Math.round(armor + setBonus + equipment + accessories + level + anita + plots + pet.ff), setBonus, plots, pet: pet.ff, petName: pet.name, armor: Math.round(armor), equipment: Math.round(equipment), accessories, level, anita, anitaLvl, armorName, armorIds };
}

/** Номер Crop Milestone и сколько их всего: collected — собрано, steps — шаги из NEU (garden.crop_milestones). */
export function milestone(collected, steps) {
  let lvl = 0, acc = 0;
  for (const need of steps || []) { if (collected >= acc + need) { acc += need; lvl++; } else break; }
  return { level: lvl, max: (steps || []).length };
}
/** Crop Milestone по культурам CROP_DATA: { id: номер }. table — garden.crop_milestones из NEU. */
export function cropMilestones(member, crops, table) {
  const r = member?.garden?.resources || {};
  return Object.fromEntries(crops.map(c => [c.id, milestone(Number(r[c.id] ?? (c.id === 'RED_MUSHROOM' ? r.MUSHROOM_COLLECTION : 0)) || 0, table?.[c.key.toUpperCase()]).level]));
}

/**
 * Fortune по культурам.
 * @param {object} member
 * @param {string[]} cropIds id из CROP_DATA
 * @param {{ general?: number, typeOf?: Function, milestones?: Record<string, number> }} [o] general — общий Fortune вместо расчёта по снаряжению;
 *   milestones — Crop Milestone по культурам (для Dedication у инструментов из Toolkit, где нет описания)
 * @returns {{ general: object, crops: Record<string, { total, general, tool, toolFF, toolId, toolName, toolTier, upgrade, upgradeLvl }> }}
 */
export function cropFortunes(member, cropIds, o = {}) {
  const g = generalFarmingFortune(member, o.typeOf);
  const general = o.general != null && Number.isFinite(Number(o.general)) ? Number(o.general) : g.total;
  const tools = {};
  for (const it of allStoredItems(member?.inv || {})) {
    let cf = loreCropFortunes(it), toolFF = loreFarmingFortune(it), approx = false;
    // без описания (Farming Toolkit) — оценка по уровню инструмента и чарам
    if (!Object.keys(cf).length && !(it.lore || []).length) {
      const est = estimateToolFortunes(it, o.milestones);
      if (est) { cf = est.crops; toolFF = est.toolFF; approx = true; }
    }
    const keys = Object.keys(cf);
    if (!keys.length) continue;
    for (const id of keys) {
      const sum = cf[id] + toolFF;
      if (!tools[id] || sum > tools[id].crop + tools[id].toolFF) {
        tools[id] = { crop: cf[id], toolFF, id: it.id, name: stripName(it.name), approx, where: it.where };
      }
    }
  }
  const cu = member?.garden?.cropUpgrades || {};
  const upgOf = id => Number(cu[id] ?? (UPG_KEYS[id] || []).map(k => cu[k]).find(v => v != null) ?? 0) || 0;
  const crops = {};
  for (const id of cropIds) {
    const t = tools[id];
    const lvl = Math.min(CROP_UPG_MAX, upgOf(id));
    const tool = t ? Math.round(t.crop) : 0, toolFF = t ? Math.round(t.toolFF) : 0;
    crops[id] = {
      total: Math.round(general + tool + toolFF + lvl * UPG_FF), general: Math.round(general), tool, toolFF,
      toolId: t?.id || null, toolName: t?.name || null, toolTier: t ? tierOf(t.id) : 0, upgrade: lvl * UPG_FF, upgradeLvl: lvl,
      ...(t?.approx ? { toolApprox: true } : {}),
    };
  }
  return { general: { ...g, used: Math.round(general), custom: general !== g.total }, crops };
}

/**
 * Что поднять дальше для культуры: Crop Upgrade до максимума и инструмент до Mk. III.
 * Прибавка в час — от нынешнего дохода культуры: дроп растёт как (100 + Fortune).
 * @param {{ id, perHour }} row строка cropProfits
 * @param {object} f запись cropFortunes().crops[id]
 * @param {{ price?(id): number, mk3Fortune?: number }} o mk3Fortune — сколько даёт Mk. III на других культурах игрока
 */
export function cropNextSteps(row, f, o = {}) {
  const out = [];
  if (!row || !f || !(row.perHour > 0)) return out;
  const gainOf = add => row.perHour * add / (100 + f.total);
  if (f.upgradeLvl < CROP_UPG_MAX) {
    const add = (CROP_UPG_MAX - f.upgradeLvl) * UPG_FF;
    out.push({ kind: 'upgrade', crop: row.id, from: f.upgradeLvl, to: CROP_UPG_MAX, fortune: add, cost: 0, currency: 'Brass', gain: Math.round(gainOf(add)) });
  }
  const top = TOP_TOOL[row.id];
  if (top && f.toolTier < 3) {
    const target = o.mk3Fortune || 250;
    const add = Math.max(0, target - f.tool);
    const cost = Math.max(0, (o.price?.(top) || 0) - (f.toolId ? o.price?.(f.toolId) || 0 : 0));
    const gain = gainOf(add);
    if (add > 0) out.push({ kind: 'tool', crop: row.id, from: f.toolId, to: top, fortune: Math.round(add), cost: Math.round(cost), currency: 'coins', gain: Math.round(gain), payback: cost && gain > 0 ? Math.round(cost / gain * 10) / 10 : null, approx: true });
  }
  return out;
}

/** Типичный Fortune культуры у Mk. III игрока (медиана), иначе null */
export function mk3Fortune(fortunes) {
  const v = Object.values(fortunes || {}).filter(f => f.toolTier >= 3).map(f => f.tool).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : null;
}

/** Подпись общего Fortune: из чего он сложен */
export const generalNote = g => [g.armorName, g.equipment ? 'Equipment' : null, g.accessories ? ru`аксессуары +${g.accessories}` : null, g.petName ? ru`${g.petName} +${g.pet}` : null, g.level ? ru`Farming ${g.level / LEVEL_FF}` : null, g.anitaLvl ? ru`Anita ${g.anitaLvl}/15` : null, g.plots ? ru`участки +${g.plots}` : null].filter(Boolean).join(', ');
