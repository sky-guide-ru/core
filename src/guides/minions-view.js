// Гайд Minions по «Шаблону гайда v1»: блоки на данных справочника.
// Из справочника: все типы миньонов и их тиры, коллекция рецепта (узлы collection_tier), источник Tier XII
// (sources вида npc_shop и камни Upgrade Stone), улучшения, топливо, отгрузка и сундуки (карточки с пометкой
// «Minion Upgrade» / «Minion Fuel» / «Minion Shipping» / «Minion Storage», эффект — текстом игры), цены.
// Своё: уникальные крафты и слоты (calc — minions/index.js), замки коллекций, доход своих тиров.
// По вики (сверено 05.12.2026, hypixelskyblock.minecraft.wiki/w/Minions): SkyBlock XP за тир и прочие
// ускорения (кристаллы, питомцы, Beacon, мэры).
import { tx } from '../../i18n/msg.js';
import { card, nameOf } from './catalog-kit.js';
import { fmt, short, plural, hasItem, bestPet } from './gathering-util.js';
import { roman, SLOT_STEPS, COMMUNITY_SLOTS_MAX } from '../minions/index.js';

const SKILLS = ['farming', 'mining', 'combat', 'foraging', 'fishing', 'other'];
const SKILL_TITLE = { farming: 'Farming', mining: 'Mining', combat: 'Combat', foraging: 'Foraging', fishing: 'Fishing', other: 'Особые' };
const bar = (a, b) => (b ? Math.max(0, Math.min(1, a / b)) : 0);
const gen = (type, tier) => `${type}_GENERATOR_${tier}`;
const npcName = (cat, id) => String(cat?.nodes?.[`npc:${id}`]?.title || id).replace(/\s*\(NPC\)$/, '');

/** SkyBlock XP за первый крафт тира (вики, 05.12.2026) */
export const TIER_SBXP = [0, 1, 1, 1, 1, 1, 1, 2, 3, 4, 6, 12, 24];

/** Прочие ускорения миньонов (вики, 05.12.2026): складываются с топливом и улучшениями */
export const SPEED_EXTRA = [
  { key: 'infusion', item: 'MITHRIL_INFUSION', value: '+10%', text: 'Навсегда, вынуть нельзя: остаётся в миньоне.' },
  { key: 'freewill', item: 'FREE_WILL', value: '+10%', text: 'Миньон либо остаётся верным, либо уходит и присылает Postcard. Шанс 50% на Tier I и +4% за тир.' },
  { key: 'postcard', item: 'POSTCARD', value: '+5%', text: 'Всем миньонам острова, пока стоит на острове.' },
  { key: 'beacon', item: 'BEACON_5', value: '+10%', text: 'Beacon I–V даёт от 2% до 10% всем миньонам, пока заправлен Power Crystal. Scorched Power Crystal добавляет 1%.' },
  { key: 'farm', item: 'FARM_CRYSTAL', value: '+10%', text: 'Миньонам Farming рядом с кристаллом.' },
  { key: 'wood', item: 'WOODCUTTING_CRYSTAL', value: '+10%', text: 'Миньонам Foraging рядом с кристаллом.' },
  { key: 'mith', item: 'MITHRIL_CRYSTAL', value: '+10%', text: 'Миньонам Mining рядом с кристаллом.' },
  { key: 'winter', item: 'WINTER_CRYSTAL', name: 'Winter Crystal', value: '+5%', text: 'Snow Minion и Ice Minion.' },
  { key: 'corn', item: 'CORNUCOPIA_CRYSTAL', value: '+10%', text: 'Миньонам Farming и ещё +1% за каждый разный вид миньона Farming на острове.' },
  { key: 'ocelot', pet: 'OCELOT', value: '+30%', text: 'Миньонам Foraging, пока питомец активен на острове.' },
  { key: 'rabbit', pet: 'RABBIT', value: '+30%', text: 'Только Legendary: миньонам Farming.' },
  { key: 'spider', pet: 'SPIDER', value: '+30%', text: 'С Legendary: Spider, Cave Spider и Tarantula Minion.' },
  { key: 'magma', pet: 'MAGMA_CUBE', value: 'до +30%', text: 'Slime и Magma Cube Minion.' },
  { key: 'pigman', pet: 'PIGMAN', value: 'до +30%', text: 'Pig Minion.' },
  { key: 'snail', pet: 'SNAIL', value: 'до +30%', text: 'Red Sand Minion.' },
  { key: 'cole', value: '+25%', name: 'Cole: Prospection', text: 'Миньонам Mining, пока Cole мэр.' },
  { key: 'derpy', value: '×2 дроп', name: 'Derpy: TURBO MINIONS!!!', text: 'Всем миньонам, пока Derpy мэр.' },
];

