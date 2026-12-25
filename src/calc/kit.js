// «Что надеть под занятие»: перебирает сеты брони из Wardrobe, наборы снаряжения, питомцев и оружие игрока
// и находит, в чём цель убивается быстрее всего, не умирая. Цифры примерные, как и весь лист статов: без зелий, баффов, атрибутов и лечения.
// Формулы — только из stats.js и damage.js, бонусы сетов, reforge и питомцев — из справочника (catalog/combat-effects.js).
import { statSheet, itemStats, itemsStats, petStats, applyEffects } from './stats.js';
import { meleeHit, expectedHit, enchantBonus, enchantProc, meleeHitsPerSecond, ehp, damageReduction } from './damage.js';
import { armorEffects, enchantEffects, reforgeEffects, petEffects, petStatParts, isUndeadGear, mobTypeOf, plainLore } from '../catalog/combat-effects.js';
import { PET_TIERS } from '../lib/pet-lore.js';
import { armorLoadouts, witherFamily, WITHER_FAMILIES } from '../advisor/lib/loadouts.js';
import { itemAccess } from './item-access.js';
import { tx } from '../../i18n/msg.js';

const strip = s => String(s || '').replace(/§[0-9a-fk-or]/gi, '');

/** Тип предмета из последней строки лора: «LEGENDARY DUNGEON SWORD» → SWORD */
export function itemType(it) {
  const last = strip((it?.lore || [])[(it?.lore || []).length - 1]);
  const m = last.match(/\b(SWORD|LONGSWORD|BOW|WAND|DAGGER|HELMET|CHESTPLATE|LEGGINGS|BOOTS|ACCESSORY|NECKLACE|CLOAK|BELT|GLOVES|BRACELET)\b/);
  return m ? m[1] : null;
}
export const MELEE = new Set(['SWORD', 'LONGSWORD', 'DAGGER']);
/** Оружие против своих боссов Slayer: игра пишет это в строке типа («LEGENDARY SLAYER SWORD») */
export const isSlayerWeapon = it => /\bSLAYER\b/.test(strip((it?.lore || []).at(-1)));

/**
 * Свойства лука из его лора (текст игры): shortbow, время между выстрелами, делитель Crit Chance, бьёт ли Endermen.
 * «Shoots 3 arrows at once» в урон не берём: считаем одну стрелу за выстрел (нижняя оценка по одной цели).
 * cooldown — пауза без Attack Speed: в лоре своей вещи игра показывает её уже ускоренной, поэтому берём из карточки (base — лор предмета в NEU),
 * а без карточки — не меньше 0,5 с, обычной паузы Shortbow.
 */
export function bowProps(lore = [], base = null) {
  const text = lore.map(strip).join('\n');
  const pause = t => Number(t.match(/Shot Cooldown: (\d+(?:\.\d+)?)s/)?.[1]) || 0;
  const div = text.match(/Divides your .{0,12}Crit Chance by (\d+)/);
  return { short: /Shortbow: Instantly shoots/i.test(text), cooldown: pause((base || []).map(strip).join('\n')) || Math.max(0.5, pause(text)), critDiv: div ? Number(div[1]) : 1, ender: /Can damage endermen/i.test(text) };
}
/**
 * Выстрелов в секунду. Shortbow: пауза ceil(тики паузы / (1 + Attack Speed/100)) тиков (вики, Attack Speed → Shortbows; пороги проверены в игре 30.05.2024).
 * Таблицы Fire Rate на страницах Terminator, Juju и Artisanal Shortbow (предел с 67 Attack Speed) — август 2021, до правки стрельбы 12.09.2023: им не верить.
 * Обычный лук: полный урон только с полного натяжения, около 1 выстрела в секунду.
 */
export function bowShotsPerSecond(bow, attackSpeed) {
  if (!bow?.short) return 1;
  const as = Math.min(Math.max(attackSpeed || 0, 0), 100);
  return 20 / Math.max(1, Math.ceil((bow.cooldown * 20) / (1 + as / 100)));
}
/** Можно ли этим оружием бить цель: луки — только если цель принимает стрелы (target.arrows: 'all' или 'ender' для луков против Endermen) */
export const weaponAllowed = (w, target) => w.kind !== 'bow' || target.arrows === 'all' || (target.arrows === 'ender' && !!w.bow?.ender);

