// Гайд The Great Spook по «Шаблону гайда v1»: блоки плитками.
// Из справочника: магазины Tyashoi Alchemist и Vargul the Unearthed (что продают и за что), стат Fear на вещах,
// эффекты текстом игры, дроп Primal Fear и его воплощений, цены Bazaar прямо сейчас.
// По вики (сверено 05.12.2026, hypixelskyblock.minecraft.wiki/w/The_Great_Spook, /Fear, /Primal_Fear, /Tyashoi_Alchemist,
// /Vargul_the_Unearthed и страницы воплощений): условия ивента, как Fear сокращает ожидание Primal Fear,
// как добыть предметы для обмена, как победить каждое воплощение, эмблема за 600 Dark Candy, потолок Fear.
import { tx } from '../../i18n/msg.js';
import { card, nameOf } from './catalog-kit.js';
import { fmt, short, hasItem } from './gathering-util.js';

export const BASE_COOLDOWN = 360, COOLDOWN_PER_FEAR = 3, MIN_COOLDOWN = 15, SPAWN_CHANCE = 10, EMBLEM_CANDY = 600; // эмблема: вики Vargul_the_Unearthed/UI («spending 600 Dark Candies»)
export const ALCHEMIST = 'TYASHOI_ALCHEMIST_NPC', VARGUL = 'VARGUL_NPC';

/** Сколько секунд между Primal Fear при таком Fear (вики) */
export const fearCooldown = fear => Math.max(MIN_COOLDOWN, BASE_COOLDOWN - COOLDOWN_PER_FEAR * (Number(fear) || 0));
const timeText = s => (s >= 60 ? (s % 60 ? tx`${Math.floor(s / 60)} мин ${s % 60} с` : tx`${s / 60} мин`) : tx`${s} с`);

