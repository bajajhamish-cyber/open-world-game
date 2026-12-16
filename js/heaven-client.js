// v53 Heaven on the page: cloud tiles, the pearly gates (in Heaven and on Gate Isle), the arenas, Bob's ghost,
// the dock and its fishing, the Heavenly Fish Book, Bob's kid's weapon stall, the Devil / Angel / Seraph looks,
// boomerangs and axe strikes. Every rule is on the server (server/src/heaven.js).
import { TILE, T, MAP_W, HEAVEN, HEAVEN_CLOUD, HEAVEN_DOCK, HEAVEN_SPOTS, HEAVEN_SHOPS, SEA_ISLANDS, insideHeaven, nearHeavenGate, nearHeavenExit, nearBobGhost, BOB_NPC } from "./shared/world.js";
import { HEAVEN_FISH, HEAVEN_EXOTICS, HEAVEN_BOOK_REWARDS, HEAVEN_BOOK_COMPLETE, HEAVEN_REBIRTH, WEAPONS, WEAPON_SWITCH_COST, weaponOf } from "./shared/heaven-data.js";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString("en-US");
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const TIER_NAMES = ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythical"];
const TIER_COLORS = ["#c9d2dc", "#7ee08a", "#5fb4ff", "#c084fc", "#ffb547", "#ff6bd5"];
const CLOUD = ["#f3f7ff", "#eef3fe", "#f6f9ff", "#ebf1fc"], SKY = ["#86b8ea", "#7fb2e6", "#8bbcec", "#7aaee3"];
const LAKE = ["#86e6f2", "#7ddfee", "#90ebf5", "#79dbea"], GOLD = ["#f2d27b", "#eecb6c", "#f6d988", "#ebc565"];

const CSS = `
#hvPrompt{position:fixed;left:50%;bottom:150px;transform:translateX(-50%);z-index:31;background:rgba(20,30,60,.86);border:1px solid #ffe7a3;color:#fff7dc;border-radius:999px;padding:7px 16px;font:700 14px Outfit,system-ui,sans-serif;pointer-events:none}
#hvPrompt b{color:#ffd166}#hvPrompt[hidden],#hvFish[hidden],#hvPanel[hidden]{display:none}
#hvFish{position:fixed;right:14px;bottom:150px;z-index:31;background:rgba(14,40,64,.9);border:1px solid #9fe9f5;color:#eafcff;border-radius:12px;padding:8px 14px;font:700 14px Outfit,system-ui,sans-serif;display:flex;gap:10px;align-items:center}
#hvFish button{font:700 12px Outfit,system-ui,sans-serif;background:#1d5d8a;color:#fff;border:1px solid #4fa3db;border-radius:8px;padding:4px 9px;cursor:pointer}
#hvPanel{position:fixed;inset:0;z-index:60;display:grid;place-items:center;background:rgba(10,14,30,.55)}
#hvPanel .box{width:min(760px,94vw);max-height:86vh;overflow:auto;background:linear-gradient(#20304f,#141e33);border:1px solid #ffe7a3;border-radius:16px;padding:16px 18px;color:#eef4ff;font:14px Outfit,system-ui,sans-serif}
#hvPanel h2{margin:0 0 8px;font-size:20px;display:flex;justify-content:space-between;align-items:center}
#hvPanel .x{background:none;border:0;color:#fff;font-size:20px;cursor:pointer}
#hvPanel .line{font-size:18px;margin:10px 0 14px;color:#fff7dc}
#hvPanel button.go{font:700 14px Outfit,system-ui,sans-serif;background:#8a5d12;color:#fff;border:1px solid #e6b247;border-radius:10px;padding:8px 14px;cursor:pointer}
#hvPanel button.go:disabled{opacity:.45;cursor:not-allowed}
.hvWeapons{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}
.hvWeapons div{border:1px solid rgba(255,231,163,.35);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px;background:rgba(255,255,255,.04)}
.hvWeapons div.on{border-color:#ffd166;box-shadow:0 0 0 1px #ffd166}
.hvWeapons small{color:#b9c6dc;line-height:1.35}
.hvBook{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:5px;margin-top:6px}
.hvBook span{font-size:12px;padding:4px 7px;border-radius:7px;background:rgba(255,255,255,.05)}.hvBook span.no{color:#6d7a90}
.hvPages{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.hvPages span{font-size:12px;padding:3px 8px;border-radius:999px;background:rgba(255,255,255,.07)}.hvPages span.done{background:#2f7a43}
`;

