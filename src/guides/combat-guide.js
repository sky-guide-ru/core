// Гайд «Combat»: статы, как считается удар, роли и путь оружия и брони через всю игру.
// Личный слой — боевая сводка игрока (calc/power.js: статы боевого набора, удар, EHP); вещи и этапы — из справочника.
// Формулы — calc/damage.js (вики Hypixel SkyBlock: Damage Calculation, Attack Speed, Ferocity, Effective Health).
import { tx } from '../../i18n/msg.js';
import { num } from './combat/util.js';
import { KUUDRA_SETS } from './combat/data.js';
import { combatBonus, meleeHitsPerSecond, expectedHit } from '../calc/damage.js';
import { hitGain, powerBase } from '../calc/power.js';
import { card, chainsView, setOwned, stagesView, STAGES } from './catalog-kit.js';

const pct = (v, d = 1) => `${String(+(v * 100).toFixed(d)).replace('.', ',')}%`;
const one = v => String(Math.round(v * 10) / 10).replace('.', ',');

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

// Путь оружия по ролям: что обычно берут от начала игры до Endgame. Этап — из справочника
const WEAPON_PATH = [
  { name: 'Ближний бой', path: [['UNDEAD_SWORD', 'Undead Sword'], ['ASPECT_OF_THE_END', 'Aspect of the End'], ['ASPECT_OF_THE_DRAGON', 'Aspect of the Dragons'], ['LIVID_DAGGER', 'Livid Dagger'], ['SHADOW_FURY', 'Shadow Fury'], ['GIANTS_SWORD', "Giant's Sword"], ['DARK_CLAYMORE', 'Dark Claymore']],
    hint: 'Livid Dagger и Shadow Fury падают в Catacombs F5, Giant\'s Sword — F6, Dark Claymore — M7.' },
  { name: 'Лук', path: [['HURRICANE_BOW', 'Hurricane Bow'], ['RUNAANS_BOW', "Runaan's Bow"], ['JUJU_SHORTBOW', 'Juju Shortbow'], ['TERMINATOR', 'Terminator']],
    hint: 'Juju Shortbow открывает Enderman Slayer 5, Terminator — Enderman Slayer 7.' },
  { name: 'Магия', path: [['CRYPT_DREADLORD_SWORD', 'Dreadlord Sword'], ['FROZEN_SCYTHE', 'Frozen Scythe'], ['BAT_WAND', 'Spirit Sceptre'], ['MIDAS_STAFF', 'Midas Staff'], ['HYPERION', 'Hyperion']],
    hint: "Spirit Sceptre падает в Catacombs F4, Hyperion собирают из Necron's Handle и L.A.S.R.'s Eye с Catacombs F7." },
];
// Путь брони по ролям (вики: Tutorial:Berserk / Archer / Mage / Tank Guide, страницы сетов Kuudra). Лучник и ближний бой — разные пути:
// Dominus у Crimson копится от ударов мечом, Hydra Strike у Terror — от попаданий стрелами. Подпись ступени — где сет носят
// Броня для Catacombs по классам (вики: Tutorial:Archer/Berserk/Mage/Tank/Healer Guide). Этаж — откуда падает сет (справочник)
const DUNGEON_ARMOR = [
  { key: 'berserk', name: 'Berserk', path: [['STRONG_DRAGON_CHESTPLATE', 'Strong Dragon Armor', 'первые этажи'], ['SHADOW_ASSASSIN_CHESTPLATE', 'Shadow Assassin Armor', 'с F5'], ['POWER_WITHER_CHESTPLATE', "Necron's Armor", 'с F7']],
    hint: "Necron's Armor — Strength и Crit Damage для меча. Superior Dragon Armor дорогая и уступает Shadow Assassin Armor." },
  { key: 'archer', name: 'Archer', path: [['UNSTABLE_DRAGON_CHESTPLATE', 'Unstable Dragon Armor', 'первые этажи'], ['SHADOW_ASSASSIN_CHESTPLATE', 'Shadow Assassin Armor', 'с F5'], ['POWER_WITHER_CHESTPLATE', "Necron's Armor", 'с F7']],
    hint: "К трём частям Necron's Armor лучники берут Maxor's Boots ради Speed. Strong и Superior Dragon Armor лучнику не нужны." },
  { key: 'mage', name: 'Mage', path: [['WISE_DRAGON_CHESTPLATE', 'Wise Dragon Armor', 'первые этажи'], ['NECROMANCER_LORD_CHESTPLATE', 'Necromancer Lord Armor', 'с F6'], ['WISE_WITHER_CHESTPLATE', "Storm's Armor", 'с F7']],
    hint: "Вместо шлема Storm's маги носят Wither Goggles." },
  { key: 'tank', name: 'Tank', path: [['OLD_DRAGON_CHESTPLATE', 'Old Dragon Armor', 'первые этажи'], ['NECROMANCER_LORD_CHESTPLATE', 'Necromancer Lord Armor', 'с F6'], ['TANK_WITHER_CHESTPLATE', "Goldor's Armor", 'с F7']],
    hint: 'Шлем танка — Reaper Mask.' },
  { key: 'healer', name: 'Healer', path: [['MENDER_FEDORA', 'Mender Fedora', 'шлем'], ['SHADOW_ASSASSIN_CHESTPLATE', 'Shadow Assassin Armor', 'с F5'], ['POWER_WITHER_CHESTPLATE', "Necron's Armor", 'с F7']],
    hint: 'Лекарь носит броню на урон, а лечение усиливает шлемом Mender.' },
];
// Броня вне Dungeons: старт → сет Dungeons (работает везде, но без буста Catacombs) → сет Kuudra своей роли, который растят по тирам
const OPEN_ARMOR = [
  { key: 'start', name: 'Общий старт', path: [['HARDENED_DIAMOND_CHESTPLATE', 'Hardened Diamond Armor', 'старт'], ['UNSTABLE_DRAGON_CHESTPLATE', 'Unstable Dragon Armor', 'дальше']],
    hint: 'Unstable Dragon Armor — дешёвый сет на Crit Chance и Crit Damage: подходит и мечу, и луку.' },
  { key: 'melee', name: 'Ближний бой', kuudra: 'CRIMSON', path: [['STRONG_DRAGON_CHESTPLATE', 'Strong Dragon Armor', 'старт'], ['SHADOW_ASSASSIN_CHESTPLATE', 'Shadow Assassin Armor', 'дальше'], ['POWER_WITHER_CHESTPLATE', "Necron's Armor", 'до Kuudra'], ['CRIMSON_CHESTPLATE', 'Crimson Armor', 'Kuudra']],
    hint: 'Crimson Armor копит стаки Dominus за удары мечом.' },
  { key: 'archer', name: 'Лучник', kuudra: 'TERROR', path: [['SKELETON_SOLDIER_CHESTPLATE', 'Skeleton Soldier Armor', 'старт'], ['SHADOW_ASSASSIN_CHESTPLATE', 'Shadow Assassin Armor', 'дальше'], ['POWER_WITHER_CHESTPLATE', "Necron's Armor", 'до Kuudra'], ['TERROR_CHESTPLATE', 'Terror Armor', 'Kuudra']],
    hint: 'Terror Armor копит стаки Hydra Strike за попадания стрелами.' },
  { key: 'mage', name: 'Маг', kuudra: 'AURORA', path: [['WISE_DRAGON_CHESTPLATE', 'Wise Dragon Armor', 'старт'], ['NECROMANCER_LORD_CHESTPLATE', 'Necromancer Lord Armor', 'дальше'], ['WISE_WITHER_CHESTPLATE', "Storm's Armor", 'до Kuudra'], ['AURORA_CHESTPLATE', 'Aurora Armor', 'Kuudra']],
    hint: 'Aurora Armor копит стаки Arcane Energy за урон способностями.' },
  { key: 'tank', name: 'Танк', kuudra: 'FERVOR', path: [['OLD_DRAGON_CHESTPLATE', 'Old Dragon Armor', 'старт'], ['NECROMANCER_LORD_CHESTPLATE', 'Necromancer Lord Armor', 'дальше'], ['TANK_WITHER_CHESTPLATE', "Goldor's Armor", 'до Kuudra'], ['FERVOR_CHESTPLATE', 'Fervor Armor', 'Kuudra']],
    hint: 'Fervor Armor стягивает мобов на себя и бьёт Ground Pound от запаса EHP.' },
  { key: 'support', name: 'Поддержка', kuudra: 'HOLLOW', path: [['HOLLOW_CHESTPLATE', 'Hollow Armor', 'Kuudra']],
    hint: 'Hollow Armor даёт Mending и копит стаки Spirit от атак игроков рядом.' },
];
/** Цепочки брони с отметкой роли, чей сет сейчас надет. Общие сеты (Shadow Assassin, Necron) относим к роли по оружию */
function armorChains(ctx, myRoles, chains) {
  if (ctx?.m?.guest) return chains;
  const worn = chains.map(t => t.path.reduce((best, [id], n) => ((setOwned(ctx, id)?.worn || 0) >= 2 ? n : best), -1));
  const top = Math.max(...worn);
  if (top < 0) return chains;
  let mine = chains.map((t, i) => i).filter(i => worn[i] === top);
  if (mine.length > 1 && mine.some(i => myRoles.has(ROLE_OF[chains[i].key] || chains[i].key))) mine = mine.filter(i => myRoles.has(ROLE_OF[chains[i].key] || chains[i].key));
  return chains.map((t, i) => (mine.includes(i) ? { ...t, chip: { text: tx`твоя броня`, tone: 'good' }, state: 'next' } : t));
}
const ROLE_OF = { berserk: 'melee' };

