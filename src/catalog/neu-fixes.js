// Поправки к сырым данным NEU, сверенные с вики (catalog/data/*-facts.json). Справочник применяет их при сборке (catalog/build.js),
// а те, кто читает NEU сам, — русская база предметов (items-ru: описание и «где взять» карточки), индекс indexNeu (подсказка
// «где взять», analysis/obtain.js) и «Заработок → Прокачка питомцев у Kat» (market/methods/misc.js katFlips) — берут их отсюда же:
// иначе описание вещи спорит с путём Kat, способами справочника и расчётом дохода.
import PET_FACTS from './data/pet-facts.json' with { type: 'json' };
import DROP_FACTS from './data/drop-facts.json' with { type: 'json' };
import STAGE_FACTS from './data/stage-facts.json' with { type: 'json' };
import NPC_FACTS from './data/npc-facts.json' with { type: 'json' };

/** Дропа больше нет в игре, а NEU его держит (drop-facts.json removed: Megalodon с 0.28 не падает с Tiger Shark) */
export const dropRemoved = (output, by) => !!DROP_FACTS[`${output}|${by}`]?.removed;

// NPC сменил имя, а тексты Hypixel ещё со старым (npc-facts.json formerly: Adventurer → Combat Merchant)
const key = s => s.toLowerCase().replace(/\s+/g, '_');
const RENAMED = new Map(Object.entries(NPC_FACTS).filter(([, f]) => f.formerly).map(([id, f]) => [key(f.formerly), key(id).replace(/_npc$/, '')]));
/** Нынешнее имя NPC, если NEU держит старое (npc-facts.json renamed: Kuudra Gatekeeper → Crag), или null */
export const npcRename = id => NPC_FACTS[id]?.renamed || null;
/** Текст Hypixel «как получить», который отстал от игры, — исправленный (drop-facts.json «вещь|obtainment»: Hegemony Artifact с 7.12.2026 — в обычном Dark Auction);
 * null — это не «как получить» (removed: «Can be fixed using Enchanted Pork» у Cracked Piggy Bank) */
export function obtainmentText(id, text) {
  const f = text && DROP_FACTS[`${id}|obtainment`];
  if (!text || f?.removed) return null;
  return f?.text || text.replace(/\{npc:(\w+)/g, (all, npc) => (RENAMED.has(npc) ? `{npc:${RENAMED.get(npc)}` : all));
}

// Что получается только из готовой вещи (stage-facts.json, inputs): Piggy Bank → Cracked и Broken Piggy Bank
const MADE_FROM = new Map();
for (const [key, f] of Object.entries(STAGE_FACTS)) for (const i of f.inputs || []) {
  const re = key.startsWith('/') ? new RegExp(key.slice(1, key.lastIndexOf('/'))) : null;
  MADE_FROM.set(i.id, [...(MADE_FROM.get(i.id) || []), id => (re ? re.test(id) : id === key)]);
}
/** Рецепт-починка: одна из его вещей сама получается из готовой (Broken Piggy Bank + 8 Enchanted Raw Porkchop → Piggy Bank). С нуля вещь так не сделать */
export const isRepair = (output, inputs) => (MADE_FROM.get(output) || []).some(is => inputs.some(i => is(i.id)));

/**
 * Цена подъёма у Kat по вики там, где NEU отстаёт (pet-facts.json katCosts; ключ — питомец после подъёма).
 * @param {string} output питомец после подъёма (ROCK;4)
 * @param {{ coins: number, items: {id: string, count: number}[], duration: number }} neu цена по NEU: монеты, материалы без самого питомца, время
 * @returns {{ coins: number, items: {id: string, count: number}[], duration: number }} поля, которых в факте нет, — из NEU
 */
export function katCost(output, neu) {
  const f = PET_FACTS.katCosts?.[output];
  if (!f) return neu;
  return { coins: f.coins ?? neu.coins, items: f.items ? f.items.map(i => ({ ...i })) : neu.items, duration: f.duration || neu.duration };
}
