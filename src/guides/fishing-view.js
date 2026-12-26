// Гайд Fishing по «Шаблону гайда v1» (docs/guide-template.md): у каждой секции поле view = { type, ... } для блока
// сайта (web/src/guides/blocks/Blocks.jsx), а rows/text остаются запасным видом для SEO-страниц и старых клиентов.
import { tx } from '../../i18n/msg.js';
import {
  RODS, ROD_PARTS, armorIds, armorTier, onArmorPath, TIERS, TIER_RU, ROD_REFORGE, ARMOR_REFORGE, ROD_ENCHANTS, SC_WEAPON, GIANT_ROD,
} from './fishing-data.js';
import { fmtCoins } from '../advisor/lib/util.js';
import { nameOf as catName } from './catalog-kit.js';

const TAG = {
  best: { text: 'лучшее', tone: 'good' },
  swap: { text: 'сменить', tone: 'warn' },
  wear: { text: 'взять', tone: 'warn' },
  later: { text: 'позже', tone: 'muted' },
};
const slotState = (have, next) => (!next ? 'best' : !next.reqOk ? 'later' : have ? 'swap' : 'wear');

// ---------- головы мобов из NEU constants/bestiary.json (ключ бестиария → хэш скина) ----------
let headsFor = null, heads = null;
function decodeHash(texture) {
  try {
    const url = JSON.parse(Buffer.from(texture, 'base64').toString('utf8'))?.textures?.SKIN?.url || '';
    return url.split('/').pop() || null;
  } catch { return null; }
}
/** Map ключ бестиария → { skin } или { item } (у части мобов NEU рисует обычный предмет вместо головы). */
export function mobHeads(bestiary) {
  if (!bestiary) return new Map();
  if (headsFor === bestiary && heads) return heads;
  const out = new Map();
  const walk = o => {
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o.mobs) && typeof o.mobs[0] === 'string') {
      const skin = o.texture ? decodeHash(o.texture) : null;
      const item = !skin && typeof o.item === 'string' ? o.item.replace(/^minecraft:/, '').toUpperCase() : null;
      for (const k of o.mobs) if (!out.has(k) && (skin || item)) out.set(k, skin ? { skin } : { item });
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v);
  };
  walk(bestiary);
  headsFor = bestiary; heads = out;
  return out;
}

// ---------- удочка: вода и лава + что поставить ----------
function bestInstance(ctx, id) {
  const list = ctx.owned.get(id) || [];
  return [...list].sort((a, b) => Object.keys(b.enchants || {}).length - Object.keys(a.enchants || {}).length)[0] || null;
}
const rodReq = (r, lvl, hotm) => {
  const ok = lvl >= r.lvl && (r.id !== 'POLISHED_TOPAZ_ROD' || hotm >= 5);
  return { req: r.id === 'POLISHED_TOPAZ_ROD' ? tx`Fishing ${r.lvl} и HotM 5` : tx`Fishing ${r.lvl}`, reqOk: ok };
};

