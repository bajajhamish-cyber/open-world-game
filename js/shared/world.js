// ============================================================================
// SHARED WORLD CODE
// The website and the server both run this exact file, so they always agree on
// where every tree, rock, building and path is. The copy in site/js/shared and
// the copy in server/src/shared MUST stay identical.
// ============================================================================

export const WORLD_VERSION = 33; // progression tracks, combat regeneration, cave and sync update
// ---- levels (from XP) ------------------------------------------------------------
// Total XP needed to REACH a level: level 1 = 0, level 2 = 100, level 3 = 300, level 4 = 600, level 5 = 1000...
// (each level needs 100 more XP than the one before: 4 kills, then 8, then 12...)
export const xpForLevel = (L) => 50 * L * (L - 1);
export function levelOf(xp) {
  const total = Math.max(0, Number(xp) || 0);
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + 0.08 * total)) / 2));
  // Correct floating-point rounding at exact level boundaries.
  while (level > 1 && total < xpForLevel(level)) level--;
  while (total >= xpForLevel(level + 1)) level++;
  return level;
}

export const WORLD_SEED = 1337;

export const TILE = 32; // pixels per tile
export const MAIN_MAP_W = 140; // original overworld width
export const MAP_W = 220; // includes the isolated Eldritch Caverns region
export const MAP_H = 140;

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
};
// Only obstacle/building tiles block movement; arena floors and rings are walkable.

export const BUILDING_COLORS = 6;
export const CITY_SIZE = 32; // tiles
export const CITIES = [
  { name: "Ashford", x: 18, y: 18 },
  { name: "Brightwater", x: 104, y: 18 },
  { name: "Stonebridge", x: 61, y: 96 },
];

// Five fixed mini-boss arenas in the wilderness. Coordinates are tile coordinates;
// both client and server use these exact locations. Each elite respawns at its own lair.
export const ELITE_ARENA_ENTER_RADIUS = 8.25 * TILE;
export const ELITE_ARENA_LOCK_RADIUS = 9.5 * TILE;

