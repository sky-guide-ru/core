// Снаряжение: лестницы брони/оружия/инструментов под этап и доводка надетого (рекомб, книги, звёзды).
import { profileMode } from '../../../lib/profile-mode.js';
import { itemAccess } from '../../../calc/item-access.js';
import { ehp, meleeHit } from '../../../calc/damage.js';
import { slayerRole } from '../../../calc/slayer-bosses.js';
import { GEAR_LADDERS as LADDERS, ladderSetName, tierOwnIds, tierGearIds, tierGoalItem, tierSets, armorSlot, isPieces, isPair, isClassWeapon, conversionOf, scrollsFor, WITHER_SCROLLS } from '../../../catalog/gear.js';
import { SLOTS, KUUDRA_TIERS, KUUDRA_FAMILIES, kuudraFamilyName, kuudraFamilyForClass, CLASS_GEAR_FACTS, WITHER_FAMILIES, ACCESSORY_POWER_FACTS, classPieceStats, SET_STATS } from '../../../catalog/armor.js';
import { gearEnchant, gearEnchantSet } from '../../../catalog/tool-enchants.js';
import { roman } from '../../../catalog/sources/hypixel.js';
import { fmtCoins, fmtNum, setPieces, plural, copiesOf, ownsItem, accPower, petName } from '../util.js';
import { planItemUpgrades, classify, typeFromLore } from '../../../analysis/item-upgrades.js';
import { gemPlan, gemCandidates } from '../../../calc/gems.js';
import { ownKuudraSet, kuudraUpgradePlan, kuudraFreshLines, kuudraSetName, KUUDRA_PREFIX } from './kuudra-upgrade.js';
import { witherFamily, witherOwned, dungeonLoadout } from '../loadouts.js';
import { ru, tx, both } from '../../../../i18n/msg.js';
import { getTranslator } from '../../../../i18n/lang.js';
import { getCatalog, craftOf, craftReqNode } from '../../../plan/catalog-link.js';
import { itemPath, itemWay, farmHours, sellerOpen, LONG_FARM_HOURS, DAYS_FROM } from '../../../plan/feasible.js';
import { reqRu } from '../../../analysis/obtain.js';
import { statusOf } from '../../../plan/route.js';
import { priceCard, npcTrade, CRAFT_WORTH } from '../../../catalog/price.js';
import { sourcesFor, placeClosed } from '../../../catalog/modes.js';
import { cataItemBonus, DUNGEON_ITEM_BUFF } from '../../../catalog/buffs.js';
import { essenceBuyCata } from '../../../catalog/essence.js';
import { ESSENCE_INFO } from '../../../stash/essence-info.js';
import { prettyId } from '../../../names.js';
import { placeOfIsland } from '../../../wiki/ways.js';
import { RARITY, fmtDuration } from '../../../items-ru/lib/glossary.js';

// Первая буква заглавная — одной вставкой, чтобы английская версия нашла заметку в словаре целиком
const capFirst = s => s[0].toUpperCase() + s.slice(1);

const KUUDRA_REP = KUUDRA_TIERS.map(t => t.rep);
const KUUDRA_RUN = KUUDRA_TIERS.map(t => t.key);
// Сеты для сбора ресурсов: их не качают книгами Hot Potato (дают только здоровье и защиту)
const GATHERING_ARMOR = /^(FERMENTO|HELIANTHUS|SQUASH|CROPIE|MELON|FARM_SUIT|FARM_ARMOR|RANCHERS|PUMPKIN|MINERAL|GLACITE|DIVAN|SORROW|LAPIS_ARMOR|MINER_OUTFIT|ARMOR_OF_YOG|HARDENED_DIAMOND|SPONGE|ANGLER|SHARK_SCALE|DIVER|THUNDER|MAGMA_LORD|BIOHAZARD|SALMON|BACKWATER|ABYSSAL|LUMBERJACK|CANOPY|FIG|HELIX_ARMOR|ARMOR_OF_THE_RESISTANCE)/;
const MASTER_STARS = ['FIRST_MASTER_STAR', 'SECOND_MASTER_STAR', 'THIRD_MASTER_STAR', 'FOURTH_MASTER_STAR', 'FIFTH_MASTER_STAR'];

/** Enderman Slayer прокачан до конца */
const enderMax = ctx => { const sl = ctx.m.slayers?.enderman; return (sl?.level || 0) >= (sl?.maxLevel || 9); };

/** Лавовая удочка из лестницы (Magma Rod и выше) у игрока уже есть; Starter Lava Rod — только начало, в лестнице её нет */
const lavaRod = ctx => !!LADDERS.ladders.find(l => l.id === 'fishing-lava-rod')?.tiers.some(t => tierOwnIds(t).some(id => ownsItem(ctx.owned, id)));

// Лестницы сбора ресурсов: их броня и инструменты боевых не заменяют (Fig Armor — не первая боевая броня)
const GATHER_CATS = new Set(['Mining', 'Garden', 'Fishing', 'Foraging и Galatea']);

/** Актуальна ли лестница для этого профиля. */
function relevant(ctx, l) {
  const m = ctx.m;
  const cata = m.dungeons?.catacombs?.level || 0;
  const sk = k => m.skills?.[k]?.level || 0;
  switch (l.id) {
    // Ранний этап: пока нет данжевого/слеерского снаряжения своей ступени — первая броня и меч. Кто уже ходит в Dungeons, получает
    // оружие класса (ниже): Aspect of the End нельзя сделать Dungeon item, внутри Dungeons у него нет множителя Catacombs
    case 'starter-armor':
    case 'starter-weapon': {
      if (cata >= 15 || (l.kind === 'weapon' && weaponRoute(ctx))) return false;
      const others = LADDERS.ladders.filter(x => x.kind === l.kind && !x.id.startsWith('starter-') && !GATHER_CATS.has(x.cat));
      return !others.some(x => ladderState(ctx, classLadder(ctx, x), { own: true }).best >= 0);
    }
    case 'dungeon-archer-weapon':
    case 'dungeon-mage-weapon':
    case 'dungeon-melee-weapon': return weaponRoute(ctx) === l.id;
    case 'dungeon-armor': return cata >= 15;
    case 'ender-slayer-weapon': return (m.slayers?.enderman?.level || 0) >= 1;
    // Final Destination — броня для прокачки Voidgloom; на максимальном 9 уровне её уже не советуем
    case 'ender-slayer-armor': return (m.slayers?.enderman?.level || 0) >= 1 && !enderMax(ctx);
    case 'zombie-slayer-weapon': return (m.slayers?.zombie?.level || 0) >= 3;
    // До 2 уровня кинжалы ещё нельзя взять в руки: путь к ним описывает шаг «Начни Inferno Demonlord»
    case 'blaze-slayer-weapon': return (m.slayers?.blaze?.level || 0) >= 2;
    case 'kuudra-armor': return !!m.crimson?.faction;
    case 'mining-drill':
    case 'mining-armor': return sk('mining') >= 30;
    case 'farming-armor': return sk('farming') >= 30;
    // топоры и броня Galatea: игрок там уже рубил (опыт HotF дают только её деревья и конкурсы) или Foraging у него выше, чем просит вход на остров
    case 'foraging-axe':
    case 'foraging-armor': return (m.hotfXp || 0) > 0 || sk('foraging') >= 20;
    case 'fishing-armor': return sk('fishing') >= 20;
    // удочки для воды и для лавы — разные вещи: с Magma Rod рыбачат уже в лаве, и удочку для воды больше не улучшаем
    case 'fishing-rod': return sk('fishing') >= 20 && !lavaRod(ctx);
    case 'fishing-lava-rod': return reqMet(ctx, l.tiers[0].req).ok;
    default: return true;
  }
}

const doneFloors = f => Object.entries(f || {}).filter(([k, n]) => k !== 'total' && Number(n) > 0).map(([k]) => Number(k)).filter(Number.isFinite);
/** Игрок уже ходит в Dungeons: пройден хоть один этаж или есть уровень Catacombs */
const inDungeons = m => (m?.dungeons?.catacombs?.level || 0) >= 1 || doneFloors(m?.dungeons?.floors).length > 0;
// у этих классов своё оружие (вики Tutorial: Archer, Berserk, Right-Click Mage Guide); танк и хилер ходят с любым (Tank Guide, Healer Guide)
const OWN_WEAPON = new Set(['archer', 'mage', 'berserk']);
/**
 * Лестница оружия классов под игрока (gear-ladders.json → classes): лучнику — луки, магу — оружие мага, берсерку — мечи; танку, хилеру и
 * игроку без класса — та, по которой он прошёл дальше (хилер с Yeti Sword идёт путём мага), а поровну — мечи. null — в Dungeons он ещё не ходил.
 */
export function weaponRoute(ctx) {
  if (!inDungeons(ctx.m)) return null;
  const all = LADDERS.ladders.filter(isClassWeapon), cls = ctx.m.dungeons.selectedClass;
  const mine = all.find(l => l.classes.includes(cls)) || all.find(l => l.style === 'melee');
  if (OWN_WEAPON.has(cls)) return mine?.id || null;
  const part = l0 => { const l = classLadder(ctx, l0); return (ladderState(ctx, l, { own: true }).best + 1) / l.tiers.length; };
  return all.map(l => ({ l, part: part(l) })).sort((a, b) => b.part - a.part || Number(b.l === mine) - Number(a.l === mine))[0]?.l.id || null;
}

/** Роли гайда Combat, под которые игроку нужны питомцы: по лестнице его оружия (weaponRoute), танку — ещё и живучесть; кто в Dungeons не ходил,
 * дерётся мечом */
export function combatRoles(ctx) {
  const style = LADDERS.ladders.find(l => l.id === weaponRoute(ctx))?.style;
  return [...(ctx.m?.dungeons?.selectedClass === 'tank' ? ['tank'] : []), { bow: 'archer', mage: 'mage' }[style] || 'melee'];
}

/** Шаг плана, который открывает тир с таким требованием (уровень слеера, скилла, HotM); null — требование другого вида. */
export function lockStepId(req) {
  if (!req) return null;
  if (req.slayer) return tx`slayer-${req.slayer}`;
  if (req.skill) return tx`skill-${req.skill}`;
  if (req.hotm) return 'hotm';
  return null;
}

export function reqMet(ctx, req) {
  if (!req) return { ok: true };
  const m = ctx.m;
  if (req.slayer) {
    const lvl = m.slayers?.[req.slayer]?.level || 0;
    const floorOk = req.orFloor != null && Number(m.dungeons?.floors?.[String(req.orFloor)] || 0) > 0;
    if (lvl >= req.level || floorOk) return { ok: true };
    return { ok: false, text: ru`нужен ${m.slayers?.[req.slayer]?.name || req.slayer} ${req.level} (у тебя ${lvl})` };
  }
  // Данжевая броня надевается только после прохождения этажа, с которого она падает (Shadow Assassin — F5, Wither — F7)
  if (req.floor != null) {
    const done = Number(m.dungeons?.floors?.[String(req.floor)] || 0) > 0;
    const best = Object.entries(m.dungeons?.floors || {}).filter(([, n]) => Number(n) > 0).map(([f]) => Number(f)).filter(Number.isFinite);
    return done ? { ok: true } : { ok: false, text: ru`пройди F${req.floor} (${best.length ? ru`у тебя пройден F${Math.max(...best)}` : 'этажи ещё не пройдены'})` };
  }
  if (req.masterFloor != null) {
    const done = Number(m.dungeons?.masterFloors?.[String(req.masterFloor)] || 0) > 0;
    return done ? { ok: true } : { ok: false, text: ru`пройди M${req.masterFloor}` };
  }
  if (req.hotm) {
    const lvl = m.mining?.hotm?.level || 0;
    return lvl >= req.hotm ? { ok: true } : { ok: false, text: ru`нужен HotM ${req.hotm} (у тебя ${lvl})` };
  }
  if (req.skill) {
    const lvl = m.skills?.[req.skill]?.level || 0;
    return lvl >= req.level ? { ok: true } : { ok: false, text: ru`нужен ${m.skills?.[req.skill]?.name || req.skill} ${req.level} (у тебя ${lvl})` };
  }
  return { ok: true };
}

const KUUDRA_RU = Object.fromEntries(KUUDRA_TIERS.map(t => [t.prefix, t.prefix ? `${t.name} ` : '']));
// Кому какой сет Kuudra: стаки бонуса копятся от своего вида урона (вики, страницы сетов)
const KUUDRA_FAMILY_RU = Object.fromEntries(KUUDRA_FAMILIES.map(f => [f.base, f.roleShort]));
/**
 * Семейство брони Kuudra под игрока: то, из которого уже есть части (больше всего и старшим тиром);
 * иначе — под стиль: сильный лук или класс Archer → Terror, Mage/Healer → Aurora, Tank → Fervor, остальным Crimson.
 */
export function kuudraFamilyFor(ctx, families) {
  let best = null;
  for (const fam of families) {
    let pieces = 0, top = -1;
    for (const sl of SLOTS) {
      const t = Object.keys(KUUDRA_RU).map(p => ctx.owned.has(`${p}${fam}_${sl}`)).lastIndexOf(true);
      if (t >= 0) { pieces++; top = Math.max(top, t); }
    }
    if (pieces && (!best || top > best.top || (top === best.top && pieces > best.pieces))) best = { fam, pieces, top };
  }
  if (best) return best.fam;
  const cls = ctx.m?.dungeons?.selectedClass;
  // Сет класса — по справочнику (catalog/armor.js). Ближнему бою и неизвестному классу с сильным луком нужен лучницкий сет
  const byClass = kuudraFamilyForClass(cls);
  const want = byClass === 'TERROR' || ((!byClass || byClass === 'CRIMSON') && ownedBow(ctx)?.top) ? 'TERROR' : byClass || 'CRIMSON';
  return families.includes(want) ? want : families[0];
}

const KUUDRA_DEAL = new WeakMap();
/**
 * Сет брони Kuudra тира target под игрока — один ответ для советов и «Пути»: чей сет (fam), его части (ids), имя с ролью (name) и сколько он
 * стоит (cost; 0 — цены нет или рынка нет). Свой сет (own) поднимают; без него берут готовый или собирают из частей тиром ниже, что дешевле
 * (kuudra-upgrade.js). Цену чужого сета вместо своего не берём: Hot Fervor на Auction House бывает не найти вовсе
 */
export function kuudraDeal(ctx, target, l = LADDERS.ladders.find(x => x.kind === 'kuudra-armor')) {
  if (!KUUDRA_DEAL.has(ctx)) KUUDRA_DEAL.set(ctx, new Map());
  const memo = KUUDRA_DEAL.get(ctx);
  if (!memo.has(target)) {
    const set = ownKuudraSet(ctx, l.families), own = set && set.tier < target ? set : null, fam = own?.fam || kuudraFamilyFor(ctx, l.families);
    const plan = kuudraUpgradePlan(ctx, own || { fam, tier: -1 }, target);
    memo.set(target, { fam, own, ids: SLOTS.map(sl => `${KUUDRA_PREFIX[target]}${fam}_${sl}`), name: tierLabel(l, target, fam).name, cost: plan.cost, plan });
  }
  return memo.get(target);
}

/** Тир с понятным именем: для брони Kuudra — сет под игрока (fam), без него — тир без семейства. */
export function tierLabel(l, i, fam = null) {
  const t = l.tiers[i];
  if (l.kind !== 'kuudra-armor') return t;
  if (fam) return { ...t, name: ru`${KUUDRA_RU[t.prefix]}${kuudraFamilyName(fam)} Armor (${KUUDRA_FAMILY_RU[fam] || 'броня Kuudra'})` };
  return t; // название тира без семейства — в справочнике (gear-ladders.json)
}

/** Требование вещи словами плана: «пройди F3 (у тебя пройден F2)», «нужен Catacombs 15 (у тебя 12)» — из проверки calc/item-access */
function needText(ctx, c) {
  const f = /^floor:([FM])(\d)$/.exec(c.key || '');
  if (f) return reqMet(ctx, f[1] === 'M' ? { masterFloor: Number(f[2]) } : { floor: Number(f[2]) }).text || c.text;
  const [, name, need] = /^(.+) (\d+)$/.exec(c.text) || [], [kind, key] = String(c.key || '').split(':');
  const have = key === 'catacombs' ? ctx.m.dungeons?.catacombs?.level : kind === 'slayer' ? ctx.m.slayers?.[key]?.level || 0 : kind === 'skill' ? ctx.m.skills?.[key]?.level : null;
  return need && have != null ? ru`нужен ${name} ${need} (у тебя ${have})` : c.text;
}
/** Оружие класса из ступени, которое советуем: первое, которое игрок уже может взять в Dungeons (требования вещи Hypixel, у обычной вещи —
 * и Catacombs после превращения в Dungeon item), иначе первое по списку. { id, name, note, ok, missing, text } */
function weaponPick(ctx, t) {
  const all = t.ids.map(id => ({ id, ...itemAccess({ id, dungeonized: true }, ctx.m, { items: ctx.opts?.items, where: 'dungeon' }) }));
  const a = all.find(x => x.ok) || all[0];
  return { id: a.id, name: a.id === t.ids[0] ? t.name : ctx.name(a.id), note: t.notes?.[a.id] || t.note, ok: a.ok, missing: a.missing, ...(a.ok ? {} : { text: a.missing.map(c => needText(ctx, c)).join(', ') }) };
}

/** Шаг плана, который открывает оружие класса этой ступени: уровень слеера или скилла, этаж и Catacombs; null — уже открыто */
export function weaponLock(ctx, t) {
  const c = weaponPick(ctx, t).missing[0];
  if (!c) return null;
  const [kind, key] = c.key.split(':');
  if (kind === 'floor') return key[0] === 'M' ? 'dungeon-master' : 'dungeon-cata';
  return key === 'catacombs' ? 'dungeon-cata' : kind === 'slayer' ? tx`slayer-${key}` : kind === 'skill' ? tx`skill-${key}` : null;
}

function tierAccess(ctx, ladder, tier) {
  if (isClassWeapon(ladder)) return weaponPick(ctx, tier);
  const declared = reqMet(ctx, tier.req);
  if (!declared.ok) return declared;
  const ids = tier.ids || (tier.set ? SLOTS.map(s => `${tier.set}_${s}`) : []);
  const access = ids.map(id => {
    const copies = copiesOf(ctx.owned, id);
    const checks = (copies.length ? copies : [{ id }]).map(it => itemAccess(it, ctx.m, { items: ctx.opts?.items }));
    return checks.find(c => c.ok) || checks[0];
  });
  const missing = tier.ids && access.some(c => c.ok) ? [] : access.flatMap(c => c.missing);
  return missing.length ? { ok: false, text: tx`нужно: ${[...new Set(missing.map(r => r.text))].join(', ')}` } : declared;
}

/** Оружие этой ступени у игрока, которое он уже может взять в руки (id), или null; «свои» — и вещи, что советом не идут (also) */
function heldWeapon(ctx, t) {
  return tierOwnIds(t).find(id => ownsItem(ctx.owned, id) && (copiesOf(ctx.owned, id).length ? copiesOf(ctx.owned, id) : [{ id }]).some(it => itemAccess(it, ctx.m, { items: ctx.opts?.items }).ok)) || null;
}
/** Удар мечом внутри Dungeons без звёзд, чар и питомца: статы карточки и игрока, у Dungeon item — с бонусом Catacombs (вики Damage Calculation).
 * null — не меч или статов нет; луки и посохи этой меркой не сравнить */
function dungeonHit(ctx, id, dungeonItem = true) {
  const card = getCatalog()?.items?.[id], w = card?.stats, p = ctx.power?.dungeon;
  if (!p || !(w?.damage > 0) || !/^(LONG)?SWORD$/.test(card.category || '')) return null;
  const k = dungeonItem && card.dungeon ? 1 + cataItemBonus(cataOf(ctx)) / 100 : 1;
  return meleeHit({ weaponDamage: w.damage * k, strength: (p.strength || 0) + (w.strength || 0) * k, critDamage: (p.crit_damage || 0) + (w.critical_damage || 0) * k }).crit;
}
/** Самый сильный свой меч не из списка лестницы (Felthorn Reaper, на первых этажах — Atomsplit Katana): ladderState засчитывает его за ступень,
 * которой он не слабее, — иначе совет «начни с Super Cleaver» менял бы меч на меч слабее. [{ ids, name, score }] или [] */
function offPathMelee(ctx, l) {
  if (l.style !== 'melee' || !ctx.power?.dungeon) return [];
  const path = new Set(l.tiers.flatMap(tierGearIds)), ids = new Set([...ctx.owned.keys()].map(id => id.replace(/^STARRED_/, '')));
  return [...ids].filter(id => !path.has(id)).map(id => ({ ids: [id], name: ctx.name(id), score: dungeonHit(ctx, id, !plainOf(ctx, [id]).length) }))
    .filter(x => x.score && (copiesOf(ctx.owned, x.ids[0]).length ? copiesOf(ctx.owned, x.ids[0]) : [{ id: x.ids[0] }]).some(it => itemAccess(it, ctx.m, { items: ctx.opts?.items }).ok))
    .sort((a, b) => b.score - a.score).slice(0, 1);
}
/** Меч или лук, с которым игрок ходит в Dungeons: со ступени лестницы, а если за неё засчитан свой меч не из списка — он; null — ступени нет */
const mainWeapon = (ctx, l, st) => (st.best < 0 ? null : heldWeapon(ctx, l.tiers[st.best]) || (st.offPath(st.best) ? st.heldTier(st.best).ids[0] : null));
/** Крафт вместо готовой вещи: заметно дешевле (от пятой части), а когда на готовую денег не хватает — и просто дешевле (от 5%): магу с 9 млн
 * Spirit Sceptre за 8,6 млн материалов, а не «копи на 9,9». Коллекция рецепта ещё не открыта (wait) — крафт должен быть дешевле хотя бы вдвое:
 * Hardened Diamond Armor ~31 тыс. против ~457, а не Aspect of the End ~312 против 400. Открывать её днями (long: 25 000 Fig Log на Figstone
 * Splitter) или ковать сутки и дольше (Divan's Armor), когда на готовую деньги есть, — не выгода */
export const craftWins = (ctx, craft, ah) => !!craft && !(craft.long && ah > 0 && ah <= (ctx.liquid || 0))
  && (craft.cost < ah * (craft.wait ? 0.5 : CRAFT_WORTH) || (!craft.wait && ah > (ctx.liquid || 0) && craft.cost < ah * 0.95));
/**
 * Вещи ids у NPC за монеты и обмен (catalog/price.js npcTrade), на все вместе: Hyper Cleaver у Ophelia, Angler Armor у Fishing Merchant — 400 монет,
 * Backwater Armor у Junker Joel — за части Angler Armor и Rusty Coin. Своя вещь уходит в обмен и в цену не входит; продавец, до которого игроку
 * ещё рано (plan/feasible.js sellerOpen), — не в счёт. Без рынка — только за монеты. null — всё это у NPC не взять
 */
export function npcDeal(ctx, ids) {
  const cat = getCatalog();
  if (!cat?.items || !ids.length) return null;
  const o = { own: x => ownsItem(ctx.owned, x), price: ctx.market ? ctx.buy || ctx.price : () => 0, open: (npc, id) => sellerOpen(ctx, npc, id) };
  const all = ids.map(id => npcTrade(id, cat, o)), buys = new Map();
  if (all.some(t => !t)) return null;
  for (const b of all.flatMap(t => t.buys)) { const x = buys.get(b.id); buys.set(b.id, x ? { ...x, count: x.count + b.count, cost: x.cost + b.cost } : b); }
  return { cost: all.reduce((sum, t) => sum + t.cost, 0), steps: all.flatMap(t => t.steps), buys: [...buys.values()], own: [...new Set(all.flatMap(t => t.own))] };
}
/** Как дешевле взять вещи ступени, кроме оружия (для него — weaponDeal): готовыми на Auction House за ah, крафтом (craftWins) или у NPC (npcDeal).
 * { kind: 'ah'|'craft'|'npc', cost, ah, craft?, trade? } или null — цены нет */
function goodsDeal(ctx, ids, ah, craft) {
  const trade = npcDeal(ctx, ids);
  const best = craft && (!ah || craftWins(ctx, craft, ah)) ? { kind: 'craft', cost: craft.cost, ah, craft } : ah ? { kind: 'ah', cost: ah, ah } : null;
  return trade && (!best || trade.cost < best.cost) ? { kind: 'npc', cost: trade.cost, ah, trade } : best;
}
/** Как дешевле взять вещи цели «Пути» без шага советов (недостающие части сета, инструмент, кинжалы) — по тем же правилам. Ответ goodsDeal и
 * craft — крафт, даже если выбран не он: его «Путь» называет вторым способом. null — цены нет */
export function goodsWay(ctx, ids) {
  const ah = sumPrice(ctx, ids), craft = craftDeal(ctx, ids, id => ownsItem(ctx.owned, id), !ah), deal = goodsDeal(ctx, ids, ah, craft);
  return deal && { ...deal, ...(craft ? { craft } : {}) };
}
/**
 * Как дешевле взять оружие: готовое на Auction House, крафт из материалов (craftWins) или покупка у NPC с обменом своей вещи (Ophelia:
 * Super Cleaver + 800 тыс. → Hyper Cleaver, на аукционе ~1,5 млн). Без рынка — только NPC за монеты.
 * { kind: 'ah'|'craft'|'npc', cost, ah, craft?, req?, trade? } или null — цены нет; craft у готовой — материалы дешевле хотя бы на 5%
 */
