// v52 Rebirth. Shared by the server and the page (keep both copies identical).
//
// You can rebirth once every main upgrade is maxed and you're level 50 or higher. It takes you back to level 1,
// resets every main upgrade, your skill and Ultra upgrades, your Eldritch tokens and token abilities, and you lose
// any title or Sword of Life / Death you hold. In return:
//   each rebirth (up to 4): +10% XP, and Quick Hands, Power Strike and Extra Health go one main level higher
//   rebirth 1: paint your own ship flag
//   rebirth 2: Reborn Isle, with three sea ability packs (once a day each)
//   rebirth 3: Critical Hit and Dodge
//   rebirth 4: Critical Hit and Dodge levels 4 to 6 (Devil and Angel Cubes)
// Rebirths past 4 give nothing extra, they just count on the leaderboard.

export const REBIRTH_MIN_LEVEL = 50;
export const REBIRTH_BONUS_MAX = 4;
export const REBIRTH_XP_BONUS = 0.1; // per rebirth, up to 4
export const REBIRTH_UNLOCKS = Object.freeze({ flag: 1, isle: 2, crit: 3, critHigh: 4 });

export const rebirthsOf = (power) => Math.max(0, Math.floor(Number(power?.rebirths) || 0));
export const rebirthBonus = (power) => Math.min(REBIRTH_BONUS_MAX, rebirthsOf(power));
export const rebirthXpMult = (power) => 1 + REBIRTH_XP_BONUS * rebirthBonus(power);

// Main upgrades that get an extra level per rebirth. Range, Player Speed and Quick Recovery don't.
export const REBIRTH_MAIN_IDS = Object.freeze(["cooldown", "damage", "health"]);
export const BASE_MAIN_MAX = 6;
// Levels 7 to 10: effect units (level 6 is 40), points and Elite Cubes of the upgrade's own kind.
export const EXTRA_MAIN_UNITS = Object.freeze([50, 62, 76, 92]);
export const EXTRA_MAIN_POINTS = Object.freeze([400, 560, 780, 1100]);
export const EXTRA_MAIN_CUBES = Object.freeze([8, 12, 16, 24]);
export function mainMaxFor(power, id) {
  if (id === "respawn") return 10;
  return BASE_MAIN_MAX + (REBIRTH_MAIN_IDS.includes(id) ? rebirthBonus(power) : 0);
}

// Critical Hit: your sword hits sometimes land for a lot more. Dodge: hits on you sometimes do less.
// Level 0 is what you get when it unlocks; levels 1-3 cost points, 4-6 (rebirth 4) also need Devil / Angel Cubes.
export const CRIT = Object.freeze({ mult: 5, chance: 0.05, multPer: 0.5, chancePer: 0.025 });
export const DODGE = Object.freeze({ cut: 0.10, chance: 0.05, cutPer: 0.05, chancePer: 0.025 });
export const CRIT_DODGE_MAX = 6;
export const CRIT_DODGE_POINTS = Object.freeze([5000, 10000, 20000, 40000, 80000, 160000]);
export const CRIT_DODGE_CUBES = Object.freeze([0, 0, 0, 1, 2, 4]);
export const critStats = (level) => ({ mult: CRIT.mult + CRIT.multPer * level, chance: CRIT.chance + CRIT.chancePer * level });
export const dodgeStats = (level) => ({ cut: DODGE.cut + DODGE.cutPer * level, chance: DODGE.chance + DODGE.chancePer * level });
export function critDodgeMaxFor(power) {
  const r = rebirthsOf(power);
  return r >= REBIRTH_UNLOCKS.critHigh ? 6 : r >= REBIRTH_UNLOCKS.crit ? 3 : 0;
}

// Painted flags: 12 x 8 pixels, one hex digit (a colour from this palette) per pixel, row by row.
export const FLAG_W = 12, FLAG_H = 8;
export const FLAG_PALETTE = Object.freeze(["#ffffff", "#111111", "#e53935", "#fb8c00", "#fdd835", "#43a047", "#1e88e5", "#8e24aa",
  "#f48fb1", "#6d4c41", "#9e9e9e", "#00acc1", "#7cb342", "#3949ab", "#ffccbc", "#263238"]);