// Сеты Kuudra по тирам: чем меряем сет и с каким сетом Dungeons сравниваем (числа — сумма четырёх частей из справочника, без звёзд)
const KUUDRA_TIERS = [['', 'Basic'], ['HOT_', 'Hot'], ['BURNING_', 'Burning'], ['FIERY_', 'Fiery'], ['INFERNAL_', 'Infernal']];
const KUUDRA_VS = {
  CRIMSON: { name: 'Crimson Armor', stats: ['strength', 'critical_damage'], unit: 'Strength + Crit Damage', rival: 'POWER_WITHER', rivalName: "Necron's Armor" },
  TERROR: { name: 'Terror Armor', stats: ['critical_damage'], unit: 'Crit Damage', note: 'Crit Damage. Strength у сета нет: урон стрел поднимают стаки Hydra Strike.' },
  AURORA: { name: 'Aurora Armor', stats: ['intelligence'], unit: 'Intelligence', rival: 'WISE_WITHER', rivalName: "Storm's Armor" },
  FERVOR: { name: 'Fervor Armor', stats: ['health', 'defense'], unit: 'Health / Defense', each: true, rival: 'TANK_WITHER', rivalName: "Goldor's Armor" },
  HOLLOW: { name: 'Hollow Armor', stats: ['intelligence', 'mending'], unit: 'Intelligence / Mending', each: true, note: 'Intelligence / Mending. У сетов Dungeons нет Mending: это отдельная роль лекаря.' },
};
const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
const setSum = (cat, base, keys) => keys.map(k => Math.round(SLOTS.reduce((a, sl) => a + (card(cat, `${base}_${sl}`)?.stats?.[k] || 0), 0)));
/** С какого тира сет Kuudra обгоняет сет Dungeons своей роли: индекс тира или −1 */
export function kuudraOvertakes(cat, base) {
  const v = KUUDRA_VS[base];
  if (!v?.rival) return -1;
  const r = setSum(cat, v.rival, v.stats);
  const total = a => a.reduce((x, y) => x + y, 0);
  return KUUDRA_TIERS.findIndex(([p]) => { const k = setSum(cat, p + base, v.stats); return v.each ? k.every((x, i) => x > r[i]) : total(k) > total(r); });
}
function kuudraTierTiles(ctx, roleRu) {
  const cat = ctx.catalog, guest = !!ctx?.m?.guest;
  return Object.entries(KUUDRA_VS).filter(([base]) => card(cat, `${base}_CHESTPLATE`)).map(([base, v]) => {
    const own = guest ? null : setOwned(ctx, `${base}_CHESTPLATE`);
    const mine = own?.pieces ? KUUDRA_TIERS.findIndex(t => t[1] === (own.tier || 'Basic')) : -1;
    const over = kuudraOvertakes(cat, base);
    const fmt = a => (v.each ? a.map(num).join(' / ') : num(a.reduce((x, y) => x + y, 0)));
    const hint = v.rival
      ? (over >= 0 ? tx`${v.unit}. У ${v.rivalName} — ${fmt(setSum(cat, v.rival, v.stats))}: сет обгоняет его с тира ${KUUDRA_TIERS[over][1]}.` : tx`${v.unit}. У ${v.rivalName} — ${fmt(setSum(cat, v.rival, v.stats))}.`)
      : v.note;
    return { key: base.toLowerCase(), name: `${v.name} · ${roleRu[base] || ''}`, hint,
      ...(mine >= 0 ? { chip: { text: own.worn ? tx`твой сет: ${KUUDRA_TIERS[mine][1]}, надето ${own.worn}/${own.total}` : tx`твой сет: ${KUUDRA_TIERS[mine][1]}`, tone: 'good' }, state: 'next' } : {}),
      path: KUUDRA_TIERS.map(([p, tier], n) => ({ id: `${p}${base}_CHESTPLATE`, name: tier, tag: fmt(setSum(cat, p + base, v.stats)), own: (mine >= n) || undefined })) };
  });
}

