// Блоки гайда «Драконы и Zealots» на справочнике (Шаблон гайда v1): цифры, дроп с порогом вклада, откуда
// Summoning Eye, броня драконов, куда идёт дроп, путь по этапам. Уровни драконов, дроп, рецепты, статы брони
// и источники глаз — из справочника; пороги вклада, HP и атаки — по вики (dragons-data.js, сверено 05.12.2026).
import { tx } from '../../i18n/msg.js';
import { fmtCoins, plural, num } from './combat/util.js';
import { card, nameOf, stageOf, catIndex, dropUsesBy, stagesView, hereByLevel, STAGES, STAGE_RU } from './catalog-kit.js';
import { DRAGONS, SLOTS, MAJOR, EXTRA_LOOT, PEARLS, ATTACKS, CRYSTALS, ALTAR, RECOMB_SUPERIOR, ZEALOT } from './dragons-data.js';

const pct = x => `${(Math.round(x * 10000) / 100).toLocaleString('ru-RU')}%`;
const mult = x => `×${x.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}`;
const coins = v => (v > 0 ? fmtCoins(Math.round(v)) : '—');
const SLOT_RU = { HELMET: 'Helmet', CHESTPLATE: 'Chestplate', LEGGINGS: 'Leggings', BOOTS: 'Boots' };
const fragId = key => `${key.toUpperCase()}_FRAGMENT`;
const mobOf = (cat, key) => cat?.nodes?.[`mob:${key.toUpperCase()}_ENDER_DRAGON_BOSS`] || null;

/** Уровень и опыт вариантов дракона из справочника: { protector: { level, combatXp, coins } } */
export function dragonMobs(cat) {
  const out = {};
  for (const d of DRAGONS) { const n = mobOf(cat, d.key); if (n) out[d.key] = { level: n.level || 0, combatXp: n.combatXp || 0, coins: n.coins || 0 }; }
  return out;
}

/** «Драконы в цифрах»: кольцо — Bestiary «Dragon», плитки — бои, глаза, шанс Special Zealot, Magic Find */
export function dragonStatsView({ best, totalKills, superior, eyes, placed, zc, luck, bestDmg, guest }) {
  return {
    type: 'stats', label: tx`Bestiary «Dragon»`,
    level: { value: best.tier, max: best.max, progress: best.next ? Math.min(1, best.kills / best.next) : 1,
      hint: best.mf ? tx`+${best.mf} Magic Find на драконов` : best.next ? tx`следующий уровень на ${num(best.next)} убийств, +45 Magic Find с 15 уровня` : '' },
    facts: [], rods: [],
    tiles: [
      { key: 'kills', label: tx`убито драконов`, value: totalKills, sub: superior ? tx`из них Superior: ${num(superior)}` : guest ? tx`7 вариантов, Superior выходит в 4% боёв` : tx`Superior пока не было` },
      { key: 'eyes', label: tx`Summoning Eye`, value: eyes, sub: placed ? tx`положено за всё время: ${num(placed)}` : tx`на призыв нужно 8 глаз на всех` },
      { key: 'zealot', label: tx`Special Zealot`, text: tx`1 из ${num(zc.oneIn)}`, sub: [zc.ender ? tx`Enderman 100` : '', zc.zealuck ? tx`Zealuck ${zc.zealuck}` : ''].filter(Boolean).join(', ') || tx`базовый шанс 1 из ${ZEALOT.base}` },
      { key: 'mf', label: tx`Magic Find на драконов`, value: Math.round(luck.mf), sub: bestDmg ? tx`лучший урон за бой: ${num(bestDmg)}` : tx`шансы дропа ${mult(1 + luck.mf / 100)}` },
    ],
  };
}