/** Предложения лора: игра переносит фразу на следующую строку, поэтому строки склеиваем, а пустая строка — граница */
const sentences = lore => lore.map(l => plainLore(l) || '\n').join(' ').split(/\n|[.!](?=\s|$)/).map(s => s.trim()).filter(Boolean);
/** Первый тип моба, названный в тексте */
const mobIn = text => text.split(/[^A-Za-z]+/).map(mobTypeOf).find(Boolean) || null;
// Бонус не всегда и не везде: за потерянный Health, на праздник, на островах Mining, с полным сетом (Pack Mentality — weaponEffects)
const CONDITIONAL = /for every|missing|during|when wearing|on Mining Islands/i;

/** Бонус оружия против типов мобов из лора: { ender: 3 } (+300%), { infernal: 0.2 } (1.2x) */
export function weaponTypeBonus(lore = []) {
  const out = {};
  for (const s of sentences(lore)) {
    const m = s.match(/Deals? (?:\+([\d.]+)%|([\d.]+)x) (?:more |bonus )?damage (?:to|against)\b(.*)/i);
    const type = m && !CONDITIONAL.test(s) && mobIn(m[3]);
    if (type) out[type] = (out[type] || 0) + (m[1] ? Number(m[1]) / 100 : Number(m[2]) - 1);
  }
  return out;
}

/**
 * Прочие свойства оружия из лора — в виде прибавок (catalog/combat-effects.js): меньше урона от своих мобов, всегда крит, Ferocity способности Soulcry,
 * Pack Mentality (с полным сетом Pack, Mastiff или Wolfhound: их узнаём по бонусу сета Bite Proof; складывается с обычным бонусом меча — на вики не сказано).
 */
export function weaponEffects(lore = []) {
  const out = [], text = sentences(lore), all = text.join('. ');
  const vs = weaponTypeBonus(lore);
  for (const s of text) {
    const less = s.match(/(?:Receive ([\d.]+)% less|Take -([\d.]+)%) damage from (.*)/i), type = less && mobIn(less[3]);
    if (type) out.push({ name: 'Weapon', vs: [type], taken: Number(less[1] || less[2]) });
    if (/always critically strike/i.test(s)) out.push({ name: 'Weapon', stats: { crit_chance: 100 } });
    const pack = s.match(/\+([\d.]+)% damage against wolves when wearing/i);
    if (pack) out.push({ name: 'Pack Mentality', vs: ['animal'], wearing: 'Bite Proof', times: 1 + pack[1] / 100 / (1 + (vs.animal || 0)) });
  }
  const cry = all.match(/Gain \+(\d+) Ferocity against (\w+) for (\d+)s/i);
  if (cry && mobTypeOf(cry[2])) {
    const num = re => Number(all.match(re)?.[1]) || 0, sec = Number(cry[3]), every = Math.max(sec, num(/Cooldown: (\d+)s/i));
    const mana = num(/Mana Cost: (\d+)/i);
    out.push({ name: 'Soulcry', vs: [mobTypeOf(cry[2])], stats: { ferocity: cry[1] * sec / every }, mana: mana / every, use: tx`Soulcry: ПКМ раз в ${every} с, это ${mana} маны и ${num(/Soulflow Cost: (\d+)/i)} Soulflow` });
  }
  return out;
}

const PIECE = /_(HELMET|CHESTPLATE|LEGGINGS|BOOTS|CROWN|MASK|HOOD|HAT|SHIRT|TUNIC|PANTS|TROUSERS|SANDALS|SHOES|SLIPPERS|SUIT|TRUNKS|GALOSHES|CAP|HEAD)$/;
const pretty = id => id.toLowerCase().split('_').map(w => w[0]?.toUpperCase() + w.slice(1)).join(' ');
/** Название сета по id частей: «Hot Crimson», «Necron + Maxor», «Final Destination» */
export function setName(items = []) {
  const names = [];
  for (const it of items) {
    if (!it?.id) continue;
    const f = witherFamily(it.id);
    const n = f ? WITHER_FAMILIES[f].short : pretty(it.id.replace(PIECE, ''));
    if (!names.includes(n)) names.push(n);
  }
  return names.slice(0, 3).join(' + ');
}

