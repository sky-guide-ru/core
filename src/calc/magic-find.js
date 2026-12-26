import { ru } from '../../i18n/msg.js';
import { activeAccessories } from './stats.js';
import { attrLevel } from './attributes.js';
import { COOKIE_BUFF, PATHFINDER_BUFF } from '../catalog/buffs.js';
import { MAGIC_FIND, MF_ACCESSORIES, MF_GOAL } from '../catalog/magic-find.js';
import { petScoreReward, computePetScore } from '../analysis/pet-score.js';
import { ownedItems, whereOwned } from '../lib/owned.js';
import { bestiaryFamilies, familyProgress } from './bestiary.js';
import { fmtCoins } from '../items-ru/lib/glossary.js';
import { shardCard } from '../catalog/ids.js';
// Magic Find игрока: из чего он складывается, сколько до полного набора и что взять дальше (дешевле за 1 Magic Find — раньше).
// Все числа — в справочнике (catalog/magic-find.js, реворк 0.27.3), здесь расчёт и подсказки.
// Чистые функции: профиль, константы NEU и цены приходят параметрами.
//
// Свои аксессуары считаем по тексту предмета из игры, а не по таблице: у Pulse Relic в профиле от 14.12.2026 строки «Magic Find»
// не было, хотя патч 0.27.3 и вики обещают +1.5. Таблица — для цели и советов.

/** Значок слеера: его типичный дроп */
const SLAYER_ICON = { zombie: 'REVENANT_FLESH', spider: 'TARANTULA_WEB', wolf: 'WOLF_TOOTH', enderman: 'NULL_SPHERE', blaze: 'DERELICT_ASHE', vampire: 'COVEN_SEAL' };

const SLAYER_LABEL = { zombie: 'Zombie', spider: 'Spider', wolf: 'Wolf', enderman: 'Enderman', blaze: 'Blaze', vampire: 'Vampire' };

const r1 = v => Math.round(v * 10) / 10;

/** Потолок стата */
export const MF_CAP = MAGIC_FIND.cap;

/** MF за уровни Combat: всего к этому уровню (к 60-му — 20) */
export function combatMf(level) {
  const lv = Math.max(0, Math.floor(level || 0));
  let mf = 0, from = 0;
  for (const [to, each] of MAGIC_FIND.combat) { mf += Math.max(0, Math.min(lv, to) - from) * each; from = to; }
  return r1(mf);
}

/** Прибавка за следующий уровень Combat */
export const combatNext = level => r1(combatMf(level + 1) - combatMf(level));

/** MF за уровни слеера: +1 на 1–8 и +2 на 9-м; Vampire (Рифт) — +1 на 1–4 и +2 на 5-м */
export function slayerMf(key, level) {
  const { each, last, levels, vampire } = MAGIC_FIND.slayer;
  const lv = Math.max(0, Math.floor(level || 0)), top = key === 'vampire' ? vampire : levels;
  return Math.min(lv, top - 1) * each + (lv >= top ? last : 0);
}

/** Magic Find против босса слеера: общий + уровни именно этого слеера (вики Magic_Find: Respective Slayer Levels — только Slayer Bosses) */
export const mfAgainstSlayer = (total, key, level) => r1(Math.min(MF_CAP, (Number(total) || 0) + slayerMf(key, level)));

/**
 * Magic Find, с которым посчитан способ «Заработка»: общий, у слеера ещё его уровни, при мэре или министре с Pathfinder — и перк.
 * @param {string[]} [perks] действующие перки мэра и министра
 */
export function methodMf(id, m, total, perks) {
  const key = /^slayer-(\w+)$/.exec(id)?.[1];
  const perk = perks?.includes('Pathfinder') ? (key ? PATHFINDER_BUFF.slayerMagicFind : PATHFINDER_BUFF.magicFind) : 0;
  return r1(Math.min(MF_CAP, (key ? mfAgainstSlayer(total, key, m?.slayers?.[key]?.level) : Number(total) || 0) + perk));
}

