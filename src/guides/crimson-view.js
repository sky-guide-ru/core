// «Шаблон гайда v1» для Crimson Isle: репутация и титулы, квесты фракции, Dojo и пояса, мини-боссы, мобы по зонам,
// Vanquisher, Matriarch, путь по этапам и куда идёт дроп. Мобы, зоны, дроп, миньоны за репутацию и статы поясов —
// из справочника; репутация, Dojo, пояс, убитые мини-боссы и Matriarch игрока — из профиля.
// Статично с вики (сверено 05.12.2026, в API и NEU этого нет): способы набрать репутацию (Factions), награды квестов
// (Faction Quests), здоровье и появление мини-боссов, шанс Vanquisher, правила Matriarch.
import { tx } from '../../i18n/msg.js';
import { num, fmtCoins, plural } from './combat/util.js';
import { card, nameOf, catIndex, noMarket, stagesView, dropUsesBy, stageOf, STAGES } from './catalog-kit.js';
import { KUUDRA_TIERS } from './combat/data.js';
import { DOJO_TESTS, BELTS, FACTION_TITLES, QUEST_TYPES } from './crimson-data.js';

const n = v => Number(v || 0);
const GEAR = new Set(['weapon', 'armor', 'accessory', 'equipment', 'pet']);
const STAGE_RU = { novice: 'Начало', early: 'Ранняя', mid: 'Середина', late: 'Поздняя', endgame: 'Endgame' };
const RANK_TONE = { S: 'good', A: 'good', B: 'warn', C: 'warn', D: 'muted', F: 'muted' };
const pct = ch => tx`${String(+(ch * 100).toFixed(ch < 0.01 ? 3 : 2)).replace('.', ',')}%`;
const VANILLA = /^(COAL|BONE|BLAZE_ROD|PORK|FEATHER|RAW_CHICKEN|RAW_BEEF|LEATHER|GHAST_TEAR|MAGMA_CREAM|SULPHUR_ORE|RED_MUSHROOM|GLOWSTONE_DUST|DYE_.*)$/;

/** Мобы Crimson Isle из справочника: [{ id, name, level, zones[], drops[{ id, chance, count }] }] */
export function crimsonMobs(cat) {
  const ix = catIndex(cat);
  if (!ix) return [];
  return Object.values(cat.nodes || {}).filter(x => x.kind === 'mob' && x.island === 'crimson_isle' && !/Stranded/.test(x.name || ''))
    .map(x => {
      const id = x.id.replace(/^mob:/, '');
      const seen = new Set();
      const drops = (ix.dropsBy.get(id) || []).filter(s => !seen.has(s.output) && seen.add(s.output)).map(s => ({ id: s.output, chance: s.chance ?? null, count: s.count || 1 }));
      return { id, name: x.name, level: n(x.level), zones: x.zones || [], drops };
    });
}
const isBoss = m => /_MINIBOSS$/.test(m.id) || m.id === 'MAGMA_CUBE_BOSS';

/** «В цифрах»: кольцо репутации, фракция, Dojo, пояс */
export function crimsonStatsView({ rep, f, dojo, belt, nextTier, combat }) {
  const prev = nextTier ? KUUDRA_TIERS[Math.max(0, KUUDRA_TIERS.indexOf(nextTier) - 1)].rep : 12000;
  return {
    type: 'stats', label: tx`репутация`,
    level: { value: rep, max: 12000, progress: nextTier && nextTier.rep > prev ? Math.max(0, Math.min(1, (rep - prev) / (nextTier.rep - prev))) : 1, hint: combat < 22 ? tx`остров открывается с Combat 22` : nextTier ? tx`до титула ${FACTION_TITLES.find(x => x.rep === nextTier.rep)?.name || ''} ещё ${num(nextTier.rep - rep)}` : tx`титул Hero получен` },
    facts: [], rods: [],
    tiles: [
      { key: 'faction', label: tx`фракция`, text: f ? f.name : '—', sub: f ? tx`город ${f.town}` : tx`выбирается по квесту Elle` },
      { key: 'dojo', label: tx`очков Dojo`, value: dojo.total, sub: tx`ранг S в ${dojo.sRanks} из 7 испытаний` },
      { key: 'belt', label: tx`пояс Dojo`, text: belt >= 0 ? BELTS[belt].name : '—', sub: belt < BELTS.length - 1 ? tx`следующий с ${num(BELTS[belt + 1].points)} очков` : tx`лучший пояс` },
    ],
  };
}

