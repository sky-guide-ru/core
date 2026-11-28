// «С улучшениями» для окна способа заработка: следующие шаги из гайдов (Equipment, узлы HotM, Magic Find),
// прибавка к доходу — тот же расчёт способа заново с улучшенным статом, цена и окупаемость.
// Прибавка считается только там, где стат реально входит в расчёт: гемы (Mining Speed, Fortune, Pristine),
// слееры и мобы (Magic Find), фарм культур (Farming Fortune). Без такого стата улучшений не выдумываем.
import { equipPlan } from '../guides/equipment.js';
import { collectOwned } from '../advisor/lib/util.js';
import { itemStats } from '../calc/stats.js';
import { magicFind } from '../calc/magic-find.js';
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
    if (st.professional < 140) {
      out.push({ title: 'Professional в HotM до максимума', why: tx`+${(140 - st.professional) * 5} Mining Speed на гемах`, need: 'Gemstone Powder на узел Professional', cost: 0, free: 'Powder', guide: { path: 'guides/mining', text: 'Гайд Mining → HotM' }, patch: { gemExtra: { speed: (140 - st.professional) * 5 } } });
    }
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
 * Улучшения способа с прибавкой и окупаемостью, лучшие (прибавка на монету) первыми, до 4 штук.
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
  const top = list.slice(0, 4);
  const kept = new Set(top.map(x => x.title));
  const all = run(mergePatch(opts, cands.filter(c => kept.has(c.title)).map(c => c.patch), base));
  const future = Math.max(now + Math.max(...top.map(x => x.gainPerHour)), Math.round(all));
  return { list: top, future };
}
