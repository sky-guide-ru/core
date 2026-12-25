import { tx } from '../../i18n/msg.js';
// «Как это делать — пошагово»: короткая инструкция в начале каждого гайда.
// Там, где гайд перечисляет факты (тиры, броня, перки), здесь — что именно делать руками, по порядку.
// Названия предметов, NPC и мест — по-английски, как в игре: на сайте они становятся ссылками с подсказками.

const step = (title, text, items) => ({ title, text, ...(items ? { items } : {}) });
// Шаг с рынком: без Bazaar и аукциона (Ironman, Stranded, Bingo — lib/profile-mode.js) заменяется на alt, null — убирается
const market = (s, alt) => ({ ...s, noMarket: alt });
// Шаг, которого нет на Bingo (Bits у Elizabeth там не тратятся — вики Booster_Cookie)
const notBingo = s => ({ ...s, bingo: null });
// Stranded (game_mode 'island'): игрок живёт только на Private Island и в Garden (вики Stranded), NPC вызывает на остров
// через SkyBlock Menu → Island NPCs. viaMenu — шаг у такого NPC: text(need) получает условие вызова из справочника
// (npc:<id>.strandedMenu, data/npc-facts.json); island — свой текст или null (шага на Stranded нет)
const viaMenu = (s, npc, text, title = s.title) => ({ ...s, island: { ...s, title, npc, text } });
const island = (s, alt) => ({ ...s, island: alt });

const SLAYER = [
  viaMenu(step('Возьми квест', 'Поговори с Maddox the Slayer в Hub (или позвони по Maddox Batphone), выбери босса и тир, оплати квест.'),
    'MADDOX_THE_SLAYER_NPC', need => tx`Вызови Maddox the Slayer на свой остров: SkyBlock Menu → Island NPCs (условие: ${need}). Выбери босса и тир, оплати квест.`),
  island(step('Убивай мобов в зоне босса', 'Над хотбаром появится шкала: она заполняется за убийства мобов этого вида. Нужная зона указана в разделе «Где и как».'),
    step('Убивай мобов этого вида на острове', 'Над хотбаром появится шкала: она заполняется за убийства мобов этого вида. На Stranded монстры появляются на твоём острове в темноте, волки — в Taiga Biome, Blaze — в Nether Biome (их меняет Biome Stick).')),
  step('Убей босса', 'Когда шкала заполнится, босс появится рядом с тобой. Механики тира — в таблице «Тиры босса». Если не успел или умер, квест сгорает.'),
  step('Забери опыт и дроп, бери следующий квест', 'Опыт слеера начисляется сразу. Новый квест — снова у Maddox или по Batphone.'),
  step('Поставь цель RNG-метра', 'В меню Maddox выбери редкий дроп в RNG Meter: каждый босс копит очки, и при полной шкале предмет выпадет гарантированно.'),
];

