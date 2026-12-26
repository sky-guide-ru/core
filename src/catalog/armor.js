// Факты о броне и ролях: семейства Wither, сеты и тиры Kuudra, цена престижа, броня и оружие по классам Dungeons.
// Данные — data/armor-facts.json (вики: Tutorial: Archer / Berserk / Mage / Tank / Healer Guide, страницы Crimson/Terror/Aurora/Fervor/Hollow Armor,
// Wither Armor; сверено 06.12.2026, престиж и тиры Kuudra — 23.11.2026). Здесь только чтение; решения («что надеть дальше») — в advisor/ и guides/.
// Роль самой вещи по статам и тексту бонуса считает labels.js (card.labels.role); этот файл говорит, КАКОЙ СЕТ советует вики КАКОМУ КЛАССУ.
import F from './data/armor-facts.json' with { type: 'json' };
import LADDERS from './data/gear-ladders.json' with { type: 'json' };

export const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];

/** Семейства брони Wither (id части = <ключ>_<слот>): { short, name, stats, for } — for: каким классам подходит, первым стоит главный */
export const WITHER_FAMILIES = Object.fromEntries(Object.entries(F.wither).map(([k, f]) => [k, { short: f.short, name: f.name, stats: f.stats, for: [...f.for] }]));

/** Какой сет Wither главный для класса Dungeons: [{ base, name, for }]; for пуст у Maxor (не главный ни для кого) */
export const WITHER_SETS = Object.entries(F.wither).filter(([k]) => k !== 'WITHER').map(([base, f]) => ({ base, name: f.name, for: [...f.main] }));

/** Тиры брони Kuudra от Basic до Infernal: ключ, имя, префикс id, репутация, Combat для ношения, ключ входа, книга */
export const KUUDRA_TIERS = F.kuudra.tiers.map(({ prestige, emissaryKey, run, ...t }) => ({ ...t }));

/** Факты прохождения по тиру (вики, Kuudra): опыт SkyBlock за первую победу, секунд на волну, очки Kuudra Collection, фаз в бою */
export const KUUDRA_RUN_FACTS = Object.fromEntries(F.kuudra.tiers.map(t => [t.key, { ...t.run }]));

// Kuudra Key у Emissary — единственная таблица на весь сайт: Заработок, гайды Kuudra и Crimson Isle, советы и источники справочника (build.js)
const KEY_STARS = { id: 'CORRUPTED_NETHER_STAR', count: 2 }; // в игре называется Nether Star
const keyInputs = (t, e) => [{ id: e.item, count: t.emissaryKey[1] }, { ...KEY_STARS }];

/** Emissary каждой фракции: { npc, name, item } — item: за какую вещь (вместе с монетами и 2 Nether Star) он продаёт ключи; продаёт только своей фракции */
export const KUUDRA_EMISSARY = Object.fromEntries(Object.entries(F.kuudra.emissary).map(([k, e]) => [k, { ...e }]));

/** Скидка Emissary с монет в процентах по репутации с его фракцией */
export const emissaryDiscount = rep => F.kuudra.emissaryDiscount.reduce((pct, [need, p]) => (Number(rep) >= need ? p : pct), 0);

/**
 * Ключ тира у Emissary фракции: { npc, list — монеты по списку, pct — скидка, coins — монеты со скидкой, inputs }.
 * Продают его с репутации тира у этой же фракции, поэтому скидка не меньше той, что даёт сама эта репутация.
 */
export function kuudraKeyOffer(tier, faction, rep = 0) {
  const t = F.kuudra.tiers.find(x => x.key === tier);
  if (!t) return null;
  const e = KUUDRA_EMISSARY[faction] || KUUDRA_EMISSARY.barbarians;
  const pct = emissaryDiscount(Math.max(Number(rep) || 0, t.rep));
  return { npc: e.npc, list: t.emissaryKey[0], pct, coins: Math.round(t.emissaryKey[0] * (100 - pct) / 100), inputs: keyInputs(t, e) };
}

/** Те же ключи по цене списка для источников npc_shop: «вещь|NPC» → { coins, inputs } (NEU снимает цены в игре, где скидка уже вычтена) */
export const KUUDRA_KEY_SHOP = Object.fromEntries(F.kuudra.tiers.flatMap(t => Object.values(KUUDRA_EMISSARY).map(e => [`${t.keyId}|${e.npc}`, { coins: t.emissaryKey[0], inputs: keyInputs(t, e) }])));

/** Регулярное выражение id части брони Kuudra: [тир_]СЕМЕЙСТВО_СЛОТ; группы — префикс, семейство, слот */
export const KUUDRA_ARMOR_RE = new RegExp(`^(${F.kuudra.tiers.map(t => t.prefix).filter(Boolean).join('|')})?(${F.kuudra.families.map(f => f.base).join('|')})_(${SLOTS.join('|')})$`);

/** Любой id из семейств брони (Kuudra и Wither без самой Wither) — для грубой проверки «это сет с звёздами» */
export const ARMOR_FAMILY_WORDS = [...F.kuudra.families.map(f => f.base), ...Object.keys(F.wither).filter(k => k !== 'WITHER')];

/** Цена престижа части вверх по тирам: [i] — с тира i на i+1 (Essence Crimson, Kuudra Teeth, монеты) */
export const KUUDRA_PRESTIGE = F.kuudra.tiers.map(t => t.prestige).filter(Boolean).map(p => ({ ...p }));

