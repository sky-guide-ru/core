// Новости сайта (раздел «Новости», журнал изменений). Самая новая запись — ПЕРВОЙ в списке.
//
// Как писать — правила в CLAUDE.md, раздел «Новости сайта». Коротко:
//   { id: 'ГГГГ-ММ-ДД-слово', date: 'ГГГГ-ММ-ДД', kind: 'new' | 'better' | 'fix', title: '…', items: ['…', '…'] }
// - id — уникальный, латиницей: дата + короткое слово (по нему считаются непрочитанные, не меняй его потом).
// - kind: new — новый раздел или возможность, better — улучшение, fix — исправление.
// - Нейтрально, без «ты» и «мы»: что изменилось и где это найти. Заголовок до 6 слов, 1–3 пункта (максимум 4),
//   пункт — одно короткое предложение. Без устройства сайта (данные, загрузка, сервер, браузер) и мелкого внешнего вида.
// - Ссылка на раздел: [название](раздел/подраздел#блок) — откроет раздел, прокрутит к блоку с data-news="блок"
//   и подсветит его. Без #блок просто откроется раздел. Тест проверяет, что раздел и блок существуют.
// - Игровые термины по-английски, как в игре; они сами станут подсказками (сервер прогоняет текст через словарь).
// - Нельзя: ники владельца сайта и его друзей, что-либо только для владельца, ИИ-советчик как возможность для всех.
// Проверка: npm test (server/test/news.test.js: порядок, id, длина, запрещённые слова, ссылки).

