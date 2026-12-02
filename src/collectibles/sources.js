// Cross-checked 2026-12-02: docs/fairy-soul-sources.md. Stable IDs for manual
// marks in the existing per-profile preference map; never infer a source from the aggregate count.
export const FAIRY_SOURCES = [
  {
    key: 'fishing', label: 'Рыбалка', name: 'Рыбалка в воде',
    souls: [
      { id: 'extra:fishing:treasure-2', name: '2-е сокровище' },
      { id: 'extra:fishing:treasure-9', name: '9-е сокровище' },
      { id: 'extra:fishing:treasure-24', name: '24-е сокровище' },
    ],
    where: 'Водоёмы SkyBlock, например пруд в Hub.',
    how: 'Души гарантированы на 2-м, 9-м и 24-м выловленном сокровище. Считаются сокровища, а не все забросы или Sea Creatures.',
    url: 'https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls#Fishing',
  },
  {
    key: 'grotto', label: 'Fairy Grotto', name: 'Рыбалка в Fairy Grotto',
    souls: [
      { id: 'extra:grotto:first', name: 'Первая душа из Fairy Grotto' },
      { id: 'extra:grotto:second', name: 'Вторая душа из Fairy Grotto' },
    ],
    where: 'Вода в Fairy Grotto в Crystal Hollows; название зоны справа должно быть Fairy Grotto.',
    how: 'Две дополнительные души с шансом 0,5% (1/200). Розовая пещера без названия Fairy Grotto не подходит.',
    url: 'https://hypixelskyblock.minecraft.wiki/w/Fairy_Grotto',
  },
  {
    key: 'catacombs', label: 'Catacombs', name: 'Комнаты Catacombs',
    where: 'Внутри забегов Catacombs. Это отдельные души от 7 точек Dungeon Hub.',
    how: 'Ищи подходящие комнаты в случайно созданных забегах. Повторное посещение одной души не даёт новую; список не означает восемь душ на каждом этаже.',
    souls: [
      { id: 'extra:catacombs:diagonal', name: 'Diagonal', hint: 'Diagonal — пруд за ящиком из Dark Oak.' },
      { id: 'extra:catacombs:tomioka', name: 'Tomioka', hint: 'Tomioka — под лестницей секретного прохода.' },
      { id: 'extra:catacombs:raccoon', name: 'Raccoon', hint: 'Raccoon — за листвой около лоз и черепов.' },
      { id: 'extra:catacombs:stairs', name: 'Stairs', hint: 'Stairs — ниша у большой лестницы.' },
      { id: 'extra:catacombs:leaves', name: 'Leaves', hint: 'Leaves — над тюремными камерами, слева.' },
      { id: 'extra:catacombs:mossy', name: 'Mossy', hint: 'Mossy — за листвой под подвешенным сундуком.' },
      { id: 'extra:catacombs:super-tall', name: 'Super-Tall', hint: 'Super-Tall — листва напротив лестницы.' },
      { id: 'extra:catacombs:admin', name: 'Admin', hint: 'Admin — за гробом в комнате с гробами.' },
    ],
    note: 'Старые списки содержат 9 записей: Crypt удалена из-за повторяющегося ID. Текущий максимум Catacombs — 8.',
    url: 'https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls/List/Dungeons',
  },
  {
    key: 'garden', label: 'Garden', name: 'Посетители Garden',
    souls: [
      { id: 'extra:garden:tia', name: 'Первый заказ Tia the Fairy' },
      { id: 'extra:garden:bruuh', name: 'Первый заказ Bruuh' },
    ],
    where: 'Garden: посетители Tia the Fairy и Bruuh.',
    how: 'Выполни первый заказ каждого из этих двух посетителей — по одной душе. Разговора без выполнения заказа недостаточно.',
    url: 'https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls#Garden',
  },
  {
    key: 'placeable', label: 'Placeable Fairy Soul', name: 'Placeable Fairy Soul',
    souls: [{ id: 'extra:placeable:island', name: 'Placeable Fairy Soul' }],
    where: 'На своей или чужой Private Island с установленной Placeable Fairy Soul.',
    how: 'Нажми на установленную душу. Предмет можно получить на аукционе Barrier Street в Rift и перенести через Rift-Transferable Ender Chest. Повторные установки не дают дополнительные души.',
    url: 'https://hypixelskyblock.minecraft.wiki/w/Placeable_Fairy_Soul',
  },
  {
    key: 'mineshaft', label: 'Fairy Mineshaft', name: 'Glacite Mineshafts',
    souls: [{ id: 'extra:mineshaft:fairy', name: 'Fairy Mineshaft' }],
    where: 'Особый Fairy Mineshaft: рядом с Vanguard Corpse.',
    how: 'Доступ к Glacite Tunnels: Mining XII и Heart of the Mountain 7. Добывай блоки в туннелях и проверяй появляющиеся Mineshafts: нужна разновидность Fairy.',
    url: 'https://hypixelskyblock.minecraft.wiki/w/Glacite_Mineshafts',
  },
  {
    key: 'rift', label: 'Rift', name: 'Fairylosopher в Rift',
    souls: [{ id: 'extra:rift:fairylosopher', name: 'Fairylosopher' }],
    where: 'Fairylosophy Tower в Rift, около 253 123 90.',
    how: 'Поговори с Fairylosopher и выбери YEET FAIRY, затем собери появившуюся Fairy Soul. Это не Enigma Soul: у Enigma отдельный счётчик.',
    url: 'https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls/List/Rift_Dimension',
  },
].map(source => ({ ...source, total: source.souls.length }));
export const FAIRY_OTHER_TOTAL = FAIRY_SOURCES.reduce((n, s) => n + s.total, 0);

/** Manual marks are independent of Hypixel's aggregate; only a complete profile confirms every soul. */
export function fairyOtherProgress(marks = {}, collected = 0, max = 289) {
  const all = collected >= max && max > 0;
  const sources = FAIRY_SOURCES.map(source => {
    const souls = source.souls.map(soul => ({ ...soul, marked: marks[soul.id] === true, status: all || marks[soul.id] === true ? 'found' : 'unknown' }));
    return { ...source, souls, found: souls.filter(soul => soul.status === 'found').length };
  });
  const marked = sources.reduce((n, source) => n + source.souls.filter(soul => soul.marked).length, 0);
  return { sources, marked, found: sources.reduce((n, source) => n + source.found, 0), total: FAIRY_OTHER_TOTAL };
}
