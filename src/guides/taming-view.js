// Гайд Taming по «Шаблону гайда v1»: блоки на данных справочника.
// Из справочника: питомцы по скиллам (узлы pet и карточки редкостей), цены и сроки Kat (sources вида kat),
// предметы питомцев (карточки pet_item) и награды уровней Taming (узлы skill_level).
// Своё: питомцы игрока с редкостью и уровнем, уровень Taming и кап.
import { tx } from '../../i18n/msg.js';
import { card, nameOf, STAGES } from './catalog-kit.js';
import { fmt, short } from './gathering-util.js';

export const PET_RARITY = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic'];
const RARITY_KEY = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
const SKILLS = ['combat', 'mining', 'farming', 'foraging', 'fishing', 'enchanting', 'alchemy', 'taming', 'all'];
const SKILL_TITLE = { combat: 'Combat', mining: 'Mining', farming: 'Farming', foraging: 'Foraging', fishing: 'Fishing', enchanting: 'Enchanting', alchemy: 'Alchemy', taming: 'Taming', all: 'Все скиллы' };
const STAGE_RU = { novice: 'Новичок', early: 'Ранняя', mid: 'Средняя', late: 'Поздняя', endgame: 'Endgame' };
const HOW = { craft: 'крафт', drop: 'дроп', npc_shop: 'у NPC', fishing: 'рыбалка', forge: 'кузница', event: 'событие', trade: 'обмен', found: 'находка', obtainment: 'особый способ', dungeon_chest: 'сундук Dungeons', kuudra_chest: 'сундук Kuudra', hunt: 'охота' };
const bar = (a, b) => (b ? Math.max(0, Math.min(1, a / b)) : 0);
const petName = (cat, id) => nameOf(cat, id).replace(/^\[Lvl \{LVL\}\]\s*/, '');

/** Срок Kat словами: дни и часы */
export function katTime(sec) {
  const h = Math.round((sec || 0) / 3600);
  if (!h) return tx`сразу`;
  const d = Math.floor(h / 24), r = h % 24;
  return d ? (r ? tx`${d} д ${r} ч` : tx`${d} д`) : tx`${h} ч`;
}

/** Питомцы справочника: скилл, редкости, этап, как получить младшую редкость, шаги Kat */
export function petIndex(cat) {
  if (!cat?.nodes || !cat?.items) return [];
  const kat = new Map();
  for (const s of Object.values(cat.sources || {})) if (s.kind === 'kat') kat.set(s.output, s);
  const out = [];
  for (const n of Object.values(cat.nodes)) {
    if (n.kind !== 'pet') continue;
    const tiers = RARITY_KEY.map((_, i) => `${n.pet};${i}`).filter(id => cat.items[id]);
    if (!tiers.length) continue;
    const low = card(cat, tiers[0]), top = card(cat, tiers[tiers.length - 1]);
    const how = [...new Set((low.sources || []).map(id => cat.sources?.[id]?.kind).filter(k => k && k !== 'kat'))];
    const steps = tiers.map(id => kat.get(id)).filter(Boolean).map(s => ({
      to: Number(s.output.split(';')[1]), coins: s.coins || 0, duration: s.duration || 0,
      inputs: (s.inputs || []).filter(i => !i.id.startsWith(n.pet + ';')),
    }));
    out.push({
      type: n.pet, skill: SKILLS.includes(n.skill) ? n.skill : 'all', name: petName(cat, top.id),
      tiers: tiers.map(id => Number(id.split(';')[1])), top: top.id, stage: low.labels?.stage?.from || null, how, steps,
    });
  }
  return out.sort((a, b) => SKILLS.indexOf(a.skill) - SKILLS.indexOf(b.skill) || STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) || a.name.localeCompare(b.name));
}

/** Лучший питомец игрока каждого вида: { type → { tier, level } } */
export function ownPets(m) {
  const best = new Map();
  for (const p of m?.pets || []) {
    if (!p?.type) continue;
    const tier = RARITY_KEY.indexOf(p.tier);
    const cur = best.get(p.type);
    if (!cur || tier > cur.tier || (tier === cur.tier && (p.level || 0) > (cur.level || 0))) best.set(p.type, { tier, level: p.level || 0 });
  }
  return best;
}

