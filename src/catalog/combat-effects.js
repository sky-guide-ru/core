// Что в бою прибавляет вещь сверх строк статов в её лоре: чары, бонусы сетов и частей, reforge, перки питомцев, вещь на питомце.
// Факты — data/gear-enchant-facts.json (damage), armor-facts.json (combat), pet-facts.json (combat, heldItems); числа перков питомцев — petnums NEU,
// бонусы камней reforge — тексты reforgestones NEU. Здесь только чтение: какие прибавки есть у этого игрока.
//
// Прибавка — запись с готовыми числами: { name, vs?, with?, weapon?, place?, attacked? — когда действует; stats?, pct?, boost?, add?, times?, others?, taken?,
// crit?, swipe?, half?, cap?, raise?, derive?, byLevel?, petStats?, undeadArmor? — что даёт } (поля описаны в armor-facts.json → combat._about и pet-facts.json → $combat).
// Средние (раз в N ударов, доля времени) уже посчитаны.
// fight: true — копится или срабатывает только в бою (стаки, доля времени): в лист статов не идёт. Складывает прибавки applyEffects (calc/stats.js), урон считает calc/damage.js.
import ENCH from './data/gear-enchant-facts.json' with { type: 'json' };
import ARMOR from './data/armor-facts.json' with { type: 'json' };
import PETS from './data/pet-facts.json' with { type: 'json' };
import { SLOTS, KUUDRA_TIERS, KUUDRA_ARMOR_RE } from './armor.js';
import { petNumbers, petTier, PET_TIERS } from '../lib/pet-lore.js';

const F = ARMOR.combat;
const scale = (o, k) => Object.fromEntries(Object.entries(o).map(([s, v]) => [s, v * k]));
/** Текст игры без цветов и значков статов, пробелы — одиночные */
export const plainLore = s => String(s || '').replace(/§[0-9a-fk-or]/gi, '').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim();

/** Combat Stats (вики, Stats): их растит «+N% ко всем Combat Stats» — Superior, Renowned. Speed, Magic Find и Sea Creature Chance к ним не относятся */
export const COMBAT_STATS = ['health', 'defense', 'true_defense', 'strength', 'crit_chance', 'crit_damage', 'attack_speed', 'ferocity', 'swing_range', 'intelligence', 'ability_damage', 'health_regen', 'vitality', 'mending'];

// ---------- Чары ----------

/** Урон чары: { add | per, max, by | proc, every | ferocity; with?, vs? } (gear-enchant-facts.json → damage) или null */
export const enchantDamage = key => ENCH.damage[key] || null;
/** Чары оружия, которые в бою растят статы (Fatal Tempo: своя Ferocity +200%), — прибавками */
export const enchantEffects = (enchants = {}) => Object.keys(enchants).filter(k => enchants[k] && ENCH.damage[k]?.ferocity)
  .map(k => ({ name: k, fight: true, derive: [{ to: 'ferocity', by: 'ferocity', per: 100, gain: ENCH.damage[k].ferocity }] }));
/** Чара против типа моба на оружие этого вида: 'infernal' → 'smoldering', 'animal' → 'butcher'; null — такой нет */
export const enchantVs = type => Object.keys(ENCH.damage).find(k => ENCH.damage[k].vs?.[0] === type) || null;

// ---------- Типы мобов ----------

// Слово из текста игры («Deal +300% damage to Endermen») → тип моба; типы боссов Slayer — calc/slayer-bosses.js
const MOB_WORD = {
  endermen: 'ender', enderman: 'ender', ender: 'ender', undead: 'undead', zombies: 'undead', arthropod: 'arthropod', arthropods: 'arthropod', spiders: 'arthropod',
  infernal: 'infernal', blazes: 'infernal', wither: 'wither', skeletal: 'skeletal', animal: 'animal', animals: 'animal', wolves: 'animal',
};
/** Тип моба по слову из текста игры или null */
export const mobTypeOf = word => MOB_WORD[String(word || '').toLowerCase()] || null;

// ---------- Сеты и части ----------

