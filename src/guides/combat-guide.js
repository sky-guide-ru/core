// Гайд «Combat»: личный расчёт боя, роль и её снаряжение, где качать скилл и чем добирать статы.
// Личный слой — боевая сводка игрока (calc/power.js) и удар его лучшим оружием: меч и лук считаются одной формулой
// (вики Hypixel SkyBlock: Damage Calculation, Attack Speed, Combat). Вещи, этапы и опыт мобов — из справочника.
import { tx } from '../../i18n/msg.js';
import { num } from './combat/util.js';
import { combatBonus, meleeHitsPerSecond, expectedHit, meleeHit, enchantBonus } from '../calc/damage.js';
import { hitGain, powerBase } from '../calc/power.js';
import { itemStats, tuningPoints } from '../calc/stats.js';
import { plural } from './gathering-util.js';
import { TUNING_PER_POINT } from '../analysis/wealth-data.js';
import { card, STAGES, STAGE_RU, stageOf } from './catalog-kit.js';
import { itemAccess } from '../calc/item-access.js';
import { ROLE_ARMOR, KUUDRA_TIERS as KUUDRA_TIER_FACTS } from '../catalog/armor.js';
import { equipSection } from './equipment.js';
import { petLadder, RARITY_NAME } from './pets.js';

const pct = (v, d = 1) => `${String(+(v * 100).toFixed(d)).replace('.', ',')}%`;
const one = v => String(Math.round(v * 10) / 10).replace('.', ',');
const strip = v => String(v || '').replace(/§[0-9a-fk-or]/gi, '');

// Роли в бою. Классы Dungeons (Healer, Tank и т. д.) — в гайде Dungeons, здесь — как наносится урон
const ROLES = [
  { key: 'melee', name: 'Ближний бой', icon: 'LIVID_DAGGER',
    text: 'Меч и удары в упор. Самый простой путь: урон растёт от Strength и Crit Damage, скорость — от Attack Speed и Ferocity.',
    stats: 'Strength, Crit Damage, Crit Chance 100%, Attack Speed, Ferocity', good: 'Slayers, Dungeons (Berserk), обычные мобы' },
  { key: 'archer', name: 'Лучник', icon: 'JUJU_SHORTBOW',
    text: 'Лук и дистанция. Статы те же, что у ближнего боя. Шортбоу стреляет без натяжения и ускоряется от Attack Speed.',
    stats: 'Strength, Crit Damage, Crit Chance 100%, Attack Speed', good: 'Dungeons (Archer), драконы, Voidgloom Seraph' },
  { key: 'mage', name: 'Маг', icon: 'HYPERION',
    text: 'Способности оружия за ману. Strength и Crit Damage на них не действуют: урон растёт от Intelligence и Ability Damage.',
    stats: 'Intelligence, Ability Damage, запас маны', good: 'Dungeons (Mage), зачистка толпы' },
  { key: 'tank', name: 'Танк', icon: 'TANK_WITHER_CHESTPLATE',
    text: 'Живучесть вместо урона: держит удар и прикрывает команду. В одиночку нужен редко, в команде — на сложных этажах.',
    stats: 'Health, Defense, True Defense', good: 'Dungeons (Tank), Kuudra, Master Mode' },
];

