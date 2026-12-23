// Гайд по эссенциям: что это за валюта, где брать каждую, на что тратить (звёзды и перки Essence Shop)
// и что из этого можно купить прямо сейчас. Расчёт — server/stash/index.js (analyzeEssence).
import { analyzeEssence } from '../stash/index.js';
import { fmt, short, plural, cell, topNext } from './gathering-util.js';
import { tx } from '../../i18n/msg.js';
import { noMarket } from './catalog-kit.js';
import { essenceStatsView, essenceTypesView, essenceInfoView, perksView, starsView, floorEssenceView, essenceWays } from './essence-view.js';
import { linesView } from './dungeon-view.js';

// Кому полезен перк магазина Essence (решение гайда, не факт игры: описания перков — stash/essence-info.js).
// all — всем; class:X — только своему классу Dungeons; иначе занятие, которым игрок должен заниматься.
const PERK_FOR = {
  permanent_health: 'all', permanent_defense: 'all', permanent_strength: 'all', permanent_speed: 'all',
  permanent_intelligence: 'class:mage', catacombs_intelligence: 'class:mage', cold_efficiency: 'class:mage',
  toxophilite: 'class:archer', unbridled_rage: 'class:berserk', heart_of_gold: 'class:healer', diamond_in_the_rough: 'class:tank',
  catacombs_boss_luck: 'dungeons', catacombs_looting: 'dungeons', revive_stone: 'dungeons', catacombs_health: 'dungeons',
  catacombs_defense: 'dungeons', catacombs_strength: 'dungeons', catacombs_crit_damage: 'dungeons', forbidden_blessing: 'dungeons', dungeonbreaker_secrets: 'dungeons',
  strongarm_kuudra: 'kuudra', fresh_tools_kuudra: 'kuudra', headstart_kuudra: 'kuudra', master_kuudra: 'kuudra',
  treasures_of_the_earth: 'mining', dwarven_training: 'mining', eager_miner: 'mining', rhinestone_infusion: 'mining',
  under_pressure: 'mining', high_roller: 'mining', return_to_sender: 'mining', chilled_to_the_bone: 'mining',
  midas_lure: 'trophy', radiant_fisher: 'trophy',
  flat_damage_vs_ender: 'end', mana_after_ender_kill: 'end', inc_zealots_odds: 'end', combat_wisdom_in_end: 'end',
  crimson_training: 'kuudra',
  axed: 'foraging', lumberjack: 'foraging', forest_training: 'foraging', trapped: 'foraging',
};
const low = t => (/^[А-ЯЁ]/.test(t) && !/^[А-ЯЁ]{2}/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
/** key перка → 0 (не нужен), 1 (неясно), 2 (занятие игрока), 3 (всем или свой класс) */
function perkUse(m) {
  const cls = String(m.dungeons?.selectedClass || '').toLowerCase();
  const cata = m.dungeons?.catacombs?.level || 0;
  const k = m.crimson?.kuudra || m.kuudra || {};
  const doing = {
    dungeons: cata >= 5,
    kuudra: Object.values(k).some(n => Number(n) > 0),
    mining: (m.mining?.hotm?.level || 0) >= 3,
    trophy: Object.keys(m.crimson?.trophyFish || m.trophyFish || {}).length > 0,
    foraging: (m.hotfXp || 0) > 0,
    end: (m.slayers?.enderman?.xp || 0) > 0, // Voidgloom: эндермены в Крае
  };
  return key => {
    const f = PERK_FOR[key];
    if (!f) return 1;
    if (f === 'all') return 3;
    if (f.startsWith('class:')) return cls && f === `class:${cls}` ? 3 : 0;
    return doing[f] ? 2 : 0;
  };
}

export function build(m, ctx) {
  const e = analyzeEssence(m, { catalog: ctx.catalog, price: ctx.price, name: ctx.name, owned: ctx.owned });
  // Шаблон v1: карточки; способы «где взять» — из справочника. rows/text остаются для SEO и старых клиентов
  const v1 = !!ctx.catalog;
  const view = (sec, v) => (v1 && v ? { ...sec, view: v } : sec);
  const sections = [];
  const what = [
      'Essence — валюта для улучшений. Она не занимает места в инвентаре: лежит на счёте профиля, у каждого вида — свой (максимум 2 млрд каждого).',
      'Главное применение — звёзды на предметах (✪). Каждая звезда даёт +2% к статам предмета, а данжевым предметам внутри Catacombs — +10% за звезду. Обычно звёзд 5; броня Kuudra и оружие Crimson Isle за Crimson Essence получают их до 10, а Infernal — до 15.',
      'Второе применение — магазины Essence (Essence Shop): перки, которые покупаются один раз и действуют навсегда. Самые полезные — Forbidden-перки за Wither Essence: статы везде, не только в данже.',
      noMarket(ctx) ? 'Essence на этом профиле только своя: Bazaar закрыт.' : 'На Bazaar Essence покупается только с Catacombs 20. Исключение — Forest Essence: её можно купить сразу.',
      'Звёзды ставят в меню Essence Crafting (NPC Malik). Звёзды остаются на предмете: продаёшь предмет — Essence уходит вместе с ним (и предмет со звёздами стоит дороже).',
  ];
  if (v1) { const st = essenceStatsView(ctx, e); sections.push({ kind: 'table', title: 'Essence в цифрах', columns: ['', ''], rows: st.facts, view: st }); }
  sections.push(view({ kind: 'text', title: 'Что такое Essence', text: what }, linesView(what, ['Что это', 'Звёзды', 'Перки', noMarket(ctx) ? 'Своя Essence' : 'Bazaar', 'Где ставят звёзды'])));

  sections.push(view({
    kind: 'table', news: 'essence', title: 'Твои Essence',
    note: noMarket(ctx) ? '«Перки» — сколько перков магазина прокачано до конца.' : 'Цена — мгновенная продажа на Bazaar. «Перки» — сколько перков магазина прокачано до конца.',
    columns: ['Essence', 'Есть', ...(noMarket(ctx) ? [] : ['Стоит']), 'Перки', 'Осталось на перки', 'Можно купить сейчас'],
    rows: e.types.map(t => [
      cell(tx`${t.ru} Essence`, { item: t.id }),
      cell(fmt(t.amount), { tone: t.amount ? undefined : 'muted' }),
      ...(noMarket(ctx) ? [] : [t.value ? short(t.value) : '—']),
      t.perks.length ? cell(tx`${t.perkDone} / ${t.perks.length}`, { tone: t.perkDone === t.perks.length ? 'good' : undefined }) : '—',
      t.perkLeft ? fmt(t.perkLeft) : cell('всё', { tone: 'good' }),
      t.buyable ? cell(tx`${t.buyable} ${plural(t.buyable, 'уровень', 'уровня', 'уровней')}`, { tone: 'good' }) : '—',
    ]),
  }, { ...essenceTypesView(ctx, e), note: noMarket(ctx) ? 'Нажми на Essence — откроется её карточка в вики.' : 'Цена — мгновенная продажа на Bazaar. Нажми на Essence — откроется её карточка в вики.' }));
  const cataTop = [7, 6, 5, 4, 3, 2, 1].find(f => Number(m.dungeons?.masterFloors?.[f]) > 0);
  const fTop = [7, 6, 5, 4, 3, 2, 1].find(f => Number(m.dungeons?.floors?.[f]) > 0);
  const fe = v1 && floorEssenceView(ctx, { myFloor: m.guest ? null : cataTop ? `M${cataTop}` : fTop ? `F${fTop}` : null });
  if (fe) sections.push({ kind: 'table', title: 'Wither и Undead Essence по этажам', columns: ['Этаж', 'За заход'], rows: fe.items.map(t => [t.name, t.facts.map(f => tx`${f[0]} ${f[1]}`).join(', ')]), view: { ...fe, note: 'Сколько Essence лежит в сундуке награды: от дешёвого сундука до самого дорогого. Данные справочника.' } });

  for (const t of e.types) {
    sections.push(view({
      kind: 'text', title: tx`${t.ru} Essence${t.area ? tx` · ${t.area}` : ''}`,
      text: [
        t.info.what,
        tx`Где взять: ${essenceWays(ctx, t).join(' ')}`,
        tx`На что тратить: ${t.info.use.join(' ')}`,
        t.info.shop ? tx`Магазин перков: ${t.info.shop}` : 'Магазин перков: открой меню перков в игре — вики его пока не описывает.',
        t.itemsUsing ? tx`Звёзды за эту Essence ставятся на ${t.itemsUsing} ${plural(t.itemsUsing, 'предмет', 'предмета', 'предметов')} (по NEU).` : 'Звёзд за эту Essence нет.',
      ].filter(Boolean),
    }, { ...essenceInfoView(ctx, t), note: t.info.what }));
    if (t.perks.length) {
      sections.push(view({
        kind: 'table', title: tx`Перки за ${t.ru} Essence`,
        note: 'Цены уровней — по NEU. Описание дано, где эффект ясен; точные проценты — в меню перка в игре.',
        columns: ['Перк', 'Уровень', 'Следующий', 'До конца', 'Что даёт'],
        rows: t.perks.map(p => [
          p.name,
          cell(tx`${p.level} / ${p.max}`, { tone: p.level >= p.max ? 'good' : p.level ? undefined : 'muted' }),
          p.next == null ? cell('куплен', { tone: 'good' }) : cell(fmt(p.next), { tone: p.affordable ? 'good' : undefined }),
          p.left ? fmt(p.left) : '—',
          cell(p.ru || '—', { tone: p.ru ? undefined : 'muted' }),
        ]),
      }, { ...perksView(ctx, t), note: 'Перк покупается один раз и действует навсегда. Цены уровней — из данных игры.' }));
    }
  }

  const stars = e.types.flatMap(t => t.stars.map(s => ({ ...s, t })));
  if (stars.length) {
    sections.push(view({
      kind: 'table', news: 'stars', title: 'Звёзды на твоих предметах',
      note: 'Предметы из инвентаря, гардероба, сундуков и рюкзаков, у которых звёзд меньше максимума.',
      columns: ['Предмет', 'Звёзды', 'Следующая', 'До максимума', 'Где лежит'],
      rows: stars.slice(0, 25).map(s => [
        cell(s.name, { item: s.id }),
        tx`${s.stars} / ${s.max}`,
        cell(tx`${fmt(s.next)} ${s.t.ru}`, { tone: s.affordable ? 'good' : 'warn' }),
        tx`${fmt(s.need)} ${s.t.ru}`,
        cell(s.where || '—', { tone: 'muted' }),
      ]),
    }, { ...starsView(ctx, stars), note: 'Твои предметы, у которых звёзд меньше максимума. Подсвечены те, на следующую звезду которых Essence уже хватает.' }));
  }

  const next = [];
  const use = perkUse(m);
  for (const t of e.types) {
    // Перки по пользе для игрока (класс и занятия), а не по дешевизне; чужой класс и чужие занятия — не советуем
    const can = t.perks.filter(p => p.affordable && use(p.key) > 0).sort((a, b) => use(b.key) - use(a.key) || a.next - b.next);
    if (can.length) {
      const top = can.slice(0, 3);
      next.push({
        title: tx`${t.ru} Essence: возьми ${top.map(p => tx`${p.name} ${p.level + 1}`).join(', ')}`,
        priority: (t.type === 'WITHER' ? 70 : 45) + (use(top[0].key) >= 3 ? 5 : 0),
        why: tx`${top.map(p => tx`${p.name} — ${low(String(p.ru || '').replace(/\.$/, ''))} (${fmt(p.next)})`).join('; ')}. Есть ${fmt(t.amount)}${can.length > top.length ? tx`; по карману ещё ${can.length - top.length} ${plural(can.length - top.length, 'перк', 'перка', 'перков')}` : ''}.`,
        item: t.id,
      });
    }
    const sa = t.stars.find(s => s.affordable);
    if (sa) next.push({ title: tx`Поставь звезду на ${sa.name} (${sa.stars} → ${sa.stars + 1})`, priority: 55, why: tx`Стоит ${fmt(sa.next)} ${t.ru} Essence, у тебя ${fmt(t.amount)}. +2% к статам предмета, в данже больше.`, item: sa.id });
  }
  const forbidden = e.types.find(t => t.type === 'WITHER');
  // Wither Essence дают поздние этажи (с Catacombs 20 — и Bazaar, stash/essence-info.js): раньше это не шаг «сейчас»
  const fLeft = (m.dungeons?.catacombs?.level || 0) >= 20 ? forbidden?.perks.filter(p => p.key.startsWith('permanent_') && p.level < p.max && use(p.key) > 0) || [] : [];
  if (fLeft.length && !next.some(n => n.item === 'ESSENCE_WITHER')) {
    const c = fLeft.reduce((s, p) => s + p.left, 0);
    next.push({ title: tx`Докачай Forbidden-перки: нужно ${fmt(c)} Wither Essence`, priority: 35, why: tx`Статы навсегда и везде: ${fLeft.map(p => tx`${p.name} ${p.level}/${p.max}`).join(', ')}. Wither Essence дают сундуки поздних данжей.`, item: 'ESSENCE_WITHER' });
  }

  const owned = e.types.filter(t => t.amount > 0);
  const allDone = e.types.every(t => t.perkLeft === 0);
  return {
    summary: owned.length
      ? tx`${owned.length} ${plural(owned.length, 'вид', 'вида', 'видов')} Essence на ${short(e.total)}, перков прокачано ${e.types.reduce((s, t) => s + t.perkDone, 0)} из ${e.types.reduce((s, t) => s + t.perks.length, 0)}`
      : 'Essence пока нет: первые дадут данжи и Crystal Hollows',
    status: allDone ? 'done' : owned.length ? 'progress' : 'start',
    level: { label: 'Перки', value: e.types.reduce((s, t) => s + t.perkDone, 0), max: e.types.reduce((s, t) => s + t.perks.length, 0) },
    next: topNext(next),
    sections,
  };
}

export default { id: 'essence', title: 'Essence и перки', icon: 'ESSENCE_WITHER', group: 'other', build };
