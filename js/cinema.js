// ---------------------------------------------------------------------------
// Cinematics (v50)
//
// Full-screen scenes drawn on one canvas with the game's own cube characters, each wearing their real skin:
//   king / kingAsleep        someone takes the crown (server-wide)
//   worldbreaker / warden / blackbeard / you   a boss goes down (everyone who helped), top player lands the final blow
//   release                  Update 50 opens (server-wide, can't be skipped)
//   swordOfLife / swordOfDeath / godComplex / dictator / theOne   a one-of-a-kind token item changes hands (server-wide)
//
// Nothing graphic: hits are light and sparks, bosses break into shards or motes. No strobing: every flash is a
// single soft fade, at most one every half second, and prefers-reduced-motion turns off shake and most flashes.
// Each scene runs for exactly CINEMA_MS[kind] (shared with the server, which protects watchers for that long).
// ---------------------------------------------------------------------------
import { drawLook } from "./cc-acc.js";
import { CINEMA_MS, CINEMA_UNSKIPPABLE, CINEMA_TEAM_MAX } from "./shared/cinema.js";
import * as audio from "./audio.js";

const FONT = "Outfit, system-ui, sans-serif";
const W = 960, H = 540;
const GROUND = 430;
const DEFAULT_LOOK = { s: "default", a: {} };

// ---- tiny helpers ----------------------------------------------------------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const ease = (x) => x * x * (3 - 2 * x);
const easeIn = (x) => x * x;
const easeOut = (x) => 1 - (1 - x) * (1 - x);
const easeOut3 = (x) => 1 - Math.pow(1 - x, 3);
const easeBack = (x) => { const c = 2.2; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const bell = (t, a, b) => { const k = seg(t, a, b); return Math.sin(k * Math.PI); };
const TAU = Math.PI * 2;
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
const hash = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

// Scene time can run slower than real time (slow motion, hit-stop). slows = [[from, to, rate], ...] in scene seconds.
// The rate eases in and out (RAMP seconds either side) so slow motion never snaps on or off.
function makeClock(slows) {
  if (!slows.length) return (real) => real;
  const RAMP = 0.14, DT = 1 / 480;
  const rate = (te) => { let r = 1; for (const [a, b, sl] of slows) { const k = Math.min(seg(te, a - RAMP, a), 1 - seg(te, b, b + RAMP)); if (k > 0) r = Math.min(r, lerp(1, sl, ease(k))); } return r; };
  const table = [0];
  return (real) => {
    const i = Math.max(0, real / DT);
    while (table.length <= i + 1) { const t = table[table.length - 1]; table.push(t + rate(t) * DT); }
    const i0 = Math.floor(i); return lerp(table[i0], table[i0 + 1], i - i0);
  };
}
// Camera keyframes [t, x, y, zoom] (world point at the centre of the screen).
function camAt(keys, t) {
  if (t <= keys[0][0]) return { x: keys[0][1], y: keys[0][2], z: keys[0][3] };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t <= b[0]) { const k = ease(seg(t, a[0], b[0])); return { x: lerp(a[1], b[1], k), y: lerp(a[2], b[2], k), z: lerp(a[3], b[3], k) }; }
  }
  const l = keys[keys.length - 1]; return { x: l[1], y: l[2], z: l[3] };
}

// ---- characters --------------------------------------------------------------
// who = { name, hue, look }. Pivot at the feet so leaning and squashing look grounded.
// o.eyes: "open" | "closed" | "glow" (golden, for a new King) | "x" ; o.eyeGlow 0..1 adds the bloom.
function cube(c, who, x, foot, s, o = {}) {
  const { fx = 1, fy = 0, tilt = 0, sx = 1, sy = 1, alpha = 1, eyes = "open", eyeGlow = 0, tint = null, tintA = 0 } = o;
  if (alpha <= 0.005) return;
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, foot); c.rotate(tilt); c.scale(sx, sy);
  const px = -s / 2, py = -s;
  drawLook(c, who?.look || DEFAULT_LOOK, px, py, s, `hsl(${who?.hue ?? 205} 70% 55%)`, performance.now());
  if (tint && tintA > 0) { c.globalAlpha *= tintA; c.fillStyle = tint; c.fillRect(px, py, s, s); c.globalAlpha /= tintA; }
  c.lineWidth = Math.max(2, s / 18); c.strokeStyle = "rgba(0,0,0,.6)"; c.lineJoin = "miter"; c.strokeRect(px, py, s, s);
  const l = Math.hypot(fx, fy) || 1, ux = fx / l, uy = fy / l;
  const ex = ux * s * 0.2, ey = -s * 0.52 + uy * s * 0.13, gap = s * 0.14, es = s * 0.13;
  if (eyes === "none") { /* seen from behind */ }
  else if (eyes === "narrow") {
    c.fillStyle = "#14202a";
    for (const d of [-1, 1]) { c.save(); c.translate(ex + d * gap, ey); c.rotate(d * 0.18); c.fillRect(-es * 0.6, -es * 0.18, es * 1.2, es * 0.42); c.restore(); }
    if (eyeGlow > 0) { c.save(); c.globalCompositeOperation = "lighter"; c.fillStyle = `rgba(255,255,255,${0.9 * eyeGlow})`; for (const d of [-1, 1]) c.fillRect(ex + d * gap - es * 0.1, ey - es * 0.1, es * 0.22, es * 0.12); c.restore(); }
  } else if (eyes === "closed") {
    c.strokeStyle = "#14202a"; c.lineWidth = Math.max(2, s * 0.035);
    for (const d of [-1, 1]) { c.beginPath(); c.moveTo(ex + d * gap - es * 0.6, ey + es * 0.2); c.quadraticCurveTo(ex + d * gap, ey + es * 0.55, ex + d * gap + es * 0.6, ey + es * 0.2); c.stroke(); }
  } else if (eyes === "x") {
    c.strokeStyle = "#14202a"; c.lineWidth = Math.max(2, s * 0.03);
    for (const d of [-1, 1]) { const cx = ex + d * gap; c.beginPath(); c.moveTo(cx - es / 2, ey - es / 2); c.lineTo(cx + es / 2, ey + es / 2); c.moveTo(cx + es / 2, ey - es / 2); c.lineTo(cx - es / 2, ey + es / 2); c.stroke(); }
  } else {
    const gold = eyes === "glow";
    if (gold && eyeGlow > 0) {
      c.save(); c.globalCompositeOperation = "lighter";
      for (const d of [-1, 1]) {
        const g = c.createRadialGradient(ex + d * gap, ey, 0, ex + d * gap, ey, s * 0.42);
        g.addColorStop(0, `rgba(255,214,64,${0.85 * eyeGlow})`); g.addColorStop(0.35, `rgba(255,170,20,${0.35 * eyeGlow})`); g.addColorStop(1, "rgba(255,150,0,0)");
        c.fillStyle = g; c.fillRect(ex + d * gap - s * 0.45, ey - s * 0.45, s * 0.9, s * 0.9);
      }
      c.restore();
    }
    c.fillStyle = gold ? `rgb(${Math.round(lerp(20, 255, eyeGlow))},${Math.round(lerp(32, 220, eyeGlow))},${Math.round(lerp(42, 70, eyeGlow))})` : "#14202a";
    c.fillRect(ex - gap - es / 2, ey - es / 2, es, es * 1.15);
    c.fillRect(ex + gap - es / 2, ey - es / 2, es, es * 1.15);
    if (gold && eyeGlow > 0.5) { c.fillStyle = `rgba(255,255,235,${(eyeGlow - 0.5) * 1.6})`; c.fillRect(ex - gap - es * 0.18, ey - es * 0.25, es * 0.36, es * 0.36); c.fillRect(ex + gap - es * 0.18, ey - es * 0.25, es * 0.36, es * 0.36); }
  }
  c.restore();
}
function shadow(c, x, y, s, lift = 0, a = 1) {
  c.save(); c.globalAlpha *= 0.34 * a * (1 - clamp(lift / 220) * 0.6); c.fillStyle = "#000";
  c.beginPath(); c.ellipse(x, y + 3, s * 0.55 * (1 - clamp(lift / 300) * 0.4), s * 0.12, 0, 0, TAU); c.fill(); c.restore();
}
// The game's sword: blade, crossguard, square hand and a thin arm. glow: colour string for an aura blade.
function sword(c, shx, shy, ang, s, o = {}) {
  const { glow = null, blade = "#e9eef2", edge = "#9fb0bc", len = 1.5, alpha = 1, noHand = false } = o; // noHand: a sword nobody is holding
  const hand = s * 0.5, bl = s * len, t = s * 0.06;
  const hx = shx + Math.cos(ang) * hand, hy = shy + Math.sin(ang) * hand;
  c.save(); c.globalAlpha *= alpha;
  c.lineCap = "butt"; c.lineWidth = s * 0.06; c.strokeStyle = "rgba(60,40,25,.85)";
  if (!noHand) { c.beginPath(); c.moveTo(shx, shy); c.lineTo(hx, hy); c.stroke(); }
  c.translate(hx, hy); c.rotate(ang);
  if (glow) {
    c.save(); c.globalCompositeOperation = "lighter"; c.shadowColor = glow; c.shadowBlur = s * 0.4;
    c.fillStyle = glow; c.globalAlpha *= 0.55; c.fillRect(s * 0.06, -t * 2.4, bl + s * 0.1, t * 4.8); c.restore();
  }
  c.fillStyle = blade; c.fillRect(s * 0.06, -t, bl, t * 2);
  c.fillStyle = edge; c.fillRect(s * 0.06, -t * 0.28, bl, t * 0.56);
  c.fillStyle = blade; c.beginPath(); c.moveTo(s * 0.06 + bl, -t); c.lineTo(s * 0.06 + bl + s * 0.16, 0); c.lineTo(s * 0.06 + bl, t); c.closePath(); c.fill();
  c.fillStyle = "#8a6a3b"; c.fillRect(s * 0.03, -s * 0.15, s * 0.055, s * 0.3);
  if (noHand) { c.fillStyle = "#5a3a1e"; c.fillRect(-s * 0.14, -s * 0.045, s * 0.2, s * 0.09); }
  else {
    c.fillStyle = "#f1c9a0"; c.fillRect(-s * 0.11, -s * 0.11, s * 0.22, s * 0.22);
    c.lineWidth = 2; c.strokeStyle = "rgba(0,0,0,.6)"; c.strokeRect(-s * 0.11, -s * 0.11, s * 0.22, s * 0.22);
  }
  c.restore();
  return { tipX: hx + Math.cos(ang) * (bl + s * 0.2), tipY: hy + Math.sin(ang) * (bl + s * 0.2) };
}
// A little cube hand on a short arm, for holding things (crowns, items, pokes). Same hand as on the sword.
function hand(c, shx, shy, hx, hy, s, a = 1) {
  if (a <= 0) return;
  c.save(); c.globalAlpha *= a; c.lineCap = "butt"; c.lineWidth = s * 0.06; c.strokeStyle = "rgba(60,40,25,.85)";
  c.beginPath(); c.moveTo(shx, shy); c.lineTo(hx, hy); c.stroke();
  c.fillStyle = "#f1c9a0"; c.fillRect(hx - s * 0.11, hy - s * 0.11, s * 0.22, s * 0.22);
  c.lineWidth = 2; c.strokeStyle = "rgba(0,0,0,.6)"; c.strokeRect(hx - s * 0.11, hy - s * 0.11, s * 0.22, s * 0.22);
  c.restore();
}
// A swing trail: a fading arc of light around the shoulder.
function slashArc(c, x, y, r, from, to, k, color = "#fffaf0", width = 1) {
  if (k <= 0 || k >= 1) return;
  c.save(); c.globalCompositeOperation = "lighter"; c.lineCap = "round";
  for (let i = 0; i < 8; i++) {
    const a0 = lerp(from, to, i / 8), a1 = lerp(from, to, (i + 1) / 8);
    c.globalAlpha = (1 - k) * (i + 1) / 8 * 0.9; c.strokeStyle = color; c.lineWidth = (2 + i * 1.8) * width;
    c.beginPath(); c.arc(x, y, r, Math.min(a0, a1), Math.max(a0, a1)); c.stroke();
  }
  c.restore();
}
function crown(c, x, y, s, rot = 0, glow = 0) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s / 24, s / 24);
  if (glow > 0) { c.save(); c.globalCompositeOperation = "lighter"; const g = c.createRadialGradient(0, -2, 1, 0, -2, 30); g.addColorStop(0, `rgba(255,220,120,${0.7 * glow})`); g.addColorStop(1, "rgba(255,200,80,0)"); c.fillStyle = g; c.fillRect(-32, -34, 64, 64); c.restore(); }
  c.fillStyle = "#f2b84b"; c.strokeStyle = "#fff3c4"; c.lineWidth = 1.5; c.lineJoin = "round";
  c.beginPath(); c.moveTo(-11, 7); c.lineTo(-9, -7); c.lineTo(-4, -1); c.lineTo(0, -9); c.lineTo(4, -1); c.lineTo(9, -7); c.lineTo(11, 7); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = "#d9952c"; c.fillRect(-11, 3.5, 22, 3.5);
  c.fillStyle = "#ff6b6b"; c.beginPath(); c.arc(-9, -7, 1.8, 0, TAU); c.arc(9, -7, 1.8, 0, TAU); c.fill();
  c.fillStyle = "#6bd6ff"; c.beginPath(); c.arc(0, -9, 2, 0, TAU); c.fill();
  c.restore();
}
function plate(c, text, x, y, color = "#ffffff", size = 15, a = 1) {
  if (a <= 0 || !text) return;
  c.save(); c.globalAlpha *= a;
  c.font = `800 ${size}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle";
  const w = Math.ceil(c.measureText(text).width) + size * 1.3, h = size * 1.7;
  c.fillStyle = "rgba(10,10,18,.82)"; rrect(c, x - w / 2, y - h, w, h, h / 2); c.fill();
  c.lineWidth = 2; c.strokeStyle = color; c.stroke();
  c.fillStyle = color; c.fillText(text, x, y - h / 2 + 0.5);
  c.restore();
}
function bubble(c, text, x, y, k, size = 22) {
  if (k <= 0) return;
  c.save(); c.translate(x, y); c.scale(k, k);
  c.font = `800 ${size}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle";
  const w = Math.max(48, c.measureText(text).width + 30), h = size * 1.9;
  c.fillStyle = "#fff8ec"; rrect(c, -w / 2, -h - 12, w, h, 14); c.fill();
  c.beginPath(); c.moveTo(-8, -13); c.lineTo(8, -13); c.lineTo(0, 0); c.closePath(); c.fill();
  c.fillStyle = "#2a2018"; c.fillText(text, 0, -h / 2 - 11);
  c.restore();
}

// ---- effects ---------------------------------------------------------------------
// Particles are worked out from their start time, so any frame can be drawn on its own (and skipping is free).
function burst(c, x, y, te, t0, o = {}) {
  const { n = 24, speed = 260, life = 0.9, size = 6, color = "#fff2c2", gravity = 300, seed = 1, spread = TAU, dir = -Math.PI / 2, glow = true, shape = "sq" } = o;
  const age = te - t0; if (age < 0 || age > life * 1.6) return;
  const R = rng(seed);
  c.save(); if (glow) c.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) {
    const a = dir + (R() - 0.5) * spread, v = speed * (0.35 + R() * 0.8), l = life * (0.6 + R() * 0.8), sz = size * (0.5 + R());
    if (age > l) continue;
    const k = age / l, px = x + Math.cos(a) * v * age, py = y + Math.sin(a) * v * age + gravity * age * age * 0.5;
    c.globalAlpha = (1 - k) * (1 - k);
    c.fillStyle = typeof color === "function" ? color(R()) : color;
    const s2 = sz * (1 - k * 0.6);
    if (shape === "shard") { c.save(); c.translate(px, py); c.rotate(age * 8 * (R() - 0.5)); c.beginPath(); c.moveTo(0, -s2); c.lineTo(s2 * 0.6, 0); c.lineTo(0, s2); c.lineTo(-s2 * 0.6, 0); c.closePath(); c.fill(); c.restore(); }
    else c.fillRect(px - s2 / 2, py - s2 / 2, s2, s2);
  }
  c.restore();
}
function ring(c, x, y, te, t0, o = {}) {
  const { r = 260, life = 0.7, color = "255,236,180", width = 10, squash = 0.32 } = o;
  const k = seg(te, t0, t0 + life); if (k <= 0 || k >= 1) return;
  c.save(); c.globalCompositeOperation = "lighter"; c.translate(x, y); c.scale(1, squash);
  c.strokeStyle = `rgba(${color},${(1 - k) * 0.9})`; c.lineWidth = width * (1 - k * 0.7);
  c.beginPath(); c.arc(0, 0, r * easeOut3(k), 0, TAU); c.stroke(); c.restore();
}
function rays(c, x, y, a, o = {}) {
  if (a <= 0) return;
  const { n = 14, len = 700, color = "255,226,140", spin = 0, width = 0.09 } = o;
  c.save(); c.globalCompositeOperation = "lighter"; c.translate(x, y); c.rotate(spin);
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TAU, w = width * (0.6 + ((i * 7) % 5) / 5);
    const g = c.createLinearGradient(0, 0, Math.cos(ang) * len, Math.sin(ang) * len);
    g.addColorStop(0, `rgba(${color},${0.55 * a})`); g.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(ang - w) * len, Math.sin(ang - w) * len); c.lineTo(Math.cos(ang + w) * len, Math.sin(ang + w) * len); c.closePath(); c.fill();
  }
  c.restore();
}
function glowAt(c, x, y, r, color, a) {
  if (a <= 0) return;
  c.save(); c.globalCompositeOperation = "lighter";
  const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${color},${a})`); g.addColorStop(1, `rgba(${color},0)`);
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore();
}
// Motes drifting up (embers, light, dust), deterministic.
function motes(c, te, o = {}) {
  const { n = 40, seed = 3, x0 = -200, x1 = 1200, y0 = 520, rise = 380, color = "255,190,110", size = 3, speed = 0.12, a = 1 } = o;
  if (a <= 0) return;
  const R = rng(seed);
  c.save(); c.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) {
    const bx = lerp(x0, x1, R()), ph = R(), sp = speed * (0.6 + R()), sz = size * (0.5 + R());
    const k = (ph + te * sp) % 1, px = bx + Math.sin(te * 0.8 + i) * 20, py = y0 - k * rise;
    c.globalAlpha = Math.sin(k * Math.PI) * 0.8 * a; c.fillStyle = `rgb(${color})`; c.fillRect(px, py, sz, sz);
  }
  c.restore();
}
function speedLines(c, a, dir = 1, seed = 5) {
  if (a <= 0) return;
  const R = rng(seed);
  c.save(); c.globalAlpha = a * 0.5; c.strokeStyle = "#ffffff";
  for (let i = 0; i < 26; i++) {
    const y = R() * H, len = 120 + R() * 260, x = ((R() * W * 2 + performance.now() * (1.6 + R()) * dir) % (W * 1.6)) - W * 0.3;
    c.lineWidth = 1 + R() * 2.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x - len * dir, y); c.stroke();
  }
  c.restore();
}
function damageNum(c, text, x, y, te, t0, color = "#ffe08a") {
  const k = seg(te, t0, t0 + 0.9); if (k <= 0 || k >= 1) return;
  c.save(); c.globalAlpha = 1 - easeIn(k); c.font = `900 ${Math.round(22 + 10 * (1 - k))}px ${FONT}`; c.textAlign = "center";
  c.lineWidth = 4; c.strokeStyle = "rgba(0,0,0,.75)"; c.strokeText(text, x, y - 60 * easeOut(k)); c.fillStyle = color; c.fillText(text, x, y - 60 * easeOut(k));
  c.restore();
}
// Big titles: they slam in, then settle. style: gradient colours [top, bottom], stroke, glow.
function title(c, text, x, y, size, k, style = {}) {
  if (k <= 0) return;
  const { top = "#fff6d0", bottom = "#f2b84b", stroke = "rgba(40,20,0,.85)", glow = "rgba(255,190,60,.9)", out = 0, spacing = 2 } = style;
  const inK = clamp(k / 0.25), sc = 1 + 0.6 * (1 - easeOut3(inK)), a = inK * (1 - out);
  if (a <= 0) return;
  c.save(); c.translate(x, y); c.scale(sc, sc); c.globalAlpha *= a;
  c.font = `900 ${size}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle";
  if (c.letterSpacing !== undefined) c.letterSpacing = `${spacing}px`;
  const g = c.createLinearGradient(0, -size / 2, 0, size / 2); g.addColorStop(0, top); g.addColorStop(1, bottom);
  c.shadowColor = glow; c.shadowBlur = size * 0.45;
  c.lineWidth = Math.max(3, size / 10); c.strokeStyle = stroke; c.strokeText(text, 0, 0);
  c.shadowBlur = 0; c.fillStyle = g; c.fillText(text, 0, 0);
  c.restore();
}
function subtitle(c, text, x, y, size, a, color = "#f4ead2") {
  if (a <= 0 || !text) return;
  c.save(); c.globalAlpha *= a; c.font = `700 ${size}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle";
  c.lineWidth = 4; c.strokeStyle = "rgba(0,0,0,.7)"; c.strokeText(text, x, y); c.fillStyle = color; c.fillText(text, x, y);
  c.restore();
}
// A short line of names, trimmed so it fits.
function namesLine(list, max = 6) {
  const names = list.slice(0, max).map((p) => p.name);
  return names.join(" · ");
}

export const _helpers = { makeClock, camAt, clamp, seg };

// ---- camera + layers ----------------------------------------------------------------
function applyCam(c, cam, sh, f = 1, base = { x: 480, y: 300 }) {
  const x = base.x + (cam.x - base.x) * f, y = base.y + (cam.y - base.y) * f, z = 1 + (cam.z - 1) * f;
  c.translate(W / 2 + sh.x * f, H / 2 + sh.y * f); c.scale(z, z); c.translate(-x, -y);
}
function layer(c, cam, sh, f, fn) { c.save(); applyCam(c, cam, sh, f); fn(); c.restore(); }
function skyGrad(c, stops) { const g = c.createLinearGradient(0, 0, 0, H); stops.forEach(([o, col]) => g.addColorStop(o, col)); c.fillStyle = g; c.fillRect(0, 0, W, H); }
const R0 = rng(99);
const STARS = Array.from({ length: 90 }, () => ({ x: R0() * W, y: R0() * 300, r: 0.5 + R0() * 1.3, ph: R0() * 6.28 }));
function stars(c, te, a = 1) { for (const s of STARS) { c.globalAlpha = a * (0.35 + 0.3 * Math.sin(te * 1.2 + s.ph)); c.fillStyle = "#fff"; c.fillRect(s.x, s.y, s.r * 1.5, s.r * 1.5); } c.globalAlpha = 1; }

// Throne hall (the crown scenes).
function bgThrone(c, te, cam, sh) {
  skyGrad(c, [[0, "#140a18"], [0.55, "#2a1326"], [1, "#3a1a1c"]]);
  layer(c, cam, sh, 0.3, () => { // tall moonlit windows
    for (let i = -3; i < 9; i++) {
      const x = i * 230 + 40;
      c.fillStyle = "#0d0812"; c.fillRect(x - 10, 20, 120, 330);
      const g = c.createLinearGradient(0, 40, 0, 320); g.addColorStop(0, "rgba(120,140,220,.45)"); g.addColorStop(1, "rgba(60,60,120,.1)");
      c.fillStyle = g; c.beginPath(); c.moveTo(x, 330); c.lineTo(x, 90); c.arc(x + 50, 90, 50, Math.PI, 0); c.lineTo(x + 100, 330); c.closePath(); c.fill();
      c.strokeStyle = "rgba(20,14,30,.9)"; c.lineWidth = 5; c.beginPath(); c.moveTo(x + 50, 40); c.lineTo(x + 50, 330); c.moveTo(x, 200); c.lineTo(x + 100, 200); c.stroke();
    }
  });
  layer(c, cam, sh, 0.65, () => { // pillars, banners, torches
    for (let i = -3; i < 10; i++) {
      const x = i * 300 - 60;
      const pg = c.createLinearGradient(x, 0, x + 70, 0); pg.addColorStop(0, "#3d3442"); pg.addColorStop(0.5, "#6b5e70"); pg.addColorStop(1, "#2c2531");
      c.fillStyle = pg; c.fillRect(x, -40, 70, GROUND + 20); c.fillStyle = "#7d6f82"; c.fillRect(x - 10, GROUND - 40, 90, 20); c.fillRect(x - 10, -40, 90, 24);
      const bx = x + 150; // banner
      c.fillStyle = "#7a1622"; c.beginPath(); c.moveTo(bx, 40); c.lineTo(bx + 80, 40); c.lineTo(bx + 80, 250); c.lineTo(bx + 40, 222); c.lineTo(bx, 250); c.closePath(); c.fill();
      c.fillStyle = "#c9932f"; c.fillRect(bx, 40, 80, 8);
      crown(c, bx + 40, 120, 46, 0);
      const fl = 0.85 + Math.sin(te * 7 + i) * 0.08 + Math.sin(te * 3.1 + i * 2) * 0.06; // torch
      c.fillStyle = "#2b2228"; c.fillRect(x + 28, 170, 14, 34);
      c.fillStyle = `rgba(255,170,60,${fl})`; c.beginPath(); c.ellipse(x + 35, 160, 10, 18 * fl, 0, 0, TAU); c.fill();
      glowAt(c, x + 35, 160, 170, "255,150,60", 0.32 * fl);
    }
  });
}
function floorThrone(c) {
  const g = c.createLinearGradient(0, GROUND - 20, 0, GROUND + 200); g.addColorStop(0, "#4a3d48"); g.addColorStop(1, "#211a22");
  c.fillStyle = g; c.fillRect(-1500, GROUND - 14, 4500, 400);
  c.strokeStyle = "rgba(0,0,0,.25)"; c.lineWidth = 2;
  for (let x = -1500; x < 3000; x += 90) { c.beginPath(); c.moveTo(x, GROUND - 14); c.lineTo(x - 60, GROUND + 200); c.stroke(); }
  c.fillStyle = "#8c1d2b"; c.fillRect(-1500, GROUND - 4, 4500, 34); c.fillStyle = "#d4a13c"; c.fillRect(-1500, GROUND - 6, 4500, 3); c.fillRect(-1500, GROUND + 30, 4500, 3);
}

// Open country to the coast (the release scene): grass, a road, then beach and the sea.
const R1 = rng(17);
const HILLS = Array.from({ length: 40 }, (_, i) => ({ x: -800 + i * 150 + R1() * 60, w: 260 + R1() * 200, h: 60 + R1() * 90 }));
const TREES = Array.from({ length: 70 }, (_, i) => ({ x: -600 + i * 58 + R1() * 30, s: 0.7 + R1() * 0.6 }));
const SHORE = 3300; // world x where the beach starts
function bgCountry(c, te, cam, sh, dusk = 0) {
  skyGrad(c, [[0, lerp2("#3f7fc4", "#2a1f4a", dusk)], [0.6, lerp2("#a9d4f0", "#e0795a", dusk)], [1, lerp2("#f1e3b8", "#f2b36a", dusk)]]);
  if (dusk > 0) { glowAt(c, W * 0.72, H * 0.62, 340, "255,170,90", 0.5 * dusk); c.fillStyle = `rgba(255,210,150,${0.9 * dusk})`; c.beginPath(); c.arc(W * 0.72, H * 0.62, 46, 0, TAU); c.fill(); }
  layer(c, cam, sh, 0.12, () => { c.fillStyle = "#6f86a6"; for (const h of HILLS) { c.beginPath(); c.moveTo(h.x, GROUND - 60); c.lineTo(h.x + h.w / 2, GROUND - 60 - h.h * 1.6); c.lineTo(h.x + h.w, GROUND - 60); c.fill(); } });
  layer(c, cam, sh, 0.35, () => { c.fillStyle = "#4f7d55"; for (const h of HILLS) { c.beginPath(); c.ellipse(h.x + 40, GROUND - 40, h.w * 0.7, h.h, 0, Math.PI, 0); c.fill(); }
    // a city on the way (the game's cities)
    for (let i = 0; i < 9; i++) { const bx = 1300 + i * 46, bh = 50 + ((i * 37) % 60); c.fillStyle = "#566270"; c.fillRect(bx, GROUND - 40 - bh, 40, bh); c.fillStyle = "rgba(255,220,150,.6)"; for (let y = GROUND - 30 - bh; y < GROUND - 50; y += 16) c.fillRect(bx + 8, y, 8, 8); } });
}
function lerp2(a, b, t) { // colour lerp for #rrggbb
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], t))).join(",")})`;
}
function groundCountry(c, te) {
  c.fillStyle = "#4d8b4f"; c.fillRect(-1500, GROUND - 20, SHORE + 1500, 420);
  c.fillStyle = "#3f7a43"; for (let x = -1500; x < SHORE; x += 40) c.fillRect(x, GROUND - 20, 20, 6);
  c.fillStyle = "#b49a6c"; c.fillRect(-1500, GROUND - 6, SHORE + 1500, 40); c.fillStyle = "#9c845a"; c.fillRect(-1500, GROUND - 6, SHORE + 1500, 4);
  for (const t of TREES) { if (t.x > SHORE - 200) continue; const x = t.x, s = t.s; c.fillStyle = "#4b3628"; c.fillRect(x - 6 * s, GROUND - 90 * s, 12 * s, 76 * s); c.fillStyle = "#2f6b3c"; c.fillRect(x - 34 * s, GROUND - 150 * s, 68 * s, 70 * s); c.fillStyle = "#3d8a4c"; c.fillRect(x - 26 * s, GROUND - 176 * s, 52 * s, 34 * s); }
  // beach and sea
  c.fillStyle = "#e8d39a"; c.fillRect(SHORE, GROUND - 20, 700, 420); c.fillStyle = "#d9c07f"; for (let x = SHORE; x < SHORE + 700; x += 34) c.fillRect(x, GROUND + 6 + (x % 3) * 9, 14, 4);
  const sx = SHORE + 640;
  const sg = c.createLinearGradient(0, GROUND - 40, 0, GROUND + 300); sg.addColorStop(0, "#3d9ad6"); sg.addColorStop(1, "#13466f");
  c.fillStyle = sg; c.fillRect(sx, GROUND - 26, 4000, 420);
  c.strokeStyle = "rgba(235,250,255,.7)"; c.lineWidth = 3;
  for (let i = 0; i < 40; i++) { const wx = sx + 20 + i * 95 + Math.sin(te * 1.3 + i) * 14, wy = GROUND - 10 + (i % 4) * 22; c.beginPath(); c.moveTo(wx, wy); c.quadraticCurveTo(wx + 20, wy - 8, wx + 40, wy); c.stroke(); }
  c.fillStyle = "rgba(255,255,255,.75)"; for (let i = 0; i < 6; i++) { const fx = sx + 6 + i * 22 + Math.sin(te * 2 + i) * 6; c.beginPath(); c.ellipse(fx, GROUND - 24 + (i % 2) * 6, 14, 4, 0, 0, TAU); c.fill(); }
}
// The open sea seen from the beach: horizon, distant islands and ships.
function seaHorizon(c, te, a) {
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const hy = 250;
  const sg = c.createLinearGradient(0, hy, 0, H); sg.addColorStop(0, "#2e7fbf"); sg.addColorStop(1, "#0d3558");
  c.fillStyle = sg; c.fillRect(0, hy, W, H - hy);
  c.fillStyle = "rgba(255,220,160,.55)"; for (let i = 0; i < 18; i++) { const y = hy + 8 + i * 14, w = 40 + i * 10; c.fillRect(W * 0.72 - w / 2 + Math.sin(te * 2 + i) * 8, y, w, 2 + i * 0.2); }
  const isl = (x, s, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, hy + 2, 60 * s, 14 * s, 0, Math.PI, 0); c.fill(); c.fillStyle = "#2f6b3c"; c.beginPath(); c.ellipse(x, hy - 4 * s, 34 * s, 12 * s, 0, Math.PI, 0); c.fill(); };
  isl(160, 0.8, "#d9c07f"); isl(470, 0.55, "#d9c07f");
  c.fillStyle = "#0f2a24"; c.beginPath(); c.ellipse(860, hy + 2, 70, 16, 0, Math.PI, 0); c.fill(); glowAt(c, 860, hy - 8, 90, "120,255,180", 0.35 + 0.1 * Math.sin(te * 2));
  const ship = (x, s, black) => { c.fillStyle = black ? "#16141a" : "#6b4a2c"; c.beginPath(); c.moveTo(x - 30 * s, hy - 2); c.lineTo(x + 30 * s, hy - 2); c.lineTo(x + 22 * s, hy + 8 * s); c.lineTo(x - 22 * s, hy + 8 * s); c.fill(); c.fillStyle = black ? "#222" : "#f4efe2"; c.beginPath(); c.moveTo(x, hy - 46 * s); c.lineTo(x + 22 * s, hy - 8 * s); c.lineTo(x, hy - 8 * s); c.fill(); };
  ship(330 + te * 6, 0.7, false); ship(640 - te * 3, 1.1, true);
  c.restore();
}

// Colosseum at dusk (Elder Worldbreaker).
function bgArena(c, te, cam, sh) {
  skyGrad(c, [[0, "#2a0f12"], [0.5, "#7a2a18"], [0.85, "#d8742c"], [1, "#f0a447"]]);
  layer(c, cam, sh, 0.25, () => {
    c.fillStyle = "#3a1a14";
    for (let i = -6; i < 14; i++) { const x = i * 110; c.fillRect(x, 120, 90, GROUND - 120); c.fillStyle = "#2a120e"; c.beginPath(); c.arc(x + 45, 190, 30, Math.PI, 0); c.rect(x + 15, 190, 60, 90); c.fill(); c.fillStyle = "#3a1a14"; }
    c.fillStyle = "#4a2318"; c.fillRect(-800, 100, 2600, 24);
  });
  layer(c, cam, sh, 0.6, () => {
    for (let i = -3; i < 8; i++) { const x = i * 340 + 40, fl = 0.85 + Math.sin(te * 6 + i) * 0.1; c.fillStyle = "#2a1e1a"; c.fillRect(x, GROUND - 120, 30, 110); c.fillStyle = `rgba(255,150,40,${fl})`; c.beginPath(); c.ellipse(x + 15, GROUND - 132, 18, 26 * fl, 0, 0, TAU); c.fill(); glowAt(c, x + 15, GROUND - 130, 200, "255,140,40", 0.35 * fl); }
  });
}
function floorStone(c, col1 = "#5b4636", col2 = "#2c221c", crack = "rgba(0,0,0,.3)") {
  const g = c.createLinearGradient(0, GROUND - 20, 0, GROUND + 220); g.addColorStop(0, col1); g.addColorStop(1, col2);
  c.fillStyle = g; c.fillRect(-1500, GROUND - 16, 4500, 420);
  c.strokeStyle = crack; c.lineWidth = 2;
  for (let x = -1500; x < 3000; x += 120) { c.beginPath(); c.moveTo(x, GROUND - 16); c.lineTo(x + 30, GROUND + 40); c.lineTo(x + 10, GROUND + 200); c.stroke(); }
}

// Crystal cave (Cavern Warden).
const R2 = rng(23);
const STALAC = Array.from({ length: 40 }, (_, i) => ({ x: -700 + i * 70 + R2() * 40, h: 40 + R2() * 140, w: 20 + R2() * 30 }));
const CRYST = Array.from({ length: 22 }, (_, i) => ({ x: -600 + i * 130 + R2() * 60, h: 30 + R2() * 70, hue: 270 + R2() * 50 }));
function bgCave(c, te, cam, sh) {
  skyGrad(c, [[0, "#07040d"], [0.6, "#160b26"], [1, "#24123a"]]);
  layer(c, cam, sh, 0.3, () => { c.fillStyle = "#120a1e"; for (const s of STALAC) { c.beginPath(); c.moveTo(s.x, -60); c.lineTo(s.x + s.w, -60); c.lineTo(s.x + s.w / 2, s.h + 40); c.fill(); } c.fillStyle = "#1a0f2a"; c.fillRect(-900, GROUND - 120, 3000, 140); });
  layer(c, cam, sh, 0.65, () => {
    for (const k of CRYST) {
      const p = 0.7 + Math.sin(te * 1.5 + k.x) * 0.2;
      glowAt(c, k.x, GROUND - 40, 120, k.hue > 300 ? "255,110,220" : "170,110,255", 0.28 * p);
      c.fillStyle = `hsl(${k.hue} 80% ${50 + p * 15}%)`;
      c.beginPath(); c.moveTo(k.x - 14, GROUND - 10); c.lineTo(k.x - 4, GROUND - 10 - k.h); c.lineTo(k.x + 6, GROUND - 10); c.fill();
      c.beginPath(); c.moveTo(k.x + 2, GROUND - 10); c.lineTo(k.x + 14, GROUND - 10 - k.h * 0.6); c.lineTo(k.x + 22, GROUND - 10); c.fill();
    }
  });
}

// Night storm at sea (Blackbeard). The water line is at GROUND; ships sit on it.
function bgStorm(c, te, cam, sh) {
  skyGrad(c, [[0, "#05080f"], [0.55, "#14213a"], [1, "#223a55"]]);
  stars(c, te, 0.5);
  c.fillStyle = "rgba(230,236,255,.9)"; c.beginPath(); c.arc(760, 90, 34, 0, TAU); c.fill(); glowAt(c, 760, 90, 160, "200,215,255", 0.3);
  c.fillStyle = "rgba(14,20,34,.85)"; for (let i = 0; i < 6; i++) { const x = ((i * 260 + te * 18) % 1500) - 300; c.beginPath(); c.ellipse(x, 120 + (i % 3) * 30, 180, 30, 0, 0, TAU); c.fill(); }
  layer(c, cam, sh, 0.3, () => { c.fillStyle = "#0e2238"; c.fillRect(-1000, GROUND - 70, 3500, 400); c.strokeStyle = "rgba(150,190,230,.25)"; c.lineWidth = 2; for (let i = 0; i < 60; i++) { const x = -1000 + i * 60, y = GROUND - 60 + (i % 5) * 8; c.beginPath(); c.moveTo(x + Math.sin(te + i) * 10, y); c.lineTo(x + 30 + Math.sin(te + i) * 10, y); c.stroke(); } });
}
function seaFront(c, te) {
  const g = c.createLinearGradient(0, GROUND - 10, 0, GROUND + 250); g.addColorStop(0, "rgba(28,70,110,.92)"); g.addColorStop(1, "rgba(6,22,40,1)");
  c.fillStyle = g; c.beginPath(); c.moveTo(-1500, GROUND + 400);
  for (let x = -1500; x <= 3000; x += 30) c.lineTo(x, GROUND + 8 + Math.sin(x * 0.012 + te * 2.2) * 9 + Math.sin(x * 0.031 - te * 1.4) * 5);
  c.lineTo(3000, GROUND + 400); c.closePath(); c.fill();
  c.strokeStyle = "rgba(220,240,255,.55)"; c.lineWidth = 3; c.beginPath();
  for (let x = -1500; x <= 3000; x += 30) { const y = GROUND + 8 + Math.sin(x * 0.012 + te * 2.2) * 9 + Math.sin(x * 0.031 - te * 1.4) * 5; if (x === -1500) c.moveTo(x, y); else c.lineTo(x, y); }
  c.stroke();
}
function rain(c, te, a = 0.35) {
  const R = rng(41); c.save(); c.strokeStyle = `rgba(190,210,240,${a})`; c.lineWidth = 1.2;
  for (let i = 0; i < 90; i++) { const x = (R() * W * 1.3 + te * 120) % (W * 1.3) - 100, y = (R() * H + te * 700 * (0.7 + R() * 0.5)) % H; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 8, y + 22); c.stroke(); }
  c.restore();
}