export const NEWS = [
  {
    id: '2026-12-31-hints', date: '2026-12-31', kind: 'fix', title: 'Подсказки к терминам сверены с вики',
    items: [
      'Strength даёт +1% урона оружием и стрелами за каждую единицу.',
      'Fairy Souls: всего 295, каждые 5 сдаются Tia the Fairy за 10 SkyBlock XP.',
      'Taming и Farming на [Прогрессе](skills#skills): максимум 60, кап поднимают George и Anita.',
      'Accessory Bag, Attributes и Soulflow: откуда берутся слоты, шарды и запас.',
    ],
  },
  {
    id: '2026-12-28-kings', date: '2026-12-28', kind: 'new', title: 'King Talisman: с кем осталось поговорить',
    items: [
      'В карточке King Talisman в [вики](wiki) отмечаются короли, с которыми уже был разговор.',
      'Там же — кто король сейчас, когда придёт следующий нужный и где стоит Royal Palace.',
    ],
  },
  {
    id: '2026-12-28-wiki-ways', date: '2026-12-28', kind: 'fix', title: '«Где взять» в вики точнее',
    items: [
      'Товары Vargul, Oringo, Fear Mongerer и других NPC в [вики](wiki) — с пометкой, когда их купить.',
      'Megalodon Uncommon и Rare: путь через Kat за Shark Tooth и монеты.',
    ],
  },
  {
    id: '2026-12-28-privacy', date: '2026-12-28', kind: 'better', title: 'Чужие профили без слежки',
    items: [
      'Статус «в игре» и остров убраны с [главной](overview) и из [Рейтинга](top).',
      'Живая лента и графики роста есть только у аккаунтов сайта с паролем, вход через Discord их не даёт.',
    ],
  },
  {
    id: '2026-12-26-plan-feasible', date: '2026-12-26', kind: 'better', title: 'План: шаги по силам',
    items: [
      '[План](roadmap) проверяет, открыт ли остров, идёт ли событие, реальны ли шанс дропа и время добычи.',
      'Быстрые и дешёвые шаги стоят раньше долгих; у каждого один способ, его цена и срок.',
      'Этап развития считается отдельно для Combat, Farming, Mining, Fishing, Foraging и Hunting.',
      'Исправлена ошибка: вещи и миньоны с условием по Slayer считались доступными без нужного уровня.',
    ],
  },
  {
    id: '2026-12-26-kuudra-set', date: '2026-12-26', kind: 'fix', title: 'Броня Kuudra: цена всего сета',
    items: [
      'Исправлена ошибка в расчёте: [план](roadmap) показывал цену одной части или чужого сета.',
      'Видно, что выгоднее: готовый сет своего класса или свой, поднятый звёздами и престижем.',
    ],
  },
  {
    id: '2026-12-26-essence-perks', date: '2026-12-26', kind: 'better', title: 'Essence: какой перк взять следующим',
    items: [
      '[План](roadmap) называет перк под класс и занятия, цену его уровня и где взять Essence.',
      'В [Essence и перках](stash/essence#essence) видно, сколько перк даёт за уровень и всего.',
    ],
  },
  {
    id: '2026-12-26-workshop', date: '2026-12-26', kind: 'fix', title: "Jerry's Workshop открыт весь декабрь",
    items: [
      'Исправлена ошибка: гайд [Fishing](guides/fishing) и [Заработок](money) считали остров закрытым до Late Winter.',
      'Вход — SkyBlock Menu или /warp winter.',
    ],
  },
  {
    id: '2026-12-26-fishing-gear', date: '2026-12-26', kind: 'better', title: 'Fishing: удочки и броня по порядку',
    items: [
      '[Гайд](guides/fishing) и [план](roadmap) ведут одним путём: удочки для воды, удочки для лавы и одна броня.',
      'Starter Lava Rod стоит первой: Odger на Crimson Isle даёт её бесплатно.',
    ],
  },
  {
    id: '2026-12-26-acc-power', date: '2026-12-26', kind: 'better', title: 'Аксессуары: Power под своё оружие',
    items: [
      '[Powers](accessories#maxwell) сравниваются по бою со своим оружием: сколько урона и живучести даст каждая.',
      '[План покупок](accessories#acc-planner) учитывает место в Accessory Bag, условия продавцов и крафт, если он дешевле.',
      'Аксессуары из рюкзаков и Ender Chest стоят в плане первыми: их достаточно положить в сумку.',
      'Исправлена ошибка в очках Accessory Power у Rift Prism и чехлов Abicase.',
    ],
  },
  {
    id: '2026-12-26-magic-find', date: '2026-12-26', kind: 'better', title: 'Magic Find: все источники и цена',
    items: [
      "В [Magic Find](gear#mf) добавлены Pulse Ring, Four-leaf Clover, Beastslayer's Codex, Pet Score и торт на 48 часов.",
      "Necron's Ladder и Diana's Bookshelf: указано, после какого дропа они начнут работать.",
      'Исправлена ошибка: оружие с Looting и аксессуары, которые лежат в рюкзаках, не учитывались.',
    ],
  },
  {
    id: '2026-12-26-slayer-damage', date: '2026-12-26', kind: 'fix', title: 'Гайды Slayer: урон считается точнее',
    items: [
      'Исправлена ошибка: бонусы оружия, сета и питомца против босса занижались или терялись.',
      '[Что надеть](guides/slayer-zombie#wear): оружие и сет под каждого босса, у Inferno Demonlord — пара кинжалов.',
      'Видно, хватит ли времени: Revenant и Tarantula исчезают через 3 минуты, Sven и Voidgloom — через 4.',
    ],
  },
  {
    id: '2026-12-25-ironman-armor', date: '2026-12-25', kind: 'better', title: 'Ironman: броня, которую можно добыть',
    items: [
      'Танку вместо Old Dragon Armor [план](roadmap) советует Holy Dragon Armor: её фрагменты падают в Catacombs.',
      'Лекарю и берсерку — Unstable Dragon Armor: её фрагменты тоже падают в Catacombs.',
      'Old, Holy, Wise и Protector Dragon Armor план засчитывает и не советует менять их на Hardened Diamond Armor.',
    ],
  },
  {
    id: '2026-12-25-healer-armor', date: '2026-12-25', kind: 'fix', title: 'Лекарю: Necromancer Lord Armor',
    items: [
      'После Superior Dragon Armor [план](roadmap) ведёт лекаря к Necromancer Lord Armor, а не к Shadow Assassin.',
      'Лекарю с Necromancer Lord Armor на F5 план советует пройти F6 и надеть его, а не покупать другой сет.',
    ],
  },
  {
    id: '2026-12-25-tank-armor', date: '2026-12-25', kind: 'fix', title: 'Танку: Old Dragon Armor на босса',
    items: [
      'Исправлена ошибка в расчёте: живучесть сетов танка считалась без Growth V и Protection V.',
      'Shadow Assassin Armor танк носит на зачистке, а на босса [план](roadmap) советует Old Dragon Armor.',
    ],
  },
  {
    id: '2026-12-25-tuning', date: '2026-12-25', kind: 'better', title: 'Раскладки Tuning Points под оружие',
    items: [
      '[План](roadmap) и вкладка [Tuning Points](accessories#maxwell) предлагают три раскладки: больше урона, баланс и живучесть.',
      'Расчёт идёт под лук, меч или магию по классу Dungeons и отмечает статы, которые уже на пределе.',
      'Каждая Accessory Enrichment считается за +1 Tuning Point, как в игре с 0.27.3.',
    ],
  },
  {
    id: '2026-12-25-pet-held', date: '2026-12-25', kind: 'fix', title: 'Вещь на питомце входит в статы',
    items: [
      'Статы на [Обзоре](overview) учитывают вещь на питомце: Minos Relic, Antique Remedies, Crochet Tiger Plushie и другие.',
      'Урон луков в [гайдах Slayer](guides/slayer-spider): исправлена ошибка, из-за которой Attack Speed засчитывался дважды.',
    ],
  },
  {
    id: '2026-12-25-where', date: '2026-12-25', kind: 'better', title: '«Где взять» для редких вещей',
    items: [
      "На Ironman в [плане](roadmap) у вещей Shen's Auction, Garden и Rift указано, где их взять.",
    ],
  },
  {
    id: '2026-12-25-kat-start', date: '2026-12-25', kind: 'better', title: 'Kat: с какой редкости начать',
    items: [
      'Ступени Kat в [вики](wiki): цена каждой, время ожидания и что уже есть в запасах.',
      'Видно, какой нужен Taming и с какого Milestone Miria и Agatha продают Sloth Claw и Frog Treat.',
      'Цены Kat у Frog, Rock, Squid, Zombie и Silverfish исправлены.',
      'У Megalodon Epic указано, где взять: Common с Great White Shark и Kat.',
    ],
  },
  {
    id: '2026-12-25-stranded-obtain', date: '2026-12-25', kind: 'fix', title: 'Stranded: «Как получить» без закрытых мест',
    items: [
      'Cobblestone, Coal, Leather и другие вещи коллекций в [вики](wiki) — со своего острова.',
      'Мобы и NPC — на своём острове: Soul of the Alpha в Birch Forest Biome, Maddox — через Island NPCs.',
      'Обмен у жителей назван раньше крафта: Desert Island — за 25 Emerald, без Cactus V.',
    ],
  },
  {
    id: '2026-12-25-upgraded', date: '2026-12-25', kind: 'fix', title: 'План засчитывает улучшенные вещи',
    items: [
      'Шаг [плана](roadmap) засчитан, если вещь уже улучшена: Figstone Splitter закрывает Fig Hew.',
    ],
  },
  {
    id: '2026-12-25-class-weapon', date: '2026-12-25', kind: 'fix', title: 'Оружие для Dungeons под класс',
    items: [
      '[План](roadmap) подбирает оружие по классу, пройденным этажам и деньгам: первый меч — Super Cleaver.',
      'Путь оружия каждого класса — в гайде [Dungeons](guides/dungeons#classes).',
      'Hyper и Giant Cleaver выгоднее выменять у Ophelia в Dungeon Hub, чем купить на Auction House.',
    ],
  },
  {
    id: '2026-12-25-malik', date: '2026-12-25', kind: 'new', title: 'Dungeon item: что превратить у Malik',
    items: [
      'Драконья броня, Juju Shortbow и ещё больше сотни вещей после превращения у Malik сильнее в Dungeons.',
      '[План](roadmap) напоминает превратить снаряжение, называет цену в Essence и нужный уровень Catacombs.',
      'Шлем танка — Reaper Mask после превращения, шлем хилера — Mender Crown: Mending у неё больше.',
      'Покупка Essence на Bazaar советуется только с Catacombs 20: раньше она закрыта.',
    ],
  },
  {
    id: '2026-12-25-first-armor', date: '2026-12-25', kind: 'fix', title: 'Первая броня без долгих накоплений',
    items: [
      '[План](roadmap) советует новичку крафт Hardened Diamond Armor, а броню дракона — следующей целью.',
      'Подходящие части своей брони засчитываются: цена сета — только за недостающие.',
      'Stranded: в плане только броня, которую там можно добыть.',
    ],
  },
  {
    id: '2026-12-25-plan-collections', date: '2026-12-25', kind: 'fix', title: 'План засчитывает собранные коллекции',
    items: ['Исправлена ошибка: цели с коллекциями в [плане](roadmap) оставались невыполненными.'],
  },
  {
    id: '2026-12-25-ways', date: '2026-12-25', kind: 'better', title: 'Вики: как добыть редкие вещи',
    items: [
      'Карточки [вики](wiki) показывают, где взять Green Bandana, Frozen Spider, Pufferfish Hat и Bait из коробок.',
      'У Sven Fragment и других Fragment боссов Slayer указаны мини-боссы и атрибут Fragment Extract.',
    ],
  },
  {
    id: '2026-12-25-fragged', date: '2026-12-25', kind: 'fix', title: 'Гайды Slayer: одна карточка на вещь',
    items: ['В [пути по этапам](guides/slayer-wolf#slayer-path) обычная и Fragged-версия вещи — одна карточка.'],
  },
  {
    id: '2026-12-25-chain', date: '2026-12-25', kind: 'fix', title: 'Без рынка — по цепочке крафтов',
    items: [
      'На Ironman, Stranded и Bingo [план](roadmap) начинает со ступени, из которой крафтят следующую.',
      'Tater Armor идёт раньше Cropie Armor, а Voidwalker Katana — раньше Atomsplit Katana.',
    ],
  },
  {
    id: '2026-12-25-stranded', date: '2026-12-25', kind: 'fix', title: 'Stranded: советы про свой остров',
    items: [
      'Скиллы качаются на своём острове: генератор булыжника, саженцы из /trades, Zealot с Combat 16.',
      '«Где взять» называет обмен у жителя острова с его уровнем или NPC из Island NPCs с условием вызова.',
      '[Кап Taming](pets) и Pet Score учитывают питомцев, которых здесь не добыть: Spirit, Bal, Armadillo.',
      'Blaze Slayer в советах: Inferno Demonlord бьют на своём острове, Maddox — через Island NPCs.',
    ],
  },
  {
    id: '2026-12-25-pet-item', date: '2026-12-25', kind: 'better', title: 'Growth Boost для активного питомца',
    items: [
      '[План](roadmap) называет Growth Boost скилла питомца: Common — у Zog в Pet Care за 1 000 монет.',
    ],
  },
  {
    id: '2026-12-25-fixes', date: '2026-12-25', kind: 'fix', title: 'Забеги Dungeons считаются правильно',
    items: [
      'Исправлена ошибка в расчёте: «Всего забегов» и график пройденных этажей показывали вдвое больше.',
    ],
  },
  {
    id: '2026-12-25-islands', date: '2026-12-25', kind: 'fix', title: 'Острова в вики названы верно',
    items: [
      'The End, Galatea и Glacite Mineshafts в [списке островов](wiki/islands) подписаны как в игре.',
    ],
  },
  {
    id: '2026-12-24-dungeons', date: '2026-12-24', kind: 'fix', title: 'Советы Dungeons учитывают этаж и класс',
    items: [
      'Гайд [Dungeons](guides/dungeons) советует самый высокий открытый этаж, а броню Wither — после победы на F7.',
      'Броня для данжей в [плане](roadmap) подобрана под класс: магу — Wise Dragon до F7, танку — Necromancer Lord.',
      'Master Star в улучшениях вещи закрыта до победы на F7: вне Master Mode она не работает.',
    ],
  },
  {
    id: '2026-12-24-equipment', date: '2026-12-24', kind: 'fix', title: 'Equipment: с чего начать',
    items: [
      'Для пустых слотов [план](roadmap) советует Arachne\'s Equipment, с Combat 12 — Ender, с Combat 22 — Molten.',
      '[Black Belt](guides/crimson#belts) дают за 7 000 очков Dojo в сумме: S во всех испытаниях не нужен.',
    ],
  },
  {
    id: '2026-12-24-chests', date: '2026-12-24', kind: 'fix', title: 'Доход Dungeons: самый выгодный сундук',
    items: [
      'Исправлена ошибка в расчёте [Заработка](money): на каждом этаже считался только один вид сундука, даже невыгодный.',
      'Essence из сундука входит в доход, второй сундук — тоже, если он окупает Dungeon Chest Key.',
      'Гайд [Dungeons](guides/dungeons#money) показывает тот же доход с этажа, что и Заработок.',
    ],
  },
  {
    id: '2026-12-24-no-market', date: '2026-12-24', kind: 'fix', title: 'Заработок на Ironman, Stranded и Bingo',
    items: ['В [Заработке](money) этих профилей нет Slayers, Dungeons и Kuudra: их лут продают только на Bazaar и Auction House.'],
  },
  {
    id: '2026-12-24-inferno', date: '2026-12-24', kind: 'fix', title: 'Inferno-миньоны: цена старта и топливо',
    items: [
      'Исправлена ошибка в расчёте [Заработка](money): без своих Inferno-миньонов доход считался как на тире X.',
      'Перед стартом видно цену топлива на сутки, а с Blaze Slayer 3 — и цену крафта миньонов.',
      'Топливо подбирается по прибыли: дешёвое Rare или Legendary, на котором бывает Chili Pepper.',
    ],
  },
  {
    id: '2026-12-24-kuudra', date: '2026-12-24', kind: 'fix', title: 'Доход Kuudra считается верно',
    items: [
      'Исправлена ошибка в расчёте [Заработка](money): Kuudra Burning и Fiery выходили в минус.',
      'Ключ вычитается, только если лут платного сундука дороже него.',
      'Attribute Shards из сундуков Kuudra и Dungeons входят в доход.',
      'Исправлена цена Kuudra Key: у Emissary своей фракции, скидка за репутацию — до 20%.',
    ],
  },
  {
    id: '2026-12-24-kuudra-pet', date: '2026-12-24', kind: 'fix', title: 'Kuudra Pet: как поднять редкость',
    items: ['Редкость Kuudra Pet в [плане](roadmap) поднимают Kuudra Chunk из коллекции Kuudra, а не Kat.'],
  },
  {
    id: '2026-12-24-smooth', date: '2026-12-24', kind: 'better', title: 'План и гайды плавнее на телефоне',
    items: [
      '[Шаги плана](roadmap/steps) и большие [гайды](guides), например Hunting, не замирают во время чтения.',
    ],
  },
  {
    id: '2026-12-24-advice', date: '2026-12-24', kind: 'fix', title: 'Советы точнее для каждого профиля',
    items: [
      'На Stranded [план](roadmap) и [Заработок](money) предлагают только то, что есть на Private Island и в Garden.',
      'Броня и оружие советуются в крафт, когда материалы намного дешевле готовой вещи на Auction House.',
      '[Что продать](stash/sell#sell) бережёт вещи для шагов плана и рецептов Forge.',
      'Лучший заработок на Обзоре выбирается только из способов, которые уже по силам.',
    ],
  },
  {
    id: '2026-12-23-hotm', date: '2026-12-23', kind: 'fix', title: 'Выключенные перки HotM не считаются',
    items: [
      'Исправлена ошибка в расчёте [Заработка](money): выключенные перки, в том числе Quick Forge, прибавляли доход.',
      'Доход с гемов учитывает +800 Mining Speed у Gemstone Drill и бонусы гемового Equipment.',
      'У комплектов Mithril и Titanium Equipment считается бонус в Dwarven Mines.',
    ],
  },
  {
    id: '2026-12-23-setup', date: '2026-12-23', kind: 'new', title: 'Как открыть профиль для сайта',
    items: [
      '[Гайд](guides/setup#how) с роликом показывает пять переключателей в настройках SkyBlock, которые открывают профиль.',
      'Плашка на профиле называет выключенные разделы и что из-за этого не видно.',
    ],
  },
  {
    id: '2026-12-23-pace', date: '2026-12-23', kind: 'better', title: 'Доход с Dungeons по своему темпу',
    items: [
      'Доход с Catacombs в [Заработке](money) учитывает недавние заходы игрока и его лучшее время этажа.',
      'Обычный темп F5, F7 и Kuudra Basic снижен: он был завышен.',
    ],
  },
  {
    id: '2026-12-23-metals', date: '2026-12-23', kind: 'fix', title: 'Добыча считается по своим вещам',
    items: [
      'Umber, Tungsten, Glacite и Glacite Mineshaft в [Заработке](money) учитывают дрель, броню, питомца и перки HotM.',
      'Время в шахте ограничено холодом, а трупы и лут зависят от перков и вех Frozen Corpse.',
      'Шанс Titanium взят по перку Titanium Insanium: без него — 0,5% блоков Mithril.',
      'Доход с гемов, Umber и Tungsten в Glacite Tunnels учитывает холод и Cold Resistance игрока.',
    ],
  },
  {
    id: '2026-12-23-pests', date: '2026-12-23', kind: 'fix', title: 'Точнее доход с Pests и боссов',
    items: [
      'У Pests в [Заработке](money) обновлены шансы и количество дропа, добавлены Vinyl и питомцы Rat и Slug.',
      'Темп охоты учитывает Bonus Pest Chance и вещи Pesthunter игрока.',
      'Ashfang и Magma Boss приносят ещё и по 50 Crimson Essence, а порог урона для награды — 250 тыс.',
    ],
  },
  {
    id: '2026-12-23-crops', date: '2026-12-23', kind: 'fix', title: 'Урожай считается по каждой культуре',
    items: [
      'Доход с Garden в [Заработке](money) учитывает инструмент и Crop Upgrade каждой культуры, участки и бонус брони.',
      'Sunflower, Moonflower и Wild Rose дают по 2 штуки с растения, а Wheat — ещё и Seeds.',
      'Исправлена завышенная прибавка от фермерской брони и питомца Elephant.',
    ],
  },
  {
    id: '2026-12-23-ritual', date: '2026-12-23', kind: 'fix', title: 'Точнее доход с Diana и Nucleus',
    items: [
      'Mythological Ritual в [Заработке](money) считается по Griffin, лопате и Magic Find игрока, при 300–500 норах в час.',
      'У Crystal Nucleus редкая удача вроде Divan\'s Alloy отделена от обычного дохода.',
    ],
  },
  {
    id: '2026-12-23-luck', date: '2026-12-23', kind: 'fix', title: 'Magic Find в доходе считается верно',
    items: [
      'У Slayers, мобов, червей и гоблинов в [Заработке](money) Magic Find увеличивает весь дроп, а не только редкий.',
      'Уровни Slayer прибавляют [Magic Find](gear#mf) только против своего босса.',
      'Перк Pathfinder у Aatrox даёт +20 Magic Find, а против боссов Slayer — +40.',
    ],
  },
  {
    id: '2026-12-23-wolf', date: '2026-12-23', kind: 'fix', title: 'Доход с Wolf Slayer снова виден',
    items: ['Исправлена ошибка в расчёте, из-за которой Sven Packmaster в [Заработке](money) стоял без дохода.'],
  },
  {
    id: '2026-12-23-greenhouse', date: '2026-12-23', kind: 'fix', title: 'Точнее прибыль мутаций Greenhouse',
    items: [
      'В [прибыли мутаций](greenhouse#profit) Blastberry учитывает соседей, которых уничтожает взрыв при сборе.',
      'Magic Jellybean даёт до ×10 урожая на 120-й стадии, Glasscorn растёт 8 стадий, а не 9.',
      'Плитки мутаций в гайде Garden показывают, что растение уничтожает, что нужно для сбора и когда оно ждёт игрока.',
    ],
  },
  {
    id: '2026-12-23-stranded', date: '2026-12-23', kind: 'better', title: 'Гайды для профиля Stranded',
    items: [
      'Шаги в [гайдах](guides) объясняют, как вызвать нужного NPC через Island NPCs, и пишут условие.',
      'Dungeons, Crimson Isle, Rift, Mining и другие места вне Private Island и Garden помечены недоступными.',
    ],
  },
  {
    id: '2026-12-23-share', date: '2026-12-23', kind: 'fix', title: 'Карточка профиля рисуется без зависаний',
    items: ['Исправлен сбой, из-за которого [карточка профиля](overview#share) не показывала выбранные плитки и не сохранялась.'],
  },
  {
    id: '2026-12-23-chart', date: '2026-12-23', kind: 'better', title: 'График цен стал проще',
    items: [
      'На панели графика в [Рынке](market) остались период, вид свечей, покупка и продажа, остальное — в меню «Ещё».',
      'Индикаторы и рисование включаются там же, в блоке «Для опытных».',
      'На iPhone исправлен сбой, из-за которого график не открывался на весь экран.',
    ],
  },
  {
    id: '2026-12-23-sellacc', date: '2026-12-23', kind: 'fix', title: 'Точнее «Что продать» и аксессуары',
    items: [
      'Зелья больше не попадают в [«Что продать»](stash/sell) под одной общей ценой.',
      'Аксессуары, которых нет на аукционе, в [Аксессуарах](accessories#acc-planner) стоят отдельно и не занимают бюджет.',
    ],
  },
  {
    id: '2026-12-23-coll', date: '2026-12-23', kind: 'fix', title: 'Коллекции коопа считаются верно',
    items: [
      'В «Как получить» исправлен счётчик «0 из 100» у открытых тиров коллекций.',
      'Слоты сумки за Redstone в [Аксессуарах](accessories) и рецепты Alchemy учитывают сбор всего коопа.',
    ],
  },
  {
    id: '2026-12-23-fishevents', date: '2026-12-23', kind: 'fix', title: 'События рыбалки считаются точнее',
    items: [
      'Spooky Festival, Fishing Festival и Хотспоты в [Заработке](money) заменяют 15% улова, а не добавляются к нему.',
      'Spooky Hook, Shark Scale Armor, Hotspot Hook и наживки поднимают этот шанс на 15–20%.',
      'Дроп существ Spooky Festival, акул и Хотспотов — по патчу 0.28: у Grim Reaper конфет в разы больше.',
    ],
  },
  {
    id: '2026-12-23-fishmoney', date: '2026-12-23', kind: 'fix', title: 'Заработок на рыбалке по патчу 0.28',
    items: [
      'Доход с рыбалки в [Заработке](money) считается без Angler VI и Lure VI: с существ они больше не падают.',
      'Water Hydra и другие существа Hub ловятся только в Hub, все существа Backwater Bayou — с Fishing 5.',
      'Питомцы Megalodon, Flying Fish, Baby Yeti и Magma Cube падают только Common, шансы обновлены.',
      'Главный доход рыбалки в Hub — Hydra Heart и Glistening Scale.',
    ],
  },
  {
    id: '2026-12-23-agree', date: '2026-12-23', kind: 'fix', title: 'Советы в разделах совпадают',
    items: [
      'Powers в [Аксессуарах](accessories#maxwell) сравниваются по урону со статами игрока, как и в плане.',
      'Гемы в плане укладываются в тот же бюджет, что и в [Снаряжении](gear#gems).',
      'Шаг про Kuudra подсказывает, какой тир сейчас выгоднее ради монет.',
    ],
  },
  {
    id: '2026-12-23-accreq', date: '2026-12-23', kind: 'fix', title: 'Точнее условия получения аксессуаров',
    items: [
      'Совет докупить аксессуары в [«Что делать»](roadmap) отдельно называет те, которых сейчас нет на аукционе.',
      'Soulbound-вещи в [Аксессуарах](accessories) больше не помечены как «аукцион».',
      'Torrhus, Moonglade, Bingo Talisman и Shady Ring показывают условие покупки у NPC.',
    ],
  },
  {
    id: '2026-12-23-fishing', date: '2026-12-23', kind: 'fix', title: 'Fishing и питомцы по патчу 0.28',
    items: [
      'Существа Backwater Bayou в гайде [Fishing](guides/fishing) ловятся с Fishing 5, Challenging Rod — у Junker Joel.',
      'Angler и Lure советуются до V: книги VI после 0.28 не добыть.',
      'Exp Boost у Zog — 1 000 монет, Mining Exp Boost Uncommon — у Thomas Pickson Jr. в Golemforge.',
    ],
  },
  {
    id: '2026-12-23-modes', date: '2026-12-23', kind: 'fix', title: 'Гайды учитывают тип профиля',
    items: [
      'Ironman, Stranded и Bingo: в шагах «Как это делать» нет советов про Bazaar и аукцион.',
      'На Bingo [Alchemy](guides/alchemy) не предлагает God Potion за Bits: там их не потратить.',
      '[Trophy Fish](guides/trophy) до Combat 22 советует сначала открыть Crimson Isle.',
    ],
  },
  {
    id: '2026-12-23-diana', date: '2026-12-23', kind: 'fix', title: 'Diana: честный доход с нор',
    items: [
      'Доход с норы в гайде [Diana](guides/diana) и в [Заработке](money) учитывает пустую первую нору цепочки.',
      'Без Griffin мобы из нор помечены как закрытые, у улучшений Griffin у Kat виден нужный Taming.',
    ],
  },
  {
    id: '2026-12-23-blaze', date: '2026-12-23', kind: 'fix', title: 'Точнее готовность к Slayer-боссам',
    items: [
      'Урон [Inferno Demonlord](guides/slayer-blaze) посчитан по нынешним правилам боя, без ошибки в расчёте выживания.',
      'Следующий тир Slayer открывается с нужного уровня Combat: 5, 10, 15 и 25 для Tier V.',
    ],
  },
  {
    id: '2026-12-23-pets', date: '2026-12-23', kind: 'fix', title: 'Питомцы: где взять после 0.28',
    items: [
      'У [питомцев в гайдах](guides/fishing#pets) способ получения — по патчу 0.28: выбиваемые падают Common, редкость поднимает Kat.',
      'Для подъёма у Kat видны монеты, материалы, время и нужный Taming.',
      'Ghoul, Tarantula, Squid, Flying Fish и Slug — с новыми шансами, Dolphin продаёт Angler Marvin в Hub.',
    ],
  },
  {
    id: '2026-12-23-advice', date: '2026-12-23', kind: 'fix', title: 'Точнее советы и требования',
    items: [
      '[Путь](roadmap/route) узнаёт броню и оружие со звёздами и не советует купить их снова.',
      'Уровень Heart of the Forest в [«Что делать»](roadmap) считался неправильно и был завышен.',
      '[Заработок](money) в Dungeons учитывает настоящие требования: Floor 7 — с Catacombs 24.',
      'Magic Find от Booster Cookie в [Bits](money/bits) исправлен: +10 вместо +15.',
    ],
  },
  {
    id: '2026-12-23-events', date: '2026-12-23', kind: 'fix', title: '«События» открыты без ника',
    items: ['Мэр, выборы и календарь в [Событиях](events) видны сразу, без ввода ника.'],
  },
  {
    id: '2026-12-23-budget-steps', date: '2026-12-23', kind: 'better', title: 'Шаги гайдов по карману и классу',
    items: [
      'Дорогие покупки в [гайдах](guides) уходят вниз с пометкой «нужно накопить» и суммой на руках.',
      'Перки за Essence подбираются под класс Dungeons и занятия, а не по дешевизне.',
      'Шаг про уровень Garden и Slayer называет, что откроется и сколько стоит один квест.',
    ],
  },
  {
    id: '2026-12-23-tree-steps', date: '2026-12-23', kind: 'better', title: 'Шаги гайдов называют перки дерева',
    items: [
      'В «Что делать дальше» у [Mining](guides/mining) — какие перки HotM взять, переставить или докачать по сборке.',
      'У [Foraging](guides/foraging) — то же для Heart of the Forest: перки по плану и что откроет следующий уровень.',
      'Crit Chance для Terminator: сколько Tuning Points вложить, чтобы добрать до 400%.',
    ],
  },
  {
    id: '2026-12-22-steps', date: '2026-12-22', kind: 'fix', title: 'Точнее шаги в «Что делать»',
    items: [
      "Necron's Blade в [Пути](roadmap/route) — отдельный шаг после Floor 7, без Midas Staff в паре.",
      'Шаги идут по сложности: Combat 15 — в начале игры, Zombie Slayer 6 — в середине.',
      'Strong Dragon Armor и Aspect of the End не советуются, если уже есть броня или меч сильнее.',
    ],
  },
  {
    id: '2026-12-22-toolkit', date: '2026-12-22', kind: 'fix', title: 'Инструменты из Farming Toolkit учитываются',
    items: [
      'Инструменты в Farming Toolkit видны в [гайде Farming](guides/farming), [Снаряжении](gear) и советах.',
      'Советы улучшений в карточке инструмента не предлагают чары, Reforge и Gemstone, которые уже стоят.',
      'Turbo-Sunflower и Turbo-Moonflower советуются вместе: на Eclipse Sickle они ставятся обе.',
    ],
  },
  {
    id: '2026-12-22-english', date: '2026-12-22', kind: 'fix', title: 'Английская версия без русского текста',
    items: [
      'В [«Что делать»](roadmap/route) на английском переведены вкладка Path, направления и занятия.',
      'Гайды Fishing, Mining, Rift, Slayer и Chocolate Factory на английском тоже без русских строк.',
      'Подпись к заданиям на день в «Обзоре» объясняет, когда обновляется профиль.',
    ],
  },
  {
    id: '2026-12-21-open', date: '2026-12-21', kind: 'better', title: 'Профиль обновляется при открытии',
    items: [
      'Открытый ник, перезагрузка страницы или вход на сайт подтягивают свежий профиль, если он старше 10 минут.',
      'Кнопка «Обновить» справа вверху обновляет профиль сразу, не чаще раза в минуту.',
    ],
  },
  {
    id: '2026-12-21-mage-enchants', date: '2026-12-21', kind: 'fix', title: 'Советы чар: маг, AOTE и удочки',
    items: [
      'Оружию мага советуются Giant Killer и Cubism: они усиливают урон способностей.',
      'Aspect of the End, Aspect of the Void и Rogue Sword — Ultimate Wise, способность дешевле по Mana.',
      'Удочкам — Impaling и новая Looting: урон и Magic Find по Sea Creatures.',
    ],
  },
  {
    id: '2026-12-20-gear-enchants', date: '2026-12-20', kind: 'fix', title: 'Советы по улучшению оружия и брони',
    items: [
      'Убранные из игры Chance, Divine Gift и старая Looting не советуются; новая Looting — до VII.',
      'Названия как в игре: Drain, Gravity, Dragon Tracer, Duplex; Endcap Pointy Eye, Severed Hand и другие.',
      'Броня Farming — Pesterminator, Foraging — Forest Pledge; Equipment — Green Thumb или Cayenne.',
      'Master Star — только на вещи Dungeons; Recombobulator на Divine, Power Orb и Flare не советуется.',
    ],
  },
  {
    id: '2026-12-20-tool-enchants', date: '2026-12-20', kind: 'fix', title: 'Чары инструментов — под культуру',
    items: [
      'Мотыге для Wheat советуется Turbo-Wheat, Melon Dicer — Turbo-Melon; чужая Turbo помечается к замене.',
      'Полный набор для Farming Tools, кирок, топоров и удочек: Harvesting VI, Dedication IV, Absorb, Flash.',
      'Уровни выше книги тоже в списке: Turbo Gourd, Silex, Severed Pincer и другие Endcap.',
    ],
  },
  {
    id: '2026-12-20-refresh', date: '2026-12-20', kind: 'better', title: 'Профиль обновляется кнопкой «Обновить»',
    items: [
      'Свежий профиль из Hypixel приходит по кнопке «Обновить» справа вверху.',
      'Рядом с кнопкой видно, когда профиль обновлялся в последний раз.',
    ],
  },
  {
    id: '2026-12-19-museum', date: '2026-12-19', kind: 'fix', title: 'Музей засчитывает сданные сеты',
    items: [
      'Исправлена ошибка в расчёте: [Музей](museum) не засчитывал сданные сеты и давал их частям 0 SkyBlock XP.',
      'Сеты брони и Equipment советуются к сдаче только целиком.',
    ],
  },
  {
    id: '2026-12-18-networth', date: '2026-12-18', kind: 'fix', title: '«Состояние» без случайных скачков',
    items: [
      'Исправлена ошибка в расчёте: [оценка состояния](gear#networth) иногда резко вырастала без причины.',
      'Вещь, у которой на аукционе остался один дорогой лот, считается по обычной цене за неделю.',
    ],
  },
  {
    id: '2026-12-18-dungeonreq', date: '2026-12-18', kind: 'fix', title: 'Требования Catacombs у вещей уточнены',
    items: [
      'Catacombs у Superior Dragon Armor, Perfect Armor и Revenant Falchion нужен только в Dungeons — так и помечено в [вики](wiki).',
    ],
  },
  {
    id: '2026-12-18-phone', date: '2026-12-18', kind: 'better', title: 'Гайды на телефоне открываются быстрее',
    items: [
      'Длинные [гайды](guides) — Hunting, Fishing, Mining — открываются и листаются без подвисаний.',
      'Плитки Powder в гайде Mining умещаются на экране телефона.',
    ],
  },
  {
    id: '2026-12-16-patches', date: '2026-12-16', kind: 'better', title: 'Патчноуты SkyBlock по категориям',
    items: [
      '[Патчноуты SkyBlock](news/hypixel) открываются первыми: обновления игры, тесты Alpha, акции и анонсы.',
      'Свежий патч отмечается своим счётчиком и окошком, отдельно от обновлений сайта.',
      'На телефоне раздел открывается колокольчиком вверху экрана.',
    ],
  },
  {
    id: '2026-12-15-vanquisher', date: '2026-12-15', kind: 'fix', title: 'Vanquisher и удочки: точнее советы',
    items: [
      '«Охота на Vanquisher» в [Заработке](money) считает 2 Nether Star с босса, а не 3.',
      'Первая ступень удочки в плане — Rod of the Sea: Auger Rod в игре уже не получить.',
    ],
  },
  {
    id: '2026-12-15-obtain', date: '2026-12-15', kind: 'fix', title: 'Forge: запасы считаются один раз',
    items: [
      'В [Вики](wiki) способ Forge не считает один и тот же материал из хранилищ дважды.',
      'Шанс лута боссов Catacombs указан по каждому сундуку, как на вики игры.',
    ],
  },
  {
    id: '2026-12-14-picks', date: '2026-12-14', kind: 'new', title: '«Заработок»: что выбрать сейчас',
    items: [
      'Над способами в [Заработке](money) три подборки: выгодное, надёжное и перспективное.',
      'Перспективное учитывает бюджет кошелька и банка, сортируется по окупаемости или приросту, Powder — отдельно от монет.',
    ],
  },
  {
    id: '2026-12-14-slayer', date: '2026-12-14', kind: 'fix', title: 'Slayer в «Заработке» по своим победам',
    items: [
      'Доход Slayer считается по тиру, пройденному хотя бы 5 раз, а следующий тир — с оценкой, по силам ли он.',
    ],
  },
  {
    id: '2026-12-14-sessions', date: '2026-12-14', kind: 'new', title: '«Заработок» по своим замерам',
    items: [
      'В окне способа в [Заработке](money) можно вручную вписать свои замеры: время игры и заработанные монеты.',
      'Набралось 30 минут за месяц — доход способа считается по этим записям; у способов на удаче нужно дольше.',
      'Для Scatha, Crystal Nucleus и Slayer можно записать число червей, ранов или боссов — тогда хватит 30 минут.',
    ],
  },
  {
    id: '2026-12-14-gems', date: '2026-12-14', kind: 'fix', title: '«Заработок»: точнее гемы и Diana',
    items: [
      'Ошибка в расчёте: добыча гемов в [Заработке](money) не учитывала Scatha на дрели и выбранную способность кирки.',
      'В окне гемов видны статы по источникам, порог тиков, продажа по формам и что надето сейчас.',
      'Для Diana можно вписать своё число нор в час: доход считается по Griffin, лопате и Magic Find.',
    ],
  },
  {
    id: '2026-12-13-path', date: '2026-12-13', kind: 'new', title: '«Что делать»: вкладка «Путь»',
    items: [
      'В [«Что делать»](roadmap/route) выбирается одно направление, шаги идут дорожками: Dungeons, Slayers, Kuudra и другие.',
      'Закрытые цели стоят на той же дорожке с причиной: не хватает силы, монет, уровня или идёт не то событие.',
      'Переключатель «покупать / фармить» меняет шаги: при «покупать» вещи дороже свободных монет уходят в закрытые.',
      'Прежний план остался на вкладке «Шаги».',
    ],
  },
  {
    id: '2026-12-13-petopen', date: '2026-12-13', kind: 'fix', title: 'Питомец в «Заработке» открывается',
    items: ['Исправлена ошибка: питомец в блоке «Посчитано с твоими вещами» в [Заработке](money) не открывал карточку.'],
  },
  {
    id: '2026-12-13-greenhouse', date: '2026-12-13', kind: 'better', title: 'Greenhouse: путь до цели по этапам',
    items: [
      '[Цель и сетка](greenhouse#grid) раскладывает путь до мутации на этапы: что и сколько посадить на каждом.',
      'Растения 2×2 и 3×3 стоят на сетке одним блоком, у мутаций подписан блок под ними; есть «Очистить всё».',
    ],
  },
  {
    id: '2026-12-13-slayerbows', date: '2026-12-13', kind: 'better', title: 'Slayer: оружие под каждого босса',
    items: [
      'Готовность к [Tarantula Broodfather](guides/slayer-spider) и [Voidgloom Seraph](guides/slayer-enderman) считается и с луком, если он сильнее меча.',
      'Voidgloom принимает стрелы только из Juju Shortbow и Terminator, а Ferocity вне Hitshield режется вчетверо.',
      'Revenant Horror и Sven Packmaster считаются только с оружием ближнего боя: стрелы на них не действуют.',
      'Блок «Чем бить» в гайдах слееров: какой урон проходит по боссу и чем сбивать Egg Sacs у Tarantula.',
    ],
  },
  {
    id: '2026-12-12-fairyreward', date: '2026-12-12', kind: 'fix', title: 'Обмен Fairy Souls: верная награда',
    items: [
      'В [плане](roadmap) обмен у Tia обещает то, что он даёт: +10 SkyBlock XP, на части обменов слот Backpack.',
    ],
  },
  {
    id: '2026-12-12-petsources', date: '2026-12-12', kind: 'fix', title: 'Вики: Ghoul и Tarantula после 0.28',
    items: [
      'В [вики](wiki): Ghoul падает Common с Crypt Ghoul и Golden Ghoul, Tarantula — с Arachne, дальше редкость поднимает Kat.',
      'Питомцы Oringo помечены: они продаются только в Traveling Zoo.',
    ],
  },
  {
    id: '2026-12-12-greenhouse', date: '2026-12-12', kind: 'better', title: 'Greenhouse: клетки и мутации из игры',
    items: [
      '[Развитие](greenhouse#path) само отмечает мутации, изученные в Crop Analyzer.',
      '[Сетка](greenhouse#grid) показывает клетки, открытые в игре, и подбирает посадку под них.',
    ],
  },
  {
    id: '2026-12-12-combatloot', date: '2026-12-12', kind: 'fix', title: 'Заработок: дроп боёв по вики',
    items: [
      'Ошибка в расчёте: в [Заработке](money) шансы дропа слееров, Zealot, Ghost и Automaton были устаревшими, теперь по вики.',
      'Сундуки Catacombs и Kuudra считаются по таблицам вики, к дропу добавлены краски и осколки слееров.',
    ],
  },
  {
    id: '2026-12-11-mining', date: '2026-12-11', kind: 'better', title: 'Mining: сборки HotM и Scatha',
    items: [
      'В [гайде Mining](guides/mining) дерево HotM разобрано по занятиям: Mineshafts, Glacite-задания, Mithril, руды и блоки, Scatha, Nucleus.',
      'Scatha после патча 0.28: питомец падает только Common с шансом 0,75%, доход пересчитан.',
      'Токены HotM: Core of the Mountain даёт +1 уже с 1 уровня, всего 25.',
      'Fossil Muncher: окаменелость раз в день за 25 000 Glacite Powder и 100 Fossil Essence.',
    ],
  },
  {
    id: '2026-12-11-guidefacts', date: '2026-12-11', kind: 'fix', title: 'Гайды: цифры сверены с вики',
    items: [
      'Расчёт урона: Sharpness, Smite и Ender Slayer по актуальным значениям, HP и урон боссов Spider и Enderman обновлены.',
      'Ender Dragon Pet: шансы 0,02% и 0,1% за глаз; Bestiary «Dragon» даёт +3 Magic Find за уровень.',
      'Bal Pet после 0.28 падает Common, редкость поднимает Kat; токенов Heart of the Forest — 17.',
      'Taming, Alchemy, Rift: цены Zog, уровни Fann, Exp Share до 47%, Pet Growth вместо Pet Luck, награды глаз Porhtal.',
    ],
  },
  {
    id: '2026-12-10-blazegear', date: '2026-12-10', kind: 'fix', title: 'Блок Equipment видит надетое',
    items: [
      'В гайде [Inferno Demonlord](guides/slayer-blaze) и других гайдах слот Equipment показывает то, что надето, а лучшую вещь из рюкзака предлагает надеть.',
      'Для Blaze Slayer советуется Crimson Armor: Dominus пробивает Hellion Shield; уточнены тиры босса и апгрейд Wisp.',
      'В «Недоступных вещах» гайдов слееров только боевые вещи; сет для Trophy Fishing там больше не показывается.',
      'В «Что надеть» видно, что надето сейчас, если подобранный набор лежит в Wardrobe.',
    ],
  },
  {
    id: '2026-12-09-dungeonparts', date: '2026-12-09', kind: 'new', title: 'Dungeons: отдельные части брони',
    items: [
      'В [Классах](guides/dungeons#classes) появились части со своим бонусом без полного сета: Skeleton Master Chestplate, Wither Goggles, Mender.',
      'Строка «Шлем по этажу»: Golden и Diamond Head для F1–F7 с прогрессом Boss Collection и тем, где взять.',
      'Лучнику с Skeleton Master Chestplate показан средний удар до и после замены нагрудника.',
      'Шлем танка и лекаря: вместо устаревшего Reaper Mask советуется линия Mender.',
    ],
  },
  {
    id: '2026-12-09-newicons', date: '2026-12-09', kind: 'fix', title: 'У новых предметов появились иконки',
    items: [
      'Предметы патча 0.28 (Fishing Outpost, Pet Growth и другие) показываются с настоящими иконками.',
      'Описания «как в игре» у этих предметов переведены на русский.',
    ],
  },
  {
    id: '2026-12-09-hasteline', date: '2026-12-09', kind: 'fix', title: 'Линейка Haste учтена в Аксессуарах',
    items: [
      'Исправлена ошибка: [Аксессуары](accessories) предлагали Haste Talisman, когда в сумке уже Ring или Artifact.',
      'То же исправлено для Wolf Ring и всей линейки Fish Affinity.',
    ],
  },
  {
    id: '2026-12-09-xmas', date: '2026-12-09', kind: 'better', title: 'Новогодняя тема стала наряднее',
    items: [
      'Над шапкой сайта мигает гирлянда, а остров на [Обзоре](overview) стоит под снегом, с ёлкой и подарками.',
      'Снег теперь из резных снежинок трёх размеров, его стало больше.',
      'Снег и гирлянда выключаются кнопками внизу меню, на телефоне — в «Ещё».',
    ],
  },
  {
    id: '2026-12-08-patch028', date: '2026-12-08', kind: 'better', title: 'Гайды под обновление 0.28',
    items: [
      '[Taming](guides/taming#xp): Pet Luck заменён на Pet Growth, опыт питомцев считается по новым источникам.',
      '[Wolf Slayer](guides/slayer-wolf): появился Tier V, обновлены разблокировки и плащи Destruction и Annihilation.',
      '[Mining](guides/mining): путь начинается с Golemforge и Deep Caverns, Garden-валюта теперь Brass.',
    ],
  },
  {
    id: '2026-12-07-drills', date: '2026-12-07', kind: 'fix', title: 'Буры показываются целиком',
    items: [
      'Иконки буров в [плане](roadmap) и [гайде Mining](guides/mining) рисуются целиком, а не одной рукоятью.',
    ],
  },
  {
    id: '2026-12-07-fisharmor', date: '2026-12-07', kind: 'fix', title: 'Совет по рыболовной броне точнее',
    items: [
      'Шаг про рыболовную броню в [«Что делать»](roadmap) считает с надетого сета: после Diver\'s Armor — Abyssal или Shark Scale.',
    ],
  },
  {
    id: '2026-12-07-islands', date: '2026-12-07', kind: 'new', title: 'Карты островов с NPC и душами',
    items: [
      'Fairy Souls в [Душах и коллекциях](guides/collectibles#fairy-sources) стоят точками на карте острова.',
      'Страница NPC в [вики](wiki) показывает, где он стоит, и путь по тропам от ближайшего warp.',
      'Карты есть для Hub, Spider\'s Den, Farming Islands, Dwarven Mines и Jerry\'s Workshop.',
    ],
  },
  {
    id: '2026-12-07-map', date: '2026-12-07', kind: 'new', title: 'Схема острова с путём до рыбы',
    items: [
      'Карточка трофейной рыбы в [вики](wiki) рисует Crimson Isle сверху: зона ловли, точка и путь по тропам.',
      'Старт пути — любой warp острова или нажатие на схему там, где стоишь; длина пути считается в блоках.',
      'Схему можно приблизить и развернуть на весь экран; в гайде [Trophy Fish](guides/trophy#fish) она открывается кнопкой у вида.',
    ],
  },
  {
    id: '2026-12-07-trophy', date: '2026-12-07', kind: 'better', title: 'Где ловить каждую Trophy Fish',
    items: [
      'Карточка трофейной рыбы в [вики](wiki) называет зону, условие ловли, шанс вида и долю тира.',
      'Блок [Все 18 видов](guides/trophy#fish) в гайде Trophy Fish идёт сразу после наград Odger.',
    ],
  },
  {
    id: '2026-12-07-taming', date: '2026-12-07', kind: 'fix', title: 'Гайд Taming снова открывается',
    items: [
      'Исправлен сбой, из-за которого [гайд Taming](guides/taming) не открывался с активным питомцем 100 уровня без предмета.',
    ],
  },
  {
    id: '2026-12-07-armor', date: '2026-12-07', kind: 'better', title: 'Броня по классам и ролям',
    items: [
      '[Классы](guides/dungeons#classes) в гайде Dungeons: оружие и броня каждого класса, класс выбирается переключателем.',
      '[Броня Kuudra](guides/kuudra#armor): статы сетов по тирам и тир, с которого сет обгоняет броню Wither.',
      '[Звёзды и prestige](guides/kuudra#stars): сколько звёзд и Crimson Essence осталось до следующего тира.',
      'Лучнику план советует Terror Armor, ближнему бою — Crimson Armor, с учётом уже купленных частей.',
    ],
  },
  {
    id: '2026-12-07-accmech', date: '2026-12-07', kind: 'better', title: 'Powers и Tuning в «Аксессуарах»',
    items: [
      '[Аксессуары](accessories#maxwell): под планом — выбор Power под свой стиль, Tuning Points и слоты Accessory Bag.',
      'Отдельного гайда Accessories больше нет: всё собрано в одном разделе.',
    ],
  },
  {
    id: '2026-12-06-combat', date: '2026-12-06', kind: 'better', title: 'Combat: расчёт по своему оружию',
    items: [
      '[Combat](guides/combat#combat-formula) считает удар лучшим оружием профиля: мечом или луком, с нужным ему Crit Chance.',
      '[Роль и снаряжение](guides/combat#combat-role): оружие, броня вне Dungeons и питомцы для каждой из четырёх ролей.',
      'Блок «Где качать Combat» показывает зоны по порогам уровня и опыт за каждого моба.',
    ],
  },
  {
    id: '2026-12-06-rod', date: '2026-12-06', kind: 'new', title: 'Trophy Fish: что улучшить в удочке',
    items: [
      'Блок [Удочка: что улучшить](guides/trophy#rod) показывает цену каждого улучшения и сколько часов до Master оно снимает.',
      'Trophy Line и звёзды удочки входят в Trophy Chance.',
      'Vanille в личном плане считается на Starter Lava Rod.',
    ],
  },
  {
    id: '2026-12-06-hypixel', date: '2026-12-06', kind: 'new', title: 'Новости Hypixel в пересказе',
    items: [
      'Вкладка [Новости Hypixel](news/hypixel) коротко пересказывает обновления SkyBlock с точными числами.',
      'Ярлык поста говорит, вышло ли изменение в игре или пока тестируется на Alpha.',
      'Названия предметов открывают карточку вики, под постом — ссылка на оригинал.',
    ],
  },
  {
    id: '2026-12-06-greenhouse', date: '2026-12-06', kind: 'new', title: 'Новый раздел: Greenhouse и мутации',
    items: [
      '[Развитие](greenhouse#path) показывает следующую мутацию, а «Что посадить» — весь путь до семян.',
      '[Сетка](greenhouse#grid) проверяет расстановку и подбирает посадку под открытые клетки.',
      'Прибыль мутаций считается по живым ценам, а способ Greenhouse в «Заработке» получил монеты в час.',
    ],
  },
  {
    id: '2026-12-06-snow', date: '2026-12-06', kind: 'new', title: 'Новогодняя тема: на сайте идёт снег',
    items: [
      'Снег идёт до 14 января и выключается кнопкой «Снег» внизу меню, на телефоне — в «Ещё».',
    ],
  },
  {
    id: '2026-12-06-books', date: '2026-12-06', kind: 'fix', title: 'Книги чар: купить или собрать',
    items: [
      'Карточка книги в [вики](wiki) отмечает «выгоднее всего» один способ: купить на Bazaar или собрать на Anvil.',
      'Цены сравниваются одинаково: покупка сразу с покупкой сразу, заявка с заявкой.',
    ],
  },
  {
    id: '2026-12-06-equipment', date: '2026-12-06', kind: 'fix', title: 'Надетый Equipment виден в гайдах',
    items: [
      'Исправлена ошибка: [Equipment в гайде Farming](guides/farming#equipment) показывал надетый Peony-набор пустыми слотами.',
      'Требования Garden у вещей Equipment отмечаются выполненными при нужном уровне.',
    ],
  },
  {
    id: '2026-12-05-events', date: '2026-12-05', kind: 'new', title: 'Chocolate Factory, Carnival, The Great Spook',
    items: [
      '[Chocolate Factory](guides/chocolate#shop): цены магазина, уровни фабрики, сотрудники и кролики по редкости.',
      '[Carnival](guides/carnival#masks): три игры с очками на медали, цели Chantelle, маски у Doug и перки Events Shop.',
      '[The Great Spook](guides/spook#alchemist): как добыть каждый предмет для Tyashoi Alchemist и сколько ждать Primal Fear.',
    ],
  },
  {
    id: '2026-12-05-museum', date: '2026-12-05', kind: 'better', title: 'Музей и коллекции: вехи, Tia, Abiphone',
    items: [
      '[Музей](guides/museum#milestones): награды вех по номерам, план до следующей вехи и предметы, которые уже можно сдать.',
      '[Души и коллекции](guides/collectibles#tia): обмены у Tia со слотами Backpack, модели Abiphone и чехлы с ценами.',
    ],
  },
  {
    id: '2026-12-05-minions', date: '2026-12-05', kind: 'better', title: 'Гайды «Миньоны» и Bestiary пересобраны',
    items: [
      '[Миньоны](guides/minions#types): все типы по скиллам с коллекцией рецепта и своим тиром, продавцы Tier XII.',
      'Лестница слотов продлена до 700 крафтов: всего до 32 слотов вместе с Elizabeth.',
      'Улучшения, топливо и всё, что ускоряет миньонов: эффект, цена и отметка «есть».',
      '[Bestiary](guides/bestiary#rare): редкий дроп с бонусом Magic Find и все семейства по разделам.',
    ],
  },
  {
    id: '2026-12-05-dragons', date: '2026-12-05', kind: 'better', title: 'Гайды Dragons и Diana пересобраны',
    items: [
      '[Dragons](guides/dragons#fight): атаки дракона, 6 кристаллов, шанс Superior по глазам с Recombobulator 3000.',
      'Броня драконов карточками с рецептом и ценой, Draconic Altar и материалы из дропа.',
      '[Diana](guides/diana#mobs): шансы дропа мобов по редкости Griffin и своему Magic Find, как часто выходит каждый.',
      'Заработок со 100 нор для каждой редкости Griffin, источники Tracking и вещи ивента по этапам.',
    ],
  },
  {
    id: '2026-12-05-combat', date: '2026-12-05', kind: 'new', title: 'Новый гайд Combat',
    items: [
      '[Combat](guides/combat): девять боевых статов с числами своего профиля и приростом урона от каждого.',
      '[Удар по шагам](guides/combat#combat-formula): оружие, множители, крит и скорость, отдельно магия и EHP.',
      'Оружие и броня по ролям от первого меча до Endgame, вся боевая экипировка по этапам.',
    ],
  },
  {
    id: '2026-12-05-clicks', date: '2026-12-05', kind: 'fix',
    title: 'Карточки предметов и Вики без сбоев',
    items: [
      'Исправлен сбой, из-за которого карточка предмета иногда гасила весь сайт.',
      'Раздел «Миньоны» в [Вики](wiki) открывается без ошибки, а Cocoa Beans и Raw Salmon — полной карточкой.',
      'Строки сетов в [Снаряжении](gear) открывают карточку, поиск в шапке больше не налезает на цены.',
    ],
  },
  {
    id: '2026-12-05-trophytime', date: '2026-12-05', kind: 'fix',
    title: 'Trophy Fish: точнее время плана',
    items: [
      '[Личный план](guides/trophy#plan) считает время по Fishing Speed удочки и Hunter Armor: исправлена ошибка в расчёте.',
      'Fishing: шаги «Что делать» разделены на воду, лаву и Trophy Fish по тому, где идёт рыбалка.',
      'Плитки Trophy Chance и другие плитки с вещами в гайдах открывают карточку предмета или питомца.',
      'В плане можно выбрать лавовую удочку: первой стоит та, с которой Master ближе всего.',
    ],
  },
  {
    id: '2026-12-05-skills', date: '2026-12-05', kind: 'better',
    title: 'Зачарования, зелья и питомцы в гайдах',
    items: [
      '[Enchanting](guides/enchanting#enchants): все зачарования по типу вещи с эффектом, источником и ценой книги.',
      'Alchemy: все зелья с эффектом, длительностью и коллекцией, которая открывает рецепт.',
      '[Taming](guides/taming#kat-costs): цена и срок каждого повышения у Kat, со скидкой за уровень питомца.',
      'Питомцы по скиллам и все предметы питомцев: что дают и как получить.',
    ],
  },
  {
    id: '2026-12-05-seadrops', date: '2026-12-05', kind: 'better',
    title: 'Редкий дроп Sea Creatures в Fishing',
    items: [
      '[Fishing](guides/fishing#sea-drops): редкий дроп каждого Sea Creature с шансами, по зонам.',
      'Уровни Fishing с тем, что открывает каждый, и путь снаряжения по этапам.',
      '[Trophy Fish](guides/trophy#tiers): что поднимает шанс золотого и алмазного трофея.',
      'Стат трофеев называется Trophy Chance, как в игре; уровни Sea Creatures сверены с вики.',
    ],
  },
  {
    id: '2026-12-05-forge', date: '2026-12-05', kind: 'better',
    title: 'Гайд The Forge: все рецепты',
    items: [
      '[The Forge](guides/forge#speed): слоты, Quick Forge и остальное, что ускоряет ковку.',
      'Рецепты кузницы по группам: время, материалы и нужный уровень HotM.',
      'Слотов кузницы до 7, а Quick Forge на 20 уровне даёт −30%: исправлена ошибка в расчёте.',
      '[Mining](guides/mining#hotm-levels): что открывают уровни HotM и Mining, путь по этапам.',
    ],
  },
  {
    id: '2026-12-05-wikiuse', date: '2026-12-05', kind: 'fix',
    title: 'Вики отличает мутации от крафта',
    items: [
      'Карточка вещи в [вики](wiki) пишет, куда она идёт: в мутации, Forge, Anvil, Prestige или в крафт.',
      'Кнопка «В план покупок» есть только у вещей, которые продаются на Bazaar или аукционе.',
    ],
  },
  {
    id: '2026-12-05-foraging', date: '2026-12-05', kind: 'better',
    title: 'Новые гайды Foraging и Hunting',
    items: [
      '[Foraging](guides/foraging#sweep): откуда берутся Sweep и Foraging Fortune и сколько из каждого источника уже взято.',
      'Деревья Galatea с порогами Sweep, топоры и броня по цепочкам, лавки Agatha и Miria, лут Tree Gifts.',
      '[Hunting](guides/hunting#methods): пять способов охоты, инструменты от первого к лучшему и порядок атрибутов.',
      'Все осколки по редкости с эффектом и местом добычи, фьюжн и уровни Foraging с 51 по 57.',
    ],
  },
  {
    id: '2026-12-05-kuudra', date: '2026-12-05', kind: 'better',
    title: 'Новые гайды Kuudra и Crimson Isle',
    items: [
      '[Kuudra](guides/kuudra#tiers): тиры с лутом сундука, цена ключа по живым ценам и средний доход с забега.',
      'Броня Kuudra по комплектам с лесенкой тиров, звёзды и prestige со стоимостью в Crimson Essence.',
      '[Crimson Isle](guides/crimson#rep): титулы фракции, все способы набрать репутацию, Dojo и пояса.',
      'Мини-боссы с шансом Kuudra Key и редким дропом, мобы по зонам, Vanquisher и Matriarch.',
    ],
  },
  {
    id: '2026-12-04-garden', date: '2026-12-04', kind: 'new',
    title: 'Гайд Garden и новый Farming',
    items: [
      '[Farming](guides/farming#ff): откуда берётся Farming Fortune и сколько из каждого источника уже взято.',
      'Культуры с инструментами от Mk. I до Mk. III, броня фермера и доход с часа по своему Farming Fortune.',
      '[Garden](guides/garden#levels) отдельным гайдом: уровни, участки, Crop Upgrades, Visitors, Composter и Pests.',
      'Greenhouse: все 40 мутаций с растениями и почвой, а ещё Garden Chips со своими уровнями.',
    ],
  },
  {
    id: '2026-12-04-accessories', date: '2026-12-04', kind: 'new',
    title: 'Гайды Accessories и Reforges',
    items: [
      '[Аксессуары](accessories#acc-planner): шаги по своей сумке от самого дешёвого за 1 Accessory Power, линейки и слоты.',
      'Powers у Maxwell со статами при своём Accessory Power, Tuning Points и цена одного очка разными способами.',
      '[Reforges](guides/reforges#list): все reforges по виду вещи со статами, камнем и ценой применения.',
      'Magical Power на сайте называется Accessory Power, как в игре с июля 2026.',
    ],
  },
  {
    id: '2026-12-04-dungeons', date: '2026-12-04', kind: 'better',
    title: 'Dungeons и Essence по-новому',
    items: [
      '[Этажи Catacombs](guides/dungeons#floors): вход, свои заходы, Essence за заход и лут сундуков с шансами и ценами.',
      '[Заработок в данжах](guides/dungeons#money): средний доход с каждого сундука своего этажа по живым ценам.',
      'Master Mode M1–M7 отдельным блоком: что нужно для входа и чего не хватает по своим вещам.',
      'Гайд Essence: где взять каждую Essence, перки и звёзды карточками, Wither и Undead Essence по этажам.',
    ],
  },
  {
    id: '2026-12-04-rift', date: '2026-12-04', kind: 'better',
    title: 'Rift: свои вещи, Rift Time, Motes',
    items: [
      '[Что надеть в Rift](guides/rift#wear): надетое и лежащее в Rift, статы Rift и следующая вещь на каждый слот.',
      'Rift Time разложен по источникам: сколько уже набрано и сколько ещё можно добрать.',
      '[Riftstalker Bloodfiend](guides/slayer-vampire#wear): удары до победы на каждом тире и доход с квеста в Motes.',
      'Зоны, таймчармы, покупки и способы заработка Motes — карточками, с отметками пройденного.',
    ],
  },
  {
    id: '2026-12-04-revenant', date: '2026-12-04', kind: 'better',
    title: 'Гайды всех шести Slayers по-новому',
    items: [
      '[Дроп босса](guides/slayer-zombie#slayer-drops): шанс, с какого тира и с какого уровня Slayer падает каждая вещь.',
      'Путь по этапам, цепочки снаряжения и питомцы — карточками, вещи открываются в вики.',
      'Куда идёт каждый материал босса и доход с босса своего тира по живым ценам, с учётом Magic Find.',
      'Tarantula Broodfather и Sven Packmaster: HP и механики каждого тира; Vampire Slayer требует Sven Packmaster T3.',
    ],
  },
  {
    id: '2026-12-04-essence', date: '2026-12-04', kind: 'better',
    title: 'Откуда брать каждую Essence',
    items: [
      'Wither и Undead Essence в [вики](wiki): сколько дают сундуки Catacombs за забег, от F1 до M7.',
      'Crimson Essence — сколько приходит из сундуков Kuudra, от Basic до Infernal.',
      'Для каждой Essence видно, какие вещи выгоднее всего разобрать и у кого.',
      'Fossil, Safari, Forest, Diamond и Gold Essence — с главными способами: Fossil Excavator, Critters, Crystal Hollows.',
    ],
  },
  {
    id: '2026-12-04-wiki-card', date: '2026-12-04', kind: 'new',
    title: 'Новая карточка предмета в вики',
    items: [
      'Улучшения в [вики](wiki) посчитаны точно: сколько % урона или EHP даёт каждый шаг и цена за +1%.',
      'Пометки «выгодно» и «дорого за мало», у брони — расчёт на весь сет, у питомцев и миньонов — свои вкладки.',
      'Все способы получить вещь собраны в один блок «Как получить», у сета брони — статы и цена за все куски.',
    ],
  },
  {
    id: '2026-12-04-kuudra-books', date: '2026-12-04', kind: 'fix',
    title: 'Книги чар из сундуков Kuudra',
    items: [
      'Fatal Tempo, Inferno и книги Vitality в [вики](wiki) — из сундуков Kuudra, с шансом по тирам.',
    ],
  },
  {
    id: '2026-12-04-dungeon-chests', date: '2026-12-04', kind: 'fix',
    title: 'Лут боссов Dungeons — из сундуков',
    items: [
      "Necron's Handle, Wither Catalyst и другой лут боссов в [вики](wiki) — из сундука после босса, а не с убийства.",
      'Шансы этажа и его Master Mode видны вместе, с ценой открытия сундука.',
      'Лут с разных этажей собран в одну строку на сундук: «F5–F7, M5–M7 → Bedrock Chest».',
    ],
  },
  {
    id: '2026-12-04-wiki-ways', date: '2026-12-04', kind: 'better',
    title: 'Вики: где взять ещё 270 вещей',
    items: [
      'В карточках [вики](wiki) появились способы получить квестовые вещи, находки Rift, Garden, Dungeons и Chocolate Shop.',
      'Порталы для Private Island собираются на Anvil: Portalizer и Travel Scroll нужного острова.',
    ],
  },
  {
    id: '2026-12-04-ironman-npc', date: '2026-12-04', kind: 'fix',
    title: 'Ironman: без советов про AH',
    items: [
      'В [Заработке](money) и «Миньонах» у Ironman, Stranded и Bingo доход по ценам NPC, без Bazaar и аукциона.',
      'В «Аксессуарах» и карточке предмета вместо аукциона — NPC, крафт и добыча.',
      'Dark Auction в «Как получить» виден и Ironman: туда пускают, закрыт он только для Stranded и Bingo.',
    ],
  },
  {
    id: '2026-12-04-wiki-mf', date: '2026-12-04', kind: 'new',
    title: 'Свой Magic Find в дропе вики',
    items: [
      'После входа в дропе мобов в [вики](wiki) рядом с шансом видна прибавка от своего Magic Find.',
      'Кнопка с числом Magic Find открывает, из чего он набран; питомцам добавляется Pet Luck.',
      '[Путь по этапам](wiki#wiki-path) отмечает текущий этап и вещи, которые уже есть.',
    ],
  },
  {
    id: '2026-12-04-book-chain', date: '2026-12-04', kind: 'new',
    title: 'Книги чар: вся цепочка и цена',
    items: [
      'У книги в [вики](wiki) видно, сколько книг каждого уровня нужно, например 16 × Legion I на Legion V.',
      'Рядом цены Bazaar и подсказка, что дешевле: собрать самому или купить сразу.',
      'Описание как в игре стоит в карточке предмета первым и показано целиком.',
    ],
  },
  {
    id: '2026-12-04-wiki-path', date: '2026-12-04', kind: 'better',
    title: 'Путь по этапам в вики точнее',
    items: [
      '[Путь по этапам](wiki#wiki-path) сразу показывает все направления, питомца — один раз на все редкости.',
      'Броня считается комплектами, а лопаты и кирки перешли из Combat в Mining.',
      'Этап вещи считается по всему пути добычи: крафт, шанс дропа, нужные Slayer, этажи и скиллы.',
    ],
  },
  {
    id: '2026-12-03-wiki-world', date: '2026-12-03', kind: 'new',
    title: 'Вики: мобы, NPC и острова',
    items: [
      'В [вики](wiki) появились страницы мобов, NPC и островов, связанные между собой.',
      'У моба — как его найти или призвать и дроп по шансам, у NPC — магазин наборами.',
      'Разделы предметов с фильтром по этапу, ветке, редкости и способу получения.',
    ],
  },
  {
    id: '2026-12-03-wiki-item', date: '2026-12-03', kind: 'better',
    title: 'Предмет в вики: способности и шаги',
    items: [
      'У предмета в [вики](wiki) все статы и способности: кнопка, урон, мана и перезарядка.',
      '«Как получить» расписано шагами: от первого моба до нужного босса или сундука.',
      'Звёзды за Essence и слоты Gemstone показаны вместе с ценой улучшения.',
    ],
  },
  {
    id: '2026-12-02-fairy-sources', date: '2026-12-02', kind: 'better',
    title: 'Fairy Souls: отметки всех источников',
    items: [
      'Рыбалку, Catacombs и другие источники можно отметить в [Душах и коллекциях](guides/collectibles).',
      'Общий прогресс Fairy Souls отделён от отметок точек на островах.',
    ],
  },
  {
    id: '2026-12-02-mining-drill', date: '2026-12-02', kind: 'better',
    title: 'Улучшение бура — в Mining',
    items: [
      'Детали и переход на следующий бур собраны в [гайде Mining](guides/mining).',
      'Стоимость докупки компонентов учитывает установленные детали, для модуля есть варианты.',
    ],
  },
  {
    id: '2026-11-30-slayer-requirements',
    date: '2026-11-30',
    kind: 'fix',
    title: 'Снаряжение для Slayer учитывает требования',
    items: ['В [гайдах Slayer](guides/slayer-zombie#wear) исправлен подбор вещей, закрытых уровнем персонажа.'],
  },
  {
    id: '2026-11-30-fairy-hints',
    date: '2026-11-30',
    kind: 'better',
    title: 'Подсказки к Fairy Souls уточнены',
    items: ['Две близкие точки у Taylor’s Shop в [гайде](guides/collectibles) получили разные ориентиры.'],
  },
  {
    id: '2026-11-30-account-marks',
    date: '2026-11-30',
    kind: 'better',
    title: 'Отметки сохраняются у всех',
    items: [
      'Fairy Souls и [дела на сегодня](overview#dailies) можно отмечать без входа.',
      'Вход через Discord сохраняет отметки, избранное и настройки на любом устройстве.',
    ],
  },
  {
    id: '2026-11-30-market-history',
    date: '2026-11-30',
    kind: 'fix',
    title: 'История цен за месяц доступна',
    items: ['На [Рынке](market) восстановлена история цен Bazaar за прошедший месяц.'],
  },
  {
    id: '2026-11-29-plan-steps',
    date: '2026-11-29',
    kind: 'better',
    title: 'План ведёт к ближайшим рубежам',
    items: [
      'Скиллы в [плане](roadmap) ведут к ближайшему рубежу, например Combat 15 для входа в Catacombs.',
      'Catacombs идут по этажам: F1 открывается на уровне 1, F7 — на 24.',
      'Новичкам план сначала советует первую броню и Aspect of the End.',
    ],
  },
  {
    id: '2026-11-29-hotm-plan',
    date: '2026-11-29',
    kind: 'better',
    title: 'План HotM учитывает запас Powder',
    items: [
      'Перки в плане дерева HotM в [гайде Mining](guides/mining) идут шагами по 5–7 штук.',
      'У каждого перка видна цель (до 70, макс 50) и до какого уровня хватает нынешнего Powder.',
      'Под планом — сколько Powder ещё нужно до целей сборки.',
      'Перков вместе с проходами в плане не больше, чем свободных Token of the Mountain.',
    ],
  },
  {
    id: '2026-11-29-trophy-cards',
    date: '2026-11-29',
    kind: 'better',
    title: 'Гайд Trophy Fish стал карточками',
    items: [
      'Сверху в [гайде Trophy Fish](guides/trophy#stats) — виды с алмазом, лавовая удочка, Hunter Armor и Trophy Fish Chance.',
      'Личный план до алмаза — карточками: что ловить, где и сколько часов это займёт.',
      'Все 18 видов — карточками с личным шансом и сколько осталось до гарантии золота и алмаза.',
      'Hot Bait и Hellfire Rod попадают в план, когда они по карману.',
    ],
  },
  {
    id: '2026-11-29-trophy-tips',
    date: '2026-11-29',
    kind: 'fix',
    title: 'Точнее советы в гайде Trophy Fish',
    items: [
      'Fisherman Equipment в [гайде Trophy Fish](guides/trophy) не предлагается поверх уже надетых вещей для Fishing.',
      'Radiant Fisher появляется в плане, когда Diamond Essence хватает на следующий уровень.',
    ],
  },
  {
    id: '2026-11-29-mining-cards',
    date: '2026-11-29',
    kind: 'better',
    title: 'Гайд Mining стал карточками',
    items: [
      'Сверху в [гайде Mining](guides/mining) — уровень HotM, весь Powder и сколько его не вложено, путь по HotM.',
      'Вехи Commission и Frozen Corpse — карточками с полосками до следующей награды.',
      'Бур и броня — карточками как в Equipment, питомцы разбиты по задачам: гемы, Glacite, Mithril, Nucleus.',
      'Кристаллы, трупы, RNG Meter и [Fetchur](guides/mining#fetchur) — тоже карточками.',
    ],
  },
  {
    id: '2026-11-29-fishing-cards',
    date: '2026-11-29',
    kind: 'better',
    title: 'Гайд Fishing стал карточками',
    items: [
      'Удочка, детали Roddy и броня в [гайде Fishing](guides/fishing#setup) — карточками: что есть, что улучшить, на что сменить.',
      'Питомцы разбиты по задачам: кого взять на Sea Creatures, сокровища или Trophy Fish и что ему дать.',
      'В блоке [Trophy Fish и награды Odger](guides/fishing#trophy) видно, каких рыб и какого тира не хватает до следующей награды.',
      'Sea Creatures разбиты по зонам с фильтрами, а «Что продаётся» показывает самое дорогое и ходовое прямо сейчас.',
    ],
  },
  {
    id: '2026-11-29-fishing-setup',
    date: '2026-11-29',
    kind: 'better',
    title: 'Fishing: как довести сетап',
    items: [
      'Блок [Довести сетап](guides/fishing#setup): reforge Pitchin\' и Submerged, чары удочки, Washed-up Souvenir, Flaming Flay.',
      'Ammonite в лестнице питомцев стоит по уровню HotM: с HotM 10 он даёт +15% Sea Creature Chance.',
      'В лестнице появился Mythic Hermit Crab для ловли сокровищ и существ Hotspot.',
    ],
  },
  {
    id: '2026-11-29-armor-set',
    date: '2026-11-29',
    kind: 'new',
    title: 'Весь сет брони в карточке',
    items: [
      'Карточка шлема, нагрудника, поножей или ботинок показывает весь сет: что уже есть, цену куска и сумму.',
      'В блоке «Весь сет» — Full Set Bonus, что нужно, чтобы надеть, и крафт каждого куска с ценами.',
    ],
  },
  {
    id: '2026-11-29-plan-fixes',
    date: '2026-11-29',
    kind: 'fix',
    title: 'Советы плана точнее',
    items: [
      '«Без дела лежит» в [плане](roadmap) не предлагает продать Summoning Ring, Power Orb, топоры и другое снаряжение.',
      'Улучшение брони Kuudra появляется после прохождения тира Kuudra, а до этого план ведёт к репутации.',
      'Вместо покупок не по карману, вроде Divan\'s Drill за 2 млрд, план советует ближайший доступный тир.',
      'Кинжалы для Inferno Demonlord план не предлагает купить, если по победам видно, что они уже есть.',
    ],
  },
  {
    id: '2026-11-29-slayer-tiers',
    date: '2026-11-29',
    kind: 'fix',
    title: 'Точнее советы по слеерам',
    items: [
      'Revenant Horror и другие слееры в [плане](roadmap): тир для фарма выбирается по опыту в час и шансу победы.',
      'Vampire Slayer советуется после Globulate Timecharm, а до него план ведёт к Stillgore Château по таймчармам Rift.',
    ],
  },
  {
    id: '2026-11-29-hero-bg',
    date: '2026-11-29',
    kind: 'new',
    title: 'Фон шапки можно выбрать',
    items: [
      'Кнопка [Фон](overview) на «Обзоре»: Ночь, Рассвет, День, Зима, Crimson Isle или The End.',
      'Выбранный фон видят все, кто открывает профиль, после входа на сайт.',
      'Свою картинку видит только сам игрок, остальным показан последний фон с сайта.',
    ],
  },
  {
    id: '2026-11-29-look',
    date: '2026-11-29',
    kind: 'better',
    title: 'Новая внешность сайта',
    items: [
      'Тёмная тема, новые шрифты и спокойные цвета: зелёный для кнопок, золото для уровня и монет.',
      'На [Обзоре](overview) шапка с парящим островом и кнопка «Главное сейчас» к первому шагу плана.',
      'Вместо эмодзи по всему сайту иконки предметов из игры.',
    ],
  },
  {
    id: '2026-11-29-hotf-tree',
    date: '2026-11-29',
    kind: 'fix',
    title: 'План HotF строится по цепочке клеток',
    items: [
      'План в [гайде Foraging](guides/foraging) берёт перки только по цепочке соседних клеток, как в игре.',
      'Видно, сколько свободных Token of the Forest, и цену каждого уровня в Whispers.',
      'Two-for-one описан верно: лишний Safari Ticket с Miria\'s Contest.',
    ],
  },
  {
    id: '2026-11-29-david-cloak',
    date: '2026-11-29',
    kind: 'new',
    title: 'Как вкачать David\'s Cloak',
    items: [
      'В гайде [Hunting](guides/hunting#david) видны все 7 видов вех плаща: сколько взято и сколько до следующей.',
      'У каждой вехи указана награда, а ещё — сколько атрибутов нужно до Epic, Legendary и Mythic.',
      'Без плаща подсказано, где его забрать: у David Hunterborough в Tangleburg.',
    ],
  },
  {
    id: '2026-11-29-event-npc',
    date: '2026-11-29',
    kind: 'fix',
    title: 'Видно, когда стоят ивентовые NPC',
    items: [
      'В «Как получить» у ивентового NPC первым шагом сказано, когда он стоит: Lukas the Aquarist — только в Year of the Seal.',
      'Для Year of the Seal, Pig и Witch видно, через сколько дней начнётся ивент.',
      'Исправлены координаты NPC, перенесённых при перестройке Hub: Ludleth, Curator, Baker, Fisherman Gerald и другие.',
    ],
  },
  {
    id: '2026-11-29-loadout',
    date: '2026-11-29',
    kind: 'new',
    title: 'Вещи можно примерить в Заработке',
    items: [
      'В окне способа в [Заработке](money) появилась вкладка «Подобрать вещи»: бур, камни, Reforge, питомец, HotM.',
      'Сразу видно доход с новым набором, разницу с нынешним, цену покупок и окупаемость.',
      'Кнопка «Собрать лучшее» сама соберёт самый доходный набор, пока это гемы, фарм и слееры.',
    ],
  },
  {
    id: '2026-11-29-better-gear',
    date: '2026-11-29',
    kind: 'better',
    title: 'Заработок советует вещи получше',
    items: [
      'Добыча гемов в [Заработке](money) предлагает Divan\'s Drill, Reforge бура и брони и питомца получше.',
      'Фарм культур подсказывает питомца с большим Farming Fortune, у каждого шага видна прибавка к доходу.',
    ],
  },
  {
    id: '2026-11-29-slayer-equip',
    date: '2026-11-29',
    kind: 'fix',
    title: 'Equipment учитывает уже имеющиеся вещи',
    items: [
      '[Equipment в гайдах слееров](guides/slayer-zombie#equipment) засчитывает вещи из Dungeons: вне данжей они тоже работают.',
      'Следующий шаг — вещь сильнее надетой: Shriveled Bracelet, The Primordial или плащ за Inferno.',
      'У каждого босса своя подсказка, например Demonlord Gauntlet и лечащие плащи за Inferno Demonlord.',
      'Пустой слот в [плане](roadmap) при вещи в Wardrobe — шаг «надень», а не покупка Molten.',
    ],
  },
  {
    id: '2026-11-29-crops-flips',
    date: '2026-11-29',
    kind: 'better',
    title: 'Заработок: культуры, флипы, Пассивное',
    items: [
      '[Культуры](money/crops) считаются по Fortune каждой культуры: броня, инструмент и Crop Upgrade.',
      'Во «Флипах Bazaar» есть готовый набор на 14, 21 или 28 ордеров под свой капитал.',
      'Bank и Bits собраны во вкладке «Пассивное» вместе с ответом, окупается ли Booster Cookie.',
    ],
  },
  {
    id: '2026-11-29-method-window',
    date: '2026-11-29',
    kind: 'better',
    title: 'Окно способа заработка стало нагляднее',
    items: [
      'В окне способа в [Заработке](money) сверху доход сейчас и с улучшениями, ниже вещи и статы плитками.',
      'Выгодные варианты и дропы показаны полосками, шаги идут по строке, второстепенное свёрнуто.',
      'У добычи гемов в улучшениях есть камни в слотах бура и брони и двигатель бура, а потолок учитывает все шаги.',
    ],
  },
  {
    id: '2026-11-28-my-items',
    date: '2026-11-28',
    kind: 'new',
    title: 'Что продать из вещей профиля',
    items: [
      'Новая вкладка в [Заработке](money): снаряжение без дела из рюкзаков и Ender Chest с ценой продажи.',
      'Рядом — какие вещи профиля подорожали и подешевели за сутки или неделю и самое дорогое в Sacks.',
      'Ненужную подсказку убирает кнопка «Нужно мне», а общие списки AH открываются ссылкой внизу вкладки.',
    ],
  },
  {
    id: '2026-11-28-money-tabs',
    date: '2026-11-28',
    kind: 'fix',
    title: 'Bank, крафт и цены точнее',
    items: [
      '[Bank](money/bank) учитывает прибавку от вех Музея и знает потолки Luxurious и Palatial.',
      '«Крафт и Forge» по умолчанию показывает то, что по карману, а капитал флипов равен кошельку и банку.',
      'Движение цен аукциона без дешёвых и редко продаваемых вещей, Midas Staff больше не в крафте.',
      '[Bits](money/bits): Pure Black и Pure White Dye в списке и пометка, когда Booster Cookie не активен.',
    ],
  },
  {
    id: '2026-11-28-money-gear',
    date: '2026-11-28',
    kind: 'better',
    title: '«Заработок» считает по своим вещам',
    items: [
      'Добыча гемов в [Заработке](money) считается по лучшему буру, броне, питомцу и HotM, слееры — по Magic Find.',
      'У способа видно доход сейчас и с улучшениями из гайдов: цена шага, прибавка в час и окупаемость.',
      'Карточка делит доход на стабильный и удачу, окно способа оформлено как карточка предмета.',
      'Для гемов в улучшениях есть узлы HotM с ценой в Powder, а шаги учитывают, что уже открыто.',
    ],
  },
  {
    id: '2026-11-28-flips',
    date: '2026-11-28',
    kind: 'fix',
    title: 'Честный доход флипов в «Заработке»',
    items: [
      'Исправлена ошибка в расчёте: прокачка питомцев у Kat в [Заработке](money) обещала до 60 млн в час.',
      'Kat считается по спросу и реальной скорости сделок; снайп аукциона позже удалён с сайта.',
      '«Улучшить и перепродать» пропускает предметы, где наценку дают камни или чары, а не улучшение.',
    ],
  },
  {
    id: '2026-11-28-power',
    date: '2026-11-28',
    kind: 'fix',
    title: 'Power подбирается под оружие и питомца',
    items: [
      'Исправлена ошибка в расчёте: совет сменить Power в [плане](roadmap) смотрел только на надетую сейчас броню.',
      'В расчёт идёт боевой набор: броня из Wardrobe, питомец и оружие, с учётом Crit Chance.',
    ],
  },
  {
    id: '2026-11-28-equipment',
    date: '2026-11-28',
    kind: 'new',
    title: 'Equipment по занятиям в гайдах',
    items: [
      'В гайдах Mining, Farming, Foraging, Fishing, Kuudra, слееров и Dungeons есть блок [Equipment](guides/fishing#equipment).',
      'По каждому из 4 слотов: что надето, какой reforge и чары поставить, на что сменить дальше.',
      'У следующей вещи рецепт: что собрать и сколько уже лежит в Sacks.',
      'Для боя набор зависит от роли: урон, выживаемость или Mage, по умолчанию по классу Dungeons.',
    ],
  },
  {
    id: '2026-11-28-accline',
    date: '2026-11-28',
    kind: 'better',
    title: 'Понятная линейка аксессуара',
    items: [
      'В карточке аксессуара в [Вики](wiki) ступени линейки собраны по группам в цвете редкости.',
      'У каждой группы видно Accessory Power и что прибавляет следующая ступень, например +1 Defense.',
    ],
  },
  {
    id: '2026-11-28-petnames',
    date: '2026-11-28',
    kind: 'fix',
    title: 'Названия питомцев без шаблона уровня',
    items: [
      'Исправлена ошибка: в «Как получить» в [Вики](wiki) у питомцев вместо названия стояло «[Lvl {LVL}] Bee».',
      'Для улучшения у Kat указано, питомца какой редкости нужно отдать.',
    ],
  },
  {
    id: '2026-11-28-drillpick',
    date: '2026-11-28',
    kind: 'better',
    title: 'Можно выбрать, какой бур улучшать',
    items: [
      'В блоке [Улучшить бур](guides/forge#forge-drill) есть список всех буров из инвентаря, Ender Chest и рюкзаков.',
      'Двигатель, бак, модуль и следующий бур подбираются под выбранный бур.',
    ],
  },
  {
    id: '2026-11-28-forgefast',
    date: '2026-11-28',
    kind: 'fix',
    title: 'Быстрые рецепты Forge считаются верно',
    items: [
      'Исправлена ошибка в расчёте [Выгодно ковать](guides/forge#forge-profit): у рецептов за 30 секунд стояло «0 ч».',
      'Улучшения буров вроде Topaz Drill KGR-12 забираются в тот же заход, доход в час считается по спросу.',
    ],
  },
  {
    id: '2026-11-28-faster',
    date: '2026-11-28',
    kind: 'fix',
    title: 'Разделы открываются без подвисаний',
    items: [
      'Исправлены подвисания: разделы сайта иногда открывались с задержкой до секунды.',
    ],
  },
  {
    id: '2026-11-28-alchemy',
    date: '2026-11-28',
    kind: 'new',
    title: 'Гайд по зельям и Alchemy',
    items: [
      '[Зелья и Alchemy](guides/alchemy#activities): какие зелья держать для боя, Mining, Farming, Fishing и Dungeons.',
      'God Potion и Booster Cookie: что дают, сколько стоят сейчас и цена часа игры.',
      'Таблица [Сварить или купить](guides/alchemy#brews) и самая дешёвая прокачка Alchemy по ценам Bazaar.',
    ],
  },
  {
    id: '2026-11-28-election',
    date: '2026-11-28',
    kind: 'new',
    title: 'Выборы мэра: голоса и шансы',
    items: [
      'В [Выборах](events#election) — голоса каждого кандидата, как у Election Booth, и примерный шанс победы.',
      'Лента [Ближайшие мэры](events#mayors): кто следующий, когда новые выборы и особый мэр.',
      'Пока идут выборы, на главной видно лидера, а при открытии выборов всплывает короткая сводка.',
    ],
  },
  {
    id: '2026-11-28-warps',
    date: '2026-11-28',
    kind: 'better',
    title: 'Подсказки /warp учитывают MVP+ и свитки',
    items: [
      'Каждый /warp на сайте показывает, сработает ли телепорт у игрока: нужен ли Travel Scroll или MVP+.',
      'Под закрытым телепортом — дорога пешком и где взять свиток.',
      'Открытые свитки отмечаются в блоке [Мои телепорты](guides/collectibles#warps).',
    ],
  },
  {
    id: '2026-11-28-dragons',
    date: '2026-11-28',
    kind: 'new',
    title: 'Гайд по драконам и Zealots',
    items: [
      'В [гайде «Драконы и Zealots»](guides/dragons) — 7 видов Ender Dragon, вклад (Dragon Weight) и таблица дропа.',
      'Блок [Выгода](guides/dragons#profit) считает по ценам, окупаются ли свои Summoning Eye.',
      'Из профиля: убитые драконы по видам, лучший урон и Special Zealot.',
    ],
  },
  {
    id: '2026-11-28-mining-events',
    date: '2026-11-28',
    kind: 'new',
    title: 'Ивенты майнинга в реальном времени',
    items: [
      'В [гайде Mining](guides/mining#events) видно, где сейчас идёт 2x Powder, Raffle или Goblin Raid и сколько осталось.',
      'Там же — что даёт каждый ивент и что делать, пока он идёт.',
      'Ивент, который идёт прямо сейчас, виден и в [Делах на сегодня](overview#dailies).',
    ],
  },
  {
    id: '2026-11-28-fiesta',
    date: '2026-11-28',
    kind: 'fix',
    title: 'Верное описание Mining Fiesta',
    items: [
      'Mining Fiesta в [Событиях](events) идёт весь срок Cole: +25% Mining Fortune, Refined Mineral и Glossy Gemstone.',
    ],
  },
  {
    id: '2026-11-28-fetchur',
    date: '2026-11-28',
    kind: 'new',
    title: 'Fetchur и Puzzler в делах дня',
    items: [
      'В [Делах на сегодня](overview#dailies) — что Fetchur просит сегодня, где это купить и почём.',
      'Puzzler там же: как решить головоломку; оба дают по 2 500 Mithril Powder в день.',
      'Круг просьб Fetchur по числам месяца — в [гайде Mining](guides/mining#fetchur).',
    ],
  },
  {
    id: '2026-11-28-gems',
    date: '2026-11-28',
    kind: 'new',
    title: 'Какие гемы вставить в снаряжение',
    items: [
      'В [Снаряжении](gear#gems) — все Gemstone-слоты вещей: что вставлено, что пусто, что закрыто.',
      'Самые выгодные камни под роль вещи и бюджет, с ценой Bazaar и открытием слота.',
      'Fine, Flawless и Perfect для каждого слота — с прибавкой к стату; в плане появился шаг «Гемы».',
    ],
  },
  {
    id: '2026-11-28-bestiary',
    date: '2026-11-28',
    kind: 'new',
    title: 'Гайд по Bestiary',
    items: [
      'В [гайде Bestiary](guides/bestiary#plan) — какие мобы быстрее всего доведут до следующей вехи и где их искать.',
      'Видно уровни всех семейств, Magic Find и Strength против своих основных мобов и незабранные награды вех.',
    ],
  },
  {
    id: '2026-11-28-taming',
    date: '2026-11-28',
    kind: 'new',
    title: 'Гайд по Taming и прокачке питомцев',
    items: [
      'В [гайде Taming](guides/taming#xp) — что ускоряет опыт питомцев: Exp Boost, Beastmaster Crest, Diana, Exp Share.',
      'Тренировка у Fann и Carrot Candy: сколько дней и монет нужно до 100 уровня.',
      'Для своих питомцев — где каждый качается без штрафа, какой предмет ему надеть и стоит ли докачать.',
    ],
  },
  {
    id: '2026-11-28-pets-fix',
    date: '2026-11-28',
    kind: 'fix',
    title: '«Питомцы по этапам» учитывают монеты',
    items: [
      'Исправлена ошибка: [питомцы по этапам](guides/mining#pets) всегда считались дорогими, а Ironman видел цены аукциона.',
    ],
  },
  {
    id: '2026-11-28-commissions',
    date: '2026-11-28',
    kind: 'new',
    title: 'Гайд по Commissions',
    items: [
      'В [гайде Mining](guides/mining#commissions) — Commission Milestones с прогрессом и наградами за каждую веху.',
      'Где брать задания на трёх островах, сколько дают опыта HotM и Powder, какие делать быстрее.',
      'План считает, сколько заданий осталось до следующего уровня HotM.',
    ],
  },
  {
    id: '2026-11-28-puzzles',
    date: '2026-11-28',
    kind: 'new',
    title: 'Загадки и секреты Dungeons',
    items: [
      'В [гайде Dungeons](guides/dungeons#puzzles) — решения всех загадок: Three Weirdos, Water Board, Quiz и других.',
      '[Помощники](guides/dungeons#helpers) подсказывают ход в Tic Tac Toe, нужного NPC в Three Weirdos и ответы Quiz.',
      'Калькулятор показывает, чего не хватает до S+, а таблица — лучший счёт по этажам.',
      'Блоки про секреты, Blood Room, The Watcher и блессинги.',
    ],
  },
  {
    id: '2026-11-28-experiments',
    date: '2026-11-28',
    kind: 'new',
    title: 'Гайд по Experimentation Table',
    items: [
      'В [гайде Enchanting](guides/enchanting#superpairs) — ставки Superpairs, Chronomatron и Ultrasequencer по уровням.',
      'Подсказки, как играть в каждую игру, и что продаётся: Titanic Experience Bottle, Metaphysical Serum.',
      'Прогресс из профиля: лучшая ставка, выпитые Serum, пройден ли стол сегодня.',
    ],
  },
  {
    id: '2026-11-28-fossil',
    date: '2026-11-28',
    kind: 'new',
    title: 'Гайд по Fossil Excavator',
    items: [
      'В [гайде Mining](guides/mining#fossil) — как открыть Suspicious Scrap и формы всех окаменелостей.',
      'Процент первой клетки подсказывает фигуру, а сданные Dr. Stone окаменелости отмечены.',
      'Блок «Открыть скрап или продать?» сравнивает доход с ценой Bazaar с учётом зарядов и гемов в Chisel.',
    ],
  },
  {
    id: '2026-11-28-corpses',
    date: '2026-11-28',
    kind: 'new',
    title: 'Frozen Corpse Milestones в гайде Mining',
    items: [
      'В [гайде Mining](guides/mining#corpses) — все 7 вех Grandpa Wolf, свой прогресс и цена ключей до следующей.',
      'Гайд напомнит забрать награду за веху, а дорогие вехи отложит на потом.',
      'RNG Meter для трупов: какую цель выгоднее выбрать по ценам Bazaar.',
    ],
  },
  {
    id: '2026-11-28-crystals',
    date: '2026-11-28',
    kind: 'new',
    title: 'Кристаллы для Perfect-гемов в гайде',
    items: [
      'В [гайде по добыче](guides/mining#crystals) — Jasper, Ruby, Opal, Aquamarine, Peridot, Onyx и Citrine с отметкой найденных.',
      'Каждый кристалл уходит в Forge на один Perfect-гем; Opal, Onyx и прочие ищутся в Glacite Mineshafts.',
      'Рецепт Perfect-гема в карточке предмета показывает, найден ли нужный кристалл и где его искать.',
    ],
  },
  {
    id: '2026-11-28-pets',
    date: '2026-11-28',
    kind: 'new',
    title: 'Питомцы по этапам в гайдах',
    items: [
      'В гайдах по занятиям — питомцы от дешёвых до эндгейма: что дают, где взять, цена и шанс выпадения.',
      'Пример — [Mining](guides/mining#pets): Armadillo для гемов на старте, Scatha — в эндгейме, с честным шансом.',
      'Питомцы, которых уже перекрывает свой питомец получше, не советуются, а дорогие — только по карману.',
    ],
  },
  {
    id: '2026-11-28-mithril',
    date: '2026-11-28',
    kind: 'new',
    title: 'Дерево HotM для Mithril и Titanium',
    items: [
      'В [дереве Heart of the Mountain](guides/mining#hotm) новая сборка «Mithril и Titanium».',
      'Главные перки — Titanium Insanium, Metal Head и Strong Arm: больше Titanium и быстрее добыча металлов.',
      'План подсказывает, какие перки Mineshaft и гемов снять, чтобы хватило токенов.',
    ],
  },
  {
    id: '2026-11-28-forge',
    date: '2026-11-28',
    kind: 'new',
    title: 'Гайд The Forge',
    items: [
      'В [гайде The Forge](guides/forge) видно, что лежит в слотах и когда будет готово.',
      'Выгодные рецепты считаются под HotM и то, как часто удаётся зайти в Forge.',
      'Детали бура собираются по шагам в блоке [Улучшить бур](guides/forge#forge-drill): что есть, сколько ковать и что докупить.',
    ],
  },
  {
    id: '2026-11-27-strong',
    date: '2026-11-27',
    kind: 'fix',
    title: 'Точнее советы для сильных профилей',
    items: [
      'Свои кинжалы Blaze из хранилищ учитываются в [гайде Blaze](guides/slayer-blaze#wear) и наборе по частям.',
      'В коопе [план](roadmap) считает слоты миньонов и коллекции по общим крафтам, как в игре.',
      'Ender Dragon не советуется при Golden Dragon, шлем Kuudra — при другом шлеме в том же сете.',
      'Magic Find от Pet Score выше 325 очков и улучшения аксессуаров с Recombobulator считаются верно.',
    ],
  },
  {
    id: '2026-11-27-blazetiers',
    date: '2026-11-27',
    kind: 'fix',
    title: 'Гайд Blaze верно оценивает младшие тиры',
    items: ['Исправлена ошибка: в [гайде Blaze](guides/slayer-blaze#wear) тир ниже пройденного иногда считался непосильным.'],
  },
  {
    id: '2026-11-27-heads',
    date: '2026-11-27',
    kind: 'fix',
    title: 'Головы игроков — по их скину',
    items: ['Исправлен сбой, из-за которого у части игроков вместо их головы показывался Steve.'],
  },
  {
    id: '2026-11-27-buyah',
    date: '2026-11-27',
    kind: 'fix',
    title: 'Покупка на аукционе в «Как получить»',
    items: [
      '«Купить на аукционе» есть и у вещей, чьи лоты сейчас разобраны: с ценой недавних продаж.',
      'У дропа с Master Mode понятнее написано, что нужно: уровень Catacombs и пройденный F7.',
    ],
  },
  {
    id: '2026-11-27-bingo',
    date: '2026-11-27',
    kind: 'better',
    title: 'План для Bingo и Stranded',
    items: [
      'У Bingo первым шагом [плана](roadmap) идут невыполненные цели нынешнего ивента с условиями.',
      'У Stranded в плане нет Dungeons, Kuudra, Crimson Isle, Rift, HOTM и HOTF: туда с острова не попасть.',
      '[Museum](museum) и Pet Score у Ironman, Stranded и Bingo считают покупки только у NPC, без цен AH.',
    ],
  },
  {
    id: '2026-11-27-farmplan',
    date: '2026-11-27',
    kind: 'new',
    title: '«План добычи» для Ironman',
    items: [
      'В [плане](roadmap) у Ironman, Stranded и Bingo вместо «Плана покупок» — «План добычи».',
      'У каждой вещи видно, где её взять: NPC с островом и координатами, крафт или моб с шансом.',
      'Для крафта показано, сколько материалов уже есть и чего не хватает.',
    ],
  },
  {
    id: '2026-11-27-refs',
    date: '2026-11-27',
    kind: 'better',
    title: 'Больше названий открываются нажатием',
    items: [
      'Культуры Garden, ресурсы коллекций, гемы, зоны и NPC Рифта в [плане](roadmap) и гайдах открывают подсказку.',
      'Питомцы в шаге Pet Score ведут на карточку питомца, а не моба с тем же именем.',
      'Аксессуары вроде Runebook и InfiniPot™ в шаге про Accessory Power открывают карточку.',
    ],
  },
  {
    id: '2026-11-27-museumsell',
    date: '2026-11-27',
    kind: 'fix',
    title: 'Вещи из Museum не советуют продать',
    items: [
      'Предметы, сданные в Museum и одолженные обратно, больше не попадают в «Без дела лежит» в [плане](roadmap).',
    ],
  },
  {
    id: '2026-11-27-sell',
    date: '2026-11-27',
    kind: 'new',
    title: 'Что продать из своих запасов',
    items: [
      'В [Запасах](stash/sell#sell) — вещи из мешков, инвентаря, рюкзаков и Ender Chest, которые лежат без дела.',
      'У каждой видно, где выгоднее продать: Bazaar, AH или NPC, и сколько выйдет после налога.',
      'Материалы для шагов плана и «Плана покупок» попадают в «Лучше оставить».',
      'Блок «На что потратить» — вещи из плана, которые из своих запасов скрафтить дешевле, чем купить.',
    ],
  },
  {
    id: '2026-11-27-ironman',
    date: '2026-11-27',
    kind: 'better',
    title: 'План для Ironman: что добыть',
    items: [
      'В [плане](roadmap) профиля Ironman, Stranded или Bingo вместо покупок на рынке — где добыть или у какого NPC купить.',
      'Аксессуары идут по порядку: сначала то, что продаёт NPC, потом крафт, потом дроп.',
      'Доход в [Заработке](money) для таких профилей считается по ценам продажи NPC.',
      '«Как получить», SkyBlock XP и Magic Find для таких профилей обходятся без Bazaar и аукциона.',
    ],
  },
  {
    id: '2026-11-27-minioncrafts',
    date: '2026-11-27',
    kind: 'fix',
    title: 'Уникальные крафты миньонов сходятся с игрой',
    items: [
      'Исправлена ошибка в расчёте: в [Миньонах](minions) не засчитывались крафты бывших участников коопа.',
    ],
  },
  {
    id: '2026-11-27-invapi',
    date: '2026-11-27',
    kind: 'fix',
    title: 'Аксессуары при закрытом инвентаре',
    items: [
      '[Аксессуары](accessories) профиля с закрытым доступом к инвентарю сообщают об этом, а не строят план с нуля.',
      'Над таким профилем появляется подсказка, где в настройках игры открыть доступ.',
    ],
  },
  {
    id: '2026-11-27-comeback',
    date: '2026-11-27',
    kind: 'new',
    title: '«Обзор» после перерыва и дела дня',
    items: [
      'После перерыва от 30 дней [Обзор](overview#returning) подскажет, с чего начать и что вышло в SkyBlock.',
      '[Дела на сегодня](overview#dailies): Experiments, квесты Crimson Isle, Matriarch и Garden Visitors отмечаются сами.',
    ],
  },
  {
    id: '2026-11-27-sbxp',
    date: '2026-11-27',
    kind: 'new',
    title: 'Где SkyBlock XP дешевле',
    items: [
      '[Прогресс](skills#sbxp) показывает, где SkyBlock XP бесплатно и где дешевле всего за монету.',
      'Карточка Dungeons подсказывает, какие сундуки открывать и стоят ли Dungeon Chest Key и Kismet Feather.',
    ],
  },
  {
    id: '2026-11-27-interests',
    date: '2026-11-27',
    kind: 'better',
    title: 'План под свои интересы',
    items: [
      'Категории [плана](roadmap#interests) можно отметить «Нравится» или «Не хочу»: шаги поднимутся выше или уйдут.',
      'В «Как получить» у ингредиентов крафта видно, сколько уже лежит в Sacks и сколько докупить.',
    ],
  },
  {
    id: '2026-11-27-magicfind',
    date: '2026-11-27',
    kind: 'new',
    title: 'Magic Find по новым правилам',
    items: [
      'Блок Magic Find в [Снаряжении](gear): все источники MF и сколько осталось до потолка 500.',
      'Что взять дальше — по цене за 1 MF: осколки Cinderbat, Looting VII, Anguish.',
      'Расчёт по правилам реворка 17.11.2026: MF от Combat, Slayers и Looting, Bestiary.',
    ],
  },
  {
    id: '2026-11-27-cart',
    date: '2026-11-27',
    kind: 'better',
    title: 'План покупок можно править',
    items: [
      'Лишнее из [плана покупок](roadmap/plan) убирается крестиком, своя вещь добавляется поиском.',
      'Кнопка «+ В план покупок» есть в карточке любого предмета.',
      'Что уже лежит в запасах, вычитается из цены, а купленное уходит из списка само.',
    ],
  },
  {
    id: '2026-11-27-bot',
    date: '2026-11-27',
    kind: 'new',
    title: 'Бот Sky Guide в Discord',
    items: [
      'Команды /профиль, /цена и /дальше: профиль игрока, цены Bazaar и Auction House и шаги плана.',
      'Ник, привязанный на sky-guide.ru/discord, в /профиль и /дальше можно не писать.',
    ],
  },
  {
    id: '2026-11-27-weapons',
    date: '2026-11-27',
    kind: 'better',
    title: 'Лук и меч — разные пути',
    items: [
      'Меч против слеера в [плане](roadmap) не обязателен, если уже есть Juju Shortbow или Terminator.',
      'Для Berserk в плане есть путь мечей для данжей: Livid Dagger, Giant\'s Sword, Dark Claymore.',
    ],
  },
  {
    id: '2026-11-27-advice',
    date: '2026-11-27',
    kind: 'fix',
    title: 'Советы плана стали точнее',
    items: [
      'Совет сменить Power в [плане](roadmap) учитывает, сколько Crit Chance пропадёт.',
      'Очки Tuning считаются только от Accessory Power: одно на каждые 10 AP.',
      'После Fermento Armor план ведёт к Helianthus Armor, а для Farming советует Mooshroom Cow.',
    ],
  },
  {
    id: '2026-11-27-discord',
    date: '2026-11-27',
    kind: 'new',
    title: 'У Sky Guide есть Discord',
    items: [
      'Вопросы, идеи и сообщения об ошибках — в Discord Sky Guide: discord.gg/hHgJJFCGQe.',
      'Приглашение всегда есть внизу сайта, в колонке «Связь».',
    ],
  },
  {
    id: '2026-11-27-online',
    date: '2026-11-27',
    kind: 'new',
    title: 'Bingo и патчноуты SkyBlock',
    items: [
      'Статус «в игре» у ника позже убран с сайта.',
      'Bingo Points и цели текущего Bingo — в «Рекордах» на [Прогрессе](skills).',
      'Свежие патчноуты SkyBlock с форума Hypixel — сверху в [Новостях](news).',
    ],
  },
  {
    id: '2026-11-27-firesale',
    date: '2026-11-27',
    kind: 'new',
    title: 'Fire Sales в «Событиях»',
    items: [
      'В [Событиях](events) видны Fire Sales: какая косметика, сколько штук и цена в SkyBlock Gems.',
    ],
  },
  {
    id: '2026-11-27-records',
    date: '2026-11-27',
    kind: 'better',
    title: "Рекорды данжей и Jacob's Contest",
    items: [
      'У каждого этажа Catacombs на [Прогрессе](skills) видны лучшая оценка и самое быстрое S+.',
      "В карточке Garden на [Прогрессе](skills) — медали Jacob's Contest за всё время и лучшая медаль по каждой культуре.",
    ],
  },
  {
    id: '2026-11-27-hypixel',
    date: '2026-11-27',
    kind: 'new',
    title: 'Профиль Hypixel рядом с ником',
    items: [
      'На [главной](overview) под ником видны Network Level, Achievement Points и год прихода на Hypixel.',
      'В «Рекордах и статистике» на [Прогрессе](skills) — SkyBlock-достижения, вехи Rock и Dolphin и кто чаще всего убивает.',
    ],
  },
  {
    id: '2026-11-27-potions',
    date: '2026-11-27',
    kind: 'new',
    title: 'Зелья и баффы в статах',
    items: [
      'В блоке [Что делать прямо сейчас](overview#now) видны действующие зелья, Century Cake и сколько им осталось.',
      'Прибавка от зелий к Strength, Crit Damage и Defense подсвечена зелёным рядом с цифрой.',
    ],
  },
  {
    id: '2026-11-27-networth',
    date: '2026-11-27',
    kind: 'better',
    title: 'Оценка состояния стала точнее',
    items: [
      'Вещи без лотов (T3 Theoretical Hoe и Dicer, мешки) в [оценке состояния](gear) стоят по цене крафта.',
      'В оценку идут открытые слоты гемов Divan и Kuudra-брони, Cake Bag, Silex, части удочки и Thunder в Pulse Ring.',
      'Soul Eater, Inferno и другие «тяжёлые» ultimate на предмете стоят дешевле книги, как при продаже.',
      'Скины и краски видны отдельной строкой: у редких скинов почти нет продаж.',
    ],
  },
  {
    id: '2026-11-27-guild',
    date: '2026-11-27',
    kind: 'new',
    title: 'Гильдия игрока в профиле',
    items: [
      'В карточке игрока на [Обзоре](overview#guild) видна гильдия: тег, роль, с какого дня в ней и её уровень.',
      'В [Рейтинге](top) рядом с ником стоит тег гильдии.',
    ],
  },
  {
    id: '2026-11-27-topnick',
    date: '2026-11-27',
    kind: 'better',
    title: 'Ник из рейтинга убирается по запросу',
    items: [
      'Кнопка [Убрать ник из рейтинга](top#remove) открывает форму запроса с уже вписанным ником.',
      'Каждый запрос проверяется вручную: так чужие ники не пропадают из таблицы.',
    ],
  },
  {
    id: '2026-11-26-myauctions',
    date: '2026-11-26',
    kind: 'new',
    title: 'Свои лоты Auction House',
    items: [
      'Во вкладке [Мои лоты](money/auctions) видно, что продано, что истекло и что ещё висит на Auction House.',
      'У BIN-лота видно, есть ли на аукционе дешевле и на сколько.',
      'Перебитые ставки на чужие аукционы стоят первыми.',
    ],
  },
  {
    id: '2026-11-26-feed',
    date: '2026-11-26',
    kind: 'fix',
    title: 'Живая лента на всю карточку',
    items: [
      '[Живая лента](overview#feed) занимает карточку целиком и листается, без пустого места внизу.',
      'В подвале сайта есть «Связь»: почта и форма «Сообщить об ошибке».',
    ],
  },
  {
    id: '2026-11-26-accplan',
    date: '2026-11-26',
    kind: 'better',
    title: 'План и список аксессуаров вместе',
    items: [
      'В [плане](accessories#acc-planner) покупки, tier, Recombobulator и Enrichment идут по цене за 1 AP.',
      'Бюджет и цену шага можно задать любой суммой: в поле или ползунком.',
      'Фильтры общие для плана и списка: редкость, что даёт, как получить, что не доделано.',
    ],
  },
  {
    id: '2026-11-26-accgaps',
    date: '2026-11-26',
    kind: 'better',
    title: 'Что доделать на своих аксессуарах',
    items: [
      'В [Аксессуарах](accessories#acc-planner) есть фильтры: без Recombobulator, не макс. tier, без enrichment.',
      'У аксессуара с апгрейдом видно, во что его вкачать дальше: Ring → Artifact → Relic.',
      'Плитка «Без рекомба» открывает список аксессуаров без Recombobulator.',
    ],
  },
  {
    id: '2026-11-26-reload',
    date: '2026-11-26',
    kind: 'better',
    title: 'Страница не перезагружается посреди чтения',
    items: [
      'Новая версия сайта открывается при переходе в другой раздел, а окошко «Что нового» приходит сразу.',
      'На одной странице через несколько минут внизу появится плашка «Сайт обновился» с кнопкой «Обновить».',
      'Исправлен сбой, из-за которого раздел иногда не открывался сразу после изменений на сайте.',
    ],
  },
  {
    id: '2026-11-26-prices',
    date: '2026-11-26',
    kind: 'better',
    title: 'Две цены в карточках предметов',
    items: [
      'Карточка предмета показывает, за сколько его купить и продать; нажатие открывает график на [Рынке](market).',
      'Шаги улучшения считаются по цене покупки и показывают пользу: Accessory Power и монеты за 1 AP.',
      'В «Как получить» появился Dark Auction: какие предметы там бывают и минимальная ставка.',
      'Свойства предмета видны сразу: продажа NPC, обмен, Auction House и Museum.',
    ],
  },
  {
    id: '2026-11-26-items',
    date: '2026-11-26',
    kind: 'fix',
    title: 'Верные описания и Enrichment',
    items: [
      'Magic 8 Ball, Atmospheric Filter и Crystal описаны по вики, текущий бонус виден крупно.',
      'Enrichment в плане — это Accessory Enrichment: на AH или за 5 000 Bits у Elizabeth.',
      'Reforge для аксессуаров больше не советуется: в игре его заменили Accessory Powers.',
    ],
  },
  {
    id: '2026-11-26-mksearch',
    date: '2026-11-26',
    kind: 'fix',
    title: 'Поиск на «Рынке» точнее',
    items: ['Предметы, только похожие по написанию, стоят под заголовком «Похожие» после точных совпадений на [Рынке](market).'],
  },
  {
    id: '2026-11-25-card',
    date: '2026-11-25',
    kind: 'better',
    title: 'Новая карточка профиля для Discord',
    items: [
      '[Карточка для Discord](overview#share) открывается по центру экрана, а не внизу страницы.',
      'На карточку сами попадают сильные стороны профиля: скиллы, Catacombs, Slayers, HOTM, Garden.',
      'Плитки можно выбрать вручную, до 9 штук, а цвет карточки — один из трёх.',
    ],
  },
  {
    id: '2026-11-25-search',
    date: '2026-11-25',
    kind: 'fix',
    title: 'Поиск находит точнее',
    items: [
      'Запрос «рыбалка» в поиске находит удочки и гайд [Fishing](guides/fishing), а не питомцев Rabbit.',
      'Ник игрока в поиске стоит выше предметов, которые только похожи на него по написанию.',
    ],
  },
  {
    id: '2026-11-25-entext',
    date: '2026-11-25',
    kind: 'fix',
    title: 'Английская версия переведена целиком',
    items: [
      '[План](roadmap), гайды и «Заработок» на английской версии полностью по-английски.',
      '[Заработок](money) на английской версии открывается сразу.',
      'Лента событий, атрибуты Hunting и гайды Mining, Museum и Trophy Fish тоже на английском.',
    ],
  },
  {
    id: '2026-11-25-smooth',
    date: '2026-11-25',
    kind: 'fix',
    title: 'Сайт отвечает без задержек',
    items: [
      'Исправлен сбой, из-за которого сайт периодически подвисал и показывал «Высокая нагрузка».',
      'Профиль и [Рынок](market) с ценами Auction House открываются сразу, без долгого «Подключаюсь…».',
    ],
  },
  {
    id: '2026-11-25-growth',
    date: '2026-11-25',
    kind: 'fix',
    title: 'Верный «рост за сутки» на «Рынке»',
    items: [
      'Исправлена ошибка в расчёте роста за сутки на [Рынке](market): товары почти без сделок не попадают наверх.',
      'Рост на Auction House считается только у предметов, у которых сейчас 3 лота и больше.',
    ] },
  {
    id: '2026-11-25-auction',
    date: '2026-11-25',
    kind: 'new',
    title: 'Auction House на «Рынке»',
    items: [
      '[Рынок](market) показывает и Auction House: поиск любого предмета, lowest BIN, вторая цена и число лотов.',
      'Цены настоящих продаж, их число за сутки и неделю и график за 30 дней.',
      'Броня, оружие и питомцы разбиты на варианты: звёзды, Recombobulator, редкость питомца.',
      'Категории как в меню игры для Bazaar и аукциона, у аукциона ещё фильтр по редкости.',
    ] },
  {
    id: '2026-11-25-english',
    date: '2026-11-25',
    kind: 'new',
    title: 'Сайт на английском',
    items: [
      'Переключатель RU | EN — вверху страницы, английская версия открывается по адресу sky-guide.ru/en.',
      'Переведены все разделы, план, гайды, [Заработок](money) и новости.',
      'Английская версия открывается быстрее и сразу без русского текста.',
      'Сайт сразу открывается на родном языке игрока, а выбранный RU или EN запоминается.',
    ],
  },
  {
    id: '2026-11-25-wear',
    date: '2026-11-25',
    kind: 'better',
    title: '«Что надеть» по частям',
    items: [
      'В гайдах Slayers каждая часть набора видна со звёздами, Reforge и чарами, плюс что улучшить дешевле всего.',
      'Для Blaze T2–T4 указаны нужные кинжалы, их крафт, цена и расчёт боя с ними.',
      'Шаги [плана](roadmap) ведут в свой гайд: кнопка внизу шага.',
    ] },
  {
    id: '2026-11-25-slayers',
    date: '2026-11-25',
    kind: 'better',
    title: 'Точный расчёт статов и боевого сета',
    items: [
      'Health и Intelligence в [Что делать прямо сейчас](overview#now) сверены с меню Your Stats Breakdown.',
      'Статы считаются для боевого сета из Wardrobe, с Bestiary, Melody\'s Harp и Accessory Enrichment.',
      'Тир Slayers в [плане](roadmap) подбирается по силе персонажа, а в [гайдах](guides) есть таблица «Что надеть».',
      'Blaze ведёт к нужным кинжалам, а готовность к Master Mode оценивается по данж-сету.',
    ],
  },
  {
    id: '2026-11-24-calc',
    date: '2026-11-24',
    kind: 'better',
    title: 'План считает силу персонажа',
    items: [
      'В блоке [Что делать прямо сейчас](overview#now) видны Health, Defense, EHP, Strength, Crit Damage и удар лучшим мечом.',
      'Шаги про Accessory Power, Tuning и Power показывают, на сколько процентов вырастет удар.',
      'Master Mode советуется по готовности снаряжения, а M1 и M2 честно названы ступенькой к M3.',
    ],
  },
  {
    id: '2026-11-24-overflow',
    date: '2026-11-24',
    kind: 'new',
    title: 'Overflow-уровни скиллов',
    items: [
      'У скиллов на максимуме в [Прогрессе](skills#skills) виден Overflow — уровень по всему опыту, например 70,95.',
      'Overflow Average считается по 10 скиллам вместе с Hunting, как у Discord-ботов.',
      'Бонусов сверх максимума Overflow не даёт: это мера опыта, набитого сверху.',
    ],
  },
  {
    id: '2026-11-24-smooth',
    date: '2026-11-24',
    kind: 'fix',
    title: 'Сайт работает плавно на любом компьютере',
    items: [
      'Исправлен сбой, из-за которого сайт сильно тормозил при выключенном аппаратном ускорении.',
      'Облегчённый режим в таких случаях включается сам, переключатель — внизу меню.',
    ],
  },
  {
    id: '2026-11-24-abiphone',
    date: '2026-11-24',
    kind: 'fix',
    title: 'Контакты Abiphone учитываются точнее',
    items: [
      'Kat, Jax, Fred, Trevor, Jake, Queen Nyx и Crag в [контактах Abiphone](guides/collectibles#abiphone) отмечаются как полученные.',
      'Карточка телефона Abiphone показывает сетку контактов: нажатие на голову NPC — где он и что для него нужно.',
      'Исправлена ошибка, из-за которой Plumber Joe засчитывался как Lumber Merchant.',
    ],
  },
  {
    id: '2026-11-24-quick-wins',
    date: '2026-11-24',
    kind: 'fix',
    title: '«Быстрые победы» без дорогих покупок',
    items: [
      'Rift Prism за 1,3 млрд в [плане](roadmap) советуется, только когда она по карману.',
      'Покупка дороже половины денег на руках и в Bank уходит из «Быстрых побед» в «Покупки».',
      'Pet Items, Molten-экипировка и ключевые питомцы в плане идут с ценой.',
    ],
  },
  {
    id: '2026-11-24-survey',
    date: '2026-11-24',
    kind: 'new',
    title: 'Временный опрос о помощнике по профилю',
    items: [
      'Кнопка «Опрос» внизу слева: 25 вопросов о будущем помощнике по профилю.',
      'В каждом вопросе можно выбрать ответ или написать свой, а потом поменять его.',
      'Опрос временный: после 100 участников помощник откроется как пилотная часть сайта.',
    ],
  },
  {
    id: '2026-11-24-hypixel-limit',
    date: '2026-11-24',
    kind: 'fix',
    title: 'Профили открываются и при лимите Hypixel',
    items: [
      'Когда Hypixel ограничивает запросы, профиль показан по последним данным, а не грузится бесконечно.',
      'Профиль игрока обновляется не чаще раза в 10 минут.',
      'Вверху сайта появляется предупреждение, когда профили временно не обновляются, и время, когда обновятся.',
    ],
  },
  {
    id: '2026-11-24-roadmap-fixes',
    date: '2026-11-24',
    kind: 'fix',
    title: 'Точнее советы плана',
    items: [
      'Шаг про Master Mode в [плане](roadmap) не обещает Master Stars на M1–M2: они падают с M3.',
      'Оружие слееров, например Halberd of the Shredded, появляется в плане только после нужного уровня.',
      'В шаге про Pet Score у своих питомцев виден уровень (Lvl 73 → 100), у покупок — редкость.',
    ],
  },
  {
    id: '2026-11-24-news-links',
    date: '2026-11-24',
    kind: 'better',
    title: 'Новости короче и со ссылками',
    items: [
      'Все [новости](news) переписаны короче и понятнее.',
      'Название раздела в новости — ссылка: она открывает раздел и подсвечивает то, что изменилось.',
    ],
  },
  {
    id: '2026-11-24-faster',
    date: '2026-11-24',
    kind: 'better',
    title: 'Сайт открывается быстрее',
    items: [
      'Сайт открывается в несколько раз быстрее, а уже открытые разделы при повторном заходе — сразу.',
      '[Запасы](stash) тоже открываются быстрее.',
    ],
  },
  {
    id: '2026-11-24-icons',
    date: '2026-11-24',
    kind: 'fix',
    title: 'Иконки предметов как в игре',
    items: [
      'Super Compactor 3000, Personal Compactor, Minion Expander и шлемы-головы выглядят как в игре.',
      'Krampus Helmet и другие головы рисуются со своим скином, а не головой Стива.',
      'Вместо пустых иконок и красного барьера видны настоящие картинки: Magma Bucket, ступени, заборы, ковры.',
    ],
  },
  {
    id: '2026-11-24-hints',
    date: '2026-11-24',
    kind: 'better',
    title: 'Подсказки на всех игровых словах',
    items: [
      'Подсказки есть у статов, скиллов, разделов игры, этажей F1–M7, книг, мэров, слееров, Reforge и редкостей.',
      'Подсказка появляется при наведении и закрепляется нажатием, а предмет открывает свою карточку.',
      'Подсказки работают в [Что делать](roadmap), на [Обзоре](overview) и в карточках предметов.',
    ],
  },
  {
    id: '2026-11-24-hide-steps',
    date: '2026-11-24',
    kind: 'better',
    title: 'Шаги плана можно скрыть',
    items: [
      'Ненужный сейчас шаг в [плане](roadmap) можно скрыть, а вернуть — в блоке [Скрытые шаги](roadmap#hidden).',
      'После входа на сайт скрытые шаги сохраняются на всех устройствах.',
    ],
  },
  {
    id: '2026-11-24-terms',
    date: '2026-11-24',
    kind: 'better',
    title: 'Игровые термины снова на английском',
    items: [
      'Названия как в игре: Farming, Garden, Strength, Accessory Power, Enchanted Carrot, Sharpness V.',
      'Искать предметы по-русски по-прежнему можно.',
    ],
  },
  {
    id: '2026-11-24-loading',
    date: '2026-11-24',
    kind: 'fix',
    title: '«Заработок» и гайды открываются сразу',
    items: [
      'Исправлен сбой, из-за которого [Заработок](money) и [гайды](guides) иногда грузились бесконечно.',
    ],
  },
  {
    id: '2026-11-24-essence',
    date: '2026-11-24',
    kind: 'better',
    title: 'Essence: цена и куда потратить',
    items: [
      'В [Запасах](stash) сверху две плитки с общей стоимостью: «Мешки» и [Essence и перки](stash/essence#essence).',
      'У каждой Essence видна цена на Bazaar и совет: копить на перки или продавать.',
      'На плитке сразу видно, сколько уровней перков можно купить прямо сейчас.',
    ],
  },
  {
    id: '2026-11-24-acc-taming',
    date: '2026-11-24',
    kind: 'fix',
    title: 'Точнее советы по аксессуарам и Taming',
    items: [
      'Старшая версия аксессуара закрывает младшие: с Pesthunter Relic сайт не советует Pesthunter Artifact.',
      'Rift Prism и аксессуары, на которые не ставится Recombobulator 3000, убраны из лишних советов.',
      'Для капа Taming показаны питомцы, которых ещё ждёт George в Pet Care, их редкость и цена.',
    ],
  },
  {
    id: '2026-11-24-priorities',
    date: '2026-11-24',
    kind: 'better',
    title: 'Умнее порядок шагов',
    items: [
      'В блоке [Что делать прямо сейчас](overview#now) первыми идут шаги на сегодня, а не долгие накопления.',
      'Аксессуары разделены: выгодные (до ~15 млн за 1 Accessory Power) наверху, дорогие — на потом.',
      'Выше поднялись отстающие скиллы, Riftstalker Bloodfiend и Heart of the Forest.',
    ],
  },
  {
    id: '2026-11-24-newcomer',
    date: '2026-11-24',
    kind: 'fix',
    title: 'Удобнее для новичков',
    items: [
      'Без ника [гайды](guides) общие: без нулевого прогресса и пометок «не начато».',
      '[Заработок](money) открывается заметно быстрее.',
      'Числа пишутся по-русски: «37,0», «1,2 млн».',
      'На телефоне и в узком окне ничего не вылезает за край экрана.',
    ],
  },
  {
    id: '2026-11-24-search',
    date: '2026-11-24',
    kind: 'new',
    title: 'Сайт появился в поиске',
    items: [
      'Сайт добавлен в Яндекс, Google и Bing, а нейросети вроде ChatGPT и Алисы смогут отвечать по его гайдам.',
      'У каждого гайда и предмета своя ссылка, например sky-guide.ru/guides/fishing.',
      'Ссылка в мессенджере показывает карточку с названием страницы.',
    ],
  },
  {
    id: '2026-11-24-news',
    date: '2026-11-24',
    kind: 'new',
    title: 'Раздел «Новости»',
    items: [
      'В [Новостях](news) видно, что появилось и что исправили, по дням.',
      'О свежих новостях напоминают красный значок на кнопке и окошко «Что нового».',
    ],
  },
  {
    id: '2026-11-24-market',
    date: '2026-11-24',
    kind: 'new',
    title: '«Рынок» как биржа',
    items: [
      'У каждого товара Bazaar на [Рынке](market) есть график свечами: от минуты до дня, с масштабом и прокруткой.',
      'История цен копится и с каждым днём становится длиннее.',
      'В списке все товары Bazaar с правильными иконками.',
    ],
  },
  {
    id: '2026-11-24-phone-nav',
    date: '2026-11-24',
    kind: 'better',
    title: 'Удобное меню на телефоне',
    items: [
      'Внизу экрана панель: Обзор, Что делать, Рынок, Заработок и «Ещё».',
      '«Ещё» открывает остальные разделы по группам, вход и настройки.',
    ],
  },
  {
    id: '2026-11-24-start',
    date: '2026-11-24',
    kind: 'better',
    title: 'Проще открыть свой профиль',
    items: [
      'Достаточно ввести ник: откроется последний профиль, в котором шла игра.',
    ],
  },
  {
    id: '2026-11-24-crimson',
    date: '2026-11-24',
    kind: 'fix',
    title: 'Crimson Isle сверен с вики',
    items: [
      'В гайде [Crimson Isle](guides/crimson) Magma Boss появляется каждые 2 минуты, шанс ключа в Hot-тире — 8%.',
      'Исправлены награды за квесты фракции, дроп с боссов и время сбора Sulphur после извержения.',
    ],
  },
  {
    id: '2026-11-23-money',
    date: '2026-11-23',
    kind: 'new',
    title: 'Большой каталог «Заработка»',
    items: [
      'В [Заработке](money) десятки новых способов: Fishing, Mining, Combat, Crimson Isle, Rift, Garden, миньоны и банк.',
      'Отдельно посчитаны перепродажа и улучшение: аукцион, книги, звёзды, Recombobulator 3000.',
      'Доход учитывает спрос на товар и показывает разброс от плохого часа до хорошего.',
      'В карточке способа — разбор: что нужно, сколько вложить и откуда берутся деньги.',
    ],
  },
  {
    id: '2026-11-23-guides',
    date: '2026-11-23',
    kind: 'new',
    title: 'Новые гайды',
    items: [
      'В [Гайдах](guides): Fishing, Trophy Fish, Rift, Dungeons, Slayers, Kuudra, Garden, Foraging, Crimson Isle, Diana, Fairy Souls и другие.',
      'Предметы, NPC и места в тексте подчёркнуты и открывают подсказку.',
      'Деревья Heart of the Mountain и Heart of the Forest интерактивные: готовые сборки и план вложения Powder.',
    ],
  },
  {
    id: '2026-11-23-sections',
    date: '2026-11-23',
    kind: 'new',
    title: 'Новые разделы профиля',
    items: [
      '[Музей](museum): что сдано, что выгодно сдать следующим и награды за вехи.',
      '[Запасы](stash): мешки с ценами и Essence с перками.',
      '[Коллекции](collections) и [Миньоны](minions): тиры, награды и какие миньоны выгоднее.',
      '[События](events) с мэром и календарём года, [Сравнение](compare) двух игроков и [Рейтинг](top).',
    ],
  },
  {
    id: '2026-11-23-items',
    date: '2026-11-23',
    kind: 'better',
    title: 'Карточка предмета',
    items: [
      'Новый блок «Как получить — пошагово»: где добыть, сколько падает и что нужно для крафта.',
      'Советы учитывают броню из Wardrobe, даже собранную из разных сетов.',
    ],
  },
  {
    id: '2026-11-23-open',
    date: '2026-11-23',
    kind: 'new',
    title: 'Сайт открыт для всех',
    items: [
      'Любой профиль открывается по нику, пароль не нужен.',
      'Поиск в шапке находит разделы, гайды и игроков, даже с опечатками и не в той раскладке.',
      'На каждой странице есть кнопка «Сообщить об ошибке».',
    ],
  },
  {
    id: '2026-11-23-speed',
    date: '2026-11-23',
    kind: 'better',
    title: 'Быстрее на телефоне',
    items: [
      'Сайт меньше тормозит, а для слабых телефонов есть облегчённый режим.',
      'Исправлено больше десятка мелочей на маленьких экранах.',
      '[Прогресс](skills) стал нагляднее: иконки, полоски и графики истории.',
    ],
  },
  {
    id: '2026-11-22-start',
    date: '2026-11-22',
    kind: 'new',
    title: 'Запуск сайта',
    items: [
      'Профиль любого игрока по нику: скиллы, снаряжение, аксессуары и питомцы.',
      '[Что делать](roadmap) подсказывает следующие шаги: скиллы, оружие, броню, аксессуары и питомцев.',
      'Цены Bazaar и Auction House и идеи заработка из того, что уже есть.',
      'База всех предметов с поиском по русским названиям и жаргону.',
    ],
  },
];

export const KIND_RU = { new: 'Новое', better: 'Улучшено', fix: 'Исправлено' };
