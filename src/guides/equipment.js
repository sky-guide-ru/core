// Equipment (Necklace, Cloak, Belt, Gloves/Bracelet) по занятиям для гайдов: что надеть, как улучшить, на что сменить.
// Лестницы и требования сверены 28.11.2026 с официальной вики (hypixelskyblock.minecraft.wiki/w/Equipment),
// reforge-камни для Equipment — NEU constants/reforgestones.json, чары — вики (Green Thumb, Cayenne, Prosperity).
// Рецепт следующей вещи берётся из NEU (крафт или Forge), запасы — Sacks и все хранилища игрока.
import { itemAccess } from '../calc/item-access.js';
import { tx } from '../../i18n/msg.js';
import { fmtCoins } from '../advisor/lib/util.js';
import { extractRecipes } from '../market/util.js';
import { stockOf } from '../market/forge.js';
import { howToGet } from './gathering-util.js';
import { memberGardenLevel } from '../calc/garden-level.js';
import { EQUIPMENT_LADDERS } from '../catalog/gear.js';
import { getCatalog } from '../plan/catalog-link.js';

export const SLOTS = [
  { key: 'necklace', name: 'Necklace' },
  { key: 'cloak', name: 'Cloak' },
  { key: 'belt', name: 'Belt' },
  { key: 'gloves', name: 'Gloves / Bracelet' },
];

const RARITY = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];

/** Заголовок, пояснение и «можно ли смешивать» по занятиям — тексты гайда; ступени, требования, reforge и чары — факты справочника (catalog/gear.js, data/equipment-ladders.json). */
const EQUIP_TEXT = {
  mining: {
    title: "Equipment для Mining",
    note: "Путь слота: Mithril → Titanium (делается из Mithril) → Gemstone (новая вещь из гемов, для Crystal Hollows; Titanium и Gemstone куются только во время Mining Fiesta) → Pendant of Divan и Dwarven Handwarmers для Glacite. Titanium сильнее всего полным набором в Dwarven Mines.",
    mix: "Слоты можно собирать из разных наборов, но бонус набора (Titanium в Dwarven Mines, Gemstone в Crystal Hollows) работает только при всех 4 частях одного набора. Pendant of Divan и Dwarven Handwarmers набора не имеют: их ставят вместо любой части, когда бонус уже не нужен.",
  },
  farming: {
    title: "Equipment для Farming",
    note: "Peony и Blossom растут от выполненных заказов Visitors. Покупаются в SkyMart за Brass.",
    mix: "Peony и Blossom можно носить вперемешку: каждая часть даёт свою Farming Fortune, так что менять их можно по одной.",
  },
  pests: {
    title: "Equipment для Pests",
    note: "Второй набор в Wardrobe: надевать, когда ловишь Pests.",
    mix: "Для Pests лучше носить отдельный набор: его части дают Bonus Pest Chance, а не Farming Fortune.",
  },
  foraging: {
    title: "Equipment для Foraging",
    note: "На Equipment для Foraging ставятся ещё Boosters.",
    mix: "Части Mangrove, Torrhus, Honeycomb и Veilshroom можно смешивать: каждая даёт свою Foraging Fortune и Sweep, бонуса за полный набор нет.",
  },
  fishing: {
    title: "Equipment для Fishing",
    note: "Ichthyic и Finwave крафтятся из материалов Fishing Festival, Gillsplash — из Diamond Magmafish и Lava Shell.",
    mix: "Части разных наборов можно смешивать: каждая даёт свою Fishing Speed, поэтому менять на Gillsplash можно по одной.",
  },
  trophy: {
    title: "Equipment для Trophy Fish",
    note: "Fisherman-набор — за коллекции рыбы. Каждая часть даёт +1% Trophy Chance; по Fishing Speed он слабее Gillsplash, так что надевай его только для Trophy Fish.",
    mix: "Набора с бонусом нет: каждая часть Fisherman даёт свой +1% Trophy Chance, носить можно и часть.",
  },
  dragons: {
    title: "Equipment для The End и драконов",
    note: "На End Island вещи Ender дают ×2 статов, а Dragonfade Cloak — ×3. Драконов мечом бить тяжело: обычно бьют луком (Terminator) или магом (Hyperion). Dragonfuse Glove нужен только с Aspect of the Dragons.",
    mix: "Ender-набора с бонусом нет: каждая часть просто удваивает свои статы на End Island, поэтому их можно смешивать с чем угодно.",
  },
  kuudra: {
    title: "Equipment для Kuudra и Crimson Isle",
    note: "Molten падает из сундуков Kuudra и стоит дёшево. Магма-набор Crimson Hunter — из коллекций Crimson Isle.",
    mix: "Molten лучше носить всеми 4 частями: бонус набора растёт с числом частей. Части Crimson Hunter можно смешивать с Molten, пока Molten не собран.",
  },
  combat: {
    title: "Equipment для боя в открытом мире",
    note: "Основа — дешёвый Molten из Kuudra, дальше вещи за коллекции и уровни слееров. Vanquished-вещи Crimson Isle слабее Molten по базовым статам и растут только от убийств, поэтому в путь не входят.",
    mix: "Части разных наборов можно смешивать: у Molten бонус набора работает только в Kuudra, вне её каждая часть — просто свои статы.",
  },
  slayers: {
    title: "Equipment для слееров",
    note: "Лучшие вещи для урона — за уровни слееров: Shriveled Bracelet и The Primordial (Tarantula), Destruction и Annihilation Cloak (Inferno). Пока их нет, годятся Molten из Kuudra или данжевые вещи.",
    mix: "Части разных наборов можно смешивать: у Molten бонус набора работает только в Kuudra, а данжевые вещи вне данжей дают свои базовые статы.",
  },
  dungeons: {
    title: "Equipment для Dungeons",
    note: "Вещи лежат в сундуках награды этажей, а Bone Necklace крафтят. Starred-версию делают из обычной и 8 фрагментов босса: статов больше.",
    mix: "Вещи с разных этажей носятся вместе: у каждой свой бонус, наборов нет.",
  },
};

