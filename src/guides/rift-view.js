// Блоки шаблона v1 для Rift и Vampire Slayer: снаряжение Rift игрока, его статы Rift, Rift Time по источникам,
// бой с Riftstalker по его вещам, доход в Motes. Вещи и цены Motes — из справочника, что надето — из профиля (rift.inventory).
import { tx } from '../../i18n/msg.js';
import { num, plural, fmtCoins } from './combat/util.js';
import { card, nameOf, noMarket } from './catalog-kit.js';
import { tierNeeds } from '../calc/slayer-bosses.js';
import { riftSlotOptions, riftWeapons, riftSellable, riftItemStats, RIFT_SLOTS, RIFT_BASE_HEARTS, RIFT_BASE_TIME } from '../rift/gear.js';

export const clock = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.round(Math.max(0, s) % 60)).padStart(2, '0')}`;
const SLOT_NAME = { helmet: 'Helmet', chest: 'Chestplate', legs: 'Leggings', boots: 'Boots', necklace: 'Necklace', cloak: 'Cloak', belt: 'Belt', gloves: 'Gloves' };
const dec = v => String(+Number(v).toFixed(1)).replace('.', ',');

/** «Rift Time +130 · Hearts +1 · Intelligence +26» */
export function statLine(s, { vampire = false } = {}) {
  const out = [];
  if (s.dmg) out.push(vampire && s.vsVampire ? tx`Rift Damage +${s.dmg} (по вампирам +${s.dmg + s.vsVampire})` : tx`Rift Damage +${s.dmg}`);
  if (s.hearts) out.push(tx`Hearts +${s.hearts}`);
  if (s.time) out.push(tx`Rift Time +${s.time}`);
  if (s.int) out.push(tx`Intelligence ${s.int > 0 ? '+' : ''}${s.int}`);
  if (s.regen) out.push(tx`Mana Regen +${s.regen}`);
  if (s.speed) out.push(tx`Speed ${s.speed > 0 ? '+' : ''}${s.speed}`);
  return out.join(' · ');
}
const shortLine = (s, focus) => (focus === 'boss' && s.hearts ? tx`+${s.hearts} Hearts · +${s.time} Rift Time` : s.time ? tx`+${s.time} Rift Time` : statLine(s));

const npcName = by => String(by || '').replace(/_RIFT_NPC$/, '').replace(/_\d+$/, '').toLowerCase().split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
/** Как получить вещь Rift одной строкой: рецепт, лавка за Motes или факт из справочника */
export function howText(cat, id) {
  const srcs = (card(cat, id)?.sources || []).map(k => cat.sources?.[k]).filter(Boolean);
  const part = n => (n.count > 1 ? tx`${num(n.count)} ${nameOf(cat, n.id)}` : nameOf(cat, n.id));
  const shop = srcs.find(s => s.kind === 'npc_shop');
  if (shop) {
    const motes = (shop.inputs || []).find(n => n.id === 'SKYBLOCK_MOTE')?.count || 0;
    const rest = (shop.inputs || []).filter(n => n.id !== 'SKYBLOCK_MOTE').map(part);
    return tx`Лавка ${npcName(shop.by)}: ${[motes ? tx`${num(motes)} Motes` : '', ...rest].filter(Boolean).join(' + ')}`;
  }
  const craft = srcs.find(s => s.kind === 'craft');
  if (craft) return tx`Крафт: ${(craft.inputs || []).map(part).join(' + ')}${craft.req ? (/^Requires: /.test(craft.req) ? tx` (нужен ${craft.req.slice(10)})` : tx` (${craft.req})`) : ''}`;
  const fact = srcs.find(s => s.text && s.from === 'facts');
  const t = fact ? fact.text.replace(/^Rift: /, '') : '';
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}
/** Цена вещи в лавке Rift (Motes и доплата предметами) из справочника */
export function shopPrice(cat, id) {
  const shop = (card(cat, id)?.sources || []).map(k => cat.sources?.[k]).find(s => s?.kind === 'npc_shop' && (s.inputs || []).some(n => n.id === 'SKYBLOCK_MOTE'));
  if (!shop) return null;
  return { motes: shop.inputs.find(n => n.id === 'SKYBLOCK_MOTE').count, npc: npcName(shop.by), extra: shop.inputs.filter(n => n.id !== 'SKYBLOCK_MOTE').map(n => (n.count > 1 ? tx`${num(n.count)} ${nameOf(cat, n.id)}` : nameOf(cat, n.id))).join(', ') };
}

const slotScore = (s, focus) => (focus === 'boss' ? s.hearts * 10000 + s.time : s.time * 10 + s.hearts);
const reqOk = (req, L) => { const n = Number(/Vampire Slayer (\d+)/.exec(req || '')?.[1]); return !Number.isFinite(n) || L.vampLevel >= n; };
const GEAR = new Set(['weapon', 'armor', 'equipment', 'accessory']);
/** Вещь уже можно получить: уровень слеера подходит ей самой и вещам, из которых её крафтят (W Logo → Lively Sepulture → Vampire Slayer 5) */
function reachable(cat, id, L, depth = 0) {
  const c = card(cat, id);
  if (!c || !reqOk((c.requires || []).map(r => r.text).join(', '), L)) return false;
  const craft = (c.sources || []).map(k => cat.sources?.[k]).find(s => s?.kind === 'craft');
  if (!craft || depth > 4) return true;
  if (!reqOk(craft.req, L)) return false;
  return (craft.inputs || []).every(n => !GEAR.has(card(cat, n.id)?.kind) || L.has(n.id) || reachable(cat, n.id, L, depth + 1));
}

/**
 * «Что надеть»: плитка на слот Rift. Сверху — что надето сейчас, ниже лесенка вещей слота от простой к лучшей
 * (✓ — уже есть), подсказка — следующий шаг. focus: 'boss' — сначала Hearts (Vampire Slayer), 'time' — Rift Time.
 */
export function riftGearView(ctx, L, { focus = 'time' } = {}) {
  const cat = ctx.catalog;
  if (!cat) return null;
  const guest = !!ctx.m?.guest || !L.api;
  const boss = focus === 'boss';
  const items = [];
  const ladder = (opts, tag) => opts.slice(0, 5).reverse().map(o => ({ id: o.id, name: nameOf(cat, o.id), tag: tag(o), own: (!guest && L.has(o.id)) || undefined }));

  if (boss) {
    const ws = riftWeapons(cat);
    const mine = L.weapon;
    const mineDmg = mine ? mine.stats.dmg + mine.stats.vsVampire : 0;
    const better = [...ws].reverse().find(w => reachable(cat, w.id, L) && w.dmg > mineDmg);
    const ahead = ws.find(w => w.dmg > mineDmg);
    items.push({
      key: 'weapon', icon: mine?.id || ws[ws.length - 1]?.id, name: tx`Оружие`, open: mine?.id,
      sub: guest ? tx`урон в Rift — только от Rift Damage оружия` : mine ? tx`${nameOf(cat, mine.id)}${mine.inChest ? tx` · лежит в Ender Chest Rift` : ''}` : tx`оружия с Rift Damage нет`,
      chip: guest ? null : mine ? { text: tx`по вампирам ${L.stats.vsVampire}`, tone: 'good' } : { text: tx`нет`, tone: 'bad' },
      state: guest ? undefined : mine ? (ahead ? undefined : 'done') : 'warn',
      path: ladder(ws, o => tx`по вампирам ${o.dmg}${o.req ? tx` · ${o.req}` : ''}`),
      hint: !guest && better ? tx`Следующее: ${nameOf(cat, better.id)}. ${howText(cat, better.id)}` : !guest && ahead ? tx`Дальше — ${nameOf(cat, ahead.id)}: ${ahead.req || howText(cat, ahead.id)}.` : !guest && mine ? tx`Лучшее оружие по вампирам уже у тебя.` : tx`Karambit ещё и лечит: 0,5 Hearts за удар.`,
    });
    const tool = (key, name, ids, mineT, text) => {
      const nextId = ids.find(id => !L.has(id) && reachable(cat, id, L) && (!mineT || ids.indexOf(id) > ids.indexOf(mineT.id)));
      const later = ids.find(id => !L.has(id) && (!mineT || ids.indexOf(id) > ids.indexOf(mineT.id)));
      items.push({
        key, icon: mineT?.id || ids[0], name, open: mineT?.id,
        sub: guest ? text : mineT ? tx`${nameOf(cat, mineT.id)}${mineT.inChest ? tx` · лежит в Ender Chest Rift` : ''}` : tx`нет`,
        chip: guest ? null : mineT ? { text: tx`есть`, tone: 'good' } : { text: tx`нет`, tone: 'warn' },
        state: guest ? undefined : mineT ? (later ? undefined : 'done') : 'warn',
        path: ids.map(id => ({ id, name: nameOf(cat, id), tag: (card(cat, id)?.requires || []).map(r => r.text).join(', ') || tx`без требований`, own: (!guest && L.has(id)) || undefined })),
        text: guest ? '' : text,
        hint: !guest && nextId ? tx`Следующее: ${nameOf(cat, nextId)}. ${howText(cat, nextId)}` : !guest && later ? tx`Дальше — ${nameOf(cat, later)}: ${(card(cat, later)?.requires || []).map(r => r.text).join(', ')}.` : '',
      });
    };
    tool('finisher', tx`Добивание`, ['STEAK_STAKE', 'SHARP_STEAK_STAKE'], L.finisher, tx`Вампира на 20% HP добивают одним ударом Steak Stake: бой короче на пятую часть.`);
    tool('melon', tx`Лечение`, ['HEALING_MELON', 'JUICY_HEALING_MELON', 'LUSCIOUS_HEALING_MELON'], L.melon, tx`Healing Melon возвращает 7, 9 или 12 Hearts за 50 Mana.`);
    tool('ice', tx`Защита`, ['HOLY_ICE'], L.ice, tx`Holy Ice на 1,5 с режет урон по Hearts на 80%: под Twinclaws и Mania.`);
  }

  for (const slot of RIFT_SLOTS) {
    const opts = riftSlotOptions(cat, slot, { focus, charms: guest ? 8 : Math.max(1, L.charms), souls: guest ? 52 : L.souls });
    if (!opts.length) continue;
    const worn = L.worn[slot];
    const cur = worn ? slotScore(worn.stats, focus) : -1;
    const owned = guest ? null : opts.find(o => o.id !== worn?.id && L.has(o.id) && slotScore(o.stats, focus) > cur);
    const better = guest ? null : opts.filter(o => slotScore(o.stats, focus) > cur && reachable(cat, o.id, L)).pop();
    const ahead = guest ? null : opts.filter(o => slotScore(o.stats, focus) > cur).pop();
    items.push({
      key: slot, icon: worn?.id || opts[opts.length - 1].id, name: SLOT_NAME[slot], open: worn?.id,
      sub: guest ? tx`лучшее: ${nameOf(cat, opts[0].id)}` : worn ? tx`${nameOf(cat, worn.id)} · ${statLine(worn.stats) || 'без статов Rift'}` : tx`пусто`,
      chip: guest ? null : owned ? { text: tx`есть лучше`, tone: 'warn' } : worn ? (ahead ? { text: tx`надето`, tone: 'muted' } : { text: tx`лучшее`, tone: 'good' }) : { text: tx`пусто`, tone: 'warn' },
      state: guest ? undefined : owned || !worn ? 'warn' : ahead ? undefined : 'done',
      path: ladder(opts, o => tx`${shortLine(o.stats, focus)}${o.req ? tx` · ${o.req}` : ''}`),
      hint: owned ? tx`${nameOf(cat, owned.id)} уже лежит у тебя в Rift: надень, это ${shortLine(owned.stats, focus)}.`
        : better ? tx`Следующее: ${nameOf(cat, better.id)}. ${howText(cat, better.id)}` : ahead ? tx`Дальше — ${nameOf(cat, ahead.id)}${ahead.req ? tx`: ${ahead.req}` : ''}. ${howText(cat, ahead.id)}` : '',
    });
  }

  if (!guest) {
    const inChestAcc = L.chest.filter(i => card(cat, i.id)?.kind === 'accessory' && !L.bag.some(b => b.id === i.id)).map(i => i.id);
    items.push({
      key: 'acc', icon: L.accessories[0]?.id || 'CRUX_TALISMAN_1', name: tx`Аксессуары Rift`,
      sub: L.accessories.length ? tx`в инвентаре Rift: ${L.accessories.length}` : tx`в инвентаре Rift нет аксессуаров со статами`,
      chip: L.accessories.length ? { text: tx`+${L.accessories.reduce((n, a) => n + a.stats.time, 0)} Rift Time`, tone: 'good' } : { text: tx`нет`, tone: 'warn' },
      facts: L.accessories.slice(0, 8).map(a => [nameOf(cat, a.id), statLine(a.stats)]),
      items: L.accessories.map(a => a.id),
      hint: inChestAcc.length ? tx`В Ender Chest Rift лежат: ${[...new Set(inChestAcc)].slice(0, 4).map(id => nameOf(cat, id)).join(', ')}. Аксессуары работают только из инвентаря.` : tx`Аксессуары Rift работают из инвентаря. Из одной линейки считается старший.`,
    });
  }

  const head = guest ? [] : [
    { label: tx`Rift Time`, value: clock(L.stats.time) },
    { label: tx`Hearts`, value: String(L.stats.hearts), tone: L.stats.hearts >= 15 ? 'good' : undefined },
    ...(boss ? [{ label: tx`Rift Damage по вампирам`, value: String(L.stats.vsVampire), tone: L.stats.vsVampire ? undefined : 'warn' }] : [{ label: tx`Rift Damage`, value: String(L.stats.dmg) }]),
    { label: tx`Mana Regen`, value: tx`+${L.stats.regen}` },
    { label: tx`Intelligence`, value: tx`+${L.stats.int}` },
    { label: tx`Speed`, value: tx`+${L.stats.speed}` },
  ];
  return { type: 'tiles', items, head };
}

// Coagulation: сколько Hearts в секунду босс снимает с того, кто его вызвал (вики, Riftstalker Bloodfiend)
const DRAIN = [0.5, 1, 1, 1, 1.5];
const REF_WEAPON = ['SILVER_LACED_KARAMBIT', 'SILVER_LACED_KARAMBIT', 'SILVER_LACED_KARAMBIT', 'SILVER_LACED_KARAMBIT', 'SILVERTWIST_KARAMBIT'];

/**
 * «Бой по твоим вещам»: на каждый тир — сколько ударов до победы твоим оружием, сколько Hearts в секунду снимает босс,
 * на сколько секунд хватит Hearts без лечения и чем лечиться. Гостю — те же числа с Karambit для примера.
 */
export function vampireFightView(ctx, L, { hp, kills = {}, top = 0, combat = 0 }) {
  const cat = ctx.catalog;
  if (!cat) return null;
  const guest = !!ctx.m?.guest || !L.api;
  const items = hp.map((h, i) => {
    const T = i + 1, k = kills[T] || 0;
    const ref = card(cat, REF_WEAPON[i]);
    const refDmg = riftItemStats(ref);
    const dmg = guest ? refDmg.dmg + refDmg.vsVampire : L.stats.vsVampire;
    const stake = guest ? T >= 2 : !!L.finisher;
    const hits = dmg > 0 ? Math.ceil(h * (stake ? 0.8 : 1) / dmg) : 0;
    const hearts = guest ? RIFT_BASE_HEARTS : L.stats.hearts;
    const needCombat = tierNeeds('vampire', T).combat;
    const locked = !guest && !k && (T > top + 1 || combat < needCombat);
    const chip = guest ? null : k ? { text: tx`побед ${num(k)}`, tone: 'good' } : locked ? { text: tx`закрыт`, tone: 'muted' } : !dmg ? { text: tx`нужно оружие Rift`, tone: 'bad' } : { text: tx`следующий`, tone: 'warn' };
    const heal = guest ? '' : [L.melon ? tx`${nameOf(cat, L.melon.id)}: ${L.melon.heal} Hearts за 50 Mana` : '', L.weapon && /KARAMBIT/.test(L.weapon.id) ? tx`Karambit: 0,5 Hearts за удар` : ''].filter(Boolean).join('; ');
    return {
      key: `f${T}`, name: tx`T${T}`, icon: 'COVEN_SEAL', chip,
      state: guest ? undefined : k ? 'done' : locked ? 'off' : 'next',
      sub: tx`${num(h)} HP · −${dec(DRAIN[i])} Hearts в секунду`,
      facts: [
        [guest ? tx`Ударов с ${nameOf(cat, REF_WEAPON[i])}` : tx`Ударов до победы`, hits ? tx`${num(hits)}${stake ? tx` (последние 20% — Steak Stake)` : ''}` : '—'],
        [tx`Hearts без лечения`, tx`${hearts} — на ${num(Math.floor(hearts / DRAIN[i]))} с`],
        ...(heal ? [[tx`Лечение`, heal]] : !guest ? [[tx`Лечение`, tx`нет: нужен Healing Melon`]] : []),
        ...(needCombat ? [[tx`Нужно`, tx`Combat ${needCombat}${!guest ? (combat >= needCombat ? ' ✓' : tx` (у тебя ${combat})`) : ''}`]] : []),
      ],
    };
  });
  return { type: 'tiles', size: 'sm', items };
}

const avgCount = d => { const r = (d.extra || []).map(x => /Drop Count: x(\d+)-(\d+)/.exec(x)).find(Boolean); return r ? (Number(r[1]) + Number(r[2])) / 2 : d.count || 1; };
const pctText = ch => tx`${String(+(ch * 100).toFixed(2)).replace('.', ',')}%`;
// Сколько Combat XP надо набить на мобах замка, чтобы босс появился, и что дают сами мобы (вики: Riftstalker Bloodfiend, Vampire Slayer, Motes)
const SPAWN_XP = [360, 450, 600, 750, 900];
const MOB_XP = 37, // Combat XP моба замка: Thrall 30, Fledgling и Splatter 40 (вики, 0.27.2)
   MOB_MOTES = 200;
export const BOSS_MOTES = 1000; // Motes за самого босса на любом тире (вики, Riftstalker Bloodfiend)

const motesIncome = (cat, rows, tier, bonus) => rows.filter(d => d.chance != null && d.top === tier).map(d => {
  const price = Math.round((card(cat, d.id)?.motesSell || 0) * bonus), n = avgCount(d);
  return { d, price, n, chance: d.chance, ev: price * n * d.chance };
}).filter(x => x.ev > 0).sort((a, b) => b.ev - a.ev);

/**
 * «Деньги» Vampire Slayer в Motes: Motes за босса + дроп по ценам Motes Grubber (с бонусом McGrubber's Burger игрока) − квест.
 * Вещи, которые можно вынести из Rift, показывают и цену в монетах снаружи.
 */
export function motesView(ctx, { rows, tier, questCost, burgers = 0, mine = false, compare = null, motes = null }) {
  const cat = ctx.catalog;
  if (!cat) return null;
  const bonus = 1 + burgers * 0.05;
  const list = motesIncome(cat, rows, tier, bonus);
  const drop = list.reduce((a, x) => a + x.ev, 0);
  const melon = Math.round((card(cat, 'VAMPIRIC_MELON')?.motesSell || 0) * bonus);
  const mobsOf = t => Math.ceil(SPAWN_XP[t - 1] / MOB_XP);
  const mobsMotes = t => mobsOf(t) * (MOB_MOTES + melon);
  const total = drop + BOSS_MOTES + mobsMotes(tier);
  const net = total - (questCost || 0);
  const mt = v => tx`${v < 0 ? '−' : ''}${num(Math.abs(v))} Motes`;
  const other = compare ? motesIncome(cat, compare.rows, compare.tier, bonus).reduce((a, x) => a + x.ev, 0) + BOSS_MOTES + mobsMotes(compare.tier) - (compare.questCost || 0) : null;
  const market = !noMarket(ctx);
  const big = Math.max(BOSS_MOTES, mobsMotes(tier), list[0]?.ev || 0);
  const items = [
    { key: 'mobs', icon: 'VAMPIRIC_MELON', name: tx`Мобы для вызова босса`, sub: tx`~${mobsOf(tier)} ${plural(mobsOf(tier), 'моб', 'моба', 'мобов')} замка на квест T${tier}`, value: tx`~${num(mobsMotes(tier))} Motes за квест`, bar: mobsMotes(tier) / big,
      chip: { text: tx`${Math.round(mobsMotes(tier) / total * 100)}% дохода`, tone: mobsMotes(tier) / total >= 0.2 ? 'good' : 'muted' },
      facts: [[tx`За моба`, tx`${num(MOB_MOTES)} Motes`], [tx`Vampiric Melon`, tx`${num(melon)} Motes у Motes Grubber`]],
      hint: tx`160 Vampiric Melon складываются в Enchanted Vampiric Melon: ${num(Math.round((card(cat, 'ENCHANTED_VAMPIRIC_MELON')?.motesSell || 0) * bonus))} Motes вместо ${num(melon * 160)}.` },
    { key: 'boss', icon: 'COVEN_SEAL', name: tx`Motes за босса`, sub: tx`за каждую победу, на любом тире`, value: tx`${num(BOSS_MOTES)} Motes`, bar: BOSS_MOTES / big, chip: { text: tx`${Math.round(BOSS_MOTES / total * 100)}% дохода`, tone: 'muted' } },
    ...list.slice(0, 8).map(x => {
      const c = card(cat, x.d.id);
      const out = market && (c?.flags?.riftTransfer || /BUNDLE|RUNE/.test(x.d.id)) ? ctx.price(x.d.id) || 0 : 0;
      return {
        open: x.d.id, key: x.d.id, icon: x.d.id, name: nameOf(cat, x.d.id),
        sub: x.chance >= 1 ? tx`падает всегда · ~${num(Math.round(x.n))} шт.` : tx`шанс ${pctText(x.chance)}${x.n > 1 ? tx` · ${num(Math.round(x.n))} шт.` : ''}`,
        chip: { text: tx`${Math.round(x.ev / total * 100)}% дохода`, tone: x.ev / total >= 0.2 ? 'good' : 'muted' },
        value: tx`~${num(Math.round(x.ev))} Motes за босса`,
        bar: x.ev / big,
        facts: [[tx`Motes Grubber`, tx`${num(x.price)} Motes`], ...(x.chance < 1 ? [[tx`Падает раз в`, tx`~${num(Math.round(1 / x.chance))} ${plural(Math.round(1 / x.chance), 'босс', 'босса', 'боссов')}`]] : []), ...(out ? [[tx`Вне Rift`, fmtCoins(out)]] : [])],
        hint: out ? tx`Можно вынести из Rift и продать за монеты. После выноса Motes Grubber вещь уже не берёт.` : '',
      };
    }),
  ];
  const quests = motes != null && questCost ? Math.floor(motes / questCost) : null;
  return {
    type: 'tiles', size: 'sm', items,
    head: [
      { label: mine ? tx`Твой тир: мобы, босс T${tier} и дроп` : tx`Мобы, босс T${tier} и дроп`, value: tx`~${num(Math.round(total))} Motes` },
      { label: tx`Квест`, value: tx`−${num(questCost || 0)} Motes` },
      { label: tx`В среднем чистыми`, value: mt(Math.round(net)), tone: net >= 0 ? 'good' : 'warn' },
      ...(other != null ? [{ label: tx`Для сравнения: T${compare.tier} чистыми`, value: mt(Math.round(other)), tone: other > net ? 'good' : 'muted' }] : []),
      ...(motes != null ? [{ label: tx`Твои Motes`, value: quests != null ? tx`${num(motes)} — на ${num(quests)} ${plural(quests, 'квест', 'квеста', 'квестов')} T${tier}` : num(motes), tone: quests === 0 ? 'warn' : undefined }] : []),
      ...(mine || burgers ? [{ label: tx`McGrubber's Burger`, value: tx`${burgers} из 5 · +${burgers * 5}% к продаже`, tone: burgers >= 5 ? 'good' : undefined }] : []),
    ],
  };
}