/** Главный дроп карточками: порог вклада, базовый шанс, шанс игрока при 4 своих глазах, цена */
export function lootView(ctx, { price, luck, chance4 }) {
  const cat = ctx.catalog;
  const items = MAJOR.map((mj, i) => {
    const ex = DRAGONS.find(d => mj.chance(4, d.key) > 0) || DRAGONS[0];
    const id = mj.id || `SUPERIOR_DRAGON_${mj.slot}`;
    const p = mj.slot ? DRAGONS.reduce((s, d) => s + d.chance * price(`${d.set}_${mj.slot}`), 0) : price(id);
    const mine = chance4[i] || 0;
    return {
      key: `m${i}`, icon: id, ...(mj.slot ? {} : { open: id }),
      name: mj.label || (mj.slot ? tx`Dragon ${SLOT_RU[mj.slot]}` : nameOf(cat, id)),
      sub: mj.slot ? tx`часть брони того дракона, который вылупился` : ex && mj.chance(4, DRAGONS[0].key) === 0 ? tx`только ${ex.name} Dragon` : undefined,
      chip: { text: tx`вклад от ${num(mj.req)}`, tone: mj.req > 400 ? 'warn' : 'good' },
      value: p > 0 ? coins(p) : undefined,
      facts: [
        [tx`Шанс`, mj.text],
        ...(mine > 0 ? [[tx`У тебя при 4 глазах`, tx`${pct(mine)} за дракона`]] : []),
      ],
    };
  });
  return { type: 'tiles', size: 'sm', items,
    head: [{ label: tx`Magic Find на драконов`, value: num(luck.mf) }, { label: tx`Pet Luck`, value: num(luck.pl) }, { label: tx`Главных вещей за бой`, value: tx`одна` }] };
}

/** Что падает всегда: фрагменты за остаток вклада, жемчуг за место, Dragon Essence, Draconic Shard, краска */
export function extraLootView(ctx, { price }) {
  const cat = ctx.catalog;
  const items = EXTRA_LOOT.map(x => ({
    key: x.id, icon: x.icon || x.id, open: x.open === false ? undefined : x.id, name: x.name || nameOf(cat, x.id),
    chip: x.chip ? { text: x.chip, tone: 'good' } : undefined,
    value: x.priced && price(x.id) > 0 ? coins(price(x.id)) : undefined,
    text: x.text,
  }));
  items.push({ key: 'pearls', icon: 'ENDER_PEARL', name: tx`Жемчуг за место по урону`, text: tx`Гарантированно, сверх остатка вклада.`,
    facts: PEARLS.map(([place, ep, eep]) => [place, eep ? tx`${ep} Ender Pearl и ${eep} Enchanted Ender Pearl` : tx`${ep} Ender Pearl`]) });
  return { type: 'tiles', size: 'sm', items };
}

/** Откуда Summoning Eye: мобы и шансы из справочника + Draconic Altar и шанс Superior от рекомбобулированных глаз */
export function eyeSourcesView(ctx, { zc, eyePrice }) {
  const cat = ctx.catalog;
  const srcs = (card(cat, 'SUMMONING_EYE')?.sources || []).map(k => cat.sources?.[k]).filter(s => s?.kind === 'drop' && s.by);
  if (!srcs.length) return null;
  const mobs = srcs.map(s => ({ s, n: cat.nodes?.[`mob:${s.by}`] })).sort((a, b) => b.s.chance - a.s.chance || (a.n?.level || 0) - (b.n?.level || 0));
  const items = mobs.map(({ s, n }) => {
    const special = s.by === 'ZEALOT_SPECIAL_MONSTER';
    return {
      key: s.by, icon: 'SUMMONING_EYE', name: n?.title || n?.name || s.by,
      sub: [n?.level ? tx`ур. ${n.level}` : '', (n?.zones || []).join(', ')].filter(Boolean).join(' · ') || undefined,
      value: special ? tx`100%` : pct(s.chance),
      chip: special ? { text: tx`главный способ`, tone: 'good' } : s.req ? { text: s.req, tone: 'muted' } : undefined,
      text: special ? tx`Выходит после убийства Zealot: у тебя примерно 1 из ${num(zc.oneIn)}. Глаз получает тот, кто его вызвал.` : undefined,
    };
  });
  items.push({ key: 'altar', icon: 'SUPERIOR_DRAGON_CHESTPLATE', name: 'Draconic Altar', sub: 'Void Slate', value: pct(ALTAR.eye * ALTAR.bonus),
    text: tx`Жертва части Dragon Armor: бонус срабатывает в ${pct(ALTAR.bonus)} случаев, глаз в нём ${pct(ALTAR.eye)}. За Aspect of the Dragons ${pct(ALTAR.aotd)}, за броню Ender 1%.` });
  return { type: 'tiles', size: 'sm', items,
    head: [...(eyePrice > 0 ? [{ label: tx`Summoning Eye на Bazaar`, value: coins(eyePrice) }] : []), { label: tx`Нужно на дракона`, value: tx`8 на всех` }] };
}

