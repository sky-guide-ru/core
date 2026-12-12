// «По силам ли цель сейчас»: общая проверка поверх графа. Требования (уровни, доступ) уже проверил маршрут;
// здесь — то, чего в требованиях нет: этап цели против этапа игрока, реальный путь добычи вещи по справочнику
// (где падает, с каким шансом, пройдено ли это место), цена входа и редкий исход (Superior — 4% призывов).
// Все числа — из справочника (sources: chance, where, req) и фактов гайдов (dragons-data), своих чисел здесь нет.
import { sourcesFor } from '../catalog/modes.js';
import { MILESTONES } from './graph.js';
import { getCatalog } from './catalog-link.js';
import { nodeInfo } from './describe.js';
import { statusOf } from './route.js';
import { DRAGONS } from '../guides/dragons-data.js';

const ORDER = ['novice', 'early', 'mid', 'late', 'endgame'];
const STAGE_RU = { novice: 'Начало игры', early: 'Ранняя игра', mid: 'Середина игры', late: 'Поздняя игра', endgame: 'Endgame' };
/** Больше стольких забегов/боёв в среднем на одну вещь — это долгий фарм, а не «шаг сейчас» */
export const RUNS_MAX = 40;
/** Больше стольких призывов в среднем ради нужного исхода — не «шаг сейчас» */
export const ATTEMPTS_MAX = 5;
const SLAYER_BOSS = { REVENANT_HORROR: 'zombie', TARANTULA_BROODFATHER: 'spider', SVEN_PACKMASTER: 'wolf', VOIDGLOOM_SERAPH: 'enderman', INFERNO_DEMONLORD: 'blaze', RIFTSTALKER_BLOODFIEND: 'vampire' };
const SLAYER_NAME = { zombie: 'zombie', revenant: 'zombie', spider: 'spider', tarantula: 'spider', wolf: 'wolf', sven: 'wolf', enderman: 'enderman', voidgloom: 'enderman', blaze: 'blaze', inferno: 'blaze', vampire: 'vampire' };
/** Вход в ветку: узел справочника, без которого её вещи недоступны */
export const BRANCH_ENTRY = { dungeons: 'floor:F0', kuudra: 'island:crimson_isle', rift: 'feature:rift', dragons: 'island:combat_3' };
const ru = id => nodeInfo(id).title?.ru || id;
const pct = c => `${(c * 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 })}%`;
const mln = v => (v >= 1e6 ? `${Math.round(v / 1e5) / 10} млн`.replace('.', ',') : `${Math.round(v / 1e3)} тыс.`);
const clean = n => String(n || '').replace(/§./g, '');
const fail = (kind, text, extra = {}) => ({ ok: false, kind, reason: text, ...extra });
const OK = { ok: true };
// место доступно игроку: пройдено или хотя бы открыто по требованиям; узел, которого профиль не видит, не блокирует
const reached = (ctx, node) => { const st = statusOf(ctx, node); return st.done || st.kind === 'untracked' ? true : false; };

function reqOk(ctx, req) {
  let m;
  if (!req) return OK;
  if ((m = /HotM (\d+)/.exec(req)) && !statusOf(ctx, `hotm:${m[1]}`).done) return fail('req', `нужен HotM ${m[1]}`, { need: `hotm:${m[1]}` });
  if ((m = /(\w+) Slayer (\d+)/.exec(req))) { const k = SLAYER_NAME[m[1].toLowerCase()]; if (k && !statusOf(ctx, `slayer:${k}:${m[2]}`).done) return fail('req', `нужен ${m[1]} Slayer ${m[2]}`, { need: `slayer:${k}:${m[2]}` }); }
  return OK;
}

