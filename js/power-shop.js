// Power Plaza: permanent upgrades, five collectible packs, two standard slots and a dedicated Shift slot.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const UPGRADE_DEFS = {
  cooldown: { name: "Quick Hands", icon: "⏱️", desc: "Reduce the cooldown on both E and Q by 10% per level.", costs: [25, 45, 70] },
  range: { name: "Long Reach", icon: "🎯", desc: "Increase the range of both E and Q by 12% per level.", costs: [25, 45, 70] },
  damage: { name: "Power Strike", icon: "💥", desc: "Add 1 damage to both E and Q per level.", costs: [30, 50, 75] },
  health: { name: "Extra Health", icon: "❤️", desc: "Increase your maximum health by 5 per level.", costs: [25, 45, 70] },
};

export const ABILITIES = {
  cinderDash: { name: "Cinder Dash", pack: "Ember Pack", rarity: "common", icon: "💨", cooldown: 10000, desc: "Dash up to 136 game units in the direction you are facing. It deals no damage." },
  ashenSnare: { name: "Ashen Snare", pack: "Ember Pack", rarity: "rare", icon: "🕸️", cooldown: 18000, desc: "Root opponents within 170 game units for 1.4 seconds, stopping their movement but not their attacks." },
  fireball: { name: "Fireball", pack: "Ember Pack", rarity: "legendary", icon: "🔥", cooldown: 28000, desc: "Your original idea: launch a fireball straight ahead. It travels up to 320 game units and deals 4 damage on impact." },
  staticPulse: { name: "Static Pulse", pack: "Storm Pack", rarity: "common", icon: "📡", cooldown: 12000, desc: "Interrupt opponents within 220 game units and silence them for 1.1 seconds, cancelling attacks that are winding up." },
  galePush: { name: "Gale Push", pack: "Storm Pack", rarity: "rare", icon: "🌪️", cooldown: 20000, desc: "Push opponents within 230 game units up to 112 game units away. It deals no direct damage." },
  lightning: { name: "Lightning", pack: "Storm Pack", rarity: "legendary", icon: "⚡", cooldown: 30000, desc: "Your original idea: lightning strikes every opponent within 520 game units, dealing exactly 2 damage to each. It does not need a facing direction." },
  parry: { name: "Parry", pack: "Aegis Pack", rarity: "common", icon: "✨", cooldown: 15000, desc: "Block the next incoming hit within 1 second. It blocks one hit only, then the parry charge is used." },
  sanctuary: { name: "Sanctuary", pack: "Aegis Pack", rarity: "rare", icon: "🌿", cooldown: 22000, desc: "Create a 145-unit healing circle for 3 seconds. Every second, each player inside (including opponents) recovers 2 health, up to their maximum." },
  shield: { name: "Shield", pack: "Aegis Pack", rarity: "legendary", icon: "🛡️", cooldown: 35000, desc: "Your original idea: block all incoming attacks and ability hits for 1 second, including E swings, Q jabs, Fireballs and control effects. It blocks rather than returning damage." },
  lowDash: { name: "Low Dash", pack: "Momentum Pack", rarity: "common", icon: "💨", shiftOnly: true, cooldown: 10000, desc: "Dash 30 game units in the direction of your mouse. Bound exclusively to Shift. Cooldown: 10 seconds." },
  midDash: { name: "Mid Dash", pack: "Momentum Pack", rarity: "rare", icon: "🌬️", shiftOnly: true, cooldown: 10000, desc: "Dash 60 game units in the direction of your mouse. Bound exclusively to Shift. Cooldown: 10 seconds." },
  ultraDash: { name: "Ultra Dash", pack: "Momentum Pack", rarity: "legendary", icon: "⚡", shiftOnly: true, cooldown: 10000, desc: "Dash 100 game units in the direction of your mouse. Bound exclusively to Shift. Cooldown: 10 seconds." },
  riftStep: { name: "Rift Step", pack: "Rift Pack", rarity: "common", icon: "🌀", shiftOnly: true, cooldown: 10000, desc: "Phase-dash 80 game units toward your mouse direction, passing through players but stopping at solid map obstacles. All dash abilities have a 10-second cooldown." },
  gravityWell: { name: "Gravity Well", pack: "Rift Pack", rarity: "rare", icon: "🪐", shiftOnly: true, cooldown: 20000, desc: "Pull opponents and enemies within 210 game units up to 85 units toward you, briefly disrupting their movement." },
  voidBurst: { name: "Void Burst", pack: "Rift Pack", rarity: "legendary", icon: "🌑", shiftOnly: true, cooldown: 26000, desc: "Release a forward cone of rift energy toward your mouse, dealing 3 damage to targets within 175 game units." },
};