/** goal — удочка, которую советует «Что делать» (advisor ladderNext), и её цена; до лавовой лестницы первая — Starter Lava Rod */
function rodSlot(ctx, kind, lvl, hotm, goal) {
  const list = RODS.filter(r => r.kind === kind);
  const have = [...list].reverse().find(r => ctx.has(r.id)) || null;
  const nextRod = list.find(r => r.id === goal?.id) || null;
  const inst = have ? bestInstance(ctx, have.id) : null;
  const price = id => ctx.price(id) || null;
  const upgrades = [];
  if (inst) {
    // Детали Roddy, уже стоящие на удочке
    const parts = (inst.upgrades || []).filter(u => u.kind === 'rod').map(u => u.id);
    const line = parts.find(p => /_LINE$/.test(p));
    if (lvl >= 30 && line !== 'TITAN_LINE') {
      upgrades.push({ item: 'TITAN_LINE', label: tx`Леска: ${ctx.name('TITAN_LINE')}`, price: price('TITAN_LINE'), text: tx`+2 Double Hook Chance: двойной улов существ.${line ? tx` Сейчас: ${ctx.name(line)}.` : ''}` });
    }
    if (inst.reforge !== ROD_REFORGE.reforge && lvl >= 25 && (ctx.m?.skills?.mining?.level || 0) >= ROD_REFORGE.mining) {
      upgrades.push({ item: ROD_REFORGE.stone, label: tx`Reforge ${ROD_REFORGE.name}`, price: price(ROD_REFORGE.stone), text: tx`${ROD_REFORGE.what}. ${ROD_REFORGE.how}.${inst.reforge ? tx` Сейчас: ${inst.reforge}.` : ''}` });
    }
    for (const e of ROD_ENCHANTS) {
      if ((e.treasure && kind === 'lava') || (e.trophy && kind === 'water')) continue;
      const n = Number(inst.enchants?.[e.ench] || 0);
      if (n >= e.max) continue;
      const tag = e.treasure ? ' · для сокровищ' : e.trophy ? ' · для Trophy Fish' : '';
      upgrades.push({ item: e.book, label: tx`${ctx.name(e.book)?.replace(/ [IVX]+$/, '') || e.ench} ${n ? tx`${n} → ${e.max}` : tx`до ${e.max}`}${tag}`, price: null, text: tx`${e.what}. ${e.how}.` });
    }
  }
  const ladder = list.map(r => {
    const q = rodReq(r, lvl, hotm);
    const state = have?.id === r.id ? 'have' : nextRod?.id === r.id ? 'next' : r.lvl < (have?.lvl ?? -1) || ctx.has(r.id) ? 'past' : 'ahead';
    return { id: r.id, name: ctx.name(r.id), state, why: r.note, req: q.req, reqOk: q.reqOk, made: price(r.id) ? tx`Цена сейчас ${fmtCoins(price(r.id))}` : null };
  });
  const nq = nextRod ? rodReq(nextRod, lvl, hotm) : null;
  const state = slotState(have, nq && { reqOk: nq.reqOk });
  return {
    key: kind, ico: kind === 'lava' ? '🔥' : '🌊',
    name: kind === 'lava' ? 'Удочка для лавы' : 'Удочка для воды',
    state, tag: TAG[state],
    now: have ? { id: have.id, name: ctx.name(have.id), why: have.note, where: inst?.where || null } : null,
    upgrades,
    next: nextRod ? { id: nextRod.id, name: ctx.name(nextRod.id), why: nextRod.note, req: nq.req, reqOk: nq.reqOk, price: goal.cost || null } : null,
    ladder,
  };
}

/** Детали Roddy по слотам: что стоит на удочке, что доступно по уровню. */
function rodParts(ctx, lvl) {
  const on = new Set();
  for (const r of RODS) for (const inst of ctx.owned.get(r.id) || []) for (const u of inst.upgrades || []) if (u.kind === 'rod') on.add(u.id);
  const groups = [['Леска', '🧵'], ['Крючок', '🪝'], ['Грузило', '⚓']].map(([slot, ico]) => ({
    slot, ico,
    items: ROD_PARTS.filter(p => p.slot === slot).sort((a, b) => a.lvl - b.lvl).map(p => ({
      id: p.id, name: ctx.name(p.id), lvl: p.lvl, ok: lvl >= p.lvl, text: p.text, price: ctx.price(p.id) || null, on: on.has(p.id),
    })),
  }));
  return groups;
}

/** Остальное в сетап: оружие против существ и редкая удочка. */
function extrasOf(ctx, lvl) {
  return [
    { id: SC_WEAPON.id, name: ctx.name(SC_WEAPON.id), label: tx`Оружие · Fishing ${SC_WEAPON.lvl}`, what: SC_WEAPON.what, how: SC_WEAPON.how, price: ctx.price(SC_WEAPON.id) || null,
      status: ctx.has(SC_WEAPON.id) ? { text: 'есть', tone: 'good' } : lvl >= SC_WEAPON.lvl ? { text: 'можно взять', tone: 'warn' } : { text: tx`с ${SC_WEAPON.lvl} уровня`, tone: 'muted' } },
    { id: GIANT_ROD.id, name: ctx.name(GIANT_ROD.id), label: 'Редкая удочка', what: GIANT_ROD.what, how: GIANT_ROD.how, price: ctx.price(GIANT_ROD.id) || null,
      status: ctx.has(GIANT_ROD.id) ? { text: 'есть', tone: 'good' } : { text: 'нет', tone: 'muted' } },
  ];
}

