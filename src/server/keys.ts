import { DEFAULT_DIFFICULTY, type Difficulty } from "../shared/difficulty";

export const TTL = 14 * 24 * 60 * 60;
export const STREAK_TTL = 30 * 24 * 60 * 60;
export const dayKey = (date = new Date()) => date.toISOString().slice(0, 10);

export const K = {
  board: (date: string, difficulty: Difficulty = DEFAULT_DIFFICULTY) =>
    difficulty === "hard" ? `lb:${date}` : `lb:${date}:${difficulty}`,
  // Legacy ten-run counter retained for deletion cleanup after upgrades.
  attempts: (date: string, userId: string) => `att:${date}:${userId}`,
  runs: (date: string, userId: string) => `runs:${date}:${userId}`,
  players: (date: string) => `players:${date}`,
  deleted: (date: string) => `deleted:${date}`,
  shareReceipts: (date: string, userId: string) => `share:${date}:${userId}`,
  best: (date: string, userId: string, difficulty: Difficulty = DEFAULT_DIFFICULTY) =>
    difficulty === "hard" ? `best:${date}:${userId}` : `best:${date}:${userId}:${difficulty}`,
  streak: (userId: string) => `streak:${userId}`,
  post: (date: string) => `post:${date}`,
  sticky: (date: string) => `post:${date}:sticky`,
  postDate: (postId: string) => `post-id:${postId}:date`,
};
