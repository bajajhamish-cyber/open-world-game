import {
  TILE, MAP_W, MAIN_MAP_W, MAP_H, STEP, RADIUS, T, WORLD_VERSION, GAME_BUILD, levelOf, xpForLevel, generateWorld, setEliteArenasEnabled, moveStep, SHOP, nearShopDoor, ELITE_LAIRS, CITIES, ELITE_ARENA_ENTER_RADIUS, ELITE_ARENA_LOCK_RADIUS,
  E_ARC, E_RANGE, E_COOLDOWN_MS, E_ACTIVE_MS, Q_ANGLE, Q_RANGE, Q_COOLDOWN_MS, WINDUP_MS, POWER_HUB, nearPowerHubDoor, TRADE_HUB, nearTradeHubDoor, TOKEN_CAVE, CAVE_MAP, BOB_NPC, WB_ARENA, MURKY, MURKY_DOCK, CAVE_VIEW, insideMurky, nearTokenCaveDoor, nearTokenCaveExit, insideTokenCave, UNLOCK_LEVELS,
  ISLAND_X, ISLAND_Y, ISLAND_H, ISLAND, SEA, onIsland, DOCKS, SEA_ISLANDS, WARDEN_ARENA, setCaveRevamped, caveRevamped, SEA_ISLAND_SHALLOW,
  HEAVEN_VIEW, HEAVEN_SHOPS, insideHeaven, CAVE_BLOCK_END,
} from "./shared/world.js";
import { createHeaven } from "./heaven-client.js"; // v53 Heaven
import { weaponOf, AXE, lifeDeathName } from "./shared/heaven-data.js";
import { EXTRA_MAIN_UNITS } from "./shared/rebirth-data.js";
import { createSea } from "./sea-client.js";
import { startCinema } from "./cinema.js";
import * as audio from "./audio.js"; // v50: music and sound effects (all made in the browser)
import { RELEASE_REVEAL_MS } from "./shared/cinema.js";
import * as caveUi from "./cave-client.js"; // v50 Caverns revamp
import { createQuests } from "./quest-client.js";
import { WS_URL, CC_EMAIL_DOMAIN } from "../config.js";
import { samplePosition } from "./shared/interpolation.js";
import { drawLook } from "./cc-acc.js";
import { startBobCutscene, drawBobNamePlate } from "./bob-cutscene.js";
import * as shop from "./shop.js";
import * as powerShop from "./power-shop.js";
import * as social from "./social.js";
import { createAdmin } from "./admin.js";

// ---------------------------------------------------------------------------
// How accuracy works
//  * The server is the single source of truth for every position.
//  * YOUR player is predicted locally (instant response) with the exact same
//    movement code as the server; each server snapshot tells us which of your
//    inputs it has processed, and we replay the rest on top (reconciliation).
//  * OTHER players are drawn ~150 ms in the past, interpolated between server
//    snapshots, so they move smoothly and only ever at places they really were.
// ---------------------------------------------------------------------------

const INTERP_MS = 150; // three 20 Hz snapshots of interpolation buffer for smoother remote NPC/player movement
const LOCAL_SNAP_DISTANCE = 300; // the longest dash is 250 units (Ultra Dash); blend dash corrections instead of snapping
const SEND_MS = 100; // batch two 20 Hz movement samples per WebSocket message
const PING_INTERVAL_MS = 25_000; // keep the WebSocket active without frequent billable ping messages
const $ = (id) => document.getElementById(id);
const actDateFormatter = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit",
});
function actDayKey(timestamp = Date.now()) {
  const parts = Object.fromEntries(actDateFormatter.formatToParts(new Date(timestamp)).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

const world = generateWorld();
const tiles = world.tiles;
const variant = world.variant;

// Index static foreground props by tile row once. The renderer still draws
// them at the same depth point, but no longer scans every visible tile on
// every animation frame just to discover a few trees, rocks and arena pillars.
const worldPropsByRow = Array.from({ length: MAP_H }, () => []);
for (let ty = 0; ty < MAP_H; ty++) {
  const row = worldPropsByRow[ty];
  for (let tx = 0; tx < MAP_W; tx++) {
    const i = ty * MAP_W + tx, type = tiles[i];
    if (type === T.TREE || type === T.ROCK || type === T.ARENA_PILLAR || type === T.PALM) {
      row.push({ tx, type, variant: variant[i] });
    }
  }
}
let clientMegaBossActive = false;
// v51 signature moves: circles, lines and rings that fill in as they get closer to landing.
const MOVE_COLORS = { rampage: "#ff5948", runeRing: "#c18aff", crossCut: "#ffd27a", galeLanes: "#73f4ff", faultLine: "#d6a16a",
  meteorRain: "#ff9b3d", quakeRing: "#ffcf57", voidLances: "#b98cff", kernelPanic: "#7dff9a" };
function drawShapeTelegraph(f, t, age) {
  const color = MOVE_COLORS[f.move] || "#ffffff", pulse = 0.5 + 0.5 * Math.sin(age / 85);
  ctx.globalAlpha = 0.25 + 0.6 * t; ctx.strokeStyle = color; ctx.lineWidth = 3 + 3 * t; ctx.setLineDash(t > 0.8 ? [] : [12, 8]);
  ctx.fillStyle = color + (t > 0.8 ? "44" : "22");
  for (const s of f.points || []) {
    ctx.beginPath();
    if (s.s === "c") { ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(s.x, s.y, s.r * t, 0, Math.PI * 2); ctx.fill(); }
    else if (s.s === "d") { ctx.arc(s.x, s.y, s.r2, 0, Math.PI * 2); ctx.moveTo(s.x + s.r1, s.y); ctx.arc(s.x, s.y, s.r1, 0, Math.PI * 2, true); ctx.fill("evenodd"); ctx.stroke(); }
    else if (s.s === "l") {
      const a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1), hx = Math.sin(a) * s.w / 2, hy = -Math.cos(a) * s.w / 2;
      ctx.moveTo(s.x1 + hx, s.y1 + hy); ctx.lineTo(s.x2 + hx, s.y2 + hy); ctx.lineTo(s.x2 - hx, s.y2 - hy); ctx.lineTo(s.x1 - hx, s.y1 - hy); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  if (t > 0.85) { ctx.globalAlpha = (t - 0.85) / 0.15 * (0.5 + 0.5 * pulse); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; for (const s of f.points || []) { ctx.beginPath(); if (s.s === "c") ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); else if (s.s === "d") ctx.arc(s.x, s.y, s.r2, 0, Math.PI * 2); else { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); } ctx.stroke(); } }
}
let wbToastAt = 0;
function wbSealedToast() {
  if (performance.now() - wbToastAt < 3000) return; wbToastAt = performance.now();
  const toast = document.getElementById("toast"); if (!toast) return;
  toast.textContent = "⚔ The Elder Worldbreaker's arena is sealed! You can't leave until it's beaten.";
  toast.hidden = false; clearTimeout(wbSealedToast.t); wbSealedToast.t = setTimeout(() => { toast.hidden = true; }, 6500);
}
function syncMegaBossArena(active) {
  active = !!active; if (active === clientMegaBossActive) return;
  clientMegaBossActive = active; setEliteArenasEnabled(world, !active);
  for (const row of worldPropsByRow) row.length = 0;
  for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) {
    const i = ty * MAP_W + tx, type = tiles[i];
    if (type === T.TREE || type === T.ROCK || type === T.ARENA_PILLAR || type === T.PALM) worldPropsByRow[ty].push({ tx, type, variant: variant[i] });
  }
  groundChunkCache.clear();
}

const canvas = $("game");
const ctx = canvas.getContext("2d");
const mmCanvas = $("minimap");
const mmCtx = mmCanvas.getContext("2d");
const caveMmCanvas = $("caveMinimap");
const caveMmCtx = caveMmCanvas.getContext("2d");

const GRASS = ["#4f9d4f", "#52a152", "#4b974b", "#559f50"];
const PATH = ["#c4bdb0", "#b9b2a5"];
const ROAD = ["#a98a62", "#a08259", "#b0916a", "#a68760"];
const ROOF = ["#b5523b", "#3b6fb5", "#7a4fb5", "#c79a2f", "#3f8f7f", "#a64d79"];
const TREE = [["#2f7d32", "#43a047"], ["#276b2c", "#388e3c"], ["#3b8a3a", "#58b055"]];
const ROCKS = ["#8b8d92", "#7a7c82", "#9a9ca0"];

// Static terrain is expensive to repaint tile-by-tile every animation frame.
// Cache 16x16-tile canvases and retain only the most recently viewed chunks.
// Trees, rocks, pillars, arena glows, players and effects remain dynamic and are
// still drawn in the original depth order above this cached ground layer.
const GROUND_CHUNK_TILES = 16;
const GROUND_CHUNK_PX = GROUND_CHUNK_TILES * TILE;
const GROUND_CHUNK_LIMIT = 20; // up to ~20 MiB of 512x512 RGBA terrain canvases
const groundChunkCache = new Map();
function getGroundChunk(cx, cy) {
  const key = `${cx},${cy}`;
  const cached = groundChunkCache.get(key);
  if (cached) {
    groundChunkCache.delete(key);
    groundChunkCache.set(key, cached); // LRU: recently visible chunks stay hot
    return cached;
  }
  const tileX = cx * GROUND_CHUNK_TILES, tileY = cy * GROUND_CHUNK_TILES;
  const tilesWide = Math.min(GROUND_CHUNK_TILES, MAP_W - tileX);
  const tilesHigh = Math.min(GROUND_CHUNK_TILES, MAP_H - tileY);
  const chunk = document.createElement("canvas");
  chunk.width = Math.max(1, tilesWide * TILE);
  chunk.height = Math.max(1, tilesHigh * TILE);
  const groundCtx = chunk.getContext("2d", { alpha: false });
  groundCtx.setTransform(1, 0, 0, 1, -tileX * TILE, -tileY * TILE);
  for (let ty = tileY; ty < tileY + tilesHigh; ty++) {
    for (let tx = tileX; tx < tileX + tilesWide; tx++) drawGround(tx, ty, groundCtx);
  }
  groundCtx.setTransform(1, 0, 0, 1, 0, 0);
  groundChunkCache.set(key, chunk);
  if (groundChunkCache.size > GROUND_CHUNK_LIMIT) {
    const oldestKey = groundChunkCache.keys().next().value;
    const oldest = groundChunkCache.get(oldestKey);
    if (oldest) { oldest.width = 0; oldest.height = 0; }
    groundChunkCache.delete(oldestKey);
  }
  return chunk;
}

// Two distinct minimap backings. Only the map the player is currently in is
// shown. Surface map: 140x140 tiles at 1 px/tile. Caverns: 70x80 tiles at
// 2 px/tile. Both are padded into a square 160x160 canvas without stretching.
const MM_SIZE = 160;
const MM_PALETTE = [
  [79,157,79],[196,189,176],[169,136,95],[36,96,44],[125,127,133],[170,80,60],
  [74,163,216],[238,222,186],[196,62,62],[100,194,210],[42,130,158],[203,153,107],
  [123,77,48],[70,78,88],[38,43,54],[102,91,82],[61,65,73],[25,29,37],
  [47,143,201],[24,82,140],[232,211,155],[160,116,74],[60,150,70],[200,120,200],[20,32,30], // v50: water, deep, sand, pier, palm, stall, Null floor
  [30,70,130],[140,220,245],[200,90,190], // v50 Caverns: underground lake, crystals, giant mushrooms
];
function makeMinimapBase(bounds, scale, offsetX, offsetY) {
  const canvas = document.createElement("canvas");
  canvas.width = MM_SIZE; canvas.height = MM_SIZE;
  const c = canvas.getContext("2d");
  c.fillStyle = "#10151b"; c.fillRect(0, 0, MM_SIZE, MM_SIZE);
  for (let ty = 0; ty < bounds.h; ty++) for (let tx = 0; tx < bounds.w; tx++) {
    const tile = tiles[(bounds.y0 + ty) * MAP_W + bounds.x0 + tx];
    const [r,g,b] = MM_PALETTE[tile] || MM_PALETTE[0];
    c.fillStyle = `rgb(${r},${g},${b})`;
    c.fillRect(offsetX + tx * scale, offsetY + ty * scale, scale, scale);
  }
  return canvas;
}
const mmBase = makeMinimapBase({ x0: ISLAND_X, y0: ISLAND_Y, w: MAIN_MAP_W, h: ISLAND_H }, 1, 10, 10);
const mmX = (x) => 10 + x / TILE - ISLAND_X, mmY = (y) => 10 + y / TILE - ISLAND_Y; // world px -> island minimap px
let caveMmBase = makeMinimapBase(CAVE_MAP, caveUi.CAVE_MM.scale, caveUi.CAVE_MM.ox, caveUi.CAVE_MM.oy); // hidden under fog until explored
// v50 release gate: revealing the sea releases the whole update. Before that the Caverns are the old ones,
// and quests, ghosts, What's New and the Ship upgrades tab stay hidden.
function setReleased(open) {
  open = !!open;
  const was = !!world.seaOpen;
  world.seaOpen = open;
  if (setCaveRevamped(world, open)) { groundChunkCache.clear(); caveMmBase = makeMinimapBase(CAVE_MAP, caveUi.CAVE_MM.scale, caveUi.CAVE_MM.ox, caveUi.CAVE_MM.oy); }
  document.body.classList.toggle("preRelease", !open);
  if (was !== open) quests.refresh?.();
}

function drawMinimaps({ inCaveMap, now, left, top, vw, vh, rx, ry, ents }) {
  mmCanvas.hidden = inCaveMap || insideHeaven(rx, ry); // v53: no chart up in Heaven
  caveMmCanvas.hidden = !inCaveMap;
  const legend = $("mmLegend");
  if (legend) legend.innerHTML = inCaveMap
    ? '<i class="caveExitDot"></i>Exit <i class="caveKeeperDot"></i>Keeper <i class="caveBossDot"></i>Warden' + (caveRevamped() ? ' <i style="background:#7dffd8"></i>Spring <i style="background:#ffd166"></i>Cache' : '')
    : '<i></i>Clap Shop <i class="powerDot"></i>Power Plaza <i class="socialDot"></i>Friends & Trading <i class="traderDot"></i>Global Trader <i class="eliteDot"></i>Elite Lairs <i class="caveExitDot"></i>Cave';

  const drawDot = (c, x, y, color, radius = 2) => {
    c.fillStyle = color; c.beginPath(); c.arc(x, y, radius, 0, Math.PI * 2); c.fill();
  };
  const drawPulse = (c, x, y, color, seed = 0) => {
    const k = ((now + seed) % 1500) / 1500;
    c.strokeStyle = color; c.lineWidth = 1.4; c.beginPath();
    c.arc(x, y, 3 + k * 4, 0, Math.PI * 2); c.stroke();
    drawDot(c, x, y, color, 2.3);
  };
  const title = (c, text, sub = "") => {
    c.fillStyle = "rgba(8,13,18,.82)"; c.fillRect(10, 3, 140, 13);
    c.font = "bold 8px Outfit,system-ui"; c.textAlign = "left";
    c.fillStyle = "#f2f5f7"; c.fillText(text, 14, 12);
    if (sub) { c.textAlign = "right"; c.fillStyle = "#c3ccd5"; c.fillText(sub, 146, 12); }
  };

  if (!inCaveMap && sea.open && !onIsland(rx, ry)) { // v50: out at sea the minimap becomes a chart of the whole sea
    mmCtx.clearRect(0, 0, MM_SIZE, MM_SIZE);
    sea.drawSeaChart(mmCtx, MM_SIZE, me, rx, ry, now);
    return;
  }
  if (!inCaveMap) {
    mmCtx.clearRect(0, 0, MM_SIZE, MM_SIZE);
    mmCtx.drawImage(mmBase, 0, 0);
    title(mmCtx, "OVERWORLD", "SURFACE MAP");
    mmCtx.strokeStyle = "rgba(255,255,255,.78)"; mmCtx.lineWidth = 1;
    mmCtx.strokeRect(mmX(left), mmY(top), vw / TILE, vh / TILE);
    for (const en of ents) if (!en.me) drawDot(mmCtx, mmX(en.x), mmY(en.y), en.e?.enemy ? "#ff5d5d" : "#8de4ff", 1.8);
    const pin = (x,y,color,seed=0) => drawPulse(mmCtx, mmX(x), mmY(y), color, seed);
    pin(SHOP.doorX, SHOP.doorY, "#f2b84b", 0);
    pin(POWER_HUB.doorX, POWER_HUB.doorY, "#5ed7e8", 180);
    pin(TRADE_HUB.doorX, TRADE_HUB.doorY, "#e6b47f", 360);
    pin(TOKEN_CAVE.doorX, TOKEN_CAVE.doorY, "#c6e7d1", 540);
    drawDot(mmCtx, mmX(BOB_NPC.x), mmY(BOB_NPC.y), "#f4d28c", 2.4);
    for (const d of activeDomains) {
      mmCtx.save(); mmCtx.strokeStyle = "rgba(180,135,255,.95)"; mmCtx.fillStyle = "rgba(145,95,220,.18)"; mmCtx.lineWidth = 1.2;
      mmCtx.beginPath(); mmCtx.arc(mmX(d[0]), mmY(d[1]), d[2] / TILE, 0, Math.PI * 2); mmCtx.fill(); mmCtx.stroke(); mmCtx.restore();
    }
    for (const drop of cubeDrops) drawDot(mmCtx, mmX(drop[1]), mmY(drop[2]), "#9cecff", 1.7);
    if (globalTrader) drawPulse(mmCtx, mmX(globalTrader.x), mmY(globalTrader.y), "#ffd166", 720);
    for (const lair of ELITE_LAIRS) drawDot(mmCtx, 10 + lair.x - ISLAND_X + .5, 10 + lair.y - ISLAND_Y + .5, lair.accent, 2.2);
    if (bossState) drawPulse(mmCtx, mmX(bossState.x), mmY(bossState.y), "#ff5b67", 900);
    if (ready) drawDot(mmCtx, mmX(rx), mmY(ry), "#ffffff", 2.8);
    return;
  }

  // v50 the Murk: no map down there, just the dark and roughly where the dock is.
  if (insideMurky(rx, ry)) {
    const c = caveMmCtx || mmCtx; if (!c) return;
    const S = c.canvas.width;
    c.clearRect(0, 0, S, S); c.fillStyle = "#030507"; c.fillRect(0, 0, S, S);
    title(c, "THE MURK", "NO MAP DOWN HERE");
    c.fillStyle = "rgba(160,190,200,.55)"; c.font = "9px Outfit,system-ui"; c.textAlign = "center";
    c.fillText("dock: east · deep murk: west", S / 2, c.canvas.height - 10);
    return;
  }
  // v50: fog of war. Only the parts of the Caverns you've already had on screen are shown.
  caveUi.drawCaveMinimap(caveMmCtx, caveMmBase, { left, top, vw, vh, rx, ry, ents, ready, drawDot, drawPulse, title });
}

// ---- state ------------------------------------------------------------------
let running = false, fatal = false;
let user = null, ws = null;
let rafId = 0, reconnectTimer = 0, hudTimer = 0, pingTimer = 0;
let retry = 0, forceToken = false;
let ready = false;
let deathInfo = null;

const me = { id: 0, x: 0, y: 0, px: 0, py: 0, hp: 20, maxHp: 20, fx: 0, fy: 1, dead: false, statePending: false, arenaLock: null };
let crownInfo = null, crownWatchUntil = 0, crownTimer = 0;
let globalTrader = null, activeDomains = [], theOneIds = new Set(), shakeUntil = 0, tokenCaveMarker = true;
let bobState = "bob", bobCutsceneAt = 0;
let cubeDrops = []; // fx/fy = facing
let wbArenaOn = false; // v50: the Elder Worldbreaker is summoned, so its arena is up
// The arena floor: a dark scorched disc with a glowing edge and a slow rune ring. The boss can't leave it or hit
// anyone outside it; you only fight it if you walk in.
function drawWbArena(now) {
  const { x, y, r } = WB_ARENA, pulse = 0.5 + 0.5 * Math.sin(now / 600);
  ctx.save();
  const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
  g.addColorStop(0, "rgba(40,18,6,.18)"); g.addColorStop(0.85, "rgba(60,24,6,.30)"); g.addColorStop(1, "rgba(255,140,40,.28)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(255,170,70,${0.55 + 0.35 * pulse})`; ctx.lineWidth = 6; ctx.shadowColor = "#ff8a2a"; ctx.shadowBlur = 18;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255,200,120,.35)"; ctx.lineWidth = 2; ctx.setLineDash([18, 14]); ctx.lineDashOffset = -now / 40;
  ctx.beginPath(); ctx.arc(x, y, r - 14, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  ctx.font = "800 15px system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "rgba(255,210,150,.85)";
  ctx.fillText("WORLDBREAKER ARENA · step in to fight", x, y - r - 12);
  ctx.restore();
}
let seq = 0;
let pending = []; // inputs sent but not yet acknowledged by the server
let outbox = [];  // inputs not yet sent
const err = { x: 0, y: 0 }; // visual smoothing of small corrections
const remote = new Map();   // id -> { name, hue, hp, maxHp, buf: [{t,x,y}] }
let clockSamples = [], clockOffset = null;
let online = 0, rtt = 0;
let acc = 0, last = 0, lastFlush = 0;
let cameraView = { scale: 1, left: 0, top: 0 };
const mouseAim = { x: 0, y: 0, active: false };

// ---- combat state -------------------------------------------------------------
// The server decides every hit. These are only for showing what it told us.
const EV_SWING = 0, EV_BEAM = 1, EV_HIT = 2, EV_WIND = 3;
const EV_FIREBALL = 4, EV_LIGHTNING = 5, EV_SHIELD = 6, EV_BLOCK = 7, EV_FLAME = 8, EV_METEOR = 9;
const EV_DASH = 10, EV_SNARE = 11, EV_STATIC = 12, EV_GALE = 13, EV_PARRY = 14, EV_SANCTUARY = 15, EV_HEAL = 16, EV_GRAVITY = 17, EV_RIFT = 18, EV_WIND_CANCEL = 19;
const EV_ELITE_CAST = 20, EV_ELITE_IMPACT = 21, EV_ELITE_PHASE = 22, EV_ELITE_SUMMON = 23, EV_ELITE_DASH = 24, EV_MINION_BOLT = 25, EV_SWORD_THROW = 40;

// ---- v50 sound: which effect goes with which event, how loud by distance, and which music where you are
const EVENT_SFX = { [EV_SWING]: "swing", [EV_BEAM]: "rift", [EV_WIND]: "windup", [EV_FIREBALL]: "fireball", [EV_SWORD_THROW]: "throw", [EV_LIGHTNING]: "lightning", [EV_SHIELD]: "shield", [EV_BLOCK]: "block",
  [EV_FLAME]: "flame", [EV_METEOR]: "meteor", [EV_DASH]: "dash", [EV_SNARE]: "snare", [EV_STATIC]: "static", [EV_GALE]: "gale", [EV_PARRY]: "parry", [EV_SANCTUARY]: "sanctuary", [EV_HEAL]: "heal",
  [EV_GRAVITY]: "gravity", [EV_RIFT]: "rift", [EV_ELITE_CAST]: "bossCast", [EV_ELITE_IMPACT]: "boom", [EV_ELITE_PHASE]: "roar", [EV_ELITE_SUMMON]: "summon", [EV_ELITE_DASH]: "dash", [EV_MINION_BOLT]: "zap",
  26: "coin", 27: "notify", 28: "roar", 30: "domain", 31: "elites", 32: "soul", 34: "theOne", 35: "petrify", 37: "slash",
  60: "cannon", 61: "shipHit", 62: "splash", 63: "sink", 64: "chest", 65: "fishCatch", 70: "glitch", 71: "boom", 72: "chest", 73: "splash" };
const EVENT_AT_3 = new Set([EV_LIGHTNING, EV_ELITE_CAST, EV_ELITE_IMPACT, EV_ELITE_SUMMON, 32, 37, 64, 72]); // these carry x, y at [3], [4]
const EVENT_EVERYWHERE = new Set([26, 27, 28, 70, 71]); // heard wherever you are
function entityPos(id) { if (id === me.id) return [me.x, me.y]; const e = remote.get(id), b = e?.buf?.[e.buf.length - 1]; return b ? [b.x, b.y] : null; }
function eventSound(ev) {
  try {
    const k = ev[0], id = ev[1];
    if (k === EV_HIT) { if (id === me.id) return audio.sfx("hurt", { gap: 0.08 }); const p = entityPos(id); if (!p) return; const d = Math.hypot(p[0] - me.x, p[1] - me.y); return audio.sfx("hit", { vol: Math.max(0, 1 - d / 900), pan: Math.max(-1, Math.min(1, (p[0] - me.x) / 700)) }); }
    const name = EVENT_SFX[k]; if (!name) return;
    if (k === 26 && id !== me.id) return;
    if (EVENT_EVERYWHERE.has(k)) return audio.sfx(name, { vol: 0.8 });
    let x = EVENT_AT_3.has(k) ? ev[3] : k === EV_ELITE_PHASE ? ev[6] : ev[2], y = EVENT_AT_3.has(k) ? ev[4] : k === EV_ELITE_PHASE ? ev[7] : ev[3];
    if (!Number.isFinite(x) || !Number.isFinite(y)) { const p = entityPos(id); if (!p) return; [x, y] = p; }
    const d = Math.hypot(x - me.x, y - me.y), mine = id === me.id, enemy = !mine && !!remote.get(id)?.enemy;
    const vol = mine ? 1 : Math.max(0, 1 - d / (k === EV_ELITE_IMPACT || k === 30 || k === 34 ? 1400 : 900)) * (enemy ? 0.75 : 0.9);
    audio.sfx(name, { vol, pan: mine ? 0 : Math.max(-1, Math.min(1, (x - me.x) / 700)), v: k === EV_ELITE_IMPACT ? 0.7 : undefined });
  } catch {}
}
const CAVE_TRACKS = ["grotto", "keeper", "crystal", "fungal", "lake", "ossuary", "warden", "tunnel"];
let lastZoneCheck = 0;
function musicZone(tiles, variant, inCave, x = me.x, y = me.y) { // the walkthrough plays the music of wherever it's showing
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), i = ty * MAP_W + tx, t = tiles?.[i], v = variant?.[i] || 0;
  if (insideMurky(x, y)) return ["murk", t === T.MURKY_DEEP ? 1 : 0]; // the Murk has its own music (heavier in the deep murk)
  if (insideHeaven(x, y)) return ["heaven", 0]; // v53
  if (inCave) return [CAVE_TRACKS[(v >> 2) & 7] || "tunnel", 0];
  if (t === T.WATER) return ["shallow", 0];
  if (t === T.DEEP) return ["deep", Math.min(2, v & 3)];
  if (t === T.NULL_FLOOR) return ["null", 0];
  return ["land", 0];
}
// The Sound button by Guide: music and effects volume, and mute.
function setupSoundButton() {
  const guide = $("guideBtn"); if (!guide || $("soundBtn")) return;
  const btn = document.createElement("button"); btn.className = "chip"; btn.id = "soundBtn"; btn.type = "button"; btn.title = "Music and sound effects";
  const pop = document.createElement("div"); pop.id = "soundPop"; pop.hidden = true;
  pop.innerHTML = `<label>Music <input type="range" id="sndMusic" min="0" max="1" step="0.05"></label><label>Effects <input type="range" id="sndSfx" min="0" max="1" step="0.05"></label><label class="sndMute"><input type="checkbox" id="sndMute"> Mute everything</label>`;
  guide.after(btn); document.body.append(pop);
  const sync = () => { const st = audio.getSettings(); btn.textContent = st.muted ? "🔇 Sound" : "🔊 Sound"; $("sndMusic").value = st.music; $("sndSfx").value = st.sfx; $("sndMute").checked = st.muted; };
  btn.addEventListener("click", (e) => { e.stopPropagation(); audio.unlock(); pop.hidden = !pop.hidden; const r = btn.getBoundingClientRect(); pop.style.left = `${r.left}px`; pop.style.top = `${r.bottom + 6}px`; sync(); });
  $("sndMusic").addEventListener("input", (e) => audio.setSettings({ music: Number(e.target.value) }));
  $("sndSfx").addEventListener("input", (e) => { audio.setSettings({ sfx: Number(e.target.value) }); audio.sfx("coin", { gap: 0.15 }); });
  $("sndMute").addEventListener("change", (e) => { audio.setSettings({ muted: e.target.checked }); sync(); });
  document.addEventListener("pointerdown", (e) => { if (!pop.hidden && !pop.contains(e.target) && e.target !== btn) pop.hidden = true; });
  sync();
}
// The music volume bar at the top right: hover the note (tap on phones) for a vertical slider. 60% to start.
function setupMusicBar() {
  const wrap = $("musicVol"), range = $("musicVolRange"), pct = $("musicVolPct"); if (!wrap || !range || wrap.dataset.ready) return;
  wrap.dataset.ready = "1";
  const show = () => { const st = audio.getSettings(), v = Math.round((st.music ?? 0.6) * 100); range.value = v; pct.textContent = `${v}%`; $("musicVolBtn").textContent = st.muted || v === 0 ? "🔇" : "🎵"; if ($("sndMusic")) $("sndMusic").value = st.music; };
  range.addEventListener("input", () => { audio.unlock(); audio.setSettings({ music: Number(range.value) / 100 }); show(); });
  range.addEventListener("keydown", (e) => e.stopPropagation()); // arrow keys move the slider, not you
  $("musicVolBtn").addEventListener("click", (e) => { e.stopPropagation(); audio.unlock(); wrap.classList.toggle("open"); show(); });
  wrap.addEventListener("pointerenter", show);
  wrap.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { range.blur(); $("musicVolBtn").blur(); wrap.classList.remove("open"); } }); // mouse away = it tucks itself back in
  document.addEventListener("pointerdown", (e) => { if (!wrap.contains(e.target)) wrap.classList.remove("open"); });
  $("sndMusic")?.addEventListener("input", show); // the Sound panel's music slider and this one stay in step
  show();
}
addEventListener("pointerdown", () => audio.unlock(), true);
addEventListener("keydown", () => audio.unlock(), true);
document.addEventListener("click", (e) => { if (e.target?.closest?.("button")) audio.sfx("click", { gap: 0.05 }); }, true);
const ATK_E = 1, ATK_Q = 2, ABILITY_1 = 3, ABILITY_2 = 4, ABILITY_SHIFT = 5;
const BEAM_MS = 280, HIT_FLASH_MS = 220, HIT_TEXT_MS = 800;
const cd = { e: 0, q: 0, a1: 0, a2: 0, shift: 0 };       // local display estimates; server sends authoritative remaining time
const atkSeq = { e: 0, q: 0, a1: 0, a2: 0, shift: 0 };   // input seq of my latest action (ignore older cooldown info)
let wantAtk = 0;                 // attack key pressed, waiting to go out with the next input
let effects = [];                // swings, beams and damage numbers being shown
const hitAt = new Map();         // player id -> server time of the latest hit (for the red flash)