// Bulwark: каждая часть копит Defense против своих мобов («Piece Bonus: +N» в лоре — сколько накоплено у игрока)
const BULWARK = { 'Zombie Bulwark': 'undead', 'Spider Bulwark': 'arthropod', 'Enderman Bulwark': 'ender', 'Wolf Bulwark': 'animal' };
function bulwarkEffects(items) {
  return items.flatMap(it => {
    const lore = (it?.lore || []).map(strip), i = lore.findIndex(l => /Piece Bonus: (Zombie|Spider|Enderman|Wolf) Bulwark/.test(l));
    const name = i < 0 ? null : lore[i].replace(/^.*Piece Bonus: /, '').trim();
    const v = name && lore.slice(i + 1, i + 4).map(l => l.match(/^Piece Bonus: \+(\d+)/)).find(Boolean);
    return v ? [{ name, vs: [BULWARK[name]], stats: { defense: Number(v[1]) } }] : [];
  });
}

/** Всё, что дают надетые вещи: статы из лора и прибавки — бонусы сетов, Bulwark, reforge (neu.reforgestones); undead — статы частей Undead (Zombie) */
export function wornGear(items = [], neu = {}, cata = 0) {
  const undead = items.filter(isUndeadGear);
  return { items, stats: itemsStats(items), fx: [...armorEffects(items), ...bulwarkEffects(items), ...reforgeEffects(items, neu.reforgestones, cata)], ...(undead.length ? { undead: itemsStats(undead) } : {}) };
}

/** Статы, которые поднимают урон */
const OFFENSE = ['damage', 'strength', 'crit_damage', 'crit_chance', 'attack_speed', 'ferocity'];
const add = (a, b) => { for (const k in b) if (typeof b[k] === 'number') a[k] = (a[k] || 0) + b[k]; return a; };

/**
 * Что игрок вложил в оружие сверх карточки: книги Potato, Reforge, чары вроде Critical, гемы — лор вещи минус лор предмета в NEU (card).
 * Damage — только от книг (+2 за каждую, вики Hot Potato Book): остальное там от One For All или цены Midas Sword, на другое оружие это не переносится.
 */
function putIn(it, st, card) {
  const base = card && itemStats(card).world, out = { damage: 2 * (it.hpb || 0) };
  if (base) for (const k of OFFENSE) if (k !== 'damage' && st[k] > (base[k] || 0)) out[k] = st[k] - (base[k] || 0);
  return out;
}

function petLabel(p) {
  const name = String(p.type || '').toLowerCase().split('_').map(w => w[0]?.toUpperCase() + w.slice(1)).join(' ');
  const tier = p.tier ? p.tier[0] + p.tier.slice(1).toLowerCase() : '';
  return tx`${name} (${tier}${p.level ? tx`, ур. ${p.level}` : ''})`;
}

/**
 * Всё, из чего игрок собирает боевой набор: база без брони/снаряжения/питомца, сеты, снаряжение, питомцы, оружие, сохранённые наборы.
 * @param {Object} member
 * @param {Object} neu  { petnums, bonuses, upgrades, reforgestones } (neuForCalc) и items — предметы NEU (пауза лука без Attack Speed, вложенное в оружие)
 */
