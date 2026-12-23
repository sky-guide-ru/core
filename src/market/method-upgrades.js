// «С улучшениями» для окна способа заработка: следующие шаги из гайдов (Equipment, узлы HotM, Magic Find),
// прибавка к доходу — тот же расчёт способа заново с улучшенным статом, цена и окупаемость.
// Прибавка считается только там, где стат реально входит в расчёт: гемы (Mining Speed, Fortune, Pristine),
// слееры и мобы (Magic Find), фарм культур (Farming Fortune). Без такого стата улучшений не выдумываем.
// У каждого шага slot — место в наборе (бур, двигатель, Necklace, узел HotM…): по нему калькулятор «Подобрать вещи»
// (method-loadout.js) собирает варианты; с all: true шаги отдают и промежуточные варианты (Flawless, все двигатели, 3 питомца).
import { equipPlan } from '../guides/equipment.js';
import { collectOwned } from '../advisor/lib/util.js';
import { itemStats } from '../calc/stats.js';
import { magicFind } from '../calc/magic-find.js';
import { usesMagicFind } from './drop-income.js';
import { TREES } from '../guides/trees/data.js';
import { itemGems } from '../calc/gems.js';
import { calc } from '../guides/trees/index.js';
import { classify, reforgeFits } from '../analysis/item-upgrades.js';
import { petStats } from '../calc/stats.js';
import { farmingPet, generalFarmingFortune, loreFarmingFortune, petFortune, setBonusOf } from './crop-fortune.js';
import { petPerks, perksOn, withSwaps } from './activity-stats.js';
import { extractRecipes } from './util.js';
import { sellValue } from './flips.js';
import { tx } from '../../i18n/msg.js';

const GEM_KEYS = { mining_speed: 'speed', mining_fortune: 'fortune', gemstone_fortune: 'fortune', pristine: 'pristine' };

/** Общие данные одного прохода по способам: контекст гайдов, Magic Find с ценами — считаются по требованию один раз. */
export function upgradeShared(member, ctx, price) {
  let g, mf;
  return {
    guideCtx() {
      if (g === undefined) {
        const liquid = Number(member?.purse || 0) + Number(member?.bank || 0) + Number(member?.personalBank || 0);
        g = { m: member, owned: collectOwned(member), constants: ctx.constants || {}, items: ctx.items, name: id => ctx.name?.(id) || id, price: id => price(id) || 0, adv: { market: true, liquid } };
      }
      return g;
    },
    mf() {
      if (mf === undefined) {
        try { mf = member?.inv && !member.inv.apiDisabled ? magicFind(member, { constants: ctx.constants || {}, price, name: id => ctx.name?.(id) || id }) : null; } catch { mf = null; }
      }
      return mf;
    },
  };
}

// Узлы HotM, которые прямо входят в расчёт гемов: прибавка = стат на максимуме − стат сейчас (формулы guides/trees/data.js)
const GEM_NODES = [
  { id: 'professional', key: 'onlySpeed', stat: 'Mining Speed на гемах' },
  { id: 'speedy_mineman', key: 'speed', stat: 'Mining Speed' },
  { id: 'mining_speed', key: 'speed', stat: 'Mining Speed' },
  { id: 'gem_lover', key: 'fortune', stat: 'Gemstone Fortune' },
  { id: 'fortunate_mineman', key: 'fortune', stat: 'Mining Fortune' },
  { id: 'mining_fortune', key: 'fortune', stat: 'Mining Fortune' },
  { id: 'mining_master', key: 'pristine', stat: 'Pristine' },
];
const POWDER = { MITHRIL: 'Mithril Powder', GEMSTONE: 'Gemstone Powder', GLACITE: 'Glacite Powder' };
const fmtNum = n => Number(n).toLocaleString('ru-RU', { maximumFractionDigits: n < 10 ? 1 : 0 });
const fmtBig = n => (n >= 1e6 ? tx`${(n / 1e6).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} млн` : n >= 1e3 ? tx`${Math.round(n / 1e3).toLocaleString('ru-RU')} тыс.` : fmtNum(n));