/** Что лежит в Rift и сколько Motes за это даст Motes Grubber */
export function riftSellView(ctx) {
  const cat = ctx.catalog;
  if (!cat || ctx.m?.guest) return null;
  const s = riftSellable(ctx.m, cat);
  if (!s.rows.length) return null;
  return {
    type: 'tiles', size: 'sm', show: 8,
    head: [{ label: tx`Всего у Motes Grubber`, value: tx`${num(s.total)} Motes`, tone: 'good' }, { label: tx`McGrubber's Burger`, value: tx`${s.burgers} из 5 · +${s.burgers * 5}%` }],
    items: s.rows.map(r => ({ open: r.id, key: r.id, icon: r.id, name: nameOf(cat, r.id), sub: tx`${num(r.count)} шт. × ${num(r.each)} Motes`, value: tx`${num(r.total)} Motes`, bar: r.total / s.rows[0].total })),
  };
}

/** Rift Time по источникам: сколько уже набрано у игрока и сколько максимум (максимумы — вики, Rift Time) */
export function riftTimeView(ctx, L) {
  const cat = ctx.catalog;
  const guest = !!ctx.m?.guest;
  const best = slots => (cat ? slots.reduce((n, sl) => n + (riftSlotOptions(cat, sl, { focus: 'time', charms: 8, souls: 52 })[0]?.stats.time || 0), 0) : 0);
  const armorMax = best(['helmet', 'chest', 'legs', 'boots']);
  const eqMax = best(['belt', 'gloves']);
  const cloak = L.worn.cloak?.stats.time || 0, neck = L.worn.necklace?.stats.time || 0;
  const rows = [
    ['base', 'WATCH', tx`База`, RIFT_BASE_TIME, RIFT_BASE_TIME, tx`8:00 есть у каждого.`],
    ['cloak', 'ENIGMA_CLOAK', tx`Enigma Cloak`, cloak, 1040, L.worn.cloak || guest ? tx`+20 за каждую Enigma Soul, найдено ${L.souls} из 52.` : tx`Плащ не надет: ${L.souls} найденных душ дали бы +${L.souls * 20}. Купи у Enigma за 100 Motes и надень.`],
    ['neck', 'RIFT_NECKLACE_INSIDE', tx`Rift Necklace`, neck, 380, L.worn.necklace || guest ? tx`Растёт с каждым таймчармом в галерее Elise: ${L.charms} из 8.` : tx`Ожерелье не надето. Его даёт Elise за первый таймчарм в Rift Gallery.`],
    ['eyes', 'EYE_OF_ENDER', tx`Глаза Porhtal`, L.time.eyes, 280, tx`Глаза дают разное: от +10 (The Intruder) до +70 (The 7th Sin).`],
    ['vamp', 'COVEN_SEAL', tx`Vampire Slayer`, L.time.vampire, 235, tx`Уровни 1–5 дают +20, +30, +45, +60 и +80.`],
    ['armor', L.worn.helmet?.id || 'WYLD_HELMET', tx`Броня`, L.time.armor, armorMax, tx`Четыре части. Что надеть — в блоке выше.`],
    ['equip', L.worn.belt?.id || 'LEECH_BELT', tx`Пояс и перчатки`, L.time.equipment - cloak - neck, eqMax, tx`Golden Belt ещё и умножает весь Rift Time на 1,05.`],
    ['acc', L.accessories[0]?.id || 'CRUX_TALISMAN_1', tx`Аксессуары`, L.time.accessories, null, tx`Линейка Crux, Ring of Broken Love, Defective Monitor и другие: работают из инвентаря Rift.`],
    ['mont', 'DEAD_CAT_FOOD', tx`Montezuma`, L.time.montezuma, 145, tx`+10 за питомца и +15 за каждую из 9 частей души. Dead Cat Food добавит ещё +30.`],
    ['burger', 'MCGRUBBER_BURGER', tx`McGrubber's Burger`, L.time.burgers, 60, tx`+12 за каждый из пяти бургеров. Падает с Riftstalker T4 и T5.`],
  ];
  const items = rows.map(([key, icon, name, have, max, text]) => ({
    key, icon, name, text,
    value: guest ? (max ? tx`до +${num(max)}` : '') : max && key !== 'base' ? tx`+${num(have)} из ${num(max)}` : tx`+${num(have)}`,
    ...(guest || !max ? {} : { bar: have / max }),
    state: guest ? undefined : max && have >= max ? 'done' : have ? undefined : 'warn',
  }));
  items.push({ key: 'hidden', icon: 'SPOTLITE', name: tx`Не видно в профиле`, text: tx`Reed (до +130), Blessing of Time у Sun Gecko (до +90) и Spotlite (до +125) Hypixel наружу не отдаёт: они прибавятся к числу выше.`, state: 'off' });
  return {
    type: 'tiles', size: 'sm', items,
    head: guest ? [{ label: tx`База`, value: clock(RIFT_BASE_TIME) }, { label: tx`Максимум в игре`, value: tx`около 82 минут` }] : [{ label: tx`Твой Rift Time при входе`, value: clock(L.time.total), tone: 'good' }, { label: tx`Это`, value: tx`${num(L.time.total)} с` }],
  };
}

