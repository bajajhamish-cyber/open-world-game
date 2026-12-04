// ======================================================================
//  cc-acc.js: how Clap Catch accessories are drawn (hats, faces, auras, the shine, jitter...).
//  COPIED from Clap Catch's site/js/extras.js (the drawing functions only).
//  In Open World only hat / face / aura / motion accessories show on your character;
//  the others (out animations, fill-up, wallpaper, backpack) are kept and previewed
//  but only do something in Clap Catch.
// ======================================================================
import { drawSkin } from "./cc-skins.js";

export const CAP_COLORS = ["#e53935", "#1e88e5", "#43a047", "#fdd835", "#8e24aa", "#fb8c00", "#212121", "#f5f5f5"];

function accHat(c, a, x, y, s) {
  if (a.hat === "tophat") {
    c.fillStyle = "#2e2e33"; c.strokeStyle = "#8a8a94"; c.lineWidth = 1.5;
    c.fillRect(x + s * 0.25, y - s * 0.5, s * 0.5, s * 0.46); c.strokeRect(x + s * 0.25, y - s * 0.5, s * 0.5, s * 0.46);
    c.fillRect(x + s * 0.1, y - s * 0.07, s * 0.8, s * 0.1); c.strokeRect(x + s * 0.1, y - s * 0.07, s * 0.8, s * 0.1);
    c.fillStyle = "#c62828"; c.fillRect(x + s * 0.25, y - s * 0.17, s * 0.5, s * 0.08);
  } else if (a.hat === "cap") {
    const col = a.capColor || CAP_COLORS[0];
    c.fillStyle = col; c.beginPath(); c.moveTo(x + s * 0.12, y + s * 0.02); c.quadraticCurveTo(x + s * 0.5, y - s * 0.42, x + s * 0.88, y + s * 0.02); c.closePath(); c.fill();
    c.fillRect(x + s * 0.5, y - s * 0.03, s * 0.62, s * 0.08);              // peak
    c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(x + s * 0.5, y + s * 0.02, s * 0.62, s * 0.03);
  }
}
function accFace(c, a, x, y, s) {
  if (a.face === "shades") {
    c.fillStyle = "#111";
    c.fillRect(x + s * 0.14, y + s * 0.3, s * 0.3, s * 0.17); c.fillRect(x + s * 0.56, y + s * 0.3, s * 0.3, s * 0.17);
    c.fillRect(x + s * 0.4, y + s * 0.33, s * 0.2, s * 0.05);
    c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(x + s * 0.18, y + s * 0.32, s * 0.08, s * 0.04); c.fillRect(x + s * 0.6, y + s * 0.32, s * 0.08, s * 0.04);
  } else if (a.face === "smiley") {
    c.strokeStyle = "#1b1b1b"; c.fillStyle = "#1b1b1b"; c.lineWidth = Math.max(2, s * 0.05); c.lineCap = "round";
    c.beginPath(); c.arc(x + s * 0.33, y + s * 0.38, s * 0.05, 0, Math.PI * 2); c.arc(x + s * 0.67, y + s * 0.38, s * 0.05, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x + s * 0.5, y + s * 0.52, s * 0.22, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); c.lineCap = "butt";
  }
}
function accAura(c, a, x, y, s, t) {
  if (a.aura === "pulse") {
    const k = (t % 1300) / 1300, r = s * 0.55 + k * s * 0.5;
    c.strokeStyle = `rgba(120,200,255,${0.7 * (1 - k)})`; c.lineWidth = 3;
    c.beginPath(); c.arc(x + s / 2, y + s / 2, r, 0, Math.PI * 2); c.stroke();
  }
}
function accWave(c, a, x, y, s, t) {               // drawn on top of the cube: a light band moving top to bottom
  if (a.aura !== "wave") return;
  const k = (t % 1600) / 1600, by = y - s * 0.3 + k * s * 1.6;
  c.save(); c.beginPath(); c.rect(x, y, s, s); c.clip();
  const g = c.createLinearGradient(0, by - s * 0.18, 0, by + s * 0.18);
  g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,.45)"); g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g; c.fillRect(x, by - s * 0.18, s, s * 0.36); c.restore();
}
function accShake(a, t) { return a.motion === "shake" ? [Math.sin(t / 23) * 1.6, Math.cos(t / 29) * 1.3] : [0, 0]; }
function accFill(c, a, x, y, s, k) {                // red liquid filling up in time with the throw bar
  if (a.charge !== "fill" || k <= 0) return;
  const h = s * Math.min(1, k), top = y + s - h, t = performance.now();
  c.save(); c.beginPath(); c.rect(x, y, s, s); c.clip();
  c.fillStyle = "#c62828"; c.beginPath(); c.moveTo(x, y + s);
  for (let i = 0; i <= 10; i++) { const px = x + (s * i) / 10; c.lineTo(px, top + Math.sin(t / 120 + i * 0.9) * Math.min(3, h / 6)); }
  c.lineTo(x + s, y + s); c.closePath(); c.fill();
  c.fillStyle = "rgba(255,255,255,.18)"; c.fillRect(x + s * 0.12, top + 3, s * 0.1, Math.max(0, h - 6));
  c.restore();
}
// out animations: a lightning strike from the person who got them out (if they have it), then their own animation
const LIGHTNING_MS = 420, DEATH_MS = 950;
function drawDeath(c, p, st, x, y, s) {
  const skin = () => drawSkin(c, p.skin || "default", x, y, s, p.color, performance.now());
  if (st.kind === "zap") {
    skin();
    const cx = x + s / 2, flick = Math.random() > 0.3;
    c.strokeStyle = flick ? "#fff59d" : "#ffffff"; c.lineWidth = 4; c.shadowColor = "#fff176"; c.shadowBlur = 18;
    c.beginPath(); let px = cx + 10, py = 0; c.moveTo(px, py);
    while (py < y + s / 2) { py += 34; px = cx + (Math.random() - 0.5) * 40; c.lineTo(px, Math.min(py, y + s / 2)); }
    c.stroke(); c.shadowBlur = 0;
    c.fillStyle = `rgba(255,255,220,${0.6 * (1 - st.k)})`; c.fillRect(x - 6, y - 6, s + 12, s + 12);
    return;
  }
  const k = Math.min(1, st.k);
  if (st.kind === "fade") { c.save(); c.globalAlpha = 1 - k; skin(); c.restore(); }
  else if (st.kind === "split") {
    [-1, 1].forEach(side => {
      c.save();
      const dx = side * k * s * 0.7, dy = k * k * s * 2.2, rot = side * k * 0.9;
      c.translate(x + s / 2 + dx, y + s / 2 + dy); c.rotate(rot); c.globalAlpha = 1 - k * 0.7;
      c.beginPath(); c.rect(side < 0 ? -s / 2 : 0, -s / 2, s / 2, s); c.clip();
      drawSkin(c, p.skin || "default", -s / 2, -s / 2, s, p.color, performance.now());
      c.restore();
    });
  } else if (st.kind === "explode") {
    if (k < 0.25) { c.fillStyle = `rgba(255,200,80,${1 - k * 4})`; c.beginPath(); c.arc(x + s / 2, y + s / 2, s * (0.6 + k * 3), 0, Math.PI * 2); c.fill(); }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + i, d = k * s * (1.2 + (i % 4) * 0.35), sz = s * 0.18 * (1 - k * 0.6);
      c.fillStyle = i % 3 === 0 ? "#ff7043" : i % 3 === 1 ? "#ffca28" : (p.color || "#4fc3f7");
      c.globalAlpha = 1 - k; c.fillRect(x + s / 2 + Math.cos(a) * d - sz / 2, y + s / 2 + Math.sin(a) * d + k * k * 30 - sz / 2, sz, sz);
    }
    c.globalAlpha = 1;
  }
}
// a small picture of an accessory on a plain cube (shop and inventory)

