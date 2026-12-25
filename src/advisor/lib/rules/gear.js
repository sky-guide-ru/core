// Снаряжение: лестницы брони/оружия/инструментов под этап и доводка надетого (рекомб, книги, звёзды).
import { profileMode } from '../../../lib/profile-mode.js';
import { itemAccess } from '../../../calc/item-access.js';
import { GEAR_LADDERS as LADDERS, tierOwnIds } from '../../../catalog/gear.js';
import { SLOTS, KUUDRA_TIERS, KUUDRA_FAMILIES, kuudraFamilyName, kuudraFamilyForClass } from '../../../catalog/armor.js';
import { fmtCoins, setPieces, plural, copiesOf, ownsItem } from '../util.js';
import { planItemUpgrades, classify } from '../../../analysis/item-upgrades.js';
import { gemPlan, gemCandidates } from '../../../calc/gems.js';
import { ownKuudraSet, kuudraUpgradePlan, kuudraSetName } from './kuudra-upgrade.js';
import { witherFamily, witherOwned, dungeonLoadout } from '../loadouts.js';
import { ru } from '../../../../i18n/msg.js';
import { tx } from '../../../../i18n/msg.js';
import { getCatalog } from '../../../plan/catalog-link.js';
import { priceCard } from '../../../catalog/price.js';
import { sourcesFor } from '../../../catalog/modes.js';

// Первая буква заглавная — одной вставкой, чтобы английская версия нашла заметку в словаре целиком
const capFirst = s => s[0].toUpperCase() + s.slice(1);

const KUUDRA_REP = KUUDRA_TIERS.map(t => t.rep);
const KUUDRA_RUN = KUUDRA_TIERS.map(t => t.key);
// Сеты для сбора ресурсов: их не качают книгами Hot Potato (дают только здоровье и защиту)
const GATHERING_ARMOR = /^(FERMENTO|HELIANTHUS|SQUASH|CROPIE|MELON|FARM_SUIT|FARM_ARMOR|RANCHERS|PUMPKIN|MINERAL|GLACITE|DIVAN|SORROW|LAPIS_ARMOR|MINER_OUTFIT|ARMOR_OF_YOG|HARDENED_DIAMOND|SPONGE|ANGLER|SHARK_SCALE|DIVER|THUNDER|MAGMA_LORD|BIOHAZARD|SALMON|LUMBERJACK|FIG|ARMOR_OF_THE_RESISTANCE)/;
const MASTER_STARS = ['FIRST_MASTER_STAR', 'SECOND_MASTER_STAR', 'THIRD_MASTER_STAR', 'FOURTH_MASTER_STAR', 'FIFTH_MASTER_STAR'];

