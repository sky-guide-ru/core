# Шаблон гайда v1

Как выглядит и собирается гайд в новом стиле (первый — Fishing, core 0.2.112; Mining — `mining-view.js`). Цель: вместо стен текста и таблиц —
карточки «что есть у игрока → что улучшить → на что сменить», с иконками, статусами и короткими пояснениями.

## Как устроено

- **core** собирает секцию как раньше (`kind`, `title`, `rows`/`text`/`items`) и добавляет поле
  `view = { type, ...данные }`. `rows`/`text` не убираем: по ним рисуются SEO-страницы (`api/src/seo/render.js`)
  и старые клиенты.
- **web** (`web/src/guides/parts.jsx`, `Section`): если есть `BLOCKS[s.view.type]`, рисует блок, иначе — старый вид.
  Блоки лежат в `web/src/guides/blocks/Blocks.jsx` (+ `blocks.css`, классы `gb-*`, карточка секции `gbc gbc-<type>`).
- Расчёт — только в core (что есть, что следующее, цены, состояния). В web — только раскладка.
- Новые тексты — по-русски через `tx`/`ru`, перевод в `core/i18n/en/*.json` (`node scripts/i18n.mjs todo` → `put`).

## Внешний вид

- Тёмная тема редизайна: почти чёрный фон, акцент — золото (`--gold`, `--acc2-rgb`), «есть» — зелёный `#62d14b`.
- Карточка = иконка + имя + редкость/тир + чип статуса справа («у тебя», «следующий», «можно пропустить», «лучшее»).
- Пояснение — одна строка `small`, где взять и цена — строкой `muted small` ниже. Цены — `coins()`, класс `gb-price`.
- Путь/прогрессия — сверху вниз или слева направо; ступени: `have` (зелёная), `next` (золотая рамка),
  `past`/`ahead` (приглушены).
- Длинные списки — группами со сворачиванием и фильтрами (как зоны Sea Creatures), по умолчанию открыто 1–2 группы.
- На телефоне всё в одну колонку (сетки `auto-fill, minmax(300–320px, 1fr)`).

## Типы блоков (`view.type`)

| type | Для чего | Главные поля |
| --- | --- | --- |
| `stats` | «В цифрах» сверху | `level`, `tiles[{label,value,parts}]` |
| `howto` | «Как пошагово» карточками | (берёт `items` секции); включается `HOWTO_CARDS` в `howto.js` |
| `path` | Шаги по уровню скилла | `lvl`, `max`, шаги с `from`/`to` |
| `gear` | Предмет со слотами (удочка, броня) | `slots[]` как `Slot` из `Equip.jsx` (`key, ico, name, state, tag, now, upgrades, next, ladder`), `parts[]`, `extras[]` |
| `trophy` | Коллекция с рангами наград | `ranks[{name,need,have,ready,bring[{name,missing}]}]`, `fish[]` |
| `zones` | Мобы по зонам с аватарами | `zones[{key,name,icon,items[{name,lvl,ok,kills,cap,skin,icon}],open}]` |
| `pets` | Питомцы по задачам с путём | `goals[{key,title,when,icon,event,kit,path[{state,…}],side[],items[]}]`, `tip` |
| `events` | События карточками | `items[{name,when,status,mobs,tip,items}]` |
| `market` | Что продаётся сейчас | `items[{id,price,d1,d7,perDay,turnover,note}]`, `top[]` |
| `methods` | Способы заработка | `items[{title,coinsPerHour,reqs}]`, `ways[]` |
| `collections` | Коллекции с тиром | `items[{id,tier,max,next{need,left,progress,unlocks}}]` |
| `tiles` | Любые карточки: места, кристаллы, NPC, типы трупов, «что выгоднее» | `items[{key,icon\|skin,name,sub,chip{text,tone},state:done\|next\|warn\|off,value,bar,facts[[k,v]],text,hint,items[]}]`, `head[{label,value,tone}]`, `size: sm\|lg`, `show` (сколько видно до «Показать все») |
| `milestones` | Вехи с наградами (Commission, Frozen Corpse) | `items[{key,name,state:got\|claim\|next\|later,item,reward,extra,need[{label,have,need}]}]` |

Общее для всех блоков: `view.note` — короткое пояснение над блоком вместо длинного `note` секции (полный `note` остаётся для SEO).
`stats` и `path` годятся не только для скилла: `label` (подпись кольца/шкалы), `facts[[k,v]]` под кольцом, `rods[{label,id,name,none}]` — главные вещи, `level.hint` — своя строка под кольцом вместо «% до следующего»;
у шагов пути `short` — заголовок карточки, этап с `from === to` рисуется без полосы. Чек-лист секции → плитки: `checklistTiles(items)` из `gathering-util.js`.
Питомцы по задачам для любого гайда: `petsBlock(ctx, sec, items, types, ladder, { goals, tip })` из `fishing-view.js` (пример — `MINING_PET_GOALS` в `mining-view.js`).

Equipment по `EQUIP` (`equipment.js`): `keepFrom: '<другой набор>'` — если в слоте уже есть вещь того пути, шаг не советует замену, а карточка помечает свой вариант «по желанию» (пример — `trophy` от `fishing`).

Головы мобов: `mobHeads(bestiary)` из `fishing-view.js` (NEU `constants/bestiary.json` → `skin`), в web — `ItemIcon item={{skin}}`.

## Как перевести другой гайд

1. В core рядом с гайдом — `<гайд>-view.js` со сборщиками секций; каждая возвращает старые `rows` + `view`.
2. Переиспользовать существующие типы; новый тип — только если ни один не подходит: добавить компонент в `Blocks.jsx` и в `BLOCKS`.
3. Добавить id гайда в `HOWTO_CARDS`, если нужен «пошагово» карточками.
4. Тест в `core/test/<гайд>-guide.test.js` на поля `view`; `npm test` в core и web.
5. Перед слиянием — скриншоты на просмотр владельцу (крупное визуальное — только после «ок»).
