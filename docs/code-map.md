# Карта кода Sky Guide: что где уже есть

Сверено с main 12.12.2026 (core 0.5.35). Читай **до** первой строки кода. Не нашёл файл: `grep` по имени функции и поправь эту карту в том же PR.
Копия для людей и ботов лежит в файлах проекта: `docs/site-map.md`. Правила — в `AGENTS.md` каждого репо.

## 0. Порядок сверки перед кодом

1. Открой `AGENTS.md` репо и эту карту. Найди модуль, который уже решает похожую задачу (`grep -rn` по core/src, api/src, web/src).
2. Игровой факт (предмет, моб, NPC, остров, дроп, рецепт, требование, этап, цена NPC) **сначала достань командой** `npm run fact -- <запрос>` в клоне core (`--why <запрос>` — цепочка требований до дна). Запрос: id, английское или русское название, транслит. Читает снимок справочника `catalog-snapshot/` в файлах проекта (сам пересобирается, когда старше суток: `scripts/catalog-snapshot.mjs`). Код читает справочник `core/src/catalog` (`buildCatalog()`, `docs/catalog.md`): карточка `items[id]`, `sources[id]`, `nodes[id]`, `edges[]`, через `sourcesFor`, `nodeLabel`, `priceCard`, `catalog-kit.js` (`guides/`).
3. Внешнюю вики Hypixel открывай, **только если** `fact` ничего не нашёл, факт устарел после патча или справочник противоречит игре. Найденное сразу добавь **в справочник** (`catalog/data/*-facts.json`, `catalog/sources/*.js`, `catalog/nodes/*.js`) со ссылкой на вики, а не в свой модуль. Не по памяти.
4. Есть старый дубль (см. §6): не копируй и не расширяй, а напиши о нём в PR («нашёл дубль: …»).
5. В PR напиши: что **переиспользовал** и что **добавил в справочник**.

## 1. Один граф

Единственный граф игры = справочник `core/src/catalog`: узлы (`item:`, `mob:`, `npc:`, `island:`, `skill:`, `collection:`, `slayer:`, `catacombs:`, `floor:`, `hotm:`, `hotf:`, `garden:`, `kuudra:`, `pet:`, `minion:` …)
и рёбра (`ingredient_of, sells, drops, catches, upgrades_to, unlocks, requires, collect, next, part_of, located_in, travel, applies, is, salvages_to, spawns`).
Вики, гайды, «Что делать», редактор нод, Заработок и мод только **читают** его. Своих графов, копий рецептов, дропа, источников, требований, этапов и цен NPC вне `src/catalog` не заводить.
`plan/`, `guides/`, `advisor/`, `wiki/`, `market/`, `stash/` хранят **решения и вид**: порядок, маршрут, этап игрока, проверки профиля, тексты. Факты игры там не лежат.
Это проверяет `core/test/graph-guard.test.js`.

## 2. core (`core/src`)

