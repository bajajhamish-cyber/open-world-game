// ---------------------------------------------------------------------------
// Bob's story cutscene (v35)
//
// A short, quiet 2D scene drawn on a canvas with the game's own cube characters
// (the player wears their real skin). It replaces the old tilted-CSS-3D version.
//
// Beats:  walk up -> Bob says "Hi!" -> sword strike -> Bob looks down, then up at you
//         -> Bob fades into drifting light -> the house door opens -> Bob's Kid steps
//         out, clearly labelled -> the kid stands where Bob stood.
// Nothing graphic is shown. Skippable (button or Esc). Honors reduced-motion.
// ---------------------------------------------------------------------------
import { drawLook } from "./cc-acc.js";

const FONT = "Outfit, system-ui, sans-serif";
const W = 960, H = 540, RES = 1.5;           // logical size and canvas pixel ratio
const GROUND = 410;                          // y of every character's feet on the path
const DURATION = 13.8;                       // seconds of scene time
const HIT = 5.1, HIT_STOP = 0.09;            // strike moment; brief freeze on impact

// where things stand (world x)
const PLAYER_X0 = 130, PLAYER_X1 = 398, BOB_X = 560, KID_DOOR_X = 1032, KID_STOP_X = 706;
const DOOR = { x: 1000, w: 64, top: 270, base: GROUND - 30 };
const LAMP_X = 800;
const PS = 72, BS = 76, KS = 52;             // body sizes (kid is smaller)

const DEFAULT_LOOK = { s: "default", a: {} };

// ---- tiny helpers ---------------------------------------------------------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const ease = (x) => x * x * (3 - 2 * x);
const easeIn = (x) => x * x;
const easeOut = (x) => 1 - (1 - x) * (1 - x);
const easeBack = (x) => { const c = 2.70158; return 1 + c * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2); };
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rrect(c, x, y, w, h, r) {
  c.beginPath();
  if (c.roundRect) { c.roundRect(x, y, w, h, r); return; }
  c.rect(x, y, w, h);
}

// hit-stop: scene time stands still for a few frames when the sword lands
const sceneTime = (t) => (t < HIT ? t : t < HIT + HIT_STOP ? HIT : t - HIT_STOP);

// ---- fixed scenery (generated once, deterministic) ---------------------------
const R1 = rng(7);
const STARS = Array.from({ length: 70 }, () => ({ x: R1() * W, y: R1() * 230, r: 0.6 + R1() * 1.1, ph: R1() * 6.28 }));
const SKYLINE = (() => {
  const out = []; let x = -260;
  while (x < 1500) { const w = 54 + R1() * 70, h = 46 + R1() * 80; out.push({ x, w, h, seed: R1() }); x += w + 6 + R1() * 14; }
  return out;
})();
const TREELINE = Array.from({ length: 36 }, (_, i) => ({ x: -300 + i * 52 + R1() * 20, w: 30 + R1() * 24, h: 40 + R1() * 50 }));
const FIREFLIES = Array.from({ length: 16 }, () => ({ x: 120 + R1() * 1000, y: GROUND - 200 + R1() * 170, ph: R1() * 6.28, sp: 0.4 + R1() * 0.7 }));
const MOTES = Array.from({ length: 30 }, () => ({
  dx: (R1() - 0.5) * 70, dy: (R1() - 0.5) * 50, delay: R1() * 1.3, size: 4 + R1() * 6, rise: 36 + R1() * 70,
  drift: (R1() - 0.5) * 40, hue: 28 + R1() * 22, life: 2.4 + R1() * 1.6,
}));
const SPARKS = Array.from({ length: 10 }, (_, i) => ({ a: -Math.PI * 0.85 + (i / 9) * Math.PI * 0.7 + (R1() - 0.5) * 0.3, v: 90 + R1() * 120, s: 3 + R1() * 4 }));

// ---- camera ---------------------------------------------------------------
const CAM = [
  [0.0, 470, 330, 1.00],
  [2.8, 470, 332, 1.04],
  [4.3, 488, 338, 1.34],
  [7.0, 500, 336, 1.40],
  [8.3, 760, 330, 1.15],
  [9.8, 800, 334, 1.12],
  [11.4, 660, 340, 1.30],
  [13.9, 640, 342, 1.36],
];
function camAt(t) {
  for (let i = 0; i < CAM.length - 1; i++) {
    const a = CAM[i], b = CAM[i + 1];
    if (t <= b[0]) { const k = ease(seg(t, a[0], b[0])); return { x: lerp(a[1], b[1], k), y: lerp(a[2], b[2], k), z: lerp(a[3], b[3], k) }; }
  }
  const l = CAM[CAM.length - 1]; return { x: l[1], y: l[2], z: l[3] };
}
function applyCam(c, cx, cy, z) { c.translate(W / 2, H / 2); c.scale(z, z); c.translate(-cx, -cy); }

