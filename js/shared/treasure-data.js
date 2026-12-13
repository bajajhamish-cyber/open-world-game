// ============================================================================
// SHARED TREASURE DATA (v50). The copy in site/js/shared and the copy in
// server/src/shared MUST stay identical. The server rolls every chest; the
// client uses this for names, colours and prices.
// ============================================================================

// Chest tiers, decided when a chest surfaces. Rewards are deliberately modest: at most one chest exists
// at a time and a new one surfaces every 5 minutes (≤ 12 an hour for the WHOLE server).
export const CHEST_TIERS = Object.freeze({
  wooden: { name: "Wooden Chest", chance: 0.70, color: "#b07a45", doubloons: [8, 15],  cosmetic: 0.08, ship: 0,    fragment: 0 },
  golden: { name: "Golden Chest", chance: 0.25, color: "#ffd166", doubloons: [25, 40], cosmetic: 0.25, ship: 0.03, fragment: 0.01 },
  cursed: { name: "Cursed Chest", chance: 0.05, color: "#b25cff", doubloons: [60, 90], cosmetic: 0.40, ship: 0.08, fragment: 0.01 },
});
export const CHEST_TIER_IDS = Object.freeze(Object.keys(CHEST_TIERS));

// Shipwright: permanent upgrades on ONE ship (they stay with it, even if it's traded). Max level 3 each.
export const SHIP_UPGRADES = Object.freeze({
  hull:    { name: "Hull plating", icon: "🛡️", per: "+10% hull, −2% speed (heavier)" },
  sails:   { name: "Sails",        icon: "⛵", per: "+5% top speed" },
  hold:    { name: "Hold",         icon: "🐟", per: "+10% catch value" },
  cannons: { name: "Cannons",      icon: "💣", per: "+10% cannon damage" },
});
export const SHIP_UPGRADE_COST = Object.freeze([20, 45, 90]); // doubloons for level 1, 2, 3

// Chest-only cosmetics. `w` = relative drop weight inside a chest's cosmetic roll.
export const SHIP_COSMETICS = Object.freeze({
  sail_crimson:  { slot: "sail", name: "Crimson Sails",   w: 14, a: "#c0262d", b: "#ff6b6b" },
  sail_midnight: { slot: "sail", name: "Midnight Sails",  w: 14, a: "#16203a", b: "#3b4c7a" },
  sail_emerald:  { slot: "sail", name: "Emerald Sails",   w: 12, a: "#1f8a4c", b: "#6ee7a0" },
  sail_sunset:   { slot: "sail", name: "Sunset Sails",    w: 10, a: "#ff7a3d", b: "#ffd166" },
  sail_stripes:  { slot: "sail", name: "Striped Sails",   w: 10, a: "#ffffff", b: "#d03b3b", pattern: "stripes" },
  sail_checker:  { slot: "sail", name: "Checkered Sails", w: 8,  a: "#111111", b: "#f2f2f2", pattern: "checker" },
  sail_skull:    { slot: "sail", name: "Skull Sails",     w: 6,  a: "#141414", b: "#f5f5f5", pattern: "skull" },
  sail_starry:   { slot: "sail", name: "Starry Sails",    w: 4,  a: "#1b1446", b: "#ffe9a8", pattern: "stars" },
  flag_jolly:    { slot: "flag", name: "Jolly Roger",     w: 14, a: "#111111", b: "#ffffff" },
  flag_rainbow:  { slot: "flag", name: "Rainbow Flag",    w: 10, a: "#ff5d5d", b: "#5fb4ff", pattern: "rainbow" },
  flag_crown:    { slot: "flag", name: "Crown Banner",    w: 7,  a: "#5a2f8a", b: "#ffd166" },
  flag_bolt:     { slot: "flag", name: "Lightning Flag",  w: 7,  a: "#1f3b6e", b: "#ffe066" },
  flag_kraken:   { slot: "flag", name: "Kraken Flag",     w: 4,  a: "#0f3b2e", b: "#7dffb8" },
  wake_sparkle:  { slot: "wake", name: "Sparkle Wake",    w: 10, a: "#fff6c2", b: "#ffd166" },
  wake_bubbles:  { slot: "wake", name: "Bubble Wake",     w: 10, a: "#d7f3ff", b: "#8fd3ff" },
  wake_ember:    { slot: "wake", name: "Ember Wake",      w: 6,  a: "#ffb07a", b: "#ff6b3d" },
  wake_rainbow:  { slot: "wake", name: "Rainbow Wake",    w: 3,  a: "#ff5d5d", b: "#7dffb8", pattern: "rainbow" },
});
export const SHIP_COSMETIC_LIST = Object.freeze(Object.keys(SHIP_COSMETICS));
export const CHEST_SHIPS = Object.freeze(["ghost", "kraken"]); // chest-only ships

export const MAP_FRAGMENTS_NEEDED = 4;
export const GRAND_TREASURE = Object.freeze({ doubloons: 150, points: 25_000 }); // + a guaranteed chest-only ship

export function rollChestTier(random = Math.random) {
  let x = Math.max(0, Math.min(0.999999, Number(random()) || 0));
  for (const id of CHEST_TIER_IDS) { if (x < CHEST_TIERS[id].chance) return id; x -= CHEST_TIERS[id].chance; }
  return "wooden";
}
export function rollCosmetic(random = Math.random) {
  const total = SHIP_COSMETIC_LIST.reduce((a, id) => a + SHIP_COSMETICS[id].w, 0);
  let x = Math.max(0, Math.min(0.999999, Number(random()) || 0)) * total;
  for (const id of SHIP_COSMETIC_LIST) { x -= SHIP_COSMETICS[id].w; if (x < 0) return id; }
  return SHIP_COSMETIC_LIST[0];
}
