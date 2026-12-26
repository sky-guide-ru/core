// Гайды по направлениям игры (данжи, слееры, Kuudra, Рифт, рыбалка…), подстроенные под профиль.
// Каждый гайд — отдельный файл server/guides/<id>.js с default-экспортом
//   { id, title, icon, group, build(member, ctx) }
// и одна строка в массиве GUIDES ниже. Формат результата build() описан в README.md рядом.
import { makeCtx, budgetStep, ownsItem } from '../advisor/lib/util.js';
import { coinCostOf } from './catalog-kit.js';
import { enrichGuide } from './refs.js';
import { sendNoMember, loadMember } from '../lib/view-error.js';
import { obtainHint } from '../lib/npc-shop.js';
import { getCatalog } from '../plan/catalog-link.js';
import { howtoSection } from './howto.js';
import { finalizeGuide } from './after.js';
import { wikiNoticeSection } from '../wiki/watch.js';
import { sourcesSection } from './sources.js';
import dungeons from './dungeons.js';
import slayers from './slayers.js';
import combatGuide from './combat-guide.js';
import kuudra from './kuudra.js';
import dragons from './dragons.js';
import crimson from './crimson.js';
import rift from './rift.js';
import fishing from './fishing.js';
import trophy from './trophy.js';
import mining from './mining.js';
import forge from './forge.js';
import farming from './farming.js';
import garden from './garden.js';
import foraging from './foraging.js';
import minions from './minions.js';
import museum from './museum.js';
import essence from './essence.js';
import collectibles from './collectibles.js';
import diana from './diana.js';
import carnival from './carnival.js';
import spook from './spook.js';
import hunting from './hunting.js';
import chocolate from './chocolate.js';
import enchanting from './enchanting.js';
import alchemy from './alchemy.js';
import bestiary from './bestiary.js';
import taming from './taming.js';
import reforges from './reforges.js';
import setup from './setup.js';
import { tx } from '../../i18n/msg.js';

export const GUIDES = [
  // ↓ по одной строке на гайд (импорт сверху файла)
  combatGuide,
  dungeons,
  ...slayers,
  kuudra,
  dragons,
  bestiary,
  crimson,
  rift,
  fishing,
  trophy,
  mining,
  forge,
  farming,
  garden,
  foraging,
  hunting,
  minions,
  museum,
  essence,
  reforges,
  collectibles,
  diana,
  carnival,
  spook,
  chocolate,
  enchanting,
  alchemy,
  taming,
  setup,
];

export const GROUPS = {
  combat: 'Combat', rift: 'Rift', fishing: 'Fishing', mining: 'Mining', farming: 'Farming', foraging: 'Foraging', hunting: 'Hunting', skills: 'Навыки', other: 'Разное',
  events: 'События',
};

/**
 * Контекст для build(): профиль, анализ, цены и помощники advisor.
 * @param {Object} member  state.member
 * @param {Object} analysis  state.analysis ({ acc, gear, roadmap, map, plan, summary, methods })
 * @param {Object} deps  { priceOf, buyPriceOf, priceInfo, itemName, constants }
 */
const safeGet = f => { try { return f(); } catch { return null; } };

export function guideCtx(member, analysis = {}, deps = {}) {
  // те же цены покупки и «где добыть», что у советов (analysis/roadmap.js): шаг оружия класса в гайде и в «Что делать» — один и тот же
  const adv = makeCtx(member, analysis?.acc, analysis?.gear, { price: deps.priceOf, buyPrice: deps.buyPriceOf, itemName: deps.itemName, constants: deps.constants, items: deps.items,
    lots: id => { const p = deps.priceInfo?.(id); return p ? (p.bazaar ? Infinity : p.bin?.count || 0) : null; },
    obtain: id => obtainHint(deps.items, id, { gameMode: member?.gameMode, cat: getCatalog() }) });
  return {
    m: member,
    analysis: analysis || {},
    inv: member?.inv || {},
    price: adv.price,                       // id → монеты (0, если цены нет)
    priceInfo: deps.priceInfo || (() => null), // id → { bazaar, bin, … } как в /api/item
    name: adv.name,                         // id → английское имя предмета
    owned: adv.owned,                       // Map id → [{ ...item, where }]
    has: id => ownsItem(adv.owned, id),        // версия за звёзды STARRED_X — та же вещь
    adv,                                    // полный контекст advisor (data.slayerXp и т. п.)
    constants: deps.constants || null,      // константы NEU (fairy_souls, abiphone, islands…)
    items: deps.items || null,              // Map id → предмет NEU (координаты NPC для подсказок)
    market: deps.market || null,            // MarketCtx (цены Bazaar/AH для гайда The Forge); без него — только цены priceOf
    collections: deps.collections || null,  // пороги коллекций для «Requires: Mithril X»
    catalog: safeGet(() => deps.catalog) || null, // справочник предметов (core/catalog) — общие блоки catalog-kit.js; нет — старые секции
  };
}