// ---------- гайд Rift ----------
const charmIcon = c => c.id;

/** «Rift в цифрах»: кольцо Enigma Souls и плитки — Rift Time, Motes, таймчармы, глаза, Montezuma, Vampire Slayer */
export function riftStatsView(ctx, r, L) {
  const guest = !!ctx.m?.guest;
  const charms = r.charms.filter(c => c.secured).length;
  const eyes = r.eyes.filter(e => e.done).length, cats = r.cats.filter(c => c.done).length;
  return {
    type: 'stats', label: tx`Enigma Souls`,
    level: { value: r.souls.found, max: r.souls.total, progress: 0, hint: tx`каждая душа даёт +20 Rift Time плащу Enigma Cloak` },
    facts: [], rods: [],
    tiles: [
      { key: 'time', icon: 'WATCH', label: tx`Rift Time при входе`, text: guest ? clock(RIFT_BASE_TIME) : clock(L.time.total), sub: guest ? tx`база; растёт от вещей и прогресса` : tx`база 8:00 и +${num(L.time.total - RIFT_BASE_TIME)} с от вещей и прогресса` },
      { key: 'motes', icon: 'SKYBLOCK_MOTE', label: tx`Motes`, text: num(r.motes), sub: tx`валюта Rift` },
      { key: 'charms', icon: 'RIFT_TROPHY_WYLDLY_SUPREME', label: tx`таймчармы`, text: tx`${charms} / ${r.charms.length}`, sub: tx`каждый: +100 SkyBlock XP` },
      { key: 'eyes', icon: 'EYE_OF_ENDER', label: tx`глаза Porhtal`, text: tx`${eyes} / ${r.eyes.length}`, sub: tx`от +10 до +70 Rift Time за глаз` },
      { key: 'cats', icon: 'DEAD_CAT_FOOD', label: tx`Montezuma`, text: tx`${cats} / 9`, sub: tx`+15 Rift Time за часть` },
      { key: 'vamp', icon: 'COVEN_SEAL', label: tx`Vampire Slayer`, text: tx`${r.vamp.level} / ${r.vamp.max}`, sub: tx`до +235 Rift Time` },
    ],
  };
}