// Оружие роли от первого до лучшего. Третий элемент — подпись, если этап из справочника не подходит.
// Луки — по вики (Tutorial:Archer Guide): шортбоу Dragon / Machine Gun → Mosquito → Juju → Terminator; Runaan's Bow — дешёвый старт
const WEAPONS = {
  melee: { path: [['UNDEAD_SWORD', 'Undead Sword'], ['ASPECT_OF_THE_END', 'Aspect of the End'], ['ASPECT_OF_THE_DRAGON', 'Aspect of the Dragons'], ['LIVID_DAGGER', 'Livid Dagger'], ['SHADOW_FURY', 'Shadow Fury'], ['GIANTS_SWORD', "Giant's Sword"], ['DARK_CLAYMORE', 'Dark Claymore']],
    hint: "Livid Dagger и Shadow Fury падают в Catacombs F5, Giant's Sword — F6, Dark Claymore — M7." },
  archer: { path: [['RUNAANS_BOW', "Runaan's Bow"], ['MACHINE_GUN_BOW', 'Machine Gun Shortbow'], ['DRAGON_SHORTBOW', 'Dragon Shortbow'], ['MOSQUITO_BOW', 'Mosquito Shortbow'], ['JUJU_SHORTBOW', 'Juju Shortbow'], ['TERMINATOR', 'Terminator']],
    hint: "Runaan's Bow — дешёвый старт. Machine Gun или Dragon Shortbow — первый шортбоу. Juju Shortbow открывает Enderman Slayer 5, Terminator — Enderman Slayer 7." },
  mage: { path: [['CRYPT_DREADLORD_SWORD', 'Dreadlord Sword'], ['FROZEN_SCYTHE', 'Frozen Scythe'], ['BAT_WAND', 'Spirit Sceptre'], ['MIDAS_STAFF', 'Midas Staff'], ['HYPERION', 'Hyperion']],
    hint: "Spirit Sceptre падает в Catacombs F4, Hyperion — крафт из Necron's Blade (Unrefined) и 8 L.A.S.R.'s Eye, нужен Catacombs F7." },
  tank: { path: [['ASPECT_OF_THE_END', 'Aspect of the End'], ['LIVID_DAGGER', 'Livid Dagger'], ['GIANTS_SWORD', "Giant's Sword"]],
    hint: 'Танку оружие нужно, чтобы держать внимание мобов: урон не главное.' },
};
// Броня вне Dungeons: только общие сеты (сеты Slayers — в гайдах Slayers, броня по классам — в гайде Dungeons).
// Третий элемент — требование на ношение. Сеты Kuudra растут тирами: показываем тир, который есть у игрока
const ARMOR_HINT = {
  melee: 'Crimson Armor: Dominus копится от ударов мечом. Тиры и звёзды сетов Kuudra — в гайде Kuudra.',
  archer: 'Terror Armor: Hydra Strike копится от попаданий стрелами. Тиры и звёзды сетов Kuudra — в гайде Kuudra.',
  mage: 'Aurora Armor усиливает способности за ману. Тиры и звёзды сетов Kuudra — в гайде Kuudra.',
  tank: 'Fervor Armor — живучесть, Hollow Armor — поддержка команды. Тиры и звёзды сетов Kuudra — в гайде Kuudra.',
};
const ARMOR = Object.fromEntries(Object.entries(ROLE_ARMOR).map(([k, path]) => [k, { path, hint: ARMOR_HINT[k] }]));
// Тиры Kuudra от старшего к младшему: [префикс без «_», имя]; у базового тира оба пусты (справочник, catalog/armor.js)
const KUUDRA_TIERS = [...KUUDRA_TIER_FACTS].reverse().map(t => t.prefix ? [t.prefix.slice(0, -1), t.name] : ['', '']);
// Пороги уровня Combat (вики Combat/Leveling Rewards): острова и ношение тиров брони Kuudra
const GATES = [[1, "Spider's Den"], [12, 'The End'], [22, 'Crimson Isle'], ...KUUDRA_TIER_FACTS.slice(1).map(t => [t.combat, `броня Kuudra: ${t.name}`])];
// Где качать Combat: обычные мобы зоны (без боссов, мини-боссов и мобов событий). Опыт за убийство — из справочника
const ZONES = [
  { key: 'hub', name: 'Hub: Graveyard и Ruins', need: 0, icon: 'ROTTEN_FLESH', mobs: ['OLD_WOLF', 'GOLDEN_GHOUL', 'CRYPT_GHOUL', 'WOLF', 'GRAVEYARD_ZOMBIE'], also: 'Revenant Horror и Sven Packmaster' },
  { key: 'spider', name: "Spider's Den", need: 1, icon: 'STRING', mobs: ['TOXIC_RAIN_SLIME', 'VORACIOUS_SPIDER', 'RAIN_SLIME', 'DASHER_SPIDER', 'WEAVER_SPIDER', 'SPLITTER_SPIDER'], also: 'Tarantula Broodfather и Bestiary у Bramass Beastslayer' },
  { key: 'end', name: 'The End', need: 12, icon: 'ENDER_PEARL', mobs: ['VOIDLING_EXTREMIST', 'VOIDLING_FANATIC', 'ZEALOT_BRUISER', 'ZEALOT', 'ENDERMAN', 'OBSIDIAN_DEFENDER'], also: 'Voidgloom Seraph, Summoning Eye с Zealot и драконы' },
  { key: 'crimson', name: 'Crimson Isle', need: 22, icon: 'BLAZE_ROD', mobs: ['FLARE', 'SMOLDERING_BLAZE', 'KADA_KNIGHT', 'MUSHROOM_BULL', 'MUTATED_BLAZE', 'MAGMA_CUBE', 'WITHER_SKELETON'], also: 'Inferno Demonlord, Kuudra и репутация фракции' },
  { key: 'mist', name: 'Dwarven Mines: The Mist', need: 0, icon: 'GHAST_TEAR', mobs: ['GHOST'], also: 'Sorrow и монеты с Ghost. Нужен сильный удар' },
];