// ---- input ------------------------------------------------------------------
const keys = new Set();
const touch = { id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
// v47: admin spectator/possession layer (all authority stays on the server; see admin.js)
const admin = createAdmin({
  send: (o) => send(o),
  setAtk: (code) => { wantAtk = code; },
  resetPrediction: (x, y) => { pending = []; outbox = []; if (Number.isFinite(x) && Number.isFinite(y)) { me.x = me.px = x; me.y = me.py = y; } err.x = err.y = 0; keys.clear(); },
  toast: (text) => { const t = $("toast"); t.textContent = text; t.hidden = false; clearTimeout(handle.admToast); handle.admToast = setTimeout(() => { t.hidden = true; }, 4200); },
});
// v50: the sea (ships, docks, islands, You). Presentation only; the server owns every rule.
const sea = createSea({
  send: (o) => send(o), tiles, variant: world.variant,
  toast: (text) => { const t = $("toast"); t.textContent = text; t.hidden = false; clearTimeout(handle.seaToast); handle.seaToast = setTimeout(() => { t.hidden = true; }, 4600); },
  setSeaOpen: (open) => setReleased(open),
  getPoints: () => stats?.points || 0,
  resetPrediction: (x, y, soft) => {
    pending = []; outbox = [];
    if (Number.isFinite(x) && Number.isFinite(y)) { me.x = x; me.y = y; if (!soft) { me.px = x; me.py = y; err.x = err.y = 0; } }
  },
  onShopRefused: (which) => { if (which === "clap") shop.closeShop(); else if (which === "power") powerShop.close(); else if (which === "trading") social.close(); else if (which === "token") closeTokenCaveShop(); },
  panelChanged: (open) => { if (open) { keys.clear(); wantAtk = 0; } },
  setAtk: (code) => { wantAtk = code; },
  shake: (ms) => { shakeUntil = Math.max(shakeUntil, performance.now() + (ms || 400)); },
  getStats: () => stats,
  inCave: () => insideTokenCave(me.x, me.y),
  sfx: (name) => audio.sfx(name, { gap: 0.1 }),
  setVirtualKey: (code, down) => { if (down) keys.add(code); else keys.delete(code); }, // mobile steering pad
  cinemaBusy: () => cinemaBusy(), afterCinema: (fn) => afterCinema(fn),
});
// v53: Heaven (clouds, gates, the lake, Bob's ghost and kid, the Devil and the Angel, boomerangs)
const heaven = createHeaven({
  send: (o) => send(o), getStats: () => stats, getMe: () => me, bobKilled: () => bobState === "kid",
  toast: (text) => { const t = $("toast"); t.textContent = text; t.hidden = false; clearTimeout(handle.hvToast); handle.hvToast = setTimeout(() => { t.hidden = true; }, 5200); },
  drawPlayer: (...a) => drawPlayer(...a), sfx: (name, o) => audio.sfx(name, { gap: 0.1, ...(o || {}) }),
  panelChanged: (open) => { if (open) { keys.clear(); wantAtk = 0; } },
});
const quests = createQuests({ panelChanged: (open) => { if (open) { keys.clear(); wantAtk = 0; } }, released: () => !!world.seaOpen }); // v50 quest chain (shown once the update is released)
// v50 mobile: aboard a ship, a quick tap on the water fires your cannon at that spot.
const tapAim = { x: 0, y: 0, until: 0 }, tapStart = { id: null, x: 0, y: 0, t: 0 };
// v49: click-to-possess. While an admin is spectating, find the enemy under a screen point. This only looks at the
// enemies the client already has (the `remote` map), so there is no server polling and no list to rebuild.
const ADMIN_PICK_KINDS = new Set(["normal", "apostle", "elite", "boss", "megaBoss", "minion"]);
function adminPickRadius(kind) { return (kind === "megaBoss" ? 3.2 : kind === "boss" ? 1.9 : kind === "elite" ? 1.9 : kind === "apostle" ? 1.28 : 1) * RADIUS + 10; }
function adminPickAt(clientX, clientY) {
  if (clockOffset === null) return 0;
  const wx = cameraView.left + clientX / cameraView.scale, wy = cameraView.top + clientY / cameraView.scale;
  const rt = performance.now() + clockOffset - INTERP_MS;
  let best = 0, bestD = Infinity;
  for (const [id, e] of remote) {
    const kind = e.kind || "normal";
    if (!e.enemy || e.dead || id === admin.bodyId || !ADMIN_PICK_KINDS.has(kind)) continue;
    const [x, y] = samplePos(e, rt);
    const d = Math.hypot(x - wx, y - wy);
    if (d <= adminPickRadius(kind) && d < bestD) { best = id; bestD = d; }
  }
  return best;
}
window.addEventListener("keydown", (e) => {
  if (tour.active && !tour.suspended) { // the tutorial owns the keyboard while it is open
    if (e.code === "ArrowRight" || e.code === "Enter" || e.code === "Space") { e.preventDefault(); if (!e.repeat) tour.next(); }
    else if (e.code === "ArrowLeft") { e.preventDefault(); tour.back(); }
    else if (e.code === "Escape") tour.finish();
    return;
  }
  if (powerShop.captureKey(e)) return;
  if (!running || social.isOpen() || shop.isOpen() || powerShop.isOpen() || tokenCaveOpen || bobDialogueOpen || bobCutsceneOpen || sea.isOpen() || heaven.isOpen() || quests.isOpen() || (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA"))) return;
  if (admin.onKey(e)) return;
  if (sea.onKey(e)) return; // v50: SPACE rows when you're a paddler
  if (e.code.startsWith("Arrow")) e.preventDefault();
  if (e.code === "KeyE") { if (!e.repeat) wantAtk = ATK_E; }
  else if (e.code === "KeyQ") { if (!e.repeat) wantAtk = ATK_Q; }
  else {
    const action = powerShop.actionForKey(e.code);
    if (action) { e.preventDefault(); if (!e.repeat) wantAtk = action; return; } // ability bindings take priority over movement / browser keys
  }
  keys.add(e.code);
});
for (const [id, code] of [["abE", ATK_E], ["abQ", ATK_Q]]) { // on-screen buttons (touch / mouse)
  const el = $(id);
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); wantAtk = code; });
}
for (const [id, code] of [["abPower1", ABILITY_1], ["abPower2", ABILITY_2], ["abShift", ABILITY_SHIFT]]) {
  const el = $(id);
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); if (!el.hidden) wantAtk = code; });
}
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());
canvas.addEventListener("contextmenu", (e) => { if (admin.mode === 2) e.preventDefault(); });
canvas.addEventListener("pointerdown", (e) => {
  if (admin.canPick && e.button === 0 && e.pointerType !== "touch") { // v49: spectating, so a click on an enemy becomes it
    const id = adminPickAt(e.clientX, e.clientY);
    if (id) { e.preventDefault(); admin.pick(id); return; }
  }
  const adminAtk = admin.mouseAttack(e); if (adminAtk) { e.preventDefault(); wantAtk = adminAtk; return; }
  if (e.pointerType !== "touch" || touch.id !== null) return;
  tapStart.id = e.pointerId; tapStart.x = e.clientX; tapStart.y = e.clientY; tapStart.t = performance.now();
  touch.id = e.pointerId; touch.ox = e.clientX; touch.oy = e.clientY; touch.dx = touch.dy = 0;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (e.pointerType === "mouse" || e.pointerType === "pen") {
    mouseAim.x = e.clientX; mouseAim.y = e.clientY; mouseAim.active = true;
  }
  if (e.pointerId !== touch.id) return;
  const vx = e.clientX - touch.ox, vy = e.clientY - touch.oy;
  const len = Math.sqrt(vx * vx + vy * vy);
  if (len < 16) { touch.dx = touch.dy = 0; return; }
  const ax = vx / len, ay = vy / len;
  touch.dx = ax > 0.38 ? 1 : ax < -0.38 ? -1 : 0;
  touch.dy = ay > 0.38 ? 1 : ay < -0.38 ? -1 : 0;
});
const endTouch = (e) => {
  if (e.pointerId === touch.id) { touch.id = null; touch.dx = touch.dy = 0; }
  // A short, still tap while aboard = fire the cannon (whichever button slot holds it) at the tapped spot.
  if (e.type === "pointerup" && e.pointerId === tapStart.id && sea.aboard && performance.now() - tapStart.t < 260 && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) < 14) {
    const slot = sea.cannonSlot();
    if (slot >= 0) {
      tapAim.x = cameraView.left + e.clientX / cameraView.scale; tapAim.y = cameraView.top + e.clientY / cameraView.scale; tapAim.until = performance.now() + 250;
      wantAtk = [ATK_E, ATK_Q, ABILITY_1][slot];
    }
  }
  if (e.pointerId === tapStart.id) tapStart.id = null;
};
canvas.addEventListener("pointerup", endTouch);
canvas.addEventListener("pointercancel", endTouch);

function readDir() {
  if (touch.id !== null) return [touch.dx, touch.dy];
  let dx = 0, dy = 0;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) dx -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) dx += 1;
  if (keys.has("KeyW") || keys.has("ArrowUp")) dy -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) dy += 1;
  return [dx, dy];
}

// Desktop aim is independent of WASD: convert the mouse's screen position to a
// world-space target using the same camera transform as the renderer. Touch
// controls keep their familiar movement-facing behaviour.
function readAim() {
  if (performance.now() < tapAim.until) { const dx = tapAim.x - me.x, dy = tapAim.y - me.y, len = Math.hypot(dx, dy); if (len > 0.001) return [dx / len, dy / len]; }
  if (mouseAim.active && touch.id === null) {
    const targetX = cameraView.left + mouseAim.x / cameraView.scale;
    const targetY = cameraView.top + mouseAim.y / cameraView.scale;
    const ox = admin.mode === 2 && Number.isFinite(cameraView.bx) ? cameraView.bx : me.x, oy = admin.mode === 2 && Number.isFinite(cameraView.by) ? cameraView.by : me.y;
    const dx = targetX - ox, dy = targetY - oy;
    const len = Math.hypot(dx, dy);
    if (len > 0.001) return [dx / len, dy / len];
  }
  const [dx, dy] = readDir();
  const len = Math.hypot(dx, dy);
  if (len > 0.001) return [dx / len, dy / len];
  const facingLen = Math.hypot(me.fx, me.fy) || 1;
  return [me.fx / facingLen, me.fy / facingLen];
}

// ---- networking -------------------------------------------------------------
function setStatus(text, on) {
  $("status").textContent = text;
  $("dot").classList.toggle("on", !!on);
}
function banner(text) {
  const b = $("banner");
  b.textContent = text || "";
  b.hidden = !text;
}
// The server runs a different build from this page. If the server is newer, re-download every file this page
// loaded (bypassing the browser and GitHub Pages caches) and reload once. If the server is OLDER (the site was
// uploaded before the server finished deploying), wait and reconnect instead of looping.
function updateMismatch(serverBuild, serverVer) {
  if ((serverBuild && serverBuild < GAME_BUILD) || (!serverBuild && serverVer < WORLD_VERSION)) {
    ready = false; setStatus("Updating", false); banner("The server is updating. Reconnecting in a moment…");
    try { ws?.close(); } catch {}
    return;
  }
  if (location.protocol === "file:") { // the offline copy (OpenWorld.html) can't download itself again
    return die("The game was updated. Download the new OpenWorld.html file and open that one instead.");
  }
  const key = "owBuildRefresh:" + serverBuild;
  let tries = 0; try { tries = Number(sessionStorage.getItem(key)) || 0; sessionStorage.setItem(key, String(tries + 1)); } catch {}
  if (tries >= 2) return die("The game was updated. Press Ctrl+Shift+R (or Cmd+Shift+R) to load the new version.");
  fatal = true; ready = false; setStatus("Updating", false); banner("A new update is out. Loading it…");
  const urls = new Set([location.href.split("#")[0]]);
  try { for (const r of performance.getEntriesByType("resource")) { const u = new URL(r.name); if (u.origin === location.origin && /\.(js|css|html)$/.test(u.pathname)) urls.add(u.href); } } catch {}
  Promise.all([...urls].map((u) => fetch(u, { cache: "reload" }).catch(() => {}))).finally(() => setTimeout(() => location.reload(), 300));
}

function die(text) { // unrecoverable: stop reconnecting and tell the player
  fatal = true;
  ready = false;
  setStatus("Offline", false);
  banner(text);
}

function connect() {
  if (!running || fatal) return;
  setStatus("Connecting", false);
  let sock;
  try { sock = new WebSocket(WS_URL); } catch (e) { return scheduleReconnect(); }
  ws = sock;
  sock.onopen = async () => {
    try {
      const token = await user.getIdToken(forceToken);
      forceToken = false;
      if (ws !== sock) return;
      sock.send(JSON.stringify({ t: "auth", token }));
    } catch (e) { sock.close(); }
  };
  sock.onmessage = (ev) => {
    if (ws !== sock) return;
    let m;
    try { m = JSON.parse(ev.data); } catch { return; }
    handle(m);
  };
  sock.onclose = (ev) => {
    if (ws !== sock) return;
    ws = null;
    ready = false;
    remote.clear();
    resetCombat();
    if (!running) return;
    if (ev.code === 4001) return die("This account is playing in another window. Refresh this page to play here instead.");
    if (ev.code === 4002) return die("The server is full. Try again later.");
    if (ev.code === 4003) {
      if (retry < 2) { forceToken = true; return scheduleReconnect(); }
      return die("Login could not be verified by the server. Check FIREBASE_PROJECT_ID in server/wrangler.toml.");
    }
    scheduleReconnect();
  };
}

function scheduleReconnect() {
  if (!running || fatal) return;
  retry++;
  setStatus("Reconnecting", false);
  banner("Connection lost. Reconnecting...");
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(connect, Math.min(5000, 400 * 2 ** Math.min(retry, 4)));
}

function resetCombat() {
  effects = []; hitAt.clear();
  cd.e = cd.q = cd.a1 = cd.a2 = cd.shift = 0;
  atkSeq.e = atkSeq.q = atkSeq.a1 = atkSeq.a2 = atkSeq.shift = 0;
  wantAtk = 0;
}

// "What's New": shown once per account to returning players (the server decides who). Closing it starts the
// short update walkthrough, so people who already know the game still get shown around the new stuff.
let introDecided = false, introTimer = 0;
// Returning players: the walkthrough first, then this page with the details.
const WN_SEA = 50, WN_MURK = 51;
const WN_PAGES = { sea: ["whatsNew", "whatsNewClose", WN_SEA, "update"], murk: ["whatsNewMurk", "whatsNewMurkClose", WN_MURK, "murk"] };
// Returning players: each walkthrough first, then its page. seen = the newest page they've already closed.
function updateIntro(seen = 0) {
  if (tour.active) return;
  const murk = () => showTutorial(true, "murk", () => showWhatsNew("murk", true));
  if ((Number(seen) || 0) < WN_SEA) showTutorial(true, "update", () => showWhatsNew("sea", true, murk));
  else if ((Number(seen) || 0) < WN_MURK) murk();
}
function showWhatsNew(which = "sea", afterTour = false, then = null) {
  const [id, btnId, v, mode] = WN_PAGES[which] || WN_PAGES.sea;
  const el = $(id), btn = $(btnId); if (!el || !btn || !el.hidden) return;
  if (which === "sea") btn.textContent = then ? "Next: the Murk update" : afterTour ? "Start playing" : "Show me around";
  el.hidden = false;
  const close = () => { el.hidden = true; send({ t: "whatsNewSeen", v }); btn.removeEventListener("click", close); document.removeEventListener("keydown", onKey);
    if (then) setTimeout(then, 300); else if (!afterTour) setTimeout(() => { if (!tour.active) showTutorial(true, mode); }, 300); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  btn.addEventListener("click", close);
  document.addEventListener("keydown", onKey);
  btn.focus();
}

function send(obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

let stats = null;
// ---- guided tour (first-time tutorial) ----------------------------------------
// The tutorial takes over the camera and flies around the real map, pointing at the places
// and things it talks about. The server freezes and protects your character while
// the tour plays so NPCs and other players cannot kill you mid-guide.
const wpx = (tx, ty) => [(tx + 0.5) * TILE, (ty + 0.5) * TILE];
const hubMid = (h) => [(h.x0 + h.w / 2) * TILE, (h.y0 + h.h / 2) * TILE];
const WORLD_PX_W = MAIN_MAP_W * TILE, WORLD_PX_H = ISLAND_H * TILE; // the tour frames the island
const CENTER_PX = [(ISLAND_X + Math.floor(MAIN_MAP_W / 2)) * TILE, (ISLAND_Y + Math.floor(ISLAND_H / 2)) * TILE];
const APOSTLE_CITY_MARGIN_TILES = 20; // keep in step with the server's Apostle spawn rule
const lairById = (id) => ELITE_LAIRS.find((l) => l.id === id);
const fountainPx = (c) => [(c.x + 15 + 0.5 + 1) * TILE, (c.y + 15 + 0.5 + 1) * TILE]; // centre of a city's plaza fountain

// find a plain open grass tile near (tx, ty) so demo characters never stand inside a tree
function openGrassNear(tx, ty) {
  for (let r = 0; r < 14; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = tx + dx, y = ty + dy;
      let ok = x > 2 && y > 2 && x < MAP_W - 3 && y < MAP_H - 3;
      for (let j = -1; ok && j <= 1; j++) for (let i = -1; ok && i <= 1; i++) if (tiles[(y + j) * MAP_W + x + i] !== T.GRASS) ok = false;
      if (ok) return wpx(x, y);
    }
  }
  return wpx(tx, ty);
}

const tour = { active: false, suspended: false, i: 0, cx: 0, cy: 0, ls: 0, boost: 1, lastNow: 0, stopAt: 0, el: null, inited: false, demo: null };

// world-space drawing helpers for the tour -----------------------------------
function tourPulseRing(x, y, r, color, now, w = 4) {
  const k = (now % 1500) / 1500;
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w;
  ctx.globalAlpha = 0.95; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(x, y, r + k * r * 0.9, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
const TU = () => 1 / cameraView.scale; // one screen pixel, in world pixels (keeps labels readable on the zoomed-out map views)
function tourLabel(x, y, text, color = "#ffe9a8", size = 20, sub = "", fixed = false) {
  ctx.save(); if (fixed) { ctx.translate(x, y); ctx.scale(TU(), TU()); x = 0; y = 0; }
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const pad = 10, h = size + 14 + (sub ? size * 0.7 + 4 : 0);
  ctx.font = `900 ${size}px Outfit, system-ui, sans-serif`;
  let w = ctx.measureText(text).width;
  if (sub) { ctx.font = `700 ${Math.round(size * 0.62)}px Outfit, system-ui, sans-serif`; w = Math.max(w, ctx.measureText(sub).width); }
  w += pad * 2;
  ctx.fillStyle = "rgba(8,14,22,.82)"; ctx.strokeStyle = color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h, w, h, 9); ctx.fill(); ctx.stroke();
  ctx.fillStyle = color; ctx.font = `900 ${size}px Outfit, system-ui, sans-serif`;
  ctx.fillText(text, x, y - h + size + 4);
  if (sub) { ctx.fillStyle = "#cfe0ee"; ctx.font = `700 ${Math.round(size * 0.62)}px Outfit, system-ui, sans-serif`; ctx.fillText(sub, x, y - 8); }
  ctx.restore();
}
function tourArrow(x, y, now, color = "#ffe9a8", size = 20) { // bobbing arrow whose tip sits at (x, y)
  const b = Math.sin(now / 220) * size * 0.35;
  ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = "#1a1208"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - size * 0.6, y - size * 1.5 + b); ctx.lineTo(x + size * 0.6, y - size * 1.5 + b); ctx.lineTo(x, y + b); ctx.closePath(); ctx.stroke(); ctx.fill();
  ctx.restore();
}
function tourCube(x, y, now, scale = 1, spin = true) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale); if (spin) ctx.rotate(Math.sin(now / 400) * 0.25);
  ctx.fillStyle = "rgba(120,225,255,.22)"; ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#9cecff"; ctx.strokeStyle = "#123a58"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(10, -3); ctx.lineTo(7, 10); ctx.lineTo(-7, 10); ctx.lineTo(-10, -3); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}
function tourKey(x, y, now, scale = 1, color = "#ffd166") { // a floating Apostle Key
  const b = Math.sin(now / 260) * 5 * scale;
  ctx.save(); ctx.translate(x, y + b); ctx.scale(scale, scale);
  ctx.fillStyle = color + "40"; ctx.beginPath(); ctx.arc(0, 0, 28, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(-Math.PI / 4); ctx.fillStyle = "#ffd166"; ctx.strokeStyle = "#4a2c08"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(-12, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#4a2c08"; ctx.beginPath(); ctx.arc(-12, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(-4, -2.4, 22, 4.8); ctx.strokeRect(-4, -2.4, 22, 4.8);
  ctx.fillRect(9, 2.4, 4, 7); ctx.strokeRect(9, 2.4, 4, 7); ctx.fillRect(15, 2.4, 4, 5); ctx.strokeRect(15, 2.4, 4, 5);
  ctx.restore();
}
function tourKeycap(x, y, text, scale = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = "#f4f8ff"; ctx.strokeStyle = "#35506b"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-17, -17, 34, 34, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#17283d"; ctx.font = "900 22px Outfit, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, 0, 1);
  ctx.restore();
}
function tourPath(ax, ay, bx, by, now, color, glyph) { // dotted curve with small items travelling along it
  const mx = (ax + bx) / 2, my = Math.min(ay, by) - Math.hypot(bx - ax, by - ay) * 0.22;
  ctx.save(); ctx.strokeStyle = color; ctx.globalAlpha = 0.55; ctx.lineWidth = 3; ctx.setLineDash([8, 9]);
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); ctx.stroke(); ctx.restore();
  const t = (now % 3200) / 3200, u = 1 - t;
  const px = u * u * ax + 2 * u * t * mx + t * t * bx, py = u * u * ay + 2 * u * t * my + t * t * by;
  glyph(px, py);
}

// v50: stops about the sea, quests and the rebuilt Caverns. Used by the full tutorial and by the
// update walkthrough that returning players get. Stops with when() only show if it returns true.
const seaMid = () => [(SEA.w / 2) * TILE, (SEA.h / 2) * TILE];
const westDock = () => DOCKS.find((d) => d.id === "west") || DOCKS[0];
const caveMouth = () => wpx(TOKEN_CAVE.x0 + TOKEN_CAVE.w / 2, TOKEN_CAVE.y0 + TOKEN_CAVE.h / 2);
const QUEST_STOP = { when: () => world.seaOpen,
  title: "Quests", at: () => [me.x, me.y], w: 760,
  copy: "There are 150 quests to work through. Your current one is in the top right corner, and clicking it opens the quest log. Each one pays points and XP, and only things you do after reaching a quest count towards it.",
  draw(now) { tourPulseRing(me.x, me.y, 34, "#ffd27a", now, 3); tourLabel(me.x, me.y - 62, "QUEST LOG: TOP RIGHT", "#ffd27a", 16); },
};
const SEA_STOPS = [
  { when: () => world.seaOpen,
    title: "The sea", at: seaMid, fitSea: true,
    copy: "The island sits in an ocean now. It's shallow near the coast and deep further out, where the pirates and the best fish are. Each road off the island ends at one of four docks.",
    draw(now) { for (const d of DOCKS) { tourPulseRing(d.standX, d.standY, 90, "#7fd0ff", now, 3 * TU()); tourLabel(d.standX, d.standY - 30 * TU(), d.name.toUpperCase(), "#7fd0ff", 14, "", true); } } },
  { when: () => world.seaOpen,
    title: "Getting a ship", at: () => [westDock().standX, westDock().standY], w: 900,
    copy: "Press <kbd>F</kbd> at a dock. You can roll a ship for 5,000 points (rarer ships are faster and tougher), launch one you own, or put it away again. A ship that sinks is gone for good, so be careful with the good ones.",
    draw(now) { const d = westDock(); tourPulseRing(d.standX, d.standY, 50, "#ffe9a8", now, 3); tourKeycap(d.standX, d.standY - 70, "F"); } },
  { when: () => world.seaOpen,
    title: "Sailing and fishing", at: () => [westDock().shipX - 260, westDock().shipY], w: 1000,
    copy: "The captain steers with <kbd>W</kbd> to sail, <kbd>A</kbd> and <kbd>D</kbd> to turn and <kbd>S</kbd> to brake. Friends can hop on as gunners, fishers or paddlers. Fishing fills the hold with points and XP, and you cash it in by unloading at a dock. If someone sinks you first, they take the lot. Your fish go in your fish book (the Fish book tab at any dock) when you unload, so a big catch makes you a target until you get it home.",
    draw(now) { const d = westDock(); tourLabel(d.shipX - 260, d.shipY - 60, "W  A  S  D", "#ffffff", 18, "captain steers"); } },
  { when: () => world.seaOpen,
    title: "Treasure", at: seaMid, fitSea: true,
    copy: "Every 5 minutes a chest pops up somewhere in the deep sea and it's marked on the sea chart for everyone. Grab it and get it back to a dock. Chests have doubloons for the Shipwright, ship cosmetics, map pieces, and every now and then a rare ship. Cursed chests show you on everyone's map until you dock.",
    draw(now) { const [x, y] = wpx(290, 205); tourPulseRing(x, y, 40 * TILE, "#ffd166", now, 3 * TU()); tourLabel(x, y - 40 * TILE - 8 * TU(), "💰 DEEP SEA", "#ffd166", 16, "chests show up out here", true); } },
  { when: () => world.seaOpen,
    title: "The islands", at: seaMid, fitSea: true,
    copy: "Fortune Isle has the Fortune Wheels, where points and XP get spun for the whole server. Legends Isle has the leaderboards. The Null Isle, way out east, is where You lives. It takes a big group and a lot of time to beat.",
    draw(now) { for (const isle of SEA_ISLANDS) { const x = (isle.cx + 0.5) * TILE, y = (isle.cy + 0.5) * TILE; tourPulseRing(x, y, isle.r * TILE * 1.6, isle.id === "null" ? "#7dffb8" : "#ffe9a8", now, 3 * TU()); tourLabel(x, y - isle.r * TILE * 1.6 - 10 * TU(), isle.name.toUpperCase(), isle.id === "null" ? "#7dffb8" : "#ffe9a8", 15, "", true); } } },
  { when: () => world.seaOpen,
    title: "Blackbeard's Ship", at: seaMid, fitSea: true,
    copy: "Every so often Blackbeard's Ship shows up in the deep sea, and everyone hears about it. It takes three attackers to stop it repairing. Ships with fewer than three players aboard get an NPC gunner who counts as one, so two of you can do it. The ship that does the most damage gets his Rod, Cannon or Paddle, which you spend in Power Plaza on ship upgrades. The captain has to get it back to a dock first though.",
    draw(now) { const [x, y] = wpx(285, 45); tourPulseRing(x, y, 30 * TILE, "#ff6b5e", now, 3 * TU()); tourLabel(x, y + 30 * TILE + 46 * TU(), "☠ BLACKBEARD", "#ff6b5e", 16, "bring a friend or two", true); } },
];
const CAVE_INSIDE_STOP = { when: () => world.seaOpen,
  title: "Inside the Caverns", at: caveMouth, w: 760,
  copy: "The Caverns got rebuilt and they're a lot bigger. You arrive in a safe tunnel that leads to the Keeper, and nothing can hurt you there. Past that, every area has its own enemies, the Cavern Warden waits in his arena at the far end, and the hidden corners have healing springs and loot. The cave map fills in as you explore.",
  draw(now) { const [x, y] = caveMouth(); tourPulseRing(x, y, TOKEN_CAVE.w * TILE * 0.65, "#c9a4ff", now, 4); tourLabel(x, y - TOKEN_CAVE.h * TILE * 0.7, "ELDRITCH CAVERNS", "#d9c2ff", 22, "press F at the entrance"); },
};
const COMBAT_STOP = { when: () => world.seaOpen,
  title: "Fighting players", at: () => [me.x, me.y], w: 760,
  copy: "Hit a player or get hit and you're in combat for 15 seconds. While that's running you can't go into buildings or heal, and leaving the game kills you. When you die you turn into a ghost that nobody can see, so you can still look around and chat.",
  draw(now) { tourPulseRing(me.x, me.y, 34, "#ff8a78", now, 3); tourLabel(me.x, me.y - 62, "15 S IN COMBAT", "#ff8a78", 16); },
};
// Update walkthrough only: a closer look at the new sea stuff and a trip through the rebuilt Caverns.
// Cave stops (cave: true) point the camera inside the Caverns even though you're standing on the surface.
const caveAt = (lx, ly) => [(CAVE_MAP.x0 + lx + 0.5) * TILE, (CAVE_MAP.y0 + ly + 0.5) * TILE];
const caveBox = (x0, y0, x1, y1) => [(CAVE_MAP.x0 + x0) * TILE, (CAVE_MAP.y0 + y0) * TILE, (CAVE_MAP.x0 + x1) * TILE, (CAVE_MAP.y0 + y1) * TILE];
const isleAt = (id) => { const i = SEA_ISLANDS.find((q) => q.id === id) || SEA_ISLANDS[0]; return [(i.cx + 0.5) * TILE, (i.cy + 0.5) * TILE, i]; };
const zoneLabel = (lx, ly, text, sub, color) => { const [x, y] = caveAt(lx, ly); tourLabel(x, y, text, color, 15, sub, true); };
const FISH_STOP = { when: () => world.seaOpen,
  title: "Your catch", at: () => [westDock().standX, westDock().standY], w: 900,
  copy: "Every fish you bring back to a dock goes in your fish book (the Fish book tab at any dock). There are 200 of them. Until you unload, your catch is up for grabs: sink a ship and its fish are yours, and anyone carrying a Legendary or Mythical fish shows up on the sea chart.",
  draw(now) { const d = westDock(); tourPulseRing(d.standX, d.standY, 50, "#9fe8ff", now, 3); tourLabel(d.standX, d.standY - 70, "🐟 FISH BOOK", "#9fe8ff", 18, "unload here to keep your catch"); } };
const SMALL_ISLE_STOP = { when: () => world.seaOpen,
  title: "Small islands", at: () => { const [x, y] = isleAt("packs"); return [x + 4 * TILE, y]; }, w: 1500,
  copy: "Every small island has shallow water round it, so pirates and Blackbeard won't follow you in. Each one has a little dock where you can launch a ship if you get stuck, but you can only unload and put ships away at the four main docks. Die on a small island and you come back there.",
  draw(now) { const [x, y, i] = isleAt("packs"); tourPulseRing(x, y, (i.r + SEA_ISLAND_SHALLOW) * TILE, "#8fe3ff", now, 3 * TU()); tourPulseRing(i.standX, i.standY, 30, "#ffe9a8", now, 3); tourLabel(i.standX, i.standY - 40, "SMALL DOCK", "#ffe9a8", 14, "launch only"); tourLabel(x, y - (i.r + SEA_ISLAND_SHALLOW) * TILE - 6, "SHALLOW = SAFE", "#8fe3ff", 15); } };
const NULL_STOP = { when: () => world.seaOpen,
  title: "The Null Isle", at: () => isleAt("null"), w: 3800,
  copy: "Right at the far end of the sea. This is where You lives, a rogue AI that got into the game. It repairs itself unless at least 5 people are fighting it, so it's a server-wide job. Whoever does the most damage picks any Eldritch token.",
  draw(now) { const [x, y, i] = isleAt("null"); tourPulseRing(x, y, i.r * TILE * 1.25, "#7dffb8", now, 3 * TU()); tourLabel(x, y - i.r * TILE * 1.25 - 8 * TU(), "YOU LIVES HERE", "#7dffb8", 20, "bring at least 5 people", true); } };
const CAVE_DOOR_STOP = { when: () => world.seaOpen,
  title: "The Eldritch Caverns", at: caveMouth, w: 760,
  copy: "The Caverns have been rebuilt and they're about three times bigger than before. Here's the way in. Let's have a look inside.",
  draw(now) { const [x, y] = caveMouth(); tourPulseRing(x, y, TOKEN_CAVE.w * TILE * 0.65, "#c9a4ff", now, 4); tourLabel(x, y - TOKEN_CAVE.h * TILE * 0.7, "ELDRITCH CAVERNS", "#d9c2ff", 22, "press F at the entrance"); } };
const peek = (lx, ly, r) => { const [x, y] = caveAt(lx, ly); return [x, y, r * TILE]; };
const caveFog = (...peeks) => caveUi.drawTourFog(ctx, cameraView.left, cameraView.top, innerWidth / cameraView.scale, innerHeight / cameraView.scale, peeks);
const CAVE_STOP_WHEN = () => world.seaOpen && caveRevamped();
// Close-ups only, and the fog stays on: the walkthrough never shows how the Caverns join up.
const CAVE_STOPS = [
  { when: CAVE_STOP_WHEN, cave: true,
    title: "Into the Caverns", box: caveBox(0, 62, 46, 88),
    copy: "Press <kbd>F</kbd> at the cave mouth to go in. You arrive in a tunnel that leads to the Keeper's Hollow, and all of that is a safe zone: enemies can't get in and nobody can hurt you. Everything past it starts out dark, on your screen and on the cave map, until you've been there.",
    draw(now) { caveFog(peek(2, 75, 4), peek(9, 75, 4), peek(16, 75, 4), peek(22, 75, 4), peek(32, 75, 11)); const [kx, ky] = caveAt(32, 75); tourPulseRing(kx, ky, 10 * TILE, "#c9a4ff", now, 3 * TU()); const [ex, ey] = caveAt(3, 75); tourArrow(ex, ey - 20, now, "#d9c2ff", 22); zoneLabel(32, 62, "KEEPER'S HOLLOW", "safe zone", "#d9c2ff"); zoneLabel(6, 70, "IN", "", "#d9c2ff"); } },
  { when: CAVE_STOP_WHEN, cave: true,
    title: "Crystal Galleries", box: caveBox(22, 21, 54, 51),
    copy: "One of the new areas. Crawlers live here and throw crystal shards. Like every cave enemy, they show you where an attack is going before it lands, so keep an eye on the ground.",
    draw(now) { caveFog(peek(38, 36, 12)); zoneLabel(38, 22.5, "CRYSTAL GALLERIES", "dodge the shards", "#8fd8ff"); } },
  { when: CAVE_STOP_WHEN, cave: true,
    title: "Fungal Hollows", box: caveBox(22, 99, 54, 129),
    copy: "Mushroom caves full of Shamblers. They leave spore clouds behind, and you don't want to be standing in one.",
    draw(now) { caveFog(peek(38, 114, 12)); zoneLabel(38, 100.5, "FUNGAL HOLLOWS", "stay out of the spores", "#b6f08a"); } },
  { when: CAVE_STOP_WHEN, cave: true,
    title: "Sunken Lake", box: caveBox(82, 17, 118, 51),
    copy: "An underground lake. Lurkers hang around the shore and pull you in close.",
    draw(now) { caveFog(peek(100, 34, 15)); zoneLabel(100, 18.5, "SUNKEN LAKE", "Lurkers on the shore", "#7fc4ff"); } },
  { when: CAVE_STOP_WHEN, cave: true,
    title: "The Ossuary", box: caveBox(83, 100, 117, 132),
    copy: "The bone pit. Brutes hit the hardest of anything in the Caverns, so get out of the way when they wind up.",
    draw(now) { caveFog(peek(100, 116, 14)); zoneLabel(100, 101.5, "THE OSSUARY", "Brutes hit hard", "#f0d7b0"); } },
  { when: CAVE_STOP_WHEN, cave: true,
    title: "Hidden spots", box: caveBox(118, 13, 138, 31),
    copy: "There are six hidden spots off narrow side tunnels. Finding them is up to you. Each has a spring that heals you while you stand in it, and a cache worth 100 points and 100 XP that refills an hour after you open it.",
    draw(now) { caveFog(peek(128, 22, 5)); const [x, y] = caveAt(128, 22); tourPulseRing(x, y, 5 * TILE, "#9ff5dc", now, 3 * TU()); zoneLabel(128, 15.5, "HIDDEN GROTTO", "spring + cache", "#9ff5dc"); } },
  { when: CAVE_STOP_WHEN, cave: true,
    title: "The Cavern Warden", box: caveBox(110, 56, 150, 96),
    copy: "The Warden has his own arena deep in the Caverns. He can't leave it, and only people inside can fight him. If everyone leaves, he heals back up.",
    draw(now) { caveFog([WARDEN_ARENA.x, WARDEN_ARENA.y, WARDEN_ARENA.wallR + TILE]); tourPulseRing(WARDEN_ARENA.x, WARDEN_ARENA.y, WARDEN_ARENA.r, "#ff7b86", now, 3 * TU()); zoneLabel(130.5, 57.5, "WARDEN'S ARENA", "you have to be inside", "#ff9aa2"); } },
];
const SOUND_STOP = { title: "Music and sound", at: () => [me.x, me.y], w: 760,
  copy: "There's music now. It changes on land, in shallow water, out in the deep, in each part of the Caverns and on the Null Isle. Everything makes a sound too, enemy attacks included. The <b>🔊 Sound</b> button next to Guide has the volume and a mute.",
  draw(now) { tourPulseRing(me.x, me.y, 34, "#ffd98a", now, 3); tourLabel(me.x, me.y - 62, "🔊 SOUND", "#ffd98a", 18, "button at the top left"); } };
const ARENA_STOP = { when: () => world.seaOpen,
  title: "World boss arena", at: () => [WB_ARENA.x, WB_ARENA.y], w: 1400,
  copy: "The Elder Worldbreaker fights in this ring in the middle of the map now. It only appears while he's summoned. He can't leave it or hit anyone outside it, so if you don't want to fight, stay out. Everyone who does at least 1% of the damage gets a fair share of the reward.",
  draw(now) { tourPulseRing(WB_ARENA.x, WB_ARENA.y, WB_ARENA.r, "#ff9a5c", now, 3); tourLabel(WB_ARENA.x, WB_ARENA.y - WB_ARENA.r - 20, "WORLDBREAKER ARENA", "#ff9a5c", 18, "only while he's summoned"); } };
const MURK_STOP = { when: () => world.seaOpen && caveRevamped(), cave: true,
  title: "The Murk", box: [(MURKY.x0 + 40) * TILE, (MURKY.y0 + 2) * TILE, (MURKY.x0 + 150) * TILE, (MURKY.y0 + 52) * TILE],
  copy: "Under the Caverns there's a second sea. Take the stairs down out of the Ossuary to the Murk Dock. The water is black, you can't see far, and ships are 10% slower. After 2 minutes out there your hull rots until you dock and stand on land for 10 seconds. It has 128 fish of its own, and the deeper you go west the better they get. Drowned Corsairs hit hard, and something worse lives in the deep murk.",
  draw(now) { const d = MURKY_DOCK; tourPulseRing(d.standX, d.standY, 60, "#7dffd8", now, 3 * TU()); tourLabel(d.standX, d.standY - 70 * TU(), "MURK DOCK", "#7dffd8", 16, "", true); const x = (MURKY.x0 + 45) * TILE, y = (MURKY.y0 + 30) * TILE; tourLabel(x, y, "THE DEEP MURK", "#9fe0c8", 18, "west, and worse", true); } };
const UPDATE_STOPS = [
  { title: "Update 50: the sea", at: () => [me.x, me.y], w: 760,
    copy: "This update added a lot, so here's a look round the new stuff: the sea, the islands and the rebuilt Caverns. Skip it whenever you like. The full guide is under <b>📖 Guide</b> if you want it later.",
    draw(now) { tourPulseRing(me.x, me.y, 34, "#ffffff", now, 3); tourLabel(me.x, me.y - 62, "UPDATE 50", "#ffffff", 22); } },
  QUEST_STOP, SEA_STOPS[0], SEA_STOPS[1], SEA_STOPS[2], FISH_STOP, SEA_STOPS[3], SEA_STOPS[4], SMALL_ISLE_STOP, SEA_STOPS[5], NULL_STOP,
  CAVE_DOOR_STOP, ...CAVE_STOPS, SOUND_STOP, COMBAT_STOP,
  { title: "That's it", at: () => [me.x, me.y], w: 900, last: true,
    copy: "That's the tour. Beating a boss or taking the crown now plays a scene for everyone involved, so look out for those. The What's New page comes up next with all the details, and the Guide button replays the full tour.",
    draw(now) { tourPulseRing(me.x, me.y, 34, "#ffffff", now, 3); tourLabel(me.x, me.y - 62, "GO!", "#ffffff", 26); } },
];

// The Murk update walkthrough (returning players who already saw the sea one get only this; anyone who saw
// neither gets the sea walkthrough and page first, then this one and its page).
const MURK_UPDATE_STOPS = [
  { title: "The Murk update", at: () => [me.x, me.y], w: 760,
    copy: "Here's what's changed since the sea came out: a second sea under the Caverns, Exotic fish, tougher bosses that pay more, and new level costs. Skip it whenever you like. The details are on the What's New page after this.",
    draw(now) { tourPulseRing(me.x, me.y, 34, "#7dffd8", now, 3); tourLabel(me.x, me.y - 62, "THE MURK UPDATE", "#7dffd8", 22); } },
  { when: () => world.seaOpen && caveRevamped(), cave: true,
    title: "The way down", box: caveBox(86, 104, 150, 166),
    copy: "Go through the Ossuary in the Caverns and look for the stairs going down at its far corner. They lead to the Murk Dock. You don't have to get past the Cavern Warden to get there.",
    draw(now) { caveFog(peek(100, 116, 12), peek(117, 135, 4), peek(130, 146, 4), peek(139, 154, 4), peek(142, 160, 7)); const [x, y] = caveAt(117, 135); tourArrow(x, y - 10, now, "#7dffd8", 22); zoneLabel(100, 103, "THE OSSUARY", "", "#f0d7b0"); zoneLabel(124, 150, "THE STAIRS", "down to the Murk", "#7dffd8"); const d = MURKY_DOCK; tourPulseRing(d.standX, d.standY, 50, "#7dffd8", now, 3 * TU()); } },
  MURK_STOP,
  { when: () => world.seaOpen && caveRevamped(), cave: true,
    title: "The deep murk", box: [(MURKY.x0 + 2) * TILE, (MURKY.y0 + 2) * TILE, (MURKY.x0 + 90) * TILE, (MURKY.y0 + 52) * TILE],
    copy: "Out west past the rocks is the deep murk. That's where the Murk Mythicals live, and the Ghostlight Angler, one of the six Exotic fish. It's also where the Abyssal Maw hunts. Watch your clock: if it runs out this far from the dock, your hull won't last the trip back.",
    draw(now) { const x = (MURKY.x0 + 32) * TILE, y = (MURKY.y0 + 26) * TILE; tourPulseRing(x, y, 16 * TILE, "#9fe0c8", now, 3 * TU()); tourLabel(x, y, "THE DEEP MURK", "#9fe0c8", 18, "Ghostlight Angler · Abyssal Maw", true); } },
  { when: () => world.seaOpen,
    title: "Fish fight back", at: () => [westDock().shipX - 200, westDock().shipY], w: 1000,
    copy: "Hook a Mythical and you have to reel it in: mash <kbd>Space</kbd> (or tap the box on a phone) before time runs out. Some ordinary fish fight too, so you won't know what's on the line until it's in. Some get away no matter what.",
    draw(now) { const d = westDock(); tourKeycap(d.shipX - 200, d.shipY - 70, "SPACE", 1.4); tourLabel(d.shipX - 200, d.shipY - 130, "REEL IT IN", "#9fe8ff", 18); } },
  { when: () => world.seaOpen,
    title: "Exotic fish", at: seaMid, fitSea: true,
    copy: "There are 6 Exotic fish, rarer than Mythical. Three bite on a rod at sea (about 1 in 1,000, or 1 in 500 on the Celestial Leviathan), two only turn up in the holds of NPC fishing boats, and one lives in the deep murk. Each is worth 10,000 points and 5,000 XP, and all six pay 100,000 of each. A ship carrying one shows on everyone's sea chart, and if you get sunk before you dock, it's theirs.",
    draw(now) { const [x, y] = seaMid(); tourPulseRing(x, y, 60 * TILE, "#39f0d8", now, 3 * TU()); tourLabel(x, y - 60 * TILE - 8 * TU(), "EXOTIC FISH", "#39f0d8", 18, "6 to collect", true); } },
  { title: "Fishing Rod", at: () => hubMid(POWER_HUB), w: 1000,
    copy: "Power Plaza has a Fishing Rod under Ship upgrades. Each level makes catch fights 1.5× easier and makes it less likely a fish gets away. Three levels, and each costs one of every Elite Cube.",
    draw(now) { tourPulseRing(POWER_HUB.doorX, POWER_HUB.doorY, 40, "#5ed7e8", now); tourLabel(POWER_HUB.doorX, POWER_HUB.y0 * TILE - 58, "POWER PLAZA", "#5ed7e8", 24, "Ship upgrades · Fishing Rod"); } },
  { when: () => world.seaOpen,
    title: "At the dock", at: () => [westDock().standX, westDock().standY], w: 900,
    copy: "Ships you don't want can be deleted with the bin button next to them in the dock's ship list, as long as they aren't out on the water. The treasure chest now shows on everyone's sea chart while it's out there.",
    draw(now) { const d = westDock(); tourPulseRing(d.standX, d.standY, 50, "#ffe9a8", now, 3); tourKeycap(d.standX, d.standY - 70, "F"); tourLabel(d.standX, d.standY - 120, "🗑 DELETE A SHIP", "#ffe9a8", 16); } },
  { when: () => world.seaOpen,
    title: "Fortune Wheels", at: () => { const [x, y] = isleAt("packs"); return [x, y]; }, w: 1500,
    copy: "The Pack Stall on Fortune Isle is now two roulette wheels, one for points and one for XP. Everyone watches the same wheel land, and they spin every 15 and 30 seconds.",
    draw(now) { const [x, y, i] = isleAt("packs"); tourPulseRing(x, y, i.r * TILE * 1.3, "#ffd166", now, 3 * TU()); tourLabel(x, y - i.r * TILE * 1.3 - 8, "FORTUNE ISLE", "#ffd166", 16, "Fortune Wheels"); } },
  ARENA_STOP,
  { when: () => world.seaOpen,
    title: "Elder Worldbreaker", at: () => [WB_ARENA.x, WB_ARENA.y], w: 1400,
    copy: "He has half the health he used to, but every ground slam now has an aftershock that hits the same spot a moment later, so don't step back in straight away. After 5 minutes he gets enraged and attacks much more often.",
    draw(now) { tourPulseRing(WB_ARENA.x, WB_ARENA.y, WB_ARENA.r * 0.35, "#ff9a5c", now, 3); tourPulseRing(WB_ARENA.x, WB_ARENA.y, WB_ARENA.r * 0.35, "#ffd0a8", now + 450, 2); tourLabel(WB_ARENA.x, WB_ARENA.y - WB_ARENA.r * 0.35 - 20, "AFTERSHOCK", "#ff9a5c", 18, "it hits twice"); } },
  { when: CAVE_STOP_WHEN, cave: true,
    title: "Cavern Warden", box: caveBox(110, 56, 150, 96),
    copy: "The Warden fights completely differently now. He raises Wards you have to break, drags everyone in before a slam, leaps out of the floor, sends tidal walls with one gap, and leaves poison pools late in the fight. Past 4 minutes he gets enraged. He comes twice a day, an hour apart, and whoever does the most damage gets a random Eldritch token.",
    draw(now) { caveFog([WARDEN_ARENA.x, WARDEN_ARENA.y, WARDEN_ARENA.wallR + TILE]); tourPulseRing(WARDEN_ARENA.x, WARDEN_ARENA.y, WARDEN_ARENA.r, "#ff7b86", now, 3 * TU()); for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 - Math.PI / 2; tourPulseRing(WARDEN_ARENA.x + Math.cos(a) * WARDEN_ARENA.r * 0.6, WARDEN_ARENA.y + Math.sin(a) * WARDEN_ARENA.r * 0.6, 18 * TU(), "#c9a4ff", now + k * 200, 2 * TU()); } zoneLabel(130.5, 57.5, "BREAK THE WARDS", "then hit him", "#ff9aa2"); } },
  { when: () => world.seaOpen,
    title: "Blackbeard", at: seaMid, fitSea: true,
    copy: "Blackbeard fights harder as he gets hurt: mortar shells below 60% (get out of the circles), two raiders and double broadsides below 30%, and powder kegs off his stern the whole time. His reward now goes into the holds of the ships that fought him, split by damage, so get it to a dock.",
    draw(now) { const [x, y] = wpx(285, 45); tourPulseRing(x, y, 30 * TILE, "#ff6b5e", now, 3 * TU()); tourLabel(x, y + 30 * TILE + 46 * TU(), "☠ BLACKBEARD", "#ff6b5e", 16, "reward goes in your hold", true); } },
  { when: () => world.seaOpen,
    title: "You", at: () => isleAt("null"), w: 3800,
    copy: "You attacks faster and hits harder, and from its second phase it often throws two attacks at once. Whoever does the most damage picks any Eldritch token.",
    draw(now) { const [x, y, i] = isleAt("null"); tourPulseRing(x, y, i.r * TILE * 1.25, "#7dffb8", now, 3 * TU()); tourLabel(x, y - i.r * TILE * 1.25 - 8 * TU(), "YOU", "#7dffb8", 20, "harder than before", true); } },
  { title: "Boss rewards", at: () => [me.x, me.y], w: 760,
    copy: "The Worldbreaker and the Warden pay 100,000 points and 120,000 XP each, Blackbeard 50,000 and 60,000, and You 200,000 and 240,000. Half is shared evenly by everyone who did at least 1% of the damage and half goes by damage, and nobody gets more than half, so bring people.",
    draw(now) { tourPulseRing(me.x, me.y, 34, "#ffd27a", now, 3); tourLabel(me.x, me.y - 62, "BRING PEOPLE", "#ffd27a", 18, "nobody gets more than half"); } },
  { title: "Elites", at: () => CENTER_PX, fit: true,
    copy: "Elites now have 60% of their old health (up from 30% when the sea came out) and hit 50% harder. Each one drops its own cube.",
    draw(now) { for (const l of ELITE_LAIRS) { const [x, y] = wpx(l.x, l.y); tourPulseRing(x, y, 6 * TILE, l.accent, now, 3 * TU()); } } },
  { title: "Levels and Ultra", at: () => [me.x, me.y], w: 760,
    copy: "Each level costs more XP than the last, and every 20 levels the cost doubles on top of that. Everyone's level was worked out again from their XP, and if you went down, your skill and Ultra points came back to spend again. Ultra Strength now doubles your damage per level (1.2× against elites and bosses), and Ultra Health gives 1.2× per level.",
    draw(now) { tourPulseRing(me.x, me.y, 34, "#c9a4ff", now, 3); tourLabel(me.x, me.y - 62, "LEVEL " + myLevel(), "#c9a4ff", 20, "check the top bar"); } },
  { title: "Chat", at: () => [me.x, me.y], w: 760,
    copy: "Swearing in chat kills you on the spot, with the full respawn wait and no paying to come back early.",
    draw(now) { tourPulseRing(me.x, me.y, 34, "#ff8a78", now, 3); tourLabel(me.x, me.y - 62, "KEEP IT CLEAN", "#ff8a78", 18); } },
  { title: "That's it", at: () => [me.x, me.y], w: 900, last: true,
    copy: "That's everything new. The What's New page comes up next with the full list.",
    draw(now) { tourPulseRing(me.x, me.y, 34, "#ffffff", now, 3); tourLabel(me.x, me.y - 62, "GO!", "#ffffff", 26); } },
];