/** Шанс Superior от рекомбобулированных глаз в алтаре */
export function superiorView() {
  return { type: 'tiles', size: 'sm', items: RECOMB_SUPERIOR.map(([n, p]) => ({ key: `r${n}`, icon: n ? 'RECOMBOBULATOR_3000' : 'SUMMONING_EYE', name: n ? tx`${n} из 8 глаз с Recombobulator` : tx`Обычные глаза`, value: pct(p), state: n === 8 ? 'done' : undefined })) };
}

/** Удача игрока на драконах плитками */
export function luckView({ luck, mfGear, best, zc, eyesPerHour }) {
  const f1 = x => x.toLocaleString('ru-RU', { maximumFractionDigits: 1 });
  return { type: 'tiles', size: 'sm', items: [
    { key: 'mf', name: 'Magic Find', value: num(mfGear), text: tx`Со страницы «Снаряжение». Шансы главного дропа ${mult(1 + mfGear / 100)}.` },
    { key: 'best', name: tx`Bestiary «Dragon»`, value: tx`${best.tier} из ${best.max}`, state: best.mf ? 'done' : undefined,
      chip: best.mf ? { text: tx`+${best.mf} Magic Find`, tone: 'good' } : { text: tx`+45 с 15 уровня`, tone: 'muted' },
      text: tx`Убито драконов: ${num(best.kills)}.${best.next ? tx` Следующий уровень на ${num(best.next)}.` : ''} На 20 уровне +60, на 25 уровне +75.` },
    { key: 'sum', name: tx`Итого на драконов`, value: num(luck.mf), text: tx`Броня, Aspect of the Dragons, Dragon Claw и Dragon Horn: ${mult(1 + luck.mf / 100)}.` },
    { key: 'pl', name: 'Pet Luck', value: num(luck.pl), text: tx`Питомец Ender Dragon: ${mult(1 + (luck.mf + luck.pl) / 100)} вместе с Magic Find.` },
    { key: 'eyes', icon: 'SUMMONING_EYE', name: tx`Глаз с Zealot в час`, value: tx`${f1(eyesPerHour[0])}–${f1(eyesPerHour[1])}`, text: tx`При 500–900 Zealot в час и шансе 1 из ${num(zc.oneIn)}.` },
  ] };
}

/** Что повышает шанс Special Zealot: множители по вики, ✓ на том, что у игрока уже есть */
export function zealotView({ zc, guest }) {
  const one = m => tx`1 из ${(ZEALOT.base / m).toLocaleString('ru-RU', { maximumFractionDigits: 0 })}`;
  const rows = [
    { key: 'bruiser', icon: 'SUMMONING_EYE', name: 'Zealot Bruiser', value: mult(1.105), text: tx`В Zealot Bruiser Hideout шанс ${one(1.105)}, но у них больше HP.` },
    { key: 'ender', icon: 'ENDERMAN;4', open: 'ENDERMAN;4', name: tx`Enderman Legendary 100 уровня`, value: mult(1.25), own: zc.ender, text: tx`Шанс ${one(1.25)}.` },
    { key: 'zealuck', icon: 'ESSENCE_DRAGON', name: tx`Перк Zealuck I–V`, value: tx`${mult(1.02)}–${mult(1.1)}`, own: zc.zealuck >= 5,
      chip: guest ? undefined : { text: tx`у тебя ${zc.zealuck} из 5`, tone: zc.zealuck >= 5 ? 'good' : 'warn' }, text: tx`Покупается за Dragon Essence в Essence Shop. На V уровне ${one(1.1)}.` },
    { key: 'track', name: 'Tracking', value: tx`+1% за очко`, text: tx`Стат выслеживания редких мобов: 5 Tracking дают +5% к шансу.` },
    { key: 'pity', name: 'Pity', value: tx`растёт`, text: tx`Чем дольше не выходит Special Zealot, тем выше шанс. Точные числа вики не называет.` },
  ];
  return { type: 'tiles', size: 'sm', items: rows.map(({ own, ...r }) => ({ ...r, ...(own && !guest ? { state: 'done', chip: r.chip || { text: tx`есть`, tone: 'good' } } : {}) })),
    head: guest ? [] : [{ label: tx`Твой шанс`, value: tx`1 из ${num(zc.oneIn)}`, tone: 'good' }] };
}

