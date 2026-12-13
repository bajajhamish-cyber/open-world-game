// ============================================================================
// v50 — THE 150-QUEST CHAIN (shared by the server and the page; keep both copies identical).
//
// * One quest at a time, in order. Only things you do WHILE a quest is your current quest count
//   towards it: fish you caught, levels you gained or tokens you earned before reaching it don't.
// * Land and sea are mixed. Quest 100 is the Elder Worldbreaker, quests 110-125 are about Eldritch
//   tokens and the things you buy, and quest 150 is "You".
// * Every quest is unique, and they get strictly harder: each quest has an estimated "effort" (minutes
//   of focused play for a player at that stage, counting what it needs from scratch, e.g. a ship to fish
//   from or a token ability to use), and the sizes below are chosen so effort rises at every step.
//   server/test/v50-quests.test.js checks that, and that every quest is unique.
// ============================================================================

// Minutes of play per unit (and a one-off "pre" cost for something the quest needs first).
// These are deliberate estimates; what matters is that they're consistent with each other.
const U = {
  enemy: 0.5, counter: 0.8, caveEnemy: 0.7, upgrade: 1.0, pack: 1.1, skill: 1.2, apostle: 4, key: 16,
  summonElite: 20, warden: 9, pvp: 4, traderPack: 22, ultra: 33, crew: 3,
  elite: { any: 5, ravager: 5.2, spellguard: 5.6, veteran: 6.1, windrunner: 7, stonebreaker: 8 },
  eliteTop: { any: 12, ravager: 12.5, spellguard: 13.4, veteran: 14.6, windrunner: 16.8, stonebreaker: 19.2 },
  roll: { any: 8, rare: 37.5, legendary: 125 },
  launch: 1, nameShip: 1, sail: 0.13, deepSail: 0.17, // per nautical mile (20 tiles)
  fish: { any: 0.25, 1: 0.47, 2: 0.93, 3: 2, 4: 5.4, 5: 24 }, // tier = "this rarity or better"
  unload: 0.5, // per 100 points of catch unloaded at a dock
  seaPack: 0.6, cannonHit: 0.2, plunder: 3, // plunder per 100 points
  sinkNpc: { npcFisher: 4, npcPirate: 7, npcMarine: 9 }, sinkPlayer: 12, ramSink: 8,
  chestHaul: 18, chest: { any: 22, golden: 70, cursed: 220 }, shipwright: 30, cosFit: 90,
  youDamage: 0.12, // per 1,000 damage
  tokenEarn: 150, tokenSpend: 155, tokenUse: 0.3,
};
const PRE = { ship: 8, fishing: 8, cannonShip: 25, ramShip: 120, tokenAbility: 205, nullIsle: 23, fortune: 16 };

export const VISITS = Object.freeze({
  power: { name: "Power Plaza", effort: 1.2 },
  clap: { name: "the Clap Shop", effort: 1.3 },
  trading: { name: "the Friends & Trading Plaza", effort: 2.6 },
  caverns: { name: "the Eldritch Caverns", effort: 4.5 },
  fortune: { name: "Fortune Isle", effort: 16.5 },
  legends: { name: "Legends Isle", effort: 18.5 },
  null: { name: "Null Isle", effort: 23 },
});
export const LAIR_NAMES = Object.freeze({ ravager: "Ravager", spellguard: "Spellguard", veteran: "Veteran", windrunner: "Windrunner", stonebreaker: "Stonebreaker" });
const TIER_NAMES = ["", "uncommon", "rare", "epic", "legendary", "mythical"];
// Only items anyone can always buy again (the two swords are one-per-server, so they can't be quest goals).
const TOKEN_ITEMS = Object.freeze({ medusasSword: ["Medusa's Sword", "purple", 205] });
export const QUEST_TOKEN_ITEMS = TOKEN_ITEMS;

const n = (x) => Number(x).toLocaleString("en-US");
const s = (k, one, many = one + "s") => (k === 1 ? one : many);