/** Зоны по порядку: что в зоне, как открыть, души и таймчарм; раскрытие — недостающие души с подсказкой и координатами */
export function riftAreasView(ctx, r) {
  const guest = !!ctx.m?.guest;
  const items = r.areas.map((a, i) => {
    const left = r.souls.list.filter(s => s.area === a.id && s.status !== 'found');
    const done = a.souls.found >= a.souls.total && a.charms.every(c => c.secured) && a.eyes.every(e => e.done);
    const charm = r.charms.find(c => c.area === a.id);
    return {
      key: a.id, name: tx`${i + 1}. ${a.name}`, icon: charm?.id,
      sub: tx`души ${a.souls.found} / ${a.souls.total}${a.souls.maybe ? tx` (+${a.souls.maybe}?)` : ''}`,
      chip: guest ? null : done ? { text: tx`закрыта`, tone: 'good' } : a.id === r.current ? { text: tx`ты здесь`, tone: 'warn' } : !a.visited ? { text: tx`не открыта`, tone: 'muted' } : null,
      state: guest ? undefined : done ? 'done' : a.id === r.current ? 'next' : !a.visited ? 'off' : undefined,
      ...(guest ? {} : { bar: a.souls.total ? a.souls.found / a.souls.total : 0 }),
      text: a.about,
      facts: [
        ...(a.gate ? [[tx`Как открыть`, a.gate]] : []),
        ...(charm ? [[tx`Таймчарм`, tx`${charm.name}${guest ? '' : charm.secured ? ' ✓' : charm.inBag ? tx` (скрафчен, отнеси Elise)` : ''}`]] : []),
        ...(a.eyes.length ? [[tx`Глаз Porhtal`, tx`${a.eyes.map(e => tx`${e.name}${!guest && e.done ? ' ✓' : ''}`).join(', ')}`]] : []),
      ],
      ...(left.length ? { more: { label: guest ? tx`Души зоны: ${left.length}` : tx`Недостающие души: ${left.length}`, parts: left.map(s => ({ title: tx`${s.name}${s.status === 'maybe' ? tx` (возможно найдена)` : ''}`, text: tx`${s.hint}${s.pos ? tx` Координаты: ${s.pos.split(':').join(' ')}.` : ''}` })) } } : {}),
    };
  });
  return { type: 'tiles', items };
}

