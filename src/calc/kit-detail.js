import { tx } from '../../i18n/msg.js';
import { ARMOR_FAMILY_WORDS } from '../catalog/armor.js';
import { enchantVs } from '../catalog/combat-effects.js';
// Подробности набора «что надеть»: каждая часть брони и оружие — звёзды, reforge, Recombobulator, Hot Potato Books,
// главные чары — и что в наборе улучшить дешевле всего. Данные — из NBT предметов (server/nbt.js).
const strip = s => String(s || '').replace(/§[0-9a-fk-or]/gi, '');
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const title = s => String(s).split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
const SLOT_RU = { HELMET: 'шлем', CHESTPLATE: 'нагрудник', LEGGINGS: 'поножи', BOOTS: 'ботинки' };

// Reforge, которые годятся для боя ближнего боя (броня и оружие); остальные — фермерские, шахтёрские и т. п.
const COMBAT_ARMOR_REFORGES = new Set(['ancient', 'fierce', 'renowned', 'giant', 'necrotic', 'pure', 'titanic', 'spiked', 'submerged', 'loving', 'heroic', 'wise', 'smart', 'mythic', 'clean', 'jaded', 'warped', 'empowered']);
const COMBAT_WEAPON_REFORGES = new Set(['withered', 'fabled', 'suspicious', 'dirty', 'gilded', 'spicy', 'sharp', 'legendary', 'fast', 'heroic', 'epic', 'fair', 'odd', 'gentle', 'jerry\'s', 'warped', 'bulky', 'coldfused', 'ancient']);
// Чары, которые показываем первыми
const ARMOR_ENCH = ['protection', 'growth', 'reflection', 'rejuvenate', 'true_protection', 'strong_mana', 'ferocious_mana'];
const WEAPON_ENCH = ['sharpness', 'giant_killer', 'critical', 'first_strike', 'triple_strike', 'ender_slayer', 'smite', 'bane_of_arthropods', 'butcher', 'smoldering', 'execute', 'prosecute', 'looting'];

/** «Ultimate Legion III, Protection VI, Growth VI» */
export function enchantText(ench = {}, order = []) {
  const ult = Object.entries(ench).filter(([k]) => k.startsWith('ultimate_')).map(([k, l]) => tx`${title(k.replace(/^ultimate_/, ''))} ${ROMAN[l] || l}`);
  const main = order.filter(k => ench[k]).map(k => tx`${title(k)} ${ROMAN[ench[k]] || ench[k]}`);
  return [...ult, ...main].slice(0, 4).join(', ');
}