export function buildKit(member, neu = {}) {
  const inv = member?.inv || {}, cata = member?.dungeons?.catacombs?.level || 0;
  const blocked = [], rejected = new Set();
  const usable = item => {
    if (!item?.id) return true;
    const access = itemAccess(item, member, neu);
    if (!access.ok && !rejected.has(item.id)) {
      rejected.add(item.id);
      // offense: вещь вообще может прибавить урон (иначе это чужая ветка — рыбалка, добыча — и в боевых гайдах её не показываем)
      const w = itemStats(item.lore || []).world;
      const offense = String(item.id).includes(';') || OFFENSE.some(k => w[k] > 0);
      blocked.push({ id: item.id, name: strip(item.name || item.id), requirements: access.missing.map(r => r.text), offense });
    }
    return access.ok;
  };
  const usablePieces = items => (items || []).map(it => it?.id && usable(it) ? it : null);

  const base = statSheet(member, { neu, armor: [], equipment: [], pet: null });
  const armors = armorLoadouts(member).map(l => ({ ...l, items: usablePieces(l.items) })).filter(l => l.items.some(Boolean)).map(l => ({ key: l.key, slot: l.slot, label: l.label, set: setName(l.items), equipped: l.equipped, ...wornGear(l.items, neu, cata) }));
  const equips = [];
  if ((inv.equipment || []).some(i => i?.id)) {
    const eq = (inv.equipmentSets || []).find(s => s.equipped);
    const pieces = usablePieces(inv.equipment);
    if (pieces.some(Boolean)) equips.push({ key: 'worn', slot: eq?.slot ?? null, label: 'надетое снаряжение', equipped: true, ...wornGear(pieces, neu, cata) });
  }
  for (const s of inv.equipmentSets || []) {
    if (!s.items?.some(i => i?.id) || (s.equipped && equips[0]?.key === 'worn')) continue;
    const n = (s.names || []).filter(Boolean)[0];
    const pieces = usablePieces(s.items);
    if (pieces.some(Boolean)) equips.push({ key: tx`eq${s.slot}`, slot: s.slot, label: n ? tx`набор снаряжения ${s.slot} «${n}»` : tx`набор снаряжения ${s.slot}`, equipped: !!s.equipped, ...wornGear(pieces, neu, cata) });
  }
  if (!equips.length) equips.push({ key: 'none', slot: null, label: 'без снаряжения', items: [], stats: {}, fx: [] });

  const saved = inv.loadouts || [];
  const savedPets = new Set(saved.map(l => l.pet).filter(Boolean));
  const seenPet = new Set();
  // Питомцев бывает больше сотни: берём активного, из сохранённых наборов и тех, кто помогает в бою (любой редкости — с 0.28 новые питомцы Common), сильных первыми
  const first = p => (p.pet.active ? 3 : savedPets.has(p.uid) ? 2 : p.fx.length || OFFENSE.some(k => p.stats[k] > 0) ? 1 : 0);
  const pets = (member?.pets || [])
    .filter(p => usable({ ...p, id: `${p.type};${PET_TIERS.indexOf(p.tier)}`, name: petLabel(p) }))
    .filter(p => { const k = p.uid || tx`${p.type}:${p.tier}:${p.exp}`; if (seenPet.has(k)) return false; seenPet.add(k); return true; })
    .map(p => ({ pet: p, uid: p.uid, label: petLabel(p), stats: petStats(p, neu.petnums, member), own: petStatParts(p, neu.petnums, member).own, fx: petEffects(p, neu.petnums, member) }))
    .sort((a, b) => first(b) - first(a) || PET_TIERS.indexOf(b.pet.tier) - PET_TIERS.indexOf(a.pet.tier) || (b.pet.level || 0) - (a.pet.level || 0))
    .slice(0, 16);
  pets.push({ pet: null, uid: null, label: 'без питомца', stats: {}, fx: [] });

  const pool = [...(inv.inventory || []), ...(inv.enderChest || []), ...(inv.vault || []), ...Object.values(inv.backpacks || {}).flat()];
  const weapons = [];
  const seenW = new Set();
  for (const it of pool) {
    const type = itemType(it);
    if (!it?.id || seenW.has(it.uuid || it.id) || !(MELEE.has(type) || type === 'BOW')) continue;
    if (!usable(it)) continue;
    seenW.add(it.uuid || it.id);
    const st = { ...itemStats(it.lore).world }, card = neu.items?.get?.(it.id)?.lore;
    const damage = st.damage || 0;
    if (!damage) continue;
    delete st.damage;
    weapons.push({ id: it.id, name: strip(it.name).trim(), type, kind: type === 'BOW' ? 'bow' : 'melee', ...(isSlayerWeapon(it) ? { slayer: true } : {}), ...(type === 'BOW' ? { bow: bowProps(it.lore, card) } : {}), damage, stats: st, putIn: putIn(it, st, card), enchants: it.enchants || {}, vs: weaponTypeBonus(it.lore), fx: [...weaponEffects(it.lore), ...enchantEffects(it.enchants), ...reforgeEffects([it], neu.reforgestones, cata)], item: it });
  }
  return { member, base: base.total, armors, equips, pets, weapons, saved, blocked, combatLevel: member?.skills?.combat?.level || 0 };
}

/**
 * Итоговые статы набора: база + броня + снаряжение + питомец + оружие, затем бонусы сетов, reforge и питомца, потолки.
 * Без цели — то, что работает по любому мобу; с целью (fight) — и бонусы против неё. mods — множители боя (applyEffects), damage — прибавка к Damage оружия.
 */