const TOUR_STOPS = [
  { // 1
    title: "Welcome to Open World", at: () => CENTER_PX, fit: true,
    copy: "This is your whole world: three cities, five fighting arenas and a big wilderness in between. Let's fly around so you know where everything is.",
    draw(now) {
      for (const c of CITIES) { const [x, y] = [(c.x + 16) * TILE, (c.y + 16) * TILE]; tourPulseRing(x, y, 15 * TILE, "rgba(255,233,168,.9)", now, 3 * TU()); tourLabel(x, y - 15 * TILE - 6 * TU(), c.name.toUpperCase(), "#ffe9a8", 17, "CITY", true); }
      const [ax, ay] = [me.x, me.y]; tourLabel(ax, ay - 12 * TU(), "YOU", "#ffffff", 14, "", true);
    },
  },
  { // 2
    title: "You, and how to fight", at: () => [me.x, me.y], w: 760,
    copy: "<b>WASD</b> or the arrow keys move you and the mouse aims. <kbd>E</kbd> swings a sword in front of you, <kbd>Q</kbd> jabs forward for longer reach. Attacks flash red just before they land, so watch for that when someone swings at you.",
    draw(now) {
      tourPulseRing(me.x, me.y, 34, "#ffffff", now, 3);
      tourLabel(me.x, me.y - 62, "YOU", "#ffffff", 22);
      tourKeycap(me.x - 70, me.y + 70, "E", 1); tourKeycap(me.x + 70, me.y + 70, "Q", 1);
      ctx.save(); ctx.fillStyle = "#cfe0ee"; ctx.font = "800 13px Outfit, system-ui"; ctx.textAlign = "center";
      ctx.fillText("SWING", me.x - 70, me.y + 104); ctx.fillText("JAB", me.x + 70, me.y + 104); ctx.restore();
    },
  },
  QUEST_STOP,
  { // 3
    title: "Ashford · the Clap Shop", at: () => hubMid(SHOP), w: 1000,
    copy: "Ashford is where you'll find the <b>Clap Shop</b>. Walk to the door and press <kbd>F</kbd> to go in. It shows the skins and accessories from your linked Clap Catch account, and you can wear them in the world.",
    draw(now) { tourPulseRing(SHOP.doorX, SHOP.doorY, 40, "#f2b84b", now); tourLabel(SHOP.doorX, SHOP.y0 * TILE - 58, "CLAP SHOP", "#f2b84b", 26, "skins & accessories"); },
  },
  { // 4
    title: "Brightwater · Power Plaza", at: () => hubMid(POWER_HUB), w: 1000,
    copy: "Brightwater holds the <b>Power Plaza</b>. Spend the points you earn from fighting on permanent <b>upgrades</b> and themed <b>ability packs</b>. Every upgrade has six levels, and levels 1–3 cost points only.",
    draw(now) { tourPulseRing(POWER_HUB.doorX, POWER_HUB.doorY, 40, "#5ed7e8", now); tourLabel(POWER_HUB.doorX, POWER_HUB.y0 * TILE - 58, "POWER PLAZA", "#5ed7e8", 26, "upgrades · ability packs"); },
  },
  { // 5
    title: "Stonebridge · Friends & Trading", at: () => hubMid(TRADE_HUB), w: 1000,
    copy: "In Stonebridge, the <b>Friends & Trading Plaza</b> is where you add friends, form alliances and trade abilities, skins and accessories with other players.",
    draw(now) { tourPulseRing(TRADE_HUB.doorX, TRADE_HUB.doorY, 40, "#e6b47f", now); tourLabel(TRADE_HUB.doorX, TRADE_HUB.y0 * TILE - 58, "FRIENDS & TRADING", "#e6b47f", 26, "friends · alliances · trades"); },
  },
  { // 6
    title: "The Global Trader", at: () => (tour.demo.trader), w: 760,
    copy: "Every 5 minutes a roaming <b>Global Trader</b> shows up somewhere in the wilderness for 60 seconds. They sell three exclusive 10,000-point ability packs you can't get anywhere else. Look for the gold dot on your minimap and hurry.",
    draw(now) {
      const [x, y] = tour.demo.trader, pulse = 1 + Math.sin(now / 130) * .12;
      ctx.fillStyle = "rgba(255,205,85,.20)"; ctx.beginPath(); ctx.arc(x, y, 28 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffd166"; ctx.strokeStyle = "#3c2510"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y - 3, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = "bold 25px Outfit, system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#fff4cf"; ctx.fillText("🧳", x, y + 6);
      ctx.font = "bold 12px Outfit, system-ui"; ctx.fillStyle = "#ffe6a5"; ctx.fillText("GLOBAL TRADER", x, y - 29);
      tourLabel(x, y - 56, "EVERY 5 MIN", "#ffd166", 22, "stays for 60 seconds");
    },
  },
  { // 7
    title: "Enemies", at: () => tour.demo.enemy, w: 700,
    copy: "Regular enemies wander the whole world. Defeat them for <b>points</b> (to spend in the Power Plaza) and <b>XP</b> (to level up). Stay close to a friend and fights get a lot easier.",
    draw(now) {
      const [x, y] = tour.demo.enemy, hp = 10 - Math.floor((now / 900) % 8);
      nameCol = "#ff8a78"; drawPlayer(x, y, "Lv 1 Wanderer", 0, Math.max(2, hp), 10, false, -1, 0.3, 0, undefined, now, "normal", false, 1); nameCol = "#fff";
      tourLabel(x, y - 70, "+ POINTS  + XP", "#ff8a78", 22);
    },
  },
  { // 8
    title: "Safe respawns", at: () => [me.x, me.y], w: 700,
    copy: "When you respawn, enemies ignore you until you actually move, and other players can't hurt you for 10 seconds, even if you stand still. A free respawn takes 120 seconds.",
    draw(now) {
      ctx.save(); ctx.strokeStyle = "rgba(100,205,255,.95)"; ctx.fillStyle = "rgba(80,175,255,.12)"; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -now / 60; ctx.beginPath(); ctx.arc(me.x, me.y, RADIUS + 26, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
      tourLabel(me.x, me.y - 70, "SPAWN SHIELD", "#8fdcff", 22, "10 seconds");
    },
  },
  { // 9
    title: "Apostles keep the keys", at: () => CENTER_PX, fit: true,
    copy: "Out in the wilderness roam tough enemies called <b>Apostles</b>. They never come near cities, so you'll have to go looking for them. There are only five at a time, one for each elite, and a beaten Apostle takes a while to come back.",
    draw(now) {
      ctx.save(); ctx.setLineDash([14 * TU(), 10 * TU()]); ctx.lineWidth = 2.5 * TU();
      for (const c of CITIES) {
        const m = APOSTLE_CITY_MARGIN_TILES, x = (c.x - m) * TILE, y = (c.y - m) * TILE, w = (32 + m * 2) * TILE;
        ctx.fillStyle = "rgba(255,90,90,.12)"; ctx.strokeStyle = "rgba(255,130,130,.9)";
        ctx.beginPath(); ctx.roundRect(x, y, w, w, 60); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
      for (const c of CITIES) tourLabel((c.x + 16) * TILE, (c.y + 16) * TILE, "NO APOSTLES", "#ff9a9a", 15, "within 20 tiles of a city", true);
      tourLabel(CENTER_PX[0], CENTER_PX[1] - 14 * TILE, "APOSTLES ROAM THE WILDERNESS", "#ffe9a8", 17, "", true);
      for (const l of ELITE_LAIRS) { const [x, y] = wpx(l.x, l.y); ctx.fillStyle = l.accent; ctx.strokeStyle = "#111820"; ctx.lineWidth = 2 * TU(); ctx.beginPath(); ctx.arc(x, y, (5 + Math.sin(now / 300)) * TU(), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    },
  },
  { // 10
    title: "Beat an Apostle, get a key", at: () => tour.demo.apostle, w: 640,
    copy: "Each Apostle belongs to one elite. Defeat it and it has a <b>25% chance</b> to drop that elite's <b>Apostle Key</b>. Keys are saved to your account, so you can't lose them. An Apostle that doesn't drop one just means a bit more hunting.",
    draw(now) {
      const [x, y] = tour.demo.apostle, lair = lairById("stonebreaker"), cyc = (now % 7000) / 7000;
      const hp = cyc < 0.6 ? Math.max(8, Math.round(110 - cyc / 0.6 * 102)) : 0;
      if (hp > 0) { nameCol = `hsl(${lair.hue} 85% 78%)`; drawPlayer(x, y, "Stonebreaker Apostle", lair.hue, hp, 110, false, 0, 1, 0, undefined, now, "apostle", false, 1); nameCol = "#fff"; }
      else {
        const t = Math.min(1, (cyc - 0.6) / 0.15);
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, r = 20 + t * 38; ctx.fillStyle = `rgba(255,214,102,${1 - t})`; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 4, 0, Math.PI * 2); ctx.fill(); }
        tourKey(x, y - 6 - t * 18, now, 1.4, lair.accent);
        tourLabel(x, y - 86, "APOSTLE KEY", "#ffd166", 24, "25% drop chance");
      }
    },
  },
  { // 11
    title: "Five elite arenas", at: () => CENTER_PX, fit: true,
    copy: "Scattered across the map are five fighting arenas. Each one is empty until someone brings the matching <b>Apostle Key</b> and summons its elite. Anyone can join the fight, whether you're allied or not.",
    draw(now) {
      for (const l of ELITE_LAIRS) {
        const [x, y] = wpx(l.x, l.y);
        tourPulseRing(x, y, 9 * TILE, l.accent, now, 3 * TU());
        tourLabel(x, y - 9 * TILE - 4 * TU(), l.name.toUpperCase(), l.accent, 15, l.arena, true);
      }
    },
  },
  { // 12
    title: "Summoning an elite", at: () => { const l = lairById("stonebreaker"); return wpx(l.x, l.y); }, w: 1000,
    copy: "Carry a key into its matching arena and press <kbd>F</kbd>. The elite appears right there. Everyone who deals damage earns points and XP, and the player who deals the <b>most</b> damage wins the elite's <b>Elite Cube</b>.",
    draw(now) {
      const l = lairById("stonebreaker"), [x, y] = wpx(l.x, l.y), cyc = (now % 8000) / 8000;
      tourLabel(x, y - 9 * TILE - 10, l.arena.toUpperCase(), l.accent, 28, "needs a Stonebreaker key");
      if (cyc < 0.42) {
        tourKey(x, y - 20, now, 1.5, l.accent); tourKeycap(x, y + 56, "F", 1.2);
        ctx.save(); ctx.fillStyle = "#cfe0ee"; ctx.font = "800 16px Outfit, system-ui"; ctx.textAlign = "center"; ctx.fillText("PRESS F TO SUMMON", x, y + 100); ctx.restore();
      } else {
        const t = Math.min(1, (cyc - 0.42) / 0.08);
        if (t < 1) { ctx.save(); ctx.globalAlpha = 1 - t; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, 30 + t * 220, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
        nameCol = `hsl(${l.hue} 85% 78%)`; drawPlayer(x, y, "Stonebreaker", l.hue, 400, 400, false, 0, 1, 0, undefined, now, "elite", false, 1); nameCol = "#fff";
        if (cyc > 0.8) tourCube(x + 90, y + 50, now, 1.4);
        if (cyc > 0.8) tourLabel(x + 90, y - 10, "ELITE CUBE", "#9cecff", 22, "for the top damager");
      }
    },
  },
  { // 13
    title: "Where cubes get spent", at: () => CENTER_PX, fit: true,
    copy: "Elite Cubes travel to one place: the <b>Power Plaza</b> in Brightwater. They unlock the top three levels of every upgrade, which points alone can't buy.",
    draw(now) {
      const [px, py] = [POWER_HUB.doorX, POWER_HUB.doorY];
      for (const l of ELITE_LAIRS) { const [x, y] = wpx(l.x, l.y); tourPath(x, y, px, py, now + l.x * 20, l.accent, (gx, gy) => tourCube(gx, gy, now, 0.8 * TU(), false)); tourPulseRing(x, y, 5 * TILE, l.accent, now, 3 * TU()); }
      tourPulseRing(px, py, 7 * TILE, "#5ed7e8", now, 3.5 * TU());
      tourLabel(px, py - 8 * TILE, "POWER PLAZA", "#5ed7e8", 17, "spend cubes here", true);
    },
  },
  { // 14
    title: "Upgrade levels 4, 5 and 6", at: () => hubMid(POWER_HUB), w: 1000,
    copy: "Levels 1–3 cost points. <b>Level 4 costs 1 matching cube, level 5 costs 2 and level 6 costs 4</b>, plus points each time. Each elite drops its own type, so you'll want all five.",
    draw(now) {
      tourPulseRing(POWER_HUB.doorX, POWER_HUB.doorY, 44, "#5ed7e8", now);
      tourLabel(POWER_HUB.doorX, POWER_HUB.y0 * TILE - 58, "POWER PLAZA", "#5ed7e8", 26, "upgrades · ability packs");
      const bx = (POWER_HUB.x0 + POWER_HUB.w) * TILE + 130, my = (POWER_HUB.y0 + POWER_HUB.h / 2) * TILE;
      [["LEVEL 4", 1], ["LEVEL 5", 2], ["LEVEL 6", 4]].forEach(([lv, n], i) => {
        const y = my + (i - 1) * 104;
        ctx.save(); ctx.fillStyle = "rgba(8,14,22,.85)"; ctx.strokeStyle = "#5ed7e8"; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(bx - 110, y - 40, 220, 80, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#5ed7e8"; ctx.font = "900 17px Outfit, system-ui"; ctx.textAlign = "left"; ctx.fillText(lv, bx - 98, y - 14);
        ctx.fillStyle = "#cfe0ee"; ctx.font = "700 13px Outfit, system-ui"; ctx.fillText(n === 1 ? "1 cube + points" : `${n} cubes + points`, bx - 98, y + 30);
        for (let k = 0; k < n; k++) tourCube(bx + 14 + k * 24, y - 6, now + k * 200, 0.55);
        ctx.restore();
      });
    },
  },
  { // 15
    title: "The Elder Worldbreaker", at: () => CENTER_PX, w: 1500,
    copy: "The Elder Worldbreaker has <b>1,493,360 HP</b> (20× its previous health), two phases and powerful area attacks. It can be summoned at a town fountain with one of every Elite Cube, but the whole server can summon it only <b>twice per ACT day</b>. Everyone can join the fight. The player who deals the most damage earns <b>one token</b> (Green, Purple or Red, 1 in 3 each) plus <b>two independently rolled Elite Cubes</b>. The Elder Seal is no longer a boss reward, although previously earned Seals can still be redeemed in Power Plaza.",
    draw(now) {
      const [x, y] = CENTER_PX;
      tourPulseRing(x, y, 120, "#ffc34d", now, 6);
      nameCol = "#ffcf68"; drawPlayer(x, y, "Elder Worldbreaker", 48, 53334, 53334, false, 0, 1, 0, undefined, now, "megaBoss", false, 1); nameCol = "#fff";
      tourLabel(x, y - 190, "ELDER WORLDBREAKER", "#ffc34d", 31, "1,493,360 HP · 20× difficulty · 2 summons per ACT day");
    },
  },
  { // 15b
    title: "Waking it up", at: () => CENTER_PX, fit: true,
    copy: "Bring <b>one of each of the five Elite Cubes</b> to any town fountain and press <kbd>F</kbd>. The cubes are spent and the Elder Worldbreaker rises in the centre of the map. The two-summon limit is shared by the entire server and resets at midnight Canberra time (ACT). You can join someone else's summon too. Whoever deals the most damage wins the token and two cubes.",
    draw(now) {
      const [cx, cy] = CENTER_PX;
      for (const c of CITIES) {
        const [fx, fy] = fountainPx(c);
        tourPath(fx, fy, cx, cy, now + c.x * 25, "#ffc34d", (gx, gy) => tourCube(gx, gy, now, 0.8 * TU(), false));
        tourPulseRing(fx, fy, 3 * TILE, "#8fdcff", now, 3 * TU());
        tourLabel(fx, fy - 4 * TILE, "FOUNTAIN", "#8fdcff", 15, "press F · 5 cubes", true);
      }
      tourPulseRing(cx, cy, 8 * TILE, "#ffc34d", now, 3.5 * TU());
      tourLabel(cx, cy - 9 * TILE, "ELDER WORLDBREAKER", "#ffc34d", 16, "", true);
    },
  },
  { // 17
    title: "The Eldritch Caverns entrance", at: () => wpx(TOKEN_CAVE.x0 + TOKEN_CAVE.w / 2, TOKEN_CAVE.y0 + TOKEN_CAVE.h / 2), w: 760,
    copy: "The old Keeper/Vault site at the northern edge of the overworld is now a natural cave mouth, marked CAVE on your surface minimap. Walk into the opening and press <kbd>F</kbd> to enter the separate <b>Eldritch Caverns</b> map. The Keeper inside sells Green, Purple and Red token wares, which are optional. To leave, walk back to the cave mouth on the west side and press <kbd>F</kbd>.",
    draw(now) {
      const [x, y] = wpx(TOKEN_CAVE.x0 + TOKEN_CAVE.w / 2, TOKEN_CAVE.y0 + TOKEN_CAVE.h / 2);
      tourPulseRing(x, y, TOKEN_CAVE.w * TILE * 0.65, "#b8d6bd", now, 4);
      tourLabel(x, y - TOKEN_CAVE.h * TILE * 0.7, "ELDRITCH CAVE ENTRANCE", "#c7ebce", 24, "north edge of the map · press F");
      tourArrow(TOKEN_CAVE.doorX, TOKEN_CAVE.doorY, now, "#c7ebce", 24);
    },
  },
  CAVE_INSIDE_STOP,
  { // 18
    title: "Green tokens · the unique swords", at: () => wpx(TOKEN_CAVE.x0 + TOKEN_CAVE.w / 2, TOKEN_CAVE.y0 + TOKEN_CAVE.h / 2), w: 900,
    copy: "Each sword costs <b>1 Green token</b>. <b>Sword of Life:</b> stab an ordinary NPC enemy to recruit it as a temporary follower. It follows you and attacks hostile players who come near; followers do not stay with you after you leave the game. Elites, Eldritch bosses and Apostles are immune. <b>Sword of Death:</b> your player kills make the victim wait <b>2× longer</b> to respawn and make instant respawn cost <b>10×</b>. Only one of each sword exists server-wide. Buying a sword another player owns takes it from them, and swords can also be traded.",
    draw(now) {
      const [x, y] = wpx(TOKEN_CAVE.x0 + TOKEN_CAVE.w / 2, TOKEN_CAVE.y0 + TOKEN_CAVE.h / 2);
      tourPulseRing(x, y, 150, "#7bdc8a", now, 4);
      tourLabel(x, y - 115, "GREEN TOKENS", "#8cf0a0", 25, "1 token per sword");
      tourLabel(x - 95, y + 70, "LIFE", "#8cf0a0", 18, "recruit NPCs");
      tourLabel(x + 95, y + 70, "DEATH", "#8cf0a0", 18, "2× wait · 10× cost");
    },
  },
  { // 19
    title: "Purple tokens · one-use abilities", at: () => wpx(TOKEN_CAVE.x0 + TOKEN_CAVE.w / 2, TOKEN_CAVE.y0 + TOKEN_CAVE.h / 2), w: 1200,
    copy: "Each purchase gives one <b>single-use charge</b>; you can buy multiple charges. They are separate from your two standard ability slots. Rebind them here or in <b>Power Plaza → Loadout & Keys</b>. <b>Domain Expansion (2 Purple):</b> a wide 360° circle gives everyone inside 3 seconds to escape, then kills anyone still inside; 10-minute cooldown and it cannot kill elites, Eldritch bosses or Apostles. <b>Medusa’s Sword (1 Purple):</b> for 5 seconds, players you hit are petrified; their respawn wait is doubled and instant respawn costs 5×. <b>Power of the Elites (2 Purple):</b> all five elite allies fight for you for 30 seconds; 10-minute cooldown. <b>Full Counter (2 Purple):</b> select an active player to appear behind and kill them; their respawn wait and instant-respawn cost double, their active allies are killed, and each online friend has a 20% chance to be killed; 5-minute cooldown.",
    draw(now) {
      const [x, y] = wpx(TOKEN_CAVE.x0 + TOKEN_CAVE.w / 2, TOKEN_CAVE.y0 + TOKEN_CAVE.h / 2);
      tourPulseRing(x, y, 175, "#bd91ff", now, 4);
      tourLabel(x, y - 132, "PURPLE TOKENS", "#d7bcff", 25, "one-use charges · rebindable keys");
      tourLabel(x, y + 92, "DOMAIN · MEDUSA · ELITES · FULL COUNTER", "#d7bcff", 14, "separate from the two standard ability slots");
    },
  },
  { // 20
    title: "Red tokens · permanent titles", at: () => wpx(TOKEN_CAVE.x0 + TOKEN_CAVE.w / 2, TOKEN_CAVE.y0 + TOKEN_CAVE.h / 2), w: 1050,
    copy: "Each title is permanent and individually unique server-wide, but one player may own more than one different title. If someone buys a title you own, the newest buyer takes it from you. <b>God Complex (2 Red):</b> passive 2× speed, 2× attack power and 3× health; you cannot buy respawns or form alliances. <b>The Dictator (3 Red):</b> can enable/disable trading and raise regular ability-pack and shop prices by up to 100%. The Dictator receives up to 10% of the base purchase price, paid at midnight Canberra time (ACT). Change the rules in the Dictator panel under Admin Controls in Friends & Trading. <b>The One (4 Red):</b> once per ACT day for 5 minutes, gain huge/infinite-style health, 3× strength and 3× speed, double in size and trigger a map-wide transformation shockwave.",
    draw(now) {
      const [x, y] = wpx(TOKEN_CAVE.x0 + TOKEN_CAVE.w / 2, TOKEN_CAVE.y0 + TOKEN_CAVE.h / 2);
      tourPulseRing(x, y, 175, "#f06b75", now, 4);
      tourLabel(x, y - 132, "RED TOKENS", "#ff929a", 25, "permanent · globally unique titles");
      tourLabel(x, y + 92, "GOD COMPLEX · DICTATOR · THE ONE", "#ffb5bb", 15, "latest buyer takes an existing title");
    },
  },
  { // 21
    title: "Trading your Eldritch rewards", at: () => hubMid(TRADE_HUB), w: 950,
    copy: "Use the <b>Friends & Trading Plaza</b> in Stonebridge to trade <b>Green, Purple and Red tokens, Elite Cubes, Apostle Keys, one-use token-ability charges and the two swords</b>. Your normal abilities and supported cosmetics can be traded there too. Red permanent titles are not trade-menu items: another player takes one by purchasing that same title from the Eldritch Keeper in the Caverns. Remember that a sword or title marked as unique can only have one owner at a time.",
    draw(now) {
      tourPulseRing(TRADE_HUB.doorX, TRADE_HUB.doorY, 65, "#e6b47f", now, 4);
      tourLabel(TRADE_HUB.doorX, TRADE_HUB.y0 * TILE - 75, "FRIENDS & TRADING", "#e6b47f", 23, "tokens · cubes · keys · swords · charges");
    },
  },
  ...SEA_STOPS, ARENA_STOP, MURK_STOP,
  { // 22
    title: "You're ready", at: () => [me.x, me.y], w: 900, last: true,
    copy: "Fight enemies for points, hunt Apostles for keys, summon elites, then take to the sea once you've got a few points saved. You can replay this guide any time from the <b>📖 Guide</b> button at the top left. Have fun.",
    draw(now) { tourPulseRing(me.x, me.y, 34, "#ffffff", now, 3); tourLabel(me.x, me.y - 62, "GO!", "#ffffff", 26); },
  },
];

function tourTarget(cssW, cssH) {
  const st = tour.stops[tour.i];
  if (st.box) { const [x0, y0, x1, y1] = st.box, s = Math.min(cssW / (x1 - x0), cssH * 0.56 / (y1 - y0)); return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + cssH * 0.13 / s, s }; }
  const [x, y] = st.at();
  let s = st.fitSea ? Math.min(cssW / (SEA.w * TILE), cssH * 0.54 / (SEA.h * TILE)) * 0.97
    : st.fit ? Math.min(cssW / WORLD_PX_W, cssH * 0.66 / WORLD_PX_H) * 0.97 : cssW / (st.w || 800);
  const yShift = cssH * (st.fitSea ? 0.13 : st.fit ? 0.16 : 0.14) / s; // lift the subject above the docked text card
  return { x, y: y + yShift, s };
}
// Called by render() each frame while the tour is open: eases the camera toward the current stop.
function tourCamera(now, cssW, cssH) {
  const tg = tourTarget(cssW, cssH);
  const dt = tour.inited ? Math.min(0.1, Math.max(0, (now - tour.lastNow) / 1000)) : 0;
  tour.lastNow = now;
  if (!tour.inited) { tour.cx = me.x; tour.cy = me.y; tour.ls = Math.log(Math.max(1, cssW / 1280, cssH / 800)); tour.inited = true; }
  const inCave = !!tour.stops[tour.i].cave;
  if (tour.camCave !== inCave) { tour.cx = tg.x; tour.cy = tg.y; tour.ls = Math.log(tg.s); tour.boost = 1; tour.camCave = inCave; } // the Caverns are far away: cut, don't fly
  const k = 1 - Math.exp(-dt * 2.4);
  const dist = Math.hypot(tg.x - tour.cx, tg.y - tour.cy);
  tour.cx += (tg.x - tour.cx) * k; tour.cy += (tg.y - tour.cy) * k;
  tour.ls += (Math.log(tg.s) - tour.ls) * k;
  // long flights zoom out a little on the way, then settle, like a camera crane
  const boostT = 1 + 0.55 * Math.min(1, dist / (cssW / Math.exp(tour.ls) * 1.4));
  tour.boost += (boostT - tour.boost) * (1 - Math.exp(-dt * 3));
  return { x: tour.cx, y: tour.cy, s: Math.exp(tour.ls) / tour.boost };
}
function drawTour(now) {
  if (!tour.active) return;
  const st = tour.stops[tour.i];
  ctx.save();
  try { st.draw(now); } catch { if (st.cave) { ctx.fillStyle = "#07090d"; ctx.fillRect(cameraView.left, cameraView.top, innerWidth / cameraView.scale, innerHeight / cameraView.scale); } } // never let a broken stop show the Caverns unfogged
  ctx.restore();
}

// mode "full": the first-time tutorial. mode "update": a short walkthrough of Update 50 for returning players.
function showTutorial(force = false, mode = "full", onDone = null) {
  if (!force && mode === "full") { try { if (localStorage.getItem("ow-tutorial-v3") === "done") return; } catch {} }
  if (tour.active || !ready) return;
  tour.stops = (mode === "update" ? UPDATE_STOPS : mode === "murk" ? MURK_UPDATE_STOPS : TOUR_STOPS).filter((st) => !st.when || st.when());
  const [ax, ay] = openGrassNear(ISLAND_X + 70, ISLAND_Y + 24);
  tour.demo = { trader: openGrassNear(ISLAND_X + 90, ISLAND_Y + 64), enemy: openGrassNear(ISLAND_X + 60, ISLAND_Y + 50), apostle: [ax, ay] };
  keys.clear(); wantAtk = 0;
  tour.i = 0; tour.inited = false; tour.boost = 1; tour.camCave = false; tour.active = true; tour.suspended = false; tour.onDone = onDone;
  send({ t: "tutorial", on: true });
  const wrap = document.createElement("section"); wrap.id = "gameTutorial"; wrap.className = "tourDock"; tour.el = wrap;
  wrap.innerHTML = `<div class="tourCard"><div class="tourTop"><span class="tourEyebrow">${mode === "update" ? "WHAT'S NEW IN UPDATE 50" : mode === "murk" ? "WHAT'S NEW: THE MURK UPDATE" : "OPEN WORLD FIELD GUIDE"}</span><span class="tourCount"></span></div><h2 class="tourTitle"></h2><p class="tourCopy"></p><div class="tourBar"><i></i></div><div class="tourActions"><button type="button" class="tourSkip">Skip tour</button><span><button type="button" class="tourBack">Back</button><button type="button" class="tourNext">Next</button></span></div></div>`;
  document.body.appendChild(wrap);
  const $q = (s) => wrap.querySelector(s);
  const render = () => {
    const st = tour.stops[tour.i], n = tour.stops.length;
    $q(".tourCount").textContent = `${tour.i + 1} / ${n}`;
    $q(".tourTitle").textContent = st.title; $q(".tourCopy").innerHTML = st.copy;
    $q(".tourBar i").style.width = `${((tour.i + 1) / n) * 100}%`;
    $q(".tourNext").textContent = tour.i === n - 1 ? "Start playing" : "Next";
    $q(".tourBack").disabled = tour.i === 0;
    tour.stopAt = performance.now();
  };
  const finish = () => {
    try { localStorage.setItem("ow-tutorial-v3", "done"); } catch {} // the update tour counts too: no full tutorial on top of it later
    send({ t: "tutorial", on: false });
    tour.active = false; tour.suspended = false; tour.el = null; wrap.remove(); keys.clear(); last = performance.now();
    const after = tour.onDone; tour.onDone = null; if (after) setTimeout(after, 250);
  };
  tour.next = () => { if (tour.i === tour.stops.length - 1) finish(); else { tour.i++; render(); } };
  tour.back = () => { if (tour.i > 0) { tour.i--; render(); } };
  tour.finish = finish;
  $q(".tourNext").addEventListener("click", tour.next); $q(".tourBack").addEventListener("click", tour.back); $q(".tourSkip").addEventListener("click", finish);
  render();
}

powerShop.setActionHandler((msg) => send(msg));
powerShop.onClose(() => { send({ t: "powerShop", on: false }); keys.clear(); last = performance.now(); });
social.on("close", () => { send({ t: "tradingShop", on: false }); keys.clear(); last = performance.now(); });
social.on("preview", (kind) => previewCinema(kind)); // admin: test a cinematic on this screen only
social.on("abilityPreview", (id) => previewAbility(id)); // admin: test a one-time ability's visuals on this screen only


// ---- level unlocks (the server enforces these too) ------------------------------------
const myLevel = () => (stats ? levelOf(stats.xp) : 1);
function showLockToast(text) {
  const t = $("toast"); t.textContent = text; t.hidden = false; clearTimeout(handle.tt); handle.tt = setTimeout(() => { t.hidden = true; }, 3500);
}
function lockedText(what, need) { return `🔒 ${what} unlocks at level ${need}. You're level ${myLevel()}.`; }
function featureOpen(key, what) { // true if unlocked, otherwise shows why not
  if (myLevel() >= UNLOCK_LEVELS[key]) return true;
  showLockToast(lockedText(what, UNLOCK_LEVELS[key])); return false;
}
function applyLocks() {
  const trade = myLevel() >= UNLOCK_LEVELS.trading;
  $("enterTradingBtn").querySelector("span").textContent = trade ? "Enter Friends & Trading Plaza" : `🔒 Friends & Trading Plaza (level ${UNLOCK_LEVELS.trading})`;
  const chatOn = myLevel() >= UNLOCK_LEVELS.chat;
  $("chatInput").disabled = !chatOn;
  $("chatInput").placeholder = chatOn ? "Press Enter to chat" : `🔒 Level ${UNLOCK_LEVELS.chat} to send messages`;
  chatRender();
}

// ---- world chat (server keeps only the last 5 messages) ---------------------------------
const CHAT_KEEP = 5;
let chatRows = [], chatUnread = 0, chatLastSent = 0;
function chatRender() {
  const box = $("chatLog");
  box.textContent = "";
  if (!chatRows.length) { const d = document.createElement("div"); d.className = "empty"; d.textContent = "No messages yet. Say hi!"; box.appendChild(d); return; }
  for (const r of chatRows) {
    const d = document.createElement("div"), b = document.createElement("b");
    if (r.n === chatMyName) d.className = "mine";
    b.textContent = r.n; d.append(b, ": " + r.m); // textContent only: messages can never inject HTML
    box.appendChild(d);
  }
}
let chatMyName = "";
function chatSet(list, you) { if (typeof you === "string") chatMyName = you; chatRows = (Array.isArray(list) ? list : []).slice(-CHAT_KEEP); chatUnread = 0; chatBadge(); chatRender(); }
function chatAdd(row, live) {
  if (!row || typeof row.n !== "string" || typeof row.m !== "string") return;
  chatRows.push({ n: row.n.slice(0, 16), m: row.m.slice(0, 120) });
  if (chatRows.length > CHAT_KEEP) chatRows.shift();
  if (live && $("chat").classList.contains("collapsed")) { chatUnread++; chatBadge(); }
  chatRender();
}
function chatBadge() { const u = $("chatUnread"); u.hidden = !chatUnread; u.textContent = chatUnread; }
$("chatToggle").addEventListener("click", () => {
  const c = $("chat"), collapsed = c.classList.toggle("collapsed");
  $("chatToggle").setAttribute("aria-expanded", String(!collapsed));
  if (!collapsed) { chatUnread = 0; chatBadge(); }
});
$("chatInput").addEventListener("focus", () => keys.clear());
$("chatInput").addEventListener("keydown", (e) => {
  e.stopPropagation(); // typing must never move, attack or trigger abilities
  if (e.code === "Escape") { e.target.blur(); }
});
$("chatInput").addEventListener("keyup", (e) => e.stopPropagation());
$("chatForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("chatInput"), text = input.value.replace(/\s+/g, " ").trim();
  if (!text) { input.blur(); return; } // empty Enter hands the keyboard back to the game
  if (performance.now() - chatLastSent < 1500) return; // too fast: keep the text, try again
  chatLastSent = performance.now();
  send({ t: "chat", m: text.slice(0, 120) });
  input.value = "";
  input.blur();
});
window.addEventListener("keydown", (e) => { // Enter opens the chat box from the game
  if (e.code !== "Enter" || e.repeat || !running || tour.active) return;
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA")) return;
  if (social.isOpen() || shop.isOpen() || powerShop.isOpen() || tokenCaveOpen || bobDialogueOpen || bobCutsceneOpen || keeperDialogueOpen) return;
  e.preventDefault();
  const c = $("chat"); if (c.hidden) return;
  if (!featureOpen("chat", "World chat")) return;
  if (c.classList.contains("collapsed")) $("chatToggle").click();
  $("chatInput").focus();
});
applyLocks();
let nameCol = "#fff";
function handle(m) {
  if (sea.handle(m)) return; // v50 sea / island / You messages
  if (heaven.handle(m)) return; // v53 Heaven
  if (quests.handle(m)) return; // v50 quests
  switch (m.t) {
    case "welcome":
      if (m.ver !== WORLD_VERSION || (m.build !== undefined && m.build !== GAME_BUILD)) return updateMismatch(Number(m.build) || 0, Number(m.ver) || 0);
      me.id = m.id; me.x = me.px = m.x; me.y = me.py = m.y; me.hp = m.hp; me.maxHp = m.maxHp;
      me.dead = false; me.ghost = false; me.statePending = !!m.stateLoading; me.arenaLock = null; me.activeEliteLairs = new Set(); deathInfo = null; $("deathScreen").hidden = true;
      setReleased(!!m.sea);
      shop.closeShop(); // a fresh connection starts outside the shop
      powerShop.close(); powerShop.closeTrader();
      social.close();
      seq = 0; pending = []; outbox = []; err.x = err.y = 0;
      remote.clear(); clockSamples = []; clockOffset = null;
      me.fx = 0; me.fy = 1; resetCombat();
      ready = true; retry = 0;
      setStatus("Online", true);
      banner("");
      // Wait for the saved stats to decide: a returning player gets What's New and then the update tour,
      // a new player gets the full tutorial. If stats never arrive, fall back to the tutorial check.
      introDecided = false; clearTimeout(introTimer); introTimer = setTimeout(() => { if (!introDecided) { introDecided = true; showTutorial(false); } }, 8000);
      break;
    case "s": onSnapshot(m); break;
    case "adminInfo": case "admState": case "admList": case "admError": admin.onMessage(m); break;
    case "locked": showLockToast(`🔒 ${String(m.what || "That").slice(0, 40)} unlocks at level ${Number(m.need) || 0}. You're level ${myLevel()}.`); break;
    case "chatLog": chatSet(m.log, m.you); break;
    case "chat": chatAdd(m.row, true); break;
    case "aliveReady":
      if (Number.isFinite(m.x) && Number.isFinite(m.y)) me.x = me.px = m.x, me.y = me.py = m.y;
      me.arenaLock = m.arenaLock || null;
      me.pvpSpawnProtectedMs = Math.max(0, Number(m.pvpProtectMs) || 0);
      me.npcSpawnSafe = !!m.npcSpawnSafe;
      me.statePending = false; me.dead = false; break;
    case "death":
      if (tour.active && tour.el) { tour.suspended = true; tour.el.style.display = "none"; }
      me.dead = true; me.ghost = true; me.statePending = false; me.hp = 0; me.arenaLock = null; deathInfo = m;
      pending = []; outbox = []; keys.clear(); wantAtk = 0; sea.closePanel();
      shop.closeShop(); powerShop.close(); powerShop.closeTrader(); social.close(); closeTokenCaveShop();
      $("deathScreen").hidden = false; updateRespawnScreen(); audio.sfx("death");
      break;
    case "respawnResult":
      $("respawnPayBtn").disabled = false;
      if (!m.ok && /Option C/i.test(m.message || "") && deathInfo) deathInfo.optionCEnabled = true;
      $("respawnMessage").textContent = m.message || (m.ok ? "Payment accepted." : "Payment failed. Try again or wait for free respawn.");
      if (!m.ok) updateRespawnScreen();
      break;
    case "respawned":
      if (tour.active && tour.el) { tour.suspended = false; tour.el.style.display = ""; tour.stopAt = performance.now(); }
      me.dead = false; me.ghost = false; me.statePending = false; me.x = me.px = m.x; me.y = me.py = m.y; me.hp = m.hp; me.maxHp = m.maxHp; me.arenaLock = null;
      me.pvpSpawnProtectedMs = Math.max(0, Number(m.pvpProtectMs) || 10_000); me.npcSpawnSafe = m.npcSpawnSafe !== false;
      deathInfo = null; $("deathScreen").hidden = true; pending = []; outbox = []; keys.clear(); resetCombat(); audio.sfx("respawn");
      banner("");
      { const t = $("toast"); t.textContent = (m.method === "paid" ? "Respawned · 100 Clap Catch points spent. " : "Respawned. ") + "Players cannot attack you for 10 seconds; NPCs completely ignore you until you move."; t.hidden = false; clearTimeout(handle.respawnToast); handle.respawnToast = setTimeout(() => { t.hidden = true; }, 5200); }
      break;
    case "pong": rtt = performance.now() - m.c; break;
    case "statsUnavailable":
      banner(m.m || "Saved Open World progression is temporarily unavailable. Movement remains enabled; purchases and point rewards are paused until it reconnects.");
      break;
    case "whatsNew": { // the update was just released while you were online: after the sea-reveal film
      afterIntroFilm(() => updateIntro(m.seen)); break;
    }
    case "statsReady":
      // the release film comes first if they missed it (it arrives just before this); everything else waits for it
      if (!introDecided) { introDecided = true; clearTimeout(introTimer); afterIntroFilm(() => { if (m.whatsNew) updateIntro(m.wnSeen); else setTimeout(() => showTutorial(false), 400); }); }
      else if (m.whatsNew) afterIntroFilm(() => updateIntro(m.wnSeen));
      banner(m.localOnly ? "Cloud saving is temporarily unavailable. Your local Open World save is active and will sync when Firebase returns." : "");
      break;
    case "statsLocalOnly":
      banner(m.m || "Cloud saving is temporarily unavailable. Your Open World progress is being kept in the durable game save.");
      break;
    case "crownCeremony": showCrownCeremony(m); break; // (before the v50 release)
    case "cinema": queueCinema(m); if (m.kind === "release" && m.late) afterCinema(() => sea.playReveal?.({ locked: true })); break; // missed the release: film, then the map reveal           // v50 cinematics: crown, bosses, token items, the release
    case "statsCloudSynced":
      banner("");
      break;
    case "stats": { // points, XP and level (Open World's own); a "+5 pts +25 XP" pop-up when an enemy is beaten
      const was = stats ? levelOf(stats.xp) : null;
      stats = { points: m.points, xp: m.xp, power: m.power || { upgrades: {}, unlocked: [], equipped: [null, null], bindings: ["KeyR", "KeyT"], shiftEquipped: null } };
      if (m.maxHp) me.maxHp = m.maxHp;
      quests.onStats(m.power?.quest);
      me.speedScale = Math.min(2.5, 1 + statUpgradePower("speed") * 0.02)
        * (stats.power?.permanent?.includes("godComplex") ? 2 : 1)
        * ((Number(stats.power?.theOneUntil) || 0) > Date.now() ? 3 : 1);
      powerShop.setState({ ...stats.power, points: m.points, level: m.level, eliteKeys: stats.power?.eliteKeys, eliteCubes: stats.power?.eliteCubes, ascendantSeals: m.ascendantSeals ?? stats.power?.ascendantSeals, tokens: m.tokens ?? stats.power?.tokens, packMarkupPct:m.packMarkupPct||0, shopMarkupPct:m.shopMarkupPct||0 });
      tokenInventory = { tokens: stats.power?.tokens || m.tokens || {green:0,purple:0,red:0}, swords: stats.power?.swords || {}, tokenAbilities: stats.power?.tokenAbilities || [], tokenBindings: stats.power?.tokenBindings || {}, permanent: stats.power?.permanent || [], theOneUsedDay:stats.power?.theOneUsedDay||"", theOneUntil:stats.power?.theOneUntil||0 };
      if (tokenCaveOpen) renderTokenShop();
      updateHud(); shop.setPoints(m.points); applyLocks();
      if (m.gain) {
        const L = levelOf(m.xp), t = $("toast");
        t.textContent = (m.lucky ? `🍀 Lucky! ${Number(m.lucky) || 3}× XP · ` : "") + `+${m.gain[0]} pts · +${m.gain[1]} XP` + (was !== null && L > was ? ` · Level up! You're level ${L}` : "");
        t.hidden = false; clearTimeout(handle.tt); handle.tt = setTimeout(() => { t.hidden = true; }, L > was ? 4000 : 2200);
        audio.sfx(was !== null && L > was ? "levelUp" : "coin");
      }
      break;
    }
    case "tokenTargets": tokenTargets = Array.isArray(m.players)?m.players:[]; if(tokenCaveOpen)renderTokenShop(); break;
    case "tokenResult": $("tokenMessage").textContent = m.message || (m.ok ? "Done." : "That ability failed."); break;
    case "tokenCave": {
      if (Number.isFinite(m.x) && Number.isFinite(m.y)) {
        // A map transition is a teleport, not continuous movement across the
        // world grid. Reset local interpolation and stale nearby entities so
        // neither minimap nor camera briefly shows the previous map.
        me.x = me.px = m.x;
        me.y = me.py = m.y;
        err.x = err.y = 0;
        // Discard prediction buffers from the previous map, but keep the
        // server-authoritative cooldown clocks intact across the transition.
        pending = [];
        outbox = [];
        wantAtk = 0;
        keys.clear();
        touch.id = null; touch.dx = 0; touch.dy = 0;
        remote.clear();
        effects = [];
        hitAt.clear();
        activeDomains = [];
        cubeDrops = [];
        globalTrader = null;
      }
      if (m.on && m.caches) caveUi.setCacheState(m.caches);
      closeKeeperDialogue();
      closeTokenCaveShop();
      break;
    }
    case "caveCache": { // v50: a relic cache was opened
      caveUi.setCacheState({ ...(caveUi.cacheState?.() || {}), [m.id]: m.until });
      const toast = $("toast"); if (toast && m.m) { toast.textContent = m.m; toast.hidden = false; clearTimeout(toast._caveT); toast._caveT = setTimeout(() => { toast.hidden = true; }, 4000); }
      break;
    }
    case "packRoll": powerShop.showPackRoll(m.pack, m.reward, !!m.premium); break;
    case "reborn": audio.sfx("victory", { vol: 0.9 }); break;
    case "powerResult": if (tokenCaveOpen) { $("tokenMessage").textContent=m.message||""; } else if (powerShop.isOpen() || powerShop.isTraderOpen()) powerShop.showResult(!!m.ok, m.message); else { const toast = $("toast"); toast.textContent = m.message || (m.ok ? "Done." : "That action could not be completed."); toast.hidden = false; clearTimeout(handle.tt); handle.tt = setTimeout(() => { toast.hidden = true; }, 5200); } break;
    case "error": banner(m.m); break;
  }
}

function updateRespawnScreen() {
  if (!deathInfo || !me.dead) return;
  const remaining = Math.max(0, Math.ceil((Number(deathInfo.freeAt) - Date.now()) / 1000));
  $("respawnCountdown").textContent = String(remaining);
  const linked = !!deathInfo.linked;
  const points = Math.max(0, Number(deathInfo.ccPoints) || 0);
  const fee = Math.max(100, Math.floor(Number(deathInfo.fee) || 100));
  const optionCBlocked = deathInfo.optionCEnabled !== false || deathInfo.optionCStatusAvailable === false;
  const godBlocked = deathInfo.canQuickRespawn === false;
  const button = $("respawnPayBtn");
  if (deathInfo.swore) { // struck down for swearing: no paying out of it
    $("respawnBalance").textContent = "You were struck down for swearing.";
    button.disabled = true; button.textContent = "No paid respawn after swearing";
    $("respawnMessage").textContent = remaining <= 0 ? "Your free respawn is being processed…" : `Wait ${remaining} seconds. Keep it clean next time.`;
    return;
  }
  if (optionCBlocked) {
    $("respawnBalance").textContent = deathInfo.optionCStatusAvailable === false
      ? "Option C status unavailable, so paid respawn is paused for now."
      : "Option C is ON. Paid Clap Catch-point respawn is paused.";
    button.disabled = true;
    button.textContent = "Paid respawn paused · Option C";
    $("respawnMessage").textContent = `Wait ${remaining} seconds for your free respawn. No Clap Catch points will be deducted.`;
    if (remaining <= 0) $("respawnMessage").textContent = "Your free respawn is being processed…";
    return;
  }
  $("respawnBalance").textContent = linked ? `Linked Clap Catch balance: ${points} points` : "Link your Clap Catch account in the Clap Shop to use paid respawn.";
  button.disabled = godBlocked || !linked || points < fee || remaining <= 0 || deathInfo.persisted === false;
  button.textContent = godBlocked ? "Paid respawn disabled by God Complex" : remaining <= 0 ? "Free respawn is ready…" : deathInfo.persisted === false ? "Payment temporarily unavailable" : linked && points >= fee ? `Respawn now · ${fee} Clap Catch points` : linked ? `Need ${fee} Clap Catch points` : "Clap Catch account not linked";
  if (godBlocked) $("respawnMessage").textContent = "God Complex forbids paid respawns. You must wait for the free timer.";
  if (deathInfo.persisted === false) $("respawnMessage").textContent = "Your timer could not be saved. Paid respawn is unavailable; free respawn still works.";
  if (remaining <= 0) $("respawnMessage").textContent = "Your free respawn is being processed…";
}
$("respawnPayBtn").addEventListener("click", () => {
  if (!deathInfo || !me.dead || deathInfo.optionCEnabled !== false || deathInfo.optionCStatusAvailable === false || !deathInfo.linked || Number(deathInfo.ccPoints) < Math.max(100,Number(deathInfo.fee)||100)) return;
  const button = $("respawnPayBtn"); button.disabled = true; $("respawnMessage").textContent = "Verifying your Clap Catch balance…";
  send({ t: "respawnPay" });
});

let bossState = null;
function updateBossHud(boss, defeated = false) {
  const box = $("bossHud");
  if (!box) return;
  if (boss) {
    bossState = { id: boss[0], hp: boss[1], maxHp: boss[2], x: boss[3], y: boss[4], name: boss[5] || "Worldbreaker" };
    $("bossName").textContent = bossState.name;
    $("bossHealthText").textContent = `${Math.max(0, bossState.hp)} / ${bossState.maxHp}`;
    $("bossHealthFill").style.width = `${Math.max(0, Math.min(100, bossState.hp / bossState.maxHp * 100))}%`;
    box.hidden = false;
  } else {
    const wasActive = !!bossState;
    bossState = null;
    box.hidden = true;
    if (defeated && wasActive) {
      const t = $("toast"); t.textContent = "🏆 World boss defeated! Living contributors received damage-based rewards."; t.hidden = false;
      clearTimeout(handle.bossToast); handle.bossToast = setTimeout(() => { t.hidden = true; }, 6500);
    }
  }
}

function onSnapshot(m) {
  if (!ready) return;
  const now = performance.now();

  // server clock estimate (uses the fastest recent packets so spikes don't skew it)
  clockSamples.push(m.st - now);
  if (clockSamples.length > 40) clockSamples.shift();
  let best = -Infinity;
  for (const s of clockSamples) if (s > best) best = s;
  clockOffset = clockOffset === null ? best : clockOffset + (best - clockOffset) * 0.1;
  online = m.n;
  const nextBobState = m.bobState === "kid" ? "kid" : "bob";
  if (nextBobState !== bobState) {
    bobState = nextBobState;
    if (bobState === "kid" && Math.hypot(me.x - BOB_NPC.x, me.y - BOB_NPC.y) < 1500 && Number(m.bobEventAt) > bobCutsceneAt && Date.now()-Number(m.bobEventAt)<15000) {
      bobCutsceneAt = Number(m.bobEventAt) || Date.now(); playBobCutscene();
    }
  }
  globalTrader = Array.isArray(m.trader) ? { x: m.trader[0], y: m.trader[1], expiresAt: m.trader[2] } : null;
  activeDomains = Array.isArray(m.domains) ? m.domains : [];
  const nextOnes = new Set((m.theOnes || []).map(x=>x[0]));
  if ([...nextOnes].some(id=>!theOneIds.has(id))) shakeUntil = performance.now() + 1000;
  theOneIds = nextOnes;
  crownInfo = Array.isArray(m.crown) ? { id: m.crown[0], name: m.crown[1], lockMs: Number(m.crown[2]) || 0 } : null;
  cubeDrops = Array.isArray(m.cubeDrops) ? m.cubeDrops : [];
  wbArenaOn = !!m.megaBossActive;
  syncMegaBossArena(wbArenaOn); // clears the trees and rocks inside the ring (the server already has) and puts them back after
  me.disableArenaLocks = wbArenaOn; me.wbArenaActive = wbArenaOn && !me.dead;
  if (!globalTrader && powerShop.isTraderOpen()) powerShop.closeTrader();

  admin.onSnapshot(m);
  sea.onSnapshot(m, me);
  heaven.onSnapshot(m);
  // reconcile my own player
  const ox = me.x, oy = me.y;
  me.x = m.me[0]; me.y = m.me[1];
  if (m.me[7]) me.maxHp = m.me[7];
  me.hp = Math.min(m.me[2], me.maxHp);
  me.pvpSpawnProtectedMs = Math.max(0, Number(m.me[10]) || 0);
  me.npcSpawnSafe = !!m.me[11];
  const previousArenaLock = me.arenaLock, previousWbLock = !!me.wbLock;
  me.arenaLock = m.me[8] || null;
  me.wbLock = !!m.me[14];
  if (!previousWbLock && me.wbLock) wbSealedToast();
  me.activeEliteLairs = new Set(Array.isArray(m.activeLairs) ? m.activeLairs : []);
  if (!previousArenaLock && me.arenaLock) {
    const lair = ELITE_LAIRS.find((item) => item.id === me.arenaLock);
    const toast = $("toast");
    toast.textContent = `⚔ ${lair?.arena || "Elite Arena"} sealed! You can only leave after being defeated.`;
    toast.hidden = false; clearTimeout(handle.arenaToast); handle.arenaToast = setTimeout(() => { toast.hidden = true; }, 6500);
  }
  if (Array.isArray(m.dead) && m.dead.length >= 2) {
    me.dead = true; me.ghost = true;
    if (!deathInfo || Number(deathInfo.diedAt) !== Number(m.dead[0])) deathInfo = { diedAt: m.dead[0], freeAt: m.dead[1], fee: 100, linked: false, ccPoints: null };
    $("deathScreen").hidden = false; updateRespawnScreen();
  }
  // cooldowns (ignore the number until the server has processed my latest action)
  if (m.ack >= atkSeq.e) cd.e = now + m.me[3];
  if (m.ack >= atkSeq.q) cd.q = now + m.me[4];
  if (m.ack >= atkSeq.a1) cd.a1 = now + (m.me[5] || 0);
  if (m.ack >= atkSeq.a2) cd.a2 = now + (m.me[6] || 0);
  if (m.ack >= atkSeq.shift) cd.shift = now + (m.me[9] || 0);
  while (pending.length && pending[0].seq <= m.ack) pending.shift();
  if (admin.active || sea.aboard) pending.length = 0; // the server owns a flying admin and a ship's crew: no local prediction
  for (const inp of pending) {
    if (Number.isFinite(inp.fx) && Number.isFinite(inp.fy)) { me.fx = inp.fx; me.fy = inp.fy; }
    moveStep(world, me, inp.dx, inp.dy);
  }
  const ex = ox - me.x, ey = oy - me.y;
  if (ex * ex + ey * ey > LOCAL_SNAP_DISTANCE * LOCAL_SNAP_DISTANCE) { me.px = me.x; me.py = me.y; err.x = err.y = 0; } // only snap corrections larger than every legal dash
  else if (ex !== 0 || ey !== 0) { me.px -= ex; me.py -= ey; err.x += ex; err.y += ey; } // small: blend smoothly

  // other players
  for (const id of m.gone) { remote.delete(id); hitAt.delete(id); }
  for (const [id, x, y, hp, fx, fy, allied, dead, spawnProtected] of m.p) {
    let e = remote.get(id);
    if (!e) {
      const meta = m.meta[id];
      if (!meta) continue;
      e = { name: meta[0], hue: meta[1], maxHp: meta[2], hp, buf: [], look: meta[3], enemy: !!meta[4], level: meta[5] || 0, kind: meta[6] || "normal", phase: meta[7] || 1, allied: !!allied, dead: !!dead, spawnProtected: !!spawnProtected };
      remote.set(id, e);
    }
    if (m.meta[id]) { if (m.meta[id][2] > 0) e.maxHp = m.meta[id][2]; e.look = m.meta[id][3]; e.level = m.meta[id][5] || 0; e.kind = m.meta[id][6] || e.kind || "normal"; e.phase = m.meta[id][7] || e.phase || 1; if (/^creator_|^og_/.test((e.look || {}).s || "")) shop.ensurePictures(); } // outfit, NPC kind or elite phase changed
    const lastS = e.buf[e.buf.length - 1];
    if (lastS && Math.abs(lastS.x - x) + Math.abs(lastS.y - y) > 300) e.buf.length = 0; // teleport: don't slide
    e.buf.push({ t: m.st, x, y, fx, fy });
    if (e.buf.length > 8) e.buf.shift();
    e.hp = Math.min(hp, e.maxHp || hp); e.allied = !!allied; e.dead = !!dead; e.spawnProtected = !!spawnProtected;
  }

  updateBossHud(m.boss, !!m.bossDefeated);

  // Server-authored effects: sword attacks, hits, Fireballs, Lightning and Shield blocks.
  if (m.ev) {
    for (const ev of m.ev) {
      eventSound(ev); // v50 sound
      if (sea.onEvent(ev, m.st)) continue; // v50 sea / You events
      if (heaven.onEvent(ev)) continue; // v53 axe strike, boomerang throw
      const k = ev[0], id = ev[1];
      if (k === EV_HIT) { hitAt.set(id, m.st); effects.push({ k, id, dmg: ev[2], t0: m.st, flag: ev[3] || 0 }); }
      else if (k === EV_WIND) effects.push({ k, id, t0: m.st, which: ev[2], fx: ev[3], fy: ev[4], range: ev[5], angle: ev[6] });
      else if (k === EV_WIND_CANCEL) {
        for (let i = effects.length - 1; i >= 0; i--) {
          const f = effects[i];
          if (f.k === EV_WIND && f.id === id && (ev[2] === undefined || f.which === ev[2])) effects.splice(i, 1);
        }
      }
      else if (k === EV_SWING) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], fx: ev[4], fy: ev[5], range: ev[6], angle: ev[7] });
      else if (k === EV_FIREBALL || k === EV_SWORD_THROW) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], fx: ev[4], fy: ev[5], range: ev[6], kind: ev[7] || 0 });
      else if (k === EV_LIGHTNING) effects.push({ k, id: ev[2], caster: id, t0: m.st, x: ev[3], y: ev[4] });
      else if (k === EV_SHIELD) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], duration: ev[4] });
      else if (k === EV_BLOCK) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3] });
      else if (k === EV_FLAME) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], fx: ev[4], fy: ev[5], range: ev[6], angle: ev[7] });
      else if (k === EV_METEOR) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], radius: ev[4], storm: !!ev[5] });
      else if (k === EV_DASH) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], fx: ev[4], fy: ev[5], distance: ev[6], endX: Number.isFinite(ev[7]) ? ev[7] : ev[2] + ev[4] * ev[6], endY: Number.isFinite(ev[8]) ? ev[8] : ev[3] + ev[5] * ev[6] });
      else if (k === EV_SNARE || k === EV_STATIC) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3] });
      else if (k === EV_GALE) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], radius: ev[4] });
        else if (k === EV_GRAVITY) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], radius: ev[4] });
      else if (k === EV_RIFT) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], fx: ev[4], fy: ev[5], range: ev[6], angle: ev[7] });
      else if (k === EV_PARRY) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], duration: ev[4] });
      else if (k === EV_SANCTUARY) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], radius: ev[4], duration: ev[5] });
      else if (k === EV_HEAL) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], amount: ev[4] });
      else if (k === EV_ELITE_CAST) effects.push({ k, id, t0: m.st, type: ev[2], x: ev[3], y: ev[4], tx: ev[5], ty: ev[6], radius: ev[7], duration: ev[8], phase: ev[9] || 1, points: ev[10] || [], move: ev[11] || "" });
      else if (k === EV_ELITE_IMPACT) effects.push({ k, id, t0: m.st, type: ev[2], x: ev[3], y: ev[4], radius: ev[5], phase: ev[6] || 1 });
      else if (k === EV_ELITE_PHASE) {
        const actor = remote.get(id); if (actor) actor.phase = ev[2] || 2;
        effects.push({ k, id, t0: m.st, phase: ev[2] || 2, hp: ev[3], maxHp: ev[4], name: ev[5], x: ev[6], y: ev[7] });
      }
      else if (k === EV_ELITE_SUMMON) effects.push({ k, id, t0: m.st, summonId: ev[2], x: ev[3], y: ev[4], hue: ev[5], name: ev[6] });
      else if (k === EV_ELITE_DASH) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], endX: ev[4], endY: ev[5], type: ev[6] || 1 });
      else if (k === EV_MINION_BOLT) effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], endX: ev[4], endY: ev[5] });
      else if (k === 26 && ev[1] === me.id) { const toast = $("toast"); toast.textContent = `🗝 Apostle Key acquired: ${String(ev[2] || "elite").toUpperCase()}!`; toast.hidden = false; clearTimeout(handle.tt); handle.tt = setTimeout(() => { toast.hidden = true; }, 4200); }
      else if (k === 27) { const toast = $("toast"); toast.textContent = `⚔ ${String(ev[1] || "Elite").toUpperCase()} has been summoned! Everyone can join.`; toast.hidden = false; clearTimeout(handle.tt); handle.tt = setTimeout(() => { toast.hidden = true; }, 4200); }
      else if (k === 28) { const toast = $("toast"); toast.textContent = "☄ THE ELDER WORLDBREAKER HAS AWAKENED! Gather at the centre of the map!"; toast.hidden = false; clearTimeout(handle.tt); handle.tt = setTimeout(() => { toast.hidden = true; }, 6500); }
      else if (k === 30) effects.push({k:30,id,t0:m.st,x:ev[2],y:ev[3],radius:ev[4],duration:ev[5]});
      else if (k === 31) effects.push({k:31,id,t0:m.st,x:ev[2],y:ev[3],duration:ev[4]});
      else if (k === 32) effects.push({k:32,id:ev[2],caster:id,t0:m.st,x:ev[3],y:ev[4]});
      else if (k === 34) { shakeUntil=performance.now()+1000; effects.push({k:34,id,t0:m.st,x:ev[2],y:ev[3],duration:ev[4]}); }
      else if (k === 35) effects.push({k:35,id,t0:m.st,x:ev[2],y:ev[3]});
      else if (k === 36) { const toast=$("toast"); toast.textContent=`🗡 The ${lifeDeathName(stats?.power, "life")} has bound an NPC to your service.`; toast.hidden=false; clearTimeout(handle.tt); handle.tt=setTimeout(()=>toast.hidden=true,3200); }
      else if (k === 37) effects.push({k:37,id:ev[2],caster:id,t0:m.st,x:ev[3],y:ev[4]});
      else effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], fx: ev[4], fy: ev[5], len: ev[6], range: ev[7] });
    }
  }
}

