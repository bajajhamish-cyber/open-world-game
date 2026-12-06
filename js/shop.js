// ======================================================================
//  shop.js: the Clap Shop screen (weekly shop, skin packs, wardrobe) and linking a
//  Clap Catch account. Everything shown is worked out by the server from Clap Catch's
//  own data, so it always matches Clap Catch.
// ======================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { firebaseConfig, API_URL, CLAPCATCH_URL, CC_EMAIL_DOMAIN } from "../config.js";
import { SKINS, addPictureSkins, hasSkin } from "./cc-skins.js";
import { drawAccPreview, drawSkinPreview, CAP_COLORS } from "./cc-acc.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const RARITY = { common: "Common", uncommon: "Uncommon", rare: "Rare", legendary: "Legendary", mythical: "Mythical", og: "OG" };
const tag = (r) => `<span class="rtag r-${esc(r)}">${esc(RARITY[r] || r)}</span>`;

// ---------------------------------------------------------------- talking to the server
let user = null;          // the Firebase user who is playing
let me = null;            // what the server says this player owns / wears
const listeners = { look: [], open: [], close: [] };
export const on = (what, fn) => listeners[what].push(fn);
const fire = (what, arg) => listeners[what].forEach((fn) => { try { fn(arg); } catch (e) { console.error(e); } });

async function api(op, args) {
  if (!user) throw new Error("Not logged in");
  let r;
  try {
    r = await fetch(API_URL + "/api/" + op, { method: "POST", headers: { authorization: "Bearer " + await user.getIdToken(), "content-type": "application/json" }, body: JSON.stringify(args || {}) });
  } catch (e) { throw new Error("Can't reach the game server. Check your internet."); }
  const j = await r.json().catch(() => null);
  if (!j) throw new Error("The server sent a bad reply.");
  if (!j.ok) throw new Error(j.error || "Something went wrong.");
  return j.data;
}

export function setUser(u) { user = u; me = null; pics = null; }
export function clearUser() { user = null; me = null; closeShop(); }
export const getMe = () => me;

// what my character looks like right now (same shape the server sends about other players)
export function myLook() {
  if (!me) return { s: "default", a: {} };
  const look = { s: me.equippedSkin || "default", a: me.accEq || {} };
  if (look.a.hat === "cap") look.c = me.capColor;
  return look;
}

export async function refreshMe() {
  const before = JSON.stringify(myLook());
  me = await api("me");
  await ensurePictures();
  if (JSON.stringify(myLook()) !== before) fire("look");
  return me;
}

// creator / OG skins are pictures kept in Clap Catch's database: fetch them once when something needs one
let pics = null, picsLoading = null;
export function ensurePictures() {
  if (pics) return Promise.resolve();
  if (!picsLoading) picsLoading = api("pictures").then((d) => { pics = d; addPictureSkins(d); }).catch(() => {}).finally(() => { picsLoading = null; });
  return picsLoading;
}
export const needsPictures = (id) => (/^creator_|^og_/.test(id) && !hasSkin(id));

// ---------------------------------------------------------------- linking a Clap Catch account
// Gets a Clap Catch login token from a username + password WITHOUT replacing who is playing:
// a second, temporary Firebase app signs in, hands over its token, and signs out again.
let ccApp = null, ccAuth = null;
const AUTH_MSG = {
  "auth/invalid-credential": "Wrong Clap Catch username or password.",
  "auth/user-not-found": "There's no Clap Catch account with that username.",
  "auth/wrong-password": "Wrong Clap Catch username or password.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
  "auth/network-request-failed": "Network error. Check your connection.",
};
export const cleanCcName = (s) => String(s || "").trim().toLowerCase();
export function ccNameOk(s) { return /^[a-z0-9_]{3,16}$/.test(cleanCcName(s)); }
async function ccToken(username, password) {
  if (!ccNameOk(username)) throw new Error("Clap Catch usernames are 3-16 letters, numbers or _.");
  if (!ccAuth) { ccApp = initializeApp(firebaseConfig, "cc-link"); ccAuth = initializeAuth(ccApp, { persistence: inMemoryPersistence }); }
  try {
    const cred = await signInWithEmailAndPassword(ccAuth, cleanCcName(username) + CC_EMAIL_DOMAIN, password);
    return await cred.user.getIdToken();
  } catch (e) { throw new Error(AUTH_MSG[e && e.code] || (e && e.message) || "Couldn't log in to Clap Catch."); }
  finally { try { await signOut(ccAuth); } catch {} }
}