function hotmSteps(st) {
  const out = [];
  const nodes = st.nodes || {};
  for (const n of GEM_NODES) {
    const def = TREES.hotm[n.id];
    if (!def?.max || !def.stats?.stat) continue;
    const cur = Number(nodes[n.id] || 0);
    // Куплен, но выключен: включить — бесплатно, докачивать до этого незачем
    if ((st.nodesOff || []).includes(n.id)) {
      const v = Number(calc(def.stats.stat, { level: cur, potm: st.potm || 0 })) || 0;
      if (v > 0) out.push({
        title: tx`Включить ${def.name} в HotM`, why: tx`+${fmtNum(v)} ${n.stat}`, need: 'перк куплен, но выключен в дереве', cost: 0,
        guide: { path: 'guides/mining', text: 'Гайд Mining → HotM' }, patch: { gemExtra: { [n.key]: v } }, short: 'Включить',
        slot: { id: tx`hotm-${n.id}`, group: 'HotM', label: def.name, cur: 'выключен' },
      });
      continue;
    }
    // Узел ещё не открыт и HotM низкий — до него не дотянуться одной прокачкой
    if (cur >= def.max || (cur === 0 && (st.hotmLvl || 0) < 7)) continue;
    const at = level => (level > 0 ? Number(calc(def.stats.stat, { level, potm: st.potm || 0 })) || 0 : 0);
    const add = at(def.max) - at(cur);
    if (!(add > 0)) continue;
    let powder = 0;
    for (let l = Math.max(1, cur); l < def.max; l++) powder += Number(calc(def.cost, { level: l, potm: st.potm || 0 })) || 0;
    const pw = POWDER[def.powder] || 'Powder';
    // Powder — отдельный ресурс, не монеты: показываем, сколько нужно и сколько уже есть (в монеты не переводим)
    const have = Number(st.powder?.[tx`${String(def.powder || '').toLowerCase()}Avail`] ?? NaN);
    const left = Number.isFinite(have) ? Math.max(0, powder - have) : null;
    out.push({
      title: tx`${def.name} в HotM: ${cur} → ${def.max}`,
      why: tx`+${fmtNum(add)} ${n.stat}`,
      need: powder > 0 ? (left == null ? tx`≈${fmtBig(powder)} ${pw}` : left > 0 ? tx`≈${fmtBig(powder)} ${pw}, не хватает ≈${fmtBig(left)}` : tx`≈${fmtBig(powder)} ${pw}, хватает`) : pw,
      cost: 0, free: pw,
      resource: powder > 0 ? { name: pw, need: Math.round(powder), have: Number.isFinite(have) ? have : null, left } : null,
      guide: { path: 'guides/mining', text: 'Гайд Mining → HotM' },
      patch: { gemExtra: { [n.key]: add } },
      short: tx`Ур. ${def.max}`,
      slot: { id: tx`hotm-${n.id}`, group: 'HotM', label: def.name, cur: cur ? tx`Ур. ${cur} из ${def.max}` : 'не открыт' },
    });
  }
  return out;
}

// Камни в слотах бура и брони: Jade — Mining Fortune, Amber — Mining Speed, Topaz — Pristine. Считаем до Perfect: это потолок.
const GEM_TO = { JADE: 'fortune', AMBER: 'speed', TOPAZ: 'pristine' };
const GEM_EN = { JADE: 'Mining Fortune', AMBER: 'Mining Speed', TOPAZ: 'Pristine' };
const QRU = { FINE: 'Fine', FLAWLESS: 'Flawless', PERFECT: 'Perfect' };
function gemSlotSteps(ctx, sh, st, all = false) {
  const costs = ctx.constants?.gemstonecosts;
  if (!costs) return [];
  const g = sh.guideCtx();
  const items = [st.toolItem, ...(st.armorItems || [])].filter(it => it?.id);
  const out = [];
  items.forEach((it, idx) => {
    let plan = null;
    try { plan = itemGems(it, { costs, role: 'mining', price: g.price, sell: g.price, coins: g.adv?.liquid || 0 }); } catch { plan = null; }
    if (!plan) return;
    const name = ctx.name?.(it.id) || plan.name || it.id;
    for (const q of all ? ['FLAWLESS', 'PERFECT'] : ['PERFECT']) {
      const d = {}; const add = {}; let cost = 0; let n = 0; let unpriced = false;
      for (const s of plan.slots) {
        if (s.done || !GEM_TO[s.gem]) continue;
        const opt = s.options.find(o => o.quality === q) || (q === 'PERFECT' ? s.options[s.options.length - 1] : null);
        if (!opt || !(opt.gain > 0)) continue;
        if (opt.cost == null) unpriced = true; else cost += opt.cost;
        d[GEM_TO[s.gem]] = (d[GEM_TO[s.gem]] || 0) + opt.gain;
        add[s.gem] = (add[s.gem] || 0) + opt.gain;
        n++;
      }
      if (!n) continue;
      out.push({
        title: tx`Камни в ${name}: ${n} шт. до ${QRU[q]}`,
        why: Object.entries(add).map(([gm, v]) => tx`+${fmtNum(v)} ${GEM_EN[gm]}`).join(', '),
        need: 'вставить или заменить у Gemstone Grinder (Dwarven Mines)', item: it.id,
        cost: unpriced ? null : Math.round(cost),
        guide: { path: 'gear', anchor: 'gems', text: 'Снаряжение → Гемы' },
        patch: { gemExtra: d },
        short: tx`${QRU[q]} ×${n}`,
        slot: { id: tx`gems-${idx}`, group: 'Камни', label: name, cur: 'как сейчас' },
      });
    }
  });
  return out;
}