/** Коллекции справочника по названию тира: «Wheat I» → { item, tier, amount, category } */
function collIndex(cat) {
  const map = new Map();
  for (const n of Object.values(cat?.nodes || {})) if (n.kind === 'collection_tier' && n.title) map.set(n.title.toLowerCase(), n);
  return map;
}

/**
 * Типы миньонов справочника: макс. тир, скилл и требование рецепта (коллекция — по узлу, иначе текстом игры),
 * способ получить Tier XII.
 */
export function minionIndex(cat) {
  if (!cat?.items) return [];
  const colls = collIndex(cat);
  const by = new Map();
  for (const it of Object.values(cat.items)) {
    if (it.kind !== 'minion' || !it.minion?.type) continue;
    const t = by.get(it.minion.type) || { type: it.minion.type, max: 0 };
    t.max = Math.max(t.max, it.minion.tier);
    by.set(t.type, t);
  }
  const out = [];
  for (const t of by.values()) {
    const first = card(cat, gen(t.type, 1));
    const reqText = String(first?.craftReqText || '').replace(/^Requires:\s*/, '').trim();
    const coll = reqText ? colls.get(reqText.toLowerCase()) : null;
    const slayer = /Slayer/.test(reqText) || ['REVENANT', 'TARANTULA', 'VOIDLING', 'INFERNO', 'VAMPIRE'].includes(t.type);
    const skill = coll && SKILLS.includes(coll.category) ? coll.category : slayer ? 'combat' : 'other';
    // Tier XII: покупка у NPC или крафт из Upgrade Stone, который продаёт NPC
    let top = null;
    const last = card(cat, gen(t.type, t.max));
    for (const sid of last?.sources || []) {
      const s = cat.sources?.[sid];
      if (!s || t.max < 12) continue;
      if (s.kind === 'npc_shop') {
        // Один и тот же миньон могут продавать два NPC (Hilda и Marthos): тогда оба в названии группы
        if (top?.npcs) { if (!top.npcs.includes(s.by)) top.npcs.push(s.by); continue; }
        top = { npc: s.by, npcs: [s.by], coins: s.coins || 0, inputs: (s.inputs || []).filter(i => !/_GENERATOR_\d+$/.test(i.id)) };
        continue;
      }
      if (top) break;
      const stone = (s.inputs || []).find(i => /^GENERATOR_UPGRADE_STONE_/.test(i.id));
      if (s.kind === 'craft' && stone) {
        const ss = (card(cat, stone.id)?.sources || []).map(x => cat.sources?.[x]).find(x => x?.kind === 'npc_shop');
        top = { npc: ss?.by || null, stone: stone.id, coins: ss?.coins || 0, inputs: ss?.inputs || [] };
        break;
      }
      if (s.kind === 'craft') { top = { craft: true, inputs: (s.inputs || []).filter(i => !/_GENERATOR_\d+$/.test(i.id)) }; break; }
    }
    out.push({ ...t, name: nameOf(cat, gen(t.type, 1)).replace(/\s+I$/, ''), skill, reqText, coll: coll ? { item: coll.item, tier: coll.tier, amount: coll.amount } : null, top });
  }
  return out.sort((a, b) => SKILLS.indexOf(a.skill) - SKILLS.indexOf(b.skill) || a.name.localeCompare(b.name));
}

/** Тир коллекции игрока: в коопе коллекция общая, поэтому смотрим открытые тиры, а не свой вклад */
export function collTier(m, item) {
  const tiers = (m?.unlockedCollTiers || []).filter(t => t.startsWith(`${item}_`)).map(t => Number(t.slice(item.length + 1))).filter(Number.isFinite);
  const known = (m?.unlockedCollTiers || []).length || Object.keys(m?.collections || {}).length;
  if (!known) return null;
  return { tier: Math.max(0, ...tiers), amount: Math.max(Number(m?.collections?.[item] || 0), Number(m?.coop?.collections?.[item] || 0)) };
}