/** Прибавка с посчитанными средними: за каждую часть (n), раз в every ударов, share времени */
function effect({ src, need, from, perPiece, set, ids, all, every = 1, share = 1, ...e }, n = 1) {
  const k = (perPiece ? n : 1) * share;
  return { ...e, ...(share < 1 ? { fight: true } : {}), ...(e.stats ? { stats: scale(e.stats, k) } : {}), ...(e.add ? { add: e.add * k / every } : {}) };
}

/** Стаки сета Kuudra (Dominus, Hydra Strike): полные, по младшему тиру надетых частей */
function stackEffect(family, worn) {
  const own = worn.map(id => KUUDRA_ARMOR_RE.exec(id)).filter(m => m?.[2] === family);
  if (own.length < 2) return [];
  const s = F.stacks[family], tier = Math.min(...own.map(m => KUUDRA_TIERS.findIndex(t => t.prefix === (m[1] || ''))));
  const { stats, add, swipe } = s.each[KUUDRA_TIERS[tier].key];
  return [{ name: s.name, with: s.with, fight: true, ...(stats ? { stats: scale(stats, s.max) } : {}), ...(add ? { add: (Array.isArray(add) ? add[own.length - 2] : add) * s.max } : {}), ...(swipe ? { swipe: swipe * (own.length - 1) } : {}) }];
}

/** Прибавки надетых вещей (броня или снаряжение): бонусы сетов и отдельных частей */
export function armorEffects(items = []) {
  const worn = [...new Set(items.map(it => String(it?.id || '').replace(/^STARRED_/, '')).filter(Boolean))], has = new Set(worn);
  const own = e => (e.set ? SLOTS.filter(s => has.has(`${e.set}_${s}`)) : e.ids.filter(id => has.has(id))).length;
  return [
    ...F.effects.map(e => [e, own(e)]).filter(([e, n]) => n >= (e.need || e.from || (e.all ? e.ids.length : 1))).map(([e, n]) => effect(e, n)),
    ...Object.keys(F.stacks).flatMap(f => stackEffect(f, worn)),
  ];
}

/** Часть «Undead»: её статы растит Living Dead (Zombie) */
export const isUndeadGear = it => (it?.lore || []).some(l => /This item is Undead/.test(plainLore(l)));

// ---------- Reforge ----------

