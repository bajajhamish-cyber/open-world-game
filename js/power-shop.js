// Power Plaza: permanent upgrades, five collectible packs, two standard slots and a dedicated Shift slot.
import { packRollOffset } from "./shared/pack-roll.js";
import { LUCKY_XP_MAX, luckyXpChance, luckyXpCost, luckyXpMult } from "./shared/lucky-xp.js";
import { REBIRTH_MIN_LEVEL, REBIRTH_BONUS_MAX, REBIRTH_UNLOCKS, mainMaxFor, BASE_MAIN_MAX, EXTRA_MAIN_UNITS, EXTRA_MAIN_POINTS, EXTRA_MAIN_CUBES, REBIRTH_MAIN_IDS,
  CRIT_DODGE_POINTS, CRIT_DODGE_CUBES, critStats, dodgeStats, critDodgeMaxFor, FLAG_W, FLAG_H, FLAG_PALETTE } from "./shared/rebirth-data.js";
const MAIN_UNITS = [0, 1, 2, 4, 8, 16, 40, ...EXTRA_MAIN_UNITS];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const UPGRADE_DEFS = {
  cooldown: { name: "Quick Hands", icon: "⏱️", desc: "Main level totals are 1, 2, 4, 8, 16, then 40 effect units (each level replaces the last). Each unit reduces the E/Q cooldown by a safe diminishing amount. Levels 4–6 also need Windrunner Cubes.", costs: [25, 45, 70, 120, 180, 260] },
  range: { name: "Long Reach", icon: "🎯", desc: "Main level totals are 1, 2, 4, 8, 16, then 40 effect units (each level replaces the last). Each unit adds 3.6% weapon range, up to 3.34× at 65 total units (Main Level 6 plus 25 Skill Levels). Title bonuses are applied separately; the final Q shot distance is capped at 900 px. Levels 4–6 also need Spellguard Cubes.", costs: [25, 45, 70, 120, 180, 260] },
  damage: { name: "Power Strike", icon: "💥", desc: "Main level totals are 1, 2, 4, 8, 16, then 40 effect units (each level replaces the last). Each unit adds 1 damage to Q and 0.5 damage to the E slash. Levels 4–6 also need Ravager Cubes.", costs: [30, 50, 75, 130, 195, 280] },
  health: { name: "Extra Health", icon: "❤️", desc: "Main level totals are 1, 2, 4, 8, 16, then 40 effect units (each level replaces the last). Each unit adds 5 maximum health. Levels 4–6 also need Stonebreaker Cubes.", costs: [25, 45, 70, 120, 180, 260] },
  speed: { name: "Player Speed", icon: "👟", desc: "Main level totals are 1, 2, 4, 8, 16, then 40 effect units (each level replaces the last). Each unit adds 2% movement speed, up to 2.3× at 65 total units (Main Level 6 plus 25 Skill Levels). Title bonuses are applied separately. Levels 4–6 also need Veteran Cubes.", costs: [35, 60, 90, 140, 210, 300] },
  respawn: { name: "Quick Recovery", icon: "⏳", desc: "Reduce your free respawn wait by 10 seconds per purchase (no skill-point levels). Starts at 120 seconds and stops at 20 seconds.", costs: [100, 200, 400, 800, 1600, 3200, 6400, 12800, 25600, 51200] },
};

export const ABILITIES = {
  cinderDash: { name: "Cinder Dash", pack: "Ember Pack", rarity: "common", icon: "💨", cooldown: 10000, desc: "Dash up to 136 game units in the direction you are facing. It deals no damage." },
  ashenSnare: { name: "Ashen Snare", pack: "Ember Pack", rarity: "rare", icon: "🕸️", cooldown: 18000, desc: "Root opponents within 170 game units for 1.4 seconds, stopping their movement but not their attacks." },
  fireball: { name: "Fireball", pack: "Ember Pack", rarity: "legendary", icon: "🔥", cooldown: 28000, desc: "launch a fireball straight ahead. It travels up to 320 game units and deals 4 damage on impact." },
  staticPulse: { name: "Static Pulse", pack: "Storm Pack", rarity: "common", icon: "📡", cooldown: 12000, desc: "Interrupt opponents within 220 game units and silence them for 1.1 seconds, cancelling attacks that are winding up." },
  galePush: { name: "Gale Push", pack: "Storm Pack", rarity: "rare", icon: "🌪️", cooldown: 20000, desc: "Push opponents within 230 game units up to 112 game units away. It deals no direct damage." },
  lightning: { name: "Lightning", pack: "Storm Pack", rarity: "legendary", icon: "⚡", cooldown: 30000, desc: "lightning strikes every opponent within 520 game units, dealing exactly 2 damage to each. It does not need a facing direction." },
  parry: { name: "Parry", pack: "Aegis Pack", rarity: "common", icon: "✨", cooldown: 15000, desc: "Block the next incoming hit within 1 second. It blocks one hit only, then the parry charge is used." },
  sanctuary: { name: "Sanctuary", pack: "Aegis Pack", rarity: "rare", icon: "🌿", cooldown: 22000, desc: "Create a 145-unit healing circle for 3 seconds. Every second, each player inside (including opponents) recovers 2 health, up to their maximum." },
  shield: { name: "Shield", pack: "Aegis Pack", rarity: "legendary", icon: "🛡️", cooldown: 35000, desc: "block all incoming attacks and ability hits for 1 second, including E swings, Q jabs, Fireballs and control effects. It blocks rather than returning damage." },
  lowDash: { name: "Low Dash", pack: "Momentum Pack", rarity: "common", icon: "💨", shiftOnly: true, cooldown: 10000, desc: "Dash 75 game units in the direction of your mouse. Bound exclusively to Shift. Cooldown: 10 seconds." },
  midDash: { name: "Mid Dash", pack: "Momentum Pack", rarity: "rare", icon: "🌬️", shiftOnly: true, cooldown: 10000, desc: "Dash 150 game units in the direction of your mouse. Bound exclusively to Shift. Cooldown: 10 seconds." },
  ultraDash: { name: "Ultra Dash", pack: "Momentum Pack", rarity: "legendary", icon: "⚡", shiftOnly: true, cooldown: 10000, desc: "Dash 250 game units in the direction of your mouse. Bound exclusively to Shift. Cooldown: 10 seconds." },
  riftStep: { name: "Rift Step", pack: "Rift Pack", rarity: "common", icon: "🌀", shiftOnly: true, cooldown: 10000, desc: "Phase-dash 80 game units toward your mouse direction, passing through players but stopping at solid map obstacles. All dash abilities have a 10-second cooldown." },
  gravityWell: { name: "Gravity Well", pack: "Rift Pack", rarity: "rare", icon: "🪐", shiftOnly: true, cooldown: 20000, desc: "Pull opponents and enemies within 210 game units up to 85 units toward you, briefly disrupting their movement." },
  voidBurst: { name: "Void Burst", pack: "Rift Pack", rarity: "legendary", icon: "🌑", shiftOnly: true, cooldown: 26000, desc: "Release a forward cone of rift energy toward your mouse, dealing 3 damage to targets within 175 game units." },
  celestialStep: { name: "Celestial Step", pack: "Celestial Pack", rarity: "common", icon: "✨", cooldown: 14000, desc: "Blink forward 175 game units in a burst of light, crossing open ground instantly." },
  abyssalSnare: { name: "Abyssal Snare", pack: "Abyssal Pack", rarity: "common", icon: "🪤", cooldown: 19000, desc: "Bind nearby enemies and hostile players in shadow for 2.2 seconds." },
  primalCrush: { name: "Primal Crush", pack: "Primal Pack", rarity: "common", icon: "🐾", cooldown: 24000, desc: "Unleash a heavy forward shockwave that deals 6 damage to targets in its wide arc." },
  starfall: { name: "Starfall", pack: "Celestial Pack", rarity: "mythical", icon: "☄️", cooldown: 65000, desc: "Call down a devastating celestial strike around you, dealing 12 damage in a huge radius." },
  voidTether: { name: "Void Tether", pack: "Abyssal Pack", rarity: "mythical", icon: "🕳️", cooldown: 70000, desc: "Root nearby enemies and hostile players for 5 seconds." },
  worldRoar: { name: "World Roar", pack: "Primal Pack", rarity: "mythical", icon: "🐲", cooldown: 75000, desc: "Restore 12 health and gain 7 seconds of elite-grade protection." },
};

