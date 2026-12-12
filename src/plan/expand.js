// Связи между ветками, выведенные из данных: откуда берутся вещи цели (NEU: сундуки этажей, дроп слееров, рецепты → коллекции)
// и какие цели дают уровни, нужные другим целям (скилл, Catacombs, Slayer). Вызывается при сборке графа, до слоя правок владельца.
import { itemSources } from './catalog-link.js';
import COLL from '../collections/data/resource.json' with { type: 'json' };

const BY = 'Claude, 12.12.2026 (связи между ветками; на согласование)';
const CAT_BRANCH = { FARMING: 'farming', MINING: 'mining', COMBAT: 'combat', FORAGING: 'foraging', FISHING: 'fishing', RIFT: 'rift' };
const CAT_RU = { FARMING: 'Farming', MINING: 'Mining', COMBAT: 'Combat', FORAGING: 'Foraging', FISHING: 'Fishing', RIFT: 'Rift' };
const norm = id => String(id).replace(':', '-');
const COLL_BY_ID = new Map();
for (const [cat, c] of Object.entries(COLL.collections)) for (const [id, v] of Object.entries(c.items)) COLL_BY_ID.set(norm(id), { cat, name: v.name });

const flat = needs => needs.flatMap(n => (typeof n === 'string' ? [n] : n.any));

/** Условие → цель, которая даёт этот уровень (или null) */
export const providerOf = (cond, milestones) => {
  let m;
  let id = null;
  if ((m = /^hotm:(\d+)$/.exec(cond))) id = `ms:hotm-${m[1]}`;
  else if ((m = /^skill:(\w+):(\d+)$/.exec(cond))) id = `ms:skill-${m[1]}-${m[2]}`;
  else if ((m = /^slayer:(\w+):(\d+)$/.exec(cond))) id = `ms:slayer-${m[1]}-${m[2]}`;
  else if ((m = /^catacombs:(\d+)$/.exec(cond))) id = `ms:cata-${m[1]}`;
  else if ((m = /^rep:any:(\d+)$/.exec(cond))) id = `ms:rep-${m[1]}`;
  return id && milestones[id] ? id : null;
};

/**
 * Добавляет в граф (на месте) цели-поставщики и список `sources`.
 * @param {{ milestones: object, requires: Map<string, object>, opens: Map<string, object> }} g
 */
export function expandGraph(g) {
  const open = (from, to, why) => { const k = `${from}>${to}`; if (!g.opens.has(k)) g.opens.set(k, { from, to, why: why.slice(0, 100), by: BY, ...(from === 'ms:start' ? { fromStart: true } : {}) }); };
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
  const chain = (ids, make, rootFrom, rootWhy, nodeWhy) => {
    ids.forEach((n, i) => {
      const id = make(n);
      if (i === 0) open(rootFrom, id, rootWhy);
      else open(make(ids[i - 1]), id, nodeWhy(n));
    });
  };
  for (const [s, set] of Object.entries(used.skill)) {
    const lv = [...set].sort((a, b) => a - b), name = s[0].toUpperCase() + s.slice(1);
    for (const n of lv) g.milestones[`ms:skill-${s}-${n}`] ||= { title: `${name} ${n}`, titleEn: `${name} ${n}`, branch: s, stage: n < 15 ? 'early' : n < 30 ? 'mid' : n < 45 ? 'late' : 'endgame', check: { skill: [s, n] }, derived: true };
    chain(lv, n => `ms:skill-${s}-${n}`, 'ms:start', `доступно с нуля: ${name} качается с первого действия`, n => `${name} ${n}: следующий рубеж уровня`);
  }
  for (const [b, set] of Object.entries(used.slayer)) {
    const lv = [...set].sort((a, b2) => a - b2);
    for (const n of lv) g.milestones[`ms:slayer-${b}-${n}`] ||= { title: `${b[0].toUpperCase() + b.slice(1)} Slayer ${n}`, titleEn: `${b} Slayer ${n}`, branch: 'slayers', stage: n < 3 ? 'early' : n < 6 ? 'mid' : n < 8 ? 'late' : 'endgame', check: { slayerLevel: [b, n] }, derived: true };
    chain(lv, n => `ms:slayer-${b}-${n}`, `slayer_boss:${b}:1`, `уровень Slayer растёт с убийств боссов ${b}`, n => `Slayer ${b} ${n}: следующий рубеж уровня`);
  }
  const cl = [...used.cata].sort((a, b) => a - b);
  for (const n of cl) g.milestones[`ms:cata-${n}`] ||= { title: `Catacombs ${n}`, titleEn: `Catacombs ${n}`, branch: 'dungeons', stage: n < 9 ? 'early' : n < 24 ? 'mid' : n < 36 ? 'late' : 'endgame', check: { cata: n }, derived: true };
  chain(cl, n => `ms:cata-${n}`, 'floor:F0', 'опыт Catacombs идёт с первого захода в Entrance', n => `Catacombs ${n}: следующий рубеж уровня`);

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
  // условие «коллекция N» → источник: цель коллекции под своим хабом (чтобы у цели был предок-коллекция)
  for (const r of g.requires.values()) for (const n of flat(r.needs)) {
    const m = /^coll:([\w-]+):\d+$/.exec(n);
    if (m && COLL_BY_ID.has(m[1])) sources.push({ from: `col:${m[1]}`, to: r.to, kind: 'collection', via: m[1], src: `условие ${n}` });
  }
  // 3. коллекции: цель на каждую нужную коллекцию под «хабом» её категории
  const hubs = new Set();
  for (const s of sources) {
    if (!s.from.startsWith('col:')) continue;
    const info = COLL_BY_ID.get(s.from.slice(4));
    if (!info) continue;
    const hub = `ms:coll-${info.cat.toLowerCase()}`;
    if (!g.milestones[hub]) g.milestones[hub] = { title: `Коллекции ${CAT_RU[info.cat]}`, titleEn: `${CAT_RU[info.cat]} collections`, branch: CAT_BRANCH[info.cat], stage: 'novice', check: { always: true }, derived: true };
    if (!hubs.has(hub)) { hubs.add(hub); open('ms:start', hub, `доступно с нуля: коллекции ${CAT_RU[info.cat]} копятся с первого предмета`); }
    g.milestones[s.from] ||= { title: `Коллекция: ${info.name}`, titleEn: `${info.name} collection`, branch: CAT_BRANCH[info.cat], stage: 'early', check: { col: s.from.slice(4) }, derived: true };
    open(hub, s.from, `${info.name}: материал для вещей, которые крафтятся из него`);
  }
  g.sources = sources.filter(s => g.milestones[s.from] || /^(floor|slayer_boss|kuudra):/.test(s.from));
}