export const PACKS = {
  ember: { name: "Ember Pack", icon: "🔥", cost: 60, abilities: ["cinderDash", "ashenSnare", "fireball"] },
  storm: { name: "Storm Pack", icon: "⚡", cost: 70, abilities: ["staticPulse", "galePush", "lightning"] },
  aegis: { name: "Aegis Pack", icon: "🛡️", cost: 65, abilities: ["parry", "sanctuary", "shield"] },
  momentum: { name: "Momentum Pack", icon: "💨", cost: 80, shiftOnly: true, abilities: ["lowDash", "midDash", "ultraDash"] },
  rift: { name: "Rift Pack", icon: "🌀", cost: 90, shiftOnly: true, abilities: ["riftStep", "gravityWell", "voidBurst"] },
};
const RARITY_LABELS = { common: "Common", rare: "Rare", legendary: "Legendary" };
const RARITY_WEIGHTS = { common: 85, rare: 14, legendary: 1 };
const rarityTag = (rarity) => `<span class="rarityTag rarity-${rarity}">${RARITY_LABELS[rarity] || rarity}</span>`;

let state = { points: 0, upgrades: { cooldown: 0, range: 0, damage: 0, health: 0 }, unlocked: [], equipped: [null, null], bindings: ["KeyR", "KeyT"], shiftEquipped: null };
let actionHandler = () => {};
let opened = false;
let tab = "upgrades";
let captureSlot = -1;
let note = "";
let closeHandler = null;

const keyName = (code) => {
  if (!code) return "—";
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return "Num " + code.slice(6);
  if (code.startsWith("F") && /^F\d+$/.test(code)) return code;
  return ({ Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Semicolon: ";", Quote: "'", Backquote: "`", Comma: ",", Period: ".", Slash: "/" })[code] || code;
};

export function setActionHandler(fn) { actionHandler = typeof fn === "function" ? fn : () => {}; }
export function onClose(fn) { closeHandler = fn; }
export function isOpen() { return opened; }
export function getState() { return state; }
export function setState(data) {
  if (!data || typeof data !== "object") return;
  const u = data.upgrades || {};
  const owned = Array.isArray(data.unlocked) ? [...new Set(data.unlocked.filter((id) => ABILITIES[id]))] : [];
  const equipped = Array.isArray(data.equipped) ? data.equipped.slice(0, 2).map((id) => owned.includes(id) && !ABILITIES[id]?.shiftOnly ? id : null) : [null, null];
  const shiftEquipped = owned.includes(data.shiftEquipped) && ABILITIES[data.shiftEquipped]?.shiftOnly ? data.shiftEquipped : null;
  const bindings = Array.isArray(data.bindings) ? data.bindings.slice(0, 2).map((c) => typeof c === "string" ? c : "") : ["KeyR", "KeyT"];
  while (equipped.length < 2) equipped.push(null);
  while (bindings.length < 2) bindings.push("");
  state = {
    points: Math.max(0, Number(data.points) || 0),
    upgrades: {
      cooldown: Math.max(0, Math.min(3, Number(u.cooldown) || 0)),
      range: Math.max(0, Math.min(3, Number(u.range) || 0)),
      damage: Math.max(0, Math.min(3, Number(u.damage) || 0)),
      health: Math.max(0, Math.min(3, Number(u.health) || 0)),
    },
    unlocked: owned, equipped, bindings, shiftEquipped,
  };
  if (opened) render();
  updateHud();
}

function send(action, data = {}) { actionHandler({ t: "power", action, ...data }); }
function cardButton(label, attrs = "", cls = "") { return `<button type="button" class="${cls}" ${attrs}>${label}</button>`; }

