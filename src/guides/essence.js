// Гайд по эссенциям: что это за валюта, где брать каждую, на что тратить (звёзды и перки Essence Shop)
// и что из этого можно купить прямо сейчас. Расчёт — server/stash/index.js (analyzeEssence).
import { analyzeEssence, essencePerks } from '../stash/index.js';
import { getCatalog } from '../plan/catalog-link.js';
import { fmt, short, plural, cell, topNext } from './gathering-util.js';
import { tx } from '../../i18n/msg.js';
import { essenceStatsView, essenceTypesView, essenceInfoView, perksView, starsView, floorEssenceView, essenceWays } from './essence-view.js';
import { linesView } from './dungeon-view.js';

// Кому нужен перк магазина Essence — решение гайда (что он даёт — справочник, catalog/data/essence-facts.json): on — занятию игрока, stat — всем, но своему
// классу Dungeons в первую очередь, xp — опыт своего класса. Перка в таблице нет — польза узкая (одно событие, один вид добычи): такой — последним
const HIT = ['berserk', 'archer'], LIVE = ['tank', 'healer'], CAST = ['mage'];
const PERK_FOR = {
  permanent_strength: p => p.stat(HIT), permanent_intelligence: p => p.stat(CAST), permanent_health: p => p.stat(LIVE), permanent_defense: p => p.stat(LIVE),
  forbidden_blessing: p => p.on('dungeons'), dungeonbreaker_secrets: p => p.on('dungeons'),
  catacombs_strength: p => p.on('dungeons') && p.stat(HIT), catacombs_crit_damage: p => p.on('dungeons') && p.stat(HIT), catacombs_intelligence: p => p.on('dungeons') && p.stat(CAST),
  catacombs_health: p => p.on('dungeons') && p.stat(LIVE), catacombs_defense: p => p.on('dungeons') && p.stat(LIVE),
  catacombs_boss_luck: p => p.on('dungeons'), catacombs_looting: p => p.on('dungeons'), revive_stone: p => p.on('dungeons'), cooled_forges: p => p.on('dungeons'),
  unbridled_rage: p => p.xp('berserk'), toxophilite: p => p.xp('archer'), cold_efficiency: p => p.xp('mage'), heart_of_gold: p => p.xp('healer'), diamond_in_the_rough: p => p.xp('tank'),
  strongarm_kuudra: p => p.on('kuudra'), fresh_tools_kuudra: p => p.on('kuudra'), headstart_kuudra: p => p.on('kuudra'), master_kuudra: p => p.on('kuudra'), crimson_training: p => p.on('kuudra'),
  bane: p => p.on('spiders'), vermin_control: p => p.on('spiders'), spider_training: p => p.on('spiders'),
  inc_zealots_odds: p => p.on('end'), combat_wisdom_in_end: p => p.on('end'), fero_vs_dragons: p => p.on('dragons'), edrag_cd: p => p.pet('ENDER_DRAGON'),
  eager_miner: p => p.on('mining'), dwarven_training: p => p.on('mining'), rhinestone_infusion: p => p.on('mining'), high_roller: p => p.on('nucleus'),
  dwarven_expertise: p => p.on('glacite'), frozen_skin: p => p.on('glacite'),
  midas_lure: p => p.on('trophy'), radiant_fisher: p => p.on('trophy'), chilled_to_the_bone: p => p.on('trophy'),
  lumberjack: p => p.on('foraging'), forest_training: p => p.on('foraging'), axed: p => p.on('foraging'),
};
const low = t => (/^[А-ЯЁ]/.test(t) && !/^[А-ЯЁ]{2}/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
/** key перка → 0 (не нужен), 1 (узкая польза или чужой класс), 2 (занятие игрока), 3 (стат своего класса) */
function perkUse(m) {
  const cls = String(m.dungeons?.selectedClass || '').toLowerCase(), some = o => Object.values(o || {}).some(n => Number(n) > 0);
  const doing = {
    dungeons: (m.dungeons?.catacombs?.level || 0) >= 5,
    kuudra: some(m.crimson?.kuudra),
    mining: (m.mining?.hotm?.level || 0) >= 3,
    nucleus: (m.mining?.nucleusRuns || 0) > 0,
    glacite: (m.mining?.powder?.glacite || 0) > 0,
    trophy: Object.keys(m.crimson?.trophyFish || {}).length > 0,
    foraging: (m.hotfXp || 0) > 0,
    spiders: (m.slayers?.spider?.xp || 0) > 0,
    end: (m.slayers?.enderman?.xp || 0) > 0, // Voidgloom: Enderman в The End
    dragons: Object.entries(m.bestiaryKills || {}).some(([k, v]) => /_dragon_100$/.test(k) && !/^(master_|reindrake)/.test(k) && Number(v) > 0),
  };
  const who = {
    on: k => (doing[k] ? 2 : 0),
    stat: list => (list.includes(cls) ? 3 : cls ? 1 : 2),
    xp: c => (cls === c && doing.dungeons ? 2 : 0),
    pet: type => ((m.pets || []).some(p => p?.type === type) ? 2 : 0),
  };
  return key => (PERK_FOR[key] ? PERK_FOR[key](who) || 0 : 1);
}
const byUse = use => (a, b) => use(b.key) - use(a.key) || a.next - b.next;
/** Перки магазина этого вида Essence ('GOLD'), которые нужны самому игроку — его классу и занятиям: ещё не докачанные, от полезного к дешёвому */
export function usefulPerks(m, type, cat = getCatalog()) {
  const use = perkUse(m);
  return essencePerks(cat, type, m.perks).filter(p => p.next != null && use(p.key) >= 2).sort(byUse(use));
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
      'Второе применение — магазины Essence (Essence Shop): перки, которые покупаются один раз и действуют навсегда. Какой нужнее, зависит от занятия: шахтёру — Eager Miner и Rhinestone Infusion, лесорубу — Lumberjack, в Dungeons — статы за Undead Essence. Forbidden-перки за Wither Essence дают статы везде, но понемногу.',
      'На Bazaar Essence покупается только с Catacombs 20. Исключения — Forest и Fossil Essence: их можно купить сразу.',
      'Звёзды ставят в меню Essence Crafting (NPC Malik). Звёзды остаются на предмете: продаёшь предмет — Essence уходит вместе с ним (и предмет со звёздами стоит дороже).',
  ];
  if (v1) { const st = essenceStatsView(ctx, e); sections.push({ kind: 'table', title: 'Essence в цифрах', columns: ['', ''], rows: st.facts, view: st }); }
  sections.push(view({ kind: 'text', title: 'Что такое Essence', text: what }, linesView(what, ['Что это', 'Звёзды', 'Перки', 'Bazaar', 'Где ставят звёзды'])));

  sections.push(view({
    kind: 'table', news: 'essence', title: 'Твои Essence',
    note: 'Цена — мгновенная продажа на Bazaar. «Перки» — сколько перков магазина прокачано до конца.',
    columns: ['Essence', 'Есть', 'Стоит', 'Перки', 'Осталось на перки', 'Можно купить сейчас'],
    rows: e.types.map(t => [
      cell(tx`${t.ru} Essence`, { item: t.id }),
      cell(fmt(t.amount), { tone: t.amount ? undefined : 'muted' }),
      t.value ? short(t.value) : '—',
      t.perks.length ? cell(tx`${t.perkDone} / ${t.perks.length}`, { tone: t.perkDone === t.perks.length ? 'good' : undefined }) : '—',
      t.perkLeft ? fmt(t.perkLeft) : cell('всё', { tone: 'good' }),
      t.buyable ? cell(tx`${t.buyable} ${plural(t.buyable, 'уровень', 'уровня', 'уровней')}`, { tone: 'good' }) : '—',
    ]),
  }, { ...essenceTypesView(ctx, e), note: 'Цена — мгновенная продажа на Bazaar. Нажми на Essence — откроется её карточка в вики.' }));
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
        note: 'Перк покупается один раз и действует навсегда. Цены уровней — из данных игры, что даёт перк — вики.',
        columns: ['Перк', 'Уровень', 'Следующий', 'До конца', 'Что даёт'],
        rows: t.perks.map(p => [
          p.name,
          cell(tx`${p.level} / ${p.max}`, { tone: p.level >= p.max ? 'good' : p.level ? undefined : 'muted' }),
          p.next == null ? cell('куплен', { tone: 'good' }) : cell(fmt(p.next), { tone: p.affordable ? 'good' : undefined }),
          p.left ? fmt(p.left) : '—',
          cell(p.ru || '—', { tone: p.ru ? undefined : 'muted' }),
        ]),
      }, { ...perksView(ctx, t), note: 'Перк покупается один раз и действует навсегда. Цены уровней — из данных игры, что даёт перк — вики.' }));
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
    const can = t.perks.filter(p => p.affordable && use(p.key) > 0).sort(byUse(use));
    if (can.length) {
      const top = can.slice(0, 3);
      next.push({
        title: tx`${t.ru} Essence: возьми ${top.map(p => tx`${p.name} ${p.level + 1}`).join(', ')}`,
        priority: (t.type === 'WITHER' ? 70 : 45) + (use(top[0].key) >= 3 ? 5 : 0),
        why: tx`${top.map(p => tx`${p.name} — ${low(p.ru || '')} (${fmt(p.next)})`).join('; ')}. Есть ${fmt(t.amount)}${can.length > top.length ? tx`; по карману ещё ${can.length - top.length} ${plural(can.length - top.length, 'перк', 'перка', 'перков')}` : ''}.`,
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
