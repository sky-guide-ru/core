// Факты о броне и ролях: семейства Wither, сеты и тиры Kuudra, цена престижа, броня и оружие по классам Dungeons.
// Данные — data/armor-facts.json (вики: Tutorial: Archer / Berserk / Mage / Tank / Healer Guide, страницы Crimson/Terror/Aurora/Fervor/Hollow Armor,
// Wither Armor; сверено 06.12.2026, престиж и тиры Kuudra — 23.11.2026). Здесь только чтение; решения («что надеть дальше») — в advisor/ и guides/.
// Роль самой вещи по статам и тексту бонуса считает labels.js (card.labels.role); этот файл говорит, КАКОЙ СЕТ советует вики КАКОМУ КЛАССУ.
import F from './data/armor-facts.json' with { type: 'json' };

export const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];

/** Семейства брони Wither (id части = <ключ>_<слот>): { short, name, stats, for } — for: каким классам подходит, первым стоит главный */
export const WITHER_FAMILIES = Object.fromEntries(Object.entries(F.wither).map(([k, f]) => [k, { short: f.short, name: f.name, stats: f.stats, for: [...f.for] }]));

/** Какой сет Wither главный для класса Dungeons: [{ base, name, for }]; for пуст у Maxor (не главный ни для кого) */
export const WITHER_SETS = Object.entries(F.wither).filter(([k]) => k !== 'WITHER').map(([base, f]) => ({ base, name: f.name, for: [...f.main] }));

/** Тиры брони Kuudra от Basic до Infernal: ключ, имя, префикс id, репутация, Combat для ношения, ключ входа, книга */
export const KUUDRA_TIERS = F.kuudra.tiers.map(({ prestige, emissaryKey, run, ...t }) => ({ ...t }));

/** Факты прохождения по тиру (вики, Kuudra): опыт SkyBlock за первую победу, секунд на волну, очки Kuudra Collection, фаз в бою */
export const KUUDRA_RUN_FACTS = Object.fromEntries(F.kuudra.tiers.map(t => [t.key, { ...t.run }]));

/** Ключ входа у эмиссара фракции по тиру: tier → [монеты, Enchanted Red Sand] (вики) */
export const KUUDRA_KEY_COST = Object.fromEntries(F.kuudra.tiers.map(t => [t.key, [...t.emissaryKey]]));

/** Регулярное выражение id части брони Kuudra: [тир_]СЕМЕЙСТВО_СЛОТ; группы — префикс, семейство, слот */
export const KUUDRA_ARMOR_RE = new RegExp(`^(${F.kuudra.tiers.map(t => t.prefix).filter(Boolean).join('|')})?(${F.kuudra.families.map(f => f.base).join('|')})_(${SLOTS.join('|')})$`);

/** Любой id из семейств брони (Kuudra и Wither без самой Wither) — для грубой проверки «это сет с звёздами» */
export const ARMOR_FAMILY_WORDS = [...F.kuudra.families.map(f => f.base), ...Object.keys(F.wither).filter(k => k !== 'WITHER')];

/** Цена престижа части вверх по тирам: [i] — с тира i на i+1 (Essence Crimson, Kuudra Teeth, монеты) */
export const KUUDRA_PRESTIGE = F.kuudra.tiers.map(t => t.prestige).filter(Boolean).map(p => ({ ...p }));

/** Сеты Kuudra: base, bonus (бонус сета), role (подпись), roleShort (коротко), for (классы Dungeons), style */
export const KUUDRA_FAMILIES = F.kuudra.families.map(f => ({ ...f, for: [...f.for] }));

/** Броня и оружие по классам Dungeons: { weapons: [id…] от лучшего, armor: [[id, имя, откуда]…] от первого к лучшему } */
// compare — главный стат класса для сравнения сетов брони (intelligence — урон мага, ehp — живучесть танка из Health и Defense); у остальных классов нет.
// bossOnly — сет пути класса носят на босса, а зачищают в сете урона (танк): чужой сет не продавать
export const CLASS_GEAR_FACTS = Object.fromEntries(Object.entries(F.classes).map(([k, c]) => [k, { weapons: [...c.weapons], armor: c.armor.map(a => [...a]), ...(c.compare ? { compare: c.compare } : {}), ...(c.bossOnly ? { bossOnly: true } : {}) }]));

/** Имя сета Kuudra для текстов («TERROR» → «Terror»); неизвестное семейство возвращается как есть */
export const kuudraFamilyName = base => KUUDRA_FAMILIES.some(f => f.base === base) ? base[0] + base.slice(1).toLowerCase() : base;

/** Броня вне Dungeons по боевой роли (melee, archer, mage, tank), от первой к лучшей: [id нагрудника, имя, откуда/требование] — вики, страницы сетов */
export const ROLE_ARMOR = Object.fromEntries(Object.entries(F.openWorld).map(([k, a]) => [k, a.map(x => [...x])]));

/** Семейство Kuudra для класса Dungeons (первое, у которого класс в for) или null */
export const kuudraFamilyForClass = cls => KUUDRA_FAMILIES.find(f => f.for.includes(cls))?.base || null;
