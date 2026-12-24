// Статы игрока под занятие (сейчас — добыча гемов).
// Два набора: «лучшее из имеющегося» (инструмент, броня, снаряжение и питомец из всех мест хранения) и «сейчас надето»
// (надетая броня и снаряжение, активный питомец, лучший инструмент из инвентаря; из рюкзака не берём).
// Узлы HotM — по формулам дерева (guides/trees/data.js). Факты, которых нет в статах NEU (перки питомцев с условием,
// Lapidary, способности кирки на гемах, зоны гемов), — в справочнике catalog/data/mining-facts.json.
// Формулы — вики Mining_Speed (тики), Pristine (Rough-эквивалент), Gemstone_Spread (14.12.2026).
import { buildKit } from '../calc/kit.js';
import { itemStats } from '../calc/stats.js';
import { neuForCalc } from '../calc/power.js';
import { gemStat, slotContent, GEM_STAT } from '../calc/gems.js';
import { TREES } from '../guides/trees/data.js';
import { calc, activeNodes, disabledNodes } from '../guides/trees/index.js';
import { tx } from '../../i18n/msg.js';
import { PET_TIERS } from '../nbt.js';
import FACTS from '../catalog/data/mining-facts.json' with { type: 'json' };

export const MINING_FACTS = FACTS;
const strip = s => String(s || '').replace(/§[0-9a-fk-or]/gi, '').trim();
const fmt = n => Math.round(n).toLocaleString('ru-RU');
const fmt1 = n => Number(n).toLocaleString('ru-RU', { maximumFractionDigits: 1 });

/** Инструменты, которыми копают гемы (Mithril-буры и Pickonimbus Ruby не берут). */
export const GEM_TOOL = /^(DIVAN_DRILL|GEMSTONE_DRILL_\d|TITANIUM_DRILL_\d|GEMSTONE_GAUNTLET|TITANIUM_DRILL_DR_X\d+)$/;
export const isDrill = id => /DRILL/.test(String(id || ''));
/** Gemstone Infusion работает на дрелях и на Gemstone Gauntlet (вики, HotM Tier 10 Gemstone Infusion). */
export const infusable = id => isDrill(id) || id === 'GEMSTONE_GAUNTLET';

/** Все предметы игрока с лором и местом: инвентарь (с собой) или хранение (эндер-сундук, рюкзаки, хранилище). */
function poolItems(m) {
  const inv = m?.inv || {};
  const at = (list, where) => (list || []).filter(it => it?.id).map(it => ({ it, where }));
  return [...at(inv.inventory, 'inventory'), ...at(inv.enderChest, 'storage'), ...at(inv.vault, 'storage'), ...at(Object.values(inv.backpacks || {}).flat(), 'storage')];
}

const sum = (...objs) => objs.reduce((a, o) => { for (const [k, v] of Object.entries(o || {})) if (typeof v === 'number') a[k] = (a[k] || 0) + v; return a; }, {});
const pick4 = s => ({ mining_speed: s?.mining_speed || 0, mining_fortune: s?.mining_fortune || 0, gemstone_fortune: s?.gemstone_fortune || 0, pristine: s?.pristine || 0,
  ...(s?.dwarven_metal_fortune ? { dwarven_metal_fortune: s.dwarven_metal_fortune } : {}), ...(s?.mining_spread ? { mining_spread: s.mining_spread } : {}) });