export const PACKS = {
  ember: { name: "Ember Pack", icon: "🔥", cost: 120, abilities: ["cinderDash", "ashenSnare", "fireball"] },
  storm: { name: "Storm Pack", icon: "⚡", cost: 140, abilities: ["staticPulse", "galePush", "lightning"] },
  aegis: { name: "Aegis Pack", icon: "🛡️", cost: 130, abilities: ["parry", "sanctuary", "shield"] },
  momentum: { name: "Momentum Pack", icon: "💨", cost: 160, shiftOnly: true, abilities: ["lowDash", "midDash", "ultraDash"] },
  rift: { name: "Rift Pack", icon: "🌀", cost: 180, shiftOnly: true, abilities: ["riftStep", "gravityWell", "voidBurst"] },
};
const CUBE_COSTS = [1, 2, 4];                       // cubes needed for levels 4, 5, 6 (mirrors the server)
const cubeCostFor = (level) => (level >= 3 ? (CUBE_COSTS[level - 3] ?? 0) : 0);
const UPGRADE_CUBE = { cooldown: "windrunner", range: "spellguard", damage: "ravager", health: "stonebreaker", speed: "veteran" };
const RARITY_LABELS = { common: "Common", rare: "Rare", legendary: "Legendary", mythical: "Mythical" };
const RARITY_WEIGHTS = { common: 85, rare: 14, legendary: 1 };
const rarityTag = (rarity) => `<span class="rarityTag rarity-${rarity}">${RARITY_LABELS[rarity] || rarity}</span>`;

// v50: Blackbeard's Rod, Cannon and Paddle are tokens for three ship upgrades (mirrors server/src/blackbeard.js).
const BB_KEYS = ["rod", "cannon", "paddle"];
const BB_COSTS = [1, 2, 4];
const BB_UPGRADES = {
  rod: { name: "Blackbeard's Lure", token: "Blackbeard's Rod", icon: "🎣", per: "fish are worth 10% more, and a third of a rarity better",
    level: (l) => l ? `fish worth ${l * 10}% more, and ${l === 3 ? "every catch rolls one rarity higher" : `${l} in 3 catches roll one rarity higher`}` : "nothing yet" },
  cannon: { name: "Blackbeard's Powder", token: "Blackbeard's Cannon", icon: "💣", per: "cannons hit 20% harder",
    level: (l) => l ? `cannons hit ${l * 20}% harder` : "nothing yet" },
  paddle: { name: "Blackbeard's Oars", token: "Blackbeard's Paddle", icon: "🛶", per: "paddling is 25% easier",
    level: (l) => l ? `each stroke counts as ${1 + l * 0.25} strokes` : "nothing yet" },
};
// v50 Fishing Rod: one of every Elite Cube per level (mirrors server/src/exotic.js).
const ROD_CUBES = ["ravager", "spellguard", "veteran", "windrunner", "stonebreaker"];
function rodCardHtml() {
  const lvl = state.rodLevel || 0, maxed = lvl >= 3, missing = ROD_CUBES.filter((k) => !(Number(state.eliteCubes?.[k]) > 0)), can = !maxed && !missing.length;
  const pips = [0, 1, 2].map((i) => `<i class="bbPip ${i < lvl ? "on" : ""}"></i>`).join("");
  const ease = [1, 1.5, 2.25, 3.375][lvl];
  return `<article class="powerCard"><div class="powerCardTop"><span class="powerIcon">🎣</span><div><b>Fishing Rod</b><div class="muted small">Level ${lvl}/3 <span class="bbPips">${pips}</span></div></div></div>
    <p class="small">Mythical and Exotic fish fight back when you hook them, and you have to mash Space to reel them in. Each level makes that 1.5× easier.</p>
    <p class="small">Right now: ${lvl ? `${ease}× easier` : "a plain rod"}</p>
    <p class="muted small">Costs one of each Elite Cube per level${maxed ? "" : missing.length ? ` (missing: ${missing.join(", ")})` : " (you have them all)"}</p>
    ${cardButton(maxed ? "Maxed" : `Level ${lvl + 1} (5 cubes)`, `data-rod-up="1" ${can ? "" : "disabled"}`, can ? "primary" : "")}</article>`;
}
function shipUpgradesHtml() {
  return `<p class="muted small powerIntro">Blackbeard's Rod, Cannon and Paddle drop as bounty when his ship goes down. Spend them here. Level 1 costs 1, level 2 costs 2 and level 3 costs 4, and each upgrade only takes its own item. Works on whatever ship you're sailing.</p>
    <div class="powerCards">${BB_KEYS.map((k) => {
      const u = BB_UPGRADES[k], lvl = state.bbUp?.[k] || 0, have = state.blackbeard?.[k] || 0, cost = BB_COSTS[lvl], maxed = lvl >= 3, can = !maxed && have >= cost;
      const pips = [0, 1, 2].map((i) => `<i class="bbPip ${i < lvl ? "on" : ""}"></i>`).join("");
      return `<article class="powerCard"><div class="powerCardTop"><span class="powerIcon">${u.icon}</span><div><b>${esc(u.name)}</b><div class="muted small">Level ${lvl}/3 <span class="bbPips">${pips}</span></div></div></div>
        <p class="small">Per level, ${esc(u.per)}.</p><p class="small">Right now: ${esc(u.level(lvl))}</p>
        <p class="muted small">${esc(u.token)}: you have ${have}${maxed ? "" : `, next level costs ${cost}`}</p>
        ${cardButton(maxed ? "Maxed" : `Level ${lvl + 1} (${cost} ${u.icon})`, `data-bb-up="${k}" ${can ? "" : "disabled"}`, can ? "primary" : "")}</article>`;
    }).join("")}${rodCardHtml()}</div>`;
}

