// Карточка вещи: склейка Hypixel + NEU в одну запись. По каждому полю запоминаем, откуда оно (card.from).
import { fromHypixel } from './sources/hypixel.js';
import fs from 'node:fs';
const STAT_FACTS = JSON.parse(fs.readFileSync(new URL('./data/stat-facts.json', import.meta.url), 'utf8'));
import { fromNeu } from './sources/neu.js';

const SLOT = {
  HELMET: 'helmet', CHESTPLATE: 'chest', LEGGINGS: 'legs', BOOTS: 'boots', NECKLACE: 'necklace', CLOAK: 'cloak', BELT: 'belt',
  GLOVES: 'gloves', BRACELET: 'gloves', ACCESSORY: 'accessory', HATCESSORY: 'helmet', PET: 'pet',
  SWORD: 'weapon', LONGSWORD: 'weapon', BOW: 'weapon', WAND: 'weapon', GAUNTLET: 'weapon', FISHING_WEAPON: 'weapon',
  PICKAXE: 'tool', DRILL: 'tool', AXE: 'tool', HOE: 'tool', FARMING_TOOL: 'tool', SHOVEL: 'tool', SHEARS: 'tool', FISHING_ROD: 'tool',
  SPADE: 'tool', CHISEL: 'tool', VACUUM: 'tool', LASSO: 'tool', FISHING_NET: 'tool', WATERING_CAN: 'tool',
};
const KIND = {
  helmet: 'armor', chest: 'armor', legs: 'armor', boots: 'armor', necklace: 'equipment', cloak: 'equipment', belt: 'equipment',
  gloves: 'equipment', accessory: 'accessory', pet: 'pet', weapon: 'weapon', tool: 'tool',
};

/** Одна редкость в разном написании: «VERY SPECIAL» = VERY_SPECIAL, SUPREME — старое имя DIVINE, UNOBTAINABLE у Hypixel = ADMIN у NEU */
const RARITY_SAME = { SUPREME: 'DIVINE', UNOBTAINABLE: 'ADMIN' };
export function rarityKey(r) {
  const k = String(r || '').trim().toUpperCase().replace(/\s+/g, '_');
  return RARITY_SAME[k] || k;
}

/** Вид вещи по категории/типу и id */
export function kindOf(id, category) {
  const cat = String(category || '').toUpperCase().replace(/^DUNGEON\s+/, '').replace(/\s+/g, '_');
  const slot = SLOT[cat] || null;
  let kind = slot ? KIND[slot] : null;
  if (!kind) {
    if (/^[A-Z0-9_]+;\d+$/.test(id) && /^ATTRIBUTE_SHARD_/.test(id)) kind = 'shard';
    else if (/^[A-Z0-9_]+;\d+$/.test(id) && cat === 'PET') kind = 'pet';
    else if (/_RUNE;\d+$/.test(id)) kind = 'rune';                 // руны — не книги чар
    else if (/^POTION_[A-Z0-9_]+;\d+$/.test(id)) kind = 'potion';  // зелья по уровням — тоже не книги
    else if (/^[A-Z0-9_]+;\d+$/.test(id)) kind = 'enchant_book';
    else if (cat === 'REFORGE_STONE') kind = 'reforge_stone';
    else if (cat === 'COSMETIC' || /^(PARTY_HAT|BALLOON_HAT|DYE_)/.test(id)) kind = 'cosmetic';
    else if (/_GENERATOR_\d+$/.test(id)) kind = 'minion';
    else if (cat === 'PET_ITEM') kind = 'pet_item';
    else if (cat && !/^(NONE|ITEM)$/.test(cat)) kind = cat.toLowerCase();
    else kind = 'material';
  }
  return { slot, kind };
}

/**
 * @param {string} id
 * @param {object|null} h  запись Hypixel items
 * @param {object|null} n  предмет NEU (parseItem)
 */
