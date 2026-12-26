// Лестницы снаряжения: какие вещи и сеты идут по ступеням брони/оружия/инструментов и что нужно для каждой (уровень скилла, слеера, HotM, этаж),
// и ступени Equipment (Necklace, Cloak, Belt, Gloves) по занятиям и ролям. Данные — data/gear-ladders.json и data/equipment-ladders.json
// (вики и NEU, сверено 23–28.11.2026, рыбалка — 26.12.2026). Здесь только чтение; порядок «что покупать дальше» решают advisor/ и guides/equipment.js.
// Ступень: set (сет брони), altSets (равные ему), alt (сеты { set, name }, которые советом не идут, но ступень закрывают), ids (вещи на выбор или
// части разных мобов — isPieces), note (что даёт и откуда), from (note для того, у кого уже есть этот сет или оружие), keepOwn (почему свой сет
// ступени не продавать, уходя выше), keep — то же у оружия: { вещь: почему }.
import RAW from './data/gear-ladders.json' with { type: 'json' };
import EQUIP from './data/equipment-ladders.json' with { type: 'json' };
import { KUUDRA_TIERS } from './armor.js';

const raw = RAW;
// Лестница брони Kuudra: префиксы тиров берутся из armor.js (одна таблица Kuudra); в файле — подписи ступеней и порядок семейств
// (при равенстве частей и тира побеждает семейство раньше в списке — это решение, а не факт; набор семейств сверяет test/armor-facts.test.js)
export const GEAR_LADDERS = {
  ...raw,
  ladders: raw.ladders.map(l => {
    if (l.kind !== 'kuudra-armor') return l;
    const { tiers, ...head } = l;
    return { ...head, tiers: tiers.map((t, i) => ({ prefix: KUUDRA_TIERS[i].prefix, ...t })) };
  }),
};

const SLOT_END = /_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)(?:_NEW)?$/;
/** Место брони по id вещи: SLUG_BOOTS → BOOTS, SALMON_HELMET_NEW → HELMET; null — не броня */
export const armorSlot = id => SLOT_END.exec(id || '')?.[1] || null;
/**
 * Ступень из частей брони разных мобов (Slug Boots, Moogma Leggings, Flaming Chestplate, Taurus Helmet): носят их вместе, но добывают и
 * надевают каждую со своего уровня. Обычные ids ступени — наоборот, вещи на выбор: хватает любой
 */
export const isPieces = t => !t?.set && (t?.ids?.length || 0) >= 3 && new Set(t.ids.map(armorSlot).filter(Boolean)).size === t.ids.length;
/** Ступень — пара вещей, которые нужны обе (pair: кинжалы Blaze — у одного Attunement Ashen и Auric, у другого Spirit и Crystal) */
export const isPair = t => !!t?.pair;
const SET_NAMES = new Map(GEAR_LADDERS.ladders.flatMap(l => l.tiers.flatMap(t => [...(t.set && !t.altSets?.length ? [[t.set, t.name]] : []), ...(t.alt || []).map(x => [x.set, x.name])])));
/** Имя сета брони по ступеням лестниц: части зовут по-разному (Canopy Mask, Canopy Shirt; Fig Cap, Figmail), а сет — Canopy Armor и Fig Armor.
 * null — ступени с этим сетом нет, или в ней названы сразу несколько (Strong / Unstable / Young Dragon Armor) */
export const ladderSetName = set => SET_NAMES.get(set) || null;
/** Сеты ступени: её сет, равные ему (altSets) и те, что советом не идут, но засчитаны за неё (alt: Diver's Armor за Sponge Armor) */
export const tierSets = t => [t, ...(t?.alt || [])].flatMap(x => [x?.set, ...(x?.altSets || [])]).filter(Boolean);

/**
 * Вещи, по которым тир лестницы считается полученным: ids (их и советуем), also — вещи того же уровня, которые советом не идут (Livid Dagger
 * и Shadow Fury за Giant Cleaver), и altIds — старые вещи, которых в игре больше не получить (у карточки noSource legacy).
 */