function weaponDeal(ctx, id) {
  const ah = ctx.market ? ctx.price(id) : 0, trade = npcDeal(ctx, [id]);
  const craft = ah ? craftDeal(ctx, [id], x => ownsItem(ctx.owned, x)) : null;
  let best = ah ? { kind: 'ah', cost: ah, ah, ...(craft && !craft.wait && craft.cost < ah * 0.95 ? { craft: craft.cost } : {}) } : null;
  if (craftWins(ctx, craft, ah)) best = { ...craft, kind: 'craft', ah };
  if (trade && (!best || trade.cost < best.cost)) best = { kind: 'npc', cost: trade.cost, trade, ah };
  return best;
}
/** Что к оружию докупить, без чего оно не работает (Hyperion и Astraea без трёх Wither Scrolls не атакуют), и сколько это стоит:
 * { ids: чего у игрока нет, have: что есть — отдельно или уже на своём Necron's Blade, из которого меч крафтят, cost } */
function addOns(ctx, id) {
  const on = WITHER_SCROLLS.blades.flatMap(b => copiesOf(ctx.owned, b)).flatMap(it => it.upgrades || []).map(u => u.id);
  const all = scrollsFor(id), has = x => ownsItem(ctx.owned, x) || on.includes(x), ids = all.filter(x => !has(x));
  return { ids, have: all.filter(has), cost: ctx.market ? ids.reduce((sum, x) => sum + ctx.price(x), 0) : 0 };
}
/** Во сколько обойдётся оружие ступени целиком: само и то, без чего оно не работает; 0 — цены нет */
const weaponCost = (ctx, t, id = weaponPick(ctx, t).id) => { const d = weaponDeal(ctx, id); return d?.cost ? d.cost + addOns(ctx, id).cost : 0; };
/** Accessory Power, с которым вики советует оружие (справочник, armor-facts.json → accessoryPower), а у игрока меньше: { need, ap, far } или
 * null; far — не хватает больше десятой части: сначала аксессуары, а пока — ступень ниже */
export function powerGap(ctx, id) {
  const need = ACCESSORY_POWER_FACTS.weapons[id], ap = accPower(ctx);
  return need && ap && ap < need ? { need, ap, far: ap < need * 0.9 } : null;
}
/** Сколько часов по справочнику добывать вещь, если это долгая цель (plan/feasible.js farmHours, так же решает «Путь»); 0 — недолгая или
 * неизвестно. Для оружия, у которого нет цены (профиль без рынка, нет лотов): Terminator ~260 ч, Hyperion ~150 ч */
const longHours = (ctx, id) => { const h = farmHours(ctx, id); return h > LONG_FARM_HOURS ? Math.round(h) : 0; };
const FARM = new WeakMap();
/** Без рынка — добывается ли вещь сейчас: путь по справочнику (plan/feasible.js itemPath, так же решает «Путь»): { ok: true } или
 * { ok: false, kind: 'cost'|'odds'|…, reason: «сундук с этой вещью стоит 2,25 млн монет…» } */
function farmPath(ctx, id) {
  if (!FARM.has(ctx)) FARM.set(ctx, new Map());
  const memo = FARM.get(ctx);
  if (!memo.has(id)) {
    memo.set(id, { ok: true }); // повторный вход (itemPath → состояние плана → ladderState) не зацикливается
    try { memo.set(id, itemPath(ctx, id, { market: false, style: 'farm', price: () => 0, liquid: ctx.liquid || 0 })); } catch { /* без справочника не мешаем */ }
  }
  return memo.get(id);
}

/** Самый высокий пройденный этаж Dungeons (−1 — ни одного) */
const topFloor = ctx => Math.max(-1, ...doneFloors(ctx.m?.dungeons?.floors));
/** Без рынка сет — долгий дроп: ни одну его часть не добыть сразу, и первая — дело многих попыток (farmPath, kind odds: Old Dragon Fragment —
 * с Old Dragon, а он в 16% призывов по 8 Summoning Eye). Так же решает «Путь» (feasibility: годится любая часть сета), поэтому Necromancer
 * Lord (шлем — из сундука F6 без долгого дропа) долгим не считается. Совет и «Путь» решают одинаково.
 * Возвращает { reason: причина itemPath («нужен Old Dragon Fragment: …»), why: причина самого ингредиента, via: ингредиент } или '' */
function longDrop(ctx, set) {
  if (ctx.market || !set) return '';
  const rs = SLOTS.filter(sl => getCatalog()?.items?.[`${set}_${sl}`]).map(sl => farmPath(ctx, `${set}_${sl}`));
  return rs.length > 0 && rs.every(r => !r.ok) && rs[0].kind === 'odds' ? { reason: rs[0].reason || 'долгий дроп', why: rs[0].why || '', via: rs[0].via || '' } : '';
}
/** Варианты ступени брони класса: сама ступень (set и altSets) и сеты, которые вики советует наравне (alt с пометкой wiki) — у каждого sets */
const pickVariants = t => [{ ...t, sets: [t.set, ...(t.altSets || [])].filter(Boolean) }, ...(t.alt || []).filter(a => a.wiki).map(a => ({ ...a, sets: [a.set] }))];
/** Путь класса, по которому игрок уже идёт: у него есть сет наравне с пометкой пути (лекарь в Superior Dragon или Necromancer Lord —
 * путь живучести, вики Tutorial: Healer Guide). Возвращает этот сет ({ route, name, where, … }) или null */
const routeOf = (ctx, l) => { for (const t of l.tiers) for (const a of t.alt || []) if (a.wiki && a.route && setPieces(ctx, a.set) >= 3) return a; return null; };
/** Ступень общей лестницы брони (без класса) без рынка, где каждый сет — долгий дроп: не цель, цель — ступень ниже, которая добывается
 * (Superior Dragon: фрагменты с дракона в 4% призывов и с редкого Superior Lost Adventurer — Strong Dragon, а из неё Unstable Dragon).
 * Ступень класса не пропускается: его сет нужен по вики (магу Wise Dragon — «Required»), совет пишет, что это долгий дроп */
const longTier = (ctx, l, i) => !ctx.market && !l.cls && FIGHT_LADDERS.has(l.id) && !!l.tiers[i]?.set && pickVariants(l.tiers[i]).every(v => v.sets.every(s => longDrop(ctx, s)));
/** Какой сет ступени брони советовать (null — саму ступень):
 *  - свой, который наденешь после следующего этажа (лекарь с Necromancer Lord на F5): «пройди этаж и надень свой», а не «купи
 *    промежуточный» — { …, owned: true };
 *  - сет пути, по которому игрок уже идёт (лекарю в Superior Dragon — Necromancer Lord, а не Shadow Assassin: путь живучести);
 *  - без рынка вместо долгого дропа — сет наравне, который добывается (Ironman-танку Holy Dragon вместо Old Dragon: фрагменты Holy падают
 *    с Lost Adventurer в данжах, Old Dragon — с дракона в 16% призывов) */
export function tierPick(ctx, l, i) {
  const t = l.tiers[i];
  if (!t?.set || !FIGHT_LADDERS.has(l.id)) return null;
  const vs = pickVariants(t), next = topFloor(ctx) + 1;
  // у класса — только его сеты (сет ступени или наравне по вики), а не любой засчитанный сет Wither: лучнику Goldor's Armor не цель;
  // без класса — любой сет ступени («надень свой Storm's Armor»)
  const mineOf = v => (l.cls ? [v.set] : v.sets);
  const mine = vs.find(v => v.req?.floor != null && v.req.floor === next && mineOf(v).some(x => setPieces(ctx, x) >= 3));
  const own = mine && mineOf(mine).find(x => setPieces(ctx, x) >= 3);
  if (mine) return { ...mine, set: own, name: getCatalog()?.items?.[`${own}_CHESTPLATE`] ? setName(own) : mine.name, ...(own !== mine.set ? { sets: [own] } : {}), owned: true, by: 'owned' };
  const route = routeOf(ctx, l)?.route, way = route ? vs.slice(1).find(v => v.route === route) : null;
  if (way && !longDrop(ctx, way.set)) return { ...way, by: 'route' };
  // без рынка сет ступени — долгий дроп: сет наравне по вики, иначе другой засчитанный сет ступени, который добывается (лекарю
  // Superior Dragon вместо Strong Dragon; Berserk — Unstable или Young Dragon)
  const long = longDrop(ctx, t.set);
  if (long) {
    const alt = vs.slice(1).find(v => !longDrop(ctx, v.set));
    if (alt) return { ...alt, by: 'long', long };
    const x = vs[0].sets.find(y => y !== t.set && !longDrop(ctx, y));
    return x ? { ...vs[0], set: x, name: setName(x), sets: [x], by: 'long', long } : null;
  }
  return null;
}
/** Вариант ступени — не сама ступень (сет наравне вместо её сета) */
const altPick = (t, p) => !!p && !!t && !p.sets.includes(t.set);
/** Имя ступени в тексте совета («Дальше — …»): сет, который совет на ней выберет (tierPick: Ironman-танку Holy Dragon вместо Old Dragon) */
const tierName = (ctx, l, i) => { const t = l.tiers[i], p = tierPick(ctx, l, i); return p && (p.owned || altPick(t, p)) ? p.name : t.name; };
/** Главный стат класса у сета каждой ступени — того, что она советует (tierPick: без рынка Ironman-танку Holy Dragon вместо Old Dragon);
 * свой сет, который наденешь после следующего этажа, очки ступени не меняет */
const tierScores = (ctx, l) => l.tiers.map((t, i) => { const p = tierPick(ctx, l, i); return classScore(l.cls, (p && !p.owned ? p : t).set); });

const setIds = set => SLOTS.map(sl => `${set}_${sl}`);
/** Части сета ступени i, которых игроку не хватает: без тех, что у него уже есть, и без мест, где его вещь не хуже (armorSlots) */
const missingIds = (ctx, l, i, set) => weakSlots(armorSlots(ctx, l), i).map(sl => `${set}_${sl}`).filter(id => !ownsItem(ctx.owned, id));
/** То же для шага: не хватает ничего (свой сет пока закрыт этажом) — все четыре */
const needIds = (ctx, l, i, set) => { const need = missingIds(ctx, l, i, set); return need.length ? need : setIds(set); };
/** Крафт частей брони: своя часть Wither уходит в рецепт (Wither Chestplate → Goldor's Chestplate) и в цену не входит */
const armorCraft = (ctx, ids, only) => craftDeal(ctx, ids, id => /_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.test(id) && ownsItem(ctx.owned, id), only);
/** Крафт инструмента ступени i (у пары кинжалов — недостающих): своя вещь ступени ниже (Rod of Champions для Rod of Legends) уходит в рецепт и в
 * цену не входит */
const toolCraft = (ctx, l, i, only) => { const below = piecesBelow(l, i); return craftDeal(ctx, tierGoods(ctx, l, i), id => below.has(id) && ownsItem(ctx.owned, id), only); };
/** Готовые вещи на Auction House вместе; 0 — хотя бы у одной цены нет */
const sumPrice = (ctx, ids) => { const all = ids.map(id => ctx.price(id)); return all.every(p => p > 0) ? all.reduce((a, b) => a + b, 0) : 0; };
/**
 * Ступень из частей брони разных мобов (catalog/gear.js isPieces: Slug Boots, Moogma Leggings…): own — что у игрока есть, need — чего не хватает из
 * того, что он уже может надеть, later — части, до уровня которых он не дорос. Место, где у него вещь ступени выше (Thunder Boots), не добираем
 */
function piecesOf(ctx, l, i) {
  const { ids } = l.tiers[i], above = new Set(l.tiers.slice(i + 1).flatMap(tierPieces).filter(id => ownsItem(ctx.owned, id)).map(armorSlot));
  const rest = ids.filter(id => !ownsItem(ctx.owned, id) && !above.has(armorSlot(id))), can = id => itemAccess({ id }, ctx.m, { items: ctx.opts?.items }).ok;
  return { own: ids.filter(id => ownsItem(ctx.owned, id)), need: rest.filter(can), later: rest.filter(id => !can(id)) };
}
/** Какие из них брать сейчас; пока не надеть ни одну — все, что впереди */
const nextPieces = (ctx, l, i) => { const { need, later } = piecesOf(ctx, l, i); return need.length ? need : later; };
/** Какой сет ступени берём: у ступени класса — его (buy: магу Storm's), у ступени из нескольких равных сетов (Mineral / Glacite Armor, Strong /
 * Unstable / Young Dragon) — самый дешёвый, готовый или крафтом, из тех, что игрок уже может надеть; свои части в цену не входят. Без рынка
 * цены не в счёт — первый */
function tierSet(ctx, l, i) {
  const t = l.tiers[i], p = tierPick(ctx, l, i);
  // совет выбрал вместо сета ступени другой (tierPick: свой сет, сет пути, без рынка — сет, который добывается): части и цена — его
  if (altPick(t, p)) return p.set;
  if (t.buy || !t.altSets?.length || !ctx.market) return t.buy || t.set;
  const all = [t.set, ...t.altSets].filter(set => setIds(set).every(id => ctx.price(id) > 0)).map(set => {
    const ids = needIds(ctx, l, i, set), ah = sumPrice(ctx, ids), craft = armorCraft(ctx, ids)?.cost || ah;
    return { set, cost: Math.min(ah, craft), ok: setIds(set).every(id => itemAccess({ id }, ctx.m, { items: ctx.opts?.items }).ok) };
  }).sort((a, b) => Number(b.ok) - Number(a.ok) || a.cost - b.cost);
  return all[0]?.set || t.set;
}

/** Каких вещей пары (isPair) ступени i не хватает: место закрывает и вещь ступенью выше — с Kindlebane Dagger Firedust уже не нужен */
const pairNeed = (ctx, l, i) => l.tiers[i].ids.filter((_, k) => !l.tiers.slice(i).some(t => ownsItem(ctx.owned, t.ids[k])));

/** Индекс лучшего полученного тира (−1 если ничего) и цена тира. */
export function ladderState(ctx, l, opts = {}) {
  const own = t => {
    // оружие класса: есть любая вещь ступени (и та, что советом не идёт), которую игрок уже может взять в руки
    if (isClassWeapon(l)) return !!heldWeapon(ctx, t);
    if (!tierAccess(ctx, l, t).ok) return false;
    if (l.kind === 'kuudra-armor') return l.families.some(f => setPieces(ctx, tx`${t.prefix}${f}`) >= 3);
    // Броня Wither смешивается: Necron + Maxor + Storm… — это один сет с общим бонусом Witherborn. Обычная Wither — ещё не он (isPlainWither).
    // У ступени класса с главным статом (strict: Storm's магу, Goldor's танку) засчитывается только свой сет
    if (t.set && !t.strict && witherFamily(tx`${t.set}_HELMET`)) return witherOwned([...(ctx.owned || [])].filter(([id]) => classWither(id))).slotsCovered >= 3
      || (dungeonLoadout(ctx.m)?.pieces || []).filter(p => classWither(p.item.id)).length >= 3;
    if (t.set) return [t.set, ...(t.altSets || [])].some(s => setPieces(ctx, s) >= 3);
    // части разных мобов — когда есть всё, что игрок уже может надеть: на Fishing 27 это одни Slug Boots, а на 28 — ещё и Moogma Leggings
    if (isPieces(t)) { const p = piecesOf(ctx, l, l.tiers.indexOf(t)); return p.own.length > 0 && !p.need.length; }
    if (isPair(t)) return !pairNeed(ctx, l, l.tiers.indexOf(t)).length;
    return tierOwnIds(t).some(id => ownsItem(ctx.owned, id));
  };
  // ступень класса (classLadder) засчитывает и прежний сет этой ступени (alt): лучник в Superior Dragon уже на первой ступени
  const tierOwned = t => own(t) || (t.alt || []).some(own);
  // Класс с главным статом (маг — Intelligence, танк — EHP с книгами и бонусом сета, classScore; classLadder → swaps): сет не со своего
  // пути, который у игрока есть, засчитан за самую высокую ступень, которую он не хуже по этому стату с запасом COVER (танку Superior
  // Dragon, EHP ≈6 410, — за Old Dragon, 6 840; Shadow Assassin, 5 280, — нет: Old Blood усиливает Growth и Protection на Old Dragon);
  // не дотягивает и до первой — он для «X → Y» и объяснения (Shadow Assassin у мага: Intelligence 0 против 350). Очки ступени — сета,
  // который она советует (tierScores). Мечи классов — так же, по удару в Dungeons (offPathMelee), без допуска
  const melee = isClassWeapon(l) ? offPathMelee(ctx, l) : [];
  const scores = melee.length ? l.tiers.map(t => dungeonHit(ctx, t.ids[0])) : l.cls ? tierScores(ctx, l) : [];
  const offs = melee.length ? melee : (l.swaps || []).filter(s => own(s)).map(s => ({ ...s, score: classScore(l.cls, s.set) }));
  const cover = new Map();
  for (const s of offs) {
    if (s.score == null) continue; // без справочника не засчитываем
    let c = -1;
    scores.forEach((v, i) => { if (v != null && s.score >= v * (melee.length ? 1 : COVER)) c = i; });
    if (c >= 0 && !(cover.get(c)?.score >= s.score)) cover.set(c, s);
  }
  /** Какой сет ступени у игрока на самом деле: сама ступень, засчитанный прежний сет или сет не со своего пути (для «X → Y» и «старое можно продать») */
  const heldTier = i => {
    const t = l.tiers[i], id = t && isClassWeapon(l) && heldWeapon(ctx, t);
    if (id) return id === t.ids[0] ? t : { ...t, name: ctx.name(id) }; // «Livid Dagger → Bouquet of Lies», а не «Giant Cleaver → …»
    if (t && i === mix) { const ids = SLOTS.map(sl => (slots[sl]?.rank < i && slots[sl].part) || slots[sl]?.id).filter(Boolean); return { ...t, set: null, altSets: null, alt: null, ids, name: mixName(ctx, ids) }; }
    if (t && isPieces(t) && own(t)) { const mine = piecesOf(ctx, l, i).own; return mine.length < t.ids.length ? { ...t, name: partsList(ctx, mine) } : t; }
    // свой сет, засчитанный за ступень первой брони по статам (byStats): «Old Dragon Armor → Superior Dragon Armor». byStats — продать его шаг не
    // зовёт: сет не из лестницы, своё дело у него шаг не знает
    if (t && i === byStats?.i) return { ...t, set: byStats.set, altSets: null, alt: null, name: setName(byStats.set), byStats: true };
    const h = (t && !own(t) && ((t.alt || []).find(own) || cover.get(i))) || t;
    // «Young Dragon Armor → …», а не «Strong / Unstable / Young Dragon Armor → …»
    const mine = h?.altSets?.length ? [h.set, ...h.altSets].find(x => setPieces(ctx, x) >= 3 && getCatalog()?.items?.[`${x}_CHESTPLATE`]) : null;
    return mine ? { ...h, name: setName(mine) } : h;
  };
  const tierPrice = t => {
    if (isClassWeapon(l)) return weaponCost(ctx, t);
    if (l.kind === 'kuudra-armor') return kuudraDeal(ctx, l.tiers.indexOf(t), l).cost;
    if (t.set || isPieces(t) || isPair(t)) return sumPrice(ctx, tierGoods(ctx, l, l.tiers.indexOf(t)));
    const ps = (t.ids || []).map(id => ctx.price(id)).filter(Boolean);
    return ps.length ? Math.min(...ps) : 0;
  };
  let best = -1, mix = -1;
  l.tiers.forEach((t, i) => { if (tierOwned(t) || cover.has(i)) best = i; });
  // целого сета нет, но ступень закрыта частями разных сетов (armorSlots): лучник в Diamond Necron Head, Necron's Leggings и Maxor's Boots
  const slots = armorSlots(ctx, l);
  if (slots) for (let i = l.tiers.length - 1; i > best && mix < 0; i--) if (mixCovers(slots, i)) mix = i;
  best = Math.max(best, mix);
  // сет не со своего пути, который у игрока есть, но за ступень не засчитан (Shadow Assassin у мага): для «X → Y» и объяснения — самый сильный по стату класса
  const credited = new Set(cover.values());
  const swap = melee.length ? null : offs.filter(s => !credited.has(s)).sort((a, b) => (b.score ?? -1) - (a.score ?? -1))[0] || null;
  // лестницы продолжают друг друга через общую ступень (Superior Dragon — последняя в starter-armor и первая в dungeon-armor):
  // взятая ступень выше общей в другой лестнице закрывает эту лестницу до общей ступени (в Shadow Assassin не советуем Strong Dragon)
  if (!opts.own) for (const [mine, other, j] of linksOf(l)) if (mine > best && ladderState(ctx, other, { own: true }).best > j) best = mine;
  // по пути класса первая броня кончается сетом, с которого начинается «Броня для данжей»: он (или части разных сетов вместо него) уже есть
  if (!opts.own && l.cls && l.id === 'starter-armor' && best < l.tiers.length - 1 && ladderState(ctx, classLadder(ctx, LADDERS.ladders.find(x => x.id === 'dungeon-armor'), l.cls), { own: true }).best >= 0) best = l.tiers.length - 1;
  // первая броня и меч (starter-*): у игрока уже есть боевая вещь того же вида сильнее вершины лестницы (strongerOwned);
  // у класса с главным статом броню сравнивает он сам (cover выше), а не Health и Defense
  if (!opts.own && /^starter-/.test(l.id) && best < l.tiers.length - 1 && !(l.kind === 'armor' && l.swaps) && strongerOwned(ctx, l)) best = l.tiers.length - 1;
  // первая броня: свой боевой сет, который не слабее ступени ниже вершины ни по Health, ни по Defense нагрудника (этап не сравниваем), засчитан
  // за неё. Ironman в Old Dragon не «начинает с Hardened Diamond Armor» (Old Dragon — 450 Health и 500 Defense, Hardened Diamond — 0 и 330), а у
  // игрока без класса в Old, Holy, Wise или Protector Dragon ступень сетов дракона уже взята. Вершину так не засчитываем — только вещью позже по
  // этапу (выше): Holy Dragon по Health и Defense не слабее Superior Dragon, но статов для урона у него нет. У класса с главным статом сеты
  // сравнивает он сам (cover, swap)
  let byStats = null;
  if (!opts.own && l.id === 'starter-armor' && !l.swaps) {
    for (let i = l.tiers.length - 2; i > best && !byStats; i--) { const set = strongerHeld(ctx, l, l.tiers[i], true, true); if (set) byStats = { i, set }; }
    if (byStats) best = byStats.i;
  }
  return { best, tierPrice, tierOwned, heldTier, swap, offPath: i => !!cover.get(i) && heldTier(i) === cover.get(i) };
}

// ---------- Броня из частей разных сетов ----------

const FIGHT_LADDERS = new Set(['starter-armor', 'dungeon-armor']);
const setOf = id => String(id || '').replace(/^STARRED_/, '').replace(/_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/, '');
const SLOT_MEMO = new WeakMap(); // ctx → слоты по лестницам; вещей стало больше или меньше — считаем заново
/**
 * Броня игрока по слотам глазами лестницы брони (classLadder): { HELMET: { id, set, rank, part }, … }. rank — самая высокая ступень, которой вещь
 * под стать: она из сета этой ступени (где сеты Wither смешиваются — любая их часть) или из сета не хуже по главному стату класса; −1 — ниже
 * первой. part — id части, которую вики советует классу вместо части сета (armor-facts.json → classes.parts: Wither Goggles магу, Reaper Mask
 * танку) или Golden/Diamond Head его этажа, если она у игрока есть и внутри Dungeons уже в полную силу (readyIn: обычная Reaper Mask до
 * Catacombs 24 — ещё нет). Вещи не для Dungeons (рыбацкая, шахтёрская броня, Kuudra) — не в счёт.
 * Вики Berserk Guide: «Most people only use 3/4 or 2/4 pieces of Necron's Armor», остальное — Diamond Necron Head, Maxor's Boots и Skeleton
 * Master Chestplate: целого сета у такого игрока нет, но первая ступень ему уже не нужна. null — без справочника или лестница не эта.
 */
function armorSlots(ctx, l) {
  const cat = getCatalog();
  if (!cat?.items || !ctx.m || !ctx.owned?.size || !FIGHT_LADDERS.has(l.id)) return null;
  let memo = SLOT_MEMO.get(ctx);
  if (!memo || memo.owned !== ctx.owned || memo.size !== ctx.owned.size || memo.cat !== cat) SLOT_MEMO.set(ctx, (memo = { owned: ctx.owned, size: ctx.owned.size, cat, by: new Map() }));
  if (!memo.by.has(l)) memo.by.set(l, rankSlots(ctx, l, cat));
  return memo.by.get(l);
}
/** Часть сета Wither, сделанного под классы (Necron's, Maxor's, Storm's, Goldor's), и часть обычной Wither: у неё только Health и Defense */
const classWither = id => { const f = witherFamily(id); return !!f && WITHER_FAMILIES[f].for.length > 0; };
const isPlainWither = id => { const f = witherFamily(id); return !!f && !WITHER_FAMILIES[f].for.length; };
/** Внутри Dungeons вещь в полную силу — или станет такой, как только её превратит Malik: она Dungeon item, или Catacombs на превращение уже
 * хватает. Раньше срока превращать нельзя (в Dungeons не наденешь), а обычной бонуса Catacombs нет (вики Dungeon Items) */
