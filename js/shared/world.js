// ============================================================================
// SHARED WORLD CODE
// The website and the server both run this exact file, so they always agree on
// where every tree, rock, building and path is. The copy in site/js/shared and
// the copy in server/src/shared MUST stay identical.
// ============================================================================

// Bumped on every release that changes how the server and the page talk. A page with a different build
// hard-refreshes itself (re-downloading every file past the browser cache) before it plays.
export const GAME_BUILD = 5045;
export const WORLD_VERSION = 36; // v50: the island now sits in an open sea (hidden until an admin reveals it)
// ---- levels (from XP) ------------------------------------------------------------
// Total XP needed to REACH a level. Going from level k to k+1 costs 200 x k, and that cost DOUBLES every 20 levels
// on top (x2 from level 21, x4 from 41, x8 from 61...). Level 2 = 200, level 3 = 600, level 21 = 42,000,
// level 41 = 286,000, level 100 = 8,822,000... Levels are always worked out from XP, so everyone's level follows the curve.
export const LEVEL_STEP_BASE = 200, LEVEL_DOUBLE_EVERY = 20;
export const levelStepCost = (k) => LEVEL_STEP_BASE * k * 2 ** Math.floor((k - 1) / LEVEL_DOUBLE_EVERY); // k -> k+1
const XP_TABLE = [0, 0];
for (let L = 2; L <= 640; L++) XP_TABLE[L] = XP_TABLE[L - 1] + levelStepCost(L - 1);
export function xpForLevel(L) {
  L = Math.floor(Number(L) || 0);
  if (L <= 1) return 0;
  if (L < XP_TABLE.length) return XP_TABLE[L];
  let t = XP_TABLE[XP_TABLE.length - 1];
  for (let k = XP_TABLE.length - 1; k < L; k++) t += levelStepCost(k);
  return t;
}
export function levelOf(xp) {
  const total = Math.max(0, Number(xp) || 0);
  if (total >= XP_TABLE[XP_TABLE.length - 1]) { let L = XP_TABLE.length - 1; while (total >= xpForLevel(L + 1)) L++; return L; }
  let lo = 1, hi = XP_TABLE.length - 1; // largest L with XP_TABLE[L] <= total
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (XP_TABLE[mid] <= total) lo = mid; else hi = mid - 1; }
  return lo;
}

export const WORLD_SEED = 1337;

export const TILE = 32; // pixels per tile
// v50: the original 140x140 island is placed inside a sea. Every island coordinate is
// shifted by (ISLAND_X, ISLAND_Y) tiles; the Caverns block sits past the eastern sea.
export const ISLAND_X = 60, ISLAND_Y = 60;
export const MAIN_MAP_W = 140; // island width (tiles)
export const ISLAND_H = 140;   // island height (tiles)
export const ISLAND = Object.freeze({ x0: ISLAND_X, y0: ISLAND_Y, w: MAIN_MAP_W, h: ISLAND_H });
// v50: the Elder Worldbreaker's arena in the middle of the island. It only exists while it's summoned: it can't
// leave the ring, can't hit anyone outside it, and only goes after people who step in. Walk in to fight it.
export const WB_ARENA = Object.freeze({ x: (ISLAND_X + 70) * 32, y: (ISLAND_Y + 70) * 32, r: 18 * 32 });
export const insideWbArena = (x, y, pad = 0) => Math.hypot(x - WB_ARENA.x, y - WB_ARENA.y) <= WB_ARENA.r + pad;
// Walking into the ring while it's summoned seals you in (like an elite arena) until it's beaten or you fall.
export const WB_ARENA_ENTER_RADIUS = WB_ARENA.r - 2 * 32, WB_ARENA_LOCK_RADIUS = WB_ARENA.r - 12;
export const SEA = Object.freeze({ x0: 0, y0: 0, w: 380, h: 260 }); // the open sea, island included
export const CAVE_BLOCK_X = SEA.w; // first column of the isolated Caverns rock block
export const CAVE_BLOCK_END = 540; // first column past the Caverns block
export const MAP_W = 680; // sea + the isolated Eldritch Caverns region (v50: widened) + Heaven (v53)
// v50 Caverns revamp: the Caverns are a 150x150-tile underground map (4x the old one) whose top-left tile is
// (CAVE_X0, CAVE_Y0). Everything below is laid out in cave-local tiles (0..149) and converted with cx()/cy().
const CAVE_X0 = 386, CAVE_Y0 = 55, CAVE_W = 150, CAVE_H = 150;
const cx = (lx) => (CAVE_X0 + lx) * TILE, cy = (ly) => (CAVE_Y0 + ly) * TILE;
export const MAP_H = 260;
const OX = ISLAND_X, OY = ISLAND_Y;

export const STEP = 1 / 60; // one movement step = 1/60 s (client and server)
export const SPEED = 170; // pixels per second
export const RADIUS = 11; // player collision half-size in pixels
export const MAX_HP = 20;

// ---- combat ------------------------------------------------------------------
// Ranges are measured from the attacker's centre to the nearest edge of the target.
export const E_RANGE = 60;          // E: swing reach, pixels
export const E_ARC = 120;           // E: swing width in degrees, centred on the way you face
export const E_DAMAGE = 2;
export const E_COOLDOWN_MS = 2000;
export const E_ACTIVE_MS = 800;     // how long Slash stays active and blocks incoming Q jabs
export const Q_RANGE = 165;         // Q: jab reach, pixels (was 300, now 45% shorter)
export const Q_ANGLE = 10;          // Q: beam width in degrees, centred on the way you face
export const Q_DAMAGE = 5;
export const Q_COOLDOWN_MS = 2000;
export const WINDUP_MS = 500;       // red warning flash before E or Q lands (damage happens after it)  // separate from E's cooldown

export const T = {
  GRASS: 0, PATH: 1, ROAD: 2, TREE: 3, ROCK: 4, BUILDING: 5, FOUNTAIN: 6,
  SHOP: 7, SHOP_DOOR: 8, POWER_HUB: 9, POWER_DOOR: 10, TRADE_HUB: 11, TRADE_DOOR: 12,
  ARENA_FLOOR: 13, ARENA_RING: 14, ARENA_PILLAR: 15, CAVE_FLOOR: 16, CAVE_WALL: 17,
  // v50 sea
  WATER: 18, DEEP: 19, SAND: 20, PIER: 21, PALM: 22, STALL: 23, NULL_FLOOR: 24,
  // v50 Caverns revamp (all solid)
  CAVE_POOL: 25, CAVE_CRYSTAL: 26, CAVE_MUSHROOM: 27,
  // v50 the Murk: black water under the Caverns (shallow-ish near the dock, the deep murk out west)
  MURKY: 28, MURKY_DEEP: 29,
  // v53 Heaven: cloud ground, open sky (the edge of the world), cloud pillars, the heavenly lake, golden paths,
  // the arena floors and the pearly gates (here and on Gate Isle)
  CLOUD: 30, SKY: 31, CLOUD_PILLAR: 32, HEAVEN_LAKE: 33, GOLD_PATH: 34, HALO_FLOOR: 35, HEAVEN_GATE: 36,
  HEAVEN_DEEP: 37, // the open heavenly sea (HEAVEN_LAKE is its shallow water: the lake and along the cloud's shore)
};
export const isWaterTile = (t) => t === 18 || t === 19 || t === 28 || t === 29;
export const isMurkyTile = (t) => t === 28 || t === 29;
// Only obstacle/building tiles block movement; arena floors and rings are walkable.

export const BUILDING_COLORS = 6;
export const CITY_SIZE = 32; // tiles
export const CITIES = [
  { name: "Ashford", x: OX + 18, y: OY + 18 },
  { name: "Brightwater", x: OX + 104, y: OY + 18 },
  { name: "Stonebridge", x: OX + 61, y: OY + 96 },
];

// Five fixed mini-boss arenas in the wilderness. Coordinates are tile coordinates;
// both client and server use these exact locations. Each elite respawns at its own lair.
export const ELITE_ARENA_ENTER_RADIUS = 8.25 * TILE;
export const ELITE_ARENA_LOCK_RADIUS = 9.5 * TILE;

export const ELITE_LAIRS = Object.freeze([
  { id: "ravager", name: "Ravager", arena: "Ashen Pit", x: OX + 25, y: OY + 76, hue: 8, accent: "#f05b45" },
  { id: "spellguard", name: "Spellguard", arena: "Runebound Sanctum", x: OX + 114, y: OY + 75, hue: 270, accent: "#b98bff" },
  { id: "veteran", name: "Veteran", arena: "Champion's Ring", x: OX + 42, y: OY + 115, hue: 38, accent: "#f0c36b" },
  { id: "windrunner", name: "Windrunner", arena: "Tempest Circuit", x: OX + 112, y: OY + 116, hue: 188, accent: "#5de5ed" },
  { id: "stonebreaker", name: "Stonebreaker", arena: "Broken Crown Arena", x: OX + 42, y: OY + 62, hue: 25, accent: "#c79a70" },
]);

// ---- the shop ----------------------------------------------------------------
// One enterable building: the Clap Shop, in Ashford (first city), in the city block east of the
// fountain plaza. It is 6 x 5 tiles and its two-tile door faces south onto a small courtyard.
// Walk up to the door and press F (or tap Enter) to go in. All numbers are derived from CITIES.
export const SHOP = (() => {
  const c = CITIES[0], bx = 2, by = 1;                // city block (column 2, row 1)
  const x0 = c.x + bx * 10 + 2 + 1, y0 = c.y + by * 10 + 2 + 1;
  const w = 6, h = 5;
  const doorTx = x0 + 2, doorTy = y0 + h - 1;         // left tile of the 2-tile door
  return {
    name: "Clap Shop", city: c.name,
    x0, y0, w, h, doorTx, doorTy,
    doorX: (doorTx + 1) * TILE, doorY: (doorTy + 0.5) * TILE, // centre of the door, in pixels
    range: 72,                                         // how close you must stand to go in (pixels)
    block: { x: c.x + bx * 10 + 2, y: c.y + by * 10 + 2 }, // top-left tile of the 8x8 block it sits in
  };
})();
// Is a player at (x, y) close enough to the door to enter? (the server checks this too)
export function nearShopDoor(x, y) {
  return Math.hypot(x - SHOP.doorX, y - SHOP.doorY) <= SHOP.range || nearDoorOf(HEAVEN_SHOPS.clap, x, y);
}