// Порядок ключей как в гайде: title, mix?, note?, затем данные
export const EQUIP = Object.fromEntries(Object.entries(EQUIPMENT_LADDERS).map(([k, d]) => [k, { ...EQUIP_TEXT[k], ...d }]));

// ---------- что есть у игрока ----------

/** Все экземпляры предмета у игрока: хранилища, Wardrobe (Equipment), надетое, рюкзаки. Надетое — первым. */
export function itemsOf(ctx, id) {
  const out = [];
  const inv = ctx.m?.inv || {};
  for (const it of inv.equipment || []) if (it?.id === id) out.push({ ...it, where: 'Надето' });
  for (const it of ctx.owned?.get?.(id) || []) if (it.where !== 'Экипировка') out.push(it);
  for (const k of ['wardrobeEquipment', 'backpackItems', 'sacksBag']) for (const it of inv[k] || []) if (it?.id === id) out.push({ ...it, where: k === 'wardrobeEquipment' ? 'Wardrobe' : 'Backpack' });
  return out;
}

const skillLvl = (m, k) => Number(m?.skills?.[k]?.level ?? m?.skills?.[k] ?? 0) || 0;
function gardenLvl(ctx) {
  return memberGardenLevel(ctx.m, ctx.constants?.garden?.garden_exp);
}

/** Требование ступени: { ok, text } — text вида «HotM 10» и «у тебя 8», если не хватает. */
export function reqCheck(ctx, req) {
  if (!req) return { ok: true, text: '', parts: [] };
  const m = ctx.m || {};
  const parts = [];
  let ok = true;
  const need = (label, have, lvl) => {
    if (have == null) { ok = false; parts.push(label); return; }
    if (have < lvl) { ok = false; parts.push(tx`${label} (у тебя ${have})`); } else parts.push(label);
  };
  if (req.hotm) need(tx`HotM ${req.hotm}`, Number(m.mining?.hotm?.level ?? 0), req.hotm);
  if (req.garden) need(tx`Garden ${req.garden}`, gardenLvl(ctx), req.garden);
  if (req.skill) need(tx`${req.skill[0].toUpperCase()}${req.skill.slice(1)} ${req.lvl}`, skillLvl(m, req.skill), req.lvl);
  if (req.slayer) need(tx`${SLAYER_NAME[req.slayer] || req.slayer} Slayer ${req.lvl}`, Number(m.slayers?.[req.slayer]?.level ?? 0), req.lvl);
  if (req.floor) {
    const done = Number(m.dungeons?.floors?.[String(req.floor)] ?? 0) > 0;
    if (!done) ok = false;
    parts.push(done ? tx`пройден Floor ${req.floor}` : tx`пройти Floor ${req.floor}`);
  }
  return { ok, text: parts.join(', '), parts };
}
const SLAYER_NAME = { zombie: 'Zombie', spider: 'Spider', wolf: 'Wolf', enderman: 'Enderman', blaze: 'Blaze', vampire: 'Vampire' };