export function rodBlock(ctx, lvl, rowsFallback, goals) {
  const hotm = Number(ctx.m?.mining?.hotm?.level || 0);
  return {
    kind: 'table', title: 'Удочка и что в неё поставить', news: 'setup',
    note: 'Детали удочки (леска, крючок, грузило) ставит Roddy в Backwater Bayou: ПКМ по нему, положи удочку и деталь.',
    columns: ['Удочка', 'Где', 'Fishing', 'Чем хороша', 'Цена', 'У тебя'],
    rows: rowsFallback,
    view: {
      type: 'gear',
      slots: [rodSlot(ctx, 'water', lvl, hotm, goals.water), rodSlot(ctx, 'lava', lvl, hotm, goals.lava)],
      parts: rodParts(ctx, lvl),
      extras: extrasOf(ctx, lvl),
    },
  };
}

// ---------- броня: один путь и для воды, и для лавы ----------
/** Лучший свой сет: выше по пути справочника, а на одной ступени — тот, что нужен с большего уровня (Abyssal Armor, а не Sponge) */
export const bestArmor = armor => armor.filter(a => a.owned >= 2).sort((a, b) => armorTier(b) - armorTier(a) || b.lvl - a.lvl)[0] || null;
/** goal — сет, который советует «Что делать» (advisor ladderNext), cost — его цена */
function armorSlot(ctx, lvl, armor, goal, cost) {
  const have = bestArmor(armor), next = goal || null, list = armor.filter(a => onArmorPath(a) || a === have);
  const chest = a => armorIds(a)[1];
  const upgrades = [];
  if (have) {
    const miss = armorIds(have).filter(id => !ctx.has(id));
    if (miss.length) upgrades.push({ item: miss[0], label: tx`Дособрать ${have.owned}/4`, text: tx`Нет: ${miss.map(id => ctx.name(id)).join(', ')}.` });
    const pieces = armorIds(have).flatMap(id => (ctx.owned.get(id) || []).slice(0, 1));
    const sub = pieces.filter(p => p.reforge === ARMOR_REFORGE.reforge).length;
    if (lvl >= 25 && pieces.length && sub < pieces.length) {
      upgrades.push({ item: ARMOR_REFORGE.stone, label: tx`Reforge ${ARMOR_REFORGE.name} ${sub}/${pieces.length}`, price: ctx.price(ARMOR_REFORGE.stone) || null, text: tx`${ARMOR_REFORGE.what}. ${ARMOR_REFORGE.how}.` });
    }
  }
  const ladder = list.map(a => ({
    id: chest(a), name: a.name, state: have === a ? 'have' : next === a ? 'next' : a.owned >= 2 || armorTier(a) < (have ? armorTier(have) : -1) ? 'past' : 'ahead',
    why: tx`${a.owned}/4 частей у тебя`, req: a.lvl ? tx`Fishing ${a.lvl}` : null, reqOk: lvl >= (a.lvl || 0), made: a.note || null,
  }));
  const state = slotState(have, next && { reqOk: lvl >= next.lvl });
  return {
    key: 'armor', ico: '🌊', name: 'Броня для рыбалки',
    state, tag: TAG[state],
    now: have ? { id: chest(have), name: have.name, why: tx`${have.owned}/4 частей`, where: null } : null,
    upgrades,
    next: next ? { id: chest(next), name: next.name, why: next.note, req: next.lvl ? tx`Fishing ${next.lvl}` : null, reqOk: lvl >= next.lvl, how: next.owned ? tx`Уже есть ${next.owned}/4 частей.` : null, price: cost } : null,
    ladder,
  };
}

export function armorBlock(ctx, lvl, armor, rowsFallback, goal, cost) {
  return {
    kind: 'table', title: 'Броня', columns: ['Сет', 'Fishing', 'Откуда', 'Частей у тебя'],
    rows: rowsFallback, current: goal ? armor.indexOf(goal) : undefined,
    note: 'Sea Creature Chance работает и в воде, и в лаве, поэтому броня для них одна. Сет считается твоим с 2 частей. Части разных лавовых сетов можно смешивать: каждая даёт свой Sea Creature Chance.',
    view: { type: 'gear', slots: [armorSlot(ctx, lvl, armor, goal, cost)] },
  };
}

