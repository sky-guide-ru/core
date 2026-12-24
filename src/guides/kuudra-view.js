// «Шаблон гайда v1» для Kuudra: тиры, лут платного сундука, ключи, броня, звёзды и доход — из справочника
// (источники kuudra_chest, npc_shop, craft, drop; рёбра kuudra:<тир> requires; звёзды и prestige из карточек брони).
// Заходы, репутация, броня и ключи игрока — из профиля. Фазы боя, мобы волн и Perk Shop — статично с вики
// (страницы Kuudra и Kuudra/Perk Shop, сверено 05.12.2026): в API и NEU этих данных нет.
// Без справочника каждая функция возвращает null, и гайд показывает прежние таблицы.
import { tx } from '../../i18n/msg.js';
import { num, fmtCoins, plural } from './combat/util.js';
import { card, nameOf, stageOf, noMarket, stagesView, dropUsesBy, STAGES } from './catalog-kit.js';
import { lootPrice, sellValue, buyCost } from './dungeon-view.js';
import { KUUDRA_TIERS, KUUDRA_SETS } from './combat/data.js';
import { KUUDRA_PRESTIGE, KUUDRA_RUN_FACTS, kuudraKeyOffer } from '../catalog/armor.js';
import { factionRep } from './crimson-data.js';
import { hitGain } from '../calc/power.js';
import { paidChest, mergeDrops } from '../market/drop-income.js';

const n = v => Number(v || 0);
const GEAR = new Set(['weapon', 'armor', 'accessory', 'equipment', 'pet']);
const STAGE_RU = { novice: 'Начало', early: 'Ранняя', mid: 'Середина', late: 'Поздняя', endgame: 'Endgame' };
const pct = ch => tx`${String(+(ch * 100).toFixed(ch < 0.01 ? 3 : 2)).replace('.', ',')}%`;
const coins = v => tx`${v < 0 ? '−' : ''}${fmtCoins(Math.abs(Math.round(v)))}`;
const cap = s => s[0] + s.slice(1).toLowerCase();

// Тиры (вики, Kuudra): опыт SkyBlock за первую победу, секунд на волну, очки Kuudra Collection, сколько фаз в бою — справочник, catalog/armor.js
export const TIER_FACTS = KUUDRA_RUN_FACTS;

const memo = new WeakMap();
/**
 * Тиры из справочника: лут платного сундука, Crimson Essence за сундук и вещи, которые можно носить после победы.
 * rolls — все выпадения вещи по слотам платного сундука [{ slot, chance, count, countMax? }], без slot — лежит всегда.
 * reqItem — вещь, без которой дропа нет (Kuudra Mandible).
 * → Map 'basic' → { key, loot[{ id, chance, count, rolls, reqItem }], essence{ min, max, paid, rolls }, wear[id] }
 */
export function kuudraIndex(cat) {
  if (!cat?.sources) return null;
  let ix = memo.get(cat);
  if (ix) return ix;
  ix = new Map(KUUDRA_TIERS.map(t => [t.key, { key: t.key, loot: [], essence: null, wear: [] }]));
  for (const s of Object.values(cat.sources)) {
    if (s.kind !== 'kuudra_chest') continue;
    const t = ix.get(String(s.where || '').replace(/^kuudra:/, ''));
    if (!t) continue;
    // Essence: бесплатный сундук даёт min–max, платный — ещё paid гарантированно (у источника count…countMax — сумма за забег)
    if (s.output === 'ESSENCE_CRIMSON') t.essence = { min: n(s.count), max: n(s.countMax || s.count) - n(s.paid), paid: n(s.paid), rolls: s.slots || [] };
    else t.loot.push({ id: s.output, chance: n(s.chance), count: n(s.count) || 1, countMax: n(s.countMax) || n(s.count) || 1, rolls: s.slots || null, ...(s.reqItem ? { reqItem: s.reqItem } : {}) });
  }
  for (const e of cat.edges || []) {
    if (e.type !== 'requires' || !/^kuudra:/.test(e.from) || !/^item:/.test(e.to)) continue;
    ix.get(e.from.slice(7))?.wear.push(e.to.slice(5));
  }
  if (![...ix.values()].some(t => t.loot.length)) ix = null;
  memo.set(cat, ix);
  return ix;
}

const kindOf = (cat, id) => card(cat, id)?.kind;
/** Заметный лут тира: снаряжение и редкие вещи, дорогое первым; обычные книги и шарды — в конце */
function notable(ctx, t) {
  const cat = ctx.catalog;
  const market = !noMarket(ctx);
  return t.loot.map(l => ({ ...l, price: market ? lootPrice(ctx, l.id) : 0, gear: GEAR.has(kindOf(cat, l.id)), filler: ['enchant_book', 'shard'].includes(kindOf(cat, l.id)) && l.chance >= 0.03 }))
    .sort((a, b) => Number(a.filler) - Number(b.filler) || b.price - a.price || Number(b.gear) - Number(a.gear) || a.chance - b.chance);
}