function sourceOk(ctx, s, o, depth, seen) {
  const r = reqOk(ctx, s.req); if (!r.ok) return r;
  // замок способа — узел справочника (Kat поднимает редкость только с нужным Taming)
  if (s.reqNode && /^(skill|hotm|slayer|catacombs):/.test(s.reqNode) && !statusOf(ctx, s.reqNode).done) return fail('req', `нужен ${ru(s.reqNode)}`, { need: s.reqNode });
  if (s.kind === 'dungeon_chest' || s.kind === 'kuudra_chest') {
    if (s.where && !reached(ctx, s.where)) return fail('source', `падает в «${ru(s.where)}», а это место ещё не пройдено`, { need: s.where });
    const ch = Math.max(0, s.chance || 0, ...(s.chests || []).map(c => c.chance || 0));
    // сундук платный: самый дешёвый из тех, где вещь лежит, должен быть по карману
    const fee = Math.min(...[s.coins, ...(s.chests || []).map(c => c.coins)].filter(x => x > 0));
    if (Number.isFinite(fee) && fee > o.liquid) return fail('cost', `сундук с этой вещью стоит ${mln(fee)} монет («${ru(s.where)}»), сейчас столько нет`);
    if (ch > 0 && 1 / ch > RUNS_MAX) return fail('odds', `шанс ${pct(ch)} за забег («${ru(s.where)}»): в среднем около ${Math.round(1 / ch)} забегов`, { runs: Math.round(1 / ch) });
    return OK;
  }
  if (s.kind === 'drop') {
    const b = /^(\w+?)_(\d)_BOSS$/.exec(s.by || ''); const key = b && SLAYER_BOSS[b[1]];
    if (key && !statusOf(ctx, `slayer_boss:${key}:${b[2]}`).done) return fail('source', `падает с босса «${ru(`slayer_boss:${key}:${b[2]}`)}», он ещё не побеждён`, { need: `slayer_boss:${key}:${b[2]}` });
    // «.025% per Summoning Eye» (дроп с дракона): шанс при полном призыве из 8 глаз
    const perEye = !s.chance && /([\d.]+)% per Summoning Eye/.exec(s.chanceText || '');
    if (perEye && 100 / (+perEye[1] * 8) > RUNS_MAX) return fail('odds', `шанс ${String(+perEye[1]).replace('.', ',')}% за каждый свой Summoning Eye: даже с 8 глазами в среднем около ${Math.round(100 / (+perEye[1] * 8))} драконов`, { runs: Math.round(100 / (+perEye[1] * 8)) });
    // кто уже фармит этого босса сотнями, тому редкий дроп с него — рабочая цель (до 500 убийств в среднем)
    const farmed = key ? Object.values((ctx.m || ctx.member || ctx)?.slayers?.[key]?.kills || {}).reduce((a, b) => a + (Number(b) || 0), 0) >= 200 : false;
    if (s.chance > 0 && 1 / s.chance > (farmed ? 500 : RUNS_MAX * 5)) return fail('odds', `шанс дропа ${s.chanceText || pct(s.chance)}: в среднем около ${Math.round(1 / s.chance)} убийств`, { runs: Math.round(1 / s.chance) });
    return OK;
  }
  if (s.kind === 'craft' || s.kind === 'forge' || s.kind === 'kat') {
    if (depth >= 2) return OK;
    for (const i of s.inputs || []) {
      if (o.market && o.price(i.id) > 0) continue; // материал есть на рынке; общая цена проверяется у самой вещи
      const r2 = itemPath(ctx, i.id, o, depth + 1, seen);
      if (!r2.ok) return /^нужен /.test(r2.reason) ? r2 : fail(r2.kind, `нужен ${clean(getCatalog()?.items?.[i.id]?.name || i.id).replace(/^\[Lvl [^\]]*\]\s*/, '')}: ${r2.reason}`, { need: r2.need, runs: r2.runs });
    }
    return OK;
  }
  return OK;
}

/** Есть ли у вещи путь добычи, доступный игроку прямо сейчас (любой из источников справочника) */
export function itemPath(ctx, item, o, depth = 0, seen = new Set()) {
  const it = getCatalog()?.items?.[item];
  if (!it || seen.has(item)) return OK;
  seen.add(item);
  // способы под режим профиля: дроп мобов Stranded обычному игроку не считается (catalog/modes.js)
  const srcs = sourcesFor(item, getCatalog(), (ctx.m || ctx.member || ctx)?.gameMode).sources;
  if (!srcs.length) return OK;
  let worst = null;
  for (const s of srcs) { const r = sourceOk(ctx, s, o, depth, seen); if (r.ok) return OK; if (!worst || (r.kind === 'odds' && (worst.kind !== 'odds' || (r.runs || 1e9) < (worst.runs || 1e9)))) worst = r; } // из причин показываем ближайшую: место открыто, но шанс мал
  return worst;
}

