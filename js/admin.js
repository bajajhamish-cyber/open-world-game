// v47 — Admin spectator + possession panel.
// Everything that matters is enforced by the server (it only honours these messages from the verified
// bajajhamish account). This file is just the panel, the little HUD strip and the control hooks.
//
//   The panel opens and closes with a typed letter sequence; only a hash of it is kept here, and nothing on screen
//   points to it. The first open also sends you into spectator mode.
//   CLICK .... while spectating, left-click any enemy in the world to become it (v49: no more enemy list)
//   WASD ..... fly (spectating) / walk (possessing)       mouse ... aim
//   E / left-click ... swing    Q / right-click ... jab   R ... special / ground slam   Shift ... dash
const ATK_E = 1, ATK_Q = 2, ABILITY_1 = 3, ABILITY_SHIFT = 5;
const SEQ_LEN = 7, SEQ_HASH = 3111913318;
function seqHash(str) { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }

const CSS = `
body.admActive #abilities{display:none !important}
#admHud{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:60;padding:7px 16px;border-radius:999px;
  background:rgba(20,10,34,.82);border:1px solid rgba(190,130,255,.6);color:#f1e6ff;font:600 13px/1.2 system-ui,sans-serif;
  letter-spacing:.2px;pointer-events:none;box-shadow:0 4px 18px rgba(120,60,200,.35);white-space:nowrap}
#admHud b{color:#ffd86b}
#admPanel{position:fixed;top:56px;right:12px;width:min(340px,calc(100vw - 24px));max-height:calc(100vh - 80px);overflow:auto;z-index:61;
  background:rgba(14,10,26,.93);border:1px solid rgba(190,130,255,.55);border-radius:14px;color:#efe7ff;
  font:13px/1.35 system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.55);padding:12px 12px 14px}
#admPanel[hidden]{display:none}
#admPanel h3{margin:0 0 2px;font-size:15px;display:flex;align-items:center;justify-content:space-between;gap:8px}
#admPanel h4{margin:12px 0 5px;font-size:11px;text-transform:uppercase;letter-spacing:.9px;color:#bfa6ee}
#admPanel .admSub{color:#a995d0;font-size:12px;margin-bottom:6px}
#admPanel button{font:inherit;cursor:pointer;color:#fff;background:#3a2766;border:1px solid #6b4cb0;border-radius:8px;padding:6px 10px}
#admPanel button:hover{background:#4d348a}
#admPanel button.admDanger{background:#6a2430;border-color:#b0485a}
#admPanel button.admDanger:hover{background:#8a2e3d}
#admPanel button.admGo{background:#1f6b46;border-color:#3fb883}
#admPanel button.admGo:hover{background:#27895b}
#admPanel .admRow{display:flex;gap:6px;flex-wrap:wrap}
#admPanel .admRow button{flex:1 1 auto}
#admPanel label.admChk{display:flex;gap:7px;align-items:center;margin:5px 0;cursor:pointer}
#admPanel .admHint{padding:8px 10px;border-radius:8px;background:rgba(255,216,107,.09);border:1px solid rgba(255,216,107,.35);color:#ffe9a8}
#admPanel .admGrid{display:grid;grid-template-columns:1fr 1fr;gap:5px}
#admPanel .admKeys{font-size:12px;color:#cdbdf0;line-height:1.55}
#admPanel kbd{background:#2b1f4a;border:1px solid #5a4391;border-radius:4px;padding:0 5px;font:600 11px ui-monospace,monospace;color:#ffd86b}
#admErr{color:#ff9aa6;font-size:12px;min-height:16px;margin-top:6px}
`;

