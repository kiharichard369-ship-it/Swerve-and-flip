import type { End } from "./sim";
import type { Difficulty } from "./difficulty";
import { DAILY_SHAREABLE_RUNS } from "./constants";

export type ShareProof = {
  dm: number;
  ticks: number;
  reason: End;
  flips: number;
  backs: number;
  hops: number;
};

export function isDailyShareEligible(runNumber: number) {
  return Number.isSafeInteger(runNumber) && runNumber >= 1 && runNumber <= DAILY_SHAREABLE_RUNS;
}

export function legacyShareProof(result: ShareProof) {
  return JSON.stringify({
    dm: result.dm,
    ticks: result.ticks,
    reason: result.reason,
    flips: result.flips,
    backs: result.backs,
    hops: result.hops,
  });
}

export function shareProof(result: ShareProof, difficulty: Difficulty) {
  return JSON.stringify({ difficulty, ...JSON.parse(legacyShareProof(result)) as ShareProof });
}
