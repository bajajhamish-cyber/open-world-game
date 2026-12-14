// ============================================================================
// SHARED FISH TABLE (v50). The copy in site/js/shared and the copy in
// server/src/shared MUST stay identical. The server rolls every catch; the
// client only uses this to show names, emoji and rarity colours.
// ============================================================================

// Rarity tiers, rarest last. `weight` is the base chance on a Common boat.
export const FISH_TIERS = Object.freeze([
  { id: "common",    name: "Common",    weight: 55,  color: "#c9d2dc" },
  { id: "uncommon",  name: "Uncommon",  weight: 25,  color: "#7ee08a" },
  { id: "rare",      name: "Rare",      weight: 12,  color: "#5fb4ff" },
  { id: "epic",      name: "Epic",      weight: 5.5, color: "#c084fc" },
  { id: "legendary", name: "Legendary", weight: 2,   color: "#ffb547" },
  { id: "mythical",  name: "Mythical",  weight: 0.5, color: "#ff6bd5" },
]);

// 200 fish: 60 Common, 50 Uncommon, 40 Rare, 28 Epic, 15 Legendary, 7 Mythical. Legendary and Mythical live in deep water only.
// zone: "shallow" = near the island only, "deep" = deep water only, "any" = both.
// pts / xp = base reward (each catch varies ±20%, then the boat's catch multiplier applies).
export const FISH = Object.freeze([
  { id: "sardine",             name: "Sardine",               emoji: "🐟", tier: 0, zone: "shallow", pts: 15,    xp: 25 },
  { id: "anchovy",             name: "Anchovy",               emoji: "🐟", tier: 0, zone: "shallow", pts: 18,    xp: 30 },
  { id: "mackerel",            name: "Mackerel",              emoji: "🐟", tier: 0, zone: "any",     pts: 24,    xp: 40 },
  { id: "herring",             name: "Herring",               emoji: "🐟", tier: 0, zone: "any",     pts: 28,    xp: 45 },
  { id: "bream",               name: "Bream",                 emoji: "🐠", tier: 0, zone: "shallow", pts: 34,    xp: 55 },
  { id: "snapper",             name: "Snapper",               emoji: "🐠", tier: 1, zone: "shallow", pts: 45,    xp: 75 },
  { id: "flathead",            name: "Flathead",              emoji: "🐟", tier: 1, zone: "shallow", pts: 55,    xp: 90 },
  { id: "crab",                name: "Mud Crab",              emoji: "🦀", tier: 1, zone: "any",     pts: 62,    xp: 100 },
  { id: "squid",               name: "Squid",                 emoji: "🦑", tier: 1, zone: "deep",    pts: 70,    xp: 115 },
  { id: "lobster",             name: "Rock Lobster",          emoji: "🦞", tier: 1, zone: "any",     pts: 80,    xp: 130 },
  { id: "tuna",                name: "Bluefin Tuna",          emoji: "🐟", tier: 2, zone: "deep",    pts: 110,   xp: 180 },
  { id: "puffer",              name: "Pufferfish",            emoji: "🐡", tier: 2, zone: "any",     pts: 125,   xp: 210 },
  { id: "octopus",             name: "Octopus",               emoji: "🐙", tier: 2, zone: "deep",    pts: 145,   xp: 240 },
  { id: "swordfish",           name: "Swordfish",             emoji: "🐟", tier: 2, zone: "deep",    pts: 165,   xp: 275 },
  { id: "hammerhead",          name: "Hammerhead",            emoji: "🦈", tier: 3, zone: "deep",    pts: 260,   xp: 430 },
  { id: "marlin",              name: "Blue Marlin",           emoji: "🐟", tier: 3, zone: "deep",    pts: 320,   xp: 520 },
  { id: "koi",                 name: "Napoleon Wrasse",       emoji: "🐠", tier: 3, zone: "any",     pts: 380,   xp: 620 },
  { id: "giantsquid",          name: "Giant Squid",           emoji: "🦑", tier: 4, zone: "deep",    pts: 750,   xp: 1200 },
  { id: "crystalray",          name: "Giant Manta",           emoji: "🐟", tier: 4, zone: "deep",    pts: 950,   xp: 1500 },
  { id: "glitchfin",           name: "Coelacanth",            emoji: "🐟", tier: 5, zone: "deep",    pts: 2400,  xp: 4000 },
  // v50: 180 more, appended so the first 20 keep their numbers (saved holds point at fish by index).
  { id: "garfish",             name: "Garfish",               emoji: "🐟", tier: 0, zone: "shallow", pts: 12,    xp: 20 },
  { id: "seamullet",           name: "Sea Mullet",            emoji: "🐟", tier: 0, zone: "shallow", pts: 13,    xp: 20 },
  { id: "sandwhiting",         name: "Sand Whiting",          emoji: "🐟", tier: 0, zone: "shallow", pts: 13,    xp: 20 },
  { id: "pilchard",            name: "Pilchard",              emoji: "🐟", tier: 0, zone: "shallow", pts: 14,    xp: 25 },
  { id: "silverbiddy",         name: "Silver Biddy",          emoji: "🐟", tier: 0, zone: "shallow", pts: 14,    xp: 25 },
  { id: "tailor",              name: "Tailor",                emoji: "🐟", tier: 0, zone: "any",     pts: 15,    xp: 25 },
  { id: "luderick",            name: "Luderick",              emoji: "🐟", tier: 0, zone: "shallow", pts: 15,    xp: 25 },
  { id: "tarwhine",            name: "Tarwhine",              emoji: "🐟", tier: 0, zone: "shallow", pts: 16,    xp: 25 },
  { id: "sweep",               name: "Sweep",                 emoji: "🐟", tier: 0, zone: "shallow", pts: 16,    xp: 25 },
  { id: "leatherjacket",       name: "Leatherjacket",         emoji: "🐟", tier: 0, zone: "shallow", pts: 17,    xp: 30 },
  { id: "flounder",            name: "Flounder",              emoji: "🐟", tier: 0, zone: "shallow", pts: 17,    xp: 30 },
  { id: "sole",                name: "Sole",                  emoji: "🐟", tier: 0, zone: "shallow", pts: 18,    xp: 30 },
  { id: "toadfish",            name: "Toadfish",              emoji: "🐡", tier: 0, zone: "shallow", pts: 18,    xp: 30 },
  { id: "goby",                name: "Goby",                  emoji: "🐟", tier: 0, zone: "shallow", pts: 19,    xp: 30 },
  { id: "blenny",              name: "Blenny",                emoji: "🐟", tier: 0, zone: "shallow", pts: 19,    xp: 30 },
  { id: "hardyhead",           name: "Hardyhead",             emoji: "🐟", tier: 0, zone: "shallow", pts: 20,    xp: 35 },
  { id: "sprat",               name: "Sprat",                 emoji: "🐟", tier: 0, zone: "any",     pts: 20,    xp: 35 },
  { id: "smelt",               name: "Smelt",                 emoji: "🐟", tier: 0, zone: "shallow", pts: 21,    xp: 35 },
  { id: "oldwife",             name: "Old Wife",              emoji: "🐠", tier: 0, zone: "shallow", pts: 21,    xp: 35 },
  { id: "silvertrevally",      name: "Silver Trevally",       emoji: "🐟", tier: 0, zone: "any",     pts: 22,    xp: 35 },
  { id: "dart",                name: "Dart",                  emoji: "🐟", tier: 0, zone: "shallow", pts: 22,    xp: 35 },
  { id: "yellowtailscad",      name: "Yellowtail Scad",       emoji: "🐟", tier: 0, zone: "any",     pts: 23,    xp: 40 },
  { id: "slimymackerel",       name: "Slimy Mackerel",        emoji: "🐟", tier: 0, zone: "any",     pts: 23,    xp: 40 },
  { id: "jackmackerel",        name: "Jack Mackerel",         emoji: "🐟", tier: 0, zone: "any",     pts: 24,    xp: 40 },
  { id: "wrasse",              name: "Wrasse",                emoji: "🐠", tier: 0, zone: "shallow", pts: 24,    xp: 40 },
  { id: "damselfish",          name: "Damselfish",            emoji: "🐠", tier: 0, zone: "shallow", pts: 25,    xp: 40 },
  { id: "sergeantmajor",       name: "Sergeant Major",        emoji: "🐠", tier: 0, zone: "shallow", pts: 25,    xp: 40 },
  { id: "mado",                name: "Mado",                  emoji: "🐠", tier: 0, zone: "shallow", pts: 26,    xp: 45 },
  { id: "redgurnard",          name: "Red Gurnard",           emoji: "🐟", tier: 0, zone: "any",     pts: 27,    xp: 45 },
  { id: "redmullet",           name: "Red Mullet",            emoji: "🐟", tier: 0, zone: "shallow", pts: 27,    xp: 45 },
  { id: "goatfish",            name: "Goatfish",              emoji: "🐠", tier: 0, zone: "shallow", pts: 28,    xp: 45 },
  { id: "halfbeak",            name: "Halfbeak",              emoji: "🐟", tier: 0, zone: "shallow", pts: 28,    xp: 45 },
  { id: "ponyfish",            name: "Ponyfish",              emoji: "🐟", tier: 0, zone: "shallow", pts: 29,    xp: 50 },
  { id: "grunter",             name: "Grunter",               emoji: "🐟", tier: 0, zone: "shallow", pts: 29,    xp: 50 },
  { id: "bullseye",            name: "Bullseye",              emoji: "🐠", tier: 0, zone: "shallow", pts: 30,    xp: 50 },
  { id: "cardinalfish",        name: "Cardinalfish",          emoji: "🐠", tier: 0, zone: "shallow", pts: 30,    xp: 50 },
  { id: "rabbitfish",          name: "Rabbitfish",            emoji: "🐟", tier: 0, zone: "shallow", pts: 31,    xp: 50 },
  { id: "scat",                name: "Scat",                  emoji: "🐠", tier: 0, zone: "shallow", pts: 31,    xp: 50 },
  { id: "mudskipper",          name: "Mudskipper",            emoji: "🐟", tier: 0, zone: "shallow", pts: 32,    xp: 55 },
  { id: "butterfish",          name: "Butterfish",            emoji: "🐟", tier: 0, zone: "shallow", pts: 32,    xp: 55 },
  { id: "lanternfish",         name: "Lanternfish",           emoji: "🐟", tier: 0, zone: "deep",    pts: 33,    xp: 55 },
  { id: "hatchetfish",         name: "Hatchetfish",           emoji: "🐟", tier: 0, zone: "deep",    pts: 33,    xp: 55 },
  { id: "pollock",             name: "Pollock",               emoji: "🐟", tier: 0, zone: "deep",    pts: 34,    xp: 55 },
  { id: "bluewhiting",         name: "Blue Whiting",          emoji: "🐟", tier: 0, zone: "deep",    pts: 34,    xp: 55 },
  { id: "oceanperch",          name: "Ocean Perch",           emoji: "🐟", tier: 0, zone: "deep",    pts: 35,    xp: 60 },
  { id: "silverwarehou",       name: "Silver Warehou",        emoji: "🐟", tier: 0, zone: "deep",    pts: 35,    xp: 60 },
  { id: "frostfish",           name: "Frostfish",             emoji: "🐟", tier: 0, zone: "deep",    pts: 36,    xp: 60 },
  { id: "bristlemouth",        name: "Bristlemouth",          emoji: "🐟", tier: 0, zone: "deep",    pts: 36,    xp: 60 },
  { id: "rockcod",             name: "Rock Cod",              emoji: "🐟", tier: 0, zone: "any",     pts: 37,    xp: 60 },
  { id: "seapike",             name: "Sea Pike",              emoji: "🐟", tier: 0, zone: "any",     pts: 37,    xp: 60 },
  { id: "saury",               name: "Saury",                 emoji: "🐟", tier: 0, zone: "any",     pts: 38,    xp: 65 },
  { id: "silverside",          name: "Silverside",            emoji: "🐟", tier: 0, zone: "shallow", pts: 38,    xp: 65 },
  { id: "sandperch",           name: "Sandperch",             emoji: "🐟", tier: 0, zone: "shallow", pts: 39,    xp: 65 },
  { id: "stripey",             name: "Stripey",               emoji: "🐠", tier: 0, zone: "shallow", pts: 39,    xp: 65 },
  { id: "prawn",               name: "Prawn",                 emoji: "🦐", tier: 0, zone: "any",     pts: 40,    xp: 65 },
  { id: "australiansalmon",    name: "Australian Salmon",     emoji: "🐟", tier: 1, zone: "any",     pts: 45,    xp: 75 },
  { id: "yellowtailkingfish",  name: "Yellowtail Kingfish",   emoji: "🐟", tier: 1, zone: "any",     pts: 46,    xp: 75 },
  { id: "mulloway",            name: "Mulloway",              emoji: "🐟", tier: 1, zone: "any",     pts: 47,    xp: 80 },
  { id: "blueswimmercrab",     name: "Blue Swimmer Crab",     emoji: "🦀", tier: 1, zone: "shallow", pts: 49,    xp: 80 },
  { id: "spannercrab",         name: "Spanner Crab",          emoji: "🦀", tier: 1, zone: "any",     pts: 50,    xp: 80 },
  { id: "moretonbaybug",       name: "Moreton Bay Bug",       emoji: "🦞", tier: 1, zone: "shallow", pts: 51,    xp: 85 },
  { id: "balmainbug",          name: "Balmain Bug",           emoji: "🦞", tier: 1, zone: "any",     pts: 52,    xp: 85 },
  { id: "cuttlefish",          name: "Cuttlefish",            emoji: "🦑", tier: 1, zone: "shallow", pts: 53,    xp: 85 },
  { id: "arrowsquid",          name: "Arrow Squid",           emoji: "🦑", tier: 1, zone: "deep",    pts: 55,    xp: 90 },
  { id: "tigerprawn",          name: "Tiger Prawn",           emoji: "🦐", tier: 1, zone: "shallow", pts: 56,    xp: 90 },
  { id: "bonito",              name: "Bonito",                emoji: "🐟", tier: 1, zone: "any",     pts: 57,    xp: 95 },
  { id: "morwong",             name: "Morwong",               emoji: "🐟", tier: 1, zone: "any",     pts: 58,    xp: 95 },
  { id: "latchet",             name: "Latchet",               emoji: "🐟", tier: 1, zone: "deep",    pts: 59,    xp: 95 },
  { id: "johndory",            name: "John Dory",             emoji: "🐟", tier: 1, zone: "any",     pts: 61,    xp: 100 },
  { id: "silverdory",          name: "Silver Dory",           emoji: "🐟", tier: 1, zone: "deep",    pts: 62,    xp: 100 },
  { id: "bluegrenadier",       name: "Blue Grenadier",        emoji: "🐟", tier: 1, zone: "deep",    pts: 63,    xp: 105 },
  { id: "hake",                name: "Hake",                  emoji: "🐟", tier: 1, zone: "deep",    pts: 64,    xp: 105 },
  { id: "ling",                name: "Ling",                  emoji: "🐟", tier: 1, zone: "deep",    pts: 65,    xp: 105 },
  { id: "gemfish",             name: "Gemfish",               emoji: "🐟", tier: 1, zone: "deep",    pts: 67,    xp: 110 },
  { id: "bluewarehou",         name: "Blue Warehou",          emoji: "🐟", tier: 1, zone: "deep",    pts: 68,    xp: 110 },
  { id: "goldentrevally",      name: "Golden Trevally",       emoji: "🐟", tier: 1, zone: "shallow", pts: 69,    xp: 115 },
  { id: "queenfish",           name: "Queenfish",             emoji: "🐟", tier: 1, zone: "shallow", pts: 70,    xp: 115 },
  { id: "grassemperor",        name: "Grass Emperor",         emoji: "🐠", tier: 1, zone: "shallow", pts: 72,    xp: 120 },
  { id: "spangledemperor",     name: "Spangled Emperor",      emoji: "🐠", tier: 1, zone: "shallow", pts: 73,    xp: 120 },
  { id: "sweetlip",            name: "Sweetlip",              emoji: "🐠", tier: 1, zone: "shallow", pts: 74,    xp: 120 },
  { id: "parrotfish",          name: "Parrotfish",            emoji: "🐠", tier: 1, zone: "shallow", pts: 75,    xp: 125 },
  { id: "pearlperch",          name: "Pearl Perch",           emoji: "🐟", tier: 1, zone: "any",     pts: 76,    xp: 125 },
  { id: "teraglin",            name: "Teraglin",              emoji: "🐟", tier: 1, zone: "any",     pts: 78,    xp: 130 },
  { id: "rockblackfish",       name: "Rock Blackfish",        emoji: "🐟", tier: 1, zone: "shallow", pts: 79,    xp: 130 },
  { id: "bandedmorwong",       name: "Banded Morwong",        emoji: "🐠", tier: 1, zone: "any",     pts: 80,    xp: 130 },
  { id: "gummyshark",          name: "Gummy Shark",           emoji: "🦈", tier: 1, zone: "any",     pts: 81,    xp: 135 },
  { id: "schoolshark",         name: "School Shark",          emoji: "🦈", tier: 1, zone: "deep",    pts: 82,    xp: 135 },
  { id: "portjacksonshark",    name: "Port Jackson Shark",    emoji: "🦈", tier: 1, zone: "shallow", pts: 84,    xp: 140 },
  { id: "wobbegong",           name: "Wobbegong",             emoji: "🦈", tier: 1, zone: "shallow", pts: 85,    xp: 140 },
  { id: "fiddlerray",          name: "Fiddler Ray",           emoji: "🐟", tier: 1, zone: "shallow", pts: 86,    xp: 140 },
  { id: "shovelnoseray",       name: "Shovelnose Ray",        emoji: "🐟", tier: 1, zone: "shallow", pts: 87,    xp: 145 },
  { id: "stingray",            name: "Stingray",              emoji: "🐟", tier: 1, zone: "shallow", pts: 88,    xp: 145 },
  { id: "abalone",             name: "Abalone",               emoji: "🐚", tier: 1, zone: "shallow", pts: 90,    xp: 150 },
  { id: "scallop",             name: "Scallop",               emoji: "🐚", tier: 1, zone: "shallow", pts: 91,    xp: 150 },
  { id: "congereel",           name: "Conger Eel",            emoji: "🐟", tier: 1, zone: "any",     pts: 92,    xp: 150 },
  { id: "morayeel",            name: "Moray Eel",             emoji: "🐟", tier: 1, zone: "shallow", pts: 93,    xp: 155 },
  { id: "barracouta",          name: "Barracouta",            emoji: "🐟", tier: 1, zone: "any",     pts: 94,    xp: 155 },
  { id: "snook",               name: "Snook",                 emoji: "🐟", tier: 1, zone: "shallow", pts: 96,    xp: 160 },
  { id: "tommyruff",           name: "Tommy Ruff",            emoji: "🐟", tier: 1, zone: "shallow", pts: 97,    xp: 160 },
  { id: "stripedtrumpeter",    name: "Striped Trumpeter",     emoji: "🐟", tier: 1, zone: "any",     pts: 98,    xp: 160 },
  { id: "yellowfintuna",       name: "Yellowfin Tuna",        emoji: "🐟", tier: 2, zone: "deep",    pts: 100,   xp: 165 },
  { id: "albacore",            name: "Albacore",              emoji: "🐟", tier: 2, zone: "deep",    pts: 105,   xp: 175 },
  { id: "skipjacktuna",        name: "Skipjack Tuna",         emoji: "🐟", tier: 2, zone: "any",     pts: 105,   xp: 175 },
  { id: "mahimahi",            name: "Mahi-mahi",             emoji: "🐟", tier: 2, zone: "deep",    pts: 110,   xp: 180 },
  { id: "wahoo",               name: "Wahoo",                 emoji: "🐟", tier: 2, zone: "deep",    pts: 110,   xp: 180 },
  { id: "spanishmackerel",     name: "Spanish Mackerel",      emoji: "🐟", tier: 2, zone: "any",     pts: 115,   xp: 190 },
  { id: "cobia",               name: "Cobia",                 emoji: "🐟", tier: 2, zone: "any",     pts: 115,   xp: 190 },
  { id: "coraltrout",          name: "Coral Trout",           emoji: "🐠", tier: 2, zone: "shallow", pts: 120,   xp: 200 },
  { id: "redemperor",          name: "Red Emperor",           emoji: "🐠", tier: 2, zone: "any",     pts: 120,   xp: 200 },
  { id: "barramundi",          name: "Barramundi",            emoji: "🐟", tier: 2, zone: "shallow", pts: 125,   xp: 205 },
  { id: "gianttrevally",       name: "Giant Trevally",        emoji: "🐟", tier: 2, zone: "any",     pts: 125,   xp: 205 },
  { id: "dhufish",             name: "Dhufish",               emoji: "🐟", tier: 2, zone: "any",     pts: 130,   xp: 215 },
  { id: "bassgroper",          name: "Bass Groper",           emoji: "🐟", tier: 2, zone: "deep",    pts: 135,   xp: 225 },
  { id: "hapuku",              name: "Hapuku",                emoji: "🐟", tier: 2, zone: "deep",    pts: 135,   xp: 225 },
  { id: "blueeyetrevalla",     name: "Blue-eye Trevalla",     emoji: "🐟", tier: 2, zone: "deep",    pts: 140,   xp: 230 },
  { id: "barcod",              name: "Bar Cod",               emoji: "🐟", tier: 2, zone: "deep",    pts: 140,   xp: 230 },
  { id: "mangrovejack",        name: "Mangrove Jack",         emoji: "🐟", tier: 2, zone: "shallow", pts: 145,   xp: 240 },
  { id: "estuarycod",          name: "Estuary Cod",           emoji: "🐟", tier: 2, zone: "shallow", pts: 145,   xp: 240 },
  { id: "barracuda",           name: "Barracuda",             emoji: "🐟", tier: 2, zone: "any",     pts: 150,   xp: 250 },
  { id: "mackereltuna",        name: "Mackerel Tuna",         emoji: "🐟", tier: 2, zone: "any",     pts: 150,   xp: 250 },
  { id: "bluegroper",          name: "Blue Groper",           emoji: "🐠", tier: 2, zone: "shallow", pts: 155,   xp: 255 },
  { id: "harlequinfish",       name: "Harlequin Fish",        emoji: "🐠", tier: 2, zone: "shallow", pts: 155,   xp: 255 },
  { id: "lionfish",            name: "Lionfish",              emoji: "🐠", tier: 2, zone: "shallow", pts: 160,   xp: 265 },
  { id: "boxfish",             name: "Boxfish",               emoji: "🐡", tier: 2, zone: "shallow", pts: 160,   xp: 265 },
  { id: "porcupinefish",       name: "Porcupinefish",         emoji: "🐡", tier: 2, zone: "any",     pts: 165,   xp: 270 },
  { id: "triggerfish",         name: "Triggerfish",           emoji: "🐠", tier: 2, zone: "shallow", pts: 170,   xp: 280 },
  { id: "bronzewhaler",        name: "Bronze Whaler",         emoji: "🦈", tier: 2, zone: "deep",    pts: 170,   xp: 280 },
  { id: "blacktipreefshark",   name: "Blacktip Reef Shark",   emoji: "🦈", tier: 2, zone: "shallow", pts: 175,   xp: 290 },
  { id: "eagleray",            name: "Eagle Ray",             emoji: "🐟", tier: 2, zone: "any",     pts: 175,   xp: 290 },
  { id: "giantcrab",           name: "Giant Crab",            emoji: "🦀", tier: 2, zone: "deep",    pts: 180,   xp: 295 },
  { id: "paintedcrayfish",     name: "Painted Crayfish",      emoji: "🦞", tier: 2, zone: "shallow", pts: 180,   xp: 295 },
  { id: "slipperlobster",      name: "Slipper Lobster",       emoji: "🦞", tier: 2, zone: "any",     pts: 185,   xp: 305 },
  { id: "blueringedoctopus",   name: "Blue-ringed Octopus",   emoji: "🐙", tier: 2, zone: "shallow", pts: 185,   xp: 305 },
  { id: "nannygai",            name: "Nannygai",              emoji: "🐠", tier: 2, zone: "any",     pts: 190,   xp: 315 },
  { id: "pinkling",            name: "Pink Ling",             emoji: "🐟", tier: 2, zone: "deep",    pts: 190,   xp: 315 },
  { id: "rainbowrunner",       name: "Rainbow Runner",        emoji: "🐟", tier: 2, zone: "deep",    pts: 195,   xp: 320 },
  { id: "blackmarlin",         name: "Black Marlin",          emoji: "🐟", tier: 3, zone: "deep",    pts: 240,   xp: 395 },
  { id: "stripedmarlin",       name: "Striped Marlin",        emoji: "🐟", tier: 3, zone: "deep",    pts: 250,   xp: 410 },
  { id: "sailfish",            name: "Sailfish",              emoji: "🐟", tier: 3, zone: "deep",    pts: 260,   xp: 430 },
  { id: "makoshark",           name: "Mako Shark",            emoji: "🦈", tier: 3, zone: "deep",    pts: 270,   xp: 445 },
  { id: "threshershark",       name: "Thresher Shark",        emoji: "🦈", tier: 3, zone: "deep",    pts: 275,   xp: 455 },
  { id: "tigershark",          name: "Tiger Shark",           emoji: "🦈", tier: 3, zone: "any",     pts: 285,   xp: 470 },
  { id: "bullshark",           name: "Bull Shark",            emoji: "🦈", tier: 3, zone: "shallow", pts: 295,   xp: 485 },
  { id: "dogtoothtuna",        name: "Dogtooth Tuna",         emoji: "🐟", tier: 3, zone: "deep",    pts: 305,   xp: 505 },
  { id: "opah",                name: "Opah",                  emoji: "🐠", tier: 3, zone: "deep",    pts: 315,   xp: 520 },
  { id: "giantgrouper",        name: "Giant Grouper",         emoji: "🐟", tier: 3, zone: "any",     pts: 320,   xp: 530 },
  { id: "shortbillspearfish",  name: "Shortbill Spearfish",   emoji: "🐟", tier: 3, zone: "deep",    pts: 330,   xp: 545 },
  { id: "giantcuttlefish",     name: "Giant Cuttlefish",      emoji: "🦑", tier: 3, zone: "shallow", pts: 340,   xp: 560 },
  { id: "humboldtsquid",       name: "Humboldt Squid",        emoji: "🦑", tier: 3, zone: "deep",    pts: 350,   xp: 580 },
  { id: "giantpacificoctopus", name: "Giant Pacific Octopus", emoji: "🐙", tier: 3, zone: "deep",    pts: 360,   xp: 595 },
  { id: "kingcrab",            name: "King Crab",             emoji: "🦀", tier: 3, zone: "deep",    pts: 370,   xp: 610 },
  { id: "ornaterocklobster",   name: "Ornate Rock Lobster",   emoji: "🦞", tier: 3, zone: "shallow", pts: 380,   xp: 625 },
  { id: "potatocod",           name: "Potato Cod",            emoji: "🐟", tier: 3, zone: "shallow", pts: 385,   xp: 635 },
  { id: "bigeyetuna",          name: "Bigeye Tuna",           emoji: "🐟", tier: 3, zone: "deep",    pts: 395,   xp: 650 },
  { id: "amberjack",           name: "Amberjack",             emoji: "🐟", tier: 3, zone: "any",     pts: 405,   xp: 670 },
  { id: "wolfeel",             name: "Wolf Eel",              emoji: "🐟", tier: 3, zone: "deep",    pts: 415,   xp: 685 },
  { id: "oceansunfish",        name: "Ocean Sunfish",         emoji: "🐡", tier: 3, zone: "deep",    pts: 425,   xp: 700 },
  { id: "giantguitarfish",     name: "Giant Guitarfish",      emoji: "🐟", tier: 3, zone: "any",     pts: 430,   xp: 710 },
  { id: "halibut",             name: "Halibut",               emoji: "🐟", tier: 3, zone: "deep",    pts: 440,   xp: 725 },
  { id: "bluefintrevally",     name: "Bluefin Trevally",      emoji: "🐟", tier: 3, zone: "shallow", pts: 450,   xp: 740 },
  { id: "greatbarracuda",      name: "Great Barracuda",       emoji: "🐟", tier: 3, zone: "any",     pts: 460,   xp: 760 },
  { id: "greatwhiteshark",     name: "Great White Shark",     emoji: "🦈", tier: 4, zone: "deep",    pts: 700,   xp: 1155 },
  { id: "whaleshark",          name: "Whale Shark",           emoji: "🦈", tier: 4, zone: "deep",    pts: 740,   xp: 1220 },
  { id: "sawfish",             name: "Sawfish",               emoji: "🐟", tier: 4, zone: "deep",    pts: 785,   xp: 1295 },
  { id: "sixgillshark",        name: "Sixgill Shark",         emoji: "🦈", tier: 4, zone: "deep",    pts: 825,   xp: 1360 },
  { id: "baskingshark",        name: "Basking Shark",         emoji: "🦈", tier: 4, zone: "deep",    pts: 865,   xp: 1425 },
  { id: "goliathgrouper",      name: "Goliath Grouper",       emoji: "🐟", tier: 4, zone: "deep",    pts: 910,   xp: 1500 },
  { id: "anglerfish",          name: "Anglerfish",            emoji: "🐟", tier: 4, zone: "deep",    pts: 950,   xp: 1570 },
  { id: "barreleye",           name: "Barreleye",             emoji: "🐟", tier: 4, zone: "deep",    pts: 990,   xp: 1635 },
  { id: "gulpereel",           name: "Gulper Eel",            emoji: "🐟", tier: 4, zone: "deep",    pts: 1035,  xp: 1710 },
  { id: "fangtooth",           name: "Fangtooth",             emoji: "🐟", tier: 4, zone: "deep",    pts: 1075,  xp: 1775 },
  { id: "viperfish",           name: "Viperfish",             emoji: "🐟", tier: 4, zone: "deep",    pts: 1115,  xp: 1840 },
  { id: "blackdragonfish",     name: "Black Dragonfish",      emoji: "🐟", tier: 4, zone: "deep",    pts: 1160,  xp: 1915 },
  { id: "vampiresquid",        name: "Vampire Squid",         emoji: "🦑", tier: 4, zone: "deep",    pts: 1200,  xp: 1980 },
  { id: "giantoarfish",        name: "Giant Oarfish",         emoji: "🐟", tier: 5, zone: "deep",    pts: 2000,  xp: 3300 },
  { id: "megamouthshark",      name: "Megamouth Shark",       emoji: "🦈", tier: 5, zone: "deep",    pts: 2240,  xp: 3695 },
  { id: "goblinshark",         name: "Goblin Shark",          emoji: "🦈", tier: 5, zone: "deep",    pts: 2480,  xp: 4090 },
  { id: "frilledshark",        name: "Frilled Shark",         emoji: "🦈", tier: 5, zone: "deep",    pts: 2720,  xp: 4490 },
  { id: "greenlandshark",      name: "Greenland Shark",       emoji: "🦈", tier: 5, zone: "deep",    pts: 2960,  xp: 4885 },
  { id: "colossalsquid",       name: "Colossal Squid",        emoji: "🦑", tier: 5, zone: "deep",    pts: 3200,  xp: 5280 },
  // v50 the Murk (black water under the Caverns). Appended so every saved index above stays the same.
  // zone "murky" = anywhere in the Murk, "murkyDeep" = only the deep murk out west.
  { id: "m_blindcavefish", name: "Blind Cavefish", emoji: "🐟", tier: 0, zone: "murky", pts: 20, xp: 33 },
  { id: "m_murkminnow", name: "Murk Minnow", emoji: "🐟", tier: 0, zone: "murky", pts: 21, xp: 35 },
  { id: "m_siltdarter", name: "Silt Darter", emoji: "🐟", tier: 0, zone: "murky", pts: 22, xp: 36 },
  { id: "m_paleloach", name: "Pale Loach", emoji: "🐟", tier: 0, zone: "murky", pts: 22, xp: 36 },
  { id: "m_blackwaterdace", name: "Blackwater Dace", emoji: "🐟", tier: 0, zone: "murky", pts: 23, xp: 38 },
  { id: "m_sootshiner", name: "Soot Shiner", emoji: "🐟", tier: 0, zone: "murky", pts: 24, xp: 40 },
  { id: "m_cavesculpin", name: "Cave Sculpin", emoji: "🐟", tier: 0, zone: "murky", pts: 25, xp: 41 },
  { id: "m_gloomsmelt", name: "Gloom Smelt", emoji: "🐟", tier: 0, zone: "murky", pts: 26, xp: 43 },
  { id: "m_ashgudgeon", name: "Ash Gudgeon", emoji: "🐟", tier: 0, zone: "murky", pts: 27, xp: 45 },
  { id: "m_dripgoby", name: "Drip Goby", emoji: "🐟", tier: 0, zone: "murky", pts: 27, xp: 45 },
  { id: "m_inktetra", name: "Ink Tetra", emoji: "🐠", tier: 0, zone: "murky", pts: 28, xp: 46 },
  { id: "m_glasseel", name: "Glass Eel", emoji: "🐟", tier: 0, zone: "murky", pts: 29, xp: 48 },
  { id: "m_greystoneloach", name: "Grey Stoneloach", emoji: "🐟", tier: 0, zone: "murky", pts: 30, xp: 50 },
  { id: "m_duskbleak", name: "Dusk Bleak", emoji: "🐟", tier: 0, zone: "murky", pts: 31, xp: 51 },
  { id: "m_siltmudskipper", name: "Silt Mudskipper", emoji: "🐟", tier: 0, zone: "murky", pts: 31, xp: 51 },
  { id: "m_boneperch", name: "Bone Perch", emoji: "🐟", tier: 0, zone: "murky", pts: 32, xp: 53 },
  { id: "m_slateroach", name: "Slate Roach", emoji: "🐟", tier: 0, zone: "murky", pts: 33, xp: 54 },
  { id: "m_cinderchub", name: "Cinder Chub", emoji: "🐟", tier: 0, zone: "murky", pts: 34, xp: 56 },
  { id: "m_tarrudd", name: "Tar Rudd", emoji: "🐟", tier: 0, zone: "murky", pts: 35, xp: 58 },
  { id: "m_lanternfry", name: "Lantern Fry", emoji: "🐟", tier: 0, zone: "murky", pts: 36, xp: 59 },
  { id: "m_whiskercatfish", name: "Whisker Catfish", emoji: "🐟", tier: 0, zone: "murky", pts: 36, xp: 59 },
  { id: "m_mosscarp", name: "Moss Carp", emoji: "🐟", tier: 0, zone: "murky", pts: 37, xp: 61 },
  { id: "m_caveshrimp", name: "Cave Shrimp", emoji: "🦐", tier: 0, zone: "murky", pts: 38, xp: 63 },
  { id: "m_palecrayfish", name: "Pale Crayfish", emoji: "🦞", tier: 0, zone: "murky", pts: 39, xp: 64 },
  { id: "m_gravelcrab", name: "Gravel Crab", emoji: "🦀", tier: 0, zone: "murky", pts: 40, xp: 66 },
  { id: "m_ghostshrimp", name: "Ghost Shrimp", emoji: "🦐", tier: 0, zone: "murky", pts: 40, xp: 66 },
  { id: "m_dimbarb", name: "Dim Barb", emoji: "🐟", tier: 0, zone: "murky", pts: 41, xp: 68 },
  { id: "m_flintide", name: "Flint Ide", emoji: "🐟", tier: 0, zone: "murky", pts: 42, xp: 69 },
  { id: "m_murkherring", name: "Murk Herring", emoji: "🐟", tier: 0, zone: "murky", pts: 43, xp: 71 },
  { id: "m_sootybullhead", name: "Sooty Bullhead", emoji: "🐟", tier: 0, zone: "murky", pts: 44, xp: 73 },
  { id: "m_tunneleelpout", name: "Tunnel Eelpout", emoji: "🐟", tier: 0, zone: "murky", pts: 44, xp: 73 },
  { id: "m_coaltench", name: "Coal Tench", emoji: "🐟", tier: 0, zone: "murky", pts: 45, xp: 74 },
  { id: "m_hollowbitterling", name: "Hollow Bitterling", emoji: "🐟", tier: 0, zone: "murky", pts: 46, xp: 76 },
  { id: "m_mirepupfish", name: "Mire Pupfish", emoji: "🐟", tier: 0, zone: "murky", pts: 47, xp: 78 },
  { id: "m_cavespinefoot", name: "Cave Spinefoot", emoji: "🐟", tier: 0, zone: "murky", pts: 48, xp: 79 },
  { id: "m_gloomgill", name: "Gloomgill", emoji: "🐟", tier: 0, zone: "murky", pts: 49, xp: 81 },
  { id: "m_dripstonedart", name: "Dripstone Dart", emoji: "🐟", tier: 0, zone: "murky", pts: 49, xp: 81 },
  { id: "m_ashfin", name: "Ashfin", emoji: "🐟", tier: 0, zone: "murky", pts: 50, xp: 82 },
  { id: "m_blackscale", name: "Blackscale", emoji: "🐟", tier: 0, zone: "murky", pts: 51, xp: 84 },
  { id: "m_cellarcarp", name: "Cellar Carp", emoji: "🐟", tier: 0, zone: "murky", pts: 52, xp: 86 },
  { id: "m_leadfin", name: "Leadfin", emoji: "🐟", tier: 0, zone: "murky", pts: 53, xp: 87 },
  { id: "m_pitchsprat", name: "Pitch Sprat", emoji: "🐟", tier: 0, zone: "murky", pts: 53, xp: 87 },
  { id: "m_murkmullet", name: "Murk Mullet", emoji: "🐟", tier: 0, zone: "murky", pts: 54, xp: 89 },
  { id: "m_grottoguppy", name: "Grotto Guppy", emoji: "🐠", tier: 0, zone: "murky", pts: 55, xp: 91 },
  { id: "m_shaderasbora", name: "Shade Rasbora", emoji: "🐠", tier: 0, zone: "murky", pts: 56, xp: 92 },
  { id: "m_pallidpipefish", name: "Pallid Pipefish", emoji: "🐟", tier: 0, zone: "murky", pts: 57, xp: 94 },
  { id: "m_stillwaterstickleback", name: "Stillwater Stickleback", emoji: "🐟", tier: 0, zone: "murky", pts: 58, xp: 96 },
  { id: "m_drownedtopminnow", name: "Drowned Topminnow", emoji: "🐟", tier: 0, zone: "murky", pts: 58, xp: 96 },
  { id: "m_cavelamprey", name: "Cave Lamprey", emoji: "🐍", tier: 0, zone: "murky", pts: 59, xp: 97 },
  { id: "m_smokewrasse", name: "Smoke Wrasse", emoji: "🐠", tier: 0, zone: "murky", pts: 60, xp: 99 },
  { id: "m_midnightbass", name: "Midnight Bass", emoji: "🐟", tier: 1, zone: "murky", pts: 70, xp: 116 },
  { id: "m_murklanternfish", name: "Murk Lanternfish", emoji: "🐟", tier: 1, zone: "murky", pts: 73, xp: 120 },
  { id: "m_hagfish", name: "Hagfish", emoji: "🐍", tier: 1, zone: "murky", pts: 76, xp: 125 },
  { id: "m_blindcatfish", name: "Blind Catfish", emoji: "🐟", tier: 1, zone: "murky", pts: 78, xp: 129 },
  { id: "m_gulperfry", name: "Gulper Fry", emoji: "🐟", tier: 1, zone: "murky", pts: 81, xp: 134 },
  { id: "m_murksnapper", name: "Murk Snapper", emoji: "🐟", tier: 1, zone: "murky", pts: 84, xp: 139 },
  { id: "m_shadowtrout", name: "Shadow Trout", emoji: "🐟", tier: 1, zone: "murky", pts: 87, xp: 144 },
  { id: "m_blackwatergrouper", name: "Blackwater Grouper", emoji: "🐟", tier: 1, zone: "murky", pts: 89, xp: 147 },
  { id: "m_cavesturgeonfry", name: "Cave Sturgeon Fry", emoji: "🐟", tier: 1, zone: "murky", pts: 92, xp: 152 },
  { id: "m_ashenrockfish", name: "Ashen Rockfish", emoji: "🐟", tier: 1, zone: "murky", pts: 95, xp: 157 },
  { id: "m_inksquid", name: "Ink Squid", emoji: "🦑", tier: 1, zone: "murky", pts: 98, xp: 162 },
  { id: "m_paleoctopus", name: "Pale Octopus", emoji: "🐙", tier: 1, zone: "murky", pts: 100, xp: 165 },
  { id: "m_bonecrab", name: "Bone Crab", emoji: "🦀", tier: 1, zone: "murky", pts: 103, xp: 170 },
  { id: "m_siltlobster", name: "Silt Lobster", emoji: "🦞", tier: 1, zone: "murky", pts: 106, xp: 175 },
  { id: "m_ghostcarp", name: "Ghost Carp", emoji: "🐟", tier: 1, zone: "murky", pts: 109, xp: 180 },
  { id: "m_grottotilapia", name: "Grotto Tilapia", emoji: "🐟", tier: 1, zone: "murky", pts: 111, xp: 183 },
  { id: "m_gloomgar", name: "Gloom Gar", emoji: "🐟", tier: 1, zone: "murky", pts: 114, xp: 188 },
  { id: "m_tunnelburbot", name: "Tunnel Burbot", emoji: "🐟", tier: 1, zone: "murky", pts: 117, xp: 193 },
  { id: "m_stalactiteeel", name: "Stalactite Eel", emoji: "🐍", tier: 1, zone: "murky", pts: 120, xp: 198 },
  { id: "m_holloweyeperch", name: "Hollow-Eye Perch", emoji: "🐟", tier: 1, zone: "murky", pts: 122, xp: 201 },
  { id: "m_mirewalleye", name: "Mire Walleye", emoji: "🐟", tier: 1, zone: "murky", pts: 125, xp: 206 },
  { id: "m_echodrum", name: "Echo Drum", emoji: "🐟", tier: 1, zone: "murky", pts: 128, xp: 211 },
  { id: "m_sootwolfeel", name: "Soot Wolf Eel", emoji: "🐍", tier: 1, zone: "murky", pts: 131, xp: 216 },
  { id: "m_nightpollock", name: "Night Pollock", emoji: "🐟", tier: 1, zone: "murky", pts: 133, xp: 219 },
  { id: "m_cavernchar", name: "Cavern Char", emoji: "🐟", tier: 1, zone: "murky", pts: 136, xp: 224 },
  { id: "m_dripwaterzander", name: "Dripwater Zander", emoji: "🐟", tier: 1, zone: "murky", pts: 139, xp: 229 },
  { id: "m_blindbarracudina", name: "Blind Barracudina", emoji: "🐟", tier: 1, zone: "murky", pts: 142, xp: 234 },
  { id: "m_slateray", name: "Slate Ray", emoji: "🐟", tier: 1, zone: "murky", pts: 144, xp: 238 },
  { id: "m_blackpacu", name: "Black Pacu", emoji: "🐟", tier: 1, zone: "murky", pts: 147, xp: 243 },
  { id: "m_murkbowfin", name: "Murk Bowfin", emoji: "🐟", tier: 1, zone: "murky", pts: 150, xp: 248 },
  { id: "m_blackviperfish", name: "Black Viperfish", emoji: "🐟", tier: 2, zone: "murky", pts: 160, xp: 264 },
  { id: "m_ashenfangtooth", name: "Ashen Fangtooth", emoji: "🐟", tier: 2, zone: "murky", pts: 167, xp: 276 },
  { id: "m_palebarreleye", name: "Pale Barreleye", emoji: "🐟", tier: 2, zone: "murky", pts: 175, xp: 289 },
  { id: "m_blackdragon", name: "Blackdragon", emoji: "🐟", tier: 2, zone: "murky", pts: 182, xp: 300 },
  { id: "m_ghostsharkpup", name: "Ghost Shark Pup", emoji: "🦈", tier: 2, zone: "murky", pts: 189, xp: 312 },
  { id: "m_blackhatchetfish", name: "Black Hatchetfish", emoji: "🐠", tier: 2, zone: "murky", pts: 197, xp: 325 },
  { id: "m_deeplizardfish", name: "Deep Lizardfish", emoji: "🐟", tier: 2, zone: "murky", pts: 204, xp: 337 },
  { id: "m_abyssalcusk", name: "Abyssal Cusk", emoji: "🐟", tier: 2, zone: "murky", pts: 212, xp: 350 },
  { id: "m_cavemoray", name: "Cave Moray", emoji: "🐍", tier: 2, zone: "murky", pts: 219, xp: 361 },
  { id: "m_palestingray", name: "Pale Stingray", emoji: "🐟", tier: 2, zone: "murky", pts: 226, xp: 373 },
  { id: "m_rattail", name: "Rattail", emoji: "🐟", tier: 2, zone: "murky", pts: 234, xp: 386 },
  { id: "m_blindgrenadier", name: "Blind Grenadier", emoji: "🐟", tier: 2, zone: "murky", pts: 241, xp: 398 },
  { id: "m_inkcuttlefish", name: "Ink Cuttlefish", emoji: "🦑", tier: 2, zone: "murky", pts: 248, xp: 409 },
  { id: "m_glassheadsquid", name: "Glasshead Squid", emoji: "🦑", tier: 2, zone: "murky", pts: 256, xp: 422 },
  { id: "m_sabretoothtetra", name: "Sabretooth Tetra", emoji: "🐠", tier: 2, zone: "murky", pts: 263, xp: 434 },
  { id: "m_boneeatereel", name: "Bone Eater Eel", emoji: "🐍", tier: 2, zone: "murky", pts: 271, xp: 447 },
  { id: "m_blackswallower", name: "Black Swallower", emoji: "🐟", tier: 2, zone: "murky", pts: 278, xp: 459 },
  { id: "m_shadepike", name: "Shade Pike", emoji: "🐟", tier: 2, zone: "murky", pts: 285, xp: 470 },
  { id: "m_drownedtarpon", name: "Drowned Tarpon", emoji: "🐟", tier: 2, zone: "murky", pts: 293, xp: 483 },
  { id: "m_crystalshrimp", name: "Crystal Shrimp", emoji: "🦐", tier: 2, zone: "murky", pts: 300, xp: 495 },
  { id: "m_cavecoelacanth", name: "Cave Coelacanth", emoji: "🐟", tier: 3, zone: "murky", pts: 360, xp: 594 },
  { id: "m_murkgoblinshark", name: "Murk Goblin Shark", emoji: "🦈", tier: 3, zone: "murky", pts: 384, xp: 634 },
  { id: "m_murkgulper", name: "Murk Gulper", emoji: "🐍", tier: 3, zone: "murky", pts: 409, xp: 675 },
  { id: "m_blackseadevil", name: "Black Seadevil", emoji: "🐡", tier: 3, zone: "murky", pts: 433, xp: 714 },
  { id: "m_telescopeoctopus", name: "Telescope Octopus", emoji: "🐙", tier: 3, zone: "murky", pts: 457, xp: 754 },
  { id: "m_blindsixgill", name: "Blind Sixgill", emoji: "🦈", tier: 3, zone: "murky", pts: 481, xp: 794 },
  { id: "m_cavevampiresquid", name: "Cave Vampire Squid", emoji: "🦑", tier: 3, zone: "murky", pts: 506, xp: 835 },
  { id: "m_abyssaldragonfish", name: "Abyssal Dragonfish", emoji: "🐟", tier: 3, zone: "murky", pts: 530, xp: 874 },
  { id: "m_giantisopod", name: "Giant Isopod", emoji: "🦀", tier: 3, zone: "murky", pts: 554, xp: 914 },
  { id: "m_lanternshark", name: "Lantern Shark", emoji: "🦈", tier: 3, zone: "murky", pts: 579, xp: 955 },
  { id: "m_cavepaddlefish", name: "Cave Paddlefish", emoji: "🐟", tier: 3, zone: "murky", pts: 603, xp: 995 },
  { id: "m_bonesturgeon", name: "Bone Sturgeon", emoji: "🐟", tier: 3, zone: "murky", pts: 627, xp: 1035 },
  { id: "m_phantomjelly", name: "Phantom Jelly", emoji: "🪼", tier: 3, zone: "murky", pts: 651, xp: 1074 },
  { id: "m_obsidiangrouper", name: "Obsidian Grouper", emoji: "🐟", tier: 3, zone: "murky", pts: 676, xp: 1115 },
  { id: "m_wraitheel", name: "Wraith Eel", emoji: "🐍", tier: 3, zone: "murky", pts: 700, xp: 1155 },
  { id: "m_abyssalsturgeon", name: "Abyssal Sturgeon", emoji: "🐟", tier: 4, zone: "murky", pts: 1050, xp: 1732 },
  { id: "m_drownedmarlin", name: "Drowned Marlin", emoji: "🐟", tier: 4, zone: "murky", pts: 1157, xp: 1909 },
  { id: "m_giantphantomjelly", name: "Giant Phantom Jelly", emoji: "🪼", tier: 4, zone: "murky", pts: 1264, xp: 2086 },
  { id: "m_ironjawgar", name: "Ironjaw Gar", emoji: "🐊", tier: 4, zone: "murky", pts: 1371, xp: 2262 },
  { id: "m_abyssalsawfish", name: "Abyssal Sawfish", emoji: "🦈", tier: 4, zone: "murky", pts: 1479, xp: 2440 },
  { id: "m_ghostwhaleshark", name: "Ghost Whale Shark", emoji: "🦈", tier: 4, zone: "murky", pts: 1586, xp: 2617 },
  { id: "m_colossaloctopus", name: "Colossal Octopus", emoji: "🐙", tier: 4, zone: "murky", pts: 1693, xp: 2793 },
  { id: "m_midnightarapaima", name: "Midnight Arapaima", emoji: "🐟", tier: 4, zone: "murky", pts: 1800, xp: 2970 },
  { id: "m_palekingcatfish", name: "Pale King Catfish", emoji: "🐟", tier: 5, zone: "murkyDeep", pts: 3000, xp: 4950 },
  { id: "m_krakenspawn", name: "Kraken Spawn", emoji: "🦑", tier: 5, zone: "murkyDeep", pts: 3450, xp: 5692 },
  { id: "m_boneserpent", name: "Bone Serpent", emoji: "🐍", tier: 5, zone: "murkyDeep", pts: 3900, xp: 6435 },
  { id: "m_shadowcoelacanth", name: "Shadow Coelacanth", emoji: "🐟", tier: 5, zone: "murkyDeep", pts: 4350, xp: 7178 },
  { id: "m_voidmanta", name: "Void Manta", emoji: "🐟", tier: 5, zone: "murkyDeep", pts: 4800, xp: 7920 },
]);