// Чем поднимают боевые статы: связи с другими гайдами и разделами сайта
const SOURCES = [
  { key: 'reforge', name: 'Reforges', icon: 'REFORGE_ANVIL', text: 'Меняют статы вещи у Blacksmith или камнем в Reforge Anvil. Оружию — на урон, броне — под роль. Аксессуары не перековывают: их статы задаёт Accessory Power.' },
  { key: 'ench', name: 'Enchanting', icon: 'ENCHANTED_BOOK', text: 'Sharpness, Critical, Giant Killer и чары против вида мобов (Smite, Bane of Arthropods, Ender Slayer) — множители удара.', link: { guide: 'enchanting', label: 'Гайд Enchanting' } },
  { key: 'acc', name: 'Аксессуары и Accessory Power', icon: 'POWER_ARTIFACT', text: 'Каждый аксессуар добавляет Magical Power, а выбранный Power превращает её в статы. Главный источник Strength и Crit Damage в середине игры.', link: { href: '#/accessories', label: 'Раздел «Аксессуары»' } },
  { key: 'pet', name: 'Питомцы', icon: 'ENDER_DRAGON;4', text: 'Боевой питомец даёт статы и перки. Уровень 100 и редкость Legendary сильно меняют урон.', link: { guide: 'taming', label: 'Гайд Taming' } },
  { key: 'slayer', name: 'Slayers', icon: 'BEHEADED_HORROR', text: 'Каждый уровень Slayer даёт постоянные статы и открывает оружие и броню.', link: { guide: 'slayer-zombie', label: 'Гайды Slayers' } },
  { key: 'best', name: 'Bestiary', icon: 'ROTTEN_FLESH', text: 'За убийства мобов растут этапы Bestiary: постоянное Health и бонусы против семейства мобов.', link: { guide: 'bestiary', label: 'Гайд Bestiary' } },
  { key: 'ess', name: 'Звёзды и Essence', icon: 'ESSENCE_WITHER', text: 'Звёзды за Essence усиливают вещи Dungeons и Kuudra, перки за Essence дают постоянные бонусы.', link: { guide: 'essence', label: 'Гайд Essence' } },
  { key: 'pot', name: 'Зелья', icon: 'GOD_POTION_2', text: 'God Potion и зелья Strength, Critical, Spirit на время добавляют статы. В расчётах сайта они не учтены.', link: { guide: 'alchemy', label: 'Гайд Alchemy' } },
];

