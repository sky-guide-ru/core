# Справочник предметов (`src/catalog`)

Одна карточка на вещь + граф связей. Собирается заново раз в сутки на сервере (api), отдаётся файлом с версией.
Подробный замысел — `/docs/item-schema.md` и `/docs/graph-inventory.md` в файлах проекта.

## Входы
| Источник | Что берём | Лицензия |
|---|---|---|
| Hypixel `/v2/resources/skyblock/items`, `skills`, `collections`, `election`, `bingo` | статы, тиры, `game_stage`, требования, гемы, звёзды, разбор, миньоны, награды уровней и коллекций | публичный API |
| NEU-REPO (`src/neu.js`) | лор, рецепты, кузница, NPC-магазины, дроп мобов, Kat, острова, чары, рефоржи, питомцы, семьи аксессуаров | MIT, © Moulberry |
| SkyHanni-REPO (`src/skyhanni.js`) | улов рыбалки, Trophy Fish, морские мобы, события, точки островов | MIT, © SkyHanni contributors |

## Выход `buildCatalog()`
- `items[id]` — карточка: `name, rarity, category, slot, kind, stats, tieredStats, requires[{type,node,text}], gemSlots, stars, dungeon, salvage, prestige, minion,
  abilities, setBonus, set, gameStage, museum, flags, npcSell, obtainment{text,refs}, wiki, sources[], noSell, in[], from{поле: источник}`.
  `abilities[]` — `{ kind: ability|full_set|piece|tiered|passive|spirit|shortbow|extra, name, trigger (как в игре или null), button: right|left|middle|sneak|jump|shoot|dig|passive|other, desc, damage, manaCost|manaPct, cooldown, soulflow, scalesWith: 'intelligence', scaling }`: урон способности = `damage × (1 + Intelligence / 100 × scaling)`. `effects[]` — строки описания из лора («Deals +50% damage to Wither mobs.»). Имена статов — как у Hypixel (`critical_damage`, `walk_speed`); статы, которых у Hypixel нет, добавлены из лора NEU (`from.stats: 'hypixel+neu'`).
- `sources[id]` — `kind: craft|forge|npc_shop|trade|drop|kat|fishing|lore|anvil|dungeon_chest|kuudra_chest|found|event|prestige|obtainment|mutation|hunt|fusion|brew`, `output, count, inputs, coins, by, chance, where, condition`. `lore` — место из списка «Sources» в лоре NEU (книги чар, `where` — текст), `anvil` — две книги уровня n-1. Рыбалка — только то, что ловится само (без сжатых вещей и дропа морских существ). Из вики (`from: 'wiki'`, только факты): `dungeon_chest` — сундук Catacombs (`where: floor:F5`, `chest`, `coins`, `chance`), `kuudra_chest` — сундук Kuudra (`where: kuudra:burning`), `found` — добыча в месте (`where` — остров, `zone`, `req` — узлы требований, `stage` — для редких урожаев Garden), `event` — событие (`where: event:diana|spooky|jacob`), `craft` с `unlock` — рецепт верстака вики там, где у NEU его нет. `craft` со `station: 'furnace'` — переплавка в печи. `prestige` — престиж брони Kuudra (`inputs` — прошлый тир и вещи, `essence`). `obtainment` — текст Hypixel «где взять» (`text`, `refs`). `mutation` — мутация Greenhouse (`inputs` — растения-соседи, они не тратятся; `surface` — почва; `condition` — особое условие), ребро `unlocks` от `garden:7`. `hunt` — шард с охоты (`method`: kill | huntrap | fishing | …, `by`/`mob`, `zone`/`where`, `chance`, `need` — наживка или вещь), `fusion` — Fusion шардов (`types`: special | chameleon | id, `inputs` — пара Special Fusion, `where: foraging_2`) или руна из двух на Runic Pedestal (`where: runic_pedestal`), `brew` — зелье на Brewing Stand (`unlock` — тир коллекции). `modResearch` у карточки и в отчёте — что Hypixel API не показывает (src/catalog/research.js), для мода. У вещи без источников — `noSource`: not_in_api | unreleased (есть в Hypixel, нет в NEU) | admin | legacy | limited | bingo | stranded | furniture | cosmetic (нет поля — настоящая дыра). В отчёте `noSource.byReason` — сколько вещей по каждой причине. Требования входа на острова — рёбра `requires` в `island:*`; рецепты миньонов слееров — рёбра `unlocks` от `slayer:*`.
- `nodes[id]` — `item:` не хранится (это карточки), остальное: `mob:, npc:, island:, warp:, poi:, skill:<скилл>:<ур>, collection:<ID>:<тир>, slayer:, slayer_boss:,
  catacombs:, floor:, hotm:, hotf:, garden:, kuudra:, enchant:, reforge:, essence:, pet:, minion:, set:, fishing:, mayor:, bingo:, event:, fairy_souls:`.
  Узел, на который есть ссылка, но нет данных, — `stub: true` (видно в отчёте).