/** Цена ключа тира у Emissary фракции: монеты со скидкой за репутацию и вещи (catalog/armor.js), сумма по живым ценам (null, если чего-то нет на рынке) */
export function keyCost(ctx, t, faction) {
  const s = kuudraKeyOffer(t.key, faction, factionRep(ctx.m?.crimson, faction));
  const inputs = s.inputs.map(i => ({ ...i, price: noMarket(ctx) ? 0 : buyCost(ctx, i.id) }));
  const priced = inputs.every(i => i.price > 0);
  return {
    npc: s.npc, coins: s.coins, pct: s.pct, inputs,
    total: priced ? s.coins + inputs.reduce((a, i) => a + i.count * i.price, 0) : null,
    text: [...inputs.map(i => tx`${num(i.count)} ${nameOf(ctx.catalog, i.id)}`), tx`${fmtCoins(s.coins)} монет${s.pct ? tx` (скидка ${s.pct}%)` : ''}`].join(' + '),
  };
}

/** Броня Kuudra у игрока по семействам: самый слабый тир среди частей, сколько частей и звёзды */
export function kuudraArmor(ctx) {
  const out = {};
  for (const s of KUUDRA_SETS) {
    const slots = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(p => {
      for (let i = KUUDRA_TIERS.length - 1; i >= 0; i--) {
        const list = ctx.owned?.get(`${KUUDRA_TIERS[i].prefix}${s.base}_${p}`) || [];
        if (list.length) return { tier: i, stars: Math.max(0, ...list.map(it => it.stars || 0)) };
      }
      return null;
    });
    const have = slots.filter(Boolean);
    if (!have.length) continue;
    const tier = Math.min(...have.map(x => x.tier));
    out[s.base] = { tier, top: Math.max(...have.map(x => x.tier)), base: tx`${KUUDRA_TIERS[tier].prefix}${s.base}`, pieces: have.length, stars: slots.map(x => x?.stars || 0), mixedTiers: new Set(have.map(x => x.tier)).size > 1 };
  }
  return out;
}

/** «В цифрах»: кольцо репутации, фракция, заходы, лучший тир, очки Kuudra Collection */
export function kuudraStatsView({ rep, faction, k, highest, nextTier }) {
  const total = KUUDRA_TIERS.reduce((s, t) => s + n(k[t.key]), 0);
  const points = KUUDRA_TIERS.reduce((s, t) => s + n(k[t.key]) * TIER_FACTS[t.key].points, 0);
  const prev = nextTier ? KUUDRA_TIERS[Math.max(0, KUUDRA_TIERS.indexOf(nextTier) - 1)].rep : 12000;
  return {
    type: 'stats', label: tx`репутация`,
    level: { value: rep, max: 12000, progress: nextTier && nextTier.rep > prev ? Math.max(0, Math.min(1, (rep - prev) / (nextTier.rep - prev))) : 1, hint: nextTier ? tx`до Kuudra ${nextTier.name} ещё ${num(nextTier.rep - rep)}` : tx`все тиры открыты` },
    facts: [],
    rods: [],
    tiles: [
      { key: 'faction', label: tx`фракция`, text: faction || '—', sub: faction ? tx`тиры открывает репутация любой фракции` : tx`выбирается по квесту Elle` },
      { key: 'runs', label: tx`побед над Kuudra`, value: total, sub: highest != null ? tx`лучший тир: ${KUUDRA_TIERS[highest].name}` : tx`первый заход — по квесту Elle` },
      { key: 'coll', label: tx`очков Kuudra Collection`, value: points, sub: tx`Basic даёт 1 очко, Infernal — 5` },
    ],
  };
}