// ---------- рецепт ----------

/**
 * Что собрать на вещь: рецепт крафта или Forge из NEU, сколько каждого материала уже есть.
 * @returns {{ type: 'craft'|'forge', hours: number, inputs: Array<{ id, name, need, have }> }|null}
 */
export function recipeOf(ctx, id, stock) {
  const it = ctx.items?.get?.(id);
  if (!it) return null;
  const rs = extractRecipes(it);
  const r = rs.find(x => x.type === 'forge') || rs.find(x => x.type === 'craft');
  if (!r) return null;
  const inputs = Object.entries(r.inputs).map(([iid, n]) => ({
    id: iid, need: n, name: iid === 'SKYBLOCK_COIN' ? 'Coins' : ctx.name(iid),
    have: iid === 'SKYBLOCK_COIN' ? Number(ctx.m?.purse || 0) : Math.min(n, stock.get(iid) || 0),
  }));
  return { type: r.type, hours: r.type === 'forge' ? Math.round((r.duration || 0) / 360) / 10 : 0, inputs };
}

// ---------- разбор слота ----------

const romanEnch = n => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][n] || String(n);

/**
 * Что улучшить у вещи, которая уже есть: reforge под занятие, Recombobulator, чары, Starred.
 * @returns {string[]}
 */
function upgradesFor(ctx, def, inst, market) {
  if (!inst) return [];
  const out = [];
  const rf = def.reforge;
  if (rf && String(inst.reforge || '').toLowerCase() !== rf.name.toLowerCase()) {
    const p = market ? ctx.price(rf.stone) : 0;
    out.push({ kind: 'reforge', label: tx`Reforge ${rf.name}`, item: rf.stone, price: p || null,
      text: tx`${inst.reforge ? tx`Вместо ${cap(inst.reforge)}: ` : ''}${rf.why}. Камень ${ctx.name(rf.stone)}, ставится у Anvil или The Hex.` });
  }
  const ri = RARITY.indexOf(String(inst.rarity || '').toUpperCase());
  // Recombobulator — после верного reforge: иначе редкость поднимает статы не того reforge
  if (!out.length && !inst.recomb && ri >= 0 && ri < 5) {
    const p = market ? ctx.price('RECOMBOBULATOR_3000') : 0;
    out.push({ kind: 'recomb', label: 'Recombobulator 3000', item: 'RECOMBOBULATOR_3000', price: p || null, text: 'Редкость на ступень выше: reforge даёт больше статов.' });
  }
  const en = def.enchant;
  if (en) {
    const lvl = Number(inst.enchants?.[en.key] || 0);
    if (lvl < 5) out.push({ kind: 'enchant', label: tx`${en.name} ${lvl ? tx`${romanEnch(lvl)} → V` : 'V'}`, item: null, price: null, text: dot(tx`${en.why}. ${en.how}`) });
  }
  return out;
}
/** Имя вещи; у Starred-версии имя то же, что у обычной — помечаем. */
export const nm = (ctx, id) => (id.startsWith('STARRED_') ? tx`${ctx.name(id).replace(/^⚚\s*/, '')} (Starred)` : ctx.name(id));
const dot = t => String(t).replace(/\.?$/, '.');
const cap = s => String(s).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

/**
 * Разбор одного занятия: по каждому слоту — что есть, что улучшить, что следующее и как его сделать.
 * @param {string} key  ключ EQUIP
 * @param {{ boss?: string }} opts
 */
/** Роль по классу Dungeons из профиля: Mage → mage, Tank/Healer → surv, остальные → dmg (если у занятия есть роли). */
export function defaultRole(ctx, key) {
  const roles = EQUIP[key]?.roles;
  if (!roles) return null;
  const cls = String(ctx.m?.dungeons?.selectedClass || '').toLowerCase();
  const want = cls === 'mage' ? 'mage' : cls === 'tank' || cls === 'healer' ? 'surv' : 'dmg';
  return roles[want] ? want : Object.keys(roles)[0];
}

function resolveDef(key, role) {
  const base = EQUIP[key];
  if (!base?.roles) return base;
  const r = base.roles[role] || base.roles[defaultRole({}, key)];
  return { ...base, reforge: r.reforge || base.reforge, slots: r.slots || base.slots, roleNote: r.why };
}

