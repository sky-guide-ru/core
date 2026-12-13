// Граф плана «Что делать», слой 2 поверх справочника (`catalog/`).
// Данные лежат в JSON, а не в коде: `data/route.json` — автограф (факты вики и решения о маршруте),
// `data/overlay.json` — правки владельца поверх него (редактор нод на сайте). Пересборка справочника слой правок не трогает.
// Узлы-состояния (`skill:combat:15`, `catacombs:24`, `floor:F7`…) отдельно не описываются: их id разбирает `state.js`.
//
// Два вида записей, у каждой свой источник правды:
//   requires — ФАКТ игры (что нужно, чтобы получить узел). Обязательны `src` (откуда) и `checked` (дата сверки).
//              `checked: null` = ещё не сверено с вики; такие записи видны в `unverified()` и в отчёте.
//   opens    — РЕШЕНИЕ о маршруте (зачем узел нужен следующему). Обязательны `by` (кто решил и когда) и `why` (строка «Зачем сейчас»).
//
// Направление рёбер как в каталоге: `from` нужен для `to`.
//
// Раздел `nodes` (необязательный): описание ноды руками, поверх выведенного из id — { title (рус), en, icon, wiki, branch, stage, itemId, action }.
// Слой правок — список записей { op: 'add'|'edit'|'disable', kind: 'requires'|'opens'|'milestones'|'nodes', key, value?, by, at, why }.
// key: для requires — `to`, для opens — `from>to`, для milestones и nodes — id. Правка без автора, даты и причины не принимается (`validateOverlay`).
import fs from 'node:fs';
import { needsFromItem, ITEMS_CHECKED } from './derive.js';
import { ladderGoals } from './ladders.js';
import { petGoals } from './pets.js';
import { accessoryGoals } from './accessories.js';
import { essenceGoals } from './essence.js';
import { featureGoals } from './features.js';
import { expandGraph } from './expand.js';
import { setCatalog as linkCatalog, catalogRequires, itemStage, goneFromGame } from './catalog-link.js';

const load = f => JSON.parse(fs.readFileSync(new URL(`./data/${f}`, import.meta.url), 'utf8'));
export const BASE = load('route.json');
const FILE_OVERLAY = load('overlay.json');

const keyOf = (kind, x) => kind === 'opens' ? `${x.from}>${x.to}` : kind === 'requires' ? x.to : x.id;
const OBJ_KINDS = ['milestones', 'nodes']; // разделы-словари: id → запись