const STAT_KEYS = { strength: 'Strength', crit_damage: 'Crit Damage', crit_chance: 'Crit Chance', health: 'Health', defense: 'Defense', intelligence: 'Intelligence', attack_speed: 'Attack Speed', ferocity: 'Ferocity', true_defense: 'True Defense' };

/** Карточки статов: значение у игрока, что стат делает и что даст прибавка */
function statTiles(S, { ehpNow, guest }) {
  const v = k => (guest || !S ? null : S[k] || 0);
  const gain = d => (guest || !S ? null : hitGain(S, d));
  const g = (label, d) => { const x = gain(d); return x != null && x > 0.0005 ? [[label, tx`+${pct(x)} к среднему удару`]] : []; };
  const cc = v('crit_chance'), as = v('attack_speed'), def = v('defense');
  const val = (k, suffix = '') => (v(k) == null ? undefined : `${num(Math.round(v(k)))}${suffix}`);
  return [
    { key: 'strength', name: 'Strength', value: val('strength'), text: 'Усиливает удар оружием: +1% урона за каждую единицу.', facts: g(tx`+10 Strength`, { strength: 10 }) },
    { key: 'cd', name: 'Crit Damage', value: val('crit_damage'), text: 'Насколько крит сильнее обычного удара: 100 Crit Damage удваивают его.', facts: g(tx`+10 Crit Damage`, { crit_damage: 10 }) },
    { key: 'cc', name: 'Crit Chance', value: val('crit_chance', '%'), ...(cc != null ? { bar: cc / 100, chip: cc >= 100 ? { text: tx`максимум`, tone: 'good' } : { text: tx`добери до 100%`, tone: 'warn' } } : {}),
      text: 'Шанс крита. Выше 100% ничего не даёт.', facts: cc != null && cc < 100 ? g(tx`+5 Crit Chance`, { crit_chance: 5 }) : [] },
    { key: 'as', name: 'Attack Speed', value: val('attack_speed', '%'), ...(as != null ? { bar: as / 100 } : {}),
      text: 'Сокращает паузу между ударами ближнего боя. Максимум 100%: вдвое больше ударов.', facts: as != null ? [[tx`Ударов в секунду`, one(meleeHitsPerSecond(as))]] : [] },
    { key: 'fer', name: 'Ferocity', value: val('ferocity'), text: 'Шанс ударить ещё раз тем же ударом: 100 Ferocity — два удара вместо одного. На магию не действует.' },
    { key: 'hp', name: 'Health', value: val('health'), text: 'Запас здоровья. Вместе с Defense даёт эффективное здоровье (EHP).', facts: ehpNow ? [[tx`Твой EHP`, num(ehpNow)]] : [] },
    { key: 'def', name: 'Defense', value: val('defense'), text: 'Снижает обычный урон. Каждые 100 Defense добавляют к EHP ещё одно твоё Health.', facts: def != null ? [[tx`Снижает урон на`, pct(def / (def + 100), 0)]] : [] },
    { key: 'int', name: 'Intelligence', value: val('intelligence'), text: 'Запас маны и урон способностей оружия мага.', facts: v('intelligence') != null ? [[tx`Мана`, num(Math.round(100 + v('intelligence')))]] : [] },
    { key: 'td', name: 'True Defense', value: val('true_defense'), text: 'Защита от True Damage, который обычный Defense не снижает: Sven Packmaster, Inferno Demonlord.' },
  ];
}

