// Гайд Garden: уровни и что они открывают, участки, Crop Upgrades, Visitors, Composter, Pests и пылесосы,
// Greenhouse и мутации, Garden Chips. Про Farming Fortune, инструменты и броню — гайд Farming (farming.js).
// Разбор профиля общий с Farming (farming-view.js → farmState), блоки — garden-view.js.
import { noMarket } from './catalog-kit.js';
import { equipSection } from './equipment.js';
import { fmt, short, plural, ladderPos, howText, topNext } from './gathering-util.js';
import { tx } from '../../i18n/msg.js';
import { farmState, prettyNpc, VACUUMS, CROP_UPG_GARDEN } from './farming-view.js';
import {
  gardenStatsView, gardenLevelsView, plotsView, cropUpgradesView, visitorsView, composterView, pestsView, pestKindsView, greenhouseView, mutationsView, chipsView,
} from './garden-view.js';

export default {
  id: 'garden', title: 'Garden', icon: 'COMPOST', group: 'farming',
  build(m, ctx) {
    const st = farmState(m, ctx);
    const { guest, g, gl } = st;
    const next = [];
    const sections = [];
    const add = (sec, view) => { if (view) sections.push({ ...sec, view }); else if (sec.rows?.length || sec.text) sections.push(sec); };

    // ---- что дальше ----
    const can = st.notMax.filter(r => CROP_UPG_GARDEN[r.upg] <= gl.level);
    // уровень Crop Upgrades ограничен уровнем Garden (вики The_Garden/Leveling_Rewards, Max Crop Upgrade): нечего купить — нет шага
    if (can.length) {
      const cheap = [...can].sort((a, b) => a.nextCopper - b.nextCopper).slice(0, 5);
      next.push({
        title: tx`Crop Upgrades: ${st.notMax.length} ${plural(st.notMax.length, 'культура', 'культуры', 'культур')} не на максимуме`, priority: 72,
        why: tx`Каждый уровень даёт +5 Farming Fortune своей культуре. Brass ${fmt(st.copper)}, на всё нужно ${fmt(st.copperAll)}. Дешевле всего: ${cheap.map(r => tx`${r.name} ${r.upg}/${st.maxUpg} (${fmt(r.nextCopper)} Brass)`).join(', ')}.`,
      });
    }
    if (st.plots.have < st.plots.total) {
      const t = st.plots.known ? st.plots.tiers.find(x => x.have < x.total && x.garden <= gl.level) : null;
      const nc = t?.next;
      next.push({
        title: tx`Открой участок Garden: ${st.plots.have}/${st.plots.total}`, priority: 46,
        why: tx`Каждый участок даёт +3 Farming Fortune и место под культуры.${nc ? tx` Следующий стоит ${nc.amount}× ${ctx.name(nc.item)}${ctx.price(nc.item) ? tx` (~${short(ctx.price(nc.item) * nc.amount)} монет)` : ''}.` : ''} Desk → Configure Plots.`,
      });
    }
    // Composter: Speed с Garden 2, Multi Drop с Garden 4 (garden-view LEVEL_EXTRA, вики The Garden)
    if (st.compLow.length && gl.level >= 2) {
      const sp = st.comp.find(r => r.k === 'speed'), md = st.comp.find(r => r.k === 'multi_drop');
      next.push({
        title: gl.level >= 4 ? tx`Прокачай Composter: Speed ${sp.lvl}/${sp.max}, Multi Drop ${md.lvl}/${md.max}` : tx`Прокачай Composter: Speed ${sp.lvl}/${sp.max}`, priority: sp.lvl < 10 ? 58 : 36,
        why: tx`Composter сам делает Compost из органики и топлива: им платишь за участки${noMarket(ctx) ? '' : tx`, а лишнее продаёшь на Bazaar${ctx.price('COMPOST') ? tx` (Compost ~${short(ctx.price('COMPOST'))})` : ''}`}. ${sp.next ? tx`Следующий Speed: ${fmt(sp.next.copper)} Brass + ${Object.entries(sp.next.items || {}).map(([i, k]) => tx`${k}× ${ctx.name(i.toUpperCase())}`).join(', ')}.` : ''}`,
      });
    }
    if (st.visitors.length) {
      const priced = st.visitors.map(v => ({ ...v, cost: v.wants.reduce((s, w) => s + ctx.price(w.id) * w.amount, 0) }));
      next.push({
        title: tx`Обслужи Visitors в Garden: ${st.visitors.length} ждут`, priority: 60,
        why: tx`Visitors дают Brass, опыт Garden и Farming XP, иногда редкие дропы. Сейчас: ${priced.slice(0, 5).map(v => tx`${prettyNpc(v.npc)} — ${v.wants.map(w => tx`${fmt(w.amount)}× ${ctx.name(w.id)}`).join(', ')}${v.cost ? tx` (~${short(v.cost)})` : ''}`).join('; ')}.`,
      });
    }
    const vac = ladderPos(ctx, VACUUMS);
    if (gl.level >= 5 && vac.best < 3) next.push({ title: tx`Пылесос для Pests: ${vac.next ? ctx.name(vac.next) : '—'}`, priority: 38, item: vac.next || undefined, why: tx`Pests появляются при фарме и режут Farming Fortune, когда их 4 и больше. Пылесос засасывает их и даёт Pest-дропы. ${vac.next ? howText(ctx, vac.next) : ''}` });
    if (gl.level < gl.max) {
      // что откроет следующий уровень — из того же блока «Что открывают уровни Garden» (справочник), вещи там же
      const up = (gardenLevelsView(ctx, st).items.find(x => x.key === `g${gl.level + 1}`)?.list || [])
        .filter(t => !/^Вещи:/.test(t)).slice(0, 3); // строки уже переведены (garden-view): не переделываем
      next.push({ title: tx`Подними Garden до ${gl.level + 1}`, priority: 54,
        why: tx`${up.length ? tx`Откроет: ${up.join('; ')}. ` : ''}Осталось ${fmt(gl.toNext)} Garden XP: его дают Visitors и вехи культур. Вещи с требованием уровня — в блоке «Что открывают уровни Garden».` });
    }

    // ================= Секции =================
    const stv = gardenStatsView(ctx, st);
    if (!guest) sections.push({ kind: 'table', title: 'Garden в цифрах', columns: ['', ''], rows: stv.tiles.map(t => [t.label, String(t.text ?? t.value ?? '')]), view: stv });

    sections.push({
      kind: 'steps', title: 'Как развивать Garden',
      items: [
        { title: 'Visitors каждый день', text: 'Visitors приходят сами (до 5 в очереди). Это главный источник Brass и опыта Garden; редкие Visitors дают ценные дропы.', current: st.visitors.length > 0 },
        { title: 'Crop Upgrades и участки', text: tx`Brass → Crop Upgrades (+5 Fortune за уровень, максимум ${st.maxUpg}). Compost → новые участки.`, done: !st.notMax.length && st.plots.have >= st.plots.total },
        { title: 'Composter', text: noMarket(ctx) ? 'Прокачай Speed и Multi Drop: пассивный Compost на участки.' : 'Прокачай Speed и Multi Drop: пассивный Compost на участки и на продажу.', done: !st.compLow.length },
        { title: 'Pests', text: 'Pests: пылесос, Sprayonator и Hedgehog. Pest-дропы продаются, а за Pests Pesthunter Phillip продаёт снаряжение Pesthunter’s.' },
        { title: 'Greenhouse', text: 'С Garden 7: растения растут и без тебя, а мутации дают Ethereal Vine и материалы для чипов и снаряжения.' },
        { title: 'Garden Chips', text: 'Постоянные бонусы к Farming: чипы включаются один раз и качаются за Sowdust.' },
      ],
    });

    const lv = gardenLevelsView(ctx, st);
    sections.push({
      kind: 'table', news: 'levels', title: 'Что открывают уровни Garden',
      note: 'Garden XP дают Visitors и вехи культур. Каждый уровень даёт 10 SkyBlock XP и ускоряет рост культур. Вещи с требованием уровня — из справочника: нажми на значок.',
      columns: ['Уровень', 'Что открывает'], rows: lv.items.map(t => [t.name, t.list.join('; ')]), view: lv,
    });

    const pv = plotsView(ctx, st);
    sections.push({
      kind: 'table', news: 'plots', title: 'Участки',
      note: 'В Garden 24 участка 96×96 вокруг Barn. Цена зависит от группы и от того, сколько участков этой группы уже открыто, а не от номера участка. Каждый участок даёт +3 Farming Fortune и 5 SkyBlock XP.',
      columns: ['Группа', 'Требование'], rows: pv.items.map(t => [t.name, t.sub]), view: pv,
    });

    const uv = cropUpgradesView(ctx, st);
    sections.push({
      kind: 'table', news: 'upgrades', title: 'Crop Upgrades',
      note: guest ? 'Покупаются в Desk за Brass отдельно для каждой культуры. Каждый уровень даёт +5 Crop Fortune и 1 SkyBlock XP.'
        : 'Покупаются в Desk за Brass отдельно для каждой культуры. Сначала те, что дешевле докупить; подсвечены уровни, на которые уже хватает Brass.',
      columns: ['Культура', 'Crop Upgrade', 'Brass до максимума'],
      rows: st.crops.map(r => [r.name, `${r.upg}/${st.maxUpg}`, r.copperLeft ? fmt(r.copperLeft) : '—']), view: uv,
    });

    const vv = visitorsView(ctx, st);
    sections.push({
      kind: 'table', news: 'visitors', title: 'Visitors',
      note: guest ? 'Гости приходят в Garden с просьбами. За каждую дают Brass, Garden XP и Farming XP.'
        : noMarket(ctx) ? tx`Кто ждёт прямо сейчас. Обслужено всего: ${fmt(g.visitorsServed || 0)}.` : tx`Кто ждёт прямо сейчас и сколько стоит купить просьбу на Bazaar. Обслужено всего: ${fmt(g.visitorsServed || 0)}.`,
      columns: ['Гость', 'Просит'], rows: st.visitors.map(v => [prettyNpc(v.npc), v.wants.map(w => tx`${fmt(w.amount)}× ${ctx.name(w.id)}`).join(', ') || '—']), view: vv,
    });

    const cv = composterView(ctx, st);
    sections.push({
      kind: 'table', news: 'composter', title: 'Composter',
      note: noMarket(ctx) ? 'Composter превращает культуры и другую органику в Compost и тратит топливо, например Biofuel. Compost идёт на новые участки.' : 'Composter превращает культуры и другую органику в Compost и тратит топливо, например Biofuel. Compost идёт на участки и продаётся на Bazaar.',
      columns: ['Улучшение', 'Уровень'], rows: st.comp.map(r => [r.k, `${r.lvl}/${r.max}`]), view: cv,
    });

    const pk = pestKindsView(ctx, st);
    sections.push({
      kind: 'table', news: 'pests', title: 'Pests и пылесосы',
      note: 'Pests мешают фарму, но сами приносят деньги: редкие дропы, питомцы и чипы.',
      columns: ['Правило', 'Что значит'], rows: [], view: pestsView(ctx, st),
    });
    sections.push({
      kind: 'table', news: 'pest-kinds', title: 'Виды Pests',
      note: 'У каждой культуры свой Pest с редким дропом. Приманка — материал для Sprayonator. Нажми на плитку — откроется карточка дропа.',
      columns: ['Pest', 'Культура', 'Редкий дроп'], rows: pk.items.map(t => [t.name, t.sub, t.facts[0][1]]), view: pk,
    });
    sections.push(equipSection(ctx, 'pests'));

    sections.push({
      kind: 'table', news: 'greenhouse', title: 'Greenhouse',
      note: 'Отдельный участок с Garden 7: растения в клетках влияют друг на друга и дают мутации.',
      columns: ['Правило', 'Что значит'], rows: [], view: greenhouseView(ctx, st),
    });
    add({
      kind: 'text', news: 'mutations', title: 'Мутации',
      note: 'Кнопка «Схема посадки» в плитке показывает раскладку: в золотой клетке вырастет мутация, вокруг — что посадить. Соседей можно менять местами.',
      text: ['Мутации вырастают в Greenhouse, когда рядом стоят нужные растения.'],
    }, mutationsView(ctx, st));

    add({
      kind: 'text', news: 'chips', title: 'Garden Chips',
      note: 'Чипы и где их взять — из справочника. Нажми на чип — откроется его карточка.',
      text: ['Garden Chips дают постоянные бонусы к Farming и качаются за Sowdust.'],
    }, chipsView(ctx, st));

    const upgSum = st.crops.reduce((a, r) => a + r.upg, 0);
    const status = guest ? 'start' : gl.level >= gl.max && !st.notMax.length && st.plots.have >= st.plots.total ? 'done' : gl.level ? 'progress' : 'start';
    return {
      summary: guest ? tx`Уровни Garden, участки, Crop Upgrades, Visitors, Composter, Pests, Greenhouse с мутациями и Garden Chips`
        : [tx`Garden ${gl.level}/${gl.max}`, tx`участки ${st.plots.have}/${st.plots.total}`, tx`Crop Upgrades ${upgSum}/${st.crops.length * st.maxUpg}`, st.visitors.length ? tx`Visitors ждут: ${st.visitors.length}` : null].filter(Boolean).join(' · '),
      status,
      level: { label: 'Уровень Garden', value: gl.level, max: gl.max },
      next: guest ? [] : topNext(next),
      sections,
    };
  },
};