export function comboStats(kit, armor, equip, pet, weapon, target = null) {
  const s = add(add(add(add({ ...kit.base }, armor?.stats), equip?.stats), pet?.stats), weapon?.stats);
  const mods = applyEffects(s, { lists: [armor?.fx, equip?.fx, pet?.fx, weapon?.fx], target, kind: weapon?.kind, weaponId: weapon?.id, undead: armor?.undead, pet: pet?.pet && { type: pet.pet.type, own: pet.own } });
  for (const k in mods.caps) if (s[k] > mods.caps[k]) s[k] = mods.caps[k];
  s.mods = mods;
  return s;
}

/** Удар набора: { normal, crit } по цели (types, hp) или, без неё, по обычному мобу; stats — comboStats с той же целью, more — ещё столько % в общую сумму */
export function kitHit(kit, stats, weapon, target = {}, more = 0) {
  const m = stats.mods || {};
  const weaponBonus = (target.types || []).reduce((k, t) => k * (1 + (weapon.vs?.[t] || 0)), m.times ?? 1) - 1;
  const enchants = enchantBonus(weapon.enchants, target, weapon.kind === 'bow' ? 'bow' : 'melee', stats.health) + ((m.add || 0) + more) / 100;
  return meleeHit({ weaponDamage: weapon.damage + (stats.damage || 0), strength: stats.strength, critDamage: stats.crit_damage, combatLevel: kit.combatLevel, enchants, weaponBonus, critTimes: m.crit });
}

// Щит Voidgloom снимают удары, и паузы между ними у него нет (вики, Voidgloom Seraph): в ближнем бою это клики. 7 в секунду — оценка сайта для обычного игрока
const SHIELD_CLICKS = 7;

/**
 * Сколько секунд бить цель, когда урон по ней идёт: её Health, полная неуязвимость (immune, секунд за бой) и окна (windows: первые share Health
 * снимаются только за sec секунд после каждых cost урона по другому мобу — волк, в которого вселился Sven T5).
 */
const killSec = (t, dps) => {
  const w = t.windows;
  return (t.hp + (w ? Math.ceil((t.hp * w.share) / (dps * w.sec)) * w.cost : 0)) / dps + (t.immune || 0);
};

/**
 * Бой с целью: урон в секунду игрока, время убийства, сколько секунд продержишься без лечения.
 * @param {Object} stats  comboStats(kit, …, target)
 * @param {Object} target  { hp, dps, trueDps, types, level, shieldHits, dagger, immune, windows }
 */
export function fight(kit, stats, weapon, target) {
  const bow = weapon.kind === 'bow' ? weapon.bow : null, critChance = bow ? stats.crit_chance / (bow.critDiv || 1) : stats.crit_chance;
  const one = more => expectedHit(kitHit(kit, stats, weapon, target, more), critChance);
  const hit = one(0), avg = hit * (1 + enchantProc(weapon.enchants));
  const hps = bow ? bowShotsPerSecond(bow, stats.attack_speed) : meleeHitsPerSecond(stats.attack_speed);
  // Ferocity работает и со стрелами (вики, Ferocity); у части боссов вне щита она режется (target.ferocityMult)
  const feroFull = target.dagger ? 0 : Math.max(0, stats.ferocity || 0) / 100;
  const fero = feroFull * (target.ferocityMult ?? 1);
  // Взмах Crimson — второй удар с каждым ударом игрока, Ferocity его не повторяет
  const swipe = stats.mods?.swipe ? one(stats.mods.swipe) - hit : 0;
  const dps = hps * (avg * (1 + fero) + swipe);
  const shieldSec = target.shieldHits ? (target.shieldHits * 3) / ((bow ? hps : Math.max(hps, SHIELD_CLICKS)) * (1 + feroFull)) : 0;
  const ttk = dps > 0 ? killSec(target, dps) + shieldSec : Infinity;
  const health = stats.health || 0;
  const taken = (target.dps || 0) * (1 - damageReduction(stats.defense)) * (stats.mods?.taken ?? 1)
    + (target.trueDps || 0) * (1 - damageReduction(stats.true_defense));
  const survive = taken > 0 ? health / taken : Infinity;
  return { dps: Math.round(dps), avg: Math.round(avg), hps, ttk, survive, ehp: ehp(health, stats.defense, stats.true_defense).normal, health: Math.round(health) };
}