// One-time copy of the player's Clap Catch skins and accessories. Pass username + password, or nothing
// when they signed in to Open World with their Clap Catch username (then they've already proved who they are).
export async function linkClapCatch(username, password) {
  const args = {};
  if (username != null) args.ccToken = await ccToken(username, password);
  const r = await api("link", args);
  me = r.me; await ensurePictures();
  fire("look");
  return r;
}

// ---------------------------------------------------------------- the screen
let open = false, tab = "weekly", shop = null, shopAt = 0, clockTimer = 0;
export const isOpen = () => open;

export async function openShop(startTab) {
  if (open) return;
  open = true; tab = startTab || "weekly"; shopMsg = ""; lastRoll = null;
  $("shop").hidden = false;
  $("shopBody").innerHTML = `<p class="muted pad">Loading…</p>`;
  fire("open");
  render();
  await load();
  clearInterval(clockTimer); clockTimer = setInterval(tickClock, 1000);
}
export function closeShop() {
  if (!open) return;
  open = false; $("shop").hidden = true; clearInterval(clockTimer);
  fire("close");
}

async function load() {
  try {
    [shop] = await Promise.all([api("shop"), refreshMe()]);
    if (typeof shop.points === "number") points = shop.points;
    shopAt = Date.now() - shop.now;       // our clock minus the server's, so countdowns are right
    if (!open) return;
    render();
  } catch (e) { if (open) $("shopBody").innerHTML = `<p class="warn">${esc(e.message)}</p>`; }
}