// Rarer boats fish luckier: every tier step up is multiplied by (1 + 0.2 × luck).
export const BOAT_LUCK = Object.freeze({ common: 0, rare: 1, legendary: 2, mythical: 3, chest: 2 });
export const LUCK_STEP = 0.2;
export const ROD_COOLDOWN_MS = 5000; // after every fish (caught, lost or scared off) the rod rests 5 seconds

// Chance of each fish for a boat rarity in a zone ("water" = shallow, "deep" = deep, "murky"/"murkyDeep" = the Murk
// under the Caverns). Returns [{fish, i, p}]. Murk fish only live in the Murk, and sea fish only in the sea.
export const isMurkyZone = (zone) => zone === "murky" || zone === "murkyDeep";
export function fishLivesIn(fish, zone) {
  const murkFish = fish.zone === "murky" || fish.zone === "murkyDeep";
  if (isMurkyZone(zone)) return fish.zone === "murky" || (zone === "murkyDeep" && fish.zone === "murkyDeep");
  return !murkFish && (fish.zone === "any" || (fish.zone === "deep") === (zone === "deep"));
}
// The table never changes, so each (boat rarity, zone) pair is worked out once and reused for every catch.
const ODDS_CACHE = new Map();
export function fishOdds(boatRarity, zone) {
  const luck = BOAT_LUCK[boatRarity] || 0;
  const key = luck + (isMurkyZone(zone) ? zone : zone === "deep" ? "d" : "s");
  const hit = ODDS_CACHE.get(key); if (hit) return hit;
  const here = (f) => fishLivesIn(f, zone);
  const perTier = FISH_TIERS.map((_, t) => FISH.filter((f) => f.tier === t && here(f)).length);
  const rows = FISH.map((fish, i) => {
    if (!here(fish) || !perTier[fish.tier]) return null;
    const tier = FISH_TIERS[fish.tier];
    return { fish, i, w: tier.weight * (1 + LUCK_STEP * luck) ** fish.tier / perTier[fish.tier] };
  }).filter(Boolean);
  const total = rows.reduce((a, r) => a + r.w, 0);
  const out = Object.freeze(rows.map((r) => Object.freeze({ fish: r.fish, i: r.i, p: r.w / total })));
  ODDS_CACHE.set(key, out);
  return out;
}
export function rollFish(boatRarity, zone, random = Math.random) {
  const odds = fishOdds(boatRarity, zone);
  let x = Math.max(0, Math.min(0.999999, Number(random()) || 0));
  for (const o of odds) { if (x < o.p) return o.i; x -= o.p; }
  return odds[odds.length - 1].i;
}

