// Инструменты для чата: ИИ сам запрашивает подробности, вместо того чтобы мы слали всё сразу.
// Так сводка остаётся маленькой (дёшево), а ответы точными.
import { fmtCoins } from './util.js';
import { allItems, compactItem, compareWeapons, cleanName, stripReforge, wornStats } from './inventory.js';
import { armorLoadouts, describeLoadout, dungeonLoadout, familiesLabel, SLOTS, SLOT_RU } from '../../advisor/lib/loadouts.js';
import { tx } from '../../../i18n/msg.js';
import { wikiItemBrief, wikiItemSearch, wikiWorldSearch, wikiWorldPage } from './wiki.js';
import { resolve, nameOf, mechanicCard, confident, requirementsText } from '../../catalog/fact.js';
import { glossaryHits } from '../../guides/glossary.js';
import { CLASS_GEAR, CLASS_PARTS } from '../../guides/combat/data.js';
import { partTag } from '../../guides/dungeon-view.js';
import { ACCESSORY_POWER_FACTS, abilityScalingOf } from '../../catalog/armor.js';
import { CLASSES } from '../../items-ru/lib/glossary.js';
import { itemStats } from '../../calc/stats.js';
import { abilityHit } from '../../calc/damage.js';
import { abilitiesFromLore } from '../../catalog/sources/neu.js';

