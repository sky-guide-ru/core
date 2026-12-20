// Гайд Farming: откуда берётся Farming Fortune, культуры и их инструменты, броня, Equipment, питомцы,
// что открывают уровни, Jacob’s Contest и Anita, деньги с культур. Всё про сам Garden (уровни, участки,
// Visitors, Composter, Pests, Greenhouse) — в гайде Garden (garden.js). Блоки — farming-view.js.
import { petLadderSection, petNextStep } from './pets.js';
import { equipSection, equipNextStep } from './equipment.js';
import { fmt, short, plural, howText, topNext } from './gathering-util.js';
import { nameOf } from './catalog-kit.js';
import { petsView } from './slayer-view.js';
import { tx } from '../../i18n/msg.js';
import {
  farmState, farmStatsView, ffSourcesView, cropsView, armorView, armorNext, farmLevelsView, farmStages, jacobView, cropMoneyView, cropMoneyRows,
  FARMING_CAP, ANITA_FF_MAX, CROP_UPG_GARDEN,
} from './farming-view.js';

export default {
  id: 'farming', title: 'Farming', icon: 'THEORETICAL_HOE_WARTS_3', group: 'farming',
  build(m, ctx) {
    const st = farmState(m, ctx);
    const { guest, medals } = st;
    const next = [];
    const sections = [];
    const add = (sec, view) => { if (view) sections.push({ ...sec, view }); else if (sec.rows?.length || sec.text || sec.items?.length) sections.push(sec); };

    // ---- что дальше ----
    if (st.capPerk < 10) next.push({ title: tx`Подними кап Farming у Anita: ${50 + st.capPerk} → ${FARMING_CAP}`, priority: 85, why: 'Каждый уровень капа стоит медалей Jacob’s Contest и открывает ещё один уровень Farming (Fortune, статы, SkyBlock XP).' });
    if (st.ddPerk < ANITA_FF_MAX) {
      const left = ANITA_FF_MAX - st.ddPerk;
      next.push({ title: tx`Перк Anita Extra Farming Fortune: ${st.ddPerk}/${ANITA_FF_MAX}`, priority: 64, why: tx`Докупи оставшиеся ${left} ${plural(left, 'уровень', 'уровня', 'уровней')} за медали Jacob’s Contest: это постоянный Farming Fortune для всех культур. Медали сейчас: золото ${fmt(medals.gold || 0)}, серебро ${fmt(medals.silver || 0)}, бронза ${fmt(medals.bronze || 0)}.` });
    }
    const open = st.crops.filter(r => st.gl.level >= r.garden);
    const noTool = open.filter(r => r.tool.best < 0);
    const lowTool = open.filter(r => r.tool.best >= 0 && r.tool.best < 2);
    const money = cropMoneyRows(ctx, st);
    // инструмент советуем для самой денежной из открытых культур, без цен — для культуры с лучшим Fortune
    const bestCrop = money.map(r => open.find(c => (c.fid || c.id) === r.id)).find(Boolean) || [...open].sort((a, b) => (b.ff?.total || 0) - (a.ff?.total || 0))[0];
    if (!guest && bestCrop && bestCrop.tool.best < 2 && bestCrop.tool.next) {
      next.push({ title: tx`Инструмент для ${bestCrop.name}: ${ctx.name(bestCrop.tool.next)}`, priority: 70, item: bestCrop.tool.next, why: tx`${money.length ? tx`${bestCrop.name} сейчас приносит тебе больше всех культур. ` : ''}Инструмент культуры даёт больше всего Fortune: до +200 у Mk. III на 50 уровне. ${howText(ctx, bestCrop.tool.next)}.` });
    }
    const an = armorNext(ctx);
    if (an.next) {
      const nm = s => nameOf(ctx.catalog, s.chest.id).replace(/ Chestplate$/, '');
      next.push({ title: tx`Фермерская броня: следующий сет ${nm(an.next)}`, priority: an.top < 4 ? 56 : 42, item: an.next.chest.id, why: tx`${an.cur ? tx`Сейчас лучший сет — ${nm(an.cur)}. ` : ''}${nm(an.next)} даёт +${an.next.ff + an.next.bonus} Farming Fortune${an.next.req ? tx`, нужен ${an.next.req}` : ''}. ${howText(ctx, an.next.chest.id)}.` });
    }
    const eqStep = equipNextStep(ctx, 'farming', 40);
    if (eqStep) next.push(eqStep);
    const petStep = petNextStep(ctx, 'farming');
    if (petStep) next.push(petStep);
    // только то, что уже можно купить на нынешнем уровне Garden (как в гайде Garden)
    if (!guest && st.notMax.some(r => CROP_UPG_GARDEN[r.upg] <= (st.gl?.level || 0))) next.push({ title: tx`Crop Upgrades: ${st.notMax.length} ${plural(st.notMax.length, 'культура', 'культуры', 'культур')} не на максимуме`, priority: 50, why: tx`Каждый уровень даёт +5 Fortune своей культуре. Уровни, цены в Brass и остальное про Garden — в гайде Garden.` });

    // ================= Секции =================
    const stv = farmStatsView(ctx, st);
    if (!guest) sections.push({ kind: 'table', title: 'Farming в цифрах', columns: ['', ''], rows: stv.tiles.map(t => [t.label, String(t.text ?? t.value ?? '')]), view: stv });

    const ffv = ffSourcesView(ctx, st);
    sections.push({
      kind: 'table', news: 'ff', title: 'Откуда берётся Farming Fortune',
      note: guest ? 'Каждые 100 Farming Fortune дают ещё один дроп с каждой культуры. Источники складываются.'
        : 'Каждые 100 Farming Fortune дают ещё один дроп с каждой культуры. Полоса показывает, сколько из источника уже взято. Бонусы комплектов и временные бонусы в сумму не входят.',
      columns: ['Источник', 'Сколько'], rows: ffv.items.map(t => [t.name, String(t.value ?? '')]), view: ffv,
    });

    const cv = cropsView(ctx, st);
    sections.push({
      kind: 'table', news: 'crops', title: 'Культуры и инструменты',
      note: guest ? 'У каждой культуры свой инструмент: Mk. I продаёт SkyMart за Brass, Mk. II и Mk. III крафтятся за Jacob’s Ticket и сжатые культуры. Нажми на ступень — откроется карточка.'
        : 'Farming Fortune посчитан по каждой культуре отдельно: общий, инструмент и Crop Upgrade. ✓ — инструменты, которые у тебя есть. Нажми на ступень — откроется карточка.',
      columns: ['Культура', 'Garden', 'Инструмент'], rows: st.crops.map(r => [r.name, String(r.garden), r.tool.have ? ctx.name(r.tool.have) : ctx.name(r.tools[2])]), view: cv,
    });

    add({
      kind: 'table', news: 'armor', title: 'Броня фермера',
      note: 'Комплекты из справочника от слабого к сильному. Число на плитке — статы четырёх частей вместе с бонусом полного комплекта.',
      columns: ['Комплект', 'Farming Fortune'], rows: an.sets.map(s => [nameOf(ctx.catalog, s.chest.id).replace(/ Chestplate$/, ''), tx`+${s.ff + s.bonus}`]),
    }, armorView(ctx, st));

    sections.push(equipSection(ctx, 'farming'));
    const petSec = petLadderSection(ctx, 'farming');
    const petV = ctx.catalog ? petsView(petSec) : null;
    sections.push(petV ? { ...petSec, view: petV } : petSec);

    const stages = farmStages(ctx, st);
    if (stages) sections.push({ kind: 'text', news: 'farm-path', title: 'Путь по этапам', note: 'Инструменты, броня, Equipment, питомцы и аксессуары Farming из справочника по этапам игры. Этап — по полному пути добычи, как в вики. Нажми на вещь — откроется её карточка.', text: [tx`Вещей в справочнике: ${stages.total}.`], view: stages });

    add({
      kind: 'text', title: 'Что открывают уровни Farming',
      note: 'Вещи справочника, которые можно носить с этого уровня Farming. Нажми на значок — откроется карточка.',
      text: ['Требования к уровню Farming стоят на броне, инструментах и Equipment.'],
    }, farmLevelsView(ctx, st));

    const jv = jacobView(ctx, st);
    sections.push({
      kind: 'checklist', title: 'Jacob’s Contest и Anita',
      note: 'Медали тратятся у Anita на кап Farming и Extra Farming Fortune, Jacob’s Ticket — на инструменты Mk. II и Mk. III.',
      items: [
        { text: tx`Кап Farming: ${50 + st.capPerk}/60`, done: st.capPerk >= 10, hint: 'Anita → Farming Level Cap, за медали' },
        { text: tx`Extra Farming Fortune: ${st.ddPerk}/15`, done: st.ddPerk >= 15, hint: 'Anita, за медали' },
        { text: tx`Медали: ${fmt(medals.gold || 0)} золотых, ${fmt(medals.silver || 0)} серебряных, ${fmt(medals.bronze || 0)} бронзовых`, done: true, hint: 'Бронза — топ 60% участников, серебро — 30%, золото — 10%; платина и бриллиант (5% и 2%) идут в зачёт уникальных наград' },
      ],
      view: jv,
    });

    const methods = (ctx.analysis?.methods || []).filter(x => x.tag === 'Farming');
    const mv = cropMoneyView(ctx, st, money);
    sections.push({
      kind: 'table', news: 'crop-money', title: 'Заработок Farming',
      note: mv ? (guest ? 'Доход с часа фарма по ценам прямо сейчас, если продавать в самой выгодной форме. Для примера взят Farming Fortune 1 000.' : 'Доход с часа фарма по ценам прямо сейчас и по твоему Farming Fortune на каждой культуре. Подробнее — страница «Заработок», вкладка «Культуры».')
        : 'Доход по живым ценам, если модуль цен уже посчитал. Подробнее — страница «Заработок», вкладка «Культуры».',
      columns: ['Способ', 'Монет в час', 'Как'],
      rows: [
        ...methods.map(x => [x.title, x.coinsPerHour ? short(x.coinsPerHour) : '—', x.detail || x.desc || '']),
        ...(!methods.length ? [['Фарм лучшей культуры', 'по ценам', 'Культура и форма продажи считаются на странице «Заработок»']] : []),
        ['Pests', 'по ценам', 'Pest-дропы и Pests для Pesthunter Phillip'],
        ['Compost', 'пассивно', 'Composter с прокачанными Speed и Multi Drop, продажа на Bazaar'],
      ],
      ...(mv ? { view: mv } : {}), link: { href: '#/guides/garden', text: 'Pests, Composter и Visitors — в гайде Garden →' },
    });

    const allMk3 = open.length > 0 && !noTool.length && !lowTool.length;
    const status = guest ? 'start' : st.level >= FARMING_CAP && st.ddPerk >= ANITA_FF_MAX && allMk3 ? 'done' : st.level ? 'progress' : 'start';
    return {
      summary: guest ? tx`Farming Fortune по источникам, инструменты и броня по культурам, Jacob’s Contest и деньги с фарма`
        : [tx`Farming ${st.level}`, st.fort?.general?.total ? tx`Farming Fortune ${fmt(st.fort.general.total)}` : null, tx`Mk. III у ${open.filter(r => r.tool.best >= 2).length} из ${st.crops.length} культур`, tx`Anita ${st.ddPerk}/${ANITA_FF_MAX}`].filter(Boolean).join(' · '),
      status,
      level: { label: 'Уровень Farming', value: st.level, max: FARMING_CAP },
      next: guest ? [] : topNext(next),
      sections,
    };
  },
};
