import { Hono } from "hono";
import { randomUUID } from "node:crypto";
import { context, reddit, redis } from "@devvit/web/server";
import { DAILY_SHAREABLE_RUNS } from "../../shared/constants";
import { DIFFICULTY_LABELS, LEGACY_HARD_RULES, parseDifficulty } from "../../shared/difficulty";
import { generateArena, rankScore, simulate, validate } from "../../shared/sim";
import { isDailyShareEligible, legacyShareProof, shareProof } from "../../shared/share-policy";
import { K, STREAK_TTL, TTL, dayKey } from "../keys";

export const api = new Hono();

function decode(score: number) {
  const dm = Math.floor(score / 100000);
  return { dm, ticks: 99999 - (score - dm * 100000) };
}

function meters(dm: number) {
  return `${dm >= 0 ? "+" : ""}${(dm / 10).toFixed(1)} m`;
}

function isDayKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function acceptedRunDate(value: unknown) {
  if (!isDayKey(value)) return null;
  if (value === dayKey()) return value;
  const previousDuringRunGrace = dayKey(new Date(Date.now() - 5 * 60 * 1000));
  return value === previousDuringRunGrace ? value : null;
}

function safeSnoovatar(url: string | undefined) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const allowed = ["reddit.com", "redditmedia.com", "redditstatic.com", "redd.it"];
    if (parsed.protocol !== "https:" || !allowed.some((domain) => host === domain || host.endsWith(`.${domain}`))) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function streakDayBefore(date: string) {
  return dayKey(new Date(Date.parse(`${date}T00:00:00.000Z`) - 86400000));
}

function receiptTtl(date: string) {
  const expiry = Date.parse(`${date}T00:00:00.000Z`) + TTL * 1000;
  return Math.max(1, Math.floor((expiry - Date.now()) / 1000));
}

async function incrementRunNumber(date: string, userId: string) {
  const key = K.runs(date, userId);
  const playersKey = K.players(date);
  const deletedKey = K.deleted(date);
  for (let attempt = 0; attempt < 8; attempt++) {
    const transaction = await redis.watch(key, playersKey, deletedKey);
    let multiStarted = false;
    let closed = false;
    try {
      if (await redis.get(deletedKey)) {
        await transaction.unwatch();
        closed = true;
        return null;
      }
      await transaction.multi();
      multiStarted = true;
      await transaction.incrBy(key, 1);
      await transaction.expire(key, receiptTtl(date));
      await transaction.zAdd(playersKey, { member: userId, score: 0 });
      await transaction.expire(playersKey, receiptTtl(date));
      const result = await transaction.exec();
      closed = true;
      if (result !== null) return Number(result[0]);
    } finally {
      if (!closed) {
        if (multiStarted) await transaction.discard().catch(() => undefined);
        else await transaction.unwatch().catch(() => undefined);
      }
    }
  }
  throw new Error("Could not assign this run a daily ordinal after concurrent updates.");
}

async function writeReceipt(date: string, userId: string, token: string, value: string) {
  const key = K.shareReceipts(date, userId);
  const deletedKey = K.deleted(date);
  for (let attempt = 0; attempt < 8; attempt++) {
    const transaction = await redis.watch(key, deletedKey);
    let multiStarted = false;
    let closed = false;
    try {
      if (await redis.get(deletedKey)) {
        await transaction.unwatch();
        closed = true;
        return false;
      }
      await transaction.multi();
      multiStarted = true;
      await transaction.hSet(key, { [token]: value });
      await transaction.expire(key, receiptTtl(date));
      const result = await transaction.exec();
      closed = true;
      if (result !== null) return true;
    } finally {
      if (!closed) {
        if (multiStarted) await transaction.discard().catch(() => undefined);
        else await transaction.unwatch().catch(() => undefined);
      }
    }
  }
  return false;
}