/** Тиры карточками: вход, волны, опыт, ключ, твои заходы; «Лут сундука» раскрывается */
export function tiersView(ctx, { k = {}, waves = {}, rep = 0, combat = 0, faction = null, isOpen, nextTierI = -1 }) {
  const cat = ctx.catalog;
  const ix = kuudraIndex(cat);
  if (!ix) return null;
  const guest = !!ctx.m?.guest;
  const items = KUUDRA_TIERS.map((t, i) => {
    const tf = TIER_FACTS[t.key];
    const data = ix.get(t.key);
    const runs = n(k[t.key]);
    const open = isOpen(i);
    const top = notable(ctx, data);
    const key = keyCost(ctx, t, faction);
    const prev = KUUDRA_TIERS[i - 1];
    const entry = i === 0 ? tx`Elle отводит к Kuudra по основному квесту` : i === 1 ? tx`${num(t.rep)} репутации, основной квест и победа на ${prev.name}` : tx`${num(t.rep)} репутации и победа на ${prev.name}`;
    const state = guest ? undefined : runs ? 'done' : i === nextTierI && open ? 'next' : open ? undefined : 'off';
    const chip = guest ? null
      : runs ? { text: tx`пройден ${num(runs)}`, tone: 'good' }
        : i === nextTierI && open ? { text: 'следующий', tone: 'warn' }
          : open ? { text: 'открыт', tone: 'muted' }
            : { text: rep < t.rep ? tx`ещё ${num(t.rep - rep)} реп.` : prev ? tx`сначала ${prev.name}` : tx`квест Elle`, tone: 'muted' };
    return {
      key: t.key, name: tx`Kuudra ${t.name}`, icon: t.keyId, chip, state,
      sub: tx`${tf.phases} ${plural(tf.phases, 'фаза', 'фазы', 'фаз')} · волна мобов каждые ${tf.wave} с`,
      facts: [
        [tx`Вход`, entry],
        [tx`Броня тира`, tx`Combat ${t.combat}${!guest && combat < t.combat ? tx` (у тебя ${combat})` : ''}`],
        ...(data.essence ? [[tx`Crimson Essence`, tx`${data.essence.min === data.essence.max ? num(data.essence.min) : tx`${num(data.essence.min)}–${num(data.essence.max)}`} в бесплатном сундуке${data.essence.paid ? tx`, ещё ${num(data.essence.paid)} в платном` : ''}`]] : []),
        ...(key ? [[tx`Ключ`, key.total ? tx`~${fmtCoins(Math.round(key.total))}` : key.text]] : []),
        [tx`Первая победа`, tx`+${tf.sbxp} SkyBlock XP`],
        ...(!guest && waves[t.key] ? [[tx`Твоя лучшая волна`, String(waves[t.key])]] : []),
      ],
      items: top.filter(l => !l.filler).slice(0, 7).map(l => l.id),
      ...(top.length ? { more: { label: tx`Лут платного сундука (${top.length})`, note: tx`Шанс — на один платный сундук этого тира. Бесплатный сундук даёт только Crimson Essence.`,
        parts: top.slice(0, 16).map(l => ({ items: [l.id], title: nameOf(cat, l.id), text: [l.chance >= 1 ? tx`всегда` : tx`шанс ${pct(l.chance)}`, l.countMax > l.count ? tx`${l.count}–${l.countMax} шт.` : l.count > 1 ? tx`${l.count} шт.` : '', l.reqItem ? tx`только после ${nameOf(cat, l.reqItem)}` : '', l.price ? tx`цена ~${fmtCoins(l.price)}` : ''].filter(Boolean).join(' · ') })) } } : {}),
    };
  });
  return { type: 'tiles', size: 'sm', items };
}

// Фазы боя (вики, Kuudra → Boss Fight)
const PHASES = [
  ['1. Crates', null, 'Лавовой удочкой вылови из лавы Supply Crates и отнеси в центр арены. У ящика нужно стоять на месте, пока шкала не дойдёт до 100%.', 'Нет удочки — Elle’s Lava Rod продаётся в Perk Shop. Ускоряют перк Steady Hands и Kuudra’s Kidney, Lung или Heart в Accessory Bag.'],
  ['2. Ballista', null, 'Собери Ballista из принесённых припасов: Sneak и левый клик по кучам на земле. Мобы и щупальца сбивают прогресс стройки.', 'Ускоряет перк Ballista Mechanic. Часть команды в это время держит мобов.'],
  ['3. Fuel', null, 'Вылови 4 Fuel Cells и заряди Ballista, затем стреляй по Kuudra.', 'С тира Burning сначала нужно оглушить Kuudra, иначе урона почти нет и он уходит под лаву.'],
  ['4. Stomach', 'с Burning', 'Залети в желудок Kuudra пушкой Human Cannonball или встань в Consumption Zone. Внутри разбей сферы киркой: это оглушает Kuudra.', 'Нет кирки — Elle’s Pickaxe есть в Perk Shop. С Pickobulus в Heart of the Mountain сферы ломаются сразу.'],
  ['5. Lair', 'только Infernal', 'На 25% здоровья арена рушится в нижнее логово. Уклоняйся от щупалец и бей голову Kuudra до конца.', 'Смерть здесь окончательная: поднять игрока может только напарник с маршрутом Support, за Tokens.'],
];
export function phasesView() {
  return { type: 'tiles', items: PHASES.map(([name, when, text, hint], i) => ({ key: `p${i}`, name, chip: when ? { text: when, tone: 'warn' } : null, text, hint })) };
}

