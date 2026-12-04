// Что Hypixel API не показывает: вещи и механики, которые потом читать из клиента игры модом Sky Guide Companion.
// Карточка получает modResearch: [причины]; отчёт — сводку по механикам. Чистые функции.

/** Механики, которых нет в Hypixel API (и данных NEU/вики не хватает), и что мод должен прочитать в клиенте */
export const MOD_RESEARCH = [
  { id: 'not_in_api', title: 'Вещи вне списка Hypixel API', read: 'имя, лор, редкость предмета в инвентаре и меню' },
  { id: 'no_source', title: 'Вещи без известного способа получения', read: 'откуда вещь пришла: меню NPC, награды, сундуки, сообщения в чате' },
  { id: 'brew_recipe', title: 'Ингредиенты зелий', read: 'Recipe Book и Brewing Stand: ингредиент каждого уровня' },
  { id: 'fusion_menu', title: 'Результаты Chameleon и ID Fusion', read: 'меню Fusion Machine: что получается из пары шардов' },
  { id: 'hunt_spawn', title: 'Hunting: где и когда появляются мобы, шанс Charm и Huntrap', read: 'появление мобов Hunting, улов Huntrap, Hunting Box' },
  { id: 'rune_drop', title: 'Шанс выпадения рун', read: 'сообщения о выпадении руны и с какого моба' },
  { id: 'hoppity_faction', title: 'Кролики фракций Hoppity', read: 'выпадение кроликов фракций и тир фракции' },
  { id: 'mutation_chance', title: 'Шансы мутаций Greenhouse', read: 'какая мутация выросла и при каких соседях' },
];

/** Причины исследовать вещь модом */
export function researchReasons(c, srcOf) {
  const out = [];
  if (!c.in.includes('hypixel')) out.push('not_in_api');
  if (!c.sources.length && !c.noSource) out.push('no_source');
  const src = c.sources.map(srcOf).filter(Boolean);
  if (src.some(s => s.kind === 'brew' && !s.inputs?.length)) out.push('brew_recipe');
  if (src.some(s => s.kind === 'fusion' && s.types?.length && !s.inputs?.length)) out.push('fusion_menu');
  if (src.some(s => s.kind === 'hunt')) out.push('hunt_spawn');
  if (/_RUNE;1$/.test(c.id) && src.some(s => s.kind === 'lore')) out.push('rune_drop');
  if (src.some(s => s.where === 'event:hoppity')) out.push('hoppity_faction');
  if (src.some(s => s.kind === 'mutation')) out.push('mutation_chance');
  return out;
}

/** Сводка для отчёта: сколько вещей по каждой механике и примеры */
export function researchReport(items) {
  return MOD_RESEARCH.map(m => {
    const list = items.filter(c => c.modResearch?.includes(m.id));
    return { ...m, count: list.length, sample: list.slice(0, 20).map(c => c.id), names: list.slice(0, 20).map(c => c.name || c.id) };
  });
}