const STAT_RU = { health: 'Health', defense: 'Defense', strength: 'Strength', critical_damage: 'Crit Damage', critical_chance: 'Crit Chance', intelligence: 'Intelligence', walk_speed: 'Speed', attack_speed: 'Bonus Attack Speed' };

/** Броня семи драконов из справочника: статы сета, бонус, требования, цена сета и крафт из 240 фрагментов */
export function armorView(ctx, { price, kills = {}, guest = false }) {
  const cat = ctx.catalog;
  if (!cat?.items) return null;
  const items = DRAGONS.map(d => {
    const parts = SLOTS.map(s => card(cat, `${d.set}_${s}`)).filter(Boolean);
    if (!parts.length) return null;
    const stats = {};
    for (const p of parts) for (const [k, v] of Object.entries(p.stats || {})) stats[k] = (stats[k] || 0) + v;
    const frags = parts.reduce((s, p) => s + ((p.sources || []).map(k => cat.sources?.[k]).find(x => x?.kind === 'craft')?.inputs?.[0]?.count || 0), 0);
    const setP = parts.reduce((s, p) => s + price(p.id), 0);
    const fragP = frags * price(fragId(d.key));
    const own = guest ? 0 : parts.filter(p => ctx.has?.(p.id)).length;
    const bonus = parts.map(p => (p.abilities || []).find(a => a.kind === 'full_set')).find(Boolean);
    const req = [...new Set(parts.flatMap(p => (p.requires || []).map(r => r.text)))];
    return {
      key: d.key, icon: `${d.set}_CHESTPLATE`, open: `${d.set}_CHESTPLATE`, name: tx`${d.name} Dragon Armor`,
      sub: STAGE_RU[stageOf(cat, `${d.set}_CHESTPLATE`)] || undefined,
      ...(own >= 4 ? { state: 'done', chip: { text: tx`весь сет есть`, tone: 'good' } } : own ? { chip: { text: tx`${own} из 4`, tone: 'warn' } } : kills[d.key] ? { chip: { text: tx`убит ${num(kills[d.key])} ${plural(kills[d.key], 'раз', 'раза', 'раз')}`, tone: 'muted' } } : {}),
      value: setP > 0 ? coins(setP) : undefined,
      facts: [
        [tx`Статы сета`, Object.entries(stats).filter(([, v]) => v).map(([k, v]) => `${STAT_RU[k] || k} ${num(v)}`).join(', ')],
        ...(bonus ? [[bonus.name, bonus.desc]] : []),
        ...(frags ? [[tx`Крафт`, fragP > 0 ? tx`${frags} ${nameOf(cat, fragId(d.key))}, ~${coins(fragP)}` : tx`${frags} ${nameOf(cat, fragId(d.key))}`]] : []),
        ...(req.length ? [[tx`Носить`, req.join(', ')]] : []),
      ],
      items: parts.map(p => p.id),
    };
  }).filter(Boolean);
  return items.length ? { type: 'tiles', items } : null;
}

const GEAR = new Set(['weapon', 'armor', 'accessory', 'equipment', 'pet', 'tool']);
/** Материалы с драконов и The End, из которых что-то делают */
export const DRAGON_MATS = [...DRAGONS.map(d => fragId(d.key)), 'SUMMONING_EYE', 'DRAGON_CLAW', 'DRAGON_HORN', 'DRAGON_SCALE', 'CRYSTAL_FRAGMENT', 'RITUAL_RESIDUE', 'ENCHANTED_ENDER_PEARL'];