// Мобы боя (вики, Kuudra → Kuudra Mobs): с какой волны появляется, сколько Tokens даёт, чем опасен
const MOBS = [
  ['Kuudra Follower', 1, 4, 'Обычный боец, идёт толпой.'],
  ['Kuudra Landmine', 1, 3, 'После смерти роняет TNT.'],
  ['Inferno Magma Cube', 1, 6, 'Обычный моб первых волн.'],
  ['Kuudra Berserker', 2, 8, 'После смерти появляется Explosive Imp.'],
  ['Blight', 3, 4, 'В красной фазе уязвим только для игроков Crowd Control с перком Blight Slayer.'],
  ['Kuudra Knocker', 4, 10, 'Сильно отбрасывает и сбивает игроков с пушек.'],
  ['Wandering Blaze', 5, 5, 'Бьёт сильнее с каждым попаданием и игнорирует неуязвимость после удара.'],
  ['Dropship', 5, 150, 'Летит к центру и сбрасывает TNT по всей команде. От пушек получает в 1,5 раза больше урона, сбитый TNT не сбрасывает.'],
  ['Kuudra Slasher', 6, 20, 'Прыгает по платформе, место приземления видно по кругу частиц. Иногда телепортируется.'],
  ['Wither Sentry', 7, 10, 'Вызывает черепа вокруг себя. Неуязвим для стрел и магии: только ближний бой.'],
  ['Magma Follower', 8, 4, 'Несколько штук сливаются в Omegagma.'],
  ['Blazing Golem', 16, 50, 'Кидает взрывающиеся блоки и прыгает на игроков, место удара видно по кольцу частиц.'],
  ['Chaosmite', 35, 20, 'Убитого им игрока поднимает только напарник с маршрутом Support.'],
  ['Omegagma', null, 100, 'Появляется из слившихся Magma Follower. Взрывается и бьёт тех, кто на него смотрит.'],
  ['Explosive Imp', null, 6, 'Появляется из убитого Kuudra Berserker, взрывается при смерти.'],
  ['Magma Bacteria', null, 15, 'Только в желудке Kuudra: сильно бьёт и отбрасывает.'],
  ['Kuudra Tentacle', null, 50, 'Возрождается. Удар по арене бьёт всех в подсвеченной зоне и сбивает стройку Ballista.'],
];
export function mobsView(ctx) {
  const cat = ctx.catalog;
  const byName = new Map(Object.values(cat?.nodes || {}).filter(x => x.kind === 'mob' && x.island === 'kuudra').map(x => [x.name, x]));
  return {
    type: 'tiles', size: 'sm', show: 9,
    items: MOBS.map(([name, wave, tokens, text]) => {
      const mob = byName.get(name);
      return { key: name, name, sub: [wave ? tx`с волны ${wave}` : tx`появляется по событию`, mob?.level ? tx`уровень ${mob.level}` : ''].filter(Boolean).join(' · '), chip: { text: tx`${tokens} Tokens`, tone: tokens >= 50 ? 'good' : 'muted' }, text };
    }),
  };
}

// Perk Shop (вики, Kuudra/Perk Shop): четыре маршрута, перки покупаются за Tokens прямо во время боя
const ROUTES = [
  ['Cannoneer', 'Пушки и Ballista: главный урон по Kuudra, щупальцам и Dropship.', ['Accelerated Shot — ядра летят быстрее', 'Blast Radius — шире взрыв ядра', 'Cannon Proficiency — больше урона ядром', 'Multi-Shot — несколько ядер за выстрел', 'Rapid Fire — меньше перезарядка', 'Steady Aim — больше урона Ballista по Kuudra']],
  ['Crowd Control', 'Зачистка мобов вокруг стройки.', ['Sweeping Edge — удар задевает всех в 5 блоках', 'Freezing Touch — шанс заморозить мобов в 8 блоках на 4 с', 'Bonus Damage — больше урона по мобам Kuudra', 'Antibiotic — меньше урона от Magma Bacteria', 'Blight Slayer — урон по Blight в красной фазе']],
  ['Specialist', 'Ящики, стройка и желудок: ускоряет сам заход.', ['Steady Hands — быстрее достаёшь припасы из лавы', 'Ballista Mechanic — быстрее строишь Ballista', 'Bomberman — больше урона Kuudra взрывчаткой', 'Mining Frenzy — быстрее ломаешь сферы в желудке']],
  ['Support', 'Держит команду живой, на Infernal поднимает павших.', ['Healing Aura — лечит напарников в 8 блоках', 'Mana Aura — ускоряет Mana Regen команды в 35 блоках', 'Protective Aura — меньше урона напарникам в 20 блоках', 'Faster Respawn — команда быстрее возрождается']],
];
export function perksView() {
  return { type: 'tiles', items: ROUTES.map(([name, text, list]) => ({ key: name, name, text, list })) };
}