// ---------- Trophy Fish + награды Odger ----------
export function trophyBlock(ctx, tf, counts, rowsFallback) {
  const need = r => (r.need === 'diamond' ? 'diamond' : r.need);
  const lacks = (f, r) => (r.need === 'diamond' ? !TIERS.every(t => f.tiers[t] > 0) : !f.atLeast[r.need]);
  // Текущая цель — первая награда, условие которой ещё не выполнено
  const goal = tf.ranks.find(r => !r.ready) || null;
  const ranks = tf.ranks.map(r => ({
    n: r.n, name: r.name, need: need(r), needRu: r.need === 'bronze' ? tx`${r.count} видов на бронзу+` : r.need === 'diamond' ? 'все 4 тира у всех 18' : tx`${TIER_RU[r.need]}+ у всех 18`,
    have: Math.min(r.have, r.count), count: r.count, ready: r.ready, claimed: r.claimed, reward: r.reward, item: tx`${r.armor}_CHESTPLATE`,
    goal: goal === r,
    // Что принести Odger: виды без нужного тира (для Novice хватает любых 15 — показываем недостающие)
    bring: r.ready ? [] : tf.fish.filter(f => lacks(f, r)).map(f => ({
      key: f.key, name: f.name, how: f.how, best: f.best,
      missing: r.need === 'diamond' ? TIERS.filter(t => !f.tiers[t]) : [r.need],
      item: tx`${f.key.toUpperCase()}_${(r.need === 'diamond' ? TIERS.find(t => !f.tiers[t]) : r.need).toUpperCase()}`,
    })),
  }));
  return {
    kind: 'table', title: tx`Trophy Fish и награды Odger`, news: 'trophy',
    note: 'Ловится удочкой для лавы в Crimson Isle, сдавать Odger на вершине Blazing Volcano. Шансы, гарантия на 100-й и 600-й улов и план до алмаза — в гайде «Trophy Fish».',
    columns: ['Рыба', 'Как поймать', 'Бронза', 'Серебро', 'Золото', 'Алмаз', 'Всего'],
    rows: rowsFallback,
    link: { href: '#/guides/trophy', text: 'Гайд «Trophy Fish»: шансы и план до алмаза →' },
    view: {
      type: 'trophy', counts, rewardsKnown: tf.rewardsKnown, ranks,
      fish: tf.fish.map(f => ({ key: f.key, name: f.name, rarity: f.rarity, how: f.how, tiers: f.tiers, total: f.total, best: f.best })),
    },
  };
}

