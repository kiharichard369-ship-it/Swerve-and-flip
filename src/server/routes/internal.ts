import { Hono } from "hono";
import { context, reddit, redis } from "@devvit/web/server";
import { DIFFICULTIES } from "../../shared/difficulty";
import { K, TTL, dayKey } from "../keys";

export const internal = new Hono();
const stickyText = [
  "Welcome to Swerve and Flip: everyone gets the same hilly course each UTC day. Choose Easy, Hard or Nightmare; scoreboards are separate by difficulty.",
  "Tap or hold the right half to spin forward; use the left half to backflip or brake, and land upright to continue.",
  "Easy accepts nearly any landing angle and has almost no wind. Hard is also very forgiving, with a wide landing window and light wind. Nightmare remains the strictest and windiest mode.",
  "Play as many runs as you like. Only your first three submitted runs across all difficulties each UTC day are eligible to share.",
  "Tap Share score to post the fixed score line from your Reddit account as a reply to this sticky comment.",
  "Please do not play while walking or driving.",
  "Reporting a problem: use Reddit's report button on any comment and message the subreddit moderators.",
].join("\n\n");

async function createDailyPost() {
  const date = dayKey();
  const subredditName = context.subredditName;
  if (!subredditName) throw new Error("A subreddit context is required to create the game post.");

  const existingId = await redis.get(K.post(date));
  if (existingId) {
    try {
      return await reddit.getPostById(existingId as `t3_${string}`);
    } catch {
      // A deleted post may have expired from Reddit before its trigger runs.
    }
  }

  const post = await reddit.submitCustomPost({
    subredditName,
    title: `Swerve and Flip — ${date}: flip your way forward`,
    entry: "default",
    flairText: "Daily Challenge",
  });
  const sticky = await post.addComment({ text: stickyText });
  await sticky.distinguish(true);

  await redis.set(K.post(date), post.id);
  await redis.expire(K.post(date), TTL);
  await redis.set(K.sticky(date), sticky.id);
  await redis.expire(K.sticky(date), TTL);
  await redis.set(K.postDate(post.id), date);
  await redis.expire(K.postDate(post.id), TTL);
  await redis.del(K.deleted(date));
  return post;
}

internal.post("/cron/daily-post", async (c) => {
  await createDailyPost();
  return c.json({ status: "ok" });
});

internal.post("/menu/create-post", async (c) => {
  const post = await createDailyPost();
  return c.json({ showToast: "Swerve and Flip post created", navigateTo: post.permalink });
});

internal.post("/triggers/post-delete", async (c) => {
  const body = await c.req.json().catch(() => null) as { postId?: unknown } | null;
  const postId = typeof body?.postId === "string" ? body.postId : null;
  if (!postId) return c.json({ status: "ok" });

  const date = await redis.get(K.postDate(postId));
  if (!date) return c.json({ status: "ok" });
  const currentPostId = await redis.get(K.post(date));
  if (currentPostId !== postId) {
    await redis.del(K.postDate(postId));
    return c.json({ status: "ok" });
  }

  await redis.set(K.deleted(date), "1");
  await redis.expire(K.deleted(date), TTL);
  const participants = await redis.zRange(K.players(date), 0, -1, { by: "rank" });
  const leaderboards = await Promise.all(DIFFICULTIES.map((difficulty) =>
    redis.zRange(K.board(date, difficulty), 0, -1, { by: "rank" }),
  ));
  const userIds = new Set([...participants, ...leaderboards.flat()].map((row) => row.member));
  for (const userId of userIds) {
    await redis.del(
      K.attempts(date, userId),
      K.runs(date, userId),
      K.shareReceipts(date, userId),
      ...DIFFICULTIES.map((difficulty) => K.best(date, userId, difficulty)),
    );
  }
  await redis.del(
    K.players(date),
    ...DIFFICULTIES.map((difficulty) => K.board(date, difficulty)),
    K.post(date), K.sticky(date), K.postDate(postId),
  );
  return c.json({ status: "ok" });
});