/** Ключи: цена у Emissary своей фракции по живым ценам, репутация (нужна именно с ней), крафт из младших, шанс с мини-босса */
export function keysView(ctx, { faction = null }) {
  const cat = ctx.catalog;
  if (!kuudraIndex(cat)) return null;
  const guest = !!ctx.m?.guest;
  const rep = factionRep(ctx.m?.crimson, faction);
  const items = KUUDRA_TIERS.map((t, i) => {
    const c = card(cat, t.keyId);
    if (!c) return null;
    const src = (c.sources || []).map(id => cat.sources[id]).filter(Boolean);
    const cost = keyCost(ctx, t, faction);
    const craft = src.find(s => s.kind === 'craft');
    const drops = src.filter(s => s.kind === 'drop' && s.chance);
    const mini = drops.filter(s => /_MINIBOSS$/.test(s.by)).map(s => s.chance);
    const magma = drops.find(s => s.by === 'MAGMA_CUBE_BOSS');
    const have = (ctx.owned?.get(t.keyId) || []).reduce((a, it) => a + n(it.count || 1), 0);
    const locked = !guest && rep < t.rep;
    return {
      open: t.keyId, key: t.keyId, icon: t.keyId, name: nameOf(cat, t.keyId), sub: tx`для сундука Kuudra ${t.name}`,
      chip: guest ? null : have ? { text: tx`у тебя ${num(have)}`, tone: 'good' } : !faction ? { text: 'нужна фракция', tone: 'muted' } : locked ? { text: tx`с ${num(t.rep)} реп.`, tone: 'muted' } : { text: 'можно купить', tone: 'warn' },
      state: guest ? undefined : !faction || locked ? 'off' : undefined,
      facts: [
        ...(cost ? [[tx`У Emissary`, cost.text]] : []),
        ...(cost?.total ? [[tx`Всего по ценам`, tx`~${fmtCoins(Math.round(cost.total))}`]] : []),
        ...(i > 0 ? [[tx`Репутация`, num(t.rep)]] : []),
        ...(craft ? [[tx`Крафт`, craft.inputs.map(x => tx`${x.count} × ${nameOf(cat, x.id)}`).join(' + ')]] : []),
        ...(mini.length ? [[tx`С мини-босса`, tx`${pct(Math.max(...mini))}${magma ? tx`, Magma Boss ${pct(magma.chance)}` : ''}`]] : []),
        ...(src.some(s => s.kind === 'fishing') ? [[tx`Fishing в лаве`, tx`сокровище Crimson Isle`]] : []),
      ],
    };
  }).filter(Boolean);
  return items.length ? { type: 'tiles', size: 'sm', items } : null;
}

// Кому подходит комплект (вики, страницы брони Kuudra)
const SET_TEXT = {
  CRIMSON: 'Ближний бой: стаки Dominus за удары мечом усиливают урон.',
  TERROR: 'Лук: стаки Hydra Strike за попадания стрелами.',
  AURORA: 'Маг: стаки Arcane Energy за урон способностями.',
  FERVOR: 'Танк: стаки Fervor за атаки, урон удара о землю растёт от здоровья и защиты.',
  HOLLOW: 'Поддержка: стаки Spirit копятся от атак игроков рядом.',
};
// Чем меряем сет и с каким сетом Wither той же роли сравниваем. Числа — сумма четырёх частей из справочника, без звёзд и бонусов сетов
const SET_VS = {
  CRIMSON: { stats: ['strength', 'critical_damage'], unit: 'Strength + Crit Damage', rival: 'POWER_WITHER', rivalName: "Necron's Armor", hit: true },
  TERROR: { stats: ['critical_damage'], unit: 'Crit Damage', note: 'Strength у сета нет: урон стрел поднимают стаки Hydra Strike, по статам с Necron\'s Armor его не сравнить.' },
  AURORA: { stats: ['intelligence'], unit: 'Intelligence', rival: 'WISE_WITHER', rivalName: "Storm's Armor" },
  FERVOR: { stats: ['health', 'defense'], unit: 'Health / Defense', each: true, rival: 'TANK_WITHER', rivalName: "Goldor's Armor" },
  HOLLOW: { stats: ['intelligence', 'mending'], unit: 'Intelligence / Mending', each: true, note: 'У сетов Wither нет Mending: это отдельная роль поддержки.' },
};
const SLOTS4 = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
const setSum = (cat, base, keys) => keys.map(k => Math.round(SLOTS4.reduce((a, sl) => a + n(card(cat, `${base}_${sl}`)?.stats?.[k]), 0)));
/** С какого тира сет Kuudra обгоняет сет Wither своей роли по статам: индекс тира или −1 */
export function kuudraOvertakes(cat, base) {
  const v = SET_VS[base];
  if (!v?.rival) return -1;
  const r = setSum(cat, v.rival, v.stats);
  if (!r.some(Boolean)) return -1;
  const total = x => x.reduce((p, q) => p + q, 0);
  return KUUDRA_TIERS.findIndex(t => { const k = setSum(cat, `${t.prefix}${base}`, v.stats); return v.each ? k.every((x, i) => x > r[i]) : total(k) > total(r); });
}
/** Строки «статы сета» и «против сета Wither» для карточки комплекта. S — боевые статы игрока (для расчёта удара) */
function vsFacts(cat, base, S) {
  const v = SET_VS[base];
  if (!v) return [];
  const fmt = x => (v.each ? x.map(num).join(' / ') : num(x.reduce((p, q) => p + q, 0)));
  const first = setSum(cat, base, v.stats), last = setSum(cat, `${KUUDRA_TIERS.at(-1).prefix}${base}`, v.stats);
  if (!first.some(Boolean)) return [];
  const out = [[v.unit, tx`${fmt(first)} на Basic → ${fmt(last)} на Infernal`]];
  if (!v.rival) return [...out, [tx`Против сетов Wither`, v.note]];
  const over = kuudraOvertakes(cat, base);
  const r = setSum(cat, v.rival, v.stats);
  if (!r.some(Boolean)) return out;
  out.push([tx`Против ${v.rivalName} (${fmt(r)})`, over < 0 ? tx`по статам не обгоняет` : over === 0 ? tx`сильнее с первого тира` : tx`слабее до тира ${KUUDRA_TIERS[over - 1].name}, сильнее с ${KUUDRA_TIERS[over].name}`]);
  if (v.hit && S && over >= 0) {
    const d = x => ({ strength: x[0], crit_damage: x[1] });
    const k = setSum(cat, `${KUUDRA_TIERS[over].prefix}${base}`, v.stats);
    const g = (1 + hitGain(S, d(k))) / (1 + hitGain(S, d(r))) - 1;
    out.push([tx`С твоими статами`, tx`${KUUDRA_TIERS[over].name} бьёт на ${pct(g)} сильнее ${v.rivalName}`]);
  }
  return out;
}