/** Порядок и текст определений фиксированы: они входят в кэшируемый префикс. */
export const TOOLS = [
  {
    name: 'get_item',
    description: 'Карточка предмета из вики сайта: редкость, этап игры, статы, способности, требования (с отметкой, хватает ли игроку), все способы получить по шагам (крафт с ингредиентами, дроп с шансом и мобом, сундуки Dungeons и Kuudra, NPC, The Forge), во что улучшается и где используется, цена. Принимает SkyBlock ID (HYPERION) или название на русском/английском («гиперион», «терма»).',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['query'], properties: { query: { type: 'string', description: 'ID или название предмета' } } },
  },
  {
    name: 'mechanic',
    description: 'Механика, бонус сета, перк, стат, валюта или термин SkyBlock: что это и как работает — из словаря подсказок и справочника сайта (Witherborn, Fairy Souls, Accessory Power, Ability Damage, мэр Paul). Чего тут нет, того нет в справочнике сайта.',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['query'], properties: { query: { type: 'string', description: 'Название механики, стата или термина по-английски, как в игре (Strength, Witherborn, Mayor Paul): русские названия словарь почти не знает' } } },
  },
  {
    name: 'requirements',
    description: 'Цепочка требований до дна по справочнику сайта: что нужно, чтобы получить предмет или попасть в место, на этаж, к боссу — требования (скиллы, коллекции, Slayer, Catacombs, HotM…), лучший способ добычи, ингредиенты и их способы, где моб или NPC, этап каждого звена. Учитывает режим профиля (Ironman и другие).',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['query'], properties: { query: { type: 'string', description: 'ID или название предмета, этажа, острова, босса' } } },
  },
  {
    name: 'class_gear',
    description: 'Класс Dungeons: уровни классов игрока и выбранный класс; оружие и броня класса от первого к лучшему, отдельные части (справочник сайта по гайдам классов вики); Accessory Power по этажам (совет гайдов); как сайт считает урон удара, стрелы и способности; оружие игрока для этого класса с оценкой урона. class — archer, berserk, mage, tank, healer или пустая строка (выбранный класс игрока).',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['class'], properties: { class: { type: 'string', enum: ['', 'archer', 'berserk', 'mage', 'tank', 'healer'] } } },
  },
  {
    name: 'get_price',
    description: 'Цены предмета: Bazaar (мгновенная покупка/продажа), lowest BIN и медиана продаж на аукционе, изменение за сутки и неделю.',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['id'], properties: { id: { type: 'string', description: 'SkyBlock ID, например ENCHANTED_DIAMOND или TERMINATOR' } } },
  },
  {
    name: 'get_steps',
    description: 'Полные шаги плана прогрессии игрока от движка правил (зачем, как, цена). Можно отфильтровать по категории («Dungeons», «Slayers», «Снаряжение», «Аксессуары», «Питомцы», «Skills», «Деньги» и т.д.) или по id шага.',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['filter'], properties: { filter: { type: 'string', description: 'Категория, id шага или пустая строка для топ-10' } } },
  },
  {
    name: 'get_money_methods',
    description: 'Способы заработка, доступные игроку сейчас, с оценкой монет в час и требованиями.',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: [], properties: {} },
  },
  {
    name: 'get_gear',
    description: 'Снаряжение игрока с итоговыми статами из лора (уже с перековкой, книгами, звёздами, камнями): reforge, звёзды, Hot/Fuming Potato Books, recomb, зачарования, камни, атрибуты, цена. section: worn — надетые броня и экипировка с суммой статов; weapons — всё оружие; wardrobe — гардероб по слотам, как в игре: номер слота, название набора, каждая часть с перековкой, звёздами, книгами, чарами и камнями, какой слот надет и какой сет для данжей; armor — все сеты брони (включая гардероб и хранилища); equipment — ожерелья/плащи/пояса/перчатки; tools — инструменты.',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['section'], properties: { section: { type: 'string', enum: ['worn', 'wardrobe', 'weapons', 'armor', 'equipment', 'tools'] } } },
  },
  {
    name: 'compare_weapons',
    description: 'Сравнить всё оружие игрока по урону: статы каждого оружия из лора и оценка урона за удар (обычный и крит) вместе со статами надетой брони и экипировки. Вызывай на вопросы «что у меня сильнее», «чем бить».',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: [], properties: {} },
  },
  {
    name: 'find_items',
    description: 'Найти предметы игрока во всех хранилищах (инвентарь, эндер-сундук, рюкзаки, гардероб, хранилище, сумки) и мешках (sacks) по названию или ID, с подробностями. Можно писать с приставкой перековки и звёздами («Withered Giant\'s Sword», «Heroic AOTV»).',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['query'], properties: { query: { type: 'string', description: 'Название или ID; пустая строка — самые дорогие предметы' } } },
  },
  {
    name: 'get_pets',
    description: 'Все питомцы игрока: уровень, редкость, предмет в руках, скин, активный ли, цена.',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: [], properties: {} },
  },
  {
    name: 'get_accessories',
    description: 'Аксессуары игрока: Accessory Power, список с редкостью, перековкой, recomb и enrichment; сколько без recomb; самые дешёвые недостающие аксессуары по цене за 1 AP.',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: [], properties: {} },
  },
  {
    name: 'set_goal',
    description: 'Поставить игроку цель, когда он сам её назвал («хочу M7», «хочу Infernal Kuudra», «хочу Terminator»). Переводи цель в 1–4 измеримых показателя, по которым сайт сам ведёт полоску прогресса, и путь от ТЕКУЩЕГО профиля в 2–5 коротких шагах. Новая цель заменяет старую. Показатели: sb, catacombs, mp, coins (key пустой); skill, slayer, class (key: combat, blaze, archer…); floor, master (key: номер этажа, target — число прохождений); kuudra (key: basic/hot/burning/fiery/infernal, target — заходы); hotm.',
    strict: true,
    input_schema: {
      type: 'object', additionalProperties: false, required: ['title', 'targets', 'route'],
      properties: {
        title: { type: 'string', description: 'Коротко: «M7», «Infernal Kuudra», «Terminator»' },
        targets: {
          type: 'array',
          items: {
            type: 'object', additionalProperties: false, required: ['kind', 'key', 'target'],
            properties: {
              kind: { type: 'string', enum: ['sb', 'catacombs', 'class', 'skill', 'slayer', 'floor', 'master', 'kuudra', 'mp', 'hotm', 'coins'] },
              key: { type: 'string' },
              target: { type: 'number' },
            },
          },
        },
        route: { type: 'array', items: { type: 'string' }, description: '2–5 шагов от текущего профиля' },
      },
    },
  },
  {
    name: 'wiki_search',
    description: 'Поиск по вики сайта по названию (русскому или английскому) или ID: предметы, мобы и боссы, NPC, острова. Возвращает короткие списки с id. Вызывай, когда не уверен в точном названии или не знаешь, предмет это, моб или NPC.',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['query'], properties: { query: { type: 'string', description: 'Название или его часть' } } },
  },
  {
    name: 'wiki_page',
    description: 'Страница вики сайта о мобе, NPC или острове. mob: уровень, остров, как найти или призвать, весь дроп с шансами. npc: где стоит, ближайший warp, что продаёт и на что меняет. island: требования, warp, мобы, NPC, лучший дроп. id — из wiki_search или просто название.',
    strict: true,
    input_schema: { type: 'object', additionalProperties: false, required: ['kind', 'id'], properties: { kind: { type: 'string', enum: ['mob', 'npc', 'island'] }, id: { type: 'string', description: 'ID или название' } } },
  },
];

