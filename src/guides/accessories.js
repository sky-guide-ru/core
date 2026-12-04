// Гайд Accessories: как растёт Accessory Power, что добрать дальше, линейки, откуда берутся аксессуары,
// Powers и Tuning у Maxwell, слоты Accessory Bag и цена одного очка. Аксессуары — из справочника (catalog),
// свои аксессуары и шаги — из разбора профиля (analysis.acc), Powers — analysis/maxwell.js.
import { tx } from '../../i18n/msg.js';
import { num, fmtCoins, plural, sortNext } from './combat/util.js';
import { maxwellAnalysis } from '../analysis/maxwell.js';
import {
  accIndex, accStatsView, rarityView, rulesView, stepsView, familiesView, waysView, accStages, powersView, tuningView,
  slotsView, apMoneyView, scaleView, powerAp, AP_RULES,
} from './accessories-view.js';

const RAR = [['Common', 3], ['Uncommon', 5], ['Rare', 8], ['Epic', 12], ['Legendary', 16], ['Mythic', 22], ['Special', 3], ['Very Special', 5]];

export function build(m, ctx) {
  const acc = ctx.analysis?.acc || null;
  const guest = !!m.guest || !!acc?.hidden;
  const mp = Math.round(Number(acc?.calculatedMp) || Number(m.magicalPower) || 0);
  const mx = maxwellAnalysis(m);
  const ix = accIndex(ctx.catalog);
  const sections = [];
  const add = (sec, view) => { if (view) sections.push({ ...sec, view }); else if (sec.rows?.length || sec.text) sections.push(sec); };

  const st = accStatsView(ctx);
  if (st) sections.push({ kind: 'table', title: 'Accessories в цифрах', columns: ['', ''], rows: [['Accessory Power', num(mp)], ...st.tiles.map(t => [t.label, String(t.text ?? t.value ?? '')])], view: st });

  add({
    kind: 'table', news: 'ap', title: 'Сколько Accessory Power даёт редкость',
    note: 'Очки считаются по редкости аксессуара в Accessory Bag. Recombobulator 3000 поднимает редкость на ступень.',
    columns: ['Редкость', 'Accessory Power'], rows: RAR.map(([r, v]) => [r, tx`+${v}`]),
  }, rarityView(ctx));

  add({ kind: 'table', title: 'Правила Accessory Power', note: 'Сверено с вики 04.12.2026.', columns: ['Правило', 'Что значит'], rows: AP_RULES.map(r => [...r]) }, rulesView());

  const steps = stepsView(ctx);
  if (steps) {
    sections.push({
      kind: 'table', news: 'next', title: 'Что сделать дальше',
      note: 'Шаги по твоей сумке от самого дешёвого за 1 Accessory Power: купить недостающий, улучшить свой, Recombobulator 3000, Accessory Enrichment. Полный список с фильтрами — в разделе «Аксессуары».',
      columns: ['Шаг', 'Прирост', 'Цена'],
      rows: steps.items.map(t => [t.name, t.value, t.facts[0][1]]),
      view: steps, link: { href: '#/accessories', text: 'Все аксессуары и недостающие — в разделе «Аксессуары» →' },
    });
  }

  const fam = familiesView(ctx);
  add({
    kind: 'table', news: 'lines', title: guest ? 'Линейки аксессуаров' : 'Твои линейки: следующая ступень',
    note: guest ? 'Из одной линейки в сумке считается только старший аксессуар. Нажми на вещь — откроется её карточка в вики.'
      : 'Линейки, где у тебя уже есть младшая ступень, от дешёвого за 1 Accessory Power. ✓ — ступени, которые у тебя есть.',
    columns: ['Аксессуар', 'Линейка'], rows: (fam?.items || []).map(t => [t.name, t.path.map(p => p.name).join(' → ')]),
  }, fam);

  add({
    kind: 'text', news: 'ways', title: 'Откуда берутся аксессуары',
    note: 'Главный способ добычи каждой линейки — из справочника. В списке сначала то, что дешевле добрать.',
    text: ['Аксессуары крафтят по коллекциям и Slayers, покупают у NPC, выбивают с мобов, получают из сундуков Dungeons и за квесты и события.'],
  }, waysView(ctx));

  const stages = accStages(ctx, { hereLabel: tx`ты здесь · ${num(mp)} Accessory Power` });
  if (stages) sections.push({ kind: 'text', news: 'acc-path', title: 'Путь по этапам', note: 'Все аксессуары справочника по этапам игры. Этап — по полному пути добычи, как в вики. Нажми на вещь — откроется её карточка.', text: [tx`Аксессуаров в справочнике: ${ix.all.size}, линеек: ${ix.families.length}.`], view: stages });

  sections.push({
    kind: 'table', title: 'Что даёт рост Accessory Power',
    note: tx`Статы выбранной Power растут вместе с Accessory Power, но всё медленнее: каждые следующие 100 очков дают меньше прежних.${guest ? '' : tx` Считается от твоих ${num(powerAp(ctx))}.`}`,
    columns: ['Прибавка', 'К статам Power'], rows: scaleView(ctx).items.map(t => [t.name, t.value]), view: scaleView(ctx),
  });

  const pv = powersView(ctx, mx);
  add({
    kind: 'table', news: 'powers', title: 'Powers: какую выбрать',
    note: tx`Power выбирают у Maxwell (Accessory Bag → Thaumaturgy). Чтобы открыть Power из камня, Maxwell нужно отдать 9 одинаковых Power Stones.${guest ? '' : tx` Порядок — по пользе для твоего стиля: ${mx?.roleLabel || ''}.`}`,
    columns: ['Power', 'Камень', 'Combat'], rows: (mx?.powers || []).map(p => [p.power, p.stoneName, String(p.reqCombat)]),
  }, pv);
  if (mx?.starter?.length) sections.push({ kind: 'text', title: 'Стартовые Powers', text: [tx`Без камней доступны: ${mx.starter.join(', ')}. Часть открывается с Combat 15. Powers из камней заметно сильнее.`] });

  const tv = tuningView(ctx, mx);
  sections.push({
    kind: 'table', news: 'tuning', title: 'Tuning Points',
    note: tx`Каждые 10 Accessory Power дают 1 Tuning Point, ещё по одному — Accessory Enrichment на Legendary и Mythic аксессуарах. Очки бесплатно перекладываются у Maxwell.${!guest && mx?.tuning ? tx` У тебя ${mx.tuning.points}, свободно ${mx.tuning.free}. ${mx.tuning.advice}` : ''}`,
    columns: ['Стат', 'За одно очко'], rows: tv.items.map(t => [t.name, t.value]), view: tv,
  });

  const sv = slotsView(ctx);
  sections.push({
    kind: 'table', news: 'slots', title: 'Слоты Accessory Bag',
    note: 'Когда слоты кончаются, новый аксессуар в сумку не положить. Максимум в игре — 290 слотов.',
    columns: ['Источник', 'Слоты'], rows: sv.items.map(t => [t.name, t.value]), view: sv,
  });

  const money = apMoneyView(ctx);
  if (money) {
    sections.push({
      kind: 'table', news: 'ap-money', title: 'Сколько стоит 1 Accessory Power',
      note: 'Цена одного очка разными способами по ценам прямо сейчас. Чем больше сумка, тем дороже каждое следующее очко: дешёвые аксессуары кончаются первыми.',
      columns: ['Способ', 'За 1 Accessory Power'], rows: money.items.map(t => [t.name, t.value]), view: money,
    });
  }

  const next = [];
  const s0 = (acc?.steps || []).find(s => s.cost && s.gain > 0);
  if (!guest && s0) next.push({ title: tx`${s0.kind === 'recomb' ? tx`Recombobulator 3000 на ${s0.name}` : s0.kind === 'tier' ? tx`Улучши до ${s0.name}` : tx`Купи ${s0.name}`}: +${s0.gain} Accessory Power`, priority: 80, why: tx`Самый дешёвый шаг для твоей сумки: ~${fmtCoins(Math.round(s0.cost))}, это ~${fmtCoins(Math.round(s0.cost / s0.gain))} за 1 Accessory Power.`, item: s0.target || s0.id });
  if (!guest && mx && !mx.selected) next.push({ title: 'Выбери Power у Maxwell', priority: 90, why: 'Без выбранной Power очки Accessory Power не дают статов. Maxwell стоит в Hub, меню открывается и из Accessory Bag.' });
  if (!guest && mx?.tuning?.free > 0) next.push({ title: tx`Распредели ${mx.tuning.free} ${plural(mx.tuning.free, 'очко', 'очка', 'очков')} Tuning`, priority: 75, why: tx`Это бесплатные статы. ${mx.tuning.advice}` });
  const bestP = mx?.powers?.[0];
  if (!guest && bestP && mx.selected && !bestP.selected && bestP.combatOk) {
    const cur = mx.powers.find(p => p.selected);
    if (!cur || bestP.score > cur.score * 1.05) next.push({ title: tx`Смени Power на ${bestP.power}`, priority: 60, why: tx`Для твоего стиля (${mx.roleLabel}) она даёт больше${cur ? tx`, чем ${cur.power}` : ''}. ${bestP.unlocked ? 'Она уже открыта.' : tx`Нужно 9 ${bestP.stoneName}.`}`, item: bestP.stone });
  }
  const count = Number(acc?.count) || 0;
  const slotsKnown = sv.head ? Number(sv.head[0].value) : 0;
  const jac = sv.items.find(i => i.key === 'jacobus');
  if (!guest && slotsKnown && count >= slotsKnown) next.push({ title: 'Докупи слоты Accessory Bag', priority: 70, why: tx`В сумке ${count} аксессуаров, а слотов от коллекции Redstone и Jacobus набирается ${slotsKnown}. ${jac.facts[0][0]} у Jacobus: ${jac.facts[0][1]}.` });

  return {
    summary: guest ? tx`Accessory Power, линейки, Powers и Tuning: что даёт каждое очко и где его взять`
      : tx`Accessory Power ${num(mp)}${ix ? tx` из ${num(ix.max)}` : ''}, аксессуаров ${count}${acc?.notRecombCount ? tx`, без Recombobulator 3000: ${acc.notRecombCount}` : ''}`,
    status: guest || !mp ? 'start' : ix && mp >= ix.max ? 'done' : 'progress',
    level: { label: 'Accessory Power', value: mp, max: ix?.max || Math.max(mp, 1) },
    next: sortNext(next),
    sections,
  };
}

export default { id: 'accessories', title: 'Accessories и Accessory Power', icon: 'HEGEMONY_ARTIFACT', group: 'other', build };
