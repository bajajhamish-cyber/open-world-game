// Friends & Trading Plaza client. All ownership checks and exchanges are done by the server.
import { API_URL } from "../config.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let user = null, open = false, tab = "friends", state = null, busy = false, refreshing = false, note = "", targetInventory = null, targetInventoryFor = "", targetInventoryErr = "", selectedFriend = "";
const listeners = { open: [], close: [], preview: [], abilityPreview: [] };
const SOCIAL_REFRESH_MS = 30_000; // reduce repeated Firestore reads while keeping the Friends list fresh
let refreshTimer = null;
const fire = (what, ...args) => listeners[what].forEach(fn => { try { fn(...args); } catch (e) { console.error(e); } });
export const on = (what, fn) => { if (listeners[what]) listeners[what].push(fn); };
export const isOpen = () => open;
export function setUser(u) { user = u; state = null; targetInventory = null; targetInventoryFor = ""; selectedFriend = ""; }
export function clearUser() { user = null; state = null; targetInventory = null; targetInventoryFor = ""; selectedFriend = ""; close(); }

async function api(args = {}) {
  if (!user) throw new Error("Log in to use the Friends & Trading Plaza.");
  let r;
  try {
    r = await fetch(API_URL + "/api/social", {
      method: "POST",
      headers: { authorization: "Bearer " + await user.getIdToken(), "content-type": "application/json" },
      body: JSON.stringify(args),
    });
  } catch { throw new Error("Can't reach the game server. Check your internet connection."); }
  const j = await r.json().catch(() => null);
  if (!j) throw new Error("The server sent an invalid reply.");
  if (!j.ok) throw new Error(j.error || "Something went wrong.");
  return j.data;
}

