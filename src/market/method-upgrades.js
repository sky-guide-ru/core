// «С улучшениями» для окна способа заработка: следующие шаги из гайдов (Equipment, узлы HotM, Magic Find),
// прибавка к доходу — тот же расчёт способа заново с улучшенным статом, цена и окупаемость.
// Прибавка считается только там, где стат реально входит в расчёт: гемы (Mining Speed, Fortune, Pristine),
// слееры и мобы (Magic Find), фарм культур (Farming Fortune). Без такого стата улучшений не выдумываем.
import { equipPlan } from '../guides/equipment.js';
import { collectOwned } from '../advisor/lib/util.js';
import { itemStats } from '../calc/stats.js';
import { magicFind } from '../calc/magic-find.js';
import { TREES } from '../guides/trees/data.js';
import { itemGems } from '../calc/gems.js';
import { calc } from '../guides/trees/index.js';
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
  { id: 'professional', key: 'speed', stat: 'Mining Speed на гемах' },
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
    // Узел ещё не открыт и HotM низкий — до него не дотянуться одной прокачкой
    if (cur >= def.max || (cur === 0 && (st.hotmLvl || 0) < 7)) continue;
    const at = level => (level > 0 ? Number(calc(def.stats.stat, { level, potm: st.potm || 0 })) || 0 : 0);
    const add = at(def.max) - at(cur);
    if (!(add > 0)) continue;
    let powder = 0;
    for (let l = Math.max(1, cur); l < def.max; l++) powder += Number(calc(def.cost, { level: l, potm: st.potm || 0 })) || 0;
    const pw = POWDER[def.powder] || 'Powder';
    out.push({
      title: tx`${def.name} в HotM: ${cur} → ${def.max}`,
      why: tx`+${fmtNum(add)} ${n.stat}`,
      need: powder > 0 ? tx`≈${fmtBig(powder)} ${pw}` : pw,
      cost: 0, free: pw,
      guide: { path: 'guides/mining', text: 'Гайд Mining → HotM' },
      patch: { gemExtra: { [n.key]: add } },
    });
  }
  return out;
}

// Камни в слотах бура и брони: Jade — Mining Fortune, Amber — Mining Speed, Topaz — Pristine. Считаем до Perfect: это потолок.
const GEM_TO = { JADE: 'fortune', AMBER: 'speed', TOPAZ: 'pristine' };
const GEM_EN = { JADE: 'Mining Fortune', AMBER: 'Mining Speed', TOPAZ: 'Pristine' };
const QRU = { FINE: 'Fine', FLAWLESS: 'Flawless', PERFECT: 'Perfect' };
function gemSlotSteps(ctx, sh, st) {
  const costs = ctx.constants?.gemstonecosts;
  if (!costs) return [];
  const g = sh.guideCtx();
  const items = [st.toolItem, ...(st.armorItems || [])].filter(it => it?.id);
  const out = [];
  for (const it of items) {
    let plan = null;
    try { plan = itemGems(it, { costs, role: 'mining', price: g.price, sell: g.price, coins: g.adv?.liquid || 0 }); } catch { plan = null; }
    if (!plan) continue;
    const d = {}; const add = {}; let cost = 0; let n = 0; let unpriced = false;
    for (const s of plan.slots) {
      if (s.done || !GEM_TO[s.gem]) continue;
      const opt = s.options.find(o => o.quality === 'PERFECT') || s.options[s.options.length - 1];
      if (!opt || !(opt.gain > 0)) continue;
      if (opt.cost == null) unpriced = true; else cost += opt.cost;
      d[GEM_TO[s.gem]] = (d[GEM_TO[s.gem]] || 0) + opt.gain;
      add[s.gem] = (add[s.gem] || 0) + opt.gain;
      n++;
    }
    if (!n) continue;
    const name = ctx.name?.(it.id) || plan.name || it.id;
    out.push({
      title: tx`Камни в ${name}: ${n} шт. до Perfect`,
      why: Object.entries(add).map(([gm, v]) => tx`+${fmtNum(v)} ${GEM_EN[gm]}`).join(', '),
      need: 'вставить или заменить у Gemstone Grinder (Dwarven Mines)', item: it.id,
      cost: unpriced ? null : Math.round(cost),
      guide: { path: 'gear', anchor: 'gems', text: 'Снаряжение → Гемы' },
      patch: { gemExtra: d },
    });
  }
  return out;
}

// Двигатель бура: Mining Speed по вики «Drill Engine». Деталь переносится между бурами у Jotraeline Greatforge.
const ENGINES = [['MITHRIL_DRILL_ENGINE', 50], ['TITANIUM_DRILL_ENGINE', 100], ['RUBY_POLISHED_DRILL_ENGINE', 150], ['SAPPHIRE_POLISHED_DRILL_ENGINE', 250], ['AMBER_POLISHED_DRILL_ENGINE', 400]];
function engineStep(ctx, sh, st) {
  const it = st.toolItem;
  if (!it || !/DRILL/.test(it.id) || /GAUNTLET/.test(it.id)) return null;
  const cur = (it.upgrades || []).find(u => u.kind === 'drill' && /DRILL_ENGINE/.test(u.id));
  const curSpeed = cur ? (ENGINES.find(e => e[0] === cur.id)?.[1] || 0) : 0;
  const [best, speed] = ENGINES[ENGINES.length - 1];
  if (curSpeed >= speed) return null;
  const price = sh.guideCtx().price(best) || null;
  return {
    title: cur ? tx`${ctx.name?.(best) || best} вместо ${ctx.name?.(cur.id) || cur.id}` : tx`${ctx.name?.(best) || best} в бур`,
    why: tx`+${speed - curSpeed} Mining Speed`, need: 'поставить у Jotraeline Greatforge (Dwarven Mines)', item: best, cost: price,
    guide: { path: 'guides/mining', text: 'Гайд Mining → Equipment' },
    patch: { gemExtra: { speed: speed - curSpeed } },
  };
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
    const delta = pickDelta(nxt, now);
    if (!delta) continue;
    const cost = s.price || s.craftCost || null;
    out.push({
      title: s.best ? tx`${ctx.name?.(s.next.id) || s.next.id} вместо ${ctx.name?.(s.best.id) || s.best.id}` : tx`${ctx.name?.(s.next.id) || s.next.id} в слот ${s.name}`,
      why: s.next.why, need: s.how || null, item: s.next.id, cost, guide: { path: tx`guides/${key}`, text: tx`Гайд ${key === 'mining' ? 'Mining' : key === 'farming' ? 'Farming' : key} → Equipment` },
      patch: delta,
    });
  }
  return out;
}