/** Вики: как добыть предмет, который просит Tyashoi Alchemist */
const HOW = {
  FROZEN_SPIDER: "Рыбалка в Spider's Den с Icy Sinker и Spooky Bait.",
  WET_PUMPKIN: 'Надень Appalled Pumpkin (Builder) и уйди под воду с головой.',
  DECAYED_BAT: 'Убей летучих мышей на Private Island из Wither Bow стрелами Icy Arrow. Проще всего на Roofed Forest Island.',
  POISONED_CANDY: 'Крафт: Simple Carrot Candy, 4 Enchanted Poisonous Potato и 4 Tutti-Frutti Flavored Poison.',
  SWEET_FLESH: 'Убивай зомби топором Sweet Axe (Lumber Merchant).',
  ROGUE_FLESH: 'Убей Revenant Horror T1, когда до его исчезновения осталась 1 секунда.',
  PRECIOUS: 'Отдай InfiniDirt Wand NPC Dirt Guy.',
  OBSCURE_ENDING: 'Пройди End Race у Guber под Blindness I на всём пути. Enchanted Redstone Block продлит зелье.',
  BETRAYAL_HEAD: 'Поговори с Jake в Cow Hat, пока в его доме стоит корова.',
  DEAD_SEED: 'Используй Enchanted Bone Meal на Dead Bush.',
  FAIRY_WINGS: 'Ударь фею ножницами Enchanted Shears.',
  FREE_SPIDER: 'Разбей решётку на нижнем этаже дома Shaggy молотом Scavenged Iron Hammer: он собирается в Anvil в Gold Mine из Golden и Emerald Hammer.',
  FRENCH_FRIES: 'Положи Hunter Knife в Potato Minion. Onion и Lettuce продаёт Builder.',
  EPHEMERAL_GRATITUDE: 'Прими предложение посетителя Garden в первую секунду после его появления.',
  SEWER_FISH: 'Рыбалка в Sewer в Hub.',
  NIGHTMARE_NULLIFIER: 'Выполни квест Bednom, дай ему Black Coffee и поговори через один SkyBlock-день.',
  THE_SOUP_PAINTING: 'Отдай любой суп NPC Pablo.',
  SIRIUS_BOOK: 'Поговори с Sirius, имея в кошельке ровно 7 871 265 монет.',
};
const COIN_NOTE = { BOO_STONE: 'Продаётся после Great Spook Reforging Manual.', GREAT_SPOOK_POTION: 'Продаётся после Alchemist Recipe.', 'GREAT_SPOOK;1': 'Продаётся после Scary Grimoire.' };
/** Вики: воплощения Primal Fear и что сделать на 1 HP */
export const FEARS = [
  ['WIKI_COMMITMENT_PHOBIA', 'Commitment Phobia', 'На 1 HP пишет в чат: нажми на сообщение, и он исчезнет.'],
  ['WIKI_DARKNESS_SHADE', 'Darkness', 'Ослепляет и после каждого удара телепортируется рядом: добей пятью ударами.'],
  ['WIKI_DEADLINE', 'Deadline', 'На 1 HP простой неподвижно 5 секунд, потом бей последний раз.'],
  ['WIKI_MATH_TEACHER', 'Math Teacher', 'На 1 HP присылает пример: напиши ответ в чат.'],
  ['WIKI_PUBLIC_SPEAKING_DEMON', 'Public Speaking Demon', 'Приходят впятером. На 1 HP напиши в чат сообщение от 10 символов.'],
  ['WIKI_VEGAN_CRAWLER', 'Vegan Crawler', 'После первого удара превращает в животное: подбери Carrot, Hay Bale или Seeds с земли и бей дальше.'],
];
/** Вики: как собрать максимум Fear */
const MAX_FEAR = [
  ['Great Spook Armor', '+44', 'Recombobulator 3000, reforge Greater Spook (Boo Stone) и чары Great Spook на каждой части.'],
  ['Necklace, Cloak, Belt, Gloves', '+40', 'Recombobulator 3000 и reforge Greater Spook на каждом предмете.'],
  ['Great Spook Staff', '+10', ''], ['Great Spook Artifact', '+6', ''], ['Great Spook Potion', '+3', 'Действует 24 часа.'],
  ['Eerie Pet', 'до +6', 'Fearcreasing: +0,4 Fear за каждые 10 убитых Primal Fear, до 150 убийств.'],
  ['Perkpocalypse', '+10%', 'Когда мэр Jerry.'], ['Blaze Pet', '×1,1', 'Epic или Legendary 100 уровня, перк Nether Embodiment.'],
];
const GROUP_OF = c => (c?.kind === 'armor' ? 0 : c?.kind === 'equipment' ? 1 : /_(STAFF|SWORD)$/.test(c?.id || '') ? 2 : c?.kind === 'accessory' ? 3 : /^EERIE/.test(c?.id || '') ? 4 : 5);
const GROUPS = ['Броня', 'Экипировка', 'Оружие', 'Аксессуары', 'Питомец Eerie', 'Рецепты и расходники'];

/** Товары NPC из справочника */
export function shopOf(cat, npc) {
  return Object.values(cat?.sources || {}).filter(s => s.kind === 'npc_shop' && s.by === npc && card(cat, s.output))
    .map(s => ({ id: s.output, inputs: s.inputs || [], coins: s.coins || 0, item: card(cat, s.output) }));
}

/** Fear с вещей игрока: части Great Spook, экипировка, посох, лучший аксессуар (стат из справочника) */
export function playerFear(ctx, alch) {
  let fear = 0, acc = 0;
  const parts = [];
  for (const x of alch) {
    const f = Number(x.item.stats?.fear) || 0;
    if (!f || !hasItem(ctx, x.id)) continue;
    if (x.item.kind === 'accessory') { acc = Math.max(acc, f); continue; }
    fear += f; parts.push(x.id);
  }
  return { fear: fear + acc, parts };
}