/** Бонусы узлов HotM к статам добычи гемов и способности кирки: открыта, выбрана (из API). */
export function hotmGemStats(m, bonus = 0) {
  const raw = m?.mining?.nodes || {}, nodes = activeNodes(raw);
  // bonus — Blue Cheese Goblin Omelette в бура: +1 уровень всем открытым перкам HotM, сверх предела (вики)
  const env = id => ({ level: Number(nodes[id] || 0) + (Number(nodes[id] || 0) > 0 ? bonus : 0), potm: Number(m?.mining?.potm || 0) });
  const val = id => (Number(nodes[id] || 0) > 0 ? Number(calc(TREES.hotm[id]?.stats?.stat, env(id))) || 0 : 0);
  const hotmLvl = Number(m?.mining?.hotm?.level ?? m?.mining?.hotm ?? 0) || 0;
  const boostDef = TREES.hotm.mining_speed_boost?.stats || {};
  const infDef = TREES.hotm.gemstone_infusion?.stats || {};
  // Способность «открыта» по дереву: работает та, что выбрана, а не по выключателю перка
  const unlocked = id => Number(raw[id] || 0) > 0;
  // Выбранная способность: в API selected_ability.mining (parse/profile.js → mining.ability); нет поля — не знаем
  const selected = m?.mining?.ability ? String(m.mining.ability).toLowerCase() : null;
  return {
    mining_speed: val('mining_speed') + val('speedy_mineman') + val('professional'),
    // Professional действует только на гемах и не входит в /stats: Mining Speed Boost его не умножает (вики MSB)
    gemOnlySpeed: val('professional'),
    mining_fortune: val('mining_fortune') + val('fortunate_mineman'),
    gemstone_fortune: val('gem_lover'),
    // Только Dwarven Metals: Metal Head (Fortune), Strong Arm (Mining Speed), Efficient Miner (Mining Spread — любые блоки, кроме гемов)
    dwarven_metal_fortune: val('metal_head') + FACTS.metals.perks.dwarven_expertise.perLevel * (Number(m?.perks?.dwarven_expertise) || 0),
    metalSpeed: val('strong_arm'),
    mining_spread: val('efficient_miner'),
    pristine: val('mining_master'),
    // Уровень способности: 1, с Core of the Mountain 2 — 2, Blue Cheese +1 (уровень 3: MSB 300% на 20 с, Infusion 30 с; вики)
    ...(() => {
      const lvl = Math.min(3, (Number(m?.mining?.potm || 0) >= 2 ? 2 : 1) + bonus);
      const L = FACTS.abilities.mining_speed_boost.levels?.[lvl];
      const I = FACTS.abilities.gemstone_infusion.levels?.[lvl];
      return {
        abilityLevel: lvl,
        boost: L ? L.boost : Number(calc(boostDef.statBoost, env('mining_speed_boost'))) || 0,
        boostSec: L ? L.sec : Number(calc(boostDef.statDuration, env('mining_speed_boost'))) || 0,
        infusionSec: I ? I.sec : Number(calc(infDef.statDuration, env('gemstone_infusion'))) || FACTS.abilities.gemstone_infusion.duration,
      };
    })(),
    blueCheese: bonus > 0,
    ability: {
      selected,
      // Mining Speed Boost — HotM Tier 2 (1 Token of the Mountain): если узел в профиле не записан, считаем открытой с HotM 2 (допущение)
      unlocked: { mining_speed_boost: unlocked('mining_speed_boost') || hotmLvl >= 2, gemstone_infusion: unlocked('gemstone_infusion'), sheer_force: unlocked('sheer_force') },
    },
    frontLoaded: nodes.front_loaded > 0,
    professional: Number(nodes.professional || 0),
    // Купленные уровни (для советов «докачать») и какие из них выключены
    nodes: Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v !== 'boolean').map(([k, v]) => [k, Number(v) || 0])),
    nodesOff: disabledNodes(raw),
    potm: Number(m?.mining?.potm || 0),
    powder: m?.mining?.powder || null,
    hotmLvl,
  };
}

const STAT_KEY = { 'Mining Fortune': 'mining_fortune', 'Mining Speed': 'mining_speed', Pristine: 'pristine' };
const gemScore = s => (s.mining_speed || 0) / 30 + (s.mining_fortune || 0) + (s.gemstone_fortune || 0) + (s.pristine || 0) * 40;

/** Статы камней в слотах дрели (их удваивает Gemstone Infusion). */
function drillGemStats(it) {
  const out = {};
  for (const slot of Object.keys(it?.gems || {})) {
    if (slot === 'unlocked_slots' || /_gem$/.test(slot)) continue;
    const c = slotContent(it.gems, slot);
    if (!c) continue;
    const key = STAT_KEY[GEM_STAT[c.gem]];
    const v = gemStat(c.gem, c.quality, it.rarity, it.id);
    if (key && v) out[key] = (out[key] || 0) + v;
  }
  return pick4(out);
}

/**
 * Lapidary на инструменте: действует только на гемах (вики Lapidary). Статы уже входят в строку лора
 * инструмента (проверено 14.12 на живых вещах: Titanium Drill DR-X655 и Gemstone Gauntlet без своего
 * Gemstone Fortune показывают «Gemstone Fortune: +50» при Lapidary V), поэтому к сумме не добавляется.
 * Нужен для скорости, которую Mining Speed Boost не умножает.
 */
function lapidary(it) {
  const lvl = Number(it?.enchants?.lapidary || 0);
  if (!lvl) return null;
  const per = FACTS.enchants.lapidary.perLevel;
  return { mining_speed: per.mining_speed * lvl, gemstone_fortune: per.gemstone_fortune * lvl, lvl };
}