// ---------- Sea Creatures по зонам ----------
const ZONE_ICO = { water: 'WATER_BUCKET', hollows: 'AMETHYST_CRYSTAL', hotspot: 'HOTSPOT_BAIT', bayou: 'RUSTY_COIN', galatea: 'LUSH_BERBERIS', torrhus: 'SAND', atoll: 'WATER_LILY', lava: 'LAVA_BUCKET', spooky: 'JACK_O_LANTERN', festival: 'SHARK_FIN', winter: 'ICE' };
export function creaturesBlock(ctx, lvl, creatures, zones, killsOf, rowsFallback) {
  const H = mobHeads(ctx.constants?.bestiary);
  const zoneList = Object.keys(zones).map(z => {
    const items = creatures.filter(c => c.zone === z).map(c => {
      const k = killsOf(c);
      const head = c.keys.map(x => H.get(x)).find(Boolean) || null;
      const where = c.where.replace(/^любая вода$/, '').replace(/^Spooky Festival, любая вода$/, '').replace(/^Fishing Festival$/, '').replace(/^Jerry's Workshop$/, '');
      return {
        name: c.name, lvl: c.lvl ?? null, ok: c.lvl != null ? lvl >= c.lvl : null, where: where || null,
        kills: k, cap: c.cap || null, maxed: !!c.cap && k >= c.cap, mythic: /мифическ/.test(c.where), skin: head?.skin || null, icon: head?.item || null,
      };
    }).sort((a, b) => (a.lvl ?? 99) - (b.lvl ?? 99));
    const open = items.filter(x => x.ok);
    return {
      key: z, name: zones[z], icon: ZONE_ICO[z] || null, items,
      open: open.length, maxed: items.filter(x => x.maxed).length,
      event: ['spooky', 'festival', 'winter'].includes(z),
    };
  });
  return {
    kind: 'table', title: 'Sea Creatures и бестиарий', news: 'creatures',
    columns: ['Зона', 'Существо', 'Fishing', 'Где и когда', 'Убито / макс. бестиарий'],
    note: 'Уровни — по вики; «?» — требование пока нигде не описано. Убийства — из бестиария профиля.',
    rows: rowsFallback,
    view: { type: 'zones', lvl, zones: zoneList },
  };
}

// ---------- питомцы: по назначению + предметы питомцу ----------
// Питомцы по задаче: «ты ловишь X → возьми этого питомца и дай ему это». Один главный питомец на каждую задачу,
// остальные — запасные. Данные питомцев — из лестниц pets.js (fishing + trophy), здесь только раскладка по задачам.
const RN = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic'];
const RI = t => ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'].indexOf(t);
// path — путь по порядку (от простого к лучшему), side — питомцы «по ситуации» с пояснением.
const STAGE_RU = { 1: 'Старт', 2: 'Средний', 3: 'Эндгейм' };
export const PET_GOALS = [
  { key: 'sc', kit: true, title: 'Ловить Sea Creatures', when: 'обычная рыбалка: опыт Fishing, дроп и бестиарий', icon: 'PRISMARINE_SHARD',
    path: [['DOLPHIN', 4], ['AMMONITE', 4]], items: ['WASHED_UP_SOUVENIR', 'HEPHAESTUS_SOUVENIR', 'BURNT_TEXTS'] },
  { key: 'treasure', kit: true, title: 'Сокровища и Hotspot', when: 'Treasure Chance, сундуки с дна, существа Hotspot', icon: 'HOTSPOT_BAIT',
    path: [['HERMIT_CRAB', 3], ['HERMIT_CRAB', 5]], items: ['EDIBLE_SEAWEED'] },
  { key: 'trophy', kit: true, title: 'Trophy Fish на лаве', when: 'Crimson Isle: золотые и алмазные Trophy Fish', icon: 'MAGMA_CREAM',
    path: [['SPINOSAURUS', 4]], side: [['KUUDRA', 'если уже есть: тоже Trophy Chance'], ['SLUG', 'только когда ловишь Slugfish']], items: ['EDIBLE_SEAWEED'] },
  { key: 'kill', title: 'Быстрее добивать существ', when: 'Fishing Speed и урон, если существа долго умирают (Sea Creature Chance не даёт)', icon: 'IRON_SWORD',
    path: [['FLYING_FISH', 4], ['FLYING_FISH', 5]], items: [] },
  { key: 'xp', title: 'Быстро поднять Fishing', when: 'когда важен только опыт скилла', icon: 'EXP_BOTTLE', path: [['SQUID', 4]], items: [] },
  { key: 'glacite', title: 'Glacite Tunnels', when: 'рыбалка в шахтах Dwarven Mines', icon: 'ICE', path: [['PENGUIN', 4]], items: [] },
  { key: 'festival', event: true, title: 'Fishing Festival', when: 'первые 3 дня месяца при мэре Marina', icon: 'SHARK_FIN',
    path: [['MEGALODON', 4]], items: ['WASHED_UP_SOUVENIR'] },
  { key: 'jerry', event: true, title: "Jerry's Workshop", when: 'Late Winter и реальный декабрь', icon: 'SNOW_BLOCK', path: [['REINDEER', 4], ['BABY_YETI', 4]], items: [] },
  { key: 'spooky', event: true, title: 'Spooky Festival', when: 'Autumn 29–31', icon: 'JACK_O_LANTERN', path: [['BAT', 4]], items: [] },
  { key: 'seal', event: true, title: 'Year of the Seal', when: 'раз в несколько лет SkyBlock', icon: 'PRISMARINE_CRYSTALS', path: [['SEAL', 4]], items: [] },
];

export function petsBlock(ctx, sec, petItems, fishPets, ladders, opts = {}) {
  const GOALS = opts.goals || PET_GOALS;
  if (!sec) return sec;
  const owned = (ctx.m?.pets || []).filter(p => fishPets.includes(p.type) || ladders.some(r => r.type === p.type));
  const best = type => owned.filter(p => p.type === type).sort((a, b) => RI(b.tier) - RI(a.tier) || (b.level || 0) - (a.level || 0))[0] || null;
  const label = type => String(ctx.name(tx`${type};4`) || type).replace(/^\[Lvl \{LVL\}\] /, '');
  const ITEM = Object.fromEntries(petItems.map(i => [i.id, i]));
  const market = ctx.adv?.market !== false;
  const step = (type, tier) => {
    const row = ladders.find(r => r.type === type && r.tier === tier) || ladders.find(r => r.type === type);
    if (!row) return null;
    const own = best(type);
    const ot = own ? RI(own.tier) : -1;
    return {
      id: tx`${type};${tier}`, type, name: label(type), tier: RN[tier], stage: STAGE_RU[row.stage] || null,
      why: row.why, how: row.how, odds: row.odds || null, price: market && ot < tier ? ctx.price(tx`${type};${tier}`) || null : null,
      has: ot >= tier, own: own ? { tier: RN[ot], level: own.level || null } : null,
    };
  };
  const goals = GOALS.map(g => {
    const path = g.path.map(([t, r]) => step(t, r)).filter(Boolean);
    if (!path.length) return null;
    // Состояния ступеней: have — самая высокая из имеющихся, past — ниже неё (можно пропустить), next — следующая, ahead — дальше
    const h = path.map(x => x.has).lastIndexOf(true);
    path.forEach((x, i) => { x.state = i === h ? 'have' : i < h ? 'past' : i === h + 1 ? 'next' : 'ahead'; });
    const side = (g.side || []).map(([t, note]) => {
      const x = step(t, 4);
      return x && { ...x, note };
    }).filter(Boolean);
    const items = g.items.map(id => {
      const meta = ITEM[id];
      const on = owned.find(p => p.heldItem === id);
      return { id, name: ctx.name(id), what: meta?.what || (id === 'HEPHAESTUS_SOUVENIR' ? '+10 Sea Creature Chance' : ''),
        how: meta?.how || (id === 'HEPHAESTUS_SOUVENIR' ? '3 Washed-up Souvenir + Hephaestus Anvil' : ''),
        price: ctx.price(id) || null, on: on ? label(on.type) : null };
    });
    const pick = path[h] || side.find(x => x.own) || path[0];
    return { key: g.key, kit: !!g.kit, title: g.title, when: g.when, icon: g.icon, event: !!g.event,
      ready: h >= 0 || side.some(x => x.own), done: h === path.length - 1, pick, path, side, items };
  }).filter(Boolean);
  return { ...sec, title: 'Питомцы: кого взять под задачу',
    note: 'У каждой задачи свой путь питомцев: от простого к лучшему. Ниже текущего шаги можно пропустить.',
    view: {
      type: 'pets', goals,
      tip: opts.tip || 'Хватает 2–3 питомцев: один на Sea Creatures, второй на сокровища или Trophy Fish, остальные — под события. Меняй в Pets menu, а Autopet Rules в нём ставят нужного сами при входе на остров.',
    } };
}

// ---------- события ----------
export function eventsBlock(ctx, lvl, creatures, info) {
  const H = mobHeads(ctx.constants?.bestiary);
  const mobs = zone => creatures.filter(c => c.zone === zone).map(c => {
    const h = c.keys.map(x => H.get(x)).find(Boolean) || null;
    return { name: c.name, lvl: c.lvl, ok: c.lvl != null && lvl >= c.lvl, skin: h?.skin || null, icon: h?.item || null };
  });
  const st = w => (!w ? null : w.active ? { active: true, text: tx`идёт · закончится ${info.inHours(w.end - info.now)}` } : { active: false, text: tx`начнётся ${info.inHours(w.start - info.now)}` });
  return {
    kind: 'text', title: 'События', news: 'events', note: info.note, text: info.text,
    view: {
      type: 'events',
      items: [
        { key: 'spooky', name: 'Spooky Festival', when: 'Autumn 29–31', icon: 'JACK_O_LANTERN', status: st(info.spooky), mobs: mobs('spooky'),
          tip: 'Ловится в любой воде: весь фестиваль, за час до него и час после.', items: ['SPOOKY_BAIT', 'PHANTOM_HOOK'] },
        { key: 'winter', name: "Jerry's Workshop", when: 'Late Winter и реальный декабрь', icon: 'ICE', status: st(info.jerry), mobs: mobs('winter'),
          tip: 'Ice Bait и Frozen Bait работают только здесь.', items: ['ICE_BAIT', 'FROZEN_BAIT'] },
        { key: 'festival', name: 'Fishing Festival', when: 'первые 3 дня месяца, если мэр Marina', icon: 'SHARK_FIN', status: null, mobs: mobs('festival'),
          tip: 'Shark Bait: +20% к шансу акул.', items: ['SHARK_BAIT'] },
        { key: 'hotspot', name: 'Хотспоты', when: 'всегда', icon: 'HOTSPOT_BAIT', status: null, mobs: mobs('hotspot').concat(mobs('lava').filter(c => /Fried Chicken|Fireproof Witch|Volcanic Snail|Magma Pillar|Fiery Scuttler|Ragnarok/.test(c.name))),
          tip: 'Светящиеся места на воде и лаве: свои существа и бонусы.', items: ['HOTSPOT_BAIT', 'HOTSPOT_HOOK', 'HOTSPOT_SINKER'] },
      ],
    },
  };
}

// ---------- что продаётся: живые цены, тренд, объём ----------
export function marketBlock(ctx, drops, rows) {
  const list = drops.map(d => {
    const pi = ctx.priceInfo(d.id) || null;
    const price = ctx.price(d.id) || 0;
    const bz = pi?.bazaar;
    // Сколько штук уходит за сутки: Bazaar — продажи за неделю / 7, аукцион — продажи за сутки
    const perDay = bz ? Math.round((bz.sellWeek || 0) / 7) : pi?.sold?.count24h ?? null;
    const t = pi?.trend || null;
    return {
      id: d.id, name: ctx.name(d.id), from: d.from, note: d.note || null, price,
      market: bz ? 'Bazaar' : pi?.bin ? 'Auction House' : null,
      d1: t?.d1?.pct ?? null, d7: t?.d7?.pct ?? null, perDay,
      turnover: perDay != null && price ? perDay * price : null,
    };
  }).sort((a, b) => b.price - a.price);
  const pick = (arr, f) => arr.filter(x => f(x) != null && f(x) > 0).sort((a, b) => f(b) - f(a))[0] || null;
  const top = [
    { key: 'price', label: 'Дороже всего', item: pick(list, x => x.price) },
    { key: 'turnover', label: 'Лучше всего продаётся', item: pick(list, x => x.turnover), hint: 'больше всего монет за сутки на рынке' },
    { key: 'rise', label: 'Растёт в цене', item: pick(list, x => x.d1 ?? x.d7) },
  ].filter(x => x.item);
  return {
    kind: 'table', title: 'Заработок: что продаётся', news: 'market', columns: ['Предмет', 'С кого', 'Цена сейчас', 'Зачем'],
    note: 'Цены живые: Bazaar и самый дешёвый BIN на аукционе. Доход на рыбалке держится на редких дропах, поэтому сильно скачет.',
    rows,
    view: { type: 'market', items: list, top },
  };
}

// ---------- заработок: способы карточками ----------
const REQ_STATE = { '✅': 'ok', '❌': 'no', '⚠️': 'soft', '❔': 'unk' };
export function methodsBlock(ctx, methods, text, extra) {
  const items = methods.map(x => ({
    id: x.id, title: x.title, coinsPerHour: x.coinsPerHour || null, range: x.coinsPerHourRange || null, source: x.source, sourceText: x.sourceText,
    ready: !!x.ready, available: !!x.available,
    reqs: (x.reqText || []).map(r => { const m = /^(✅|❌|⚠️|❔)\s*(.*)$/u.exec(r); return m ? { state: REQ_STATE[m[1]], text: m[2] } : { state: 'unk', text: r }; }),
    missing: x.missing || [],
    luck: x.luckShare ?? null,
  })).sort((a, b) => (b.ready - a.ready) || (b.coinsPerHour || 0) - (a.coinsPerHour || 0));
  return { kind: 'text', title: 'Заработок: как', news: 'money', text, view: { type: 'methods', items, ways: extra } };
}

// ---------- коллекции: тир и что откроет следующий ----------
export function collectionsBlock(ctx, list, analyze, rows) {
  let entries = [];
  try {
    const a = analyze(ctx.m, { items: ctx.items || undefined });
    const by = new Map(a.entries.map(e => [e.id, e]));
    entries = list.map(([id, n]) => {
      const e = by.get(id);
      if (!e) return { id, name: n, icon: id.replace(':', '-'), amount: Number(ctx.m?.collections?.[id] || 0), tier: null, max: null };
      return { id, name: n, icon: e.icon, amount: e.seen ? e.amount : null, tier: e.tier, max: e.max, maxed: e.maxed,
        next: e.next ? { tier: e.next.tier, need: e.next.need, left: e.next.left, progress: e.next.progress, unlocks: e.next.unlocks.slice(0, 4).map(u => ({ text: u.ru, item: u.item || null })) } : null };
    });
  } catch { entries = list.map(([id, n]) => ({ id, name: n, icon: id.replace(':', '-'), amount: Number(ctx.m?.collections?.[id] || 0), tier: null, max: null })); }
  return { kind: 'table', title: 'Коллекции рыбалки', news: 'collections', columns: ['Коллекция', 'Собрано'], rows, view: { type: 'collections', items: entries } };
}

// ---------- Дроп Sea Creatures из справочника ----------
const AREA_ZONE = {
  WATER: 'water', PARK: 'water', CARROT: 'water', OASIS: 'water', WATER_HOTSPOT: 'hotspot', LAVA_HOTSPOT: 'lava', BACKWATER_BAYOU: 'bayou',
  MOONGLADE_MARSH: 'galatea', TORRHUS_CANYON: 'torrhus', LOTUS_ATOLL: 'atoll', LAVA_CRIMSON_ISLE: 'lava', PLHLEGBLAST: 'lava',
  WATER_CRYSTAL_HOLLOWS: 'hollows', GOBLIN_BURROWS: 'hollows', MAGMA_FIELDS: 'hollows', LAVA_PRECURSOR: 'hollows', ABANDONED_QUARRY: 'hollows', CHUMCAP: 'hollows',
  SPOOKY: 'spooky', SHARK: 'festival', WINTER_ISLAND: 'winter',
};
const pctText = c => (c >= 0.1 ? String(Math.round(c * 1000) / 10) : String(Number((c * 100).toPrecision(2)))).replace('.', ',') + '%';
/**
 * Редкий дроп Sea Creatures: существа и шансы из справочника (источники drop по мобу), по зонам гайда.
 * Обычный лут со 100% и краски с шансом меньше 0,01% в плитку не идут. need — требования Fishing из данных гайда (вики).
 */
const GEAR_KINDS = ['weapon', 'armor', 'tool', 'equipment', 'accessory', 'pet', 'pet_item', 'enchant_book', 'reforge_stone', 'fishing_rod_part', 'shard', 'cosmetic'];
const gearRank = c => (GEAR_KINDS.includes(c?.kind) ? 0 : 1);
export function seaDropsView(ctx, lvl, zones, creatures) {
  const cat = ctx.catalog;
  if (!cat?.nodes || !cat?.sources) return null;
  const drops = new Map();
  for (const s of Object.values(cat.sources)) if (s.kind === 'drop' && s.by) (drops.get(s.by) || drops.set(s.by, []).get(s.by)).push(s);
  const norm = x => String(x).toLowerCase().replace(/^the /, '').replace(/[^a-z]/g, '');
  const need = new Map(creatures.map(c => [norm(c.name), c.lvl]));
  const zoneKeys = Object.keys(zones);
  const guest = lvl == null;
  const list = Object.values(cat.nodes).filter(n => n.kind === 'sea_creature').map(n => {
    const zone = AREA_ZONE[n.fishing?.areas?.[0]] || 'water';
    const rare = (drops.get(n.id.replace(/^mob:/, '')) || []).filter(d => d.chance != null && d.chance < 1 && d.chance >= 0.0001 && cat.items[d.output] && d.output !== 'CARNIVAL_TICKET')
      .sort((a, b) => gearRank(cat.items[a.output]) - gearRank(cat.items[b.output]) || a.chance - b.chance);
    return { n, zone, rare, lvl: need.get(norm(n.name)) ?? null };
  }).filter(x => x.rare.length).sort((a, b) => zoneKeys.indexOf(a.zone) - zoneKeys.indexOf(b.zone) || (a.lvl ?? 99) - (b.lvl ?? 99) || a.n.name.localeCompare(b.n.name));
  if (!list.length) return null;
  let prev = null;
  const items = list.map(x => {
    const top = x.rare[0];
    const ok = !guest && x.lvl != null && lvl >= x.lvl;
    const t = {
      key: x.n.id, icon: top.output, open: top.output, name: x.n.name,
      sub: x.lvl != null ? tx`Fishing ${x.lvl}` : zones[x.zone],
      value: tx`${catName(cat, top.output)} · ${pctText(top.chance)}`,
      ...(guest || x.lvl == null ? {} : ok ? {} : { chip: { text: tx`нужен Fishing ${x.lvl}`, tone: 'bad' }, state: 'off' }),
      facts: x.rare.slice(1, 5).map(d => [catName(cat, d.output), pctText(d.chance)]),
      ...(x.n.fishingXp ? { hint: tx`${x.n.fishingXp} опыта Fishing за убийство` } : {}),
      ...(x.zone !== prev ? { group: zones[x.zone] } : {}),
    };
    prev = x.zone;
    return t;
  });
  return { type: 'tiles', size: 'sm', show: 9, items };
}