const readyIn = (ctx, id) => { const conv = plainOf(ctx, [id]).length ? conversionOf([id], getCatalog()) : null; return !conv || cataOf(ctx) >= conv.cata; };
function rankSlots(ctx, l, cat) {
  const facts = CLASS_GEAR_FACTS[l.cls], sets = l.tiers.map(tierSets), scores = l.cls ? tierScores(ctx, l) : l.tiers.map(() => null);
  const mixed = l.tiers.map((t, i) => !t.strict && sets[i].some(s => witherFamily(`${s}_HELMET`)));
  // обычная Wither — заготовка: Necron's или Goldor's крафтят из неё за 8 фрагментов на часть, поэтому она стоит на ступень ниже них, а не
  // «сначала купи Shadow Assassin»; магу в ней не хватает Intelligence — у него только по числам
  const wither = l.tiers.map((t, i) => sets[i].some(s => witherFamily(`${s}_HELMET`)));
  // рыбацкая броня (Sea Creature Chance) — не броня для данжей, как и в strongerHeld: танк в Shark Scale Armor не «уже в Old Dragon»
  const fishing = set => SLOTS.some(sl => cat.items[`${set}_${sl}`]?.stats?.sea_creature_chance);
  const rankOf = (set, id) => {
    const score = l.cls && SLOTS.every(sl => cat.items[`${set}_${sl}`]) && !fishing(set) ? classScore(l.cls, set) : null, base = facts?.compare !== 'intelligence' && isPlainWither(id);
    return l.tiers.reduce((r, t, i) => (sets[i].includes(set) || (mixed[i] && classWither(id)) || (score != null && scores[i] != null && score >= scores[i] * COVER) ? i : base && wither[i] ? Math.max(r, i - 1) : r), -1);
  };
  const floor = Math.max(0, ...doneFloors(ctx.m.dungeons?.floors)), out = {}; // Golden/Diamond Head этажа ниже пройденного уже не лучше шлема сета
  for (const id of new Set([...ctx.owned.keys()].map(x => x.replace(/^STARRED_/, '')))) {
    const card = cat.items[id], slot = card?.category;
    if (!SLOTS.includes(slot)) continue;
    const copies = copiesOf(ctx.owned, id).filter(it => itemAccess(it, ctx.m, { items: ctx.opts?.items }).ok);
    if (!copies.length) continue;
    const fact = facts?.parts?.find(p => p.id === id && (!p.with || ownsItem(ctx.owned, p.with)) && readyIn(ctx, id)), set = setOf(id);
    const part = (fact && !fact.as) || (facts?.bossHeads && card.labels?.piece?.doubleFloor >= floor) ? id : null;
    const rank = fact?.as ? rankOf(setOf(fact.as)) : rankOf(set, id);
    if (rank < 0 && !part && !card.dungeon?.item && !copies.some(it => typeFromLore(it.lore).dungeon)) continue;
    const cur = out[slot], it = { id, set, rank, part, worn: copies.some(x => x.where === 'Надето'), power: power(card.stats, false) };
    const better = !cur || it.rank > cur.rank || (it.rank === cur.rank && (it.worn > cur.worn || (it.worn === cur.worn && it.power > cur.power)));
    out[slot] = { ...(better ? it : cur), part: cur?.part || part };
  }
  return out;
}
/** Слоты, в которых у игрока нет вещи под стать ступени i; slots нет — все */
const weakSlots = (slots, i) => SLOTS.filter(sl => !slots?.[sl] || (slots[sl].rank < i && !slots[sl].part));
/** Ступень закрыта частями разных сетов: под стать ей три части — или две, а на остальных местах части, которые вики советует вместо сета */
const mixCovers = (slots, i) => { const n = SLOTS.filter(sl => slots[sl]?.rank >= i).length; return n >= 3 || (n >= 2 && !weakSlots(slots, i).length); };
const isSet = set => !!getCatalog()?.items?.[`${set}_CHESTPLATE`];
/** «Shadow Assassin Helmet и Chestplate»: части одного сета одной строкой; части разных мобов — полными именами: «Slug Boots и Moogma Leggings» */
function partsList(ctx, ids) {
  const one = new Set(ids.map(setOf)).size < 2, [a, b, c, d] = ids.map((id, k) => (k && one ? ctx.name(id).split(' ').pop() : ctx.name(id)));
  return d ? (one ? setName(setOf(ids[0])) : ru`${a}, ${b}, ${c} и ${d}`) : c ? ru`${a}, ${b} и ${c}` : b ? ru`${a} и ${b}` : a;
}
/** «Shadow Assassin Leggings и Boots, Reaper Mask»: части каждого сета вместе, отдельные вещи — своими именами */
function itemsText(ctx, ids) {
  const by = new Map();
  for (const id of ids) { const k = isSet(setOf(id)) ? setOf(id) : id; by.set(k, [...(by.get(k) || []), id]); }
  return [...by.values()].map(x => partsList(ctx, x)).join(', ');
}
/** «Necromancer Lord + Old Dragon» — из чего собрана броня: сет, от которого есть три части, — его имя (Adaptive Armor), меньше трёх частей
 * одного сета — сами части (Wise Dragon Leggings и Boots) */
function mixName(ctx, ids) {
  const sets = [...new Set(ids.map(setOf))], one = sets.find(x => isSet(x) && ids.filter(id => setOf(id) === x).length >= 3);
  if (one || sets.length < 2) return one ? setName(one) : partsList(ctx, ids);
  return sets.map(x => (isSet(x) ? setName(x).replace(/ Armor$/, '') : ctx.name(x))).join(' + ');
}
/**
 * Переход на ступень i по частям: { ids — каких частей сета не хватает, own — свои части под стать ступени, они остаются, parts — свои вещи,
 * которые вики советует вместо части сета (Reaper Mask), gone — части прошлых сетов, которые игрок снимет, lone — одиночные вещи для Dungeons
 * на этих местах (Bonzo's Mask, Revived Heart), soon — части класса, которые Malik превратит позже (Reaper Mask до Catacombs 24): { id, cata } }.
 * У лестниц, где слоты не сравниваем (armorSlots: шахтёрская, фермерская броня), — только части самого сета
 */
function fillTier(ctx, l, i, set) {
  const slots = armorSlots(ctx, l) || {}, ids = needIds(ctx, l, i, set), at = sl => `${set}_${sl}`, cat = getCatalog();
  const need = SLOTS.filter(sl => ids.includes(at(sl))), rest = SLOTS.filter(sl => !need.includes(sl)), fits = sl => slots[sl]?.rank >= i;
  return {
    ids, own: rest.filter(sl => fits(sl) || ownsItem(ctx.owned, at(sl))).map(sl => (fits(sl) ? slots[sl].id : at(sl))),
    parts: rest.filter(sl => !fits(sl) && !ownsItem(ctx.owned, at(sl)) && slots[sl]?.part).map(sl => slots[sl].part),
    gone: need.map(sl => slots[sl]?.id).filter(id => id && isSet(setOf(id))),
    lone: FIGHT_LADDERS.has(l.id) ? [...(ctx.owned?.keys() || [])].filter(id => { const c = cat?.items?.[id]; return c?.dungeon && need.includes(c.category) && !isSet(setOf(id)); }) : [],
    soon: (FIGHT_LADDERS.has(l.id) && inDungeons(ctx.m) && CLASS_GEAR_FACTS[l.cls]?.parts || []).filter(p => ownsItem(ctx.owned, p.id) && need.includes(cat?.items?.[p.id]?.category) && !readyIn(ctx, p.id))
      .map(p => ({ id: p.id, cata: conversionOf([p.id], cat).cata })),
  };
}

const COMBAT_ROLES = new Set(['melee', 'tank', 'mage', 'archer', 'healer']);
/** Сет, в котором класс зачищает, пока свой надевает на босса (armor-facts.json → classes.<класс>.clearWith; танку — сет Berserk, Archer или
 * Mage, вики Tutorial: Tank Guide): сет на пути этих классов (Shadow Assassin, Wise Dragon…) или сет Wither для них (Maxor's — лучнику и
 * Berserk). Такой сет танк оставляет, даже если сет его пути сильнее: не продавать и улучшать дальше */
const clearingSet = (cls, set) => {
  const by = (CLASS_GEAR_FACTS[cls]?.bossOnly && CLASS_GEAR_FACTS[cls].clearWith) || [];
  return !!set && by.length > 0 && (by.some(k => (CLASS_GEAR_FACTS[k]?.armor || []).some(([chest]) => chest === `${set}_CHESTPLATE`)) || (WITHER_FAMILIES[set]?.for || []).some(k => by.includes(k)));
};
const STAGE_ORDER = ['novice', 'early', 'mid', 'late', 'endgame'];
// меч сильнее вершины, если не слабее ни по Damage, ни по Strength (Aspect of the Dragons 225/100 против Aspect of the End 100/100)
const strongerWeapon = (st, tops) => tops.every(t => (st?.damage || 0) >= (t?.damage || 0) && (st?.strength || 0) >= (t?.strength || 0));
// сила вещи по статам справочника: оружие — Damage + Strength, броня — Health + Defense (у нагрудника)
const power = (st, weapon) => (weapon ? (st?.damage || 0) + (st?.strength || 0) : (st?.health || 0) + (st?.defense || 0));
/** У игрока есть боевая вещь того же вида, что вершина стартовой лестницы, позже по этапу справочника и не слабее по статам; меч — боевой (melee), броня — сетом (Aspect of the Dragons у игрока — Aspect of the End уже не «следующий шаг»).
 * Рыбацкая броня (Sea Creature Chance) и вещи Rift (свои статы) не в счёт. top — с какой ступенью сравнить, anyStage — без сравнения по этапу. */
function strongerOwned(ctx, l, top = l.tiers[l.tiers.length - 1], anyStage = false) {
  return !!strongerHeld(ctx, l, top, anyStage);
}
/** То же, что strongerOwned, но что именно: сет брони (OLD_DRAGON; из нескольких — самый сильный нагрудник) или id меча; null — такой вещи нет.
 * each — броня не слабее и по Health, и по Defense нагрудника по отдельности (Hardened Diamond — одна Defense: Revenant Armor с Health 180 и
 * Defense 70 по сумме «сильнее», но заведомо не сильнее) */
function strongerHeld(ctx, l, top = l.tiers[l.tiers.length - 1], anyStage = false, each = false) {
  const items = getCatalog()?.items;
  if (!items) return null;
  const weapon = l.kind === 'weapon';
  const topIds = (top.ids || (top.set ? [`${top.set}_CHESTPLATE`] : [])).filter(x => items[x]);
  const topStage = Math.min(...topIds.map(x => STAGE_ORDER.indexOf(items[x].labels?.stage?.from)).filter(x => x >= 0));
  const topPower = Math.max(0, ...topIds.map(x => power(items[x].stats, weapon)));
  if (!Number.isFinite(topStage) || !(topPower > 0)) return null;
  const cat = weapon ? (l.style === 'bow' ? 'BOW' : 'SWORD') : 'CHESTPLATE';
  let found = null, foundPower = -1;
  for (const id of ctx.owned.keys()) {
    const it = items[id];
    if (it?.category !== cat || !(it.labels?.role || []).some(r => (weapon ? r === 'melee' || r === 'archer' : COMBAT_ROLES.has(r)))) continue;
    if (it.stats?.sea_creature_chance || Object.keys(it.stats || {}).some(k => /^rift_/.test(k))) continue;
    if (!anyStage && STAGE_ORDER.indexOf(it.labels?.stage?.from) <= topStage) continue;
    if (weapon ? !strongerWeapon(it.stats, topIds.map(x => items[x].stats)) : power(it.stats, false) < topPower) continue;
    if (each && topIds.some(x => ['health', 'defense'].some(k => (it.stats?.[k] || 0) < (items[x].stats?.[k] || 0)))) continue;
    if (weapon) return id;
    // броня — сетом: нагрудник и ещё хотя бы две части того же сета (одна часть в сундуке не заменяет первую броню)
    const pre = id.replace(/_CHESTPLATE$/, '');
    if (['HELMET', 'LEGGINGS', 'BOOTS'].filter(x => ctx.owned.has(`${pre}_${x}`)).length < 2) continue;
    if (power(it.stats, false) > foundPower) { found = pre; foundPower = power(it.stats, false); }
  }
  return found;
}
/** Общие ступени лестницы с другими лестницами того же вида: [индекс здесь, другая лестница, индекс там] */
const LINKS = new WeakMap(); // по самой лестнице: у варианта класса (classLadder) свои ступени
const tierKeys = t => [...tierOwnIds(t), ...[t.set, ...(t.altSets || [])].filter(Boolean).map(x => `set:${x}`)];
function linksOf(l) {
  if (!LINKS.has(l)) {
    const out = [];
    // оружие классов Dungeons друг друга не закрывает: Dark Claymore у лучника — не Juju Shortbow, хотя обе вещи есть в двух лестницах
    if (!isClassWeapon(l)) l.tiers.forEach((t, i) => {
      const ids = new Set(tierKeys(t));
      for (const o of LADDERS.ladders) {
        if (o.id === l.id || o.kind !== l.kind || isClassWeapon(o)) continue;
        o.tiers.forEach((u, j) => { if (tierKeys(u).some(x => ids.has(x))) out.push([i, o, j]); });
      }
    });
    LINKS.set(l, out);
  }
  return LINKS.get(l);
}

/** Лучший лук игрока из лестницы лучника: { idx, name } или null. Лук — отдельный стиль игры, не замена мечу */
function ownedBow(ctx) {
  const l = LADDERS.ladders.find(x => x.style === 'bow');
  if (!l) return null;
  const { best } = ladderState(ctx, l);
  if (best < 0) return null;
  const id = tierOwnIds(l.tiers[best]).find(x => ownsItem(ctx.owned, x));
  return { idx: best, name: id ? ctx.name(id) : l.tiers[best].name, top: best >= l.tiers.length - 2 }; // top — Juju Shortbow и выше
}

/**
 * Заменяет ли игроку лук меч этой лестницы: босс принимает стрелы, и есть Juju Shortbow или лук сильнее. Revenant Horror к стрелам иммунен, а
 * Inferno Demonlord пробивают только кинжалы своей Attunement (slayer-facts.json damage) — там меч нужен и лучнику.
 */
export function bowInstead(ctx, ladderId) {
  const l = LADDERS.ladders.find(x => x.id === ladderId && x.cat === 'Slayers' && x.style === 'melee'), boss = l?.tiers.find(t => t.req?.slayer)?.req.slayer;
  return !!boss && slayerRole(boss, 'archer') === 'archer' && !!ownedBow(ctx)?.top;
}

// Этаж, после победы на котором сет можно надеть, — из требований вещи (данные Hypixel, calc/item-access): «Catacombs Floor VI» → 6
const NO_FLOORS = { dungeons: { floors: {}, masterFloors: {} } };
const wearFloor = chest => Number(itemAccess({ id: chest }, NO_FLOORS).missing.map(c => /^floor:F(\d)$/.exec(c.key || '')?.[1]).find(Boolean)) || null;
// лестницы классов — на каждый справочник свои (статы сетов берутся из него); без справочника — общий ключ
const CLASS_LADDERS = new WeakMap(), NO_CATALOG = {};
/** Статы сета брони по справочнику: сумма четырёх частей (без звёзд, reforge и чар) и то, что они дают классу внутри Dungeons (Adaptive Armor:
 * магу ещё 200 Intelligence) */
const setTotals = (set, cls) => {
  const items = getCatalog()?.items || {}, extra = Object.entries(classPieceStats(set, cls));
  const t = {};
  for (const sl of SLOTS) { const st = items[`${set}_${sl}`]?.stats; if (st) for (const [k, v] of [...Object.entries(st), ...extra]) t[k] = (t[k] || 0) + v; }
  return t;
};
/** Статы сета есть в справочнике хотя бы у одной части: без них сравнивать нечем (null, а не 0 — иначе любой сет «не хуже» ступени) */
const knownStats = set => { const items = getCatalog()?.items; return !!items && SLOTS.some(sl => items[`${set}_${sl}`]?.stats); };
// Сет не со своего пути засчитывается за ступень, если по главному стату класса он не хуже 90% её сета. Это допуск, а не факт игры:
// на настоящих вещах звёзды, reforge, Hot Potato и камни меняют статы сильнее, а база игрока сдвигает соотношения (танку Superior Dragon
// без базы 0,94 от Old Dragon, с базой — 1,01). Сеты у границы (Storm's и Maxor's — 0,897) закреплены тестом class-armor
export const COVER = 0.9;
/** Книги, с которыми сравниваются сеты по живучести: главные чары брони справочника (gear-enchant-facts.json → sets.armor.core —
 * Protection и Growth) на уровне книги с Anvil (combineMax, V), у которых справочник знает стат за уровень (stat, perLevel) */
const coreBooks = () => (gearEnchantSet('armor')?.core || []).map(k => gearEnchant(k)).filter(e => e?.stat && e.perLevel?.length && e.combineMax);
/** Health и Defense сета для сравнения танку: статы справочника (и то, что части дают классу внутри Dungeons, setTotals) + книги coreBooks на
 * каждой части + бонус сета (armor-facts.json → setStats: Old Blood усиливает Growth и Protection, Superior Blood +5% к боевым статам). Оба
 * сета считаются Dungeon item с одинаковыми звёздами: бонус Catacombs и звёзды тогда множат их одинаково. Обычный сет (Old Dragon) таким
 * становится только после превращения у Malik: без него бонуса Catacombs нет (вики Dungeon_Items) и в данже он слабее Shadow Assassin.
 * Базу игрока не прибавляем: в данже бонус Catacombs множит статы вещей, а базу нет, поэтому без неё сравнение ближе к данжу; соотношения
 * база сдвигает — для этого допуск COVER */
function setWithBooks(set, cls) {
  const items = getCatalog()?.items || {}, t = setTotals(set, cls), sb = SET_STATS[set] || {}, books = coreBooks();
  const pieces = SLOTS.filter(sl => items[`${set}_${sl}`]).length;
  const s = { health: t.health || 0, defense: t.defense || 0 };
  for (const e of books) if (e.stat in s) s[e.stat] += pieces * (e.perLevel[e.combineMax - 1] + (sb.enchantPerLevel?.[e.key] || 0) * e.combineMax);
  if (sb.allStats) for (const k of Object.keys(s)) s[k] *= 1 + sb.allStats;
  return { health: Math.round(s.health), defense: Math.round(s.defense), ehp: ehp(s.health, s.defense).normal, books, bonus: sb };
}
/** Главный стат класса у сета (armor-facts.json → classes.compare): магу — Intelligence справочника, танку — EHP из Health и Defense с
 * книгами и бонусом сета (setWithBooks); null — у класса сравнения нет */
export function classScore(cls, set) {
  const how = CLASS_GEAR_FACTS[cls]?.compare;
  if (!how || !set || !knownStats(set)) return null;
  return how === 'ehp' ? setWithBooks(set, cls).ehp : setTotals(set, cls)[how] || 0;
}
/** Что бонус сета прибавил к числам: «Old Blood усиливает эти чары», «Superior Blood: +5% к боевым статам» (вики Superior_Dragon_Armor:
 * «Increases all Combat stats by 5%»; здесь — к статам сета, без базы игрока) */
const bonusNote = b => (b.enchantPerLevel ? ru`; ${b.bonus} усиливает эти чары` : b.allStats ? ru`; ${b.bonus}: +${Math.round(b.allStats * 100)}% к боевым статам` : '');
/** Почему сет другой роли не подходит классу — числами справочника: «Магу урон способностей даёт Intelligence: у X +350, у Y 0»;
 * танку — EHP сета с чарами: «EHP сета с Protection V и Growth V на всех частях (без звёзд и бонуса Catacombs): у Old Dragon Armor ~6 840…» */
export function classWhy(cls, from, to) {
  const how = CLASS_GEAR_FACTS[cls]?.compare;
  if (!how || !knownStats(to.set) || !knownStats(from.set)) return '';
  if (how === 'intelligence') {
    const a = setTotals(to.set, cls), b = setTotals(from.set, cls);
    return ru` Магу урон способностей даёт Intelligence: у ${to.name} +${a.intelligence || 0}, у ${from.name} ${b.intelligence ? `+${b.intelligence}` : '0'}.`;
  }
  if (how === 'ehp') {
    const a = setWithBooks(to.set, cls), b = setWithBooks(from.set, cls);
    const books = a.books.map(e => tx`${e.name} ${roman(e.combineMax)}`).join(' и ');
    const nums = (x, full) => (full ? ru`~${fmtNum(x.ehp)} (${fmtNum(x.health)} Health и ${fmtNum(x.defense)} Defense${bonusNote(x.bonus)})` : ru`~${fmtNum(x.ehp)} (${fmtNum(x.health)} и ${fmtNum(x.defense)}${bonusNote(x.bonus)})`);
    return books
      ? ru` Танку нужна живучесть. EHP сета с ${books} на всех частях (без звёзд и бонуса Catacombs): у ${to.name} ${nums(a, true)}, у ${from.name} ${nums(b, false)}.`
      : ru` Танку нужна живучесть. EHP сета (без звёзд и бонуса Catacombs): у ${to.name} ${nums(a, true)}, у ${from.name} ${nums(b, false)}.`;
  }
  return '';
}
/** Имя сета брони по справочнику: «Necron's Chestplate» → «Necron's Armor» (без справочника — id) */
// «Golem Armor Chestplate» — Golem Armor, а не «Golem Armor Armor»
export const setName = set => ladderSetName(set) || String(getCatalog()?.items?.[`${set}_CHESTPLATE`]?.name || set).replace(/§./g, '').replace(/( Armor)? Chestplate$/, ' Armor');
/** Сеты из Dungeons, которые сразу Dungeon item (Adaptive, Zombie Soldier, обычная Wither…): целые, без версий за звёзды */
const nativeSets = () => { const items = getCatalog()?.items || {}; return Object.keys(items).filter(id => /_CHESTPLATE$/.test(id) && !/^STARRED_/.test(id) && SLOTS.every(sl => items[`${setOf(id)}_${sl}`]?.dungeon?.item)).map(setOf); };
/** Сеты, которые сравниваются по главному стату класса: сеты путей всех классов, ступеней первой брони и брони для данжей и вещи из Dungeons */
const scoredSets = () => [...new Set([
  ...Object.values(CLASS_GEAR_FACTS).flatMap(c => c.armor.map(([chest]) => chest.replace(/_CHESTPLATE$/, ''))),
  ...LADDERS.ladders.filter(x => x.id === 'starter-armor' || x.id === 'dungeon-armor').flatMap(x => x.tiers.flatMap(t => [t.set, ...(t.altSets || [])])).filter(Boolean),
  ...nativeSets(),
])];
// ступени оружия, помеченные классами (вершина: берсерку Terminator или Dark Claymore, танку Terminator или Astraea), — только этим классам;
// без класса их нет
const WEAPON_LADDERS = new Map();
function weaponLadder(l, cls) {
  const key = `${l.id}|${cls || ''}`;
  if (!WEAPON_LADDERS.has(key)) WEAPON_LADDERS.set(key, l.tiers.some(t => t.classes) ? { ...l, tiers: l.tiers.filter(t => !t.classes || t.classes.includes(cls)) } : l);
  return WEAPON_LADDERS.get(key);
}
/** Броня по пути класса из справочника (armor-facts.json → classes; вики Tutorial: <класс> Guide) — «Броня для данжей» и «Первая боевая броня».
 * Данжи: ступень общей лестницы (до F5 / F5–F6 / F7) берёт сет класса по этажу, с которого его носят: у танка Old Dragon → Necromancer Lord →
 * Goldor's, у мага Wise Dragon → Storm's (своего сета на F5–F6 у мага нет — ступень убирается); цена ступени — сет класса (buy), а не самый
 * дешёвый сет Wither. Первая броня: Hardened Diamond и первый сет пути класса (магу Wise Dragon, танку Old Dragon, лучнику Unstable Dragon) —
 * вики: Superior Dragon лучнику и берсерку «not worth it», ранний сет мага — Wise Dragon, танка — Old Dragon.
 * У класса без главного стата прежний сет ступени засчитывается за неё (`alt`: лучник в Superior Dragon). У класса с главным статом (compare:
 * маг — Intelligence, танк — EHP) сеты не со своего пути — в `swaps`: ladderState засчитывает такой сет за ступень, которую он не хуже по
 * этому стату, а иначе шаг говорит «X → Y» с числами; Wither — только свой сет (`strict`). Карта (map.js), план (plan/state.js, цель
 * classSet; plan/view.js) видят ту же лестницу. cls — класс, если не класс игрока (цель сета другого класса в плане). Остальные лестницы — как в справочнике */