// v50 Fish book: catch every fish of a rarity to complete that page. Each page pays once; the whole book pays a bonus.
// A fish only goes in your book when the hold is unloaded at a dock (see server/src/fishbook.js).
export const FISH_BOOK_REWARDS = Object.freeze([
  { points: 2000, xp: 2000, doubloons: 0 },     // Common (60 fish)
  { points: 3000, xp: 3000, doubloons: 0 },     // Uncommon (50)
  { points: 5000, xp: 5000, doubloons: 10 },    // Rare (40)
  { points: 8000, xp: 8000, doubloons: 20 },    // Epic (28)
  { points: 15000, xp: 15000, doubloons: 40 },  // Legendary (15)
  { points: 25000, xp: 25000, doubloons: 75 },  // Mythical (7)
]);
export const FISH_BOOK_COMPLETE = Object.freeze({ points: 50000, xp: 50000, doubloons: 150 });

// ---- v50 Exotic fish: five, rarer than Mythical. They aren't in the fish book; they have their own collection.
// Three can only be hooked on a rod (0.01% of the fish you hook) or taken off a real player who hooked one by
// sinking them. The other two only turn up in the hold of an NPC fishing boat (0.1% of them carry one), or off a
// player who already took one that way. Unloading one at a dock pays 10,000 points and 5,000 XP (split between
// the crew like the rest of the hold); having docked all five pays 100,000 points and 100,000 XP once.
export const EXOTIC_FISH = Object.freeze([
  { id: "megamouth", name: "Starlit Megamouth", emoji: "🦈", from: "rod" },
  { id: "oarfish", name: "Crowned Oarfish", emoji: "🐉", from: "rod" },
  { id: "frilledshark", name: "Ivory Frilled Shark", emoji: "🦈", from: "rod" },
  { id: "goldarowana", name: "Golden Arowana", emoji: "🐠", from: "npc" },
  { id: "albinosturgeon", name: "Albino Sturgeon", emoji: "🐟", from: "npc" },
  { id: "ghostlightangler", name: "Ghostlight Angler", emoji: "🐡", from: "murky" }, // only on a rod in the deep murk
]);
export const EXOTIC_TIER = Object.freeze({ id: "exotic", name: "Exotic", color: "#39f0d8" });
export const EXOTIC_REWARD = Object.freeze({ points: 10000, xp: 5000 });
export const EXOTIC_COLLECTION = Object.freeze({ points: 100000, xp: 100000 });
export const EXOTIC_ROD_CHANCE = 0.0001; // per fish hooked
export const EXOTIC_NPC_CHANCE = 0.001;  // per NPC fishing boat
// Fishing rods (Power Plaza, Ship tab): up to 3 levels, each costs one of every Elite Cube. Each level makes the
// catch fight 1.5x easier.
export const ROD_MAX = 3, ROD_EASE = 1.5;
// The catch fight, for Mythical and Exotic fish: spam Space to reel in before the line goes slack. How hard each
// fish pulls is rolled every time. Some fish simply can't be landed (the game never says so); that chance drops
// with your rod level: [no rod upgrade, 1, 2, 3].
export const CATCH_FIGHT = Object.freeze({
  ms: 9000, graceMs: 1500, start: 30, win: 100, perPress: 9, maxPressesPerSec: 14, // the fish starts pulling after graceMs
  pull: Object.freeze({ decoy: Object.freeze([16, 42]), legendary: Object.freeze([14, 36]), murkyMythical: Object.freeze([30, 60]), murkyExotic: Object.freeze([55, 92]), mythical: Object.freeze([16, 42]), exotic: Object.freeze([42, 80]) }),
  // 10% of ordinary fish (Common to Legendary) put up the same fight. It looks exactly like a Mythical one, it pulls
  // like one, and it can always be landed.
  decoyChance: 0.1,
  // The Murk: Legendaries always fight; Epic and below fight 5% of the time (always landable); Mythicals and the
  // Exotic pull harder than they do at sea.
  murkyDecoyChance: 0.05,
  impossible: Object.freeze({ decoy: Object.freeze([0, 0, 0, 0]), legendary: Object.freeze([0, 0, 0, 0]),
    murkyMythical: Object.freeze([0.15, 0.10, 0.05, 0]), murkyExotic: Object.freeze([0.20, 0.15, 0.10, 0.05]), mythical: Object.freeze([0.15, 0.10, 0.05, 0]), exotic: Object.freeze([0.20, 0.15, 0.10, 0.05]) }),
});