// The Null Isle: a green digital void with a grid floor.
const R3 = rng(57);
const BITS = Array.from({ length: 70 }, () => ({ x: R3() * 1600 - 300, y: R3() * 520, s: 3 + R3() * 9, sp: 10 + R3() * 40, ph: R3() * 6 }));
function bgNull(c, te, cam, sh, corrupt = 0) {
  skyGrad(c, [[0, "#010604"], [0.6, "#031a10"], [1, "#062a1a"]]);
  layer(c, cam, sh, 0.3, () => { for (const b of BITS) { const y = (b.y - te * b.sp) % 600; c.fillStyle = `rgba(57,217,138,${0.15 + 0.25 * Math.sin(te + b.ph) ** 2})`; c.fillRect(b.x, y < -40 ? y + 600 : y, b.s, b.s); } });
  layer(c, cam, sh, 0.8, () => {
    c.strokeStyle = `rgba(57,217,138,${0.35 + corrupt * 0.2})`; c.lineWidth = 1.5;
    const hz = GROUND - 30;
    for (let i = -30; i <= 30; i++) { c.beginPath(); c.moveTo(480 + i * 40, hz); c.lineTo(480 + i * 160, GROUND + 260); c.stroke(); }
    for (let j = 0; j < 9; j++) { const y = hz + Math.pow(j / 8, 2) * 290; c.beginPath(); c.moveTo(-1500, y); c.lineTo(2500, y); c.stroke(); }
    glowAt(c, 480, hz, 600, "57,217,138", 0.18);
  });
}
function scanlines(c, a = 0.12) { c.save(); c.fillStyle = `rgba(0,0,0,${a})`; for (let y = 0; y < H; y += 3) c.fillRect(0, y, W, 1); c.restore(); }

// Backdrops for the five one-of-a-kind items.
function bgRelic(c, te, kind, cam, sh) {
  if (kind === "swordOfLife") {
    skyGrad(c, [[0, "#173a2a"], [0.55, "#4f8f4a"], [1, "#e6d886"]]);
    glowAt(c, W / 2, H * 0.55, 420, "255,240,170", 0.45);
    layer(c, cam, sh, 0.3, () => { c.fillStyle = "#2f6b3c"; for (let i = -4; i < 12; i++) { c.beginPath(); c.ellipse(i * 140, GROUND - 30, 160, 80, 0, Math.PI, 0); c.fill(); } });
    motes(c, te, { n: 50, color: "170,255,150", rise: 420, y0: 560, size: 4 });
  } else if (kind === "swordOfDeath") {
    skyGrad(c, [[0, "#070205"], [0.6, "#24070d"], [1, "#3c0b12"]]);
    c.fillStyle = "rgba(210,40,50,.85)"; c.beginPath(); c.arc(W * 0.5, 150, 70, 0, TAU); c.fill(); glowAt(c, W * 0.5, 150, 300, "220,40,50", 0.3);
    layer(c, cam, sh, 0.35, () => { c.strokeStyle = "#140507"; c.lineWidth = 8; for (let i = -3; i < 10; i++) { const x = i * 170; c.beginPath(); c.moveTo(x, GROUND); c.lineTo(x + 10, GROUND - 160); c.lineTo(x - 30, GROUND - 220); c.moveTo(x + 10, GROUND - 160); c.lineTo(x + 50, GROUND - 210); c.stroke(); } });
    motes(c, te, { n: 40, color: "255,70,80", rise: 300, y0: 560, size: 3, speed: 0.08 });
  } else if (kind === "godComplex") {
    skyGrad(c, [[0, "#f6e7b8"], [0.5, "#f3c977"], [1, "#e7a24b"]]);
    for (let i = 0; i < 7; i++) { const x = 80 + i * 140, a = 0.12 + 0.06 * Math.sin(te * 0.8 + i); c.fillStyle = `rgba(255,255,240,${a})`; c.fillRect(x - 30, 0, 60, H); }
    c.fillStyle = "rgba(255,255,255,.85)"; for (let i = 0; i < 9; i++) { const x = ((i * 190 + te * 14) % 1400) - 200, y = GROUND + 10 + (i % 3) * 30; c.beginPath(); c.ellipse(x, y, 140, 34, 0, 0, TAU); c.fill(); }
  } else if (kind === "dictator") {
    skyGrad(c, [[0, "#1a0e08"], [0.6, "#3a1d10"], [1, "#5a2a14"]]);
    layer(c, cam, sh, 0.4, () => { for (let i = -4; i < 10; i++) { const x = i * 200; c.fillStyle = "#8a1c1c"; c.beginPath(); c.moveTo(x + 40, 20); c.lineTo(x + 130, 20); c.lineTo(x + 130, 320); c.lineTo(x + 85, 290); c.lineTo(x + 40, 320); c.closePath(); c.fill(); c.fillStyle = "#e0b04a"; c.fillRect(x + 40, 20, 90, 10); c.fillRect(x + 48, 34, 4, 270); c.fillRect(x + 118, 34, 4, 270); crown(c, x + 85, 150, 56, 0, 0.3); } });
  } else { // theOne
    skyGrad(c, [[0, "#0b0703"], [0.5, "#2e1f05"], [1, "#4a3208"]]);
    c.save(); c.translate(W / 2, H * 0.55); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 9; i++) { c.strokeStyle = `rgba(255,214,90,${0.08 + 0.05 * Math.sin(te * 1.5 + i)})`; c.lineWidth = 2; c.beginPath(); c.ellipse(0, 0, 80 + i * 60 + (te * 30) % 60, (80 + i * 60) * 0.35, 0, 0, TAU); c.stroke(); }
    c.restore();
    motes(c, te, { n: 60, color: "255,214,90", rise: 500, y0: 600, size: 3, speed: 0.1 });
  }
}

// ---- bosses ------------------------------------------------------------------------------
const BOSS = {
  worldbreaker: { title: "Elder Worldbreaker", anime: ["#2a0a04", "#d8742c"], name: "ELDER WORLDBREAKER", body: ["#b08a4c", "#6b4c26"], crack: "255,206,90", eye: "#ff4a1a", aura: "255,195,80", size: 250 },
  warden: { title: "Cavern Warden", anime: ["#120626", "#7a3ad0"], name: "CAVERN WARDEN", body: ["#5a3a8a", "#24133f"], crack: "230,120,255", eye: "#ff7ae0", aura: "200,110,255", size: 220 },
  blackbeard: { title: "Blackbeard", anime: ["#050d1a", "#2a5a8a"], name: "BLACKBEARD", body: ["#3a2a2a", "#150f10"], crack: "255,120,80", eye: "#ff4a3a", aura: "255,90,60", size: 170 },
  you: { title: "You", anime: ["#010604", "#0f6a3e"], name: "YOU", body: ["#0f1d17", "#020805"], crack: "57,217,138", eye: "#39d98a", aura: "57,217,138", size: 250 },
};
// x = centre, foot = ground. o: { crack 0..1, tilt, sy, alpha, look:[fx,fy], glitch 0..1, eyeOpen 0..1 }
function drawBoss(c, kind, x, foot, s, te, o = {}) {
  const B = BOSS[kind], { crack = 0, tilt = 0, sy = 1, alpha = 1, glitch = 0, eyeOpen = 1, hurt = 0, eyeA = 1 } = o;
  if (alpha <= 0) return;
  c.save(); c.globalAlpha *= alpha;
  // ground aura
  c.save(); c.globalCompositeOperation = "lighter"; c.translate(x, foot); c.scale(1, 0.25);
  c.strokeStyle = `rgba(${B.aura},${0.35 + 0.15 * Math.sin(te * 3)})`; c.lineWidth = 8; c.setLineDash([22, 14]); c.lineDashOffset = -te * 40;
  c.beginPath(); c.arc(0, 0, s * 0.85, 0, TAU); c.stroke(); c.restore();
  glowAt(c, x, foot - s * 0.5, s * 1.1, B.aura, 0.18 + 0.08 * Math.sin(te * 2));
  const jitter = hurt > 0 ? Math.sin(te * 70) * 6 * hurt : 0;
  c.translate(x + jitter, foot); c.rotate(tilt); c.scale(1, sy);
  const px = -s / 2, py = -s;
  // body (in slices when You glitches: each band slides sideways a little, smoothly)
  const bands = kind === "you" && glitch > 0 ? 10 : 1;
  for (let b = 0; b < bands; b++) {
    const y0 = py + (s / bands) * b, off = bands > 1 ? Math.sin(te * 3 + b * 1.7) * 14 * glitch * ((b % 3) === 0 ? 1 : 0.2) : 0;
    c.save(); c.beginPath(); c.rect(px - 40, y0, s + 80, s / bands + 0.5); c.clip(); c.translate(off, 0);
    const g = c.createLinearGradient(0, py, 0, 0); g.addColorStop(0, B.body[0]); g.addColorStop(1, B.body[1]);
    c.fillStyle = g; c.fillRect(px, py, s, s);
    c.lineWidth = 6; c.strokeStyle = "rgba(0,0,0,.65)"; c.strokeRect(px, py, s, s);
    if (kind === "worldbreaker") { c.fillStyle = "rgba(0,0,0,.18)"; for (let i = 0; i < 6; i++) c.fillRect(px + (i * 41) % s, py + (i * 67) % (s - 30), 34, 22); }
    if (kind === "you") { c.strokeStyle = "rgba(57,217,138,.45)"; c.lineWidth = 2; for (let i = 0; i < 7; i++) { const yy = py + 20 + i * 32; c.beginPath(); c.moveTo(px + 10, yy); c.lineTo(px + 50 + (i * 23) % 60, yy); c.lineTo(px + 70 + (i * 23) % 60, yy + 14); c.lineTo(px + s - 12, yy + 14); c.stroke(); } }
    c.restore();
  }
  // cracks of light
  if (crack > 0) {
    c.save(); c.globalCompositeOperation = "lighter"; c.strokeStyle = `rgba(${B.crack},${0.5 + 0.5 * crack})`; c.lineWidth = 3 + crack * 4; c.shadowColor = `rgb(${B.crack})`; c.shadowBlur = 18 * crack;
    const R = rng(hash(kind)); const n = Math.ceil(3 + crack * 7);
    for (let i = 0; i < n; i++) { let cx = px + R() * s, cy = py + R() * s * 0.3; c.beginPath(); c.moveTo(cx, cy); for (let k = 0; k < 5; k++) { cx += (R() - 0.5) * s * 0.3; cy += s * 0.15 * R() + 10; c.lineTo(clamp(cx, px, px + s), clamp(cy, py, 0)); } c.stroke(); }
    c.restore();
  }
  // face
  if (kind === "you") {
    const ex = 0, ey = py + s * 0.45, r = s * 0.2 * eyeOpen;
    if (r > 1) {
      c.fillStyle = "#e9fff3"; c.beginPath(); c.ellipse(ex, ey, s * 0.28, r, 0, 0, TAU); c.fill();
      const ir = Math.min(r, s * 0.13); c.fillStyle = "#39d98a"; c.beginPath(); c.arc(ex + Math.sin(te * 0.9) * s * 0.06, ey, ir, 0, TAU); c.fill();
      c.fillStyle = "#03140c"; c.beginPath(); c.arc(ex + Math.sin(te * 0.9) * s * 0.06, ey, ir * 0.45, 0, TAU); c.fill();
      glowAt(c, ex, ey, s * 0.5, "57,217,138", 0.3);
    } else { c.strokeStyle = "#39d98a"; c.lineWidth = 4; c.beginPath(); c.moveTo(-s * 0.26, ey); c.lineTo(s * 0.26, ey); c.stroke(); }
  } else {
    const ey = py + s * 0.42, gap = s * 0.18, es = s * 0.12;
    c.fillStyle = "rgba(10,6,4,.85)"; c.beginPath(); c.moveTo(-gap - es * 1.6, ey - es * 1.3); c.lineTo(-es * 0.2, ey - es * 0.35); c.lineTo(es * 0.2, ey - es * 0.35); c.lineTo(gap + es * 1.6, ey - es * 1.3); c.lineTo(gap + es * 1.6, ey - es * 0.9); c.lineTo(0, ey + es * 0.1); c.lineTo(-gap - es * 1.6, ey - es * 0.9); c.closePath(); c.fill();
    c.fillStyle = "rgba(10,6,4,.85)"; c.fillRect(-gap - es * 1.3, ey - es * 0.6, gap * 2 + es * 2.6, es * 1.4);
    glowAt(c, -gap, ey, es * 3 * (0.6 + 0.4 * eyeA), "255,120,60", 0.55 * eyeA); glowAt(c, gap, ey, es * 3 * (0.6 + 0.4 * eyeA), "255,120,60", 0.55 * eyeA);
    c.save(); c.globalAlpha *= 0.25 + 0.75 * eyeA; c.fillStyle = B.eye;
    c.beginPath(); c.moveTo(-gap - es, ey - es * 0.5); c.lineTo(-gap + es, ey + es * 0.1); c.lineTo(-gap - es, ey + es * 0.6); c.fill();
    c.beginPath(); c.moveTo(gap + es, ey - es * 0.5); c.lineTo(gap - es, ey + es * 0.1); c.lineTo(gap + es, ey + es * 0.6); c.fill();
    c.restore();
  }
  // kind extras
  if (kind === "warden") { // crystal horns
    c.fillStyle = "#d58cff"; c.strokeStyle = "#f3d6ff"; c.lineWidth = 3;
    for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * s * 0.32, py + 4); c.lineTo(d * s * 0.5, py - s * 0.42); c.lineTo(d * s * 0.16, py + 4); c.closePath(); c.fill(); c.stroke(); }
    c.beginPath(); c.moveTo(-s * 0.08, py + 2); c.lineTo(0, py - s * 0.26); c.lineTo(s * 0.08, py + 2); c.closePath(); c.fill(); c.stroke();
  }
  if (kind === "blackbeard") { // tricorne + beard
    // tricorne: a low crown with the brim turned up into three points
    c.fillStyle = "#121014"; c.beginPath(); c.ellipse(0, py - s * 0.06, s * 0.36, s * 0.2, 0, Math.PI, 0); c.fill();
    c.beginPath(); c.moveTo(-s * 0.7, py - s * 0.22); c.quadraticCurveTo(-s * 0.35, py + s * 0.08, 0, py + s * 0.04); c.quadraticCurveTo(s * 0.35, py + s * 0.08, s * 0.7, py - s * 0.22); c.quadraticCurveTo(s * 0.4, py - s * 0.02, 0, py - s * 0.04); c.quadraticCurveTo(-s * 0.4, py - s * 0.02, -s * 0.7, py - s * 0.22); c.fill();
    c.strokeStyle = "#c9a64a"; c.lineWidth = 3; c.beginPath(); c.moveTo(-s * 0.66, py - s * 0.2); c.quadraticCurveTo(-s * 0.35, py + s * 0.06, 0, py + s * 0.02); c.quadraticCurveTo(s * 0.35, py + s * 0.06, s * 0.66, py - s * 0.2); c.stroke();
    c.fillStyle = "#e8e2d4"; c.beginPath(); c.arc(0, py - s * 0.12, s * 0.055, 0, TAU); c.fill(); c.fillRect(-s * 0.08, py - s * 0.07, s * 0.16, s * 0.025);
    c.fillStyle = "#16110f"; c.beginPath(); c.moveTo(-s * 0.4, py + s * 0.62); c.quadraticCurveTo(0, py + s * 1.18, s * 0.4, py + s * 0.62); c.lineTo(s * 0.3, py + s * 0.58); c.lineTo(-s * 0.3, py + s * 0.58); c.fill();
  }
  c.restore();
  if (kind === "worldbreaker" || kind === "you") { // orbiting boulders / echo cubes
    for (let i = 0; i < 5; i++) {
      const a = te * 0.9 + i * TAU / 5, rx = x + Math.cos(a) * s * 0.85, ry = foot - s * 0.55 + Math.sin(a) * s * 0.22, sz = s * 0.1;
      c.save(); c.globalAlpha *= alpha; c.fillStyle = kind === "you" ? "#0d2a1d" : "#8a6a3a"; c.strokeStyle = kind === "you" ? "#39d98a" : "#ffd87a"; c.lineWidth = 2;
      c.translate(rx, ry); c.rotate(a); c.fillRect(-sz / 2, -sz / 2, sz, sz); c.strokeRect(-sz / 2, -sz / 2, sz, sz); c.restore();
    }
  }
}
// The boss breaking apart: chunks for stone/crystal, a pixel dissolve for You.
function shatter(c, kind, x, foot, s, te, t0) {
  const age = te - t0; if (age < 0 || age > 3) return;
  const B = BOSS[kind], R = rng(hash(kind) + 7);
  c.save();
  if (kind === "you") {
    for (let i = 0; i < 260; i++) {
      const gx = (i % 16) / 16, gy = Math.floor(i / 16) / 16, d = R() * 0.8;
      const k = clamp((age - d) / 1.6); if (k <= 0) { c.fillStyle = "#0f1d17"; c.fillRect(x - s / 2 + gx * s, foot - s + gy * s, s / 16 + 0.5, s / 16 + 0.5); continue; }
      c.globalAlpha = 1 - k; c.fillStyle = R() > 0.5 ? "#39d98a" : "#0f3a26";
      c.fillRect(x - s / 2 + gx * s + (R() - 0.5) * 200 * k, foot - s + gy * s - 260 * k * (0.5 + R()), s / 16, s / 16);
    }
  } else {
    for (let i = 0; i < 26; i++) {
      const gx = (i % 5) / 5, gy = Math.floor(i / 5) / 5, vx = (gx - 0.5) * 520 + (R() - 0.5) * 200, vy = -280 - R() * 380, rot = (R() - 0.5) * 10, sz = s / 5;
      const px = x - s / 2 + gx * s + sz / 2 + vx * age, py = foot - s + gy * s + sz / 2 + vy * age + 700 * age * age;
      c.globalAlpha = clamp(1 - age / 2.2); c.save(); c.translate(px, py); c.rotate(rot * age);
      c.fillStyle = kind === "warden" ? "#7a4ab8" : kind === "blackbeard" ? "#2a1f1f" : "#9a7640"; c.fillRect(-sz / 2, -sz / 2, sz, sz);
      c.strokeStyle = `rgba(${B.crack},.9)`; c.lineWidth = 2; c.strokeRect(-sz / 2, -sz / 2, sz, sz); c.restore();
    }
  }
  c.restore();
  burst(c, x, foot - s * 0.5, te, t0, { n: 60, speed: 520, life: 1.4, size: 9, color: `rgb(${B.crack})`, gravity: 200, seed: hash(kind) });
}

// ---- fighters ------------------------------------------------------------------------------
// A team member dashing in to hit, then going back. strikes: scene times of each hit; reach: x of the hit spot.
function fighter(te, homeX, reach, strikes) {
  for (const ts of strikes) {
    if (te < ts - 0.42 || te > ts + 0.95) continue;
    const wind = seg(te, ts - 0.42, ts - 0.2), dash = seg(te, ts - 0.2, ts), back = seg(te, ts + 0.45, ts + 0.95);
    let x = homeX - 14 * ease(wind);
    if (te >= ts - 0.2) x = lerp(homeX - 14, reach, easeIn(dash));
    if (te >= ts) x = reach;
    if (te >= ts + 0.45) x = lerp(reach, homeX, ease(back));
    let ang = lerp(0.5, -1.4, easeOut(wind));
    if (te >= ts - 0.12) ang = lerp(-1.4, 0.7, easeIn(seg(te, ts - 0.12, ts + 0.03)));
    if (te >= ts + 0.03) ang = lerp(0.7, 0.5, ease(seg(te, ts + 0.03, ts + 0.6)));
    const hop = te >= ts - 0.2 && te < ts ? Math.sin(dash * Math.PI) * 26 : 0;
    return { x, ang, hop, tilt: te >= ts - 0.2 && te < ts + 0.3 ? 0.12 : -0.05 * ease(wind), slash: seg(te, ts - 0.1, ts + 0.3), hitAt: ts };
  }
  return { x: homeX, ang: 0.45 + Math.sin(te * 2.2 + homeX) * 0.06, hop: Math.abs(Math.sin(te * 4 + homeX * 0.01)) * 3, tilt: 0, slash: 0, hitAt: -1 };
}
// Where team members stand. Up to 8: two loose rows, front row bigger. More than that: enough rows that everyone
// fits in `width` (the team is in damage order, so the top hitters are at the front), smaller further back.
// `named` says whether there's room for name plates.
function teamSpots(n, frontX, gap = 74, width = 560) {
  const out = [];
  if (n <= 10) {
    for (let i = 0; i < n; i++) { const row = i % 2, col = Math.floor(i / 2); out.push({ x: frontX - col * gap - row * 34, foot: GROUND + (row ? -26 : 10), s: row ? 54 : 64, row, named: true }); }
    return out;
  }
  const R = n <= 16 ? 2 : n <= 30 ? 3 : n <= 56 ? 4 : 5, per = Math.ceil(n / R), g = Math.min(gap, width / per);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / per), col = i % per;
    out.push({ x: frontX - col * g - (row % 2) * g * 0.5, foot: GROUND + 10 - row * 22, s: Math.max(22, Math.min(64 - row * 7, g * 1.15)), row, named: g >= 48 });
  }
  return out;
}
// Every name, wrapped to fit the width; the text shrinks (to 10 px) before it takes more lines. Bottom-aligned at
// `bottom`; returns the y of the top line so a heading can sit above it.
function rollCall(c, prefix, names, cx, bottom, maxW, a, color = "#f4ead2") {
  if (!names.length) return bottom;
  const toks = names.map((nm, i) => (i === 0 ? prefix : "") + nm + (i < names.length - 1 && !/^and \d+ more$/.test(names[i + 1]) ? "," : ""));
  const wrap = (sz) => { c.font = `700 ${sz}px ${FONT}`; const out = []; let cur = ""; for (const t of toks) { const nx = cur ? cur + " " + t : t; if (cur && c.measureText(nx).width > maxW) { out.push(cur); cur = t; } else cur = nx; } if (cur) out.push(cur); return out; };
  let size = 17, lines = wrap(size);
  while (size > 10 && lines.length > (size >= 14 ? 2 : 8)) lines = wrap(--size);
  if (lines.length > 8) lines = lines.slice(0, 8);
  const lh = Math.round(size * 1.3), top = bottom - (lines.length - 1) * lh;
  if (a > 0) {
    c.save(); c.globalAlpha *= a;
    const g = c.createLinearGradient(0, top - lh * 1.6, 0, bottom + lh); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.35, "rgba(0,0,0,.45)"); g.addColorStop(1, "rgba(0,0,0,.45)");
    c.fillStyle = g; c.fillRect(0, top - lh * 1.6, W, bottom - top + lh * 2.6);
    c.restore();
    lines.forEach((ln, i) => subtitle(c, ln, cx, top + i * lh, size, a, color));
  }
  return top;
}

// ---- shared finishing: vignette, letterbox, fades, flashes ---------------------------------
function finish(c, te, real, dur, S, o = {}) {
  const { flashes = [], tint = null } = o;
  const v = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.6)"); c.fillStyle = v; c.fillRect(0, 0, W, H);
  if (tint) { c.fillStyle = tint; c.fillRect(0, 0, W, H); }
  // soft flashes only: one fade each, never a strobe
  let fl = 0; for (const [t, s] of flashes) fl = Math.max(fl, s * (1 - seg(te, t, t + 0.4)) * (te >= t ? 1 : 0));
  if (fl > 0) { c.fillStyle = `rgba(255,250,235,${S.reduce ? fl * 0.3 : fl})`; c.fillRect(0, 0, W, H); }
  const bar = 46 * ease(seg(real, 0.05, 0.8)) * (1 - ease(seg(real, dur - 0.6, dur)));
  c.fillStyle = "#000"; c.fillRect(0, 0, W, bar); c.fillRect(0, H - bar, W, bar);
  const black = Math.max(1 - seg(real, 0, 0.7), seg(real, dur - 0.8, dur));
  if (black > 0) { c.fillStyle = `rgba(0,0,0,${black})`; c.fillRect(0, 0, W, H); }
}
function shakeAt(te, list, reduce) {
  if (reduce) return { x: 0, y: 0 };
  let x = 0, y = 0;
  for (const [t, amp, dur] of list) { const k = te - t; if (k < 0 || k > dur) continue; const f = amp * Math.pow(1 - k / dur, 2); x += Math.sin(k * 58 + t) * f; y += Math.cos(k * 47 + t * 2) * f * 0.7; }
  return { x, y };
}
function hpBar(c, label, frac, a, color = "#e5483d") {
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const w = 520, x = (W - w) / 2, y = 64;
  c.font = `900 15px ${FONT}`; c.textAlign = "center"; c.fillStyle = "#fff"; c.lineWidth = 3; c.strokeStyle = "rgba(0,0,0,.8)";
  c.strokeText(label, W / 2, y - 8); c.fillText(label, W / 2, y - 8);
  c.fillStyle = "rgba(0,0,0,.7)"; c.fillRect(x - 3, y - 3, w + 6, 18);
  const g = c.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, color); g.addColorStop(1, "#ffb347");
  c.fillStyle = g; c.fillRect(x, y, w * clamp(frac), 12);
  c.restore();
}
const teamOf = (spec) => (Array.isArray(spec.team) && spec.team.length ? spec.team : [{ name: "A hero", hue: 205 }]).slice(0, CINEMA_TEAM_MAX);

// ---- the crown ------------------------------------------------------------------------------
// A King on screen: their cube with the crown on top and a golden aura.
function kingCube(c, who, x, foot, s, te, o = {}) {
  const { crownOn = true, aura = 1 } = o;
  if (aura > 0) glowAt(c, x, foot - s * 0.5, s * 1.4, "255,200,90", 0.22 * aura * (0.8 + 0.2 * Math.sin(te * 3)));
  cube(c, who, x, foot, s, o);
  if (crownOn) { c.save(); c.translate(x, foot); c.rotate(o.tilt || 0); crown(c, 0, -s * (o.sy || 1) - s * 0.16, s * 0.62, 0, 0.4 * aura); c.restore(); }
}
// Versus screen: the two of them, split down a slanted line.
function versusShot(c, K, Q, lt, te, asleep = false) {
  c.fillStyle = "#050507"; c.fillRect(0, 0, W, H);
  const left = [[0, 0], [W * 0.56, 0], [W * 0.44, H], [0, H]], right = [[W * 0.56, 0], [W, 0], [W, H], [W * 0.44, H]];
  panel(c, left, seg(lt, 0, 0.25), () => {
    const g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, "#0b1d3a"); g.addColorStop(1, "#2a5aa8"); c.fillStyle = g; c.fillRect(0, 0, W, H);
    focusLines(c, W * 0.26, H * 0.45, 0.5, { inner: 200, seed: 12, spin: te * 0.05 });
    cube(c, K, W * 0.27, H * 0.8 + 6 * Math.sin(lt * 2), 290, { fx: 0.5, fy: 0.1, eyes: "narrow", eyeGlow: seg(lt, 0.4, 0.6) });
  });
  panel(c, right, seg(lt, 0.12, 0.37), () => {
    const g = c.createLinearGradient(W, 0, 0, 0); g.addColorStop(0, "#3a1206"); g.addColorStop(1, "#c08a1c"); c.fillStyle = g; c.fillRect(0, 0, W, H);
    focusLines(c, W * 0.74, H * 0.45, 0.5, { inner: 200, seed: 13, spin: -te * 0.05, color: "255,236,180" });
    const foot = H * 0.8;
    cube(c, Q, W * 0.73, foot, 290, { fx: -0.5, fy: 0.1, eyes: asleep ? "closed" : "narrow" });
    crown(c, W * 0.73, foot - 290 - 40, 160, asleep ? -0.2 : 0, 0.6);
    if (asleep) { c.save(); c.font = `900 64px ${FONT}`; c.fillStyle = "#cfe3ff"; c.textAlign = "center"; c.globalAlpha = 0.85; c.fillText("Z", W * 0.86, H * 0.2 - 20 * ((lt * 0.8) % 1)); c.restore(); }
  });
  const vs = easeBack(seg(lt, 0.35, 0.6));
  if (vs > 0) { c.save(); c.translate(W / 2, H / 2); c.scale(vs, vs); c.rotate(-0.12); title(c, "VS", 0, 0, 110, 1, { top: "#ffffff", bottom: "#ff5a4a", glow: "rgba(255,80,60,.9)", spacing: 4 }); c.restore(); }
  subtitle(c, K.name, W * 0.24, H - 58, 30, seg(lt, 0.2, 0.45), "#ffffff");
  subtitle(c, `King ${Q.name}`, W * 0.76, H - 58, 30, seg(lt, 0.32, 0.57), "#ffd04a");
}
function crownShot(c, lt, te) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#2a0a10"); g.addColorStop(1, "#8c1d2b"); c.fillStyle = g; c.fillRect(0, 0, W, H);
  focusLines(c, W / 2, H * 0.55, 0.45, { inner: 220, seed: 21, color: "255,226,160", spin: te * 0.04 });
  c.fillStyle = "#6e1420"; c.fillRect(0, H * 0.7, W, H * 0.3); c.fillStyle = "#d4a13c"; c.fillRect(0, H * 0.7, W, 6);
  const b = seg(lt, 0, 0.45), y = H * 0.7 - 70 - Math.sin(b * Math.PI) * 90 * (1 - b);
  crown(c, W / 2, y, 300, lerp(0.5, 0.18, ease(b)), 1);
  burst(c, W / 2, H * 0.7, lt, 0.02, { n: 20, speed: 260, size: 6, seed: 4 });
  glint(c, W / 2 - 40, y - 60, 140, seg(lt, 0.25, 0.5), "255,240,200");
}
function sceneKing(asleep) {
  if (asleep) return sceneKingAsleep();
  // Shots, each long enough to read. The duel is three different exchanges, not one hit three times.
  const plan = [["enter", 1.6], ["versus", 1.4], ["duel", 3.6], ["lock", 1.3], ["break", 1.0], ["eyes", 0.8], ["plunge", 1.8], ["crown", 1.1], ["take", 99]];
  const cuts = []; let at = 0;
  for (const [name, len] of plan) { cuts.push({ name, a: at, b: at + len }); at += len; }
  const P = cuts.find((x) => x.name === "plunge").a, HIT = P + 0.95;
  return {
    slows: [[HIT - 0.03, HIT + 0.25, 0.3]],
    cues: cueList(cuts, KING_SFX),
    draw(c, te, real, dur, S) {
      const K = S.spec.killer || { name: "Challenger" }, Q = S.spec.king || { name: "The King" }, s = 76;
      const cut = cuts.find((x) => te >= x.a && te < x.b) || cuts[cuts.length - 1], lt = te - cut.a, L = cut.b - cut.a;
      const sh0 = { x: 0, y: 0 }, shake = (amp, t0, d = 0.45) => (S.reduce ? sh0 : shakeAt(lt, [[t0, amp, d]], false));
      const king = (x, foot, o = {}) => { shadow(c, x, GROUND, s, GROUND - foot); kingCube(c, Q, x, foot, s, te, { fy: 0.05, ...o }); };
      const hero = (x, foot, o = {}) => { shadow(c, x, GROUND, s, GROUND - foot); cube(c, K, x, foot, s, { fy: 0.05, ...o }); };
      const blade = (x, foot, fx, ang, o = {}) => sword(c, x + fx * s * 0.28, foot - s * 0.5, ang, s, o);
      switch (cut.name) {
        case "enter": { // the King waits at the far end; the challenger walks in
          const cam = { x: 480, y: 300, z: lerp(1.0, 1.06, lt / L) };
          bgThrone(c, te, cam, sh0); c.save(); applyCam(c, cam, sh0); floorThrone(c);
          king(640, GROUND, { fx: -1 }); blade(640, GROUND, -1, Math.PI - 0.5, { glow: "rgba(255,210,120,.8)" });
          const kx = lerp(-100, 300, ease(seg(lt, 0, 1.4))), bob = lt < 1.4 ? Math.abs(Math.sin(lt * 9)) * 6 : 0;
          hero(kx, GROUND - bob, { fx: 1 }); blade(kx, GROUND - bob, 1, 0.5);
          plate(c, `👑 ${Q.name}`, 640, GROUND - s - 34, "#ffd04a", 14, seg(lt, 0.2, 0.6));
          plate(c, K.name, kx, GROUND - bob - s - 34, "#ffffff", 14, seg(lt, 0.6, 1.0));
          c.restore(); break;
        }
        case "versus": versusShot(c, K, Q, lt, te); break;
        case "duel": {
          // 1) overhead chop, blocked high  2) low sweep, the challenger flips over to the other side
          // 3) the King leaps and slams, the challenger steps back and answers with a thrust that gets parried
          const sh = shake(9, 0.32, 0.4), sh2 = shake(13, 2.75, 0.6), shk = { x: sh.x + sh2.x, y: sh.y + sh2.y };
          const cam = { x: lerp(470, 560, ease(seg(lt, 0.9, 2.2))), y: 315, z: 1.12 };
          bgThrone(c, te, cam, shk); c.save(); applyCam(c, cam, shk); floorThrone(c);
          let kx = 300, kf = GROUND, kfx = 1, kang = 0.5, krot = 0, ksy = 1, qx = 640, qf = GROUND, qfx = -1, qang = Math.PI - 0.5, qsy = 1;
          let kArc = null, qArc = null, sparks = null;
          // exchange 1: overhead (0 to 1.0)
          if (lt < 1.1) {
            const run = easeIn(seg(lt, 0, 0.3)), back = easeOut(seg(lt, 0.62, 1.0));
            kx = lerp(300, 425, run) - 95 * back; qx = lerp(640, 535, run) + 85 * back;
            qang = lt < 0.12 ? lerp(Math.PI - 0.5, -1.17, ease(seg(lt, 0, 0.12))) : lerp(-1.17, -2.5, easeIn(seg(lt, 0.14, 0.32)));
            kang = lerp(0.5, -0.75, ease(seg(lt, 0.05, 0.28)));
            if (lt > 0.62) { qang = lerp(-2.5, Math.PI - 0.5, ease(seg(lt, 0.62, 1.0))); kang = lerp(-0.75, 0.5, ease(seg(lt, 0.62, 1.0))); }
            qArc = [-1.17, -2.5, seg(lt, 0.14, 0.4)];
            sparks = [480, GROUND - s * 1.25, 0.32, 11];
          } else if (lt < 2.2) { // exchange 2: low sweep, flip over
            const l2 = lt - 1.1;
            kx = 330; qx = lerp(625, 520, ease(seg(l2, 0, 0.25)));
            qang = l2 < 0.18 ? lerp(Math.PI - 0.5, 0.35, ease(seg(l2, 0, 0.18))) : lerp(0.35, 2.95, easeIn(seg(l2, 0.2, 0.42)));
            qArc = [0.35, 2.95, seg(l2, 0.2, 0.5)];
            const j = seg(l2, 0.22, 0.68);
            if (j > 0) { kx = lerp(330, 700, ease(j)); kf = GROUND - Math.sin(j * Math.PI) * 175; krot = j < 1 ? j * TAU : 0; ksy = j > 0 && j < 1 ? 0.86 : 1; kang = -0.6; }
            if (l2 > 0.68) { kx = 700; kfx = -1; kang = Math.PI - 0.5; ksy = 1 - 0.16 * bell(l2, 0.68, 0.9); }
            if (l2 > 0.75) { qfx = lerp(-1, 1, ease(seg(l2, 0.75, 0.95))); qang = l2 > 0.85 ? 0.5 : qang; }
          } else { // exchange 3: leap + slam, backstep, thrust, parry
            const l3 = lt - 2.2;
            kfx = -1; qfx = 1; kx = 700; qx = 520; kang = Math.PI - 0.5; qang = 0.5;
            const up = seg(l3, 0.0, 0.55);
            if (l3 < 0.6) { qx = lerp(520, 640, ease(up)); qf = GROUND - Math.sin(up * Math.PI) * 165; qang = lerp(-1.97, 0.7, easeIn(seg(l3, 0.3, 0.55))); }
            else { qx = 640; qsy = 1 - 0.12 * bell(l3, 0.55, 0.85); qang = l3 < 0.85 ? 0.7 : lerp(0.7, -0.9, easeOut(seg(l3, 0.88, 1.0))); }
            qArc = [-1.97, 0.7, seg(l3, 0.3, 0.6)];
            if (l3 > 0.3) kx = lerp(700, 800, easeOut(seg(l3, 0.3, 0.55)));
            if (l3 > 0.7) { const th = seg(l3, 0.7, 0.92); kx = lerp(800, 720, easeIn(th)); kang = Math.PI; }
            if (l3 > 1.0) { kx = lerp(720, 770, ease(seg(l3, 1.0, 1.3))); kang = lerp(Math.PI, Math.PI - 0.5, ease(seg(l3, 1.0, 1.3))); qx = lerp(640, 600, ease(seg(l3, 1.0, 1.3))); qang = lerp(-0.9, 0.5, ease(seg(l3, 1.0, 1.3))); }
            if (l3 > 0.55 && l3 < 0.7) ring(c, 640, GROUND, lt, 2.75, { r: 520, width: 16 });
            sparks = [688, GROUND - s * 0.5, 3.12, 31];
          }
          // King
          if (qArc) slashArc(c, qx + qfx * s * 0.28, qf - s * 0.5, s * 1.7, qArc[0], qArc[1], qArc[2], "#ffe9b0");
          king(qx, qf, { fx: qfx, sy: qsy });
          blade(qx, qf, qfx, qang, { glow: "rgba(255,210,120,.8)" });
          // challenger (rolls with the flip)
          shadow(c, kx, GROUND, s, GROUND - kf);
          c.save(); c.translate(kx, kf - s * 0.5); c.rotate(krot); c.translate(-kx, -(kf - s * 0.5));
          cube(c, K, kx, kf, s, { fx: kfx, fy: 0.05, sy: ksy, eyes: "narrow" });
          blade(kx, kf, kfx, kang, { glow: lt > 2.9 && lt < 3.15 ? "#ffffff" : null });
          c.restore();
          if (lt > 2.9 && lt < 3.2) glint(c, kx - s * 1.4, GROUND - s * 0.5, 60, seg(lt, 2.9, 3.15));
          if (sparks) { burst(c, sparks[0], sparks[1], lt, sparks[2], { n: 34, speed: 400, life: 0.6, size: 6, seed: sparks[3] }); ring(c, sparks[0], sparks[1], lt, sparks[2], { r: 130, squash: 1, width: 6 }); }
          burst(c, 640, GROUND, lt, 2.75, { n: 36, speed: 360, gravity: 600, color: "#a08f86", glow: false, size: 9, seed: 6 });
          c.restore();
          if (lt > 1.32 && lt < 1.8) speedLines(c, bell(lt, 1.32, 1.8) * 0.8, 1, 4);
          break;
        }
        case "lock": { // blades locked, faces close
          const push = Math.sin(lt * 7) * 10 + (lt > 0.85 ? -70 * ease(seg(lt, 0.85, 1.25)) : 0), sh = shake(4, 0, L);
          const g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, "#5a1a10"); g.addColorStop(0.5, "#14080a"); g.addColorStop(1, "#102040"); c.fillStyle = g; c.fillRect(0, 0, W, H);
          focusLines(c, W / 2 + push, H * 0.45, 0.7, { inner: 160, seed: 8, spin: te * 0.08, color: "255,220,170" });
          c.save(); c.translate(sh.x, sh.y);
          const qs = 300, ks = 300, cx = W / 2 + push;
          aura(c, cx - 250, H + 40, qs, te, "255,120,60", 0.7); aura(c, cx + 250, H + 40, ks, te, "110,170,255", 0.5 + 0.4 * seg(lt, 0.6, 1.0));
          kingCube(c, Q, cx - 250, H + 40, qs, te, { fx: 1, fy: 0.1, eyes: "narrow", tilt: 0.05 });
          cube(c, K, cx + 250, H + 40, ks, { fx: -1, fy: 0.1, eyes: "narrow", eyeGlow: seg(lt, 0.6, 1.0), tilt: -0.05 });
          sword(c, cx - 130, H - 120, -0.75, 260, { glow: "rgba(255,210,120,.8)" });
          sword(c, cx + 130, H - 120, Math.PI + 0.75, 260, { glow: "#ffe08a" });
          glowAt(c, cx, H - 250, 120, "255,230,170", 0.6 + 0.3 * Math.sin(lt * 20));
          for (let i = 0; i < 3; i++) burst(c, cx, H - 250, lt, 0.15 + i * 0.35, { n: 14, speed: 300, life: 0.5, size: 5, seed: 70 + i });
          c.restore();
          break;
        }
        case "break": { // the challenger cuts straight through; the King's sword drops
          const cam = { x: 500, y: 320, z: 1.15 }, sh = shake(10, 0.32, 0.5);
          bgThrone(c, te, cam, sh); c.save(); applyCam(c, cam, sh); floorThrone(c);
          const d = seg(lt, 0.15, 0.36), kx = lerp(770, 230, easeIn(d));
          const kneel = ease(seg(lt, 0.5, 0.8));
          king(600, GROUND, { fx: 1, sy: 1 - 0.2 * kneel, tilt: 0.12 * kneel + 0.15 * bell(lt, 0.33, 0.6) });
          if (lt < 0.42) blade(600, GROUND, 1, 0.5, { glow: "rgba(255,210,120,.8)" });
          else { const f = seg(lt, 0.42, 0.85); c.save(); c.translate(lerp(640, 690, f), lerp(GROUND - s * 0.5, GROUND - 8, easeIn(f))); c.rotate(f * 5); sword(c, 0, 0, 0, s * 0.8, { noHand: true }); c.restore(); }
          for (let k = 3; k >= 1; k--) if (d > 0 && d < 1) cube(c, K, kx + k * 40, GROUND, s, { fx: -1, alpha: 0.14 * (4 - k) });
          hero(kx, GROUND, { fx: -1, eyes: "narrow" }); blade(kx, GROUND, -1, lt < 0.36 ? Math.PI + 1.2 : Math.PI - 0.7, { glow: "#ffffff" });
          burst(c, 600, GROUND - s * 0.5, lt, 0.3, { n: 44, speed: 420, size: 7, seed: 12 });
          c.restore();
          slashStreak(c, seg(lt, 0.3, 0.6), W * 0.95, H * 0.62, W * 0.05, H * 0.52, "255,230,170", 10);
          if (d > 0 && d < 1) speedLines(c, 0.9, -1, 3);
          break;
        }
        case "eyes": faceShot(c, K, te, lt, { bg: ["#2a0606", "#8a1a1a"], eyes: "narrow", eyeGlow: 1, dur: L, glintAt: 0.2, fx: -0.3, lines: "255,230,200" }); break;
        case "plunge": { // up, blade flipped down, straight into the King
          const cam = { x: lerp(430, 470, lt / L), y: lerp(250, 300, ease(seg(lt, 0.6, 1.2))), z: 1.08 };
          const sh = shake(18, 0.95, 0.9);
          bgThrone(c, te, cam, sh); c.save(); applyCam(c, cam, sh); floorThrone(c);
          const qx = 560, kneelSy = 0.8, fade = 1 - ease(seg(lt, 1.15, 1.75));
          const up = seg(lt, 0.15, 0.55), down = seg(lt, 0.7, 0.95);
          let kx = lerp(230, 430, ease(up)), kf = GROUND - easeOut3(up) * 320, ang = lerp(0.4, -Math.PI / 2, ease(seg(lt, 0.15, 0.45)));
          if (lt > 0.5) ang = lerp(-Math.PI / 2, Math.PI / 2, ease(seg(lt, 0.5, 0.7)));
          if (lt > 0.7) { kx = lerp(430, qx, easeIn(down)); kf = lerp(GROUND - 320, GROUND - s * kneelSy + 6, easeIn(down)); }
          if (lt > 1.25) { const off = seg(lt, 1.25, 1.55); kx = lerp(qx, 650, ease(off)); kf = lerp(GROUND - s * kneelSy + 6, GROUND, easeIn(off)) - Math.sin(off * Math.PI) * 60; ang = lerp(Math.PI / 2, 0.5, ease(off)); }
          const inside = lt >= 0.95 && lt < 1.25;
          if (inside) sword(c, kx, kf - s * 0.12, Math.PI / 2, s, { glow: "#ffe08a" }); // behind the King: it went in
          if (fade > 0.01) king(qx, GROUND, { fx: 1, sy: kneelSy, tilt: 0.1, alpha: fade, eyes: lt >= 0.95 ? "closed" : "open", crownOn: lt < 1.0 });
          if (lt >= 0.95) { glowAt(c, qx, GROUND - s * 0.8, 90, "255,224,140", 0.8 * fade); burst(c, qx, GROUND - s * 0.5, lt, 1.15, { n: 90, speed: 240, life: 1.5, size: 6, color: "#ffd889", gravity: -120, seed: 21 }); }
          if (lt >= 1.0) { const f = seg(lt, 1.0, 1.8); crown(c, lerp(qx, qx + 150, f), GROUND - s * 1.1 - Math.sin(f * Math.PI * 0.6) * 300, s * 0.62, f * 8, 1); }
          shadow(c, kx, GROUND, s, GROUND - kf);
          cube(c, K, kx, kf, s, { fx: lt > 1.25 ? -1 : 0.3, fy: inside || (lt > 0.5 && lt < 0.95) ? 1 : 0.05, eyes: "narrow", eyeGlow: 1 });
          if (!inside) sword(c, kx + (lt > 0.5 && lt < 0.95 ? 0 : s * 0.28), kf - s * (lt > 0.5 && lt < 0.95 ? 0.12 : 0.5), ang, s, { glow: "#ffe08a" });
          ring(c, qx, GROUND - s * 0.9, lt, 0.95, { r: 480, width: 18, squash: 0.5 });
          burst(c, qx, GROUND - s, lt, 0.95, { n: 70, speed: 600, life: 1.1, size: 8, color: (r) => r > 0.5 ? "#ffe08a" : "#ffffff", gravity: 300, seed: 11 });
          if (lt >= 0.95) rays(c, qx, GROUND - s, (1 - seg(lt, 1.4, 1.8)) * 1.1, { spin: te * 0.3, len: 640 });
          c.restore();
          const jumpK = bell(lt, 0.15, 0.95);
          if (jumpK > 0) { c.save(); c.translate(W / 2, H / 2); c.rotate(Math.PI / 2); c.translate(-W / 2, -H / 2); speedLines(c, jumpK * 0.7, 1, 9); c.restore(); }
          break;
        }
        case "crown": crownShot(c, lt, te); break;
        default: { // take the crown
          const cx0 = 560, kx = lerp(650, cx0 + 40, ease(seg(lt, 0, 0.55))), walking = lt < 0.55;
          const kneel = ease(seg(lt, 0.55, 0.85)) - ease(seg(lt, 1.15, 1.45)), kf = GROUND - (walking ? Math.abs(Math.sin(lt * 8)) * 4 : 0);
          const cam = camAt([[0, 540, 310, 1.15], [1.3, cx0 + 40, 340, 1.45], [2.3, cx0 + 40, GROUND - 92, 2.0], [2.9, cx0 + 40, GROUND - 92, 2.0], [3.6, 520, 310, 1.15]], lt);
          const on = 2.3, eyeGlow = ease(seg(lt, on, on + 0.6));
          bgThrone(c, te, cam, sh0); c.save(); applyCam(c, cam, sh0); floorThrone(c);
          let crX = cx0, crY = GROUND - 10, crRot = 0.28;
          if (lt >= 0.9) { const lift = ease(seg(lt, 1.25, 1.75)), put = ease(seg(lt, 1.85, on)); crX = lerp(lerp(cx0, kx + 30, ease(seg(lt, 0.9, 1.2))), kx, lift); crY = lerp(lerp(GROUND - 10, GROUND - s * 0.6, ease(seg(lt, 0.9, 1.2))), kf - s - 80, lift); crRot = lerp(0.28, 0, lift); crY = lerp(crY, kf - s - s * 0.16, put); }
          if (lt >= on) { rays(c, kx, kf - s * 0.8, 0.85 * eyeGlow * (0.75 + 0.25 * Math.sin(te * 2)), { spin: te * 0.12, len: 760, n: 18 }); glowAt(c, kx, kf - s * 0.5, 240, "255,200,80", 0.3 * eyeGlow); motes(c, te, { n: 60, color: "255,214,110", x0: kx - 160, x1: kx + 160, y0: GROUND, rise: 320, size: 4, a: eyeGlow }); }
          burst(c, kx, kf - s * 0.5, lt, on, { n: 60, speed: 520, life: 1.3, size: 7, color: "#ffd04a", gravity: 120, seed: 31 });
          shadow(c, kx, GROUND, s);
          aura(c, kx, kf, s, te, "255,200,80", eyeGlow);
          cube(c, K, kx, kf, s, { fx: lt > 1.5 ? 0 : -0.6, fy: lt > 0.6 && lt < 1.5 ? 0.8 : lt > 1.5 && lt < on ? -0.4 : 0.05, sy: 1 - 0.22 * kneel, eyes: lt >= on ? "glow" : "open", eyeGlow });
          if (lt < 0.6) sword(c, kx - s * 0.28, kf - s * 0.5, Math.PI - 0.5, s);
          if (lt < on) crown(c, crX, crY, s * 0.62, crRot, lt > 1.2 ? 0.8 : 0.3);
          else { c.save(); c.translate(kx, kf); crown(c, 0, -s - s * 0.16, s * 0.62, 0, 1); c.restore(); }
          if (lt >= 0.9 && lt < on + 0.15) for (const d of [-1, 1]) hand(c, kx + d * s * 0.5, kf - s * (1 - 0.22 * kneel) * 0.45, (lt < on ? crX : kx) + d * s * 0.34, (lt < on ? crY : kf - s * 1.16) + s * 0.02, s);
          ring(c, kx, GROUND, lt, on, { r: 600, width: 16 });
          c.restore();
          title(c, "LONG LIVE THE KING", W / 2, 110, 60, seg(lt, 2.95, 3.35));
          title(c, K.name.toUpperCase(), W / 2, H - 112, 44, seg(lt, 3.4, 3.8), { top: "#ffffff", bottom: "#ffd04a" });
          subtitle(c, `took the crown from ${Q.name}`, W / 2, H - 74, 18, seg(lt, 3.9, 4.3));
        }
      }
      finish(c, te, real, dur, S, { flashes: [[HIT, 0.3]] });
    },
  };
}