export function classLadder(ctx, l, cls = ctx?.m?.dungeons?.selectedClass) {
  if (isClassWeapon(l)) return weaponLadder(l, cls);
  if (l.id !== 'dungeon-armor' && l.id !== 'starter-armor') return l;
  const path = CLASS_GEAR_FACTS[cls]?.armor;
  if (!path) return l;
  const cat = getCatalog()?.items ? getCatalog() : NO_CATALOG; // без справочника сравнивать нечем: прежний сет засчитывается
  if (!CLASS_LADDERS.has(cat)) CLASS_LADDERS.set(cat, new Map());
  const cache = CLASS_LADDERS.get(cat), key = `${l.id}|${cls}`;
  if (!cache.has(key)) {
    const how = cat !== NO_CATALOG && CLASS_GEAR_FACTS[cls]?.compare;
    const altPath = CLASS_GEAR_FACTS[cls]?.armorAlt || [], samePath = CLASS_GEAR_FACTS[cls]?.armorSame || [];
    const mine = new Set([...path, ...altPath, ...samePath].map(([chest]) => chest.replace(/_CHESTPLATE$/, '')));
    // сеты не со своего пути — только у класса с главным статом (ladderState сравнивает их числами)
    let swaps = how ? scoredSets().filter(s => !mine.has(s)).map(s => ({ set: s, name: setName(s), strict: true })) : null;
    const note = where => ru`Броня для твоего класса, ${where}`;
    // сеты, которые вики советует классу наравне с сетом пути (armorAlt: танку Holy Dragon вместо Old Dragon, лекарю Necromancer Lord
    // вместо Shadow Assassin), засчитываются за его ступень как прежний сет (alt), у любого класса; where — откуда, route — путь класса
    // ('ehp' — живучесть лекаря). armorSame — и сеты, которые на сет пути не меняют (Adaptive), но целью они не бывают
    const altsOf = chest => altPath.filter(a => a[3] === chest).map(([ch, name, where, , route]) => { const floor = wearFloor(ch); return { set: ch.replace(/_CHESTPLATE$/, ''), name, note: note(where), where, wiki: true, ...(route ? { route } : {}), ...(floor ? { req: { floor } } : {}) }; });
    const sameOf = chest => samePath.filter(a => a[1] === chest).map(([ch]) => { const set = ch.replace(/_CHESTPLATE$/, ''), floor = wearFloor(ch); return { set, name: setName(set), ...(floor ? { req: { floor } } : {}) }; });
    // один сет — один раз: Superior Dragon у лекаря и прежняя ступень, и сет наравне — поля первого (требование Combat 20) + пометки второго
    const withAlt = (t, alt) => { const by = new Map(); for (const x of alt) if (x?.set) by.set(x.set, { ...x, ...(by.get(x.set) || {}) }); return by.size ? { ...t, alt: [...by.values()] } : t; };
    const tiers = [], dropped = [];
    let changed = false;
    if (l.id === 'starter-armor') {
      const [chest, name, where] = path[0], set = chest.replace(/_CHESTPLATE$/, '');
      // путь класса начинается с данжевого сета (такого нет) — общая лестница
      if (wearFloor(chest)) { cache.set(key, l); return l; }
      changed = true;
      tiers.push(l.tiers[0]); // Hardened Diamond: крафт без требований
      const host = l.tiers.find(t => t.set === set);
      const rest = l.tiers.slice(1).filter(t => t !== host);
      // свой сет — ступенью (берсерку и хилеру Strong Dragon как в справочнике), чужие ступени (Strong, Superior) засчитываются
      // за неё у класса без главного стата и сравниваются числами у мага и танка
      tiers.push(withAlt({ ...(host || {}), set, name, note: host?.note || note(where), where, buy: set, ...(host?.req ? { req: host.req } : {}) }, [...(!how ? rest : []), ...altsOf(chest), ...sameOf(chest)]));
    } else {
      // ступень общей лестницы по этажу, с которого носят сет: последняя, чей req.floor не выше
      const tierOf = f => l.tiers.reduce((b, t, i) => ((t.req?.floor || 0) <= (f || 0) ? i : b), 0);
      const own = new Map(path.map(([chest, name, where]) => { const floor = wearFloor(chest); return [tierOf(floor), { set: chest.replace(/_CHESTPLATE$/, ''), name, where, floor, chest }]; }));
      // драконьи сеты первой брони (Strong, Unstable, Young — одна ступень общей лестницы: Health и Defense у них одинаковы) засчитаны и за первую
      // ступень данжей: иначе на Catacombs 14 совет превращает Young Dragon у Malik, а на 15 велит его сменить. Hardened Diamond — ещё нет
      const dragons = how ? [] : (LADDERS.ladders.find(x => x.id === 'starter-armor')?.tiers || []).slice(1);
      l.tiers.forEach((t, i) => {
        const c = own.get(i);
        if (!c) { changed = true; if (t.set) dropped.push(t); return; } // ступень без сета класса (Shadow Assassin у мага) — убирается; сам сет — в swaps
        changed = true;
        // сет Wither своего класса: Necron's лучнику, Storm's магу, Goldor's танку; цена — его, а не самого дешёвого сета Wither.
        // Классу с главным статом засчитывается только свой сет Wither (strict), смешанный Wither — у остальных классов
        if (t.set === c.set || (t.altSets || []).includes(c.set)) {
          tiers.push(withAlt({ ...t, set: c.set, name: c.name, note: note(c.where), where: c.where, buy: c.set, ...(how ? { altSets: [], strict: true } : { altSets: [t.set, ...(t.altSets || [])].filter(x => x !== c.set) }) }, altsOf(c.chest)));
          return;
        }
        tiers.push(withAlt({ set: c.set, name: c.name, note: note(c.where), where: c.where, buy: c.set, ...(c.floor ? { req: { floor: c.floor } } : {}) }, [...(!how && t.set ? [t, ...(c.floor ? [] : dragons.filter(x => x.set !== t.set))] : []), ...altsOf(c.chest), ...sameOf(c.chest)]));
      });
    }
    // без справочника сравнивать нечем: прежний сет ступени засчитан (alt выше), а сет убранной ступени (Shadow Assassin у мага) — для «X → Y» без чисел
    if (!swaps && CLASS_GEAR_FACTS[cls]?.compare && dropped.length) swaps = dropped.map(t => ({ set: t.set, name: t.name, strict: true }));
    cache.set(key, changed ? { ...l, tiers, cls, ...(swaps ? { swaps } : {}) } : l);
  }
  return cache.get(key);
}

/** Тир по карману: цена не больше трёх свободных денег, 15% состояния или 5 млн (без рынка цена не в счёт). Оружие класса — строже: его
 * берут сразу, а не копят (свободные деньги или 15% состояния): пока на Bouquet of Lies не хватает, сначала Hyper или Giant Cleaver */
function affordableTier(ctx, l, st, i) {
  if (isClassWeapon(l)) {
    const id = weaponPick(ctx, l.tiers[i]).id, cost = weaponCost(ctx, l.tiers[i], id);
    if (powerGap(ctx, id)?.far) return false;
    if (!cost) return !longHours(ctx, id) && (ctx.market || farmPath(ctx, id).ok);
    return cost <= Math.max(ctx.liquid || 0, ctx.market ? (ctx.gear?.networth?.total || 0) * 0.15 : 0);
  }
  if (!ctx.market) return true;
  const c = tierCost(ctx, l, st, i);
  return !c || c <= Math.max((ctx.liquid || 0) * 3, (ctx.gear?.networth?.total || 0) * 0.15, 5_000_000);
}
/** Части ступени: у сета — четыре слота каждого его сета, иначе ids */
const tierPieces = t => (t.set ? [t.set, ...(t.altSets || [])].flatMap(s => SLOTS.map(sl => `${s}_${sl}`)) : tierOwnIds(t));
/** Способы вещи в обычной игре по справочнику (способы одного режима — обмен у жителя Stranded — не в счёт) */
const itemSources = (cat, id) => (cat.items[id]?.sources || []).map(sid => cat.sources?.[sid]).filter(s => s && !s.modes);
const isMake = s => s.kind === 'craft' || s.kind === 'forge';
/** Части нижних ступеней лестницы: из них крафтом или в Forge делают ступени выше (Cropie Armor — из Tater Armor, Shark Scale — из Sponge) */
const piecesBelow = (l, i) => new Set(l.tiers.slice(0, i).flatMap(tierPieces));
/** Способ годится сейчас: это не крафт и не Forge, или все нужные ему вещи нижних ступеней у игрока есть */
const usableNow = (s, below, has) => !isMake(s) || (s.inputs || []).every(x => !below.has(x.id) || has(x.id));
/** Вещь можно сделать сейчас: хотя бы один способ годится (способов в справочнике нет — не мешаем) */
const reachableNow = (cat, id, below, has) => { const ss = itemSources(cat, id); return !ss.length || ss.some(s => usableNow(s, below, has)); };
/** Варианты ступени: у сета — части каждого его сета, что есть в справочнике, с именем сета; части разных мобов и пара кинжалов — все вместе; иначе
 * каждая вещь ступени */
const tierVariants = (ctx, cat, t) => (t.set
  ? [t.set, ...(t.altSets || [])].map(s => ({ ids: SLOTS.map(sl => `${s}_${sl}`).filter(id => cat.items[id]), name: setName(s) }))
  : isPieces(t) || isPair(t) ? [{ ids: t.ids.filter(id => cat.items[id]), name: t.name }]
  : (t.ids || []).map(id => ({ ids: [id], name: ctx.name(id) }))).filter(v => v.ids.length);
/** Режим не выпускает с Private Island и из Garden (Stranded; справочник, feature-facts.json → modeAccess) */
const lockedIn = ctx => placeClosed('island:hub', ctx.m.gameMode);
/** Вариант ступени в таком режиме не добыть ни с каким уровнем: все пути какой-то его части — там, куда режим не пускает */
const variantClosed = (ctx, v) => lockedIn(ctx) && v.ids.some(id => farmPath(ctx, id).kind === 'mode');
/** То же про ступень целиком — у каждого её варианта (Stranded: сеты дракона, Divan's Armor из The Forge) */
const tierClosed = (ctx, t) => {
  const vs = lockedIn(ctx) && getCatalog()?.items ? tierVariants(ctx, getCatalog(), t) : [];
  return vs.length > 0 && vs.every(v => variantClosed(ctx, v));
};
/** Ближайшая ступень выше взятой, которую в режиме профиля можно добыть; −1 — такой нет, лестница пройдена */
export const openAbove = (ctx, l, best) => l.tiers.findIndex((t, i) => i > best && !tierClosed(ctx, t));
/** Ступень можно взять без рынка сразу: хотя бы один её вариант делается без вещей нижних ступеней или из своих (справочник, рецепты
 * крафта и Forge). Divan's Drill куют из Titanium Drill DR-X655 — без него не взять; рядом с Topaz Drill KGR-12 (из Gemstone Drill LT-522)
 * есть Titanium Drill DR-X355 с нуля — ступень берётся сразу */
function tierReachable(ctx, l, i) {
  const cat = getCatalog();
  if (!cat?.items || i < 1) return true;
  const below = piecesBelow(l, i), has = id => ownsItem(ctx.owned, id);
  const vs = tierVariants(ctx, cat, l.tiers[i]);
  return !vs.length || vs.some(v => v.ids.every(id => reachableNow(cat, id, below, has)));
}
/** Долгая ступень: у каждого её варианта есть часть, которую выбивать слишком долго (plan/feasible.js itemPath, 'odds'), или все недостающие части
 * вместе — это десятки часов (на Sorrow Armor — 72 Sorrow по 0,4% с Ghost, ~45 часов). Без рынка сначала ступень ниже, до которой ближе (Glacite
 * Armor — по 1% за часть). Броню и оружие для боя этим не меряем: Shadow Assassin и сеты Wither падают на этажах, куда игрок и так ходит */
function oddsTier(ctx, l, i) {
  const cat = getCatalog(), vs = cat?.items && !FIGHT_LADDERS.has(l.id) && !isClassWeapon(l) ? tierVariants(ctx, cat, l.tiers[i]) : [];
  return vs.length > 0 && vs.every(v => v.ids.some(id => ['odds', 'mode'].includes(farmPath(ctx, id).kind)) || variantHours(ctx, v) > LONG_FARM_HOURS);
}
/** Сколько часов добывать недостающие части варианта ступени (справочник, путь добычи) */
const variantHours = (ctx, v) => v.ids.reduce((sum, id) => sum + (ownsItem(ctx.owned, id) ? 0 : farmHours(ctx, id)), 0);
/** Без рынка — часы самого быстрого открытого варианта ступени; 0 — справочник их не знает. Броню и оружие для боя, как и в oddsTier, часами не
 * меряем — тоже 0 */
function tierHours(ctx, l, i) {
  if (!getCatalog()?.items || FIGHT_LADDERS.has(l.id) || isClassWeapon(l) || l.kind === 'kuudra-armor') return 0;
  const hours = tierVariants(ctx, getCatalog(), l.tiers[i]).filter(v => !variantClosed(ctx, v)).map(v => variantHours(ctx, v));
  return hours.length ? Math.min(...hours) : 0;
}
/** Ступень открыта игроку: режим и требования пускают, а крафт не ест того, чего у него нет */
const tierOpen = (ctx, l, i) => !tierClosed(ctx, l.tiers[i]) && tierAccess(ctx, l, l.tiers[i]).ok && tierReachable(ctx, l, i);
/** Без рынка — на ступень i уйдут дни, а открытую ступень между next и ней сделать за часы: сначала она. Sponge Armor — это 614 тыс. Sponge, а
 * Backwater Armor с тем же Sea Creature Chance — 16 Rusty Coin */
const quickerBelow = (ctx, l, i, next) => tierHours(ctx, l, i) >= DAYS_FROM
  && l.tiers.some((t, k) => k >= next && k < i && tierOpen(ctx, l, k) && tierHours(ctx, l, k) < DAYS_FROM);
/** Без рынка — выше есть открытая ступень, на которую уйдёт не больше времени: Sorrow Armor — ~45 часов, а Divan's Armor на HotM 6 — ~34 */
const slowerThanAbove = (ctx, l, i) => tierHours(ctx, l, i) >= DAYS_FROM && l.tiers.some((t, k) => k > i && tierOpen(ctx, l, k) && tierHours(ctx, l, k) <= tierHours(ctx, l, i));
/** Как часто приходит босс, с которого падает ступень (справочник, mob.spawnChance): Superior Dragon — 4% призывов, остальные драконы — по 16%;
 * 1 — от случая не зависит. Без рынка через ступень с более частым боссом не перескакиваем: сначала сет любого из трёх драконов */
function tierSpawn(ctx, l, i) {
  const cat = getCatalog(), from = id => itemSources(cat, id).filter(s => s.kind === 'drop').map(s => cat.nodes?.[`mob:${s.by}`]?.spawnChance || 1);
  const vs = cat?.items ? tierVariants(ctx, cat, l.tiers[i]) : [];
  return vs.length ? Math.max(...vs.map(v => Math.min(1, ...v.ids.map(id => Math.max(0, ...from(id)) || 1)))) : 1;
}
/** Без рынка — что из ступени делать сейчас: вариант из своей вещи нижней ступени (Titanium Drill DR-X555 → DR-X655, а не Jasper Drill
 * из Topaz Drill), а без неё — с нуля (Titanium Drill DR-X355, а не Topaz Drill KGR-12); из равных — тот, что добывается сейчас (Glacite
 * Armor, а не Mineral: Refined Mineral дают только на Mining Fiesta). { id: первая часть, name, eats: крафт съедает свою вещь } или null —
 * выбирать не из чего */
function reachableVariant(ctx, l, i) {
  const cat = getCatalog();
  if (!cat?.items) return null;
  const below = piecesBelow(l, i), has = id => ownsItem(ctx.owned, id);
  const vs = tierVariants(ctx, cat, l.tiers[i]);
  const ok = v => v.ids.every(id => reachableNow(cat, id, below, has)) && !variantClosed(ctx, v);
  // боевую броню шансом не меряем, как и в oddsTier: какой дракон прилетит, такой сет и соберёшь (Strong / Unstable / Young)
  const open = id => { const p = farmPath(ctx, id); return p.ok || (p.kind === 'odds' && FIGHT_LADDERS.has(l.id)); };
  const now = v => ok(v) && v.ids.every(open);
  const eats = v => v.ids.some(id => itemSources(cat, id).some(s => isMake(s) && (s.inputs || []).some(x => below.has(x.id) && has(x.id))));
  // другой вариант, чем первый, — только если первый сейчас не сделать или не добыть
  const pick = vs.find(v => ok(v) && eats(v)) || (vs.length > 1 && !now(vs[0]) ? vs.find(now) || (ok(vs[0]) ? null : vs.find(ok)) : null);
  return pick ? { id: pick.ids[0], name: pick.name, eats: eats(pick) } : null;
}
/** Цель лестницы — самый высокий тир, требования к которому уже выполнены (нет смысла советовать Voidwalker при Enderman 7) и который по
 * карману (Divan's Drill за 2 млрд при 7 млн на руках — не следующий шаг, лучше ближайший тир); следующий за взятым — всегда.
 * Без рынка тир, который крафтят из прошлого, не перескочить: Cropie Armor собирают из Tater Armor, а Cropie падает только в Tater Armor.
 * Ступени, до которых режим не пускает (tierClosed), — не цель и не «следующий» */
function ladderGoal(ctx, l, st) {
  const next = openAbove(ctx, l, st.best);
  for (let i = l.tiers.length - 1; i > st.best; i--) {
    if (tierClosed(ctx, l.tiers[i]) || !tierAccess(ctx, l, l.tiers[i]).ok || !(i === next || affordableTier(ctx, l, st, i))) continue;
    if (!ctx.market && i > next && (!tierReachable(ctx, l, i) || (oddsTier(ctx, l, i) && !oddsTier(ctx, l, next)) || quickerBelow(ctx, l, i, next) || tierSpawn(ctx, l, i) < tierSpawn(ctx, l, next))) continue;
    if (longTier(ctx, l, i)) continue; // без рынка и без класса — не ступень из одних долгих дропов (Superior Dragon)
    return i;
  }
  // ступень над взятой — из одних долгих дропов (только у общей лестницы, longTier): ближайшая открытая выше, которая добывается. Нет такой:
  // свой сет уже есть — шага нет (Ironman в Unstable Dragon не гнать за 240 Superior Dragon Fragment и не советовать продать свой сет);
  // брони нет — она же (совет скажет, что это долгий дроп)
  if (next >= 0 && longTier(ctx, l, next)) {
    for (let i = next + 1; i < l.tiers.length; i++) if (!longTier(ctx, l, i) && !tierClosed(ctx, l.tiers[i]) && tierAccess(ctx, l, l.tiers[i]).ok) return i;
    if (st.best >= 0) return l.tiers.length;
  }
  return next < 0 ? st.best + 1 : next;
}
/** Что взять ради ступени: недостающие части сета, части разных мобов, которые уже можно надеть, оба кинжала пары (или второй), а из вещей на
 * выбор — первую */
const tierGoods = (ctx, l, i) => { const t = l.tiers[i], pair = isPair(t) ? pairNeed(ctx, l, i) : []; return isPieces(t) ? nextPieces(ctx, l, i) : pair.length ? pair : isPair(t) ? t.ids : t.ids ? [t.ids[0]] : needIds(ctx, l, i, tierSet(ctx, l, i)); };
/** Крафт этих вещей: части брони — со своими Wither и частями сета ниже, инструмент — со своим инструментом ступени ниже; ah — цена готовых (0 —
 * лотов нет: кроме крафта, взять негде) */
const goodsCraft = (ctx, l, i, ids, ah) => (l.tiers[i].ids && !isPieces(l.tiers[i]) ? toolCraft(ctx, l, i, !ah) : armorCraft(ctx, ids, !ah));
/** Во сколько обойдётся ступень сейчас — та же цена, что назовёт шаг (goodsDeal): готовая, крафт из материалов, если он выгоднее (Hardened Diamond
 * Armor ~31 тыс. против 457 тыс. на аукционе), или покупка у NPC (Backwater Armor); 0 — цены нет */
function tierCost(ctx, l, st, i) {
  const ah = st.tierPrice(l.tiers[i]);
  if (isClassWeapon(l) || l.kind === 'kuudra-armor') return ah;
  const ids = tierGoods(ctx, l, i);
  return goodsDeal(ctx, ids, ah, goodsCraft(ctx, l, i, ids, ah))?.cost || 0;
}
/** Следующий шаг лестницы: её цель (ladderGoal), а если на цель надо копить — сначала то, на что деньги уже есть: Hardened Diamond Armor за
 * 31 тыс., а Strong Dragon за 2,7 млн — потом. Так — у кого вещи этого вида ещё нет, и у первой брони вообще (сет дракона потом продаётся:
 * Unstable Dragon за 1,4 млн сейчас, а не «копи на Superior за 3,8»). Не хватает и на самое дешёвое — ступень до пятой части цели: на неё
 * накопить быстрее. У остальных лестниц до цели недалеко (меньше двух свободных денег) — тоже только до пятой части: иначе покупка
 * отодвинет саму цель. Без рынка — первая броня: Hardened Diamond делают сразу, на драконов уходят часы. Броня уже не хуже этой ступени
 * есть (Revenant Armor) — остаётся цель. Оружие класса: из своего Flower of Truth крафтят Bouquet of Lies — копим на него (ownPartGoal) */
export function ladderTarget(ctx, l, st = ladderState(ctx, l)) {
  // свой сет ступени выше, который наденешь после следующего этажа (tierPick): цель — он, промежуточный сет не покупать
  for (let i = l.tiers.length - 1; i > st.best; i--) if (tierPick(ctx, l, i)?.owned) return i;
  const goal = ladderGoal(ctx, l, st), first = l.id === 'starter-armor';
  if (isClassWeapon(l)) return Math.max(goal, ownPartGoal(ctx, l, st));
  if ((st.best >= 0 && !first) || goal < 1 || l.kind === 'kuudra-armor') return goal;
  const open = i => tierAccess(ctx, l, l.tiers[i]).ok && !(first && strongerOwned(ctx, l, l.tiers[i], true));
  if (!ctx.market) return first && st.best < 0 && open(0) ? 0 : goal;
  const free = ctx.liquid || 0, need = tierCost(ctx, l, st, goal), near = need * 0.2, cap = first || need > free * 2 ? Math.max(free, near) : near;
  if (!(need > free)) return goal;
  for (let i = goal - 1; i > st.best; i--) { const c = open(i) ? tierCost(ctx, l, st, i) : 0; if (c && c <= cap) return i; }
  return goal;
}

/** Ступени первой брони и брони для данжей (по пути класса), которые советы перескакивают: ниже цели лестницы, а у ненужной уже первой брони
 * (Catacombs 15+ или есть броня сильнее) — все невзятые. План (plan/view.js) их не показывает, чтобы «Путь» и советы не спорили: танку на
 * F6 — сразу Necromancer Lord, а не Old Dragon. Ключи — сеты ступеней (set и altSets); сет, который в другой лестнице ещё цель, остаётся.
 * picked — сеты, которые совет выбрал вместо сета ступени (tierPick: свой сет, сет пути, без рынка — сет, который добывается): их цель
 * «Путь» показывает и не своему классу (Ironman-берсерку Unstable Dragon вместо Strong Dragon — цель лучника). { skip, picked } */
export function armorChoice(ctx) {
  const skip = new Set(), keep = new Set(), picked = new Set();
  const sets = t => [t.set, ...(t.altSets || [])].filter(Boolean);
  // сеты наравне (armorAlt) — тоже цели класса в «Пути» (plan/ladders.js classGoals); на ступени показан один сет: выбранный tierPick
  // или сет самой ступени
  const alts = t => (t.alt || []).filter(a => a.wiki && a.set).map(a => a.set);
  for (const id of ['starter-armor', 'dungeon-armor']) {
    const l0 = LADDERS.ladders.find(x => x.id === id);
    if (!l0) continue;
    const l = classLadder(ctx, l0), st = ladderState(ctx, l);
    if (!relevant(ctx, l)) {
      // лестница пока не советуется (броня для данжей до Catacombs 15): сеты наравне не цели, сеты ступеней — как раньше
      l.tiers.forEach((t, i) => { if (id === 'starter-armor' && i > st.best) sets(t).forEach(x => skip.add(x)); alts(t).forEach(x => skip.add(x)); });
      continue;
    }
    const target = st.best >= l.tiers.length - 1 ? l.tiers.length : ladderTarget(ctx, l, st);
    l.tiers.forEach((t, i) => {
      const pick = i >= target ? tierPick(ctx, l, i) : null, other = altPick(t, pick);
      if (other) pick.sets.forEach(x => picked.add(x));
      // ниже цели — всё; на цели и выше — сеты ступени, кроме выбранного советом (лекарю свой Necromancer Lord вместо Shadow Assassin,
      // Ironman-берсерку Unstable Dragon вместо Strong Dragon: шаг называет его и в «Дальше — …»)
      sets(t).forEach(x => (i < target || (other && !pick.sets.includes(x)) ? skip : keep).add(x));
      alts(t).forEach(x => (other && pick.sets.includes(x) ? keep : skip).add(x));
    });
  }
  return { skip: new Set([...skip].filter(x => !keep.has(x))), picked };
}
/** Сеты первой брони и брони для данжей, которые «Путь» не показывает (armorChoice) */
export const armorSkips = ctx => armorChoice(ctx).skip;

/** Оружие классов (id вещей), которое план не показывает целями: не со своего пути, ниже цели лестницы, другие вещи той же ступени (они в
 * шаге строкой «Или …») и то, что взять уже можно, но пока не по карману (шаг называет его сам: «Дальше — Giant Cleaver»). Остаются цель
 * (weaponPick) и вещи выше неё, закрытые этажом, слеером или Catacombs: план показывает, что их откроет. Кто в Dungeons не ходит — все.
 * И первый меч (Aspect of the End), когда советы его уже не дают: у того, кто ходит в Dungeons, деньги идут на оружие класса. */
export function weaponSkips(ctx) {
  const skip = new Set(), keep = new Set(), route = weaponRoute(ctx);
  const first = LADDERS.ladders.find(l => l.id === 'starter-weapon');
  if (first && !relevant(ctx, first)) for (const t of first.tiers) for (const id of t.ids) skip.add(id);
  for (const l0 of LADDERS.ladders.filter(isClassWeapon)) {
    for (const t of l0.tiers) for (const id of t.ids) skip.add(id);
    if (l0.id !== route) continue;
    const l = classLadder(ctx, l0), st = ladderState(ctx, l);
    if (st.best >= l.tiers.length - 1) continue;
    const target = ladderTarget(ctx, l, st);
    keep.add(weaponPick(ctx, l.tiers[target]).id);
    for (const t of l.tiers.slice(target + 1)) for (const id of t.ids) if (!weaponPick(ctx, { ...t, ids: [id] }).ok) keep.add(id);
  }
  return new Set([...skip].filter(x => !keep.has(x)));
}

/** Взятая ступень лестницы. Кинжалы Blaze могут быть не видны (закрытый API, лежат у друга), но победы на T2+ без них невозможны — значит,
 * первая пара есть: не советуем её купить */
const bestHeld = (ctx, l, st) => (l.id === 'blaze-slayer-weapon' && st.best < 0 && Object.entries(ctx.m.slayers?.blaze?.kills || {}).some(([t, k]) => Number(t) >= 2 && k > 0) ? 0 : st.best);
/** Броня Kuudra тира N надевается только после прохождения Kuudra этого тира (а тир открывает репутация). Пока тир не пройден, улучшать броню
 * рано: к нему ведут шаги «Kuudra» и «Добери репутацию». −1 — улучшать пока нечего */
