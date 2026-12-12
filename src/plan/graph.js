// Граф плана «Что делать», слой 2 поверх справочника (`catalog/`).
// Здесь только то, чего нет в справочнике: требования, которые мы проверяем по профилю, и рёбра «открывает» (замысел маршрута).
// Узлы-состояния (`skill:combat:15`, `catacombs:24`, `floor:F7`…) отдельно не описываются: их id разбирает `state.js`.
//
// Два вида записей, у каждой свой источник правды:
//   REQUIRES — ФАКТ игры (что нужно, чтобы получить узел). Обязательны `src` (откуда) и `checked` (дата сверки).
//              `checked: null` = ещё не сверено с вики; такие записи видны в `unverified()` и в отчёте.
//   OPENS    — РЕШЕНИЕ о маршруте (зачем узел нужен следующему). Обязательны `by` (кто решил и когда) и `why` (строка «Зачем сейчас»).
//
// Направление рёбер как в каталоге: `from` нужен для `to`.

const WIKI = 'вики hypixelskyblock.minecraft.wiki';
const D = '2026-12-11';

/** Проверка по профилю для узлов, которых нет среди узлов-состояний: id → { title, branch, stage, check } */
export const MILESTONES = {
  'ms:first-armor': { title: 'Первая боевая броня', branch: 'combat', stage: 'novice', check: { ladder: 'starter-armor' } },
  'ms:first-weapon': { title: 'Первый сильный меч', branch: 'combat', stage: 'novice', check: { ladder: 'starter-weapon' } },
};

/**
 * Факты: `to` требует всех `needs` (строки — обязательные, `{ any: [...] }` — любой из списка).
 * @type {Array<{ to: string, needs: Array<string|{any: string[]}>, src: string, checked: string|null, note?: string }>}
 */
export const REQUIRES = [
  // --- Catacombs: Entrance и этажи ---
  { to: 'floor:F0', needs: ['skill:combat:15'], src: `${WIKI}, The Catacombs: история 2021/03/30 «Entrance now requires Combat XV»`, checked: D },
  { to: 'floor:F1', needs: ['catacombs:1', 'floor:F0'], src: `${WIKI}, The Catacombs: «Floor I now requires The Catacombs I»; этаж открывает победа на предыдущем`, checked: D },
  { to: 'floor:F2', needs: ['catacombs:3', 'floor:F1'], src: `${WIKI}, The Catacombs: Floor II — The Catacombs III`, checked: D },
  { to: 'floor:F3', needs: ['catacombs:5', 'floor:F2'], src: `${WIKI}, The Catacombs: Floor III — The Catacombs V`, checked: D },
  { to: 'floor:F4', needs: ['catacombs:9', 'floor:F3'], src: `${WIKI}, The Catacombs: Floor IV — The Catacombs IX`, checked: D },
  { to: 'floor:F5', needs: ['catacombs:14', 'floor:F4'], src: `${WIKI}, The Catacombs: Floor V — The Catacombs XIV`, checked: D },
  { to: 'floor:F6', needs: ['catacombs:19', 'floor:F5'], src: `${WIKI}, The Catacombs: Floor VI — The Catacombs XIX`, checked: D },
  { to: 'floor:F7', needs: ['catacombs:24', 'floor:F6'], src: `${WIKI}, The Catacombs: Floor VII — The Catacombs XXIV`, checked: D },
  // Master Mode открывает победа над Necron (вики), а уровни Catacombs 24…36 взяты из `MASTER_REQ` кода: вики их на странице Catacombs не называет
  { to: 'floor:M1', needs: ['floor:F7', 'catacombs:24'], src: `${WIKI}, The Catacombs: победа над Necron открывает Master Mode; уровень — core MASTER_REQ`, checked: null, note: 'уровень Catacombs для M1–M7 не найден на вики' },
  { to: 'floor:M2', needs: ['floor:M1', 'catacombs:26'], src: 'core advisor/lib/rules/combat.js MASTER_REQ', checked: null },
  { to: 'floor:M3', needs: ['floor:M2', 'catacombs:28'], src: 'core advisor/lib/rules/combat.js MASTER_REQ', checked: null },
  { to: 'floor:M4', needs: ['floor:M3', 'catacombs:30'], src: 'core advisor/lib/rules/combat.js MASTER_REQ', checked: null },
  { to: 'floor:M5', needs: ['floor:M4', 'catacombs:32'], src: 'core advisor/lib/rules/combat.js MASTER_REQ', checked: null },
  { to: 'floor:M6', needs: ['floor:M5', 'catacombs:34'], src: 'core advisor/lib/rules/combat.js MASTER_REQ', checked: null },
  { to: 'floor:M7', needs: ['floor:M6', 'catacombs:36'], src: 'core advisor/lib/rules/combat.js MASTER_REQ', checked: null },

  // --- Slayers: каждый следующий открывает убийство босса определённого тира ---
  { to: 'slayer_boss:spider:1', needs: ['slayer_boss:zombie:2'], src: `${WIKI}, Slayer: «Slay a Tier 2 Revenant Horror»`, checked: D },
  { to: 'slayer_boss:wolf:1', needs: ['slayer_boss:spider:2'], src: `${WIKI}, Slayer: «Slay a Tier 2 Tarantula Broodfather»`, checked: D },
  { to: 'slayer_boss:enderman:1', needs: ['slayer_boss:wolf:4'], src: `${WIKI}, Slayer: «Slay a Tier 4 Sven Packmaster»`, checked: D },
  { to: 'slayer_boss:blaze:1', needs: ['slayer_boss:enderman:3'], src: `${WIKI}, Slayer: «Slay a Tier 3 Voidgloom Seraph»`, checked: D },
  { to: 'slayer_boss:vampire:1', needs: ['slayer_boss:wolf:2'], src: `${WIKI}, Slayer: «Slay a Tier 2 Sven Packmaster»`, checked: D,
    note: 'расходится с кодом: vampireStart пишет «Sven T3»; сверить в игре до переноса. Доступ в Stillgore Château (Rift) — отдельный узел, добавится вместе с Rift' },

  // --- Острова ---
  { to: 'island:crimson', needs: ['skill:combat:22'], src: `${WIKI}, Crimson Isle: «Lowered Combat entry requirement from 24 to 22» (0.19.5)`, checked: D },
  { to: 'island:dwarven', needs: ['skill:mining:12'], src: `${WIKI}, Dwarven Mines: Mining 12 и квест Rhys`, checked: D,
    note: 'страница вики могла не обновиться после 0.28 (Mining Remastered); квест Rhys по профилю не проверяется' },
  { to: 'island:crystal', needs: ['skill:mining:12', 'hotm:4'], src: 'audit/mining-hotm-audit-1211.md: Crystal Hollows — Mining 12 и HotM 4 (вики, 0.20.6)', checked: D },

  // --- Kuudra ---
  { to: 'kuudra:basic', needs: ['island:crimson'], src: `${WIKI}, Kuudra`, checked: D },
  { to: 'kuudra:hot', needs: ['rep:any:1000', 'kuudra:basic'], src: `${WIKI}, Kuudra: «Complete the main quest», 1000 репутации в любой фракции, победа над предыдущим тиром`, checked: D, note: 'основной квест по профилю не проверяется' },
  { to: 'kuudra:burning', needs: ['rep:any:3000', 'kuudra:hot'], src: `${WIKI}, Kuudra: 3000 репутации в любой фракции, победа над предыдущим тиром`, checked: D },
  { to: 'kuudra:fiery', needs: ['rep:any:7000', 'kuudra:burning'], src: `${WIKI}, Kuudra: 7000 репутации, победа над предыдущим тиром`, checked: D },
  { to: 'kuudra:infernal', needs: ['rep:any:12000', 'kuudra:fiery'], src: `${WIKI}, Kuudra: 12000 репутации, победа над предыдущим тиром`, checked: D },
];