- `edges[]` — `{from, to, type}`: `ingredient_of, sells, drops, catches, upgrades_to, unlocks, requires, collect, next, part_of, located_in, travel, applies, is, salvages_to, spawns, summons`.
  `summons` — вещь призывает босса (`count`, `chance` — шанс варианта): 8 Summoning Eye → Ender Dragon (`data/mob-facts.json`: `summonItem`, `summonCount`, `summonWhere`, `spawnChance`, `spawnNote`). Это не замок пути в `stage.js`.
  Факты NPC — `data/npc-facts.json` (простые поля узла `npc:<id>`): обмен Fairy Souls у Tia; у узлов `fairy_souls:*` поле `exchange` → этот NPC.
- `items[id].labels` — ярлыки (`labels.js`): `branch[]`, `stage{from,to}` (novice|early|mid|late|endgame), `role[]`, `unlocks[]`, `crafts`, `upgradesTo[]`,
  `keep` (soulbound|museum), `prov{branch,stage,role}`, `conf` 0..1, `why[]`.
- Споры и основания (`disputes.js`, с 0.5.78): `items[id].alt` — что NEU пишет иначе, чем Hypixel (`{ rarity: { neu }, stats: { neu: {стат: значение} } }`; после решения владельца там же сохраняется значение Hypixel). `why.noSource` — `fact` | `rule`; `decided` и `why[поле]` — решение владельца по спору и его обоснование. Решения хранит api, сборка применяет их `applyDisputeDecisions`. Показатели достоверности — `healthReport`, списки вещей к ним — `healthItems`.
- Что меняет сборка (`impact.js`, `impact-run.js`, `control-profiles.js`, с 0.5.78): шесть закреплённых профилей без имён считаются на прошлой и новой сборке в отдельном процессе (одни часы `--now`, один снимок цен `--prices`, один архив NEU `--neu`). Сравниваются «Что делать», советы плана, снаряжение, Greenhouse, Заработок и гайды; у изменения — `because` (факт справочника у вещей рекомендации) или `maybe` (факты рядом, причина глубже). Проблемы советов — `checkProblems`. api запускает его после сборки и пишет итог в историю.
- `report` — отчёт о покрытии (`coverage.js`), показывается на странице «Владельцу»; `report.labels` — сколько вещей получили каждый ярлык и что разметить вручную.

## Ярлыки
Порядок (каждый следующий перекрывает предыдущий):
1. **Этап**: Hypixel `game_stage` (STARTER→novice, AMATEUR→early, INTERMEDIATE/SKILLED→mid, EXPERT/PROFESSIONAL→late, MASTER→endgame), но не раньше требований вещи;
   без него — самое позднее требование (скилл, Catacombs, этаж, слеер, HOTM, Garden, Kuudra, репутация, Trophy Fishing, коллекция);
   потом — источник (тир коллекции или уровень скилла, который открывает рецепт; этаж или босс слеера, с которого падает); потом — от вещи-предшественника по `upgrades_to`;
   у снаряжения в последнюю очередь — редкость. `stage.to` — этап улучшения вещи (своя, пока не пришло улучшение).
   **Поверх этого — этап по пути добычи** (`stage.js`, `solveStages`), он и идёт в карточку. Для каждого способа получения считаются
   `gate` — самый поздний замок на пути (остров, NPC, тир коллекции рецепта, Slayer, этаж, Kuudra, событие, цена в coins, этап каждого ингредиента)
   и `hours` — оценка часов игры (ингредиенты × количество, дроп = время на моба / шанс, валюты Bits/Copper/Motes/Essence по часам).
   Лучший способ — с самым ранним `gate`, потом с меньшими часами. Итог: `gate`, поднятый на этап, если часов больше нормы для этого этапа
   (`HOURS_STEP`: новичок 10 ч, ранний 25, середина 60, поздний 150; ×10 — на два этапа). Требования самой вещи — нижняя граница.
   Товар Bazaar (вся цепочка из массовых материалов) покупают без рецепта — замок тира коллекции с него снят; часы ограничены ценой NPC.
   Меню Trades без NPC не считается: оно открывается после первой добычи. Текст «где взять» (`obtainment`, лор) — только если способов с данными нет.
   `labels.path = {how, via, gate, hours, why}` — почему такой этап. `prov.stage`: path | fact | text | requires | none.
   Факты, которых нет в данных, — `data/stage-facts.json` (сверено с вики: ключ — id или `/регулярка/`, `stage` или `byNum` по номеру в id,
   `hours`, `inputs`, `how`; `check: true` — оценка, в «Разметить вручную»; `none` — вещи нет в обычной игре, причина идёт в `noSource`;
   `agree` — посчитанный этап верен, расхождение с Hypixel не флажок). Вещи без источников факт с `how` даёт способ `obtainment` (`from: 'facts'`, `text`, `inputs`) —
   это «Где взять» на вики. Требование Forge (`req`, «Requires HotM 5») — замок пути даже у дешёвых материалов.
   Вещь без способа получения и с причиной legacy | admin | bingo | stranded | limited | unreleased | not_in_api — без этапа (`prov.stage: 'none'`),
   в путь по этапам и в ручную разметку не идёт. Этап Hypixel — проверка: расхождение на 2 этапа — `why: stage:conflict`.