| Папка / файл | Что делает | Главное |
|---|---|---|
| `catalog/` | **Справочник и граф.** Hypixel + NEU + SkyHanni + факты вики → карточки, узлы, рёбра, ярлыки, этапы, цены | `build.js` buildCatalog; `modes.js` sourcesFor (режимы Ironman/Stranded/Bingo); `labels.js` ярлыки (ветка, роль, этап), nodeLabel, rolesFromStats, ROLES, STAGES; `stage.js` solveStages (этап вещи по пути добычи); `price.js` priceCard; `coverage.js` отчёт; `watch.js` слежение (watchDiff, holdUnreviewed), `watch-diff.js` «Было → Стало» и категории правок (diffValue, classify, annotate); `ids.js` id-соответствия (`shardProduct` — товар Bazaar у осколка); `research.js` modResearch; `sources/{hypixel,neu,skyhanni,wiki,essence,vanilla}.js`; `essence.js` (перки магазинов и звёзды из справочника); `nodes/{progress,world,upgrades,time}.js`; данные `data/*-facts.json`, `labels-manual.json`, `id-aliases.json` |
| `wiki/` | Страницы вики на справочнике (предмет, моб, NPC, остров), «путь по этапам», личный слой | `item.js` itemPage; `ways.js` waysFor (как получить); `world.js` mobPage/npcPage/islandPage/islandRoute; `lists.js` wikiHome; `upgrades.js`; `player.js` wikiMe; `watch.js` проверка вики |
| `items-ru/` | Русская база названий для поиска (~9000) | `index.js`, `build-worker.js` |
| `guides/` | 30 гайдов: `GUIDES`, `GROUPS` в `index.js`; файл `<id>.js` + `<id>-view.js`/`-data.js` | `catalog-kit.js` — **читать справочник из гайда**; `howto.js` «как это делать — пошагово» (общий); `after.js` finalize; `sources.js` ссылки на вики; `refs.js`, `glossary.js` (механики), `terms.js` (автотермины); `branch-view.js` срез ветки; `README.md` формат гайда |
| `advisor/`, `analysis/roadmap.js` | «Что делать» (действующий движок): правила и карта | `advisor/index.js`; `lib/rules/*` правила (`kuudra-upgrade.js` — старый дубль); `lib/map.js`, `lib/hotm.js`, `lib/loadouts.js` (сеты игрока из гардероба, семейства Wither читает из `catalog/armor.js`); лестницы читает из `catalog/gear.js`. Решения по снаряжению — `lib/rules/gear.js`, их же берут «Путь» и гайды: `ladderNext`, `ladderTarget`, `ladderSkips` (следующая ступень), `goodsWay`/`craftWins`/`craftLine` (готовое, крафт, Forge, NPC), `kuudraDeal`, `essenceBill`; питомцы по назначению — `lib/key-pets.js` |
| `plan/` | «Что делать» (страница «Путь») и срез ветки в гайдах: граф целей на справочнике, порядок, «по силам ли», этап | `index.js` planView, branchView; `view.js` порядок шагов, «зачем», способ шага (`wayOf`: готовое, крафт, Forge, Kat, NPC); `feasible.js` — `feasibility`, `itemPath`/`itemWay` (путь добычи до дна), `farmHours`, `waitDays`, `setsOf`/`setPick`, `bidFor` (Dark Auction), `sellerOpen`; `stage.js` — этап по занятиям (`playerStage`, `stageIn`, `combatStage`); `ladders.js`, `pets.js`, `essence-step.js` — цели из лестниц, питомцев и перков Essence; `catalog-link.js` `collections`, `makeTime`; `data/route.json` — решения маршрута |
| `roadmap/` | Корзина покупок, ферма, скрытые шаги | `cart.js`, `farm.js`, `hidden.js` |
| `parse/` | Разбор профиля Hypixel | `profile.js`, `gear.js` (analyzeGear, analyzeAccessories), `leveling.js`, `extras-view.js`, `acc-meta.js`, `upgrades.js` |
| `calc/` | Формулы без данных профиля | `stats.js` (лист статов, `applyEffects`), `damage.js` (удар по формуле вики), `kit.js` (набор под босса: `buildKit`, `bestKit`, `fight`), `kit-detail.js`, `gems.js`, `magic-find.js`, `power.js` (Accessory Power), `slayer-bosses.js`, `slayer-ready.js` (по силам ли тир), `item-access.js`. Бонусы сетов, чар, питомцев и reforge в бою — `catalog/combat-effects.js` |
| `analysis/` | Обзор, прогресс, деньги, вики-«где взять» | `money.js` Заработок; `bank.js`, `bits.js`, `maxwell.js`; `pet-score.js`; `returning.js`, `dailies.js`, `daily-npcs.js`; `item-upgrades.js`; `armor-set.js`; `obtain.js` (старый дубль «где взять») |
| `market/` | Цены и деньги: Bazaar, AH, свечи, флипы, способы заработка | `bazaar.js`, `auctions.js`, `candles.js`, `flips.js`, `resale.js`, `methods*.js` + `methods/`, `method-details*.js`, `my-auctions.js`, `loot-view.js` (боевой дроп из справочника для `methods/combat.js`), `drop-income.js` (доход по дропу: `dropIncome` со спросом, `paidChest`, `mergeDrops`, `chestValue`, RNG-метр) |
| `stash/` | Запасы: Essence, Sacks, «Что продать» | `index.js` analyzeEssence, `sell.js`, `craft.js`, `essence-info.js` (только тексты; факты — `catalog/essence.js`) |
| `accessories/` | Механика сумки аксессуаров (слоты, Jacobus) | `mechanics.js` |
| `greenhouse/` | Greenhouse: сетка, мутации, прибыль | `data.js` (читает catalog), `grid.js` (подбор, `prune`), `stages.js` (путь по этапам), `verify.js` (проверка схем), `sim.js` (прогон по циклам для проверки схем, не для сайта), `profit.js`, `view.js` |
| `museum/` | Музей | `catalog.js` читает `catalog/museum.js` (museum_data справочника) |
| `collections/`, `minions/`, `collectibles/`, `rift/` | Коллекции, миньоны, души/коллекции, Rift | `index.js` в каждой |
| `calendar/` | Мэры, события, Jacob, шахта, Dwarven Kings | `index.js`, `election*.js`, `kings.js` (очередь королей Royal Palace: `kingAt`, `kingsView`) |
| `news/` | Новости сайта | `entries.js` (NEWS), `links.js`; `hypixel-news/` — вкладка «Новости Hypixel» |
| `hero/`, `survey/`, `live-advisor/`, `compare.js`, `rank.js`, `guild.js`, `history.js` | Фон героя, опрос, ИИ-советчик владельца, сравнение, рейтинг, гильдия | — |
| Корень: `state.js`, `hypixel.js`, `neu.js`, `skyhanni.js`, `prices.js`, `players.js`, `config.js`, `names.js`, `icons.js` | Сборка разбора профиля, загрузка и кэш данных. `state.js` собирает всё; куски — `lib/state-parts.js` (PARTS) | `neu.js` — сырой NEU (17 импортёров; в новом коде читай справочник) |
| `lib/` | Мелкие общие функции | `item-props.js`, `npc-shop.js`, `pet-lore.js`, `owned.js`, `profile-mode.js`, `state-parts.js` |
| `../i18n/` | Переводы `en/*.json`, тег `ru`, `msg.js`, `vite.js` | `node scripts/i18n.mjs todo` → `put` |
| `../docs/` | `architecture.md`, `catalog.md` (схема справочника), `wiki.md`, `guide-template.md`, `progress-engine.md`, `money-catalog.md` | — |