// ---- captions (DOM, so text stays crisp) ------------------------------------
const CAPTIONS = [
  [0.9, 3.0, "Ashford. Evening."],
  [5.4, 6.4, "Bob looks down\u2026"],
  [6.4, 8.2, "\u2026then up at you."],
  [8.5, 10.3, "Someone steps out of the house."],
  [10.3, DURATION, "It\u2019s Bob\u2019s Kid."],
];

// ---- shared drawing: name plate (also used by the in-world renderer) -----------
export function drawBobNamePlate(c, text, x, y, color = "#f0c58b", now = 0, size = 13) {
  c.save();
  c.font = `800 ${size}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle";
  const w = Math.ceil(c.measureText(text).width) + size * 1.5, h = size * 1.75;
  const by = y - h + Math.sin(now / 420) * 1.5;
  c.shadowColor = "rgba(0,0,0,.45)"; c.shadowBlur = 8; c.shadowOffsetY = 2;
  c.fillStyle = "rgba(22,17,26,.90)"; rrect(c, x - w / 2, by, w, h, h / 2); c.fill();
  c.shadowColor = "transparent";
  c.lineWidth = 2; c.strokeStyle = color; c.stroke();
  // little pointer so the plate clearly belongs to the character under it
  c.fillStyle = "rgba(22,17,26,.90)";
  c.beginPath(); c.moveTo(x - size * 0.4, by + h - 1); c.lineTo(x + size * 0.4, by + h - 1); c.lineTo(x, by + h + size * 0.5); c.closePath(); c.fill();
  c.fillStyle = "#fff"; c.fillText(text, x, by + h / 2 + 0.5);
  c.restore();
}

// ---- a character: the game's cube, front-facing so the face reads clearly --------
function shadow(c, x, y, size, lift = 0) {
  c.save(); c.fillStyle = "rgba(0,0,0,.34)"; c.globalAlpha *= 1 - clamp(lift / 40) * 0.5;
  c.beginPath(); c.ellipse(x, y + 3, size * 0.52 * (1 - clamp(lift / 60) * 0.25), size * 0.12, 0, 0, Math.PI * 2); c.fill(); c.restore();
}
function cube(c, look, hue, x, foot, size, o, now) {
  const { fx = -1, fy = 0, tilt = 0, sx = 1, sy = 1, alpha = 1 } = o;
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, foot); c.rotate(tilt); c.scale(sx, sy);       // pivot at the feet so squash/lean look grounded
  const px = -size / 2, py = -size;
  drawLook(c, look || DEFAULT_LOOK, px, py, size, `hsl(${hue} 70% 55%)`, now * 1000);
  c.lineWidth = Math.max(2, size / 16); c.strokeStyle = "rgba(0,0,0,.55)"; c.lineJoin = "miter"; c.strokeRect(px, py, size, size);
  // eyes shift toward where the character is looking
  const l = Math.hypot(fx, fy) || 1, ux = fx / l, uy = fy / l;
  const ex = ux * size * 0.2, ey = -size * 0.52 + uy * size * 0.13 + size * 0.0, gap = size * 0.14, es = size * 0.13;
  c.fillStyle = "#14202a";
  c.fillRect(ex - gap - es / 2, ey - es / 2, es, es * 1.15);
  c.fillRect(ex + gap - es / 2, ey - es / 2, es, es * 1.15);
  c.restore();
}

// the same sword the game draws: blade, crossguard, square hand and a thin arm
function sword(c, shx, shy, ang, s) {
  const hand = s * 0.5, bl = s * 1.5, t = s * 0.06;
  const hx = shx + Math.cos(ang) * hand, hy = shy + Math.sin(ang) * hand;
  c.save();
  c.lineCap = "butt"; c.lineWidth = s * 0.06; c.strokeStyle = "rgba(60,40,25,.8)";
  c.beginPath(); c.moveTo(shx, shy); c.lineTo(hx, hy); c.stroke();
  c.translate(hx, hy); c.rotate(ang);
  c.fillStyle = "#e9eef2"; c.fillRect(s * 0.06, -t, bl, t * 2);
  c.fillStyle = "#9fb0bc"; c.fillRect(s * 0.06, -t * 0.28, bl, t * 0.56);
  c.fillStyle = "#e9eef2"; c.beginPath(); c.moveTo(s * 0.06 + bl, -t); c.lineTo(s * 0.06 + bl + s * 0.16, 0); c.lineTo(s * 0.06 + bl, t); c.closePath(); c.fill();
  c.fillStyle = "#8a6a3b"; c.fillRect(s * 0.03, -s * 0.15, s * 0.055, s * 0.3);
  c.fillStyle = "#f1c9a0"; c.fillRect(-s * 0.11, -s * 0.11, s * 0.22, s * 0.22);
  c.lineWidth = 2; c.strokeStyle = "rgba(0,0,0,.6)"; c.strokeRect(-s * 0.11, -s * 0.11, s * 0.22, s * 0.22);
  c.restore();
  return { hand, bl };
}

function bubble(c, text, x, y, k, color = "#fff7e8") {
  if (k <= 0) return;
  c.save();
  c.translate(x, y); c.scale(k, k);
  c.font = `800 24px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle";
  const w = Math.max(54, c.measureText(text).width + 34), h = 44;
  c.shadowColor = "rgba(0,0,0,.4)"; c.shadowBlur = 10; c.shadowOffsetY = 3;
  c.fillStyle = color; rrect(c, -w / 2, -h - 12, w, h, 14); c.fill();
  c.beginPath(); c.moveTo(-9, -13); c.lineTo(9, -13); c.lineTo(0, 0); c.closePath(); c.fill();
  c.shadowColor = "transparent";
  c.fillStyle = "#2a2018"; c.fillText(text, 0, -h / 2 - 11);
  c.restore();
}