/** Бой парой кинжалов: удары поровну, поэтому удар — средний, а пауза между ударами у каждого своя */
function pairFight([x, y], target) {
  const dps = (x.dps / x.hps + y.dps / y.hps) / (1 / x.hps + 1 / y.hps);
  return { ...(x.survive <= y.survive ? x : y), dps: Math.round(dps), avg: Math.round((x.avg + y.avg) / 2), ttk: killSec(target, dps) };
}

/** Сколько секунд надо продержаться без лечения, чтобы бой считался посильным: 6, а в долгом бою — хотя бы десятую его часть */
export const needSurvive = ttk => Math.max(6, ttk / 10);
/** Сколько секунд есть на бой: босс Slayer исчезает (timeLimit — справочник); null — срока нет или он не известен */
const fightLimit = t => t.timeLimit || null;
/**
 * Во сколько раз бой короче расчётного у игрока с баффами, которых расчёт не видит: God Potion (Strength VIII, Critical, Spirit) — в 1,2–2 раза,
 * атрибуты — до 1,2 (замер на контрольных профилях). Оценка сайта: пока бой укладывается в срок с таким запасом, он «тяжёлый», а не «не потянуть».
 */
const BUFFS = 2;
/** Дольше этого бой не пройти: со сроком — срок с запасом на баффы, без срока — 10 минут */
const tooLong = t => (fightLimit(t) ? fightLimit(t) * BUFFS : 600);

/** Оценка по времени боя (секунды по расчёту): easy, ok, hard, no */
export const speedVerdict = (ttk, t) => (ttk <= 30 ? 'easy' : ttk <= 90 ? 'ok' : ttk <= tooLong(t) ? 'hard' : 'no');
/** Бой по расчёту не укладывается в срок босса: без баффов он исчезнет раньше */
export const isLate = (ttk, t) => !!fightLimit(t) && ttk > fightLimit(t);

/** Столько секунд без лечения — безопасно; запас сверх этого набору ничего не добавляет, дальше важно только время боя */
const SAFE = 9;
/** Оценка боя: easy — быстро и безопасно, ok — посильно, hard — долго или опасно, no — не пройти */
export function verdict(f, t) {
  const speed = speedVerdict(f.ttk, t);
  if (speed === 'no' || f.survive < 3) return 'no';
  if (speed === 'easy' && f.survive >= SAFE) return 'easy';
  if (speed !== 'hard' && f.survive >= needSurvive(f.ttk)) return 'ok';
  return 'hard';
}
const RANK = { easy: 3, ok: 2, hard: 1, no: 0 };

/**
 * Чем лучше набор для боя: какую его часть выдержишь без лечения (survive ÷ ttk). Порогов нет: 3,0 с вместо 2,9 с не перевешивают вдвое меньший урон,
 * поэтому новая вещь не ведёт к набору хуже. Бой дольше срока босса быстро теряет очки (в кубе — оценка сайта): на 10% дольше — четверть, вдвое — в 8 раз.
 */
const scoreOf = (f, t) => Math.min(f.survive, SAFE) / Math.max(f.ttk, 1) / Math.max(1, f.ttk / (fightLimit(t) || Infinity)) ** 3;
/** При равных очках (слабая цель: и живучести с запасом, и бой короче секунды) — у кого больше урон */
const better = (a, b) => !b || a.score > b.score || (a.score === b.score && a.f.ttk < b.f.ttk);

/**
 * Лучший набор против цели и как справится каждый сохранённый набор игры.
 * @param {Object} kit  buildKit
 * @param {Object} target
 * @param {{ weaponFilter?: (w) => boolean }} [o]  оружие, где пара кинжалов — одна запись (pair: [a, b]), готовит slayer-ready.js
 * @returns {{ best, saved: Array, verdict: string, weaponless: boolean }}  verdict — лучшая оценка среди перебранных наборов: по силам ли бой вообще.
 *   У самого best она бывает ниже: он вдвое быстрее «тяжёлого» набора, но держится 2,9 с вместо 3
 */