function kuudraTarget(ctx, l, best) {
  const rep = Math.max(ctx.m.crimson?.barbarianRep || 0, ctx.m.crimson?.mageRep || 0), runs = ctx.m.crimson?.kuudra || {};
  for (let i = Math.min(KUUDRA_REP.filter(r => rep >= r).length - 1, l.tiers.length - 1); i > best; i--) if ((runs[KUUDRA_RUN[i]] || 0) > 0) return i;
  return -1;
}
/** Ступени остальных лестниц (буры, удочки, броня для добычи и рыбалки, оружие против Slayer, броня Kuudra), которые план не показывает целями:
 * ниже цели лестницы (Enderman Slayer 9 — сразу Atomsplit Katana, а не Voidwalker), Final Destination на Enderman Slayer 9, удочки для воды у
 * того, кто уже рыбачит в лаве (relevant), а без рынка — и ступень выше цели, которую делают из недостающей вещи ниже (Divan's Drill из Titanium
 * Drill DR-X655) или добывают дольше, чем открытую следующую (slowerThanAbove). Советы берут пока ступень подешевле, а копить велят на цель
 * (ladderTarget) — ступеней между ними тоже нет. Остаются цель и ступени выше неё: план покажет, чего до них не хватает. Ступень — вещью своей цели
 * (item в plan/graph.js) */
export function ladderSkips(ctx) {
  const skip = new Set();
  for (const l of LADDERS.ladders) {
    if (isClassWeapon(l) || /^(starter-weapon|starter-armor|dungeon-armor)$/.test(l.id)) continue; // weaponSkips, armorSkips
    const st = ladderState(ctx, l), best = bestHeld(ctx, l, st);
    const target = l.kind === 'kuudra-armor' ? kuudraTarget(ctx, l, best) : ladderTarget(ctx, l, { ...st, best });
    const maxed = (l.id === 'ender-slayer-armor' && enderMax(ctx)) || (l.id === 'fishing-rod' && lavaRod(ctx));
    const goal = ctx.market && l.kind !== 'kuudra-armor' ? ladderGoal(ctx, l, { ...st, best }) : target;
    l.tiers.forEach((t, i) => { if (maxed || i < target || (i > target && i < goal) || (!ctx.market && target >= 0 && i > target && ((tierAccess(ctx, l, t).ok && !tierReachable(ctx, l, i)) || slowerThanAbove(ctx, l, i)))) skip.add(tierGoalItem(l, t)); });
  }
  return skip;
}

/** Все недостающие условия — этаж, который у игрока следующий (пройден F2 — Hyper Cleaver после F3 показать можно; пройден F1 — рано) */
function nextFloor(ctx, missing) {
  const top = f => Math.max(0, ...doneFloors(f));
  const F = top(ctx.m.dungeons?.floors), M = top(ctx.m.dungeons?.masterFloors);
  return missing.every(c => { const f = /^floor:([FM])(\d)$/.exec(c.key || ''); return f && Number(f[2]) <= (f[1] === 'M' ? (F >= 7 ? M + 1 : 0) : F + 1); });
}
/** NPC и остров, как их зовут в игре: { who: 'Ophelia', island: 'Dungeon Hub' } */
function sellerOf(npc) {
  const cat = getCatalog(), node = cat?.nodes?.[`npc:${npc}`];
  return { who: String(node?.title || npc).replace(/ \(NPC\)$/, ''), island: node?.island ? placeOfIsland(cat, node.island) : null };
}
/** «У Ophelia в Dungeon Hub: Cleaver (8 тыс.) → Super Cleaver (+80 тыс.) → …»: покупка у NPC с обменом, шаги по порядку (catalog/price.js npcTrade) */
function tradeLine(ctx, { trade, cost, ah }) {
  const { who, island } = sellerOf(trade.steps[trade.steps.length - 1].npc);
  const from = [...trade.own.map(id => ru`${ctx.name(id)} (есть)`), ...trade.buys.map(b => tx`${ctx.name(b.id)} (~${fmtCoins(b.cost)})`)];
  const path = [...from, ...trade.steps.map((x, i) => tx`${ctx.name(x.id)} (${from.length || i ? '+' : ''}${fmtCoins(x.coins)})`)].join(' → ');
  return ru`У ${who}${island ? ru` в ${island}` : ''}: ${path}${trade.steps.length + trade.buys.length > 1 ? ru`, всего ~${fmtCoins(cost)}` : ''}${ah > cost ? ru`; готовый на Auction House ~${fmtCoins(ah)}` : ''}`;
}
/**
 * То же для брони и инструментов, по строке на каждого NPC: «Купить у Fishing Merchant в Hub: Angler Armor — 400 монет», «Обменять у Junker Joel в
 * Backwater Bayou: Angler Armor + Rusty Coin ×16 (~510 тыс.) → Backwater Armor», а если платить надо не один раз — «Всего ~511 тыс.»
 */
function tradeLines(ctx, { trade, cost, ah }) {
  const by = new Map(), sum = list => [...list.reduce((m, x) => m.set(x.id, (m.get(x.id) || 0) + x.count), new Map())];
  for (const x of trade.steps) by.set(x.npc, [...(by.get(x.npc) || []), x]);
  const bill = new Map(trade.buys.map(b => [b.id, b])), pays = [];
  const lines = [...by].map(([npc, steps]) => {
    const { who, island } = sellerOf(npc), at = island ? ru` в ${island}` : '', coins = steps.reduce((n, x) => n + x.coins, 0);
    const gives = sum(steps.flatMap(x => x.gives)), got = itemsText(ctx, steps.map(x => x.id));
    if (coins) pays.push(coins);
    if (!gives.length) return ru`Купить у ${who}${at}: ${got} — ${fmtCoins(coins)} монет`;
    // отдаём: свои вещи, куплённые строкой выше и материалы с рынка
    const mine = gives.filter(([id]) => trade.own.includes(id)).map(([id]) => id), made = gives.filter(([id]) => trade.steps.some(x => x.id === id)).map(([id]) => id);
    const parts = [mine.length ? ru`${itemsText(ctx, mine)} (есть)` : '', made.length ? itemsText(ctx, made) : '', ...gives.filter(([id]) => bill.has(id)).map(([id, n]) => {
      pays.push(bill.get(id).cost);
      return tx`${ctx.name(id)}${n > 1 ? ` ×${n}` : ''} (~${fmtCoins(bill.get(id).cost)})`;
    }), coins ? ru`${fmtCoins(coins)} монет` : ''].filter(Boolean);
    return ru`Обменять у ${who}${at}: ${parts.join(' + ')} → ${got}`;
  });
  const total = pays.length > 1 ? (ah > cost ? ru`Всего ~${fmtCoins(cost)}; готовое на Auction House ~${fmtCoins(ah)}` : ru`Всего ~${fmtCoins(cost)}`) : ah > cost ? ru`Готовое на Auction House ~${fmtCoins(ah)}` : '';
  return [...lines, ...(total ? [total] : [])];
}
/** Меч на первые забеги, пока оружия классов у игрока нет: Super Cleaver у Ophelia без требований (вики Ophelia, Berserk Guide); любому классу —
 * маг и лучник на первых этажах тоже играют с мечом. '' — оружие уже есть */
export function firstWeaponLine(ctx) {
  const all = LADDERS.ladders.filter(isClassWeapon);
  if (all.some(l => ladderState(ctx, classLadder(ctx, l), { own: true }).best >= 0)) return '';
  const id = all.find(l => l.style === 'melee')?.tiers[0].ids[0], deal = id ? weaponDeal(ctx, id) : null;
  return deal?.kind === 'npc' ? ru`Меч на первые забеги — ${ctx.name(id)}, требований у него нет. ${tradeLine(ctx, deal)}` : '';
}
/** Из какой вещи из списка parts крафтят id — по рецептам справочника (крафт и Forge); null — ни из какой */
const craftPart = (id, parts) => itemSources(getCatalog() || { items: {} }, id).filter(isMake).flatMap(x => x.inputs || []).find(x => parts.includes(x.id))?.id || null;
/** Оружие этой лестницы, из которого крафтят вещь id: Flower of Truth для Bouquet of Lies */
const weaponPart = (l, id) => craftPart(id, l.tiers.flatMap(tierGearIds));
/** Вещь ступени, которую крафтят из оружия id (Flower of Truth → Bouquet of Lies): первая со ступени i или null */
const madeFrom = (l, i, id) => l.tiers.slice(i).flatMap(t => t.ids).find(x => craftPart(x, [id])) || null;
/** Ступень, материал которой у игрока уже есть (Flower of Truth для Bouquet of Lies), взять её можно и Accessory Power на неё хватает; −1 — такой
 * нет. Копим на неё: промежуточный Giant Cleaver за 5 млн в рецепт не войдёт (вики Tank Guide о Flower of Truth: «one should seek to upgrade
 * this weapon to the Bouquet of Lies as soon as possible»). Без рынка — только если остальное добывается */
function ownPartGoal(ctx, l, st) {
  for (let i = l.tiers.length - 1; i > st.best; i--) {
    const { id, ok } = weaponPick(ctx, l.tiers[i]), part = ok ? weaponPart(l, id) : null;
    if (part && ownsItem(ctx.owned, part) && !powerGap(ctx, id)?.far && (ctx.market || (!longHours(ctx, id) && farmPath(ctx, id).ok))) return i;
  }
  return -1;
}
/** Дорога через материал: оружие этой лестницы, из которого крафтят вещь up, взять уже сейчас, а докрафтить потом. Берсерк на F6 с 6 млн: Flower
 * of Truth ~2,2 млн, потом Bouquet of Lies ещё ~10 млн. { id, now, then } — цены или null: материала нет, он уже есть, не по карману или сам
 * по себе не оружие (Necron's Blade без свитков) */
function viaPart(ctx, l, up) {
  const id = ctx.market && !scrollsFor(up).length ? weaponPart(l, up) : null;
  if (!id || ownsItem(ctx.owned, id) || ![id, up].every(x => weaponPick(ctx, { ids: [x] }).ok)) return null;
  const now = weaponDeal(ctx, id)?.cost, then = craftDeal(ctx, [up], x => x === id)?.cost;
  return now && then && now <= (ctx.liquid || 0) ? { id, now, then } : null;
}
/** Строки к оружию класса: что взять на свободные деньги, пока копишь; другая вещь ступени, которую игрок тоже может взять; что к вещи
 * докупить (свитки Hyperion); питомец, с которым она раскрывается; подсказка ступени */
function weaponExtras(ctx, l, best, i, pick, cost) {
  const out = [], t = l.tiers[i], free = ctx.liquid || 0;
  // цель взята по состоянию (15%) или по своему материалу, а на руках меньше: пока копишь — то, что в цель войдёт (Flower of Truth), а нет
  // такого — ступень ниже, не дороже пятой части цели: Giant Cleaver за 5 млн отодвинет Bouquet of Lies за 12
  if (ctx.market && pick.ok && cost > free) {
    const part = viaPart(ctx, l, pick.id), mine = weaponPart(l, pick.id);
    if (part) out.push(ru`Пока копишь: ${ctx.name(part.id)} (~${fmtCoins(part.now)}) — потом из этого оружия скрафтишь ${pick.name} (ещё ~${fmtCoins(part.then)})`);
    else if (!mine || !ownsItem(ctx.owned, mine)) for (let k = i - 1; k > best; k--) {
      const p = weaponPick(ctx, l.tiers[k]), c = p.ok ? weaponCost(ctx, l.tiers[k], p.id) : 0;
      if (c && c <= Math.min(free, cost * 0.2)) { out.push(ru`Пока копишь: ${p.name} (~${fmtCoins(c)})`); break; }
    }
  }
  const up = l.tiers.slice(i + 1).flatMap(x => x.ids).map(id => ({ up: id, ...viaPart(ctx, l, id) })).find(x => x.now);
  if (up) out.push(ru`Другой путь: сейчас ${ctx.name(up.id)} (~${fmtCoins(up.now)}), а потом из этого оружия скрафтить ${ctx.name(up.up)} (ещё ~${fmtCoins(up.then)})`);
  for (const id of t.ids) {
    if (id === pick.id || !weaponPick(ctx, { ...t, ids: [id] }).ok) continue;
    const c = ctx.market ? weaponCost(ctx, t, id) : 0, note = t.notes?.[id] || t.note, gap = powerGap(ctx, id), conv = conversionOf([id], getCatalog());
    const line = c ? (addOns(ctx, id).cost ? ru`Или ${ctx.name(id)} (~${fmtCoins(c)} вместе со свитками) — ${note}` : ru`Или ${ctx.name(id)} (~${fmtCoins(c)}) — ${note}`) : ru`Или ${ctx.name(id)} — ${note}`;
    out.push(tx`${line}${gap ? ru`. Вики советует это оружие с Accessory Power от ${fmtNum(gap.need)}, у тебя ${fmtNum(gap.ap)}` : ''}${conv ? ru`. Для Dungeons его превращают у Malik: ${essenceText(ctx, conv)}` : ''}`);
  }
  const plus = addOns(ctx, pick.id);
  if (plus.ids.length) {
    const ps = plus.ids.map(id => ({ id, p: ctx.market ? ctx.price(id) : 0 }));
    out.push(ru`Главная атака Wither Impact появляется только с тремя свитками вместе: ${ps.map(x => tx`${ctx.name(x.id)}${x.p ? tx` (~${fmtCoins(x.p)})` : ''}`).join(', ')}${plus.have.length ? ru` (${plus.have.map(ctx.name).join(', ')} уже есть)` : ''}`);
  }
  // Juju Shortbow и Terminator живут статами (powerGap); не хватает немного — вещь советуем, а аксессуары добирают заодно
  const gap = powerGap(ctx, pick.id);
  if (gap && !gap.far) out.push(ru`Вики советует ${pick.name} с Accessory Power от ${fmtNum(gap.need)}, у тебя ${fmtNum(gap.ap)}: добери аксессуары`);
  if (t.tip && !(t.tipUntil && reqMet(ctx, t.tipUntil).ok)) out.push(t.tip);
  const pet = t.pet && ctx.market && !(ctx.m.pets || []).some(p => p.type === t.pet.split(';')[0]) ? ctx.price(t.pet) : 0;
  if (pet) out.push(ru`${petName(ctx.name(t.pet))} (${RARITY[getCatalog()?.items?.[t.pet]?.rarity] || 'Legendary'}) сейчас от ~${fmtCoins(pet)}: это самый дешёвый лот, а бонус растёт с уровнем до 100-го`);
  return out;
}

/** « Дальше — Juju Shortbow (~13 млн), когда хватит денег»: ступень выше цели, которая уже открыта. Денег на лук бывает достаточно, а Accessory
 * Power — нет (powerGap): тогда ждём его */
function laterText(ctx, l, t, cost) {
  const pick = isClassWeapon(l) ? weaponPick(ctx, t) : null, gap = pick && powerGap(ctx, pick.id), poor = cost > (ctx.liquid || 0);
  const name = pick && addOns(ctx, pick.id).ids.length ? ru`${pick.name} со свитками` : pick?.name || t.name;
  const need = gap?.far ? ru`Accessory Power ${fmtNum(gap.need)} (у тебя ${fmtNum(gap.ap)})` : '';
  const when = !need ? 'когда хватит денег' : poor ? ru`когда хватит денег и наберёшь ${need}` : ru`когда наберёшь ${need}`;
  return ru` Дальше — ${name} (~${fmtCoins(cost)}), ${when}.`;
}
/** Чем часть сета (id) сильнее той, что она сменит (old; null — место пустое), по статам справочника, важным классу: { text — «Health +110,
 * Defense +50», ratio — во сколько раз их сумма больше } */
function partGain(cls, id, old) {
  const items = getCatalog()?.items || {}, a = items[id]?.stats || {}, b = items[old]?.stats || {}, how = CLASS_GEAR_FACTS[cls]?.compare;
  const names = { health: 'Health', defense: 'Defense', strength: 'Strength', critical_damage: 'Crit Damage', intelligence: 'Intelligence' };
  const keys = how === 'intelligence' ? ['intelligence', 'health', 'defense'] : how === 'ehp' ? ['health', 'defense'] : ['health', 'defense', 'strength', 'critical_damage'];
  const sum = x => keys.reduce((n, k) => n + (x[k] || 0), 0);
  return { text: keys.map(k => [k, (a[k] || 0) - (b[k] || 0)]).filter(([, d]) => d > 0).slice(0, 3).map(([k, d]) => `${names[k]} +${fmtNum(d)}`).join(', '), ratio: sum(b) ? sum(a) / sum(b) : Infinity };
}
/**
 * Слабая четвёртая часть: ступень брони закрыта тремя (mixCovers), а на последнем месте пусто или часть прошлого сета — Old Dragon Helmet при
 * трёх частях Necromancer Lord. { id — чего не хватает, old — что она сменит, cost, ah, craft, gain } или null. Часть заметно сильнее прежней
 * (Goldor's Helmet почти не лучше Necromancer Lord Helmet) или стоит мелочь, и на неё уходит не больше пятой части свободных денег, а на пустое
 * место — сколько есть; на следующую ступень денег ещё нет (nextSoon — тогда сразу она). Одиночный шлем для Dungeons (Bonzo's Mask, Spirit
 * Mask) надевают нарочно
 */
function lastPiece(ctx, l, st) {
  if (!ctx.market || !FIGHT_LADDERS.has(l.id) || st.best < 0 || st.offPath(st.best)) return null;
  const slots = armorSlots(ctx, l), weak = slots ? weakSlots(slots, st.best) : [];
  if (weak.length !== 1) return null;
  const set = heldSets(ctx, st.heldTier(st.best))[0] || tierSet(ctx, l, st.best), id = `${set}_${weak[0]}`, old = slots[weak[0]];
  if (!getCatalog().items[id] || ownsItem(ctx.owned, id) || !itemAccess({ id }, ctx.m, { items: ctx.opts?.items }).ok) return null;
  if (old ? !isSet(old.set) || clearingSet(l.cls, old.set) : fillTier(ctx, l, st.best, set).lone.length) return null;
  if (old && !old.worn && fillTier(ctx, l, st.best, set).lone.some(x => copiesOf(ctx.owned, x).some(it => it.where === 'Надето'))) return null;
  const ah = ctx.price(id), craft = armorCraft(ctx, [id]), deal = craft && (!ah || craftWins(ctx, craft, ah)) ? craft : null, cost = deal?.cost || ah;
  const gain = partGain(l.cls, id, old?.id), free = ctx.liquid || 0;
  return cost > 0 && cost <= free * (old ? 0.2 : 1) && (gain.ratio >= 1.15 || cost <= free * 0.05) && !nextSoon(ctx, l, st) ? { id, old: old?.id || null, cost, ah, craft: deal, gain } : null;
}
/** Шаг «добери четвёртую часть» (lastPiece): дешевле и быстрее, чем копить на следующий сет */
function lastPieceStep(ctx, l, st, fix, promised, guide) {
  const name = ctx.name(fix.id), note = st.heldTier(st.best).note || l.tiers[st.best].note;
  const malik = l.cat === 'Dungeons' || l.id === 'starter-armor' ? malikDeal(ctx, [fix.id], l, st.best, promised) : null;
  const way = fix.craft ? craftLine(fix.craft, name, { ah: fix.ah }) : ru`Купить: ${name} — ~${fmtCoins(fix.cost)} на Auction House`;
  return {
    id: tx`gear-${l.id}`, cat: l.cat, priority: ({ 'Dungeons': 70 }[l.cat] ?? 64) + 8, effort: 'монеты',
    title: ru`${l.titleRu}: добери ${name}`,
    why: tx`${fix.old ? ru`Три части уже на месте, слабая — ${ctx.name(fix.old)}.` : 'Три части уже на месте, не хватает одной.'}${fix.gain.text ? ru` С новой: ${fix.gain.text}.` : ''}${guide && fix.craft ? '' : ru` Цена сейчас ~${fmtCoins(fix.cost)}.`}`,
    how: [
      way,
      ...malikLines(ctx, malik, name, l, st.best, false),
      ...(fix.craft?.own?.length ? [ru`В крафт идёт твоя броня: ${itemsText(ctx, fix.craft.own)}. Не продавай её`] : fix.old ? oldGear(ctx, [fix.old], ctx.name(fix.old), false) : []),
    ],
    items: [fix.id], cost: fix.cost, ...(guide ? { way: fix.craft ? way : '' } : {}), payoff: note, link: 'gear', mapNode: tx`ladder:${l.id}:${st.best}`,
  };
}
/** guide — шаг для гайда: way — строка «где взять» (weaponNext, armorNext, ladderNext); цену, которую она уже называет, во второй раз не пишем, а
 * простую покупку на аукционе не повторяем. all — и лестницы, про которые советы пока молчат (relevant) */
