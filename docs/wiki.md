# Вики (`src/wiki`)

Страницы вики собираются из справочника (`src/catalog`, см. `docs/catalog.md`). Расчёт здесь, адреса — в api (`/v1/wiki/*`), вёрстка — в web.

## Страница предмета — `itemPage(id, catalog, opt)`
- `opt.price` — `priceCard` (живые цены), `opt.player` — `playerFromMember(member, { intelligence })`, `opt.gameMode` — режим профиля
  (Ironman/Stranded/Bingo: без цен рынка), `opt.lore` — лор на языке страницы, `opt.abilityText(a)` — описание способности на языке страницы
  (обычно `abilityTextFromLore(lore, a.name)`).
- Поля: `name, rarity, kind, category, stage, branch[], role[], museum, soulbound, tradeable, ironman, stats[{key,name,value}], gems[], abilities[], effects[],
  requires[{text,node,ok,have}], ways[], stars{steps,total}, upgradesTo[], upgradesFrom[], usedIn[], npcSell, price, lore`.
- `abilities[].you` — урон способности у игрока: `damage × (1 + Intelligence/100 × scaling)`.

## Как получить — `waysFor(id, catalog)`
Способ = `{ kind, steps[]?, ... }`. Порядок: крафт, Forge, NPC, обмен, Kat, дроп (сначала самый вероятный), прочее.
- `drop`: шаги `appears` (моб появляется вместо другого, `data/spawn.js` APPEARS), `get` (добыть предмет для призыва), `summon` (призыв, `SUMMON`),
  `kill` (мобы одной группой, остров, шанс; `per` — «за каждый предмет», например 3% за Summoning Eye).
- `dungeon_chest`: `floor` (этажи из рёбер `spawns`) → `chest` (сундук, цена открытия, шанс) — из пометок NEU «Found in / Chest Price».
- `craft` (`inputs`, `req`), `forge` (`duration` в секундах), `npc_shop` (`npc{name,island}`, `coins`), `trade`, `kat`, `lore`/`event`/`found`/`fishing` (`where`).
- Как появляется моб, если это не видно из графа, — `data/spawn.js` (только факты вики).

## Главная и разделы — `src/wiki/lists.js`
- `wikiHome(catalog, { perStage })` → `{ sections[{id,count}], world{mobs,npcs,islands}, path[kind][branch][stage]{count,items[]}, stages, rarities }`.
  «Путь по этапам» — оружие, броня, аксессуары, питомцы, инструменты с известным способом получения, лучшие по редкости.
- `itemSection(catalog, id)` → `{ id, stats, cols, rows }`, строка — `[id, name, rarity, type, stage, branch[], srcKinds[], ...stats]`
  (короткие массивы: «Материалы» — тысячи строк). Фильтры и сортировка — на сайте. Supreme показывается как Divine.
- `SECTIONS` — вид вещи → раздел; всё, что не попало, — `other`, ни одна вещь не теряется.

## Мобы, NPC, острова — `src/wiki/world.js`
- `mobList` — `[id, name, level, islandId, islandName, drops, type]`; `mobPage(id)` — `type` (mob, miniboss, boss, slayer, dungeon),
  `steps[]` (`appears`, `get`, `summon`, `random`, `slayer`, `floor`), `variants[]`, `reward`, `drops[]` без повторов, `dropGroups`
  (always, common, rare, veryRare, unknown).
- `npcList` — `[id, name, islandId, islandName, shop, trades]`; `npcPage(id)` — `island`, `pos`, ближайший `warp`, `shop[{group,items}]`
  (части одного набора вместе: Squire Helmet…Sword → Squire), `trades`.
- `islandList` — `[{id,name,mobs,npcs,souls,warps}]`; `islandPage(id)` — `warps`, `travel` (порталы из других островов), `souls`,
  `mobGroups` (boss, slayer, mob), `npcs`, `highlights` (самые редкие вещи с мобов острова).
- Индексы считаются один раз на объект справочника (`_worldIdx`, не перечисляется).