/** Перки питомца с условием (вне статов NEU): [{ stat, value, zone?, drill?, label }]. */
export function petPerks(pet) {
  const f = pet?.type && FACTS.petPerks[pet.type];
  // Tier Boost поднимает редкость, как в petStats (calc/stats.js)
  const tier = pet?.heldItem === 'PET_ITEM_TIER_BOOST' ? PET_TIERS[Math.min(PET_TIERS.indexOf(pet.tier) + 1, PET_TIERS.length - 1)] : pet?.tier;
  const per = f?.perLevel?.[tier];
  if (!per) return [];
  const value = Math.round(per * (pet.level || 1) * 100) / 100;
  return [{ stat: f.stat, value, zone: f.zone || null, drill: !!f.drill, label: tx`${f.perk} (${pet.type === 'SCATHA' ? 'Scatha' : pet.type === 'BAL' ? 'Bal' : pet.type})` }];
}

/**
 * Бонусы вещей с условием (справочник gearBonuses): комплект из всех частей и прибавка на своём блоке — в том же виде, что petPerks.
 * Действуют ли они на маршруте, решает perksOn по зоне и тому, что копаешь.
 */
export function gearPerks(items, miningLevel = 0, kills = {}) {
  const G = FACTS.gearBonuses, own = new Set((items || []).map(it => it?.id).filter(Boolean));
  const rows = (stats, x, k = 1) => Object.entries(stats).map(([stat, v]) => ({ stat, value: v * k, zone: x.zone || null, on: x.on || null, only: !!x.only, label: x.name || null }));
  return [
    ...G.sets.filter(s => s.ids.every(id => own.has(id))).flatMap(s => (s.perMiningLevel ? rows(s.perMiningLevel, s, miningLevel) : s.perKills ? rows(s.perKills.stats, s, Math.floor(Math.min(Number(kills?.[s.perKills.mob]) || 0, s.perKills.max) / s.perKills.every)) : rows(s.stats, s))).filter(r => r.value),
    ...G.items.flatMap(x => x.ids.filter(id => own.has(id)).flatMap(() => rows(x.stats, x))),
  ];
}

/** Статы с заменами из «Как поднять доход»: новый питомец (gemPerks) и вещи (gemGear: [{ out, in }]) — вместе с их бонусами с условием. */
export function withSwaps(st, o = {}) {
  if (!st || (!o.gemPerks && !o.gemGear)) return st;
  const ids = new Set(st.gearIds || []);
  for (const g of o.gemGear || []) { ids.delete(g.out); ids.add(g.in); }
  return { ...st, perks: o.gemPerks || st.perks, gear: o.gemGear ? gearPerks([...ids].map(id => ({ id })), st.miningLevel, st.kills) : st.gear };
}
/** Статы на своём геме: из /stats, с перками и бонусами вещей маршрута. only — часть скорости, которую Mining Speed Boost не умножает. */
export function gemStatsOn(st, route = {}, extra = {}) {
  const pk = perksOn(st, route);
  const speed = st.speed + (extra.speed || 0) + (extra.onlySpeed || 0) + pk.mining_speed;
  return {
    speed, only: Math.max(0, Math.min(speed, (st.gemOnlySpeed || 0) + pk.only_speed + (extra.onlySpeed || 0))),
    fortune: st.fortune + (extra.fortune || 0) + pk.gemstone_fortune + pk.mining_fortune,
    pristine: st.pristine + (extra.pristine || 0) + pk.pristine,
  };
}

