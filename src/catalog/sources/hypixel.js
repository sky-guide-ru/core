// Разбор ответа Hypixel /v2/resources/skyblock/items в поля карточки справочника. Чистые функции.
// Данные Hypixel берём как есть, только переименовываем ключи в наш стиль и переводим требования в узлы графа.

import { noAuction } from '../../lib/item-props.js';
import { obtainmentText } from '../neu-fixes.js';

const lower = s => String(s || '').toLowerCase();
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
export const roman = n => ROMAN[n] || String(n);

/** Ключи Hypixel, которые карточка понимает. Всё остальное отчёт покажет как «новые ключи». */
export const KNOWN_KEYS = new Set([
  'id', 'name', 'material', 'item_model', 'skin', 'color', 'durability', 'glowing', 'furniture', 'unstackable', 'description',
  'category', 'category_display', 'tier', 'stats', 'tiered_stats', 'npc_sell_price', 'motes_sell_price', 'soulbound', 'can_trade', 'can_auction',
  'museum', 'museum_data', 'requirements', 'catacombs_requirements', 'gemstone_slots', 'upgrade_costs', 'dungeon_item', 'dungeon_item_conversion_cost',
  'salvages', 'salvage', 'rarity_salvageable', 'salvageable_from_recipe', 'prestige', 'generator', 'generator_tier', 'experience', 'gear_score',
  'ability_damage_scaling', 'item_specific', 'obtainment', 'rift_obtainment', 'origin', 'can_recombobulate', 'can_have_power_scroll',
  'can_have_attributes', 'rift_transferrable', 'lose_motes_value_on_transfer', 'force_wipe_recomb', 'has_uuid', 'can_place', 'can_interact',
  'can_interact_right_click', 'can_interact_entity', 'can_burn_in_furnace', 'can_have_booster', 'components', 'enchantments', 'crystal',
  'sword_type', 'slayer_weapon', 'private_island', 'actionbar_resource', 'double_tap_to_drop', 'serializable', 'hide_from_api',
  'hide_from_viewrecipe_command', 'editioned', 'is_upgradeable_without_soulbinding', 'safari_only', 'recipes', 'rarity', 'game_stage',
]);