/** «В цифрах»: Fear игрока, ожидание Primal Fear, эмблема, условия */
export function spookStatsView(ctx, alch, { guest = false, combat = 0 } = {}) {
  const maxBase = alch.reduce((s, x) => s + (x.item.kind === 'accessory' ? 0 : Number(x.item.stats?.fear) || 0), 0) + Math.max(0, ...alch.filter(x => x.item.kind === 'accessory').map(x => Number(x.item.stats?.fear) || 0));
  const pf = guest ? { fear: 0 } : playerFear(ctx, alch);
  return {
    type: 'stats', label: tx`Fear с твоих вещей`,
    level: { value: pf.fear, max: maxBase || 56, progress: maxBase ? Math.min(1, pf.fear / maxBase) : 0, hint: guest ? tx`столько дают вещи Tyashoi Alchemist без улучшений` : tx`без Boo Stone, чар, зелья и питомца` },
    facts: [], rods: [],
    tiles: [
      { key: 'cd', icon: 'DARK_CANDY', label: tx`Primal Fear`, text: guest ? tx`раз в ${timeText(BASE_COOLDOWN)}` : tx`раз в ${timeText(fearCooldown(pf.fear))}`, sub: tx`шанс ${SPAWN_CHANCE}% при убийстве моба, −${COOLDOWN_PER_FEAR} с за каждый Fear` },
      { key: 'emblem', icon: 'SCARE_FRAGMENT', label: tx`Great Spook Emblem`, text: tx`вехи Vargul`, sub: tx`тратить Dark Candy у Vargul the Unearthed` },
      { key: 'when', icon: 'JACK_O_LANTERN', label: tx`Когда`, text: tx`Октябрь`, sub: tx`реальный Хэллоуин, около двух недель` },
      { key: 'req', icon: 'IRON_SWORD', label: tx`Чтобы начать`, text: tx`Combat 10`, sub: guest ? tx`и 10 часов игры на профиле` : combat >= 10 ? tx`есть, ещё нужно 10 часов игры` : tx`у тебя Combat ${combat}, ещё нужно 10 часов игры` },
    ],
  };
}

/** Fear → сколько ждать следующего Primal Fear */
export function cooldownView(pf, { guest = false } = {}) {
  const steps = [0, 20, 40, 56, 80, 100, 115];
  const here = guest ? -1 : steps.reduce((b, f, i) => (pf.fear >= f ? i : b), 0);
  return {
    type: 'tiles', size: 'sm',
    items: steps.map((f, i) => ({
      key: `f${f}`, name: tx`Fear ${f}`, value: timeText(fearCooldown(f)),
      sub: f === 0 ? tx`без вещей` : f === 20 ? tx`полный сет брони` : f === 40 ? tx`броня и экипировка` : f === 56 ? tx`все вещи без улучшений` : f === 115 ? tx`дальше Fear ожидание не сокращает` : tx`с Boo Stone и чарами`,
      ...(i === here ? { state: 'next', chip: { text: tx`ты здесь`, tone: 'good' } } : {}),
    })),
  };
}

/** Магазин Tyashoi Alchemist: что просит и как это добыть */
export function alchemistView(ctx, alch, { guest = false } = {}) {
  if (!alch.length) return null;
  const cat = ctx.catalog;
  const sorted = [...alch].sort((a, b) => GROUP_OF(a.item) - GROUP_OF(b.item) || (Number(b.item.stats?.fear) || 0) - (Number(a.item.stats?.fear) || 0) || 0);
  let last = -1;
  const items = sorted.map(x => {
    const g = GROUP_OF(x.item);
    const fear = Number(x.item.stats?.fear) || 0;
    const need = x.inputs.map(i => (i.count > 1 ? tx`${i.count}× ${nameOf(cat, i.id)}` : nameOf(cat, i.id)));
    if (x.coins) need.push(tx`${fmt(x.coins)} монет`);
    const how = x.inputs.map(i => HOW[i.id]).filter(Boolean).join(' ') || COIN_NOTE[x.id] || '';
    const fx = fear ? '' : (x.item.effects || []).filter(e => !/^(Obtained during|Edition|\* |Combinable|Right-click|Combat Pet|Reforge Stone)/.test(e)).slice(0, 1).join(' ');
    const item = {
      key: x.id, icon: x.id, open: x.id, name: nameOf(cat, x.id),
      ...(fear ? { value: tx`+${fear} Fear` } : {}),
      ...(g !== last ? { group: tx`${GROUPS[g]}` } : {}),
      ...(!guest && !x.id.includes(';') && hasItem(ctx, x.id) ? { state: 'done', chip: { text: tx`есть`, tone: 'good' } } : {}),
      facts: [[tx`Цена`, need.join(', ')], ...(fx ? [[tx`Эффект`, fx]] : [])],
      text: how,
    };
    last = g;
    return item;
  });
  return { type: 'tiles', size: 'sm', show: 12, items };
}