function upgradesHtml() {
  const cards = Object.entries(UPGRADE_DEFS).map(([id, def]) => {
    const level = state.upgrades[id], max = def.costs.length, cost = def.costs[level];
    const afford = cost !== undefined && state.points >= cost;
    return `<article class="powerCard ${level >= max ? "complete" : ""}">
      <div class="powerCardTop"><span class="powerIcon">${def.icon}</span><div><b>${esc(def.name)}</b><div class="muted small">Level ${level}/${max}</div></div></div>
      <p class="muted small">${esc(def.desc)}</p>
      <div class="powerLevels">${def.costs.map((_, i) => `<i class="${i < level ? "filled" : ""}"></i>`).join("")}</div>
      ${level >= max ? `<div class="price">Fully upgraded</div>` : cardButton(`Upgrade · ${cost} pts`, `data-upgrade="${id}" ${afford ? "" : "disabled"}`, afford ? "primary" : "")}
    </article>`;
  }).join("");
  return `<p class="muted small powerIntro">Permanent boosts purchased with your Open World points. Each upgrade has three levels and stays unlocked when you log out.</p><div class="powerCards">${cards}</div>`;
}

function packsHtml() {
  const renderPack = (packId, pack) => {
    const count = pack.abilities.filter((id) => state.unlocked.includes(id)).length;
    const soldOut = count === pack.abilities.length;
    const afford = state.points >= pack.cost;
    const remaining = pack.abilities.filter((id) => !state.unlocked.includes(id)).map((id) => ABILITIES[id]);
    const totalWeight = remaining.reduce((sum, a) => sum + (RARITY_WEIGHTS[a.rarity] || 0), 0);
    const odds = ["common", "rare", "legendary"].map((rarity) => {
      const item = remaining.find((a) => a.rarity === rarity);
      if (!item || !totalWeight) return "";
      const pct = (RARITY_WEIGHTS[rarity] / totalWeight) * 100;
      return `${RARITY_LABELS[rarity]} ${pct >= 10 ? pct.toFixed(0) : pct.toFixed(1)}%`;
    }).filter(Boolean).join(" · ");
    const items = pack.abilities.map((id) => {
      const a = ABILITIES[id], owned = state.unlocked.includes(id);
      return `<li class="packAbility ${owned ? "owned" : ""}">
        <span class="packAbilityIcon">${a.icon}</span><span class="packAbilityName"><b>${esc(a.name)}</b><small>${owned ? "Unlocked" : esc(a.desc)} · Cooldown: ${(a.cooldown / 1000).toFixed(1).replace(/\.0$/, "")}s</small></span>
        ${rarityTag(a.rarity)}
      </li>`;
    }).join("");
    const keyHint = pack.shiftOnly ? `<span class="shiftOnlyTag"><kbd>SHIFT</kbd> only</span>` : "";
    return `<article class="powerCard packPower ${soldOut ? "complete" : ""}">
      <div class="powerCardTop"><span class="powerIcon">${pack.icon}</span><div><b>${esc(pack.name)}</b><div class="muted small">${count}/3 abilities collected</div></div>${keyHint}</div>
      <ul class="packAbilityList">${items}</ul>
      <div class="packOdds">Current odds: <b>${esc(odds || "None")}</b></div>
      ${soldOut ? `<div class="price">Pack completed · all 3 unlocked</div>` : cardButton(`Open pack · ${pack.cost} pts`, `data-pack="${packId}" ${afford ? "" : "disabled"}`, afford ? "primary" : "")}
    </article>`;
  };
  const standardCards = Object.entries(PACKS).filter(([, pack]) => !pack.shiftOnly).map(([id, pack]) => renderPack(id, pack)).join("");
  const shiftCards = Object.entries(PACKS).filter(([, pack]) => pack.shiftOnly).map(([id, pack]) => renderPack(id, pack)).join("");
  return `<p class="muted small powerIntro">Each pack contains three themed abilities. Standard packs award abilities for your two custom-key slots. Shift packs award abilities for a separate third slot activated only by either Shift key. One random unowned ability is awarded per opening, using the same Common/Rare/Legendary odds.</p>
    <h3 class="sec">Standard ability packs</h3><div class="powerCards">${standardCards}</div>
    <h3 class="sec shiftSectionTitle">Shift-only ability packs</h3><p class="muted small powerIntro">These abilities cannot be assigned to R/T or other custom keys. Equip one Shift ability in Loadout, then press <kbd>SHIFT</kbd> to activate it. You can keep two standard abilities equipped as well.</p><div class="powerCards">${shiftCards}</div>`;
}