/**
 * Решения о маршруте: `from` открывает `to`, и зачем это сейчас. Только они задают порядок шагов.
 * @type {Array<{ from: string, to: string, why: string, by: string }>}
 */
const BY = 'владелец, 29.11.2026 (plan-stages/structure.md)';
export const OPENS = [
  { from: 'ms:first-armor', to: 'skill:combat:15', why: 'в броне проще качать Combat до 15 и держать первых боссов Slayers', by: BY },
  { from: 'skill:combat:15', to: 'floor:F0', why: 'Combat 15 открывает Entrance, первый вход в Catacombs', by: BY },
  { from: 'floor:F0', to: 'floor:F1', why: 'победа на Entrance открывает F1', by: BY },
  { from: 'ms:first-weapon', to: 'slayer_boss:zombie:2', why: 'с Aspect of the End боссы Revenant Horror T2 идут заметно легче', by: BY },
  { from: 'slayer_boss:zombie:2', to: 'slayer_boss:spider:1', why: 'T2 Revenant Horror открывает Tarantula Broodfather', by: BY },
  { from: 'floor:F7', to: 'floor:M1', why: 'победа над Necron открывает Master Mode', by: BY },
  { from: 'floor:M1', to: 'floor:M2', why: 'M2 открывается победой на M1; опыта Catacombs больше, чем на F7', by: BY },
  { from: 'rep:any:3000', to: 'kuudra:burning', why: '3 000 репутации открывают Kuudra Burning и броню Burning', by: BY },
  { from: 'skill:combat:22', to: 'island:crimson', why: 'Combat 22 открывает Crimson Isle', by: BY },
  { from: 'kuudra:hot', to: 'kuudra:burning', why: 'победа на Hot открывает Burning', by: BY },
];

const REQ_BY_TO = new Map(REQUIRES.map(r => [r.to, r]));
/** Запись-факт для узла или undefined (у узла-листа её нет) */
export const requirementOf = id => REQ_BY_TO.get(id);

/** Факты без даты сверки: их нужно проверить до того, как план на них опирается */
export const unverified = () => REQUIRES.filter(r => !r.checked).map(r => ({ to: r.to, note: r.note || r.src }));