// The Power Plaza is deliberately in Brightwater, a different city from the Clap Shop.
export const POWER_HUB = (() => {
  const c = CITIES[1], bx = 0, by = 1;
  const x0 = c.x + bx * 10 + 2 + 1, y0 = c.y + by * 10 + 2 + 1;
  const w = 6, h = 5;
  const doorTx = x0 + 2, doorTy = y0 + h - 1;
  return {
    name: "Power Plaza", city: c.name,
    x0, y0, w, h, doorTx, doorTy,
    doorX: (doorTx + 1) * TILE, doorY: (doorTy + 0.5) * TILE,
    range: 72,
    block: { x: c.x + bx * 10 + 2, y: c.y + by * 10 + 2 },
  };
})();
export function nearPowerHubDoor(x, y) {
  return Math.hypot(x - POWER_HUB.doorX, y - POWER_HUB.doorY) <= POWER_HUB.range || nearDoorOf(HEAVEN_SHOPS.power, x, y);
}

// The Friends & Trading Plaza uses the final untouched city, Stonebridge.
export const TRADE_HUB = (() => {
  const c = CITIES[2], bx = 1, by = 0;
  const x0 = c.x + bx * 10 + 2 + 1, y0 = c.y + by * 10 + 2 + 1;
  const w = 6, h = 5;
  const doorTx = x0 + 2, doorTy = y0 + h - 1;
  return {
    name: "Friends & Trading Plaza", city: c.name,
    x0, y0, w, h, doorTx, doorTy,
    doorX: (doorTx + 1) * TILE, doorY: (doorTy + 0.5) * TILE,
    range: 72,
    block: { x: c.x + bx * 10 + 2, y: c.y + by * 10 + 2 },
  };
})();
export function nearTradeHubDoor(x, y) {
  return Math.hypot(x - TRADE_HUB.doorX, y - TRADE_HUB.doorY) <= TRADE_HUB.range || nearDoorOf(HEAVEN_SHOPS.trade, x, y);
}

// The natural cave mouth replaces the old Eldritch Keeper/Vault location in the
// overworld. Pressing F here teleports into the separate Caverns map.
export const TOKEN_CAVE = Object.freeze({ x0: OX + 63, y0: OY + 3, w: 14, h: 10, doorX: (OX + 70.5) * TILE, doorY: (OY + 12.5) * TILE,
  centerX: (OX + 70) * TILE, centerY: (OY + 8) * TILE, radius: 7 * TILE, entryRange: 76 });
// The Caverns are a separate map region inside the same Durable Object world
// grid. Coordinates are intentionally isolated from the surface map and are
// rendered with their own camera bounds and minimap.
// v50 release gate: until an admin reveals the sea, the Caverns keep their OLD (v49) layout, enemies and
// rules. Revealing the sea swaps in the rebuilt Caverns (setCaveRevamped). Both layouts share the same
// region, the same entrance and the same exit; the Keeper and Warden spots move, so CAVE_MAP is updated
// in place (every module reads it at call time).
export const caveState = { revamped: false };
export const caveRevamped = () => caveState.revamped;
const OLD_DX = 236, OLD_DY = 60; // where the v49 layout sits inside the (bigger) Caverns region
const ox = (lx) => (OLD_DX + lx) * TILE, oy = (ly) => (OLD_DY + ly) * TILE;
const NEW_SPOTS = { keeperX: cx(32.5), keeperY: cy(73.5), bossX: cx(130.5), bossY: cy(75.5) };
const OLD_SPOTS = { keeperX: ox(180), keeperY: oy(70), bossX: ox(207), bossY: oy(70) };
export const CAVE_MAP = {
  x0: CAVE_X0, y0: CAVE_Y0, w: CAVE_W, h: CAVE_H,
  entranceX: cx(6.5), entranceY: cy(75.5),
  exitX: cx(1.5), exitY: cy(75.5), exitRange: 78,
  ...OLD_SPOTS,
};
export const BOB_NPC = Object.freeze({ x: (CITIES[0].x + 10.5) * TILE, y: (CITIES[0].y + 20.5) * TILE, houseX: (CITIES[0].x + 6.5) * TILE, houseY: (CITIES[0].y + 24.5) * TILE });
// Named regions of the Caverns. `zone` is stored in each cave tile's variant (variant >> 2) so the page can
// tint the floor/walls per region and announce a region the first time you walk into it.
export const CAVE_ZONES = Object.freeze([
  { id: 0, name: "Hidden Grotto", blurb: "There's a spring here. Stand in it to heal." },
  { id: 1, name: "Keeper's Hollow", blurb: "Safe zone. Nothing can hurt you in here." },
  { id: 2, name: "Crystal Galleries", blurb: "Watch for shards from the Crawlers." },
  { id: 3, name: "Fungal Hollows", blurb: "Stay out of the spore clouds." },
  { id: 4, name: "Sunken Lake", blurb: "Lurkers hang around the shore." },
  { id: 5, name: "The Ossuary", blurb: "Brutes hit hard. Watch the ground." },
  { id: 6, name: "Warden's Arena", blurb: "Only people inside can fight him, and he can't leave." },
  { id: 7, name: "The Crossroads", blurb: "" },
]);
// Chambers: [local x, local y, radius, zone]. Tunnels: [x1, y1, x2, y2, half-width]. Both in cave-local tiles.
const CAVE_CHAMBERS = [
  [32, 75, 10, 1],                                  // Keeper's Hollow (a perfect circle: all of it is safe)
  [38, 36, 13, 2], [66, 22, 9, 2], [14, 30, 7, 2], [52, 57, 6, 2], [10, 55, 6, 2],       // Crystal Galleries
  [38, 114, 13, 3], [66, 128, 9, 3], [14, 120, 7, 3], [52, 93, 6, 3], [10, 95, 6, 3],    // Fungal Hollows
  [70, 75, 10, 7],                                  // the Crossroads
  [100, 34, 18, 4], [138, 45, 7, 4],                // Sunken Lake (a lake in the middle, a shore all round) + the Drowned Gallery
  [100, 116, 17, 5], [138, 106, 7, 5],              // the Ossuary + the Bone Gallery
  [82, 8, 4, 0], [82, 142, 4, 0], [128, 22, 5, 0], [128, 128, 5, 0], [6, 9, 4, 0], [6, 141, 4, 0], // hidden grottos
];
const CAVE_TUNNELS = [
  [0, 75, 22, 75, 3],                                   // the entrance tunnel (safe)
  [32, 66, 34, 47, 2.5], [32, 84, 34, 103, 2.5], [41, 75, 62, 75, 2.5], // out of the Hollow: north, south, east
  [27, 33, 19, 31, 2], [48, 30, 59, 25, 2.5], [74, 22, 86, 29, 2.5],    // Crystal Galleries -> Sunken Lake
  [27, 117, 19, 119, 2], [48, 120, 59, 125, 2.5], [74, 128, 87, 121, 2.5], // Fungal Hollows -> Ossuary
  [72, 67, 89, 47, 2.5], [72, 83, 89, 103, 2.5],        // Crossroads -> Lake, Crossroads -> Ossuary
  [78, 75, 117, 75, 2.5],                               // the approach to the Warden's Arena
  [70, 16, 82, 8, 1.5], [70, 134, 82, 142, 1.5], [114, 28, 128, 22, 1.5], [114, 122, 128, 128, 1.5], // secret ways
  [12, 25, 6, 10, 1.5], [12, 125, 6, 140, 1.5],
  [34, 56, 47, 57, 2], [57, 59, 64, 68, 2], [34, 94, 47, 93, 2], [57, 91, 64, 82, 2],   // side chambers off the Hollow's paths
  [14, 37, 11, 49, 2], [14, 113, 11, 101, 2],                                           // the far-west caves
  [116, 38, 132, 44, 2.5], [115, 112, 132, 106, 2.5],                                   // the Drowned and Bone Galleries
];
// The Warden's Arena: a walled circle with one gate (on the west). The Warden can never leave it, can only
// hurt people inside it, and only people inside it can hurt him.
export const WARDEN_ARENA = Object.freeze({ x: cx(130.5), y: cy(75.5), r: 14.6 * TILE, wallR: 16.5 * TILE }); // r covers the whole arena floor
export function insideWardenArena(x, y, pad = 0) { return Math.hypot(x - WARDEN_ARENA.x, y - WARDEN_ARENA.y) <= WARDEN_ARENA.r + pad; }
// Healing springs (one in every hidden grotto) and relic caches (one beside each spring).
export const CAVE_SPRINGS = Object.freeze([[82, 8], [82, 142], [128, 22], [128, 128], [6, 9], [6, 141]].map(([x, y]) => [cx(x + 0.5), cy(y + 0.5)]));
export const CAVE_SPRING_RADIUS = 1.7 * TILE;
export const CAVE_CACHES = Object.freeze([[84, 9], [84, 141], [130, 23], [130, 127], [8, 10], [8, 140]].map(([x, y], i) => ({ id: i, x: cx(x + 0.5), y: cy(y + 0.5) })));
// Every cave enemy's home: [x, y, type]. Each kind lives in (and is leashed to) its own region.
const OLD_CAVE_SPAWNS = [[164.5, 53.5], [169.5, 87.5], [187.5, 53.5], [190.5, 87.5], [199.5, 63.5]].map(([x, y]) => [ox(x), oy(y), null]);
const NEW_CAVE_SPAWNS = Object.freeze([
  [36, 30, "crawler"], [45, 41, "crawler"], [66, 20, "crawler"], [15, 31, "bat"],
  [36, 119, "shambler"], [45, 109, "shambler"], [66, 130, "shambler"], [15, 120, "bat"],
  [100, 21, "lurker"], [87, 38, "lurker"], [113, 42, "lurker"],
  [97, 111, "brute"], [105, 123, "brute"], [91, 119, "stalker"],
  [52, 55, "crawler"], [52, 95, "shambler"], [139, 45, "lurker"], [139, 107, "brute"], [10, 56, "bat"], [10, 94, "bat"],
  [68, 72, "stalker"], [73, 80, "stalker"], [97, 75, "bat"],
].map(([x, y, type]) => [cx(x + 0.5), cy(y + 0.5), type]));
export const CAVE_ENEMY_SPAWNS = [...OLD_CAVE_SPAWNS]; // swapped in place by setCaveRevamped
// Keeper sanctuary (v50: the whole Keeper's Hollow AND the entrance tunnel that leads to it). It is completely
// safe: cave enemies can never step, dash or be pulled into it, nothing can hurt anyone standing in it, and
// nobody standing in it can hurt anyone else.
const HOLLOW = Object.freeze({ x: cx(32.5), y: cy(75.5), r: 10.5 * TILE });
const SAFE_TUNNEL = Object.freeze({ x0: cx(0), y0: cy(71.5), x1: cx(23), y1: cy(79.5) });
const NEW_SANCTUARY = { x0: HOLLOW.x - HOLLOW.r, y0: HOLLOW.y - HOLLOW.r, x1: HOLLOW.x + HOLLOW.r, y1: HOLLOW.y + HOLLOW.r, cx: HOLLOW.x, cy: HOLLOW.y, r: HOLLOW.r, tunnel: SAFE_TUNNEL };
// v49: a plain rectangle that cave enemies can't enter (players can still fight in it).
const OLD_SANCTUARY = { x0: ox(176), y0: oy(66), x1: ox(185), y1: oy(75), cx: ox(180.5), cy: oy(70.5), r: 0, tunnel: null };
export const KEEPER_SANCTUARY = { ...OLD_SANCTUARY };
export function insideKeeperSanctuary(x, y, pad = 0) {
  if (!caveState.revamped) return x > OLD_SANCTUARY.x0 - pad && x < OLD_SANCTUARY.x1 + pad && y > OLD_SANCTUARY.y0 - pad && y < OLD_SANCTUARY.y1 + pad;
  if (x > SAFE_TUNNEL.x0 - pad && x < SAFE_TUNNEL.x1 + pad && y > SAFE_TUNNEL.y0 - pad && y < SAFE_TUNNEL.y1 + pad) return true;
  return Math.hypot(x - HOLLOW.x, y - HOLLOW.y) < HOLLOW.r + pad;
}
const isCaveEnemy = (p) => p.isEnemy && (p.kind === "cave" || p.kind === "caveBoss");
const arenaBound = (p) => p.kind === "caveBoss" || !!p.arenaBound;
// True when this actor may not occupy (x, y). Moves that start already inside are
// allowed so nothing can get trapped; they just can't enter from outside.
function keepOut(p, x, y) {
  if (!isCaveEnemy(p)) return false;
  const enteringKeeper = insideKeeperSanctuary(x, y, RADIUS) && !insideKeeperSanctuary(p.x, p.y, RADIUS);
  // Keep a clear two-tile pocket at the cave mouth so hostile NPCs cannot
  // body-block the way back out of the Caverns.
  const enteringExitPocket = Math.hypot(x - CAVE_MAP.exitX, y - CAVE_MAP.exitY) < 2.25 * TILE &&
    Math.hypot(p.x - CAVE_MAP.exitX, p.y - CAVE_MAP.exitY) >= 2.25 * TILE;
  // Same guarantee at the entrance: hostile NPCs may never step into the arrival
  // pocket, so nothing can wait on top of where an entrant appears.
  const enteringEntrancePocket = inCaveEntrancePocket(x, y) && !inCaveEntrancePocket(p.x, p.y);
  // The Warden (and his summons) can never leave his arena; nothing else from the Caverns can wander into it.
  if (!caveState.revamped) return enteringKeeper || enteringExitPocket || enteringEntrancePocket;
  const inArenaNow = insideWardenArena(p.x, p.y);
  const leavingArena = arenaBound(p) && inArenaNow && !insideWardenArena(x, y, -(RADIUS + 4));
  const enteringArena = !arenaBound(p) && !inArenaNow && insideWardenArena(x, y, RADIUS + 4);
  return enteringKeeper || enteringExitPocket || enteringEntrancePocket || leavingArena || enteringArena;
}
// Player level needed for each feature (enforced by the server, mirrored in the client UI).
export const UNLOCK_LEVELS = Object.freeze({ chat: 3, trading: 5, cave: 8 });
export function nearTokenCaveDoor(x, y) { return Math.hypot(x - TOKEN_CAVE.doorX, y - TOKEN_CAVE.doorY) <= TOKEN_CAVE.entryRange; }
// v50 fix: the Caverns' entrance tunnel starts on the region's very first column. The old test began one
// column later, so stepping left from the exit left you "outside" the cave while still inside it: the camera
// snapped to the edge of the surface map and the exit prompt vanished (stuck on the side of the map).
// v50 the Murk: a sea under the Caverns, reached by the Drowned Stair out of the Ossuary. It counts as part of the
// Caverns (same players, same rules), it just isn't on the cave map. One dock at the east end; the water runs west,
// and the far west is the deep murk. Local tiles are cave-local (same as the Caverns), rows CAVE_H.. below them.
export const MURKY = Object.freeze({ x0: CAVE_X0, y0: CAVE_Y0 + CAVE_H, w: CAVE_W, h: MAP_H - 1 - (CAVE_Y0 + CAVE_H), deepX: 62 });
export function insideMurky(x, y) { return x >= MURKY.x0 * TILE && x < (MURKY.x0 + MURKY.w) * TILE && y >= MURKY.y0 * TILE && y < (MURKY.y0 + MURKY.h) * TILE; }
// The camera's bounds while you're anywhere in the Caverns (the cave map plus the Murk under it).
export const CAVE_VIEW = Object.freeze({ x0: CAVE_X0, y0: CAVE_Y0, w: CAVE_W, h: CAVE_H + MURKY.h });
export const MURKY_SPEED_MULT = 0.9; // ships are 10% slower in the Murk
export function insideCaveMap(x, y) { return x >= CAVE_MAP.x0 * TILE && x < (CAVE_MAP.x0 + CAVE_MAP.w) * TILE && y >= CAVE_MAP.y0 * TILE && y < (CAVE_MAP.y0 + CAVE_MAP.h) * TILE; }
export function insideTokenCave(x, y) { return insideCaveMap(x, y) || (caveState.revamped && insideMurky(x, y)); }
// Arrival pocket just inside the Caverns. Anyone standing in it can neither be
// damaged nor deal damage (see GameRoom.isSpawnProtectedFrom), so the entrance
// cannot be spawn-camped, and hostile NPCs cannot step into it.
export const CAVE_ENTRANCE_POCKET_RADIUS = 2.25 * TILE;
export function inCaveEntrancePocket(x, y) { return insideTokenCave(x, y) && Math.hypot(x - CAVE_MAP.entranceX, y - CAVE_MAP.entranceY) < CAVE_ENTRANCE_POCKET_RADIUS; }
export function nearTokenCaveExit(x, y) { return insideTokenCave(x,y) && Math.hypot(x-CAVE_MAP.exitX,y-CAVE_MAP.exitY) <= CAVE_MAP.exitRange; }