const stageIdx = id => {
  const ms = MILESTONES[id];
  let i = ORDER.indexOf(ms?.stage || nodeInfo(id).stage);
  const items = ms?.items || (/^item:/.test(id) ? [id.slice(5)] : []);
  const cat = items.map(x => ORDER.indexOf(getCatalog()?.items?.[x]?.labels?.stage?.from)).filter(x => x >= 0);
  if (cat.length) i = Math.max(i, Math.min(...cat));
  return i;
};

/**
 * @param {object} ctx контекст игрока
 * @param {string} id цель графа
 * @param {{ market: boolean, style: string, price: (id: string) => number, liquid: number, me: number }} o me — индекс этапа игрока
 * @returns {{ ok: true, buy?: number } | { ok: false, kind: 'stage'|'source'|'odds'|'cost', reason: string, need?: string }}
 */
export function feasibility(ctx, id, o) {
  const ms = MILESTONES[id] || {};
  const si = stageIdx(id);
  // линии уровней (скиллы, Slayer, Catacombs, HotM, Garden) идут рубеж за рубежом: ближайший рубеж всегда по силам, этап у них не ворота
  const rung = /^(skill|slayer|catacombs|hotm|hotf|garden|collection|money|rep):/.test(id);
  if (!rung && si > o.me + 1) return fail('stage', `цель этапа «${STAGE_RU[ORDER[si]]}», до неё ещё далеко`);
  // ступень лестницы снаряжения на два этапа ниже игрока: он её перерос, даже если носит вещь не из этой лестницы
  if (ms.ladder && si >= 0 && si <= o.me - 1) return fail('past', 'ступень ниже твоего этапа');
  // редкий исход боя: нужный дракон выпадает не каждый призыв
  const dr = /^mob:(\w+)_ENDER_DRAGON_BOSS$/.exec(id);
  const dragon = dr && DRAGONS.find(d => d.key === dr[1].toLowerCase());
  const entry = ms.buy ? Object.entries(ms.buy).reduce((a, [k, n]) => a + o.price(k) * n, 0) : 0;
  if (dragon && 1 / dragon.chance > ATTEMPTS_MAX) {
    const n = Math.round(1 / dragon.chance);
    return fail('odds', `${dragon.name} появляется в ${pct(dragon.chance)} призывов: в среднем ${n} драконов${ms.buy?.SUMMONING_EYE ? `, это до ${n * ms.buy.SUMMONING_EYE} Summoning Eye` : ''}${entry > 0 ? ` (~${Math.round(entry * n / 1e6)} млн монет)` : ''}`, { runs: n });
  }
  // вход в ветку: вещи и возможности Dungeons, Kuudra, Rift и драконов не советуются, пока сама ветка закрыта
  const entry0 = BRANCH_ENTRY[ms.branch];
  if (entry0 && id !== entry0 && /^(item|feature|mob):/.test(id) && !reached(ctx, entry0)) return fail('source', `сначала «${ru(entry0)}»: без этого ветка закрыта`, { need: entry0 });
  if (entry > 0 && o.market && entry > o.liquid) return fail('cost', `вход стоит ~${Math.round(entry / 1e5) / 10} млн монет, сейчас столько нет`);
  if (!/^item:/.test(id)) return OK;
  const items = ms.items || [id.slice(5)];
  // покупка: любая из вещей цели по карману
  const prices = items.map(x => o.price(x)).filter(x => x > 0);
  const canBuy = o.market && o.style !== 'farm' && prices.length > 0 && Math.min(...prices) <= o.liquid;
  if (canBuy) return { ok: true, buy: Math.min(...prices) };
  let worst = null;
  for (const it of items) { const r = itemPath(ctx, it, o); if (r.ok) return OK; worst ||= r; }
  if (!worst) return OK;
  if (o.market && o.style !== 'farm' && prices.length) return fail('cost', `${worst.reason}; купить — ~${Math.round(Math.min(...prices) / 1e5) / 10} млн монет, сейчас столько нет`, { need: worst.need });
  return worst;
}
