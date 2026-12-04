import {
  TILE, MAP_W, MAP_H, STEP, RADIUS, T, WORLD_VERSION, generateWorld, moveStep, SHOP, nearShopDoor,
  E_ARC, E_RANGE, E_COOLDOWN_MS, E_ACTIVE_MS, Q_ANGLE, Q_RANGE, Q_COOLDOWN_MS, WINDUP_MS,
} from "./shared/world.js";
import { WS_URL, CC_EMAIL_DOMAIN } from "../config.js";
import { drawLook } from "./cc-acc.js";
import * as shop from "./shop.js";

// ---------------------------------------------------------------------------
// How accuracy works
//  * The server is the single source of truth for every position.
//  * YOUR player is predicted locally (instant response) with the exact same
//    movement code as the server; each server snapshot tells us which of your
//    inputs it has processed, and we replay the rest on top (reconciliation).
//  * OTHER players are drawn ~100 ms in the past, interpolated between server
//    snapshots, so they move smoothly and only ever at places they really were.
// ---------------------------------------------------------------------------

const INTERP_MS = 100;
const SEND_MS = 50;
const $ = (id) => document.getElementById(id);

const world = generateWorld();
const tiles = world.tiles;
const variant = world.variant;

const canvas = $("game");
const ctx = canvas.getContext("2d");
const mmCanvas = $("minimap");
const mmCtx = mmCanvas.getContext("2d");

const GRASS = ["#4f9d4f", "#52a152", "#4b974b", "#559f50"];
const PATH = ["#c4bdb0", "#b9b2a5"];
const ROAD = ["#a98a62", "#a08259", "#b0916a", "#a68760"];
const ROOF = ["#b5523b", "#3b6fb5", "#7a4fb5", "#c79a2f", "#3f8f7f", "#a64d79"];
const TREE = [["#2f7d32", "#43a047"], ["#276b2c", "#388e3c"], ["#3b8a3a", "#58b055"]];
const ROCKS = ["#8b8d92", "#7a7c82", "#9a9ca0"];

// Minimap background, drawn once
const mmBase = document.createElement("canvas");
mmBase.width = MAP_W;
mmBase.height = MAP_H;
{
  const c = mmBase.getContext("2d");
  const img = c.createImageData(MAP_W, MAP_H);
  const col = [[79, 157, 79], [196, 189, 176], [169, 136, 95], [36, 96, 44], [125, 127, 133], [170, 80, 60], [74, 163, 216], [238, 222, 186], [196, 62, 62]];
  for (let i = 0; i < tiles.length; i++) {
    const [r, g, b] = col[tiles[i]];
    img.data[i * 4] = r; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
}

// ---- state ------------------------------------------------------------------
let running = false, fatal = false;
let user = null, ws = null;
let rafId = 0, reconnectTimer = 0, hudTimer = 0, pingTimer = 0;
let retry = 0, forceToken = false;
let ready = false;

const me = { id: 0, x: 0, y: 0, px: 0, py: 0, hp: 20, maxHp: 20, fx: 0, fy: 1 }; // fx/fy = facing
let seq = 0;
let pending = []; // inputs sent but not yet acknowledged by the server
let outbox = [];  // inputs not yet sent
const err = { x: 0, y: 0 }; // visual smoothing of small corrections
const remote = new Map();   // id -> { name, hue, hp, maxHp, buf: [{t,x,y}] }
let clockSamples = [], clockOffset = null;
let online = 0, rtt = 0;
let acc = 0, last = 0, lastFlush = 0;

// ---- combat state -------------------------------------------------------------
// The server decides every hit. These are only for showing what it told us.
const ATK_E = 1, ATK_Q = 2;
const EV_SWING = 0, EV_BEAM = 1, EV_HIT = 2, EV_WIND = 3;
const BEAM_MS = 280, HIT_FLASH_MS = 220, HIT_TEXT_MS = 800;
const cd = { e: 0, q: 0 };       // performance.now() time when E / Q are ready again
const atkSeq = { e: 0, q: 0 };   // input seq of my latest E / Q (ignore older cooldown info)
let wantAtk = 0;                 // attack key pressed, waiting to go out with the next input
let effects = [];                // swings, beams and damage numbers being shown
const hitAt = new Map();         // player id -> server time of the latest hit (for the red flash)

// ---- input ------------------------------------------------------------------
const keys = new Set();
const touch = { id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
window.addEventListener("keydown", (e) => {
  if (!running || (e.target && e.target.tagName === "INPUT")) return;
  if (e.code.startsWith("Arrow")) e.preventDefault();
  if (!e.repeat) { // holding a key does not spam attacks
    if (e.code === "KeyE") wantAtk = ATK_E;
    else if (e.code === "KeyQ") wantAtk = ATK_Q;
  }
  keys.add(e.code);
});
for (const [id, code] of [["abE", ATK_E], ["abQ", ATK_Q]]) { // on-screen buttons (touch / mouse)
  const el = $(id);
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); wantAtk = code; });
}
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());
canvas.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch" || touch.id !== null) return;
  touch.id = e.pointerId; touch.ox = e.clientX; touch.oy = e.clientY; touch.dx = touch.dy = 0;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (e.pointerId !== touch.id) return;
  const vx = e.clientX - touch.ox, vy = e.clientY - touch.oy;
  const len = Math.sqrt(vx * vx + vy * vy);
  if (len < 16) { touch.dx = touch.dy = 0; return; }
  const ax = vx / len, ay = vy / len;
  touch.dx = ax > 0.38 ? 1 : ax < -0.38 ? -1 : 0;
  touch.dy = ay > 0.38 ? 1 : ay < -0.38 ? -1 : 0;
});
const endTouch = (e) => { if (e.pointerId === touch.id) { touch.id = null; touch.dx = touch.dy = 0; } };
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
  cd.e = cd.q = 0; atkSeq.e = atkSeq.q = 0; wantAtk = 0;
}

