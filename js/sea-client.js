// ============================================================================
// v50 — client side of the sea: water and island art, ships, cannon fire, fishing,
// the dock / ship / stall panels, the "You" boss visuals and the admin reveal.
// Pure presentation: every rule is enforced by the server (server/src/sea.js and
// islands.js). game.js wires this in through createSea({...}).
// ============================================================================
import {
  TILE, T, MAP_W, SEA, ISLAND, DOCKS, ALL_DOCKS, SEA_ISLANDS, MOORINGS, NULL_ARENA, HARBOR_RADIUS,
  nearDock, nearMooringStand, nearStall, DOCK_RANGE, SHIP_BOARD_RANGE, CAVE_BLOCK_END,
} from "./shared/world.js";
import { samplePosition } from "./shared/interpolation.js";
import * as wheels from "./fortune-wheel.js";
import { FISH, FISH_TIERS, fishOdds, ROD_COOLDOWN_MS, FISH_BOOK_REWARDS, FISH_BOOK_COMPLETE, EXOTIC_FISH, EXOTIC_TIER, EXOTIC_REWARD, EXOTIC_COLLECTION, CATCH_FIGHT } from "./shared/fish.js";
// v50 Exotic fish show up as tier 6 (one above Mythical) on the chart, in labels and in the leap effect.
const EXO_FISH = EXOTIC_FISH.map((f) => ({ ...f, tier: FISH_TIERS.length }));
const tierOf = (t) => t === FISH_TIERS.length ? EXOTIC_TIER : FISH_TIERS[t];
import { QUEST_COUNT as QUEST_TOTAL } from "./shared/quests.js";
import { FLAG_PALETTE, FLAG_W, FLAG_H, SEA_PACKS, SEA_ABILITIES, SEA_PACK_COST, SEA_RARITY_WEIGHTS } from "./shared/rebirth-data.js";
const SEA_ABILITY_IDS = Object.keys(SEA_ABILITIES);
// Painted flags (rebirth 1+): drawn once into a tiny canvas and reused.
const flagCache = new Map();
function flagCanvas(art) {
  let c = flagCache.get(art);
  if (c) return c;
  if (typeof document === "undefined") return null;
  c = document.createElement("canvas"); c.width = FLAG_W; c.height = FLAG_H;
  const g = c.getContext("2d");
  for (let i = 0; i < FLAG_W * FLAG_H; i++) { g.fillStyle = FLAG_PALETTE[parseInt(art[i], 16)] || "#fff"; g.fillRect(i % FLAG_W, Math.floor(i / FLAG_W), 1, 1); }
  if (flagCache.size > 60) flagCache.clear();
  flagCache.set(art, c);
  return c;
}
export { flagCanvas };
import { CHEST_TIERS, CHEST_TIER_IDS, SHIP_UPGRADES, SHIP_UPGRADE_COST, SHIP_COSMETICS, MAP_FRAGMENTS_NEEDED, GRAND_TREASURE } from "./shared/treasure-data.js";

// Same order as the server's SHIP_TYPE_LIST / SHIP_ROLES.
export const SHIP_TYPE_LIST = ["fisher", "transport", "stone", "fishermans", "pirate", "defence", "luxury", "cruise", "marine", "royal", "ghost", "kraken", "ironclad", "leviathan", "blackbeard"]; // blackbeard (the sea boss) is always last
export const SHIP_ROLES = ["captain", "attacker", "fisher", "paddler", "passenger"];
export const SHIPS = {
  fisher:     { name: "Basic Fisher Boat", rarity: "common", hp: 100, speed: 104, len: 52, beam: 24, hull: "#8a5a32", deck: "#c79558", trim: "#f2e6cf", sail: "#f4efe2", fishing: 1, slots: ["captain"], blurb: "Fishing rod. Weakest hull. Captain only." },
  transport:  { name: "Transport Ship", rarity: "common", hp: 150, speed: 95, len: 66, beam: 30, hull: "#2f6f74", deck: "#a7c9b8", trim: "#e3f2ec", sail: "#e9f4ef", slots: ["captain", "passenger", "passenger"], blurb: "No items. Captain + 2 passengers." },
  stone:      { name: "Stone Ship", rarity: "common", hp: 200, speed: 81, len: 56, beam: 28, hull: "#6d7178", deck: "#9ea3aa", trim: "#c9ccd1", sail: "#d7d2c6", slots: ["captain"], blurb: "No items. Double the fisher's hull, but tubby and slow. Captain only." },
  fishermans: { name: "Fisherman's Ship", rarity: "rare", hp: 200, speed: 178, len: 64, beam: 26, hull: "#1f5aa6", deck: "#dbe8f6", trim: "#ffffff", sail: "#ffffff", fishing: 1.2, paddle: true, slots: ["captain", "fisher", "paddler"], blurb: "The fastest common/rare. Two rods: the captain and a fisher. Plus a paddler." },
  pirate:     { name: "Pirate Ship", rarity: "rare", hp: 150, speed: 154, len: 76, beam: 32, hull: "#2a2220", deck: "#6b4a32", trim: "#c8a26a", sail: "#1b1b1b", cannon: 25, paddle: true, slots: ["captain", "attacker", "attacker", "paddler"], blurb: "Cannons (25). Captain + 2 attackers. Quite fast. Plus a paddler." },
  defence:    { name: "Defence Boat", rarity: "rare", hp: 400, speed: 113, len: 80, beam: 38, hull: "#4b5563", deck: "#8b95a3", trim: "#d1d5db", sail: "#cbd5e1", ram: true, paddle: true, slots: ["captain", "passenger", "passenger", "passenger", "passenger", "paddler"], blurb: "Bow ram saws ships in half. 5 aboard. Tough, but its wide hull is slower. Plus a paddler." },
  luxury:     { name: "Luxury Fisherboat", rarity: "legendary", hp: 700, speed: 136, len: 92, beam: 38, hull: "#f5f1e6", deck: "#d8b46a", trim: "#c99a2e", sail: "#fffaf0", fishing: 1.5, paddle: true, slots: ["captain", "fisher", "fisher", "fisher", "fisher", "paddler"], blurb: "Captain + 4 fishers. Very strong hull. 1.5x catches. Plus a paddler." },
  cruise:     { name: "Pirate Cruise", rarity: "legendary", hp: 500, speed: 101, len: 110, beam: 44, hull: "#5a1717", deck: "#8b5a3c", trim: "#e0b35a", sail: "#2a0f0f", cannon: 45, paddle: true, slots: ["captain", "attacker", "attacker", "attacker", "attacker", "paddler", "paddler", "paddler", "paddler"], blurb: "Cannons (45). 4 attackers + 4 paddlers: row with SPACE for up to 1.5x." },
  marine:     { name: "Marine Voyage", rarity: "legendary", hp: 900, speed: 135, len: 110, beam: 46, hull: "#1b2c4f", deck: "#7d8ca8", trim: "#e5e9f2", sail: "#e8edf6", cannon: 45, ram: true, paddle: true, slots: ["captain", "attacker", "attacker", "passenger", "passenger", "passenger", "passenger", "passenger", "passenger", "paddler", "paddler"], blurb: "Ram + cannons (45). 9 aboard. One of the toughest. Plus 2 paddlers." },
  royal:      { name: "Royal Voyage", rarity: "mythical", hp: 1500, speed: 214, len: 124, beam: 50, hull: "#3b1a5a", deck: "#d6b25e", trim: "#ffe08a", sail: "#7b3fb0", cannon: 160, fishing: 2, paddle: true, slots: ["captain", "fisher", "fisher", "paddler", "paddler", "attacker", "attacker"], blurb: "Best all-rounder. Mythical cannons (160), 2× catch, 1,500 hull; paddle up to 257. Bow thrusters: quick to full speed and nimble for its size." },
  ghost:      { name: "Ghost Ship", rarity: "chest", hp: 300, speed: 277, len: 128, beam: 48, hull: "#9fd8d0", deck: "#d8f4ef", trim: "#e9fffb", sail: "#e6fffb", fishing: 1.3, ghost: true, paddle: true, slots: ["captain", "passenger", "paddler"], blurb: "Chest-only. Fastest hull on the sea (277; long and slim), but only 300 hull, no cannons, 3 crew. Raiders barely notice it. Plus a paddler." },
  kraken:     { name: "Kraken Hull", rarity: "chest", hp: 1800, speed: 125, len: 132, beam: 50, hull: "#1d4a3c", deck: "#4f7f63", trim: "#7dffb8", sail: "#0f2e25", cannon: 45, ram: true, paddle: true, slots: ["captain", "attacker", "attacker", "passenger", "passenger", "paddler"], blurb: "Chest-only. Toughest hull on the sea (1,800) with a tentacle ram, but slow, light cannons (45), no rod. Plus a paddler." },
  ironclad:   { name: "Ironclad Ram", rarity: "mythical", hp: 2600, speed: 185, len: 84, beam: 34, hull: "#2b2f36", deck: "#5d636e", trim: "#d9a441", sail: "#8a1c1c", cannon: 90, fishing: 1.5, ram: true, slots: ["captain"], blurb: "One player only. The toughest hull on the sea, a bow ram, a cannon and a rod, and quick for its size." },
  leviathan:  { name: "Celestial Leviathan", rarity: "exotic", hp: 2000, speed: 200, len: 120, beam: 46, hull: "#0f3d4a", deck: "#39f0d8", trim: "#fff3b0", sail: "#132a5c", cannon: 210, fishing: 2.2, paddle: true, flexSeats: true, slots: ["captain", "any", "any", "any", "any"], blurb: "Exotic. Five aboard and every seat can be any role. The hardest-hitting cannons on the sea, and 0.2% of hooks are an Exotic fish." },
  blackbeard: { name: "Blackbeard's Ship", rarity: "boss", hp: 90000, speed: 187, len: 150, beam: 56, hull: "#151214", deck: "#3a2a1f", trim: "#b3261e", sail: "#0b0b0d", cannon: 140, slots: [], blurb: "The sea boss." },
};
// Same as the server's shipItems(): what your E / Q / R buttons become aboard, by role.
export const SHIP_ITEMS = { cannon: { icon: "💣", name: "Cannon" }, rod: { icon: "🎣", name: "Fishing rod" }, paddle: { icon: "🚣", name: "Paddle" } };
// Blackbeard's items (from sinking Blackbeard's Ship): they upgrade your own cannon / rod / paddle on any ship.
export const BB_ITEMS = { // tokens: each buys a ship upgrade in Power Plaza ("☠ Ship upgrades"); levels cost 1, 2, 4
  rod: { name: "Blackbeard's Rod", icon: "🎣", upgrade: "Blackbeard's Lure", effect: "fish worth 10% more and a third of a rarity better, per level" },
  cannon: { name: "Blackbeard's Cannon", icon: "💣", upgrade: "Blackbeard's Powder", effect: "cannons hit 20% harder per level" },
  paddle: { name: "Blackbeard's Paddle", icon: "🛶", upgrade: "Blackbeard's Oars", effect: "paddling 25% easier per level" },
};
export function shipItems(type, role) {
  const def = SHIPS[type]; if (!def) return [];
  if (role === "captain") return [def.cannon ? "cannon" : null, def.fishing ? "rod" : null].filter(Boolean);
  if (role === "attacker") return def.cannon ? ["cannon"] : [];
  if (role === "fisher") return def.fishing ? ["rod"] : [];
  if (role === "paddler") return def.paddle ? ["paddle"] : [];
  return [];
}
const RARITY_COLOR = { common: "#c9d2dc", rare: "#5fb4ff", legendary: "#ffb547", mythical: "#d27bff", chest: "#7dffb8", exotic: "#39f0d8" };
// v51 (same numbers as the server): fish a hold carries at once, and the sailing / docking / unloading fees
const HOLD_FISH_MAX = { common: 5, rare: 10, legendary: 15, chest: 15, mythical: 25, exotic: 30 };
const SAIL_COST = 500, DOCK_COST = 1000, UNLOAD_COST = 500, REPAIR_PTS_PER_HP = 5;
const NPC_LABEL = ["", "#cfe9ff", "#a9c8ff", "#ff8b7a", "#ff4d4d", "#9fe0c8", "#7dffd8"]; // 4 = Blackbeard, 5 = Drowned Corsair, 6 = the Abyssal Maw
const r2 = (v) => Math.round(v * 100) / 100;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString("en-US");
const lerpAngle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const hash = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

const CSS = `
.seaPanel{position:fixed;z-index:46;left:50%;top:max(16px,9vh);transform:translateX(-50%);width:min(520px,calc(100vw - 24px));max-height:calc(100vh - max(32px,18vh));overflow:auto;
  background:linear-gradient(160deg,rgba(14,32,48,.97),rgba(8,18,28,.98));border:1px solid rgba(120,200,255,.45);border-radius:16px;color:#e8f4ff;
  box-shadow:0 18px 60px rgba(0,0,0,.55);padding:16px 18px;font:14px/1.4 Outfit,system-ui,sans-serif}
.seaPanel[hidden]{display:none}
.seaPanel h2{margin:0 0 2px;font:900 22px Outfit,system-ui,sans-serif;display:flex;justify-content:space-between;align-items:center;gap:8px}
.seaPanel h3{margin:14px 0 6px;font:800 12px Outfit,system-ui,sans-serif;letter-spacing:.12em;color:#8fd3ff;text-transform:uppercase}
.seaPanel .sub{color:#a8c4da;font-size:12px}
.seaPanel button{font:700 13px Outfit,system-ui,sans-serif;color:#fff;background:#1d5d8a;border:1px solid #4fa3db;border-radius:9px;padding:7px 11px;cursor:pointer}
.seaPanel button:hover{background:#2671a6}.seaPanel button:disabled{opacity:.45;cursor:not-allowed}
.seaPanel button.gold{background:#8a5d12;border-color:#e6b247}.seaPanel button.gold:hover{background:#a66f16}
.seaPanel button.red{background:#7a2430;border-color:#d0566a}
.seaPanel .x{background:transparent;border:0;font-size:20px;padding:2px 6px}
.seaGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(155px,1fr));gap:8px}
.seaCard{border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:9px;background:rgba(255,255,255,.04);display:flex;flex-direction:column;gap:5px}
.seaCard b{font-size:14px}.seaCard small{color:#a9bfd0;font-size:11px;line-height:1.35}
.seaCard canvas{width:100%;height:58px;border-radius:8px;background:#164f7a}
.seaRow{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.seaCrew{display:grid;grid-template-columns:1fr auto auto;gap:6px;align-items:center}
.seaCrew select{font:inherit;background:#0f2a3e;color:#fff;border:1px solid #3c7aa6;border-radius:7px;padding:4px}
.seaMsg{min-height:18px;color:#ffd98a;font-size:13px;margin-top:8px}
.seaOdds{font-size:12px;color:#c3d6e4;display:flex;gap:6px;flex-wrap:wrap}.seaOdds span{padding:2px 7px;border-radius:999px;background:rgba(255,255,255,.07)}
.seaLB{display:grid;grid-template-columns:1fr 1fr;gap:10px}.seaLB ol{margin:0;padding-left:20px}.seaLB li{margin:2px 0}
.seaPackGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:9px;margin:8px 0}
.seaPackCard{border:1px solid rgba(255,180,71,.35);border-radius:12px;padding:9px;background:rgba(255,140,40,.06);display:flex;flex-direction:column;gap:6px}
.seaPackCard h3{margin:0 0 2px}.seaAbRow{display:grid;grid-template-columns:22px 1fr auto;gap:6px;align-items:start;font-size:12px}
.seaAbRow small{color:#a9bfd0}.seaAbRow em{font-style:normal;color:#ffd98a;font-weight:700}
.seaHolders{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:6px}.seaHolders div{padding:7px 9px;border-radius:9px;background:rgba(255,255,255,.05)}
#seaHud{position:fixed;left:50%;bottom:118px;transform:translateX(-50%);z-index:30;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:6px}
#seaHud[hidden]{display:none}
#seaHud .pill{background:rgba(8,22,34,.86);border:1px solid rgba(110,190,240,.5);border-radius:999px;padding:6px 14px;color:#e8f6ff;font:700 13px Outfit,system-ui,sans-serif;white-space:nowrap}
#seaHud .hint{font-weight:600;color:#a9d6f5;font-size:12px}
#seaHud .bar{width:220px;height:8px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden}#seaHud .bar i{display:block;height:100%;background:linear-gradient(90deg,#ffd36b,#ff8a3d)}
#combatHud{position:fixed;top:54px;left:50%;transform:translateX(-50%);z-index:31;pointer-events:none;background:rgba(60,10,16,.88);border:1px solid #e0566b;color:#ffe4e8;border-radius:999px;padding:6px 14px;font:800 13px Outfit,system-ui,sans-serif;white-space:nowrap}
#combatHud[hidden]{display:none}#combatHud small{font-weight:600;color:#ffb8c2}
#youHud{position:fixed;top:92px;left:50%;transform:translateX(-50%);z-index:31;width:min(520px,calc(100vw - 24px));pointer-events:none;background:rgba(4,16,12,.9);border:1px solid #39d98a;border-radius:12px;padding:8px 12px;color:#d9ffe9;font:700 13px ui-monospace,Menlo,monospace}
#youHud[hidden]{display:none}#youHud .track{height:10px;background:rgba(255,255,255,.1);border-radius:6px;overflow:hidden;margin:5px 0}#youHud .track i{display:block;height:100%;background:linear-gradient(90deg,#39d98a,#a2ffcf)}
#youHud .fw{color:#ffcf6b}
#bbHud{position:fixed;top:92px;left:50%;transform:translateX(-50%);z-index:31;width:min(520px,calc(100vw - 24px));pointer-events:none;background:rgba(26,6,6,.9);border:1px solid #b3261e;border-radius:12px;padding:8px 12px;color:#ffe3e0;font:700 12px Outfit,system-ui,sans-serif;text-align:center}
#fightHud{position:fixed;left:50%;top:180px;transform:translateX(-50%);z-index:40;width:min(440px,calc(100vw - 24px));background:rgba(6,14,26,.94);border:2px solid #ff5ad1;border-radius:14px;padding:10px 14px;color:#eef6ff;font:700 13px Outfit,system-ui,sans-serif;text-align:center;touch-action:manipulation;user-select:none;transition:transform .08s ease-out}#fightHud[hidden]{display:none}#fightHud.press{transform:translateX(-50%) scale(1.03)}#fightHud .ft{display:block;font-size:16px;margin-bottom:6px}#fightHud .track{height:16px;background:rgba(255,255,255,.1);border-radius:8px;overflow:hidden}#fightHud .track i{display:block;height:100%;transition:width .1s linear}#fightHud .row{display:flex;justify-content:space-between;margin-top:6px;font-size:12px;color:#b9cde3}#fightHud kbd{background:#fff;color:#111;border-radius:4px;padding:0 5px}
.exoMoment{position:fixed;inset:0;z-index:60;pointer-events:none;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Outfit,system-ui,sans-serif;background:radial-gradient(circle at 50% 45%,rgba(0,0,0,.15),rgba(0,0,0,.7));animation:exoIn .45s ease-out both}.exoMoment.out{animation:exoOut .7s ease-in forwards}.exoBloom{position:absolute;left:50%;top:44%;width:620px;height:620px;margin:-310px 0 0 -310px;border-radius:50%;background:radial-gradient(circle,var(--c),transparent 62%);opacity:.32;animation:exoBloom 1.4s ease-out both}.exoRays{position:absolute;left:50%;top:44%;width:900px;height:900px;margin:-450px 0 0 -450px;background:repeating-conic-gradient(from 0deg,rgba(255,255,255,.10) 0 7deg,transparent 7deg 22deg);border-radius:50%;-webkit-mask:radial-gradient(circle,#000 18%,transparent 62%);mask:radial-gradient(circle,#000 18%,transparent 62%);animation:exoSpin 14s linear infinite}.exoSpray{position:absolute;left:50%;top:44%;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;border:3px solid var(--c);animation:exoRing 1.3s ease-out .15s both}.exoFish{font-size:120px;line-height:1;filter:drop-shadow(0 0 26px var(--c));animation:exoPop .9s cubic-bezier(.2,1.6,.4,1) .1s both, exoBob 2.4s ease-in-out 1s infinite}.exoTitle{margin-top:14px;font-weight:900;font-size:46px;letter-spacing:.12em;color:var(--a);text-shadow:0 4px 0 rgba(0,0,0,.5),0 0 24px var(--c);animation:exoSlam .55s cubic-bezier(.2,1.4,.4,1) .45s both;background:linear-gradient(100deg,var(--a) 40%,#fff 50%,var(--a) 60%) 0 0/300% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}.exoMoment .exoTitle{animation:exoSlam .55s cubic-bezier(.2,1.4,.4,1) .45s both,exoShine 2.2s ease-in-out 1s 1 both}.exoName{margin-top:4px;font-weight:800;font-size:26px;color:var(--c);text-shadow:0 2px 0 rgba(0,0,0,.6);animation:exoUp .5s ease-out .75s both}.exoSub{margin-top:8px;font-weight:700;font-size:15px;color:#eaf6ff;opacity:.9;animation:exoUp .5s ease-out 1s both}@keyframes exoIn{from{opacity:0}to{opacity:1}}@keyframes exoOut{to{opacity:0;transform:scale(1.04)}}@keyframes exoBloom{from{transform:scale(.2);opacity:.5}to{transform:scale(1);opacity:.32}}@keyframes exoSpin{to{transform:rotate(360deg)}}@keyframes exoRing{from{transform:scale(1);opacity:.9}to{transform:scale(14);opacity:0}}@keyframes exoPop{from{transform:translateY(120px) scale(.2) rotate(-25deg);opacity:0}to{transform:none;opacity:1}}@keyframes exoBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}@keyframes exoSlam{from{transform:scale(2.4);opacity:0}to{transform:none;opacity:1}}@keyframes exoShine{from{background-position:100% 0}to{background-position:0 0}}@keyframes exoUp{from{transform:translateY(14px);opacity:0}to{transform:none;opacity:1}}@media (max-width:600px){.exoFish{font-size:84px}.exoTitle{font-size:32px}.exoName{font-size:20px}}@media (prefers-reduced-motion: reduce){.exoRays,.exoFish{animation:none}}
#murkHud{position:fixed;bottom:262px;left:50%;transform:translateX(-50%);z-index:31;width:min(460px,calc(100vw - 24px));pointer-events:none;background:rgba(3,10,9,.9);border:1px solid #5fd3b5;border-radius:12px;padding:7px 12px;color:#dff7ef;font:700 12px Outfit,system-ui,sans-serif;text-align:center}#murkHud[hidden]{display:none}#murkHud .track{height:7px;background:rgba(255,255,255,.1);border-radius:5px;overflow:hidden;margin-top:5px}#murkHud .track i{display:block;height:100%;transition:width .3s linear}
#bbHud[hidden]{display:none}#bbHud .track{height:10px;background:rgba(255,255,255,.1);border-radius:6px;overflow:hidden;margin:5px 0}#bbHud .track i{display:block;height:100%;background:linear-gradient(90deg,#7a0f0f,#ff4d4d)}#bbHud .fw{color:#ffb4a8}
#seaPrompt{position:fixed;left:50%;bottom:214px;transform:translateX(-50%);z-index:32}
#seaPrompt[hidden]{display:none}
#seaPrompt button{font:800 14px Outfit,system-ui,sans-serif;color:#fff;background:rgba(18,70,110,.92);border:1px solid #6cc0f5;border-radius:12px;padding:9px 14px;display:flex;gap:10px;align-items:center;cursor:pointer}
#seaPrompt kbd{background:#0b2a40;border:1px solid #5aa6d8;border-radius:6px;padding:1px 7px}
#packBanner{position:fixed;top:54px;left:50%;transform:translateX(-50%);z-index:30;pointer-events:none;max-width:min(760px,calc(100vw - 580px));text-align:center;line-height:1.35;background:linear-gradient(90deg,rgba(90,47,138,.92),rgba(138,93,18,.92));border:1px solid #ffd166;color:#fff6d8;border-radius:18px;padding:6px 16px;font:800 13px Outfit,system-ui,sans-serif;white-space:normal;box-shadow:0 0 18px rgba(255,209,102,.35)}
#packBanner[hidden]{display:none}
#chestBanner{position:fixed;top:168px;left:50%;transform:translateX(-50%);z-index:31;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:2px;text-align:center;max-width:min(560px,92vw);background:rgba(12,28,44,.94);border:2px solid #ffd166;border-radius:14px;padding:10px 18px;color:#e8f2fa;font:600 13px Outfit,system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.45);opacity:1;transition:opacity .6s ease}
#chestBanner b{font-weight:900}#chestBanner>b:first-child{font-size:17px}#chestBanner.out{opacity:0}#chestBanner[hidden]{display:none}
.dockHead{display:flex;align-items:center;gap:10px;margin-bottom:10px}.dockHead h2{margin:0;font-size:20px;flex:0 0 auto}
.dockHead .chips{display:flex;gap:6px;margin-left:auto;flex-wrap:wrap;justify-content:flex-end}.dockHead .chips span{background:rgba(255,255,255,.07);border-radius:999px;padding:3px 9px;font:700 12px Outfit,system-ui,sans-serif;color:#dbeefb}
.seg{display:flex;background:rgba(0,0,0,.25);border-radius:10px;padding:3px;gap:2px;margin-bottom:12px}.seg button{flex:1;background:transparent;border:0;border-radius:8px;padding:6px 4px;color:#a9c4d8}.seg button.on{background:#2671a6;color:#fff}.seg button:hover{background:rgba(255,255,255,.06)}.seg button.on:hover{background:#2671a6}
.rollBar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.04)}.rollBar .odds{font-size:11px;color:#9fb6c8}.rollBar .odds i{font-style:normal;font-weight:800}
.listHead{margin:14px 0 6px;font:800 11px Outfit,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#8fd3ff;display:flex;gap:6px;align-items:center}.listHead span{background:rgba(143,211,255,.15);border-radius:999px;padding:0 7px;letter-spacing:0}
.shipList{display:flex;flex-direction:column;gap:4px;max-height:300px;overflow:auto;padding-right:2px}
.shipRow{display:grid;grid-template-columns:84px 1fr auto;gap:10px;align-items:center;padding:5px 8px 5px 5px;border-radius:10px;background:rgba(255,255,255,.035)}.shipRow:hover{background:rgba(255,255,255,.07)}
.shipRow canvas{width:84px;height:38px;border-radius:7px;background:#164f7a}.shipRow .meta{display:flex;flex-direction:column;min-width:0}.shipRow .meta small{color:#9fb6c8;font-size:11px}.shipRow button{min-width:78px}
.empty{color:#9fb6c8;font-size:13px;padding:14px;text-align:center;border:1px dashed rgba(255,255,255,.12);border-radius:10px}
.slimAd{margin-top:12px;padding:7px 10px;border-radius:9px;font-size:12px;color:#f3e6ff;background:linear-gradient(90deg,rgba(90,47,138,.35),rgba(138,93,18,.25));border:1px solid rgba(255,209,102,.35)}
.shipRow .pen{background:none;border:0;padding:0 2px;margin:0;min-width:0;font-size:11px;opacity:.55;cursor:pointer}.shipRow .pen:hover{opacity:1}
.renameRow{display:flex;gap:6px;align-items:center}.renameRow input{flex:1;min-width:0;font:inherit;font-size:13px;background:#0f2a3e;color:#fff;border:1px solid #3c7aa6;border-radius:7px;padding:4px 7px}.renameRow .mini{min-width:0;padding:4px 9px;font-size:12px}.renameRow .ghostBtn{background:rgba(255,255,255,.08)}
.qFirsts{display:grid;grid-template-columns:1fr 1fr;gap:3px 10px;max-height:340px;overflow:auto;padding-right:4px}.qFirsts>div{display:grid;grid-template-columns:34px 1fr auto;gap:6px;align-items:baseline;padding:3px 6px;border-radius:7px;background:rgba(255,255,255,.035);font-size:12px}
.qFirsts span{color:#ffd166;font-weight:800;text-align:right}.qFirsts span::before{content:'Q'}.qFirsts b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.qFirsts small{color:#8aa3b6;font-size:10.5px}.qFirsts .open{opacity:.45}.qFirsts i{color:#8aa3b6}
.seaPanel .pickRow{display:flex;flex-direction:row;align-items:center;justify-content:flex-start;text-align:left;gap:10px;margin:0 0 10px;font-size:12px;color:#9fb6c8}.seaPanel .pickRow select,.upCard select{flex:1;width:auto;margin:0;font:inherit;font-size:13px;background:#0f2a3e;color:#fff;border:1px solid #3c7aa6;border-radius:8px;padding:5px 8px}
.upCard{display:grid;grid-template-columns:32px 1fr auto auto;gap:10px;align-items:center;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.035)}.upCard .ic{font-size:20px;text-align:center}.upCard .meta{display:flex;flex-direction:column;min-width:0}.upCard .meta small{color:#9fb6c8;font-size:11px}
.upCard select{min-width:150px;flex:none}.pips{letter-spacing:2px;color:#ffd166;font-size:12px}.pips i{font-style:normal;color:rgba(255,255,255,.18)}
.hint2{margin-top:8px;font-size:11px;color:#8aa3b6}.cosPreview{width:100%;height:96px;border-radius:10px;background:#164f7a;margin-bottom:10px;display:block}
.tierRow{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.tierCard{display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 6px;border-radius:10px;border:1px solid;background:rgba(255,255,255,.03)}.tierCard span{font:900 18px Outfit,system-ui,sans-serif}.tierCard small{color:#9fb6c8}
.seaTabs{display:flex;gap:6px;margin:8px 0 2px;flex-wrap:wrap}.seaTabs button{background:#12324a;border-color:#2f6c94}.seaTabs button.on{background:#2671a6;border-color:#8fd3ff}
.packAd{border:1px solid #ffd166;border-radius:12px;padding:10px 12px;margin-top:10px;background:linear-gradient(120deg,rgba(90,47,138,.55),rgba(138,93,18,.45))}
.packAd b{color:#ffe9a8;font-size:15px}.packAd small{color:#f3e6ff}
.upRow{display:grid;grid-template-columns:1fr auto auto;gap:6px;align-items:center;margin:3px 0}
.pips{letter-spacing:2px;color:#ffd166}
#seaPad{position:fixed;left:14px;bottom:110px;z-index:33;display:grid;grid-template-columns:repeat(3,56px);grid-template-rows:repeat(3,56px);gap:4px;touch-action:none}
#seaPad[hidden]{display:none}
#seaPad button{border-radius:14px;border:1px solid #6cc0f5;background:rgba(18,70,110,.85);color:#fff;font:900 20px Outfit,system-ui;touch-action:none;user-select:none;-webkit-user-select:none}
#seaPad button:active,#seaPad button.on{background:rgba(38,113,166,.95)}
@media (max-height:520px){#seaHud{bottom:64px}#seaHud .pill{padding:4px 10px;font-size:11px}#seaPrompt{bottom:150px}#seaPrompt button{padding:6px 10px;font-size:12px}
  #seaPad{grid-template-columns:repeat(3,46px);grid-template-rows:repeat(3,46px);bottom:70px;left:8px}#packBanner{font-size:10px;padding:4px 10px;top:46px;max-width:92vw;overflow:hidden;text-overflow:ellipsis}#combatHud{top:44px;font-size:11px}}
#seaReveal{position:fixed;inset:0;z-index:70;background:#061624;cursor:pointer}
#seaReveal canvas{width:100%;height:100%;display:block}
#seaReveal p{position:absolute;left:0;right:0;bottom:34px;text-align:center;color:#cfe9ff;font:600 14px Outfit,system-ui,sans-serif;margin:0}
.shipRollCard{text-align:center}.shipRollCard canvas{width:240px;height:110px;border-radius:12px;background:#174f7d;display:block;margin:8px auto}
.shipRollCard .rar{font:900 13px Outfit,system-ui,sans-serif;letter-spacing:.2em}
`;

