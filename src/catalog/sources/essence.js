// Способы получить Essence, которых нет в таблицах данных: сверены со страницами вики «X Essence» (04.12.2026).
// Сундуки Catacombs и Kuudra, Salvage и дроп мобов приходят из таблиц (sources/wiki.js, neu.js) — здесь только остальное.
// main: способ главный (выше Salvage), иначе — после Salvage, но выше дропа с мобов.

const SECRETS = 'Сундуки-секреты в Catacombs.';
const CH = 'Treasure Chest в Crystal Hollows и награда за Crystal Nucleus.';
// where — остров справочника (island:*), где способ работает; по нему «Что делать» связывает Essence с зоной
const HOLLOWS = 'crystal_hollows';

export const ESSENCE_WAYS = {
  ESSENCE_WITHER: [
    { text: 'Секреты в Catacombs: каждая подобранная Wither Essence даёт 1 шт. всей команде.' },
    { text: 'Dungeon Hub Race у Guildford в Dungeon Hub: 3–6 шт. за каждый заезд.' },
  ],
  ESSENCE_DIAMOND: [
    { text: CH, main: true, where: HOLLOWS },
    { text: SECRETS },
    { text: 'Diamond Heads в Boss Collections, открытие магазина Gemma и визитёр Gemma на Garden.' },
  ],
  ESSENCE_GOLD: [
    { text: CH, main: true, where: HOLLOWS },
    { text: 'Сундуки-секреты в Catacombs и Undead с модификатором Golden от Watcher.' },
    { text: 'Golden Heads в Boss Collections, открытие магазина Marigold, визитёры Gold Forger и Marigold на Garden.' },
  ],
  ESSENCE_ICE: [
    { text: "Treasure Fishing в Jerry's Workshop.", main: true },
    { text: SECRETS },
    { text: 'Визитёр Frozen Alex на Garden.' },
  ],
  ESSENCE_SPIDER: [
    { text: SECRETS },
    { text: 'Визитёр Spider Tamer на Garden.', where: 'garden' },
  ],
  ESSENCE_DRAGON: [
    { text: 'Визитёр Tyzzo на Garden.' },
  ],
  ESSENCE_FOREST: [
    { text: 'Tree Gifts на Galatea.', main: true, where: 'galatea' },
    { text: 'Награды Starlyn Contest на Galatea.', main: true },
  ],
  ESSENCE_FOSSIL: [
    { text: 'Fossil Excavator в Glacite Tunnels.', main: true },
    { text: 'Fossils в Glacite Mineshafts (блоки Quartz): 4–8 шт. за каждый.', main: true, where: 'mineshaft' },
    { text: 'Награды Dr. Stone и Fossil Muncher.' },
  ],
  ESSENCE_SAFARI: [
    { text: 'Critters в Critter Safari: 2, 4, 8, 16 или 32 шт. — по редкости от Common до Legendary.', main: true },
    { text: 'Floor Drops в Critter Safari.', main: true },
  ],
};

/** Источники для справочника: способ словами, rank — место среди способов Essence */
export function essenceSources(cards) {
  const out = [];
  for (const [id, list] of Object.entries(ESSENCE_WAYS)) {
    if (!cards.has(id)) continue;
    for (const w of list) out.push({ kind: 'obtainment', output: id, count: 1, from: 'wiki', text: w.text, ...(w.where ? { where: w.where } : {}), rank: w.main ? 1.5 : 3.5 });
  }
  return out;
}