function send(obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function handle(m) {
  switch (m.t) {
    case "welcome":
      if (m.ver !== WORLD_VERSION) return die("The game was updated. Refresh the page to continue.");
      me.id = m.id; me.x = me.px = m.x; me.y = me.py = m.y; me.hp = m.hp; me.maxHp = m.maxHp;
      shop.closeShop(); // a fresh connection starts outside the shop
      seq = 0; pending = []; outbox = []; err.x = err.y = 0;
      remote.clear(); clockSamples = []; clockOffset = null;
      me.fx = 0; me.fy = 1; resetCombat();
      ready = true; retry = 0;
      setStatus("Online", true);
      banner("");
      break;
    case "s": onSnapshot(m); break;
    case "pong": rtt = performance.now() - m.c; break;
    case "error": banner(m.m); break;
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

  // reconcile my own player
  const ox = me.x, oy = me.y;
  me.x = m.me[0]; me.y = m.me[1]; me.hp = m.me[2];
  // cooldowns (ignore the number until the server has processed my latest attack)
  if (m.ack >= atkSeq.e) cd.e = now + m.me[3];
  if (m.ack >= atkSeq.q) cd.q = now + m.me[4];
  while (pending.length && pending[0].seq <= m.ack) pending.shift();
  for (const inp of pending) moveStep(world, me, inp.dx, inp.dy);
  const ex = ox - me.x, ey = oy - me.y;
  if (ex * ex + ey * ey > 96 * 96) { me.px = me.x; me.py = me.y; err.x = err.y = 0; } // big correction: snap
  else if (ex !== 0 || ey !== 0) { me.px -= ex; me.py -= ey; err.x += ex; err.y += ey; } // small: blend smoothly

  // other players
  for (const id of m.gone) remote.delete(id);
  for (const [id, x, y, hp, fx, fy] of m.p) {
    let e = remote.get(id);
    if (!e) {
      const meta = m.meta[id];
      if (!meta) continue;
      e = { name: meta[0], hue: meta[1], maxHp: meta[2], hp, buf: [], look: meta[3] };
      remote.set(id, e);
    }
    if (m.meta[id]) { e.look = m.meta[id][3]; if (/^creator_|^og_/.test((e.look || {}).s || "")) shop.ensurePictures(); } // they changed outfit
    const lastS = e.buf[e.buf.length - 1];
    if (lastS && Math.abs(lastS.x - x) + Math.abs(lastS.y - y) > 300) e.buf.length = 0; // teleport: don't slide
    e.buf.push({ t: m.st, x, y, fx, fy });
    if (e.buf.length > 30) e.buf.shift();
    e.hp = hp;
  }

  // combat events from the server: [0,id,x,y,fx,fy] swing, [1,id,x,y,fx,fy,len] beam, [2,id,dmg] hit
  if (m.ev) {
    for (const ev of m.ev) {
      const k = ev[0], id = ev[1];
      if (k === EV_HIT) { hitAt.set(id, m.st); effects.push({ k, id, dmg: ev[2], t0: m.st }); }
      else if (k === EV_WIND) effects.push({ k, id, t0: m.st, which: ev[2], fx: ev[3], fy: ev[4] }); // [3,id,0=E|1=Q,fx,fy]
      else effects.push({ k, id, t0: m.st, x: ev[2], y: ev[3], fx: ev[4], fy: ev[5], len: ev[6] });
    }
  }
}

// returns [x, y, facingX, facingY] of a remote player at render time `rt`
function samplePos(e, rt) {
  const b = e.buf, n = b.length;
  if (n === 1 || rt <= b[0].t) return [b[0].x, b[0].y, b[0].fx, b[0].fy];
  if (rt >= b[n - 1].t) return [b[n - 1].x, b[n - 1].y, b[n - 1].fx, b[n - 1].fy];
  let i = n - 2;
  while (i > 0 && b[i].t > rt) i--;
  const a = b[i], c = b[i + 1];
  const k = (rt - a.t) / (c.t - a.t);
  return [a.x + (c.x - a.x) * k, a.y + (c.y - a.y) * k, a.fx, a.fy];
}

// ---- simulation loop --------------------------------------------------------
function simStep() {
  me.px = me.x; me.py = me.y;
  if (!ready || shop.isOpen()) { wantAtk = 0; return; }
  const [dx, dy] = readDir();
  let atk = wantAtk;
  wantAtk = 0;
  if (atk) { // don't send an attack we already know is still cooling down
    const t = performance.now();
    if (t < (atk === ATK_E ? cd.e : cd.q) - 150) atk = 0;
  }
  if (!dx && !dy && !atk) return;
  seq++;
  if (dx || dy) { me.fx = dx; me.fy = dy; }
  moveStep(world, me, dx, dy);
  pending.push({ seq, dx, dy });
  if (pending.length > 300) pending.shift();
  if (atk) {
    const t = performance.now();
    if (atk === ATK_E) { atkSeq.e = seq; cd.e = t + E_COOLDOWN_MS; } else { atkSeq.q = seq; cd.q = t + Q_COOLDOWN_MS; }
    outbox.push([seq, dx, dy, atk]);
  } else outbox.push([seq, dx, dy]);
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
}

// ---- drawing ----------------------------------------------------------------
function resize() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
  canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
}
window.addEventListener("resize", resize);

function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
function ellipse(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); }
const solid = (tx, ty, t) => tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H && tiles[ty * MAP_W + tx] === t;

