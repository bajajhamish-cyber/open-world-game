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
function makeClock(slows) {
  const list = [...slows].sort((a, b) => a[0] - b[0]);
  return (real) => {
    let te = 0, r = real;
    for (const [a, b, rate] of list) {
      const L = a - te;
      if (r <= L) return te + r;
      r -= L; te = a;
      const Ls = (b - a) / rate;
      if (r <= Ls) return te + r * rate;
      r -= Ls; te = b;
    }
    return te + r;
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
  const { glow = null, blade = "#e9eef2", edge = "#9fb0bc", len = 1.5, alpha = 1 } = o;
  const hand = s * 0.5, bl = s * len, t = s * 0.06;
  const hx = shx + Math.cos(ang) * hand, hy = shy + Math.sin(ang) * hand;
  c.save(); c.globalAlpha *= alpha;
  c.lineCap = "butt"; c.lineWidth = s * 0.06; c.strokeStyle = "rgba(60,40,25,.85)";
  c.beginPath(); c.moveTo(shx, shy); c.lineTo(hx, hy); c.stroke();
  c.translate(hx, hy); c.rotate(ang);
  if (glow) {
    c.save(); c.globalCompositeOperation = "lighter"; c.shadowColor = glow; c.shadowBlur = s * 0.4;
    c.fillStyle = glow; c.globalAlpha *= 0.55; c.fillRect(s * 0.06, -t * 2.4, bl + s * 0.1, t * 4.8); c.restore();
  }
  c.fillStyle = blade; c.fillRect(s * 0.06, -t, bl, t * 2);
  c.fillStyle = edge; c.fillRect(s * 0.06, -t * 0.28, bl, t * 0.56);
  c.fillStyle = blade; c.beginPath(); c.moveTo(s * 0.06 + bl, -t); c.lineTo(s * 0.06 + bl + s * 0.16, 0); c.lineTo(s * 0.06 + bl, t); c.closePath(); c.fill();
  c.fillStyle = "#8a6a3b"; c.fillRect(s * 0.03, -s * 0.15, s * 0.055, s * 0.3);
  c.fillStyle = "#f1c9a0"; c.fillRect(-s * 0.11, -s * 0.11, s * 0.22, s * 0.22);
  c.lineWidth = 2; c.strokeStyle = "rgba(0,0,0,.6)"; c.strokeRect(-s * 0.11, -s * 0.11, s * 0.22, s * 0.22);
  c.restore();
  return { tipX: hx + Math.cos(ang) * (bl + s * 0.2), tipY: hy + Math.sin(ang) * (bl + s * 0.2) };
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
  const T = { walk: 0.6, face: 2.2, c1: 3.2, c2: 4.1, c3: 4.8, leap: 5.4, slam: 6.0, roll: 5.7, dash: 6.95, kneel: 7.4, turn: 8.0, jump: 8.6, hit: 9.5, pop: 9.7, land: 10.5, crownLand: 10.6, walk2: 11.0, kneel2: 11.9, pick: 12.3, stand: 12.7, raise: 13.0, on: 13.8, title: 14.3 };
  const slows = [[6.8, 7.1, 0.35], [8.95, 9.35, 0.3], [T.hit, T.hit + 0.05, 0.1]];
  const shakes = [[T.c1, 7, 0.4], [T.c2, 7, 0.4], [T.c3, 9, 0.4], [T.slam, 13, 0.6], [T.dash, 8, 0.4], [T.hit, 18, 0.9], [T.on, 7, 0.8]];
  const flashes = [[T.c3, 0.18], [T.hit, 0.42], [T.on, 0.3]];
  const cam = [[0, 480, 300, 1.0], [T.face - 0.3, 480, 300, 1.0], [T.face + 0.3, 480, 330, 1.35], [T.c1 - 0.2, 480, 320, 1.15], [T.c3 + 0.2, 480, 330, 1.3], [T.slam, 480, 290, 1.0], [T.dash, 480, 320, 1.2], [T.turn, 400, 320, 1.05],
    [T.jump + 0.3, 420, 220, 1.1], [T.hit, 440, 300, 1.45], [T.land, 480, 300, 1.05], [T.kneel2, 510, 350, 1.4], [T.raise, 505, 320, 1.45], [T.on - 0.05, 512, 352, 1.85], [T.on + 0.9, 512, 376, 2.25], [T.title + 1.2, 500, 315, 1.15]];
  return {
    slows,
    draw(c, te, real, dur, S) {
      const K = S.spec.killer || { name: "Challenger" }, Q = S.spec.king || { name: "The King" }, s = 76;
      // hard cuts to close-ups: the versus screen, the challenger's eyes before the plunge, the crown landing
      if (te >= 1.6 && te < 2.9) { versusShot(c, K, Q, te - 1.6, te); finish(c, te, real, dur, S); return; }
      if (te >= 8.88 && te < 9.18) { faceShot(c, K, te, te - 8.88, { bg: ["#2a0606", "#8a1a1a"], eyes: "narrow", eyeGlow: 1, dur: 0.3, glintAt: 0.05, lines: "255,230,200" }); finish(c, te, real, dur, S); return; }
      if (te >= T.crownLand - 0.02 && te < T.crownLand + 0.5) { crownShot(c, te - T.crownLand + 0.02, te); finish(c, te, real, dur, S); return; }
      const sh = shakeAt(te, shakes, S.reduce), cm = camAt(cam, te);
      bgThrone(c, te, cm, sh);
      c.save(); applyCam(c, cm, sh); floorThrone(c);
      // ---- challenger (k) and King (q)
      let kx = lerp(-120, 300, ease(seg(te, T.walk, T.face))), kfoot = GROUND, kang = 0.5, kt = 0, ksy = 1, kfx = 1, kslash = 0, kroll = 0;
      let qx = 660, qfoot = GROUND, qang = Math.PI - 0.5, qt = 0, qsy = 1, qalpha = 1, qfx = -1, qslash = 0;
      if (te < T.walk + 1.4) kfoot -= Math.abs(Math.sin(te * 9)) * 6 * (te > T.walk ? 1 : 0);
      const clash = (tc, k) => { // both meet in the middle, blades crossing, then spring apart
        const inK = seg(te, tc - 0.3, tc), outK = seg(te, tc, tc + 0.35);
        if (te < tc - 0.3 || te > tc + 0.5) return;
        kx = lerp(300, 440, easeIn(inK)) - 120 * easeOut(outK) * (te >= tc ? 1 : 0); qx = lerp(660, 520, easeIn(inK)) + 120 * easeOut(outK) * (te >= tc ? 1 : 0);
        kang = te < tc ? lerp(-1.2, -0.3, easeIn(inK)) : -0.3; qang = te < tc ? lerp(Math.PI + 1.2, Math.PI + 0.3, easeIn(inK)) : Math.PI + 0.3;
        kslash = seg(te, tc - 0.12, tc + 0.25) * k; qslash = kslash;
      };
      clash(T.c1, 1); clash(T.c2, 1); clash(T.c3, 1);
      // the King leaps and slams; the challenger rolls under him to the other side
      if (te >= T.leap - 0.2 && te < T.slam + 0.4) { const up = seg(te, T.leap, T.slam); qx = lerp(660, 420, ease(up)); qfoot = GROUND - Math.sin(up * Math.PI) * 170; qang = lerp(Math.PI + 1.4, Math.PI - 0.2, easeIn(up)) ; if (te >= T.slam) { qfoot = GROUND; qsy = 1 - 0.12 * bell(te, T.slam, T.slam + 0.3); } }
      if (te >= T.roll) { const r = seg(te, T.roll, T.roll + 0.55); kroll = r < 1 ? r * TAU : 0; kx = lerp(300, 760, ease(r)); kfx = te > T.roll + 0.55 ? -1 : 1; ksy = r > 0 && r < 1 ? 0.8 : 1; }
      if (te >= T.slam + 0.4) qx = 420;
      // dash-through: the challenger cuts across the King
      if (te >= T.dash - 0.25) { const d = seg(te, T.dash - 0.25, T.dash + 0.15); kx = lerp(760, 170, easeIn(d)); kang = lerp(Math.PI + 1.3, Math.PI - 0.6, easeIn(d)); kfx = -1; kslash = te < T.dash + 0.4 ? seg(te, T.dash - 0.1, T.dash + 0.35) : 0; }
      if (te >= T.dash) { qt = 0.18 * bell(te, T.dash, T.dash + 0.4); }
      if (te >= T.kneel) { qsy = 1 - 0.2 * ease(seg(te, T.kneel, T.kneel + 0.4)); qt = 0.08; qang = Math.PI - 1.0; }
      // turn, run back, leap over and drive the sword down
      if (te >= T.turn) { kfx = 1; kx = lerp(170, 300, ease(seg(te, T.turn, T.jump))); kang = 0.4; }
      if (te >= T.jump) { const k = seg(te, T.jump, 9.1); kx = lerp(300, 420, easeOut(k)); kfoot = lerp(GROUND, GROUND - 300, easeOut3(k)); kang = lerp(0.4, -Math.PI / 2, easeOut(seg(te, T.jump, T.jump + 0.3))); }
      if (te >= 9.05) kang = lerp(-Math.PI / 2, Math.PI / 2, ease(seg(te, 9.05, 9.3)));
      if (te >= 9.3) kfoot = lerp(GROUND - 300, GROUND - s * qsy + 6, easeIn(seg(te, 9.3, T.hit)));
      if (te >= T.hit) { kfoot = GROUND - s * qsy + 6; kang = Math.PI / 2; qalpha = 1 - ease(seg(te, T.hit + 0.25, T.land)); }
      if (te >= T.hit + 0.6) kfoot = lerp(GROUND - s * qsy + 6, GROUND, easeIn(seg(te, T.hit + 0.6, T.land)));
      if (te >= T.land) { kang = lerp(Math.PI / 2, 0.5, ease(seg(te, T.land, T.land + 0.4))); ksy = 1 - 0.18 * bell(te, T.land, T.land + 0.35); }
      // walk to the crown, kneel, pick it up, put it on
      let crownX = 420, crownY = GROUND - s - s * 0.16, crownRot = 0, crownHeld = false;
      if (te >= T.pop) { const k = te - T.pop; const fall = seg(te, T.pop, T.crownLand); crownX = lerp(420, 560, fall); crownY = lerp(GROUND - s * 1.2, GROUND - 10, fall) - Math.sin(fall * Math.PI) * 260; crownRot = k * 9; }
      if (te >= T.crownLand) { const b = seg(te, T.crownLand, T.crownLand + 0.4); crownX = 560; crownY = GROUND - 10 - Math.sin(b * Math.PI) * 30 * (1 - b); crownRot = lerp(0.6, 0.28, ease(b)); }
      if (te >= T.walk2) { kx = lerp(420, 512, ease(seg(te, T.walk2, T.kneel2))); kfoot = GROUND - (te < T.kneel2 ? Math.abs(Math.sin(te * 8)) * 4 : 0); }
      if (te >= T.kneel2) { ksy = 1 - 0.22 * ease(seg(te, T.kneel2, T.pick)) + 0.22 * ease(seg(te, T.pick + 0.1, T.stand)); kfx = 0.5; }
      let raise = 0;
      if (te >= T.pick) { crownHeld = true; raise = ease(seg(te, T.raise, T.raise + 0.5)); const settle = ease(seg(te, T.raise + 0.5, T.on)); crownX = lerp(kx + 30, kx, raise); crownY = lerp(GROUND - s * 0.6, kfoot - s - 78, raise); crownY = lerp(crownY, kfoot - s - s * 0.16, settle); crownRot = lerp(0.28, 0, raise); if (te < T.raise) { crownX = lerp(560, kx + 30, ease(seg(te, T.pick, T.stand))); crownY = lerp(GROUND - 10, GROUND - s * 0.6, ease(seg(te, T.pick, T.stand))); } }
      const eyeGlow = ease(seg(te, T.on, T.on + 0.6));
      const kStab = te >= 9.05 && te < T.land + 0.1;
      const kshX = kx + (kStab ? 0 : kfx * s * 0.28), kshY = kfoot - s * (kStab ? 0.12 : 0.5);
      const bladeIn = kStab && te >= T.hit && qalpha > 0.01; // through the King: drawn behind them
      if (bladeIn) sword(c, kshX, kshY, kang, s, { glow: "#ffe08a" });
      // ---- draw King
      if (qalpha > 0.01) {
        shadow(c, qx, GROUND, s, GROUND - qfoot, qalpha);
        kingCube(c, Q, qx, qfoot, s, te, { fx: qfx, fy: 0.05, tilt: qt, sy: qsy, alpha: qalpha, crownOn: te < T.pop, eyes: te >= T.hit ? "closed" : "open" });
        if (te < T.hit) { slashArc(c, qx - s * 0.28, qfoot - s * 0.5, s * 1.7, Math.PI + 1.2, Math.PI - 0.6, qslash, "#ffe9b0"); sword(c, qx - s * 0.28, qfoot - s * 0.5, qang, s, { glow: "rgba(255,210,120,.8)" }); }
        plate(c, `👑 ${Q.name}`, qx, qfoot - s * qsy - 34, "#ffd04a", 14, seg(te, 0.8, 1.2) * (1 - seg(te, T.c1 - 0.3, T.c1)));
      }
      if (te >= T.hit && te < T.land + 0.6) { burst(c, 420, GROUND - s * 0.6, te, T.hit + 0.25, { n: 80, speed: 240, life: 1.5, size: 6, color: "#ffd889", gravity: -120, seed: 21 }); }
      if (te >= T.on) { // behind the new King: rays, glow and rising light
        rays(c, kx, kfoot - s * 0.8, 0.85 * ease(seg(te, T.on, T.on + 0.5)) * (0.75 + 0.25 * Math.sin(te * 2)), { spin: te * 0.12, len: 760, n: 18 });
        glowAt(c, kx, kfoot - s * 0.5, 240, "255,200,80", 0.3 * eyeGlow);
        motes(c, te, { n: 60, color: "255,214,110", x0: kx - 160, x1: kx + 160, y0: GROUND, rise: 320, size: 4, a: eyeGlow });
      }
      burst(c, kx, kfoot - s * 0.5, te, T.on, { n: 60, speed: 520, life: 1.3, size: 7, color: "#ffd04a", gravity: 120, seed: 31 });
      // ---- draw challenger
      shadow(c, kx, GROUND, s, GROUND - kfoot);
      if (kStab && !bladeIn) sword(c, kshX, kshY, kang, s, { glow: "#ffe08a" });
      if (bladeIn) glowAt(c, qx, GROUND - s * qsy, 50, "255,224,140", 0.7 * qalpha);
      c.save(); c.translate(kx, kfoot - s * 0.5); c.rotate(kroll); c.translate(-kx, -(kfoot - s * 0.5));
      cube(c, K, kx, kfoot, s, { fx: kfx, fy: kStab ? 1 : te >= T.kneel2 && te < T.stand ? 0.8 : 0.05, sy: ksy, tilt: kt, eyes: te >= T.on ? "glow" : "open", eyeGlow });
      c.restore();
      if (!kStab && te < T.kneel2) { slashArc(c, kshX, kshY, s * 1.7, kfx > 0 ? -1.2 : Math.PI + 1.2, kfx > 0 ? 0.6 : Math.PI - 0.6, kslash, "#fffaf0"); sword(c, kshX, kshY, kang, s, { glow: te >= T.dash - 0.25 && te < T.dash + 0.3 ? "#ffffff" : null }); }
      plate(c, K.name, kx, kfoot - s - 34, "#ffffff", 14, seg(te, 1.2, 1.6) * (1 - seg(te, T.c1 - 0.3, T.c1)));
      // clashes: sparks where the blades meet
      for (const tc of [T.c1, T.c2, T.c3]) { burst(c, 480, GROUND - s * 0.62, te, tc, { n: 30, speed: 380, life: 0.6, size: 6, seed: Math.round(tc * 10) }); ring(c, 480, GROUND - s * 0.6, te, tc, { r: 140, squash: 1, width: 6 }); }
      ring(c, 420, GROUND, te, T.slam, { r: 520, width: 16 }); burst(c, 420, GROUND, te, T.slam, { n: 30, speed: 340, gravity: 600, color: "#a08f86", glow: false, size: 9, seed: 6 });
      // the plunge
      ring(c, 420, GROUND - s * 0.9, te, T.hit, { r: 480, width: 18, squash: 0.5 });
      burst(c, 420, GROUND - s, te, T.hit, { n: 70, speed: 600, life: 1.1, size: 8, color: (r) => r > 0.5 ? "#ffe08a" : "#ffffff", gravity: 300, seed: 11 });
      if (te >= T.hit && te < T.hit + 1.4) rays(c, 420, GROUND - s, (1 - seg(te, T.hit + 0.6, T.hit + 1.4)) * 1.1, { spin: te * 0.3, len: 640 });
      // the crown
      if (te >= T.pop && te < T.on) crown(c, crownX, crownY, s * 0.62, crownRot, 1);
      if (te >= T.crownLand && te < T.crownLand + 0.4) burst(c, 560, GROUND - 10, te, T.crownLand, { n: 14, speed: 200, life: 0.5, size: 4, seed: 4 });
      if (te >= T.on) { c.save(); c.translate(kx, kfoot); crown(c, 0, -s - s * 0.16, s * 0.62, 0, 1); c.restore(); }
      ring(c, kx, GROUND, te, T.on, { r: 600, width: 16 });
      c.restore();
      // ---- screen-space
      const dashLines = bell(te, T.dash - 0.25, T.dash + 0.3);
      if (dashLines > 0) speedLines(c, dashLines, -1, 3);
      const jumpK = bell(te, T.jump, T.hit);
      if (jumpK > 0) { c.save(); c.translate(W / 2, H / 2); c.rotate(Math.PI / 2); c.translate(-W / 2, -H / 2); speedLines(c, jumpK * 0.7, 1, 9); c.restore(); }
      title(c, "LONG LIVE THE KING", W / 2, 110, 60, seg(te, T.title, T.title + 0.4));
      title(c, K.name.toUpperCase(), W / 2, H - 112, 44, seg(te, T.title + 0.5, T.title + 0.9), { top: "#ffffff", bottom: "#ffd04a" });
      subtitle(c, `took the crown from ${Q.name}`, W / 2, H - 74, 18, seg(te, T.title + 1.0, T.title + 1.4));
      finish(c, te, real, dur, S, { flashes });
    },
  };
}
function sceneKingAsleep() {
  const T = { walk: 0.9, stance: 3.0, puzzled: 3.6, step: 4.6, p1: 5.2, p2: 5.7, p3: 6.2, roll: 6.4, hello: 6.9, p4: 8.1, mumble: 8.3, shrug: 9.8, lift: 10.6, on: 12.2, title: 12.5 };
  const cam = [[0, 480, 300, 1.0], [T.stance, 470, 300, 1.0], [T.stance + 0.6, 560, 360, 1.5], [T.puzzled + 0.6, 520, 340, 1.3], [T.p1, 560, 370, 1.6], [T.p3 + 0.3, 560, 370, 1.6], [T.hello + 0.3, 520, 350, 1.35], [T.mumble + 0.3, 600, 380, 1.7], [T.shrug, 520, 340, 1.3], [T.lift + 0.6, 500, 330, 1.6], [T.on + 0.2, 480, 372, 2.1], [T.title + 1.2, 500, 315, 1.15]];
  return {
    slows: [],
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
    lines: ["Controls trading, pack prices and shop markups,", "and gets up to 10% of every purchase."], chips: ["TRADING", "PRICES", "10% CUT"] },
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
    sword(c, x, y - s * 0.9, Math.PI / 2, s, { blade: life ? "#e6ffe0" : "#2a0a0e", edge: life ? "#5ed65e" : "#ff3048", glow: life ? "#7dff8a" : "#ff2a3a", len: 1.7 });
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
function sceneRelic(kind) {
  const R = RELIC[kind];
  const T = { item: 2.6, buyer: 5.2, grab: 6.4, show: 7.2 };
  const cam = [[0, 480, 300, 1.0], [T.item, 480, 290, 1.0], [T.buyer - 0.2, 480, 300, 1.15], [T.grab + 0.1, 480, 320, 1.4], [T.show + 0.8, 480, 300, 1.0], [T.show + 5, 480, 300, 1.05]];
  if (kind === "godComplex") cam.push([T.show + 2.4, 480, 280, 1.0]);
  cam.sort((a, b) => a[0] - b[0]);
  const shakes = [[T.grab, 12, 0.7]];
  return {
    slows: [[T.grab - 0.1, T.grab + 0.15, 0.35]],
    draw(c, te, real, dur, S) {
      const who = S.spec.who || { name: "Someone" }, prev = S.spec.prev || "";
      const sh = shakeAt(te, shakes, S.reduce), cm = camAt(cam, te);
      bgRelic(c, te, kind, cm, sh);
      c.save(); applyCam(c, cm, sh);
      const floorCol = kind === "swordOfDeath" ? ["#1e0a0c", "#080304"] : kind === "godComplex" ? ["#fff1cc", "#e8c27a"] : kind === "dictator" ? ["#5a3420", "#241208"] : kind === "theOne" ? ["#2a1d06", "#0c0802"] : ["#5a8f4a", "#2c4d24"];
      floorStone(c, floorCol[0], floorCol[1], "rgba(0,0,0,.15)");
      const IX = 480, s = 80;
      // whoever had it before loses it
      let itemX = IX, itemY = 250 + Math.sin(te * 1.6) * 8, itemA = 1;
      if (prev) {
        const px = 230, pa = 1 - seg(te, 2.4, 3.2);
        if (pa > 0) { shadow(c, px, GROUND, 64); cube(c, { name: prev, hue: 220 }, px, GROUND, 64, { fx: 1, fy: te > 1.8 ? -0.6 : 0, alpha: pa, tilt: -0.3 * seg(te, 1.9, 2.4), tint: "#000", tintA: 0.35 * seg(te, 1.9, 2.4) }); plate(c, prev, px, GROUND - 80, "#cccccc", 12, pa); }
        if (te < 1.9) { itemX = px + 10; itemY = GROUND - 120 + Math.sin(te * 3) * 4; }
        else { const k = ease(seg(te, 1.9, T.item)); itemX = lerp(px + 10, IX, k); itemY = lerp(GROUND - 120, 250, k) - Math.sin(k * Math.PI) * 120; }
        burst(c, px + 10, GROUND - 120, te, 1.9, { n: 30, speed: 260, size: 5, color: `rgb(${R.glow})`, seed: 12 });
        subtitle(c, `Taken from ${prev}`, W / 2, H - 92, 20, bell(te, 1.6, 3.3), "#ddd");
        itemA = seg(te, 0.4, 0.9);
      } else {
        itemA = ease(seg(te, 0.8, T.item));
        motes(c, te, { n: 40, color: R.glow, x0: IX - 200, x1: IX + 200, y0: 420, rise: 240, a: 1 - seg(te, T.item, T.item + 0.6) });
      }
      // the item waits, gathering light
      const charge = seg(te, T.item, T.grab);
      if (te < T.grab) {
        rays(c, itemX, itemY, charge * 0.8, { color: R.glow, spin: te * 0.25, len: 560, n: 16 });
        for (let i = 0; i < 3; i++) ring(c, itemX, itemY, te, T.item + i * 0.9, { r: 220, squash: 1, color: R.glow, width: 5, life: 1.2 });
        drawItem(c, kind, itemX, itemY, 70, te, itemA);
      }
      // the buyer drops in from above and takes it
      if (te >= T.buyer) {
        const land = seg(te, T.buyer, T.buyer + 0.45);
        let foot = lerp(-120, GROUND, easeIn(land)), sy = 1 - 0.2 * bell(te, T.buyer + 0.45, T.buyer + 0.8), scale = 1, rise = 0;
        if (kind === "godComplex" && te >= T.show) { rise = 80 * ease(seg(te, T.show, T.show + 1.6)); scale = 1 + 0.45 * ease(seg(te, T.show, T.show + 1.6)); }
        if (kind === "theOne" && te >= T.show + 0.6) scale = 1 + 1.0 * easeOut3(seg(te, T.show + 0.6, T.show + 1.2));
        if (kind === "dictator" && te >= T.show) { // the throne
          c.save(); c.fillStyle = "#8a1c1c"; c.fillRect(IX - 70, GROUND - 230, 140, 230); c.fillStyle = "#e0b04a"; c.fillRect(IX - 80, GROUND - 240, 160, 16); c.fillRect(IX - 80, GROUND - 90, 160, 14); c.fillRect(IX - 80, GROUND - 240, 14, 240); c.fillRect(IX + 66, GROUND - 240, 14, 240); crown(c, IX, GROUND - 262, 50, 0, 0.6); c.restore();
        }
        const bs = s * scale, bfoot = foot - rise;
        if (kind === "godComplex" && te >= T.show) { const a = seg(te, T.show, T.show + 0.6); c.save(); c.globalCompositeOperation = "lighter"; const g = c.createLinearGradient(IX - 70, 0, IX + 70, 0); g.addColorStop(0, "rgba(255,240,180,0)"); g.addColorStop(0.5, `rgba(255,250,220,${0.7 * a})`); g.addColorStop(1, "rgba(255,240,180,0)"); c.fillStyle = g; c.fillRect(IX - 70, -400, 140, GROUND + 400); c.restore(); }
        if (kind === "theOne" && te >= T.show) { glowAt(c, IX, bfoot - bs * 0.5, bs * 2, "255,214,90", 0.5); for (let i = 0; i < 3; i++) { c.save(); c.translate(IX, bfoot - bs * 0.5); c.rotate(te * (1 + i * 0.4)); c.strokeStyle = "rgba(255,214,90,.8)"; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, bs * (0.9 + i * 0.25), bs * 0.3, 0, 0, TAU); c.stroke(); c.restore(); } }
        shadow(c, IX, GROUND, bs, GROUND - bfoot);
        const held = te >= T.grab;
        const handAng = kind === "swordOfLife" || kind === "swordOfDeath" ? lerp(0.5, -1.3, ease(seg(te, T.grab, T.grab + 0.5))) : -1.3;
        cube(c, who, IX, bfoot, bs, { fx: 0, fy: held ? -0.3 : -1, sy: kind === "dictator" && te >= T.show ? 0.92 : sy, eyes: kind === "theOne" || kind === "godComplex" ? (held ? "glow" : "open") : "open", eyeGlow: held ? ease(seg(te, T.grab, T.grab + 0.6)) : 0 });
        if (held) {
          if (kind === "swordOfLife" || kind === "swordOfDeath") {
            const life = kind === "swordOfLife";
            sword(c, IX + bs * 0.28, bfoot - bs * 0.5, handAng + (te >= T.show + 1.1 && !life ? lerp(0, 2.2, ease(seg(te, T.show + 1.0, T.show + 1.25))) * bell(te, T.show + 1.0, T.show + 1.6) : 0), bs, { blade: life ? "#e6ffe0" : "#2a0a0e", edge: life ? "#5ed65e" : "#ff3048", glow: life ? "#7dff8a" : "#ff2a3a", len: 1.7 });
          } else if (kind === "godComplex") drawItem(c, kind, IX, bfoot - bs - 26, 44 * scale, te, 1, false);
          else if (kind === "dictator") drawItem(c, kind, IX + bs * 0.62, bfoot - bs * 0.35, 54, te);
        }
        if (te >= T.grab + 0.4) plate(c, who.name, IX, bfoot - bs - (kind === "godComplex" ? 64 : 22), `rgb(${R.glow})`, 15, seg(te, T.grab + 0.4, T.grab + 0.8) * (kind === "godComplex" ? 1 - seg(te, T.show + 0.4, T.show + 0.8) : 1));
      }
      ring(c, IX, GROUND, te, T.grab, { r: 620, color: R.glow, width: 18 });
      burst(c, IX, 300, te, T.grab, { n: 90, speed: 560, life: 1.2, size: 8, color: (r) => r > 0.5 ? `rgb(${R.glow})` : "#ffffff", gravity: 140, seed: 3 });
      if (te >= T.grab) rays(c, IX, 300, 0.7 * (1 - seg(te, T.grab + 0.4, T.show + 1.2)), { color: R.glow, spin: te * 0.2, len: 700 });
      // what it does
      if (kind === "swordOfLife") { // three wanderers rise as allies and salute
        for (let i = 0; i < 3; i++) { const t0 = T.show + 0.4 + i * 0.35, x = [250, 700, 790][i], up = ease(seg(te, t0, t0 + 0.7)); if (up <= 0) continue; glowAt(c, x, GROUND - 30, 90, "125,255,140", 0.4 * up); cube(c, { name: "Ally", hue: 120 }, x, GROUND + 60 * (1 - up), 56, { fx: x < IX ? 1 : -1, alpha: up, tint: "#6aff7a", tintA: 0.35, tilt: (x < IX ? 0.25 : -0.25) * bell(te, t0 + 1.0, t0 + 2.2) }); burst(c, x, GROUND - 20, te, t0, { n: 20, speed: 160, size: 5, color: "#9dff9d", gravity: -80, seed: 70 + i }); }
      } else if (kind === "swordOfDeath") { // a victim takes the hit and the respawn clock doubles
        const vx = 700, hit = T.show + 1.15, gone = seg(te, hit, hit + 0.9);
        if (te >= T.show && gone < 1) { cube(c, { name: "Victim", hue: 200 }, vx, GROUND, 60, { fx: -1, eyes: te >= hit ? "x" : "open", alpha: 1 - gone, tilt: 0.6 * easeOut(gone) }); }
        burst(c, vx, GROUND - 30, te, hit, { n: 40, speed: 300, size: 6, color: "#ff3048", seed: 66 });
        if (te >= hit + 0.3) { const k = seg(te, hit + 0.3, hit + 0.9); c.save(); c.translate(vx, GROUND - 150); c.globalAlpha = k; c.strokeStyle = "#ff6070"; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 34, 0, TAU); c.stroke(); c.rotate(te * 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -26); c.stroke(); c.restore(); }
      } else if (kind === "dictator") { // the crowd bows, money flows in
        for (let i = 0; i < 10; i++) { const row = i % 2, x = 120 + (i >> 1) * 70 + (i >= 6 ? 390 : 0) + row * 30, bow = 0.35 * ease(seg(te, T.show + 0.4 + i * 0.06, T.show + 0.9 + i * 0.06)); if (te < T.show) continue; cube(c, { name: "", hue: 30 + i * 20 }, x, GROUND + (row ? -20 : 14), row ? 44 : 52, { fx: x < IX ? 1 : -1, fy: 0.6, tilt: (x < IX ? 1 : -1) * bow, alpha: seg(te, T.show, T.show + 0.4) }); }
        for (let i = 0; i < 16; i++) { const t0 = T.show + 1.0 + i * 0.18, k = seg(te, t0, t0 + 0.9); if (k <= 0 || k >= 1) continue; const sx = 140 + (i * 137) % 680, x = lerp(sx, IX + 110, k), y = lerp(GROUND - 60, GROUND - 120, k) - Math.sin(k * Math.PI) * 90; c.fillStyle = "#ffd04a"; c.beginPath(); c.arc(x, y, 7, 0, TAU); c.fill(); c.strokeStyle = "#a8781c"; c.lineWidth = 2; c.stroke(); }
      } else if (kind === "theOne") ring(c, IX, GROUND, te, T.show + 0.6, { r: 900, color: "255,214,90", width: 20 });
      c.restore();
      title(c, R.name, W / 2, 104, 64, seg(te, T.item, T.item + 0.4), { ...R.style, out: 0 });
      subtitle(c, who.name, W / 2, 158, 24, seg(te, T.item + 0.5, T.item + 0.9) * (1 - seg(te, T.show - 0.3, T.show)), `rgb(${R.glow})`);
      R.chips.forEach((t, i) => chip(c, t, W / 2 + (i - (R.chips.length - 1) / 2) * Math.min(210, 820 / R.chips.length), 160, seg(te, T.show + 0.8 + i * 0.3, T.show + 1.1 + i * 0.3), R.glow));
      subtitle(c, R.lines[0], W / 2, H - 112, 20, seg(te, T.show + 1.4, T.show + 1.8));
      subtitle(c, R.lines[1], W / 2, H - 84, 20, seg(te, T.show + 1.8, T.show + 2.2));
      finish(c, te, real, dur, S, { flashes: [[T.grab, 0.35]] });
    },
  };
}