function timeLeft(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${m}m` : `${m}m ${s % 60}s`;
}
function tickClock() {
  const el = $("weeklyClock");
  if (el && shop && shop.weekly) {
    const left = shop.weekly.nextRefresh - (Date.now() - shopAt);
    el.textContent = left > 0 ? `New items in ${timeLeft(left)}` : "Refreshing…";
    if (left < -3000 && !tickClock.busy) { tickClock.busy = true; load().finally(() => (tickClock.busy = false)); }
  }
}

// ---- Open World points are spent through a version-checked server transaction.
let points = 0, actionBusy = false, shopMsg = "", lastRoll = null;
export function setPoints(n) { points = Math.max(0, Number(n) || 0); if (open && shop) render(); }
async function startAction(action, args = {}) {
  if (actionBusy) return;
  if (shop?.optionCEnabled !== false || shop?.optionCStatusAvailable === false) {
    shopMsg = "Option C is ON: Clap Catch-point and shared-inventory transactions are temporarily paused.";
    render(); return;
  }
  actionBusy = true; shopMsg = "Processing…"; render();
  try {
    const result = await api("clapShopAction", { action, ...args });
    points = Math.max(0, Number(result.points) || 0);
    if (result.me) me = result.me;
    if (result.shop) shop = result.shop;
    shopMsg = result.message || "Purchase complete.";
    lastRoll = result.type === "skin" ? result : null;
    if (result.me) fire("look");
  } catch (e) {
    shopMsg = e.message || "That transaction could not be completed.";
    lastRoll = null;
  } finally {
    actionBusy = false;
    if (open) render();
  }
}

const skinName = (id) => (SKINS[id] && SKINS[id].name) || id;
const priceNote = `Clap Catch prices are doubled when using Open World points.`;

function linkBar() {
  if (!me) return "";
  if (me.linked) return `<div class="linkBar ok"><b>Linked to Clap Catch</b> as ${esc(me.ccUsername || "your account")}. Your skins and accessories came over with you.</div>`;
  return `<div class="linkBar"><span><b>Have a Clap Catch account?</b> Link it once to bring your skins and accessories here.</span><button type="button" id="linkBtn" class="primary">Link Clap Catch</button></div>`;
}

function render() {
  if (!open) return;
  $("shopLink").innerHTML = linkBar();
  const lb = $("linkBtn"); if (lb) lb.onclick = () => showLinkModal();
  document.querySelectorAll("#shopTabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
  const body = $("shopBody");
  if (!shop) return;
  if (tab === "weekly") body.innerHTML = weeklyHtml();
  else if (tab === "packs") body.innerHTML = packsHtml();
  else body.innerHTML = wardrobeHtml();
  if (shop.optionCEnabled !== false || shop.optionCStatusAvailable === false) {
    body.insertAdjacentHTML("afterbegin", `<div class="optionCSafeNotice"><b>🧯 Option C is ON — cross-game purchases are paused</b><p>Weekly accessory purchases, community-pool contributions and Clap Catch skin-pack rolls are unavailable. You can still browse the shop and wear cosmetics you already own. Open World points, upgrades, ability packs and rewards are unaffected.</p></div>`);
  }
  // little animated pictures
  body.querySelectorAll("canvas[data-acc]").forEach((cv) => drawAccPreview(cv, { id: cv.dataset.acc, slot: cv.dataset.slot }, me && me.capColor));
  body.querySelectorAll("canvas[data-skin]").forEach((cv) => drawSkinPreview(cv, cv.dataset.skin));
  if (tab === "wardrobe") wireWardrobe();
  if (tab === "weekly") {
    body.querySelectorAll("[data-buy]").forEach((b) => (b.onclick = () => startAction("weeklyBuy", { id: b.dataset.buy })));
    const amountInput = $("poolContributionAmount");
    const contribute = $("contributeBtn");
    const updateContributionCost = () => {
      const amount = Math.floor(Number(amountInput?.value) || 0);
      const cost = Math.ceil(amount * 2 * (1 + (shop.shopMarkupPct || 0) / 100));
      const preview = $("poolCostPreview");
      if (preview) preview.textContent = `Open World cost: ${cost.toLocaleString()} points`;
      if (contribute && shop.weekly) contribute.disabled = !shop.weekly.available || actionBusy || amount < shop.weekly.minContribution || amount > shop.weekly.poolTarget || cost > points;
    };
    if (amountInput) amountInput.addEventListener("input", updateContributionCost);
    if (contribute) contribute.onclick = () => {
      const amount = Math.floor(Number(amountInput?.value) || 0);
      startAction("weeklyChip", { amount });
    };
    updateContributionCost();
  }
  if (tab === "packs") body.querySelectorAll("[data-skin-pack]").forEach((b) => (b.onclick = () => startAction("skinPack", { pack: b.dataset.skinPack })));
  const lbn = $("linkBtn2"); if (lbn) lbn.onclick = () => showLinkModal();
  tickClock();
}
document.querySelectorAll("#shopTabs button").forEach((b) => b.addEventListener("click", () => { tab = b.dataset.tab; render(); }));
$("shopClose").addEventListener("click", closeShop);

function weeklyHtml() {
  const w = shop.weekly;
  const optionC = shop.optionCEnabled !== false || shop.optionCStatusAvailable === false;
  if (!w) return `<div class="empty"><h3>The Weekly Shop isn't open yet</h3><p class="muted">The Weekly Shop is currently disabled in the Clap Catch configuration.</p></div>`;
  const items = w.items.map((it) => `
    <div class="item r-${esc(it.rarity)} ${it.owned ? "owned" : ""}">
      <canvas width="120" height="120" data-acc="${esc(it.id)}" data-slot="${esc(it.slot)}"></canvas>
      <div class="nm"><b>${esc(it.name)}</b> ${tag(it.rarity)}</div>
      <p class="muted small">${esc(it.desc)}</p>
      ${it.owned ? `<div class="price">You own this</div>` : optionC
        ? `<div class="price">Purchases paused by Option C</div>`
        : !w.available
        ? `<div class="price">${esc(w.lockedReason || "Locked")}</div>`
        : points >= it.price
          ? `<button type="button" class="primary" data-buy="${esc(it.id)}" ${actionBusy ? "disabled" : ""}>Buy · ${it.price.toLocaleString()} Open World pts</button>`
          : `<div class="price">${it.price.toLocaleString()} Open World pts</div><div class="muted small">${(it.price - points).toLocaleString()} more points to go</div>`}
    </div>`).join("");
  const pct = Math.min(100, Math.round((100 * w.pool) / w.poolTarget));
  const contributionLocked = !w.available || optionC;
  return `<div class="weeklyHead"><b id="weeklyClock"></b><b class="myPts">You have ${points.toLocaleString()} Open World points</b><span class="muted small">The same three accessories as Clap Catch's Weekly Shop, rotating every Monday at 9am Sydney time.</span></div>
    ${w.lockedReason ? `<p class="warn">${esc(w.lockedReason)}</p>` : ""}
    <div class="items">${items}</div>
    <section class="poolContribution">
      <h3>🌐 Contribute to the community pool</h3>
      <div class="pool"><div class="poolBar"><i style="width:${pct}%"></i></div><span class="muted small">${w.pool.toLocaleString()} / ${w.poolTarget.toLocaleString()} pool points. When full, the Weekly Shop refreshes for everyone.</span></div>
      <div class="contributeRow"><label for="poolContributionAmount">Pool points to contribute</label><input id="poolContributionAmount" type="number" min="${w.minContribution}" max="${w.poolTarget}" step="1" value="${w.minContribution * 5}" ${contributionLocked || actionBusy ? "disabled" : ""}><button type="button" id="contributeBtn" class="primary" ${contributionLocked || actionBusy ? "disabled" : ""}>Contribute</button></div>
      <p class="muted small" id="poolCostPreview">Open World cost: ${Math.ceil(w.minContribution * 5 * 2 * (1 + (w.shopMarkupPct || 0) / 100)).toLocaleString()} points</p>
      <p class="muted small">Minimum ${w.minContribution} pool points. The amount you enter is added to the shared pool; your Open World balance is charged <b>2×</b> that amount.</p>
      ${optionC ? `<p class="warn small">Community-pool contributions are paused by Option C because they modify Clap Catch's shared weekly pool.</p>` : ""}
    </section>
    ${shopMsg ? `<p class="buyMsg">${esc(shopMsg)}</p>` : ""}
    <p class="muted small buyNote">Weekly accessory prices start at 2× Clap Catch's normal prices${shop.shopMarkupPct ? `, plus the Dictator's ${shop.shopMarkupPct}% shop markup` : ""}. ${priceNote} ${CLAPCATCH_URL ? `<a href="${esc(CLAPCATCH_URL)}" target="_blank" rel="noopener">Open Clap Catch</a>` : ""}</p>`;
}