/** «В цифрах»: уровень и кап, бонус опыта питомцам, Kat, сколько видов питомцев есть */
export function tamingStatsView(ctx, st) {
  return {
    type: 'stats', label: 'Taming',
    level: { value: st.taming, max: st.cap, progress: bar(st.taming, st.cap), hint: st.cap < st.maxCap ? tx`кап поднимается до ${st.maxCap} у George` : tx`кап поднят до максимума` },
    facts: [], rods: [],
    tiles: [
      { key: 'xp', icon: 'PET_ITEM_ALL_SKILLS_BOOST_COMMON', label: 'Zoologist', text: tx`+${st.taming}%`, sub: tx`опыта всем питомцам` },
      { key: 'luck', icon: 'PET_ITEM_LUCKY_CLOVER', label: 'Pet Growth', text: tx`+${st.taming}`, sub: tx`по +1 за уровень Taming` },
      { key: 'kat', icon: 'KAT_FLOWER', label: 'Kat', text: tx`до ${st.katMax}`, sub: tx`до этой редкости поднимает на твоём Taming` },
      { key: 'pets', icon: 'PET_ITEM_EXP_SHARE', label: tx`Видов питомцев`, text: tx`${st.own} из ${st.total}`, sub: st.active ? tx`активный: ${st.active}` : tx`активного питомца нет` },
    ],
  };
}

/** Питомцы по скиллам: редкости, этап, как получить; у своих — редкость и уровень */
export function petsView(ctx, list, { guest = false, own = new Map() } = {}) {
  if (!list.length) return null;
  const items = [];
  let prev = null;
  for (const p of list) {
    const mine = guest ? null : own.get(p.type);
    const first = p.tiers[0], last = p.tiers[p.tiers.length - 1];
    items.push({
      key: p.type, icon: p.top, open: p.top, name: p.name,
      sub: first === last ? PET_RARITY[last] : tx`${PET_RARITY[first]} → ${PET_RARITY[last]}`,
      ...(mine ? { chip: { text: tx`есть: ${PET_RARITY[mine.tier] || ''} ${mine.level}`.trim(), tone: 'good' }, state: 'done' } : {}),
      facts: [
        ...(p.stage ? [[tx`Этап`, STAGE_RU[p.stage] || p.stage]] : []),
        ...(p.how.length ? [[tx`Как получить`, p.how.map(k => HOW[k] || k).join(', ')]] : []),
        ...(p.steps.length ? [[tx`Kat`, tx`поднимает до ${PET_RARITY[Math.max(...p.steps.map(s => s.to))]}`]] : []),
      ],
      ...(p.skill !== prev ? { group: SKILL_TITLE[p.skill] } : {}),
    });
    prev = p.skill;
  }
  return { type: 'tiles', size: 'sm', show: 9, items };
}

/** Kat: цена, срок и предметы каждого повышения. У своих питомцев цена со скидкой −0,3% за уровень. */
export function katView(ctx, list, { guest = false, own = new Map(), taming = 0, katTiers = [] } = {}) {
  const pets = list.filter(p => p.steps.length);
  if (!pets.length) return null;
  const cat = ctx.catalog;
  const need = tier => katTiers.find(k => k.tier >= tier)?.lvl || 0;
  return {
    type: 'tiles', size: 'sm', show: 9,
    items: pets.map(p => {
      const mine = guest ? null : own.get(p.type);
      const k = mine ? 1 - Math.min(100, mine.level) * 0.003 : 1;
      const steps = mine ? p.steps.filter(s => s.to > mine.tier) : p.steps;
      const total = steps.reduce((s, x) => s + x.coins * k, 0);
      const nextStep = steps[0];
      const locked = !guest && nextStep && taming < need(nextStep.to);
      return {
        key: p.type, icon: p.top, open: p.top, name: p.name,
        sub: mine ? tx`у тебя ${PET_RARITY[mine.tier] || ''}, ур. ${mine.level}` : undefined,
        value: steps.length ? tx`${short(total)} монет` : tx`максимум`,
        ...(mine && !steps.length ? { chip: { text: tx`поднят до конца`, tone: 'good' }, state: 'done' } : locked ? { chip: { text: tx`нужен Taming ${need(nextStep.to)}`, tone: 'bad' }, state: 'off' } : mine ? { chip: { text: tx`со скидкой за уровень`, tone: 'good' } } : {}),
        facts: (steps.length ? steps : p.steps).map(s => [
          tx`до ${PET_RARITY[s.to]}`,
          [tx`${short(s.coins * (steps.length ? k : 1))}`, katTime(s.duration), ...s.inputs.map(i => tx`${fmt(i.count)}× ${nameOf(cat, i.id)}`)].join(' · '),
        ]),
      };
    }),
  };
}