export function ladderRules(ctx, add, { ladders = LADDERS.ladders, guide = false, all = false } = {}) {
  const bow = ownedBow(ctx);
  // своя Essence, которую уже обещал шаг «Преврати в Dungeon item» и покупки выше: второй раз «своей хватает» не пишем
  const promised = { ...(malikPlan(ctx)?.need || {}) };
  for (const l0 of ladders) {
    const l = classLadder(ctx, l0);
    if (!all && !relevant(ctx, l)) continue;
    const st = ladderState(ctx, l);
    const { tierPrice } = st, best = bestHeld(ctx, l, st);
    // Пары кинжалов ещё нет: её советует шаг Blaze-слеера («Возьми кинжалы…»), второй шаг про то же не нужен
    if (l.id === 'blaze-slayer-weapon' && best < 0) continue;
    // Inventory API выключен и ни одной вещи лестницы не видно: «начни с …» — догадка, вещь у игрока может быть. Гайд показывает всю лестницу и шаг
    if (!guide && ctx.m.inv?.apiDisabled && best < 0) continue;
    const fix = lastPiece(ctx, l, st);
    if (fix) { add(lastPieceStep(ctx, l, st, fix, promised, guide)); continue; }
    if (openAbove(ctx, l, best) < 0) continue;
    const targetIdx = l.kind === 'kuudra-armor' ? kuudraTarget(ctx, l, best) : ladderTarget(ctx, l, { ...st, best });
    if (targetIdx < 0 || targetIdx >= l.tiers.length) continue; // выше только долгий дроп, а свой сет есть (ladderGoal)
    // Своя броня Kuudra: не «купи», а как улучшить именно её (престиж у кузнеца), с ценой и сравнением с покупкой
    const kuudra = l.kind === 'kuudra-armor' ? kuudraDeal(ctx, targetIdx, l) : null, own = kuudra?.own;
    if (own && own.tier === best) {
      const { plan, cost } = kuudra;
      const from = kuudraSetName(own.fam, own.tier), to = kuudraSetName(own.fam, targetIdx);
      add({
        id: tx`gear-${l.id}`, cat: l.cat, priority: 62 + 8, effort: 'монеты',
        title: plan.cheaper === 'buy' ? ru`Броня Kuudra: ${from} → ${to} (выгоднее купить готовую)` : ru`Улучши свою броню Kuudra: ${from} → ${to}`,
        why: ru`${capFirst(tierLabel(l, targetIdx).note)}. Свой сет не надо менять: каждую часть можно поднять на следующий тир у кузнеца.${cost ? ru` Выйдет ~${fmtCoins(cost)}.` : ''}`,
        how: plan.lines,
        items: [...['ESSENCE_CRIMSON', 'KUUDRA_TEETH'], ...(plan.totals.pearls ? ['HEAVY_PEARL'] : []), ...plan.pieces.map(p => p.id || p.buyId).filter(Boolean)],
        cost: cost || undefined,
        payoff: ru`${to}: больше статов и сильнее бонус сета`,
        link: 'gear',
        mapNode: tx`ladder:${l.id}:${targetIdx}`,
      });
      continue;
    }
    const kfam = kuudra?.fam || null;
    // оружие класса: из ступени — одна вещь, которую игрок может взять (weaponPick), и самый дешёвый способ её получить (weaponDeal)
    const weapon = isClassWeapon(l), pick = weapon ? weaponPick(ctx, l.tiers[targetIdx]) : null, deal = pick ? weaponDeal(ctx, pick.id) : null;
    const held = weapon && best >= 0 ? heldWeapon(ctx, l.tiers[best]) : null;
    // оружие слабее первой ступени (Dragon Shortbow): ступень не взята, но «X → Y» называет его
    const weak = weapon && best < 0 ? l.tiers.flatMap(t => t.weaker || []).find(id => ownsItem(ctx.owned, id)) : null;
    // сет ступени, который советуем (tierPick): свой после следующего этажа, сет пути класса или без рынка — сет наравне вместо долгого дропа
    const tier = tierLabel(l, targetIdx, kfam), choice = weapon ? null : tierPick(ctx, l, targetIdx), owned = !!choice?.owned, other = altPick(tier, choice);
    const heldSet = best >= 0 && !weapon ? heldSets(ctx, st.heldTier(best))[0] : null;
    const next = pick ? { ...l.tiers[targetIdx], ids: [pick.id], name: pick.name, note: l.tiers[targetIdx].from?.[held] || pick.note }
      : other ? { ...tier, set: choice.set, name: choice.name, note: choice.note, buy: choice.set, altSets: [], req: choice.req }
        : { ...tier, note: tier.from?.[heldSet] || tier.note, ...(owned ? { name: choice.name } : {}) };
    const req = tierAccess(ctx, l, next);
    // Своё оружие/броня уже есть, а следующий тир закрыт уровнем слеера, скилла или HotM — покупать его рано.
    // К нему ведёт свой шаг («Revenant Horror 7 → 8 … Откроет: Halberd of the Shredded»), отдельный «Купить» не показываем.
    // Первый тир ветки (best < 0) остаётся целью: с ним понятно, зачем вообще качать слеера.
    // Оружие класса — так же: ждём, пока откроет слеер, скилл или Catacombs; закрытое этажом показываем, только если этот этаж следующий.
    if (best >= 0 && !req.ok && (weapon ? !nextFloor(ctx, req.missing) : lockStepId(next.req))) continue;
    const buyCost = owned ? 0 : deal ? deal.ah || deal.cost : weapon ? 0 : tierPrice(l.tiers[targetIdx]);
    // что у игрока на этой ступени на самом деле: у брони Kuudra — сет под игрока, у ступени класса — засчитанный прежний сет
    const have = best >= 0 ? (l.kind === 'kuudra-armor' ? tierLabel(l, best, kfam) : st.heldTier(best)).name : weak ? ctx.name(weak) : null;
    // сет другой роли у игрока есть, но классу не подходит (Shadow Assassin у мага): «X → Y» и почему — числами справочника;
    // сет не со своего пути, засчитанный за ступень (Shadow Assassin у танка вместо Old Dragon), — тоже с числами
    const cls = l.cls || null;
    const off = best >= 0 && st.offPath?.(best) ? st.heldTier(best) : null, swap = weapon ? null : best < 0 ? st.swap : off;
    // свой меч не из списка (offPathMelee): цель бьёт сильнее него; продать его не зовём — он может быть для слееров
    const stronger = weapon && off && dungeonHit(ctx, pick.id) > off.score;
    // выше цели есть тир, который уже открыт, но пока не по карману (маг после F7 копит на Storm's Armor): назвать его с ценой
    // (у оружия класса — ближайший: после Hyper Cleaver копить на Giant Cleaver, а не сразу на Terminator)
    const above = l.tiers.slice(targetIdx + 1).map((t, k) => targetIdx + 1 + k);
    // первая вещь этого вида куплена на то, что есть (ladderTarget), а копит игрок на цель лестницы: Hardened Diamond Armor → Strong Dragon Armor
    const goal = !weapon && l.kind !== 'kuudra-armor' ? ladderGoal(ctx, l, { ...st, best }) : targetIdx, saving = goal > targetIdx ? goal : null;
    const later = l.kind === 'kuudra-armor' || ((weapon || saving != null) && !ctx.market) ? null : saving ?? (weapon ? above : [...above].reverse()).find(i => tierAccess(ctx, l, l.tiers[i]).ok && !affordableTier(ctx, l, st, i)) ?? null;
    // без рынка цель — начало цепочки крафтов (ladderTarget): открытый тир выше неё крафтится из прошлых, назвать, куда цепочка ведёт
    // (Sorrow Armor после Glacite — не цепочка: его не крафтят из Glacite, до него просто дольше)
    const topOpen = ctx.market || weapon || saving != null || l.kind === 'kuudra-armor' ? null : [...above].reverse().find(i => tierAccess(ctx, l, l.tiers[i]).ok && !tierClosed(ctx, l.tiers[i]) && !longTier(ctx, l, i)) ?? null;
    const chainTo = topOpen != null && !tierReachable(ctx, l, topOpen) ? topOpen : null;
    const then = ctx.market ? null : saving ?? (weapon ? above.find(i => tierAccess(ctx, l, l.tiers[i]).ok) ?? null : chainTo == null ? topOpen : null);
    // танк носит свой сет на босса, а зачищает в сете Berserk, Archer или Mage (вики Tutorial: Tank Guide): такой сет не продавать
    const heldNow = best >= 0 && !weapon ? st.heldTier(best) : swap, keepOld = clearingSet(cls, heldNow?.set) ? heldNow.name : null;
    // сеты, которые вики советует наравне с сетом ступени (armorAlt): «Для живучести вместо Shadow Assassin Armor подходит и Necromancer Lord Armor»;
    // на пути живучести наоборот — сет ступени годится для обоих путей (вики Healer Guide): «Вместо Necromancer Lord Armor подходит и Shadow Assassin Armor»
    const route = choice?.by === 'route' && other ? choice.route : null;
    const altHints = weapon ? [] : route ? (tier.where && setPieces(ctx, tier.set) < 3 ? [ru`Вместо ${next.name} подходит и ${tier.name} (${tier.where})`] : [])
      : owned || other ? [] : (tier.alt || []).filter(a => a.wiki && setPieces(ctx, a.set) < 3)
        .map(a => (a.route === 'ehp' ? ru`Для живучести вместо ${tier.name} подходит и ${a.name} (${a.where})` : ru`Вместо ${tier.name} подходит и ${a.name} (${a.where})`));
    // путь живучести виден по своему сету: «у тебя есть Necromancer Lord Armor (с F6), до него — Superior Dragon Armor»
    const routeOwn = route ? routeOf(ctx, l) : null;
    // Самые важные ветки для текущего этапа среднего профиля — данжи и Kuudra
    const base = ({ 'Снаряжение': 64, 'Dungeons': 70, 'Crimson Isle и Kuudra': 62, 'Slayers': 46, 'Mining': 36, 'Garden': 34, 'Foraging и Galatea': 32, 'Fishing': 30 }[l.cat] ?? 40) - (best < 0 && l.kind !== 'kuudra-armor' && l.cat !== 'Dungeons' ? 6 : 0);
    // ступень из нескольких равных сетов: что покупать или крафтить, называем сетом, к которому относится цена (Glacite, а не «Mineral / Glacite»)
    // без рынка — вещь ступени, которую игрок может сделать сейчас (из своей вещи прошлой ступени или с нуля)
    const via = !ctx.market && !weapon && l.kind !== 'kuudra-armor' && !choice ? reachableVariant(ctx, l, targetIdx) : null;
    // без рынка сет ступени — долгий дроп: у сета наравне, который выбран вместо него, и у самой ступени, когда замены нет (магу Wise Dragon)
    const longOf = weapon ? '' : choice?.by === 'long' && other ? choice.long : !choice && !via && FIGHT_LADDERS.has(l.id) ? longDrop(ctx, tier.set) : '';
    const set = next.set ? (via ? setOf(via.id) : tierSet(ctx, l, targetIdx)) : null, whole = via?.name || (ctx.market && set && !next.buy && next.altSets?.length ? setName(set) : next.name);
    // броня — по частям (fillTier): часть сета у игрока уже есть — «добери Shadow Assassin Helmet и Chestplate», и цена только за них
    // части разных мобов (piecesOf) — те, что игрок уже может надеть; остальные назовём с уровнем
    const pieces = isPieces(next) ? piecesOf(ctx, l, targetIdx) : null;
    const fill = set ? fillTier(ctx, l, targetIdx, set) : pieces ? { ids: nextPieces(ctx, l, targetIdx), own: pieces.own, parts: [] } : null;
    const pair = isPair(next) ? tierGoods(ctx, l, targetIdx) : null, second = pair?.length === 1; // кинжалы Blaze: один из пары уже есть
    const goods = (fill && fill.ids.length < SLOTS.length) || second ? partsList(ctx, fill?.ids || pair) : whole;
    const items = fill ? fill.ids : pair || next.ids || (l.families ? SLOTS.map(s => tx`${next.prefix}${kfam || l.families[0]}_${s}`) : []);
    // меч против слеера при сильном луке (Juju, Terminator): лук и ближний бой — разные стили, меч не обязателен
    const bowAlt = bowInstead(ctx, l.id);
    // Крафт из материалов по живым ценам (справочник, catalog/price.js) выгоднее готовой вещи (craftWins) — шаг «скрафтить»:
    // Hardened Diamond Armor на аукционе ~1,9 млн, а из 24 Enchanted Diamond ~31 тыс.
    const craft = kuudra ? null : weapon ? (deal?.kind === 'craft' ? deal : null) : ctx.market ? goodsCraft(ctx, l, targetIdx, items, buyCost) : null;
    const goodsBy = weapon || kuudra || !items.length ? null : goodsDeal(ctx, next.ids && !pieces && !pair ? [next.ids[0]] : items, ctx.market ? buyCost : 0, craft);
    const crafted = weapon ? craft : goodsBy?.kind === 'craft' ? craft : null;
    // у Hyperion и Astraea цена — вместе со свитками, которых у игрока нет: без них меч не атакует
    const plus = pick ? addOns(ctx, pick.id) : { ids: [], cost: 0 };
    const traded = [deal, goodsBy].find(x => x?.kind === 'npc') || null;
    const cost = weapon ? (deal ? deal.cost + plus.cost : 0) : traded || crafted ? goodsBy.cost : buyCost;
    // готовая вещь по карману, а материалы всё же дешевле (Necron's Armor ~56,8 млн против ~50,8) — называем обе цены; рецепт ещё ждёт
    // коллекцию — только если дешевле вдвое (Figstone Splitter ~3,2 млн против ~1,6)
    const ready = weapon ? deal?.cost : cost, cheaper = weapon ? deal?.craft : craft && craft.cost < buyCost * (craft.wait ? 0.5 : 0.95) ? craft.cost : 0;
    // оружие, которое добывают: сундук не по карману или шанс мал (farmPath) и долгая цель (longHours) — не шаг «сейчас»
    const farm = weapon && req.ok && !deal ? farmPath(ctx, pick.id) : null, hours = weapon && !deal ? longHours(ctx, pick.id) : 0;
    // без рынка рецепт ждёт большую коллекцию (Aspect of the End — 25 000 Ender Pearl) или сырья нужны десятки тысяч: это дни, а не часы
    const coll = !ctx.market && items.length ? craftCollection(ctx, items) : null, farColl = !!coll && (coll.dig > LONG_DIG || coll.raw > LONG_DIG);
    // Accessory Power намного меньше, чем нужно луку: сначала аксессуары
    const gap = weapon && req.ok ? powerGap(ctx, pick.id) : null, early = gap?.far || farm?.ok === false;
    // старая вещь уходит в новую (Super Cleaver → Hyper Cleaver у Ophelia, Flower of Truth → Bouquet of Lies): «можно продать» не пишем;
    // нужна для ступени ещё выше или удобнее новой в своём деле (keep) — «не продавай»
    const spent = held && ([...(traded?.trade.own || []), ...(crafted?.own || [])].includes(held) || (!deal && craftPart(pick.id, [held])));
    const goesTo = held && !spent ? madeFrom(l, targetIdx + 1, held) : null, keep = held && next.keep?.[held];
    const extras = weapon ? weaponExtras(ctx, l, best, targetIdx, pick, cost) : [];
    // превращение у Malik — часть цены: Old Dragon Armor за 1,7 млн и ещё ~1 млн за Essence
    const malik = l.cat === 'Dungeons' || l.id === 'starter-armor' ? malikDeal(ctx, set ? withPlain(ctx, set, items) : items, l, targetIdx, promised) : null;
    const both = cost && malik?.now && malik.bill.cost ? cost + malik.bill.cost : 0;
    // где взять: покупка, крафт, обмен у NPC; без рынка — где добыть (у частей сета один источник)
    const got = !ctx.market && !traded && items.length ? ctx.obtain(via && goods === whole ? via.id : next.ids ? items[0] : items) : null;
    // без рынка сет из крафта — материалы всех нужных частей и откуда каждый падает сейчас (setMaterials: Holy Dragon Fragment ×240 — с Holy Lost Adventurer)
    const mats = !ctx.market && !traded && !via && set && items.length && (!got || got.kind === 'craft') ? setMaterials(ctx, items) : null;
    const matsReq = mats?.req ? ru` (нужно: ${mats.req})` : '';
    const [way, ...ways] = owned && req.ok ? [null] : traded && !weapon && req.ok ? tradeLines(ctx, traded)
      : (pieces || pair) && req.ok && !ctx.market ? items.map(id => ru`Добыть: ${ctx.name(id)} — ${ctx.obtain(id)?.text || 'добыть самому'}`) : [!req.ok ? tx`Сначала выполни требования: ${req.text}.`
      : traded ? tradeLine(ctx, traded)
      : !ctx.market && items.length ? (got?.kind === 'npc' ? ru`Купить у NPC ${got.npcName}: ${goods}`
        : mats ? (goods === whole ? ru`Добыть: ${goods} — скрафтить весь сет: ${mats.text}${matsReq}` : ru`Добыть: ${goods} — скрафтить: ${mats.text}${matsReq}`)
          : ru`Добыть: ${goods} — ${got?.text || 'добыть самому'}`)
      // несколько частей: «Necron's Helmet и Chestplate … готовые»
      : crafted ? craftLine(crafted, goods, { ah: buyCost, mats: buyCost && next.ids && !pieces && crafted.parts?.length ? partsText(ctx, crafted) : '', many: (fill && fill.ids.length > 1 && goods !== whole) || pair?.length > 1 })
      : cost ? (cheaper ? tx`${craft?.forge ? ru`Купить: ${goods} — ~${fmtCoins(ready)} на Auction House или выковать в Forge: материалы ~${fmtCoins(cheaper)}, ${fmtDuration(craft.duration)}` : ru`Купить: ${goods} — ~${fmtCoins(ready)} на Auction House или скрафтить: материалы ~${fmtCoins(cheaper)}`}${craft?.wait && craft.req ? ` (${craft.req})` : ''}` : ru`Купить: ${goods} — ~${fmtCoins(ready)} на Auction House`)
      : ru`Получить: ${goods}`];
    const plain = !weapon && req.ok && ctx.market && !crafted && !traded && !cheaper; // просто купить на аукционе
    const price = !cost || (guide && (deal ? deal.kind !== 'ah' : !weapon && !plain && !both)) ? '' : plus.cost ? ru` Цена сейчас вместе со свитками ~${fmtCoins(cost)}.`
      : both ? ru` Цена сейчас ~${fmtCoins(cost)}, с превращением у Malik ~${fmtCoins(both)}.` : ru` Цена сейчас ~${fmtCoins(cost)}.`;
    const next2 = later != null ? laterText(ctx, l, { ...l.tiers[later], name: tierName(ctx, l, later) }, tierCost(ctx, l, st, later)) : '';
    // с чего переходим: своя вещь ступени, сет не со своего пути (swap), части прошлых сетов (mix: Old Dragon Boots, Adaptive Armor) или первая
    // броня, в которой игрок пришёл в Dungeons
    const gone = fill?.gone || [], mix = gone.length && (best >= 0 ? !heldNow.set : !swap && gone.length >= 3) ? mixName(ctx, gone) : null;
    const worn = best < 0 && !swap && !mix && l.id === 'dungeon-armor' ? wornSet(ctx) : null, from = mix || have || swap?.name || worn?.name;
    // вещи, с которых уходит игрок: оружие, сет или инструмент прошлой ступени. Свои части Wither уходят в крафт новых (used)
    const used = weapon ? [] : traded ? traded.trade.own : ctx.market ? crafted?.own || [] : set ? items.map(id => craftPart(id, SLOTS.map(sl => `WITHER_${sl}`).filter(x => ownsItem(ctx.owned, x)))).filter(Boolean) : [];
    // броня, из которой крафтят ступень выше: маг пока берёт Wise Dragon Armor, а свою обычную Wither бережёт для Storm's Armor
    const kept = set && ctx.market && later != null && l.tiers[later].set ? (armorCraft(ctx, setIds(tierSet(ctx, l, later)))?.own || []).filter(id => !used.includes(id)) : [];
    const was = best >= 0 && !weapon && l.kind !== 'kuudra-armor' ? st.heldTier(best) : null, wasSet = mix ? null : worn?.set || heldSets(ctx, was)[0];
    // меняем только часть прошлой брони (mix, части разных мобов): «можно продать» — про то, что снимем, а не про весь сет
    const swapped = pieces && heldSet ? items.map(id => `${heldSet}_${armorSlot(id)}`).filter(id => ownsItem(ctx.owned, id)) : gone, partly = mix || (pieces && heldSet) || (fill && was && !was.set && !isPieces(l.tiers[best]));
    const stay = heldSet && heldSet === l.tiers[best].set ? l.tiers[best].keepOwn : null; // Backwater Armor: лучшая Treasure Chance
    const oldIds = (weapon ? [held || weak].filter(Boolean) : partly ? swapped.filter(id => !clearingSet(cls, setOf(id))) : wasSet ? setIds(wasSet) : was ? tierOwnIds(was).filter(id => ownsItem(ctx.owned, id)) : []).filter(id => !used.includes(id) && !kept.includes(id));
    add({
      id: tx`gear-${l.id}`, cat: l.cat, priority: base + (req.ok && !early ? 8 : -12) - (hours ? 20 : 0) - (bowAlt ? 15 : 0), effort: cost ? 'монеты' : hours ? 'долго' : farColl ? 'дни' : 'часы',
      title: owned ? ru`${l.titleRu}: надень свой ${next.name}` : fill?.own.length || second || (pieces && from && goods !== whole) ? ru`${l.titleRu}: добери ${goods}` : from ? tx`${l.titleRu}: ${from} → ${via ? via.name : next.name}` : ru`${l.titleRu}: начни с ${via ? via.name : pieces ? goods : next.name}`,
      why: owned ? tx`${capFirst(next.note)}.${req.ok ? '' : ru` Сначала ${req.text}.`}` : tx`${capFirst(next.note)}.${route === 'ehp' ? (have ? ru` Путь живучести (EHP): после ${have} — ${next.name}.` : routeOwn && routeOwn.set !== next.set ? ru` Путь живучести (EHP): у тебя есть ${routeOwn.name} (${routeOwn.where}), до него — ${next.name}.` : ru` Путь живучести (EHP).`) : ''}${longOf ? longNote(ctx, getCatalog()?.items?.[`${tier.set}_CHESTPLATE`] ? setName(tier.set) : tier.name, tier.set, longOf) : ''}${swap ? classWhy(cls, swap, next) : ''}${stronger ? ru` В Dungeons бьёт сильнее, чем ${off.name}.` : ''}${req.ok ? '' : ru` Сначала ${req.text}.`}${gap?.far ? ru` Сначала добери Accessory Power ${fmtNum(gap.need)} (у тебя ${fmtNum(gap.ap)}).` : ''}${hours ? ru` Это долгая цель: добывать около ${hours} ${plural(hours, 'часа', 'часов', 'часов')}.` : ''}${price}${next2}${chainTo != null ? ru` Дальше по цепочке крафтов — до ${tierName(ctx, l, chainTo)}.` : ''}${then != null ? ru` Дальше — ${tierName(ctx, l, then)}.` : ''}`,
      how: [
        gap?.far && ru`Сначала Accessory Power ${fmtNum(gap.need)} (у тебя ${fmtNum(gap.ap)}): вики советует ${next.name} только с ним`,
        ...(kuudra && req.ok ? kuudraFreshLines(ctx, kuudra.plan, next.name) : [way, ...ways]),
        owned && ru`${next.name} у тебя уже есть: надень, когда выполнишь требования`,
        fill?.own.length > 0 && ru`Остальное у тебя уже подходит: ${itemsText(ctx, [...fill.own, ...fill.parts])}`,
        pieces?.need.length > 0 && pieces.later.length > 0 && ru`Остальные части — позже: ${pieces.later.map(id => tx`${ctx.name(id)} — ${itemAccess({ id }, ctx.m, { items: ctx.opts?.items }).missing.map(c => c.text).join(', ')}`).join('; ')}`,
        ...(fill && !fill.own.length ? fill.parts : []).map(id => ru`${ctx.name(id)} не меняй: вики советует носить эту вещь вместо части сета`),
        ...(fill?.soon || []).map(x => ru`${ctx.name(x.id)} не продавай: с Catacombs ${x.cata} (у тебя ${cataOf(ctx)}) преврати эту вещь у Malik и носи вместо части сета`),
        set && !traded && used.length > 0 && ru`В крафт идёт твоя броня: ${itemsText(ctx, used)}. Не продавай её`,
        kept.length > 0 && ru`${itemsText(ctx, kept)} не продавай: это основа для крафта ${setName(tierSet(ctx, l, later))}`,
        farm?.ok === false && !hours && ru`Пока рано: ${farm.reason}`,
        ...extras,
        ...malikLines(ctx, malik, malik && fill && malik.ids.length < SLOTS.length ? partsList(ctx, setIds(set).filter(id => malik.ids.includes(id))) : whole, l, targetIdx, both > (ctx.liquid || 0) && cost <= (ctx.liquid || 0)),
        ...altHints,
        ...(keepOld ? [ru`${keepOld} оставь для зачистки: свой сет танк надевает на босса`]
          : goesTo ? [ru`${have} не продавай: из этого оружия крафтят ${ctx.name(goesTo)}`]
          : keep || stay ? [ru`${have} не продавай: ${keep || stay}`]
          : (have || worn || mix) && !via?.eats && !spent && !was?.byStats && !worn?.byStats && (weapon ? !off : kuudra || oldIds.length) ? oldGear(ctx, oldIds, partly || (isPair(was) && oldIds.length === 1) ? itemsText(ctx, oldIds) : from, plus.ids.length > 0) : []),
        ...(bowAlt ? [ru`У тебя есть ${bow.name}: лук — свой стиль игры. Если ходишь на этого босса с луком, меч можно не брать; он нужен для ближнего боя`] : []),
      ].filter(Boolean),
      items,
      cost: cost || undefined,
      // каким способом посчитана цена и сколько ждать Forge: «Путь» ведёт к тому же способу (plan/view.js)
      ...(cost ? { via: traded ? 'npc' : crafted ? 'craft' : 'ah', ...(crafted?.duration ? { duration: crafted.duration } : {}) } : {}),
      ...(traded ? { npc: true } : {}), // цена — монеты NPC: у профиля без рынка её не убираем (advisor/index.js), в плане это «купить»
      ...(guide ? { way: plain ? '' : ways.reduce((a, b) => tx`${a}. ${b}`, way) } : {}),
      payoff: next.note,
      link: 'gear',
      mapNode: tx`ladder:${l.id}:${targetIdx}`,
    });
  }
}
/** «Скрафтить: X — материалы ~31 тыс. (нужна коллекция Diamond V); готовая на Auction House ~457 тыс.»; рецепт Forge — «Выковать в Forge: X — материалы
 * ~5,84 млн, 4 ч (нужно: HotM 4)». mats — состав вместо слова «материалы», ah — цена готовой, many — вещей несколько: в Forge время — на каждую */
function craftLine(craft, goods, { mats = '', ah = 0, many = false } = {}) {
  const sum = fmtCoins(craft.cost), time = craft.forge ? fmtDuration(craft.duration) : '';
  const what = !craft.forge ? (mats ? ru`Скрафтить: ${goods} — ${mats}, всего ~${sum}` : ru`Скрафтить: ${goods} — материалы ~${sum}`)
    : mats ? ru`Выковать в Forge: ${goods} — ${mats}, всего ~${sum}, ${time}`
    : many ? ru`Выковать в Forge: ${goods} — материалы ~${sum}, ${time} на каждую вещь` : ru`Выковать в Forge: ${goods} — материалы ~${sum}, ${time}`;
  return tx`${what}${craft.req ? ` (${craft.req})` : ''}${!ah ? '' : many ? ru`; готовые на Auction House ~${fmtCoins(ah)}` : ru`; готовая на Auction House ~${fmtCoins(ah)}`}`;
}
/** Без рынка — материалы крафта вещей ids (части сета) по справочнику: { text: «Holy Dragon Fragment ×240 (падает с Holy Lost Adventurer)», req, ids }
 * (у шлема 50, у нагрудника 80…); у материала — откуда он падает сейчас (plan/feasible.js itemWay: открытый способ, а не дракон в 16%
 * призывов; way: false — без этого). null — какую-то часть не скрафтить */
function setMaterials(ctx, ids, { way = true } = {}) {
  const cat = getCatalog();
  if (!cat?.items || !ids.length) return null;
  const sum = new Map();
  let req = '';
  for (const id of ids) {
    const s = itemSources(cat, id).find(x => x.kind === 'craft');
    if (!s?.inputs?.length) return null;
    for (const x of s.inputs) sum.set(x.id, (sum.get(x.id) || 0) + (x.count || 1));
    if (!req && s.req) req = reqRu(s.req) || ''; // «коллекция Potato IX», как в «где взять» (lib/npc-shop obtainHint)
  }
  const o = { market: false, style: 'farm', price: () => 0, liquid: ctx.liquid || 0 };
  // откуда падает — только у материала без рецепта (Holy Dragon Fragment, Thunder Fragment): Enchanted Sea Lumies крафтят из Sea Lumies,
  // а не выбивают с Coralot (5%)
  const from = id => {
    const w = way && !itemSources(cat, id).some(x => x.kind === 'craft') ? itemWay(ctx, id, o) : null;
    const mob = w?.kind === 'drop' ? String(cat.nodes?.[`mob:${w.by}`]?.name || '').replace(/§./g, '') : '';
    return mob ? ru` (падает с ${mob})` : '';
  };
  return { text: [...sum].map(([id, n]) => tx`${ctx.name(id)} ×${n}${from(id)}`).join(', '), req, ids: [...sum.keys()] };
}
/** Почему сет ступени без рынка — долгий дроп: «Old Dragon Armor — долгий дроп: на весь сет Old Dragon Fragment ×240 (падает с «Old Ender
 * Dragon», а он появляется в 16% призывов: в среднем раз в 6 призывов…)» — сколько нужно на сет и почему это долго (itemPath) */
function longNote(ctx, name, set, long) {
  const mats = setMaterials(ctx, setIds(set).filter(id => getCatalog()?.items?.[id]), { way: false });
  if (!mats) return ru` ${name} — долгий дроп (${long.reason}).`;
  // материал один и он же долгий — его причина без «нужен …»; иначе причина целиком (какой материал)
  const one = mats.ids.length === 1 && mats.ids[0] === long.via && long.why;
  return ru` ${name} — долгий дроп: на весь сет ${mats.text} (${one ? long.why : long.reason}).`;
}

/** «Fel Rose ×12, Flower of Truth (есть)»: из чего крафт — до пяти материалов рецепта */
const partsText = (ctx, { parts, own }) => parts.slice(0, 5).map(x => (own?.includes(x.id) ? ru`${ctx.name(x.id)} (есть)` : tx`${ctx.name(x.id)} ×${x.count}`)).join(', ') + (parts.length > 5 ? '…' : '');
/** Сет первой брони, в котором игрок ходит (3 части и больше): для «X → Y», когда ступень брони для данжей ещё не взята. { set, name, byStats }
 * или null; byStats — сет не из лестницы, засчитан по статам (ladderState): продать его шаг не зовёт */