let state = { points: 0, luckyXp: 0, doubloons: 0, ultraPoints: 0, ultraUpgrades: { strength: 0, health: 0, xp: 0 }, skillPoints: 0, skillLevels: { cooldown: 0, range: 0, damage: 0, health: 0, speed: 0 }, tokens: { green: 0, purple: 0, red: 0 }, upgrades: { cooldown: 0, range: 0, damage: 0, health: 0, speed: 0, respawn: 0 }, eliteKeys: {}, eliteCubes: {}, ascendantSeals: 0, unlocked: [], equipped: [null, null], bindings: ["KeyR", "KeyT"], shiftEquipped: null, tokenAbilities: [], tokenBindings: {}, packMarkupPct:0, shopMarkupPct:0 };
let actionHandler = () => {};
let opened = false;
let tab = "upgrades";
let captureSlot = -1, captureTokenAbility = null;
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
  const owned = Array.isArray(data.unlocked) ? data.unlocked.filter((id) => ABILITIES[id]).slice(0, 500) : [];
  const equipped = Array.isArray(data.equipped) ? data.equipped.slice(0, 2).map((id) => owned.includes(id) && !ABILITIES[id]?.shiftOnly ? id : null) : [null, null];
  const shiftEquipped = owned.includes(data.shiftEquipped) && ABILITIES[data.shiftEquipped]?.shiftOnly ? data.shiftEquipped : null;
  const bindings = Array.isArray(data.bindings) ? data.bindings.slice(0, 2).map((c) => typeof c === "string" ? c : "") : ["KeyR", "KeyT"];
  while (equipped.length < 2) equipped.push(null);
  while (bindings.length < 2) bindings.push("");
  state = {
    points: Math.max(0, Number(data.points) || 0),
    upgrades: Object.fromEntries(["cooldown", "range", "damage", "health", "speed", "respawn"].map((id) => [id, Math.max(0, Math.min(mainMaxFor(data, id), Number(u[id]) || 0))])),
    // v52 rebirth
    level: Math.max(1, Math.floor(Number(data.level) || 1)),
    rebirths: Math.max(0, Math.floor(Number(data.rebirths) || 0)),
    crit: Math.max(0, Math.floor(Number(data.crit) || 0)), dodge: Math.max(0, Math.floor(Number(data.dodge) || 0)),
    devilCubes: Math.max(0, Math.floor(Number(data.devilCubes) || 0)), angelCubes: Math.max(0, Math.floor(Number(data.angelCubes) || 0)),
    flagArt: typeof data.flagArt === "string" ? data.flagArt : null,
    permanent: Array.isArray(data.permanent) ? data.permanent : [], swords: data.swords || {},
    skillPoints: Math.max(0, Math.floor(Number(data.skillPoints ?? data.power?.skillPoints) || 0)),
    luckyXp: Math.max(0, Math.min(LUCKY_XP_MAX, Math.floor(Number(data.luckyXp ?? data.power?.luckyXp) || 0))),
    doubloons: Math.max(0, Math.floor(Number(data.doubloons ?? data.power?.doubloons) || 0)),
    ultraPoints: Math.max(0, Math.floor(Number(data.ultraPoints ?? data.power?.ultraPoints) || 0)),
    ultraUpgrades: Object.fromEntries(["strength", "health", "xp"].map(id => [id, Math.max(0, Math.floor(Number((data.ultraUpgrades || data.power?.ultraUpgrades || {})[id]) || 0))])),
    packOpens: data.packOpens || data.power?.packOpens || { regular: {}, premium: {} },
    skillLevels: Object.fromEntries(["cooldown", "range", "damage", "health", "speed"].map(id => [id, Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(Number((data.skillLevels || data.power?.skillLevels || {})[id]) || 0)))])),
    eliteKeys: data.eliteKeys || data.power?.eliteKeys || {}, eliteCubes: data.eliteCubes || data.power?.eliteCubes || {},
    ascendantSeals: Math.max(0, Number(data.ascendantSeals ?? data.power?.ascendantSeals) || 0),
    tokens: {
      green: Math.max(0, Number(data.tokens?.green ?? data.power?.tokens?.green) || 0),
      purple: Math.max(0, Number(data.tokens?.purple ?? data.power?.tokens?.purple) || 0),
      red: Math.max(0, Number(data.tokens?.red ?? data.power?.tokens?.red) || 0),
    },
    unlocked: owned, equipped, bindings, shiftEquipped,
    blackbeard: Object.fromEntries(BB_KEYS.map((k) => [k, Math.max(0, Math.floor(Number((data.blackbeard || data.power?.blackbeard || {})[k]) || 0))])),
    rodLevel: Math.max(0, Math.min(3, Math.floor(Number(data.power?.rodLevel ?? data.rodLevel) || 0))),
    bbUp: Object.fromEntries(BB_KEYS.map((k) => [k, Math.max(0, Math.min(3, Math.floor(Number((data.bbUp || data.power?.bbUp || {})[k]) || 0)))])),
    tokenAbilities: Array.isArray(data.tokenAbilities || data.power?.tokenAbilities) ? [...(data.tokenAbilities || data.power?.tokenAbilities)] : [],
    tokenBindings: { ...(data.tokenBindings || data.power?.tokenBindings || {}) },
    packMarkupPct: Math.max(0,Math.min(100,Number(data.packMarkupPct)||0)), shopMarkupPct:Math.max(0,Math.min(100,Number(data.shopMarkupPct)||0)),
  };
  if (opened) render();
  if (traderOpen) renderTrader();
  updateHud();
}

function send(action, data = {}) { actionHandler({ t: "power", action, ...data }); }
function cardButton(label, attrs = "", cls = "") { return `<button type="button" class="${cls}" ${attrs}>${label}</button>`; }