/** MF от Pet Score. table — та же таблица из NEU (порог → MF): она обрывается на 325 (+10), а в игре пороги идут до 500 (+13), берём большее */
export function petScoreMf(score, table) {
  let mf = petScoreReward(score).mf;
  for (const [min, v] of Object.entries(table || {})) if (score >= Number(min)) mf = Math.max(mf, Number(v?.magic_find) || 0);
  return mf;
}

/** Looting: MF по уровню чары, пока вещь в руке */
export const LOOTING_MF = [0, ...MAGIC_FIND.looting];

/** Уровень атрибута Magic Find по числу извлечённых осколков Cinderbat */
export const cinderbatLevel = shards => attrLevel(Math.max(0, shards || 0), MAGIC_FIND.attribute.rarity).level;

// Улучшения, которых нет в API профиля: игрок проверяет их сам. Что сделать, чтобы прибавка появилась
const ONCE_TEXT = {
  account: x => ({ icon: 'NETHER_STAR', label: 'Magic Find в Account Upgrades', note: ru`бесплатно у ${x.npc}: ${x.mf / x.each} уровней, всего ${x.days} дн.` }),
  divine_gift: x => ({ label: 'Divine Gift', note: ru`+${x.each} за каждый съеденный, до ${x.mf}. ${x.place}: ${fmtCoins(x.coins)} за штуку, вход с ${x.pass}`, cost: x.coins * x.mf / x.each }),
  beacon: x => ({ label: 'Beacon на Private Island', note: ru`+${String(x.each).replace('.', ',')} за уровень, до V; каждые ${x.hours} часов нужен Power Crystal` }),
  necron_ladder: x => ({ label: "Necron's Ladder", note: ru`сработает, когда найдёшь с ним в инвентаре ${x.find[1]} Necron's Handle в сундуках Dungeons` }),
  dianas_bookshelf: x => ({ label: "Diana's Bookshelf", note: ru`сработает, когда выбьешь с ним в инвентаре ${x.find[1]} книг Chimera I с Minos Inquisitor` }),
};

const COLOR = /§[0-9a-fk-or]/gi;
// Значок стата в лоре — символ из личной зоны Unicode (между числом и названием стата)
const strip = s => String(s || '').replace(COLOR, '').replace(/[\ue000-\uf8ff]/g, '').replace(/\s+/g, ' ').trim();
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
// Имя вещи без звёзд и пробелов по краям: «Withered Giant's Sword ✪✪✪✪✪» → «Withered Giant's Sword»
const nameOf = it => strip(it?.name || it?.id).replace(/\s*[✪➊-➎].*$/, '').trim();

/** «Magic Find: +1.5» из лора — MF предмета для всех мобов */
export function loreMf(lore) {
  for (const l of lore || []) { const m = strip(l).match(/^Magic Find: \+([\d.]+)/); if (m) return Number(m[1]); }
  return 0;
}

