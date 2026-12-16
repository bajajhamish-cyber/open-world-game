// The two Fortune Isle roulette wheels (points and XP). One wheel per kind is shared by the whole server: the
// server picks the result and where in that slice it stops (`pos`), so every screen lands on the same spot.
// Used by the stall screen (big wheel) and by the island itself (two small wheels on the sign).

// Slices in this order, sized by their real chance (kept in step with PACKS in server/src/islands.js;
// the stall screen uses the odds the server sends).
export const WHEEL_ODDS = {
  points: [[0, 0.35], [100, 0.25], [200, 0.25], [500, 0.10], [1000, 0.05]],
  levels: [[0, 0.45], [1, 0.30], [2, 0.20], [5, 0.04], [10, 0.01]],
};
const COLORS = {
  points: { 0: "#2b2d42", 100: "#2f6fdf", 200: "#7a3be0", 500: "#e0306f", 1000: "#f2b705" },
  levels: { 0: "#2b2d42", 1: "#1fa999", 2: "#2f6fdf", 5: "#e0306f", 10: "#f2b705" },
};
export const wheelColor = (kind, v) => COLORS[kind]?.[v] || "#555";
export const wheelLabel = (kind, v) => kind === "points" ? (v ? v.toLocaleString("en-US") : "0") : `×${v}`;

const TAU = Math.PI * 2, DRIFT = 0.25; // idle drift, radians per second
const state = { points: { base: 0, since: 0, spin: null, odds: null }, levels: { base: 1.3, since: 0, spin: null, odds: null } };
const ease = (u) => 1 - Math.pow(1 - u, 4);

export function setOdds(kind, odds) { if (Array.isArray(odds) && odds.length) state[kind].odds = odds; }
const oddsOf = (kind) => state[kind].odds || WHEEL_ODDS[kind];

// The wheel's angle right now (radians).
export function angleOf(kind, now = performance.now()) {
  const w = state[kind];
  if (w.spin) {
    if (now < w.spin.end) return w.spin.from + (w.spin.to - w.spin.from) * ease((now - w.spin.start) / (w.spin.end - w.spin.start));
    // it stops, sits still for a moment, then starts to drift again
    w.base = w.spin.to; w.since = w.spin.end + 2500; w.spin = null;
  }
  return w.base + Math.max(0, now - w.since) / 1000 * DRIFT;
}
export const spinning = (kind, now = performance.now()) => !!state[kind].spin && now < state[kind].spin.end;
export const lastResult = (kind) => state[kind].result ?? null;

// Start a spin that lands on `value`, `pos` of the way through its slice, after `ms`.
export function spinTo(kind, value, pos, ms, now = performance.now()) {
  const odds = oddsOf(kind);
  let start = 0, size = 0;
  for (const [v, p] of odds) { if (v === value) { size = p; break; } start += p; }
  if (!size) { start = 0; size = odds[0]?.[1] || 1; }
  const theta = (start + size * Math.max(0.05, Math.min(0.95, Number(pos) || 0.5))) * TAU; // where on the wheel
  const from = angleOf(kind, now);
  const want = -Math.PI / 2 - theta; // so that spot ends up under the pointer at the top
  const extra = ((want - from) % TAU + TAU) % TAU;
  const turns = ms > 1500 ? 6 : 2;
  state[kind].spin = { from, to: from + turns * TAU + extra, start: now, end: now + Math.max(300, ms) };
  state[kind].result = value;
}

// Draws a wheel centred on (cx, cy). `big`: the stall screen's wheel (labels, lights); otherwise the island's.
export function drawWheel(ctx, kind, cx, cy, r, now = performance.now(), big = true) {
  const odds = oddsOf(kind), a0 = angleOf(kind, now), spin = spinning(kind, now);
  ctx.save();
  // glow
  const glow = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.17);
  glow.addColorStop(0, spin ? "rgba(255,209,102,.4)" : "rgba(255,209,102,.15)"); glow.addColorStop(1, "rgba(255,209,102,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, r * 1.17, 0, TAU); ctx.fill();
  // rim
  ctx.fillStyle = "#3a2410"; ctx.beginPath(); ctx.arc(cx, cy, r * 1.08, 0, TAU); ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = Math.max(2, r * 0.03); ctx.stroke();
  // slices
  let at = 0;
  for (const [v, p] of odds) {
    const s = a0 + at * TAU, e = a0 + (at + p) * TAU;
    ctx.fillStyle = wheelColor(kind, v); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, s, e); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = Math.max(1, r * 0.012); ctx.stroke();
    if (big && p * 360 >= 12) { // label (tiny slices get a star at the rim instead)
      const m = (s + e) / 2; // labels stay upright so they're always readable
      ctx.fillStyle = v === 0 ? "#c9c9d6" : "#fff"; ctx.font = `900 ${Math.round(r * 0.11)}px Outfit,system-ui,sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.lineWidth = 3; const lx = cx + Math.cos(m) * r * 0.64, ly = cy + Math.sin(m) * r * 0.64;
      ctx.strokeText(wheelLabel(kind, v), lx, ly); ctx.fillText(wheelLabel(kind, v), lx, ly);
    } else if (big) {
      const m = (s + e) / 2; ctx.fillStyle = "#fff6c8"; ctx.font = `${Math.round(r * 0.09)}px system-ui`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("★", cx + Math.cos(m) * r * 0.86, cy + Math.sin(m) * r * 0.86);
    }
    at += p;
  }
  // bulbs around the rim (they chase while it spins)
  const n = big ? 28 : 12;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, on = spin ? Math.floor(now / 70 + i) % 3 === 0 : Math.floor(now / 600 + i) % 2 === 0;
    ctx.fillStyle = on ? "#fff3b0" : "#8a6a2a"; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * 1.04, cy + Math.sin(a) * r * 1.04, Math.max(1.5, r * 0.025), 0, TAU); ctx.fill();
  }
  // hub
  ctx.fillStyle = "#1c1230"; ctx.beginPath(); ctx.arc(cx, cy, r * (big ? 0.27 : 0.2), 0, TAU); ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = Math.max(2, r * 0.025); ctx.stroke();
  // pointer at the top
  ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#3a2410"; ctx.lineWidth = Math.max(1.5, r * 0.02);
  ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.9); ctx.lineTo(cx - r * 0.09, cy - r * 1.16); ctx.lineTo(cx + r * 0.09, cy - r * 1.16); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}
