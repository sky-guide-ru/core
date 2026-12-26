// Usage requirements, not recipe unlocks. Live Hypixel item resource first (lib/item-props.js), the shipped snapshot without it;
// an instance's lore takes precedence for floor-dependent dungeon drops.
import DATA from './data/item-requirements.json' with { type: 'json' };
import { collProgress } from '../market/requirements.js';
import { wearReqs } from './wear-requirements.js';
import { tx } from '../../i18n/msg.js';
import { memberGardenLevel } from './garden-level.js';
import { resourceReqs } from '../lib/item-props.js';
import { trophyRank } from '../catalog/sources/hypixel.js';

const title = s => String(s || '').toLowerCase().replace(/(?:^|_)(\w)/g, (_, c) => ` ${c.toUpperCase()}`).trim();
const result = (key, text, have, need) => ({ key, text, ok: have == null ? null : Number(have) >= need });
// этажа нет среди пройденных — это ноль побед, а не «в профиле не видно»
const runs = (floors, tier) => (floors ? Number(floors[tier]) || 0 : null);
const classKey = s => String(s || '').toLowerCase().replace('berserker', 'berserk');
function structured(r, m) {
  const level = r.level ?? r.tier;
  switch (r.type) {
    case 'SKILL': return result(`skill:${String(r.skill).toLowerCase()}`, `${title(r.skill)} ${level}`, m?.skills?.[String(r.skill).toLowerCase()]?.level, level);
    case 'DUNGEON_SKILL': return result('skill:catacombs', `Catacombs ${level}`, m?.dungeons?.catacombs?.level, level);
    case 'DUNGEON_CLASS': return result(`class:${classKey(r.dungeon_class)}`, `${title(r.dungeon_class)} ${level}`, m?.dungeons?.classes?.[classKey(r.dungeon_class)]?.level, level);
    case 'SLAYER': return result(`slayer:${r.slayer_boss_type}`, `${title(r.slayer_boss_type)} Slayer ${level}`, m?.slayers?.[r.slayer_boss_type]?.level ?? (m?.slayers ? 0 : null), level);
    case 'DUNGEON_TIER': {
      const master = /MASTER/i.test(r.dungeon_type), key = `${master ? 'M' : 'F'}${r.tier}`;
      return result(`floor:${key}`, tx`пройти ${key}`, runs(master ? m?.dungeons?.masterFloors : m?.dungeons?.floors, r.tier), 1);
    }
    case 'DUNGEON_BOSS_COLLECTION': return result(`boss:${r.tier}`, tx`${title(r.dungeon_type)} ${r.tier}: побед ${r.amount}`, runs(m?.dungeons?.floors, r.tier), r.amount);
    case 'HEART_OF_THE_MOUNTAIN': return result('hotm', `Heart of the Mountain ${r.tier}`, m?.mining?.hotm?.level, r.tier);
    case 'GARDEN_LEVEL': return result('garden', `Garden ${level}`, memberGardenLevel(m), level);
    case 'KUUDRA_COMPLETION': {
      const tier = ({ NONE: 'basic', HOT: 'hot', BURNING: 'burning', FIERY: 'fiery', INFERNAL: 'infernal' })[r.kuudra_tier];
      return result(`kuudra:${tier}`, tx`пройти Kuudra ${title(tier)}`, m?.crimson?.kuudra?.[tier], 1);
    }
    case 'CRIMSON_ISLE_REPUTATION': return result(`reputation:${r.faction}`, `${title(r.faction)} ${r.reputation}`, /BARBAR/i.test(r.faction) ? m?.crimson?.barbarianRep : m?.crimson?.mageRep, r.reputation);
    case 'COLLECTION': {
      return result(`collection:${r.collection}`, tx`коллекция ${title(r.collection)} ${r.tier}`, collProgress(m, r.collection)?.tier, r.tier);
    }
    case 'PROFILE_TYPE': return { key: 'profile', text: title(r.profile_type), ok: r.profile_type === 'ISLAND' ? ['island', 'stranded'].includes(m?.gameMode) : String(m?.gameMode || 'normal').toUpperCase() === r.profile_type };
    case 'ANY_OF': case 'ONE_OF': {
      const checks = (r.requirements || []).map(x => structured(x, m));
      return { key: JSON.stringify(r), text: checks.map(c => c.text).join(tx` или `), ok: checks.some(c => c.ok === true) ? true : checks.some(c => c.ok == null) ? null : false };
    }
    case 'CHOCOLATE_FACTORY': return result('chocolate', `Chocolate Factory ${level}`, m?.extras?.chocolate?.prestige, level);
    case 'TROPHY_FISHING': {
      // Лавовые награды Odger (Hunter Armor): API хранит номера полученных наград 1..4 (Bronze..Diamond)
      const n = ({ BRONZE: 1, SILVER: 2, GOLD: 3, DIAMOND: 4 })[r.reward];
      const got = r.trophy_type === 'LAVA' && n && Array.isArray(m?.fishing?.trophyFish?.rewards) ? m.fishing.trophyFish.rewards.map(Number).includes(n) : null;
      return { key: JSON.stringify(r), text: trophyRank(r), ok: got };
    }
    case 'TARGET_PRACTICE': return { key: JSON.stringify(r), text: `Target Practice ${r.mode}`, ok: null };
    case 'CHAPTER_TIER': return { key: JSON.stringify(r), text: `${title(r.chapter)} ${r.tier}`, ok: null };
    case 'EASTER_RABBIT': return { key: JSON.stringify(r), text: `Hoppity: ${title(r.rabbit)}`, ok: null };
    case 'MELODY_HAIR': return { key: 'melody', text: tx`завершить песни Melody`, ok: null };
    case 'PROFILE_AGE': return { key: 'age', text: tx`возраст профиля: ${r.minimum_age} ${title(r.minimum_age_unit)}`, ok: null };
    default: return { key: JSON.stringify(r), text: tx`требование предмета не подтверждено`, ok: null };
  }
}
function loreKey(raw) {
  const skill = raw.match(/^(\w+) Skill /i);
  if (skill) return `skill:${skill[1].toLowerCase()}`;
  const slayer = raw.match(/^(\w+) Slayer /i);
  if (slayer) return `slayer:${({ revenant: 'zombie', tarantula: 'spider', sven: 'wolf', voidgloom: 'enderman', inferno: 'blaze' })[slayer[1].toLowerCase()] || slayer[1].toLowerCase()}`;
  const cls = raw.match(/^(?:Dungeon )?(\w+) Class /i);
  if (cls) return `class:${classKey(cls[1])}`;
  return raw;
}

