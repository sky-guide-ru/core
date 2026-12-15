// Споры источников и показатели достоверности справочника — для страницы «Владельцу → Справочник».
// Спор: Hypixel и NEU по-разному пишут редкость или стат вещи (card.alt, catalog/card.js). Сборка оставляет Hypixel, владелец может
// взять NEU, вписать своё значение с обоснованием или отложить. Решения хранит api (data/catalog/disputes.json), здесь — чистые функции.
// Показатели: что подтверждено, что держится на одном источнике, где причина подобрана правилом, где настоящая дыра; у каждого — список вещей.
import { rarityKey } from './card.js';
import { fingerprint } from './watch.js';

// служебные записи NEU и Hypixel, у которых «способ получения» и статы не имеют смысла (мэры, боссы, валюты, ванильные блоки)
const SERVICE = /_MAYOR_MONSTER$|_BOSS$|^SKYBLOCK_(BIT|COPPER|GEM|PELT|KERNEL|NORTH_STAR|BINGO_POINT|CARNIVAL_POINT|FOSSIL_DUST|PEST|COIN)$|^(WATER|LAVA|STATIONARY_\w+|COMMAND\w*|MOB_SPAWNER|MONSTER_EGGS?)$/;
const COSMETIC = /SKIN|DYE_|PARTY_HAT|BALLOON_HAT|PERSONALITY/;
const GEAR = new Set(['armor', 'weapon', 'tool', 'equipment', 'accessory']);

/** Почему вещь не входит в счёт (null — входит): косметика, мебель, служебное */
export function notApplicable(c) {
  if (c.noSource === 'furniture') return 'мебель';
  if (c.noSource === 'admin') return 'служебное';
  if (c.kind === 'cosmetic' || c.noSource === 'cosmetic' || COSMETIC.test(c.id)) return 'косметика';
  if (SERVICE.test(c.id)) return 'служебная запись';
  return null;
}

/** Ключ спора: вещь, поле и оба значения — новое значение у любого источника открывает спор заново */
export const disputeKey = (id, field, hy, neu) => `${id}|${field}|${fingerprint([hy, neu])}`;

/**
 * Споры источников из собранного справочника.
 * @param {object} cat  справочник
 * @param {{ decisions?: object, hypixelStale?: boolean }} o  decisions — решения владельца по ключу; hypixelStale — данные Hypixel
 *   старше последнего патча (api знает по постам Hypixel): тогда спор не решается в пользу Hypixel по умолчанию
 * @returns {Dispute[]} Dispute = { key, id, name, field, stat?, hypixel, neu, now, nowFrom, decision, stale, wiki, impact }
 */