export const HOWTO = {
  combat: [
    step('Выбери роль', 'Ближний бой проще всего для старта. Лук и магия раскрываются позже, когда появляются Juju Shortbow или Spirit Sceptre.', ['ASPECT_OF_THE_END']),
    step('Возьми оружие своего этапа', 'Удар считается от Damage оружия, поэтому новый меч даёт больше, чем любые статы. Цепочки — в блоке «Оружие по ролям».', ['ASPECT_OF_THE_DRAGON']),
    step('Добери Crit Chance до 100%', 'Без крита Crit Damage не работает. Crit Chance дают Reforge, Accessory Power, броня и питомец. Terminator делит Crit Chance на 4: под него нужно 400%.'),
    step('Держи Strength и Crit Damage примерно равными', 'Они перемножаются: удар растёт быстрее, когда оба стата близки. Перекос показан в блоке «Статы: что они дают».'),
    step('Не забывай про живучесть', 'Health и Defense дают EHP. Если босс убивает за пару ударов, урон уже не важен: сначала броня.'),
  ],
  'dragon-superior': [
    step('Набери 8 Summoning Eye', 'Ender Dragon вызывают восемью глазами. Глаз падает с Special Zealot (Zealot и Zealot Bruiser иногда зовут его), ещё его можно получить у Draconic Altar за жертву драконьей брони.', ['SUMMONING_EYE']),
    step('Прокачай шанс Superior рекомбобуляторами', 'Каждый Recombobulated Summoning Eye добавляет 12,5% шанса Superior Dragon: с одним глазом 12,5%, с восемью 100% (вики Ender Dragon).', ['RECOMBOBULATOR_3000']),
    step('Положи глаза в Ender Altar', 'ПКМ по пустой рамке в центре Dragon\'s Nest (/warp drag). Когда положен восьмой, дракон появляется и бой начинается.'),
    step('Бей дракона: у Superior 1 650 урона (вики Ender Dragon)', 'Superior сильнее остальных 6 видов, поэтому нужна живучесть. Сначала разбей Ender Crystal на шипах, потом стреляй.', ['DRAGON_SHORTBOW']),
    step('Набирай Dragon Weight', 'Чем больше урона нанесено и чем лучше место, тем выше вклад: от него зависит дроп (броня Superior Dragon, Essence Dragon, Draconic Talisman).'),
  ],
  dragons: [
    step('Доберись до Dragon\'s Nest', 'Нужен Combat 12. С острова The End иди вниз по тропе к воротам гнезда или телепортируйся: /warp drag ведёт прямо в гнездо.', ['DRAGON_NEST_TRAVEL_SCROLL']),
    step('Фарми Zealot ради Summoning Eye', 'Примерно один Zealot из 420 вызывает Special Zealot: убей его, и Summoning Eye твой.', ['SUMMONING_EYE']),
    step('Положи глаза в Ender Altar', 'ПКМ по пустой рамке в центре гнезда. Пока дракон не вылупился, глаз можно забрать обратно (Sleeping Eye).'),
    step('Бей дракона луком', 'Сначала разбей Ender Crystal на шипах, потом стреляй луком с Dragon Tracer. Remnant of the Eye в инвентаре спасает от смерти.', ['DRAGON_SHORTBOW', 'REMNANT_OF_THE_EYE']),
    step('Сравни дроп с ценой глаз', 'Чем больше вклад (свои глаза и место по урону), тем лучше дроп. Таблица «Выгода» ниже считает, окупается ли призыв.'),
  ],
  dungeons: [
    step('Собери группу', 'Телепорт /warp dungeon_hub, затем Party Finder: выбери этаж, свой класс и минимальный Catacombs. В группе 5 человек, лучше разные классы.'),
    step('Подготовься', 'Возьми снаряжение из чек-листа ниже (маски «второй жизни», Aspect of the Void, Spirit-питомца) и зелья. Класс выбирается в меню данжа до старта.'),
    step('Пройди комнаты', 'Убивай мобов, ищи секреты, решай головоломки. Ключи Wither Key и Blood Key падают с мобов: ими открываются двери и Blood Room.'),
    step('Blood Room и босс', 'В Blood Room The Watcher выпускает мобов: убей их всех, и откроется проход к боссу этажа.'),
    step('Открой сундуки', 'После победы бесплатный только Wood Chest, остальные стоят монеты. Kismet Feather перекручивает содержимое сундука, Dungeon Chest Key открывает ещё один.', ['KISMET_FEATHER', 'DUNGEON_CHEST_KEY']),
    step('Цель — оценка S+', 'S+ даёт больше опыта Catacombs и лучший лут: без смертей, с секретами и быстро.'),
  ],
  kuudra: [
    step('Открой Kuudra', 'Первый заход (Basic) — по сюжету: пройди квесты своей фракции до конца, они приведут в Forgotten Skull, и Elle отведёт к Kuudra.'),
    step('Собери группу', 'Crag в Forgotten Skull или Dungeon Hub либо Party Finder: 4 игрока, выбери тир, который тебе открыт.'),
    step('Принеси припасы и построй баллисту', 'Сначала команда собирает Supplies по арене и несёт их к баллисте, потом все стоят в зоне постройки, пока баллиста не достроится.'),
    step('Бей Kuudra', 'Стреляй из баллисты и бей Kuudra, когда он выныривает. На Infernal есть ещё финальная фаза.'),
    step('Открой сундук', 'Бесплатный сундук даётся всегда, платный — за Kuudra Key своего тира. Сравни цену ключа с ценой лута в таблице ниже.', ['KUUDRA_TIER_KEY']),
    step('Качай репутацию', 'Каждый день бери 5 квестов фракции на доске в её городе: репутация открывает следующие тиры.'),
  ],
  bestiary: [
    island(step('Включи счёт', 'Поговори с Bramass Beastslayer у Grandma\'s House на холме в Spider\'s Den: до этого убийства в Bestiary не идут.'),
      step('Включи счёт', 'Bramass Beastslayer в меню Island NPCs нет. Идут ли убийства в Bestiary на Stranded — не проверено.')),
    step('Начни с новых семейств', 'Первые уровни у ещё не тронутых мобов стоят 1–20 убийств. Таблица «До вехи» ниже показывает самые быстрые.'),
    step('Бей своих основных мобов', 'Каждый уровень даёт +3 Magic Find и +3 Strength против этого семейства: на мобах для фарма и слееров это заметно.'),
    step('Забирай награды вех', 'SkyBlock Menu → Your Skills → Combat → Bestiary → Milestones: +1 Health за веху и Combat XP каждые 5 вех.'),
    island(step('Не пропускай события', 'Spooky Festival, Diana и Season of Jerry: у их мобов первые уровни почти бесплатные, но только пока идёт событие.'),
      step('Не пропускай события', 'Мобы Spooky Festival появляются и на острове Stranded: их первые уровни почти бесплатные, но только пока идёт событие.')),
  ],
  crimson: [
    step('Доберись до острова', 'Нужен Combat 22. На Crimson Isle ведёт лаунчпад в глубине Spider\'s Den, дальше /warp nether.'),
    step('Выбери фракцию', 'Elle даст стартовые задания, потом предложит поговорить с жителями обоих городов и выбрать: Barbarians (Dragontail) или Mages (Scarleton).'),
    step('Бери квесты фракции каждый день', 'Доска в Community Center своего города: до 5 квестов в день. Награда — репутация, она открывает тиры Kuudra.'),
    step('Пройди Dojo', 'Dojo — семь испытаний. Перед входом сними броню и убери всё из инвентаря, питомцы там отключены. Пройди каждое хотя бы раз, потом добирай очки в слабых: пояс дают за сумму.'),
    step('Обойди мини-боссов и Matriarch', 'Мини-боссы дают квестовые убийства и шанс на Kuudra Key. Matriarch в вулкане выдаёт 3 Heavy Pearl в сутки — нужны на звёзды брони Kuudra.', ['HEAVY_PEARL']),
  ],
  fishing: [
    viaMenu(step('Собери удочку', 'Лучшая открытая тебе удочка — в блоке «Удочка и что в неё поставить». Детали (леска, крючок, грузило) ставит Roddy в Backwater Bayou (/warp bayou): ПКМ по нему, положи удочку и деталь.', ['TITAN_LINE', 'HOTSPOT_HOOK']),
      'RODDY_NPC', need => tx`Лучшая открытая тебе удочка — в блоке «Удочка и что в неё поставить». Детали ставит Roddy из SkyBlock Menu → Island NPCs (условие: ${need}).`),
    island(step('Выбери место', 'До Fishing 27 — вода: Backwater Bayou, Moonglade Marsh на Galatea и Хотспоты. С 27 — лава Crimson Isle (/warp nether). Лавовые Хотспоты (пятна с частицами) дают свои бонусы и существ.'),
      step('Выбери место', 'На Stranded рыбачь на своём острове: штрафа к Sea Creature Chance там нет, клюют и существа других мест. Лава — со Starter Lava Rod от Odger из меню Island NPCs.')),
    step('Наживка и питомец', 'Положи наживку в Fishing Bag, надень питомца рыбалки (Flying Fish, Ammonite) и броню с Sea Creature Chance.'),
    step('Лови и убивай существ', 'Sea Creature надо убить — опыт и дроп даются за убийство. Thunder и Lord Jawbus сильные: зови друзей или бери хорошее оружие.'),
    viaMenu(step('Сдавай трофеи Odger', 'Trophy Fish неси Odger на вершине Blazing Volcano: он засчитает виды, выдаст награды Trophy Fisher и разделает лишнее на Magmafish.'),
      'ODGER_NPC', need => tx`Вызови Odger через SkyBlock Menu → Island NPCs (условие: ${need}): он засчитает Trophy Fish и выдаст награды Trophy Fisher.`),
    market(step('Продавай дроп', 'Thunder Fragment, Magma Lord Fragment и Radioactive Vial — на Bazaar или аукционе (живые цены — в блоке «Заработок: что продаётся»).', ['THUNDER_SHARDS', 'MAGMA_LORD_FRAGMENT', 'RADIOACTIVE_VIAL']), null),
  ],
  trophy: [
    viaMenu(step('Возьми лавовую удочку и отправляйся на Crimson Isle', 'Телепорт /warp nether. Трофеи клюют только в лаве Crimson Isle. Charm на удочке поднимает шанс серебра, золота и алмаза.', ['INFERNO_ROD', 'HELLFIRE_ROD']),
      'ODGER_NPC', need => tx`На Stranded лава — на своём острове. Вызови Odger через Island NPCs (условие: ${need}) и возьми у него Starter Lava Rod. Условия видов здесь свои.`,
      'Возьми лавовую удочку у Odger'),
    step('Подними Trophy Chance', 'Hunter Armor и зуб Odger (бесплатно за ранги Odger), Hot Bait в Fishing Bag, Trophy Line у Roddy, питомец Kuudra. Стат умножает шанс каждого вида.', ['HOT_BAIT', 'TROPHY_LINE']),
    island(step('Выполни условие вида', 'Встань в нужную зону или выполни приём (гейзер, высота 8 блоков, 20 секунд ожидания, наживка Obfuscated). Условия всех 18 видов — в таблице ниже.'),
      step('Выполни условие вида', 'На Stranded у части видов свои условия, а таблица ниже — для Crimson Isle. Свои условия Stranded здесь пока не проверены.')),
    viaMenu(step('Сдавай Odger', 'Odger на вершине Blazing Volcano засчитывает виды и тиры, выдаёт награды рангов и разделывает рыбу на Magmafish.'),
      'ODGER_NPC', need => tx`Odger из меню Island NPCs (условие: ${need}) засчитывает виды и тиры и выдаёт награды рангов.`),
    step('Иди по плану', 'План ниже: сначала новые виды, потом серебро (Adept), золото (Expert) и алмаз (Master), внутри — от самых быстрых.'),
  ],
  mining: [
    step('Задания в Dwarven Mines', 'Телепорт /warp mines. Бери задания (Commissions) у Emissary или через Royal Pigeon: они дают опыт Heart of the Mountain и Mithril Powder.'),
    step('Вкладывай токены и Powder', 'Открой /hotm: токены тратятся на новые перки, Powder — на уровни перков. Список важных перков — в таблице ниже.'),
    { ...step('Держи Forge занятой', 'The Forge (/warp forge) работает в реальном времени: положи рецепт и забери через несколько часов. Что выгодно ковать и как собрать детали бура — в гайде The Forge.'), link: { guide: 'forge', label: 'Гайд The Forge' } },
    step('Crystal Hollows', 'Купи пропуск у Gwendolyn в Dwarven Mines, спустись в Crystal Hollows, собери 5 кристаллов и поставь их в Crystal Nucleus.'),
    step('Glacite Tunnels и Mineshafts', 'Из Dwarven Base Camp (/warp basecamp) иди в Glacite Tunnels: Umber, Tungsten, гемы. Если откроется Mineshaft — залутай Frozen Corpse, а награды за вехи забирай у Grandpa Wolf (/corpsemilestones).'),
  ],
  forge: [
    step('Открой Forge', 'Телепорт /warp forge. Forge открывается с HotM 2, новые слоты дают уровни HotM.'),
    step('Забери готовое', 'Готовый предмет лежит в слоте, пока его не заберут: слот всё это время простаивает.'),
    market(step('Положи выгодный рецепт', 'Что ковать под твой HotM и ритм заходов — в блоке «Выгодно ковать». Материалы покупай на Bazaar или бери из Sacks.'),
      step('Положи выгодный рецепт', 'Что ковать под твой HotM и ритм заходов — в блоке «Выгодно ковать». Материалы добывай сам и бери из Sacks.')),
    step('Собирай детали бура', 'Двигатель, топливный бак и модуль ставит и снимает Jotraeline Greatforge в той же кузнице. Цепочки рецептов — в блоке «Улучшить бур».', ['MITHRIL_DRILL_ENGINE', 'MITHRIL_FUEL_TANK']),
    step('Ускорь ковку', 'Перк Quick Forge в /hotm сокращает время ковки до 30%.'),
  ],
  farming: [
    step('Фарми выгодную культуру', 'Какая культура сейчас выгоднее — в блоке «Заработок Farming» и на странице «Заработок». Во время Jacob\'s Contest фарми одну из трёх культур конкурса.'),
    step('Возьми инструмент своей культуры', 'Mk. I продаёт SkyMart за Brass, Mk. II и Mk. III крафтятся за Jacob\'s Ticket и сжатые культуры. Инструмент растёт в уровне, пока им фармишь.', ['THEORETICAL_HOE_WHEAT_1']),
    step('Собери Farming Fortune', 'Броня фермера, Equipment, питомец и чары: что уже взято и где добрать — в блоке «Откуда берётся Farming Fortune».'),
    step('Медали — к Anita', 'Медали Jacob\'s Contest меняй у Anita сначала на кап Farming, потом на постоянный Farming Fortune.'),
  ],
  garden: [
    step('Каждый день — Visitors', 'Телепорт /warp garden. Выполняй просьбы Visitors у Desk: это Brass и опыт Garden. Отказывайся, если просьба дороже награды.'),
    step('Brass — в Crop Upgrades', 'Desk → Crop Upgrades: +5 Farming Fortune культуре за уровень. Сначала дешёвые уровни.'),
    step('Compost — в участки', 'Composter делает Compost из органики и топлива. Им платят за новые участки: каждый даёт +3 Farming Fortune.', ['COMPOST']),
    step('Убирай Pests', 'Pests появляются на участках при фарме с Garden 5 и режут Farming Fortune. Засасывай их пылесосом, дроп продаётся.', ['SKYMART_VACUUM']),
    step('Заведи Greenhouse', 'С Garden 7 выполни просьбу Carpenter и получи Greenhouse Blueprint. Мутации растут, даже когда тебя нет в игре.'),
  ],
  foraging: [
    step('Отправляйся на Galatea', 'Телепорт /warp galatea. Начни с заданий Hina в Moonglade Marsh: они открывают зоны и дают опыт Heart of the Forest.'),
    step('Руби деревья целиком', 'Fig и Mangrove: за полностью срубленное дерево падает Tree Gift с лутом и Whispers. Helix (Torrhus Canyon) даёт Desert Whispers.'),
    step('Перки Heart of the Forest', 'Открой меню Heart of the Forest: токены — на новые перки, Whispers — на уровни (Sweep, Foraging Fortune).'),
    step('Улучшай топор и броню', 'Fig Hew и броня Canopy с Foraging 12, дальше Figstone (15) и Helix (20–25). На топор — Reforge Moonglade и Wood Singularity.', ['FIG_AXE', 'CANOPY_CHESTPLATE', 'MOONGLADE_JEWEL']),
    step('Sloth и купоны', 'Sloth у Miria (Torrhus Canyon), Frog и осколки Crow/Heron у Agatha — за купоны Starlyn Contests.', ['SLOTH;4']),
    step('Конкурсы Starlyn', 'Соревнования по рубке у Agatha: чем больше очков, тем больше купонов. Бонус к очкам — Sloth и Torrhus Belt.'),
  ],
  minions: [
    step('Выбери дешёвые крафты', 'Таблица «Самые дешёвые следующие крафты» ниже: начинай сверху.'),
    market(step('Купи материалы', 'На Bazaar через Buy Order дешевле, чем мгновенная покупка, но нужно подождать.'),
      step('Собери материалы', 'Материалы для крафта добывай сам или бери из Sacks.')),
    step('Скрафти миньона', 'Меню крафта SkyBlock. Крафт засчитывается сразу: миньона можно поставить на остров или продать.'),
    step('Новый слот — сам', 'Как только уникальных крафтов хватает до следующего порога, слот добавляется автоматически.'),
    step('Улучши миньонов', 'Super Compactor 3000, Diamond Spreading или Flycatcher и вечное топливо (Enchanted Lava Bucket и выше).', ['SUPER_COMPACTOR_3000', 'ENCHANTED_LAVA_BUCKET']),
  ],
  museum: [
    step('Найди музей', 'Музей стоит в Hub (/hub), Madame Eleanor Q. Goldsworth III у входа открывает меню Your Museum: проценты по разделам, Special Items, вехи и поиск.'),
    step('Пожертвуй предмет', 'Открой меню музея и кликни по предмету в своём инвентаре → Confirm Donation. Предмет уходит в витрину своего раздела и сразу даёт SkyBlock XP.'),
    step('Сеты брони — целиком', 'Сет сдаётся только когда все его части (шлем, нагрудник, поножи, ботинки, а у некоторых ещё пояс и плащ) лежат в инвентаре. Сдаются все части сразу.'),
    step('Высший тир засчитывает низшие', 'Сдал улучшенную версию — младшие тиры тоже засчитаны (Aspect of the Void закрывает Aspect of the End). Низший тир после высшего XP уже не даст.', ['ASPECT_OF_THE_VOID', 'ASPECT_OF_THE_END']),
    step('Забирай обратно, когда нужно', 'Клик по своему предмету в музее возвращает его (Borrowing). XP останется, а вернуть предмет в витрину можно в любой момент. Пожертвованное становится Co-op Soulbound: продать его уже нельзя.'),
    step('Забирай награды вех', 'Каждые 100 XP музея — веха (всего 40). Открой Museum Milestones и забери награды: +1% Bits Multiplier, +2% Bank Interest, а на вехе 3 — Museum Appraisal и Deluxe Bank Upgrade.'),
    step('Особые предметы', 'Special Items (трофеи событий и редкости) кладутся на отдельную страницу. XP не дают, только для коллекции и оценки музея.'),
    step('Включи Museum API', 'Чтобы сайт видел музей: SkyBlock Menu → Settings → API Settings → Museum API.'),
  ],
  reforges: [
    viaMenu(step('Сначала случайная', 'Blacksmith в Hub ставит случайную reforge за монеты. Для начала игры этого хватает: перековывай, пока не выпадет подходящая.'),
      'BLACKSMITH_NPC', need => tx`Blacksmith вызывается на остров через SkyBlock Menu → Island NPCs (условие: ${need}) и ставит случайную reforge за монеты.`),
    step('Потом камень', 'Reforge Stone кладут в Anvil справа, вещь слева. Камень даёт свою reforge и тратится. Цена применения зависит от редкости камня.'),
    step('Проверь требование', 'У многих камней для применения нужен уровень Mining. Требование написано в описании камня.'),
    step('Смотри статы в игре', 'Команда /reforges открывает Reforge Guide со всеми reforges. Правый клик по камню показывает статы на каждой редкости.'),
  ],
  essence: [
    step('Посмотри, что есть', 'Essence лежат на счёте профиля, а не в инвентаре. Сайт показывает их в разделе «Запасы» → «Essence» и в таблице ниже.'),
    step('Поставь звёзды', 'Меню Essence Crafting: положи предмет, и меню покажет цену следующей звезды. Начни с того, чем пользуешься каждый день: оружие и броня.'),
    viaMenu(step('Купи перки', 'Открой магазин нужной Essence и бери перки по порядку уровней. Wither Essence в первую очередь — на Forbidden-перки: статы навсегда.'),
      'MALIK_NPC', need => tx`Wither и Undead Essence Shop открывает Malik из меню Island NPCs (условие: ${need}). Бери перки по порядку уровней.`),
    market(step('Докупай на Bazaar', 'С Catacombs 20 недостающую Essence можно купить на Bazaar (Forest и Fossil — без требования). Сравни цену звезды с разницей в цене предмета со звёздами и без.', ['ESSENCE_WITHER']), null),
  ],
  hunting: [
    step('Пройди обучение в Tangleburg', 'Galatea → Tangleburg: David Hunterborough, потом Alan (Huntaxe), Oden, Albert (Black Hole), Jaeger (сеть) и Auryon (лассо). В конце Kysha покажет фьюжн.', ['VENATOR_GENESIS', 'BASIC_FISHING_NET', 'ABYSMAL_LASSO']),
    step('Лови осколки', 'Боевых мобов бей Huntaxe до 10% здоровья и ставь Black Hole, водных лови сетью, лесных — лассо. Пойманное само падает в Hunting Box.'),
    step('Ставь ловушки и ешь соль', 'Huntrap ловит осколок за сутки сама. Соль (Lushlilac) даёт шанс на осколок с любого убитого моба — ешь её перед фармом.', ['RETIA_BASICA', 'LUSHLILAC']),
    step('Извлекай осколки', '/huntingbox → кликни по осколку: он прокачивает свой атрибут. Нужен уровень Hunting под редкость (Uncommon 5, Rare 10, Epic 15, Legendary 20).'),
    step('Фьюжн', 'Fusion Machine в Tangleburg: два вида осколков → новый. Так делаются Hunter Fortune-атрибуты и Hideonring (слоты аксессуаров).'),
  ],
  enchanting: [
    island(step('Подними Enchanting до 10', 'Зачаровывай вещи на Enchantment Table (/et с Booster Cookie) или ставь книги на наковальне. Опыт Minecraft даёт Experience Bottle: Librarian в Hub продаёт их по 30 монет.', ['EXP_BOTTLE']),
      step('Подними Enchanting до 10', 'Зачаровывай вещи на Enchantment Table (/et с Booster Cookie) или ставь книги на наковальне.')),
    step('Скрафти и поставь стол', 'Experimentation Table: 8 Oak Log и Experience Bottle. Поставь на Private Island (/warp home) и нажми ПКМ.', ['EXPERIMENTATION_TABLE']),
    step('Сыграй две доп. игры', 'Chronomatron и Ultrasequencer: повтори цепочку цветов и порядок чисел. Они дают XP и лишние клики для Superpairs.'),
    step('Сыграй Superpairs', 'Открывай клетки по две: одинаковая пара забирает награду. Выбирай самую высокую открытую ставку.'),
    step('Повторяй каждый день', 'У стола 3 заряда, они возвращаются через 24 часа. Ещё 3 захода в день покупаются за Bits и уровни опыта.'),
  ],
  alchemy: [
    notBingo(step('Купи God Potion за Bits', 'Пока действует Booster Cookie, копятся Bits. 1 500 Bits — это God Potion: почти все зелья сразу. Длится 12 часов и растёт с Alchemy: на 50 — 24 часа.', ['GOD_POTION_2'])),
    island(step('В Dungeons бери Dungeon Potion', 'В Catacombs God Potion на паузе. Ophelia в Dungeon Hub продаёт Dungeon Potion.'), null),
    step('Докупи то, чего нет в God Potion', 'Для Farming — Harvest Harbinger, для Fishing — Mushed Glowy Tonic.'),
    viaMenu(step('Захочешь варить сам — Brewing Stand', 'Продаёт Alchemist в Hub за 30 монет. Как варить и качать Alchemy — ниже.', ['BREWING_STAND_ITEM']),
      'ALCHEMIST_NPC', need => tx`Brewing Stand продаёт Alchemist: на Stranded он вызывается через SkyBlock Menu → Island NPCs (условие: ${need}).`),
  ],
  taming: [
    step('Выбери питомца под занятие', 'Питомец растёт от опыта скилла своего типа: Combat-питомец в бою, Mining-питомец на шахте. Чужой скилл даёт втрое меньше.'),
    viaMenu(step('Дай ему Exp Boost', 'Zog в Pet Care (Hub) продаёт Exp Boost за 1 000 монет: +15 Pet Growth от своего скилла или +10 от всех (All Skills).', ['PET_ITEM_ALL_SKILLS_BOOST_COMMON']),
      'ZOG_NPC', need => tx`Exp Boost продаёт Zog: на Stranded он вызывается через SkyBlock Menu → Island NPCs (условие: ${need}).`),
    step('Заполни слот Exp Share', 'Меню /pets → Exp Share: питомец в слоте получает долю опыта активного, даже когда не призван.', ['PET_ITEM_EXP_SHARE']),
    island(step('Отдай питомца Fann', 'С Taming 10 Fann в Pet Care тренирует питомца, пока ты играешь: бесплатно или быстрее за монеты.'), null),
    viaMenu(step('Подними кап у George', 'После Taming 50 George в Pet Care берёт 10 питомцев из своего списка и поднимает кап до 60.'),
      'GEORGE_NPC', need => tx`После Taming 50 George из меню Island NPCs (условие: ${need}) берёт 10 питомцев из своего списка и поднимает кап до 60.`),
  ],
  setup: [
    step('Открой настройки SkyBlock', 'Команда /viewsettings или SkyBlock Menu (Nether Star) → Settings. Не /settings: там настройки всего Hypixel.'),
    step('Включи пять переключателей', 'API Settings: Skills, Collections, Inventory, Personal Bank Vault, Museum. Зелёный краситель — включено.'),
    step('Банк — на своём острове', 'На Private Island (/is) → Island Settings → Banking API. Он общий для коопа.'),
    step('Проверь на сайте', 'Нажми «Проверить снова» на профиле. Hypixel обновляет данные не сразу — если пусто, проверь чуть позже.'),
  ],
  chocolate: [
    step('Открой фабрику', 'Команда /cf. Накликай 50 Chocolate и найми Rabbit Bro: дальше Chocolate копится сам.'),
    step('Качай сотрудников до капа', 'Сначала младших: при равном уровне у них +1 Chocolate/с дешевле. Кап растёт с престижем.'),
    step('Включай Time Tower', 'С престижа 2. Заряд копится 8 часов, держи не больше трёх: включай, когда играешь.'),
    step('Делай престиж', 'Когда накопишь нужный Chocolate с прошлого престижа, подними уровень фабрики: множитель и кап вырастут. Перед этим потрать лишнее в Chocolate Shop.'),
    viaMenu(step('Собирай кроликов', 'Весной — яйца Hoppity (лучше в Crystal Hollows), круглый год — резиденты на островах и бродячие кролики в окне фабрики.', ['EGGLOCATOR']),
      'HOPPITY_NPC', need => tx`Hoppity вызывается через SkyBlock Menu → Island NPCs (условие: ${need}). Бродячие кролики в окне фабрики — круглый год.`),
  ],
  collectibles: [
    step('Отметь собранные феи', 'Hypixel отдаёт только число собранных Fairy Souls. Открой остров ниже и нажми «Нашёл» у собранных (или «Отметить весь остров») — останутся только недостающие.'),
    island(step('Иди по маршруту', 'Души внутри острова отсортированы маршрутом от варпа. В подсказке: от какого /warp идти, сколько блоков и в какую сторону, на какой высоте. Кнопка 📍 копирует координаты для мода с вэйпоинтами.'),
      step('Маршрут не для Stranded', 'Души разложены по островам, куда со Stranded не попасть: маршрут ниже — для обычных профилей.')),
    island(step('Меняй феи у Tia', 'Каждые 5 душ — обмен у Tia the Fairy в Hub: SkyBlock XP, а на некоторых обменах слот Backpack.'),
      step('Fairy Souls на Stranded', 'Обменять их нельзя: Tia в меню Island NPCs нет. Души нужны только для бонуса сета Fairy Armor.')),
    step('Собирай контакты Abiphone', 'С телефоном в инвентаре подойди к NPC и поговори. Сначала — те, что без условий, потом выполняй условия из списка.'),
    viaMenu(step('Играй на арфе', 'Melody в Парке (/warp park). Песни открываются по очереди, за первое прохождение каждой — постоянный Intelligence.', ['MELODY_HAIR']),
      'MELODY_NPC', need => tx`Melody вызывается через SkyBlock Menu → Island NPCs (условие: ${need}). За первое прохождение каждой песни — постоянный Intelligence.`),
  ],
  rift: [
    step('Войди в Rift', 'В Hub иди в Wizard Tower (/warp wizard), сделай Dimensional Infusion у Wizard и войди в портал.'),
    step('Купи Enigma Cloak', 'Enigma стоит у подножия Wizard Tower в Rift, плащ стоит 100 Motes: каждая душа даст +20 с Rift Time.', ['ENIGMA_CLOAK']),
    step('Собирай души и таймчармы', 'Координаты душ — в таблице ниже (их удобно вбить в мод с вэйпоинтами). Таймчармы ставь в галерею Elise.'),
    step('Зарабатывай Motes', 'Собирай розовые шарики, продавай Rift-предметы Motes Grubber, убивай боссов.'),
  ],
};

