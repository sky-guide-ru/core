// Гайд Enchanting по «Шаблону гайда v1»: блоки на данных справочника.
// Из справочника: зачарования (узлы enchant), книги с эффектом, источниками и требованием Enchanting, что открывает каждый уровень скилла.
// Своё: уровень Enchanting игрока, открытые ставки, Metaphysical Serum, питомец Guardian.
import { tx } from '../../i18n/msg.js';
import { card, nameOf, noMarket } from './catalog-kit.js';
import { short } from './gathering-util.js';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const bar = (a, b) => (b ? Math.max(0, Math.min(1, a / b)) : 0);
const norm = s => String(s).toLowerCase().replace(/^ultimate[ _]/, '').replace(/[^a-z]/g, '');

/** Группы по типу вещи: первая подходящая по списку «Applied To» */
export const ENCHANT_GROUPS = [
  { key: 'sword', title: 'Мечи', types: ['SWORD', 'LONGSWORD', 'GAUNTLET', 'FISHING WEAPON'] },
  { key: 'bow', title: 'Луки', types: ['BOW'] },
  { key: 'armor', title: 'Броня', types: ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS', 'CARNIVAL MASK'] },
  { key: 'equipment', title: 'Equipment', types: ['GLOVES', 'BELT', 'NECKLACE', 'BRACELET', 'CLOAK'] },
  { key: 'mining', title: 'Кирки и буры', types: ['PICKAXE', 'DRILL'] },
  { key: 'farming', title: 'Инструменты Farming', types: ['FARMING_TOOL', 'FARMING TOOL'] },
  { key: 'foraging', title: 'Топоры и лопаты', types: ['AXE', 'SHOVEL'] },
  { key: 'fishing', title: 'Удочки', types: ['FISHING ROD'] },
];

const HYBRID = new Set(['GAUNTLET', 'FISHING WEAPON']);
const line = (c, re) => (c?.effects || []).find(x => re.test(x)) || '';
const afterDash = s => s.replace(/^[^:]*:\s*-?\s*/, '').split(/\s+-\s+/).map(x => x.trim()).filter(Boolean);

/** Все зачарования справочника: имя, максимум, группа, эффект на максимуме, источники, требование Enchanting */
export function enchantIndex(cat) {
  if (!cat?.nodes || !cat?.items) return [];
  const levels = new Map();
  for (const c of Object.values(cat.items)) {
    if (c.kind !== 'enchant_book') continue;
    const [k, l] = c.id.split(';');
    levels.set(k, Math.max(levels.get(k) || 0, Number(l) || 0));
  }
  const out = [];
  for (const n of Object.values(cat.nodes)) {
    if (n.kind !== 'enchant') continue;
    const key = String(n.enchant).toUpperCase();
    const max = levels.get(key);
    if (!max) continue;
    const top = card(cat, `${key};${max}`), first = card(cat, `${key};1`) || top;
    const name = nameOf(cat, first.id).replace(/\s+[IVX]+$/, '');
    // Gauntlet и Fishing Weapon — гибриды (оружие и инструмент сразу): по ним группу не выбираем, если есть обычный тип
    const types = (n.appliesTo || []).filter(t => !HYBRID.has(t));
    const group = ENCHANT_GROUPS.find(g => (types.length ? types : n.appliesTo || []).some(t => g.types.includes(t)))?.key || 'sword';
    const effect = line(top, new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+[IVX]+\\s`)).replace(/^.*?\s[IVX]+\s+/, '');
    const req = Number(line(top, /^Requirements:/).match(/Enchanting Level (\d+)/)?.[1] || 0);
    out.push({
      key, name, max, group, effect, req,
      ultimate: (top.effects || []).some(x => /Ultimate Enchantment/.test(x)),
      sources: afterDash(line(top, /^Sources:/)),
      conflicts: afterDash(line(top, /^Conflicts:/)),
      top: top.id,
    });
  }
  return out.sort((a, b) => a.req - b.req || a.name.localeCompare(b.name));
}

/** «В цифрах»: уровень, лучшая открытая ставка, опыт за заход, Serum, Guardian */
export function enchStatsView(ctx, st) {
  return {
    type: 'stats', label: 'Enchanting',
    level: { value: st.lvl, max: 60, progress: bar(st.lvl, 60), hint: tx`Experimentation Table открывается на 10 уровне, последняя ставка — на 50` },
    facts: [], rods: [],
    tiles: [
      { key: 'stake', icon: 'EXPERIMENTATION_TABLE', label: 'Superpairs', text: st.stake || tx`закрыт`, sub: st.stake ? tx`лучшая открытая ставка` : tx`нужен Enchanting 10` },
      { key: 'run', icon: 'TITANIC_EXP_BOTTLE', label: tx`Опыт за заход`, text: st.runXp ? short(st.runXp) : '—', sub: tx`три игры на открытых ставках, без пар` },
      { key: 'serum', icon: 'METAPHYSICAL_SERUM', label: 'Metaphysical Serum', text: tx`${st.serums} из 3`, sub: tx`короче доп. игры, после третьей +2 клика` },
      { key: 'open', icon: 'ENCHANTED_BOOK', label: tx`Зачарований открыто`, text: tx`${st.open} из ${st.total}`, sub: tx`по уровню Enchanting` },
    ],
  };
}

/** Что открывает каждый уровень Enchanting: зачарования из справочника и ставки стола */
export function enchLevelsView(ctx, list, { lvl = 0, guest = false, milestones = [] } = {}) {
  const by = new Map();
  for (const e of list) if (e.req > 0) (by.get(e.req) || by.set(e.req, []).get(e.req)).push(e);
  for (const m of milestones) if (!by.has(m.lvl)) by.set(m.lvl, []);
  const levels = [...by.keys()].sort((a, b) => a - b);
  if (!levels.length) return null;
  return {
    type: 'tiles', size: 'sm', show: 9,
    items: levels.map(L => {
      const es = by.get(L);
      const ms = milestones.find(m => m.lvl === L);
      const ok = !guest && lvl >= L;
      return {
        key: `l${L}`, name: `Enchanting ${L}`,
        ...(guest ? {} : { chip: ok ? { text: tx`открыто`, tone: 'good' } : { text: tx`ещё ${L - lvl} ур.`, tone: 'muted' }, state: ok ? 'done' : undefined }),
        list: [...(es.length ? [es.map(e => e.name).join(', ')] : []), ...(ms ? [ms.text] : [])],
        items: es.slice(0, 8).map(e => e.top),
      };
    }),
  };
}

/** Зачарования по типу вещи: максимум, эффект на максимуме, откуда берётся, цена книги максимального уровня */
export function enchantsView(ctx, list, { lvl = 0, guest = false } = {}) {
  if (!list.length) return null;
  const price = e => (noMarket(ctx) ? 0 : ctx.price?.(`ENCHANTMENT_${e.key}_${e.max}`) || 0);
  const items = [];
  for (const g of ENCHANT_GROUPS) {
    const es = list.filter(e => e.group === g.key).sort((a, b) => Number(a.ultimate) - Number(b.ultimate) || a.req - b.req || a.name.localeCompare(b.name));
    es.forEach((e, i) => {
      const p = price(e);
      const ok = !guest && lvl >= e.req;
      items.push({
        key: e.key, icon: 'ENCHANTED_BOOK', open: e.top, name: e.name,
        sub: [e.ultimate ? 'Ultimate' : null, e.req ? tx`Enchanting ${e.req}` : tx`без требований`].filter(Boolean).join(' · '),
        value: tx`до ${ROMAN[e.max] || e.max}`,
        ...(guest || !e.req ? {} : ok ? { state: 'done' } : { chip: { text: tx`нужен Enchanting ${e.req}`, tone: 'bad' }, state: 'off' }),
        text: e.effect || null,
        facts: [
          ...(e.sources.length ? [[tx`Откуда`, e.sources.join(', ')]] : []),
          ...(p ? [[tx`Книга ${ROMAN[e.max] || e.max}`, short(p)]] : []),
          ...(e.conflicts.length ? [[tx`Не сочетается`, e.conflicts.join(', ')]] : []),
        ],
        ...(i === 0 ? { group: g.title } : {}),
      });
    });
  }
  return { type: 'tiles', size: 'sm', show: 9, items };
}

/** Ставки игры плитками: открыта или нет по уровню, «ты здесь» на лучшей открытой */
export function stakesView(rows, { lvl = 0, guest = false } = {}) {
  const best = guest ? null : rows.filter(r => r.lvl <= lvl).pop();
  return {
    type: 'tiles', size: 'sm',
    items: rows.map(r => ({
      key: r.name, icon: r.icon || null, name: r.name, sub: tx`Enchanting ${r.lvl}`, value: r.value,
      ...(guest ? {} : r === best ? { chip: { text: tx`ты здесь`, tone: 'good' }, state: 'next' } : r.lvl <= lvl ? { state: 'done' } : { chip: { text: tx`нужен Enchanting ${r.lvl}`, tone: 'bad' }, state: 'off' }),
      facts: r.facts,
    })),
  };
}