export function listDisputes(cat, { decisions = {}, hypixelStale = false } = {}) {
  const out = [];
  const use = usage(cat);
  for (const c of Object.values(cat?.items || {})) {
    if (!c.alt) continue;
    const base = { id: c.id, name: c.name || c.id, wiki: c.wiki || null, stage: c.labels?.stage?.from || null, impact: use.get(c.id) || EMPTY };
    if (c.alt.rarity) {
      // значение Hypixel — из карточки, а после решения владельца — из alt (там оно сохранено)
      const hy = c.alt.rarity.hypixel ?? c.rarity, neu = c.alt.rarity.neu;
      const key = disputeKey(c.id, 'rarity', hy, neu);
      out.push({ ...base, key, field: 'rarity', hypixel: hy, neu, now: c.rarity, nowFrom: c.from?.rarity || 'hypixel', decision: decisions[key] || null, stale: hypixelStale });
    }
    for (const [stat, neu] of Object.entries(c.alt.stats?.neu || {})) {
      const hy = c.alt.stats.hypixel?.[stat] ?? c.stats?.[stat];
      const key = disputeKey(c.id, `stats.${stat}`, hy, neu);
      out.push({ ...base, key, field: 'stats', stat, hypixel: hy, neu, now: c.stats?.[stat] ?? null, nowFrom: c.from?.stats || 'hypixel', decision: decisions[key] || null, stale: hypixelStale });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

const EMPTY = Object.freeze({ recipes: 0, usedIn: 0, unlocks: 0, obtain: 0 });
// Что в справочнике держится на вещи: сколько рецептов её делают, в скольких она ингредиент, что открывает, сколько мест её дают (дроп, лут, NPC, улов)
const OBTAIN = new Set(['drops', 'loot', 'sells', 'catches', 'rewards', 'gathers']);
function usage(cat) {
  const m = new Map();
  const get = id => { let u = m.get(id); if (!u) m.set(id, (u = { recipes: 0, usedIn: 0, unlocks: 0, obtain: 0 })); return u; };
  for (const e of cat?.edges || []) {
    const from = String(e.from).replace(/^item:/, ''), to = String(e.to).replace(/^item:/, '');
    if (e.type === 'ingredient_of') { get(from).usedIn++; get(to).recipes++; } else if (e.type === 'unlocks') get(from).unlocks++;
    else if (OBTAIN.has(e.type)) get(to).obtain++;
  }
  return m;
}

/**
 * Применить решения владельца по спорам: neu — взять значение NEU, own — своё значение (с причиной), hypixel и defer — оставить как есть.
 * Меняет cat на месте. Решение привязано к ключу спора: если источник сменил значение, ключ другой и спор открывается снова.
 * Значение Hypixel сохраняется в card.alt, чтобы спор оставался виден и решение можно было отменить.
 * @param {object} decisions  { [key]: { act: 'hypixel'|'neu'|'own'|'defer', value?, reason?, source?, at? } }
 * @returns {{ applied: number, own: number }}
 */
export function applyDisputeDecisions(cat, decisions = {}) {
  let applied = 0, own = 0;
  // Повторный вызов с другими решениями тоже верен: значение Hypixel берётся из alt (там оно лежит после прошлого решения),
  // «оставить Hypixel» и «отложить» возвращают его на место
  for (const c of Object.values(cat?.items || {})) {
    if (!c.alt) continue;
    if (c.alt.rarity) {
      const hy = c.alt.rarity.hypixel ?? c.rarity, key = disputeKey(c.id, 'rarity', hy, c.alt.rarity.neu), d = decisions[key];
      const v = d?.act === 'neu' ? c.alt.rarity.neu : d?.act === 'own' ? String(d.value).trim().toUpperCase().replace(/\s+/g, '_') : undefined;
      const { hypixel: _h, ...rest } = c.alt.rarity;
      if (v != null) {
        c.alt.rarity = { ...rest, hypixel: hy };
        c.rarity = v; c.from = { ...c.from, rarity: d.act === 'own' ? 'owner' : 'neu' };
        c.decided = { ...c.decided, rarity: d.act === 'own' ? 'owner' : 'neu' };
        if (d.act === 'own') { c.why = { ...c.why, rarity: d.reason || '' }; own++; }
        applied++;
      } else if (c.alt.rarity.hypixel != null) {
        c.rarity = hy; c.alt.rarity = rest; c.from = { ...c.from, rarity: 'hypixel' };
        drop(c, 'rarity');
      }
    }
    for (const [stat, neu] of Object.entries(c.alt.stats?.neu || {})) {
      const was = c.alt.stats.hypixel?.[stat];
      const hy = was ?? c.stats?.[stat], key = disputeKey(c.id, `stats.${stat}`, hy, neu), d = decisions[key];
      const v = d?.act === 'neu' ? neu : d?.act === 'own' ? Number(String(d.value).trim().replace(',', '.')) : undefined;
      if (v != null && !Number.isNaN(v)) {
        c.alt.stats.hypixel = { ...c.alt.stats.hypixel, [stat]: hy };
        c.stats = { ...c.stats, [stat]: v };
        // from.stats — откуда статы в целом; чьё значение у этого стата — в card.decided
        c.decided = { ...c.decided, [`stats.${stat}`]: d.act === 'own' ? 'owner' : 'neu' };
        if (d.act === 'own') { c.why = { ...c.why, [`stats.${stat}`]: d.reason || '' }; own++; }
        applied++;
      } else if (was != null) {
        c.stats = { ...c.stats, [stat]: was };
        const { [stat]: _x, ...h } = c.alt.stats.hypixel;
        c.alt.stats.hypixel = h;
        if (!Object.keys(h).length) delete c.alt.stats.hypixel;
        drop(c, `stats.${stat}`);
      }
    }
  }
  return { applied, own };
}
// снять отметку решения с поля карточки
function drop(c, k) {
  if (c.decided) { delete c.decided[k]; if (!Object.keys(c.decided).length) delete c.decided; }
  if (c.why?.[k] != null) delete c.why[k];
}

const RARITY_WORDS = new Set(['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'DIVINE', 'SPECIAL', 'VERY_SPECIAL', 'ULTIMATE', 'ADMIN']);
/** Проверка решения перед сохранением: своё значение — только с обоснованием, редкость — из словаря, стат — число */
export function validateDecision(dispute, d) {
  const acts = ['hypixel', 'neu', 'own', 'defer'];
  if (!d || !acts.includes(d.act)) return `решение — одно из: ${acts.join(', ')}`;
  if (d.act !== 'own') return null;
  if (!String(d.reason || '').trim()) return 'своё значение — только с обоснованием';
  if (dispute.field === 'rarity') return RARITY_WORDS.has(rarityKey(d.value)) ? null : `редкость — одна из: ${[...RARITY_WORDS].join(', ')}`;
  const v = String(d.value ?? '').trim().replace(',', '.');
  return v !== '' && Number.isFinite(Number(v)) ? null : 'стат — числом';
}
export const normRarity = rarityKey;

/**
 * Показатели достоверности. Каждый показатель — то, что он считает, и сколько из скольких; списки вещей — healthItems(cat, key).
 * Разделены: подтверждённые пробелы (нет ни способа, ни причины), неподтверждённые классификации (причина или этап подобраны правилом)
 * и неприменимые вещи (косметика, мебель, служебное — в счёт не идут).
 */
export const HEALTH = [
  { key: 'rarity_hypixel', label: 'Редкость из данных Hypixel', hint: 'у остальных редкость только из NEU, никто не сверял', group: 'source' },
  { key: 'stats_hypixel', label: 'Статы снаряжения из Hypixel', hint: 'статы брони, оружия, инструментов, Equipment и аксессуаров; остальное — только NEU', group: 'source' },
  { key: 'neu_only', label: 'Вещи только из NEU', hint: 'Hypixel о них не знает: все поля держатся на одном источнике', group: 'source' },
  { key: 'disputes', label: 'Вещи со спором Hypixel и NEU', hint: 'у вещи редкость или статы у источников разные; споров по полям — во вкладке «Решения»', group: 'source' },
  { key: 'holes', label: 'Подтверждённые пробелы', hint: 'нет ни способа получения, ни причины, почему его нет', group: 'gap' },
  { key: 'reason_rule', label: 'Причина подобрана правилом', hint: '«нет способа получения» поставлено по признакам вещи и не проверено', group: 'guess' },
  { key: 'reason_fact', label: 'Причина сверена с вики', hint: 'вещь вне игры или из разового события — подтверждено', group: 'fact' },
  { key: 'stage_rarity', label: 'Этап по редкости', hint: 'этап угадан только по редкости, пути добычи нет', group: 'guess' },
  { key: 'not_applicable', label: 'Неприменимые', hint: 'косметика, мебель, служебные записи — в счёт выше не входят', group: 'na' },
];
const TESTS = {
  rarity_hypixel: [c => !!c.rarity, c => c.from?.rarity === 'hypixel'],
  stats_hypixel: [c => GEAR.has(c.kind) && c.stats && Object.keys(c.stats).length > 0, c => /^hypixel/.test(c.from?.stats || '')],
  neu_only: [() => true, c => !c.in?.includes('hypixel')],
  disputes: [() => true, c => !!c.alt],
  holes: [() => true, c => !c.sources?.length && !c.noSource],
  reason_rule: [c => !!c.noSource, c => c.why?.noSource !== 'fact'],
  reason_fact: [c => !!c.noSource, c => c.why?.noSource === 'fact'],
  stage_rarity: [c => !!c.labels?.stage, c => c.labels?.prov?.stage === 'rarity'],
};

/** Показатели: [{ key, label, hint, group, n, of }] */
export function healthReport(cat) {
  const items = Object.values(cat?.items || {});
  const app = items.filter(c => !notApplicable(c));
  const out = HEALTH.map(h => {
    if (h.key === 'not_applicable') return { ...h, n: items.length - app.length, of: items.length };
    const [base, hit] = TESTS[h.key];
    const pool = app.filter(base);
    return { ...h, n: pool.filter(hit).length, of: pool.length };
  });
  return { total: items.length, applicable: app.length, metrics: out };
}

/** Вещи показателя (для перехода с плитки): [{ id, name, detail }], detail — коротко, что не так */
export function healthItems(cat, key, { limit = 500 } = {}) {
  const items = Object.values(cat?.items || {});
  let list;
  if (key === 'not_applicable') list = items.filter(c => notApplicable(c)).map(c => ({ c, detail: notApplicable(c) }));
  else {
    const t = Object.hasOwn(TESTS, key) ? TESTS[key] : null;
    if (!t) return null;
    const [base, hit] = t;
    list = items.filter(c => !notApplicable(c) && base(c) && hit(c)).map(c => ({ c, detail: detailOf(key, c) }));
  }
  return { count: list.length, items: list.slice(0, limit).map(({ c, detail }) => ({ id: c.id, name: c.name || c.id, detail })) };
}
function detailOf(key, c) {
  if (key === 'reason_rule' || key === 'reason_fact') return c.noSource;
  if (key === 'disputes') return Object.keys(c.alt).map(f => (f === 'stats' ? Object.keys(c.alt.stats.neu || {}).join(', ') : f)).join(', ');
  if (key === 'stage_rarity') return `${c.rarity || ''} → ${c.labels.stage.from}`;
  if (key === 'rarity_hypixel' || key === 'neu_only') return c.rarity || '';
  return c.kind || '';
}

/** Поиск вещи по id и названию (без регистра): точное совпадение id — первым */
export function findItems(cat, q, { limit = 30, extraIds = [] } = {}) {
  const s = String(q || '').trim().toLowerCase();
  if (s.length < 2) return [];
  const hits = [];
  // extraIds — найденное другим поиском (русские названия, транслит из items-ru): идут после точных совпадений
  const extra = new Set(extraIds);
  for (const c of Object.values(cat?.items || {})) {
    const id = c.id.toLowerCase(), name = String(c.name || '').toLowerCase();
    const score = id === s ? 0 : name === s ? 1 : id.startsWith(s) || name.startsWith(s) ? 2 : extra.has(c.id) ? 2.5 : id.includes(s) || name.includes(s) ? 3 : -1;
    if (score >= 0) hits.push([score, c]);
  }
  hits.sort((a, b) => a[0] - b[0] || String(a[1].name).localeCompare(String(b[1].name)));
  return hits.slice(0, limit).map(([, c]) => ({
    id: c.id, name: c.name || c.id, rarity: c.rarity || null, kind: c.kind || null, in: c.in || [], from: c.from || {},
    noSource: c.noSource || null, why: c.why || null, alt: c.alt || null, sources: c.sources?.length || 0, wiki: c.wiki || null,
    stage: c.labels?.stage?.from || null, na: notApplicable(c),
  }));
}

