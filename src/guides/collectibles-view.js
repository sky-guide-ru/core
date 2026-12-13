// Гайд «Души и коллекции» по «Шаблону гайда v1»: блоки на справочнике, которых нет на своей странице гайда.
// Из справочника: модели Abiphone и чехлы Abicase (лимит контактов и эффект текстом игры, продавец и цена).
// По вики (сверено 05.12.2026, hypixelskyblock.minecraft.wiki/w/Fairy_Souls и /Abiphones): на каких обменах
// у Tia открывается слот Backpack, откуда ещё берутся слоты контактов.
import { tx } from '../../i18n/msg.js';
import { nameOf, stageOf, STAGE_RU } from './catalog-kit.js';
import { fmt, short, hasItem } from './gathering-util.js';

import NPC_FACTS from '../catalog/data/npc-facts.json' with { type: 'json' };

/** Обмены у Tia the Fairy, после которых открывается слот Backpack, и SkyBlock XP за обмен — из справочника (catalog/data/npc-facts.json) */
const TIA = NPC_FACTS.TIA_THE_FAIRY_NPC;
export const TIA_BACKPACK = String(TIA.backpackSlotsAtExchange).split('(')[0].split(',').map(Number).filter(Boolean);
export const TIA_XP = TIA.skyblockXpPerExchange;

const npcName = (cat, id) => String(cat?.nodes?.[`npc:${id}`]?.title || '').replace(/\s*\(NPC\)$/, '');

/** Обмены у Tia: что уже получено и какой обмен даст следующий слот Backpack */
export function tiaView(fairy, { guest = false } = {}) {
  const done = guest ? 0 : fairy.exchanges || 0;
  const max = Math.floor(fairy.max / 5);
  const next = TIA_BACKPACK.find(n => n > done) || null;
  return {
    type: 'tiles', size: 'sm',
    head: guest ? [] : [
      { label: tx`Обменов сделано`, value: tx`${done} из ${max}` },
      { label: tx`SkyBlock XP с обменов`, value: tx`${fmt(done * TIA_XP)} из ${fmt(max * TIA_XP)}`, tone: 'good' },
      ...(next ? [{ label: tx`Следующий слот Backpack`, value: (next - done) * 5 - (fairy.unspent || 0) > 0 ? tx`через ${(next - done) * 5 - (fairy.unspent || 0)} Fairy Souls` : tx`хватит уже собранных душ` }] : []),
    ],
    items: TIA_BACKPACK.map((n, i) => ({
      key: `t${n}`, name: tx`Обмен ${n}`, value: tx`${n * 5} Fairy Souls`, sub: tx`слот Backpack ${i + 1} из ${TIA_BACKPACK.length}`,
      ...(guest ? {} : done >= n ? { state: 'done' } : n === next ? { state: 'next' } : {}),
    })),
  };
}

/** Модели Abiphone и чехлы из справочника: лимит контактов, продавец и цена, эффект чехла текстом игры */
export function phonesView(ctx, { guest = false } = {}) {
  const cat = ctx.catalog;
  if (!cat?.items) return null;
  const phones = [], cases = [];
  for (const it of Object.values(cat.items)) {
    const text = (it.effects || []).join(' ');
    const shop = (it.sources || []).map(s => cat.sources?.[s]).find(s => s?.kind === 'npc_shop');
    if (/^ABIPHONE_/.test(it.id)) {
      const max = Number(/Maximum Contacts:\s*(\d+)/.exec(text)?.[1] || 0);
      if (max) phones.push({ id: it.id, max, coins: shop?.coins || 0, npc: shop?.by || null, inputs: shop?.inputs || [], discs: Number(/Maximum Discs:\s*(\d+)/.exec(text)?.[1] || 0) });
    } else if (/^ABICASE_/.test(it.id) && it.effects?.length) {
      cases.push({ id: it.id, slots: Number(/Adds \+(\d+) contact slot/.exec(text)?.[1] || 0), text: it.effects.filter(e => !/^(Only ONE|Works while)/.test(e)).join(' '), npc: shop?.by || null, inputs: shop?.inputs || [], coins: shop?.coins || 0 });
    }
  }
  if (!phones.length) return null;
  phones.sort((a, b) => a.max - b.max || a.coins - b.coins || a.id.localeCompare(b.id));
  cases.sort((a, b) => b.slots - a.slots || a.id.localeCompare(b.id));
  const cost = x => [x.coins ? short(x.coins) : '', ...x.inputs.map(i => tx`${fmt(i.count)}× ${nameOf(cat, i.id)}`)].filter(Boolean).join(' + ');
  const own = id => !guest && hasItem(ctx, id);
  const items = [];
  phones.forEach((p, i) => {
    const stage = stageOf(cat, p.id);
    const facts = [];
    if (cost(p)) facts.push([tx`Цена`, cost(p)]);
    if (npcName(cat, p.npc)) facts.push([tx`Продаёт`, npcName(cat, p.npc)]);
    if (p.discs) facts.push([tx`Дисков`, String(p.discs)]);
    items.push({
      key: p.id, icon: p.id, open: p.id, name: nameOf(cat, p.id), value: tx`${p.max} контактов`,
      ...(i === 0 ? { group: tx`Модели Abiphone` } : {}),
      ...(own(p.id) ? { state: 'done', chip: { text: tx`есть`, tone: 'good' } } : stage ? { chip: { text: STAGE_RU[stage] || stage, tone: 'muted' } } : {}),
      ...(facts.length ? { facts } : {}),
    });
  });
  cases.forEach((c, i) => {
    items.push({
      key: c.id, icon: c.id, open: c.id, name: nameOf(cat, c.id), text: c.text,
      ...(c.slots ? { value: tx`+${c.slots} к контактам` } : {}),
      ...(i === 0 ? { group: tx`Чехлы Abicase` } : {}),
      ...(own(c.id) ? { state: 'done', chip: { text: tx`есть`, tone: 'good' } } : {}),
      ...(cost(c) ? { facts: [[tx`Цена`, cost(c)]] } : {}),
    });
  });
  return { type: 'tiles', size: 'sm', show: 12, items };
}
