// Профиль новичка (Skill Average ~8, Catacombs 0, денег ~140 тыс.) — для проверки, что план идёт поэтапно
const sk = (name, level, maxLevel, extra = {}) => ({ name, level, maxLevel, xpCurrent: 0, xpForNext: 10000, progress: 0, apiMissing: false, ...extra });
const cls = name => ({ name, level: 0, xpCurrent: 0, xpForNext: 50, progress: 0, maxLevel: 50, xp: 0 });
const sl = (name, ru, level = 0) => ({ name, ru, level, maxLevel: 9, xp: 0, xpForNext: 10, progress: 0, kills: { 1: level ? 3 : 0 }, attempts: { 1: level ? 3 : 0 } });

export function newbieMember() {
  return {
    uuid: 'newbie', profileName: 'Test', gameMode: 'normal', mode: { id: 'normal', label: 'Обычный', market: true }, coopMembers: 1,
    sbLevel: 12, purse: 162, bank: null, personalBank: 140_000, cookie: false,
    fairySouls: { collected: 7, exchanges: 1, unspent: 2 },
    skills: {
      farming: sk('Farming', 8, 50), mining: sk('Mining', 9, 60), combat: sk('Combat', 12, 60), foraging: sk('Foraging', 15, 50),
      fishing: sk('Fishing', 11, 50), enchanting: sk('Enchanting', 5, 60), alchemy: sk('Alchemy', 0, 50, { apiMissing: true }),
      carpentry: sk('Carpentry', 0, 50), runecrafting: sk('Runecrafting', 3, 25), taming: sk('Taming', 11, 50), social: sk('Social', 0, 25), hunting: sk('Hunting', 5, 50),
    },
    skillAverage: 8.4, farmingCap: 50, tamingCap: 50, tamingSacrificed: 0, tamingSacrificedTypes: [],
    slayers: { zombie: sl('Revenant Horror', 'Zombie', 2), spider: sl('Tarantula Broodfather', 'Spider'), wolf: sl('Sven Packmaster', 'Wolf'), enderman: sl('Voidgloom Seraph', 'Enderman'), blaze: sl('Inferno Demonlord', 'Blaze') },
    dungeons: { catacombs: { level: 0, xpCurrent: 0, xpForNext: 50, progress: 0, maxLevel: 50, xp: 0 }, selectedClass: null, classes: { healer: cls('Healer'), mage: cls('Mage'), berserk: cls('Berserk'), archer: cls('Archer'), tank: cls('Tank') }, classAverage: 0, floors: {}, masterFloors: {} },
    mining: { hotm: { level: 1, xpCurrent: 0, xpForNext: 3000, progress: 0, maxLevel: 10, xp: 0 }, powder: {}, nodes: {}, potm: 0, corpses: {} },
    hotfXp: 4600, hotfNodes: {},
    crimson: { faction: null, barbarianRep: 0, mageRep: 0, kuudra: {} },
    magicalPower: 43, selectedPower: null, tuning: {}, unlockedPowers: [],
    pets: [{ type: 'SQUID', tier: 'EPIC', exp: 66430, active: true, level: 31, maxLevel: 100 }],
    minions: ['COBBLESTONE_1', 'COBBLESTONE_2', 'COBBLESTONE_3', 'COBBLESTONE_4'],
    garden: { unlockedPlots: 0 }, rift: { enigmaSouls: 0, foundSouls: [] }, museum: { status: 'off' },
    inv: {},
  };
}
