// Гайд «Crimson Isle»: фракция и репутация, ежедневные дела, Dojo по испытаниям, пояса, мини-боссы, Matriarch, ключи Kuudra.
// Kuudra целиком — в своём гайде (kuudra.js); здесь только то, что нужно для репутации и ключей.
import { petLadderSection } from './pets.js';
import { KUUDRA_TIERS } from './combat/data.js';
import { kuudraKeyOffer } from '../catalog/armor.js';
import { matriarchReset } from '../catalog/buffs.js';
import { num, plural, sortNext } from './combat/util.js';
import { DOJO_TESTS, DOJO_RANKS, dojoState, BELTS, FACTIONS, FACTION_TITLES, KUUDRA_KEYS, QUEST_TYPES, MINIBOSSES } from './crimson-data.js';
import { tx } from '../../i18n/msg.js';
import { equipSection, equipNextStep } from './equipment.js';
import { crimsonMobs, crimsonStatsView, repView, repWaysView, questsView, dojoView, beltsView, bossesView, zonesView, specialView, crimsonStages, crimsonUsesView } from './crimson-view.js';
import { petsView } from './slayer-view.js';
import { stepsTiles } from './dungeon-view.js';

const RANK_TONE = { S: 'good', A: 'good', B: 'warn', C: 'warn', D: 'bad', F: 'bad' };
const HOUR = 3600_000;

/** Лучший пояс Dojo, который есть у игрока (индекс в BELTS или -1). */
export function bestBelt(ctx) {
  for (let i = BELTS.length - 1; i >= 0; i--) if (ctx.has(BELTS[i].id)) return i;
  return -1;
}