// ---- v50: the sea -----------------------------------------------------------------------
// Docks: a wooden pier sticks out of the middle of each island side. Stand at the end of a pier
// and press F to roll, deploy or stow a ship. (stand* = pier end, ship* = where a deployed ship
// appears, angle = which way it faces when it appears.)
const dock = (id, name, standX, standY, shipX, shipY, angle) => ({ id, name, standX: standX * TILE, standY: standY * TILE, shipX: shipX * TILE, shipY: shipY * TILE, angle });
export const DOCKS = Object.freeze([
  dock("north", "North Dock", OX + 87, OY - 7.5, OX + 87, OY - 11.5, -Math.PI / 2),
  dock("south", "South Dock", OX + 72, OY + 147.5, OX + 72, OY + 151.5, Math.PI / 2),
  dock("west", "West Dock", OX - 7.5, OY + 29, OX - 11.5, OY + 29, Math.PI),
  dock("east", "East Dock", OX + 147.5, OY + 29, OX + 151.5, OY + 29, 0),
]);
export const DOCK_RANGE = 70;       // how close to a pier end you must stand (px)
export const SHIP_BOARD_RANGE = 150; // how close to a moored ship you must be to board it (px)
export const HARBOR_RADIUS = 6 * TILE; // ships within this of a mooring point can't be damaged
// Three small islands in the deep sea. Each has a pier with a mooring spot and one stall.
export const SEA_ISLANDS = Object.freeze([
  { id: "packs", name: "Fortune Isle", cx: 20, cy: 22, r: 7.5, pier: [26, 22, 33, 23],
    standX: 33.5 * TILE, standY: 23 * TILE, moorX: 37 * TILE, moorY: 23 * TILE, moorAngle: 0,
    stall: [19, 18, 21, 19], stallX: 20.5 * TILE, stallY: 21 * TILE, stallName: "Pack Stall" },
  { id: "leaders", name: "Legends Isle", cx: 130, cy: 236, r: 7.5, pier: [130, 222, 131, 229],
    standX: 131 * TILE, standY: 222.5 * TILE, moorX: 131 * TILE, moorY: 218.5 * TILE, moorAngle: -Math.PI / 2,
    stall: [129, 238, 131, 239], stallX: 130.5 * TILE, stallY: 237 * TILE, stallName: "Leaderboard Stall" },
  { id: "null", name: "The Null Isle", cx: 352, cy: 130, r: 16, pier: [329, 130, 337, 131],
    standX: 329.5 * TILE, standY: 131 * TILE, moorX: 325.5 * TILE, moorY: 131 * TILE, moorAngle: Math.PI,
    stall: null, stallX: 0, stallY: 0, stallName: "" },
  // v52: only for rebirth 2 and up. Everyone else sees it blacked out and can't go ashore.
  { id: "reborn", name: "Reborn Isle", cx: 322, cy: 34, r: 8.5, pier: [329, 34, 336, 35], rebirth: 2,
    standX: 336.5 * TILE, standY: 35 * TILE, moorX: 340.5 * TILE, moorY: 35 * TILE, moorAngle: 0,
    stall: [321, 28, 323, 29], stallX: 322.5 * TILE, stallY: 31 * TILE, stallName: "Sea Ability Stall" },
  // v53: the gate to Heaven, for rebirth 4 and up.
  { id: "gate", name: "Gate Isle", cx: 290, cy: 222, r: 8.5, pier: [297, 222, 304, 223], rebirth: 4,
    standX: 304.5 * TILE, standY: 223 * TILE, moorX: 308.5 * TILE, moorY: 223 * TILE, moorAngle: 0,
    stall: null, stallX: 0, stallY: 0, stallName: "", gate: [288, 216, 291, 217], gateX: 290 * TILE, gateY: 219 * TILE },
]);
export const NULL_ISLE = SEA_ISLANDS[2];
export const SEA_ISLAND_SHALLOW = 10; // tiles of shallow water round each small island
export const NULL_ARENA = Object.freeze({ x: 352.5 * TILE, y: 130.5 * TILE, radius: 12.5 * TILE,
  respawnX: 340 * TILE, respawnY: 131 * TILE });