const BLUE_CHEESE = 'GOBLIN_OMELETTE_BLUE_CHEESE';
function selection(m, tool, armor, equip, pet, base, h0) {
  // Blue Cheese Goblin Omelette работает, пока бур с ним в руке: тогда HotM на уровень выше
  const cheese = (tool.it.upgrades || []).some(u => u.id === BLUE_CHEESE);
  const h = cheese ? hotmGemStats(m, 1) : h0;
  const toolSt = itemStats(tool.it.lore).world || {};
  const lap = lapidary(tool.it);
  const rows = [
    { label: lap ? tx`${strip(tool.it.name) || tool.it.id} (с Lapidary ${lap.lvl})` : strip(tool.it.name) || tool.it.id, kind: 'tool', ...pick4(toolSt) },
    armor ? { label: armor.set || armor.label || 'броня', kind: 'armor', ...pick4(armor.stats) } : null,
    equip && equip.key !== 'none' ? { label: equip.label, kind: 'equipment', ...pick4(equip.stats) } : null,
    pet?.pet ? { label: pet.label, kind: 'pet', ...pick4(pet.stats) } : null,
    { label: 'HotM', kind: 'hotm', ...pick4(h) },
    { label: 'аксессуары, Power, Tuning и прочее', kind: 'base', ...pick4(base) },
  ].filter(r => r && (r.mining_speed || r.mining_fortune || r.gemstone_fortune || r.pristine || r.dwarven_metal_fortune || r.mining_spread));
  const s = sum(...rows.map(r => pick4(r)));
  return {
    speed: s.mining_speed || 0, mf: s.mining_fortune || 0, gf: s.gemstone_fortune || 0,
    fortune: (s.mining_fortune || 0) + (s.gemstone_fortune || 0), pristine: s.pristine || 0,
    perks: pet?.pet ? petPerks(pet.pet) : [], sources: rows,
    ...(() => {
      const items = [tool.it, ...(armor?.items || []), ...(equip?.items || [])], miningLevel = Number(m?.skills?.mining?.level) || 0;
      // Absorb у Yog Armor растёт от убитых Yog в Bestiary
      const kills = { yog_100: Number(m?.bestiaryKills?.yog_100) || 0 };
      return { gear: gearPerks(items, miningLevel, kills), gearIds: items.map(it => it?.id).filter(Boolean), miningLevel, kills };
    })(),
    // скорость только на гемах (Lapidary, Professional): Mining Speed Boost её не умножает
    gemOnlySpeed: (lap?.mining_speed || 0) + (h.gemOnlySpeed || 0),
    metalSpeed: h.metalSpeed || 0, dmf: s.dwarven_metal_fortune || 0, miningSpread: s.mining_spread || 0,
    cold: [toolSt, armor?.stats, equip?.stats, pet?.stats, base].reduce((a, x) => a + (x?.cold_resistance || 0), 0) + coldPerks(m, cheese ? 1 : 0) + iceCold(armor?.items).extra,
    coldMissing: coldMissing(m, armor?.items),
    boost: h.boost, boostSec: h.boostSec, infusionSec: h.infusionSec, abilityLevel: h.abilityLevel, blueCheese: cheese,
    tool: { id: tool.it.id, name: strip(tool.it.name) || tool.it.id, where: tool.where, drill: isDrill(tool.it.id), infusion: infusable(tool.it.id) },
    toolItem: tool.it, drillGems: infusable(tool.it.id) ? drillGemStats(tool.it) : pick4({}),
    armorItems: armor?.items || [], armor: armor?.set || null, armorEquipped: !!armor?.equipped,
    equip: equip?.key !== 'none' ? equip?.label || null : null,
    pet: pet?.pet ? pet.label : null, petType: pet?.pet?.type || null, petStats: pet?.stats || {}, petObj: pet?.pet || null, petActive: !!pet?.pet?.active,
  };
}

/**
 * Статы добычи гемов: лучшее из имеющегося (по нему считается доход) и сейчас надетое (для сравнения).
 * @returns {null | object} speed, fortune (Mining + Gemstone), pristine, perks, sources, ability, tool, worn…
 */
const statsMemo = new WeakMap();
/**
 * Статы под маршрут (route: { strength, zone }): вещи выбираются по реальной добыче этого гема в этой зоне —
 * с порогами тиков, способностью и перками питомцев, а не по условным баллам. Без route — Ruby 2500 без зоны.
 * route.gem (RUBY, AMBER…) — для вещей, которые действуют только на своём геме. route.metal (MITHRIL_ORE, UMBER, TUNGSTEN, GLACITE) — то же для Dwarven Metals.
 */