/** Кандидаты улучшений способа: { title, why, need, item, cost, guide, patch } — patch меняет opts расчёта. */
function candidates(def, member, ctx, opts, computed, sh) {
  const out = [];
  if (computed?.gemStats) {
    const st = computed.gemStats;
    out.push(...equipSteps(ctx, sh, 'mining', (nxt, now) => {
      const d = {};
      for (const [k, to] of Object.entries(GEM_KEYS)) { const v = (nxt[k] || 0) - (now[k] || 0); if (v) d[to] = (d[to] || 0) + v; }
      return (d.speed || 0) / 30 + (d.fortune || 0) + (d.pristine || 0) * 40 > 0 ? { gemExtra: d } : null;
    }));
    out.push(...hotmSteps(st));
    out.push(...gemSlotSteps(ctx, sh, st));
    const eng = engineStep(ctx, sh, st);
    if (eng) out.push(eng);
  }
  if (opts.magicFind != null && /^(slayer-|mobs-)/.test(def.id)) {
    const mf = sh.mf();
    const cookie = mf?.temp?.find(t => t.key === 'cookie');
    if (cookie && !cookie.active) out.push({ title: 'Booster Cookie', why: tx`+${cookie.mf} Magic Find на 4 дня, заодно больше опыта`, need: 'купить на Bazaar и съесть', item: 'BOOSTER_COOKIE', cost: cookie.cost || null, guide: { path: 'gear', anchor: 'mf', text: 'Снаряжение → Magic Find' }, patch: { magicFind: opts.magicFind + cookie.mf } });
    for (const n of (mf?.next || []).filter(x => x.cost > 0).slice(0, 2)) {
      out.push({ title: n.label, why: tx`+${n.mf} Magic Find`, need: n.how || null, item: n.id || null, cost: n.cost, guide: { path: 'gear', anchor: 'mf', text: 'Снаряжение → Magic Find' }, patch: { magicFind: opts.magicFind + n.mf } });
    }
  }
  if (def.id === 'farming') {
    out.push(...equipSteps(ctx, sh, 'farming', (nxt, now) => {
      const v = (nxt.farming_fortune || 0) - (now.farming_fortune || 0);
      return v > 0 ? { farmingFortune: v } : null;
    }));
  }
  return out;
}

const mergePatch = (opts, patches, base) => {
  const o = { ...opts };
  for (const p of patches) {
    if (p.gemExtra) { const g = { ...(o.gemExtra || {}) }; for (const [k, v] of Object.entries(p.gemExtra)) g[k] = (g[k] || 0) + v; o.gemExtra = g; }
    if (p.magicFind != null) o.magicFind = (o.magicFind ?? 0) + (p.magicFind - opts.magicFind);
    if (p.farmingFortune) o.farmingFortune = (o.farmingFortune ?? base.farmingFortune) + p.farmingFortune;
  }
  return o;
};

/**
 * Улучшения способа с прибавкой и окупаемостью, лучшие (прибавка на монету) первыми, до 6 штук; потолок — со всеми шагами.
 * @returns {{ list: object[], future: number|null } | null}
 */
export function methodUpgrades(def, member, ctx, opts, computed, sh, base = {}) {
  if (!computed?.coinsPerHour || !def.compute) return null;
  const cands = candidates(def, member, ctx, opts, computed, sh);
  if (!cands.length) return null;
  const run = o => { try { return def.compute(ctx, member, o)?.coinsPerHour || 0; } catch { return 0; } };
  const now = computed.coinsPerHour;
  const list = [];
  for (const c of cands) {
    const gain = Math.round(run(mergePatch(opts, [c.patch], base)) - now);
    if (gain <= 0) continue;
    const { patch, ...rest } = c;
    list.push({ ...rest, gainPerHour: gain, paybackHours: c.cost ? Math.round(c.cost / gain) : null });
  }
  if (!list.length) return null;
  list.sort((a, b) => (a.cost ? a.cost / a.gainPerHour : 0) - (b.cost ? b.cost / b.gainPerHour : 0) || b.gainPerHour - a.gainPerHour);
  const top = list.slice(0, 6);
  // Потолок «если улучшить всё»: все шаги с прибавкой, а не только показанные
  const kept = new Set(list.map(x => x.title));
  const all = run(mergePatch(opts, cands.filter(c => kept.has(c.title)).map(c => c.patch), base));
  const future = Math.max(now + Math.max(...top.map(x => x.gainPerHour)), Math.round(all));
  return { list: top, future };
}