/** Титулы фракции: что открывает репутация — тир Kuudra и ключ, опыт SkyBlock, миньоны фракции (рёбра reputation:<фракция>:N) */
export function repView(ctx, { rep = 0, faction = null }) {
  const cat = ctx.catalog;
  const ix = catIndex(cat);
  if (!ix) return null;
  const guest = !!ctx.m?.guest;
  const side = faction === 'mages' ? 'mages' : 'barbarians';
  const minions = [];
  for (const [from, list] of ix.edgesFrom) {
    if (!from.startsWith(`reputation:${side}:`)) continue;
    for (const e of list) if (e.type === 'requires') minions.push({ rep: Number(from.split(':').pop()), id: e.to.replace(/^item:/, '') });
  }
  minions.sort((a, b) => a.rep - b.rep);
  const nextI = FACTION_TITLES.findIndex(t => rep < t.rep);
  const items = FACTION_TITLES.map((t, i) => {
    const tier = KUUDRA_TIERS.find(x => x.rep === t.rep);
    const upTo = FACTION_TITLES[i + 1]?.rep ?? Infinity;
    const mine = minions.filter(x => x.rep >= t.rep && x.rep < upTo);
    const ok = rep >= t.rep;
    return {
      key: t.name, icon: tier?.keyId, name: t.name, sub: t.rep ? tx`с ${num(t.rep)} репутации` : tx`с первого дня во фракции`,
      chip: guest ? null : ok ? { text: 'получен', tone: 'good' } : i === nextI ? { text: tx`ещё ${num(t.rep - rep)}`, tone: 'warn' } : { text: tx`ещё ${num(t.rep - rep)}`, tone: 'muted' },
      state: guest ? undefined : ok ? 'done' : i === nextI ? 'next' : 'off',
      facts: [
        ...(tier ? [[tx`Kuudra`, tx`тир ${tier.name} и его ключ у Emissary`]] : []),
        ...(t.sbxp ? [[tx`SkyBlock XP`, tx`+${t.sbxp}`]] : []),
        ...(mine.length ? [[tx`Миньон фракции`, mine.map(x => tx`${nameOf(cat, x.id)} с ${num(x.rep)}`).join(', ')]] : []),
      ],
      items: mine.slice(0, 4).map(x => x.id),
    };
  });
  return { type: 'tiles', size: 'sm', items };
}

// Как набрать репутацию (вики, Factions → Earning Reputation): [название, сколько, как часто, пояснение, фракция]
const REP_WAYS = [
  ['Квесты фракции', '+30–125', 'до 5 в день', 'Доска в Community Center своего города. Чем выше ранг квеста, тем больше репутации.', null],
  ['Мини-боссы', '+20', 'за каждого, раз в день', 'Bladesoul, Ashfang, Barbarian Duke X, Mage Outlaw и Magma Boss.', null],
  ['Kuudra', '+10–50', 'раз в день', 'Basic даёт 10, Hot 20, Burning 30, Fiery 40, Infernal 50.', null],
  ['Квест фракции Mages', '+600', 'один раз', 'Украденные исследования +100, предметы для Dean +150, Igrupan +50, Odexar +100, победа над Kuudra +200.', 'mages'],
  ['Бои с Rollim', '+25', 'в день, 7 дней', 'Ежедневный бой с Rollim в Scarleton.', 'mages'],
  ['Цветок для Pablo', '+25', 'раз в 2 дня', 'Pablo просит один цветок, его нужно принести.', 'mages'],
  ['Квест Alchemage', '+250', 'один раз', 'Отдельный квест в Scarleton.', 'mages'],
  ['Chickzilla', '+100', 'один раз', 'Доступен с 7 000 репутации Mages.', 'mages'],
  ['Квест фракции Barbarians', '+900', 'один раз', 'Исследования +100, тренировка Ugo и Magma Boss +150, Lasea +100, Gris +150, победа над Kuudra +200 и разговор с Chief Scorn +200.', 'barbarians'],
  ['Бои с Kaus', '+25', 'в день, 7 дней', 'Ежедневный бой с Kaus в Dragontail.', 'barbarians'],
  ['Enchanted Bone Meal для Pomtair', '+50', 'раз в день', 'Самый дешёвый ежедневный способ у Barbarians.', 'barbarians'],
  ['Квест Baar', '+250', 'один раз', 'Отдельный квест в Dragontail.', 'barbarians'],
  ['Sulphur для Sirih', '+10', 'раз в 2 дня', 'Sirih берёт Sulphur.', 'barbarians'],
  ['Игрушка Turd', '+40', 'раз в 5 дней', 'Найди игрушку Turd и верни её Suus.', 'barbarians'],
];
export function repWaysView({ faction = null }) {
  const list = REP_WAYS.filter(w => !w[4] || !faction || w[4] === faction);
  return {
    type: 'tiles', size: 'sm', show: 9,
    items: list.map(([name, gain, when, text, side]) => ({ key: name, name, sub: side ? tx`${side === 'mages' ? 'Mages' : 'Barbarians'} · ${when}` : when, chip: { text: gain, tone: 'good' }, text })),
  };
}

