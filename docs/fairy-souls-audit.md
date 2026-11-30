# Fairy Souls — сверка / audit, 2026-11-30

## Evidence / Проверено

- Base: core `0770db85eb6190d77805a92a08551cb7393a3a97`.
- [NEU pinned source](https://github.com/NotEnoughUpdates/NotEnoughUpdates-REPO/blob/2cb3164724ba5569f41ac904cec5ab63a8861ac6/constants/fairy_souls.json): the committed snapshot matches this JSON exactly after parsing. / Снимок полностью совпадает с NEU после разбора JSON.
- All 16 island lists were checked for exact duplicates and Euclidean distance ≤3 blocks in XYZ. No exact duplicates; the only close pair is `hub:36,66,-35` / `hub:38,67,-36`, distance √6 ≈2.45. / Все 16 островов проверены на одинаковые координаты и расстояние ≤3 блоков; найдена только указанная близкая пара.
- [Hub list, revision 887183](https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls/List/Hub?oldid=887183) lists both separately: below Taylor’s Shop and beneath its outdoor deck. Its 80 non-Alpha coordinates match NEU exactly. The Flower House point `92,84,36` is explicitly Alpha-only and is excluded. / Обе точки перечислены отдельно; все 80 координат основной игры совпадают. Точка Flower House помечена Alpha-only и не включена.
- [Official Wiki endpoint](https://wiki.hypixel.net/Fairy_Souls) redirects to the [official closure announcement](https://hypixel.net/threads/end-of-the-official-hypixel-wiki-july-2026.6112020/). The currently accessible list above is a community Wiki, not an official source. / Официальный Wiki перенаправляет на объявление о закрытии; доступный список принадлежит сообществу.

Counts below were compared with each island subpage of the [current list](https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls/List), excluding Alpha-only rows. / Числа сверены с подстраницами списка, без строк Alpha-only.

| Island ID | NEU = Wiki count / число |
| --- | ---: |
| hub | 80 |
| combat_1 | 19 |
| crimson_isle | 29 |
| combat_3 | 12 |
| foraging_1 | 12 |
| foraging_2 | 12 |
| farming_1 | 20 |
| mining_1 | 12 |
| mining_2 | 21 |
| mining_3 | 15 |
| winter | 5 |
| dungeon_hub | 7 |
| fishing_1 | 5 |
| lotus_atoll | 6 |
| foraging_3 | 12 |
| safari | 4 |

Total: 271 fixed points; NEU maximum including other acquisition methods: 289. Four islands have minor coordinate differences between Wiki and NEU (not additional souls): `foraging_1` −305,71,−33 ↔ −305,70,−34; `mining_2` −40,72,0 ↔ −39,73,1; `mining_3` −116,142,154 ↔ −115,141,154; `safari` −76,40,−32 ↔ −75,40,−32. No coordinates were changed on that basis. / Всего 271 фиксированная точка при максимуме 289 с другими способами получения. Небольшие расхождения координат на четырёх островах не меняют количества; координаты по ним не заменялись.

## Decision / Решение

The reported duplicate and missing live Hub soul are not established by these sources. Preserve both entries, all coordinate IDs and route numbers; add distinct RU/EN landmarks and regression checks. No schema change or migration. Tests compare every island's ordered IDs against hashes captured before editing and exercise each existing mark independently. / Источники не подтверждают дубль и пропуск души в основной игре. Обе записи, все ID и номера сохранены; добавлены разные ориентиры RU/EN и проверки количества, близких пар, порядка ID и каждой существующей отметки. Изменения схемы и миграции нет.

## Not verified / Не проверено

Physical collection in the live game and the closed official Wiki's original list were not available for verification. Two lists agreeing does not prove that both points remain collectible in-game. If live evidence confirms one soul, resolve its canonical position and the missing location before planning any mark migration; do not transfer an old mark to a different soul. / Сбор в игре и исходный список закрытого официального Wiki не проверены. Совпадение двух списков не доказывает доступность обеих точек в игре. При подтверждении дубля сначала нужно установить правильные координаты и пропуск, затем согласовать миграцию; старую отметку нельзя переносить на другую душу.