export function equipPlan(ctx, key, opts = {}) {
  const def = resolveDef(key, opts.role || defaultRole(ctx, key));
  if (!def) return null;
  const src = ctx.adv || ctx;
  const market = src.market !== false;
  const liquid = Number(src.liquid || 0);
  const stock = stockOf(ctx.m, ctx.owned);
  const slots = SLOTS.map(s => {
    const ladder = (def.slots[s.key] || []).filter(st => !st.boss || st.boss === opts.boss);
    const rows = ladder.map((st, i) => {
      const inst = itemsOf(ctx, st.id);
      const available = inst.find(it => itemAccess(it, ctx.m, ctx).ok);
      const access = itemAccess(available || inst[0] || { id: st.id }, ctx.m, ctx), declared = reqCheck(ctx, st.req);
      // Надетую вещь игра уже пропустила: неподтверждённое (ok == null) требование её не блокирует
      const worn = inst.some(x => x.where === 'Надето');
      const blocked = access.missing.filter(r => !(worn && r.ok == null));
      const extra = blocked.map(r => r.text).filter(t => !declared.parts.some(p => p === t || p.startsWith(`${t} `)));
      const req = { ok: declared.ok && !blocked.length, text: [...new Set([...declared.parts, ...extra].filter(Boolean))].join(', ') };
      return { ...st, i, inst: available || inst[0] || null, has: inst.length > 0, worn, req };
    });
    const bestI = rows.reduce((mx, r) => (r.has && r.req.ok ? r.i : mx), -1);
    let best = bestI >= 0 ? rows[bestI] : null;
    // Лучшая вещь пути лежит в рюкзаке или Wardrobe, а в слоте надето другое: «сейчас» — то, что реально надето,
    // а лежащая вещь — следующий шаг («надень»), иначе слот выглядит так, будто она уже на игроке
    let owned = null;
    if (best && !best.worn) {
      const on = rows.find(r => r.worn && r.i < best.i);
      if (on) { owned = best; best = on; }
    }
    // Следующая ступень: самая сильная из тех, что уже можно надеть и по карману (пустой слот у Fishing 36 —
    // сразу Thunderbolt, а не Angler); если такой нет — ближайшая выше, к ней и копить
    const cost = r => (market ? ctx.price(r.id) : 0);
    const above = rows.slice(bestI + 1).filter(r => !r.event && !r.alt);
    const ready = above.filter(r => r.req.ok && (!cost(r) || cost(r) <= liquid * 0.3));
    const next = owned || ready[ready.length - 1] || above[0] || null;
    let recipe = null, price = 0, craftCost = null;
    if (next && !owned) {
      price = cost(next);
      recipe = recipeOf(ctx, next.id, stock);
      // Нет лотов на аукционе (Pendant of Divan и др.): цена — недостающие материалы рецепта; неизвестна — не советуем шагом
      if (market && !price && recipe) {
        const parts = recipe.inputs.map(x => (x.id === 'SKYBLOCK_COIN' ? x.need : (x.need - x.have) && ctx.price(x.id) * (x.need - x.have)));
        craftCost = parts.reduce((a, b) => a + (b || 0), 0);
        if (recipe.inputs.some(x => x.id !== 'SKYBLOCK_COIN' && x.need > x.have && !ctx.price(x.id))) craftCost = null;
      }
    }
    // Рецепт уже показан списком — общий «где взять» нужен только вещам без рецепта
    const how = owned ? tx`уже есть: ${owned.inst?.where || 'в хранилище'}` : next ? (next.how || (recipe ? '' : howToGet(ctx, next.id).ways[0] || '')) : '';
    const upgrades = best ? upgradesFor(ctx, def, best.inst, market) : [];
    // Свои улучшения ступени (Divan's Powder Coating на Pendant of Divan), если ещё не нанесены
    for (const u of best?.ups || []) {
      if ((best.inst?.upgrades || []).some(x => x.id === u.id)) continue;
      upgrades.push({ kind: 'part', label: u.label, item: u.id, price: (market && ctx.price(u.id)) || null, text: u.text });
    }
    const unknown = market && next && !price && craftCost == null && !!recipe;
    const spend = price || craftCost || 0;
    return { ...s, rows, best, next, price, craftCost, recipe, how, upgrades, affordable: !!next && next.req.ok && !unknown && (!spend || spend <= liquid * 0.3) };
  });
  return { key, def, slots, market, liquid };
}

// ---------- вывод в гайд ----------