// Награды квестов по рангу (вики, Faction Quests): репутация, опыт Combat, Bits
const QUEST_REWARDS = [['S', 125, 20000, 60], ['A', 100, 15000, 50], ['B', 75, 10000, 40], ['C', 50, 5000, 30], ['D', 30, 2000, 20]];
export function questsView({ f = null, market = true }) {
  return {
    type: 'tiles', size: 'sm',
    head: QUEST_REWARDS.map(([r, rep]) => ({ label: tx`ранг ${r}`, value: tx`+${rep}` })),
    items: [
      ...QUEST_TYPES.map(q => { const t = !market && q.textNoMarket ? q.textNoMarket : q.text; return { key: q.name, name: q.name, text: q.name === 'Rescue' && f ? tx`${t} Тебе — ${f.rescue}.` : t }; }),
      { key: 'rewards', name: 'Награды по рангу', facts: QUEST_REWARDS.map(([r, rep, xp, bits]) => [tx`Ранг ${r}`, tx`+${rep} репутации · ${num(xp)} опыта Combat · ${bits} Bits`]), hint: 'Сверх этого случайный предмет: Compact Ooze, Corrupted Fragment, Hallowed Skull, Leather Cloth и другие материалы острова.' },
    ],
  };
}

/** Dojo: плитка на испытание — очки, ранг, сколько до следующего, совет */
export function dojoView(ctx, { dojo }) {
  const guest = !!ctx.m?.guest;
  return {
    type: 'tiles', size: 'sm',
    head: guest ? [] : [{ label: tx`Всего очков`, value: num(dojo.total), tone: dojo.total >= 7000 ? 'good' : undefined }, { label: tx`Ранг S`, value: tx`${dojo.sRanks} из 7` }],
    items: dojo.tests.map(t => ({
      key: t.key, icon: t.icon, name: t.name,
      chip: guest ? null : t.tried ? { text: tx`ранг ${t.rank}`, tone: RANK_TONE[t.rank] } : { text: 'не пройдено', tone: 'muted' },
      state: guest ? undefined : t.rank === 'S' ? 'done' : !t.tried ? 'next' : undefined,
      ...(guest || !t.tried ? {} : { value: num(t.points), bar: Math.min(1, t.points / 1000) }),
      text: t.what,
      hint: tx`Совет: ${t.tip}`,
      facts: !guest && t.tried && t.next ? [[tx`До ранга ${t.next[0]}`, tx`ещё ${num(t.next[1] - t.points)}`]] : [],
    })),
  };
}