export function build(m, ctx) {
  const c = m.crimson || {};
  const f = FACTIONS[c.faction] || null;
  const rep = Math.max(c.barbarianRep || 0, c.mageRep || 0);
  const otherRep = c.faction === 'mages' ? c.barbarianRep || 0 : c.mageRep || 0;
  const k = c.kuudra || {};
  const combat = m.skills?.combat?.level || 0;
  const dojo = dojoState(c.dojo);
  const belt = bestBelt(ctx);
  const nextTier = KUUDRA_TIERS.find(t => rep < t.rep);
  const kuudraRuns = KUUDRA_TIERS.reduce((s, t) => s + (k[t.key] || 0), 0);
  const next = [];

  // ---------- что делать дальше ----------
  if (combat < 22) {
    next.push({ priority: 95, title: tx`Подними Combat до 22 (сейчас ${combat}): без него на Crimson Isle не пустят`,
      why: 'Вход на остров открывается с Combat 22. Быстрее всего — Slayers и Dungeons.' });
  } else if (!f) {
    next.push({ priority: 92, title: 'Пройди начало квеста Elle и выбери фракцию',
      why: 'Без фракции нет ежедневных квестов, а значит и репутации: она открывает тиры Kuudra и магазин фракции.' });
  }
  if (f && nextTier) {
    next.push({ priority: 84, title: tx`Каждый день — 5 квестов фракции: ${num(rep)} → ${num(nextTier.rep)} реп. (Kuudra ${nextTier.name})`,
      why: tx`Не хватает ${num(nextTier.rep - rep)}. Квесты берутся на доске в Community Center, город ${f.town}. Сначала те, что делаются за минуты: мини-босс, принести предметы, Dojo.` });
  }
  // Пояс дают за сумму, очки сверх 1 000 в одном испытании тоже считаются (вики Dojo): с 7 000 подтягивать уже нечего
  const belted = dojo.total >= BELTS.at(-1).points;
  const weak = belted ? [] : dojo.tests.filter(t => t.points < 1000).sort((a, b) => a.points - b.points);
  if (combat >= 22 && dojo.tried < DOJO_TESTS.length) {
    const missing = dojo.tests.filter(t => !t.tried).map(t => t.name);
    next.push({ priority: 58, title: tx`Пройди испытания Dojo, которых ещё не было: ${missing.join(', ')}`,
      why: 'Каждое испытание идёт в общий счёт для пояса, а квесты фракции «Dojo» требуют минимальный ранг.' });
  } else if (weak.length) {
    const w = weak[0];
    next.push({ priority: 40, title: tx`Dojo: подтяни ${w.name} (${num(w.points)}, ранг ${w.rank}) до ${w.next ? tx`${w.next[0]} — ${num(w.next[1])}` : 'S'}`,
      why: tx`Самое слабое испытание даёт больше всего очков за попытку. Совет: ${w.tip}` });
  }
  if (belt < BELTS.length - 1 && dojo.tried === DOJO_TESTS.length) {
    const nb = BELTS[belt + 1];
    const ready = dojo.total >= nb.points;
    next.push({ priority: ready ? 60 : 34, title: belt < 0 ? 'Забери пояс у Master Tao в Dojo' : ready ? tx`Забери ${nb.name} Belt у Master Tao: очков уже хватает` : tx`Следующий пояс: ${nb.name} — ${num(nb.points)} очков (у тебя ${num(dojo.total)})`,
      why: tx`Пояс — отдельный слот экипировки: ${nb.stats}${nb.xp ? tx`, плюс ${num(nb.xp)} опыта Combat` : ''}. Black Belt — 7 000 очков в сумме, очки сверх 1 000 в одном испытании тоже считаются.` });
  }
  if (f && rep >= 1000 && !kuudraRuns) {
    next.push({ priority: 70, title: 'Пройди Kuudra Basic', why: 'К первому бою ведёт Elle в конце сюжета фракции. Репутации хватает уже и на Hot, но он откроется только после победы на Basic. Kuudra — главный источник Crimson Essence и Kuudra Teeth, подробности в гайде Kuudra.' });
  }

  // ---------- секции ----------
  const repRows = KUUDRA_TIERS.map(t => {
    const ok = rep >= t.rep;
    const title = FACTION_TITLES.find(x => x.rep === t.rep);
    return [{ text: tx`Kuudra ${t.name}`, item: t.keyId }, title ? tx`${title.name} · ${title.ru}${title.sbxp ? tx` (+${title.sbxp} SkyBlock XP)` : ''}` : '—', num(t.rep),
      ok ? { text: 'хватает', tone: 'good' } : { text: tx`ещё ${num(t.rep - rep)}`, tone: nextTier === t ? 'warn' : 'muted' }];
  });

  const dailies = [
    { title: '5 квестов фракции', text: f ? tx`Доска в Community Center, город ${f.town}. Типы квестов — в таблице ниже. Награда — репутация, монеты и предметы.` : 'Откроются после выбора фракции.' },
    { title: 'Мини-боссы', text: 'Пройди круг по пяти мини-боссам: это и квест «Miniboss», и шанс на Kuudra Key. Кто убит недавно — в таблице «Мини-боссы».' },
    { title: 'Matriarch — Heavy Pearl', text: 'Matriarch в глубине вулкана выделяет 3 Heavy Pearl в реальные сутки. Жемчуг нужен на звёзды 8–10 брони Kuudra.', items: ['HEAVY_PEARL'] },
    { title: 'Kuudra своего тира', text: 'Если в квестах есть «Kuudra» — сходи на заход. Платный сундук открывается Kuudra Key своего тира.', items: ['KUUDRA_TIER_KEY'] },
  ];

  const dojoRows = dojo.tests.map(t => [
    { text: tx`${t.name} · ${t.ru}`, item: t.icon },
    t.tried ? num(t.points) : { text: 'не пройдено', tone: 'muted' },
    t.tried ? { text: t.rank, tone: RANK_TONE[t.rank] } : '—',
    t.next ? tx`${t.next[0]}: ещё ${num(t.next[1] - t.points)}` : { text: 'максимум', tone: 'good' },
    t.what,
  ]);
  const weakestI = dojo.tests.indexOf(weak[0]);

  const beltRows = BELTS.map((b, i) => [
    { text: tx`${b.name} · ${b.ru}`, item: b.id },
    b.points ? tx`${num(b.points)}${dojo.total < b.points ? tx` (ещё ${num(b.points - dojo.total)})` : ''}` : 'сразу',
    b.stats, b.xp ? tx`+${num(b.xp)}` : '—',
    i <= belt ? { text: i === belt ? 'твой пояс' : 'пройден', tone: 'good' } : { text: 'нет', tone: 'muted' },
  ]);

  const killed = new Set((c.lastMinibosses || []).map(x => String(x).toUpperCase()));
  const bossRows = MINIBOSSES.map(b => [
    b.name, b.where, b.text,
    c.lastMinibosses?.length ? (killed.has(b.id) ? { text: 'убит недавно', tone: 'good' } : { text: 'давно не убит', tone: 'warn' }) : '—',
  ]);

  const matriarchText = ['Где: глубина Blazing Volcano. В реальные сутки — 3 Heavy Pearl, Matriarch’s Perfume (Bits Shop) даёт ещё по 3, до 4 раз в день.',
    'Heavy Pearl нужен на звёзды 8–10 брони Kuudra (2–5 штук на звезду): копи заранее, даже если броня пока на низких звёздах.'];
  if (c.matriarch?.lastAttempt) {
    const ago = Math.max(0, Math.round((Date.now() - c.matriarch.lastAttempt) / HOUR)), days = Math.round(ago / 24);
    const [n, unit] = ago < 24 ? [ago, plural(ago, 'час', 'часа', 'часов')] : [days, plural(days, 'день', 'дня', 'дней')];
    matriarchText.push(c.matriarch.lastAttempt >= matriarchReset() ? tx`Ты был у неё ${n} ${unit} назад.` : tx`Последний визит — ${n} ${unit} назад: жемчуг ждёт.`);
  }
  if (c.matriarch?.pearls != null) matriarchText.push(tx`Собрано жемчуга за всё время: ${num(c.matriarch.pearls)}.`);

  const summary = combat < 22 ? tx`Crimson Isle закрыт: нужен Combat 22, у тебя ${combat}.`
    : !f ? 'Фракция не выбрана: начни квест у Elle.'
    : tx`${f.name}, ${num(rep)} реп.${nextTier ? tx` До Kuudra ${nextTier.name} — ${num(nextTier.rep - rep)}.` : ' Репутации хватает на все тиры Kuudra.'} Dojo: ${num(dojo.total)} очков, S-рангов ${dojo.sRanks}/7.`;

  const eqStep = combat >= 22 ? equipNextStep(ctx, 'combat', 36) : null;
  if (eqStep) next.push(eqStep);

  // Шаблон v1: карточки и данные справочника (crimson-view.js). rows/text остаются для SEO и старых клиентов
  const v1 = crimsonMobs(ctx.catalog).length > 0;
  const guest = !!m.guest;
  // «ты здесь»: до фракции — середина игры, с Honored (7 000) — поздняя, Hero и чёрный пояс — Endgame
  const here = guest || combat < 22 ? null : rep >= 12000 && belt === BELTS.length - 1 ? 'endgame' : rep >= 3000 ? 'late' : 'mid';
  const V = v1 ? {
    stats: crimsonStatsView({ rep, f, dojo, belt, nextTier, combat }),
    rep: repView(ctx, { rep, faction: c.faction }),
    ways: repWaysView({ faction: c.faction }),
    quests: questsView({ f }),
    dojo: dojoView(ctx, { dojo }),
    belts: beltsView(ctx, { dojo, belt }),
    bosses: bossesView(ctx, { killed: c.lastMinibosses?.length ? killed : null }),
    zones: zonesView(ctx),
    special: specialView(ctx, { matriarch: c.matriarch }),
    stages: crimsonStages(ctx, { here, hereLabel: here ? tx`репутация ${num(rep)}` : '' }),
    uses: crimsonUsesView(ctx),
  } : {};
  const view = (sec, v) => (v ? { ...sec, view: v } : sec);
  const tileRows = v => (v?.items || []).map(t => [t.name, (t.facts || []).map(x => tx`${x[0]}: ${x[1]}`).join('; ') || t.text || '']);
  const petSec = petLadderSection(ctx, 'crimson', { title: 'Питомцы для Crimson Isle' });
  const dailySec = { kind: 'steps', news: 'daily', title: 'Каждый день на Crimson Isle', note: 'Порядок, в котором выгоднее всего: сначала квесты (их видно на доске), остальное — по пути.', items: dailies };

  return {
    summary,
    status: combat < 22 ? 'locked' : !f ? 'start' : (!nextTier && belted) ? 'done' : 'progress',
    level: { label: 'Репутация фракции', value: rep, max: 12000 },
    next: sortNext(next),
    sections: [
      ...(v1 ? [{ kind: 'table', title: 'Crimson Isle в цифрах', columns: ['', ''], rows: V.stats.tiles.map(t => [t.label, String(t.text ?? t.value)]), view: V.stats }] : []),
      view({ kind: 'table', news: 'rep', title: v1 ? 'Репутация и титулы' : 'Репутация и тиры Kuudra', note: tx`${f ? tx`Фракция ${f.name} (${f.ru}), город ${f.town}. ` : ''}Тиры открывает репутация любой фракции.${otherRep ? tx` У второй фракции ${num(otherRep)} реп.` : ''} Фракцию можно сменить у Elle; репутация у каждой фракции своя.`,
        columns: ['Что откроет', 'Титул фракции', 'Репутация', 'У тебя'], rows: repRows, current: nextTier ? KUUDRA_TIERS.indexOf(nextTier) : undefined },
        V.rep && { ...V.rep, note: tx`${f ? tx`Твоя фракция — ${f.name}, город ${f.town}. ` : ''}Тиры Kuudra открывает репутация любой фракции.${otherRep ? tx` У второй фракции ${num(otherRep)}.` : ''} За убийство Barbarian или Fire Mage своей стороны снимают 5 репутации.` }),
      ...(v1 ? [
        { kind: 'table', news: 'rep-ways', title: 'Как набрать репутацию', columns: ['Способ', 'Сколько'], rows: V.ways.items.map(t => [t.name, tx`${t.chip.text}, ${t.sub}. ${t.text}`]), view: { ...V.ways, note: f ? tx`Общие способы и то, что есть только у ${f.name}.` : 'Общие способы и личные квесты каждой фракции.' } },
      ] : []),
      view(dailySec, v1 && stepsTiles(dailySec)),
      view({ kind: 'table', news: 'quests', title: 'Квесты фракции', note: 'До 5 в день. Тип квеста выпадает случайно; невыгодный можно не брать.',
        columns: ['Тип', 'Что сделать'], rows: QUEST_TYPES.map(q => [q.ru === q.name ? q.name : tx`${q.name} · ${q.ru}`, q.name === 'Rescue' && f ? tx`${q.text} Тебе — ${f.rescue}.` : q.text]) },
        V.quests && { ...V.quests, note: 'До 5 квестов в день на доске в Community Center. Ранг квеста от D до S решает награду.' }),
      view({ kind: 'table', news: 'dojo', title: 'Dojo: испытания', note: tx`Всего ${num(dojo.total)} очков. Ранги: ${DOJO_RANKS.slice(0, -1).map(([r, p]) => tx`${r} от ${p}`).join(', ')}. Вход — без брони и с пустым инвентарём, питомцы отключены.`,
        columns: ['Испытание', 'Очки', 'Ранг', 'До следующего', 'Что делать'], rows: dojoRows, current: weakestI >= 0 ? weakestI : undefined },
        V.dojo && { ...V.dojo, note: tx`Семь мини-игр у Master Tao. Ранги: ${DOJO_RANKS.slice(0, -1).map(([r, p]) => tx`${r} от ${p}`).join(', ')}. Очки сверх 1 000 тоже идут в сумму для пояса.` }),
      ...(v1 ? [] : [{ kind: 'checklist', title: 'Dojo: советы по испытаниям', items: dojo.tests.map(t => ({ text: tx`${t.name}: ${t.tip}`, done: t.rank === 'S' })) }]),
      view({ kind: 'table', news: 'belts', title: 'Пояса Dojo', note: tx`Пояса выдаёт Master Tao в Dojo за сумму лучших результатов всех семи испытаний (у тебя ${num(dojo.total)}). Белый дают сразу, чёрный — за 7 000: очки сверх 1 000 в одном испытании тоже считаются. Каждый новый пояс — ещё и опыт Combat.`,
        columns: ['Пояс', 'Очки', 'Статы', 'Опыт Combat', 'У тебя'], rows: beltRows, current: belt < BELTS.length - 1 ? belt + 1 : undefined },
        V.belts && { ...V.belts, note: 'Пояс выдаёт Master Tao за сумму лучших результатов семи испытаний. Статы — из справочника, пояс привязан к профилю.' }),
      view({ kind: 'table', news: 'bosses', title: 'Мини-боссы', note: c.lastMinibosses?.length ? 'Последние убитые — по данным Hypixel.' : 'С каждого — материалы и шанс на Kuudra Key. Лут почти всегда Co-op Soulbound.',
        columns: ['Босс', 'Где', 'Кто это', 'Статус'], rows: bossRows },
        V.bosses && { ...V.bosses, note: 'Место, уровень и дроп — из справочника. Каждый мини-босс раз в день даёт 20 репутации. У мини-боссов предел урона за удар, поэтому важна скорость атак.' }),
      ...(V.zones ? [{ kind: 'table', news: 'zones', title: 'Мобы по зонам', columns: ['Зона', 'Мобы и дроп'], rows: tileRows(V.zones), view: { ...V.zones, note: 'Кто где живёт и что с него падает, от слабых зон к сильным. Обычные материалы и красители скрыты.' } }] : []),
      view({ kind: 'text', news: 'special', title: v1 ? 'Vanquisher и Matriarch' : 'Matriarch и Heavy Pearl', text: matriarchText }, V.special),
      equipSection(ctx, 'combat', { title: 'Equipment для Crimson Isle', note: 'Здесь много огненного урона: Scourge Cloak и Delirium Necklace на Crimson Isle опасны. Molten падает с Kuudra здесь же, Destruction Cloak и Demonslayer Gauntlet — за Blaze Slayer, который тоже живёт на острове.' }),
      view(petSec, v1 && petsView(petSec)),
      ...(V.stages ? [{ kind: 'table', news: 'crimson-path', title: 'Путь по этапам', columns: ['Этап', 'Вещи'], rows: V.stages.stages.filter(x => x.count).map(x => [x.key, x.items.map(i => i.name).join(', ')]), view: { ...V.stages, note: 'Снаряжение с мобов острова, пояса Dojo и то, что делают из здешнего дропа. ✓ — уже есть у тебя.' } }] : []),
      ...(V.uses ? [{ kind: 'table', news: 'uses', title: 'Куда идёт дроп', columns: ['Материал', 'Что из него делают'], rows: tileRows(V.uses), view: { ...V.uses, note: 'На каждый материал с мобов острова — что из него крафтят и на каком этапе.' } }] : []),
      ...(v1 ? [] : [{ kind: 'table', title: 'Где брать Kuudra Key', note: 'Ключи и их цены — в гайде Kuudra.', columns: ['Ключ', 'У Emissary', 'С мини-босса'],
        rows: KUUDRA_KEYS.map(k => { const t = KUUDRA_TIERS.find(x => x.key === k.tier), o = kuudraKeyOffer(k.tier); return [{ text: tx`Kuudra ${t.name}`, item: t.keyId }, tx`${o.inputs[0].count} Ench. Red Sand / Mycelium + 2 Nether Star + ${num(o.list)} монет`, k.drop || '—']; }) }]),
    ],
  };
}

export default { id: 'crimson', title: 'Crimson Isle', icon: 'HEAVY_PEARL', group: 'combat', build };
