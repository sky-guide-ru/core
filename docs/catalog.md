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
  abilities, setBonus, set, gameStage, museum, flags, npcSell, obtainment{text,refs}, wiki, sources[], ironman, noSell, in[], from{поле: источник}`.
- `sources[id]` — `kind: craft|forge|npc_shop|trade|drop|kat|fishing`, `output, count, inputs, coins, by, chance, where, condition`.
- `nodes[id]` — `item:` не хранится (это карточки), остальное: `mob:, npc:, island:, warp:, poi:, skill:<скилл>:<ур>, collection:<ID>:<тир>, slayer:, slayer_boss:,
  catacombs:, floor:, hotm:, hotf:, garden:, kuudra:, enchant:, reforge:, essence:, pet:, minion:, set:, fishing:, mayor:, bingo:, event:, fairy_souls:`.
  Узел, на который есть ссылка, но нет данных, — `stub: true` (видно в отчёте).
- `edges[]` — `{from, to, type}`: `ingredient_of, sells, drops, catches, upgrades_to, unlocks, requires, collect, next, part_of, located_in, travel, applies, is, salvages_to, spawns`.
- `report` — отчёт о покрытии (`coverage.js`), показывается на странице «Владельцу».

## Живые цены
`priceCard(id, catalog, { info })` — `info` = `priceInfo` из `src/prices.js`. Рынок, тренд, NPC, себестоимость крафта (глубина 2), цена звёзд и слотов гемов.

## Ручные правки
Соответствия id — `src/catalog/data/id-aliases.json` (через PR, когда отчёт показывает «не найдено по id»).
Ярлыки (ветка, этап, роль, «зачем») — следующий этап.
