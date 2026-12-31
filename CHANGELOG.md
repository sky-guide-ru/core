# Что менялось в core

Правила номеров — [CONTRIBUTING.md](CONTRIBUTING.md#версии).

## 0.5.150
ИИ-советчик: факты игры берёт из справочника, а не из памяти; ответ до показа проверяется по данным сайта, выдуманное модель переписывает, остаток помечается «Сайт не подтвердил: что — почему». Разбор профиля на «Обзоре» выключен до переделки, чат работает. Факты — вики (Fairy Soul, Witherborn у сетов Wither, Accessory Power), лор NEU, сверено 25–28.12.2026.
- live-advisor/lib/check.js `auditAnswer`: предметы и статы, которых нет в базе NEU и списке статов сайта; статы предмета против лора NEU и вещей игрока; числа профиля (HotM, скиллы, Catacombs, Slayer, Fairy Souls, музей, networth, Accessory Power). llm.js `askChat({ check })`: один пересказ без инструментов, `audit` в ответе, событие `check_answer`.
- Чат: Haiku на effort `medium`, до 3 раундов инструментов, 2500 токенов; память — 30 минут текущей беседы без отказов. Новые инструменты `mechanic`, `requirements`, `class_gear`; текстовый ответ инструмента уходит модели без JSON-кавычек.
- Разбор профиля (`diagnosis`) по умолчанию выключен: ИИ не зовётся, `getState()` — `diagnosis: false`, `advice: null`; `refreshAdvice` и `refreshViewAdvice` отвечают «Разбор профиля на переделке».
- Сводка для модели: «27 (35% до 28)» вместо «27+35%», Fairy Souls из справочника (295), музей — числа или «данных нет», скиллы и классы по-английски, кап Taming — не максимум, лук — урон стрелы, оружие мага — способность (роль из справочника), без утверждений о смешанных сетах Wither.
- Ссылки на предметы: мобы, NPC, питомец перед «Slayer», чужой ID под подписью и «Chest» не становятся карточкой; сокращения, перековка и сет вместо нагрудника понимаются.
- guides/glossary: Witherborn по вики (один Wither раз в 30 секунд), `glossaryHits` и `glossaryText` для коннектора и чата; catalog/fact.js `mechanicCard` — словарь и узлы справочника одним ответом.
- Проверка ответа без ложных пометок: прибавки («на +50 больше», HPB, звёзды), цели («следующий рубеж», «нужен для»), остаток («осталось 50 из 295»), жирные фразы с вещью внутри, сеты без апострофа, Power у Maxwell не помечаются. Ловит: статы вещи больше лора в полтора раза, перековку без такого стата и выдуманную перековку (узлы `reforge:*`), питомца по выдуманной ссылке (`resolveLinks` → `badIds`), требование не как в справочнике, уровни HotM, классов и Slayer. Пометка под ответом — с причиной: «Сайт не подтвердил: X — почему». Обрезанный ответ проверяется без оборванной фразы; «Подробно» — тоже 2500 токенов; просьба переписать — сверить с данными, верное оставить.
- catalog/fact.js: `aliasIds` (Floor VII, этаж 7, Master Mode N, MM3, тиры Slayer T1–T5 и «Blaze Slayer tier 2», Kuudra и её тиры), `confident` (неточное совпадение — список на выбор, а не цепочка про чужое); `why` пишет, где обрезана цепочка, и не повторяет одинаковые требования. Инструмент `requirements` на неточный запрос отвечает списком кандидатов.
- `class_gear` для мага: способность берётся из лора вещи игрока (свитки Hyperion: Wither Impact), потом из справочника; Mana Cost и Cooldown; гибриды (Giant's Sword, Midas Staff) — отдельным списком; формула удара с +1% за уровень Combat выше 50. `compareWeapons({ limit })`, `critChanceFromGear` вместо `critChance`, Gear Score не стат.
- Подсказки к терминам (guides/terms.js) по вики: Strength — +1% урона за единицу, Fairy Souls — число и обмен у Tia из справочника (npc-facts), кап Taming и Farming — `CAP_RAISE` (lib/profile-mode.js, кап Taming у George — питомцы из списка), Accessory Bag (слоты), Attributes (шарды), Soulflow. Новость «Подсказки к терминам сверены с вики».
- Сводка: Power у Maxwell по названию, питомцы по названию с уровнем, оружие без Damage в лоре — «урон не оценить», Enigma Souls — из `rift` (`TOTAL_SOULS`).
- Проверка ответа после третьей проверки: перековка в любой фразе («Перекуй [[…]] на Heroic», «Поставь на [[…]] Heroic», «Reforge your … to Fabled», «[[…]] с Fabled», «Terminator на Precise») не помечается как стат вещи, сумма вещи и перековки сверяется; бонус за уровень Catacombs (Withered, Ancient) — из описания камня в справочнике; «на Legendary» — редкость, а не перековка; HotM — только уровень сразу за словом и граница «до 12» (не «17 перков», не «+50 Mining Speed»); веха в жирном пункте («**Catacombs 30** — M3») не помечается. Ловит: уровни «У тебя 45 Combat», «Combat у тебя 45», «Твой Catacombs — 25», «Ты на 25 уровне»; «Accessory Power 1200»; «осталось 60 из 295» против профиля; требования этажей («Combat 30 нужен для F5» — по справочнику Catacombs 14); выдуманного питомца без ссылки (узлы `pet:*` и питомцы NEU); перековки аксессуаров (Itchy, Godly — их нет в справочнике).
- catalog/fact.js после третьей проверки: `aliasIds` — HotM/HotF N, Cata N, «мм7», «T5 Kuudra», короткие имена боссов («Sven 4», «Rev 5», «Tara 4», «Eman 4», «Blaze 2», «T5 Rev»); `confident` — точки карты (poi) не ответ, число из запроса должно быть в названии («Kuudra T6», «Sven 5» не ведут к питомцу и фрагменту), кириллица — только жаргон, русское название или транслит («Хупер» больше не Hopper), «Терминатор» — Terminator, а ⚚ — только если о нём спросили («starred terminator»); `requirementsText` — сет разворачивается в части, питомец — в его вещь, босс — в этаж, где он появляется, пустая цепочка помечена «в справочнике нет» (советчик и /mcp). items-ru: жаргон «хупер» → Hyperion (как в подсказке советчика).
- `mechanic` просит английское название, если русское не нашлось; `class_gear`: Fire Veil Wand — урон в секунду (5 с), Midas Staff — без бонуса Greed (до 26,000 по лору), гибриды мага без «сравнивать нельзя». Сводка и разбор времени без непроверенного «опыт сверх капа даст уровни»: только «опыта по данным профиля хватает на N».
- Проверка ответа после четвёртой проверки (330 фраз: ложных пометок было 35, осталась 0): не помечаются условия («Когда у тебя будет Catacombs 30», «If you have Combat 50»), остаток («осталось 3 уровня Combat»), «HotM 7 даёт до 20 Mining Speed», редкость и уровень у имени питомца, Wisp (общее имя нескольких питомцев), перековка брони на все части («на всех 4 частях», «на сет» — ×4), звёзды и бонус Dungeons сверх перековки, две перековки в одной фразе, перековка через двоеточие перед вещью. Требования этажа — по цепочке этажей (Combat 15 — вход в Dungeons, M1 — после F7): «Master Mode 7», «M7», «Чтобы зайти на F7», «F7 доступен с», «To enter F7»; требования вещи — с её этажом и как Dungeon item (Hyperion — F7, то есть Catacombs 24; Juju Shortbow — Catacombs 15). Ловит: «Ты уже Combat 50», «Catacombs 25 — твой уровень», «Zombie Slayer у тебя 9», «250 Fairy Souls из 295», «Accessory Power is 1200 for you», «Подними HotM до 12», стат перековки на названной редкости («Withered: +300 Strength на Legendary мече») и выдуманную перековку после тире («для лука — Deadeye»).
- catalog/fact.js после четвёртой проверки: боссы Slayer по-русски («свен 4», «рев 5», «тара 4», «еман 4», «блейз 2»); миньон — только если о нём спросили («Sven 6», «Tara 6» — не Sven Minion VI); в названии вещи не больше слов, чем в запросе («торн», «кат», «садан», «анита», «Wisp», «The End» — список на выбор, а не чужая вещь); «все слова» — целыми словами и без ⚚-двойника сета («Shadow Assassin Armor» — сет, «Wither Blade» — не Bladesoul); «Fairy Soul» — Fairy Souls, а не точка карты (`mechanicCard` без узлов poi:). `requirementsText` у сета — требования Dungeon item отдельной строкой («Только как Dungeon item (после превращения у Malik): Catacombs 14»). guides/glossary `glossaryHits`: «Магическая сила» — не класс «Маг», а «Archers», «маги», «Berserker» — классы.
- Кап Foraging: 50, поднимается до 57 (вики Foraging: коллекции Fig Log 9, Mangrove Log 9, Helix Log 9, по две покупки у Agatha и Miria, сверено 28.12.2026) — в `CAP_RAISE` (lib/profile-mode.js): подсказка термина и проверка ответа («Foraging 57» — не ошибка). Как поднят кап Foraging у игрока, профиль пока не читает.

## 0.5.149
Карточка King Talisman: с кем из семи Dwarven Kings осталось поговорить.
- mining-facts `kings`: имена и порядок мест (вики King), точка во дворце, король 1-го числа (мод SkyHanni, PR 4617), награда. Король меняется каждый день SkyBlock; счёт идёт от числа месяца, после 31-го круг перескакивает. В игре очередь не сверена: сбилась — меняется `firstOfMonth` или счёт в `kingAt`.
- calendar/kings.js: `kingAt(now)` — номер короля, `kingsView(id, now)` — очередь на трое суток для карточки. `itemPage` отдаёт её полем `kings` (у остальных вещей null) и принимает `now`.
- wiki/ways.js: у способа King Talisman — Royal Palace, точка на схеме Dwarven Mines и путь от warp, как у NPC.
- С кем игрок уже говорил, Hypixel не отдаёт (в ответе profiles нет ни имён, ни счётчика): отметки ставит сам игрок, на сайте.

## 0.5.147
Справочник: ошибки, найденные при разборе очереди 28.12, исправлены по вики.
- neu.js `dropCopyLines`: из описаний NEU уходят абзацы одной копии вещи — кто нашёл, купил, получил или подарил (ник с рангом), номер копии (Edition), аукцион, место и очки в таблице события. `COPY_ITEM` — то же там, где копию узнают только по самой вещи: ник без ранга в Letter of Recommendation (вырезаются только слова с ним) и Damage/Strength у Great Spook Sword (по +1 за Fear владельца). Всего 48 вещей; текст самой вещи, его пустые строки и строка редкости остаются. В `items-ru/data/lore-ru.json` 46 описаний пересобраны так, как их собирает сайт (названия статов и редкостей — по-английски), в `lore-dict` 44 записи убраны, одна (Letter of Recommendation) — без ника.
- pet-facts `katChains`: Megalodon у Kat по шагу (вики Megalodon_Pet, Pet Sitting) — Uncommon 50 000 + 16 Nurse Shark Tooth (1 ч), Rare 100 000 + 16 Blue Shark Tooth (6 ч), Epic 250 000 + 16 Tiger Shark Tooth (1 день); у Uncommon и Rare появился способ. stage-facts: `MEGALODON;3` — `also` (сверенный путь целиком остаётся рядом с шагом Kat), `MEGALODON;0` — 130 ч по той же оценке вики, что у Epic (общее правило дропа давало 4 ч, и столько же получили бы Uncommon и Rare), с текстом пути; этап Common, Uncommon и Rare — Late.
- npc-facts: Vargul the Unearthed и Tyashoi Alchemist торгуют только во время Great Spook (`event: great_spook`; раз в год около Хэллоуина, две–три недели, в 2026 — 14.10–2.11) — у 27 их товаров `where: event:great_spook`, а Boo Stone, Eerie Toy, Eerie Treat и Great Spook I получили этап события (Mid, `stage.js EVENT`). Событие в календаре не считается (даты каждый год свои), поэтому план эти товары «сейчас» не предлагает. В `modes.js EVENT_ID` оно названо Great Spook, без «The». Карточка вещи (`analysis/obtain.js npcWhen`) берёт условие сначала из справочника, а таблица `lib/npc-fixes.js NPC_EVENTS` и строка «Only appears…» из NEU — только для NPC, которых справочник не знает: Vargul и Tyashoi Alchemist из таблицы убраны (там было «только в октябре»).
- wiki/ways.js: в «Где взять» у товара NPC, который торгует не всегда, — пометка «Продаёт не всегда: <условие справочника>». Это 108 вещей: Oringo 30, Fear Mongerer 21, Tyashoi Alchemist 21, Einary 17, Sherry 7, Vargul 6, Liz 4, Baker 1, Frozen Alex 1.
- modes.js `sourceOpen`: магазин события открыт режиму, только если открыт и сам NPC. На Stranded закрыты Vargul, Tyashoi Alchemist, Frozen Alex, Sherry и Liz: в Island NPCs их нет (вики Stranded/NPCs), Winter Island режиму закрыт, а из перков Diaz там действует только Shopping Spree, не Stock Exchange (вики Stranded, Mayors). Einary, Oringo, Baker и Fear Mongerer — как были. Способа на Stranded больше нет у 5 вещей: Frosty Snow Ball (Sherry), Golden Bounty, Avaricious Chalice, Golden Fragment и Freshly Minted Coins (Liz).
- feature-facts `villagerTrades`: Festive Sinker у жителя Stranded (5 Enchanted Emerald, уровень 3, `was: WINTER_ROD`). Winter Rod убран из игры 12.03.2025, Sherry продаёт Festive Sinker вместо него, а в истории Stranded 18.03.2025 обмен жителя Winter Rod заменён на Festive Sinker (вики Winter_Rod, Sherry, Stranded); таблица обменов вики не обновлена — цена и уровень со строки Winter Rod. `applyVillagerTrades` передаёт `was`, и «Где взять» в вики и подсказка Stranded (`lib/npc-shop.js`) говорят, что цену надо проверить в меню обменов.
- stage-facts: «как поднять» Kuudra Follower Artifact называет Crag (до 4.11.2025 — Kuudra Gatekeeper, вики Crag, History). В NEU есть и нынешний Crag (`CRAG_NPC`), и старая запись `KUUDRA_GATEKEEPER_NPC` — её не трогаем.
- stat-facts: у Great Spook Sword нет базовых статов (+1 Damage и +1 Strength за Fear).

## 0.5.146
- players: `forget(name, { files })` — аккаунт удалён или переименован: лента и история игрока уходят из памяти, при удалении ещё и файлы истории этого игрока (`history.removePlayer(uuid)`). Владельца и игрока с живым аккаунтом не трогает, ник → uuid без Hypixel.
- history: `createHistoryFiles().removePlayer(uuid)` стирает только `${uuid}_*.json`.
- news: в записи «Чужие профили без слежки» уточнено, что графики есть у аккаунтов сайта с паролем, а не у входа через Discord.

## 0.5.145
Правила Hypixel перед заявкой на Production-ключ:
- market: номер лота аукциона (uuid) больше не лежит в записях Lowest BIN (`prices.bin`, `binVar`, ответ AH-списка). Он хранится отдельно (`prices.binLot`) и нужен только «Моим лотам» для сравнения; строки «Моих лотов» получают короткий хеш вместо uuid (`rowId`).
- players: лента изменений и точки графика копятся только у игроков с аккаунтом на сайте (`keepHistory`), у остальных даже в памяти пусто.
- live, state, players, hypixel: статус «в сети» и остров (/status) больше не запрашиваются: убраны `statusFor`, `knownStatus`, `getStatus`, `statusOf`, `member.online`. `markOwnerWatched` оставлен пустым для совместимости.
- news: запись «Чужие профили без слежки», старая новость про онлайн помечена как убранная.

## 0.5.144
- market/methods, i18n: в «Заработке» свои записи игрока называются «замеры», а не «сессии» (метка источника дохода, подсказка темпа Diana; EN — records). Ключи хранения и формат `sessions` не менялись.

## 0.5.143
«Что делать» предлагает то, что по силам: проверяет остров, событие, шанс дропа, часы добычи и деньги; этап — свой у каждого занятия; снаряжение, питомцы и перки Essence — те же, что в советах и гайдах. Факты — вики (Essence Shops, Jerry's Workshop, Crystal Nucleus, Heavy Pearl, страницы NPC, брони, удочек и топоров), рецепты NEU и ресурсы Hypixel, сверено 24–26.12.2026.
- plan/stage: этап отдельно для боя, Mining, Farming, Fishing, Foraging и Hunting (`branches`), Slayer 7+ — поздняя игра. Рубежи боссов Slayer, репутации и HotM — из справочника.
- plan/feasible: путь добычи до дна (`itemPath`), часы добычи (`farmHours`), закрытые режимом острова и NPC, события, условия продавцов, ставки Dark Auction (`bidFor`), место в Accessory Bag. У сета считаются все недостающие части, из равных сетов — тот, что добывается сейчас.
- plan/view: шаг-вещь — один способ (готовое, крафт, Forge, Kat или NPC), его цена и срок, второй способ — строкой ниже; крафт считает материалы по цене покупки. Быстрое и дешёвое раньше долгого; уровень Catacombs, за которым всё ждёт закрытого этажа, — в конце своей ветки. Закрытый Inventory API и не пришедший Garden — «не знаем», а не «ещё не взял».
- Лестницы снаряжения: «Что делать», советы, гайды Fishing и Foraging берут одну следующую ступень (advisor/lib/rules/gear `ladderNext`, `ladderSkips`, `goodsWay`). Удочки для воды и лавы — две лестницы, броня для рыбалки — одна; топоры Fig Hew, Figstone Splitter, Helix Chopper; кинжалы для Inferno Demonlord — парой.
- Броня Kuudra (`kuudraDeal`): сет своего класса, цена всех частей, готовый или поднять свой; Heavy Pearl без рынка — 3 в сутки.
- Питомцы: цели по назначению (plan/pets, guides/pets, advisor/lib/key-pets), у каждой редкости — своя; `advisor/data/key-pets.json` убран.
- Essence: числа перков — essence-facts.json `perks`; «Что делать» называет перк по классу и занятиям, цену уровня и где взять Essence (plan/essence-step); в «Essence и перках» видно, сколько перк даёт за уровень.
- Jerry's Workshop: весь Late Winter и весь реальный декабрь — одно окно (`eventWindow`) и один текст (`WORKSHOP_OPEN`) для гайдов, Заработка, календаря и «где взять».
- Рецепты: уровень Slayer из `slayer_req` NEU (`recipeReq`) и коллекции с порогами из ресурса Hypixel (`collections`): Voidwalker Katana, Experience Ring и слеер-миньоны больше не открыты всем.
- Справочник: лестницы (gear-ladders), перки Essence, ставки аукционов (`auctions`), награды Crystal Nucleus, магазины и условия NPC, морские существа событий, питомцы по назначению, этапы боссов.
- `makeCtx` принимает `lots` (сколько лотов у вещи): без него разбор вещей ради Essence считается так, будто лотов хватает.

## 0.5.142
Accessory Power, Powers у Maxwell и Magic Find считаются по нынешним правилам, план покупок аксессуаров знает условия продавцов, крафт и место в сумке. Факты — вики (Accessory Power, Accessory Bag, Maxwell, Powers, Rift Prism, Abicase, Magic Find, Dark Auction, The Trial of Scorpius, Barrier Street, страницы NPC и аксессуаров) и рецепты NEU, сверено 25.12.2026.
- Справочник: feature-facts `powers` (AP по редкости, Hegemony Artifact ×2, Abicase, множитель статов, 9 камней, 10 стартовых Powers, статы 23 камней), `accessoryBag` (18 слотов с начала, Redstone, Jacobus, Redstone Miner, Elizabeth, Hideonring Shard; максимум 290), `magicFind` (потолок 500, Combat, Pet Score, Looting, Cinderbat, аксессуары, разовые источники, торт); читают их catalog/powers.js, catalog/accessory-bag.js, catalog/magic-find.js. Убраны копии: MP_BY_RARITY и камни в analysis/wealth-data, своя таблица в calc/stats и calc/power.
- Справочник, продавцы: catalog/shops.js `offerTerms` — сезон, прежние покупки, ранг Trophy Fishing и Frog Collector, этаж Dungeons, Bestiary Milestone, перк мэра; shop-facts и npc-facts — Odger, Researcher Ribery, Lucius, Zodd, Bramass Beastslayer, Rusty. Combat Merchant (бывший Adventurer) больше не продаёт Mine Affinity и Scavenger Talisman.
- Dark Auction после The Trial of Scorpius: какие лоты остались, стартовые ставки и откуда теперь остальное (analysis/dark-auction, drop-facts, stage-facts). Rift Prism, Punchcard Artifact, Flex Helmet — Shen's Auction на Barrier Street в Rift.
- calc/power-choice: Powers сравниваются боем с оружием игрока (kit.js `comboStats`, `fight`): урон и живучесть к нынешней Power, закрытые уровнем Combat — отдельно, цена девяти камней — до бюджета. calc/bag-slots — сколько слотов точно есть и сколько может быть. calc/attributes — уровни атрибутов из профиля.
- parse/acc-meta: сначала то, что уже лежит в рюкзаках и Ender Chest, потом бесплатное (стартовые Powers, Abicase, Codex по Bestiary Milestone), крафт или Forge, если выходит дешевле лота на 20% и больше, место в сумке у Jacobus входит в цену. Невыполненное условие NPC и закрытое событие — отдельными строками, а не «купи сейчас».
- calc/magic-find: Pulse Ring, Four-leaf Clover, Beastslayer's Codex, Anguish, Pet Score, Cinderbat, Necron's Ladder, Diana's Bookshelf, Century Cake; оружие с Looting и аксессуары из рюкзаков; у каждого шага цена за 1 Magic Find, то, что не по карману, — в конце. Уровни Slayer идут только против своего босса.
- parse/gear: Rift Prism — обычный Rare-аксессуар на 8 AP (отданную Erihann игра с 0.27.3 возвращает в сумку, вторую не советуем), Abicase считается один вместе с контактами, Accessory Power подписан как наибольший за всё время.
- «Где взять»: фразы Hypixel на карточке предмета по-русски (catalog/obtain-text, wiki/ways `both`), «Recipe unlocked from» самого предмета не показывается.
- calc/item-access: требования предмета — из сегодняшнего ответа Hypixel (lib/item-props `resourceReqs`), снимок item-requirements обновлён (Wolf Slayer после 0.28); ранги Trophy Fisher названы как у Odger (catalog/sources/hypixel).
- Публичная точка входа не тянет node:fs: calc/magic-find и analysis/maxwell берут fmtCoins и названия Powers из чистых модулей, catalog/ids читает JSON импортом.
- Тесты: accessory-power, accessory-ways, dark-auction, magic-find, power-choice.

## 0.5.141
Бой со слеерами считается по формуле вики: бонусы против типа моба, сеты, питомцы, reforge и срок жизни босса. Факты — вики (Damage Calculation: Additive и Multiplicative Sources; страницы боссов Slayer, сетов, питомцев и чар; Stats) и тексты NEU, сверено 25.12.2026.
- Справочник: gear-enchant-facts `damage` (20 чар: проценты против типа моба, по Health цели, раз в N ударов), armor-facts `combat` (25 бонусов сетов и частей, стаки Crimson и Terror, `use` — что игрок включает сам), pet-facts `combat` (перки 18 питомцев) и `heldItems`, slayer-facts: `timeLimit` (Revenant и Tarantula 3 минуты, Sven и Voidgloom 4), `levels`, `immune` (Broken Heart Radiation), `windows` (Sven T5), `ferocityMult` (Voidgloom). catalog/combat-effects превращает надетое в список прибавок; способности reforge читает из NEU `reforgestones`.
- calc/damage: бонус оружия против типа моба множит урон, а не складывается с чарами (Reaper Falchion ×3, Sting ×4, Atomsplit ×4); Execute, Prosecute, Giant Killer, Titan Killer, Thunderlord, Smoldering — по вики; Power — на луке, Sharpness — на мече.
- calc/stats `applyEffects` — порядок прибавок: статы, проценты вместе, «стат из стата» и потолки (Mastiff, Warden Helmet), в конце статы против типа моба (проценты их не растят). Постоянные бонусы сетов, reforge (Ancient, Withered, Renowned, Perfect) и перки питомца входят в лист статов; то, что копится в бою или действует на часть мобов, — нет.
- calc/kit: оружие выбирается под босса; у Blaze с T2 — пара кинжалов, по одному на половину Hellion Shield (Ashen и Auric, Spirit и Crystal); Soulcry катан — по запасу маны; Ferocity по Voidgloom вчетверо слабее; взмах Crimson — отдельным ударом. `kitUse` — что включать самому (Final Destination, Soulcry).
- calc/kit `scoreOf`: набор выбирается одной оценкой без порогов — какую часть боя выдержишь без лечения (запас живучести не больше 9 с), дольше срока босса очки быстро падают. Раньше порог «3 секунды» выигрывал у вдвое большего урона, и новая вещь могла ухудшить совет. `bestKit.verdict` — лучшая оценка среди всех перебранных наборов.
- calc/tuning-plan: мечи только для Slayer (Sting, Pooch Sword и др.) в раскладки Tuning не идут — по метке игры в лоре «SLAYER SWORD» (kit `slayer`).
- calc/slayer-ready: бой сравнивается со сроком босса. Дольше срока — «тяжело» с временем боя и сроком (`lateText`), дольше двух сроков — «пока не потянуть»; раньше годился бой до 10 минут. Свои победы и попытки важнее расчёта: серия проигрышей — «тяжело», дело в механиках. `daggersFor`, `daggerSteps` — каких кинжалов не хватает по уровню Blaze Slayer.
- Inferno Demonlord без кинжалов: пара, которой ещё нет, считается с тем же, что вложено в своё оружие (kit `putIn`: книги Potato, Reforge, чары); с первой парой не потянуть — проверяются пары посильнее, уже открытые уровнем. `pairTooEarly`: T2 не потянуть и с ними — гайд, советы и план говорят «сначала урон, потом кинжалы», а не «купи кинжалы». Inventory API закрыт — кинжалы не советуются: их не видно. Цена шага — за всё недостающее, рецепт — недостающего кинжала (`daggerCraft`).
- Справочник: progress-facts — Vampire T4 и T5 требуют Combat 15 и 25 (вики Riftstalker Bloodfiend); своя таблица в guides/rift-view убрана. slayer-facts: на боссов не действуют способности Aspect of the Dragons и Ice Spray Wand, а не сами предметы.
- advisor/lib/util `makeCtx`: без явных констант берёт загруженные (`neu.js`). «Что делать» строила контекст без них и считала бой без статов питомца, бонусов скиллов и слееров: план спорил с советами и гайдом.
- analysis/item-upgrades: бонус reforge «за уровень Catacombs» — из catalog/combat-effects (`reforgeEffect`), своя копия разбора убрана.
- guides/slayers: срок боя в карточке тира, шаг «возьми кинжалы», «Что улучшить» — по вещам этого набора: сначала чара против босса, дальше от дешёвого к дорогому; без рынка — «где взять» вместо цены. calc/kit-detail: чара против типа босса — из справочника. Attunement — как в игре. advisor и план — те же оценки и слова (`VERDICT_RU`, `LACK_RU`, `fightText`).
- Тесты: test/combat-effects (бонусы на текстах NEU: Final Destination, Mastiff, Warden Helmet, Pigman, стаки Crimson), test/slayer-kit и test/slayer-guide (срок боя, пары кинжалов, советы без рынка), test/plan (причина «босс не по силам» с числами).

## 0.5.140
- catalog/data/gear-enchant-facts: у Growth и Protection `stat` и `perLevel` — сколько Health и Defense даёт уровень на вещь (вики Growth_Enchantment и Protection_Enchantment, раздел Ability: +15…105 Health, +4…30 Defense). Числа совпадают со старой таблицей `wiki/data/enchant-effects.json` — она записана в docs/code-map.md как старый дубль, тест следит, чтобы не разошлись.
- catalog/data/armor-facts `setStats` + catalog/armor `SET_STATS`: бонусы сетов, которые меняют живучесть, — Old Blood у Old Dragon (+10 Health за уровень Growth, +2 Defense за уровень Protection; вики Old_Dragon_Armor, Enchantment Buffs) и Superior Blood (+5% ко всем статам; вики Superior_Dragon_Armor).
- catalog/data/armor-facts `classes.*.armorAlt` + catalog/armor `CLASS_GEAR_FACTS[].armorAlt`: сеты, которые вики советует классу наравне с сетом пути — танку Holy Dragon вместо Old Dragon (Tank Guide), лекарю Superior Dragon вместо Strong Dragon и Necromancer Lord вместо Shadow Assassin (Healer Guide); пятое поле — путь класса (`ehp` — путь живучести лекаря; Strong Dragon и Shadow Assassin по вики «can be used for both routes»). `classes.tank.clearWith`: в сетах каких классов танк зачищает (Tank Guide: Berserk, Archer или Mage).
- advisor gear `classScore`: живучесть танка (EHP) — статы сета с Growth V и Protection V на всех частях (книги брони из `sets.armor.core`) и бонусом сета. Оба сета считаются Dungeon item с одинаковыми звёздами: бонус Catacombs и звёзды множат их одинаково. Базу игрока не прибавляем — в данже бонус Catacombs множит статы вещей, а не базу; соотношения сетов база сдвигает (Superior Dragon у танка — 0,94 Old Dragon без базы и 1,01 с базой), поэтому сет не со своего пути засчитывается за ступень при 90% её очков (`COVER` — допуск, а не факт игры; сеты у границы закреплены тестом): Superior Dragon — наравне с Old Dragon, Storm's (0,897) и Shadow Assassin (0,77) — нет.
- advisor gear `classWhy`: в причине — EHP обоих сетов с чарами и бонусом сета, с оговоркой «без звёзд и бонуса Catacombs» («~6 840 (950 Health и 620 Defense; Old Blood усиливает эти чары)»).
- advisor gear `classLadder`: сеты `armorAlt` засчитываются за сет своей ступени (лекарь в Necromancer Lord после F6 идёт к Necron's; танк в Holy Dragon — к Necromancer Lord); у ступени — `where`, у сета наравне — `wiki`, `where` и путь.
- advisor gear `tierPick` (новое): какой сет ступени брони советовать. Свой сет, который наденешь после следующего этажа, — «надень свой Necromancer Lord Armor» лекарю на F5, «надень свой Goldor's Armor» танку на F6 (у класса — только его сеты, без класса — любой засчитанный). Сет пути, по которому игрок уже идёт: лекарю в Superior Dragon — Necromancer Lord, а не Shadow Assassin. Без рынка вместо долгого дропа — сет наравне, который добывается: Ironman-танку Holy Dragon вместо Old Dragon (как в «Пути»: `itemPath` — odds; в причине — почему). `ladderState`, `ladderTarget` и `armorSkips` идут по тому же выбору. Ступень без рынка из одних долгих дропов — не цель только у общей лестницы (без класса); у класса сет пути остаётся с пометкой «долгий дроп» (маг — Wise Dragon: вики Mage Guide, «Required»). Если следующая ступень общей лестницы — долгий дроп, цель — первая дальше ступень, которая не долгая и доступна (`tierAccess`); такой нет — при своём сете ступени шага нет (Ironman в Strong, Unstable или Young Dragon больше не гонят за 240 Superior Dragon Fragment с советом продать свой сет), без брони — следующая.
- advisor gear `ladderRules`: одно правило «оставь для зачистки» — только сет Berserk, Archer или Mage (`clearWith`) или сет Wither для них; засчитанный Superior или Young Dragon у танка — «можно продать». Без рынка у сета из крафта — материалы на весь сет по справочнику («Holy Dragon Fragment ×240», было «×50» — по шлему). Подсказки «Для живучести вместо … подходит и …» и, на пути живучести, «Вместо Necromancer Lord Armor подходит и Shadow Assassin Armor». `replacedSets` — по тому же правилу.
- plan/ladders `classGoals`: сеты `armorAlt` — тоже цели класса (Holy Dragon танку, Superior Dragon и Necromancer Lord лекарю); plan/state `classSet` находит такой сет на его ступени; на ступени «Путь» показывает один сет — тот, что выбрал совет (`armorSkips`).
- guides/dungeon-view: в плитке брони класса — «Вместо … подходит и …» по `armorAlt`, на пути живучести — «Для живучести вместо … подходит и …».
- catalog/data/mob-facts `rareVariant` + plan/feasible `sourceOk`: дроп с редкого варианта моба — не путь «сейчас», как долгий дроп («падает с «Superior Lost Adventurer», а это редкий вариант моба»). Частоты в вики нет: вики Lost_Adventurer, Variants — «Superior Dragon Armor (Rare)». Ironman-лекарю вместо Superior Dragon — Unstable Dragon.
- plan/feasible `itemWay` (новое): первый способ добыть вещь, который проходит проверки сейчас; `sub()` в отказе помнит материал (`via`) и причину. Призыв дракона — «в среднем раз в N призывов» (было «в среднем N призывов»).
- advisor gear `longNote` + `setMaterials`: у долгого дропа — сет, о котором речь (не вся ступень «Strong / Unstable / Young Dragon Armor»), материалы на весь сет и откуда они падают («Old Dragon Fragment ×240 (падает с «Old Ender Dragon», а он появляется в 16% призывов: в среднем раз в 6 призывов)»); у сета из крафта — «Holy Dragon Fragment ×240 (падает с Holy Lost Adventurer)».
- advisor gear: «по цепочке крафтов» — только если до ступени не дотянуться напрямую.
- advisor gear `armorChoice` (новое; `armorSkips` из него): какие сеты совет пропустил и какой выбрал; plan/view `offClass` не прячет выбранный советом сет чужого класса (Ironman-лекарь в Unstable Dragon) — совет и «Путь» сходятся.
- advisor gear: «Путь живучести (EHP): у тебя есть Necromancer Lord Armor (с F6), до него — Superior Dragon Armor» (`routeOf` отдаёт свой сет пути); Superior Blood — «+5% к боевым статам» (вики Superior_Dragon_Armor: «Increases all Combat stats by 5%»).
- Слито с main 0.5.134–0.5.139: правила main сохранены (Ironman без брони начинает с Hardened Diamond Armor, удержанный сет дракона засчитан), поверх них — выбор сета ступени, долгий дроп и EHP этой ветки. Ironman без класса после Hardened Diamond идёт к Unstable Dragon, а не к «Strong / Unstable / Young»: фрагменты Unstable падают и с Unstable Lost Adventurer на любом этаже Catacombs (вики Lost_Adventurer), тесты first-gear и dungeonize — под это. Материалы без рынка: требование рецепта — «коллекция Potato IX» (`reqRu`), «падает с …» — только у материала без рецепта (Enchanted Sea Lumies крафтят, а не выбивают с Coralot).
- advisor gear `ladderState` (`byStats`) + `strongerHeld`: у первой брони свой боевой сет, который не слабее ступени ниже вершины ни по Health, ни по Defense нагрудника (справочник; этап не сравниваем), засчитан за неё, и шаг называет его. Ironman в Old, Holy, Wise или Protector Dragon больше не получает «начни с Hardened Diamond Armor» (Old Dragon — 450 Health и 500 Defense на сет, Hardened Diamond — 0 и 330; вики Old_Dragon_Armor, Hardened_Diamond_Armor): без класса ступень дракона уже взята, у лучника, берсерка и лекаря дальше — сет класса; с рынком — «Old Dragon Armor → Superior Dragon Armor» вместо «начни с Superior». По сумме Health и Defense не сравниваем: Hardened Diamond — одна Defense. Вершину так не засчитываем (Holy Dragon по Health и Defense не слабее Superior, но без статов урона); у мага и танка сеты сравнивает класс (`cover`). Продать такой сет шаг не зовёт — он не из лестницы. plan/state `checkDone` (`ladderTier`): цель Strong Dragon у берсерка и лекаря — сет класса, взята ли она, решает путь класса, как в совете; Old Dragon, засчитанный по статам за ступень сетов дракона у игрока без класса, её не закрывает. `setName`: «Golem Armor», а не «Golem Armor Armor».
- Новости «Танку: Old Dragon Armor на босса», «Лекарю: Necromancer Lord Armor» и «Ironman: броня, которую можно добыть» с переводом.

## 0.5.139
Куда вложить Tuning Points: три раскладки под оружие игрока. Факты — вики Maxwell, Stats Tuning, Changelog/2026/November_17 (0.27.3), Attack Speed, Wither Scrolls.
- calc/tuning-plan `tuningPlan`, `tuningPlanLine`: раскладки «Больше урона / Баланс / Живучесть» под лук, меч и магию; оружие по классу Dungeons, без Slayer-оружия (лестницы catalog/gear); жадно по приросту урона или EHP, Attack Speed — порциями до следующей ступени паузы; баланс подстраивается под ступень Attack Speed; блок «уже на пределе». Расчёт — kit.js `comboStats`/`fight`, damage.js `abilityHit`, новой формулы урона нет.
- advisor economy: шаг `mp-tuning` с полем `tuning` для сайта и `mp-tuning-shift` «Переложи Tuning Points» (та же доля в живучесть, ≥3% урона или EHP). Вкладка Tuning Points в «Аксессуарах» — `maxwellAnalysis().tuning.plan`.
- calc/stats `tuningPoints`: +1 очко за каждую Accessory Enrichment (вики, 0.27.3: «Enrichments now simply give +1 Tuning Point»); `tuningSlot`, `tuningSpent`.
- Справочник: feature-facts `tuning` (за очко, 1 очко за 10 Accessory Power, +1 за Enrichment, шаблоны: первый бесплатно, далее 10 000 Bits) и catalog/tuning.js; armor-facts `abilityScaling` (Hyperion, Wither Impact — Intelligence Scaling 0.3) и `abilityScalingOf`. Убран дубль `TUNING_PER_POINT` в analysis/wealth-data.

## 0.5.138
Статы питомца вместе с вещью, которую он держит, и темп стрельбы Shortbow. Факты — тексты вещей и petnums NEU, вики (Golden Dragon Pet, Tier Boost, Bonus Attack Speed).
- catalog/data/pet-facts `heldItems` (23 вещи: Crochet Tiger Plushie +35 Attack Speed, Minos Relic +33,3% ко всем статам питомца, Antique Remedies +80% к его Strength…) и `combat` (Shining Scales у Golden Dragon, Tyrant у T-Rex); catalog/combat-effects `petStatParts`. Раньше вещь на питомце в статы не входила ни на «Обзоре», ни в расчёте боя.
- lib/pet-lore `petNumbers`, `petTier`: числа питомца по уровню и Tier Boost в одном месте (были в трёх: calc/stats, market/activity-stats, analysis/pet-score). Golden, Jade и Rose Dragon: статы растут с 101 по 200 уровень, до 100-го их нет; карточка вики показывает взрослого дракона.
- calc/kit `bowProps`: пауза Shortbow — из карточки предмета. В лоре своей вещи она уже ускорена, и Attack Speed засчитывался дважды.

## 0.5.137
- analysis/obtain, способ «Kat» (`katPlan`, `katLadder`, `whereRu`): с какой редкости начать — самый дешёвый путь целиком: своя редкость, рынок, NPC, крафт или дроп плюс все ступени Kat до нужной (монеты и предметы по ценам дерева). Запас игрока у каждого старта один на весь его путь (питомец, ступени снизу вверх, последняя ступень: 40 Enchanted Ender Pearl не закрывают и 16, и 32), старты сравниваются по тому, сколько докупить; своя редкость — в цене по рынку и в «из своих запасов» один раз (раньше вычиталась дважды: «докупить на» занижено, Kat ошибочно «Дешевле всего» у Pig Epic, Spirit Legendary и др.). Цена способа — весь путь (`total` = старт + ступени + последняя); раньше считалась только последняя ступень и цена нужной редкости на аукционе, а без неё Kat выглядел дешевле, чем есть. Цены нет ни у одного старта (купоны, дроп) — ближайшая добываемая редкость, `total: null`. В шаге: «Начни с Common: NPC Miria за 20× Miria's Coupon (нужно: Miria Milestone I). Дальше Kat по одной редкости (~…): Uncommon — …», «Где взять» для материалов, которых нет у игрока и на рынке; отдельный шаг «Нужен Taming N» с уровнем игрока (справочник: `req` способа kat, pet-facts `katTaming`). Ступени вики одним способом (pet-facts `katChains`) — «Epic за 3 шага».
- analysis/obtain, старт Kat без цены (`startHint`): редкость, которой нет в дереве цен, берётся с Dark Auction (analysis/dark-auction, где он открыт), на Stranded — с мобов и жителей своего острова (lib/npc-shop `obtainHint`: справочник с режимом), иначе — способом из фактов справочника (stage-facts: Griffin у Diana), если режим его не закрыл (правило plan/feasible). Ни одной редкости не добыть в режиме (`katShut`) — «В режиме Stranded этого питомца не добыть: все способы — там, куда режим не пускает.» вместо тупика «Нужен питомец …». Материал любой ступени в режиме не добыть (на Stranded Mite Gel — только с Nest Endermite у Ender Nodes в The End) — «В режиме Stranded путь через Kat не пройти: Mite Gel не добыть.» первым, без «Начни с…» и без цены (`shutNames`).
- analysis/obtain `costTree` на Stranded: где взять без рынка и рецепта — по справочнику с режимом (lib/npc-shop `obtainHint`): моб или житель своего острова, иначе `via: 'shut'` «в режиме Stranded не добыть» — в дереве ингредиентов любого способа, а не дроп NEU с закрытых островов (Vanguard Corpse в Glacite Mineshaft, Nest Endermite в The End).
- Stranded по вики Stranded/Collections (справочник: feature-facts `modeAccess.island.collections`, 67 коллекций — камень и генератор булыжника, острова-заготовки, саженцы, миньоны, мобы и жители своего острова, лава-рыбалка, Pests в Garden; Gemstone не взят; `also`: Flint — вместо Gravel, когда TNT взрывает камень, Egg — курицы от Chicken Minion, вики Egg). catalog/modes `ownWay`: `sourcesFor` добавляет свой способ режима `{ kind: 'found', where: 'dynamic', from: 'facts', own }`; lib/npc-shop `obtainHint` — «добывается на своём острове (коллекция Cobblestone)», «на своём острове: …», у вещей Combat с известным дропом — моб. Раньше Cobblestone, Coal, Egg и ещё ~80 вещей на Stranded были «не добыть», и путь через Kat не проходил у 82 целей стенда (теперь у 12: их материалы добываются только там, куда Stranded не пускает, — Mite Gel, Glacite, Littlefoot Fluff, Black Woolen Yarn, Dark Queen's Soul и др.). `catKey`: id NEU через «-» (INK_SACK-3) ищется в справочнике через «:».
- feature-facts `modeAccess.island.slayers` + catalog/modes `slayerOfMob`: боссы Revenant, Tarantula, Sven, Voidgloom и Inferno на Stranded открыты — Maddox через Island NPCs (Combat 15, вики Stranded/NPCs), квест и босс на своём острове (вики Stranded); Riftstalker — нет (Rift). В способе «Выбить с …» у босса — «квест берут у Maddox the Slayer (SkyBlock Menu → Island NPCs, условие: Combat 15)… Где бить: свой остров.» (`mobContext`, `opt.maddox`).
- feature-facts `modeAccess.island.vanilla` + catalog/modes `sourcesFor().unsure`: добыча и рыбалка на Hub, The Barn, The Park, Gold Mine и Deep Caverns (вещи Minecraft: листва, цветы, Milk Bucket) не доказывают «не добыть» — `obtainHint` `{ unsure: true }` «известные места — там, куда режим Stranded не пускает; на своём острове — не проверено», plan/feasible «способ не проверен…», analysis/pet-score и advisor economy не считают такую вещь закрытой. Rift, Dwarven Mines, Crystal Hollows, Glacite Mineshaft, Galatea — по-прежнему «не добыть».
- feature-facts `modeAccess.island.mobs.spawn` (вики Stranded/Mobs, Spawning Requirements) и `seaSeason` (Winter Sea Creatures на своём острове — только в часовой Season of Jerry, вики Stranded и Sea Creatures, History 0.25; строка «any time during Late Winter» на странице Stranded устарела) + catalog/modes `spawnOf`: «выпадает с Soul of the Alpha (Birch Forest Biome; 0,5%)», «Frosty (только в Season of Jerry — 1 час, 24 Late Winter; 100%)». `obtainHint` берёт сначала мобов режима, потом по шансу и уровню (раньше — первый в списке).
- analysis/obtain, способ «Выбить с …» на Stranded: мобы своего острова (catalog/modes `sourceOpen`) — первыми, «Где: свой остров (Birch Forest Biome).» без телепорта; моб закрытого острова — после них, `closed: true` и «Где: Hub — в режиме Stranded туда не попасть.» (раньше «Где: The Park (телепорт /warp park)»). catalog/obtain-index: у дропа — `modes`.
- «Разобрать обратно» (`uncraft`: Coal из Block of Coal, Wheat из Hay Bale) — не способ добыть: lib/npc-shop `obtainHint` (во всех режимах) и `costTree` без рынка берут следующий рецепт или способ добычи.
- analysis/obtain `likeliest`: старт Kat без цены (Stranded) — ближайшая редкость, если редкость ниже не вероятнее в 10 раз (шанс — лучший открытый дроп `sourcesFor`); путь с материалом, которого не добыть, — только если других нет. Hound Legendary на Stranded: «Начни с Common: выпадает с Soul of the Alpha (Birch Forest Biome; 0,05%)» вместо Epic с волка (0,001%).
- Житель Stranded (catalog/obtain-index: у обмена `level` и `wikiRarity`): способ «Обмен» — «обмен у жителя (Villager) своего острова на 312× Enchanted Emerald. Нужен житель 5-го уровня. По вики житель даёт сразу Legendary — проверь в меню обменов.»; у Legendary — тот же обмен с оговоркой «по вики … Legendary, а по данным NEU — Epic»; в шаге Kat — «Если житель даст сразу Legendary, Kat не нужен.»
- analysis/obtain `cheapest`: способ выбирается по «докупить» (`left`) — в ответе теперь `fromStock` и `left`; сайт показывает «докупить на …» (web ObtainGuide), а не полную цену пути, которая бывала больше аукциона.
- feature-facts `modeAccess.obtainText`: ключ «Woods Race» (The Park) вместо слишком общего «The Park» (Soul of the Alpha на Stranded — на своём острове; у цветов The Park — одно из мест). advisor/lib/rules/economy: `EASE` — из lib/npc-shop (дубль убран). i18n/sources: строки feature-facts `spawn`, `seaSeason`, `also` — в словарь английской версии. «У тебя слеер «Зомби» 5 ур.» — без второй точки.
- NPC ивента (`npcWhen`): кроме таблицы lib/npc-fixes — событие из справочника (npc-facts `event`: Oringo — Traveling Zoo): у способа NPC первый шаг «Стоит не всегда — только во время Traveling Zoo.», в «где взять» (старт Kat, материалы) — «(только в Traveling Zoo)», у Pig Shop — «(только в Year of the Pig)».
- analysis/obtain `dropLabel` — одной строкой `tx`: на /en/ в «Where to get» не остаётся «шанс» (34 строки). catalog/obtain-index: шанс лута сундука без текста источника — по-русски («1,036%»).
- catalog/control-profiles: у питомцев контрольных профилей `id` «TYPE;редкость», как у живого профиля (parse/profile) — стенд проходит ветку «свой питомец».
- lib/npc-shop `obtainHint`: шанс дропа мобов Stranded по-русски («0,001%», `chanceRu`).
- catalog/obtain-index: у записей kat — `req` и `steps`; в индекс идут и способы kat из вики (`katChains`), без них у Ghoul и Tarantula пропадала ступень Common → Epic.
- analysis/obtain по режиму профиля (catalog/modes `placeClosed`, `npcMenu`, `sourcesFor`): на Stranded NPC закрытых островов отпадают, кроме зовущихся через Island NPCs (условие вызова в строке и шаг «Позови NPC … SkyBlock Menu → Island NPCs»), Forge не предлагается; без рынка старт Kat — только там, куда пускает режим.
- Справочник: catalog/data/feature-facts `modeAccess.island.seaClosed` + catalog/modes `sourceOpen` — морских существ Backwater Bayou и Galatea на Stranded не ловят (вики Stranded, History 0.25); остальные по-прежнему ловятся на своём острове. feature-facts `modeAccess.island.mobs` + `sourceOpen`: 30 мобов обычных островов, которые на Stranded появляются на своём острове (вики Stranded/Mobs ссылается на их обычные страницы: Soul of the Alpha, Voidling Fanatic и Extremist, Weaver Spider, Broodmother, Ghost, мобы Crimson Isle, Goblin…), — их дроп на Stranded открыт: Weak Wolf Catalyst, Enderman Cortex Rewriter, Summoning Eye. feature-facts `villagerTrades` + build `applyVillagerTrades`: Parrot, Turtle и Jellyfish Pet — житель 5-го уровня, 312 Enchanted Emerald (вики); редкость спорная (вики — Legendary, NEU — Epic): обмен остаётся Epic, `wikiRarity` — игроку «по вики житель даёт сразу Legendary — проверь в меню обменов». shop-facts — вехи магазина Miria и Agatha у Sloth и Frog (Milestone I) и у когтей и угощений для Kat (Small–Giant: Milestone II–V). pet-facts `katCosts` + build — цена у Kat по странице питомца на вики, где NEU отстаёт: Frog Epic/Legendary 200 тыс./1 млн, Rock — только Andesite Chunk (1–4 дня, без монет), Squid — без монет, Zombie и Silverfish Rare–Legendary 2 500/5 000/10 000. feature-facts `modeAccess.obtainText`: «Dark Auction» — место Dark Auction (у Bingo с 2024/Oct 9 и у Stranded его нет: вики Dark_Auction, Stranded#Mayors), «Mythological Ritual» — Diana (на Stranded Griffin не получить: вики Stranded#Mayors): на Bingo Jellyfish, Parrot и Turtle Epic не добыть (кап Taming в плане — до 59), на Stranded — Griffin.
- feature-facts `modeAccess.island.seaClosed.areas` (WATER_HOTSPOT, LAVA_HOTSPOT) + catalog/modes `sourceOpen` по месту ловли (`mob.fishing.areas`): существ Hotspot на Stranded нет — Hotspots бывают только на Public Islands из списка вики Hotspots, а существа Hotspot ловятся только в Hotspot (вики Sea Creatures, Pools). Раньше по panorama оставались открытыми Fiery Scuttler, Fireproof Witch, Fried Chicken и Magma Pillar; Scuttler Shell, Singed Powder, Severed Pincer, Scorched Crab Stick и Fried Feather на Stranded теперь «не добыть» (review-gal2 Н3, вывод из вики).
- plan/state `checkDone`: шаг `owned` засчитан, если у игрока есть улучшение вещи — вещь того же вида снаряжения, в рецепт которой она входит (рёбра справочника `ingredient_of`, по цепочке; виды — оружие, броня, экипировка, инструменты, аксессуары, ловушки, deployable из items-ru/lib/glossary): Figstone Splitter и Helix Chopper закрывают шаг Fig Hew. Материалы, самоцветы, мутации и предметы питомцев не считаются (Four-Eyed Fish из Lucky Clover — не улучшение).
- plan/data/route: «Зачем» у Helix Chopper — про сам топор (больше Sweep и Foraging Fortune, чем у Fig Hew и Figstone Splitter), а не текст про аксессуары Foraging 30.
- Новости «Kat: с какой редкости начать», «Stranded: «Как получить» без закрытых мест», «План засчитывает улучшенные вещи» с переводом.
- По четвёртой независимой проверке глазами игрока (advice-audit-1224/galatea/review-gal4.md):
  - Питомцы 0.28 в справочнике (вики питомцев, History): catalog/data/drop-facts `removed` — Megalodon не падает с Tiger Shark, а с Great White Shark падает Common 2,5% вместо Legendary 1% (Megalodon_Pet); Squid — с Inkling, а не уловом Treasure Fishing (Squid_Pet); Flying Fish — только Common с The Loch Emperor (Flying_Fish_Pet); Guardian с 2025 — награда Superpairs, а не улов Water Fishing (Guardian_Pet). catalog/build: дроп морских существ (`seaDrop`) считается до того, как убранный дроп снят, — запись SkyHanni «Fishing Festival» у Megalodon остаётся дропом акулы, а не уловом.
  - catalog/data/stage-facts: Megalodon Epic — «Common падает с Great White Shark (Fishing 24, Fishing Festival; 2,5%), до Epic — у Kat за …», часы 130 (1 / (15% × 2,01% × 2,5%) ≈ 13 300 существ по 100 в час, как у Dolphin) — этап Epic и Legendary mid → late. Поле `island` (вики Stranded: Fishing Festival там есть, Kat — через Island NPCs) → catalog/stage `factsFor`, catalog/build: способ из фактов с `island: true` называют «где взять» на Stranded (lib/npc-shop `obtainHint` `{ fact: true }`) и старт Kat (analysis/obtain `startHint`). Guardian Common — «награда Superpairs у Experimentation Table (с Enchanting 10); какой редкости — не проверено».
  - catalog/data/pet-facts `commonOnly` (Ghoul, Hound, Tarantula — 0.28 «Now only drops as Common»; Enderman — нет: у него на Stranded исключение вики, Uncommon и Rare): дроп редкостью выше со страниц мобов Stranded — `unsure: 'pet028'`. catalog/modes `sourcesFor` не считает его открытым, но и «не добыть» по нему не говорит (`unsure`); ступень Kat от такой редкости — тоже под сомнением; `doubtful` — такие способы (у Common — способы редкостей выше). Подсказка: «по вики Stranded падает с Wolf своего острова, но с 0.28 этот питомец падает только Common — не проверено», у Common — «вероятно, с … своего острова (по вики Stranded с него падал Epic…) — не проверено».
  - catalog/sources/wiki `MOB_ALIAS`: Glacite Caver, Empyrean Manticore и Wetwing — мобы NEU под другим именем (вики Glacite_Caver, Manticore, Wetwing): дроп садится на моба NEU с местом, а не на копию без места, которая на Stranded считалась открытой; так же — в охоте за шардом. Питомец редкости, которой нет в NEU (Megalodon Common), — в `unresolved`, а не на соседней редкости. feature-facts `modeAccess.zones`: Glacite Mineshaft → island:mineshaft. Этапы: Glacite Shard, гемы Fine и Flawless (Onyx, Peridot, Aquamarine, Citrine), Enchanted Glacite, Base Camp Portal и Travel Scroll, Fried Frozen Chicken — mid → late, как у Glacite и Flawed Onyx (mid давала копия без места); Aquamarine Dye — early → mid.
  - lib/npc-shop `obtainHint` на Stranded: своя коллекция (кроме Combat с дропом) и житель — раньше крафта; дальше крафт, Forge, дроп (catalog/modes `nativeRank`: мобы режима, мобы обычных островов из списка Stranded и боссы Slayer, прочие; потом шанс и уровень), питомец под сомнением, NPC, способ из фактов. Desert Island — «обменять у жителя (Villager) своего острова: Emerald ×25», Leather — коллекция, Sand, Cactus и Sugar Cane — feature-facts `collections.how` «Desert Island (до Cactus V — у жителя за 25 Emerald)» (вики Stranded/Collections, Stranded/Trades/With_Emeralds; i18n/sources: поле `how` — в словарь перевода); Glacite Jewel — с Glacite Walker (Taiga Biome), а не с Glacite Caver.
  - analysis/obtain `selfRecipe`: рецепт из самой себя (White Wool = Bone Meal + White Wool) — не способ (`obtainHint`, `costTree`): White Wool «выпадает с Sheep (100%)». `rarityOf` — экспорт (для lib/npc-shop).
  - analysis/obtain `likeliest`: редкость без известного шанса (дроп под сомнением) уступает редкости ниже с известным шансом — Hound на Stranded по-прежнему начинается с Common с Soul of the Alpha.
  - Новости: первый пункт не повторяет заголовок, Leather вместо Egg (Egg — не вещь коллекции), пункты до 100 знаков; «Дешевле всего»: «остальное у тебя уже есть» (web ObtainGuide), перевод.
  - Тесты: test/stranded-order (порядок «где взять» на Stranded, White Wool, Glacite Mineshaft, питомцы 0.28, «не добыть» только наверняка — в Kat, плане, капе Taming и советах: пять веток без теста из проверки), test/catalog (питомцы 0.28, Wetwing и шард при сборке), test/stranded-island (Hound с Epic под сомнением). 29 нарочных поломок кода — все ловятся.
- По пятой независимой проверке глазами игрока (advice-audit-1224/galatea/review-gal5.md):
  - catalog/neu-fixes (`dropRemoved`, `katCost`) — одни поправки справочника к сырому NEU (drop-facts `removed`, pet-facts `katCosts`) для пути Kat (analysis/obtain `indexNeu`) и для описания карточки вики (items-ru build-db: «Как получить» без снятого дропа и с ценой Kat по вики; если способов не осталось — сверенный факт этапа). Megalodon Epic на карточке — Common с Great White Shark и Kat, а не Tiger Shark.
  - lib/npc-shop `obtainHint` вне Stranded: после магазина NEU — сверенный способ справочника (catalog/modes `factWay`: obtainment из stage-facts, только `from: 'facts'`), если режим его пускает (`sourceOpen`; feature-facts `obtainText` «Museum Milestone» → feature:museum). 425 вещей (Dark Auction, Garden, Rift, Shen's Auction и др.) — способ вместо «добыть самому»; в Bingo — без Dark Auction и Museum.
  - catalog/data/npc-facts: место по вики у Duncan, Tomioka, Trinity, Winona (Catacombs), Odawa (Jungle, Crystal Hollows) и Jade Dragon (Dragon's Lair, Galatea) — на Stranded `placeClosed`: Epic Farming Exp Boost — обмен у жителя, а не «купить у NPC Duncan».
  - analysis/obtain `startHint` на Stranded: старт Kat — с дропа, обмена или сверенного факта; редкость выше Common с дропом «под сомнением» (`unsure`, питомцы 0.28) не предлагается — Ghoul и Pup начинаются с Common.
  - catalog/modes `nativeRank(…, cat)`: моб обычного острова, который водится и на своём (остров моба в `modeAccess.island.islands`, не морское существо), — свой; `spawnCost` (feature-facts `mobs.instead`, `mobs.placed`, вики Stranded/Mobs): при равном шансе раньше моб, который приходит сам. Slimeball — «выпадает с Slime (ниже Y 30; 100%)», Rabbit Hide — с Rabbit (Taiga, Desert или Roofed Forest Biome, днём), а не с Emerald Slime (на Block of Emerald) и Oasis Rabbit.
  - feature-facts `modeAccess.island.collections.how` (вики Stranded/Collections): Emerald — обмены с жителями (Emerald Minion в 40 раз медленнее), Mycelium и Sulphur — у жителя за 1 Enchanted Emerald.
  - Обмен у жителя (вики Stranded/Villagers): «бывает не у каждого жителя, с N-го уровня (после X Emerald в обменах с ним)» — catalog/modes `villagerLevelEmeralds` по `villagerTrades.levelEmeralds`; Desert Island — `first` (наверняка у первого вылеченного жителя; catalog/build `applyVillagerTrades`, obtain-index).
  - plan/pets: «дроп с Slug» — имя моба из справочника (`mob:<id>`), а не id без суффикса («Slug Creature»).
  - Новость «Где взять» для редких вещей; пункт 4 новостей Kat и Stranded — по замечаниям; перевод (/en/: «Common drops from the Great White Shark…» без заглавной посреди фразы), четыре лишних ключа перевода убраны.
  - Тесты: test/neu-fixes (снятый дроп и цены Kat — в пути Kat и в описании карточки; строки, сверенные по вики 0.28, на месте), test/stranded-order (NPC Catacombs, факт справочника вне Stranded и в Bingo, свой моб и кто приходит сам, обмен у первого жителя), test/stranded-island (старт Kat: у редкости выше шанс дропа неизвестен). Ловятся 5 поломок из проверки (N4, N24, N26, N28, N30) и 54 своих.
- По шестой независимой проверке (advice-audit-1224/galatea/review-gal6.md) — только неверные факты:
  - feature-facts `modeAccess`: Shen's Auction закрыт в Bingo и на Stranded (вики Shen%27s_Auction: «Bingo players are blocked from this feature», «Stranded players do not have access to this feature»), Community Shop — в Bingo (вики Bingo); `obtainText` «Shen's Auction», «Shen's Special», «Regalia Room» (только с Shen's Regalia — вики Regalia_Room) → feature:shens_auction, «Community Shop» → feature:community_shop, «Darker Auction» → feature:dark_auction. «Где взять» в Bingo больше не называет эти места.
  - stage-facts: Enchanted Book Bundle (Big Brain) и (Vicious) — `legacy`: с 7.12.2026 не добываются, Darker Auction больше нет (вики Enchanted_Book_Bundles, Scorpius).
  - market/methods/misc `katFlips` («Прокачка питомцев у Kat»): цена у Kat — `katCost` (pet-facts katCosts), как у справочника и карточки: Squid Legendary без 500 тыс. монет.
  - items-ru glossary: остров mining_1 — Golemforge, а не Gold Mine (вики Golemforge: Gold Mine — его часть; Old Man Limestone — Rock Petting Zoo, Golemforge).
  - npc-facts `JADE_DRAGON_NPC.place`: без координат входа — у них не было источника (вики Jade_Dragon: -640 7 -22); осталось место по вики — Dragon's Lair (Galatea).
  - Новости: «Где взять» — только про Ironman (план показывает его профилям без рынка), Kat — «У Megalodon Epic указано, где взять», оговорка про уровень жителя убрана; перевод, четыре лишних ключа убраны.
  - Влит main 0.5.136: obtainHint — сет целиком и сундуки Dungeons из main, порядок Stranded из этой ветки; Slayer-боссы Stranded — одно правило (`slayerOfMob` + `slayers.ids`), материалы своего острова — одно (`collections`/`ownWay`, список `island.own` убран); `shutMap` считает открытым закрытое не наверняка (`unsure`).
  - Тесты: test/stranded-order (Bingo и Stranded: Shen's Auction, Regalia Room, Community Shop, Darker Auction; «Gemstone» не закрывается; книги — legacy), test/money-misc (Kat по вики в «Заработке»), test/neu-fixes (Golemforge), test/stranded-gear (правило своего острова — в `ownWay`).

## 0.5.136
Оружие для Dungeons по классу, превращение в Dungeon item у Malik и первая броня по карману. Факты — вики (Tutorial: Archer, Berserk, Right-Click Mage, Tank, Healer Guide; Dungeon Items; Dungeoneering/Leveling Rewards; Essence; Malik/UI; Salvaging) и данные Hypixel, сверено 24–25.12.2026.
- catalog/data/gear-ladders: `dungeon-archer-weapon`, `dungeon-mage-weapon`, `dungeon-melee-weapon` переписаны по гайдам классов — у ступени `ids` (что советуем), `also` (вещи той же силы, что у игрока уже есть), `classes` (вершина: берсерку Terminator или Dark Claymore, танку Terminator или Astraea), `weaker` (вещь слабее ступени: её на ступень и меняют), `keep` (старое оружие ещё нужно: Spirit Sceptre при Yeti Sword), `pet` (Yeti Sword — с Baby Yeti), `notes`, `tip`. Требования ступеней — из данных самой вещи (этаж, Slayer, Catacombs), а не `req` руками. Списки `weapons` в armor-facts → `classes` убраны (второй список того же): путь оружия читает `classWeaponPath` в catalog/armor. Раньше советы были такие: берсерку на F6 «начни с Giant's Sword ~41 млн», любому классу до Catacombs 15 — Aspect of the End, лучнику «Juju Shortbow / Last Breath», танку — ничего, магу после F7 — Necron's Blade без свитков.
- catalog/sources/hypixel: `dungeon.conversion` — цена превращения у Malik (`dungeon_item_conversion_cost`, 159 вещей). Раньше она терялась: бралась только вместе с `dungeon_item`, а вместе в данных они не бывают. catalog/gear: `dungeonConversion`, `conversionOf` (сет или вещь: Essence, сумма, нужный Catacombs), `dungeonReqKind` — вещь для Dungeons сразу, после Malik или только старые копии (Revenant и Reaper Falchion, Reaper Scythe, Halberd of the Shredded с 0.23.4 не превращают).
- catalog/data/feature-facts `buffs.DUNGEON_ITEM` + catalog/buffs `cataItemBonus`: бонус статов Dungeon item по уровню Catacombs (10–485%), +10% за звезду, +5% за Master Star в Master Mode, у обычной вещи +2%; `noCata` и `noStars` — статы, которые не растут (Vitality, Health Regen — ни от чего; Mending, Magic Find — только от звёзд). essence-facts `bazaarCata` + catalog/essence `essenceBuyCata`: Essence на Bazaar покупают с Catacombs 20 (кроме Forest и Fossil). npc-facts: Malik разбирает вещи на Essence (Salvage). catalog/piece-bonus `inDungeons`: +80 Mending и Vitality у Mender Crown и такие же прибавки «while in Dungeons».
- catalog/price `npcTrade`: вещь у NPC за монеты и свою или купленную вещь, цепочкой (Ophelia: Cleaver → Super → Hyper → Giant Cleaver за 5,9 млн, на аукционе 6,5); `priceCard` — `own`: своя основа в рецепте в себестоимость не входит. progress-facts: убраны две строки руками (Livid Dagger ← F5, Giant's Sword ← F6) — то же требование уже есть в данных Hypixel.
- advisor gear: оружие Dungeons — одна лестница на игрока (`weaponRoute`: лучнику, магу и берсерку своя, танку, хилеру и без класса — та, по которой он прошёл дальше), с первого забега, а не с Catacombs 15. Цель — самая сильная вещь, которую уже можно взять и купить на свои деньги; способ — самый дешёвый из аукциона, крафта и NPC (`weaponDeal`); дальше названа следующая с ценой. Hyperion без свитков — просто меч с Intelligence, поэтому цена шага — вместе с ними (~985 млн, а не 493). Старое оружие не велят продавать, если из него крафтят следующее (Flower of Truth → Bouquet of Lies) или оно ещё нужно (`keep`). Без рынка шаг говорит, где вещь лежит и сколько это часов (`farmPath` — та же проверка `itemPath`, что в плане): Hyperion у Ironman — долгая цель, а не «сейчас».
- advisor gear `ladderGoal`, `ladderTarget`: у кого вещи этого вида ещё нет, тому сначала то, на что деньги уже есть, а цель — «Дальше»: новичку с 200 тыс. Hardened Diamond Armor крафтом (~31 тыс.), а не «начни с Strong Dragon ~2,7 млн»; рыбаку Magma Rod, а не Inferno Rod.
- advisor gear `tierSet`, plan/feasible `setPick`: у ступени из нескольких равных сетов (Mineral / Glacite, Strong / Unstable / Young Dragon, Abyssal / Shark Scale) берётся самый дешёвый из тех, что уже можно надеть, и шаг называет именно его. Было «Mineral / Glacite Armor ~45 тыс.», а это цена Glacite: Mineral стоит 3,9 млн.
- advisor combat, `firstWeaponLine`: первый вход в Dungeons называет меч — Super Cleaver у Ophelia (~88 тыс., требований нет). plan/view: оружие класса, которое можно взять сейчас, в «Пути» стоит перед этажом и уровнем Catacombs, для которых оно нужно.
- catalog/data/boss-collections `rewards`, catalog/piece-bonus `bossCollectionSources`: новый вид способа `boss_collection` — 31 награда коллекций боссов F1–F7 (Bonzo's Staff, Spirit Shortbow и Livid Dagger за 150 побед, Last Breath за 500), наверняка и один раз (вики Module:Collection/Data). Их знают вики, подсказка «где взять» и проверка «по силам» (plan/feasible: сколько побед осталось — `bossWins` в parse/boss-kills, общий с шлемами этажей в гайде). Этап вещи по ним не считается: награда одноразовая.
- lib/npc-shop `obtainHint`: вещи из сундуков Dungeons — с этажом, шансом за забег и ценой сундука из справочника («в сундуке Bedrock Chest на F5: шанс 1,05% за забег, сундук стоит 7 млн монет») вместо «выпадает с Livid»; умеет сет целиком (список частей); в рецепте до 5 материалов вместо 3. catalog/obtain-index: этаж сундука (`where`).
- advisor gear `dungeonizeRules` — шаг «Преврати в Dungeon item»: обычные броня и оружие, с которыми игрок уже ходит в Dungeons, — за сколько Essence, что это даст на его Catacombs и где взять Essence, если Bazaar ещё закрыт (разбор вещей у Malik, `essenceBill`). К покупке такой вещи — та же строка (`malikLines`) и общая сумма: «Цена сейчас ~1,71 млн, с превращением у Malik ~2,7 млн». Вещь, которую советы тут же велят сменить, превращать не советуют (`plainDungeonGear`).
- Своя Essence из цены вычтена: «205 Dragon Essence (докупить 145: ~787,8 тыс.)», без рынка — «(есть 40)»; двум вещам она дважды не засчитывается. То же одной строкой — в шагах этажей и Catacombs (`malikFirst`): в «Пути» шага про Malik нет.
- catalog/data/armor-facts `accessoryPower` — с каким Accessory Power гайды вики советуют идти на этаж (F1–F3 300, F5–F6 550, F7 700, M3 950, M5 1200, M7 1500) и брать оружие (Juju Shortbow 450, Terminator 1000). Числа этажей раньше лежали в calc/power. Шаг «Пройди F…» и покупка лука говорят, если у игрока меньше.
- plan/feasible, plan/view: суммы печатает общий `fmtCoins` — «12,5 млн», а не «12.5 млн»; в английской версии «8.75M», а не «8.75 M».
- advisor/lib/util `ctx.buy` — цена покупки сразу (Instant Buy) для материалов; index: `npc` у шага — цена монетами NPC, у профиля без рынка она остаётся.
- analysis/item-upgrades, wiki/upgrades: до Catacombs 20 звёзды не оцениваются в монетах (Essence не купить); новый шаг «Превратить в Dungeon item» — прибавка к статам на уровне игрока. wiki/item, catalog/fact: «Только в Dungeons» и «только как Dungeon item, после превращения у Malik» — разные подписи.
- plan: цели оружия — по требованиям каждой вещи (`weaponGoals`) и по пути класса (`weaponSkips`); на странице — чем вещь лучше, а не «следующий тир: …»; «Откроет на …» называет сначала снаряжение и считает условие самого шага выполненным; у вещи, которую превращает Malik, — строка с ценой и уровнем в «Как» (`howSteps`; поле `note`, где раньше было «в Dungeons нужен Catacombs N», страница не показывает); время покупки сета — по всем частям, а не по шлему; Entrance считается пройденным, если пройден этаж выше.
- guides: Dungeons — у классов оружие по лестницам, цена превращения у Malik и шаг «оружие» по силам игрока (`weaponNext`), Combat — цепочка оружия из справочника (таблица `RECIPES` и своя `craftCost` убраны), шлемы по патчу 10.06.2026: хилеру Mender Fedora (F3) → Mender Crown (F6) — с 5 звёздами Mending 120 и Vitality 80, танку Reaper Mask (90 и 60) только после превращения (Catacombs 24, 500 Undead Essence), до него — шлем своего сета. glossary: Dungeon item, Master Star, Essence, Dungeon Hub.
- market/my-items: «лежит без дела» смотрит оружие своего класса.
- catalog/nodes/progress: `FLOOR_REQ` и `MASTER_REQ` (Catacombs и прошлый этаж для входа) переехали из советов в справочник — гайд Combat брал их из advisor, и импорт замыкался в круг.
- По второй независимой проверке глазами игрока (calc-audit-1224/review-134.md):
  - catalog/data/gear-ladders `witherScrolls`, catalog/gear `WITHER_SCROLLS`, `scrollsFor`: свитки, без которых Hyperion, Astraea, Scylla и Valkyrie не атакуют, — один список для советов и прокачки вещей; их цена — в цене меча («Hyperion ~985 млн вместе со свитками»), свитки на своём Necron's Blade засчитаны.
  - advisor gear `weaponExtras`: «Пока копишь: …» и «Другой путь: …» — вещь, которая войдёт в следующую (Flower of Truth → Bouquet of Lies), или ступень ниже, если она не отодвинет цель; `ownPartGoal` — у кого материал следующей ступени уже есть, копит сразу на неё. Готовая броня по карману, но крафт дешевле — названы обе цены.
  - advisor gear `replacedSets`, `nextSoon`: в сет и меч, на смену которым деньги уже есть или почти есть (не хватает меньше пятой части), не вкладываемся: ни улучшения, ни превращение у Malik.
  - lib/npc-shop `obtainHint`: материалы — на весь сет («Enchanted Diamond ×24», было ×5 на шлем). plan/feasible `itemPath`: забеги и убийства — на нужное число штук («в среднем около 123 забегов на 3 шт.» Spirit Wing, было 41). catalog/obtain-index `chestRank`: Bedrock Chest — «на S+», Obsidian — «на S и выше» (вики Dungeon_Reward_Chest).
  - advisor combat: «Качай Catacombs до 30» — «нужно для M4», пока M3 не пройден, и ниже остальных шагов: один уровень этаж не откроет. `malikFirst` — «Когда хватит Essence, преврати…», если её пока не купить.
  - plan/view: оружие и броня класса по карману — раньше следующего этажа; причина шага — только про цель, которая ещё впереди; Aspect of the End не предлагается тому, кто уже ходит в Dungeons.
  - guides/dungeons: «Что делать дальше» — шаг Malik и Accessory Power перед этажом; «быстрее всего» — самый высокий пройденный этаж, а не открытый (S+ на этаже, где ещё не был, — плохой совет); у вещи с двумя условиями названы оба (Spirit Mask: Catacombs 15 и победа на M4). guides/gathering-util `howToGet`: вещи из сундуков Dungeons — по справочнику (Balloon Snake 7,7%, у NEU 3,774%).
  - stash/essence-info: где брать Essence — Dragon в Draconic Altar (драконья броня, Aspect of the Dragons) и у Malik (Ender Monocle, End Stone Bow…); звёзды Shadow Assassin, Livid Dagger и вещей Bonzo — за Wither Essence, а не Undead (данные Hypixel). Hyper Cleaver — «примерно втрое сильнее Super Cleaver».
- По третьей независимой проверке глазами игрока (calc-audit-1224/review-136.md):
  - advisor gear, броня по частям (`armorSlots`, `rankSlots`, `needIds`, `setNeeds`): ступень брони — по слотам, а не «есть три части сета». Цена и список — только за недостающие части («добери Shadow Assassin Helmet и Chestplate»), подходящие остаются; Diamond Necron Head, две части Necron's и Maxor's Boots закрывают последнюю ступень (вики Berserk Guide: «Most people only use 3/4 or 2/4 pieces»); вещь, которую вики советует вместо части сета (Reaper Mask танку, Wither Goggles магу), не меняется. Цена цели в «Пути» (`setCost`) — та же.
  - advisor gear, обычная Wither Armor — заготовка: Necron's и Goldor's крафтят из неё за 8 Giant Fragment на часть, поэтому своя Wither входит в крафт, цена — только фрагменты (танку Goldor's ~1,7 млн вместо 22 на аукционе), и продавать её шаг не велит. Раньше она считалась самим Necron's.
  - catalog/data/armor-facts `parts`, `armorAlt`, `armorSame`, `bossHeads`, `classStats`, `clearWith`: отдельные части классов, равные сеты и сет для зачистки — справочник; `CLASS_PARTS` гайда Dungeons читается оттуда.
  - advisor gear `offPathMelee`: свой меч не из списка класса (Felthorn Reaper, Fel Sword, Atomsplit Katana) сравнивается со ступенями по удару в Dungeons: совет больше не меняет его на меч слабее, а новая ступень подписана «В Dungeons бьёт сильнее, чем …».
  - advisor gear `openAbove`, `tierClosed`; catalog/data/feature-facts `modeAccess.island` — `own` (материалы, которые Stranded растит и копает у себя: вики Stranded/Collections), `slayers` (боссов бьют на своём острове): на Stranded лестницы не ведут к сетам дракона и Divan's Armor, до которых режим не пускает.
  - plan/view: первая броня и первый меч, на которые деньги уже есть, — первыми в направлении, дешёвое раньше (новичку с 200 тыс. — Hardened Diamond Armor за ~31 тыс., а не меч, на который копить); сет дракона новичку с деньгами и Combat 16 виден, хотя по этапу он «Середина игры».
  - guides/dungeons: «Catacombs 9 → 14: откроет F5» — до победы на F7 обычный этаж, а не «откроет M1», и «ещё нужна победа на F4»; advisor combat: «лучший опыт» — на самом высоком пройденном этаже M3+, а не на открытом, на который соседний шаг говорит «рано»; уровни Catacombs без повтора этажа.
  - guides/equipment, catalog/data/equipment-ladders `stats`: шаг Equipment для Dungeons — сначала вещь с главными статами роли (берсерку Adaptive Belt или Shadow Assassin Cloak, а не Balloon Snake); у Starred-версий — числа и рецепт вместо «звёзды за фрагменты босса».
  - guides/dungeon-view «Полезные вещи»: цена в валюте NPC из справочника (Spring Boots — 150 Bingo Points у Bingo, на аукционе ~420 млн; Infinileap — 25 000 Wither Essence у Malik); analysis/obtain: имена валют (Bingo Points, Carnival Token…) — из справочника.
  - gear-ladders `tipUntil`: магу «до F4 играй за Berserk» — только до F4. lib/npc-shop: требование рецепта — по-русски. Убран третий `fmtCoins` (i18n/ru.js): 999 960 печатался как «1 000 тыс.».
- По четвёртой независимой проверке глазами игрока (calc-audit-1224/review-136-2.md):
  - catalog/data/feature-facts `modeAccess.island.mobs`: 30 мобов обычных островов, которые живут и на острове Stranded (вики Stranded/Mobs; блок общий с core#334). catalog/modes `shutBy`: из-за какого материала вещь в режиме не добыть — до дна рецепта (Vorpal Katana ← Refined Mithril из Forge, Diver's Armor ← Snorkeling Armor у Nemo): «Путь» и лестницы такую вещь не предлагают, `itemPath` называет материал. Glacite Armor на Stranded — с Ice Walker, Sorrow Armor (72 Sorrow по 0,4%) — после неё (`oddsTier`).
  - advisor gear `lastPiece`: слабая четвёртая часть сета названа с ценой и приростом («добери Necromancer Lord Helmet: Health +110, Defense +50») — когда она заметно сильнее и на неё уходит не больше пятой части денег. Обычная Reaper Mask до Catacombs 24 место шлема сета не занимает (`readyIn`), но и продавать её нельзя.
  - guides/dungeons: шаг брони — тот же, что в «Что делать» (`armorNext`), вместо своего «Броня Wither для класса». Часть Wither чужого класса не «замени», а «переделай»: звёзды, reforge и чары остаются (armor-facts `witherSwap`, вики Wither Armor). Магу, который пока берёт Wise Dragon Armor, свою обычную Wither продавать не велят — из неё потом крафтят Storm's.
  - advisor gear `craftCollection`: рецепт ждёт коллекцию, а её растит только своя добыча. Aspect of the End без Ender Pearl VIII (25 000) — купить за ~400 тыс., а не «скрафтить за ~312»; Hardened Diamond Armor — крафт и без Diamond V: 2 500 алмазов меньше, чем уйдёт на сет.
  - plan/state: собранная коллекция в «Пути» не засчитывалась никогда — пороги тиров страница плана не передаёт; теперь они из ресурса Hypixel (collections `tiersOf`). От коллекций зависят 20 целей.
  - plan/view: подпись времени и «купить / добыть» — по способу шага: купить готовое — «минуты», накопать самому — «часы», десятки тысяч штук сырья — «дни». Hardened Diamond Armor первая и у того, у кого денег нет совсем: её копают.
  - advisor gear `tierSpawn`: без рынка после Hardened Diamond — сет любого из трёх драконов (по 16% призывов), а не сразу Superior (4%).
  - guides/equipment: танку и хилеру — сначала Adaptive Belt, а Balloon Snake с пометкой «на время: дальше Bone Necklace» (вики, Tank и Healer Guide); своя вещь из сундука — раньше покупок.
  - catalog/data/gear-ladders, лавовая рыбалка: без «в Crimson Isle» — на Stranded лава своя.
- Тесты: class-weapons, dungeonize, first-gear, newbie-path, armor-parts, own-sword, stranded-gear, stranded-access, coll-tier, dungeon-guide, equipment; test/fixtures/plan-catalog — вещи и источники для них.

## 0.5.135
- catalog/data/stage-facts: 325 фактов по вики (сверено 24.12.2026, ключ `$comment-1224`): `admin` 26 (Admin Rank Items, Emperor Head; ENCHANTED_BOOK — общая запись Hypixel для всех книг), `unreleased` 201 (Exclusive Items; Vanguard, Luck Booster, Legendary и Epic Skill Boost — не добываются), `legacy` 33 (категория Legacy items), `limited` 39 (Raffle of the Century, City Projects, награда тестировщикам Alpha), `bingo` 3; способ добычи у 23 вещей: Green Bandana, Celestial Timecharm, Dead Man's Chestplate, Frozen Spider, Sirius Book, The Soup, шесть Bait из коробок по 160 шт., свитки Golemforge и Deep Caverns (повторно у Rusty), Pufferfish Hat, High Class Archfiend Helmet, Blobfish Hat, пять Fragment боссов Slayer (Fragment Extract), Flora Shard.
- Устаревшие факты: убран `/^MAGMA_CUBE;[0-2]$/` «legacy» (с 0.28 Magma Cube Pet падает Common с Magma Cube Boss, остальные редкости поднимает Kat); `CLOVER_HELMET` — `legacy` вместо Shen's Auction (с 0.28 выключен и разделён на High Class Archfiend Helmet, Four-leaf Clover и Clover Crown Skin). Blobfish Hat — mid: посетитель Odger открывается разговором с Odger на Crimson Isle (вики Garden Visitors/List).
- catalog/build `PORTAL_SCROLL`: порталы Golemforge, Deep Caverns, Restless Cave, Soul Cave и Spirit Cave — тоже через Portalizer (вики Portals).
- guides/catalog-kit `stagesView`: STARRED_X (Fragged) не второй юнит, если X в списке и сам попадает в путь (есть этап, вид подходит), — без повторов комплектов в гайдах Slayer, без ложного «(комплект)» у одиночной вещи с Fragged-версией (Warden Helmet, Reaper Mask) и без этапа по недостроенной Fragged-версии (Vengeful Monarch Necklace).
- Сборка до/после на одних данных: пробелов 16 → 1 (NETHER_STAR), причин «по правилу» 456 → 143, «этап по редкости» 21 → 0; контрольные профили: 0 невозможных советов, 0 циклов.
- test/catalog «вики: дроп моба…»: вымышленная вещь вместо Watcher Eye (Exclusive Item, этапа нет).

## 0.5.134
- catalog/watch-diff `groupKey`: добавленное или убранное целиком сравнивается по тексту (без чисел). На сайте 25.12 «добавлено «Stats added when shot!»» у 4 стрел и «Works while in Accessory Bag!» у 14 аксессуаров были одной группой: у поля, добавленного целиком, путь пустой, и в отпечаток попадала только операция.
- catalog/sources/neu `loreBlocks`, catalog/watch-diff `SERVICE_LINE`, `SOULBOUND_MARK`: пометка «* Soulbound *» / «* Co-op Soulbound *» — служебная строка, а не описание (флаг `soulbound` карточки не меняется). Она была в `effects` у 438 вещей, у 105 — в одном абзаце с текстом («* Soulbound * Works while in Accessory Bag!» у Survivor Cube); при сравнении сборок её удаление — косметика, и внутри абзаца, поэтому все 438 правок войдут сами.

## 0.5.133
- lib/npc-shop `obtainHint`/`npcCoinOffer`, analysis/roadmap, state: «где взять» знает режим профиля — на Stranded NPC закрытых островов отпадают, кроме зовущихся через SkyBlock Menu → Island NPCs (условие из справочника, npc-facts `strandedMenu`, catalog/modes `npcMenu`); дроп — только с мобов своего острова, обмен — у Villager своего острова, Forge закрыт; всё закрыто — «в режиме Stranded не добыть».
- catalog/data/feature-facts `modeAccess.island.skillHowto` + catalog/modes `modeSkillHowto`: как качать скиллы на Stranded — по вики (Stranded, Stranded/Mobs, Stranded/NPCs, Stranded/Collections, Stranded_Treecapitator): генератор булыжника, Obsidian — ведро лавы на воду даёт один блок (Breaking Power 4, вёдра в /trades), саженцы — обмен с Foraging 2–10, Zealot с Combat 16; Hunting на Stranded не проверен — шага нет. advisor skills: своя копия `SKILL_HOWTO_STRANDED` убрана; рубежи «откроет» (Catacombs, Crimson Isle, Dwarven Mines) — только если режим туда пускает; Taming — «кап у George» без «до 60».
- catalog/modes `sourcesFor`: без рынка способ Kat открыт, только если в режиме добывается сам питомец редкостью ниже (Spirit на Stranded: Epic — только из Dungeons, значит и Legendary не получить); `modeAccess.zones` — мобы Griffin Burrows только в Mythological Ritual (у Stranded мэров нет).
- analysis/pet-score `tamingCapPlan`, advisor economy, guides/taming: кап Taming на Stranded — George через Island NPCs, питомцы, которых режим не даёт добыть, помечены и не считаются (кап 50 → 57, не → 60); несуществующие редкости (Rift Ferret только Epic) не считаются открытыми.
- advisor economy «Предмет активному питомцу»: конкретный Growth Boost скилла питомца по таблице гайда Taming (`growthBoostFor`, `petItemFor`) — у Zog за 1 000 монет (на Stranded — через Island NPCs), а не All Skills Exp Boost по цене аукциона; на аукционе дешевле — названы оба способа; питомцу на максимуме — предмет под занятие или шага нет.
- guides/taming: Rare Farming Growth Boost — SkyMart за 100 Brass (справочник, вики SkyMart; было «100 Copper», до 0.28).
- plan/feasible и plan/view «Дальше»: ветка цели по `branchOf` (зоны Rift и Timecharm на Stranded закрыты), блокер и цель — только там, куда режим пускает.
- catalog/data/gear-ladders, catalog/sources/wiki: сет Garden — Tater Armor (имя со шлема MELON_HELMET), было «Melon Armor».
- По независимой проверке глазами игрока (advice-audit-1224/part4/review-part4.md):
  - catalog/data/feature-facts `modeAccess.island.villagerTrades` + catalog/build `applyVillagerTrades`: обмены у жителей Stranded — 59 строк вики Stranded/Trades/With_Emeralds (цена и уровень жителя, пороги 50/450/1 500/3 000 Emerald); обмен, которого нет в NEU (Recombobulator 3000, Pocket Black Hole…), добавляется; Wither Artifact — 375 Enchanted Emerald (NEU: 312). Не взяты: Winter Rod и Bottle of Jyrre (вики противоречит себе), Parrot, Turtle и Jellyfish Pet (редкость в вики и NEU разная). lib/npc-shop: «нужен житель N-го уровня».
  - catalog/build: способ одного режима (обмен у жителя Stranded, `modes`) не прячет способ обычной игры — факт «где взять» (stage-facts) и причина «нет способа» считаются по способам без `modes`: Flower Minion I снова «Dark Auction» для обычного профиля, Jellyfish, Parrot и Turtle Epic — тоже (раньше их прятал обмен NEU), Pig Mask и Happy Mask получают причину limited.
  - plan/view `acquireOf`: «как получить» цели — по режиму профиля (`sourcesFor`, `placeClosed`): на Stranded Starter Lava Rod — «Odger: SkyBlock Menu → Island NPCs (условие: Fishing 20)», а не Crimson Isle; моб без имени строку «Дроп:» не даёт.
  - advisor: Blaze Slayer на Stranded не прячется (`STRANDED_AWAY`) — Inferno Demonlord T1–T2 бьют на своём острове (вики Stranded/Collections, Chili Pepper; Maddox — Stranded/NPCs); квест T1 — «бой на своём острове». Frost Wisp для капа Taming поэтому остаётся добываемым.
  - catalog/data/feature-facts `modeAccess.obtainText`: «Crystal Hollows» — Prehistoric Egg (Armadillo), Gemstone Crystals, Scatha in a Bottle, Unripe Jerryseed на Stranded не добыть (вики Prehistoric_Egg, Stranded). advisor extras `petScoreRules`: без рынка Pet Score советует только питомцев, которых в режиме можно добыть.
  - advisor gear `ladderTarget`: без рынка ступень, которую крафтят из прошлой (`tierReachable` по рецептам справочника), не перескакивается — Tater Armor раньше Cropie Armor (Cropie падает только в Tater Armor), Voidwalker Katana раньше Atomsplit; в why — «Дальше по цепочке крафтов — до …». gear-ladders: note Tater Armor по вики (Tater_Armor).
  - advisor skills: «упрёшься в кап Taming» — только когда цель шага равна капу и его ещё можно поднять.
  - market: «Hunting: осколки на Bazaar» и «Осколки с мобов и боссов» — `marketOnly`; Zealot на Stranded закрыт со своей причиной (`MODE_WHY`: свои Zealot на острове с Combat 16, вики Stranded/Mobs; доход с них не посчитан).
- По проверке треда сложных расчётов:
  - advisor gear `tierReachable`, `reachableVariant`: цепочка без рынка учитывает и Forge; ступень берётся сразу, только если хоть один её вариант делается без вещей нижних ступеней или из своих (все способы вещи по справочнику), и шаг называет этот вариант. Ironman с HotM 7 без бура: «начни с Titanium Drill DR-X355… до Divan's Drill», а не сразу Divan's Drill (Topaz Drill KGR-12 куют из Gemstone Drill LT-522, DR-X355 — с нуля). С Sponge Armor на руках Shark Scale Armor (её крафтят из Sponge) берётся сразу; если крафт съедает свою вещь, строки «старое можно продать» нет.
  - advisor economy «Предмет активному питомцу»: растёт ли питомец — по `isMax` гайда Taming (Golden, Jade и Rose Dragon — до 200 уровня, вики Golden Dragon Pet), а не по уровню, обрезанному сотней: Golden Dragon на 125 уровне получает Growth Boost, как в гайде, а не «уже на максимуме».

## 0.5.132
- analysis/item-upgrades: Master Stars без победы на F7 закрыты («действует только в Master Mode»; вики Master Star, справочник progress-facts `floor:M1`), в том числе на вещи с уже стоящей ➊; замок — только при известных этажах игрока; на Stranded шагов Master Star нет (вики Stranded: данжей нет). Шаг «Атрибут → 10 объединением» убран (вики Attributes: на вещах до 0.23, теперь осколки Hunting Box).
- wiki/upgrades: «Улучшить и применить» берёт этажи и режим профиля игрока — у игрока с F7/M7 мастер-звёзды не закрыты.
- guides/dungeons: «быстрее всего качать Catacombs» — самый высокий открытый этаж (`FLOOR_CATA` и победа на предыдущем, у F1 — на Entrance; не открыто ничего — Entrance); «Броня Wither для класса» — только после победы на F7 (требование вещей `floor:F7`); «Добери данж-предметы» — сначала то, что уже можно носить (требования вещей, calc/item-access), потом дешёвое, у вещи с вариантом — дешёвый (Spirit Leap); «25% опыта невыбранного класса» заменено формулировкой вики Dungeoneering (понемногу и только от сокомандников), так же в guides/glossary.
- guides/combat/data: подсказка Spirit Mask — носить после победы на M4 (NEU, данные Hypixel). «Классы»: шлем танка — Reaper Mask (вики Reaper_Mask: с 10.06.2026 Vitality и Mending в обычных статах, со звёздами сильнее Mender Crown), было «устарел»; магу Necromancer Lord — только ради живучести (вики Right-Click Mage Guide).
- plan/ladders `classGoals`, plan/state `classSet`, plan/view: «Путь» — броня для данжей тоже по пути класса (armor-facts `classes`): ступени помечены классами, которым они по пути (`classes`), сеты класса без своей ступени — свои цели (`classOnly`: магу Wise Dragon и Storm's, танку Old Dragon, Necromancer Lord и Goldor's); Superior Dragon — только игроку без класса (ни в одном пути класса его нет; вики Tutorial: Berserk Guide — обычно не стоит своих денег); «зачем» и «Откроет» без ступеней чужого класса. test/fixtures/plan-catalog: + Storm's, Necromancer Lord и Goldor's Armor (справочник 20261224).
- advisor gear: «Броня для данжей» — по пути класса из справочника (armor-facts `classes`, вики Tutorial: <класс> Guide): ступень берёт сет класса по этажу, с которого его носят (магу Wise Dragon до F7 и Storm's — своего сета на F5–F6 у мага нет, Necromancer Lord даёт живучесть, но не урон; танку Old Dragon → Necromancer Lord → Goldor's; лучнику Unstable Dragon, Berserk и Healer — Strong Dragon); прежний сет ступени засчитывается, только если по главному стату класса не хуже (`classes.compare`: магу Intelligence, танку EHP из Health и Defense), иначе шаг «Shadow Assassin → Wise Dragon» с числами справочника; ступень Wither — под именем, вещами и ценой сета класса; этаж сета — из требований вещи. Карта прогрессии, «Первая броня» и доводка брони видят ту же лестницу. advisor combat «Подтяни отстающие классы»: этажи — те, что игрок уже проходит.
- catalog/sources/hypixel `reqOf`: Master Mode из `dungeon_type: MASTER_CATACOMBS` (Spirit Mask — M4, Dark Claymore — M7), было «Floor IV»/«Floor VII». catalog/data/progress-facts: уровни M4–M7 сверены (вики Catacombs/Floors: 30/32/34/36).
- guides/reforges: Blacksmith — 500 монет за попытку, с Mining V (вики Reforging, Blacksmith); «первая за 10 Coal» было до 0.28; при Mining ниже V шаг — сам Mining.
- advisor gear, по независимой проверке глазами игрока (advice-audit-1224/part4/review-part4.md): сеты не с пути мага и танка (`swaps`) сравниваются главным статом класса и засчитываются за самую высокую ступень, которой не уступают — танку Shadow Assassin и Superior Dragon за Old Dragon (EHP ≈3 160 и 3 150 против 2 700; было «Shadow Assassin → Old Dragon»), магу Necromancer Lord — «→ Wise Dragon» с Intelligence 45 против 350 (было «начни с»); без статов в справочнике сет не засчитывается. Цель — самая высокая ступень, доступная и по карману (`ladderTarget`), с припиской «Дальше — X (~цена), когда хватит денег». Танку сет зачистки «оставь для зачистки», а не «продай» (armor-facts `classes.tank.bossOnly`, вики Tutorial: Tank Guide). Ступень Wither без класса — по цене Necron's (`buy: POWER_WITHER`), было — Goldor's. «Первая боевая броня» — первый сет пути класса (магу Wise Dragon, танку Old Dragon, лучнику Unstable Dragon) вместо Superior Dragon; Superior Dragon — с Combat 20 (было 16; требование вещи Hypixel). На сет, который класс меняет (`replacedSets`: Shadow Assassin у мага), нет звёзд, гемов и reforge.
- plan/view: ступени первой брони и брони для данжей ниже цели советов не показываются (`armorSkips`) — танку на F6 сразу Necromancer Lord, лучнику Shadow Assassin; plan/ladders `classGoals`: класс помечает только ступень со своей вехой (лучнику — своя цель Unstable Dragon, а не «Strong / Unstable / Young» с ценой Strong).
- guides/combat/data: подсказка мага — Shadow Goggles после F3, с F6 Wither Goggles и к Wise Dragon, и к Storm's (требования вещей Hypixel, вики Right-Click Mage Guide).

## 0.5.131
- Kuudra Key у Emissary — одна таблица вместо трёх (catalog/data/armor-facts → `kuudra`): 2/4/16/40/80 вещей (0.20.9, вики Barbarian/Mage Emissary, NEU), было 2/6/20/60/120; `emissary` — вещь фракции (Enchanted Red Sand или Enchanted Mycelium), `emissaryDiscount` — 5/10/15/20% с 1 000/3 000/7 000/12 000 репутации. Читают catalog/armor `kuudraKeyOffer`, `KUUDRA_KEY_SHOP` (источники справочника в build.js), Заработок `kuudraKeyCost(ctx, tier, m)`, гайды Kuudra и Crimson Isle, советы. Убраны `KUUDRA_KEY_COST`, methods-crimson `keyCost`, цены в crimson-data `KUUDRA_KEYS` и ключи в shop-facts.
- guides/kuudra `keysView`: ключ открыт по репутации со своей фракцией (вики Mage_Emissary), а не с любой.
- market/drop-income `paidChest`: лут платного сундука Kuudra виден до оплаты (вики Kismet_Feather, Vesuvius), поэтому ключ вычитается только у сундуков, где лут дороже него; `mergeDrops` — вещь из двух слотов одной строкой и с одним потолком спроса. Так считают Заработок `kuudraValue` (новое поле `open`) и гайд `kuudraMoneyView` (Essence бесплатного сундука — отдельной строкой). Раньше ключ вычитался с каждого захода, и Burning с Fiery выходили в минус.
- market/loot-view `dungeonLoot` (все виды сундуков, цена сундука, Essence), market/drop-income `bestChest`, `sellHour`, methods/combat `floorValue`: из сундуков этажа забирают один (вики Dungeon_Reward_Chest), поэтому в каждом заходе считаем самый выгодный, второй за Dungeon Chest Key — если он окупает и ключ. Раньше брался сундук одного вида, и F5, M1, M2 были занижены. Когда рынок полон, выбор решается заново: Bonzo Shard и Scarf Shard лежат в каждом Emerald и Obsidian Chest M1 и M2, а рынок у одного игрока столько не купит. Гайд Dungeons (`dungeon-view`) и гайд Kuudra берут те же функции и цены, свои формулы гайда убраны.
- catalog/sources/wiki: `orElse` — в сундуке всегда одна из двух вещей (Apex или Power Dragon Shard на M7); Kuudra Teeth на Infernal лежат всегда и ещё выпадают во втором слоте; drop-facts действуют и на `kuudra_chest` (Kuudra Mandible — `reqItem` Kuudra Follower Relic, без неё не в доходе).
- catalog/ids `shardProduct` и id-aliases: товар Bazaar у Attribute Shard (у 17 мобов он зовётся по-старому, вики — поле id на страницах осколков). Заработок и сундуки данжей в гайде видят цену осколков, раньше её не было ни у одного.
- Kuudra в Заработке: Basic «готов» после первой победы (к нему приводит Elle), Hot — после основного квеста; тексты без ключа в минус за проваленный заход и без атрибутов на броне.
- pet-facts KUUDRA, guides/pets, plan/pets: Kuudra Pet — Kat не поднимает (`kat: false` в note), `onlyOwned` не становится целью плана; stage-facts `KUUDRA;3/4` — часы по очкам коллекции.
- advisor combat: Kuudra Key — как добыть по вики; Entrance в одиночку — только с Saul's Recommendation; «отстающие классы» без выбранного; Blaze — «возьми кинжалы» не советуется, если они уже есть; Slayer — открытый тир выше при «нет оружия».
- advisor skills на Stranded: как качать Combat и Fishing — без Kuudra, Dojo, Crimson Isle.
- advisor gear `equipmentRules`: пустые слоты — Arachne's Equipment без требований, Ender с Combat 12 (откуда и с каким шансом — из справочника), Molten с Combat 22 при рынке, на Stranded — свой Enderman; feature-facts `obtainText`: Ender Nodes — The End.
- slayer-facts `damage.*.t5`: своя подсказка к T5 у Zombie, Spider и Wolf. Dojo: пояс — за сумму очков, S во всех испытаниях не нужен (вики Dojo), «−N%» — получаемый урон. Репутация Kuudra — про деньги только с доходом из Заработка. Kuudra Basic — в конце сюжета фракции, тиры — у Crag (вики).
- catalog/ids `shardCard`: имя осколка у переименованных мобов (SHARD_BURNINGSOUL — Inferno Demonlord Shard и ещё пять); дубль `SHARD_ALIASES` из items-ru убран.
- i18n/msg `ru`: сокращение в конце предложения («тыс.», «шт.») — с одной точкой.
- market: Inferno-миньоны — Blaze Slayer 3 с рынком мягкое требование; без своих миньонов считаем тир I на свои слоты (`playerMinionSlots`), в старте крафт и топливо (способ может вернуть свой `kit` и `startUnknown`); ускорение топлива 11/16/21× (вики Inferno_Minion#Bugs), спрос — через `dropIncome`, при близкой прибыли топливо дешевле; какого Minion Storage хватит на сутки — по лору предметов.
- advisor dungeons: опыт классов по вики, на Bingo группа не нужна; репутация у каждой фракции своя (вики Factions).
- plan route: Hot открывают победа на Basic, основной квест Crimson Isle и 1 000 репутации (вики Kuudra).
- market: Slayer, Dungeons и Kuudra — `marketOnly` (Ironman, Stranded, Bingo): лут продают только на рынке, а по ценам NPC выходил минус; карточки сундуков (`chests` в состоянии) без рынка тоже нет.
- market/drop-income `chestReasons` — ради чего открывать сундук, одна на карточку «Сундуки: открывать или нет» и гайд Dungeons; `bestChest`: `by.reroll` — прибавка Kismet Feather сверх обязательного лута, `by.alone` убран. `dungeonChests.worth` — вещи сундука `main`; в плитках гайда — доля сундука в доходе захода. В разбивке дохода Dungeons прибавка RNG-метра — в строке его предмета, сумма строк равна доходу в час.
- guides/hunting-data: осколок Inferno Demonlord (Burningsoul) падает только с босса, ловушки Smoldering Tomb — Cinderbat, Matriarch's Lair — Hellwisp (вики Changelog 30.04.2026, то же в справочнике). guides/crimson: первый бой — Kuudra Basic, одной репутации тирам мало. slayer-facts: «Boom!» у Zombie T5.

## 0.5.130
- parse/profile: `dungeons.floors`, `masterFloors` без ключа `total` — забеги (Сравнение, гайд Dungeons, снимки истории) считались дважды; history `fixRuns` делит старые точки `floors` (без `fv: 2`) пополам при загрузке.
- wiki/ways `placeOfIsland`: имя острова из lib/live-status `ISLANDS`, а не из цели плана («Первый Ender Dragon» — The End, «Glacite Tunnels» — Glacite Mineshafts). `ISLANDS`: Torrhus Canyon, Kuudra's Hollow.
- market/crops: названия культур по-английски (`name` вместо `ru`).
- i18n: точка после «тыс.», «млн …» не удваивается (`joinDot`); числа без русских слов в английской версии — «0.32%», «11,111 coins».
- Шансы NEU с запятой (`chanceRu` — одна функция в catalog/obtain-index); Skill Average, уровень классов, множители — с запятой.
- market/methods/mining: понятный текст, когда ключа трупа нет в продаже. Переводы к правкам web (множественные числа, Сравнение, «Новый год (1 января)»).

## 0.5.129
- catalog/watch-diff `movedOps`, `annotate(list, { cardOf })`: убранное, которое переехало — под другим ключом того же поля (museum: donationXp → sets) или в другое поле новой карточки (requires → dungeonRequires), — не пропажа: не «подозрительно» и не идёт в счёт массовой потери; причина «перенос: … → …». Только объекты и списки: совпавшее число или строка — не переезд. watch.js ищет по новой карточке. Из-за ложной «массовой пропажи» 692 правки музея и Catacombs (очередь 24.12) висели на проверке.
- catalog/watch-diff `groupKey`: отпечаток одной и той же правки у многих вещей без учёта чисел — странице одна строка и одно решение на группу.
- catalog/watch-diff `classify`: «битый текст» — только новый мусор; заготовки лора питомцев NEU ({STRENGTH}, {MAGIC_FIND}), которые были и в прошлом значении, — не поломка (Megalodon 0.28 висел «подозрительным»).
- catalog/sources/neu: значок Fragged (U+E068, вики Template:Fragged) в лоре — слово «Fragged»: «Reaper Mask and Fragged Reaper Mask» вместо повтора (21 вещь NEU). Требование («❣ Requires …») сразу после статов не обрывает описание: у 5 стрел остаётся «Stats added when shot!», у 13 аксессуаров — «Works while in Accessory Bag!».

## 0.5.128
- news: «План и гайды плавнее на телефоне» (2026-12-24-smooth) и перевод — к web: страница не перерисовывается на одни цены.

## 0.5.127
- catalog/modes `placeOf`, `placeClosed`, `sourceOpen` по `feature-facts → modeAccess` (вики Stranded): на Stranded только Private Island и Garden — без Forge, Dungeons, Kuudra, Dark Auction, музея, мэров; на Bingo без музея и Dark Auction. plan/feasible, plan/view, market/methods (`whereOf`), advisor (музей, питомцы, Slayer через Island NPCs) читают это.
- plan/feasible `itemPath`: источник «obtainment» не перекрывает настоящие; дроп моба только при событии (`mob-facts → event`, Hidden Jerry при мэре Jerry) — шаг не «по силам».
- stash/sell: бережёт вещи шагов нового плана (`planView().needs`, api передаёт `plan`) и части рецептов Forge (`forgeParts`).
- advisor economy: «лучший заработок» — из готовых способов (`methodTier` 0) по доходу в час, иначе «подготовься к …»; key-pets без Black Cat (вики, 10.11.2026), с местом питомца; аксессуары без рынка — только добываемые (`itemPath`).
- advisor gear `craftDeal`: крафт по `priceCard`, если он дешевле 0,8 цены на Auction House.
- wiki/player, state: без Pet Luck (вики, 0.28).
- plan: Essence — «зачем» и магазин перков, дроп без вариантов моба; имена NPC у питомцев; npc-facts: Golden Dragon (Dragon's Lair); lib/npc-shop: монеты в рецептах суммой.
- market: Absorb у Yog Armor по Bestiary (`gearBonuses.perKills`); редкие дропы культур сверх оборота рынка уходят NPC.
- По независимой проверке: на Stranded закрыты Ghost (Dwarven Mines), пул Hub, Backwater Bayou, рыбалка Crystal Hollows (`whereOf`); `modeAccess.obtainText` — Trials of Fire, Trial of Blue Flames, квест Romero; Zodd внутри Catacombs, Golden Dragon в Crystal Hollows (npc-facts); Ender Dragon Pet с местом; Starter Lava Rod на Stranded снова в плане (Odger через Island NPCs). Booster Cookie: Ironman и Stranded — Special Bazaar, Bingo — шага нет (тест ironman поправлен по вики); Fairy Souls на Stranded не советуются. «Перепродажа NPC» — не больше штук, чем хватает денег; крафт-флипы с непроверяемым требованием — после проверенных; лучший заработок снова видит способы «daily».

## 0.5.126
- guides/trees `activeNodes`, `disabledNodes`: действующие перки HotM без выключенных (`toggle_<id>: false`); отсюда берут уровни доход с добычи, Glacite Mineshaft, Titanium Insanium, Miner's Blessing, Quick Forge и Warm Heart. «Как поднять доход» советует включить выключенный перк.
- catalog/data/mining-facts `gearBonuses`, market/activity-stats `gearPerks`: бонусы вещей с условием — комплекты Titanium, Mithril, гемового Equipment и Glacite Armor, Mining Fortune на своём блоке, +800 Mining Speed у Gemstone Drill на гемах ; `withSwaps`, `gemStatsOn` — советы и «Подобрать вещи» пересчитывают эти бонусы при замене вещи.

## 0.5.125
- parse/api-access (новое): `apiAccess` — какие переключатели API Settings видны сайту (Skills, Collections, Inventory, Personal Bank Vault, Museum) и Banking API: 'on' | 'off' | 'unknown'. «Нет данных» считается выключенным только с SkyBlock Level 5 (у нового профиля там пусто); музей — только 'on' или 'unknown'. В `member.apiAccess` (уходит в /api/state).
- guides/setup (новое): гайд «Подключить профиль к сайту» — шаги по меню игры (по вики Settings, SkyBlock Menu, Commands), частые проблемы и что сайт видит у игрока. Новость и перевод.

## 0.5.124
- market/activity-stats `coldRun`, `tunnelCold`: холод Glacite Tunnels в темпе Onyx, Aquamarine, Citrine, Peridot, Umber, Tungsten и Glacite по Cold Resistance (`coldPerks`: вещи с Ice Cold, Warm Heart, Frozen Skin, Reaper Pepper, Wumpa Shard); правила и источники — `mining-facts → cold`; в тексте — чем поднять Cold Resistance.
- parse/profile: `reaperPeppers` из уже загруженного профиля.
- market/methods/mining: Glacite Mineshaft — время вне шахты равно времени до входа и минуте паузы счётчика; холод на осторожном крае больше не вычитается дважды.

## 0.5.123
- catalog/data/feature-facts `paces`: темп Slayer, Catacombs и Kuudra (были числами в market/methods/combat) с источниками; F5, F7, Kuudra Basic и Hot — по дропу игроков SkyCofl. `rareEvents` — Year of the Witch и извержение вулкана.
- market/methods/combat `floorPace`: темп этажа по своим недавним заходам, иначе не быстрее своего лучшего S+.
- parse/profile `dungeons.recentRuns`: этаж и время недавних заходов из уже загруженного профиля, без участников группы; новых запросов нет.
- market/methods/misc: Year of the Witch закрыт, пока не идёт, и показывает начало; из дохода Bits вычтено печенье (в минус — без числа), ингредиенты Year of the Witch исправлены. Sulphur: пометка, что руда есть только после извержения.
- market/methods/mining: Glacite Mineshaft — время в шахте и темп гемов по данным игроков SkyCofl, предел и штраф холода (`shaftCold`, `mining-facts → mineshaft`); лут трупов Umber и Tungsten — по таблице вики от 08.12 (Fine 4, 8, 16); доля удачи считается от всего дохода вместе с гемами.

## 0.5.122
- market/activity-stats: `gemMiningStats(…, { metal })`, `metalPerHour`, `metalStats` — Dwarven Metals по своим вещам (тики, Metal Head, Strong Arm, Mining Spread, Mining Speed Boost, Sheer Force); `gemBlocksPerHour`.
- market/methods/mining: Umber, Tungsten, Glacite — по вещам вместо 15–40 тыс./ч; Mithril — не выше среднего по игрокам (129 тыс./ч), Titanium — по Titanium Insanium; Glacite Mineshaft — вход по формуле счётчика, гемы по вещам, вехи Frozen Corpse, Dead Man's Chest и Gifts from the Departed.
- catalog/data/mining-facts.json: `metals` (прочность, штук с блока, Breaking Power инструментов, Titanium) и `mineshaft` (счётчик, вехи, время в шахте).
- calc/stats: Dwarven Metal Fortune и Mining Spread из описаний вещей.

## 0.5.121
- market/loot-view `combatLoot`: дроп Pests, четырёх мини-боссов Crimson Isle и Magma Boss — из справочника; таблицы `PESTS`, `MINIBOSS_LOOT`, `MAGMA_BOSS_LOOT` в market удалены (в них не было Crimson Essence с Ashfang и Magma Boss, книг от 07.12 и Vinyl, Tasty Cheese стоял под чужим id). Без справочника эти способы не считаются.
- market/methods/misc: `pestRate` и market/crop-fortune `pestGear` — Pests в час по перерыву, вещам Pesthunter и Bonus Pest Chance из описаний вместо 12–20; культуры с Pest растут от общего Farming Fortune и Crop Upgrade, редкий дроп от Farming Fortune больше не растёт (0.27.3).
- catalog/data: `farming-facts.json → pests` (виды, рост от Fortune, перерыв; `guides/garden-view` читает отсюда), `drop-facts.json` — Vicious III 2%, грибы Slug 50/50, Compacted Wild Rose по 6.
- guides/garden-view: цена питомца Slug и книги Sunset — по верным id.
- Порог урона для награды мини-боссов и Magma Boss — 250 тыс. (было 1 млн).

## 0.5.120
- market/methods «Фарм культур»: Farming Fortune у каждой культуры свой (`cropFortunes`: вещи, скилл, Anita, питомец + инструмент + Crop Upgrade), как на вкладке «Культуры»; раньше — одно число на все по названию нагрудника. Инвентарь закрыт — так и пишем. `estimateFarmingFortune` и её копия в methods/misc удалены, Pests, Greenhouse и гайд Alchemy берут `generalFarmingFortune` и `cropFortunes`.
- market/crop-fortune: `cropMilestones` и `milestone` (были в guides/farming-view) — Dedication инструмента из Farming Toolkit входит и в деньги; `armorIds`.
- catalog/data/farming-facts.json (новое): базовый дроп культур, семена, пара Sunflower и Moonflower, участки, бонусы комплектов, питомцы, Green Bandana — вместо чисел в market/crops, crop-fortune и guides/farming-view. Исправлено по вики: Sunflower, Moonflower и Wild Rose по 2, Wheat с Seeds, Elephant 1,5 за уровень (было 1,8). В общий Fortune вошли участки, бонус комплекта, Green Bandana и Rose Dragon.
- market/method-upgrades: прибавка от брони фарма — по Farming Fortune вещей (NEU) с бонусом комплекта, а не по лестнице 400–1100; добавлен Helianthus, учтён уровень Farming.
- analysis/money `cropProfits`: без `wasFortune` и `wasPerHour`.

## 0.5.119
- catalog/data/feature-facts `paces.DIANA_BURROWS` и catalog/buffs `DIANA_PACE`: темп Mythological Ritual 300–500 нор в час (оценка по сессиям других игроков, со ссылкой).
- market/methods: Diana считается по модели нор и без своего числа (раньше — ориентир 10–30 млн/ч), темп помечен типичным; своё число нор до 600 (`DIANA_MAX_BURROWS`); разброс — только от темпа, удачу показывает `luckShare`.
- market/methods/mining: у Crystal Nucleus в разборе шанс и доход цели RNG-метра — уже с метром; `luckShare` — от дохода за вычетом деталей и ключа. `luckShare`, посчитанный способом, важнее доли из разбора.
- catalog/data/mining-facts `nucleus`: таблица, гарантия, броски и шкалы RNG-метра Crystal Nucleus с вики — вместо копии в market/methods/mining. Исправлено: Gold и Diamond Essence 10 штук (стоял вес 750), Fine Opal не гарантирован, добавлены Lapidary I и Dwarven O's Gemstone Grahams; броски — по Miner's Blessing, High Roller и уровню Mole (`nucleusRolls`).
- market/methods: в доход с Diana входит перк Pathfinder; без известного Magic Find это помечено.

## 0.5.118
- market/drop-income `mfRoll`: Magic Find с 0.27.3 множит весь дроп с мобов, сверх 100% — лишние штуки (вики Magic_Find#Mechanics); раньше — только шанс ниже 5%. Читают слееры, мобы, черви и гоблины (methods/mining, раньше без Magic Find), мобы Crimson Isle, «Деньги» в гайдах Slayer.
- catalog/data/mob-facts `noMagicFind`: на что Magic Find не действует (вики, `ignores_magic_find`) — 32 моба: мини-боссы Crimson Isle, Magma Boss, Summoning Eye со Special Zealot, Nether Star с Vanquisher, культуры Pests, Arachne, Bal и другие. market/loot-view и wiki/world (`drops[].noMf`, сундуки Catacombs и Rift тоже).
- calc/magic-find: уровни Slayer дают Magic Find только против своего босса — в `total` и `goal` не входят, лежат в `slayers` и `situational`; `mfAgainstSlayer`, `methodMf`. wiki/player отдаёт `mf.slayers`. В доход входят действующие Booster Cookie и зелье.
- catalog/buffs `PATHFINDER_BUFF`: перк Aatrox — +20 Magic Find, на боссах Slayer +40 (вики); раньше «Заработок» умножал доход на 1,1. Профиля не видно — Magic Find 20–110 вместо 60–200 (вики Theoretical Maximum).
- market/methods/combat: темп Sven Packmaster T5 (оценка) — без него весь Wolf Slayer оставался без дохода; тир без темпа пропускается, а не роняет остальные.
- wiki/ways `mobInfo`: шаг «Slayer-квест» и этаж босса на странице моба есть и до первого открытия карточки вещи (индекс призыва собирался только там).

## 0.5.117
- catalog/data/mutation-facts.json (новое): особые правила 40 мутаций Greenhouse с вики — окно сбора, штук за сбор, кого уничтожает, когда нужен игрок, требования к сбору, опасности; `fix` правит устаревшее поле таблицы Mutations (Glasscorn 8 стадий). Сборка (`applyMutationFacts`) кладёт их в источник мутации: `mechanics`, `blocks` (Fire у Ashwreath), `madeFrom` (Shellfruit, рёбра ingredient_of), `wiki`, `checked`, `fixed`.
- greenhouse: копии фактов убраны (MADE_FROM, заплатка Fire); прибыль — Magic Jellybean ×10 на 120-й стадии, Blastberry и Zombud списывают уничтоженных соседей целиком, Chloronite по Mining Fortune (`mf`), Zombud по числу Dead Plant, All-in Aloe — фрагменты по таблице вики на самой выгодной стадии (`fragments`), `noPrice` и `unsure` у строки; путь до цели — Shellfruit по Turtlellini на штуку и 2 Blastberry на 8 (вики расходится: 1 или 2, помечено `unsure`), Jellybean со сбором с 12-й стадии, `rules` у этапа.
- guides/garden-view: на плитке мутации окно сбора и «Важно» из справочника. market/methods/misc: список мутаций из справочника (было 37 id вручную, без Choconut, Chorus Fruit, PlantBoy Advance).

## 0.5.116
- catalog/data/npc-facts: `strandedMenu` — условие вызова NPC на профиле Stranded через SkyBlock Menu → Island NPCs (29 NPC, вики Stranded/NPCs, 23.12); `strandedSrc` — ссылка.
- guides/howto: на Stranded шаги у NPC зовут его через Island NPCs и пишут условие из справочника (`viaMenu`), шаги к NPC вне меню (Fann, Tia, Ophelia, Tyashoi, Vargul) убраны или заменены (`island`); гайды о местах вне Private Island и Garden (Dungeons, Kuudra, Crimson Isle, Mining, Forge, Galatea, End, Rift, Carnival, Diana, Museum) — одна причина вместо шагов. `howtoSection(id, mode, cat)`.
- guides/trophy: на Stranded без видов — шаг «Odger из Island NPCs + Starter Lava Rod» вместо «Crimson Isle недоступен» (вики Stranded, Lava Fishing).
- guides/diana: на Stranded причина — ритуал идёт только в Hub (не «нет выборов мэра»: перки мэров там действуют).

## 0.5.115
- Новость и перевод: карточка профиля рисуется, даже если один значок не загрузился.

## 0.5.114
- Новость и английский перевод: простой вид графика цен (режим «Для опытных» в меню «Ещё»), отдельная плитка «Посещено зон».

## 0.5.113
- parse/acc-meta `accSteps`: шаг без лотов на аукционе помечен `noLots`; из семейства берётся версия, которую сейчас можно купить. advisor/rules/economy (план) — тот же порядок.
- stash/sell: `POTION` не оценивается (под одним id разные зелья, цена зависит от эффекта).
- calc/magic-find: Pet Score считается по нынешним питомцам (`computePetScore`), как в «Питомцах» и плане, а не по рекорду `highest_pet_score` (было 180 против 179).
- i18n/runtime: десятичная запятая в статах без русского текста («+404,6 Strength») в английской версии — точка.

## 0.5.112
- Коллекции: `collProgress` (market/requirements) и `collTier` (collections) — одно место для тира и количества; тир из открытых тиров, количество общее с коопом, `seen: false` — тир открыт, а числа не видно. Без API коллекций — «не знаем», а не 0. Читают obtain, требования рецептов, миньоны, Alchemy, Foraging, слоты Accessory Bag, гайды Mining и Fishing, требования вещей (calc/item-access), план; копии в minions-view и alchemy удалены.
- «Как получить»: у открытого тира коллекции нет счётчика «0 из 100».
- Zealot и Special Zealot не переводятся (перк Zealuck, Fairy Souls, Hunting).

## 0.5.111
- market/methods/fishing: события и Хотспоты (Spooky Festival, Fishing Festival, водные и лавовые Хотспоты) не добавляют своих существ к пулу, а заменяют улов с шансом 15% (вики Sea Creatures#Pools); Spooky Bait +15%, Shark Bait / Hotspot Bait / Spooky Hook / Shark Scale Armor / Hotspot Hook +20% к этому шансу (было ×1,15–×2 к весу). Сокровища Hub и Backwater Bayou по 0.28: Good/Great/Outstanding 89/10/1% (вики Treasure) — 1–2 / 8–16 / 80–160 Enchanted Cod или Enchanted Lily Pad (Changelog/2026/December_8).
- market/methods/fishing-data: опыт и дроп по таблицам Mob Drops вики 23.12 — Squid, Sea Witch, Rider of the Deep, Catfish, все существа Spooky Festival, Fishing Festival, водных и лавовых Хотспотов (веса и уровни совпали).
- market/methods/fishing: события и водные Хотспоты считаются поверх лучшего пула — Hub, Backwater Bayou или обычной воды; Shark Scale Armor +10% за 2 части, +20% за 4; детали удочки (Spooky/Hotspot Hook в удочке) считаются своими (`ownedIds`).

## 0.5.110
- market/methods/fishing-data: Hub Sea Creatures (Sea Walker, Sea Archer, Sea Leech, Outpost Protector, Hub Guardian, Water Hydra) — зона `hub`, Fishing 1, веса и дроп по патчу 0.28 (Changelog/2026/December_8 и страницы существ вики): без Angler VI, Lure VI, Spiked Hook VI, Luck of the Sea VI; Outpost Protector — Wilted Rose 50%. Опыт и дроп по вики 23.12 у Werewolf (вес 250), Yeti (True Ice 5%), Tiger/Great White Shark, The Loch Emperor и всех существ Backwater Bayou (Fishing 5, Pufferfish вместо глины, Blessing VI 1%, Titanoboa Shed 0,5%). Питомцы только Common: Megalodon 2,5% с Great White Shark, Flying Fish 5% с The Loch Emperor, Baby Yeti 3,5% с Yeti.
- market/methods/fishing: «Hub: Water Hydra и Hub Guardian» считает только пул Hub, «Backwater Bayou» — только пул Bayou (вики Sea Creatures#Pools и Backwater Bayou: пул острова заменяет обычный); тексты метода Hub — доход с Hydra Heart и Glistening Scale.
- market/methods-crimson: Magma Cube Pet с Magma Cube Boss — Common 2,5% (справочник), вместо Epic/Legendary.
- catalog/sources/neu `bookSources`: без источника «Anvil из двух книг» уровни выше `combineMax` и уровни-Endcap из фактов справочника (tool/gear-enchant-facts) — 56 источников: Charm VI, Turbo VI–VII, Sharpness/Smite/Protection/Power… VII, Experience V и др. (вики Charm: книги объединяются до V).

## 0.5.109
- Разделы не спорят между собой (test/section-conflicts-1223).
- calc/power `powerSwitch`, `starterPowers`, `POWER_SWITCH_GAIN`: одно сравнение Powers для плана и analysis/maxwell. `maxwellAnalysis(member, { constants, power })` добавляет `hitGain` у каждой Power, `now` (сменить сейчас, как в плане) и `later` (сила из камня); маг, как раньше, по сумме статов.
- calc/gems: шаги бюджета помечены `inBudget`, шаг плана «Гемы» берёт их же.
- advisor/rules/combat: тиры Kuudra — из catalog/armor (копия удалена); непройденный тир — «пройди», а не «фарми»; строка о самом доходном тире по «Заработку».
- analysis/sbxp: предел Fairy Souls 590 XP (295 душ, из npc-facts), было 490.
- stash/sell: один Abiphone остаётся у игрока.
- advisor: Ironman, Stranded и Bingo не получают в совет аксессуары с невыполненными требованиями.

## 0.5.108
- Условия получения аксессуаров: 467 карточек сверены с вики 23.12 (рецепты, NPC, требования, soulbound, аукцион).
- catalog/sources/neu: обмен на изумруды без NPC — жители режима Stranded (`modes: ['island']`), в обычном профиле способом не считается (Cat/Lynx/Cheetah Talisman, Wolf Paw, Wither/Ender Artifact и др.).
- catalog/data/shop-facts: поле `req` — условие покупки у NPC (Miria и Agatha Milestone, Bingo Rank, покупки на Dark Auction у Lucius); «Как получить» показывает его шагом (`obtain-index`, `analysis/obtain`).
- catalog/data/craft-facts (новый): рецепты, которые в NEU ещё старые, — Sea Creature Talisman и Ring после 0.28. drop-facts `…|fishing` `removed` — Fish Affinity Talisman рыбалкой больше не ловится. stage-facts: Four-leaf Clover — Shen's Auction.
- catalog: требование Trophy Fishing с FROG — звание Frog Collector (узлы `trophy_frog:*`), раньше ссылалось на Trophy Fisher с Crimson Isle.
- lib/item-props `noAuction`: вещи Rift без Rift-Transferable не продаются на аукционе; его же читает catalog/sources/hypixel.
- lib/npc-fixes: Feast Baker Scott — Grand Feast, а не Harvest Feast.
- parse/acc-meta `howOf`: soulbound и непередаваемые вещи — «другое», а не «аукцион»; обмен — только в Stranded. parse/gear `noLots`, advisor mp-cheap: аксессуары без лотов на аукционе не входят в «по карману», а названы отдельной строкой.
- news: «Точнее условия получения аксессуаров» (RU и EN).

## 0.5.107
- guides/fishing-data: существа Backwater Bayou с Fishing 5 (0.28, вики Banshee/Titanoboa `sc_fishing_req`); Challenging Rod — Junker Joel (справочник npc_shop), не крафт; Guardian Defender → Hub Guardian, Deep Sea Protector → Outpost Protector (имена; ключи API прежние); Angler и Lure до V (VI с 0.28 не добыть, вики Angler/Lure); Charm до VI (вики Charm: книги до V, VI — Chain of the End Times или Experiments; в справочнике CHARM;6 ошибочно «наковальня из двух V»); Pitchin' — с Mining 18 (fishing-view проверяет).
- guides/alchemy: Haste без коллекции Coal (0.28, вики Haste_Potion); Hot Chocolate Mixin — +0,05x Chocolate и +1 Cold Resistance (Pet Luck убран).
- guides/howto (Taming): Exp Boost у Zog — 1 000 монет, +15 / +10 Pet Growth. guides/taming: Farming Exp Boost Rare — SkyMart за 100 Copper, Mining Exp Boost Uncommon — Thomas Pickson Jr. в Golemforge, 10 000 (справочник npc_shop).
- guides/pets: Ammonite без рынка не советуется до HotM 4 (`lockBy`: из Forge только с HotM 4).

## 0.5.106
- guides/howto `howtoSection(id, mode)`: шаги с Bazaar и аукционом помечены `market(step, alt)` — без рынка (Ironman, Stranded, Bingo) заменяются или убираются (Forge, Minions, Essence, Dungeons-дроп, Diana); «Купи God Potion за Bits» — не на Bingo (`notBingo`, вики Booster_Cookie). guides/index передаёт `member.mode`.
- guides/alchemy: на Bingo God Potion не за Bits (подсказки и таблица «Где взять»).
- Stranded (только Private Island и Garden, вики Stranded): Trophy — шаг «Crimson Isle недоступен», Mining — без Crystal Nucleus. Alchemy на Bingo: Booster Cookie — за Security Quest (вики Booster_Cookie).
- guides/mining: «Пройди первый Crystal Nucleus» — только с входом в Crystal Hollows (Mining 12 и HotM 4 из справочника, progress-facts `island:crystal_hollows`).
- guides/trophy: до Combat 22 (вход на Crimson Isle из справочника) и без пойманных Trophy Fish — один шаг «Открой Crimson Isle», без советов про лаву.

## 0.5.105
- guides/diana-view `dianaMoney`: первая нора цепочки — только стрелка (вики Griffin_Burrows), доход со 100 нор × (цепочка − 1) / цепочка (`filledShare`: Ancestral 3/4, Archaic 5/6, Deific 7/8; Erudite +2 норы не учитывается). Раньше доход был завышен на 33 / 20 / 14%. market/methods (Diana) — то же, и без Griffin.
- guides/diana-view `mobsView`: без Griffin мобы не «выходят у тебя» и без «у тебя N%», плашка «нужен Griffin <редкость>». `griffinView`: Taming для улучшения у Kat — из справочника (`kat.reqNode`), плашка «нужен Taming N», если не хватает.
- guides/diana: на Stranded (нет выборов мэра — вики Stranded) вместо шагов один: «Mythological Ritual недоступен».
- guides/diana: без рынка (Ironman, Stranded, Bingo) шаг «Купи Griffin у Diana», редкость — у Kat (не «лучше Legendary»); перк Diana после 0.28 — Frenzied Growth +25 Pet Growth вместо Pet XP Buff +35%.
- guides/howto (Diana): «первая нора — стрелка, в каждой следующей сокровище или моб» вместо «в конце цепочки».

## 0.5.104
- calc/slayer-bosses: Inferno Demonlord — true damage Immolate теперь число в секунду по последней фазе боя (115 / 190 / 320 / 955, вики Inferno_Demonlord с 10.06.2026), а не 100 + доля Health; удар демонов III и IV — 12 000 и 25 000.
- calc/kit: `truePct` убран из `fight`, время, которое надо продержаться, — 6 с для всех боссов.
- calc/slayer-bosses `tierNeeds(key, tier)`: Combat и уровень слеера для тира — из справочника (catalog/data/progress-facts.json); `TIER_REQ` (без Wolf T5) убран. calc/slayer-ready: тир закрыт без нужного Combat (`needCombat`), советчик пишет «T3 откроется на Combat 10».
- guides/slayers: `TIER_LEVEL` убран, тир разрешён по `tierNeeds` (Combat и уровень слеера из справочника); guides/slayer-view `tiersView`: тир без Combat закрыт, в «Нужно» — «Combat N».

## 0.5.103
- guides/pets `petWay`: «где взять» и шанс у питомцев лестниц — из справочника (дроп или NPC + шаги Kat: монеты, материалы, время, Taming), с учётом режима профиля; крафт и Forge, а также NPC без шагов Kat — текст лестницы, как раньше. После 0.28 (08.12.2026) выбиваемые питомцы падают Common, редкость поднимает Kat (вики Ghoul Pet, Tarantula Pet, Squid Pet, Flying Fish Pet, Slug Pet, Enderman Pet).
- guides/pets: тексты-запасные по 0.28 — Ghoul, Tarantula (не с Broodmother), Squid (с Inkling), Flying Fish, Slug, Enderman (без Voidling Fanatic); Dolphin — Angler Marvin, +2,5% Sea Creature Chance и Echolocation (вики Dolphin Pet); Megalodon — Common 2,5% с Great White Shark, `way: false` (в справочнике ещё дроп Epic/Legendary с Tiger Shark из NEU); у Ammonite убрано сравнение «Dolphin +5%, Megalodon +10%».
- catalog/data/pet-facts: Tarantula, Common → Epic у Kat — 400 000 монет (50 000 + 100 000 + 250 000, вики Tarantula Pet), вместо «монеты вики не пишет».
- news: «Питомцы: где взять после 0.28» (RU и EN); i18n/en: новые строки питомцев.



## 0.5.102
- Обход сайта 23.12 (test/site-audit-1223): правки того, что игрок видел неверно.
- parse/leveling `hotfLevel(xp, t)`: единственный расчёт уровня HotF для плана и карты; копии в advisor/rules/skills и advisor/map считали таблицу накопленной и завышали уровень (185 660 опыта — 5 уровень, а не 7).
- catalog/nodes/progress `FLOOR_CATA` экспортирован; market/methods/combat и advisor/rules/combat берут уровни входа F1–F7 и M1–M7 оттуда. В «Заработке» была своя старая таблица (F7 с Catacombs 20 вместо 24).
- advisor/util `ownsItem`, `copiesOf`: вещь за звёзды `STARRED_X` заменяет X в лестницах, целях и цене сета плана.
- guides `ctx.has` тоже знает STARRED_; guides/combat/data `MASTER_REQ` — из справочника.
- catalog/data/feature-facts `buffs.BOOSTER_COOKIE`, catalog/buffs `COOKIE_BUFF`: +10 Magic Find (0.27.3, вики); Bits, Magic Find, советы плана и гайд Alchemy читают его. Bits показывал +15.
- advisor: Ironman, Stranded и Bingo не видят цен рынка в доводке снаряжения и списке питомцев George; английские строки Slayer и дропа драконов сохраняют ключ перевода.
- parse/profile: культура лучшего контеста Jacob — полный id (`INK_SACK:3`); collections: «[Lvl 1] Bat» → «Bat»; icons: `sapling`, `shield` → существующие текстуры.

## 0.5.101
- guides/trees: `treeNext` — шаги для «Что делать дальше» из плана дерева рекомендуемой сборки (взять, переставить, докачать по виду Powder, лишние токены — перки «по желанию»), `treeOpens` — перки сборки на следующем ряду; `stepsFor` отдаёт `spare`/`spareFor` и без шага «взять». Без `tokens_spent` в API потраченные токены считаются по взятым перкам (раньше свободных было 0 и план был пуст).
- guides/mining: вместо «Не взято перков HotM: N» (N больше, чем токенов) и «Вложи Powder» по самым дешёвым перкам — шаги из плана дерева; «Подними HotM» называет перки следующего ряда; Powder, который сборке не нужен, — в уже взятые перки «по желанию».
- guides/foraging: то же для HotF (вместо зашитых «начни с Sweep…» и «Не взято перков HotF: N»); Whispers — только в перки сборки. Сброс дерева бесплатный (вики Heart_of_the_Mountain, Heart_of_the_Forest, 03.07.2025).
- guides/combat-guide: Crit Chance для Terminator — сколько свободных Tuning Points вложить (0,2% за очко, `TUNING_PER_POINT`).
- Поправка «по карману» для шагов гайдов: правило советчика вынесено в `budgetStep` (advisor/lib/util.js) и применяется к `next` каждого гайда в `guides/index.js`; цену шага (`cost`) отдают Fishing (Hellfire Rod, удочки, Flaming Flay), Alchemy (God Potion; хватает Bits — бесплатно), Slayers (один квест; «Уже открыто» дороже трёх запасов монет не показывается), Dungeons (Terminator), Kuudra (сет под класс), Diana (Griffin и улучшение у Kat).
- guides/essence: перки магазина по классу Dungeons и занятиям игрока (`PERK_FOR`), чужой класс не советуется; Forbidden-перки — с Catacombs 20.
- guides/garden: «Подними Garden» называет, что откроет уровень (из блока «Что открывают уровни Garden»).
- guides: цена шага берётся у NPC, если справочник знает его дешевле рынка (`coinCostOf` в catalog-kit.js: Challenging Rod за Rusty Coin, Common Griffin у Diana 25 000); Crop Upgrades и Composter в Garden и Farming — только с нужного уровня Garden (вики The_Garden/Leveling_Rewards); слеер без монет на квест своего тира — тир ниже.
- guides/slayers: время до уровня по расчёту тиров (опыт в час), цена одного квеста.
- news: «Шаги гайдов называют перки дерева», «Шаги гайдов по карману и классу» (RU и EN).

## 0.5.100
- catalog/data/gear-ladders: Midas Staff убран из лестницы оружия мага (был склеен с Necron's Blade с подписью «основа для Hyperion»; Midas Staff — только Dark Auction, в крафт Hyperion не входит). Necron's Blade (Unrefined) — своя ступень с воротами Floor 7. «Magma / Inferno Rod» → Magma Rod (Fishing 27) и Inferno Rod (Fishing 30, крафт из Magma Rod и 16 Gold Magmafish). «Bonzo's Staff / Spirit Sceptre» (Floor 1, ранний этап / Floor 4, середина) → две ступени. Остальные ступени с несколькими id — альтернативы одного уровня, оставлены.
- plan/catalog-link: `conditionStage` (этап условия — уровня скилла, Slayer, Catacombs, Kuudra — по `catalog/stage.js nodeStage`, число → имя этапа), `laterStage`, `stepStage` (этап ступени по справочнику, не раньше предыдущей, без данных — по месту).
- plan/ladders: этап ступени лестницы — по справочнику (`labels.stage.from` вещей ступени), а не по месту; ступени Kuudra-брони не раньше этапа своего тира Kuudra.
- plan/expand: этапы «скилл N», «Slayer N», «Catacombs N» — по правилам справочника (Combat 15 — ранний этап, Zombie Slayer 6 — середина); старые пороги — запасные.
- catalog/stage: факты этапов подключаются импортом JSON, без `node:fs` (публичный вход остаётся браузерным).
- advisor/rules/gear `ladderState`: ступень, общая с другой лестницей (Superior Dragon Armor), закрыта, если там игрок уже выше; стартовые лестницы (`starter-*`) закрыты, если у игрока есть боевая вещь той же категории позже по этапу справочника и не слабее по статам (меч ближнего боя — не меньше Damage и Strength вершины; броня — сетом из 3+ частей, Health + Defense нагрудника; рыбацкая броня и вещи Rift не в счёт). `{ own: true }` — только реально взятые ступени: так считает карта «Снаряжение».
- plan/ladders: ступень-сет брони помечена `set` (set в данных или ids из 3+ частей разных слотов). plan/feasible `setCost`: цена такого шага — сумма частей, которых у игрока нет; по ней и проверка «по карману» (Superior Dragon Armor ~6,4 млн, а не 1,2 млн за шлем). Нет цены у части — как раньше.
- plan/view: вещь с условием Catacombs только внутри Dungeons (`dungeonRequires`), если у игрока уровень ниже: на карточке «в Dungeons нужен Catacombs N», шаг идёт после рубежа «Catacombs N», если он в списке.
- catalog/data/gear-ladders: ступени брони Kuudra названы понятно — «Броня Kuudra (Crimson, Aurora, Terror, Fervor, Hollow)», «Hot-броня Kuudra» … «Infernal-броня Kuudra» (было «Базовый тир», «Hot»…); advisor `tierLabel` без семейства берёт это название. i18n/en.
- test/plan-sets: цена сета и карточка Superior Dragon Armor при Catacombs 12.
- test/plan: шаг «Mining 9 → 10» ищется в первых 10 шагах (Alchemy 5 и Carpentry 5 по справочнику — этап новичка).
- news: «Точнее шаги в «Что делать»» (RU и EN); i18n/en: подписи новых ступеней.

## 0.5.99
- analysis/obtain: исправление «тыс..» → «тыс.» в шагах «как получить» переносит ключ перевода на исправленную строку (`remember`) — на английской версии шаг «Продать сразу (Sell Instantly)…» в «Что делать» → Path больше не остаётся русским.

## 0.5.98
- parse/profile: Farming Toolkit (`garden_player_data.farming_toolkit`) и Hunting Toolkit (`foraging.hunting_toolkit`) → `inv.toolkit`; инструмент в руке (`IN_USE`) не дублируется. nbt: `decodeBareItem` (ячейка — голый ExtraAttributes), `toolLevel` из `levelable_lvl`.
- Toolkit во всех списках вещей: lib/owned, parse/gear `allStoredItems`, advisor `STORAGE`, market (methods, crimson, combat, misc), live-advisor, control-profiles.
- market/crop-fortune: `estimateToolFortunes` для инструмента без описания (уровень ×4, Turbo, Dedication по вехам, Harvesting, Cultivating, Farming for Dummies, Peridot); `toolApprox`, «≈» в гайде Farming.
- wiki/upgrades: `wikiUpgrades(page, ctx, { own, member })` — советы для своего экземпляра (стоящие чары «стоит», Reforge от текущей, проценты к своему Fortune); api отдаёт их в `copies[].wiki`.
- catalog/gear-enchant-facts: Turbo-Sunflower и Turbo-Moonflower не исключают друг друга (лор Eclipse Sickle Mk. III из API, 22.12.2026); item-upgrades советует обе.
- icons: Copper Hoe — из minecraft-assets 1.21.11.
- news: «Инструменты из Farming Toolkit учитываются» (RU и EN).

## 0.5.97
- i18n/msg: строка, собранная заново, переходит в конец очереди реестра (вытесняются давно не собиравшиеся, а не только что собранные) — у шагов «как получить» в Path («Продать сразу…») ключ больше не теряется.
- i18n/runtime: запомненный промах не мешает строке, ключ которой появился позже; вложенные ключи переводятся до 6 уровней (подсказка «Сначала стань сильнее…: бой около N мин»).
- plan/view: причина слабости к слееру — «X и Y» и «попытки; расчёт» с ключом.
- i18n/sources: в `DATA_FIELDS` у feature-facts — ещё `note` (заметка про участки Garden в Path), переводы заметок; web «Ветки» → Branches.

## 0.5.96
- i18n: английская версия без русских строк в «Что делать» → Path, гайдах и подписях. В `plan/` (view, feasible, describe, expand, pets, accessories, ladders, essence, planner) шаблоны с вставками — `tx`, названия нод — `both(ru, en)`, правки после `tx` (`.replace('..')`, заглавная буква, списки «и ещё N») идут одной вставкой или через `remember`; `guides/gathering-util` `lc` сохраняет ключ; `rift/data` `zoneGate` — по отдельным ключам.
- i18n/sources: `DATA_FIELDS` — какие поля JSON-данных идут в словарь (plan/data/route.json, catalog/data feature-, pet-, rift-facts); `dataFiles()` для `scripts/i18n.mjs` и теста словаря.
- i18n/runtime: строка без ключа ищется и с пробелами по краям (`tx…`.trim()` не теряет перевод); так переводятся и детали способов «Заработка» (Vanquisher, «Лучший сейчас»).
- guides/gathering-util `howText`: склейка частей через «. » отдаёт пару `both(ru, en)` из переведённых частей; garden-view «Следующий пылесос» — одной вставкой.
- i18n/en: ~250 переводов (план, данные маршрута, факты питомцев и Rift, гайды, обзор).
- news: «Английская версия без русского текста»; в старых новостях убраны обещания самообновления профиля (RU и EN). Подпись «Задания на день» — в web.

## 0.5.95
- players: в Hypixel за чужим профилем — только по действию человека: открыл (`open`, сохранённым больше 10 минут) или «Обновить» (`force`). Без них (переходы по разделам, таймеры страниц, сравнение) — только кэш: профиля нет в памяти (перезапуск, вытеснение другими посетителями) — он собирается из сырого ответа в памяти или на диске (`quiet`: без Garden, музея, статуса, ранга, гильдии и Bingo), а если кэша нет — ошибка `NOT_OPENED` без запросов в Hypixel. Опция `autoRefresh` убрана.
- players, lib/disk-cache: сырой ответ чужого игрока на диске — не дольше суток (`DISK_TTL_MS`; `createDiskCache({ expire })` удаляет файлы `p_*` старше срока при запуске, записи и раз в час при чтении). Свой профиль (`owner`) не трогается.
- players, state: точка графика — только по новому ответу Hypixel и со временем этого ответа (сборка из кэша новых точек не пишет).
- state: автоопрос своего профиля убран целиком (`setAutoPoll`, `autoPollOn`, `ownerRefreshDue`, `ownerFirstLoad`, `OWNER_IDLE_MS`, `config.profileRefresh`); `ownerBackgroundTick` только поднимает профиль с диска после запуска.
- news: «Заработок» по своим замерам — ручной ввод, а не запись сессий; в новости 28.11 — снайп аукциона удалён с сайта (RU и EN).

## 0.5.94
- players, state: при выключенном автоопросе профиль обновляется по действию человека. Открыл ник, перезагрузил страницу, вошёл, вернулся на вкладку (`get({ open })`, `ownerOpened`) — свежие данные у Hypixel, если сохранённым больше 10 минут (`OPEN_TTL_MS`, `OWNER_OPEN_MS`). Фоновая вкладка и тихие перечитывания — только кэш. «Обновить» — не чаще раза в минуту на игрока (`REFRESH_MIN_MS`, `ownerManualRefresh`; было 30 с у чужих, 20 с у своего). Таймеров к Hypixel за игроками нет.
- guides/sources, news «Профиль обновляется при открытии», переводы web (значок, «Ключ Hypixel», «Рейтинг», «Что делать»).

## 0.5.93
- catalog/gear-enchant-facts: набор чар мага — Giant Killer (основная) и Cubism (вики Damage Calculation: «Many Enchantments such as Giant Killer can affect ability damage… Cubism»); Aspect of the End, Aspect of the Void и Rogue Sword — Ultimate Wise вместо Soul Eater (вики Aspect of the Void: Ultimate Wise V снижает цену способности до 25/23 Mana). Soul Eater на оружии Slayer оставлен: в вики нет оснований менять.
- catalog/tool-enchants: удочкам в доп. чары — Impaling (вики Impaling: урон по Aquatic-мобам, ставится на Fishing Rods) и новая Looting (вики Looting: Magic Find, ставится на Fishing Rods); `toolEnchant` берёт факт и из справочника чар оружия; старая Looting на инструменте помечается «замени».
- news: «Советы чар: маг, AOTE и удочки» (RU и EN).
## 0.5.92
- catalog: справочник чар оружия, брони и снаряжения `data/gear-enchant-facts.json` (вики, 20.12.2026) и функции в `tool-enchants.js` (`gearEnchant`, `gearEnchantSet`, `legacyEnchant`, `enchantName`, `gearApplies`, `notExclusive`): имена после переименований (Syphon → Drain, Dragon Hunter → Gravity, Aiming → Dragon Tracer, ULTIMATE_REITERATE = Duplex), уровень книги и Endcap (Pointy Eye, End Stone Idol, Fateful Stinger, Golden Bounty, Severed Hand, Ensnared Snail, Pesthunting Guide, Water Hyacinth, Prickly Creeper), откуда книга (Darker Auction убран 07.12.2026), убранные чары (Looting (Legacy), Chance, Luck → новая Looting; Divine Gift, Frost Walker), куда ставятся (новая Looting, Green Thumb на всё Equipment), наборы по роли.
- analysis/item-upgrades: чары оружия, брони и снаряжения из справочника вместо `ENCH_SETS`; броня Farming — Pesterminator, Foraging — Forest Pledge, Mining — Ice Cold, Fishing — Tidal; Equipment — Green Thumb (Farming) и Cayenne (бой); Smite и Bane of Arthropods на мечах; старая Looting помечается «замени»; Drain и Life Steal больше не взаимоисключающие.
- analysis/item-upgrades: Master Star только на Dungeon-вещах; текст звёзд (+2%, у Dungeon-вещей +10% в Catacombs); Recombobulator не на Divine и не на Deployable; Deployable — отдельный вид без Hot Potato, Art of War и чар; Blacksmith — 500 монет за случайный ролл (`BLACKSMITH_ROLL`); Divan's Powder Coating на броне и Pendant of Divan.
- Ульта брони по вики Ultimate Enchantments: Mining — без ульты (Legion даёт только Combat-статы), Fishing — Bobbin' Time V вместо Legion; боевая броня — Legion.
- catalog/tool-enchants: Replenish советуется и для Sunflower, Moonflower, Wild Rose (вики Basket of Seeds: сажаются на Farmland из своего предмета; вики Replenish: replants crops from inventory).
- calc/kit-detail: подсказка Slayer «Smite VI / Bane of Arthropods VI под босса» больше не прячется, если на мече есть Sharpness (вики: эти чары не взаимоисключающие).
- wiki/upgrades: список чар по `enchAllowed`, имена из справочника, без убранных чар; подписи Gravity, Smoldering, Tabasco, Combo, Inferno, Habanero Tactics, Duplex по вики; цена реформы у Blacksmith.
- i18n/en: тексты справочника (`i18n/sources.js` DATA), шагов и новости.
- news: «Советы по улучшению оружия и брони» (RU и EN).
## 0.5.91
- catalog: справочник чар инструментов `data/tool-enchant-facts.json` + `tool-enchants.js` (вики, 20.12.2026): уровень книги и Endcap (Turbo Gourd, Silex, Severed Pincer…), до какого уровня книги объединяются, откуда книга, что даёт; наборы по назначению (Farming Tools, кирки и дрели, топоры, лопаты, удочки); культура и Turbo-Crop каждого специального Farming Tool.
- analysis/item-upgrades: чары инструментов берутся из справочника (`toolEnchantSteps`) вместо `ENCH_SETS`. Мотыге культуры советуется Turbo своей культуры (раньше Turbo не советовалась вовсе, а у Melon Dicer, Pumpkin Dicer и Cocoa Chopper её отсекал список NEU для «FARMING TOOL»), чужая Turbo — к замене; Harvesting VI, Dedication IV, Fortune IV, Experience V (раньше максимум брался из таблицы опыта NEU и был на уровень ниже); Prismatic вместо Pristine; Absorb, Karma, Petalfall и First Impression на топорах; Endcap отдельными шагами после книги; `bookCost` не собирает Harvesting VI и Dedication IV из книг ниже.
- Независимая проверка по вики: Angler и Lure — до V (VI больше не добыть, 0.28); книги удочек объединяются только до V; Silex — только кирки и дрели; Experience IV–V у Joyful Viking и Frozen Alex; Prismatic — рецепт коллекции Gemstone VIII; Dedication I — SkyMart, Cultivating I — Elizabeth; Silk Touch вместо Fortune и чужой Ultimate помечаются «замени»; Efficiency на топоре — по желанию (ускоряет только на Private Island, Hub, Park, Garden, Farming Islands).
- wiki/upgrades: список чар инструмента — с Turbo своей культуры и полным максимумом, без Sunset (чара брони).
- i18n/en: тексты справочника чар (`i18n/sources.js` DATA), шагов и новости.
- news: «Чары инструментов — под культуру» (RU и EN).
## 0.5.90
- market: снайп аукциона убран полностью — `binSnipes` (flips.js, market/index.js, analysis/money.js) и способ `ah-snipe` в «Заработке» (methods/resale.js, NO_DROP_LUCK). Причина: правило Hypixel «Projects should not create an unfair advantage» (developer.hypixel.net/policies), заявка на Production-ключ отклонена. Полный скан аукциона раз в 3 минуты остаётся: на нём цены Lowest BIN всего сайта.
- i18n/en: убраны переводы вкладки «Дешёвые лоты AH», способа «Снайп аукциона» и кнопки «Скопировать /viewauction самого дешёвого лота» («Рынок» → Auction House).
- docs/money-catalog: снайп помечен как убранный.
## 0.5.89
- i18n/en: значок вверху сайта «Обновлено N назад» вместо «Живые данные» (профиль сам не обновляется), подсказки и тексты «Что делать», «Рейтинга» и ошибки лимита Hypixel — про кнопку «Обновить», а не «обновляется сам».
- news: пункт про «когда профиль обновлялся» в записи 20.12 (RU и EN).
## 0.5.88
- state, players: автоопрос профилей Hypixel выключается (`setAutoPoll`, `autoPollOn`; по умолчанию выключен). Правила Hypixel (developer.hypixel.net/policies) запрещают постоянно опрашивать данные игроков ради истории. Выключен — фоновый цикл в Hypixel не ходит (`ownerRefreshDue` → false); свой профиль после запуска поднимается с диска любой давности без запросов (`ownerBackgroundTick`, `refreshProfile({ diskOnly })`, без точки истории); его нет на диске — первая загрузка при открытии (`ownerFirstLoad`). Чужие профили: устаревший кэш не обновляется сам (`createPlayers({ autoRefresh })`), с диска — любой давности; новые данные — только `force` (кнопка «Обновить»). Включён — всё как раньше.
- guides/sources: Hypixel API — «твой профиль (кнопкой «Обновить»)» вместо «обновляется само».
- news: «Профиль обновляется кнопкой «Обновить»» (RU и EN).
## 0.5.87
- i18n/en: переводы для закрытого API сайта (api): «Коннектор закрыт» на странице согласия, «Подключения Claude» только владельцу, ответы `/v1` без ключей; убраны переводы выдачи ключей API, страницы «API и правила», права роли «Claude: профили игроков» и ссылки «API и правила» в подвале.
- docs/code-map, README, CONTRIBUTING: в api больше нет `v1/keys.js`, `v1/docs.js` и Swagger.
## 0.5.86
- catalog/sources/hypixel: с выгрузки Hypixel 18.12.2026 сеты музея лежат в `museum_data.donation_xp` объектом `{ SET: xp }` вместо `armor_set_donation_xp`. Читаются оба вида (`museumSets`); `museum.donationXp` — только число. Раньше каждый кусок сета (Thunder Helmet, Arachne Belt…) становился отдельной записью музея с 0 XP (1087 записей вместо 637), сданные сеты не засчитывались, а куски советовались к сдаче по одному.
- catalog/museum: справочник, уже собранный старым кодом из новой выгрузки (`donationXp` объектом), читается так же — музей верный сразу после обновления core, без пересборки.
- catalog/data/museum-facts: правило «сеты брони и Equipment сдаются только целиком» с источником (вики Museum).
- news: «Музей засчитывает сданные сеты» (RU и EN).
## 0.5.85
- prices: `priceOf` срезает разовый выброс самого дешёвого BIN (выше обычного в 3+ раза) до обычного уровня — медиана почасовых BIN за неделю (от 24 точек) или медиана продаж (от 3 сделок), что выше (`binReference`, `steadyBin`). Пример 18.12: Lore Paper «The Study» обычно ~3 тыс., BIN 3 млн — «Состояние» игрока прыгало на сотни миллионов.
- prices: `refreshAuctions` запрашивает не пришедшие страницы аукциона ещё раз; если и со второго раза нет — цены прошлого скана остаются (`binError`). Раньше пропавшая страница считалась пустой, и самый дешёвый BIN выходил выше настоящего. 404 (страниц стало меньше за скан) сбоем не считается.
- news: «„Состояние“ без случайных скачков» (RU и EN).
## 0.5.84
- catalog/stage: Inferno Demonlord I требует Voidgloom III (вики Inferno_Demonlord), а Voidgloom III — late, поэтому `SLAYER.blaze` boss T1 — late, уровни Blaze Slayer — не раньше late; в `labels.js nodeLabel('slayer:blaze:*')` нижняя граница late вместо mid. Этап mid → late у 16 вещей (Inferno Minion I–VIII, Firedust и Mawdust Dagger, Molten Powder, Derelict Ashe, Demonlord Gauntlet и др.).
- catalog/data/drop-facts: Miner Skeleton и Miner Zombie роняют Enchanted Diamond, Enchanted Bone и Enchanted Rotten Flesh с шансом 1% (вики Miner_Skeleton, Miner_Zombie), а не 100% как в NEU. Путь добычи Enchanted Diamond теперь крафт из Diamond.
## 0.5.83
- catalog: `catacombs_requirements` Hypixel идут в новое поле карточки `dungeonRequires`, а не в `requires`: они действуют только внутри Dungeons (вики Superior_Dragon_Armor; так же считает `calc/item-access.js`). Не дают рёбер requires и этапа вещи. В вики вещи такие требования видны с пометкой «— только в Dungeons», `npm run fact` пишет «Только в Dungeons». Этап меняется у 52 кусков Perfect Armor, Revenant Sword, Void Sword, Yeti Sword и др.
- catalog/labels: `nodeLabel` для `slayer_boss` берёт этап из `stage.js` (`nodeStage`, лестница каждого слеера) вместо общей таблицы по номеру тира: Voidgloom Seraph I — mid (ждёт Sven Packmaster IV). В `SLAYER.wolf.boss` добавлен тир V (late: Combat 25 + Wolf Slayer 7, вики Sven_Packmaster) — дроп Sven T5 (Plasma Nucleus, Ever-Regenerating Heart, Soul of the Omega) теперь late, а не mid. Этап уровней слеера (`slayer:*`) не менялся.
- survey/progress: в вариантах профилей B и C уровень Slayer больше не путается с тиром босса («Фармить Revenant T4 до LVL 7 (откроет T5)», «Пройти Sven T4 и начать Voidgloom Seraph», строки «Slayer LVL: …»). id вариантов прежние.
- news: «Требования Catacombs у вещей уточнены» (RU и EN).
## 0.5.82
- news: «Гайды на телефоне открываются быстрее» (RU и EN) — к правкам web: разделы гайда ниже экрана не раскладываются заранее, длинные таблицы дорисовываются частями, плитки Mining не раздвигают страницу.
## 0.5.81
- hypixel-news: `postStage(post, suggested)` — ярлык поста (live/alpha/shop/info) по метке вики и заголовку оригинала, сильнее ответа модели; ручной выбор владельца (`stageEdited`) не меняется. Упоминание прошлой Alpha в тексте релиза пост в тесты не переводит. Раньше api решал это сам при сборе (`alpha ? alpha : announcement ? shop : live`).
- news: «Патчноуты SkyBlock по категориям» (RU и EN); переводы новых надписей раздела «Новости и патчи».
## 0.5.80
- catalog/gear: у тира лестницы есть `altIds` — старые вещи того же уровня, которых в игре больше не получить. Есть у игрока — тир засчитан (`tierOwnIds`), но советом они не идут. Auger Rod (карточка `noSource: legacy`, вики {{Legacy}}) перенесена из `ids` лестницы удочек в `altIds`; первая ступень — Rod of the Sea. Требование ступени — Fishing 24, как у Rod of the Sea (вики; 25 было у Auger Rod). Тест `gear-legacy` не даёт поставить в `ids` вещь, убранную из игры.
- plan: `catalog-link.js` `itemSources` не строит цель из вещи вне игры (`goneFromGame`, справочник `labels.path.none`) вместо ручного списка `LEGACY = ['AUGER_ROD']`. Значок цели Rod of the Sea — своя удочка.
- market: дроп «Охоты на Vanquisher» берётся из справочника (`combatLoot(cat).mobs.vanquisher`): 2 CORRUPTED_NETHER_STAR, как в NEU и на вики (0.27.3: было 3, стало 2). Своей цифры `VANQUISHER_LOOT = 3` больше нет. NETHER_STAR — другая вещь с тем же названием, в расчёт не идёт.
- news: «Vanquisher и удочки: точнее советы» (RU и EN).
## 0.5.79
- players: этапы загрузки пишутся и при ошибке, тайм-ауте и отказе (раньше время упавшего Hypixel терялось); после 429 от Mojang новые ники не спрашиваются до конца паузы (10–60 с), сразу RATE.
- players: `get(..., { timing })` — сколько запрос ждал Mojang, Hypixel, разбора и анализа профиля (этапы загрузки `v.loadPhases`; ждущие ту же загрузку получают свою долю).
- players: поиск ника у Mojang — один вопрос на одинаковые одновременные запросы, «нет такого» помнится 10 минут, «слишком часто» — до срока Mojang (не больше 5 минут), сбой сети — 30 с.
- hypixel: `NAME_LOOKUP` (тайм-аут 8 с, без сна по 429) — только для поиска ника в `players.js`; остальные вызовы `resolveUuid`/`resolveName` как раньше. 404/204 не переспрашивается запасным адресом.
- http: `getJson` на 204 без тела — ошибка со `status: 204` (раньше SyntaxError и «сбой сети»).
## 0.5.78
- catalog: споры источников — если Hypixel и NEU по-разному пишут редкость или стат вещи, проигравшее значение сохраняется в `card.alt` (разное написание одной редкости — VERY SPECIAL, SUPREME/DIVINE, UNOBTAINABLE/ADMIN — не спор, `rarityKey`).
- neu: `neu.fetchedAt` — когда скачан архив NEU-REPO.
- catalog: `disputes.js` — `listDisputes` (спор с ключом, текущим значением, ссылкой на вики и влиянием на граф), `applyDisputeDecisions` (взять NEU, своё значение с обоснованием, оставить Hypixel, отложить; `card.decided`), `validateDecision`.
- catalog: показатели достоверности `healthReport` и списки вещей к ним `healthItems`: редкость и статы из Hypixel, вещи только из NEU, споры, подтверждённые пробелы, причины по правилу и по факту, этап по редкости, неприменимые вещи отдельно; поиск `findItems` по id и названию.
- catalog: контрольные профили `control-profiles.js` — новичок, середина, поздний, Ironman, Stranded, Bingo; без имён, закреплённые.
- catalog: `impact.js` — что сборка меняет в «Что делать», советах плана, снаряжении, Greenhouse, Заработке и гайдах (`profileOutputs`, `diffOutputs`); объяснение фактом справочника (`factDiff`, `because`/`maybe`); проблемы советов: убрано из игры, нет способа, требование в пустоту, требования по кругу (`checkProblems`, `requireCycles`); `impactReport`. Считать отдельным процессом `impact-run.js` (одни часы, цены и NEU для обеих версий).
- neu: `loadNeuZip` — загрузить скачанный архив без сети.
- catalog: стат, поправленный по вики (`stat-facts.json`), спором не считается; своё значение — редкость из словаря, стат — число (запятая тоже); `findItems` принимает `extraIds` (русский поиск items-ru).
- catalog: `impact.js` — у двух вещей одно название («Nether Star»: CORRUPTED_NETHER_STAR и NETHER_STAR) — по названию берётся та, у которой есть способ получения; если таких несколько, название не сопоставляется (была ложная проблема «Nether Star: нет способа получения»).
- catalog: основание причины «нет способа получения» — `card.why.noSource`: `fact` (сверено, `stage-facts.json`) или `rule` (подобрано правилом). В `attribution` копирайт SkyHanni — как в их LICENSE.

## 0.5.77
- catalog: у Sven Packmaster пять тиров (Tier V есть на странице вики, стоимость квеста 100 000); число тиров боссов Slayer — один факт `slayer-facts.json` `tiers`, его читают узлы справочника и боевой гайд (`SLAYER_MAX_TIER`), раньше две копии расходились (4 и 5).

## 0.5.76
- catalog: `catalog/bosses.js` — одна таблица боссов Slayer (ключ ↔ префикс босса, гайд); четыре копии (`nodes/progress.js`, `plan/catalog-link.js`, `plan/feasible.js`, `analysis/obtain.js`) заменены ссылкой; `DUNGEON_BOSS` в `obtain.js` — это `BOSS_FLOOR` справочника.

## 0.5.75
- obtain: индекс «Как получить» берётся из справочника (`catalog/obtain-index.js`, `indexFromCatalog`), а не из сырой базы NEU; без подключённого справочника остаётся `indexNeu` (мини-наборы в тестах). На 8184 вещах и 5 сценариях (без цен, с ценами, с профилем, Ironman, Dark Auction) результат совпал у 8045; различия — сундуки боссов Catacombs по вики (115), правки магазинов NPC (7), `drop-facts` (17).
- catalog: источники NEU хранят `slots`, `slayerReq`, `coinsAt`, `level`, `mobName`, `amount`; повторы одного моба по уровням собираются в `levels` (раньше терялись).
- catalog: `wiki-drop-counts.json` переехал в `catalog/data/drop-counts.json`, поиск и `dropAmount` — `catalog/drop-counts.js` (из `analysis/obtain.js` реэкспорт).
- obtain: Forge считает запасы игрока одним пулом на всё дерево, как обычный крафт (раньше общий материал двух ингредиентов засчитывался дважды).
- obtain, сундуки Catacombs: в источниках вики шанс «с максимальными бонусами» (`chanceMax`) отдельно от базового, происхождение (`prov`: сайт, таблица, дата выгрузки, дата сборки); индекс и способ «Выбить» отдают все сундуки (`chests`) отдельно для F и M, карточка пока показывает лучший.
- obtain: сундуки боссов Catacombs — все этажи и режимы остаются в списке (`.slice(0, 5)` резал), этаж и режим — полями `floor` и `mode` способа; перевод таблицы сундуков (web#242).
- catalog: у источника сундука даты раздельно — `dataAt` (выгрузка), `verifiedAt` (фактическая сверка с вики, `catalog/data/verification.json`) и `builtAt` (пересборка; сверкой не считается); цена сундука без данных — `null`, а не 0 (`costOf`).
- catalog: сверка с вики привязана к значениям — `verification.json` хранит хеш проверенных данных каждой записи сундука (`catalog/verify.js`, `scripts/verify-catacombs.mjs`); изменилось число — у записи нет отметки «сверено».
- obtain: среднее число попыток до 10 показывается с сотыми (67,9178% → ~1,47 убийства, было 1).
- tests: сценарии Stranded, Bingo, Ironman, без цен, несколько рецептов, общие ингредиенты.
- news: «Forge: запасы считаются один раз» (RU и EN).
## 0.5.74

- Защита сборки считает и новые ключи (`added`): замена связей при том же их числе видна.
- catalog: слежение за правками — структурное сравнение «Было → Стало» (`watch-diff.js`: `diffValue`, `textDiff`, `summarize`): способности по имени, статы по ключу, строки описания по словам; замена способности — замена, а не «изменён порядок»; порядок ключей не считается изменением (`canonical`, отпечаток правки без учёта порядка, старые решения находятся по `legacyKey`).
- catalog: категории правок (`classify`, `annotate`): подозрительные (обрезанный текст, повтор «X and X», битый текст, поле пропало целиком, одно и то же пропало у 5+ вещей), критические, значимые, косметические. Подозрительная правка Hypixel тоже ждёт проверки; косметическая входит сразу отдельным списком `cosmetic`.
- catalog: защита сборки `watchGuard` — пропали вещи (≥25 или 1%), способы получения, связи или узлы графа (≥5%), вещи потеряли все способы получения: сборку не ставить, остаётся прошлая. Пропавшая вещь — правка `*item` (ITEM): до решения остаётся на сайте; «пропало сразу N вещей» — подозрительная.
- catalog: сборка новой версией core (`watchDiff(..., { coreChanged })`): правки из источников, чьи данные не менялись (тот же коммит NEU/SkyHanni), входят как правки кода (`code`); обновившийся одновременно источник и вики держатся на проверке.
- catalog, NEU: служебные подсказки лора («Right-click to equip!» и т.п.) не идут в описание; строка «MYTHIC rarity.» больше не обрывает текст как строка редкости.
## 0.5.73

- Дубль из issue #199: цена квеста слееров в `guides/combat/data.js` (`SLAYER_COST`) читается из `catalog/data/slayer-facts.json`, второй таблицы цен больше нет. Вампир остаётся в Motes (вики, Riftstalker Bloodfiend): в справочнике цены лежат монетами. Цены совпали со старыми, на сайте ничего не меняется.
## 0.5.72

- Дубль из issue #199: Essence читает справочник. `stash/data/essenceshops.json` (копия NEU) удалён; перки магазинов и цены читает `catalog/essence.js` (`essenceShops`, узлы `essence:*`), звёзды вещей — из `card.stars` (upgrade_costs Hypixel), а не из NEU `essencecosts`. `plan/essence.js` берёт перки оттуда же. Факты о магазинах (NPC, текст «где магазин», зона) переехали из `stash/essence-info.js` в `catalog/data/essence-facts.json`; в `essence-info.js` остались только тексты «что / где взять / на что тратить».
- Сверка с вики: у перка Axed (Forest Essence) цена 5 000, а не 10 000: копия NEU была старой (вики, History 0.28). Остальные 10 магазинов и звёзды 529 вещей совпали со старыми данными.
## 0.5.71

- Дубль из issue #199: музей читает справочник. `museum/data/museum-neu.json` (копия NEU `constants/museum.json`) удалён; записи, XP, сеты брони, высшие тиры и синонимы строит `catalog/museum.js` (`museumData(cat)`) из `museum_data` Hypixel. `museumCatalog(catalog)` берёт справочник аргументом или из `plan/catalog-link`; без справочника музей пуст. Карточка предмета: `museum.sets` ({ сет: XP }, вещь бывает в двух сетах) и `museum.mapped` (синонимы).
- Сверка со старым файлом: все 637 записей, XP, 141 сет, 224 высших тира, 21 синоним и состав всех сетов совпали. Данные Hypixel путают 10 сетов (Blaze, Crimson Hunter, Sponge, Fisherman, Monster Raider/Hunter, Tarantula, Party, у Ender и Snow Suit нет вещей Equipment), их состав и XP лежат в `catalog/data/museum-facts.json` по вики. Новый Special Item: Hub Fishing Challenge Flyer.
## 0.5.70

- catalog: у правки факта есть отпечаток ребра на момент правки (`was`, `edgeFingerprint`); если источник потом изменил это ребро, правка владельца остаётся, а ключ попадает в `catalog.facts.drifted`.
- Слой «правок фактов» владельца над справочником (`catalog/facts.js`): `validateFacts`, `applyFacts` и параметр `buildCatalog({ facts })`. Правка ребра (requires, unlocks, drops…) обязана иметь причину, источник и дату сверки; видна вики, гайдам, «Что делать» и редактору нод.

## 0.5.73

- Дубль из issue #199: цена квеста слееров в `guides/combat/data.js` (`SLAYER_COST`) читается из `catalog/data/slayer-facts.json`, второй таблицы цен больше нет. Вампир остаётся в Motes (вики, Riftstalker Bloodfiend): в справочнике цены лежат монетами. Цены совпали со старыми, на сайте ничего не меняется.

## 0.5.69
- market: одна метрика сравнения (`rankPerHour`, `coinsPerHourRange`), метка `fit`, ориентир не обгоняет посчитанные; `startKnown`/`startUnknown` вместо «без вложений» при неизвестном.
- market: «С улучшениями» — один совместимый набор (`upgradeSet`, `rankUpgrades`): по вещи на место, пороги тиков вместе, без цены не как бесплатно.
- market, гемы: статы по источникам, «сейчас надето», способность кирки из профиля, зоны и перки (Scatha, Bal), Lapidary, темп 70% как допущение (`gemUptime`), порог тиков, смешанная продажа по формам (`valueOf` → `channels`), чувствительность к цене и спросу; Divan's Drill — Auction House с продажей старого или Forge.
- market, Diana: доход с норы по `guides/diana-view.js` (`dianaMoney`), своё число нор в час (`dianaBurrows`); Magic Find по правилу 0.27.3.
- catalog: `catalog/data/mining-facts.json` (зоны гемов, перки питомцев, способности, Lapidary, Front Loaded).
- guides: Mining Master — Flawed, Gemstone Infusion — 120 с.
- news: «Заработок»: точнее гемы и Diana (RU и EN).
- market: главная цифра `coinsPerHour` = середина диапазона (среднее геометрическое) везде; части дохода приводятся к ней (`norm`); сводка плана с разбросом отдельно.
- market: `luckShare` = null без разбора (0 только у способов без дропа, `NO_DROP_LUCK`); мини-боссы и Magma Boss Crimson Isle — разбор по дропу с шансом на убийство.
- market: свои сессии `?sessions=id:минуты:монеты[:сессий[:действий]]` (`parseSessionsQuery`, `sessionsQueryError`, `personalRate`); свой темп (`action`, `actionRate`) × ожидание модели; порог минут по частоте редкого дропа (`sessionsMinutesNeeded`, `sessionsNeed`, не больше 100 ч).
- market: Slayer — тир по 5+ победам (`PROVEN_KILLS`), доля побед, оценка следующего тира по `slayerPlan`.
- market: `moneyPlan.next` без убыточных и ориентиров, `methodTier`; подборки `moneyPlan.picks` (выгодное, надёжное, перспективное; бюджет, монеты и Powder раздельно).
- news: «Заработок» по своим сессиям, «Что выбрать сейчас», Slayer по своим победам (RU и EN).

## 0.5.68
- i18n: перевод вкладки «Путь» страницы «Что делать» (`client-pages-RoutePlan.json`).

## 0.5.67
- news: «Что делать»: вкладка «Путь» (RU и EN).
- plan: при стиле «покупать» вещь остаётся шагом, если её рецепт из купленных частей по карману (Treasure Ring из 8 Treasure Talisman).

## 0.5.66
- market: в «Посчитано с твоими вещами» (добыча гемов) питомец ведёт на карточку справочника `ТИП;редкость` (раньше `PET_ТИП`: «Такого предмета нет в базе»).

## 0.5.65
- plan: «как получить» у ступеней и рецептов аксессуаров по-русски (`obtainRu`: Upgrade purchased/earned/unlocked, Upgraded using, Crafted using, Recipe unlocked from и др.).
- plan: стиль «покупать» не ставит в шаги вещь дороже свободных монет (уходит в пропущенные с ценой); при других стилях у такой вещи `cost` пуст, цена покупки — в новом поле `buyPrice`.

## 0.5.64
- greenhouse: `greenhouseStages` — путь до цели по этапам (у каждого своя посадка на открытых клетках, урожай идёт соседями дальше; запас из Sacks пропускает этап).
- greenhouse: у этапа поле `rivals` — другие мутации, которым подходят те же места (Witherbloom в местах Zombud).
- greenhouse: `prune` убирает из посадок растения без пользы (готовые лучшие, подбор, этапы); `verifyLayout` — независимая проверка схемы, тест гоняет ею все схемы сайта на снимке правил мутаций.
- greenhouse: `simulate`/`simulateMany` (`sim.js`) — прогон посадки по циклам (рост, появление по шансу, сбор, увядание) для проверки схем в тестах; на сайте песочницы нет.
- catalog: `greenhouse-facts.json` — стадии роста культур, сроки жизни и таймеры увядания, правила появления, пометка про блок под культурами (вики Greenhouse и Mutations, 13.12.2026); парсер вики читает «∞» (Magic Jellybean: 120 стадий, не увядает).
- catalog: у мутации второй допустимый блок под растением — `surfaceAlt` (вики, «Growth Surface»: у Lonelily Farmland или Dirt).

## 0.5.63
- plan: аксессуары-цели берутся по пометкам справочника: вещи вне игры (legacy, как Personal Compactor 4000–7000) целями не становятся, одиночные аксессуары с известным путём добычи (шесть Personal … Compactor 4000 и др.) становятся.
- plan: справочник — истина для целей-вещей: цель с вещью «вне игры» (legacy, разовое событие, не вышла) убирается из графа, из списков «любая из» такая вещь вычёркивается (Auger Rod); тест сторожит, что каждая цель-вещь есть в справочнике.
- plan: порядок шагов учитывает и рёбра «открывает» (M1 раньше Catacombs 28, которому для M3 нужен M2); цена шага — по частям рецепта, если целая вещь не по карману (Frost Wisp); у уровня Slayer цена квестов названа за бой и всего.

## 0.5.62
- hypixel: пауза после 429 (в том числе суточный лимит) запоминает, на каком ключе получена; новый ключ — пауза снимается, как бы его ни сменили.

## 0.5.61
- plan: `obtain` не предлагает способ дороже свободных монет, если другого по карману нет — остаётся путь из справочника (`acquire`; Frost Wisp: части, а не целый питомец).
- plan: без рынка (Ironman) источник ингредиента в `obtain` берётся из справочника с учётом режима (Mithril Plate: Forge, а не дроп из Glacite); у вещей из Forge `acquire` показывает состав и требование из справочника (HotM 3 у SX-R326), а не узел открытия Forge.
- plan: шаг уровня Slayer называет остаток опыта, число боссов на тире, который игрок фармит, и цену квестов (`cost`), время — по числу боссов.
- plan: шаг, чьё открытие ждёт другого условия, идёт после шагов к этому условию (Catacombs 28 → M3 после M1); пустое «зачем» у уровней навыка и старших тиров Slayer заполнено.

## 0.5.60
- calc: бой дольше 30 с, в котором без лечения держишься меньше десятой части боя, — «тяжело», а не «посильно» (Sven T5, Inferno T2 у слабого набора); в `lack` добавляется живучесть. Свои стабильные победы на тире правило перекрывают.
- plan: в `obtain` раскрыт состав крафта и Forge (сколько, чего, откуда выгоднее, цена); способ дороже свободных монет уступает способу по карману (Frost Wisp: части вместо целого питомца); двойные точки убраны.
- plan: `slayers[].tiers[].ttk` у тиров с победами — null (время там не считалось, стояла верхняя граница 15 с); причина «тяжело» без нехватки статов называет неудачные попытки.
- plan/analysis: «Zombie Slayer 4» с заглавной; шаг аукциона первым называет Auction Master в Hub.

## 0.5.59
- catalog: `data/slayer-facts.json`, раздел `damage` — какой урон принимает босс слеера (стрелы: none / ender / all, Ferocity вне Hitshield, с какого тира только кинжалы), со ссылкой на страницу вики и датой сверки.
- calc: `kit.js` берёт в набор луки (`kind: 'bow'`, свойства из лора: shortbow, Shot Cooldown, делитель Crit Chance, «Can damage endermen») и выбирает оружие под босса по этим фактам: Revenant и Sven — только ближний бой, Voidgloom — стрелы только из луков против Endermen, Tarantula и Inferno T1 — любое. Расчёты без поля `arrows` у цели луки не берут. У Terminator в урон идёт одна стрела за выстрел (нижняя оценка).
- calc: Ferocity вне Hitshield у Voidgloom ×0,25 (`ferocityMult`).
- plan: `planView` отдаёт `slayers` — готовность по тирам каждого слеера: оценка, оружие и его вид, броня, питомец, время боя, чего не хватает, правило урона босса с источником.
- guides: в гайдах слееров блок «Чем бить» — правило урона босса из справочника (и Egg Sacs у Tarantula: Spider Shortbow ×2, Mosquito Shortbow ×3, Duplex ×2).
- Новость `2026-12-13-slayerbows` с переводом.

## 0.5.58
- hypixel-news: `touchedBy(post, cat, { guides })` и `nameIndex(cat)` — «что затронуто» постом Hypixel: вещи и узлы справочника из текста поста, новые имена («Added X»), которых в справочнике нет, затронутые гайды.
- catalog: `watch.js` — `watchDiff(prev, cat)` разносит правки полей вещей по источнику (`c.from`): из Hypixel входят сразу, остальные (`holdUnreviewed`) держатся на прошлом значении до «Принять»; `changeId`/`fingerprint` — ключ правки.

## 0.5.57
- plan: у шага-вещи поле `obtain` — «как выполнить» по шагам: `{ kind, title, steps[], place { name, island, coords, warp }, total }`. Берётся из разбора «как получить» (`analysis/obtain.js` buildObtainGuide, его передаёт api через `planView(ctx, { obtain })`: NPC, остров, ближайший варп, координаты, цена) либо из шага квеста справочника.
- catalog: квесты с наградой за шаг — `data/quest-facts.json` и `catalog/quests.js` questStep(itemId). Первый квест — Romero and Juliette (10 шагов: где Romero, координаты, что просит, что отнести Juliette; вики). Шаг 4 требует Crimson Isle (progress-facts).
- catalog: `catalog/obtain-text.js` obtainRu — описание Hypixel «как получить» по-русски (каркас фразы, названия как в игре); в плане сырая английская строка больше не показывается.
- plan: «по силам» учитывает требования вещи из фактов справочника (рёбра requires из progress-facts).
- plan: причина «босс Slayer пока не по силам» называет свои попытки на тире и оружие, с которым шёл расчёт («0 побед из 2 попыток; по расчёту не хватает урона (считал с Terminator: бой около 3 мин)»).
- plan: шаг, который купить не по карману, но можно добыть, подписан `how: farm`, а не `farm-or-buy`.

## 0.5.56
- plan: «по силам» (`plan/feasible.js`) проверяет требования самой вещи из справочника (`requires`: Fiery — Combat 37 и Kuudra Fiery; действуют и для купленной) и идёт по ингредиентам любого способа (крафт, Forge, Kat, престиж, магазин NPC, обмен) до 6 шагов вглубь: монеты способа, цена материалов против монет игрока, замки ингредиентов (Frost Wisp ← Kelvin Inverter ← Blaze Slayer 3).
- plan: способ, который работает только во время события, шагом не считается (`catalog/modes.js` eventOf: место `event:*`, ссылка описания Hypixel, слова описания; Dark Auction и Jacob's Contest — расписание, не событие). Вещь с `labels.path.how = none` (Bingo Talisman) обычному профилю не советуется.
- plan: дроп с босса по призыву учитывает шанс варианта (ребро `summons`: Superior Dragon — 4%), моб с этажа Dungeons — пройден ли этаж.
- plan: этап шага — по вещи справочника (`stageIdx`), время — с оценкой полного пути (`labels.path.hours`); вход без рынка (8 Summoning Eye у Ironman) — «дни».
- plan: старый шаг плана цепляется к цели, только когда он целиком про её вещи и про тот же рубеж (Pet Score больше не прилипает к Lion, «Пройди F2» — к Catacombs 9, T4 — к T5).
- plan: тиры Kuudra считаются по порядку (пройден старший — младшие тоже); Vanquisher — ветка Combat, не Kuudra.
- catalog: Kuudra Pet выше Common — Kuudra Chunk из коллекции Kuudra II–V (вики Kuudra Chunk; прежнее «~0,5% с тира» на вики снято); у колец Romero уточнено, что шаг 1 не требует Crimson Isle (вики Romero and Juliette).
- тесты: срез `test/fixtures/plan-catalog.json` несёт `requires`, `labels.path`, описания Hypixel и рёбра `summons` (берутся из снимка справочника).

## 0.5.55

- Перевод: «Этот опрос сейчас закрыт.» — ответ сайта, когда владелец выключил опрос (api: выключатели опросов на странице «Опросы»).

## 0.5.54
- plan: новый расчёт «Что делать» на графе справочника (`plan/view.js` planView). Выпущен без страницы: сайт показывает прежний план, расчёт отдаёт только api (`/v1/players/…/route`)
- plan: направление выбирается одно за раз; направления — группы гайдов (`plan/directions.js`): Combat ⊃ Slayers, Dungeons, Kuudra, Dragons, Bestiary; Mining; Farming; Fishing; Foraging; Hunting; Rift; Навыки ⊃ Enchanting, Alchemy, Taming, питомцы
- plan: проверка «по силам» (`plan/feasible.js`): этап цели, вход в ветку, путь добычи по способам справочника под режим профиля (`sourcesFor`), шанс, цена сундука и входа, замок Kat по Taming; «Дополнительные занятия» со строкой пользы (`gives` в feature-facts.json)
- plan: `planView` и страница «Маршрут» (api `/api/plan-view`, web `RoutePlan`): шаги по графу с «зачем / откуда / как», стили Авто/Покупать/Фармить, режимы Ironman/Stranded/Bingo, «Следующие этапы»; правила старого плана стали целями (`feature:*`, ступени навыков и Slayer), старый движок остался оценщиком условий (`check.rule`); howto Superior Dragon по вики
- catalog: возможности и меню SkyBlock — узлы feature:* (Forge, Museum, Bestiary, Accessory Bag и слоты Redstone, Kat, Experimentation Table, God Potion, Dark Auction, Rift…) с условиями открытия (data/feature-facts.json); plan читает их оттуда, свои вехи удалены
- plan: ступени лестниц снаряжения и линии аксессуаров — вещи справочника (item:ID), порядок и тиры из catalog/gear.js; свой id остался только у семейства Kuudra (ld:kuudra-armor:N)
- catalog: узлы Crimson Isle в справочнике — crimson:faction, rep:any:N (1000/3000/7000/12000, титулы и SkyBlock XP), dojo:start и dojo:belt:* (data/crimson-facts.json); репутация ведёт к тирам Kuudra. plan: свои вехи Rift (зоны, таймчармы), фракции, репутации и Dojo удалены, берутся из справочника (rift_zone:*, item:RIFT_TROPHY_*)
- plan: цели переименованы в id справочника: hotm:N, hotf:N, garden:N, skill:*:N, slayer:*:N, catacombs:N, rep:any:N, island:* (crystal_hollows, mining_3, crimson_isle, mineshaft, combat_3, garden, fishing_1); условие с записью в графе — и условие, и своя цель (`isGoal`)
- plan: Essence и добыча материалов берутся из справочника (структурное `where` у способов Essence, острова/этажи/Kuudra из рёбер), вики-факты Titanium/Divan/Giant Fragments/Starter Lava Rod/Midas Staff из plan убраны: они уже в справочнике
- plan: источники вещей целей считаются по рёбрам справочника (`setCatalog`), а не из своей копии materials.json; в тестах срез `test/fixtures/plan-catalog.json` (`node scripts/plan-fixture.mjs`)
- plan: Crimson Isle — Vanquisher, Matriarch (Heavy Pearl), ключи Kuudra; Combat 22 для острова и Dojo сверен с вики (было 24 до 0.19.5)
- plan: Crimson Isle — фракция, титулы репутации (1000–12000) как поставщики тиров Kuudra, Dojo и пояса по очкам
- plan: ветка Rift — вход с SkyBlock Level 12, 9 зон (вход по таймчармам, вики), 8 таймчармов, Enigma Cloak, путь к Vampire Slayer
- plan: Essence и перки — цели по типам (Undead, Wither, Spider, Ice, Dragon, Gold, Diamond, Crimson, Forest, Fossil) с источниками и магазинами; Glacite Tunnels
- plan: линии аксессуаров из справочника (45 линий, ~150 ступеней) с источниками: Slayers, Dungeons, Mining, коллекции
- plan: ветка аксессуаров — слоты Accessory Bag по Redstone II–IX, Tuning Points с Accessory Power 10
- plan: питомцы без рецепта и покупки у NPC привязаны к доступу (Traveling Zoo, Galatea, Garden 5, Backwater Bayou, Dark Auction, Crystal Hollows)
- plan: питомцы по этапам (53 цели из лестниц Taming-гайда): Forge по HotM, крафт после коллекции, этажи, боссы и дальше по линейке занятия
- plan: Giant Fragments (Hyperion, Scylla, Astraea, Necron) привязаны к Floor VII по вики
- plan: цели Dragons (The End, Superior Dragon) и Dark Auction; источники Midas Staff, Superior Dragon Armor, Machine Gun Bow, Salmon Armor, Starter Lava Rod закрыты по вики
- plan: источники вещей целей из NEU и вики — 114 предметов вместо 95 (Forge по HotM, Titanium и Crystal Nucleus, морские существа, этажи Master Mode); значки сверяются со справочником, исправлены 5 ванильных id
- plan: межветочные связи — цели с вещами из чужой ветки получают рёбра-источники (коллекции, сундуки данжей, дропы слееров по рецептам NEU), со «Старта» остаётся только доступное с нуля (19 рёбер вместо 27), тесты на оба правила

- Ноды плана получили иконки (маппинг из редактора, id предметов NEU) и поле `iconWiki` для меню HotM, HotF и Garden, которых нет в справочнике. Сверка с вики: Master Mode M1–M3 (Catacombs 24, 26, 28), Charm (Enchanting 25), HotF до 8 уровня, 24 участка Garden; тиры лестниц сверены с данными игры. Без сверки остались M4–M7.

- Дерево целей углублено: тиры лестниц снаряжения (оружие и броня Dungeons, Slayers, Kuudra, Mining, Farming, Fishing) выведены из данных старого движка, рубежи Heart of the Mountain 1–10, Heart of the Forest 1–8 и Garden 1–15. Условия тиров из лестниц без сверки с вики (`verified: false`).

- Все цели плана отслеживаются по профилю: Crystal Hollows (кристаллы Nucleus), Museum (пожертвования), Bestiary (веха), Garden (опыт, участки), Thunder и Lord Jawbus (убийства), Galatea (Hunting); «открыто»-цели (Forge, Dwarven Mines, Kat, God Potion) считаются выполненными, когда выполнены условия.

- Сверка каркаса плана с вики и данными игры (12.12.2026): пороги целей-предметов берутся из ресурса Hypixel (`plan/derive.js`), добавлены условия `sb:` (SkyBlock Level), `coll:` (тир коллекции), `trophy:` (звания Odger) и тиры Slayers (Combat 5/10/15/25, Slayer 7 для T5). Цели с предметом отслеживаются по профилю (`check.owned`).

- Каркас целей для всех веток плана: Mining/HotM (факты сверены с вики 11.12), Fishing/Trophy Fish, Foraging, Taming, Enchanting, Alchemy, Rift, Crimson Isle, Garden, Hunting, Museum, Bestiary. Пороги из гайдов без повторной сверки и цели без чисел помечены `verified: false` (видны в `unverified()`); цели без проверки по профилю (`tracked: false`) в маршрут пока не попадают.

- У дерева целей один вход — рубеж «Старт» (`ms:start`), цепочки тиров Slayers заведены (решения помечены `by: Claude … на согласование`). Если цель мешают только условия, `planFor` отдаёт шаг `type: 'train'` (Combat 12 → 15 ради Entrance). `goalTree({ ctx })` добавляет нодам `state` и дереву `stage`.

- Роли нод плана: `goal` (цели и рубежи) и `condition` (уровень, деньги, доступ — лежат в `needs` цели). Рёбра `opens` только между целями (проверка в `validateGraph`), `goalTree()` отдаёт дерево сверху вниз: корни, дети, условия на каждой цели; `describeAll({ role: 'goal' })` — только ноды дерева.

- `nodeInfo(id)` (`plan/describe.js`): одно описание ноды для редактора и маршрута — название ru/en, тип, ветка, этап, иконка, `itemId`, действие, ссылка на вики, статус сверки. Выводится из id; руками — в необязательном разделе `nodes` (`graph.json` или слой правок). `validateGraph` проверяет, что у действия есть инструкция в `howto.js`.

- Граф плана лежит в данных (`plan/data/graph.json`), правки владельца — отдельным слоем `overlay.json` (добавить, изменить, выключить; автор, дата, причина обязательны) и не затираются пересборкой справочника. `validateGraph` / `validateOverlay` ловят циклы, факты без источника, решения без автора и действия без инструкции — их вызовет редактор нод перед сохранением.

- `plan/planner.js`: `planFor(ctx)` (шаги «сейчас» по одному на ветку и «следующие этапы» с блокерами) и `branchSlice(ctx, ветка)` — один расчёт для страницы и для блоков в гайдах.

- Каркас нового плана «Что делать» на графе (`src/plan/`, пока не подключён к сайту): узлы-состояния по профилю, факты-требования с источником и датой сверки (этажи Catacombs, цепочка Slayers, Kuudra по репутации, острова), рёбра «открывает» с «Зачем сейчас», доступность узла и этап игрока по бою. Тест паритета следит, чтобы ни один шаг старого движка не потерялся. Старый движок работает как раньше.
- Факты сверены с вики 11.12.2026: Crimson Isle открывается с Combat 22 (не 24), Vampire Slayer открывает Sven T2 (в коде `slayer-vampire` написано T3, расхождение записано в `plan/graph.js`).

## 0.5.52

- «Что делать»: шаг обмена Fairy Souls у Tia обещал «статы». Награда теперь из справочника (`data/npc-facts.json`): +10 SkyBlock XP за обмен и слот Backpack, если обмен его открывает; место Tia — координаты узла `npc:TIA_THE_FAIRY_NPC`. То же исправлено в шаге «Собери оставшиеся феи» и в гайде «Что делать» (howto).

## 0.5.51

- Справочник: дыры из проверки «Что делать» (сверено с вики 12.12.2026).
  - Дроп мобов Stranded (`… (Stranded)` у вики) помечен `modes: ['island']`: `sourcesFor` отдаёт его только профилю Stranded, путь добычи и этап от него не считаются. Раньше Epic/Legendary Ghoul и Tarantula выглядели как дроп 0,003% для всех.
  - `data/pet-facts.json`: подъём у Kat с Common до Epic для Ghoul и Tarantula (с 0.28 они падают Common), уровень Taming для каждой редкости у Kat (`reqNode` у всех способов `kat`, замок в `stage.js`).
  - `data/npc-facts.json`: Oringo торгует только в Traveling Zoo (`where: event:traveling_zoo`, условие стока). Гайд «Души и коллекции» берёт обмены Tia из `npc-facts.json`, гайд «Драконы» — шансы вариантов из `mob-facts.json` (свои копии убраны); шанс Ender Dragon Pet за глаз в гайде — по 0.28 (0,125% Epic, 0,025% Legendary).
  - Цены Oringo по вики: Common Lion за 64 Raw Beef, Common Monkey и Elephant за брёвна джунглей и тёмного дуба.

## 0.5.50

- Справочник: призыв Ender Dragon — ребро `summons` от Summoning Eye (8 штук на алтаре Dragon's Nest), шанс каждого варианта (6 × 16%, Superior 4%, с рекомбинированными глазами выше); вики, сверено 12.12.2026.
- Справочник: обмен Fairy Souls у Tia (по 5 душ, +10 SkyBlock XP, слоты Backpack на обменах 1, 2, 4 … 44) — `data/npc-facts.json`, у узлов `fairy_souls:*` поле `exchange`.
- `fact.js`: карточка вещи показывает «Призывает», цепочка `why` идёт от дропа босса к вещи призыва. Этим пользуется коннектор Claude в api (/mcp).
- Переводы страницы «Аккаунт»: подключения Claude, журнал и лимит ключа API, право «Claude: профили игроков».

## 0.5.49

- Свежий скачанный официальный пак Hypixel главнее одноимённого файла в `packs/`: на проде там лежал устаревший архив (1406 предметов из 1890), он перекрывал новый, и у новых предметов оставалась бумага.

## 0.5.48

- Официальный пак Hypixel скачивается в формате 97: архив 104 на проде читался не полностью (1406 предметов из 1890), поэтому у Glistening Scale и других новых предметов была бумага.

## 0.5.47

- Официальный пак Hypixel: скачанный архив сверяется с хэшем из списка Hypixel; если на диске устаревший или неполный (на проде лежал пак без 480 новых предметов), он перекачивается один раз. Из-за этого у Glistening Scale и других новых предметов оставалась бумага.

## 0.5.46

- `probePacks()` показывает и содержимое официального пака (число файлов, чтение ключа предмета).

## 0.5.45

- Разбор иконок: `probePacks()` показывает, что отдаёт каждый пак для предмета (для проверки на проде, почему у новых предметов бумага).

## 0.5.44

- RU: раздел «Greenhouse» берёт из игры изученные мутации (`garden_player_data.analyzed_greenhouse_crops`) и открытые клетки (`garden.greenhouse_slots` плюс 12 стартовых в середине); стартовых клеток 12, а не 10. Способ Greenhouse в «Заработке» считает по тем же данным. Факты Greenhouse (стартовые клетки, шанс Ethereal Vine, запас соседей) переехали в справочник: `catalog/data/greenhouse-facts.json`.
- EN: the Greenhouse section reads analyzed mutations and unlocked cells from the game; a new Greenhouse starts with 12 cells. Greenhouse facts moved into the catalog data.

## 0.5.43

- Английский перевод страницы `/account` (роли доступа, ключи API, пароль) для api#214: `i18n/en/server-auth.json` и `server-roles.json`.

## 0.5.42

- Дубль №1 из issue #199: `market/data/combat-loot.json` (дроп слееров, сундуков Catacombs и Kuudra, мобов с fandom от 23.11) удалён. «Заработок» читает дроп из справочника через `market/loot-view.js` (`combatLoot(ctx.catalog)`): рёбра `drops` мобов, источники `dungeon_chest` и `kuudra_chest`, цена квеста — узел `slayer_boss.cost`. Без справочника боевые способы не считаются.
- Справочник: `catalog/data/slayer-facts.json` (цены квестов Maddox), `catalog/data/mob-facts.json` (Special Zealot 1/420 на убийство Zealot), слоты платного сундука Kuudra (`kuudra_chest.slots`: слот, шанс, количество) и диапазоны количества дропа вики («Drop Count: x16-32»); `drop-facts.json`: Scythe Blade T4, Toxic Arrow Poison T5, краски слееров по тирам (сверено с вики 12.12.2026).
- Цифры «Заработка» меняются: старая таблица расходилась с вики (Zealot, Ghost, Automaton, редкие дропы слееров, Kuudra без «гарантированных» Essence и Teeth, которых вики не подтверждает). Подробный список расхождений — в PR.

## 0.5.41

- Иконки предметов с моделью Hypixel (`hypixel_skyblock:`): если другой пак (Hypixel Plus, FurfSky) отдал вместо иконки ванильную текстуру предмета (бумагу), поиск идёт дальше и берёт настоящую текстуру из официального пака.

## 0.5.37

- Роли и сеты брони переехали в справочник (issue #198). Новое: `catalog/armor.js` (+ `data/armor-facts.json`): семейства Wither и главный сет класса, тиры Kuudra, цена престижа, сеты Kuudra и их классы, оружие и броня по классам Dungeons, броня открытого мира по роли; `catalog/gear.js` (+ `data/gear-ladders.json`, `data/equipment-ladders.json`): лестницы брони/оружия/инструментов и ступени Equipment. Прочитано оттуда: `advisor/lib/loadouts.js`, `rules/kuudra-upgrade.js`, `rules/gear.js`, `guides/combat/data.js`, `combat-guide.js`, `kuudra-view.js`, `equipment.js`, `market/methods/combat.js`, `wiki/ways.js`. `advisor/data/ladders.json` перенесён в `catalog/data/gear-ladders.json` (импорт в `src/plan/ladders.js` нужно поменять на `GEAR_LADDERS` из `catalog/gear.js`).
- Тоже читают справочник: `parse/gear.js`, `live-advisor/lib/inventory.js`, `calc/kit-detail.js` (id частей Kuudra и Wither), `kuudra-view.js` (`TIER_FACTS`), ключи эмиссара и репутация тиров в `market/methods/combat.js`. Список старых дублей в `AGENTS.md` и `docs/code-map.md` обновлён.
- Для игрока ничего не меняется: гайды, «Что делать» и «Заработок» на семи профилях (все классы, Terror/Aurora/Crimson/Hollow, смешанный Wither) собираются тем же текстом. Исправлено только одно: перевод бонуса Magma Lord Gauntlet на английский (в словаре был устаревший «+2 Strength» вместо «+10 Strength»), `i18n/sources.js` теперь проверяет и новые файлы данных.

## 0.5.36

- Rift: условия входа в зоны сверены с вики и вынесены в справочник (`catalog/data/rift-facts.json`, узлы `rift_zone:*`, рёбра requires от таймчармов). Dreadfarm требует только Supreme Timecharm, Mountaintop — Vampiric Timecharm и 9:00 Rift Time; минимум Rift Time на входе: West Village 3:00, Village Plaza 8:00, Living Cave 5:00, Colosseum 15:00, Barrier Street 10:00. Гайд берёт текст условий из справочника.

## 0.5.35

- Сверка с вики (11.12): чары в `calc/damage.js` (Sharpness VII +50%, Smite/Bane/Ender Slayer, Cubism, Impaling; лучник считается по Power), HP и урон Spider/Enderman в `slayer-bosses.js`, шансы Ender Dragon Pet и Magic Find Bestiary «Dragon» (3 × Tier), фьюжны и время Huntrap в Hunting, токены HotF (17) и сборки, Reforge Anvil убран из текстов (Anvil или The Hex), цена Blacksmith, Forge с HotM 2, Epic Griffin Upgrade Stone 16 Enchanted Gold Block, Magma Boss ключи Kuudra 12%/8%, Enrager убран из лута, зоны Sea Creatures в Hub, Scatha и Bal Pet после 0.28.
- Сверка вторая (11.12): Brass вместо Copper в лоре и Garden, вехи Spook без выдуманных цифр, опыт HotF (Tree Gifts и Starlyn Contests), «веха №» в Bestiary; граф: `catalog/data/stat-facts.json` (Destruction/Annihilation Cloak), шансы Kuudra Key; Taming (`FANN` с уровнями Taming, Exp Share до 47%, ×1,5 только у Fishing, цены и шансы Zog и Diana, Pet Growth Potion, Saddle, Lucky Clover, Four-Eyed Fish), Alchemy (Pet Growth IV, Celestial Mason Jar +1 Magic Find, Speed на Sugar), Rift (награды глаз +10…+70, Healing Melon, девять зон, Cake House, XP мобов замка), Minions (слот Elizabeth бесплатный, по времени). Dragons: Pet Luck убран (0.28), шанс питомца Ender Dragon считается по Magic Find.

## 0.5.34

- Mining/HotM по сверке с вики и руководством Mining Cult (отчёт 11.12.2026). Токены: Core of the Mountain даёт +1 с 1 уровня (`hotmTokens`), флаг `retroactive_tier2_token` больше не считается (`parse/profile.js`). Формулы дерева по вики: Quick Forge ^3,2, Mole ^2,17883, Subterranean Fisher ^3,07, Core 7 = 500k и смена Powder (Mithril до 3 уровня, Gemstone 4–7, Glacite 8–10). Буры: `advisor/data/ladders.json` по HotM из вики, Divan's Drill HotM 7.
- Сборки HotM (`guides/trees/builds.js`) разобраны по картинкам деревьев руководства: gems (Magma Field), glacite (Mineshaft), gcomm (Glacite-задания), mithril, ores (руды и блоки), scatha, nucleus, commissions (старт). Принудительная основа убрана: Quick Forge, Powder Buff, Daily Powder, Front Loaded, Great Explorer, Mole в сборках по занятиям только по желанию.
- Scatha после патча 0.28 (8.12.2026): питомец только Common, 0,75% (`market/methods/mining.js`, `guides/pets.js`), таблица дропа Scatha (4 Worm Membrane, по 32 Flawed гема, Bran 10%), затраты Kat до Legendary (60 Gemstone Mixture, 900 тыс.).
- Тексты: Pickobulus радиус 3, потолок Maniac Miner 500 Mining Fortune, Better Together 20 минут, Mammoth HotM 7, Divan Fragment только из Crystal Nucleus, «Peak of the Mountain» → Core of the Mountain, Fossil Muncher в гайде Fossil Excavator, формулировка метода Mithril.
- Не вошло (отдельные задачи): блочные методы «Заработка» (нужна модель темпа по Block Strength), сундуки Gemstone Powder и Fairy Grotto (картинки не разобраны), Pet Luck по сайту, атрибуты и Tick Threshold.

## 0.5.33

- «Что надеть» в гайдах слееров: если подобранный набор брони не надет, к нему дописано «надень, сейчас на тебе <надетое>» (`guides/slayers.js`: `wornName`). Раньше таблица называла лучший набор из Wardrobe и не говорила, что сейчас надето другое, поэтому казалось, что гайд не видит надетое.

## 0.5.32

- «Недоступные вещи» в гайдах слееров: в список идут только боевые вещи (`blocked[].offense` в `calc/kit.js`: урон, Strength, Crit, Attack Speed, Ferocity или питомец). Раньше туда попадала вся Wardrobe игрока: Bronze Hunter Armor (рыбалка) в гайде Inferno Demonlord.
- Требование `TROPHY_FISHING` (лавовые награды Odger) проверяется по `trophy_fish.rewards`, а не остаётся «не подтверждено» (`calc/item-access.js`).
- «Путь по этапам» слеера: только дропы босса и вещи из них (`ownDrops` в `guides/slayer-view.js`): без Fire Talisman, Blaze Talisman, Blaze Armor, Fried Frozen Chicken, Gyrokinetic Wand, которые крафтят из обычного Enchanted Blaze Powder.
- Inferno Demonlord по вики: T2 Fire Pillars с 50% HP; T3/T4 демоны делятся дважды (2/3 и 1/3 HP), ямы DDR Apocalypse 950 / 2 865 в секунду, ROFLcopter и Trail of Fire; совет про урон чар сквозь щит и Opal; Wisp Upgrade Stone (Frost/Glacial/Subzero) в уровнях 3/5/7 и «у Kat не улучшается».

## 0.5.31

- Equipment в гайдах: если лучшая вещь пути лежит в рюкзаке или Wardrobe, а в слоте надето другое, «сейчас» показывает надетое, а лежащая вещь идёт как «Сменить на» (`guides/equipment.js`, `equipPlan`: `owned`). Раньше слот выдавал вещь из рюкзака за надетую и советовал улучшать её (у Necklace с Rift Necklace в Backpack).
- Требование слеера у вещи Equipment больше не двоится («Inferno Slayer 5 (у тебя 2), Blaze Slayer 5» → «Blaze Slayer 5 (у тебя 2)»).
- Гайд Inferno Demonlord: из брони убрана Aurora (магия и способности режутся Hellion Shield на 99%), у Crimson Armor указано почему (Crimson Swipes идут сквозь щит, вики Inferno Demonlord).

## 0.5.30

- «Шлем по этажу» (Dungeons, блок «Классы»): путь к каждой голове по Boss Collection. Числа убийств и тиры — `catalog/data/boss-collections.json` (снято с вики, Module:Collection/Data: Golden Head — 100 убийств босса, рецепт Diamond Head — 1000), в карточке `labels.piece.collection`. Статус строки: «коллекция Boss: ~N/100», «открыт: купи у Ophelia за 1 Gold Essence», «Diamond: ~N/1000», «можно скрафтить Diamond». Убийства босса — из `player_stats.kills` (новый `parse/boss-kills.js`, `dungeons.bossKills`: boss, watcher_boss и master_ варианты, помощники боссов не считаются); если ключей нет (сейчас Necron), оценка по победам на этаже с «~».

## 0.5.29

- Dungeons, блок «Классы»: у классов строка «Отдельные части» и у всех строка «Шлем по этажу». Что часть даёт, считается из лора NEU при сборке справочника: новый `catalog/piece-bonus.js` кладёт в `card.labels.piece` бонус стрелам (`arrowPct`, `noArrowCost`) и этаж «×2 статов» (`doubleFloor`); Golden/Diamond Head и их этажи берутся из справочника целиком. В `CLASS_PARTS` (`combat/data.js`) остался только выбор частей по вики для каждого класса.
- Лучнику с Skeleton Master Chestplate: средний удар до и после замены нагрудника (`calc/arrow-swap.js`, формула `calc/damage.js`: статы в данже, лучший лук, +5% стрелам за часть). Не учтены Multishot Terminator (одинаков до и после) и бонусы фулл-сетов.
- Подсказки шлема танка и лекаря без устаревшего Reaper Mask (вики, 06.2026).

## 0.5.28

- Иконки новых предметов: сайт сам скачивает официальный ресурс-пак Hypixel SkyBlock (api.hypixel.net/v2/resources/packs, лицензия разрешает бесплатные сайты по Hypixel) в `data/packs-auto/` и подключает его после ваших паков из `packs/`. Раньше у предметов с моделью `hypixel_skyblock:…` (1444 штуки, в том числе всё из 0.28) без руками положенного пака была белая заглушка-бумага. Новый модуль `pack-sync.js` — проверка выкладки (`deployId`) и скачивание, вызывает его api (раз в несколько часов). Официальный пак виден всем всегда.
- Переведены 331 абзац описаний (`lore-dict/e00.json`): Fishing Outpost и Bait, Pet Growth, Wolf Slayer T5 (Edible Mace, Pooch Sword, Armor of the Pack), Golemforge, Brass, Copper Golem, Butcher, Haste/Gratitude/Bait-аксессуары, апгрейды питомцев у Kat, скины. Не переведены только тестовые и мусорные строки (MAXED_ENCHANT_BOOK, SPOT_NPC и т. п.) и Phoenix T7 (в NEU нет чисел `petnums`).

## 0.5.27

- Ещё одна дыра NEU: у Wolf Ring нет связи с Wolf Artifact (линейка Wolf кончалась на Ring). Достроено вместе с Haste. Третья — вся линейка Fish Affinity (Talisman → Ring → Artifact → Relic → Heirloom, новая в 0.28): в NEU у неё нет ни одной связи, сайт предлагал скрафтить Talisman при имеющейся старшей ступени. Остальные линейки сверены: по именам X_TALISMAN/RING/ARTIFACT/RELIC/BADGE/CHARM против базы предметов и по разрывам между цепочками — других дыр нет.

## 0.5.26

- Лента активности: после перезапуска сервера сохранённые записи теряли ключи перевода (загрузка обрывалась на первой записи без ключа), поэтому английская версия показывала их по-русски. Ключи восстанавливаются заново при запуске.

## 0.5.25

- Лента активности в английской версии: исправлена загрузка сохранённых записей при запуске сервера (в 0.5.23 она молча обрывалась, и заголовки шагов оставались русскими).

## 0.5.24

- Линейка Haste: в NEU у Haste Talisman нет связи со старшими Ring и Artifact, из-за чего сайт предлагал базовый талисман при уже лежащем Artifact. Связь достроена при загрузке базы (`patchTalismanUpgrades`); другие линейки на такую дыру проверены, их нет. Новость и перевод.

## 0.5.23

- Лента активности в английской версии: заголовки шагов плана («Done: …», «New tip: …») переводятся, в том числе в уже сохранённых записях.

## 0.5.22

- Новость и переводы второй версии новогодней темы сайта (гирлянда, зимний остров, резные снежинки, отсчёт до Нового года).

## 0.5.21

- Гайды под 0.28: Taming считает опыт питомцев через Pet Growth (вместо Pet Luck), Wolf Slayer получил Tier V и новые разблокировки, плащи Destruction и Annihilation пересчитаны, в Mining добавлен шаг про Golemforge и Deep Caverns. Новость об обновлении.

## 0.5.20

- Варпы: свиток в Deep Caverns теперь награда за Chapter I (живой API 0.28.0.0 больше не даёт рецептов Travel Scroll за коллекции Coal и Redstone). Цены NPC Mining, выход Pure Ore и Dark Auction берутся из живых данных, правок кода не потребовали.

## 0.5.19

- SkyBlock 0.28: валюта Garden теперь Brass (было Copper) — переименована в гайдах Farming/Garden, подсказках, справочнике и переводах; Gold Mine → Golemforge в варпах, подписях островов и совете по Mining; Deep Caverns: слои фей без Gunpowder Mines, путь в Dwarven Mines через Chapter IV. Поле API `garden.copper` не менялось.

## 0.5.18

- «Новости Hypixel»: ссылка «Оригинал» вела на случайный старый пост форума — число из вики это id темы, а не поста. Теперь `hypixel.net/threads/N/`; `postSource` исправляет и уже сохранённые посты.

## 0.5.17

- Иконки: `composite` из паков (рукоять + сам бур, части питомцев, пылесосы и т.п.) рисуется всеми частями, а не только первой. Буры Titanium, Topaz и Jasper больше не выглядят как гем.

## 0.5.16

- «Что делать»: лестница рыболовной брони по гайду Fishing (Angler → Salmon → Sponge → Diver's → Abyssal / Shark Scale → лава); с Diver's Armor шаг ведёт к Abyssal / Shark Scale, а не «начни с Sponge».

## 0.5.15

- EN: переводы описаний для поиска у 11 гайдов (Combat, Dragons, Bestiary, The Forge, Garden, Reforges, Carnival, The Great Spook, Enchanting, Alchemy, Taming) и заголовков ссылок на предметы на страницах для поисковиков.

## 0.5.14

- Вики: у трофейной рыбы без зоны карточка прямо пишет, что она клюёт в любой лаве Crimson Isle.

## 0.5.13

- Справочник: схемы и тропы (`maps`, `walk`) для Hub, Spider's Den, Farming Islands, Dwarven Mines и Jerry's Workshop, не только Crimson Isle (`MAP_GRAPHS`).
- Вики: страница NPC и страница острова отдают `map`, NPC острова — `pos`; способ «купить у NPC» и обмен — `coords` и `map` для точки на схеме.
- Новость «Карты островов с NPC и душами», переводы подписей схемы.

## 0.5.12

- Перевод подписи схемы острова: на снимке точки троп зоны не рисуются.

## 0.5.11

- RU: перевод подписи схемы острова для варианта со снимком острова под тропами (web `ZoneMap`).
- EN: translations for the island scheme caption with the island image backdrop.

## 0.5.10

- RU: схема острова и маршрут для мест ловли Trophy Fish. Справочник получает `maps.crimson_isle` (`islandMap` в catalog/sources/skyhanni.js: тропы графа SkyHanni по сетке 6 блоков, разложенные по зонам, и warp) и `walk.crimson_isle` (`walkGraph`: точки и рёбра для расчёта пути). `wiki/world.js`: `islandMap(id, cat)` и `islandRoute(id, cat, { from, to })` — кратчайший путь по тропам до точки от заданного места или от warp, откуда ближе, с длиной от каждого warp. Способ рыбалки в вики получает `map`, плитка вида в гайде Trophy Fish — `map: { island, zones, coords }`. Путь — ориентир: в игре он не проверялся.
- EN: Crimson Isle top-down scheme and walking route for Trophy Fish spots: catalog `maps` and `walk`, `islandMap` and `islandRoute` in the wiki module.

## 0.5.9

- RU: «Как получить» у Trophy Fish в вики: вместо сырого ключа `island:crimson_isle` — зона, точное условие, шанс вида, доля тира с гарантией, наживка и ссылка на гайд. Факты видов переехали из `guides/trophy-data.js` в справочник (`catalog/data/trophy-facts.json`): сборка кладёт в источник `zones`, `zone`, `chance`, `tier`, `text`, `bait`, гайд читает ту же таблицу. `waysFor` отдаёт `place` — название места словами для способов fishing, found, event, lore (`placeName`), у рыбалки ещё `liquid`. Сверка с вики 07.12.2026: Corrupted Bait −50% Fishing Speed, Chilled to the Bone у Skeleton Fish, Gold Bait у Golden Fish, оговорка о зоне у Gusher. В гайде Trophy Fish блоки «Все 18 видов» и «Где ловить несколько видов разом» идут сразу после наград Odger.
- RU: координаты мест ловли Trophy Fish: `zoneSpots` (catalog/sources/skyhanni.js) берёт точку лавы каждой зоны Crimson Isle из графа SkyHanni (Хотспот или Wormhole, зона — по ближайшей метке), девять точек гейзера и озеро Blazing Volcano — с вики (`coords`, `zoneCoords` в trophy-facts.json). Источник получает `coords`, карточка вики и блок «Все 18 видов» гайда их показывают.
- EN: Trophy Fish wiki cards show the zone, exact condition, catch chance, tier share and bait instead of a raw island key; species facts now live in the catalog and the guide reads the same table.

## 0.5.8

- RU: исправлен сбой гайда Taming («Гайд не собрался»), когда активный питомец на максимальном уровне без предмета и растёт не от Mining, Farming, Fishing или Combat: ему подбирался Exp Boost, у которого нет описания. Теперь такому питомцу предмет на опыт не советуется.
- EN: fixed the Taming guide failing to build when the active pet is maxed, holds no item and has no skill-specific pet item.

## 0.5.7

- RU: броня по ролям сверена с вики (Tutorial:Archer / Berserk / Right-Click Mage / Tank / Healer Guide, страницы сетов Kuudra). Dungeons: «Классы» — переключатель класса с оружием и бронёй по вики (`CLASS_GEAR` с `armor`, `classesView` отдаёт `switch`); Healer носит Necron, а не Storm (`WITHER_SETS`, `WITHER_FAMILIES`). Kuudra: у каждого сета статы по тирам и тир, с которого он обгоняет сет Wither (`kuudraOvertakes`, `vsFacts`; для Crimson — расчёт удара по статам игрока), в «Звёзды и prestige» — сколько звёзд и Essence осталось до prestige и требования на ношение следующего тира; «свой» сет — тот, что уже есть. Справочник: броня с бонусом к стрелам (Terror, Maxor) получает роль `archer`. План: броня Kuudra подбирается под стиль (`kuudraFamilyFor`), а не всегда Crimson; лучнику из Wither советуется Necron, а не Maxor. `setOwned` в `catalog-kit.js`: сет по любой части и тиру Kuudra.
- EN: armor by role checked against the wiki. Dungeons: the Classes block is a class switch with weapons and armor; Kuudra: per-tier set stats, the tier where a set overtakes its Wither counterpart, stars and Essence left until prestige; the catalog labels arrow-bonus armor as archer; the plan picks Kuudra armor for the player's style.

## 0.5.6

- RU: единые названия в текстах — Reforge вместо «реформа», «реофордж», «перековка» и Gemstones вместо «самоцветы» (план улучшений вещи, гайды Fishing, Trophy Fish, Foraging, Diana, Mining, «Заработок», подсказка Reforge). Ключи переводов в `i18n/en` переименованы вместе с текстами, английские тексты не менялись.
- EN: no visible change (Russian wording only: "Reforge" and "Gemstones" are now used as in-game).

## 0.5.5

- RU: гайд Accessories убран, его уникальные блоки переехали в раздел «Аксессуары»: `accessories/mechanics.js` `accessoryMechanics(member, analysis, deps)` отдаёт вкладки Powers, Tuning Points, слоты Accessory Bag и правила Accessory Power (гостю — без личных цифр) и подсказки по своей Power и свободным Tuning Points. Повторы раздела («Что сделать дальше», линейки, путь по этапам, откуда берутся, цена 1 Accessory Power) удалены. Новость и перевод; старая новость ведёт в раздел.
- EN: the Accessories guide is removed; its unique blocks (Powers, Tuning Points, Accessory Bag slots, Accessory Power rules) now come from `accessoryMechanics` for the Accessories section.

## 0.5.4

- RU: гайд Combat пересобран (`guides/combat-guide.js`): блок «Твой бой сейчас» считает удар лучшим оружием игрока (меч или лук одной формулой, `mainWeapon`), Crit Chance под Terminator (400%), Attack Speed 82% для меча и 100% для шортбоу; переключатель ролей с оружием, бронёй вне Dungeons и питомцами (`PET_LADDERS.combat`); Equipment; зоны прокачки с опытом мобов из справочника; пороги уровня Combat. Убраны каталоги «всё по этапам» и отдельные плитки статов.
- EN: the Combat guide is rebuilt: "Your fight now" computes the hit with the player's best weapon (sword or bow), Crit Chance target for Terminator (400%), Attack Speed caps; a role switch with weapons, non-dungeon armor and pets; Equipment; leveling zones with mob XP from the catalog; Combat level gates.

## 0.5.3

- RU: гайд Trophy Fish: блок «Удочка: что улучшить» (`rodUpgrades`, `rodView`): Hot Bait, Charm V, Trophy Line, reforge Pitchin', звёзды, следующая удочка, коротко грузило и крючок; у каждого цена, требование и сколько часов до Master оно снимает. Trophy Line и звёзды удочки читаются с самой удочки и входят в Trophy Chance. Vanille в личном плане считается на Starter Lava Rod без Charm. Hot Bait даёт ещё +15 Fishing Speed.
- EN: Trophy Fish guide: new "Rod: what to upgrade" block with price, requirement and hours saved to Master for each upgrade; Trophy Line and rod stars now count towards Trophy Chance; Vanille is calculated with a Starter Lava Rod.

## 0.5.2

- RU: «Новости Hypixel» (`src/hypixel-news/`): сбор постов о SkyBlock со страниц Changelog официальной вики (`collectPosts`, `parsePost`), черновик пересказа на русском и английском одним запросом к Claude (`writeDraft`), сверка каждого числа пересказа с оригиналом (`checkDraft`), правка текстом (`bodyToText`/`textToBody`) и вид для сайта (`publicPosts`). Хранение, расписание и публикация владельцем — в api.
- EN: "Hypixel news": collects SkyBlock posts from the official wiki's Changelog pages, drafts a short RU and EN summary with Claude, checks every number against the original; the owner publishes drafts from the site.

## 0.5.1

- RU: новость о разделе «Greenhouse» и её перевод.
- EN: news entry for the Greenhouse section.

## 0.5.0

- RU: новый раздел «Greenhouse» (`src/greenhouse/`): данные мутаций из справочника (соседи в клетках и в растениях, размер места, стадии, шанс, урожай, ступень), проверка сетки 10×10 (`checkGrid`), подбор посадки под открытые клетки и до 4 целей (`planGrid`, `greenhousePlan`), готовые лучшие посадки (`catalog/data/mutation-best.json`), прибыль с износом соседей (`profitRows`), отметки игрока (`state.js`). Способ `greenhouse` в «Заработке» получил монеты в час; `setMoneyCatalog` даёт рынку справочник. Плитка мутации в гайде Garden: растения и клетки, место 2×2/3×3, стадии и время роста. `wiki.js` читает у мутаций размер, стадии, шанс, запас до увядания, эффекты, урожай.
- EN: new Greenhouse section: mutation data, 10×10 grid check, auto-layout for unlocked cells, best found layouts, profit with neighbour wear, player marks. The Greenhouse money method now has coins per hour.

## 0.4.34

- RU: новость и переводы для новогодней темы сайта (снег с 1 декабря по 14 января, переключатель «Снег»).
- EN: news entry and translations for the site's holiday theme (snow from December 1 to January 14, the "Snow" toggle).

## 0.4.33

- RU: вики, книги чар: одно сравнение «купить или собрать» (`wiki/item.js` `chainDeal`, поле `chainDeal` страницы предмета при `opt.quote`). Мгновенная покупка сравнивается с мгновенной, заявка с заявкой; собирать выгодно при экономии от 3%. Раньше «выгоднее всего» стояло на Bazaar, а цепочка ниже называла сборку дешевле.
- EN: wiki, enchanted books: a single buy-or-combine comparison (instant buy vs instant buy, buy order vs buy order); the "best value" badge no longer contradicts the Anvil chain.

## 0.4.32

- RU: блок Equipment в гайдах видит надетые вещи с требованием Garden (Peony-набор): уровень Garden считался отсутствующим (`item-access`, `wear-requirements` читали несуществующие поля), теперь берётся из опыта (`memberGardenLevel`). Требования в строке не повторяются.
- EN: the Equipment block in guides now recognises worn items with a Garden requirement (Peony set); requirement lines no longer repeat.

## 0.4.31

- RU: чат советчика подключён к вики на справочнике (`live-advisor/lib/wiki.js`). `get_item` отдаёт карточку из `core/wiki`: этап, статы, способности, требования с отметкой игрока, все способы получить по шагам, улучшения, «где используется». Новые инструменты `wiki_search` (предметы, мобы, NPC, острова) и `wiki_page` (моб с дропом и шансами, NPC с магазином, остров). Справочник передаётся в `deps.catalog`; без него `get_item` работает по старой базе.
- EN: the advisor chat now reads the catalog-based wiki: item cards with every way to obtain, plus search and pages for mobs, NPCs and islands.

## 0.4.30

- EN: строка согласия в форме пароля переведена целиком (состав данных, «privacy policy», фраза про 14 лет).

## 0.4.29

- RU: гайд `chocolate` пересобран на справочнике и вики: блоки `guides/chocolate-view.js` (фабрика в цифрах со скоростью из сотрудников, кроликов и Coach, уровни фабрики, сотрудники, улучшения, кролики по редкости из NEU, Hoppity's Hunt, Stray Rabbits, жители, места яиц, вехи, магазин с ценой и уровнем, фракции, ускорения). Потолок Chocolate по уровням обновлён по вики: 500 млн, 1,2, 5, 25, 50 и 100 млрд.
- RU: новые гайды `carnival` (`guides/carnival-view.js`: игры, очки на медали, цели Chantelle, источники Carnival Ticket, маски у Doug из справочника, перки Events Shop из NEU) и `spook` (`guides/spook-view.js`: Fear игрока и ожидание Primal Fear, магазин Tyashoi Alchemist со способом добыть каждый предмет, воплощения Primal Fear, магазин Vargul с доходом за одну Dark Candy, потолок Fear).
- EN: `chocolate` guide rebuilt on the catalog and the wiki (factory speed, prestige levels, employees, rabbits by rarity, shop, factions; Chocolate caps updated). New `carnival` and `spook` guides: Carnival games, goals, masks and Events Shop perks; The Great Spook Fear, Primal Fear cooldown, Tyashoi Alchemist and Vargul shops.

## 0.4.28

- RU: гайды `minions` и `bestiary` пересобраны на справочнике. Minions: блоки `guides/minions-view.js` (слоты в цифрах, лестница слотов, самые дешёвые новые крафты, все типы по скиллам с коллекцией рецепта, продавцы Tier XII, улучшения, топливо и отгрузка с текстом игры, прочие ускорения, доход своих тиров), расчёт общий со страницей «Миньоны» (`analyzeMinions`). `SLOT_STEPS` продлена до 700 крафтов (27 слотов без Community Shop, по вики на 05.12.2026). Bestiary: блоки `guides/bestiary-view.js` (редкий дроп семейства с бонусом Magic Find, все семейства по разделам с местом, уровнем моба и Combat XP из справочника).
- RU: гайд `museum` плитками (`guides/museum-view.js`): музей в цифрах, разделы, что можно сдать, план до вехи, дешёвые недостающие с этапом из справочника, неполные сеты, вехи с наградами. `MILESTONE_REWARDS` теперь полный список особых наград по вики (вехи 3, 5, 6, 8, 10, 12, 14, 18, 20, 24), новый `SPECIAL_LIMIT`; `rewardsNext` и `milestones[].rewards` всегда содержат базовые +1% Bits Multiplier и +2% Bank Interest. Гайд `collectibles`: блоки `guides/collectibles-view.js` (обмены у Tia со слотами Backpack, модели Abiphone и чехлы из справочника).
- EN: `minions` and `bestiary` guides rebuilt on the catalog: slot ladder up to 700 crafts, all minion types by skill, Tier XII sellers, upgrades and fuel, other speed boosts; Bestiary rare drops with the family Magic Find bonus and all families by section. `museum` guide as tiles with the full milestone reward list; `collectibles` gets Tia exchanges and Abiphone models.

## 0.4.27

- RU: гайды `dragons` и `diana` пересобраны на справочнике и свежей вики. Dragons: блоки `guides/dragons-view.js` (атаки и кристаллы, шанс Superior, дроп с личным шансом, что падает всегда, источники Summoning Eye, удача, Special Zealot, броня драконов карточками, путь по этапам, куда идёт дроп, Draconic Altar), в `dragons-data.js` новые `EXTRA_LOOT`, `PEARLS`, `ATTACKS`, `CRYSTALS`, `ALTAR`, `RECOMB_SUPERIOR`, в расчёт дропа добавлена Dragon Essence. Diana: блоки `guides/diana-view.js` (мобы и шансы по ступеням из справочника, доля моба среди нор, лопаты, цепочки снаряжения, предметы питомцев, Tracking, заработок со 100 нор по редкости Griffin), новые шаги про Mythic Griffin и доход.
- EN: `dragons` and `diana` guides rebuilt on the catalog and the current wiki: fight mechanics, Superior chance, personal drop chances, dragon armor cards, Draconic Altar; Diana mob tiers and chances, spawn share, spades, gear chains, pet items, Tracking and earnings per 100 burrows by Griffin rarity.

## 0.4.26

- RU: новый гайд `combat` (`src/guides/combat-guide.js`): девять боевых статов с числами профиля, удар по шагам (оружие, множители, крит, скорость, магия, EHP), роли, оружие и броня по ролям и этапам из справочника, связи с Enchanting, аксессуарами, питомцами, Slayers и Bestiary. `chainsView` и `STAGE_RU` переехали в `catalog-kit.js`.
- EN: new `combat` guide: nine combat stats with the profile's numbers, the hit formula step by step, roles, weapons and armor by role and stage from the catalog, links to related guides.

## 0.4.25

- RU: Trophy Fish: личный план считается для каждой лавовой удочки игрока (`rodChoices`), в блоке переключатель `view.type: 'switch'` (варианты `options[{ key, icon, label, sub, view }]`), первой идёт удочка с самым быстрым Master; название удочки написано в блоке. `trophyChance(m, ctx, rodId)` считает стат с выбранной удочкой.
- EN: Trophy Fish: the personal plan is computed for each lava rod the player owns, the block has a `switch` view with one option per rod, the fastest to Master first; the rod name is shown in the block.

## 0.4.24

- RU: вики: `itemPage` находит вещь и по варианту NEU через дефис (`INK_SACK-3`, `RAW_FISH-1` → `INK_SACK:3`, `RAW_FISH:1`); раньше `/v1/wiki/items/INK_SACK-3` отвечал 404 и карточка открывалась старой версией.
- RU: новость об исправлениях после прокликивания сайта (карточки, Вики, «Снаряжение», поиск).
- EN: wiki: `itemPage` also finds an item by its NEU dash variant (`INK_SACK-3`, `RAW_FISH-1`); before, `/v1/wiki/items/INK_SACK-3` returned 404 and the card fell back to the old layout.
- EN: news entry about the fixes after clicking through the site (item cards, Wiki, Gear, search).

## 0.4.23

- RU: гайд Enchanting по шаблону v1 (`guides/enchanting-view.js`): все зачарования из справочника по типу вещи (максимум, эффект на максимуме, источники, цена книги, конфликты), «Уровни Enchanting» из требований книг, ставки Superpairs, Chronomatron и Ultrasequencer плитками с «ты здесь».
- RU: гайд Alchemy (`guides/alchemy-view.js`): блок «Все зелья» из справочника (эффект, длительность, коллекция рецепта по `unlockedCollTiers` и общей коллекции коопа, способ получения невариваемых), остальные блоки плитками. Mixins: 15 вместо 9 (сверка с вики 05.12.2026), новые подхватываются из справочника (`mixinList`); God Potion складывается до 192 ч.
- RU: гайд Taming (`guides/taming-view.js`): «Что открывают уровни Taming», цена и срок каждого повышения у Kat из справочника (`sources` вида `kat`, скидка 0,3% за уровень своего питомца), все питомцы по скиллам и все предметы питомцев.
- RU: `guides/gathering-util.js`: `tableTiles`, `textTiles` и `autoViews` — таблицы и тексты гайда плитками без своего блока.
- RU: Trophy Fish: время плана считается по Fishing Speed игрока (`catchSeconds`, `lavaFishingSpeed`: удочка и Hunter Armor, предел Crimson Isle 350) вместо постоянных 400 уловов в час; итог цели — по точкам (`goalHours`), а не самый долгий вид. Плитки Trophy Chance открывают карточки; `linkTiles` в `guides/index.js` ставит `open` плиткам про вещь во всех гайдах.
- RU: Fishing: `fishingStyle` и `arrangeFishingSteps` — шаги «Что делать» по месту рыбалки (вода, лава, Trophy Fish), добавлены шаги для воды (удочка и броня по уровню).
- EN: Enchanting guide on template v1: every enchantment from the catalog by item type (max level, effect at max, sources, book price, conflicts), Enchanting level unlocks from book requirements, Superpairs, Chronomatron and Ultrasequencer stakes as tiles.
- EN: Alchemy guide: an "All potions" block from the catalog (effect, duration, recipe collection, how to get non-brewable ones), other blocks as tiles. Mixins: 15 instead of 9, new ones are picked up from the catalog; God Potion stacks up to 192 hours.
- EN: Taming guide: Taming level unlocks, cost and time of every Kat upgrade from the catalog with the 0.3% per level discount, all pets by skill and all pet items.
- EN: `tableTiles`, `textTiles` and `autoViews` in `guides/gathering-util.js` turn guide tables and texts into tiles.
- EN: Trophy Fish: plan time uses the player's Fishing Speed (rod and Hunter Armor, Crimson Isle cap 350) instead of a fixed 400 catches per hour; goal totals are summed by spot. Trophy Chance tiles open cards; `linkTiles` adds `open` to item tiles in every guide.
- EN: Fishing: next steps are arranged by where the player fishes (water, lava, Trophy Fish), with new water steps.

## 0.4.22

- RU: гайд The Forge по шаблону v1 (`guides/forge-view.js`): рецепты кузницы из справочника (`sources` вида `forge`) по группам со временем с учётом Quick Forge игрока, требованием HotM и материалами, слоты и ускорения, путь по этапам. Блоки «что в слотах», прибыль и улучшение бура сохранены.
- RU: кузница: слотов от 2 до 7 по тиру HotM (`forgeSlots`, `FORGE_SLOTS_MAX`; раньше максимум 5 и слот от Core of the Mountain), Quick Forge 10% + 0,5% за уровень и 30% на 20 уровне (`quickForgeOf`); кузница открывается с HotM 2. Те же формулы в способах заработка.
- RU: общие блоки веток `guides/branch-view.js`: «Что открывают уровни» по рёбрам `requires` и «Путь по этапам» по метке ветки. Подключены в Mining (HotM и Mining) и Fishing.
- RU: Fishing: блок «Редкий дроп Sea Creatures» из справочника (`seaDropsView`): существа по зонам, редкий дроп с шансами, требование Fishing. Уровни и частота существ сверены с вики (`guides/fishing-data.js`, `market/methods/fishing-data.js`); Night Squid заменён на Inkling, Sea Guardian на Jumpin' Jack.
- RU: Trophy Fish: стат называется Trophy Chance, как в игре (в разборе статов старое имя осталось синонимом); личный стат добирает аксессуары и Equipment из справочника (`catalogChance`); новый блок «Шанс золота и алмаза» (`tierBoostsView`).
- EN: The Forge guide on template v1: forge recipes from the catalog by group with time under the player's Quick Forge, HotM requirement and materials, slots and speed-ups, stage path. The slot status, profit and drill upgrade blocks are kept.
- EN: forge: 2 to 7 slots by HotM tier (was a maximum of 5 plus a Core of the Mountain slot), Quick Forge is 10% + 0.5% per level and 30% at level 20; the forge opens at HotM 2. Money methods use the same formulas.
- EN: shared branch blocks in `guides/branch-view.js`: level unlocks from `requires` edges and a stage path from the branch label. Used in Mining (HotM and Mining) and Fishing.
- EN: Fishing: a rare Sea Creature drops block from the catalog: creatures by zone, rare drops with chances and the Fishing requirement. Creature levels and weights are checked against the wiki; Night Squid is replaced with Inkling and Sea Guardian with Jumpin' Jack.
- EN: Trophy Fish: the stat is named Trophy Chance as in the game (the old name stays an alias in stat parsing); the player's stat also counts accessories and Equipment from the catalog; a new gold and diamond chance block.

## 0.4.21

- RU: вики: у каждой вещи в `usedIn` поле `via` — вид рецепта из источника ребра (`craft`, `mutation`, `forge`, `anvil`, `prestige`, `fusion`); сайт подписывает «Идёт в мутации», «Идёт в Forge» и т.д. вместо «Идёт в крафт» для всего.
- EN: wiki: every `usedIn` entry carries `via`, the recipe kind (craft, mutation, forge, anvil, prestige, fusion), so the site labels mutations, Forge and Anvil uses correctly instead of calling everything crafting.

## 0.4.20

- RU: гайд Foraging по шаблону v1 (`guides/foraging-view.js`): деревья Galatea с Toughness и порогами Sweep, источники Sweep и Foraging Fortune с личным слоем (`forState`), топоры и броня из справочника с цепочками и Frenzy, осколки для Foraging, Starlyn Contests с брекетами, лавки Agatha, Miria, Amaury, Sawyer и Maxim из справочника, Tree Gifts с лутом по деревьям, что открывают уровни, путь по этапам, деньги с 1 000 брёвен по живым ценам (без рынка блока нет).
- RU: кап Foraging 57: уровни с 51 по 57 открывают коллекции Fig, Mangrove и Helix Log IX и вехи IV и V у Agatha и Miria; +4 Foraging Fortune за уровень.
- RU: гайд Hunting по шаблону v1 (`guides/hunting-view.js`): способы охоты, инструменты по семействам из справочника, свои атрибуты и что извлекать первым, уровни атрибутов, фьюжн, все осколки по редкости с эффектом и местом добычи (`whereOf`: способы из справочника, рецепт фьюжна из вики), дорогие осколки по живым ценам, путь по этапам.
- EN: Foraging guide on template v1: Galatea trees with Toughness and Sweep thresholds, Sweep and Foraging Fortune sources with the player layer, axes and armor from the catalog, Foraging shards, Starlyn Contests, Galatea shops, Tree Gifts loot, level unlocks, stage path and income per 1,000 logs.
- EN: Foraging cap is 57: levels 51 to 57 come from the Fig, Mangrove and Helix Log IX collections and milestones IV and V with Agatha and Miria; +4 Foraging Fortune per level.
- EN: Hunting guide on template v1: hunting methods, tools from the catalog, own attributes and extraction priority, attribute levels, Fusion, every shard by rarity with effect and source, valuable shards at live prices and a stage path.

## 0.4.19

- RU: гайд Kuudra по шаблону v1 (`guides/kuudra-view.js`): тиры с лутом платного сундука и Crimson Essence из справочника (`kuudraIndex`), фазы боя, Perk Shop, мобы волн, ключи с ценой у Emissary своей фракции по живым ценам (`keyCost`), броня по комплектам с лесенкой тиров, звёзды и prestige, путь по этапам, куда идёт лут и средний доход с сундука (`kuudraMoneyView`; без рынка блока нет).
- RU: гайд Crimson Isle по шаблону v1 (`guides/crimson-view.js`): титулы фракции с миньонами из рёбер `reputation:*`, способы набрать репутацию, квесты, Dojo и пояса, мини-боссы и мобы по зонам из справочника, Vanquisher и Matriarch, путь по этапам, куда идёт дроп.
- RU: вход на Crimson Isle — Combat 22 (было 24) в гайдах, советчике и способах заработка; у Magma Boss 160 млн Health.
- RU: граф: ручные поправки цен у NPC `catalog/data/shop-facts.json` (ключ «вещь|NPC») — ключи Kuudra у Emissary по вики; «Nether Star» из вики — это `CORRUPTED_NETHER_STAR`.
- RU: граф: лут сундуков Kuudra с вики — количество из строки с лучшим шансом (Kuudra Teeth ×5, Heavy Pearl ×3), гарантированное в платном сундуке Infernal (Kuudra Teeth 3–4, Kraken Shard 1–2; раньше Kraken Shard получал шанс Tentacle Dye), Tentacle Dye отдельной вещью; у Essence за забег поле `paid` — сколько даёт платный сундук. Доход с сундука считает только Essence платного.
- EN: Kuudra guide on template v1: tiers with paid chest loot and Crimson Essence from the catalog, fight phases, Perk Shop, wave mobs, keys priced at the player's faction Emissary, armor sets with tier ladders, stars and prestige, stage path, loot uses and average chest income.
- EN: Crimson Isle guide on template v1: faction titles with faction minions, reputation sources, quests, Dojo and belts, minibosses and zone mobs from the catalog, Vanquisher and Matriarch, stage path and drop uses.
- EN: Crimson Isle entry is Combat 22 (was 24) across guides, advisor and money methods; Magma Boss has 160M Health.
- EN: catalog: manual NPC price fixes in `catalog/data/shop-facts.json` (Kuudra keys per wiki); wiki "Nether Star" resolves to `CORRUPTED_NETHER_STAR`.
- EN: catalog: Kuudra chest loot from the wiki keeps amounts, guaranteed paid-chest items on Infernal and Tentacle Dye as its own entry; per-run Essence has a `paid` field, and chest income counts only the paid chest's Essence.

## 0.4.18

- RU: гайд Farming по шаблону v1 (`guides/farming-view.js`): Farming Fortune по источникам с личным слоем (`farmState` — общий разбор профиля для Farming и Garden), культуры с цепочкой инструмента, броня фермера из справочника (`farmArmorSets`), что открывают уровни (`unlockItems`), Jacob и Anita, доход с часа по культурам (`cropMoneyRows`, в режимах без рынка — продажа NPC).
- RU: новый гайд Garden (`guides/garden.js`, `guides/garden-view.js`): уровни, участки, Crop Upgrades, Visitors, Composter, Pests и пылесосы, Greenhouse, мутации и Garden Chips из справочника. Шаги советчика `garden-*` ведут в него.
- RU: схемы посадки мутаций (`catalog/data/mutation-layouts.json`, с вики `Mutations/Layout/*`; `mutationGrid` → поле плитки `grid`). В справочнике «Melon» в соседях мутаций — культура Melon Slice, а не Builder's Melon.
- EN: Farming guide on template v1: Farming Fortune by source with the player's numbers, crops with tool chains, farmer armor sets from the catalog, level unlocks, Jacob and Anita, hourly income per crop (NPC selling in no-market modes).
- EN: new Garden guide: levels, plots, Crop Upgrades, Visitors, Composter, Pests and vacuums, Greenhouse, mutations and Garden Chips from the catalog. Advisor steps `garden-*` now link to it.
- EN: mutation planting diagrams from the wiki layouts (tile field `grid`); mutation neighbour "Melon" now resolves to the Melon Slice crop.

## 0.4.17

- RU: гайды читают справочник (`ctx.catalog`, api передаёт его через `guideDeps.catalog`). Общие блоки `guides/catalog-kit.js`: дроп нескольких тиров моба одной строкой (`tierDrops`, `dropsView` → блок `drops`), что открывают уровни — рецепты по «Requires: … N» и вещи по требованию (`levelUnlocks`), куда идёт дроп (`dropUses`), путь по этапам своего набора вещей с «ты здесь» (`stagesView` → блок `stages`), режим профиля без рынка (`noMarket`, `waysOf`). Без справочника гайды показывают прежние секции.
- RU: гайды всех шести Slayers по шаблону v1 (`guides/slayer-view.js`): «в цифрах», «Где и как», тиры, питомцы и «Что надеть» карточками (тир раскрывает набор по частям), снаряжение цепочками вещей, путь по этапам, что открывают уровни, дроп босса с шансом, тиром, требованием уровня и RNG Meter, «Куда идёт дроп» по материалам (`dropUsesBy`) и «Деньги» — средний доход с босса по живым ценам (`moneyView`; без рынка — прежний текст). Плитки умеют `open` (карточка вещи в вики), `path` (цепочка вещей) и `more` (раскрытие).
- RU: граф: у дропа появилось требование уровня из вики (`req`: «Zombie Slayer 7» — Revenant Viscera, Scythe Blade и т. д.), переносится и на тот же дроп из NEU; «Atoned Horror Tier V» вики = Revenant Horror V (раньше двоился отдельным мобом).
- RU: Slayers сверены с вики (04.12): HP и механики тиров Tarantula Broodfather и Sven Packmaster, Fire Pillars у Inferno, требования Combat у Riftstalker T4–T5; Vampire Slayer требует Sven Packmaster T3 (гайд, пошаговая карточка, `advisor` — строка в шаге вампира). «Деньги» считаются под тир игрока (`tierDropRows`), с его Magic Find у дропа с шансом ниже 5% и сравнением с верхним тиром.
- RU: граф: ручные поправки дропа `catalog/data/drop-facts.json` (ключ «вещь|моб»: количество, шанс, требование) — Tarantula Web и Paragon Shard с T5, требования у Bundle (Quantum, The One) и скина Void Conqueror. Bundle в гайдах называется по книге внутри.
- RU: Rift: снаряжение и статы игрока в Rift (`rift/gear.js`: `riftLoadout` читает `inv.rift` — броню, экипировку, инвентарь и Ender Chest Rift; статы вещей Rift Time, Hearts, Rift Damage, Intelligence, Mana Regen, Speed — из справочника; Rift Necklace растёт от таймчармов, Enigma Cloak от душ; Rift Time по источникам; `riftSellable` — что возьмёт Motes Grubber с учётом McGrubber's Burger). Блоки `guides/rift-view.js`: «Что надеть» лесенкой на слот, бой с Riftstalker по тирам (удары до победы, запас Hearts), «Деньги» в Motes (мобы, босс, дроп, квест), Rift Time, зоны, таймчармы, лавки с ценами из справочника, заработок Motes, «Что вынести из Rift». Гайд Rift целиком на блоках шаблона v1, у Riftstalker появились «Что надеть», «Бой по твоим вещам» и «Деньги».
- RU: гайд Dungeons по шаблону v1 (`guides/dungeon-view.js`): этажи и Master Mode карточками из справочника (`floorIndex`: босс, требование Catacombs, лут сундуков, Essence за заход), рекорды и счёт игрока по этажам, средний доход сундука своего этажа (`chestMoneyView`: сундук считается открытым, только если окупается), путь по этапам, куда идёт лут, что открывают уровни Catacombs, классы, вещи для заходов, сет игрока, сундуки награды и механики этажей по вики (04.12). Гайд Essence (`guides/essence-view.js`): «Где взять» из способов справочника (`essenceWays`), перки и звёзды карточками, Wither и Undead Essence по этажам. Имя моба из NEU с опечаткой («futcracker») берётся из карточки.
- RU: новые гайды Accessories (`guides/accessories-view.js`: линейки и максимум Accessory Power из справочника — `accIndex`, шаги по сумке из `analysis.acc`, «Откуда берутся» по главному способу добычи, путь по этапам, Powers со статами при своём Accessory Power, Tuning Points, слоты Accessory Bag из профиля, цена одного очка) и Reforges (`guides/reforges-view.js`: все reforges по виду вещи из узлов `reforge:*` и рёбер `applies` с ценой применения, reforges на своих вещах, цена камня с применением). Magical Power переименован в Accessory Power (в игре с 15.07.2026), сокращение MP → AP; в словаре старое название осталось подсказкой. Recombobulator 3000 на Hegemony Artifact считается как +12.
- EN: new Accessories and Reforges guides built on the catalog (accessory lines and max Accessory Power, steps from the bag analysis, Powers at the player's Accessory Power, Tuning, bag slots, cost per point; every reforge by item type with stats, stone and apply cost, reforges on the player's items). Magical Power renamed to Accessory Power (MP → AP) across the site.
- EN: Dungeons guide on template v1 (`guides/dungeon-view.js`): floors and Master Mode from the catalog (boss, Catacombs requirement, chest loot, Essence per run), the player's records, average chest income for their floor, stages, loot uses, level unlocks, classes, reward chest rules and floor mechanics checked against the wiki. Essence guide (`guides/essence-view.js`): ways to get each Essence from the catalog, perks and stars as cards, Wither and Undead Essence by floor.
- EN: Rift: the player's Rift gear and stats from `inv.rift` and the catalog (`rift/gear.js`), new view blocks in `guides/rift-view.js` (gear ladders per slot, Riftstalker fight per tier, income in Motes, Rift Time by source, zones, timecharms, shops, Motes methods). The Rift guide is fully on template v1; the Riftstalker guide gains gear, fight and Motes income blocks.
- EN: Slayer tiers checked against the wiki (HP and mechanics for Tarantula and Sven, Vampire Slayer needs Sven Packmaster T3); income per boss is computed for the player's own tier with their Magic Find; manual drop corrections in `catalog/data/drop-facts.json`.
- EN: guides read the catalog (`ctx.catalog`); shared blocks in `guides/catalog-kit.js` (`drops`, `stages` views, level unlocks, drop uses, no-market mode). All six Slayer guides on template v1 (cards, gear chains, drop uses per material, average income per boss). Catalog: wiki drop requirements (`req`) carried over to NEU drops; Atoned Horror Tier V merged into Revenant Horror V.

## 0.4.16

- RU: Essence из сундуков награды Catacombs F1–F7 и M1–M7 (страницы вики «Floor N/Loot», гарантированное количество по сундукам) и из сундуков Kuudra по тирам (Free Chest, у Infernal ещё Paid Chest) — источники `dungeon_chest`/`kuudra_chest` с `perRun`, `count`–`countMax`, `chance: 1`. В «Как получить» — одна строка «от N шт. на F1 до M шт. на M7 за забег».
- RU: Salvage — новый вид источника `salvage` (страница вики Salvaging: вещь → Essence, NPC или Draconic Altar/Archie), один на вид Essence, вещи по выгоде.
- RU: остальные способы Essence словами (`catalog/sources/essence.js`: секреты, Dungeon Hub Race, Crystal Hollows, Garden-визитёры, Fossil Excavator, Critters, Tree Gifts…). Порядок у Essence: сундуки → главные способы → Salvage → прочее → мобы; Essence с мобов Catacombs с одним шансом — одна строка.
- RU: имена вики → id: обычная вещь вместо `STARRED_` (лут сундуков Shadow Assassin, Shadow Fury, Bonzo's Mask, Adaptive шёл на звёздный вариант), «Lost Adventurer (Young)» → Young Lost Adventurer, «Old Dragon» → Old Ender Dragon, Angry Archaeologist; мобы «(Admin)» пропускаются.
- EN: Essence sources: Catacombs reward chests per floor (F1–M7) and Kuudra chests per tier with guaranteed amounts per run, new `salvage` source kind from the wiki Salvaging page, curated ways for the rest (`sources/essence.js`), Essence-specific ordering in `waysFor`. Wiki name resolution prefers non-`STARRED_` items and merges wiki dragon/Lost Adventurer names with NEU mobs.

## 0.4.15

- RU: улучшения вещи для вики с точным приростом (`wiki/upgrades.js`: `wikiUpgrades`, `mergeSet`, `metricFor`, `markSteps`). Метрика по виду вещи: урон удара `(5+Damage)(1+Strength/100)(1+Crit Damage/100)` у оружия, урон и EHP у брони бойца, EHP у танка, урон способностей у мага, Fortune/Speed у инструментов, Magical Power у талисманов. База — типичные статы игрока этапа вещи (`BASE`, пишется в `basis`).
- RU: шаг — прибавка в %, цена, монет за +1% и пометка: `good` (≤0,5 медианы цены за +1%), `bad` (≥2,5), `small` (<0,3%), `core` (свитки Wither, двигатель и бак бура), `situational`. Reforge — лучший из камней и Blacksmith, звёзды +10% в Dungeons (иначе +2%), Master Star +5%, Gemstone Perfect, чары по таблицам вики (`data/enchant-effects.json`, 114 чар). Все чары и reforges с приростом, у питомца — Pet Items и редкость выше, у миньона — топливо и улучшения (% скорости). Сет — шаги четырёх кусков вместе.
- EN: exact upgrade gains for the wiki (`wikiUpgrades`): per-item metric (melee damage, damage + EHP, EHP, ability damage, Fortune/Speed, Magical Power) against typical stats for the item's stage, cost per +1% and good/bad/small/core/situational marks; all enchants and reforges with gains; pet items and minion fuels/upgrades; whole-set merge (`mergeSet`).

## 0.4.14

- RU: лут сундуков Catacombs — главный источник вики (`catacombs_loot`): все сундуки этажа (`chests` — сундук, цена, шанс на ран), лучший сундук и шанс — в самом источнике, `by` — босс этажа. NEU — только то, чего у вики нет. «Дроп» боссов этажей из вики пропускается (он уже в таблице сундуков).
- RU: «Как получить»: один способ на сундук для всех этажей, этажи диапазоном (`floorRanges`: «F5–F7, M5–M7»), босс — только если номер этажа один. Сундук Kuudra — один способ на все тиры (`where: kuudra:Basic, Hot…`, шанс от и до). Этажи у «Убивай …» и на странице моба — тоже диапазоном.
- RU: мобы Watcher в Blood Room (Bonzo/Scarf/Spirit Bear/Livid (Watcher), Undead (Watcher)) и другие с местом только в `spawn_condition`: этажи диапазоном («Floor III–VII» → F3…F7), остров Catacombs. Frozen Adventurer и Woke Golem у вики — те же мобы NEU (`MOB_ALIAS`), без двойников.
- RU: книги в луте Kuudra (`{{Item|Enchanted Book|enchant=…}}`) — книги чар (Fatal Tempo, Inferno, Vitality), а не пустая Enchanted Book.
- EN: Catacombs chest loot comes from the wiki table first (every chest of a floor, best chest and per-run chance, floor boss); one way per chest with floor ranges; Kuudra tiers in one way; Watcher and other condition-only mobs get floor ranges; wiki/NEU mob aliases; Kuudra enchanted books resolve to the actual books.

## 0.4.13

- RU: лут боссов этажей Catacombs — сундук награды, а не дроп. У NEU он записан «дропом» босса (Bonzo…Necron, обычный и Master Mode): теперь это источник `dungeon_chest` с `where: floor:F7|M7`, `by` (босс), ценой сундука и шансом; сундук без пометки «Found in» — самый частый у этого босса, иначе Bedrock Chest (F5–F7) / Obsidian Chest (F1–F4), а вики его уточняет. Лут вики того же этажа не повторяется; «дроп» босса из вики тоже идёт сундуком. Ребро `loot` от этажа вместо `drops` от моба.
- RU: «Как получить» (`waysFor`): сундуки одного этажа (F7 и M7) — один способ «Пройди F7 или M7 → открой Bedrock Chest» с шансом от и до; лут вики по этажам — свой способ на этаж, босс — из графа. Страница босса (`mobPage`) показывает лут сундука, вещь F и M — одной строкой. Старое «Как получить» (`buildObtainGuide`): «Сундук после босса F7 (Bedrock Chest)» вместо «Выбить с Necron».
- RU: этап лута сундуков считается по своему этажу (раньше все шансы шли как с Master Mode): Bonzo Staff — early, Spirit Sword и Shadow Assassin — mid, Wither-броня и Implosion Scroll — late, Necron's Handle — endgame.
- EN: floor boss loot is a reward chest (`dungeon_chest` with floor, boss, chest and price) instead of a kill drop, F and Master Mode kept apart; wiki chest loot and boss "drops" are merged; one "clear F7 or M7 → open Bedrock Chest" way per chest; boss pages list chest loot; stages use the right floor.

## 0.4.12

- RU: ручная разметка снаряжения — 0 (было 136): факты с вики для брони, оружия, снаряжения, питомцев и pet items; требование Forge «Requires HotM N» задаёт этап; броня и снаряжение без подсказок — роль `utility`; факт `agree` — этап сверен, расхождение с Hypixel не флажок.
- RU: способ получения есть у всех вещей обычной игры: 276 материалов разобраны по вики (квестовые вещи, Rift, Garden, Dungeons, Chocolate Shop, Regalia Room, обычные блоки). Факт с `how` даёт способ `obtainment` (`from: 'facts'`) — «Где взять» на вики. Порталы — `anvil` из Portalizer и Travel Scroll, Hub Portal — у NPC. Руны I без лора — «Runic mobs».
- RU: причина без источника из факта не перетирается; новая причина `stranded`. Отчёт: `noSource.byReason`, `modResearch[].names`. Строки фактов переводятся (`stage-facts.json` в i18n DATA).
- EN: manual label queue is empty (wiki facts, Forge HotM requirement, `utility` role, `agree` facts); every normal-play item now has a way to obtain it (276 materials from the wiki, fact `obtainment` sources, portals on the Anvil); `stranded` no-source reason, `noSource.byReason` and `modResearch[].names` in the report; fact texts are translated.

## 0.4.11

- RU: Ironman, Stranded и Bingo без советов про Bazaar и аукцион. Аксессуары (`analyzeAccessories`): цены только у NPC за монеты, способ `other` вместо `ah`/`bazaar`, `npcOnly`. Миньоны (`analyzeMinions`, `o.npcSell`): доход и материалы по цене продажи NPC, `npcOnly`. Культуры (`cropProfits`, `rawValue`): только продажа NPC. Essence: без цены Bazaar и строки «Bazaar — покупка…». Кап Taming: совет без аукциона (`tamingCapPlan({ npcOnly })`). Подсказка «Покупается на Bazaar или аукционе» — не для `noMarket`. Способы `stonks` и `hoppity-rabbits` — `marketOnly`.
- RU: Dark Auction по режиму профиля (`profileMode().darkAuction`, вики): у обычных и Ironman есть, у Stranded и Bingo нет. `buildObtainGuide({ darkAuction })`, `howOf(id, mode)`.
- EN: Ironman, Stranded and Bingo get no Bazaar/Auction House advice: accessories, minions, crops, essence and Taming use NPC prices only; `profileMode().darkAuction` (Ironman keeps the Dark Auction, Stranded and Bingo do not); `stonks` and `hoppity-rabbits` are market-only.

## 0.4.10

- RU: личный слой вики. Кусок профиля `wiki` (`/api/part/wiki`, `wikiMe` в `src/wiki/player.js`): вещи игрока id справочника (питомцы как `TYPE;N`, с Accessory Bag), уровни, SkyBlock Level, Magic Find (итог, источники, баффы на время) и Pet Luck. `pathUnits(cat, kind)` — юниты «Пути по этапам» для отметок «есть». В дропе у питомцев `item.pet`.
- EN: personal wiki layer: profile part `wiki` (`wikiMe`: owned catalog ids, levels, SkyBlock Level, Magic Find with sources and timed buffs, Pet Luck), `pathUnits(cat, kind)` for owned marks on the stage path, `item.pet` on drops.

## 0.4.9

- RU: карточка вики (`itemPage`) отдаёт `chain` — цепочку книги чар на Anvil от самого низкого уровня: сколько штук каждого уровня нужно на одну книгу (`anvilChain`, по источникам `anvil`). Есть у 556 книг.
- EN: wiki item page returns `chain`: the enchanted book's Anvil chain from the lowest level, with how many of each level one book needs (`anvilChain`).

## 0.4.8

- RU: этап вещи — по полному пути добычи, а не по редкости (`src/catalog/stage.js`). Для каждого способа: самый поздний замок (остров, NPC, тир коллекции рецепта, Slayer, этаж, Kuudra, событие, цена, этап каждого ингредиента) и часы игры (количества в дереве крафта, шанс дропа, валюты по часам); долгая цепочка поднимает этап, порог свой для каждого этапа. Требования вещи — нижняя граница, этап Hypixel — проверка. `labels.path` объясняет этап.
- RU: `data/stage-facts.json` — факты с вики для вещей без данных: бейджи Trial of Fire по уровню, Rock и Dolphin по вехам, Kuudra Teeth уже с Basic, Kuudra/Griffin/Armadillo, Rift, Great Spook, Shen. Вещи вне обычной игры (legacy, Bingo, разовые события, `unreleased` — есть в Hypixel, нет в NEU) — без этапа и не в ручной разметке. По редкости осталось 4 вещи (было ~520).
- RU: Essence за престиж брони (Kuudra Hot → Infernal) входит в часы пути: Infernal — ~146 ч, Endgame.
- RU: в путь входят и текстовые данные: требование рецепта текстом («Requires: Spider Slayer 7», «Requires Bone III» — рецепты питомцев), шанс текстом («0.05% per Summoning Eye», «0-0.08%», «per Hit» у Bal), стрельбище Jax; из нескольких способов берётся самый лёгкий по итоговому этапу.
- RU: исправлено: ингредиенты источников с id NEU (`LOG-3`) теперь находят карточку (`LOG:3`); драконы The End — середина игры, а не по уровню 300+; Dark Auction — поздний этап.
- EN: item stage from the full obtain path instead of rarity (`stage.js`): per way, the latest lock and estimated hours of play; long chains bump the stage with per-stage thresholds; item requirements are a floor, Hypixel game stage is a cross-check; `labels.path` explains it. Wiki-checked facts in `data/stage-facts.json`; items outside normal play get no stage. Fixed NEU-style ingredient ids in sources.

## 0.4.7

- RU: «Путь по этапам» на главной вики: ветка «Все ветки» (`all`), питомец — один на все редкости (этап самой ранней), броня — комплектом (показан нагрудником); служебные ветки графа (`accessories`, `pets`, `minions`) в путь и фильтры разделов не идут, вещь без другой ветки — в «Разном». Инструменты получают ветку по типу (лопаты, кирки → Mining), а не по коллекции рецепта; лопаты Diana — ветка события.
- EN: wiki path by stage: an `all` branch, one entry per pet across rarities, armor counted by set; graph meta branches are folded into misc; tools get their branch from the tool type.

## 0.4.6

- RU: вики целиком из справочника (`src/wiki/lists.js`, `src/wiki/world.js`). `wikiHome` — число вещей по разделам, мобы/NPC/острова, «Путь по этапам» (вид → ветка → этап, лучшие вещи по редкости). `itemSection` — короткие строки раздела для фильтров на сайте (редкость, тип, этап, ветки, виды источников, два стата; Supreme → Divine). `mobList`/`mobPage` — уровень, остров, вид (моб, мини-босс, босс, Slayer, данж), шаги «как найти» (появление вместо моба, предмет для призыва и откуда он, призыв, случайный вид, Slayer, этаж), варианты, награда, дроп без повторов группами по шансу. `npcList`/`npcPage` — остров, координаты, ближайший warp, магазин наборами (Squire Helmet…Sword → Squire), обмены. `islandList`/`islandPage` — warp'ы, порталы из других островов, Fairy Souls, мобы группами, NPC, главное с мобов острова.
- EN: the whole wiki from the catalog: `wikiHome` (section counts, world counts, path by stage), `itemSection` (compact rows for site filters), `mobList`/`mobPage` (steps to find or summon, variants, rewards, deduplicated drops grouped by chance), `npcList`/`npcPage` (nearest warp, shop grouped into sets, trades), `islandList`/`islandPage` (warps, portals, Fairy Souls, grouped mobs, NPCs, highlights).

## 0.4.5

- RU: переводы карточки предмета вики: «Прошлый тир», «Следующий тир», время Forge в секундах и днях.
- EN: wiki item card translations: previous/next tier, Forge time in seconds and days.

## 0.4.4

- RU: необычные механики получения в справочнике. Шарды со страниц шардов вики: Hunting (моб, Huntrap, зона, рыбалка с шансом и наживкой, вид `hunt`) и Fusion (пары Special Fusion с числом шардов, Chameleon и ID Fusion, вид `fusion`). Руны II и III — из двух рун уровнем ниже на Runic Pedestal, руна I — где выпадает (лор). Кролики фракций Hoppity (событие `hoppity`, тир фракции). Зелья варятся на Brewing Stand (вид `brew`, рецепт открывает тир коллекции). Скины рюкзаков — косметика. Дыр «как получить» 1 402 → 902.
- RU: что Hypixel API не показывает — у карточки `modResearch` (not_in_api, no_source, brew_recipe, fusion_menu, hunt_spawn, rune_drop, hoppity_faction, mutation_chance), в отчёте `modResearch` — сводка по механикам: что потом читать модом из клиента игры.
- EN: unusual obtain mechanics. Shards from wiki shard pages: Hunting (mob, Huntrap, zone, fishing with chance and bait, `hunt` kind) and Fusion (Special Fusion pairs with shard counts, Chameleon and ID Fusion, `fusion` kind). Runes II and III from two runes of the previous level at the Runic Pedestal, rune I from lore. Hoppity faction rabbits (`hoppity` event, faction tier). Potions brewed at the Brewing Stand (`brew` kind, recipe unlocked by a collection tier). Backpack skins are cosmetic. "How to get" gaps 1,402 → 902.
- EN: what the Hypixel API does not show: cards carry `modResearch` reasons, the report has a `modResearch` summary per mechanic, for the companion mod to read from the game client later.

## 0.4.3

- RU: `src/wiki/` — страница предмета вики из справочника: `itemPage(id, catalog, { price, player, gameMode, lore, abilityText })` — статы по порядку игровой подсказки, слоты гемов, способности (кнопка, описание, урон и мана; «у тебя» — урон с учётом Intelligence игрока), требования с отметками по профилю, «Как получить» (`waysFor`): способы цепочками шагов — дроп похожих мобов одной группой («Ender Dragon»), как появляется моб (Special Zealot из Zealot, призыв дракона глазами), сундук данжа с этажами и ценой, крафт, Forge, NPC с островом, обмен, Kat; звёзды Essence, во что улучшается и куда идёт. Ironman — без цен рынка. `playerFromMember` — уровни игрока для отметок.
- EN: `src/wiki/` — wiki item page from the catalog: `itemPage(...)` with stats in tooltip order, gem slots, abilities (button, description, damage, mana; personal damage with the player's Intelligence), requirements checked against the profile, «How to get» (`waysFor`) as step chains (grouped mob drops, how a mob appears or is summoned, dungeon chests with floors and price, crafts, Forge, NPC with island, trades, Kat), Essence stars, upgrades and uses. Ironman gets no market prices. `playerFromMember` gives player levels for the checks.

## 0.4.2

- RU: способности вещей разбираются у всех вещей с лором NEU (было 291 вещь, стало 1 007): название, кнопка (`button`: right, left, sneak, passive…), описание, базовый урон, мана, кулдаун, Soulflow; урон растёт от Intelligence с `scaling` из Hypixel. Пассивки, бонусы набора и частей, Shortbow — там же (`kind`). Эффекты из описания (`effects`: «Deals +50% damage to Wither mobs.»). Статы, которых нет у Hypixel (Shot Cooldown, Hunting Fortune…), добавляются из лора; имена статов NEU приведены к именам Hypixel. Оружие с уроном способности от 1 000 получает роль mage вдобавок к melee (Aspect of the Dragons, Giant's Sword).
- RU: дыры «как получить»: престиж брони Kuudra (Hot, Burning, Fiery, Infernal — из прошлого тира, Kuudra Teeth и Essence, вид `prestige`), Dark Auction (Midas' Sword, Midas Staff) и дроп Year of the Witch (Frog Legs, Funny Bone…) из лора, текст Hypixel «где взять» как источник (`obtainment`). У вещи без способа получения — причина `noSource`: not_in_api, admin, legacy, limited, bingo, furniture, cosmetic; без причины — настоящая дыра. Неизвестных узлов графа больше нет: репутация Crimson Isle, Boss Collection по этажам, Trophy Fishing, Target Practice, Kuudra, события, уровни SkyBlock и прочие требования — настоящие узлы.
- RU: мутации Greenhouse из вики (40, вид `mutation`): какие растения и сколько посадить рядом, на какой почве, особые условия текстом; Greenhouse открывается на Garden 7. Зелья, руны, шарды, кролики и питомцы больше не помечаются not_in_api: у них есть механики (варка, Runecrafting, Hunting, Hoppity), это дыры.
- EN: abilities parsed for every item with NEU lore (291 → 1,007 items): name, button (`button`: right, left, sneak, passive…), description, base damage, mana, cooldown, Soulflow; damage scales with Intelligence using Hypixel `scaling`. Passives, full set and piece bonuses, Shortbow are included (`kind`). Description effects (`effects`). Stats Hypixel lacks (Shot Cooldown, Hunting Fortune…) are added from lore; NEU stat names are mapped to Hypixel names. Weapons with 1,000+ ability damage get the mage role in addition to melee.
- EN: "how to get" gaps: Kuudra armor prestige (Hot to Infernal from the previous tier, Kuudra Teeth and essence, `prestige` kind), Dark Auction and Year of the Witch drops from lore, Hypixel obtainment text as a source (`obtainment`). Items without a source carry a `noSource` reason: not_in_api, admin, legacy, limited, bingo, furniture, cosmetic; no reason means a real gap. No more stub graph nodes: Crimson Isle reputation, per-floor Boss Collection, Trophy Fishing, Target Practice, Kuudra, events, SkyBlock levels and other requirements are real nodes.

- EN: Greenhouse mutations from the wiki (40, `mutation` kind): which plants and how many must grow nearby, the soil, special conditions as text; the Greenhouse unlocks at Garden 7. Potions, runes, shards, rabbits and pets are no longer marked not_in_api: they have mechanics (brewing, Runecrafting, Hunting, Hoppity), so they count as gaps.

## 0.4.1

- RU: ярлыки не только у снаряжения: вещи из крафта берут ветку и этап у ингредиентов, книги чар — ветку по тому, куда накладываются, и этап по уровню, Trophy Fish — этап по тиру, дроп обычных мобов — по уровню самого слабого моба, Attribute Shards, предметы для питомцев, гемы и камни рефоржа — по виду и редкости. Руны и зелья больше не считаются книгами чар (виды `rune`, `potion`). Тир коллекции «X Minion Recipes» открывает миньона I тира. В отчёте — пробелы ярлыков по видам вещей (`labels.byKind`).
- RU: сверка справочника: семьи NEU (`parents.json`) — это группы вариантов, а не цепочки, поэтому улучшение только там, где растёт редкость или тир, и по возрастанию (было 3 299 связей, половина задом наперёд или между красителями и скинами, стало 2 102). Этап по источнику — самый ранний способ достать вещь, магазин NPC за монеты даёт этап своего острова (Gold Ingot и Magma Cream больше не mid/late), вещь только из крафта — не раньше своего рецепта. Книги чар получают источники из списка «Sources» в лоре NEU (кроме Bazaar) и объединение двух книг на Anvil (виды `lore`, `anvil`): источник есть у всех 764 книг. Рыбалка SkyHanni без сжатых ENCHANTED_* и без дропа морских существ; одинаковые источники склеиваются. Виды `power_stone`, NONE/ITEM у Hypixel → тип из NEU или material, головы BINGO — cosmetic; редкость COMMON, если Hypixel её не пишет; soulbound из лора NEU; требование слеера из лора; броня скилла без атакующих статов — роль скилла, а не tank.
- RU: вики Hypixel SkyBlock как источник фактов (`src/wiki.js`, `src/catalog/sources/wiki.js`, только цифры и названия, без текстов): дроп мобов, которых нет в NEU (с местом и этажом Catacombs), лут сундуков Catacombs (`dungeon_chest`) и Kuudra по тирам (`kuudra_chest`), добыча по местам (`found`: руды, гемы, Crystal Hollows, Glacite) с требованиями зоны, требования входа на острова (Crimson Isle — Combat 22, Crystal Hollows — Mining 12 и HOTM 4, Garden, Rift…), действующие рецепты верстака там, где у NEU рецепта нет. События (`event`): Diana, Spooky Festival, Jacob's Farming Contest; редкие урожаи Garden по броне. Рецепты миньонов слееров и Vampire открывает уровень слеера. Этап вещи из крафта — по рецепту и тому, что его открывает; моб — не раньше своего острова; Blaze и Riftstalker — не раньше mid; покупка у NPC от 10M монет — late, от 100M — endgame (Golden Dragon Egg за 500M). Названия книг из лора («Sharpness VII» вместо «Enchanted Book»), питомцы без «[Lvl {LVL}]», монеты в Forge — цена, а не ингредиент; INK_SACK-2 (NEU) и INK_SACK:2 (Hypixel) — одна вещь; переплавка в печи (Cactus Green, Glass, Stone…).
- EN: catalog audit fixes: NEU `parents.json` families are variant groups, not chains, so upgrade links only where rarity or tier grows, in ascending order (3,299 links, half reversed or between dyes/skins, now 2,102). Source stage is the earliest way to get the item, coin NPC shops give their island's stage, craft-only items are no earlier than their recipe. Enchant books get sources from the NEU lore "Sources" list (Bazaar excluded) and anvil combining (`lore`, `anvil` kinds): all 764 books now have a source. SkyHanni fishing drops compacted ENCHANTED_* and sea creature drops; identical sources are merged. `power_stone` kind, Hypixel NONE/ITEM category falls back to NEU type or material, BINGO heads are cosmetic; COMMON rarity when Hypixel omits it; soulbound from NEU lore; slayer requirement from lore; skill armor without offensive stats gets the skill role instead of tank.
- EN: Hypixel SkyBlock Wiki as a facts source (`src/wiki.js`, `src/catalog/sources/wiki.js`, numbers and names only, no wiki text): drops of mobs missing from NEU (with location and Catacombs floor), Catacombs chest loot (`dungeon_chest`) and Kuudra loot per tier (`kuudra_chest`), gathering by location (`found`: ores, gemstones, Crystal Hollows, Glacite) with zone requirements, island entry requirements, current crafting recipes where NEU has none. Events (`event`): Diana, Spooky Festival, Jacob's Farming Contest; Garden rare crops by armor. Slayer and Vampire minion recipes are unlocked by slayer level. Craft-only stage follows the recipe and its unlock; mobs are no earlier than their island; Blaze and Riftstalker slayers no earlier than mid; NPC purchases from 10M coins are late, from 100M endgame (Golden Dragon Egg at 500M). Book names from lore, pets without "[Lvl {LVL}]", Forge coins are a cost, not an ingredient; NEU X-n and Hypixel X:n ids merge into one card; furnace smelting recipes.
- EN: labels beyond gear: crafted items inherit branch and stage from ingredients, enchant books get branch from what they apply to and stage from level, Trophy Fish by tier, plain mob drops by the weakest mob's level, Attribute Shards, pet items, gemstones and reforge stones by kind and rarity. Runes and potions are no longer classified as enchant books (`rune`, `potion` kinds). "X Minion Recipes" collection rewards now unlock the tier I minion. The report shows label gaps per item kind (`labels.byKind`).

## 0.4.0

- RU: ярлыки вещей в справочнике (`src/catalog/labels.js`): ветка, этап (`game_stage` Hypixel, требования, источник, улучшения, редкость), роль (по типу и статам; стиль оружия — по стату урона), что открывает и «не продавать». Ironman, Stranded и Bingo — режим профиля, а не ярлык вещи: `sourcesFor(id, catalog, gameMode)` оставляет способы получения без рынка, `priceCard` с `gameMode` не берёт цены рынка; поле `ironman` у карточки убрано. У каждого ярлыка — откуда он и уверенность. Ручные правки — `data/labels-manual.json`. В отчёте о покрытии — `labels`: сколько вещей получили каждый ярлык и список «разметить вручную».
- EN: item labels in the catalog (`src/catalog/labels.js`): branch, stage (Hypixel `game_stage`, requirements, source, upgrades, rarity), role (by type and stats; weapon style by damage stat), unlocks and keep/no-sell. Ironman, Stranded and Bingo are a profile mode, not an item label: `sourcesFor(id, catalog, gameMode)` keeps non-market sources, `priceCard` with `gameMode` skips market prices; the card `ironman` field is removed. Each label records its provenance and confidence. Manual overrides in `data/labels-manual.json`. The coverage report gains `labels`: per-label counts and a manual-labeling list.

## 0.3.0

- RU: единый справочник предметов `src/catalog` — первая часть движка прогресса. Раз в сутки склеивает Hypixel resources (items, skills, collections, election, bingo), NEU-REPO и SkyHanni-REPO в одну карточку на вещь: статы и статы по редкости, `game_stage`, требования с типами, гемы и цена слотов, звёзды и их цена, разбор, способности, набор брони. Источники: крафт, кузница, NPC, дроп мобов, Kat и улов рыбалки (Trophy Fish, лягушки, treasure — из SkyHanni). Сразу строит граф: мобы и морские мобы, NPC, острова, warp и точки островов, уровни скиллов и тиры коллекций с наградами, слееры, Catacombs и этажи, HOTM/HOTF, Garden, Kuudra, чары, рефоржи, эссенции, питомцы, миньоны, мэр и Bingo. Отчёт о покрытии (`report`): заполненность полей, вещи без источника, новые ключи Hypixel, неиспользуемые файлы SkyHanni, что изменилось с прошлой сборки. Живые цены к карточке — `priceCard`: рынок, тренд, NPC, себестоимость крафта, цена звёзд и гемов. Загрузка SkyHanni — `src/skyhanni.js`, `getSkillsResource` в `hypixel.js`. Схема — `docs/catalog.md`.
- EN: unified item catalog `src/catalog`, the first part of the progress engine. Daily merge of Hypixel resources (items, skills, collections, election, bingo), NEU-REPO and SkyHanni-REPO into one card per item: stats and tiered stats, `game_stage`, typed requirements, gem slots and unlock cost, star costs, salvage, abilities, armor sets. Sources: craft, forge, NPC shops, mob drops, Kat and fishing catches (Trophy Fish, frogs, treasure from SkyHanni). Builds the graph right away: mobs and sea creatures, NPCs, islands, warps and island points, skill levels and collection tiers with rewards, slayers, Catacombs and floors, HOTM/HOTF, Garden, Kuudra, enchants, reforges, essence, pets, minions, mayor and Bingo. Coverage report (`report`): field fill, items without a source, new Hypixel keys, unused SkyHanni files, changes since the previous build. Live prices per card via `priceCard`: market, trend, NPC, craft cost, star and gem costs. SkyHanni loader `src/skyhanni.js`, `getSkillsResource` in `hypixel.js`. Schema: `docs/catalog.md`.

## 0.2.126

- RU: в Fairy Souls добавлены индивидуальные отметки и подсказки для 18 душ вне списка координат: рыбалка, комнаты Catacombs, Garden, Placeable Fairy Soul, Fairy Mineshaft и Rift. Общий прогресс отделён от ручных отметок; уточнены награды Tia. ID, номера и сохранённые отметки точек не меняются.
- EN: Fairy Souls now includes individual marks and instructions for the 18 souls outside the coordinate checklist: fishing, Catacombs rooms, Garden, Placeable Fairy Soul, Fairy Mineshaft and Rift. Overall progress is distinguished from manual marks, and Tia rewards are corrected. Existing point IDs, numbering and marks are preserved; all 18 additional souls have stable manual mark IDs.

## 0.2.125

- RU: пошаговое улучшение бура перенесено в Mining; сохранены выбор бура и отметки рецептов. Все варианты Omelette распознаются, Blue Cheese и Sunny Side показаны как варианты. Докупка компонентов отделена от полной цены рецепта; деталь другого бура автоматически не расходуется. Coating доступен для DR-X655 и других буров, исправлен счётчик Polarvoid. Процент чек-листа и условный порядок улучшений больше не названы приростом силы и окупаемостью.
- EN: moved personal drill upgrade chains into Mining while retaining selection and recipe marks. Recognize all Omelette variants and offer Blue Cheese/Sunny Side choices. Separate missing-component purchases from full recipe cost without consuming another drill's installed parts. Include Coating for X655 and other drills; preserve Polarvoid counts. Clarify checklist progress and heuristic ordering.

## 0.2.124

- Подбор боевого набора для Slayer и советов учитывает требования предметов: навыки, Catacombs, классы, Slayers, этажи и другие условия Hypixel/NEU. Заблокированные вещи показаны отдельно с требованиями, а броня и сохранённые наборы считаются только по доступным частям.

## 0.2.123

- RU: уточнены ориентиры для двух близких Fairy Souls у Taylor’s Shop. Аудит всех 16 островов: координаты, ID и номера сохранены; тесты проверяют повторы, рассмотренные близкие пары, количество и существующие отметки.
- EN: clarified landmarks for the two nearby Fairy Souls at Taylor’s Shop. Audited all 16 islands; coordinates, IDs and numbering are preserved, with regression checks for duplicates, reviewed close pairs, counts and existing marks.

## 0.2.120

- RU/EN: вход через Discord, локальные отметки гостей и сохранение отметок, избранного и настроек между устройствами. Новость об отметках для всех игроков.

## 0.2.119

- Coflnet: месячная история Bazaar запрашивается через `history?start=…&end=…` вместо отсутствующего `history/month`; 404/410 означают отсутствие внешней истории, свои цены сохраняются. Если рендер иконки недоступен, обычный предмет получает ванильную текстуру; головы и окрашиваемые предметы рисуются клиентом. Отсутствие отдельного файла иконки не считается сбоем сервиса; ошибки маршрутов истории и 5xx по-прежнему видны.

## 0.2.118

- Опрос «Этапы прогресса» (`survey/progress.js`; приглашение на сайте — окно по центру, потом напоминание сбоку): 6 экранов, 23 вопроса; анкета под игрока (`formFor`: строки этажей — только пройденные, «где застрял» — без F7, профиль-пример не выше ступени), снимок профиля к ответам (`snapshotOf`, ступень `tierOf` по SkyBlock Level), проверка ответов (`cleanAnswers`), счётчик и CSV для владельца (`statsOf`, `toCsv`). Переводы EN.

## 0.2.117

- План «Что делать»: цель скилла — ближайший рубеж (`skillTarget`: Combat 15 → Catacombs, Combat 24 → Crimson Isle, Mining 12 → Dwarven Mines, иначе +5), а не максимум; приоритет не растёт от расстояния до максимума.
- Catacombs до F7 — по этажам (`FLOOR_REQ`, fandom: F1 1 … F7 24; Entrance — Combat 15); шаг «Crimson Isle и фракция» только с Combat 24.
- Лестницы `starter-armor` (Hardened Diamond → драконьи сеты, Combat 16 → Superior) и `starter-weapon` (Aspect of the End) до Catacombs 15 без другого снаряжения.
- `isEarly()`: на раннем этапе ниже кап Taming, Booster Cookie, феи (шаг «ещё N до обмена»), HotM/HotF — следующий уровень.
- `mp-cheap`: аксессуары по карману на деньги игрока, остальное строкой «потом».
- Без выбранного Power — шаг «Выбери Power» вместо «Сейчас выбрана .».

## 0.2.116

- Дерево HotM: шаг «взять» больше 6 токенов делится на шаги по ~6 (мостик не отрывается от перка за ним); у перков в шагах `goals` {target, now} — цель и уровень на нынешний Powder (план считается так, будто перки уже взяты); у сборки `powder` {avail, left, need}; мостики из шага «взять» помечены `bridge`, а не «по желанию».
- Деревья HotM/HotF: «взять» + мостики не больше свободных токенов, лишние перки сборки — статус `notoken`; мостик в конце без перка за ним не берётся, лишний токен — перк «по желанию» рядом (`spare`, `spareFor`); Sheer Force в Glacite раньше лёгких перков трупов.
- HotM: лишний токен Hypixel (`mining_core.retroactive_tier2_token`) → `mining.tokenBonus`, у игрока 25 токенов на HotM 10.

## 0.2.115

- Гайд Trophy Fish по «Шаблону гайда v1» (`trophy-view.js`): «в цифрах» с кольцом и `level.hint`, Odger, личный план, Trophy Fish Chance, 18 видов, места и механика плитками, питомцы `petsBlock`. Советы: новые виды кроме двух быстрых — одним шагом, Hellfire Rod только по карману и с Fishing 35+, шаг Hot Bait, Equipment показывает надетые вещи пути Fishing и помечает Fisherman «по желанию».

## 0.2.114

- Гайд Trophy Fish: шаг Equipment не советует Fisherman в слот, где уже есть вещь пути Fishing (`keepFrom` у набора в `EQUIP`). Radiant Fisher — только при Diamond Essence на следующий уровень, с верной ценой остатка до X и пояснением, что это перк рыбалки.

## 0.2.113

- Гайд Mining по «Шаблону гайда v1»: новый `guides/mining-view.js` — «Твоя добыча в цифрах» (кольцо HotM, Powder всего и не вложено, задания, Nucleus, шахты), путь по HotM из 4 этапов, бур/бур для гемов/броня как карточки Equipment, кристаллы, ивенты, питомцы по задачам (`MINING_PET_GOALS`). Порядок блоков: цифры → путь → дерево HotM → задания → Fetchur → снаряжение и питомцы → кристаллы → трупы → ивенты → Fossil → заработок.
- Новые типы блоков `tiles` (карточки-плитки) и `milestones` (вехи с прогрессом): Commission Milestones, острова заданий, советы, Fetchur и Puzzler, Frozen Corpse Milestones, типы трупов, RNG Meter, «открыть скрап или продать», Chisel. `view.note` — короткое пояснение над блоком, полный `note` остаётся для SEO.
- `petsBlock(..., { goals, tip })` — свои задачи питомцев для любого гайда; `checklistTiles(items)` в `gathering-util.js`; `HOWTO_CARDS` + mining.

## 0.2.112

- Гайд Fishing по «Шаблону гайда v1» (`docs/guide-template.md`): у секций поле `view = { type, ... }` для блоков сайта, `rows`/`text` остаются для SEO. Новый `guides/fishing-view.js`: удочка вода/лава с деталями Roddy, reforge и чарами (заменяет `setupSection`), броня, Trophy Fish + награды Odger с «что принести», Sea Creatures по зонам с головами мобов из NEU (`mobHeads`), события, «что продаётся» (цена, тренд, продажи в сутки), способы заработка карточками, коллекции с тиром и наградой следующего. Исправлено «не хватает: .» с пустым списком.
- Питомцы рыбалки по задачам (`PET_GOALS` в `fishing-view.js`): путь питомцев от простого к лучшему с состояниями have/past/next/ahead, предмет питомцу, «по ситуации». `petLadderSection`: поле `groups`.
- `howtoSection`: карточки (`view.type = "howto"`) для гайдов из `HOWTO_CARDS`.

## 0.2.111

- `players.get(..., { peek: true })`: только профиль из памяти, без ожидания Hypixel и без обновления; нет в памяти — ошибка `NOT_LOADED` (409). Для плана покупок: он ждал загрузки профиля вместе со страницей 3–6 с.
- Перевод на английский: строки, переведённые целиком, больше не сбрасываются раз в 10 минут (только при `prepare`), — английская версия не переводит все ответы заново каждые 10 минут.
- Текстуры (`getTexture`): одинаковые запросы ждут одну загрузку, пути и оба хоста (GitHub, jsDelivr) спрашиваются сразу, а не до 6 раз подряд; промах помнится час вместо 10 минут.

## 0.2.110

- Гайд Fishing: блок «Довести сетап» (`setupSection`) — reforge Pitchin' на удочку и Submerged на броню, чары удочки (Angler, Expertise, Lure, Flash, Luck of the Sea, Charm) с отметками по лучшей удочке из профиля, предметы питомцу (Washed-up/Hephaestus Souvenir, Edible Seaweed, Burnt Texts), Flaming Flay и Giant Fishing Rod. Шаги «Что делать»: перековать удочку на Pitchin', дать рыболовному питомцу Souvenir, Flaming Flay с Fishing 47.
- Лестница питомцев: `stageBy`/`whyBy` — этап и описание по профилю. Ammonite (Sea Creature Chance 5 + HotM) — эндгейм с HotM 7, Flying Fish (Fishing Speed) его больше не закрывает, Ammonite закрывает Dolphin. Добавлен Mythic Hermit Crab. Шансы Washed-up Souvenir обновлены по вики (0,5–1,5%).

## 0.2.109

- «Весь сет»: `set.totals` — итог по кускам, которых нет (или по всему сету): материалы на крафт всех кусков (сумма количеств и цен), «скрафтить всё», «купить всё готовым» (`piece.buy`: Bazaar или BIN-лот, без аукциона без лотов) и самый дешёвый способ по каждому куску.

## 0.2.108

- «Весь сет»: цена и способ куска — самый дешёвый из тех, что доступны сейчас (аукцион без лотов и NPC ивента не в счёт: у Angler теперь NPC Fishing Merchant за 100, а не «продают за 23»); у NPC — остров и /warp (`how.where`).
- Музей (`museumItemStatus`): имя сета приходит и без Museum API — в карточке было «Входит в сет : …» с пустым именем.

## 0.2.107

- «Весь сет» (`analysis/armor-set.js`): у куска брони «Как получить» (`buildObtainGuide`) отдаёт поле `set` — все куски сета (по ID с общей базой и слотом из NEU), что из них есть у игрока и где, цена каждого (самый дешёвый способ) и сумма, «докупить», бонус сета по-русски (счётчики не надетого сета убраны), требования надеть из лора (скилл, Catacombs, этаж, Kuudra, слеер, коллекция, HotM — с проверкой по профилю), крафт каждого куска (ингредиенты, цены, требование рецепта) и во что сет улучшается. Новость «Весь сет брони в карточке».

## 0.2.106

- «С возвращением» (`analysis/returning.js`): после возвращения блок виден не больше 7 дней (было 14) и пропадает раньше, если игрок уже заходил в 3 разных дня после перерыва.

## 0.2.105

- План «Что делать» по отзыву игрока: «Без дела лежит» не берёт вещи, которыми пользуются по ситуации (оружие, броня, инструменты, Power Orb, аксессуары, Equipment — по типу NEU и суффиксу id). Шаг про кинжалы Blaze не дублирует шаг слеера, а победы на T2+ считаются владением первой парой. Лестницы целятся в тир по карману (не дороже max(3× монет на руках, 15% networth)), иначе ближайший. Броня Kuudra: цель — тир, где Kuudra уже пройдена и открыта репутацией; иначе шага нет, а в шагах «Kuudra» и «Добери репутацию» сказано, что сначала нужно пройти тир. В «Докупи аксессуары» — сколько аксессуаров в сумке и откуда берутся слоты (API не отдаёт их число). Новость «Советы плана точнее» с переводом.

## 0.2.104

- Слееры (`calc/slayer-ready.js`): у тиров `winP` (шанс победы: оценка по статам весит как 3 попытки, дальше — свои попытки из API, где попытки включают победы), `ttk` (сек, для пройденного тира не больше 15 с) и `xpHour`/`xpHourIfWin` (опыт × шанс / (60 с вне боя + бой)). Урон следующего тира судится по оценке в секундах, а не по одному отношению к пройденному; если прямая оценка набора лучше относительной — берётся она (отношения почти не зависят от вещей). Серия проигрышей больше не режет «посильно» вслепую: только при шансе ниже 60%; 70%+ побед за 3+ попытки — «посильно».
- План: шаг слеера сравнивает тиры по опыту в час («T5 выгоднее, как только будешь побеждать стабильно: примерно в N раза больше опыта в час, но сейчас на T5 0 побед из 6 попыток»; «Попробуй T5», если выгоднее даже с риском), живучесть — в секундах без лечения и урон босса в секунду. Подсказка про Atoned Horror (иммунитет к урону способностей, круги TNT).
- Vampire Slayer: без Globulate Timecharm в Rift Gallery шаг `slayer-vampire` ведёт по цепочке таймчармов до Stillgore Château (следующий таймчарм, как его взять, дорога Barrier Street → Photon Pathway → Deer, гайд Rift); с ним — квест у Maddox. Убрано ложное требование Sven T2 (вики: прошлые слееры не нужны), в гайде слеера то же. Ворота Stillgore Château в `rift/data.js` по вики.

## 0.2.103

- Фон шапки «Обзора»: `hero/bg.js` — готовые фоны `HERO_PRESETS` (night, dawn, day, winter, crimson, end) и своя картинка игрока в data/hero-bg.json по uuid. `getHeroBg(uuid, { self })` отдаёт свою картинку только самому игроку, остальным — последний фон с сайта; `setHeroBg` проверяет id фона и data-URL картинки (WebP/JPEG/PNG до 700 КБ). Новость «Фон шапки можно выбрать» с переводом.

## 0.2.102

- Новость «Новая внешность сайта» (редизайн web: тёмная тема, шрифты Unbounded/Onest, шапка «Обзора» с островом, пиксельные иконки вместо эмодзи) с переводом.

## 0.2.101

- Дерево Heart of the Forest сверено с вики Hypixel SkyBlock: раскладка совпадает, цены уровней в Whispers — формулы вики (`(NextLevel+1)^k`, Timber `(NextLevel+7)^5`, Daily Wishes `200 + 18·NextLevel`; первый уровень — за токен), формулы NEU для HotF больше не берутся (Forest Fisher там со степенью 3.7). Two-for-one — лишний Safari Ticket с Miria's Contest, Daily Wishes — 400/800 Whispers за уровень, Half Empty/Full — +1 Fortune и +0,4 Sweep.
- `hotfTokens(level, center)`: 1 + 2 за каждый уровень после первого, Center of the Forest по 1 (2 за пятый); в секции дерева `tokens.total/free`, план берёт столько перков, сколько свободных токенов (Center of the Forest — без токена).
- Сборки HotF связаны от Sweep и влезают в 21 токен: поле `bridges` (перки-мостики за 1 токен, подпись «для прохода»), убраны перки, до которых не дойти по соседним клеткам. `purchaseOrder(tree, wanted, owned, prefer)` ищет мостик сперва через перки сборки.

## 0.2.100

- Гайд Hunting: раздел David's Cloak поднят наверх (сразу после «Как устроен Hunting») и стал секцией `kind: 'cloak'` для своего рендера в web (`guides/Cloak.jsx`): редкость и лестница Common → Mythic, бонусы сейчас/максимум (`now`), 7 карточек веток (`tracks`: веха, доля до следующей `part`, `near`, `left`, `give`), свёрнутое «Где взять» (`more`). Cloak Improvement — отдельным советом. Короткие подписи веток (`sub`, `icon`) в `DAVID_TRACKS`.

## 0.2.99

- Гайд Hunting: раздел «Как вкачать David's Cloak на максимум» (секция `news: 'david'`). `DAVID_TRACKS` в `guides/hunting-data.js` — 7 веток вех (новые атрибуты, извлечённые осколки, охоты в бою/воде/лесу, ловушки, соль) с порогами и наградами по 30 вехам с официальной вики; `cloakProgress(hunts, stacks)` в `guides/hunting.js` считает взятые вехи, следующую, бонусы сейчас и на максимуме, редкость плаща (Uncommon → Mythic по ветке атрибутов). Совет «Забери David's Cloak», если плаща нет, и ближайшая веха в «Что делать» гайда. Уровень Cloak Improvement (Tortoise Shard).

## 0.2.98

- Ивентовые NPC в «Как получить»: `lib/npc-fixes.js` (`NPC_EVENTS`, `npcEvent`, `yearlyStatus`). У NPC, которые стоят не всегда (Year of the Seal/Pig/Witch, Carnival, Bingo, Harvest Feast, The Great Spook, Cult of the Fallen Star, Gregory, Ludleth, Sirius), первый шаг — предупреждение, в заголовке — когда бывает; для «Year of the …» (раз в 12 лет SkyBlock) — идёт ли сейчас и через сколько дней. Новый ивентовый NPC без таблицы — текст «Only appears…» из NEU. NPC ивента, которого сейчас нет, не попадает в «выгоднее всего». `ctx.now` у `buildObtainGuide`.
- `NPC_COORDS`: 27 NPC, которых NEU держит на старом месте (перестройка Hub 30.01.2026, The Park, Dungeon Hub), — координаты с вики; правятся при загрузке NEU (`neu.js`) и в `items-ru` (`build-db.js`, данные пересобраны точечно).
- `nearestWarp(island, x, z, constants, { carnival })`: `/warp carnival` только для NPC Carnival.

## 0.2.97

- «Подобрать вещи» в окне способа заработка: `market/method-loadout.js` (`loadoutSlots`, `loadoutQuote`, `parsePicks`), `methodLoadout(member, ctx, opts, id, picks)` в `market/methods.js` и `analysis/money.js`. Слоты — шаги `methodCandidates` (бывший `candidates` в `method-upgrades.js`) по новому полю `slot`; с `all` — ещё Flawless-камни, все двигатели получше, 3 питомца, 4 шага Magic Find и броня фарма (лестница Melon → Fermento, цена комплекта). Доход набора тем же `def.compute`, «Собрать лучшее» без вещей, которые дохода не прибавляют (скорость упёрлась в тики). У гемов — тики на блок и сколько Mining Speed до следующего.
- У способа поле `tryable` (есть вкладка), у гемов в расчёте `bestGem`, у шагов улучшений короткое имя `short`. `mergePatch` экспортирован.

## 0.2.96

- Добыча гемов, «С улучшениями»: бур получше (Divan's Drill против нынешнего по базовым статам NEU и числу слотов), Reforge бура и брони (лучший по Mining Speed/Fortune/Pristine из `reforgestones` и кузнеца против нынешнего, броня одним шагом) и питомец (статы `petnums` на Legendary 100 против нынешнего, без перков). `gemMiningStats` отдаёт `petType` и `petStats`.
- Фарм культур: Elephant в «С улучшениями», если Farming Fortune посчитан по профилю (та же модель, что `farmingPet`).
- `methodUpgrades` показывает до 8 шагов. `reforgeFits` из `analysis/item-upgrades.js` экспортирован.

## 0.2.95

- Equipment слееров (`guides/equipment.js`): данжевые вещи (Bone Necklace, Shadow Assassin Cloak, Adaptive Belt, Soulweaver Gloves и Starred) — ступени `alt`: засчитываются, если уже есть, но шагом не советуются. Molten больше не предлагается поверх более сильной вещи. У слееров своя лестница перчаток (без Gauntlet of Contagion), у Manticore Claw дописан Crit Damage.
- `guides/slayers.js`: своя подсказка Equipment под каждого босса (`SLAYER_EQ_NOTE`).
- «Что делать», `equipmentRules`: пустой слот, для которого вещь уже лежит в Wardrobe или хранилище, — новый шаг `gear-equipment-wear` («надень»); Molten и его цена — только на слоты, для которых ничего нет. Убрана неверная строка «для данжей стандарт — Molten».

## 0.2.94

- Добыча гемов, «С улучшениями»: камни в слотах бура и брони до Perfect (`calc/gems.js` `itemGems`, роль mining: Jade — Fortune, Amber — Speed, Topaz — Pristine) и двигатель бура до Amber-polished (+Mining Speed по вики «Drill Engine»). `gemMiningStats` отдаёт `toolItem` и `armorItems`.
- `methodUpgrades`: показываем до 6 шагов, «С улучшениями» (потолок) — со всеми шагами с прибавкой, а не только с показанными.

## 0.2.93

- «Культуры»: в общий Farming Fortune входят аксессуары из Accessory Bag (по строке описания) и лучший питомец для фарма (`farmingPet`: Elephant 1,8 и Mooshroom Cow 1 за уровень). Раньше общий выходил заметно ниже игрового.

## 0.2.92

- «Культуры»: Fortune по каждой культуре (`market/crop-fortune.js`): общий по снаряжению (лучшая часть брони и Equipment на слот из любого хранилища, Farming ×4, Anita ×4) + строка «… Fortune» и Farming Fortune инструмента культуры + Crop Upgrade ×5. `analysis/money.js cropProfits` с профилем отдаёт `ff`, `general`, `wasFortune`, `wasPerHour` и `next` (Crop Upgrade до 9, инструмент до Mk. III с ценой и окупаемостью); `fortune` — свой общий Fortune.
- `flipSet(flips, { capital, orders })`: набор флипов под лимит ордеров Bazaar жадно по доходу на вложенную монету; `BAZAAR_ORDERS`.
- `bitsAnalysis`: `cookie.diff` (Bits печенья через лучший товар минус цена), `cookie.bitsPerDay`, `cookie.perks`.
- Новость «Заработок: культуры, флипы, Пассивное».

## 0.2.91

- Улучшения гемов: прибавка узла с дробью (Mining Master 3 → 10 — «+0,7 Pristine», раньше округлялось до «+1»), Powder — «≈3,6 млн».
- Новость «Окно способа заработка стало нагляднее».

## 0.2.90

- Замена ключа Hypixel без перезапуска: `checkKey(key)` проверяет ещё не поставленный ключ запросом `/counts` (ответ не идёт в учёт API — флаг `sbNoTrack` у fetch), `resetKeyedPause()` снимает паузу 429 старого ключа, `apiStats.keyReplaced(limits)` сбрасывает ошибку старого ключа.

## 0.2.89

- Добыча гемов: в «С улучшениями» — узлы HotM, которые входят в расчёт (Professional, Speedy Mineman, Mining Speed, Gem Lover, Fortunate Mineman, Mining Fortune, Mining Master): прибавка = стат на максимуме − сейчас, цена — Powder. Шаги под игрока (`computed.steps`): инструмент, Mining Speed Boost и перк HotM 10 не советуем, если есть. В списке все 10 гемов, включая Glacite Tunnels.
- `marketNote`: проценты с запятой.

## 0.2.88

- «Твои вещи»: «заменён лучшим» ищет лучшую вещь того же типа во всех хранилищах (буры и луки часто лежат в рюкзаке), движение цен аукциона больше ±30% за сутки и ±50% за неделю — шум самого дешёвого лота (`AH_MAX_MOVE`).

## 0.2.87

- `lib/stalls.js`: первые 3 минуты после запуска (`warmupMs`, перезапуск при автообновлении) — прогрев: замирания и долгие ответы в это время помечены `startup: true` и не идут в `lastHour.stalls`, `lastHour.slow` и «самый долгий ответ»; их число — `lastHour.startupStalls`. В `summary()` добавлены `startedAt` и `warmupMs`.

## 0.2.86

- Новый `market/my-items.js` (`myItems`): «Твои вещи» в «Заработке». Снаряжение без дела в рюкзаках и Ender Chest от 5 млн после налога — заменено лучшим того же типа (бур, кирка, Gauntlet, лук), копия уже в деле или вне лестниц `ladders.json`; Museum, Soulbound, шаги плана и «План покупок» не берём. Движение цен своих вещей за сутки и неделю (живой рынок: AH от 10 продаж в сутки, Bazaar от 100 в сутки; сумма по количеству) и самое дорогое из мешков по расчёту «Что продать».
- `parse/gear.js`: `itemType` экспортируется.
- Новость «Что продать из вещей профиля».

## 0.2.85

- Добыча гемов: Mining Speed Boost учитывается с HotM 1 (уровень HotM в профиле — объект `{ level }`, раньше читался как число, и буст выпадал у всех).

## 0.2.84

- Bank (`analysis/bank.js`): множитель вех Музея (до +72%) по истории банка — `interestMultiplier` восстанавливает баланс перед каждым начислением и делит начисление на расчёт по ступеням; начисление за два сезона делится на 2 (`double` в истории). Ступени и потолки Luxurious (1 млн) и Palatial (1,5 млн) по вики, цена улучшения — монеты + Enchanted Gold Block по живой цене (`opts.blockPrice`).
- Крафт: Midas (`VARIABLE_VALUE`) не попадает в `craftFlips` ни результатом, ни ингредиентом.
- Движение цен: аукцион только от 1 млн и от 5 продаж в сутки, скачки больше ±100% — от 20 продаж в сутки (`AH_MIN_PRICE`, `AH_MIN_SALES`, `AH_BIG_MOVE_SALES`).
- Культуры: `cropProfits(fortune, bps, member)` без своего значения берёт Fortune как «Методы» (`farmingFortuneFor`).
- Bits: Pure Black / Pure White Dye (250 000 Bits), `cookieActive`.
- Новость «Bank, крафт и цены точнее».

## 0.2.83

- «Заработок» по вещам игрока. Новый `market/activity-stats.js`: для добычи гемов — лучший гемовый инструмент по лору из всех хранилищ, броня, снаряжение и питомец из `buildKit` (по Mining Speed, Fortune и Pristine), узлы HotM по формулам дерева; Rough в час = 3600 × 0,7 × блоков/с (max(4, round(30 × прочность / Speed)) тиков, Mining Speed Boost 15 из 120 с) × 4 × (1 + 0,79 × Pristine) × (1 + Fortune / 100). Без инструмента — прежний типичный темп с меткой.
- Слееры и мобы считают по своему Magic Find (`calc/magic-find.js`, подставляет `analysis/money.js`), а не по диапазону 60–200.
- Новый `market/method-upgrades.js`: «С улучшениями» — шаги Equipment из гайда (разница статов по лору), Professional в HotM, Booster Cookie и дешёвые шаги Magic Find, Farming Fortune; прибавка — тот же расчёт способа заново с улучшенным статом. Новые поля способа: `basis`, `luckShare`, `upgrades`, `future`, `futurePayback`.
- Убран неверный риск Crystal Nucleus про потерю кристаллов в лаве.
- Новость «„Заработок“ считает по своим вещам» с переводом.

## 0.2.82

- Перевод ответов API на английский запоминает готовые строки (`tr`, до 50 000, сброс при `prepare` и раз в 10 минут; промах, обрезанный по времени, не запоминается) и готовые объекты ответа (`deep`, WeakMap). На сервере английские `/api/market` и `/api/guides` держали его до 0,3–0,4 с на каждый ответ; повторный перевод того же ответа в локальном замере 50 → 3 мс.
- `players.js`: ранг (`/player`) запрашивается параллельно с профилем, Bingo — параллельно с Garden и музеем, а не друг за другом после разбора: первое открытие нового игрока (`/api/state`, `/api/compare`) ждёт меньше.

## 0.2.81

- «Заработок»: флипы больше не обгоняют реальные способы нереальными цифрами. `katFlips` — доход = прибыль × min(24 / max(время Kat, 1 ч), 15% продаж за сутки) / 24 (раньше прибыль / время Kat: 60 с давали «60 млн/ч»). `upgradeFlips` — пропускает сделки, где прибыль больше цены самого улучшения (наценку дают камни, чары, книги на проданных копиях). Снайп аукциона — одна удачная покупка в 1–4 часа вместо 1–3 в час; Midas Sword/Staff из снайпа убраны (цена зависит от суммы на Dark Auction).
- Новость «Честный доход флипов в «Заработке»» с переводом.

## 0.2.80

- План: Power в Accessory Bag выбирается по боевому набору (`powerBase` в `calc/power.js`: броня из Wardrobe, снаряжение, питомец и оружие из `combatKitView`, без него — лист world плюс лучший меч), а не по надетому сейчас без оружия. Так же считаются Tuning и «что дадут статы от MP».
- `hitGain` всегда учитывает Crit Chance (крит с шансом min(CC, 100%)): Crit Damage не переоценивается при низком Crit Chance.
- Новость «Power подбирается под оружие и питомца».

## 0.2.79

- Гайды: Equipment по занятиям (`guides/equipment.js`: `EQUIP`, `equipPlan`, `equipSection`, `equipNextStep`). Лестницы по слотам Necklace/Cloak/Belt/Gloves сверены с официальной вики: Mining, Farming, Pests, Foraging, Fishing, Kuudra, слееры (с вещами под босса), Dungeons (Starred-версии). Для надетой вещи — reforge под занятие (камни из NEU reforgestones), Recombobulator после верного reforge, Green Thumb / Cayenne; для следующей — требование, цена AH (без рынка — без цены) и рецепт крафта или Forge с запасами из Sacks.
- Секции подключены в гайды mining, farming, foraging, fishing, kuudra, slayer-*, dungeons (карточки `cards`, `news: 'equipment'`) и шаг «Что делать». Старые строки «есть/нет» про Equipment убраны.
- Новость «Equipment по занятиям в гайдах».

## 0.2.78

- Английская версия: перевод новости «Понятная линейка аксессуара».

## 0.2.77

- Английская версия: перевод новой линейки аксессуара в карточке предмета (группы ступеней, прирост, «следующая ступень»).
- Новость «Понятная линейка аксессуара».

## 0.2.76

- Способы заработка в разборе профиля тоже идут шагами: `moneyMethodsSteps` (market/methods.js и analysis/money.js) — генератор с `yield` после расчёта каждого способа, `moneyMethods` проходит его подряд. `analyzeSteps` берёт их через `yield*`, и после обновления цен Bazaar самый долгий кусок разбора у меня 45 → ~15 мс. На сервере оставались замирания 0,3–0,4 с с пометкой «фон: Bazaar».

## 0.2.75

- Английская версия: перевод кнопки «Нравится / Не хочу» в плане, отметок «продать нельзя» (Аксессуары, Вики, Museum) и подсказок «дешевле собрать из своих запасов» (StashSell).

## 0.2.73

- Названия предметов из инвентаря без значков ресурс-пака Hypixel (Private Use Area): у Gold Gift Talisman больше нет мусорного символа перед названием.

## 0.2.72

- Названия питомцев без шаблона NEU «[Lvl {LVL}]»: в «Как получить» (шаг Kat и карточка питомца), `nameOf` рынка, `farmSource`, подсказки `shortObtain`, `collectibles`.
- «Как получить», улучшение у Kat: «Нужен питомец Bee редкости Epic» вместо «Нужен питомец редкостью ниже: …».
- Новость «Названия питомцев без шаблона уровня».

## 0.2.71

- Forge, «Улучшить бур»: `playerDrills(owned)` — все буры игрока (место, число одинаковых, лучший первым); `drillUpgrades` отдаёт `drills[]` с советами под каждый бур (цепочки одной детали считаются один раз), гайд передаёт их в `extra.forge.drills`. `drill`/`parts` — как раньше, для лучшего бура.
- Новость «Можно выбрать, какой бур улучшать».

## 0.2.70

- Forge, «Выгодно ковать»: рецепты, которые куются за секунды (улучшения буров Topaz Drill KGR-12, Gemstone Drill LT-522, Titanium Drill DR-X555/655, Titanium-Infused Fuel Tank, Gemstone Fuel Tank и др., в NEU `duration: 30`), больше не держат слот весь заход: `slotHours` для быстрых рецептов (до 15 мин, `isInstant`) возвращает их собственное время. Новый `slotRate`: в таблице доход в час с учётом спроса (`earn`), строки сортируются по нему; у строк плана есть `instant`.
- `craftFlips`: `durationH` у Forge — настоящая длительность без округления до 0,01 ч (раньше 30 с превращались в «0 ч»); доход в час считается, как раньше, не меньше чем за минуту.
- Новость «Быстрые рецепты Forge считаются верно», переводы.

## 0.2.69

- Короткие числа берут единицу после округления (`src/lib/num-units.js`, `unitIndex`): 999 960 — «1 млн», а не «1 000 тыс.»; так же на границе млн → млрд. Касается `fmtCoins` (items-ru и advisor), `coinsRu` подсказок, `short` гайдов добычи и `shortNum` Slayers.

## 0.2.68

- Разбор профиля не держит сервер: `analyzeMemberAsync` проходит те же шаги, что `analyzeMember` (генератор `analyzeSteps`), но между крупными блоками (аксессуары, снаряжение, заработок, план, гемы, музей, Pet Score, Magic Find) отдаёт ход другим запросам через `setImmediate`. `reanalyze()` и `reanalyzeForPrices()` теперь асинхронные, разборы идут по одному, одновременные вызовы ждут один разбор; время шагов последнего разбора — `analyzeTimings`. `players.js` по умолчанию разбирает чужие профили так же.
- Разбор быстрее примерно вдвое: способы заработка считаются один раз (план получает их из `analyzeMember` и считает с тем же бюджетом, что раздел «Заработок»), линейки аксессуаров (`neuForCalc`, обратная карта в `coveredBy`) и словарь `collectionsFromNeu` запоминаются на справочник NEU.
- `decodeItems`: распаковка gzip в пуле потоков (`zlib.gunzip`), между сундуками профиля сервер отвечает другим.
- Новость «Разделы открываются без подвисаний».

## 0.2.67

- Новый гайд «Зелья и Alchemy» (`src/guides/alchemy.js`, группа skills) по вики (Alchemy, Potions, God Potion, Booster Cookie, Mixins, 28.11.2026): баффы и действующие эффекты игрока, God Potion и Booster Cookie с ценой часа, рост God Potion с Alchemy (`godHours`: 12 + 0,24 ч за уровень), зелья под занятие, прокачка по ценам Bazaar (`xpCostPerMillion`, `brewCost`, `ingredientCosts` — купить или скрафтить), сколько стоек ставить (`standPlan`), где взять ингредиенты (`ING_SOURCES`, `stockUnits` — запас из мешков, `caneFarmPerHour` — фарм Sugar Cane в Garden), варка на продажу, Mixins, автоварка. Ironman/Stranded/Bingo — без цен рынка.
- `auctionKey`: зелья на аукционе получают ключ `POTION_<ЭФФЕКТ>;<уровень>` (splash — по-прежнему `POTION`).
- Новость «Гайд по зельям и Alchemy», переводы.

## 0.2.66

- Выборы мэра (`src/calendar/election.js`, без диска и сети): снимки голосов (`addElection`), тренд доли за 3 ч (`trendOf`), шанс победы (`winChances`: доля + приглушённый тренд, разброс растёт с корнем из оставшихся часов, множитель `sigmaK` подбирается по прошлым выборам со снимками — `calibrate`), история (`historyStats`, `incumbentRuns`, `specialCycle` — правила выводятся из итогов, а не задаются руками), вид `electionView`: кандидаты с голосами, трендом, шансом, «почему», «если победит», пометками «новый» и «сильные перки»; лента «Ближайшие мэры», «когда снова» для каждого мэра (`nextFor`), доля побед, мэр для гайда (`GUIDE_MAYOR`).
- `src/calendar/election-store.js`: итоги и снимки в `DATA_DIR/election-history.json`, `recordElection` из `refreshMayor`, `electionNow` для `/v1/election`. История с вики — `src/calendar/data/election-history.json`: 116 выборов (годы 400–527) с голосами из `Module:Mayor/Elections/ApiData` официальной вики (28.11.2026). По ней: действующий мэр не выдвигается, особый мэр раз в 8 лет по кругу Scorpius → Derpy → Jerry; доля побед считается без лет с особым мэром.
- Новость «Выборы мэра: голоса и шансы», переводы блока выборов.

## 0.2.65

- Телепорты `/warp` и Travel Scrolls (`src/guides/warps.js`) по вики (Travel Scrolls, 28.11.2026): `warpTable(constants)` — для каждого варпа место, редкость свитка (`free` / `RARE` / `EPIC`), откуда свиток, запасной путь (главный варп острова и расстояние по NEU `island_warps`, или проверенная дорога); `warpStatus(entry, { rankId, marks, bingo })` → `ok` / `scroll` / `rank` / `plain`; `hasMvpPlus(rankId)`. `/warp` доступен всем, EPIC-свитки — только с MVP+, в Bingo открыто всё. API не показывает открытые свитки — отметки хранит сайт.
- Гайд «Души и коллекции»: секция «Мои телепорты: Travel Scrolls» (`kind: 'tool', tool: 'warp-scrolls'`, `news: 'warps'`).

## 0.2.64

- Новый гайд «Драконы и Zealots» (`src/guides/dragons.js`, данные `dragons-data.js`, группа combat) по вики (Ender Dragon, Summoning Eye, Zealot, Dragon's Nest, Dragon Armor, Draconic Altar, 28.11.2026): 7 вариантов дракона с шансами, Dragon Weight за глаза и место по урону, главный дроп с порогами и шансами (правка весов 2025/Sep 2), выгода раскладов по ценам (`lootFor`, `averageLoot`, `SCENARIOS`), источники Summoning Eye, шанс Special Zealot, бои игрока. Шаги: Combat 12, лук с Dragon Tracer, продать глаза или класть 4, Ender Dragon Epic → Legendary, Zealuck. Ironman/Stranded/Bingo — без цен.
- Гайд отдаёт `extra.dragons` для своей страницы в web: карточки вариантов, сетка калькулятора вклада (`grid[глаза][место]`: вклад, средний дроп, цена глаз, итог, что открыто), пороги дропа. Секции, показанные карточками, помечены `card`.
- `extras.dragonFight`: убийства и смерти по видам драконов (`player_stats.kills/deaths.<тип>_dragon`), лучший урон, быстрейшее убийство, призвано, своих глаз положено, разбито Ender Crystal.
- Личные шансы: Magic Find со «Снаряжения» + Bestiary «Dragon» (+45/60/75 с 15/20/25 уровня, `dragonBestiary`), Pet Luck (`statSheet`) для питомца, шанс Special Zealot с Enderman 100 и Zealuck (`zealotChance`). `lootFor`/`averageLoot` принимают `luck`, сетка калькулятора отдаёт `chance` — шанс каждой вещи за дракона. Секция «Твоя удача на драконах».

## 0.2.63

- Ивенты майнинга (`src/calendar/mining.js`): факты по 2x Powder, Better Together, Goblin Raid, Raffle, Mithril Gourmand, Fallen Star и Powder Ghast по вики hypixelskyblock.minecraft.wiki (28.11.2026); Gone with the Wind убран в 0.27.2. Что идёт сейчас — открытый трекер Soopy (`parseChEvents`, `createMiningEvents`: не чаще раза в минуту, молчит дольше 10 минут — `null`), `headline` для строки «сейчас».
- `fiestaOutlook(now)` в `calendar/index.js`: идёт ли Mining Fiesta (мэр или министр с перком) и место, проценты и перки Cole на выборах.
- Гайд Mining: живая секция `miningEvents` (новый тип, сайт берёт `/v1/mining-events`) и таблица «Что дают ивенты и что делать». `dailiesOf` отдаёт `mining: true` при HotM > 0.
- Mining Fiesta: убран устаревший «двойной дроп» (календарь, перк мэра, подсказка заработка) — весь срок Cole, +25% Mining Fortune, Refined Mineral и Glossy Gemstone.
- Новости «Ивенты майнинга в реальном времени» и «Верное описание Mining Fiesta», перевод.

## 0.2.62

- «Дела на сегодня»: Fetchur и Puzzler (`src/analysis/daily-npcs.js`) по вики (Fetchur, Puzzler, 28.11.2026). Fetchur — 12 предметов по кругу, с 1-го числа заново, день по Нью-Йорку (`FETCHUR`, `fetchurIndex`, `fetchurRequest`): что просит сегодня и завтра, где взять дешевле (NPC за монеты или Bazaar/AH через `liveCtx`; Ironman, Stranded, Bingo — только NPC), сколько уже есть у игрока. Puzzler — как решать. Оба только с доступом в Dwarven Mines. API не показывает, сделано ли, поэтому у дел новый признак `manual: 'day' | '24h'` и `done: null` — отметку ставит сайт.
- `dailiesOf(m, now, ctx)`: третий аргумент — цены для Fetchur; без `member.daily`, но с `mining` тоже возвращает дела.
- Гайд Mining: секция «Каждый день: Fetchur и Puzzler» (`news: 'fetchur'`) — круг Fetchur по числам месяца с ценами, координаты NPC, решение Puzzler.

## 0.2.61

- Гемы в снаряжении (`src/calc/gems.js`: `gemPlan`, `itemGems`, `gemCandidates`, `kitGemHint`): статы камней по таблице официальной вики «Gemstone/Stats» (качество × редкость, 28.11.2026; Aquamarine — Fishing Speed с 0.22, Talisman of Power — половина стата), какие камни подходят в слот, цена открытия слота (NEU `gemstonecosts`), плата за снятие у Gemstone Grinder. Камень под роль вещи (Onyx вместо Jasper, если Strength больше Crit Damage на треть), качество под деньги (за слот не дороже 1% монет), камни из Gemstone Sack. Слоты Chisel не считаются (перки Fossil Excavator). Ironman, Stranded, Bingo — без цен.
- `gear.gems` в разборе снаряжения (цены покупки Bazaar, статы игрока), шаг плана `gear-gems`; гемы убраны из шага «Доведи снаряжение». `roadmap.js` передаёт плану `buyPrice`.
- Гайды слееров, «Что улучшить в первую очередь»: подсказка про пустые и слабые слоты гемов на вещах набора.
- Карточка предмета: слоты и роли камней из общей таблицы (в Combat-слот подходят Onyx и Opal), стат Perfect в шаге.
- Новость «Какие гемы вставить в снаряжение», перевод блока «Гемы в снаряжении».

## 0.2.60

- Перевод новости «Гайд по Bestiary» для английской версии (без него api падал на тесте новостей /en/).

## 0.2.59

- Новый гайд Bestiary (`src/guides/bestiary.js`, группа combat) и расчёт `src/calc/bestiary.js`: семейства и пороги из NEU `constants/bestiary.json` (28.11.2026 совпали с официальной вики по всем семействам; fandom устарел), уровни по `bestiary.kills`, вехи каждые 10 уровней, незабранные награды (`last_claimed_milestone`), план самых дешёвых уровней до следующей вехи (`cheapestTiers`: убийства × Health моба × место × редкий спавн, без событий).
- Данные вики — `src/guides/bestiary-data.js`: награды уровня (3 × Tier Magic Find и Strength, Farming Fortune у вредителей, Hunting Fortune у существ), Combat XP вех, места спавна и Health мобов, разделы с трудностью доступа.
- `extra.bestiary` для своего вида страницы в web; секции с `bx: true` — те же данные таблицами для общего рендера.
- `magic-find.bestiaryTiers` использует общий подсчёт: существа Hunting берут свои пороги (`bracketSets.CRITTERS`). `neu.js`: запасной путь грузит и `bestiary`.
- Глоссарий и цель Fishing: убран «Sea Creature Chance за Bestiary» (вики не подтверждает).
- Новость «Гайд по Bestiary».

## 0.2.58

- Новый гайд «Taming и прокачка питомцев» (`src/guides/taming.js`, группа skills) по вики (Taming, Pets, Pet Items, Exp Share, Pet Food, Fann, Kat, George, Beastmaster Crest, 28.11.2026): вехи Taming, множители опыта питомца (`XP_FACTORS`) с тем, что есть у игрока, свои питомцы и скилл полного опыта (NEU `pet_types`), Exp Boost (`EXP_BOOSTS`), доля Exp Share (`expShareRate`), тренировка Fann (`FANN`), Carrot Candy (`FOOD`), опыт до 100/200, выгода докачки на продажу (lowest BIN 100 уровня против дешёвого лота, `cheapestXp`), George для капа, остальные Pet Items (`PET_ITEMS`: что дают, где взять, кому подходят; у кого из питомцев уже надет) и совет предмета для каждого своего питомца (`petItemFor`: по типу, уровню и уровню Garden). Шаги: Diana, Exp Boost активному, Taming 10/20, Fann, Exp Share, кап George.
- Сверка текстов про питомцев с вики: подсказка Taming (не «нужен для высоких уровней», а Kat и +1% опыта), кап Taming в `CAP_RAISE` (10 питомцев George, а не «любые новые типы»), перк Sharing is Caring (ещё 2 слота Exp Share и +10%, было «3 слота»), совет `pets-level` про слот Exp Share. Таблица «Питомцы по этапам» ссылается на гайд Taming.
- «Питомцы по этапам» (`petLadder`): режим профиля, деньги и наличие рынка берутся из `ctx.adv` — раньше в гайдах деньги считались нулём (любой платный питомец «дорого») и Ironman видел цены аукциона.

## 0.2.57

- Гайд Mining: Commissions и Commission Milestones (`src/guides/commissions.js`: `COMMISSION_MILESTONES`, `COMMISSION_AREAS`, `commissionState`, `commissionsToNextHotm`, `commissionGuide`) по вики (Commissions, Emissaries, King, Royal Pigeon, Queen Mismyla, Heart of the Mountain, 28.11.2026). Таблица шести вех (`news: 'commissions'`), острова с Emissary, опытом HotM, Powder и быстрыми заданиями, чек-лист «Commissions быстрее» (слоты, Royal Pigeon / Queen Mismyla, King Talisman).
- Шаги: «Забери награду за Commission Milestone N», «Четвёртый слот заданий: Core of the Mountain → 3», «Royal Pigeon». Шаг «Подними HotM» и совет плана считают, сколько заданий до следующего уровня.
- Прогресс только по выбранному профилю: `mining.commissionMilestone` — забранная веха из `objectives.tutorial`, `mining.commissionsDone` — `mining_core.commissions_completed`, если API его отдаёт. Общее по аккаунту достижение Hard Working Miner не используется (смешивало бы профили); без числа по профилю гайд пишет «не меньше N» по забранной вехе.
- Новость «Гайд по Commissions».

## 0.2.56

- Гайд Dungeons: загадки, секреты и счёт (`src/guides/dungeons-rooms.js`) по вики (Catacombs Puzzle Rooms, Dungeon Secrets, Dungeon Score, Dungeon Blessing, The Watcher, Mimic, 28.11.2026). 10 текущих загадок карточками с решением (`PUZZLES`), таблица счёта по этажам из API (`best_score`, рекорд S+, норма секретов, лимит времени), разбор 300 очков, секреты, Blood Room и The Watcher, блессинги. Шаг «Добейся S+» на лучшем этаже.
- Интерактивные секции `kind: 'tool'`: калькулятор счёта (`SCORE_FLOORS`, `dungeonScore` по формулам Dungeon Score) и помощники для загадок (`WEIRDOS` — все 18 фраз Three Weirdos, `QUIZ` — вопросы и ответы Oruo).
- Новый тип секции гайда `cards` (карточки с «Подробнее»), описан в `src/guides/README.md`.
- `wiki/watch.js`: страницы вики гайда Dungeons, дата сверки по гайду (`VERIFIED_BY_GUIDE`).
- Глоссарий: S+ и Secrets уточнены, новые — загадки, Blood Room, The Watcher, Mimic, Blessing.
- Новость «Загадки и секреты Dungeons».

## 0.2.55

- Новый гайд «Enchanting и Experiments» (`src/guides/enchanting.js`, группа skills) по вики (Experiments, Experimentation Table, Metaphysical Serum, Enchanting, 28.11.2026): ставки Superpairs, Chronomatron и Ultrasequencer (`SUPERPAIRS`, `CHRONOMATRON`, `ULTRASEQUENCER`, `runXp`), заряды и докупка за Bits (`RESETS`), как играть, что продаётся, Metaphysical Serum и RNG Meter, уровни Enchanting, зачарования по слотам (`ENCHANTS`). Шаги: пройти Experiments сегодня, играть на открытой ставке, следующий уровень, Serum, Guardian.
- `extras.experiments`: `top` — самая высокая ставка, на которой играл (по `attempts_N`/`claims_N`), `claims` — всего наград Superpairs.
- «Дела на сегодня»: Experiments — «игры стола», а не «столы», ссылка ведёт в гайд.
- Совет Enchanting без Bookshelf Power (убран из игры в 0.26.1).
- Фикстура: данные экспериментов и Serum.

## 0.2.54

- Гайд Mining: блок Fossil Excavator (`src/guides/fossil.js`) — как открыть Suspicious Scrap, формы шести окаменелостей с процентом «Fossil Excavation Progress», сданные Dr. Stone (`gather.fossils`), выгода «открыть или продать» (`excavatorValue`: веса лута с вики, но забирается только откопанное — заряды, Citrine, Onyx, Aquamarine, Peridot из гемов Chisel через `chiselGems`) и Chisel игрока. Шаги «Скрап выгоднее продать / открой», «Сдай Dr. Stone» (только те окаменелости, что лежат у игрока), «Улучши Chisel».
- Новый тип секции гайда `shapes` (фигуры на сетке), описан в `src/guides/README.md`.
- `mining.fossilDust` убран: с апреля 2026 Fossil Dust заменён на Fossil Essence (`essence.FOSSIL`).
- `enrichGuide`: секция-дерево (`rows` — число рядов) больше не роняет подсказки по тексту всего гайда Mining.
- Способ «Glacite Mineshaft»: уточнено, что скрап открывают ради окаменелостей, а не монет.

## 0.2.53

- Гайд Mining: Frozen Corpse Milestones (`guides/corpses.js`: `CORPSE_TYPES`, `MILESTONES`, `RNG_METER`, `milestoneState`, `corpseGuide`) по вики «Frozen Corpses» / «Grandpa Wolf» (28.11.2026). Таблица 7 вех с прогрессом по `glacite_player_data.corpses_looted` (`news: 'corpses'`), таблица трупов с Glacite Powder и очками RNG Meter, таблица целей RNG Meter с монетами за труп.
- Шаги: «Забери награду за веху у Grandpa Wolf» (веха пройдена, а Organ Donor нужного уровня нигде нет), «Frozen Corpse Milestone N» с ценой недостающих ключей; дороже трети денег — «На потом», перки Gifts from the Departed / Dead Man's Chest и ключи в инвентаре — в совете.
- «Заработок», Glacite Mineshaft: таблицы лута по патчу 0.24.2 (веса редких предметов по вики), броски 4,5 / 5,5 / 6,5 вместо 3, 2,5 трупа на шахту. Экспорт `CORPSES` (+`rolls`, Vanguard), `CORPSES_PER_SHAFT`; `CORPSE_ROLLS` убран.
- Глоссарий: Frozen Corpse Milestones, Grandpa Wolf; `curated-ru`: откуда Organ Donor Talisman/Ring/Artifact и Shattered Locket.
- Новость «Frozen Corpse Milestones в гайде Mining».

## 0.2.51

- Гайд майнинга: чек-лист «Другие кристаллы: для Perfect-гемов» (Jasper, Ruby, Opal, Aquamarine, Peridot, Onyx, Citrine) — где искать и что найдено по `mining_core.crystals`.
- `guides/crystals.js`: справочник 12 Gemstone Crystals (где искать) и `crystalFound(member, key)`. «Как получить» (`costTree`, `buildObtainGuide`): кристалл в рецепте Perfect-гема — «найден / не найден · где искать» вместо «нет цены и рецепта», у карточки кристалла первым способ «Найти кристалл».
- Новость «Кристаллы для Perfect-гемов в гайде».

## 0.2.50

- Гайды: «Питомцы по этапам» (`src/guides/pets.js`: `PET_LADDERS`, `petLadderSection`, `petNextStep`) в Mining, Farming, Foraging, Fishing, Trophy Fish, слеерах (свой босс), Dungeons (свой класс), Kuudra и Crimson Isle. Старт → средний → эндгейм с живой ценой AH, шансом выпадения и источником (fandom, NEU, 28.11.2026). Питомец той же цели ступенью выше закрывает младшего; в добыче стартовых не советуем после первого среднего; шаг плана — только по карману (30% монет), без рынка — по монетам NPC; Bingo без эндгейма; питомцы событий в план не идут. Старые таблицы питомцев в Mining, Farming, Foraging и строки питомцев в Fishing заменены.

## 0.2.49

- Дерево HotM: сборка `mithril` («Mithril и Titanium»): Titanium Insanium, Metal Head, Strong Arm, Precision Mining, Mining Speed Boost, Luck of the Cave, Sky Mall (×5 Titanium на день). Mithril и Titanium — Dwarven Metals (NEU), поэтому перки металлов сверху дерева.
- `peel` (что снять при перестановке): сначала лишние перки, «по желанию» (Sky Mall и др.) — только если лишнее не снять; после каждого снятия снова с лишних.
- Секция дерева HotM в гайде Mining: `news: 'hotm'` для ссылок из новостей.

## 0.2.48

- Гайд «The Forge» (`guides/forge.js`, вид `extra.forge`): слоты из `gather.forge` с временем готовности (Quick Forge учтён), выгодные рецепты под ритм заходов 4/12/24 ч (`forgeProfitPlans`: слот занят `ceil(длительность/ритм)·ритм`), цели под 🔒, цепочки деталей бура (`drillUpgrades`, `forgeChain`: вычитает запасы из хранилищ, Sacks и деталей на бурах, считает время по слотам и длинной ветке, цену материалов и готового).
- Ironman/Stranded/Bingo: в гайде вместо цен — «Что ковать для себя» (`forgeForSelf`).
- `guideCtx`: новые `deps.market` (MarketCtx) и `deps.collections`.
- `craftFlips`: поле `hotm` (уровень HotM из рецепта) для колонки в «Заработке».
- Шаг 3 гайда Mining ведёт в гайд The Forge (`link` у шага); новость «Гайд The Forge».

## 0.2.47

- «Где XP дешевле» (`sbxpPlan`, опция `collections`): Collections считаются тем же `analyzeCollections`, что раздел «Коллекции» (кооп и максимум из справочника). Было 2696 / 2696 против 3172 в разделе.

## 0.2.46

Проверка на профиле очень сильного игрока: где сайт считал сделанное несделанным или советовал лишнее.

- `bestKit`: кинжалы Blaze узнаются по id (в лоре у них «SLAYER SWORD», не DAGGER). Раньше свои кинжалы игрока никогда не попадали в расчёт: «нет кинжала» и «пока нет: расчёт сделан так, будто пара уже есть» при Pyrochaos и Deathripper в хранилище.
- `kuudraUpgradePlan`: если в слоте гардероба с частями Kuudra недостающая часть — другая броня (Warden Helmet), её не советуем докупать, а сравнение с готовым сетом идёт по тем частям, что игрок носит.
- `petRules`: у ключевого питомца есть `alt` — Golden Dragon закрывает Ender Dragon.
- `computePetScore`: Special и Very Special (Phoenix) считаются как Common — так совпадает с числом из игры.
- `petScoreMf`: пороги до 500 (+13) из таблицы SkyCrypt; в NEU таблица обрывается на 325 (+10), и раздел «Снаряжение» показывал +10 при 485 очках.
- `analyzeAccessories`: Recombobulator переходит на улучшенную версию аксессуара — прирост MP у апгрейда рекомбнутой младшей версии считается от рекомбнутой старшей (как шаг «tier»). Раньше план не видел дешёвых апгрейдов, которые есть в разделе «Аксессуары».
- `minionRules`, `collectionRules`, карта прогрессии: в коопе уникальные крафты миньонов и количество в коллекциях общие. Раньше план советовал «49 крафтов до 20-го слота» при 713 крафтах коопа и коллекции при 90/90 максимальных.
- `analyzeCollections`: тир не выше максимума справочника (было «801 / 793»).
- Музей в плане и карте считает вещи из экипировки гардероба, как раздел «Музей» (было 7 предметов и +125 XP против 9 и +143); экипировка гардероба — «в ходу».
- Chocolate сверх предела из таблицы — «у потолка фабрики», без «67 млрд из 60 млрд»; «Не тронуты 0 островов» не пишем.
- Abiphone в «Где XP дешевле»: максимум не меньше набранного (было «700 / 490»).
- Заработок: Mythological Ritual идёт и при министре Diana с этим перком; капитал считает и личный Bank.
- Новость «Точнее советы для сильных профилей».

## 0.2.45

- `slayerPlan`: тир с 5+ победами — опора «уже проходишь», даже если оружия под него не видно (кинжалы Blaze не в API); сравнение тогда идёт по расчёту с парой кинжалов. Раньше T2 без побед при пройденном T4 выходил «нет кинжала · пока не потянуть».
- Гайд Blaze: младшие пройденные тиры показывают набор тира фарма (и кинжалы старше), «Кинжалы по тирам» не советуют покупать пару, если есть сильнее или её тир уже пройден.
- Новость «Гайд Blaze верно оценивает младшие тиры».

## 0.2.44

- `getAvatar` рисует голову сам из скина Mojang (`headFromSkin`: лицо + второй слой, правило старых скинов 64×32); mc-heads.net — только запасной путь, его ответ живёт в кэше 10 минут. Раньше mc-heads иногда присылал голову Steve, и она держалась 6 часов. Кэш — новые файлы `head_*.png`.
- Новость «Головы игроков — по их скину».

## 0.2.43

- Museum и Pet Score без рынка (Ironman, Stranded, Bingo): цены NPC за монеты (`npcCoinPrice`) вместо AH. `museumPage(m, { items })` и `analyzeMember` ставят `npcOnly: true`; у Pet Score нет варианта «питомец максимального уровня» с AH.
- Новость «План для Bingo и Stranded»: пункт про Museum и Pet Score.

## 0.2.42

- `makeBuy(prices, { soldStats })` в `market/quote.js` (перенесён из api): если BIN-лотов нет, но за неделю были продажи — цена по медиане продаж с `noLots: true`. «Как получить» показывает «Купить на аукционе» и для таких вещей (Master Skull и т. п.), шаги без «самый дешёвый сейчас».
- Шаги дропа с Master Mode: «Catacombs 24 и пройденный F7 — без него Master Mode закрыт».
- Новость «Покупка на аукционе в „Как получить“».

## 0.2.41

- Словарь подсказок: COMMON-аксессуары из одного слова (Runebook) — ссылки; знаки ™ ® © не мешают (`InfiniPot™`, `InfiniVacuum™ Hooverius`: словарь хранит имя без знака, `findPhrases` пропускает знак между словами).
- Питомцы в шагах плана (`pets-missing`, кап Taming, `pets-level`, Pet Item) пишутся «X Pet» (`petName` в `advisor/lib/util.js`), чтобы ссылка вела на питомца, а не на моба.

## 0.2.40

- Bingo: `bingoGoalsLeft(resp, event)` в `lib/live-status.js` (цели ивента с `lore`), `member.bingoGoals` у профиля Bingo, шаг плана `bingo-goals` (`bingoRules`).
- Stranded (`island`): шаги про Dungeons, Kuudra, Crimson Isle, Rift, HOTM, HOTF и их снаряжение убираются из плана (`STRANDED_AWAY`).
- Новость «План для Bingo и Stranded».

## 0.2.39

- «План добычи» (`roadmap/farm.js`, `buildFarmPlan`, `farmSource`): для профилей без рынка — шаги плана по важности, у каждой вещи где взять (NPC с островом, ценой и координатами, крафт с материалами «есть / нужно», Forge, дроп с мобом, островом и шансом). Правки игрока — в той же корзине, что «План покупок» (`farmSkipKey`).
- Новость «„План добычи“ для Ironman».

## 0.2.38

- `analyzeCraft(member, { buy })`: с ценой покупки (обычный профиль) вещь остаётся, только если докупить недостающее дешевле готовой; у неё `buyCost`, `missCost`, `saving`, список по `saving`.
- Новость «Что продать»: пункт про «На что потратить».

## 0.2.37

- Словарь подсказок (`guides/refs.js`, `guides/terms.js`, `glossary.js`) полнее:
  - ресурсы всех коллекций (`collections/data/resource.json`) — ссылки, даже COMMON из одного слова: Wheat, Melon, Mushroom, Sunflower, Moonflower, Emerald…; культуры убраны из `STOP`;
  - питомец из одного слова — ссылка на питомца, если в NEU нет моба с тем же именем (Megalodon, Griffin, Hedgehog, Tarantula); Pet Score в плане пишет «Wolf Pet»;
  - NPC Рифта (`(Rift NPC)`), NPC от трёх букв (Kat), «Maddox the Slayer» и по «Maddox»;
  - зоны Рифта (`rift/data.js`) и зоны Galatea, Dwarven Mines; гемы (Ruby… Peridot); Desk, SkyMart, Plots, фракции, Fallen Star, Fusion Machine, SkyBlock Menu; Fig/Mangrove/Helix/Hunter Fortune;
  - семейства снаряжения одним словом: Lasso, Fishing Net, Black Hole, Hunter Armor.
- Новость «Больше названий открываются нажатием», переводы en.

## 0.2.36

- `canSellCopy` и в аксессуарах: у своих аксессуаров флаг `sellable`; доплата за следующую версию (шаг `tier`, `upgradeFrom`, `acc_upgrade` в `planItemUpgrades`) без вычета младшей версии из Museum или Soulbound.

## 0.2.35

- `lib/item-props.js`: `canSellCopy(it)` — экземпляр, сданный в Museum (одолженный обратно), и Soulbound / Co-op Soulbound продать нельзя. «Без дела лежит» (`money-idle`) и «Что продать» такие вещи не советуют.
- Новости «Что продать из своих запасов» и «Вещи из Museum не советуют продать».

## 0.2.34

- «Что продать» (`stash/sell.js`, `analyzeSell`): вещи из инвентаря, рюкзаков, Ender Chest и мешков — где выгоднее продать (Bazaar, AH или NPC), «сразу» и «подождав», после налога (`ahNet`, `BAZAAR_TAX`); лишние копии снаряжения; нужное плану — в `keep`; без рынка — только NPC и `noNpc`.
- «На что потратить» (`stash/craft.js`, `analyzeCraft`): вещи из плана, на которые уже есть часть ресурсов по рецепту, и чего не хватает.

## 0.2.33

- Ещё варианты для профилей без рынка (Ironman, Stranded, Bingo):
  - `buildObtainGuide(id, { noMarket })`: без Bazaar, аукциона и Dark Auction, в дереве ингредиентов — только NPC и добыча;
  - `sbxpPlan(m, { noMarket })`: Magical Power, Pet Score и Museum без цены за XP;
  - `magicFind(m, { noMarket, obtain })`: шаги без цены NPC остаются с подсказкой «где добыть»;
  - `state.analyzeMember`: Magic Find по ценам NPC, сундуки данжей — по ценам продажи NPC (`npcOnlyCtx`).
- Переводы en для новости и текстов 0.2.32.

## 0.2.32

- Варианты для профилей без рынка (Ironman, Stranded, Bingo), обычный профиль не меняется:
  - новый `lib/npc-shop.js`: `npcCoinOffer` (самое дешёвое предложение NPC только за монеты), `obtainHint` (одна строка «купить у NPC / скрафтить / Forge / выпадает с»);
  - план: опция `obtain` у советчика (`analysis/roadmap.js` передаёт `obtainHint`), `ctx.market`/`ctx.mode`; «Купить: X» → «Купить у NPC …: X — ~цена» или «Добыть: X — где»; цена шага — только если всё продаёт NPC; «монеты» → «нужно добыть»;
  - свои тексты правил без рынка: Booster Cookie за Gems, кинжалы Blaze, броня Kuudra (только улучшение), Rift Prism, Recombobulator, питомцы, миньоны, коллекции, Museum, советы Alchemy/Carpentry;
  - аксессуары (`mp-cheap`) без рынка: из всех недостающих, по порядку NPC → крафт → Forge → дроп, с подсказкой где взять;
  - «Заработок»: `npcOnlyCtx` — покупка только у NPC за монеты, продажа NPC без налога (`buyPrice`/`sellValue` с `ctx.npcOnly`).

## 0.2.31

- Переводы для нового вида «Плана покупок» (web): бюджет с полосой, «+ Своя вещь», строки списка.

## 0.2.30

- Перевод новой легенды тиров на странице «Миньоны» (web).

## 0.2.29

- `coopShared`: уникальные крафты миньонов — объединение `crafted_generators` всех, кто был в коопе, включая ушедших (`deletion_notice`), как в игре и у SkyCrypt / SkyHelper. Коллекции и `members` — по-прежнему только нынешние участники. Если остался один участник, но ушедшие что-то крафтили, `coop` = `{ members: [он], collections: null, minions }`; «кооп» в миньонах, коллекциях и гайде показывается только при `members.length > 1`.

## 0.2.28

- `inv.apiDisabled` верен и тогда, когда Hypixel присылает `inventory` только с Sack of Sacks (`bag_contents.sacks_bag`): так выглядит выключенный Inventory API. Раньше проверялось лишь отсутствие `inventory`, и сумка аксессуаров читалась как пустая.
- `analyzeAccessories` при выключенном Inventory API отдаёт `hidden: true`, пустые `list`/`missing`/`steps` и `highestMp` (наибольший MP из `accessory_bag_storage`) — без плана «купить всё с нуля».

## 0.2.27

- «Как получить»: ингредиенты рецептов (крафт, Forge, NPC, Kat) берутся из всего, что есть у игрока — инвентарь, рюкзаки, эндер-сундук, гардероб, Accessory Bag, мешки, питомцы — а не только из Sacks. У строки `from` — где лежит («рюкзак 1»); «выгоднее всего» считается по тому, что осталось докупить.
- Новый `lib/owned.js` (`whereOwned`, `ownedCount`, `ownedPool`, `takeOwned`) — один источник «что у игрока есть»; `roadmap/cart.js ownedCount` идёт через него.

## 0.2.26

- Шаги плана отдают `catKey` — категорию без перевода (в SKIP_KEYS переводчика): «Нравится / Не хочу» не теряется при смене языка.
- Панель «Сервер»: 404 у файловых хостов (GitHub, jsDelivr) — ответ, а не сбой (иконки ищутся перебором путей).
- «С возвращением»: «Активности в SkyBlock не видно N дн.» вместо «не заходили» (метки активности видят не всё).
- Видео про Fairy Souls подписано «227 из 289».

## 0.2.25

- Шаг плана «Booster Cookie»: +10 Magic Find, как после реворка 0.27.3 (было +15; в блоке Magic Find уже +10).

## 0.2.24

- «С возвращением»: метки активности профиля (parse/activity.js) вместо пустого last_save, перерыв 30+ дней и что нового (analysis/returning.js).
- «Дела на сегодня»: Experiments, квесты Crimson Isle, Matriarch, Garden Visitors по меткам API, сброс в полночь по Нью-Йорку (analysis/dailies.js).
- «Дешёвый SkyBlock XP»: XP по категориям и цена за 1 XP (analysis/sbxp.js, данные NEU sblevels/misc); museumSummary.best.
- Сундуки данжей по открытым этажам: Bedrock/Obsidian, Dungeon Chest Key, Kismet Feather (dungeonChests в market/methods/combat.js).
- «Как получить»: запасы из Sacks в дереве крафта (have/need/rest, fromStock).
- analyzeMember отдаёт returning, dailies, sbxp, chests; новости и переводы.

## 0.2.23

- Magic Find после реворка 0.27.3 (`calc/magic-find.js`): источники MF игрока, что взять дальше по цене за 1 MF, временные баффы, что не видно в API, MF на отдельных мобов и Bestiary. В разборе — `analysis.gear.mf`.
- В профиле `bestiaryKills` (убийства по мобам Bestiary), в `/api/state` не уходит.
- Новость «Magic Find по новым правилам».

## 0.2.21

- `roadmap/cart.js`: план покупок с правками игрока — убрать шаг, добавить свою вещь (`applyCartOp`), подсчёт с вычетом того, что уже есть (`buildCart`, `ownedCount`), хранение у владельца (`getCart`/`setCart`, data/roadmap-cart.json). Купленное уходит само.
- `advise().summary.perHour` — лучший активный заработок в час (`bestPerHour`), для «когда хватит» в плане покупок.
- Новость «План покупок можно править» и перевод для /en/.

## 0.2.18

- Английский перевод кнопки и карточки Discord на сайте.

## 0.2.17

- Рыбалка после апдейтов 2025: Sea Emperor заменён на The Loch Emperor (Moonglade Marsh), добавлены существа Galatea, Torrhus Canyon, Lotus Atoll, новых Хотспотов и Mithril Grubber; Nutcracker — Fishing 28.
- Советы по рыбалке и Foraging без устаревшего: опыт по уровням вместо «лучше всего лава» для всех, Sloth и топоры Galatea вместо Monkey, HotF через задания Hina и Whispers; Thunder Fragment вместо Thunder Shards в тексте.

## 0.2.16

- Новость «Бот Sky Guide в Discord» и её перевод для /en/.

## 0.2.15

- Убрана новость «Роль Verified в Discord»: владелец решил не выпускать её.

## 0.2.14

- Новость «Роль Verified в Discord» и перевод страницы /discord (привязка Discord к нику, api) для /en/.

## 0.2.13

- `calendar/announce.js`: `dueAnnouncements(now)` — какие объявления событий пора отправить в Discord (Jacob и Dark Auction за 5 минут, большие события года и Fishing Festival за 10, открытие выборов, новый мэр с министром, Fire Sales). Только по уже загруженным выборам и Fire Sales, без своих запросов к Hypixel.
- `calendar/jacob.js`: культуры конкурсов Jacob из открытого расписания elitebot.dev (`createJacobCrops`), запрос раз в год SkyBlock.
- `calendar/index.js`: `fireSalesList()`.

## 0.2.12

- Лестницы снаряжения получили `style` (bow / melee / mage). Новая лестница `dungeon-melee-weapon` для Berserk: Livid Dagger / Shadow Fury (F5) → Giant's Sword (F6) → Dark Claymore (M7); требование `masterFloor`.
- Меч против слеера (Revenant, Voidgloom) при луке Juju/Terminator опускается на 15 и поясняет, что лук — свой стиль. Кинжалы Blaze не трогаем: они обязательны.

## 0.2.11

- Перевод новости «Советы плана стали точнее» для /en/ (api-тест seo падал на русском тексте).
- Лестницы снаряжения: «Купить: … на Auction House» вместо «(Bazaar или аукцион)» — оружие и броня на Bazaar не продаются.

## 0.2.10

- Советчик: `hitGain` учитывает Crit Chance, если прибавка его меняет (смена Power Fortuitous → Bloody больше не даёт +139%); в шаге — предупреждение о падении Crit Chance.
- `tuningPoints` = MP / 10: Accessory Enrichment очков Tuning не даёт (ложный шаг «распредели Tuning» у игроков со всем распределённым).
- Booster Cookie: +15 Magic Find (было +10). Kuudra: «фарми Infernal», а не «переходи на Infernal» при сотнях заходов. Коллекции: «до тира N из M осталось …» вместо двусмысленного «тир 10/10».
- Культуры в Crop Upgrades по-английски. Лестница фермерской брони: + Helianthus. Ключевой питомец Farming — Mooshroom Cow вместо Elephant. Final Destination Armor не советуется при Enderman 9.

## 0.2.9

- Новость о Discord-сервере Sky Guide (с переводом).

## 0.2.8

- `knownStatus(uuid, maxAge)` в `live.js`: онлайн из недавней проверки (5 минут) без нового запроса — для «Рейтинга».

## 0.2.7

- `live.js`: запросы с ключом ради «живых» сведений, с кэшем (`createCached`). `/status` — онлайн и остров (`member.online`), пока профиль смотрят (у чужих — пока хватает лимита), не чаще раза в 2 минуты на игрока. `/skyblock/bingo` — `member.bingo` (очки, ивенты, нынешний ивент), раз в 6 часов; у чужих игроков — только при Bingo-профиле. `/skyblock/news` — `skyblockNews()`, патчноуты SkyBlock, раз в 3 часа на весь сайт.
- `lib/live-status.js`: разбор ответов (`statusOf`, `islandName`, `bingoOf`, `bingoEventOf`, `skyblockNewsOf`).
- Календарь: `setBingo` / `bingoEvent` / `bingoEvents` — ивент Bingo из `/resources/skyblock/bingo` (без ключа, вместе с Fire Sales).
- Расход ключа: вид запросов `status`.
- Демо: `data/fixture-status.json`, `data/fixture-bingo.json`.

## 0.2.6

- Перевод подсказки «Гильдия {0}» (название гильдии без тега в «Рейтинге»).

## 0.2.5

- Зелья и баффы игрока: `member.effects` (`lib/effects.js`: действующие, на паузе, выключенные зелья с временем и статами по уровням, торты Century Cake; `buffTotals`).
- Из ответа `/player`, который уже грузится ради ранга, — `member.hypixel` (`lib/hypixel-player.js`: Network Level, Achievement Points, первый вход, ссылки, SkyBlock-достижения); `hypixelInfo(uuid)` в `rank.js`. Новых запросов нет.
- Данжи: `bestScore`, `masterBestScore`, `mostDamage` (по классам), `watcherKills`; Jacob's Contest: `jacob.contests` (`contestStats`: всего, медали за всё время, лучшее место).
- «Рекорды»: `extras.deathCauses`, `extras.petMilestones` + `view.petMilestones` (вехи Rock/Dolphin), `extras.communityUpgrading` + `view.upgrading` (что строится в Community Shop).
- Fire Sales: `getFireSales` (`/skyblock/firesales`, без ключа) раз в 20 минут вместе с мэром; `setFireSales` / `fireSaleEvents` — события в календаре.
- Демо: `data/fixture-player.json` даёт ранг и сведения Hypixel.

## 0.2.4

- Networth ближе к SkyHelper-Networth, своя оценка остаётся основной. Вещи без рынка идут по цене крафта (`parse/craft-value.js`, по рецептам NEU, ингредиенты без цены считаются как 0). Добавлены открытые слоты гемов Divan (×0,9) и Kuudra (×0,6), предметы для звёзд (Heavy Pearl), торты из New Year Cake Bag, Thunder in a Bottle, Overclocker, Sil Ex, части удочки и предметы-улучшения зачарований. Для «тяжёлых» ultimate коэффициенты ×0,2–0,65, накопительные зачарования считаются по книге I.
- `networth.cosmetic`: сколько из оценки дают скины и краски (на предметах, в музее и у питомцев). Сумма в `total` не меняется. `itemValueParts(it)` возвращает `{ value, cosmetic }`.
- Старые точки истории не пересчитываются. После обновления networth вырастет примерно на 3–5%.

## 0.2.3

- Гильдия игрока: `guild.js` (`guildFor`, кэш на час по uuid, на диске `data/guild-cache.json`), запрос `getGuild` — `/guild?player=`. В профиле `member.guild`: `{ name, tag, tagColor, rank, joined, members, level }`.
- `createPlayers` принимает `guildFor`: гильдия друга запрашивается параллельно с профилем, новый запрос — только при запасе лимита больше 10.

## 0.2.2

- «Мои лоты»: свои лоты Auction House со статусом (продан, истёк, висит, есть дешевле) и свои ставки (перебили или лидер) — `player-auctions.js` (`createPlayerAuctions`), чистые расчёты — `market/my-auctions.js` (в публичном входе как `myAuctions`).
- Скан аукциона собирает индекс ставок по игрокам (`bidsOf`), `auctionItemOf` разбирает предмет лота; `getPlayerAuctions` — запрос `/skyblock/auction?player=`.

## 0.2.1

- Аксессуары: шаги плана «что сделать дальше» (`steps`: покупка, tier, Recombobulator, Enrichment по цене за 1 MP) и `enrichPrice`; у аксессуаров `tier`, `stat`, `how`, у недостающих — `req`.
- Переводы английской версии: «Обзор» (Bank в коопе), заголовок стартовой.

## 0.2.0

Несовместимо с 0.1.0. В api при переходе: первой строкой `src/index.js` — `import 'dotenv/config'`, в зависимости — `@anthropic-ai/sdk`.

- Публичный вход `import { … } from '@sky-guide/core'`: чистые расчёты (бой, статы, рынок, календарь, Rift, Museum, новости).
- Тест границ: публичный вход не тянет диск, сеть, `process.env` и таймеры и собирается для браузера; в core нет маршрутов HTTP.
- core больше не читает `.env` сам: api загружает его первой строкой (`import 'dotenv/config'`).
- `@anthropic-ai/sdk` — необязательная зависимость: её ставит api, если включён живой советчик.
- Сторож личных строк в `npm test`: ники и почта сверяются по хешам, сам список в репо не хранится.
- Описание слоёв — `docs/architecture.md`.
- Аксессуары: у пробелов в Accessory Bag есть следующее улучшение (`next`) и признаки `canRecomb` / `canEnrich`.
- Тесты свечей перенесены в core.

## 0.1.0

Первая версия: расчёты сайта, перенесённые из старого репо без изменений.