function drawGround(tx, ty) {
  const i = ty * MAP_W + tx, t = tiles[i], v = variant[i];
  const x = tx * TILE, y = ty * TILE, s = TILE + 1; // +1 hides hairline seams between tiles
  if (t === T.GRASS || t === T.TREE || t === T.ROCK) {
    ctx.fillStyle = GRASS[t === T.GRASS ? v : 0];
    ctx.fillRect(x, y, s, s);
  } else if (t === T.PATH) {
    ctx.fillStyle = PATH[(tx + ty) & 1];
    ctx.fillRect(x, y, s, s);
  } else if (t === T.ROAD) {
    ctx.fillStyle = ROAD[v];
    ctx.fillRect(x, y, s, s);
  } else if (t === T.BUILDING) {
    ctx.fillStyle = ROOF[v];
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = "rgba(0,0,0,.35)";
    if (!solid(tx, ty - 1, T.BUILDING)) ctx.fillRect(x, y, TILE, 3);
    if (!solid(tx - 1, ty, T.BUILDING)) ctx.fillRect(x, y, 3, TILE);
    if (!solid(tx + 1, ty, T.BUILDING)) ctx.fillRect(x + TILE - 3, y, 3, TILE);
    if (!solid(tx, ty + 1, T.BUILDING)) { ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.fillRect(x, y + TILE - 8, TILE, 8); }
    else if ((tx + ty) % 2 === 0) { ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fillRect(x, y, TILE, TILE); }
  } else if (t === T.SHOP || t === T.SHOP_DOOR) {
    const door = t === T.SHOP_DOOR, front = ty === SHOP.y0 + SHOP.h - 1;
    ctx.fillStyle = "#eadfc0"; ctx.fillRect(x, y, s, s);
    ctx.fillStyle = "rgba(0,0,0,.12)"; if ((tx + ty) & 1) ctx.fillRect(x, y, TILE, TILE);
    if (front) { // striped awning along the front, and the door itself
      ctx.fillStyle = (tx & 1) ? "#c43e3e" : "#fff4e0"; ctx.fillRect(x, y, s, 11);
      if (door) { ctx.fillStyle = "#5a3a1e"; ctx.fillRect(x + 3, y + 11, TILE - 6, TILE - 11); ctx.fillStyle = "#e8b64a"; ctx.fillRect(x + (tx === SHOP.doorTx ? TILE - 9 : 6), y + 20, 3, 3); }
      else { ctx.fillStyle = "#7fb7d6"; ctx.fillRect(x + 5, y + 15, TILE - 10, 10); }
    } else if (ty === SHOP.y0) { ctx.fillStyle = "#b5523b"; ctx.fillRect(x, y, s, 6); }
  } else if (t === T.FOUNTAIN) {
    ctx.fillStyle = "#d2d2d8";
    ctx.fillRect(x, y, s, s);
    const l = solid(tx - 1, ty, T.FOUNTAIN) ? x : x + 5, r = solid(tx + 1, ty, T.FOUNTAIN) ? x + TILE : x + TILE - 5;
    const u = solid(tx, ty - 1, T.FOUNTAIN) ? y : y + 5, d = solid(tx, ty + 1, T.FOUNTAIN) ? y + TILE : y + TILE - 5;
    ctx.fillStyle = "#4aa3d8";
    ctx.fillRect(l, u, r - l + 1, d - u + 1);
  }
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

function drawPlayer(x, y, name, hue, hp, maxHp, isMe, fx, fy, flash, look, now) {
  const R = RADIUS; // same size as the collision box, so what you see is what you bump into
  ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.fillRect(x - R, y + R - 2, 2 * R, 6);
  drawLook(ctx, look, x - R, y - R, 2 * R, `hsl(${hue} 70% 55%)`, now || 0);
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

  // health bar above the head
  const bw = 40, bh = 8, bx = x - bw / 2, by = y - 38;
  const ratio = Math.max(0, Math.min(1, hp / maxHp));
  ctx.fillStyle = "rgba(0,0,0,.7)"; ctx.fillRect(bx - 1.5, by - 1.5, bw + 3, bh + 3);
  ctx.fillStyle = ratio > 0.5 ? "#3ecf4a" : ratio > 0.25 ? "#f2c230" : "#e5483d";
  ctx.fillRect(bx, by, bw * ratio, bh);
  ctx.textAlign = "center";
  ctx.font = "bold 8px Outfit, system-ui, sans-serif";
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "rgba(0,0,0,.8)"; ctx.lineWidth = 2;
  ctx.strokeText(`${hp}/${maxHp}`, x, by + bh - 1);
  ctx.fillText(`${hp}/${maxHp}`, x, by + bh - 1);

  // name
  ctx.font = "600 12px Outfit, system-ui, sans-serif";
  ctx.lineWidth = 3;
  ctx.strokeText(name, x, by - 5);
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
function drawEffects(st, rt, rx, ry) {
  // `st` = server time now (my own events are shown at once), `rt` = server time as other
  // players are drawn (a little in the past, so their events line up with their bodies)
  const where = (id, fallbackX, fallbackY) => {
    if (id === me.id) return [rx, ry];
    const e = remote.get(id);
    if (e) { const p = samplePos(e, rt); return [p[0], p[1]]; }
    return [fallbackX, fallbackY];
  };
  const keep = [];
  for (const f of effects) {
    const mine = f.id === me.id;
    const age = (mine ? st : rt) - f.t0;
    const life = f.k === EV_WIND ? WINDUP_MS : f.k === EV_SWING ? E_ACTIVE_MS : f.k === EV_BEAM ? BEAM_MS : HIT_TEXT_MS;
    if (age > life) continue;
    keep.push(f);
    if (age < 0) continue; // not due yet
    const t = age / life;

    if (f.k === EV_WIND) {
      // warning: the exact area the attack will cover, red and 80% transparent (20% opaque)
      const [cx, cy] = where(f.id, 0, 0);
      const ang = Math.atan2(f.fy, f.fx);
      const half = ((f.which === 0 ? E_ARC : Q_ANGLE) / 2) * Math.PI / 180;
      const range = f.which === 0 ? E_RANGE : Q_RANGE;
      ctx.fillStyle = "rgba(255,0,0,0.2)";
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, range, ang - half, ang + half); ctx.closePath(); ctx.fill();
    } else if (f.k === EV_SWING) {
      // E: a cube hand swings a sword through the whole arc
      const [cx, cy] = where(f.id, f.x, f.y);
      const ang = Math.atan2(f.fy, f.fx), half = (E_ARC / 2) * Math.PI / 180;
      const e = 1 - (1 - Math.min(1, age / (E_ACTIVE_MS * 0.7))) ** 2; // quick start, soft finish
      const a = ang - half + 2 * half * e;
      const fade = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
      ctx.globalAlpha = fade;
      drawSword(cx, cy, a, RADIUS + 3, E_RANGE - RADIUS - 3);
      ctx.globalAlpha = 1;
    } else if (f.k === EV_BEAM) {
      // Q: the hand thrusts the sword straight out along the line, then pulls back
      const ang = Math.atan2(f.fy, f.fx);
      const [ox, oy] = where(f.id, f.x, f.y);
      const out = t < 0.4 ? 1 - (1 - t / 0.4) ** 3 : 1 - (t - 0.4) / 0.6; // thrust, then retract
      const reach = RADIUS + 3 + (f.len - SWORD_LEN - RADIUS - 3) * out;
      drawSword(ox, oy, ang, Math.max(RADIUS + 3, reach), SWORD_LEN, true);
      if (f.len < Q_RANGE - 0.5 && t > 0.15 && t < 0.6) { // stopped by a swing: spark where it was blocked
        const ex = ox + Math.cos(ang) * f.len, ey = oy + Math.sin(ang) * f.len;
        ctx.fillStyle = `rgba(255,255,255,${1 - t})`;
        ctx.beginPath(); ctx.arc(ex, ey, 7 * (1 - t) + 3, 0, Math.PI * 2); ctx.fill();
      }
    } else { // damage number floating up from the player who got hit
      const e = f.id === me.id ? null : remote.get(f.id);
      if (f.id !== me.id && !e) continue;
      const [px, py] = where(f.id, 0, 0);
      ctx.font = "bold 16px Outfit, system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.lineWidth = 3; ctx.strokeStyle = `rgba(0,0,0,${1 - t})`; ctx.fillStyle = `rgba(255,107,91,${1 - t * t})`;
      const ty = py - 52 - 26 * t;
      ctx.strokeText(`-${f.dmg}`, px, ty); ctx.fillText(`-${f.dmg}`, px, ty);
    }
  }
  effects = keep;
}

function render(now, alpha) {
  const dpr = canvas.width / window.innerWidth;
  const cssW = window.innerWidth, cssH = window.innerHeight;
  const s = Math.max(1, cssW / 1280, cssH / 800); // never show more than ~1280x800 world pixels
  const S = s * dpr;
  const vw = cssW / s, vh = cssH / s;
  const worldW = MAP_W * TILE, worldH = MAP_H * TILE;

  // my rendered position (smoothed)
  const rx = me.px + (me.x - me.px) * alpha + err.x;
  const ry = me.py + (me.y - me.py) * alpha + err.y;

  let cx = Math.min(Math.max(rx, vw / 2), worldW - vw / 2);
  let cy = Math.min(Math.max(ry, vh / 2), worldH - vh / 2);
  if (vw >= worldW) cx = worldW / 2;
  if (vh >= worldH) cy = worldH / 2;
  const left = cx - vw / 2, top = cy - vh / 2;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#0b1519";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(S, 0, 0, S, -Math.round(left * S), -Math.round(top * S));

  const x0 = Math.max(0, Math.floor(left / TILE)), x1 = Math.min(MAP_W - 1, Math.floor((left + vw) / TILE));
  const y0 = Math.max(0, Math.floor(top / TILE)), y1 = Math.min(MAP_H - 1, Math.floor((top + vh) / TILE));

  // pass 1: ground
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) drawGround(tx, ty);

  if (SHOP.x0 * TILE < left + vw + 100 && (SHOP.x0 + SHOP.w) * TILE > left - 100 && SHOP.y0 * TILE < top + vh + 60 && (SHOP.doorTy + 1) * TILE > top - 60) drawShopSign(now);

  // pass 2: trees, rocks and players, sorted by depth so things overlap correctly
  const ents = [];
  const st = clockOffset !== null ? now + clockOffset : 0; // server time now
  const rt = st - INTERP_MS;                               // server time other players are drawn at
  const flashOf = (id, serverT) => { // 1 right after being hit, fading to 0
    const t0 = hitAt.get(id);
    return t0 === undefined ? 0 : Math.max(0, 1 - (serverT - t0) / HIT_FLASH_MS);
  };
  if (ready) ents.push({ y: ry, me: true, x: rx });
  if (clockOffset !== null) {
    for (const [id, e] of remote) {
      const [x, y, fx, fy] = samplePos(e, rt);
      if (x < left - 80 || x > left + vw + 80 || y < top - 80 || y > top + vh + 80) continue;
      ents.push({ x, y, e, id, fx, fy });
    }
  }
  ents.sort((a, b) => a.y - b.y);
  let ei = 0;
  const rowStart = Math.max(0, y0 - 2), rowEnd = Math.min(MAP_H - 1, y1 + 2);
  const drawEnt = (en) => {
    if (en.me) drawPlayer(en.x, en.y, myName(), 205, me.hp, me.maxHp, true, me.fx, me.fy, flashOf(me.id, st), shop.myLook(), now);
    else drawPlayer(en.x, en.y, en.e.name, en.e.hue, en.e.hp, en.e.maxHp, false, en.fx, en.fy, flashOf(en.id, rt), en.e.look, now);
  };
  for (let ty = rowStart; ty <= rowEnd; ty++) {
    for (let tx = Math.max(0, x0 - 1); tx <= Math.min(MAP_W - 1, x1 + 1); tx++) {
      const i = ty * MAP_W + tx;
      if (tiles[i] === T.TREE) drawTree(tx * TILE, ty * TILE, variant[i]);
      else if (tiles[i] === T.ROCK) drawRock(tx * TILE, ty * TILE, variant[i]);
    }
    const rowBottom = (ty + 1) * TILE;
    while (ei < ents.length && ents[ei].y < rowBottom) drawEnt(ents[ei++]);
  }
  while (ei < ents.length) drawEnt(ents[ei++]);

  if (clockOffset !== null) drawEffects(st, rt, rx, ry);

  // minimap
  mmCtx.clearRect(0, 0, 140, 140);
  mmCtx.drawImage(mmBase, 0, 0);
  mmCtx.strokeStyle = "rgba(255,255,255,.7)";
  mmCtx.lineWidth = 1;
  mmCtx.strokeRect(left / TILE, top / TILE, vw / TILE, vh / TILE);
  mmCtx.fillStyle = "#ff5d5d";
  for (const en of ents) if (!en.me) mmCtx.fillRect(en.x / TILE - 1.5, en.y / TILE - 1.5, 3, 3);
  { // the shop's pin: gold, with a pulsing ring so it's easy to find
    const px = SHOP.x0 + SHOP.w / 2, py = SHOP.y0 - 1, k = (now % 1400) / 1400;
    mmCtx.strokeStyle = `rgba(242,184,75,${1 - k})`; mmCtx.lineWidth = 1.5;
    mmCtx.beginPath(); mmCtx.arc(px, py - 3, 4 + k * 8, 0, Math.PI * 2); mmCtx.stroke();
    mmCtx.fillStyle = "#f2b84b"; mmCtx.strokeStyle = "#231a05"; mmCtx.lineWidth = 1.2;
    mmCtx.beginPath(); mmCtx.arc(px, py - 4, 3.6, 0, Math.PI * 2); mmCtx.moveTo(px - 2.6, py - 2); mmCtx.lineTo(px, py + 1.5); mmCtx.lineTo(px + 2.6, py - 2); mmCtx.fill(); mmCtx.stroke();
  }
  if (ready) {
    mmCtx.fillStyle = "#fff";
    mmCtx.fillRect(rx / TILE - 2, ry / TILE - 2, 4, 4);
  }
  const near = ready && !shop.isOpen() && nearShopDoor(me.x, me.y);
  if (near !== nearShown) { nearShown = near; $("enterPrompt").hidden = !near; }
}
let nearShown = false;
const myName = () => user.displayName || String(user.email || "You").split("@")[0];

