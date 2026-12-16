// v53 Heaven. Shared by the server and the page (keep both copies identical).
//
// Rebirth 4 opens the gate on Gate Isle. Heaven has the three shops, a lake with one dock (100 fish of its own,
// in a book of their own), Seraphs, two arenas (the Devil and the Angel, which drop Devil / Angel Cubes and
// nothing else), Bob's ghost, and a new kind of weapon from Bob's kid back on the island.

export const HEAVEN_REBIRTH = 4;

// ---- weapons (switch at Bob's kid for 1,000 points; Swords of Life / Death become an Axe / Boomerang of Life / Death)
export const WEAPON_SWITCH_COST = 1000;
export const WEAPONS = Object.freeze({
  sword: { name: "Sword", icon: "🗡️", desc: "E swings in an arc and blocks jabs. Q jabs a long way." },
  axe: { name: "Axe", icon: "🪓", desc: "E swings harder (it doesn't block jabs). Q throws the axe down a short way off for 1.5x a jab's damage. Everything takes 3x as long to come back, and Quick Hands only works half as well." },
  boomerang: { name: "Boomerang", icon: "🪃", desc: "One attack: it flies out, goes through everyone in its way, and comes back, hitting again on the way back. It can't be blocked. Q does nothing." },
});
export const weaponOf = (power) => (power && Object.hasOwn(WEAPONS, power.weapon) ? power.weapon : "sword");
export const AXE = Object.freeze({ swingDamage: 1.6, swingRange: 1.15, strikeDamage: 1.5, strikeDistance: 0.55, strikeMin: 110, strikeRadius: 72, cooldown: 3, cooldownUpgrades: 0.5 });
export const BOOMERANG = Object.freeze({ damage: 2, range: 340, speed: 560, back: 640, hitPad: 30, maxFlightMs: 4000 });
export const lifeDeathName = (power, which) => `${WEAPONS[weaponOf(power)].name} of ${which === "life" ? "Life" : "Death"}`;

// ---- the heavenly bosses
export const HEAVEN_BOSSES = Object.freeze({
  devil: { name: "The Devil", hue: 0, hp: 3_000_000, cube: "devilCubes", cubeName: "Devil Cube" },
  angel: { name: "The Angel", hue: 52, hp: 3_000_000, cube: "angelCubes", cubeName: "Angel Cube" },
});
export const HEAVEN_BOSS_RESPAWN_MS = 10 * 60 * 1000;
// Seraphs leave you alone until you hit one; it then fights back for 20 s after your last hit.
export const SERAPH = Object.freeze({ name: "Seraph", hp: 120_000, reward: { points: 10_000, xp: 20_000 }, respawnMs: 90_000, provokedMs: 20_000, aggro: 620 });