export function gemMiningStats(m, constants = {}, route = null) {
  if (!m?.inv || m.inv.apiDisabled) return null;
  // «Как поднять доход» пересчитывает способ много раз на одном профиле: статы считаем один раз на маршрут
  const byC = statsMemo.get(m) || statsMemo.set(m, new WeakMap()).get(m);
  const key = constants && typeof constants === 'object' ? constants : statsMemo;
  const byR = byC.get(key) || byC.set(key, new Map()).get(key);
  const rk = route ? `${route.strength}|${route.zone || ''}|${route.metal || ''}|${route.gem || ''}` : '';
  if (byR.has(rk)) return byR.get(rk);
  const out = gemMiningStatsRaw(m, constants, route || { strength: 2500, zone: null });
  byR.set(rk, out);
  return out;
}
/** Breaking Power кирки или дрели: из лора, а если строки нет — из справочника; у остальных вещей — 0. */
const breakingPower = it => {
  const x = (it.lore || []).map(l => /^Breaking Power (\d+)/.exec(strip(l))).find(Boolean);
  return x ? Number(x[1]) : FACTS.metals.tools[it.id] || 0;
};
function gemMiningStatsRaw(m, constants, route) {
  const metal = route.metal ? FACTS.metals.blocks[route.metal] : null;
  const usable = it => (metal ? breakingPower(it) >= metal.breakingPower : GEM_TOOL.test(it.id));
  const tools = poolItems(m).filter(x => usable(x.it)).map(x => ({ ...x, st: itemStats(x.it.lore).world || {} }));
  if (!tools.length) return null;
  const byScore = arr => arr.slice().sort((a, b) => gemScore(b.st) - gemScore(a.st));
  let kit;
  try { kit = buildKit(m, neuForCalc(constants)); } catch { return null; }
  const pickBy = (list, key = 'stats') => (list || []).slice().sort((a, b) => gemScore(b[key]) - gemScore(a[key]))[0] || null;
  const h = hotmGemStats(m);
  const a = h.ability;
  // Способность для расчёта: выбранная в профиле; не выбрана или неизвестна — Mining Speed Boost, если открыт (допущение, подписываем)
  // Выбрана способность, которую расчёт не знает или которая на гемы не считается, — в расчёт не берём, не подменяем MSB
  const works = id => (metal ? FACTS.abilities[id]?.metals : FACTS.abilities[id]?.gems);
  const abilityUsed = a.selected ? (works(a.selected) ? a.selected : null) : a.unlocked.mining_speed_boost ? 'mining_speed_boost' : null;
  const full = sel => ({ ...sel, ability: { used: abilityUsed } });
  const yieldOf = sel => metal ? metalPerHour(full(sel), route.metal) : gemRoughPerHour(full(sel), route.strength, {}, { zone: route.zone, gem: route.gem });
  // Начинаем с баллов (быстрый старт), потом по очереди меняем инструмент, броню, Equipment и питомца на тот,
  // с которым больше добычи на этом маршруте; два прохода (замена одного места меняет выгоду другого)
  let pick = { tool: byScore(tools)[0], armor: pickBy(kit.armors), equip: pickBy(kit.equips), pet: pickBy(kit.pets) };
  const sel = p => selection(m, p.tool, p.armor, p.equip, p.pet, kit.base, h);
  let bestY = yieldOf(sel(pick));
  const lists = { tool: tools, armor: kit.armors || [], equip: kit.equips || [], pet: kit.pets || [] };
  for (let pass = 0; pass < 2; pass++) {
    for (const k of Object.keys(lists)) {
      for (const cand of lists[k]) {
        if (cand === pick[k]) continue;
        const trial = { ...pick, [k]: cand };
        const y = yieldOf(sel(trial));
        if (y > bestY * 1.0001) { bestY = y; pick = trial; }
      }
    }
  }
  const best = sel(pick);
  // Сейчас надето: надетая броня и снаряжение, активный питомец, инструмент из инвентаря (не из рюкзака)
  const invTool = byScore(tools.filter(t => t.where === 'inventory'))[0] || null;
  const wornArmor = kit.armors.find(a => a.equipped) || null;
  const wornEquip = kit.equips.find(e => e.equipped) || kit.equips.find(e => e.key === 'none') || null;
  const wornPet = kit.pets.find(p => p.pet?.active) || kit.pets[kit.pets.length - 1];
  const worn = invTool ? selection(m, invTool, wornArmor, wornEquip, wornPet, kit.base, h) : null;
  const same = worn && worn.tool.id === best.tool.id && worn.armor === best.armor && worn.petType === best.petType && worn.equip === best.equip;
  const shown = metal ? metalStats(best, route.metal) : gemStatsOn(best, route);
  const abilityAssumed = !a.selected;
  const basis = [
    { text: best.tool.name, item: best.tool.id },
    best.armor ? { text: best.armor } : null,
    best.petObj ? { text: best.pet, item: tx`${best.petObj.type};${PET_TIERS.indexOf(best.petObj.tier)}` } : null,
    { text: tx`Mining Speed ${fmt(shown.speed)}` },
    { text: tx`Fortune ${fmt(shown.fortune)}` },
    metal && best.miningSpread ? { text: tx`Mining Spread ${fmt(best.miningSpread)}` } : null,
    shown.pristine ? { text: tx`Pristine ${fmt1(shown.pristine)}` } : null,
    !same ? { text: 'лучшее из твоих вещей, не обязательно надетое', typical: true } : null,
    abilityAssumed ? { text: abilityUsed ? 'способность кирки не видна в профиле: считаем Mining Speed Boost' : 'без способности кирки', typical: true } : null,
    a.selected && !abilityUsed ? { text: 'выбранная способность кирки в расчёт не входит', typical: true } : null,
  ].filter(Boolean);
  return {
    ...best,
    ability: { ...a, used: abilityUsed, assumed: abilityAssumed },
    frontLoaded: h.frontLoaded, professional: h.professional, nodes: h.nodes, nodesOff: h.nodesOff, potm: h.potm, powder: h.powder, hotmLvl: h.hotmLvl,
    worn: same ? null : worn, wornSame: !!same, basis,
  };
}