const tileKey = t => String(t || '').toLowerCase().replace(/\[lvl[^\]]*\]\s*/g, '').replace(/[^a-zа-яё0-9]+/g, ' ').trim();
/**
 * Плитка про саму вещь должна открывать её карточку: если у плитки значок-предмет из справочника,
 * своей ссылки нет, а название плитки и предмета начинаются одинаково, ставим open. Плитки-пояснения не трогаем.
 */
export function linkTiles(sections, cat) {
  if (!cat?.items) return sections;
  for (const s of sections || []) {
    for (const it of s.view?.type === 'tiles' ? s.view.items || [] : []) {
      if (it.open || !it.icon || it.items?.length) continue;
      const c = cat.items[it.icon];
      const a = tileKey(it.name), b = tileKey(c?.name);
      if (a && b && (a.startsWith(b) || b.startsWith(a))) it.open = it.icon;
    }
  }
  return sections;
}

function safeBuild(g, member, ctx) {
  try {
    const r = g.build(member, ctx) || {};
    const out = { id: g.id, title: g.title, icon: g.icon, group: g.group, sections: [], ...r };
    const how = howtoSection(g.id, member?.mode, ctx.catalog);
    if (how) out.sections = [how, ...out.sections];
    const wiki = wikiNoticeSection(g.id); // страницы вики правили после сверки — честная пометка в конце
    if (wiki) out.sections = [...out.sections, wiki];
    out.sections = [...out.sections, sourcesSection(g.id)]; // откуда данные и видеогайды — всегда последним
    linkTiles(out.sections, ctx.catalog);
    // Шаг с ценой (cost), на которую надо копить, — ниже того, что делается уже сегодня (то же правило, что в советчике)
    if (out.next?.some(s => s?.cost > 0)) {
      // у NPC вещь дешевле рынка (Challenging Rod — за Rusty Coin, без монет): считаем по справочнику
      const npc = s => { const c = s.item ? coinCostOf(ctx, s.item) : null; return c && c.coins < s.cost ? { ...s, cost: c.coins } : s; };
      out.next = out.next.map(s => (s?.cost > 0 ? budgetStep(npc({ ...s }), ctx.adv?.liquid, ctx.m?.coopMembers || 1) : s))
        .sort((a, b) => b.priority - a.priority);
    }
    return finalizeGuide(out); // «почти готово» и «что дальше» для пройденного (after.js)
  } catch (e) {
    return { id: g.id, title: g.title, icon: g.icon, group: g.group, status: 'error', summary: tx`Гайд не собрался: ${e?.message || e}`, sections: [] };
  }
}

/** Все гайды целиком. */
export function buildGuides(member, analysis, deps, list = GUIDES) {
  if (!member) return [];
  const ctx = guideCtx(member, analysis, deps);
  return list.map(g => safeBuild(g, member, ctx));
}

/** Один гайд по id (или null). */
export function buildGuide(id, member, analysis, deps, list = GUIDES) {
  const g = list.find(x => x.id === id);
  if (!g || !member) return null;
  return safeBuild(g, member, guideCtx(member, analysis, deps));
}

export const forGuest = g => ({ ...g, guest: true, status: null, almost: false, level: null, summary: null });
export const brief = g => ({ id: g.id, title: g.title, icon: g.icon, group: g.group, summary: g.summary, status: g.status, almost: !!g.almost, level: g.level, nextCount: g.next?.length || 0, next: (g.next || []).slice(0, 1) });

/**
 * GET /api/guides — список с кратким итогом, GET /api/guides/:id — гайд целиком.
 * getView(req) → { member, analysis } выбранного игрока (свой профиль или друг); иначе getMember()/getAnalysis().
 */