/** Комплекты брони Kuudra: способность из справочника, лесенка тиров с отметкой своих частей, цена */
export function armorView(ctx, { armor = {}, mySet = null, S = null }) {
  const cat = ctx.catalog;
  if (!kuudraIndex(cat)) return null;
  const guest = !!ctx.m?.guest;
  const items = KUUDRA_SETS.map(s => {
    const chest = `${s.base}_CHESTPLATE`;
    const c = card(cat, chest);
    if (!c) return null;
    const a = armor[s.base];
    const price = noMarket(ctx) ? 0 : n(ctx.price(chest));
    const bonus = c.abilities?.[0]?.name || s.bonus;
    return {
      key: s.base, icon: chest, name: cap(s.base), sub: tx`бонус сета ${bonus}`,
      chip: !guest && a ? { text: tx`${KUUDRA_TIERS[a.tier].name} · ${a.pieces}/4`, tone: 'good' } : mySet === s ? { text: 'под твой класс', tone: 'warn' } : null,
      state: guest ? undefined : a ? 'done' : mySet === s ? 'next' : undefined,
      text: SET_TEXT[s.base] || '',
      facts: [
        ...(!guest && a ? [[tx`Звёзды`, a.stars.join(' / ')]] : []),
        ...(price ? [[tx`Нагрудник Basic`, tx`~${fmtCoins(price)}`]] : []),
        ...vsFacts(cat, s.base, guest ? null : S),
      ],
      path: KUUDRA_TIERS.map((t, i) => ({ id: `${t.prefix}${chest}`, name: tx`${t.name}`, tag: tx`Combat ${t.combat}`, own: (!guest && a && i <= a.top) || undefined })).filter(x => card(cat, x.id)),
    };
  }).filter(Boolean);
  return items.length ? { type: 'tiles', items } : null;
}

// Монеты за prestige (вики, страницы брони Kuudra): в API и NEU их нет — справочник, catalog/armor.js
const PRESTIGE_COINS = KUUDRA_PRESTIGE.map(p => p.coins);
/** Звёзды и prestige по тирам: Crimson Essence, Heavy Pearl и Kuudra Teeth на часть и на весь сет (карточки справочника) */
export function upgradesView(ctx, { armor = {}, mySet = null, combat = 0, done = null }) {
  const cat = ctx.catalog;
  if (!kuudraIndex(cat)) return null;
  const guest = !!ctx.m?.guest;
  const base = (mySet || KUUDRA_SETS[0]).base;
  const mine = armor[base];
  const essPrice = noMarket(ctx) ? 0 : n(ctx.price('ESSENCE_CRIMSON'));
  const items = KUUDRA_TIERS.map((t, i) => {
    const c = card(cat, `${t.prefix}${base}_CHESTPLATE`);
    if (!c?.stars?.length) return null;
    const sum = (list, key, id) => list.flat().filter(x => (key === 'essence' ? x.essence : x.item === id)).reduce((a, x) => a + n(x.amount), 0);
    const first = c.stars.slice(0, 10), extra = c.stars.slice(10);
    const ess = sum(first, 'essence'), pearls = sum(first, 'item', 'HEAVY_PEARL');
    const pr = c.prestige?.costs || [];
    const prEss = sum([pr], 'essence'), prTeeth = sum([pr], 'item', 'KUUDRA_TEETH');
    const next = KUUDRA_TIERS[i + 1];
    const here = !guest && mine && mine.tier === i;
    return {
      key: t.key, icon: `${t.prefix}${base}_CHESTPLATE`, name: next ? tx`${t.name} → ${next.name}` : tx`${t.name}: звёзды 11–15`,
      chip: here ? { text: 'твой тир', tone: 'warn' } : !guest && mine && mine.tier > i ? { text: 'пройдено', tone: 'good' } : null,
      state: here ? 'next' : !guest && mine && mine.tier > i ? 'done' : undefined,
      facts: [
        [tx`Звёзды 1–10`, tx`${num(ess)} Crimson Essence и ${pearls} Heavy Pearl на часть`],
        ...(next && prEss ? [[tx`Prestige в ${next.name}`, tx`${num(prEss)} Essence, ${prTeeth} Kuudra Teeth, ${fmtCoins(PRESTIGE_COINS[i])} монет`]] : []),
        ...(extra.length ? [[tx`Звёзды 11–15`, tx`${num(sum(extra, 'essence'))} Essence, ${sum(extra, 'item', 'HEAVY_PEARL')} Heavy Pearl, ${sum(extra, 'item', 'KUUDRA_TEETH')} Kuudra Teeth на часть`]] : []),
        ...(here ? (() => {
          // сколько звёзд и Essence осталось до 10★ на каждой из частей, что уже есть
          const left = mine.stars.filter(st => st < 10).reduce((a, st) => a + (10 - st), 0);
          const essLeft = mine.stars.reduce((a, st) => a + sum(first.slice(st), 'essence'), 0);
          const own = [[tx`Тебе до prestige`, left ? tx`ещё ${left} ${plural(left, 'звезда', 'звезды', 'звёзд')} на частях сета: ${num(essLeft)} Crimson Essence${essPrice ? tx` · ~${fmtCoins(Math.round(essLeft * essPrice))}` : ''}` : tx`все части на 10★, можно делать prestige`]];
          if (next) own.push([tx`Носить ${next.name}`, tx`Combat ${next.combat}: ${combat >= next.combat ? tx`есть` : tx`у тебя ${combat}`} · победа на Kuudra ${next.name}: ${done?.(i + 1) ? tx`есть` : tx`нет`}`]);
          return own;
        })() : []),
        [tx`На весь сет`, tx`${num((ess + prEss + sum(extra, 'essence')) * 4)} Crimson Essence${essPrice ? tx` · ~${fmtCoins(Math.round((ess + prEss + sum(extra, 'essence')) * 4 * essPrice))}` : ''}`],
      ],
      items: ['ESSENCE_CRIMSON', ...(pearls ? ['HEAVY_PEARL'] : []), ...(prTeeth || extra.length ? ['KUUDRA_TEETH'] : [])],
    };
  }).filter(Boolean);
  return items.length ? { type: 'tiles', size: 'sm', items } : null;
}