`plan/` строится на справочнике: в нём только решения маршрута, этап игрока и проверки профиля (см. §1).

## 3. api (`api/src`)

- `index.js` — большой вход: состояние, большая часть `/api/*` (адреса заморожены). Подключает `routes/` (prices, charts, skin, obtain, wealth, item-upgrades) и `mount/` (accessories, calendar, collections, collectibles-marks, greenhouse, guides, hero-bg, minions, museum, news, rift-marks, roadmap-cart, roadmap-hidden, stash).
- `catalog.js` — сборка справочника раз в сутки (18:43) и отдача файлом; страница «Владельцу → Справочник».
- `/v1`: `v1/{index,players}.js` + `openapi.yaml` (внутреннее описание, не публичный API: ключей сторонним, Swagger и `/api-terms` нет с 20.12.2026). Новые адреса только тут; список маршрутов — `docs/routes.md` (`UPDATE_ROUTES=1 npm test`).
- Вход и аккаунты: `auth.js`, `users.js`, `account-*.js`, `discord-link.js`; SEO: `seo/`; Discord-бот: `discord-bot/`, `discord-*.js`; почта `lib/mailer.js`; монитор `monitor/`; `status.js`; `feedback.js`; `survey/`; `leaderboard.js`; `hypixel-key.js`, `hypixel-news.js`.
- Расчётов здесь нет: если пишешь формулу, ей место в core.

