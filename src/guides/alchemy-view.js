// Гайд Alchemy по «Шаблону гайда v1»: блоки на данных справочника.
// Из справочника: зелья (карточки potion) с эффектом на максимуме, способ получения (варка, NPC, дроп) и коллекция, открывающая рецепт.
// Своё: уровень Alchemy, действующие эффекты, собранные коллекции.
import { tx } from '../../i18n/msg.js';
import { card, nameOf } from './catalog-kit.js';
import { fmt } from './gathering-util.js';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const bar = (a, b) => (b ? Math.max(0, Math.min(1, a / b)) : 0);
const pretty = s => String(s || '').replace(/_(NPC|BOSS)$/, '').replace(/_\d+$/, '').split('_').map(w => (w[0] || '') + w.slice(1).toLowerCase()).join(' ');

/** Зелья, которые бросают во врагов или вредят: отдельной группой, чтобы не мешались с баффами */
const HARM = new Set(['DAMAGE', 'SLOWNESS', 'WEAKNESS', 'POISON', 'WOUNDED', 'BLINDNESS', 'VENOMOUS', 'KNOCKBACK']);
export const POTION_GROUPS = [
  { key: 'brew', title: 'Варятся: баффы' },
  { key: 'harm', title: 'Варятся: вред и броски' },
  { key: 'other', title: 'Не варятся' },
];