function sceneKingAsleep() {
  const T = { walk: 0.9, stance: 3.0, puzzled: 3.6, step: 4.6, p1: 5.2, p2: 5.7, p3: 6.2, roll: 6.4, hello: 6.9, p4: 8.1, mumble: 8.3, shrug: 9.8, lift: 10.6, on: 12.2, title: 12.5 };
  const cam = [[0, 480, 300, 1.0], [T.stance, 470, 300, 1.0], [T.puzzled + 0.4, 540, 350, 1.4], [T.hello + 0.6, 545, 355, 1.45], [T.mumble + 0.6, 580, 370, 1.6], [T.shrug + 0.4, 520, 340, 1.35], [T.lift + 0.7, 500, 335, 1.5], [T.on + 0.3, 480, 372, 2.0], [T.title + 1.2, 500, 315, 1.15]];
  return {
    slows: [],
    cues: [[0.2, "whoosh"], [T.walk, "drop"], [T.p1, "jab"], [T.p2, "jab"], [T.p3, "jab"], [T.roll, "whoosh"], [T.p4, "jab"], [T.lift, "riser"], [T.on, "crownOn"], [T.title, "title"], [T.title + 0.3, "victory"]],
    draw(c, te, real, dur, S) {
      const K = S.spec.killer || { name: "Challenger" }, Q = S.spec.king || { name: "The King" }, s = 76;
      if (te >= 1.3 && te < 2.6) { versusShot(c, K, Q, te - 1.3, te, true); finish(c, te, real, dur, S); return; }
      const cm = camAt(cam, te), sh = { x: 0, y: 0 };
      bgThrone(c, te, cm, sh);
      c.save(); applyCam(c, cm, sh); floorThrone(c);
      // the King, fast asleep on the carpet (lying on their side), crown slipping
      const qx = 620, breath = Math.sin(te * 2.2) * 0.03, twitch = [T.p1, T.p2, T.p3, T.p4].reduce((m, t) => Math.max(m, bell(te, t, t + 0.25)), 0);
      const rolled = ease(seg(te, T.roll, T.roll + 0.5));
      shadow(c, qx, GROUND, s * 1.3, 0);
      c.fillStyle = "#f1ece0"; rrect(c, qx - s - 34, GROUND - 26, 46, 26, 10); c.fill(); c.fillStyle = "rgba(0,0,0,.12)"; c.fillRect(qx - s - 30, GROUND - 6, 38, 4);
      c.save(); c.translate(qx, GROUND); c.rotate(-Math.PI / 2 + rolled * 0.12 + twitch * 0.05); c.translate(-qx, -GROUND);
      cube(c, Q, qx + s * 0.5, GROUND + s * 0.5, s, { fx: 0, fy: -1, sy: 1 + breath, eyes: "closed" });
      c.restore();
      { const bl = Math.sin(te * 2.2) * 2; c.fillStyle = "#6b2c8a"; rrect(c, qx - s * 0.62, GROUND - s * 0.72 - bl, s * 1.5, s * 0.74 + bl, 12); c.fill(); c.fillStyle = "#e0b04a"; c.fillRect(qx - s * 0.62, GROUND - s * 0.72 - bl, s * 1.5, 6); c.fillStyle = "rgba(255,255,255,.12)"; for (let i = 0; i < 4; i++) c.fillRect(qx - s * 0.5 + i * 28, GROUND - s * 0.6 - bl, 10, s * 0.55); }
      let crownX = qx - s - 10, crownY = GROUND - s * 0.45, crownRot = -1.2;
      // zzz
      for (let i = 0; i < 4; i++) { const k = ((te * 0.45 + i / 4) % 1); c.save(); c.globalAlpha = Math.sin(k * Math.PI) * 0.9; c.font = `900 ${Math.round(18 + k * 22)}px ${FONT}`; c.fillStyle = "#cfe3ff"; c.textAlign = "center"; c.fillText("Z", qx - 30 + k * 60 + Math.sin(te * 2 + i) * 8, GROUND - s * 0.9 - k * 150); c.restore(); }
      // the challenger
      let kx = lerp(-140, 360, ease(seg(te, T.walk, T.stance))), kfoot = GROUND - (te > T.walk && te < T.stance ? Math.abs(Math.sin(te * 9)) * 7 : 0), kang = te < T.stance ? 0.5 : -1.3, kt = 0, kfx = 1, kfy = 0.05, ksy = 1;
      if (te >= T.stance) { kang = lerp(-1.3, -1.0, ease(seg(te, T.stance, T.stance + 0.3))); ksy = 0.92; }
      if (te >= T.puzzled) { kang = lerp(-1.0, 0.6, ease(seg(te, T.puzzled, T.puzzled + 0.5))); ksy = 1; kt = 0.12 * bell(te, T.puzzled, T.puzzled + 1.0); }
      if (te >= T.step) { kx = lerp(360, 470, ease(seg(te, T.step, T.p1 - 0.2))); kfy = 0.5; }
      let pokeK = 0; for (const t of [T.p1, T.p2, T.p3, T.p4]) pokeK = Math.max(pokeK, bell(te, t - 0.15, t + 0.2));
      if (te >= T.step) kang = 0.12 - pokeK * 0.04;
      const kshX = kx + s * 0.28 + pokeK * 18, kshY = kfoot - s * 0.5;
      if (te >= T.shrug && te < T.lift) { const k = seg(te, T.shrug, T.shrug + 0.8); kfoot -= Math.abs(Math.sin(k * TAU)) * 10; kt = Math.sin(k * TAU * 2) * 0.08; }
      // lift the crown and put it on
      const liftK = ease(seg(te, T.lift, T.lift + 0.7)), onK = ease(seg(te, T.lift + 0.8, T.on));
      if (te >= T.lift) { crownX = lerp(qx - s - 10, kx + 20, liftK); crownY = lerp(GROUND - s * 0.45, kfoot - s - 120, liftK); crownRot = lerp(-1.2, 0, liftK); crownX = lerp(crownX, kx, onK); crownY = lerp(crownY, kfoot - s - s * 0.16, onK); kfy = -0.4; }
      const eyeGlow = ease(seg(te, T.on, T.on + 0.6));
      if (te >= T.on) { glowAt(c, kx, kfoot - s * 0.5, 220, "255,200,80", 0.3 * eyeGlow); rays(c, kx, kfoot - s * 0.8, 0.6 * eyeGlow, { spin: te * 0.1, len: 600, n: 14 }); motes(c, te, { n: 40, color: "255,214,110", x0: kx - 120, x1: kx + 120, y0: GROUND, rise: 260, a: eyeGlow }); }
      shadow(c, kx, GROUND, s, GROUND - kfoot);
      cube(c, K, kx, kfoot, s, { fx: te >= T.on ? 0 : kfx, fy: kfy, tilt: kt, sy: ksy, eyes: te >= T.on ? "glow" : "open", eyeGlow });
      if (te < T.lift) sword(c, kshX, kshY, kang, s);
      for (const t of [T.p1, T.p2, T.p3, T.p4]) { const k = seg(te, t, t + 0.6); if (k > 0 && k < 1) { c.save(); c.globalAlpha = 1 - k; c.font = `900 22px ${FONT}`; c.fillStyle = "#fff"; c.strokeStyle = "rgba(0,0,0,.7)"; c.lineWidth = 4; c.textAlign = "center"; c.strokeText("poke", qx - 20, GROUND - s - 20 - 40 * k); c.fillText("poke", qx - 20, GROUND - s - 20 - 40 * k); c.restore(); } }
      if (te >= T.lift && te < T.on + 0.1) for (const d of [-1, 1]) hand(c, kx + d * s * 0.5, kfoot - s * 0.45, (te < T.on ? crownX : kx) + d * s * 0.34, (te < T.on ? crownY : kfoot - s * 1.16) + s * 0.02, s);
      if (te >= T.step && te < T.lift) hand(c, kx - s * 0.5, kfoot - s * 0.4, kx - s * 0.64, kfoot - s * 0.18, s, 0.9);
      if (te < T.on) crown(c, crownX, crownY, s * 0.62, crownRot, te >= T.lift ? 0.8 : 0.2);
      else { c.save(); c.translate(kx, kfoot); crown(c, 0, -s - s * 0.16, s * 0.62, 0, 1); c.restore(); }
      burst(c, kx, kfoot - s, te, T.on, { n: 50, speed: 380, size: 6, color: "#ffd04a", seed: 2 });
      // speech
      bubble(c, "?", kx, kfoot - s - 18, easeBack(seg(te, T.puzzled + 0.2, T.puzzled + 0.45)) * (1 - seg(te, T.step - 0.2, T.step)));
      bubble(c, "hello??", kx, kfoot - s - 18, easeBack(seg(te, T.hello, T.hello + 0.25)) * (1 - seg(te, T.hello + 0.9, T.hello + 1.1)));
      bubble(c, "five more minutes...", qx + 10, GROUND - s - 40, easeBack(seg(te, T.mumble, T.mumble + 0.25)) * (1 - seg(te, T.mumble + 1.2, T.mumble + 1.4)), 18);
      bubble(c, "ok then", kx, kfoot - s - 18, easeBack(seg(te, T.shrug, T.shrug + 0.25)) * (1 - seg(te, T.shrug + 0.7, T.shrug + 0.9)));
      plate(c, `👑 ${Q.name}`, qx, GROUND - s * 1.1 - 20, "#ffd04a", 14, seg(te, 0.8, 1.2) * (1 - seg(te, T.stance, T.stance + 0.3)));
      plate(c, K.name, kx, kfoot - s - 30, "#ffffff", 14, seg(te, 1.4, 1.8) * (1 - seg(te, T.stance, T.stance + 0.3)));
      c.restore();
      title(c, "LONG LIVE THE KING", W / 2, 110, 58, seg(te, T.title, T.title + 0.4));
      title(c, K.name.toUpperCase(), W / 2, H - 112, 42, seg(te, T.title + 0.5, T.title + 0.9), { top: "#ffffff", bottom: "#ffd04a" });
      subtitle(c, `${Q.name} slept through the whole thing`, W / 2, H - 74, 18, seg(te, T.title + 1.0, T.title + 1.4));
      finish(c, te, real, dur, S, { flashes: [[T.on, 0.25]] });
    },
  };
}

// ---- Update 50: the release ------------------------------------------------------------------
function sceneRelease() {
  const T = { march: 3.2, elite: 9.0, eliteHit: 11.3, onward: 11.9, beach: 16.0, sea: 16.6, seaTitle: 17.6 };
  const groupX = (te) => te < T.march ? 120 : te < T.elite ? lerp(120, 2080, (te - T.march) / (T.elite - T.march)) : te < T.onward ? 2080 : lerp(2080, 3760, ease(seg(te, T.onward, T.beach)));
  const MON = [760, 1120, 1260, 1600, 1900];
  const monT = MON.map((mx) => T.march + (mx - 180 - 120) / ((2080 - 120) / (T.elite - T.march)));
  const shakes = [[T.eliteHit, 12, 0.7], [T.seaTitle, 6, 0.6]];
  return {
    cues: [[0.3, "riser"], [T.march, "drop"], ...MON.map((_, m) => [monT[m] + 0.15, "slash"]), [T.elite, "roar"], [T.eliteHit - 0.6, "riser"], [T.eliteHit, "impact"], [T.eliteHit + 0.1, "climax"], [T.beach, "whoosh"], [T.sea, "splash"], [T.seaTitle, "victory"]],
    slows: [[T.eliteHit - 0.15, T.eliteHit + 0.1, 0.3]],
    draw(c, te, real, dur, S) {
      const team = teamOf(S.spec), n = team.length;
      const gx = groupX(te), sh = shakeAt(te, shakes, S.reduce);
      const cm = { x: gx + 150, y: 300, z: te < T.march ? 1.1 : 1.0 };
      const dusk = seg(te, T.onward, T.sea);
      bgCountry(c, te, cm, sh, dusk);
      c.save(); applyCam(c, cm, sh); groundCountry(c, te);
      // monsters on the road
      MON.forEach((mx, m) => {
        const tk = monT[m] + 0.45, alive = te < tk, k = seg(te, tk, tk + 0.6);
        if (te > tk + 0.7) return;
        const approach = clamp((te - (monT[m] - 1.2)) / 1.2), x = mx - 40 * approach, hop = Math.abs(Math.sin(te * 8 + m)) * 12;
        if (alive) { shadow(c, x, GROUND, 50); cube(c, { name: "Wanderer", hue: 0 }, x, GROUND - hop, 50, { fx: -1, tint: "#ff3030", tintA: 0.25 }); plate(c, `Lv ${2 + m} Wanderer`, x, GROUND - 62 - hop, "#ff8a78", 10, approach); }
        burst(c, x, GROUND - 25, te, tk, { n: 22, speed: 260, size: 6, color: "#ffd2a0", seed: 50 + m });
        damageNum(c, "+XP", x, GROUND - 70, te, tk, "#8fe58f");
        void k;
      });
      // the elite that blocks the road
      const EX = 2480;
      if (te < T.eliteHit + 0.2) { const sw = Math.sin(te * 1.5) * 0.02; shadow(c, EX, GROUND, 160); cube(c, { name: "Stonebreaker", hue: 30 }, EX, GROUND, 160, { fx: -1, tilt: sw, tint: "#6a4020", tintA: 0.35, sy: 1 - 0.1 * bell(te, T.eliteHit - 0.1, T.eliteHit + 0.2) }); plate(c, "Stonebreaker", EX, GROUND - 178, "#ffb070", 14, seg(te, T.elite - 1.2, T.elite - 0.8)); }
      shatter(c, "worldbreaker", EX, GROUND, 160, te, T.eliteHit + 0.15);
      ring(c, EX, GROUND, te, T.eliteHit, { r: 420, width: 14 });
      // the team
      const spots = teamSpots(n, 0, 64, 380);
      for (let i = n - 1; i >= 0; i--) {
        const sp = spots[i], who = team[i];
        const home = gx + sp.x;
        const strikes = [];
        MON.forEach((mx, m) => { if (m % n === i % n || (n < 3 && m % 2 === i % 2)) strikes.push(monT[m] + 0.45); });
        strikes.push(lerp(T.elite + 0.4, T.eliteHit - 0.6, n > 1 ? i / (n - 1) : 0.5), T.eliteHit);
        const reachOf = (ts) => { const m = monT.findIndex((t) => Math.abs(t + 0.45 - ts) < 1e-6); return m >= 0 ? MON[m] - 60 : EX - 110 - sp.row * 18; };
        const active = strikes.find((ts) => te >= ts - 0.42 && te <= ts + 0.95);
        const f = fighter(te, home, active != null ? reachOf(active) : home, strikes);
        const walking = (te > T.march && te < T.elite) || (te > T.onward && te < T.beach);
        const hop = f.hop + (walking ? Math.abs(Math.sin(te * 9 + i)) * 7 : 0);
        const s = sp.s, foot = sp.foot - hop;
        shadow(c, f.x, sp.foot, s, hop);
        cube(c, who, f.x, foot, s, { fx: 1, fy: te > T.beach ? -0.2 : 0.05, tilt: f.tilt });
        const shX = f.x + s * 0.28, shY = foot - s * 0.5;
        slashArc(c, shX, shY, s * 1.7, -1.4, 0.7, f.slash);
        sword(c, shX, shY, te > T.beach ? lerp(f.ang, -1.0, ease(seg(te, T.beach, T.beach + 0.5))) : f.ang, s);
        if (sp.named) plate(c, who.name, f.x, foot - s - 8, "#ffffff", 10, seg(te, T.march, T.march + 0.6) * (1 - seg(te, T.beach, T.beach + 0.4)));
      }
      c.restore();
      // the reveal: the open sea
      const seaA = ease(seg(te, T.sea, T.sea + 1.2));
      if (seaA > 0) {
        c.save(); c.globalAlpha = seaA;
        skyGrad(c, [[0, "#2a2a5a"], [0.35, "#d9795a"], [0.47, "#f6c27a"], [0.48, "#2e7fbf"], [1, "#0d3558"]]);
        c.fillStyle = "rgba(255,220,150,.95)"; c.beginPath(); c.arc(W * 0.72, 252, 40, Math.PI, 0); c.fill(); glowAt(c, W * 0.72, 250, 300, "255,180,100", 0.5);
        c.restore();
        const push = 1 + 0.06 * seg(te, T.sea, dur);
        c.save(); c.translate(W / 2, H / 2); c.scale(push, push); c.translate(-W / 2, -H / 2); seaHorizon(c, te, seaA); c.restore();
        // the team on the sand, from behind, looking out
        c.save(); c.globalAlpha = seaA; c.fillStyle = "#e8d39a"; c.fillRect(0, H - 92, W, 92); c.fillStyle = "#d9c07f"; c.fillRect(0, H - 92, W, 6);
        // everyone, in rows if there are a lot of them (back rows smaller, further up the sand)
        const per = Math.min(16, n), rowsN = Math.ceil(n / per);
        for (let r = rowsN - 1; r >= 0; r--) {
          const row = team.slice(r * per, r * per + per), sp = Math.min(96, 820 / row.length), sz = Math.max(26, (n > 16 ? 46 : 52) - r * 6);
          row.forEach((who, i) => { const x = W / 2 - (row.length - 1) * sp / 2 + i * sp + (r % 2) * sp * 0.25, f = H - 46 - r * 18; cube(c, who, x, f, sz, { fx: 0, fy: -1 }); });
        }
        c.restore();
      }
      // titles
      const intro = 1 - seg(te, 2.8, 3.3);
      if (intro > 0) { c.fillStyle = `rgba(0,0,0,${intro})`; c.fillRect(0, 0, W, H); }
      title(c, "UPDATE 50", W / 2, H / 2 - 40, 30, seg(te, 0.4, 0.8), { out: seg(te, 2.8, 3.2), spacing: 8 });
      const names = Array.isArray(S.spec.names) && S.spec.names.length ? S.spec.names.slice(0, 100) : team.map((p) => p.name).concat(S.spec.more ? [`and ${S.spec.more} more`] : []);
      // every player online, under the title (the block grows downward on a busy server)
      const ia = seg(te, 1.0, 1.4) * (1 - seg(te, 2.8, 3.2));
      if (ia > 0) { const hgt = -rollCall(c, "", names, W / 2, 0, 860, 0); rollCall(c, "", names, W / 2, H / 2 + 18 + hgt, 860, ia); }
      title(c, "THE SEA", W / 2, 120, 108, seg(te, T.seaTitle, T.seaTitle + 0.5), { top: "#ffffff", bottom: "#7fd0ff", glow: "rgba(90,180,255,.95)", stroke: "rgba(0,20,40,.85)", spacing: 10 });
      subtitle(c, "Ships · Islands · Treasure · Blackbeard · You", W / 2, 196, 22, seg(te, T.seaTitle + 1.0, T.seaTitle + 1.5), "#dff3ff");
      finish(c, te, real, dur, S, { flashes: [[T.eliteHit, 0.25], [T.seaTitle, 0.2]] });
    },
  };
}