for (const k of ['zombie', 'spider', 'wolf', 'enderman', 'blaze']) HOWTO[tx`slayer-${k}`] = SLAYER;
HOWTO['slayer-vampire'] = [
  step('Открой Vampire Slayer', 'Нужны Sven Packmaster T3, Globulate Timecharm и доступ в Stillgore Château в Rift.'),
  step('Возьми квест', 'Maddox в замке Stillgore Château, оплата в Motes.'),
  ...SLAYER.slice(1, 4),
];

HOWTO.carnival = [
  step('Дождись Foxy', 'Carnival стоит в Hub, только пока у Foxy перк Chivalrous Carnival. Идёт ли он сейчас — видно вверху гайда и на странице «События».'),
  step('Возьми Carnival Ticket', 'Одна игра стоит 5 Carnival Tickets. Carnival Leader даёт 25 билетов раз в сутки, ещё билеты приходят за цели и другие события.', ['CARNIVAL_TICKET']),
  step('Играй на очки', 'Fruit Digging, Catch a Fish и Zombie Shootout: чем больше очков, тем больше Carnival Tokens.'),
  step('Закрой цели Chantelle', 'У каждой игры 5 целей на год. За цель дают Tokens и 5 билетов обратно.'),
  step('Трать Tokens', 'Маски продаёт Doug, перки для других событий — Events Shop. Tokens лучше потратить до конца срока Foxy.'),
];