/** Автограф + правки → граф. Чистая функция: ничего не читает и не пишет. */
export function mergeGraph(base, overlay = []) {
  const lad = ladderGoals(); // тиры лестниц снаряжения — цели, выведенные из данных старого движка
  const pet = petGoals(); // питомцы по этапам
  const acc = accessoryGoals(); // линии аксессуаров
  const ess = essenceGoals(); // Essence и перки
  const feat = featureGoals(); // возможности и меню из справочника
  // одна вещь может быть и ступенью лестницы, и линией аксессуара, и целью маршрута: записи складываются
  const milestones = {};
  for (const src of [feat.milestones, ess.milestones, acc.milestones, pet.milestones, lad.milestones, base.milestones]) for (const [k, v] of Object.entries(src)) milestones[k] = { ...milestones[k], ...v };
  const g = { milestones, nodes: { ...(base.nodes || {}) }, requires: new Map([...pet.requires, ...lad.requires, ...(base.requires || [])].map(r => [r.to, { ...r }])), opens: new Map([...acc.opens, ...pet.opens, ...lad.opens, ...base.opens].map(o => [`${o.from}>${o.to}`, { ...o }])), extraSources: [...pet.sources, ...ess.sources] };
  // требования узлов-целей справочника (фракция, репутация, пояса Dojo, зоны Rift): рёбра справочника — источник правды
  for (const [to, r] of catalogRequires()) {
    const cur = g.requires.get(to);
    g.requires.set(to, { ...cur, to, needs: [...new Set([...(cur?.needs || []), ...r.needs])], src: cur?.src || r.src || 'справочник (рёбра requires/next)', checked: cur ? cur.checked ?? r.checked ?? '2026-12-12' : (r.checked === undefined ? '2026-12-12' : r.checked), ...(r.note ? { note: r.note } : {}) });
  }
  // справочник — истина: цель «получить вещь», которой по справочнику нет в игре, убирается; из списков «любая из» такие вещи вычёркиваются
  for (const [id, m] of Object.entries(g.milestones)) {
    if (m.item && goneFromGame(m.item)) { delete g.milestones[id]; continue; }
    if (m.items?.some(goneFromGame)) m.items = m.items.filter(i => !goneFromGame(i));
  }
  // этап цели-вещи без своего этапа — из справочника (по полному пути добычи, не по редкости)
  for (const [id, m] of Object.entries(g.milestones)) if (!m.stage && id.startsWith('item:')) m.stage = itemStage(id) || 'mid';
  // цели «получить предмет»: условия берутся из данных Hypixel, если для цели нет явного факта
  for (const [id, m] of Object.entries(g.milestones)) {
    if (!m.item || g.requires.has(id)) continue;
    const needs = needsFromItem(m.item);
    if (needs?.length) g.requires.set(id, { to: id, needs, src: `Hypixel resources items (${m.item}), снимок ${ITEMS_CHECKED}`, checked: ITEMS_CHECKED, derived: true });
  }
  expandGraph(g); // связи между ветками и цели-поставщики (до слоя правок: владелец может их менять)
  for (const e of overlay) {
    const dict = g[e.kind];
    const get = k => dict instanceof Map ? dict.get(k) : dict[k];
    const set = (k, v) => dict instanceof Map ? dict.set(k, v) : (dict[k] = v);
    const del = k => dict instanceof Map ? dict.delete(k) : delete dict[k];
    if (e.op === 'disable') del(e.key);
    else if (e.op === 'edit') { if (get(e.key)) set(e.key, { ...get(e.key), ...e.value }); }
    else if (e.op === 'add') set(e.key, OBJ_KINDS.includes(e.kind) ? e.value : { ...e.value });
  }
  return { milestones: g.milestones, nodes: g.nodes, requires: [...g.requires.values()], opens: [...g.opens.values()], sources: (g.sources || []).filter(x => g.milestones[x.to] && (g.milestones[x.from] || /^(floor|slayer_boss|kuudra):/.test(x.from))) };
}

export { keyOf };

export let MILESTONES, NODES, REQUIRES, OPENS, SOURCES;
let REQ_BY_TO;
/** Подменить слой правок (его читает api из базы/файла данных) и пересобрать граф. Без аргумента — слой из репозитория. */
let CUR_OVERLAY = FILE_OVERLAY;
export function setOverlay(overlay = FILE_OVERLAY) {
  CUR_OVERLAY = overlay;
  ({ milestones: MILESTONES, nodes: NODES, requires: REQUIRES, opens: OPENS, sources: SOURCES } = mergeGraph(BASE, overlay));
  REQ_BY_TO = new Map(REQUIRES.map(r => [r.to, r]));
}
setOverlay();

/** Подключить справочник (его рёбра дают источники вещей целей) и пересобрать граф. api вызывает при каждой пересборке справочника. */
export function setCatalog(cat) { linkCatalog(cat); resetCache(); setOverlay(CUR_OVERLAY); }

/** Граф с заданным слоем правок, ничего не меняя в текущем (для редактора: предпросмотр до сохранения). Без слоя — текущий. */
const CACHE = new Map();
export function graphFor(overlay) {
  if (!overlay || overlay === CUR_OVERLAY) return { milestones: MILESTONES, nodes: NODES, requires: REQUIRES, opens: OPENS, sources: SOURCES };
  const key = JSON.stringify(overlay);
  if (!CACHE.has(key)) { if (CACHE.size > 20) CACHE.delete(CACHE.keys().next().value); CACHE.set(key, mergeGraph(BASE, overlay)); }
  return CACHE.get(key);
}
// кэш графов с чужими слоями правок сбрасывается при смене справочника или основного слоя
const resetCache = () => CACHE.clear();

/** Запись-факт для узла или undefined (у узла-листа её нет) */
export const requirementOf = id => REQ_BY_TO.get(id);

/** Факты без даты сверки: их нужно проверить до того, как план на них опирается */
export const unverified = () => [
  ...REQUIRES.filter(r => !r.checked).map(r => ({ to: r.to, note: r.note || r.src })),
  ...Object.entries(MILESTONES).filter(([, m]) => m.verified === false).map(([id, m]) => ({ to: id, note: m.note || 'цель без сверки' })),
];