function packsHtml() {
  const optionC = shop.optionCEnabled !== false || shop.optionCStatusAvailable === false;
  const cards = (shop.packs || []).map((p) => `
    <div class="pack ${p.available ? "" : "packLocked"}">
      <div class="packHead"><span class="packIcon">${esc(p.icon)}</span><div><b>${esc(p.name)}</b><div class="muted small">${p.cost.toLocaleString()} Open World points · 2× Clap Catch price${shop.shopMarkupPct ? ` + ${shop.shopMarkupPct}% Dictator markup` : ""}${p.story ? " · Story unlock" : ""}</div></div></div>
      <div class="packSkins">${p.skins.map((s) => `
        <div class="ps ${s.owned ? "owned" : ""}"><canvas width="84" height="84" data-skin="${esc(s.id)}"></canvas>
          <div class="small"><b>${esc(skinName(s.id))}</b></div>${tag(s.rarity)}<div class="muted small">${s.odds}% ${s.owned ? "· owned" : ""}</div></div>`).join("")}</div>
      ${optionC
        ? `<p class="muted small">Skin-pack rolls paused by Option C</p>`
        : p.available
          ? `<button type="button" class="primary skinPackRoll" data-skin-pack="${esc(p.id)}" ${actionBusy || points < p.cost ? "disabled" : ""}>${actionBusy ? "Rolling…" : `Roll pack · ${p.cost.toLocaleString()} pts`}</button>`
          : `<p class="muted small">${esc(p.lockedReason || "Locked")}</p>`}
    </div>`).join("");
  const rollResult = lastRoll ? `<div class="skinRollResult"><b>🎉 ${esc(lastRoll.packName)} opened!</b><div class="resultPrize">${esc(skinName(lastRoll.prize))}</div>${tag(lastRoll.rarity)}<div class="muted small">${lastRoll.price.toLocaleString()} points spent · owned in both games</div></div>` : "";
  return `<p class="muted small buyNote">Roll a specific Clap Catch skin pack using Open World points. The skin is added to both your Open World wardrobe and your Clap Catch account. The displayed odds match Clap Catch, including its Lucky Event boost when active. ${shop.shopMarkupPct ? `Current Dictator shop markup: ${shop.shopMarkupPct}%. ` : ""}${priceNote} ${CLAPCATCH_URL ? `<a href="${esc(CLAPCATCH_URL)}" target="_blank" rel="noopener">Open Clap Catch</a>` : ""}</p>
    ${rollResult}${shopMsg && !lastRoll ? `<p class="buyMsg">${esc(shopMsg)}</p>` : ""}<div class="packs">${cards}</div>`;
}

