// Lucky XP: any XP you earn has a small chance to come in several times bigger.
// Everyone starts at a 1% chance of 3× XP. The upgrade's three levels make it 1.5% for 3.5×, 3% for 4×, then 5% for 5×.
// (Same file in server/src/shared and site/js/shared.)
export const LUCKY_XP_CHANCES = [0.01, 0.015, 0.03, 0.05];
export const LUCKY_XP_MULTS = [3, 3.5, 4, 5];
export const LUCKY_XP_MAX = 3;
const lvl = (level) => Math.max(0, Math.min(LUCKY_XP_MAX, Math.floor(Number(level) || 0)));
export const luckyXpChance = (level) => LUCKY_XP_CHANCES[lvl(level)];
export const luckyXpMult = (level) => LUCKY_XP_MULTS[lvl(level)];
// what the next level costs, where level = how many you already have. Each level costs twice the one before.
export const luckyXpCost = (level) => lvl(level) >= LUCKY_XP_MAX ? null : { points: 1000 * 2 ** lvl(level), skillPoints: 10 * 2 ** lvl(level), doubloons: 100 * 2 ** lvl(level) };
// Skill Points spent on the levels you have (taken off when a lost level hands Skill Points back)
export const luckyXpSkillPointsSpent = (level) => { let n = 0; for (let i = 0; i < lvl(level); i++) n += luckyXpCost(i).skillPoints; return n; };