// Двигатель бура: Mining Speed по вики «Drill Engine». Деталь переносится между бурами у Jotraeline Greatforge.
const ENGINES = [['MITHRIL_DRILL_ENGINE', 50], ['TITANIUM_DRILL_ENGINE', 100], ['RUBY_POLISHED_DRILL_ENGINE', 150], ['SAPPHIRE_POLISHED_DRILL_ENGINE', 250], ['AMBER_POLISHED_DRILL_ENGINE', 400]];
function engineSteps(ctx, sh, st, all = false) {
  const it = st.toolItem;
  if (!it || !/DRILL/.test(it.id) || /GAUNTLET/.test(it.id)) return [];
  const cur = (it.upgrades || []).find(u => u.kind === 'drill' && /DRILL_ENGINE/.test(u.id));
  const curSpeed = cur ? (ENGINES.find(e => e[0] === cur.id)?.[1] || 0) : 0;
  const list = (all ? ENGINES : ENGINES.slice(-1)).filter(e => e[1] > curSpeed);
  return list.map(([best, speed]) => ({
    title: cur ? tx`${ctx.name?.(best) || best} вместо ${ctx.name?.(cur.id) || cur.id}` : tx`${ctx.name?.(best) || best} в бур`,
    why: tx`+${speed - curSpeed} Mining Speed`, need: 'поставить у Jotraeline Greatforge (Dwarven Mines)', item: best, cost: sh.guideCtx().price(best) || null,
    guide: { path: 'guides/mining', text: 'Гайд Mining → Equipment' },
    patch: { gemExtra: { speed: speed - curSpeed } },
    short: ctx.name?.(best) || best,
    slot: { id: 'engine', group: 'Инструмент', label: 'Двигатель бура', cur: cur ? ctx.name?.(cur.id) || cur.id : 'нет', curItem: cur?.id || null },
  }));
}

// Перевод статов в прибавку для расчёта гемов и короткая подпись «+X Mining Speed, +Y Mining Fortune»
const gemDelta = (nxt, now) => {
  const d = {};
  for (const [k, to] of Object.entries(GEM_KEYS)) { const v = (nxt[k] || 0) - (now[k] || 0); if (v) d[to] = (d[to] || 0) + v; }
  return d;
};
/** Прибавка статов d вместе с бонусами вещей с условием (комплект, свой гем, Gemstone Drill), которые замена даёт или отнимает. */
const gearDelta = (st, swap, route, d) => {
  const a = perksOn({ ...st, perks: [] }, route), b = perksOn({ ...withSwaps(st, { gemGear: [swap] }), perks: [] }, route), out = { ...d };
  for (const [k, to] of Object.entries(GEM_KEYS)) { const v = b[k] - a[k]; if (v) out[to] = (out[to] || 0) + v; }
  return out;
};
const gemWeight = d => (d.speed || 0) / 30 + (d.fortune || 0) + (d.pristine || 0) * 40;
const GEM_STAT_EN = { speed: 'Mining Speed', fortune: 'Mining Fortune', pristine: 'Pristine' };
const gemWhy = d => Object.entries(d).filter(([, v]) => v).map(([k, v]) => tx`${v > 0 ? '+' : '−'}${fmtNum(Math.abs(v))} ${GEM_STAT_EN[k]}`).join(', ');