export const tierOwnIds = t => [...(t.ids || []), ...(t.also || []), ...(t.altIds || [])];
/** Все вещи ступени, с которыми игрок ходит: и те, что слабее неё (weaker — Dragon Shortbow под Machine Gun Shortbow) */
export const tierGearIds = t => [...tierOwnIds(t), ...(t.weaker || [])];
/** Вещь, под которой ступень живёт целью плана (item:<id>, plan/ladders.js): первая вещь ступени, у сета — шлем, у брони Kuudra — нагрудник */
export const tierGoalItem = (l, t) => t.ids?.[0] || (t.set ? `${t.set}_HELMET` : l.kind === 'kuudra-armor' ? `${t.prefix || ''}${l.families[0]}_CHESTPLATE` : null);

/** Лестница оружия классов Dungeons (gear-ladders.json → classes): игроку нужна одна из них — своего класса */
export const isClassWeapon = l => l?.kind === 'weapon' && Array.isArray(l.classes);

/** Wither Scrolls (вики Wither_Scrolls): у Necron's Blade и мечей из неё способность Wither Impact появляется только с тремя свитками вместе.
 * { ability, scrolls: { id: имя }, blades: [id], src } */
export const WITHER_SCROLLS = raw.witherScrolls;
/** Свитки, без которых меч не работает (Hyperion, Astraea…): id всех трёх; [] — вещи они не нужны */
export const scrollsFor = id => (WITHER_SCROLLS.blades.includes(id) ? Object.keys(WITHER_SCROLLS.scrolls) : []);

const cataNeed = reqs => Math.max(0, ...(reqs || []).map(r => Number(/^catacombs:(\d+)$/.exec(r.node || '')?.[1] || 0)));
/**
 * Превращение обычной вещи в Dungeon item: Malik в Dungeon Hub, за Essence, навсегда (карточка справочника: dungeon.conversion и
 * dungeonRequires; вики Dungeon_Items). До него внутри Dungeons у вещи нет ни бонуса уровня Catacombs, ни +10% за звезду (catalog/buffs.js).
 * @returns {{ essence: string, amount: number, cata: number }|null} essence — тип («DRAGON»), cata — уровень Catacombs, с которого её берут
 *   в Dungeons после превращения (0 — любой; Werewolf Armor просит его везде); null — вещь не превращают (она уже для Dungeons или Malik её не берёт)
 */
export function dungeonConversion(id, cat) {
  const card = cat?.items?.[id], conv = card?.dungeon?.conversion;
  return conv ? { ...conv, cata: Math.max(cataNeed(card.dungeonRequires), cataNeed(card.requires)) } : null;
}
/**
 * То же за несколько вещей разом — части сета (Essence у них одна): amount — сумма, cata — самый высокий уровень из нужных, ids — что из списка
 * превращают. null — ни одну (Shadow Assassin и Wither уже Dungeon item, Aspect of the End не превращают)
 */
export function conversionOf(ids, cat) {
  const list = ids.map(id => [id, dungeonConversion(id, cat)]).filter(([, c]) => c);
  return list.length ? { ids: list.map(([id]) => id), essence: list[0][1].essence, amount: list.reduce((n, [, c]) => n + c.amount, 0), cata: Math.max(...list.map(([, c]) => c.cata)) } : null;
}

/**
 * Кому нужен Catacombs из dungeonRequires карточки: 'item' — вещь для Dungeons сразу, 'convert' — вещь, которую превратит Malik (до превращения
 * уровень не нужен), 'old' — Revenant и Reaper Falchion, Reaper Scythe, Halberd of the Shredded: с 0.23.4 их не превращают (вики, History этих
 * страниц; в данных Hypixel цены превращения нет), и уровень нужен только копиям, превращённым раньше
 */
export const dungeonReqKind = card => (card?.dungeon?.item ? 'item' : card?.dungeon?.conversion ? 'convert' : 'old');

/** Ступени Equipment по занятиям: { mining: { reforge, enchant?, slots | roles, … } } — без заголовков и пояснений (они в guides/equipment.js) */
export const EQUIPMENT_LADDERS = EQUIP;