/** «В цифрах»: слоты, уникальные крафты, слоты у Elizabeth, типы на максимуме */
export function minionStatsView(ctx, a) {
  const max = SLOT_STEPS[SLOT_STEPS.length - 1][1] + COMMUNITY_SLOTS_MAX;
  return {
    type: 'stats', label: tx`Слоты миньонов`,
    level: { value: a.totalSlots, max, progress: bar(a.totalSlots, max), hint: a.nextAt != null ? tx`до следующего слота ${a.left} ${plural(a.left, 'новый крафт', 'новых крафта', 'новых крафтов')}` : tx`все слоты за крафты открыты` },
    facts: [], rods: [],
    tiles: [
      { key: 'unique', icon: 'COBBLESTONE_GENERATOR_1', label: tx`Уникальных крафтов`, text: tx`${fmt(a.unique)} из ${fmt(a.totalPossible)}`, sub: a.coop ? tx`считаются крафты всего коопа` : tx`каждый тир каждого миньона один раз` },
      { key: 'craft', icon: 'WORKBENCH', label: tx`Слотов за крафты`, text: tx`${a.slots} из ${SLOT_STEPS[SLOT_STEPS.length - 1][1]}`, sub: a.nextAt != null ? tx`следующий на ${fmt(a.nextAt)} крафтах` : tx`максимум` },
      { key: 'community', icon: 'EMERALD', label: 'Elizabeth', text: tx`${a.community} из ${a.communityMax}`, sub: tx`слоты из Community Shop, общие на кооп` },
      { key: 'maxed', icon: 'DIAMOND', label: tx`Типов на максимуме`, text: tx`${a.maxed} из ${a.types.length}`, sub: a.notStarted.length ? tx`не начато: ${a.notStarted.length}` : tx`начаты все типы` },
    ],
  };
}

/** Лестница слотов плитками: сколько крафтов даёт какой по счёту слот */
export function ladderView(a) {
  return {
    type: 'tiles', size: 'sm', show: 12,
    items: a.ladder.filter(s => s.need > 0).map(s => {
      const next = !s.done && s.need === a.nextAt;
      return {
        key: `s${s.slots}`, name: tx`${s.slots} ${plural(s.slots, 'слот', 'слота', 'слотов')}`, value: tx`${fmt(s.need)} крафтов`,
        ...(s.done ? { state: 'done' } : next ? { state: 'next', chip: { text: tx`ещё ${a.left}`, tone: 'warn' } } : {}),
      };
    }),
  };
}

/** Самые дешёвые новые крафты: тир, ингредиенты, цена; плитка открывает карточку миньона */
export function cheapestView(ctx, a, { limit = 12 } = {}) {
  if (!a.cheapest.length) return null;
  const plan = new Set(a.toNext.map(c => `${c.type}:${c.tier}`));
  return {
    type: 'tiles', size: 'sm',
    head: [
      ...(a.nextAt != null ? [{ label: tx`До слота`, value: tx`${a.left} ${plural(a.left, 'крафт', 'крафта', 'крафтов')}` }] : []),
      ...(a.toNextCost != null && a.left > 0 ? [{ label: tx`Добрать дешевле всего`, value: tx`~${short(a.toNextCost)}`, tone: 'good' }] : []),
    ],
    items: a.cheapest.slice(0, Math.max(limit, Math.min(a.left || 0, 24))).map(c => ({
      key: `${c.type}:${c.tier}`, icon: gen(c.type, c.tier), open: gen(c.type, c.tier), name: tx`${c.name} ${roman(c.tier)}`,
      value: tx`~${short(c.cost)}`, sub: c.parts.map(p => tx`${fmt(p.n)}× ${p.name}`).join(', '),
      ...(c.isNew ? { chip: { text: tx`новый тип`, tone: 'good' } } : c.gap ? { chip: { text: tx`пропущенный тир`, tone: 'warn' } } : {}),
      ...(plan.has(`${c.type}:${c.tier}`) ? { state: 'next' } : {}),
    })),
  };
}

