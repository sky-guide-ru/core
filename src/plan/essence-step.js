// Шаг «перк за Essence»: какой перк магазина нужен самому игроку (guides/essence.js usefulPerks), во что обойдётся его уровень и где взять Essence — тем же
// расчётом, что у превращения в Dungeon item (advisor essenceBill). Сами цели — plan/essence.js: он собирается вместе с графом и гайдов не видит.
import { usefulPerks } from '../guides/essence.js';
import { essName, essenceBill, essenceHow, essenceText } from '../advisor/lib/rules/gear.js';
import { fmtCoins, fmtNum } from '../advisor/lib/util.js';
import { essenceNode } from '../catalog/essence.js';
import { CURRENCY } from '../catalog/stage.js';
import { MILESTONES } from './graph.js';
import { getCatalog } from './catalog-link.js';
import { itemPath, sellerShut, LONG_FARM_HOURS } from './feasible.js';
import { tx, ru } from '../../i18n/msg.js';

/**
 * Цель «перки за Essence» для этого игрока.
 * @param {object} ctx контекст советов
 * @param {string} id  цель (item:ESSENCE_GOLD)
 * @param {{ market: boolean, style: string, liquid: number }} o условия плана (view.js)
 * @returns {{ none?: true, title?: string, shut?: object, why?: string, cost?: number, hours?: number, how?: 'do'|'buy'|'farm', lines?: string[] } | null}
 *   null — цель не про перки; none — ни классу игрока, ни его занятиям перки этого магазина не нужны; shut — почему сейчас нельзя ({ ok: false, kind,
 *   reason }); cost — монеты за недостающую Essence, hours — сколько её добывать самому
 */
export function essenceStep(ctx, id, o) {
  const ms = MILESTONES[id];
  if (!ms?.check?.essencePerks) return null;
  const m = ctx.m || ctx.member || ctx, type = ms.item.slice(8), [perk, also] = usefulPerks(m, type);
  if (!perk) return { none: true };
  const node = essenceNode(getCatalog(), type), name = essName(type), title = tx`Перк ${perk.name} (${name})`;
  const own = { ...ctx, market: false }, buys = o.market && o.style !== 'farm', no = (kind, reason) => ({ title, shut: { ok: false, kind, reason } });
  const closed = node?.shopNpc && sellerShut(ctx, node.shopNpc);
  if (closed) return { title, shut: closed };
  let bill = essenceBill(buys ? ctx : own, type, perk.next), hours = 0;
  // за монеты — если Essence есть где купить (сама на Bazaar или вещи на разбор, essenceBill) и денег на неё хватает; иначе — добыть самому
  if (bill.left && !(bill.cost > 0 && bill.cost <= o.liquid)) {
    const dear = bill.cost > 0 ? tx`${fmtNum(bill.left)} ${name} стоят ~${fmtCoins(bill.cost)} монет, сейчас столько нет` : null;
    if (dear && o.style === 'buy') return no('cost', dear);
    const way = itemPath(ctx, ms.item, { ...o, market: false, style: 'farm' });
    hours = bill.left / CURRENCY[ms.item].perHour;
    if (!way.ok) return { title, shut: dear ? no('cost', dear).shut : way };
    if (dear && hours > LONG_FARM_HOURS) return no('cost', dear);
    bill = essenceBill(own, type, perk.next);
  }
  const { have, left, buy, cost } = bill, need = fmtNum(perk.next), rest = perk.left - perk.next;
  const lines = [
    !left ? tx`Своей ${name} хватает: нужно ${need}, есть ${fmtNum(m.essence[type])}`
      : buy ? (have ? tx`Докупи на Bazaar ${fmtNum(left)} ${name} (~${fmtCoins(cost)}): нужно ${need}, есть ${fmtNum(have)}` : tx`Купи на Bazaar ${need} ${name} (~${fmtCoins(cost)})`)
      : have ? tx`Нужно ${need} ${name}, есть ${fmtNum(have)}` : tx`Нужно ${need} ${name}`,
    ...essenceHow(buys ? ctx : own, type, bill),
    node?.shopText && tx`Магазин перков: ${node.shopText}`,
    rest > 0 && ru`Это первый уровень из ${perk.max}. До последнего — ещё ${essenceText(buys ? ctx : own, { essence: type, amount: rest }, perk.next)}`,
    also && tx`Там же пригодится ${also.name} (${fmtNum(also.next)} ${name}). ${also.ru}`,
  ].filter(Boolean);
  return { title, why: perk.ru, cost: cost || 0, hours, how: !left ? 'do' : cost ? 'buy' : 'farm', lines };
}
