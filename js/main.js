import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { firebaseConfig, WS_URL, CC_EMAIL_DOMAIN } from "../config.js";
import { startGame, stopGame } from "./game.js";
import * as shop from "./shop.js";
import * as social from "./social.js";

const $ = (id) => document.getElementById(id);
// One login for everything: username + password. Behind the scenes it is username@clapcatch.game, exactly like Clap Catch.
const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const MESSAGES = {
  "auth/invalid-credential": "Wrong username or password.",
  "auth/invalid-email": "Usernames can only use letters, numbers and _ (3-16 characters).",
  "auth/user-not-found": "Wrong username or password.",
  "auth/wrong-password": "Wrong username or password.",
  "auth/email-already-in-use": "That username is taken. If it's yours, use Sign in.",
  "auth/weak-password": "Password must be at least 6 characters.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
  "auth/network-request-failed": "Network error. Check your connection.",
  "auth/operation-not-allowed": "Username sign-in isn't enabled in Firebase yet (Authentication > Sign-in method > Email/Password).",
};

let mode = "in";
let busy = false;

const configured = !String(firebaseConfig.apiKey).startsWith("PASTE") && !WS_URL.includes("YOUR-");
if (!configured) {
  $("err").textContent = "Setup incomplete: fill in site/config.js (Firebase config and server address).";
  $("loginBtn").disabled = true; $("signupBtn").disabled = true;
}

const app = configured ? initializeApp(firebaseConfig) : null;
// initializeAuth instead of getAuth: getAuth also loads Google's popup/redirect sign-in helper, which only works on
// http(s) pages and throws "operation-not-supported-in-this-environment" when the game is opened as a local file.
// Username + password sign-in never needs it. Saved logins use IndexedDB, then localStorage, then memory only.
const auth = app ? initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence] }) : null;

function setMode(m) { mode = m; }
$("signupBtn").onclick = () => { setMode("up"); $("loginForm").requestSubmit(); };
$("loginBtn").onclick = () => setMode("in");

function showError(e) {
  console.error(e);
  $("err").textContent = MESSAGES[e && e.code] || (e && e.message) || "Something went wrong.";
}
function setBusy(b) {
  $("loginBtn").disabled = b || !configured; $("signupBtn").disabled = b || !configured;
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
  social.setUser(user);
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
  for (const id of ["hud", "chat", "account", "minimap", "abilities", "help"]) $(id).hidden = false;
  startGame(user);
  if (note) toast(note);
}
function showLogin() {
  current = null;
  shop.clearUser();
  social.clearUser();
  $("mmLegend").hidden = true;
  stopGame();
  $("login").hidden = false;
  for (const id of ["hud", "chat", "account", "minimap", "abilities", "help", "banner"]) $(id).hidden = true;
  $("password").value = "";
  setBusy(false);
}

$("loginForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  if (!auth) return;
  $("err").textContent = "";
  const name = $("username").value.trim();
  const password = $("password").value;
  if (!USERNAME_RE.test(name)) { $("err").textContent = "Usernames can only use letters, numbers and _ (3-16 characters)."; return; }
  const email = name.toLowerCase() + CC_EMAIL_DOMAIN;
  setBusy(true);
  busy = true; // keeps onAuthStateChanged from starting the game too early
  try {
    if (mode === "up") await createUserWithEmailAndPassword(auth, email, password);
    else await signInWithEmailAndPassword(auth, email, password);
    busy = false;
    enter(auth.currentUser);
  } catch (e) {
    busy = false;
    showError(e);
    setBusy(false);
  }
});

$("logout").onclick = () => { if (auth) signOut(auth); };

if (auth) {
  onAuthStateChanged(auth, (user) => {
    if (busy) return;
    if (user) enter(user); else showLogin();
  });
}