function loadoutHtml() {
  const normalOwned = state.unlocked.map((id) => [id, ABILITIES[id]]).filter(([, a]) => !!a && !a.shiftOnly);
  const shiftOwned = state.unlocked.map((id) => [id, ABILITIES[id]]).filter(([, a]) => !!a && a.shiftOnly);
  const cards = normalOwned.length ? normalOwned.map(([id, a]) => {
    const s1 = state.equipped[0] === id, s2 = state.equipped[1] === id;
    return `<article class="powerCard loadoutPower ${s1 || s2 ? "complete" : ""}">
      <div class="powerCardTop"><span class="powerIcon">${a.icon}</span><div><b>${esc(a.name)}</b><div class="muted small">${esc(a.pack)} · ${rarityTag(a.rarity)}</div></div></div>
      <p class="muted small">${esc(a.desc)}</p><p class="muted small"><b>Cooldown:</b> ${(a.cooldown / 1000).toFixed(1).replace(/\.0$/, "")} seconds</p>
      <div class="equipButtons">
        ${cardButton(s1 ? "Unequip slot 1" : "Equip slot 1", `data-equip="${id}" data-slot="0"`, s1 ? "secondary" : "")}
        ${cardButton(s2 ? "Unequip slot 2" : "Equip slot 2", `data-equip="${id}" data-slot="1"`, s2 ? "secondary" : "")}
      </div>
    </article>`;
  }).join("") : `<div class="empty"><h3>No standard abilities unlocked</h3><p class="muted small">Open Ember, Storm or Aegis packs to collect abilities for your two custom-key slots.</p></div>`;
  const shiftCards = shiftOwned.length ? shiftOwned.map(([id, a]) => {
    const active = state.shiftEquipped === id;
    return `<article class="powerCard loadoutPower ${active ? "complete" : ""}">
      <div class="powerCardTop"><span class="powerIcon">${a.icon}</span><div><b>${esc(a.name)}</b><div class="muted small">${esc(a.pack)} · ${rarityTag(a.rarity)}</div></div><span class="shiftOnlyTag"><kbd>SHIFT</kbd></span></div>
      <p class="muted small">${esc(a.desc)}</p><p class="muted small"><b>Cooldown:</b> ${(a.cooldown / 1000).toFixed(1).replace(/\.0$/, "")} seconds</p>
      ${cardButton(active ? "Unequip Shift ability" : "Equip to Shift", `data-equip-shift="${id}"`, active ? "secondary" : "primary")}
    </article>`;
  }).join("") : `<div class="empty"><h3>No Shift abilities unlocked</h3><p class="muted small">Open Momentum or Rift packs to collect a Shift-only ability.</p></div>`;
  const slots = [0, 1].map((i) => {
    const id = state.equipped[i], a = ABILITIES[id];
    return `<div class="bindRow"><div><b>Slot ${i + 1}: ${a ? `${a.icon} ${esc(a.name)}` : "Empty"}</b><div class="muted small">Key: <kbd>${esc(keyName(state.bindings[i]))}</kbd></div></div>${cardButton(captureSlot === i ? "Press a key…" : "Change key", `data-bind="${i}"`, captureSlot === i ? "secondary" : "")}</div>`;
  }).join("");
  const shiftAbility = ABILITIES[state.shiftEquipped];
  return `<h3 class="sec">Equip up to two standard abilities</h3><div class="powerCards">${cards}</div>
    <h3 class="sec shiftSectionTitle">Dedicated Shift ability</h3><div class="bindRow"><div><b>Shift slot: ${shiftAbility ? `${shiftAbility.icon} ${esc(shiftAbility.name)}` : "Empty"}</b><div class="muted small">Fixed key: <kbd>SHIFT</kbd> (left or right)</div></div>${shiftAbility ? cardButton("Unequip Shift", `data-equip-shift="${state.shiftEquipped}"`, "secondary") : `<span class="muted small">Choose one below</span>`}</div>
    <div class="powerCards shiftLoadoutCards">${shiftCards}</div>
    <h3 class="sec">Custom keyboard bindings</h3><div class="bindList">${slots}</div>
    <p class="muted small powerIntro">WASD move and E/Q are reserved for weapons. Shift is reserved exclusively for your one equipped Shift ability. Your two standard abilities can use different custom keys. Quick Hands upgrades only affect E/Q weapon cooldowns.</p>`;
}

