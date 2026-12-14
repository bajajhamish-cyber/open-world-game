// v50 Caverns revamp — the page side: region-tinted tiles, the lake / crystals / mushrooms, safe-ground and arena
// markings, healing springs and relic caches, region banners, the new attack telegraphs, and a fog-of-war cave
// minimap that only shows the parts of the Caverns you have already seen.
import {
  TILE, T, MAP_W, CAVE_MAP, CAVE_ZONES, CAVE_SPRINGS, CAVE_SPRING_RADIUS, CAVE_CACHES, WARDEN_ARENA, KEEPER_SANCTUARY,
  insideTokenCave, WORLD_VERSION, caveRevamped, insideMurky, CAVE_VIEW,
} from "./shared/world.js";

const $ = (id) => document.getElementById(id);
// Floor / wall colours per region (zone = variant >> 2).
const ZONE_FLOOR = [
  ["#2e4744", "#324d49", "#2b4340"], // 0 hidden grotto: teal
  ["#43395a", "#483e60", "#3f3654"], // 1 Keeper's Hollow: violet (exactly the safe ground)
  ["#323e50", "#36435a", "#2f3a4b"], // 2 Crystal Galleries: cold blue
  ["#323f2e", "#374533", "#2f3a2b"], // 3 Fungal Hollows: mossy green
  ["#2b384b", "#2f3d53", "#283445"], // 4 Sunken Lake: deep blue
  ["#4a4236", "#51493c", "#443d32"], // 5 the Ossuary: bone
  ["#4a2e35", "#52343b", "#442a31"], // 6 Warden's Arena: dried red
  ["#3f3e45", "#38383f", "#45434a"], // 7 Crossroads / tunnels: grey
];
const ZONE_WALL = ["#18272a", "#201b2c", "#182230", "#1a2419", "#141d2b", "#28231b", "#2a1519", "#191b23"];
const ZONE_GLOW = ["rgba(120,230,200,.16)", "rgba(190,150,255,.18)", "rgba(140,220,255,.2)", "rgba(170,240,120,.16)", "rgba(110,170,255,.16)", "rgba(240,220,170,.16)", "rgba(255,110,110,.14)", "rgba(113,83,148,.18)"];