function wornSet(ctx) {
  const l = classLadder(ctx, LADDERS.ladders.find(x => x.id === 'starter-armor')), st = ladderState(ctx, l), t = st.best >= 0 ? st.heldTier(st.best) : null;
  const set = heldSets(ctx, t)[0];
  return set ? { set, name: t.name, byStats: !!t.byStats } : null;
}
/** Что сделать со старой вещью (ids — она или части сета), когда игрок перейдёт на новую: продать; без рынка — разобрать на Essence (Salvage,
 * справочник: сет дракона — 120 Dragon Essence на Draconic Altar), а если она её не даёт — NPC. Soulbound (Dragon Shortbow) не продать, а NPC за
 * мечи Ophelia даёт 1 монету — строки нет. scrolls — новому мечу не хватает свитков: до них старое оружие ещё нужно */
function oldGear(ctx, ids, from, scrolls) {
  const cat = getCatalog(), cards = ids.map(id => cat?.items?.[id]).filter(Boolean);
  if (cards.length && cards.every(c => c.noSell)) return [];
  if (ctx.market) return [scrolls ? ru`Старое снаряжение (${from}) можно продать, когда соберёшь все свитки` : ru`Старое снаряжение (${from}) можно продать, когда перейдёшь на новое`];
  if (scrolls) return [];
  for (const type of Object.keys(ESSENCE_INFO)) {
    const got = salvageInputs(type).filter(x => ids.includes(x.id)), sum = got.reduce((n, x) => n + x.essence, 0);
    if (!sum) continue;
    return [got.some(x => x.altar) ? ru`Старое снаряжение (${from}), когда перейдёшь на новое, отдай на Draconic Altar в Void Slate: ${sum} ${essName(type)}` : ru`Старое снаряжение (${from}), когда перейдёшь на новое, разбери у Malik (кнопка Salvage Items): ${sum} ${essName(type)}`];
  }
  return cards.some(c => c.npcSell > 1) ? [ru`Старое снаряжение (${from}) можно продать NPC, когда перейдёшь на новое`] : [];
}

/**
 * Следующее оружие класса — для гайда Dungeons: тот же шаг, что в «Что делать», а where — где взять, если это не просто покупка на аукционе
 * (Ophelia, крафт, добыть самому). Ступень закрыта слеером, Catacombs или далёким этажом, и шага нет — text говорит, что её откроет.
 * null — выше уже некуда, в Dungeons игрок ещё не ходил или режим туда не пускает.
 * @returns {{ step: object|null, where: string, id: string, name: string, note: string, text: string }|null}
 */
export function weaponNext(ctx) {
  if (placeClosed('island:dungeon_hub', ctx.m.gameMode)) return null; // Stranded: в Dungeons не попасть
  const l0 = LADDERS.ladders.find(x => x.id === weaponRoute(ctx));
  const l = l0 && classLadder(ctx, l0), st = l && ladderState(ctx, l);
  if (!l || st.best >= l.tiers.length - 1) return null;
  const pick = weaponPick(ctx, l.tiers[ladderTarget(ctx, l, st)]);
  let step = null;
  ladderRules(ctx, s => { step = s; }, { ladders: [l0], guide: true });
  return { step, where: step && pick.ok && weaponDeal(ctx, pick.id)?.kind !== 'ah' ? step.way : '', id: pick.id, name: pick.name, note: capFirst(pick.note), text: pick.text || '' };
}

/**
 * Следующая броня для Dungeons — для гайда: тот же шаг, что в «Что делать» (сет, недостающая часть), way — где взять, если это не просто
 * покупка. null — по плану менять нечего, для брони ещё рано или режим в Dungeons не пускает
 */
export function armorNext(ctx) {
  if (placeClosed('island:dungeon_hub', ctx.m.gameMode)) return null; // Stranded: в Dungeons не попасть
  let step = null;
  ladderRules(ctx, s => { step = s; }, { ladders: LADDERS.ladders.filter(l => l.id === 'dungeon-armor'), guide: true });
  return step;
}

/**
 * Что дальше на лестнице id — для гайда занятия, по тем же правилам, что в «Что делать»: next — ступень, которую брать (уровня пока не хватает —
 * ближайшая; null — выше некуда), i — её номер, ok — требования для неё есть, step — сам шаг со способом и ценой. Гайд игрок открыл сам, поэтому ответ
 * есть и там, где совет молчит (relevant: рыбалка — с Fishing 20)
 * @returns {{ next: object|null, i: number, ok: boolean, step: object|null }}
 */
export function ladderNext(ctx, id) {
  const l0 = LADDERS.ladders.find(x => x.id === id), l = classLadder(ctx, l0), st = ladderState(ctx, l);
  if (openAbove(ctx, l, st.best) < 0) return { next: null, i: -1, ok: false, step: null };
  let step = null;
  ladderRules(ctx, s => { step = s; }, { ladders: [l0], guide: true, all: true });
  const i = ladderTarget(ctx, l, st), next = l.tiers[i];
  return { next, i, ok: tierAccess(ctx, l, next).ok, step };
}

/** Сколько вещи target уйдёт на крафт id с нуля: 8 Enchanted Diamond нагрудника — 1 280 алмазов */
const rawCount = (id, target, depth = 0) => (id === target ? 1 : depth > 5 ? 0 : (craftOf(id)?.inputs || []).reduce((n, x) => n + x.count * rawCount(x.id, target, depth + 1), 0));
/**
 * Коллекция рецепта вещей ids: { ok, left, dig, raw } — ok: её можно открыть, left — сколько ещё собрать (0 — открыта, null — API коллекций закрыт),
 * dig — сколько собрать самому, чтобы открыть рецепт (API закрыт — весь порог), raw — сколько этого же сырья уйдёт на сами вещи; null — рецепт
 * коллекции не просит. Коллекцию растит только своя добыча, купленное не засчитывается (вики Collections). Открыть «по пути» можно, если на весь
 * крафт материала уйдёт не меньше: Hardened Diamond Armor — 3 840 алмазов, Diamond V — 2 500, а Aspect of the End — 10 240 Ender Pearl против
 * 25 000 у Ender Pearl VIII
 */
export function craftCollection(ctx, ids) {
  let out = null;
  for (const node of new Set(ids.map(craftReqNode).filter(x => /^collection:/.test(x || '')))) {
    const st = statusOf(ctx, node), item = node.split(':')[1].replace('-', ':');
    const dig = st.done ? 0 : (st.need || 0) - (st.have || 0), raw = ids.reduce((n, id) => n + rawCount(id, item), 0);
    const left = out?.left === null || (dig && st.have == null) ? null : Math.max(out?.left || 0, dig);
    out = { ok: (out?.ok ?? true) && raw >= dig, left, dig: Math.max(out?.dig || 0, dig), raw: Math.max(out?.raw || 0, raw) };
  }
  return out;
}
/** Столько штук сырья — уже не вечер, а дни (грубо: для подписи «часы» или «дни»): 107 тыс. Fig Log на Figstone Splitter против 3 840 алмазов */
export const LONG_DIG = 2e4;
/** Сутки, секунд: ковка дольше — уже не дело одного вечера */
export const DAY = 86400;

// Себестоимость крафта вещей ступени по справочнику и живым ценам: { cost, req, own, parts } или null, если хоть одну не скрафтить;
// own(id) — своя основа в рецепте (Flower of Truth для Bouquet of Lies) в цену не входит, в ответе — какая именно; parts — рецепт одной вещи;
// wait — коллекция рецепта ещё не открыта (или её не видно); forge — это рецепт Forge, duration — сколько его ковать; long — открывать коллекцию или
// ковать дни. only — другого пути нет (на Auction House ни лота): тогда
// коллекция, на которую материалов вещи не хватит, — не помеха, а условие: Fig Hew — 4 800 Fig Log, а рецепт открывают 5 000
function craftDeal(ctx, ids, own = null, only = false) {
  const cat = getCatalog();
  if (!cat || !ids.length) return null;
  const buy = ctx.buy || ctx.price; // материалы — по цене покупки, как на странице вещи в вики
  const market = { info: x => { const p = buy(x); return p > 0 ? { quote: { buy: p } } : null; } };
  const coll = craftCollection(ctx, ids);
  if (coll && !coll.ok && !only) return null;
  let cost = 0, req = null, last = null, duration = 0;
  const mine = [];
  for (const id of ids) {
    const c = priceCard(id, cat, market, { depth: 2, ...(own ? { own } : {}) })?.craft;
    if (!c?.cost) return null;
    cost += c.cost; last = c.via; duration = Math.max(duration, c.duration || 0);
    if (own) mine.push(...(cat.sources?.[c.via]?.inputs || []).filter(x => x.count === 1 && own(x.id)).map(x => x.id));
    const r = String(cat.sources?.[c.via]?.req || '').replace(/^Requires:?\s*/, '');
    if (r && !req) req = /[IVX]+$/.test(r) && !/Slayer|HotM/.test(r) ? (!coll || coll.left == null ? ru`нужна коллекция ${r}` : coll.left > 0 ? ru`нужна коллекция ${r}, осталось собрать ${fmtNum(coll.left)}` : null) : ru`нужно: ${r}`;
  }
  return { cost, req, own: mine, ...(coll && coll.left !== 0 ? { wait: true } : {}), ...(coll?.dig > LONG_DIG || duration >= DAY ? { long: true } : {}), ...(duration ? { duration } : {}), ...(cat.sources?.[last]?.kind === 'forge' ? { forge: true } : {}),
    ...(ids.length === 1 && last ? { parts: cat.sources?.[last]?.inputs || [] } : {}) };
}

// ---------- Malik: обычная вещь → Dungeon item ----------

const cataOf = ctx => ctx.m.dungeons?.catacombs?.level || 0;
export const essName = type => prettyId(`ESSENCE_${type}`);
/** Что разбирают на Essence этого вида (Salvage, справочник): { id, essence, altar }[]; altar — вещь берёт только Draconic Altar (части драконьих
 * сетов), остальные разбирает Malik (npc-facts.json) */
function salvageInputs(type) {
  const cat = getCatalog(), src = cat?.sources?.[`salvage:ESSENCE_${type}`], altar = (src?.places || []).includes('Draconic Altar');
  return (src?.inputs || []).filter(x => x.essence > 0).map(x => ({ id: x.id, essence: x.essence, altar: altar && !cat.items[x.id]?.salvage }));
}
/** Сколько Essence не хватает игроку и как её взять: докупить на Bazaar, если рынок есть и хватает Catacombs (справочник, essenceBuyCata), иначе
 * разобрать (Salvage, справочник) вещи, у которых 1 шт. сейчас дешевле всего: столько лотов на аукционе должно быть (Zombie Soldier Leggings ×67 за
 * копейки не купить — их там 11), и дороже самой Essence на Bazaar они выйти не должны (Treasure Talisman ×7 ради 100 Gold Essence — 3,9 млн против
 * 70 тыс.); таких вещей или рынка нет — добыть. { have, left, cost, buy, salvage }.
 * spent — сколько своей Essence уже ушло на другую вещь.
 * salvage: n вещей id по price; order — столько они стоят заявкой на покупку (Ender Monocle: 24 тыс. против 159 тыс. сразу); altar — см. salvageInputs */
export function essenceBill(ctx, type, amount, spent = 0) {
  const have = Math.min(amount, Math.max(0, (ctx.m.essence?.[type] || 0) - spent)), left = amount - have;
  if (!left || !ctx.market) return { have, left, cost: 0 };
  const cost = left * ctx.buy(`ESSENCE_${type}`);
  if (cataOf(ctx) >= essenceBuyCata(type)) return { have, left, cost, buy: true };
  const best = salvageInputs(type).map(i => ({ id: i.id, each: i.essence, n: Math.ceil(left / i.essence), price: ctx.price(i.id), altar: i.altar }))
    .filter(i => i.price > 0 && i.n <= ctx.lots(i.id) && (!cost || i.n * i.price <= cost)).sort((x, y) => x.price / x.each - y.price / y.each)[0];
  return { have, left, cost: best ? best.n * best.price : 0, salvage: best ? { ...best, order: ctx.buy(best.id) > best.price * 1.1 } : null };
}
/** «205 Dragon Essence (~1,1 млн)»: цена — только если её можно докупить. Своя Essence — там же: «(докупить 145: ~787,8 тыс.)», а где её не купить —
 * «(есть 60)» */
export function essenceText(ctx, { essence, amount }, spent = 0) {
  const { have, left, buy, cost } = essenceBill(ctx, essence, amount, spent), what = tx`${fmtNum(amount)} ${essName(essence)}`;
  if (!left) return ru`${what} (своей хватает)`;
  if (buy && cost) return have ? ru`${what} (докупить ${fmtNum(left)}: ~${fmtCoins(cost)})` : tx`${what} (~${fmtCoins(cost)})`;
  return have ? ru`${what} (есть ${fmtNum(have)})` : what;
}
/** «Пока дешевле всего разобрать у Malik (кнопка Salvage Items) Ender Monocle ×41: по 5 шт. за вещь, всего ~992 тыс. заявкой на Bazaar (Create Buy Order)» */
function salvageText(ctx, { id, each, n, order, altar }, cost) {
  const what = tx`${ctx.name(id)}${n > 1 ? ` ×${n}` : ''}`, sum = order ? ru`~${fmtCoins(cost)} заявкой на Bazaar (Create Buy Order)` : tx`~${fmtCoins(cost)}`;
  return altar ? ru`Пока дешевле всего отдать на Draconic Altar в Void Slate ${what}: по ${each} шт. за вещь, всего ${sum}` : ru`Пока дешевле всего разобрать у Malik (кнопка Salvage Items) ${what}: по ${each} шт. за вещь, всего ${sum}`;
}
/** Фраза справки для перечня через «;»: без точки в конце, русское слово — со строчной; перевод — той же фразы */
const listItem = g => {
  const bare = s => s.replace(/\.$/, ''), t = /^[А-ЯЁ]/.test(g) ? bare(g[0].toLowerCase() + g.slice(1)) : bare(g), en = getTranslator().tr(g);
  return en === g ? t : both(t, bare(en));
};
/** Откуда Essence, если на Bazaar её не купить: разбор вещей и способы из справки (stash/essence-info.js) */
export function essenceHow(ctx, type, { left, buy, cost, salvage: x }) {
  if (!left || buy) return [];
  const get = (ESSENCE_INFO[type]?.get || []).filter(g => !/^Bazaar/.test(g) && !(x && /^Salvage/.test(g))).map(listItem).reduce((a, g) => (a ? tx`${a}; ${g}` : g), ''); // по одной: у каждой фразы свой перевод
  return [
    ctx.market && cataOf(ctx) < essenceBuyCata(type) && ru`${essName(type)} на Bazaar продают с Catacombs ${essenceBuyCata(type)} (у тебя ${cataOf(ctx)})${x ? tx`. ${salvageText(ctx, x, cost)}` : ''}`,
    get && (x ? ru`Ещё ${essName(type)} дают: ${get}` : ru`Где взять ${essName(type)}: ${get}`),
  ].filter(Boolean);
}
/** Hardened Diamond — броня на первые забеги: Essence на него не добывают, превращают, только если она уже есть */
export const stopgapArmor = (ladder, tier) => ladder === 'starter-armor' && tier === 0;
/** Покупку сета или оружия для Dungeons надо превратить у Malik: обычная вещь (драконы, Juju Shortbow, Terminator) внутри Dungeons не получает
 * бонуса Catacombs (вики Dungeon Items): Old Dragon без него слабее Shadow Assassin, а с ним крепче. { …conversionOf, used, bill, now } или
 * null; now — уровня Catacombs хватает; promised — своя Essence, уже обещанная другим вещам (дополняется) */
function malikDeal(ctx, ids, l, i, promised) {
  const conv = inDungeons(ctx.m) && !placeClosed('island:dungeon_hub', ctx.m.gameMode) ? conversionOf(ids, getCatalog()) : null;
  if (!conv || (stopgapArmor(l.id, i) && essenceBill(ctx, conv.essence, conv.amount).left)) return null;
  const used = promised[conv.essence] || 0, now = cataOf(ctx) >= conv.cata;
  if (now) promised[conv.essence] = used + conv.amount;
  return { ...conv, used, now, bill: essenceBill(ctx, conv.essence, conv.amount, used) };
}
/** Строки о превращении к шагу покупки; later — на покупку вместе с Essence денег сейчас не хватает */
function malikLines(ctx, conv, name, l, i, later) {
  if (!conv) return [];
  const cata = cataOf(ctx), what = essenceText(ctx, conv, conv.used), t = l.tiers[i];
  // без рынка сет ступени не выбран (Strong / Unstable / Young Dragon — какой соберётся): уровень у каждого свой. Совет выбрал сет (tierPick:
  // свой сет или Ironman — Unstable Dragon, её фрагменты падают и с Unstable Lost Adventurer в Catacombs) — уровень только его
  const levels = (ctx.market || t.buy || tierPick(ctx, l, i) ? [] : t.altSets || []).map(s => conversionOf(SLOTS.map(sl => `${s}_${sl}`), getCatalog())?.cata).filter(x => x != null && x < conv.cata);
  if (!conv.now) return [ru`С Catacombs ${levels.length ? `${Math.min(...levels)}–${conv.cata}` : conv.cata} (у тебя ${cata}) преврати ${name} в Dungeon item у Malik в Dungeon Hub: ${what}. Раньше не надо: превращённую вещь в Dungeons берут только с этого уровня`];
  const gain = ru`Тогда твой Catacombs ${cata} добавит там +${cataItemBonus(cata)}% к статам, а звезда +${DUNGEON_ITEM_BUFF.star}% вместо +${DUNGEON_ITEM_BUFF.starOther}%`;
  return [later ? ru`Для Dungeons преврати ${name} в Dungeon item у Malik в Dungeon Hub, когда накопишь на Essence: ${what}. ${gain}` : ru`Для Dungeons сразу преврати ${name} в Dungeon item у Malik в Dungeon Hub: ${what}. ${gain}`,
    ...essenceHow(ctx, conv.essence, conv.bill).slice(0, 1)];
}

/** Вещи игрока, которые Malik ещё не превратил. Без лора (старый снимок) не видно, Dungeon item ли это, — пропускаем */
const plainOf = (ctx, ids) => ids.filter(id => {
  const types = copiesOf(ctx.owned, id).filter(it => itemAccess(it, ctx.m, { items: ctx.opts?.items }).ok).map(it => typeFromLore(it.lore));
  return types.some(t => t.type) && !types.some(t => t.dungeon);
});
/** Каких частей цели-брони (ids) игроку не хватает — для «Пути» (plan/feasible.js setPick), чтобы цена цели и шага совпадали: без своих частей, без
 * мест, где его вещь не хуже, и без частей, которые вики советует классу вместо части сета (armorSlots). Цель из частей разных мобов (Slug Boots,
 * Moogma Leggings…) — те, что игрок уже может надеть, у пары кинжалов — недостающий (tierGoods) */
export function setNeeds(ctx, ids) {
  const set = setOf(ids[0]);
  for (const l of LADDERS.ladders) { const i = l.tiers.findIndex(t => (isPieces(t) || isPair(t)) && t.ids[0] === ids[0]); if (i >= 0) return tierGoods(ctx, l, i); }
  if (setIds(set).every(id => ids.includes(id))) for (const id of ['dungeon-armor', 'starter-armor']) {
    const l0 = LADDERS.ladders.find(x => x.id === id), l = l0 && classLadder(ctx, l0), i = l ? l.tiers.findIndex(t => tierSets(t).includes(set)) : -1;
    if (i >= 0) return missingIds(ctx, l, i, set);
  }
  return ids.filter(id => !ownsItem(ctx.owned, id));
}
/** Что превращать вместе с покупкой: сами части (ids) и те части этого сета, что у игрока уже есть, но ещё не превращены */
const withPlain = (ctx, set, ids) => [...ids, ...plainOf(ctx, setIds(set).filter(id => !ids.includes(id)))];
/** Денег на замену хватает или почти (не хватает меньше пятой части цены): копим на неё, а не вкладываемся в то, что скоро сменим */
const nearlyHave = (ctx, cost) => cost > 0 && cost * 0.8 <= (ctx.liquid || 0);
/** Следующую ступень лестницы брони можно взять сейчас или вот-вот: она открыта, а денег на неё — вместе с превращением у Malik — хватает или
 * почти хватает (nearlyHave). Без рынка — нет: ступень там добывают, и сколько это займёт, неизвестно */
function nextSoon(ctx, l, st) {
  const i = relevant(ctx, l) && st.best < l.tiers.length - 1 ? ladderTarget(ctx, l, st) : -1, t = l.tiers[i];
  if (!ctx.market || !t || !tierAccess(ctx, l, t).ok) return false;
  const cost = tierCost(ctx, l, st, i), set = cost && t.set ? tierSet(ctx, l, i) : null, malik = set ? malikDeal(ctx, withPlain(ctx, set, needIds(ctx, l, i, set)), l, i, {}) : null;
  return nearlyHave(ctx, cost && cost + (malik?.now ? malik.bill.cost : 0));
}
/** Сеты ступени, которые у игрока собраны (у ступени «Strong / Unstable / Young Dragon» — какой из них) */
const heldSets = (ctx, t) => [t?.set, ...(t?.altSets || [])].filter(x => x && setPieces(ctx, x) >= 3);
/** Сеты, части которых сменит следующая ступень: собранный сет и части прошлых сетов на местах, которых ступени не хватает (fillTier); и
 * одиночные вещи на этих местах: сет придёт со своим шлемом, и 10 млн улучшений в Bonzo's Mask пропали бы */
function leavingSets(ctx, l, st) {
  const i = ladderTarget(ctx, l, st), set = l.tiers[i]?.set ? tierSet(ctx, l, i) : null, fill = set ? fillTier(ctx, l, i, set) : null;
  return [...new Set([...(st.best >= 0 ? heldSets(ctx, st.heldTier(st.best)) : []), ...(fill ? [...fill.gone, ...fill.lone].map(setOf) : [])])];
}
/** Свои броня и оружие для Dungeons, которые Malik ещё не превратил: сет, засчитанный лестницей брони, и оружие класса. Без лора (старый снимок)
 * не видно, Dungeon item ли это, — пропускаем. Вещь, которую шаг «X → Y» велит сменить сейчас или вот-вот (nextSoon), не превращаем: Essence
 * обратно не вернуть, а до замены из-за неё станет дальше. Броня из частей разных сетов — по частям каждого.
 * { name, weapon, ids, essence, amount, cata }[] */
function plainDungeonGear(ctx) {
  const replaced = replacedSets(ctx), out = [];
  const take = (name, ids, weapon = false) => {
    const conv = conversionOf(plainOf(ctx, ids), getCatalog());
    if (conv) out.push({ ...conv, weapon, name: ids.length > 1 && conv.ids.length < ids.length ? ru`${name} (${conv.ids.length} ${plural(conv.ids.length, 'часть', 'части', 'частей')})` : name });
  };
  const armor = ['dungeon-armor', 'starter-armor'].map(id => { const l = classLadder(ctx, LADDERS.ladders.find(x => x.id === id)); return { l, st: ladderState(ctx, l) }; });
  // сменить броню может велеть любая из двух лестниц: в Hardened Diamond — «Броня для данжей», в Young Dragon без класса — «Первая броня»
  const swapNow = armor.some(({ l, st }) => nextSoon(ctx, l, st));
  for (const { l, st } of armor) {
    const held = st.best >= 0 ? st.heldTier(st.best) : null, set = heldSets(ctx, held)[0];
    if (!set) {
      // броня из частей разных сетов: превращаем те, что остаются (сет не меняется вот-вот — replacedSets)
      const ids = held && !held.set ? held.ids.filter(id => isSet(setOf(id)) && !replaced.has(setOf(id))) : [];
      for (const x of new Set(ids.map(setOf))) { const own = ids.filter(id => setOf(id) === x); take(partsList(ctx, own), own); }
      if (!ids.length) continue;
      break;
    }
    const conv = conversionOf(SLOTS.map(sl => `${set}_${sl}`), getCatalog());
    if (!replaced.has(set) && !swapNow && !(stopgapArmor(l.id, st.best) && conv && essenceBill(ctx, conv.essence, conv.amount).left)) take(setName(set), SLOTS.map(sl => `${set}_${sl}`));
    break;
  }
  // часть, которую вики советует классу вместо части сета (Reaper Mask, Perfect Chestplate танку), — в каждом слоте одна, если готовой Dungeon
  // item там ещё нет и сет не приходит вот-вот со своей (replaced)
  const parts = (CLASS_GEAR_FACTS[armor[0].l.cls]?.parts || []).filter(p => ownsItem(ctx.owned, p.id) && (!p.with || ownsItem(ctx.owned, p.with)) && !(p.as && replaced.has(p.id)));
  const slotOf = p => getCatalog().items[p.id]?.category;
  for (const sl of SLOTS) {
    const mine = parts.filter(p => slotOf(p) === sl), plain = plainOf(ctx, mine.map(p => p.id));
    if (mine.length && plain.length === mine.length) take(ctx.name(plain[0]), [plain[0]]);
  }
  const w = LADDERS.ladders.find(x => x.id === weaponRoute(ctx));
  if (w) {
    const l = classLadder(ctx, w), st = ladderState(ctx, l), id = mainWeapon(ctx, l, st);
    const conv = id ? conversionOf([id], getCatalog()) : null, bill = conv ? essenceBill(ctx, conv.essence, conv.amount).cost : 0;
    // следующее оружие стоит не дороже двух таких превращений (Aspect of the Dragons ~750 тыс. против Hyper Cleaver за 890) — копим на него
    const i = st.best < l.tiers.length - 1 ? ladderTarget(ctx, l, st) : -1, next = bill && i > st.best && tierAccess(ctx, l, l.tiers[i]).ok ? st.tierPrice(l.tiers[i]) : 0;
    if (id && !replaced.has(id) && !(next && next <= bill * 2)) take(ctx.name(id), [id], true);
  }
  return out;
}
/** Что из своего пора превратить у Malik (now — Catacombs хватает) и что позже: { cata, now, later, need } или null. what у вещи — сколько Essence
 * (своя идёт на вещи по очереди), need — её всего по видам на now */
