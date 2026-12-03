export const DIFFICULTIES = ["easy", "hard", "nightmare"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

// Hard preserves the original game's 45-degree landing rule and existing scores.
export const DEFAULT_DIFFICULTY: Difficulty = "hard";

export const DIFFICULTY_RULES: Record<Difficulty, { landingTolerance: number; windScale: number }> = {
  easy: { landingTolerance: 70, windScale: 0.7 },
  hard: { landingTolerance: 45, windScale: 1 },
  nightmare: { landingTolerance: 25, windScale: 1.3 },
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: "Easy",
  hard: "Hard",
  nightmare: "Nightmare",
};

export const DIFFICULTY_DESCRIPTIONS: Record<Difficulty, string> = {
  easy: "Forgiving landings and calmer wind",
  hard: "A tighter landing window and standard wind",
  nightmare: "The narrowest landing window and stronger wind",
};

export function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === "string" && (DIFFICULTIES as readonly string[]).includes(value);
}

export function parseDifficulty(value: unknown, fallback: Difficulty = DEFAULT_DIFFICULTY): Difficulty | null {
  if (value === undefined || value === null || value === "") return fallback;
  return isDifficulty(value) ? value : null;
}