function wardrobeHtml() {
  if (!me) return `<p class="muted pad">Loading…</p>`;
  const skins = [{ id: "default", n: 1, rarity: "common" }, ...me.skins];
  const wearing = me.equippedSkin;
  const skinCards = skins.map((s) => `
    <div class="item ${wearing === s.id ? "on" : ""}">
      <canvas width="96" height="96" data-skin="${esc(s.id)}"></canvas>
      <div class="nm"><b>${esc(s.id === "default" ? "Plain" : skinName(s.id))}</b></div>${tag(s.rarity)}${s.n > 1 ? ` <span class="muted small">×${s.n}</span>` : ""}
      <button type="button" data-skin-wear="${esc(s.id)}" class="${wearing === s.id ? "secondary" : ""}" ${wearing === s.id ? "disabled" : ""}>${wearing === s.id ? "Wearing" : "Wear"}</button>
    </div>`).join("");
  const accCards = me.acc.map((a) => {
    const on = me.accEq[a.slot] === a.id;
    return `<div class="item ${on ? "on" : ""}">
      <canvas width="96" height="96" data-acc="${esc(a.id)}" data-slot="${esc(a.slot)}"></canvas>
      <div class="nm"><b>${esc(a.name)}</b></div>${tag(a.rarity)}
      <p class="muted small">${esc(a.desc)}</p>
      ${a.id === "cap" ? `<div class="capColors">${CAP_COLORS.map((c) => `<button type="button" class="capDot ${me.capColor === c ? "on" : ""}" data-cap="${c}" style="background:${c}" aria-label="cap colour"></button>`).join("")}</div>` : ""}
      ${a.wearable ? `<button type="button" data-acc-wear="${esc(a.id)}" data-slot="${esc(a.slot)}" class="${on ? "secondary" : ""}">${on ? "Take off" : "Wear"}</button>` : `<div class="muted small">Only does something in Clap Catch.</div>`}
    </div>`;
  }).join("");
  const empty = !me.linked && !me.skins.length && !me.acc.length
    ? `<div class="empty"><h3>Nothing here yet</h3><p class="muted">Link your Clap Catch account to bring your skins and accessories over.</p><button type="button" id="linkBtn2" class="primary">Link Clap Catch</button></div>` : "";
  return `${empty}<h3 class="sec">Skins</h3><div class="items">${skinCards}</div>
    <h3 class="sec">Accessories</h3>${me.acc.length ? `<div class="items">${accCards}</div>` : `<p class="muted small">No accessories yet.</p>`}
    <p class="err" id="wardErr"></p>`;
}

let wardBusy = false;
function wireWardrobe() {
  const run = async (args) => {
    if (wardBusy) return; wardBusy = true;
    try { me = await api("equip", args); fire("look"); render(); }
    catch (e) { const el = $("wardErr"); if (el) el.textContent = e.message; }
    finally { wardBusy = false; }
  };
  document.querySelectorAll("[data-skin-wear]").forEach((b) => (b.onclick = () => run({ skin: b.dataset.skinWear })));
  document.querySelectorAll("[data-acc-wear]").forEach((b) => (b.onclick = () => {
    const on = me.accEq[b.dataset.slot] === b.dataset.accWear;
    run({ slot: b.dataset.slot, id: on ? null : b.dataset.accWear });
  }));
  document.querySelectorAll("[data-cap]").forEach((b) => (b.onclick = () => run({ capColor: b.dataset.cap })));
}

// ---------------------------------------------------------------- the "link your account" box
// Used from the shop, and offered once before the game starts when someone signs in with a Clap Catch
// username. (The sign-up form has its own boxes for the same thing: see main.js.)
let modalDone = null;
function closeLinkModal() { $("linkModal").hidden = true; const d = modalDone; modalDone = null; if (d) d(); }
export function showLinkModal() {
  const m = $("linkModal"), direct = !!(me && me.isClapCatchLogin);
  $("lmDirect").hidden = !direct; $("lmFields").hidden = direct;
  $("lmErr").textContent = ""; $("lmPass").value = "";
  m.hidden = false;
  (direct ? $("lmGo") : $("lmUser")).focus();
}
// shows the box and waits until the player has linked or said "Not now"
export function askLink() { return new Promise((res) => { modalDone = res; showLinkModal(); }); }
$("lmCancel").addEventListener("click", closeLinkModal);
$("lmGo").addEventListener("click", async () => {
  const direct = !!(me && me.isClapCatchLogin), btn = $("lmGo");
  btn.disabled = true; $("lmErr").textContent = "";
  try {
    if (!direct && (!$("lmUser").value.trim() || !$("lmPass").value)) throw new Error("Type your Clap Catch username and password.");
    await (direct ? linkClapCatch() : linkClapCatch($("lmUser").value, $("lmPass").value));
    closeLinkModal();
    if (open) { await load(); tab = "wardrobe"; render(); }
  } catch (e) { $("lmErr").textContent = e.message; }
  finally { btn.disabled = false; }
});