// ---- the five one-of-a-kind items --------------------------------------------------------------
const RELIC = {
  swordOfLife: { name: "SWORD OF LIFE", glow: "125,255,140", style: { top: "#f2ffe8", bottom: "#6ad66a", glow: "rgba(110,255,140,.9)" },
    lines: ["Stab a normal enemy and it joins you.", ""], chips: ["RECRUITS ENEMIES"] },
  swordOfDeath: { name: "SWORD OF DEATH", glow: "255,50,70", style: { top: "#ffe0e4", bottom: "#ff3048", glow: "rgba(255,40,60,.9)" },
    lines: ["Anyone it kills waits twice as long to respawn,", "and paying to respawn costs them 10 times more."], chips: ["2× RESPAWN WAIT", "10× RESPAWN COST"] },
  godComplex: { name: "GOD COMPLEX", glow: "255,230,150", style: { top: "#ffffff", bottom: "#ffcf5a", glow: "rgba(255,220,120,.95)" },
    lines: ["No allies and no paid respawns.", ""], chips: ["2× SPEED", "2× ATTACK", "3× HEALTH"] },
  dictator: { name: "THE DICTATOR", glow: "255,190,70", style: { top: "#ffeec8", bottom: "#e0a03a", glow: "rgba(230,160,50,.9)" },
    lines: ["Controls trading, pack prices and shop markups,", "and gets up to 10% of every purchase."], chips: ["TRADING", "PRICES", "10% CUT", "TRADE FEE"] },
  theOne: { name: "THE ONE", glow: "255,214,90", style: { top: "#ffffff", bottom: "#ffd04a", glow: "rgba(255,214,90,1)" },
    lines: ["Lasts 5 minutes. Once a day.", ""], chips: ["∞ HEALTH", "3× STRENGTH", "3× SPEED", "4× RANGE"] },
};
function drawItem(c, kind, x, y, s, te, a = 1, glow = true) {
  if (a <= 0) return;
  const R = RELIC[kind];
  c.save(); c.globalAlpha *= a;
  if (glow) glowAt(c, x, y, s * 2.2, R.glow, 0.5);
  if (kind === "swordOfLife" || kind === "swordOfDeath") {
    const life = kind === "swordOfLife";
    sword(c, x, y - s * 0.9, Math.PI / 2, s, { blade: life ? "#e6ffe0" : "#2a0a0e", edge: life ? "#5ed65e" : "#ff3048", glow: life ? "#7dff8a" : "#ff2a3a", len: 1.7, noHand: true });
  } else if (kind === "godComplex") {
    c.save(); c.translate(x, y); c.globalCompositeOperation = "lighter";
    c.strokeStyle = "rgba(255,236,160,.95)"; c.lineWidth = s * 0.12; c.beginPath(); c.ellipse(0, -s * 0.2, s * 0.8, s * 0.25, 0, 0, TAU); c.stroke();
    const g = c.createRadialGradient(0, s * 0.3, 0, 0, s * 0.3, s * 0.5); g.addColorStop(0, "#ffffff"); g.addColorStop(1, "rgba(255,220,120,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, s * 0.3, s * 0.5, 0, TAU); c.fill();
    c.restore();
  } else if (kind === "dictator") {
    c.save(); c.translate(x, y); c.rotate(Math.sin(te) * 0.1);
    c.fillStyle = "#d9a23a"; c.fillRect(-s * 0.06, -s * 0.6, s * 0.12, s * 1.5); c.fillStyle = "#f6d27a"; c.fillRect(-s * 0.06, -s * 0.6, s * 0.04, s * 1.5);
    c.fillStyle = "#e8b54a"; c.beginPath(); c.arc(0, -s * 0.7, s * 0.24, 0, TAU); c.fill(); c.fillStyle = "#c8202c"; c.beginPath(); c.arc(0, -s * 0.7, s * 0.11, 0, TAU); c.fill();
    crown(c, 0, -s * 0.98, s * 0.4, 0, 0.6);
    c.restore();
  } else {
    c.save(); c.translate(x, y); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 3; i++) { c.save(); c.rotate(te * (0.8 + i * 0.5) * (i % 2 ? -1 : 1)); c.strokeStyle = "rgba(255,214,90,.85)"; c.lineWidth = 4; c.beginPath(); c.ellipse(0, 0, s * (0.6 + i * 0.2), s * (0.22 + i * 0.06), 0, 0, TAU); c.stroke(); c.restore(); }
    c.fillStyle = "#fff6d8"; c.fillRect(-s * 0.2, -s * 0.2, s * 0.4, s * 0.4);
    c.restore();
  }
  c.restore();
}
function chip(c, text, x, y, k, color) {
  if (k <= 0) return;
  c.save(); c.translate(x, y); c.scale(easeBack(clamp(k)), easeBack(clamp(k)));
  c.font = `900 17px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle";
  const w = c.measureText(text).width + 30;
  c.fillStyle = "rgba(12,10,8,.85)"; rrect(c, -w / 2, -17, w, 34, 17); c.fill(); c.lineWidth = 2.5; c.strokeStyle = `rgb(${color})`; c.stroke();
  c.fillStyle = "#fff"; c.fillText(text, 0, 1); c.restore();
}
// ---- sound cues: for each shot, which sounds play and when (seconds into the shot). "drop" brings the beat in.
function cueList(cuts, map, offset = 0) { const out = []; for (const cut of cuts) { const m = map[cut.name], list = typeof m === "function" ? m(cut.b - cut.a) : m || []; for (const [dt, name] of list) out.push([offset + cut.a + dt, name]); } return out.sort((a, b) => a[0] - b[0]); }
// Matched to the drawing: the King's chop lands at 0.32, the sweep starts at 1.3 and the flip at 1.32, the slam hits
// the floor at 2.75, the thrust goes in at 2.9 and is parried at 3.12; the locked blades spark at 0.15/0.5/0.85.
const KING_SFX = {
  enter: [[0, "whoosh"]], versus: [[0, "riser"], [0.45, "vs"]],
  duel: [[0, "drop"], [0.12, "swing"], [0.32, "clash"], [1.3, "swing"], [1.33, "dodge"], [1.5, "whoosh"], [2.25, "whoosh"], [2.48, "dodge"], [2.5, "swing"], [2.75, "boom"], [2.9, "swing"], [3.12, "parry"], [3.2, "swing"]],
  lock: [[0, "clash"], [0.05, "grind"], [0.15, "clash"], [0.5, "clash"], [0.85, "clash"], [0.9, "swing"]],
  break: [[0.15, "dodge"], [0.3, "heavy"], [0.85, "clatter"]], eyes: [[0.05, "riser"], [0.2, "shing"]],
  plunge: [[0.15, "whoosh"], [0.5, "swing"], [0.72, "whoosh"], [0.95, "stab"]], crown: [[0.45, "clink"]],
  take: [[2.3, "crownOn"], [2.95, "title"], [3.3, "victory"]],
};
const BOSS_SFX = {
  drop: [[0, "whoosh"], [0.75, "impact"], [1.05, "roar"]], surround: [[0, "drop"], [0.1, "dodge"]],
  orbit: (L) => [[0, "whoosh"], [L * 0.5 - 0.35, "riser"], [L * 0.5, "impact"], [L * 0.5 + 0.08, "dodge"], [L * 0.5 + 0.3, "dodge"], [L - 0.42, "swing"], [L - 0.3, "slash"], [L - 0.22, "slash"]],
  topSlam: [[0.4, "riser"], [0.92, "dodge"], [1.45, "impact"]], eruption: (L) => [[0.05, "quake"], [0.1, "dodge"], ...[0, 1, 2, 3, 4, 5].map((i) => [0.26 + i * 0.1, "boom"])],
  pincer: (L) => [[0.25, "swing"], [0.35, "slash"], [0.36, "swing"], [0.45, "slash"], [L * 0.62 - 0.12, "swing"], [L * 0.62, "heavy"]], pov: [[0, "whoosh"], [0.85, "swing"], [1.0, "slash"]],
  cross: [[0.4, "dodge"], [0.5, "boom"], [0.68, "boom"], [0.86, "boom"], [1.04, "boom"], [1.22, "boom"]],
  combo: (L) => { const per = L / 4, out = []; for (let k = 0; k < 4; k++) out.push([k * per + per * 0.2, "swing"], [k * per + per * 0.4, k === 3 ? "heavy" : "slash"]); return out; },
  stagger: [[0, "roar"]], leap: [[0.3, "whoosh"]], apex: [[0.15, "swing"], [0.45, "shing"]], dive: [[0, "whoosh"]], impact: [[0, "impact"]], after: [[0, "stab"], [0.45, "boom"], [0.9, "boom"]], back: [[0.15, "shatter"]], victory: [[0, "victory"]],
  rise: [[0.2, "roar"]], dark: [[0, "drop"]], stalactites: [[0, "quake"], [0.8, "dodge"], [1.23, "shatter"], [1.31, "boom"], [1.39, "shatter"]], beams: [[0.15, "rift"], [0.3, "dodge"]],
  echoes: [[0.6, "swing"], [0.7, "slash"], [0.75, "swing"], [0.85, "slash"], [0.9, "swing"], [1.0, "slash"]], caveIn: [[0, "quake"], [0.2, "dodge"], [1.0, "boom"], [1.4, "boom"], [1.8, "boom"]],
  panels: [[0.26, "swing"], [0.36, "slash"], [0.4, "swing"], [0.5, "slash"], [0.54, "swing"], [0.64, "heavy"]],
  open: [[0.4, "glitch"]], assemble: [[0.1, "glitch"], [0.6, "drop"], [1.2, "roar"]], rain: [[0.2, "glitch"], [0.35, "dodge"], [0.85, "zap"], [1.0, "zap"], [1.15, "zap"]],
  trace: [[0.1, "lock"], [0.18, "lock"], [0.26, "lock"], [0.34, "lock"], [0.72, "dodge"], [0.82, "lightning"]], segfault: [[0.6, "dodge"], [0.95, "boom"]],
  rollback: [[0.25, "swing"], [0.4, "slash"], [0.55, "glitch"], [1.3, "swing"], [1.4, "heavy"]], blink: [[0.33, "whoosh"], [0.68, "whoosh"]], echo: [[0.6, "swing"], [0.75, "slash"]],
};
const SEA_SFX = { horizon: [[0.2, "thunder"]], fleet: [[0, "drop"], [0.1, "whoosh"]], broadside: [[0.35, "cannon"], [0.5, "cannon"], [0.65, "cannon"], [1.4, "splash"], [1.55, "shipHit"]], returnFire: [[0.2, "cannon"], [0.38, "cannon"], [0.56, "cannon"], [0.7, "shipHit"], [0.88, "shipHit"]], deck: [[0.42, "cannon"]], ram: [[0.8, "boom"], [0.85, "shipHit"], [0.9, "splash"]], repair: [[0.15, "cannon"], [0.27, "cannon"], [0.39, "cannon"], [0.6, "shatter"]], board: [[0.1, "whoosh"], [0.95, "clash"]], duel: [[0.18, "swing"], [0.3, "slash"], [0.83, "swing"], [0.95, "slash"], [1.0, "clash"]], victory: [[0, "victory"]] };
// Aura: flame-like wisps going up round a character (for the big moments).
function aura(c, x, foot, s, te, color, a = 1) {
  if (a <= 0) return;
  c.save(); c.globalCompositeOperation = "lighter";
  glowAt(c, x, foot - s * 0.5, s * 1.3, color, 0.25 * a);
  for (let i = 0; i < 16; i++) {
    const ph = (te * 1.3 + i * 0.371) % 1, ox = (i / 15 - 0.5) * s * 1.25 + Math.sin(te * 3 + i) * s * 0.05, y = foot - ph * s * 1.9, w = s * 0.11 * (1 - ph * 0.6);
    c.fillStyle = `rgba(${color},${0.55 * a * (1 - ph)})`; c.beginPath(); c.ellipse(x + ox, y, w, w * 2.6, Math.sin(te * 2 + i) * 0.2, 0, TAU); c.fill();
  }
  c.restore();
}

// ---- the five one-of-a-kind items: each has its own film and its own story --------------------------
function cutsOf(plan) { const cuts = []; let at = 0; for (const [name, len] of plan) { cuts.push({ name, a: at, b: at + len }); at += len; } const f = (te) => cuts.find((x) => te >= x.a && te < x.b) || cuts[cuts.length - 1]; f.cuts = cuts; return f; }
function caption(c, text, a, y = H - 92) { subtitle(c, text, W / 2, y, 22, a, "#f4ead2"); }
// Old-film look for the flashbacks: warm tint, dark corners, a few fixed scratches (no flicker).
function oldFilm(c, a = 1, tint = "112,74,30") {
  c.save(); c.globalCompositeOperation = "color"; c.fillStyle = `rgba(${tint},${0.85 * a})`; c.fillRect(0, 0, W, H); c.restore();
  const v = c.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.85); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, `rgba(20,10,0,${0.7 * a})`); c.fillStyle = v; c.fillRect(0, 0, W, H);
  c.fillStyle = `rgba(255,240,210,${0.12 * a})`; for (const x of [130, 410, 777]) c.fillRect(x, 0, 1.5, H);
}
function desat(c, a) { if (a <= 0) return; c.save(); c.globalCompositeOperation = "saturation"; c.fillStyle = `rgba(128,128,128,${a})`; c.fillRect(0, 0, W, H); c.restore(); }
function hammer(c, x, y, ang, s) { c.save(); c.translate(x, y); c.rotate(ang); c.fillStyle = "#6a4a2a"; c.fillRect(-s * 0.04, -s * 0.7, s * 0.08, s * 0.7); c.fillStyle = "#4a4a52"; c.fillRect(-s * 0.18, -s * 0.82, s * 0.36, s * 0.18); c.restore(); }
function bolt(c, x0, y0, x1, y1, seed, a, w = 6) {
  if (a <= 0) return; const R = rng(seed), pts = [[x0, y0]], n = 10;
  for (let i = 1; i < n; i++) pts.push([lerp(x0, x1, i / n) + (R() - 0.5) * 60, lerp(y0, y1, i / n)]); pts.push([x1, y1]);
  c.save(); c.globalCompositeOperation = "lighter"; c.lineJoin = "round";
  for (const [lw, col] of [[w * 4, `rgba(255,220,120,${0.35 * a})`], [w, `rgba(255,255,240,${a})`]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }
  c.restore();
}
function coin(c, x, y, r, spin) { c.save(); c.translate(x, y); c.scale(Math.max(0.15, Math.abs(Math.cos(spin))), 1); c.fillStyle = "#ffd04a"; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.strokeStyle = "#a8781c"; c.lineWidth = 2; c.stroke(); c.fillStyle = "#fff0b0"; c.fillRect(-r * 0.15, -r * 0.5, r * 0.3, r); c.restore(); }
function takenFrom(c, S, a, y = H - 62) { if (S.spec.prev) subtitle(c, `Taken from ${S.spec.prev}`, W / 2, y, 17, a, "#d8cdb8"); }

// SWORD OF LIFE: the forge, the healer, pulled out of the roots, and what it does
function sceneSwordOfLife() {
  const R = RELIC.swordOfLife, cutAt = cutsOf([["forge", 3.2], ["healer", 2.6], ["roots", 2.8], ["demo", 4.0], ["end", 99]]);
  const D0 = cutAt.cuts.find((x) => x.name === "demo").a;
  return { slows: [[D0 + 0.76, D0 + 0.98, 0.3]], cues: cueList(cutAt.cuts, { forge: [[0.6, "block"], [1.3, "block"], [2.0, "block"]], healer: [[0.9, "heal"]], roots: [[1.2, "riser"], [1.8, "title"], [1.85, "drop"]], demo: [[0.05, "dodge"], [0.55, "riser"], [0.72, "swing"], [0.78, "slash"], [0.86, "slash"], [0.94, "heavy"], [1.2, "heal"], [1.3, "heal"], [1.45, "heal"], [2.4, "dodge"], [2.45, "roar"]], end: [[0, "victory"]] }), draw(c, te, real, dur, S) {
    const who = S.spec.who || { name: "Someone" }, cut = cutAt(te), lt = te - cut.a, s = 76, sh0 = { x: 0, y: 0 };
    switch (cut.name) {
      case "forge": {
        const cam = { x: 480, y: 300, z: lerp(1.15, 1.25, lt / 3.2) };
        skyGrad(c, [[0, "#1a0e06"], [1, "#4a2a12"]]); glowAt(c, 700, 330, 260, "255,140,40", 0.5 + 0.1 * Math.sin(te * 5));
        c.save(); applyCam(c, cam, sh0); floorStone(c, "#3a2616", "#1a1008");
        c.fillStyle = "#2a2a30"; c.fillRect(420, GROUND - 70, 140, 24); c.fillRect(455, GROUND - 46, 70, 46);
        for (const [dx, life] of [[-20, true], [26, false]]) sword(c, 440 + dx + 20, GROUND - 76, -0.02, 60, { blade: life ? "#e6ffe0" : "#2a0a0e", edge: life ? "#5ed65e" : "#ff3048", glow: `rgba(255,${life ? 200 : 80},60,.8)`, noHand: true });
        const strike = [0.6, 1.3, 2.0].reduce((m, t) => Math.max(m, bell(lt, t - 0.25, t + 0.05)), 0);
        cube(c, { name: "Smith", hue: 25 }, 340, GROUND, s, { fx: 1, fy: 0.2 }); hammer(c, 340 + s * 0.4, GROUND - s * 0.55, lerp(0.3, -1.4, strike), s);
        hand(c, 340 + s * 0.5, GROUND - s * 0.5, 340 + s * 0.4, GROUND - s * 0.55, s);
        for (const t of [0.6, 1.3, 2.0]) burst(c, 470, GROUND - 74, lt, t, { n: 24, speed: 300, life: 0.6, size: 4, color: "#ffc070", gravity: 400, seed: Math.round(t * 10) });
        c.restore(); oldFilm(c);
        caption(c, "Two swords were made from the same steel.", seg(lt, 0.4, 0.9) * (1 - seg(lt, 2.9, 3.2)));
        break;
      }
      case "healer": {
        bgRelic(c, te, "swordOfLife", { x: 480, y: 300, z: 1 }, sh0); c.save(); applyCam(c, { x: 480, y: 300, z: 1.05 }, sh0); floorStone(c, "#4f8f4a", "#2f6b3c", "rgba(0,0,0,.1)");
        for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, k = seg(lt, 0.2 + i * 0.05, 0.6 + i * 0.05), x = 480 + Math.cos(a) * 160, y = GROUND + Math.sin(a) * 26; if (k > 0) { c.fillStyle = ["#ff8ad8", "#fff27a", "#9ad8ff"][i % 3]; c.beginPath(); c.arc(x, y - 6 * k, 6 * k, 0, TAU); c.fill(); } }
        cube(c, { name: "Healer", hue: 140 }, 440, GROUND, s, { fx: 1, fy: 0.2, eyes: "closed" });
        sword(c, 440 + s * 0.4, GROUND - s * 0.6, Math.PI / 2 - 0.1, s, { blade: "#e6ffe0", edge: "#5ed65e", glow: "#7dff8a" });
        const up = ease(seg(lt, 0.9, 1.8)); cube(c, { name: "", hue: 0 }, 600, GROUND, 60, { fx: -1, sy: lerp(0.5, 1, up), tilt: lerp(0.8, 0, up), eyes: up > 0.8 ? "open" : "closed", tint: "#ff3030", tintA: 0.3 * (1 - up) });
        glowAt(c, 600, GROUND - 30, 90, "125,255,140", 0.5 * bell(lt, 0.9, 2.2));
        c.restore(); oldFilm(c, 0.7, "90,110,40");
        caption(c, "The first went to a healer who never wanted to hurt anyone.", seg(lt, 0.3, 0.8) * (1 - seg(lt, 2.3, 2.6)));
        break;
      }
      case "roots": {
        const pull = 1.8, cam = { x: lerp(380, 480, ease(seg(lt, 0, 1.4))), y: 330, z: lerp(1.1, 1.45, ease(seg(lt, 1.2, pull))) }, sh = shakeAt(lt, [[pull, 12, 0.6]], S.reduce);
        bgRelic(c, te, "swordOfLife", cam, sh); c.save(); applyCam(c, cam, sh); floorStone(c, "#3a6a34", "#1f4a24", "rgba(0,0,0,.12)");
        c.fillStyle = "#5a3a1e"; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(520, GROUND - 10); c.quadraticCurveTo(520 + (i - 2.5) * 40, GROUND - 40 - (i % 2) * 20, 520 + (i - 2.5) * 70, GROUND + 4); c.lineTo(520 + (i - 2.5) * 70 + 10, GROUND + 4); c.quadraticCurveTo(520 + (i - 2.5) * 36, GROUND - 26, 530, GROUND - 10); c.fill(); }
        const out = ease(seg(lt, pull, pull + 0.5)), hx = 520, hy = GROUND - 60 - 120 * out;
        sword(c, hx, hy - 20, lerp(Math.PI / 2, -Math.PI / 2, out), s, { blade: "#e6ffe0", edge: "#5ed65e", glow: "#7dff8a", len: 1.6, noHand: true });
        const kx = lerp(250, 470, ease(seg(lt, 0, 1.2)));
        cube(c, who, kx, GROUND, s, { fx: 1, fy: lt > 1.2 ? -0.3 : 0.05, eyes: lt > pull ? "narrow" : "open" });
        if (lt > 1.2) hand(c, kx + s * 0.5, GROUND - s * 0.5, hx, hy, s);
        if (lt > pull) { rays(c, hx, hy, 0.9 * seg(lt, pull, pull + 0.4), { color: "125,255,140", spin: te * 0.2, len: 600 }); burst(c, hx, GROUND - 20, lt, pull, { n: 60, speed: 360, size: 7, color: (r) => r > 0.5 ? "#7dff8a" : "#d8ffb0", gravity: 100, seed: 3 }); for (let i = 0; i < 16; i++) { const a = i * 0.4 + te * 2, d = 60 + ((lt - pull) * 160 + i * 20) % 220; c.fillStyle = "#6ad66a"; c.beginPath(); c.ellipse(hx + Math.cos(a) * d, hy + Math.sin(a) * d * 0.5, 7, 3, a, 0, TAU); c.fill(); } }
        c.restore();
        title(c, R.name, W / 2, 104, 60, seg(lt, pull + 0.3, pull + 0.7), R.style);
        subtitle(c, who.name, W / 2, 156, 24, seg(lt, pull + 0.6, pull + 1.0), `rgb(${R.glow})`);
        break;
      }
      case "demo": { // three of them charge in; one dash cuts through all three; they get back up green and charge with you
        const sh = shakeAt(lt, [[0.94, 14, 0.5], [2.4, 8, 0.4]], S.reduce), cam = { x: lerp(470, 600, ease(seg(lt, 0.6, 1.1))) + lerp(0, 100, ease(seg(lt, 1.6, 2.3))) + easeIn(seg(lt, 2.4, 4.0)) * 900, y: 300, z: lerp(1.05, 1.0, ease(seg(lt, 1.6, 2.3))) };
        bgRelic(c, te, "swordOfLife", cam, sh); c.save(); applyCam(c, cam, sh); floorStone(c, "#4f8f4a", "#2f6b3c", "rgba(0,0,0,.1)");
        const dash = seg(lt, 0.7, 1.0), charge = easeIn(seg(lt, 2.4, 4.0)) * 900, hits = [0.78, 0.86, 0.94];
        const hx = lt < 0.7 ? 300 : lerp(300, 880, easeOut3(dash)), turnBack = lt > 1.5;
        [640, 740, 820].forEach((ex0, k) => {
          const ex = lt < 0.7 ? lerp(ex0 + 260, ex0, ease(seg(lt, 0, 0.6))) : ex0, hitT = hits[k], green = ease(seg(lt, hitT + 0.25, hitT + 0.75)), kneel = bell(lt, hitT, hitT + 0.7);
          const x = lerp(ex, [520, 640, 760][k], ease(seg(lt, 1.6, 2.2))) + charge, bob = lt > 2.4 ? Math.abs(Math.sin(lt * 14 + k)) * 6 : 0;
          if (lt > hitT && lt < hitT + 0.6) { glowAt(c, ex, GROUND - 40, 120, "125,255,140", 0.8 * (1 - seg(lt, hitT, hitT + 0.6))); }
          if (green > 0) { c.save(); c.globalCompositeOperation = "lighter"; c.fillStyle = `rgba(125,255,140,${0.35 * bell(lt, hitT + 0.2, hitT + 0.9)})`; c.fillRect(ex - 34, GROUND - 400, 68, 400); c.restore(); }
          if (green > 0.5) aura(c, x, GROUND - bob, 64, te, "125,255,140", 0.6);
          cube(c, { name: "", hue: lerp(0, 120, green) }, x, GROUND - bob, 64, { fx: green > 0.5 ? 1 : -1, sy: 1 - 0.3 * kneel, tint: "#ff3030", tintA: 0.4 * (1 - green), eyes: kneel > 0.4 ? "closed" : green > 0.9 ? "narrow" : "open" });
          burst(c, ex, GROUND - 32, lt, hitT, { n: 26, speed: 340, size: 7, color: (r) => (r > 0.5 ? "#7dff8a" : "#ffffff"), seed: 9 + k });
        });
        if (dash > 0 && dash < 1) for (let g = 1; g <= 4; g++) cube(c, who, hx - g * 60, GROUND, s, { fx: 1, alpha: 0.12 * (5 - g) });
        const px = hx + charge, pb = lt > 2.4 ? Math.abs(Math.sin(lt * 14)) * 6 : 0;
        aura(c, px, GROUND - pb, s, te, "125,255,140", 0.4 + 0.6 * seg(lt, 0, 0.6));
        cube(c, who, px, GROUND - pb, s, { fx: turnBack && lt < 2.4 ? -0.4 : 1, eyes: "narrow", eyeGlow: seg(lt, 0.5, 0.7) });
        sword(c, px + s * 0.28, GROUND - pb - s * 0.5, dash > 0 && dash < 1 ? lerp(-1.2, 1.2, dash) : lt > 2.4 ? 0.2 : 0.6, s, { blade: "#e6ffe0", edge: "#5ed65e", glow: "#7dff8a" });
        c.restore();
        if (dash > 0) slashStreak(c, seg(lt, 0.72, 1.05), W * 0.1, H * 0.66, W * 0.95, H * 0.6, "125,255,140", 12);
        if (dash > 0 && dash < 1) speedLines(c, 0.9, 1, 6);
        if (lt > 2.4) speedLines(c, 0.6, 1, 8);
        caption(c, "Anything it cuts gets back up, on your side.", seg(lt, 1.5, 1.9) * (1 - seg(lt, 3.7, 4.0)));
        break;
      }
      default: {
        const cam = { x: 480, y: 330, z: 1.4 };
        bgRelic(c, te, "swordOfLife", cam, sh0); c.save(); applyCam(c, cam, sh0); floorStone(c, "#4f8f4a", "#2f6b3c", "rgba(0,0,0,.1)");
        rays(c, 480, GROUND - 160, 0.8, { color: "125,255,140", spin: te * 0.12, len: 700 });
        aura(c, 480, GROUND, s, te, "125,255,140", 0.9);
        cube(c, who, 480, GROUND, s, { fx: 0, fy: -0.3, eyes: "narrow" });
        sword(c, 480 + s * 0.3, GROUND - s * 0.6, -Math.PI / 2 + 0.15, s, { blade: "#e6ffe0", edge: "#5ed65e", glow: "#7dff8a", len: 1.6 });
        c.restore();
        title(c, R.name, W / 2, 96, 54, seg(lt, 0.1, 0.4), R.style);
        R.chips.forEach((t, i) => chip(c, t, W / 2, 152, seg(lt, 0.4, 0.7), R.glow));
        takenFrom(c, S, seg(lt, 0.8, 1.2));
      }
    }
    finish(c, te, real, dur, S, { flashes: [] });
  } };
}

// SWORD OF DEATH: the healer's brother, no second chances, it falls out of the sky, the grip, what it does
function sceneSwordOfDeath() {
  const R = RELIC.swordOfDeath, cutAt = cutsOf([["brother", 3.0], ["chains", 2.4], ["meteor", 2.0], ["grip", 2.2], ["demo", 3.8], ["end", 99]]);
  const RED = { blade: "#2a0a0e", edge: "#ff3048", glow: "#ff2a3a", len: 1.7 };
  const grave = (c, x, y, s = 1) => { c.fillStyle = "#2a2226"; c.beginPath(); c.moveTo(x - 18 * s, y); c.lineTo(x - 18 * s, y - 34 * s); c.arc(x, y - 34 * s, 18 * s, Math.PI, 0); c.lineTo(x + 18 * s, y); c.fill(); c.strokeStyle = "rgba(0,0,0,.5)"; c.lineWidth = 2; c.stroke(); };
  return { slows: [], cues: cueList(cutAt.cuts, { brother: [[0, "whoosh"]], chains: [[0.8, "snare"]], meteor: [[0, "riser"], [1.0, "impact"], [1.05, "drop"]], grip: [[0.5, "static"], [1.3, "title"]], demo: [[0.6, "slash"], [2.2, "error"]], end: [[0, "victory"]] }), draw(c, te, real, dur, S) {
    const who = S.spec.who || { name: "Someone" }, cut = cutAt(te), lt = te - cut.a, s = 76, sh0 = { x: 0, y: 0 };
    switch (cut.name) {
      case "brother": {
        const cam = { x: 480, y: 300, z: lerp(1.0, 1.12, lt / 3) };
        bgRelic(c, te, "swordOfDeath", cam, sh0); c.save(); applyCam(c, cam, sh0); floorStone(c, "#2a1418", "#0c0406");
        for (const [x, sc] of [[220, 0.8], [330, 1], [640, 0.9], [760, 1.1]]) grave(c, x, GROUND, sc);
        cube(c, { name: "", hue: 0 }, 480, GROUND, s, { fx: 0, fy: 0.1, eyes: "narrow", tint: "#000", tintA: 0.55 });
        sword(c, 480 + s * 0.35, GROUND - s * 0.6, Math.PI / 2 - 0.15, s, RED);
        c.restore(); oldFilm(c, 0.8, "110,30,30");
        caption(c, "The second sword went to the healer's brother.", seg(lt, 0.4, 0.9) * (1 - seg(lt, 2.7, 3.0)));
        break;
      }
      case "chains": {
        const cam = { x: 480, y: 320, z: 1.3 };
        bgRelic(c, te, "swordOfDeath", cam, sh0); c.save(); applyCam(c, cam, sh0); floorStone(c, "#2a1418", "#0c0406");
        grave(c, 480, GROUND, 1.3);
        const rise = bell(lt, 0.2, 1.6) * (1 - seg(lt, 1.6, 2.2)), gy = GROUND - 20 - 120 * rise;
        cube(c, { name: "", hue: 200 }, 480, gy, 60, { fx: 0, alpha: 0.55, eyes: "closed", tint: "#cfe8ff", tintA: 0.5 });
        c.strokeStyle = "#8a1a24"; c.lineWidth = 5; c.setLineDash([10, 6]); for (const d of [-1, 1]) { c.beginPath(); c.moveTo(480 + d * 120, GROUND + 10); c.quadraticCurveTo(480 + d * 60, GROUND - 10, 480 + d * 20, gy - 30); c.stroke(); } c.setLineDash([]);
        glowAt(c, 480, GROUND, 140, "220,40,50", 0.4 * seg(lt, 0.8, 1.4));
        c.restore(); oldFilm(c, 0.6, "110,30,30");
        caption(c, "He didn't give second chances.", seg(lt, 0.3, 0.8) * (1 - seg(lt, 2.1, 2.4)));
        break;
      }
      case "meteor": {
        const hit = 1.0, cam = { x: 480, y: 280, z: 1.0 }, sh = shakeAt(lt, [[hit, 18, 0.8]], S.reduce);
        bgRelic(c, te, "swordOfDeath", cam, sh); c.save(); applyCam(c, cam, sh); floorStone(c, "#2a1418", "#0c0406");
        for (const [x, sc] of [[160, 0.8], [300, 1], [680, 0.9], [820, 1.1]]) grave(c, x, GROUND, sc);
        const k = seg(lt, 0, hit), x = lerp(900, 500, easeIn(k)), y = lerp(-200, GROUND - 40, easeIn(k));
        if (lt < hit) { c.strokeStyle = "rgba(255,60,70,.7)"; c.lineWidth = 10; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 160, y - 240); c.stroke(); glowAt(c, x, y, 90, "255,50,60", 0.8); }
        sword(c, lt < hit ? x : 500, (lt < hit ? y : GROUND - 40) - 110, Math.PI / 2 + (lt < hit ? -0.6 : 0), s, { ...RED, noHand: true });
        if (lt >= hit) { glowAt(c, 500, GROUND, 220, "255,40,50", 0.6); c.strokeStyle = "#ff3048"; c.lineWidth = 4; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI, len = 260 * ease(seg(lt, hit, hit + 0.4)); c.beginPath(); c.moveTo(500, GROUND + 4); c.lineTo(500 + Math.cos(a) * len * (i % 2 ? 1 : -1), GROUND + 4 + Math.abs(Math.sin(a)) * 30); c.stroke(); } }
        ring(c, 500, GROUND, lt, hit, { r: 600, color: "255,60,70", width: 18 });
        burst(c, 500, GROUND, lt, hit, { n: 50, speed: 420, size: 8, color: "#ff3048", gravity: 500, seed: 5 });
        c.restore();
        break;
      }
      case "grip": {
        if (lt < 1.1) { // the hand closes on the hilt
          c.fillStyle = "#0c0406"; c.fillRect(0, 0, W, H); focusLines(c, W / 2, H / 2, 0.6, { color: "255,60,70", inner: 200, seed: 4 });
          sword(c, W / 2 - 40, H / 2 - 120, Math.PI / 2, 300, { ...RED, len: 1.2, noHand: true });
          const close = ease(seg(lt, 0.2, 0.6)); hand(c, W / 2 - 300, H / 2 + 120, lerp(W / 2 - 160, W / 2 - 40, close), lerp(H / 2 + 60, H / 2 + 30, close), 300);
          for (let i = 0; i < 5; i++) { const k = seg(lt, 0.5 + i * 0.08, 1.0 + i * 0.08); if (k > 0) { c.strokeStyle = `rgba(255,50,60,${1 - k})`; c.lineWidth = 3; c.beginPath(); c.moveTo(W / 2 - 40, H / 2 + 30); c.lineTo(W / 2 - 40 - 200 * k * (i % 2 ? 1 : -0.6), H / 2 + 30 + 120 * k * ((i % 3) - 1)); c.stroke(); } }
        } else faceShot(c, who, te, lt - 1.1, { bg: ["#140306", "#5a0a12"], eyes: "narrow", eyeGlow: 1, dur: 1.1, lines: "255,80,90", glintAt: 0.3 });
        if (lt > 1.1) { glowAt(c, W / 2 - 90, H * 0.47 + 20, 80, "255,40,50", 0.7); glowAt(c, W / 2 + 90, H * 0.47 + 20, 80, "255,40,50", 0.7); }
        title(c, R.name, W / 2, 96, 58, seg(lt, 1.3, 1.7), R.style);
        subtitle(c, who.name, W / 2, 148, 24, seg(lt, 1.5, 1.9), `rgb(${R.glow})`);
        break;
      }
      case "demo": {
        const cam = { x: 480, y: 300, z: 1.1 }, hit = 0.6;
        bgRelic(c, te, "swordOfDeath", cam, sh0); c.save(); applyCam(c, cam, sh0); floorStone(c, "#2a1418", "#0c0406");
        cube(c, who, 380, GROUND, s, { fx: 1, eyes: "narrow" }); sword(c, 380 + s * 0.28, GROUND - s * 0.5, lt < hit ? lerp(-1.2, 0.8, easeIn(seg(lt, hit - 0.2, hit))) : 0.8, s, RED);
        if (lt < hit) slashArc(c, 380 + s * 0.28, GROUND - s * 0.5, s * 1.8, -1.2, 0.8, seg(lt, hit - 0.15, hit + 0.2), "#ff8090");
        const gone = seg(lt, hit, hit + 0.8); cube(c, { name: "Victim", hue: 200 }, 560, GROUND, 64, { fx: -1, eyes: lt >= hit ? "x" : "open", alpha: 1 - gone, tilt: 0.6 * easeOut(gone) });
        const ghost = seg(lt, hit + 0.6, hit + 1.4), pull = seg(lt, hit + 1.6, hit + 2.2);
        if (ghost > 0) { cube(c, { name: "", hue: 200 }, 560, GROUND - 90 * ghost * (1 - pull), 56, { fx: -1, alpha: 0.5 * (1 - pull), tint: "#cfe8ff", tintA: 0.5, eyes: "closed" }); c.strokeStyle = "#8a1a24"; c.lineWidth = 4; c.setLineDash([8, 6]); c.beginPath(); c.moveTo(560, GROUND + 6); c.lineTo(560, GROUND - 90 * ghost * (1 - pull) - 20); c.stroke(); c.setLineDash([]); }
        c.restore();
        // the respawn clock doubles, the price tag goes up ten times
        const ck = seg(lt, 1.6, 2.0), dbl = seg(lt, 2.2, 2.6);
        if (ck > 0) { c.save(); c.globalAlpha = ck; c.fillStyle = "rgba(12,6,8,.85)"; rrect(c, 640, 150, 230, 120, 14); c.fill(); c.strokeStyle = "#ff3048"; c.lineWidth = 3; c.stroke(); c.font = `900 22px ${FONT}`; c.fillStyle = "#ffb0b8"; c.textAlign = "left"; c.fillText("Respawn", 660, 186); c.font = `900 40px ${FONT}`; c.fillStyle = "#fff"; c.fillText(dbl < 0.5 ? "10s" : "20s", 660, 236); c.font = `900 22px ${FONT}`; c.fillStyle = "#ffd04a"; c.fillText(dbl < 0.5 ? "50 pts" : "500 pts", 760, 236); c.restore(); }
        caption(c, "Anyone it kills waits twice as long, and pays ten times more to come back.", seg(lt, 1.7, 2.2) * (1 - seg(lt, 3.5, 3.8)));
        break;
      }
      default: {
        const cam = { x: 480, y: 320, z: 1.2 };
        bgRelic(c, te, "swordOfDeath", cam, sh0); c.save(); applyCam(c, cam, sh0); floorStone(c, "#2a1418", "#0c0406");
        const x = lerp(480, 520, lt / 3), sc = lerp(1, 0.82, ease(seg(lt, 0, 3)));
        aura(c, x, GROUND - 10, s * sc, te, "255,40,60", 0.9); cube(c, who, x, GROUND - 10, s * sc, { eyes: "none" }); sword(c, x + s * sc * 0.42, GROUND - 10 - s * sc * 0.4, 1.3, s * sc, RED);
        c.restore();
        title(c, R.name, W / 2, 96, 54, seg(lt, 0.1, 0.4), R.style);
        R.chips.forEach((t, i) => chip(c, t, W / 2 + (i - 0.5) * 210, 152, seg(lt, 0.4 + i * 0.2, 0.7 + i * 0.2), R.glow));
        takenFrom(c, S, seg(lt, 0.9, 1.3));
      }
    }
    finish(c, te, real, dur, S, { flashes: [] });
  } };
}

// GOD COMPLEX: up the mountain, sword to the sky, one bolt, blessed, what it gives, what it costs
function sceneGodComplex() {
  const R = RELIC.godComplex, cutAt = cutsOf([["climb", 2.4], ["raise", 1.4], ["strike", 1.2], ["blessed", 3.2], ["gifts", 2.8], ["cost", 2.4], ["quote", 99]]);
  const peak = (c) => { c.fillStyle = "#2a2430"; c.beginPath(); c.moveTo(-600, H + 200); c.lineTo(380, GROUND + 6); c.lineTo(580, GROUND + 6); c.lineTo(1600, H + 200); c.fill(); c.fillStyle = "#3a3240"; c.fillRect(380, GROUND, 200, 8); };
  const storm = (c, te, a = 1) => { skyGrad(c, [[0, "#0a0a14"], [0.6, "#2a2a40"], [1, "#4a4058"]]); c.fillStyle = `rgba(20,20,34,${0.9 * a})`; for (let i = 0; i < 8; i++) { const x = ((i * 170 + te * 30) % 1300) - 160; c.beginPath(); c.ellipse(x, 70 + (i % 3) * 26, 190, 44, 0, 0, TAU); c.fill(); } };
  return { slows: [], cues: cueList(cutAt.cuts, { climb: [[0, "whoosh"]], raise: [[0.1, "riser"]], strike: [[0.25, "thunder"], [0.3, "drop"]], blessed: [[0.3, "title"], [0.6, "crownOn"]], gifts: [[0, "dash"], [0.95, "slash"], [1.3, "heal"]], cost: [[0.4, "whoosh"]], quote: [[0, "victory"]] }), draw(c, te, real, dur, S) {
    const who = S.spec.who || { name: "Someone" }, cut = cutAt(te), lt = te - cut.a, s = 76, sh0 = { x: 0, y: 0 };
    switch (cut.name) {
      case "climb": {
        const cam = { x: lerp(330, 480, ease(lt / 2.4)), y: lerp(380, 320, lt / 2.4), z: 0.95 };
        storm(c, te); c.save(); applyCam(c, cam, sh0); peak(c);
        const k = ease(seg(lt, 0, 2.2)), x = lerp(120, 480, k), y = lerp(H + 60, GROUND, k);
        cube(c, who, x, y - Math.abs(Math.sin(lt * 8)) * 4, s, { fx: 1, fy: -0.3 }); sword(c, x + s * 0.28, y - s * 0.5, 0.5, s);
        c.restore();
        caption(c, "The gods only ever pick one.", seg(lt, 0.4, 0.9) * (1 - seg(lt, 2.1, 2.4)));
        break;
      }
      case "raise": { // from below: the sword goes up into the clouds
        storm(c, te);
        c.save(); c.translate(W / 2, 150); c.globalCompositeOperation = "lighter"; for (let i = 0; i < 4; i++) { c.rotate(te * 0.3); c.strokeStyle = `rgba(200,190,255,${0.15 + i * 0.05})`; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, 120 + i * 60, 40 + i * 20, 0, 0, TAU); c.stroke(); } c.restore();
        const up = ease(seg(lt, 0.1, 0.8)), sz = 360;
        cube(c, who, W / 2, H + 150, sz, { fx: 0, fy: -0.9, eyes: "narrow" });
        const ang = lerp(0.3, -Math.PI / 2, up), sx = W / 2 + sz * 0.3, sy = H + 150 - sz * 0.75;
        sword(c, sx, sy, ang, sz * 0.75, { glow: up > 0.9 ? "#fff6c0" : null });
        break;
      }
      case "strike": { // one bolt, straight into the sword
        const hitT = 0.25, sh = shakeAt(lt, [[hitT, 16, 0.8]], S.reduce);
        storm(c, te); c.save(); c.translate(sh.x, sh.y); applyCam(c, { x: 480, y: 300, z: 1.25 }, sh0); peak(c);
        cube(c, who, 480, GROUND, s, { fx: 0, fy: -0.8, eyes: lt > hitT ? "glow" : "narrow", eyeGlow: seg(lt, hitT, hitT + 0.5) });
        sword(c, 480 + s * 0.3, GROUND - s * 0.7, -Math.PI / 2, s, { glow: "#fff6c0", len: 1.6 });
        bolt(c, 520, -400, 480 + s * 0.3, GROUND - s * 0.7 - s * 1.8, 7, seg(lt, hitT - 0.05, hitT) * (1 - seg(lt, hitT + 0.35, hitT + 0.9)), 9);
        glowAt(c, 480, GROUND - 80, 260, "255,236,160", 0.8 * (1 - seg(lt, hitT, 1.2)));
        burst(c, 480 + s * 0.3, GROUND - s * 2.4, lt, hitT, { n: 60, speed: 500, size: 6, color: "#fff6c0", seed: 2 });
        c.restore();
        break;
      }
      case "blessed": {
        skyGrad(c, [[0, "#f6e7b8"], [0.5, "#f3c977"], [1, "#e7a24b"]]);
        rays(c, W / 2, H * 0.55, 0.9, { color: "255,255,230", spin: te * 0.1, len: 800, n: 20 });
        const hov = Math.sin(lt * 2) * 8, sz = 150;
        glowAt(c, W / 2, H * 0.62 - sz / 2, 260, "255,220,120", 0.6);
        c.save(); c.globalCompositeOperation = "lighter"; for (const d of [-1, 1]) { c.fillStyle = "rgba(255,250,220,.55)"; c.beginPath(); c.moveTo(W / 2 + d * sz * 0.4, H * 0.62 - sz * 0.7 + hov); c.quadraticCurveTo(W / 2 + d * sz * 1.8, H * 0.62 - sz * 1.4 + hov, W / 2 + d * sz * 2.0, H * 0.62 - sz * 0.6 + hov); c.quadraticCurveTo(W / 2 + d * sz * 1.2, H * 0.62 - sz * 0.6 + hov, W / 2 + d * sz * 0.4, H * 0.62 - sz * 0.35 + hov); c.fill(); } c.restore();
        c.strokeStyle = "rgba(255,250,210,.95)"; c.lineWidth = 6; c.beginPath(); c.ellipse(W / 2, H * 0.62 - sz - 30 + hov, sz * 0.45, sz * 0.12, 0, 0, TAU); c.stroke();
        aura(c, W / 2, H * 0.62 + hov, sz, te, "255,236,160", 1);
        cube(c, who, W / 2, H * 0.62 + hov, sz, { fx: 0, fy: 0.1, eyes: "glow", eyeGlow: 1 });
        sword(c, W / 2 + sz * 0.32, H * 0.62 - sz * 0.5 + hov, -Math.PI / 2 + 0.25, sz, { glow: "#fff6c0" });
        title(c, "YOU'VE BEEN BLESSED", W / 2, 100, 48, seg(lt, 0.3, 0.7), R.style);
        title(c, "BY THE GODS", W / 2, 158, 48, seg(lt, 0.6, 1.0), R.style);
        subtitle(c, `${R.name}: ${who.name}`, W / 2, H - 70, 26, seg(lt, 1.4, 1.8), "#ffffff");
        break;
      }
      case "gifts": { // three panels: speed, attack, health
        c.fillStyle = "#1a1206"; c.fillRect(0, 0, W, H);
        const items = [["2× SPEED", "#3a8ae0"], ["2× ATTACK", "#e0563a"], ["3× HEALTH", "#3ae07a"]];
        items.forEach(([label, col], i) => {
          const x0 = i * W / 3, k = seg(lt, i * 0.25, i * 0.25 + 0.3), cx = x0 + W / 6;
          panel(c, [[x0 + 4, 40], [x0 + W / 3 - 4, 40], [x0 + W / 3 - 4, H - 40], [x0 + 4, H - 40]], k, () => {
            const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#1a1206"); g.addColorStop(1, col); c.fillStyle = g; c.fillRect(0, 0, W, H);
            if (i === 0) { for (let j = 3; j >= 0; j--) cube(c, who, cx - 40 + ((lt * 260 + j * 30) % 160) - 60, H * 0.7, 100, { fx: 1, alpha: j ? 0.15 * (4 - j) : 1 }); }
            else if (i === 1) { cube(c, who, cx - 30, H * 0.7, 110, { fx: 1, eyes: "narrow" }); slashArc(c, cx + 5, H * 0.7 - 55, 170, -1.4, 0.9, seg(lt, 0.9, 1.4), "#ffffff", 1.6); sword(c, cx + 5, H * 0.7 - 55, lerp(-1.4, 0.9, easeIn(seg(lt, 0.9, 1.2))), 110, { glow: "#ffe08a" }); }
            else { cube(c, who, cx, H * 0.7, 100, { fx: 0, eyes: "glow", eyeGlow: 1 }); const fill = ease(seg(lt, 1.2, 2.0)); c.fillStyle = "rgba(0,0,0,.6)"; c.fillRect(cx - 120, H * 0.2, 240, 20); c.fillStyle = "#3ae07a"; c.fillRect(cx - 120, H * 0.2, 80 + 160 * fill, 20); }
          });
          chip(c, label, cx, H - 80, seg(lt, i * 0.25 + 0.3, i * 0.25 + 0.6), "255,220,120");
        });
        break;
      }
      case "cost": { // the price: no allies, no buying a respawn
        const cam = { x: 480, y: 320, z: 1.15 };
        storm(c, te, 0.5); c.save(); applyCam(c, cam, sh0); peak(c);
        const leave = ease(seg(lt, 0.4, 1.8));
        [[300, 40], [380, 200], [600, 300], [680, 120]].forEach(([x, hue], i) => { const dx = (x < 480 ? -1 : 1) * 300 * leave; cube(c, { name: "", hue }, x + dx, GROUND, 56, { fx: x < 480 ? -1 : 1, alpha: 1 - leave * 0.8 }); });
        glowAt(c, 480, GROUND - 40, 120, "255,220,120", 0.5);
        cube(c, who, 480, GROUND, s, { fx: 0, fy: 0.1, eyes: "glow", eyeGlow: 1 });
        c.restore();
        caption(c, "No allies. No paid respawns.", seg(lt, 0.3, 0.8));
        R.chips.forEach((t, i) => chip(c, t, W / 2 + (i - 1) * 190, 110, seg(lt, 1.0 + i * 0.15, 1.3 + i * 0.15), R.glow));
        break;
      }
      default: {
        faceShot(c, who, te, lt, { bg: ["#3a2408", "#e0a03a"], eyes: "glow", eyeGlow: 1, dur: 2, lines: "255,240,200", zoom: [1, 1.12], glintAt: 0.2 });
        subtitle(c, "Who needs a second chance at life when you won't die anyway?", W / 2, H - 90, 22, seg(lt, 0.4, 0.9), "#fff6d8");
        takenFrom(c, S, seg(lt, 1.0, 1.4));
      }
    }
    finish(c, te, real, dur, S, { flashes: [[4.05, 0.3]] });
  } };
}

// THE DICTATOR: the doors, the long walk, the throne, the decree, the money, the balcony
function sceneDictator() {
  const R = RELIC.dictator, cutAt = cutsOf([["doors", 2.6], ["carpet", 2.2], ["throne", 2.0], ["decree", 2.6], ["coins", 2.4], ["balcony", 99]]);
  const hall = (c, te, cam) => bgRelic(c, te, "dictator", cam, { x: 0, y: 0 });
  return { slows: [], cues: cueList(cutAt.cuts, { doors: [[0.5, "boom"]], carpet: [[0, "drop"]], throne: [[0.8, "title"]], decree: [[1.55, "boom"]], coins: [[0.2, "coin"], [0.6, "coin"], [1.0, "coin"], [1.4, "coin"]], balcony: [[0, "victory"]] }), draw(c, te, real, dur, S) {
    const who = S.spec.who || { name: "Someone" }, cut = cutAt(te), lt = te - cut.a, s = 76, sh0 = { x: 0, y: 0 };
    switch (cut.name) {
      case "doors": {
        c.fillStyle = "#0c0604"; c.fillRect(0, 0, W, H);
        const open = ease(seg(lt, 0.5, 2.0));
        glowAt(c, W / 2, H / 2, 380, "255,210,140", 0.7 * open);
        c.fillStyle = `rgba(255,235,190,${0.9 * open})`; c.fillRect(W / 2 - 140 * open, 60, 280 * open, H - 60);
        cube(c, who, W / 2, H - 40, 90, { eyes: "none", tint: "#000", tintA: 0.85 });
        for (const d of [-1, 1]) { c.fillStyle = "#4a1a10"; c.fillRect(W / 2 + (d < 0 ? -140 - 140 * open * 1.4 : 140 * open * 1.4), 60, 140, H - 60); c.strokeStyle = "#e0b04a"; c.lineWidth = 4; c.strokeRect(W / 2 + (d < 0 ? -140 - 140 * open * 1.4 : 140 * open * 1.4) + 14, 80, 112, H - 120); }
        caption(c, "Nobody voted for the first Dictator.", seg(lt, 0.5, 1.0) * (1 - seg(lt, 2.3, 2.6)), H - 60);
        break;
      }
      case "carpet": { // from behind, walking the carpet; everyone on both sides bows
        const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#2a120a"); g.addColorStop(1, "#5a2a14"); c.fillStyle = g; c.fillRect(0, 0, W, H);
        c.fillStyle = "#8c1d2b"; c.beginPath(); c.moveTo(W / 2 - 40, 200); c.lineTo(W / 2 + 40, 200); c.lineTo(W / 2 + 260, H); c.lineTo(W / 2 - 260, H); c.fill();
        c.fillStyle = "#d4a13c"; c.fillRect(W / 2 - 50, 120, 100, 80); crown(c, W / 2, 110, 50, 0, 0.5);
        for (let r = 5; r >= 0; r--) for (const d of [-1, 1]) { const y = 230 + r * 55, sc = 0.45 + r * 0.14, x = W / 2 + d * (90 + r * 45), bow = 0.4 * ease(seg(lt, 0.2 + (5 - r) * 0.12, 0.6 + (5 - r) * 0.12)); cube(c, { name: "", hue: (r * 53 + (d + 1) * 40) % 360 }, x, y, 60 * sc, { fx: -d, fy: 0.6, tilt: -d * bow }); }
        const k = lt / 2.2, sz = lerp(150, 110, k);
        cube(c, who, W / 2, H + 40 - k * 40, sz, { eyes: "none" });
        caption(c, "Nobody had to.", seg(lt, 0.6, 1.0), 70);
        break;
      }
      case "throne": {
        const cam = { x: 480, y: 300, z: lerp(1.0, 1.3, ease(seg(lt, 0.6, 2.0))) };
        hall(c, te, cam); c.save(); applyCam(c, cam, sh0); floorThrone(c);
        c.fillStyle = "#6a1418"; c.fillRect(400, GROUND - 230, 160, 230); c.fillStyle = "#e0b04a"; c.fillRect(390, GROUND - 240, 180, 16); c.fillRect(390, GROUND - 100, 180, 14); crown(c, 480, GROUND - 262, 50, 0, 0.6);
        const sit = ease(seg(lt, 0.2, 0.7));
        cube(c, who, 480, GROUND - 86 * sit, s, { fx: 0, fy: 0.1, eyes: "narrow" });
        const sx = 480 + s * 0.7, sy = GROUND - 86 * sit - s * 0.9; drawItem(c, "dictator", sx, sy, 70, te, seg(lt, 0.7, 1.0), true);
        hand(c, 480 + s * 0.5, GROUND - 86 * sit - s * 0.45, sx, sy + 20, s, seg(lt, 0.7, 1.0));
        c.restore();
        title(c, R.name, W / 2, 100, 60, seg(lt, 0.8, 1.2), R.style);
        subtitle(c, who.name, W / 2, 152, 24, seg(lt, 1.0, 1.4), `rgb(${R.glow})`);
        break;
      }
      case "decree": { // from above: the rules on paper, and the stamp
        c.fillStyle = "#3a2010"; c.fillRect(0, 0, W, H);
        c.save(); c.translate(W / 2, H / 2); c.rotate(-0.04);
        c.fillStyle = "#f1e4c4"; c.fillRect(-230, -210, 460, 420); c.strokeStyle = "#a88a5a"; c.lineWidth = 3; c.strokeRect(-220, -200, 440, 400);
        c.font = `900 28px ${FONT}`; c.fillStyle = "#4a2a10"; c.textAlign = "center"; c.fillText("BY ORDER OF", 0, -150); c.font = `900 22px ${FONT}`; c.fillText(who.name, 0, -116);
        c.font = `700 22px ${FONT}`; c.textAlign = "left";
        ["Player trading", "Ability pack prices", "Shop markups", "Trade request fee"].forEach((t, i) => { const k = seg(lt, 0.3 + i * 0.25, 0.5 + i * 0.25); c.globalAlpha = k; c.fillStyle = "#3a2010"; c.fillText(`· ${t}`, -170, -60 + i * 44); });
        c.globalAlpha = 1;
        const stamp = seg(lt, 1.5, 1.7);
        if (stamp > 0) { c.save(); c.translate(90, 140); c.rotate(-0.2); c.scale(lerp(1.6, 1, easeIn(stamp)), lerp(1.6, 1, easeIn(stamp))); c.globalAlpha = stamp; c.strokeStyle = "#c8202c"; c.lineWidth = 6; c.strokeRect(-100, -30, 200, 60); c.font = `900 34px ${FONT}`; c.fillStyle = "#c8202c"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("APPROVED", 0, 2); c.restore(); }
        c.restore();
        caption(c, "Trading, pack prices, shop markups. Their call now.", seg(lt, 0.4, 0.9) * (1 - seg(lt, 2.3, 2.6)), H - 40);
        break;
      }
      case "coins": {
        const cam = { x: 480, y: 300, z: 1.05 };
        hall(c, te, cam); c.save(); applyCam(c, cam, sh0); floorThrone(c);
        const pile = ease(seg(lt, 0.2, 2.2));
        c.fillStyle = "#e8b54a"; c.beginPath(); c.ellipse(480, GROUND, 120 + 160 * pile, 30 + 90 * pile, 0, Math.PI, 0); c.fill(); glowAt(c, 480, GROUND - 40, 260 * pile, "255,210,90", 0.5);
        for (let i = 0; i < 40; i++) { const t0 = (i * 0.053) % 2.0, k = seg(lt, t0, t0 + 0.6); if (k <= 0 || k >= 1) continue; coin(c, 200 + (i * 151) % 560, lerp(-40, GROUND - 40 - 80 * pile, easeIn(k)), 12, te * 8 + i); }
        cube(c, who, 480, GROUND - 60 - 90 * pile, s, { fx: 0, fy: 0.2, eyes: "narrow" });
        c.restore();
        caption(c, "And a cut of everything sold.", seg(lt, 0.4, 0.9));
        R.chips.forEach((t, i) => chip(c, t, W / 2 + (i - 1) * 170, 110, seg(lt, 0.9 + i * 0.15, 1.2 + i * 0.15), R.glow));
        break;
      }
      default: { // the balcony: the whole crowd below
        skyGrad(c, [[0, "#1a0e1a"], [0.6, "#5a2a2a"], [1, "#d07a3a"]]);
        for (let r = 0; r < 4; r++) for (let i = 0; i < 18; i++) { const x = 30 + i * 52 + (r % 2) * 26, y = H - 20 - r * 36, bow = 0.35 * Math.max(0, Math.sin(lt * 2.4 - i * 0.3 - r * 0.5)); cube(c, { name: "", hue: (i * 41 + r * 70) % 360 }, x, y, 34 - r * 3, { fx: 0, fy: -0.8, tilt: bow * 0.3, sy: 1 - bow * 0.2 }); }
        c.fillStyle = "#3a1810"; c.fillRect(W / 2 - 170, 250, 340, 40); c.fillStyle = "#e0b04a"; c.fillRect(W / 2 - 170, 250, 340, 8);
        for (const d of [-1, 1]) { c.fillStyle = "#8a1c1c"; c.fillRect(W / 2 + d * 230 - 40, 40, 80, 200); crown(c, W / 2 + d * 230, 120, 40, 0, 0.3); }
        aura(c, W / 2, 250, 90, te, "255,70,60", 0.7); cube(c, who, W / 2, 250, 90, { fx: 0, fy: 0.4, eyes: "narrow" }); drawItem(c, "dictator", W / 2 + 70, 170, 60, te, 1, true); hand(c, W / 2 + 45, 205, W / 2 + 70, 190, 90);
        title(c, R.name, W / 2, 96, 54, seg(lt, 0.1, 0.4), R.style);
        takenFrom(c, S, seg(lt, 0.6, 1.0), 140);
      }
    }
    finish(c, te, real, dur, S, { flashes: [] });
  } };
}

// THE ONE: time stops, the eyes, the rise, the shockwave over the whole island, the numbers, the clock
function sceneTheOne() {
  const R = RELIC.theOne, cutAt = cutsOf([["freeze", 2.4], ["eyes", 1.0], ["rise", 2.4], ["wave", 2.0], ["power", 2.8], ["clock", 2.8], ["end", 99]]);
  return { slows: [], cues: cueList(cutAt.cuts, { freeze: [[0.5, "rift"]], eyes: [[0.3, "riser"]], rise: [[0.2, "theOne"], [0.25, "drop"]], wave: [[0.1, "boom"]], power: [[0.3, "heal"], [0.6, "heal"], [0.9, "heal"], [1.2, "heal"]], clock: [[0.9, "title"]], end: [[0, "victory"]] }), draw(c, te, real, dur, S) {
    const who = S.spec.who || { name: "Someone" }, cut = cutAt(te), lt = te - cut.a, s = 76, sh0 = { x: 0, y: 0 };
    switch (cut.name) {
      case "freeze": { // everyone mid-step; the rain stops in the air; the colour drains out
        const cam = { x: 480, y: 300, z: 1.0 };
        bgCountry(c, te < 0.8 ? te : 0.8, cam, sh0, 0.3); c.save(); applyCam(c, cam, sh0); groundCountry(c, 0.8);
        const stop = seg(lt, 0.5, 0.9), tt = lt < 0.5 ? lt : 0.5 + (lt - 0.5) * (1 - stop) * 0.2;
        [[200, 40], [330, 200], [620, 300], [760, 120]].forEach(([x, hue], i) => cube(c, { name: "", hue }, x + tt * 60 * (i % 2 ? -1 : 1), GROUND - Math.abs(Math.sin(tt * 9 + i)) * 10, 56, { fx: i % 2 ? -1 : 1 }));
        cube(c, who, 480, GROUND, s, { fx: 0, eyes: "closed" });
        c.restore();
        rain(c, tt, 0.4); desat(c, 0.9 * stop);
        caption(c, "Once a day, for five minutes, one player can't be stopped.", seg(lt, 0.7, 1.2));
        break;
      }
      case "eyes": faceShot(c, who, te, lt, { bg: ["#2a1d05", "#6a4a0a"], eyes: "glow", eyeGlow: ease(seg(lt, 0.2, 0.6)), dur: 1.0, lines: "255,214,90", glintAt: 0.5 }); break;
      case "rise": { // up into the air, twice the size, a column of light; the colour comes back around them
        const cam = { x: 480, y: 280, z: 1.0 }, k = ease(seg(lt, 0.2, 1.8));
        bgCountry(c, 0.8, cam, sh0, 0.3); c.save(); applyCam(c, cam, sh0); groundCountry(c, 0.8);
        [[200, 40], [330, 200], [620, 300], [760, 120]].forEach(([x, hue], i) => cube(c, { name: "", hue }, x, GROUND, 56, { fx: i % 2 ? -1 : 1 }));
        c.save(); c.globalCompositeOperation = "lighter"; const pg = c.createLinearGradient(400, 0, 560, 0); pg.addColorStop(0, "rgba(255,214,90,0)"); pg.addColorStop(0.5, `rgba(255,240,180,${0.7 * k})`); pg.addColorStop(1, "rgba(255,214,90,0)"); c.fillStyle = pg; c.fillRect(400, -600, 160, GROUND + 600); c.restore();
        const sz = s * (1 + k), foot = GROUND - 120 * k;
        cube(c, who, 480, foot, sz, { fx: 0, eyes: "glow", eyeGlow: 1 }); sword(c, 480 + sz * 0.28, foot - sz * 0.5, 0.5, sz, { glow: "#ffe08a" });
        c.restore();
        desat(c, 0.9 * (1 - seg(lt, 0.6, 2.2)));
        break;
      }
      case "wave": { // over the whole island from above: one ring of gold going out to the edges
        c.fillStyle = "#0d3558"; c.fillRect(0, 0, W, H);
        c.fillStyle = "#3f7a3a"; c.beginPath(); c.ellipse(W / 2, H / 2, 330, 210, 0.1, 0, TAU); c.fill(); c.fillStyle = "#e8d39a"; c.lineWidth = 0;
        c.strokeStyle = "#e8d39a"; c.lineWidth = 10; c.beginPath(); c.ellipse(W / 2, H / 2, 330, 210, 0.1, 0, TAU); c.stroke();
        for (const [x, y] of [[-150, -60], [120, -90], [60, 90], [-90, 100]]) { c.fillStyle = "#b35b4a"; c.fillRect(W / 2 + x - 16, H / 2 + y - 16, 32, 32); }
        const k = ease(seg(lt, 0.1, 1.6)), ox = W / 2 + 20, oy = H / 2 + 10;
        const R2 = rng(12); for (let i = 0; i < 30; i++) { const a = R2() * TAU, d = 40 + R2() * 260, x = ox + Math.cos(a) * d, y = oy + Math.sin(a) * d * 0.62, push = clamp((k * 520 - d) / 60); c.fillStyle = "#fff"; c.fillRect(x + Math.cos(a) * 14 * push - 3, y + Math.sin(a) * 10 * push - 3, 6, 6); }
        c.save(); c.globalCompositeOperation = "lighter"; c.strokeStyle = `rgba(255,214,90,${1 - seg(lt, 1.2, 2.0)})`; c.lineWidth = 14; c.beginPath(); c.ellipse(ox, oy, k * 520, k * 520 * 0.62, 0, 0, TAU); c.stroke(); c.restore();
        glowAt(c, ox, oy, 60, "255,214,90", 1);
        break;
      }
      case "power": {
        c.fillStyle = "#0b0703"; c.fillRect(0, 0, W, H); bgRelic(c, te, "theOne", { x: 480, y: 300, z: 1 }, sh0);
        const sz = 170, hov = Math.sin(lt * 2) * 8;
        glowAt(c, W / 2, H * 0.62 - sz / 2, 240, "255,214,90", 0.5);
        aura(c, W / 2, H * 0.66 + hov, sz, te, "255,214,90", 1);
        cube(c, who, W / 2, H * 0.66 + hov, sz, { fx: 0, eyes: "glow", eyeGlow: 1 });
        R.chips.forEach((t, i) => { const a = -Math.PI / 2 + (i - 1.5) * 0.75, x = W / 2 + Math.cos(a) * 330, y = H * 0.5 + Math.sin(a) * 200 + 120; chip(c, t, x, y, seg(lt, 0.3 + i * 0.3, 0.6 + i * 0.3), "255,214,90"); });
        c.font = `900 26px ${FONT}`; c.fillStyle = "rgba(0,0,0,.6)"; c.fillRect(W / 2 - 160, H - 60, 320, 22); c.fillStyle = "#ffd04a"; c.fillRect(W / 2 - 160, H - 60, 320 * ease(seg(lt, 1.6, 2.4)), 22);
        if (lt > 2.4) { c.fillStyle = "#fff"; c.textAlign = "center"; c.fillText("∞", W / 2, H - 70); }
        break;
      }
      case "clock": {
        c.fillStyle = "#0b0703"; c.fillRect(0, 0, W, H); bgRelic(c, te, "theOne", { x: 480, y: 300, z: 1 }, sh0);
        const secs = 300 - Math.floor(Math.max(0, lt - 0.8) * 1.5), mm = Math.floor(secs / 60), ss = String(secs % 60).padStart(2, "0");
        title(c, `${mm}:${ss}`, W / 2, H / 2 + 20, 140, seg(lt, 0.1, 0.4), R.style);
        title(c, R.name, W / 2, 110, 60, seg(lt, 0.9, 1.3), R.style);
        subtitle(c, who.name, W / 2, H - 100, 26, seg(lt, 1.1, 1.5), `rgb(${R.glow})`);
        break;
      }
      default: {
        const cam = { x: 480, y: 300, z: 1.0 };
        bgCountry(c, te, cam, sh0, 0.3); c.save(); applyCam(c, cam, sh0); groundCountry(c, te);
        const sz = s * 2; glowAt(c, 480, GROUND - sz / 2, 220, "255,214,90", 0.4);
        cube(c, who, 480, GROUND, sz, { fx: 0, fy: 0.1, eyes: "glow", eyeGlow: 1 }); sword(c, 480 + sz * 0.28, GROUND - sz * 0.5, 0.5, sz, { glow: "#ffe08a" });
        c.restore();
        caption(c, "After that, they're like everyone else. Until tomorrow.", seg(lt, 0.3, 0.8), H - 110);
        takenFrom(c, S, seg(lt, 0.9, 1.3));
      }
    }
    finish(c, te, real, dur, S, { flashes: [] });
  } };
}

// ---- boss fights: each boss has its own shots and its real moves; the team fights from both sides ----------
// Who stands where around a boss in the middle: alternate sides (finisher on the left), top hitters nearest.
function ringSpots(n, cx, hw, gap = 66) {
  const out = [];
  for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, j = Math.floor(i / 2); out.push({ side, j, x: cx + side * (hw + 70 + j * gap), foot: GROUND + (j % 2 ? -24 : 8), s: j === 0 ? 64 : j === 1 ? 58 : 52 }); }
  return out;
}
// 2.5D: the arenas seen from above are tilted towards the camera. Floor points are squashed towards the horizon,
// fighters stand up on them (nearer = bigger) and everything is drawn back to front.
const TILT = 0.5;
function tiltPt(cx, cy, r, x, y) { const dy = y - cy; return { x, y: cy + dy * TILT, k: 1 + (dy / r) * 0.24 }; }
function tiltStage(c, kind, te, cx, cy, r, lt = 0) {
  const sky = { worldbreaker: ["#1a0b05", "#5a2a10", "255,150,60"], warden: ["#07040e", "#24133a", "190,120,255"], you: ["#010604", "#06261a", "57,217,138"] }[kind] || ["#050406", "#1a1a1a", "255,255,255"];
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
  // far wall: pillars along the horizon, sliding slowly (the camera drifts round)
  const hz = cy - r * TILT - 30, R = rng(hash(kind) + 7);
  for (let i = 0; i < 14; i++) { const x = ((i * 97 + lt * 26) % (W + 200)) - 100, h = 60 + R() * 120, w = 18 + R() * 26; c.fillStyle = "rgba(0,0,0,.45)"; c.fillRect(x - w / 2, hz - h, w, h + 40); }
  glowAt(c, cx, hz, W * 0.6, sky[2], 0.12);
  // the platform has a side to it
  c.save(); c.translate(cx, cy + 34); c.scale(1, TILT); c.fillStyle = "rgba(0,0,0,.6)"; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.restore();
  c.save(); c.translate(cx, cy); c.scale(1, TILT); c.translate(-cx, -cy); topArena(c, kind, te, cx, cy, r, true); c.restore();
}
// Draw a list of { y, f } back to front.
const byDepth = (items) => { items.sort((a, b) => a.y - b.y); for (const o of items) o.f(); };
// A few faded copies along a dash, so you can see where someone came from.
function ghosts(c, who, x0, y0, x1, y1, k, s, o = {}) { if (k <= 0 || k >= 1) return; for (let g = 1; g <= 3; g++) { const q = Math.max(0, k - g * 0.12); cube(c, who, lerp(x0, x1, q), lerp(y0, y1, q), s, { ...o, alpha: 0.12 * (4 - g) }); } }
// Nearest spot (along x) at least `gap` away from every danger point. Tries small moves first, outward first.
function safeX(x, dangers, gap, side = 1, max = 260) { for (let d = 0; d <= max; d += 6) for (const sg of d ? [side, -side] : [1]) { const nx = x + sg * d; if (dangers.every((q) => Math.abs(nx - q) >= gap)) return nx; } return x + side * max; }
// The name of the boss's move, slid in like an anime callout.
function moveCard(c, text, lt, L, color = "255,74,58") {
  const a = seg(lt, 0, 0.18) * (1 - seg(lt, L - 0.25, L)); if (a <= 0) return;
  c.save(); c.globalAlpha *= a; c.translate(W - 36 - 60 * (1 - easeOut3(seg(lt, 0, 0.25))), 104); c.rotate(-0.05);
  c.font = `900 26px ${FONT}`; const w = c.measureText(text).width + 70;
  c.fillStyle = "rgba(8,6,10,.88)"; c.beginPath(); c.moveTo(-w, -26); c.lineTo(0, -26); c.lineTo(-14, 22); c.lineTo(-w - 14, 22); c.closePath(); c.fill();
  c.fillStyle = `rgb(${color})`; c.fillRect(-w - 4, -26, 8, 48);
  c.textAlign = "right"; c.textBaseline = "middle"; c.fillStyle = "#fff"; c.fillText(text, -30, -2);
  c.restore();
}
// Top-down arena (the way the game itself looks): a round floor seen from above.
function topArena(c, kind, te, cx, cy, r, noBg = false) {
  const cols = { worldbreaker: ["#6b5236", "#2c2016", "255,190,90"], warden: ["#2a1b3e", "#0c0716", "200,120,255"], you: ["#082015", "#010604", "57,217,138"] }[kind];
  if (!noBg) { c.fillStyle = "#050406"; c.fillRect(0, 0, W, H); }
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]);
  c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
  c.strokeStyle = `rgba(${cols[2]},.55)`; c.lineWidth = 6; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
  c.strokeStyle = "rgba(0,0,0,.25)"; c.lineWidth = 2;
  if (kind === "you") { for (let x = cx - r; x < cx + r; x += 48) { c.beginPath(); c.moveTo(x, cy - r); c.lineTo(x, cy + r); c.stroke(); } for (let y = cy - r; y < cy + r; y += 48) { c.beginPath(); c.moveTo(cx - r, y); c.lineTo(cx + r, y); c.stroke(); } }
  else { const R = rng(hash(kind) + 3); for (let i = 0; i < 14; i++) { const a = R() * TAU, d = R() * r * 0.9; c.beginPath(); c.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); c.lineTo(cx + Math.cos(a + 0.3) * (d + 40), cy + Math.sin(a + 0.3) * (d + 40)); c.stroke(); } }
  glowAt(c, cx, cy, r * 1.1, cols[2], 0.12 + 0.04 * Math.sin(te * 2));
}
// A telegraph circle on the floor that fills up before the hit (same idea as in the game).
function telegraph(c, x, y, r, k, color = "255,70,50", squash = 1) {
  if (k <= 0) return;
  c.save(); c.translate(x, y); c.scale(1, squash);
  c.fillStyle = `rgba(${color},${0.12 + 0.18 * k})`; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.strokeStyle = `rgba(${color},.9)`; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
  c.fillStyle = `rgba(${color},.35)`; c.beginPath(); c.arc(0, 0, r * clamp(k), 0, TAU); c.fill();
  c.restore();
}
// A fighter swinging: a quick slash arc and the blade.
function swingAt(c, who, x, foot, s, side, k, o = {}) {
  const fx = -side; // facing the boss in the middle
  cube(c, who, x, foot, s, { fx, fy: 0.05, eyes: "narrow", tilt: o.tilt || 0, sy: o.sy || 1, alpha: o.alpha ?? 1, tint: o.tint, tintA: o.tintA });
  const from = fx > 0 ? -1.3 : Math.PI + 1.3, to = fx > 0 ? 0.7 : Math.PI - 0.7, ang = k > 0 ? lerp(from, to, easeIn(clamp(k * 1.4))) : (fx > 0 ? 0.5 : Math.PI - 0.5);
  if (k > 0 && k < 1) slashArc(c, x + fx * s * 0.28, foot - s * 0.5, s * 1.8, from, to, k, o.arc || "#fffaf0", o.arcW || 1.2);
  sword(c, x + fx * s * 0.28, foot - s * 0.5, ang, s, { glow: o.glow || null, alpha: o.alpha ?? 1 });
}

function sceneBossFight(kind) {
  const B = BOSS[kind], bs = B.size, BX = 480, hw = bs / 2;
  const FIN = [["leap", 1.2], ["apex", 0.7], ["dive", 0.45], ["impact", 0.22], ["after", 1.5], ["back", 1.3], ["victory", 99]];
  const PLANS = {
    worldbreaker: [["drop", 2.0], ["surround", 1.4], ["orbit", 2.2], ["topSlam", 2.2], ["eruption", 1.1], ["pincer", 1.4], ["pov", 1.3], ["cross", 2.0], ["combo", 1.6], ["stagger", 0.8]],
    warden: [["rise", 2.0], ["dark", 1.4], ["orbit", 2.2], ["stalactites", 2.0], ["beams", 1.5], ["echoes", 1.5], ["caveIn", 2.2], ["pincer", 1.0], ["panels", 1.3], ["stagger", 0.8]],
    you: [["open", 2.6], ["assemble", 1.8], ["orbit", 2.2], ["rain", 2.0], ["trace", 1.4], ["segfault", 1.6], ["rollback", 1.7], ["blink", 1.1], ["echo", 1.2], ["pincer", 1.3], ["combo", 1.4], ["stagger", 0.8]],
    blackbeard: [], // its own sea battle uses only the finishing shots from here
  };
  const cuts = []; let at = 0;
  for (const [name, len] of [...PLANS[kind], ...FIN]) { cuts.push({ name, a: at, b: at + len }); at += len; }
  const C = B.crack, at0 = (nm) => cuts.find((x) => x.name === nm), slows = [];
  const hs = (nm, dt) => { const k = at0(nm); if (k) { const t0 = k.a + (typeof dt === "function" ? dt(k.b - k.a) : dt); slows.push([t0 - 0.02, t0 + 0.1, 0.25]); } };
  hs("orbit", (L) => L * 0.5); hs("topSlam", 1.45); hs("pincer", (L) => L * 0.62); hs("combo", (L) => L * 0.85); hs("stalactites", 1.23); hs("impact", 0);
  return {
    slows, cuts,
    cues: cueList(cuts, BOSS_SFX),
    draw(c, te, real, dur, S) {
      const team = teamOf(S.spec), n = team.length, fin = team[0], mates = n > 1 ? team.slice(1) : [fin];
      const spots = ringSpots(n, BX, hw);
      const cut = cuts.find((x) => te >= x.a && te < x.b) || cuts[cuts.length - 1], lt = te - cut.a, L = cut.b - cut.a;
      const sh0 = { x: 0, y: 0 }, shake = (amp, t0, d = 0.5) => (S.reduce ? sh0 : shakeAt(lt, [[t0, amp, d]], false));
      const more = S.spec.more || 0, others = n - 1 + more;
      const who = (i) => n === 1 ? fin : n === 2 ? (i % 2 ? fin : team[1]) : mates[i % Math.min(4, mates.length)];
      const boss = (o = {}) => drawBoss(c, kind, o.x ?? BX, o.foot ?? GROUND, o.s ?? bs, te, { glitch: kind === "you" ? 0.4 : 0, ...o });
      let used = null;
      const stage = (cam, sh = sh0, sink = 0) => { used = { cam, sh }; bossStage(c, kind, te, cam, sh, sink); bossFloor(c, kind); };
      const team3 = (fn) => { for (let i = n - 1; i >= 0; i--) fn(team[i], spots[i], i); };
      const ready = (w, sp, o = {}) => { shadow(c, sp.x, sp.foot, sp.s, o.lift || 0); cube(c, w, sp.x + (o.dx || 0), sp.foot - (o.lift || 0), sp.s, { fx: -sp.side, fy: 0.05, ...o.cube }); sword(c, sp.x + (o.dx || 0) - sp.side * sp.s * 0.28, sp.foot - (o.lift || 0) - sp.s * 0.5, sp.side < 0 ? 0.5 : Math.PI - 0.5, sp.s); };
      switch (cut.name) {
        // ======================================================== shared shots
        case "surround": { // they come in from both edges
          const cam = { x: BX, y: 300, z: lerp(0.94, 1.0, lt / L) };
          stage(cam);
          boss({ eyeA: 1, crack: 0.1 });
          team3((w, sp, i) => {
            const k = ease(seg(lt, 0.05 + sp.j * 0.07, 0.85 + sp.j * 0.07)), x = lerp(BX + sp.side * (W / 2 + 160), sp.x, k), bob = k < 1 ? Math.abs(Math.sin(lt * 10 + i)) * 7 : 0;
            ready(w, { ...sp, x }, { lift: bob });
            plate(c, w.name, x, sp.foot - sp.s - 10 - bob, i === 0 ? "#ffd04a" : "#ffffff", 10, seg(lt, 0.9, 1.2));
          });
          c.restore();
          break;
        }
        case "pincer": { // both sides at once, the finisher last and hardest
          const cam = { x: BX, y: 305, z: lerp(1.0, 1.12, ease(lt / L)) }, sh = shake(9, 0.4, 0.4), sh2 = shake(12, L * 0.62, 0.5);
          stage(cam, { x: sh.x + sh2.x, y: sh.y + sh2.y });
          boss({ hurt: bell(lt, 0.35, 0.7) + bell(lt, L * 0.6, L), crack: 0.35 });
          team3((w, sp, i) => {
            const ts = i === 0 ? L * 0.62 : sp.side < 0 ? 0.35 : 0.45, reach = BX + sp.side * (hw + 34 + sp.j * 6);
            const go = seg(lt, ts - 0.22, ts), back = seg(lt, ts + 0.25, ts + 0.6), x = lerp(sp.x, reach, easeIn(go)) + (reach - sp.x) * -ease(back);
            if (go > 0 && go < 1) for (let k = 3; k >= 1; k--) cube(c, w, x + sp.side * k * 26, sp.foot, sp.s, { fx: -sp.side, alpha: 0.1 * (4 - k) });
            shadow(c, x, sp.foot, sp.s);
            swingAt(c, w, x, sp.foot, sp.s, sp.side, seg(lt, ts - 0.1, ts + 0.25), { glow: i === 0 ? "#ffe08a" : null, arc: i === 0 ? "#fff2b0" : "#fffaf0" });
          });
          for (const side of [-1, 1]) burst(c, BX + side * hw, GROUND - bs * 0.45, lt, side < 0 ? 0.35 : 0.45, { n: 30, speed: 380, size: 7, seed: side < 0 ? 3 : 4 });
          burst(c, BX - hw, GROUND - bs * 0.5, lt, L * 0.62, { n: 60, speed: 520, size: 9, color: `rgb(${C})`, seed: 5 });
          c.restore();
          slashStreak(c, seg(lt, L * 0.6, L * 0.9), W * 0.1, H * 0.2, W * 0.9, H * 0.8, C, 9);
          break;
        }
        case "pov": { // through the boss's eyes: they charge straight at you from both sides
          const g = c.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, W * 0.7); g.addColorStop(0, "#3a1a10"); g.addColorStop(1, "#0a0404"); c.fillStyle = g; c.fillRect(0, 0, W, H);
          c.fillStyle = "#5b4636"; c.beginPath(); c.moveTo(0, H); c.lineTo(W * 0.2, H * 0.62); c.lineTo(W * 0.8, H * 0.62); c.lineTo(W, H); c.fill();
          const order = team.slice(0, 6).map((w, i) => ({ w, i })).reverse();
          for (const { w, i } of order) {
            const side = i % 2 ? 1 : -1, d = clamp((lt - i * 0.08) / (L - 0.1)), k = easeIn(d), sz = lerp(46, i === 0 ? 420 : 300, k), x = W / 2 + side * lerp(260 + i * 40, i === 0 ? 40 : 200, k), foot = lerp(H * 0.64, H + sz * 0.3, k);
            cube(c, w, x, foot, sz, { fx: -side * 0.3, fy: 0.25, eyes: "narrow", eyeGlow: i === 0 ? seg(lt, 0.6, 1.0) : 0 });
            sword(c, x - side * sz * 0.3, foot - sz * 0.62, side < 0 ? -1.0 : Math.PI + 1.0, sz * 0.8, { glow: i === 0 ? "#ffe08a" : null });
          }
          const v = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.9); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(120,10,0,.55)"); c.fillStyle = v; c.fillRect(0, 0, W, H);
          c.strokeStyle = `rgba(${C},.5)`; c.lineWidth = 3; for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; c.beginPath(); c.moveTo(W / 2 + Math.cos(a) * W * 0.55, H / 2 + Math.sin(a) * H * 0.62); c.lineTo(W / 2 + Math.cos(a) * W * 0.47, H / 2 + Math.sin(a) * H * 0.5); c.stroke(); }
          break;
        }
        case "combo": { // close-ups, alternating direction every cut
          const per = L / 4, idx = Math.min(3, Math.floor(lt / per)), cl = lt - idx * per, w = who(idx), dir = idx % 2 ? -1 : 1;
          const cols = [[B.anime[0], B.anime[1]], ["#0a0a14", "#3a5aa0"], [B.anime[1], B.anime[0]], ["#140808", "#a03a3a"]][idx];
          const sh = shake(9, per * 0.4, 0.3);
          c.save(); c.translate(W / 2 + sh.x, H / 2 + sh.y); c.rotate(dir * -0.08); c.translate(-W / 2, -H / 2);
          const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]); c.fillStyle = g; c.fillRect(-100, -100, W + 200, H + 200);
          focusLines(c, W / 2 + dir * W * 0.1, H * 0.5, 0.7, { inner: 160, seed: 11 + idx, spin: te * 0.1 });
          drawBoss(c, kind, W / 2 + dir * (W / 2 + 40), H + 330, bs * 2.4, te, { hurt: bell(cl, per * 0.35, per * 0.8), crack: 0.2 + idx * 0.08, glitch: kind === "you" ? 0.6 : 0 });
          const x = W / 2 - dir * lerp(W / 2 + 120, W * 0.1, easeOut3(seg(cl, 0, per * 0.4))), foot = H * 0.8 - (idx % 2 ? 50 : 0);
          for (let k = 3; k >= 1; k--) cube(c, w, x - dir * k * 50, foot, 170, { alpha: 0.12 * (4 - k) * (1 - seg(cl, per * 0.4, per * 0.6)) });
          cube(c, w, x, foot, 170, { fx: dir, tilt: dir * 0.12, eyes: "narrow" });
          const from = dir > 0 ? -1.5 : Math.PI + 1.5, to = dir > 0 ? 0.9 : Math.PI - 0.9;
          slashArc(c, x + dir * 48, foot - 85, 300, from, to, seg(cl, per * 0.3, per * 0.85), "#ffffff", 2.2);
          sword(c, x + dir * 48, foot - 85, lerp(from, to, easeIn(seg(cl, per * 0.2, per * 0.45))), 170);
          burst(c, W / 2 + dir * W * 0.2, foot - 100, cl, per * 0.4, { n: 34, speed: 520, size: 9, seed: 60 + idx });
          c.restore();
          plate(c, w.name, dir > 0 ? 120 : W - 120, 104, "#ffffff", 14, seg(cl, 0.03, 0.12));
          break;
        }
        case "panels": { // three panels: from the left, from above, from the right
          c.fillStyle = "#050507"; c.fillRect(0, 0, W, H);
          const quads = [[[0, 0], [W * 0.4, 0], [W * 0.3, H], [0, H]], [[W * 0.4, 0], [W * 0.72, 0], [W * 0.62, H], [W * 0.3, H]], [[W * 0.72, 0], [W, 0], [W, H], [W * 0.62, H]]];
          const pal = [["#3a0a0a", "#e0563a"], ["#0a1a3a", "#3a8ae0"], ["#0a3a1a", "#3ae07a"]], fadeAll = 1 - seg(lt, L - 0.25, L);
          quads.forEach((q, i) => {
            const w = i === 1 ? fin : n === 1 ? fin : n >= 7 ? mates[i === 0 ? 4 : 5] : mates[(i === 0 ? 0 : 1) % mates.length];
            const k = seg(lt, i * 0.14, i * 0.14 + 0.3) * fadeAll, cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, t0 = i * 0.14 + 0.36;
            panel(c, q, k, () => {
              const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, pal[i][0]); g.addColorStop(1, pal[i][1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
              focusLines(c, cx, H / 2, 0.6, { inner: 110, seed: 30 + i, spin: te * 0.1 });
              if (i === 1) { // from above: blade straight down
                const y = lerp(-60, H * 0.62, easeIn(seg(lt, t0 - 0.2, t0)));
                cube(c, w, cx, y, 150, { fx: 0, fy: 1, eyes: "narrow" }); sword(c, cx, y - 20, Math.PI / 2, 150, { glow: "#ffe08a" });
              } else {
                const dir = i === 0 ? 1 : -1, from = dir > 0 ? -1.6 : Math.PI + 1.6, to = dir > 0 ? 1.0 : Math.PI - 1.0;
                cube(c, w, cx - dir * 30, H / 2 + 90, 170, { fx: dir, fy: 0.1, eyes: "narrow", tilt: dir * 0.1 });
                slashArc(c, cx + dir * 28, H / 2 + 5, 260, from, to, seg(lt, t0 - 0.08, t0 + 0.3), "#ffffff", 1.8);
                sword(c, cx + dir * 28, H / 2 + 5, lerp(from, to, easeIn(seg(lt, t0 - 0.12, t0))), 170);
              }
              burst(c, cx, H / 2, lt, t0, { n: 24, speed: 400, size: 8, seed: 90 + i });
            });
          });
          break;
        }
        case "stagger": { // the boss goes down to a knee; everyone closes in from both sides
          const cam = { x: BX, y: 300, z: 1.05 };
          stage(cam, shake(6, 0, 0.5));
          const kneel = ease(seg(lt, 0, 0.5));
          boss({ sy: 1 - 0.14 * kneel, tilt: 0.06 * kneel, crack: 0.55 + 0.2 * kneel, eyeA: 1 - 0.5 * kneel });
          team3((w, sp, i) => { const x = lerp(sp.x, BX + sp.side * (hw + 40 + sp.j * 52), ease(seg(lt, 0.1, 0.7))); if (i === 0) aura(c, x, sp.foot, sp.s, te, "255,214,90", seg(lt, 0.2, 0.7)); ready(w, { ...sp, x }, { cube: { eyes: i === 0 ? "narrow" : "open", eyeGlow: i === 0 ? seg(lt, 0.4, 0.8) : 0 } }); });
          c.restore();
          break;
        }
        // ======================================================== the finishing blow (all three)
        case "leap": {
          const k = seg(lt, 0.3, L), foot = lerp(GROUND, GROUND - 560, easeOut3(k)), x = spots[0].x + (BX - spots[0].x) * 0.5 * easeOut(k);
          const cam = { x: BX - 60, y: Math.min(GROUND - 130, foot - 70), z: 1.2 };
          stage(cam);
          boss({ sy: 0.86, crack: 0.75, eyeA: 0.6 });
          glowAt(c, x + 40, GROUND - 420, 520, C, 0.55); rays(c, x + 40, GROUND - 420, 0.6, { color: C, spin: te * 0.1, len: 700 });
          const sy = lt < 0.3 ? 1 - 0.22 * ease(seg(lt, 0, 0.3)) : 1;
          for (let i = 3; i >= 1; i--) if (k > 0 && k < 0.8) cube(c, fin, x - i * 6, foot + i * 60, 80, { alpha: 0.07 * (4 - i) * (1 - k), tint: "#000", tintA: 0.6 });
          cube(c, fin, x, foot, 80, { fx: 0.4, fy: -0.6, sy, tint: "#000", tintA: 0.55 * clamp(k * 2), eyes: "narrow", eyeGlow: 1 });
          sword(c, x + 22, foot - 40, lt < 0.3 ? 0.9 : -Math.PI / 2 + 0.2, 80, { glow: "#ffe08a" });
          c.restore();
          break;
        }
        case "apex": {
          const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, B.anime[1]); g.addColorStop(1, B.anime[0]); c.fillStyle = g; c.fillRect(0, 0, W, H);
          focusLines(c, W / 2, H * 0.42, 0.65, { inner: 220, seed: 5, spin: te * 0.08 });
          const s2 = 300, foot = H * 0.72, flip = ease(seg(lt, 0.15, 0.45)), ang = lerp(-Math.PI / 2, Math.PI / 2, flip);
          if (flip > 0.5) sword(c, W / 2, foot - s2 * 0.18, ang, s2, { glow: "#ffe08a" });
          cube(c, fin, W / 2, foot, s2, { fx: 0, fy: flip > 0.5 ? 0.9 : -0.4, eyes: "narrow", eyeGlow: 1, tilt: Math.sin(lt * 3) * 0.05 });
          if (flip <= 0.5) sword(c, W / 2 + s2 * 0.3, foot - s2 * 0.5, ang, s2, { glow: "#ffe08a" });
          if (flip > 0.5) glint(c, W / 2, foot - s2 * 0.18 + s2 * 0.5 + s2 * 0.9 * seg(lt, 0.45, 0.65), s2 * 0.35, seg(lt, 0.45, 0.7));
          break;
        }
        case "dive": {
          speedBg(c, te, B.anime[0], B.anime[1], -1, true);
          const k = easeIn(clamp(lt / L)), top = lerp(H + 40, H - 120, k);
          c.fillStyle = B.body[0]; c.fillRect(W / 2 - 520, top, 1040, 400); c.strokeStyle = `rgba(${C},.9)`; c.lineWidth = 5; c.strokeRect(W / 2 - 520, top, 1040, 400);
          const s2 = lerp(140, 300, k), foot = lerp(H * 0.45, H * 0.62, k);
          sword(c, W / 2, foot - s2 * 0.18, Math.PI / 2, s2, { glow: "#ffe08a" });
          cube(c, fin, W / 2, foot, s2, { fx: 0, fy: 0.95, eyes: "narrow", eyeGlow: 1 });
          break;
        }
        case "impact": {
          impactFrame(c, () => {
            c.save(); c.fillStyle = "#3a0806"; c.fillRect(W / 2 - 230, H * 0.55, 460, 400); c.strokeStyle = "#ffffff"; c.lineWidth = 6; c.strokeRect(W / 2 - 230, H * 0.55, 460, 400);
            c.fillStyle = "#ffffff"; c.fillRect(W / 2 - 110, H * 0.55 + 90, 70, 26); c.fillRect(W / 2 + 40, H * 0.55 + 90, 70, 26);
            c.fillRect(W / 2 - 70, H * 0.55 - 150, 140, 140); c.fillRect(W / 2 - 6, H * 0.55 - 20, 12, 150);
            c.restore();
          }, C);
          break;
        }
        case "after": { // the blade is in: only the hilt shows above the boss
          const sh = shake(16, 0, 0.9);
          const cam = { x: BX, y: lerp(GROUND - bs - 10, 290, ease(seg(lt, 0, L))), z: lerp(1.5, 1.05, ease(seg(lt, 0, L))) };
          stage(cam, sh);
          rays(c, BX, GROUND - bs * 0.6, 0.5 + 0.7 * seg(lt, 0, L), { color: C, spin: te * 0.2, len: 700 });
          const top = GROUND - bs * 0.86;
          sword(c, BX + 30, top - 62, 1.15, 74, { glow: "#ffe08a" });
          boss({ crack: 0.7 + 0.3 * seg(lt, 0, L), hurt: 1 - seg(lt, 0, 0.6), sy: 0.86, eyeA: 0.3, glitch: kind === "you" ? 1 : 0 });
          glowAt(c, BX + 44, top + 2, 40, C, 0.5);
          cube(c, fin, BX, top + 8, 74, { fx: 0, fy: 0.8, eyes: "narrow", eyeGlow: 1 });
          for (const t0 of [0, 0.45, 0.9]) ring(c, BX, top, lt, t0, { r: 560, color: C, width: 16, squash: 0.45, life: 0.9 });
          burst(c, BX, top, lt, 0, { n: 70, speed: 560, life: 1.3, size: 9, color: (r) => r > 0.4 ? `rgb(${C})` : "#fff8e0", gravity: 240, seed: 9 });
          team3((w, sp, i) => { if (i) cube(c, w, BX + sp.side * (hw + 60 + sp.j * 52), sp.foot, sp.s, { fx: -sp.side, fy: -0.3 }); });
          c.restore();
          break;
        }
        case "back": { // from behind the finisher: the boss comes apart
          const cam = { x: BX, y: 290, z: 1.0 };
          stage(cam, shake(8, 0.2, 0.7), seg(lt, 0, L) * 0.4);
          shatter(c, kind, BX, GROUND, bs, lt, 0.15);
          if (lt < 0.15) boss({ crack: 1, sy: 0.86, eyeA: 0.2 });
          glowAt(c, BX, GROUND - bs * 0.5, 500, C, 0.6 * bell(lt, 0.1, 1.3));
          team3((w, sp, i) => { if (i) cube(c, w, BX + sp.side * (hw + 60 + sp.j * 52), sp.foot, sp.s, { fx: -sp.side * 0.3, fy: -0.3, tint: "#000", tintA: 0.4 }); });
          c.restore();
          const s2 = 360, x = 260, foot = H + 120;
          glowAt(c, x, foot - s2 * 0.6, s2, C, 0.3);
          sword(c, x + s2 * 0.46, foot - s2 * 0.42, 1.25, s2 * 0.8, { glow: "#ffe08a" });
          cube(c, fin, x, foot, s2, { eyes: "none" });
          c.save(); c.globalCompositeOperation = "lighter"; c.strokeStyle = `rgba(${C},.6)`; c.lineWidth = 5; c.strokeRect(x - s2 / 2, foot - s2, s2, s2); c.restore();
          break;
        }
        case "victory": {
          const cam = { x: BX, y: 300, z: lerp(1.0, 1.08, seg(lt, 0, 3)) };
          stage(cam);
          rays(c, BX, GROUND - 120, 0.5, { color: "255,226,140", spin: te * 0.15, len: 620, n: 16 });
          for (let i = Math.min(n, 10) - 1; i >= 1; i--) { const x = BX + (i % 2 ? -1 : 1) * (110 + Math.floor((i - 1) / 2) * 72), hop = Math.abs(Math.sin(te * 6 + i)) * 16; shadow(c, x, GROUND, 60, hop); cube(c, team[i], x, GROUND - hop, 60, { fx: (BX - x) / 100, fy: -0.3 }); sword(c, x + 17, GROUND - hop - 30, -1.1 + Math.sin(te * 5 + i) * 0.3, 60); }
          glowAt(c, BX, GROUND - 40, 170, "255,220,120", 0.35);
          shadow(c, BX, GROUND, 80); aura(c, BX, GROUND, 80, te, C, 0.9); cube(c, fin, BX, GROUND, 80, { fx: 0, fy: -0.2, eyes: "narrow", eyeGlow: 1 }); sword(c, BX + 22, GROUND - 40, -1.3, 80, { glow: "#ffe08a" });
          plate(c, fin.name, BX, GROUND - 100, "#ffd04a", 14, seg(lt, 0.3, 0.6));
          c.restore();
          title(c, kind === "you" ? '"YOU" DEFEATED' : `${B.name} DEFEATED`, W / 2, 112, kind === "worldbreaker" ? 50 : 60, seg(lt, 0.2, 0.6), kind === "you" ? { top: "#ffffff", bottom: "#39d98a", glow: "rgba(57,217,138,.9)" } : kind === "warden" ? { top: "#f3dcff", bottom: "#b46cff", glow: "rgba(190,110,255,.9)" } : {});
          const rest = team.slice(1).map((p) => p.name); if (more) rest.push(`and ${more} more`);
          const top = rest.length ? rollCall(c, "with ", rest, W / 2, H - 70, 880, seg(lt, 1.0, 1.4)) : H - 76;
          subtitle(c, `Final blow: ${fin.name}`, W / 2, top - (rest.length ? 30 : 32), 24, seg(lt, 0.6, 1.0), "#ffd04a");
          if (n === 1 && !more) subtitle(c, "Solo", W / 2, H - 76, 17, seg(lt, 1.0, 1.4));
          break;
        }
        // ======================================================== Elder Worldbreaker
        case "drop": { // it falls out of the sky and lands in the middle of the arena
          const land = 0.75, k = seg(lt, 0.0, land), foot = lt < land ? lerp(GROUND - 640, GROUND, easeIn(k)) : GROUND;
          const sh = shake(22, land, 0.9), cam = { x: BX, y: lerp(60, 300, ease(seg(lt, 0, land))), z: lerp(0.85, 1.0, ease(seg(lt, 0, land))) };
          stage(cam, sh);
          if (lt < land) { const gs = lerp(0.2, 1, k); c.fillStyle = `rgba(0,0,0,${0.2 + 0.3 * k})`; c.beginPath(); c.ellipse(BX, GROUND, bs * 0.7 * gs, bs * 0.12 * gs, 0, 0, TAU); c.fill(); }
          boss({ foot, sy: lt >= land ? 1 - 0.12 * bell(lt, land, land + 0.35) : 1.08, eyeA: seg(lt, land + 0.2, land + 0.6), crack: 0.08 });
          if (lt < land) for (let i = 0; i < 5; i++) { c.strokeStyle = "rgba(255,220,160,.35)"; c.lineWidth = 3; const x = BX - hw + i * hw / 2; c.beginPath(); c.moveTo(x, foot - bs - 40); c.lineTo(x, foot - bs - 220); c.stroke(); }
          ring(c, BX, GROUND, lt, land, { r: 760, width: 22 }); ring(c, BX, GROUND, lt, land + 0.15, { r: 520, width: 10 });
          burst(c, BX, GROUND, lt, land, { n: 60, speed: 520, gravity: 700, color: "#a08f76", glow: false, size: 12, seed: 14, dir: -Math.PI / 2, spread: 2.4 });
          if (lt >= land) { c.strokeStyle = "rgba(255,190,90,.8)"; c.lineWidth = 4; const R = rng(9); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI + R() * 0.3, len = 400 * ease(seg(lt, land, land + 0.4)); c.beginPath(); c.moveTo(BX, GROUND + 4); c.lineTo(BX + Math.cos(a) * len * (i % 2 ? 1 : -1), GROUND + 4 + Math.abs(Math.sin(a)) * 40); c.stroke(); } }
          c.restore();
          nameCard(c, B.title, others ? `vs ${fin.name} and ${others} more` : `vs ${fin.name}`, seg(lt, land + 0.3, L + 0.2), `rgb(${C})`);
          break;
        }
        case "orbit": { // 2.5D: the camera circles the boss while they close in; it slams the floor, the shockwave runs out
          // along the ground and they jump it, then the first two cut in
          const th = lerp(-0.7, 1.9, ease(lt / L)), cs = Math.cos(th), sn = Math.sin(th), DIST = 760, FOC = 700, HZ = 205, CAMH = 160;
          const proj = (x, z) => { const xr = x * cs - z * sn, zr = x * sn + z * cs + DIST; const k = FOC / Math.max(80, zr); return { x: W / 2 + xr * k, y: HZ + CAMH * k, k, zr }; };
          const sky = { worldbreaker: ["#1a0b05", "#6a3412"], warden: ["#07040e", "#2a1640"], you: ["#010604", "#082a1c"] }[kind];
          const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
          // far ring of pillars round the arena, so you can feel the camera turning
          const pil = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, P = proj(Math.cos(a) * 900, Math.sin(a) * 900); if (P.zr > 120) pil.push(P); }
          for (const P of pil.sort((a, b) => b.zr - a.zr)) { c.fillStyle = `rgba(0,0,0,${0.25 + 0.3 * Math.min(1, P.k)})`; c.fillRect(P.x - 26 * P.k, P.y - 420 * P.k, 52 * P.k, 420 * P.k); }
          // the floor: rings and spokes in perspective
          c.strokeStyle = `rgba(${C},.22)`; c.lineWidth = 2;
          for (const rr of [120, 240, 360, 480]) { c.beginPath(); let on = false; for (let i = 0; i <= 64; i++) { const a = (i / 64) * TAU, P = proj(Math.cos(a) * rr, Math.sin(a) * rr); if (P.zr < 120) { on = false; continue; } if (on) c.lineTo(P.x, P.y); else { c.moveTo(P.x, P.y); on = true; } } c.stroke(); }
          for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, A = proj(Math.cos(a) * 60, Math.sin(a) * 60), Bp = proj(Math.cos(a) * 520, Math.sin(a) * 520); if (A.zr > 120 && Bp.zr > 120) { c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(Bp.x, Bp.y); c.stroke(); } }
          const slam = L * 0.5, wave = seg(lt, slam, slam + 0.55), BP = proj(0, 0), crouch = bell(lt, slam - 0.3, slam + 0.15);
          if (wave > 0 && wave < 1) { const rr = 40 + 520 * easeOut(wave); c.strokeStyle = `rgba(${C},${0.9 * (1 - wave)})`; c.lineWidth = 10; c.beginPath(); let on = false; for (let i = 0; i <= 72; i++) { const a = (i / 72) * TAU, P = proj(Math.cos(a) * rr, Math.sin(a) * rr); if (P.zr < 120) { on = false; continue; } if (on) c.lineTo(P.x, P.y); else { c.moveTo(P.x, P.y); on = true; } } c.stroke(); }
          const items = [{ y: BP.zr, f: () => { c.fillStyle = "rgba(0,0,0,.4)"; c.beginPath(); c.ellipse(BP.x, BP.y, bs * 0.55 * BP.k, bs * 0.12 * BP.k, 0, 0, TAU); c.fill(); drawBoss(c, kind, BP.x, BP.y, bs * 0.8 * BP.k, te, { eyeA: 1, crack: 0.25, sy: 1 - 0.12 * crouch, glitch: kind === "you" ? 0.5 : 0 }); } }];
          team.slice(0, 10).forEach((w, i) => {
            const a = (i / Math.min(10, n)) * TAU + 0.4, r0 = 470, r1 = 250 + (i % 3) * 30, close = easeOut(seg(lt, 0, slam - 0.1)), fin2 = i < 2 ? easeIn(seg(lt, L - 0.5, L - 0.28)) : 0;
            const rr = lerp(r0, r1, close) - (r1 - hw - 40) * fin2, P = proj(Math.cos(a) * rr, Math.sin(a) * rr);
            const tJump = slam + (rr - 40) / 520 * 0.55 * 1.0 - 0.12, jump = seg(lt, tJump, tJump + 0.38), lift = Math.sin(jump * Math.PI) * 90 * P.k;
            const run = lt < slam - 0.1 ? Math.abs(Math.sin(lt * 12 + i)) * 5 * P.k : 0, sz = 58 * P.k, dir = Math.sign(BP.x - P.x) || 1;
            items.push({ y: P.zr, f: () => {
              c.fillStyle = "rgba(0,0,0,.35)"; c.beginPath(); c.ellipse(P.x, P.y, sz * 0.45 * (1 - 0.4 * Math.sin(jump * Math.PI)), sz * 0.12, 0, 0, TAU); c.fill();
              cube(c, w, P.x, P.y - lift - run, sz, { fx: dir * 0.8, fy: jump > 0 && jump < 1 ? -0.3 : 0.05, eyes: "narrow" });
              sword(c, P.x - dir * sz * 0.28, P.y - lift - run - sz * 0.5, fin2 > 0 ? lerp(dir > 0 ? -1.2 : Math.PI + 1.2, dir > 0 ? 1.0 : Math.PI - 1.0, fin2) : dir > 0 ? 0.5 : Math.PI - 0.5, sz, { glow: i === 0 ? "#ffe08a" : null });
            } });
          });
          byDepth(items.map((o) => ({ y: -o.y, f: o.f })));
          if (lt > L - 0.3) { burst(c, BP.x, BP.y - bs * 0.4 * BP.k, lt, L - 0.3, { n: 40, speed: 420, size: 7, color: `rgb(${C})`, seed: 61 }); }
          speedLines(c, 0.25 + 0.3 * bell(lt, 0, L), th > 0.6 ? -1 : 1, 17);
          moveCard(c, { worldbreaker: "QUAKE", warden: "PULSE", you: "BROADCAST" }[kind], lt, L, C);
          break;
        }
        case "topSlam": { // 2.5D, from above at an angle: a circle under every fighter, it jumps, they get out, it lands on nothing
          const cx = W / 2, cy = H / 2 + 50, r = 300, hit = 1.45;
          tiltStage(c, kind, te, cx, cy, r, lt);
          const pts = team.slice(0, 10).map((w, i) => { const a = (i % 2 ? 0 : Math.PI) + (Math.floor(i / 2) - 2) * 0.48, d = r * 0.56; return { w, i, a, x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d }; });
          const tele = seg(lt, 0.5, 1.3), dodge = seg(lt, 0.92, 1.25);
          for (const p of pts) { const P = tiltPt(cx, cy, r, p.x, p.y); telegraph(c, P.x, P.y, 52 * P.k, tele, "255,90,40", TILT); if (lt >= hit) { ring(c, P.x, P.y, lt, hit, { r: 80, color: "255,180,80", width: 8, squash: TILT }); burst(c, P.x, P.y - 8, lt, hit, { n: 16, speed: 240, size: 7, color: "#b08a4c", glow: false, seed: Math.round(p.x) }); } }
          const up = bell(lt, 0.35, hit), items = [];
          items.push({ y: cy, f: () => { c.fillStyle = "rgba(0,0,0,.4)"; c.beginPath(); c.ellipse(cx, cy, 80 * (1 - 0.45 * up), 26 * (1 - 0.45 * up), 0, 0, TAU); c.fill(); drawBoss(c, kind, cx, cy - 300 * up, 150 * (1 + 0.3 * up), te, { eyeA: 1, crack: 0.2, sy: lt >= hit ? 1 - 0.15 * bell(lt, hit, hit + 0.3) : 1 }); } });
          for (const p of pts) {
            const out = ease(dodge), nx = p.x + Math.cos(p.a) * 110 * out, ny = p.y + Math.sin(p.a) * 110 * out, P = tiltPt(cx, cy, r, nx, ny), P0 = tiltPt(cx, cy, r, p.x, p.y), lift = Math.sin(dodge * Math.PI) * 36, sz = 60 * P.k;
            items.push({ y: P.y, f: () => { ghosts(c, p.w, P0.x, P0.y, P.x, P.y, dodge, sz, { fx: -Math.cos(p.a) }); shadow(c, P.x, P.y, sz, lift); cube(c, p.w, P.x, P.y - lift, sz, { fx: -Math.cos(p.a), fy: 0.05, eyes: lt > 0.9 ? "narrow" : "open" }); } });
          }
          byDepth(items);
          if (lt >= hit) { ring(c, cx, cy, lt, hit, { r: 200, color: C, width: 14, squash: TILT }); burst(c, cx, cy, lt, hit, { n: 40, speed: 380, size: 9, color: "#a08f76", glow: false, seed: 13, dir: -Math.PI / 2, spread: 2.2 }); }
          moveCard(c, "WORLDBREAKER", lt, L, C);
          break;
        }
        case "eruption": { // low to the ground: rock pillars punch up one after another; they stand in the gaps and hop each one
          const cam = { x: BX, y: GROUND - 60, z: 1.25 };
          stage(cam, shake(10, 0.26, L));
          const cols = [-380, -230, -80, 80, 230, 380], gaps = [-305, -155, 155, 305, -455, 455], rise = (i) => 0.26 + i * 0.1;
          for (let i = 0; i < 6; i++) telegraph(c, BX + cols[i], GROUND, 40, seg(lt, 0, rise(i)), "255,120,40", 0.3);
          const pillar = (dx, i) => {
            const t0 = rise(i), h = 260 * easeOut3(seg(lt, t0, t0 + 0.18)) * (1 - 0.3 * seg(lt, t0 + 0.6, L));
            if (h <= 0) return;
            const x = BX + dx; glowAt(c, x, GROUND - h * 0.5, 120, C, 0.4);
            c.fillStyle = "#6b4c26"; c.beginPath(); c.moveTo(x - 34, GROUND + 10); c.lineTo(x - 18, GROUND - h); c.lineTo(x + 8, GROUND - h - 30); c.lineTo(x + 30, GROUND + 10); c.fill();
            c.strokeStyle = `rgba(${C},.9)`; c.lineWidth = 3; c.stroke();
            burst(c, x, GROUND, lt, t0, { n: 14, speed: 300, gravity: 800, color: "#a08f76", glow: false, size: 8, seed: 40 + i, dir: -Math.PI / 2, spread: 1.2 });
          };
          cols.forEach(pillar);
          team3((w, sp, i) => {
            if (i > 5) return;
            const gx = BX + gaps[i], dash = ease(seg(lt, 0.02, 0.24)), x = lerp(sp.x, gx, dash);
            // hop when the pillar next to you comes up
            const near = cols.reduce((b, dx, k) => (Math.abs(BX + dx - gx) < Math.abs(BX + cols[b] - gx) ? k : b), 0), hop = seg(lt, rise(near) - 0.06, rise(near) + 0.32), lift = Math.sin(hop * Math.PI) * 120;
            ghosts(c, w, sp.x, GROUND, x, GROUND, dash, sp.s, { fx: -sp.side });
            shadow(c, x, GROUND, sp.s, lift); cube(c, w, x, GROUND - lift, sp.s, { fx: Math.sign(BX - x) || 1, fy: hop > 0 && hop < 1 ? -0.3 : 0.05, eyes: "narrow" });
          });
          c.restore();
          moveCard(c, "ERUPTION", lt, L, C);
          break;
        }
        case "cross": { // second phase: five points in a cross; they blow one after another (silhouettes)
          const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#1a0802"); g.addColorStop(1, "#ff8a2a"); c.fillStyle = g; c.fillRect(0, 0, W, H);
          const pts = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b], i) => ({ x: W / 2 + a * 250, y: H * 0.74 + b * 46, t0: 0.5 + i * 0.18 }));
          pts.forEach((p) => { telegraph(c, p.x, p.y, 80, seg(lt, 0.1, p.t0), "255,240,200", 0.3); const k = seg(lt, p.t0, p.t0 + 0.5); if (k > 0 && k < 1) { c.save(); c.globalCompositeOperation = "lighter"; const cg = c.createLinearGradient(0, p.y, 0, p.y - 500); cg.addColorStop(0, `rgba(255,230,160,${0.9 * (1 - k)})`); cg.addColorStop(1, "rgba(255,120,40,0)"); c.fillStyle = cg; c.fillRect(p.x - 60 * (1 - k * 0.5), p.y - 500, 120 * (1 - k * 0.5), 500); c.restore(); } });
          drawBoss(c, kind, W / 2, H * 0.74 - 30, 300, te, { tint: "#000", eyeA: 1, crack: 0.6, sy: 1 + 0.05 * bell(lt, 0, 0.5) });
          c.fillStyle = "rgba(20,8,4,.75)"; c.fillRect(W / 2 - 150, H * 0.74 - 330, 300, 300);
          team.slice(0, 8).forEach((w, i) => { const side = i % 2 ? 1 : -1, j = Math.floor(i / 2), k = seg(lt, 0.4 + j * 0.15, 1.3 + j * 0.15), x = W / 2 + side * (200 + j * 90 + 140 * ease(k)), y = H * 0.8 - Math.sin(k * Math.PI) * 220; cube(c, w, x, y, 70, { fx: -side, tint: "#000", tintA: 1, eyes: "none" }); sword(c, x - side * 20, y - 35, side < 0 ? -0.6 : Math.PI + 0.6, 70, { blade: "#000", edge: "#000" }); });
          const v = c.createRadialGradient(W / 2, H * 0.7, 100, W / 2, H * 0.7, W * 0.8); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.55)"); c.fillStyle = v; c.fillRect(0, 0, W, H);
          break;
        }
        // ======================================================== Cavern Warden
        case "rise": { // up out of the floor, crystals lighting up around it
          const k = ease(seg(lt, 0.25, 1.35)), cam = { x: BX, y: lerp(330, 290, k), z: 1.15 };
          stage(cam, shake(5, 0.2, 1.2));
          for (let i = 0; i < 9; i++) { const x = BX - 420 + i * 105, h = 30 + (i * 37) % 60, a = seg(lt, 0.1 + Math.abs(i - 4) * 0.08, 0.5 + Math.abs(i - 4) * 0.08); glowAt(c, x, GROUND - h / 2, 90, C, 0.5 * a); c.fillStyle = `rgba(210,140,255,${0.5 + 0.4 * a})`; c.beginPath(); c.moveTo(x - 12, GROUND); c.lineTo(x, GROUND - h); c.lineTo(x + 12, GROUND); c.fill(); }
          c.save(); c.beginPath(); c.rect(-2000, -2000, 5000, GROUND + 2000); c.clip();
          boss({ foot: GROUND + bs * (1 - k), eyeA: seg(lt, 1.1, 1.5), crack: 0.12 });
          c.restore();
          burst(c, BX, GROUND, lt, 0.3, { n: 40, speed: 320, gravity: 600, color: "#7a4ab8", glow: false, size: 10, seed: 22, dir: -Math.PI / 2, spread: 2 });
          for (const side of [-1, 1]) { const a = 0.25 + 0.2 * Math.sin(lt * 3 + side); cube(c, { name: "", hue: 286 }, BX + side * (hw + 120), GROUND, 70, { fx: -side, alpha: a * seg(lt, 0.9, 1.4), tint: "#b46cff", tintA: 0.6 }); }
          c.restore();
          nameCard(c, B.title, others ? `vs ${fin.name} and ${others} more` : `vs ${fin.name}`, seg(lt, 1.1, L + 0.2), `rgb(${C})`);
          break;
        }
        case "dark": { // pitch black: only the fighters' own light, closing in from both sides, and its eyes
          c.fillStyle = "#020104"; c.fillRect(0, 0, W, H);
          const cam = { x: BX, y: 300, z: 1.0 };
          c.save(); applyCam(c, cam, sh0);
          glowAt(c, BX - 50, GROUND - bs * 0.58, 60, "255,122,224", 0.8); glowAt(c, BX + 50, GROUND - bs * 0.58, 60, "255,122,224", 0.8);
          c.fillStyle = "#ff7ae0"; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(BX + d * 70, GROUND - bs * 0.62); c.lineTo(BX + d * 26, GROUND - bs * 0.55); c.lineTo(BX + d * 70, GROUND - bs * 0.5); c.fill(); }
          team3((w, sp, i) => { const x = lerp(BX + sp.side * 560, sp.x, ease(seg(lt, 0.1 + sp.j * 0.1, 1.1 + sp.j * 0.1))); glowAt(c, x, sp.foot - sp.s * 0.5, sp.s * 1.6, "200,160,255", 0.35); ready(w, { ...sp, x }, {}); plate(c, w.name, x, sp.foot - sp.s - 10, i === 0 ? "#ffd04a" : "#ffffff", 10, seg(lt, 0.9, 1.2)); });
          c.restore();
          const v = c.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.8); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.7)"); c.fillStyle = v; c.fillRect(0, 0, W, H);
          break;
        }
        case "stalactites": { // look up at the ceiling shaking, tilt down; they roll clear before the spikes come down on their spots
          const tilt = ease(seg(lt, 0.55, 0.9)), cam = { x: BX, y: lerp(-80, 300, tilt), z: 1.0 };
          stage(cam, shake(6, 0, 0.9));
          c.fillStyle = "#130a20"; c.fillRect(-800, -700, 2600, 560);
          const drops = spots.slice(0, 10).map((sp) => sp.x).concat([BX - 200, BX + 200, BX]);
          drops.forEach((x, i) => {
            const t0 = 0.95 + (i % 4) * 0.08, fall = seg(lt, t0, t0 + 0.28), wob = lt < t0 ? Math.sin(lt * 40 + i) * 2 * seg(lt, 0, 0.5) : 0;
            const y = lerp(-150, GROUND - 40, easeIn(fall));
            if (fall < 1) { c.fillStyle = "#8a5ac8"; c.strokeStyle = "#e6c8ff"; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 22 + wob, y - 70); c.lineTo(x + 22 + wob, y - 70); c.lineTo(x + wob, y + 40); c.closePath(); c.fill(); c.stroke(); }
            else { c.fillStyle = "#5a3a88"; c.beginPath(); c.moveTo(x - 20, GROUND); c.lineTo(x + 4, GROUND - 46); c.lineTo(x + 20, GROUND); c.fill(); }
            telegraph(c, x, GROUND, 46, seg(lt, 0.75, t0 + 0.28), "230,120,255", 0.3);
            burst(c, x, GROUND - 10, lt, t0 + 0.28, { n: 16, speed: 280, size: 7, color: "#c89aff", seed: 50 + i });
          });
          boss({ eyeA: 1, crack: 0.25 });
          team3((w, sp, i) => {
            const tx = safeX(sp.x, drops, 62, sp.side), roll = seg(lt, 0.8 + (i % 3) * 0.04, 1.12 + (i % 3) * 0.04), x = lerp(sp.x, tx, ease(roll));
            ghosts(c, w, sp.x, sp.foot, x, sp.foot, roll, sp.s, { fx: -sp.side });
            c.save(); c.translate(x, sp.foot - sp.s / 2); c.rotate(roll > 0 && roll < 1 ? Math.sign(tx - sp.x) * roll * TAU : 0); c.translate(-x, -(sp.foot - sp.s / 2)); ready(w, { ...sp, x }, {}); c.restore();
          });
          c.restore();
          moveCard(c, "STALACTITE", lt, L, C);
          break;
        }
        case "beams": { // 2.5D: two beams sweep the floor; they keep running in the gaps between them
          const cx = W / 2, cy = H / 2 + 50, r = 300, a0 = lt * 1.6, on = seg(lt, 0.15, 0.5);
          tiltStage(c, kind, te, cx, cy, r, lt);
          c.save(); c.translate(cx, cy); c.scale(1, TILT); c.globalCompositeOperation = "lighter";
          for (const a of [a0, a0 + Math.PI / 2]) { c.save(); c.rotate(a); const g = c.createLinearGradient(0, -26, 0, 26); g.addColorStop(0, "rgba(200,110,255,0)"); g.addColorStop(0.5, `rgba(245,220,255,${0.9 * on})`); g.addColorStop(1, "rgba(200,110,255,0)"); c.fillStyle = g; c.fillRect(-r, -26, 2 * r, 52); c.restore(); }
          c.restore();
          const items = [{ y: cy, f: () => drawBoss(c, kind, cx, cy + 10, 130, te, { eyeA: 1, crack: 0.3 }) }];
          team.slice(0, 10).forEach((w, i) => {
            const q = i % 4, slot = Math.floor(i / 4), ang = a0 + q * Math.PI / 2 + Math.PI / 4 + Math.sin(lt * 5 + i) * 0.12, d = r * (0.42 + 0.2 * slot);
            const P = tiltPt(cx, cy, r, cx + Math.cos(ang) * d, cy + Math.sin(ang) * d), sz = 54 * P.k, bob = Math.abs(Math.sin(lt * 14 + i)) * 6;
            items.push({ y: P.y, f: () => { shadow(c, P.x, P.y, sz); cube(c, w, P.x, P.y - bob, sz, { fx: -Math.sin(ang), fy: 0.05 }); for (let k = 1; k <= 2; k++) { const a2 = ang - k * 0.09, D = tiltPt(cx, cy, r, cx + Math.cos(a2) * d, cy + Math.sin(a2) * d); c.fillStyle = `rgba(200,180,230,${0.25 / k})`; c.beginPath(); c.arc(D.x, D.y - 4, 7 * k, 0, TAU); c.fill(); } } });
          });
          byDepth(items);
          moveCard(c, "BEAMS", lt, L, C);
          break;
        }
        case "echoes": { // purple copies climb out of the floor; it's a fight on both sides at once (camera slides along)
          const cam = { x: lerp(BX - 220, BX + 220, ease(lt / L)), y: 300, z: 1.25 };
          stage(cam);
          boss({ eyeA: 1, crack: 0.3 });
          team3((w, sp, i) => {
            const ex = sp.x - sp.side * 70, rise = ease(seg(lt, 0.05 + i * 0.05, 0.45 + i * 0.05)), hit = 0.7 + (i % 3) * 0.15, gone = seg(lt, hit + 0.05, hit + 0.45);
            if (gone < 1) cube(c, { name: "", hue: 286 }, ex, sp.foot + 60 * (1 - rise), sp.s, { fx: sp.side, alpha: (1 - gone) * 0.85, tint: "#b46cff", tintA: 0.55, eyes: "narrow" });
            burst(c, ex, sp.foot - sp.s * 0.5, lt, hit + 0.05, { n: 14, speed: 240, size: 6, color: "#d8a8ff", seed: 70 + i });
            shadow(c, sp.x, sp.foot, sp.s); swingAt(c, w, sp.x, sp.foot, sp.s, sp.side, seg(lt, hit - 0.1, hit + 0.25));
          });
          c.restore();
          moveCard(c, "SUMMON", lt, L, C);
          break;
        }
        case "caveIn": { // the roof comes down everywhere except three pockets; they dive into them
          const cam = { x: BX, y: 300, z: 0.95 };
          stage(cam, shake(10, 0.3, L));
          const pockets = [BX - 330, BX - 20, BX + 300];
          pockets.forEach((x) => { glowAt(c, x, GROUND, 110, "150,230,255", 0.6 * seg(lt, 0.15, 0.5)); telegraph(c, x, GROUND, 70, 1, "150,230,255", 0.3); });
          const R = rng(77);
          for (let i = 0; i < 60; i++) { const x = BX - 520 + R() * 1040, t0 = 0.95 + R() * 1.0, k = seg(lt, t0, t0 + 0.35), sz = 18 + R() * 36; if (pockets.some((p) => Math.abs(p - x) < 70) || k <= 0) continue; const y = lerp(-120, GROUND - sz / 2, easeIn(k)); c.save(); c.translate(x, y); c.rotate(R() * 3); c.fillStyle = k >= 1 ? "#6a5a80" : "#a68ad0"; c.fillRect(-sz / 2, -sz / 2, sz, sz); c.strokeStyle = "rgba(20,10,30,.8)"; c.lineWidth = 2; c.strokeRect(-sz / 2, -sz / 2, sz, sz); c.restore(); if (k >= 1) burst(c, x, GROUND, lt, t0 + 0.35, { n: 5, speed: 150, size: 5, color: "#8a7aa0", glow: false, seed: i }); }
          boss({ eyeA: 1, crack: 0.4 });
          team3((w, sp, i) => { const p = pockets[i % 3], k = ease(seg(lt, 0.15 + (i % 4) * 0.05, 0.7 + (i % 4) * 0.05)), x = lerp(sp.x, p + ((i / 3) | 0) * 18 - 20, k), lift = Math.sin(k * Math.PI) * 90; shadow(c, x, GROUND, 52, lift); ghosts(c, w, sp.x, GROUND, x, GROUND - lift, k, 52, {}); cube(c, w, x, GROUND - lift, 52, { fx: Math.sign(p - sp.x) || 1, fy: k >= 1 ? -0.5 : 0, eyes: k >= 1 ? "narrow" : "open" }); });
          const dust = seg(lt, 1.2, L); if (dust > 0) { c.fillStyle = `rgba(120,100,140,${0.45 * dust})`; c.fillRect(-1000, -800, 3000, 2000); }
          c.restore();
          moveCard(c, "CAVE-IN", lt, L, C);
          break;
        }
        // ======================================================== You
        case "open": { // You opens its eye
          c.fillStyle = "#010604"; c.fillRect(0, 0, W, H);
          drawBoss(c, "you", W / 2, H / 2 + 560, 1100, te, { eyeOpen: ease(seg(lt, 0.4, 2.0)), glitch: 0.6 });
          scanlines(c, 0.18);
          subtitle(c, "I can see you.", W / 2, H - 70, 26, bell(lt, 1.1, 2.9), "#9fffd0");
          break;
        }
        case "assemble": { // it builds itself out of pieces flying in from everywhere
          const cam = { x: BX, y: 300, z: 1.05 };
          stage(cam);
          const R = rng(5), k = ease(seg(lt, 0.1, 1.2));
          for (let i = 0; i < 100; i++) { const gx = (i % 10) / 10, gy = Math.floor(i / 10) / 10, sx = BX - hw + gx * bs, sy = GROUND - bs + gy * bs, ang = R() * TAU, d = 500 + R() * 400; const x = lerp(sx + Math.cos(ang) * d, sx, k), y = lerp(sy + Math.sin(ang) * d, sy, k); c.fillStyle = R() > 0.5 ? "#39d98a" : "#0f3a26"; c.fillRect(x, y, bs / 10 + 0.5, bs / 10 + 0.5); }
          if (k >= 1) boss({ eyeA: 1, glitch: 0.5 * (1 - seg(lt, 1.2, 1.6)) });
          c.restore();
          nameCard(c, B.title, others ? `vs ${fin.name} and ${others} more` : `vs ${fin.name}`, seg(lt, 1.1, L + 0.2), `rgb(${C})`);
          break;
        }
        case "rain": { // green code columns come down; they step into the gaps first
          const cam = { x: BX, y: 300, z: 1.0 };
          stage(cam);
          const xs = spots.filter((sp) => sp.j % 2 === 0).map((sp) => sp.x).concat([BX - 140, BX + 140]);
          c.font = `700 14px monospace`;
          xs.forEach((x, i) => {
            const t0 = 0.5 + (i % 4) * 0.12, k = seg(lt, t0, t0 + 0.35), fade = 1 - seg(lt, t0 + 0.5, t0 + 0.9);
            if (lt > 0.15 && lt < t0 + 0.35) { c.fillStyle = `rgba(57,217,138,${0.12 + 0.1 * Math.sin(lt * 18)})`; c.fillRect(x - 32, GROUND - 6, 64, 12); c.strokeStyle = "rgba(57,217,138,.5)"; c.setLineDash([6, 6]); c.beginPath(); c.moveTo(x, -400); c.lineTo(x, GROUND); c.stroke(); c.setLineDash([]); }
            if (k > 0 && fade > 0) { c.save(); c.globalAlpha = fade; const g = c.createLinearGradient(0, -400, 0, GROUND); g.addColorStop(0, "rgba(57,217,138,0)"); g.addColorStop(1, "rgba(140,255,200,.85)"); c.fillStyle = g; c.fillRect(x - 32, -400, 64, lerp(0, GROUND + 400, easeIn(k))); c.restore(); }
            if (k >= 1 && fade > 0) burst(c, x, GROUND - 10, lt, t0 + 0.35, { n: 12, speed: 240, size: 6, color: "#9fffd0", seed: 80 + i });
          });
          boss({ eyeA: 1 });
          team3((w, sp, i) => { const tx = safeX(sp.x, xs, 64, sp.side, 240), d = ease(seg(lt, 0.32 + (i % 3) * 0.04, 0.55 + (i % 3) * 0.04)), x = lerp(sp.x, tx, d); ghosts(c, w, sp.x, sp.foot, x, sp.foot, d, sp.s, { fx: -sp.side }); ready(w, { ...sp, x }, { lift: Math.sin(d * Math.PI) * 30 }); });
          c.restore();
          moveCard(c, "RAIN", lt, L, C);
          break;
        }
        case "trace": { // from inside its eye: a line locks onto each of them, then fires
          c.fillStyle = "#010604"; c.fillRect(0, 0, W, H);
          c.save(); c.globalAlpha = 0.35; for (let y = 0; y < H; y += 40) { c.fillStyle = "#06261a"; c.fillRect(0, y, W, 1); } c.restore();
          const ex = W / 2, ey = 120;
          const tgts = team.slice(0, 6).map((w, i) => { const side = i % 2 ? 1 : -1, j = Math.floor(i / 2); return { w, side, x: W / 2 + side * (150 + j * 120), foot: H - 40 - j * 30, s: 120 - j * 18 }; });
          tgts.slice().reverse().forEach((t, ri) => {
            const i = tgts.length - 1 - ri, lock = seg(lt, 0.1 + i * 0.08, 0.5 + i * 0.08), fire = seg(lt, 0.8, 1.0);
            c.strokeStyle = fire > 0 ? `rgba(140,255,200,${1 - seg(lt, 1.0, 1.3)})` : "rgba(255,70,60,.8)"; c.lineWidth = fire > 0 ? 18 * (1 - seg(lt, 1.0, 1.3)) + 2 : 2;
            c.beginPath(); c.moveTo(ex, ey); c.lineTo(lerp(ex, t.x, lock), lerp(ey, t.foot - t.s * 0.6, lock)); c.stroke();
            const dv = ease(seg(lt, 0.66 + i * 0.02, 0.8 + i * 0.02)), mx = t.x + t.side * 80 * dv, mf = t.foot + 40 * dv, ms = t.s * (1 + 0.15 * dv); // out of the line, towards the camera
            ghosts(c, t.w, t.x, t.foot, mx, mf, dv, ms, { fx: -t.side * 0.4 });
            cube(c, t.w, mx, mf, ms, { fx: -t.side * 0.4, fy: -0.6, eyes: "narrow" });
            sword(c, mx - t.side * ms * 0.3, mf - ms * 0.6, t.side < 0 ? -0.9 : Math.PI + 0.9, ms);
            burst(c, t.x, t.foot - t.s * 0.8, lt, 0.86, { n: 16, speed: 260, size: 6, color: "#9fffd0", seed: 20 + i });
          });
          glowAt(c, ex, ey, 140, C, 0.8); c.fillStyle = "#e9fff3"; c.beginPath(); c.ellipse(ex, ey, 70, 34, 0, 0, TAU); c.fill(); c.fillStyle = "#39d98a"; c.beginPath(); c.arc(ex, ey, 26, 0, TAU); c.fill(); c.fillStyle = "#03140c"; c.beginPath(); c.arc(ex, ey, 11, 0, TAU); c.fill();
          scanlines(c, 0.12);
          moveCard(c, "TRACE", lt, L, C);
          break;
        }
        case "segfault": { // 2.5D: the floor is a grid; cells light up and blow; each of them hops to a dark cell
          const cx = W / 2, cy = H / 2 + 50, r = 300;
          tiltStage(c, kind, te, cx, cy, r, lt);
          const R = rng(31), cells = [];
          for (let i = 0; i < 26; i++) { const x = Math.floor((R() * 2 - 1) * 5) * 48 + cx, y = Math.floor((R() * 2 - 1) * 5) * 48 + cy; if (Math.hypot(x - cx, y - cy) < r - 30) cells.push([x, y]); }
          const k = seg(lt, 0.2, 0.9), boom = seg(lt, 0.95, 1.3);
          c.save(); c.translate(cx, cy); c.scale(1, TILT); c.translate(-cx, -cy);
          for (const [x, y] of cells) if (boom < 1) { c.fillStyle = `rgba(57,217,138,${boom > 0 ? 0.9 * (1 - boom) : 0.15 + 0.35 * k})`; c.fillRect(x - 24, y - 24, 48, 48); }
          c.restore();
          for (const [x, y] of cells) { const P = tiltPt(cx, cy, r, x, y); burst(c, P.x, P.y, lt, 0.95, { n: 6, speed: 160, size: 6, color: "#9fffd0", seed: Math.round(x + y) }); }
          const bad = (x, y) => Math.hypot(x - cx, y - cy) > r - 24 || Math.hypot(x - cx, y - cy) < 80 || cells.some(([qx, qy]) => Math.abs(x - qx) < 44 && Math.abs(y - qy) < 44);
          const items = [{ y: cy, f: () => drawBoss(c, kind, cx, cy + 10, 130, te, { eyeA: 1, glitch: 0.5 }) }];
          team.slice(0, 10).forEach((w, i) => {
            const a = (i % 2 ? 0 : Math.PI) + (Math.floor(i / 2) - 2) * 0.5, d = r * 0.64, x0 = cx + Math.cos(a) * d, y0 = cy + Math.sin(a) * d;
            let tx = x0, ty = y0; if (bad(x0, y0)) search: for (let rr = 24; rr <= 140; rr += 12) for (let q = 0; q < 16; q++) { const qa = (q / 16) * TAU, qx = x0 + Math.cos(qa) * rr, qy = y0 + Math.sin(qa) * rr; if (!bad(qx, qy)) { tx = qx; ty = qy; break search; } }
            const hop = seg(lt, 0.55 + (i % 3) * 0.04, 0.85 + (i % 3) * 0.04), x = lerp(x0, tx, ease(hop)), y = lerp(y0, ty, ease(hop)), P = tiltPt(cx, cy, r, x, y), lift = Math.sin(hop * Math.PI) * 40, sz = 56 * P.k;
            items.push({ y: P.y, f: () => { shadow(c, P.x, P.y, sz, lift); cube(c, w, P.x, P.y - lift, sz, { fx: Math.sign(cx - P.x) || 1, fy: 0.05, eyes: hop > 0 ? "narrow" : "open" }); } });
          });
          byDepth(items);
          moveCard(c, "SEGFAULT", lt, L, C);
          break;
        }
        case "rollback": { // they land the hits... then it rewinds them; they do it again, harder
          const rew = lt > 0.55 && lt < 1.05, back = seg(lt, 0.55, 1.05), t = lt < 0.55 ? lt : rew ? lerp(0.55, 0, ease(back)) : lt - 1.05;
          const cam = { x: BX, y: 300, z: 1.05 };
          stage(cam);
          boss({ eyeA: 1, hurt: rew ? 0 : bell(t, 0.3, 0.55), glitch: rew ? 1 : 0.3 });
          team3((w, sp, i) => { const go = seg(t, 0.1, 0.35), x = lerp(sp.x, BX + sp.side * (hw + 34), easeIn(go)); if (rew) for (let k = 3; k >= 1; k--) cube(c, w, x - sp.side * k * 20, sp.foot, sp.s, { fx: -sp.side, alpha: 0.12 * k, tint: "#39d98a", tintA: 0.5 }); shadow(c, x, sp.foot, sp.s); swingAt(c, w, x, sp.foot, sp.s, sp.side, seg(t, 0.25, 0.5), { glow: lt > 1.05 ? "#9fffd0" : null }); });
          if (lt > 1.05) burst(c, BX, GROUND - bs * 0.5, lt, 1.4, { n: 60, speed: 480, size: 8, color: "#9fffd0", seed: 8 });
          c.restore();
          if (rew) { c.fillStyle = "rgba(57,217,138,.08)"; c.fillRect(0, 0, W, H); c.fillStyle = "rgba(255,255,255,.18)"; for (let i = 0; i < 5; i++) { const y = ((i * 131 + lt * 300) % H); c.fillRect(0, y, W, 3); } c.font = `900 30px ${FONT}`; c.fillStyle = "#e9fff3"; c.textAlign = "left"; c.fillText("◀◀", 40, 70); }
          scanlines(c, 0.1);
          moveCard(c, "ROLLBACK", lt, L, C);
          break;
        }
        case "blink": { // it jumps from place to place; the camera whips to keep up
          const phase = lt < 0.4 ? 0 : lt < 0.75 ? 1 : 2, bx = [BX, BX - 330, BX + 330][phase], whip = Math.max(bell(lt, 0.33, 0.47), bell(lt, 0.68, 0.82));
          const cam = { x: lerp(BX, bx, ease(seg(lt, phase === 1 ? 0.33 : 0.68, phase === 1 ? 0.47 : 0.82))) || BX, y: 300, z: 1.1 };
          stage(cam);
          boss({ x: bx, s: bs * 0.8, eyeA: 1, glitch: 0.8 });
          team3((w, sp, i) => { const look = phase === 1 ? -1 : phase === 2 ? 1 : -sp.side; cube(c, w, sp.x, sp.foot, sp.s, { fx: look, fy: 0.05, eyes: phase ? "open" : "narrow" }); });
          c.restore();
          if (whip > 0) speedLines(c, whip, phase === 1 ? 1 : -1, 6);
          moveCard(c, "BLINK", lt, L, C);
          break;
        }
        case "echo": { // green copies of the top two; they cut straight through them
          const cam = { x: BX, y: 300, z: 1.1 };
          stage(cam);
          boss({ eyeA: 1 });
          team3((w, sp, i) => {
            if (i < 2) { const cx = sp.x - sp.side * 110, gone = seg(lt, 0.75, 1.1); if (gone < 1) cube(c, w, cx, sp.foot, sp.s, { fx: sp.side, alpha: (1 - gone) * seg(lt, 0, 0.3), tint: "#39d98a", tintA: 0.7, eyes: "narrow" }); burst(c, cx, sp.foot - sp.s * 0.5, lt, 0.75, { n: 20, speed: 260, size: 6, color: "#9fffd0", seed: 33 + i }); }
            const go = i < 2 ? seg(lt, 0.5, 0.75) : 0, x = lerp(sp.x, sp.x - sp.side * 150, easeIn(go));
            shadow(c, x, sp.foot, sp.s); swingAt(c, w, x, sp.foot, sp.s, sp.side, i < 2 ? seg(lt, 0.6, 0.85) : 0);
          });
          c.restore();
          moveCard(c, "ECHO", lt, L, C);
          break;
        }
      }
      if (kind === "you" && cut.name !== "impact" && cut.name !== "trace" && cut.name !== "rollback" && cut.name !== "open") scanlines(c, 0.08);
      if (kind === "blackbeard" && ["leap", "after", "back"].includes(cut.name)) rain(c, te, 0.22);
      if (used && kind !== "blackbeard") bossFore(c, kind, te, used.cam, used.sh);
      finish(c, te, real, dur, S, { flashes: slows.map(([a]) => [a + 0.02, 0.22]) }); // one soft flash on each big hit (never rapid)
    },
  };
}

// ---- Blackbeard: a sea battle ------------------------------------------------------------------------
// A ship side-on. x = centre, water = waterline, w = hull length, dir = which way the bow points.
function shipSide(c, x, water, w, te, o = {}) {
  const { dir = 1, sail = "#efe6d2", hull = ["#7a5230", "#4a2e18"], trim = "#c9a64a", phase = 0, tilt = 0, sink = 0, holes = 0, skull = false, alpha = 1, lantern = false, patches = 0 } = o;
  const bob = Math.sin(te * 1.6 + phase) * 4, rock = Math.sin(te * 1.2 + phase) * 0.025 + tilt, h = w * 0.22;
  c.save(); c.globalAlpha *= alpha; c.translate(x, water + bob + sink); c.rotate(rock * dir); c.scale(dir, 1);
  // masts and sails (behind the hull)
  const masts = w > 300 ? [-w * 0.22, w * 0.12] : [0];
  for (const mx of masts) {
    const mh = Math.min(w * 0.95, 70 + w * 0.5);
    c.fillStyle = "#3a2618"; c.fillRect(mx - 5, -mh, 10, mh);
    const top = -mh + 10, bot = -h * 0.9, sw = w * 0.36;
    c.fillStyle = sail; c.beginPath(); c.moveTo(mx - sw / 2, top); c.quadraticCurveTo(mx + sw * 0.1, (top + bot) / 2, mx - sw / 2 + 6, bot); c.lineTo(mx + sw / 2 - 6, bot); c.quadraticCurveTo(mx + sw * 0.75, (top + bot) / 2, mx + sw / 2, top); c.closePath(); c.fill();
    c.strokeStyle = "rgba(0,0,0,.35)"; c.lineWidth = 2; c.stroke();
    if (skull) { const sy = (top + bot) / 2; c.fillStyle = "#e8e2d4"; c.beginPath(); c.arc(mx + sw * 0.08, sy - 8, sw * 0.13, 0, TAU); c.fill(); c.fillRect(mx + sw * 0.08 - sw * 0.08, sy + 2, sw * 0.16, sw * 0.08); c.fillStyle = "#151216"; c.beginPath(); c.arc(mx + sw * 0.08 - sw * 0.05, sy - 9, sw * 0.035, 0, TAU); c.arc(mx + sw * 0.08 + sw * 0.05, sy - 9, sw * 0.035, 0, TAU); c.fill(); c.strokeStyle = "#e8e2d4"; c.lineWidth = 4; c.beginPath(); c.moveTo(mx - sw * 0.14, sy + 16); c.lineTo(mx + sw * 0.3, sy + 34); c.moveTo(mx + sw * 0.3, sy + 16); c.lineTo(mx - sw * 0.14, sy + 34); c.stroke(); }
    c.fillStyle = skull ? "#111" : "#c8402f"; c.beginPath(); c.moveTo(mx, -mh); c.lineTo(mx + 30 + Math.sin(te * 6 + mx) * 4, -mh + 4); c.lineTo(mx, -mh + 10); c.fill();
  }
  // hull
  c.beginPath(); c.moveTo(-w / 2, -h * 0.55); c.lineTo(w / 2 + w * 0.1, -h * 0.8); c.quadraticCurveTo(w * 0.44, h * 0.5, w * 0.24, h * 0.62); c.lineTo(-w * 0.38, h * 0.62); c.quadraticCurveTo(-w * 0.52, h * 0.2, -w / 2, -h * 0.55); c.closePath();
  const g = c.createLinearGradient(0, -h, 0, h); g.addColorStop(0, hull[0]); g.addColorStop(1, hull[1]); c.fillStyle = g; c.fill();
  c.strokeStyle = "rgba(0,0,0,.6)"; c.lineWidth = 3; c.stroke();
  c.strokeStyle = trim; c.lineWidth = 4; c.beginPath(); c.moveTo(-w / 2, -h * 0.5); c.lineTo(w / 2 + w * 0.08, -h * 0.74); c.stroke();
  c.strokeStyle = "rgba(0,0,0,.25)"; c.lineWidth = 2; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(-w * 0.46, -h * 0.5 + i * h * 0.27); c.lineTo(w * 0.4, -h * 0.6 + i * h * 0.27); c.stroke(); }
  for (let i = 0; i < 3; i++) { c.fillStyle = "#140c08"; c.fillRect(-w * 0.25 + i * w * 0.2, -h * 0.25, w * 0.06, h * 0.22); }
  const R = rng(hash(String(w)) + 5); for (let i = 0; i < holes; i++) { c.fillStyle = "#0a0604"; c.beginPath(); c.ellipse(-w * 0.35 + R() * w * 0.7, -h * 0.1 + R() * h * 0.45, 9 + R() * 8, 7 + R() * 6, R(), 0, TAU); c.fill(); }
  for (let i = 0; i < patches; i++) { const px = -w * 0.3 + i * w * 0.22; glowAt(c, px, h * 0.1, 40, "255,170,80", 0.5); c.fillStyle = "#c58a4a"; c.fillRect(px - 12, h * 0.02, 24, 16); }
  if (lantern) { c.fillStyle = "#ff4a3a"; c.fillRect(-w / 2 + 6, -h * 1.1, 12, 16); glowAt(c, -w / 2 + 12, -h * 1.0, 90, "255,70,50", 0.55 + 0.1 * Math.sin(te * 4)); }
  c.restore();
  return { deck: water + bob + sink - h * 0.55 - Math.sin(rock) * 0, rock };
}
// Crew standing on a deck.
function deckCrew(c, list, x, deck, s, dir, o = {}) {
  list.forEach((w, j) => { const cx = x + (j - (list.length - 1) / 2) * s * 1.05 + (o.dx || 0), hop = o.hop ? Math.abs(Math.sin(o.hop + j)) * o.hopA : 0; cube(c, w, cx, deck - hop, s, { fx: dir, fy: 0.05, tilt: o.tilt || 0 }); if (o.plates) plate(c, w.name, cx, deck - hop - s - 8, o.gold && j === 0 ? "#ffd04a" : "#ffffff", 9, o.plates); });
}
function seaSky(c, te, cam) { bgStorm(c, te, cam, { x: 0, y: 0 }); }
function cannonShot(c, x0, y0, x1, y1, k, arc = 80) { if (k <= 0 || k >= 1) return; const x = lerp(x0, x1, k), y = lerp(y0, y1, k) - Math.sin(k * Math.PI) * arc; c.fillStyle = "#111"; c.beginPath(); c.arc(x, y, 7, 0, TAU); c.fill(); c.strokeStyle = "rgba(255,255,255,.25)"; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x - (x1 - x0) * 0.04, y + 2); c.stroke(); }
function puff(c, x, y, te, t0, scale = 1) { const k = te - t0; if (k < 0 || k > 1.6) return; for (let i = 0; i < 6; i++) { const a = (1 - k / 1.6) * 0.5; c.fillStyle = `rgba(200,200,205,${a})`; c.beginPath(); c.arc(x + (i - 2.5) * 10 * scale + k * 30, y - k * 30 - (i % 2) * 8, (14 + k * 22) * scale, 0, TAU); c.fill(); } if (k < 0.12) { glowAt(c, x, y, 70 * scale, "255,200,120", 0.9 * (1 - k / 0.12)); } }
function splash(c, x, y, te, t0) { const k = seg(te, t0, t0 + 0.8); if (k <= 0 || k >= 1) return; c.fillStyle = `rgba(220,240,255,${0.8 * (1 - k)})`; for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.25; c.beginPath(); c.arc(x + Math.cos(a) * 60 * k, y + Math.sin(a) * 120 * k + 200 * k * k, 6, 0, TAU); c.fill(); } }

function sceneSeaBattle() {
  const B = BOSS.blackbeard, C = B.crack;
  const fight = sceneBossFight("blackbeard");
  const plan = [["horizon", 2.0], ["fleet", 1.6], ["broadside", 2.0], ["returnFire", 1.5], ["deck", 1.2], ["ram", 1.6], ["repair", 1.1], ["board", 1.6], ["duel", 1.4]];
  const FIN_NAMES = ["leap", "apex", "dive", "impact", "after", "back"];
  const cuts = []; let at = 0;
  for (const [name, len] of plan) { cuts.push({ name, a: at, b: at + len }); at += len; }
  const F0 = at, FIN_LEN = 1.2 + 0.7 + 0.45 + 0.22 + 1.5 + 1.3;
  const BBX = 480, WATER = GROUND + 12;
  return {
    slows: [],
    cues: [...cueList(cuts, SEA_SFX), ...cueList(fight.cuts.filter((x) => FIN_NAMES.includes(x.name)), BOSS_SFX, F0), ...cueList([{ name: "victory", a: F0 + FIN_LEN }], SEA_SFX)],
    draw(c, te, real, dur, S) {
      if (te >= F0 && te < F0 + FIN_LEN) return fight.draw(c, te - F0, real, dur, S);
      const team = teamOf(S.spec), n = team.length, fin = team[0], more = S.spec.more || 0, others = n - 1 + more;
      const cut = te >= F0 + FIN_LEN ? { name: "victory", a: F0 + FIN_LEN, b: 99 } : (cuts.find((x) => te >= x.a && te < x.b) || cuts[0]);
      const lt = te - cut.a, L = cut.b - cut.a, sh0 = { x: 0, y: 0 }, shake = (amp, t0, d = 0.5) => (S.reduce ? sh0 : shakeAt(lt, [[t0, amp, d]], false));
      // crews: the captain's ship first (left), then alternate sides
      const nShips = n <= 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4, ships = Array.from({ length: nShips }, () => []);
      team.forEach((w, i) => ships[i % nShips].push(w));
      const place = [{ x: 150, water: WATER, w: 250, dir: 1 }, { x: 815, water: WATER, w: 240, dir: -1 }, { x: 40, water: WATER - 36, w: 170, dir: 1, back: true }, { x: 925, water: WATER - 36, w: 170, dir: -1, back: true }];
      const drawFleet = (te2, o = {}) => {
        const order = [...ships.keys()].sort((a, b) => (place[b].back ? 1 : 0) - (place[a].back ? 1 : 0));
        for (const k of order) {
          const p = place[k], x = (o.xOf ? o.xOf(k, p) : p.x), sz = p.back ? 24 : 32;
          const r = shipSide(c, x, p.water, p.w, te2, { dir: p.dir, phase: k * 1.3, tilt: o.tiltOf ? o.tiltOf(k) : 0, sail: k === 0 ? "#f6eed8" : "#e6ddc8" });
          deckCrew(c, ships[k].slice(0, 4), x - p.dir * p.w * 0.08, r.deck, sz, p.dir, { plates: o.plates || 0, gold: k === 0, hop: o.hopOf ? o.hopOf(k) : 0, hopA: o.hopA || 0, dx: o.dxOf ? o.dxOf(k) : 0 });
        }
      };
      const bbShip = (te2, o = {}) => { const r = shipSide(c, o.x ?? BBX, o.water ?? WATER - 6, o.w ?? 440, te2, { dir: o.dir ?? 1, sail: "#1a1618", hull: ["#3a2a2a", "#150f10"], trim: "#a0262a", skull: true, lantern: true, holes: o.holes || 0, tilt: o.tilt || 0, sink: o.sink || 0, patches: o.patches || 0, phase: 2.2 }); drawBoss(c, "blackbeard", (o.x ?? BBX) - (o.dir ?? 1) * 40, r.deck, o.bossS ?? 62, te2, { eyeA: 1, crack: o.crack || 0 }); return r; };
      switch (cut.name) {
        case "horizon": { // it comes out of the fog
          const cam = { x: 480, y: 300, z: 1.0 }; seaSky(c, te, cam);
          const k = ease(seg(lt, 0, L)), sc = lerp(0.35, 0.62, k);
          c.save(); c.translate(BBX, WATER - 40); c.scale(sc, sc); c.translate(-BBX, -(WATER - 40)); bbShip(te, { water: WATER - 40 }); c.restore();
          const fog = 1 - seg(lt, 0.2, 1.4); if (fog > 0) { const fg = c.createLinearGradient(0, GROUND - 300, 0, GROUND + 40); fg.addColorStop(0, "rgba(150,165,185,0)"); fg.addColorStop(0.45, `rgba(150,165,185,${0.8 * fog})`); fg.addColorStop(1, `rgba(150,165,185,${0.5 * fog})`); c.fillStyle = fg; c.fillRect(0, GROUND - 300, W, 340); }
          seaFront(c, te);
          nameCard(c, B.title, others ? `vs ${fin.name} and ${others} more` : `vs ${fin.name}`, seg(lt, 0.9, L + 0.2), `rgb(${C})`);
          break;
        }
        case "fleet": { // their ships come in from both sides
          const cam = { x: 480, y: 300, z: 1.0 }; seaSky(c, te, cam);
          bbShip(te, {});
          drawFleet(te, { plates: seg(lt, 0.9, 1.2), xOf: (k, p) => lerp(p.x + (p.dir > 0 ? -520 : 520), p.x, ease(seg(lt, 0.05 + k * 0.08, 1.0 + k * 0.08))) });
          seaFront(c, te);
          break;
        }
        case "broadside": { // three guns, one after another; then over to where they land
          const pan = ease(seg(lt, 0.95, 1.35)), cam = { x: lerp(470, 760, pan), y: 290, z: lerp(1.45, 1.2, pan) };
          seaSky(c, te, cam); c.save(); applyCam(c, cam, shake(5, 0.35, 0.6));
          drawFleet(te, { tiltOf: (k) => k === 1 ? -0.08 * bell(lt, 1.5, 1.95) : 0 });
          const r = bbShip(te, {});
          [0.35, 0.5, 0.65].forEach((t0, i) => { const px = BBX - 110 + i * 88, py = r.deck + 46; puff(c, px + 30, py, lt, t0); cannonShot(c, px + 30, py, 790 + i * 30, WATER - 10, seg(lt, t0, t0 + 1.0), 60); splash(c, 790 + i * 30, WATER, lt, t0 + 1.0); });
          burst(c, 820, WATER - 30, lt, 1.55, { n: 24, speed: 260, size: 8, color: "#8a5a32", glow: false, gravity: 600, seed: 61 });
          seaFront(c, te); c.restore();
          moveCard(c, "BROADSIDE", lt, L, C);
          break;
        }
        case "returnFire": { // every ship answers, from both sides
          const cam = { x: 480, y: 300, z: 1.0 }; seaSky(c, te, cam); c.save(); applyCam(c, cam, shake(6, 0.6, 0.8));
          const hits = ships.map((_, k) => 0.2 + k * 0.18 + 0.5);
          const holes = hits.filter((t) => lt > t).length * 2;
          bbShip(te, { holes, tilt: 0.02 * holes / 2, crack: 0.2 });
          drawFleet(te, {});
          ships.forEach((_, k) => { const p = place[k], t0 = 0.2 + k * 0.18, sx = p.x + p.dir * p.w * 0.2, sy = p.water - 14; puff(c, sx, sy, lt, t0, p.back ? 0.7 : 1); cannonShot(c, sx, sy, BBX + (p.dir > 0 ? -90 : 90), WATER - 20, seg(lt, t0, t0 + 0.5), 50); burst(c, BBX + (p.dir > 0 ? -90 : 90), WATER - 20, lt, t0 + 0.5, { n: 22, speed: 280, size: 8, color: "#6a4628", glow: false, gravity: 600, seed: 80 + k }); });
          seaFront(c, te); c.restore();
          break;
        }
        case "deck": { // over the shoulder of a gunner: hand on the fuse, the gun kicks back
          seaSky(c, te, { x: 480, y: 300, z: 1 });
          c.save(); c.translate(560, WATER - 60); c.scale(0.5, 0.5); c.translate(-560, -(WATER - 60)); bbShip(te, { x: 560, water: WATER - 60, holes: 4 }); c.restore();
          seaFront(c, te);
          c.fillStyle = "#5a3a22"; c.fillRect(0, H - 120, W, 120); c.fillStyle = "#3a2414"; c.fillRect(0, H - 128, W, 10);
          const w = n > 1 ? team[1] : fin, kick = bell(lt, 0.42, 0.75) * 40;
          c.save(); c.translate(-kick, 0);
          c.fillStyle = "#1a1a1e"; c.beginPath(); c.moveTo(300, H - 210); c.lineTo(620, H - 245); c.lineTo(620, H - 195); c.lineTo(300, H - 150); c.closePath(); c.fill();
          c.fillStyle = "#3a2618"; c.beginPath(); c.arc(330, H - 110, 46, 0, TAU); c.fill(); c.beginPath(); c.arc(520, H - 120, 40, 0, TAU); c.fill();
          c.restore();
          puff(c, 640, H - 222, lt, 0.42, 2.2);
          cube(c, w, 170, H + 10, 260, { fx: 0.6, fy: -0.1, eyes: "narrow" });
          hand(c, 290, H - 140, 312 - kick, H - 196, 260 * 0.5);
          if (lt < 0.42) { c.fillStyle = "#ffb347"; c.beginPath(); c.arc(318, H - 214, 6 + Math.sin(lt * 40) * 2, 0, TAU); c.fill(); }
          plate(c, w.name, 170, 70, "#ffffff", 14, seg(lt, 0.05, 0.2));
          break;
        }
        case "ram": { // it turns and drives straight into the captain's ship
          const cam = { x: 330, y: 300, z: 1.15 }, hitT = 0.8; seaSky(c, te, cam); c.save(); applyCam(c, cam, shake(16, hitT, 0.7));
          const bx = lt < hitT ? lerp(700, 380, easeIn(seg(lt, 0.1, hitT))) : 380 + 30 * easeOut(seg(lt, hitT, L));
          drawFleet(te, { tiltOf: (k) => k === 0 ? -0.18 * bell(lt, hitT, hitT + 0.8) : 0, hopOf: (k) => k === 0 && lt > hitT && lt < hitT + 0.6 ? lt * 20 : 0, hopA: 18 });
          bbShip(te, { x: bx, dir: -1, holes: 4, tilt: 0.05 * bell(lt, hitT, hitT + 0.6) });
          burst(c, 240, WATER - 40, lt, hitT, { n: 50, speed: 420, size: 10, color: (r) => r > 0.5 ? "#8a5a32" : "#c8a070", glow: false, gravity: 700, seed: 13 });
          splash(c, 260, WATER, lt, hitT); splash(c, 300, WATER, lt, hitT + 0.05);
          seaFront(c, te); c.restore();
          moveCard(c, "RAM", lt, L, C);
          break;
        }
        case "repair": { // it patches itself up... until three guns hit it at once
          c.fillStyle = "#050507"; c.fillRect(0, 0, W, H);
          const gunners = [0, 1, 2].map((i) => team[i % n]);
          [[0, W / 3], [W / 3, 2 * W / 3], [2 * W / 3, W]].forEach(([x0, x1], i) => {
            const t0 = 0.15 + i * 0.12, k = seg(lt, i * 0.06, i * 0.06 + 0.2);
            panel(c, [[x0 + 4, 0], [x1 - 4, 0], [x1 - 4, H * 0.55], [x0 + 4, H * 0.55]], k, () => {
              const g = c.createLinearGradient(0, 0, 0, H * 0.55); g.addColorStop(0, "#14213a"); g.addColorStop(1, "#2a5a8a"); c.fillStyle = g; c.fillRect(0, 0, W, H);
              const cx = (x0 + x1) / 2; cube(c, gunners[i], cx - 60, H * 0.5, 110, { fx: 1, eyes: "narrow" });
              c.fillStyle = "#1a1a1e"; c.fillRect(cx - 10, H * 0.5 - 70 - bell(lt, t0, t0 + 0.25) * 0, 120, 34); puff(c, cx + 115, H * 0.5 - 54, lt, t0, 1.2);
            });
          });
          c.save(); c.beginPath(); c.rect(0, H * 0.58, W, H * 0.42); c.clip();
          const brk = seg(lt, 0.6, 0.9);
          c.translate(W / 2, H * 0.98); c.scale(1.3, 1.3); c.translate(-W / 2, -H * 0.98);
          bbShip(te, { x: W / 2, water: H * 0.98, patches: brk < 1 ? 3 : 0, holes: 6 });
          for (let i = 0; i < 3; i++) burst(c, W / 2 - 130 + i * 95, H * 0.98 - 40, lt, 0.6 + i * 0.08, { n: 18, speed: 240, size: 7, color: "#ffb347", seed: 90 + i });
          c.restore();
          break;
        }
        case "board": { // the captain swings over on a rope; everyone else jumps across from both sides
          const cam = { x: lerp(300, 480, ease(lt / L)), y: 270, z: 1.1 }; seaSky(c, te, cam); c.save(); applyCam(c, cam, sh0);
          const r = bbShip(te, { holes: 6 });
          drawFleet(te, {});
          const k = ease(seg(lt, 0.1, 0.9)), ax = 260, ay = WATER - 300, ang = lerp(-1.1, 0.9, k), len = 230, x = ax + Math.sin(ang) * len, y = ay + Math.cos(ang) * len;
          c.strokeStyle = "#c8b48a"; c.lineWidth = 3; c.beginPath(); c.moveTo(ax, ay); c.lineTo(x, y - 30); c.stroke();
          if (lt < 0.95) { cube(c, fin, x, y + 10, 40, { fx: 1, eyes: "narrow" }); hand(c, x, y - 18, x, y - 30, 40); }
          else { const land = seg(lt, 0.95, 1.2); cube(c, fin, lerp(x, BBX - 120, land), r.deck, 40, { fx: 1, eyes: "narrow" }); sword(c, BBX - 108, r.deck - 20, 0.5, 40, { glow: "#ffe08a" }); }
          team.slice(1, 7).forEach((w, i) => { const from = place[(i + 1) % nShips]?.x ?? 815, j = seg(lt, 0.4 + i * 0.08, 0.9 + i * 0.08), to = BBX + (from < BBX ? -60 - i * 16 : 60 + i * 16), xx = lerp(from, to, ease(j)), yy = lerp(WATER - 50, r.deck, j) - Math.sin(j * Math.PI) * 120; if (j > 0) cube(c, w, xx, yy, 34, { fx: from < BBX ? 1 : -1 }); });
          seaFront(c, te); c.restore();
          break;
        }
        case "duel": { // on its own deck: one sweep of the cutlass, then they all go in at once
          const cam = { x: 480, y: 300, z: 1.05 }; bossStage(c, "blackbeard", te, cam, shake(8, 0.4, 0.4));
          const spots = ringSpots(n, 480, 85), bsz = 170, sweep = seg(lt, 0.25, 0.55);
          drawBoss(c, "blackbeard", 480, GROUND, bsz, te, { eyeA: 1, crack: 0.3, hurt: bell(lt, 0.95, 1.3) });
          const side = lt < 0.4 ? -1 : 1; slashArc(c, 480 + side * 60, GROUND - 70, 230, side < 0 ? -0.3 : Math.PI + 0.3, side < 0 ? Math.PI + 0.3 : -0.3, sweep, "#ffd0a0", 1.6);
          sword(c, 480 + side * 70, GROUND - 70, lerp(side < 0 ? Math.PI - 0.3 : 0.3, side < 0 ? Math.PI + 1.0 : -1.0, sweep), 120, { blade: "#d8d8e0", glow: "rgba(255,120,80,.6)" });
          for (let i = n - 1; i >= 0; i--) { const sp = spots[i], jump = Math.sin(seg(lt, 0.25, 0.6) * Math.PI) * 70, go = seg(lt, 0.75, 1.0), x = lerp(sp.x, 480 + sp.side * (85 + 34), easeIn(go)); shadow(c, x, sp.foot, sp.s, jump); swingAt(c, team[i], x, sp.foot - jump, sp.s, sp.side, seg(lt, 0.9, 1.2), { glow: i === 0 ? "#ffe08a" : null }); }
          burst(c, 480, GROUND - 90, lt, 1.0, { n: 50, speed: 460, size: 8, color: "#ff8a5a", seed: 7 });
          c.restore(); rain(c, te, 0.25);
          break;
        }
        default: { // victory at dawn: Blackbeard's ship goes under; the bounty rides home with the captain
          const cam = { x: 480, y: 300, z: 1.0 };
          skyGrad(c, [[0, "#1a2a4a"], [0.5, "#d9795a"], [1, "#f6c27a"]]); glowAt(c, W * 0.75, 260, 300, "255,180,100", 0.5);
          c.save(); applyCam(c, cam, sh0);
          const sink = 140 * ease(seg(lt, 0, 2.5));
          c.save(); c.beginPath(); c.rect(-1000, -1000, 3000, WATER + 1000); c.clip(); shipSide(c, 640, WATER - 30, 300, te, { dir: 1, sail: "#1a1618", hull: ["#3a2a2a", "#150f10"], trim: "#a0262a", skull: true, sink, tilt: -0.2 * seg(lt, 0, 2.5), holes: 6, phase: 2 }); c.restore();
          const r = shipSide(c, 260, WATER, 280, te, { dir: 1 });
          deckCrew(c, ships[0].slice(0, 4), 240, r.deck, 34, 1, {});
          glowAt(c, 330, r.deck - 14, 60, "255,214,90", 0.7); c.fillStyle = "#8a5a22"; c.fillRect(318, r.deck - 26, 30, 22); c.fillStyle = "#ffd04a"; c.fillRect(318, r.deck - 28, 30, 6);
          seaFront(c, te); c.restore();
          title(c, "BLACKBEARD DEFEATED", W / 2, 104, 56, seg(lt, 0.2, 0.6), { top: "#ffe0d0", bottom: "#ff6a3a", glow: "rgba(255,90,60,.9)" });
          const rest = team.slice(1).map((p) => p.name); if (more) rest.push(`and ${more} more`);
          const top = rest.length ? rollCall(c, "with ", rest, W / 2, H - 70, 880, seg(lt, 1.0, 1.4)) : H - 76;
          subtitle(c, `Final blow: ${fin.name}`, W / 2, top - (rest.length ? 30 : 32), 24, seg(lt, 0.6, 1.0), "#ffd04a");
          subtitle(c, `The bounty is aboard ${fin.name}'s ship`, W / 2, 160, 18, seg(lt, 1.3, 1.7), "#ffe8b0");
        }
      }
      if (["horizon", "fleet", "broadside", "returnFire", "ram", "board"].includes(cut.name)) rain(c, te, 0.22);
      finish(c, te, real, dur, S, { flashes: [] });
    },
  };
}


