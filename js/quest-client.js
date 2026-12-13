// v50 — the 150-quest chain on the page: a small tracker under your name, a Quest Log with every quest,
// and a calm (non-flashing) banner when you finish one. The quest list itself lives in shared/quests.js,
// the same file the server uses.
import { QUESTS, QUEST_COUNT } from "./shared/quests.js";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (n) => Math.floor(Number(n) || 0).toLocaleString("en-US");

// Progress shown in the quest's own words: miles, points, XP, damage, or a plain count.
function progressText(def, p) {
  const shown = (v) => {
    if (def.kind === "sail" || def.kind === "deepSail") return `${(Math.floor(v * 10) / 10).toLocaleString("en-US")} nm`;
    if (def.kind === "unload" || def.kind === "plunder") return `${fmt(v * 100)} pts`;
    if (def.kind === "xp") return `${fmt(v * 1000)} XP`;
    if (def.kind === "youDamage") return `${fmt(v * 1000)}`;
    return fmt(v);
  };
  return `${shown(Math.min(p, def.amount))} / ${shown(def.amount)}`;
}

const CSS = `
#questHud{position:fixed;top:calc(max(10px, env(safe-area-inset-top)) + 46px);right:10px;z-index:7;width:min(270px,calc(100vw - 20px));background:rgba(13,26,31,.86);border:1px solid rgba(255,209,102,.35);border-radius:12px;padding:8px 10px 9px;color:#eef5ec;font:600 12px Outfit,system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.3);user-select:none}
#questHud:hover{border-color:#ffd166}
#questHud .qh{display:flex;justify-content:space-between;align-items:center;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#ffd166;margin-bottom:3px}
#questHud .qh span{color:#9fb6c8;letter-spacing:0;text-transform:none;font-weight:600}
#questHud .qt{font-size:13px;line-height:1.3;font-weight:700}
#questHud .bar{height:6px;border-radius:99px;background:rgba(255,255,255,.1);margin-top:6px;overflow:hidden}
#questHud .bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#3fae6a,#ffd166);transition:width .35s ease}
#questHud .qp{margin-top:3px;font-size:11px;color:#9fb6c8;display:flex;justify-content:space-between}
#questHud.min .qt,#questHud.min .bar,#questHud.min .qp{display:none}
#questDone{position:fixed;top:262px;left:50%;transform:translateX(-50%);z-index:40;pointer-events:none;background:rgba(14,40,26,.95);border:2px solid #3fae6a;border-radius:14px;padding:10px 18px;color:#eef5ec;text-align:center;font:600 13px Outfit,system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.45);opacity:1;transition:opacity .6s ease;max-width:min(520px,92vw)}
#questDone b{display:block;font-size:17px;font-weight:900;color:#9df0b8}#questDone .rw{color:#ffd166;font-weight:800}#questDone .nx{margin-top:4px;color:#cfe0ea;font-size:12px}
#questDone .fst{color:#ffd166;font-weight:800;margin:2px 0 3px}#questDone.out{opacity:0}#questDone[hidden]{display:none}
#questLog{position:fixed;inset:0;z-index:60;background:rgba(4,10,14,.6);display:flex;align-items:flex-start;justify-content:center;padding-top:max(16px,6vh)}
#questLog[hidden]{display:none}
#questLog .box{width:min(560px,calc(100vw - 20px));max-height:calc(100vh - max(32px,12vh));display:flex;flex-direction:column;background:#0d1a1f;border:1px solid rgba(255,209,102,.35);border-radius:16px;color:#eef5ec;font:500 13px Outfit,system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.5)}
#questLog .top{display:flex;align-items:center;justify-content:space-between;padding:14px 16px 10px;border-bottom:1px solid rgba(255,255,255,.08)}
#questLog .top h2{margin:0;font:900 19px Outfit,system-ui,sans-serif}#questLog .top small{color:#9fb6c8;display:block;font-weight:600}
#questLog .top button{background:none;border:0;color:#9fb6c8;font-size:20px;cursor:pointer;padding:2px 6px}
#questLog .all{overflow:auto;padding:6px 10px 14px}
#questLog .grp{font:800 10.5px Outfit,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#7f97a8;margin:12px 6px 4px}
#questLog .q{display:grid;grid-template-columns:34px 1fr auto;gap:8px;align-items:center;padding:6px 8px;border-radius:9px}
#questLog .q .n{font:800 12px Outfit,system-ui,sans-serif;color:#7f97a8;text-align:right}
#questLog .q .r{font-size:10.5px;color:#9fb6c8;white-space:nowrap;text-align:right}
#questLog .q.done{opacity:.5}#questLog .q.done .n::before{content:"✓ ";color:#3fae6a}
#questLog .q.cur{background:rgba(255,209,102,.1);border:1px solid rgba(255,209,102,.45)}#questLog .q.cur .n{color:#ffd166}
#questLog .q.cur .bar{height:5px;border-radius:99px;background:rgba(255,255,255,.1);margin-top:4px;overflow:hidden}#questLog .q.cur .bar i{display:block;height:100%;background:linear-gradient(90deg,#3fae6a,#ffd166)}
#questLog .q.next{opacity:.85}#questLog .q.far{opacity:.55}
#questLog .tag{font-size:10px;font-weight:800;border-radius:6px;padding:1px 5px;margin-right:5px;background:rgba(80,170,255,.16);color:#8fd0ff}
#questLog .tag.land{background:rgba(120,200,120,.15);color:#a6e3a6}#questLog .tag.boss{background:rgba(220,90,90,.2);color:#ffb0b0}#questLog .tag.tok{background:rgba(170,110,255,.2);color:#d6b8ff}
#questLog .note{margin:8px 8px 0;padding:8px 10px;border-radius:9px;background:rgba(255,255,255,.04);color:#9fb6c8;font-size:11.5px}
@media (max-width:700px){#questHud{top:auto;bottom:calc(max(10px, env(safe-area-inset-bottom)) + 250px);right:8px;width:min(210px,52vw);font-size:11px;padding:6px 8px}#questHud .qt{font-size:11.5px}}
`;