/** Таймчармы: что это, как получить (рецепт из справочника), стоит ли уже в галерее */
export function riftCharmsView(ctx, r) {
  const cat = ctx.catalog, guest = !!ctx.m?.guest;
  return {
    type: 'tiles', size: 'sm',
    items: r.charms.map((c, i) => ({
      key: c.type, open: cat?.items?.[c.id] ? c.id : undefined, icon: charmIcon(c), name: tx`${i + 1}. ${c.name}`, sub: c.areaName,
      chip: guest ? null : c.secured ? { text: tx`в галерее`, tone: 'good' } : c.inBag ? { text: tx`отнеси Elise`, tone: 'warn' } : null,
      state: guest ? undefined : c.secured ? 'done' : c.inBag ? 'warn' : r.charms.find(x => !x.secured) === c ? 'next' : undefined,
      text: c.how,
      hint: (cat && /^Крафт/.test(howText(cat, c.id)) && !/Крафт/.test(c.how)) ? howText(cat, c.id) : '',
    })),
  };
}

export function riftEyesView(ctx, r) {
  const guest = !!ctx.m?.guest;
  return { type: 'tiles', size: 'sm', items: r.eyes.map(e => ({ key: e.key, icon: 'EYE_OF_ENDER', name: e.name, sub: e.areaName, chip: guest ? null : e.done ? { text: tx`побеждён`, tone: 'good' } : null, state: guest ? undefined : e.done ? 'done' : undefined, text: e.hint, hint: e.pos ? tx`Координаты: ${e.pos.split(':').join(' ')}` : '' })) };
}