/** «Как считается удар»: шаги формулы с числами игрока */
function formulaTiles({ lvl, hit, cc, as, fer, ehpNow, weaponName, guest }) {
  const mine = !guest && hit;
  return [
    { key: 'f1', name: tx`1. Оружие и Strength`, text: '(5 + Damage оружия) × (1 + Strength ÷ 100). Поэтому меч с большим Damage важнее всего остального.',
      facts: mine && weaponName ? [[tx`Твоё оружие`, weaponName]] : [] },
    { key: 'f2', name: tx`2. Множители`, text: 'Уровень Combat (+4% за уровень до 50, дальше +1%), Sharpness, Smite и другие чары складываются в один множитель.',
      facts: guest ? [] : [[tx`Твой Combat ${lvl}`, tx`+${pct(combatBonus(lvl), 0)} к урону`]] },
    { key: 'f3', name: tx`3. Крит`, text: 'Крит умножает удар на (1 + Crit Damage ÷ 100) и срабатывает с шансом Crit Chance.',
      facts: mine ? [[tx`Обычный удар`, num(hit.normal)], [tx`Крит`, num(hit.crit)], [tx`В среднем`, num(Math.round(expectedHit(hit, cc)))]] : [] },
    { key: 'f4', name: tx`4. Скорость`, text: 'Attack Speed сокращает паузу между ударами, Ferocity добавляет повторные удары. Вместе они множат урон в секунду.',
      facts: mine ? [[tx`Ударов в секунду`, one(meleeHitsPerSecond(as) * (1 + Math.max(0, fer) / 100))]] : [] },
    { key: 'f5', name: tx`Магия считается иначе`, text: 'Урон способности × (1 + Intelligence ÷ 100 × множитель способности) × (1 + Ability Damage ÷ 100). Strength, Crit Damage и Ferocity на неё не действуют.' },
    { key: 'f6', name: tx`Выживаемость`, text: 'EHP = Health × (1 + Defense ÷ 100). Против True Damage вместо Defense считается True Defense.',
      facts: !guest && ehpNow ? [[tx`Твой EHP`, num(ehpNow)]] : [] },
  ];
}