export function makeCard(id, h, n) {
  const H = h ? fromHypixel(h) : {}, N = n ? fromNeu(n) : {};
  const card = { id }, from = {};
  const pick = (k, ...order) => {
    for (const [src, obj, key = k] of order) {
      const v = obj[key];
      if (v !== undefined && v !== null && !(typeof v === 'object' && !Object.keys(v).length)) { card[k] = v; from[k] = src; return; }
    }
  };
  pick('name', ['hypixel', H], ['neu', N]);
  pick('rarity', ['hypixel', H], ['neu', N]);
  // Hypixel пишет NONE/ITEM, когда тип не задан, — тогда тип из лора NEU точнее
  if (/^(NONE|ITEM)$/i.test(H.category || '') && N.type) delete H.category;
  pick('category', ['hypixel', H], ['neu', N, 'type']);
  // Hypixel не пишет редкость COMMON (поле tier просто пропущено)
  if (!card.rarity && h) { card.rarity = 'COMMON'; from.rarity = 'hypixel'; }
  pick('stats', ['hypixel', H], ['neu', N]);
  // статы, которых нет у Hypixel (Shot Cooldown, Swing Range, новые Fortune), — из лора NEU
  if (from.stats === 'hypixel' && N.stats) {
    const extra = Object.entries(N.stats).filter(([k]) => card.stats[k] == null);
    if (extra.length) { card.stats = { ...card.stats, ...Object.fromEntries(extra) }; from.stats = 'hypixel+neu'; }
  }
  // Поправки редкости и статов по вики (data/stat-facts.json)
  const { rarity: rarityFix, ...statFix } = STAT_FACTS[id] || {};
  if (rarityFix) { card.rarity = rarityFix; from.rarity = 'wiki'; }
  if (card.stats && Object.keys(statFix).length) { card.stats = { ...card.stats, ...statFix }; from.stats = (from.stats || '') + '+wiki'; }
  // Спор источников: что NEU говорит иначе, чем Hypixel (редкость, статы). Победившее значение — в карточке, проигравшее — в card.alt,
  // чтобы владелец видел спор и мог решить сам (catalog/disputes.js). Разное написание одной редкости спором не считается.
  const alt = {};
  // что поправлено по вики (STAT_FACTS), не спор: значение уже сверено
  if (H.rarity && N.rarity && !rarityFix && rarityKey(H.rarity) !== rarityKey(N.rarity)) alt.rarity = { neu: N.rarity };
  if (H.stats && N.stats) {
    const d = Object.fromEntries(Object.entries(H.stats).filter(([k, v]) => N.stats[k] != null && N.stats[k] !== v && statFix[k] == null).map(([k]) => [k, N.stats[k]]));
    if (Object.keys(d).length) alt.stats = { neu: d };
  }
  for (const k of ['tieredStats', 'requires', 'dungeonRequires', 'gemSlots', 'stars', 'dungeon', 'salvage', 'prestige', 'minion', 'skillXp', 'gearScore', 'abilityScaling',
    'itemSpecific', 'obtainment', 'riftObtainment', 'museum', 'gameStage', 'flags', 'npcSell', 'motesSell', 'material']) pick(k, ['hypixel', H]);
  for (const k of ['abilities', 'effects', 'setBonus', 'wiki', 'craftReqText', 'slayerReq']) pick(k, ['neu', N]);
  // урон способности растёт от Intelligence: урон × (1 + Intelligence / 100 × scaling); scaling — из Hypixel, иначе 1
  for (const a of card.abilities || []) if (a.damage) { a.scalesWith = 'intelligence'; a.scaling = card.abilityScaling ?? 1; }
  if (!card.requires && N.requires) { card.requires = N.requires; from.requires = 'neu'; }
  // soulbound: хватит любого из источников (Hypixel иногда не ставит флаг, лор NEU — ставит)
  if (!card.flags?.soulbound && N.soulbound) { card.flags = { ...card.flags, soulbound: N.soulbound }; from.flags = from.flags || 'neu'; }
  Object.assign(card, kindOf(id, card.category));
  if (N.type === 'POWER STONE') card.kind = 'power_stone';
  if (N.isPet && card.kind === 'enchant_book') { card.kind = 'pet'; card.slot = 'pet'; }  // «[Lvl {LVL}] Bingo» — питомец без типа в лоре
  card.in = [h && 'hypixel', n && 'neu'].filter(Boolean);
  card.from = from;
  if (Object.keys(alt).length) card.alt = alt;
  card.sources = [];
  return card;
}

/** Набор брони по id: X_HELMET, X_CHESTPLATE, X_LEGGINGS, X_BOOTS → «X» (если частей ≥ 2) */
export function armorSets(cards) {
  const parts = new Map();
  for (const c of cards.values()) {
    const m = /^(.+)_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.exec(c.id);
    if (!m || c.kind !== 'armor') continue;
    if (!parts.has(m[1])) parts.set(m[1], []);
    parts.get(m[1]).push(c.id);
  }
  return new Map([...parts].filter(([, v]) => v.length >= 2));
}