export function riftCatsView(ctx, r) {
  const guest = !!ctx.m?.guest;
  return { type: 'tiles', size: 'sm', items: r.cats.map(c => ({ key: c.key, icon: 'DEAD_CAT_FOOD', name: tx`Часть ${c.n}`, sub: c.areaName, chip: guest ? null : c.done ? { text: tx`найдена`, tone: 'good' } : null, state: guest ? undefined : c.done ? 'done' : undefined, text: c.hint })) };
}

/** Лавки Rift: цена — из справочника (лавки NPC), «зачем» — наше пояснение; хватает ли Motes игрока */
export function riftShopView(ctx, r) {
  const cat = ctx.catalog, guest = !!ctx.m?.guest;
  const items = r.shop.map(x => {
    const p = cat ? shopPrice(cat, x.id) : null;
    const motes = p?.motes ?? x.motes, extra = p ? p.extra : x.extra;
    const s = cat ? statLine(riftItemStats(cat.items?.[x.id])) : '';
    return {
      key: x.id, open: cat?.items?.[x.id] ? x.id : undefined, icon: x.id, name: cat?.items?.[x.id] ? nameOf(cat, x.id) : x.name,
      sub: tx`${p?.npc || x.npc}${x.areaName ? tx` · ${x.areaName}` : ''}`,
      value: tx`${num(motes)} Motes`,
      chip: guest ? null : x.owned ? { text: tx`уже есть`, tone: 'good' } : r.motes >= motes ? { text: tx`хватает`, tone: 'good' } : { text: tx`не хватает ${num(motes - r.motes)}`, tone: 'muted' },
      state: guest ? undefined : x.owned ? 'done' : undefined,
      facts: [...(extra ? [[tx`Доплата`, extra]] : []), ...(s ? [[tx`Даёт`, s]] : [])],
      text: x.why,
    };
  });
  return { type: 'tiles', size: 'sm', items, head: guest ? [] : [{ label: tx`Твои Motes`, value: num(r.motes) }] };
}

