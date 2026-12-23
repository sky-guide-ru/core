// Сборки (варианты прокачки) деревьев HotM и HotF. perks — что взять; order — в каком порядке докачивать
// (первые — самые важные); optional — можно держать, если хватает токенов; targets — до какого уровня качать
// (по умолчанию до максимума); light — взять за токен, уровни по остатку ресурса.
// Сверено 23.11.2026: SkyKings (Mining Guide, Heart of the Forest), wiki.scd.wtf, форум hypixel.net.
// Основа любой сборки HotM: то, что руководство Mining Cult (деревья по занятиям, 07.12.2026) берёт почти везде —
// Mining Speed, Mining Fortune, Speedy Mineman, Fortunate Mineman, Efficient Miner. Quick Forge, Powder Buff, Daily Powder,
// Front Loaded, Great Explorer и Mole в основу больше не входят: в сборках по занятиям их нет или они только мостики.
const HOTM_BASE = ['mining_speed', 'mining_fortune', 'core_of_the_mountain', 'speedy_mineman', 'fortunate_mineman', 'efficient_miner'];

// Сборки по занятиям разобраны по картинкам деревьев руководства: алмаз = макс. уровень (идёт в perks), изумруд = мостик на 1 уровне
// (сайт находит мостики сам), способность — зелёный куб. Суммы Powder по клеткам совпали с таблицами руководства.
export const BUILDS = {
  hotm: [
    {
      id: 'gems', title: 'Гемы',
      desc: 'Копаешь гемы в Magma Field и Fairy Grotto ради денег и Gemstone Powder (HotM 7+).',
      pros: ['Самый стабильный доход добычей', 'Много Gemstone Powder', 'Подходит к Divan’s Drill и броне Divan'],
      cons: ['Мало Glacite Powder', 'Трупы в Mineshafts дают меньше'],
      // способность: Mining Speed Boost (руководство Mining Cult, Magma Field). Sheer Force даёт Mining Spread, а он работает на Blocks, Ores и Dwarven Metals;
      // для гемов есть отдельный Gemstone Spread (вики: Mining_Spread). Поэтому Sheer Force — по желанию, для Hard Stone
      perks: [...HOTM_BASE, 'mining_speed_boost', 'professional', 'gem_lover', 'sky_mall', 'precision_mining', 'blockhead', 'daily_grind', 'warm_heart', 'surveyor', 'mineshaft_mayhem'],
      order: ['mining_speed', 'mining_fortune', 'professional', 'gem_lover', 'fortunate_mineman', 'speedy_mineman', 'efficient_miner', 'precision_mining', 'mining_speed_boost', 'sky_mall', 'blockhead', 'daily_grind', 'warm_heart', 'surveyor', 'mineshaft_mayhem', 'core_of_the_mountain'],
      optional: ['sheer_force', 'mole', 'great_explorer', 'powder_buff', 'quick_forge', 'daily_powder', 'front_loaded', 'mining_master', 'old_school', 'seasoned_mineman', 'lonesome_miner', 'keep_it_cool', 'subterranean_fisher', 'gemstone_infusion', 'pickobulus', 'steady_hand'],
      targets: { mole: 70 },   // SkyKings 2026: «около 70 уровня хватает»; руководство качает Mole в Mineshaft и заданиях до максимума
    },
    {
      id: 'glacite', title: 'Glacite и Mineshafts',
      desc: 'Копаешь Mineshaft с трупами ради Glacite Powder и лута (HotM 10).',
      pros: ['Много Glacite Powder', 'Больше трупов и лута в Mineshaft', 'Морозостойкость для долгих заходов'],
      cons: ['Гемы фармятся медленнее', 'Доход зависит от удачи на Mineshaft'],
      perks: [...HOTM_BASE, 'mining_speed_boost', 'precision_mining', 'sky_mall', 'professional', 'gem_lover', 'mole', 'quick_forge', 'seasoned_mineman', 'mining_master', 'blockhead', 'daily_grind', 'no_stone_unturned', 'steady_hand', 'warm_heart', 'eager_adventurer', 'rags_to_riches'],
      order: ['mining_speed', 'mining_fortune', 'speedy_mineman', 'fortunate_mineman', 'efficient_miner', 'precision_mining', 'mining_speed_boost', 'sky_mall', 'professional', 'gem_lover', 'mole', 'quick_forge', 'warm_heart', 'no_stone_unturned', 'eager_adventurer', 'rags_to_riches', 'steady_hand', 'mining_master', 'seasoned_mineman', 'blockhead', 'daily_grind', 'core_of_the_mountain'],
      optional: ['strong_arm', 'surveyor', 'metal_head', 'dead_mans_chest', 'vanguard_seeker', 'gifts_from_the_departed', 'crystalline', 'mineshaft_mayhem', 'keep_it_cool', 'lonesome_miner', 'old_school', 'powder_buff'],
      targets: { mole: 70 },
      // точных уровней для перков трупов и шахт источники не дают: берём за токен, качаем остатком Glacite Powder
      light: ['warm_heart', 'eager_adventurer', 'rags_to_riches'],
    },
    {
      id: 'gcomm', title: 'Glacite-задания',
      desc: 'Делаешь задания в Glacite Tunnels ради денег и Glacite Powder (HotM 10).',
      pros: ['Много Glacite Powder и Mining XP за задания', 'Pickobulus быстро чистит жилы'],
      cons: ['Нужен HotM 10 и почти все токены', 'Gemstone Powder уходит на Mole и Professional'],
      // способность: Pickobulus (руководство, Money/Mining XP); Mining Speed Boost в этой сборке выключен
      perks: [...HOTM_BASE, 'pickobulus', 'precision_mining', 'sky_mall', 'professional', 'mole', 'gem_lover', 'blockhead', 'daily_grind', 'surveyor', 'warm_heart', 'mineshaft_mayhem', 'strong_arm', 'no_stone_unturned', 'steady_hand', 'eager_adventurer', 'rags_to_riches'],
      order: ['mining_speed', 'mining_fortune', 'speedy_mineman', 'fortunate_mineman', 'efficient_miner', 'precision_mining', 'pickobulus', 'sky_mall', 'professional', 'mole', 'gem_lover', 'strong_arm', 'surveyor', 'warm_heart', 'no_stone_unturned', 'steady_hand', 'eager_adventurer', 'rags_to_riches', 'mineshaft_mayhem', 'blockhead', 'daily_grind', 'core_of_the_mountain'],
      optional: ['quick_forge', 'metal_head', 'seasoned_mineman', 'old_school', 'titanium_insanium', 'mining_speed_boost', 'dead_mans_chest'],
      targets: { mole: 70 },
      light: ['strong_arm', 'warm_heart', 'eager_adventurer', 'rags_to_riches'],
    },
    {
      id: 'mithril', title: 'Mithril и Titanium',
      desc: 'Копаешь Mithril в Dwarven Mines ради Titanium и Mithril Powder (HotM 7+).',
      pros: ['Больше Titanium и Mithril на продажу', 'Sky Mall иногда даёт ×5 Titanium на день', 'Много Mithril Powder'],
      prosNoMarket: ['Больше Titanium и Mithril', 'Sky Mall иногда даёт ×5 Titanium на день', 'Много Mithril Powder'],
      cons: ['Без ×5 Titanium от Sky Mall деньги небольшие', 'Мало Gemstone и Glacite Powder'],
      // Руководство: Maniac Miner (HotM 7) или Sheer Force (HotM 10, без Strong Arm и Metal Head в минимуме).
      // Mithril и Titanium — Dwarven Metals (NEU: type DWARVEN METAL): Strong Arm и Metal Head усиливают их.
      perks: [...HOTM_BASE, 'maniac_miner', 'titanium_insanium', 'precision_mining', 'sky_mall', 'daily_grind', 'daily_powder', 'metal_head', 'strong_arm'],
      order: ['mining_speed', 'mining_fortune', 'titanium_insanium', 'efficient_miner', 'speedy_mineman', 'fortunate_mineman', 'precision_mining', 'maniac_miner', 'sky_mall', 'daily_grind', 'daily_powder', 'metal_head', 'strong_arm', 'core_of_the_mountain'],
      optional: ['sheer_force', 'mining_speed_boost', 'pickobulus', 'quick_forge', 'powder_buff', 'luck_of_the_cave', 'seasoned_mineman', 'professional', 'mole', 'gem_lover', 'great_explorer', 'blockhead', 'old_school'],
    },
    {
      id: 'ores', title: 'Руды и блоки',
      desc: 'Копаешь Gold, Coal, Diamond, Obsidian и блоки (Glowstone, Endstone, Cobblestone и другие) в Dwarven Mines и на островах (HotM 7).',
      pros: ['Дерево из 10–15 токенов: хватает HotM 7', 'Maniac Miner ускоряет жилы и блоки', 'Блоки на Bazaar дают заметные деньги'],
      prosNoMarket: ['Дерево из 10–15 токенов: хватает HotM 7', 'Maniac Miner ускоряет жилы и блоки'],
      cons: ['Почти нет Powder', 'Для денег нужен хороший темп и Block Fortune'],
      // руководство: Maniac Miner для руд и блоков, Mining Speed Boost — для Gold/Obsidian после HotM 8; Blockhead — для блоков
      perks: [...HOTM_BASE, 'maniac_miner', 'sky_mall', 'old_school'],
      order: ['mining_speed', 'mining_fortune', 'efficient_miner', 'speedy_mineman', 'fortunate_mineman', 'maniac_miner', 'sky_mall', 'old_school', 'core_of_the_mountain'],
      optional: ['blockhead', 'keep_it_cool', 'seasoned_mineman', 'precision_mining', 'mining_speed_boost', 'strong_arm', 'great_explorer', 'professional', 'mole', 'gem_lover', 'lonesome_miner', 'subterranean_fisher'],
    },
    {
      id: 'scatha', title: 'Scatha',
      desc: 'Копаешь Hard Stone в Crystal Hollows ради Worm Membrane и Flawed гемов (HotM 6).',
      pros: ['Хватает 10 токенов на HotM 6', 'Worm Membrane и гемы на Bazaar'],
      prosNoMarket: ['Хватает 10 токенов на HotM 6'],
      cons: ['Питомец Scatha теперь только Common: деньги — материалы, а не дроп питомца'],
      // руководство Mining Cult: Efficient Miner и Mole на максимум; Mining Fortune, Professional, Gem Lover, Fortunate Mineman,
      // Mining Master слегка повышают прибыль (после HotM 7 и 10); Great Explorer включать только на 20 уровне
      perks: ['mining_speed', 'mining_fortune', 'core_of_the_mountain', 'efficient_miner', 'mole', 'professional', 'gem_lover', 'great_explorer'],
      order: ['mining_speed', 'efficient_miner', 'mole', 'mining_fortune', 'professional', 'gem_lover', 'great_explorer', 'core_of_the_mountain'],
      optional: ['fortunate_mineman', 'mining_master', 'speedy_mineman', 'mining_speed_boost', 'powder_buff', 'quick_forge', 'sky_mall'],
    },
    {
      id: 'nucleus', title: 'Crystal Nucleus',
      desc: 'Заходы в Crystal Nucleus: нужен только Miner’s Blessing, остальное облегчает набор лобби (HotM 10).',
      pros: ['Хватает 15–16 токенов', 'Доход с наград Nucleus'],
      cons: ['Нужен HotM 10', 'Вне Nucleus сборка слабая'],
      perks: ['miners_blessing', 'core_of_the_mountain', 'mining_speed', 'mining_fortune', 'speedy_mineman', 'fortunate_mineman', 'efficient_miner', 'keep_it_cool', 'mole'],
      order: ['miners_blessing', 'mole', 'efficient_miner', 'speedy_mineman', 'fortunate_mineman', 'keep_it_cool', 'mining_speed', 'mining_fortune', 'core_of_the_mountain'],
      optional: ['powder_buff', 'sheer_force', 'surveyor', 'warm_heart'],
      targets: { mole: 70 },
    },
    {
      id: 'commissions', title: 'Задания и старт',
      desc: 'Делаешь задания в Dwarven Mines, чтобы быстрее поднять HotM.',
      pros: ['Быстрее всего растёт уровень HotM', 'Mithril Powder и Titanium', 'Golden Goblin и Fallen Star чаще'],
      cons: ['Мало денег в час', 'После HotM 7 лучше сборка под своё занятие'],
      // способность: Pickobulus (руководство, ветка «прогресс» HotM 1–9: Efficient Miner, Titanium Insanium, Precision Mining, Sky Mall)
      perks: ['mining_speed', 'mining_fortune', 'core_of_the_mountain', 'efficient_miner', 'titanium_insanium', 'precision_mining', 'pickobulus', 'sky_mall', 'speedy_mineman', 'fortunate_mineman'],
      order: ['efficient_miner', 'titanium_insanium', 'precision_mining', 'mining_speed', 'mining_fortune', 'sky_mall', 'speedy_mineman', 'fortunate_mineman', 'core_of_the_mountain'],
      optional: ['quick_forge', 'luck_of_the_cave', 'powder_buff', 'daily_powder', 'old_school', 'seasoned_mineman', 'mining_speed_boost', 'metal_head', 'strong_arm', 'surveyor', 'warm_heart', 'no_stone_unturned', 'professional', 'mole', 'great_explorer', 'keep_it_cool'],
    },
  ],
  hotf: [
    // Перк открывается, только если соседняя клетка (слева, справа, сверху, снизу) уже взята (вики Hypixel SkyBlock,
    // Heart of the Forest). Поэтому в каждой сборке есть bridges — перки-«мостики» за 1 токен, через которые идёт путь
    // к нужным; сборка целиком связана от Sweep (проверяет тест). Токенов на HotF 8 с Center of the Forest 5 — 17 (вики Token of the Forest).
    {
      id: 'logs', title: 'Рубка деревьев',
      desc: 'Рубишь деревья ради брёвен и Whispers.',
      pros: ['Быстрее всего растут Foraging и HotF', 'Больше брёвен на продажу и Whispers на перки'],
      prosNoMarket: ['Быстрее всего растут Foraging и HotF', 'Больше брёвен и Whispers на перки'],
      cons: ['Почти ничего не даёт охоте и Starlyn'],
      // SkyKings (октябрь 2026): сначала Sweep и Foraging Fortune, затем Center of the Forest, затем Luck of the Forest
      // и 250 Gifts ради Tree Gifts; способность с HotF 6 — Homing Axe (форум, июль 2026).
      // Foraging Madness, Early Bird и Precision Cutting — плоские +Sweep/+Fortune за 1 токен.
      // Two-for-one — билеты Safari с Miria's Contest (вики), к рубке отношения не имеет.
      perks: ['sweep', 'foraging_fortune', 'hunters_luck', 'luck_of_the_forest', '250_gifts', 'center_of_the_forest', 'early_bird',
        'daily_wishes', 'precision_cutting', 'iron_lungs', 'foraging_madness', 'tree_whisperer', 'forest_fisher', 'homing_axe',
        'starlyn_supreme', 'speed_boost', 'efficient_forager'],
      bridges: ['hunters_luck', 'iron_lungs', 'forest_fisher', 'starlyn_supreme', 'speed_boost'],
      order: ['sweep', 'foraging_fortune', 'luck_of_the_forest', '250_gifts', 'early_bird', 'foraging_madness', 'precision_cutting',
        'center_of_the_forest', 'daily_wishes', 'homing_axe', 'efficient_forager', 'tree_whisperer'],
      optional: ['collector', 'axe_toss', 'lottery', 'forest_speed', 'essence_fortune'],
    },
    {
      id: 'hunting', title: 'Охота',
      desc: 'Охотишься и сражаешься на Galatea.',
      pros: ['Больше осколков (shards) с охоты', 'Сильнее в бою на Galatea', 'Whispers за Critter'],
      cons: ['Рубка медленнее'],
      perks: ['sweep', 'foraging_fortune', 'hunters_luck', 'luck_of_the_forest', 'damage_boost', 'deep_waters', '250_gifts', 'iron_lungs',
        'center_of_the_forest', 'daily_wishes', 'early_bird', 'galateas_might', 'free_trial', 'starlyn_supreme', 'strength_boost',
        'speed_boost', 'forest_fisher'],
      bridges: ['foraging_fortune', 'luck_of_the_forest', '250_gifts', 'daily_wishes', 'early_bird', 'starlyn_supreme', 'forest_fisher'],
      order: ['sweep', 'hunters_luck', 'galateas_might', 'center_of_the_forest', 'deep_waters', 'iron_lungs', 'damage_boost', 'strength_boost',
        'speed_boost', 'free_trial'],
      optional: ['collector', 'axe_toss', 'monster_hunter', 'forest_speed'],
    },
    {
      id: 'starlyn', title: 'Контесты Starlyn',
      desc: 'Набираешь очки в контестах Agatha и Miria.',
      pros: ['Выше места и награды в контестах', 'Больше билетов Safari с Miria\'s Contest'],
      cons: ['Узкая сборка: вне контестов слабее рубки'],
      perks: ['sweep', 'foraging_fortune', 'hunters_luck', '250_gifts', 'center_of_the_forest', 'starlyn_supreme', 'iron_lungs',
        'foraging_madness', 'daily_wishes', 'early_bird', 'precision_cutting', 'tree_whisperer', 'forest_fisher', 'homing_axe',
        'ricochet', 'timber', 'two_for_one'],
      bridges: ['hunters_luck', '250_gifts', 'iron_lungs', 'daily_wishes', 'tree_whisperer', 'forest_fisher'],
      order: ['sweep', 'foraging_fortune', 'center_of_the_forest', 'starlyn_supreme', 'foraging_madness', 'early_bird', 'precision_cutting',
        'homing_axe', 'ricochet', 'two_for_one', 'timber'],
      optional: ['luck_of_the_forest', 'speed_boost', 'efficient_forager', 'maniac_slicer'],
    },
  ],
};