export function createQuests(d) {
  let st = null, hud, log, done, built = false, lastRender = "";
  function build() {
    if (built) return; built = true;
    const style = document.createElement("style"); style.textContent = CSS; document.head.appendChild(style);
    hud = document.createElement("div"); hud.id = "questHud"; hud.hidden = true; hud.title = "Open the Quest Log"; document.body.appendChild(hud);
    hud.addEventListener("click", () => openLog());
    done = document.createElement("div"); done.id = "questDone"; done.hidden = true; document.body.appendChild(done);
    log = document.createElement("div"); log.id = "questLog"; log.hidden = true; document.body.appendChild(log);
    log.addEventListener("click", (e) => { if (e.target === log || e.target.closest("[data-close]")) closeLog(); });
    window.addEventListener("keydown", (e) => { if (!log.hidden && e.key === "Escape") { e.stopPropagation(); closeLog(); } }, true);
  }
  const tagOf = (q) => q.kind === "megaBoss" || q.kind === "you" || q.kind === "summonMegaBoss" ? ["boss", "BOSS"]
    : /^token/.test(q.kind) || q.kind === "ultra" || (q.n >= 110 && q.n <= 125) ? ["tok", "TOKENS & SHOPS"] : q.sea ? ["sea", "SEA"] : ["land", "LAND"];
  function renderHud() {
    build();
    if (!st || (d.released && !d.released())) { hud.hidden = true; return; } // quests arrive with the v50 release
    hud.hidden = false;
    if (st.n > QUEST_COUNT) {
      hud.innerHTML = `<div class="qh">📜 Quests <span>all ${QUEST_COUNT} done</span></div><div class="qt">🏆 You've completed every quest!</div>`;
      return;
    }
    const def = QUESTS[st.n - 1], pct = Math.max(0, Math.min(100, (st.p / def.amount) * 100));
    const key = `${st.n}|${Math.floor(pct)}|${progressText(def, st.p)}`;
    if (key === lastRender) return; lastRender = key;
    hud.innerHTML = `<div class="qh">📜 Quest ${st.n} / ${QUEST_COUNT} <span>Quest Log ›</span></div><div class="qt">${esc(def.text)}</div>
      <div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div><div class="qp"><span>${esc(progressText(def, st.p))}</span><span>+${fmt(def.reward.points)} pts</span></div>`;
  }
  function openLog() {
    build(); if (!st || (d.released && !d.released())) return;
    const cur = Math.min(st.n, QUEST_COUNT + 1);
    let h = `<div class="box"><div class="top"><div><h2>📜 Quest Log</h2><small>${cur > QUEST_COUNT ? `All ${QUEST_COUNT} complete` : `Quest ${cur} of ${QUEST_COUNT} · ${cur - 1} done`}</small></div><button data-close aria-label="Close">✕</button></div><div class="all">
      <div class="note">One quest at a time, in order, each a little harder than the last. Only what you do <b>after</b> a quest becomes your current one counts towards it.</div>`;
    for (const q of QUESTS) {
      if ((q.n - 1) % 10 === 0) h += `<div class="grp">Quests ${q.n}–${Math.min(q.n + 9, QUEST_COUNT)}</div>`;
      const cls = q.n < cur ? "done" : q.n === cur ? "cur" : q.n <= cur + 3 ? "next" : "far";
      const [tc, tl] = tagOf(q);
      const rw = `+${fmt(q.reward.points)} pts${q.reward.doubloons ? ` · 🪙${q.reward.doubloons}` : ""}`;
      h += `<div class="q ${cls}" ${q.n === cur ? 'data-cur="1"' : ""}><span class="n">${q.n}</span><div><span class="tag ${tc}">${tl}</span>${esc(q.text)}${q.n === cur
        ? `<div class="bar"><i style="width:${Math.min(100, (st.p / q.amount) * 100).toFixed(1)}%"></i></div><small style="color:#9fb6c8">${esc(progressText(q, st.p))}</small>` : ""}</div><span class="r">${rw}</span></div>`;
    }
    h += `</div></div>`;
    log.innerHTML = h; log.hidden = false; d.panelChanged?.(true);
    log.querySelector("[data-cur]")?.scrollIntoView({ block: "center" });
  }
  function closeLog() { if (!log || log.hidden) return; log.hidden = true; d.panelChanged?.(false); }
  function celebrate(n, reward, next, first) {
    build();
    const nd = next && next.n <= QUEST_COUNT ? QUESTS[next.n - 1] : null;
    done.innerHTML = `<b>✅ Quest ${n} complete!</b>${first ? `<div class="fst">🏁 First on the server! Your name is on Legends Isle.</div>` : ""}<span class="rw">+${fmt(reward.points)} points · +${fmt(reward.xp)} XP${reward.doubloons ? ` · +${reward.doubloons} 🪙` : ""}</span>
      <div class="nx">${nd ? `Next up, quest ${nd.n}: ${esc(nd.text)}` : `🏆 That was the last one. Every quest is complete!`}</div>`;
    done.hidden = false; done.classList.remove("out");
    clearTimeout(done._a); clearTimeout(done._b);
    done._a = setTimeout(() => done.classList.add("out"), 5200); done._b = setTimeout(() => { done.hidden = true; }, 5900);
  }
  return {
    handle(m) {
      if (m.t === "quest") { st = m.q; renderHud(); if (!log?.hidden) openLog(); return true; }
      if (m.t === "questDone") { st = m.next; lastRender = ""; renderHud(); celebrate(m.n, m.reward, m.next, !!m.first); if (!log?.hidden) openLog(); return true; }
      return false;
    },
    onStats(q) { if (q && typeof q.n === "number") { st = q; renderHud(); } },
    refresh() { lastRender = ""; renderHud(); if (d.released && !d.released()) closeLog(); },
    current: () => st?.n || 0, // the quest you're on right now (151 = all done)
    isOpen: () => !!log && !log.hidden,
    close: closeLog,
    hide(h) { build(); hud.style.display = h ? "none" : ""; },
  };
}