const STAT_OF = s => s.trim().toLowerCase().replace(/ /g, '_');
// Способности камней reforge, которые работают в любом бою (текст NEU → прибавка); cata — уровень Catacombs игрока
const REFORGE_TEXT = [
  [/^Grants \+([\d.]+) ([A-Z][A-Za-z ]+?) per Catacombs/, (m, cata) => ({ stats: { [STAT_OF(m[2])]: m[1] * cata } })], // Ancient, Withered
  [/^Increases all Combat Stats by \+?([\d.]+)%/, m => ({ boost: +m[1] })], // Renowned
  [/^Grants \+([\d.]+)% Defense/, m => ({ pct: { defense: +m[1] } })], // Perfect
  [/^Crits have a chance to deal up to \+([\d.]+)% more/, m => ({ crit: m[1] / 2 })], // Fabled: от 0 до N, в среднем половина
  [/^Every (\d+)\w* melee hit on a mob deals \+([\d.]+)%/, m => ({ with: 'melee', add: m[2] / m[1] })], // Fanged
  [/^Take -([\d.]+)% Damage from ([A-Za-z]+) mobs/, m => ({ vs: [mobTypeOf(m[2])], taken: +m[1] })], // Undead, Cubic
];
/** Ключ reforge из её названия или из NBT вещи: «Jerry's» → jerrys */
export const modKey = s => String(s || '').toLowerCase().replace(/['’]/g, '').replace(/[\s-]+/g, '_');
/** Прибавка способности камня reforge: запись NEU reforgestones и уровень Catacombs → { name, stats | pct | boost | crit | add | taken } или null */
export function reforgeEffect(stone, cata = 0) {
  const text = plainLore(stone?.reforgeAbility);
  for (const [re, of] of REFORGE_TEXT) { const m = re.exec(text); if (m) return { name: stone.reforgeName, ...of(m, cata) }; }
  return null;
}
/** Прибавки reforge вещей; stones — neu.constants.reforgestones, cata — уровень Catacombs */
export function reforgeEffects(items = [], stones = null, cata = 0) {
  if (!stones) return [];
  const all = Object.values(stones);
  return items.filter(it => it?.reforge).map(it => reforgeEffect(all.find(s => modKey(s.nbtModifier || s.reforgeName) === modKey(it.reforge)), cata)).filter(Boolean);
}

// ---------- Питомцы ----------

/** Подставить числа перка вместо «{0}» и выбрать значение своей редкости; у этой редкости числа нет — null (перка нет) */
function perkNumbers(v, nums, tier) {
  if (typeof v === 'string' && /^\{\d+\}$/.test(v)) return nums?.[v.slice(1, -1)] ?? null;
  if (Array.isArray(v)) { const out = v.map(x => perkNumbers(x, nums, tier)); return out.includes(null) ? null : out; }
  if (!v || typeof v !== 'object') return v;
  if (Object.keys(v).every(k => PET_TIERS.includes(k))) return v[tier] ?? null;
  const out = Object.entries(v).map(([k, x]) => [k, perkNumbers(x, nums, tier)]);
  return out.some(([, x]) => x == null) ? null : Object.fromEntries(out);
}
const perksOf = (pet, petnums) => {
  const tier = petTier(pet), nums = petNumbers(petnums?.[pet?.type]?.[tier], pet?.level || 1);
  return nums ? (PETS.combat[pet.type] || []).map(p => perkNumbers(p, nums.otherNums, tier)).filter(Boolean) : [];
};
const digits = (n, cap) => (n > 0 ? String(Math.floor(Math.min(n, cap))).length : 0);

/** Прибавки перков питомца и вещи, которую он держит (потолок Speed); owner — игрок (банк кооператива для Legendary Treasure) */
export function petEffects(pet, petnums, owner = {}) {
  const raise = PETS.heldItems[pet?.heldItem]?.raise;
  return [...perksOf(pet, petnums).filter(p => !p.perDigit && !p.heldStats).map(({ perk, stacks = 1, bank, max, ...e }) => ({
    name: perk, ...e, ...(stacks > 1 ? { fight: true } : {}), ...(e.stats ? { stats: scale(e.stats, stacks) } : {}), ...(bank ? { add: Math.min(Math.floor((owner?.bank || 0) / 1e6) * bank, max) } : {}),
  })), ...(raise ? [{ name: pet.heldItem, raise }] : [])];
}

/**
 * Статы, которые питомец даёт игроку: свои (NEU petnums), за коллекцию (Golden Dragon) и от вещи, которую он держит.
 * @returns {{ own: Object, held: Object }}  own — статы самого питомца, held — прибавка вещи на нём
 */
export function petStatParts(pet, petnums, owner = {}) {
  const n = petNumbers(petnums?.[pet?.type]?.[petTier(pet)], pet?.level || 1);
  const own = {}, held = {};
  if (!n) return { own, held };
  const add = (to, k, v) => { to[k] = (to[k] || 0) + v; };
  for (const [k, v] of Object.entries(n.statNums || {})) add(own, k === 'BONUS_ATTACK_SPEED' ? 'attack_speed' : k.toLowerCase(), v);
  const perks = perksOf(pet, petnums);
  for (const p of perks) if (p.perDigit) for (const [k, v] of Object.entries(p.perDigit)) add(own, k, v * digits(Number(owner?.collections?.[p.collection]) || 0, p.cap));
  const item = PETS.heldItems[pet.heldItem];
  if (item) {
    for (const [k, v] of Object.entries(own)) { const pct = (item.all || 0) + (item.pct?.[k] || 0); if (pct) add(held, k, v * pct / 100); }
    for (const [k, v] of Object.entries(item.stats || {})) add(held, k, v);
    for (const p of perks) if (p.heldStats) for (const k of COMBAT_STATS) if (held[k]) held[k] *= 1 + p.heldStats / 100;
  }
  return { own, held };
}