export const STALL_RANGE = 90;
// v50: each small island's pier is also a small dock you can roll or launch a ship from (so nobody is ever stranded),
// but only the four main docks unload holds, claim chests and bounty, and stow ships (moorings of kind "dock").
export const ISLAND_DOCKS = Object.freeze(SEA_ISLANDS.map((i) => ({ id: i.id, name: `${i.name} Dock`, standX: i.standX, standY: i.standY, shipX: i.moorX, shipY: i.moorY, angle: i.moorAngle })));
// The Murk has one dock (a full dock: launch, unload, stow, claim) at the east end, under the Ossuary.
export const MURKY_DOCK = Object.freeze({ id: "murk", name: "Murk Dock", standX: cx(142), standY: cy(165.5), shipX: cx(142), shipY: cy(170), angle: Math.PI / 2 });
// v53 Heaven has one full dock on its lake (launch, unload, stow), which opens onto the heavenly sea.
export const HEAVEN_DOCK = Object.freeze({ id: "heaven", name: "Heavenly Dock", standX: 620 * TILE, standY: 94.6 * TILE, shipX: 620 * TILE, shipY: 88 * TILE, angle: -Math.PI / 2 });
export const ALL_DOCKS = Object.freeze([...DOCKS, ...ISLAND_DOCKS, MURKY_DOCK, HEAVEN_DOCK]);
// Every mooring point (main docks + island docks), used for harbours and boarding.
export const MOORINGS = Object.freeze([
  ...DOCKS.map((d) => ({ id: d.id, kind: "dock", name: d.name, standX: d.standX, standY: d.standY, moorX: d.shipX, moorY: d.shipY, angle: d.angle })),
  ...ISLAND_DOCKS.map((d) => ({ id: d.id, kind: "island", name: d.name, standX: d.standX, standY: d.standY, moorX: d.shipX, moorY: d.shipY, angle: d.angle })),
  { id: MURKY_DOCK.id, kind: "dock", name: MURKY_DOCK.name, standX: MURKY_DOCK.standX, standY: MURKY_DOCK.standY, moorX: MURKY_DOCK.shipX, moorY: MURKY_DOCK.shipY, angle: MURKY_DOCK.angle, murky: true },
  { id: HEAVEN_DOCK.id, kind: "dock", name: HEAVEN_DOCK.name, standX: HEAVEN_DOCK.standX, standY: HEAVEN_DOCK.standY, moorX: HEAVEN_DOCK.shipX, moorY: HEAVEN_DOCK.shipY, angle: HEAVEN_DOCK.angle, heaven: true },
]);
export function nearDock(x, y) { return ALL_DOCKS.find((d) => Math.hypot(x - d.standX, y - d.standY) <= DOCK_RANGE) || null; }
export function nearMooringStand(x, y, range = DOCK_RANGE) { return MOORINGS.find((m) => Math.hypot(x - m.standX, y - m.standY) <= range) || null; }
export function inHarbor(x, y) { return MOORINGS.some((m) => Math.hypot(x - m.moorX, y - m.moorY) <= HARBOR_RADIUS); }
export function nearStall(x, y) { return SEA_ISLANDS.find((i) => i.stall && Math.hypot(x - i.stallX, y - i.stallY) <= STALL_RANGE) || null; }
export function onIsland(x, y) { const tx = x / TILE, ty = y / TILE; return tx >= OX && ty >= OY && tx < OX + MAIN_MAP_W && ty < OY + ISLAND_H; }
export function seaIslandAt(x, y) { return SEA_ISLANDS.find((i) => Math.hypot(x / TILE - i.cx, y / TILE - i.cy) <= i.r + 3) || null; }
// Distance (tiles) from the main island's coast, used for the shallow/deep split.
export function islandDistance(tx, ty) {
  const dx = Math.max(OX - tx, 0, tx - (OX + MAIN_MAP_W)), dy = Math.max(OY - ty, 0, ty - (OY + ISLAND_H));
  return Math.hypot(dx, dy);
}
export function tileAt(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return -1;
  return world.tiles[ty * MAP_W + tx];
}
// "water" | "deep" | "murky" | "murkyDeep" | null (land/out of the sea) at a pixel position.
export function seaZoneAt(world, x, y) {
  const t = tileAt(world, Math.floor(x / TILE), Math.floor(y / TILE));
  return t === T.WATER || t === T.HEAVEN_LAKE ? "water" : t === T.DEEP || t === T.HEAVEN_DEEP ? "deep" : t === T.MURKY ? "murky" : t === T.MURKY_DEEP ? "murkyDeep" : null;
}
// Ships float on water/deep tiles only. Five sample points: centre plus the hull's four extremes.
export function shipFits(world, x, y, radius) {
  if (!world.seaOpen) return false;
  const pts = [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]];
  for (const [ox, oy] of pts) {
    const t = tileAt(world, Math.floor((x + ox) / TILE), Math.floor((y + oy) / TILE));
    if (t === T.MURKY || t === T.MURKY_DEEP || t === T.HEAVEN_LAKE || t === T.HEAVEN_DEEP) continue; // the Murk (under the Caverns), Heaven's sea
    if (t !== T.WATER && t !== T.DEEP) return false;
    if (x + ox >= SEA.w * TILE) return false;
  }
  return true;
}