export const ELITE_LAIRS = Object.freeze([
  { id: "ravager", name: "Ravager", arena: "Ashen Pit", x: 25, y: 76, hue: 8, accent: "#f05b45" },
  { id: "spellguard", name: "Spellguard", arena: "Runebound Sanctum", x: 114, y: 75, hue: 270, accent: "#b98bff" },
  { id: "veteran", name: "Veteran", arena: "Champion's Ring", x: 42, y: 115, hue: 38, accent: "#f0c36b" },
  { id: "windrunner", name: "Windrunner", arena: "Tempest Circuit", x: 112, y: 116, hue: 188, accent: "#5de5ed" },
  { id: "stonebreaker", name: "Stonebreaker", arena: "Broken Crown Arena", x: 42, y: 62, hue: 25, accent: "#c79a70" },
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
  return Math.hypot(x - SHOP.doorX, y - SHOP.doorY) <= SHOP.range;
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
  return Math.hypot(x - POWER_HUB.doorX, y - POWER_HUB.doorY) <= POWER_HUB.range;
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
  return Math.hypot(x - TRADE_HUB.doorX, y - TRADE_HUB.doorY) <= TRADE_HUB.range;
}

// The natural cave mouth replaces the old Eldritch Keeper/Vault location in the
// overworld. Pressing F here teleports into the separate Caverns map.
export const TOKEN_CAVE = Object.freeze({ x0: 63, y0: 3, w: 14, h: 10, doorX: 70.5 * TILE, doorY: 12.5 * TILE,
  centerX: 70 * TILE, centerY: 8 * TILE, radius: 7 * TILE, entryRange: 76 });
// The Caverns are a separate map region inside the same Durable Object world
// grid. Coordinates are intentionally isolated from the surface map and are
// rendered with their own camera bounds and minimap.
export const CAVE_MAP = Object.freeze({
  x0: 150, y0: 30, w: 70, h: 80,
  entranceX: 156.5 * TILE, entranceY: 70.5 * TILE,
  exitX: 151.5 * TILE, exitY: 70.5 * TILE, exitRange: 78,
  keeperX: 180 * TILE, keeperY: 70 * TILE,
  bossX: 207 * TILE, bossY: 70 * TILE,
});
export const BOB_NPC = Object.freeze({ x: (CITIES[0].x + 10.5) * TILE, y: (CITIES[0].y + 20.5) * TILE, houseX: (CITIES[0].x + 6.5) * TILE, houseY: (CITIES[0].y + 24.5) * TILE });
export const CAVE_ENEMY_SPAWNS = Object.freeze([
  [164.5*TILE, 53.5*TILE], [169.5*TILE, 87.5*TILE], [187.5*TILE, 53.5*TILE],
  [190.5*TILE, 87.5*TILE], [199.5*TILE, 63.5*TILE],
]);
// Keeper sanctuary: the open chamber around the Eldritch Keeper. Cave enemies
// (Cave Stalkers and the Cavern Warden) can never step, dash or be pulled into it.
export const KEEPER_SANCTUARY = Object.freeze({ x0: 176 * TILE, y0: 66 * TILE, x1: 185 * TILE, y1: 75 * TILE });
export function insideKeeperSanctuary(x, y, pad = 0) {
  return x > KEEPER_SANCTUARY.x0 - pad && x < KEEPER_SANCTUARY.x1 + pad && y > KEEPER_SANCTUARY.y0 - pad && y < KEEPER_SANCTUARY.y1 + pad;
}
const isCaveEnemy = (p) => p.isEnemy && (p.kind === "cave" || p.kind === "caveBoss");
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
  return enteringKeeper || enteringExitPocket || enteringEntrancePocket;
}
// Player level needed for each feature (enforced by the server, mirrored in the client UI).
export const UNLOCK_LEVELS = Object.freeze({ chat: 3, trading: 5, cave: 8 });
export function nearTokenCaveDoor(x, y) { return Math.hypot(x - TOKEN_CAVE.doorX, y - TOKEN_CAVE.doorY) <= TOKEN_CAVE.entryRange; }
export function insideTokenCave(x, y) { return x >= (CAVE_MAP.x0 + 1) * TILE && x <= (CAVE_MAP.x0 + CAVE_MAP.w - 1) * TILE && y >= (CAVE_MAP.y0 + 1) * TILE && y <= (CAVE_MAP.y0 + CAVE_MAP.h - 1) * TILE; }
// Arrival pocket just inside the Caverns. Anyone standing in it can neither be
// damaged nor deal damage (see GameRoom.isSpawnProtectedFrom), so the entrance
// cannot be spawn-camped, and hostile NPCs cannot step into it.
export const CAVE_ENTRANCE_POCKET_RADIUS = 2.25 * TILE;
export function inCaveEntrancePocket(x, y) { return insideTokenCave(x, y) && Math.hypot(x - CAVE_MAP.entranceX, y - CAVE_MAP.entranceY) < CAVE_ENTRANCE_POCKET_RADIUS; }
export function nearTokenCaveExit(x, y) { return insideTokenCave(x,y) && Math.hypot(x-CAVE_MAP.exitX,y-CAVE_MAP.exitY) <= CAVE_MAP.exitRange; }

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

  for (let y = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++) variant[y * MAP_W + x] = Math.floor(hash2(x, y, 11) * 4);

  // 1) dirt roads joining the cities (2 tiles wide)
  const [A, B, C] = CITIES;
  const roadY = A.y + 10;
  const roadX = C.x + 10;
  for (let y = roadY; y <= roadY + 1; y++) for (let x = A.x + CITY_SIZE; x <= B.x - 1; x++) set(x, y, T.ROAD);
  for (let y = roadY + 2; y <= C.y - 1; y++) for (let x = roadX; x <= roadX + 1; x++) set(x, y, T.ROAD);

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
        const style = Math.floor(hash2(bx, by, WORLD_SEED + c.x * 7 + c.y) * 3);
        for (const [rx, ry, rw, rh] of blockStyles[style]) {
          if (px >= rx && px < rx + rw && py >= ry && py < ry + rh) {
            set(x, y, T.BUILDING);
            variant[y * MAP_W + x] = Math.floor(hash2(c.x + bx * 10 + rx, c.y + by * 10 + ry, 99) * BUILDING_COLORS);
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

  // 2f) isolated Eldritch Caverns map. The rock belt separates it from the
  // surface coordinates; transitions happen at the old Keeper site, not by walking here.
  for (let y = 0; y < MAP_H; y++) for (let x = MAIN_MAP_W; x < MAP_W; x++) set(x, y, T.CAVE_WALL);
  const caveFloor = (x0,y0,x1,y1) => { for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++) set(x,y,T.CAVE_FLOOR); };
  // Main tunnel and broad central sanctuary.
  caveFloor(150,68,178,72); caveFloor(168,61,190,79); caveFloor(178,64,188,76);
  // Northern and southern branching paths with chambers.
  caveFloor(164,49,168,68); caveFloor(164,49,193,53); caveFloor(190,43,212,59);
  caveFloor(164,72,168,91); caveFloor(164,87,193,91); caveFloor(190,81,212,97);
  // Large boss arena at the far end, connected by a narrow approach.
  caveFloor(188,68,219,72); caveFloor(198,59,217,81);
  // Side chambers, narrow galleries and dead-end alcoves make the Caverns
  // feel less like two straight hallways. All branches reconnect to the main
  // tunnels, while the Keeper sanctuary and all spawn pads stay clear.
  caveFloor(156,58,162,63); caveFloor(159,63,161,68);
  caveFloor(171,38,180,44); caveFloor(174,44,176,61);
  caveFloor(194,35,204,42); caveFloor(198,42,200,58);
  caveFloor(171,96,180,102); caveFloor(174,91,176,96);
  caveFloor(194,99,205,105); caveFloor(200,95,202,100);
  caveFloor(208,55,216,60); caveFloor(211,60,213,68);
  caveFloor(208,81,216,86); caveFloor(211,79,213,81);
  // A few natural pillars and boulder clusters create cover without blocking routes.
  for (const [x,y] of [[160,65],[160,76],[173,57],[173,83],[184,48],[184,93],[194,55],[194,85],[213,62],[213,78],[205,65],[205,75], [158,60],[180,40],[201,38],[177,100],[203,102],[215,57],[215,84]]) set(x,y,T.CAVE_WALL);
  // Open the entrance through the western wall and mark the interior threshold.
  for(let y=69;y<=71;y++) set(150,y,T.CAVE_FLOOR);
  set(151,70,T.CAVE_FLOOR); set(152,70,T.CAVE_FLOOR);
  // The keeper sanctuary is kept open and safe to stand in, but remains PvP/combat enabled.
  caveFloor(176,66,184,74);

  // 3) wilderness: forests and rocky patches on open grass (never on cities/roads)
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const i = y * MAP_W + x;
      if (tiles[i] !== T.GRASS || inCityZone(x, y, 2)) continue;
      const forest = valueNoise(x / 10, y / 10, WORLD_SEED);
      const rocky = valueNoise(x / 7 + 50, y / 7 + 50, WORLD_SEED + 1);
      const r = hash2(x, y, WORLD_SEED + 2);
      if (forest > 0.58 ? r < 0.5 : r < 0.02) {
        tiles[i] = T.TREE;
        variant[i] = Math.floor(hash2(x, y, 13) * 3);
      } else if (rocky > 0.7 ? r > 0.88 : r > 0.992) {
        tiles[i] = T.ROCK;
        variant[i] = Math.floor(hash2(x, y, 17) * 3);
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


  return { tiles, variant, spawns };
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
    const cx = Math.floor(MAIN_MAP_W / 2), cy = Math.floor(MAP_H / 2);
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

// ---- collision + movement (identical on client and server) --------------------
function solidAt(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true; // map edge is a wall
  const tile = world.tiles[ty * MAP_W + tx];
  return tile === T.TREE || tile === T.ROCK || tile === T.CAVE_WALL || tile === T.BUILDING || tile === T.FOUNTAIN ||
    tile === T.SHOP || tile === T.SHOP_DOOR || tile === T.POWER_HUB || tile === T.POWER_DOOR ||
    tile === T.TRADE_HUB || tile === T.TRADE_DOOR || tile === T.ARENA_PILLAR;
}

function collides(world, x, y) {
  const x0 = Math.floor((x - RADIUS) / TILE), x1 = Math.floor((x + RADIUS) / TILE);
  const y0 = Math.floor((y - RADIUS) / TILE), y1 = Math.floor((y + RADIUS) / TILE);
  for (let ty = y0; ty <= y1; ty++)
    for (let tx = x0; tx <= x1; tx++) if (solidAt(world, tx, ty)) return true;
  return false;
}

const DIAG = 0.7071067811865476;
const DIST = SPEED * STEP;

// Keep arena entry/exit rules identical for walking and dash movement.
function applyArenaConstraint(p, startX, startY) {
  if (p.isEnemy) return;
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
  const nx = p.x + dx * d;
  if (!collides(world, nx, p.y) && !keepOut(p, nx, p.y)) p.x = nx;
  const ny = p.y + dy * d;
  if (!collides(world, p.x, ny) && !keepOut(p, p.x, ny)) p.y = ny;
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