export const cleanFlagArt = (v) => (typeof v === "string" && /^[0-9a-f]{96}$/.test(v) ? v : null);

// Reborn Isle: three sea ability packs. Each can be opened once a day for 100 doubloons and 10,000 points.
// One sea ability is equipped at a time and it only works for the captain of their own ship (press G).
export const SEA_PACK_COST = Object.freeze({ doubloons: 100, points: 10000 });
export const SEA_RARITY_WEIGHTS = Object.freeze({ common: 60, rare: 28, legendary: 10, mythical: 2 });
export const SEA_PACKS = Object.freeze({
  tide: { name: "Tide Pack", icon: "🌊", abilities: ["surge", "slipstream", "tidalLeap", "riptide"] },
  broadside: { name: "Broadside Pack", icon: "💣", abilities: ["quickLoad", "chainShot", "fireBarrels", "krakensGrip"] },
  harbour: { name: "Harbour Pack", icon: "⚓", abilities: ["patchKit", "ironHull", "lifeboatDrill", "stormWard"] },
});
export const SEA_ABILITIES = Object.freeze({
  surge: { name: "Surge", pack: "tide", rarity: "common", icon: "💨", cooldown: 25000, desc: "Your ship goes 40% faster for 4 seconds." },
  slipstream: { name: "Slipstream", pack: "tide", rarity: "rare", icon: "🫧", cooldown: 60000, desc: "Waves pass straight through your ship for 20 seconds." },
  tidalLeap: { name: "Tidal Leap", pack: "tide", rarity: "legendary", icon: "🐬", cooldown: 40000, desc: "Your ship jumps forward up to 260 px. It stops short of land." },
  riptide: { name: "Riptide", pack: "tide", rarity: "mythical", icon: "🌀", cooldown: 90000, desc: "70% faster for 8 seconds, and waves can't touch you while it lasts." },
  quickLoad: { name: "Quick Load", pack: "broadside", rarity: "common", icon: "🧨", cooldown: 20000, desc: "Every cannon on your ship is reloaded straight away." },
  chainShot: { name: "Chain Shot", pack: "broadside", rarity: "rare", icon: "⛓️", cooldown: 35000, desc: "The next cannonball fired from your ship in 10 seconds slows the ship it hits to half speed for 4 seconds." },
  fireBarrels: { name: "Fire Barrels", pack: "broadside", rarity: "legendary", icon: "🛢️", cooldown: 45000, desc: "Three cannonballs fly out of the bow in a fan." },
  krakensGrip: { name: "Kraken's Grip", pack: "broadside", rarity: "mythical", icon: "🐙", cooldown: 100000, desc: "Enemy ships within 420 px are held still for 3 seconds and lose 8% of their hull." },
  patchKit: { name: "Patch Kit", pack: "harbour", rarity: "common", icon: "🩹", cooldown: 45000, desc: "Repairs 10% of your hull." },
  ironHull: { name: "Iron Hull", pack: "harbour", rarity: "rare", icon: "🛡️", cooldown: 50000, desc: "Your ship takes 40% less damage for 6 seconds." },
  lifeboatDrill: { name: "Lifeboat Drill", pack: "harbour", rarity: "legendary", icon: "🛟", cooldown: 70000, desc: "Repairs 30% of your hull over 6 seconds." },
  stormWard: { name: "Storm Ward", pack: "harbour", rarity: "mythical", icon: "⛈️", cooldown: 110000, desc: "Your ship takes no damage at all for 4 seconds." },
});
export function rollSeaPack(packId, random = Math.random) {
  const pack = SEA_PACKS[packId];
  if (!pack) return null;
  const rows = pack.abilities.map((id) => [id, SEA_RARITY_WEIGHTS[SEA_ABILITIES[id].rarity] || 0]);
  const total = rows.reduce((a, [, w]) => a + w, 0);
  let x = Math.max(0, Math.min(0.999999, Number(random()) || 0)) * total;
  for (const [id, w] of rows) { if (x < w) return id; x -= w; }
  return rows.at(-1)[0];
}