/** Актуальна ли лестница для этого профиля. */
function relevant(ctx, l) {
  const m = ctx.m;
  const cls = m.dungeons?.selectedClass;
  const cata = m.dungeons?.catacombs?.level || 0;
  const sk = k => m.skills?.[k]?.level || 0;
  switch (l.id) {
    // Ранний этап: пока нет данжевого/слеерского снаряжения своей ступени — первая броня и меч
    case 'starter-armor':
    case 'starter-weapon': {
      if (cata >= 15) return false;
      const others = LADDERS.ladders.filter(x => x.kind === l.kind && !x.id.startsWith('starter-') && x.cat !== 'Mining' && x.cat !== 'Garden' && x.cat !== 'Fishing');
      return !others.some(x => ladderState(ctx, x, { own: true }).best >= 0);
    }
    case 'dungeon-archer-weapon':
    case 'dungeon-mage-weapon':
      return cata >= 15 && (!cls || l.classes.includes(cls));
    case 'dungeon-melee-weapon': return cata >= 15 && l.classes.includes(cls);
    case 'dungeon-armor': return cata >= 15;
    case 'ender-slayer-weapon': return (m.slayers?.enderman?.level || 0) >= 1;
    // Final Destination — броня для прокачки Voidgloom; на максимальном 9 уровне её уже не советуем
    case 'ender-slayer-armor': { const lv = m.slayers?.enderman?.level || 0; return lv >= 1 && lv < 9; }
    case 'zombie-slayer-weapon': return (m.slayers?.zombie?.level || 0) >= 3;
    // До 2 уровня кинжалы ещё нельзя взять в руки: путь к ним описывает шаг «Начни Inferno Demonlord»
    case 'blaze-slayer-weapon': return (m.slayers?.blaze?.level || 0) >= 2;
    case 'kuudra-armor': return !!m.crimson?.faction;
    case 'mining-drill':
    case 'mining-armor': return sk('mining') >= 30;
    case 'farming-armor': return sk('farming') >= 30;
    case 'fishing-armor':
    case 'fishing-rod': return sk('fishing') >= 20;
    default: return true;
  }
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

/** Тир с понятным именем: для брони Kuudra — сет под игрока (fam), без него — тир без семейства. */
export function tierLabel(l, i, fam = null) {
  const t = l.tiers[i];
  if (l.kind !== 'kuudra-armor') return t;
  if (fam) return { ...t, name: ru`${KUUDRA_RU[t.prefix]}${kuudraFamilyName(fam)} Armor (${KUUDRA_FAMILY_RU[fam] || 'броня Kuudra'})` };
  return t; // название тира без семейства — в справочнике (gear-ladders.json)
}

function tierAccess(ctx, ladder, tier) {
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

/** Индекс лучшего полученного тира (−1 если ничего) и цена тира. */
export function ladderState(ctx, l, opts = {}) {
  const tierOwned = t => {
    if (!tierAccess(ctx, l, t).ok) return false;
    if (l.kind === 'kuudra-armor') return l.families.some(f => setPieces(ctx, tx`${t.prefix}${f}`) >= 3);
    // Броня Wither смешивается: Necron + Maxor + Storm… — это один сет с общим бонусом Witherborn
    if (t.set && witherFamily(tx`${t.set}_HELMET`)) return witherOwned(ctx.owned).slotsCovered >= 3 || (dungeonLoadout(ctx.m)?.wither || 0) >= 3;
    if (t.set) return [t.set, ...(t.altSets || [])].some(s => setPieces(ctx, s) >= 3);
    return tierOwnIds(t).some(id => ownsItem(ctx.owned, id));
  };
  const tierPrice = t => {
    if (l.kind === 'kuudra-armor') {
      // цена сета под игрока, а не самого дешёвого семейства: лучнику нужен Terror, а не Crimson
      const fam = kuudraFamilyFor(ctx, l.families);
      const own = SLOTS.reduce((s, sl) => s + ctx.price(tx`${t.prefix}${fam}_${sl}`), 0);
      if (own) return own;
      const per = l.families.map(f => SLOTS.reduce((s, sl) => s + ctx.price(tx`${t.prefix}${f}_${sl}`), 0)).filter(Boolean);
      return per.length ? Math.min(...per) : 0;
    }
    if (t.set) {
      const per = [t.set, ...(t.altSets || [])].map(s => SLOTS.reduce((sum, sl) => sum + ctx.price(tx`${s}_${sl}`), 0)).filter(Boolean);
      return per.length ? Math.min(...per) : 0;
    }
    const ps = (t.ids || []).map(id => ctx.price(id)).filter(Boolean);
    return ps.length ? Math.min(...ps) : 0;
  };
  let best = -1;
  l.tiers.forEach((t, i) => { if (tierOwned(t)) best = i; });
  // лестницы продолжают друг друга через общую ступень (Superior Dragon — последняя в starter-armor и первая в dungeon-armor):
  // взятая ступень выше общей в другой лестнице закрывает эту лестницу до общей ступени (в Shadow Assassin не советуем Strong Dragon)
  if (!opts.own) for (const [mine, other, j] of linksOf(l)) if (mine > best && ladderState(ctx, other, { own: true }).best > j) best = mine;
  // первая броня и меч (starter-*): у игрока уже есть боевая вещь того же вида сильнее вершины лестницы (strongerOwned)
  if (!opts.own && /^starter-/.test(l.id) && best < l.tiers.length - 1 && strongerOwned(ctx, l)) best = l.tiers.length - 1;
  return { best, tierPrice, tierOwned };
}

const COMBAT_ROLES = new Set(['melee', 'tank', 'mage', 'archer', 'healer']);
const STAGE_ORDER = ['novice', 'early', 'mid', 'late', 'endgame'];
// меч сильнее вершины, если не слабее ни по Damage, ни по Strength (Aspect of the Dragons 225/100 против Aspect of the End 100/100)
const strongerWeapon = (st, tops) => tops.every(t => (st?.damage || 0) >= (t?.damage || 0) && (st?.strength || 0) >= (t?.strength || 0));
// сила вещи по статам справочника: оружие — Damage + Strength, броня — Health + Defense (у нагрудника)
const power = (st, weapon) => (weapon ? (st?.damage || 0) + (st?.strength || 0) : (st?.health || 0) + (st?.defense || 0));
/** У игрока есть боевая вещь того же вида, что вершина стартовой лестницы, позже по этапу справочника и не слабее по статам; меч — боевой (melee), броня — сетом (Aspect of the Dragons у игрока — Aspect of the End уже не «следующий шаг»).
 * Рыбацкая броня (Sea Creature Chance) и вещи Rift (свои статы) не в счёт. */
function strongerOwned(ctx, l) {
  const items = getCatalog()?.items;
  if (!items) return false;
  const weapon = l.kind === 'weapon';
  const top = l.tiers[l.tiers.length - 1];
  const topIds = (top.ids || (top.set ? [`${top.set}_CHESTPLATE`] : [])).filter(x => items[x]);
  const topStage = Math.min(...topIds.map(x => STAGE_ORDER.indexOf(items[x].labels?.stage?.from)).filter(x => x >= 0));
  const topPower = Math.max(0, ...topIds.map(x => power(items[x].stats, weapon)));
  if (!Number.isFinite(topStage) || !(topPower > 0)) return false;
  const cat = weapon ? (l.style === 'bow' ? 'BOW' : 'SWORD') : 'CHESTPLATE';
  for (const id of ctx.owned.keys()) {
    const it = items[id];
    if (it?.category !== cat || !(it.labels?.role || []).some(r => (weapon ? r === 'melee' || r === 'archer' : COMBAT_ROLES.has(r)))) continue;
    if (it.stats?.sea_creature_chance || Object.keys(it.stats || {}).some(k => /^rift_/.test(k))) continue;
    if (STAGE_ORDER.indexOf(it.labels?.stage?.from) <= topStage) continue;
    if (weapon ? !strongerWeapon(it.stats, topIds.map(x => items[x].stats)) : power(it.stats, false) < topPower) continue;
    // броня — сетом: нагрудник и ещё хотя бы две части того же сета (одна часть в сундуке не заменяет первую броню)
    if (!weapon) { const pre = id.replace(/_CHESTPLATE$/, ''); if (['HELMET', 'LEGGINGS', 'BOOTS'].filter(x => ctx.owned.has(`${pre}_${x}`)).length < 2) continue; }
    return true;
  }
  return false;
}
/** Общие ступени лестницы с другими лестницами того же вида: [индекс здесь, другая лестница, индекс там] */
const LINKS = new Map();
const tierKeys = t => [...tierOwnIds(t), ...[t.set, ...(t.altSets || [])].filter(Boolean).map(x => `set:${x}`)];
function linksOf(l) {
  if (!LINKS.has(l.id)) {
    const out = [];
    l.tiers.forEach((t, i) => {
      const ids = new Set(tierKeys(t));
      for (const o of LADDERS.ladders) {
        if (o.id === l.id || o.kind !== l.kind) continue;
        o.tiers.forEach((u, j) => { if (tierKeys(u).some(x => ids.has(x))) out.push([i, o, j]); });
      }
    });
    LINKS.set(l.id, out);
  }
  return LINKS.get(l.id);
}

/** Лучший лук игрока из лестницы лучника: { idx, name } или null. Лук — отдельный стиль игры, не замена мечу */
function ownedBow(ctx) {
  const l = LADDERS.ladders.find(x => x.style === 'bow');
  if (!l) return null;
  const { best } = ladderState(ctx, l);
  if (best < 0) return null;
  const id = tierOwnIds(l.tiers[best]).find(x => ownsItem(ctx.owned, x));
  return { idx: best, name: id ? ctx.name(id) : l.tiers[best].name, top: best >= 1 };
}

export function ladderRules(ctx, add) {
  const bow = ownedBow(ctx);
  for (const l of LADDERS.ladders) {
    if (!relevant(ctx, l)) continue;
    const st = ladderState(ctx, l);
    const { tierPrice } = st;
    let { best } = st;
    // Кинжалы Blaze могут быть не видны (закрытый API, лежат у друга), но победы на T2+ без них невозможны —
    // значит, первая пара есть: не советуем её купить
    if (l.id === 'blaze-slayer-weapon' && best < 0 && Object.entries(ctx.m.slayers?.blaze?.kills || {}).some(([t, k]) => Number(t) >= 2 && k > 0)) best = 0;
    // Пары кинжалов ещё нет: её советует шаг Blaze-слеера («Возьми кинжалы…»), второй шаг про то же не нужен
    if (l.id === 'blaze-slayer-weapon' && best < 0) continue;
    if (best >= l.tiers.length - 1) continue;
    // Цель — самый высокий тир, требования к которому уже выполнены (нет смысла советить Voidwalker при Enderman 7),
    // и который по карману: Divan's Drill за 2 млрд при 7 млн на руках — не следующий шаг, лучше ближайший тир
    const nw = ctx.gear?.networth?.total || 0;
    const affordable = i => { const c = tierPrice(l.tiers[i]); return !ctx.market || !c || c <= Math.max((ctx.liquid || 0) * 3, nw * 0.15, 5_000_000); };
    let targetIdx = best + 1;
    for (let i = l.tiers.length - 1; i > best; i--) if (tierAccess(ctx, l, l.tiers[i]).ok && (i === best + 1 || affordable(i))) { targetIdx = i; break; }
    if (l.kind === 'kuudra-armor') {
      // Броня Kuudra тира N надевается только после прохождения Kuudra этого тира (а тир открывает репутация).
      // Пока тир не пройден, улучшать броню рано: к нему ведут шаги «Kuudra» и «Добери репутацию»
      const rep = Math.max(ctx.m.crimson?.barbarianRep || 0, ctx.m.crimson?.mageRep || 0);
      const open = Math.min(KUUDRA_REP.filter(r => rep >= r).length - 1, l.tiers.length - 1);
      const runs = ctx.m.crimson?.kuudra || {};
      const done = i => (runs[KUUDRA_RUN[i]] || 0) > 0;
      targetIdx = -1;
      for (let i = open; i > best; i--) if (done(i)) { targetIdx = i; break; }
      if (targetIdx < 0) continue;
    }
    // Своя броня Kuudra: не «купи», а как улучшить именно её (престиж у кузнеца), с ценой и сравнением с покупкой
    const own = l.kind === 'kuudra-armor' ? ownKuudraSet(ctx, l.families) : null;
    if (own && own.tier === best) {
      const plan = kuudraUpgradePlan(ctx, own, targetIdx);
      const from = kuudraSetName(own.fam, own.tier), to = kuudraSetName(own.fam, targetIdx);
      const cost = !ctx.market ? 0 : plan.cheaper === 'buy' ? plan.buyNet : plan.upgradeCost || plan.buyNet;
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
    const kfam = l.kind === 'kuudra-armor' ? kuudraFamilyFor(ctx, l.families) : null;
    const next = tierLabel(l, targetIdx, kfam);
    const req = tierAccess(ctx, l, next);
    // Своё оружие/броня уже есть, а следующий тир закрыт уровнем слеера, скилла или HotM — покупать его рано.
    // К нему ведёт свой шаг («Revenant Horror 7 → 8 … Откроет: Halberd of the Shredded»), отдельный «Купить» не показываем.
    // Первый тир ветки (best < 0) остаётся целью: с ним понятно, зачем вообще качать слеера.
    if (best >= 0 && !req.ok && lockStepId(next.req)) continue;
    const buyCost = tierPrice(next);
    const have = best >= 0 ? tierLabel(l, best, kfam).name : null;
    // Самые важные ветки для текущего этапа среднего профиля — данжи и Kuudra
    const base = ({ 'Снаряжение': 64, 'Dungeons': 70, 'Crimson Isle и Kuudra': 62, 'Slayers': 46, 'Mining': 36, 'Garden': 34, 'Fishing': 30 }[l.cat] ?? 40) - (best < 0 && l.kind !== 'kuudra-armor' && l.cat !== 'Dungeons' ? 6 : 0);
    const items = next.ids || (next.set ? SLOTS.map(s => tx`${next.set}_${s}`) : l.families ? SLOTS.map(s => tx`${next.prefix}${kfam || l.families[0]}_${s}`) : []);
    // Меч против слеера при сильном луке (Juju, Terminator): лук и ближний бой — разные стили, меч не обязателен.
    // Кинжалы Inferno Demonlord исключение: без нужной Attunement урон по щиту босса режется на 99%
    const bowAlt = l.style === 'melee' && l.cat === 'Slayers' && l.id !== 'blaze-slayer-weapon' && bow?.top;
    // Крафт из материалов по живым ценам (справочник, catalog/price.js) заметно дешевле готовой вещи — шаг «скрафтить»:
    // Hardened Diamond Armor на аукционе ~1,9 млн, а из 24 Enchanted Diamond ~31 тыс.
    const craft = ctx.market && buyCost ? craftDeal(ctx, next.ids ? [next.ids[0]] : items) : null;
    const crafted = craft && craft.cost < buyCost * 0.8 ? craft : null;
    const cost = crafted ? crafted.cost : buyCost;
    add({
      id: tx`gear-${l.id}`, cat: l.cat, priority: base + (req.ok ? 8 : -12) - (bowAlt ? 15 : 0), effort: cost ? 'монеты' : 'часы',
      title: best >= 0 ? tx`${l.titleRu}: ${have} → ${next.name}` : ru`${l.titleRu}: начни с ${next.name}`,
      why: tx`${capFirst(next.note)}.${req.ok ? '' : ru` Сначала ${req.text}.`}${cost ? ru` Цена сейчас ~${fmtCoins(cost)}.` : ''}`,
      how: [
        // Без рынка: где добыть (по первой части сета — у частей один источник), или у какого NPC купить
        !req.ok ? tx`Сначала выполни требования: ${req.text}.` : !ctx.market && items.length ? (() => { const h = ctx.obtain(items[0]); return h?.kind === 'npc' ? ru`Купить у NPC ${h.npcName}: ${next.name}` : ru`Добыть: ${next.name} — ${h?.text || 'добыть самому'}`; })()
          : crafted ? ru`Скрафтить: ${next.name} — материалы ~${fmtCoins(crafted.cost)}${crafted.req ? ru` (${crafted.req})` : ''}; готовая на Auction House ~${fmtCoins(buyCost)}`
          : cost ? ru`Купить: ${next.name} — ~${fmtCoins(cost)} на Auction House` : ru`Получить: ${next.name}`,
        ...(l.kind === 'kuudra-armor' && ctx.market ? ['Следующий тир можно получить и престижем: часть с 10 звёздами улучшается у кузнеца (Blacksmith) за эссенцию Crimson, Kuudra Teeth и монеты — часто дешевле, чем покупать готовый сет'] : []),
        ...(best >= 0 ? [ctx.market ? ru`Старое снаряжение (${tierLabel(l, best, kfam).name}) можно продать, когда перейдёшь на новое` : ru`Старое снаряжение (${tierLabel(l, best, kfam).name}) можно продать NPC, когда перейдёшь на новое`] : []),
        ...(bowAlt ? [ru`У тебя есть ${bow.name}: лук — свой стиль игры. Если ходишь на этого босса с луком, меч можно не брать; он нужен для ближнего боя`] : []),
      ],
      items,
      cost: cost || undefined,
      payoff: next.note,
      link: 'gear',
      mapNode: tx`ladder:${l.id}:${targetIdx}`,
    });
  }
}

// Себестоимость крафта вещей ступени по справочнику и живым ценам: { cost, req } или null, если хоть одну не скрафтить
function craftDeal(ctx, ids) {
  const cat = getCatalog();
  if (!cat || !ids.length) return null;
  const market = { info: x => { const p = ctx.price(x); return p > 0 ? { quote: { buy: p } } : null; } };
  let cost = 0, req = null;
  for (const id of ids) {
    const c = priceCard(id, cat, market, { depth: 2 })?.craft;
    if (!c?.cost) return null;
    cost += c.cost;
    const r = String(cat.sources?.[c.via]?.req || '').replace(/^Requires:?\s*/, '');
    if (r && !req) req = /[IVX]+$/.test(r) && !/Slayer|HotM/.test(r) ? ru`нужна коллекция ${r}` : ru`нужно: ${r}`;
  }
  return { cost, req };
}

const isDungeonItem = it => /DUNGEON/.test((it.lore?.[it.lore.length - 1] || '').replace(/§./g, ''));

/** Доводка основного снаряжения: надетая броня + лучшее оружие из лестниц. */
export function upgradeRules(ctx, add) {
  const m = ctx.m;
  const main = [];
  const usable = it => itemAccess(it, m, { items: ctx.opts?.items }).ok;
  // Надетая броня может быть фермерской/шахтёрской — книги Hot Potato ей бесполезны.
  // Для доводки берём боевую броню: надетую, если она боевая, иначе лучший сет для данжей из хранилищ.
  for (const it of m.inv?.armor || []) if (it?.id && usable(it) && !GATHERING_ARMOR.test(it.id)) main.push(it);
  // Если надет не сет Wither, а он есть в гардеробе — качать надо его (смешанный сет тоже считается)
  const allowedPieces = items => (items || []).map(it => it?.id && usable(it) ? it : null);
  const dlo = dungeonLoadout({ ...m, inv: { ...m.inv, armor: allowedPieces(m.inv?.armor), wardrobeSets: (m.inv?.wardrobeSets || []).map(set => ({ ...set, items: allowedPieces(set.items) })) } });
  if (dlo && !main.some(it => witherFamily(it.id)) && dlo.wither >= 3) {
    main.length = 0;
    for (const p of dlo.pieces) if (!GATHERING_ARMOR.test(p.item.id)) main.push(p.item);
  }
  if (!main.length) {
    const dl = LADDERS.ladders.find(x => x.kind === 'armor' && x.cat === 'Dungeons');
    const st = dl ? ladderState(ctx, dl) : { best: -1 };
    if (st.best >= 0) {
      const t = dl.tiers[st.best];
      const set = [t.set, ...(t.altSets || [])].find(x => setPieces(ctx, x) >= 3);
      for (const slot of SLOTS) { const it = copiesOf(ctx.owned, `${set}_${slot}`).find(usable); if (it) main.push(it); }
    }
  }
  // лучшее оружие: верхний полученный тир лестниц оружия, актуальных для профиля
  for (const l of LADDERS.ladders.filter(x => x.kind === 'weapon' && relevant(ctx, x) && x.cat === 'Dungeons')) {
    const { best } = ladderState(ctx, l);
    if (best < 0) continue;
    const id = tierOwnIds(l.tiers[best]).find(i => copiesOf(ctx.owned, i).some(usable));
    const it = id && copiesOf(ctx.owned, id).find(usable);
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
        const top = plan.todo.filter(st => st.group !== 'gems' && !st.locked && st.cost != null && st.cost > 0).slice(0, 4);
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
    if (isDungeonItem(it)) {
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
    title: ru`Заполни пустые слоты экипировки: ${none.length} из 4`,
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
  const buy = typeof ctx.opts?.buyPrice === 'function' ? id => Number(ctx.opts.buyPrice(id)) || ctx.price(id) : ctx.price;
  try {
    return gemPlan(gemCandidates(ctx.gear, ctx.m, classify, ctx.opts?.items), { costs, price: buy, sell: ctx.price, market: ctx.market, coins: ctx.liquid, stock: ctx.m.inv?.sacks, stats: ctx.power?.world || null });
  } catch { return null; }
}

/** Гемы: пустые и закрытые слоты, камень не под роль — самые выгодные шаги под бюджет игрока */
export function gemRules(ctx, add) {
  const g = gemsOf(ctx);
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