// ---- v53 Ascension: the waves, rebirth and Heaven (each player sees it once, the first time they come on) ------
// Three chapters. The sea rises and a wave throws your ship; you hit level 50, shatter and come back in fire
// (rebirths I to IV); then you rise through the clouds, the pearly gates open, the Devil and the Angel step out,
// you throw your boomerang through both, and everyone online stands on the clouds under the title.
function sceneAscension() {
  const T = { wave: 3.6, crash: 4.6, fish: 6.4, ch2: 8.6, lv: 9.4, lv50: 11.2, shatter: 12.0, reform: 13.3, nums: 14.2, ch3: 17.4, gates: 19.8, open: 20.6, vs: 22.4, toss: 24.3, hitD: 24.75, hitA: 25.15, back: 25.7, end: 26.4 };
  const NUMS = [["I", "Paint your flag"], ["II", "Reborn Isle"], ["III", "Critical Hit · Dodge"], ["IV", "The gate to Heaven"]];
  const DEVIL = { name: "The Devil", hue: 0 }, ANGEL = { name: "The Angel", hue: 50 };
  const flagArt = (who) => { const R = rng(hash(who?.name || "x")), pal = ["#e53935", "#fdd835", "#1e88e5", "#111111", "#ffffff", "#43a047"]; const a = pal[Math.floor(R() * 6)], b = pal[Math.floor(R() * 6)]; return { a, b, stripes: 2 + Math.floor(R() * 3) }; };
  const sea = (c, te, top, dark, swell = 0) => {
    for (let L = 0; L < 4; L++) {
      const y0 = top + L * 34, amp = 8 + L * 5 + swell * (L === 3 ? 0 : 1), sp = 0.8 + L * 0.5;
      c.fillStyle = `rgb(${lerp(40, 14, L / 3) * (1 - dark * 0.5)},${lerp(140, 80, L / 3) * (1 - dark * 0.4)},${lerp(200, 150, L / 3) * (1 - dark * 0.3)})`;
      c.beginPath(); c.moveTo(0, H);
      for (let x = 0; x <= W; x += 16) c.lineTo(x, y0 + Math.sin(x / (70 + L * 20) + te * sp + L) * amp);
      c.lineTo(W, H); c.closePath(); c.fill();
    }
  };
  const ship = (c, x, y, tilt, who, s = 1) => {
    c.save(); c.translate(x, y); c.rotate(tilt); c.scale(s, s);
    c.fillStyle = "#6b4423"; c.beginPath(); c.moveTo(-80, -6); c.lineTo(80, -6); c.lineTo(58, 24); c.lineTo(-58, 24); c.closePath(); c.fill();
    c.fillStyle = "#8b5a33"; c.fillRect(-80, -12, 160, 8);
    c.fillStyle = "#5a3a1f"; c.fillRect(-4, -110, 7, 100);
    c.fillStyle = "#f4efe2"; c.beginPath(); c.moveTo(3, -104); c.quadraticCurveTo(56, -70, 3, -24); c.closePath(); c.fill();
    const f = flagArt(who); for (let i = 0; i < f.stripes; i++) { c.fillStyle = i % 2 ? f.b : f.a; c.fillRect(-4 - 34, -110 + i * (18 / f.stripes), 34, 18 / f.stripes + 0.5); }
    cube(c, who, -34, -12, 42, { fx: 1 });
    c.restore();
  };
  const cloudBand = (c, y, scroll, a, seed, big = 1) => {
    const R = rng(seed); c.save(); c.globalAlpha *= a; c.fillStyle = "#ffffff";
    for (let i = 0; i < 14; i++) { const x = ((R() * W * 1.4 + scroll * (0.5 + R())) % (W * 1.4)) - W * 0.2, yy = y + (R() - 0.5) * 60, r = (30 + R() * 50) * big; c.beginPath(); c.arc(x, yy, r, 0, TAU); c.arc(x + r * 0.9, yy + 8, r * 0.7, 0, TAU); c.arc(x - r * 0.9, yy + 10, r * 0.6, 0, TAU); c.fill(); }
    c.restore();
  };
  const horns = (c, x, foot, s) => { c.fillStyle = "#7a0d12"; for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(x + sx * s * 0.28, foot - s * 0.98); c.quadraticCurveTo(x + sx * s * 0.55, foot - s * 1.3, x + sx * s * 0.42, foot - s * 1.5); c.lineTo(x + sx * s * 0.12, foot - s); c.closePath(); c.fill(); } };
  const wings = (c, x, foot, s, flap) => { c.save(); c.fillStyle = "rgba(255,255,255,.92)"; c.strokeStyle = "#e6c870"; c.lineWidth = 2;
    for (const sx of [-1, 1]) { c.save(); c.translate(x + sx * s * 0.45, foot - s * 0.62); c.scale(sx, 1); c.rotate(flap); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(s * 0.9, -s * 0.75, s * 0.95, s * 0.05); c.quadraticCurveTo(s * 0.5, -s * 0.05, 0, s * 0.25); c.closePath(); c.fill(); c.stroke(); c.restore(); }
    c.strokeStyle = "#ffd84a"; c.lineWidth = 4; c.beginPath(); c.ellipse(x, foot - s * 1.18, s * 0.32, s * 0.09, 0, 0, TAU); c.stroke(); c.restore(); };
  const boomerang = (c, x, y, rot, s = 1) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); c.lineCap = "round"; c.strokeStyle = "#8a5a2b"; c.lineWidth = 10; c.beginPath(); c.moveTo(-22, -8); c.quadraticCurveTo(0, 10, 22, -8); c.stroke(); c.strokeStyle = "#e0b070"; c.lineWidth = 4; c.stroke(); c.restore(); };
  const chapter = (c, n, name, sub, te, t0, t1) => {
    const a = Math.min(seg(te, t0, t0 + 0.4), 1 - seg(te, t1 - 0.5, t1));
    if (a <= 0) return;
    c.save(); c.globalAlpha *= a; c.font = `900 30px ${FONT}`; c.textAlign = "left"; c.textBaseline = "middle"; c.lineWidth = 5; c.strokeStyle = "rgba(0,0,0,.7)"; c.strokeText(name, 40, 90); c.fillStyle = "#fff"; c.fillText(name, 40, 90); c.restore();
  };
  const shakes = [[T.crash, 14, 0.8], [T.shatter, 10, 0.6], [T.open, 8, 0.7], [T.hitD, 9, 0.4], [T.hitA, 9, 0.4]];
  return {
    cues: [[0.2, "riser"], [T.wave - 0.9, "riser"], [T.crash, "drop"], [T.crash, "splash"], [T.fish, "whoosh"], [T.ch2, "whoosh"], [T.lv50, "levelUp"], [T.shatter, "shatter"], [T.reform, "impact"],
      ...NUMS.map((_, i) => [T.nums + i * 0.62, "slash"]), [T.ch3, "whoosh"], [T.open - 0.6, "riser"], [T.open, "climax"], [T.vs, "roar"], [T.toss, "throw"], [T.hitD, "impact"], [T.hitA, "impact"], [T.end, "victory"]],
    slows: [[T.shatter - 0.1, T.shatter + 0.35, 0.3], [T.hitD - 0.05, T.hitD + 0.15, 0.4]],
    draw(c, te, real, dur, S) {
      const team = teamOf(S.spec), me = team[0], sh = shakeAt(te, shakes, S.reduce);
      c.save(); c.translate(sh.x, sh.y);
      if (te < T.ch2) { // ---------------- I: the waves
        const dusk = seg(te, 0, T.ch2);
        skyGrad(c, [[0, `rgb(${lerp(255, 60, dusk)},${lerp(170, 70, dusk)},${lerp(110, 140, dusk)})`], [0.6, `rgb(${lerp(255, 120, dusk)},${lerp(210, 100, dusk)},${lerp(160, 160, dusk)})`], [1, "#2a5a8a"]]);
        glowAt(c, 740, 250, 160, "255,220,150", 0.6 * (1 - dusk * 0.6));
        // the big wave builds on the right, then rolls over the ship
        const build = ease(seg(te, 1.2, T.wave)), roll = seg(te, T.wave, T.crash + 0.6);
        const crestX = lerp(W + 120, 380, ease(roll)), crestH = 70 + 230 * build * (1 - seg(te, T.crash, T.crash + 1.4) * 0.8);
        sea(c, te, 330, dusk, 6 * build);
        // ship: bobbing, then thrown left and up by the wave
        const thrown = ease(seg(te, T.crash, T.crash + 1.2));
        const sx = lerp(480, 250, thrown) + Math.sin(te * 1.6) * 6, sy = 352 - 40 * bell(te, T.crash, T.crash + 1.4) + Math.sin(te * 2.1) * 5, tilt = Math.sin(te * 1.7) * 0.06 - 0.35 * bell(te, T.crash - 0.2, T.crash + 1.3);
        ship(c, sx, sy, tilt, me, 1.15);
        if (crestH > 60) {
          c.save(); const g = c.createLinearGradient(0, 360 - crestH, 0, 420); g.addColorStop(0, "rgba(230,250,255,.95)"); g.addColorStop(0.25, "rgba(90,180,220,.95)"); g.addColorStop(1, "rgba(20,90,150,.98)");
          c.fillStyle = g; c.beginPath(); c.moveTo(crestX - 160, 420); c.quadraticCurveTo(crestX - 60, 380 - crestH * 0.4, crestX, 380 - crestH); c.quadraticCurveTo(crestX - 70, 380 - crestH * 0.85, crestX - 90, 380 - crestH * 0.55);
          c.quadraticCurveTo(crestX + 60, 380 - crestH * 0.9, crestX + 220, 420); c.lineTo(W + 300, 420); c.lineTo(W + 300, H); c.lineTo(crestX - 160, H); c.closePath(); c.fill(); c.restore();
        }
        burst(c, 420, 330, te, T.crash, { n: 60, speed: 420, life: 1.2, size: 9, color: "#e8fbff", gravity: 520, seed: 9 });
        ring(c, 420, 360, te, T.crash, { r: 380, width: 16, color: "220,245,255" });
        // something huge leaps out of the water
        const fk = seg(te, T.fish, T.fish + 1.4);
        if (fk > 0 && fk < 1) { const fx = lerp(620, 860, fk), fy = 380 - Math.sin(fk * Math.PI) * 170; c.save(); c.translate(fx, fy); c.rotate(lerp(-0.7, 0.9, fk)); c.fillStyle = "#39f0d8"; c.beginPath(); c.ellipse(0, 0, 42, 15, 0, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-38, 0); c.lineTo(-60, -16); c.lineTo(-60, 16); c.closePath(); c.fill(); c.fillStyle = "#fff"; c.fillRect(24, -5, 5, 5); c.restore(); glowAt(c, fx, fy, 70, "120,255,230", 0.6 * Math.sin(fk * Math.PI)); }
        burst(c, 860, 380, te, T.fish + 1.4, { n: 26, speed: 260, size: 6, color: "#e8fbff", gravity: 500, seed: 12 });
        chapter(c, "I", "THE WAVES", "", te, 0.9, T.ch2 - 0.3);
      } else if (te < T.ch3) { // ---------------- II: rebirth
        skyGrad(c, [[0, "#12060a"], [0.6, "#2a0a10"], [1, "#3d1208"]]);
        motes(c, te, { n: 60, seed: 21, color: "255,140,60", size: 4, speed: 0.18, a: 0.9 });
        const cx = 480, foot = 360, fire = seg(te, T.shatter, T.reform + 0.5);
        rays(c, cx, foot - 60, bell(te, T.shatter - 0.2, T.reform + 1.6) * 0.9, { n: 18, len: 700, color: "255,140,60", spin: te * 0.2 });
        glowAt(c, cx, foot - 60, 260, "255,120,40", 0.25 + 0.5 * fire);
        // the XP bar fills to level 50
        const fillK = ease(seg(te, T.lv, T.lv50)), lv = Math.min(50, Math.floor(lerp(38, 50.99, fillK)));
        const barA = 1 - seg(te, T.shatter - 0.2, T.shatter + 0.1);
        if (barA > 0) { c.save(); c.globalAlpha *= barA; c.fillStyle = "rgba(0,0,0,.6)"; rrect(c, cx - 200, 440, 400, 22, 11); c.fill(); c.fillStyle = "#8fe58f"; rrect(c, cx - 196, 444, 392 * (lv >= 50 ? 1 : (fillK * 12.99) % 1), 14, 7); c.fill(); c.restore(); subtitle(c, `LEVEL ${lv}`, cx, 420, 22, barA, lv >= 50 ? "#ffd166" : "#e8fbe8"); }
        // you, then the shatter, then you come back in fire
        if (te < T.shatter) { shadow(c, cx, foot, 110); cube(c, me, cx, foot - Math.abs(Math.sin(te * 3)) * 4 * (te > T.lv50 ? 3 : 1), 110, { eyes: te > T.lv50 ? "glow" : "open", eyeGlow: seg(te, T.lv50, T.shatter) }); }
        shatter(c, "worldbreaker", cx, foot, 110, te, T.shatter);
        burst(c, cx, foot - 55, te, T.shatter, { n: 70, speed: 520, life: 1.1, size: 8, color: (r) => (r < 0.5 ? "#ffb347" : "#ff5a2a"), gravity: 100, seed: 31 });
        if (te >= T.reform) {
          const k = easeBack(seg(te, T.reform, T.reform + 0.5));
          shadow(c, cx, foot, 120); glowAt(c, cx, foot - 60, 140, "255,170,60", 0.7);
          cube(c, me, cx, foot, 120 * k, { eyes: "glow", eyeGlow: 1, tint: "#ff7a2a", tintA: 0.25 + 0.1 * Math.sin(te * 6) });
          ring(c, cx, foot, te, T.reform, { r: 460, width: 18, color: "255,170,80" });
          title(c, "REBIRTH", cx, 78, 64, seg(te, T.reform, T.reform + 0.5), { top: "#fff1c4", bottom: "#ff6a2a", glow: "rgba(255,110,40,.95)" });
          NUMS.forEach(([num, what], i) => {
            const t0 = T.nums + i * 0.62, a = seg(te, t0, t0 + 0.25), x = 180 + i * 200;
            title(c, num, x, 150, 42, a, { top: "#ffffff", bottom: "#ffb347", glow: "rgba(255,150,60,.9)" }); void what;
          });
          // your painted flag
          const fa = seg(te, T.nums + 0.3, T.nums + 0.8); if (fa > 0) { const f = flagArt(me); c.save(); c.globalAlpha *= fa; c.translate(780, 330); c.fillStyle = "#5a3a1f"; c.fillRect(-3, -10, 6, 120); for (let i = 0; i < f.stripes; i++) { c.fillStyle = i % 2 ? f.b : f.a; c.beginPath(); const y0 = -10 + i * (60 / f.stripes); c.moveTo(3, y0); for (let x = 0; x <= 90; x += 10) c.lineTo(3 + x, y0 + Math.sin(te * 5 + x / 20) * 4); c.lineTo(93, y0 + 60 / f.stripes + Math.sin(te * 5 + 4.5) * 4); for (let x = 90; x >= 0; x -= 10) c.lineTo(3 + x, y0 + 60 / f.stripes + Math.sin(te * 5 + x / 20) * 4); c.closePath(); c.fill(); } c.restore(); }
          damageNum(c, "CRIT ×5", 330, 330, te, T.nums + 1.4, "#ffd166");
          damageNum(c, "DODGE", 620, 300, te, T.nums + 1.9, "#7fd0ff");
        }
        chapter(c, "II", "REBIRTH", "", te, T.ch2 + 0.2, T.reform);
      } else { // ---------------- III: Heaven
        const up = ease(seg(te, T.ch3, T.gates));
        skyGrad(c, [[0, `rgb(${lerp(30, 150, up)},${lerp(40, 200, up)},${lerp(90, 255, up)})`], [1, `rgb(${lerp(60, 255, up)},${lerp(90, 246, up)},${lerp(150, 220, up)})`]]);
        cloudBand(c, lerp(-120, 80, up), te * 40, 0.55, 41, 0.8);
        cloudBand(c, lerp(560, 150, up), te * 70, 0.85 * (1 - seg(te, T.gates, T.gates + 1)), 42, 1.2);
        // the cloud floor
        const floorY = lerp(700, 430, ease(seg(te, T.ch3 + 0.8, T.gates)));
        c.fillStyle = "#f4f8ff"; c.fillRect(0, floorY, W, H - floorY + 10); cloudBand(c, floorY, te * 15, 1, 43, 1);
        // the gates
        const gk = seg(te, T.gates, T.gates + 0.6), ok = ease(seg(te, T.open, T.open + 1.2));
        if (gk > 0) {
          rays(c, 480, floorY - 150, ok * 0.9, { n: 20, len: 760, color: "255,236,170", spin: te * 0.1 });
          glowAt(c, 480, floorY - 150, 300, "255,240,190", 0.3 + 0.5 * ok);
          c.save(); c.globalAlpha *= gk; c.fillStyle = "#ffffff"; c.strokeStyle = "#d9b04a"; c.lineWidth = 4;
          for (const sx of [-1, 1]) { rrect(c, 480 + sx * 150 - 18, floorY - 270, 36, 270, 8); c.fill(); c.stroke(); }
          c.lineWidth = 10; c.strokeStyle = "#fffdf5"; c.beginPath(); c.arc(480, floorY - 260, 150, Math.PI, 0); c.stroke(); c.lineWidth = 4; c.strokeStyle = "#d9b04a"; c.stroke();
          for (const sx of [-1, 1]) { c.save(); c.translate(480 + sx * 132, floorY); c.scale(sx * (1 - ok * 0.85), 1); c.strokeStyle = "#e8c35a"; c.lineWidth = 5; for (let k = 0; k < 8; k++) { c.beginPath(); c.moveTo(-k * 16, -250 + k * 2); c.lineTo(-k * 16, 0); c.stroke(); } c.restore(); }
          c.restore();
        }
        // the Devil and the Angel
        const vk = easeOut3(seg(te, T.vs, T.vs + 0.6));
        if (vk > 0) {
          focusLines(c, 480, 300, 0.35 * bell(te, T.vs, T.vs + 1.6), { n: 60, inner: 200, color: "255,240,200", seed: 8 });
          const dx = lerp(-160, 200, vk), ax = lerp(W + 160, 760, vk), hitD = te >= T.hitD, hitA = te >= T.hitA;
          const recoilD = 18 * bell(te, T.hitD, T.hitD + 0.4), recoilA = 18 * bell(te, T.hitA, T.hitA + 0.4);
          glowAt(c, dx, floorY - 80, 140, "255,60,30", 0.5); glowAt(c, ax, floorY - 80, 140, "255,230,140", 0.5);
          shadow(c, dx, floorY, 140); cube(c, DEVIL, dx - recoilD, floorY, 140, { fx: 1, eyes: "glow", eyeGlow: 0.2, tint: "#ff2010", tintA: 0.35 + (hitD ? 0.25 * bell(te, T.hitD, T.hitD + 0.3) : 0) }); horns(c, dx - recoilD, floorY, 140);
          wings(c, ax + recoilA, floorY, 140, Math.sin(te * 4) * 0.12); shadow(c, ax, floorY, 140); cube(c, ANGEL, ax + recoilA, floorY, 140, { fx: -1, eyes: "glow", eyeGlow: 1, tint: "#fff6c8", tintA: 0.45 });
          plate(c, "THE DEVIL", dx, floorY - 170, "#ff8a6a", 14, vk); plate(c, "THE ANGEL", ax, floorY - 196, "#ffe7a3", 14, vk);
          burst(c, dx, floorY - 70, te, T.hitD, { n: 34, speed: 340, size: 7, color: "#ffb070", seed: 51 }); burst(c, ax, floorY - 70, te, T.hitA, { n: 34, speed: 340, size: 7, color: "#fff2b0", seed: 52 });
          damageNum(c, "CRIT", dx, floorY - 200, te, T.hitD, "#ffd166"); damageNum(c, "CRIT", ax, floorY - 220, te, T.hitA, "#ffd166");
        }
        // you, and the boomerang: out through the Devil, across to the Angel, and home
        const yk = easeOut3(seg(te, T.vs + 0.3, T.vs + 1.0));
        if (yk > 0 && te < T.end + 0.3) {
          const mx = 480, my = floorY + 6;
          shadow(c, mx, my, 90); cube(c, me, mx, my - 8 * bell(te, T.toss - 0.2, T.toss + 0.3), 90 * yk, { eyes: "glow", eyeGlow: 0.6 });
          const bk = seg(te, T.toss, T.back + 0.5);
          if (bk > 0 && bk < 1) { // a loop: out left to the Devil, over to the Angel, back to you
            const pts = [[mx, my - 60], [200, floorY - 80], [480, floorY - 250], [760, floorY - 80], [mx, my - 60]], u = bk * 4, i = Math.min(3, Math.floor(u)), f = ease(u - i);
            const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
            boomerang(c, lerp(x1, x2, f), lerp(y1, y2, f), te * 18, 1.3);
            glowAt(c, lerp(x1, x2, f), lerp(y1, y2, f), 40, "255,220,150", 0.6);
          }
        }
        chapter(c, "III", "HEAVEN", "", te, T.ch3 + 0.4, T.end - 0.2);
        // the end: everyone online on the clouds, and the title
        const ek = seg(te, T.end, T.end + 0.6);
        if (ek > 0) {
          c.fillStyle = `rgba(255,252,240,${0.45 * ek})`; c.fillRect(0, 0, W, H);
          const n = Math.min(team.length, 10), row = (i) => 480 + (i - (n - 1) / 2) * 76;
          for (let i = 0; i < n; i++) { shadow(c, row(i), 425, 56); cube(c, team[i], row(i), 425 - 6 * Math.abs(Math.sin(te * 4 + i)), 56, { eyes: "glow", eyeGlow: 0.5, alpha: ek }); }
          title(c, "ASCENSION", 480, 170, 86, ek, { top: "#ffffff", bottom: "#ffd166", glow: "rgba(255,230,150,.95)" });
          const sa = seg(te, T.end + 0.4, T.end + 0.9);
          c.save(); c.globalAlpha *= sa * 0.75; c.fillStyle = "#1b2240"; rrect(c, 120, 442, 720, 44, 22); c.fill(); c.restore();
          const rest = team.slice(1).map((p) => p.name).slice(0, 12); if (S.spec.more) rest.push(`and ${S.spec.more} more`);
          if (rest.length) rollCall(c, `${me.name}, with `, rest, 480, 466, 700, seg(te, T.end + 0.9, T.end + 1.3), "#fff6dc");
          else subtitle(c, me.name, 480, 464, 18, seg(te, T.end + 0.9, T.end + 1.3), "#fff6dc");
        }
      }
      c.restore();
      finish(c, te, real, dur, S, { flashes: [[T.crash, 0.5], [T.shatter, 0.6], [T.reform, 0.4], [T.open, 0.7], [T.end, 0.6]] });
    },
  };
}
// ---- the player --------------------------------------------------------------------------------
function sceneFor(kind) {
  if (kind === "king") return sceneKing(false);
  if (kind === "kingAsleep") return sceneKing(true);
  if (kind === "release") return sceneRelease();
  if (kind === "ascension") return sceneAscension();
  if (kind === "blackbeard") return sceneSeaBattle();
  if (BOSS[kind]) return sceneBossFight(kind);
  if (kind === "swordOfLife") return sceneSwordOfLife();
  if (kind === "swordOfDeath") return sceneSwordOfDeath();
  if (kind === "godComplex") return sceneGodComplex();
  if (kind === "dictator") return sceneDictator();
  if (kind === "theOne") return sceneTheOne();
  return null;
}
export const CINEMA_KINDS = Object.freeze(Object.keys(CINEMA_MS));
export function cinemaSkippable(kind) { return !CINEMA_UNSKIPPABLE.includes(kind); }