/** Откуда статы у игрока: источники из листа статов, только боевые статы */
// «Питомец ENDER_DRAGON (LEGENDARY, ур. 100)» → «Питомец Ender Dragon (Legendary, ур. 100)»
const pretty = (cat, label) => String(label).replace(/\b[A-Z][A-Z_]{3,}\b/g, w => card(cat, w)?.name || card(cat, `${w};4`)?.name || w.split('_').map(x => x[0] + x.slice(1).toLowerCase()).join(' '));
function sourceTiles(power, cat) {
  return (power?.sources || []).filter(s => !/^Базовые/.test(s.label)).map((s, i) => {
    const facts = Object.entries(s.stats || {}).filter(([k, v]) => STAT_KEYS[k] && Math.abs(v) >= 1).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4)
      .map(([k, v]) => [STAT_KEYS[k], `${v > 0 ? '+' : '−'}${num(Math.round(Math.abs(v)))}`]);
    return facts.length ? { key: `s${i}`, name: pretty(cat, s.label), facts } : null;
  }).filter(Boolean);
}

const idsBy = (cat, test) => Object.values(cat.items).filter(test).map(c => c.id);
const COMBAT_BRANCH = new Set(['combat', 'dungeons', 'slayer']);

export default {
  id: 'combat', title: 'Combat: статы, урон и снаряжение', icon: 'DIAMOND_SWORD', group: 'combat',
  build(m, ctx) {
    const guest = !!m?.guest;
    const cat = ctx.catalog;
    const power = guest ? null : ctx.adv?.power || null;
    const S = power ? powerBase(power) : null;
    const lvl = m?.skills?.combat?.level || 0, maxLvl = m?.skills?.combat?.maxLevel || 60;
    const kitW = power?.combat?.weapon || null, bestW = power?.weapon || null;
    const hit = kitW?.hit || bestW?.hit || null;
    const weaponId = kitW?.id || bestW?.id || null, weaponName = kitW?.name || bestW?.name || null;
    const cc = S?.crit_chance || 0, as = S?.attack_speed || 0, fer = S?.ferocity || 0;
    const avg = hit ? Math.round(expectedHit(hit, cc)) : 0;
    const ehpNow = power ? power.combat?.ehp?.world?.normal || power.ehp?.world?.normal || 0 : 0;
    // Меча нет, но есть лук или посох: удар мечом не считаем и меч не советуем — роль берём по лучшему оружию игрока
    const ownWeapons = cat && !guest ? [...(ctx.owned?.keys?.() || [])].map(id => card(cat, id)).filter(c => c?.kind === 'weapon') : [];
    const topOwn = ownWeapons.sort((a, b) => STAGES.indexOf(b.labels?.stage?.from) - STAGES.indexOf(a.labels?.stage?.from))[0] || null;
    const myRoles = new Set(cat ? card(cat, weaponId || topOwn?.id)?.labels?.role || [] : []);

    // Что подтянуть: сравниваем, что сейчас даёт больше урона
    const next = [];
    if (S && hit) {
      if (cc < 100) next.push({ priority: 80, title: tx`Добери Crit Chance до 100%: сейчас ${Math.round(cc)}%`, why: tx`Без крита удар слабее в ${one(hit.crit / Math.max(1, hit.normal))} раза. +5 Crit Chance сейчас дают +${pct(hitGain(S, { crit_chance: 5 }))} к среднему удару.` });
      const gs = hitGain(S, { strength: 10 }), gc = hitGain(S, { crit_damage: 10 });
      if (gs > 0 && gc > 0 && Math.max(gs, gc) / Math.min(gs, gc) >= 1.3) {
        const str = gs > gc;
        next.push({ priority: 60, title: str ? tx`Сейчас выгоднее добирать Strength` : tx`Сейчас выгоднее добирать Crit Damage`,
          why: tx`+10 Strength дают +${pct(gs)} к удару, +10 Crit Damage — +${pct(gc)}. Удар растёт быстрее всего, когда эти статы примерно равны.` });
      }
    } else if (!guest && !hit && !topOwn) {
      next.push({ priority: 70, title: tx`Возьми меч: боевого оружия у тебя не нашлось`, why: tx`Удар считается от Damage оружия. Первая цель — Undead Sword или Aspect of the End, дальше — по блоку «Оружие по ролям».` });
    }

    const sections = [];
    sections.push({ kind: 'text', title: 'Combat в цифрах', text: [], view: {
      type: 'stats', label: tx`Combat`, level: { value: lvl, max: maxLvl, progress: m?.skills?.combat?.progress || 0 },
      facts: guest ? [] : [[tx`Бонус уровня к урону`, tx`+${pct(combatBonus(lvl), 0)}`]], rods: [],
      tiles: guest ? [] : [
        ...(hit ? [{ key: 'hit', icon: weaponId, label: tx`средний удар`, text: tx`~${num(avg)}`, sub: weaponName || '' }] : []),
        ...(ehpNow ? [{ key: 'ehp', label: tx`EHP`, text: num(ehpNow), sub: tx`Health × (1 + Defense ÷ 100)` }] : []),
      ],
    } });
    sections.push({ kind: 'text', news: 'combat-stats', title: 'Статы: что они дают', text: [],
      view: { type: 'tiles', size: 'sm', items: statTiles(S, { ehpNow, guest }), note: guest ? 'Девять статов, от которых зависят урон и живучесть.' : power?.combat?.short
        ? tx`Числа — по твоему боевому набору: ${power.combat.short}. Без зелий и сетовых бонусов брони.`
        : 'Числа — по тому, что надето сейчас. Без зелий и сетовых бонусов брони.' } });
    sections.push({ kind: 'text', news: 'combat-formula', title: 'Как считается удар', text: [],
      view: { type: 'tiles', items: formulaTiles({ lvl, hit, cc, as, fer, ehpNow, weaponName, guest }), note: 'Удар оружием собирается в четыре шага. Магия и живучесть считаются отдельно.' } });
    sections.push({ kind: 'text', title: 'Роли: кем играть', text: [],
      view: { type: 'tiles', items: ROLES.map(r => ({ key: r.key, icon: r.icon, name: r.name, text: r.text, facts: [[tx`Главные статы`, r.stats], [tx`Где сильна`, r.good]],
        ...(myRoles.has(r.key) ? { chip: { text: tx`твоё оружие отсюда`, tone: 'good' }, state: 'next' } : {}) })),
      note: 'Роль задаёт оружие. Менять её можно в любой момент: статы от Accessory Power и питомца переключаются за минуту.' } });
    if (cat) {
      sections.push({ kind: 'text', news: 'combat-weapons', title: 'Оружие по ролям', text: [], view: chainsView(ctx, WEAPON_PATH, 'От первого меча до Endgame. Нажми на вещь — откроется её карточка в вики с ценой и способом получения. ✓ — вещь уже есть у тебя.') });
      sections.push({ kind: 'text', news: 'combat-armor', title: 'Броня для Catacombs', text: [], view: chainsView(ctx, armorChains(ctx, myRoles, DUNGEON_ARMOR), 'Сеты Dungeons в Catacombs сильнее, чем снаружи: +10% к статам за звезду и бонус от уровня Catacombs. Броня Kuudra этого буста не получает, поэтому здесь её нет.') });
      sections.push({ kind: 'text', news: 'combat-armor-open', title: 'Броня вне Dungeons', text: [], view: chainsView(ctx, armorChains(ctx, myRoles, OPEN_ARMOR), 'Острова, Slayers и Kuudra. Сет Dungeons работает и здесь, но без буста Catacombs. Дальше — сет Kuudra своей роли: его растят по тирам, и первые тиры слабее сетов Wither.') });
      const tiers = kuudraTierTiles(ctx, Object.fromEntries(KUUDRA_SETS.map(k => [k.base, k.role])));
      if (tiers.length) sections.push({ kind: 'text', news: 'combat-kuudra-tiers', title: 'Сеты Kuudra по тирам', text: [], view: { type: 'tiles', size: 'sm', items: tiers, note: 'Число под тиром — статы всего сета без звёзд. Следующий тир — prestige за Crimson Essence, Kuudra Teeth и монеты; каждая звезда добавляет +2%.' } });
      const weaponsOf = role => idsBy(cat, c => c.kind === 'weapon' && (c.labels?.role || []).includes(role));
      for (const [role, title] of [['melee', 'Всё оружие ближнего боя по этапам'], ['archer', 'Все луки по этапам'], ['mage', 'Всё оружие мага по этапам']]) {
        const v = stagesView(ctx, weaponsOf(role), { kinds: ['weapon'], perStage: 8 });
        if (v) sections.push({ kind: 'text', title, text: [], view: { ...v, note: 'Этап — когда вещь реально достать: по пути добычи, а не по редкости.' } });
      }
      const armor = stagesView(ctx, idsBy(cat, c => c.kind === 'armor' && c.set && (c.labels?.branch || []).some(b => COMBAT_BRANCH.has(b))), { kinds: ['armor'], perStage: 8 });
      if (armor) sections.push({ kind: 'text', title: 'Вся боевая броня по этапам', text: [], view: { ...armor, note: 'Сеты Combat, Dungeons и Slayers. Нажми на сет — откроется карточка в вики.' } });
    }
    const mine = sourceTiles(power, cat);
    if (mine.length) sections.push({ kind: 'text', title: 'Откуда твои статы сейчас', text: [],
      view: { type: 'tiles', size: 'sm', items: mine, note: power?.missing?.length ? tx`Не посчитано: ${power.missing.join(', ')}.` : undefined } });
    sections.push({ kind: 'text', title: 'Чем поднимать статы', text: [],
      view: { type: 'tiles', items: SOURCES.map(x => ({ ...x, ...(x.key === 'acc' && !guest && m?.magicalPower ? { facts: [[tx`Твоя Magical Power`, num(m.magicalPower)]] } : {}) })),
        note: 'Статы складываются из многих мест. У каждого источника свой гайд или раздел.' } });

    return {
      status: lvl >= maxLvl ? 'done' : lvl > 0 ? 'progress' : 'start',
      level: { label: 'Combat', value: lvl, max: maxLvl },
      summary: guest ? '' : hit ? tx`Combat ${lvl}: средний удар ~${num(avg)}, EHP ${num(ehpNow)}.` : topOwn ? tx`Combat ${lvl}: EHP ${num(ehpNow)}.` : tx`Combat ${lvl}: боевое оружие не найдено.`,
      next, sections,
    };
  },
};