/** Перки питомца и бонусы вещей с условием, которые действуют на этом маршруте (зона, дрель, что копаешь). only_speed — часть mining_speed, которую не умножает Mining Speed Boost. */
export function perksOn(st, route = {}) {
  const out = { pristine: 0, gemstone_fortune: 0, mining_fortune: 0, mining_speed: 0, only_speed: 0 };
  // Зоны Crystal Hollows — все места гемов, кроме Glacite Tunnels
  const inHollows = !!route.zone && !route.metal && route.zone !== 'Glacite Tunnels';
  for (const p of [...(st.perks || []), ...(st.gear || [])]) {
    if (p.zone && p.zone !== route.zone && !(p.zone === 'Crystal Hollows' && inHollows)) continue;
    if (p.on && !p.on.includes(route.metal || route.gem) && !(p.on.includes('GEMS') && !route.metal)) continue;
    if (p.drill && !st.tool?.drill) continue;
    out[p.stat] = (out[p.stat] || 0) + p.value;
    if (p.only && p.stat === 'mining_speed') out.only_speed += p.value;
  }
  return out;
}

/** Ice Cold на броне: сумма уровней и extra — уровни с вещей, где в описании нет строки Cold Resistance (иначе она уже посчитана). */
function iceCold(items) {
  let sum = 0, extra = 0;
  for (const it of items || []) {
    const l = Number(it?.enchants?.ice_cold) || 0;
    sum += l;
    if (l && !(itemStats(it.lore || []).world?.cold_resistance > 0)) extra += l;
  }
  return { sum, extra };
}
/** Чем игроку поднять Cold Resistance: чего ещё не хватает и что ему уже открыто, плюс зелье (справочник cold.sources). */
function coldMissing(m, items) {
  const max = Object.fromEntries(FACTS.cold.sources.map(x => [x.id, x]));
  const shards = (m?.extras?.attributes || []).find(a => a.id === 'cold_resistance')?.n || 0;
  const skin = Number(m?.perks?.frozen_skin?.level ?? m?.perks?.frozen_skin) || 0;
  const lvl = id => Number(m?.skills?.[id]?.level) || 0, nodes = activeNodes(m?.mining?.nodes);
  const hotm = Number(m?.mining?.hotm?.level ?? m?.mining?.hotm ?? 0) || 0;
  return [
    lvl('enchanting') >= max.ice_cold.enchanting && iceCold(items).sum < max.ice_cold.max ? 'ice_cold' : null,
    hotm >= max.warm_heart.hotm && (nodes.warm_heart || 0) < max.warm_heart.levels ? 'warm_heart' : null,
    skin < max.frozen_skin.levels ? 'frozen_skin' : null,
    lvl('hunting') >= max.cold_resistance.hunting && shardLevel(shards, max.cold_resistance.stacks) < max.cold_resistance.stacks.length ? 'cold_resistance' : null,
    'potion',
  ].filter(Boolean);
}

/** Сколько уровней атрибута дают n осколков (таблица: осколков на каждый следующий уровень). */
const shardLevel = (n, stacks) => { let l = 0; for (const k of stacks) { if ((n -= k) < 0) break; l++; } return l; };
/**
 * Cold Resistance, которого нет в описаниях вещей: Warm Heart, Frozen Skin, Reaper Pepper, атрибут Wumpa Shard.
 * Вещи и Ice Cold считаются отдельно (описания, iceCold). Зелья и Deployable временные — не считаем. Источники — справочник cold.sources.
 */