/** «Grants +5 Magic Find on Sharks.» — MF только против отдельных мобов или на отдельных островах: { mf, on } */
export function loreMfOn(lore) {
  const text = (lore || []).map(strip).join(' ').replace(/\s+/g, ' ');
  const m = text.match(/\+([\d.]+) Magic Find (?:on|against|while on) (?:the )?([A-Z][\w' ]+?)(?: mobs)?(?:[.,]| while| when| for| and|$)/);
  return m ? { mf: Number(m[1]), on: m[2].trim() } : null;
}

/** Уровень Looting на предмете. Старая запись looting — это Looting (Legacy): Magic Find она не даёт (справочник, gear-enchant-facts → legacy) */
const lootingOf = it => Number(it?.enchants?.looting_new) || 0;

/** Дешевле всего зарядить на need: { cost, picks: [{ id, n }] } или null, если цен нет. bottles — [id, заряд] от малой к большой */
export function chargePlan(need, bottles, price) {
  let best = null;
  const walk = (i, left, picks, cost) => {
    if (left <= 0) { if (!best || cost < best.cost) best = { cost, picks }; return; }
    if (i < 0) return;
    const [id, size] = bottles[i], each = price(id);
    for (let n = each > 0 ? Math.ceil(left / size) : 0; n >= 0; n--) walk(i - 1, left - n * size, n ? [...picks, { id, n }] : picks, cost + n * each);
  };
  walk(bottles.length - 1, need, [], 0);
  return best;
}
// Заряд Pulse Ring в профиле разобран как число малых бутылок (parse/upgrades.js)
const chargeOf = (line, it) => ((it?.upgrades || []).find(u => u.id === line.bottles[0][0])?.count || 0) * line.bottles[0][1];

// Ступень вещи в линейке аксессуаров с Magic Find: −1 — вещь не отсюда или Magic Find ещё не даёт (Beastslayer's Codex до Mythic)
function stageOf(line, it) {
  if (line.steps) return line.steps.findIndex(([id]) => id === it?.id);
  if (it?.id !== line.id) return -1;
  if (line.rarities) { const c = chargeOf(line, it); return line.rarities.filter(r => c >= r[3]).length - 1; }
  return line.rarity && it.rarity !== line.rarity && !loreMf(it.lore) ? -1 : 0;
}
const mfAt = (line, i) => (i < 0 ? 0 : line.steps ? line.steps[i][1] : line.rarities ? line.rarities[i][2] : line.mf);

/** Что дальше по аксессуарам: своё, что лежит не в сумке, потом покупка, зарядка или веха Bestiary */
function accessoryNext(member, carried, stored, { price, noMarket, where, shut, bids, name, placeOf }) {
  const rows = [];
  for (const line of MAGIC_FIND.accessories) {
    const best = list => list.reduce((b, it) => (stageOf(line, it) > stageOf(line, b) ? it : b), null);
    let cur = best(carried), at = stageOf(line, cur);
    const lying = best(stored), out = stageOf(line, lying);
    if (out > at) {
      rows.push({ key: `put-${lying.id}`, id: lying.id, icon: lying.id, label: nameOf(lying), mf: r1(mfAt(line, out) - mfAt(line, at)), cost: 0, put: true, free: true, how: ru`уже есть, лежит: ${placeOf(lying.id)}. Положи в Accessory Bag` });
      cur = lying; at = out;
    }
    const add = (id, label, mf, cost, how, last) => { if (cost || noMarket) rows.push({ key: id, id, icon: id, label, mf: r1(mf), cost, how, ...(last ? { last } : {}) }); };
    const buy = (id, mf, how) => { if (!shut(id)) add(id, name(id), mf, price(id), noMarket ? where(id, how) : how, noMarket && bids(id)); };
    if (line.steps) {
      const nxt = line.steps[at + 1];
      if (nxt) buy(nxt[0], nxt[1] - mfAt(line, at), at >= 0 ? 'улучшить аксессуар' : 'аксессуар');
    } else if (line.rarities) {
      const nxt = line.rarities[at + 1];
      if (at < 0) buy(line.id, nxt[2], 'аксессуар');
      else if (nxt) {
        const need = nxt[3] - chargeOf(line, cur), small = line.bottles[0];
        const plan = noMarket ? { cost: 0, picks: [{ id: small[0], n: Math.ceil(need / small[1]) }] } : chargePlan(need, line.bottles, price);
        if (plan) add(line.id, nxt[1], nxt[2] - mfAt(line, at), plan.cost, ru`зарядить в Anvil: ${plan.picks.map(p => `${p.n} × ${name(p.id)}`).join(' + ')}`);
      }
    } else if (line.bestiary) {
      // Beastslayer's Codex растёт с вехами Bestiary, купить его нельзя: показываем, когда до Mythic одна ступень
      const ms = member.bestiaryMilestone || 0;
      if (at < 0 && ms >= line.bestiary - 50) {
        const have = [...carried, ...stored].some(it => it.id === line.id);
        const ready = ms >= line.bestiary;
        rows.push({ key: line.id, id: line.id, icon: line.id, label: name(line.id), mf: line.mf, cost: 0, ...(ready ? { free: true } : {}),
          how: ready ? (have ? ru`Bestiary Milestone ${line.bestiary} есть: подержи в инвентаре, и он станет Mythic` : ru`забери у ${line.npc}: Bestiary Milestone ${line.bestiary} уже есть`)
            : have ? ru`станет Mythic на Bestiary Milestone ${line.bestiary}, сейчас ${ms}` : ru`забери у ${line.npc}: Mythic он станет на Bestiary Milestone ${line.bestiary}, сейчас ${ms}` });
      }
    } else if (at < 0) buy(line.id, line.mf, 'аксессуар');
  }
  return rows;
}

/**
 * Bestiary: уровни (tier) мобов. +3 MF против семейства за уровень (вики, 0.27.3): tier 15 → +45, 20 → +60, 25 → +75.
 * @returns {{ t15, t20, t25, total, near: Array<{ name, tier, kills, need }> }}
 */
export function bestiaryTiers(kills, bestiary) {
  if (!kills || !bestiary?.brackets) return null;
  const prog = familyProgress(kills, bestiaryFamilies(bestiary)).filter(f => f.reward === 'mob'); // MF дают только обычные мобы
  let t15 = 0, t20 = 0, t25 = 0;
  const near = [];
  for (const f of prog) {
    if (f.tier >= 15) t15++;
    if (f.tier >= 20) t20++;
    if (f.tier >= 25) t25++;
    if (f.tier < 15 && f.max >= 15 && f.kills > 0) near.push({ name: f.name, tier: f.tier, kills: f.kills, need: f.steps[14] });
  }
  near.sort((a, b) => b.kills / b.need - a.kills / a.need);
  return { t15, t20, t25, total: prog.length, near: near.slice(0, 3) };
}

/**
 * Magic Find игрока.
 * @param {Object} member  разобранный профиль
 * @param {Object} [o]
 * @param {Object} [o.constants]  neu.constants (bonuses, bestiary, misc)
 * @param {(id: string) => number} [o.price]  цена покупки
 * @param {Object} [o.upgrades]  { младший: [старшие] } для линеек аксессуаров
 * @param {(id: string) => string} [o.name]  название предмета
 * @param {Array} [o.outside]  свои аксессуары не в сумке с местом (analyzeAccessories().outside): { id, where }
 * @param {Object} [o.petScore]  petScoreSummary(): до следующего порога Pet Score и самые дешёвые питомцы
 * @param {Map} [o.items]  база предметов NEU: по ней видно атрибуты с Magic Find на отдельных мобов
 * @param {number} [o.coins]  деньги игрока: покупки дороже — в конец списка
 * @param {boolean} [o.noMarket]  Ironman, Stranded, Bingo: price — только цена NPC, шаги без цены остаются с подсказкой «где добыть»
 * @param {(id: string) => ({ text: string }|null)} [o.obtain]  где добыть предмет (lib/npc-shop.js obtainHint)
 */
export function magicFind(member, o = {}) {
  if (!member?.inv) return null;
  const c = o.constants || {};
  const price = id => { try { const v = Number(o.price?.(id)); return Number.isFinite(v) && v > 0 ? v : 0; } catch { return 0; } };
  const sources = [];
  const push = (key, label, mf, extra = {}) => { if (mf > 0) sources.push({ key, label, mf: r1(mf), ...extra }); };
  const next = [];
  const noMarket = !!o.noMarket;
  // Inventory API выключен: аксессуаров и Looting не видно — и не советуем купить то, что, может быть, уже есть
  const closed = !!member.inv.apiDisabled;
  const hint = id => { try { return o.obtain?.(id) || null; } catch { return null; } };
  const where = (id, dflt) => hint(id)?.text || dflt;
  // без рынка бывает и «в этом режиме не добыть» (Four-leaf Clover на Stranded) — такое не советуем
  const shut = id => noMarket && !!hint(id)?.closed;
  // «где взять» — свободный текст справочника: Shen's Auction со ставками. Цены у такого нет, поэтому после всего остального
  const bids = id => !!hint(id)?.fact;

  // Combat
  const combat = member.skills?.combat?.level || 0;
  push('combat', ru`Combat ${combat}`, combatMf(combat), { icon: 'DIAMOND_SWORD' });
  if (combat < 60) next.push({ key: 'combat', icon: 'DIAMOND_SWORD', label: ru`Combat ${combat + 1}`, mf: combatNext(combat), cost: 0, how: 'уровень скилла' });

  // Slayers: уровни дают MF только против своего босса (вики Magic_Find), поэтому в общий итог не входят
  const slayers = {}, slayerRows = [];
  for (const [k, s] of Object.entries(member.slayers || {})) {
    const mf = slayerMf(k, s?.level);
    if (!mf) continue;
    slayers[k] = mf;
    slayerRows.push({ id: `slayer-${k}`, icon: SLAYER_ICON[k] || 'REVENANT_FLESH', label: ru`${SLAYER_LABEL[k] || k} Slayer ${s.level}`, mf, on: s.name || k });
  }

  // Pet Score
  // Счёт по нынешним питомцам, как в «Питомцах» и плане; запись игры highest_pet_score — рекорд, а не текущее число
  const ps = member.pets?.length ? computePetScore(member.pets).score : member.extras?.leveling?.petScore || 0;
  push('pet_score', ru`Pet Score ${ps}`, petScoreMf(ps, c.bonuses?.pet_rewards), { icon: 'BONE', sure: false });

  // Аксессуары с MF для всех мобов: действуют и в сумке, и в инвентаре (вики, Accessories)
  const items = ownedItems(member.inv);
  const carried = [...(member.inv.talismans || []), ...(member.inv.inventory || []).filter(it => MF_ACCESSORIES.has(it?.id))].filter(it => it?.id);
  const acc = activeAccessories(carried, o.upgrades || {});
  let accMf = 0, accIcon = null;
  const accNames = [];
  for (const it of acc) { const v = loreMf(it.lore); if (v) { accMf += v; accNames.push(nameOf(it)); accIcon ||= it.id; } }
  push('accessories', 'Аксессуары', accMf, { icon: accIcon, note: accNames.join(', ') });
  if (!closed) next.push(...accessoryNext(member, carried, items.filter(it => !carried.includes(it)), {
    price, noMarket, where, shut, bids, name: id => o.name?.(id) || id,
    placeOf: id => (o.outside || []).find(r => r.id === id)?.where || whereOwned(member.inv, id).map(([w]) => w)[0] || '',
  }));

  // Looting на оружии (MF только пока оно в руке)
  const best = items.filter(it => lootingOf(it) > 0).sort((a, b) => lootingOf(b) - lootingOf(a))[0];
  const lt = best ? lootingOf(best) : 0;
  if (best) push('looting', ru`Looting ${ROMAN[Math.min(lt, 7)]} на ${nameOf(best)}`, LOOTING_MF[Math.min(lt, 7)], { icon: best.id, note: 'пока это оружие в руке' });
  if (lt < 7 && !closed) {
    const lv = lt >= 6 ? 7 : 6;
    const id = `ENCHANTMENT_LOOTING_NEW_${lv}`;
    const cost = price(id);
    if (cost || noMarket) next.push({ key: 'looting', id, icon: id, label: `Looting ${ROMAN[lv]}`, mf: LOOTING_MF[lv] - LOOTING_MF[lt], cost, how: noMarket && !cost ? where(`LOOTING_NEW;${lv}`, 'книга на оружие') : 'книга на оружие' });
  }

  // Cinderbat (атрибут Magic Find). Старше навыка Hunting — уровень Hunting для него не нужен (вики, Attributes)
  const attributes = member.extras?.attributes || [], own = MAGIC_FIND.attribute;
  const cb = attrLevel(attributes.find(a => a.id === own.id)?.n || 0, own.rarity);
  push('cinderbat', ru`Cinderbat, уровень ${cb.level}`, cb.level * own.each, { icon: own.shard });
  if (cb.left > 0) {
    const p = price(own.shard), card = shardCard(own.shard);
    if (p || (noMarket && !shut(card))) next.push({ key: 'cinderbat', id: own.shard, icon: own.shard, label: ru`Cinderbat до ${own.levels} уровня (${cb.left} шт.)`, mf: (own.levels - cb.level) * own.each, cost: p * cb.left, how: noMarket && !p ? where(card, 'осколки в Hunting Box') : 'осколки в Hunting Box' });
  }

  // Следующий порог Pet Score: сколько стоят самые дешёвые питомцы до него
  const psNext = o.petScore?.next, plan = o.petScore?.plan;
  if (psNext && (noMarket || (plan?.enough && plan.cost > 0))) {
    const names = noMarket ? [] : (plan.picks || []).map(p => p.name), more = names.length - 3;
    next.push({ key: 'pet_score', icon: 'BONE', label: ru`Pet Score ${psNext.need}`, mf: psNext.mf - o.petScore.mf, cost: noMarket ? 0 : plan.cost,
      how: !names.length ? ru`не хватает очков: ${psNext.left}` : more > 0 ? ru`купить питомцев: ${names.slice(0, 3).join(', ')} и ещё ${more}` : ru`купить питомцев: ${names.join(', ')}` });
  }

  // На время: Booster Cookie, зелье Magic Find (God Potion даёт то же зелье IV) и торт
  const ef = member.effects?.active || [];
  const pot = ef.find(e => e.id === 'magic_find');
  const temp = [
    { key: 'cookie', label: 'Booster Cookie', mf: COOKIE_BUFF.magicFind, active: !!member.cookie, id: 'BOOSTER_COOKIE', icon: 'BOOSTER_COOKIE', note: ru`на ${COOKIE_BUFF.days} дн.`, cost: price('BOOSTER_COOKIE') },
    { key: 'potion', label: pot ? ru`Зелье Magic Find ${pot.roman}` : 'Зелье Magic Find IV или God Potion', mf: MAGIC_FIND.potion[Math.min(MAGIC_FIND.potion.length, pot?.level || MAGIC_FIND.potion.length) - 1], active: !!pot, icon: 'POTION_MAGIC_FIND;4' },
    { key: 'cake', label: 'Century Cake of the Next Dungeon Floor', mf: MAGIC_FIND.cake.mf, active: (member.effects?.cakes || []).some(x => x.stat === 'magic_find'), id: MAGIC_FIND.cake.id, icon: MAGIC_FIND.cake.id, note: ru`на ${MAGIC_FIND.cake.hours} часов`, cost: price(MAGIC_FIND.cake.id) },
  ];

  // Только против отдельных мобов: вещи игрока с такой строкой в лоре
  const seen = new Set();
  const situational = [];
  for (const it of items) {
    if (seen.has(it.id)) continue;
    const on = loreMfOn(it.lore);
    if (!on) continue;
    seen.add(it.id);
    situational.push({ id: it.id, icon: it.id, label: nameOf(it), mf: on.mf, on: on.on });
  }
  // и атрибуты: «Undead Fortune IV» — на Undead
  for (const a of attributes) {
    const id = `ATTRIBUTE_SHARD_${String(a.id).toUpperCase()};1`, it = o.items?.get?.(id), on = it && loreMfOn(it.lore);
    const level = on ? attrLevel(a.n, it.rarity).level : 0;
    if (level) situational.push({ id, icon: id, label: `${strip(it.lore[0]).replace(/ I$/, '')} ${ROMAN[level]}`, mf: r1(on.mf * level), on: on.on });
  }
  situational.sort((a, b) => b.mf - a.mf);

  const hidden = MAGIC_FIND.once.map(x => {
    return { key: x.key, id: x.id, icon: x.id || null, mf: x.mf, cost: x.id ? price(x.id) : 0, ...ONCE_TEXT[x.key](x) };
  });

  const total = r1(Math.min(MF_CAP, sources.reduce((s, x) => s + x.mf, 0)));
  // Своё, но не в сумке — первым; дальше дешевле всего за единицу MF; бесплатные (уровни, вехи) — после покупок; что не по карману — в конце
  for (const n of next) n.perMf = n.cost && n.mf ? Math.round(n.cost / n.mf) : 0;
  const rank = n => (n.put ? 0 : n.last || n.cost > o.coins ? 3 : n.cost ? 1 : 2);
  next.sort((a, b) => rank(a) - rank(b) || a.perMf - b.perMf || b.mf - a.mf);

  return {
    // goal — всё, что даёт MF на любых мобах, собранное до конца (без баффов на время и бонусов на отдельных мобов)
    ...(closed ? { closed } : {}),
    total, cap: MF_CAP, goal: MF_GOAL, hiddenMf: r1(hidden.reduce((s, h) => s + h.mf, 0)),
    sources, next, temp, hidden, slayers, situational: [...slayerRows, ...situational.slice(0, 12)],
    bestiary: bestiaryTiers(member.bestiaryKills, c.bestiary),
  };
}