const STAT_RU = { health: 'Health', defense: 'Defense', strength: 'Strength', critical_damage: 'Crit Damage' };
/** Пояса Dojo лесенкой: очки, статы из справочника, опыт Combat */
export function beltsView(ctx, { dojo, belt }) {
  const cat = ctx.catalog;
  const guest = !!ctx.m?.guest;
  return {
    type: 'tiles', size: 'sm',
    items: BELTS.map((b, i) => {
      const stats = card(cat, b.id)?.stats;
      return {
        open: card(cat, b.id) ? b.id : undefined, key: b.id, icon: b.id, name: tx`${b.name} Belt`,
        chip: guest ? null : i === belt ? { text: 'твой пояс', tone: 'good' } : i < belt ? { text: 'пройден', tone: 'muted' } : i === belt + 1 ? { text: dojo.total >= b.points ? 'можно забрать' : tx`ещё ${num(b.points - dojo.total)}`, tone: 'warn' } : null,
        state: guest ? undefined : i <= belt ? 'done' : i === belt + 1 ? 'next' : undefined,
        facts: [
          [tx`Очки Dojo`, b.points ? num(b.points) : tx`сразу`],
          [tx`Статы`, stats ? Object.entries(stats).map(([k, v]) => tx`+${v} ${STAT_RU[k] || k}`).join(', ') : b.stats],
          ...(b.xp ? [[tx`Опыт Combat`, tx`+${num(b.xp)}`]] : []),
        ],
      };
    }),
  };
}

// Мини-боссы (вики, страницы боссов): здоровье и когда появляется
const BOSS_FACTS = {
  BLADESOUL_MINIBOSS: ['50 млн', 'через 5 минут после смерти'],
  ASHFANG_MINIBOSS: ['50 млн', 'через 2 минуты после смерти'],
  BARBARIAN_DUKE_X_MINIBOSS: ['70 млн', 'время от времени'],
  MAGE_OUTLAW_MINIBOSS: ['70 млн', 'время от времени'],
  MAGMA_CUBE_BOSS: ['160 млн', 'каждые 2 минуты, одновременно во всех лобби'],
};
/** Мини-боссы: место и уровень из справочника, шансы ключей и редкий дроп, убит ли недавно */
export function bossesView(ctx, { killed = null }) {
  const cat = ctx.catalog;
  const guest = !!ctx.m?.guest;
  const list = crimsonMobs(cat).filter(isBoss).sort((a, b) => a.level - b.level);
  if (!list.length) return null;
  const market = !noMarket(ctx);
  const items = list.map(m => {
    const key = m.drops.find(d => d.id === 'KUUDRA_TIER_KEY'), hot = m.drops.find(d => d.id === 'KUUDRA_HOT_TIER_KEY');
    const rare = m.drops.filter(d => d.chance && d.chance < 0.05 && !/^(KUUDRA_|DYE_)/.test(d.id)).map(d => ({ ...d, price: market ? n(ctx.price(d.id)) : 0 })).sort((a, b) => b.price - a.price || a.chance - b.chance);
    const sure = m.drops.filter(d => d.chance >= 1 && !VANILLA.test(d.id));
    const done = killed && killed.has(m.id.replace(/_(MINIBOSS|BOSS)$/, '').replace('MAGMA_CUBE', 'MAGMA_BOSS'));
    return {
      key: m.id, icon: rare.find(d => GEAR.has(card(cat, d.id)?.kind))?.id || sure[0]?.id, name: m.name, sub: tx`${m.zones[0] || 'Crimson Isle'} · уровень ${m.level}`,
      chip: guest || !killed?.size ? null : done ? { text: 'убит недавно', tone: 'good' } : { text: 'давно не убит', tone: 'warn' },
      facts: [
        ...(BOSS_FACTS[m.id] ? [[tx`Health`, BOSS_FACTS[m.id][0]], [tx`Появляется`, BOSS_FACTS[m.id][1]]] : []),
        ...(key ? [[tx`Kuudra Key`, tx`${pct(key.chance)}${hot ? tx`, Hot ${pct(hot.chance)}` : ''}`]] : []),
        ...(rare[0] ? [[tx`Редкий дроп`, tx`${nameOf(cat, rare[0].id)} · ${pct(rare[0].chance)}${rare[0].price ? tx` · ~${fmtCoins(rare[0].price)}` : ''}`]] : []),
      ],
      items: [...rare, ...sure].slice(0, 7).map(d => d.id),
      more: { label: tx`Весь дроп (${m.drops.length})`, parts: m.drops.filter(d => !/^DYE_/.test(d.id)).slice(0, 14).map(d => ({ items: [d.id], title: nameOf(cat, d.id), text: d.chance == null ? '' : d.chance >= 1 ? tx`всегда${d.count > 1 ? tx` · ${d.count} шт.` : ''}` : tx`шанс ${pct(d.chance)}` })) },
    };
  });
  return { type: 'tiles', size: 'sm', items };
}