// ---- deterministic random helpers (no Math.random so both sides match) -----
function hash2(x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function valueNoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// ---- world generation --------------------------------------------------------
export function generateWorld() {
  const tiles = new Uint8Array(MAP_W * MAP_H); // all GRASS to start
  const variant = new Uint8Array(MAP_W * MAP_H); // cosmetic variation / colour id
  const spawns = [];

  const set = (x, y, t) => { tiles[y * MAP_W + x] = t; };
  const inCityZone = (x, y, m) =>
    CITIES.some((c) => x >= c.x - m && x < c.x + CITY_SIZE + m && y >= c.y - m && y < c.y + CITY_SIZE + m);

  // Cosmetic variation uses island-local coordinates so the island looks exactly as it did before v50.
  for (let y = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++) variant[y * MAP_W + x] = x >= CAVE_BLOCK_X ? Math.floor(hash2(x, y, 11) * 4) : Math.floor(hash2(x - OX, y - OY, 11) * 4);

  // 1) dirt roads joining the cities (2 tiles wide)
  const [A, B, C] = CITIES;
  const roadY = A.y + 10;
  const roadX = C.x + 10;
  for (let y = roadY; y <= roadY + 1; y++) for (let x = A.x + CITY_SIZE; x <= B.x - 1; x++) set(x, y, T.ROAD);
  for (let y = roadY + 2; y <= C.y - 1; y++) for (let x = roadX; x <= roadX + 1; x++) set(x, y, T.ROAD);
  // v50: four short roads lead from the city streets to the four docks.
  for (let y = OY + 28; y <= OY + 29; y++) { for (let x = OX; x <= OX + 17; x++) set(x, y, T.ROAD); for (let x = OX + 136; x < OX + MAIN_MAP_W; x++) set(x, y, T.ROAD); }
  for (let x = OX + 86; x <= OX + 87; x++) for (let y = OY; y <= OY + 27; y++) set(x, y, T.ROAD);
  for (let x = OX + 71; x <= OX + 72; x++) for (let y = OY + 128; y < OY + ISLAND_H; y++) set(x, y, T.ROAD);

  // 2) the cities: 3x3 blocks of 8x8 tiles separated by 2-tile-wide streets.
  const blockStyles = [
    [[1, 1, 6, 6]], // one big building
    [[1, 1, 3, 6], [5, 1, 2, 6]], // two buildings side by side
    [[1, 1, 6, 3], [1, 5, 6, 2]], // two buildings stacked
  ];
  for (const c of CITIES) {
    for (let ly = 0; ly < CITY_SIZE; ly++) {
      for (let lx = 0; lx < CITY_SIZE; lx++) {
        const x = c.x + lx, y = c.y + ly;
        const street = lx % 10 < 2 || ly % 10 < 2;
        set(x, y, T.PATH); // streets and sidewalks are walkable
        if (street) { spawns.push([(x + 0.5) * TILE, (y + 0.5) * TILE]); continue; }
        const bx = Math.floor(lx / 10), by = Math.floor(ly / 10);
        const px = (lx % 10) - 2, py = (ly % 10) - 2; // 0..7 inside the block
        if (bx === 1 && by === 1) { // central plaza with a fountain
          if (px >= 3 && px <= 4 && py >= 3 && py <= 4) set(x, y, T.FOUNTAIN);
          continue;
        }
        const style = Math.floor(hash2(bx, by, WORLD_SEED + (c.x - OX) * 7 + (c.y - OY)) * 3);
        for (const [rx, ry, rw, rh] of blockStyles[style]) {
          if (px >= rx && px < rx + rw && py >= ry && py < ry + rh) {
            set(x, y, T.BUILDING);
            variant[y * MAP_W + x] = Math.floor(hash2(c.x - OX + bx * 10 + rx, c.y - OY + by * 10 + ry, 99) * BUILDING_COLORS);
          }
        }
      }
    }
  }

  // 2b) the shop: clear its whole city block, then put the shop building in it
  for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) set(SHOP.block.x + px, SHOP.block.y + py, T.PATH);
  for (let ty = SHOP.y0; ty < SHOP.y0 + SHOP.h; ty++) {
    for (let tx = SHOP.x0; tx < SHOP.x0 + SHOP.w; tx++) {
      const door = ty === SHOP.doorTy && (tx === SHOP.doorTx || tx === SHOP.doorTx + 1);
      set(tx, ty, door ? T.SHOP_DOOR : T.SHOP);
    }
  }

  // 2c) the upgrade and ability building in Brightwater (a separate city).
  for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) set(POWER_HUB.block.x + px, POWER_HUB.block.y + py, T.PATH);
  for (let ty = POWER_HUB.y0; ty < POWER_HUB.y0 + POWER_HUB.h; ty++) {
    for (let tx = POWER_HUB.x0; tx < POWER_HUB.x0 + POWER_HUB.w; tx++) {
      const door = ty === POWER_HUB.doorTy && (tx === POWER_HUB.doorTx || tx === POWER_HUB.doorTx + 1);
      set(tx, ty, door ? T.POWER_DOOR : T.POWER_HUB);
    }
  }

  // 2d) Friends & Trading Plaza in the remaining city, Stonebridge.
  for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) set(TRADE_HUB.block.x + px, TRADE_HUB.block.y + py, T.PATH);
  for (let ty = TRADE_HUB.y0; ty < TRADE_HUB.y0 + TRADE_HUB.h; ty++) {
    for (let tx = TRADE_HUB.x0; tx < TRADE_HUB.x0 + TRADE_HUB.w; tx++) {
      const door = ty === TRADE_HUB.doorTy && (tx === TRADE_HUB.doorTx || tx === TRADE_HUB.doorTx + 1);
      set(tx, ty, door ? T.TRADE_DOOR : T.TRADE_HUB);
    }
  }

  // 2e) Natural Eldritch cave mouth at the exact overworld location where the
  // Keeper/Vault used to stand. This is an entrance landmark, not a second room.
  // The player walks up to the open south-facing mouth and is teleported into
  // the remote Caverns map by the existing GameRoom connection.
  for (let py = 0; py < TOKEN_CAVE.h; py++) for (let px = 0; px < TOKEN_CAVE.w; px++) {
    const tx = TOKEN_CAVE.x0 + px, ty = TOKEN_CAVE.y0 + py;
    const edge = px === 0 || py === 0 || px === TOKEN_CAVE.w - 1 || py === TOKEN_CAVE.h - 1;
    const mouth = py === TOKEN_CAVE.h - 1 && px >= 5 && px <= 8;
    set(tx, ty, edge && !mouth ? T.CAVE_WALL : T.CAVE_FLOOR);
  }
  // A short worn path leads from the overworld up to the mouth.
  for (let ty = TOKEN_CAVE.y0 + TOKEN_CAVE.h; ty <= TOKEN_CAVE.y0 + TOKEN_CAVE.h + 3; ty++)
    for (let tx = TOKEN_CAVE.x0 + 5; tx <= TOKEN_CAVE.x0 + 8; tx++) set(tx, ty, T.PATH);

  // 2f) isolated Eldritch Caverns map: the old (v49) layout until the sea is revealed, then the rebuilt one.
  carveCaverns(tiles, variant, caveState.revamped);

  // 3) wilderness: forests and rocky patches on open grass (never on cities/roads).
  // Island-local coordinates keep every tree and rock exactly where it was before v50.
  for (let y = OY; y < OY + ISLAND_H; y++) {
    for (let x = OX; x < OX + MAIN_MAP_W; x++) {
      const i = y * MAP_W + x, lx = x - OX, ly = y - OY;
      if (tiles[i] !== T.GRASS || inCityZone(x, y, 2)) continue;
      const forest = valueNoise(lx / 10, ly / 10, WORLD_SEED);
      const rocky = valueNoise(lx / 7 + 50, ly / 7 + 50, WORLD_SEED + 1);
      const r = hash2(lx, ly, WORLD_SEED + 2);
      if (forest > 0.58 ? r < 0.5 : r < 0.02) {
        tiles[i] = T.TREE;
        variant[i] = Math.floor(hash2(lx, ly, 13) * 3);
      } else if (rocky > 0.7 ? r > 0.88 : r > 0.992) {
        tiles[i] = T.ROCK;
        variant[i] = Math.floor(hash2(lx, ly, 17) * 3);
      }
    }
  }

  // Clear and pave five enlarged circular arenas after wilderness decoration.
  // The outer ring has 20 ruined pillars; player movement is also bounded by the
  // shared arena-lock rule below, so gaps between pillars cannot be used to escape.
  const arenaPillars = Array.from({ length: 20 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 20;
    return [Math.round(Math.cos(a) * 10.1), Math.round(Math.sin(a) * 10.1)];
  });
  for (let li = 0; li < ELITE_LAIRS.length; li++) {
    const lair = ELITE_LAIRS[li];
    for (let dy = -11; dy <= 11; dy++) for (let dx = -11; dx <= 11; dx++) {
      const d = Math.hypot(dx, dy);
      const tx = lair.x + dx, ty = lair.y + dy;
      if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue;
      if (d <= 8.25) {
        set(tx, ty, T.ARENA_FLOOR);
        variant[ty * MAP_W + tx] = li;
      } else if (d <= 9.5) {
        set(tx, ty, T.ARENA_RING);
        variant[ty * MAP_W + tx] = li;
      }
    }
    for (const [dx, dy] of arenaPillars) {
      const tx = lair.x + dx, ty = lair.y + dy;
      if (tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H) {
        set(tx, ty, T.ARENA_PILLAR);
        variant[ty * MAP_W + tx] = li;
      }
    }
  }


  // 4) v50: the sea. Beach, shallow water near the coast, deep water further out.
  for (let y = 0; y < SEA.h; y++) for (let x = 0; x < SEA.w; x++) {
    if (x >= OX && y >= OY && x < OX + MAIN_MAP_W && y < OY + ISLAND_H) continue;
    const i = y * MAP_W + x, d = islandDistance(x + 0.5, y + 0.5);
    const beach = 2.2 + valueNoise(x / 6, y / 6, WORLD_SEED + 7) * 1.8;
    const shallow = 20 + valueNoise(x / 11, y / 11, WORLD_SEED + 8) * 6;
    if (d < beach) { tiles[i] = T.SAND; variant[i] = Math.floor(hash2(x, y, 21) * 4); }
    else if (d < shallow) { tiles[i] = T.WATER; variant[i] = Math.floor(hash2(x, y, 23) * 4); }
    else { tiles[i] = T.DEEP; variant[i] = d > 95 ? 3 : d > 60 ? 2 : d > 35 ? 1 : 0; }
  }
  // v50: a band of shallow water round each small island (SEA_ISLAND_SHALLOW tiles past its beach, ragged edge).
  for (const isle of SEA_ISLANDS) {
    const R = Math.ceil(isle.r + SEA_ISLAND_SHALLOW + 2);
    for (let y = Math.floor(isle.cy) - R; y <= Math.ceil(isle.cy) + R; y++) for (let x = Math.floor(isle.cx) - R; x <= Math.ceil(isle.cx) + R; x++) {
      if (x < 0 || y < 0 || x >= SEA.w || y >= SEA.h) continue;
      const i = y * MAP_W + x;
      if (tiles[i] !== T.DEEP) continue;
      const d = Math.hypot(x + 0.5 - isle.cx, y + 0.5 - isle.cy) + (valueNoise(x / 4, y / 4, WORLD_SEED + 31) - 0.5) * 3;
      if (d <= isle.r + SEA_ISLAND_SHALLOW) { tiles[i] = T.WATER; variant[i] = Math.floor(hash2(x, y, 23) * 4); }
    }
  }
  // Small islands: sand ring, grass middle, palms, a pier and (on two of them) a stall.
  for (const isle of SEA_ISLANDS) {
    const R = Math.ceil(isle.r) + 2;
    for (let y = Math.floor(isle.cy) - R; y <= Math.ceil(isle.cy) + R; y++) for (let x = Math.floor(isle.cx) - R; x <= Math.ceil(isle.cx) + R; x++) {
      if (x < 0 || y < 0 || x >= SEA.w || y >= SEA.h) continue;
      const d = Math.hypot(x + 0.5 - isle.cx, y + 0.5 - isle.cy) + (valueNoise(x / 3, y / 3, WORLD_SEED + 9) - 0.5) * 1.6;
      const i = y * MAP_W + x;
      if (d <= isle.r - 2) { tiles[i] = isle.id === "null" && d <= isle.r - 3.5 ? T.NULL_FLOOR : T.GRASS; variant[i] = Math.floor(hash2(x, y, 25) * 4); }
      else if (d <= isle.r) { tiles[i] = T.SAND; variant[i] = Math.floor(hash2(x, y, 21) * 4); }
    }
    // Palms around the grass edge (never on the stall, the pier approach or the Null arena).
    for (let k = 0; k < (isle.id === "null" ? 0 : 7); k++) {
      const a = (k / 7) * Math.PI * 2 + 0.4, rr = isle.r - 2.6;
      const px = Math.floor(isle.cx + Math.cos(a) * rr), py = Math.floor(isle.cy + Math.sin(a) * rr);
      const i = py * MAP_W + px;
      if (tiles[i] === T.GRASS && Math.abs(px - isle.stallX / TILE) + Math.abs(py - isle.stallY / TILE) > 3 &&
          !(px >= isle.pier[0] - 2 && px <= isle.pier[2] + 2 && py >= isle.pier[1] - 2 && py <= isle.pier[3] + 2)) { tiles[i] = T.PALM; variant[i] = k % 3; }
    }
    if (isle.stall) for (let y = isle.stall[1]; y <= isle.stall[3]; y++) for (let x = isle.stall[0]; x <= isle.stall[2]; x++) set(x, y, T.STALL);
    if (isle.gate) for (let y = isle.gate[1]; y <= isle.gate[3]; y++) for (let x = isle.gate[0]; x <= isle.gate[2]; x++) set(x, y, T.HEAVEN_GATE);
    for (let y = isle.pier[1]; y <= isle.pier[3]; y++) for (let x = isle.pier[0]; x <= isle.pier[2]; x++) set(x, y, T.PIER);
  }
  // Main-island piers (2 tiles wide, 8 long) over the beach and into the shallows.
  for (let y = OY + 28; y <= OY + 29; y++) { for (let x = OX - 8; x < OX; x++) set(x, y, T.PIER); for (let x = OX + MAIN_MAP_W; x < OX + MAIN_MAP_W + 8; x++) set(x, y, T.PIER); }
  for (let x = OX + 86; x <= OX + 87; x++) for (let y = OY - 8; y < OY; y++) set(x, y, T.PIER);
  for (let x = OX + 71; x <= OX + 72; x++) for (let y = OY + ISLAND_H; y < OY + ISLAND_H + 8; y++) set(x, y, T.PIER);

  carveHeaven(tiles, variant);
  return { tiles, variant, spawns, seaOpen: false, caveLayout: caveState.revamped };
}

// Temporarily remove the five elite arena structures while the Worldbreaker
// The Elder Worldbreaker is active: hide elite lairs and create its central arena.
// The original tile and variant values are kept on this world instance and
// restored when the mega boss is defeated.
export function setEliteArenasEnabled(world, enabled) {
  if (!world || !world.tiles || !world.variant) return;
  if (!enabled) {
    if (world._eliteArenaBackup) return;
    const backup = [];
    for (const lair of ELITE_LAIRS) {
      for (let dy = -11; dy <= 11; dy++) for (let dx = -11; dx <= 11; dx++) {
        const tx = lair.x + dx, ty = lair.y + dy;
        if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue;
        const i = ty * MAP_W + tx, type = world.tiles[i];
        if (type === T.ARENA_FLOOR || type === T.ARENA_RING || type === T.ARENA_PILLAR) {
          backup.push([i, type, world.variant[i]]);
          world.tiles[i] = T.GRASS; world.variant[i] = 0;
        }
      }
    }

    // The Elder arena is created only for the active boss encounter. Before
    // summoning, these central tiles remain ordinary terrain like the rest
    // of the map.
    const cx = OX + Math.floor(MAIN_MAP_W / 2), cy = OY + Math.floor(ISLAND_H / 2);
    for (let dy = -18; dy <= 18; dy++) for (let dx = -18; dx <= 18; dx++) {
      const distance = Math.hypot(dx, dy), tx = cx + dx, ty = cy + dy;
      if (tx < 1 || ty < 1 || tx >= MAP_W - 1 || ty >= MAP_H - 1) continue;
      if (distance > 17.5) continue;
      const i = ty * MAP_W + tx;
      backup.push([i, world.tiles[i], world.variant[i]]);
      if (distance <= 16) world.tiles[i] = T.ARENA_FLOOR;
      else world.tiles[i] = T.ARENA_RING;
      world.variant[i] = 5;
    }
    world._eliteArenaBackup = backup;
  } else if (world._eliteArenaBackup) {
    for (const [i, type, variant] of world._eliteArenaBackup) { world.tiles[i] = type; world.variant[i] = variant; }
    world._eliteArenaBackup = null;
  }
}


