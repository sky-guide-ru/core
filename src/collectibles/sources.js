// Cross-checked 2026-12-02: docs/fairy-soul-sources.md. Informational totals only;
// Hypixel's aggregate count cannot identify a collected source. No mark IDs here.
export const FAIRY_SOURCES = [
  {
    key: 'fishing', name: 'Рыбалка в воде', total: 3,
    where: 'Водоёмы SkyBlock, например пруд в Hub.',
    how: 'Души гарантированы на 2-м, 9-м и 24-м выловленном сокровище. Считаются сокровища, а не все забросы или Sea Creatures.',
    url: 'https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls#Fishing',
  },
  {
    key: 'grotto', name: 'Рыбалка в Fairy Grotto', total: 2,
    where: 'Вода в Fairy Grotto в Crystal Hollows; название зоны справа должно быть Fairy Grotto.',
    how: 'Две дополнительные души с шансом 0,5% (1/200). Розовая пещера без названия Fairy Grotto не подходит.',
    url: 'https://hypixelskyblock.minecraft.wiki/w/Fairy_Grotto',
  },
  {
    key: 'catacombs', name: 'Комнаты Catacombs', total: 8,
    where: 'Внутри забегов Catacombs. Это отдельные души от 7 точек Dungeon Hub.',
    how: 'Ищи подходящие комнаты в случайно созданных забегах. Повторное посещение одной души не даёт новую; список не означает восемь душ на каждом этаже.',
    details: [
      'Diagonal — пруд за ящиком из Dark Oak.',
      'Tomioka — под лестницей секретного прохода.',
      'Raccoon — за листвой около лоз и черепов.',
      'Stairs — ниша у большой лестницы.',
      'Leaves — над тюремными камерами, слева.',
      'Mossy — за листвой под подвешенным сундуком.',
      'Super-Tall — листва напротив лестницы.',
      'Admin — за гробом в комнате с гробами.',
    ],
    note: 'Старые списки содержат 9 записей: Crypt удалена из-за повторяющегося ID. Текущий максимум Catacombs — 8.',
    url: 'https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls/List/Dungeons',
  },
  {
    key: 'garden', name: 'Посетители Garden', total: 2,
    where: 'Garden: посетители Tia the Fairy и Bruuh.',
    how: 'Выполни первый заказ каждого из этих двух посетителей — по одной душе. Разговора без выполнения заказа недостаточно.',
    url: 'https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls#Garden',
  },
  {
    key: 'placeable', name: 'Placeable Fairy Soul', total: 1,
    where: 'На своей или чужой Private Island с установленной Placeable Fairy Soul.',
    how: 'Нажми на установленную душу. Предмет можно получить на аукционе Barrier Street в Rift и перенести через Rift-Transferable Ender Chest. Повторные установки не дают дополнительные души.',
    url: 'https://hypixelskyblock.minecraft.wiki/w/Placeable_Fairy_Soul',
  },
  {
    key: 'mineshaft', name: 'Glacite Mineshafts', total: 1,
    where: 'Особый Fairy Mineshaft: рядом с Vanguard Corpse.',
    how: 'Доступ к Glacite Tunnels: Mining XII и Heart of the Mountain 7. Добывай блоки в туннелях и проверяй появляющиеся Mineshafts: нужна разновидность Fairy.',
    url: 'https://hypixelskyblock.minecraft.wiki/w/Glacite_Mineshafts',
  },
  {
    key: 'rift', name: 'Fairylosopher в Rift', total: 1,
    where: 'Fairylosophy Tower в Rift, около 253 123 90.',
    how: 'Поговори с Fairylosopher и выбери YEET FAIRY, затем собери появившуюся Fairy Soul. Это не Enigma Soul: у Enigma отдельный счётчик.',
    url: 'https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls/List/Rift_Dimension',
  },
];
export const FAIRY_OTHER_TOTAL = FAIRY_SOURCES.reduce((n, s) => n + s.total, 0);
