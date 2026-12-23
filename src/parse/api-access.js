// Что из профиля Hypixel отдаёт сайту: переключатели SkyBlock Menu → Settings → API Settings (пять штук)
// и Banking API в Island Settings. Меню и названия — вики https://hypixelskyblock.minecraft.wiki/w/Settings#API_Settings
//
// Hypixel не говорит прямо, что переключатель выключен: данных раздела просто нет. У нового профиля их тоже нет,
// поэтому «нет данных» считаем выключенным, только если игрок уже наиграл (SkyBlock Level от PLAYED_LEVEL):
// к этому уровню у любого есть опыт скиллов и сбор коллекций. Иначе — 'unknown' («пока пусто или выключено»).

/** Пять переключателей API Settings по порядку меню. */
export const API_SWITCHES = [
  { key: 'skills', name: 'Skills', icon: 'diamond_sword' },
  { key: 'collections', name: 'Collections', icon: 'painting' },
  { key: 'inventory', name: 'Inventory', icon: 'chest' },
  { key: 'vault', name: 'Personal Bank Vault', icon: 'ender_chest' },
  { key: 'museum', name: 'Museum', icon: 'gold_block' },
];

export const PLAYED_LEVEL = 5;

const hasKeys = o => !!o && typeof o === 'object' && Object.keys(o).length > 0;

/**
 * @param {{ m: object, profile: object, inv: { apiDisabled: boolean }, museum: { status: string } | null, sbLevel: number }} p
 *   m — сырой участник профиля Hypixel, profile — сырой профиль, inv и museum — уже разобранные.
 * @returns {{ skills: S, collections: S, inventory: S, vault: S, museum: S, banking: S }} где S = 'on' | 'off' | 'unknown'
 */
export function apiAccess({ m = {}, profile = {}, inv, museum, sbLevel = 0 }) {
  const played = sbLevel >= PLAYED_LEVEL;
  const seen = ok => (ok ? 'on' : played ? 'off' : 'unknown');
  const xp = m.player_data?.experience;
  return {
    skills: seen(hasKeys(xp) && Object.keys(xp).some(k => k.startsWith('SKILL_'))),
    collections: seen(hasKeys(m.collection)),
    // Inventory выключен — Hypixel присылает inventory только с Sack of Sacks (parse/profile.js inventories)
    inventory: inv?.apiDisabled ? 'off' : 'on',
    vault: m.inventory?.personal_vault_contents ? 'on' : inv?.apiDisabled ? 'unknown' : seen(false),
    // Музей приходит отдельным запросом: нет ответа — не знаем; пустой ответ бывает и у тех, кто музей ещё не открывал
    museum: museum?.status === 'ok' ? 'on' : 'unknown',
    // Banking API — в Island Settings, по вики выключен по умолчанию; в коопе общий
    banking: profile.banking ? 'on' : 'off',
  };
}

/** Какие из пяти переключателей точно выключены (по порядку меню). */
export const apiOff = access => (access ? API_SWITCHES.filter(s => access[s.key] === 'off') : []);
