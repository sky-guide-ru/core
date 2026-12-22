// Связи между ветками, выведенные из данных: откуда берутся вещи цели (NEU: сундуки этажей, дроп слееров, рецепты → коллекции)
// и какие цели дают уровни, нужные другим целям (скилл, Catacombs, Slayer). Вызывается при сборке графа, до слоя правок владельца.
import { itemSources, conditionStage } from './catalog-link.js';
import COLL from '../collections/data/resource.json' with { type: 'json' };
import { tx } from '../../i18n/msg.js';

const BY = 'Claude, 12.12.2026 (связи между ветками; на согласование)';
const CAT_BRANCH = { FARMING: 'farming', MINING: 'mining', COMBAT: 'combat', FORAGING: 'foraging', FISHING: 'fishing', RIFT: 'rift' };
const CAT_RU = { FARMING: 'Farming', MINING: 'Mining', COMBAT: 'Combat', FORAGING: 'Foraging', FISHING: 'Fishing', RIFT: 'Rift' };
const norm = id => String(id).replace(':', '-');
const COLL_BY_ID = new Map();
for (const [cat, c] of Object.entries(COLL.collections)) for (const [id, v] of Object.entries(c.items)) COLL_BY_ID.set(norm(id), { cat, name: v.name });

const flat = needs => needs.flatMap(n => (typeof n === 'string' ? [n] : n.any));

/** Условие → цель, которая даёт этот уровень (или null) */
export const providerOf = (cond, milestones) => (/^(hotm|skill|slayer|catacombs|rep):/.test(cond) && milestones[cond] ? cond : null);

/**
 * Добавляет в граф (на месте) цели-поставщики и список `sources`.
 * @param {{ milestones: object, requires: Map<string, object>, opens: Map<string, object> }} g
 */