const slotOf = it => (String(it?.id || '').match(/(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/) || [])[1] || null;
// Сеты со звёздами: Kuudra и Wither — из справочника (catalog/armor.js), плюс Necron/Storm/Goldor/Maxor по имени и Shadow Assassin
const STARABLE_ID = new RegExp([...ARMOR_FAMILY_WORDS, 'WITHER', 'NECRON', 'STORM', 'GOLDOR', 'MAXOR', 'SHADOW_ASSASSIN'].join('|'));
const starable = it => (it?.lore || []).some(l => /Gear Score|✪/.test(strip(l))) || STARABLE_ID.test(it?.id || '');

/** Одна вещь: имя и строка подробностей «5 звёзд · Reforge Ancient · Recombobulated · 10 Hot Potato Books · Protection VI» */
export function pieceDetail(it, kind = 'armor') {
  if (!it?.id) return null;
  const parts = [];
  const stars = Number(it.stars) || 0;
  if (stars) parts.push(stars > 5 ? tx`5 звёзд и ${stars - 5} Master Star` : tx`${stars} ${stars === 1 ? 'звезда' : stars < 5 ? 'звезды' : 'звёзд'}`);
  parts.push(it.reforge ? tx`Reforge ${title(it.reforge)}` : 'без Reforge');
  if (it.recomb) parts.push('Recombobulated');
  if (it.hpb) parts.push(it.hpb > 10 ? tx`10 Hot Potato и ${it.hpb - 10} Fuming` : tx`${it.hpb} Hot Potato Book`);
  const e = enchantText(it.enchants, kind === 'armor' ? ARMOR_ENCH : WEAPON_ENCH);
  if (e) parts.push(e);
  const slot = slotOf(it);
  return { id: it.id, name: strip(it.name).replace(/\s*[✪➊➋➌➍➎]+\s*/g, ' ').trim(), slot: slot ? SLOT_RU[slot] : null, text: parts.join(' · ') };
}

/** Оружие набора, которое у игрока есть: одно или пара кинжалов Blaze (pair); hypo — вещь ещё не взята, её подробностей нет */
export const kitWeapons = c => (c?.weapon?.pair || [c?.weapon]).filter(w => w && !w.hypo).map(w => w.item).filter(Boolean);

/**
 * Что улучшить в наборе в первую очередь: сначала чара против этого босса, потом от дешёвого к дорогому — Reforge, Hot Potato Books, чары, звёзды, Recombobulator.
 * @param {{ armor?: { items }, weapon?: { item } }} c  набор из bestKit
 * @param {{ types?: string[], lack?: string[], price?: (id) => number, fmt?: (n) => string, more?: { text: string, coins: number } }} [o]
 *   price — цена на рынке (у Ironman и Stranded не передавать: покупать им негде), more — ещё один совет со своей ценой (гемы)
 * @returns {string[]} до трёх советов и more
 */
export function upgradeHints(c, o = {}) {
  const sum = (id, n = 1) => (o.price?.(id) || 0) * n;
  const money = coins => (coins > 0 ? tx` (~${(o.fmt || String)(coins)})` : '');
  const armor = (c?.armor?.items || []).filter(i => i?.id);
  // One For All снимает с оружия все остальные чары (вики) — книги на него не советуем
  const weapons = kitWeapons(c), books = weapons.filter(w => !w.enchants?.ultimate_one_for_all);
  const ru = it => SLOT_RU[slotOf(it)] || strip(it.name);
  const list = s => s.length === 4 ? 'всех частях' : s.join(', ');
  const out = [];
  // coins — сумма из текста: по ней и порядок; 0 — дёшево или цен нет, null — цена не известна (в конец)
  const push = (text, coins = 0) => out.push({ text, coins });
  const badRef = armor.filter(i => !COMBAT_ARMOR_REFORGES.has(String(i.reforge || '').toLowerCase()));
  const wBadRef = weapons.some(w => !COMBAT_WEAPON_REFORGES.has(String(w.reforge || '').toLowerCase()));
  if (badRef.length) push(tx`Reforge на ${list(badRef.map(ru))}: Fierce у Blacksmith дёшево, Ancient — с камнем Precursor Gear${money(sum('PRECURSOR_GEAR', badRef.length))}`);
  if (wBadRef) push(tx`Reforge оружия: Fabled или Withered (камни Dragon Claw${money(sum('DRAGON_CLAW'))} и Wither Blood${money(sum('WITHER_BLOOD'))}), дёшево — Spicy у Blacksmith`);
  const hpbNeed = [...armor, ...weapons].reduce((n, i) => n + Math.max(0, 10 - (Number(i.hpb) || 0)), 0), hpb = sum('HOT_POTATO_BOOK', hpbNeed);
  if (hpbNeed > 0) push(tx`Hot Potato Book: ${hpbNeed} шт. до 10 на каждой вещи${money(hpb)} — Health и Defense на броне, урон на оружии`, hpb);
  for (const [e, gain] of [['growth', 'Health'], ['protection', 'Defense']]) {
    const miss = armor.filter(i => (i.enchants?.[e] || 0) < 5), coins = sum(tx`ENCHANTMENT_${e.toUpperCase()}_5`, miss.length);
    if (miss.length) push(tx`${title(e)} V на ${list(miss.map(ru))}${money(coins)}: больше ${gain}`, coins);
  }
  // Smite, Bane of Arthropods и Ender Slayer ставятся вместе с Sharpness: в вики у них нет «mutually exclusive»
  // (есть у Execute/Prosecute, Protection и др.), в enchant_pools NEU они конфликтуют только с One For All
  const typeEnch = (o.types || []).map(enchantVs).find(Boolean), lowBook = e => books.filter(w => !(w.enchants?.[e] >= 6)).length;
  for (const e of [typeEnch, 'sharpness'].filter(Boolean)) {
    const n = lowBook(e), coins = sum(tx`ENCHANTMENT_${e.toUpperCase()}_6`, n);
    if (n) out.push({ text: tx`${title(e)} VI на оружие${money(coins)}: ${e === typeEnch ? 'урон против этого босса' : 'урон по любому мобу'}`, coins: e === typeEnch ? -1 : coins });
  }
  const lowStars = armor.filter(i => starable(i) && (Number(i.stars) || 0) < 5);
  if (lowStars.length) push(tx`Звёзды за Essence на ${list(lowStars.map(ru))}: +2% к статам вещи за каждую`, null);
  const noRecomb = armor.filter(i => !i.recomb);
  if (noRecomb.length) push(tx`Recombobulator 3000 на ${list(noRecomb.map(ru))}${money(sum('RECOMBOBULATOR_3000'))} за штуку: +1 редкость и больше статов`, sum('RECOMBOBULATOR_3000'));
  // Вещи уже прокачаны — тогда советуем то, что поднимает урон или живучесть помимо брони
  const life = 'Живучесть сверх вещей: зелья Healing и Absorption, питомец с лечением, Wand of Atonement';
  if (!out.length && o.lack?.includes('damage')) push('Урон сверх вещей: больше Accessory Power в Accessory Bag, зелья Strength и Critical, God Potion');
  if (o.lack?.includes('survive') && out.length < o.lack.length) push(life);
  const byCost = l => l.sort((a, b) => (a.coins ?? Infinity) - (b.coins ?? Infinity) || 0);
  return byCost([...byCost(out).slice(0, 3), ...(o.more ? [o.more] : [])]).map(x => x.text);
}