// ---- scenery drawers ---------------------------------------------------------
function drawSky(c, te) {
  const g = c.createLinearGradient(0, 0, 0, H * 0.78);
  g.addColorStop(0, "#161a36"); g.addColorStop(0.45, "#3c2f56"); g.addColorStop(0.8, "#a9625a"); g.addColorStop(1, "#e59a62");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (const s of STARS) { c.globalAlpha = (0.35 + 0.35 * Math.sin(te * 1.4 + s.ph)) * (1 - s.y / 300); c.fillStyle = "#fff"; c.fillRect(s.x, s.y, s.r * 1.6, s.r * 1.6); }
  c.globalAlpha = 1;
  const sun = c.createRadialGradient(690, 300, 6, 690, 300, 240);
  sun.addColorStop(0, "rgba(255,214,150,.9)"); sun.addColorStop(0.25, "rgba(255,170,100,.45)"); sun.addColorStop(1, "rgba(255,140,90,0)");
  c.fillStyle = sun; c.fillRect(0, 0, W, H);
}
function drawSkyline(c, cam) {
  c.save(); applyCam(c, 470 + (cam.x - 470) * 0.22, 330 + (cam.y - 330) * 0.22, 1 + (cam.z - 1) * 0.22);
  const base = GROUND - 84;
  for (const b of SKYLINE) {
    c.fillStyle = "#2b2342"; c.fillRect(b.x, base - b.h - 40, b.w, b.h + 80);
    c.fillStyle = "#352a4e"; c.fillRect(b.x, base - b.h - 40, b.w, 4);
    for (let wy = base - b.h - 22, r = 0; wy < base - 30; wy += 24, r++) for (let wx = b.x + 8, q = 0; wx < b.x + b.w - 12; wx += 18, q++) {
      const lit = ((Math.floor(b.seed * 1000) + r * 7 + q * 13) % 5) < 2;
      c.fillStyle = lit ? "rgba(255,196,120,.75)" : "rgba(10,8,22,.35)"; c.fillRect(wx, wy, 8, 11);
    }
  }
  c.restore();
}
function drawTreeline(c, cam) {
  c.save(); applyCam(c, 470 + (cam.x - 470) * 0.5, 330 + (cam.y - 330) * 0.5, 1 + (cam.z - 1) * 0.5);
  const base = GROUND - 62;
  for (const t of TREELINE) {
    c.fillStyle = "#1f3a3a"; c.fillRect(t.x, base - t.h, t.w, t.h + 40);
    c.fillStyle = "#264847"; c.fillRect(t.x + 4, base - t.h - 14, t.w - 8, 18);
  }
  c.restore();
}
function drawGround(c, te) {
  const g = c.createLinearGradient(0, GROUND - 62, 0, GROUND + 330);
  g.addColorStop(0, "#456f4b"); g.addColorStop(1, "#264030");
  c.fillStyle = g; c.fillRect(-700, GROUND - 62, 3200, 700);
  c.fillStyle = "rgba(0,0,0,.06)";
  for (let x = -700, i = 0; x < 2500; x += 44, i++) if (i % 2) c.fillRect(x, GROUND - 62, 44, 36);
  // the path
  const p = c.createLinearGradient(0, GROUND - 16, 0, GROUND + 330);
  p.addColorStop(0, "#9a8363"); p.addColorStop(1, "#6d5a45");
  c.fillStyle = p; c.fillRect(-700, GROUND - 16, 3200, 700);
  c.fillStyle = "#6f5b44"; c.fillRect(-700, GROUND - 18, 3200, 4);
  c.strokeStyle = "rgba(60,44,30,.35)"; c.lineWidth = 2;
  for (let row = 0, y = GROUND - 16; y < GROUND + 330; row++, y += 52) {
    c.beginPath(); c.moveTo(-700, y); c.lineTo(2500, y); c.stroke();
    for (let x = -700 + (row % 2) * 36; x < 2500; x += 72) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 52); c.stroke(); }
  }
}
function drawFence(c) {
  const base = GROUND - 26;
  c.fillStyle = "#5c4636"; c.fillRect(-300, base - 26, 1150, 5); c.fillRect(-300, base - 10, 1150, 5);
  for (let x = -300; x < 850; x += 28) {
    c.fillStyle = "#7a5c46"; c.fillRect(x, base - 42, 10, 44);
    c.fillStyle = "#8c6a51"; c.fillRect(x, base - 42, 10, 4);
  }
}
function drawTree(c, x, s = 1) {
  const base = GROUND - 30;
  c.fillStyle = "#4b3628"; c.fillRect(x - 12 * s, base - 120 * s, 24 * s, 124 * s);
  c.fillStyle = "#2c5f39"; c.fillRect(x - 70 * s, base - 230 * s, 140 * s, 90 * s);
  c.fillStyle = "#37744a"; c.fillRect(x - 52 * s, base - 280 * s, 104 * s, 70 * s);
  c.fillStyle = "#43905a"; c.fillRect(x - 52 * s, base - 280 * s, 104 * s, 10 * s);
  c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(x - 70 * s, base - 150 * s, 140 * s, 10 * s);
}
function drawLamp(c, te) {
  const fl = 0.9 + Math.sin(te * 9) * 0.04 + Math.sin(te * 3.3) * 0.05;
  c.fillStyle = "#2b2530"; c.fillRect(LAMP_X - 3, GROUND - 200, 6, 176); c.fillRect(LAMP_X - 11, GROUND - 28, 22, 6);
  c.fillStyle = "#3b3340"; c.fillRect(LAMP_X - 16, GROUND - 226, 32, 6); c.fillRect(LAMP_X - 14, GROUND - 202, 28, 6);
  c.fillStyle = `rgba(255,210,130,${0.85 * fl})`; c.fillRect(LAMP_X - 11, GROUND - 220, 22, 18);
}
function lampGlow(c, te) {
  const fl = 0.9 + Math.sin(te * 9) * 0.04 + Math.sin(te * 3.3) * 0.05;
  c.save(); c.globalCompositeOperation = "lighter";
  const g = c.createRadialGradient(LAMP_X, GROUND - 210, 4, LAMP_X, GROUND - 210, 260);
  g.addColorStop(0, `rgba(255,190,110,${0.33 * fl})`); g.addColorStop(1, "rgba(255,160,80,0)");
  c.fillStyle = g; c.fillRect(LAMP_X - 280, GROUND - 480, 560, 560);
  const f = c.createRadialGradient(LAMP_X, GROUND - 14, 4, LAMP_X, GROUND - 14, 200);
  f.addColorStop(0, `rgba(255,190,110,${0.16 * fl})`); f.addColorStop(1, "rgba(255,160,80,0)");
  c.save(); c.translate(LAMP_X, GROUND - 14); c.scale(1, 0.28); c.translate(-LAMP_X, -(GROUND - 14));
  c.fillStyle = f; c.fillRect(LAMP_X - 220, GROUND - 230, 440, 440); c.restore();
  c.restore();
}
function drawHouse(c, te, open) {
  const x0 = 880, w = 270, base = GROUND - 30, top = base - 224;
  const flick = 0.9 + Math.sin(te * 7.3) * 0.05;
  // chimney, roof, wall
  c.fillStyle = "#4a3b3f"; c.fillRect(1086, top - 96, 28, 80);
  c.fillStyle = "#6a5249"; c.fillRect(x0, top, w, base - top);
  c.strokeStyle = "rgba(0,0,0,.14)"; c.lineWidth = 2;
  for (let y = top + 16, r = 0; y < base; y += 16, r++) {
    c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + w, y); c.stroke();
    for (let x = x0 + (r % 2) * 20; x < x0 + w; x += 40) { c.beginPath(); c.moveTo(x, y - 16); c.lineTo(x, y); c.stroke(); }
  }
  c.fillStyle = "rgba(0,0,0,.18)"; c.fillRect(x0 + w - 18, top, 18, base - top);
  c.fillStyle = "#3a2f3d"; c.beginPath(); c.moveTo(x0 - 26, top + 6); c.lineTo(x0 + w / 2, top - 88); c.lineTo(x0 + w + 26, top + 6); c.closePath(); c.fill();
  c.fillStyle = "#4b3d50"; c.beginPath(); c.moveTo(x0 - 26, top + 6); c.lineTo(x0 + w / 2, top - 88); c.lineTo(x0 + w / 2, top - 74); c.lineTo(x0 - 8, top + 6); c.closePath(); c.fill();
  c.fillStyle = "#2c2430"; c.fillRect(x0 - 26, top + 2, w + 52, 8);
  // windows
  for (const wx of [x0 + 30, x0 + w - 86]) {
    c.fillStyle = "#2b2320"; c.fillRect(wx - 6, top + 50, 68, 68);
    const g = c.createLinearGradient(0, top + 56, 0, top + 112);
    g.addColorStop(0, `rgba(255,222,150,${flick})`); g.addColorStop(1, `rgba(236,150,80,${flick})`);
    c.fillStyle = g; c.fillRect(wx, top + 56, 56, 56);
    c.fillStyle = "#2b2320"; c.fillRect(wx + 26, top + 56, 4, 56); c.fillRect(wx, top + 82, 56, 4);
  }
  // doorway
  const d = DOOR;
  c.fillStyle = "#2b2320"; c.fillRect(d.x - 6, d.top - 6, d.w + 12, base - d.top + 6);
  c.fillStyle = "#120d12"; c.fillRect(d.x, d.top, d.w, base - d.top);
  if (open > 0) {                                        // warm lit room behind the open door
    const g = c.createLinearGradient(0, d.top, 0, base);
    g.addColorStop(0, `rgba(255,226,160,${0.95 * open})`); g.addColorStop(1, `rgba(240,160,86,${0.95 * open})`);
    c.fillStyle = g; c.fillRect(d.x, d.top, d.w, base - d.top);
    c.fillStyle = `rgba(120,70,40,${0.35 * open})`; c.fillRect(d.x, base - 12, d.w, 12);   // floor line
  }
  const pw = d.w * (1 - 0.86 * open);                    // the door swings open about its left hinge
  c.fillStyle = "#4a352a"; c.fillRect(d.x, d.top, pw, base - d.top);
  c.fillStyle = "rgba(0,0,0,.2)";
  for (let y = d.top + 18; y < base; y += 18) c.fillRect(d.x, y, pw, 2);
  c.fillStyle = "#d0a66e"; c.fillRect(d.x + pw - 12 * (1 - open * 0.8), d.top + 58, 6, 6);
  c.fillStyle = "#7a6a5c"; c.fillRect(d.x - 12, base, d.w + 24, 10);
}
function doorSpill(c, open) {
  if (open <= 0) return;
  c.save(); c.globalCompositeOperation = "lighter";
  const g = c.createRadialGradient(DOOR.x + DOOR.w / 2, DOOR.base + 14, 4, DOOR.x + DOOR.w / 2, DOOR.base + 14, 150);
  g.addColorStop(0, `rgba(255,176,96,${0.34 * open})`); g.addColorStop(1, "rgba(255,150,80,0)");
  c.translate(DOOR.x + DOOR.w / 2, DOOR.base + 14); c.scale(1, 0.55); c.translate(-(DOOR.x + DOOR.w / 2), -(DOOR.base + 14));
  c.fillStyle = g; c.fillRect(DOOR.x - 160, DOOR.base - 140, 400, 300);
  c.restore();
}

