// «Что затронуто» постом Hypixel: какие вещи и узлы справочника названы в посте, каких новых вещей в справочнике ещё нет
// и какие гайды стоит перечитать. Своих данных нет: имена — из справочника (cat.items, cat.nodes), гайды — список GUIDES.

const strip = s => String(s ?? '').replace(/§./g, '');
const norm = s => strip(s).toLowerCase().replace(/[’']/g, "'").replace(/'s\b/g, '').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
// слишком общие имена: совпадут с обычным текстом поста
const COMMON = new Set(['stone', 'wood', 'coal', 'iron', 'gold', 'diamond', 'stick', 'string', 'bone', 'arrow', 'bow', 'book', 'paper', 'feather',
  'water', 'lava', 'ice', 'snow', 'sand', 'glass', 'dirt', 'clay', 'map', 'egg', 'bread', 'apple', 'fish', 'potion', 'pet', 'pets', 'hub', 'skyblock',
  'level', 'tier', 'damage', 'health', 'defense', 'strength', 'speed', 'crit chance', 'crit damage', 'intelligence', 'magic find', 'ferocity', 'coins',
  'shard', 'shards', 'menu', 'bank', 'event', 'events', 'quest', 'quests', 'npc', 'npcs', 'island', 'islands', 'mayor', 'minion', 'minions', 'enchanted book',
  'bits', 'gems', 'gem', 'accessory', 'accessories', 'armor', 'sword', 'helmet', 'chestplate', 'leggings', 'boots', 'wand', 'staff', 'drill', 'pickaxe',
  'axe', 'hoe', 'rod', 'fishing rod', 'shovel', 'shears', 'compass', 'clock', 'cake', 'cookie', 'lantern', 'brain', 'emerald', 'redstone', 'lapis', 'quartz',
  'spawn', 'boss', 'bosses', 'light', 'crystal', 'golden', 'spirit', 'copper', 'golem', 'bedrock', 'ladder', 'rail', 'anvil', 'minecart', 'silverfish', 'wolf',
  'experience', 'chance', 'fortune', 'growth', 'protection', 'knockback', 'power', 'sharpness', 'luck', 'farming', 'mining', 'fishing', 'combat', 'foraging']);
// приставки строк журнала изменений: «Added», «Fixed», «Increased» — не часть имени
const VERBS = /^(?:added|adds|fixed|fixes|removed|increased|decreased|reduced|changed|buffed|nerfed|reworked|moved|renamed|updated|new|the|a|an)\s+/i;

/** Словарь имён справочника: норм. имя → { id, name }. Узлы с kind, вещи с item: */
export function nameIndex(cat) {
  const idx = new Map();
  const add = (name, id, label) => {
    const n = norm(name);
    // имена-заглушки вида COPPER_GOLEM и «/warp …» — не имена
    if (!n || n.length < 4 || COMMON.has(n) || /^\d/.test(n) || /[_/]|^[A-Z0-9 ]+$/.test(strip(name)) || idx.has(n)) return;
    idx.set(n, { id, name: label });
  };
  for (const [id, n] of Object.entries(cat?.nodes || {})) if (!id.startsWith('poi:')) add(n.title || n.name, id, strip(n.title || n.name));
  for (const [id, c] of Object.entries(cat?.items || {})) add(c.name, id, strip(c.name));
  return idx;
}

const guideKeys = g => {
  const keys = new Set();
  for (const m of String(g.title || '').matchAll(/[A-Z][A-Za-z']+(?: (?:of the |of |the )?[A-Z][A-Za-z']+)*/g)) keys.add(norm(m[0]).replace(/^the /, ''));
  return [...keys].filter(k => k.length >= 4);
};

/**
 * Что затронуто постом. post: { srcTitle, description, text }, cat — справочник, guides — [{ id, title }].
 * @returns {{ have: {id, name}[], missing: string[], guides: {href, title}[] }}
 */
export function touchedBy(post, cat, { guides = [], idx = nameIndex(cat), max = 60 } = {}) {
  const lines = `${post?.srcTitle || ''}\n${post?.description || ''}\n${post?.text || ''}`.split(/\n+/);
  const have = new Map(), missing = new Set();
  const textNorm = ` ${norm(lines.join(' '))} `;
  for (const line of lines) {
    // слова строки как есть: имя засчитываем, только если в посте оно с заглавной («Golemforge», а не «experience»)
    const raw = line.replace(/[^A-Za-z0-9' ]+/g, ' ').split(' ').filter(Boolean);
    const words = raw.map(w => norm(w));
    for (let i = 0; i < words.length; i++) {
      if (!/^[A-Z0-9]/.test(raw[i])) continue;
      // самое длинное имя справочника с этого слова (до 6 слов); «Golemheart Lanterns» → и без «s»
      for (let len = Math.min(6, words.length - i); len >= 1; len--) {
        const phrase = words.slice(i, i + len).join(' ');
        const hit = idx.get(phrase) || (phrase.endsWith('s') ? idx.get(phrase.slice(0, -1)) : null);
        if (hit) { if (!have.has(hit.id)) have.set(hit.id, hit); i += len - 1; break; }
      }
    }
    // новое в посте: «Added (the) Golemheart Lantern …» — имя с заглавных слов, которого нет в справочнике
    const m = /^\s*(?:[-*•]\s*)?(?:[Aa]dded|[Ii]ntroduced|New)\s+(?:a |an |the )?([A-Z][a-z][A-Za-z']*(?: [A-Z][a-z][A-Za-z']*){0,3})/.exec(line);
    if (m) {
      const name = m[1].trim();
      const n = norm(name), one = n.replace(/s$/, '');
      if (n.length >= 4 && !idx.has(n) && !idx.has(one) && !COMMON.has(n) && !COMMON.has(one) && n.includes(' ')) missing.add(name);
    }
  }
  // гайд затронут, если его тема (английское имя из заголовка) названа в посте хотя бы дважды
  const times = k => textNorm.split(` ${k} `).length - 1;
  const gs = guides.filter(g => guideKeys(g).some(k => times(k) >= 2)).map(g => ({ href: `guides/${g.id}`, title: g.title }));
  return { have: [...have.values()].slice(0, max), missing: [...missing].slice(0, max), guides: gs };
}
