import { isDailyShareEligible, shareProof } from "../src/shared/share-policy";
import type { ShareProof } from "../src/shared/share-policy";

let failed = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) failed++;
};

check("the first three daily runs can be shared", [1, 2, 3].every(isDailyShareEligible));
check("the fourth and later runs cannot be shared", [4, 5, 10_000].every((run) => !isDailyShareEligible(run)));
check("zero, negative, fractional and unsafe ordinals are ineligible", [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY].every((run) => !isDailyShareEligible(run)));

const first: ShareProof = { dm: 123, ticks: 456, reason: "fall", flips: 2, backs: 1, hops: 4 };
check("equivalent replay summaries produce the same receipt proof", shareProof(first) === shareProof({ ...first }));
check("a changed result detail cannot reuse the receipt proof", shareProof(first) !== shareProof({ ...first, flips: 3 }));

if (failed) {
  console.log(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nall checks passed");
