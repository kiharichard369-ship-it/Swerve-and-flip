export const DIFFICULTIES = ["easy", "hard", "nightmare"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

// Hard now uses the former Easy rules; old Hard share receipts still replay under
// their original 45-degree landing tolerance and standard wind.
export const DEFAULT_DIFFICULTY: Difficulty = "hard";

export type DifficultyRules = { landingTolerance: number; windScale: number };

export const LEGACY_HARD_RULES: Readonly<DifficultyRules> = { landingTolerance: 45, windScale: 1 };

export const DIFFICULTY_RULES: Record<Difficulty, DifficultyRules> = {
  easy: { landingTolerance: 170, windScale: 0.1 },
  hard: { landingTolerance: 100, windScale: 0.4 },
  nightmare: { landingTolerance: 25, windScale: 1.3 },
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: "Easy",
  hard: "Hard",
  nightmare: "Nightmare",
};

export const DIFFICULTY_DESCRIPTIONS: Record<Difficulty, string> = {
  easy: "Almost any-angle landings and nearly no wind",
  hard: "Very forgiving landings and light wind",
  nightmare: "The narrowest landing window and stronger wind",
};

export function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === "string" && (DIFFICULTIES as readonly string[]).includes(value);
}

export function parseDifficulty(value: unknown, fallback: Difficulty = DEFAULT_DIFFICULTY): Difficulty | null {
  if (value === undefined || value === null || value === "") return fallback;
  return isDifficulty(value) ? value : null;
}
