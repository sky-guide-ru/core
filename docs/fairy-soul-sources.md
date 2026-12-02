# Fairy Soul sources — checked 2026-12-02

The NEU coordinate snapshot contains 271 points, including Dungeon Hub's 7.
The current community Wiki lists 289 overall: the other 18 have stable semantic mark IDs and instructions. Their collection is
never inferred from a partial aggregate count, and no artificial coordinates are used. No coordinate IDs,
route numbers or stored marks change, and no migration is needed.

| Source | Count | Evidence |
| --- | ---: | --- |
| Water treasure fishing | 3 | [Fairy Souls](https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls#Fishing): 2nd, 9th, 24th treasure catches |
| Fairy Grotto water fishing | 2 | [Fairy Grotto](https://hypixelskyblock.minecraft.wiki/w/Fairy_Grotto): 0.5%, scoreboard area required |
| Catacombs rooms | 8 | [Dungeon list](https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls/List/Dungeons): old Crypt entry is removed; distinct from Dungeon Hub |
| Garden visitors | 2 | [Fairy Souls](https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls#Garden): first completed offers of Tia and Bruuh |
| Placeable soul | 1 | [Placeable Fairy Soul](https://hypixelskyblock.minecraft.wiki/w/Placeable_Fairy_Soul): own or visited Private Island |
| Fairy Mineshaft | 1 | [Glacite Mineshafts](https://hypixelskyblock.minecraft.wiki/w/Glacite_Mineshafts): near Vanguard Corpse in Fairy variant |
| Rift Fairylosopher | 1 | [Rift list](https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls/List/Rift_Dimension): regular Fairy Soul, separate from Enigma |

Tia rewards: [current Wiki revision 885934](https://hypixelskyblock.minecraft.wiki/w/Fairy_Souls?oldid=885934)
records 10 SkyBlock XP per 5 souls, with Backpack slots at milestones. Permanent
combat stat rewards were removed in 2022.

## Limits / not_verified

The official Wiki redirects to its closure announcement; the maintained community
Wiki is the accessible source. No live in-game collection or fishing probability
experiment was performed. Exact room availability by floor was not established;
no floor-specific promise is made. The dungeon list still has an old duplicate-ID
note on Mossy. The eight current room entries receive website checklist IDs,
not claimed Hypixel-internal soul IDs; live collection remains unverified.
The overall Hypixel count does not establish which miscellaneous sources are done.

## Manual mark compatibility

All 271 coordinate IDs and route numbers are unchanged. The 18 additional IDs use
an `extra:source:soul` namespace, frozen by regression tests. They are values within
the existing `sb-fairy-marks` per-profile preference map, encoded and synced by the
existing account codec. No database shape, account permissions, migration, or
storage key changes are needed. The legacy coordinate-only collectibles endpoint
is unchanged; current UI writes use the existing profile preference synchronization.
Two Fairy Grotto marks record acquisition order, not separate coordinate locations.
Only the confirmed overall maximum can auto-confirm every soul; partial aggregate
counts never assign source marks. Marked totals include both islands and extras.

Each additional source has its own button and progress bar in the island grid.
Selecting it opens only its individual souls and instructions.