function upgradesHtml() {
  const rawMainUnits = (id, level = state.upgrades[id] || 0) => MAIN_UNITS[Math.min(MAIN_UNITS.length - 1, level)] || 0;
  const cappedUnits = (id, units) => id === "range" || id === "speed" ? Math.min(65, units) : units;
  const currentUnits = (id) => cappedUnits(id, rawMainUnits(id) + (state.skillLevels[id] || 0));
  const cooldownReduction = (units) => 100 * (1 - 1 / (1 + units * 0.1));
  const bonusText = (id, units) => {
    if (id === "cooldown") return `${cooldownReduction(units).toFixed(1)}% shorter cooldown`;
    if (id === "range") return `+${+(units * 3.6).toFixed(1)}% range · ${(1 + units * 0.036).toFixed(2)}×`;
    if (id === "damage") return `+${units.toLocaleString()} Q damage · +${(units / 2).toLocaleString()} E damage`;
    if (id === "health") return `+${(units * 5).toLocaleString()} max HP`;
    if (id === "speed") return `+${(units * 2).toFixed(0)}% speed · ${(1 + units * 0.02).toFixed(2)}×`;
    return `-${(state.upgrades.respawn || 0) * 10}s respawn wait`;
  };
  const deltaText = (id, before, after) => {
    const diff = Math.max(0, after - before);
    if (!diff) return "No further increase · cap reached";
    if (id === "cooldown") return `-${(cooldownReduction(after) - cooldownReduction(before)).toFixed(1)}% cooldown`;
    if (id === "range") return `+${+(diff * 3.6).toFixed(1)}% range`;
    if (id === "damage") return `+${diff} Q damage · +${diff / 2} E damage`;
    if (id === "health") return `+${diff * 5} max HP`;
    if (id === "speed") return `+${diff * 2}% speed`;
    return `-${diff * 10}s respawn`;
  };
  const cards = Object.entries(UPGRADE_DEFS).map(([id, def]) => {
    const level = state.upgrades[id] || 0, max = mainMaxFor(state, id), extra = level >= BASE_MAIN_MAX ? level - BASE_MAIN_MAX : -1;
    const baseCost = level >= max ? undefined : extra >= 0 ? EXTRA_MAIN_POINTS[extra] : def.costs[level];
    const cost = baseCost === undefined ? undefined : Math.ceil(baseCost * (1 + state.shopMarkupPct / 100));
    const cubeType = id !== "respawn" && level >= 3 ? UPGRADE_CUBE[id] : null;
    const cubeCost = id === "respawn" ? 0 : extra >= 0 ? EXTRA_MAIN_CUBES[extra] : cubeCostFor(level);
    const haveCubes = Number(state.eliteCubes?.[cubeType] || 0);
    const needsCube = !!cubeType && haveCubes < cubeCost;
    const isCapped = (id === "range" || id === "speed") && currentUnits(id) >= 65;
    const mainNow = id === "respawn" ? level : rawMainUnits(id);
    const mainNext = level < max ? (id === "respawn" ? level + 1 : rawMainUnits(id, level + 1)) : mainNow;
    const allNow = id === "respawn" ? level : currentUnits(id);
    const allNextMain = id === "respawn" ? level + 1 : cappedUnits(id, mainNext + (state.skillLevels[id] || 0));
    const mainCurrentText = id === "respawn" ? `-${level * 10}s` : bonusText(id, cappedUnits(id, mainNow));
    const mainNextText = level >= max ? "Fully upgraded" : id === "respawn" ? `-${(level + 1) * 10}s respawn wait` : bonusText(id, cappedUnits(id, mainNext));
    const skillLevel = state.skillLevels[id] || 0;
    const skillCost = 2 ** skillLevel;
    const hasRangeSpeedSkillLimit = id === "range" || id === "speed";
    const skillLevelCapped = false; // Range/Speed skill levels are limited only by the 65-point total cap
    const skillAfter = id === "respawn" ? allNow : cappedUnits(id, allNow + 1);
    const skillPerLevel = id === "respawn" ? "Not available" : deltaText(id, allNow, skillAfter);
    const skillCurrentText = id === "respawn" ? "" : (skillLevel > 0 ? deltaText(id, cappedUnits(id, rawMainUnits(id)), allNow) : "Not upgraded yet");
    const canSkill = id !== "respawn" && !isCapped && !skillLevelCapped && Number.isSafeInteger(skillCost) && state.skillPoints >= skillCost;
    const sealBtn = id !== "respawn" && state.ascendantSeals > 0 && level < BASE_MAIN_MAX && !isCapped ? cardButton(`Use Elder Seal · max level`, `data-seal="${id}"`, "primary") : "";
    const skillBar = id === "respawn" ? "" : `<div class="skillUpgradePanel">
      <div class="skillUpgradeHead"><b>Skill level ${skillLevel.toLocaleString()}</b><span>${state.skillPoints.toLocaleString()} SP available</span></div>
      <div class="skillUpgradeFacts"><span>Next skill level</span><b>${skillPerLevel}</b></div>
      ${skillCurrentText ? `<div class="skillUpgradeFacts"><span>Extra from skills</span><b>${skillCurrentText}</b></div>` : ""}
      ${isCapped ? `<div class="price">65 / 65 total bonus · Maximum reached</div>` : cardButton(`Upgrade skill · ${skillCost.toLocaleString()} SP`, `data-skill-upgrade="${id}" ${canSkill ? "" : "disabled"}`, canSkill ? "primary" : "")}
    </div>`;
    const mainCapped = isCapped && (id === "range" || id === "speed");
    return `<article class="powerCard ${level >= max || mainCapped ? "complete" : ""}">
      <div class="powerCardTop"><span class="powerIcon">${def.icon}</span><div><b>${esc(def.name)}</b><div class="muted small">Main level ${level}/${max}</div></div></div>
      <div class="upgradeBreakdown">
        <div><span>Current main bonus</span><b>${esc(mainCurrentText)}</b></div>
        <div><span>Next main level</span><b>${esc(mainNextText)}</b></div>
      </div>
      <div class="powerLevels">${Array.from({ length: max }, (_, i) => `<i class="${i < level ? "filled" : ""}${i >= BASE_MAIN_MAX ? " reborn" : ""}"></i>`).join("")}</div>
      ${level >= max ? `<div class="price">Fully upgraded</div>` : mainCapped ? `<div class="price">Maximum effect reached</div>` : needsCube ? `<div class="price">Requires ${cubeCost} ${esc(cubeType)} Cube${cubeCost === 1 ? "" : "s"} + ${cost} pts</div>` : cardButton(`Upgrade main · ${cost} pts${cubeCost ? ` + ${cubeCost} ${cubeType} cube${cubeCost === 1 ? "" : "s"}` : ""}`, `data-upgrade="${id}" ${cost !== undefined && state.points >= cost ? "" : "disabled"}`, cost !== undefined && state.points >= cost ? "primary" : "")}${sealBtn}
      ${skillBar}
      ${id !== "respawn" ? `<div class="upgradeTotal"><span>Total bonus</span><b>${esc(bonusText(id, allNow))}</b></div>` : `<div class="upgradeTotal"><span>Respawn wait remaining</span><b>${120 - level * 10}s</b></div>`}
    </article>`;
  }).join("");
  const names = ["ravager","spellguard","veteran","windrunner","stonebreaker"];
  const inventory = `<section class="cubeInventory"><h3>Upgrade materials</h3><div class="cubeGrid"><div><b>Skill Points</b><span>${state.skillPoints.toLocaleString()}</span></div><div><b>Elder Seals</b><span>${Number(state.ascendantSeals || 0)}</span></div>${names.map(k => `<div><b>${esc(k[0].toUpperCase()+k.slice(1))}</b><span>${Number(state.eliteCubes[k]||0)} cubes · ${Number(state.eliteKeys[k]||0)} keys</span></div>`).join("")}</div></section>`;
  return `<p class="muted small powerIntro">Main: points + required cubes. Skills: 1 Skill Point per level-up. Both add to the total bonus; title bonuses are separate.</p>${inventory}<div class="powerCards">${cards}${luckyXpCard()}</div>`;
}