// kind, tag, unit, pre, text(amount). "fixed" quests always need exactly 1.
function spec(kind, tag = null, extra = {}) {
  const unit = extra.unit ?? (typeof U[kind] === "object" ? U[kind][tag ?? "any"] : U[kind]);
  return { kind, tag, unit, pre: extra.pre || 0, fixed: extra.fixed ? 1 : 0, text: extra.text, sea: !!extra.sea, distinct: !!extra.distinct };
}
const visit = (place) => spec("visit", place, { unit: VISITS[place].effort, fixed: true, sea: ["fortune", "legends", "null"].includes(place), text: () => `Visit ${VISITS[place].name}` });
const enemy = () => spec("enemy", null, { text: (a) => `Defeat ${n(a)} ${s(a, "wandering enemy", "wandering enemies")}` });
const counter = () => spec("counter", null, { text: (a) => `Counter ${n(a)} ${s(a, "jab")} with a well-timed swing` });
const level = (unit) => spec("level", null, { unit, text: (a) => `Gain ${n(a)} ${s(a, "level")}` });
// XP quests: "unit" is minutes per 1,000 XP at that stage (XP comes faster later, so later quests ask for far more).
const xp = (unit) => spec("xp", null, { unit, text: (a) => `Earn ${n(a * 1000)} XP` });
const upgrade = () => spec("upgrade", null, { text: (a) => `Buy ${n(a)} ${s(a, "stat upgrade")} in Power Plaza` });
const pack = () => spec("pack", null, { text: (a) => `Open ${n(a)} ability ${s(a, "pack")} in Power Plaza` });
const skill = () => spec("skill", null, { text: (a) => `Buy ${n(a)} skill ${s(a, "level")} with Skill Points` });
const caveEnemy = () => spec("caveEnemy", null, { text: (a) => `Defeat ${n(a)} ${s(a, "creature")} in the Eldritch Caverns` });
const apostle = () => spec("apostle", null, { text: (a) => `Defeat ${n(a)} ${s(a, "Apostle")}` });
const key = () => spec("key", null, { text: (a) => `Find ${n(a)} Apostle ${s(a, "Key")}` });
const summonElite = () => spec("summonElite", null, { text: (a) => `Summon ${n(a)} ${s(a, "elite")} with Apostle Keys` });
const warden = () => spec("warden", null, { text: (a) => `Help defeat the Cavern Warden ${a === 1 ? "once" : `${n(a)} times`}` });
const pvp = () => spec("pvp", null, { distinct: true, text: (a) => a === 1 ? "Defeat another player in a fair fight" : `Defeat ${n(a)} different players in a fair fight` });
const elite = (lair = null) => spec("elite", lair, { text: (a) => `Help defeat ${lair ? `the ${LAIR_NAMES[lair]}` : "any elite"} ${a === 1 ? "once" : `${n(a)} times`}` });
const eliteTop = (lair = null) => spec("eliteTop", lair, { text: (a) => `Win ${n(a)} ${lair ? LAIR_NAMES[lair] : "Elite"} ${s(a, "Cube")} (deal the most damage to ${lair ? `the ${LAIR_NAMES[lair]}` : "an elite"})` });
const traderPack = () => spec("traderPack", null, { text: (a) => `Buy ${n(a)} Global Trader ${s(a, "pack")}` });
const ultra = () => spec("ultra", null, { text: (a) => `Spend ${n(a)} Ultra ${s(a, "Point")}` });
const crew = () => spec("crew", null, { sea: true, distinct: true, text: (a) => `Join ${a === 1 ? "another player's ship" : `${n(a)} other players' ships`} as crew` });
const roll = (r = null) => spec("roll", r, { sea: true, text: (a) => r ? `Roll ${a === 1 ? "a" : n(a)} ${r}-or-better ${s(a, "ship")} at a dock` : `Roll ${n(a)} ${s(a, "ship")} at a dock` });
const launch = () => spec("launch", null, { sea: true, pre: PRE.ship, text: (a) => `Launch your ship${a === 1 ? "" : ` ${n(a)} times`}` });
const nameShip = () => spec("nameShip", null, { sea: true, pre: PRE.ship, fixed: true, text: () => "Give one of your ships a name (✏️ in the dock)" });
const sail = () => spec("sail", null, { sea: true, pre: PRE.ship, text: (a) => `Captain a ship for ${n(a)} nautical ${s(a, "mile")}` });
const deepSail = () => spec("deepSail", null, { sea: true, pre: PRE.ship, text: (a) => `Captain a ship ${n(a)} nautical ${s(a, "mile")} through the deep sea` });
const fish = (tier = null) => spec("fish", tier, { sea: true, pre: PRE.fishing, text: (a) => `Catch ${n(a)} ${tier ? `${TIER_NAMES[tier]}${tier < 5 ? "-or-better" : ""} ` : ""}${s(a, "fish", "fish")}` });
const unload = () => spec("unload", null, { sea: true, pre: PRE.fishing, text: (a) => `Unload catches worth ${n(a * 100)} points at the docks` });
const seaPack = () => spec("seaPack", null, { sea: true, pre: PRE.fortune, text: (a) => `Buy ${n(a)} ${s(a, "slot")} at the Fortune Isle Pack Stall` });
const cannonHit = () => spec("cannonHit", null, { sea: true, pre: PRE.cannonShip, text: (a) => `Hit ships with ${n(a)} ${s(a, "cannonball")}` });
const sinkNpc = (t) => spec("sinkNpc", t, { sea: true, pre: PRE.cannonShip, text: (a) => `Sink ${n(a)} ${{ npcFisher: "NPC fishing", npcPirate: "NPC pirate", npcMarine: "NPC marine" }[t]} ${s(a, "ship")}` });
const sinkPlayer = () => spec("sinkPlayer", null, { sea: true, pre: PRE.cannonShip, distinct: true, text: (a) => `Sink ships belonging to ${n(a)} different ${s(a, "player")}` });
const ramSink = () => spec("ramSink", null, { sea: true, pre: PRE.ramShip, text: (a) => `Ram and sink ${n(a)} ${s(a, "ship")}` });
const plunder = () => spec("plunder", null, { sea: true, pre: PRE.cannonShip, text: (a) => `Plunder ${n(a * 100)} points from sunken holds` });
const chestHaul = () => spec("chestHaul", null, { sea: true, pre: PRE.ship, text: (a) => `Haul ${n(a)} treasure ${s(a, "chest")} aboard` });
const chest = (t = null) => spec("chest", t, { sea: true, pre: PRE.ship, text: (a) => `Bring ${n(a)} ${t ? (t === "golden" ? "Golden" : "Cursed") : "treasure"} ${s(a, "chest")} home and open ${a === 1 ? "it" : "them"}` });
const shipwright = () => spec("shipwright", null, { sea: true, text: (a) => `Buy ${n(a)} Shipwright ${s(a, "upgrade")}` });
const cosFit = () => spec("cosFit", null, { sea: true, fixed: true, text: () => "Fit a chest cosmetic (sail, flag or wake) to a ship" });
const youDamage = () => spec("youDamage", null, { sea: true, pre: PRE.nullIsle, text: (a) => `Deal ${n(a * 1000)} damage to You on Null Isle` });
const times = (q, a) => ({ ...q, fixed: a }); // a quest with a set amount
const tokenEarn = () => spec("tokenEarn", null, { text: (a) => `Earn ${a === 1 ? "an" : n(a)} Eldritch ${s(a, "token")} (Elder Worldbreaker top damage, or 5% of the damage on You)` });
const tokenSpend = () => spec("tokenSpend", null, { text: (a) => `Spend ${a === 1 ? "an" : n(a)} Eldritch ${s(a, "token")} at the Keeper in the Eldritch Caverns` });
const tokenBuy = (id) => spec("tokenBuy", id, { fixed: true, unit: TOKEN_ITEMS[id][2], text: () => `Buy ${TOKEN_ITEMS[id][0]} from the Keeper (1 ${TOKEN_ITEMS[id][1]} token)` });
const tokenUse = () => spec("tokenUse", null, { pre: PRE.tokenAbility, text: (a) => `Use token abilities ${n(a)} times` });
const megaBoss = () => spec("megaBoss", null, { fixed: true, unit: 114, text: () => "Defeat the Elder Worldbreaker (deal at least 1% of its damage)" });
const summonMegaBoss = () => spec("summonMegaBoss", null, { fixed: true, unit: 106, text: () => "Summon the Elder Worldbreaker at a town fountain (needs all 5 Elite Cubes)" });
const you = () => spec("you", null, { fixed: true, sea: true, unit: 640, text: () => "Defeat You (deal at least 1% of its damage)" });

// The chain, in order. Comments show the rough stage.
const CHAIN = [
  // 1-99: land and sea, from your first enemy to summoning the Elder Worldbreaker
  enemy(), visit("power"), visit("clap"), enemy(), counter(), upgrade(), pack(), visit("trading"), upgrade(), counter(), pack(), pvp(), visit("caverns"),
  level(1.2), elite("ravager"), caveEnemy(), enemy(), elite("windrunner"), roll(), nameShip(), launch(), sail(), deepSail(), fish(), unload(), pvp(), elite("veteran"),
  eliteTop("spellguard"), fish(1), visit("fortune"), elite("spellguard"), seaPack(), visit("legends"), eliteTop("stonebreaker"), sail(), apostle(), fish(2),
  visit("null"), eliteTop(), xp(5), cannonHit(), chestHaul(), warden(), elite("windrunner"), sinkNpc("npcFisher"), chest(), elite("veteran"), plunder(), key(),
  roll("rare"), fish(3), unload(), sinkNpc("npcPirate"), fish(1), summonElite(), cannonHit(), elite("ravager"), sinkNpc("npcMarine"), eliteTop("veteran"),
  warden(), plunder(), key(), sinkPlayer(), eliteTop("ravager"), fish(4), chest(), sinkNpc("npcPirate"), elite(), fish(5), sinkNpc("npcFisher"), cannonHit(),
  shipwright(), chestHaul(), warden(), elite("stonebreaker"), traderPack(), eliteTop("windrunner"), xp(1.25), sinkNpc("npcMarine"), eliteTop(), sinkPlayer(),
  chest(), seaPack(), fish(2), chest("golden"), summonElite(), sail(), fish(), elite("spellguard"), deepSail(), unload(), counter(), cosFit(), apostle(),
  fish(4), elite("stonebreaker"), caveEnemy(), enemy(), summonMegaBoss(),
  // 100-109: the Elder Worldbreaker and beyond
  megaBoss(), unload(), warden(), roll("legendary"), fish(4), deepSail(), eliteTop("veteran"), chestHaul(), sinkNpc("npcMarine"), chest("golden"),
  // 110-125: Eldritch tokens and the things you buy
  times(tokenEarn(), 1), times(tokenSpend(), 1), times(ultra(), 5), times(traderPack(), 8), times(shipwright(), 6), tokenBuy("medusasSword"), times(tokenUse(), 10),
  times(ultra(), 7),
  times(shipwright(), 8), times(tokenUse(), 150), times(ultra(), 8), times(shipwright(), 9), times(tokenUse(), 270), times(tokenEarn(), 2), times(tokenSpend(), 2),
  times(ultra(), 10),
  // 126-149: the hardest things on land and sea
  eliteTop("stonebreaker"), key(), chest("golden"), fish(5), ramSink(), chestHaul(), sinkNpc("npcPirate"), chest(), plunder(), eliteTop("ravager"), sinkNpc("npcMarine"),
  times(chest("cursed"), 2), cannonHit(), fish(3), eliteTop(), sinkNpc("npcFisher"), youDamage(), ramSink(), apostle(), sail(), youDamage(), caveEnemy(), xp(0.33), youDamage(),
 
  // 150
  you(),
];

// Target effort curve (minutes): 1 → ~100 by quest 99, the Elder Worldbreaker at 100, then up to You at 150.
export function questTarget(i) { // i = quest number 1..150
  if (i <= 99) return 1 + 99 * ((i - 1) / 98) ** 1.6;
  if (i <= 109) return 112 * (145 / 112) ** ((i - 101) / 8);
  if (i <= 125) return 150 * (330 / 150) ** ((i - 110) / 15);
  return 345 * (600 / 345) ** ((i - 126) / 23);
}

const MIN_STEP = 1.012;
function build() {
  const out = []; let prev = 0;
  CHAIN.forEach((q, k) => {
    const i = k + 1;
    let amount = q.fixed || Math.max(1, Math.round((questTarget(i) - q.pre) / q.unit));
    if (!q.fixed) while (q.pre + amount * q.unit < prev * MIN_STEP + 0.01) amount++; // every quest at least 1.2% harder
    const effort = Math.round((q.pre + amount * q.unit) * 100) / 100;
    out.push(Object.freeze({ n: i, kind: q.kind, tag: q.tag, amount, effort, distinct: q.distinct, sea: q.sea, text: q.text(amount),
      reward: questReward(i, effort) }));
    prev = effort;
  });
  return Object.freeze(out);
}
// Rewards go up by 10 every 10 quests: quests 1-10 give 10 points and 10 XP, 11-20 give 20, ... 141-150 give 150.
// Every 10th quest also adds a few doubloons. Modest on purpose.
export function questReward(i, effort) {
  void effort;
  const tier = 10 * Math.ceil(i / 10);
  return Object.freeze({ points: tier, xp: tier, doubloons: i % 10 === 0 ? 5 + Math.floor(i / 5) : 0 });
}

export const QUESTS = build();
export const QUEST_COUNT = QUESTS.length; // 150
export const questAt = (num) => QUESTS[num - 1] || null; // num = 1..150; 151 means "all done"