/** Primal Fear и воплощения: как победить, что падает (справочник) */
export function fearsView(ctx) {
  const cat = ctx.catalog;
  const dropsOf = mob => Object.values(cat?.sources || {}).filter(s => s.kind === 'drop' && s.by === mob)
    .map(s => (s.chance != null && s.chance < 1 ? tx`${nameOf(cat, s.output)} ${Math.round(s.chance * 100)}%` : nameOf(cat, s.output))).join(', ');
  const base = cat?.nodes?.['mob:WIKI_PRIMAL_FEAR'];
  const row = (id, name, text, group) => ({
    key: id, name, text, ...(group ? { group } : {}),
    ...(dropsOf(id) ? { facts: [[tx`Дроп`, dropsOf(id)]] } : {}),
  });
  return {
    type: 'tiles', size: 'sm',
    items: [
      { ...row('WIKI_PRIMAL_FEAR', 'Primal Fear', tx`5 HP, каждый удар снимает 1. После смерти появляется одно из шести воплощений.`, tx`Сначала`),
        ...(base?.level ? { value: tx`Lv ${base.level}`, sub: tx`${base.combatXp || 0} Combat XP` } : {}) },
      ...FEARS.map(([id, name, text], i) => row(id, name, text, i === 0 ? tx`Воплощения` : null)),
    ],
  };
}

/** Магазин Vargul: цена в Dark Candy и сколько монет выходит за одну конфету */
export function vargulView(ctx, shop, { price = null } = {}) {
  if (!shop.length) return null;
  const cat = ctx.catalog;
  const candy = price ? price('DARK_CANDY') : 0;
  const rows = shop.map(x => {
    const n = x.inputs.find(i => i.id === 'DARK_CANDY')?.count || 0;
    const p = price ? price(x.id) : 0;
    return { ...x, n, p, per: p && n ? Math.max(0, p - x.coins) / n : 0 };
  }).sort((a, b) => a.n - b.n);
  const best = rows.filter(r => r.per > 0).sort((a, b) => b.per - a.per)[0];
  return {
    type: 'tiles', size: 'sm',
    head: [
      { label: tx`Эмблема`, value: tx`за вехи потраченных Dark Candy` },
      ...(candy ? [{ label: tx`Dark Candy на Bazaar`, value: short(candy) }] : []),
      ...(best ? [{ label: tx`Выгоднее всего`, value: tx`${nameOf(cat, best.id)}: ${short(best.per)} за конфету`, tone: 'good' }] : []),
    ],
    items: rows.map(x => ({
      key: x.id, icon: x.id, open: x.id, name: nameOf(cat, x.id), value: tx`${x.n} Dark Candy`,
      text: (x.item.effects || []).filter(e => !/^(Minion Upgrade|Combinable|\* )/.test(e)).slice(0, 2).join(' ').replace(/\s*Sources:.*$/, ''),
      ...(x === best ? { state: 'next', chip: { text: tx`выгоднее всего`, tone: 'good' } } : {}),
      facts: [
        ...(x.coins ? [[tx`Доплата`, tx`${short(x.coins)} монет`]] : []),
        ...(x.p ? [[tx`Цена сейчас`, short(x.p)]] : []),
        ...(x.per ? [[tx`За одну конфету`, short(x.per)]] : []),
      ],
    })),
  };
}

/** Как собрать максимум Fear (вики) */
export function maxFearView() {
  return {
    type: 'tiles', size: 'sm',
    head: [{ label: tx`Потолок`, value: tx`124,63 Fear`, tone: 'good' }],
    items: MAX_FEAR.map(([name, value, text]) => ({ key: name, name, value, ...(text ? { text } : {}) })),
  };
}