// ---------------------------------------------------------------- v52 Rebirth tab
const MAIN_NAMES = { cooldown: "Quick Hands", range: "Long Reach", damage: "Power Strike", health: "Extra Health", speed: "Player Speed", respawn: "Quick Recovery" };
let flagDraft = null, flagColour = 1;
function rebirthMissingList() {
  const out = [];
  if (state.level < REBIRTH_MIN_LEVEL) out.push(`Reach level ${REBIRTH_MIN_LEVEL} (you're ${state.level})`);
  for (const id of Object.keys(MAIN_NAMES)) {
    const lvl = state.upgrades[id] || 0, max = mainMaxFor(state, id);
    const units = MAIN_UNITS[Math.min(MAIN_UNITS.length - 1, lvl)] + (state.skillLevels[id] || 0);
    const capped = (id === "range" || id === "speed") && units >= 65;
    if (lvl < max && !capped) out.push(`Max ${MAIN_NAMES[id]} (${lvl}/${max})`);
  }
  return out;
}
function rebirthHtml() {
  const r = state.rebirths, next = r + 1, missing = rebirthMissingList();
  const unlockText = { 1: "Paint your own ship flag", 2: "Reborn Isle: three sea ability packs", 3: "Critical Hit and Dodge", 4: "Critical Hit and Dodge up to level 6" };
  const lose = [state.tokens.green + state.tokens.purple + state.tokens.red > 0 && "your Eldritch tokens", state.tokenAbilities.length && "your token abilities",
    state.permanent.length && "your title", (state.swords.life || state.swords.death) && "your Sword of " + (state.swords.life ? "Life" : "Death")].filter(Boolean);
  let h = `<p class="muted small powerIntro">Max every main upgrade and reach level ${REBIRTH_MIN_LEVEL} to rebirth. You go back to level 1 and every main, skill and Ultra upgrade resets. Your Eldritch tokens, token abilities, titles and Swords of Life / Death are gone too. Points, cubes, ships, fish and ability packs stay.</p>`;
  h += `<section class="cubeInventory"><h3>Rebirth ${r}</h3><div class="cubeGrid"><div><b>XP bonus</b><span>+${Math.min(r, REBIRTH_BONUS_MAX) * 10}%</span></div><div><b>Extra main levels</b><span>+${Math.min(r, REBIRTH_BONUS_MAX)} (Quick Hands, Power Strike, Extra Health)</span></div><div><b>Devil Cubes</b><span>${state.devilCubes}</span></div><div><b>Angel Cubes</b><span>${state.angelCubes}</span></div></div></section>`;
  h += `<div class="powerCards"><article class="powerCard ${missing.length ? "" : "complete"}"><div class="powerCardTop"><span class="powerIcon">🔥</span><div><b>Rebirth ${next}</b><div class="muted small">${next <= REBIRTH_BONUS_MAX ? `+10% XP, one more main level, and: ${unlockText[next]}` : "No more bonuses past rebirth 4, but it counts on the leaderboard"}</div></div></div>`;
  h += missing.length ? `<div class="upgradeBreakdown">${missing.map((m) => `<div><span>Still to do</span><b>${esc(m)}</b></div>`).join("")}</div>${cardButton("Rebirth", "disabled")}`
    : `<p class="muted small">You're ready.${lose.length ? ` You'll lose ${esc(lose.join(", "))}.` : ""}</p>${cardButton(`Rebirth now`, `data-rebirth="1"`, "primary")}`;
  h += `</article>`;
  // Critical Hit / Dodge
  const cdMax = critDodgeMaxFor(state);
  for (const id of ["crit", "dodge"]) {
    const lvl = state[id] || 0, s = id === "crit" ? critStats(lvl) : dodgeStats(lvl), n = lvl < 6 ? (id === "crit" ? critStats(lvl + 1) : dodgeStats(lvl + 1)) : null;
    const name = id === "crit" ? "Critical Hit" : "Dodge", icon = id === "crit" ? "🎯" : "🌫️", cubeName = id === "crit" ? "Devil" : "Angel", have = id === "crit" ? state.devilCubes : state.angelCubes;
    const now = id === "crit" ? `${+(s.chance * 100).toFixed(1)}% chance of ${s.mult}× damage` : `${+(s.chance * 100).toFixed(1)}% chance to take ${Math.round(s.cut * 100)}% less`;
    const nxt = !n ? "Fully upgraded" : id === "crit" ? `${+(n.chance * 100).toFixed(1)}% · ${n.mult}×` : `${+(n.chance * 100).toFixed(1)}% · ${Math.round(n.cut * 100)}% less`;
    const pts = CRIT_DODGE_POINTS[lvl], cubes = CRIT_DODGE_CUBES[lvl];
    const can = cdMax > lvl && state.points >= pts && have >= cubes;
    h += `<article class="powerCard ${lvl >= 6 ? "complete" : ""}"><div class="powerCardTop"><span class="powerIcon">${icon}</span><div><b>${name}</b><div class="muted small">${cdMax ? `Level ${lvl}/${cdMax}` : `Unlocks at rebirth ${REBIRTH_UNLOCKS.crit}`}</div></div></div>
      <p class="muted small">${id === "crit" ? "Your sword hits (E and Q) sometimes land for a lot more." : "Hits on you sometimes do less damage."}</p>
      <div class="upgradeBreakdown"><div><span>${cdMax ? "Now" : "When it unlocks"}</span><b>${now}</b></div><div><span>Next level</span><b>${nxt}</b></div></div>
      ${!cdMax ? "" : lvl >= 6 ? `<div class="price">Fully upgraded</div>` : lvl >= cdMax ? `<div class="price">Levels 4 to 6 unlock at rebirth ${REBIRTH_UNLOCKS.critHigh}</div>` : cardButton(`Upgrade · ${pts.toLocaleString()} pts${cubes ? ` + ${cubes} ${cubeName} Cube${cubes === 1 ? "" : "s"}` : ""}`, `data-critdodge="${id}" ${can ? "" : "disabled"}`, can ? "primary" : "")}
    </article>`;
  }
  h += `</div>`;
  // Flag painter
  if (r >= REBIRTH_UNLOCKS.flag) {
    flagDraft ||= state.flagArt || "0".repeat(FLAG_W * FLAG_H);
    h += `<section class="cubeInventory flagPaint"><h3>🚩 Ship flag</h3><p class="muted small">Paint a flag. Every ship you own flies it.</p>
      <div class="flagRow"><div class="flagGrid" style="grid-template-columns:repeat(${FLAG_W},1fr)">${[...flagDraft].map((c, i) => `<i data-px="${i}" style="background:${FLAG_PALETTE[parseInt(c, 16)]}"></i>`).join("")}</div>
      <div class="flagPal">${FLAG_PALETTE.map((c, i) => `<button type="button" data-col="${i}" class="${i === flagColour ? "on" : ""}" style="background:${c}" aria-label="Colour ${i + 1}"></button>`).join("")}</div></div>
      <div class="flagBtns">${cardButton("Fill all", `data-flagfill="1"`)}${cardButton("Save flag", `data-flagsave="1"`, "primary")}${state.flagArt ? cardButton("Remove flag", `data-flagclear="1"`) : ""}</div></section>`;
  } else h += `<p class="muted small">🚩 Flag painting unlocks at rebirth ${REBIRTH_UNLOCKS.flag}.</p>`;
  return h;
}
function wireRebirth(body) {
  body.querySelector("[data-rebirth]")?.addEventListener("click", () => {
    if (window.confirm("Rebirth now?\n\nYou go back to level 1. Every main, skill and Ultra upgrade resets, and you lose your Eldritch tokens, token abilities, titles and swords. This can't be undone.")) send("rebirth", {});
  });
  body.querySelectorAll("[data-critdodge]").forEach((b) => b.addEventListener("click", () => send("critDodge", { id: b.dataset.critdodge })));
  const grid = body.querySelector(".flagGrid");
  if (!grid) return;
  let painting = false;
  const paint = (el) => {
    const i = Number(el?.dataset?.px);
    if (!Number.isInteger(i)) return;
    flagDraft = flagDraft.slice(0, i) + flagColour.toString(16) + flagDraft.slice(i + 1);
    el.style.background = FLAG_PALETTE[flagColour];
  };
  grid.addEventListener("pointerdown", (e) => { painting = true; paint(e.target); e.preventDefault(); });
  grid.addEventListener("pointerover", (e) => { if (painting) paint(e.target); });
  window.addEventListener("pointerup", () => { painting = false; }, { once: true });
  body.querySelectorAll("[data-col]").forEach((b) => b.addEventListener("click", () => { flagColour = Number(b.dataset.col); render(); }));
  body.querySelector("[data-flagfill]")?.addEventListener("click", () => { flagDraft = flagColour.toString(16).repeat(FLAG_W * FLAG_H); render(); });
  body.querySelector("[data-flagsave]")?.addEventListener("click", () => send("paintFlag", { art: flagDraft }));
  body.querySelector("[data-flagclear]")?.addEventListener("click", () => { flagDraft = null; send("paintFlag", { art: null }); });
}