/** Предметы питомцев справочника: одна плитка на название, с лучшей редкостью и эффектом */
export function petItemsView(ctx, { guest = false } = {}) {
  const cat = ctx.catalog;
  if (!cat?.items) return null;
  const SKIP = /^(Consumed on use|Pet Items can boost|Right-click on your summoned pet|This item can be|Requires )/;
  const by = new Map();
  for (const c of Object.values(cat.items)) {
    if (c.kind !== 'pet_item') continue;
    const name = nameOf(cat, c.id);
    const cur = by.get(name);
    if (!cur || RARITY_KEY.indexOf(c.rarity) > RARITY_KEY.indexOf(cur.rarity)) by.set(name, c);
  }
  const rows = [...by.entries()].map(([name, c]) => {
    const effect = (c.effects || []).filter(e => !SKIP.test(e))[0] || '';
    const how = [...new Set((c.sources || []).map(id => cat.sources?.[id]?.kind).filter(Boolean))];
    return { id: c.id, name, effect, how, boost: /Exp (Super-)?Boost$/.test(name), stage: c.labels?.stage?.from || null, rarity: c.rarity };
  }).filter(r => r.effect);
  if (!rows.length) return null;
  rows.sort((a, b) => Number(a.boost) - Number(b.boost) || STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) || a.name.localeCompare(b.name));
  let prev = null;
  return {
    type: 'tiles', size: 'sm', show: 9,
    items: rows.map(r => {
      const g = r.boost ? tx`Опыт питомцу` : tx`Статы и бонусы`;
      const t = {
        key: r.id, icon: r.id, open: r.id, name: r.name,
        sub: PET_RARITY[RARITY_KEY.indexOf(r.rarity)] || undefined,
        ...(!guest && ctx.has?.(r.id) ? { chip: { text: tx`есть`, tone: 'good' }, state: 'done' } : {}),
        text: r.effect,
        facts: [...(r.how.length ? [[tx`Как получить`, r.how.map(k => HOW[k] || k).join(', ')]] : []), ...(r.stage ? [[tx`Этап`, STAGE_RU[r.stage] || r.stage]] : [])],
        ...(g !== prev ? { group: g } : {}),
      };
      prev = g;
      return t;
    }),
  };
}

/** Что дают уровни Taming: тренировки Fann и ступени Kat (награды уровней из справочника) */
export function tamingLevelsView(ctx, { taming = 0, guest = false, katTiers = [] } = {}) {
  const cat = ctx.catalog;
  if (!cat?.nodes) return null;
  const rows = new Map();
  const add = (L, text) => (rows.get(L) || rows.set(L, []).get(L)).push(text);
  for (const n of Object.values(cat.nodes)) {
    if (n.kind !== 'skill_level' || n.skill !== 'taming') continue;
    for (const u of n.unlocks || []) {
      const s = String(u).match(/\+?(.*Training Session at Fann)/)?.[1];
      if (s) add(n.level, s);
    }
  }
  for (const k of katTiers) add(k.lvl, tx`Kat поднимает до ${PET_RARITY[k.tier]}`);
  const levels = [...rows.keys()].sort((a, b) => a - b);
  if (!levels.length) return null;
  return {
    type: 'tiles', size: 'sm',
    items: levels.map(L => {
      const ok = !guest && taming >= L;
      return {
        key: `l${L}`, name: `Taming ${L}`,
        ...(guest ? {} : { chip: ok ? { text: tx`открыто`, tone: 'good' } : { text: tx`ещё ${L - taming} ур.`, tone: 'muted' }, state: ok ? 'done' : undefined }),
        list: rows.get(L),
      };
    }),
  };
}
