// ============================================================================
// EDIT THIS FILE (one thing left to fill in: WS_URL)
// ============================================================================

// 1) Firebase. Open World uses the SAME Firebase project as Clap Catch, so the logins are shared
//    and a Clap Catch account can walk straight in. This is Clap Catch's public web config
//    (safe to publish; it only identifies the project).
export const firebaseConfig = {
  apiKey: "AIzaSyBr1YKkML_CQw_DKjif4wtRRrmtvWUuHHw",
  authDomain: "clap-catch.firebaseapp.com",
  projectId: "clap-catch",
  appId: "1:1041052423272:web:1a683a5df2385fd0b117dd",
};

// 2) Your Cloudflare server address (printed by `npx wrangler deploy`).
//    Use wss:// and end with /ws, for example:
//    "wss://open-world-server.yourname.workers.dev/ws"
export const WS_URL = "wss://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev/ws";

// (nothing to fill in) the shop talks to the same server over https
export const API_URL = WS_URL.replace(/^wss:/, "https:").replace(/\/ws$/, "");

// Optional: your Clap Catch website address, so the shop can say "Buy these in Clap Catch" with a link.
// e.g. "https://yourname.github.io/clap-catch/". Leave "" to show the message without a link.
export const CLAPCATCH_URL = "";

// Clap Catch logs people in as username@clapcatch.game (players never see this)
export const CC_EMAIL_DOMAIN = "@clapcatch.game";