// Returns [x, y, facingX, facingY] of a remote player sampled between
// authoritative timestamped snapshots. Dash displacement is therefore visible
// to everyone from the same server-owned start/end positions.
function samplePos(e, rt) { return samplePosition(e.buf, rt); }

// ---- simulation loop --------------------------------------------------------
function statUpgradePower(id) {
  const upgrades = stats?.power?.upgrades || {};
  const skillLevels = stats?.power?.skillLevels || {};
  const level = Math.max(0, Math.min(10, Math.floor(Number(upgrades[id]) || 0)));
  const skill = Math.max(0, Math.floor(Number(skillLevels[id]) || 0));
  const units = Math.min(Number.MAX_SAFE_INTEGER, ([0, 1, 2, 4, 8, 16, 40, ...EXTRA_MAIN_UNITS][level] || 0) + skill); // v52: rebirth levels 7-10
  return id === "range" || id === "speed" ? Math.min(65, units) : units;
}
function weaponCooldownMs(isSwing) {
  const units = statUpgradePower("cooldown");
  if (weaponOf(stats?.power) === "axe") return Math.max(100, Math.round((isSwing ? E_COOLDOWN_MS : Q_COOLDOWN_MS) / (1 + units * AXE.cooldownUpgrades * 0.1) * AXE.cooldown)); // v53
  return Math.max(100, Math.round((isSwing ? E_COOLDOWN_MS : Q_COOLDOWN_MS) / (1 + units * 0.1)));
}
function simStep() {
  me.px = me.x; me.py = me.y;
  if (tour.active) { wantAtk = 0; return; } // hold still during the tutorial
  if (performance.now() < crownWatchUntil) { wantAtk = 0; return; } // the Crown ceremony freezes everyone, exactly like the server
  if (!ready || me.statePending || shop.isOpen() || powerShop.isOpen() || powerShop.isTraderOpen() || social.isOpen() || sea.isOpen() || heaven.isOpen() || quests.isOpen()) { wantAtk = 0; return; }
  if (me.dead && !world.seaOpen) { wantAtk = 0; return; } // before the v50 release a downed player just waits
  if (me.dead) { // v50: a downed player is a ghost that can drift around (predicted with the same movement code)
    wantAtk = 0;
    const [gdx, gdy] = readDir();
    if (!gdx && !gdy) return;
    seq++; me.ghost = true;
    moveStep(world, me, gdx, gdy);
    pending.push({ seq, dx: gdx, dy: gdy, fx: me.fx, fy: me.fy }); if (pending.length > 300) pending.shift();
    outbox.push([seq, gdx, gdy, 0, me.fx, me.fy]);
    return;
  }
  const [dx, dy] = readDir();
  const [aimX, aimY] = readAim();
  let atk = wantAtk;
  wantAtk = 0;
  if (atk) { // don't send an action we already know is still cooling down
    const t = performance.now();
    const key = atk === ATK_E ? "e" : atk === ATK_Q ? "q" : atk === ABILITY_1 ? "a1" : atk === ABILITY_2 ? "a2" : "shift";
    if (t < cd[key] - 150) atk = 0;
  }
  const aimChanged = Math.abs(aimX - me.fx) > 0.008 || Math.abs(aimY - me.fy) > 0.008;
  if (!dx && !dy && !atk && !aimChanged) return;
  seq++;
  me.fx = aimX; me.fy = aimY;
  const oldArenaLock = me.arenaLock, oldWbLock = !!me.wbLock;
  const adminOn = admin.active || !!sea.aboard; // aboard a ship the server moves you (no local prediction)
  if (!adminOn) moveStep(world, me, dx, dy);
  if (!oldWbLock && me.wbLock) wbSealedToast();
  if (!oldArenaLock && me.arenaLock) {
    const lair = ELITE_LAIRS.find((item) => item.id === me.arenaLock);
    const toast = $("toast");
    toast.textContent = `⚔ ${lair?.arena || "Elite Arena"} sealed! You can only leave after being defeated.`;
    toast.hidden = false; clearTimeout(handle.arenaToast); handle.arenaToast = setTimeout(() => { toast.hidden = true; }, 6500);
  }
  if (!adminOn) { pending.push({ seq, dx, dy, fx: aimX, fy: aimY }); if (pending.length > 300) pending.shift(); }
  if (atk) {
    const t = performance.now();
    if (adminOn) { /* the server owns an admin body's cooldowns */ }
    else if (atk === ATK_E) { atkSeq.e = seq; cd.e = t + weaponCooldownMs(true); }
    else if (atk === ATK_Q) { atkSeq.q = seq; cd.q = t + weaponCooldownMs(false); }
    else if (atk === ABILITY_1) { atkSeq.a1 = seq; cd.a1 = t + powerShop.cooldownMs(0); }
    else if (atk === ABILITY_2) { atkSeq.a2 = seq; cd.a2 = t + powerShop.cooldownMs(1); }
    else { atkSeq.shift = seq; cd.shift = t + powerShop.shiftCooldownMs(); }
    outbox.push([seq, dx, dy, atk, aimX, aimY]);
    // Never make combat wait for the movement batch window.
    flush();
  } else outbox.push([seq, dx, dy, 0, aimX, aimY]);
}