// ---- the Caverns: both layouts, and the swap -----------------------------------------------------------
function carveCaverns(tiles, variant, revamped) {
  const set = (x, y, t) => { tiles[y * MAP_W + x] = t; };
  for (let y = 0; y < MAP_H; y++) for (let x = CAVE_BLOCK_X; x < CAVE_BLOCK_END; x++) { set(x, y, T.CAVE_WALL); variant[y * MAP_W + x] = Math.floor(hash2(x, y, 11) * 4); }
  if (!revamped) return carveOldCaverns(set, variant);
  // The rebuilt Caverns. Solid rock, then chambers and tunnels are carved out with a little deterministic
  // noise so the walls look natural, then each region gets its own features.
  const inCave = (lx, ly) => lx >= 0 && ly >= 0 && lx < CAVE_W && ly < CAVE_H;
  const floor = (lx, ly) => { if (inCave(lx, ly) && lx >= 0) set(CAVE_X0 + lx, CAVE_Y0 + ly, T.CAVE_FLOOR); };
  const tileAt = (lx, ly) => inCave(lx, ly) ? tiles[(CAVE_Y0 + ly) * MAP_W + CAVE_X0 + lx] : T.CAVE_WALL;
  // Features never go on (or right next to) an enemy's home, a spring or a cache.
  const keepClear = [...NEW_CAVE_SPAWNS.map(([x, y]) => [x, y]), ...CAVE_SPRINGS, ...CAVE_CACHES.map((c) => [c.x, c.y])].map(([x, y]) => [x / TILE - CAVE_X0, y / TILE - CAVE_Y0]);
  const putSolid = (lx, ly, t) => {
    if (keepClear.some(([kx, ky]) => Math.abs(lx + 0.5 - kx) < 2.5 && Math.abs(ly + 0.5 - ky) < 2.5)) return;
    if (inCave(lx, ly) && tileAt(lx, ly) === T.CAVE_FLOOR) set(CAVE_X0 + lx, CAVE_Y0 + ly, t);
  };
  for (const [ccx, ccy, r, zone] of CAVE_CHAMBERS) {
    const s1 = hash2(ccx, ccy, 41) * 6.28, s2 = hash2(ccx, ccy, 43) * 6.28;
    for (let ly = Math.floor(ccy - r - 3); ly <= ccy + r + 3; ly++) for (let lx = Math.floor(ccx - r - 3); lx <= ccx + r + 3; lx++) {
      const dx = lx + 0.5 - (ccx + 0.5), dy = ly + 0.5 - (ccy + 0.5), a = Math.atan2(dy, dx);
      const rr = zone === 1 ? r : r * (1 + 0.1 * Math.sin(3 * a + s1) + 0.07 * Math.sin(5 * a + s2)); // the Hollow stays a clean circle
      if (Math.hypot(dx, dy) <= rr) floor(lx, ly);
    }
  }
  for (const [x1, y1, x2, y2, hw] of CAVE_TUNNELS) {
    const len = Math.hypot(x2 - x1, y2 - y1), steps = Math.ceil(len * 2);
    for (let k = 0; k <= steps; k++) {
      const u = k / steps, px = x1 + (x2 - x1) * u + 0.5, py = y1 + (y2 - y1) * u + 0.5;
      const w = hw + 0.5 * Math.sin(k * 0.9 + x1) * (hw > 2 ? 1 : 0.4);
      for (let ly = Math.floor(py - w - 1); ly <= py + w + 1; ly++) for (let lx = Math.floor(px - w - 1); lx <= px + w + 1; lx++)
        if (Math.hypot(lx + 0.5 - px, ly + 0.5 - py) <= w) floor(lx, ly);
    }
  }
  // Warden's Arena: an open circle inside a thick wall with a single west gate.
  {
    const acx = 130.5, acy = 75.5;
    for (let ly = 55; ly <= 96; ly++) for (let lx = 108; lx < CAVE_W; lx++) {
      const d = Math.hypot(lx + 0.5 - acx, ly + 0.5 - acy);
      const gate = lx + 0.5 < acx && Math.abs(ly + 0.5 - acy) <= 2.6;
      if (d <= 14) floor(lx, ly);
      else if (d <= 17.5 && !gate) set(CAVE_X0 + lx, CAVE_Y0 + ly, T.CAVE_WALL);
      else if (d <= 17.5 && gate) floor(lx, ly);
    }
    for (const [px, py] of [[124, 69], [136, 69], [124, 81], [136, 81]]) for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) set(CAVE_X0 + px + ox, CAVE_Y0 + py + oy, T.CAVE_WALL); // four pillars for cover
  }
  // Region features (solid): crystal clusters, giant mushrooms, the lake, bone piles. Each sits well inside its
  // chamber, so every route stays open (a test walks to every chamber, spring, cache and spawn).
  const ring = (ccx, ccy, rad, count, seed, t, size = 1) => {
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + hash2(ccx, ccy, seed) * 6.28;
      const px = Math.round(ccx + Math.cos(a) * rad), py = Math.round(ccy + Math.sin(a) * rad);
      for (let oy = 0; oy < size; oy++) for (let ox = 0; ox < size; ox++) putSolid(px + ox, py + oy, t);
    }
  };
  ring(38, 36, 6, 5, 51, T.CAVE_CRYSTAL, 2); ring(66, 22, 4, 3, 52, T.CAVE_CRYSTAL); ring(14, 30, 3, 2, 53, T.CAVE_CRYSTAL);
  ring(38, 114, 6, 5, 54, T.CAVE_MUSHROOM, 2); ring(66, 128, 4, 3, 55, T.CAVE_MUSHROOM); ring(14, 120, 3, 2, 56, T.CAVE_MUSHROOM);
  ring(100, 116, 8, 6, 57, T.CAVE_WALL, 2); ring(70, 75, 5, 4, 58, T.CAVE_CRYSTAL);
  for (let ly = 26; ly <= 43; ly++) for (let lx = 89; lx <= 112; lx++) // the Sunken Lake
    if (((lx + 0.5 - 100.5) / 8.5) ** 2 + ((ly + 0.5 - 34.5) / 6) ** 2 <= 1) putSolid(lx, ly, T.CAVE_POOL);
  // Tag every cave tile with its region (variant = zone * 4 + a little per-tile variety).
  for (let ly = 0; ly < CAVE_H; ly++) for (let lx = 0; lx < CAVE_W; lx++) {
    let zone = 0, best = Infinity;
    for (const [ccx, ccy, r, z] of CAVE_CHAMBERS) { const d = Math.hypot(lx - ccx, ly - ccy) / (r + 3); if (d < best) { best = d; zone = z; } }
    if (best > 2.2 || zone === 1 || (lx >= 76 && lx <= 118 && Math.abs(ly - 75.5) <= 5)) zone = 7; // tunnels, and the approach
    if (Math.hypot(lx - 130.5, ly - 75.5) <= 18) zone = 6;
    // The Hollow's colour marks exactly the safe ground, nothing more.
    if (insideKeeperSanctuary(cx(lx + 0.5), cy(ly + 0.5))) zone = 1;
    variant[(CAVE_Y0 + ly) * MAP_W + CAVE_X0 + lx] = zone * 4 + Math.floor(hash2(lx, ly, 11) * 4);
  }
  carveMurk(set, tiles, variant);
}
// The Murk: the Drowned Stair runs down out of the Ossuary to a landing with one pier, and black water runs west
// from there. West of MURKY.deepX it's the deep murk. A few rock stacks break it up (never near the dock).
function carveMurk(set, tiles, variant) {
  const at = (lx, ly) => (CAVE_Y0 + ly) * MAP_W + CAVE_X0 + lx;
  const inRegion = (lx, ly) => lx >= 0 && lx < CAVE_W && ly >= 0 && CAVE_Y0 + ly < MAP_H - 1;
  const put = (lx, ly, t) => { if (inRegion(lx, ly)) set(CAVE_X0 + lx, CAVE_Y0 + ly, t); };
  const disc = (ccx, ccy, r, t) => { for (let ly = Math.floor(ccy - r); ly <= ccy + r; ly++) for (let lx = Math.floor(ccx - r); lx <= ccx + r; lx++) if (Math.hypot(lx + 0.5 - (ccx + 0.5), ly + 0.5 - (ccy + 0.5)) <= r) put(lx, ly, t); };
  // the water: everything west of the landing, between the Caverns' floor and the bottom of the map
  const top = CAVE_H + 12, bottom = MURKY.y0 + MURKY.h - CAVE_Y0 - 2;
  for (let ly = top - 3; ly <= bottom; ly++) for (let lx = 2; lx <= 147; lx++) {
    const edge = 1.6 * valueNoise(lx * 0.22, ly * 0.22, 61);
    if (ly < top + edge || ly > bottom - edge || lx < 2 + edge || lx > 147 - edge * 0.5) continue;
    const deep = lx < MURKY.deepX + 5 * (valueNoise(lx * 0.1, ly * 0.1, 62) - 0.5);
    put(lx, ly, deep ? T.MURKY_DEEP : T.MURKY);
  }
  // rock stacks out in the water (well away from the dock and the stair)
  for (const [sx, sy, r] of [[108, 186, 2.2], [84, 172, 1.6], [70, 194, 2], [46, 178, 2.6], [28, 196, 1.8], [18, 170, 1.5], [96, 199, 1.4]]) disc(sx, sy, r, T.CAVE_WALL);
  // the Drowned Stair: out of the Ossuary's south-east edge, down past the Bone Gallery to the landing
  const tunnel = (x1, y1, x2, y2, hw) => {
    const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 2);
    for (let k = 0; k <= steps; k++) {
      const u = k / steps, px = x1 + (x2 - x1) * u + 0.5, py = y1 + (y2 - y1) * u + 0.5;
      for (let ly = Math.floor(py - hw - 1); ly <= py + hw + 1; ly++) for (let lx = Math.floor(px - hw - 1); lx <= px + hw + 1; lx++)
        if (Math.hypot(lx + 0.5 - px, ly + 0.5 - py) <= hw && inRegion(lx, ly)) set(CAVE_X0 + lx, CAVE_Y0 + ly, T.CAVE_FLOOR);
    }
  };
  tunnel(110, 129, 124, 142, 2); tunnel(124, 142, 136, 150, 2); tunnel(136, 150, 142, 156, 2.2);
  disc(142, 158, 4.5, T.CAVE_FLOOR); // the landing
  for (let ly = 162; ly <= 166; ly++) for (let lx = 141; lx <= 142; lx++) put(lx, ly, T.PIER); // the pier, pointing south
  // the pier sits in the water's north-east corner: make sure open water surrounds the moored ship
  for (let ly = 167; ly <= 176; ly++) for (let lx = 130; lx <= 147; lx++) if (tiles[at(lx, ly)] === T.CAVE_WALL) put(lx, ly, T.MURKY);
  for (let ly = 162; ly <= 166; ly++) for (const lx of [139, 140, 143, 144]) put(lx, ly, T.MURKY);
  // variants: a little per-tile variety, and the stair counts as a cave tunnel (zone 7)
  for (let ly = CAVE_H; ly < MURKY.y0 + MURKY.h - CAVE_Y0; ly++) for (let lx = 0; lx < CAVE_W; lx++) {
    if (!inRegion(lx, ly)) continue;
    const t = tiles[at(lx, ly)];
    variant[at(lx, ly)] = (t === T.CAVE_FLOOR || t === T.CAVE_WALL ? 7 * 4 : 0) + Math.floor(hash2(lx, ly, 13) * 4);
  }
}
// The v49 Caverns, tile for tile (shifted to sit inside the bigger region; same entrance and exit).
function carveOldCaverns(set, variant) {
  const caveFloor = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x + OLD_DX, y + OLD_DY, T.CAVE_FLOOR); };
  for (let y = 0; y < MAP_H; y++) for (let x = CAVE_BLOCK_X; x < CAVE_BLOCK_END; x++) variant[y * MAP_W + x] = Math.floor(hash2(x - OLD_DX, y - OLD_DY, 11) * 4);
  caveFloor(150,68,178,72); caveFloor(168,61,190,79); caveFloor(178,64,188,76);
  caveFloor(164,49,168,68); caveFloor(164,49,193,53); caveFloor(190,43,212,59);
  caveFloor(164,72,168,91); caveFloor(164,87,193,91); caveFloor(190,81,212,97);
  caveFloor(188,68,219,72); caveFloor(198,59,217,81);
  caveFloor(156,58,162,63); caveFloor(159,63,161,68);
  caveFloor(171,38,180,44); caveFloor(174,44,176,61);
  caveFloor(194,35,204,42); caveFloor(198,42,200,58);
  caveFloor(171,96,180,102); caveFloor(174,91,176,96);
  caveFloor(194,99,205,105); caveFloor(200,95,202,100);
  caveFloor(208,55,216,60); caveFloor(211,60,213,68);
  caveFloor(208,81,216,86); caveFloor(211,79,213,81);
  for (const [x, y] of [[160,65],[160,76],[173,57],[173,83],[184,48],[184,93],[194,55],[194,85],[213,62],[213,78],[205,65],[205,75],[158,60],[180,40],[201,38],[177,100],[203,102],[215,57],[215,84]]) set(x + OLD_DX, y + OLD_DY, T.CAVE_WALL);
  for (let y = 69; y <= 71; y++) set(150 + OLD_DX, y + OLD_DY, T.CAVE_FLOOR);
  set(151 + OLD_DX, 70 + OLD_DY, T.CAVE_FLOOR); set(152 + OLD_DX, 70 + OLD_DY, T.CAVE_FLOOR);
  caveFloor(176, 66, 184, 74);
}
// Swap the Caverns layout (and its spots, spawns and safe ground) in an existing world. Called by the room and
// by the page whenever the sea is revealed or hidden. Returns true if anything changed.
export function setCaveRevamped(world, on) {
  on = !!on;
  const changed = caveState.revamped !== on || world?.caveLayout !== on;
  caveState.revamped = on;
  Object.assign(CAVE_MAP, on ? NEW_SPOTS : OLD_SPOTS);
  Object.assign(KEEPER_SANCTUARY, on ? NEW_SANCTUARY : OLD_SANCTUARY);
  CAVE_ENEMY_SPAWNS.splice(0, CAVE_ENEMY_SPAWNS.length, ...(on ? NEW_CAVE_SPAWNS : OLD_CAVE_SPAWNS));
  if (world?.tiles && world.caveLayout !== on) { carveCaverns(world.tiles, world.variant, on); world.caveLayout = on; }
  return changed;
}