// ---- the heavenly fish: caught from a boat on the lake or the heavenly sea, straight into the Heavenly Fish Book
export const HEAVEN_TIER_WEIGHTS = Object.freeze([55, 25, 12, 5.5, 1.8, 0.7]);
export const HEAVEN_FISH = Object.freeze([
  { id: "h_cloudminnow", name: "Cloud Minnow", emoji: "🐟", tier: 0, pts: 60, xp: 100 },
  { id: "h_cloudguppy", name: "Cloud Guppy", emoji: "🐟", tier: 0, pts: 62, xp: 104 },
  { id: "h_cloudtetra", name: "Cloud Tetra", emoji: "🐟", tier: 0, pts: 65, xp: 108 },
  { id: "h_cloudsmelt", name: "Cloud Smelt", emoji: "🐟", tier: 0, pts: 67, xp: 112 },
  { id: "h_clouddace", name: "Cloud Dace", emoji: "🐟", tier: 0, pts: 70, xp: 116 },
  { id: "h_mistminnow", name: "Mist Minnow", emoji: "🐟", tier: 0, pts: 72, xp: 120 },
  { id: "h_mistguppy", name: "Mist Guppy", emoji: "🐟", tier: 0, pts: 60, xp: 100 },
  { id: "h_misttetra", name: "Mist Tetra", emoji: "🐟", tier: 0, pts: 62, xp: 104 },
  { id: "h_mistsmelt", name: "Mist Smelt", emoji: "🐟", tier: 0, pts: 65, xp: 108 },
  { id: "h_mistdace", name: "Mist Dace", emoji: "🐟", tier: 0, pts: 67, xp: 112 },
  { id: "h_dawnminnow", name: "Dawn Minnow", emoji: "🐟", tier: 0, pts: 70, xp: 116 },
  { id: "h_dawnguppy", name: "Dawn Guppy", emoji: "🐟", tier: 0, pts: 72, xp: 120 },
  { id: "h_dawntetra", name: "Dawn Tetra", emoji: "🐟", tier: 0, pts: 60, xp: 100 },
  { id: "h_dawnsmelt", name: "Dawn Smelt", emoji: "🐟", tier: 0, pts: 62, xp: 104 },
  { id: "h_dawndace", name: "Dawn Dace", emoji: "🐟", tier: 0, pts: 65, xp: 108 },
  { id: "h_featherminnow", name: "Feather Minnow", emoji: "🐟", tier: 0, pts: 67, xp: 112 },
  { id: "h_featherguppy", name: "Feather Guppy", emoji: "🐟", tier: 0, pts: 70, xp: 116 },
  { id: "h_feathertetra", name: "Feather Tetra", emoji: "🐟", tier: 0, pts: 72, xp: 120 },
  { id: "h_feathersmelt", name: "Feather Smelt", emoji: "🐟", tier: 0, pts: 60, xp: 100 },
  { id: "h_featherdace", name: "Feather Dace", emoji: "🐟", tier: 0, pts: 62, xp: 104 },
  { id: "h_puffminnow", name: "Puff Minnow", emoji: "🐟", tier: 0, pts: 65, xp: 108 },
  { id: "h_puffguppy", name: "Puff Guppy", emoji: "🐟", tier: 0, pts: 67, xp: 112 },
  { id: "h_pufftetra", name: "Puff Tetra", emoji: "🐟", tier: 0, pts: 70, xp: 116 },
  { id: "h_puffsmelt", name: "Puff Smelt", emoji: "🐟", tier: 0, pts: 72, xp: 120 },
  { id: "h_puffdace", name: "Puff Dace", emoji: "🐟", tier: 0, pts: 60, xp: 100 },
  { id: "h_breezeminnow", name: "Breeze Minnow", emoji: "🐟", tier: 0, pts: 62, xp: 104 },
  { id: "h_breezeguppy", name: "Breeze Guppy", emoji: "🐟", tier: 0, pts: 65, xp: 108 },
  { id: "h_breezetetra", name: "Breeze Tetra", emoji: "🐟", tier: 0, pts: 67, xp: 112 },
  { id: "h_breezesmelt", name: "Breeze Smelt", emoji: "🐟", tier: 0, pts: 70, xp: 116 },
  { id: "h_breezedace", name: "Breeze Dace", emoji: "🐟", tier: 0, pts: 72, xp: 120 },
  { id: "h_dewminnow", name: "Dew Minnow", emoji: "🐟", tier: 0, pts: 60, xp: 100 },
  { id: "h_dewguppy", name: "Dew Guppy", emoji: "🐟", tier: 0, pts: 62, xp: 104 },
  { id: "h_dewtetra", name: "Dew Tetra", emoji: "🐟", tier: 0, pts: 65, xp: 108 },
  { id: "h_dewsmelt", name: "Dew Smelt", emoji: "🐟", tier: 0, pts: 67, xp: 112 },
  { id: "h_dewdace", name: "Dew Dace", emoji: "🐟", tier: 0, pts: 70, xp: 116 },
  { id: "h_silverperch", name: "Silver Perch", emoji: "🐠", tier: 1, pts: 120, xp: 200 },
  { id: "h_silverrudd", name: "Silver Rudd", emoji: "🐠", tier: 1, pts: 125, xp: 208 },
  { id: "h_silverbream", name: "Silver Bream", emoji: "🐠", tier: 1, pts: 130, xp: 216 },
  { id: "h_silverroach", name: "Silver Roach", emoji: "🐠", tier: 1, pts: 134, xp: 224 },
  { id: "h_silverchub", name: "Silver Chub", emoji: "🐠", tier: 1, pts: 139, xp: 232 },
  { id: "h_choirperch", name: "Choir Perch", emoji: "🐠", tier: 1, pts: 144, xp: 240 },
  { id: "h_choirrudd", name: "Choir Rudd", emoji: "🐠", tier: 1, pts: 120, xp: 200 },
  { id: "h_choirbream", name: "Choir Bream", emoji: "🐠", tier: 1, pts: 125, xp: 208 },
  { id: "h_choirroach", name: "Choir Roach", emoji: "🐠", tier: 1, pts: 130, xp: 216 },
  { id: "h_choirchub", name: "Choir Chub", emoji: "🐠", tier: 1, pts: 134, xp: 224 },
  { id: "h_harpperch", name: "Harp Perch", emoji: "🐠", tier: 1, pts: 139, xp: 232 },
  { id: "h_harprudd", name: "Harp Rudd", emoji: "🐠", tier: 1, pts: 144, xp: 240 },
  { id: "h_harpbream", name: "Harp Bream", emoji: "🐠", tier: 1, pts: 120, xp: 200 },
  { id: "h_harproach", name: "Harp Roach", emoji: "🐠", tier: 1, pts: 125, xp: 208 },
  { id: "h_harpchub", name: "Harp Chub", emoji: "🐠", tier: 1, pts: 130, xp: 216 },
  { id: "h_larkperch", name: "Lark Perch", emoji: "🐠", tier: 1, pts: 134, xp: 224 },
  { id: "h_larkrudd", name: "Lark Rudd", emoji: "🐠", tier: 1, pts: 139, xp: 232 },
  { id: "h_larkbream", name: "Lark Bream", emoji: "🐠", tier: 1, pts: 144, xp: 240 },
  { id: "h_larkroach", name: "Lark Roach", emoji: "🐠", tier: 1, pts: 120, xp: 200 },
  { id: "h_larkchub", name: "Lark Chub", emoji: "🐠", tier: 1, pts: 125, xp: 208 },
  { id: "h_morningperch", name: "Morning Perch", emoji: "🐠", tier: 1, pts: 130, xp: 216 },
  { id: "h_morningrudd", name: "Morning Rudd", emoji: "🐠", tier: 1, pts: 134, xp: 224 },
  { id: "h_morningbream", name: "Morning Bream", emoji: "🐠", tier: 1, pts: 139, xp: 232 },
  { id: "h_morningroach", name: "Morning Roach", emoji: "🐠", tier: 1, pts: 144, xp: 240 },
  { id: "h_morningchub", name: "Morning Chub", emoji: "🐠", tier: 1, pts: 120, xp: 200 },
  { id: "h_gildedtrout", name: "Gilded Trout", emoji: "🐠", tier: 2, pts: 260, xp: 430 },
  { id: "h_gildedgrayling", name: "Gilded Grayling", emoji: "🐠", tier: 2, pts: 270, xp: 447 },
  { id: "h_gildedchar", name: "Gilded Char", emoji: "🐠", tier: 2, pts: 281, xp: 464 },
  { id: "h_gildedcarp", name: "Gilded Carp", emoji: "🐠", tier: 2, pts: 291, xp: 482 },
  { id: "h_gildedtench", name: "Gilded Tench", emoji: "🐠", tier: 2, pts: 302, xp: 499 },
  { id: "h_gildedbarbel", name: "Gilded Barbel", emoji: "🐠", tier: 2, pts: 312, xp: 516 },
  { id: "h_halotrout", name: "Halo Trout", emoji: "🐠", tier: 2, pts: 260, xp: 430 },
  { id: "h_halograyling", name: "Halo Grayling", emoji: "🐠", tier: 2, pts: 270, xp: 447 },
  { id: "h_halochar", name: "Halo Char", emoji: "🐠", tier: 2, pts: 281, xp: 464 },
  { id: "h_halocarp", name: "Halo Carp", emoji: "🐠", tier: 2, pts: 291, xp: 482 },
  { id: "h_halotench", name: "Halo Tench", emoji: "🐠", tier: 2, pts: 302, xp: 499 },
  { id: "h_halobarbel", name: "Halo Barbel", emoji: "🐠", tier: 2, pts: 312, xp: 516 },
  { id: "h_lumentrout", name: "Lumen Trout", emoji: "🐠", tier: 2, pts: 260, xp: 430 },
  { id: "h_lumengrayling", name: "Lumen Grayling", emoji: "🐠", tier: 2, pts: 270, xp: 447 },
  { id: "h_lumenchar", name: "Lumen Char", emoji: "🐠", tier: 2, pts: 281, xp: 464 },
  { id: "h_lumencarp", name: "Lumen Carp", emoji: "🐠", tier: 2, pts: 291, xp: 482 },
  { id: "h_lumentench", name: "Lumen Tench", emoji: "🐠", tier: 2, pts: 302, xp: 499 },
  { id: "h_lumenbarbel", name: "Lumen Barbel", emoji: "🐠", tier: 2, pts: 312, xp: 516 },
  { id: "h_seraphkoi", name: "Seraph Koi", emoji: "🐡", tier: 3, pts: 600, xp: 1000 },
  { id: "h_seraphsalmon", name: "Seraph Salmon", emoji: "🐡", tier: 3, pts: 624, xp: 1040 },
  { id: "h_seraphpike", name: "Seraph Pike", emoji: "🐡", tier: 3, pts: 648, xp: 1080 },
  { id: "h_seraphzander", name: "Seraph Zander", emoji: "🐡", tier: 3, pts: 672, xp: 1120 },
  { id: "h_cherubkoi", name: "Cherub Koi", emoji: "🐡", tier: 3, pts: 696, xp: 1160 },
  { id: "h_cherubsalmon", name: "Cherub Salmon", emoji: "🐡", tier: 3, pts: 720, xp: 1200 },
  { id: "h_cherubpike", name: "Cherub Pike", emoji: "🐡", tier: 3, pts: 600, xp: 1000 },
  { id: "h_cherubzander", name: "Cherub Zander", emoji: "🐡", tier: 3, pts: 624, xp: 1040 },
  { id: "h_zephyrkoi", name: "Zephyr Koi", emoji: "🐡", tier: 3, pts: 648, xp: 1080 },
  { id: "h_zephyrsalmon", name: "Zephyr Salmon", emoji: "🐡", tier: 3, pts: 672, xp: 1120 },
  { id: "h_zephyrpike", name: "Zephyr Pike", emoji: "🐡", tier: 3, pts: 696, xp: 1160 },
  { id: "h_zephyrzander", name: "Zephyr Zander", emoji: "🐡", tier: 3, pts: 720, xp: 1200 },
  { id: "h_archangelsturgeon", name: "Archangel Sturgeon", emoji: "🐟", tier: 4, pts: 2000, xp: 3200 },
  { id: "h_sunrisearapaima", name: "Sunrise Arapaima", emoji: "🐋", tier: 4, pts: 2100, xp: 3360 },
  { id: "h_pearlygar", name: "Pearly Gar", emoji: "🐟", tier: 4, pts: 2200, xp: 3520 },
  { id: "h_thunderheadmahseer", name: "Thunderhead Mahseer", emoji: "🐋", tier: 4, pts: 2300, xp: 3680 },
  { id: "h_starfallpaddlefish", name: "Starfall Paddlefish", emoji: "🐟", tier: 4, pts: 2400, xp: 3840 },
  { id: "h_glorytaimen", name: "Glory Taimen", emoji: "🐋", tier: 4, pts: 2500, xp: 4000 },
  { id: "h_eternalcoelacanth", name: "Eternal Coelacanth", emoji: "✨", tier: 5, pts: 6000, xp: 9500 },
  { id: "h_celestialsunfish", name: "Celestial Sunfish", emoji: "✨", tier: 5, pts: 6480, xp: 10260 },
  { id: "h_morningstarmanta", name: "Morningstar Manta", emoji: "✨", tier: 5, pts: 6960, xp: 11020 },
  { id: "h_halooarfish", name: "Halo Oarfish", emoji: "✨", tier: 5, pts: 7440, xp: 11780 },
]);
// The Heavenly Fish Book is its own book (nothing in it counts towards the sea's book or Exotic collection), and
// its pages pay the same as the sea book's pages (shared/fish.js FISH_BOOK_REWARDS / FISH_BOOK_COMPLETE).
export const HEAVEN_BOOK_REWARDS = Object.freeze([
  { points: 2000, xp: 2000, doubloons: 0 }, { points: 3000, xp: 3000, doubloons: 0 }, { points: 5000, xp: 5000, doubloons: 10 },
  { points: 8000, xp: 8000, doubloons: 20 }, { points: 15000, xp: 15000, doubloons: 40 }, { points: 25000, xp: 25000, doubloons: 75 },
]);
export const HEAVEN_BOOK_COMPLETE = Object.freeze({ points: 50000, xp: 50000, doubloons: 150 });

