// Индекс «как получить» из справочника: те же записи, что раньше строил indexNeu(items) из сырой базы NEU
// (analysis/obtain.js): craft, forge, npc (магазины), drops, kat, trade. Источники, мобы и NPC — источники и узлы
// справочника (sources/neu.js), а не вторая разборка рецептов NEU. Поля записей прежние, чтобы «Как получить» не менялось.

import { tx } from '../../i18n/msg.js';

const strip = s => String(s || '').replace(/§./g, '').trim();
// NEU пишет вещи с разновидностью через «-» (WOOL-9), справочник — через «:» (WOOL:9)
const neuId = id => String(id || '').replace(/:(\d+)$/, '-$1');
const part = x => ({ id: neuId(x.id), count: x.count });
// Шанс дропа из NEU по-русски: «.01% per Summoning Eye» → «0,01% за каждый Summoning Eye»
const pctOf = v => v.toLocaleString('ru-RU', v > 0 && v < 0.001 ? { maximumSignificantDigits: 2 } : { maximumFractionDigits: v >= 1 ? 2 : 4 });
export const chanceRu = c => {
  if (!c) return null;
  const s = String(c).replace(/(\d*\.\d+)(?=\s*%)/g, x => pctOf(Number(x))), m = /^(.*?)\s+per\s+(.+)$/i.exec(s);
  return m ? tx`${m[1]} за каждый ${m[2]}` : s;
};
/** Ранг забега, без которого сундук награды не появляется: Emerald — от 230 очков (A), Obsidian — от 270 (S), Bedrock — от 300 (S+); на F7 хватает
 * победы, Bedrock — и там S+, а M7, пройденный до конца, даёт все (вики Dungeon_Reward_Chest, сверено 25.12.2026). '' — ранг не важен */
export const chestRank = (chest, where) => (where === 'floor:M7' ? '' : chest === 'Bedrock Chest' ? 'S+' : /:[FM]7$/.test(where || '') ? '' : { 'Emerald Chest': 'A', 'Obsidian Chest': 'S' }[chest] || '');
/** Процент из текста шанса («0,4%», «100%»); процента нет — null */
export const chanceNum = c => { const m = /([\d.,]+)\s*%/.exec(String(c || '')); return m ? parseFloat(m[1].replace(',', '.')) : null; };
/**
 * Какой дроп назвать, когда места на одну строку. Вещь падает с босса Slayer — младший тир, с которого она падает: его открывают первым
 * (Revenant Flesh — с Revenant Horror, а не с мини-босса Atoned Champion из квеста V тира). Иначе — выше шанс, при равном моб слабее.
 * Список пуст — null
 */
export function mainDrop(rows) {
  const tier = d => Number(/_(\d)_BOSS$/.exec(d.mob || '')?.[1] || 9);
  return (rows || []).slice().sort((a, b) => tier(a) - tier(b) || (chanceNum(b.chance) ?? -1) - (chanceNum(a.chance) ?? -1) || (a.level ?? 999) - (b.level ?? 999))[0] || null;
}
const memo = new WeakMap();
// монеты в списке цены стоят там, где их записал NEU (coinsAt): порядок строк в дереве прежний
const withCoins = (inputs, coins, at) => {
  const list = inputs.map(part);
  if (coins) list.splice(at >= 0 && at <= list.length ? at : 0, 0, { id: 'SKYBLOCK_COIN', count: coins });
  return list;
};

/** @returns {{ craft: Map, forge: Map, npc: Map, drops: Map, kat: Map, trade: Map }} */
export function indexFromCatalog(cat) {
  if (!cat?.sources) return null;
  if (memo.has(cat)) return memo.get(cat);
  const idx = { craft: new Map(), forge: new Map(), npc: new Map(), drops: new Map(), kat: new Map(), trade: new Map() };
  const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  const node = id => cat.nodes instanceof Map ? cat.nodes.get(`mob:${id}`) : cat.nodes?.[`mob:${id}`];
  for (const s of Object.values(cat.sources)) {
    // Источники вики и ручные факты в индекс пока не идут, кроме сундуков этажей: справочник заменил ими
    // сырой дроп босса NEU (шанс по каждому сундуку), без них у боссов Catacombs пропал бы раздел «Где падает», —
    // и подъёма у Kat с Common до Epic одним способом (pet-facts katChains): в NEU у Ghoul и Tarantula его нет
    if (s.from !== 'neu' && !(s.kind === 'dungeon_chest' && s.from === 'wiki') && !(s.kind === 'kat' && s.from === 'wiki')) continue;
    const out = neuId(s.output);
    if (s.kind === 'craft') {
      push(idx.craft, out, { inputs: s.inputs.map(part), count: s.count || 1, grid: { ...s.slots, type: 'crafting' }, crafttext: s.req || '', slayerReq: s.slayerReq || null });
    } else if (s.kind === 'forge') {
      push(idx.forge, out, { inputs: withCoins(s.inputs, s.coins, s.coinsAt), duration: s.duration || 0, count: s.count || 1, crafttext: s.req || '' });
    } else if (s.kind === 'npc_shop') {
      push(idx.npc, out, { npc: s.by, count: s.count || 1, cost: withCoins(s.inputs, s.coins, s.coinsAt), ...(s.req ? { req: s.req } : {}) });
    } else if (s.kind === 'kat') {
      const [input, ...items] = s.inputs;
      // req — уровень Taming, без которого Kat не поднимет (pet-facts katTaming); steps — несколько ступеней одним способом (вики)
      push(idx.kat, out, { input: neuId(input.id), coins: s.coins || 0, time: s.duration || 0, items: items.map(part), ...(s.req ? { req: s.req } : {}), ...(s.steps ? { steps: s.steps } : {}) });
    } else if (s.kind === 'trade') {
      // житель Stranded: уровень жителя и редкость по вики, если она спорит с NEU (feature-facts villagerTrades, catalog/build.js)
      push(idx.trade, out, { npc: s.by || null, cost: s.inputs.map(part), count: s.count || 1, ...(s.level ? { level: s.level } : {}), ...(s.wikiRarity ? { wikiRarity: s.wikiRarity } : {}), ...(s.first ? { first: true } : {}) });
    } else if (s.kind === 'drop' || s.kind === 'dungeon_chest') {
      const m = node(s.by);
      if (!m) continue;
      const amount = s.amount || null;
      // имя варианта моба из рецепта NEU («Livid (Master Mode)», «Bayou Sludgling»); у сундука вики Master Mode — по этажу M
      const rn = strip(s.mobName);
      let name = rn && !/^[a-z]/.test(rn) ? rn : m.name;
      if (s.kind === 'dungeon_chest' && /^floor:M/.test(s.where || '') && !/Master Mode/i.test(name)) name += ' (Master Mode)';
      // шанс без текста источника (лут сундука вики) — тоже по-русски, с запятой: «1,036%», а не «1.036%»
      const chance = chanceRu(s.chanceText || (s.chance != null ? `${+(s.chance * 100).toFixed(3)}%` : null));
      for (const level of s.levels?.length ? s.levels : [s.level ?? m.level ?? null]) {
        push(idx.drops, out, { mob: s.by, name, level: level || null, chance, panorama: m.panorama || null, coins: m.coins || 0, amount, chest: s.kind === 'dungeon_chest' ? s.chest || null : null, ...(s.chests ? { chests: s.chests, prov: s.prov || null, where: s.where || null } : {}), ...(s.modes ? { modes: s.modes } : {}) });
      }
    }
  }
  memo.set(cat, idx);
  return idx;
}
