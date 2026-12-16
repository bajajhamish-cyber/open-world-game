// ============================================================================
// SHARED CINEMATIC TIMINGS (v50). The copy in site/js/shared and the copy in server/src/shared MUST stay identical.
// The page plays each cinematic for exactly this long; the server keeps everyone who's watching frozen and
// untouchable for the same window (plus a little latency grace). Skipping ends your own protection early.
// ============================================================================
export const CINEMA_MS = Object.freeze({
  king: 17000,          // the King is beaten in a duel, the crown falls, the winner puts it on
  kingAsleep: 15000,    // the King was standing still: they're asleep, you poke them, then take the crown
  worldbreaker: 25000,  // Elder Worldbreaker, Cavern Warden and Blackbeard: a full fight, cut like an anime, then the final blow
  warden: 25000,
  blackbeard: 22500,
  you: 28000,           // "You": opens on its eye first
  release: 25000,       // Update 50 opens: everyone online fights across the island and finds the sea (can't be skipped)
  ascension: 30000,     // v51-53 (the waves, rebirth, Heaven): each player sees it once, the first time they come on after it
  swordOfLife: 16000,   // the five one-of-a-kind token buys, shown to the whole server
  swordOfDeath: 16000,
  godComplex: 15500,
  dictator: 16000,
  theOne: 16000,
});
export const RELEASE_REVEAL_MS = 8200;   // the map reveal that follows the release cinematic (also can't be skipped)
export const CINEMA_TEAM_MAX = 10;       // the top 10 by damage are in the film (finisher first); everyone who fought watches it
export const CINEMA_UNSKIPPABLE = Object.freeze(["release"]);
export const KING_ASLEEP_MS = 20_000;    // a King who hasn't moved or attacked for this long is "asleep"