const TROPHY_RANK = { BRONZE: 'Novice', SILVER: 'Adept', GOLD: 'Expert', DIAMOND: 'Master' };
/** Звание из требования TROPHY_FISHING: у Odger за Trophy Fish — «Novice Trophy Fisher», у Researcher Ribery за Trophy Frogs — «Novice Frog Collector» */
export const trophyRank = r => `${TROPHY_RANK[r.reward] || cap(r.reward)} ${r.trophy_type === 'FROG' ? 'Frog Collector' : 'Trophy Fisher'}`;
/** Требование Hypixel → { node, type, text } (node — id узла графа, к которому ведёт ребро «требует») */
export function reqOf(r) {
  if (!r || !r.type) return null;
  switch (r.type) {
    case 'SKILL': return { type: 'skill', node: `skill:${lower(r.skill)}:${r.level}`, text: `${cap(r.skill)} ${r.level}` };
    case 'SLAYER': return { type: 'slayer', node: `slayer:${lower(r.slayer_boss_type)}:${r.level}`, text: `${cap(r.slayer_boss_type)} Slayer ${r.level}` };
    // Master Mode Hypixel пишет в dungeon_type (MASTER_CATACOMBS: Spirit Mask — M4, Dark Claymore — M7), а не в mode
    case 'DUNGEON_TIER': {
      const master = r.mode === 'MASTER' || /^master/i.test(r.dungeon_type || '');
      return { type: 'floor', node: `floor:${master ? 'M' : 'F'}${r.tier}`, text: master ? `Master Mode Floor ${roman(r.tier)}` : `${lower(r.dungeon_type) === 'catacombs' ? 'Catacombs ' : ''}Floor ${roman(r.tier)}` };
    }
    case 'DUNGEON_SKILL': return { type: 'catacombs', node: `catacombs:${r.level}`, text: `Catacombs ${r.level}` };
    case 'HEART_OF_THE_MOUNTAIN': return { type: 'hotm', node: `hotm:${r.tier}`, text: `HOTM ${r.tier}` };
    case 'GARDEN_LEVEL': return { type: 'garden', node: `garden:${r.level}`, text: `Garden ${r.level}` };
    case 'COLLECTION': return { type: 'collection', node: `collection:${r.collection}:${r.tier}`, text: `${cap(r.collection)} ${roman(r.tier)}` };
    case 'CRIMSON_ISLE_REPUTATION': return { type: 'reputation', node: `reputation:${lower(r.faction)}:${r.reputation}`, text: `${cap(r.faction)} ${r.reputation}` };
    // KUUDRA_COMPLETION без тира (NONE) — первое прохождение, то есть Basic
    case 'KUUDRA_COMPLETION': { const t = !r.kuudra_tier || /^none$/i.test(r.kuudra_tier) ? 'basic' : lower(r.kuudra_tier); return { type: 'kuudra', node: `kuudra:${t}`, text: `Kuudra ${cap(t)}` }; }
    // trophy_type FROG — звания Frog Collector у Researcher Ribery (Lotus Atoll), а не Trophy Fisher у Odger (вики Researcher Ribery)
    case 'TROPHY_FISHING': if (r.trophy_type === 'FROG' && TROPHY_RANK[r.reward]) return { type: 'trophy_frog', node: `trophy_frog:${lower(r.reward)}`, text: trophyRank(r) };
      return { type: 'trophy', node: `trophy:${lower(r.reward || r.trophy_type || 'any')}`, text: `Trophy Fishing ${cap(r.reward || r.trophy_type || '')}`.trim() };
    case 'TARGET_PRACTICE': return { type: 'target_practice', node: `target_practice:${lower(r.mode)}`, text: `Target Practice ${cap(r.mode)}` };
    // tier — номер этажа (босс этажа), amount — сколько раз его убить
    case 'DUNGEON_BOSS_COLLECTION': return { type: 'boss_collection', node: `boss_collection:${r.mode === 'MASTER' ? 'm' : 'f'}${r.tier}:${r.amount || 0}`, text: `Boss Collection ${r.mode === 'MASTER' ? 'M' : 'F'}${r.tier}: ${r.amount || 0}` };
    case 'ANY_OF': case 'ONE_OF': return { type: 'any_of', any: (r.requirements || []).map(reqOf).filter(Boolean), text: 'One of' };
    default: return { type: lower(r.type), node: `req:${lower(r.type)}`, raw: r, text: cap(r.type) };
  }
}
const cap = s => lower(s).split('_').map(w => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');

const TOKEN = /\{(\w+):([^}|]+)(?:\|[^}]*)?\}/g;
/** «Purchased from {npc:anita} in {zone:garden}.» → { text, refs:[{kind,id}] } */
export function obtainmentOf(s) {
  if (!s) return null;
  const refs = [];
  for (const m of String(s).matchAll(TOKEN)) refs.push({ kind: m[1], id: m[2] });
  const text = String(s).replace(TOKEN, (_, k, v) => cap(v)).replace(/%%[a-z_]+%%/g, '').trim();
  return { text, refs };
}

const costOf = c => c.type === 'ESSENCE' ? { essence: c.essence_type, amount: c.amount }
  : c.type === 'COINS' ? { coins: c.coins } : c.type === 'ITEM' ? { item: c.item_id, amount: c.amount || 1 } : { raw: c };

/** Поля карточки из записи Hypixel. Возвращает только то, что заполнено. */
/** Сеты музея у вещи: { SET: xp } из armor_set_donation_xp (до 18.12.2026) или из donation_xp объектом (после) */
export function museumSets(md) {
  const v = md?.armor_set_donation_xp ?? (md?.donation_xp && typeof md.donation_xp === 'object' ? md.donation_xp : null);
  return v && typeof v === 'object' && Object.keys(v).length ? v : null;
}