/** «Куда идёт дроп»: карточка на материал — что из него крафтят, сколько нужно и этап вещи */
export function dragonUsesView(ctx) {
  const cat = ctx.catalog;
  if (!catIndex(cat)) return null;
  const items = dropUsesBy(cat, DRAGON_MATS).map(({ id, uses }) => {
    const list = uses.map(u => ({ ...u, st: stageOf(cat, u.id) })).sort((a, b) => STAGES.indexOf(a.st) - STAGES.indexOf(b.st) || nameOf(cat, a.id).localeCompare(nameOf(cat, b.id)));
    const kind = card(cat, id)?.kind;
    return {
      key: id, icon: id, open: id, name: nameOf(cat, id), sub: kind === 'reforge_stone' ? tx`камень для reforge` : undefined,
      facts: list.slice(0, 6).map(u => [nameOf(cat, u.id), [tx`нужно ${num(u.count)}`, u.through ? tx`через ${nameOf(cat, u.through)}` : '', STAGE_RU[u.st] || ''].filter(Boolean).join(' · ')]),
      hint: list.length > 6 ? tx`и ещё ${list.length - 6}` : '',
      items: list.slice(0, 8).map(u => u.id),
    };
  });
  return items.length ? { type: 'tiles', items, show: 9 } : null;
}

/** «Путь по этапам»: броня драконов, оружие и аксессуары из их дропа, луки и питомцы The End */
export function dragonStages(ctx, { combat = null, guest = false }) {
  const cat = ctx.catalog;
  if (!cat?.items) return null;
  const made = dropUsesBy(cat, DRAGON_MATS).flatMap(x => x.uses.map(u => u.id)).filter(id => GEAR.has(card(cat, id)?.kind));
  const ids = [...DRAGONS.flatMap(d => SLOTS.map(s => `${d.set}_${s}`)), 'ASPECT_OF_THE_DRAGON', 'ASPECT_OF_THE_END', 'DRAGON_SHORTBOW', 'JUJU_SHORTBOW', 'TERMINATOR', 'END_STONE_BOW',
    'ENDER_DRAGON;3', 'ENDER_DRAGON;4', 'ENDERMAN;4', 'ENDERMITE;5', ...made];
  const here = guest || combat == null ? null : hereByLevel(combat, [11, 19, 29, 44]);
  return stagesView(ctx, ids, { here, hereLabel: here ? tx`по Combat ${combat}` : '', kinds: ['weapon', 'armor', 'accessory', 'equipment', 'pet'] });
}

/** Атаки дракона и кристаллы: что делает и как не умереть */
export function fightView() {
  return { type: 'tiles', size: 'sm', items: [
    ...ATTACKS.map((a, i) => ({ key: `a${i}`, name: a.name, value: a.dmg, text: a.text })),
    { key: 'crystal', icon: 'CRYSTAL_FRAGMENT', open: 'CRYSTAL_FRAGMENT', name: 'Ender Crystal', value: tx`+${String(CRYSTALS.heal).replace('.', ',')}% HP в секунду`,
      text: tx`В начале боя встают ${CRYSTALS.count} кристаллов и лечат дракона, пока он в ${CRYSTALS.range} блоках. Разбитый даёт Crystal Fragment и ${num(CRYSTALS.damage)} урона в зачёт, возвращается через 1–2 минуты, не больше ${CRYSTALS.respawns} раз.` },
  ] };
}

/** Draconic Altar: сколько Dragon Essence за часть брони и что в бонусе */
export function altarView(ctx, { price }) {
  const ess = price('ESSENCE_DRAGON');
  return { type: 'tiles', size: 'sm',
    head: [{ label: tx`Бонус срабатывает`, value: pct(ALTAR.bonus) }, { label: tx`С Endermite Mythic`, value: tx`до ${pct(ALTAR.bonus + 0.1)}` }, { label: tx`Superior`, value: tx`Essence вдвое больше` }],
    items: [
      ...SLOTS.map(s => ({ key: s, icon: `SUPERIOR_DRAGON_${s}`, name: tx`Dragon ${SLOT_RU[s]}`, value: tx`${ALTAR.essence[s]} Dragon Essence`, text: ess > 0 ? tx`Essence на ~${coins(ALTAR.essence[s] * ess)}.` : undefined })),
      { key: 'bonus', icon: 'RITUAL_RESIDUE', name: tx`Бонус за часть брони`, facts: ALTAR.rolls.map(([n, p]) => [n, pct(p)]) },
    ] };
}