export function expandGraph(g) {
  const open = (from, to, why) => { const k = `${from}>${to}`; if (!g.opens.has(k)) g.opens.set(k, { from, to, why: why.slice(0, 100), by: BY, ...(from === 'island:hub' ? { fromStart: true } : {}) }); };
  const conds = new Set();
  for (const r of g.requires.values()) for (const n of flat(r.needs)) conds.add(n);

  // 1. уровни скиллов, Catacombs и слееров, нужные другим целям, — цели своих веток
  const used = { skill: {}, slayer: {}, cata: new Set() };
  for (const c of conds) {
    let m;
    if ((m = /^skill:(\w+):(\d+)$/.exec(c))) (used.skill[m[1]] ||= new Set()).add(+m[2]);
    else if ((m = /^slayer:(\w+):(\d+)$/.exec(c))) (used.slayer[m[1]] ||= new Set()).add(+m[2]);
    else if ((m = /^catacombs:(\d+)$/.exec(c))) used.cata.add(+m[1]);
  }
  // этапы рубежей — по правилам справочника (catalog/stage.js nodeStage): Combat 15 — ранний, Zombie Slayer 6 — средний
  // рубежи скиллов каждые 5 уровней (до 50: ниже кап ни у одного скилла) и уровни Slayer 1–9: цели, которые игрок качает сам
  for (const s of ['combat', 'mining', 'farming', 'foraging', 'fishing', 'enchanting', 'alchemy', 'taming', 'carpentry', 'hunting']) for (let n = 5; n <= 50; n += 5) (used.skill[s] ||= new Set()).add(n);
  for (const b of ['zombie', 'spider', 'wolf', 'enderman', 'blaze', 'vampire']) for (let n = 1; n <= 9; n++) (used.slayer[b] ||= new Set()).add(n);
  const chain = (ids, make, rootFrom, rootWhy, nodeWhy) => {
    ids.forEach((n, i) => {
      const id = make(n);
      if (i === 0) open(rootFrom, id, rootWhy);
      else open(make(ids[i - 1]), id, nodeWhy(n));
    });
  };
  for (const [s, set] of Object.entries(used.skill)) {
    const lv = [...set].sort((a, b) => a - b), name = s[0].toUpperCase() + s.slice(1);
    for (const n of lv) g.milestones[`skill:${s}:${n}`] ||= { title: `${name} ${n}`, titleEn: `${name} ${n}`, branch: s, stage: conditionStage(`skill:${s}:${n}`) || (n < 15 ? 'early' : n < 30 ? 'mid' : n < 45 ? 'late' : 'endgame'), check: { skill: [s, n] }, derived: true };
    chain(lv, n => `skill:${s}:${n}`, 'island:hub', tx`доступно с нуля: ${name} качается с первого действия`, n => tx`${name} ${n}: следующий рубеж уровня`);
  }
  for (const [b, set] of Object.entries(used.slayer)) {
    const lv = [...set].sort((a, b2) => a - b2);
    for (const n of lv) g.milestones[`slayer:${b}:${n}`] ||= { title: `${b[0].toUpperCase() + b.slice(1)} Slayer ${n}`, titleEn: `${b[0].toUpperCase() + b.slice(1)} Slayer ${n}`, branch: 'slayers', stage: conditionStage(`slayer:${b}:${n}`) || (n < 3 ? 'early' : n < 6 ? 'mid' : n < 8 ? 'late' : 'endgame'), check: { slayerLevel: [b, n] }, derived: true };
    chain(lv, n => `slayer:${b}:${n}`, `slayer_boss:${b}:1`, tx`уровень Slayer растёт с убийств боссов ${b}`, n => tx`${b[0].toUpperCase() + b.slice(1)} Slayer ${n}: следующий рубеж уровня`);
  }
  const cl = [...used.cata].sort((a, b) => a - b);
  for (const n of cl) g.milestones[`catacombs:${n}`] ||= { title: `Catacombs ${n}`, titleEn: `Catacombs ${n}`, branch: 'dungeons', stage: conditionStage(`catacombs:${n}`) || (n < 9 ? 'early' : n < 24 ? 'mid' : n < 36 ? 'late' : 'endgame'), check: { cata: n }, derived: true };
  chain(cl, n => `catacombs:${n}`, 'floor:F0', 'опыт Catacombs идёт с первого захода в Entrance', n => tx`Catacombs ${n}: следующий рубеж уровня`);
  // рубежи одной линии берутся по порядку: следующий недоступен, пока не взят предыдущий (иначе игроку с Blaze Slayer 0 предлагался «Blaze Slayer 6»)
  const inOrder = (ids, src, first) => ids.forEach((id, i) => {
    const prev = i === 0 ? first : ids[i - 1]; if (!prev) return;
    const ex = g.requires.get(id);
    g.requires.set(id, { ...(ex || { src, checked: '2026-12-13' }), to: id, needs: [...new Set([...(ex?.needs || []), prev])] });
  });
  inOrder(cl.map(n => `catacombs:${n}`), 'порядок прокачки уровней Catacombs (справочник: опыт Catacombs копится по уровням)');
  // уровень Slayer 1 берётся только после первой победы над боссом; дальше рубежи отбирает маршрут (planFor: ближайший невзятый в линии)
  for (const b of Object.keys(used.slayer)) inOrder([`slayer:${b}:1`], 'опыт Slayer идёт с побед над боссом', `slayer_boss:${b}:1`);

  // 2. откуда берутся вещи цели
  const sources = [...(g.extraSources || [])];
  for (const [id, m] of Object.entries(g.milestones)) {
    const items = new Set([...(m.items || []), ...(m.item ? [m.item] : [])]);
    const seen = new Set();
    for (const it of items) for (const s of itemSources(it, m.line ? m.line.filter(x => x !== it) : [])) {
      if (seen.has(s.from)) continue;
      seen.add(s.from);
      sources.push({ from: s.from, to: id, kind: s.kind, via: s.via || it, src: 'справочник (рёбра craft/forge/drop/dungeon_chest)' });
    }
  }
  // условие «коллекция N» → источник: цель коллекции (первый тир), чтобы у цели был предок-коллекция
  for (const r of g.requires.values()) for (const n of flat(r.needs)) {
    const m = /^collection:([\w-]+):\d+$/.exec(n);
    if (m && COLL_BY_ID.has(m[1])) sources.push({ from: `collection:${m[1]}:1`, to: r.to, kind: 'collection', via: m[1], src: `условие ${n}` });
  }
  // 3. коллекции: цель на каждую нужную коллекцию, доступна с нуля
  for (const s of sources) {
    const m = /^collection:([\w-]+):1$/.exec(s.from);
    const info = m && COLL_BY_ID.get(m[1]);
    if (!info || g.milestones[s.from]) continue;
    g.milestones[s.from] = { title: tx`Коллекция: ${info.name}`, titleEn: `${info.name} collection`, branch: CAT_BRANCH[info.cat], stage: 'early', check: { col: m[1] }, derived: true };
    const skill = Object.keys(g.milestones).filter(k => k.startsWith(`skill:${info.cat.toLowerCase()}:`)).sort((a, b) => +a.split(':')[2] - +b.split(':')[2])[0];
    if (skill) open(skill, s.from, tx`${info.name}: материал для вещей, которые крафтятся из него`);
    else open('island:hub', s.from, tx`доступно с нуля: коллекция ${info.name} копится с первого предмета`);
  }
  g.sources = sources.filter(s => g.milestones[s.from] || /^(floor|slayer_boss|kuudra):/.test(s.from));
}