// Чем поднимают боевые статы: связи с другими гайдами и разделами сайта
const SOURCES = [
  { key: 'reforge', name: 'Reforges', icon: 'REFORGE_ANVIL', text: 'Меняют статы вещи у Blacksmith или камнем у Anvil или The Hex. Оружию — на урон, броне — под роль. Аксессуары не перековывают: их статы задаёт Accessory Power.' },
  { key: 'ench', name: 'Enchanting', icon: 'ENCHANTED_BOOK', text: 'Sharpness, Critical, Giant Killer и чары против вида мобов (Smite, Bane of Arthropods, Ender Slayer) — множители удара.', link: { guide: 'enchanting', label: 'Гайд Enchanting' } },
  { key: 'acc', mine: /^Power |Tuning|ксессуар/i, name: 'Аксессуары и Accessory Power', icon: 'POWER_ARTIFACT', text: 'Каждый аксессуар добавляет Magical Power, а выбранный Power превращает её в статы. Главный источник Strength и Crit Damage в середине игры.', link: { href: '#/accessories', label: 'Раздел «Аксессуары»' } },
  { key: 'pet', mine: /итом/i, name: 'Питомцы', icon: 'ENDER_DRAGON;4', text: 'Боевой питомец даёт статы и перки. Уровень 100 и редкость Legendary сильно меняют урон.', link: { guide: 'taming', label: 'Гайд Taming' } },
  { key: 'slayer', mine: /^Slayers/i, name: 'Slayers', icon: 'BEHEADED_HORROR', text: 'Каждый уровень Slayer даёт постоянные статы и открывает оружие и броню.', link: { guide: 'slayer-zombie', label: 'Гайды Slayers' } },
  { key: 'best', mine: /Bestiary/i, name: 'Bestiary', icon: 'ROTTEN_FLESH', text: 'За убийства мобов растут этапы Bestiary: постоянное Health и бонусы против семейства мобов.', link: { guide: 'bestiary', label: 'Гайд Bestiary' } },
  { key: 'ess', mine: /Essence/i, name: 'Звёзды и Essence', icon: 'ESSENCE_WITHER', text: 'Звёзды за Essence усиливают вещи Dungeons и Kuudra, перки за Essence дают постоянные бонусы.', link: { guide: 'essence', label: 'Гайд Essence' } },
  { key: 'pot', name: 'Зелья', icon: 'GOD_POTION_2', text: 'God Potion и зелья Strength, Critical, Spirit на время добавляют статы. В расчётах сайта они не учтены.', link: { guide: 'alchemy', label: 'Гайд Alchemy' } },
];

const STAT_KEYS = { strength: 'Strength', crit_damage: 'Crit Damage', crit_chance: 'Crit Chance', health: 'Health', defense: 'Defense', intelligence: 'Intelligence', attack_speed: 'Attack Speed', ferocity: 'Ferocity', true_defense: 'True Defense' };

/** «Как считается удар» без личных чисел: гостю и игроку без оружия */
function formulaTiles({ lvl, guest, ehpNow }) {
  return [
    { key: 'f1', name: tx`1. Оружие и Strength`, text: '(5 + Damage оружия) × (1 + Strength ÷ 100). Поэтому оружие с большим Damage важнее всего остального. Лук считается так же, как меч.' },
    { key: 'f2', name: tx`2. Множители`, text: 'Уровень Combat (+4% за уровень до 50, дальше +1%), Sharpness, Smite и другие чары складываются в один множитель.',
      facts: guest ? [] : [[tx`Твой Combat ${lvl}`, tx`+${pct(combatBonus(lvl), 0)} к урону`]] },
    { key: 'f3', name: tx`3. Крит`, text: 'Крит умножает удар на (1 + Crit Damage ÷ 100) и срабатывает с шансом Crit Chance. Мечу хватает 100%, Terminator делит Crit Chance на 4.' },
    { key: 'f4', name: tx`4. Скорость`, text: 'Attack Speed сокращает паузу между ударами: мечу полезно до 82%, шортбоу — до 100%. Ferocity добавляет повторные удары.' },
    { key: 'f5', name: tx`Магия считается иначе`, text: 'Урон способности × (1 + Intelligence ÷ 100 × множитель способности) × (1 + Ability Damage ÷ 100). Strength, Crit Damage и Ferocity на неё не действуют.' },
    { key: 'f6', name: tx`Выживаемость`, text: 'EHP = Health × (1 + Defense ÷ 100). Против True Damage вместо Defense считается True Defense.',
      facts: !guest && ehpNow ? [[tx`Твой EHP`, num(ehpNow)]] : [] },
  ];
}