function render() {
  if (!opened) return;
  const body = $("powerBody"), tabs = $("powerTabs");
  if (!body || !tabs) return;
  tabs.querySelectorAll("[data-power-tab]").forEach((b) => b.classList.toggle("on", b.dataset.powerTab === tab));
  body.innerHTML = tab === "upgrades" ? upgradesHtml() : tab === "packs" ? packsHtml() : loadoutHtml();
  $("powerBalance").textContent = `${state.points.toLocaleString()} points available`;
  $("powerMessage").textContent = note;
  body.querySelectorAll("[data-upgrade]").forEach((b) => b.addEventListener("click", () => send("upgrade", { id: b.dataset.upgrade })));
  body.querySelectorAll("[data-pack]").forEach((b) => b.addEventListener("click", () => send("pack", { id: b.dataset.pack })));
  body.querySelectorAll("[data-equip]").forEach((b) => b.addEventListener("click", () => send("equip", { id: b.dataset.equip, slot: Number(b.dataset.slot) })));
  body.querySelectorAll("[data-equip-shift]").forEach((b) => b.addEventListener("click", () => send("equipShift", { id: b.dataset.equipShift })));
  body.querySelectorAll("[data-bind]").forEach((b) => b.addEventListener("click", () => {
    captureSlot = Number(b.dataset.bind); note = `Press a key for ability slot ${captureSlot + 1}.`; render();
  }));
}

export function open() {
  opened = true; tab = "upgrades"; note = ""; captureSlot = -1;
  $("powerShop").hidden = false;
  render();
}
export function close() {
  if (!opened) return;
  opened = false; captureSlot = -1;
  $("powerShop").hidden = true;
  if (closeHandler) closeHandler();
}
export function showResult(ok, message) {
  note = message || (ok ? "Saved!" : "That action could not be completed.");
  if (opened) render();
}
export function selectTab(next) { tab = ["upgrades", "packs", "loadout"].includes(next) ? next : "upgrades"; captureSlot = -1; render(); }

const RESERVED = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "ShiftLeft", "ShiftRight"]);
export function captureKey(e) {
  if (!opened || captureSlot < 0) return false;
  e.preventDefault(); e.stopImmediatePropagation();
  if (RESERVED.has(e.code) || e.code === "ShiftLeft" || e.code === "ShiftRight" || !e.code || e.code === "Unidentified") {
    note = "WASD, E/Q and Shift are reserved for movement, weapons and the Shift ability. Choose another key.";
    render(); return true;
  }
  const slot = captureSlot;
  captureSlot = -1;
  const other = slot === 0 ? 1 : 0;
  if (state.bindings[other] === e.code) {
    const old = state.bindings[slot];
    state.bindings[other] = old;
  }
  state.bindings[slot] = e.code;
  note = `Slot ${slot + 1} is now bound to ${keyName(e.code)}.`;
  send("bind", { slot, code: e.code });
  render();
  updateHud();
  return true;
}

export function actionForKey(code) {
  if (!opened && state.shiftEquipped && (code === "ShiftLeft" || code === "ShiftRight")) return 5;
  if (!opened && state.equipped[0] && state.bindings[0] === code) return 3;
  if (!opened && state.equipped[1] && state.bindings[1] === code) return 4;
  return 0;
}
export function cooldownMs(slot) {
  const id = state.equipped[slot], a = ABILITIES[id];
  return a ? a.cooldown : 1000;
}
export function shiftCooldownMs() {
  const a = ABILITIES[state.shiftEquipped];
  return a ? a.cooldown : 1000;
}
export function updateHud() {
  [0, 1].forEach((slot) => {
    const el = $(slot === 0 ? "abPower1" : "abPower2");
    if (!el) return;
    const id = state.equipped[slot], a = ABILITIES[id];
    el.hidden = !a;
    if (a) {
      el.querySelector("b").textContent = keyName(state.bindings[slot]);
      el.querySelector("span").textContent = a.name;
      el.setAttribute("aria-label", `${a.name} ability (key ${keyName(state.bindings[slot])})`);
    }
  });
  const shiftEl = $("abShift");
  if (shiftEl) {
    const a = ABILITIES[state.shiftEquipped];
    shiftEl.hidden = !a;
    if (a) {
      shiftEl.querySelector("b").textContent = "SHIFT";
      shiftEl.querySelector("span").textContent = a.name;
      shiftEl.setAttribute("aria-label", `${a.name} ability (Shift key)`);
    }
  }
}

$("powerTabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-power-tab]");
  if (b) selectTab(b.dataset.powerTab);
});
$("powerClose").addEventListener("click", close);