export function createAdmin({ send, setAtk, resetPrediction, toast }) {
  const st = {
    isAdmin: false, mode: 0, bodyId: 0, bodyName: "", bodyKind: "", special: null, god: false, mercy: false,
    types: [], panelOpen: false,
  };
  let panel = null, hud = null, built = false, typed = "";

  function build() {
    if (built) return; built = true;
    const style = document.createElement("style"); style.textContent = CSS; document.head.appendChild(style);
    hud = document.createElement("div"); hud.id = "admHud"; hud.hidden = true; document.body.appendChild(hud);
    panel = document.createElement("section"); panel.id = "admPanel"; panel.hidden = true;
    panel.setAttribute("aria-label", "Admin troll panel");
    panel.addEventListener("pointerdown", (e) => e.stopPropagation());
    document.body.appendChild(panel);
    panel.addEventListener("click", onPanelClick);
    panel.addEventListener("change", onPanelChange);
  }

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function renderPanel() {
    if (!built || !st.panelOpen) return;
    const modeText = st.mode === 0 ? "Playing normally" : st.mode === 1 ? "Spectating (invisible)" : `Possessing <b>${esc(st.bodyName)}</b>`;
    let html = `<h3>🎭 Troll panel <button data-act="close" title="Close">✕</button></h3>
      <div class="admSub">Mode: ${modeText}</div>`;
    if (st.mode === 0) {
      html += `<div class="admRow"><button class="admGo" data-act="spec-on">Leave my body &amp; spectate</button></div>`;
    } else {
      html += `<div class="admRow">${st.mode === 2 ? '<button data-act="release">Release body</button>' : ""}
        <button class="admDanger" data-act="spec-off">Return to my character</button></div>
        <h4>Options</h4>
        <label class="admChk"><input type="checkbox" data-opt="god" ${st.god ? "checked" : ""}> Invincible body</label>
        <label class="admChk"><input type="checkbox" data-opt="mercy" ${st.mercy ? "checked" : ""}> Mercy mode (your attacks can't kill anyone)</label>
        <h4>Become a live enemy</h4>
        <div class="admHint">${st.mode === 1
          ? "<b>Click any enemy</b> in the world to become it. Fly around with <kbd>WASD</kbd>; the enemy under your cursor gets a gold ring."
          : "Press <b>Release body</b>, then click another enemy in the world to switch."}</div>
        <h4>Spawn &amp; become</h4>
        <div class="admGrid">${st.types.map((t) => `<button data-spawn="${esc(t.id)}">${esc(t.label)}</button>`).join("")}</div>
        <h4>Controls</h4>
        <div class="admKeys"><kbd>WASD</kbd> move/fly · mouse aims<br><kbd>E</kbd> / left-click swing · <kbd>Q</kbd> / right-click jab<br>
        <kbd>R</kbd> special or ground slam · <kbd>Shift</kbd> dash<br>
        Elites aren't leashed: walk them straight out of their ring.</div>`;
    }
    html += `<h4>World</h4><div class="admRow"><button class="admGo" data-act="sea-on">🌊 Reveal the sea</button><button class="admDanger" data-act="sea-off">Hide the sea</button></div><div class="admRow"><button class="admGo" data-act="blackbeard">☠ Summon Blackbeard</button></div>
      <div class="admKeys">Revealing zooms everyone's camera out over the ocean, opens the four docks and the three islands. Hiding it stows every ship (nothing is lost) and returns sailors to the island.</div>`;
    html += `<div id="admErr"></div>`;
    panel.innerHTML = html;
  }

  function confirmSea() { try { return window.confirm("Hide the sea again? Every ship goes back to its owner's harbour."); } catch { return true; } }
  function setErr(text) { const el = panel && panel.querySelector("#admErr"); if (el) el.textContent = text || ""; }

  function onPanelClick(e) {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.act === "close") return setPanel(false);
    if (b.dataset.act === "spec-on") return send({ t: "admSpec", on: true });
    if (b.dataset.act === "spec-off") return send({ t: "admSpec", on: false });
    if (b.dataset.act === "release") return send({ t: "admRelease" });
    if (b.dataset.act === "sea-on") return send({ t: "admSea", on: true });
    if (b.dataset.act === "blackbeard") return send({ t: "admBlackbeard" });
    if (b.dataset.act === "sea-off") { if (confirmSea()) send({ t: "admSea", on: false }); return; }
    if (b.dataset.spawn) return send({ t: "admPossess", spawn: b.dataset.spawn });
  }
  function onPanelChange(e) {
    const o = e.target.dataset && e.target.dataset.opt; if (!o) return;
    send({ t: o === "god" ? "admGod" : "admMercy", on: !!e.target.checked });
    st[o] = !!e.target.checked;
  }

  function setPanel(open) {
    build();
    st.panelOpen = !!open;
    panel.hidden = !open;
    if (open) renderPanel();
  }

  function updateHud() {
    if (!built) return;
    document.body.classList.toggle("admActive", st.mode >= 1);
    hud.hidden = st.mode === 0;
    if (st.mode === 1) hud.innerHTML = `👻 <b>SPECTATING</b> · click an enemy to become it · WASD to fly`;
    else if (st.mode === 2) hud.innerHTML = `🎭 You are <b>${esc(st.bodyName)}</b> · E/Q attack · R special · Shift dash`;
  }

  return {
    get isAdmin() { return st.isAdmin; },
    get active() { return st.mode >= 1; },
    get mode() { return st.mode; },
    get bodyId() { return st.bodyId; },
    get canPick() { return st.isAdmin && st.mode === 1; }, // spectating with no body: clicking an enemy possesses it
    pick(id) { if (st.isAdmin && st.mode === 1 && Number.isFinite(id)) send({ t: "admPossess", id }); },

    // Returns true when the key was consumed by the admin layer.
    onKey(e) {
      if (!st.isAdmin) return false;
      if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && /^Key[A-Z]$/.test(e.code)) {
        typed = (typed + e.code.slice(3).toLowerCase()).slice(-SEQ_LEN);
        if (typed.length === SEQ_LEN && seqHash(typed) === SEQ_HASH) {
          typed = "";
          const open = !st.panelOpen;
          setPanel(open);
          if (open && st.mode === 0) send({ t: "admSpec", on: true }); // first open = leave your body behind
        }
      }
      if (st.mode === 0) return false;
      if (e.code === "KeyR") { e.preventDefault(); if (!e.repeat && st.mode === 2) setAtk(ABILITY_1); return true; }
      if (e.code === "ShiftLeft" || e.code === "ShiftRight") { e.preventDefault(); if (!e.repeat && st.mode === 2) setAtk(ABILITY_SHIFT); return true; }
      return false;
    },
    mouseAttack(e) { // returns the attack code for a mouse button while possessing, else 0
      if (st.mode !== 2 || e.pointerType === "touch") return 0;
      return e.button === 2 ? ATK_Q : e.button === 0 ? ATK_E : 0;
    },

    onMessage(m) {
      if (m.t === "adminInfo") {
        st.isAdmin = !!m.admin; st.types = Array.isArray(m.types) ? m.types : [];
        build(); // no announcement: nothing on screen points to the panel
      } else if (m.t === "admState") {
        const prev = st.mode; st.mode = m.mode | 0;
        if (m.ret || st.mode === 0) { resetPrediction(m.x, m.y); }
        if (m.died) toast("💀 Your body was destroyed. Back to spectating.");
        else if (st.mode === 2 && m.name) toast(`🎭 You are now ${m.name}!`);
        else if (st.mode === 0 && prev !== 0) toast("Back in your own body.");
        updateHud(); renderPanel();
      } else if (m.t === "admError") {
        toast("⚠ " + String(m.m || "That didn't work."));
        setErr(String(m.m || ""));
      }
    },

    // The server echoes the real state in every snapshot, so a reconnect can never leave us out of sync.
    onSnapshot(m) {
      const a = m.adm;
      const mode = Array.isArray(a) ? (a[0] | 0) : 0;
      const body = Array.isArray(a) ? a[1] | 0 : 0;
      const name = Array.isArray(a) ? String(a[2] || "") : "";
      const god = Array.isArray(a) ? !!a[5] : false, mercy = Array.isArray(a) ? !!a[6] : false;
      const changed = mode !== st.mode || body !== st.bodyId || name !== st.bodyName || god !== st.god || mercy !== st.mercy;
      st.mode = mode; st.bodyId = body; st.bodyName = name; st.god = god; st.mercy = mercy;
      if (Array.isArray(a)) st.bodyKind = String(a[3] || "");
      if (changed) { updateHud(); renderPanel(); }
    },
  };
}
