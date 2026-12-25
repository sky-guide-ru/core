// Гайд Reforges: как работает reforge, все reforges по виду вещи, что стоит на своих вещах и что лучше.
// Reforges, камни, цена применения и этап камня — из справочника; совет под роль вещи — analysis/item-upgrades.js.
import { tx } from '../../i18n/msg.js';
import { sortNext } from './combat/util.js';
import {
  reforgeIndex, reforgeStatsView, reforgeRulesView, groupView, myReforgesView, stonesMoneyView, GROUPS, REFORGE_RULES,
} from './reforges-view.js';

const NOTE = {
  sword: 'Reforges для мечей. Случайные у Blacksmith общие с удочками.',
  bow: 'Reforges для луков.',
  armor: 'Reforges для брони. Часть камней ставится только на одну часть сета.',
  equipment: 'Reforges для Necklace, Cloak, Belt и Gloves.',
  pickaxe: 'Reforges для Pickaxes, Drills и Gauntlet.',
  axe: 'Reforges для топоров Foraging.',
  farming: 'Reforges для Hoes и других инструментов Farming.',
  rod: 'Reforges для удочек и Fishing Net.',
  misc: 'Reforges, которые ставятся только на перечисленные вещи.',
};

export function build(m, ctx) {
  const list = reforgeIndex(ctx.catalog);
  const guest = !!m.guest;
  const sections = [];

  const st = reforgeStatsView(ctx);
  if (st) sections.push({ kind: 'table', title: 'Reforges в цифрах', columns: ['', ''], rows: st.tiles.map(t => [t.label, String(t.value)]), view: st });

  sections.push({ kind: 'table', news: 'rules', title: 'Как работает reforge', note: 'Сверено с вики 04.12.2026.', columns: ['Правило', 'Что значит'], rows: REFORGE_RULES.map(r => [...r]), view: reforgeRulesView() });

  const mine = myReforgesView(ctx);
  if (mine) {
    sections.push({
      kind: 'table', news: 'mine', title: 'Reforges на твоих вещах',
      note: 'Надетая броня, снаряжение и вещи из хотбара. «Лучше» — reforge с наибольшей пользой под роль вещи; цена — камень вместе с применением.',
      columns: ['Вещь', 'Сейчас', 'Лучше'], rows: mine.items.map(t => [t.name, t.facts[0][1], t.facts[1]?.[1] || '—']), view: mine,
    });
  }

  for (const [key, title] of GROUPS) {
    const v = list && groupView(ctx, key);
    if (!v) continue;
    sections.push({
      kind: 'table', ...(key === 'sword' ? { news: 'list' } : {}), title: tx`Reforges: ${title}`,
      note: tx`${NOTE[key]} Статы — на вещи редкости Legendary; нажми на карточку — откроется камень в вики.`,
      columns: ['Reforge', 'Откуда', 'Статы'],
      rows: v.items.map(t => [t.name, t.sub, t.facts[0]?.[1] || '']), view: v,
    });
  }
  if (!list) {
    sections.push({ kind: 'text', title: 'Reforges по виду вещи', text: ['Список reforges появится, когда загрузится справочник предметов.'] });
  }

  const money = stonesMoneyView(ctx);
  if (money) {
    sections.push({
      kind: 'table', news: 'stones', title: 'Сколько стоит reforge из камня',
      note: 'Цена камня по рынку прямо сейчас плюс монеты за применение. Камень тратится при применении.',
      columns: ['Камень', 'Reforge', 'Всего'], rows: money.items.map(t => [t.name, t.sub, t.value]), view: money,
    });
  }

  const next = [];
  if (!guest && mine) {
    const bare = mine.items.filter(t => t.chip.text === 'без reforge');
    const better = mine.items.filter(t => t.chip.text === 'есть лучше');
    // Blacksmith перековывает и Reforge Stones ставятся только с Mining V (вики Blacksmith, Reforging): до него шаг — сам Mining
    const ms = m.skills?.mining;
    const lowMining = !!ms && !ms.apiMissing && (ms.level || 0) < 5;
    if (lowMining && (bare.length || better.length)) {
      next.push({ title: tx`Mining ${ms.level || 0} → 5: откроет reforge у Blacksmith`, priority: 70, why: 'Blacksmith перековывает вещи и ставит Reforge Stones только с Mining V. Случайная reforge стоит 500 монет за попытку.', item: (bare[0] || better[0]).key });
    } else {
      if (bare.length) next.push({ title: tx`Поставь reforge: ${bare.slice(0, 3).map(t => t.name).join(', ')}`, priority: 70, why: tx`На этих вещах reforge нет совсем. Даже случайная у Blacksmith даёт статы за 500 монет.`, item: bare[0].key });
      if (better.length) next.push({ title: tx`${better[0].name}: смени reforge на ${better[0].facts[1][1].split(' · ')[0]}`, priority: 55, why: tx`Сейчас стоит ${better[0].facts[0][1]}. Под роль вещи другая reforge даёт больше.`, item: better[0].key });
    }
  }
  const total = st?.level.max || 0, done = st?.level.value || 0;
  return {
    summary: guest || !total ? tx`Все reforges по виду вещи: статы, камни и цена применения`
      : tx`Reforge стоит на ${done} из ${total} твоих вещей${mine?.todo ? tx`, улучшить можно ${mine.todo}` : ''}`,
    status: guest || !total ? 'start' : mine && !mine.todo && done === total ? 'done' : 'progress',
    ...(total ? { level: { label: 'Вещи с reforge', value: done, max: total } } : {}),
    next: sortNext(next),
    sections,
  };
}

export default { id: 'reforges', title: 'Reforges и Reforge Stones', icon: 'DRAGON_CLAW', group: 'other', build };