## 4. web (`web/src`)

- `App.jsx`: `LOAD` (ленивые страницы) и `PAGES`; `components/BottomNav.jsx`: `GROUPS`. Данные только по HTTP: `api.js` (запросы, `usePart`, SSE).
- Страницы `pages/*.jsx` (Overview, Roadmap, Skills, Gear, Accessories, Pets, Museum, Stash, Collections, Minions, Guides, Events, Compare, Leaderboard, Money, Market, MarketAuction, Wiki, Greenhouse, News, HypixelNews, CatalogAdmin, Status, …).
- Гайды: `guides/index.js` (CUSTOM — свои страницы), `guides/parts.jsx` (общий рендер), `guides/Rich.jsx` (**весь новый текст через `<Rich/>`**), `guides/globalRefs.js`.
- Общие компоненты: `components/ui.jsx` (Card с `news`), `WikiCard`, `WikiItem`, `WikiWorld`, `ItemIcon`, `ObtainGuide`, `GlobalSearch`, `Tooltip`, `chart/*`, `Landing`, `SiteFooter`. Стили: `theme.css`, `styles.css`, `visual.css`. Макеты делать из них, не из своих цветов.
- Редактор нод «Что делать» (если слит): отдельная страница на весь экран; он только читает граф и хранит слой правок владельца.

## 5. deploy

`docker-compose.yml` (api, web, caddy, updater), `Caddyfile`, `updater.sh` (раз в минуту main deploy/api/web, откат при сбое, `DEPLOY_MERGERS`), `backup.sh`, `rollback.sh`, `setup-vps.sh`, `e2e/` (Playwright, `npm run e2e`), `notes/` (заметки владельца), `packs/`. `.env` только на сервере.

## 6. Известные старые дубли: НЕ копировать и НЕ расширять