function flush() {
  if (!outbox.length || !ready) return;
  send({ t: "in", i: outbox });
  outbox = [];
}

function frame(now) {
  if (!running) return;
  rafId = requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  if (dt < 0) dt = 0;
  acc += dt;
  while (acc >= STEP) { acc -= STEP; simStep(); }
  if (now - lastFlush >= SEND_MS) { lastFlush = now; flush(); }
  const k = Math.exp(-dt * 14);
  err.x *= k; err.y *= k;
  render(now, acc / STEP);
  updateCooldowns(now);
  if (deathInfo && me.dead) updateRespawnScreen();
}

// ---- drawing ----------------------------------------------------------------
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
  canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
}
window.addEventListener("resize", resize);

function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
function ellipse(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); }
const solid = (tx, ty, t) => tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H && tiles[ty * MAP_W + tx] === t;

function drawGround(tx, ty, target = ctx) {
  const g = target;
  const i = ty * MAP_W + tx, t = tiles[i], v = variant[i];
  if (t >= T.CLOUD && heaven.drawGroundTile(g, tiles, tx, ty, t, v)) return; // v53 Heaven tiles
  if (t >= T.WATER && sea.drawGroundTile(g, tiles, tx, ty, t, v)) return; // v50 sea tiles
  const x = tx * TILE, y = ty * TILE, s = TILE + 1; // +1 hides hairline seams between tiles
  if (t >= T.CAVE_FLOOR && caveUi.drawCaveTile(g, t, v, x, y, tx, ty)) return; // v50: region-tinted Caverns
  if (t === T.GRASS || t === T.TREE || t === T.ROCK) {
    g.fillStyle = GRASS[t === T.GRASS ? v : 0];
    g.fillRect(x, y, s, s);
  } else if (t === T.ARENA_FLOOR) {
    g.fillStyle = (tx + ty + v) % 3 === 0 ? "#46505c" : (tx + ty + v) % 3 === 1 ? "#3c4652" : "#414b57";
    g.fillRect(x, y, s, s);
    g.fillStyle = "rgba(10,15,23,.18)";
    if ((tx + ty) % 2 === 0) g.fillRect(x + 2, y + 2, TILE - 4, 2);
    if ((tx * 3 + ty) % 5 === 0) { g.strokeStyle = "rgba(12,18,28,.25)"; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 7, y + 8); g.lineTo(x + 13, y + 14); g.lineTo(x + 11, y + 22); g.stroke(); }
  } else if (t === T.ARENA_RING || t === T.ARENA_PILLAR) {
    g.fillStyle = "#252e39"; g.fillRect(x, y, s, s);
    g.fillStyle = "rgba(198,214,230,.12)"; g.fillRect(x + 2, y + 2, TILE - 4, 3);
    g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x + 2, y + TILE - 5, TILE - 4, 3);
  } else if (t === T.CAVE_FLOOR) {
    g.fillStyle = ((tx*7+ty*11+v)%5===0) ? "#45434a" : ((tx+ty)%3===0 ? "#38383f" : "#3f3e45");
    g.fillRect(x,y,s,s);
    if ((tx*13+ty*7)%9===0) { g.strokeStyle="rgba(10,8,16,.35)"; g.lineWidth=1.2; g.beginPath(); g.moveTo(x+7,y+5); g.lineTo(x+13,y+12); g.lineTo(x+10,y+20); g.stroke(); }
    if ((tx+ty)%17===0) { g.fillStyle="rgba(113,83,148,.18)"; g.beginPath(); g.arc(x+16,y+16,5,0,Math.PI*2); g.fill(); }
  } else if (t === T.CAVE_WALL) {
    g.fillStyle = "#191b23"; g.fillRect(x,y,s,s);
    g.fillStyle = "#292b34"; g.fillRect(x+2,y+2,TILE-4,TILE-4);
    g.fillStyle = "rgba(170,145,195,.12)"; g.fillRect(x+4,y+4,TILE-8,3);
    g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(x+3,y+TILE-7,TILE-6,4);
  } else if (t === T.PATH) {
    g.fillStyle = PATH[(tx + ty) & 1];
    g.fillRect(x, y, s, s);
  } else if (t === T.ROAD) {
    g.fillStyle = ROAD[v];
    g.fillRect(x, y, s, s);
  } else if (t === T.BUILDING) {
    g.fillStyle = ROOF[v];
    g.fillRect(x, y, s, s);
    g.fillStyle = "rgba(0,0,0,.35)";
    if (!solid(tx, ty - 1, T.BUILDING)) g.fillRect(x, y, TILE, 3);
    if (!solid(tx - 1, ty, T.BUILDING)) g.fillRect(x, y, 3, TILE);
    if (!solid(tx + 1, ty, T.BUILDING)) g.fillRect(x + TILE - 3, y, 3, TILE);
    if (!solid(tx, ty + 1, T.BUILDING)) { g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(x, y + TILE - 8, TILE, 8); }
    else if ((tx + ty) % 2 === 0) { g.fillStyle = "rgba(255,255,255,.07)"; g.fillRect(x, y, TILE, TILE); }
  } else if (t === T.SHOP || t === T.SHOP_DOOR || t === T.POWER_HUB || t === T.POWER_DOOR || t === T.TRADE_HUB || t === T.TRADE_DOOR) {
    const power = t === T.POWER_HUB || t === T.POWER_DOOR;
    const trading = t === T.TRADE_HUB || t === T.TRADE_DOOR;
    const door = t === T.SHOP_DOOR || t === T.POWER_DOOR || t === T.TRADE_DOOR;
    const building = tx >= CAVE_BLOCK_END ? HEAVEN_SHOPS[trading ? "trade" : power ? "power" : "clap"] : trading ? TRADE_HUB : power ? POWER_HUB : SHOP; // v53: Heaven has its own three
    const front = ty === building.y0 + building.h - 1;
    const wall = trading ? "#f0dfcc" : power ? "#c7e7e9" : "#eadfc0";
    const trim = trading ? "#b87943" : power ? "#287f98" : "#b5523b";
    g.fillStyle = wall; g.fillRect(x, y, s, s);
    g.fillStyle = "rgba(0,0,0,.12)"; if ((tx + ty) & 1) g.fillRect(x, y, TILE, TILE);
    if (front) {
      g.fillStyle = trading ? ((tx & 1) ? "#86512d" : "#f7eadb") : power ? ((tx & 1) ? "#287f98" : "#e3fbff") : ((tx & 1) ? "#c43e3e" : "#fff4e0");
      g.fillRect(x, y, s, 11);
      if (door) {
        g.fillStyle = trading ? "#57351f" : power ? "#16495a" : "#5a3a1e"; g.fillRect(x + 3, y + 11, TILE - 6, TILE - 11);
        g.fillStyle = trading ? "#f1c27d" : power ? "#5ed7e8" : "#e8b64a"; g.fillRect(x + (tx === building.doorTx ? TILE - 9 : 6), y + 20, 3, 3);
      } else { g.fillStyle = trading ? "#d89d63" : power ? "#6dc6d7" : "#7fb7d6"; g.fillRect(x + 5, y + 15, TILE - 10, 10); }
    } else if (ty === building.y0) { g.fillStyle = trim; g.fillRect(x, y, s, 6); }
  } else if (t === T.FOUNTAIN) {
    // Each town fountain occupies a 2x2 tile footprint. Draw the same complete design through a per-tile clip so it
    // stays seamless even when the footprint crosses a cached terrain-chunk boundary.
    const city = CITIES.find(c => tx >= c.x + 15 && tx <= c.x + 16 && ty >= c.y + 15 && ty <= c.y + 16);
    g.save();
    g.beginPath(); g.rect(x, y, s, s); g.clip();
    if (city) paintFountain(g, (city.x + 15) * TILE, (city.y + 15) * TILE);
    else { g.fillStyle = PATH[0]; g.fillRect(x, y, s, s); g.fillStyle = "#2f8fd0"; g.fillRect(x + 4, y + 4, TILE - 8, TILE - 8); } // defensive fallback for any isolated fountain tile
    g.restore();
  }
}

// Town fountain: literally a grid of blocks, seen from above. The 2x2-tile footprint is an 8x8 grid of 8-pixel blocks, each
// one flat colour, like the game's tiles: a checkered stone rim (lit top edge, dark front lip, like the buildings), checkered
// blue water, a stone pedestal in the middle with a nozzle block, jet blocks around it and foam in the corners. The layout is
// the same in all four directions on purpose. Flat rectangles only: no curves, gradients or fine detail.
// (fx, fy) = top-left pixel of the footprint.
const FOUNTAIN_BLOCKS = [
  "RRRRRRRR",
  "RWWWWWWR",
  "RWFJJFWR",
  "RWJPPJWR",
  "RWJPPJWR",
  "RWFJJFWR",
  "RWWWWWWR",
  "RRRRRRRR",
];
function paintFountain(g, fx, fy) {
  const U = 8;
  const R = (px, py, w, h, c) => { g.fillStyle = c; g.fillRect(fx + px, fy + py, w, h); };
  FOUNTAIN_BLOCKS.forEach((row, r) => [...row].forEach((ch, c) => {
    const alt = (r + c) & 1;
    const color = ch === "R" ? (alt ? "#d3cdc0" : "#e0dbcf")   // stone rim, two shades
      : ch === "W" ? (alt ? "#2f8fd0" : "#3a9ad9")              // water, two shades
      : ch === "P" ? "#9a9387"                                  // pedestal
      : ch === "J" ? "#8fdcff"                                  // jet
      : "#d8f6ff";                                              // F: foam
    R(c * U, r * U, U, U, color);
  }));
  // Trim strips, same idea as the building tiles: lit top/left edges, dark outline and front lip.
  R(2, 2, 60, 2, "#f3efe5"); R(2, 2, 2, 60, "#f3efe5");
  R(0, 0, 64, 2, "#6e675d"); R(0, 0, 2, 64, "#6e675d"); R(62, 0, 2, 64, "#6e675d"); R(0, 61, 64, 3, "#6e675d");
  R(8, 8, 48, 2, "#2679b8"); R(8, 8, 2, 48, "#2679b8");        // shade on the water under the rim
  // Pedestal: a darker edge and a pale nozzle block in the centre.
  R(24, 24, 16, 2, "#c9c3b5"); R(24, 24, 2, 16, "#c9c3b5"); R(38, 24, 2, 16, "#6e675d"); R(24, 38, 16, 2, "#6e675d");
  R(28, 28, 8, 8, "#d8f6ff"); R(30, 30, 4, 4, "#ffffff");
}

function drawTree(x, y, v) {
  const cx = x + TILE / 2, base = y + TILE - 4;
  ctx.fillStyle = "rgba(0,0,0,.18)"; ellipse(cx, base, 14, 5);
  ctx.fillStyle = "#6b4a2b"; ctx.fillRect(cx - 3, base - 14, 6, 14);
  ctx.fillStyle = TREE[v][0]; circle(cx, base - 24, 17);
  ctx.fillStyle = TREE[v][1]; circle(cx - 5, base - 29, 9);
}
function drawRock(x, y, v) {
  const cx = x + TILE / 2, cy = y + 20;
  ctx.fillStyle = "rgba(0,0,0,.18)"; ellipse(cx, cy + 7, 14, 5);
  ctx.fillStyle = ROCKS[v]; ellipse(cx, cy, 14, 11);
  ctx.fillStyle = "rgba(255,255,255,.22)"; ellipse(cx - 4, cy - 4, 6, 4);
}

function drawArenaPillar(x, y, variant = 0) {
  const cx = x + TILE / 2, base = y + TILE - 3, wobble = (variant % 2) * 2;
  ctx.fillStyle = "rgba(0,0,0,.34)"; ellipse(cx, base, 13, 5);
  ctx.fillStyle = "#1a222c"; ctx.fillRect(cx - 10, base - 24, 20, 23);
  ctx.fillStyle = "#596371";
  ctx.beginPath(); ctx.moveTo(cx - 10, base - 23); ctx.lineTo(cx - 7, base - 35 + wobble);
  ctx.lineTo(cx + 5, base - 33); ctx.lineTo(cx + 10, base - 24); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(cx - 7, base - 23, 3, 14);
  ctx.fillStyle = "#8793a2"; ctx.fillRect(cx - 13, base - 6, 26, 5);
  ctx.fillStyle = "rgba(9,14,22,.5)"; ctx.fillRect(cx - 9, base - 19, 18, 2);
}

function drawEliteArenaDecorations(now, left, top, vw, vh) {
  for (const lair of ELITE_LAIRS) {
    const cx = (lair.x + 0.5) * TILE, cy = (lair.y + 0.5) * TILE;
    if (cx < left - 380 || cx > left + vw + 380 || cy < top - 380 || cy > top + vh + 380) continue;
    const pulse = 0.72 + (Math.sin(now / 460 + lair.x) + 1) * 0.12;
    const inner = ELITE_ARENA_ENTER_RADIUS, outer = ELITE_ARENA_LOCK_RADIUS;
    ctx.save();
    // Wider double rune wall makes the sealed arena boundary obvious from a distance.
    ctx.globalAlpha = 0.54 * pulse; ctx.strokeStyle = lair.accent; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, outer, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 0.34 * pulse; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, inner, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8 + now / 9000, r1 = outer - 10, r2 = outer + (i % 2 === 0 ? 13 : 5);
      ctx.globalAlpha = i % 2 === 0 ? 0.86 : 0.48; ctx.lineWidth = i % 2 === 0 ? 3 : 1.5;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke();
    }
    ctx.globalAlpha = 0.24 * pulse; ctx.fillStyle = lair.accent; circle(cx, cy, 31);
    ctx.globalAlpha = 0.9; ctx.strokeStyle = lair.accent; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 24 + Math.sin(now / 300 + lair.y) * 2, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - 18); ctx.lineTo(cx + 15, cy); ctx.lineTo(cx, cy + 18); ctx.lineTo(cx - 15, cy); ctx.closePath(); ctx.stroke();
    // A dark, readable arena plaque floats just inside the northern entrance.
    const py = cy - outer - 24;
    ctx.globalAlpha = 0.92; ctx.fillStyle = "rgba(10,16,25,.88)"; ctx.fillRect(cx - 91, py - 14, 182, 28);
    ctx.strokeStyle = lair.accent; ctx.lineWidth = 1.5; ctx.strokeRect(cx - 91, py - 14, 182, 28);
    ctx.fillStyle = "#f4f0e8"; ctx.textAlign = "center"; ctx.font = "800 11px Outfit, system-ui, sans-serif";
    ctx.fillText(lair.arena.toUpperCase(), cx, py - 1);
    ctx.fillStyle = lair.accent; ctx.font = "700 8px Outfit, system-ui, sans-serif";
    ctx.fillText(`${lair.name.toUpperCase()} · SEALED ELITE LAIR`, cx, py + 9);
    ctx.restore();
  }
}

function drawEliteArt(x, y, name, R, fx, fy, now) {
  const len = Math.hypot(fx, fy) || 1, ux = fx / len, uy = fy / len;
  const angle = Math.atan2(uy, ux);
  ctx.save(); ctx.translate(x, y);
  const poly = (points, fill, stroke = "rgba(9,13,20,.9)", width = 2) => {
    ctx.beginPath(); points.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = width; ctx.strokeStyle = stroke; ctx.stroke();
  };
  const glow = (color, radius) => { ctx.globalAlpha = 0.24 + Math.sin(now / 170) * 0.05; ctx.fillStyle = color; circle(0, 0, radius); ctx.globalAlpha = 1; };
  if (name === "Ravager") {
    glow("#ef493f", R + 13);
    ctx.save(); ctx.rotate(angle);
    poly([[-R * .95, -R * .6], [-R * .55, -R * 1.0], [-R * .18, -R * .68], [R * .5, -R * .82], [R, -R * .3], [R * .78, R * .75], [0, R], [-R * .8, R * .62]], "#681d25");
    poly([[-R * .55, -R * .42], [-R * .25, -R * .7], [R * .44, -R * .62], [R * .74, 0], [R * .35, R * .65], [-R * .5, R * .52]], "#a63331", "#35151c", 2);
    poly([[-R * .65, -R * .62], [-R * .95, -R * 1.36], [-R * .22, -R * .88]], "#d15a45");
    poly([[R * .35, -R * .68], [R * .93, -R * 1.25], [R * .72, -R * .45]], "#d15a45");
    ctx.fillStyle = "#ffe29a"; ctx.fillRect(R * .1, -R * .22, 4, 3); ctx.fillRect(R * .1, R * .1, 4, 3);
    ctx.translate(R * .8, R * .2); ctx.rotate(0.12); poly([[-3, -4], [R * .9, -R * .62], [R * 1.22, 0], [R * .9, R * .62], [-3, 4]], "#9da8b4", "#252b35", 3);
    ctx.fillStyle = "#df6d4a"; ctx.fillRect(-5, -7, 7, 14); ctx.restore();
  } else if (name === "Spellguard") {
    glow("#9b61ef", R + 16);
    ctx.strokeStyle = "rgba(205,165,255,.8)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, -R * .95, R * 1.05, 5, -now / 900, 0, Math.PI * 2); ctx.stroke();
    poly([[-R * .9, R * .8], [-R * .7, -R * .45], [0, -R * 1.1], [R * .7, -R * .45], [R * .9, R * .8]], "#39265e", "#170f2b", 2);
    ctx.fillStyle = "#a77be9"; circle(0, -R * .28, R * .52);
    ctx.fillStyle = "#24163f"; ctx.beginPath(); ctx.arc(0, -R * .3, R * .48, Math.PI, 0); ctx.fill();
    ctx.fillStyle = "#f2d5ff"; circle(-R * .17, -R * .23, 2.6); circle(R * .17, -R * .23, 2.6);
    ctx.save(); ctx.rotate(angle); ctx.strokeStyle = "#d8c5ff"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-R * .78, -R * .65); ctx.lineTo(-R * .78, R * 1.45); ctx.stroke();
    ctx.fillStyle = "#e3aaff"; circle(-R * .78, -R * .72, 7); ctx.fillStyle = "#fff"; circle(-R * .78, -R * .72, 2); ctx.restore();
    ctx.strokeStyle = "#e4caff"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(R * 1.08, -R * .9, 5 + Math.sin(now / 200) * 2, 0, Math.PI * 2); ctx.stroke();
  } else if (name === "Veteran") {
    glow("#d6a54f", R + 11);
    ctx.save(); ctx.rotate(angle);
    poly([[-R * .9, -R * .62], [-R * .58, -R], [R * .55, -R], [R * .92, -R * .55], [R * .82, R * .8], [-R * .82, R * .8]], "#59452d", "#241c13", 2);
    poly([[-R * .54, -R * .48], [0, -R * .76], [R * .54, -R * .48], [R * .48, R * .55], [0, R * .8], [-R * .48, R * .55]], "#b18a4e", "#40301d", 2);
    ctx.fillStyle = "#e2c17a"; ctx.fillRect(-R * .45, -R * .28, R * .9, 5);
    poly([[-R * .35, -R * .72], [0, -R * 1.35], [R * .35, -R * .72]], "#e6c476");
    ctx.fillStyle = "#ffe5a1"; circle(-R * .16, 0, 2.4); circle(R * .16, 0, 2.4);
    poly([[R * .55, -R * .35], [R * 1.1, -R * .5], [R * 1.22, R * .36], [R * .55, R * .55]], "#80613a", "#2c2114", 2);
    ctx.fillStyle = "#d7e0e3"; ctx.fillRect(-2, -R * 1.5, 4, R * 2.6); ctx.fillRect(-R * .42, -R * 1.02, R * .84, 4); ctx.restore();
  } else if (name === "Windrunner") {
    glow("#38d8e8", R + 12);
    ctx.save(); ctx.rotate(angle);
    ctx.strokeStyle = "rgba(105,240,245,.85)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-R * .4, 0); ctx.quadraticCurveTo(-R * 1.8, -R * .9, -R * 2.15, -R * .4); ctx.moveTo(-R * .25, R * .15); ctx.quadraticCurveTo(-R * 1.5, R * 1.0, -R * 1.9, R * .8); ctx.stroke();
    poly([[-R * .65, -R * .65], [R * .55, -R * .7], [R * .9, 0], [R * .52, R * .68], [-R * .6, R * .64], [-R, 0]], "#126b7b", "#073943", 2);
    poly([[-R * .32, -R * .47], [R * .38, -R * .42], [R * .54, 0], [R * .3, R * .45], [-R * .38, R * .43]], "#46cbd3", "#0a5963", 2);
    ctx.fillStyle = "#e7ffff"; circle(R * .22, -R * .16, 2.3); circle(R * .22, R * .16, 2.3);
    ctx.fillStyle = "#d8faff"; ctx.fillRect(R * .72, -R * .8, R * .95, 3); ctx.fillRect(R * .72, R * .65, R * .95, 3);
    ctx.strokeStyle = "#d9ffff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(R * 1.6, -R * .8, 5, -1, 1); ctx.arc(R * 1.6, R * .8, 5, -1, 1); ctx.stroke(); ctx.restore();
  } else if (name === "Stonebreaker") {
    glow("#b78356", R + 17);
    poly([[-R * .95, -R * .3], [-R * .82, -R * .82], [-R * .28, -R], [R * .42, -R * .96], [R * .96, -R * .38], [R * 1.04, R * .42], [R * .5, R * .95], [-R * .45, R * .98], [-R, R * .4]], "#52545a", "#20242b", 3);
    poly([[-R * .42, -R * .58], [R * .42, -R * .66], [R * .62, R * .48], [0, R * .86], [-R * .6, R * .42]], "#85817a", "#33353a", 2);
    poly([[-R * 1.05, -R * .55], [-R * 1.45, -R * .38], [-R * 1.55, R * .3], [-R * .9, R * .55]], "#66615b", "#292b31", 2);
    poly([[R * .85, -R * .56], [R * 1.4, -R * .48], [R * 1.52, R * .28], [R * .92, R * .55]], "#68645e", "#292b31", 2);
    ctx.strokeStyle = "#efa94d"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-R * .24, -R * .38); ctx.lineTo(-R * .03, 0); ctx.lineTo(-R * .3, R * .3); ctx.moveTo(R * .2, -R * .3); ctx.lineTo(R * .02, 0); ctx.lineTo(R * .25, R * .35); ctx.stroke();
    ctx.fillStyle = "#ffd47a"; circle(-R * .18, -R * .15, 3.2); circle(R * .18, -R * .15, 3.2);
    ctx.fillStyle = "#30333a"; circle(-R * .18, -R * .15, 1.1); circle(R * .18, -R * .15, 1.1);
  }
  ctx.restore();
}