function luckyXpCard() {
  const level = state.luckyXp || 0, next = luckyXpCost(level);
  const pct = (l) => `${+(luckyXpChance(l) * 100).toFixed(1)}% for ${luckyXpMult(l)}× XP`;
  const cost = next && { ...next, points: Math.ceil(next.points * (1 + state.shopMarkupPct / 100)) };
  const can = !!cost && state.points >= cost.points && state.skillPoints >= cost.skillPoints && state.doubloons >= cost.doubloons;
  const missing = !cost ? [] : [
    state.points < cost.points && `${(cost.points - state.points).toLocaleString()} more points`,
    state.skillPoints < cost.skillPoints && `${cost.skillPoints - state.skillPoints} more Skill Points`,
    state.doubloons < cost.doubloons && `${(cost.doubloons - state.doubloons).toLocaleString()} more doubloons`,
  ].filter(Boolean);
  return `<article class="powerCard ${cost ? "" : "complete"}">
      <div class="powerCardTop"><span class="powerIcon">🍀</span><div><b>Lucky XP</b><div class="muted small">Level ${level}/${LUCKY_XP_MAX}</div></div></div>
      <p class="muted small">Whenever you earn XP, there's a small chance you get a lot more. Each level makes it more likely and bigger.</p>
      <div class="upgradeBreakdown">
        <div><span>Chance now</span><b>${pct(level)}</b></div>
        <div><span>Next level</span><b>${cost ? pct(level + 1) : "Fully upgraded"}</b></div>
      </div>
      <div class="powerLevels">${Array.from({ length: LUCKY_XP_MAX }, (_, i) => `<i class="${i < level ? "filled" : ""}"></i>`).join("")}</div>
      ${!cost ? `<div class="price">Fully upgraded</div>` : cardButton(`Upgrade · ${cost.points.toLocaleString()} pts + ${cost.skillPoints} SP + ${cost.doubloons} doubloons`, `data-lucky-upgrade="1" ${can ? "" : "disabled"}`, can ? "primary" : "")}
      ${cost && missing.length ? `<div class="muted small">You need ${missing.join(" and ")}.</div>` : ""}
    </article>`;
}

function ultraHtml() {
  const rows = [
    ["strength", "1.5× Strength", "Each level multiplies your damage by 1.5 (only 1.2× against elites and bosses). This stacks multiplicatively."],
    ["health", "1.5× Health", "Each level multiplies your maximum health by 1.5. This stacks multiplicatively."],
    ["xp", "1.3× XP Gain", "Each level multiplies XP earned by 1.3 (30% more). This stacks multiplicatively."],
  ];
  return `<p class="muted small powerIntro">Earn 1 Ultra Point every 10 player levels. Spend one point per purchase. Each upgrade stacks multiplicatively.</p><section class="cubeInventory"><h3>Ultra Points</h3><div class="cubeGrid"><div><b>Available</b><span>${state.ultraPoints}</span></div></div></section><div class="powerCards">${rows.map(([id,name,desc]) => `<article class="powerCard"><div class="powerCardTop"><span class="powerIcon">✦</span><div><b>${name}</b><div class="muted small">Level ${state.ultraUpgrades[id] || 0}</div></div></div><p class="muted small">${desc}</p>${cardButton("Upgrade · 1 Ultra Point", `data-ultra-upgrade="${id}" ${state.ultraPoints > 0 ? "" : "disabled"}`, state.ultraPoints > 0 ? "primary" : "")}</article>`).join("")}</div>`;
}

function packsHtml() {
  const renderPack = (packId, pack) => {
    const count = pack.abilities.filter((id) => state.unlocked.includes(id)).length;
    const cost = Math.ceil(pack.cost*(1+state.packMarkupPct/100));
    const afford = state.points >= cost;
    const openedToday = Number(state.packOpens?.regular?.[packId] || 0);
    const dailyLimit = openedToday >= 8;
    const totalWeight = pack.abilities.reduce((sum, id) => sum + (RARITY_WEIGHTS[ABILITIES[id].rarity] || 0), 0);
    const odds = ["common", "rare", "legendary"].map((rarity) => {
      const item = pack.abilities.find((id) => ABILITIES[id].rarity === rarity);
      if (!item || !totalWeight) return "";
      const pct = (RARITY_WEIGHTS[ABILITIES[item].rarity] / totalWeight) * 100;
      return `${RARITY_LABELS[rarity]} ${pct >= 10 ? pct.toFixed(0) : pct.toFixed(1)}%`;
    }).filter(Boolean).join(" · ");
    const items = pack.abilities.map((id) => {
      const a = ABILITIES[id], ownedCount = state.unlocked.filter(value => value === id).length;
      return `<li class="packAbility ${ownedCount ? "owned" : ""}">
        <span class="packAbilityIcon">${a.icon}</span><span class="packAbilityName"><b>${esc(a.name)}</b><small>${ownedCount ? `Owned ×${ownedCount}` : esc(a.desc)} · Cooldown: ${(a.cooldown / 1000).toFixed(1).replace(/\.0$/, "")}s</small></span>
        ${rarityTag(a.rarity)}
      </li>`;
    }).join("");
    const keyHint = pack.shiftOnly ? `<span class="shiftOnlyTag"><kbd>SHIFT</kbd> only</span>` : "";
    return `<article class="powerCard packPower">
      <div class="powerCardTop"><span class="powerIcon">${pack.icon}</span><div><b>${esc(pack.name)}</b><div class="muted small">${count}/3 ability types collected · duplicates possible</div></div>${keyHint}</div>
      <ul class="packAbilityList">${items}</ul>
      <div class="packOdds">Opened today: ${openedToday}/8. Every opening uses the full pack odds: <b>${esc(odds)}</b></div>
      ${cardButton(`Open pack · ${cost} pts`, `data-pack="${packId}" ${afford && !dailyLimit ? "" : "disabled"}`, afford && !dailyLimit ? "primary" : "")}
    </article>`;
  };
  const standardCards = Object.entries(PACKS).filter(([, pack]) => !pack.shiftOnly).map(([id, pack]) => renderPack(id, pack)).join("");
  const shiftCards = Object.entries(PACKS).filter(([, pack]) => pack.shiftOnly).map(([id, pack]) => renderPack(id, pack)).join("");
  const keysPanel = `<section class="cubeInventory"><h3>Summon an Elite</h3><p class="muted small">Apostles roam the wilderness beyond city limits. Each has a 25% chance to drop a matching Apostle Key. Visit that elite's empty arena and use F to summon it. Anyone can join, allied or not.</p>${Object.entries(state.eliteKeys||{}).filter(([,n])=>n>0).map(([k,n])=>`<span class="keyChip">${esc(k)} key ×${n}</span>`).join(" ") || `<span class="muted small">No Apostle Keys yet.</span>`}</section>`;
  return `${keysPanel}<p class="muted small powerIntro">Each pack contains three themed abilities. Standard packs award abilities for your two custom-key slots. Shift packs award abilities for a separate third slot activated only by either Shift key. One random ability is awarded per opening. Duplicates are allowed and each duplicate is kept in your inventory; the odds never change based on what you already own.</p>
    <h3 class="sec">Standard ability packs</h3><div class="powerCards">${standardCards}</div>
    <h3 class="sec shiftSectionTitle">Shift-only ability packs</h3><p class="muted small powerIntro">These abilities cannot be assigned to R/T or other custom keys. Equip one Shift ability in Loadout, then press <kbd>SHIFT</kbd> to activate it. You can keep two standard abilities equipped as well.</p><div class="powerCards">${shiftCards}</div>`;
}