export function createSea(d) {
  // d: { send, toast, getMe, myLook, drawLook, levelOf, getStats, getPoints, isSeaBlockedKey }
  const st = {
    open: false, ships: new Map(), myShip: null, you: null, packs: null, effects: [], aboard: 0, role: null,
    panel: null, panelKind: null, lastPanel: null, revealing: false, meBuf: [], combatMs: 0, combatAt: 0, packState: null,
    chest: null, cursed: null, dockTab: "harbour", picked: null,
  };
  let built = false, hud, combatHud, youHud, bbHud, prompt, panelEl, packBanner, chestBanner, pad, fightHud, murkHud;
  const coarse = (() => { try { return matchMedia("(pointer: coarse)").matches || "ontouchstart" in window; } catch { return false; } })();
  function build() {
    if (built) return; built = true;
    const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s);
    hud = document.createElement("div"); hud.id = "seaHud"; hud.hidden = true; document.body.appendChild(hud);
    combatHud = document.createElement("div"); combatHud.id = "combatHud"; combatHud.hidden = true; document.body.appendChild(combatHud);
    youHud = document.createElement("div"); youHud.id = "youHud"; youHud.hidden = true; document.body.appendChild(youHud);
    bbHud = document.createElement("div"); bbHud.id = "bbHud"; bbHud.hidden = true; document.body.appendChild(bbHud);
    prompt = document.createElement("div"); prompt.id = "seaPrompt"; prompt.hidden = true;
    prompt.innerHTML = `<button type="button"><span></span><kbd>F</kbd></button>`; document.body.appendChild(prompt);
    prompt.querySelector("button").addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); pressF(); });
    packBanner = document.createElement("div"); packBanner.id = "packBanner"; packBanner.hidden = true; document.body.appendChild(packBanner);
    chestBanner = document.createElement("div"); chestBanner.id = "chestBanner"; chestBanner.hidden = true; document.body.appendChild(chestBanner);
    // v50 catch fight: spam Space (or tap the box on a phone) to reel in a Mythical or Exotic fish.
    fightHud = document.createElement("div"); fightHud.id = "fightHud"; fightHud.hidden = true; document.body.appendChild(fightHud);
    murkHud = document.createElement("div"); murkHud.id = "murkHud"; murkHud.hidden = true; document.body.appendChild(murkHud); // the Murk clock
    fightHud.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); reelPress(); });
    // Mobile: a steering pad for captains (drag-to-move still works too). Buttons hold W / A / S / D.
    pad = document.createElement("div"); pad.id = "seaPad"; pad.hidden = true;
    pad.innerHTML = `<span></span><button data-k="KeyW" aria-label="Sail forward">▲</button><span></span><button data-k="KeyA" aria-label="Turn left">◀</button><span></span><button data-k="KeyD" aria-label="Turn right">▶</button><span></span><button data-k="KeyS" aria-label="Brake">▼</button><span></span>`;
    for (const b of pad.querySelectorAll("button")) {
      const on = (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add("on"); d.setVirtualKey?.(b.dataset.k, true); };
      const off = (e) => { e.preventDefault(); b.classList.remove("on"); d.setVirtualKey?.(b.dataset.k, false); };
      b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off); b.addEventListener("pointerleave", off);
    }
    document.body.appendChild(pad);
    panelEl = document.createElement("section"); panelEl.className = "seaPanel"; panelEl.hidden = true; panelEl.setAttribute("role", "dialog");
    panelEl.addEventListener("pointerdown", (e) => e.stopPropagation());
    panelEl.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.code === "Escape") closePanel(); });
    panelEl.addEventListener("keyup", (e) => e.stopPropagation());
    document.body.appendChild(panelEl);
  }

  // ------------------------------------------------------------------ messages
  function handle(m) {
    build();
    switch (m.t) {
      case "seaReveal": st.open = !!m.open; d.setSeaOpen(st.open); if (st.open) { if (d.cinemaBusy?.()) d.afterCinema(() => playReveal({ locked: true })); else playReveal(); } else d.toast("The sea has been hidden again."); return true;
      case "seaPanel": st.lastPanel = m; if (st.panelKind === "dock" || st.panelKind === "ship") renderDockPanel(); return true;
      case "bbAnnounce": {
        if (m.k === "down") { st.bb = null; return true; }
        chestBanner.innerHTML = m.k === "spawn" ? `<b style="color:#ff6b5e">☠ Blackbeard's Ship has been sighted!</b><span>Deep sea, far to the <b>${esc(String(m.dir || "").replace(/[^a-z-]/g, ""))}</b> of the island. Bring friends: it takes 3 attackers, and ships with fewer than 3 players aboard get an NPC gunner that counts as one.</span>`
          : `<b style="color:#ffd166">☠ You've got Blackbeard's bounty</b><span>${esc(m.m || "")}</span>`;
        chestBanner.style.borderColor = "#b3261e"; chestBanner.hidden = false; chestBanner.classList.remove("out");
        clearTimeout(chestBanner._t1); clearTimeout(chestBanner._t2);
        chestBanner._t1 = setTimeout(() => chestBanner.classList.add("out"), 9000); chestBanner._t2 = setTimeout(() => { chestBanner.hidden = true; }, 9700);
        return true;
      }
      case "bbClaim": {
        const names = (m.items || []).map((k) => k === "gold" ? "80 doubloons of Blackbeard's gold" : `${BB_ITEMS[k]?.icon || ""} ${BB_ITEMS[k]?.name || k}. Spend it on ${BB_ITEMS[k]?.upgrade || "a ship upgrade"} in Power Plaza (Ship upgrades tab).`);
        chestBanner.innerHTML = `<b style="color:#ffd166">☠ Bounty claimed!</b><span>${names.map(esc).join("<br>")}</span>`;
        chestBanner.style.borderColor = "#ffd166"; chestBanner.hidden = false; chestBanner.classList.remove("out");
        clearTimeout(chestBanner._t1); clearTimeout(chestBanner._t2);
        chestBanner._t1 = setTimeout(() => chestBanner.classList.add("out"), 9000); chestBanner._t2 = setTimeout(() => { chestBanner.hidden = true; }, 9700);
        return true;
      }
      case "chestAnnounce": {
        const t = CHEST_TIERS[m.tier] || CHEST_TIERS.wooden, dir = String(m.dir || "").replace(/[^a-z-]/g, "");
        chestBanner.innerHTML = `<b style="color:${t.color}">💰 A ${esc(t.name)} has surfaced!</b><span>Somewhere in the very deep sea${dir ? `, far to the <b>${esc(dir)}</b> of the island` : ""}. First ship to haul it back to a dock opens it.</span>`;
        chestBanner.style.borderColor = t.color; chestBanner.hidden = false; chestBanner.classList.remove("out");
        clearTimeout(chestBanner._t1); clearTimeout(chestBanner._t2);
        chestBanner._t1 = setTimeout(() => chestBanner.classList.add("out"), 9000);
        chestBanner._t2 = setTimeout(() => { chestBanner.hidden = true; }, 9700);
        return true;
      }
      case "seaMsg": d.toast(m.m); if (!panelEl.hidden) { const box = panelEl.querySelector(".seaMsg"); if (box) box.textContent = m.m; } return true;
      case "shipRoll": showRoll(m); return true;
      case "fish": onFish(m); return true;
      case "exoticPlunder": { // your crew sank a ship with an Exotic aboard and took it
        const f = EXOTIC_FISH.find((x) => x.id === m.id) || EXOTIC_FISH[0];
        showExoticMoment({ fish: f, title: "PLUNDERED", sub: m.from ? `Taken off ${m.from}. Get it to a dock.` : "Get it to a dock.", color: "#ffb347", accent: EXOTIC_TIER.color });
        return true;
      }
      case "fishBook": { // the hold was unloaded: new species went in the book, and maybe a page finished
        const added = (Array.isArray(m.added) ? m.added : []).filter((i) => FISH[i]);
        if (added.length) {
          const best = [...added].sort((a, b) => FISH[b].tier - FISH[a].tier).slice(0, 3).map((i) => FISH[i].name);
          d.toast(`📖 ${added.length} new fish in your book (${m.caught}/${m.total}): ${best.join(", ")}${added.length > 3 ? ` and ${added.length - 3} more` : ""}.`);
        }
        if (m.paid?.length) {
          const lines = m.paid.map((r) => `${r.page === "book" ? "The whole book" : `${r.page} page`}: +${fmt(r.points)} points, +${fmt(r.xp)} XP${r.doubloons ? `, 🪙 ${r.doubloons}` : ""}`);
          chestBanner.innerHTML = `<b style="color:#8fd0ff">📖 Fish book page complete!</b><span>${lines.map(esc).join("<br>")}</span>`;
          chestBanner.style.borderColor = "#8fd0ff"; chestBanner.hidden = false; chestBanner.classList.remove("out");
          clearTimeout(chestBanner._t1); clearTimeout(chestBanner._t2);
          chestBanner._t1 = setTimeout(() => chestBanner.classList.add("out"), 7000); chestBanner._t2 = setTimeout(() => { chestBanner.hidden = true; }, 7700);
        }
        if (st.panelKind === "dock" && st.dockTab === "fishbook") setTimeout(renderDockPanel, 300); // after the new stats arrive
        return true;
      }
      case "boarded": st.aboard = m.ship; st.role = m.role; st.meBuf = []; d.resetPrediction(m.x, m.y); if (st.panelKind) closePanel(); return true;
      case "disembarked": st.aboard = 0; st.role = null; st.meBuf = []; d.resetPrediction(m.x, m.y); return true;
      case "teleport": d.resetPrediction(m.x, m.y, !!m.soft); return true;
      case "packState": st.packState = m; if (st.panelKind === "packs") renderPacks(); return true;
      case "seaPackRoll": onPackRoll(m); return true;
      case "leaderboard": renderLeaderboard(m); return true;
      case "seaPacks": st.seaPacks = m; if (st.panelKind === "reborn") renderReborn(); return true;
      case "seaPackRoll2": st.seaPackGot = { pack: m.pack, got: m.got, at: performance.now() }; d.sfx?.(SEA_ABILITIES[m.got]?.rarity === "mythical" ? "roar" : "chest"); return true;
      case "seaAbility": st.seaReadyAt = performance.now() + (Number(m.readyMs) || 0); return true;
      case "tokenChoice": showTokenChoice(m.count); return true;
      case "shopRefused": d.onShopRefused?.(m.shop); return true;
      case "chestOpened": showChest(m); return true;
      case "grandTreasure": showGrand(m); return true;
    }
    return false;
  }
  function onFish(m) {
    const say = { cast: "🎣 Line out… wait for the bite, then use your rod again.", bite: "❗ BITE! Use your rod now!", scare: "You reeled in too early and scared it off. Rod resting 5 s.",
      escape: "It got away. Rod resting 5 s.", slow: "Slow the ship down to fish.", harbor: "No fish in the harbour. Sail out a bit.",
      full: `🐟 The hold is full (${m.max || ""} fish). Unload at a dock to fish again.`,
      cooldown: `🎣 Rod resting (${Math.ceil((m.ms || 0) / 1000)} s)` }[m.k];
    if (m.k === "fight") { // a Mythical or Exotic is on the line
      st.fight = { kind: m.kind, meter: Number(m.start) || CATCH_FIGHT.start, ms: Number(m.ms) || CATCH_FIGHT.ms, at: performance.now(), pull: 0, local: 0, began: performance.now() };
      d.sfx?.("riser");
      return;
    }
    if (m.k === "snap" || (m.k === "escape" && m.fight)) {
      st.fight = null;
      d.toast(m.k === "snap" ? "💥 The line snapped. It got away. Rod resting 5 s." : "It pulled free and got away. Rod resting 5 s.");
      return;
    }
    if (m.k === "exotic") {
      st.fight = null;
      const f = EXOTIC_FISH.find((x) => x.id === m.id) || EXOTIC_FISH[0];
      showExoticMoment({ fish: f, title: "EXOTIC CATCH", sub: `+${fmt(m.pts)} points · +${fmt(m.xp)} XP in the hold` });
      d.toast(`${f.emoji} EXOTIC ${f.name}! +${fmt(m.pts)} pts · +${fmt(m.xp)} XP into the hold. Everyone at sea knows you've got it, so get it to a dock.`);
      return;
    }
    if (m.k === "catch" && m.fish < 0) return; // v53: a heavenly catch (the Heaven page tells you about it)
    if (m.k === "catch") {
      if (st.fight) { st.fight = null; d.sfx?.("coin"); }
      const fish = FISH[m.fish] || FISH[0], tier = FISH_TIERS[fish.tier];
      const fresh = m.newSpecies ? " 📖 Not in your fish book yet: unload at a dock to add it." : "";
      const risk = fish.tier >= 4 ? " Other ships can see you on the chart now, and sinking you gets them your catch." : "";
      d.toast(`${fish.emoji} ${tier.name.toUpperCase()} ${fish.name}! +${fmt(m.pts)} pts · +${fmt(m.xp)} XP into the hold (unload at a dock).${fresh}${risk}`);
    } else if (say) d.toast(say);
  }

  // ------------------------------------------------------------------ snapshots
  function onSnapshot(m, me) {
    // v51 waves (the same for everyone): [id, x, y, dirX, dirY, len, thick, speed, kind, travelLeft]
    st.bigWaves = Array.isArray(m.waves) ? m.waves.map((w) => ({ id: w[0], x: w[1], y: w[2], dx: w[3], dy: w[4], len: w[5], thick: w[6], speed: w[7], kind: w[8], left: w[9], at: performance.now() })) : [];
    const wasOpen = st.open;
    st.open = !!m.sea; if (st.open !== wasOpen) d.setSeaOpen(st.open);
    st.combatMs = Math.max(0, Number(m.me?.[12]) || 0); st.combatAt = performance.now();
    st.murk = Array.isArray(m.murk) ? { ms: m.murk[0], land: m.murk[1], limit: m.murk[2], reset: m.murk[3], at: performance.now() } : null;
    if (Array.isArray(m.fight)) {
      const [meter, ms, exo, pull] = m.fight;
      st.fight = { ...(st.fight || {}), kind: exo ? "exotic" : "mythical", meter: Number(meter) || 0, ms: Number(ms) || 0, at: performance.now(), pull: Number(pull) || 0, local: 0 };
    } else if (st.fight && performance.now() - st.fight.at > 1500) st.fight = null;
    const ship = Number(m.me?.[13]) || 0;
    if (ship !== st.aboard) { st.aboard = ship; st.meBuf = []; if (!ship) st.role = null; }
    if (st.aboard) { st.meBuf.push({ t: m.st, x: m.me[0], y: m.me[1] }); if (st.meBuf.length > 8) st.meBuf.shift(); }
    st.myShip = Array.isArray(m.myShip) ? { id: m.myShip[0], role: SHIP_ROLES[m.myShip[1]] || "passenger", pts: m.myShip[2], xp: m.myShip[3], fish: m.myShip[4], line: m.myShip[5],
      rodMs: m.myShip[6] || 0, cannonMs: m.myShip[7] || 0, best: m.myShip[8] ?? -1, at: performance.now() } : null;
    if (st.myShip) st.role = st.myShip.role;
    const seen = new Set();
    for (const row of m.ships || []) {
      const [id, ti, x, y, a, hp, maxHp, speed, npc, effort, chest] = row;
      seen.add(id);
      let s = st.ships.get(id);
      if (!s) { s = { id, buf: [], meta: null }; st.ships.set(id, s); }
      s.type = SHIP_TYPE_LIST[ti] || "fisher"; s.hp = hp; s.maxHp = maxHp; s.speed = speed; s.npc = npc; s.effort = effort || 0; s.chest = !!chest;
      const lastB = s.buf[s.buf.length - 1];
      if (lastB && Math.hypot(lastB.x - x, lastB.y - y) > 400) s.buf.length = 0;
      s.buf.push({ t: m.st, x, y, a }); if (s.buf.length > 8) s.buf.shift();
    }
    if (m.shipMeta) for (const [id, meta] of Object.entries(m.shipMeta)) { const s = st.ships.get(Number(id)); if (s) s.meta = { name: meta[0], npc: !!meta[1], crew: meta[2] || [], open: !!meta[3], fish: meta[4] || 0, cos: { sail: meta[5] || null, flag: meta[6] || null, wake: meta[7] || null }, cursed: !!meta[8], shipName: typeof meta[9] === "string" ? meta[9] : null, bounty: Array.isArray(meta[10]) ? meta[10] : null, fishTier: Number.isInteger(meta[11]) ? meta[11] : null };
      if (s.meta && typeof meta[12] === "string") s.meta.cos.art = meta[12]; }
    for (const id of [...st.ships.keys()]) if (!seen.has(id)) st.ships.delete(id);
    st.you = Array.isArray(m.you) ? { id: m.you[0], hp: m.you[1], maxHp: m.you[2], phase: m.you[3], firewall: !!m.you[4], engaged: m.you[5], need: m.you[6] } : null;
    if (Array.isArray(m.packs)) st.packs = { at: performance.now(), points: m.packs.slice(0, 3), levels: m.packs.slice(3, 6) };
    if (Array.isArray(m.chestMap)) st.chestMap = { at: performance.now(), x: m.chestMap[0], y: m.chestMap[1], tier: CHEST_TIER_IDS[m.chestMap[2]] || "wooden" };
    else if (st.chestMap && performance.now() - st.chestMap.at > 2500) st.chestMap = null;
    if (Array.isArray(m.bbKegs)) st.kegs = { at: performance.now(), list: m.bbKegs };
    else if (st.kegs && performance.now() - st.kegs.at > 2500) st.kegs = null;
    st.chest = Array.isArray(m.chest) ? { x: m.chest[0], y: m.chest[1], tier: CHEST_TIER_IDS[m.chest[2]] || "wooden" } : null;
    if (Array.isArray(m.bb)) {
      const b = m.bb[0];
      st.bb = { at: performance.now(), ship: Array.isArray(b) ? { x: b[0], y: b[1], hp: b[2], maxHp: b[3], attackers: b[4], repairing: !!b[5], id: b[6], phase: b[7] || 1, enraged: !!b[8] } : null, carriers: (m.bb[1] || []).map((c) => ({ x: c[0], y: c[1], id: c[2] })) };
    } else if (st.bb && performance.now() - st.bb.at > 2500) st.bb = null;
    if (Array.isArray(m.fb)) st.fb = { at: performance.now(), list: m.fb.map((c) => ({ x: c[0], y: c[1], id: c[2], tier: c[3] })) };
    else if (st.fb && performance.now() - st.fb.at > 2500) st.fb = null;
    if (Array.isArray(m.cursed)) st.cursed = { x: m.cursed[0], y: m.cursed[1], name: m.cursed[2], at: performance.now() };
    else if (st.cursed && performance.now() - st.cursed.at > 2500) st.cursed = null;
    void me;
  }
  function sampleShip(s, rt) {
    const b = s.buf; if (!b.length) return null;
    if (rt <= b[0].t) return [b[0].x, b[0].y, b[0].a];
    for (let i = 1; i < b.length; i++) if (rt <= b[i].t) {
      const p0 = b[i - 1], p1 = b[i], k = (rt - p0.t) / Math.max(1, p1.t - p0.t);
      return [p0.x + (p1.x - p0.x) * k, p0.y + (p1.y - p0.y) * k, lerpAngle(p0.a, p1.a, k)];
    }
    const L = b[b.length - 1]; return [L.x, L.y, L.a];
  }
  function aboardRenderPos(rt) { if (!st.aboard || !st.meBuf.length) return null; return samplePosition(st.meBuf.map((p) => ({ ...p, fx: 0, fy: 1 })), rt); }
  function crewRole(pid) {
    for (const s of st.ships.values()) for (const [id, r] of s.meta?.crew || []) if (id === pid) return SHIP_ROLES[r];
    return null;
  }

  // ------------------------------------------------------------------ events
  function onEvent(ev, stime) {
    const k = ev[0];
    if (k === 60) st.effects.push({ k, t0: stime, x: ev[2], y: ev[3], vx: ev[4], vy: ev[5], life: ev[6] });
    else if (k === 61) st.effects.push({ k, t0: stime, id: ev[1], x: ev[2], y: ev[3], dmg: ev[4] });
    else if (k === 62) st.effects.push({ k, t0: stime, x: ev[2], y: ev[3], land: !!ev[1] });
    else if (k === 63) st.effects.push({ k, t0: stime, x: ev[2], y: ev[3], type: SHIP_TYPE_LIST[ev[4]] || "fisher", a: ev[5] });
    else if (k === 64) st.effects.push({ k, t0: stime, x: ev[3], y: ev[4] });
    else if (k === 65) st.effects.push({ k, t0: stime, x: ev[2], y: ev[3], fish: ev[4] < 0 ? EXO_FISH[-1 - ev[4]] || EXO_FISH[0] : FISH[ev[4]] || FISH[0] });
    else if (k === 66) { st.effects.push({ k, t0: stime, x: ev[2], y: ev[3] }); d.sfx?.("boom"); } // the Maw bites a ship
    else if (k === 67) st.effects.push({ k, t0: stime, x: ev[2], y: ev[3], r: ev[4], ms: ev[5] }); // Blackbeard's mortar: where it'll land
    else if (k === 68) { st.effects.push({ k, t0: stime, x: ev[1], y: ev[2], r: ev[3] }); d.sfx?.("splash"); } // ...and the splash
    else if (k === 69) { st.effects.push({ k, t0: stime, x: ev[1], y: ev[2] }); d.sfx?.("boom"); } // a powder keg goes off
    else if (k === 70) st.effects.push({ k, t0: stime, id: ev[1], type: ev[2], delay: ev[3], p: ev.slice(4) });
    else if (k === 71) { st.effects.push({ k, t0: stime, id: ev[1], type: ev[2], p: ev.slice(3) }); for (const f of st.effects) if (f.k === 70 && f.type === ev[2] && f.id === ev[1]) f.done = true; }
    else if (k === 72) st.effects.push({ k, t0: stime, x: ev[3], y: ev[4] });
    else if (k === 73) st.effects.push({ k, t0: stime, x: ev[2], y: ev[3] });
    else if (k === 80) { st.effects.push({ k, t0: stime, x: ev[2], y: ev[3] }); if (ev[1] === st.aboard) { d.sfx?.("boom"); d.shake?.(400); } } // a wave hit a ship
    else if (k === 83) { st.effects.push({ k, t0: stime, x: ev[3], y: ev[4], id: SEA_ABILITY_IDS[ev[2]] }); d.sfx?.("shield"); } // a captain used a sea ability
    else return false;
    return true;
  }

  // ------------------------------------------------------------------ ground art
  const WATER = ["#2d8bc7", "#2f8fcb", "#2a86c2", "#3192cd"];
  const DEEP = ["#1b5f98", "#17528a", "#11446f", "#0d375c"];
  const SAND = ["#ecd69f", "#e6cf95", "#f0dca8", "#e3ca8e"];
  function isWaterAt(tiles, tx, ty) { if (tx < 0 || ty < 0 || tx >= MAP_W) return true; const t = tiles[ty * MAP_W + tx]; return t === T.WATER || t === T.DEEP || t === T.MURKY || t === T.MURKY_DEEP; }
  // The Murk: black water with a faint green cast, a shade darker out in the deep murk.
  const MURK_C = ["#0b1614", "#0a1412", "#0c1816", "#091311"], MURK_DEEP_C = ["#05090a", "#04080a", "#060b0c", "#03070a"];
  const murkAround = (tiles, tx, ty) => [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => { const t = tiles[(ty + dy) * MAP_W + tx + dx]; return t === T.MURKY || t === T.MURKY_DEEP; });
  function drawGroundTile(g, tiles, tx, ty, t, v) {
    const x = tx * TILE, y = ty * TILE, s = TILE + 1;
    if (t === T.MURKY || t === T.MURKY_DEEP) {
      g.fillStyle = (t === T.MURKY ? MURK_C : MURK_DEEP_C)[v & 3]; g.fillRect(x, y, s, s);
      const h = hash(tx, ty);
      if (h < 0.12) { g.strokeStyle = t === T.MURKY ? "rgba(90,140,120,.16)" : "rgba(70,110,120,.12)"; g.lineWidth = 1.5; g.beginPath(); g.arc(x + 8 + h * 120, y + 12 + h * 60, 5 + h * 20, 0.2, 2.4); g.stroke(); }
      if (h > 0.97 && t === T.MURKY_DEEP) { g.fillStyle = "rgba(150,255,230,.18)"; g.beginPath(); g.arc(x + 16, y + 16, 1.6, 0, 7); g.fill(); } // something glowing down there
      return true;
    }
    if (t === T.WATER || t === T.DEEP) {
      g.fillStyle = t === T.WATER ? WATER[v & 3] : DEEP[v & 3]; g.fillRect(x, y, s, s);
      if (t === T.WATER) { // soft foam where the water meets the beach
        const n = tiles[(ty - 1) * MAP_W + tx], so = tiles[(ty + 1) * MAP_W + tx], w = tiles[ty * MAP_W + tx - 1], e = tiles[ty * MAP_W + tx + 1];
        g.fillStyle = "rgba(235,248,255,.32)";
        if (n === T.SAND) g.fillRect(x, y, TILE, 4); if (so === T.SAND) g.fillRect(x, y + TILE - 4, TILE, 4);
        if (w === T.SAND) g.fillRect(x, y, 4, TILE); if (e === T.SAND) g.fillRect(x + TILE - 4, y, 4, TILE);
      }
      return true;
    }
    if (t === T.SAND || t === T.PALM || t === T.STALL) {
      g.fillStyle = SAND[v & 3]; g.fillRect(x, y, s, s);
      if ((tx * 5 + ty * 3) % 7 === 0) { g.fillStyle = "rgba(160,120,60,.18)"; g.fillRect(x + 8, y + 12, 3, 2); g.fillRect(x + 20, y + 22, 2, 2); }
      return true;
    }
    if (t === T.PIER) {
      g.fillStyle = murkAround(tiles, tx, ty) ? MURK_C[0] : isWaterAt(tiles, tx, ty) ? WATER[0] : SAND[0]; g.fillRect(x, y, s, s);
      const vertical = tiles[(ty - 1) * MAP_W + tx] === T.PIER || tiles[(ty + 1) * MAP_W + tx] === T.PIER;
      g.fillStyle = "#9b6b3f"; g.fillRect(x, y, s, s);
      g.fillStyle = "#7d5330";
      for (let i = 0; i < 4; i++) { if (vertical) g.fillRect(x, y + i * 8 + 7, TILE, 1.5); else g.fillRect(x + i * 8 + 7, y, 1.5, TILE); }
      g.fillStyle = "#5a3a1f"; g.fillRect(x + 2, y + 2, 4, 4); g.fillRect(x + TILE - 6, y + TILE - 6, 4, 4);
      return true;
    }
    if (t === T.NULL_FLOOR) {
      g.fillStyle = (tx + ty) % 2 ? "#0b1512" : "#0d1915"; g.fillRect(x, y, s, s);
      g.strokeStyle = "rgba(57,217,138,.16)"; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
      if (hash(tx, ty) < 0.08) { g.fillStyle = "rgba(57,217,138,.28)"; g.font = "bold 10px ui-monospace,monospace"; g.fillText(hash(ty, tx) < 0.5 ? "0" : "1", x + 12, y + 20); }
      return true;
    }
    return false;
  }
  // Slow, gentle wave strokes over visible water (no flashing — everything moves at under 1 Hz).
  function drawWaves(ctx, tiles, now, x0, y0, x1, y1) {
    ctx.save(); ctx.lineWidth = 2; ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(220,242,255,.28)"; ctx.beginPath();
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const t = tiles[ty * MAP_W + tx]; if (t !== T.WATER && t !== T.DEEP) continue;
      const h = hash(tx, ty); if (h > 0.22) continue;
      const ph = now / 1400 + h * 40, x = tx * TILE + 6 + Math.sin(ph) * 5, y = ty * TILE + 10 + h * 14;
      ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 6, y - 3 - Math.sin(ph * 1.3) * 1.5, x + 12, y);
    }
    ctx.stroke(); ctx.restore();
  }
  function drawPalm(ctx, x, y, v, now) {
    const sway = Math.sin(now / 1300 + x * 0.01) * 2.5;
    ctx.save(); ctx.translate(x + TILE / 2, y + TILE / 2);
    ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse(4, 8, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, 8); ctx.quadraticCurveTo(-3, -4, sway, -16); ctx.stroke();
    const greens = ["#2e9d4a", "#3fb35a", "#248a3f"];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + v, cx = sway, cy = -16;
      ctx.fillStyle = greens[(i + v) % 3]; ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * 9, cy + Math.sin(a) * 6, 12, 4, a, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "#6b4423"; ctx.beginPath(); ctx.arc(sway - 2, -15, 2.5, 0, Math.PI * 2); ctx.arc(sway + 2, -14, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function drawStall(ctx, isle, now) {
    if (!isle.stall) return;
    const [x0, y0, x1, y1] = isle.stall, x = x0 * TILE, y = y0 * TILE, w = (x1 - x0 + 1) * TILE, h = (y1 - y0 + 1) * TILE;
    if (isleLocked(isle)) return;
    const packs = isle.id === "packs", reborn = isle.id === "reborn";
    const a = packs ? "#7b3fb0" : reborn ? "#b3261e" : "#1f5fa8", b = packs ? "#ffd166" : reborn ? "#ffb347" : "#e6eef8";
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.fillRect(x + 4, y + h - 4, w, 8);
    ctx.fillStyle = "#6b4423"; ctx.fillRect(x + 4, y + 10, 5, h - 6); ctx.fillRect(x + w - 9, y + 10, 5, h - 6);
    ctx.fillStyle = "#8b5a33"; ctx.fillRect(x + 2, y + h - 18, w - 4, 14);
    for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? a : b; ctx.fillRect(x - 4 + i * (w + 8) / 6, y - 4, (w + 8) / 6 + 0.5, 18); }
    ctx.fillStyle = a; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(x - 4 + (i + 0.5) * (w + 8) / 6, y + 14, (w + 8) / 12, 0, Math.PI); ctx.fill(); }
    ctx.font = "900 13px Outfit,system-ui,sans-serif"; ctx.textAlign = "center";
    const bob = Math.sin(now / 700) * 2;
    ctx.fillStyle = "rgba(6,14,22,.82)"; ctx.fillRect(x + w / 2 - 70, y - 34 + bob, 140, 20);
    ctx.fillStyle = b; ctx.fillText(packs ? "🎡 FORTUNE WHEELS" : reborn ? "🌊 SEA ABILITIES" : "🏆 LEADERBOARDS", x + w / 2, y - 19 + bob);
    ctx.fillStyle = packs ? "#ffe9a8" : "#ffffff"; ctx.font = "26px system-ui"; ctx.fillText(packs ? "🎟" : reborn ? "🔥" : "📜", x + w / 2, y + h - 22);
    ctx.restore();
  }
  function drawDecor(ctx, now, left, top, vw, vh) {
    if (!st.open) return;
    const inView = (x, y, m = 200) => x > left - m && x < left + vw + m && y > top - m && y < top + vh + m;
    for (const dk of ALL_DOCKS) if (inView(dk.standX, dk.standY)) {
      ctx.save(); ctx.translate(dk.standX, dk.standY);
      ctx.fillStyle = "#5a3a1f"; ctx.fillRect(-3, -30, 6, 26);
      ctx.font = "900 12px Outfit,system-ui,sans-serif"; const signW = Math.max(92, ctx.measureText(`⚓ ${dk.name.toUpperCase()}`).width + 16);
      ctx.fillStyle = "rgba(6,20,32,.86)"; ctx.fillRect(-signW / 2, -50, signW, 22);
      ctx.fillStyle = "#9fe0ff"; ctx.font = "900 12px Outfit,system-ui,sans-serif"; ctx.textAlign = "center"; ctx.fillText(`⚓ ${dk.name.toUpperCase()}`, 0, -35);
      ctx.restore();
    }
    for (const isle of SEA_ISLANDS) {
      const cx = isle.cx * TILE, cy = isle.cy * TILE;
      if (!inView(cx, cy, 900)) continue;
      const locked = isleLocked(isle);
      if (locked) { // blacked out: you can see it's there (and bump into it) but not what's on it
        ctx.save(); ctx.fillStyle = "#05070b";
        ctx.beginPath(); ctx.arc(isle.cx * TILE, isle.cy * TILE, (isle.r + 1.6) * TILE, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(255,120,60,.35)"; ctx.lineWidth = 3; ctx.setLineDash([10, 8]); ctx.stroke(); ctx.setLineDash([]);
        ctx.restore();
      }
      const label = locked ? `🔒 ${isle.name} · rebirth ${isle.rebirth}` : isle.name;
      ctx.save(); ctx.textAlign = "center"; ctx.font = "900 18px Outfit,system-ui,sans-serif";
      ctx.fillStyle = "rgba(4,14,24,.75)"; const w = ctx.measureText(label).width + 24;
      const ly = (isle.cy - isle.r - 2.5) * TILE;
      ctx.fillRect(cx - w / 2, ly - 22, w, 30);
      ctx.fillStyle = locked ? "#9aa3ad" : isle.id === "null" ? "#7dffb8" : isle.id === "packs" ? "#ffd166" : isle.id === "reborn" ? "#ffb347" : "#bfe3ff"; ctx.fillText(label, cx, ly);
      ctx.restore();
      drawStall(ctx, isle, now);
    }
    // Fortune Isle: a slow golden beacon you can see from a long way off, plus a big floating sign.
    const fortune = SEA_ISLANDS[0];
    if (inView(fortune.cx * TILE, fortune.cy * TILE, 1600)) {
      const fx = fortune.cx * TILE, fy = fortune.cy * TILE;
      ctx.save();
      for (let i = 0; i < 6; i++) { const a = now / 3000 + i * Math.PI / 3; ctx.fillStyle = "rgba(255,209,102,.07)"; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.arc(fx, fy, 520, a, a + 0.18); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = "rgba(255,209,102,.14)"; ctx.beginPath(); ctx.arc(fx, fy, 70 + Math.sin(now / 800) * 6, 0, Math.PI * 2); ctx.fill();
      const by = (fortune.cy - fortune.r - 6.5) * TILE + Math.sin(now / 900) * 4;
      ctx.textAlign = "center"; ctx.fillStyle = "rgba(40,16,64,.92)"; ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(fx - 150, by - 46, 300, 56, 12); ctx.fill(); ctx.stroke();
      ctx.font = "900 20px Outfit,system-ui,sans-serif"; ctx.fillStyle = "#ffe9a8"; ctx.fillText("🎡 FORTUNE WHEELS", fx, by - 20);
      ctx.font = "700 12px Outfit,system-ui,sans-serif"; ctx.fillStyle = "#f3e6ff"; ctx.fillText("Up to 1,000 pts a slot or ×10 your XP · spins every 15 s / 30 s", fx, by - 2);
      // the two wheels themselves, either side of the sign, spinning with every round (the same spin as the stall)
      wheels.drawWheel(ctx, "points", fx - 210, by - 18, 46, performance.now(), false);
      wheels.drawWheel(ctx, "levels", fx + 210, by - 18, 46, performance.now(), false);
      // bunting from the stall to the pier
      ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(fortune.stallX - 60, fortune.stallY - 50); ctx.quadraticCurveTo(fortune.stallX + 60, fortune.stallY - 20, fortune.standX, fortune.standY - 30); ctx.stroke();
      for (let i = 0; i < 9; i++) { const u = i / 8, bx = (1 - u) * (1 - u) * (fortune.stallX - 60) + 2 * (1 - u) * u * (fortune.stallX + 60) + u * u * fortune.standX, byy = (1 - u) * (1 - u) * (fortune.stallY - 50) + 2 * (1 - u) * u * (fortune.stallY - 20) + u * u * (fortune.standY - 30);
        ctx.fillStyle = ["#ffd166", "#b25cff", "#5fb4ff", "#ff6b6b"][i % 4]; ctx.beginPath(); ctx.moveTo(bx - 5, byy); ctx.lineTo(bx + 5, byy); ctx.lineTo(bx, byy + 9); ctx.fill(); }
      ctx.restore();
    }
    // A treasure chest bobbing on the water (only sent when you're within ~1200 px of it).
    if (st.chest && inView(st.chest.x, st.chest.y)) {
      const c = st.chest, def = CHEST_TIERS[c.tier], bob = Math.sin(now / 600) * 3;
      ctx.save(); ctx.translate(c.x, c.y + bob);
      ctx.fillStyle = c.tier === "cursed" ? "rgba(178,92,255,.25)" : "rgba(255,209,102,.22)"; ctx.beginPath(); ctx.arc(0, 0, 30 + Math.sin(now / 700) * 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#5a3a1f"; ctx.fillRect(-14, -8, 28, 18); ctx.fillStyle = def.color; ctx.fillRect(-14, -12, 28, 8); ctx.fillStyle = "#2a1a0e"; ctx.fillRect(-2, -6, 4, 6);
      ctx.strokeStyle = "#2a1a0e"; ctx.lineWidth = 2; ctx.strokeRect(-14, -12, 28, 22);
      ctx.font = "800 11px Outfit,system-ui,sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = def.color; ctx.fillText(def.name.toUpperCase(), 0, -20);
      ctx.restore();
    }
    // Your Grand Treasure dig spot (from 4 map fragments)
    const dig = d.getStats?.()?.power?.digSpot;
    if (dig && inView(dig.x, dig.y)) {
      ctx.save(); ctx.strokeStyle = "#c0262d"; ctx.lineWidth = 5; ctx.lineCap = "round"; const s2 = 12 + Math.sin(now / 500) * 2;
      ctx.beginPath(); ctx.moveTo(dig.x - s2, dig.y - s2); ctx.lineTo(dig.x + s2, dig.y + s2); ctx.moveTo(dig.x + s2, dig.y - s2); ctx.lineTo(dig.x - s2, dig.y + s2); ctx.stroke();
      ctx.font = "800 11px Outfit,system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#ffe9a8"; ctx.fillText("DIG HERE", dig.x, dig.y - 20); ctx.restore();
    }
    if (inView(NULL_ARENA.x, NULL_ARENA.y, 900)) { // slow-turning ring around the Null arena
      ctx.save(); ctx.strokeStyle = "rgba(57,217,138,.35)"; ctx.lineWidth = 3; ctx.setLineDash([14, 10]); ctx.lineDashOffset = -now / 60;
      ctx.beginPath(); ctx.arc(NULL_ARENA.x, NULL_ARENA.y, NULL_ARENA.radius, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  }

  // ------------------------------------------------------------------ ships
  // ---- v50 ship art: speedboats (rare) and cruise ships / yachts (legendary). Top-down, bow pointing +x.
  function speedHull(ctx, len, beam) {
    ctx.beginPath(); ctx.moveTo(len / 2, 0);
    ctx.quadraticCurveTo(len * 0.2, beam * 0.52, -len * 0.18, beam * 0.5);
    ctx.lineTo(-len / 2, beam * 0.43); ctx.lineTo(-len / 2, -beam * 0.43); ctx.lineTo(-len * 0.18, -beam * 0.5);
    ctx.quadraticCurveTo(len * 0.2, -beam * 0.52, len / 2, 0); ctx.closePath();
  }
  function yachtHull(ctx, len, beam) {
    ctx.beginPath(); ctx.moveTo(len / 2, 0);
    ctx.quadraticCurveTo(len * 0.38, beam * 0.5, len * 0.12, beam * 0.5); ctx.lineTo(-len * 0.45, beam * 0.48);
    ctx.quadraticCurveTo(-len * 0.5, beam * 0.46, -len * 0.5, beam * 0.3); ctx.lineTo(-len * 0.5, -beam * 0.3);
    ctx.quadraticCurveTo(-len * 0.5, -beam * 0.46, -len * 0.45, -beam * 0.48); ctx.lineTo(len * 0.12, -beam * 0.5);
    ctx.quadraticCurveTo(len * 0.38, -beam * 0.5, len / 2, 0); ctx.closePath();
  }
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function drawSpeedboat(ctx, type, len, beam, hullCol, accentA, accentB, speed, now, npc, scale) {
    // stern churn + bow spray when moving
    if (speed > 20) {
      const k = Math.min(1, speed / 170);
      ctx.save(); ctx.fillStyle = "rgba(240,250,255,.55)";
      for (let i = 0; i < 5; i++) { const u = (now / 260 + i / 5) % 1; ctx.globalAlpha = (1 - u) * 0.6 * k; ctx.beginPath(); ctx.arc(-len / 2 - 8 - u * 26, Math.sin(i * 1.7 + now / 300) * beam * 0.22, 3 + u * 5, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 0.55 * k; ctx.strokeStyle = "#f4fbff"; ctx.lineWidth = 2;
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(len * 0.36, sd * beam * 0.18); ctx.lineTo(len * 0.18, sd * beam * (0.62 + k * 0.25)); ctx.stroke(); }
      ctx.restore();
    }
    ctx.fillStyle = "rgba(0,20,40,.28)"; ctx.save(); ctx.translate(3, 5); speedHull(ctx, len, beam); ctx.fill(); ctx.restore();
    ctx.fillStyle = hullCol; speedHull(ctx, len, beam); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.stroke();
    // racing stripes along both sides (a fitted "sail" cosmetic recolours them)
    ctx.save(); speedHull(ctx, len, beam); ctx.clip();
    ctx.fillStyle = accentA; ctx.fillRect(-len / 2, beam * 0.3, len, beam * 0.1); ctx.fillRect(-len / 2, -beam * 0.4, len, beam * 0.1);
    ctx.fillStyle = accentB; ctx.fillRect(-len / 2, beam * 0.22, len * 0.8, beam * 0.04); ctx.fillRect(-len / 2, -beam * 0.26, len * 0.8, beam * 0.04);
    ctx.restore();
    // foredeck + gloss highlight
    ctx.fillStyle = "rgba(255,255,255,.16)"; ctx.beginPath(); ctx.moveTo(len * 0.46, 0); ctx.quadraticCurveTo(len * 0.22, beam * 0.3, len * 0.1, beam * 0.26); ctx.lineTo(len * 0.1, -beam * 0.26); ctx.quadraticCurveTo(len * 0.22, -beam * 0.3, len * 0.46, 0); ctx.fill();
    // cockpit with seats
    ctx.fillStyle = "#e9e1d0"; rrect(ctx, -len * 0.3, -beam * 0.3, len * 0.4, beam * 0.6, 5 * scale); ctx.fill();
    ctx.fillStyle = type === "pirate" || npc === 3 ? "#7a1e1e" : type === "defence" ? "#3a4452" : "#2d5d8f";
    for (const sd of [-1, 1]) { rrect(ctx, -len * 0.08, sd > 0 ? beam * 0.04 : -beam * 0.22, len * 0.12, beam * 0.18, 3); ctx.fill(); }
    rrect(ctx, -len * 0.28, -beam * 0.24, len * 0.1, beam * 0.48, 3); ctx.fill(); // rear bench
    // windscreen: a tinted curved glass in front of the cockpit
    ctx.strokeStyle = "rgba(150,215,245,.95)"; ctx.lineWidth = 3.2 * scale; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(len * 0.08, -beam * 0.3); ctx.quadraticCurveTo(len * 0.2, 0, len * 0.08, beam * 0.3); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(len * 0.1, -beam * 0.18); ctx.quadraticCurveTo(len * 0.17, 0, len * 0.1, beam * 0.06); ctx.stroke(); ctx.lineCap = "butt";
    // outboard engines on the transom
    const engines = beam > 30 ? [-0.2, 0.2] : [0];
    for (const e of engines) {
      ctx.fillStyle = "#1b1d22"; rrect(ctx, -len / 2 - 9 * scale, beam * e - 5 * scale, 12 * scale, 10 * scale, 3 * scale); ctx.fill();
      ctx.fillStyle = accentA; ctx.fillRect(-len / 2 - 7 * scale, beam * e - 1 * scale, 8 * scale, 2 * scale);
    }
    if (type === "defence") { ctx.fillStyle = "#d1d5db"; ctx.beginPath(); ctx.arc(-len * 0.12, 0, beam * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = "#5b6270"; ctx.lineWidth = 1; ctx.stroke(); } // radar dome
    if (type === "pirate" || npc === 3) { ctx.fillStyle = "#f3f3f3"; ctx.font = `${Math.round(11 * scale)}px system-ui`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("☠", len * 0.27, 0); ctx.textBaseline = "alphabetic"; }
  }
  function drawYacht(ctx, type, len, beam, hullCol, accentA, accentB, now, npc, scale) {
    const white = "#fbfbf7", glass = "#1d3550";
    ctx.fillStyle = "rgba(0,20,40,.28)"; ctx.save(); ctx.translate(3, 6); yachtHull(ctx, len, beam); ctx.fill(); ctx.restore();
    ctx.fillStyle = hullCol; yachtHull(ctx, len, beam); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.stroke();
    // white main deck (teak foredeck on the luxury yacht) with a coloured trim line
    ctx.fillStyle = type === "luxury" || type === "royal" ? "#d8b46a" : "#e9edf2"; yachtHull(ctx, len * 0.9, beam * 0.8); ctx.fill();
    ctx.strokeStyle = accentA; ctx.lineWidth = 2; yachtHull(ctx, len * 0.95, beam * 0.88); ctx.stroke();
    // stepped superstructure: three tiers, getting smaller towards the top
    const tier = (x0, x1, w, col) => { ctx.fillStyle = "rgba(0,0,0,.18)"; rrect(ctx, x0 + 2, -w / 2 + 2, x1 - x0, w, 6 * scale); ctx.fill(); ctx.fillStyle = col; rrect(ctx, x0, -w / 2, x1 - x0, w, 6 * scale); ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = 1; ctx.stroke(); };
    tier(-len * 0.36, len * 0.24, beam * 0.64, white);
    // window rows down both sides of the first tier
    ctx.fillStyle = glass;
    for (let x = -len * 0.32; x < len * 0.2; x += 6.5 * scale) for (const sd of [-1, 1]) ctx.fillRect(x, sd * beam * 0.27 - 1.5 * scale, 4 * scale, 3 * scale);
    tier(-len * 0.28, len * 0.12, beam * 0.44, white);
    // awning stripe on the second tier (a fitted "sail" cosmetic recolours it)
    ctx.fillStyle = accentA; ctx.fillRect(-len * 0.26, -beam * 0.04, len * 0.36, beam * 0.08);
    if (accentB !== accentA) { ctx.fillStyle = accentB; ctx.fillRect(-len * 0.26, -beam * 0.015, len * 0.36, beam * 0.03); }
    // bridge with wraparound dark glass at the front
    tier(-len * 0.04, len * 0.14, beam * 0.3, white);
    ctx.fillStyle = glass; ctx.beginPath(); ctx.moveTo(len * 0.14, -beam * 0.15); ctx.quadraticCurveTo(len * 0.19, 0, len * 0.14, beam * 0.15); ctx.lineTo(len * 0.1, beam * 0.12); ctx.lineTo(len * 0.1, -beam * 0.12); ctx.closePath(); ctx.fill();
    if (type === "royal") { // a grand cruise liner: a fourth deck, twin crowned funnels, a gold-rimmed pool, gold lifeboats
      tier(-len * 0.2, len * 0.06, beam * 0.24, "#fffdf3");
      ctx.fillStyle = glass; for (let x = -len * 0.25; x < len * 0.08; x += 6 * scale) for (const sd of [-1, 1]) ctx.fillRect(x, sd * beam * 0.18 - 1.2 * scale, 3.5 * scale, 2.4 * scale);
      for (const fx of [-len * 0.24, -len * 0.08]) {
        ctx.fillStyle = "#c99a2e"; ctx.beginPath(); ctx.ellipse(fx, 0, len * 0.045, beam * 0.11, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#3b1a5a"; ctx.beginPath(); ctx.ellipse(fx, 0, len * 0.03, beam * 0.07, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffe08a"; ctx.font = `${Math.round(8 * scale)}px system-ui`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("♛", fx, 0); ctx.textBaseline = "alphabetic";
      }
      ctx.fillStyle = "rgba(220,225,235,.3)";
      for (let i = 0; i < 3; i++) { const u = (now / 2600 + i / 3) % 1; ctx.globalAlpha = (1 - u) * 0.55; ctx.beginPath(); ctx.arc(-len * 0.24 - u * len * 0.38, u * 5, 4 + u * 7, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#c99a2e"; rrect(ctx, -len * 0.475, -beam * 0.19, len * 0.115, beam * 0.38, 5); ctx.fill();
      ctx.fillStyle = "#4fc3e8"; rrect(ctx, -len * 0.465, -beam * 0.15, len * 0.095, beam * 0.3, 4); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fillRect(-len * 0.45, -beam * 0.09, len * 0.03, beam * 0.03);
      ctx.fillStyle = "#e0b54a";
      for (const x of [-len * 0.32, -len * 0.14, len * 0.04]) for (const sd of [-1, 1]) { rrect(ctx, x, sd * beam * 0.37 - 2.5 * scale, len * 0.1, 5 * scale, 2.5 * scale); ctx.fill(); }
      ctx.fillStyle = "#ffe08a"; ctx.font = `${Math.round(11 * scale)}px system-ui`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("♛", len * 0.05, 0); ctx.textBaseline = "alphabetic";
    } else if (type === "luxury") { // pool + sun loungers on the stern deck, radar arch
      ctx.fillStyle = "#5fc8e8"; rrect(ctx, -len * 0.47, -beam * 0.16, len * 0.1, beam * 0.32, 4); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(-len * 0.455, -beam * 0.1, len * 0.03, beam * 0.04);
      ctx.strokeStyle = "#c99a2e"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-len * 0.1, -beam * 0.24); ctx.quadraticCurveTo(-len * 0.02, 0, -len * 0.1, beam * 0.24); ctx.stroke();
    } else { // cruise ship / navy cruiser: a funnel and orange lifeboats
      const fx = -len * 0.16;
      ctx.fillStyle = type === "cruise" || npc === 3 ? "#111" : "#9aa3b2";
      ctx.beginPath(); ctx.ellipse(fx, 0, len * 0.06, beam * 0.12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = type === "cruise" || npc === 3 ? "#c0392b" : "#e5e9f2"; ctx.beginPath(); ctx.ellipse(fx, 0, len * 0.04, beam * 0.07, 0, 0, Math.PI * 2); ctx.fill();
      if (type === "cruise" || npc === 3) { ctx.fillStyle = "#fff"; ctx.font = `${Math.round(9 * scale)}px system-ui`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("☠", fx, 0); ctx.textBaseline = "alphabetic"; }
      // smoke puffs drifting aft (slow and soft)
      ctx.fillStyle = "rgba(200,205,212,.35)";
      for (let i = 0; i < 3; i++) { const u = (now / 2400 + i / 3) % 1; ctx.globalAlpha = (1 - u) * 0.6; ctx.beginPath(); ctx.arc(fx - u * len * 0.4, u * 6, 4 + u * 7, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#f08a24";
      for (const x of [-len * 0.3, -len * 0.06]) for (const sd of [-1, 1]) { rrect(ctx, x, sd * beam * 0.36 - 2.5 * scale, len * 0.11, 5 * scale, 2.5 * scale); ctx.fill(); }
    }
  }
  function hullPath(ctx, len, beam) {
    ctx.beginPath();
    ctx.moveTo(len / 2, 0);
    ctx.quadraticCurveTo(len * 0.32, beam / 2, len * 0.05, beam / 2);
    ctx.lineTo(-len * 0.44, beam * 0.44);
    ctx.quadraticCurveTo(-len / 2, beam * 0.4, -len / 2, 0);
    ctx.quadraticCurveTo(-len / 2, -beam * 0.4, -len * 0.44, -beam * 0.44);
    ctx.lineTo(len * 0.05, -beam / 2);
    ctx.quadraticCurveTo(len * 0.32, -beam / 2, len / 2, 0);
    ctx.closePath();
  }
  const SHIP_ART_SCALE = 1.15; // hulls are drawn a little larger than their collision circle so the crew fits on deck
  // v53: Heaven's own ships are the sea's ones in white and gold, with a halo over the mast
  const HEAVENLY = { hull: "#f6f1e2", deck: "#fff6d8", trim: "#e0b84a", sail: "#ffffff" };
  function drawShipBody(ctx, type, x, y, a, now, { speed = 0, effort = 0, npc = 0, scale = 1, hp = 1, maxHp = 1, cos = null, heaven = false } = {}) {
    const def0 = SHIPS[type] || SHIPS.fisher, def = heaven ? { ...def0, ...HEAVENLY } : def0, len = def.len * scale * SHIP_ART_SCALE, beam = def.beam * scale * SHIP_ART_SCALE;
    if (heaven) { ctx.save(); ctx.globalCompositeOperation = "lighter"; const g = ctx.createRadialGradient(x, y, 0, x, y, len * 0.8); g.addColorStop(0, "rgba(255,236,170,.35)"); g.addColorStop(1, "rgba(255,236,170,0)"); ctx.fillStyle = g; ctx.fillRect(x - len, y - len, len * 2, len * 2); ctx.restore(); }
    const sailCos = cos?.sail ? SHIP_COSMETICS[cos.sail] : null, flagCos = cos?.flag ? SHIP_COSMETICS[cos.flag] : null, wakeCos = cos?.wake ? SHIP_COSMETICS[cos.wake] : null;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    if (def.ghost) ctx.globalAlpha = 0.72 + Math.sin(now / 900) * 0.08; // the Ghost Ship drifts half-seen
    // wake (a fitted wake cosmetic recolours it and adds slow-drifting specks)
    if (speed > 8) {
      const k = Math.min(1, speed / 180);
      const wa = wakeCos ? wakeCos.a : "rgb(235,248,255)", wb = wakeCos ? wakeCos.b : wa;
      ctx.lineWidth = 3; ctx.globalAlpha *= 1;
      for (const side of [-1, 1]) {
        ctx.strokeStyle = side < 0 ? wa : wb; ctx.save(); ctx.globalAlpha = (ctx.globalAlpha || 1) * (0.25 + k * 0.4);
        ctx.beginPath(); ctx.moveTo(-len * 0.42, side * beam * 0.3); ctx.quadraticCurveTo(-len * 0.9, side * beam * (0.5 + k * 0.4), -len * (1.1 + k * 0.8), side * beam * (0.9 + k)); ctx.stroke(); ctx.restore();
      }
      if (wakeCos) for (let i = 0; i < 6; i++) {
        const u = ((now / 900 + i / 6) % 1), px = -len * (0.5 + u * 0.9), py = Math.sin(i * 2.1) * beam * (0.3 + u * 0.6);
        ctx.fillStyle = wakeCos.pattern === "rainbow" ? `hsl(${(i * 60 + now / 20) % 360} 90% 70%)` : i % 2 ? wakeCos.a : wakeCos.b;
        ctx.globalAlpha = (def.ghost ? 0.7 : 1) * (1 - u) * k; ctx.beginPath(); ctx.arc(px, py, 2.5 + (1 - u) * 2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = def.ghost ? 0.72 : 1;
    }
    // gentle bob
    const bob = Math.sin(now / 900 + x * 0.003) * 0.025;
    ctx.rotate(bob);
    // v50: rare ships are speedboats, legendary ships are small cruise ships / yachts, the rest keep their sails.
    const style = def.rarity === "rare" ? "speed" : def.rarity === "legendary" || def.rarity === "mythical" ? "yacht" : "sail"; // the Royal Voyage is a grand cruise liner
    const hullCol = heaven ? (npc === 3 ? "#f3e2c8" : npc === 2 ? "#e8eefc" : "#f6f1e2") : npc === 3 ? "#3a1414" : npc === 2 ? "#22385f" : npc === 1 ? "#4f6b4a" : def.hull;
    const accentA = sailCos ? sailCos.a : def.trim, accentB = sailCos ? sailCos.b : def.trim;
    if (style === "speed") drawSpeedboat(ctx, type, len, beam, hullCol, accentA, accentB, speed, now, npc, scale);
    else if (style === "yacht") drawYacht(ctx, type, len, beam, hullCol, accentA, accentB, now, npc, scale);
    else {
      ctx.fillStyle = "rgba(0,20,40,.28)"; ctx.save(); ctx.translate(3, 5); hullPath(ctx, len, beam); ctx.fill(); ctx.restore();
      ctx.fillStyle = hullCol; hullPath(ctx, len, beam); ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.stroke();
      ctx.fillStyle = def.deck; hullPath(ctx, len * 0.86, beam * 0.72); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = 1;
      for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(-len * 0.38, i * beam * 0.09); ctx.lineTo(len * 0.3, i * beam * 0.09); ctx.stroke(); }
      if (type === "stone") { ctx.strokeStyle = "rgba(60,60,64,.5)"; for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) ctx.strokeRect(i * 9 - 4, j * 7 - 3, 9, 7); }
      if (type === "kraken") { // tentacles wrapped round the hull
        ctx.strokeStyle = "#2f7a5c"; ctx.lineWidth = 4; ctx.lineCap = "round";
        for (let i = 0; i < 4; i++) { const fx = -len * 0.3 + i * len * 0.18, w = Math.sin(now / 700 + i) * 4; ctx.beginPath(); ctx.moveTo(fx, -beam * 0.5); ctx.quadraticCurveTo(fx + 8 + w, 0, fx, beam * 0.5); ctx.stroke(); }
        ctx.lineCap = "butt";
      }
      if (def.ghost) { ctx.fillStyle = "rgba(125,255,220,.18)"; hullPath(ctx, len * 1.08, beam * 1.12); ctx.fill(); }
    }
    // ram
    if (def.ram) { ctx.fillStyle = "#c9ced6"; ctx.strokeStyle = "#5b6270"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(len / 2 + 14, 0); ctx.lineTo(len / 2 - 4, beam * 0.26); ctx.lineTo(len / 2 - 4, -beam * 0.26); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#e8ecf2"; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(len / 2 + 2, s * beam * 0.18); ctx.lineTo(len / 2 + 9, s * beam * 0.32); ctx.lineTo(len / 2 - 2, s * beam * 0.3); ctx.fill(); } }
    // cannons
    if (def.cannon || npc >= 2) {
      ctx.fillStyle = "#1b1b1f"; const n = Math.max(2, Math.round(len / 34));
      for (let i = 0; i < n; i++) { const fx = -len * 0.25 + (i / Math.max(1, n - 1)) * len * 0.45; for (const s of [-1, 1]) ctx.fillRect(fx - 4, s * (beam / 2 - 1) - 2.5, 9, 5); }
    }
    // oars
    if (def.paddle) {
      ctx.strokeStyle = "#7a5230"; ctx.lineWidth = 2;
      const stroke = effort > 0 ? Math.sin(now / 160) * 0.5 : 0.1;
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const fx = -len * 0.2 + i * len * 0.12; ctx.beginPath(); ctx.moveTo(fx, s * beam * 0.45); ctx.lineTo(fx + Math.sin(stroke) * 10, s * (beam * 0.45 + 16)); ctx.stroke(); }
    }
    // fishing rods
    if (def.fishing) { ctx.strokeStyle = "#3b2a18"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-len * 0.4, beam * 0.3); ctx.lineTo(-len * 0.62, beam * 0.75); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-len * 0.4, -beam * 0.3); ctx.lineTo(-len * 0.62, -beam * 0.75); ctx.stroke(); }
    if (style === "sail") {
      // mast + sail (sways slowly)
      const sway = Math.sin(now / 1100 + x * 0.002) * 0.08;
      ctx.fillStyle = "#5a3a1f"; ctx.beginPath(); ctx.arc(len * 0.06, 0, 3.5 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(len * 0.06, 0); ctx.rotate(sway);
      const sailCol = npc === 3 ? "#151515" : npc === 2 ? "#e9eef6" : npc === 1 ? "#f2ead6" : sailCos ? sailCos.a : def.sail;
      ctx.fillStyle = sailCol; ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 1.5;
      const billow = 8 + Math.min(10, speed / 18);
      ctx.beginPath(); ctx.moveTo(-4, -beam * 0.62); ctx.quadraticCurveTo(billow, 0, -4, beam * 0.62); ctx.closePath(); ctx.fill();
      if (sailCos) { // patterned sails, clipped to the sail shape
        ctx.save(); ctx.clip(); ctx.fillStyle = sailCos.b;
        if (sailCos.pattern === "stripes") for (let i = -4; i <= 4; i++) ctx.fillRect(-6, i * beam * 0.16, billow + 6, beam * 0.08);
        else if (sailCos.pattern === "checker") for (let i = -4; i <= 4; i++) for (let j = 0; j < 3; j++) if ((i + j) & 1) ctx.fillRect(-6 + j * 5, i * beam * 0.14, 5, beam * 0.14);
        else if (sailCos.pattern === "stars") for (let i = 0; i < 7; i++) ctx.fillRect(-3 + (i * 7) % (billow + 2), -beam * 0.5 + i * beam * 0.16, 2, 2);
        else if (sailCos.pattern === "skull") { ctx.font = `${Math.round(11 * scale)}px system-ui`; ctx.textAlign = "center"; ctx.fillText("☠", 2, 4); }
        else { ctx.globalAlpha *= 0.55; ctx.fillRect(-6, -beam * 0.62, (billow + 6) * 0.45, beam * 1.24); }
        ctx.restore();
      }
      ctx.beginPath(); ctx.moveTo(-4, -beam * 0.62); ctx.quadraticCurveTo(billow, 0, -4, beam * 0.62); ctx.closePath(); ctx.stroke();
      if (!sailCos && (type === "pirate" || type === "cruise" || npc === 3)) { ctx.fillStyle = "#f3f3f3"; ctx.font = `${Math.round(10 * scale)}px system-ui`; ctx.textAlign = "center"; ctx.fillText("☠", 2, 4); }
      if (type === "royal") { ctx.fillStyle = "#ffe08a"; ctx.font = `${Math.round(11 * scale)}px system-ui`; ctx.textAlign = "center"; ctx.fillText("♛", 2, 4); }
      ctx.restore();
    }
    if (type === "blackbeard") { // a white skull on the black mainsail, steady red lanterns, a faint red haze (no flashing)
      ctx.save();
      ctx.fillStyle = "rgba(179,38,30,.13)"; hullPath(ctx, len * 1.12, beam * 1.25); ctx.fill();
      ctx.fillStyle = "#f2efe8"; ctx.font = `${Math.round(beam * 0.62)}px system-ui`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("☠", len * 0.02, 0); ctx.textBaseline = "alphabetic";
      for (const [lx, ly] of [[-len * 0.47, beam * 0.3], [-len * 0.47, -beam * 0.3], [len * 0.42, 0]]) {
        ctx.fillStyle = "rgba(255,90,60,.28)"; ctx.beginPath(); ctx.arc(lx, ly, 9 * scale, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ff6a3d"; ctx.beginPath(); ctx.arc(lx, ly, 3.2 * scale, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    // flag at the stern (a painted one, rebirth 1+, is a little banner of its own)
    const fw = Math.sin(now / 300) * 2;
    const art = cos?.art && !npc ? flagCanvas(cos.art) : null;
    if (art) {
      const fwid = 26 * scale, fh = fwid * FLAG_H / FLAG_W, x0 = -len * 0.46 - fwid;
      ctx.fillStyle = "#5a3a1f"; ctx.fillRect(-len * 0.46 - 1.5 * scale, -fh / 2 - 3 * scale + fw * 0.5, 2.5 * scale, fh + 6 * scale);
      ctx.save(); ctx.imageSmoothingEnabled = false;
      ctx.drawImage(art, x0, -fh / 2 + fw * 0.5, fwid, fh);
      ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.lineWidth = 1; ctx.strokeRect(x0, -fh / 2 + fw * 0.5, fwid, fh);
      ctx.restore();
    } else {
    ctx.fillStyle = npc === 3 || npc === 4 ? "#111" : npc === 2 ? "#2b59c3" : flagCos ? flagCos.a : RARITY_COLOR[def.rarity];
    const flagW = flagCos ? 1.6 : 1;
    ctx.beginPath(); ctx.moveTo(-len * 0.46, 0); ctx.lineTo(-len * 0.46 - 14 * flagW * scale, -5 * flagW + fw); ctx.lineTo(-len * 0.46 - 14 * flagW * scale, 5 * flagW + fw); ctx.closePath(); ctx.fill();
    if (flagCos) {
      ctx.fillStyle = flagCos.pattern === "rainbow" ? `hsl(${(now / 15) % 360} 85% 65%)` : flagCos.b;
      ctx.beginPath(); ctx.arc(-len * 0.46 - 9 * flagW * scale, fw, 2.6 * scale, 0, Math.PI * 2); ctx.fill();
    }
    }
    // damage scorch
    const dmg = 1 - Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    if (dmg > 0.3) { ctx.fillStyle = `rgba(30,20,15,${Math.min(0.5, dmg * 0.6)})`; ctx.beginPath(); ctx.arc(-len * 0.1, beam * 0.1, beam * 0.25, 0, Math.PI * 2); ctx.arc(len * 0.2, -beam * 0.15, beam * 0.18, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  // Blackbeard's powder kegs bobbing in the water (touch one and it blows).
  function drawKegs(ctx, now) {
    for (const [id, x, y] of st.kegs?.list || []) {
      const bob = Math.sin(now / 500 + id) * 2;
      ctx.save(); ctx.translate(x, y + bob);
      ctx.strokeStyle = "rgba(255,120,60,.35)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#6b4223"; ctx.beginPath(); ctx.ellipse(0, 0, 11, 14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#2b1a0c"; ctx.lineWidth = 2; for (const oy of [-7, 7]) { ctx.beginPath(); ctx.moveTo(-10, oy); ctx.lineTo(10, oy); ctx.stroke(); }
      ctx.fillStyle = `rgba(255,${150 + 80 * Math.sin(now / 160 + id)},60,.95)`; ctx.beginPath(); ctx.arc(0, -16, 3, 0, Math.PI * 2); ctx.fill(); // the lit fuse
      ctx.restore();
    }
  }
  // v51: a wave is a band of foam rolling one way across the sea. Brighter crest on the front edge, chevrons
  // showing which way it's going, and a faint shadow ahead so you can see it coming.
  const WAVE_TINT = ["rgba(200,240,255,", "rgba(120,215,255,", "rgba(70,150,235,"];
  function drawBigWaves(ctx) {
    if (!st.bigWaves?.length) return;
    const t = performance.now();
    for (const w of st.bigWaves) {
      const moved = Math.min(w.left, w.speed * (t - w.at) / 1000);
      const x = w.x + w.dx * moved, y = w.y + w.dy * moved, a = Math.atan2(w.dy, w.dx), tint = WAVE_TINT[w.kind] || WAVE_TINT[0];
      const fade = Math.min(1, (w.left - moved) / 300);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.globalAlpha = Math.max(0, fade);
      const L = w.len / 2, H = w.thick / 2;
      // shadow ahead
      const ahead = ctx.createLinearGradient(H, 0, H + 110, 0); ahead.addColorStop(0, tint + ".16)"); ahead.addColorStop(1, tint + "0)");
      ctx.fillStyle = ahead; ctx.beginPath(); ctx.moveTo(H, -L); ctx.lineTo(H + 110, -L + 60); ctx.lineTo(H + 110, L - 60); ctx.lineTo(H, L); ctx.closePath(); ctx.fill();
      // the body: dark trough at the back, foam at the front
      const body = ctx.createLinearGradient(-H, 0, H, 0); body.addColorStop(0, tint + ".15)"); body.addColorStop(0.6, tint + ".55)"); body.addColorStop(1, "rgba(255,255,255,.9)");
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.moveTo(-H, -L);
      for (let i = 0; i <= 24; i++) { const v = -L + (i / 24) * L * 2; ctx.lineTo(H + Math.sin(v / 26 + t / 260) * 7, v); }
      ctx.lineTo(-H, L); ctx.closePath(); ctx.fill();
      // crest + chevrons
      ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 3; ctx.beginPath();
      for (let i = 0; i <= 24; i++) { const v = -L + (i / 24) * L * 2, cx = H + Math.sin(v / 26 + t / 260) * 7; if (i) ctx.lineTo(cx, v); else ctx.moveTo(cx, v); }
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 2.5;
      for (let v = -L + 50; v < L - 30; v += 90) { ctx.beginPath(); ctx.moveTo(-H * 0.4, v - 14); ctx.lineTo(H * 0.35, v); ctx.lineTo(-H * 0.4, v + 14); ctx.stroke(); }
      ctx.restore();
    }
  }

  function drawShips(ctx, rt, now, left, top, vw, vh) {
    drawBigWaves(ctx);
    drawKegs(ctx, now);
    for (const s of st.ships.values()) {
      const pos = sampleShip(s, rt); if (!pos) continue;
      const [x, y, a] = pos;
      if (x < left - 200 || x > left + vw + 200 || y < top - 200 || y > top + vh + 200) continue;
      s.rx = x; s.ry = y; s.ra = a;
      if (s.npc === 6) drawMaw(ctx, x, y, a, now, s.speed); // the Abyssal Maw is a creature, not a ship
      else drawShipBody(ctx, s.type, x, y, a, now, { speed: s.speed, effort: s.effort / 100, npc: s.npc, hp: s.hp, maxHp: s.maxHp, cos: s.meta?.cos, heaven: !!s.npc && x >= CAVE_BLOCK_END * TILE });
      if (s.npc && x >= CAVE_BLOCK_END * TILE) { ctx.save(); ctx.strokeStyle = "#ffd84a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y - 30, 14, 4, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
      if (s.npc === 5) { ctx.save(); ctx.globalAlpha = 0.35 + 0.1 * Math.sin(now / 900); ctx.fillStyle = "#0a1a16"; ctx.beginPath(); ctx.ellipse(x, y, 52, 30, a, 0, Math.PI * 2); ctx.fill(); ctx.restore(); } // the Corsair trails murk
      if (s.meta?.cursed) { ctx.save(); ctx.strokeStyle = "rgba(178,92,255,.7)"; ctx.lineWidth = 3; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -now / 40; ctx.beginPath(); ctx.arc(x, y, (SHIPS[s.type]?.len || 60) * 0.7, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
    }
  }
  // An Exotic leaping out of the water, as seen by everyone nearby: a slow column of light, rays turning behind
  // the fish, a ring of spray, and the name over it. Smooth fades only (no flashing).
  function drawExoticLeap(ctx, f, age) {
    age = Math.max(0, age);
    const k = age / 2200, c = EXOTIC_TIER.color, up = Math.sin(Math.min(1, age / 900) * Math.PI / 2), fade = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
    const hx = f.x, hy = f.y - 70 * up;
    ctx.save(); ctx.globalAlpha = fade;
    const col = ctx.createLinearGradient(hx, hy - 160, hx, f.y + 10); col.addColorStop(0, "rgba(57,240,216,0)"); col.addColorStop(1, "rgba(57,240,216,.28)");
    ctx.fillStyle = col; ctx.fillRect(hx - 26, hy - 160, 52, f.y - hy + 170);
    ctx.translate(hx, hy - 8); ctx.rotate(age / 1400);
    for (let i = 0; i < 10; i++) { ctx.rotate(Math.PI / 5); ctx.fillStyle = i % 2 ? "rgba(57,240,216,.16)" : "rgba(255,240,180,.12)"; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-10, -90); ctx.lineTo(10, -90); ctx.fill(); }
    ctx.restore();
    ctx.save(); ctx.globalAlpha = fade;
    for (let r = 0; r < 2; r++) { const rk = Math.min(1, age / 1200 + r * 0.25); ctx.strokeStyle = `rgba(200,255,245,${0.5 * (1 - rk)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(f.x, f.y + 6, 20 + rk * 90, 8 + rk * 30, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.shadowColor = c; ctx.shadowBlur = 22; ctx.font = "44px system-ui"; ctx.textAlign = "center"; ctx.fillText(f.fish.emoji, hx, hy);
    ctx.shadowBlur = 0; ctx.font = "900 15px Outfit,system-ui,sans-serif"; ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.75)";
    ctx.strokeText(`EXOTIC · ${f.fish.name.toUpperCase()}`, hx, hy - 40); ctx.fillStyle = c; ctx.fillText(`EXOTIC · ${f.fish.name.toUpperCase()}`, hx, hy - 40);
    ctx.restore();
  }
  // The big moment on your own screen: landing an Exotic, or plundering one off another ship.
  function showExoticMoment({ fish, title, sub, color = EXOTIC_TIER.color, accent = "#ffe08a" }) {
    document.querySelectorAll(".exoMoment").forEach((x) => x.remove());
    const el = document.createElement("div"); el.className = "exoMoment"; el.style.setProperty("--c", color); el.style.setProperty("--a", accent);
    el.innerHTML = `<div class="exoBloom"></div><div class="exoRays"></div><div class="exoSpray"></div>
      <div class="exoFish">${fish.emoji}</div><div class="exoTitle">${esc(title)}</div><div class="exoName">${esc(fish.name)}</div><div class="exoSub">${esc(sub)}</div>`;
    document.body.appendChild(el);
    d.sfx?.("riser"); setTimeout(() => d.sfx?.("victory"), 650);
    setTimeout(() => el.classList.add("out"), 3600); setTimeout(() => el.remove(), 4300);
  }
  // The Abyssal Maw: a huge eel-like thing. The body ripples behind the head and the jaw works open and shut.
  function drawMaw(ctx, x, y, a, now, speed) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    for (let k = 0; k < 3; k++) { const r = ((now / 1600 + k / 3) % 1); ctx.strokeStyle = `rgba(120,210,190,${0.18 * (1 - r)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(-20, 0, 60 + r * 70, 26 + r * 30, 0, 0, Math.PI * 2); ctx.stroke(); }
    const wig = 0.6 + Math.min(1, (speed || 0) / 120);
    for (let i = 14; i >= 0; i--) {
      const u = i / 14, sx = 36 - u * 160, sy = Math.sin(now / 380 - u * 5.5) * 11 * u * wig, r = 20 * (1 - u * 0.72) + 4;
      ctx.fillStyle = i % 2 ? "#0e2b29" : "#123532"; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
      if (i % 2 === 0 && i > 1) { ctx.fillStyle = "#2a5f58"; ctx.beginPath(); ctx.moveTo(sx - 4, sy - r + 2); ctx.lineTo(sx, sy - r - 9); ctx.lineTo(sx + 4, sy - r + 2); ctx.fill(); }
      if (i % 3 === 1) { ctx.fillStyle = "rgba(140,255,225,.35)"; ctx.beginPath(); ctx.arc(sx, sy + r * 0.45, 1.8, 0, 7); ctx.fill(); }
    }
    const jaw = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(now / 330));
    ctx.fillStyle = "#163f3b";
    ctx.beginPath(); ctx.moveTo(30, -6); ctx.lineTo(78, -6 - jaw * 40); ctx.lineTo(70, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(30, 6); ctx.lineTo(78, 6 + jaw * 40); ctx.lineTo(70, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e9f6ee"; for (let k = 0; k < 5; k++) { const tx = 40 + k * 7.5, o = 6 + (tx - 30) * jaw; ctx.beginPath(); ctx.moveTo(tx, -o); ctx.lineTo(tx + 3, -o + 6); ctx.lineTo(tx + 6, -o); ctx.fill(); ctx.beginPath(); ctx.moveTo(tx, o); ctx.lineTo(tx + 3, o - 6); ctx.lineTo(tx + 6, o); ctx.fill(); }
    ctx.fillStyle = "#1a4a45"; ctx.beginPath(); ctx.ellipse(28, 0, 22, 17, 0, 0, Math.PI * 2); ctx.fill();
    for (const ey of [-9, 9]) { ctx.fillStyle = "rgba(190,255,235,.25)"; ctx.beginPath(); ctx.arc(34, ey, 7, 0, 7); ctx.fill(); ctx.fillStyle = "#d8fff3"; ctx.beginPath(); ctx.arc(34, ey, 3, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  function drawShipLabels(ctx) {
    for (const s of st.ships.values()) {
      if (s.rx === undefined) continue;
      const def = SHIPS[s.type] || SHIPS.fisher, top = s.ry - def.beam * 0.65 - 40;
      const ratio = Math.max(0, Math.min(1, s.hp / Math.max(1, s.maxHp))), bw = s.npc === 4 ? 170 : Math.min(110, 40 + def.len * 0.5);
      ctx.save(); ctx.textAlign = "center";
      ctx.fillStyle = "rgba(0,0,0,.7)"; ctx.fillRect(s.rx - bw / 2 - 1.5, top - 1.5, bw + 3, 9);
      ctx.fillStyle = ratio > 0.5 ? "#3ecf4a" : ratio > 0.25 ? "#f2c230" : "#e5483d"; ctx.fillRect(s.rx - bw / 2, top, bw * ratio, 6);
      ctx.font = "800 11px Outfit,system-ui,sans-serif"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,.8)";
      const label = s.meta ? (s.meta.npc ? s.meta.name : s.meta.shipName ? `“${s.meta.shipName}” · ${s.meta.name}` : `${s.meta.name}'s ${def.name}`) : def.name;
      let shown = s.chest ? `${s.meta?.cursed ? "☠💰" : "💰"} ${label}` : label;
      if (s.npc === 4) shown = "☠ Blackbeard's Ship ☠";
      if (s.meta?.fishTier != null && tierOf(s.meta.fishTier)) shown = `🎣 ${tierOf(s.meta.fishTier).name.toUpperCase()} CATCH · ${shown}`;
      if (s.meta?.bounty?.length) shown = `☠ BOUNTY · ${shown}`;
      ctx.strokeText(shown, s.rx, top - 5);
      ctx.fillStyle = s.meta?.cursed ? "#d9a6ff" : s.npc ? NPC_LABEL[s.npc] : RARITY_COLOR[def.rarity]; ctx.fillText(shown, s.rx, top - 5);
      ctx.restore();
    }
  }

  // ------------------------------------------------------------------ effects
  function drawEffects(ctx, stime, now, myLook, drawLook) {
    const keep = [];
    for (const f of st.effects) {
      const age = stime - f.t0;
      if (f.k === 60) { // cannonball in flight
        if (age > f.life + 50) continue;
        const k = Math.max(0, age) / 1000, x = f.x + f.vx * k, y = f.y + f.vy * k;
        ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.arc(x + 3, y + 5, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#1d1d22"; ctx.beginPath(); ctx.arc(x, y - Math.sin(Math.min(1, age / f.life) * Math.PI) * 10, 5, 0, Math.PI * 2); ctx.fill();
        if (age < 160) { ctx.fillStyle = `rgba(255,190,90,${0.7 - age / 230})`; ctx.beginPath(); ctx.arc(f.x, f.y, 12 + age / 20, 0, Math.PI * 2); ctx.fill(); }
        keep.push(f);
      } else if (f.k === 61) { // hit on a ship: smoke puff + damage number
        if (age > 900) continue;
        const k = age / 900;
        ctx.fillStyle = `rgba(70,60,55,${0.55 * (1 - k)})`; ctx.beginPath(); ctx.arc(f.x, f.y - k * 20, 14 + k * 18, 0, Math.PI * 2); ctx.fill();
        ctx.font = "900 15px Outfit,system-ui,sans-serif"; ctx.textAlign = "center"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,.8)";
        ctx.strokeText(`-${f.dmg}`, f.x, f.y - 30 - k * 24); ctx.fillStyle = "#ffcf6b"; ctx.fillText(`-${f.dmg}`, f.x, f.y - 30 - k * 24);
        keep.push(f);
      } else if (f.k === 62) { // splash / dust where a ball landed
        if (age > 700) continue;
        const k = age / 700;
        ctx.strokeStyle = f.land ? `rgba(150,120,80,${1 - k})` : `rgba(230,248,255,${1 - k})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(f.x, f.y, 6 + k * 22, 0, Math.PI * 2); ctx.stroke();
        keep.push(f);
      } else if (f.k === 63) { // a ship going down
        if (age > 2600) continue;
        const k = age / 2600;
        ctx.save(); ctx.globalAlpha = 1 - k; drawShipBody(ctx, f.type, f.x, f.y, f.a + k * 0.5, now, { scale: 1 - k * 0.5 }); ctx.restore();
        ctx.strokeStyle = `rgba(230,248,255,${0.8 * (1 - k)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(f.x, f.y, 20 + k * 70, 0, Math.PI * 2); ctx.stroke();
        keep.push(f);
      } else if (f.k === 64) { // ram crunch
        if (age > 800) continue;
        const k = age / 800; ctx.strokeStyle = `rgba(255,220,150,${1 - k})`; ctx.lineWidth = 4;
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(f.x + Math.cos(a) * 10, f.y + Math.sin(a) * 10); ctx.lineTo(f.x + Math.cos(a) * (20 + k * 30), f.y + Math.sin(a) * (20 + k * 30)); ctx.stroke(); }
        keep.push(f);
      } else if (f.k === 67) { // a mortar shell coming down: the circle fills as it falls
        if (age > f.ms + 50) continue;
        const k = Math.max(0, Math.min(1, age / f.ms));
        ctx.save(); ctx.strokeStyle = "rgba(255,120,80,.9)"; ctx.fillStyle = `rgba(255,90,60,${0.1 + 0.22 * k})`; ctx.lineWidth = 3; ctx.setLineDash([10, 7]);
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * k, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "rgba(20,20,20,.7)"; ctx.beginPath(); ctx.arc(f.x, f.y - 160 * (1 - k), 6 + 4 * k, 0, Math.PI * 2); ctx.fill(); // the shell
        ctx.restore(); keep.push(f);
      } else if (f.k === 68 || f.k === 69) { // splash / keg blast
        if (age > 800) continue;
        const k = Math.max(0, age / 800), R = f.k === 68 ? f.r : 70;
        ctx.save(); ctx.globalAlpha = 1 - k;
        ctx.fillStyle = f.k === 68 ? "rgba(220,240,255,.55)" : "rgba(255,170,60,.6)"; ctx.beginPath(); ctx.arc(f.x, f.y, R * (0.4 + 0.6 * k), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = f.k === 68 ? "rgba(255,255,255,.8)" : "rgba(255,90,30,.9)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(f.x, f.y, R * (0.6 + 0.8 * k), 0, Math.PI * 2); ctx.stroke();
        ctx.restore(); keep.push(f);
      } else if (f.k === 66) { // the Maw's jaws snap shut on a ship
        if (age > 700) continue;
        const k = Math.max(0, age / 700), shut = Math.min(1, k * 2.2), open = 46 * (1 - shut);
        ctx.save(); ctx.translate(f.x, f.y); ctx.globalAlpha = 1 - Math.max(0, k - 0.6) / 0.4;
        ctx.fillStyle = "#163f3b";
        ctx.beginPath(); ctx.moveTo(-60, -open - 10); ctx.quadraticCurveTo(0, -open - 40, 60, -open - 10); ctx.lineTo(60, -open); ctx.lineTo(-60, -open); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-60, open + 10); ctx.quadraticCurveTo(0, open + 40, 60, open + 10); ctx.lineTo(60, open); ctx.lineTo(-60, open); ctx.fill();
        ctx.fillStyle = "#e9f6ee"; for (let i = -5; i <= 5; i++) { ctx.beginPath(); ctx.moveTo(i * 11 - 4, -open); ctx.lineTo(i * 11, -open + 12); ctx.lineTo(i * 11 + 4, -open); ctx.fill(); ctx.beginPath(); ctx.moveTo(i * 11 - 4, open); ctx.lineTo(i * 11, open - 12); ctx.lineTo(i * 11 + 4, open); ctx.fill(); }
        if (shut >= 1) { ctx.strokeStyle = `rgba(160,240,220,${0.6 * (1 - k)})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 30 + k * 70, 0, Math.PI * 2); ctx.stroke(); }
        ctx.restore(); keep.push(f);
      } else if (f.k === 65) { // a fish leaps out
        if (f.fish.tier >= FISH_TIERS.length) { if (age > 2200) continue; drawExoticLeap(ctx, f, age); keep.push(f); continue; } // an Exotic gets the big version
        if (age > 900) continue;
        const k = age / 900, hx = f.x + 30 * k - 15, hy = f.y - Math.sin(k * Math.PI) * 26, tier = tierOf(f.fish.tier);
        if (f.fish.tier >= 3) { ctx.fillStyle = tier.color + "55"; ctx.beginPath(); ctx.arc(hx, hy - 6, 16, 0, Math.PI * 2); ctx.fill(); }
        ctx.font = `${18 + f.fish.tier * 2}px system-ui`; ctx.textAlign = "center"; ctx.fillText(f.fish.emoji, hx, hy);
        keep.push(f);
      } else if (f.k === 70 || f.k === 71) { if (drawYouCast(ctx, f, age, now)) keep.push(f); }
      else if (f.k === 83) { if (age > 1200) continue; const k = age / 1200, a = SEA_ABILITIES[f.id]; ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = a?.rarity === "mythical" ? "#ff6bd6" : a?.rarity === "legendary" ? "#ffd166" : a?.rarity === "rare" ? "#6fb7ff" : "#e6f6ff"; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(f.x, f.y, 50 + k * 120, 0, Math.PI * 2); ctx.stroke(); ctx.font = "34px system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.fillText(a?.icon || "✨", f.x, f.y - 60 - k * 40); ctx.restore(); keep.push(f); }
      else if (f.k === 80) { if (age > 1400) continue; const k = age / 1400; ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = "#eafcff"; ctx.lineWidth = 6 * (1 - k) + 1; for (const r of [40, 70]) { ctx.beginPath(); ctx.arc(f.x, f.y, r + k * 90, 0, Math.PI * 2); ctx.stroke(); } ctx.restore(); keep.push(f); }
      else if (f.k === 72) { if (age > 900) continue; const k = age / 900; ctx.strokeStyle = `rgba(57,217,138,${1 - k})`; ctx.lineWidth = 3; ctx.strokeRect(f.x - 14 - k * 20, f.y - 14 - k * 20, 28 + k * 40, 28 + k * 40); keep.push(f); }
      else if (f.k === 73) { if (age > 3000) continue; const k = age / 3000; ctx.save(); ctx.globalAlpha = 1 - k; ctx.fillStyle = "#39d98a"; ctx.font = "bold 16px ui-monospace,monospace"; ctx.textAlign = "center";
        for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r = 20 + k * 260; ctx.fillText(i % 2 ? "1" : "0", f.x + Math.cos(a) * r, f.y + Math.sin(a) * r); } ctx.restore(); keep.push(f); }
    }
    st.effects = keep.length > 400 ? keep.slice(-400) : keep;
    void myLook; void drawLook;
  }
  // The You telegraphs: green "code" visuals that fill up until they land. Nothing blinks; everything ramps smoothly.
  function drawYouCast(ctx, f, age, now) {
    const p = f.p;
    if (f.k === 70) {
      if (f.done || age > f.delay + 100) return false;
      const k = Math.max(0, Math.min(1, age / f.delay));
      ctx.save();
      if (f.type === "rain") {
        const w = p[0], top = NULL_ARENA.y - NULL_ARENA.radius, h = NULL_ARENA.radius * 2;
        for (let i = 1; i < p.length; i++) {
          ctx.fillStyle = `rgba(57,217,138,${0.08 + k * 0.22})`; ctx.fillRect(p[i] - w / 2, top, w, h);
          ctx.strokeStyle = "rgba(120,255,180,.6)"; ctx.lineWidth = 2; ctx.strokeRect(p[i] - w / 2, top, w, h);
          ctx.fillStyle = "rgba(170,255,210,.7)"; ctx.font = "bold 14px ui-monospace,monospace"; ctx.textAlign = "center";
          for (let j = 0; j < 8; j++) { const yy = top + ((now / 6 + j * h / 8 + i * 37) % h); ctx.fillText(((i + j) % 3) ? "1" : "0", p[i], yy); }
        }
      } else if (f.type === "segfault") {
        const size = p[0];
        for (let i = 1; i < p.length; i += 2) {
          ctx.fillStyle = `rgba(255,90,110,${0.1 + k * 0.3})`; ctx.fillRect(p[i] - size / 2, p[i + 1] - size / 2, size, size);
          ctx.strokeStyle = "rgba(255,140,150,.75)"; ctx.lineWidth = 2; ctx.strokeRect(p[i] - size / 2, p[i + 1] - size / 2, size, size);
          ctx.fillStyle = "rgba(255,210,215,.85)"; ctx.font = "bold 12px ui-monospace,monospace"; ctx.textAlign = "center"; ctx.fillText("ERR", p[i], p[i + 1] + 4);
        }
      } else if (f.type === "trace") {
        const [bx, by, w] = p;
        for (let i = 3; i < p.length; i += 2) { ctx.strokeStyle = `rgba(160,255,210,${0.35 + k * 0.5})`; ctx.lineWidth = 2 + k * (w - 2); ctx.setLineDash(k < 0.7 ? [10, 8] : []); ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(p[i], p[i + 1]); ctx.stroke(); }
      } else if (f.type === "ring") {
        const [cx, cy, a, b] = p; ctx.fillStyle = `rgba(57,217,138,${0.08 + k * 0.25})`; ctx.beginPath(); ctx.arc(cx, cy, b, 0, Math.PI * 2); ctx.arc(cx, cy, a, 0, Math.PI * 2, true); ctx.fill("evenodd");
        ctx.strokeStyle = "rgba(160,255,210,.8)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, a, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy, b, 0, Math.PI * 2); ctx.stroke();
      } else if (f.type === "pulse") {
        const [cx, cy, rr] = p; ctx.fillStyle = `rgba(57,217,138,${0.1 + k * 0.25})`; ctx.beginPath(); ctx.arc(cx, cy, rr * k, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(160,255,210,.8)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
      } else if (f.type === "rollback") {
        for (let i = 0; i < p.length; i += 3) { ctx.strokeStyle = "rgba(255,210,107,.85)"; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(p[i + 1], p[i + 2], 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
          ctx.setLineDash([]); ctx.fillStyle = "#ffd36b"; ctx.font = "bold 14px system-ui"; ctx.textAlign = "center"; ctx.fillText("↺", p[i + 1], p[i + 2] + 5); }
      } else if (f.type === "blink") {
        ctx.strokeStyle = "rgba(57,217,138,.7)"; ctx.setLineDash([6, 6]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p[2], p[3], 30, 0, Math.PI * 2 * k); ctx.stroke();
      } else if (f.type === "echo") {
        ctx.fillStyle = "rgba(57,217,138,.8)"; ctx.font = "bold 13px ui-monospace,monospace"; ctx.textAlign = "center"; ctx.fillText("copy();", NULL_ARENA.x, NULL_ARENA.y - 90 - k * 20);
      }
      ctx.restore(); return true;
    }
    // impact: one smooth fade (no strobing)
    if (age > 450) return false;
    const k = 1 - age / 450;
    ctx.save(); ctx.globalAlpha = k * 0.8;
    if (f.type === "rain") { const w = p[0], top = NULL_ARENA.y - NULL_ARENA.radius; ctx.fillStyle = "#a2ffcf"; for (let i = 1; i < p.length; i++) ctx.fillRect(p[i] - w / 2, top, w, NULL_ARENA.radius * 2); }
    else if (f.type === "segfault") { const size = p[0]; ctx.fillStyle = "#ff8b98"; for (let i = 1; i < p.length; i += 2) ctx.fillRect(p[i] - size / 2, p[i + 1] - size / 2, size, size); }
    else if (f.type === "trace") { const [bx, by, w] = p; ctx.strokeStyle = "#d8ffe9"; ctx.lineWidth = w; for (let i = 3; i < p.length; i += 2) { ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(p[i], p[i + 1]); ctx.stroke(); } }
    else if (f.type === "ring") { const [cx, cy, a, b] = p; ctx.fillStyle = "#a2ffcf"; ctx.beginPath(); ctx.arc(cx, cy, b, 0, Math.PI * 2); ctx.arc(cx, cy, a, 0, Math.PI * 2, true); ctx.fill("evenodd"); }
    else if (f.type === "pulse") { const [cx, cy, rr] = p; ctx.fillStyle = "#a2ffcf"; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore(); return true;
  }

  // "You" is drawn wearing YOUR outfit (every player sees themselves), slightly broken up like a corrupted copy.
  function drawYou(ctx, x, y, hp, maxHp, fx, fy, now, phase, look, drawLook) {
    const R = 11 * 2.6;
    ctx.save();
    if (st.you?.firewall) { // slowly turning hex shield
      ctx.strokeStyle = "rgba(255,207,107,.85)"; ctx.lineWidth = 3; ctx.beginPath();
      for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2 + now / 2000; const px = x + Math.cos(a) * (R + 26), py = y + Math.sin(a) * (R + 26); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke();
    }
    ctx.globalAlpha = 0.28; ctx.fillStyle = "#39d98a"; ctx.beginPath(); ctx.arc(x, y, R + 14 + Math.sin(now / 600) * 3, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    // chromatic copies, offset by a few pixels (they drift, they don't blink)
    const off = 3 + phase;
    ctx.globalAlpha = 0.35; drawLook(ctx, look, x - R - off, y - R, 2 * R, "#ff4d6d", now); drawLook(ctx, look, x - R + off, y - R, 2 * R, "#3de0ff", now);
    ctx.globalAlpha = 1; drawLook(ctx, look, x - R, y - R, 2 * R, "#39d98a", now);
    // horizontal "slice" displacement: changes position slowly in steps
    const step = Math.floor(now / 450);
    for (let i = 0; i < 2 + phase; i++) {
      const h = hash(step, i), sy = y - R + h * 2 * R, sh = 3 + hash(i, step) * 6, dx = (hash(step + 3, i) - 0.5) * 18;
      ctx.fillStyle = "rgba(57,217,138,.55)"; ctx.fillRect(x - R + dx, sy, 2 * R, sh);
    }
    ctx.strokeStyle = "rgba(57,217,138,.9)"; ctx.lineWidth = 2.5; ctx.strokeRect(x - R, y - R, 2 * R, 2 * R);
    // orbiting digits
    ctx.fillStyle = "rgba(162,255,207,.9)"; ctx.font = "bold 12px ui-monospace,monospace"; ctx.textAlign = "center";
    for (let i = 0; i < 10; i++) { const a = now / 1600 + i / 10 * Math.PI * 2; ctx.fillText(i % 3 ? "1" : "0", x + Math.cos(a) * (R + 20), y + Math.sin(a) * (R + 20) + 4); }
    // eyes
    const fl = Math.hypot(fx, fy) || 1, ux = fx / fl, uy = fy / fl; ctx.fillStyle = "#eafff3";
    for (const side of [-1, 1]) ctx.fillRect(x + ux * 10 - uy * 9 * side - 3, y + uy * 10 + ux * 9 * side - 3, 6, 6);
    // name + bar
    const bw = 140, by = y - R - 34;
    ctx.fillStyle = "rgba(0,0,0,.75)"; ctx.fillRect(x - bw / 2 - 2, by - 2, bw + 4, 12);
    ctx.fillStyle = "#39d98a"; ctx.fillRect(x - bw / 2, by, bw * Math.max(0, Math.min(1, hp / maxHp)), 8);
    ctx.font = "900 18px ui-monospace,Menlo,monospace"; ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.85)"; ctx.strokeText("You", x, by - 6); ctx.fillStyle = "#a2ffcf"; ctx.fillText("You", x, by - 6);
    ctx.restore();
  }

  // ------------------------------------------------------------------ HUDs + prompts
  function updateHud(me, nowMs) {
    build();
    drawFight();
    drawMurkClock();
    // combat timer
    // Not in combat unless the server said so (a frame stamped a moment before the last snapshot used to flash "1s").
    const left = st.combatMs > 0 ? Math.max(0, st.combatMs - Math.max(0, nowMs - st.combatAt)) : 0;
    if (left > 0 && !me.dead) { combatHud.hidden = false; combatHud.innerHTML = `⚔ IN COMBAT ${Math.ceil(left / 1000)}s <small>· no buildings · no regen · leaving the game = death</small>`; }
    else combatHud.hidden = true;
    // ship
    const ship = st.aboard ? st.ships.get(st.aboard) : null;
    if (ship && st.myShip) {
      const def = SHIPS[ship.type] || SHIPS.fisher, role = st.role || "passenger";
      const keysFor = ["E", "Q", "R"], items = shipItems(ship.type, role);
      void keysFor;
      const itemHint = items.map((it, i) => `${coarse ? "" : keysFor[i] + " "}${SHIP_ITEMS[it].icon} ${it === "cannon" ? (coarse ? "tap the water to fire" : "fire (aim with mouse)") : it === "rod" ? "cast / reel on the bite" : coarse ? "tap Paddle fast" : "row (or spam SPACE)"}`).join(" · ");
      const hints = {
        captain: `${coarse ? "▲ sail · ◀ ▶ steer · ▼ brake" : "W sail · A/D steer · S brake"}${itemHint ? " · " + itemHint : ""}${coarse ? "" : " · F ship menu"}`,
        attacker: itemHint, fisher: itemHint, paddler: `${itemHint} (mash it to go faster)`, passenger: "Enjoy the ride · no items · F ship menu",
      };
      const rodLeft = Math.max(0, st.myShip.rodMs - (nowMs - st.myShip.at));
      const line = st.myShip.line === 2 ? " · ❗ Bite! Use your rod" : st.myShip.line === 1 ? " · 🎣 waiting for a bite" : items.includes("rod") && rodLeft > 0 ? ` · 🎣 rod rests ${Math.ceil(rodLeft / 1000)}s` : "";
      const best = st.myShip.best >= 0 ? FISH[st.myShip.best] : null;
      const bestTxt = best ? ` · best <span style="color:${FISH_TIERS[best.tier].color}">${best.emoji} ${best.name}</span>` : "";
      hud.hidden = false;
      hud.innerHTML = `<div class="pill">⛵ ${esc(def.name)} · ${role.toUpperCase()} · Hull ${fmt(ship.hp)}/${fmt(ship.maxHp)} · ${Math.round(ship.speed)} kn · Hold 🐟${st.myShip.fish} (+${fmt(st.myShip.pts)} pts, +${fmt(st.myShip.xp)} XP)${bestTxt}${line}</div>`
        + (def.paddle ? `<div class="bar"><i style="width:${Math.round(ship.effort)}%"></i></div>` : "")
        + `<div class="pill hint">${hints[role] || ""}</div>`
        + seaAbilityHud(ship, role, nowMs);
    } else hud.hidden = true;
    // Fortune Isle banner while you're approaching it
    if (st.packs && nowMs - st.packs.at < 2500 && !me.dead && !st.panelKind) {
      const el = (nowMs - st.packs.at);
      const [pt, pn] = [st.packs.points[0], Math.max(0, st.packs.points[1] - el)], [lt, ln] = [st.packs.levels[0], Math.max(0, st.packs.levels[1] - el)];
      packBanner.hidden = false;
      packBanner.textContent = `🎡 Fortune Wheels · Points Wheel ${pn ? `spins in ${Math.ceil(pn / 1000)}s` : "open"} (${pt}/100 slots) · XP Wheel ${ln ? `spins in ${Math.ceil(ln / 1000)}s` : "open"} (${lt}/100) · Top prize 1,000 pts a slot / ×10 your XP`;
    } else packBanner.hidden = true;
    pad.hidden = !(coarse && st.aboard && st.role === "captain");
    // Blackbeard's health bar, when it's near
    const bbs = st.bb?.ship;
    // only when you're out on the water near it (or very close from the shore), never from inside the Caverns
    if (bbs && !me.dead && !d.inCave?.() && Math.hypot(bbs.x - me.x, bbs.y - me.y) < (st.aboard ? 2600 : 1100)) {
      bbHud.hidden = false; bbHud.style.top = st.you ? "172px" : ""; // below You's bar if both are on screen
      bbHud.innerHTML = `<div>☠ Blackbeard's Ship · ${fmt(bbs.hp)} / ${fmt(bbs.maxHp)}${bbs.phase > 1 ? ` · Phase ${bbs.phase === 2 ? "II" : "III"}` : ""}${bbs.enraged ? " · ENRAGED" : ""}</div><div class="track"><i style="width:${(bbs.hp / bbs.maxHp * 100).toFixed(2)}%"></i></div>`
        + (bbs.repairing ? `<div class="fw">Repairing. ${bbs.attackers}/3 attackers on it (small crews' NPC gunners count).</div>` : `<div>${bbs.attackers} attackers on it, repairs stopped.</div>`);
    } else bbHud.hidden = true;
    // You
    if (st.you) {
      youHud.hidden = false;
      const y = st.you;
      youHud.innerHTML = `<div>&gt; You · phase ${y.phase}/4 · ${fmt(y.hp)} / ${fmt(y.maxHp)}</div><div class="track"><i style="width:${(y.hp / y.maxHp * 100).toFixed(2)}%"></i></div>`
        + (y.firewall ? `<div class="fw">FIREWALL UP. It repairs every second until ${y.need} fighters are on it (${y.engaged}/${y.need}).</div>` : `<div>${y.engaged} fighters connected · firewall down.</div>`);
    } else youHud.hidden = true;
  }
  function seaAbilityHud(ship, role, nowMs) {
    const power = d.getStats?.()?.power, id = power?.seaEquipped, a = id && SEA_ABILITIES[id];
    if (!a || role !== "captain") return "";
    const left = Math.max(0, (st.seaReadyAt || 0) - nowMs);
    return `<div class="pill">G · ${a.icon} ${esc(a.name)} ${left > 0 ? `· ${Math.ceil(left / 1000)}s` : "· ready"}</div>`;
  }
  function promptFor(me, dead) {
    if (!st.open || dead) return null;
    if (st.aboard) {
      const ship = st.ships.get(st.aboard);
      if (!ship) return null;
      const moor = MOORINGS.find((m) => Math.hypot(ship.buf.at(-1)?.x - m.moorX, ship.buf.at(-1)?.y - m.moorY) <= HARBOR_RADIUS);
      const captain = st.role === "captain";
      return { text: moor ? (moor.kind === "dock" ? `${moor.name}: ${captain ? "ship menu (unload / stow)" : "ship menu (step ashore)"}` : `${moor.name}: ship menu (go ashore)`) : "Ship menu", act: "ship" };
    }
    const dig = d.getStats?.()?.power?.digSpot;
    if (dig && Math.hypot(me.x - dig.x, me.y - dig.y) <= 60) return { text: "Dig for the Grand Treasure", act: "dig" };
    const stall = nearStall(me.x, me.y);
    if (stall && !isleLocked(stall)) return { text: stall.id === "packs" ? "Spin the Fortune Wheels" : stall.id === "reborn" ? "Open sea ability packs" : "Read the Leaderboards", act: stall.id };
    const dock = nearDock(me.x, me.y);
    if (dock) return { text: `${dock.name}: ships`, act: "dock" };
    const stand = nearMooringStand(me.x, me.y, DOCK_RANGE + 40);
    if (stand) {
      const moored = [...st.ships.values()].some((s) => !s.npc && s.buf.length && Math.hypot(s.buf.at(-1).x - stand.moorX, s.buf.at(-1).y - stand.moorY) <= HARBOR_RADIUS);
      if (moored) return { text: "Board a ship", act: "dock" };
    }
    return null;
  }
  let promptShown = "";
  function updatePrompt(me, dead, blocked) {
    build();
    const p = blocked ? null : promptFor(me, dead);
    const key = p ? p.text : "";
    if (key !== promptShown) { promptShown = key; prompt.hidden = !p; if (p) prompt.querySelector("span").textContent = p.text; }
    st.prompt = p;
  }
  function pressF() {
    const p = st.prompt; if (!p) return false;
    if (p.act === "dig") { d.send({ t: "treasureMap", a: "dig" }); return true; }
    if (p.act === "packs" || p.act === "leaders") { openPanel(p.act); d.send({ t: "stall" }); return true; }
    if (p.act === "reborn") { openPanel("reborn"); d.send({ t: "reborn", a: "state" }); return true; }
    openPanel(p.act === "ship" ? "ship" : "dock"); d.send({ t: "sea", a: "panel" }); return true;
  }
  // SPACE: paddle. Presses are counted locally and sent in small batches (max 4 per message).
  let paddleCount = 0, paddleTimer = 0;
  // Catch fight: Space presses are batched the same way (max 5 per message, one message per 250 ms).
  let reelCount = 0, reelTimer = 0;
  function reelPress() {
    if (!st.fight) return;
    reelCount++; st.fight.local = (st.fight.local || 0) + 1; st.fight.pressAt = performance.now();
    if (!reelTimer) reelTimer = setTimeout(() => { reelTimer = 0; const n = Math.min(5, reelCount); reelCount = 0; if (n) d.send({ t: "reel", n }); }, 250);
  }
  function onKey(e) {
    if (st.fight && e.code === "Space") { e.preventDefault(); if (!e.repeat) reelPress(); return true; }
    if (!st.aboard) return false;
    if (e.code === "KeyG") { e.preventDefault(); if (!e.repeat) d.send({ t: "seaAbility" }); return true; } // v52 sea ability (captain of your own ship)
    if (e.code === "KeyR" || e.code === "KeyT" || e.code === "ShiftLeft" || e.code === "ShiftRight") { // abilities are swapped for ship items aboard
      e.preventDefault();
      if (e.code === "KeyR" && !e.repeat && shipItems(st.ships.get(st.aboard)?.type, st.role).length >= 3) d.setAtk(3);
      return true;
    }
    if (e.code === "Space") {
      e.preventDefault();
      if (st.role === "paddler") {
        paddleCount++;
        if (!paddleTimer) paddleTimer = setTimeout(() => { paddleTimer = 0; const n = Math.min(4, paddleCount); paddleCount = 0; if (n) d.send({ t: "pad", n }); }, 250);
      }
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ panels
  function openPanel(kind) { build(); st.panelKind = kind; panelEl.hidden = false; panelEl.innerHTML = `<h2>Loading… <button class="x" data-close>✕</button></h2>`; wirePanel(); d.panelChanged?.(true); }
  function closePanel() { if (!panelEl) return; st.panelKind = null; panelEl.hidden = true; d.panelChanged?.(false); }
  function isOpen() { return !!panelEl && !panelEl.hidden; }
  function wirePanel() {
    panelEl.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", closePanel));
  }
  function shipPreview(canvas, type) {
    const c = canvas.getContext("2d"), w = canvas.width = 220, h = canvas.height = 100;
    c.fillStyle = "#164f7a"; c.fillRect(0, 0, w, h);
    const def = SHIPS[type], sc = Math.min(1.1, 130 / def.len);
    drawShipBody(c, type, w / 2, h / 2, 0, performance.now(), { scale: sc });
  }
  function renderDockPanel() {
    const m = st.lastPanel; if (!m || !st.panelKind) return;
    const dockName = (MOORINGS.find((x) => x.id === (m.dock || m.stand)) || {}).name || "Harbour";
    let html = "";
    if (m.ship) {
      const s = m.ship, def = SHIPS[s.type];
      html += `<h2>⛵ ${esc(def.name)} <button class="x" data-close>✕</button></h2><div class="sub">Captain ${esc(s.owner)} · You are the ${esc(s.role)} · Hull ${fmt(s.hp)}/${fmt(s.maxHp)}${s.moor ? ` · Moored at ${esc(s.moor.name)}` : " · At sea"}</div>`;
      html += `<h3>Hold</h3><div>🐟 ${fmt(s.hold.fish)} / ${HOLD_FISH_MAX[def.rarity] || 10} fish · ${fmt(s.hold.points)} points · ${fmt(s.hold.xp)} XP <span class="sub">Gets split between everyone aboard when the captain unloads at a dock (${UNLOAD_COST} pts, or docking ${fmt(DOCK_COST)} pts, taken from the hold first). Each fish goes in the book of whoever caught it. If another ship sinks you first, they take the lot.</span></div>${holdCatchHtml(s.hold.catch, s.hold.exo)}`;
      if (def.fishing) html += `<h3>Catch odds on a ${esc(def.rarity)} boat</h3>${oddsTable(s.type)}<div class="sub">${FISH.length} kinds of fish. Rarer boats catch rarer fish. Legendary and Mythical fish only live in deep water. The rod rests 5 s after every fish.</div>`;
      html += `<h3>Crew (${s.crew.length}/${s.slots.length})</h3><div class="seaCrew">`;
      const roles = def.flexSeats ? ["attacker", "fisher", "paddler", "passenger"] : [...new Set(s.slots.filter((r) => r !== "captain")), "passenger"];
      for (const c of s.crew) {
        html += `<b>${esc(c.name)}</b>`;
        if (s.isOwner && c.role !== "captain") html += `<select data-role="${c.id}">${[...new Set(roles)].map((r) => `<option value="${r}" ${r === c.role ? "selected" : ""}>${r}</option>`).join("")}</select><button data-kick="${c.id}" class="red" ${s.moor ? "" : "disabled"}>Put ashore</button>`;
        else html += `<span>${esc(c.role)}</span><span></span>`;
      }
      html += `</div><div class="sub">Slots: ${def.flexSeats ? "captain + 4 seats that can be any role" : s.slots.join(", ")}. Anyone put ashore early takes their share of the hold, and the fish they caught go in their book.</div>`;
      html += `<h3>Actions</h3><div class="seaRow">`;
      if (s.isOwner) {
        html += `<button data-act="redeem" class="gold" ${s.moor?.kind === "dock" ? "" : "disabled"}>Unload the hold (${UNLOAD_COST} pts)</button>`;
        html += `<button data-act="stow" ${s.moor?.kind === "dock" ? "" : "disabled"}>Dock & go ashore (${fmt(DOCK_COST)} pts)</button>`;
        html += `<button data-act="lock">${s.open ? "🔓 Boarding open" : "🔒 Boarding locked"}</button>`;
        if (s.moor && s.moor.kind === "island") html += `<button data-act="leave">Go ashore (ship waits here)</button>`;
      } else html += `<button data-act="leave" ${s.moor ? "" : "disabled"}>Step ashore</button>`;
      html += `</div>`;
      if (!s.moor) html += `<div class="sub" style="margin-top:6px">Sail into one of the four main docks to unload or stow. At an island dock you can go ashore and the ship waits for you.</div>`;
    } else {
      // v50 tidy layout: one header line with balances, a segmented tab bar, then ONE thing per tab.
      html += `<div class="dockHead"><h2>⚓ ${esc(dockName)}</h2><div class="chips">${m.dock ? `<span title="Points">💰 ${fmt(d.getPoints())}</span><span title="Doubloons (from treasure chests)">🪙 ${fmt(m.doubloons)}</span><span title="Map fragments">🗺️ ${m.mapFragments}/${MAP_FRAGMENTS_NEEDED}</span>` : ""}</div><button class="x" data-close aria-label="Close">✕</button></div>`;
      if (!m.open) html += `<div class="sub">The sea hasn't been revealed yet.</div>`;
      if (m.dock) html += `<div class="seg">${[["harbour", "Ships"], ["shipwright", "Shipwright"], ["cosmetics", "Style"], ["treasure", "Treasure"], ["fishbook", "Fish book"]].map(([k, l]) => `<button data-tab="${k}" class="${st.dockTab === k ? "on" : ""}">${l}</button>`).join("")}</div>`;
      if (m.dock && st.dockTab !== "harbour") html += dockSubTab(m);
      else if (m.dock) {
        html += `<div class="rollBar"><button data-act="roll" class="gold">🎲 Roll a ship · ${fmt(m.cost)} pts</button>
          <span class="odds"><i style="color:${RARITY_COLOR.common}">65.8%</i> common · <i style="color:${RARITY_COLOR.rare}">28%</i> rare · <i style="color:${RARITY_COLOR.legendary}">5%</i> legendary · <i style="color:${RARITY_COLOR.mythical}">1%</i> mythical · <i style="color:${RARITY_COLOR.exotic}">0.2%</i> exotic</span></div>`;
        html += `<div class="listHead">Your harbour <span>${m.ships.length}</span></div>`;
        if (!m.ships.length) html += `<div class="empty">No ships yet. Roll one above. A ship that sinks is gone for good.</div>`;
        else {
          if (m.deployed) html += `<div class="hint2">One of your ships is out without you. Launching calls it home first, and anything left in its hold is lost.</div>`;
          html += `<div class="shipList">`;
          for (const s of m.ships) {
            const def = SHIPS[s.type]; if (!def) continue;
            const deployed = m.deployed === s.id, ups = Object.values(s.up || {}).reduce((a, b) => a + b, 0);
            html += `<div class="shipRow" title="${esc(def.blurb)}"><canvas data-preview="${s.type}" width="220" height="100"></canvas>
              <div class="meta">${st.renaming === s.id
                ? `<span class="renameRow"><input data-rename-input maxlength="18" placeholder="Name this ship" value="${esc(s.name || "")}"><button data-rename-save="${s.id}" class="mini">Save</button><button data-rename-cancel class="mini ghostBtn">✕</button></span>`
                : `<b style="color:${RARITY_COLOR[def.rarity]}">${esc(shipLabel(m.ships, s))} <button class="pen" data-rename="${s.id}" title="Name this ship">✏️</button>${deployed ? "" : `<button class="pen" data-scrap="${s.id}" title="Delete this ship">🗑</button>`}</b>`}<small>${s.name ? `${esc(def.name)} · ` : ""}${def.rarity === "chest" ? "chest-only" : def.rarity} · hull ${fmt(Math.round(def.hp * (1 + 0.1 * (s.up?.hull || 0))))} · ${def.slots.length} crew${ups ? ` · <span class="pips">${"●".repeat(ups)}</span>` : ""}${s.dmg ? ` · <span style="color:#ff9b7a">🔧 ${fmt(s.dmg)} HP damage</span>` : ""}</small></div>
              <button data-deploy="${s.id}" ${m.deployed && !deployed ? `title="Your ship that's out gets called home first"` : ""}>${deployed ? "Bring it here" : `Launch (${fmt(SAIL_COST)} pts)`}</button></div>`;
          }
          html += `</div>`;
        }
        html += `<div class="slimAd">🎡 <b>Fortune Wheels on Fortune Isle</b>: up to 1,000 pts a slot or ×10 your XP. Follow the golden beacon north-west.</div>`;
      }
      if (m.moored?.length) {
        html += `<div class="listHead">Moored here</div><div class="shipList">`;
        for (const s of m.moored) { const def = SHIPS[s.type]; html += `<div class="shipRow"><canvas data-preview="${s.type}" width="220" height="100"></canvas><div class="meta"><b>${esc(s.owner)}'s ${esc(def.name)}</b><small>${s.crew}/${s.slots} aboard</small></div><button data-board="${s.id}" ${s.open && s.crew < s.slots ? "" : "disabled"}>${s.open ? "Board" : "Locked"}</button></div>`; }
        html += `</div>`;
      }
      if (m.combatMs > 0) html += `<div class="seaMsg">⚔ You're in combat. You can launch or dock once it ends.</div>`;
    }
    html += `<div class="seaMsg"></div>`;
    panelEl.innerHTML = html;
    wirePanel();
    panelEl.querySelectorAll("canvas[data-preview]").forEach((c) => shipPreview(c, c.dataset.preview));
    panelEl.querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", () => {
      const a = b.dataset.act;
      if (a === "lock") d.send({ t: "sea", a: "lock", on: !!m.ship?.open });
      else d.send({ t: "sea", a });
      if (a === "stow" || a === "leave") closePanel();
    }));
    panelEl.querySelectorAll("[data-deploy]").forEach((b) => b.addEventListener("click", () => { d.send({ t: "sea", a: "deploy", inv: b.dataset.deploy }); }));
    panelEl.querySelectorAll("[data-scrap]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      const s = (st.lastPanel?.ships || []).find((x) => x.id === b.dataset.scrap), label = s ? shipLabel(st.lastPanel.ships, s) : "this ship";
      if (window.confirm(`Delete ${label} for good?\n\nThis can't be undone.`)) d.send({ t: "sea", a: "scrap", inv: b.dataset.scrap });
    }));
    panelEl.querySelectorAll("[data-rename]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); st.renaming = b.dataset.rename; renderDockPanel(); const i = panelEl.querySelector("[data-rename-input]"); i?.focus(); i?.select(); }));
    panelEl.querySelector("[data-rename-cancel]")?.addEventListener("click", () => { st.renaming = null; renderDockPanel(); });
    const saveName = () => { const i = panelEl.querySelector("[data-rename-input]"), b = panelEl.querySelector("[data-rename-save]"); if (!i || !b) return; d.send({ t: "sea", a: "name", inv: b.dataset.renameSave, name: i.value }); st.renaming = null; };
    panelEl.querySelector("[data-rename-save]")?.addEventListener("click", saveName);
    panelEl.querySelector("[data-rename-input]")?.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") saveName(); if (e.key === "Escape") { st.renaming = null; renderDockPanel(); } });
    panelEl.querySelectorAll("[data-board]").forEach((b) => b.addEventListener("click", () => { d.send({ t: "sea", a: "board", ship: Number(b.dataset.board) }); }));
    panelEl.querySelectorAll("[data-role]").forEach((sel) => sel.addEventListener("change", () => d.send({ t: "sea", a: "role", pid: Number(sel.dataset.role), role: sel.value })));
    panelEl.querySelectorAll("[data-kick]").forEach((b) => b.addEventListener("click", () => d.send({ t: "sea", a: "kick", pid: Number(b.dataset.kick) })));
    const refresh = () => setTimeout(() => d.send({ t: "sea", a: "panel" }), 120);
    panelEl.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { st.dockTab = b.dataset.tab; renderDockPanel(); }));
    panelEl.querySelectorAll("[data-booktier]").forEach((b) => b.addEventListener("click", () => { st.bookTier = Number(b.dataset.booktier); renderDockPanel(); }));
    panelEl.querySelector("[data-pick]")?.addEventListener("change", (e) => { st.picked = e.target.value; renderDockPanel(); });
    panelEl.querySelectorAll("[data-up]").forEach((b) => b.addEventListener("click", () => { d.send({ t: "shipwright", inv: st.picked, stat: b.dataset.up }); refresh(); }));
    panelEl.querySelectorAll("[data-repair]").forEach((b) => b.addEventListener("click", () => { d.send({ t: "shipRepair", inv: b.dataset.repair }); refresh(); }));
    panelEl.querySelectorAll("[data-cos]").forEach((sel) => sel.addEventListener("change", () => { d.send({ t: "shipCos", inv: st.picked, slot: sel.dataset.cos, id: sel.value || null }); refresh(); }));
    panelEl.querySelectorAll("[data-map]").forEach((b) => b.addEventListener("click", () => { d.send({ t: "treasureMap", a: b.dataset.map }); refresh(); }));
    panelEl.querySelectorAll("canvas[data-cospreview]").forEach((c) => {
      const pick = (m.ships || []).find((x) => x.id === st.picked); const g = c.getContext("2d"); c.width = 480; c.height = 96;
      g.fillStyle = "#164f7a"; g.fillRect(0, 0, 480, 96);
      drawShipBody(g, c.dataset.cospreview, 270, 48, 0, performance.now(), { scale: Math.min(1.2, 170 / (SHIPS[c.dataset.cospreview]?.len || 80)), speed: 150, cos: pick?.cos });
    });
  }
  // Shipwright / Cosmetics / Treasure tabs at a dock.
  // "Pirate Ship #2" when you own more than one of the same type, so copies can be told apart.
  function shipLabel(list, x) {
    if (x.name) return `“${x.name}”`;
    const name = SHIPS[x.type]?.name || x.type, same = (list || []).filter((y) => y.type === x.type);
    return same.length > 1 ? `${name} #${same.indexOf(x) + 1}` : name;
  }
  // What's in the hold, best first (from the ship panel). New species for you are marked.
  // The Murk clock: two minutes out on the water, then the hull rots until you've stood on land for 10 seconds.
  function drawMurkClock() {
    const m = st.murk;
    if (!m) { if (!murkHud.hidden) murkHud.hidden = true; return; }
    const el = performance.now() - m.at, fmtS = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
    let text, pct, col;
    if (st.aboard) {
      const ms = m.ms + el, left = m.limit - ms;
      if (left > 0) { text = `🌫 Murk air · ${fmtS(left)} until your hull starts to rot`; pct = left / m.limit; col = left < 30000 ? "#f2c230" : "#5fd3b5"; }
      else { text = "🌫 The Murk is rotting your hull! Dock and stand on land for 10 s."; pct = 1; col = "#e5483d"; }
    } else {
      const land = Math.min(m.reset, m.land + el);
      text = `🌫 Getting your breath back on land · ${Math.max(0, Math.ceil((m.reset - land) / 1000))} s`; pct = land / m.reset; col = "#8fd0ff";
    }
    murkHud.hidden = false; murkHud.style.borderColor = col;
    murkHud.innerHTML = `<div>${text}</div><div class="track"><i style="width:${Math.round(pct * 100)}%;background:${col}"></i></div>`;
  }
  // The catch fight box: a reel meter to fill before time runs out. It eases (no flashing).
  function drawFight() {
    const f = st.fight;
    if (!f) { if (!fightHud.hidden) fightHud.hidden = true; return; }
    const el = (performance.now() - f.at) / 1000, pulling = Math.max(0, (performance.now() - Math.max(f.at, (f.began || 0) + CATCH_FIGHT.graceMs)) / 1000);
    const meter = Math.max(0, Math.min(CATCH_FIGHT.win, f.meter + (f.local || 0) * CATCH_FIGHT.perPress - f.pull * pulling));
    const left = Math.max(0, f.ms - el * 1000), pct = Math.round(meter / CATCH_FIGHT.win * 100);
    const exo = f.kind === "exotic", col = exo ? EXOTIC_TIER.color : FISH_TIERS[5].color;
    const pressed = f.pressAt && performance.now() - f.pressAt < 120;
    if (!fightHud._built) {
      fightHud._built = true;
      fightHud.innerHTML = `<b class="ft"></b><div class="track"><i></i></div><div class="row"><span class="tm"></span><span class="hint"></span></div>`;
    }
    fightHud.hidden = false;
    fightHud.style.borderColor = col;
    fightHud.classList.toggle("press", !!pressed);
    fightHud.querySelector(".ft").textContent = exo ? "Something huge is on the line!" : "A big one is on the line!";
    fightHud.querySelector(".ft").style.color = col;
    const bar = fightHud.querySelector(".track i"); bar.style.width = pct + "%"; bar.style.background = `linear-gradient(90deg, ${col}88, ${col})`;
    fightHud.querySelector(".tm").textContent = `${(left / 1000).toFixed(1)} s`;
    fightHud.querySelector(".hint").innerHTML = coarse ? "TAP HERE FAST to reel it in" : "Mash <kbd>SPACE</kbd> to reel it in";
  }
  function holdCatchHtml(c, exo) {
    const ids = Object.keys(c || {}).map(Number).filter((i) => FISH[i]);
    const exoHtml = EXOTIC_FISH.filter((f) => exo?.[f.id] > 0).map((f) => `<span class="holdFish" style="border-color:${EXOTIC_TIER.color}"><b style="color:${EXOTIC_TIER.color}">${f.emoji} Exotic ${esc(f.name)}</b>${exo[f.id] > 1 ? ` ×${exo[f.id]}` : ""}</span>`).join("");
    if (!ids.length) return exoHtml ? `<div class="holdFishList">${exoHtml}</div>` : "";
    const book = d.getStats?.()?.power?.fishBook || [];
    ids.sort((a, b) => FISH[b].tier - FISH[a].tier || FISH[b].pts - FISH[a].pts);
    const shown = ids.slice(0, 12).map((i) => { const f = FISH[i], t = FISH_TIERS[f.tier]; return `<span class="holdFish" style="border-color:${t.color}88">${f.emoji} <b style="color:${t.color}">${esc(f.name)}</b>${c[i] > 1 ? ` ×${fmt(c[i])}` : ""}${book[i] > 0 ? "" : ` <small>new</small>`}</span>`; }).join("");
    return `<div class="holdFishList">${exoHtml}${shown}${ids.length > 12 ? `<small>and ${ids.length - 12} more kinds</small>` : ""}</div>`;
  }
  // v50 Fish book: every fish you've brought home, one page per rarity (tabs).
  const zoneText = (z) => z === "deep" ? "deep water" : z === "shallow" ? "near the island" : z === "murky" ? "the Murk" : z === "murkyDeep" ? "the deep murk" : "anywhere";
  function fishBookHtml() {
    const pw = d.getStats?.()?.power || {}, book = Array.isArray(pw.fishBook) ? pw.fishBook : [], pages = Number(pw.fishPages) || 0;
    const caught = FISH.filter((_, i) => book[i] > 0).length;
    const tierFish = FISH_TIERS.map((_, ti) => FISH.map((f, i) => [f, i]).filter(([f]) => f.tier === ti).sort((a, b) => a[0].pts - b[0].pts));
    if (!Number.isInteger(st.bookTier)) { const open = tierFish.findIndex((list) => list.some(([, i]) => !(book[i] > 0))); st.bookTier = open < 0 ? 0 : open; }
    const ti = st.bookTier;
    if (ti === FISH_TIERS.length) return exoticPageHtml(pw, caught, pages, tierFish);
    const t = FISH_TIERS[ti], done = (pages >> ti) & 1, r = FISH_BOOK_REWARDS[ti], fish = tierFish[ti];
    const got = fish.filter(([, i]) => book[i] > 0).length;
    let h = `<div class="hint2">Fish go in your book when your hold is unloaded at a dock, so a ship that sinks you on the way home gets them instead. Catch every fish of a rarity to finish that page. Each page pays once, and filling the whole book pays a bonus.</div>
      <div class="listHead" style="margin-top:8px"><b>📖 ${caught} / ${FISH.length} caught</b><small>${(pages >> FISH_TIERS.length) & 1 ? "Book complete ✓" : `Whole book: +${fmt(FISH_BOOK_COMPLETE.points)} pts, 🪙 ${FISH_BOOK_COMPLETE.doubloons}`}</small></div>
      ${bookTabsHtml(pw, book, pages, tierFish, ti)}
      <div class="listHead" style="margin-top:6px"><b style="color:${t.color}">${t.name} · ${got} / ${fish.length}</b><small>${done ? "Page complete ✓" : `Finish it: +${fmt(r.points)} pts, +${fmt(r.xp)} XP${r.doubloons ? `, 🪙 ${r.doubloons}` : ""}`}</small></div><div class="fishGrid">`;
    for (const [f, i] of fish) {
      const n = book[i] || 0;
      h += n ? `<div class="fishCell" style="border-color:${t.color}66"><span class="fe">${f.emoji}</span><b>${esc(f.name)}</b><small>×${fmt(n)} · ${zoneText(f.zone)}</small></div>`
        : `<div class="fishCell unknown"><span class="fe">❔</span><b>???</b><small>${zoneText(f.zone)}</small></div>`;
    }
    return h + `</div>`;
  }
  function bookTabsHtml(pw, book, pages, tierFish, ti) {
    const exoN = EXOTIC_FISH.filter((f) => pw.exotics?.[f.id] > 0).length, X = FISH_TIERS.length;
    return `<div class="seg bookTabs">${FISH_TIERS.map((x, k) => { const n = tierFish[k].filter(([, i]) => book[i] > 0).length; return `<button data-booktier="${k}" class="${k === ti ? "on" : ""}" style="color:${x.color}">${x.name} <small>${n}/${tierFish[k].length}${(pages >> k) & 1 ? " ✓" : ""}</small></button>`; }).join("")}`
      + `<button data-booktier="${X}" class="${ti === X ? "on" : ""}" style="color:${EXOTIC_TIER.color}">${EXOTIC_TIER.name} <small>${exoN}/${EXOTIC_FISH.length}${pw.exoticsDone ? " ✓" : ""}</small></button></div>`;
  }
  // Exotic fish: their own collection, not part of the 200-fish book.
  function exoticPageHtml(pw, caught, pages, tierFish) {
    const col = pw.exotics || {}, got = EXOTIC_FISH.filter((f) => col[f.id] > 0).length, c = EXOTIC_TIER.color;
    let h = `<div class="hint2">Exotic fish are rarer than Mythical and have their own collection. Each one you bring home to a dock is worth ${fmt(EXOTIC_REWARD.points)} points and ${fmt(EXOTIC_REWARD.xp)} XP. Three are only ever caught on a rod at sea, and you'll have to fight them in. Two only turn up in the hold of an NPC fishing boat. The last one is only caught on a rod in the deep murk, out west in the Murk, and it fights the hardest. Whichever one you have, if someone sinks you before you dock, it's theirs.</div>
      <div class="listHead" style="margin-top:8px"><b>📖 ${caught} / ${FISH.length} caught</b><small>${(pages >> FISH_TIERS.length) & 1 ? "Book complete ✓" : `Whole book: +${fmt(FISH_BOOK_COMPLETE.points)} pts, 🪙 ${FISH_BOOK_COMPLETE.doubloons}`}</small></div>
      ${bookTabsHtml(pw, Array.isArray(pw.fishBook) ? pw.fishBook : [], pages, tierFish, FISH_TIERS.length)}
      <div class="listHead" style="margin-top:6px"><b style="color:${c}">${EXOTIC_TIER.name} · ${got} / ${EXOTIC_FISH.length}</b><small>${pw.exoticsDone ? "Collection complete ✓" : `All ${EXOTIC_FISH.length}: +${fmt(EXOTIC_COLLECTION.points)} pts, +${fmt(EXOTIC_COLLECTION.xp)} XP`}</small></div><div class="fishGrid">`;
    for (const f of EXOTIC_FISH) {
      const n = col[f.id] || 0, where = f.from === "rod" ? "caught on a rod" : f.from === "murky" ? "rod, deep murk" : "NPC fishing boats";
      h += n ? `<div class="fishCell" style="border-color:${c}"><span class="fe">${f.emoji}</span><b style="color:${c}">${esc(f.name)}</b><small>×${fmt(n)} · ${where}</small></div>`
        : `<div class="fishCell unknown"><span class="fe">❔</span><b>???</b><small>${where}</small></div>`;
    }
    return h + `</div>`;
  }
  function dockSubTab(m) {
    if (st.dockTab === "fishbook") return fishBookHtml();
    const ships = m.ships || [];
    if (!ships.length && st.dockTab !== "treasure") return `<div class="empty">Roll a ship first.</div>`;
    if (!ships.some((x) => x.id === st.picked)) st.picked = ships[0]?.id || null;
    const pick = ships.find((x) => x.id === st.picked);
    const picker = `<label class="pickRow"><span>Ship</span><select data-pick>${ships.map((x) => `<option value="${x.id}" ${x.id === st.picked ? "selected" : ""}>${esc(shipLabel(ships, x))}${Object.values(x.up || {}).some(Boolean) ? ` (${Object.values(x.up).reduce((a, b) => a + b, 0)} upgrades)` : ""}${m.deployed === x.id ? " (at sea)" : ""}</option>`).join("")}</select></label>`;
    if (st.dockTab === "shipwright") {
      let h = picker + `<div class="shipList" style="max-height:none">`;
      for (const [k, u] of Object.entries(SHIP_UPGRADES)) {
        const lv = pick?.up?.[k] || 0, cost = SHIP_UPGRADE_COST[lv];
        h += `<div class="upCard"><span class="ic">${u.icon}</span><div class="meta"><b>${u.name}</b><small>${u.per} per level</small></div><span class="pips">${"●".repeat(lv)}<i>${"●".repeat(3 - lv)}</i></span>
          <button data-up="${k}" ${cost === undefined || m.doubloons < cost || m.deployed === st.picked ? "disabled" : ""}>${cost === undefined ? "Maxed" : `🪙 ${cost}`}</button></div>`;
      }
      if (pick) { // v51: hull damage stays on a ship between trips; the Shipwright patches it up for points
        const dmg = pick.dmg || 0, cost = dmg * REPAIR_PTS_PER_HP;
        h += `<div class="upCard"><span class="ic">🔧</span><div class="meta"><b>Repair hull</b><small>${dmg ? `${fmt(dmg)} HP of damage · ${REPAIR_PTS_PER_HP} pts per HP (${fmt(cost)} pts to fix it all)` : "No damage"}</small></div><span></span>
          <button data-repair="${pick.id}" ${!dmg || m.deployed === st.picked ? "disabled" : ""}>${dmg ? `${fmt(cost)} pts` : "Fine"}</button></div>`;
      }
      h += `</div><div class="hint2">${m.deployed === st.picked ? "Stow this ship before the Shipwright can work on it." : "Upgrades stay with this ship, even if you trade it. Damage stays too until it's repaired (if you can't pay for all of it, it fixes what you can afford)."}</div>`;
      return h;
    }
    if (st.dockTab === "cosmetics") {
      let h = picker;
      if (pick) h += `<canvas data-cospreview="${pick.type}" class="cosPreview"></canvas>`;
      h += `<div class="shipList" style="max-height:none">`;
      for (const slot of ["sail", "flag", "wake"]) {
        const owned = Object.entries(m.shipCos || {}).filter(([id, n]) => n > 0 && SHIP_COSMETICS[id]?.slot === slot);
        h += `<div class="upCard"><span class="ic">${slot === "sail" ? "⛵" : slot === "flag" ? "🚩" : "🌊"}</span><div class="meta"><b>${slot === "sail" ? "Sails" : slot === "flag" ? "Flag" : "Wake"}</b><small>${owned.length} owned</small></div><span></span>
          <select data-cos="${slot}" ${owned.length ? "" : "disabled"}><option value="">Default</option>${owned.map(([id, n]) => `<option value="${id}" ${pick?.cos?.[slot] === id ? "selected" : ""}>${esc(SHIP_COSMETICS[id].name)}${n > 1 ? ` ×${n}` : ""}</option>`).join("")}</select></div>`;
      }
      h += `</div><div class="hint2">Sails, flags and wakes only come from treasure chests.</div>`;
      return h;
    }
    // treasure
    const tiers = Object.values(CHEST_TIERS).map((t) => `<div class="tierCard" style="border-color:${t.color}55"><b style="color:${t.color}">${t.name.replace(" Chest", "")}</b><span>${Math.round(t.chance * 100)}%</span><small>🪙 ${t.doubloons[0]}–${t.doubloons[1]}</small></div>`).join("");
    const ready = m.mapFragments >= MAP_FRAGMENTS_NEEDED && !m.digSpot;
    return `<div class="tierRow">${tiers}</div>
      <div class="hint2" style="margin-top:8px">One chest every 5 min in the very deep sea. Sail over it, unload at a dock. A <b style="color:${CHEST_TIERS.cursed.color}">Cursed</b> chest puts you on everyone's chart until you dock.</div>
      <div class="upCard" style="margin-top:12px"><span class="ic">🗺️</span><div class="meta"><b>Map fragments ${m.mapFragments}/${MAP_FRAGMENTS_NEEDED}</b><small>${m.digSpot ? `✖ Dig spot on ${esc(m.digSpot.isle)} (press F on the X)` : `Grand Treasure: 🪙 ${GRAND_TREASURE.doubloons}, ${fmt(GRAND_TREASURE.points)} pts and a chest-only ship`}</small></div><span></span>
        <button data-map="read" class="gold" ${ready ? "" : "disabled"}>Read map</button></div>
      <div class="listHead" style="margin-top:14px"><b>☠ Blackbeard's items</b><small>spend them in Power Plaza, Ship upgrades tab</small></div>
      <div class="shipList" style="max-height:none">${Object.entries(BB_ITEMS).map(([k, it]) => { const pw = d.getStats?.()?.power || {}, have = pw.blackbeard?.[k] || 0, lvl = pw.bbUp?.[k] || 0;
        return `<div class="upCard" style="${have || lvl ? "" : "opacity:.55"}"><span class="ic">${it.icon}</span><div class="meta"><b>${esc(it.name)} × ${have}</b><small>${esc(it.upgrade)} level ${lvl}/3 · ${esc(it.effect)}</small></div><span></span><span class="pips">${lvl ? "☠".repeat(lvl) : "—"}</span></div>`; }).join("")}</div>
      <div class="hint2">Sink Blackbeard's Ship (it takes 3 attackers; a ship with fewer than 3 players gets an NPC gunner), then the captain has to bring the bounty back to a dock.</div>`;
  }
  function showChest(m) {
    build(); st.panelKind = "chest"; panelEl.hidden = false; d.panelChanged?.(true);
    const t = CHEST_TIERS[m.tier] || CHEST_TIERS.wooden;
    const lines = [`🪙 <b>${m.doubloons}</b> doubloons${m.captain ? ` (your share)` : ""}`];
    if (m.cosmetic) lines.push(`✨ <b>${esc(SHIP_COSMETICS[m.cosmetic]?.name)}</b> (fit it in a dock's Cosmetics tab)`);
    if (m.ship) lines.push(`⛵ <b style="color:${RARITY_COLOR.chest}">${esc(SHIPS[m.ship]?.name)}</b>, a chest-only ship! It's in your harbour.`);
    if (m.fragment) lines.push(`🗺️ <b>A map fragment!</b> Collect ${MAP_FRAGMENTS_NEEDED} for the Grand Treasure.`);
    panelEl.innerHTML = `<div class="shipRollCard"><h2 style="justify-content:center;color:${t.color}">💰 ${t.name} opened!</h2><div style="text-align:left;line-height:1.9">${lines.join("<br>")}</div>
      <div class="seaRow" style="justify-content:center;margin-top:10px"><button data-close class="gold">Nice</button></div></div>`;
    wirePanel();
  }
  function showGrand(m) {
    build(); st.panelKind = "chest"; panelEl.hidden = false; d.panelChanged?.(true);
    panelEl.innerHTML = `<div class="shipRollCard"><h2 style="justify-content:center;color:#ffd166">🏴‍☠️ THE GRAND TREASURE</h2><div style="line-height:1.9">🪙 <b>${m.doubloons}</b> doubloons<br>💰 <b>${fmt(m.points)}</b> points<br>⛵ <b style="color:${RARITY_COLOR.chest}">${esc(SHIPS[m.ship]?.name)}</b></div>
      <div class="seaRow" style="justify-content:center;margin-top:10px"><button data-close class="gold">Legendary</button></div></div>`;
    wirePanel();
  }
  function showRoll(m) {
    build(); st.panelKind = "roll"; panelEl.hidden = false; d.panelChanged?.(true);
    const def = SHIPS[m.type];
    panelEl.innerHTML = `<div class="shipRollCard"><h2 style="justify-content:center">Rolling…</h2><canvas></canvas><div class="rar"></div><p class="sub"></p><div class="seaRow" style="justify-content:center"><button data-again class="gold">Back to the dock</button></div></div>`;
    const c = panelEl.querySelector("canvas"), title = panelEl.querySelector("h2"), rar = panelEl.querySelector(".rar"), sub = panelEl.querySelector("p");
    const order = SHIP_TYPE_LIST; let i = 0; const t0 = performance.now();
    const spin = () => { // decelerating reel through the ship types, landing on the real result
      const el = performance.now() - t0;
      if (el < 1800) { shipPreview(c, order[i++ % order.length]); setTimeout(spin, 60 + el / 12); return; }
      shipPreview(c, m.type); title.textContent = def.name; rar.textContent = def.rarity.toUpperCase(); rar.style.color = RARITY_COLOR[def.rarity]; sub.textContent = def.blurb;
    };
    spin();
    panelEl.querySelector("[data-again]").addEventListener("click", () => { openPanel("dock"); d.send({ t: "sea", a: "panel" }); });
  }

  // ---- Fortune Wheels (the Pack Stall): two roulette wheels, points and XP, one each for the whole server
  // ------------------------------------------------------------------ v52 Reborn Isle
  function isleLocked(isle) { return !!isle?.rebirth && (Number(d.getStats?.()?.power?.rebirths) || 0) < isle.rebirth; }
  function renderReborn() {
    const m = st.seaPacks; if (!m || st.panelKind !== "reborn") return;
    const owned = m.owned || {}, opened = m.opened || [], totalW = Object.values(SEA_RARITY_WEIGHTS).reduce((a, b) => a + b, 0);
    const canPay = (m.doubloons || 0) >= SEA_PACK_COST.doubloons && (m.points || 0) >= SEA_PACK_COST.points;
    const got = st.seaPackGot && performance.now() - st.seaPackGot.at < 20000 ? st.seaPackGot : null;
    let html = `<h2>🌊 Sea Ability Stall <button class="x" data-close>✕</button></h2>
      <div class="sub">Each pack can be opened once a day for ${SEA_PACK_COST.doubloons} doubloons and ${fmt(SEA_PACK_COST.points)} points. You can equip one sea ability. Press G to use it while you captain your own ship.</div>
      <div class="sub">You have ${fmt(m.doubloons || 0)} doubloons and ${fmt(m.points || 0)} points.</div>`;
    if (got) { const a = SEA_ABILITIES[got.got]; html += `<div class="seaMsg" style="border-color:${RARITY_COLOR[a.rarity]}">${a.icon} You got <b style="color:${RARITY_COLOR[a.rarity]}">${esc(a.name)}</b> (${a.rarity}). ${esc(a.desc)}</div>`; }
    html += `<div class="seaPackGrid">`;
    for (const [id, pack] of Object.entries(SEA_PACKS)) {
      const done = opened.includes(id);
      html += `<div class="seaPackCard"><h3>${pack.icon} ${esc(pack.name)}</h3>`;
      for (const aid of pack.abilities) {
        const a = SEA_ABILITIES[aid], pct = Math.round(SEA_RARITY_WEIGHTS[a.rarity] / totalW * 1000) / 10;
        html += `<div class="seaAbRow"><span>${a.icon}</span><div><b style="color:${RARITY_COLOR[a.rarity]}">${esc(a.name)}</b> <small>${a.rarity} · ${pct}% · ${Math.round(a.cooldown / 1000)}s</small><br><small>${esc(a.desc)}</small></div>${owned[aid] ? `<em>×${owned[aid]}</em>` : ""}</div>`;
      }
      html += done ? `<button disabled>Opened today</button>` : `<button data-seapack="${id}" ${canPay ? "" : "disabled"}>Open · ${SEA_PACK_COST.doubloons} 🪙 + ${fmt(SEA_PACK_COST.points)} pts</button>`;
      html += `</div>`;
    }
    html += `</div><h3>Your sea abilities</h3>`;
    const mine = SEA_ABILITY_IDS.filter((id) => owned[id] > 0);
    if (!mine.length) html += `<div class="sub">None yet. Open a pack.</div>`;
    else html += `<div class="seaCrew">` + mine.map((id) => { const a = SEA_ABILITIES[id], on = m.equipped === id; return `<b>${a.icon} ${esc(a.name)}</b><span class="sub">${a.rarity}</span><button data-seaequip="${on ? "" : id}" class="${on ? "" : "green"}">${on ? "Unequip" : "Equip"}</button>`; }).join("") + `</div>`;
    panelEl.innerHTML = html;
    wirePanel();
    panelEl.querySelectorAll("[data-seapack]").forEach((b) => b.addEventListener("click", () => { b.disabled = true; d.send({ t: "reborn", a: "open", pack: b.dataset.seapack }); }));
    panelEl.querySelectorAll("[data-seaequip]").forEach((b) => b.addEventListener("click", () => d.send({ t: "reborn", a: "equip", id: b.dataset.seaequip || null })));
  }
  function renderPacks() {
    const m = st.packState; if (!m || st.panelKind !== "packs") return;
    const kind = st.wheelTab === "levels" ? "levels" : "points", r = m[kind];
    wheels.setOdds("points", m.points?.odds); wheels.setOdds("levels", m.levels?.odds);
    const xp = kind === "levels";
    const odds = r.odds.map(([v, p]) => `<span class="wheelChip"><i style="background:${wheels.wheelColor(kind, v)}"></i>${wheels.wheelLabel(kind, v)}${xp ? "" : " pts"} <small>${+(p * 100).toFixed(1)}%</small></span>`).join("");
    const hist = (r.history || []).slice().reverse().map((v) => `<span class="wheelPast" style="background:${wheels.wheelColor(kind, v)}">${wheels.wheelLabel(kind, v)}</span>`).join("") || `<small class="sub">No spins yet.</small>`;
    const stake = xp ? (r.stake ? `${fmt(r.stake)} XP on the wheel` : "nothing on the wheel") : (r.mine ? `${fmt(r.stake)} pts on the wheel` : "nothing on the wheel");
    const every = Math.round((r.everyMs || (xp ? 30000 : 15000)) / 1000);
    panelEl.innerHTML = `<h2>🎡 Fortune Wheels <button class="x" data-close>✕</button></h2>
      <div class="wheelTabs"><button data-wtab="points" class="${xp ? "" : "on"}">💰 Points Wheel</button><button data-wtab="levels" class="${xp ? "on" : ""}">✨ XP Wheel</button></div>
      <div class="wheelBody">
        <div class="wheelStage"><canvas class="wheelCanvas" width="400" height="400"></canvas><div class="wheelHub"><b data-wcount>…</b><small>sec</small></div></div>
        <div class="wheelSide">
          <div class="wheelHead">${xp ? "✨ XP Wheel" : "💰 Points Wheel"}</div>
          <div class="sub">${xp
            ? `Each slot stakes one of your levels' worth of XP (about <b>${fmt(m.levelXp || 0)} XP</b> at level ${m.level}). Whatever it lands on multiplies your stake: ×2 doubles your XP.`
            : `100 pts a slot. Whatever it lands on, every slot in the round wins that much.`} One spin for the whole server every <b>${every} s</b>.</div>
          <div class="wheelStats"><div><small>This round</small><b>${r.total} / ${r.max} slots</b></div><div><small>Yours</small><b>${r.mine} slot${r.mine === 1 ? "" : "s"}</b></div><div><small>Riding on it</small><b>${stake}</b></div></div>
          <div class="wheelBuy">${[1, 5, 10, 25].map((n) => `<button data-buy="${kind}" data-n="${n}" ${r.total + n > r.max ? "disabled" : ""}>+${n}</button>`).join("")}</div>
          <div class="wheelOdds">${odds}</div>
          <div class="wheelHist"><small>Last spins</small><div>${hist}</div></div>
          <div class="wheelResult" data-wresult></div>
        </div>
      </div>
      <div class="sub" style="margin-top:6px">You have ${fmt(m.balance)} pts and are level ${m.level}.${xp ? " XP slots take whole levels away exactly like an admin removal (bought skill upgrades come back as skill points)." : ""}</div><div class="seaMsg"></div>`;
    wirePanel();
    panelEl.querySelectorAll("[data-buy]").forEach((b) => b.addEventListener("click", () => d.send({ t: "seaPack", kind: b.dataset.buy, n: Number(b.dataset.n) })));
    panelEl.querySelectorAll("[data-wtab]").forEach((b) => b.addEventListener("click", () => { st.wheelTab = b.dataset.wtab; renderPacks(); }));
    st.wheelCountAt = performance.now(); st.wheelLeft = r.total ? r.nextMs : 0; st.wheelTotal = r.total;
    startWheelLoop();
  }
  // Draws the open tab's wheel every frame while the stall is open.
  function startWheelLoop() {
    if (st.wheelLoop) return;
    const frame = () => {
      const canvas = panelEl?.querySelector(".wheelCanvas");
      if (st.panelKind !== "packs" || !canvas || panelEl.hidden) { st.wheelLoop = 0; return; }
      const kind = st.wheelTab === "levels" ? "levels" : "points", c = canvas.getContext("2d"), now = performance.now();
      c.clearRect(0, 0, canvas.width, canvas.height);
      wheels.drawWheel(c, kind, 200, 208, 160, now, true);
      const res = panelEl.querySelector("[data-wresult]"), sp = st.spin?.[kind];
      if (res) {
        if (sp && now < sp.end) res.innerHTML = `<span class="rolling">Spinning…</span>`;
        else if (sp && now < sp.end + 6000) res.innerHTML = `<span class="landed ${sp.value ? "win" : ""}">Landed on <b>${wheels.wheelLabel(kind, sp.value)}${kind === "points" ? " pts" : ""}</b>${sp.value ? "!" : ""}</span>`;
        else res.innerHTML = "";
      }
      st.wheelLoop = requestAnimationFrame(frame);
    };
    st.wheelLoop = requestAnimationFrame(frame);
  }
  setInterval(() => { // the countdown in the middle of the wheel (cheap: only while the stall is open)
    if (st.panelKind !== "packs" || !panelEl) return;
    const kind = st.wheelTab === "levels" ? "levels" : "points";
    // The server sends the real time left twice a second while you're near the island; use that so every
    // player sees the same countdown (and it restarts properly after each roll or when someone else starts it).
    const live = st.packs && performance.now() - st.packs.at < 1500 ? st.packs : null;
    let total = st.wheelTotal || 0, left = (st.wheelLeft || 0) - (performance.now() - (st.wheelCountAt || 0));
    if (live) { const row = live[kind]; total = row[0]; left = row[1] - (performance.now() - live.at); }
    const el = panelEl.querySelector("[data-wcount]");
    if (el) { el.textContent = total ? String(Math.max(0, Math.ceil(left / 1000))) : "—"; el.parentElement.title = total ? "" : "The timer starts when the first slot is bought"; }
  }, 250);
  function onPackRoll(m) {
    // Everyone sees the same spin at the same moment; the result is announced when the wheel stops.
    const spinMs = Number(m.spinMs) || 0, t0 = performance.now();
    (st.spin ||= {})[m.kind] = { start: t0, end: t0 + spinMs, value: m.value, jackpot: !!m.jackpot };
    wheels.spinTo(m.kind, m.value, m.pos, spinMs, t0);
    if (st.panelKind === "packs") { d.sfx?.("riser"); if (spinMs) setTimeout(() => d.sfx?.(m.jackpot ? "victory" : m.value ? "coin" : "click"), spinMs); }
    if (spinMs > 0) return void setTimeout(() => announceRoll(m), spinMs);
    announceRoll(m);
  }
  function announceRoll(m) {
    const label = m.kind === "points" ? `${m.value} points a slot` : `×${m.value}`;
    if (m.jackpot) d.toast(`🌟 Big win on Fortune Isle! The ${m.kind === "points" ? "Points" : "XP"} Wheel just landed on ${label} for ${m.players} player${m.players === 1 ? "" : "s"}. Sail north-west and get in on the next spin!`);
    else d.toast(`🎡 ${m.kind === "points" ? "Points" : "XP"} Wheel landed on ${label} (${m.slots} slots in the round).`);
    if (st.panelKind === "packs") setTimeout(() => { if (st.panelKind === "packs") d.send({ t: "stall" }); }, 2500); // let the result sit for a moment
  }
  function renderLeaderboard(m) {
    build(); st.panelKind = "leaders"; panelEl.hidden = false; d.panelChanged?.(true);
    st.lb = m; st.lbTab ||= "rank";
    const list = (rows, key, show = fmt) => rows.length ? `<ol>${rows.map((r) => `<li><b>${esc(r.name)}</b>: ${show(r[key])}</li>`).join("")}</ol>` : `<div class="sub">Nobody yet.</div>`;
    const H = m.holders || {};
    const holder = (label, v) => `<div><small class="sub">${label}</small><br><b>${v ? esc(v) : "unclaimed"}</b></div>`;
    const tab = (id, label) => `<button data-lbtab="${id}" class="${st.lbTab === id ? "on" : ""}">${label}</button>`;
    let body = "";
    if (st.lbTab === "rank") {
      body = `<div class="seaLB" style="grid-template-columns:1fr 1fr"><div><h3>Highest level</h3>${list(m.level || [], "level")}</div><div><h3>Most rebirths</h3>${list(m.rebirths || [], "rebirths")}</div><div><h3>Most kills</h3>${list(m.kills || [], "kills")}</div><div><h3>Most plundered</h3>${list(m.plunder || [], "plunder")}</div></div>`;
    } else if (st.lbTab === "firsts") {
      const firsts = new Map((m.firsts || []).map(([n, name, at]) => [n, [name, at]]));
      const date = (t) => { try { return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" }); } catch { return ""; } };
      body = `<div class="sub" style="margin-bottom:8px">The first player to complete each milestone quest (every 10th). ${firsts.size} of ${QUEST_TOTAL / 10} claimed so far.</div><div class="qFirsts">`;
      for (let n = 10; n <= QUEST_TOTAL; n += 10) {
        const f = firsts.get(n);
        body += `<div class="${f ? "" : "open"}"><span>${n}</span>${f ? `<b>${esc(f[0])}</b><small>${date(f[1])}</small>` : `<i>unclaimed</i><small></small>`}</div>`;
      }
      body += `</div>`;
    } else {
      body = `<div class="seaHolders">${holder("👑 The Crown", H.crown)}${holder("God Complex", H.godComplex)}${holder("The Dictator", H.dictator)}${holder("The One", H.theOne)}${holder("Sword of Life", H.swordOfLife)}${holder("Sword of Death", H.swordOfDeath)}</div>`;
    }
    panelEl.innerHTML = `<h2>🏆 Leaderboards <button class="x" data-close>✕</button></h2><div class="seg">${tab("rank", "Rankings")}${tab("firsts", "🏁 Quest firsts")}${tab("titles", "Titles")}</div>${body}`;
    wirePanel();
    panelEl.querySelectorAll("[data-lbtab]").forEach((b) => b.addEventListener("click", () => { st.lbTab = b.dataset.lbtab; renderLeaderboard(st.lb); }));
  }
  function showTokenChoice(count) {
    build(); st.panelKind = "token"; panelEl.hidden = false; d.panelChanged?.(true);
    panelEl.innerHTML = `<h2>Choose your Eldritch token <button class="x" data-close>✕</button></h2><div class="sub">You beat You. Pick any one colour${count > 1 ? ` (${count} choices waiting)` : ""}.</div>
      <div class="seaRow" style="margin-top:12px"><button data-tok="green" style="background:#1f6b46">🟢 Green</button><button data-tok="purple" style="background:#5a2f8a">🟣 Purple</button><button data-tok="red" style="background:#7a2430">🔴 Red</button></div><div class="seaMsg"></div>`;
    wirePanel();
    panelEl.querySelectorAll("[data-tok]").forEach((b) => b.addEventListener("click", () => { d.send({ t: "tokenChoice", color: b.dataset.tok }); closePanel(); }));
  }

  // ------------------------------------------------------------------ the reveal
  let overview = null;
  function buildOverview(tiles) {
    const k = 3, c = document.createElement("canvas"); c.width = SEA.w * k; c.height = SEA.h * k;
    const g = c.getContext("2d");
    const col = (t, v) => t === T.WATER ? WATER[v & 3] : t === T.DEEP ? DEEP[v & 3] : t === T.SAND || t === T.PALM || t === T.STALL ? SAND[v & 3] : t === T.PIER ? "#9b6b3f" : t === T.TREE ? "#2f7d32" : t === T.ROCK ? "#8b8d92" : t === T.PATH ? "#c4bdb0" : t === T.ROAD ? "#a98a62" : t === T.BUILDING ? "#b5523b" : t === T.NULL_FLOOR ? "#0d1915" : t === T.ARENA_FLOOR || t === T.ARENA_RING ? "#414b57" : t === T.CAVE_WALL || t === T.CAVE_FLOOR ? "#3f3e45" : "#4f9d4f";
    for (let y = 0; y < SEA.h; y++) for (let x = 0; x < SEA.w; x++) { const i = y * MAP_W + x; g.fillStyle = col(tiles[i], d.variant[i]); g.fillRect(x * k, y * k, k, k); }
    return c;
  }
  function playReveal({ locked = false } = {}) { // locked: straight after the release cinematic, it can't be skipped either
    if (st.revealing) return;
    st.revealing = true;
    overview ||= buildOverview(d.tiles);
    const wrap = document.createElement("div"); wrap.id = "seaReveal";
    wrap.innerHTML = `<canvas></canvas><p>${locked ? "" : "Click to skip"}</p>`; document.body.appendChild(wrap);
    const cv = wrap.querySelector("canvas"), g = cv.getContext("2d");
    const t0 = performance.now(), DUR = 6500;
    let stop = false;
    const end = () => { if (stop) return; stop = true; wrap.remove(); st.revealing = false; d.toast("🌊 The sea is open! Docks wait at the end of the four roads leading out of the island."); };
    if (!locked) wrap.addEventListener("click", end);
    const frame = () => {
      if (stop) return;
      const W = cv.width = Math.floor(innerWidth * Math.min(2, devicePixelRatio || 1)), H = cv.height = Math.floor(innerHeight * Math.min(2, devicePixelRatio || 1));
      const el = performance.now() - t0, k = Math.min(1, el / DUR), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // ease in-out
      const k3 = 3;
      const from = { x: ISLAND.x0 * k3, y: ISLAND.y0 * k3, w: ISLAND.w * k3, h: ISLAND.h * k3 }, to = { x: 0, y: 0, w: SEA.w * k3, h: SEA.h * k3 };
      const v = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e, h: from.h + (to.h - from.h) * e };
      const sc = Math.min(W / v.w, H / v.h), ox = (W - v.w * sc) / 2, oy = (H - v.h * sc) / 2;
      g.fillStyle = "#061624"; g.fillRect(0, 0, W, H);
      g.imageSmoothingEnabled = false;
      g.drawImage(overview, v.x, v.y, v.w, v.h, ox, oy, v.w * sc, v.h * sc);
      // gentle moving shimmer over the water
      g.save(); g.globalAlpha = 0.12; g.strokeStyle = "#e6f6ff"; g.lineWidth = 2;
      for (let i = 0; i < 40; i++) { const yy = oy + ((i * 97 + el / 30) % (v.h * sc)); g.beginPath(); g.moveTo(ox + ((i * 53) % (v.w * sc)), yy); g.lineTo(ox + ((i * 53) % (v.w * sc)) + 40, yy); g.stroke(); }
      g.restore();
      // labels fade in
      const a = Math.max(0, Math.min(1, (k - 0.55) / 0.25));
      if (a > 0) {
        g.save(); g.globalAlpha = a; g.textAlign = "center"; g.font = `900 ${Math.round(16 * Math.min(2, devicePixelRatio || 1))}px Outfit,system-ui,sans-serif`;
        for (const isle of SEA_ISLANDS) { const px = ox + (isle.cx * k3 - v.x) * sc, py = oy + ((isle.cy - isle.r - 3) * k3 - v.y) * sc; g.fillStyle = "rgba(4,14,24,.75)"; const tw = g.measureText(isle.id === "packs" ? "🎰 " + isle.name + ": Pack Stall" : isle.name).width + 18; g.fillRect(px - tw / 2, py - 20, tw, 28); g.fillStyle = isle.id === "null" ? "#7dffb8" : "#ffe9a8"; g.fillText(isle.id === "packs" ? "🎰 " + isle.name + ": Pack Stall" : isle.name, px, py); }
        for (const dk of ALL_DOCKS) { const px = ox + (dk.standX / TILE * k3 - v.x) * sc, py = oy + (dk.standY / TILE * k3 - v.y) * sc; g.fillStyle = "#9fe0ff"; g.fillText("⚓", px, py + 6); }
        g.restore();
      }
      g.save(); g.textAlign = "center"; g.fillStyle = "#e9f7ff"; const dpr = Math.min(2, devicePixelRatio || 1);
      g.globalAlpha = Math.min(1, el / 900); g.font = `900 ${Math.round(46 * dpr)}px Outfit,system-ui,sans-serif`; g.fillText("THE SEA", W / 2, 80 * dpr);
      g.font = `700 ${Math.round(17 * dpr)}px Outfit,system-ui,sans-serif`; g.fillStyle = "#a9d6f5"; g.fillText("Roll ships at the docks · fish, fight and plunder · three islands wait far out", W / 2, 112 * dpr);
      g.restore();
      if (el >= DUR + 1600) return end();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------------ minimap (whole sea chart)
  let seaChart = null;
  function drawSeaChart(c, size, me, rx, ry, now) {
    seaChart ||= buildOverview(d.tiles);
    const k = (size - 10) / SEA.w, oy = (size - SEA.h * k) / 2;
    c.fillStyle = "#0b2236"; c.fillRect(0, 0, size, size);
    c.imageSmoothingEnabled = true; c.drawImage(seaChart, 5, oy, SEA.w * k, SEA.h * k);
    const P = (x, y) => [5 + x / TILE * k, oy + y / TILE * k];
    for (const s of st.ships.values()) { const L = s.buf.at(-1); if (!L) continue; const [x, y] = P(L.x, L.y); c.fillStyle = s.npc === 3 ? "#ff5d5d" : s.npc ? "#cfe9ff" : "#ffd166"; c.fillRect(x - 1.5, y - 1.5, 3, 3); }
    for (const dk of ALL_DOCKS) { const [x, y] = P(dk.standX, dk.standY); c.fillStyle = "#9fe0ff"; c.fillRect(x - 1.5, y - 1.5, 3, 3); }
    for (const isle of SEA_ISLANDS) { const [x, y] = P(isle.cx * TILE, isle.cy * TILE); c.strokeStyle = isle.id === "null" ? "#7dffb8" : "#ffe9a8"; c.lineWidth = isle.id === "packs" ? 2 : 1; c.beginPath(); c.arc(x, y, (isle.id === "packs" ? 6 : 4) + ((now / 400) % 3), 0, Math.PI * 2); c.stroke();
      if (isle.id === "packs") { c.font = "9px system-ui"; c.textAlign = "center"; c.fillText("🎡", x, y - 8); }
      if (isleLocked(isle)) { c.fillStyle = "#05070b"; c.beginPath(); c.arc(x, y, (isle.r + 1) * k, 0, Math.PI * 2); c.fill(); c.font = "8px system-ui"; c.textAlign = "center"; c.fillText("🔒", x, y + 3); } }
    if (st.bb?.ship) { const [x, y] = P(st.bb.ship.x, st.bb.ship.y); c.fillStyle = "#ff3b3b"; c.beginPath(); c.arc(x, y, 4.5, 0, Math.PI * 2); c.fill(); c.font = "10px system-ui"; c.textAlign = "center"; c.fillText("☠", x, y - 7); }
    if (st.chestMap) { // the treasure chest, wherever it is
      const [x, y] = P(st.chestMap.x, st.chestMap.y), col = CHEST_TIERS[st.chestMap.tier]?.color || "#ffd166";
      c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 6 + Math.sin(now / 450) * 1, 0, Math.PI * 2); c.stroke();
      c.fillStyle = col; c.fillRect(x - 2.5, y - 2, 5, 4); c.font = "11px system-ui"; c.textAlign = "center"; c.fillText("🧰", x, y - 9);
    }
    for (const cr of st.fb?.list || []) { const [x, y] = P(cr.x, cr.y), t = tierOf(cr.tier) || FISH_TIERS[4]; c.strokeStyle = t.color; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 5 + Math.sin(now / 500) * 0.8, 0, Math.PI * 2); c.stroke(); c.font = "11px system-ui"; c.textAlign = "center"; c.fillStyle = t.color; c.fillText("🎣", x, y - 8); }
    for (const cr of st.bb?.carriers || []) { const [x, y] = P(cr.x, cr.y); c.strokeStyle = "#ffd166"; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, 4 + Math.sin(now / 400), 0, Math.PI * 2); c.stroke(); }
    if (st.cursed) { const [x, y] = P(st.cursed.x, st.cursed.y); c.fillStyle = "#b25cff"; c.beginPath(); c.arc(x, y, 3.5 + Math.sin(now / 250), 0, Math.PI * 2); c.fill(); c.font = "8px system-ui"; c.textAlign = "center"; c.fillText("☠", x, y - 6); }
    const [mx, my] = P(rx, ry); c.fillStyle = "#fff"; c.beginPath(); c.arc(mx, my, 2.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = "rgba(8,13,18,.82)"; c.fillRect(10, 3, 140, 13); c.font = "bold 8px Outfit,system-ui"; c.textAlign = "left"; c.fillStyle = "#f2f5f7"; c.fillText("SEA CHART", 14, 12);
    c.textAlign = "right"; c.fillStyle = "#c3ccd5"; c.fillText("SHIPS · ISLANDS", 146, 12);
    void me;
  }

  // Cooldown shown on an item button: the rod rests 5 s after every fish, the cannon reloads in 1.4 s.
  function itemCooldown(slot, nowMs) {
    const ship = st.aboard ? st.ships.get(st.aboard) : null;
    if (!ship || !st.myShip) return { left: 0, total: 1 };
    const item = shipItems(ship.type, st.role)[slot], el = nowMs - st.myShip.at;
    if (item === "rod") return { left: Math.max(0, st.myShip.rodMs - el), total: ROD_COOLDOWN_MS };
    if (item === "cannon") return { left: Math.max(0, st.myShip.cannonMs - el), total: 1400 };
    return { left: 0, total: 1 };
  }
  function cannonSlot() { const ship = st.aboard ? st.ships.get(st.aboard) : null; return ship ? shipItems(ship.type, st.role).indexOf("cannon") : -1; }
  // Chance of each rarity on this boat, shallow vs deep.
  function oddsTable(type) {
    const rar = SHIPS[type].rarity, row = (zone) => { const t = FISH_TIERS.map(() => 0); for (const o of fishOdds(rar, zone)) t[o.fish.tier] += o.p; return t; };
    const sh = row("water"), dp = row("deep"), pc = (v) => v ? (v * 100 < 1 ? (v * 100).toFixed(2) : (v * 100).toFixed(1)) + "%" : "—";
    return `<div class="seaOdds" style="display:grid;grid-template-columns:auto auto auto;gap:3px 12px"><b>Rarity</b><b>Shallow</b><b>Deep</b>${FISH_TIERS.map((t, i) => `<span style="color:${t.color};background:none;padding:0">${t.name}</span><span style="background:none;padding:0">${pc(sh[i])}</span><span style="background:none;padding:0">${pc(dp[i])}</span>`).join("")}</div>`;
  }

  // Aboard, the E / Q (and R when a role has three items) buttons show your ship items instead of Swing / Jab / abilities.
  let itemsShown = "";
  function applyItemButtons($) {
    const ship = st.aboard ? st.ships.get(st.aboard) : null;
    const items = ship ? shipItems(ship.type, st.role) : null;
    const key = items ? items.join(",") + "|" + st.role : "";
    const ids = ["abE", "abQ", "abPower1"], letters = ["E", "Q", "R"];
    if (items) {
      ids.forEach((id, i) => {
        const el = $(id); if (!el) return;
        el.hidden = !items[i];
        if (!items[i]) return;
        const bbLvl = Number(d.getStats?.()?.power?.bbUp?.[items[i]]) || 0; // Blackbeard ship upgrade level, shown as ☠ marks
        const label = `${SHIP_ITEMS[items[i]].icon} ${SHIP_ITEMS[items[i]].name}${bbLvl ? " " + "☠".repeat(bbLvl) : ""}`, b = el.querySelector("b"), sp = el.querySelector("span");
        if (b.textContent !== letters[i]) b.textContent = letters[i]; // compared first: power-shop rewrites the R slot every frame
        if (sp.textContent !== label) { sp.textContent = label; el.setAttribute("aria-label", `${SHIP_ITEMS[items[i]].name} (key ${letters[i]})`); }
        el.classList.add("shipItem");
      });
      for (const id of ["abPower2", "abShift"]) { const el = $(id); if (el) el.hidden = true; }
    } else if (itemsShown) { // back on land: the sword returns (power-shop restores the ability slots itself)
      const e = $("abE"), q = $("abQ");
      e.hidden = false; q.hidden = false;
      e.querySelector("span").textContent = "Swing"; q.querySelector("span").textContent = "Jab";
      e.setAttribute("aria-label", "Swing attack (key E)"); q.setAttribute("aria-label", "Sword jab (key Q)");
      for (const id of ids) $(id)?.classList.remove("shipItem");
    }
    itemsShown = key;
  }

  return {
    st, handle, applyItemButtons, itemCooldown, cannonSlot, onSnapshot, onEvent, drawGroundTile, drawWaves, drawPalm, drawDecor, drawShips, drawShipLabels, drawEffects, drawYou,
    aboardRenderPos, crewRole, updateHud, updatePrompt, pressF, onKey, isOpen, closePanel, playReveal, drawSeaChart, isRevealing: () => !!st.revealing || !!d.cinemaBusy?.(),
    get aboard() { return st.aboard; }, get open() { return st.open; },
  };
}