/** Все типы миньонов по скиллам: свой тир, коллекция рецепта и замок, скорость, доход в сутки */
export function typesView(ctx, list, a, { guest = false } = {}) {
  if (!list.length) return null;
  const mine = new Map(a.types.map(t => [t.type, t]));
  const items = [];
  let prev = null;
  for (const t of list) {
    const own = mine.get(t.type);
    const top = own?.top || 0;
    const have = t.coll && !guest ? collTier(ctx.m, t.coll.item) : null;
    const locked = !top && t.coll && have && have.tier < t.coll.tier;
    const facts = [];
    if (t.reqText) facts.push([tx`Рецепт`, locked ? tx`${t.reqText}: ${fmt(have.amount)} из ${fmt(t.coll.amount)}` : t.reqText]);
    if (own?.speed) facts.push([tx`Действие`, tx`раз в ${String(own.speed).replace('.', ',')} с`]);
    if (own?.perDay) facts.push([tx`В сутки`, tx`~${short(own.perDay)}`]);
    if (own?.missing?.length) facts.push([tx`Пропущены тиры`, own.missing.map(roman).join(', ')]);
    items.push({
      key: t.type, icon: gen(t.type, Math.max(1, top)), open: gen(t.type, Math.max(1, top)), name: t.name,
      ...(t.skill !== prev ? { group: SKILL_TITLE[t.skill] } : {}),
      value: guest ? tx`до ${roman(t.max)}` : top ? tx`${roman(top)} / ${roman(t.max)}` : tx`до ${roman(t.max)}`,
      ...(guest ? {} : top >= t.max && !own?.missing?.length ? { state: 'done' } : locked ? { state: 'off', chip: { text: tx`рецепт закрыт`, tone: 'warn' } } : !top ? { chip: { text: tx`не начат`, tone: 'muted' } } : {}),
      ...(facts.length ? { facts } : {}),
    });
    prev = t.skill;
  }
  return { type: 'tiles', size: 'sm', show: 12, items };
}

/** Tier XII: у кого купить и за что; группы по NPC */
export function tierTwelveView(ctx, list, a) {
  const cat = ctx.catalog;
  const groups = new Map();
  for (const t of list) {
    if (!t.top) continue;
    const key = t.top.npcs ? [...t.top.npcs].sort().join('|') : t.top.npc || (t.top.craft ? 'craft' : 'other');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }
  if (!groups.size) return null;
  const mine = new Map(a.types.map(t => [t.type, t]));
  const items = [];
  for (const [key, ts] of groups) {
    const first = ts[0].top;
    const extra = (first.inputs || []).filter(i => ts.every(x => (x.top.inputs || []).some(y => y.id === i.id && y.count === i.count)));
    const done = ts.filter(t => (mine.get(t.type)?.top || 0) >= 12).length;
    const facts = [[tx`Миньоны`, ts.map(t => t.name.replace(/ Minion$/, '')).join(', ')]];
    const coins = ts.every(t => t.top.coins === first.coins) ? first.coins : 0;
    if (coins) facts.push([tx`Монеты`, short(coins)]);
    if (extra.length) facts.push([tx`Ещё нужно`, extra.map(i => tx`${fmt(i.count)}× ${nameOf(cat, i.id)}`).join(', ')]);
    if (first.stone) facts.push([tx`Как`, tx`NPC продаёт Upgrade Stone, с ним миньон XI крафтится в XII`]);
    items.push({
      key, icon: first.stone || gen(ts[0].type, 12), open: first.stone || gen(ts[0].type, 12),
      name: key === 'craft' ? tx`Крафт` : key.split('|').map(k => npcName(cat, k)).join(tx` или `),
      value: tx`${ts.length} ${plural(ts.length, 'миньон', 'миньона', 'миньонов')}`,
      ...(done ? { chip: { text: tx`есть ${done} из ${ts.length}`, tone: done === ts.length ? 'good' : 'muted' } } : {}),
      ...(done === ts.length ? { state: 'done' } : {}),
      facts,
    });
  }
  return { type: 'tiles', items };
}