export function coldPerks(m, bonus = 0) {
  const src = Object.fromEntries(FACTS.cold.sources.map(x => [x.id, x]));
  const wh = activeNodes(m?.mining?.nodes).warm_heart || 0;
  const skin = Number(m?.perks?.frozen_skin?.level ?? m?.perks?.frozen_skin) || 0;
  const shards = (m?.extras?.attributes || []).find(a => a.id === 'cold_resistance')?.n || 0;
  return (wh > 0 ? (wh + bonus) * src.warm_heart.perLevel : 0) + Math.min(skin, src.frozen_skin.levels) * src.frozen_skin.perLevel
    + Math.min(Number(m?.reaperPeppers) || 0, src.reaper_pepper.levels) * src.reaper_pepper.perLevel + shardLevel(shards, src.cold_resistance.stacks) * src.cold_resistance.perLevel;
}

/** Cold за minutes минут: сколько реально выдержишь (на death умираешь), средняя потеря Mining Speed и её ход (8 точек). */
export function coldRun(resistance, minutes, { shaft = false } = {}) {
  const C = FACTS.cold;
  let cold = 0, fires = shaft ? C.campfires : 0, sec = 0, sum = 0;
  const loss = [];
  for (; sec < minutes * 60; sec++) {
    if (fires > 0 && cold >= C.campfire) { cold -= C.campfire; fires--; }
    cold += (1 + (shaft ? C.shaftStep * Math.floor(sec / C.shaftStepSeconds) : 0)) / (C.secondsPerPoint * (1 + resistance / 100));
    if (cold >= C.death) break;
    loss.push(Math.max(0, cold - resistance) * C.speedLossPerPoint);
    sum += loss[loss.length - 1];
  }
  const points = loss.length ? Array.from({ length: 8 }, (_, i) => loss[Math.floor((i + 0.5) / 8 * loss.length)]) : [0];
  return { minutes: sec / 60, speedLoss: sec ? sum / sec : 0, points };
}

/** Как часто греться в туннелях, чтобы добыть больше всего: дорога к костру против потери Mining Speed. */
const tunnelMemo = new Map();
export function tunnelCold(resistance) {
  const r = Math.round(resistance * 10) / 10;
  if (!tunnelMemo.has(r)) {
    let best = null;
    for (let t = 1; t <= 30; t += 0.5) {
      const c = coldRun(r, t);
      if (c.minutes < t) break;
      const y = (1 - c.speedLoss) * t / (t + FACTS.cold.resetSeconds / 60);
      if (!best || y > best.y) best = { ...c, y };
    }
    if (tunnelMemo.size > 500) tunnelMemo.clear();
    tunnelMemo.set(r, best);
  }
  return tunnelMemo.get(r);
}
const NO_COLD = [0];
const coldMean = (points, f) => points.reduce((a, x) => a + f(1 - x), 0) / points.length;

/**
 * Rough-эквивалент гемов в час (Flawed от Pristine пересчитаны в Rough).
 * Блок ломается за max(4, round(30 × прочность / Mining Speed)) тиков (20 тиков в секунду; вики Mining_Speed).
 * С блока 3–5 Rough (в среднем 4), Pristine P даёт шанс P% на Flawed (80 Rough), Fortune умножает на (1 + F/100) (вики Pristine).
 * Способность кирки — выбранная (route.ability или st.ability.used): Mining Speed Boost ускоряет на boostSec из 120 с,
 * Gemstone Infusion удваивает камни в дрели на infusionSec из 120 с, остальные на гемы не действуют.
 * В Glacite Tunnels холод снижает Mining Speed (tunnelCold по Cold Resistance; свой ход — extra.cold).
 * uptime — доля часа, когда ломаешь блоки (допущение 0,7; можно задать своё). Gemstone Spread — доп. блоки (extra.spread).
 */
export function gemRoughPerHour(st, strength = 2500, extra = {}, route = {}) {
  const { speed, only, fortune, pristine } = gemStatsOn(st, route, extra);
  const uptime = extra.uptime ?? route.uptime ?? FACTS.uptime.default;
  const spread = Math.max(0, (st.spread || 0) + (extra.spread || 0));
  const ability = route.ability !== undefined ? route.ability : st.ability ? st.ability.used : (st.boost ? 'mining_speed_boost' : null);
  const cold = extra.cold || (route.zone === 'Glacite Tunnels' ? tunnelCold(st.cold || 0).points : NO_COLD);
  const bps = sp => coldMean(cold, k => 20 / Math.max(4, Math.round(30 * strength / Math.max(1, sp * k))));
  const rough = (sp, f, p) => bps(sp) * (1 + spread / 100) * 4 * (1 + 0.79 * p) * (1 + f / 100);
  let avg = rough(speed, fortune, pristine);
  if (ability === 'mining_speed_boost' && st.boost) {
    const dur = st.boostSec || 0;
    avg = (dur * rough((speed - only) * (1 + st.boost / 100) + only, fortune, pristine) + (120 - dur) * avg) / 120;
  } else if (ability === 'gemstone_infusion' && (st.tool?.infusion ?? st.tool?.drill)) {
    const g = st.drillGems || {};
    const dur = st.infusionSec || FACTS.abilities.gemstone_infusion.duration;
    const on = rough(speed + (g.mining_speed || 0), fortune + (g.mining_fortune || 0) + (g.gemstone_fortune || 0), pristine + (g.pristine || 0));
    avg = (dur * on + (FACTS.abilities.gemstone_infusion.cooldown - dur) * avg) / FACTS.abilities.gemstone_infusion.cooldown;
  }
  return 3600 * uptime * avg;
}

