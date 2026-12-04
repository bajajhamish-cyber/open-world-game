import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signInWithPopup, GoogleAuthProvider, updateProfile, signOut,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { firebaseConfig, WS_URL, CC_EMAIL_DOMAIN } from "../config.js";
import { startGame, stopGame } from "./game.js";
import * as shop from "./shop.js";

const $ = (id) => document.getElementById(id);
const MESSAGES = {
  "auth/invalid-credential": "Wrong email/username or password.",
  "auth/invalid-email": "That email address doesn't look right.",
  "auth/email-already-in-use": "An account with that email already exists. Use Sign in instead.",
  "auth/weak-password": "Password must be at least 6 characters.",
  "auth/popup-closed-by-user": "The Google window was closed before finishing.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
  "auth/network-request-failed": "Network error. Check your connection.",
  "auth/operation-not-allowed": "This sign-in method isn't enabled in the Firebase console yet.",
  "auth/unauthorized-domain": "This website's address isn't in Firebase > Authentication > Settings > Authorized domains.",
};

let mode = "in";
let method = "email"; // sign in with "email" or a "cc" (Clap Catch) username
let busy = false;

const configured = !String(firebaseConfig.apiKey).startsWith("PASTE") && !WS_URL.includes("YOUR-");
if (!configured) {
  $("err").textContent = "Setup incomplete: fill in site/config.js (Firebase config and server address).";
  $("submit").disabled = true;
  $("google").disabled = true;
}

const app = configured ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;

function setMethod(m) {
  method = m; setMode(mode);
}
$("mEmail").onclick = () => setMethod("email");
$("mCC").onclick = () => setMethod("cc");
function setMode(m) {
  mode = m;
  const cc = m === "in" && method === "cc";
  $("methodRow").hidden = m !== "in";
  $("mEmail").classList.toggle("on", !cc); $("mCC").classList.toggle("on", cc);
  $("ccHint").hidden = !cc; $("ccUserRow").hidden = !cc; $("emailRow").hidden = cc;
  $("email").required = !cc; $("passLabel").textContent = cc ? "Clap Catch password" : "Password";
  $("password").minLength = cc ? 1 : 6;
  $("google").hidden = cc; $("linkRow").hidden = m !== "up"; $("linkFields").hidden = !(m === "up" && $("linkOn").checked);
  $("tabIn").classList.toggle("on", m === "in");
  $("tabUp").classList.toggle("on", m === "up");
  $("nameRow").hidden = m !== "up";
  $("submit").textContent = m === "up" ? "Create account" : "Sign in";
  $("password").autocomplete = m === "up" ? "new-password" : "current-password";
  $("err").textContent = configured ? "" : $("err").textContent;
}
$("linkOn").onchange = () => setMode(mode);
$("tabIn").onclick = () => setMode("in");
$("tabUp").onclick = () => setMode("up");

function showError(e) {
  console.error(e);
  $("err").textContent = MESSAGES[e && e.code] || (e && e.message) || "Something went wrong.";
}
function setBusy(b) {
  $("submit").disabled = b || !configured;
  $("google").disabled = b || !configured;
}

let current = null;
function toast(text) {
  const t = $("toast"); t.textContent = text; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 9000);
}
async function enter(user, note) {
  if (current === user.uid) return; // already in the game
  current = user.uid;
  $("login").hidden = true;
  shop.setUser(user);
  // find out what this player owns (so their skin shows). If the server is slow or down, just play.
  try { await shop.refreshMe(); } catch (e) { console.warn("shop info unavailable:", e && e.message); }
  if (current !== user.uid) return; // logged out while we waited
  // signed in with a Clap Catch username but never brought the skins over? offer it once, before the game starts
  const m = shop.getMe(), skipKey = "ow_skip_link_" + user.uid;
  let skip = false; try { skip = !!localStorage.getItem(skipKey); } catch {}
  if (m && m.isClapCatchLogin && !m.linked && !skip) {
    await shop.askLink();
    if (!shop.getMe().linked) { try { localStorage.setItem(skipKey, "1"); } catch {} }
    if (current !== user.uid) return;
  }
  for (const id of ["hud", "account", "minimap", "abilities", "help"]) $(id).hidden = false;
  startGame(user);
  if (note) toast(note);
}
function showLogin() {
  current = null;
  shop.clearUser();
  $("mmLegend").hidden = true;
  stopGame();
  $("login").hidden = false;
  for (const id of ["hud", "account", "minimap", "abilities", "help", "banner"]) $(id).hidden = true;
  $("password").value = "";
  setBusy(false);
}

$("loginForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  if (!auth) return;
  $("err").textContent = "";
  const ccLogin = mode === "in" && method === "cc";
  const email = ccLogin ? $("ccUser").value.trim().toLowerCase() + CC_EMAIL_DOMAIN : $("email").value.trim();
  const password = $("password").value;
  const wantLink = mode === "up" && $("linkOn").checked;
  setBusy(true);
  busy = true; // keeps onAuthStateChanged from starting the game before the name is saved
  try {
    if (mode === "up") {
      const name = $("username").value.trim();
      if (!/^[\p{L}\p{N} _-]{3,16}$/u.test(name)) throw { message: "Player name must be 3-16 letters, numbers, spaces, _ or -." };
      if (email.toLowerCase().endsWith(CC_EMAIL_DOMAIN)) throw { message: "That's a Clap Catch login. Use Sign in, then the Clap Catch account tab." };
      if (wantLink && (!$("lnUser").value.trim() || !$("lnPass").value)) throw { message: "Type your Clap Catch username and password, or untick the box." };
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name });
      await cred.user.getIdToken(true); // refresh so the token carries the name
      if (wantLink) { // bring the Clap Catch skins over (once). If this fails the account still exists: they can retry in the shop.
        shop.setUser(cred.user);
        try { const r = await shop.linkClapCatch($("lnUser").value, $("lnPass").value); linkNote = `Linked! ${r.skins} skin(s) and ${r.acc} accessory(ies) came over from Clap Catch.`; }
        catch (le) { linkNote = "Your account is ready, but linking Clap Catch failed: " + le.message + " You can try again in the shop."; }
      }
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
    busy = false;
    const note = linkNote; linkNote = "";
    enter(auth.currentUser, note);
  } catch (e) {
    busy = false;
    showError(e);
    setBusy(false);
  }
});
let linkNote = "";

$("google").onclick = async () => {
  if (!auth) return;
  $("err").textContent = "";
  setBusy(true);
  busy = true;
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
    busy = false;
    enter(auth.currentUser);
  } catch (e) {
    busy = false;
    showError(e);
    setBusy(false);
  }
};

$("logout").onclick = () => { if (auth) signOut(auth); };

if (auth) {
  onAuthStateChanged(auth, (user) => {
    if (busy) return;
    if (user) enter(user); else showLogin();
  });
}