Источник: аудит 12.12.2026 (`audit/dubli-i-doska-1212.md`, issues core #198, #199). Задача — вынести в справочник.

| Дубль | Что повторяет | Куда переезжает |
|---|---|---|
| `analysis/obtain.js` и сырой `neu.js` рядом с `sourcesFor` | «где взять» поверх NEU (этап 1 выпущен в 0.5.75: индекс способов уже из справочника, `catalog/obtain-index.js`; игровые таблицы и разбор NEU в `obtain.js` ещё остались) | `sourcesFor`, `wiki/ways.js` |
| ~~`advisor/lib/loadouts.js`, `advisor/data/ladders.json`~~ — **перенесено 12.12.2026** | роли, сеты, лестницы | `catalog/armor.js` + `data/armor-facts.json` (Wither, Kuudra, классы Dungeons, броня по роли, Accessory Power по этажам), `catalog/gear.js` + `data/gear-ladders.json`; в `loadouts.js` остались только сеты игрока |
| ~~`advisor/lib/rules/kuudra-upgrade.js`~~ — **перенесено** | тиры, престиж, Combat для ношения | `catalog/armor.js` (`KUUDRA_TIERS`, `KUUDRA_PRESTIGE`); в правиле остался расчёт плана улучшения |
| ~~`guides/combat/data.js` `RECIPES`, `guides/combat/util.js` `craftCost`, списки оружия в `guides/combat-guide.js` и `armor-facts.json` → `weapons`~~ — **перенесено 25.12.2026** | оружие классов Dungeons, рецепты и цена крафта | `catalog/gear.js` + `data/gear-ladders.json` (`dungeon-archer-weapon`, `dungeon-mage-weapon`, `dungeon-melee-weapon`), `classWeaponPath` в `catalog/armor.js`; цена крафта — `priceCard`, обмен вещи на вещь у NPC — `npcTrade` (`catalog/price.js`) |
| условия «Оружие…» в `market/methods/combat.js` (Voidgloom, M4–M6, Zealot, Ghost) и `market/methods-crimson.js` (`AOE_WEAPONS`, в нём нет такого id `SPIRIT_SCEPTRE` — это `BAT_WAND`) | списки оружия руками | `data/gear-ladders.json` |
| `SALVAGE_NPC` в `wiki/ways.js` | кто разбирает вещи на Essence | `data/npc-facts.json` (`MALIK_NPC.salvage`) |
| `guides/combat/data.js` (слееры, этажи, `KUUDRA_LOOT`), `market/methods/combat.js` (`KUUDRA_RATE`) | дроп/опыт слееров, лут этажей и Kuudra, темп прохождения | остаются, переезжают в рамках #199 |
| ~~`guides/equipment.js`~~ — **перенесено** | ступени Equipment по занятиям | `catalog/gear.js` + `data/equipment-ladders.json`; в `equipment.js` остались тексты гайда, выбор шага и проверка требований |
| `analysis/item-upgrades.js` `ENCH_SETS` (оружие, броня), `wiki/upgrades.js` `LEVELED`, `parse/upgrades.js` `ENCH_UPGRADES` (Endcap), `guides/farming-view.js` `CROPS[].tools`, список чар в `guides/enchanting.js` | какие чары брать, стекающиеся чары, Endcap, инструмент культуры | инструменты **перенесены 20.12.2026** в `catalog/tool-enchants.js` + `data/tool-enchant-facts.json`, оружие, броня и снаряжение — туда же + `data/gear-enchant-facts.json` (`ENCH_SETS` удалён); Endcap для оценки (`parse/upgrades.js`), подписи `WHEN` в `wiki/upgrades.js` и список культур гайда Farming пока остались |
| `wiki/data/enchant-effects.json` (114 чар по таблицам вики; читают `wiki/upgrades.js` со своей `STAT_ENCH` и `market/crop-fortune.js`) | сколько стата или урона даёт чара на каждом уровне | `catalog/data/gear-enchant-facts.json` (`stat`, `perLevel`): с 0.5.140 там Growth и Protection, совпадение со старой таблицей проверяет `test/armor-facts.test.js`; остальные чары пока в старой таблице |
| эффекты вещей на питомце: `guides/taming.js` `PET_ITEMS`, `wiki/upgrades.js` `petEffect`, `guides/diana-view.js`, `analysis/item-upgrades.js`; пары кинжалов: `calc/slayer-ready.js`, `guides/slayer-view.js`; способность reforge: `wiki/upgrades.js`, `parse/gear.js` | факты боя руками и разбор тех же текстов NEU | `catalog/combat-effects.js` + `data/pet-facts.json` (`heldItems`), `calc/slayer-bosses.js` (`DAGGER_LINES`) |
| рыбалка: `guides/fishing-data.js` `RODS`, `ARMOR`, список удочек в `market/methods/fishing.js`; шахта: `guides/mining.js` `DRILLS`, `ARMOR`; ферма: `guides/farming-view.js` `armorNext` | ступени снаряжения руками (порядок и следующая ступень уже из лестниц) | `data/gear-ladders.json`, `ladderNext` |
| `plan/describe.js` (имена боссов, предметы-иконки), копии `STAGE_RU` (`plan/view.js`, `plan/feasible.js`, web) | подписи узлов и этапов | `catalog/labels.js` `nodeLabel`, `STAGES` |
| `guides/warps.js`, `lib/npc-fixes.js` `YEARLY`, `nextWindow` в `guides/fishing.js` | телепорты и окна событий | `catalog` (NPC, острова), `calendar/events.js` `eventWindow` |
| шансы Inferno Minion в `market/methods-passive.js`, таблицы трупов Glacite Mineshafts, `BITS_SHOP`, `FAME_RANKS` | дроп и цены руками | `catalog/data/*-facts.json` |
| `collectibles/sources.js` `fairyOtherProgress(…, max = 289)` (его проверяет `test/collectibles.test.js`), подпись видео в `guides/sources.js` («227 из 289»), запасное `fairySoulsMax: 289` в `advisor/data/neu-min.json` (план берёт его, только если в NEU нет `fairy_souls`; в NEU сейчас 295) | число Fairy Souls руками: 289 — счёт версии 0.27, на вики сейчас 295 (сверено 28.12.2026) | `data/npc-facts.json` `TIA_THE_FAIRY_NPC.fairySoulsTotal`; советчик (`live-advisor/lib/digest.js`, `check.js`) и `analysis/sbxp.js` уже берут оттуда |
| «Witherborn считается по любой смеси частей Necron, Storm, Goldor, Maxor и Wither»: `guides/dungeons.js` (+ `i18n/en/server-guides-dungeons.json`), комментарий и разбор в `advisor/lib/loadouts.js` | факт о сете руками; страницы вики Necron's Armor и Wither Armor про смешивание частей не пишут (сверено 28.12.2026), советчик с 0.5.148 этого не утверждает | `data/armor-facts.json` с источником или убрать утверждение |
| `advisor/lib/rules/skills.js` (`r.enigmaSouls < 52`, `52 - r.enigmaSouls`) | число Enigma Souls руками (52 — верно: 52 строки в списке вики Enigma Souls/List, сверено 28.12.2026) | `rift/index.js` `TOTAL_SOULS` (длина списка душ `rift/data.js`); сводка советчика с 0.5.148 берёт оттуда |
| `lib/profile-mode.js` `CAP_RAISE` (капы Farming, Taming и Foraging и как их поднять; читают `parse/profile.js`, `guides/terms.js`, `live-advisor/lib/check.js`) | капы скиллов руками вне справочника; кап Taming у George повторяет `data/feature-facts.json` (`taming_cap`); Foraging добавлен с советчиком (вики Foraging, сверено 28.12.2026), профиль кап Foraging не читает | узлы `feature:*_cap` в `data/feature-facts.json` с источником, `CAP_RAISE` — из них |

Нашёл ещё один дубль: не копируй, напиши в отчёте и добавь строку сюда.

## 7. Переводы (/en/)

Тексты по-русски. Словари `core/i18n/en/*.json` (по файлу на исходник). `node scripts/i18n.mjs todo` → `put` (ищет в core, ../api, ../web). Серверный текст со вставками — тег ``ru`…${n}…` `` из `i18n/msg.js`. Переводы живут в **core**, не в web. Новая новость в `src/news/entries.js` требует перевод в `i18n/en/server-news-entries.json`, иначе падает `api` `seo.test`. Новые переводы для web появятся после поднятия тега core в web.

## 8. Выпуск

1. **core**: PR меняет `version` в `package.json` и переносит «Не выпущено» в `## X.Y.Z` в `CHANGELOG.md` (+ новость и её перевод, если видно игроку). После слияния `release.yml` сам ставит тег `vX.Y.Z`; тегов руками не пушить.
2. Параллельные треды: перед слиянием `git fetch origin main`, слить main, взять следующую свободную версию (`git ls-remote --tags https://github.com/sky-guide-ru/core`).
3. **api** и **web**: PR с новым пином `"@sky-guide/core": "github:sky-guide-ru/core#vX.Y.Z"` (+ lock). Без этого изменения core на сайт не попадут.
4. Если новость ведёт на новый блок `data-news` из web: сначала web PR, потом core.
5. Сервер сам деплоит `main` api, web, deploy (`updater.sh`).
6. Тесты: `npm test` в каждом репо; `npm run e2e` в deploy, если меняется сайт. Версию core меняет только PR, который трогает пакет (`src/`, `i18n/`); правка `AGENTS.md`, `docs/` и `test/` версию не требует.