/** Путь по этапам: снаряжение из сундуков Kuudra, броня тиров и то, что крафтят из лута */
export function kuudraStages(ctx, { here, hereLabel }) {
  const cat = ctx.catalog;
  const ix = kuudraIndex(cat);
  if (!ix) return null;
  const loot = new Set([...ix.values()].flatMap(t => t.loot.map(l => l.id)));
  const ids = new Set([...loot, ...[...ix.values()].flatMap(t => t.wear)]);
  for (const u of dropUsesBy(cat, [...loot])) for (const x of u.uses) ids.add(x.id);
  return stagesView(ctx, [...ids], { here, hereLabel });
}

/** Сколько вещей справочника просят материал на звёзды или prestige */
function starUsers(cat, id) {
  const sets = new Set();
  for (const c of Object.values(cat.items || {})) {
    const uses = [...(c.stars || []).flat(), ...(c.prestige?.costs || [])].some(x => x.item === id || (x.essence && `ESSENCE_${x.essence}` === id));
    if (uses) sets.add(c.set || c.id);
  }
  return sets.size;
}

/** Куда идёт лут: на что тратятся материалы Kuudra — звёзды и prestige брони, рецепты */
export function kuudraUsesView(ctx) {
  const cat = ctx.catalog;
  const ix = kuudraIndex(cat);
  if (!ix) return null;
  const where = new Map();
  for (const t of ix.values()) for (const l of t.loot) { const w = where.get(l.id) || where.set(l.id, { tiers: [], chance: 0 }).get(l.id); w.tiers.push(t.key); w.chance = Math.max(w.chance, l.chance); }
  where.set('ESSENCE_CRIMSON', { tiers: KUUDRA_TIERS.map(t => t.key), chance: 1 });
  const mats = [...where.keys()].filter(id => !GEAR.has(kindOf(cat, id)) && !['enchant_book', 'shard'].includes(kindOf(cat, id)));
  const crafts = new Map(dropUsesBy(cat, mats).map(u => [u.id, u.uses]));
  const tierName = key => KUUDRA_TIERS.find(t => t.key === key).name;
  const items = mats.map(id => {
    const w = where.get(id);
    const list = (crafts.get(id) || []).map(u => ({ ...u, st: stageOf(cat, u.id) })).sort((a, b) => STAGES.indexOf(a.st) - STAGES.indexOf(b.st) || nameOf(cat, a.id).localeCompare(nameOf(cat, b.id)));
    const stars = starUsers(cat, id);
    if (!list.length && !stars) return null;
    return {
      open: id, key: id, icon: id, name: nameOf(cat, id),
      sub: [w.tiers.length === KUUDRA_TIERS.length ? tx`все тиры` : tx`с ${tierName(w.tiers[0])}`, w.chance < 1 ? tx`шанс до ${pct(w.chance)}` : tx`в каждом сундуке`].join(' · '),
      facts: [
        ...(stars ? [[tx`Звёзды и prestige`, tx`нужен для ${stars} ${plural(stars, 'комплекта', 'комплектов', 'комплектов')} брони и вещей`]] : []),
        ...list.slice(0, 6).map(u => [nameOf(cat, u.id), [tx`нужно ${num(u.count)}`, u.through ? tx`через ${nameOf(cat, u.through)}` : '', STAGE_RU[u.st] || ''].filter(Boolean).join(' · ')]),
      ],
      hint: list.length > 6 ? tx`и ещё ${list.length - 6}` : '',
      items: list.slice(0, 8).map(u => u.id),
    };
  }).filter(Boolean);
  return items.length ? { type: 'tiles', items, show: 9 } : null;
}