const cut = (t, n) => (t.length > n ? `${t.slice(0, n)}\n…(обрезано)` : t);
const short = (s, n = 600) => { s = typeof s === 'string' ? s : JSON.stringify(s); return s.length > n ? s.slice(0, n) + '…' : s; };

/**
 * Обработчики инструментов. Всё, что нужно, передаёт ядро через deps.
 * @param {{
 *   getAnalysis: () => Object,
 *   getItemRu?: (id:string, opt?:Object) => Object|null,
 *   searchItems?: (q:string, opt?:Object) => Object[],
 *   priceInfo?: (id:string) => Object,
 *   priceOf?: (id:string) => number,
 *   pricesRaw?: Object,
 *   catalog?: () => Object|null,   // справочник (core/catalog) — вики сайта для get_item, wiki_search, wiki_page
 * }} deps
 */
export function makeToolHandlers(deps) {
  const member = () => deps.getMember?.() || null;
  const catalog = () => { try { return deps.catalog?.() || null; } catch { return null; } };
  const value = it => deps.itemValue ? deps.itemValue(it) : (deps.priceOf?.(it.id) || 0);
  const reforgeNames = () => [...new Set(allItems(member()).map(i => i.reforge).filter(Boolean))];
  // Предметы игрока, чьё название (без звёзд) совпадает с запросом, в том числе с приставкой перековки
  const ownedMatches = q => {
    const want = cleanName(q).clean.toLowerCase();
    const bare = stripReforge(q, reforgeNames()).toLowerCase();
    if (!want) return [];
    return allItems(member()).filter(it => {
      const n = cleanName(it.name).clean.toLowerCase();
      return n === want || it.id.toLowerCase() === want.replace(/\s+/g, '_') || n.includes(want) || stripReforge(it.name, it.reforge ? [it.reforge] : []).toLowerCase() === bare;
    });
  };
  const findId = q => {
    const raw = cleanName(q).clean;
    if (/^[A-Z0-9_:;]+$/.test(raw)) return raw;
    const own = ownedMatches(raw)[0];
    if (own) return own.id;
    for (const variant of [raw, stripReforge(raw, reforgeNames())]) {
      const hit = deps.searchItems?.(variant, { limit: 1 })?.[0];
      if (hit) return hit.id;
    }
    return raw.toUpperCase().replace(/\s+/g, '_');
  };
  return {
    set_goal(input) {
      if (!deps.setGoal) return { error: 'Цель можно поставить только для своего профиля: этот профиль открыт для просмотра.' };
      return deps.setGoal(input);
    },
    get_item({ query }) {
      const id = findId(query);
      const it = deps.getItemRu?.(id, { prices: deps.pricesRaw });
      const cat = catalog();
      // Вики на справочнике: по ID, а если общий поиск промахнулся — по названию в самом справочнике
      const wiki = wikiItemBrief(id, cat, { member: member(), priceOf: deps.priceOf })
        || (cat ? wikiItemBrief(wikiItemSearch(query, cat, { limit: 1 })[0]?.id, cat, { member: member(), priceOf: deps.priceOf }) : null);
      const mine = ownedMatches(query).concat(ownedMatches(id)).filter((x, i, a) => a.findIndex(y => (y.uuid || y.where + y.id) === (x.uuid || x.where + x.id)) === i).slice(0, 3);
      const owned = mine.length ? { owned: mine.map(x => compactItem(x, { value })), ownedNote: 'Это экземпляр игрока: статы уже с перековкой, книгами, звёздами и камнями' } : {};
      if (wiki) return { ...owned, ...wiki, nameRu: it?.nameRu || undefined, description: it?.descriptionRu ? short(it.descriptionRu, 500) : undefined };
      if (!it) return mine.length ? { note: 'В базе предметов нет, но он есть у игрока', owned: owned.owned } : { error: tx`Предмет «${query}» не найден в базе` };
      return {
        ...owned,
        id: it.id, nameEn: it.nameEn, nameRu: it.nameRu, category: it.category,
        description: short(it.descriptionRu, 700),
        whereToGet: (it.whereToGet || []).slice(0, 6).map(w => w.textRu),
        price: deps.priceOf ? fmtCoins(deps.priceOf(it.id)) : undefined,
        wikiUrl: it.wikiUrl,
      };
    },
    wiki_search({ query }) {
      const cat = catalog();
      const q = String(query || '').trim();
      if (!q) return { error: 'Пустой запрос' };
      const seen = new Set();
      const items = [];
      const add = (id, name, extra = {}) => { if (id && !seen.has(id) && items.length < 8) { seen.add(id); items.push({ id, name, ...extra }); } };
      for (const variant of [q, stripReforge(q, reforgeNames())]) for (const h of deps.searchItems?.(variant, { limit: 8 }) || []) add(h.id, h.nameEn || h.name || deps.itemName?.(h.id) || h.id, { nameRu: h.nameRu || undefined, rarity: cat?.items?.[h.id]?.rarity || undefined });
      for (const h of wikiItemSearch(q, cat)) add(h.id, h.name, { rarity: h.rarity });
      const world = wikiWorldSearch(q, cat);
      if (!items.length && !world.mobs.length && !world.npcs.length && !world.islands.length) return { error: tx`По запросу «${query}» в вики ничего нет`, ...(cat ? {} : { note: 'Справочник вики ещё собирается' }) };
      return { items, ...world, note: 'Подробности: предмет — get_item, моб/NPC/остров — wiki_page' };
    },
    wiki_page({ kind, id }) {
      const cat = catalog();
      if (!cat) return { error: 'Справочник вики ещё собирается, попробуй через пару минут' };
      return wikiWorldPage(kind, id, cat) || { error: tx`В вики нет такой страницы: «${id}». Попробуй wiki_search.` };
    },
    mechanic({ query }) {
      const q = String(query || '').trim();
      if (q.length < 2) return { error: 'Нужно хотя бы 2 символа' };
      const parts = [mechanicCard(catalog(), q)];
      // подсказки по тексту сайта (статы, мэры, reforges, острова…): то же объяснение, что видит игрок
      let refs = null;
      try { refs = deps.textRefs?.(q) || null; } catch { refs = null; }
      const known = new Set(glossaryHits(q).map(({ key, g }) => String(g.title || key).toLowerCase()));
      for (const r of Object.values(refs?.data || {})) {
        if (r?.kind === 'item' && r.id) { parts.push(`## ${r.name || r.id} (предмет ${r.id})${r.hint ? `\n${r.hint}` : ''}\nКарточка предмета — get_item.`); continue; }
        if (!r?.text || known.has(String(r.title || '').toLowerCase())) continue;
        parts.push(`## ${r.title} (${r.kind || 'term'})\n${r.text}${r.items?.length ? `\nПредметы: ${r.items.join(', ')}` : ''}`);
      }
      const text = parts.filter(Boolean).join('\n\n');
      if (!text && /[а-яё]/i.test(q)) return `По-русски «${q}» в словаре не нашлось: повтори mechanic с английским названием, как в игре (сила — Strength, мэр Пол — Paul, феи — Fairy Souls).`;
      if (!text) return `В справочнике сайта нет «${q}». Если это предмет — get_item, моб или NPC — wiki_search. Иначе скажи игроку, что в справочнике этого нет.`;
      return cut(text, 3000);
    },
    requirements({ query }) {
      const cat = catalog();
      if (!cat) return { error: 'Справочник ещё собирается, попробуй через пару минут' };
      const q = String(query || '').trim();
      const hits = resolve(cat, q, { limit: 6 });
      if (!hits.length) return `В справочнике сайта ничего не нашлось по «${q}». Попробуй английское название из игры или wiki_search.`;
      const list = hs => hs.slice(0, 5).map(h => `${nameOf(cat, h.id)} (${h.id})`).join(', ');
      // неуверенное совпадение («Master Mode» → Minister, «Hellion Shield» → Iron Golem) — не цепочка про чужое, а выбор
      const hit = confident(hits, q, cat);
      if (!hit) return `Точного совпадения с «${q}» в справочнике нет, ближайшие: ${list(hits)}. Если нужное среди них — вызови requirements с его id. Если нет — скажи игроку, что требования не проверены, и не придумывай их.`;
      const mode = member()?.gameMode;
      const other = list(hits.filter(h => h.id !== hit.id).slice(0, 3));
      return cut(`${requirementsText(cat, hit.id, { gameMode: mode && mode !== 'normal' ? mode : undefined, depth: 5 })}${other ? `\n\nПохожие: ${other}` : ''}`, 3000);
    },
    class_gear({ class: asked }) {
      const m = member();
      const cat = catalog();
      const d = m?.dungeons || {};
      const sel = String(d.selectedClass || '').toLowerCase();
      const cls = CLASS_GEAR[asked] ? asked : CLASS_GEAR[sel] ? sel : '';
      const name = id => (cat ? nameOf(cat, id) : deps.itemName?.(id) || id);
      const ownIds = new Set(m ? allItems(m).map(i => i.id) : []);
      const player = m ? {
        classes: Object.entries(CLASSES).map(([k, n]) => `${n} ${d.classes?.[k]?.level ?? '?'}`).join(', '),
        selected: CLASSES[sel] || null, catacombs: d.catacombs?.level ?? null, accessoryPower: m.magicalPower ?? null,
      } : null;
      if (!cls) return { player, error: 'Класс не выбран: передай class (archer, berserk, mage, tank, healer)' };
      const g = CLASS_GEAR[cls];
      const ap = ACCESSORY_POWER_FACTS;
      // статы игрока: лист Dungeons (с бонусом Catacombs у Dungeon item), без оружия — его статы добавляем к каждому оружию отдельно
      const pw = deps.getAnalysis()?.power || {};
      const sheet = pw.dungeon || pw.world || null;
      const kinds = { archer: ['bow'], berserk: ['melee', 'hybrid'], tank: ['melee', 'hybrid'], mage: ['mage', 'hybrid'], healer: ['melee', 'hybrid', 'bow', 'mage'] }[cls];
      // весь список: оружие мага в сравнении идёт последним и не должно отрезаться
      const weapons = m ? compareWeapons(m, { value, catalog: cat, limit: Infinity }).weapons.filter(w => kinds.includes(w.kind)) : [];
      const describe = w => {
        const out = { name: w.name, id: w.id, where: w.where, kind: w.role };
        if (w.estimate) out.hit = `удар ~${w.estimate.hit}, крит ~${w.estimate.crit} (оценка с надетой бронёй, без скиллов и питомца)`;
        if (w.kind === 'mage' || w.kind === 'hybrid') {
          const own = allItems(m).find(i => i.id === w.id);
          const right = a => a.damage && a.button === 'right';
          const catAb = (cat?.items?.[w.id]?.abilities || []).filter(right);
          // сначала лор вещи игрока: в нём свитки (у Hyperion без свитков способности нет вовсе), потом справочник
          const ab = abilitiesFromLore(own?.lore || []).find(right) || catAb[0] || null;
          const known = abilityScalingOf(w.id);
          const scale = catAb.find(a => a.name === ab?.name)?.scaling ?? (known && (!ab || known.ability === ab.name) ? known.scaling : null);
          const ws = itemStats(own?.lore || []).dungeon;
          const int = (sheet?.intelligence || 0) + (ws.intelligence || 0), ad = (sheet?.ability_damage || 0) + (ws.ability_damage || 0);
          const cost = ab ? [ab.manaCost != null && `Mana Cost ${ab.manaCost}`, ab.cooldown && `Cooldown ${ab.cooldown} с`].filter(Boolean).join(', ') : '';
          // «dealing 15,000 damage per second … for 5s» (Fire Veil Wand) — урон в секунду, а не за применение
          const perSec = /per second|every second|each second/i.test(ab?.desc || '');
          const dur = perSec && /for (\d+(?:\.\d+)?)\s?s\b/i.exec(ab.desc)?.[1];
          const per = perSec ? `в секунду${dur ? ` (${dur} с)` : ''}` : 'за одно применение';
          // Greed (Midas Staff): прибавка к урону способности по цене покупки на Dark Auction — в оценку не входит
          const greed = [...abilitiesFromLore(own?.lore || []), ...(cat?.items?.[w.id]?.abilities || [])].find(a => /dependent on the price paid/i.test(a.desc || ''));
          const greedMax = greed && /maximum bonus of this item is ([\d,]+)/i.exec(greed.desc)?.[1];
          const extra = greed ? `; без ${greed.name}: прибавка к урону способности зависит от цены покупки на Dark Auction${greedMax ? ` (по лору до ${greedMax})` : ''}` : '';
          if (ab && scale != null) out.ability = `${ab.name}: ${ab.damage} × (1 + Intelligence/100 × ${scale}) × (1 + Ability Damage/100) ≈ ${abilityHit(ab.damage, int, scale, ad)} ${per} при Intelligence ${int} и Ability Damage ${ad}% (без бонусов класса, Catacombs и Blessings)${cost ? `; ${cost}` : ''}${extra}`;
          else if (ab) out.ability = `${ab.name}: базовый урон ${ab.damage} ${per}; масштаба от Intelligence в справочнике нет${cost ? `; ${cost}` : ''}${extra}`;
          else if (scale != null) out.ability = `${known?.ability || 'способность'}: масштаб от Intelligence ${scale}; в лоре вещи игрока способности с уроном нет`;
          else out.ability = 'урона способности нет ни в лоре вещи, ни в справочнике';
        }
        return out;
      };
      // магу гибриды (Giant's Sword, Midas Staff) — отдельно: это меч, а способность бьёт раз в Cooldown
      const main = cls === 'mage' ? weapons.filter(w => w.kind === 'mage') : weapons;
      const side = cls === 'mage' ? weapons.filter(w => w.kind === 'hybrid') : [];
      const playerWeapons = main.slice(0, 6).map(describe);
      const hybridWeapons = side.slice(0, 4).map(describe);
      return {
        player,
        class: CLASSES[cls],
        about: g.note,
        weapons: [...g.weapons].reverse().map(id => `${name(id)}${ownIds.has(id) ? ' ✓ есть' : ''}`).join(' → '),
        armor: g.armor.map(([id, n, when]) => `${n} (${when})${ownIds.has(id) ? ' ✓ есть' : ''}`).join(' → '),
        armorHint: g.armorHint || undefined,
        armorAlt: g.armorAlt?.length ? g.armorAlt.map(([, n, when]) => `${n} (${when})`).join(', ') : undefined,
        parts: (CLASS_PARTS[cls] || []).map(id => { const t = cat?.items?.[id] ? partTag(cat.items[id]) : ''; return `${name(id)}${t ? ` — ${t}` : ''}${ownIds.has(id) ? ' ✓ есть' : ''}`; }),
        accessoryPower: {
          floors: Object.entries(ap.floors).map(([f, n]) => `${f} ${n}`).join(', '),
          weapons: Object.entries(ap.weapons).map(([id, n]) => `${name(id)} ${n}`).join(', '),
          note: 'Совет гайдов вики, а не требование игры. Accessory Power до июля 2026 называлась Magical Power.',
        },
        damage: {
          hit: 'Удар: (5 + Damage оружия) × (1 + Strength/100) × (1 + 0,04 × уровень Combat до 50 + 0,01 за каждый уровень Combat выше 50 + чары + проценты брони и питомца); крит × (1 + Crit Damage/100)',
          bow: 'Стрела: та же формула со статами лука; сайт считает одну стрелу за выстрел; лор вроде «Divides your Crit Chance by 4» делит шанс крита',
          ability: 'Способность: база × (1 + Intelligence/100 × масштаб способности) × (1 + Ability Damage/100); Strength и Crit Damage в эту формулу не входят, Ferocity к магии не применяется',
        },
        stats: sheet ? { where: pw.dungeon ? 'в Dungeons' : 'вне Dungeons', strength: sheet.strength, critDamage: sheet.crit_damage, critChance: sheet.crit_chance, intelligence: sheet.intelligence, abilityDamage: sheet.ability_damage, health: sheet.health, defense: sheet.defense, note: 'примерно, без оружия, зелий и баффов' } : undefined,
        playerWeapons,
        ...(hybridWeapons.length ? { hybridWeapons, hybridNote: 'Мечи со способностью (роль и ближний бой, и маг): урон способности — за одно применение, как часто её можно применять — по Cooldown и Mana Cost.' } : {}),
        source: 'Справочник сайта: оружие и броня классов по гайдам классов вики (как в гайде Dungeons → «Классы»); формулы урона — вики Damage Calculation.',
      };
    },
    get_price({ id }) {
      const key = findId(id);
      const p = deps.priceInfo?.(key);
      if (!p) return { id: key, error: 'Цен нет в данных' };
      const t = p.trend || {};
      return {
        id: key,
        bazaar: p.bazaar ? { instantBuy: p.bazaar.buy, instantSell: p.bazaar.sell, weekVolume: (p.bazaar.buyWeek || 0) + (p.bazaar.sellWeek || 0) } : null,
        auction: p.bin ? { lowestBin: p.bin.price, listings: p.bin.count } : null,
        soldMedian: p.sold?.median ?? null,
        // pct из priceTrend уже в процентах
        change24h: t.d1?.pct != null ? `${Math.round(t.d1.pct)}%` : null,
        change7d: t.d7?.pct != null ? `${Math.round(t.d7.pct)}%` : null,
        trend: t.label || null,
      };
    },
    get_steps({ filter }) {
      const all = (deps.getAnalysis()?.roadmap || []).filter(s => s.priority > 0 && !s.done);
      const f = String(filter || '').trim().toLowerCase();
      const list = f ? all.filter(s => s.id.toLowerCase() === f || s.cat.toLowerCase().includes(f) || s.title.toLowerCase().includes(f)) : all.slice(0, 10);
      return list.slice(0, 8).map(s => ({ id: s.id, cat: s.cat, priority: s.priority, title: s.title, why: s.why, how: s.how, cost: s.cost ? fmtCoins(s.cost) : undefined, items: s.items }));
    },
    get_gear({ section }) {
      const m = member();
      if (!m) return { error: 'Профиль не загружен' };
      const g = deps.getAnalysis()?.gear || {};
      const cut = list => (list || []).slice(0, 12).map(it => compactItem(it, { value }));
      if (section === 'worn') {
        return {
          armor: (m.inv?.armor || []).filter(Boolean).map(it => compactItem({ ...it, where: 'надето' }, { value })),
          equipment: (m.inv?.equipment || []).filter(Boolean).map(it => compactItem({ ...it, where: 'надето' }, { value })),
          totalFromGear: wornStats(m),
          note: 'totalFromGear — сумма статов надетой брони и экипировки (без скиллов, питомца, аксессуаров)',
        };
      }
      if (section === 'wardrobe') {
        const dl = dungeonLoadout(m);
        const slots = armorLoadouts(m).map(describeLoadout).map(lo => ({
          slot: lo.slot, label: lo.label, equipped: lo.equipped || undefined,
          wither: lo.wither ? tx`${lo.wither}/4 частей Wither${lo.mixed ? tx` вперемешку (${familiesLabel(lo.families)})` : ''}` : undefined,
          pieces: lo.items.map((it, i) => (it ? { part: SLOT_RU[SLOTS[i]], ...compactItem({ ...it, where: lo.label }, { value }) } : { part: SLOT_RU[SLOTS[i]], empty: true })),
        }));
        if (!slots.length) return { note: 'Wardrobe пуст или закрыт в настройках API' };
        return {
          slots,
          dungeonSet: dl ? dl.label : null,
          note: 'Номера слотов как в игре. Что даёт бонус Witherborn — инструмент mechanic; работает ли он, если смешать части разных семейств Wither, в справочнике сайта не подтверждено.',
        };
      }
      if (section === 'weapons') return cut(g.weapons);
      if (section === 'tools') return cut(g.tools);
      if (section === 'equipment') return cut(g.equipment);
      if (section === 'armor') return (g.armorSets || []).slice(0, 8).map(set => ({ set: cleanName(set.pieces?.[0]?.name || set.id).clean.replace(/ (Helmet|Chestplate|Leggings|Boots)$/, ''), value: fmtCoins(set.value), pieces: set.pieces.map(it => compactItem(it, { value })) }));
      return { error: 'Неизвестный раздел' };
    },
    compare_weapons() {
      const m = member();
      if (!m) return { error: 'Профиль не загружен' };
      return compareWeapons(m, { value, catalog: catalog() });
    },
    find_items({ query }) {
      const m = member();
      if (!m) return { error: 'Профиль не загружен' };
      const q = String(query || '').trim();
      const items = q ? ownedMatches(q) : allItems(m).sort((a, b) => value(b) - value(a));
      const sacks = Object.entries(m.inv?.sacks || {}).filter(([id, n]) => n > 0 && (!q || id.toLowerCase().includes(q.toLowerCase().replace(/\s+/g, '_'))))
        .map(([id, n]) => ({ id, name: deps.itemName?.(id) || id, count: n, value: fmtCoins((deps.priceOf?.(id) || 0) * n) }))
        .sort((a, b) => b.count - a.count).slice(0, 15);
      return { items: items.slice(0, 12).map(it => compactItem(it, { value })), found: items.length, sacks };
    },
    get_pets() {
      const m = member();
      if (!m) return { error: 'Профиль не загружен' };
      const top = deps.getAnalysis()?.gear?.topPets || [];
      const priceByKey = new Map(top.map(p => [`${p.type}:${p.tier}:${p.level}`, p.value]));
      return (m.pets || []).slice(0, 40).map(p => ({
        type: p.type, tier: p.tier, level: p.level, active: p.active || undefined, heldItem: p.heldItem || undefined, skin: p.skin || undefined,
        value: priceByKey.has(`${p.type}:${p.tier}:${p.level}`) ? fmtCoins(priceByKey.get(`${p.type}:${p.tier}:${p.level}`)) : undefined,
      }));
    },
    get_accessories() {
      const a = deps.getAnalysis()?.acc;
      if (!a) return { error: 'Анализ аксессуаров ещё не готов' };
      return {
        magicalPower: a.highestMp ?? a.calculatedMp, count: a.count,
        withoutRecomb: a.notRecombCount, recombPrice: fmtCoins(a.recombPrice), mpFromRecombAll: a.recombGain,
        owned: (a.list || []).slice(0, 60).map(x => [cleanName(x.name).clean, x.rarity, x.reforge, x.recomb ? 'recomb' : '', x.enrichment ? `enrich ${x.enrichment}` : '', x.active ? '' : 'не активен'].filter(Boolean).join(' · ')),
        cheapestNext: (a.steps || []).filter(s => s.gain > 0 && s.cost > 0 && !s.noLots && !s.locked).slice(0, 12).map(s => ({ name: s.name, rarity: s.rarity, recomb: s.kind === 'recomb' || undefined, mp: s.gain, price: fmtCoins(s.cost), perMp: fmtCoins(s.cost / s.gain), upgradeFrom: s.from })),
      };
    },
    get_money_methods() {
      const ms = deps.getAnalysis()?.methods || [];
      return ms.slice().sort((a, b) => (b.coinsPerHour || 0) - (a.coinsPerHour || 0)).slice(0, 10)
        .map(x => ({ title: x.title, available: x.available, perHour: x.coinsPerHour ? fmtCoins(x.coinsPerHour) : null, needs: x.reqText, note: short(x.desc, 200) }));
    },
  };
}