// the big sign over the shop door: clearly says you can go in
function drawShopSign(now) {
  const cx = SHOP.doorX, top = SHOP.y0 * TILE - 4, bob = Math.sin(now / 350) * 2.5;
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(cx - 78, top - 34 + 4, 156, 40);
  ctx.fillStyle = "#6b4a2b"; ctx.fillRect(cx - 70, top - 4, 4, 10); ctx.fillRect(cx + 66, top - 4, 4, 10);
  ctx.fillStyle = "#f2b84b"; ctx.fillRect(cx - 78, top - 36, 156, 38);
  ctx.lineWidth = 3; ctx.strokeStyle = "#3a2810"; ctx.strokeRect(cx - 78, top - 36, 156, 38);
  ctx.textAlign = "center"; ctx.fillStyle = "#231a05"; ctx.font = "700 20px Outfit, system-ui, sans-serif";
  ctx.fillText("CLAP SHOP", cx, top - 17);
  ctx.font = "700 11px Outfit, system-ui, sans-serif"; ctx.fillText("OPEN · COME IN", cx, top - 4);
  // bouncing arrow pointing down at the door, and an OPEN board by it
  const ay = SHOP.doorTy * TILE - 10 + bob;
  ctx.fillStyle = "#58d46b"; ctx.beginPath(); ctx.moveTo(cx - 11, ay - 14); ctx.lineTo(cx + 11, ay - 14); ctx.lineTo(cx, ay); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = "#143d1a"; ctx.stroke();
}

function drawPowerSign(now) {
  const cx = POWER_HUB.doorX, top = POWER_HUB.y0 * TILE - 4, bob = Math.sin(now / 390) * 2.5;
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(cx - 82, top - 34 + 4, 164, 40);
  ctx.fillStyle = "#174a5b"; ctx.fillRect(cx - 74, top - 4, 4, 10); ctx.fillRect(cx + 70, top - 4, 4, 10);
  ctx.fillStyle = "#5ed7e8"; ctx.fillRect(cx - 82, top - 36, 164, 38);
  ctx.lineWidth = 3; ctx.strokeStyle = "#082d39"; ctx.strokeRect(cx - 82, top - 36, 164, 38);
  ctx.textAlign = "center"; ctx.fillStyle = "#061b23"; ctx.font = "700 20px Outfit, system-ui, sans-serif";
  ctx.fillText("POWER PLAZA", cx, top - 17);
  ctx.font = "700 11px Outfit, system-ui, sans-serif"; ctx.fillText("UPGRADES · ABILITIES", cx, top - 4);
  const ay = POWER_HUB.doorTy * TILE - 10 + bob;
  ctx.fillStyle = "#8ceafa"; ctx.beginPath(); ctx.moveTo(cx - 11, ay - 14); ctx.lineTo(cx + 11, ay - 14); ctx.lineTo(cx, ay); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = "#082d39"; ctx.stroke();
}

function drawTradeSign(now) {
  const cx = TRADE_HUB.doorX, top = TRADE_HUB.y0 * TILE - 4, bob = Math.sin(now / 420) * 2.5;
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(cx - 101, top - 34 + 4, 202, 40);
  ctx.fillStyle = "#86512d"; ctx.fillRect(cx - 93, top - 4, 4, 10); ctx.fillRect(cx + 89, top - 4, 4, 10);
  ctx.fillStyle = "#e6b47f"; ctx.fillRect(cx - 101, top - 36, 202, 38);
  ctx.lineWidth = 3; ctx.strokeStyle = "#57351f"; ctx.strokeRect(cx - 101, top - 36, 202, 38);
  ctx.textAlign = "center"; ctx.fillStyle = "#2d1b10"; ctx.font = "700 17px Outfit, system-ui, sans-serif";
  ctx.fillText("FRIENDS & TRADING", cx, top - 17);
  ctx.font = "700 11px Outfit, system-ui, sans-serif"; ctx.fillText("FRIEND · OFFER · EXCHANGE", cx, top - 4);
  const ay = TRADE_HUB.doorTy * TILE - 10 + bob;
  ctx.fillStyle = "#ffcf8b"; ctx.beginPath(); ctx.moveTo(cx - 11, ay - 14); ctx.lineTo(cx + 11, ay - 14); ctx.lineTo(cx, ay); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = "#57351f"; ctx.stroke();
}