// ---- main ---------------------------------------------------------------------
// Starts the cutscene. Returns { stop() }. `onDone` fires once when it ends or is stopped.
export function startBobCutscene({ canvas, captionEl, look, onDone } = {}) {
  const ctx = canvas && canvas.getContext && canvas.getContext("2d");
  let raf = 0, safety = 0, finished = false;
  const stop = () => {
    if (finished) return; finished = true;
    cancelAnimationFrame(raf); clearTimeout(safety);
    if (captionEl) { captionEl.classList.remove("show"); captionEl.textContent = ""; }
    if (onDone) onDone();
  };
  if (!ctx) { safety = setTimeout(stop, 600); return { stop }; }

  const reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  canvas.width = Math.round(W * RES); canvas.height = Math.round(H * RES);
  const playerLook = look || DEFAULT_LOOK;
  const t0 = performance.now();
  let lastCaption = -1;
  safety = setTimeout(stop, (DURATION + HIT_STOP + 1) * 1000); // never leave the player stuck if rAF is throttled

  function frame(nowMs) {
    if (finished) return;
    const real = (nowMs - t0) / 1000;
    if (real >= DURATION + HIT_STOP) { stop(); return; }
    const te = sceneTime(real);
    render(te, real);

    // captions
    let ci = -1;
    for (let i = 0; i < CAPTIONS.length; i++) if (te >= CAPTIONS[i][0] && te < CAPTIONS[i][1]) ci = i;
    if (ci !== lastCaption && captionEl) {
      lastCaption = ci;
      if (ci < 0) captionEl.classList.remove("show");
      else { captionEl.textContent = CAPTIONS[ci][2]; captionEl.classList.add("show"); }
    }
    raf = requestAnimationFrame(frame);
  }

  function render(te, real) {
    const c = ctx;
    c.setTransform(RES, 0, 0, RES, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, W, H);

    // ---------- camera (with impact shake) ----------
    const cam = camAt(te);
    const shakeK = reduce ? 0 : 7 * (1 - seg(te, HIT, HIT + 0.38)) * (te >= HIT ? 1 : 0);
    const shx = Math.sin(te * 95) * shakeK, shy = Math.cos(te * 80) * shakeK * 0.7;

    // ---------- timeline values ----------
    // player
    const walkP = seg(te, 0.5, 2.9);
    const walking = te > 0.5 && te < 2.9;
    let px = lerp(PLAYER_X0, PLAYER_X1, ease(walkP));
    let pHop = walking ? Math.abs(Math.sin(te * 9.5)) * 6 : 0;
    let pTilt = lerp(0, -0.07, ease(seg(te, 4.4, 4.9)));
    let pLunge = 0;
    if (te >= 5.0) { pTilt = lerp(-0.07, 0.09, easeIn(seg(te, 5.0, HIT))); pLunge = lerp(0, 16, easeIn(seg(te, 5.0, HIT))); }
    if (te >= HIT) { pTilt = lerp(0.09, 0.03, ease(seg(te, HIT, HIT + 0.7))); pLunge = lerp(16, 8, ease(seg(te, HIT, HIT + 0.6))); }
    const sag = ease(seg(te, 7.0, 8.4));
    pTilt += sag * 0.03; px += pLunge - (te > 4.4 && te < 5.0 ? 4 * ease(seg(te, 4.4, 4.9)) : 0);
    const pSy = 1 - sag * 0.04;
    const pLook = te < 7.0 ? { fx: 1, fy: te > HIT ? 0.35 : 0.05 } : { fx: 1, fy: lerp(0.35, 0.05, ease(seg(te, 8.4, 9.4))) };
    let swordAng;
    if (te < 4.4) swordAng = 0.5 + Math.sin(te * 3) * 0.03;
    else if (te < 5.0) swordAng = lerp(0.5, -1.3, easeOut(seg(te, 4.4, 4.85)));
    else if (te < HIT) swordAng = lerp(-1.3, 0.3, easeIn(seg(te, 5.0, HIT)));
    else if (te < 7.0) swordAng = lerp(0.3, 0.55, ease(seg(te, HIT, HIT + 0.5)));
    else swordAng = lerp(0.55, 1.4, ease(seg(te, 7.0, 8.4)));

    // Bob
    const cyc = (te % 1.5);
    const excited = te > 3.0 && te < HIT ? 1.5 : 1;
    let bHop = te < HIT && te > 0.3 ? (cyc < 0.75 ? Math.abs(Math.sin(cyc / 0.375 * Math.PI)) * 13 * excited : 0) : 0;
    let bx = BOB_X + 18 * easeOut(seg(te, HIT, HIT + 0.25)) - 8 * ease(seg(te, HIT + 0.3, HIT + 0.9));
    let bTilt = 0;
    if (te >= HIT) bTilt = lerp(0.16, 0.05, ease(seg(te, HIT, HIT + 0.9))) * (1 - seg(te, 7.4, 8.5));
    const bFade = 1 - ease(seg(te, 7.0, 8.5));
    const bSy = te >= 7.0 ? lerp(1, 0.86, ease(seg(te, 7.0, 8.5))) : (1 + (bHop / 13) * 0.05);
    let bLook;
    if (te < HIT) bLook = { fx: -1, fy: 0.05 };
    else if (te < 6.3) bLook = { fx: -0.1, fy: 1 };                                         // looks down
    else bLook = { fx: lerp(-0.1, -1, ease(seg(te, 6.3, 6.9))), fy: lerp(1, 0.1, ease(seg(te, 6.3, 6.9))) }; // then up at you

    // kid
    const doorOpen = ease(seg(te, 7.5, 8.4));
    const kidWalkP = seg(te, 8.5, 11.1);
    const kidVisible = te >= 8.45;
    const kx = lerp(KID_DOOR_X, KID_STOP_X, ease(kidWalkP));
    const kFoot = lerp(DOOR.base, GROUND, ease(seg(kidWalkP, 0, 0.22)));
    const kWalking = kidWalkP > 0 && kidWalkP < 1;
    const kHop = kWalking ? Math.abs(Math.sin(te * 10)) * 5 : (te > 12.2 && te < 12.5 ? Math.sin(seg(te, 12.2, 12.5) * Math.PI) * 4 : 0);
    const kAlpha = seg(te, 8.45, 9.0);
    let kLook = { fx: -1, fy: 0.05 };
    if (te >= 11.1 && te < 11.9) kLook = { fx: -0.75, fy: 0.75 };
    else if (te >= 11.9) kLook = { fx: lerp(-0.75, -1, ease(seg(te, 11.9, 12.4))), fy: lerp(0.75, 0.05, ease(seg(te, 11.9, 12.4))) };

    // ---------- sky and far layers (screen space) ----------
    drawSky(c, te);
    drawSkyline(c, cam);
    drawTreeline(c, cam);

    // ---------- world ----------
    c.save();
    c.translate(shx, shy);
    applyCam(c, cam.x, cam.y, cam.z);
    drawGround(c, te);
    drawFence(c);
    drawTree(c, 40, 1.0); drawTree(c, 1290, 1.1); drawTree(c, -180, 0.9);
    drawLamp(c, te);
    drawHouse(c, te, doorOpen);
    doorSpill(c, doorOpen);

    // dust puffs where feet hit the ground
    const puff = (x, ts) => {
      const a = seg(te, ts, ts + 0.5); if (a <= 0 || a >= 1) return;
      c.globalAlpha = 0.4 * (1 - a); c.fillStyle = "#d8c7a4";
      const s = 5 + a * 9; c.fillRect(x - s / 2 - a * 10, GROUND - s - a * 6, s, s);
      c.fillRect(x - s / 2 + a * 8, GROUND - s * 0.8 - a * 4, s * 0.8, s * 0.8); c.globalAlpha = 1;
    };
    for (let i = 0; i < 9; i++) { const ts = 0.55 + i * 0.26; puff(lerp(PLAYER_X0, PLAYER_X1, ease(seg(ts, 0.5, 2.9))) - 24, ts); }
    for (let i = 0; i < 9; i++) { const ts = 8.9 + i * 0.27; if (ts < 11.1) puff(lerp(KID_DOOR_X, KID_STOP_X, ease(seg(ts, 8.5, 11.1))) + 16, ts); }

    // Bob
    if (bFade > 0.01) {
      shadow(c, bx, GROUND, BS, bHop);
      cube(c, DEFAULT_LOOK, 28, bx, GROUND - bHop, BS, { ...bLook, tilt: bTilt, sy: bSy, alpha: bFade }, te);
    }
    // player + sword
    shadow(c, px, GROUND, PS, pHop);
    cube(c, playerLook, 205, px, GROUND - pHop, PS, { ...pLook, tilt: pTilt, sy: pSy }, te);
    {
      const shoulderX = px + PS * 0.28, shoulderY = GROUND - pHop - PS * 0.5;
      c.save();
      if (te > HIT - 0.12 && te < HIT + 0.26) {                       // the slash arc
        const k = seg(te, HIT - 0.12, HIT + 0.26);
        const head = swordAng, tail = Math.max(-1.3, head - 1.5);
        for (let i = 0; i < 7; i++) {
          const a0 = lerp(tail, head, i / 7), a1 = lerp(tail, head, (i + 1) / 7);
          c.globalAlpha = (1 - k) * (i + 1) / 7 * 0.85; c.strokeStyle = "#fffaf0"; c.lineWidth = 3 + i * 1.6;
          c.beginPath(); c.arc(shoulderX, shoulderY, PS * 1.78, a0, a1); c.stroke();
        }
      }
      c.restore();
      sword(c, shoulderX, shoulderY, swordAng, PS);
    }
    // Bob's Kid
    if (kidVisible) {
      shadow(c, kx, kFoot, KS, kHop);
      cube(c, DEFAULT_LOOK, 195, kx, kFoot - kHop, KS, { ...kLook, alpha: kAlpha }, te);
      const la = seg(te, 8.9, 9.5);
      if (la > 0) {
        c.save(); c.globalAlpha = la;
        drawBobNamePlate(c, "Bob\u2019s Kid", kx, kFoot - kHop - KS - 10 - (1 - la) * 8, "#8fd0ee", te * 1000, 22);
        c.restore();
      }
      if (te > 12.0 && te < 13.6) bubble(c, "...", kx, kFoot - KS - 54, easeBack(seg(te, 12.0, 12.3)), "#e9f4fb");
    }
    // Bob's greeting
    if (te > 3.1 && te < 4.5) bubble(c, "Hi!", bx, GROUND - BS - 20 - bHop, easeBack(seg(te, 3.1, 3.35)) * (1 - seg(te, 4.3, 4.5)));

    // light motes where Bob was
    c.save(); c.globalCompositeOperation = "lighter";
    for (const m of MOTES) {
      const ts = 7.1 + m.delay, age = te - ts; if (age < 0 || age > m.life) continue;
      const k = age / m.life, a = Math.sin(Math.PI * k) * 0.8;
      const x = BOB_X + 10 + m.dx + Math.sin(age * 2 + m.dx) * 8 + m.drift * k, y = GROUND - BS * 0.5 + m.dy - m.rise * easeOut(k);
      c.globalAlpha = a; c.fillStyle = `hsl(${m.hue} 92% 66%)`; c.fillRect(x - m.size / 2, y - m.size / 2, m.size, m.size);
      c.globalAlpha = a * 0.25; c.fillRect(x - m.size, y - m.size, m.size * 2, m.size * 2);
    }
    // sparks on impact
    if (te >= HIT && te < HIT + 0.4) {
      const k = (te - HIT) / 0.4;
      for (const s of SPARKS) {
        const x = bx - 36 + Math.cos(s.a) * s.v * k * 0.5, y = GROUND - BS * 0.55 + Math.sin(s.a) * s.v * k * 0.5 + 30 * k * k;
        c.globalAlpha = 1 - k; c.fillStyle = "#fff4cf"; c.fillRect(x - s.s / 2, y - s.s / 2, s.s * (1 - k * 0.5), s.s * (1 - k * 0.5));
      }
    }
    // fireflies
    for (const f of FIREFLIES) {
      const x = f.x + Math.sin(te * f.sp + f.ph) * 40, y = f.y + Math.cos(te * f.sp * 1.3 + f.ph) * 22;
      c.globalAlpha = 0.25 + 0.55 * Math.max(0, Math.sin(te * 1.6 + f.ph)); c.fillStyle = "#ffe8a0"; c.fillRect(x, y, 3, 3);
      c.globalAlpha *= 0.3; c.fillRect(x - 3, y - 3, 9, 9);
    }
    c.restore();
    c.globalAlpha = 1;
    lampGlow(c, te);
    c.restore();

    // ---------- screen-space finishing ----------
    c.setTransform(RES, 0, 0, RES, 0, 0);
    // the light drops a little after the strike
    const dim = 0.22 * ease(seg(te, HIT, HIT + 0.9)) * (1 - 0.5 * seg(te, 8.3, 9.0));
    if (dim > 0) { c.fillStyle = `rgba(8,10,28,${dim})`; c.fillRect(0, 0, W, H); }
    const v = c.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, H * 0.95);
    v.addColorStop(0, "rgba(4,5,12,0)"); v.addColorStop(1, "rgba(4,5,12,.72)");
    c.fillStyle = v; c.fillRect(0, 0, W, H);
    // impact flash
    if (te >= HIT && te < HIT + 0.14) { c.fillStyle = `rgba(255,255,255,${(reduce ? 0.12 : 0.5) * (1 - seg(te, HIT, HIT + 0.14))})`; c.fillRect(0, 0, W, H); }
    // letterbox bars
    const bar = 44 * ease(seg(te, 0.1, 0.9)) * (1 - ease(seg(real, DURATION - 0.6, DURATION)));
    c.fillStyle = "#000"; c.fillRect(0, 0, W, bar); c.fillRect(0, H - bar, W, bar);
    // fade in / out
    const black = Math.max(1 - seg(te, 0, 0.9), seg(real, DURATION - 0.9, DURATION));
    if (black > 0) { c.fillStyle = `rgba(0,0,0,${black})`; c.fillRect(0, 0, W, H); }
  }

  raf = requestAnimationFrame(frame);
  return { stop };
}

// exported for tests / tools
export const BOB_CUTSCENE_DURATION = DURATION;
export const _internals = { sceneTime, camAt };
