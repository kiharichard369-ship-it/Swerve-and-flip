import { Sim, generateArena, toDm } from "../src/shared/sim";

function planned(arena: ReturnType<typeof generateArena>, jitter: number, seed: number) {
  let r = seed;
  const rnd = () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296;
  const s = new Sim(arena);
  let guard = 0;
  while (!s.done && guard++ < 18000) {
    if (!s.grounded || s.squat < 5) {
      s.step();
      continue;
    }
    let best: { dx: number; side: number; h: number } | null = null;
    for (const side of [1, 0] as const) {
      for (let h = 0; h <= 34; h++) {
        if (side === 0 && h > 0) continue;
        const c = s.clone();
        if (side) c.input(side);
        let held = 0;
        let ok = false;
        for (let k = 0; k < 80 && !c.done; k++) {
          if (side && held === h) c.input(0);
          held++;
          const air = !c.grounded;
          c.step();
          if (air && c.grounded) {
            ok = true;
            break;
          }
        }
        if (ok && !c.done && (!best || c.x - s.x > best.dx)) best = { dx: c.x - s.x, side, h };
      }
    }
    const side = best ? best.side : 0;
    const h = (best ? best.h : 0) + Math.round((rnd() * 2 - 1) * jitter);
    if (side) s.input(side as 1);
    let held = 0;
    for (let k = 0; k < 80 && !s.done; k++) {
      if (side && held === h) s.input(0);
      held++;
      const air = !s.grounded;
      s.step();
      if (air && s.grounded) break;
    }
    s.lastInput = s.t;
  }
  return s;
}

const arena = generateArena("2026-11-25");
const perfect = planned(arena, 0, 1);
console.log(
  "perfect timing:",
  perfect.reason,
  `${(toDm(perfect.x) / 10).toFixed(1)} m`,
  "(expect reason=cap, ~2400+ m)",
);
for (const jitter of [1, 2, 4]) {
  const d: number[] = [];
  for (let sd = 1; sd <= 30; sd++) d.push(toDm(planned(arena, jitter, sd * 7919).x) / 10);
  d.sort((p, q) => p - q);
  console.log(
    `timing error +-${jitter} ticks: median ${d[15]} m, p10 ${d[3]} m, p90 ${d[27]} m (expect median roughly 10-30 m)`,
  );
}