/** Сколько Mining Speed не хватает до следующего порога тиков (вне способности) на блоке этой прочности. */
export function nextTick(speed, strength) {
  const ticks = Math.max(4, Math.round(30 * strength / Math.max(1, speed)));
  if (ticks <= 4) return null;
  // round(x) = ticks − 1, когда 30·S/sp < ticks − 0,5
  const need = Math.floor(30 * strength / (ticks - 0.5)) + 1;
  return { ticks, next: ticks - 1, speed: need, missing: need - speed };
}

/** Статы на Dwarven Metals (id): без скорости и Fortune, которые действуют только на гемах, с Metal Head, Strong Arm и бонусами вещей в зоне этого металла. */
export function metalStats(st, id = null) {
  const pk = id ? perksOn({ gear: st.gear }, { metal: id, zone: FACTS.metals.blocks[id].zone }) : { mining_speed: 0, mining_fortune: 0 };
  return { speed: st.speed - (st.gemOnlySpeed || 0) + (st.metalSpeed || 0) + pk.mining_speed, fortune: (st.mf || 0) + (st.dmf || 0) + pk.mining_fortune };
}

/**
 * Dwarven Metals в час по своим вещам. Время блока — та же формула тиков, что у гемов; с блока падает drops штук × (1 + Fortune/100),
 * Mining Spread ломает ещё Spread/100 соседних блоков (вики Mining_Spread). Долю видов блока (они дают разное число штук) вики не пишет — берём поровну.
 * Способность: Mining Speed Boost ускоряет, Sheer Force добавляет Mining Spread. Холод Glacite Tunnels — tunnelCold. Метку Precision Mining не считаем.
 */
export function metalPerHour(st, id, { uptime = FACTS.uptime.default } = {}) {
  const kinds = FACTS.metals.blocks[id].kinds;
  const { speed, fortune } = metalStats(st, id);
  const spread = st.miningSpread || 0;
  const drops = kinds.reduce((a, k) => a + k.drops, 0) * (1 + fortune / 100);
  const cold = FACTS.metals.blocks[id].cold ? tunnelCold(st.cold || 0).points : NO_COLD;
  const perSec = (sp, spr) => coldMean(cold, c => 20 * drops * (1 + spr / 100) / kinds.reduce((a, k) => a + Math.max(4, Math.round(30 * k.strength / Math.max(1, sp * c))), 0));
  let avg = perSec(speed, spread);
  const used = st.ability?.used;
  if (used === 'mining_speed_boost' && st.boost) {
    const own = speed - (st.metalSpeed || 0); // Strong Arm в /stats не входит: Boost его не умножает
    avg = (st.boostSec * perSec(own * (1 + st.boost / 100) + (st.metalSpeed || 0), spread) + (120 - st.boostSec) * avg) / 120;
  } else if (used === 'sheer_force') {
    const S = FACTS.abilities.sheer_force;
    const sec = S.levels[Math.min(3, st.abilityLevel || 1)].sec;
    avg = (sec * perSec(speed, spread + S.mining_spread) + (S.cooldown - sec) * avg) / S.cooldown;
  }
  return 3600 * uptime * avg;
}

/** Блоков гема в час (без Fortune и Pristine): столько раз бросается шанс входа в Glacite Mineshaft. */
export const gemBlocksPerHour = (st, strength, extra = {}, route = {}) =>
  gemRoughPerHour({ ...st, fortune: 0, pristine: 0, drillGems: {}, perks: (st.perks || []).filter(p => p.stat === 'mining_speed'), gear: (st.gear || []).filter(p => p.stat === 'mining_speed') }, strength, { speed: extra.speed, uptime: extra.uptime, cold: extra.cold }, route) / 4;