// ---- the shop door ---------------------------------------------------------------
function enterShop() {
  if (!ready || shop.isOpen() || !nearShopDoor(me.x, me.y)) return;
  flush(); send({ t: "shop", on: true }); // tell the server first: it makes you safe and hides you
  keys.clear(); touch.id = null; touch.dx = touch.dy = 0;
  shop.openShop("weekly");
}
$("enterBtn").addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); enterShop(); });
window.addEventListener("keydown", (e) => {
  if (!running || (e.target && e.target.tagName === "INPUT")) return;
  if (e.code === "KeyF") enterShop();
  else if (e.code === "Escape" && shop.isOpen() && $("linkModal").hidden) shop.closeShop();
});
shop.on("close", () => { send({ t: "shop", on: false }); keys.clear(); last = performance.now(); });
shop.on("look", () => send({ t: "look" })); // "I changed my outfit": the server re-reads it itself

// E / Q buttons: a dark layer shrinks as the cooldown runs out
const abEls = [[$("abE"), "e", E_COOLDOWN_MS], [$("abQ"), "q", Q_COOLDOWN_MS]];
const abShown = [-1, -1];
function updateCooldowns(now) {
  abEls.forEach(([el, k, total], i) => {
    const left = ready ? Math.max(0, cd[k] - now) : 0;
    const pct = Math.round(Math.min(1, left / total) * 100); // whole percents: skips pointless style writes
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
  resize();
  banner("");
  acc = 0; last = performance.now(); lastFlush = 0;
  connect();
  rafId = requestAnimationFrame(frame);
  hudTimer = setInterval(updateHud, 500);
  pingTimer = setInterval(() => { if (ready) send({ t: "ping", c: performance.now() }); }, 8000);
}

export function stopGame() {
  running = false;
  ready = false;
  cancelAnimationFrame(rafId);
  clearInterval(hudTimer);
  clearInterval(pingTimer);
  clearTimeout(reconnectTimer);
  if (ws) { const s = ws; ws = null; try { s.close(); } catch {} }
  remote.clear();
  resetCombat();
  keys.clear();
  shop.closeShop(); $("enterPrompt").hidden = true; nearShown = false;
}