const BOILER = /^This item can be (used as a minion upgrade|placed inside any minion)\.\s*/i;
const GROUPS = [
  ['upgrade', 'Улучшения: 2 слота в миньоне'],
  ['forever', 'Топливо навсегда'],
  ['fuel', 'Топливо на время'],
  ['ship', 'Automated Shipping'],
  ['storage', 'Minion Storage'],
];

/** Улучшения, топливо, отгрузка и сундуки из справочника: эффект текстом игры, цена, отметка «есть» */
export function modifiersView(ctx, { price = () => 0, guest = false } = {}) {
  const cat = ctx.catalog;
  if (!cat?.items) return null;
  const buckets = { upgrade: [], forever: [], fuel: [], ship: [], storage: [] };
  for (const it of Object.values(cat.items)) {
    const head = String(it.effects?.[0] || '');
    if (it.kind === 'minion' || /^INFERNO_(FUEL|HEAVY|HYPERGOLIC)_/.test(it.id)) continue;
    const text = (it.effects || []).slice(1).join(' ').replace(BOILER, '').replace(/\s*X Rift-Transferable X/g, '').trim();
    if (!text) continue;
    const kind = /^Minion Upgrade/.test(head) ? 'upgrade' : /^Minion Fuel/.test(head) ? (/Unlimited Duration/i.test(text) ? 'forever' : 'fuel')
      : /^Minion Shipping/.test(head) ? 'ship' : /^Minion Storage/.test(head) ? 'storage' : null;
    if (!kind) continue;
    const speed = /speed of your minion by (\d+)%/i.exec(text);
    buckets[kind].push({ id: it.id, text, speed: speed ? Number(speed[1]) : 0, price: price(it.id) || 0 });
  }
  const items = [];
  for (const [kind, title] of GROUPS) {
    const list = buckets[kind].sort((x, y) => y.speed - x.speed || x.price - y.price || x.id.localeCompare(y.id));
    list.forEach((x, i) => {
      const own = !guest && hasItem(ctx, x.id);
      items.push({
        key: x.id, icon: x.id, open: x.id, name: nameOf(cat, x.id), text: x.text,
        ...(i === 0 ? { group: title } : {}),
        ...(x.price ? { value: tx`~${short(x.price)}` } : {}),
        ...(own ? { state: 'done', chip: { text: tx`есть`, tone: 'good' } } : {}),
      });
    });
  }
  return items.length ? { type: 'tiles', size: 'sm', show: 12, items } : null;
}

/** Прочие ускорения (вики): кристаллы, питомцы, Beacon, мэры; отметка, если питомец или предмет есть */
export function speedView(ctx, { guest = false } = {}) {
  const cat = ctx.catalog;
  return {
    type: 'tiles', size: 'sm',
    items: SPEED_EXTRA.map(x => {
      const pet = x.pet && !guest ? bestPet(ctx, x.pet) : null;
      const own = !guest && (pet || (x.item && hasItem(ctx, x.item)));
      const id = x.item && card(cat, x.item) ? x.item : null;
      return {
        key: x.key, ...(id ? { icon: id, open: id } : {}), name: x.name || (x.item ? nameOf(cat, x.item) : tx`Питомец ${x.pet.split('_').map(w => w[0] + w.slice(1).toLowerCase()).join(' ')}`),
        value: x.value, text: x.text,
        ...(own ? { state: 'done', chip: { text: tx`есть`, tone: 'good' } } : {}),
      };
    }),
  };
}

/** Доход в сутки на своих тирах: без топлива и улучшений, по текущим ценам */
export function profitView(ctx, a, { limit = 8 } = {}) {
  const top = a.profit.slice(0, limit).map(type => a.types.find(t => t.type === type)).filter(Boolean);
  if (!top.length) return null;
  return {
    type: 'tiles', size: 'sm',
    items: top.map(t => ({
      key: t.type, icon: t.icon, open: t.icon, name: tx`${t.name} ${roman(Math.max(1, t.top))}`,
      value: tx`~${short(t.perDay)}`, sub: tx`в сутки с одного миньона`,
      facts: [[tx`Дроп за сбор`, t.drops.map(d => tx`${String(d.n).replace('.', ',')}× ${d.name}`).join(', ')], ...(t.speed ? [[tx`Действие`, tx`раз в ${String(t.speed).replace('.', ',')} с`]] : [])],
    })),
  };
}