/** Мобы по зонам: плитка на зону — кто живёт, уровни и что ценного падает */
export function zonesView(ctx) {
  const cat = ctx.catalog;
  const mobs = crimsonMobs(cat).filter(m => !isBoss(m) && m.level >= 20 && m.drops.some(d => !/^DYE_/.test(d.id)));
  if (!mobs.length) return null;
  const zones = new Map();
  for (const m of mobs) { const z = m.zones[0] || 'Crimson Isle'; (zones.get(z) || zones.set(z, []).get(z)).push(m); }
  const items = [...zones.entries()].map(([z, list]) => {
    list.sort((a, b) => a.level - b.level);
    const loot = [...new Map(list.flatMap(m => m.drops).filter(d => !VANILLA.test(d.id) && !/^ENCHANTED_/.test(d.id)).map(d => [d.id, d])).values()];
    return {
      lv: list[0].level, key: z, name: z === 'Crimson Isle' ? 'По всему острову' : z, icon: loot.find(d => GEAR.has(card(cat, d.id)?.kind))?.id || loot[0]?.id,
      sub: tx`${list.length} ${plural(list.length, 'моб', 'моба', 'мобов')} · ${list[0].level === list[list.length - 1].level ? tx`уровень ${list[0].level}` : tx`уровни ${list[0].level}–${list[list.length - 1].level}`}`,
      facts: list.slice(0, 6).map(m => {
        const top = m.drops.filter(d => !VANILLA.test(d.id) && !/^ENCHANTED_/.test(d.id)).sort((a, b) => (a.chance ?? 2) - (b.chance ?? 2))[0];
        return [tx`${m.name} · ${m.level}`, top ? tx`${nameOf(cat, top.id)}${top.chance != null && top.chance < 1 ? tx` · ${pct(top.chance)}` : ''}` : '—'];
      }),
      items: loot.slice(0, 8).map(d => d.id),
    };
  }).sort((a, b) => a.lv - b.lv).map(({ lv, ...t }) => t);
  return { type: 'tiles', items, show: 6 };
}

/** Vanquisher и Matriarch: редкий моб с Nether Star и ежедневный Heavy Pearl */
export function specialView(ctx, { matriarch = null }) {
  const cat = ctx.catalog;
  const guest = !!ctx.m?.guest;
  const van = crimsonMobs(cat).find(m => m.id === 'VANQUISHER_MONSTER');
  const star = van?.drops.find(d => d.id === 'CORRUPTED_NETHER_STAR');
  const starPrice = noMarket(ctx) ? 0 : n(ctx.price('CORRUPTED_NETHER_STAR'));
  const pearlPrice = noMarket(ctx) ? 0 : n(ctx.price('HEAVY_PEARL'));
  const ago = matriarch?.lastAttempt ? Math.max(0, Math.round((Date.now() - matriarch.lastAttempt) / 3600_000)) : null;
  return {
    type: 'tiles',
    items: [
      {
        key: 'vanquisher', open: card(cat, 'CORRUPTED_NETHER_STAR') ? 'CORRUPTED_NETHER_STAR' : undefined, icon: 'CORRUPTED_NETHER_STAR', name: 'Vanquisher', sub: van ? tx`уровень ${van.level} · появляется после убийства моба на острове` : '',
        text: 'Редкий иссушитель. Шанс 1 к 640 за убитого моба: после 640 мобов без него шанс удваивается, после 960 утраивается, после 1 280 вырастает вчетверо.',
        facts: [
          ...(star ? [[tx`Дроп`, tx`${star.count} Nether Star${starPrice ? tx` · ~${fmtCoins(starPrice * star.count)}` : ''}`]] : []),
          [tx`Куда идёт`, tx`2 Nether Star на каждый Kuudra Key`],
          [tx`Чем ускорить`, tx`питомец Kuudra 100 уровня, перк Wither Piper, атрибут Crimson Serendipity`],
        ],
        link: { guide: 'kuudra', label: 'Ключи Kuudra' },
      },
      {
        key: 'matriarch', open: card(cat, 'HEAVY_PEARL') ? 'HEAVY_PEARL' : undefined, icon: 'HEAVY_PEARL', name: 'The Matriarch', sub: 'Matriarch’s Lair · 3 Heavy Pearl в сутки',
        chip: guest || ago == null ? null : ago < 24 ? { text: tx`был ${ago} ч назад`, tone: 'good' } : { text: 'жемчуг ждёт', tone: 'warn' },
        text: 'Проглатывает игрока в Belly of the Beast. Внутри статы сброшены до базовых: ударь по куче жемчуга 3 раза, собери все и выбирайся по свиньям под потолком, пока кислота не поднялась.',
        facts: [
          [tx`Сброс`, tx`в полночь по UTC`],
          [tx`Куда идёт`, tx`звёзды 8–10 брони Kuudra${pearlPrice ? tx` · ~${fmtCoins(pearlPrice)} за штуку` : ''}`],
          [tx`Больше жемчуга`, tx`Matriarch’s Perfume даёт ещё 3 сразу, до 4 раз в день`],
          ...(!guest && matriarch?.pearls != null ? [[tx`Собрано тобой`, num(matriarch.pearls)]] : []),
        ],
        hint: 'С Flaming Fist жемчуг и свиньи выбиваются с одного удара. После смерти внутри нужно ждать 10 минут.',
      },
    ],
  };
}