export function fromHypixel(h) {
  const c = {};
  const put = (k, v) => { if (v !== undefined && v !== null && !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)) c[k] = v; };
  put('name', h.name);
  put('rarity', h.tier === 'SUPREME' ? 'DIVINE' : h.tier); // SUPREME — старое имя DIVINE в API (Celestial Starstone)
  put('category', h.category);
  put('material', h.material);
  if (h.stats) put('stats', Object.fromEntries(Object.entries(h.stats).map(([k, v]) => [lower(k), v])));
  if (h.tiered_stats) put('tieredStats', Object.fromEntries(Object.entries(h.tiered_stats).map(([k, v]) => [lower(k), v])));
  const reqs = (h.requirements || []).map(reqOf).filter(Boolean);
  const cata = (h.catacombs_requirements || []).map(reqOf).filter(Boolean);
  put('requires', reqs);
  // catacombs_requirements действуют только внутри Dungeons (вне данжей Superior Dragon носят и без Catacombs 14 — вики
  // Superior_Dragon_Armor; так же считает calc/item-access.js), поэтому отдельно от requires: не замок вещи и не её этап
  put('dungeonRequires', cata.filter(x => !reqs.some(r => r.node === x.node)));
  put('gemSlots', (h.gemstone_slots || []).map(s => ({ type: s.slot_type, unlock: (s.costs || []).map(costOf), requires: s.requirements || undefined })));
  put('stars', (h.upgrade_costs || []).map(step => step.map(costOf)));
  // item — вещь Dungeons сразу; conversion — обычная вещь, которую Malik (Dungeon Hub) превращает в Dungeon item за Essence, необратимо:
  // без этого в Dungeons нет множителя Catacombs, а dungeonRequires действуют только после превращения (вики Dungeon_Items). Вместе в данных не бывают
  const conv = h.dungeon_item_conversion_cost;
  put('dungeon', { ...(h.dungeon_item ? { item: true } : {}), ...(conv ? { conversion: { essence: conv.essence_type, amount: conv.amount } } : {}) });
  put('salvage', (h.salvages || (h.salvage ? [h.salvage] : [])).map(s => s.essence_type ? { essence: s.essence_type, amount: s.amount } : { item: s.item_id, amount: s.amount }));
  if (h.prestige) put('prestige', { to: h.prestige.item_id, costs: (h.prestige.costs || []).map(costOf) });
  if (h.generator) put('minion', { type: h.generator, tier: h.generator_tier || null });
  put('skillXp', h.experience ? Object.fromEntries(Object.entries(h.experience).map(([k, v]) => [lower(k), v])) : null);
  put('gearScore', h.gear_score);
  put('abilityScaling', h.ability_damage_scaling);
  put('itemSpecific', h.item_specific);
  put('obtainment', obtainmentOf(obtainmentText(h.id, h.obtainment)));
  put('riftObtainment', obtainmentOf(h.rift_obtainment));
  const md = h.museum_data;
  // sets — записи-сеты брони, в которые входит вещь ({ SET: xp }; вещь бывает в двух сетах), mapped — синонимы (STARRED_X → X).
  // С выгрузки 18.12.2026 Hypixel пишет сеты не в armor_set_donation_xp, а в donation_xp объектом { SET: xp }: читаем оба вида
  const sets = museumSets(md);
  if (md) put('museum', { category: md.category, stage: md.game_stage, donationXp: typeof md.donation_xp === 'number' ? md.donation_xp : null, parent: md.parent && Object.keys(md.parent).length ? md.parent : null, sets, mapped: md.mapped_item_ids?.length ? md.mapped_item_ids : null });
  else if (h.museum) put('museum', { category: null });
  put('gameStage', md?.game_stage || h.game_stage);
  const flags = {};
  if (h.soulbound) flags.soulbound = h.soulbound;
  if (h.can_trade === false) flags.noTrade = true;
  // вещь Rift без метки Rift-Transferable из Rift не вынести, а аукциона и обмена там нет (вики: auctionable = no)
  if (noAuction(h)) flags.noAuction = true;
  if (h.can_recombobulate) flags.recomb = true;
  if (h.can_have_power_scroll) flags.powerScroll = true;
  if (h.can_have_attributes) flags.attributes = true;
  if (h.unstackable) flags.unstackable = true;
  if (h.origin) flags.origin = h.origin;
  if (h.furniture) flags.furniture = true;
  if (h.rift_transferrable) flags.riftTransfer = true;
  put('flags', flags);
  if (h.npc_sell_price) c.npcSell = h.npc_sell_price;
  if (h.motes_sell_price) c.motesSell = h.motes_sell_price;
  return c;
}