2. **Ветка**: категория музея, тип (DRILL → mining, ROD → fishing…), требования, откуда берётся (морской моб, данж, Forge, коллекция), питомец по скиллу; боевое снаряжение без подсказок — combat (`prov: fallback`).
3. **Роль**: тип (BOW → archer, WAND → mage, инструменты), у оружия — Intelligence против Strength, у брони — самая сильная группа статов; tank только если атакующих статов меньше 20% защитных.
4. **Ручные** — `data/labels-manual.json`, только через PR, по списку «Разметить вручную» из отчёта. `conf` = 1.

`conf`: путь добычи 0.8, факт 0.9 (оценка 0.5), текст 0.55, Hypixel 0.9, требования 0.75, источник 0.6, редкость 0.35; снаряжение без этапа/роли — 0.4. Ниже 0.6 — в список «Разметить вручную».

## Режим профиля
Ironman, Stranded и Bingo — режим аккаунта (`game_mode`), а не ярлык вещи. `sourcesFor(id, catalog, gameMode)` (`modes.js`) оставляет только
способы получения без рынка игроков (крафт, кузница, NPC, дроп, Kat, рыбалка); в обычном профиле вещь ещё и можно купить, если она не soulbound.
`priceCard(..., { gameMode })` в таком режиме не берёт цены Bazaar и аукциона.

## Kat, Oringo и режимы (с 0.5.51)
- `data/pet-facts.json`: `katTaming` — уровень Taming для подъёма у Kat до редкости (номер в id: 1 Uncommon … 5 Mythic), идёт в `reqNode`/`req` каждого способа `kat` (замок в `stage.js`); `katChains` — подъём Common → Epic, которого нет в NEU (Ghoul, Tarantula после 0.28).
- `data/npc-facts.json`: `event` у NPC (Oringo — Traveling Zoo) → у его `npc_shop` `where: event:…` и `condition`.
- Способ с `modes` (дроп мобов Stranded: `['island']`) доступен только этим режимам: его отдаёт `sourcesFor` только им, в путь добычи и этап он не идёт.

## Статы питомца (с 0.5.137)
- `data/pet-facts.json`: `heldItems` — вещь на питомце (`stats` игроку, `pct` к стату питомца, `all` ко всем его статам; тексты NEU), `combat` — перки, которые меняют статы питомца
  (Shining Scales у Golden Dragon — за цифры Gold Collection, Tyrant у T-Rex — статы от вещи). Новая вещь на питомца — сюда, в `calc/` её не вписывать.
- `combat-effects.js` `petStatParts` отдаёт свои статы питомца и прибавку вещи, складывает их `petStats` (`calc/stats.js`). Числа по уровню и редкость — `lib/pet-lore.js`: `petNumbers`
  (Golden, Jade и Rose Dragon растут с 101 по 200 уровень, до 100-го это яйцо без статов), `petTier` (Tier Boost).

## Живые цены
`priceCard(id, catalog, { info })` — `info` = `priceInfo` из `src/prices.js`. Рынок, тренд, NPC, себестоимость крафта (глубина 2), цена звёзд и слотов гемов.

## Ручные правки
Соответствия id — `src/catalog/data/id-aliases.json` (через PR, когда отчёт показывает «не найдено по id»).
Ярлыки — `src/catalog/data/labels-manual.json` (см. «Ярлыки»).

## Правки фактов владельца (с 0.5.70)

`catalog/facts.js`: слой `{ op: add|edit|disable, kind: 'facts', key: 'from>to>type[>via]', value?, by, at, why, src, checked }` поверх рёбер справочника. `validateFacts(ops, catalog)` требует причину, источник и дату сверки, проверяет узлы и цикл в requires/next. `buildCatalog({ facts })` применяет слой до заглушек и ярлыков; `applyFacts(catalog, ops)` — сразу после сохранения, без пересборки (этап и ветку пересчитает ночная сборка). Правка, чьё ребро исчезло из справочника, не применяется и попадает в `catalog.facts.orphaned`. Слой хранит api (`data/facts-overlay.json`).

## Броня, роли и лестницы снаряжения (с 0.5.37)