export async function openPlaza() {
  if (open) return;
  open = true; tab = "friends"; note = ""; targetInventory = null; targetInventoryFor = ""; targetInventoryErr = ""; selectedFriend = "";
  $("tradingShop").hidden = false;
  $("socialBody").innerHTML = `<p class="muted pad">Loading your friends and inventory…</p>`;
  fire("open");
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(() => {
    if (open && !busy && tab === "friends" && document.visibilityState === "visible") refresh();
  }, SOCIAL_REFRESH_MS);
  await refresh();
}
export function close() {
  if (!open) return;
  open = false; $("tradingShop").hidden = true;
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = null;
  fire("close");
}
document.addEventListener("visibilitychange", () => {
  if (open && tab === "friends" && document.visibilityState === "visible") refresh();
});

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    state = await api({ action: "view" });
    if (open) render();
  } catch (e) {
    note = e.message;
    if (open) render();
  } finally { refreshing = false; }
}
async function act(args, success) {
  if (busy) return;
  busy = true; note = ""; render();
  try {
    state = await api(args);
    if (["tradeAnswer", "tradeCancel"].includes(args.action)) { targetInventory = null; targetInventoryFor = ""; }
    note = (args.action === "adminRemoveInventory" && state?.adminMessage) || success || "Done.";
  } catch (e) { note = e.message; }
  finally { busy = false; if (open) render(); }
}
function rarity(r) { return `<span class="socialRarity rar-${esc(r || "common")}">${esc((r || "common").toUpperCase())}</span>`; }
function itemTitle(item) { return item ? `${item.icon || "🎁"} ${item.name} ${rarity(item.rarity)}` : "Nothing"; }
function option(item) {
  const count = item.count > 1 ? ` ×${item.count}` : "";
  return `<option value="${esc(item.type)}|${esc(item.id)}">${esc(item.icon || "🎁")} ${esc(item.name)}${count} · ${esc(item.rarity || "")}</option>`;
}
function itemList(inventory = state?.inventory) {
  if (!inventory) return [];
  return [...(inventory.abilities || []), ...(inventory.skins || []), ...(inventory.accessories || []), ...(inventory.tokens || []), ...(inventory.cubes || []), ...(inventory.keys || []), ...(inventory.tokenAbilities || []), ...(inventory.swords || []), ...(inventory.ships || []), ...(inventory.shipCos || []), ...(inventory.fragments || [])];
}
function parseItem(v) {
  if (!v || v === "none") return null;
  const [type, ...rest] = v.split("|");
  return { type, id: rest.join("|") };
}
function adminRows() {
  if (!state?.isAdmin) return "";
  const cosmeticConfigured = state.cosmeticTradingSettingEnabled !== false;
  return `<section class="socialCard adminCard"><h3>🛠 Admin controls</h3>
    <p class="muted small">Logged in as the game administrator, bajajhamish.</p>
    <div class="socialRow"><span><b>Cross-game cosmetic trading</b><small class="adminSub">Separate setting for skins and accessories</small></span>
      <span class="socialActions"><strong class="adminState ${cosmeticConfigured ? "isOn" : "isOff"}">${cosmeticConfigured ? "ENABLED" : "DISABLED"}</strong>
      <button type="button" class="${cosmeticConfigured ? "secondary" : "primary"} smallBtn" id="adminCosmeticToggle" ${busy ? "disabled" : ""}>${cosmeticConfigured ? "Disable" : "Enable"}</button></span>
    </div>
    <div class="adminBossAction"><div><b>Shared world boss</b><p class="muted small">Spawn one powerful boss for everyone currently playing to fight together.</p></div>
      <button type="button" class="primary" id="adminSpawnBoss" ${busy ? "disabled" : ""}>Spawn boss</button></div>
    <div class="adminInventoryRemove"><h4>Test the cinematics</h4>
      <p class="muted small">Plays on your screen only. Nobody else sees it and nothing in the game changes. Works before the update is out too.</p>
      <div class="adminCinemaGrid">${[["king","Take the crown"],["kingAsleep","Crown (King asleep)"],["worldbreaker","Elder Worldbreaker"],["warden","Cavern Warden"],["blackbeard","Blackbeard"],["you","You"],["release","Update 50 release"],["swordOfLife","Sword of Life"],["swordOfDeath","Sword of Death"],["godComplex","God Complex"],["dictator","The Dictator"],["theOne","The One"]].map(([k,label])=>`<button type="button" class="secondary smallBtn" data-cinema-preview="${k}">${label}</button>`).join("")}</div>
    </div>
    <div class="adminInventoryRemove"><h4>Test the one-time abilities</h4>
      <p class="muted small">Shows the effect around you, on your screen only. It doesn't use anything up or hurt anyone.</p>
      <div class="adminCinemaGrid">${[["domainExpansion","Domain Expansion"],["medusasSword","Medusa's Sword"],["powerOfElites","Power of the Elites"],["fullCounter","Full Counter"],["theOne","The One (wave)"]].map(([k,label])=>`<button type="button" class="secondary smallBtn" data-ability-preview="${k}">${label}</button>`).join("")}</div>
    </div>
    <div class="adminInventoryRemove"><h4>Remove inventory</h4>
      <p class="muted small">Remove inventory from one player or everyone. Online players update now; older offline saves are cleaned on their next login.</p>
      <form id="adminRemoveForm" class="socialInline adminRemoveForm">
        <select id="adminRemoveMode" aria-label="Give or remove"><option value="remove">Remove</option><option value="give">Give</option></select>
        <select id="adminRemoveTarget" aria-label="Removal target"><option value="player">One player</option><option value="everyone">Everyone</option></select>
        <input id="adminRemoveUsername" maxlength="16" autocomplete="off" autocapitalize="none" placeholder="Player username" required>
        <select id="adminRemoveKind" aria-label="Inventory type">
          <option value="ability">Ability copy</option><option value="abilityRarity">All abilities of rarity</option>
          <option value="cube">Elite cube</option><option value="key">Apostle key</option>
          <option value="token">Eldritch token</option><option value="tokenAbility">Token ability</option><option value="sword">Unique sword</option>
          <option value="seal">Elder Seal</option><option value="skillPoints">Skill Points</option><option value="points">Open World points</option><option value="xp">XP</option><option value="levels">Levels</option>
        </select>
        <input id="adminRemoveId" maxlength="40" autocomplete="off" placeholder="Item ID" aria-label="Item ID">
        <input id="adminRemoveAmount" type="number" min="1" max="1000000" value="1" required aria-label="Amount per player">
        <button class="secondary" ${busy ? "disabled" : ""}>Remove</button>
      </form>
      <p class="muted small">Ability IDs: fireball, cinderDash, etc. Rarity values: common, rare, legendary, mythical (removes every copy in that tier). Cubes/keys: ravager, spellguard, veteran, windrunner, stonebreaker. Tokens: green, purple, red. Token abilities: domainExpansion, medusasSword, powerOfElites, fullCounter. Swords: life, death. Leave Item ID blank for seals, Skill Points, points and XP. Rarity removal ignores Amount and removes all copies in that tier.</p>
    </div>
  </section>`;
}
// v50: what a trade request costs this player (the Dictator's fee; the Dictator doesn't pay it)
function tradeFee() { const d = state?.dictatorSettings || {}; return d.tradeFeeLive && d.ownerUid && !state?.isDictator ? Math.max(0, Number(d.tradeFee) || 0) : 0; }
function dictatorRows() {
  if (!state?.isDictator && !state?.isAdmin) return "";
  const s=state.dictatorSettings||{tradingEnabled:true,abilityPackMarkupPct:0,shopMarkupPct:0};
  const editable=!!state.isDictator;
  return `<section class="socialCard adminCard"><h3>👑 The Dictator</h3><p class="muted small">${editable?"You hold the Dictator title. Changes apply server-wide.":"Dictator server rules (read-only). Only the current Dictator can change them."}</p>
    <label class="socialRow"><span><b>Player trading</b><small class="adminSub">Allow or disable all new trades and trade acceptance</small></span><input id="dictatorTrading" type="checkbox" ${s.tradingEnabled!==false?"checked":""} ${editable?"":"disabled"}></label>
    <label class="socialRow"><span><b>Ability pack markup</b><small class="adminSub"><span id="dictatorPackValue">${s.abilityPackMarkupPct||0}</span>% · regular ability packs</small></span><input id="dictatorPackMarkup" type="range" min="0" max="100" value="${s.abilityPackMarkupPct||0}" ${editable?"":"disabled"}></label>
    ${s.tradeFeeLive?`<label class="socialRow"><span><b>Trade request fee</b><small class="adminSub"><span id="dictatorFeeValue">${s.tradeFee||0}</span> points to send a trade request · all of it goes to you</small></span><input id="dictatorTradeFee" type="range" min="0" max="100" value="${s.tradeFee||0}" ${editable?"":"disabled"}></label>`:""}
    <label class="socialRow"><span><b>Shop markup</b><small class="adminSub"><span id="dictatorShopValue">${s.shopMarkupPct||0}</span>% · maximum 100%; cut matches markup up to 10%, then caps at 10% of base price</small></span><input id="dictatorShopMarkup" type="range" min="0" max="100" value="${s.shopMarkupPct||0}" ${editable?"":"disabled"}></label>
    ${editable?`<button type="button" class="primary" id="dictatorSave" ${busy?"disabled":""}>Save Dictator rules</button>`:""}
    ${state.isAdmin && state.dictatorSettings?.ownerUid ? `<button type="button" class="secondary smallBtn" id="adminRevokeDictator" ${busy?"disabled":""}>Revoke Dictator title (admin)</button>` : ""}
    <p class="muted small">Your cut is paid at midnight Canberra time (ACT). Earnings already recorded remain payable even if you lose the title before payout. Your own purchases are exempt from your markups.</p></section>`;
}
function friendRows() {
  const friends = state?.friends || [];
  const incoming = state?.incomingFriends || [];
  const outgoing = state?.outgoingFriends || [];
  return `${adminRows()}${dictatorRows()}<div class="socialGrid">
    <section class="socialCard"><h3>Add a friend</h3><p class="muted small">Enter their Open World username. They can accept or decline your request.</p>
      <form id="friendAddForm" class="socialInline"><input id="friendName" maxlength="16" autocomplete="off" autocapitalize="none" placeholder="Player username" required><button class="primary" ${busy ? "disabled" : ""}>Send request</button></form>
      <h3>Your friends <span class="muted small">(${friends.length})</span></h3>
      ${friends.length ? `<div class="socialRows">${friends.map(f => {
        let allianceAction = "";
        if (f.allied) {
          allianceAction = `<small class="allyTag">⚔ ALLIED</small><button type="button" class="secondary smallBtn" data-alliance-unally="${esc(f.uid)}" ${busy ? "disabled" : ""}>Unally</button>`;
        } else if (f.allyIncoming) {
          allianceAction = `<small class="allyRequestTag">⚔ Wants to ally</small><button type="button" class="primary smallBtn" data-alliance-answer="${esc(f.uid)}" data-accept="1" ${busy ? "disabled" : ""}>Accept alliance</button><button type="button" class="secondary smallBtn" data-alliance-answer="${esc(f.uid)}" data-accept="0" ${busy ? "disabled" : ""}>Decline</button>`;
        } else if (f.allyOutgoing) {
          allianceAction = `<small class="muted small">Alliance request sent</small><button type="button" class="secondary smallBtn" data-alliance-cancel="${esc(f.uid)}" ${busy ? "disabled" : ""}>Cancel</button>`;
        } else {
          allianceAction = `<button type="button" class="primary smallBtn" data-alliance-request="${esc(f.uid)}" ${busy ? "disabled" : ""}>Ally</button>`;
        }
        const questBadge = f.quest > 150 ? `<span class="questBadge done">🏆 All 150 quests</span>` : f.quest ? `<span class="questBadge">📜 Quest ${Number(f.quest)}</span>` : "";
        return `<div class="socialRow"><span>🧑 ${esc(f.username)} ${questBadge}</span><span class="socialActions">${allianceAction}<button type="button" class="secondary smallBtn" data-remove-friend="${esc(f.uid)}" ${busy ? "disabled" : ""}>Remove</button></span></div>`;
      }).join("")}</div>` : `<p class="muted small">No friends yet.</p>`}
      <p class="muted small">Alliances require the other player to accept. Boss and elite rewards are shared by damage dealt, whether or not you're allied.</p>
    </section>
    <section class="socialCard"><h3>Friend requests</h3>
      <h4>Incoming (${incoming.length})</h4>
      ${incoming.length ? `<div class="socialRows">${incoming.map(f => `<div class="socialRow"><span>👋 ${esc(f.username)}</span><span class="socialActions"><button class="primary smallBtn" type="button" data-friend-answer="${esc(f.uid)}" data-accept="1" ${busy ? "disabled" : ""}>Accept</button><button class="secondary smallBtn" type="button" data-friend-answer="${esc(f.uid)}" data-accept="0" ${busy ? "disabled" : ""}>Decline</button></span></div>`).join("")}</div>` : `<p class="muted small">No incoming requests.</p>`}
      <h4>Sent (${outgoing.length})</h4>
      ${outgoing.length ? `<div class="socialRows">${outgoing.map(f => `<div class="socialRow"><span>⏳ ${esc(f.username)}</span><span class="muted small">Waiting</span></div>`).join("")}</div>` : `<p class="muted small">No sent requests.</p>`}
    </section>
  </div>`;
}
function tradeRows() {
  const incoming = state?.incomingTrades || [], outgoing = state?.outgoingTrades || [];
  const friends = state?.friends || [];
  const defaultFriend = friends.some(f => f.username === selectedFriend) ? selectedFriend : (friends[0]?.username || "");
  selectedFriend = defaultFriend;
  const wantInventory = targetInventoryFor === defaultFriend ? targetInventory : null;
  const optionC = !!state?.optionCEnabled || state?.optionCStatusAvailable === false;
  const tradeIsCosmetic = t => [t.give?.type, t.want?.type].some(type => type === "skin" || type === "accessory");
  const incomingHtml = incoming.length ? incoming.map(t => {
    const paused = optionC && tradeIsCosmetic(t);
    return `<div class="socialTrade"><b>From ${esc(t.from)}</b><p>${itemTitle(t.give)} <span class="muted">for</span> ${itemTitle(t.want)}</p><div class="socialActions">${paused ? `<span class="muted small">Paused by Option C</span>` : ""}<button class="primary smallBtn" type="button" data-trade-answer="${esc(t.id)}" data-accept="1" ${busy || paused ? "disabled" : ""}>${paused ? "Accept unavailable" : "Accept trade"}</button><button class="secondary smallBtn" type="button" data-trade-answer="${esc(t.id)}" data-accept="0" ${busy ? "disabled" : ""}>Decline</button></div></div>`;
  }).join("") : `<p class="muted small">No incoming trade requests.</p>`;
  const outgoingHtml = outgoing.length ? outgoing.map(t => `<div class="socialTrade"><b>To ${esc(t.to)}</b><p>${itemTitle(t.give)} <span class="muted">for</span> ${itemTitle(t.want)}</p><div class="socialActions"><span class="muted small">${optionC && tradeIsCosmetic(t) ? "Paused by Option C · " : ""}Waiting for response</span><button class="secondary smallBtn" type="button" data-trade-cancel="${esc(t.id)}" ${busy ? "disabled" : ""}>Cancel</button></div></div>`).join("") : `<p class="muted small">No outgoing trade requests.</p>`;
  const tradableWhileOptionC = item => item.type !== "skin" && item.type !== "accessory";
  const ownTradeItems = itemList().filter(item => !optionC || tradableWhileOptionC(item));
  const targetTradeItems = wantInventory ? itemList(wantInventory).filter(item => !optionC || tradableWhileOptionC(item)) : [];
  const wantOptions = targetTradeItems.map(option).join("");
  return `<section class="socialCard"><h3>Create a trade</h3>
    ${friends.length ? `<form id="tradeForm" class="socialTradeForm">
      <label>Trade with<select id="tradeFriend" required>${friends.map(f => `<option value="${esc(f.username)}" ${f.username === defaultFriend ? "selected" : ""}>${esc(f.username)}</option>`).join("")}</select></label>
      <label>You offer<select id="tradeGive"><option value="none">Nothing (gift)</option>${ownTradeItems.map(option).join("")}</select></label>
      <label>You want<select id="tradeWant" required><option value="none">Nothing (gift)</option>${wantOptions || `<option value="" disabled>${targetInventoryErr === defaultFriend ? "Couldn't load their inventory. Click the Trading tab to try again." : wantInventory ? "They have nothing to trade." : "Loading friend's inventory…"}</option>`}</select></label>
      <button class="primary" type="submit" ${busy ? "disabled" : ""}>Send trade request${tradeFee() ? ` (${tradeFee()} pts)` : ""}</button>
    </form>${tradeFee() ? `<p class="muted small">The Dictator charges ${tradeFee()} points for each trade request you send.</p>` : ""}` : `<p class="muted small">Add a friend before sending a trade request.</p>`}
    <p class="muted small">Your offer comes from your inventory. The requested-item list is loaded from the selected friend's inventory. Each request can offer one item and ask for one item; items only move when accepted.</p>
    ${optionC ? `<p class="socialLinkNote">Option C is ON: skin and accessory trades are paused because they write to Clap Catch inventories. Ability-only trades remain available.</p>` : state?.cosmeticTradingEnabled === false ? `<p class="socialLinkNote">Cosmetic trading is disabled by an admin. Ability trades are still available.</p>` : state?.canTradeCosmetics ? `<p class="socialLinked">✓ Your Clap Catch account is linked. Skin and accessory trades update both games; refresh Clap Catch if it is already open.</p>` : `<p class="socialLinkNote">To trade skins or accessories across both games, both players must link their Clap Catch accounts in the Clap Shop first. Open World abilities can still be traded without linking.</p>`}
  </section>
  <div class="socialGrid"><section class="socialCard"><h3>Incoming trades (${incoming.length})</h3>${incomingHtml}</section><section class="socialCard"><h3>Outgoing trades (${outgoing.length})</h3>${outgoingHtml}</section></div>`;
}
async function loadFriendInventory(username, retry = false) {
  if (!username || (!retry && targetInventoryFor === username && (targetInventory || targetInventoryErr === username))) return;
  targetInventoryFor = username; targetInventory = null; targetInventoryErr = "";
  try {
    const result = await api({ action: "friendInventory", username });
    if (targetInventoryFor !== username) return; // they picked someone else meanwhile
    targetInventory = result.inventory || {};
    if (open && tab === "trading") render();
  } catch (e) {
    if (targetInventoryFor !== username) return;
    targetInventoryErr = username; note = e.message;
    if (open) render();
  }
}
function render() {
  if (!open) return;
  const body = $("socialBody");
  $("socialBalance").textContent = state ? `${state.inventory.abilities.length} abilities · ${state.inventory.skins.length} skins · ${state.inventory.accessories.length} accessories · ${(state.inventory.tokens||[]).length} tokens · ${(state.inventory.cubes||[]).length} cubes · ${(state.inventory.keys||[]).length} keys` : "Loading inventory…";
  document.querySelectorAll("#socialTabs [data-social-tab]").forEach(b => b.classList.toggle("on", b.dataset.socialTab === tab));
  body.innerHTML = !state ? `<p class="muted pad">${esc(note || "Loading…")}</p>` : tab === "friends" ? friendRows() : tradeRows();
  $("socialMessage").textContent = note;
  const optionToggle = $("adminOptionCToggle");
  if (optionToggle) optionToggle.onclick = () => act({ action: "adminSetOptionC", enabled: state.optionCEnabled === false }, state.optionCEnabled === false ? "Option C enabled. Cross-game transactions are now paused." : "Option C disabled. Cross-game transactions are available again.");
  const adminToggle = $("adminCosmeticToggle");
  if (adminToggle) adminToggle.onclick = () => act({ action: "adminSetCosmeticTrading", enabled: state.cosmeticTradingSettingEnabled === false }, state.cosmeticTradingSettingEnabled === false ? "Cross-game cosmetic trading enabled." : "Cross-game cosmetic trading disabled.");
  const adminBoss = $("adminSpawnBoss");
  if (adminBoss) adminBoss.onclick = () => act({ action: "adminSpawnBoss" }, "Shared boss spawned! Everyone can join the fight.");
  const adminRemoveTarget = $("adminRemoveTarget"), adminRemoveUsername = $("adminRemoveUsername");
  const syncAdminRemoveTarget = () => {
    if (!adminRemoveTarget || !adminRemoveUsername) return;
    const everyone = adminRemoveTarget.value === "everyone";
    adminRemoveUsername.disabled = everyone;
    adminRemoveUsername.required = !everyone;
    adminRemoveUsername.placeholder = everyone ? "All players" : "Player username";
  };
  if (adminRemoveTarget) { adminRemoveTarget.addEventListener("change", syncAdminRemoveTarget); syncAdminRemoveTarget(); }
  const adminRemoveKind = $("adminRemoveKind"), adminRemoveId = $("adminRemoveId");
  const syncAdminRemoveId = () => {
    if (!adminRemoveKind || !adminRemoveId) return;
    const kind = adminRemoveKind.value;
    adminRemoveId.placeholder = kind === "abilityRarity" ? "Rarity: common / rare / legendary / mythical"
      : kind === "ability" ? "Ability ID (e.g. fireball)"
      : kind === "cube" || kind === "key" ? "Elite: ravager / spellguard / veteran..."
      : kind === "token" ? "Token: green / purple / red"
      : kind === "sword" ? "Sword: life / death"
      : kind === "tokenAbility" ? "Token ability ID"
      : kind === "levels" ? "Leave blank. Amount = levels to remove"
      : "Leave blank for this balance";
  };
  if (adminRemoveKind) { adminRemoveKind.addEventListener("change", syncAdminRemoveId); syncAdminRemoveId(); }
  document.querySelectorAll("[data-cinema-preview]").forEach((b) => b.addEventListener("click", () => fire("preview", b.dataset.cinemaPreview)));
  document.querySelectorAll("[data-ability-preview]").forEach((b) => b.addEventListener("click", () => { fire("abilityPreview", b.dataset.abilityPreview); close(); }));
  const adminRemove = $("adminRemoveForm");
  if (adminRemove) adminRemove.addEventListener("submit", e => {
    e.preventDefault();
    const everyone = $("adminRemoveTarget").value === "everyone";
    const username = everyone ? "" : $("adminRemoveUsername").value.trim();
    const kind = $("adminRemoveKind").value;
    const id = $("adminRemoveId").value.trim();
    const amount = Math.max(1, Math.min(1_000_000, Math.floor(Number($("adminRemoveAmount").value) || 1)));
    if (["ability", "abilityRarity", "cube", "key", "token", "tokenAbility", "sword"].includes(kind) && !id) { note = kind === "abilityRarity" ? "Enter a rarity: common, rare, legendary or mythical." : "Enter the item ID to remove."; render(); return; }
    if (everyone) {
      const targetText = kind === "abilityRarity" ? `${id} rarity abilities` : `${kind}${id ? ` (${id})` : ""}`;
      if (!window.confirm(`Apply this removal to EVERY player?\n\nTarget: ${targetText}\nAmount: ${kind === "abilityRarity" ? "all matching copies" : amount + " per player"}\n\nOnline players update now. Older offline saves are cleaned on their next login.`)) return;
    }
    act({ action: "adminRemoveInventory", username, everyone, kind, id, amount, mode: $("adminRemoveMode")?.value === "give" ? "give" : "remove" }, everyone ? "Global inventory removal saved." : `Inventory updated for ${username}.`);
  });
  const dictatorPack=$("dictatorPackMarkup"), dictatorShop=$("dictatorShopMarkup");
  if(dictatorPack) dictatorPack.addEventListener("input",e=>$("dictatorPackValue").textContent=e.target.value);
  if(dictatorShop) dictatorShop.addEventListener("input",e=>$("dictatorShopValue").textContent=e.target.value);
  const dictatorSave=$("dictatorSave");
  if(dictatorSave) dictatorSave.onclick=()=>act({action:"dictatorSettings",tradingEnabled:$("dictatorTrading").checked,abilityPackMarkupPct:Number($("dictatorPackMarkup").value),shopMarkupPct:Number($("dictatorShopMarkup").value),...($("dictatorTradeFee")?{tradeFee:Number($("dictatorTradeFee").value)}:{})},"Dictator rules saved across the server.");
  const feeSlider=$("dictatorTradeFee"); if(feeSlider) feeSlider.oninput=()=>{ const v=$("dictatorFeeValue"); if(v) v.textContent=feeSlider.value; };
  const revokeDictator=$("adminRevokeDictator");
  if(revokeDictator) revokeDictator.onclick=()=>{if(window.confirm("Revoke the current Dictator title? Any earnings already recorded today will still be paid at midnight Canberra time (ACT).")) act({action:"adminRevokeDictator"},"Dictator title revoked. Previously earned daily payout is preserved.");};
  const add = $("friendAddForm");
  if (add) add.addEventListener("submit", e => { e.preventDefault(); const username = $("friendName").value.trim(); act({ action: "friendSend", username }, "Friend request sent."); });
  const friendSelect = $("tradeFriend");
  if (friendSelect) {
    friendSelect.addEventListener("change", () => { selectedFriend = friendSelect.value; loadFriendInventory(friendSelect.value, targetInventoryErr === friendSelect.value); });
    if (friendSelect.value && targetInventoryFor !== friendSelect.value) loadFriendInventory(friendSelect.value);
  }
  const trade = $("tradeForm");
  if (trade) trade.addEventListener("submit", e => {
    e.preventDefault();
    const username = $("tradeFriend").value;
    if (targetInventoryFor !== username || !targetInventory) { note = "Loading that friend's inventory. Try again in a moment."; render(); return; }
    act({ action: "tradeSend", username, give: parseItem($("tradeGive").value), want: parseItem($("tradeWant").value) }, "Trade request sent. Items stay in your inventory until it's accepted.");
  });
  body.querySelectorAll("[data-friend-answer]").forEach(b => b.onclick = () => act({ action: "friendAnswer", uid: b.dataset.friendAnswer, accept: b.dataset.accept === "1" }, b.dataset.accept === "1" ? "Friend added." : "Request declined."));
  body.querySelectorAll("[data-alliance-request]").forEach(b => b.onclick = () => act({ action: "allianceRequest", uid: b.dataset.allianceRequest }, "Alliance invitation sent. Your friend must accept it before friendly fire is disabled."));
  body.querySelectorAll("[data-alliance-answer]").forEach(b => b.onclick = () => act({ action: "allianceAnswer", uid: b.dataset.allianceAnswer, accept: b.dataset.accept === "1" }, b.dataset.accept === "1" ? "Alliance accepted! You can now fight bosses together without friendly fire." : "Alliance invitation declined."));
  body.querySelectorAll("[data-alliance-cancel]").forEach(b => b.onclick = () => act({ action: "allianceCancel", uid: b.dataset.allianceCancel }, "Alliance invitation cancelled."));
  body.querySelectorAll("[data-alliance-unally]").forEach(b => b.onclick = () => act({ action: "allianceUnally", uid: b.dataset.allianceUnally }, "Alliance ended. Friendly fire is enabled again."));
  body.querySelectorAll("[data-remove-friend]").forEach(b => b.onclick = () => act({ action: "friendRemove", uid: b.dataset.removeFriend }, "Friend removed and any alliance ended."));
  body.querySelectorAll("[data-trade-answer]").forEach(b => b.onclick = () => act({ action: "tradeAnswer", id: b.dataset.tradeAnswer, accept: b.dataset.accept === "1" }, b.dataset.accept === "1" ? "Trade completed!" : "Trade declined."));
  body.querySelectorAll("[data-trade-cancel]").forEach(b => b.onclick = () => act({ action: "tradeCancel", id: b.dataset.tradeCancel }, "Trade cancelled."));
}

$("socialTabs").addEventListener("click", e => {
  const b = e.target.closest("[data-social-tab]");
  if (!b) return;
  tab = b.dataset.socialTab; note = ""; if (targetInventoryErr) { targetInventoryErr = ""; targetInventoryFor = ""; } render(); // a failed load gets another go
});
$("socialRefresh").addEventListener("click", () => { note = ""; refresh(); });
$("socialClose").addEventListener("click", close);