// Из чего делается ступень пути: из прошлой вещи слота (Titanium из Mithril) или заново (Gemstone из гемов)
function madeOf(ctx, row, rows) {
  const r = recipeOf(ctx, row.id, new Map());
  if (!r) { const w = row.how || howToGet(ctx, row.id).ways[0]; return w ? { made: w } : {}; }
  const prev = rows.find(p => p.i < row.i && r.inputs.some(x => x.id === p.id));
  const parts = [...r.inputs].sort((a, b) => (b.id === prev?.id) - (a.id === prev?.id)).map(x => (x.id === 'SKYBLOCK_COIN' ? fmtCoins(x.need) : `${x.need}× ${x.name}`)).join(' + ');
  const where = r.type === 'forge' ? tx`The Forge${r.hours ? tx`, ${r.hours} ч` : ''}` : 'крафт';
  const only = /Mining Fiesta/.test(row.how || '') ? ', только во время Mining Fiesta' : '';
  return { made: tx`${where}${only}: ${parts}`, from: prev ? nm(ctx, prev.id) : null, fresh: !prev && row.i > 0 };
}

const SLOT_TAG = {
  best: { text: 'лучшее', tone: 'good' },
  swap: { text: 'сменить', tone: 'warn' },
  wear: { text: 'надеть', tone: 'warn' },
  later: { text: 'позже', tone: 'muted' },
  none: { text: 'не нужен', tone: 'muted' },
  alt: { text: 'по желанию', tone: 'muted' },
};

/** Секция гайда (kind 'equip'): 4 слота — что надето, что улучшить, на что сменить и что для этого собрать.
 * У боевых занятий — по набору слотов на каждую роль (byRole) и роль по умолчанию из класса. */
export function equipSection(ctx, key, opts = {}) {
  const roles = EQUIP[key]?.roles;
  if (!roles || opts.role) return equipSectionOne(ctx, key, opts);
  const role = defaultRole(ctx, key);
  const byRole = {};
  for (const r of Object.keys(roles)) {
    const one = equipSectionOne(ctx, key, { ...opts, role: r });
    byRole[r] = { slots: one.slots, why: roles[r].why };
  }
  const main = equipSectionOne(ctx, key, { ...opts, role });
  return { ...main, role, roles: Object.entries(roles).map(([k, v]) => ({ key: k, label: v.label, why: v.why })), byRole };
}

function equipSectionOne(ctx, key, opts = {}) {
  const P = equipPlan(ctx, key, opts);
  if (!P) return null;
  const slots = P.slots.map(s => {
    // Слот занят вещью соседнего пути (keepFrom: Backwater/Finwave для Trophy Fish) — показываем её, а замену — «по желанию»
    const keepLadder = !s.best && P.def.keepFrom ? EQUIP[P.def.keepFrom]?.slots?.[s.key] || [] : [];
    const keep = [...keepLadder].reverse().map(st => ({ st, inst: reqCheck(ctx, st.req).ok ? itemsOf(ctx, st.id).find(it => itemAccess(it, ctx.m, ctx).ok) : null })).find(x => x.inst) || null;
    const state = !s.rows.length ? 'none' : !s.next ? 'best' : !s.next.req.ok ? 'later' : s.best || keep ? 'swap' : 'wear';
    const r = s.recipe;
    return {
      key: s.key, name: s.name, tag: keep && state === 'swap' ? SLOT_TAG.alt : SLOT_TAG[state], state,
      now: s.best ? { id: s.best.id, name: nm(ctx, s.best.id), worn: s.best.worn, why: s.best.why, where: s.best.inst?.where || null }
        : keep ? { id: keep.st.id, name: nm(ctx, keep.st.id), worn: keep.inst.where === 'Надето', why: keep.st.why, where: keep.inst.where || null } : null,
      next: s.next ? {
        id: s.next.id, name: nm(ctx, s.next.id), why: s.next.why, req: s.next.req.text || null, reqOk: s.next.req.ok,
        how: s.how || null, price: P.market ? s.price || null : null, craftCost: P.market ? s.craftCost || null : null,
      } : null,
      upgrades: s.upgrades,
      recipe: r ? {
        title: tx`Что собрать на ${nm(ctx, s.next.id)}`,
        where: r.type === 'forge' ? tx`The Forge${r.hours ? tx` · ${r.hours} ч` : ''}` : 'Крафт',
        inputs: r.inputs.map(x => {
          const out = { id: x.id, name: x.name, need: x.need, have: x.have };
          if (x.id !== 'SKYBLOCK_COIN' && x.have < x.need) {
            const p = P.market ? ctx.price(x.id) : 0;
            if (p) out.cost = p * (x.need - x.have);
            else if (!P.market) { const w = howToGet(ctx, x.id).ways[0]; if (w) out.how = w; }
          }
          return out;
        }),
      } : null,
      ladder: s.rows.filter(x => (!x.event && !x.alt) || x.has).map(x => ({
        id: x.id, name: nm(ctx, x.id), state: s.best?.id === x.id ? 'have' : s.next?.id === x.id ? 'next' : x.i < (s.best?.i ?? -1) ? 'past' : 'ahead',
        why: x.why, req: x.req.text || null, reqOk: x.req.ok, zone: x.zone || null, ...madeOf(ctx, x, s.rows),
      })),
    };
  });
  const note = [P.market ? '' : 'Без рынка: только то, что можно скрафтить, выбить или купить у NPC.'].filter(Boolean).join(' ');
  return {
    kind: 'equip', title: opts.title || P.def.title, news: 'equipment',
    intro: 'Equipment — 4 слота рядом с бронёй: Necklace, Cloak, Belt и Gloves/Bracelet. Каждый даёт статы, как часть брони.',
    mix: P.def.mix || null, note: [opts.note || P.def.note, note].filter(Boolean).join(' ') || null, slots,
  };
}