// ---------------------------------------------------------------- tiles (drawn into the cached ground chunks)
export function drawCaveTile(g, t, v, x, y, tx, ty) {
  if (!caveRevamped()) return false; // the old Caverns keep their old look
  if (t !== T.CAVE_FLOOR && t !== T.CAVE_WALL && t !== T.CAVE_POOL && t !== T.CAVE_CRYSTAL && t !== T.CAVE_MUSHROOM) return false;
  if (tx < CAVE_MAP.x0 || ty < CAVE_MAP.y0 || tx >= CAVE_MAP.x0 + CAVE_MAP.w || ty >= CAVE_VIEW.y0 + CAVE_VIEW.h) return false; // the surface cave mouth keeps its own look (the Murk's stair is included)
  const zone = (v >> 2) & 7, hv = v & 3, s = TILE + 1;
  if (t === T.CAVE_WALL) {
    g.fillStyle = ZONE_WALL[zone]; g.fillRect(x, y, s, s);
    g.fillStyle = "rgba(255,255,255,.05)"; g.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
    g.fillStyle = ZONE_GLOW[zone]; g.fillRect(x + 4, y + 4, TILE - 8, 3);
    g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(x + 3, y + TILE - 7, TILE - 6, 4);
    return true;
  }
  const pal = ZONE_FLOOR[zone];
  g.fillStyle = pal[(tx * 7 + ty * 11 + hv) % 3]; g.fillRect(x, y, s, s);
  if ((tx * 13 + ty * 7) % 9 === 0) { g.strokeStyle = "rgba(10,8,16,.35)"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x + 7, y + 5); g.lineTo(x + 13, y + 12); g.lineTo(x + 10, y + 20); g.stroke(); }
  if (t === T.CAVE_FLOOR) { // a little per-region detail
    const k = (tx * 31 + ty * 17) % 23;
    if (zone === 2 && k === 0) { g.fillStyle = "rgba(160,235,255,.55)"; g.beginPath(); g.moveTo(x + 16, y + 9); g.lineTo(x + 20, y + 17); g.lineTo(x + 16, y + 24); g.lineTo(x + 12, y + 17); g.fill(); }
    else if (zone === 3 && k < 2) { g.fillStyle = "rgba(200,120,220,.55)"; g.beginPath(); g.arc(x + 10 + k * 9, y + 20, 3, Math.PI, 0); g.fill(); g.fillStyle = "rgba(240,230,210,.5)"; g.fillRect(x + 9 + k * 9, y + 20, 2, 4); }
    else if (zone === 5 && k === 0) { g.strokeStyle = "rgba(235,225,200,.45)"; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 8, y + 22); g.lineTo(x + 22, y + 12); g.stroke(); g.fillStyle = "rgba(235,225,200,.45)"; g.beginPath(); g.arc(x + 8, y + 22, 2.4, 0, 7); g.arc(x + 22, y + 12, 2.4, 0, 7); g.fill(); }
    else if (zone === 1 && k === 0) { g.fillStyle = "rgba(200,160,255,.35)"; g.fillRect(x + 13, y + 13, 6, 6); }
    else if (zone === 0 && k < 2) { g.fillStyle = "rgba(140,255,210,.3)"; g.beginPath(); g.arc(x + 16, y + 16, 4, 0, 7); g.fill(); }
    else if (k === 0) { g.fillStyle = ZONE_GLOW[zone]; g.beginPath(); g.arc(x + 16, y + 16, 5, 0, Math.PI * 2); g.fill(); }
    return true;
  }
  if (t === T.CAVE_POOL) {
    g.fillStyle = (tx + ty) % 2 ? "#14325a" : "#163862"; g.fillRect(x, y, s, s);
    if ((tx * 5 + ty * 3) % 7 === 0) { g.strokeStyle = "rgba(150,200,255,.25)"; g.lineWidth = 1.5; g.beginPath(); g.arc(x + 16, y + 16, 7, 0.3, 2.6); g.stroke(); }
  } else if (t === T.CAVE_CRYSTAL) {
    g.fillStyle = "rgba(120,220,255,.18)"; g.beginPath(); g.arc(x + 16, y + 18, 15, 0, 7); g.fill();
    const c = ["#7fe2ff", "#a9efff", "#5bc4f0"];
    for (const [ox, h, w, i] of [[9, 20, 6, 0], [17, 26, 7, 1], [24, 16, 5, 2]]) {
      g.fillStyle = c[i]; g.beginPath(); g.moveTo(x + ox - w / 2, y + 28); g.lineTo(x + ox, y + 28 - h); g.lineTo(x + ox + w / 2, y + 28); g.fill();
      g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(x + ox - 1, y + 28 - h + 5, 1.5, h - 9);
    }
  } else if (t === T.CAVE_MUSHROOM) {
    g.fillStyle = "#e8dcc4"; g.fillRect(x + 13, y + 15, 6, 14);
    g.fillStyle = (tx + ty) % 2 ? "#b24fc4" : "#c4508e"; g.beginPath(); g.ellipse(x + 16, y + 15, 15, 10, 0, Math.PI, 0); g.fill();
    g.fillStyle = "rgba(255,240,250,.8)"; for (const [ox, oy] of [[9, 10], [17, 8], [23, 11]]) { g.beginPath(); g.arc(x + ox, y + oy, 1.8, 0, 7); g.fill(); }
  }
  return true;
}