/** Путь по этапам: снаряжение с мобов острова, пояса Dojo и то, что крафтят из дропа */
export function crimsonStages(ctx, { here, hereLabel }) {
  const cat = ctx.catalog;
  const mobs = crimsonMobs(cat);
  if (!mobs.length) return null;
  const loot = new Set(mobs.flatMap(m => m.drops.map(d => d.id)));
  const ids = new Set([...loot, ...BELTS.map(b => b.id)]);
  for (const u of dropUsesBy(cat, [...loot])) for (const x of u.uses) ids.add(x.id);
  return stagesView(ctx, [...ids], { here, hereLabel });
}

/** Куда идёт дроп острова: материалы мобов — что из них крафтят и на каком этапе */
export function crimsonUsesView(ctx) {
  const cat = ctx.catalog;
  const mobs = crimsonMobs(cat);
  if (!mobs.length) return null;
  const from = new Map();
  for (const m of mobs) for (const d of m.drops) if (!from.has(d.id)) from.set(d.id, m);
  const mats = [...from.keys()].filter(id => !VANILLA.test(id) && !/^ENCHANTED_/.test(id) && !GEAR.has(card(cat, id)?.kind) && !['enchant_book', 'shard'].includes(card(cat, id)?.kind));
  const items = dropUsesBy(cat, mats).map(({ id, uses }) => {
    const seen = new Set();
    const list = uses.filter(u => { const k = nameOf(cat, u.id); return !seen.has(k) && seen.add(k); }).map(u => ({ ...u, st: stageOf(cat, u.id) })).sort((a, b) => STAGES.indexOf(a.st) - STAGES.indexOf(b.st) || nameOf(cat, a.id).localeCompare(nameOf(cat, b.id)));
    if (!list.length) return null;
    const m = from.get(id);
    return {
      n: list.length, open: id, key: id, icon: id, name: nameOf(cat, id), sub: tx`${m.name} · ${m.zones[0] || 'Crimson Isle'}`,
      chip: { text: tx`${list.length} ${plural(list.length, 'вещь', 'вещи', 'вещей')}`, tone: 'muted' },
      facts: list.slice(0, 6).map(u => [nameOf(cat, u.id), [tx`нужно ${num(u.count)}`, u.through ? tx`через ${nameOf(cat, u.through)}` : '', STAGE_RU[u.st] || ''].filter(Boolean).join(' · ')]),
      hint: list.length > 6 ? tx`и ещё ${list.length - 6}` : '',
      items: list.slice(0, 8).map(u => u.id),
    };
  }).filter(Boolean).sort((a, b) => b.n - a.n).map(({ n: _n, ...t }) => t);
  return items.length ? { type: 'tiles', items, show: 6 } : null;
}