function malikPlan(ctx) {
  if (ctx.m.inv?.apiDisabled || !getCatalog()?.items || !inDungeons(ctx.m) || placeClosed('island:dungeon_hub', ctx.m.gameMode)) return null;
  const cata = cataOf(ctx), all = plainDungeonGear(ctx), need = {};
  const now = all.filter(x => cata >= x.cata).map(x => { const spent = need[x.essence] || 0; need[x.essence] = spent + x.amount; return { ...x, what: essenceText(ctx, x, spent) }; });
  const later = all.filter(x => cata < x.cata).map(x => ({ ...x, what: essenceText(ctx, x, need[x.essence]) }));
  return now.length ? { cata, now, later, need } : null;
}
/** Во что встанет Essence на всё, что пора превратить: { bills, farm, cost }; farm — её не докупить и не разобрать (Ironman), только добыть */
function malikBills(ctx, need) {
  const bills = Object.entries(need).map(([type, amount]) => ({ type, amount, ...essenceBill(ctx, type, amount) })), farm = bills.some(b => b.left && !b.cost);
  return { bills, farm, cost: farm ? 0 : bills.reduce((n, b) => n + b.cost, 0) };
}
/** То же одной строкой — для шага «Пройди F…»: в «Пути» шага про Malik нет, а без превращения бонус Catacombs на вещи не действует */
export function malikFirst(ctx) {
  const p = malikPlan(ctx);
  if (!p) return null;
  const { farm, cost } = malikBills(ctx, p.need), what = p.now.map(x => tx`${x.name} — ${x.what}`).join(', ');
  const gain = ru`На твоём Catacombs ${p.cata} это +${cataItemBonus(p.cata)}% к статам внутри Dungeons`;
  return farm || cost > (ctx.liquid || 0) ? ru`Когда хватит Essence, преврати в Dungeon item у Malik в Dungeon Hub: ${what}. ${gain}` : ru`Сначала преврати в Dungeon item у Malik в Dungeon Hub: ${what}. ${gain}`;
}
/** «Преврати … в Dungeon item»: броня и оружие, с которыми игрок уже ходит в Dungeons, а бонус Catacombs на них не действует. Самое дешёвое
 * усиление там: 205 Dragon Essence за сет дракона, а на Catacombs 15 его статы больше в 2,35 раза */
export function dungeonizeRules(ctx, add) {
  const plan = malikPlan(ctx);
  if (!plan) return;
  const { cata, now, later } = plan;
  // Essence докупить нельзя и разобрать нечего (Ironman) — её добывают: шаг ниже тех, что делаются сразу
  const { bills, farm, cost } = malikBills(ctx, plan.need), names = now.map(x => x.name).join(' и ');
  const { star, starOther } = DUNGEON_ITEM_BUFF, plain = now.length > 1 ? 'обычные вещи' : now[0].weapon ? 'обычное оружие' : 'обычная броня';
  add({
    id: 'gear-dungeonize', cat: 'Dungeons', priority: farm ? 66 : 77, effort: farm ? 'нужно добыть' : cost ? 'минуты, нужны монеты' : 'минуты',
    title: ru`Преврати в Dungeon item: ${names}`,
    why: ru`В Dungeons статы Dungeon item растут с уровнем Catacombs: на твоём ${cata}-м это +${cataItemBonus(cata)}%, а каждая звезда даёт +${star}% вместо +${starOther}%. ${names} — пока ${plain}, без этого бонуса.${cost ? ru` Цена сейчас ~${fmtCoins(cost)}.` : ''}`,
    how: [
      ...now.map(x => ru`${x.name}: ${x.what} у Malik в Dungeon Hub`),
      ...bills.flatMap(b => essenceHow(ctx, b.type, b)),
      'У Malik: Essence Crafting → Convert to Dungeon Items. Обратно превратить нельзя, вне Dungeons статы не меняются. Звёзды ставь после превращения',
      ...later.map(x => ru`${x.name} — с Catacombs ${x.cata} (у тебя ${cata}): ${x.what}. Раньше не превращай: до этого уровня вещь в Dungeons не возьмёшь`),
    ],
    items: [...new Set([...now.flatMap(x => x.ids), ...bills.map(b => `ESSENCE_${b.type}`)])],
    cost: cost || undefined,
    payoff: ru`+${cataItemBonus(cata)}% к статам в Dungeons`,
    link: 'gear',
  });
}

/** Сеты и оружие, которые велят сменить шаги «Первая боевая броня», «Броня для данжей» и «Оружие … для данжей»: в них не вкладываемся — ни звёзд
 * и книг, ни гемов, ни Essence (иначе советы спорят: «смени сет» и тут же «доведи его до максимума»). Это сет не со своего пути (Shadow
 * Assassin у мага: «X → Y» по стату класса) и вещь, на смену которой следующую можно взять сейчас или вот-вот (nextSoon, nearlyHave):
 * берсерк с 20 млн на F6 меняет Strong Dragon на Shadow Assassin за 8,9 — 13 млн улучшений и 3,6 млн гемов в старый сет пропали бы */
export function replacedSets(ctx) {
  const out = new Set();
  for (const id of ['starter-armor', 'dungeon-armor']) {
    const l0 = LADDERS.ladders.find(x => x.id === id);
    const l = l0 && classLadder(ctx, l0);
    if (!l || !relevant(ctx, l)) continue;
    const st = ladderState(ctx, l), fix = lastPiece(ctx, l, st);
    if (fix?.old) out.add(setOf(fix.old)); // слабая четвёртая часть: шаг велит её сменить
    if (st.best >= l.tiers.length - 1) continue;
    // сет не со своего пути, который шаг велит сменить (X → Y); танк зачищает в сете Berserk, Archer или Mage (clearingSet) — такой остаётся
    const from = st.best < 0 ? st.swap : st.offPath?.(st.best) ? st.heldTier(st.best) : null;
    if (from?.set && !clearingSet(l.cls, from.set)) out.add(from.set);
    if (nextSoon(ctx, l, st)) for (const x of leavingSets(ctx, l, st)) if (!clearingSet(l.cls, x)) out.add(x);
  }
  // оружие класса — так же: Super Cleaver, когда на Hyper Cleaver деньги уже есть. На Terminator ещё копить — Juju Shortbow пока основной
  // лук, и его доводим
  for (const l0 of LADDERS.ladders.filter(isClassWeapon)) {
    const l = classLadder(ctx, l0);
    if (!relevant(ctx, l)) continue;
    const st = ladderState(ctx, l), i = st.best < 0 || st.best >= l.tiers.length - 1 ? -1 : ladderTarget(ctx, l, st);
    if (i < 1) continue;
    const pick = weaponPick(ctx, l.tiers[i]), cost = weaponCost(ctx, l.tiers[i], pick.id);
    if (pick.ok && !powerGap(ctx, pick.id)?.far && (cost ? nearlyHave(ctx, cost) : affordableTier(ctx, l, st, i))) out.add(mainWeapon(ctx, l, st));
  }
  return out;
}

/** Доводка основного снаряжения: надетая броня + лучшее оружие из лестниц. */
export function upgradeRules(ctx, add) {
  const m = ctx.m;
  const main = [];
  const usable = it => itemAccess(it, m, { items: ctx.opts?.items }).ok;
  // Надетая броня может быть фермерской/шахтёрской — книги Hot Potato ей бесполезны.
  // Для доводки берём боевую броню: надетую, если она боевая, иначе лучший сет для данжей из хранилищ.
  const replaced = replacedSets(ctx);
  for (const it of m.inv?.armor || []) if (it?.id && usable(it) && !GATHERING_ARMOR.test(it.id) && !replaced.has(setOf(it.id))) main.push(it);
  // Если надет не сет Wither, а он есть в гардеробе — качать надо его (смешанный сет тоже считается)
  const allowedPieces = items => (items || []).map(it => it?.id && usable(it) ? it : null);
  const dlo = dungeonLoadout({ ...m, inv: { ...m.inv, armor: allowedPieces(m.inv?.armor), wardrobeSets: (m.inv?.wardrobeSets || []).map(set => ({ ...set, items: allowedPieces(set.items) })) } });
  if (dlo && !main.some(it => witherFamily(it.id)) && dlo.wither >= 3) {
    main.length = 0;
    for (const p of dlo.pieces) if (!GATHERING_ARMOR.test(p.item.id) && !replaced.has(setOf(p.item.id))) main.push(p.item);
  }
  if (!main.length) {
    const dl0 = LADDERS.ladders.find(x => x.kind === 'armor' && x.cat === 'Dungeons');
    const dl = dl0 && classLadder(ctx, dl0);
    const st = dl ? ladderState(ctx, dl) : { best: -1 };
    if (st.best >= 0) {
      const t = st.heldTier(st.best);
      const set = [t.set, ...(t.altSets || [])].find(x => setPieces(ctx, x) >= 3 && !replaced.has(x));
      // целого сета нет — броня из частей разных сетов (ladderState): те, что игрок не сменит
      const ids = t.set ? (set ? setIds(set) : []) : t.ids.filter(id => !replaced.has(setOf(id)));
      for (const id of ids) { const it = copiesOf(ctx.owned, id).find(usable); if (it) main.push(it); }
    }
  }
  // лучшее оружие: верхняя полученная ступень лестницы класса. До Catacombs 15 оружие меняется каждые несколько этажей, и то, на смену
  // которому следующее уже по силам (replaced), тоже не доводим
  for (const l0 of (m.dungeons?.catacombs?.level || 0) >= 15 ? LADDERS.ladders.filter(isClassWeapon) : []) {
    const l = classLadder(ctx, l0);
    if (!relevant(ctx, l)) continue;
    const id = mainWeapon(ctx, l, ladderState(ctx, l));
    const it = id && !replaced.has(id) && copiesOf(ctx.owned, id).find(usable);
    if (it) main.push(it);
  }
  if (!main.length) return;

  const lines = [];
  let cost = 0;
  const items = new Set();
  const masterDone = Object.values(m.dungeons?.masterFloors || {}).some(v => v > 0);
  // Есть константы NEU — точный чек-лист из того же движка, что и в карточке предмета (с ценой каждого шага)
  const constants = ctx.opts?.constants;
  const engine = constants?.enchants && constants?.essencecosts;
  for (const it of main) {
    if (engine) {
      let plan = null;
      try { plan = planItemUpgrades(it, { constants, getItem: () => null, priceOf: ctx.price, petPriceOf: () => 0, member: ctx.m }); } catch { plan = null; }
      if (plan) {
        // Гемы — отдельным шагом «Гемы в снаряжении» (качество под бюджет), здесь не повторяем
        // (превращение у Malik — тоже своим, dungeonizeRules)
        const top = plan.todo.filter(st => st.group !== 'gems' && st.key !== 'dungeonize' && !st.locked && st.cost != null && st.cost > 0).slice(0, 4);
        if (!top.length) continue;
        for (const st of top) { if (ctx.market) cost += st.cost; for (const p of st.parts || []) if (p.id && !p.id.startsWith('ESSENCE_')) items.add(p.id); }
        lines.push(ru`${it.name || ctx.name(it.id)} (прокачано на ${plan.score}%): ${top.map(st => (ctx.market ? tx`${st.title} ~${fmtCoins(st.cost)}` : st.title)).join('; ')}${plan.todo.length > top.length ? ru` · ещё ${plan.todo.length - top.length} ${plural(plan.todo.length - top.length, 'шаг', 'шага', 'шагов')} в карточке предмета` : ''}`);
        continue;
      }
    }
    const fixes = [];
    if (!it.recomb && ['LEGENDARY', 'MYTHIC', 'EPIC'].includes(it.rarity)) {
      fixes.push('Recombobulator 3000'); cost += ctx.price('RECOMBOBULATOR_3000'); items.add('RECOMBOBULATOR_3000');
    }
    const hpb = it.hpb || 0;
    if (hpb < 10) { fixes.push(tx`Hot Potato Book ×${10 - hpb}`); cost += ctx.price('HOT_POTATO_BOOK') * (10 - hpb); items.add('HOT_POTATO_BOOK'); }
    if (hpb < 15) { const n = Math.min(5, 15 - Math.max(10, hpb)); fixes.push(tx`Fuming Potato Book ×${n}`); cost += ctx.price('FUMING_POTATO_BOOK') * n; items.add('FUMING_POTATO_BOOK'); }
    if (typeFromLore(it.lore).dungeon) {
      const stars = it.stars || 0;
      if (stars < 5) fixes.push(ru`звёзды ${stars}/5 за эссенцию (Wither/Undead/Dragon — смотри в меню улучшения)`);
      else if (stars < 10 && masterDone) {
        const need = MASTER_STARS.slice(stars - 5);
        fixes.push(tx`Master Stars ${stars - 5}/5`);
        for (const s of need) { cost += ctx.price(s); items.add(s); }
      }
    }
    const isWeapon = !/(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.test(it.id);
    if (isWeapon && !Object.keys(it.enchants || {}).some(e => e.startsWith('ultimate_'))) fixes.push('ультимативное зачарование');
    if (fixes.length) lines.push(tx`${it.name || it.id}: ${fixes.join(', ')}`);
  }
  if (!lines.length) return;
  if (!ctx.market) cost = 0; // рынка нет: цена ничего не говорит, материалы добывают
  add({
    id: 'gear-upgrades', cat: 'Снаряжение', priority: 64, effort: ctx.market ? 'монеты' : 'нужно добыть',
    title: ru`Доведи основное снаряжение до максимума (${lines.length} ${lines.length === 1 ? 'предмет' : lines.length < 5 ? 'предмета' : 'предметов'})`,
    why: ru`Улучшения уже имеющихся вещей почти всегда дешевле, чем следующий сет, а прибавка к урону и защите заметная.${cost ? ru` Всего ~${fmtCoins(cost)}.` : ''}`,
    how: lines,
    items: [...items],
    cost: cost || undefined,
    payoff: 'Больше урона и защиты без смены сета',
    link: 'gear',
  });
}

// С чего начать Equipment для боя, по слотам. Arachne's (без требований) и Ender (Combat 12) — дроп мобов, привязаны к профилю: их добывают сами.
// Molten (Combat 22) сильнее, но он из сундуков Kuudra (~1% на часть): его советуем купить, а без рынка остаётся Ender.
// Требования — itemAccess, откуда падает и с каким шансом — карточка справочника
const ARACHNE = ['ARACHNE_NECKLACE', 'ARACHNE_CLOAK', 'ARACHNE_BELT', 'ARACHNE_GLOVES'];
const ENDER = ['ENDER_NECKLACE', 'ENDER_CLOAK', 'ENDER_BELT', 'ENDER_GAUNTLET'];
const MOLTEN = ['MOLTEN_NECKLACE', 'MOLTEN_CLOAK', 'MOLTEN_BELT', 'MOLTEN_BRACELET'];
const SLOT_RU = ['ожерелье', 'плащ', 'пояс', 'перчатки'];
const slotOfType = t => (/NECKLACE/.test(t) ? 0 : /CLOAK/.test(t) ? 1 : /BELT/.test(t) ? 2 : /GLOVES|BRACELET/.test(t) ? 3 : -1);

/** Откуда вещь по карточке справочника: «Enderman, 2,5%»; null — в этом режиме её не добыть, '' — справочник не подключён */
function dropText(ctx, id) {
  const cat = getCatalog();
  if (!cat?.items?.[id]) return '';
  const { sources } = sourcesFor(id, cat, ctx.m.gameMode);
  // моб именно этого режима (Enderman на острове Stranded) важнее общего
  const s = sources.filter(x => x.kind === 'drop').sort((a, b) => Number(!!b.modes) - Number(!!a.modes) || (b.chance || 0) - (a.chance || 0))[0] || sources[0];
  if (!s) return null;
  const mob = s.kind === 'drop' && String(s.mobName || cat.nodes?.[`mob:${s.by}`]?.name || '').replace(/§.| \(Stranded\)$/g, '');
  return mob ? tx`${mob}${s.chance ? tx`, ${String(+(s.chance * 100).toFixed(2)).replace('.', ',')}%` : ''}` : s.text || '';
}

/** Слоты Equipment, для которых у игрока уже есть вещь вне надетого (Wardrobe, хранилища): slot → вещь */
function ownedEquipBySlot(ctx) {
  const out = new Map();
  const list = ctx.gear?.equipment || [];
  for (const it of list) {
    if (!it?.id || it.where === 'Экипировка' || !itemAccess(it, ctx.m, { items: ctx.opts?.items }).ok) continue;
    const s = slotOfType(String(it.type || ''));
    if (s >= 0 && !out.has(s)) out.set(s, it);
  }
  return out;
}

export function equipmentRules(ctx, add) {
  if (ctx.m.inv?.apiDisabled) return;
  const eq = ctx.m.inv?.equipment || [];
  const empty = [0, 1, 2, 3].filter(i => !eq[i]?.id || !itemAccess(eq[i], ctx.m, { items: ctx.opts?.items }).ok);
  if (!empty.length) return;
  // Пустой слот, а вещь для него уже есть (данжевый набор в Wardrobe и т. п.): надеть, а не покупать Molten
  const owned = ownedEquipBySlot(ctx);
  const have = empty.filter(i => owned.has(i));
  const none = empty.filter(i => !owned.has(i));
  if (have.length) {
    add({
      id: 'gear-equipment-wear', cat: 'Снаряжение', priority: 40, effort: 'минуты',
      title: ru`Надень Equipment из Wardrobe: пусто ${have.length} из 4`,
      why: 'Ожерелье, плащ, пояс и перчатки дают статы так же, как броня. Вещи для этих слотов у тебя уже есть.',
      how: have.map(i => tx`${SLOT_RU[i]}: ${owned.get(i).name || owned.get(i).id}${owned.get(i).where ? tx` (${owned.get(i).where})` : ''}`),
      items: have.map(i => owned.get(i).id),
      link: 'gear',
    });
  }
  if (!none.length) return;
  const island = profileMode(ctx.m.gameMode).id === 'island';
  const can = id => itemAccess({ id }, ctx.m, { items: ctx.opts?.items }).ok;
  const buy = ctx.market ? none.map(i => MOLTEN[i]).filter(can) : [];
  // Stranded: своего Enderman остров знает, остального из The End и Spider's Den там нет — берём только то, что справочник разрешает в этом режиме
  const drops = set => none.map(i => set[i]).filter(can).map(id => ({ id, from: dropText(ctx, id) })).filter(x => x.from !== null && (!island || x.from));
  const ender = buy.length ? [] : drops(ENDER), farm = buy.length || ender.length ? ender : drops(ARACHNE);
  const ids = buy.length ? buy : farm.map(x => x.id);
  if (!ids.length) return;
  // части с одного моба — одной строкой
  const byMob = new Map();
  for (const x of farm) byMob.set(x.from, [...(byMob.get(x.from) || []), ctx.name?.(x.id) || x.id]);
  const ways = [...byMob].map(([from, names]) => tx`${names.join(', ')}${from ? tx` — ${from}${names.length > 1 ? ' на каждую' : ''}` : ''}`);
  add({
    id: 'gear-equipment', cat: 'Снаряжение', priority: buy.length ? 70 : 52, effort: buy.length ? 'минуты, нужны монеты' : 'часы',
    title: ru`Заполни ${none.length} ${plural(none.length, 'пустой слот', 'пустых слота', 'пустых слотов')} экипировки`,
    why: 'Ожерелье, плащ, пояс и перчатки дают статы так же, как броня. Пустой слот — потерянные характеристики.',
    how: [
      ...(buy.length ? ['Для боя купи Molten на Auction House: каждая часть даёт Strength, Health и Defense']
        : island ? ways
          : ender.length ? ['Для боя начни с Ender: на End Island его статы удваиваются', ...ways]
            // вики Arachne's_Keeper: снаряды и магия на него не действуют; четыре части с бонусом набора дают +60 Health и +40 Defense — как четыре Ender
            : ['До Combat 12 подойдёт Arachne\'s Equipment, требований у него нет. Arachne\'s Keeper в Spider\'s Den бей мечом: стрелы и магия на него не действуют', ...ways,
              'С Combat 12 — Ender с мобов The End: статы как у полного набора Arachne\'s, а на End Island удваиваются']),
      // вики White Belt: первая награда Dojo, очков не требует; на Crimson Isle пускают с Combat 22
      ...(none.includes(2) && !island && (ctx.m.skills?.combat?.level || 0) >= 22 ? ['Пояс можно получить и бесплатно: White Belt — первая награда Dojo на Crimson Isle, от очков он растёт до Black Belt'] : []),
      island ? 'Под занятие — свой набор: блок Equipment в гайдах Farming, Fishing и слееров' : 'Под занятие — свой набор: блок Equipment в гайдах Mining, Farming, Fishing, Dungeons и слееров',
    ],
    items: ids,
    // Цена покупки на пустые слоты: без неё шаг выглядел бесплатным и вставал наверх даже на пустом профиле
    cost: buy.map(id => ctx.price(id)).filter(Boolean).reduce((x, p) => x + p, 0) || undefined,
    link: 'gear',
  });
}

/** План гемов: из разбора снаряжения (ядро считает его по ценам покупки) или здесь же по ценам плана */
export function gemsOf(ctx) {
  if (ctx.gear?.gems) return ctx.gear.gems;
  const costs = ctx.opts?.constants?.gemstonecosts;
  if (!costs || !ctx.gear) return null;
  try {
    return gemPlan(gemCandidates(ctx.gear, ctx.m, classify, ctx.opts?.items), { costs, price: ctx.buy || ctx.price, sell: ctx.price, market: ctx.market, coins: ctx.liquid, stock: ctx.m.inv?.sacks, stats: ctx.power?.world || null });
  } catch { return null; }
}

/** Гемы: пустые и закрытые слоты, камень не под роль — самые выгодные шаги под бюджет игрока */
export function gemRules(ctx, add) {
  const g0 = gemsOf(ctx);
  // в сет, который велено сменить (replacedSets), камни не советуем
  const replaced = g0?.moves?.length ? replacedSets(ctx) : new Set();
  const keep = it => !replaced.has(setOf(it.itemId || it.id));
  const slots = replaced.size ? (g0.items || []).filter(keep).flatMap(it => it.slots || []) : null;
  const g = replaced.size ? { ...g0, moves: g0.moves.filter(keep), summary: { ...g0.summary, empty: slots.filter(x => !x.locked && !x.current).length, locked: slots.filter(x => x.locked).length } } : g0;
  if (!g?.moves?.length) return;
  const s = g.summary;
  if (ctx.market) {
    // Те же шаги, что «выгодные шаги» в Снаряжении: в пределах 20% денег; не хватает ни на один — просто самые выгодные
    const priced = g.moves.filter(m => m.cost != null), afford = priced.filter(m => m.inBudget);
    const top = (afford.length ? afford : priced).slice(0, 5);
    if (!top.length) return;
    const cost = top.reduce((n, m) => n + m.cost, 0);
    const holes = s.empty + s.locked;
    add({
      id: 'gear-gems', cat: 'Снаряжение', priority: s.empty ? 60 : 48, effort: 'минуты, нужны монеты',
      title: holes ? ru`Гемы: ${holes} ${plural(holes, 'пустой или закрытый слот', 'пустых или закрытых слота', 'пустых или закрытых слотов')} в снаряжении` : ru`Гемы: поднять качество камней в снаряжении`,
      why: ru`Камень в слоте даёт стат вещи навсегда. Самые выгодные ${top.length} ${plural(top.length, 'шаг', 'шага', 'шагов')} — ~${fmtCoins(cost)} на Bazaar.${afford.length ? ' Качество подобрано под твои деньги.' : ' Пока дороже 20% твоих денег: вернись к шагу позже.'}`,
      how: [
        ...top.map(m => tx`${m.item}, ${m.typeRu} слот: ${m.locked ? ru`открыть слот и вставить ` : m.current ? tx`${m.current} → ` : ru`вставить `}${m.name} (${m.text})${m.have ? ru` — камень уже есть` : ''}${m.cost ? tx` ~${fmtCoins(m.cost)}` : ''}`),
        'Вставить и снять камень — Gemstone Grinder у Geo в Dwarven Mines (Dwarven Village). Снять платно, камень возвращается',
      ],
      items: [...new Set(top.map(m => m.id))],
      cost,
      payoff: 'Больше статов на тех же вещах',
      link: 'gear',
    });
  } else {
    const top = g.moves.filter(m => !m.locked || !m.unlock?.items?.length).slice(0, 5);
    if (!top.length || !(s.empty + s.locked)) return;
    add({
      id: 'gear-gems', cat: 'Снаряжение', priority: 44, effort: 'нужно добыть',
      title: ru`Гемы: ${s.empty + s.locked} ${plural(s.empty + s.locked, 'пустой слот', 'пустых слота', 'пустых слотов')} в снаряжении`,
      why: 'Камни добываются в Crystal Hollows и крафтятся: 80 штук дают камень следующего качества. Fine — уже хорошая прибавка.',
      how: [
        ...top.map(m => tx`${m.item}, ${m.typeRu} слот: ${m.name} (${m.text})`),
        'Вставить камень — Gemstone Grinder у Geo в Dwarven Mines (Dwarven Village)',
      ],
      items: [...new Set(top.map(m => m.id))],
      link: 'gear',
    });
  }
}