Роль самой вещи (`labels.role`) считает `labels.js` по статам и тексту бонуса (лук → `archer`). **Какой сет советует вики какому классу** — отдельные факты, их нет в карточках:

- `armor.js` + `data/armor-facts.json`: семейства Wither (`WITHER_FAMILIES`: кому подходят; `WITHER_SETS`: главный сет класса), тиры Kuudra (`KUUDRA_TIERS`: префикс, репутация, Combat для ношения), цена престижа (`KUUDRA_PRESTIGE`), сеты Kuudra (`KUUDRA_FAMILIES`: бонус, роль, классы), оружие и броня по классам Dungeons (`CLASS_GEAR_FACTS`), броня открытого мира по боевой роли (`ROLE_ARMOR`).
- `gear.js` + `data/gear-ladders.json`, `data/equipment-ladders.json`: ступени брони, оружия, инструментов и Equipment с требованиями (`GEAR_LADDERS`, `EQUIPMENT_LADDERS`).

Читают advisor («Что делать»), гайды (Dungeons, Combat, Kuudra, Equipment) и «Заработок». Решения (какой шаг предложить, какая роль у игрока, порядок при равенстве) остаются в `advisor/` и `guides/`. Новый сет, класс или ступень — сюда, сверив с вики; в `advisor/` и `guides/` факты не вписывать.

## Бонусы боя: чары, сеты, питомцы (с 0.5.140)

Прибавки, которых нет в строках статов вещи («+100% урона по Endermen», «раз в 3 удара», «Defense не выше 300»). Факты — в данных справочника, у каждого `src` со ссылкой на вики:

- `data/gear-enchant-facts.json` → `damage`: проценты чар на урон (против типа моба, по Health цели, раз в N ударов);
- `data/armor-facts.json` → `combat`: бонусы сетов и отдельных частей, стаки Crimson и Terror, `use` — что игрок включает сам;
- `data/pet-facts.json` → `combat` (перки питомцев, числа берутся из `petnums` NEU) и `heldItems` (вещи на питомце);
- `data/slayer-facts.json` → `damage`: `timeLimit` — через сколько секунд босс исчезает, `levels` — уровни босса, `immune` и `windows` — когда урон по нему не идёт.

`combat-effects.js` превращает надетое в список прибавок (`armorEffects`, `reforgeEffects`, `petEffects`, `enchantDamage`); тексты способностей reforge читает из NEU. Складывает их `applyEffects` (`calc/stats.js`): статы → проценты вместе → «стат из стата» и потолки → статы против типа моба (проценты их не растят); урон считает `calc/damage.js` по вики (Damage Calculation): чары, Combat, сеты и перки складываются, бонус оружия против типа моба и `times` множат.
Что действует только в бою (`fight`, `vs`, стаки, доля времени), в лист статов не идёт. Новый сет, чара или перк — сюда; `if (id === …)` в `calc/` не писать. Чего не считаем, перечислено в `_about` каждого раздела.

## Достать факт из справочника (`npm run fact`)

`npm run fact -- <запрос>` печатает карточку вещи или узла: этап и путь добычи, требования, способы получения с шансами (`sourcesFor`), цена NPC, вики, а у узла (остров, моб, NPC, этаж, зона Рифта) — требования и связи графа. `--why <запрос>` — цепочка требований и ингредиентов до дна, `--all` без обрезки, `--json` сырая карточка, `--mode ironman|island|bingo`, `--list` только кандидаты. Запрос: id (`HYPERION`, `island:crystal_hollows`), английское или русское название, транслит, жаргон (поиск `items-ru`).
Код: `src/catalog/fact.js` (только чтение справочника, своих данных нет), `scripts/fact.mjs`. Снимок: `scripts/catalog-snapshot.mjs` собирает `buildCatalog()` без сети к серверу (NEU и SkyHanni через `git clone`, таблицы вики через api.php, Hypixel — api.hypixel.net, а если он закрыт, дамп `catalog-snapshot/hypixel/*.json`) в `/mnt/project-files/catalog-snapshot/` (вне облака — `~/.cache/sky-guide-catalog`, папку меняет `CATALOG_SNAPSHOT_DIR`). Сборка около 20 с, снимок моложе суток не пересобирается, `npm run fact -- --refresh` собирает принудительно. Если Hypixel закрыт, часть полей из Hypixel стареет вместе с дампом (дата видна в первой строке вывода).
Нет факта в выводе: это дыра справочника. Проверь по вики, добавь в `data/*-facts.json` со ссылкой.

**Источник изменил правленый факт.** У правки `edit`/`disable` есть `was` — отпечаток ребра в источниках на момент правки (`edgeFingerprint`). Если после пересборки отпечаток другой, правка владельца остаётся в силе, а ключ попадает в `catalog.facts.drifted` (владелец увидит и решит: оставить или снять). Если ребра в источниках больше нет — `catalog.facts.orphaned`.