HOWTO.spook = [
  step('Дождись октября', 'The Great Spook идёт около двух недель в реальный Хэллоуин. Нужны Combat 10 и 10 часов игры на профиле.'),
  island(step('Поговори с Tyashoi Alchemist', 'Он стоит у Alchemy Shop в Hub и меняет странные предметы на вещи с Fear.'), null),
  island(step('Собери Fear', 'Каждый Fear сокращает ожидание Primal Fear на 3 секунды. Сначала броня и экипировка: по 5 Fear за вещь.'),
    step('Собери Fear', 'Fear дают в основном вещи Tyashoi Alchemist, а его в меню Island NPCs нет. Как собрать Fear на Stranded — не проверено.')),
  step('Убивай Primal Fear', 'Бей любых мобов: Primal Fear появляется с шансом 10%. После него приходит воплощение со своим условием победы.'),
  island(step('Меняй Dark Candy', 'Vargul the Unearthed в Hub продаёт вещи за Dark Candy. За 600 потраченных конфет дают Great Spook Emblem.', ['DARK_CANDY']), null),
];

HOWTO.diana = [
  step('Проверь, идёт ли ивент', 'Мифологический ритуал идёт, только пока у Diana этот перк (она мэр или министр). Сейчас ли он — видно вверху гайда и на странице «События».'),
  step('Возьми Griffin и лопату', 'Надень питомца Griffin (чем выше редкость, тем больше видов мобов) и возьми Ancestral Spade у Diana в Hub.', ['ANCESTRAL_SPADE']),
  step('Найди нору', 'В Hub нажми ПКМ лопатой (Echo): частицы покажут путь к ближайшей норе грифона. Копай нору лопатой.'),
  step('Иди по цепочке', 'Первая нора показывает стрелку к следующей. В каждой следующей — сокровище или мифический моб; убей его, пока не добили другие.'),
  market(step('Сдавай и крафти', 'Griffin Feather, Ancient Claw и Mythos Fragment идут на камни Griffin (улучшение у Kat), лопаты и броню. Редкий дроп продавай на аукционе или Bazaar.', ['GRIFFIN_FEATHER', 'ANCIENT_CLAW']),
    step('Сдавай и крафти', 'Griffin Feather, Ancient Claw и Mythos Fragment идут на камни Griffin (улучшение у Kat), лопаты и броню.', ['GRIFFIN_FEATHER', 'ANCIENT_CLAW'])),
];