const ROLE_TITLE = { melee: () => tx`Роль: Ближний бой`, archer: () => tx`Роль: Лучник`, mage: () => tx`Роль: Маг` };
const PET_STAGE = { 1: 'старт', 2: 'середина', 3: 'Endgame' };

/**
 * Лучшее оружие игрока и удар им. Меч и лук считаются одной формулой (вики Damage Calculation); у оружия мага
 * урон задаёт способность, поэтому удар для него не считаем. Terminator делит Crit Chance на 4.
 * @returns {{ id, name, role, hit, avg, str, cd, ccRaw, ccEff }|null}
 */
export function mainWeapon(m, cat, world, combatLevel) {
  const inv = m?.inv || {};
  const pool = [...(inv.inventory || []), ...(inv.enderChest || []), ...Object.values(inv.backpacks || {}).flat()];
  const seen = new Set();
  const out = [];
  for (const it of pool) {
    const c = it?.id && card(cat, it.id);
    if (!c || c.kind !== 'weapon' || seen.has(it.uuid || it.id) || !itemAccess(it, m).ok) continue;
    seen.add(it.uuid || it.id);
    const st = itemStats(it.lore).world;
    const roles = c.labels?.role || [];
    const role = /\bBOW\b/.test(strip((it.lore || []).at(-1))) || (roles.includes('archer') && !roles.includes('melee')) ? 'archer' : roles.includes('mage') && !roles.includes('melee') ? 'mage' : 'melee';
    if (role !== 'mage' && !st.damage) continue;
    const str = (world?.strength || 0) + (st.strength || 0), cd = (world?.crit_damage || 0) + (st.crit_damage || 0);
    const ccRaw = (world?.crit_chance || 0) + (st.crit_chance || 0);
    const ccEff = it.id === 'TERMINATOR' ? ccRaw / 4 : ccRaw;
    const hit = role === 'mage' ? null : meleeHit({ weaponDamage: st.damage, strength: str, critDamage: cd, combatLevel, enchants: enchantBonus(it.enchants || {}, {}, role === 'archer' ? 'bow' : 'melee') });
    out.push({ item: it, damage: st.damage || 0, enchants: it.enchants || {}, id: it.id, name: strip(it.name), role, hit, avg: hit ? Math.round(expectedHit(hit, Math.min(100, ccEff))) : 0, str, cd, ccRaw, ccEff, stage: STAGES.indexOf(c.labels?.stage?.from) });
  }
  return out.sort((x, y) => y.stage - x.stage || y.avg - x.avg)[0] || null;
}

