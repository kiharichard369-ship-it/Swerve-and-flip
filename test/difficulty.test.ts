import { DIFFICULTIES, DEFAULT_DIFFICULTY, parseDifficulty } from "../src/shared/difficulty";
import { K } from "../src/server/keys";

let failed = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) failed++;
};

const date = "2026-12-03";
const user = "t2_example";
const boards = DIFFICULTIES.map((difficulty) => K.board(date, difficulty));
const bests = DIFFICULTIES.map((difficulty) => K.best(date, user, difficulty));

check("all three difficulties parse and missing mode defaults to Hard", DIFFICULTIES.every((mode) => parseDifficulty(mode) === mode)
  && parseDifficulty(undefined) === DEFAULT_DIFFICULTY && DEFAULT_DIFFICULTY === "hard");
check("invalid difficulty is rejected", parseDifficulty("impossible") === null);
check("leaderboards are separate, with Hard retaining its legacy key", new Set(boards).size === 3 && K.board(date, "hard") === `lb:${date}`);
check("daily bests are separate, with Hard retaining its legacy key", new Set(bests).size === 3
  && K.best(date, user, "hard") === `best:${date}:${user}`);
check("run ordinals and share receipts remain single per-account daily keys", K.runs(date, user) === `runs:${date}:${user}`
  && K.shareReceipts(date, user) === `share:${date}:${user}`);

if (failed) {
  console.log(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nall checks passed");