// Бур получше: базовые статы по NEU (детали и камни переставляются), сравниваем базу с базой.
// Два пути: купить на Auction House и продать старый бур или Forge (рецепт NEU: старый бур уходит в рецепт, продавать нечего).
// cost — чистая цена замены (меньшая из двух), cash — сколько монет нужно на руках; новые слоты камней — отдельные шаги.
const DRILLS = ['DIVAN_DRILL'];
function drillPaths(ctx, sh, id, oldId, hotmLvl = 0) {
  const price = sh.guideCtx().price;
  const paths = [];
  const buy = price(id);
  if (buy) {
    const sv = sellValue(ctx, oldId, 'offer');
    const sell = Math.round(sv?.net || 0);
    paths.push({ how: 'ah', cash: Math.round(buy), net: Math.round(buy - sell), sell, hours: 0 });
  }
  const forge = extractRecipes(ctx.items?.get?.(id)).find(r => r.type === 'forge');
  if (forge) {
    let cash = 0, unpriced = false, usesOld = false;
    for (const [inp, n] of Object.entries(forge.inputs)) {
      if (inp === 'SKYBLOCK_COIN') { cash += n; continue; }
      if (inp === oldId) { usesOld = true; continue; }
      const p = price(inp);
      if (!p) unpriced = true; else cash += p * n;
    }
    // Forge возможен только из своего бура той ступени, что в рецепте
    // duration в NEU — секунды (Divan's Drill — 30 с); Forge рецепта требует HotM из crafttext (Divan's Drill — HotM 7)
    const need = Number((/HotM (\d+)/i.exec(ctx.items?.get?.(id)?.crafttext || '') || [])[1] || 0);
    if (usesOld && !unpriced && hotmLvl >= need) paths.push({ how: 'forge', cash: Math.round(cash), net: Math.round(cash), sell: 0, sec: forge.duration || 0 });
  }
  return paths.sort((a, b) => a.net - b.net);
}
function drillStep(ctx, sh, st, route) {
  const it = st.toolItem;
  if (!it?.id || DRILLS.includes(it.id)) return null;
  const now = loreStats(ctx, { id: it.id });
  for (const id of DRILLS) {
    const nxt = loreStats(ctx, { id });
    const d = gemDelta(nxt, now);
    // Gemstone Drill даёт скорость только на гемах (gearBonuses): с другим буром она пропадёт
    const full = gearDelta(st, { out: it.id, in: id }, route, d);
    if (!Object.keys(d).length || gemWeight(full) <= 0) continue;
    const slots = x => (String((ctx.items?.get?.(x)?.lore || []).find(l => /Gemstones:/.test(l)) || '').match(/\[/g) || []).length;
    const more = slots(id) - slots(it.id);
    const paths = drillPaths(ctx, sh, id, it.id, st.hotmLvl || 0);
    const best = paths[0] || null;
    const pathText = p => (p.how === 'forge'
      ? tx`Forge ≈${fmtNum(p.cash)} (твой бур уходит в рецепт)`
      : p.sell ? tx`Auction House ${fmtNum(p.cash)}, старый бур продать ≈${fmtNum(p.sell)}` : tx`Auction House ${fmtNum(p.cash)}`);
    return {
      title: tx`${ctx.name?.(id) || id} вместо ${ctx.name?.(it.id) || it.id}`,
      why: more > 0 ? tx`${gemWhy(full)}, слотов для камней +${more} (открыть и заполнить — отдельно)` : gemWhy(full),
      need: paths.length ? paths.map(pathText).join('; или ') + '. Двигатель и камни переставить.' : 'Forge (Dwarven Mines) или Auction House; двигатель и камни переставить',
      item: id,
      cost: best ? best.net : null, cash: best ? best.cash : null, paths,
      guide: { path: 'guides/mining', text: 'Гайд Mining → Equipment' },
      patch: { gemExtra: d, gemGear: [{ out: it.id, in: id }] },
      short: ctx.name?.(id) || id,
      slot: { id: 'drill', group: 'Инструмент', label: 'Бур', cur: ctx.name?.(it.id) || st.tool?.name || it.id, curItem: it.id },
    };
  }
  return null;
}

// Питомец: статы по таблице NEU на Legendary 100 (перки вроде защиты от жара не считаются).
// role: { delta(stats новый, stats нынешний) → { w, why, patch } | null, guide }
const titleCase = t => t.split('_').map(w => w[0] + w.slice(1).toLowerCase()).join(' ');
function petSteps(ctx, sh, cur, role, all = false) {
  const petnums = ctx.constants?.petnums;
  if (!petnums) return [];
  const g = sh.guideCtx();
  const out = [];
  for (const type of Object.keys(petnums)) {
    if (type === cur.type || !petnums[type]?.LEGENDARY) continue;
    const r = role.delta(petStats({ type, tier: 'LEGENDARY', level: 100 }, petnums), cur.stats || {}, type);
    if (!r || r.w <= 0) continue;
    const id = tx`${type};4`;
    out.push({
      w: r.w,
      step: {
        title: cur.type ? tx`Питомец ${titleCase(type)} вместо ${titleCase(cur.type)}` : tx`Питомец ${titleCase(type)}`,
        why: tx`${r.why} (Legendary, ур. 100)`, need: 'Auction House, потом прокачать', item: id,
        cost: g.price(id) || null, guide: role.guide, patch: r.patch,
        short: titleCase(type),
        slot: { id: 'pet', group: 'Питомец', label: 'Питомец', cur: cur.type ? titleCase(cur.type) : 'нет' },
      },
    });
  }
  return out.sort((a, b) => b.w - a.w).slice(0, all ? 3 : 2).map(x => x.step);
}
// Питомец для гемов: статы NEU плюс перки с условием из справочника (Scatha: Gemstone Fortune только на дрели;
// Bal: Pristine только в Magma Fields). Новый питомец заменяет перки старого (patch.gemPerks), зоны учитывает расчёт маршрутов.
const gemPet = st => ({
  guide: { path: 'guides/mining', text: 'Гайд Mining → Equipment' },
  delta: (nxt, now, type) => {
    const d = gemDelta(nxt, now);
    const perks = petPerks({ type, tier: 'LEGENDARY', level: 100 });
    // перк зоны (Bal — Magma Fields) тоже в весе: расчёт маршрутов сам выберет зону, где он действует
    const on = perks.filter(p => !p.drill || st.tool?.drill);
    const pw = on.reduce((a, p) => a + gemWeight({ [GEM_KEYS[p.stat]]: p.value }), 0);
    const cur = (st.perks || []).filter(p => !p.drill || st.tool?.drill).reduce((a, p) => a + gemWeight({ [GEM_KEYS[p.stat]]: p.value }), 0);
    const w = gemWeight(d) + pw - cur;
    if (!(Object.keys(d).length || perks.length || (st.perks || []).length) || w <= 0) return null;
    const why = [gemWhy(d), ...on.map(p => tx`+${fmtNum(p.value)} ${GEM_STAT_EN[GEM_KEYS[p.stat]]} (${p.label})`)].filter(Boolean).join(', ');
    return { w, why, patch: { gemExtra: d, gemPerks: perks } };
  },
});
/** Фарм: питомец по той же модели, что и общий Farming Fortune (crop-fortune.js farmingPet). */
function farmPetStep(member, sh) {
  const cur = farmingPet(member);
  const v = petFortune('ELEPHANT') - (cur.ff - cur.bandana); // Green Bandana можно перенести
  if (v <= 0) return null;
  return {
    title: cur.name ? tx`Питомец Elephant вместо ${cur.name}` : 'Питомец Elephant',
    why: tx`+${fmtNum(v)} Farming Fortune (Legendary, ур. 100)`, need: 'Auction House, потом прокачать', item: 'ELEPHANT;4',
    cost: sh.guideCtx().price('ELEPHANT;4') || null,
    guide: { path: 'guides/farming', text: 'Гайд Farming → Equipment' },
    patch: { farmingFortune: v },
    short: 'Elephant',
    slot: { id: 'pet', group: 'Питомец', label: 'Питомец', cur: cur.name || 'без Farming Fortune' },
  };
}

// Броня фарма: Farming Fortune частей по описанию (NEU, без reforge) вместе с бонусом комплекта против нынешних; цена — весь комплект
const FARM_ARMOR = ['MELON', 'CROPIE', 'SQUASH', 'FERMENTO', 'HELIANTHUS'];
const FARM_PARTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
function farmArmorSteps(member, ctx, sh) {
  const setFF = ids => ids.reduce((a, id) => a + loreFarmingFortune(ctx.items?.get?.(id)), 0) + setBonusOf(ids);
  const name = k => (ctx.name?.(tx`${k}_CHESTPLATE`) || k).replace(/ Chestplate$/, '') + ' Armor';
  const reqOf = k => (ctx.catalog?.items?.[tx`${k}_CHESTPLATE`]?.requires || []).find(r => /^skill:farming:/.test(r.node))?.node.split(':')[2] || 0;
  const now = Object.values(generalFarmingFortune(member).armorIds), curFF = setFF(now);
  const count = k => now.filter(id => id.startsWith(tx`${k}_`)).length;
  const cur = [...FARM_ARMOR].reverse().reduce((a, k) => (count(k) > count(a) ? k : a), FARM_ARMOR.at(-1));
  const price = sh.guideCtx().price, lvl = Number(member?.skills?.farming?.level) || 0;
  return FARM_ARMOR.map(k => ({ k, ids: FARM_PARTS.map(p => tx`${k}_${p}`) })).map(x => ({ ...x, ff: setFF(x.ids) })).filter(x => x.ids.every(id => loreFarmingFortune(ctx.items?.get?.(id)) > 0) && x.ff > curFF && lvl >= reqOf(x.k)).map(({ k, ids, ff }) => {
    const parts = ids.map(id => price(id) || 0);
    return {
      title: name(k), why: tx`+${fmtNum(ff - curFF)} Farming Fortune с бонусом комплекта, без reforge`, need: 'Auction House или крафт у Garden', item: tx`${k}_CHESTPLATE`,
      cost: parts.every(Boolean) ? Math.round(parts.reduce((a, b) => a + b, 0)) : null,
      guide: { path: 'guides/farming', text: 'Гайд Farming → Equipment' },
      patch: { farmingFortune: ff - curFF },
      slot: { id: 'armor', group: 'Броня', label: 'Комплект', cur: count(cur) ? name(cur) : curFF ? 'другая броня' : 'без Farming Fortune' },
    };
  });
}

// Reforge брони и бура: лучший по статам гемов камень реформы (или кузнец) против нынешнего
const BLACKSMITH = { COMMON: 250, UNCOMMON: 500, RARE: 1000, EPIC: 2500, LEGENDARY: 5000, MYTHIC: 10000, DIVINE: 15000 };
const lowerKeys = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k.toLowerCase(), v]));
const refName = s => (s ? String(s).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'нет');
const refKey = s => String(s || '').toLowerCase().replace(/['’]/g, '').replace(/[\s-]+/g, '_');
function reforgeOptions(ctx, it) {
  const rarity = it.rarity;
  if (!rarity) return [];
  let cls;
  try { cls = classify(it, ctx.items?.get?.(it.id), null); } catch { return []; }
  const list = [];
  for (const [stone, r] of Object.entries(ctx.constants?.reforgestones || {})) {
    if (!reforgeFits(r, it, cls) || (r.requiredRarities && !r.requiredRarities.includes(rarity)) || !r.reforgeStats?.[rarity]) continue;
    list.push({ name: r.reforgeName, keys: [refKey(r.nbtModifier), refKey(r.reforgeName)], stone, apply: r.reforgeCosts?.[rarity] || 0, stats: lowerKeys(r.reforgeStats[rarity]) });
  }
  for (const r of Object.values(ctx.constants?.reforges || {})) {
    if (!reforgeFits(r, it, cls) || !r.reforgeStats?.[rarity]) continue;
    list.push({ name: r.reforgeName, keys: [refKey(r.reforgeName)], stone: null, apply: (BLACKSMITH[rarity] || 5000) * 5, stats: lowerKeys(r.reforgeStats[rarity]) });
  }
  return list;
}
function reforgeSteps(ctx, sh, st) {
  const g = sh.guideCtx();
  const groups = new Map();
  for (const it of [st.toolItem, ...(st.armorItems || [])].filter(x => x?.id)) {
    const opts = reforgeOptions(ctx, it);
    if (!opts.length) continue;
    const cur = it.reforge ? opts.find(o => o.keys.includes(refKey(it.reforge))) : null;
    const best = opts.map(o => ({ o, d: gemDelta(o.stats, cur?.stats || {}) })).sort((a, b) => gemWeight(b.d) - gemWeight(a.d))[0];
    if (!best || gemWeight(best.d) <= 0 || best.o === cur) continue;
    const kind = it === st.toolItem ? 'tool' : 'armor';
    const key = tx`${kind}:${best.o.name}`;
    const gr = groups.get(key) || { name: best.o.name, kind, d: {}, items: [], cost: 0, unpriced: false, stone: best.o.stone };
    for (const [k, v] of Object.entries(best.d)) gr.d[k] = (gr.d[k] || 0) + v;
    gr.items.push(it);
    const sp = best.o.stone ? g.price(best.o.stone) : 0;
    if (best.o.stone && !sp) gr.unpriced = true; else gr.cost += sp + best.o.apply;
    groups.set(key, gr);
  }
  return [...groups.values()].map(gr => ({
    title: gr.kind === 'tool' ? tx`Reforge ${gr.name} на ${ctx.name?.(gr.items[0].id) || gr.items[0].id}` : tx`Reforge ${gr.name} на броню: ${gr.items.length} шт.`,
    why: gemWhy(gr.d),
    need: gr.stone ? tx`${ctx.name?.(gr.stone) || gr.stone} у Anvil или The Hex` : 'у Blacksmith (Hub), случайный бросок',
    item: gr.stone || null, cost: gr.unpriced ? null : Math.round(gr.cost),
    guide: { path: 'guides/mining', text: 'Гайд Mining → Equipment' },
    patch: { gemExtra: gr.d },
    short: gr.name,
    slot: gr.kind === 'tool'
      ? { id: 'ref-tool', group: 'Инструмент', label: 'Reforge бура', cur: refName(gr.items[0].reforge) }
      : { id: 'ref-armor', group: 'Броня', label: 'Reforge брони', cur: [...new Set((st.armorItems || []).map(x => refName(x.reforge)))].join(', ') },
  }));
}

const loreStats = (ctx, it) => itemStats(it?.lore || ctx.items?.get?.(it?.id)?.lore || []).world || {};

/** Шаги Equipment из гайда с разницей статов «следующая вещь − нынешняя». */
function equipSteps(ctx, sh, key, pickDelta) {
  let P = null;
  try { P = equipPlan(sh.guideCtx(), key); } catch { P = null; }
  if (!P) return [];
  const out = [];
  for (const s of P.slots) {
    if (!s.next || !s.next.req?.ok) continue;
    const now = s.best ? loreStats(ctx, s.best.inst || { id: s.best.id }) : {};
    const nxt = loreStats(ctx, { id: s.next.id });
    const delta = pickDelta(nxt, now, { out: s.best?.id || null, in: s.next.id });
    if (!delta) continue;
    const cost = s.price || s.craftCost || null;
    out.push({
      title: s.best ? tx`${ctx.name?.(s.next.id) || s.next.id} вместо ${ctx.name?.(s.best.id) || s.best.id}` : tx`${ctx.name?.(s.next.id) || s.next.id} в слот ${s.name}`,
      why: s.next.why, need: s.how || null, item: s.next.id, cost, guide: { path: tx`guides/${key}`, text: tx`Гайд ${key === 'mining' ? 'Mining' : key === 'farming' ? 'Farming' : key} → Equipment` },
      patch: delta,
      short: ctx.name?.(s.next.id) || s.next.id,
      slot: { id: tx`eq-${s.key}`, group: 'Equipment', label: s.name, cur: s.best ? ctx.name?.(s.best.id) || s.best.id : 'пусто', curItem: s.best?.id || null },
    });
  }
  return out;
}

/** Кандидаты улучшений способа: { title, why, need, item, cost, guide, patch } — patch меняет opts расчёта. */
export function methodCandidates(def, member, ctx, opts, computed, sh, base = {}, all = false) {
  const out = [];
  if (computed?.gemStats) {
    const st = computed.gemStats, route = { zone: computed.gemZone, gem: computed.bestGem };
    out.push(...equipSteps(ctx, sh, 'mining', (nxt, now, swap) => {
      const d = {};
      for (const [k, to] of Object.entries(GEM_KEYS)) { const v = (nxt[k] || 0) - (now[k] || 0); if (v) d[to] = (d[to] || 0) + v; }
      return gemWeight(gearDelta(st, swap, route, d)) > 0 ? { gemExtra: d, gemGear: [swap] } : null;
    }));
    out.push(...hotmSteps(st));
    out.push(...gemSlotSteps(ctx, sh, st, all));
    out.push(...engineSteps(ctx, sh, st, all));
    const drill = drillStep(ctx, sh, st, route);
    if (drill && !out.some(c => c.item === drill.item)) out.push(drill);
    out.push(...reforgeSteps(ctx, sh, st));
    out.push(...petSteps(ctx, sh, { type: st.petType, stats: st.petStats }, gemPet(st), all));
    if (all) out.push(...paceSteps(computed));
  }
  if (opts.magicFind != null && usesMagicFind(def.id)) {
    const mf = sh.mf();
    const cookie = mf?.temp?.find(t => t.key === 'cookie');
    if (cookie && !cookie.active) out.push({ title: 'Booster Cookie', why: tx`+${cookie.mf} Magic Find на 4 дня, заодно больше опыта`, need: 'купить на Bazaar и съесть', item: 'BOOSTER_COOKIE', cost: cookie.cost || null, guide: { path: 'gear', anchor: 'mf', text: 'Снаряжение → Magic Find' }, patch: { magicFind: opts.magicFind + cookie.mf }, slot: { id: 'cookie', group: 'Magic Find', label: 'Booster Cookie', cur: 'нет' } });
    (mf?.next || []).filter(x => x.cost > 0).slice(0, all ? 4 : 2).forEach((n, i) => {
      out.push({ title: n.label, why: tx`+${n.mf} Magic Find`, need: n.how || null, item: n.id || null, cost: n.cost, guide: { path: 'gear', anchor: 'mf', text: 'Снаряжение → Magic Find' }, patch: { magicFind: opts.magicFind + n.mf }, slot: { id: tx`mf-${i}`, group: 'Magic Find', label: n.label, cur: 'нет' } });
    });
  }
  if (def.id === 'farming') {
    out.push(...equipSteps(ctx, sh, 'farming', (nxt, now) => {
      const v = (nxt.farming_fortune || 0) - (now.farming_fortune || 0);
      return v > 0 ? { farmingFortune: v } : null;
    }));
    const pet = opts.farmingFortune == null && typeof base.farmingFortune === 'number' ? farmPetStep(member, sh) : null;
    if (pet) out.push(pet);
    if (all && opts.farmingFortune == null) out.push(...farmArmorSteps(member, ctx, sh));
  }
  return out;
}

// Темп (доля часа, когда ломаешь блоки): не покупка, а своя оценка игрока; в «лучший набор» не входит
const PACE = [0.5, 0.6, 0.8, 0.9];
function paceSteps(computed) {
  const cur = computed?.gemUptime ?? 0.7;
  return PACE.filter(x => Math.abs(x - cur) > 1e-6).map(x => ({
    title: tx`Копаю ${Math.round(x * 100)}% времени`, why: 'своя оценка темпа вместо допущения сайта', need: null, item: null, cost: 0, free: true, pace: true,
    patch: { gemUptime: x },
    slot: { id: 'pace', group: 'Темп', label: 'Сколько времени копаешь', cur: tx`${Math.round(cur * 100)}%${computed?.gemUptimeAssumed ? ' (допущение)' : ''}`, pace: true },
  }));
}

export const mergePatch = (opts, patches, base) => {
  const o = { ...opts };
  for (const p of patches) {
    if (p.gemUptime != null) o.gemUptime = p.gemUptime;
    if (p.gemPerks) o.gemPerks = p.gemPerks;
    if (p.gemGear) o.gemGear = [...(o.gemGear || []), ...p.gemGear];
    if (p.gemExtra) { const g = { ...(o.gemExtra || {}) }; for (const [k, v] of Object.entries(p.gemExtra)) g[k] = (g[k] || 0) + v; o.gemExtra = g; }
    if (p.magicFind != null) o.magicFind = (o.magicFind ?? 0) + (p.magicFind - opts.magicFind);
    if (p.farmingFortune) o.farmingFortune = (o.farmingFortune ?? base.farmingFortune) + p.farmingFortune;
  }
  return o;
};

/**
 * Улучшения способа с прибавкой и окупаемостью, до 8 штук в списке; набор «если улучшить всё» — один совместимый
 * набор по всем кандидатам (до обрезки списка): по одной вещи на место (slot), без повторной покупки, с шагами,
 * которые поодиночке дают 0, а вместе переходят порог (например, тики Mining Speed).
 * Порядок списка: бесплатные (ресурсы вроде Powder) → с ценой по «цена за прибавку» → без известной цены (не как бесплатные).
 * @returns {{ list: object[], future: number|null, set: { gainPerHour, cost, unpriced, steps: string[] } } | null}
 */
export function methodUpgrades(def, member, ctx, opts, computed, sh, base = {}) {
  if (!computed?.coinsPerHour || !def.compute) return null;
  return rankUpgrades(def, member, ctx, opts, computed, methodCandidates(def, member, ctx, opts, computed, sh, base), base);
}

/** То же по готовому списку кандидатов (для проверок): прибавка каждого, порядок, совместимый набор. */
export function rankUpgrades(def, member, ctx, opts, computed, cands, base = {}) {
  if (!computed?.coinsPerHour || !def.compute || !cands?.length) return null;
  const run = o => { try { return def.compute(ctx, member, o)?.coinsPerHour || 0; } catch { return 0; } };
  const now = computed.coinsPerHour;
  const evals = cands.map(c => ({ c, gain: Math.round(run(mergePatch(opts, [c.patch], base)) - now) }));
  const list = [];
  for (const { c, gain } of evals) {
    if (gain <= 0) continue;
    const { patch, ...rest } = c;
    const unpriced = c.cost == null && !c.free;
    list.push({ ...rest, unpriced, gainPerHour: gain, paybackHours: c.cost ? Math.round(c.cost / gain) : null });
  }
  if (!list.length && !evals.length) return null;
  const kind = x => (x.cost > 0 ? 1 : x.unpriced ? 2 : 0);
  list.sort((a, b) => kind(a) - kind(b) || (kind(a) === 1 ? a.cost / a.gainPerHour - b.cost / b.gainPerHour : 0) || b.gainPerHour - a.gainPerHour);
  const set = upgradeSet(evals, opts, base, run, now);
  if (!list.length && !(set.gainPerHour > 0)) return null;
  const top = list.slice(0, 8);
  const future = Math.max(now + (top.length ? Math.max(...top.map(x => x.gainPerHour)) : 0), Math.round(now + set.gainPerHour));
  return { list: top, future, set };
}

const slotOf = c => c.slot?.id || c.item || c.title;
/** Один совместимый набор: лучший шаг на каждое место, затем шаги с нулём по одному, если вместе они что-то дают. */
function upgradeSet(evals, opts, base, run, now) {
  const bySlot = new Map();
  for (const e of evals) if (e.gain > 0 && (!bySlot.has(slotOf(e.c)) || e.gain > bySlot.get(slotOf(e.c)).gain)) bySlot.set(slotOf(e.c), e);
  let picked = [...bySlot.values()];
  const total = arr => run(mergePatch(opts, arr.map(e => e.c.patch), base)) - now;
  let gain = picked.length ? total(picked) : 0;
  // Шаги с нулевой прибавкой поодиночке: пробуем добавить на свободные места, оставляем, если набор растёт
  const zero = evals.filter(e => e.gain <= 0 && !bySlot.has(slotOf(e.c)));
  const free = new Map();
  for (const e of zero) { const k = slotOf(e.c); if (!free.has(k)) free.set(k, []); free.get(k).push(e); }
  if (free.size) {
    const extra = [...free.values()].map(arr => arr.reduce((best, e) => (total([...picked, e]) > total([...picked, best]) ? e : best)));
    let withExtra = [...picked, ...extra];
    let g2 = total(withExtra);
    if (g2 > gain + 1) {
      // убираем лишние: шаг, без которого прибавка не падает, в набор не входит
      for (const e of extra) { const w = withExtra.filter(x => x !== e); const g = total(w); if (g >= g2 - 1) { withExtra = w; g2 = g; } }
      picked = withExtra; gain = g2;
    }
  }
  // По одному шагу на место (slot), поэтому повторной покупки нет: одинаковые камни в разных слотах — разные покупки
  let cost = 0, unpriced = false;
  for (const e of picked) {
    const c = e.c;
    if (c.cost == null && !c.free) { unpriced = true; continue; }
    cost += c.cost || 0;
  }
  return { gainPerHour: Math.max(0, Math.round(gain)), cost: Math.round(cost), unpriced, steps: picked.map(e => e.c.title) };
}