/** Заработок Motes по этапам Rift (числа — вики, Motes): что уже открыто игроку по его таймчармам */
export function riftEarnView(ctx, r, { burgers = 0, mirrorverse = false } = {}) {
  const cat = ctx.catalog, guest = !!ctx.m?.guest;
  const got = t => r.charms.find(c => c.type === t)?.secured;
  const k = 1 + burgers * 0.05;
  const sell = id => Math.round((cat?.items?.[id]?.motesSell || 0) * k);
  const row = (key, icon, name, value, text, open, need) => ({
    key, icon, name, value, text,
    chip: guest ? (need ? { text: need, tone: 'muted' } : null) : open ? { text: tx`открыто`, tone: 'good' } : { text: need, tone: 'muted' },
    state: guest ? undefined : open ? undefined : 'off',
  });
  const items = [
    row('orbs', 'SKYBLOCK_MOTE', tx`Розовые шарики`, tx`${25 + burgers * 40} Motes за шарик`, tx`Лежат по всему Rift и дают ещё +2 Rift Time. Каждый McGrubber's Burger добавляет 40 Motes к шарику.`, true),
    row('leech', 'LEECH_SUPREME_FRAGMENT', tx`Leech Supreme`, tx`3 000 Motes за босса`, tx`Босс Black Lagoon, доступен с первого визита. Из его фрагментов — Supreme Timecharm и Leech Belt.`, true),
    row('auto', 'LIVING_METAL', tx`Autonull и Autoboots`, tx`400 и 500 Motes за моба`, tx`Мобы Living Cave.`, got('citizen'), tx`после SkyBlock Citizen Timecharm`),
    row('bacte', 'BACTE_FRAGMENT', tx`Bacte`, tx`6 000 Motes за босса`, tx`Групповой босс Colosseum. Из его фрагментов — Globulate Timecharm.`, got('lazy_living'), tx`после Living Timecharm`),
    row('melon', 'ENCHANTED_VAMPIRIC_MELON', tx`Thrall и Fledgling`, tx`200 Motes за моба и дыни`, tx`Мобы Stillgore Château. 160 Vampiric Melon складываются в Enchanted Vampiric Melon: ${num(sell('ENCHANTED_VAMPIRIC_MELON'))} Motes у Motes Grubber.`, got('slime'), tx`после Globulate Timecharm`),
    row('highlite', 'HIGHLITE', tx`Highlite`, tx`${num(sell('HIGHLITE'))} Motes за штуку`, tx`Крафт: 32 Youngite, 32 Timite и 16 Obsolite с The Mountaintop. Нужен Timite IV.`, got('vampiric'), tx`после Vampiric Timecharm`),
    row('ubik', 'UBIKS_CUBE', tx`Ubik's Cube`, tx`25 000–45 000 Motes раз в 2 часа`, tx`Split or Steal с NPC справа от Ubik Von Neumann: он всегда делит.`, r.areas.find(a => a.id === 'mountaintop')?.visited, tx`The Mountaintop`),
    { ...row('emmett', 'RIFT_TROPHY_MIRRORED', tx`Dr. Emmett`, tx`60 000 Motes один раз`, tx`Награда за прохождение Mirrorverse в West Village.`, true), ...(guest ? {} : mirrorverse ? { chip: { text: tx`получено`, tone: 'good' }, state: 'done' } : { chip: { text: tx`ещё не забрано`, tone: 'warn' }, state: 'next' }) },
  ];
  return { type: 'tiles', size: 'sm', items, head: guest ? [] : [{ label: tx`Твои Motes`, value: num(r.motes) }, { label: tx`McGrubber's Burger`, value: tx`${burgers} из 5 · +${burgers * 5}% к продаже`, tone: burgers >= 5 ? 'good' : undefined }] };
}