/** Секция «Как это делать — пошагово» для гайда (или null). */
// Гайды, переделанные по «Шаблону гайда v1» (docs/guide-template.md): шаги карточками в ряд
const HOWTO_CARDS = new Set(['fishing', 'mining', 'trophy', 'combat', 'slayer-zombie', 'slayer-spider', 'slayer-wolf', 'slayer-enderman', 'slayer-blaze', 'slayer-vampire']);
// Гайды о местах, куда со Stranded не попасть (только Private Island и Garden — вики Stranded; Museum закрыт —
// feature-facts.json, Mythological Ritual и The Forge недоступны — вики Stranded, Events и Mayors): вместо шагов — одна причина
const STRANDED_AWAY = {
  dungeons: 'Catacombs и Dungeon Hub', kuudra: 'Kuudra на Crimson Isle', crimson: 'Crimson Isle', 'slayer-vampire': 'Rift',
  mining: 'Dwarven Mines и Crystal Hollows', forge: 'The Forge', foraging: 'Galatea, о которой этот гайд', hunting: 'Galatea',
  dragons: "Dragon's Nest в The End", 'dragon-superior': "Dragon's Nest в The End", rift: 'Rift', carnival: 'Carnival в Hub',
  diana: 'Mythological Ritual (он идёт только в Hub)', museum: 'Museum',
};