/** «Твой бой сейчас»: роль по оружию, удар, что добирать, Crit Chance, Attack Speed, живучесть, формула */
function nowTiles({ w, world, lvl, ehpNow }) {
  const asv = world.attack_speed || 0;
  const ehpTile = { key: 'ehp', name: tx`Живучесть`, value: num(ehpNow), text: 'EHP = Health × (1 + Defense ÷ 100). Против True Damage вместо Defense считается True Defense.',
    facts: [['Health', num(Math.round(world.health || 0))], ['Defense', num(Math.round(world.defense || 0))], ['True Defense', num(Math.round(world.true_defense || 0))]] };
  if (w.role === 'mage') {
    const int = world.intelligence || 0;
    return [
      { key: 'role', icon: w.id, name: ROLE_TITLE.mage(), chip: { text: tx`по твоему оружию`, tone: 'good' }, state: 'next',
        text: tx`Считаю по ${w.name}: это самое сильное оружие, которое у тебя есть. Урон мага задаёт способность оружия, поэтому удар здесь не считается.` },
      { key: 'int', name: 'Intelligence', value: num(Math.round(int)), text: 'Запас маны и урон способностей: чем больше Intelligence, тем сильнее каждая способность.', facts: [[tx`Мана`, num(Math.round(100 + int))]] },
      ehpTile,
      { key: 'formula', name: tx`Как это считается`, text: 'Урон способности × (1 + Intelligence ÷ 100 × множитель способности) × (1 + Ability Damage ÷ 100). Strength, Crit Damage и Ferocity на неё не действуют.' },
    ];
  }
  const base = { strength: w.str, crit_damage: w.cd, crit_chance: w.ccEff };
  const gs = hitGain(base, { strength: 10 }), gc = hitGain(base, { crit_damage: 10 });
  const term = w.id === 'TERMINATOR', bow = w.role === 'archer';
  const need = term ? 400 : 100;
  const shotTicks = Math.ceil(10 / (1 + Math.min(Math.max(asv, 0), 100) / 100));
  return [
    { key: 'role', icon: w.id, name: ROLE_TITLE[w.role](), chip: { text: tx`по твоему оружию`, tone: 'good' }, state: 'next',
      text: tx`Считаю по ${w.name}: это самое сильное оружие, которое у тебя есть.`, facts: [[tx`Обычный`, num(w.hit.normal)], [tx`Крит`, num(w.hit.crit)], [tx`В среднем`, num(w.avg)]] },
    { key: 'gain', name: tx`Что даст больше всего`, chip: { text: gs >= gc ? tx`добирай Strength` : tx`добирай Crit Damage`, tone: 'good' },
      text: 'Strength и Crit Damage перемножаются: выгоднее добирать тот стат, которого меньше.',
      facts: [[tx`+10 Strength`, tx`+${pct(gs)} к удару`], [tx`+10 Crit Damage`, tx`+${pct(gc)} к удару`], [tx`Сейчас`, tx`${num(Math.round(w.str))} Strength · ${num(Math.round(w.cd))} Crit Damage`]] },
    { key: 'cc', name: 'Crit Chance', value: `${num(Math.round(w.ccRaw))}%`, bar: Math.min(1, Math.max(0, w.ccRaw) / need),
      chip: w.ccRaw >= need ? { text: tx`хватает`, tone: 'good' } : { text: tx`добери до ${need}%`, tone: 'warn' },
      text: term ? 'Terminator делит Crit Chance на 4: каждый выстрел критует только при 400%.'
        : bow ? 'Этому луку хватает 100%. Terminator делит Crit Chance на 4: под него нужно 400%. Чара Overload тоже работает от Crit Chance сверх 100%.'
          : 'Мечу хватает 100%. Больше нужно только с чарой Overload.',
      facts: bow && !term ? [[tx`С Terminator было бы`, `${num(Math.round(w.ccRaw / 4))}%`]] : [] },
    bow
      ? { key: 'as', name: 'Attack Speed', value: `${num(Math.round(asv))}%`, bar: Math.min(1, Math.max(0, asv) / 100), ...(asv >= 100 ? { chip: { text: tx`максимум`, tone: 'good' } } : {}),
        text: 'Шортбоу стреляет чаще с каждым процентом, до 100%. Обычному луку Attack Speed не помогает.', facts: [[tx`Выстрелов шортбоу в секунду`, one(20 / shotTicks)], [tx`При 100%`, '4']] }
      : { key: 'as', name: 'Attack Speed', value: `${num(Math.round(asv))}%`, bar: Math.min(1, Math.max(0, asv) / 82), ...(asv >= 82 ? { chip: { text: tx`максимум`, tone: 'good' } } : {}),
        text: 'Мечу полезно до 82%: дальше число ударов не растёт. 100% нужно только шортбоу. Ferocity добавляет повторные удары.',
        facts: [[tx`Ударов в секунду`, one(meleeHitsPerSecond(asv))], ['Ferocity', num(Math.round(world.ferocity || 0))]] },
    ehpTile,
    { key: 'formula', name: tx`Как это считается`, text: '(5 + Damage оружия) × (1 + Strength ÷ 100) × (1 + Crit Damage ÷ 100) × (1 + бонусы ÷ 100). Лук считается так же, как меч.',
      facts: [[tx`Бонус Combat ${lvl}`, tx`+${pct(combatBonus(lvl), 0)}`], [tx`Туда же идут`, 'Sharpness, Power, Smite']] },
  ];
}