// ---- heavenly Exotics: a collection of their own (the sea's six can all be had without ever coming up here).
// Three are hooked from a boat in Heaven (same odds as the sea: 0.1% of fish, 0.2% on an Exotic boat); the other three
// only come out of the hold of one of Heaven's own ships when you sink it (one each: raider, trawler, navy).
// Each one docked pays the same as a sea Exotic; all six pays the same as the sea's collection.
export const HEAVEN_EXOTICS = Object.freeze([
  { id: "hx_seraphray", name: "Seraph Ray", emoji: "🪽", from: "rod" },
  { id: "hx_haloeel", name: "Halo Eel", emoji: "😇", from: "rod" },
  { id: "hx_sunwhale", name: "Sunrise Whale", emoji: "🐋", from: "rod" },
  { id: "hx_brimstoneshark", name: "Brimstone Shark", emoji: "🦈", from: "npcPirate" },
  { id: "hx_cloudkoi", name: "Cloud Koi", emoji: "🎏", from: "npcFisher" },
  { id: "hx_admiralmarlin", name: "Admiral Marlin", emoji: "🗡️", from: "npcMarine" },
]);
export const HEAVEN_EXOTIC_NPC_CHANCE = 0.01; // per heavenly ship (raider, trawler or navy)
// Heaven's own ships: the same as the sea's, in heavenly colours.
export const HEAVEN_NPC = Object.freeze({ npcPirate: { name: "Seraphic Raider" }, npcFisher: { name: "Cloud Trawler" }, npcMarine: { name: "Heavenly Navy" } }); // as many of each as on the sea below (NPC_LIMITS)
// Deeper water, rarer fish (like the sea): no Legendary or Mythical in the shallows, half as many in medium water
// (the lake counts as medium), the full odds out deep.
export const HEAVEN_DEPTH_RARE = Object.freeze({ shallow: 0, medium: 0.5, deep: 1 });
export function rollHeavenFish(random = Math.random, depth = "medium") {
  const rare = HEAVEN_DEPTH_RARE[depth] ?? 0.5, weights = HEAVEN_TIER_WEIGHTS.map((w, t) => (t >= 4 ? w * rare : w));
  const total = weights.reduce((a, b) => a + b, 0);
  let x = Math.max(0, Math.min(0.999999, Number(random()) || 0)) * total, tier = 0;
  for (let t = 0; t < weights.length; t++) { if (weights[t] > 0 && x < weights[t]) { tier = t; break; } x -= weights[t]; tier = weights[t] > 0 ? t : tier; }
  const pool = HEAVEN_FISH.map((f, i) => [f, i]).filter(([f]) => f.tier === tier);
  return pool[Math.min(pool.length - 1, Math.floor(Math.max(0, Math.min(0.999999, Number(random()) || 0)) * pool.length))][1];
}

// ---- Bob
export const BOB_GHOST_LINE = "Tell my son I love him.";
export const BOB_KID_LINE = "Thank you.";