function loadoutHtml() {
  const uniqueOwned = [...new Set(state.unlocked)];
  const normalOwned = uniqueOwned.map((id) => [id, ABILITIES[id]]).filter(([, a]) => !!a && !a.shiftOnly);
  const shiftOwned = uniqueOwned.map((id) => [id, ABILITIES[id]]).filter(([, a]) => !!a && a.shiftOnly);
  const cards = normalOwned.length ? normalOwned.map(([id, a]) => {
    const s1 = state.equipped[0] === id, s2 = state.equipped[1] === id;
    return `<article class="powerCard loadoutPower ${s1 || s2 ? "complete" : ""}">
      <div class="powerCardTop"><span class="powerIcon">${a.icon}</span><div><b>${esc(a.name)}</b><div class="muted small">${esc(a.pack)} · Owned ×${state.unlocked.filter(value => value === id).length} · ${rarityTag(a.rarity)}</div></div></div>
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
      <div class="powerCardTop"><span class="powerIcon">${a.icon}</span><div><b>${esc(a.name)}</b><div class="muted small">${esc(a.pack)} · Owned ×${state.unlocked.filter(value => value === id).length} · ${rarityTag(a.rarity)}</div></div><span class="shiftOnlyTag"><kbd>SHIFT</kbd></span></div>
      <p class="muted small">${esc(a.desc)}</p><p class="muted small"><b>Cooldown:</b> ${(a.cooldown / 1000).toFixed(1).replace(/\.0$/, "")} seconds</p>
      ${cardButton(active ? "Unequip Shift ability" : "Equip to Shift", `data-equip-shift="${id}"`, active ? "secondary" : "primary")}
    </article>`;
  }).join("") : `<div class="empty"><h3>No Shift abilities unlocked</h3><p class="muted small">Open Momentum or Rift packs to collect a Shift-only ability.</p></div>`;
  const slots = [0, 1].map((i) => {
    const id = state.equipped[i], a = ABILITIES[id];
    return `<div class="bindRow"><div><b>Slot ${i + 1}: ${a ? `${a.icon} ${esc(a.name)}` : "Empty"}</b><div class="muted small">Key: <kbd>${esc(keyName(state.bindings[i]))}</kbd></div></div>${cardButton(captureSlot === i ? "Press a key…" : "Change key", `data-bind="${i}"`, captureSlot === i ? "secondary" : "")}</div>`;
  }).join("");
  const shiftAbility = ABILITIES[state.shiftEquipped];
  const tokenNames={domainExpansion:"Domain Expansion",medusasSword:"Medusa's Sword",powerOfElites:"The Power of the Elites",fullCounter:"Full Counter"};
  const tokenRows=[...new Set(state.tokenAbilities)].map(id=>`<div class="bindRow"><div><b>${esc(tokenNames[id]||id)} · ${state.tokenAbilities.filter(x=>x===id).length} charge(s)</b><div class="muted small">Key: <kbd>${esc(keyName(state.tokenBindings[id]||"Unbound"))}</kbd> · Single-use token ability</div></div>${cardButton(captureTokenAbility===id?"Press a key…":"Change key",`data-token-bind="${id}"`,captureTokenAbility===id?"secondary":"")}</div>`).join("");
  const tokenBindingPanel=tokenRows?`<h3 class="sec">Eldritch token ability bindings</h3><div class="bindList">${tokenRows}</div><p class="muted small">Token abilities are separate from the two standard ability slots and do not count toward the two-ability limit.</p>`:"";
  return `<h3 class="sec">Equip up to two standard abilities</h3><div class="powerCards">${cards}</div>
    <h3 class="sec shiftSectionTitle">Dedicated Shift ability</h3><div class="bindRow"><div><b>Shift slot: ${shiftAbility ? `${shiftAbility.icon} ${esc(shiftAbility.name)}` : "Empty"}</b><div class="muted small">Fixed key: <kbd>SHIFT</kbd> (left or right)</div></div>${shiftAbility ? cardButton("Unequip Shift", `data-equip-shift="${state.shiftEquipped}"`, "secondary") : `<span class="muted small">Choose one below</span>`}</div>
    <div class="powerCards shiftLoadoutCards">${shiftCards}</div>
    <h3 class="sec">Custom keyboard bindings</h3><div class="bindList">${slots}</div>
    ${tokenBindingPanel}
    <p class="muted small powerIntro">WASD move and E/Q are reserved for weapons. Shift is reserved exclusively for your one equipped Shift ability. Your two standard abilities can use different custom keys. Quick Hands upgrades only affect E/Q weapon cooldowns.</p>`;
}

function render() {
  if (!opened) return;
  const body = $("powerBody"), tabs = $("powerTabs");
  if (!body || !tabs) return;
  tabs.querySelectorAll("[data-power-tab]").forEach((b) => b.classList.toggle("on", b.dataset.powerTab === tab));
  if (tab === "ship" && document.body.classList.contains("preRelease")) tab = "upgrades"; // not out yet
  body.innerHTML = tab === "upgrades" ? upgradesHtml() : tab === "ultra" ? ultraHtml() : tab === "ship" ? shipUpgradesHtml() : tab === "packs" ? packsHtml() : tab === "rebirth" ? rebirthHtml() : loadoutHtml();
  if (tab === "rebirth") wireRebirth(body);
  $("powerBalance").textContent = `${state.points.toLocaleString()} points · 🟢 ${state.tokens.green} · 🟣 ${state.tokens.purple} · 🔴 ${state.tokens.red}`;
  $("powerMessage").textContent = note;
  body.querySelectorAll("[data-upgrade]").forEach((b) => b.addEventListener("click", () => send("upgrade", { id: b.dataset.upgrade })));
  body.querySelectorAll("[data-skill-upgrade]").forEach((b) => b.addEventListener("click", () => send("skillUpgrade", { id: b.dataset.skillUpgrade })));
  body.querySelectorAll("[data-lucky-upgrade]").forEach((b) => b.addEventListener("click", () => send("luckyXpUpgrade", {})));
  body.querySelectorAll("[data-ultra-upgrade]").forEach((b) => b.addEventListener("click", () => send("ultraUpgrade", { id: b.dataset.ultraUpgrade })));
  body.querySelectorAll("[data-rod-up]").forEach((b) => b.addEventListener("click", () => {
    if (window.confirm("Upgrade your fishing rod?\n\nThis uses one of each of your five Elite Cubes.")) send("rodUpgrade", {});
  }));
  body.querySelectorAll("[data-bb-up]").forEach((b) => b.addEventListener("click", () => send("bbUpgrade", { id: b.dataset.bbUp })));
  body.querySelectorAll("[data-seal]").forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.seal, name = UPGRADE_DEFS[id]?.name || id;
    // A Seal is rare and cannot be undone, so confirm before spending it.
    if (window.confirm(`Use your Elder Seal to max out ${name} to level 6?\n\nThis uses up the Seal and cannot be undone.`)) send("redeemSeal", { id });
  }));
  body.querySelectorAll("[data-pack]").forEach((b) => b.addEventListener("click", () => send("pack", { id: b.dataset.pack })));
  body.querySelectorAll("[data-equip]").forEach((b) => b.addEventListener("click", () => send("equip", { id: b.dataset.equip, slot: Number(b.dataset.slot) })));
  body.querySelectorAll("[data-equip-shift]").forEach((b) => b.addEventListener("click", () => send("equipShift", { id: b.dataset.equipShift })));
  body.querySelectorAll("[data-bind]").forEach((b) => b.addEventListener("click", () => {
    captureSlot = Number(b.dataset.bind); note = `Press a key for ability slot ${captureSlot + 1}.`; render();
  }));
  body.querySelectorAll("[data-token-bind]").forEach(b=>b.addEventListener("click",()=>{captureTokenAbility=b.dataset.tokenBind;note=`Press a key for ${captureTokenAbility}.`;render();}));
}