function drawEldritchCaveEntrance(now) {
  const x = TOKEN_CAVE.doorX, y = TOKEN_CAVE.doorY + 2;
  const pulse = 0.65 + Math.sin(now / 430) * 0.12;
  ctx.save();
  // Purple light spills out from the dark opening, with a heavy stone arch
  // embedded in the cliff at the old Keeper location.
  const glow = ctx.createRadialGradient(x, y - 24, 8, x, y - 24, 112);
  glow.addColorStop(0, `rgba(150,91,214,${0.28 * pulse})`);
  glow.addColorStop(1, "rgba(73,48,105,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.ellipse(x, y - 18, 112, 84, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#0b0b12";
  ctx.beginPath(); ctx.moveTo(x - 76, y + 3); ctx.lineTo(x - 64, y - 54);
  ctx.quadraticCurveTo(x, y - 126, x + 64, y - 54); ctx.lineTo(x + 76, y + 3); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#777681"; ctx.lineWidth = 13; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(x - 82, y + 5); ctx.lineTo(x - 70, y - 53);
  ctx.quadraticCurveTo(x, y - 139, x + 70, y - 53); ctx.lineTo(x + 82, y + 5); ctx.stroke();
  ctx.strokeStyle = "#292b36"; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(x - 68, y + 3); ctx.lineTo(x - 58, y - 48);
  ctx.quadraticCurveTo(x, y - 114, x + 58, y - 48); ctx.lineTo(x + 68, y + 3); ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.fillStyle = side < 0 ? "#9a75c7" : "#7bc8b2";
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 15;
    ctx.beginPath(); ctx.moveTo(x + side * 87, y - 12); ctx.lineTo(x + side * 101, y - 42); ctx.lineTo(x + side * 94, y + 1); ctx.closePath(); ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.textAlign = "center"; ctx.font = "bold 17px Outfit,system-ui";
  ctx.fillStyle = "#e5d4ff"; ctx.shadowColor = "#7b4da5"; ctx.shadowBlur = 10;
  ctx.fillText("ELDRITCH CAVERNS", x, y - 151);
  ctx.shadowBlur = 0; ctx.font = "bold 10px Outfit,system-ui"; ctx.fillStyle = "#efe3ff";
  ctx.fillText("A WORLD BENEATH THE SURFACE", x, y - 135);
  ctx.restore();
}

// A small gold crown floating above the current King.
function drawCrownMark(x, y, now) {
  const bob = Math.sin((now || 0) / 380) * 2.5;
  ctx.save(); ctx.translate(x, y + bob);
  ctx.fillStyle = "rgba(242,184,75,.25)"; circle(0, 2, 15);
  ctx.fillStyle = "#f2b84b"; ctx.strokeStyle = "#fff3c4"; ctx.lineWidth = 1.5; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(-11, 7); ctx.lineTo(-9, -7); ctx.lineTo(-4, -1); ctx.lineTo(0, -9); ctx.lineTo(4, -1); ctx.lineTo(9, -7); ctx.lineTo(11, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#ff6b6b"; circle(-9, -7, 1.8); circle(9, -7, 1.8); ctx.fillStyle = "#6bd6ff"; circle(0, -9, 2);
  ctx.restore();
}

// v50 cinematics. The server freezes everyone watching for the same window and nobody watching can be hurt;
// skipping ends our part of it (and our protection). Several in a row play one after another.
let cinemaRun = null;
const cinemaQueue = [], cinemaAfter = [];
function cinemaBusy() { return !!cinemaRun || cinemaQueue.length > 0; }
// What's New / the tour / the tutorial wait until the release film and the map reveal after it are over.
function afterIntroFilm(fn) { const go = () => { if (cinemaBusy() || sea.isRevealing?.()) setTimeout(go, 400); else fn(); }; setTimeout(go, 300); }
function afterCinema(fn) { if (cinemaBusy()) cinemaAfter.push(fn); else fn(); }
function queueCinema(m) {
  const looks = [m.king, m.killer, m.who, ...(Array.isArray(m.team) ? m.team : [])].filter(Boolean).map((x) => x.look?.s || "");
  if (looks.some((id) => /^creator_|^og_/.test(id))) shop.ensurePictures();
  const ms = Math.max(1000, Math.min(60000, Number(m.ms) || 10000)) + (m.kind === "release" ? RELEASE_REVEAL_MS : 0);
  crownWatchUntil = Math.max(crownWatchUntil, performance.now() + ms); wantAtk = 0; keys.clear();
  cinemaQueue.push(m);
  if (!cinemaRun) nextCinema();
}
function nextCinema() {
  const m = cinemaQueue.shift();
  if (!m) { cinemaRun = null; for (const fn of cinemaAfter.splice(0)) { try { fn(); } catch {} } return; }
  cinemaRun = startCinema({
    spec: m, speed: Number(window.__cineSpeed) || 1,
    onSkip: () => { send({ t: "crownSkip" }); crownWatchUntil = 0; cinemaQueue.length = 0; }, // skipping gives up the protection for the rest too
    onDone: () => { cinemaRun = null; keys.clear(); nextCinema(); },
  });
}

// Admin test of a cinematic: this screen only, no server involvement (nobody is frozen or protected).
// Stars you; the other parts are filled from players near you, or stand-ins if you're alone.
let previewRun = null;
function previewCinema(kind) {
  if (previewRun || cinemaBusy()) return;
  const meActor = { name: myName(), hue: 205, look: shop.myLook() };
  const others = [...remote.values()].filter((e) => !e.enemy && e.name).slice(0, 7).map((e) => ({ name: e.name, hue: e.hue, look: e.look }));
  const fill = ["Kai", "Mira", "Jax", "Noor"].map((name, i) => ({ name, hue: 40 + i * 70, look: { s: "default", a: {} } }));
  const crew = [meActor, ...(others.length ? others : fill)];
  const kings = others[0] || fill[0];
  const spec = { kind, team: crew, more: 0, king: kings, killer: meActor, who: meActor, prev: kind === "dictator" || kind === "swordOfDeath" ? kings.name : null };
  if (/^creator_|^og_/.test(meActor.look?.s || "")) shop.ensurePictures();
  previewRun = startCinema({ spec, speed: Number(window.__cineSpeed) || 1, onSkip: () => {}, onDone: () => { previewRun = null; } });
  if (!previewRun.skippable) { const lock = document.querySelector("#cinema .cineLock"); if (lock) { lock.outerHTML = `<button type="button" class="cineSkip">Stop test</button>`; document.querySelector("#cinema .cineSkip")?.addEventListener("click", () => previewRun?.stop()); } }
}

// Admin test of a one-time ability's visuals: drawn here only, around you, against a stand-in target. Nothing is sent.
function previewAbility(id) {
  if (clockOffset === null) return;
  const st = performance.now() + clockOffset, dummy = { name: "Test target", hue: 200, look: { s: "default", a: {} } };
  audio.sfx({ domainExpansion: "domain", medusasSword: "petrify", powerOfElites: "elites", fullCounter: "soul", theOne: "theOne" }[id], { gap: 0 });
  if (id === "domainExpansion") effects.push({ k: 30, id: me.id, caster: me.id, t0: st, x: me.x, y: me.y, radius: 520, duration: 3000, preview: true });
  else if (id === "medusasSword") effects.push({ k: 35, id: -1, caster: me.id, t0: st, x: me.x + 70, y: me.y, dummy });
  else if (id === "powerOfElites") effects.push({ k: 31, id: me.id, caster: me.id, t0: st, x: me.x, y: me.y, duration: 8000 });
  else if (id === "fullCounter") { effects.push({ k: 32, id: -1, caster: me.id, t0: st, x: me.x + 80, y: me.y, dummy }); effects.push({ k: 37, id: -1, caster: me.id, t0: st, x: me.x + 80, y: me.y }); }
  else if (id === "theOne") { effects.push({ k: 34, id: me.id, caster: me.id, t0: st, x: me.x, y: me.y, duration: 1000 }); shakeUntil = performance.now() + 1000; }
}

// The Crown ceremony. The server freezes everyone for the same window; Skip (or Esc) ends our part of it.
function showCrownCeremony(m) {
  const el = $("crownCeremony"); if (!el) return;
  const ms = Math.max(1000, Math.min(30000, Number(m.ms) || 10000));
  $("ccKing").textContent = m.king?.name || "The King";
  $("ccKiller").textContent = m.killer?.name || "a challenger";
  $("ccKiller2").textContent = m.killer?.name || "A challenger";
  el.style.setProperty("--cc-ms", ms + "ms");
  // restart the CSS animations if one was already showing
  el.hidden = true; void el.offsetWidth; el.hidden = false;
  crownWatchUntil = performance.now() + ms;
  wantAtk = 0;
  const end = () => {
    clearTimeout(crownTimer); el.hidden = true; crownWatchUntil = 0;
    $("ccSkip").removeEventListener("click", skip); document.removeEventListener("keydown", onKey);
  };
  const skip = () => { send({ t: "crownSkip" }); end(); };
  const onKey = (e) => { if (e.key === "Escape") skip(); };
  clearTimeout(crownTimer); crownTimer = setTimeout(end, ms);
  $("ccSkip").addEventListener("click", skip); document.addEventListener("keydown", onKey);
}

function drawPlayer(x, y, name, hue, hp, maxHp, isMe, fx, fy, flash, look, now, kind = "player", spawnProtected = false, phase = 1) {
  const eliteAlly = kind === "minion" && / Ally$/.test(name);
  const eliteBaseName = eliteAlly ? name.replace(/ Ally$/, "") : name;
  const eliteScale = kind === "elite" || eliteAlly ? ({ Ravager: 1.48, Spellguard: 1.48, Veteran: 1.50, Windrunner: 1.38, Stonebreaker: 1.90 }[eliteBaseName] || 1.4) : 1;
  const R = kind === "theOne" ? RADIUS * 2 : kind === "megaBoss" ? RADIUS * 3.2 : kind === "caveBoss" && caveRevamped() ? RADIUS * 2.3 : kind === "cave" && caveRevamped() ? RADIUS * caveUi.caveScale(name) : kind === "boss" ? RADIUS * 1.9 : kind === "elite" || eliteAlly ? RADIUS * eliteScale : kind === "apostle" ? RADIUS * 1.28 : kind === "bobKid" ? RADIUS * 0.8 : RADIUS;
  if (kind === "theOne") { ctx.save(); ctx.globalAlpha=.34+Math.sin((now||0)/100)*.1; ctx.fillStyle="#ffe98a"; circle(x,y,R*2.15); ctx.globalAlpha=.95; ctx.strokeStyle="#fff7c2"; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(x,y,R*1.65,0,Math.PI*2); ctx.stroke(); ctx.restore(); }
  else if(kind === "tokenShopkeeper"){ctx.save();ctx.globalAlpha=.28+Math.sin((now||0)/260)*.08;ctx.fillStyle="#8de0a5";circle(x,y,R+13);ctx.globalAlpha=.9;ctx.strokeStyle="#d8ffe0";ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,R+11,0,Math.PI*2);ctx.stroke();ctx.restore();}
  if (spawnProtected && kind === "player") {
    ctx.save(); ctx.strokeStyle = "rgba(100,205,255,.95)"; ctx.fillStyle = "rgba(80,175,255,.10)";
    ctx.lineWidth = 2.5; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.arc(x, y, R + 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  if (kind === "boss" || kind === "megaBoss") {
    ctx.save(); ctx.globalAlpha = 0.28 + Math.sin((now || 0) / 180) * 0.06;
    ctx.fillStyle = kind === "megaBoss" ? "#ffc34d" : "#ff4c68"; circle(x, y, R + 13);
    if (kind === "megaBoss") { ctx.globalAlpha = 0.88; ctx.strokeStyle = "#fff0a5"; ctx.lineWidth = 4; ctx.setLineDash([12, 7]); ctx.beginPath(); ctx.arc(x, y, R + 25 + Math.sin((now || 0) / 130) * 4, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = "#fff1b8"; for (let i=0;i<5;i++){ const a=(now||0)/900+i*Math.PI*2/5; circle(x+Math.cos(a)*(R+17),y+Math.sin(a)*(R+17),5); } }
    ctx.restore();
  } else if (kind === "apostle") {
    ctx.save(); ctx.globalAlpha = 0.32 + Math.sin((now || 0) / 210) * 0.08; ctx.fillStyle = `hsl(${hue} 88% 65%)`; circle(x, y, R + 9); ctx.globalAlpha = 0.9; ctx.strokeStyle = `hsl(${hue} 95% 82%)`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, R + 11, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  } else if (kind === "elite") {
    ctx.save(); ctx.globalAlpha = phase >= 2 ? 0.38 : 0.24; ctx.fillStyle = `hsl(${hue} 90% 68%)`; circle(x, y, R + (phase >= 2 ? 17 : 8));
    if (phase >= 2) { ctx.globalAlpha = 0.8; ctx.strokeStyle = `hsl(${hue} 100% 82%)`; ctx.lineWidth = 3; ctx.setLineDash([7, 4]); ctx.beginPath(); ctx.arc(x, y, R + 13 + Math.sin((now || 0) / 100) * 2, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }
  if ((kind === "cave" || kind === "caveBoss") && caveRevamped()) caveUi.drawCaveAura(ctx, x, y, name, R, hue, now || 0, phase);
  ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.fillRect(x - R, y + R - 2, 2 * R, 6);
  if (kind === "elite" || eliteAlly) drawEliteArt(x, y, eliteBaseName, R, fx, fy, now || 0);
  else if (kind === "minion" && !String(name).startsWith("Echo of ")) {
    ctx.save(); ctx.translate(x, y);
    const pulse = 1 + Math.sin((now || 0) / 115) * 0.06;
    ctx.globalAlpha = 0.25; ctx.fillStyle = `hsl(${hue} 95% 70%)`; circle(0, 0, R * 1.65 * pulse); ctx.globalAlpha = 1;
    if (name === "Storm Wisp") {
      ctx.rotate((now || 0) / 260); ctx.fillStyle = "#4bcfe0"; ctx.strokeStyle = "#d5ffff"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, R * 0.78, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#a9faff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, R * 1.35, R * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#f4ffff"; circle(-R * 0.22, -R * 0.08, 3); circle(R * 0.22, -R * 0.08, 3);
    } else {
      ctx.rotate(Math.PI / 4 + (now || 0) / 900); ctx.fillStyle = "#415b91"; ctx.strokeStyle = "#c9d7ff"; ctx.lineWidth = 3;
      ctx.fillRect(-R * 0.72, -R * 0.72, R * 1.44, R * 1.44); ctx.strokeRect(-R * 0.72, -R * 0.72, R * 1.44, R * 1.44);
      ctx.fillStyle = "#f5eaff"; circle(0, 0, 3.5);
    }
    ctx.restore();
  } else {
    drawLook(ctx, look, x - R, y - R, 2 * R, `hsl(${hue} 70% 55%)`, now || 0);
    if (kind === "minion") { ctx.fillStyle = "rgba(57,217,138,.32)"; ctx.fillRect(x - R, y - R, 2 * R, 2 * R); } // v50: an Echo made by You
  }
  if (flash > 0) { ctx.fillStyle = `rgba(255,40,40,${0.75 * flash})`; ctx.fillRect(x - R, y - R, 2 * R, 2 * R); }
  ctx.lineWidth = isMe ? 2.5 : 1.5;
  ctx.lineJoin = "miter";
  ctx.strokeStyle = isMe ? "#ffffff" : "rgba(0,0,0,.55)";
  ctx.strokeRect(x - R, y - R, 2 * R, 2 * R);
  // eyes sit on the side you are facing, so you can see where E and Q will go
  const fl = Math.hypot(fx, fy) || 1, ux = fx / fl, uy = fy / fl;
  ctx.fillStyle = "#14202a";
  for (const side of [-1, 1]) {
    ctx.fillRect(x + ux * 5 - uy * 4.5 * side - 1.8, y + uy * 5 + ux * 4.5 * side - 1.8, 3.6, 3.6);
  }
  if ((kind === "cave" || kind === "caveBoss") && caveRevamped()) caveUi.drawCaveCreature(ctx, x, y, name, R, hue, now || 0, phase, ux, uy); // v50: each cave enemy looks like what it is

  // Bob and Bob's Kid are friendly NPCs: no health bar, just a clear name plate above their heads
  if (kind === "bob" || kind === "bobKid") {
    drawBobNamePlate(ctx, kind === "bobKid" ? "Bob\u2019s Kid" : "Bob", x, y - R - 12, kind === "bobKid" ? "#8fd0ee" : "#f0c58b", now || 0, kind === "bobKid" ? 14 : 13);
    return;
  }

  // health bar above the head
  const bw = kind === "megaBoss" ? 120 : kind === "boss" || kind === "caveBoss" ? 88 : kind === "elite" ? 68 : kind === "apostle" ? 52 : 40, bh = kind === "boss" || kind === "megaBoss" || kind === "elite" ? 10 : 8, bx = x - bw / 2, by = y - R - (kind === "boss" || kind === "megaBoss" ? 30 : kind === "elite" ? 24 : 18);
  hp = Math.max(0, Math.min(hp, maxHp)); // never show more than the maximum, e.g. 33/20
  const ratio = Math.max(0, Math.min(1, hp / maxHp));
  ctx.fillStyle = "rgba(0,0,0,.7)"; ctx.fillRect(bx - 1.5, by - 1.5, bw + 3, bh + 3);
  ctx.fillStyle = ratio > 0.5 ? "#3ecf4a" : ratio > 0.25 ? "#f2c230" : "#e5483d";
  ctx.fillRect(bx, by, bw * ratio, bh);
  ctx.textAlign = "center";
  ctx.font = kind === "boss" || kind === "megaBoss" || kind === "elite" ? "bold 10px Outfit, system-ui, sans-serif" : "bold 8px Outfit, system-ui, sans-serif";
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "rgba(0,0,0,.8)"; ctx.lineWidth = 2;
  ctx.strokeText(`${hp}/${maxHp}`, x, by + bh - 1);
  ctx.fillText(`${hp}/${maxHp}`, x, by + bh - 1);

  // name
  ctx.font = kind === "boss" || kind === "megaBoss" ? "900 16px Outfit, system-ui, sans-serif" : kind === "elite" || kind === "apostle" ? "900 13px Outfit, system-ui, sans-serif" : "600 12px Outfit, system-ui, sans-serif";
  ctx.lineWidth = 3;
  ctx.strokeText(name, x, by - 5);
  ctx.fillStyle = nameCol; // enemies have red names
  ctx.fillText(name, x, by - 5);
}

// ---- sword in a square hand ----------------------------------------------------
const SWORD_LEN = 46;
// A square hand sits `hand` pixels from (cx, cy) in direction `a` and holds a sword that
// points the same way. With `arm` a thin arm joins the hand to the body (used when it reaches out).
function drawSword(cx, cy, a, hand, length, arm) {
  const c = Math.cos(a), s = Math.sin(a);
  const hx = cx + c * hand, hy = cy + s * hand;
  if (arm) {
    ctx.lineCap = "butt"; ctx.lineWidth = 4; ctx.strokeStyle = "rgba(60,40,25,.75)";
    ctx.beginPath(); ctx.moveTo(cx + c * RADIUS, cy + s * RADIUS); ctx.lineTo(hx, hy); ctx.stroke();
  }
  ctx.save();
  ctx.translate(hx, hy); ctx.rotate(a);
  // blade (grip is inside the hand), crossguard, then the hand on top
  const bl = Math.max(8, length - 6);
  ctx.fillStyle = "#e9eef2"; ctx.fillRect(4, -2.2, bl, 4.4);
  ctx.fillStyle = "#9fb0bc"; ctx.fillRect(4, -0.6, bl, 1.2);
  ctx.fillStyle = "#e9eef2"; ctx.beginPath(); ctx.moveTo(4 + bl, -2.2); ctx.lineTo(4 + bl + 5, 0); ctx.lineTo(4 + bl, 2.2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#8a6a3b"; ctx.fillRect(2, -6, 3.5, 12);
  ctx.fillStyle = "#f1c9a0"; ctx.fillRect(-5, -5, 10, 10);
  ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.lineJoin = "miter"; ctx.strokeRect(-5, -5, 10, 10);
  ctx.restore();
}

// ---- combat effects ---------------------------------------------------------
// ---- v50: one-time ability visuals ----------------------------------------------------------------
// Domain Expansion opens a void full of stars, the five elites arrive in pillars of light, Full Counter cuts and
// pulls the soul across to the caster, Medusa's Sword turns the target to stone, The One sends out a gold wave.
// Smooth fades only (no flashing). Test versions (admin) carry `preview` and a `dummy` target.
const TOKEN_STARS = Array.from({ length: 170 }, (_, i) => ({ r: Math.sqrt(((i * 7919) % 1000) / 1000), a: (i * 2.39996) % (Math.PI * 2), s: 0.8 + ((i * 37) % 10) / 6, tw: (i * 1.7) % 6.28 }));
const ELITE_HUES = [8, 270, 38, 188, 25];
const easeOutCubic = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
// The stand-in target for admin tests: a plain cube (not a real player, so no name or level label).
function dummyCube(x, y, hue, a = 1) { const sz = RADIUS * 2 + 4; ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = `hsl(${hue} 60% 55%)`; ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz); ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.lineWidth = 2; ctx.strokeRect(x - sz / 2, y - sz / 2, sz, sz); ctx.fillStyle = "#14202a"; ctx.fillRect(x - 6, y - 4, 4, 5); ctx.fillRect(x + 2, y - 4, 4, 5); ctx.restore(); }
function drawDomain(f, age, life) {
  const R = f.radius || 520, open = Math.min(1, age / 380), close = Math.max(0, (age - life + 280) / 280);
  const r = R * (0.12 + 0.88 * easeOutCubic(open)) * (1 - 0.9 * close * close), TAU2 = Math.PI * 2;
  if (r < 2) return;
  ctx.save();
  ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, TAU2); ctx.clip();
  const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r); g.addColorStop(0, "#0d1748"); g.addColorStop(0.55, "#050a26"); g.addColorStop(1, "#01020a");
  ctx.globalAlpha = 0.93; ctx.fillStyle = g; ctx.fillRect(f.x - r, f.y - r, r * 2, r * 2);
  ctx.fillStyle = "#eaf1ff";
  for (const s of TOKEN_STARS) { const d = s.r * r, a = s.a + age * 0.00022 * (1.7 - s.r); ctx.globalAlpha = 0.45 + 0.4 * Math.sin(age * 0.003 + s.tw); ctx.fillRect(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, s.s, s.s); }
  ctx.globalCompositeOperation = "lighter"; ctx.lineWidth = 1.5;
  for (let i = 0; i < 30; i++) { const a = i * 0.2094 + age * 0.0004, k = (age * 0.0007 + i * 0.137) % 1, d0 = r * (1 - k), d1 = Math.max(0, d0 - r * 0.16); ctx.globalAlpha = 0.55 * (1 - k); ctx.strokeStyle = "#9cc0ff"; ctx.beginPath(); ctx.moveTo(f.x + Math.cos(a) * d0, f.y + Math.sin(a) * d0); ctx.lineTo(f.x + Math.cos(a) * d1, f.y + Math.sin(a) * d1); ctx.stroke(); }
  ctx.globalAlpha = 1;
  const cg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 90); cg.addColorStop(0, "rgba(235,242,255,.9)"); cg.addColorStop(0.3, "rgba(120,160,255,.35)"); cg.addColorStop(1, "rgba(60,80,200,0)");
  ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(f.x, f.y, 90, 0, TAU2); ctx.fill();
  ctx.strokeStyle = "rgba(220,235,255,.75)"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(f.x, f.y, 52, 15, age * 0.0012, 0, TAU2); ctx.stroke();
  ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = "rgba(150,195,255,.3)"; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, TAU2); ctx.stroke(); ctx.strokeStyle = "rgba(240,248,255,.95)"; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
}
// The hand sign: index and middle finger crossed, the other fingers curled. Drawn as a cube-style hand.
function handSign(cx, cy, s, a) {
  ctx.save(); ctx.globalAlpha = a; ctx.translate(cx, cy);
  const g = ctx.createRadialGradient(0, -s * 0.2, 0, 0, -s * 0.2, s * 0.9); g.addColorStop(0, "rgba(140,180,255,.45)"); g.addColorStop(1, "rgba(140,180,255,0)"); ctx.fillStyle = g; ctx.fillRect(-s, -s * 1.1, s * 2, s * 2);
  const part = (x, y, w, h, rot = 0) => { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = "#f1c9a0"; ctx.fillRect(-w / 2, -h, w, h); ctx.lineWidth = Math.max(2, s * 0.018); ctx.strokeStyle = "#3a2618"; ctx.strokeRect(-w / 2, -h, w, h); ctx.fillStyle = "rgba(0,0,0,.08)"; ctx.fillRect(-w / 2, -h, w * 0.3, h); ctx.restore(); };
  part(0, s * 0.42, s * 0.5, s * 0.46);                        // palm
  part(s * 0.17, -s * 0.02, s * 0.15, s * 0.14);               // ring finger, curled
  part(s * 0.3, s * 0.03, s * 0.13, s * 0.12);                 // little finger, curled
  part(-s * 0.3, s * 0.3, s * 0.13, s * 0.3, -0.5);            // thumb
  part(-s * 0.09, -s * 0.02, s * 0.14, s * 0.52, 0.26);        // middle finger: starts left, leans right
  part(s * 0.06, -s * 0.02, s * 0.14, s * 0.5, -0.26);         // index finger: starts right, leans left, crossing in front
  ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = "rgba(160,200,255,.55)"; ctx.lineWidth = 3; ctx.strokeRect(-s * 0.25, -s * 0.04, s * 0.5, s * 0.46);
  ctx.restore();
}
// Screen-space part of the domain: the hand sign, the name, and a countdown for anyone caught inside.
function drawDomainOverlay(st, cssW, cssH, dpr) {
  for (const f of effects) {
    if (f.k !== 30) continue;
    const life = f.duration || 3000, age = st - f.t0; if (age < 0 || age > life) continue;
    const caster = f.id === me.id, inside = Math.hypot(me.x - f.x, me.y - f.y) <= (f.radius || 520);
    if (!caster && !inside && !f.preview) continue;
    ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const victim = (!caster && inside) || f.preview;
    if (victim) { const v = ctx.createRadialGradient(cssW / 2, cssH / 2, cssH * 0.35, cssW / 2, cssH / 2, cssH * 0.9); v.addColorStop(0, "rgba(2,4,20,0)"); v.addColorStop(1, "rgba(2,4,20,.55)"); ctx.fillStyle = v; ctx.fillRect(0, 0, cssW, cssH); }
    const ha = Math.min(1, age / 220) * (1 - Math.max(0, Math.min(1, (age - 1100) / 400)));
    if (ha > 0) handSign(cssW / 2, cssH * 0.47, Math.min(cssW, cssH) * 0.34 * (0.85 + 0.15 * Math.min(1, age / 300)), ha);
    const ta = Math.min(1, age / 400) * (1 - Math.max(0, Math.min(1, (age - 1400) / 400)));
    if (ta > 0) {
      ctx.globalAlpha = ta; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = "900 40px Outfit, system-ui, sans-serif";
      if ("letterSpacing" in ctx) ctx.letterSpacing = "8px";
      ctx.lineWidth = 6; ctx.strokeStyle = "rgba(2,4,20,.85)"; ctx.strokeText("DOMAIN EXPANSION", cssW / 2, cssH * 0.22);
      ctx.fillStyle = "#eaf1ff"; ctx.fillText("DOMAIN EXPANSION", cssW / 2, cssH * 0.22);
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    }
    if (victim) {
      const left = Math.max(1, Math.ceil((life - age) / 1000)), k = (age % 1000) / 1000, sc = 1.25 - 0.25 * easeOutCubic(k * 3);
      ctx.globalAlpha = 1; ctx.save(); ctx.translate(cssW / 2, cssH * 0.68); ctx.scale(sc, sc);
      ctx.font = "900 92px Outfit, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.lineWidth = 8; ctx.strokeStyle = "rgba(2,4,20,.85)"; ctx.strokeText(String(left), 0, 0); ctx.fillStyle = "#cfe0ff"; ctx.fillText(String(left), 0, 0); ctx.restore();
      ctx.font = "700 18px Outfit, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.lineWidth = 4; ctx.strokeStyle = "rgba(2,4,20,.85)";
      ctx.strokeText("Get out of the circle", cssW / 2, cssH * 0.68 + 66); ctx.fillStyle = "#eaf1ff"; ctx.fillText("Get out of the circle", cssW / 2, cssH * 0.68 + 66);
    }
    ctx.restore();
  }
}
function drawEliteCall(f, age, life, where) {
  const [cx, cy] = where(f.id, f.x, f.y), TAU2 = Math.PI * 2;
  ctx.save();
  if (age < 1800) ELITE_HUES.forEach((hue, i) => {
    const a = (i / 5) * TAU2, px = f.x + Math.cos(a) * 95, py = f.y + Math.sin(a) * 95, t0 = i * 110, k = Math.max(0, Math.min(1, (age - t0) / 500)), out = Math.max(0, Math.min(1, (age - t0 - 900) / 700)), h = 230 * easeOutCubic(k);
    if (k <= 0) return;
    ctx.globalAlpha = 1 - out; ctx.globalCompositeOperation = "lighter";
    const g = ctx.createLinearGradient(px, py, px, py - h); g.addColorStop(0, `hsla(${hue},90%,65%,.85)`); g.addColorStop(1, `hsla(${hue},90%,65%,0)`);
    ctx.fillStyle = g; ctx.fillRect(px - 17, py - h, 34, h);
    ctx.strokeStyle = `hsla(${hue},90%,75%,.9)`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(px, py, 24 + 30 * k, 9 + 10 * k, 0, 0, TAU2); ctx.stroke();
  });
  const fade = Math.min(1, age / 400) * Math.min(1, (life - age) / 2000);
  ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 0.45 * fade; ctx.translate(cx, cy); ctx.rotate(age * 0.0012);
  ctx.setLineDash([10, 8]); ctx.strokeStyle = "#f0e6ff"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, 58, 0, TAU2); ctx.stroke(); ctx.setLineDash([]);
  ELITE_HUES.forEach((hue, i) => { const a = (i / 5) * TAU2; ctx.fillStyle = `hsl(${hue},90%,62%)`; ctx.beginPath(); ctx.arc(Math.cos(a) * 58, Math.sin(a) * 58, 5, 0, TAU2); ctx.fill(); });
  ctx.restore();
}
function drawSoulTake(f, age, where, st) {
  const victim = f.dummy || (f.id === me.id ? { name: myName(), hue: 205, look: shop.myLook() } : remote.get(f.id));
  const [cx, cy] = where(f.caster, f.x - 40, f.y), TAU2 = Math.PI * 2;
  ctx.save();
  // the cut: an X across them, and a ring snapping shut
  const cut = Math.min(1, age / 220), cutFade = 1 - Math.max(0, Math.min(1, (age - 300) / 500));
  if (cutFade > 0) { ctx.globalAlpha = cutFade; ctx.strokeStyle = "#e6f6ff"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(f.x - 30, f.y - 30); ctx.lineTo(f.x - 30 + 60 * cut, f.y - 30 + 60 * cut); ctx.moveTo(f.x + 30, f.y - 30); ctx.lineTo(f.x + 30 - 60 * Math.max(0, cut * 1.3 - 0.3), f.y - 30 + 60 * Math.max(0, cut * 1.3 - 0.3)); ctx.stroke();
    const rr = 70 * (1 - easeOutCubic(age / 350)); if (rr > 2) { ctx.strokeStyle = "rgba(120,190,255,.8)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(f.x, f.y, rr, 0, TAU2); ctx.stroke(); } }
  // the soul comes out, then gets pulled across to whoever did it, on a chain
  const up = easeOutCubic((age - 200) / 700), pull = Math.max(0, Math.min(1, (age - 1000) / 1000)), gone = Math.max(0, Math.min(1, (age - 2000) / 600));
  const sx = f.x + (cx - f.x) * pull * pull, sy = f.y - 34 * Math.max(0, up) + (cy - 20 - (f.y - 34)) * pull * pull;
  if (age > 200 && gone < 1) {
    ctx.globalAlpha = 0.85 * (1 - gone); ctx.strokeStyle = "#9fd8ff"; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(cx, cy - 10); ctx.quadraticCurveTo((cx + sx) / 2, Math.min(cy, sy) - 40, sx, sy); ctx.stroke(); ctx.setLineDash([]);
    if (f.dummy) dummyCube(sx, sy, f.dummy.hue, 0.45 * (1 - gone));
    else if (victim) { ctx.globalAlpha = 0.45 * (1 - gone); drawPlayer(sx, sy, victim.name || "Soul", victim.hue || 200, 10, 10, false, 0, 1, 0, victim.look, st, "player"); }
    ctx.globalAlpha = 0.4 * (1 - gone); ctx.fillStyle = "rgba(120,200,255,.5)"; ctx.beginPath(); ctx.ellipse(sx, sy, 16, 22, 0, 0, TAU2); ctx.fill();
  }
  if (gone > 0) { ctx.globalAlpha = 1 - gone; ctx.strokeStyle = "#cfeeff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, 20 + 50 * gone, 0, TAU2); ctx.stroke(); }
  const ta = Math.min(1, age / 300) * (1 - Math.max(0, (age - 1800) / 600));
  ctx.globalAlpha = Math.max(0, ta); ctx.fillStyle = "#d9f7ff"; ctx.font = "bold 13px Outfit, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.strokeText("SOUL EXTRACTED", f.x, f.y - 70); ctx.fillText("SOUL EXTRACTED", f.x, f.y - 70);
  ctx.restore();
}
function drawOneWave(f, age, life) {
  const t = age / life, TAU2 = Math.PI * 2, r = 24 + 420 * easeOutCubic(t);
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 1 - t; ctx.strokeStyle = "#fff0a6"; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, TAU2); ctx.stroke();
  ctx.globalAlpha = (1 - t) * 0.6; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.7, 0, TAU2); ctx.stroke();
  for (let i = 0; i < 12; i++) { const a = i * TAU2 / 12 + 0.2; ctx.globalAlpha = (1 - t) * 0.5; ctx.strokeStyle = "#ffd04a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(f.x + Math.cos(a) * r * 0.3, f.y + Math.sin(a) * r * 0.3); ctx.lineTo(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r); ctx.stroke(); }
  ctx.restore();
}
function drawStone(f, age, where, st) {
  const life = 5000, [x, y] = f.dummy ? [f.x, f.y] : where(f.id, f.x, f.y), sz = RADIUS * 2 + 10, crumble = Math.max(0, Math.min(1, (age - life + 600) / 600)), TAU2 = Math.PI * 2;
  if (f.dummy) dummyCube(x, y, f.dummy.hue);
  ctx.save();
  if (crumble <= 0) {
    const set = Math.min(1, age / 300);
    ctx.globalAlpha = 0.9 * set; ctx.fillStyle = "#9aa3a0"; ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
    ctx.globalAlpha = set; ctx.strokeStyle = "#5c6461"; ctx.lineWidth = 2; ctx.strokeRect(x - sz / 2, y - sz / 2, sz, sz);
    ctx.beginPath(); ctx.moveTo(x - 6, y - sz / 2); ctx.lineTo(x - 2, y - 4); ctx.lineTo(x - 9, y + 5); ctx.moveTo(x - 2, y - 4); ctx.lineTo(x + 8, y + 2); ctx.lineTo(x + 6, y + sz / 2); ctx.stroke();
  } else for (let i = 0; i < 9; i++) { const gx = (i % 3) - 1, gy = Math.floor(i / 3) - 1, p = sz / 3; ctx.globalAlpha = 1 - crumble; ctx.fillStyle = "#9aa3a0"; ctx.fillRect(x + gx * p - p / 2 + gx * 14 * crumble, y + gy * p - p / 2 + 30 * crumble * crumble, p - 1, p - 1); }
  const left = 1 - age / life; ctx.globalAlpha = 0.8 * (1 - crumble); ctx.strokeStyle = "#e5fff6"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, sz * 0.85, -Math.PI / 2, -Math.PI / 2 + TAU2 * left); ctx.stroke();
  ctx.globalAlpha = Math.min(1, age / 300) * (1 - crumble); ctx.fillStyle = "#e5fff6"; ctx.font = "bold 12px Outfit, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.strokeText("PETRIFIED", x, y - sz - 8); ctx.fillText("PETRIFIED", x, y - sz - 8);
  ctx.restore();
}
function drawCounterCut(f, age) {
  const t = Math.min(1, age / 480), k = Math.min(1, age / 140);
  ctx.save(); ctx.globalAlpha = 1 - t; ctx.strokeStyle = "#cfeeff"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(f.x - 34, f.y + 28); ctx.lineTo(f.x - 34 + 68 * k, f.y + 28 - 56 * k); ctx.moveTo(f.x - 34, f.y - 28); ctx.lineTo(f.x - 34 + 68 * k, f.y - 28 + 56 * k); ctx.stroke();
  ctx.fillStyle = "#e6f6ff"; for (let i = 0; i < 8; i++) { const a = i * 0.785, d = 10 + 40 * t; ctx.fillRect(f.x + Math.cos(a) * d - 1.5, f.y + Math.sin(a) * d - 1.5, 3, 3); }
  ctx.restore();
}

function drawEffects(st, rt, rx, ry) {
  // `st` = server time now (my own events are shown at once), `rt` = server time as other
  // players are drawn (a little in the past, so their events line up with their bodies)
  const where = (id, fallbackX, fallbackY) => {
    if (id === me.id) return [rx, ry];
    const e = remote.get(id);
    if (e) { const p = samplePos(e, rt); return [p[0], p[1]]; }
    return [fallbackX, fallbackY];
  };
  if (effects.length > 300) effects.splice(0, effects.length - 300); // safety valve: a long fight can never grow this without bound
  const keep = [];
  for (const f of effects) {
    const mine = f.id === me.id || f.caster === me.id;
    const age = (mine ? st : rt) - f.t0;
    const life = f.k === EV_WIND ? WINDUP_MS : f.k === EV_SWING ? E_ACTIVE_MS :
      f.k === EV_BEAM ? BEAM_MS : f.k === EV_FIREBALL ? (f.range / 500) * 1000 + 180 : f.k === EV_SWORD_THROW ? (f.range / 420) * 1000 + 120 :
      f.k === EV_LIGHTNING ? 520 : f.k === EV_SHIELD ? (f.duration || 1000) : f.k === EV_BLOCK ? 440 :
      f.k === EV_FLAME ? 480 : f.k === EV_METEOR ? 950 :
      f.k === EV_DASH ? 420 : f.k === EV_SNARE ? 1400 : f.k === EV_STATIC ? 1100 :
      f.k === EV_GALE ? 550 : f.k === EV_GRAVITY ? 900 : f.k === EV_RIFT ? 620 : f.k === EV_PARRY ? (f.duration || 1000) :
      f.k === EV_SANCTUARY ? (f.duration || 3000) : f.k === EV_HEAL ? HIT_TEXT_MS :
      f.k === EV_ELITE_CAST ? (f.duration || 1000) : f.k === EV_ELITE_IMPACT ? 900 :
      f.k === EV_ELITE_PHASE ? 1600 : f.k === EV_ELITE_SUMMON ? 1100 : f.k === EV_ELITE_DASH ? 560 : f.k===30 ? (f.duration||3000) : f.k===31 ? (f.duration||30000) : f.k===32 ? 2600 : f.k===34 ? (f.duration||1000) : f.k===35 ? 5000 : f.k===37 ? 480 : HIT_TEXT_MS;
    if (age > life) continue;
    keep.push(f);
    if (age < 0) continue;
    const t = age / life;

    if (f.k === EV_WIND) {
      const [cx, cy] = where(f.id, 0, 0);
      const ang = Math.atan2(f.fy, f.fx);
      const half = ((f.angle || (f.which === 0 ? E_ARC : Q_ANGLE)) / 2) * Math.PI / 180;
      const range = f.range || (f.which === 0 ? E_RANGE : Q_RANGE);
      ctx.fillStyle = "rgba(255,0,0,0.2)";
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, range, ang - half, ang + half); ctx.closePath(); ctx.fill();
    } else if (f.k === EV_SWING) {
      const [cx, cy] = where(f.id, f.x, f.y);
      const ang = Math.atan2(f.fy, f.fx), half = ((f.angle || E_ARC) / 2) * Math.PI / 180;
      const range = f.range || E_RANGE;
      const e = 1 - (1 - Math.min(1, age / (E_ACTIVE_MS * 0.7))) ** 2;
      const a = ang - half + 2 * half * e;
      const fade = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
      ctx.globalAlpha = fade;
      drawSword(cx, cy, a, RADIUS + 3, range - RADIUS - 3);
      ctx.globalAlpha = 1;
    } else if (f.k === EV_BEAM) {
      const ang = Math.atan2(f.fy, f.fx);
      const [ox, oy] = where(f.id, f.x, f.y);
      const out = t < 0.4 ? 1 - (1 - t / 0.4) ** 3 : 1 - (t - 0.4) / 0.6;
      const reach = RADIUS + 3 + (f.len - SWORD_LEN - RADIUS - 3) * out;
      drawSword(ox, oy, ang, Math.max(RADIUS + 3, reach), SWORD_LEN, true);
      if (f.len < (f.range || Q_RANGE) - 0.5 && t > 0.15 && t < 0.6) {
        const ex = ox + Math.cos(ang) * f.len, ey = oy + Math.sin(ang) * f.len;
        ctx.fillStyle = `rgba(255,255,255,${1 - t})`;
        ctx.beginPath(); ctx.arc(ex, ey, 7 * (1 - t) + 3, 0, Math.PI * 2); ctx.fill();
      }
    } else if (f.k === EV_SWORD_THROW) {
      // A spinning sword flying at the server's projectile speed (420 px/s).
      const distance = Math.min(f.range, age * 0.42);
      const px = f.x + f.fx * distance, py = f.y + f.fy * distance;
      const spin = age / 55, ang = Math.atan2(f.fy, f.fx) + spin;
      if (f.kind === 1) { caveUi.drawShard(ctx, px, py, Math.atan2(f.fy, f.fx)); continue; } // a Crystal Crawler's shard
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
      ctx.globalAlpha = Math.max(0, 1 - t * 0.25);
      ctx.fillStyle = "rgba(120,255,214,.18)"; circle(0, 0, 16);
      ctx.fillStyle = "#d7e4ea"; ctx.fillRect(-4, -2, 20, 4);          // blade
      ctx.fillStyle = "#ffffff"; ctx.fillRect(2, -1, 12, 1.5);        // edge glint
      ctx.fillStyle = "#8a6a2e"; ctx.fillRect(-7, -5, 3, 10);         // guard
      ctx.fillStyle = "#5b3d1c"; ctx.fillRect(-13, -1.5, 6, 3);       // grip
      ctx.restore(); ctx.globalAlpha = 1;
    } else if (f.k === EV_FIREBALL) {
      const distance = Math.min(f.range, age * 0.5);
      const px = f.x + f.fx * distance, py = f.y + f.fy * distance;
      ctx.globalAlpha = Math.max(0, 1 - t * 0.35);
      ctx.fillStyle = "rgba(255,90,20,.2)"; circle(px, py, 15 + Math.sin(age / 35) * 2);
      ctx.fillStyle = "#ff5c22"; circle(px, py, 8);
      ctx.fillStyle = "#ffe28a"; circle(px - f.fx * 2, py - f.fy * 2, 3.5);
      ctx.globalAlpha = 1;
    } else if (f.k === EV_LIGHTNING) {
      const [px, py] = where(f.id, f.x, f.y);
      const fade = Math.min(1, (1 - t) * 1.7);
      ctx.save(); ctx.globalAlpha = fade; ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.strokeStyle = "#65eaff"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(px + 2, py - 105);
      for (let i = 1; i <= 7; i++) {
        const jitter = (((Math.floor(px + py) + i * 17) % 13) - 6) * 2.5;
        ctx.lineTo(px + jitter, py - 105 + i * 15);
      }
      ctx.lineTo(px, py); ctx.stroke();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.8; ctx.stroke(); ctx.restore();
    } else if (f.k === EV_FLAME) {
      const [px, py] = where(f.id, f.x, f.y);
      const ang = Math.atan2(f.fy, f.fx), half = ((f.angle || 100) / 2) * Math.PI / 180;
      const reach = f.range * (0.72 + 0.28 * t);
      ctx.save(); ctx.globalAlpha = (1 - t) * 0.62;
      ctx.fillStyle = "#ff6a24"; ctx.strokeStyle = "#ffd27a"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.arc(px, py, reach, ang - half, ang + half); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else if (f.k === EV_METEOR) {
      const px = f.x, py = f.y, radius = f.radius || 125;
      const storm = !!f.storm, impact = Math.max(0, (t - 0.35) / 0.65);
      ctx.save();
      ctx.globalAlpha = 0.9 * (1 - t * 0.35);
      ctx.strokeStyle = storm ? "#79eaff" : "#ff7138"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(px + (storm ? -35 : 28), py - 150 + 90 * t); ctx.lineTo(px, py); ctx.stroke();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.fillStyle = storm ? "rgba(85,220,255,.22)" : "rgba(255,100,25,.24)";
      ctx.strokeStyle = storm ? "#c8f8ff" : "#ffd27a"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(px, py, radius * (0.18 + 0.82 * impact), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else if (f.k === EV_DASH) {
      ctx.save(); ctx.globalAlpha = 1 - t; ctx.strokeStyle = "#ffb35c"; ctx.lineWidth = 8; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.endX, f.endY); ctx.stroke();
      ctx.strokeStyle = "#fff0a8"; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    } else if (f.k === EV_SNARE || f.k === EV_STATIC) {
      const [px, py] = where(f.id, f.x, f.y);
      ctx.save(); ctx.globalAlpha = (1 - t) * 0.9; ctx.lineWidth = 3;
      ctx.strokeStyle = f.k === EV_SNARE ? "#d9a0ff" : "#75edff";
      ctx.fillStyle = f.k === EV_SNARE ? "rgba(155,82,210,.13)" : "rgba(60,220,255,.13)";
      ctx.beginPath(); ctx.arc(px, py, 19 + 11 * Math.sin(age / 90), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    } else if (f.k === EV_GALE) {
      ctx.save(); ctx.globalAlpha = 0.65 * (1 - t); ctx.strokeStyle = "#9deaff"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(f.x, f.y, (f.radius || 230) * (0.25 + 0.75 * t), 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    } else if (f.k === EV_GRAVITY) {
      ctx.save(); ctx.globalAlpha = 0.82 * (1 - t); ctx.strokeStyle = "#c18aff"; ctx.fillStyle = "rgba(122,55,180,.12)"; ctx.lineWidth = 4;
      for (let ring = 0; ring < 3; ring++) {
        ctx.beginPath(); ctx.ellipse(f.x, f.y, (f.radius || 210) * (0.2 + 0.75 * t), (f.radius || 210) * (0.09 + 0.34 * t), t * Math.PI * (ring % 2 ? -1 : 1), ring * 2.05, ring * 2.05 + Math.PI * 1.45); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(f.x, f.y, 12 + 10 * Math.sin(t * Math.PI), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    } else if (f.k === EV_RIFT) {
      const [px, py] = where(f.id, f.x, f.y), ang = Math.atan2(f.fy, f.fx), half = ((f.angle || 105) / 2) * Math.PI / 180;
      ctx.save(); ctx.globalAlpha = 0.78 * (1 - t); ctx.fillStyle = "rgba(105,42,170,.2)"; ctx.strokeStyle = "#d5a0ff"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.arc(px, py, f.range * (0.65 + 0.35 * t), ang - half, ang + half); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#f4dcff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, 22 + 18 * t, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    } else if (f.k === EV_SANCTUARY) {
      ctx.save(); ctx.globalAlpha = 0.55 * (1 - t * 0.35); ctx.fillStyle = "rgba(93,226,145,.12)"; ctx.strokeStyle = "#83f0ad"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(f.x, f.y, (f.radius || 145) * (0.94 + 0.06 * Math.sin(age / 180)), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    } else if (f.k === EV_HEAL) {
      const [px, py] = where(f.id, f.x, f.y);
      ctx.save(); ctx.globalAlpha = 1 - t; ctx.font = "bold 16px Outfit, system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.lineWidth = 3; ctx.strokeStyle = `rgba(0,0,0,${1 - t})`; ctx.fillStyle = `rgba(111,255,161,${1 - t})`;
      const ty = py - 52 - 22 * t; const label = `+${f.amount}`; ctx.strokeText(label, px, ty); ctx.fillText(label, px, ty); ctx.restore();
    } else if (f.k === EV_SHIELD || f.k === EV_PARRY) {
      const [px, py] = where(f.id, f.x, f.y);
      const pulse = 1 + Math.sin(age / 70) * 0.035;
      ctx.save(); ctx.globalAlpha = 0.72 * (t > 0.78 ? (1 - t) / 0.22 : 1);
      ctx.strokeStyle = f.k === EV_PARRY ? "#ffe59b" : "#77eaff"; ctx.lineWidth = 3;
      ctx.fillStyle = f.k === EV_PARRY ? "rgba(255,220,130,.14)" : "rgba(80,220,255,.12)";
      ctx.beginPath(); ctx.arc(px, py, 25 * pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else if (f.k === EV_BLOCK) {
      const [px, py] = where(f.id, f.x, f.y);
      ctx.save(); ctx.globalAlpha = 1 - t; ctx.strokeStyle = "#9cf4ff"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(px, py, 12 + 18 * t, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    } else if (f.k === EV_ELITE_CAST) {
      if (caveUi.drawCaveCast(ctx, f, t, age)) continue; // v50 Caverns moves
      const colors = { crusher: "#ff5948", stormcaller: "#c18aff", duelist: "#ffd27a", afterimage: "#73f4ff", earthshatter: "#d6a16a", worldbreaker: "#ffcf57" };
      const color = colors[f.type] || "#ffffff";
      ctx.save(); ctx.globalAlpha = 0.2 + 0.65 * t; ctx.strokeStyle = color; ctx.fillStyle = `${color}22`; ctx.lineWidth = 4;
      if (f.type === "shapes") { drawShapeTelegraph(f, t, age); ctx.restore(); continue; }
      if (f.type === "worldbreaker") {
        ctx.lineWidth = 7; ctx.setLineDash([13, 9]);
        const points = f.points?.length ? f.points : [{ x: f.tx, y: f.ty }];
        for (const point of points) { ctx.beginPath(); ctx.arc(point.x, point.y, f.radius * (0.72 + 0.28 * Math.sin(age / 90)), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        ctx.setLineDash([]); ctx.strokeStyle = "#fff3b0"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(f.x, f.y, 285 * (0.7 + 0.3 * t), 0, Math.PI * 2); ctx.stroke();
      } else if (f.type === "wispBolt") {
        ctx.strokeStyle = "#9ffbff"; ctx.lineWidth = 4; ctx.setLineDash([7, 8]);
        ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.tx, f.ty); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = "rgba(95,235,255,.16)"; ctx.strokeStyle = "#b8ffff";
        ctx.beginPath(); ctx.arc(f.tx, f.ty, f.radius * (0.55 + 0.45 * t), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (f.type === "crusher") {
        ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.tx, f.ty); ctx.stroke();
        ctx.beginPath(); ctx.arc(f.tx, f.ty, f.radius * (0.55 + 0.45 * t), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (f.type === "stormcaller" || f.type === "earthshatter") {
        const points = f.points?.length ? f.points : [{ x: f.tx, y: f.ty }];
        for (const point of points) { ctx.beginPath(); ctx.arc(point.x, point.y, f.radius * (0.7 + 0.3 * Math.sin(age / 80)), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        if (f.type === "stormcaller") { ctx.strokeStyle = "#f1dcff"; ctx.beginPath(); ctx.moveTo(f.tx, f.ty - 75); ctx.lineTo(f.tx, f.ty); ctx.stroke(); }
      } else if (f.type === "duelist") {
        const angle = Math.atan2(f.ty - f.y, f.tx - f.x), width = f.phase >= 2 ? 0.9 : 0.65;
        ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.arc(f.x, f.y, 270, angle - width, angle + width); ctx.closePath(); ctx.fill(); ctx.stroke();
        const rayCount = f.phase >= 2 ? 5 : 3, raySpread = f.phase >= 2 ? 0.24 : 0.34;
        for (let i = 0; i < rayCount; i++) {
          const a = angle + (i - (rayCount - 1) / 2) * raySpread;
          ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x + Math.cos(a) * 270, f.y + Math.sin(a) * 270); ctx.stroke();
        }
      } else if (f.type === "afterimage") {
        ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.tx, f.ty); ctx.stroke();
        ctx.beginPath(); ctx.arc(f.tx, f.ty, 34 + 12 * Math.sin(age / 75), 0, Math.PI * 2); ctx.stroke();
        if (f.phase >= 2 && f.points?.[0]) {
          ctx.strokeStyle = "#d9ffff"; ctx.lineWidth = 5; ctx.setLineDash([9, 6]);
          ctx.beginPath(); ctx.moveTo(f.tx, f.ty); ctx.lineTo(f.points[0].x, f.points[0].y); ctx.stroke(); ctx.setLineDash([]);
          ctx.beginPath(); ctx.arc(f.points[0].x, f.points[0].y, 31 + 9 * Math.sin(age / 65), 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.restore();
    } else if (f.k === EV_ELITE_IMPACT) {
      const colors = { 1: "#ff5748", 2: "#c18aff", 3: "#ffd27a", 4: "#73f4ff", 5: "#d6a16a", 6: "#92faff", 7: "#ffcf57", 8: "#fff0a0", ...caveUi.CAVE_IMPACT_COLORS };
      const color = colors[f.type] || "#ffffff", radius = f.radius || 100;
      ctx.save(); ctx.globalAlpha = 0.85 * (1 - t); ctx.strokeStyle = color; ctx.fillStyle = `${color}22`; ctx.lineWidth = 5;
      const expansion = radius * (0.25 + 0.75 * t);
      ctx.beginPath(); ctx.arc(f.x, f.y, expansion, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + t * 0.35; ctx.beginPath(); ctx.moveTo(f.x + Math.cos(a) * expansion * 0.55, f.y + Math.sin(a) * expansion * 0.55); ctx.lineTo(f.x + Math.cos(a) * expansion * 1.12, f.y + Math.sin(a) * expansion * 1.12); ctx.stroke(); }
      ctx.restore();
    } else if (f.k === EV_ELITE_PHASE) {
      ctx.save(); ctx.globalAlpha = Math.min(1, (1 - t) * 1.6); ctx.strokeStyle = "#ffe7a0"; ctx.lineWidth = 6;
      const radius = 38 + 150 * t; ctx.beginPath(); ctx.arc(f.x, f.y, radius, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#fff2bd"; ctx.textAlign = "center"; ctx.font = "900 20px Outfit, system-ui, sans-serif";
      ctx.strokeStyle = "rgba(20,12,5,.9)"; ctx.lineWidth = 4; ctx.strokeText(`${f.name || "ELITE"} · PHASE ${f.phase >= 3 ? "III" : "II"}`, f.x, f.y - 78 - 24 * t); ctx.fillText(`${f.name || "ELITE"} · PHASE ${f.phase >= 3 ? "III" : "II"}`, f.x, f.y - 78 - 24 * t); ctx.restore();
    } else if (f.k === EV_ELITE_SUMMON) {
      ctx.save(); ctx.globalAlpha = 1 - t; ctx.strokeStyle = `hsl(${f.hue || 280} 95% 78%)`; ctx.lineWidth = 4;
      const radius = 12 + 48 * t; ctx.beginPath(); ctx.arc(f.x, f.y, radius, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + age / 180; ctx.beginPath(); ctx.moveTo(f.x + Math.cos(a) * radius, f.y + Math.sin(a) * radius); ctx.lineTo(f.x + Math.cos(a) * (radius + 22), f.y + Math.sin(a) * (radius + 22)); ctx.stroke(); }
      ctx.restore();
    } else if (f.k === EV_ELITE_DASH) {
      ctx.save(); ctx.globalAlpha = 1 - t; ctx.strokeStyle = f.type === 2 ? "#70f6ff" : "#ff644e"; ctx.lineWidth = f.type === 2 ? 13 : 16; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.endX, f.endY); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.92)"; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
    } else if (f.k === EV_MINION_BOLT) {
      ctx.save(); ctx.globalAlpha = 1 - t; ctx.strokeStyle = "#9cfaff"; ctx.lineWidth = 5; ctx.lineJoin = "round";
      ctx.beginPath(); ctx.moveTo(f.x, f.y);
      for (let i = 1; i <= 8; i++) {
        const u = i / 8, bend = (i % 2 ? 1 : -1) * 13 * (1 - u * 0.35);
        ctx.lineTo(f.x + (f.endX - f.x) * u + bend, f.y + (f.endY - f.y) * u - bend * 0.55);
      }
      ctx.lineTo(f.endX, f.endY); ctx.stroke();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = "rgba(125,245,255,.32)"; ctx.beginPath(); ctx.arc(f.endX, f.endY, 18 + 12 * t, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    } else if (f.k < 30 || f.k > 37) { // damage number floating up from the player who got hit (token effects are drawn below)
      const e = f.id === me.id ? null : remote.get(f.id);
      if (f.id !== me.id && !e) continue;
      const [px, py] = where(f.id, 0, 0);
      // v52: a critical hit is bigger and gold, a dodge is blue
      const num = Math.round(Number(f.dmg) * 10) / 10, label = f.flag === 1 ? `CRIT -${num}` : f.flag === 2 ? `DODGE -${num}` : `-${num}`;
      ctx.font = f.flag === 1 ? "900 22px Outfit, system-ui, sans-serif" : "bold 16px Outfit, system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.lineWidth = 3; ctx.strokeStyle = `rgba(0,0,0,${1 - t})`;
      ctx.fillStyle = f.flag === 1 ? `rgba(255,209,102,${1 - t * t})` : f.flag === 2 ? `rgba(120,200,255,${1 - t * t})` : `rgba(255,107,91,${1 - t * t})`;
      const ty = py - 52 - 26 * t - (f.flag === 1 ? 8 : 0);
      ctx.strokeText(label, px, ty); ctx.fillText(label, px, ty);
    }
  }
  // Token abilities (v50 visuals, see drawDomain and friends above).
  for (const f of effects) {
    if (f.k !== 30 && f.k !== 31 && f.k !== 32 && f.k !== 34 && f.k !== 35 && f.k !== 37) continue;
    const age = (f.caster === me.id || f.id === me.id ? st : rt) - f.t0;
    const life = f.k === 30 ? (f.duration || 3000) : f.k === 31 ? (f.duration || 30000) : f.k === 32 ? 2600 : f.k === 34 ? (f.duration || 1000) : f.k === 35 ? 5000 : 480;
    if (age < 0 || age > life) continue;
    if (f.k === 30) drawDomain(f, age, life);
    else if (f.k === 31) drawEliteCall(f, age, life, where);
    else if (f.k === 32) drawSoulTake(f, age, where, st);
    else if (f.k === 34) drawOneWave(f, age, life);
    else if (f.k === 35) drawStone(f, age, where, st);
    else drawCounterCut(f, age);
  }
  effects = keep;
}

function render(now, alpha) {
  const dpr = canvas.width / window.innerWidth;
  const cssW = window.innerWidth, cssH = window.innerHeight;
  let s = Math.max(1, cssW / 1280, cssH / 800); // never show more than ~1280x800 world pixels
  const tourCam = tour.active ? tourCamera(now, cssW, cssH) : null;
  if (tourCam) s = tourCam.s;
  const S = s * dpr;
  const vw = cssW / s, vh = cssH / s;
  const reallyInCave = insideTokenCave(me.x, me.y);
  const inCaveMap = tour.active && tour.stops[tour.i] ? !!tour.stops[tour.i].cave : reallyInCave; // a cave stop in the walkthrough shows the Caverns
  // v50: the camera stays on the island until the sea is revealed, then the whole sea is in bounds.
  const inHeavenView = !tour.active && insideHeaven(me.x, me.y); // v53: Heaven has its own camera bounds
  const mapBounds = inHeavenView ? HEAVEN_VIEW : inCaveMap ? (caveRevamped() ? CAVE_VIEW : CAVE_MAP) : world.seaOpen ? SEA : ISLAND; // the Caverns' view includes the Murk under them
  const mapLeft = mapBounds.x0 * TILE, mapTop = mapBounds.y0 * TILE;
  const mapWidth = mapBounds.w * TILE, mapHeight = mapBounds.h * TILE;
  const mapRight = mapLeft + mapWidth, mapBottom = mapTop + mapHeight;

  // my rendered position (smoothed)
  let rx = me.px + (me.x - me.px) * alpha + err.x;
  let ry = me.py + (me.y - me.py) * alpha + err.y;
  if (admin.mode === 2 && clockOffset !== null) { // possessing: follow the body exactly as everybody else sees it
    const body = remote.get(admin.bodyId);
    if (body) { const [bx, by] = samplePos(body, now + clockOffset - INTERP_MS); rx = bx; ry = by; }
  }
  if (sea.aboard && clockOffset !== null) { // aboard: ride the ship at the same smoothed time the ship is drawn at
    const pos = sea.aboardRenderPos(now + clockOffset - INTERP_MS); if (pos) { rx = pos[0]; ry = pos[1]; }
  }

  let cx = vw >= mapWidth ? mapLeft + mapWidth / 2 : Math.min(Math.max(rx, mapLeft + vw / 2), mapRight - vw / 2);
  let cy = vh >= mapHeight ? mapTop + mapHeight / 2 : Math.min(Math.max(ry, mapTop + vh / 2), mapBottom - vh / 2);
  if (tourCam) { cx = tourCam.x; cy = tourCam.y; } // the tutorial flies the camera freely
  if (now < shakeUntil) { const strength=(shakeUntil-now)/1000*9; cx += (Math.random()-.5)*strength; cy += (Math.random()-.5)*strength; }
  const left = cx - vw / 2, top = cy - vh / 2;
  cameraView = { scale: s, left, top, bx: admin.mode === 2 ? rx : undefined, by: admin.mode === 2 ? ry : undefined };

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#0b1519";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(S, 0, 0, S, -Math.round(left * S), -Math.round(top * S));
  // Clip rendering to the active world so the remote Caverns coordinates can
  // never peek in at the edge of the surface camera (or vice versa).
  ctx.save();
  ctx.beginPath(); ctx.rect(mapLeft, mapTop, mapWidth, mapHeight); ctx.clip();

  const x0 = Math.max(mapBounds.x0, Math.floor(left / TILE)), x1 = Math.min(mapBounds.x0 + mapBounds.w - 1, Math.floor((left + vw) / TILE));
  const y0 = Math.max(mapBounds.y0, Math.floor(top / TILE)), y1 = Math.min(mapBounds.y0 + mapBounds.h - 1, Math.floor((top + vh) / TILE));

  // pass 1: cached static ground. Decorative and depth-sorted objects remain
  // dynamic, so the visual layering and gameplay are unchanged.
  const chunkX0 = Math.floor(x0 / GROUND_CHUNK_TILES);
  const chunkX1 = Math.floor(x1 / GROUND_CHUNK_TILES);
  const chunkY0 = Math.floor(y0 / GROUND_CHUNK_TILES);
  const chunkY1 = Math.floor(y1 / GROUND_CHUNK_TILES);
  for (let cy = chunkY0; cy <= chunkY1; cy++) {
    for (let cx = chunkX0; cx <= chunkX1; cx++) {
      ctx.drawImage(getGroundChunk(cx, cy), cx * GROUND_CHUNK_PX, cy * GROUND_CHUNK_PX);
    }
  }
  const murkView = inCaveMap && world.seaOpen && caveRevamped() && top + vh > MURKY.y0 * TILE; // the Murk is on screen
  const seaDraw = world.seaOpen && (!inCaveMap || murkView);
  if (seaDraw) sea.drawWaves(ctx, tiles, now, x0, y0, x1, y1);
  for (const d of activeDomains) { ctx.save(); ctx.fillStyle="rgba(105,70,190,.12)"; ctx.strokeStyle="rgba(190,155,255,.95)"; ctx.lineWidth=4; ctx.beginPath(); ctx.arc(d[0],d[1],d[2],0,Math.PI*2); ctx.fill(); ctx.stroke(); ctx.restore(); }
  drawEliteArenaDecorations(now, left, top, vw, vh);
  if (!inCaveMap || murkView) sea.drawDecor(ctx, now, left, top, vw, vh);
  if (!inCaveMap && world.seaOpen) heaven.drawWorld(ctx, now, left, top, vw, vh);

  if (SHOP.x0 * TILE < left + vw + 100 && (SHOP.x0 + SHOP.w) * TILE > left - 100 && SHOP.y0 * TILE < top + vh + 60 && (SHOP.doorTy + 1) * TILE > top - 60) drawShopSign(now);
  if (POWER_HUB.x0 * TILE < left + vw + 100 && (POWER_HUB.x0 + POWER_HUB.w) * TILE > left - 100 && POWER_HUB.y0 * TILE < top + vh + 60 && (POWER_HUB.doorTy + 1) * TILE > top - 60) drawPowerSign(now);
  if (TRADE_HUB.x0 * TILE < left + vw + 100 && (TRADE_HUB.x0 + TRADE_HUB.w) * TILE > left - 100 && TRADE_HUB.y0 * TILE < top + vh + 60 && (TRADE_HUB.doorTy + 1) * TILE > top - 60) drawTradeSign(now);
  if (globalTrader) {
    const pulse = 1 + Math.sin(now / 130) * .12;
    ctx.save(); ctx.translate(globalTrader.x, globalTrader.y);
    ctx.fillStyle = "rgba(255,205,85,.20)"; ctx.beginPath(); ctx.arc(0, 0, 28 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffd166"; ctx.strokeStyle = "#3c2510"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -3, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = "bold 25px Outfit, system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#fff4cf"; ctx.fillText("🧳", 0, 6);
    ctx.font = "bold 12px Outfit, system-ui"; ctx.fillStyle = "#ffe6a5"; ctx.fillText("GLOBAL TRADER", 0, -29);
    ctx.restore();
  }

  // pass 2: trees, rocks and players, sorted by depth so things overlap correctly
  const ents = [];
  const st = clockOffset !== null ? now + clockOffset : 0; // server time now
  const rt = st - INTERP_MS;                               // server time other players are drawn at
  const flashOf = (id, serverT) => { // 1 right after being hit, fading to 0
    const t0 = hitAt.get(id);
    return t0 === undefined ? 0 : Math.max(0, 1 - (serverT - t0) / HIT_FLASH_MS);
  };
  if (ready && !admin.active) ents.push({ y: ry, me: true, x: rx });
  if (clockOffset !== null) {
    for (const [id, e] of remote) {
      const [x, y, fx, fy] = samplePos(e, rt);
      if (x < left - 80 || x > left + vw + 80 || y < top - 80 || y > top + vh + 80) continue;
      ents.push({ x, y, e, id, fx, fy });
    }
  }
  ents.sort((a, b) => a.y - b.y);
  if (clockOffset !== null && seaDraw) sea.drawShips(ctx, rt, now, left, top, vw, vh); // hulls under their crews
  let ei = 0;
  if (!inCaveMap && TOKEN_CAVE.centerX < left + vw && TOKEN_CAVE.centerX > left && TOKEN_CAVE.centerY < top + vh && TOKEN_CAVE.centerY > top) drawEldritchCaveEntrance(now);
  if (now - lastZoneCheck > 400 && ready) { lastZoneCheck = now; const [zone, lvl] = musicZone(tiles, variant, inCaveMap, tourCam ? cx : me.x, tourCam ? cy : me.y); audio.setZone(zone, lvl); }
  if (inCaveMap && caveRevamped()) { caveUi.drawCaveOverlay(ctx, now, left, top, vw, vh); if (reallyInCave && !tourCam) { caveUi.revealCave(left, top, vw, vh, now); caveUi.updateZoneBanner(tiles, variant, me.x, me.y); } }
  else caveUi.updateZoneBanner(tiles, variant, -1e9, -1e9);
  if (inCaveMap && CAVE_MAP.keeperX < left+vw && CAVE_MAP.keeperX > left && CAVE_MAP.keeperY < top+vh && CAVE_MAP.keeperY > top) { drawPlayer(CAVE_MAP.keeperX,CAVE_MAP.keeperY-3,"Eldritch Keeper",135,100,100,false,0,1,0,undefined,now,"tokenShopkeeper"); }
  const rowStart = Math.max(mapBounds.y0, y0 - 2), rowEnd = Math.min(mapBounds.y0 + mapBounds.h - 1, y1 + 2);
  if (wbArenaOn && !inCaveMap && world.seaOpen) drawWbArena(now); // v50: the Worldbreaker's ring, only while it's summoned
  const adminHoverId = admin.canPick && mouseAim.active ? adminPickAt(mouseAim.x, mouseAim.y) : 0; // v49: enemy under the cursor
  const wantCursor = adminHoverId ? "pointer" : "";
  if (canvas.style.cursor !== wantCursor) canvas.style.cursor = wantCursor;
  const drawEnt = (en) => {
    if (en.me && crownInfo && crownInfo.id && crownInfo.id === me.id) drawCrownMark(en.x, en.y - RADIUS - 34, now);
    if (en.me) {
      const ghostMe = me.dead && world.seaOpen;
      if (ghostMe) { ctx.save(); ctx.globalAlpha = 0.42; } // v50: you're a ghost (nobody else can see you)
      const crewScale = sea.aboard ? 0.8 : 1;
      if (crewScale !== 1) { ctx.save(); ctx.translate(en.x, en.y); ctx.scale(crewScale, crewScale); ctx.translate(-en.x, -en.y); }
      drawPlayer(en.x, en.y, (ghostMe ? "👻 " : "") + (stats ? `Lv ${levelOf(stats.xp)} ` : "") + myName(), me.dead ? 190 : 205, me.dead ? 0 : me.hp, me.maxHp, true, me.fx, me.fy, flashOf(me.id, st), shop.myLook(), now, theOneIds.has(me.id)?"theOne":"player", (me.pvpSpawnProtectedMs > 0 || me.npcSpawnSafe));
      if (crewScale !== 1) ctx.restore();
      if (ghostMe) ctx.restore();
    }
    else if (en.e.name === "Warden's Ward") caveUi.drawWard(ctx, en.x, en.y, en.e.hp, en.e.maxHp, now); // v50: the Warden's shield pylons
    else if (en.e.kind === "you") sea.drawYou(ctx, en.x, en.y, en.e.hp, en.e.maxHp, en.fx, en.fy, now, en.e.phase || 1, shop.myLook(), drawLook); // "You" wears YOUR outfit
    else {
      const kind = en.e.kind || "normal";
      const crew = sea.crewRole(en.id);
      if (crew) { ctx.save(); ctx.translate(en.x, en.y); ctx.scale(0.8, 0.8); ctx.translate(-en.x, -en.y); }
      nameCol = kind === "boss" || kind === "megaBoss" ? "#ffcf68" : kind === "elite" || kind === "apostle" ? `hsl(${en.e.hue} 85% 78%)` : en.e.enemy ? "#ff8a78" : "#fff";
      const bobY = kind === "bob" ? ((now / 1000) % 2.2 < 0.9 ? Math.abs(Math.sin(((now / 1000) % 2.2) / 0.45 * Math.PI)) * 6 : 0) : 0;
      if (crownInfo && crownInfo.id && crownInfo.id === en.id) drawCrownMark(en.x, en.y - RADIUS - 34, now);
      drawPlayer(en.x, en.y - bobY, (en.e.level ? `Lv ${en.e.level} ` : "") + en.e.name, en.e.hue, en.e.hp, en.e.maxHp, false, en.fx, en.fy, flashOf(en.id, rt), en.e.look, now, theOneIds.has(en.id)?"theOne":kind, !!en.e.spawnProtected, en.e.phase || 1);
      if (kind === "elite") heaven.drawBossDecor(ctx, en.x, en.y, en.e.name, now); // v53 horns, wings and halos
      if (adminHoverId && en.id === adminHoverId) {
        ctx.save(); ctx.strokeStyle = "#ffd86b"; ctx.lineWidth = 3; ctx.setLineDash([7, 5]); ctx.lineDashOffset = -now / 50;
        ctx.beginPath(); ctx.arc(en.x, en.y, adminPickRadius(kind) + 4, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      if (en.e.allied && !en.e.enemy) {
        ctx.save(); ctx.strokeStyle = "rgba(103,238,212,.9)"; ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(en.x, en.y, RADIUS + 12, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      if (en.e.dead && !en.e.enemy) {
        ctx.save(); ctx.fillStyle = "rgba(9,12,19,.35)"; ctx.beginPath(); ctx.arc(en.x, en.y, RADIUS + 7, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      if (crew) ctx.restore();
      nameCol = "#fff";
    }
  };
  for (let ty = rowStart; ty <= rowEnd; ty++) {
    for (const prop of worldPropsByRow[ty]) {
      if (prop.tx < x0 - 1 || prop.tx > x1 + 1) continue;
      const px = prop.tx * TILE, py = ty * TILE;
      if (prop.type === T.TREE) drawTree(px, py, prop.variant);
      else if (prop.type === T.ROCK) drawRock(px, py, prop.variant);
      else if (prop.type === T.ARENA_PILLAR) drawArenaPillar(px, py, prop.variant);
      else if (prop.type === T.PALM) sea.drawPalm(ctx, px, py, prop.variant, now);
    }
    const rowBottom = (ty + 1) * TILE;
    while (ei < ents.length && ents[ei].y < rowBottom) drawEnt(ents[ei++]);
  }
  while (ei < ents.length) drawEnt(ents[ei++]);

  if (clockOffset !== null) drawEffects(st, rt, rx, ry);
  if (clockOffset !== null && seaDraw) { sea.drawShipLabels(ctx); sea.drawEffects(ctx, rt, now); }
  if (!inCaveMap) heaven.drawTop(ctx, now);

  // Elite cubes dropped by defeated champions can be collected by walking over them.
  for (const drop of cubeDrops) {
    const dx = drop[1], dy = drop[2], pulse = 1 + Math.sin(now / 150 + drop[0]) * .12;
    ctx.save(); ctx.translate(dx, dy); ctx.rotate(now / 650);
    ctx.fillStyle = "rgba(120,225,255,.2)"; ctx.beginPath(); ctx.arc(0, 0, 20 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#9cecff"; ctx.strokeStyle = "#123a58"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(10, -3); ctx.lineTo(7, 10); ctx.lineTo(-7, 10); ctx.lineTo(-10, -3); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // The Murk: you can only see a little way around you (a bit further from a ship's deck).
  if (murkView && insideMurky(rx, ry) && !tourCam) {
    const R = sea.aboard ? 330 : 250, g = ctx.createRadialGradient(rx, ry, R * 0.3, rx, ry, R);
    g.addColorStop(0, "rgba(1,3,5,0)"); g.addColorStop(0.7, "rgba(1,3,5,.75)"); g.addColorStop(1, "rgba(1,3,5,.97)");
    ctx.fillStyle = g; ctx.fillRect(left - 4, top - 4, vw + 8, vh + 8);
  }
  drawTour(now);

  // Switch between independent surface and cavern minimaps.
  ctx.restore(); // release the active-map world clip before drawing the UI minimap
  drawMinimaps({ inCaveMap: reallyInCave, now, left, top, vw, vh, rx, ry, ents });
  if (clockOffset !== null) drawDomainOverlay(st, cssW, cssH, dpr);
  const inAnyShop = shop.isOpen() || powerShop.isOpen() || powerShop.isTraderOpen() || social.isOpen() || tokenCaveOpen || keeperDialogueOpen || bobDialogueOpen;
  const near = ready && !inAnyShop && nearShopDoor(me.x, me.y);
  if (near !== nearShown) { nearShown = near; $("enterPrompt").hidden = !near; }
  const nearPower = ready && !inAnyShop && nearPowerHubDoor(me.x, me.y);
  if (nearPower !== nearPowerShown) { nearPowerShown = nearPower; $("enterPowerPrompt").hidden = !nearPower; }
  const nearTrade = ready && !inAnyShop && nearTradeHubDoor(me.x, me.y);
  if (nearTrade !== nearTradeShown) { nearTradeShown = nearTrade; $("enterTradingPrompt").hidden = !nearTrade; }
  const nearCave = ready && !inAnyShop && (nearTokenCaveDoor(me.x, me.y) || nearTokenCaveExit(me.x, me.y));
  $("enterTokenCavePrompt").hidden = !nearCave;
  if(nearCave) $("enterTokenCaveBtn").querySelector("span").textContent = insideTokenCave(me.x,me.y) ? "Exit the Eldritch Caverns" : myLevel() >= UNLOCK_LEVELS.cave ? "Enter the Eldritch Caverns" : `🔒 Eldritch Caverns (level ${UNLOCK_LEVELS.cave})`;
  const keeperX = CAVE_MAP.keeperX, keeperY = CAVE_MAP.keeperY;
  const nearKeeper = ready && insideTokenCave(me.x, me.y) && Math.hypot(me.x - keeperX, me.y - keeperY) <= 135 && !inAnyShop && !keeperDialogueOpen;
  $("talkKeeperPrompt").hidden = !nearKeeper;
  const nearBob = ready && !inAnyShop && Math.hypot(me.x-BOB_NPC.x,me.y-BOB_NPC.y) <= 125;
  $("talkBobPrompt").hidden = !nearBob;
  if (nearBob) $("talkBobBtn").querySelector("span").textContent = bobState === "kid" ? "Talk to Bob's Kid" : "Talk to Bob";
  const nearTrader = ready && !inAnyShop && !!globalTrader && Date.now() < globalTrader.expiresAt && Math.hypot(me.x - globalTrader.x, me.y - globalTrader.y) <= 125;
  $("enterTraderPrompt").hidden = !nearTrader;
  sea.updatePrompt(me, me.dead, !ready || inAnyShop || sea.isOpen() || tour.active);
  if (ready && !tour.active && world.seaOpen) heaven.updateHud(inAnyShop ? null : me);
  sea.updateHud(me, now);
}
let nearShown = false, nearPowerShown = false, nearTradeShown = false;
const myName = () => user.displayName || String(user.email || "You").split("@")[0];

// ---- Eldritch Caverns and token wares ---------------------------------------------
let tokenTab = "green", tokenCaveOpen = false, keeperDialogueOpen = false, tokenBindCapture = null, tokenTargets = [], tokenTargetId = 0, tokenInventory = { tokens: { green: 0, purple: 0, red: 0 }, swords: {}, tokenAbilities: [], tokenBindings: {}, permanent: [], theOneUsedDay:"", theOneUntil:0 };
const tokenItems = {
  green: [
    ["swordOfLife",lifeDeathName(stats?.power,"life"),"1 green token","Stab ordinary NPC enemies to recruit them as temporary followers. They follow you and attack nearby hostile players. Elite enemies, Eldritch bosses and Apostles are immune. Only one exists server-wide; the newest buyer takes it from its previous owner."],
    ["swordOfDeath",lifeDeathName(stats?.power,"death"),"1 green token","Player kills double the victim's respawn wait and make instant respawn cost 10×. Only one exists server-wide; the newest buyer takes it from its previous owner."],
  ],
  purple: [
    ["domainExpansion","Domain Expansion","2 purple tokens","A visible 360° domain. Players and ordinary NPC enemies inside have 3 seconds to escape before being killed. 10-minute cooldown; does not affect elites, Eldritch bosses or Apostles."],
    ["medusasSword","Medusa's Sword","1 purple token","For 5 seconds, every player you hit is petrified, with double respawn wait and 5× instant-respawn cost."],
    ["powerOfElites","The Power of the Elites","2 purple tokens","Calls the five elites to your side for 30 seconds. 10-minute cooldown."],
    ["fullCounter","Full Counter","2 purple tokens","Choose an active player, teleport behind them and trigger the soul-steal finisher. Doubles their respawn wait and cost, kills all active allies and has a 20% chance to kill each online friend. 5-minute cooldown."],
  ],
  red: [
    ["godComplex","God Complex","2 red tokens","Passive: 2× speed, 2× attack power and 3× health. Only one can exist server-wide; the newest buyer takes it from its previous owner. You cannot buy respawns or form alliances. “Who need's a second chance at life when you won't die anyway.”"],
    ["dictator","The Dictator","3 red tokens","Unique server ruler: controls trading, ability-pack prices and shop markups. The newest buyer takes the title from its previous owner. Receives up to 10% of each purchase's base price, paid at midnight Canberra time (ACT)."],
    ["theOne","The One","4 red tokens","Once per ACT day for 5 minutes: infinite health, 3× strength, 3× speed, 4× range, double size and a server-wide transformation shockwave. The newest buyer takes the title from its previous owner."],
  ],
};
function renderTokenShop() {
  const body = $("tokenBody"); if (!body) return;
  $("tokenBalance").textContent = `🟢 ${tokenInventory.tokens?.green||0}   ·   🟣 ${tokenInventory.tokens?.purple||0}   ·   🔴 ${tokenInventory.tokens?.red||0}`;
  $("tokenTabs").querySelectorAll("[data-token-tab]").forEach(b=>b.classList.toggle("on",b.dataset.tokenTab===tokenTab));
  const targetOptions = tokenTargets.map(a=>`<option value="${a.id}">${String(a.name||"Player").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")} (#${a.id})</option>`).join("");
  body.innerHTML = (tokenTab === "purple" ? `<label class="muted small">Full Counter target <select id="fullCounterTarget"><option value="">Select an active player</option>${targetOptions}</select></label>` : "") + tokenItems[tokenTab].map(([id,name,cost,desc])=>{
    const active = ["domainExpansion","medusasSword","powerOfElites","fullCounter"].includes(id);
    const owned = id === "swordOfLife" ? tokenInventory.swords?.life : id === "swordOfDeath" ? tokenInventory.swords?.death : ["godComplex","dictator","theOne"].includes(id) ? tokenInventory.permanent?.includes(id) : tokenInventory.tokenAbilities?.includes(id);
    const price = Number(cost.match(/^([0-9]+)/)?.[1]||1), enough = (tokenInventory.tokens?.[tokenTab]||0)>=price;
    const bind = tokenInventory.tokenBindings?.[id];
    const oneUsed=tokenInventory.theOneUsedDay===actDayKey() || tokenInventory.theOneUsedDay===new Date().toISOString().slice(0,10), oneActive=Number(tokenInventory.theOneUntil)>Date.now();
    const ownedActions = active && owned ? `<div><button type="button" data-token-use="${id}">Use once</button> <button type="button" data-token-bind="${id}">Bind: ${bind ? bind.replace(/^Key/,"").replace(/^Digit/,"") : "Unbound"}</button><button type="button" data-token-buy="${id}" ${enough?"":"disabled"}>Buy another charge</button></div>` : id === "theOne" && owned ? `<button type="button" data-token-use="theOne" ${oneUsed||oneActive?"disabled":""}>${oneActive?"Active now":oneUsed?"Used today":"Activate (once/day)"}</button>` : "";
    return `<article class="tokenItem"><div><b>${name}</b><p>${desc}</p><small>${cost}</small></div><div>${ownedActions || (owned?"Owned":`<button type="button" data-token-buy="${id}" ${enough?"":"disabled"}>${enough?"Purchase":"Not enough tokens"}</button>`)}</div></article>`;
  }).join("");
  const fullTarget=$("fullCounterTarget"); if(fullTarget) { fullTarget.value=String(tokenTargetId||""); fullTarget.addEventListener("change",()=>tokenTargetId=Number(fullTarget.value)||0); }
  body.querySelectorAll("[data-token-buy]").forEach(b=>b.addEventListener("click",()=>send({t:"power",action:"tokenBuy",id:b.dataset.tokenBuy})));
  body.querySelectorAll("[data-token-use]").forEach(b=>b.addEventListener("click",()=>{const id=b.dataset.tokenUse;const target=Number($("fullCounterTarget")?.value)||tokenTargetId;send({t:"tokenUse",id,targetId:target});}));
  body.querySelectorAll("[data-token-bind]").forEach(b=>b.addEventListener("click",()=>{tokenBindCapture=b.dataset.tokenBind;$("tokenMessage").textContent=`Press the key to bind ${b.dataset.tokenBind}. Escape cancels.`;}));
  $("tokenMessage").textContent = "";
}
function openTokenCaveShop() { if (!insideTokenCave(me.x, me.y)) return; closeKeeperDialogue(); tokenCaveOpen=true; $("tokenCaveShop").hidden=false; renderTokenShop(); send({t:"tokenShop",on:true}); }
function closeTokenCaveShop() { tokenCaveOpen=false; $("tokenCaveShop").hidden=true; send({t:"tokenShop",on:false}); }
function openKeeperDialogue() { if (!insideTokenCave(me.x, me.y)) return; keeperDialogueOpen=true; $("keeperDialogue").hidden=false; }
function closeKeeperDialogue() { keeperDialogueOpen=false; const el=$("keeperDialogue"); if(el) el.hidden=true; }
let bobDialogueOpen = false;
function openBobDialogue() {
  if (Math.hypot(me.x-BOB_NPC.x,me.y-BOB_NPC.y)>135) return;
  if (bobState === "kid" && world.seaOpen) { heaven.talkToKid(); return; } // v53: the server says what he has to say (and he may sell weapons)
  bobDialogueOpen = true;
  const el=$("bobDialogue"); if (!el) return;
  $("bobDialogueTitle").textContent = bobState === "kid" ? "Bob's Kid" : "Bob";
  $("bobDialogueText").textContent = bobState === "kid" ? "..." : "Hi!";
  el.hidden=false;
}
function closeBobDialogue() { bobDialogueOpen=false; const el=$("bobDialogue"); if(el) el.hidden=true; }
let bobCutsceneOpen = false;
function playBobCutscene() {
  const el=$("bobCutscene"); if(!el) return;
  closeBobDialogue();
  if (el._finishBobCutscene) el._finishBobCutscene(); // restart cleanly if one is somehow still running
  el.hidden=false; bobCutsceneOpen=true;
  let run=null;
  const finish=()=>{ bobCutsceneOpen=false; el.hidden=true; el._finishBobCutscene=null; if(run) run.stop(); };
  el._finishBobCutscene=finish;
  run=startBobCutscene({ canvas:$("bobCutsceneCanvas"), captionEl:$("bobCaption"), look:shop.myLook(), onDone:finish });
}

$("bobDialogueClose")?.addEventListener("click",closeBobDialogue);
$("talkBobBtn")?.addEventListener("click",openBobDialogue);
$("bobCutsceneSkip")?.addEventListener("click",()=>{ const el=$("bobCutscene"); if(el?._finishBobCutscene) el._finishBobCutscene(); else if(el) el.hidden=true; });
$("talkKeeperBtn")?.addEventListener("click", openKeeperDialogue);
$("keeperDialogueClose")?.addEventListener("click", closeKeeperDialogue);
$("keeperDialogueDone")?.addEventListener("click", closeKeeperDialogue);
$("keeperBrowseTokens")?.addEventListener("click", openTokenCaveShop);
$("tokenTabs")?.addEventListener("click",e=>{const b=e.target.closest("[data-token-tab]");if(b){tokenTab=b.dataset.tokenTab;renderTokenShop();}});
$("tokenCaveClose")?.addEventListener("click",closeTokenCaveShop);

// ---- the shop door ---------------------------------------------------------------
function enterShop() {
  if (!ready || me.dead || me.statePending || shop.isOpen() || powerShop.isOpen() || !nearShopDoor(me.x, me.y)) return;
  flush(); send({ t: "shop", on: true });
  keys.clear(); touch.id = null; touch.dx = touch.dy = 0;
  shop.openShop("weekly");
}
function enterPowerPlaza() {
  if (!ready || me.dead || me.statePending || shop.isOpen() || powerShop.isOpen() || social.isOpen() || !nearPowerHubDoor(me.x, me.y)) return;
  flush(); send({ t: "powerShop", on: true });
  keys.clear(); touch.id = null; touch.dx = touch.dy = 0;
  powerShop.open();
}
function enterTradingPlaza() {
  if (!ready || me.dead || me.statePending || shop.isOpen() || powerShop.isOpen() || social.isOpen() || !nearTradeHubDoor(me.x, me.y)) return;
  if (!featureOpen("trading", "The Friends & Trading Plaza")) return;
  flush(); send({ t: "tradingShop", on: true });
  keys.clear(); touch.id = null; touch.dx = touch.dy = 0;
  social.openPlaza();
}
$("enterBtn").addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); enterShop(); });
$("enterPowerBtn").addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); enterPowerPlaza(); });
$("enterTradingBtn").addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); enterTradingPlaza(); });
function enterGlobalTrader() {
  if (!ready || me.dead || me.statePending || !globalTrader || Date.now() >= globalTrader.expiresAt || Math.hypot(me.x - globalTrader.x, me.y - globalTrader.y) > 125) return;
  powerShop.openTrader();
}
$("enterTraderBtn").addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); enterGlobalTrader(); });
$("enterTokenCaveBtn").addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); if (!insideTokenCave(me.x,me.y) && !featureOpen("cave", "The Eldritch Caverns")) return; send({t:"tokenCave",on:true}); });
$("traderClose").addEventListener("click", () => powerShop.closeTrader());
window.addEventListener("keydown", (e) => {
  if (tour.active) return;
  if (powerShop.captureKey(e)) return;
  if (!running || me.dead || me.statePending) return;
  if (social.isOpen()) { if (e.code === "Escape") social.close(); return; }
  if (powerShop.isTraderOpen()) { if (e.code === "Escape") powerShop.closeTrader(); return; }
  if (tokenBindCapture) {
    if (e.code === "Escape") { tokenBindCapture=null; $("tokenMessage").textContent="Key binding cancelled."; return; }
    if (["KeyW","KeyA","KeyS","KeyD","KeyQ","KeyE","ShiftLeft","ShiftRight","Unidentified"].includes(e.code)) { $("tokenMessage").textContent="That key is reserved."; return; }
    e.preventDefault(); send({t:"power",action:"tokenBind",id:tokenBindCapture,code:e.code}); tokenBindCapture=null; return;
  }
  if (keeperDialogueOpen) { if (e.code === "Escape") { closeKeeperDialogue(); return; } return; }
  if (tokenCaveOpen && e.code === "Escape") { closeTokenCaveShop(); return; }
  if (bobCutsceneOpen && e.code === "Escape") { $("bobCutscene")?._finishBobCutscene?.(); return; }
  if (bobDialogueOpen && e.code === "Escape") { closeBobDialogue(); return; }
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA")) return;
  for (const [id,code] of Object.entries(tokenInventory.tokenBindings||{})) if (code===e.code && tokenInventory.tokenAbilities?.includes(id)) {
    e.preventDefault(); const target=Number($("fullCounterTarget")?.value)||tokenTargetId; send({t:"tokenUse",id,targetId:target}); return;
  }
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA")) return;
  if (sea.isOpen()) { if (e.code === "Escape" || e.code === "KeyF") sea.closePanel(); return; }
  if (powerShop.actionForKey(e.code)) return; // a custom ability binding takes priority over the F door shortcut
  if (e.code === "KeyF" && sea.pressF()) return; // v50: docks, ships and island stalls
  if (e.code === "KeyF") { if (world.seaOpen && heaven.pressF(me)) return; if (Math.hypot(me.x-BOB_NPC.x,me.y-BOB_NPC.y)<=125) { openBobDialogue(); return; } const keeperX=CAVE_MAP.keeperX, keeperY=CAVE_MAP.keeperY; if (insideTokenCave(me.x,me.y) && Math.hypot(me.x-keeperX,me.y-keeperY)<=135) { openKeeperDialogue(); return; } const fountain = CITIES.some(c => Math.hypot(me.x - (c.x + 16) * TILE, me.y - (c.y + 16) * TILE) <= 3.5 * TILE); const lair = ELITE_LAIRS.find(l => Math.hypot(me.x - (l.x + .5) * TILE, me.y - (l.y + .5) * TILE) <= 9.5 * TILE); if (fountain) send({ t: "fountain" }); else if (lair) send({ t: "eliteSummon", id: lair.id }); else if (globalTrader && Date.now() < globalTrader.expiresAt && Math.hypot(me.x - globalTrader.x, me.y - globalTrader.y) <= 125) enterGlobalTrader(); else if (nearTradeHubDoor(me.x, me.y)) enterTradingPlaza(); else if (nearPowerHubDoor(me.x, me.y)) enterPowerPlaza(); else if (nearTokenCaveDoor(me.x, me.y)) { if (featureOpen("cave", "The Eldritch Caverns")) send({t:"tokenCave",on:true}); } else if (insideTokenCave(me.x,me.y)) send({t:"tokenCave",on:true}); else enterShop(); }
   else if (e.code === "Escape" && document.getElementById("globalTrader") && !document.getElementById("globalTrader").hidden) powerShop.closeTrader();
   else if (e.code === "Escape" && powerShop.isOpen()) powerShop.close();
  else if (e.code === "Escape" && shop.isOpen() && $("linkModal").hidden) shop.closeShop();
});
shop.on("close", () => { send({ t: "shop", on: false }); keys.clear(); last = performance.now(); });
shop.on("look", () => send({ t: "look" })); // "I changed my outfit": the server re-reads it itself

// Weapon and ability buttons: a dark layer shrinks as each cooldown runs out.
const abEls = [[$("abE"), "e", () => weaponCooldownMs(true)], [$ ("abQ"), "q", () => weaponCooldownMs(false)],
  [$ ("abPower1"), "a1", () => powerShop.cooldownMs(0)], [$ ("abPower2"), "a2", () => powerShop.cooldownMs(1)],
  [$ ("abShift"), "shift", () => powerShop.shiftCooldownMs()]];
const abShown = [-1, -1, -1, -1, -1];
function updateCooldowns(now) {
  powerShop.updateHud();
  sea.applyItemButtons($); // v50: aboard a ship E / Q / R become your role's items
  abEls.forEach(([el, k, getTotal], i) => {
    if (el.hidden) return;
    const item = sea.aboard && i <= 2 ? sea.itemCooldown(i, now) : null; // v50: aboard, the buttons show item cooldowns
    const total = item ? item.total : Math.max(1, getTotal());
    const left = item ? item.left : ready ? Math.max(0, cd[k] - now) : 0;
    const pct = Math.round(Math.min(1, left / total) * 100);
    if (pct === abShown[i]) return;
    abShown[i] = pct;
    el.style.setProperty("--cd", pct + "%");
    el.classList.toggle("ready", pct === 0);
  });
}

// ---- start / stop -----------------------------------------------------------
function updateHud() {
  $("online").textContent = ready && online ? `${online} online` : "";
  $("ping").textContent = ready && rtt ? `${Math.round(rtt)} ms` : "";
  if (ready && stats) {
    const L = levelOf(stats.xp), lo = xpForLevel(L), hi = xpForLevel(L + 1);
    $("stats").textContent = `Lv ${L} · ${stats.xp - lo}/${hi - lo} XP · ${stats.points} pts`;
  } else $("stats").textContent = "";
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && running && !fatal) {
    last = performance.now();
    if (!ws) { clearTimeout(reconnectTimer); connect(); }
  }
});

export function startGame(u) {
  stopGame();
  user = u;
  running = true;
  fatal = false;
  retry = 0;
  forceToken = true; // first login: make sure the token carries the latest display name
  $("who").textContent = u.displayName || (String(u.email || "").endsWith(CC_EMAIL_DOMAIN) ? String(u.email).split("@")[0] : u.email) || "Player";
  $("mmLegend").hidden = false;
  const guideBtn = $("guideBtn"); if (guideBtn && !guideBtn.dataset.wired) { guideBtn.dataset.wired = "1"; guideBtn.addEventListener("click", () => showTutorial(true)); }
  setupSoundButton(); setupMusicBar();
  resize();
  banner("");
  acc = 0; last = performance.now(); lastFlush = 0;
  connect();
  rafId = requestAnimationFrame(frame);
  hudTimer = setInterval(updateHud, 500);
  pingTimer = setInterval(() => { if (ready) send({ t: "ping", c: performance.now() }); }, PING_INTERVAL_MS);
}

export function stopGame() {
  if (tour.active) { tour.active = false; tour.suspended = false; if (tour.el) tour.el.remove(); tour.el = null; } // closing the game closes the tutorial without marking it done
  stats = null; if (typeof applyLocks === "function") applyLocks();
  powerShop.setState({ points: 0, upgrades: {}, unlocked: [], equipped: [null, null], bindings: ["KeyR", "KeyT"], shiftEquipped: null });
  running = false;
  ready = false;
  cancelAnimationFrame(rafId);
  clearInterval(hudTimer);
  clearInterval(pingTimer);
  clearTimeout(reconnectTimer);
  if (ws) { const s = ws; ws = null; try { s.close(); } catch {} }
  remote.clear();
  deathInfo = null; me.dead = false; me.statePending = false; $("deathScreen").hidden = true;
  resetCombat();
  keys.clear(); mouseAim.active = false;
  shop.closeShop(); powerShop.close(); powerShop.closeTrader(); social.close(); $("enterPrompt").hidden = true; $("enterPowerPrompt").hidden = true; $("enterTradingPrompt").hidden = true; nearShown = false; nearPowerShown = false; nearTradeShown = false;
}