export function bestKit(kit, target, o = {}) {
  const weapons = kit.weapons.filter(w => weaponAllowed(w, target) && (!o.weaponFilter || o.weaponFilter(w)));
  if (!weapons.length) return { best: null, saved: [], verdict: 'no', weaponless: true };
  const duel = (a, e, p, w) => {
    const run = t => fight(kit, comboStats(kit, a, e, p, w, t), w, t), f = run(target);
    // Soulcry тратит ману весь бой, а сколько он длится, показывает сам расчёт: короткому бою запаса маны хватает на большую его часть
    return w.fx?.some(x => x.mana) && f.ttk < (target.timeLimit || 240) ? run({ ...target, sec: f.ttk }) : f;
  };
  const evalCombo = (a, e, p, w) => {
    const f = w.pair ? pairFight(w.pair.map(x => duel(a, e, p, x)), target) : duel(a, e, p, w);
    return { armor: a, equip: e, pet: p, weapon: w, f, verdict: verdict(f, target), score: scoreOf(f, target) };
  };
  // Полный перебор (сеты × снаряжение × питомцы × оружие) слишком долгий, а вклады почти независимы:
  // начинаем с надетого и с каждого сохранённого набора и по очереди подбираем оружие, броню, снаряжение и питомца, пока есть улучшение.
  let top = 'no';
  const seen = c => { if (RANK[c.verdict] > RANK[top]) top = c.verdict; return c; };
  const tryAll = c => {
    let cur = seen(c);
    for (let round = 0; round < 3; round++) {
      const start = cur;
      for (const w of weapons) { const x = seen(evalCombo(cur.armor, cur.equip, cur.pet, w)); if (better(x, cur)) cur = x; }
      for (const a of kit.armors) { const x = seen(evalCombo(a, cur.equip, cur.pet, cur.weapon)); if (better(x, cur)) cur = x; }
      for (const e of kit.equips) { const x = seen(evalCombo(cur.armor, e, cur.pet, cur.weapon)); if (better(x, cur)) cur = x; }
      for (const p of kit.pets) { const x = seen(evalCombo(cur.armor, cur.equip, p, cur.weapon)); if (better(x, cur)) cur = x; }
      if (cur === start) break;
    }
    return cur;
  };
  const starts = [{ armor: kit.armors[0] || null, equip: kit.equips[0], pet: kit.pets.find(p => p.pet?.active) || kit.pets[kit.pets.length - 1] }];
  for (const l of kit.saved) {
    const a = kit.armors.find(x => x.slot === l.armorSlot);
    if (a) starts.push({ armor: a, equip: kit.equips.find(x => x.slot === l.equipmentSlot) || kit.equips[0], pet: kit.pets.find(x => x.uid && x.uid === l.pet) || kit.pets[kit.pets.length - 1] });
  }
  let best = null;
  for (const st of starts) {
    const c = tryAll(evalCombo(st.armor, st.equip, st.pet, weapons[0]));
    if (better(c, best)) best = c;
  }
  if (best) best.stats = comboStats(kit, best.armor, best.equip, best.pet, best.weapon, target);
  // Сохранённые наборы игры (меню Loadouts): их броня, снаряжение и питомец, лучшее оружие под цель
  const saved = [];
  for (const l of kit.saved) {
    const a = kit.armors.find(x => x.slot === l.armorSlot) || null;
    if (!a) continue;
    const e = kit.equips.find(x => x.slot === l.equipmentSlot) || kit.equips.find(x => x.key === 'none') || null;
    const p = kit.pets.find(x => x.uid && x.uid === l.pet) || kit.pets[kit.pets.length - 1];
    let own = null;
    for (const w of weapons) {
      const c = { loadout: l, ...evalCombo(a, e, p, w) };
      if (better(c, own)) own = c;
    }
    if (own) saved.push(own);
  }
  saved.sort((x, y) => (better(x, y) ? -1 : better(y, x) ? 1 : 0));
  return { best, saved, verdict: top, weaponless: false };
}

/** Что игрок включает сам, чтобы урон был как в расчёте (use у прибавок): Soulcry, бонус Final Destination; types — типы босса */
export const kitUse = (c, types = []) => [...new Set([c?.armor, c?.equip, c?.pet, ...(c?.weapon?.pair || [c?.weapon])].flatMap(x => x?.fx || []).filter(e => e.use && (!e.vs || e.vs.some(t => types.includes(t)))).map(e => e.use))];

/** Короткое описание набора для текста совета */
export function kitText(c) {
  if (!c) return '';
  const parts = [c.armor ? tx`${c.armor.label}${c.armor.set ? tx` (${c.armor.set})` : ''}` : null, c.equip && c.equip.key !== 'none' ? c.equip.label : null, c.pet?.pet ? tx`питомец ${c.pet.label}` : null, c.weapon?.name].filter(Boolean);
  return parts.join(', ');
}