export default {
  id: 'combat', title: 'Combat: статы, урон и снаряжение', icon: 'DIAMOND_SWORD', group: 'combat',
  build(m, ctx) {
    const guest = !!m?.guest;
    const cat = ctx.catalog;
    const power = guest ? null : ctx.adv?.power || null;
    const world = power?.world || (power ? powerBase(power) : null);
    const lvl = m?.skills?.combat?.level || 0, maxLvl = m?.skills?.combat?.maxLevel || 60;
    const ehpNow = power ? power.ehp?.world?.normal || power.combat?.ehp?.world?.normal || 0 : 0;
    const w = !guest && cat && world ? mainWeapon(m, cat, world, lvl) : null;
    const myRole = w?.role || null;

    // Что подтянуть: считаем по лучшему оружию игрока
    const next = [];
    if (w?.hit) {
      const need = w.id === 'TERMINATOR' ? 400 : 100;
      if (w.ccRaw < need) {
        // Чем добрать: свободные Tuning Points (0,2 Crit Chance за очко) — бесплатно и за минуту
        const free = Math.max(0, tuningPoints(m) - Object.values(m?.tuning?.slot_0 || {}).reduce((x, v) => x + (typeof v === 'number' ? v : 0), 0));
        const pts = Math.ceil((need - w.ccRaw) / TUNING_PER_POINT.critical_chance);
        const tun = free >= pts ? tx`Быстрее всего — ${pts} ${plural(pts, 'очко', 'очка', 'очков')} Tuning Points в Crit Chance (по 0,2% за очко, свободно ~${free}): Accessory Bag → Accessory Bag Thaumaturgy → Stats Tuning.` : '';
        next.push({ priority: 80, title: tx`Добери Crit Chance до ${need}%: сейчас ${Math.round(w.ccRaw)}%`,
          why: [need === 400 ? tx`Terminator делит Crit Chance на 4. Без крита выстрел слабее в ${one(w.hit.crit / Math.max(1, w.hit.normal))} раза.`
            : tx`Без крита удар слабее в ${one(w.hit.crit / Math.max(1, w.hit.normal))} раза.`, tun].filter(Boolean).join(' ') });
      }
      const base = { strength: w.str, crit_damage: w.cd, crit_chance: w.ccEff };
      const gs = hitGain(base, { strength: 10 }), gc = hitGain(base, { crit_damage: 10 });
      if (gs > 0 && gc > 0 && Math.max(gs, gc) / Math.min(gs, gc) >= 1.3) {
        next.push({ priority: 60, title: gs > gc ? tx`Сейчас выгоднее добирать Strength` : tx`Сейчас выгоднее добирать Crit Damage`,
          why: tx`+10 Strength дают +${pct(gs)} к удару, +10 Crit Damage — +${pct(gc)}. Удар растёт быстрее всего, когда эти статы примерно равны.` });
      }
    } else if (!guest && cat && !w) {
      next.push({ priority: 70, title: tx`Возьми меч: боевого оружия у тебя не нашлось`, why: tx`Удар считается от Damage оружия. Первая цель — Undead Sword или Aspect of the End, дальше — по блоку «Роль и снаряжение».` });
    }

    const sections = [];
    // 1. В цифрах: уровень, удар лучшим оружием, EHP и ближайший порог Combat
    const gate = GATES.find(([l]) => l > lvl);
    sections.push({ kind: 'text', title: 'Combat в цифрах', text: [], view: {
      type: 'stats', label: tx`Combat`, level: { value: lvl, max: maxLvl, progress: m?.skills?.combat?.progress || 0 },
      facts: guest ? [] : [[tx`Бонус уровня к урону`, tx`+${pct(combatBonus(lvl), 0)}`], [tx`Crit Chance за уровни`, `+${one(lvl * 0.5)}%`]], rods: [],
      tiles: guest ? [] : [
        ...(w?.hit ? [{ key: 'hit', icon: w.id, label: w.role === 'archer' ? tx`средний выстрел` : tx`средний удар`, text: tx`~${num(w.avg)}`, sub: w.name }] : []),
        ...(ehpNow ? [{ key: 'ehp', label: tx`EHP`, text: num(ehpNow), sub: tx`Health × (1 + Defense ÷ 100)` }] : []),
        gate ? { key: 'gate', label: tx`ближайший порог`, text: tx`Combat ${gate[0]}`, sub: tx`откроет: ${gate[1]}` }
          : { key: 'gate', label: tx`пороги Combat`, text: tx`все открыты`, sub: tx`острова и тиры брони Kuudra` },
      ],
    } });

    // 2. Твой бой сейчас; гостю и игроку без оружия — формула без чисел
    if (w && world) {
      sections.push({ kind: 'text', news: 'combat-formula', title: 'Твой бой сейчас', text: [],
        view: { type: 'tiles', items: nowTiles({ w, world, lvl, ehpNow }), note: 'По тому, что надето сейчас. Без зелий, стрел и сетовых бонусов брони: Hydra Strike у Terror и Dominus у Crimson в расчёт не входят.' } });
    } else {
      sections.push({ kind: 'text', news: 'combat-formula', title: 'Как считается удар', text: [],
        view: { type: 'tiles', items: formulaTiles({ lvl, guest, ehpNow }), note: guest ? 'С выбранным игроком здесь расчёт по его оружию: удар, Crit Chance и что добирать.' : 'Удар оружием собирается в четыре шага. Магия и живучесть считаются отдельно.' } });
    }

    if (cat) {
      // 3. Роль → снаряжение роли: оружие, броня вне Dungeons, питомцы
      const kuudra = id => (guest ? null : KUUDRA_TIERS.find(([t]) => ctx.has(t ? `${t}_${id}` : id)) || null);
      const petName = type => String(ctx.name(`${type};4`) || type).replace(/^\[Lvl \{LVL\}\] /, '');
      const options = ROLES.map(r => r.key).sort((x, y) => (y === myRole) - (x === myRole)).map(key => {
        const r = ROLES.find(x => x.key === key);
        const pets = petLadder(ctx, 'combat', { cls: key }).rows;
        const items = [
          { key: 'w', name: tx`Оружие`, hint: WEAPONS[key].hint, path: WEAPONS[key].path.map(([id, name]) => ({ id, name, tag: STAGE_RU[stageOf(cat, id)] || '', own: (!guest && ctx.has(id)) || undefined })) },
          { key: 'a', name: tx`Броня вне Dungeons`, hint: ARMOR[key].hint, path: ARMOR[key].path.map(([id, name, req]) => { const t = kuudra(id); return { id, name: t?.[1] ? `${t[1]} ${name}` : name, tag: req, own: !!t || undefined }; }) },
          { key: 'p', name: tx`Питомцы`, hint: 'Как прокачать питомца и какой предмет ему дать — в гайде Taming.',
            path: pets.map(x => ({ id: `${x.type};${x.tier}`, name: `${petName(x.type)} (${RARITY_NAME[x.tier]})`, tag: PET_STAGE[x.stage] || '', own: (!guest && x.has) || undefined })) },
        ];
        return { key, icon: r.icon, label: r.name, ...(key === myRole ? { sub: tx`твоя` } : {}),
          view: { type: 'tiles', size: 'sm', items, note: tx`${r.text} Главные статы: ${r.stats}. Где сильна: ${r.good}.` } };
      });
      sections.push({ kind: 'text', news: 'combat-role', title: 'Роль и снаряжение', text: [], view: { type: 'switch', label: tx`Роль:`, options } });
      const eq = equipSection(ctx, 'combat', { title: 'Equipment для боя' });
      if (eq) sections.push(eq);

      // 4. Где качать Combat: зоны в порядке порогов уровня
      const mobs = new Map((Array.isArray(cat.nodes) ? cat.nodes : Object.values(cat.nodes || {})).filter(n => n.kind === 'mob').map(n => [n.id, n]));
      const zones = ZONES.map(z => {
        const list = z.mobs.map(id => mobs.get(`mob:${id}_MONSTER`)).filter(x => x?.combatXp > 0).sort((x, y) => y.combatXp - x.combatXp).slice(0, 4);
        const closed = !guest && lvl < z.need;
        return { key: z.key, icon: z.icon, name: z.name, text: tx`Заодно: ${z.also}.`,
          chip: z.need ? { text: closed ? tx`нужен Combat ${z.need}` : tx`Combat ${z.need}`, tone: closed ? 'warn' : 'good' } : { text: tx`открыто сразу`, tone: 'good' },
          ...(closed ? { state: 'off' } : {}),
          facts: list.map(x => [tx`${x.name} · ур. ${x.level}`, tx`${num(x.combatXp)} опыта`]) };
      }).filter(z => z.facts.length);
      if (zones.length) sections.push({ kind: 'text', news: 'combat-zones', title: 'Где качать Combat', text: [],
        view: { type: 'tiles', items: zones, note: 'Опыт Combat за одно убийство, без Combat Wisdom. Зоны идут в порядке, в котором их открывает уровень Combat.' } });
    }

    // 5. Чем добрать статы: сколько каждый источник даёт игроку сейчас
    const src = power?.sources || [];
    const given = re => {
      const o = {};
      for (const x of src) if (re.test(x.label)) for (const [k, v] of Object.entries(x.stats || {})) o[k] = (o[k] || 0) + v;
      return Object.keys(STAT_KEYS).filter(k => Math.abs(o[k] || 0) >= 1).sort((x, y) => Math.abs(o[y]) - Math.abs(o[x])).slice(0, 3).map(k => [STAT_KEYS[k], `${o[k] > 0 ? '+' : '−'}${num(Math.round(Math.abs(o[k])))}`]);
    };
    sections.push({ kind: 'text', title: 'Чем добрать статы', text: [],
      view: { type: 'tiles', items: SOURCES.map(x => { const f = x.mine ? given(x.mine) : []; const { mine, ...t } = x; return f.length ? { ...t, facts: f, chip: { text: tx`у тебя`, tone: 'good' } } : t; }),
        note: src.length ? 'Цифры — сколько источник даёт тебе сейчас. Разбор по вещам — в разделе «Снаряжение».' : 'Статы складываются из многих мест. У каждого источника свой гайд или раздел.' } });

    // 6. Куда дальше: соседние боевые ветки
    const sl = k => m?.slayers?.[k]?.level || 0;
    const cata = m?.dungeons?.catacombs?.level;
    const need = n => (!guest && lvl < n ? { chip: { text: tx`нужен Combat ${n}`, tone: 'warn' } } : {});
    sections.push({ kind: 'text', title: 'Куда дальше', text: [], view: { type: 'tiles', size: 'sm', items: [
      { key: 'sl', icon: 'BEHEADED_HORROR', name: 'Slayers', text: 'Постоянные статы за уровни, оружие и броня под боссов.', link: { guide: 'slayer-zombie', label: 'Гайды Slayers' },
        facts: guest ? [] : [[tx`Твои уровни`, ['zombie', 'spider', 'wolf', 'enderman', 'blaze'].map(sl).join(' / ')]] },
      { key: 'dg', icon: 'WITHER_CATALYST', name: 'Dungeons', text: 'Броня по классам, лучшие мечи и основной боевой заработок.', link: { guide: 'dungeons', label: 'Гайд Dungeons' },
        facts: guest || cata == null ? [] : [['Catacombs', String(cata)]] },
      { key: 'ku', icon: 'KUUDRA_TEETH', name: 'Kuudra', text: 'Пять сетов брони открытого мира, их тиры и звёзды.', link: { guide: 'kuudra', label: 'Гайд Kuudra' }, ...need(22) },
      { key: 'dr', icon: 'DRAGON_EGG', name: 'Драконы', text: 'Summoning Eye, броня драконов и питомец Ender Dragon.', link: { guide: 'dragons', label: 'Гайд по драконам' }, ...need(12) },
      { key: 'be', icon: 'ROTTEN_FLESH', name: 'Bestiary', text: 'Постоянное Health и бонусы против семейств мобов.', link: { guide: 'bestiary', label: 'Гайд Bestiary' } },
    ] } });

    return {
      status: lvl >= maxLvl ? 'done' : lvl > 0 ? 'progress' : 'start',
      level: { label: 'Combat', value: lvl, max: maxLvl },
      summary: guest ? '' : w?.hit ? (w.role === 'archer' ? tx`Combat ${lvl}: лучник, средний выстрел ~${num(w.avg)}, EHP ${num(ehpNow)}.` : tx`Combat ${lvl}: ближний бой, средний удар ~${num(w.avg)}, EHP ${num(ehpNow)}.`) : w ? tx`Combat ${lvl}: маг, EHP ${num(ehpNow)}.` : tx`Combat ${lvl}: боевое оружие не найдено.`,
      next, sections,
    };
  },
};
