import { Sim, generateArena, simulate, toDm, validate, rankScore } from "../src/shared/sim";
import { DAILY_SHAREABLE_RUNS } from "../src/shared/constants";
import { DIFFICULTIES, DIFFICULTY_RULES, LEGACY_HARD_RULES, type Difficulty, type DifficultyRules } from "../src/shared/difficulty";

let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? `   ${info}` : ""}`);
  if (!ok) failed++;
};

const a = generateArena("2026-11-25");
check("arena is deterministic", JSON.stringify(a) === JSON.stringify(generateArena("2026-11-25")));
check("different dates differ", JSON.stringify(a) !== JSON.stringify(generateArena("2026-11-26")));
check("only the first three runs can be shared", DAILY_SHAREABLE_RUNS === 3, `shareable=${DAILY_SHAREABLE_RUNS}`);
check("landing tolerance gets stricter by mode", DIFFICULTY_RULES.easy.landingTolerance > DIFFICULTY_RULES.hard.landingTolerance
  && DIFFICULTY_RULES.hard.landingTolerance > DIFFICULTY_RULES.nightmare.landingTolerance);
check("Easy is extremely forgiving and uses minimal wind", DIFFICULTY_RULES.easy.landingTolerance > 90
  && DIFFICULTY_RULES.easy.landingTolerance === 150 && DIFFICULTY_RULES.easy.windScale === 0.25);
check("Hard now uses the former Easy rules", DIFFICULTY_RULES.hard.landingTolerance === 70 && DIFFICULTY_RULES.hard.windScale === 0.7);
check("Nightmare retains its previous strict rules", DIFFICULTY_RULES.nightmare.landingTolerance === 25
  && DIFFICULTY_RULES.nightmare.windScale === 1.3);
check("wind grows from Easy through Hard to Nightmare", DIFFICULTY_RULES.easy.windScale < DIFFICULTY_RULES.hard.windScale
  && DIFFICULTY_RULES.hard.windScale < DIFFICULTY_RULES.nightmare.windScale);

function landingAt(difficulty: Difficulty, angle: number, rules?: DifficultyRules) {
  const s = new Sim({ wind: [], hills: [] }, difficulty, rules);
  s.grounded = false; s.y = 1.3; s.vy = -0.1; s.theta = angle;
  s.step(); s.step();
  return s;
}
check("Easy lands at 120° while Hard rejects the same landing", !landingAt("easy", 120).done && landingAt("hard", 120).reason === "fall");
check("Hard lands at an angle rejected by Nightmare", !landingAt("hard", 35).done && landingAt("nightmare", 35).reason === "fall");
check("legacy Hard physics still replay a pre-rebalance landing", landingAt("hard", 50, LEGACY_HARD_RULES).reason === "fall"
  && !landingAt("hard", 50).done);
check("cloning preserves the chosen difficulty", new Sim(a, "nightmare").clone().difficulty === "nightmare");

const idle = simulate(a, []);
check("idle ends at 600 ticks", idle.reason === "idle" && idle.ticks === 600, JSON.stringify(idle));

{
  const s = new Sim(a);
  s.input(1);
  while (!s.done && s.t < 3000) {
    s.step();
    s.lastInput = s.t;
  }
  check("hold-from-ground falls within 2 hops", s.reason === "fall" && s.hops <= 2, `hops=${s.hops}`);
}

let bad = 0;
for (const difficulty of DIFFICULTIES) {
  for (let seed = 1; seed <= 40; seed++) {
    let r = (seed * 2654435761) >>> 0;
    const rnd = () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296;
    const arena = generateArena(`2026-11-${10 + (seed % 15)}`);
    const s = new Sim(arena, difficulty);
    const ev: [number, -1 | 0 | 1][] = [];
    let held = 0;
    while (!s.done && s.t < 4000) {
      if (rnd() < 0.04) {
        const c = rnd() < 0.5 ? -1 : 1;
        s.input(c);
        ev.push([s.t, c]);
        held = c;
      } else if (held && rnd() < 0.08) {
        s.input(0);
        ev.push([s.t, 0]);
        held = 0;
      }
      s.step();
    }
    const res = simulate(arena, validate({ ev })!, difficulty);
    if (res.dm !== toDm(s.x) || res.ticks !== s.t || res.reason !== s.reason) bad++;
  }
}
check("client/server replay parity (40 random runs per difficulty)", bad === 0, `mismatches=${bad}`);
check("validate rejects bad codes", validate({ ev: [[1, 5]] }) === null);
check("validate rejects too many events", validate({ ev: Array(4001).fill([0, 0]) }) === null);
check("validate rejects malformed event tuples", validate({ ev: [[1, 1, 7]] }) === null);
check("rankScore: more displacement wins", rankScore(100, 900) > rankScore(99, 100));
check("rankScore: tie goes to fewer ticks", rankScore(100, 500) > rankScore(100, 900));

if (failed) {
  console.log(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nall checks passed");