// ---- v53 Heaven -------------------------------------------------------------------------------------------
// Its own region east of the Caverns (nothing else is near it): the cloud (HEAVEN_CLOUD, laid out in local tiles
// 0..109 x 0..99, converted with hxT/hyT) and the heavenly sea north of it (the rest of HEAVEN).
export const HEAVEN = Object.freeze({ x0: 565, y0: 6, w: 110, h: 164 });
export const HEAVEN_CLOUD = Object.freeze({ x0: 565, y0: 70, w: 110, h: 100 });
export const HEAVEN_VIEW = Object.freeze({ x0: 558, y0: 0, w: 122, h: 178 }); // the camera's bounds in Heaven
const hxT = (lx) => HEAVEN_CLOUD.x0 + lx, hyT = (ly) => HEAVEN_CLOUD.y0 + ly;
const hpx = (lx) => (HEAVEN_CLOUD.x0 + lx) * TILE, hpy = (ly) => (HEAVEN_CLOUD.y0 + ly) * TILE;
export const insideHeaven = (x, y) => x >= HEAVEN.x0 * TILE && x < (HEAVEN.x0 + HEAVEN.w) * TILE && y >= HEAVEN.y0 * TILE && y < (HEAVEN.y0 + HEAVEN.h) * TILE;
const heavenShop = (name, lx, ly) => { const x0 = hxT(lx), y0 = hyT(ly), w = 6, h = 5, doorTx = x0 + 2, doorTy = y0 + h - 1;
  return Object.freeze({ name, x0, y0, w, h, doorTx, doorTy, doorX: (doorTx + 1) * TILE, doorY: (doorTy + 0.5) * TILE, range: 72 }); };
export const HEAVEN_SHOPS = Object.freeze({ clap: heavenShop("Clap Shop", 20, 64), power: heavenShop("Power Plaza", 61, 64), trade: heavenShop("Friends & Trading Plaza", 84, 64) });
const nearDoorOf = (b, x, y) => Math.hypot(x - b.doorX, y - b.doorY) <= b.range;
export const HEAVEN_SPOTS = Object.freeze({
  arriveX: hpx(55), arriveY: hpy(86.5),
  exitX: hpx(55), exitY: hpy(90.2), // stand in front of the pearly gates to go back
  ghostX: hpx(65.5), ghostY: hpy(82.5),
  devil: { x: hpx(22.5), y: hpy(40.5), r: 9.5 * TILE }, angel: { x: hpx(87.5), y: hpy(40.5), r: 9.5 * TILE },
  seraphs: [[38, 33], [72, 33], [34, 56], [76, 56], [38, 80], [72, 92]].map(([lx, ly]) => [hpx(lx + 0.5), hpy(ly + 0.5)]),
});
export const HEAVEN_SPOT_RANGE = 80;
// The heavenly sea gets deeper the further you sail from the cloud: shallow along the shore (and the lake), then
// medium down to HEAVEN_MEDIUM_Y, deep beyond it and deepest past HEAVEN_DEEPEST_Y (rows, in tiles).
export const HEAVEN_MEDIUM_Y = 50, HEAVEN_DEEPEST_Y = 26;
// "shallow" | "medium" | "deep" | null for a point in Heaven (the lake inside the cloud counts as medium)
export function heavenDepthAt(world, x, y) {
  const t = tileAt(world, Math.floor(x / TILE), Math.floor(y / TILE));
  if (t === T.HEAVEN_LAKE) return y >= HEAVEN_CLOUD.y0 * TILE + 3 * TILE ? "medium" : "shallow";
  if (t === T.HEAVEN_DEEP) return y >= HEAVEN_MEDIUM_Y * TILE ? "medium" : "deep";
  return null;
}
export const nearHeavenExit = (x, y) => Math.hypot(x - HEAVEN_SPOTS.exitX, y - HEAVEN_SPOTS.exitY) <= HEAVEN_SPOT_RANGE;
export const nearBobGhost = (x, y) => Math.hypot(x - HEAVEN_SPOTS.ghostX, y - HEAVEN_SPOTS.ghostY) <= 125;
export const GATE_ISLE = () => SEA_ISLANDS.find((i) => i.id === "gate");
export const nearHeavenGate = (x, y) => { const g = SEA_ISLANDS.find((i) => i.id === "gate"); return !!g && Math.hypot(x - g.gateX, y - g.gateY) <= HEAVEN_SPOT_RANGE; };
export const heavenArenaAt = (x, y, pad = 0) => (["devil", "angel"].find((k) => Math.hypot(x - HEAVEN_SPOTS[k].x, y - HEAVEN_SPOTS[k].y) <= HEAVEN_SPOTS[k].r + pad) || null);
function carveHeaven(tiles, variant) {
  const at = (x, y) => y * MAP_W + x;
  for (let y = 0; y < MAP_H; y++) for (let x = CAVE_BLOCK_END; x < MAP_W; x++) { tiles[at(x, y)] = T.SKY; variant[at(x, y)] = Math.floor(hash2(x, y, 41) * 4); }
  const put = (lx, ly, t, v = null) => { if (lx < -64 || ly < -64 || lx >= HEAVEN_CLOUD.w || ly >= HEAVEN_CLOUD.h) return; const i = at(hxT(lx), hyT(ly)); tiles[i] = t; if (v != null) variant[i] = v; };
  const get = (lx, ly) => (lx < -64 || ly < -64 || lx >= HEAVEN_CLOUD.w || ly >= HEAVEN_CLOUD.h ? T.SKY : tiles[at(hxT(lx), hyT(ly))]);
  // the cloud: a soft rounded slab with a ragged edge
  for (let ly = 0; ly < HEAVEN_CLOUD.h; ly++) for (let lx = 0; lx < HEAVEN_CLOUD.w; lx++) {
    const dx = (lx + 0.5 - HEAVEN_CLOUD.w / 2) / (HEAVEN_CLOUD.w / 2 - 1.5), dy = (ly + 0.5 - HEAVEN_CLOUD.h / 2) / (HEAVEN_CLOUD.h / 2 - 1.5);
    const edge = dx ** 4 + dy ** 4 + (valueNoise(lx / 5, ly / 5, WORLD_SEED + 71) - 0.5) * 0.22;
    if (edge <= 1) put(lx, ly, T.CLOUD, Math.floor(hash2(lx, ly, 43) * 4));
  }
  // the lake (north) and its dock
  for (let ly = -2; ly <= 30; ly++) for (let lx = 24; lx <= 86; lx++) { // v53: 3x the area it first had
    const d = ((lx + 0.5 - 55) / 29.5) ** 2 + ((ly + 0.5 - 14) / 15) ** 2 + (valueNoise(lx / 3, ly / 3, WORLD_SEED + 73) - 0.5) * 0.1;
    if (d <= 1) put(lx, ly, T.HEAVEN_LAKE, Math.floor(hash2(lx, ly, 45) * 4));
  }
  for (let ly = 24; ly <= 31; ly++) for (const lx of [54, 55]) put(lx, ly, T.PIER); // the ship dock
  // the heavenly sea to the north (shallow along the cloud), and a channel from the lake out to it
  for (let ly = HEAVEN.y0 - HEAVEN_CLOUD.y0 + 2; ly < 30; ly++) for (let lx = 2; lx < HEAVEN_CLOUD.w - 2; lx++) {
    if (get(lx, ly) !== T.SKY) continue;
    const edge = Math.min(lx - 2, HEAVEN_CLOUD.w - 3 - lx, ly - (HEAVEN.y0 - HEAVEN_CLOUD.y0 + 2)) + (valueNoise(lx / 4, ly / 4, WORLD_SEED + 75) - 0.5) * 3;
    if (edge < 0) continue;
    let nearCloud = false;
    for (let dy = -5; dy <= 5 && !nearCloud; dy++) for (let dx = -5; dx <= 5; dx++) { const t = get(lx + dx, ly + dy); if (t === T.CLOUD) { nearCloud = true; break; } }
    const absY = HEAVEN_CLOUD.y0 + ly;
    put(lx, ly, nearCloud ? T.HEAVEN_LAKE : T.HEAVEN_DEEP, nearCloud ? Math.floor(hash2(lx, ly, 45) * 4) : absY >= HEAVEN_MEDIUM_Y ? 0 : absY >= HEAVEN_DEEPEST_Y ? 1 : 2);
  }
  for (let ly = -6; ly <= 9; ly++) for (let lx = 49; lx <= 61; lx++) if (get(lx, ly) === T.CLOUD || get(lx, ly) === T.SKY) put(lx, ly, T.HEAVEN_LAKE, Math.floor(hash2(lx, ly, 45) * 4));
  // golden paths: one across, one up the middle to the dock
  for (let lx = 12; lx <= 98; lx++) for (const ly of [72, 73]) if (get(lx, ly) === T.CLOUD) put(lx, ly, T.GOLD_PATH);
  for (let ly = 32; ly <= 91; ly++) for (const lx of [54, 55]) if (get(lx, ly) === T.CLOUD) put(lx, ly, T.GOLD_PATH);
  // the two arenas (variant 1 = the Devil's, 2 = the Angel's)
  for (const [k, v] of [["devil", 1], ["angel", 2]]) {
    const a = HEAVEN_SPOTS[k], clx = a.x / TILE - HEAVEN_CLOUD.x0, cly = a.y / TILE - HEAVEN_CLOUD.y0, R = a.r / TILE;
    for (let ly = Math.floor(cly - R - 1); ly <= cly + R + 1; ly++) for (let lx = Math.floor(clx - R - 1); lx <= clx + R + 1; lx++)
      if (Math.hypot(lx + 0.5 - clx, ly + 0.5 - cly) <= R) put(lx, ly, T.HALO_FLOOR, v);
  }
  // the shops
  for (const [kind, b] of Object.entries(HEAVEN_SHOPS)) {
    const [bt, dt] = kind === "clap" ? [T.SHOP, T.SHOP_DOOR] : kind === "power" ? [T.POWER_HUB, T.POWER_DOOR] : [T.TRADE_HUB, T.TRADE_DOOR];
    for (let ty = b.y0; ty < b.y0 + b.h; ty++) for (let tx = b.x0; tx < b.x0 + b.w; tx++) tiles[at(tx, ty)] = ty === b.doorTy && (tx === b.doorTx || tx === b.doorTx + 1) ? dt : bt;
    for (let tx = b.doorTx; tx <= b.doorTx + 1; tx++) for (let ty = b.doorTy + 1; ty <= hyT(71); ty++) tiles[at(tx, ty)] = T.GOLD_PATH;
  }
  // the pearly gates (the way back)
  for (let ly = 92; ly <= 93; ly++) for (let lx = 52; lx <= 57; lx++) put(lx, ly, T.HEAVEN_GATE);
  // a few cloud pillars
  for (const [lx, ly] of [[12, 30], [98, 30], [10, 56], [100, 56], [30, 88], [80, 88], [44, 46], [66, 46], [16, 82], [94, 82], [40, 8], [70, 8]])
    if (get(lx, ly) === T.CLOUD) put(lx, ly, T.CLOUD_PILLAR, Math.floor(hash2(lx, ly, 47) * 4));
}