export function createHeaven(d) {
  // d: { send, toast, getStats, getMe, drawPlayer, bobKilled, sfx }
  let built = false, promptEl, fishEl, panelEl;
  const st = { booms: [], booms0: new Map(), effects: [], fish: null, book: null, kid: null, inHeaven: false };
  function build() {
    if (built || typeof document === "undefined") return;
    built = true;
    const style = document.createElement("style"); style.textContent = CSS; document.head.appendChild(style);
    promptEl = document.createElement("div"); promptEl.id = "hvPrompt"; promptEl.hidden = true; document.body.appendChild(promptEl);
    fishEl = document.createElement("div"); fishEl.id = "hvFish"; fishEl.hidden = true; document.body.appendChild(fishEl);
    panelEl = document.createElement("div"); panelEl.id = "hvPanel"; panelEl.hidden = true; document.body.appendChild(panelEl);
    panelEl.addEventListener("click", (e) => { if (e.target === panelEl) close(); });
    panelEl.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.code === "Escape") close(); });
    document.addEventListener("keydown", (e) => { if (e.code === "Escape" && isOpen()) close(); });
  }
  const power = () => d.getStats?.()?.power || {};
  const rebirths = () => Number(power().rebirths) || 0;

  // ------------------------------------------------------------------ ground
  function drawGroundTile(g, tiles, tx, ty, t, v) {
    if (t < T.CLOUD || t > T.HEAVEN_DEEP) return false;
    const x = tx * TILE, y = ty * TILE, s = TILE + 1, h = hash(tx, ty);
    const at = (dx, dy) => tiles[(ty + dy) * MAP_W + tx + dx];
    if (t === T.HEAVEN_DEEP) { // the heavenly sea: deep turquoise with a gold glint here and there
      g.fillStyle = ["#40bad7", "#2a92bd", "#1a6d9a"][Math.min(2, v)] || "#40bad7"; g.fillRect(x, y, s, s); // medium, deep, deepest
      if (h < 0.06) { g.fillStyle = "rgba(255,236,150,.6)"; g.fillRect(x + 6 + h * 300, y + 10 + h * 200, 4, 2); }
      return true;
    }
    if (t === T.SKY) {
      g.fillStyle = SKY[v & 3]; g.fillRect(x, y, s, s);
      if (h < 0.05) { g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.ellipse(x + 16, y + 16, 14 + h * 120, 5, 0, 0, Math.PI * 2); g.fill(); } // far-off clouds below
      return true;
    }
    // everything else sits on cloud
    g.fillStyle = CLOUD[v & 3]; g.fillRect(x, y, s, s);
    if (h < 0.07) { g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.arc(x + 8 + h * 200, y + 10 + h * 150, 7 + h * 60, 0, Math.PI * 2); g.fill(); }
    // soft edge where the cloud meets open sky
    if (at(0, 1) === T.SKY) { g.fillStyle = "rgba(120,150,200,.35)"; g.fillRect(x, y + TILE - 6, s, 6); }
    if (at(0, -1) === T.SKY) { g.fillStyle = "rgba(255,255,255,.9)"; g.fillRect(x, y, s, 3); }
    if (t === T.CLOUD) return true;
    if (t === T.GOLD_PATH) {
      g.fillStyle = GOLD[v & 3]; g.fillRect(x, y, s, s);
      g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(x + 2, y + 2, TILE - 4, 3);
      g.strokeStyle = "rgba(160,110,20,.35)"; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
      return true;
    }
    if (t === T.HEAVEN_LAKE) {
      g.fillStyle = LAKE[v & 3]; g.fillRect(x, y, s, s);
      if (h < 0.12) { g.fillStyle = "rgba(255,255,255,.75)"; g.beginPath(); g.arc(x + 4 + h * 200, y + 6 + h * 150, 1.8, 0, Math.PI * 2); g.fill(); }
      if (at(0, -1) !== T.HEAVEN_LAKE) { g.fillStyle = "rgba(255,255,255,.65)"; g.fillRect(x, y, s, 4); }
      return true;
    }
    if (t === T.HALO_FLOOR) {
      const devil = v === 1;
      g.fillStyle = devil ? ((tx + ty) & 1 ? "#3b0c10" : "#46111a") : ((tx + ty) & 1 ? "#fff6dc" : "#fbefc8"); g.fillRect(x, y, s, s);
      if (devil && h < 0.25) { g.strokeStyle = "rgba(255,90,40,.55)"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + h * 100, y + 4); g.lineTo(x + 16, y + 16); g.lineTo(x + 30 - h * 40, y + 28); g.stroke(); }
      if (!devil && h < 0.25) { g.strokeStyle = "rgba(210,170,60,.4)"; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y + h * 120); g.lineTo(x + TILE, y + 30 - h * 80); g.stroke(); }
      return true;
    }
    if (t === T.CLOUD_PILLAR) {
      g.fillStyle = "rgba(90,110,150,.25)"; g.beginPath(); g.ellipse(x + 18, y + 22, 13, 7, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffffff"; g.beginPath(); g.arc(x + 16, y + 15, 12, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#d7e1f2"; g.lineWidth = 2; g.beginPath(); g.arc(x + 16, y + 15, 8, 0, Math.PI * 2); g.stroke();
      g.fillStyle = "#ffe08a"; g.beginPath(); g.arc(x + 16, y + 15, 3, 0, Math.PI * 2); g.fill();
      return true;
    }
    if (t === T.HEAVEN_GATE) {
      g.fillStyle = "#fffdf5"; g.fillRect(x + 1, y, TILE - 2, s);
      g.fillStyle = "#e8c35a"; for (let k = 4; k < TILE; k += 8) g.fillRect(x + k, y, 3, s);
      return true;
    }
    return true;
  }

  // ------------------------------------------------------------------ the world on top of the ground
  function pearlyGates(ctx, cx, top, w, now, label) {
    ctx.save();
    const bob = Math.sin(now / 900) * 2;
    ctx.fillStyle = "rgba(255,240,180,.18)"; ctx.beginPath(); ctx.ellipse(cx, top + 24, w * 0.75, 60, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#d9b04a"; ctx.lineWidth = 3;
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.roundRect(cx + sx * w / 2 - 10, top - 46, 20, 110, 6); ctx.fill(); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(cx, top - 40, w / 2, Math.PI, 0); ctx.lineWidth = 8; ctx.strokeStyle = "#fffdf5"; ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = "#d9b04a"; ctx.stroke();
    ctx.strokeStyle = "#e8c35a"; ctx.lineWidth = 3; for (let k = -w / 2 + 18; k <= w / 2 - 18; k += 14) { ctx.beginPath(); ctx.moveTo(cx + k, top - 40); ctx.lineTo(cx + k, top + 62); ctx.stroke(); }
    ctx.font = "900 13px Outfit,system-ui,sans-serif"; ctx.textAlign = "center";
    const tw = ctx.measureText(label).width + 20;
    ctx.fillStyle = "rgba(30,36,70,.86)"; ctx.fillRect(cx - tw / 2, top - w / 2 - 72 + bob, tw, 22);
    ctx.fillStyle = "#ffe7a3"; ctx.fillText(label, cx, top - w / 2 - 56 + bob);
    ctx.restore();
  }
  function label(ctx, x, y, text, col = "#fff7dc") {
    ctx.save(); ctx.font = "900 14px Outfit,system-ui,sans-serif"; ctx.textAlign = "center";
    const w = ctx.measureText(text).width + 20; ctx.fillStyle = "rgba(30,36,70,.82)"; ctx.fillRect(x - w / 2, y - 17, w, 23);
    ctx.fillStyle = col; ctx.fillText(text, x, y); ctx.restore();
  }
  // Under the players: arena rims, signs, the gates, Bob's ghost.
  function drawWorld(ctx, now, left, top, vw, vh) {
    const inView = (x, y, m = 300) => x > left - m && x < left + vw + m && y > top - m && y < top + vh + m;
    // Gate Isle's gate (hidden under the blackout when you can't go)
    const g = SEA_ISLANDS.find((i) => i.id === "gate");
    if (g && inView(g.gateX, g.gateY) && rebirths() >= g.rebirth) pearlyGates(ctx, g.gateX, g.gate[1] * TILE, 4 * TILE, now, "☁ GATE TO HEAVEN");
    if (!inView((HEAVEN.x0 + HEAVEN.w / 2) * TILE, (HEAVEN.y0 + HEAVEN.h / 2) * TILE, 4000)) return;
    for (const k of ["devil", "angel"]) {
      const a = HEAVEN_SPOTS[k]; if (!inView(a.x, a.y, a.r + 200)) continue;
      ctx.save(); ctx.lineWidth = 6; ctx.strokeStyle = k === "devil" ? `rgba(255,70,40,${0.55 + 0.25 * Math.sin(now / 300)})` : `rgba(255,214,102,${0.6 + 0.25 * Math.sin(now / 420)})`;
      ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      label(ctx, a.x, a.y - a.r - 18, k === "devil" ? "😈 THE DEVIL'S PIT" : "😇 THE ANGEL'S COURT", k === "devil" ? "#ff9a7a" : "#ffe7a3");
    }
    pearlyGates(ctx, HEAVEN_SPOTS.exitX, (HEAVEN_CLOUD.y0 + 92) * TILE, 6 * TILE, now, "BACK TO THE SEA");
    for (const b of Object.values(HEAVEN_SHOPS)) if (inView(b.doorX, b.doorY)) label(ctx, b.doorX, b.y0 * TILE - 10, b.name.toUpperCase(), "#ffe7a3");
    if (d.bobKilled?.() && inView(HEAVEN_SPOTS.ghostX, HEAVEN_SPOTS.ghostY)) {
      ctx.save(); ctx.globalAlpha = 0.5 + 0.12 * Math.sin(now / 700);
      d.drawPlayer?.(HEAVEN_SPOTS.ghostX, HEAVEN_SPOTS.ghostY - 4 - Math.sin(now / 600) * 4, "Bob's Ghost", 200, 1, 1, false, 0, 1, 0, { s: "default", a: {} }, now, "bob");
      ctx.globalAlpha = 0.9; ctx.strokeStyle = "#ffe08a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(HEAVEN_SPOTS.ghostX, HEAVEN_SPOTS.ghostY - 40, 13, 4, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }
  // Horns, wings and halos for the heavenly enemies (drawn right after the body).
  function drawBossDecor(ctx, x, y, name, now, scale = 1) {
    if (name !== "The Devil" && name !== "The Angel" && name !== "Seraph") return;
    ctx.save(); ctx.translate(x, y);
    const s = name === "Seraph" ? 1.7 : 2.9;
    if (name === "The Devil") {
      ctx.fillStyle = "#7a0d12"; ctx.strokeStyle = "#1a0204"; ctx.lineWidth = 2;
      for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 9 * s, -18 * s); ctx.quadraticCurveTo(sx * 17 * s, -30 * s, sx * 12 * s, -38 * s); ctx.lineTo(sx * 5 * s, -22 * s); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.globalAlpha = 0.35 + 0.15 * Math.sin(now / 200); ctx.fillStyle = "#ff4b1f"; ctx.beginPath(); ctx.arc(0, 0, 26 * s, 0, Math.PI * 2); ctx.fill();
    } else {
      const flap = Math.sin(now / 260) * 0.15;
      ctx.fillStyle = "rgba(255,255,255,.88)"; ctx.strokeStyle = "#e6c870"; ctx.lineWidth = 1.5;
      for (const sx of [-1, 1]) { ctx.save(); ctx.scale(sx, 1); ctx.rotate(flap); ctx.beginPath(); ctx.moveTo(8 * s, -4 * s); ctx.quadraticCurveTo(34 * s, -26 * s, 30 * s, 6 * s); ctx.quadraticCurveTo(20 * s, 0, 8 * s, 6 * s); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
      ctx.strokeStyle = "#ffd84a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, -26 * s, 9 * s, 3 * s, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
  // Over everything: boomerangs in flight and the axe coming down.
  function drawTop(ctx, now) {
    for (const b of st.booms) {
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(now / 60);
      ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = 7; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(-14, -6); ctx.quadraticCurveTo(0, 6, 14, -6); ctx.stroke();
      ctx.strokeStyle = "#e0b070"; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
    }
    const keep = [];
    for (const f of st.effects) {
      const age = now - f.at; if (age > 700) continue; keep.push(f);
      const k = age / 700;
      ctx.save(); ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.6 + k * 0.5), 0, Math.PI * 2); ctx.stroke();
      ctx.font = `${Math.round(30 - k * 6)}px system-ui`; ctx.textAlign = "center"; ctx.fillText("🪓", f.x, f.y + 10 - (1 - k) * 30);
      ctx.restore();
    }
    st.effects = keep;
  }

  // ------------------------------------------------------------------ messages
  function onEvent(ev) {
    if (ev[0] === 84) { st.effects.push({ x: ev[2], y: ev[3], r: ev[4], at: performance.now() }); d.sfx?.("boom", { vol: 0.6 }); return true; }
    if (ev[0] === 85) { d.sfx?.("throw", { vol: 0.7 }); return true; }
    return false;
  }
  function onSnapshot(m) { st.booms = Array.isArray(m.booms) ? m.booms.map(([id, x, y]) => ({ id, x, y })) : []; }
  function handle(m) {
    if (m.t !== "heaven") return false;
    if (m.k === "arrived") { st.inHeaven = true; d.toast?.("☁ You're in Heaven. The pearly gates take you back."); d.sfx?.("victory", { vol: 0.6 }); }
    else if (m.k === "left") { st.inHeaven = false; st.fish = null; }
    else if (m.k === "ghost") {
      if (m.done) { close(); d.toast?.("You'll tell him."); }
      else showDialog("Bob's Ghost", m.line, [["OK", () => d.send({ t: "heaven", a: "ghost", ok: true })]]);
    }
    else if (m.k === "kid") { st.kid = m; renderKid(); }
    else if (m.k === "book") { st.book = m; renderBook(); }
    else if (m.k === "catch") {
      const f = HEAVEN_FISH[m.fish];
      d.sfx?.(f.tier >= 4 ? "victory" : "fishCatch");
      d.toast?.(`${f.emoji} ${f.name}${m.first ? " (new in your Heavenly Fish Book)" : ""} · +${fmt(m.pts)} points, +${fmt(m.xp)} XP${m.hold ? " into the hold" : ""}${m.page ? ` · a page of the Heavenly Fish Book is done: +${fmt(m.page.points)} points, +${fmt(m.page.xp)} XP, +${fmt(m.page.doubloons)} doubloons` : ""}`);
      if (st.book) { st.book.book[m.fish] = (st.book.book[m.fish] || 0) + 1; }
    }
    return true;
  }

  // ------------------------------------------------------------------ panels
  function showDialog(title, line, buttons = []) {
    build(); panelEl.hidden = false; st.panel = "dialog";
    panelEl.innerHTML = `<div class="box" tabindex="-1"><h2>${esc(title)} <button class="x" data-close>✕</button></h2><div class="line">"${esc(line)}"</div><div style="display:flex;gap:8px">${buttons.map(([t], i) => `<button class="go" data-b="${i}">${esc(t)}</button>`).join("")}</div></div>`;
    panelEl.querySelector("[data-close]").onclick = close;
    panelEl.querySelectorAll("[data-b]").forEach((b) => (b.onclick = () => buttons[Number(b.dataset.b)][1]()));
    panelEl.querySelector(".box").focus();
  }
  function renderKid() {
    const m = st.kid; if (!m) return;
    build(); panelEl.hidden = false; st.panel = "kid";
    let html = `<div class="box" tabindex="-1"><h2>Bob's Kid <button class="x" data-close>✕</button></h2><div class="line">"${esc(m.line)}"</div>`;
    if (m.shop) {
      const pts = Number(d.getStats?.()?.points) || 0;
      html += `<div class="sub" style="margin-bottom:8px;color:#b9c6dc">Switching weapons costs ${fmt(m.cost)} points. A Sword of Life or Death becomes an Axe or Boomerang of Life or Death.</div><div class="hvWeapons">`;
      for (const [id, w] of Object.entries(WEAPONS)) {
        const on = m.weapon === id;
        html += `<div class="${on ? "on" : ""}"><b>${w.icon} ${esc(w.name)}</b><small>${esc(w.desc)}</small>${on ? `<button class="go" disabled>Using it</button>` : `<button class="go" data-w="${id}" ${pts >= m.cost ? "" : "disabled"}>Switch · ${fmt(m.cost)} pts</button>`}</div>`;
      }
      html += `</div>`;
    }
    panelEl.innerHTML = html + `</div>`;
    panelEl.querySelector("[data-close]").onclick = close;
    panelEl.querySelectorAll("[data-w]").forEach((b) => (b.onclick = () => { b.disabled = true; d.send({ t: "heaven", a: "weapon", id: b.dataset.w }); }));
    panelEl.querySelector(".box").focus();
  }
  function renderBook() {
    const m = st.book; if (!m) return;
    build(); panelEl.hidden = false; st.panel = "book";
    const book = m.book || [], pages = Number(m.pages) || 0, have = book.filter((n) => n > 0).length;
    let html = `<div class="box" tabindex="-1"><h2>📖 Heavenly Fish Book · ${have}/${HEAVEN_FISH.length} <button class="x" data-close>✕</button></h2>`;
    html += `<div class="hvPages">${TIER_NAMES.map((n, t) => { const r = HEAVEN_BOOK_REWARDS[t], all = HEAVEN_FISH.filter((f) => f.tier === t), got = all.filter((f) => book[HEAVEN_FISH.indexOf(f)] > 0).length;
      return `<span class="${pages & (1 << t) ? "done" : ""}" title="+${fmt(r.points)} points, +${fmt(r.xp)} XP, +${r.doubloons} doubloons">${n} ${got}/${all.length}</span>`; }).join("")}<span class="${pages & 64 ? "done" : ""}" title="+${fmt(HEAVEN_BOOK_COMPLETE.points)} points">Whole book</span></div><div class="hvBook">`;
    HEAVEN_FISH.forEach((f, i) => { const n = book[i] || 0; html += n ? `<span style="color:${TIER_COLORS[f.tier]}">${f.emoji} ${esc(f.name)} ×${n}</span>` : `<span class="no">??? (${TIER_NAMES[f.tier]})</span>`; });
    const ex = m.exotics || {}, exHave = HEAVEN_EXOTICS.filter((f) => ex[f.id] > 0).length;
    html += `</div><h2 style="margin-top:14px;font-size:17px">🌟 Heavenly Exotics · ${exHave}/${HEAVEN_EXOTICS.length}${m.exoticsDone ? " · complete" : ""}</h2><div class="hvBook">`;
    for (const f of HEAVEN_EXOTICS) html += ex[f.id] > 0 ? `<span style="color:#39f0d8">${f.emoji} ${esc(f.name)} ×${ex[f.id]}</span>` : `<span class="no">??? (${f.from === "rod" ? "hooked on a rod" : f.from === "npcPirate" ? "a Seraphic Raider's hold" : f.from === "npcFisher" ? "a Cloud Trawler's hold" : "a Heavenly Navy ship's hold"})</span>`;
    panelEl.innerHTML = html + `</div></div>`;
    panelEl.querySelector("[data-close]").onclick = close;
    panelEl.querySelector(".box").focus();
  }
  function close() { if (panelEl) panelEl.hidden = true; st.panel = null; d.panelChanged?.(false); }
  const isOpen = () => !!panelEl && !panelEl.hidden;

  // ------------------------------------------------------------------ F and the prompt
  function promptFor(me) {
    if (!me || me.dead) return null;
    if (nearHeavenGate(me.x, me.y)) return rebirths() >= HEAVEN_REBIRTH ? "Go through the gate to Heaven" : null;
    if (!insideHeaven(me.x, me.y)) {
      if (d.bobKilled?.() && Math.hypot(me.x - BOB_NPC.x, me.y - BOB_NPC.y) <= 125 && power().bobMessage) return null; // the normal "talk to Bob's kid" button does it
      return null;
    }
    if (nearHeavenExit(me.x, me.y)) return "Go back down to the sea";
    if (d.bobKilled?.() && nearBobGhost(me.x, me.y)) return "Talk to Bob's ghost";
    return null;
  }
  function pressF(me) {
    if (!me) return false;
    if (nearHeavenGate(me.x, me.y) && rebirths() >= HEAVEN_REBIRTH) { d.send({ t: "heaven", a: "enter" }); return true; }
    if (!insideHeaven(me.x, me.y)) return false;
    if (nearHeavenExit(me.x, me.y)) { d.send({ t: "heaven", a: "exit" }); return true; }
    if (d.bobKilled?.() && nearBobGhost(me.x, me.y)) { d.send({ t: "heaven", a: "ghost" }); return true; }
    return false;
  }
  function updateHud(me) {
    build();
    const p = promptFor(me);
    promptEl.hidden = !p || isOpen();
    if (p) promptEl.innerHTML = `<b>F</b> · ${esc(p)}`;
    // the Heavenly Fish Book, any time you're up there (the fish come from boats)
    const show = me && insideHeaven(me.x, me.y) && !isOpen();
    fishEl.hidden = !show;
    if (show && !fishEl.dataset.ready) { fishEl.dataset.ready = "1"; fishEl.innerHTML = `<button type="button" data-book>📖 Heavenly Fish Book</button>`; fishEl.querySelector("[data-book]").onclick = () => d.send({ t: "heaven", a: "book" }); }
  }
  // Bob's kid (by Bob's old spot): ask the server what he has to say.
  function talkToKid() { d.send({ t: "heaven", a: "kid" }); }

  return { st, drawGroundTile, drawWorld, drawBossDecor, drawTop, onEvent, onSnapshot, handle, pressF, updateHud, isOpen, close, talkToKid, inHeaven: (x, y) => insideHeaven(x, y) };
}
