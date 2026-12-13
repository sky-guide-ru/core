// Статы игрока под занятие (сейчас — добыча гемов): лучшие из его вещей, а не только надетое.
// Броня, снаряжение и питомец — из всего Wardrobe, наборов снаряжения и питомцев (calc/kit.js buildKit),
// инструмент — лучший по лору из всего инвентаря, эндер-сундука, рюкзаков и хранилища; узлы HotM — по формулам
// дерева (guides/trees/data.js). Формулы скорости — вики «Mining Speed» и «Pristine» (hypixel-skyblock.fandom.com, 28.11.2026).
import { buildKit } from '../calc/kit.js';
import { itemStats } from '../calc/stats.js';
import { neuForCalc } from '../calc/power.js';
import { TREES } from '../guides/trees/data.js';
import { calc } from '../guides/trees/index.js';
import { tx } from '../../i18n/msg.js';
import { PET_TIERS } from '../nbt.js';

const strip = s => String(s || '').replace(/§[0-9a-fk-or]/gi, '').trim();
const fmt = n => Math.round(n).toLocaleString('ru-RU');

/** Инструменты, которыми копают гемы (Mithril-буры и Pickonimbus Ruby не берут). */
export const GEM_TOOL = /^(DIVAN_DRILL|GEMSTONE_DRILL_\d|TITANIUM_DRILL_\d|GEMSTONE_GAUNTLET|TITANIUM_DRILL_DR_X\d+)$/;

/** Все предметы игрока с лором: инвентарь, эндер-сундук, рюкзаки, хранилище. */
function poolItems(m) {
  const inv = m?.inv || {};
  return [...(inv.inventory || []), ...(inv.enderChest || []), ...(inv.vault || []), ...Object.values(inv.backpacks || {}).flat()].filter(it => it?.id);
}

const sum = (...objs) => objs.reduce((a, o) => { for (const [k, v] of Object.entries(o || {})) if (typeof v === 'number') a[k] = (a[k] || 0) + v; return a; }, {});

/** Бонусы узлов HotM к статам добычи гемов. */
export function hotmGemStats(m) {
  const nodes = m?.mining?.nodes || {};
  const env = id => ({ level: Number(nodes[id] || 0), potm: Number(m?.mining?.potm || 0) });
  const val = id => (Number(nodes[id] || 0) > 0 ? Number(calc(TREES.hotm[id]?.stats?.stat, env(id))) || 0 : 0);
  const boostDef = TREES.hotm.mining_speed_boost?.stats || {};
  // Mining Speed Boost — способность кирки, открыта с HotM 1 (узел в профиле часто не записан); hotm — объект уровня { level }
  const hotmLvl = Number(m?.mining?.hotm?.level ?? m?.mining?.hotm ?? 0) || 0;
  const hasBoost = Number(nodes.mining_speed_boost || 0) > 0 || hotmLvl >= 1;
  return {
    mining_speed: val('mining_speed') + val('speedy_mineman') + val('professional'),
    mining_fortune: val('mining_fortune') + val('fortunate_mineman'),
    gemstone_fortune: val('gem_lover'),
    pristine: val('mining_master'),
    boost: hasBoost ? Number(calc(boostDef.statBoost, env('mining_speed_boost'))) || 0 : 0,
    boostSec: hasBoost ? Number(calc(boostDef.statDuration, env('mining_speed_boost'))) || 0 : 0,
    professional: Number(nodes.professional || 0),
    nodes: Object.fromEntries(Object.entries(nodes).map(([k, v]) => [k, Number(v) || 0])),
    potm: Number(m?.mining?.potm || 0),
    hotmLvl,
  };
}

const gemScore = s => (s.mining_speed || 0) / 30 + (s.mining_fortune || 0) + (s.gemstone_fortune || 0) + (s.pristine || 0) * 40;

/**
 * Статы добычи гемов из лучших вещей игрока.
 * @returns {null | { speed, fortune, pristine, boost, boostSec, tool: {id, name}, armor, equip, pet, basis: Array<{text, item?}> }}
 */
export function gemMiningStats(m, constants = {}) {
  if (!m?.inv || m.inv.apiDisabled) return null;
  const tools = poolItems(m).filter(it => GEM_TOOL.test(it.id)).map(it => ({ it, st: itemStats(it.lore).world || {} }));
  if (!tools.length) return null;
  const tool = tools.sort((a, b) => gemScore(b.st) - gemScore(a.st))[0];
  let kit;
  try { kit = buildKit(m, neuForCalc(constants)); } catch { return null; }
  const pick = list => (list || []).slice().sort((a, b) => gemScore(b.stats) - gemScore(a.stats))[0] || null;
  const armor = pick(kit.armors), equip = pick(kit.equips), pet = pick(kit.pets);
  const h = hotmGemStats(m);
  const s = sum(kit.base, armor?.stats, equip?.stats, pet?.stats, tool.st, h);
  const speed = s.mining_speed || 0;
  const fortune = (s.mining_fortune || 0) + (s.gemstone_fortune || 0);
  const pristine = s.pristine || 0;
  const toolName = strip(tool.it.name) || tool.it.id;
  const basis = [
    { text: toolName, item: tool.it.id },
    armor?.set ? { text: armor.set } : null,
    pet?.pet ? { text: pet.label, item: `${pet.pet.type};${PET_TIERS.indexOf(pet.pet.tier)}` } : null,
    { text: tx`Mining Speed ${fmt(speed)}` },
    { text: tx`Fortune ${fmt(fortune)}` },
    pristine ? { text: tx`Pristine ${pristine.toLocaleString('ru-RU', { maximumFractionDigits: 1 })}` } : null,
    h.boost ? null : { text: 'без Mining Speed Boost', typical: true },
  ].filter(Boolean);
  return { speed, fortune, pristine, boost: h.boost, boostSec: h.boostSec, professional: h.professional, nodes: h.nodes, potm: h.potm, hotmLvl: h.hotmLvl, tool: { id: tool.it.id, name: toolName }, toolItem: tool.it, armorItems: armor?.items || [], armor: armor?.set || null, equip: equip?.label || null, pet: pet?.pet ? pet.label : null, petType: pet?.pet?.type || null, petStats: pet?.stats || {}, basis };
}

/**
 * Rough-эквивалент гемов в час (Flawed от Pristine пересчитаны в Rough).
 * Блок ломается за max(4, round(30 × прочность / Mining Speed)) тиков (20 тиков в секунду); Mining Speed Boost
 * действует boostSec из 120 с перезарядки. С блока 4 Rough (3–5), Pristine P% превращает дроп во Flawed (80 Rough),
 * Fortune умножает на (1 + F/100). 70% времени — копание, остальное — переходы между жилами.
 */
export function gemRoughPerHour(st, strength = 2500, extra = {}) {
  const speed = st.speed + (extra.speed || 0);
  const fortune = st.fortune + (extra.fortune || 0);
  const pristine = st.pristine + (extra.pristine || 0);
  const bps = sp => 20 / Math.max(4, Math.round(30 * strength / Math.max(1, sp)));
  const boosted = st.boost ? bps(speed * (1 + st.boost / 100)) : bps(speed);
  const dur = st.boost ? st.boostSec : 0;
  const avg = (dur * boosted + (120 - dur) * bps(speed)) / 120;
  return 3600 * 0.7 * avg * 4 * (1 + 0.79 * pristine) * (1 + fortune / 100);
}