// ---- collision + movement (identical on client and server) --------------------
// `ghost`: a downed player's ghost may drift over water but nothing else.
function solidAt(world, tx, ty, ghost) {
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true; // map edge is a wall
  // Until an admin reveals the sea, the island's edge is the edge of the world, exactly as before.
  if (world.seaOpen === false && tx < SEA.w && (tx < OX || ty < OY || tx >= OX + MAIN_MAP_W || ty >= OY + ISLAND_H)) return true;
  const tile = world.tiles[ty * MAP_W + tx];
  if (tile === T.WATER || tile === T.DEEP || tile === T.MURKY || tile === T.MURKY_DEEP || tile === T.HEAVEN_LAKE || tile === T.HEAVEN_DEEP) return !ghost;
  return tile === T.TREE || tile === T.ROCK || tile === T.CAVE_WALL || tile === T.BUILDING || tile === T.FOUNTAIN ||
    tile === T.SHOP || tile === T.SHOP_DOOR || tile === T.POWER_HUB || tile === T.POWER_DOOR ||
    tile === T.TRADE_HUB || tile === T.TRADE_DOOR || tile === T.ARENA_PILLAR || tile === T.PALM || tile === T.STALL ||
    tile === T.CAVE_POOL || tile === T.CAVE_CRYSTAL || tile === T.CAVE_MUSHROOM ||
    tile === T.SKY || tile === T.CLOUD_PILLAR || tile === T.HEAVEN_GATE;
}
export function solidTile(world, tx, ty) { return solidAt(world, tx, ty, false); }

function collides(world, x, y, ghost) {
  const x0 = Math.floor((x - RADIUS) / TILE), x1 = Math.floor((x + RADIUS) / TILE);
  const y0 = Math.floor((y - RADIUS) / TILE), y1 = Math.floor((y + RADIUS) / TILE);
  for (let ty = y0; ty <= y1; ty++)
    for (let tx = x0; tx <= x1; tx++) if (solidAt(world, tx, ty, ghost)) return true;
  return false;
}
export function collidesAt(world, x, y) { return collides(world, x, y, false); }

const DIAG = 0.7071067811865476;
const DIST = SPEED * STEP;

// Keep arena entry/exit rules identical for walking and dash movement.
function applyArenaConstraint(p, startX, startY) {
  if (p.isEnemy || p.ghost) return;
  if (p.arenaLock) {
    const lair = ELITE_LAIRS.find((item) => item.id === p.arenaLock);
    if (!lair) p.arenaLock = null;
    else {
      const cx = (lair.x + 0.5) * TILE, cy = (lair.y + 0.5) * TILE;
      if (Math.hypot(p.x - cx, p.y - cy) > ELITE_ARENA_LOCK_RADIUS) {
        p.x = startX; p.y = startY;
      }
    }
  }
  // The Elder Worldbreaker's ring. It only seals people who walk in from outside, so someone standing on the
  // road through the middle when it's summoned can still walk away.
  if (p.wbLock) {
    if (!p.wbArenaActive) p.wbLock = false;
    else if (Math.hypot(p.x - WB_ARENA.x, p.y - WB_ARENA.y) > WB_ARENA_LOCK_RADIUS) { p.x = startX; p.y = startY; }
  } else if (p.wbArenaActive && Math.hypot(p.x - WB_ARENA.x, p.y - WB_ARENA.y) <= WB_ARENA_ENTER_RADIUS
    && Math.hypot(startX - WB_ARENA.x, startY - WB_ARENA.y) > WB_ARENA_ENTER_RADIUS) p.wbLock = true;
  if (!p.arenaLock && !p.disableArenaLocks) {
    for (const lair of ELITE_LAIRS) {
      if (p.activeEliteLairs && !p.activeEliteLairs.has(lair.id)) continue;
      const cx = (lair.x + 0.5) * TILE, cy = (lair.y + 0.5) * TILE;
      if (Math.hypot(p.x - cx, p.y - cy) <= ELITE_ARENA_ENTER_RADIUS) {
        p.arenaLock = lair.id;
        break;
      }
    }
  }
}

// Moves player `p` ({x, y}) by one WASD step in direction (dx, dy), each -1, 0 or 1.
// Slides along walls. Uses only + * and constants so results are bit-identical everywhere.
export function moveStep(world, p, dx, dy) {
  dx = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  dy = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  if (dx === 0 && dy === 0) return;
  const startX = p.x, startY = p.y;
  const speedScale = p.isEnemy ? 1 : Math.max(0.85, Math.min(15, Number(p.speedScale) || 1));
  const d = (dx !== 0 && dy !== 0 ? DIST * DIAG : DIST) * speedScale;
  const ghost = !!p.ghost;
  const nx = p.x + dx * d;
  if (!collides(world, nx, p.y, ghost) && !keepOut(p, nx, p.y)) p.x = nx;
  const ny = p.y + dy * d;
  if (!collides(world, p.x, ny, ghost) && !keepOut(p, p.x, ny)) p.y = ny;
  applyArenaConstraint(p, startX, startY);
}

// Server-only dash translation. Unlike WASD's eight directions, this preserves
// the full mouse aim vector and uses a fractional final substep so unobstructed
// dashes travel their configured distance rather than a rounded number of tiles.
// Tile collisions and arena locks are checked on every short substep. The return
// value is the actual straight-line displacement after collisions/arena limits.
export function moveVectorDistance(world, p, dx, dy, distance) {
  const length = Math.hypot(dx, dy);
  const requested = Math.max(0, Number.isFinite(distance) ? distance : 0);
  if (length < 1e-9 || requested <= 0) return 0;
  const ux = dx / length, uy = dy / length;
  const startX = p.x, startY = p.y;
  let remaining = requested;
  let guard = 0;
  const maxSteps = Math.ceil(requested / DIST) + 2;
  while (remaining > 1e-7 && guard++ < maxSteps) {
    const step = Math.min(DIST, remaining);
    const oldX = p.x, oldY = p.y;
    const nx = p.x + ux * step;
    if (!collides(world, nx, p.y) && !keepOut(p, nx, p.y)) p.x = nx;
    const ny = p.y + uy * step;
    if (!collides(world, p.x, ny) && !keepOut(p, p.x, ny)) p.y = ny;
    applyArenaConstraint(p, oldX, oldY);
    const moved = Math.hypot(p.x - oldX, p.y - oldY);
    if (moved < 1e-7) break; // a solid wall or arena boundary stopped the dash
    remaining -= step;
  }
  return Math.hypot(p.x - startX, p.y - startY);
}