/** Средний доход с захода: Crimson Essence бесплатного сундука и лут платного минус ключ, если лут дороже ключа (paidChest). Без рынка — null */
export function kuudraMoneyView(ctx, { faction = null, myTier = null }) {
  const cat = ctx.catalog;
  const ix = kuudraIndex(cat);
  if (!ix || noMarket(ctx)) return null;
  const essPrice = sellValue(ctx, 'ESSENCE_CRIMSON');
  const rows = KUUDRA_TIERS.map(t => {
    const d = ix.get(t.key), ess = d.essence;
    const rolls = (id, price, list) => list.map(r => { const qty = (r.count + (r.countMax ?? r.count)) / 2; return { id, slot: r.slot, chance: r.chance, qty, value: price * qty }; });
    const paid = [
      ...d.loot.filter(l => !l.reqItem || ctx.owned?.has(l.reqItem)).flatMap(l => rolls(l.id, sellValue(ctx, l.id), l.rolls || [l])),
      ...rolls('ESSENCE_CRIMSON', essPrice, [...(ess?.rolls || []), ...(ess?.paid ? [{ chance: 1, count: ess.paid }] : [])]),
    ];
    const key = keyCost(ctx, t, faction);
    const { open, net, taken } = paidChest(paid, n(key?.total));
    // шанс и число штук — сколько лежит в сундуке, ev — только с тех, что стоило открыть
    const got = new Map(mergeDrops(paid.map((r, i) => ({ ...r, chance: taken[i] }))).map(x => [x.id, x.chance * x.qty]));
    const parts = mergeDrops(paid).map(x => {
      const price = x.id === 'ESSENCE_CRIMSON' ? essPrice : sellValue(ctx, x.id);
      return { ...x, price, ev: got.get(x.id) * price };
    });
    const free = essPrice * (n(ess?.min) + n(ess?.max)) / 2;
    return { t, parts: parts.filter(x => x.ev > 0).sort((a, b) => b.ev - a.ev), unknown: parts.filter(x => !x.price).length,
      gross: paid.reduce((a, r) => a + r.chance * r.value, 0), key, open, free, net: net + free };
  });
  if (!rows.some(r => r.gross > 0)) return null;
  const best = [...rows].sort((a, b) => b.net - a.net)[0];
  const maxNet = Math.max(1, ...rows.map(r => r.net));
  const mine = rows.find(r => r.t.key === myTier) || null;
  return {
    type: 'tiles', size: 'sm',
    head: [
      ...(mine ? [{ label: tx`Твой тир`, value: mine.t.name }, { label: tx`В среднем чистыми`, value: coins(mine.net), tone: mine.net >= 0 ? 'good' : 'warn' }] : []),
      { label: tx`Выгоднее всего`, value: tx`${best.t.name} · ${coins(best.net)}`, tone: 'good' },
    ],
    items: rows.map(r => ({
      key: r.t.key, name: tx`Kuudra ${r.t.name}`, icon: r.t.keyId,
      chip: r === mine ? { text: 'твой тир', tone: 'warn' } : r === best ? { text: 'выгоднее всего', tone: 'good' } : r.open < 0.5 ? { text: 'открывай не каждый', tone: 'muted' } : null,
      state: r === mine ? 'next' : undefined,
      value: tx`~${coins(r.net)}`, bar: Math.max(0, r.net) / maxNet,
      facts: [
        [tx`Ключ`, r.key?.total ? tx`~${fmtCoins(Math.round(r.key.total))}` : tx`нет цены, не вычтен`],
        [tx`Лут платного сундука`, tx`в среднем ~${fmtCoins(Math.round(r.gross))}`],
        [tx`Стоит открыть`, r.open >= 0.995 ? tx`почти каждый` : tx`≈${Math.round(r.open * 100)}% сундуков`],
        ...(r.free ? [[tx`Бесплатный сундук`, tx`~${fmtCoins(Math.round(r.free))}`]] : []),
        ...(r.unknown ? [[tx`Без цены`, tx`${r.unknown} ${plural(r.unknown, 'вещь', 'вещи', 'вещей')}`]] : []),
      ],
      items: r.parts.slice(0, 6).map(p => p.id),
      ...(r.parts.length ? { more: { label: tx`Что даёт доход`, parts: r.parts.slice(0, 8).map(p => ({ items: [p.id], title: nameOf(cat, p.id), text: tx`${p.chance >= 1 ? tx`всегда` : tx`шанс ${pct(p.chance)}`}${p.qty >= 1.05 ? tx` · ${num(+p.qty.toFixed(p.qty < 10 ? 1 : 0))} шт.` : ''} · цена ~${fmtCoins(p.price)} · в среднем ~${fmtCoins(Math.round(p.ev))} за заход` })) } } : {}),
    })),
  };
}