export function itemAccess(item, member, { items, where = 'world', collections } = {}) {
  const meta = items?.get?.(item?.id), fallback = resourceReqs(item?.id) || DATA.items[item?.id] || {};
  const resource = item?.requirements ? item : meta?.requirements ? meta : fallback;
  const conditional = meta?.catacombs_requirements || fallback.catacombs_requirements || [];
  const converted = item?.dungeonized === true || /\bDUNGEON\b/.test(String((item?.lore || []).at(-1) || '').replace(/§./g, ''));
  const checks = new Map();
  const fromLore = lore => wearReqs(lore, member, collections).map(c => ({ ...c, key: loreKey(c.raw) }));
  const instance = fromLore(item?.lore), instanceKeys = new Set(instance.map(c => c.key));
  for (const r of [...(resource.requirements || []), ...(where === 'dungeon' && converted ? conditional : [])]) {
    const check = structured(r, member); checks.set(check.key, check);
  }
  // NEU provides requirements when the personal inventory API omits its warning.
  // Do not replace a concrete instance's tier with the generic NEU mob-drop tier.
  if (!(resource.requirements || []).length) for (const c of fromLore(meta?.lore)) if (!checks.has(c.key) && !instanceKeys.has(c.key)) checks.set(c.key, c);
  for (const c of instance) {
    const types = (resource.requirements || []).map(r => r.type);
    if (/^Any of the following:/i.test(c.raw) && types.some(t => t === 'ANY_OF' || t === 'ONE_OF')) continue;
    if (c.ok == null && / Collection /.test(c.raw) && types.includes('COLLECTION')) continue;
    checks.set(c.key, c);
  }
  if ((where !== 'dungeon' || !converted) && conditional.length && !(resource.requirements || []).some(r => r.type === 'DUNGEON_SKILL')) checks.delete('skill:catacombs');
  const requirements = [...checks.values()], missing = requirements.filter(c => c.ok !== true);
  return { ok: !missing.length, requirements, missing };
}