/** Шаг «Что делать»: самая дешёвая доступная смена Equipment для занятия (или null); своя вещь из Wardrobe — раньше покупок. Где набор на все
 * роли один (Dungeons), сначала вещь с главными статами роли: берсерку и лучнику Adaptive Belt, а не Balloon Snake, которая дешевле, но урона
 * не даёт. Временная вещь — после тех, что останутся: танку и лекарю Balloon Snake только до Bone Necklace (вики, Tank и Healer Guide) */
export function equipNextStep(ctx, key, priority = 40, opts = {}) {
  const role = opts.role || defaultRole(ctx, key);
  const P = equipPlan(ctx, key, { ...opts, role });
  if (!P) return null;
  const T = role ? tx`${P.def.title} · ${EQUIP[key].roles[role].label}` : P.def.title;
  // Без цены (Forge, NPC за Brass) — после вещей с известной ценой: их стоимость не видна
  const key2 = s => (P.market && !s.next.has ? s.price || s.craftCost || Infinity : 0);
  const main = (role && EQUIP[key].roles[role].stats) || [], gain = id => main.reduce((sum, k) => sum + (getCatalog()?.items?.[id]?.stats?.[k] || 0), 0);
  const offRole = s => (main.length && !gain(s.next.id) ? 1 : 0);
  // вещь сильнее, которую игрок уже может надеть: не хватает только денег
  const better = s => (main.length && P.market ? s.rows.find(r => r.i > s.next.i && !r.event && !r.alt && r.req.ok && gain(r.id) > gain(s.next.id)) : null);
  // Слот уже занят вещью соседнего пути (Backwater/Finwave/Magma Lord для Trophy Fish) — менять её ради +1% не советуем
  const keep = P.def.keepFrom && EQUIP[P.def.keepFrom]?.slots;
  const busy = s => !s.best && !!keep && (keep[s.key] || []).some(st => itemsOf(ctx, st.id).length);
  const cand = P.slots.filter(s => s.affordable && !busy(s)).sort((a, b) => offRole(a) - offRole(b) || Number(!!better(a)) - Number(!!better(b)) || key2(a) - key2(b));
  const s = cand[0];
  if (s) {
    const name = nm(ctx, s.next.id);
    const cost = P.market && s.price ? dot(tx` На аукционе от ${fmtCoins(s.price)}`) : '';
    const then = better(s), price = then ? ctx.price(then.id) : 0;
    const till = then ? tx` Это на время: дальше ${nm(ctx, then.id)}${price ? ` (~${fmtCoins(price)})` : ''}.` : '';
    return {
      title: s.best ? tx`${T}: смени ${nm(ctx, s.best.id)} на ${name}` : tx`${T}: надень ${name}`,
      why: tx`${s.name}: ${s.next.why}.${s.how ? tx` Где взять: ${s.how}.` : ''}${cost}${till}`,
      priority, item: s.next.id,
    };
  }
  const up = P.slots.find(x => x.upgrades.length);
  if (up) return { title: tx`${T}: улучши ${nm(ctx, up.best.id)}`, why: tx`${up.upgrades[0].label}: ${up.upgrades[0].text}`, priority: priority - 10, item: up.best.id };
  return null;
}