// ---- the player --------------------------------------------------------------------------------
function sceneFor(kind) {
  if (kind === "king") return sceneKing(false);
  if (kind === "kingAsleep") return sceneKing(true);
  if (kind === "release") return sceneRelease();
  if (BOSS[kind]) return sceneBossAnime(kind);
  if (RELIC[kind]) return sceneRelic(kind);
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
  wrap.innerHTML = `<canvas></canvas>${skippable ? `<button type="button" class="cineSkip">Skip ›</button>` : `<span class="cineLock">Update 50</span>`}`;
  document.body.appendChild(wrap);
  const cv = wrap.querySelector("canvas"), c = cv.getContext("2d");
  const S = { spec, reduce };
  const t0 = performance.now();
  let raf = 0, stopped = false;
  const end = (skipped) => {
    if (stopped) return; stopped = true; cancelAnimationFrame(raf);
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
    try { scene.draw(c, clock(real), real, dur, S); } catch (err) { console.warn("cinema frame failed:", err); }
    c.restore();
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return { stop: () => end(true), skippable };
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
function sceneBossAnime(kind) {
  const B = BOSS[kind], bs = B.size, BX = 700, O = kind === "you" ? 3.0 : 0;
  // Each cut: [name, length in seconds]. Hard cuts between them.
  const plan = [["open", O], ["establish", 2.2], ["lineup", 1.6], ["eyes", 0.8], ["charge", 1.2], ["clash", 1.2], ["combo", 2.0], ["counter", 1.5], ["getup", 0.8],
    ["panels", 1.4], ["stagger", 0.8], ["leap", 1.4], ["apex", 0.8], ["dive", 0.5], ["impact", 0.22], ["after", 1.68], ["back", 1.4], ["victory", 99]];
  const cuts = []; let at = 0;
  for (const [name, len] of plan) { if (len > 0) cuts.push({ name, a: at, b: at + len }); at += len; }
  const bossTop = GROUND - bs;
  const others = (S) => { const n = teamOf(S.spec).length - 1 + (S.spec.more || 0); return n; };
  return {
    slows: [],
    draw(c, te, real, dur, S) {
      const team = teamOf(S.spec), n = team.length, fin = team[0], mates = team.length > 1 ? team.slice(1) : [fin];
      const spots = teamSpots(n, 430);                 // line-up: spread out so names fit
      const near = teamSpots(n, 430, 74, 330);         // closer shots: the same people packed in tighter
      const mid = teamSpots(n, 430, 74, 420);
      // who gets the close-ups: solo = you every time; duo = take turns; bigger teams = the top hitters after the finisher
      const comboWho = (i) => n === 1 ? fin : n === 2 ? (i % 2 ? fin : team[1]) : mates[i % Math.min(4, mates.length)];
      const panelWho = (i) => i === 1 ? fin : n === 1 ? fin : n >= 7 ? mates[i === 0 ? 4 : 5] : mates[(i === 0 ? 0 : 1) % mates.length];
      const cut = cuts.find((x) => te >= x.a && te < x.b) || cuts[cuts.length - 1];
      const lt = te - cut.a, L = cut.b - cut.a;
      const sh0 = { x: 0, y: 0 };
      const shake = (amp, t0, d = 0.5) => (S.reduce ? sh0 : shakeAt(lt, [[t0, amp, d]], false));
      const C = B.crack;
      switch (cut.name) {
        case "open": { // You opens its eye
          c.fillStyle = "#010604"; c.fillRect(0, 0, W, H);
          const k = ease(seg(lt, 0.4, 2.0));
          drawBoss(c, "you", W / 2, H / 2 + 560, 1100, te, { eyeOpen: k, glitch: 0.6 });
          scanlines(c, 0.18);
          subtitle(c, "I can see you.", W / 2, H - 70, 26, bell(lt, 1.1, 2.9), "#9fffd0");
          break;
        }
        case "establish": {
          const cam = { x: BX - 40, y: 290 - lt * 6, z: lerp(1.35, 1.08, ease(lt / L)) };
          bossStage(c, kind, te, cam, sh0);
          drawBoss(c, kind, BX, GROUND, bs, te, { eyeA: ease(seg(lt, 0.3, 1.2)), crack: 0.08, glitch: kind === "you" ? 0.3 : 0 });
          ring(c, BX, GROUND, lt, 1.0, { r: 700, color: C, width: 12 });
          c.restore();
          nameCard(c, B.title, n === 2 && !S.spec.more ? `vs ${fin.name} and ${team[1].name}` : others(S) ? `vs ${fin.name} and ${others(S)} more` : `vs ${fin.name}`, seg(lt, 0.4, L + 0.25), `rgb(${C})`);
          break;
        }
        case "lineup": {
          const front = spots[0].x + 60, back = Math.min(...spots.map((p) => p.x)) - 60;
          // a few people: pan along them up close; a crowd: pull back far enough to fit them all, with a slow drift
          const z = n <= 10 ? 1.75 : clamp(W * 0.92 / (front - back), 0.9, 1.6), span = Math.max(0, front - back - W * 0.9 / z);
          const cam = n <= 10 ? { x: lerp(back, front, ease(lt / L)), y: GROUND - 70, z } : { x: (front + back) / 2 + lerp(-span / 2, span / 2, ease(lt / L)), y: GROUND - 40 - 60 / z, z };
          bossStage(c, kind, te, cam, sh0);
          for (let i = n - 1; i >= 0; i--) { const sp = spots[i], sway = Math.sin(te * 2 + i) * 0.03; shadow(c, sp.x, sp.foot, sp.s); cube(c, team[i], sp.x, sp.foot, sp.s, { fx: 1, fy: 0.05, tilt: sway }); sword(c, sp.x + sp.s * 0.28, sp.foot - sp.s * 0.5, 0.55 + sway, sp.s); }
          // names after everyone's drawn so nobody's body covers one; in a packed crowd only the front row fits
          const step = spots[1] && !spots[0].named ? Math.ceil(56 / Math.max(1, spots[0].x - spots[1].x)) : 1;
          for (let i = n - 1; i >= 0; i--) { const sp = spots[i]; if (sp.named || i === 0 || (sp.row === 0 && i % step === 0)) plate(c, team[i].name, sp.x, sp.foot - sp.s - 8, i === 0 ? "#ffd04a" : "#ffffff", n > 8 ? 9 : 10, seg(lt, 0.2, 0.5)); }
          motes(c, te, { n: 40, color: "255,255,255", x0: back - 300, x1: front + 300, y0: GROUND, rise: 200, size: 2, a: 0.5 });
          c.restore();
          break;
        }
        case "eyes": faceShot(c, fin, te, lt, { bg: [B.anime[0], B.anime[1]], eyes: "narrow", eyeGlow: ease(seg(lt, 0.3, 0.5)), dur: L, glintAt: 0.3, fx: 0.15 }); break;
        case "charge": {
          const sh = shake(4, 0, L);
          c.save(); c.translate(sh.x, sh.y);
          speedBg(c, te, B.anime[0], B.anime[1], 1);
          c.fillStyle = "rgba(0,0,0,.45)"; c.fillRect(0, H - 90, W, 90);
          const shown = Math.min(n, 6);
          if (n > shown) { // the rest of the team charging behind, in rows
            const rest = n - shown, per = Math.min(16, Math.max(6, Math.ceil(rest / 4)));
            for (let j = rest - 1; j >= 0; j--) {
              const r = Math.floor(j / per), col = j % per, sz = Math.max(26, 58 - r * 8 - Math.max(0, per - 10) * 1.5);
              const x = 880 - col * (840 / per) - (r % 2) * (420 / per) + Math.sin(te * 3 + j) * 4, foot = H - 150 - r * 30 - Math.abs(Math.sin(te * 13 + j)) * 8;
              cube(c, team[shown + j], x, foot, sz, { fx: 1, tilt: 0.2, tint: "#000", tintA: 0.25 + 0.1 * r });
              sword(c, x - sz * 0.2, foot - sz * 0.45, Math.PI - 0.45, sz);
            }
          }
          for (let i = shown - 1; i >= 0; i--) {
            const sz = i === 0 ? 120 : 84, x = 700 - i * 118 + Math.sin(te * 3 + i) * 6, foot = H - 70 - (i % 2) * 34 - Math.abs(Math.sin(te * 14 + i)) * 14;
            for (let k = 3; k >= 1; k--) cube(c, team[i], x - k * 34, foot, sz, { alpha: 0.12 * (4 - k), tilt: 0.2 });
            cube(c, team[i], x, foot, sz, { fx: 1, fy: 0.15, tilt: 0.2, eyes: i === 0 ? "narrow" : "open" });
            sword(c, x - sz * 0.2, foot - sz * 0.45, Math.PI - 0.45, sz, { glow: i === 0 ? "#ffe08a" : null });
          }
          c.restore();
          break;
        }
        case "clash": {
          const sh = shake(10, 0.32, 0.4), sh2 = shake(8, 0.78, 0.4), shc = { x: sh.x + sh2.x, y: sh.y + sh2.y };
          const cam = { x: 560, y: 330, z: 1.35 };
          bossStage(c, kind, te, cam, shc);
          const hit = BX - bs / 2 - 46;
          let x = lerp(330, hit, easeIn(seg(lt, 0, 0.3))), tilt = 0.15, ang = lerp(-1.4, 0.8, easeIn(seg(lt, 0.18, 0.34)));
          if (lt > 0.75) { const k = seg(lt, 0.75, 1.1); x = lerp(hit, 300, easeOut3(k)); tilt = lerp(-0.35, 0, ease(seg(lt, 0.9, 1.2))); ang = 0.5; }
          const lunge = bell(lt, 0.6, 0.95) * 50;
          drawBoss(c, kind, BX - lunge, GROUND, bs, te, { hurt: bell(lt, 0.3, 0.6), crack: 0.15, glitch: kind === "you" ? 0.4 : 0 });
          shadow(c, x, GROUND, 74); cube(c, fin, x, GROUND, 74, { fx: 1, tilt, eyes: "narrow" });
          slashArc(c, x + 20, GROUND - 37, 130, -1.4, 0.8, seg(lt, 0.22, 0.5), "#fff2b0", 1.4);
          sword(c, x + 20, GROUND - 37, ang, 74, { glow: "#ffe08a" });
          burst(c, hit + 40, GROUND - 60, lt, 0.32, { n: 40, speed: 420, size: 7, seed: 41 });
          if (lt > 0.78) burst(c, x - 20, GROUND, lt, 0.8, { n: 26, speed: 220, gravity: 500, color: "#bba98a", glow: false, size: 8, seed: 42, dir: Math.PI, spread: 1.4 });
          c.restore();
          slashStreak(c, seg(lt, 0.3, 0.7), W * 0.15, H * 0.12, W * 0.92, H * 0.9, C, 9);
          break;
        }
        case "combo": {
          const idx = Math.min(3, Math.floor(lt / 0.5)), cl = lt - idx * 0.5, who = comboWho(idx);
          const cols = [[B.anime[0], B.anime[1]], ["#0a0a14", "#3a5aa0"], [B.anime[1], B.anime[0]], ["#140808", "#a03a3a"]][idx];
          const sh = shake(9, 0.18, 0.3);
          c.save(); c.translate(W / 2 + sh.x, H / 2 + sh.y); c.rotate(idx % 2 ? 0.1 : -0.08); c.translate(-W / 2, -H / 2);
          const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]); c.fillStyle = g; c.fillRect(-100, -100, W + 200, H + 200);
          focusLines(c, W * 0.6, H * 0.5, 0.7, { inner: 160, seed: 11 + idx, spin: te * 0.1 });
          drawBoss(c, kind, W - 40, H + 330, bs * 2.4, te, { hurt: bell(cl, 0.18, 0.4), crack: 0.2 + idx * 0.08, glitch: kind === "you" ? 0.6 : 0 });
          const x = lerp(-120, W * 0.4, easeOut3(seg(cl, 0, 0.18))), foot = H * 0.78 - (idx % 2 ? 60 : 0);
          for (let k = 3; k >= 1; k--) cube(c, who, x - k * 50, foot, 170, { alpha: 0.12 * (4 - k) * (1 - seg(cl, 0.18, 0.3)) });
          cube(c, who, x, foot, 170, { fx: 1, tilt: 0.12, eyes: "narrow" });
          const ang = lerp(-1.5, 0.9, easeIn(seg(cl, 0.1, 0.22)));
          slashArc(c, x + 48, foot - 85, 300, -1.5, 0.9, seg(cl, 0.14, 0.42), "#ffffff", 2.2);
          sword(c, x + 48, foot - 85, ang, 170);
          burst(c, W * 0.66, foot - 100, cl, 0.2, { n: 34, speed: 520, size: 9, seed: 60 + idx });
          c.restore();
          slashStreak(c, seg(cl, 0.16, 0.48), idx % 2 ? W * 0.1 : W * 0.2, idx % 2 ? H * 0.85 : H * 0.1, idx % 2 ? W * 0.95 : W * 0.9, idx % 2 ? H * 0.15 : H * 0.92, C, 8);
          plate(c, who.name, 120, 104, "#ffffff", 14, seg(cl, 0.05, 0.15));
          break;
        }
        case "counter": {
          if (lt < 0.6) { // close on the boss, powering up
            const sh = shake(5, 0, 0.6);
            const cam = { x: BX, y: GROUND - bs * 0.62, z: lerp(1.9, 2.15, lt / 0.6) };
            bossStage(c, kind, te, cam, sh);
            glowAt(c, BX, GROUND - bs * 0.6, bs * 1.4, C, 0.35 + 0.4 * seg(lt, 0.1, 0.5));
            for (let i = 0; i < 3; i++) { const k = seg(lt, i * 0.15, i * 0.15 + 0.45); if (k > 0 && k < 1) { c.save(); c.globalCompositeOperation = "lighter"; c.strokeStyle = `rgba(${C},${0.8 * (1 - k)})`; c.lineWidth = 6; c.beginPath(); c.arc(BX, GROUND - bs * 0.5, bs * (1.6 - k * 1.2), 0, TAU); c.stroke(); c.restore(); } }
            drawBoss(c, kind, BX, GROUND, bs, te, { eyeA: 1, crack: 0.3, glitch: kind === "you" ? 0.8 : 0, sy: 1 + 0.06 * seg(lt, 0, 0.6) });
            c.restore();
          } else { // wide: the team gets blown back
            const k2 = lt - 0.6, sh = shake(14, 0, 0.6);
            const cam = { x: 500, y: 300, z: 0.98 };
            bossStage(c, kind, te, cam, sh);
            drawBoss(c, kind, BX, GROUND, bs, te, { crack: 0.3, glitch: kind === "you" ? 0.6 : 0 });
            if (kind === "you") { const bk = seg(k2, 0, 0.35); if (bk < 1) { c.save(); c.globalCompositeOperation = "lighter"; const g = c.createLinearGradient(0, GROUND - 90, 0, GROUND); g.addColorStop(0, "rgba(57,217,138,0)"); g.addColorStop(0.5, `rgba(140,255,200,${0.9 * (1 - bk)})`); g.addColorStop(1, "rgba(57,217,138,0)"); c.fillStyle = g; c.fillRect(-300, GROUND - 90, BX - bs / 2 + 300, 90); c.restore(); } }
            else if (kind === "blackbeard") for (let i = 0; i < 4; i++) { burst(c, 220 + i * 95, GROUND - 10, k2, i * 0.07, { n: 26, speed: 300, size: 10, color: (r) => r > 0.5 ? "#ffb347" : "#ff6a3a", seed: 30 + i }); ring(c, 220 + i * 95, GROUND, k2, i * 0.07, { r: 120, color: "255,150,70" }); }
            else ring(c, BX, GROUND, k2, 0, { r: 900, color: C, width: 18 });
            for (let i = n - 1; i >= 0; i--) {
              const sp = mid[i], d = 0.03 + Math.min(i, 8) * 0.02 + sp.row * 0.03, f = easeOut3(seg(k2, d, 0.55 + sp.row * 0.03)), air = Math.sin(clamp((k2 - d + 0.03) / 0.5) * Math.PI) * (70 - sp.row * 8);
              const x = sp.x - 150 * f - Math.min(i, 8) * 6, foot = sp.foot - air * (1 - seg(k2, 0.45, 0.6)), tilt = -1.1 * f * (1 - ease(seg(k2, 0.5, 0.9)));
              shadow(c, x, sp.foot, sp.s, air); cube(c, team[i], x, foot, sp.s, { fx: 1, tilt, sy: i === 0 ? 1 - 0.15 * seg(k2, 0.5, 0.7) : 1 });
              if (k2 > 0.45 && i < 12) burst(c, x, sp.foot, k2, 0.48, { n: 10, speed: 140, gravity: 400, color: "#a99878", glow: false, size: 6, seed: 80 + i, dir: Math.PI, spread: 1.2 });
            }
            c.restore();
          }
          break;
        }
        case "getup": {
          const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#06060c"); g.addColorStop(1, B.anime[0]); c.fillStyle = g; c.fillRect(0, 0, W, H);
          glowAt(c, W / 2, H, 520, C, 0.35);
          motes(c, te, { n: 50, color: C, x0: 0, x1: W, y0: H + 20, rise: 520, size: 3 });
          mates.slice(0, 4).forEach((m, i) => { if (m === fin) return; const x = i % 2 ? 140 + i * 40 : W - 140 - i * 40; cube(c, m, x, H - 30, 90, { fx: 0, tilt: lerp(i % 2 ? -0.4 : 0.4, 0, ease(seg(lt, 0.1 + i * 0.08, 0.5 + i * 0.08))), tint: "#000", tintA: 0.55 }); });
          const s2 = 560, foot = lerp(H + 230, H + 60, ease(seg(lt, 0, 0.5)));
          cube(c, fin, W / 2, foot, s2, { fx: 0, fy: 0.15, tilt: lerp(-0.2, 0, ease(seg(lt, 0, 0.45))), eyes: "narrow", eyeGlow: ease(seg(lt, 0.45, 0.65)) });
          const ey = foot - s2 * 0.52 + 0.15 * s2 * 0.13;
          glint(c, W / 2 - s2 * 0.14, ey, s2 * 0.2, seg(lt, 0.45, 0.75)); glint(c, W / 2 + s2 * 0.14, ey, s2 * 0.2, seg(lt, 0.49, 0.79));
          break;
        }
        case "panels": {
          c.fillStyle = "#050507"; c.fillRect(0, 0, W, H);
          const quads = [[[0, 0], [W * 0.4, 0], [W * 0.3, H], [0, H]], [[W * 0.4, 0], [W * 0.72, 0], [W * 0.62, H], [W * 0.3, H]], [[W * 0.72, 0], [W, 0], [W, H], [W * 0.62, H]]];
          const palette = [["#3a0a0a", "#e0563a"], ["#0a1a3a", "#3a8ae0"], ["#0a3a1a", "#3ae07a"]];
          const fadeAll = 1 - seg(lt, 1.15, 1.4);
          quads.forEach((q, i) => {
            const who = panelWho(i), k = seg(lt, i * 0.14, i * 0.14 + 0.3) * fadeAll;
            const cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, cy = H / 2, t0 = i * 0.14 + 0.38;
            panel(c, q, k, () => {
              const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, palette[i][0]); g.addColorStop(1, palette[i][1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
              focusLines(c, cx, cy, 0.6, { inner: 110, seed: 30 + i, spin: te * 0.1 });
              const ang = lerp(-1.6, 1.0, easeIn(seg(lt, t0 - 0.12, t0)));
              cube(c, who, cx - 20, cy + 90, 170, { fx: 1, fy: 0.1, eyes: "narrow", tilt: 0.1 });
              slashArc(c, cx + 28, cy + 5, 260, -1.6, 1.0, seg(lt, t0 - 0.08, t0 + 0.3), "#ffffff", 1.8);
              sword(c, cx + 28, cy + 5, ang, 170);
              burst(c, cx + 120, cy - 20, lt, t0, { n: 24, speed: 400, size: 8, seed: 90 + i });
            });
          });
          break;
        }
        case "stagger": {
          const cam = { x: BX - 80, y: 300, z: 1.15 };
          bossStage(c, kind, te, cam, shake(6, 0, 0.5));
          const kneel = ease(seg(lt, 0, 0.5));
          drawBoss(c, kind, BX, GROUND, bs, te, { sy: 1 - 0.14 * kneel, tilt: 0.1 * kneel, crack: 0.55 + 0.2 * kneel, eyeA: 1 - 0.5 * kneel, glitch: kind === "you" ? 0.9 : 0 });
          for (let i = n - 1; i >= 1; i--) { const sp = near[i]; cube(c, team[i], sp.x - 40, sp.foot, sp.s, { fx: 1 }); sword(c, sp.x - 40 + sp.s * 0.28, sp.foot - sp.s * 0.5, 0.5, sp.s); }
          const x = lerp(near[0].x, BX - bs / 2 - 170, ease(seg(lt, 0.1, 0.8)));
          cube(c, fin, x, GROUND, 74, { fx: 1, eyes: "narrow" }); sword(c, x + 20, GROUND - 37, lerp(0.5, 1.2, ease(seg(lt, 0.4, 0.8))), 74, { glow: "#ffe08a" });
          c.restore();
          break;
        }
        case "leap": {
          const k = seg(lt, 0.3, L), foot = lerp(GROUND, GROUND - 560, easeOut3(k)), x = BX - bs / 2 - 140 + 60 * easeOut(k);
          const cam = { x: BX - 150, y: Math.min(GROUND - 130, foot - 70), z: 1.2 };
          bossStage(c, kind, te, cam, sh0);
          glowAt(c, x + 60, GROUND - 420, 520, C, 0.55);
          rays(c, x + 60, GROUND - 420, 0.6, { color: C, spin: te * 0.1, len: 700 });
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
          const s2 = 300, foot = H * 0.72, flip = ease(seg(lt, 0.15, 0.45));
          const ang = lerp(-Math.PI / 2, Math.PI / 2, flip);
          if (flip > 0.5) sword(c, W / 2, foot - s2 * 0.18, ang, s2, { glow: "#ffe08a" });
          cube(c, fin, W / 2, foot, s2, { fx: 0, fy: flip > 0.5 ? 0.9 : -0.4, eyes: "narrow", eyeGlow: 1, tilt: Math.sin(lt * 3) * 0.05 });
          if (flip <= 0.5) sword(c, W / 2 + s2 * 0.3, foot - s2 * 0.5, ang, s2, { glow: "#ffe08a" });
          if (flip > 0.5) glint(c, W / 2, foot - s2 * 0.18 + s2 * 0.5 + s2 * 0.9 * seg(lt, 0.5, 0.75), s2 * 0.35, seg(lt, 0.5, 0.8));
          break;
        }
        case "dive": {
          speedBg(c, te, B.anime[0], B.anime[1], -1, true);
          const k = easeIn(clamp(lt / L));
          const top = lerp(H + 40, H - 120, k); // the top of the boss rushing up at us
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
            c.fillStyle = "#ffffff"; c.fillRect(W / 2 - 70, H * 0.55 - 150, 140, 140); c.fillRect(W / 2 - 6, H * 0.55 - 20, 12, 150);
            c.restore();
          }, C);
          break;
        }
        case "after": {
          const sh = shake(16, 0, 0.9);
          const cam = { x: BX, y: lerp(GROUND - bs - 10, 290, ease(seg(lt, 0, L))), z: lerp(1.5, 1.05, ease(seg(lt, 0, L))) };
          bossStage(c, kind, te, cam, sh);
          rays(c, BX, bossTop + bs * 0.4, 0.5 + 0.7 * seg(lt, 0, L), { color: C, spin: te * 0.2, len: 700 });
          const top = GROUND - bs * 0.86;
          // the blade is buried in the boss: drawn behind it so only the hilt and a little steel stick out of the top
          sword(c, BX + 30, top - 62, 1.15, 74, { glow: "#ffe08a" }); // arm comes out from behind the cube
          drawBoss(c, kind, BX, GROUND, bs, te, { crack: 0.7 + 0.3 * seg(lt, 0, L), hurt: 1 - seg(lt, 0, 0.6), tilt: 0, sy: 0.86, eyeA: 0.3, glitch: kind === "you" ? 1 : 0 });
          glowAt(c, BX + 44, top + 2, 40, C, 0.5);
          cube(c, fin, BX, top + 8, 74, { fx: 0, fy: 0.8, eyes: "narrow", eyeGlow: 1 });
          for (const t0 of [0, 0.45, 0.9]) ring(c, BX, top, lt, t0, { r: 560, color: C, width: 16, squash: 0.45, life: 0.9 });
          burst(c, BX, top, lt, 0, { n: 70, speed: 560, life: 1.3, size: 9, color: (r) => r > 0.4 ? `rgb(${C})` : "#fff8e0", gravity: 240, seed: 9 });
          for (let i = n - 1; i >= 1; i--) { const sp = near[i]; cube(c, team[i], sp.x - 60, sp.foot, sp.s, { fx: 1, fy: -0.3 }); }
          c.restore();
          break;
        }
        case "back": {
          const cam = { x: BX - 40, y: 290, z: 1.0 };
          bossStage(c, kind, te, cam, shake(8, 0.2, 0.7), seg(lt, 0, L) * 0.4);
          shatter(c, kind, BX, GROUND, bs, lt, 0.15);
          if (lt < 0.15) drawBoss(c, kind, BX, GROUND, bs, te, { crack: 1, sy: 0.86, eyeA: 0.2 });
          glowAt(c, BX, GROUND - bs * 0.5, 500, C, 0.6 * bell(lt, 0.1, 1.3));
          for (let i = n - 1; i >= 1; i--) { const sp = near[i]; cube(c, team[i], sp.x - 60, sp.foot, sp.s, { fx: 1, fy: -0.3, tint: "#000", tintA: 0.4 }); }
          c.restore();
          // the finisher, from behind, in the foreground
          const s2 = 360, x = 300, foot = H + 120;
          glowAt(c, x, foot - s2 * 0.6, s2, C, 0.3);
          sword(c, x + s2 * 0.46, foot - s2 * 0.42, 1.25, s2 * 0.8, { glow: "#ffe08a" });
          cube(c, fin, x, foot, s2, { eyes: "none" });
          c.save(); c.globalCompositeOperation = "lighter"; c.strokeStyle = `rgba(${C},.6)`; c.lineWidth = 5; c.strokeRect(x - s2 / 2, foot - s2, s2, s2); c.restore();
          break;
        }
        default: { // victory
          const cam = { x: 600, y: 300, z: lerp(1.0, 1.08, seg(lt, 0, 3)) };
          bossStage(c, kind, te, cam, sh0, kind === "blackbeard" ? 0.4 + 0.6 * seg(lt, 0, 3) : 0);
          rays(c, BX, GROUND - 120, 0.5, { color: "255,226,140", spin: te * 0.15, len: 620, n: 16 });
          if (n > 10) { // past the nine beside the finisher, the rest stand behind in rows
            const rest = n - 10, per = Math.min(18, Math.max(8, Math.ceil(rest / 3)));
            for (let j = rest - 1; j >= 0; j--) {
              const r = Math.floor(j / per), col = j % per, cols = Math.min(per, rest - r * per), sz = Math.max(24, 44 - r * 5);
              const x = BX - 20 + (col - (cols - 1) / 2) * Math.min(56, 900 / cols) + (r % 2) * 12, foot = GROUND - 58 - r * 24, hop = Math.abs(Math.sin(te * 6 + j * 1.7)) * 10;
              cube(c, team[10 + j], x, foot - hop, sz, { fx: (BX - x) / 200, fy: -0.4, tint: "#000", tintA: 0.12 + 0.08 * r });
              sword(c, x + sz * 0.28, foot - hop - sz * 0.5, -1.1 + Math.sin(te * 5 + j) * 0.3, sz);
            }
          }
          for (let i = Math.min(n, 10) - 1; i >= 1; i--) { const x = BX + (i % 2 ? -1 : 1) * (110 + Math.floor((i - 1) / 2) * 72), hop = Math.abs(Math.sin(te * 6 + i)) * 16; shadow(c, x, GROUND, 60, hop); cube(c, team[i], x, GROUND - hop, 60, { fx: (BX - x) / 100, fy: -0.3 }); sword(c, x + 17, GROUND - hop - 30, -1.1 + Math.sin(te * 5 + i) * 0.3, 60); }
          glowAt(c, BX, GROUND - 40, 170, "255,220,120", 0.35);
          shadow(c, BX, GROUND, 80); cube(c, fin, BX, GROUND, 80, { fx: 0, fy: -0.2, eyes: "narrow", eyeGlow: 1 }); sword(c, BX + 22, GROUND - 40, -1.3, 80, { glow: "#ffe08a" });
          plate(c, fin.name, BX, GROUND - 100, "#ffd04a", 14, seg(lt, 0.3, 0.6));
          if (kind === "blackbeard") { c.save(); c.translate(0, 110 - 95 * seg(lt, 0, 3)); seaFront(c, te); c.restore(); }
          c.restore();
          const wk = seg(lt, 0.2, 0.6);
          title(c, kind === "you" ? '"YOU" DEFEATED' : `${B.name} DEFEATED`, W / 2, 112, kind === "worldbreaker" ? 50 : 60, wk, kind === "you" ? { top: "#ffffff", bottom: "#39d98a", glow: "rgba(57,217,138,.9)" } : kind === "warden" ? { top: "#f3dcff", bottom: "#b46cff", glow: "rgba(190,110,255,.9)" } : kind === "blackbeard" ? { top: "#ffe0d0", bottom: "#ff6a3a", glow: "rgba(255,90,60,.9)" } : {});
          // every name, however many fought
          const rest = team.slice(1).map((p) => p.name), more = S.spec.more || 0;
          if (more) rest.push(`and ${more} more`);
          const top = rest.length ? rollCall(c, "with ", rest, W / 2, H - 70, 880, seg(lt, 1.0, 1.4)) : H - 76;
          subtitle(c, `Final blow: ${fin.name}`, W / 2, top - (rest.length ? 30 : 32), 24, seg(lt, 0.6, 1.0), "#ffd04a");
          if (n === 1 && !more) subtitle(c, "Solo", W / 2, H - 76, 17, seg(lt, 1.0, 1.4));
        }
      }
      if (kind === "blackbeard" && ["establish", "clash", "counter", "stagger", "after", "back", "victory", "lineup", "leap"].includes(cut.name)) rain(c, te, 0.25);
      if (kind === "you" && cut.name !== "impact") scanlines(c, 0.08);
      finish(c, te, real, dur, S, { flashes: [] });
    },
  };
}
