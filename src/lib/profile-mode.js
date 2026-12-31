// Тип профиля SkyBlock (game_mode из API) и что в нём доступно.
// Ironman, Stranded и Bingo не могут пользоваться Bazaar, аукционом и обменом с игроками —
// советы «купи на аукционе» и флипы им не подходят, всё добывается и крафтится самому.
// darkAuction: Dark Auction открыт обычным и Ironman; у Stranded и Bingo его нет (вики: Ironman, Dark Auction, Stranded; Bingo — с 09.10.2024)
export const MODES = {
  normal: { label: 'Обычный', market: true, darkAuction: true },
  ironman: { label: 'Ironman', market: false, darkAuction: true, note: 'нет Bazaar, аукциона и обмена: всё добываешь и крафтишь сам, продаёшь только NPC' },
  island: { label: 'Stranded', market: false, darkAuction: false, note: 'ты на своём острове: нет Bazaar, аукциона и обмена, всё добываешь сам' },
  bingo: { label: 'Bingo', market: false, darkAuction: false, note: 'временный профиль Bingo: нет Bazaar, аукциона и обмена' },
};

/** @returns {{ id: string, label: string, market: boolean, darkAuction: boolean, note?: string }} */
export function profileMode(gameMode) {
  const id = MODES[gameMode] ? gameMode : 'normal';
  return { id, ...MODES[id] };
}

// Skills, у которых кап по умолчанию (base) ниже настоящего максимума, и как его поднять
// (вики Farming, Taming и Foraging — https://hypixelskyblock.minecraft.wiki/w/Foraging, «Increasing Level Cap»: 51–57 — семь
// отдельных открытий; справочник: feature-facts.json → taming_cap). Как поднят кап Foraging у игрока, профиль пока не читает
export const CAP_RAISE = {
  farming: { base: 50, max: 60, how: 'у NPC Anita (рядом с Jacob) за медали Jacob\'s Farming Contest' },
  taming: { base: 50, max: 60, how: 'у George в Pet Care за питомцев из его списка (каждый +1 к капу, всего 10)' },
  foraging: { base: 50, max: 57, how: 'вехами коллекций Fig Log 9, Mangrove Log 9 и Helix Log 9, двумя покупками у Agatha и двумя у Miria' },
};

// Платные ранги Hypixel из /player: что показать. На геймплей SkyBlock ранг почти не влияет
// (косметика, чат), а вот Booster Cookie влияет сильно — его учитываем отдельно.
export function rankOf(player) {
  if (!player) return null;
  if (player.rank && !['NORMAL', 'NONE'].includes(player.rank)) return { id: player.rank, label: { ADMIN: 'ADMIN', GAME_MASTER: 'GM', YOUTUBER: 'YOUTUBE', MODERATOR: 'MOD', HELPER: 'HELPER', STAFF: 'STAFF' }[player.rank] || player.rank };
  if (player.monthlyPackageRank === 'SUPERSTAR') return { id: 'MVP_PLUS_PLUS', label: 'MVP++' };
  const r = (player.newPackageRank && player.newPackageRank !== 'NONE' ? player.newPackageRank : null) || (player.packageRank && player.packageRank !== 'NONE' ? player.packageRank : null);
  const L = { VIP: 'VIP', VIP_PLUS: 'VIP+', MVP: 'MVP', MVP_PLUS: 'MVP+' };
  return r && L[r] ? { id: r, label: L[r] } : { id: 'NONE', label: 'без ранга' };
}