async function recordBest(date: string, userId: string, difficulty: "easy" | "hard" | "nightmare", score: number): Promise<number | null> {
  const bestKey = K.best(date, userId, difficulty);
  const boardKey = K.board(date, difficulty);
  const deletedKey = K.deleted(date);
  for (let attempt = 0; attempt < 8; attempt++) {
    const transaction = await redis.watch(bestKey, deletedKey);
    let multiStarted = false;
    let closed = false;
    try {
      if (await redis.get(deletedKey)) {
        await transaction.unwatch();
        closed = true;
        return null;
      }
      const previousRaw = await redis.get(bestKey);
      const previous = previousRaw === undefined ? undefined : Number(previousRaw);
      await transaction.multi();
      multiStarted = true;
      if (previous !== undefined && Number.isFinite(previous) && score <= previous) {
        const result = await transaction.exec();
        closed = true;
        if (result !== null) return previous;
        continue;
      }
      await transaction.set(bestKey, String(score));
      await transaction.expire(bestKey, TTL);
      await transaction.zAdd(boardKey, { member: userId, score });
      await transaction.expire(boardKey, TTL);
      const result = await transaction.exec();
      closed = true;
      if (result !== null) return score;
    } finally {
      if (!closed) {
        if (multiStarted) await transaction.discard().catch(() => undefined);
        else await transaction.unwatch().catch(() => undefined);
      }
    }
  }
  throw new Error("Could not record this run after concurrent updates.");
}

api.get("/init", async (c) => {
  const userId = context.userId;
  if (!userId) return c.json({ error: "Please sign in to Reddit to play." }, 401);
  const difficulty = parseDifficulty(c.req.query("difficulty"));
  if (!difficulty) return c.json({ error: "Choose Easy, Hard or Nightmare." }, 400);
  const date = dayKey();
  if (await redis.get(K.deleted(date))) {
    return c.json({ error: "Today’s game post was removed. Ask a moderator to create a replacement post." }, 410);
  }
  const used = Number((await redis.get(K.runs(date, userId))) ?? 0);
  const bestRaw = await redis.get(K.best(date, userId, difficulty));
  const rankIndex = await redis.zRank(K.board(date, difficulty), userId);
  const total = await redis.zCard(K.board(date, difficulty));
  const streak = await redis.hGetAll(K.streak(userId));
  return c.json({
    date,
    difficulty,
    arena: generateArena(date),
    runsToday: used,
    best: bestRaw === undefined ? null : decode(Number(bestRaw)).dm,
    rank: rankIndex === undefined ? null : total - rankIndex,
    total,
    streak: Number(streak?.count ?? 0),
  });
});

api.post("/submit", async (c) => {
  const userId = context.userId;
  if (!userId) return c.json({ error: "Please sign in to Reddit to submit a run." }, 401);
  const body = await c.req.json().catch(() => null);
  const events = validate(body);
  if (!events) return c.json({ error: "The run input was not valid." }, 400);
  const difficulty = parseDifficulty((body as { difficulty?: unknown } | null)?.difficulty);
  if (!difficulty) return c.json({ error: "Choose Easy, Hard or Nightmare." }, 400);

  const date = acceptedRunDate((body as { date?: unknown } | null)?.date);
  if (!date) return c.json({ error: "The UTC day changed. Return to the menu to load today’s course, then start a new run." }, 409);

  const runNumber = await incrementRunNumber(date, userId);
  if (runNumber === null) return c.json({ error: "This daily game post was removed before the run could be recorded." }, 410);

  const result = simulate(generateArena(date), events, difficulty);
  const score = rankScore(result.dm, result.ticks);
  const bestScore = await recordBest(date, userId, difficulty, score);
  if (bestScore === null) {
    return c.json({ error: "This daily game post was removed before the run could be recorded." }, 410);
  }

  let shareToken: string | null = null;
  if (isDailyShareEligible(runNumber)) {
    const token = randomUUID();
    const receipt = JSON.stringify({ runNumber, difficulty, proof: shareProof(result, difficulty) });
    try {
      if (await writeReceipt(date, userId, token, receipt)) shareToken = token;
    } catch {
      shareToken = null;
    }
  }

  const streak = await redis.hGetAll(K.streak(userId));
  let streakCount = Number(streak?.count ?? 0);
  if (!streak?.last || streak.last < date) {
    streakCount = streak?.last === streakDayBefore(date) ? streakCount + 1 : 1;
    await redis.hSet(K.streak(userId), { last: date, count: String(streakCount) });
    await redis.expire(K.streak(userId), STREAK_TTL);
  }

  const total = await redis.zCard(K.board(date, difficulty));
  const rankIndex = await redis.zRank(K.board(date, difficulty), userId);
  return c.json({
    ...result,
    best: decode(bestScore).dm,
    difficulty,
    runNumber,
    shareToken,
    date,
    streak: streakCount,
    rank: rankIndex === undefined ? null : total - rankIndex,
    total,
  });
});