// Plays one cinematic full screen. spec = the server's message (kind, team, king, killer, who, prev...).
// Returns { stop }. onDone(skipped) runs once, when it ends or is skipped.
export function startCinema({ spec, onDone, onSkip, speed = 1 }) {
  const scene = sceneFor(spec.kind);
  if (!scene) { onDone?.(false); return { stop() {} }; }
  const dur = (CINEMA_MS[spec.kind] || 12000) / 1000, clock = makeClock(scene.slows || []);
  const reduce = !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const skippable = cinemaSkippable(spec.kind);
  const wrap = document.createElement("div"); wrap.id = "cinema";
  wrap.innerHTML = `<canvas></canvas>${skippable ? `<button type="button" class="cineSkip">Skip ›</button>` : `<span class="cineLock">${spec.kind === "release" ? "Update 50" : ""}</span>`}`;
  document.body.appendChild(wrap);
  const cv = wrap.querySelector("canvas"), c = cv.getContext("2d");
  const S = { spec, reduce };
  const t0 = performance.now();
  const cues = (scene.cues || []).filter((q) => Number.isFinite(q[0])).sort((a, b) => a[0] - b[0]);
  let raf = 0, stopped = false, cueAt = 0, dropped = false;
  audio.filmStart(spec.kind);
  const end = (skipped) => {
    if (stopped) return; stopped = true; cancelAnimationFrame(raf); audio.filmEnd();
    removeEventListener("keydown", onKey, true); wrap.remove();
    onDone?.(skipped);
  };
  const skip = () => { if (!skippable) return; onSkip?.(); end(true); };
  const onKey = (e) => { if (e.key === "Escape" && skippable) { e.preventDefault(); e.stopPropagation(); skip(); } else if (!e.metaKey && !e.ctrlKey) e.stopPropagation(); };
  addEventListener("keydown", onKey, true);
  wrap.querySelector(".cineSkip")?.addEventListener("click", skip);
  const frame = () => {
    if (stopped) return;
    const real = (performance.now() - t0) / 1000 * speed;
    if (real >= dur) return end(false);
    const dpr = Math.min(2, devicePixelRatio || 1), cw = Math.floor(innerWidth * dpr), ch = Math.floor(innerHeight * dpr);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    const k = Math.min(cw / W, ch / H);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
    c.fillStyle = "#000"; c.fillRect(0, 0, cw, ch);
    c.setTransform(k, 0, 0, k, (cw - W * k) / 2, (ch - H * k) / 2);
    c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();
    const te = clock(real);
    while (cueAt < cues.length && cues[cueAt][0] <= te) { const name = cues[cueAt++][1]; if (name === "drop") dropped = true; audio.filmCue(name); }
    if (!dropped && real > 2.4) { dropped = true; audio.filmCue("drop"); } // a film without its own drop still gets the beat
    try { scene.draw(c, te, real, dur, S); } catch (err) { console.warn("cinema frame failed:", err); }
    c.restore();
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return { stop: () => end(true), skippable };
}
// For tools: when each sound cue fires, in real seconds (slow motion included), the same way startCinema fires them.
export function _filmTimeline(spec) {
  const scene = sceneFor(spec.kind); if (!scene) return null;
  const dur = (CINEMA_MS[spec.kind] || 12000) / 1000, clock = makeClock(scene.slows || []);
  const cues = (scene.cues || []).filter((q) => Number.isFinite(q[0])).sort((a, b) => a[0] - b[0]), out = [];
  let at = 0, dropped = false;
  for (let real = 0; real < dur; real += 1 / 240) { const te = clock(real); while (at < cues.length && cues[at][0] <= te) { const nm = cues[at++][1]; if (nm === "drop") dropped = true; out.push([real, nm]); } if (!dropped && real > 2.4) { dropped = true; out.push([real, "drop"]); } }
  return { dur, cues: out };
}
// For tools: draw a single frame of a scene at a given real time onto a 960x540 context.
export function renderCinemaFrame(c, spec, real) {
  const scene = sceneFor(spec.kind); if (!scene) return;
  const dur = (CINEMA_MS[spec.kind] || 12000) / 1000;
  scene.draw(c, makeClock(scene.slows || [])(real), real, dur, { spec, reduce: false });
}

// ---- anime toolkit --------------------------------------------------------------------------------
// Focus lines: thin wedges from the edges towards a clear centre. They turn slowly (no flicker).
function focusLines(c, cx, cy, a, o = {}) {
  if (a <= 0) return;
  const { n = 70, inner = 170, color = "255,255,255", seed = 7, spin = 0 } = o;
  const R = rng(seed), far = Math.hypot(W, H);
  c.save(); c.globalAlpha = a;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TAU + (R() - 0.5) * 0.05 + spin, w = 0.004 + R() * 0.012, r0 = inner * (0.8 + R() * 0.9);
    c.fillStyle = `rgba(${color},${0.35 + R() * 0.55})`;
    c.beginPath(); c.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    c.lineTo(cx + Math.cos(ang - w) * far, cy + Math.sin(ang - w) * far); c.lineTo(cx + Math.cos(ang + w) * far, cy + Math.sin(ang + w) * far); c.closePath(); c.fill();
  }
  c.restore();
}
// A flat colour background with streaks rushing past (the charge, dashes).
function speedBg(c, te, colA, colB, dir = 1, vertical = false) {
  const g = vertical ? c.createLinearGradient(0, 0, 0, H) : c.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, colA); g.addColorStop(1, colB); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const R = rng(19);
  c.save(); c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 46; i++) {
    const pos = R() * (vertical ? W : H), len = 160 + R() * 420, sp = 1800 + R() * 1600, th = 1 + R() * 3.5;
    const run = ((te * sp + R() * 3000) % ((vertical ? H : W) + len * 2)) - len;
    c.fillStyle = `rgba(255,255,255,${0.15 + R() * 0.35})`;
    if (vertical) c.fillRect(pos, dir > 0 ? run : H - run, th, len); else c.fillRect(dir > 0 ? W - run : run, pos, len, th);
  }
  c.restore();
}
// One bright cut across the whole frame, opening then fading.
function slashStreak(c, k, x0, y0, x1, y1, color = "255,255,255", w = 10) {
  if (k <= 0 || k >= 1) return;
  const open = easeOut3(clamp(k / 0.35)), fade = 1 - seg(k, 0.35, 1);
  const mx = lerp(x0, x1, open), my = lerp(y0, y1, open);
  c.save(); c.globalCompositeOperation = "lighter"; c.lineCap = "round";
  c.strokeStyle = `rgba(${color},${0.35 * fade})`; c.lineWidth = w * 4; c.beginPath(); c.moveTo(x0, y0); c.lineTo(mx, my); c.stroke();
  c.strokeStyle = `rgba(255,255,255,${fade})`; c.lineWidth = w * (0.4 + 0.6 * fade); c.beginPath(); c.moveTo(x0, y0); c.lineTo(mx, my); c.stroke();
  c.restore();
}
// A light streak across something shiny (eyes, a blade).
function glint(c, x, y, len, k, color = "255,255,255") {
  if (k <= 0 || k >= 1) return;
  const a = Math.sin(k * Math.PI);
  c.save(); c.globalCompositeOperation = "lighter";
  const g = c.createLinearGradient(x - len, y, x + len, y); g.addColorStop(0, `rgba(${color},0)`); g.addColorStop(0.5, `rgba(${color},${a})`); g.addColorStop(1, `rgba(${color},0)`);
  c.fillStyle = g; c.fillRect(x - len, y - 2.5, len * 2, 5);
  c.translate(x, y); c.rotate(Math.PI / 4); c.fillStyle = `rgba(${color},${a})`; c.fillRect(-2, -len * 0.18, 4, len * 0.36); c.rotate(Math.PI / 2); c.fillRect(-2, -len * 0.18, 4, len * 0.36);
  c.restore();
}
// Anime-style name card: a bar, a big name, a small line under it.
function nameCard(c, name, sub, k, color = "#ffd04a", x = 60, y = H - 120) {
  if (k <= 0) return;
  const inK = easeOut3(clamp(k / 0.3)), out = seg(k, 0.85, 1);
  c.save(); c.globalAlpha = 1 - out; c.translate(lerp(-60, 0, inK), 0);
  c.fillStyle = color; c.fillRect(x, y - 54, 6, 76);
  c.font = `900 46px ${FONT}`; c.textAlign = "left"; c.textBaseline = "alphabetic";
  if (c.letterSpacing !== undefined) c.letterSpacing = "3px";
  c.lineWidth = 6; c.strokeStyle = "rgba(0,0,0,.85)"; c.strokeText(name, x + 20, y - 8); c.fillStyle = "#fff"; c.fillText(name, x + 20, y - 8);
  if (c.letterSpacing !== undefined) c.letterSpacing = "1px";
  c.font = `700 18px ${FONT}`; c.lineWidth = 4; c.strokeText(sub, x + 22, y + 18); c.fillStyle = color; c.fillText(sub, x + 22, y + 18);
  c.restore();
}
// A slanted panel (split screen): clip to a quad and draw into it.
function panel(c, quad, k, fn) {
  if (k <= 0) return;
  const slide = easeOut3(clamp(k));
  c.save(); c.translate((1 - slide) * 140, 0); c.globalAlpha *= clamp(k * 2);
  c.beginPath(); c.moveTo(quad[0][0], quad[0][1]); for (let i = 1; i < 4; i++) c.lineTo(quad[i][0], quad[i][1]); c.closePath();
  c.save(); c.clip(); fn(); c.restore();
  c.lineWidth = 8; c.strokeStyle = "#0b0b0f"; c.stroke(); c.lineWidth = 2; c.strokeStyle = "rgba(255,255,255,.5)"; c.stroke();
  c.restore();
}
// A huge face filling the frame (real skin and all).
function faceShot(c, who, te, lt, o = {}) {
  const { bg = ["#1a1030", "#3a1a40"], lines = "255,255,255", eyes = "open", eyeGlow = 0, zoom = [1, 1.08], dur = 0.8, y = 0.47, size = 640, fx = 0, fy = 0.1, glintAt = 0.35 } = o;
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, bg[0]); g.addColorStop(1, bg[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
  focusLines(c, W / 2, H * 0.45, 0.75, { color: lines, inner: 260, spin: te * 0.05, seed: hash(who?.name || "x") % 97 });
  const z = lerp(zoom[0], zoom[1], ease(clamp(lt / dur)));
  const s = size * z;
  cube(c, who, W / 2, H * y + s * 0.5, s, { fx, fy, eyes, eyeGlow });
  const eyeY = H * y + s * 0.5 - s * 0.52 + fy * s * 0.13;
  glint(c, W / 2 - s * 0.14, eyeY, s * 0.22, seg(lt, glintAt, glintAt + 0.3));
  glint(c, W / 2 + s * 0.14, eyeY, s * 0.22, seg(lt, glintAt + 0.04, glintAt + 0.34));
}
// The impact frame: a dark still with bright outlines, held for a moment (dark, never a white flash).
function impactFrame(c, drawSilhouettes, color = "255,70,60") {
  c.fillStyle = "#06040a"; c.fillRect(0, 0, W, H);
  focusLines(c, W / 2, H / 2, 0.9, { color, inner: 90, n: 90, seed: 3 });
  drawSilhouettes();
}

// ---- boss defeat, shot by shot ---------------------------------------------------------------------
// 2.5D for the side-on shots: floor lines running off to a vanishing point, and a dark foreground layer
// that slides past faster than everything else.
function bossFloor(c, kind) {
  if (kind === "blackbeard") return;
  const col = { worldbreaker: "255,170,90", warden: "190,130,255", you: "57,217,138" }[kind] || "255,255,255", vx = 480, vy = GROUND - 520;
  c.save(); c.beginPath(); c.rect(-1500, GROUND - 16, 4500, 600); c.clip(); c.strokeStyle = `rgba(${col},.13)`; c.lineWidth = 2;
  for (let x = -1400; x <= 2400; x += 110) { c.beginPath(); c.moveTo(vx + (x - vx) * 0.25, GROUND - 16); c.lineTo(vx + (x - vx) * 2.2, GROUND + 520); c.stroke(); }
  for (let k = 0, y = GROUND - 4; k < 7; k++, y += 10 * Math.pow(1.7, k)) { c.beginPath(); c.moveTo(-1500, y); c.lineTo(3000, y); c.stroke(); }
  c.restore();
}
function bossFore(c, kind, te, cam, sh) {
  const col = { worldbreaker: "#120a05", warden: "#0a0612", you: "#010804" }[kind] || "#050505";
  layer(c, cam, sh, 1.55, () => {
    c.fillStyle = col;
    for (const [x, w, h] of [[-260, 220, 260], [40, 90, 120], [880, 160, 220], [1220, 260, 300]]) {
      c.beginPath(); c.moveTo(x - w / 2, H + 200); c.lineTo(x - w * 0.3, H + 200 - h); c.lineTo(x + w * 0.1, H + 200 - h - 40); c.lineTo(x + w / 2, H + 200); c.closePath(); c.fill();
    }
  });
}
function bossStage(c, kind, te, cam, sh, sink = 0) {
  if (kind === "worldbreaker") bgArena(c, te, cam, sh);
  else if (kind === "warden") bgCave(c, te, cam, sh);
  else if (kind === "blackbeard") bgStorm(c, te, cam, sh);
  else bgNull(c, te, cam, sh, 0.5);
  c.save(); applyCam(c, cam, sh);
  if (kind === "worldbreaker") { floorStone(c); motes(c, te, { n: 40, color: "255,160,70", y0: GROUND, rise: 420 }); }
  else if (kind === "warden") floorStone(c, "#2c1d40", "#0e0818", "rgba(180,110,255,.18)");
  else if (kind === "blackbeard") {
    c.save(); c.translate(700, GROUND); c.rotate(-0.06 * sink); c.translate(-700, -GROUND + 40 * sink);
    for (const mx of [260, 980]) { c.fillStyle = "#3a2618"; c.fillRect(mx, GROUND - 520, 18, 520); c.fillStyle = "#151216"; c.beginPath(); c.moveTo(mx + 18, GROUND - 500); c.quadraticCurveTo(mx + 170, GROUND - 400, mx + 18, GROUND - 230); c.fill(); }
    c.fillStyle = "#111"; c.fillRect(270, GROUND - 560, 70, 44); c.fillStyle = "#e8e2d4"; c.beginPath(); c.arc(305, GROUND - 540, 9, 0, TAU); c.fill();
    const g = c.createLinearGradient(0, GROUND - 16, 0, GROUND + 120); g.addColorStop(0, "#6a4628"); g.addColorStop(1, "#2a1a0e");
    c.fillStyle = g; c.fillRect(-600, GROUND - 16, 2200, 260); c.strokeStyle = "rgba(0,0,0,.35)"; c.lineWidth = 2; for (let y = GROUND - 16; y < GROUND + 240; y += 22) { c.beginPath(); c.moveTo(-600, y); c.lineTo(1600, y); c.stroke(); }
    c.fillStyle = "#4a2e18"; c.fillRect(-600, GROUND - 60, 2200, 16);
    c.restore();
  } else floorStone(c, "#06140d", "#010503", "rgba(57,217,138,.2)");
}