/** Сеты Kuudra: base, bonus (бонус сета), role (подпись), roleShort (коротко), for (классы Dungeons), style */
export const KUUDRA_FAMILIES = F.kuudra.families.map(f => ({ ...f, for: [...f.for] }));

/** Оружие класса Dungeons от первого к лучшему — ступени его лестницы (gear-ladders.json → classes у лестницы и у ступени): то, что советуем
 * (ids; в последней ступени главное оружие стоит последним), и вещи той же ступени, что у игрока уже есть (also; has — проверка вещи) */
export const classWeaponPath = (cls, has = () => false) => LADDERS.ladders.filter(l => l.kind === 'weapon' && l.classes?.includes(cls))
  .flatMap(l => l.tiers.filter(t => !t.classes || t.classes.includes(cls)))
  .flatMap((t, i, all) => [...(t.also || []).filter(id => has(id)), ...(i === all.length - 1 ? [...t.ids].reverse() : t.ids)]);

/** Броня и оружие по классам Dungeons: { weapons: [id…] от лучшего, armor: [[id, имя, откуда]…] от первого к лучшему } */
// compare — главный стат класса для сравнения сетов брони (intelligence — урон мага, ehp — живучесть танка из Health и Defense); у остальных классов нет.
// bossOnly — сет пути класса носят на босса, а зачищают в другом сете (танк); clearWith — в сетах каких классов зачищают (танк — Berserk,
// Archer или Mage): такой сет не продавать.
// armorAlt — сеты, которые вики советует классу наравне с сетом пути: [id нагрудника, имя, откуда, id нагрудника сета пути, вместо которого,
// путь?] (танку Holy Dragon вместо Old Dragon; лекарю на пути живучести — 'ehp' — Superior Dragon и Necromancer Lord).
// armorSame — сеты, которые класс не меняет на сет пути: [id нагрудника, id нагрудника сета пути], они не слабее, но сами не цель (Adaptive).
// parts — части, которые вики советует классу вместо части сета: { id, as? — только наравне с частью этого сета, а не любого, with? — только
// с этим оружием, guide? — показать в гайде «Классы» }; bossHeads — и Golden/Diamond Head своего этажа (card.labels.piece.doubleFloor)
export const CLASS_GEAR_FACTS = Object.fromEntries(Object.entries(F.classes).map(([k, c]) => [k, {
  weapons: classWeaponPath(k).reverse(), armor: c.armor.map(a => [...a]), ...(c.armorAlt ? { armorAlt: c.armorAlt.map(a => [...a]) } : {}), ...(c.armorSame ? { armorSame: c.armorSame.map(a => [...a]) } : {}),
  ...(c.compare ? { compare: c.compare } : {}), ...(c.bossOnly ? { bossOnly: true } : {}), ...(c.clearWith ? { clearWith: [...c.clearWith] } : {}), parts: (c.parts || []).map(x => ({ ...x })), ...(c.bossHeads ? { bossHeads: true } : {}),
}]));

/** Статы, которые каждая часть сета даёт выбранному классу внутри Dungeons сверх карточки предмета (Adaptive Armor: магу +50 Intelligence): { стат: сколько } */
export const classPieceStats = (set, cls) => F.classStats[set]?.[cls] || {};

/** Accessory Power, с которым вики советует идти на этаж Dungeons (floors: F1…F7, M3, M5, M7) и брать оружие (weapons: id → сколько) */
export const ACCESSORY_POWER_FACTS = F.accessoryPower;
/** Совет вики для обычного этажа f: { at, mp } — at: этаж, для которого названо число (у F4 своего нет, берём F3) */
export const floorAccessoryPower = f => {
  const at = Array.from({ length: f }, (_, i) => f - i).find(k => F.accessoryPower.floors[`F${k}`]);
  return at ? { at, mp: F.accessoryPower.floors[`F${at}`] } : null;
};

/** Бонусы сета, которые меняют Health и Defense (для сравнения сетов по живучести): { [сет]: { bonus, enchantPerLevel?, allStats? } } —
 * Old Blood усиливает Growth и Protection, Superior Blood даёт +5% к боевым статам (вики, страницы сетов) */
export const SET_STATS = Object.fromEntries(Object.entries(F.setStats || {}).map(([k, s]) => [k, { bonus: s.bonus, ...(s.enchantPerLevel ? { enchantPerLevel: { ...s.enchantPerLevel } } : {}), ...(s.allStats ? { allStats: s.allStats } : {}) }]));

/** Имя сета Kuudra для текстов («TERROR» → «Terror»); неизвестное семейство возвращается как есть */
export const kuudraFamilyName = base => KUUDRA_FAMILIES.some(f => f.base === base) ? base[0] + base.slice(1).toLowerCase() : base;

/** Броня вне Dungeons по боевой роли (melee, archer, mage, tank), от первой к лучшей: [id нагрудника, имя, откуда/требование] — вики, страницы сетов */
export const ROLE_ARMOR = Object.fromEntries(Object.entries(F.openWorld).map(([k, a]) => [k, a.map(x => [...x])]));

/** Семейство Kuudra для класса Dungeons (первое, у которого класс в for) или null */
export const kuudraFamilyForClass = cls => KUUDRA_FAMILIES.find(f => f.for.includes(cls))?.base || null;

/** Intelligence Scaling способности магического оружия ({ ability, scaling }); нет записи — масштаб неизвестен */
export const abilityScalingOf = id => F.abilityScaling?.[id] || null;