/**
 * @param {string} id гайд
 * @param {{ id?: string, market?: boolean }} [mode]  тип профиля (lib/profile-mode.js): без рынка шаги с Bazaar и аукционом заменяются
 * @param {{ nodes?: object }} [cat] справочник: условия вызова NPC на Stranded
 */
export function howtoSection(id, mode, cat) {
  const all = HOWTO[id];
  if (!all) return null;
  if (mode?.id === 'island' && STRANDED_AWAY[id]) {
    return { kind: 'steps', title: 'Как это делать — пошагово', items: [step('На Stranded недоступно', tx`${STRANDED_AWAY[id]}: профиль Stranded живёт только на Private Island и в Garden.`)], howto: true };
  }
  const items = all.map(s => {
    let x = s;
    if (mode?.id === 'island' && 'island' in x) {
      x = x.island;
      if (x?.npc) { const { npc, ...rest } = x; x = { ...rest, text: x.text(cat?.nodes?.[`npc:${npc}`]?.strandedMenu || 'указано в самом меню') }; }
    }
    if (mode?.id === 'bingo' && 'bingo' in x) x = x.bingo;
    if (x && mode?.market === false && 'noMarket' in x) x = x.noMarket;
    if (!x) return null;
    const { noMarket, bingo, island: _i, ...out } = x;
    return out;
  }).filter(Boolean);
  return { kind: 'steps', title: 'Как это делать — пошагово', note: 'Подчёркнутые слова — подсказки: наведи, чтобы прочитать, нажми на предмет, чтобы открыть его карточку.', items, howto: true, ...(HOWTO_CARDS.has(id) ? { view: { type: 'howto' } } : {}) };
}