// ---------------------------------------------------------------- overlays drawn every frame in the Caverns
let cacheUntil = {};
export function setCacheState(map) { cacheUntil = map && typeof map === "object" ? { ...map } : {}; }
export function cacheState() { return { ...cacheUntil }; }
export function drawCaveOverlay(ctx, now, left, top, vw, vh) {
  const onScreen = (x, y, r) => x + r > left && x - r < left + vw && y + r > top && y - r < top + vh;
  const wob = 0.5 + 0.5 * Math.sin(now / 1400); // slow and gentle (no flashing)
  ctx.save();
  // Safe ground: the Hollow's edge and the tunnel's inner end.
  const H = KEEPER_SANCTUARY;
  if (onScreen(H.cx, H.cy, H.r + 40)) {
    ctx.strokeStyle = `rgba(200,165,255,${0.45 + 0.2 * wob})`; ctx.lineWidth = 3; ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.arc(H.cx, H.cy, H.r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = "800 13px Outfit, system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "rgba(225,205,255,.85)";
    ctx.fillText("SAFE ZONE", H.cx, H.cy + H.r - 14);
  }
  // The Warden's Arena boundary.
  const A = WARDEN_ARENA;
  if (onScreen(A.x, A.y, A.r + 60)) {
    ctx.strokeStyle = `rgba(255,95,110,${0.4 + 0.2 * wob})`; ctx.lineWidth = 4; ctx.setLineDash([14, 10]);
    ctx.beginPath(); ctx.arc(A.x, A.y, A.r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = "900 14px Outfit, system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "rgba(255,170,175,.85)";
    ctx.fillText("WARDEN'S ARENA", A.x - A.r - 10, A.y - 70);
  }
  // Healing springs.
  for (const [x, y] of CAVE_SPRINGS) {
    if (!onScreen(x, y, 80)) continue;
    const g = ctx.createRadialGradient(x, y, 4, x, y, CAVE_SPRING_RADIUS);
    g.addColorStop(0, "rgba(150,255,225,.75)"); g.addColorStop(0.7, "rgba(60,200,170,.35)"); g.addColorStop(1, "rgba(60,200,170,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, CAVE_SPRING_RADIUS, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(200,255,240,${0.35 + 0.25 * wob})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 14 + 10 * wob, 0, Math.PI * 2); ctx.stroke();
    ctx.font = "700 11px Outfit, system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "rgba(210,255,240,.9)"; ctx.fillText("Healing spring", x, y - CAVE_SPRING_RADIUS - 6);
  }
  // Relic caches.
  for (const c of CAVE_CACHES) {
    if (!onScreen(c.x, c.y, 40)) continue;
    const empty = (cacheUntil[c.id] || 0) > Date.now();
    ctx.globalAlpha = empty ? 0.45 : 1;
    if (!empty) { ctx.fillStyle = `rgba(255,215,110,${0.18 + 0.12 * wob})`; ctx.beginPath(); ctx.arc(c.x, c.y, 22, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = "#6b4426"; ctx.fillRect(c.x - 11, c.y - 6, 22, 14);
    ctx.fillStyle = empty ? "#4a3a2a" : "#8a5a32"; ctx.fillRect(c.x - 12, c.y - 12, 24, 7);
    ctx.fillStyle = "#e7c35a"; ctx.fillRect(c.x - 2, c.y - 7, 4, 5);
    ctx.font = "700 10px Outfit, system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#ffe8a8";
    ctx.fillText(empty ? "Relic cache (empty)" : "Relic cache", c.x, c.y - 18);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- telegraphs for the new moves (EV_ELITE_CAST)
const CAVE_COLORS = {
  cvPounce: "#ff8a5c", cvSwoop: "#c58cff", cvSpores: "#a6e05a", cvCloud: "#9ad84a", cvLash: "#6fb6ff", cvJet: "#7fd0ff", cvSlam: "#e8c98a", cvAim: "#a9efff",
  cvStalactite: "#c9a4ff", cvCleave: "#ff5b6b", cvLunge: "#ff5b6b", cvRing: "#d27bff", cvSummon: "#b98aff", cvBeams: "#ff7a7a", cvCaveIn: "#ff4a4a",
  cvWardPulse: "#d9a8ff", cvShadow: "#9a5cff", cvPull: "#ff6bd6", cvTide: "#5fd3ff", cvPool: "#b06bff", // v50 rework
};
export function drawCaveCast(ctx, f, t, age) {
  if (!CAVE_COLORS[f.type]) return false;
  const color = CAVE_COLORS[f.type];
  ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = `${color}26`; ctx.lineWidth = 4; ctx.globalAlpha = 0.25 + 0.6 * t;
  const pts = f.points || [];
  const fillCircle = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
  const line = (x1, y1, x2, y2, w) => { ctx.lineCap = "round"; ctx.strokeStyle = `${color}55`; ctx.lineWidth = w * 2; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke(); };
  const cone = (x, y, tx, ty, r, half) => { const a = Math.atan2(ty - y, tx - x); ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, a - half, a + half); ctx.closePath(); ctx.fill(); ctx.stroke(); };
  switch (f.type) {
    case "cvPounce": case "cvSwoop": case "cvLunge": line(f.x, f.y, f.tx, f.ty, f.radius || 26); fillCircle(f.tx, f.ty, (f.radius || 26) * (0.6 + 0.4 * t)); break;
    case "cvAim": { ctx.setLineDash([6, 7]); const a = Math.atan2(f.ty - f.y, f.tx - f.x); for (const off of f.radius >= 3 ? [-0.24, 0, 0.24] : [0]) { ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x + Math.cos(a + off) * 330, f.y + Math.sin(a + off) * 330); ctx.stroke(); } break; }
    case "cvSpores": fillCircle(f.tx, f.ty, f.radius * (0.55 + 0.45 * t)); break;
    case "cvCloud": { ctx.globalAlpha = Math.min(1, (1 - t) * 3) * 0.55; const g = ctx.createRadialGradient(f.x, f.y, 4, f.x, f.y, f.radius); g.addColorStop(0, "rgba(160,230,80,.55)"); g.addColorStop(1, "rgba(120,200,60,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2); ctx.fill(); break; }
    case "cvLash": cone(f.x, f.y, f.tx, f.ty, f.radius, 0.87); break;
    case "cvJet": if (pts[0]) line(f.x, f.y, pts[0].x, pts[0].y, f.radius || 18); break;
    case "cvSlam": fillCircle(f.x, f.y, f.radius * (0.6 + 0.4 * t)); for (const p of pts) fillCircle(p.x, p.y, 46); break;
    case "cvStalactite": ctx.setLineDash([10, 8]); for (const p of pts) fillCircle(p.x, p.y, f.radius * (0.5 + 0.5 * t)); break;
    case "cvCleave": cone(f.x, f.y, f.tx, f.ty, f.radius, 0.96); break;
    case "cvRing": { const inner = pts[0]?.r || 120; ctx.beginPath(); ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2); ctx.arc(f.x, f.y, inner, 0, Math.PI * 2, true); ctx.fill(); ctx.beginPath(); ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(f.x, f.y, inner, 0, Math.PI * 2); ctx.stroke(); break; }
    case "cvSummon": fillCircle(f.x, f.y, 30 + 60 * t); break;
    case "cvBeams": { const a0 = pts[0]?.a || 0, len = pts[0]?.len || WARDEN_ARENA.r; for (let k = 0; k < 4; k++) { const a = a0 + k * Math.PI / 2; line(WARDEN_ARENA.x, WARDEN_ARENA.y, WARDEN_ARENA.x + Math.cos(a) * len, WARDEN_ARENA.y + Math.sin(a) * len, f.radius || 30); } break; }
    case "cvWardPulse": fillCircle(f.x, f.y, f.radius * (0.35 + 0.65 * t)); break;
    case "cvShadow": { // a dark pool under you that closes in, with his eyes in it
      ctx.fillStyle = `rgba(30,0,50,${0.25 + 0.45 * t})`; ctx.beginPath(); ctx.arc(f.tx, f.ty, f.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(f.tx, f.ty, f.radius * Math.max(0, 1 - t), 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = t; ctx.fillStyle = "#e7c9ff"; for (const ox of [-10, 10]) { ctx.beginPath(); ctx.arc(f.tx + ox, f.ty - 6, 3.5, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case "cvPull": { // the slam zone, with arrows pointing in
      fillCircle(f.x, f.y, f.radius);
      ctx.lineWidth = 3; const spin = age / 600;
      for (let k = 0; k < 8; k++) { const a = spin + k * Math.PI / 4, r1 = f.radius + 70 - ((age / 8) % 60), r2 = r1 - 26; ctx.beginPath(); ctx.moveTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1); ctx.lineTo(f.x + Math.cos(a) * r2, f.y + Math.sin(a) * r2); ctx.lineTo(f.x + Math.cos(a + 0.08) * (r2 + 10), f.y + Math.sin(a + 0.08) * (r2 + 10)); ctx.stroke(); }
      break;
    }
    case "cvTide": { // a band across the arena with one gap
      const p0 = pts[0] || {}, a = p0.a || 0, ux = Math.cos(a), uy = Math.sin(a), lx = -uy, ly = ux, R = WARDEN_ARENA.r, cx0 = WARDEN_ARENA.x + ux * (p0.off || 0), cy0 = WARDEN_ARENA.y + uy * (p0.off || 0);
      ctx.fillStyle = `rgba(40,150,220,${0.15 + 0.4 * t})`;
      const band = (s0, s1) => { ctx.beginPath(); ctx.moveTo(cx0 + lx * s0 - ux * 46, cy0 + ly * s0 - uy * 46); ctx.lineTo(cx0 + lx * s1 - ux * 46, cy0 + ly * s1 - uy * 46); ctx.lineTo(cx0 + lx * s1 + ux * 46, cy0 + ly * s1 + uy * 46); ctx.lineTo(cx0 + lx * s0 + ux * 46, cy0 + ly * s0 + uy * 46); ctx.closePath(); ctx.fill(); ctx.stroke(); };
      band(-R, (p0.gap || 0) - (p0.gw || 80)); band((p0.gap || 0) + (p0.gw || 80), R);
      ctx.globalAlpha = 1; ctx.font = "900 12px Outfit, system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#c9f1ff";
      ctx.fillText("GAP", cx0 + lx * (p0.gap || 0), cy0 + ly * (p0.gap || 0) + 4);
      break;
    }
    case "cvPool": { // poison left where a stalactite landed (phase III)
      ctx.globalAlpha = Math.min(1, (1 - t) * 4) * 0.6; const g = ctx.createRadialGradient(f.x, f.y, 4, f.x, f.y, f.radius);
      g.addColorStop(0, "rgba(176,107,255,.6)"); g.addColorStop(1, "rgba(120,60,200,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "cvCaveIn": {
      ctx.fillStyle = `rgba(255,60,60,${0.1 + 0.2 * t})`; ctx.beginPath(); ctx.arc(WARDEN_ARENA.x, WARDEN_ARENA.y, WARDEN_ARENA.r, 0, Math.PI * 2);
      for (const p of pts) { ctx.moveTo(p.x + p.r, p.y); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2, true); }
      ctx.fill("evenodd");
      ctx.globalAlpha = 1; ctx.lineWidth = 4; ctx.strokeStyle = "#7dffb0"; ctx.fillStyle = "rgba(125,255,176,.15)";
      for (const p of pts) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.font = "900 13px Outfit, system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#c9ffdd";
      for (const p of pts) ctx.fillText("SAFE", p.x, p.y + 4);
      break;
    }
  }
  ctx.restore();
  return true;
}
export const CAVE_IMPACT_COLORS = { 9: "#c9a4ff", 10: "#a9efff", 11: "#a6e05a", 12: "#7fd0ff", 13: "#e8c98a", 14: "#ff5b6b" };

// v50: a Warden's Ward, a crystal pylon that shields him until it's broken.
export function drawWard(ctx, x, y, hp, maxHp, now) {
  const glow = 0.5 + 0.5 * Math.sin(now / 500);
  ctx.save();
  ctx.fillStyle = `rgba(200,150,255,${0.12 + 0.1 * glow})`; ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(217,168,255,${0.4 + 0.3 * glow})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y + 10, 24, 9, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#3a1f5c"; ctx.beginPath(); ctx.moveTo(x - 14, y + 12); ctx.lineTo(x, y - 46); ctx.lineTo(x + 14, y + 12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#b98aff"; ctx.beginPath(); ctx.moveTo(x - 7, y + 6); ctx.lineTo(x, y - 36); ctx.lineTo(x + 7, y + 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.35 * glow})`; ctx.fillRect(x - 1.5, y - 30, 3, 26);
  const w = 46, r = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  ctx.fillStyle = "rgba(0,0,0,.7)"; ctx.fillRect(x - w / 2 - 1.5, y - 62, w + 3, 7);
  ctx.fillStyle = "#c98aff"; ctx.fillRect(x - w / 2, y - 60.5, w * r, 4);
  ctx.font = "800 10px Outfit, system-ui"; ctx.textAlign = "center"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,.8)"; ctx.strokeText("Warden's Ward", x, y - 66); ctx.fillStyle = "#e6ccff"; ctx.fillText("Warden's Ward", x, y - 66);
  ctx.restore();
}

// A crystal shard in flight (EV_SWORD_THROW with kind 1).
export function drawShard(ctx, px, py, ang) {
  ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
  ctx.fillStyle = "rgba(150,235,255,.2)"; ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#8fe6ff"; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(0, -5); ctx.lineTo(-10, 0); ctx.lineTo(0, 5); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.fillRect(-2, -1, 12, 1.5);
  ctx.restore();
}

// ---------------------------------------------------------------- region banners
let lastZone = -1, zoneBannerTimer = 0;
const seenZones = new Set();
export function updateZoneBanner(tiles, variant, x, y) {
  if (!insideTokenCave(x, y)) { lastZone = -1; if (dirty) { dirty = false; save(); } return; } // left the Caverns: keep what you explored
  if (insideMurky(x, y)) { // the Murk has its own banner
    if (lastZone === 8) return; lastZone = 8;
    showZoneBanner({ name: "The Murk", blurb: "You can't see far down here. The deep murk is out west, and so is everything worse." }, 8);
    return;
  }
  const i = Math.floor(y / TILE) * MAP_W + Math.floor(x / TILE);
  if (tiles[i] !== T.CAVE_FLOOR) return;
  const zone = (variant[i] >> 2) & 7;
  if (zone === lastZone) return;
  lastZone = zone;
  if (zone === 7) return; // plain tunnels
  const z = CAVE_ZONES[zone]; if (!z) return;
  showZoneBanner(z, zone);
}
function showZoneBanner(z, zone) {
  let el = $("caveZoneBanner");
  if (!el) {
    el = document.createElement("div"); el.id = "caveZoneBanner";
    el.style.cssText = "position:fixed;left:50%;top:196px;transform:translateX(-50%);z-index:40;pointer-events:none;text-align:center;padding:10px 20px;border-radius:14px;background:rgba(14,10,24,.82);border:1px solid rgba(200,170,255,.45);color:#efe6ff;font:600 13px Outfit,system-ui;transition:opacity .6s;max-width:min(520px,90vw)";
    document.body.append(el);
  }
  const first = !seenZones.has(zone); seenZones.add(zone);
  el.innerHTML = `<div style="font:900 18px Outfit,system-ui;letter-spacing:.04em">${z.name}</div><div style="opacity:.85;margin-top:3px">${z.blurb}</div>`;
  el.style.opacity = "1"; el.hidden = false;
  clearTimeout(zoneBannerTimer); zoneBannerTimer = setTimeout(() => { el.style.opacity = "0"; }, first ? 3800 : 2200);
}

// ---------------------------------------------------------------- fog-of-war minimap
const W = CAVE_MAP.w, Hh = CAVE_MAP.h, MM_OX = 5, MM_OY = 8;
const STORE_KEY = `ow.caveSeen.v${WORLD_VERSION}`;
const seen = new Uint8Array(W * Hh);
let fog = null, fogCtx = null, dirty = false, lastSave = 0, lastReveal = 0;
(function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) { const bin = atob(raw); for (let i = 0; i < seen.length && i < bin.length * 8; i++) seen[i] = (bin.charCodeAt(i >> 3) >> (i & 7)) & 1; }
  } catch {}
})();
function save() {
  try {
    let s = ""; for (let b = 0; b < Math.ceil(seen.length / 8); b++) { let c = 0; for (let k = 0; k < 8; k++) if (seen[b * 8 + k]) c |= 1 << k; s += String.fromCharCode(c); }
    localStorage.setItem(STORE_KEY, btoa(s));
  } catch {}
}
try { addEventListener("pagehide", () => { if (dirty) { dirty = false; save(); } }); } catch {}
function ensureFog() {
  if (fog) return;
  fog = document.createElement("canvas"); fog.width = W; fog.height = Hh; fogCtx = fog.getContext("2d");
  fogCtx.fillStyle = "#0b0e13"; fogCtx.fillRect(0, 0, W, Hh);
  for (let i = 0; i < seen.length; i++) if (seen[i]) fogCtx.clearRect(i % W, (i / W) | 0, 1, 1);
}
// Everything currently on screen counts as seen.
export function revealCave(left, top, vw, vh, now) {
  if (now - lastReveal < 200) return; lastReveal = now;
  ensureFog();
  const x0 = Math.max(0, Math.floor(left / TILE) - CAVE_MAP.x0), x1 = Math.min(W - 1, Math.floor((left + vw) / TILE) - CAVE_MAP.x0);
  const y0 = Math.max(0, Math.floor(top / TILE) - CAVE_MAP.y0), y1 = Math.min(Hh - 1, Math.floor((top + vh) / TILE) - CAVE_MAP.y0);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (!seen[i]) { seen[i] = 1; fogCtx.clearRect(x, y, 1, 1); dirty = true; } }
  if (dirty && now - lastSave > 5000) { lastSave = now; dirty = false; save(); }
}
export const isSeen = (x, y) => { const lx = Math.floor(x / TILE) - CAVE_MAP.x0, ly = Math.floor(y / TILE) - CAVE_MAP.y0; return lx >= 0 && ly >= 0 && lx < W && ly < Hh && !!seen[ly * W + lx]; };
export const caveMmX = (x) => MM_OX + (x / TILE - CAVE_MAP.x0), caveMmY = (y) => MM_OY + (y / TILE - CAVE_MAP.y0);
export function drawCaveMinimap(c, base, opts) {
  const { left, top, vw, vh, rx, ry, ents, ready, drawDot, drawPulse, title } = opts;
  const fogOn = caveRevamped(); // the old Caverns had no fog
  if (fogOn) ensureFog();
  const seenAt = (x, y) => !fogOn || isSeen(x, y);
  c.clearRect(0, 0, 160, 160);
  c.fillStyle = "#0b0e13"; c.fillRect(0, 0, 160, 160);
  c.drawImage(base, 0, 0);
  if (fogOn) c.drawImage(fog, MM_OX, MM_OY);
  title(c, "ELDRITCH CAVERNS", fogOn ? "EXPLORED" : "UNDERGROUND");
  c.strokeStyle = "rgba(255,255,255,.78)"; c.lineWidth = 1;
  c.strokeRect(caveMmX(left), caveMmY(top), vw / TILE, vh / TILE);
  for (const en of ents) if (!en.me && seenAt(en.x, en.y)) drawDot(c, caveMmX(en.x), caveMmY(en.y), en.e?.enemy ? "#ff5d5d" : "#8de4ff", 1.8);
  drawPulse(c, caveMmX(CAVE_MAP.exitX), caveMmY(CAVE_MAP.exitY), "#8ce5a1", 0);
  if (seenAt(CAVE_MAP.keeperX, CAVE_MAP.keeperY)) drawPulse(c, caveMmX(CAVE_MAP.keeperX), caveMmY(CAVE_MAP.keeperY), "#c49aff", 360);
  if (seenAt(CAVE_MAP.bossX, CAVE_MAP.bossY)) drawPulse(c, caveMmX(CAVE_MAP.bossX), caveMmY(CAVE_MAP.bossY), "#ff6578", 720);
  if (fogOn) for (const [x, y] of CAVE_SPRINGS) if (isSeen(x, y)) drawDot(c, caveMmX(x), caveMmY(y), "#7dffd8", 2);
  if (fogOn) for (const k of CAVE_CACHES) if (isSeen(k.x, k.y)) drawDot(c, caveMmX(k.x), caveMmY(k.y), (cacheUntil[k.id] || 0) > Date.now() ? "#7a6a3a" : "#ffd166", 1.8);
  if (ready) drawDot(c, caveMmX(rx), caveMmY(ry), "#ffffff", 2.6);
}
export const CAVE_MM = { scale: 1, ox: MM_OX, oy: MM_OY };

// ---------------------------------------------------------------- creature looks (drawn over the usual body)
const SCALE = { "Cave Stalker": 1.15, "Crystal Crawler": 1.05, "Spore Shambler": 1.3, "Lake Lurker": 1.15, "Bone Brute": 1.5, "Gloom Bat": 0.85, "Warden's Echo": 1.05 };
export const caveScale = (name) => SCALE[name] || 1.15;
export function drawCaveAura(ctx, x, y, name, R, hue, now, phase) {
  ctx.save();
  if (name === "Cavern Warden") {
    const k = 0.5 + 0.5 * Math.sin(now / 900);
    ctx.globalAlpha = 0.22 + 0.06 * phase; ctx.fillStyle = phase >= 3 ? "#ff4f6b" : phase >= 2 ? "#d05cff" : "#9b6bff";
    ctx.beginPath(); ctx.arc(x, y, R + 12 + 4 * k, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.7; ctx.strokeStyle = "#e9d4ff"; ctx.lineWidth = 2.5; ctx.setLineDash([9, 6]); ctx.lineDashOffset = -now / 80;
    ctx.beginPath(); ctx.arc(x, y, R + 18, 0, Math.PI * 2); ctx.stroke();
  } else if (name === "Warden's Echo") { ctx.globalAlpha = 0.25; ctx.fillStyle = "#c79bff"; ctx.beginPath(); ctx.arc(x, y, R + 7, 0, Math.PI * 2); ctx.fill(); }
  else if (name === "Gloom Bat") { ctx.globalAlpha = 0.18; ctx.fillStyle = "#b28cff"; ctx.beginPath(); ctx.arc(x, y, R + 5, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}
export function drawCaveCreature(ctx, x, y, name, R, hue, now, phase, ux, uy) {
  ctx.save();
  if (name === "Crystal Crawler") { // crystal spikes on its back
    for (const [ox, h] of [[-0.55, 0.9], [0, 1.25], [0.55, 0.9]]) {
      ctx.fillStyle = "#9feaff"; ctx.beginPath(); ctx.moveTo(x + ox * R - 4, y - R + 2); ctx.lineTo(x + ox * R, y - R - h * 12); ctx.lineTo(x + ox * R + 4, y - R + 2); ctx.fill();
    }
  } else if (name === "Spore Shambler") { // a mushroom cap
    ctx.fillStyle = "#b54fc4"; ctx.beginPath(); ctx.ellipse(x, y - R + 1, R * 1.15, R * 0.6, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = "rgba(255,240,250,.85)"; for (const ox of [-0.5, 0, 0.5]) { ctx.beginPath(); ctx.arc(x + ox * R, y - R - R * 0.25, 2.2, 0, Math.PI * 2); ctx.fill(); }
  } else if (name === "Lake Lurker") { // a fin and gills
    ctx.fillStyle = "#4f8fd8"; ctx.beginPath(); ctx.moveTo(x - 6, y - R + 1); ctx.lineTo(x + 2, y - R - 13); ctx.lineTo(x + 8, y - R + 1); ctx.fill();
    ctx.strokeStyle = "rgba(200,230,255,.7)"; ctx.lineWidth = 1.5; for (const s of [-1, 1]) for (const k of [0, 5]) { ctx.beginPath(); ctx.moveTo(x + s * (R - 3), y - 3 + k); ctx.lineTo(x + s * (R - 8), y - 1 + k); ctx.stroke(); }
  } else if (name === "Bone Brute") { // horns and a bone club
    ctx.fillStyle = "#efe3c6";
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + s * R * 0.55, y - R + 2); ctx.quadraticCurveTo(x + s * R * 1.2, y - R - 6, x + s * R * 1.05, y - R - 14); ctx.lineTo(x + s * R * 0.35, y - R + 2); ctx.fill(); }
    ctx.strokeStyle = "#efe3c6"; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x + ux * R, y + uy * R); ctx.lineTo(x + ux * (R + 14), y + uy * (R + 14)); ctx.stroke();
  } else if (name === "Gloom Bat") { // wings, gently flapping
    const f = Math.sin(now / 120) * 0.35;
    ctx.fillStyle = "#3a2550";
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + s * R * 0.7, y - 2); ctx.lineTo(x + s * (R + 16), y - 10 - f * 10); ctx.lineTo(x + s * (R + 10), y + 4); ctx.lineTo(x + s * (R + 3), y + 1); ctx.fill(); }
  } else if (name === "Cave Stalker") { // claws
    ctx.strokeStyle = "#d9f5ec"; ctx.lineWidth = 2; for (const k of [-4, 0, 4]) { ctx.beginPath(); ctx.moveTo(x + ux * R - uy * k, y + uy * R + ux * k); ctx.lineTo(x + ux * (R + 8) - uy * k * 1.4, y + uy * (R + 8) + ux * k * 1.4); ctx.stroke(); }
  } else if (name === "Warden's Echo") { ctx.globalAlpha = 0.45; ctx.fillStyle = "#e0c8ff"; ctx.fillRect(x - R, y - R, 2 * R, 2 * R); }
  else if (name === "Cavern Warden") { // a crown of stalagmites and burning eyes
    ctx.fillStyle = "#3b2a52";
    for (let k = -2; k <= 2; k++) { const h = 14 + (2 - Math.abs(k)) * 7; ctx.beginPath(); ctx.moveTo(x + k * R * 0.38 - 6, y - R + 2); ctx.lineTo(x + k * R * 0.38, y - R - h); ctx.lineTo(x + k * R * 0.38 + 6, y - R + 2); ctx.fill(); }
    ctx.fillStyle = phase >= 3 ? "#ff6b7d" : "#e2b6ff";
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + ux * R * 0.4 - uy * R * 0.35 * s, y + uy * R * 0.4 + ux * R * 0.35 * s, 4, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

// The update walkthrough shows a few spots inside the Caverns from the surface. It must never give away the
// layout: everything you haven't explored yourself stays black, apart from the one spot each stop is about
// (peeks: [x, y, r] in world pixels). Showing a stop doesn't count as exploring it either.
export function drawTourFog(ctx, left, top, vw, vh, peeks = []) {
  const x0 = Math.max(0, Math.floor(left / TILE) - CAVE_MAP.x0), x1 = Math.min(W - 1, Math.floor((left + vw) / TILE) - CAVE_MAP.x0);
  const y0 = Math.max(0, Math.floor(top / TILE) - CAVE_MAP.y0), y1 = Math.min(Hh - 1, Math.floor((top + vh) / TILE) - CAVE_MAP.y0);
  const feather = 2 * TILE;
  ctx.save(); ctx.fillStyle = "#07090d";
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (seen[y * W + x]) continue;
    const px = (CAVE_MAP.x0 + x + 0.5) * TILE, py = (CAVE_MAP.y0 + y + 0.5) * TILE;
    let a = 1;
    for (const [qx, qy, r] of peeks) { const d = Math.hypot(px - qx, py - qy) - r; if (d <= 0) { a = 0; break; } a = Math.min(a, d / feather); }
    if (a <= 0) continue;
    ctx.globalAlpha = Math.min(1, a); ctx.fillRect((CAVE_MAP.x0 + x) * TILE - 0.5, (CAVE_MAP.y0 + y) * TILE - 0.5, TILE + 1, TILE + 1);
  }
  ctx.restore();
}