// Draw a whole character: aura behind, the skin (jittering if Jitter is worn), the shine, face, then hat.
// `look` is { s: skinId, a: { hat, face, aura, motion }, c: capColor }. `base` is the colour the plain skin uses.
export function drawLook(c, look, x, y, s, base, t) {
  const a = Object.assign({}, look && look.a); if (a.hat === "cap") a.capColor = (look && look.c) || CAP_COLORS[0];
  const [sx, sy] = accShake(a, t);
  accAura(c, a, x + sx, y + sy, s, t);
  drawSkin(c, (look && look.s) || "default", x + sx, y + sy, s, base, t);
  accWave(c, a, x + sx, y + sy, s, t);
  accFace(c, a, x + sx, y + sy, s);
  accHat(c, a, x + sx, y + sy, s);
}

// A small animated picture of an accessory worn by a plain cube (shop and wardrobe).
// `acc` = { id, slot }. Stops by itself when its canvas leaves the page.
export function drawAccPreview(cv, acc, capColor) {
  const c = cv.getContext("2d"), W = cv.width, s = W * 0.5, x = (W - s) / 2, y = W * 0.34, a = {}, id = acc.id;
  a[acc.slot] = id; if (id === "cap") a.capColor = capColor || CAP_COLORS[0];
  const start = performance.now();
  (function frame() {
    if (!cv.isConnected) return;
    const t = performance.now(), k = ((t - start) % 2200) / 2200;
    c.clearRect(0, 0, W, W);
    if (acc.slot === "wallpaper") { const g = c.createLinearGradient(0, 0, 0, W); g.addColorStop(0, "#1e4f9a"); g.addColorStop(1, "#0b2552"); c.fillStyle = g; c.fillRect(0, 0, W, W); }
    const [sx, sy] = accShake(a, t);
    if (acc.slot === "death" || acc.slot === "kill") {
      const p = { skin: "default", color: "#4fc3f7" };
      if (k < 0.15) drawSkin(c, "default", x, y, s, "#4fc3f7", t);
      else if (acc.slot === "kill") { const kk = (k - 0.15) / 0.85; if (kk < 0.5) drawDeath(c, p, { kind: "zap", k: kk * 2 }, x, y, s); }
      else drawDeath(c, p, { kind: id, k: Math.min(1, (k - 0.15) / 0.6) }, x, y, s);
    } else {
      accAura(c, a, x + sx, y + sy, s, t);
      drawSkin(c, "default", x + sx, y + sy, s, "#4fc3f7", t);
      if (acc.slot === "charge") accFill(c, a, x, y, s, Math.min(1, k * 1.3));
      accWave(c, a, x + sx, y + sy, s, t);
      accFace(c, a, x + sx, y + sy, s); accHat(c, a, x + sx, y + sy, s);
      if (id === "backpack") { c.fillStyle = "#6d4c41"; c.fillRect(x + s * 0.92, y + s * 0.15, s * 0.28, s * 0.7); c.fillStyle = "#4e342e"; c.fillRect(x + s * 0.95, y + s * 0.45, s * 0.22, s * 0.12); }
    }
    requestAnimationFrame(frame);
  })();
}

// A small animated picture of a skin (shop packs and wardrobe).
export function drawSkinPreview(cv, id) {
  const c = cv.getContext("2d"), W = cv.width, s = W * 0.56, x = (W - s) / 2, y = (W - s) / 2 + W * 0.03;
  (function frame() {
    if (!cv.isConnected) return;
    c.clearRect(0, 0, W, W);
    drawSkin(c, id, x, y, s, "#4fc3f7", performance.now());
    requestAnimationFrame(frame);
  })();
}