const TRADER_PACKS = {
  celestial: { name: "Celestial Pack", icon: "🌟", abilities: ["celestialStep", "sanctuary", "fireball", "starfall"] },
  abyssal: { name: "Abyssal Pack", icon: "🌌", abilities: ["abyssalSnare", "gravityWell", "voidBurst", "voidTether"] },
  primal: { name: "Primal Pack", icon: "🐉", abilities: ["primalCrush", "ashenSnare", "shield", "worldRoar"] },
};
let traderOpen = false;
function renderTrader() {
  const body = $("traderBody");
  if (!body || !traderOpen) return;
  body.innerHTML = `<p class="muted small powerIntro">Three exclusive packs. Each contains a 0.05% Mythical drop chance. The trader disappears after one minute.</p><div class="powerCards">${Object.entries(TRADER_PACKS).map(([id,p]) => {
    const owned = p.abilities.filter(a => state.unlocked.includes(a)).length;
    const openedToday = Number(state.packOpens?.premium?.[id] || 0);
    const available = openedToday < 8;
    const cost = Math.ceil(10000*(1+state.shopMarkupPct/100));
    return `<article class="powerCard packPower"><div class="powerCardTop"><span class="powerIcon">${p.icon}</span><div><b>${p.name}</b><div class="muted small">${owned}/4 types owned · duplicates possible</div></div></div><ul class="packAbilityList">${p.abilities.map(id => { const a=ABILITIES[id]; return `<li class="packAbility ${state.unlocked.includes(id)?"owned":""}"><span class="packAbilityIcon">${a.icon}</span><span class="packAbilityName"><b>${esc(a.name)}</b><small>${esc(a.desc)} · ${rarityTag(a.rarity)}</small></span></li>`; }).join("")}</ul><div class="packOdds">Opened today: ${openedToday}/8 · Base odds: Common <b>84.95%</b> · Rare <b>14%</b> · Legendary <b>1%</b> · Mythical <b>0.05%</b></div>${cardButton(`Buy pack · ${cost.toLocaleString()} pts`, `data-trader-pack="${id}" ${state.points >= cost && available ? "" : "disabled"}`, state.points >= cost && available ? "primary" : "")}</article>`;
  }).join("")}</div>`;
  body.querySelectorAll("[data-trader-pack]").forEach(b => b.addEventListener("click", () => send("traderPack", { id: b.dataset.traderPack })));
}
export function openTrader() {
  traderOpen = true; $("globalTrader").hidden = false; $("traderMessage").textContent = ""; renderTrader();
}
export function isTraderOpen() { return traderOpen; }
export function closeTrader() {
  if (!traderOpen) return;
  traderOpen = false; $("globalTrader").hidden = true;
}
$("traderClose")?.addEventListener("click", closeTrader);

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
export function showPackRoll(packId, rewardId, premium = false) {
  const pack = premium ? TRADER_PACKS[packId] : PACKS[packId];
  if (!pack || !ABILITIES[rewardId] || !Array.isArray(pack.abilities) || !pack.abilities.length || !pack.abilities.includes(rewardId)) return;
  const body = premium ? $("traderBody") : $("powerBody");
  if (!body) return;

  // The server has already rolled and committed rewardId before it sends this
  // event. Repeating the pack pool is purely visual; it never rerolls the prize.
  document.querySelectorAll(".packRollOverlay").forEach((old) => old.remove());
  // Filler cards after the winner keep the strip full on the right of the marker when it stops.
  const winnerIndex = pack.abilities.length * 3;
  const sequence = [...pack.abilities, ...pack.abilities, ...pack.abilities, rewardId, ...pack.abilities];
  const cards = sequence.map((id, i) => `<div class="packRollItem ${i === winnerIndex ? "winner" : ""}"><span>${ABILITIES[id].icon}</span><b>${esc(ABILITIES[id].name)}</b></div>`).join("");
  const overlay = document.createElement("div"); overlay.className = "packRollOverlay";
  overlay.innerHTML = `<div class="packRollTitle">${esc(pack.name)} · Rolling…</div><div class="packRollWindow"><div class="packRollTrack">${cards}</div></div><p class="packRollHint">The prize was selected using the pack odds before the roll began.</p>`;
  document.body.append(overlay);

  const track = overlay.querySelector(".packRollTrack");
  const rollWindow = overlay.querySelector(".packRollWindow");
  const winner = track?.children[winnerIndex];
  if (!track || !rollWindow || !winner) { overlay.remove(); return; }

  // Reset, measure actual rendered geometry (including responsive widths and
  // CSS gaps), then centre the winning card under the fixed gold indicator.
  // This avoids hard-coded card/viewport widths and prevents near-miss stops.
  track.style.transition = "none";
  track.style.transform = "translateX(0px)";
  void track.offsetWidth;
  requestAnimationFrame(() => {
    if (!overlay.isConnected) return;
    const shift = packRollOffset(rollWindow.getBoundingClientRect(), winner.getBoundingClientRect());
    track.style.transition = "transform 4.8s cubic-bezier(.08,.72,.08,1)";
    track.style.transform = `translateX(${shift}px)`;
  });
  const finish = () => {
    const heading = overlay.querySelector(".packRollTitle");
    if (heading) heading.textContent = `You won: ${ABILITIES[rewardId].name} ${ABILITIES[rewardId].icon}`;
    overlay.classList.add("complete");
  };
  track.addEventListener("transitionend", (event) => {
    if (event.propertyName === "transform") finish();
  }, { once: true });
  setTimeout(() => { if (overlay.isConnected) finish(); }, 5200);
  setTimeout(() => overlay.remove(), 8500);
}

export function showResult(ok, message) {
  note = message || (ok ? "Saved!" : "That action could not be completed.");
  if (traderOpen) { $("traderMessage").textContent = note; renderTrader(); }
  if (opened) render();
}
export function selectTab(next) { tab = ["upgrades", "ultra", "ship", "packs", "loadout", "rebirth"].includes(next) ? next : "upgrades"; captureSlot = -1; render(); }

const RESERVED = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "ShiftLeft", "ShiftRight"]);
export function captureKey(e) {
  if (!opened) return false;
  if (captureTokenAbility) {
    e.preventDefault(); e.stopImmediatePropagation();
    if (RESERVED.has(e.code) || e.code === "ShiftLeft" || e.code === "ShiftRight" || !e.code || e.code === "Unidentified") { note="WASD, E/Q and Shift are reserved. Choose another key."; render(); return true; }
    const id=captureTokenAbility; captureTokenAbility=null; state.tokenBindings[id]=e.code; note=`${id} is now bound to ${keyName(e.code)}.`; send("tokenBind",{id,code:e.code}); render(); return true;
  }
  if (captureSlot < 0) return false;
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