/** Что из Rift работает снаружи: аксессуары с пометкой Rift-Transferable (Accessory Power) — есть ли уже у игрока */
export function riftExportView(ctx) {
  const cat = ctx.catalog;
  if (!cat) return null;
  const guest = !!ctx.m?.guest;
  const list = Object.values(cat.items).filter(c => c.kind === 'accessory' && c.flags?.origin === 'RIFT' && c.flags?.riftTransfer && !/^TEST_/.test(c.id) && !(c.labels?.upgradesTo || []).length);
  if (!list.length) return null;
  const rar = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
  const items = list.sort((a, b) => rar.indexOf(b.rarity) - rar.indexOf(a.rarity)).map(c => {
    const own = !guest && ctx.has?.(c.id);
    return { key: c.id, open: c.id, icon: c.id, name: nameOf(cat, c.id), sub: c.rarity ? c.rarity.charAt(0) + c.rarity.slice(1).toLowerCase() : '', chip: guest ? null : own ? { text: tx`есть`, tone: 'good' } : null, state: own ? 'done' : undefined, hint: howText(cat, c.id) };
  });
  return { type: 'tiles', size: 'sm', show: 8, items };
}

/** Абзацы-правила карточками */
export const textTiles = (lines, names) => ({ type: 'tiles', items: lines.map((t, i) => ({ key: `m${i}`, name: names[i] || tx`Правило ${i + 1}`, text: t })) });