/** Семейства зелий справочника: имя, максимум, эффект на максимуме, как получить, коллекция рецепта */
export function potionIndex(cat) {
  if (!cat?.items) return [];
  const fam = new Map();
  for (const c of Object.values(cat.items)) {
    if (c.kind !== 'potion') continue;
    const [k, l] = c.id.split(';');
    const cur = fam.get(k);
    if (!cur || Number(l) > cur.max) fam.set(k, { key: k.replace(/^POTION_/, ''), max: Number(l) || 1, top: c.id });
  }
  const out = [];
  for (const f of fam.values()) {
    const c = card(cat, f.top);
    const full = nameOf(cat, f.top).replace(/\s+(Splash )?Potion$/, '');
    const name = full.replace(/\s+[IVX]+$/, '');
    const srcs = (c.sources || []).map(id => cat.sources?.[id]).filter(Boolean);
    const brew = srcs.find(s => s.kind === 'brew');
    const node = brew?.unlock ? cat.nodes?.[brew.unlock] : null;
    const effects = (c.effects || []).map(e => e.replace(/\s*\(\d[\d:]*\)\s*/, ' ').trim());
    const own = effects.find(e => e.startsWith(name)) || effects[0] || '';
    const duration = (c.effects || []).map(e => e.match(/\((\d[\d:]*)\)/)?.[1]).find(Boolean) || '';
    const by = [...new Set(srcs.filter(s => s.kind !== 'brew' && s.by).map(s => pretty(s.by)))];
    out.push({
      ...f, name, duration,
      effect: effects.length > 1 ? effects.map(e => e.replace(/\s+(Grants|Increases|Gain).*$/, '')).join(', ') : own.replace(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+[IVX]+\\s*`), ''),
      group: brew ? (HARM.has(f.key) ? 'harm' : 'brew') : 'other',
      brew: !!brew,
      unlock: node ? { id: node.id, item: node.item, tier: node.tier || 0, amount: node.amount || 0, title: node.title } : null,
      by,
      kinds: [...new Set(srcs.map(s => s.kind))],
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** «В цифрах»: уровень, длительность зелий, God Potion, сколько эффектов действует */
export function alchStatsView(ctx, st) {
  return {
    type: 'stats', label: 'Alchemy',
    level: { value: st.lvl, max: 50, progress: bar(st.lvl, 50), hint: tx`каждый уровень: сваренные зелья дольше на 1%` },
    facts: [], rods: [],
    tiles: [
      { key: 'brewer', icon: 'BREWING_STAND_ITEM', label: 'Brewer', text: tx`+${st.lvl}%`, sub: tx`к длительности своих зелий` },
      { key: 'int', icon: 'ENCHANTED_BOOK', label: 'Intelligence', text: tx`+${st.int}`, sub: tx`с уровней Alchemy` },
      { key: 'god', icon: 'GOD_POTION_2', label: 'God Potion', text: st.god ? tx`действует` : tx`не действует`, sub: tx`длится ${st.godHours} у тебя` },
      { key: 'active', icon: 'POTION', label: tx`Эффектов сейчас`, text: fmt(st.active), sub: st.cookie ? tx`Booster Cookie действует` : tx`Booster Cookie не действует` },
    ],
  };
}

const HOW = { npc_shop: 'у NPC', drop: 'дроп', obtainment: 'особый способ', event: 'событие', craft: 'крафт', trade: 'обмен' };

/** Все зелья справочника: максимум, эффект, длительность, как получить. active(id) — действует ли эффект, coll(item) — { amount, tier } коллекции или null, если её не видно. */
export function potionsView(ctx, list, { guest = false, active = () => false, coll = () => null, god = [] } = {}) {
  if (!list.length) return null;
  const items = [];
  for (const g of POTION_GROUPS) {
    list.filter(p => p.group === g.key).forEach((p, i) => {
      const on = !guest && active(p.key.toLowerCase());
      const got = p.unlock && !guest ? coll(p.unlock.item) : null;
      const open = p.unlock ? (got == null ? null : got.tier >= p.unlock.tier || got.amount >= p.unlock.amount) : true;
      items.push({
        key: p.key, icon: p.top, open: p.top, name: p.name,
        sub: [p.duration ? tx`${p.duration} без добавок` : null, god.includes(p.key.toLowerCase()) ? tx`есть в God Potion` : null].filter(Boolean).join(' · ') || undefined,
        value: tx`до ${ROMAN[p.max] || p.max}`,
        ...(on ? { chip: { text: tx`действует`, tone: 'good' }, state: 'done' } : open === false ? { chip: { text: tx`рецепт закрыт`, tone: 'bad' }, state: 'off' } : {}),
        text: p.effect || null,
        facts: [
          ...(p.brew ? [[tx`Рецепт`, p.unlock ? tx`коллекция ${p.unlock.title}${got != null && got.seen !== false && open === false ? tx` (собрано ${fmt(got.amount)} из ${fmt(p.unlock.amount)})` : ''}` : tx`открыт сразу`]] : []),
          ...(!p.brew ? [[tx`Где взять`, p.by.length ? p.by.join(', ') : p.kinds.map(k => HOW[k] || k).join(', ')]] : []),
        ],
        ...(i === 0 ? { group: g.title } : {}),
      });
    });
  }
  return { type: 'tiles', size: 'sm', show: 9, items };
}

/** Таблица-сравнение (первая колонка — свойство, дальше по колонке на вещь) → по плитке на вещь */
export function compareView(sec, icons = []) {
  const cols = (sec.columns || []).slice(1);
  return {
    type: 'tiles',
    items: cols.map((name, j) => ({
      key: String(j), icon: icons[j] || null, ...(icons[j] ? { open: icons[j] } : {}), name,
      facts: (sec.rows || []).map(r => [typeof r[0] === 'object' ? r[0].text : r[0], typeof r[j + 1] === 'object' ? r[j + 1].text : r[j + 1]]).filter(([, v]) => v && v !== '—'),
    })),
  };
}

/** Mixins справочника: своё описание по-русски из known, остальные — текстом игры, чтобы новые появлялись сами */
export function mixinList(cat, known = []) {
  const by = new Map(known.map(x => [x.id, x]));
  const out = known.map(x => ({ ...x }));
  for (const c of Object.values(cat?.items || {})) {
    if (by.has(c.id) || !/^Mixins provide a buff/.test(c.effects?.[0] || '')) continue;
    const kinds = [...new Set((c.sources || []).map(id => cat.sources?.[id]?.kind).filter(Boolean))];
    const npc = [...new Set((c.sources || []).map(id => cat.sources?.[id]).filter(x => x?.kind === 'npc_shop' && x.by).map(x => pretty(x.by)))];
    const gives = (c.effects || []).slice(1).filter(e => !/^(Duration|The duration|Right-click|\(Requires)/.test(e)).join(' ').replace(/^Grants the following:\s*-?\s*/, '').replace(/\s*Right-click to consume!.*$/, '').replace(/\s+-\s+/g, ', ');
    out.push({ id: c.id, gives, where: npc.length ? npc.join(', ') : kinds.map(k => HOW[k] || k).join(', ') });
  }
  return out;
}