api.get("/leaderboard", async (c) => {
  if (!context.userId) return c.json({ error: "Please sign in to view the leaderboard." }, 401);
  const difficulty = parseDifficulty(c.req.query("difficulty"));
  if (!difficulty) return c.json({ error: "Choose Easy, Hard or Nightmare." }, 400);
  const rows = await redis.zRange(K.board(dayKey(), difficulty), 0, 9, { by: "rank", reverse: true });
  const out = await Promise.all(rows.map(async (row) => {
    const [user, streak] = await Promise.all([
      reddit.getUserById(row.member as `t2_${string}`).catch(() => undefined),
      redis.hGetAll(K.streak(row.member)).catch(() => undefined),
    ]);
    const name = user?.username ?? "[deleted]";
    const avatar = user ? await reddit.getSnoovatarUrl(name).catch(() => undefined) : undefined;
    return {
      name,
      dm: decode(row.score).dm,
      snoovatar: safeSnoovatar(avatar),
      streak: user ? Number(streak?.count ?? 0) : 0,
    };
  }));
  return c.json(out);
});

api.post("/share", async (c) => {
  const userId = context.userId;
  if (!userId) return c.json({ error: "Please sign in to share a score." }, 401);
  const body = await c.req.json().catch(() => null) as { date?: unknown; shareToken?: unknown; difficulty?: unknown } | null;
  const events = validate(body);
  const date = isDayKey(body?.date) ? body.date : null;
  const difficulty = parseDifficulty(body?.difficulty);
  const shareToken = typeof body?.shareToken === "string" && /^[0-9a-f-]{36}$/i.test(body.shareToken)
    ? body.shareToken
    : null;
  if (!events || !date || !difficulty || !shareToken || !context.postId) {
    return c.json({ error: "That score could not be verified." }, 400);
  }

  const receiptKey = K.shareReceipts(date, userId);
  const receiptRaw = await redis.hGet(receiptKey, shareToken);
  if (!receiptRaw) return c.json({ error: "This run is not eligible for sharing or has already been shared." }, 403);
  let receipt: { runNumber?: unknown; difficulty?: unknown; proof?: unknown };
  try {
    receipt = JSON.parse(receiptRaw);
  } catch {
    return c.json({ error: "That score could not be verified." }, 400);
  }
  if (typeof receipt.runNumber !== "number" || !isDailyShareEligible(receipt.runNumber) || typeof receipt.proof !== "string") {
    return c.json({ error: "That score could not be verified." }, 400);
  }
  if (receipt.difficulty !== undefined && receipt.difficulty !== difficulty) {
    return c.json({ error: "That score was played on a different difficulty." }, 400);
  }
  if (receipt.difficulty === undefined && difficulty !== "hard") {
    return c.json({ error: "That score was played on a different difficulty." }, 400);
  }
  const result = receipt.difficulty === undefined
    ? simulate(generateArena(date), events, "hard", LEGACY_HARD_RULES)
    : simulate(generateArena(date), events, difficulty);
  const expectedProof = receipt.difficulty === undefined
    ? legacyShareProof(result)
    : shareProof(result, difficulty);
  if (receipt.proof !== expectedProof) return c.json({ error: "That score does not match the eligible run." }, 400);

  const stickyId = await redis.get(K.sticky(date));
  if (!stickyId) return c.json({ error: "The game’s sticky comment is unavailable, so this run cannot be shared here." }, 410);
  const rankIndex = await redis.zRank(K.board(date, difficulty), userId);
  const total = await redis.zCard(K.board(date, difficulty));
  const rankPart = rankIndex === undefined ? "" : `, #${total - rankIndex} of ${total}`;
  const text = `SWERVE AND FLIP ${date} · ${DIFFICULTY_LABELS[difficulty].toUpperCase()} MODE\nRun ${receipt.runNumber} of ${DAILY_SHAREABLE_RUNS} daily shareable runs · ${meters(result.dm)}, ${result.flips} flips${rankPart}`;
  const consumed = await redis.hDel(receiptKey, [shareToken]);
  if (consumed !== 1) return c.json({ error: "This run has already been shared." }, 409);
  try {
    const comment = await reddit.submitComment({
      id: stickyId as `t1_${string}`,
      text,
      runAs: "USER",
    });
    return c.json({ id: comment.id });
  } catch {
    return c.json({ error: "Reddit could not confirm the score comment. The one-use share token was consumed to prevent accidental duplicate comments; check the thread before trying another eligible run." }, 503);
  }
});
